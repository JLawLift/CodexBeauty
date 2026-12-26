(function () {
  var SB_PALETTES = {
    gemini: ['#4285f4', '#9b72cb', '#ea4335', '#fbbc05', '#34a853', '#4285f4'],
    aurora: ['#29e09e', '#26bdff', '#7561fa', '#db70fa', '#26bdff', '#29e09e'],
    colorful: ['#33d170', '#2e94f2', '#ad57f2', '#fa57a3', '#fa9e38', '#33d170'],
    neon: ['#00d6fa', '#4766ff', '#d133fa', '#fa3394', '#4766ff', '#00d6fa']
  };

  var READ_STORE_KEY = 'cb_read_watermarks_v1';
  var READ_MONITOR_KEY = 'cb_read_monitor_v1';

  function loadRetainedRead() {
    try {
      var raw = localStorage.getItem(READ_MONITOR_KEY);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter(function (x) { return x && x.id; }).slice(0, 20) : [];
    } catch {
      return [];
    }
  }

  function saveRetainedRead(list) {
    try {
      var safe = Array.isArray(list) ? list.filter(function (x) { return x && x.id; }).slice(0, 20) : [];
      localStorage.setItem(READ_MONITOR_KEY, JSON.stringify(safe));
    } catch {}
  }

  function retainReadItems(items) {
    if (!Array.isArray(items) || items.length === 0) return;
    var existing = loadRetainedRead();
    var seen = new Set();
    var next = [];
    items.forEach(function (it) {
      if (!it || !it.id || seen.has(it.id)) return;
      seen.add(it.id);
      next.push({
        id: it.id,
        rawTid: it.rawTid || '',
        title: it.title || it.id,
        shortModel: it.shortModel || '',
        updatedAtMs: it.updatedAtMs || Date.now()
      });
    });
    existing.forEach(function (it) {
      if (!it || !it.id || seen.has(it.id)) return;
      seen.add(it.id);
      next.push(it);
    });
    saveRetainedRead(next.slice(0, 20));
  }

  function removeRetainedRead(threadId) {
    if (!threadId) return;
    saveRetainedRead(loadRetainedRead().filter(function (x) { return x.id !== threadId; }));
  }

  function clearRetainedRead() {
    saveRetainedRead([]);
  }

  function loadReadWatermarks() {
    try {
      var raw = localStorage.getItem(READ_STORE_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveReadWatermarks(map) {
    try {
      var keys = Object.keys(map);
      if (keys.length > 150) {
        var trimmed = {};
        keys.slice(-150).forEach(function (k) { trimmed[k] = map[k]; });
        map = trimmed;
      }
      localStorage.setItem(READ_STORE_KEY, JSON.stringify(map));
    } catch {}
  }

  function markThreadRead(threadId, watermark) {
    if (!threadId) return;
    var map = loadReadWatermarks();
    map[threadId] = String(watermark || 'read');
    saveReadWatermarks(map);
  }

  function isThreadDismissed(threadId, watermark, map) {
    if (!threadId || !map) return false;
    var saved = map[threadId];
    if (!saved) return false;
    return !watermark || saved === String(watermark) || saved === '*';
  }

  function resolveStops(paletteKey, quotaTone) {
    if (paletteKey === 'quota') {
      if (quotaTone === 'critical') return ['#dc2626', '#ef4444', '#f87171', '#f87171', '#ef4444', '#dc2626'];
      if (quotaTone === 'warning') return ['#d97706', '#f59e0b', '#fbbf24', '#fbbf24', '#f59e0b', '#d97706'];
      return ['#0d9488', '#10b981', '#34d399', '#34d399', '#10b981', '#0d9488'];
    }
    if (paletteKey === 'accent') {
      return [
        'var(--cb-primary)',
        'color-mix(in srgb, var(--cb-primary) 78%, #fff)',
        '#ffffff',
        'color-mix(in srgb, var(--cb-primary) 78%, #fff)',
        'var(--cb-primary)',
        'var(--cb-primary)'
      ];
    }
    return SB_PALETTES[paletteKey] || SB_PALETTES.gemini;
  }

  function createBeamLayer(styleMode) {
    var layer = document.createElement('div');
    layer.className = 'cb-sb-beam-layer';
    layer.setAttribute('data-cb-root', 'sidebar-beam');
    layer.setAttribute('data-style', styleMode || 'sweep');
    layer.setAttribute('aria-hidden', 'true');

    var glow = document.createElement('div');
    glow.className = 'cb-sb-beam-glow';
    var glowFade = document.createElement('div');
    glowFade.className = 'cb-sb-fade';
    var glowSlide = document.createElement('div');
    glowSlide.className = 'cb-sb-slide';
    var plume = document.createElement('div');
    plume.className = 'cb-sb-plume';
    glowSlide.appendChild(plume);
    glowFade.appendChild(glowSlide);
    ['cb-sb-p1', 'cb-sb-p2', 'cb-sb-p3'].forEach(function (cls) {
      var p = document.createElement('div');
      p.className = cls;
      glow.appendChild(p);
    });
    glow.appendChild(glowFade);

    var border = document.createElement('div');
    border.className = 'cb-sb-beam-border';
    var borderFade = document.createElement('div');
    borderFade.className = 'cb-sb-fade';
    var borderSlide = document.createElement('div');
    borderSlide.className = 'cb-sb-slide';
    var edge = document.createElement('div');
    edge.className = 'cb-sb-edge';
    borderSlide.appendChild(edge);
    borderFade.appendChild(borderSlide);
    ['cb-sb-p1', 'cb-sb-p2', 'cb-sb-p3'].forEach(function (cls) {
      var p = document.createElement('div');
      p.className = cls;
      border.appendChild(p);
    });
    border.appendChild(borderFade);

    layer.appendChild(glow);
    layer.appendChild(border);
    return layer;
  }

  function extractThreadId(el) {
    var tidAttr = el.getAttribute('data-app-action-sidebar-thread-id') || '';
    if (tidAttr) {
      var m0 = tidAttr.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
      if (m0) return m0[1];
      return tidAttr.replace(/^[^:]+:/, '');
    }
    var dest = el.getAttribute('data-sidebar-destination') || '';
    var href = el.getAttribute('href') || '';
    var raw = dest + ' ' + href;
    var m = raw.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    if (m) return m[1];
    var m2 = raw.match(/\/(?:thread|c)\/([a-zA-Z0-9_-]{6,})/);
    return m2 ? m2[1] : '';
  }

  function normalizeThreadId(threadId) {
    var value = String(threadId || '');
    var match = value.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
    return match ? match[1].toLowerCase() : value.replace(/^[^:]+:/, '');
  }

  function findSidebarRows() {
    var rows = document.querySelectorAll('[data-app-action-sidebar-thread-row]');
    if (rows && rows.length > 0) return rows;
    return document.querySelectorAll(
      '[data-sidebar-navigation-root] [data-sidebar-destination], nav a[href*="/thread/"]'
    );
  }

  function navigateToThread(threadId) {
    if (!threadId) return;
    var rows = findSidebarRows();
    for (var i = 0; i < rows.length; i++) {
      if (extractThreadId(rows[i]) === threadId) {
        var btn = rows[i].matches('button, a') ? rows[i] : (rows[i].querySelector('button[data-interactive-row-button="true"], button, a') || rows[i]);
        btn.click();
        return;
      }
    }
  }

  function applyRowBeam(el, active, waiting, styleMode, stops, speedScale) {
    var existing = el.querySelector(':scope > .cb-sb-beam-layer');
    if (!active) {
      if (existing) existing.parentElement.removeChild(existing);
      el.removeAttribute('data-cb-sb-running');
      el.removeAttribute('data-cb-sb-state');
      return;
    }
    el.setAttribute('data-cb-sb-running', 'true');
    el.setAttribute('data-cb-sb-state', waiting ? 'waiting' : 'running');
    el.style.setProperty('--cb-sb-speed', String(speedScale));
    for (var s = 0; s < 6; s++) {
      el.style.setProperty('--cb-stop-' + s, stops[s]);
    }
    if (!existing) {
      existing = createBeamLayer(styleMode);
      el.appendChild(existing);
    } else if (existing.getAttribute('data-style') !== styleMode) {
      existing.setAttribute('data-style', styleMode);
    }
  }

  function extractRowTitle(el) {
    if (!el) return '';
    var btn = el.querySelector('[data-thread-title-trigger] button[aria-label], button[aria-label]');
    var lbl = btn ? (btn.getAttribute('aria-label') || '') : '';
    if (lbl && lbl.trim()) return lbl.replace(/\s+/g, ' ').trim();
    return (el.innerText || '').replace(/\s+/g, ' ').trim();
  }

  function detectRowDomRunning(el) {
    if (!el) return false;
    return Boolean(
      el.querySelector(
        '[data-loading-indicator], [class*="animate-spin"], [data-status="running"], [role="status"][aria-label*="\u5904\u7406"], [role="status"][aria-label*="\u8fd0\u884c"], [role="status"][aria-label*="Running" i], [role="status"][aria-label*="Working" i]'
      )
    );
  }

  function buildThreadRoutePath(tid, rawTid) {
    var raw = String(rawTid || '');
    if (raw.indexOf('client-new-thread') !== -1 || !tid) return '/';
    if (raw.indexOf('remote:') === 0) return '/remote/' + encodeURIComponent(tid);
    return '/local/' + encodeURIComponent(tid);
  }

  function createPopoutIconSvg() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '13');
    svg.setAttribute('height', '13');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    var box = document.createElementNS(ns, 'path');
    box.setAttribute('d', 'M9.5 2.5H13.5V6.5M13.5 2.5L7.5 8.5M12.5 9.5V12C12.5 12.8284 11.8284 13.5 11 13.5H4C3.17157 13.5 2.5 12.8284 2.5 12V5C2.5 4.17157 3.17157 3.5 4 3.5H6.5');
    box.setAttribute('stroke', 'currentColor');
    box.setAttribute('stroke-width', '1.4');
    box.setAttribute('stroke-linecap', 'round');
    box.setAttribute('stroke-linejoin', 'round');
    svg.appendChild(box);
    return svg;
  }

  function applyRowPopout(el, enabled, lang, onOpenNewWindow) {
    var rawTid = el.getAttribute('data-app-action-sidebar-thread-id') || '';
    var tid = extractThreadId(el);
    var route = buildThreadRoutePath(tid, rawTid);
    el.__cbPopoutRoute = route;
    el.__cbPopoutEnabled = Boolean(enabled && typeof onOpenNewWindow === 'function');
    el.__cbPopoutFn = onOpenNewWindow;
    if (!el.__cbAuxWired) {
      el.__cbAuxWired = true;
      el.addEventListener('auxclick', function (ev) {
        if (ev.button === 1 && el.__cbPopoutEnabled && typeof el.__cbPopoutFn === 'function') {
          ev.preventDefault();
          ev.stopPropagation();
          el.__cbPopoutFn(el.__cbPopoutRoute || '/');
        }
      });
    }

    var existing = el.querySelector(':scope > .cb-sb-popout-btn');
    if (!el.__cbPopoutEnabled || (!tid && rawTid.indexOf('client-new-thread') === -1)) {
      if (existing && existing.parentElement) existing.parentElement.removeChild(existing);
      el.removeAttribute('data-cb-sb-has-popout');
      return;
    }

    el.setAttribute('data-cb-sb-has-popout', 'true');
    var tipText = CB.uiText ? CB.uiText(lang || 'en', '在新窗口打开', 'Open in new window') : 'Open in new window';
    if (!existing) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cb-sb-popout-btn';
      btn.setAttribute('data-cb-root', 'sb-popout-btn');
      btn.setAttribute('data-testid', 'cb-sb-popout-btn');
      btn.title = tipText;
      btn.setAttribute('aria-label', tipText);
      btn.appendChild(createPopoutIconSvg());
      btn.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof el.__cbPopoutFn === 'function') {
          el.__cbPopoutFn(el.__cbPopoutRoute || '/');
        }
      });
      el.appendChild(btn);
    } else if (existing.title !== tipText) {
      existing.title = tipText;
      existing.setAttribute('aria-label', tipText);
    }
  }

  function applyRowUnread(el, showUnread) {
    var dot = el.querySelector(':scope > .cb-sb-unread-dot');
    if (!showUnread) {
      if (dot) dot.parentElement.removeChild(dot);
      el.removeAttribute('data-cb-sb-unread');
      return;
    }
    el.setAttribute('data-cb-sb-unread', 'true');
    if (!dot) {
      dot = document.createElement('span');
      dot.className = 'cb-sb-unread-dot';
      dot.setAttribute('data-cb-root', 'sb-unread-dot');
      dot.setAttribute('aria-hidden', 'true');
      el.appendChild(dot);
    }
  }

  function syncSidebarBeams(opts) {
    var enabled = Boolean(opts && opts.enabled);
    var showUnreadDots = Boolean(opts && opts.showUnreadDots);
    var preview = Boolean(opts && opts.preview);
    var currentTid = (opts && opts.currentThreadId) || '';

    var runningMap = new Map();
    var rList = Array.isArray(opts && opts.runningThreads) ? opts.runningThreads : [];
    for (var i = 0; i < rList.length; i++) {
      if (rList[i] && rList[i].id) runningMap.set(rList[i].id, rList[i]);
    }

    var wmMap = loadReadWatermarks();
    var unreadSet = new Set();
    var uList = Array.isArray(opts && opts.unreadThreads) ? opts.unreadThreads : [];
    for (var u = 0; u < uList.length; u++) {
      var ut = uList[u];
      if (ut && ut.id && ut.id !== currentTid && !isThreadDismissed(ut.id, ut.watermark, wmMap)) {
        unreadSet.add(ut.id);
      }
    }

    var candidates = findSidebarRows();
    var stops = resolveStops((opts && opts.palette) || 'gemini', (opts && opts.quotaTone) || '');
    var speedScale = Math.max(0.25, Math.min(2, (Number(opts && opts.speed) || 100) / 100));
    var styleMode = (opts && opts.style) || 'sweep';
    var multiWindow = Boolean(opts && opts.multiWindowActions);
    var lang = (opts && opts.language) || 'en';
    var onOpenNewWindow = opts && opts.onOpenNewWindow;

    var activeMatched = false;
    for (var j = 0; j < candidates.length; j++) {
      var el = candidates[j];
      var tid = extractThreadId(el);
      var runInfo = tid ? runningMap.get(tid) : null;
      var domRunning = detectRowDomRunning(el);
      var isSelected = el.getAttribute('data-app-action-sidebar-thread-selected') === 'true' ||
        el.getAttribute('aria-current') === 'page' ||
        el.hasAttribute('selected');
      var shouldBeam = enabled && (Boolean(runInfo) || domRunning || (preview && isSelected && !activeMatched));
      if (preview && isSelected && shouldBeam) activeMatched = true;

      applyRowBeam(el, shouldBeam, Boolean(runInfo && runInfo.awaitingApproval), styleMode, stops, speedScale);
      applyRowUnread(el, showUnreadDots && !shouldBeam && Boolean(tid && unreadSet.has(tid)));
      applyRowPopout(el, multiWindow, lang, onOpenNewWindow);
    }
  }

  function findSidebarMonitorHost() {
    var sb = document.querySelector('[data-sidebar-navigation-root]');
    if (!sb) return null;
    var divs = sb.querySelectorAll('div');
    for (var i = 0; i < divs.length; i++) {
      var cs = getComputedStyle(divs[i]);
      var r = divs[i].getBoundingClientRect();
      if ((cs.overflowY === 'auto' || cs.overflowY === 'scroll') && r.height > 150 && r.width > 120) {
        return divs[i];
      }
    }
    return sb;
  }

  function fmtRelTime(ms, lang) {
    if (!ms) return '';
    var diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60000));
    if (diffMin < 60) return lang === 'zh-CN' ? diffMin + '分' : diffMin + 'm';
    var h = Math.floor(diffMin / 60);
    if (h < 24) return lang === 'zh-CN' ? h + '时' : h + 'h';
    var d = Math.floor(h / 24);
    return lang === 'zh-CN' ? d + '天' : d + 'd';
  }

  var lastMonitorSig = '';
  function syncSidebarMonitor(opts) {
    var h = CB.h;
    var uiText = CB.uiText;
    var lang = (opts && opts.language) || 'en';
    var enabled = Boolean(opts && opts.enabled);
    var showUnread = Boolean(opts && opts.showUnread);
    var preview = Boolean(opts && opts.preview);
    var currentTid = (opts && opts.currentThreadId) || '';

    var wmMap = loadReadWatermarks();
    var running = [];
    var runningById = new Map();
    var rawRunning = Array.isArray(opts && opts.runningThreads) ? opts.runningThreads : [];
    for (var ri = 0; ri < rawRunning.length; ri++) {
      var rawItem = rawRunning[ri];
      var runningKey = rawItem && normalizeThreadId(rawItem.id);
      if (!runningKey) continue;
      var existingRunning = runningById.get(runningKey);
      if (existingRunning) {
        existingRunning.awaitingApproval = Boolean(existingRunning.awaitingApproval || rawItem.awaitingApproval);
        existingRunning.rawTid = existingRunning.rawTid || rawItem.rawTid;
        existingRunning.title = existingRunning.title || rawItem.title;
        existingRunning.shortModel = existingRunning.shortModel || rawItem.shortModel;
        continue;
      }
      runningById.set(runningKey, rawItem);
      running.push(rawItem);
    }
    var domRows = findSidebarRows();
    for (var dr = 0; dr < domRows.length; dr++) {
      var rel = domRows[dr];
      if (!detectRowDomRunning(rel)) continue;
      var dtid = extractThreadId(rel);
      var drawTid = rel.getAttribute('data-app-action-sidebar-thread-id') || '';
      var runningKey = normalizeThreadId(dtid || drawTid);
      if (runningKey && runningById.has(runningKey)) {
        runningById.get(runningKey).rawTid = drawTid;
        continue;
      }
      var item = {
        id: dtid || drawTid,
        rawTid: drawTid,
        title: extractRowTitle(rel) || dtid || uiText(lang, '进行中会话', 'Running thread'),
        shortModel: '',
        awaitingApproval: false
      };
      if (item.id) {
        runningById.set(normalizeThreadId(item.id), item);
        running.push(item);
      }
    }

    var keepRead = Boolean(opts && opts.keepReadInMonitor);
    var rawUnread = Array.isArray(opts && opts.unreadThreads) ? opts.unreadThreads : [];
    var unread = showUnread
      ? rawUnread.filter(function (u) {
          return u && u.id && u.id !== currentTid && !runningById.has(u.id) && !isThreadDismissed(u.id, u.watermark, wmMap);
        })
      : [];
    var unreadIdSet = new Set(unread.map(function (u) { return u.id; }));

    if (preview && running.length === 0) {
      running.push({
        id: currentTid || 'preview-running',
        title: uiText(lang, '示例：正在运行的任务流光预览', 'Preview: Active running task'),
        shortModel: 'GPT-6',
        awaitingApproval: false,
        isPreview: true
      });
    }

    var retained = [];
    if (keepRead) {
      var rawRetained = loadRetainedRead();
      var cleanedRetained = rawRetained.filter(function (r) {
        return r && r.id && !runningById.has(r.id) && !unreadIdSet.has(r.id);
      });
      if (cleanedRetained.length !== rawRetained.length) {
        saveRetainedRead(cleanedRetained);
      }
      retained = cleanedRetained.slice(0, 20);
    }

    var existing = document.querySelector('[data-cb-root="sidebar-monitor"]');
    if (!enabled || (running.length === 0 && unread.length === 0 && retained.length === 0)) {
      if (existing && existing.parentElement) existing.parentElement.removeChild(existing);
      lastMonitorSig = '';
      return { runningCount: running.length, unreadCount: unread.length };
    }

    var host = findSidebarMonitorHost();
    if (!host) {
      return { runningCount: running.length, unreadCount: unread.length };
    }

    if (!existing) {
      existing = document.createElement('div');
      existing.className = 'cb-run-group';
      existing.setAttribute('data-cb-root', 'sidebar-monitor');
    }
    if (existing.parentElement !== host) {
      host.insertBefore(existing, host.firstChild);
    }

    var stops = resolveStops((opts && opts.palette) || 'gemini', (opts && opts.quotaTone) || '');
    var speedScale = Math.max(0.25, Math.min(2, (Number(opts && opts.speed) || 100) / 100));
    var styleMode = (opts && opts.style) || 'sweep';
    var multiWindow = Boolean(opts && opts.multiWindowActions && typeof opts.onOpenNewWindow === 'function');
    var onOpenNewWindow = opts && opts.onOpenNewWindow;
    var popoutTip = uiText(lang, '在新窗口打开', 'Open in new window');

    var sig = JSON.stringify([
      lang,
      styleMode,
      opts && opts.palette,
      opts && opts.speed,
      opts && opts.beamEnabled,
      multiWindow,
      keepRead,
      running.map(function (r) { return r.id + ':' + (r.awaitingApproval ? 1 : 0) + ':' + (r.title || ''); }),
      unread.map(function (u) { return u.id + ':' + u.watermark; }),
      retained.map(function (r) { return r.id + ':' + (r.title || ''); })
    ]);

    if (sig === lastMonitorSig) {
      return { runningCount: running.length, unreadCount: unread.length };
    }
    lastMonitorSig = sig;
    existing.innerHTML = '';

    function appendPopoutAction(children, item) {
      if (!multiWindow || item.isPreview) return;
      var act = h('span', {
        role: 'button',
        tabIndex: 0,
        className: 'cb-run-popout-btn',
        'data-testid': 'cb-run-popout-btn',
        title: popoutTip,
        'aria-label': popoutTip,
        onClick: function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          onOpenNewWindow(buildThreadRoutePath(item.id, item.rawTid || ''));
        }
      });
      act.appendChild(createPopoutIconSvg());
      children.push(act);
    }

    if (running.length > 0) {
      var runSec = h('div', { className: 'cb-run-sec' }, [
        h('div', { className: 'cb-run-head' }, [
          h('span', { className: 'cb-run-head-left' }, [
            h('span', { text: uiText(lang, '进行中任务', 'Running tasks') }),
            h('span', { className: 'cb-run-count', text: String(running.length) })
          ])
        ])
      ]);
      running.forEach(function (item) {
        var rowChildren = [
          h('span', { className: 'cb-run-dot', 'data-state': item.awaitingApproval ? 'waiting' : 'running' }),
          h('span', { className: 'cb-run-title', text: item.title || item.id }),
          item.shortModel && h('span', { className: 'cb-run-meta', text: item.shortModel })
        ];
        appendPopoutAction(rowChildren, item);
        var btn = h('button', {
          type: 'button',
          className: 'cb-run-item',
          onClick: function () {
            if (!item.isPreview) navigateToThread(item.id);
          }
        }, rowChildren);
        if (opts && opts.beamEnabled) {
          applyRowBeam(btn, true, Boolean(item.awaitingApproval), styleMode, stops, speedScale);
        }
        runSec.appendChild(btn);
      });
      existing.appendChild(runSec);
    }

    if (unread.length > 0) {
      var unSec = h('div', { className: 'cb-run-sec' }, [
        h('div', { className: 'cb-run-head' }, [
          h('span', { className: 'cb-run-head-left' }, [
            h('span', { text: uiText(lang, '未读已完成', 'Unread completed') }),
            h('span', { className: 'cb-run-count', text: String(unread.length) })
          ]),
          h('button', {
            type: 'button',
            className: 'cb-run-clear-btn',
            onClick: function () {
              var map = loadReadWatermarks();
              unread.forEach(function (u) { map[u.id] = String(u.watermark || '*'); });
              saveReadWatermarks(map);
              if (keepRead) retainReadItems(unread);
              lastMonitorSig = '';
              if (opts && typeof opts.onReadChanged === 'function') opts.onReadChanged();
            },
            text: uiText(lang, '全部已读', 'Clear all')
          })
        ])
      ]);
      unread.forEach(function (item) {
        var rowChildren = [
          h('span', { className: 'cb-run-dot', 'data-state': 'unread' }),
          h('span', { className: 'cb-run-title', text: item.title || item.id }),
          h('span', { className: 'cb-run-meta', text: fmtRelTime(item.updatedAtMs, lang) })
        ];
        appendPopoutAction(rowChildren, item);
        var btn = h('button', {
          type: 'button',
          className: 'cb-run-item',
          onClick: function () {
            markThreadRead(item.id, item.watermark || '*');
            if (keepRead) retainReadItems([item]);
            navigateToThread(item.id);
            lastMonitorSig = '';
            if (opts && typeof opts.onReadChanged === 'function') opts.onReadChanged();
          }
        }, rowChildren);
        unSec.appendChild(btn);
      });
      existing.appendChild(unSec);
    }

    if (keepRead && retained.length > 0) {
      var retSec = h('div', { className: 'cb-run-sec', 'data-testid': 'cb-retained-read-sec' }, [
        h('div', { className: 'cb-run-head' }, [
          h('span', { className: 'cb-run-head-left' }, [
            h('span', { text: uiText(lang, '已读保留', 'Recently read') }),
            h('span', { className: 'cb-run-count', text: String(retained.length) })
          ]),
          h('button', {
            type: 'button',
            className: 'cb-run-clear-btn',
            'data-testid': 'cb-clear-retained-btn',
            onClick: function () {
              clearRetainedRead();
              lastMonitorSig = '';
              if (opts && typeof opts.onReadChanged === 'function') opts.onReadChanged();
            },
            text: uiText(lang, '清空已读', 'Clear read')
          })
        ])
      ]);
      retained.forEach(function (item) {
        var rowChildren = [
          h('span', { className: 'cb-run-dot', 'data-state': 'read' }),
          h('span', { className: 'cb-run-title', text: item.title || item.id }),
          item.updatedAtMs && h('span', { className: 'cb-run-meta', text: fmtRelTime(item.updatedAtMs, lang) })
        ];
        appendPopoutAction(rowChildren, item);
        rowChildren.push(h('span', {
          role: 'button',
          tabIndex: 0,
          className: 'cb-run-dismiss-btn',
          'data-testid': 'cb-run-dismiss-btn',
          title: uiText(lang, '从监控组移除', 'Remove from monitor'),
          text: '×',
          onClick: function (ev) {
            ev.preventDefault();
            ev.stopPropagation();
            removeRetainedRead(item.id);
            lastMonitorSig = '';
            if (opts && typeof opts.onReadChanged === 'function') opts.onReadChanged();
          }
        }));
        var btn = h('button', {
          type: 'button',
          className: 'cb-run-item cb-run-item-read',
          onClick: function () {
            navigateToThread(item.id);
          }
        }, rowChildren);
        retSec.appendChild(btn);
      });
      existing.appendChild(retSec);
    }

    return { runningCount: running.length, unreadCount: unread.length };
  }

  function disposeSidebarUi() {
    lastMonitorSig = '';
    var mon = document.querySelector('[data-cb-root="sidebar-monitor"]');
    if (mon && mon.parentElement) mon.parentElement.removeChild(mon);
    var rows = findSidebarRows();
    for (var i = 0; i < rows.length; i++) {
      applyRowBeam(rows[i], false);
      applyRowUnread(rows[i], false);
      applyRowPopout(rows[i], false);
    }
  }

  CB.markThreadRead = markThreadRead;
  CB.resolveSidebarStops = resolveStops;
  CB.createSidebarBeamLayer = createBeamLayer;
  CB.syncSidebarBeams = syncSidebarBeams;
  CB.syncSidebarMonitor = syncSidebarMonitor;
  CB.disposeSidebarUi = disposeSidebarUi;
})();
