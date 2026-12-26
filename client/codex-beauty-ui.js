(function () {
  var BUBBLE_PRESETS = {
    blue: '#3b82f6',
    emerald: '#10b981',
    violet: '#8b5cf6',
    amber: '#f59e0b',
    rose: '#f43f5e'
  };

  function createRpcBridge() {
    var pending = new Map();
    var seq = 0;

    globalThis.__codexBeautyResolve = function (msg) {
      if (!msg || msg.id == null) return;
      var entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.ok) entry.resolve(msg.result);
      else entry.reject(new Error(msg.error || 'RPC error'));
    };

    function callCdp(method, payload, timeoutMs) {
      return new Promise(function (resolve, reject) {
        var id = ++seq;
        var timer = setTimeout(function () {
          pending.delete(id);
          reject(new Error('RPC timeout: ' + method));
        }, timeoutMs || 5000);
        pending.set(id, { resolve: resolve, reject: reject, timer: timer });
        globalThis.__codexBeautyRpc(JSON.stringify({ id: id, method: method, payload: payload || {} }));
      });
    }

    function callHttp(method, payload) {
      return fetch('/api/rpc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: method, payload: payload || {} })
      }).then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      }).then(function (data) {
        if (!data.ok) throw new Error(data.error || 'API error');
        return data.result;
      });
    }

    return function request(method, payload, timeoutMs) {
      if (typeof globalThis.__codexBeautyRpc === 'function') {
        return callCdp(method, payload, timeoutMs);
      }
      return callHttp(method, payload);
    };
  }

  function detectThemeDark() {
    var doc = document.documentElement;
    if (doc.classList.contains('dark') || doc.getAttribute('data-theme') === 'dark') return true;
    try {
      var bg = getComputedStyle(document.body || doc).backgroundColor;
      var m = bg && bg.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      if (m) {
        var lum = (0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3])) / 255;
        if (lum < 0.42) return true;
      }
    } catch {}
    return false;
  }

  function detectCurrentThreadId() {
    var selectedRow = document.querySelector('[data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-selected="true"], [data-app-action-sidebar-thread-row][data-app-action-sidebar-thread-active="true"]');
    if (selectedRow) {
      var rawTid = selectedRow.getAttribute('data-app-action-sidebar-thread-id') || '';
      var uuidMatch = rawTid.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
      if (uuidMatch) return uuidMatch[1];
      if (rawTid) return rawTid.replace(/^[^:]+:/, '');
    }
    var path = (globalThis.location && globalThis.location.pathname) || '';
    var m = path.match(/\/(?:thread|c)\/([a-zA-Z0-9_-]{6,})/);
    if (m) return m[1];
    var activeSb = document.querySelector('[data-sidebar-destination][aria-current="page"], [data-sidebar-destination][selected]');
    if (activeSb) {
      var raw = (activeSb.getAttribute('data-sidebar-destination') || '') + ' ' + (activeSb.getAttribute('href') || '');
      var m2 = raw.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
      if (m2) return m2[1];
    }
    return '';
  }

  function findVisible(selector) {
    var list = document.querySelectorAll(selector);
    for (var i = 0; i < list.length; i++) {
      var r = list[i].getBoundingClientRect();
      if (r && r.width >= 40 && r.height >= 20) return list[i];
    }
    return list[0] || null;
  }

  function findComposerElements() {
    var pm = findVisible('[data-composer-body] .ProseMirror[contenteditable="true"], .ProseMirror[contenteditable="true"], textarea[data-codex-composer-request]');
    var body = findVisible('[data-composer-body]');
    var clf = findVisible('[class*="ComposerLayoutFooter"][data-composer-footer-responsive]');
    var footer = null;
    var footerMode = 'default';
    var footerHost = null;

    if (clf) {
      var inlineRow = clf.querySelector(':scope > .row-start-2');
      if (inlineRow) {
        footer = inlineRow;
        footerMode = 'multiline-inline';
        footerHost = inlineRow;
      } else if ((clf.className || '').indexOf('SingleLineFooter') !== -1) {
        footer = clf;
        footerMode = 'singleline-grid';
        footerHost = clf;
      } else {
        footer = clf;
        footerHost = clf;
      }
    } else {
      footer = findVisible('[data-composer-footer-responsive]:not(.ComposerFooter-WlpjXt)') ||
        findVisible('.ComposerFooter-WlpjXt[data-composer-footer-responsive]');
      footerHost = footer;
    }

    var frame = null;
    var anchor = body || pm || clf || footer;
    if (anchor) {
      var cur = anchor;
      for (var i = 0; i < 6 && cur && cur !== document.body; i++) {
        var cs = getComputedStyle(cur);
        var br = parseFloat(cs.borderRadius) || 0;
        var rect = cur.getBoundingClientRect();
        var hasBorderOrBg = (cs.borderStyle !== 'none' && cs.borderWidth !== '0px') ||
          (cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)' && cs.backgroundColor !== 'transparent');
        if (br >= 12 && rect.width >= 260 && rect.height >= 44 && hasBorderOrBg) {
          frame = cur;
          break;
        }
        cur = cur.parentElement;
      }
      if (!frame) frame = (body && body.parentElement) || (pm && pm.parentElement) || anchor;
    }

    if (!footer && frame) {
      var buttons = frame.querySelectorAll('button');
      if (buttons.length > 0) {
        footer = buttons[buttons.length - 1].parentElement;
        footerHost = footer;
      }
    }

    return { frame: frame, footer: footer, footerMode: footerMode, footerHost: footerHost, isCodexComposer: Boolean(pm && (pm.hasAttribute('data-codex-composer') || pm.matches('textarea[data-codex-composer-request]'))) };
  }

  function detectDomWorking(frame) {
    if (!frame) return false;
    var stopBtn = frame.querySelector('button[aria-label*="Stop" i], button[aria-label*="\u505c\u6b62"], [data-testid*="stop" i]');
    return Boolean(stopBtn && !stopBtn.disabled && stopBtn.offsetWidth > 0 && stopBtn.offsetHeight > 0);
  }

  function detectDomIdle(frame) {
    if (!frame) return false;
    var idleBtn = frame.querySelector(
      'button[type="submit"], button[aria-label*="Send" i], button[aria-label*="\u53d1\u9001"], button[aria-label*="\u8bed\u97f3"], button[aria-label*="Voice" i], button[aria-label*="Dictat" i], button[aria-label*="\u542c\u5199"]'
    );
    return Boolean(idleBtn && idleBtn.offsetWidth > 0 && idleBtn.offsetHeight > 0);
  }

  function mount() {
    var disposed = false;
    var syncRaf = 0;
    var rpc = createRpcBridge();
    var h = CB.h;
    var state = {
      settings: {
        enabled: true,
        language: 'en',
        compactLayout: true,
        userBubbleTintEnabled: false,
        userBubbleTintPreset: 'accent',
        userBubbleTintColor: '#3b82f6',
        userBubbleTintStrength: 22,
        customCssEnabled: false,
        composerWorkingBeam: true,
        composerWorkingBeamPalette: 'gemini',
        composerWorkingBeamSpeed: 100,
        composerQuotaHalo: true,
        composerQuotaHaloWindow: 'auto',
        composerQuotaHaloTone: 'semantic',
        composerContextRing: true,
        composerSpeedStats: true,
        composerQuotaIndicator: true,
        composerQuotaWindow: 'dual',
        composerMutedStyle: false,
        composerIconOnly: false,
        sidebarRunningBeam: true,
        sidebarRunningBeamStyle: 'sweep',
        sidebarRunningBeamPalette: 'gemini',
        sidebarRunningBeamSpeed: 100,
        sidebarMonitorGroup: true,
        sidebarUnreadSection: true,
        taskbarUnreadBadge: true,
        turnStatsFooter: true,
        uiFontFamily: '',
        codeFontFamily: '',
        uiFontWeight: 'default',
        numberUnit: 'intl',
        currency: 'USD',
        showFloatingTrigger: true,
        multiWindowActions: true,
        themePreset: 'default',
        sidebarKeepReadInMonitor: false,
        sidebarHideNativeSpinner: false,
        wallpaperEnabled: false,
        wallpaperPaths: [],
        wallpaperActivePath: '',
        wallpaperOpacity: 32,
        wallpaperBlur: 0,
        wallpaperFit: 'cover'
      },
      customCss: '',
      snapshot: null,
      dashboard: null,
      liveRateLimits: null,
      resetCredits: null,
      beamPreview: false,
      sidebarPreview: false,
      forceWorking: null
    };
    var lastRateLimitAttemptAt = 0;
    var liveRefreshPromise = null;
    var legacyRateLimitBridge = true;
    var mountSyncTimer = 0;
    var autoRefreshTimer = 0;
    var cachedQueryClient = null;
    var lastQueryRateUpdatedAt = 0;
    var prevDomWorking = false;
    var lastSnapRunning = null;
    var lastSnapReqCount = null;
    var lastSnapRateUpdatedAt = 0;

    if (globalThis.__codexBeautyBootstrap) {
      var boot = globalThis.__codexBeautyBootstrap;
      if (boot.settings) Object.assign(state.settings, boot.settings);
      if (typeof boot.customCss === 'string') state.customCss = boot.customCss;
      if (boot.snapshot) state.snapshot = boot.snapshot;
    }

    var baseStyleEl = document.createElement('style');
    baseStyleEl.id = 'codex-beauty-base-style';
    baseStyleEl.textContent = CB.STYLES_CSS;
    (document.head || document.documentElement).appendChild(baseStyleEl);

    var themeStyleEl = document.createElement('style');
    themeStyleEl.id = 'codex-beauty-theme-style';
    (document.head || document.documentElement).appendChild(themeStyleEl);

    var customStyleEl = document.createElement('style');
    customStyleEl.id = 'codex-beauty-custom-style';
    (document.head || document.documentElement).appendChild(customStyleEl);

    var effects = CB.createComposerEffectsController();
    var popovers = CB.createPopoverManager();

    var strip = document.createElement('div');
    strip.className = 'cb-composer-strip';
    strip.setAttribute('data-cb-root', 'strip');

    var wallpaperLayer = document.createElement('div');
    wallpaperLayer.className = 'cb-wallpaper-layer';
    wallpaperLayer.setAttribute('data-cb-root', 'wallpaper');
    var wallpaperImgEl = document.createElement('div');
    wallpaperImgEl.className = 'cb-wallpaper-img';
    var wallpaperScrimEl = document.createElement('div');
    wallpaperScrimEl.className = 'cb-wallpaper-scrim';
    wallpaperLayer.appendChild(wallpaperImgEl);
    wallpaperLayer.appendChild(wallpaperScrimEl);

    var wallpaperFullCache = new Map();
    var wallpaperThumbCache = new Map();
    var wallpaperInFlight = new Map();

    function loadWallpaperAsset(filePath, thumbnail) {
      if (disposed || !filePath) return Promise.resolve({ ok: false, path: filePath || '', exists: false });
      var cache = thumbnail ? wallpaperThumbCache : wallpaperFullCache;
      if (cache.has(filePath)) return Promise.resolve(cache.get(filePath));
      var key = (thumbnail ? 'thumb|' : 'full|') + filePath;
      if (wallpaperInFlight.has(key)) return wallpaperInFlight.get(key);
      var p = rpc('getWallpaperImage', { path: filePath, thumbnail: Boolean(thumbnail) }, 20000).then(function (res) {
        wallpaperInFlight.delete(key);
        if (res && res.ok && res.dataUrl) {
          cache.set(filePath, res);
        }
        return res || { ok: false, path: filePath, exists: false };
      }).catch(function (err) {
        wallpaperInFlight.delete(key);
        return { ok: false, path: filePath, exists: false, error: (err && err.message) || 'error' };
      });
      wallpaperInFlight.set(key, p);
      return p;
    }

    function clearWallpaperLayer() {
      var doc = document.documentElement;
      doc.classList.remove('cb-wallpaper-active');
      doc.style.removeProperty('--cb-wp-opacity');
      doc.style.removeProperty('--cb-wp-blur');
      doc.style.removeProperty('--cb-wp-fit');
      if (wallpaperLayer.parentElement) wallpaperLayer.parentElement.removeChild(wallpaperLayer);
    }

    function syncWallpaper() {
      var doc = document.documentElement;
      var s = state.settings;
      var activePath = s.enabled && s.wallpaperEnabled ? (s.wallpaperActivePath || '') : '';
      var op = Math.max(0.1, Math.min(1, (Number(s.wallpaperOpacity) || 32) / 100));
      var blur = Math.max(0, Math.min(24, Number(s.wallpaperBlur) || 0));
      var fit = s.wallpaperFit === 'contain' ? 'contain' : 'cover';
      doc.style.setProperty('--cb-wp-opacity', String(op));
      doc.style.setProperty('--cb-wp-blur', blur + 'px');
      doc.style.setProperty('--cb-wp-fit', fit);

      if (!activePath) {
        doc.classList.remove('cb-wallpaper-active');
        if (wallpaperLayer.parentElement) wallpaperLayer.parentElement.removeChild(wallpaperLayer);
        return;
      }

      if (document.body) {
        if (wallpaperLayer.parentElement !== document.body || document.body.firstChild !== wallpaperLayer) {
          document.body.insertBefore(wallpaperLayer, document.body.firstChild);
        }
      }

      var cached = wallpaperFullCache.get(activePath);
      if (cached && cached.ok && cached.dataUrl) {
        var nextBg = 'url("' + cached.dataUrl + '")';
        if (wallpaperImgEl.style.backgroundImage !== nextBg) {
          wallpaperImgEl.style.backgroundImage = nextBg;
        }
        doc.classList.add('cb-wallpaper-active');
        return;
      }

      loadWallpaperAsset(activePath, false).then(function (res) {
        if (disposed) return;
        if (state.settings.wallpaperActivePath !== activePath || !state.settings.enabled || !state.settings.wallpaperEnabled) {
          return;
        }
        if (res && res.ok && res.dataUrl) {
          wallpaperImgEl.style.backgroundImage = 'url("' + res.dataUrl + '")';
          doc.classList.add('cb-wallpaper-active');
        } else {
          doc.classList.remove('cb-wallpaper-active');
          if (wallpaperLayer.parentElement) wallpaperLayer.parentElement.removeChild(wallpaperLayer);
        }
      });
    }

    function createRailIconSvg() {
      var ns = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('width', '20');
      svg.setAttribute('height', '20');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('aria-hidden', 'true');
      var defs = document.createElementNS(ns, 'defs');
      var grad = document.createElementNS(ns, 'linearGradient');
      grad.setAttribute('id', 'cb-rail-grad');
      grad.setAttribute('x1', '2');
      grad.setAttribute('y1', '2');
      grad.setAttribute('x2', '22');
      grad.setAttribute('y2', '22');
      grad.setAttribute('gradientUnits', 'userSpaceOnUse');
      [['0%', '#4285F4'], ['50%', '#9B72CB'], ['100%', '#EC4899']].forEach(function (stopInfo) {
        var st = document.createElementNS(ns, 'stop');
        st.setAttribute('offset', stopInfo[0]);
        st.setAttribute('stop-color', stopInfo[1]);
        grad.appendChild(st);
      });
      defs.appendChild(grad);
      svg.appendChild(defs);
      var star = document.createElementNS(ns, 'path');
      star.setAttribute('d', 'M12 2.5L14.3 8.7L20.5 11L14.3 13.3L12 19.5L9.7 13.3L3.5 11L9.7 8.7L12 2.5Z');
      star.setAttribute('stroke', 'url(#cb-rail-grad)');
      star.setAttribute('stroke-width', '1.8');
      star.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(star);
      var mini = document.createElementNS(ns, 'path');
      mini.setAttribute('d', 'M18.5 16.5L19.4 18.6L21.5 19.5L19.4 20.4L18.5 22.5L17.6 20.4L15.5 19.5L17.6 18.6L18.5 16.5Z');
      mini.setAttribute('fill', 'url(#cb-rail-grad)');
      svg.appendChild(mini);
      return svg;
    }

    var railTip = null;
    function hideRailTip() {
      if (railTip && railTip.parentElement) railTip.parentElement.removeChild(railTip);
      railTip = null;
    }

    async function openInNewWindow(routePath) {
      var targetPath = typeof routePath === 'string' && routePath.trim() ? routePath.trim() : '/';
      try {
        var scripts = Array.from(document.querySelectorAll('script[type="module"][src]')).reverse();
        for (var i = 0; i < scripts.length; i++) {
          var module = await import(scripts[i].src);
          var cache = module.__webpack_require__ && module.__webpack_require__.c;
          if (!cache) continue;
          var entries = Object.values(cache);
          for (var j = 0; j < entries.length; j++) {
            var exports = entries[j].exports;
            if (!exports || !Object.prototype.hasOwnProperty.call(exports, 'appServices')) continue;
            var desktop = exports.appServices && exports.appServices.desktopApplication;
            if (desktop && typeof desktop.openInNewWindow === 'function') {
              await desktop.openInNewWindow({ path: targetPath });
              return;
            }
          }
        }
        if (window.electronBridge && typeof window.electronBridge.sendMessageFromView === 'function') {
          await window.electronBridge.sendMessageFromView({ type: 'open-in-new-window', path: targetPath });
          return;
        }
        throw new Error('Desktop window service is unavailable');
      } catch (error) {
        console.error('[Codex Beauty] Failed to open a new window:', error);
      }
    }

    function createNewWindowIconSvg() {
      var ns = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('width', '18');
      svg.setAttribute('height', '18');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('fill', 'none');
      svg.setAttribute('aria-hidden', 'true');
      var p1 = document.createElementNS(ns, 'path');
      p1.setAttribute('d', 'M14 3.5H19.5V9M19.5 3.5L12.5 10.5');
      p1.setAttribute('stroke', 'currentColor');
      p1.setAttribute('stroke-width', '1.8');
      p1.setAttribute('stroke-linecap', 'round');
      p1.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(p1);
      var p2 = document.createElementNS(ns, 'path');
      p2.setAttribute('d', 'M18.5 13.5V17.5C18.5 19.1569 17.1569 20.5 15.5 20.5H6.5C4.84315 20.5 3.5 19.1569 3.5 17.5V8.5C3.5 6.84315 4.84315 5.5 6.5 5.5H10.5');
      p2.setAttribute('stroke', 'currentColor');
      p2.setAttribute('stroke-width', '1.8');
      p2.setAttribute('stroke-linecap', 'round');
      p2.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(p2);
      return svg;
    }

    function showRailTipFor(anchor, labelText) {
      hideRailTip();
      var r = anchor.getBoundingClientRect();
      railTip = h('div', { className: 'cb-rail-tip', 'data-cb-root': 'rail-tip', text: labelText });
      if (anchor.classList.contains('cb-rail-btn-titlebar')) {
        railTip.style.left = Math.round(r.left + r.width / 2) + 'px';
        railTip.style.top = Math.round(r.bottom + 6) + 'px';
        railTip.style.transform = 'translateX(-50%)';
      } else {
        railTip.style.left = Math.round(r.right + 10) + 'px';
        railTip.style.top = Math.round(r.top + r.height / 2) + 'px';
        railTip.style.transform = 'translateY(-50%)';
      }
      document.body.appendChild(railTip);
    }

    var newWinBtn = h('button', {
      type: 'button',
      className: 'cb-rail-btn',
      'data-cb-root': 'new-window-btn',
      'data-testid': 'cb-new-window-btn',
      'aria-label': 'New chat window',
      onClick: function () {
        hideRailTip();
        openInNewWindow('/');
      }
    }, [createNewWindowIconSvg()]);

    newWinBtn.addEventListener('mouseenter', function () {
      var label = CB.uiText(state.settings.language || 'en', '新建聊天窗口', 'New chat window');
      showRailTipFor(newWinBtn, label);
    });
    newWinBtn.addEventListener('mouseleave', hideRailTip);

    var activePage = null;

    var railBtn = h('button', {
      type: 'button',
      className: 'cb-rail-btn',
      'data-cb-root': 'rail-btn',
      'aria-label': 'Codex Beauty',
      onClick: function () {
        hideRailTip();
        if (activePage && activePage.isOpen()) {
          activePage.close();
        } else {
          openModal();
        }
      }
    }, [createRailIconSvg()]);

    railBtn.addEventListener('mouseenter', function () {
      showRailTipFor(railBtn, 'Codex Beauty');
    });
    railBtn.addEventListener('mouseleave', hideRailTip);

    function mountRailButton() {
      var enabled = Boolean(state.settings.enabled && state.settings.showFloatingTrigger);
      var showNewWin = Boolean(enabled && state.settings.multiWindowActions);
      var newWinLabel = CB.uiText(state.settings.language || 'en', '新建聊天窗口', 'New chat window');
      newWinBtn.setAttribute('aria-label', newWinLabel);
      if (!enabled) {
        hideRailTip();
        if (newWinBtn.parentElement) newWinBtn.parentElement.removeChild(newWinBtn);
        if (railBtn.parentElement) railBtn.parentElement.removeChild(railBtn);
        return;
      }
      var rail = document.querySelector('[data-app-navigation-rail="true"]');
      var sidebarTrigger = rail ? null : document.querySelector('[data-app-shell-sidebar-trigger="true"]');
      var titlebarControls = sidebarTrigger && sidebarTrigger.parentElement;
      var navList = rail ? (rail.querySelector('[data-appearance]') || rail.children[1] || rail) : titlebarControls;
      newWinBtn.classList.toggle('cb-rail-btn-titlebar', Boolean(titlebarControls));
      railBtn.classList.toggle('cb-rail-btn-titlebar', Boolean(titlebarControls));
      railBtn.classList.toggle('cb-rail-btn-fallback', !navList);
      if (navList) {
        if (showNewWin) {
          if (newWinBtn.parentElement !== navList) {
            navList.insertBefore(newWinBtn, railBtn.parentElement === navList ? railBtn : null);
          }
        } else if (newWinBtn.parentElement) {
          newWinBtn.parentElement.removeChild(newWinBtn);
        }
        if (railBtn.parentElement !== navList) {
          navList.appendChild(railBtn);
        }
      } else if (document.body) {
        if (newWinBtn.parentElement) newWinBtn.parentElement.removeChild(newWinBtn);
        if (railBtn.parentElement !== document.body) {
          document.body.appendChild(railBtn);
        }
      }
    }

    function pickQuota(rateLimits, winMode) {
      if (!rateLimits) return null;
      var p = rateLimits.primary;
      var s = rateLimits.secondary;
      if (winMode === '5h' && p) return p;
      if (winMode === 'weekly' && s) return s;
      if (p && s) return p.remainingPercent <= s.remainingPercent ? p : s;
      return p || s || null;
    }

    function applyGlobalClasses() {
      var doc = document.documentElement;
      var enabled = Boolean(state.settings.enabled);
      doc.classList.toggle('cb-dark', detectThemeDark());
      doc.classList.toggle('cb-compact', enabled && Boolean(state.settings.compactLayout));
      doc.classList.toggle('cb-bubble-tint', enabled && Boolean(state.settings.userBubbleTintEnabled));
      doc.classList.toggle('cb-hide-sb-spinner', enabled && Boolean(state.settings.sidebarRunningBeam && state.settings.sidebarHideNativeSpinner));

      var preset = state.settings.userBubbleTintPreset || 'accent';
      var tintVal = preset === 'accent'
        ? 'var(--cb-primary)'
        : preset === 'custom'
          ? state.settings.userBubbleTintColor
          : (BUBBLE_PRESETS[preset] || 'var(--cb-primary)');
      doc.style.setProperty('--cb-bubble-tint', tintVal);
      doc.style.setProperty('--cb-bubble-strength', (state.settings.userBubbleTintStrength || 22) + '%');

      var presetId = enabled ? (state.settings.themePreset || 'default') : 'default';
      doc.setAttribute('data-cb-theme', presetId);
      themeStyleEl.textContent = presetId !== 'default' && CB.getThemePresetCss ? CB.getThemePresetCss(presetId) : '';
      customStyleEl.textContent = enabled && state.settings.customCssEnabled ? (state.customCss || '') : '';
      mountRailButton();
      syncWallpaper();
    }

    function createPersistentTrigger(key, testId, buildContent) {
      var iconWrap = h('span', { style: { display: 'inline-flex', alignItems: 'center', pointerEvents: 'none' } });
      var labelEl = h('span', { className: 'cb-trigger-label' });
      var btn = h('button', {
        type: 'button',
        className: 'cb-trigger-btn',
        'data-testid': testId
      }, [iconWrap, labelEl]);
      btn.addEventListener('mouseenter', function () {
        popovers.cancelClose();
        popovers.open(key, btn, buildContent());
      });
      btn.addEventListener('mouseleave', function () {
        popovers.scheduleClose();
      });
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (popovers.isOpenKey(key)) popovers.close();
        else popovers.open(key, btn, buildContent());
      });
      return { btn: btn, iconWrap: iconWrap, labelEl: labelEl, sig: '' };
    }

    function callCodexMcp(method, params, timeoutMs) {
      return new Promise(function (resolve, reject) {
        if (disposed || !window.electronBridge || typeof window.electronBridge.sendMessageFromView !== 'function') {
          reject(new Error('Codex electronBridge unavailable'));
          return;
        }
        var reqId = 'cb-mcp-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
        var settled = false;
        var timer = setTimeout(function () {
          if (settled) return;
          settled = true;
          window.removeEventListener('message', onMsg);
          reject(new Error('MCP request timeout: ' + method));
        }, timeoutMs || 6000);
        function cleanup() {
          clearTimeout(timer);
          window.removeEventListener('message', onMsg);
        }
        function onMsg(ev) {
          var d = ev && ev.data;
          if (!d || d.type !== 'mcp-response' || !d.message || String(d.message.id) !== reqId) return;
          if (settled) return;
          settled = true;
          cleanup();
          resolve(d.message);
        }
        window.addEventListener('message', onMsg);
        Promise.resolve().then(function () {
          return window.electronBridge.sendMessageFromView({
            type: 'mcp-request',
            hostId: 'local',
            request: { id: reqId, method: method, params: params || {} }
          });
        }).catch(function (err) {
          if (settled) return;
          settled = true;
          cleanup();
          reject(err instanceof Error ? err : new Error(String(err || 'Bridge send failed')));
        });
      });
    }

    function getCodexQueryClient() {
      if (cachedQueryClient && typeof cachedQueryClient.getQueryCache === 'function') {
        return cachedQueryClient;
      }
      try {
        var rootEl = document.getElementById('root') || (document.body && document.body.firstElementChild);
        if (!rootEl) return null;
        var fKey = Object.keys(rootEl).find(function (k) {
          return k.indexOf('__reactContainer') === 0 || k.indexOf('__reactFiber') === 0;
        });
        var fiber = fKey ? rootEl[fKey] : null;
        if (fiber && fiber.current) fiber = fiber.current;
        var visited = new Set();
        var stack = fiber ? [fiber] : [];
        var nodes = 0;
        while (stack.length && nodes < 120) {
          var f = stack.pop();
          if (!f || visited.has(f)) continue;
          visited.add(f);
          nodes++;
          if (f.memoizedProps && f.memoizedProps.client && typeof f.memoizedProps.client.getQueryCache === 'function' && typeof f.memoizedProps.client.invalidateQueries === 'function') {
            cachedQueryClient = f.memoizedProps.client;
            return cachedQueryClient;
          }
          var st = f.memoizedState;
          while (st) {
            var val = st.memoizedState;
            if (val && typeof val === 'object' && typeof val.getQueryCache === 'function' && typeof val.invalidateQueries === 'function') {
              cachedQueryClient = val;
              return cachedQueryClient;
            }
            st = st.next;
          }
          if (f.child) stack.push(f.child);
          if (f.sibling) stack.push(f.sibling);
        }
      } catch {}
      return null;
    }

    function invalidateCodexUsageQueries() {
      try {
        var qc = getCodexQueryClient();
        if (qc) {
          void qc.invalidateQueries({ queryKey: ['rate-limit-status'] });
          void qc.invalidateQueries({ queryKey: ['rate-limit-reset-credits'] });
        }
      } catch {}
    }

    function normalizeLiveWindow(w) {
      if (!w || typeof w !== 'object') return null;
      var rawUsed = w.usedPercent != null ? w.usedPercent : w.used_percent;
      if (rawUsed == null) return null;
      var used = Math.max(0, Math.min(100, Number(rawUsed) || 0));
      var rem = Math.max(0, Math.min(100, Number((100 - used).toFixed(1))));
      var rawReset = w.resetsAt != null ? w.resetsAt : (w.reset_at != null ? w.reset_at : w.resets_at);
      var resetsAtSec = Number(rawReset);
      var winMins = Number(w.windowDurationMins || w.window_minutes || (w.limit_window_seconds ? Number(w.limit_window_seconds) / 60 : 0)) || 0;
      return {
        usedPercent: used,
        remainingPercent: rem,
        windowMinutes: winMins,
        resetsAtMs: Number.isFinite(resetsAtSec) && resetsAtSec > 0 ? (resetsAtSec < 1e12 ? resetsAtSec * 1000 : resetsAtSec) : null
      };
    }

    function normalizeLiveRateLimitsResult(result, updatedAtMs) {
      if (!result || typeof result !== 'object') return {};
      var ts = Number(updatedAtMs) > 0 ? Number(updatedAtMs) : Date.now();
      var rl = result.rateLimits ||
        (result.rateLimitsByLimitId && result.rateLimitsByLimitId.codex) ||
        result.rate_limit ||
        ((result.primary || result.secondary || result.primary_window || result.secondary_window) ? result : null);
      var pNorm = rl ? normalizeLiveWindow(rl.primary || rl.primary_window) : null;
      var sNorm = rl ? normalizeLiveWindow(rl.secondary || rl.secondary_window) : null;
      var normalizedLimits = (pNorm || sNorm) ? {
        primary: pNorm,
        secondary: sNorm,
        planType: (rl && (rl.planType || rl.plan_type)) || result.plan_type || null,
        credits: (rl && rl.credits) || result.credits || null,
        updatedAtMs: ts
      } : null;

      return {
        rateLimits: normalizedLimits,
        resetCredits: normalizeResetCredits(result.rateLimitResetCredits || result.rate_limit_reset_credits, ts)
      };
    }

    function normalizeResetCredits(rc, updatedAtMs) {
      if (!rc) return null;
      var rawCount = rc.availableCount ?? rc.available_count;
      var credits = Array.isArray(rc.credits) ? rc.credits.filter(Boolean) : null;
      var count = rawCount == null
        ? (credits && credits.filter(function (c) { return !c.status || c.status === 'available'; }).length)
        : Number(rawCount);
      if (!Number.isFinite(count)) return null;
      return {
        availableCount: Math.max(0, count),
        credits: credits ? credits.map(function (c) {
          var gSec = Number(c.grantedAt ?? c.granted_at);
          var eSec = Number(c.expiresAt ?? c.expires_at);
          return {
            id: c.id,
            resetType: c.resetType ?? c.reset_type,
            status: c.status || 'available',
            title: c.title || '',
            description: c.description || '',
            grantedAtMs: Number.isFinite(gSec) && gSec > 0 ? (gSec < 1e12 ? gSec * 1000 : gSec) : null,
            expiresAtMs: Number.isFinite(eSec) && eSec > 0 ? (eSec < 1e12 ? eSec * 1000 : eSec) : null
          };
        }) : [],
        loading: false,
        error: '',
        fetchedAtMs: updatedAtMs
      };
    }

    function openCodexUsageSettings() {
      popovers.close();
      if (activePage && activePage.isOpen()) activePage.close();
      try {
        window.postMessage({ type: 'navigate-to-route', path: '/settings/usage' }, '*');
      } catch {}
    }

    function consumeResetCard() {
      var idempotencyKey = (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function')
        ? globalThis.crypto.randomUUID()
        : ('cb-' + Date.now() + '-' + Math.random().toString(36).slice(2));
      return callCodexMcp('account/rateLimitResetCredit/consume', { idempotencyKey: idempotencyKey }, 12000).then(function (res) {
        if (disposed) return { ok: false, message: 'Disposed' };
        if (res && res.error) {
          var errMsg = (res.error && res.error.message) || String(res.error);
          if (/disabled in settings/i.test(errMsg)) {
            return { ok: false, code: 'disabled_in_settings', needsSettings: true, message: errMsg };
          }
          return { ok: false, code: (res.error && res.error.code) || 'error', message: errMsg };
        }
        var r = (res && res.result) || {};
        var rawOutcome = r.outcome || r.code || r.status;
        var code = typeof rawOutcome === 'string'
          ? rawOutcome
          : (rawOutcome && (rawOutcome.status || rawOutcome.code || rawOutcome.type)) || '';
        if (code === 'reset') {
          invalidateCodexUsageQueries();
          void refreshLiveRateLimits(true);
          return { ok: true, code: 'reset' };
        }
        void refreshLiveRateLimits(true);
        return {
          ok: false,
          code: code || 'error',
          message: (rawOutcome && rawOutcome.message) || r.message || ''
        };
      });
    }

    function pickEffectiveRateLimits() {
      var live = state.liveRateLimits || null;
      var snapRl = (state.snapshot && state.snapshot.rateLimits) || null;
      if (live && snapRl) {
        return (Number(snapRl.updatedAtMs) || 0) > (Number(live.updatedAtMs) || 0) ? snapRl : live;
      }
      return live || snapRl || null;
    }

    function applyLiveRateLimits(limits) {
      if (!limits) return false;
      var curTs = (state.liveRateLimits && Number(state.liveRateLimits.updatedAtMs)) || 0;
      var nextTs = Number(limits.updatedAtMs) || Date.now();
      if (nextTs < curTs) return false;
      state.liveRateLimits = limits;
      return true;
    }

    function getCodexUsageQueries(qc) {
      var cache = qc.getQueryCache();
      var rates = cache.findAll({ queryKey: ['rate-limit-status'], type: 'active' });
      var rate = rates.filter(function (q) {
        return q.state.data && q.state.data.rate_limit;
      }).sort(function (a, b) {
        return b.state.dataUpdatedAt - a.state.dataUpdatedAt;
      })[0] || rates.find(function (q) { return q.queryKey[1] !== 'image-generation'; });
      var credits = cache.findAll({ queryKey: ['rate-limit-reset-credits'], exact: true, type: 'active' })[0];
      return { rate: rate, credits: credits };
    }

    function syncCodexRateLimitQuery() {
      try {
        var qc = getCodexQueryClient();
        if (!qc) return false;
        var queries = getCodexUsageQueries(qc);
        var rate = queries.rate;
        var details = queries.credits;
        var rateTs = rate ? rate.state.dataUpdatedAt : 0;
        var norm = normalizeLiveRateLimitsResult(rate && rate.state.data, rateTs);
        var credits = norm.resetCredits;
        if (details && (!credits || details.state.dataUpdatedAt >= credits.fetchedAtMs)) {
          credits = normalizeResetCredits(details.state.data, details.state.dataUpdatedAt) || credits;
        }
        var updated = false;
        if (norm.rateLimits && rateTs > lastQueryRateUpdatedAt) {
          lastQueryRateUpdatedAt = rateTs;
          updated = applyLiveRateLimits(norm.rateLimits);
        }
        if (credits && credits.fetchedAtMs > ((state.resetCredits && state.resetCredits.fetchedAtMs) || 0)) {
          state.resetCredits = credits;
          updated = true;
        }
        return updated;
      } catch {
        return false;
      }
    }

    function hasExpiredRateWindow(rl, now) {
      if (!rl) return false;
      var pReset = rl.primary && Number(rl.primary.resetsAtMs);
      var sReset = rl.secondary && Number(rl.secondary.resetsAtMs);
      if (pReset > 0 && now >= pReset && lastRateLimitAttemptAt < pReset) return true;
      if (sReset > 0 && now >= sReset && lastRateLimitAttemptAt < sReset) return true;
      return false;
    }

    function buildQuotaPopover() {
      var effectiveRl = pickEffectiveRateLimits() || {};
      return CB.renderQuotaPopover(
        effectiveRl,
        state.settings,
        function () {
          popovers.close();
          openModal('overview');
        },
        {
          resetCredits: state.resetCredits,
          onRefresh: function () { return refreshLiveRateLimits(true); },
          onConsume: legacyRateLimitBridge ? consumeResetCard : null,
          onClosePopover: function () { popovers.close(); },
          onOpenCodexUsageSettings: openCodexUsageSettings
        }
      );
    }

    function renderLiveUsage() {
      syncAll();
      if (popovers.isOpenKey('quota')) {
        popovers.open('quota', quotaTrigger.btn, buildQuotaPopover());
      }
      if (activePage && activePage.refresh) activePage.refresh();
    }

    async function readLiveUsage(force) {
      if (legacyRateLimitBridge) {
        try {
          var msg = await callCodexMcp('account/rateLimits/read', {}, 6000);
          if (disposed) return;
          if (msg && msg.error) throw new Error(msg.error.message || 'Could not read Codex usage');
          var norm = normalizeLiveRateLimitsResult(msg && msg.result, Date.now());
          if (norm.rateLimits) applyLiveRateLimits(norm.rateLimits);
          if (!norm.resetCredits) throw new Error('Codex did not report reset credits');
          state.resetCredits = norm.resetCredits;
          return;
        } catch (err) {
          if (!/mcp-request.+not implemented in Electron/i.test(err.message)) throw err;
          legacyRateLimitBridge = false;
        }
      }

      var qc = getCodexQueryClient();
      if (!qc) throw new Error('Codex usage cache unavailable');
      var queries = getCodexUsageQueries(qc);
      var rate = queries.rate;
      var credits = queries.credits;
      if (!rate && !credits) throw new Error('Codex usage query unavailable');
      var requestedAt = Date.now();
      var refreshes = [];
      if (rate) refreshes.push(qc.refetchQueries({ queryKey: rate.queryKey, exact: true }, { throwOnError: true }));
      if (credits && (force || !rate)) {
        refreshes.push(qc.refetchQueries({ queryKey: credits.queryKey, exact: true }, { throwOnError: true }));
      }
      var results = await Promise.allSettled(refreshes);
      if (disposed) return;
      syncCodexRateLimitQuery();
      if (!state.resetCredits || state.resetCredits.fetchedAtMs < requestedAt) {
        var failure = results.find(function (result) { return result.status === 'rejected'; });
        throw (failure && failure.reason) || new Error('Codex did not report reset credits');
      }
    }

    function refreshLiveRateLimits(force, maxAgeMs) {
      if (disposed) return Promise.resolve();
      if (syncCodexRateLimitQuery()) renderLiveUsage();
      if (!window.electronBridge || typeof window.electronBridge.sendMessageFromView !== 'function') {
        return Promise.resolve();
      }
      if (liveRefreshPromise) return liveRefreshPromise;
      var now = Date.now();
      var freshnessMs = maxAgeMs != null ? maxAgeMs : 12000;
      if (!force) {
        if (lastRateLimitAttemptAt > 0 && (now - lastRateLimitAttemptAt < Math.min(freshnessMs, 2500))) {
          return Promise.resolve();
        }
        if (state.resetCredits && state.resetCredits.fetchedAtMs && (now - state.resetCredits.fetchedAtMs < freshnessMs)) {
          return Promise.resolve();
        }
      }
      lastRateLimitAttemptAt = now;
      state.resetCredits = Object.assign({}, state.resetCredits || {}, { loading: true, error: '' });
      liveRefreshPromise = readLiveUsage(force).catch(function (err) {
        if (disposed) return;
        state.resetCredits = Object.assign({}, state.resetCredits || {}, {
          error: (err && err.message) || 'error'
        });
      }).finally(function () {
        liveRefreshPromise = null;
        if (!disposed) {
          state.resetCredits.loading = false;
          renderLiveUsage();
        }
      });
      if (force || popovers.isOpenKey('quota')) renderLiveUsage();
      return liveRefreshPromise;
    }

    function scheduleAutoRateLimitRefresh(delayMs, maxAgeMs, force) {
      if (disposed) return;
      if (autoRefreshTimer) clearTimeout(autoRefreshTimer);
      autoRefreshTimer = setTimeout(function () {
        autoRefreshTimer = 0;
        if (!disposed) void refreshLiveRateLimits(Boolean(force), maxAgeMs != null ? maxAgeMs : 2500);
      }, delayMs != null ? delayMs : 300);
    }

    var ctxTrigger = createPersistentTrigger('context', 'cb-context-trigger', function () {
      return CB.renderContextPopover(state.snapshot || {}, state.settings);
    });
    var speedTrigger = createPersistentTrigger('speed', 'cb-speed-trigger', function () {
      return CB.renderSpeedStatsPopover(state.snapshot || {}, state.settings);
    });
    var quotaTrigger = createPersistentTrigger('quota', 'cb-quota-trigger', buildQuotaPopover);
    quotaTrigger.btn.addEventListener('mouseenter', function () {
      void refreshLiveRateLimits(false, 4000);
    });
    quotaTrigger.btn.addEventListener('click', function () {
      void refreshLiveRateLimits(false, 4000);
    });

    strip.appendChild(ctxTrigger.btn);
    strip.appendChild(speedTrigger.btn);
    strip.appendChild(quotaTrigger.btn);

    function syncTrigger(entry, visible, muted, iconOnly, label, sig, makeIcon) {
      entry.btn.style.display = visible ? '' : 'none';
      if (!visible) return;
      entry.btn.setAttribute('data-muted', muted ? 'true' : 'false');
      entry.btn.setAttribute('data-icon-only', iconOnly ? 'true' : 'false');
      if (entry.sig !== sig) {
        entry.sig = sig;
        entry.iconWrap.innerHTML = '';
        entry.iconWrap.appendChild(makeIcon());
        if (typeof label === 'function') {
          entry.labelEl.style.display = '';
          entry.labelEl.innerHTML = '';
          label(entry.labelEl);
        } else if (iconOnly || !label) {
          entry.labelEl.style.display = 'none';
          entry.labelEl.textContent = '';
        } else {
          entry.labelEl.style.display = '';
          entry.labelEl.textContent = label;
        }
      }
    }

    function renderComposerStrip() {
      var s = state.settings;
      if (!s.enabled || !state.snapshot) {
        strip.style.display = 'none';
        return;
      }
      strip.style.display = '';

      var lang = s.language || 'en';
      var muted = Boolean(s.composerMutedStyle);
      var iconOnly = Boolean(s.composerIconOnly);
      var snap = state.snapshot;
      var cw = snap.contextWindow || {};
      var tel = snap.telemetry || {};

      var ctxPct = cw.usedPercent != null ? Math.round(cw.usedPercent) : 0;
      var ctxLabel = iconOnly ? '' : (cw.usedTokens ? CB.fmtTokens(cw.usedTokens, s.numberUnit) + ' (' + ctxPct + '%)' : ctxPct + '%');
      var ctxSig = [ctxPct, muted, iconOnly, ctxLabel].join('|');
      syncTrigger(ctxTrigger, Boolean(s.composerContextRing), muted, iconOnly, ctxLabel, ctxSig, function () {
        return CB.createContextRingSvg(ctxPct, muted);
      });

      var tpsVal = tel.latestTps != null ? tel.latestTps : tel.tps;
      var spdLabel = iconOnly ? '' : (tpsVal != null ? tpsVal + ' tok/s' : CB.fmtTokens(tel.totalTokens || 0, s.numberUnit));
      var spdSig = [tpsVal, muted, iconOnly, spdLabel].join('|');
      syncTrigger(speedTrigger, Boolean(s.composerSpeedStats), muted, iconOnly, spdLabel, spdSig, function () {
        return CB.createSpeedometerSvg(tpsVal);
      });

      var rl = pickEffectiveRateLimits() || {};
      var p = rl.primary;
      var w = rl.secondary;
      var winMode = s.composerQuotaWindow || 'dual';
      var single = null;
      var singleKind = '';
      if (winMode === '5h' && p) {
        single = p;
        singleKind = '5h';
      } else if (winMode === 'weekly' && w) {
        single = w;
        singleKind = 'weekly';
      } else if (p && w) {
        if (p.remainingPercent <= w.remainingPercent) {
          single = p;
          singleKind = '5h';
        } else {
          single = w;
          singleKind = 'weekly';
        }
      } else if (p) {
        single = p;
        singleKind = '5h';
      } else if (w) {
        single = w;
        singleKind = 'weekly';
      }
      var isDual = winMode === 'dual' && p && w;
      var hourTag = '5h';
      var weekTag = CB.uiText(lang, '周', '7d');
      var qLabel = '';
      if (!iconOnly) {
        if (isDual) {
          qLabel = function (el) {
            var pPct = Math.round(p.remainingPercent);
            var wPct = Math.round(w.remainingPercent);
            var pColor = muted ? '' : CB.quotaSemanticColor(p.remainingPercent, false);
            var wColor = muted ? '' : CB.quotaSemanticColor(w.remainingPercent, false);
            el.appendChild(h('span', { className: 'cb-quota-segs' }, [
              h('span', { className: 'cb-quota-seg', style: pColor ? { color: pColor } : {} }, [
                h('span', { className: 'cb-quota-tag', text: hourTag }),
                h('span', { className: 'cb-quota-val', text: pPct + '%' })
              ]),
              h('span', { className: 'cb-quota-div' }),
              h('span', { className: 'cb-quota-seg', style: wColor ? { color: wColor } : {} }, [
                h('span', { className: 'cb-quota-tag', text: weekTag }),
                h('span', { className: 'cb-quota-val', text: wPct + '%' })
              ])
            ]));
          };
        } else if (single) {
          qLabel = function (el) {
            var sPct = Math.round(single.remainingPercent);
            var sColor = muted ? '' : CB.quotaSemanticColor(single.remainingPercent, false);
            var sTag = singleKind === 'weekly' ? weekTag : hourTag;
            el.appendChild(h('span', { className: 'cb-quota-segs' }, [
              h('span', { className: 'cb-quota-seg', style: sColor ? { color: sColor } : {} }, [
                h('span', { className: 'cb-quota-tag', text: sTag }),
                h('span', { className: 'cb-quota-val', text: sPct + '%' })
              ])
            ]));
          };
        } else {
          qLabel = '-';
        }
      }
      var qSig = [
        winMode,
        lang,
        isDual ? 'D' : 'S',
        singleKind,
        p ? p.remainingPercent : '-',
        w ? w.remainingPercent : '-',
        single ? single.remainingPercent : '-',
        muted,
        iconOnly
      ].join('|');
      syncTrigger(quotaTrigger, Boolean(s.composerQuotaIndicator), muted, iconOnly, qLabel, qSig, function () {
        if (isDual) {
          return CB.createDualQuotaRingSvg(
            p.remainingPercent,
            w.remainingPercent,
            CB.quotaSemanticColor(p.remainingPercent, muted),
            CB.quotaSemanticColor(w.remainingPercent, muted),
            muted
          );
        }
        var rem = single ? single.remainingPercent : 100;
        return CB.createSingleQuotaRingSvg(rem, single ? CB.quotaSemanticColor(rem, muted) : 'currentColor');
      });
    }

    function openModal(initialTab) {
      if (activePage && activePage.isOpen()) {
        if (initialTab) activePage.setTab(initialTab);
        return activePage;
      }
      railBtn.setAttribute('data-active', 'true');
      activePage = CB.openDashboardModal({
        initialTab: initialTab,
        dashboard: state.dashboard,
        settings: state.settings,
        customCss: state.customCss,
        getBeamPreview: function () { return state.beamPreview; },
        getSidebarPreview: function () { return state.sidebarPreview; },
        getRateLimits: function () { return pickEffectiveRateLimits(); },
        getResetCredits: function () { return state.resetCredits; },
        getSnapshot: function () { return state.snapshot; },
        onQuotaOpen: function () { void refreshLiveRateLimits(false, 4000); },
        onRefreshResetCredits: function () { return refreshLiveRateLimits(true); },
        useNativeResetSettings: function () { return !legacyRateLimitBridge; },
        onConsumeResetCredit: function (creditId) {
          return consumeResetCard(creditId).then(function (r) {
            if (activePage && activePage.refresh) activePage.refresh();
            return r;
          });
        },
        onOpenCodexUsageSettings: openCodexUsageSettings,
        onClose: function () {
          activePage = null;
          railBtn.removeAttribute('data-active');
        },
        loadDashboard: function (opts) {
          return rpc('getDashboard', {
            force: Boolean(opts && opts.force),
            usage: opts && opts.usage
          }, 15000).then(function (r) {
            if (r && r.dashboard) {
              var dashboard = Object.assign({}, r.dashboard);
              delete dashboard.usage;
              state.dashboard = dashboard;
            }
            return r && r.dashboard;
          });
        },
        onLivePreview: function (patch) {
          Object.assign(state.settings, patch);
          syncAll();
        },
        onLiveCustomCss: function (css) {
          state.customCss = css;
          applyGlobalClasses();
        },
        onUpdateSettings: function (patch) {
          if (disposed) return Promise.resolve();
          Object.assign(state.settings, patch);
          syncAll();
          return rpc('updateSettings', { patch: patch }).then(function (r) {
            if (disposed) return;
            if (r && r.settings) {
              state.settings = r.settings;
              syncAll();
              return r.settings;
            }
          }).catch(function () {});
        },
        onResetSettings: function () {
          if (disposed) return Promise.resolve();
          return rpc('resetSettings', {}).then(function (r) {
            if (disposed) return;
            if (r && r.settings) {
              state.settings = r.settings;
              syncAll();
              return r.settings;
            }
          }).catch(function () {});
        },
        onSaveCustomCss: function (css) {
          if (disposed) return Promise.resolve();
          state.customCss = css;
          applyGlobalClasses();
          return rpc('saveCustomCss', { css: css }).catch(function () {});
        },
        onToggleBeamPreview: function (val) {
          if (disposed) return;
          state.beamPreview = Boolean(val);
          syncAll();
        },
        onToggleSidebarPreview: function (val) {
          if (disposed) return;
          state.sidebarPreview = Boolean(val);
          syncAll();
        },
        onPickWallpapers: function () {
          if (disposed) return Promise.resolve({ canceled: true });
          if (window.electronBridge && typeof window.electronBridge.getPathForFile === 'function') {
            return pickWallpapersNative();
          }
          return rpc('pickWallpapers', {}, 300000).then(function (r) {
            if (disposed) return r;
            if (r && r.settings) {
              state.settings = r.settings;
              syncAll();
            }
            return r;
          });
        },
        loadWallpaperThumbnail: function (filePath) {
          return loadWallpaperAsset(filePath, true);
        }
      });
      return activePage;
    }

    function resolvePickedFilePath(file) {
      if (!file) return '';
      if (window.electronBridge && typeof window.electronBridge.getPathForFile === 'function') {
        try {
          var p = window.electronBridge.getPathForFile(file);
          if (typeof p === 'string' && p.trim()) return p.trim();
        } catch (_err) {
          // Ignore and check File.path fallback
        }
      }
      if (typeof file.path === 'string' && file.path.trim()) return file.path.trim();
      return '';
    }

    function pickWallpapersNative() {
      return new Promise(function (resolve, reject) {
        var input = document.createElement('input');
        input.type = 'file';
        input.multiple = true;
        input.accept = 'image/*,.png,.jpg,.jpeg,.webp,.gif,.bmp,.avif,.svg';
        input.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0;pointer-events:none;';
        document.body.appendChild(input);

        var settled = false;
        var focusTimer = null;

        function cleanup() {
          if (focusTimer) {
            clearTimeout(focusTimer);
            focusTimer = null;
          }
          input.removeEventListener('change', onChange);
          input.removeEventListener('cancel', onCancel);
          window.removeEventListener('focus', onWindowFocus);
          if (input.parentNode) input.parentNode.removeChild(input);
        }

        function onChange() {
          if (settled) return;
          settled = true;
          var files = Array.prototype.slice.call(input.files || []);
          cleanup();
          if (files.length === 0) {
            resolve({ canceled: true, added: [], settings: state.settings });
            return;
          }
          var paths = files.map(resolvePickedFilePath).filter(Boolean);
          if (paths.length === 0) {
            reject(new Error('Could not resolve local file path from picker'));
            return;
          }
          rpc('addWallpaperPaths', { paths: paths }).then(function (r) {
            if (!disposed && r && r.settings) {
              state.settings = r.settings;
              syncAll();
            }
            resolve(r);
          }).catch(reject);
        }

        function onCancel() {
          if (settled) return;
          settled = true;
          cleanup();
          resolve({ canceled: true, added: [], settings: state.settings });
        }

        function onWindowFocus() {
          if (settled || focusTimer) return;
          focusTimer = setTimeout(function () {
            if (!settled) {
              settled = true;
              cleanup();
              resolve({ canceled: true, added: [], settings: state.settings });
            }
          }, 450);
        }

        input.addEventListener('change', onChange);
        input.addEventListener('cancel', onCancel);
        window.addEventListener('focus', onWindowFocus);
        input.click();
      });
    }

    var lastFooterHost = null;
    var lastComposerFrame = null;
    function clearFooterHostAttrs(host) {
      if (!host) return;
      host.removeAttribute('data-cb-inline-row');
      host.removeAttribute('data-cb-singleline-host');
    }
    function clearComposerFrameAttrs(el) {
      if (!el) return;
      el.removeAttribute('data-cb-composer-frame');
      el.removeAttribute('data-cb-working');
    }

    function syncAll() {
      if (disposed) return;
      applyGlobalClasses();
      var s = state.settings;
      var dom = findComposerElements();

      if (!s.enabled) {
        if (activePage && activePage.isOpen()) activePage.close();
        clearFooterHostAttrs(lastFooterHost);
        lastFooterHost = null;
        clearComposerFrameAttrs(lastComposerFrame);
        lastComposerFrame = null;
        if (strip.parentElement) strip.parentElement.removeChild(strip);
        clearWallpaperLayer();
        effects.update({ showBeam: false, showQuotaHalo: false, active: false });
        if (CB.disposeSidebarUi) CB.disposeSidebarUi();
        if (CB.syncTaskbarBadge) CB.syncTaskbarBadge(0, false);
        if (CB.applyFontStyles) CB.applyFontStyles(s, false);
        if (CB.syncTurnStatsFooter) CB.syncTurnStatsFooter(null, s, false);
        return;
      }

      if (CB.applyFontStyles) CB.applyFontStyles(s, true);

      if (lastComposerFrame && lastComposerFrame !== dom.frame) {
        clearComposerFrameAttrs(lastComposerFrame);
        lastComposerFrame = null;
      }
      if (dom.frame) {
        effects.attach(dom.frame);
        dom.frame.setAttribute('data-cb-composer-frame', 'true');
        lastComposerFrame = dom.frame;
      }

      if (lastFooterHost && lastFooterHost !== dom.footerHost) {
        clearFooterHostAttrs(lastFooterHost);
        lastFooterHost = null;
      }

      syncCodexRateLimitQuery();
      if (!dom.isCodexComposer) {
        if (strip.parentElement) strip.parentElement.removeChild(strip);
        clearFooterHostAttrs(lastFooterHost);
        lastFooterHost = null;
      }
      if (dom.footer && dom.isCodexComposer) {
        if (dom.footerMode === 'multiline-inline') {
          var rightCol = dom.footer.querySelector(':scope > .col-start-3');
          if (strip.parentElement !== dom.footer || (rightCol && strip.nextElementSibling !== rightCol)) {
            if (rightCol && rightCol.parentElement === dom.footer) {
              dom.footer.insertBefore(strip, rightCol);
            } else {
              dom.footer.appendChild(strip);
            }
          }
        } else if (dom.footerMode === 'singleline-grid') {
          if (strip.parentElement !== dom.footer) {
            dom.footer.appendChild(strip);
          }
        } else if (strip.parentElement !== dom.footer) {
          var submitBtn = dom.footer.querySelector('button[type="submit"], button[aria-label*="Send" i], button[aria-label*="\u53d1\u9001"]');
          if (submitBtn && submitBtn.parentElement === dom.footer) {
            dom.footer.insertBefore(strip, submitBtn);
          } else {
            dom.footer.appendChild(strip);
          }
        }
        renderComposerStrip();
        if (dom.footerHost && strip.style.display !== 'none') {
          if (dom.footerMode === 'multiline-inline') {
            dom.footerHost.setAttribute('data-cb-inline-row', 'true');
            dom.footerHost.removeAttribute('data-cb-singleline-host');
          } else if (dom.footerMode === 'singleline-grid') {
            dom.footerHost.setAttribute('data-cb-singleline-host', 'true');
            dom.footerHost.removeAttribute('data-cb-inline-row');
          } else {
            clearFooterHostAttrs(dom.footerHost);
          }
          lastFooterHost = dom.footerHost;
        } else if (dom.footerHost) {
          clearFooterHostAttrs(dom.footerHost);
        }
      }

      var snap = state.snapshot || {};
      var activeTid = detectCurrentThreadId() || snap.threadId || '';
      var effectiveRateLimits = dom.isCodexComposer ? pickEffectiveRateLimits() : null;
      var quotaBucket = pickQuota(effectiveRateLimits, s.composerQuotaHaloWindow || 'auto');
      var quotaPct = quotaBucket ? quotaBucket.remainingPercent : null;
      var quotaTone = quotaPct == null ? '' : quotaPct < 20 ? 'critical' : quotaPct < 50 ? 'warning' : 'ok';
      var domWorking = detectDomWorking(dom.frame);
      if (prevDomWorking && !domWorking) {
        scheduleAutoRateLimitRefresh(300, 1500, false);
      }
      prevDomWorking = domWorking;
      if (hasExpiredRateWindow(effectiveRateLimits, Date.now()) && (Date.now() - lastRateLimitAttemptAt >= 6000)) {
        scheduleAutoRateLimitRefresh(150, 0, true);
      }
      var domExplicitIdle = !domWorking && detectDomIdle(dom.frame);
      var snapFresh = !snap.updatedAtMs || (Date.now() - snap.updatedAtMs < 20000);
      var snapMatchesThread = Boolean(activeTid && snap.threadId && snap.threadId === activeTid);
      var snapWorking = Boolean(dom.isCodexComposer && snap.isRunning && snapMatchesThread && snapFresh && !domExplicitIdle);
      var working = state.forceWorking != null
        ? Boolean(state.forceWorking)
        : Boolean(state.beamPreview || domWorking || snapWorking);
      if (lastComposerFrame) {
        lastComposerFrame.setAttribute('data-cb-working', working ? 'true' : 'false');
      }

      effects.update({
        showBeam: Boolean(s.composerWorkingBeam),
        active: working,
        paletteKey: s.composerWorkingBeamPalette || 'gemini',
        quotaTone: quotaTone,
        speedScale: (Number(s.composerWorkingBeamSpeed) || 100) / 100,
        showQuotaHalo: Boolean(dom.isCodexComposer && s.composerQuotaHalo),
        quotaPct: quotaPct,
        haloMono: s.composerQuotaHaloTone === 'monochrome'
      });

      var effectiveSbPalette = s.sidebarRunningBeamPalette === 'sync'
        ? (s.composerWorkingBeamPalette || 'gemini')
        : (s.sidebarRunningBeamPalette || 'gemini');

      CB.syncSidebarBeams({
        enabled: Boolean(s.sidebarRunningBeam),
        showUnreadDots: Boolean(s.sidebarUnreadSection),
        preview: state.sidebarPreview,
        currentThreadId: activeTid,
        runningThreads: snap.runningThreads || [],
        unreadThreads: snap.unreadThreads || [],
        style: s.sidebarRunningBeamStyle || 'sweep',
        palette: effectiveSbPalette,
        quotaTone: quotaTone,
        speed: s.sidebarRunningBeamSpeed || 100,
        language: s.language || 'en',
        multiWindowActions: Boolean(s.multiWindowActions),
        onOpenNewWindow: openInNewWindow
      });

      var monStats = CB.syncSidebarMonitor
        ? CB.syncSidebarMonitor({
            enabled: Boolean(s.sidebarMonitorGroup),
            showUnread: Boolean(s.sidebarUnreadSection),
            keepReadInMonitor: Boolean(s.sidebarKeepReadInMonitor),
            beamEnabled: Boolean(s.sidebarRunningBeam),
            preview: state.sidebarPreview,
            currentThreadId: activeTid,
            runningThreads: snap.runningThreads || [],
            unreadThreads: snap.unreadThreads || [],
            style: s.sidebarRunningBeamStyle || 'sweep',
            palette: effectiveSbPalette,
            quotaTone: quotaTone,
            speed: s.sidebarRunningBeamSpeed || 100,
            language: s.language || 'en',
            multiWindowActions: Boolean(s.multiWindowActions),
            onOpenNewWindow: openInNewWindow,
            onReadChanged: function () { syncAll(); }
          })
        : { unreadCount: 0, runningCount: 0 };

      if (CB.syncTaskbarBadge) {
        CB.syncTaskbarBadge(monStats.unreadCount || 0, Boolean(s.taskbarUnreadBadge));
      }
      if (CB.syncTurnStatsFooter) {
        CB.syncTurnStatsFooter(snap, s, Boolean(dom.isCodexComposer && s.turnStatsFooter));
      }
    }

    var syncScheduled = false;
    function scheduleSync() {
      if (disposed || syncScheduled) return;
      syncScheduled = true;
      syncRaf = requestAnimationFrame(function () {
        syncRaf = 0;
        syncScheduled = false;
        if (disposed) return;
        syncAll();
      });
    }

    function handleSnapshotUpdate(snap) {
      if (!snap) return;
      state.snapshot = snap;
      var reqCount = snap.telemetry && snap.telemetry.requestCount != null ? Number(snap.telemetry.requestCount) : null;
      var snapRateTs = snap.rateLimits && Number(snap.rateLimits.updatedAtMs) ? Number(snap.rateLimits.updatedAtMs) : 0;
      var liveTs = (state.liveRateLimits && Number(state.liveRateLimits.updatedAtMs)) || 0;
      var shouldRefresh = false;
      if (snapRateTs > lastSnapRateUpdatedAt) {
        lastSnapRateUpdatedAt = snapRateTs;
        if (snapRateTs > liveTs) shouldRefresh = true;
      }
      if (lastSnapRunning === true && !snap.isRunning) shouldRefresh = true;
      if (lastSnapReqCount != null && reqCount != null && reqCount > lastSnapReqCount) shouldRefresh = true;
      lastSnapRunning = Boolean(snap.isRunning);
      if (reqCount != null) lastSnapReqCount = reqCount;
      syncAll();
      if (shouldRefresh) {
        scheduleAutoRateLimitRefresh(250, 2500, false);
      }
    }

    var lastThreadId = '';
    function checkRouteChange() {
      if (disposed) return;
      var tid = detectCurrentThreadId();
      if (tid !== lastThreadId) {
        lastThreadId = tid;
        if (activePage && activePage.isOpen()) activePage.close();
        if (tid && CB.markThreadRead) CB.markThreadRead(tid, '*');
        rpc('getThreadSnapshot', { threadId: tid }).then(function (snap) {
          if (disposed) return;
          if (snap) {
            handleSnapshotUpdate(snap);
          }
          scheduleAutoRateLimitRefresh(250, 4000, false);
        }).catch(function () {});
      }
    }

    function isOwnNode(node) {
      return Boolean(node && node.nodeType === 1 && (node.hasAttribute('data-cb-root') || (node.closest && node.closest('[data-cb-root]'))));
    }

    function isOwnMutation(mutations) {
      for (var i = 0; i < mutations.length; i++) {
        var m = mutations[i];
        if (isOwnNode(m.target)) continue;
        var hasExternal = false;
        for (var a = 0; a < m.addedNodes.length; a++) {
          if (!isOwnNode(m.addedNodes[a])) { hasExternal = true; break; }
        }
        if (hasExternal) return false;
        for (var r = 0; r < m.removedNodes.length; r++) {
          if (!isOwnNode(m.removedNodes[r])) { hasExternal = true; break; }
        }
        if (hasExternal) return false;
        if (m.addedNodes.length === 0 && m.removedNodes.length === 0) return false;
      }
      return true;
    }

    var mo = new MutationObserver(function (mutations) {
      if (disposed || isOwnMutation(mutations)) return;
      checkRouteChange();
      scheduleSync();
    });

    if (document.body) {
      mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-codex-composer'] });
    }
    var htmlMo = new MutationObserver(function () {
      if (disposed) return;
      scheduleSync();
    });
    htmlMo.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });

    globalThis.__codexBeautyPush = function (msg) {
      if (disposed || !msg) return;
      if (msg.type === 'snapshot' && msg.payload) {
        if (msg.payload.unreadThreads == null && state.snapshot && state.snapshot.unreadThreads) {
          msg.payload.unreadThreads = state.snapshot.unreadThreads;
        }
        handleSnapshotUpdate(msg.payload);
      } else if (msg.type === 'settings' && msg.payload) {
        if (msg.payload.settings) state.settings = msg.payload.settings;
        if (typeof msg.payload.customCss === 'string') state.customCss = msg.payload.customCss;
        syncAll();
      }
    };

    // Preview-only helper exposed on window for the standalone preview toolbar
    globalThis.__codexBeautyPreviewApi = {
      setWorking: function (v) { if (!disposed) { state.forceWorking = v; syncAll(); } },
      setThread: function (tid) {
        if (disposed) return Promise.resolve();
        lastThreadId = tid || '';
        return rpc('getThreadSnapshot', { threadId: tid || '' }).then(function (snap) {
          if (disposed) return;
          if (snap) handleSnapshotUpdate(snap);
        });
      },
      openModal: openModal
    };

    function onCodexBridgeMessage(ev) {
      if (disposed) return;
      var d = ev && ev.data;
      if (!d || d.type !== 'mcp-notification') return;
      if (d.method === 'account/rateLimits/updated') {
        var now = Date.now();
        var norm = normalizeLiveRateLimitsResult(d.params, now);
        if (norm.rateLimits && applyLiveRateLimits(norm.rateLimits)) renderLiveUsage();
        scheduleAutoRateLimitRefresh(350, 1500, false);
      } else if (
        d.method === 'turn/completed' ||
        d.method === 'thread/tokenUsage/updated' ||
        d.method === 'account/updated'
      ) {
        scheduleAutoRateLimitRefresh(450, 2500, false);
      }
    }

    function onFocusOrVisible() {
      if (disposed || document.visibilityState === 'hidden') return;
      if (syncCodexRateLimitQuery()) renderLiveUsage();
      scheduleAutoRateLimitRefresh(150, 3500, false);
    }

    window.addEventListener('message', onCodexBridgeMessage);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    mountSyncTimer = setTimeout(function () {
      mountSyncTimer = 0;
      if (!disposed) void refreshLiveRateLimits(false, 0);
    }, 250);

    var workingGuardTimer = setInterval(function () {
      if (!disposed) syncAll();
    }, 2000);

    var periodicRateLimitTimer = setInterval(function () {
      if (disposed) return;
      if (syncCodexRateLimitQuery()) renderLiveUsage();
      var intervalMs = document.visibilityState === 'hidden' ? 30000 : 12000;
      void refreshLiveRateLimits(false, intervalMs);
    }, 12000);

    globalThis.__codexBeautyMounted = true;
    globalThis.__codexBeautyDispose = function () {
      disposed = true;
      globalThis.__codexBeautyMounted = false;
      if (mountSyncTimer) { clearTimeout(mountSyncTimer); mountSyncTimer = 0; }
      if (autoRefreshTimer) { clearTimeout(autoRefreshTimer); autoRefreshTimer = 0; }
      clearInterval(workingGuardTimer);
      clearInterval(periodicRateLimitTimer);
      window.removeEventListener('message', onCodexBridgeMessage);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      if (syncRaf) { cancelAnimationFrame(syncRaf); syncRaf = 0; }
      mo.disconnect();
      htmlMo.disconnect();
      effects.dispose();
      popovers.dispose();
      if (CB.disposeSidebarUi) CB.disposeSidebarUi();
      if (CB.syncTaskbarBadge) CB.syncTaskbarBadge(0, false);
      if (CB.applyFontStyles) CB.applyFontStyles({}, false);
      if (CB.syncTurnStatsFooter) CB.syncTurnStatsFooter(null, {}, false);
      document.documentElement.classList.remove('cb-hide-sb-spinner');
      if (activePage && activePage.isOpen()) activePage.close();
      railBtn.removeAttribute('data-active');
      hideRailTip();
      clearFooterHostAttrs(lastFooterHost);
      lastFooterHost = null;
      clearComposerFrameAttrs(lastComposerFrame);
      lastComposerFrame = null;
      clearWallpaperLayer();
      if (strip.parentElement) strip.parentElement.removeChild(strip);
      if (newWinBtn.parentElement) newWinBtn.parentElement.removeChild(newWinBtn);
      if (railBtn.parentElement) railBtn.parentElement.removeChild(railBtn);
      if (baseStyleEl.parentElement) baseStyleEl.parentElement.removeChild(baseStyleEl);
      if (themeStyleEl.parentElement) themeStyleEl.parentElement.removeChild(themeStyleEl);
      if (customStyleEl.parentElement) customStyleEl.parentElement.removeChild(customStyleEl);
      var leftovers = document.querySelectorAll('[data-cb-root], style[id^="codex-beauty"]');
      for (var i = 0; i < leftovers.length; i++) {
        if (leftovers[i].parentElement) leftovers[i].parentElement.removeChild(leftovers[i]);
      }
    };

    syncAll();
    if (!state.snapshot) {
      rpc('getInitialState', { threadId: detectCurrentThreadId() }).then(function (res) {
        if (disposed || !res) return;
        if (res.settings) Object.assign(state.settings, res.settings);
        if (typeof res.customCss === 'string') state.customCss = res.customCss;
        if (res.snapshot) handleSnapshotUpdate(res.snapshot);
        else syncAll();
      }).catch(function () {});
    }
  }

  CB.mount = mount;
})();
