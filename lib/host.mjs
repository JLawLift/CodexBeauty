import { buildClientBundle } from './bundle.mjs';
import { connectCdp, discoverCodexTargets } from './cdp.mjs';
import { createCodexDataService } from './codex-data.mjs';
import { createSettingsStore } from './settings.mjs';
import { createWallpaperService, normalizeWallpaperPath } from './wallpaper.mjs';

function mergeWallpaperPaths(existing = [], incoming = []) {
  const isWin = process.platform === 'win32';
  const seen = new Set();
  const out = [];
  for (const raw of [...existing, ...incoming]) {
    if (typeof raw !== 'string') continue;
    const clean = normalizeWallpaperPath(raw) || raw.trim();
    if (!clean) continue;
    const key = isWin ? clean.toLowerCase() : clean;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 24) break;
  }
  return out;
}

function findRegisteredWallpaperPath(settings, rawPath) {
  const clean = normalizeWallpaperPath(rawPath) || (typeof rawPath === 'string' ? rawPath.trim() : '');
  if (!clean) return '';
  const isWin = process.platform === 'win32';
  const targetKey = isWin ? clean.toLowerCase() : clean;
  const list = Array.isArray(settings?.wallpaperPaths) ? settings.wallpaperPaths : [];
  for (const item of list) {
    if ((isWin ? item.toLowerCase() : item) === targetKey) return item;
  }
  if (settings?.wallpaperActivePath && (isWin ? settings.wallpaperActivePath.toLowerCase() : settings.wallpaperActivePath) === targetKey) {
    return settings.wallpaperActivePath;
  }
  return '';
}

export function createRpcHandler({
  settingsStore,
  dataService,
  wallpaperService = createWallpaperService(),
  onSettingsChanged
}) {
  return async function handleRpc(method, payload = {}) {
    switch (method) {
      case 'getInitialState': {
        const settings = settingsStore.get();
        const customCss = settingsStore.loadCustomCss();
        const snapshot = dataService.getThreadSnapshot(payload.threadId || '');
        return { settings, customCss, snapshot };
      }
      case 'getThreadSnapshot': {
        return dataService.getThreadSnapshot(payload.threadId || '');
      }
      case 'getDashboard': {
        return {
          dashboard: dataService.getDashboardSummary({
            force: Boolean(payload.force),
            usage: payload.usage
          }),
          settings: settingsStore.get()
        };
      }
      case 'updateSettings': {
        const settings = settingsStore.update(payload.patch || payload);
        if (onSettingsChanged) onSettingsChanged(settings);
        return { settings };
      }
      case 'resetSettings': {
        const settings = settingsStore.reset();
        if (onSettingsChanged) onSettingsChanged(settings);
        return { settings };
      }
      case 'loadCustomCss': {
        return { css: settingsStore.loadCustomCss() };
      }
      case 'saveCustomCss': {
        const css = settingsStore.saveCustomCss(payload.css || '');
        if (onSettingsChanged) onSettingsChanged(settingsStore.get(), css);
        return { css };
      }
      case 'pickWallpapers': {
        const picked = await wallpaperService.pickWallpaperFiles();
        const cur = settingsStore.get();
        if (picked.length === 0) {
          return { canceled: true, added: [], settings: cur };
        }
        const merged = mergeWallpaperPaths(cur.wallpaperPaths, picked);
        const patch = { wallpaperPaths: merged };
        if (!cur.wallpaperActivePath) {
          patch.wallpaperActivePath = picked[0];
          patch.wallpaperEnabled = true;
        }
        const settings = settingsStore.update(patch);
        if (onSettingsChanged) onSettingsChanged(settings);
        return { canceled: false, added: picked, settings };
      }
      case 'addWallpaperPaths': {
        const rawList = Array.isArray(payload.paths)
          ? payload.paths
          : typeof payload.path === 'string'
            ? [payload.path]
            : [];
        const valid = [];
        const invalid = [];
        for (const p of rawList) {
          const res = wallpaperService.validateWallpaperPath(p);
          if (res.ok) valid.push(res.path);
          else invalid.push({ path: typeof p === 'string' ? p : '', error: res.error });
        }
        const cur = settingsStore.get();
        if (valid.length === 0) {
          return { added: [], invalid, settings: cur };
        }
        const merged = mergeWallpaperPaths(cur.wallpaperPaths, valid);
        const patch = { wallpaperPaths: merged };
        if (!cur.wallpaperActivePath) {
          patch.wallpaperActivePath = valid[0];
          patch.wallpaperEnabled = true;
        }
        const settings = settingsStore.update(patch);
        if (onSettingsChanged) onSettingsChanged(settings);
        return { added: valid, invalid, settings };
      }
      case 'getWallpaperImage': {
        const cur = settingsStore.get();
        const registered = findRegisteredWallpaperPath(cur, payload.path);
        if (!registered) {
          throw new Error('Wallpaper path is not registered');
        }
        return await wallpaperService.loadWallpaperDataUrl(registered, {
          thumbnail: Boolean(payload.thumbnail)
        });
      }
      default:
        throw new Error(`Unknown RPC method: ${method}`);
    }
  };
}

export function startHostDaemon({ port = 9229, pollMs = 1500, onLog = () => {} } = {}) {
  const settingsStore = createSettingsStore();
  const dataService = createCodexDataService();
  const attached = new Map(); // targetId -> { cdp, threadId, sig, target }
  let stopped = false;
  let scanTimer = null;
  let pushTimer = null;

  const pushToTarget = async (entry, type, payload) => {
    try {
      await entry.cdp.send('Runtime.evaluate', {
        expression: `globalThis.__codexBeautyPush && globalThis.__codexBeautyPush(${JSON.stringify({ type, payload })})`,
        returnByValue: false
      });
    } catch {
      // Ignore transient errors during navigation/reload
    }
  };

  const broadcast = async (type, payload) => {
    for (const entry of attached.values()) {
      await pushToTarget(entry, type, payload);
    }
  };

  const rpcHandler = createRpcHandler({
    settingsStore,
    dataService,
    onSettingsChanged: (settings, customCss) => {
      void broadcast('settings', {
        settings,
        customCss: typeof customCss === 'string' ? customCss : settingsStore.loadCustomCss()
      });
    }
  });

  async function attachTarget(target) {
    if (attached.has(target.id) || stopped) return;
    let cdp = null;
    try {
      cdp = await connectCdp(target.webSocketDebuggerUrl);
    } catch (err) {
      onLog(`Connect failed for ${target.url}: ${err.message}`);
      return;
    }

    const entry = { cdp, target, threadId: '', sig: '' };
    attached.set(target.id, entry);

    cdp.onClose(() => {
      attached.delete(target.id);
      onLog(`Detached from ${target.title || target.url}`);
    });

    try {
      await cdp.send('Runtime.enable');
      await cdp.send('Page.enable');
      await cdp.send('Runtime.addBinding', { name: '__codexBeautyRpc' });

      cdp.on('Runtime.bindingCalled', async params => {
        if (params?.name !== '__codexBeautyRpc') return;
        let req = null;
        try {
          req = JSON.parse(params.payload || '{}');
        } catch {
          return;
        }
        const { id, method, payload } = req || {};
        if ((method === 'getThreadSnapshot' || method === 'getInitialState') && payload && 'threadId' in payload) {
          entry.threadId = payload.threadId || '';
        }
        try {
          const result = await rpcHandler(method, payload);
          try {
            await cdp.send('Runtime.evaluate', {
              expression: `globalThis.__codexBeautyResolve && globalThis.__codexBeautyResolve(${JSON.stringify({ id, ok: true, result })})`,
              returnByValue: false
            });
          } catch {
            // Ignore closed/navigating target socket
          }
        } catch (err) {
          try {
            await cdp.send('Runtime.evaluate', {
              expression: `globalThis.__codexBeautyResolve && globalThis.__codexBeautyResolve(${JSON.stringify({ id, ok: false, error: err.message })})`,
              returnByValue: false
            });
          } catch {
            // Ignore closed/navigating target socket
          }
        }
      });

      const { code } = buildClientBundle();
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', { source: code });
      await cdp.send('Runtime.evaluate', { expression: code, returnByValue: false });
      onLog(`Attached to Codex page: ${target.title || target.url}`);
    } catch (err) {
      onLog(`Injection error on ${target.url}: ${err.message}`);
      cdp.close();
      attached.delete(target.id);
    }
  }

  async function scanLoop() {
    if (stopped) return;
    try {
      const targets = await discoverCodexTargets({ port });
      const unattached = targets.filter(t => !attached.has(t.id));
      if (unattached.length > 0) {
        await Promise.allSettled(unattached.map(t => attachTarget(t)));
      }
    } catch {
      // Ignore scan failures
    }
    if (!stopped) {
      scanTimer = setTimeout(scanLoop, pollMs);
    }
  }

  async function pushLoop() {
    if (stopped) return;
    try {
      for (const entry of attached.values()) {
        const snap = dataService.getThreadSnapshot(entry.threadId);
        const sig = JSON.stringify([
          snap.threadId,
          snap.updatedAtMs,
          snap.isRunning,
          snap.contextWindow?.usedTokens,
          snap.telemetry?.totalTokens,
          snap.telemetry?.requestCount,
          snap.rateLimits?.primary?.usedPercent,
          snap.rateLimits?.primary?.resetsAtMs,
          snap.rateLimits?.secondary?.usedPercent,
          snap.rateLimits?.secondary?.resetsAtMs,
          snap.rateLimits?.updatedAtMs,
          snap.runningThreads?.map(r => `${r.id}:${r.awaitingApproval ? 1 : 0}`),
          snap.unreadThreads?.map(u => `${u.id}:${u.watermark}`)
        ]);
        if (sig !== entry.sig) {
          entry.sig = sig;
          await pushToTarget(entry, 'snapshot', snap);
        }
      }
    } catch {
      // Ignore transient errors
    }
    if (!stopped) {
      pushTimer = setTimeout(pushLoop, 1500);
    }
  }

  void scanLoop();
  void pushLoop();

  const prewarmTimer = setTimeout(() => {
    if (!stopped) {
      try {
        dataService.getDashboardSummary();
      } catch {
        // Ignore prewarm failures
      }
    }
  }, 600);
  prewarmTimer.unref?.();

  return {
    stop() {
      stopped = true;
      clearTimeout(prewarmTimer);
      if (scanTimer) clearTimeout(scanTimer);
      if (pushTimer) clearTimeout(pushTimer);
      for (const entry of attached.values()) {
        entry.cdp.close();
      }
      attached.clear();
    },
    getAttachedCount() {
      return attached.size;
    }
  };
}
