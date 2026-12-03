import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export function candidateDevToolsPortFiles() {
  const out = [];
  if (process.env.CODEX_BEAUTY_CDP_PORT_FILE) {
    out.push(process.env.CODEX_BEAUTY_CDP_PORT_FILE);
  }
  const appData = process.env.APPDATA || '';
  const localAppData = process.env.LOCALAPPDATA || '';
  if (appData) {
    out.push(join(appData, 'Codex', 'web', 'Codex', 'DevToolsActivePort'));
    out.push(join(appData, 'Codex', 'DevToolsActivePort'));
  }
  if (localAppData) {
    const pkgsDir = join(localAppData, 'Packages');
    if (existsSync(pkgsDir)) {
      try {
        for (const entry of readdirSync(pkgsDir, { withFileTypes: true })) {
          if (entry.isDirectory() && entry.name.startsWith('OpenAI.Codex_')) {
            out.push(join(pkgsDir, entry.name, 'LocalCache', 'Roaming', 'Codex', 'web', 'Codex', 'DevToolsActivePort'));
            out.push(join(pkgsDir, entry.name, 'LocalCache', 'Roaming', 'Codex', 'DevToolsActivePort'));
          }
        }
      } catch {
        // Ignore
      }
    }
  }
  return [...new Set(out)];
}

export function readPortFromDevToolsFile(filePath) {
  try {
    if (!existsSync(filePath)) return null;
    const lines = readFileSync(filePath, 'utf8').trim().split(/\r?\n/);
    const port = Number(lines[0]);
    if (Number.isInteger(port) && port > 0 && port <= 65535) {
      return { port, wsPath: lines[1]?.trim() || '', filePath };
    }
  } catch {
    // Ignore
  }
  return null;
}

export function isCodexPageTarget(target) {
  if (!target || target.type !== 'page' || !target.webSocketDebuggerUrl) return false;
  const url = String(target.url || '');
  if (!url) return false;
  if (url.startsWith('devtools://') || url.startsWith('chrome-extension://') || url.startsWith('edge://')) {
    return false;
  }
  if (url.includes('detached-window.html')) {
    return false;
  }
  return (
    url.startsWith('app://') ||
    url.startsWith('https://chatgpt.com') ||
    url.startsWith('http://localhost') ||
    url.startsWith('http://127.0.0.1')
  );
}

async function fetchJsonWithTimeout(url, timeoutMs = 1200) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ac.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function discoverCodexTargets({ port, portFile } = {}) {
  const ports = new Set();
  const envPort = Number(process.env.CODEX_BEAUTY_CDP_PORT || port);
  if (Number.isInteger(envPort) && envPort > 0) ports.add(envPort);
  ports.add(9229);
  ports.add(9222);

  const files = portFile ? [portFile, ...candidateDevToolsPortFiles()] : candidateDevToolsPortFiles();
  for (const f of files) {
    const info = readPortFromDevToolsFile(f);
    if (info?.port) ports.add(info.port);
  }

  const targets = [];
  const seenWs = new Set();

  for (const p of ports) {
    const list = await fetchJsonWithTimeout(`http://127.0.0.1:${p}/json/list`, 1000);
    if (!Array.isArray(list)) continue;
    for (const t of list) {
      if (!isCodexPageTarget(t)) continue;
      if (seenWs.has(t.webSocketDebuggerUrl)) continue;
      seenWs.add(t.webSocketDebuggerUrl);
      targets.push({ ...t, port: p });
    }
  }

  return targets;
}

export function connectCdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let seq = 0;
    let settled = false;
    const pending = new Map();
    const eventListeners = new Map();
    const closeListeners = new Set();

    const connectTimer = setTimeout(() => {
      if (!settled) {
        settled = true;
        try { ws.close(); } catch {}
        reject(new Error('CDP connection timeout'));
      }
    }, 4000);

    const cleanup = () => {
      clearTimeout(connectTimer);
      for (const p of pending.values()) {
        clearTimeout(p.timer);
        p.reject(new Error('CDP socket closed'));
      }
      pending.clear();
      for (const fn of closeListeners) {
        try { fn(); } catch {}
      }
    };

    ws.addEventListener('open', () => {
      if (!settled) {
        settled = true;
        clearTimeout(connectTimer);
        resolve(api);
      }
    });

    ws.addEventListener('error', err => {
      if (!settled) {
        settled = true;
        clearTimeout(connectTimer);
        reject(err?.error || new Error('CDP WebSocket error'));
      }
    });

    ws.addEventListener('close', cleanup);

    ws.addEventListener('message', ev => {
      let msg;
      try {
        msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data));
      } catch {
        return;
      }
      if (msg.id != null) {
        const entry = pending.get(msg.id);
        if (!entry) return;
        pending.delete(msg.id);
        clearTimeout(entry.timer);
        if (msg.error) {
          entry.reject(new Error(msg.error.message || 'CDP error'));
        } else {
          entry.resolve(msg.result);
        }
        return;
      }
      if (msg.method) {
        const set = eventListeners.get(msg.method);
        if (set) {
          for (const fn of set) {
            try { fn(msg.params || {}); } catch {}
          }
        }
      }
    });

    const api = {
      send(method, params = {}, timeoutMs = 8000) {
        return new Promise((res, rej) => {
          if (ws.readyState !== WebSocket.OPEN) {
            rej(new Error('CDP socket not open'));
            return;
          }
          const id = ++seq;
          const timer = setTimeout(() => {
            pending.delete(id);
            rej(new Error(`${method} timed out`));
          }, timeoutMs);
          pending.set(id, { resolve: res, reject: rej, timer });
          ws.send(JSON.stringify({ id, method, params }));
        });
      },
      on(method, fn) {
        let set = eventListeners.get(method);
        if (!set) {
          set = new Set();
          eventListeners.set(method, set);
        }
        set.add(fn);
        return () => set.delete(fn);
      },
      onClose(fn) {
        closeListeners.add(fn);
        return () => closeListeners.delete(fn);
      },
      close() {
        try { ws.close(); } catch {}
      }
    };
  });
}
