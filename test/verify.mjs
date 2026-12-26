import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import vm from 'node:vm';
import { buildClientBundle } from '../lib/bundle.mjs';
import { buildCleanLaunchEnv, resolveCodexDesktopExe } from '../bin/codex-beauty.mjs';
import { createCodexDataService, stripExtendedPath } from '../lib/codex-data.mjs';
import { createRpcHandler } from '../lib/host.mjs';
import { estimateCacheSavingsUsd, estimateUsageCostUsd, formatMoney, formatTokens, getPricingTable } from '../lib/pricing.mjs';
import { startPreviewServer } from '../lib/preview-server.mjs';
import { createSettingsStore, DEFAULT_SETTINGS } from '../lib/settings.mjs';
import { createWallpaperService } from '../lib/wallpaper.mjs';

const ROOT = process.cwd();

function testSyntaxAndBundle() {
  const mjsDirs = ['bin', 'lib', 'test'];
  for (const dir of mjsDirs) {
    for (const f of readdirSync(join(ROOT, dir))) {
      if (f.endsWith('.mjs')) {
        execFileSync(process.execPath, ['--check', join(ROOT, dir, f)], { stdio: 'pipe' });
      }
    }
  }
  const { code, hash } = buildClientBundle({ initial: { test: true } });
  assert.ok(hash && hash.length === 12, 'Bundle hash should be 12 chars');
  // Parse compiled browser IIFE without executing browser DOM calls
  new vm.Script(code, { filename: 'codex-beauty.bundle.js' });
  console.log('[PASS] Syntax check & client bundle syntax verified (hash=' + hash + ')');
}

function testPricingAndAccounting() {
  // cached_input_tokens=8000 is subset of input_tokens=10000 => fresh=2000, cached=8000, out=1000
  const cost = estimateUsageCostUsd('gpt-6.2-sol', {
    input_tokens: 10_000,
    cached_input_tokens: 8_000,
    output_tokens: 1_000
  });
  const expected = (2000 * 2.5 + 8000 * 0.25 + 1000 * 10) / 1_000_000;
  assert.ok(Math.abs(cost - expected) < 1e-9, `Expected ${expected}, got ${cost}`);
  const saved = estimateCacheSavingsUsd('gpt-6.2-sol', { input_tokens: 10_000, cached_input_tokens: 8_000 });
  const expectedSaved = (8000 * (2.5 - 0.25)) / 1_000_000;
  assert.ok(Math.abs(saved - expectedSaved) < 1e-9, `Expected savings ${expectedSaved}, got ${saved}`);
  assert.equal(formatTokens(1500, 'intl'), '1.5K');
  assert.equal(formatTokens(25000, 'zh'), '2.5万');
  assert.equal(formatMoney(1, 'USD'), '$1.00');
  assert.equal(stripExtendedPath('\\\\?\\C:\\Users\\test'), 'C:\\Users\\test');
  const pt = getPricingTable();
  assert.ok(Array.isArray(pt) && pt.length > 0, 'getPricingTable must return model rates');
  assert.equal(typeof pt[0].label, 'string');
  assert.equal(typeof pt[0].cacheDiscountPercent, 'number');
  console.log('[PASS] Pricing & OpenAI token accounting verified');
}

function testSettingsPersistence() {
  const tmp = mkdtempSync(join(tmpdir(), 'cb-settings-'));
  try {
    const store = createSettingsStore(tmp);
    const initial = store.get();
    assert.equal(initial.enabled, true);
    assert.equal(initial.language, 'en');
    assert.equal(initial.numberUnit, 'intl');
    assert.equal(initial.wallpaperEnabled, false);
    assert.deepEqual(initial.wallpaperPaths, []);
    assert.equal(initial.wallpaperActivePath, '');
    assert.equal(initial.wallpaperOpacity, 32);
    assert.equal(initial.wallpaperBlur, 0);
    assert.equal(initial.wallpaperFit, 'cover');
    assert.equal(initial.themePreset, 'default');
    assert.equal(initial.sidebarKeepReadInMonitor, false);
    assert.equal(initial.sidebarHideNativeSpinner, false);

    // Mutating returned array must not affect cached store or DEFAULT_SETTINGS
    initial.wallpaperPaths.push('C:\\mutated.png');
    assert.deepEqual(store.get().wallpaperPaths, []);
    assert.deepEqual(DEFAULT_SETTINGS.wallpaperPaths, []);

    const wpTest = store.update({
      wallpaperPaths: ['C:\\wall\\a.png', 'C:\\wall\\a.png', 'C:\\wall\\b.jpg'],
      wallpaperActivePath: 'C:\\wall\\b.jpg',
      wallpaperEnabled: true,
      wallpaperOpacity: 50,
      wallpaperBlur: 4,
      wallpaperFit: 'contain'
    });
    assert.deepEqual(wpTest.wallpaperPaths, ['C:\\wall\\a.png', 'C:\\wall\\b.jpg']);
    assert.equal(wpTest.wallpaperActivePath, 'C:\\wall\\b.jpg');
    assert.equal(wpTest.wallpaperEnabled, true);
    const savedJson = readFileSync(store.settingsPath, 'utf8');
    assert.ok(!savedJson.includes('data:image'), 'settings.json must store only paths, never base64 image data');
    const updated = store.update({
      composerWorkingBeamPalette: 'aurora',
      composerWorkingBeamSpeed: 165,
      userBubbleTintEnabled: true,
      userBubbleTintStrength: 40,
      sidebarMonitorGroup: false,
      sidebarKeepReadInMonitor: true,
      sidebarHideNativeSpinner: true,
      sidebarRunningBeamPalette: 'sync',
      themePreset: 'pixel-mascots',
      uiFontFamily: '"Inter"; evil{}',
      uiFontWeight: '500'
    });
    assert.equal(updated.composerWorkingBeamPalette, 'aurora');
    assert.equal(updated.composerWorkingBeamSpeed, 165);
    assert.equal(updated.sidebarMonitorGroup, false);
    assert.equal(updated.sidebarKeepReadInMonitor, true);
    assert.equal(updated.sidebarHideNativeSpinner, true);
    assert.equal(updated.sidebarRunningBeamPalette, 'sync');
    assert.equal(updated.themePreset, 'pixel-mascots');
    assert.equal(updated.uiFontFamily, '"Inter" evil');
    assert.equal(updated.uiFontWeight, '500');

    assert.equal(store.update({ themePreset: 'morandi' }).themePreset, 'morandi');
    assert.equal(store.update({ themePreset: 'invalid-preset' }).themePreset, 'default');
    store.update({ themePreset: 'warm-paper' });

    const store2 = createSettingsStore(tmp);
    assert.equal(store2.get().composerWorkingBeamPalette, 'aurora');
    assert.equal(store2.get().userBubbleTintStrength, 40);
    assert.equal(store2.get().themePreset, 'warm-paper');
    assert.equal(store2.get().sidebarKeepReadInMonitor, true);

    store2.saveCustomCss('.test-cb { color: red; }');
    assert.equal(store2.loadCustomCss(), '.test-cb { color: red; }');

    const reset = store2.reset();
    assert.equal(reset.composerWorkingBeamPalette, 'gemini');
    console.log('[PASS] Settings & custom.css atomic persistence verified');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

function testRealCodexData() {
  const svc = createCodexDataService();
  const threads = svc.listThreads();
  assert.ok(Array.isArray(threads), 'listThreads must return array');
  assert.ok(threads.length > 0, 'Expected at least 1 local thread in ~/.codex');

  const snap = svc.getThreadSnapshot(threads[0].id);
  assert.equal(snap.threadId, threads[0].id);
  assert.ok(Array.isArray(snap.runningThreads), 'runningThreads must be array');
  assert.ok(Array.isArray(snap.unreadThreads), 'unreadThreads must be array');
  assert.ok(snap.contextWindow.maxTokens > 0, 'contextWindow.maxTokens must be > 0');
  assert.ok(Array.isArray(snap.contextWindow.categories) && snap.contextWindow.categories.length >= 1);
  const catSum = snap.contextWindow.categories.reduce((acc, c) => acc + c.tokens, 0);
  assert.equal(catSum, snap.contextWindow.maxTokens, 'Context categories (including free) must sum to maxTokens');

  const dash = svc.getDashboardSummary({ force: true });
  assert.equal(dash.heatmap.length, 371, '53-week heatmap must contain 371 days');
  assert.ok(dash.totals.sessions > 0, 'Dashboard should count local sessions');
  assert.ok(Array.isArray(dash.pricingTable) && dash.pricingTable.length > 0, 'Dashboard must include pricingTable');
  assert.equal(typeof dash.totals.cacheSavedUsd, 'number');
  if (dash.models.length > 0) {
    const m0 = dash.models[0];
    assert.equal(typeof m0.inputTokens, 'number');
    assert.equal(typeof m0.cachedInputTokens, 'number');
    assert.equal(typeof m0.outputTokens, 'number');
    assert.equal(typeof m0.thinkingTokens, 'number');
    assert.equal(typeof m0.costSharePercent, 'number');
    assert.equal(typeof m0.cacheSavedUsd, 'number');
  }
  console.log(
    `[PASS] Real ~/.codex parsing verified (threads=${threads.length}, unread=${snap.unreadThreads.length}, latestModel=${snap.shortModel}, ctx=${snap.contextWindow.usedTokens}/${snap.contextWindow.maxTokens}, rate5h=${snap.rateLimits?.primary?.remainingPercent ?? '-'}%)`
  );
}

async function testPreviewServerAndCliStatus() {
  const srv = await startPreviewServer({ port: 0 });
  try {
    const htmlRes = await fetch(`${srv.url}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.ok(html.includes('data-composer-body'), 'Preview HTML should include Codex composer marker');

    const jsRes = await fetch(`${srv.url}/codex-beauty.js`);
    assert.equal(jsRes.status, 200);
    const js = await jsRes.text();
    assert.ok(js.includes('__codexBeautyHash'), 'Bundle JS should include guard');

    const initRes = await fetch(`${srv.url}/api/initial`);
    assert.equal(initRes.status, 200);
    const initJson = await initRes.json();
    assert.ok(initJson.settings && initJson.snapshot, 'Initial state API should return settings and snapshot');

    const dashRes = await fetch(`${srv.url}/api/dashboard`);
    assert.equal(dashRes.status, 200);
    const dashJson = await dashRes.json();
    assert.equal(dashJson.dashboard.heatmap.length, 371);

    const statusOut = execFileSync(process.execPath, [join(ROOT, 'bin', 'codex-beauty.mjs'), 'status'], {
      encoding: 'utf8'
    });
    assert.ok(statusOut.includes('Codex Beauty Status'));

    if (process.platform === 'win32') {
      const resolved = resolveCodexDesktopExe();
      assert.ok(resolved && resolved.exe, 'Should resolve Codex Desktop executable');
      assert.equal(resolved.isMsixAlias, true, 'Should prefer MSIX chatgpt-desktop.exe alias over raw WindowsApps exe');
      assert.ok(resolved.exe.toLowerCase().endsWith('chatgpt-desktop.exe'));
      const env = buildCleanLaunchEnv({ ELECTRON_RUN_AS_NODE: '1', NODE_OPTIONS: '--inspect', CODEX_CLI_PATH: 'x', PATH: 'y' });
      assert.equal(env.ELECTRON_RUN_AS_NODE, undefined);
      assert.equal(env.NODE_OPTIONS, undefined);
      assert.equal(env.CODEX_CLI_PATH, undefined);
      assert.equal(env.PATH, 'y');
    }
    console.log('[PASS] Preview server endpoints, MSIX alias resolution & CLI status verified');
  } finally {
    await srv.close();
  }
}

function testGlobalRateLimitFreshness() {
  const tmp = mkdtempSync(join(tmpdir(), 'cb-codex-'));
  try {
    const sessDir = join(tmp, 'sessions');
    mkdirSync(sessDir, { recursive: true });
    const oldId = '11111111-1111-4111-8111-111111111111';
    const newId = '22222222-2222-4222-8222-222222222222';
    writeFileSync(
      join(sessDir, `rollout-old-${oldId}.jsonl`),
      [
        JSON.stringify({ timestamp: '2026-12-03T05:00:00.000Z', type: 'session_meta', payload: { session_id: oldId } }),
        JSON.stringify({
          timestamp: '2026-12-03T05:01:00.000Z',
          type: 'event_msg',
          payload: { type: 'token_count', rate_limits: { primary: { used_percent: 10, window_minutes: 300 }, secondary: { used_percent: 5, window_minutes: 10080 } } }
        })
      ].join('\n'),
      'utf8'
    );
    writeFileSync(
      join(sessDir, `rollout-new-${newId}.jsonl`),
      [
        JSON.stringify({ timestamp: '2026-12-03T06:00:00.000Z', type: 'session_meta', payload: { session_id: newId } }),
        JSON.stringify({
          timestamp: '2026-12-03T06:05:00.000Z',
          type: 'event_msg',
          payload: { type: 'token_count', rate_limits: { primary: { used_percent: 65, window_minutes: 300 }, secondary: { used_percent: 28, window_minutes: 10080 } } }
        })
      ].join('\n'),
      'utf8'
    );
    const svc = createCodexDataService(tmp);
    const snap = svc.getThreadSnapshot(oldId);
    assert.equal(snap.threadId, oldId);
    assert.equal(snap.rateLimits?.primary?.usedPercent, 65, 'Snapshot on older thread must prefer globally newer rateLimits');
    assert.equal(snap.rateLimits?.primary?.remainingPercent, 35);
    console.log('[PASS] Cross-thread global rateLimits freshness verified');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

async function testWallpaperServiceAndRpc() {
  const tmp = mkdtempSync(join(tmpdir(), 'cb-wallpaper-'));
  try {
    const pngBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64'
    );
    const wp1 = join(tmp, 'wall-one.png');
    const wp2 = join(tmp, 'wall-two.png');
    const missing = join(tmp, 'does-not-exist.png');
    writeFileSync(wp1, pngBytes);
    writeFileSync(wp2, pngBytes);

    const store = createSettingsStore(tmp);
    const wallpaperService = createWallpaperService();
    const rpc = createRpcHandler({
      settingsStore: store,
      dataService: createCodexDataService(tmp),
      wallpaperService
    });

    const addRes = await rpc('addWallpaperPaths', { paths: [wp1, missing, wp2] });
    assert.deepEqual(addRes.added, [wp1, wp2]);
    assert.equal(addRes.invalid.length, 1);
    assert.equal(addRes.settings.wallpaperActivePath, wp1);
    assert.equal(addRes.settings.wallpaperEnabled, true);
    assert.deepEqual(addRes.settings.wallpaperPaths, [wp1, wp2]);

    const imgRes = await rpc('getWallpaperImage', { path: wp1, thumbnail: true });
    assert.equal(imgRes.ok, true);
    assert.ok(imgRes.dataUrl.startsWith('data:image/png;base64,'));

    await assert.rejects(
      () => rpc('getWallpaperImage', { path: missing }),
      /not registered/i
    );

    const switched = await rpc('updateSettings', { patch: { wallpaperActivePath: wp2 } });
    assert.equal(switched.settings.wallpaperActivePath, wp2);
    const imgRes2 = await rpc('getWallpaperImage', { path: wp2, thumbnail: false });
    assert.equal(imgRes2.ok, true);

    rmSync(wp2);
    const gone = await rpc('getWallpaperImage', { path: wp2, thumbnail: true });
    assert.equal(gone.ok, false);
    assert.equal(gone.exists, false);

    console.log('[PASS] Wallpaper service, path-only storage & RPC verified');
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

testSyntaxAndBundle();
testPricingAndAccounting();
testSettingsPersistence();
await testWallpaperServiceAndRpc();
testGlobalRateLimitFreshness();
testRealCodexData();
await testPreviewServerAndCliStatus();
console.log('ALL CHECKS PASSED');
