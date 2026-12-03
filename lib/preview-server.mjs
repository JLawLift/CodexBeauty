import http from 'node:http';
import { buildClientBundle } from './bundle.mjs';
import { createCodexDataService } from './codex-data.mjs';
import { createRpcHandler } from './host.mjs';
import { createSettingsStore } from './settings.mjs';

function buildPreviewHtml(threads) {
  const safeThreads = JSON.stringify(
    threads.slice(0, 12).map(t => ({
      id: t.id,
      title: t.title || t.id.slice(0, 8),
      model: t.model || ''
    }))
  );

  return `<!doctype html>
<html lang="en" class="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Codex Beauty · Visual Preview</title>
  <style>
    :root {
      --bg-primary: #f8fafc;
      --bg-secondary: rgba(15, 23, 42, 0.05);
      --bg-elevated-primary: #ffffff;
      --text-primary: #0f172a;
      --text-secondary: #334155;
      --text-tertiary: #64748b;
      --border-default: rgba(15, 23, 42, 0.12);
      --accent-color: #2563eb;
    }
    html.dark {
      --bg-primary: #141416;
      --bg-secondary: rgba(255, 255, 255, 0.06);
      --bg-elevated-primary: #1e1e22;
      --text-primary: #f3f4f6;
      --text-secondary: #d1d5db;
      --text-tertiary: #9ca3af;
      --border-default: rgba(255, 255, 255, 0.11);
      --accent-color: #60a5fa;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      height: 100vh;
      display: flex;
      flex-direction: column;
      background: var(--bg-primary);
      color: var(--text-primary);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      overflow: hidden;
    }
    .pv-toolbar {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 16px;
      border-bottom: 1px solid var(--border-default);
      background: var(--bg-elevated-primary);
      font-size: 12px;
      flex-wrap: wrap;
      padding-right: 150px;
    }
    .pv-btn {
      padding: 4px 10px;
      border-radius: 7px;
      border: 1px solid var(--border-default);
      background: var(--bg-secondary);
      color: var(--text-primary);
      cursor: pointer;
      font-size: 12px;
    }
    .pv-btn[data-active="true"] {
      background: var(--accent-color);
      color: #fff;
      border-color: transparent;
    }
    .pv-shell {
      flex: 1;
      display: flex;
      min-height: 0;
    }
    .pv-rail {
      width: 52px;
      border-right: 1px solid var(--border-default);
      padding: 10px 8px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      background: var(--bg-primary);
    }
    .pv-rail-list {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
    }
    .pv-rail-item {
      width: 36px;
      height: 36px;
      border-radius: 10px;
      border: 0;
      background: transparent;
      color: var(--text-tertiary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .pv-sidebar {
      width: 268px;
      border-right: 1px solid var(--border-default);
      padding: 12px 10px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
      background: color-mix(in srgb, var(--bg-elevated-primary) 55%, var(--bg-primary));
    }
    .pv-sb-title {
      font-size: 11px;
      color: var(--text-tertiary);
      padding: 4px 10px 8px;
      font-weight: 600;
      letter-spacing: 0.04em;
    }
    .pv-sb-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 8px 10px;
      border-radius: 8px;
      color: var(--text-secondary);
      text-decoration: none;
      font-size: 12.5px;
      cursor: pointer;
    }
    .pv-sb-item:hover { background: var(--bg-secondary); }
    .pv-sb-item[selected] {
      background: var(--bg-secondary);
      color: var(--text-primary);
      font-weight: 600;
    }
    .pv-main {
      flex: 1;
      display: flex;
      flex-direction: column;
      min-width: 0;
    }
    .pv-messages {
      flex: 1;
      overflow-y: auto;
      padding: 28px 24px;
      max-width: 820px;
      width: 100%;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      gap: 18px;
    }
    .pv-user-wrap {
      display: flex;
      justify-content: flex-end;
    }
    .cb-mock-user-bubble {
      max-width: 78%;
      padding: 10px 14px;
      border-radius: 14px;
      background: var(--bg-secondary);
      font-size: 14px;
    }
    .pv-assistant-msg {
      font-size: 14px;
      color: var(--text-primary);
    }
    .pv-composer-wrap {
      padding: 12px 24px 22px;
      max-width: 820px;
      width: 100%;
      margin: 0 auto;
    }
    .pv-composer-frame {
      border-radius: 20px;
      border: 1px solid var(--border-default);
      background: var(--bg-elevated-primary);
      padding: 12px 14px 10px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      box-shadow: 0 6px 24px rgba(0,0,0,0.08);
    }
    .ProseMirror {
      min-height: 44px;
      outline: none;
      font-size: 14px;
      color: var(--text-primary);
    }
    .pv-composer-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .pv-footer-left {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 12px;
      color: var(--text-tertiary);
    }
    .pv-footer-right {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .pv-send-btn {
      width: 30px;
      height: 30px;
      border-radius: 9999px;
      border: 0;
      background: var(--text-primary);
      color: var(--bg-primary);
      font-weight: 700;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="pv-toolbar">
    <strong>Codex Beauty Preview</strong>
    <button type="button" class="pv-btn" id="pv-theme-btn">Toggle Light / Dark</button>
    <button type="button" class="pv-btn" id="pv-work-btn" data-active="true">Simulate Working (Beam Active)</button>
    <button type="button" class="pv-btn" id="pv-overview-btn">Usage Overview</button>
    <button type="button" class="pv-btn" id="pv-settings-btn">Settings</button>
    <span style="color: var(--text-tertiary)">Live telemetry from ~/.codex</span>
  </div>
  <div class="pv-shell">
    <nav class="pv-rail" data-app-navigation-rail="true" aria-label="App Navigation">
      <div class="pv-rail-list" data-appearance="plain">
        <button type="button" class="pv-rail-item" title="Home">⌂</button>
        <button type="button" class="pv-rail-item" title="Threads">☰</button>
      </div>
    </nav>
    <aside class="pv-sidebar" data-sidebar-navigation-root="true" id="pv-sidebar"></aside>
    <main class="pv-main">
      <div class="pv-messages">
        <div data-turn-key="turn-1" data-message-author-role="user" class="pv-user-wrap">
          <div class="cb-mock-user-bubble">
            <p>Add an animated working beam, outer quota halo, and bottom-right token telemetry pills to my Codex Desktop client.</p>
          </div>
        </div>
        <div data-turn-key="turn-2" data-message-author-role="assistant" class="pv-assistant-msg">
          <p><strong>Codex Beauty</strong> overlay is now mounted. Hover or click the <strong>Context Ring</strong>, <strong>Speedometer</strong>, or <strong>Dual-Ring Quota</strong> pill below to inspect live session metrics.</p>
          <p>Click the sparkles icon on the left navigation rail to customize shader palettes, sidebar beams, unread monitoring, and custom CSS in real time.</p>
        </div>
        <div data-turn-key="turn-3" data-message-author-role="user" class="pv-user-wrap">
          <div class="cb-mock-user-bubble">
            <p>Highlight active sidebar threads, show unread indicators, and add a floating turn outline with turn stats.</p>
          </div>
        </div>
        <div data-turn-key="turn-4" data-message-author-role="assistant" class="pv-assistant-msg">
          <p>Floating turn outline navigation is active on the right edge (hover to expand and jump to any prompt), and the running/unread monitor group is pinned at the top of the sidebar.</p>
        </div>
      </div>
      <div class="pv-composer-wrap">
        <div class="pv-composer-frame">
          <div data-composer-body="true">
            <div class="ProseMirror" contenteditable="true" data-codex-composer="true">Ask Codex anything...</div>
          </div>
          <div class="pv-composer-footer" data-composer-footer-responsive="true">
            <div class="pv-footer-left">
              <span>+</span>
              <span id="pv-model-pill">GPT-6.2-Sol</span>
            </div>
            <div class="pv-footer-right">
              <button type="button" class="pv-send-btn" aria-label="Send to Chat">↑</button>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
  <script>
    (function(){
      var threads = ${safeThreads};
      var sb = document.getElementById('pv-sidebar');
      var title = document.createElement('div');
      title.className = 'pv-sb-title';
      title.textContent = 'RECENT CODEX THREADS';
      sb.appendChild(title);
      threads.forEach(function(t, idx) {
        var a = document.createElement('a');
        a.className = 'pv-sb-item';
        a.href = '#thread-' + t.id;
        a.setAttribute('data-app-action-sidebar-thread-row', '');
        a.setAttribute('data-app-action-sidebar-thread-id', 'local:' + t.id);
        a.setAttribute('data-app-action-sidebar-thread-title', t.title);
        a.setAttribute('data-sidebar-destination', '/thread/' + t.id);
        if (idx === 0) {
          a.setAttribute('aria-current', 'page');
          a.setAttribute('selected', '');
          a.setAttribute('data-app-action-sidebar-thread-selected', 'true');
        }
        a.innerHTML = '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1"></span>';
        a.firstChild.textContent = t.title;
        a.addEventListener('click', function(ev) {
          ev.preventDefault();
          sb.querySelectorAll('.pv-sb-item').forEach(function(n) {
            n.removeAttribute('aria-current');
            n.removeAttribute('selected');
            n.removeAttribute('data-app-action-sidebar-thread-selected');
          });
          a.setAttribute('aria-current', 'page');
          a.setAttribute('selected', '');
          a.setAttribute('data-app-action-sidebar-thread-selected', 'true');
          if (window.__codexBeautyPreviewApi) window.__codexBeautyPreviewApi.setThread(t.id);
        });
        sb.appendChild(a);
      });

      var working = true;
      var workBtn = document.getElementById('pv-work-btn');
      document.getElementById('pv-theme-btn').addEventListener('click', function() {
        document.documentElement.classList.toggle('dark');
      });
      workBtn.addEventListener('click', function() {
        working = !working;
        workBtn.setAttribute('data-active', working ? 'true' : 'false');
        workBtn.textContent = working ? 'Simulate Working (Beam Active)' : 'Idle State (Click for Beam)';
        if (window.__codexBeautyPreviewApi) window.__codexBeautyPreviewApi.setWorking(working);
      });
      document.getElementById('pv-overview-btn').addEventListener('click', function() {
        if (window.__codexBeautyPreviewApi) window.__codexBeautyPreviewApi.openModal('overview');
      });
      document.getElementById('pv-settings-btn').addEventListener('click', function() {
        if (window.__codexBeautyPreviewApi) window.__codexBeautyPreviewApi.openModal('settings');
      });
      window.addEventListener('load', function() {
        if (window.__codexBeautyPreviewApi) window.__codexBeautyPreviewApi.setWorking(true);
      });
    })();
  </script>
  <script src="/codex-beauty.js"></script>
</body>
</html>`;
}

export function startPreviewServer({ port = 4177, host = '127.0.0.1' } = {}) {
  const settingsStore = createSettingsStore();
  const dataService = createCodexDataService();
  const rpcHandler = createRpcHandler({ settingsStore, dataService });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${host}:${port}`);

    if (req.method === 'GET' && url.pathname === '/') {
      const threads = dataService.listThreads();
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(buildPreviewHtml(threads));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/codex-beauty.js') {
      const initial = await rpcHandler('getInitialState', { threadId: url.searchParams.get('threadId') || '' });
      const { code } = buildClientBundle({ initial });
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(code);
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/initial') {
      const result = await rpcHandler('getInitialState', { threadId: url.searchParams.get('threadId') || '' });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(result));
      return;
    }

    if (req.method === 'GET' && url.pathname === '/api/dashboard') {
      const result = await rpcHandler('getDashboard', { force: url.searchParams.get('force') === '1' });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(result));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/rpc') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      try {
        const body = JSON.parse(raw || '{}');
        const result = await rpcHandler(body.method, body.payload || {});
        res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: true, result }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify({ ok: false, error: err.message }));
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const actualPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({
        server,
        port: actualPort,
        url: `http://${host}:${actualPort}`,
        close: () => new Promise(r => server.close(() => r()))
      });
    });
  });
}
