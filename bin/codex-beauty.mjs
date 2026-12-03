#!/usr/bin/env node
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverCodexTargets } from '../lib/cdp.mjs';
import { createCodexDataService } from '../lib/codex-data.mjs';
import { startHostDaemon } from '../lib/host.mjs';
import { formatTokens } from '../lib/pricing.mjs';
import { startPreviewServer } from '../lib/preview-server.mjs';
import { createSettingsStore, resolveDataDir } from '../lib/settings.mjs';

function parseArgs(argv) {
  const args = argv.slice(2);
  const cmd = args[0] && !args[0].startsWith('-') ? args[0] : 'help';
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--port' && args[i + 1]) {
      flags.port = Number(args[++i]);
    } else if (a.startsWith('--port=')) {
      flags.port = Number(a.slice(7));
    } else if (a === '--relaunch') {
      flags.relaunch = true;
    } else if (a === '--auto-exit') {
      flags.autoExit = true;
    }
  }
  return { cmd, flags };
}

export function pathEntryExists(p) {
  if (!p) return false;
  if (existsSync(p)) return true;
  try {
    lstatSync(p);
    return true;
  } catch {
    return false;
  }
}

export function resolveCodexDesktopExe() {
  if (process.platform !== 'win32') return null;
  const alias = join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WindowsApps', 'chatgpt-desktop.exe');
  if (pathEntryExists(alias)) {
    return { exe: alias, isMsixAlias: true };
  }
  try {
    const out = execFileSync(
      'powershell',
      [
        '-NoProfile',
        '-Command',
        "(Get-AppxPackage OpenAI.Codex | Select-Object -First 1).InstallLocation"
      ],
      { encoding: 'utf8' }
    ).trim();
    if (out) {
      const exe = join(out, 'app', 'ChatGPT.exe');
      if (pathEntryExists(exe)) return { exe, isMsixAlias: false };
    }
  } catch {
    // Ignore
  }
  return null;
}

export function buildCleanLaunchEnv(baseEnv = process.env) {
  const env = { ...baseEnv };
  delete env.ELECTRON_RUN_AS_NODE;
  delete env.NODE_OPTIONS;
  delete env.CODEX_CLI_PATH;
  return env;
}

async function waitForProcessExit(name, timeoutMs = 6000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const out = execFileSync(
        'powershell',
        ['-NoProfile', '-Command', `@(Get-Process -Name '${name}' -ErrorAction SilentlyContinue).Count`],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
      ).trim();
      if (Number(out) === 0) return true;
    } catch {
      return true;
    }
    await new Promise(r => setTimeout(r, 250));
  }
  return false;
}

async function runStatus() {
  const settingsStore = createSettingsStore();
  const dataService = createCodexDataService();
  const threads = dataService.listThreads();
  const latest = dataService.getThreadSnapshot(threads[0]?.id || '');
  const targets = await discoverCodexTargets();

  console.log('Codex Beauty Status');
  console.log('-------------------');
  console.log(`Codex Data Dir : ${dataService.codexDir}`);
  console.log(`Settings File  : ${settingsStore.settingsPath}`);
  console.log(`Indexed Threads: ${threads.length}`);
  if (latest.threadId) {
    console.log(`Latest Thread  : ${latest.threadId} (${latest.shortModel || 'unknown'})`);
    console.log(
      `Context Usage  : ${formatTokens(latest.contextWindow.usedTokens)} / ${formatTokens(latest.contextWindow.maxTokens)} (${latest.contextWindow.usedPercent ?? 0}%)`
    );
    if (latest.rateLimits?.primary || latest.rateLimits?.secondary) {
      const p = latest.rateLimits.primary ? `${Math.round(latest.rateLimits.primary.remainingPercent)}% (5h)` : '-';
      const s = latest.rateLimits.secondary ? `${Math.round(latest.rateLimits.secondary.remainingPercent)}% (weekly)` : '-';
      console.log(`Quota Left     : ${p} | ${s}`);
    }
  }
  console.log(`CDP Targets    : ${targets.length} inspectable Codex page(s)`);
  for (const t of targets) {
    console.log(`  - [:${t.port}] ${t.title || t.url}`);
  }
}

function claimDaemonPidFile() {
  const pidFile = join(resolveDataDir(), 'daemon.pid');
  try {
    if (existsSync(pidFile)) {
      const prevPid = Number(readFileSync(pidFile, 'utf8').trim());
      if (Number.isInteger(prevPid) && prevPid > 0 && prevPid !== process.pid) {
        try {
          process.kill(prevPid, 'SIGTERM');
        } catch {
          // Previous daemon already exited
        }
      }
    }
    if (process.platform === 'win32') {
      try {
        execFileSync(
          'powershell',
          [
            '-NoProfile',
            '-Command',
            `Get-CimInstance Win32_Process -Filter "Name = 'node.exe' AND ProcessId != ${process.pid}" | Where-Object { $_.CommandLine -match 'codex-beauty\\.mjs.*(launch|daemon)' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`
          ],
          { stdio: 'ignore' }
        );
      } catch {
        // Ignore
      }
    }
    mkdirSync(dirname(pidFile), { recursive: true });
    writeFileSync(pidFile, String(process.pid), 'utf8');
  } catch {
    // Ignore PID file errors
  }
  return () => {
    try {
      if (existsSync(pidFile) && Number(readFileSync(pidFile, 'utf8').trim()) === process.pid) {
        unlinkSync(pidFile);
      }
    } catch {
      // Ignore
    }
  };
}

async function runDaemon(port = 9229, { autoExit = false } = {}) {
  const releasePid = claimDaemonPidFile();
  console.log(`[codex-beauty] Starting CDP attach daemon (probing port ${port}, 9222, DevToolsActivePort)...`);
  const daemon = startHostDaemon({
    port,
    onLog: msg => console.log(`[codex-beauty] ${msg}`)
  });

  let sawAttached = false;
  let consecutiveEmptyChecks = 0;
  let watchTimer = null;
  const startAt = Date.now();

  const shutdown = () => {
    if (watchTimer) clearInterval(watchTimer);
    daemon.stop();
    releasePid();
    process.exit(0);
  };

  if (autoExit) {
    watchTimer = setInterval(async () => {
      const cnt = daemon.getAttachedCount();
      if (cnt > 0) {
        sawAttached = true;
        consecutiveEmptyChecks = 0;
        return;
      }
      const pastGrace = Date.now() - startAt > 15_000;
      if (!sawAttached && !pastGrace) return;
      const targets = await discoverCodexTargets({ port }).catch(() => []);
      if (targets.length > 0) {
        consecutiveEmptyChecks = 0;
        return;
      }
      consecutiveEmptyChecks++;
      if (consecutiveEmptyChecks >= 3) {
        console.log('[codex-beauty] Codex Desktop closed; stopping daemon.');
        shutdown();
      }
    }, 5000);
    watchTimer.unref?.();
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

async function runLaunch(port = 9229, relaunch = false, autoExit = false) {
  const existingTargets = await discoverCodexTargets({ port });
  if (existingTargets.length > 0) {
    console.log(`[codex-beauty] Found ${existingTargets.length} active Codex CDP target(s); attaching directly.`);
    await runDaemon(port, { autoExit });
    return;
  }

  const resolved = resolveCodexDesktopExe();
  if (!resolved?.exe) {
    console.error('[codex-beauty] Could not locate OpenAI Codex Desktop executable (chatgpt-desktop.exe).');
    process.exit(1);
  }

  if (relaunch && process.platform === 'win32') {
    console.log('[codex-beauty] Closing existing ChatGPT.exe instances (--relaunch)...');
    try {
      execFileSync('powershell', ['-NoProfile', '-Command', "Get-Process ChatGPT -ErrorAction SilentlyContinue | Stop-Process -Force"], {
        stdio: 'ignore'
      });
    } catch {
      // Ignore
    }
    await waitForProcessExit('ChatGPT', 6000);
  }

  const debugArg = `--remote-debugging-port=${port}`;
  const cleanEnv = buildCleanLaunchEnv();

  if (resolved.isMsixAlias && process.platform === 'win32') {
    console.log(`[codex-beauty] Launching Codex Desktop via MSIX alias (${resolved.exe}) with ${debugArg}...`);
    const escapedExe = resolved.exe.replace(/'/g, "''");
    execFileSync(
      'powershell',
      ['-NoProfile', '-Command', `Start-Process -FilePath '${escapedExe}' -ArgumentList '${debugArg}'`],
      { env: cleanEnv, stdio: 'ignore' }
    );
  } else {
    console.log(`[codex-beauty] Launching Codex Desktop (${resolved.exe}) with ${debugArg}...`);
    const child = spawn(resolved.exe, [debugArg], {
      detached: true,
      stdio: 'ignore',
      env: cleanEnv
    });
    child.unref();
  }

  const probeDeadline = Date.now() + 8000;
  let foundTargets = [];
  while (Date.now() < probeDeadline) {
    foundTargets = await discoverCodexTargets({ port });
    if (foundTargets.length > 0) break;
    await new Promise(r => setTimeout(r, 400));
  }

  if (foundTargets.length > 0) {
    console.log(`[codex-beauty] Detected ${foundTargets.length} CDP target(s) on port ${port}; attaching now.`);
  } else {
    console.warn(
      `[codex-beauty] Warning: Codex Desktop started, but no CDP target appeared on port ${port} within 8s. Waiting in daemon mode...`
    );
  }

  await runDaemon(port, { autoExit });
}

async function runPreview(port = 4177) {
  const srv = await startPreviewServer({ port });
  console.log(`[codex-beauty] Preview server running at ${srv.url}`);
  console.log('[codex-beauty] Press Ctrl+C to stop.');
  const shutdown = async () => {
    await srv.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase();

if (isMain) {
  const { cmd, flags } = parseArgs(process.argv);

  if (cmd === 'status') {
    await runStatus();
  } else if (cmd === 'daemon') {
    await runDaemon(flags.port || 9229, { autoExit: Boolean(flags.autoExit) });
  } else if (cmd === 'launch') {
    await runLaunch(flags.port || 9229, Boolean(flags.relaunch), Boolean(flags.autoExit));
  } else if (cmd === 'preview') {
    await runPreview(flags.port || 4177);
  } else {
    console.log(`codex-beauty — Visual enhancement plugin for OpenAI Codex Desktop

Usage:
  node bin/codex-beauty.mjs launch [--port 9229] [--relaunch] [--auto-exit]
      Launch Codex Desktop with remote debugging enabled and attach visual overlays.
  node bin/codex-beauty.mjs daemon [--port 9229] [--auto-exit]
      Attach to an already running Codex Desktop debug port and stream live telemetry.
  node bin/codex-beauty.mjs preview [--port 4177]
      Open standalone live UI preview backed by your real ~/.codex session data.
  node bin/codex-beauty.mjs status
      Inspect ~/.codex data health and discover active Codex CDP targets.`);
  }
}
