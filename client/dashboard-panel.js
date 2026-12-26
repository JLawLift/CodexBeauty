(function () {
  function openDashboardModal(ctx) {
    var h = CB.h;
    var uiText = CB.uiText;
    var fmtTokens = CB.fmtTokens;
    var fmtMoney = CB.fmtMoney;

    var existingModal = document.querySelector('[data-cb-root="modal"]');
    if (existingModal && existingModal.parentElement) existingModal.parentElement.removeChild(existingModal);
    var existingPage = document.querySelector('[data-cb-root="page"]');
    if (existingPage) {
      if (typeof existingPage.__cbCleanup === 'function') existingPage.__cbCleanup();
      else if (existingPage.parentElement) existingPage.parentElement.removeChild(existingPage);
    }

    var OUTER_TABS = ['overview', 'requests', 'errors', 'quota', 'pricing', 'settings'];
    var SETTINGS_CATS = ['general', 'beams', 'features', 'system'];
    var PAGE_TAB_KEY = 'cb_page_tab_v1';
    var SETTINGS_CAT_KEY = 'cb_settings_cat_v1';
    var USAGE_RANGE_KEY = 'cb_usage_range_v1';
    var USAGE_RANGES = ['weeklyQuota', 'today', '24h', 'yesterday', 'week', 'month', '30d', 'all'];

    function readSavedKey(key, allowed, fallback) {
      try {
        var v = localStorage.getItem(key);
        return v && allowed.indexOf(v) !== -1 ? v : fallback;
      } catch (_e) {
        return fallback;
      }
    }

    function saveKey(key, val) {
      try {
        localStorage.setItem(key, val);
      } catch (_e) {}
    }

    var initOuterTab = OUTER_TABS.indexOf(ctx.initialTab) !== -1
      ? ctx.initialTab
      : readSavedKey(PAGE_TAB_KEY, OUTER_TABS, 'overview');
    var initSettingsCat = readSavedKey(SETTINGS_CAT_KEY, SETTINGS_CATS, 'general');

    var state = {
      tab: initOuterTab,
      settingsTab: initSettingsCat,
      settingsSearch: '',
      dashboard: ctx.dashboard || null,
      loading: !ctx.dashboard,
      refreshing: false,
      error: '',
      settings: Object.assign({}, ctx.settings),
      customCss: ctx.customCss || '',
      cssTimer: 0,
      cssDirty: false,
      beamPreview: Boolean(ctx.getBeamPreview && ctx.getBeamPreview()),
      sidebarPreview: Boolean(ctx.getSidebarPreview && ctx.getSidebarPreview()),
      usage: null,
      usageQuery: { range: readSavedKey(USAGE_RANGE_KEY, USAGE_RANGES, 'weeklyQuota'), model: '', project: null },
      usageDisplay: { heatmap: 'tokens', project: 'tokens', expanded: false },
      configBusy: false,
      configFeedback: null,
      rerenderSettingsBody: null,
      wpPicking: false,
      wpError: '',
      wpThumbs: {}
    };

    var closed = false;
    var lastRenderedTab = state.tab;
    var ro = null;
    var page = h('div', { className: 'cb-page', 'data-cb-root': 'page', 'data-testid': 'cb-page' });

    function findMainSurfaceTarget() {
      var sels = [
        '[data-app-shell-surface-backing="true"]',
        'main[data-app-shell-main-surface]',
        'main.pv-main'
      ];
      for (var i = 0; i < sels.length; i++) {
        var list = document.querySelectorAll(sels[i]);
        for (var j = 0; j < list.length; j++) {
          var el = list[j];
          var r = el.getBoundingClientRect();
          if (r.width > 120 && r.height > 120) return el;
        }
      }
      return null;
    }

    function syncPageBounds() {
      if (closed) return;
      var target = findMainSurfaceTarget();
      var left = 0;
      var top = 0;
      var width = window.innerWidth;
      var height = window.innerHeight;
      if (target) {
        var tr = target.getBoundingClientRect();
        left = Math.max(0, Math.round(tr.left));
        top = Math.max(0, Math.round(tr.top));
        width = Math.max(320, Math.round(tr.width));
        height = Math.max(240, Math.round(tr.height));
      } else {
        var sb = document.querySelector('[data-sidebar-navigation-root]');
        var rail = document.querySelector('[data-app-navigation-rail="true"]');
        var sbR = sb ? sb.getBoundingClientRect() : null;
        var railR = rail ? rail.getBoundingClientRect() : null;
        left = Math.max(sbR ? Math.round(sbR.right) : 0, railR ? Math.round(railR.right) : 0, 0);
        width = Math.max(320, window.innerWidth - left);
        height = Math.max(240, window.innerHeight - top);
      }
      page.style.left = left + 'px';
      page.style.top = top + 'px';
      page.style.width = width + 'px';
      page.style.height = height + 'px';
      page.style.borderTopLeftRadius = left > 8 ? '12px' : '0px';
    }

    function flushPendingCss() {
      if (state.cssTimer) {
        clearTimeout(state.cssTimer);
        state.cssTimer = 0;
      }
      if (state.cssDirty) {
        state.cssDirty = false;
        if (ctx.onSaveCustomCss) void ctx.onSaveCustomCss(state.customCss);
      }
    }

    function close() {
      if (closed) return;
      closed = true;
      flushPendingCss();
      if (ro) {
        try { ro.disconnect(); } catch {}
        ro = null;
      }
      window.removeEventListener('resize', syncPageBounds);
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('click', onDocClick, true);
      if (page.parentElement) page.parentElement.removeChild(page);
      if (typeof ctx.onClose === 'function') ctx.onClose();
    }

    function onKeyDown(ev) {
      if (ev.key !== 'Escape') return;
      if (document.querySelector('[data-cb-root="reset-confirm-modal"]')) return;
      var ae = document.activeElement;
      if (ae && ae.getAttribute && ae.getAttribute('data-testid') === 'cb-settings-search' && state.settingsSearch && !ev.isComposing) {
        ev.preventDefault();
        state.settingsSearch = '';
        ae.value = '';
        if (typeof state.rerenderSettingsBody === 'function') state.rerenderSettingsBody();
        return;
      }
      close();
    }

    function onDocClick(ev) {
      if (closed) return;
      var target = ev.target && ev.target.nodeType === 1 ? ev.target : (ev.target && ev.target.parentElement);
      if (!target || page.contains(target)) return;
      if (target.closest('[data-cb-root="reset-confirm-modal"], [data-cb-root="popover"]')) return;
      var isSidebarItem = Boolean(target.closest('[data-app-action-sidebar-thread-row], .cb-run-item, .pv-sb-item'));
      var railHit = target.closest('[data-app-navigation-rail="true"] button, [data-app-navigation-rail="true"] a');
      var isOtherRailBtn = Boolean(
        railHit &&
        !railHit.closest('[data-cb-root="rail-btn"]') &&
        !railHit.closest('[data-cb-root="new-window-btn"]')
      );
      if (isSidebarItem || isOtherRailBtn) {
        close();
      }
    }

    page.__cbCleanup = close;
    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('click', onDocClick, true);
    window.addEventListener('resize', syncPageBounds);

    function applyPatch(patch) {
      Object.assign(state.settings, patch);
      ctx.onUpdateSettings(patch).then(function (next) {
        if (next) state.settings = Object.assign({}, next);
        render();
      });
      render();
    }

    function ensureWallpaperThumbs(paths) {
      if (!ctx.loadWallpaperThumbnail || !Array.isArray(paths)) return;
      paths.forEach(function (p) {
        if (!p || state.wpThumbs[p]) return;
        state.wpThumbs[p] = { loading: true, dataUrl: '', exists: true, error: '' };
        ctx.loadWallpaperThumbnail(p).then(function (res) {
          if (closed || !page.isConnected) return;
          state.wpThumbs[p] = {
            loading: false,
            dataUrl: (res && res.dataUrl) || '',
            exists: Boolean(res && res.ok && res.exists),
            error: (res && res.error) || ''
          };
          render();
        });
      });
    }

    function pathBaseName(p) {
      if (!p || typeof p !== 'string') return '';
      var parts = p.split(/[\\/]/);
      return parts[parts.length - 1] || p;
    }

    function mkSwitch(checked, onToggle) {
      return h('button', {
        type: 'button',
        className: 'cb-switch',
        'data-checked': checked ? 'true' : 'false',
        onClick: function () { onToggle(!checked); }
      });
    }

    function mkSwatches(items, current, onPick) {
      return h('div', { className: 'cb-swatch-row' }, items.map(function (it) {
        return h('button', {
          type: 'button',
          className: it.chip ? 'cb-swatch-pill cb-chip-toggle' : 'cb-swatch-pill',
          'data-active': (it.active != null ? it.active : current === it.value) ? 'true' : 'false',
          onClick: function () { onPick(it.value); }
        }, [
          it.dot && h('span', { className: 'cb-swatch-dot', style: { background: it.dot } }),
          h('span', { text: it.label })
        ]);
      }));
    }

    function mkSlider(opts) {
      var min = Number(opts.min);
      var max = Number(opts.max);
      var step = Number(opts.step || 1);
      var val = Number(opts.value);
      var pct = max > min ? (((val - min) / (max - min)) * 100).toFixed(1) + '%' : '0%';
      var valEl = h('span', { className: 'cb-slider-val', text: opts.formatValue(val) });
      var inputEl = h('input', {
        type: 'range',
        className: 'cb-slider',
        min: min,
        max: max,
        step: step,
        value: val,
        style: { '--cb-slider-pct': pct }
      });
      inputEl.addEventListener('input', function () {
        var next = Number(inputEl.value);
        var nextPct = max > min ? (((next - min) / (max - min)) * 100).toFixed(1) + '%' : '0%';
        inputEl.style.setProperty('--cb-slider-pct', nextPct);
        valEl.textContent = opts.formatValue(next);
        if (opts.onLive) opts.onLive(next);
      });
      inputEl.addEventListener('change', function () {
        var next = Number(inputEl.value);
        if (opts.onCommit) opts.onCommit(next);
      });
      return h('div', { className: 'cb-slider-wrap' }, [inputEl, valEl]);
    }

    function renderQuotaTab(body) {
      var lang = state.settings.language || 'en';
      var dash = state.dashboard || {};
      var rl = (ctx.getRateLimits && ctx.getRateLimits()) || dash.rateLimits || null;
      var rc = (ctx.getResetCredits && ctx.getResetCredits()) || null;

      var rlHeadRight = h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } }, [
        rl && rl.planType && h('span', { className: 'cb-badge cb-badge-primary', text: String(rl.planType).toUpperCase() }),
        typeof ctx.onRefreshResetCredits === 'function' && h('button', {
          type: 'button',
          className: 'cb-btn',
          style: { minWidth: '64px', height: '28px' },
          disabled: Boolean(rc && rc.loading),
          onClick: function () { void ctx.onRefreshResetCredits(); },
          text: (rc && rc.loading) ? uiText(lang, '刷新中…', 'Refreshing…') : uiText(lang, '刷新额度', 'Refresh')
        })
      ]);

      var rlCard = h('div', { className: 'cb-card', 'data-testid': 'cb-quota-tab-limits' }, [
        h('div', { className: 'cb-pop-head', style: { padding: '0 0 10px' } }, [
          h('span', { className: 'cb-setting-title', text: uiText(lang, '当前账号限额状态', 'Current Codex Rate Limits') }),
          rlHeadRight
        ])
      ]);

      if (rl && (rl.primary || rl.secondary)) {
        var grid = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' } });
        [['5 小时限额', '5-hour limit', rl.primary, false], ['每周限额', 'Weekly limit', rl.secondary, true]].forEach(function (pair) {
          var b = pair[2];
          if (!b) return;
          var reset = CB.fmtResetCountdown(b.resetsAtMs, lang);
          var built = CB.buildQuotaBarWithPace
            ? CB.buildQuotaBarWithPace(b, lang, pair[3])
            : {
                track: h('div', { className: 'cb-quota-bar-track' }, [
                  h('div', { className: 'cb-quota-bar-fill', style: { width: b.remainingPercent + '%', background: CB.quotaSemanticColor(b.remainingPercent, false) } })
                ]),
                paceStrip: null
              };
          grid.appendChild(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } }, [
            h('div', { className: 'cb-stat-row', style: { padding: 0 } }, [
              h('span', { className: 'cb-stat-k', text: uiText(lang, pair[0], pair[1]) }),
              h('span', { className: 'cb-stat-v', text: uiText(lang, '剩余 ' + Math.round(b.remainingPercent) + '%', Math.round(b.remainingPercent) + '% left') + (reset ? ' · ' + reset : '') })
            ]),
            built.track,
            built.paceStrip
          ]));
        });
        rlCard.appendChild(grid);
      } else {
        rlCard.appendChild(h('div', {
          className: 'cb-setting-desc',
          text: uiText(lang, '暂无活跃额度采样，发送一条 Codex 消息或点击右上角「刷新额度」即可同步。', 'No rate-limit sample yet. Send a Codex message or click Refresh.')
        }));
      }
      body.appendChild(rlCard);

      var credits = (rc && Array.isArray(rc.credits)) ? rc.credits : [];
      var availCredits = credits.filter(function (c) { return !c.status || c.status === 'available'; });
      var availCount = rc && rc.availableCount != null ? Number(rc.availableCount) : availCredits.length;
      var firstCredit = availCredits[0] || credits[0] || null;
      var badgeCls = availCount > 0 ? 'cb-badge cb-badge-ok' : 'cb-badge';
      var badgeTxt = (rc && rc.loading && rc.availableCount == null)
        ? uiText(lang, '查询中…', 'Checking…')
        : availCount > 0
          ? uiText(lang, '可用 ' + availCount + ' 张', availCount + ' available')
          : rc && rc.availableCount != null
            ? uiText(lang, '暂无可用', '0 available')
            : uiText(lang, '未同步', 'Unavailable');
      var useNativeResetSettings = ctx.useNativeResetSettings && ctx.useNativeResetSettings();

      function fmtExpiry(ms) {
        if (!ms || !Number.isFinite(ms)) return '';
        var d = new Date(ms);
        if (!Number.isFinite(d.getTime())) return '';
        return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') +
          ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      }

      function locCardTitle(title) {
        if (!title) return uiText(lang, '额度重置卡', 'Usage reset card');
        if (lang === 'zh-CN' && /Full reset\s*\(Weekly\s*\+\s*5\s*hr\)/i.test(title)) {
          return '全额重置（5 小时 + 每周）';
        }
        return title;
      }

      var resetCardBox = h('div', { className: 'cb-card', 'data-testid': 'cb-quota-tab-reset-card' }, [
        h('div', { className: 'cb-pop-head', style: { padding: '0 0 8px' } }, [
          h('div', { className: 'cb-reset-title' }, [
            h('span', { className: 'cb-setting-title', text: uiText(lang, '额度重置卡', 'Rate-Limit Reset Cards') }),
            typeof ctx.onRefreshResetCredits === 'function' && h('button', {
              type: 'button',
              className: 'cb-reset-refresh',
              'data-testid': 'cb-quota-reset-refresh',
              disabled: Boolean(rc && rc.loading),
              title: uiText(lang, '刷新重置卡状态', 'Refresh reset cards'),
              text: '↻',
              onClick: function () { void ctx.onRefreshResetCredits(); }
            })
          ]),
          h('span', { className: badgeCls, text: badgeTxt })
        ]),
        h('div', {
          className: 'cb-setting-desc',
          style: { marginBottom: availCount > 0 ? '10px' : '0' },
          text: (rc && availCount > 0 && firstCredit)
            ? [locCardTitle(firstCredit.title), fmtExpiry(firstCredit.expiresAtMs) ? uiText(lang, '有效期至 ' + fmtExpiry(firstCredit.expiresAtMs), 'Expires ' + fmtExpiry(firstCredit.expiresAtMs)) : ''].filter(Boolean).join(' · ')
            : (rc && rc.error)
              ? uiText(lang, '暂未能同步重置卡状态，点击 ↻ 重试或前往 Codex 设置查看。', 'Unable to sync reset cards. Click ↻ or check Codex settings.')
              : rc && rc.loading
                ? uiText(lang, '正在同步账号重置卡状态…', 'Syncing reset card status…')
                : availCount > 0
                  ? uiText(lang, '已同步可用张数。', 'Available count synced.')
                  : rc && rc.availableCount != null
                    ? uiText(lang, '当前账号暂无可用的额度重置卡。', 'No rate-limit reset cards available.')
                    : uiText(lang, '等待 Codex 同步重置卡状态…', 'Waiting for Codex to report reset cards…')
        }),
        availCount > 0 && h('div', { className: 'cb-reset-actions' }, [
          !useNativeResetSettings && h('span', { className: 'cb-setting-desc', text: uiText(lang, '点击后将弹出独立确认窗口，防止误触消耗', 'Opens a confirmation dialog before consuming') }),
          h('button', {
            type: 'button',
            className: 'cb-btn cb-btn-primary',
            disabled: useNativeResetSettings
              ? typeof ctx.onOpenCodexUsageSettings !== 'function'
              : typeof ctx.onConsumeResetCredit !== 'function',
            onClick: function () {
              if (useNativeResetSettings) {
                ctx.onOpenCodexUsageSettings();
                return;
              }
              var exp = firstCredit ? fmtExpiry(firstCredit.expiresAtMs) : '';
              CB.openResetConfirmModal({
                lang: lang,
                creditId: firstCredit && firstCredit.id,
                cardTitle: locCardTitle(firstCredit && firstCredit.title),
                expiryText: exp ? uiText(lang, '有效期至 ' + exp, 'Expires ' + exp) : '',
                availableCount: availCount,
                onConsume: ctx.onConsumeResetCredit,
                onOpenCodexUsageSettings: ctx.onOpenCodexUsageSettings
              });
            },
            text: useNativeResetSettings
              ? uiText(lang, '前往 Codex 用量设置', 'Open Codex usage settings')
              : uiText(lang, '使用重置卡', 'Use reset card')
          })
        ])
      ]);
      body.appendChild(resetCardBox);
    }

    function renderPricingTab(body) {
      var lang = state.settings.language || 'en';
      var currency = state.settings.currency || 'USD';
      var dash = state.dashboard || {};
      var rows = Array.isArray(dash.pricingTable) ? dash.pricingTable : [];

      var card = h('div', { className: 'cb-card', 'data-testid': 'cb-pricing-tab-card' }, [
        h('div', { className: 'cb-pop-head', style: { padding: '0 0 10px' } }, [
          h('div', {}, [
            h('div', { className: 'cb-setting-title', text: uiText(lang, '模型 API 参考价格（每 1M Tokens）', 'Model Reference Pricing (per 1M tokens)') }),
            h('div', { className: 'cb-setting-desc', text: uiText(lang, '与费用核算使用同一套单价表，按当前所选币种实时换算', 'Single pricing source shared with session and overview cost estimates') })
          ]),
          h('div', { className: 'cb-control-group' }, [
            h('select', {
              className: 'cb-select',
              onChange: function (e) { applyPatch({ currency: e.target.value }); }
            }, ['USD', 'CNY', 'EUR', 'JPY', 'HKD', 'TWD', 'GBP'].map(function (c) {
              return h('option', { value: c, selected: currency === c, text: c });
            }))
          ])
        ]),
        rows.length > 0
          ? h('table', { className: 'cb-table' }, [
              h('thead', {}, h('tr', {}, [
                h('th', { text: uiText(lang, '模型', 'Model') }),
                h('th', { text: uiText(lang, '输入 (/1M)', 'Input (/1M)') }),
                h('th', { text: uiText(lang, '缓存读取 (/1M)', 'Cached Input (/1M)') }),
                h('th', { text: uiText(lang, '输出 (/1M)', 'Output (/1M)') })
              ])),
              h('tbody', {}, rows.map(function (r) {
                return h('tr', {}, [
                  h('td', { style: { fontWeight: 600 }, text: r.label }),
                  h('td', { text: fmtMoney(r.input, currency) }),
                  h('td', {}, [
                    h('span', { text: fmtMoney(r.cachedInput, currency) + ' ' }),
                    r.cacheDiscountPercent > 0 && h('span', { className: 'cb-discount-pill', text: '-' + r.cacheDiscountPercent + '%' })
                  ]),
                  h('td', { text: fmtMoney(r.output, currency) })
                ]);
              }))
            ])
          : h('div', { className: 'cb-setting-desc', text: uiText(lang, '正在加载价格数据…', 'Loading pricing data…') }),
        h('div', {
          className: 'cb-setting-desc',
          style: { marginTop: '10px' },
          text: uiText(
            lang,
            '说明：OpenAI Responses / Codex 口径中 cached_input_tokens 是 input_tokens 的子集（仅命中缓存部分享受缓存折扣），reasoning_output_tokens 包含在 output_tokens 内。',
            'Note: In OpenAI / Codex accounting, cached_input_tokens is a subset of input_tokens and reasoning_output_tokens is included in output_tokens.'
          )
        })
      ]);
      body.appendChild(card);
    }

    function renderSettings(body) {
      var s = state.settings;
      var lang = s.language || 'en';

      var subTabs = [
        { id: 'general', label: uiText(lang, '常规与外观', 'General') },
        { id: 'beams', label: uiText(lang, '动效与侧栏', 'Motion & Sidebar') },
        { id: 'features', label: uiText(lang, '统计与对话', 'Stats & Chat') },
        { id: 'system', label: uiText(lang, '系统与维护', 'System') }
      ];

      var palettes = [
        { value: 'gemini', label: 'Gemini', dot: 'linear-gradient(135deg,#4285f4,#ea4335,#fbbc05)' },
        { value: 'aurora', label: uiText(lang, '极光', 'Aurora'), dot: 'linear-gradient(135deg,#29e09e,#26bdff,#db70fa)' },
        { value: 'colorful', label: uiText(lang, '炫彩', 'Colorful'), dot: 'linear-gradient(135deg,#33d170,#ad57f2,#fa57a3)' },
        { value: 'neon', label: uiText(lang, '霓虹', 'Neon'), dot: 'linear-gradient(135deg,#00d6fa,#4766ff,#fa3394)' },
        { value: 'accent', label: uiText(lang, '主题色', 'Accent'), dot: 'var(--cb-primary)' },
        { value: 'quota', label: uiText(lang, '额度色', 'Quota'), dot: '#10b981' }
      ];

      var sbPalettes = [
        { value: 'sync', label: uiText(lang, '跟随输入框', 'Follow composer'), dot: palettes.find(function (p) { return p.value === (s.composerWorkingBeamPalette || 'gemini'); })?.dot || 'var(--cb-primary)' }
      ].concat(palettes);

      function mkGroupRow(title, desc, controlEl, testId) {
        return h('div', { className: 'cb-group-row', 'data-testid': testId || null }, [
          h('div', { style: { minWidth: 0, flex: '1 1 240px' } }, [
            h('div', { className: 'cb-setting-title', text: title }),
            desc && h('div', { className: 'cb-setting-desc', text: desc })
          ]),
          h('div', { className: 'cb-control-group' }, Array.isArray(controlEl) ? controlEl : [controlEl])
        ]);
      }

      function mkSubToggleRow(title, desc, checked, onToggle, testId, withTopBorder) {
        return h('div', {
          className: withTopBorder ? 'cb-sub-row cb-sub-row-sep' : 'cb-sub-row',
          'data-testid': testId || null
        }, [
          h('div', { style: { minWidth: 0, flex: '1 1 220px' } }, [
            h('div', { className: 'cb-sub-title', text: title }),
            desc && h('div', { className: 'cb-setting-desc', text: desc })
          ]),
          mkSwitch(checked, onToggle)
        ]);
      }

      function mkSubDrawer(children) {
        return h('div', { className: 'cb-sub-drawer' }, children);
      }

      // Theme & bubble color helpers
      var themeChoices = (CB.THEME_PRESETS || [
        { id: 'default', zh: '默认', en: 'Default', dot: 'linear-gradient(135deg,#64748b,#cbd5e1)' },
        { id: 'warm-paper', zh: '暖纸', en: 'Warm Paper', dot: 'linear-gradient(135deg,#FAF7F2,#D97757)' },
        { id: 'morandi', zh: '莫兰迪', en: 'Morandi', dot: 'linear-gradient(135deg,#EFF3F1,#5A7D7C)' },
        { id: 'pixel-mascots', zh: '像素三玩偶', en: 'Pixel Mascots', dot: 'linear-gradient(135deg,#E06D53,#10A37F,#4285F4)' }
      ]).map(function (t) {
        return { value: t.id, label: uiText(lang, t.zh, t.en), dot: t.dot };
      });

      var BUBBLE_COLORS = {
        accent: 'var(--cb-primary)',
        blue: '#3b82f6',
        emerald: '#10b981',
        violet: '#8b5cf6',
        amber: '#f59e0b',
        rose: '#f43f5e'
      };

      function resolveBubbleTint(curS) {
        var preset = curS.userBubbleTintPreset || 'accent';
        return preset === 'custom'
          ? (curS.userBubbleTintColor || '#3b82f6')
          : (BUBBLE_COLORS[preset] || 'var(--cb-primary)');
      }

      // Wallpaper section builder
      var wpPaths = Array.isArray(s.wallpaperPaths) ? s.wallpaperPaths : [];
      ensureWallpaperThumbs(wpPaths);
      var wpActive = s.wallpaperActivePath || '';
      var wpEnabled = Boolean(s.wallpaperEnabled && wpActive);

      function triggerPickWallpapers() {
        if (!ctx.onPickWallpapers || state.wpPicking) return;
        state.wpPicking = true;
        state.wpError = '';
        var req = ctx.onPickWallpapers();
        render();
        req.then(function (res) {
          state.wpPicking = false;
          if (res && res.settings) {
            state.settings = Object.assign({}, res.settings);
            ensureWallpaperThumbs(state.settings.wallpaperPaths || []);
          }
          if (res && (!res.added || res.added.length === 0) && Array.isArray(res.invalid) && res.invalid.length > 0) {
            state.wpError = res.invalid[0].error || uiText(lang, '所选文件不支持作为壁纸', 'Selected file is not a supported image');
          }
          render();
        }).catch(function (err) {
          state.wpPicking = false;
          state.wpError = (err && err.message) || uiText(lang, '选择文件失败', 'Failed to open file picker');
          render();
        });
      }

      function renderWallpaperCard() {
        var wpControls = h('div', { className: 'cb-control-group' }, [
          ctx.onPickWallpapers && h('button', {
            type: 'button',
            className: 'cb-btn cb-btn-primary',
            'data-testid': 'cb-wp-add-btn',
            disabled: state.wpPicking,
            onClick: triggerPickWallpapers,
            text: state.wpPicking ? uiText(lang, '选择中…', 'Picking…') : uiText(lang, '+ 添加壁纸', '+ Add wallpaper')
          })
        ]);

        var wpTuningRow = wpPaths.length > 0
          ? h('div', { className: 'cb-wp-controls' }, [
              h('div', { className: 'cb-wp-ctrl-item' }, [
                h('span', { className: 'cb-wp-ctrl-label', text: uiText(lang, '透明度', 'Opacity') }),
                mkSlider({
                  min: 10,
                  max: 100,
                  step: 2,
                  value: s.wallpaperOpacity != null ? s.wallpaperOpacity : 32,
                  formatValue: function (v) { return v + '%'; },
                  onLive: function (v) {
                    state.settings.wallpaperOpacity = v;
                    document.documentElement.style.setProperty('--cb-wp-opacity', String(v / 100));
                  },
                  onCommit: function (v) { applyPatch({ wallpaperOpacity: v }); }
                })
              ]),
              h('div', { className: 'cb-wp-ctrl-item' }, [
                h('span', { className: 'cb-wp-ctrl-label', text: uiText(lang, '模糊', 'Blur') }),
                mkSlider({
                  min: 0,
                  max: 24,
                  step: 1,
                  value: s.wallpaperBlur != null ? s.wallpaperBlur : 0,
                  formatValue: function (v) { return v + 'px'; },
                  onLive: function (v) {
                    state.settings.wallpaperBlur = v;
                    document.documentElement.style.setProperty('--cb-wp-blur', v + 'px');
                  },
                  onCommit: function (v) { applyPatch({ wallpaperBlur: v }); }
                })
              ]),
              h('select', {
                className: 'cb-select',
                onChange: function (e) { applyPatch({ wallpaperFit: e.target.value }); }
              }, [
                h('option', { value: 'cover', selected: s.wallpaperFit !== 'contain', text: uiText(lang, '铺满 (Cover)', 'Fit: Cover') }),
                h('option', { value: 'contain', selected: s.wallpaperFit === 'contain', text: uiText(lang, '适应 (Contain)', 'Fit: Contain') })
              ])
            ])
          : null;

        var wpGrid = null;
        if (wpPaths.length === 0) {
          wpGrid = h('button', {
            type: 'button',
            className: 'cb-wp-empty',
            'data-testid': 'cb-wp-empty',
            onClick: triggerPickWallpapers
          }, [
            h('span', { style: { fontWeight: 600, color: 'var(--cb-fg)' }, text: uiText(lang, '尚未添加壁纸', 'No wallpapers added yet') }),
            h('span', { style: { fontSize: '11.5px', color: 'var(--cb-muted)' }, text: uiText(lang, '点击此处或上方「+ 添加壁纸」可一次选择多张本地图片', 'Click here or "+ Add wallpaper" above to pick one or more local images') })
          ]);
        } else {
          var cards = [
            h('div', {
              className: 'cb-wp-item',
              'data-testid': 'cb-wp-card-none',
              'data-active': !wpEnabled ? 'true' : 'false',
              role: 'button',
              tabIndex: 0,
              onClick: function () { applyPatch({ wallpaperEnabled: false, wallpaperActivePath: '' }); },
              onKeydown: function (ev) {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  applyPatch({ wallpaperEnabled: false, wallpaperActivePath: '' });
                }
              }
            }, [
              h('div', { className: 'cb-wp-thumb cb-wp-none-thumb' }, [
                h('span', { text: uiText(lang, '无', 'Off') })
              ]),
              h('div', { className: 'cb-wp-name', text: uiText(lang, '默认背景', 'Default') })
            ])
          ];

          wpPaths.forEach(function (p) {
            var isAct = wpEnabled && wpActive === p;
            var th = state.wpThumbs[p];
            var thumbContent;
            if (th && th.dataUrl) {
              thumbContent = h('img', { src: th.dataUrl, alt: pathBaseName(p), className: 'cb-wp-img-el' });
            } else if (th && !th.loading && !th.exists) {
              thumbContent = h('span', { className: 'cb-wp-missing', text: uiText(lang, '文件缺失', 'Missing') });
            } else {
              thumbContent = h('span', { className: 'cb-wp-loading', text: uiText(lang, '加载中…', 'Loading…') });
            }
            cards.push(h('div', {
              className: 'cb-wp-item',
              'data-testid': 'cb-wp-card',
              'data-active': isAct ? 'true' : 'false',
              title: p,
              role: 'button',
              tabIndex: 0,
              onClick: function () { applyPatch({ wallpaperEnabled: true, wallpaperActivePath: p }); },
              onKeydown: function (ev) {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  applyPatch({ wallpaperEnabled: true, wallpaperActivePath: p });
                }
              }
            }, [
              h('div', { className: 'cb-wp-thumb' }, [
                thumbContent,
                isAct && h('span', { className: 'cb-wp-active-badge', text: uiText(lang, '当前', 'Active') }),
                h('button', {
                  type: 'button',
                  className: 'cb-wp-remove',
                  'data-testid': 'cb-wp-remove',
                  title: uiText(lang, '移除路径', 'Remove path'),
                  onClick: function (ev) {
                    ev.stopPropagation();
                    var nextPaths = wpPaths.filter(function (x) { return x !== p; });
                    var patch = { wallpaperPaths: nextPaths };
                    if (wpActive === p) {
                      patch.wallpaperActivePath = '';
                      patch.wallpaperEnabled = false;
                    } else if (nextPaths.length === 0) {
                      patch.wallpaperEnabled = false;
                    }
                    applyPatch(patch);
                  },
                  text: '×'
                })
              ]),
              h('div', { className: 'cb-wp-name', text: pathBaseName(p) })
            ]));
          });

          wpGrid = h('div', { className: 'cb-wp-grid', 'data-testid': 'cb-wp-grid' }, cards);
        }

        return h('div', { className: 'cb-group-card cb-wp-card-section', style: { padding: '14px 16px' } }, [
          h('div', { className: 'cb-wp-head' }, [
            h('div', {}, [
              h('div', { className: 'cb-setting-title', text: uiText(lang, 'Codex 壁纸', 'Codex Wallpaper') }),
              h('div', { className: 'cb-setting-desc', text: uiText(lang, '从电脑选择图片，以卡片方式切换多张壁纸', 'Select local images and switch wallpapers with cards') })
            ]),
            wpControls
          ]),
          state.wpError && h('div', { className: 'cb-wp-error', text: state.wpError }),
          wpTuningRow,
          wpGrid
        ]);
      }

      var sections = [
        {
          id: 'general-main',
          category: 'general',
          title: uiText(lang, '常规与外观', 'General & Appearance'),
          bareInTab: true,
          items: [
            {
              id: 'enabled',
              keywords: 'enable master switch 启用 总开关 codex beauty',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, '启用 Codex Beauty', 'Enable Codex Beauty'),
                  uiText(lang, '总开关：关闭后隐藏所有注入的视觉元素', 'Master switch for all injected visual overlays'),
                  mkSwitch(s.enabled, function (v) { applyPatch({ enabled: v }); })
                )];
              }
            },
            {
              id: 'language',
              keywords: 'language 界面语言 中文 english',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, '界面语言', 'Interface language'),
                  uiText(lang, '切换概览面板与指示器文本语言', 'Language used for dashboard and telemetry labels'),
                  h('select', {
                    className: 'cb-select',
                    onChange: function (e) { applyPatch({ language: e.target.value }); }
                  }, [
                    h('option', { value: 'en', selected: s.language !== 'zh-CN', text: 'English' }),
                    h('option', { value: 'zh-CN', selected: s.language === 'zh-CN', text: '简体中文' })
                  ])
                )];
              }
            },
            {
              id: 'themePreset',
              keywords: 'theme preset warm paper morandi pixel mascots 视觉 主题 暖纸 莫兰迪 像素 玩偶',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, '内置视觉主题预设', 'Visual theme preset'),
                  uiText(lang, '一键切换暖纸、莫兰迪配色或输入框顶部像素三玩偶动效（自动适配深浅色）', 'Switch Warm Paper, Morandi palettes, or animated Pixel Mascots above the composer'),
                  mkSwatches(themeChoices, s.themePreset || 'default', function (v) {
                    if (ctx.onLivePreview) ctx.onLivePreview({ themePreset: v });
                    applyPatch({ themePreset: v });
                  }),
                  'cb-theme-preset-row'
                )];
              }
            },
            {
              id: 'fonts',
              keywords: 'font weight family 字体 字重 微软雅黑 jetbrains cascadia fira consolas',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, '本地字体与字重', 'Local Fonts & Weight'),
                  uiText(lang, '分别配置界面正文、代码块字体及正文字重', 'Customize UI font, monospace font, and base font weight'),
                  [
                    h('select', {
                      className: 'cb-select',
                      onChange: function (e) { applyPatch({ uiFontFamily: e.target.value }); }
                    }, [
                      h('option', { value: '', selected: !s.uiFontFamily, text: uiText(lang, '界面: 默认', 'UI: Default') }),
                      h('option', { value: '"Microsoft YaHei UI"', selected: s.uiFontFamily === '"Microsoft YaHei UI"', text: uiText(lang, '微软雅黑', 'Microsoft YaHei UI') }),
                      h('option', { value: '"PingFang SC"', selected: s.uiFontFamily === '"PingFang SC"', text: uiText(lang, '苹方 SC', 'PingFang SC') }),
                      h('option', { value: '"Inter"', selected: s.uiFontFamily === '"Inter"', text: 'Inter' }),
                      h('option', { value: '"Noto Sans SC"', selected: s.uiFontFamily === '"Noto Sans SC"', text: uiText(lang, '思源黑体', 'Noto Sans SC') })
                    ]),
                    h('select', {
                      className: 'cb-select',
                      onChange: function (e) { applyPatch({ codeFontFamily: e.target.value }); }
                    }, [
                      h('option', { value: '', selected: !s.codeFontFamily, text: uiText(lang, '代码: 默认', 'Code: Default') }),
                      h('option', { value: '"JetBrains Mono"', selected: s.codeFontFamily === '"JetBrains Mono"', text: 'JetBrains Mono' }),
                      h('option', { value: '"Cascadia Code"', selected: s.codeFontFamily === '"Cascadia Code"', text: 'Cascadia Code' }),
                      h('option', { value: '"Fira Code"', selected: s.codeFontFamily === '"Fira Code"', text: 'Fira Code' }),
                      h('option', { value: '"Consolas"', selected: s.codeFontFamily === '"Consolas"', text: 'Consolas' })
                    ]),
                    h('select', {
                      className: 'cb-select',
                      onChange: function (e) { applyPatch({ uiFontWeight: e.target.value }); }
                    }, [
                      h('option', { value: 'default', selected: s.uiFontWeight === 'default', text: uiText(lang, '字重: 默认', 'Weight: Default') }),
                      h('option', { value: '400', selected: s.uiFontWeight === '400', text: 'Regular (400)' }),
                      h('option', { value: '500', selected: s.uiFontWeight === '500', text: 'Medium (500)' })
                    ])
                  ]
                )];
              }
            },
            {
              id: 'compactLayout',
              keywords: 'compact spacing 紧凑排版 间距 density',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, '紧凑排版', 'Compact spacing'),
                  uiText(lang, '适度收紧对话正文行高与段落垂直间距，同屏显示更多内容', 'Slightly tighten line height and vertical spacing in threads'),
                  mkSwitch(s.compactLayout, function (v) { applyPatch({ compactLayout: v }); })
                )];
              }
            },
            {
              id: 'userBubbleTint',
              keywords: 'user bubble tint custom color preview 用户消息 气泡 着色 自定义 颜色 强度 预览',
              render: function () {
                var out = [mkGroupRow(
                  uiText(lang, '用户消息气泡着色', 'User message bubble tint'),
                  uiText(lang, '为用户发出的消息气泡添加低饱和底色与细边框，长对话中更易区分提问', 'Add a subtle low-saturation tint and hairline border to user message bubbles'),
                  mkSwitch(s.userBubbleTintEnabled, function (v) { applyPatch({ userBubbleTintEnabled: v }); })
                )];
                if (s.userBubbleTintEnabled) {
                  var curColor = s.userBubbleTintColor || '#3b82f6';
                  var previewBubble = h('span', {
                    className: 'cb-bubble-preview',
                    'data-testid': 'cb-bubble-preview',
                    style: {
                      '--cb-bubble-tint': resolveBubbleTint(s),
                      '--cb-bubble-strength': (s.userBubbleTintStrength || 22) + '%'
                    },
                    text: uiText(lang, '帮我检查一下这段实现有没有边界问题', 'Check if this implementation has any edge cases')
                  });
                  var colorInput = h('input', {
                    type: 'color',
                    value: curColor,
                    'data-testid': 'cb-bubble-color-input',
                    'aria-label': uiText(lang, '自定义颜色', 'Custom color')
                  });
                  colorInput.addEventListener('input', function () {
                    var next = String(colorInput.value || '').trim();
                    if (/^#[0-9a-fA-F]{6}$/.test(next)) {
                      state.settings.userBubbleTintPreset = 'custom';
                      state.settings.userBubbleTintColor = next;
                      previewBubble.style.setProperty('--cb-bubble-tint', next);
                      if (ctx.onLivePreview) ctx.onLivePreview({ userBubbleTintPreset: 'custom', userBubbleTintColor: next });
                    }
                  });
                  colorInput.addEventListener('change', function () {
                    var next = String(colorInput.value || '').trim();
                    if (/^#[0-9a-fA-F]{6}$/.test(next)) {
                      applyPatch({ userBubbleTintPreset: 'custom', userBubbleTintColor: next });
                    }
                  });
                  var colorPill = h('label', {
                    className: 'cb-bubble-color-pill',
                    'data-active': s.userBubbleTintPreset === 'custom' ? 'true' : 'false',
                    'data-testid': 'cb-bubble-preset-custom'
                  }, [
                    h('span', {
                      className: 'cb-swatch-dot',
                      style: {
                        background: s.userBubbleTintPreset === 'custom'
                          ? curColor
                          : 'conic-gradient(from 180deg,#52647A,#3b82f6,#10b981,#f59e0b,#8b5cf6,#f43f5e)'
                      }
                    }),
                    h('span', { text: uiText(lang, '自定义', 'Custom') }),
                    colorInput
                  ]);

                  out.push(mkSubDrawer([
                    h('div', { className: 'cb-sub-row' }, [
                      h('div', {}, [
                        h('div', { className: 'cb-sub-title', text: uiText(lang, '气泡颜色', 'Bubble color') })
                      ]),
                      h('div', { className: 'cb-swatch-row' }, [
                        mkSwatches([
                          { value: 'accent', label: uiText(lang, '强调色', 'Accent'), dot: 'var(--cb-primary)' },
                          { value: 'blue', label: uiText(lang, '天蓝', 'Blue'), dot: '#3b82f6' },
                          { value: 'emerald', label: uiText(lang, '翡翠', 'Emerald'), dot: '#10b981' },
                          { value: 'violet', label: uiText(lang, '紫罗兰', 'Violet'), dot: '#8b5cf6' },
                          { value: 'amber', label: uiText(lang, '琥珀', 'Amber'), dot: '#f59e0b' },
                          { value: 'rose', label: uiText(lang, '玫瑰', 'Rose'), dot: '#f43f5e' }
                        ], s.userBubbleTintPreset, function (v) { applyPatch({ userBubbleTintPreset: v }); }),
                        colorPill
                      ])
                    ]),
                    h('div', { className: 'cb-sub-row cb-sub-row-sep' }, [
                      h('div', { className: 'cb-sub-title', text: uiText(lang, '混合强度', 'Blend strength') }),
                      mkSlider({
                        min: 10,
                        max: 100,
                        step: 2,
                        value: s.userBubbleTintStrength,
                        formatValue: function (v) { return v === 100 ? uiText(lang, '100% 实色', '100% Solid') : v + '%'; },
                        onLive: function (v) {
                          state.settings.userBubbleTintStrength = v;
                          document.documentElement.style.setProperty('--cb-bubble-strength', v + '%');
                          previewBubble.style.setProperty('--cb-bubble-strength', v + '%');
                        },
                        onCommit: function (v) { applyPatch({ userBubbleTintStrength: v }); }
                      })
                    ]),
                    h('div', { className: 'cb-bubble-stage' }, [previewBubble])
                  ]));
                }
                return out;
              }
            },
            {
              id: 'customCss',
              keywords: 'custom css stylesheet 自定义 样式',
              render: function () {
                var activePresetMeta = (CB.THEME_PRESETS || []).find(function (t) { return t.id === (s.themePreset || 'default'); });
                var presetHint = s.themePreset && s.themePreset !== 'default' && activePresetMeta
                  ? uiText(lang, '当前预设「' + activePresetMeta.zh + '」，此处自定义 CSS 将叠加生效', 'Preset "' + activePresetMeta.en + '" is active; custom.css layers on top')
                  : uiText(lang, '持久化保存为 ~/.codex-beauty/custom.css，输入后自动热生效', 'Saved locally in ~/.codex-beauty/custom.css and hot-reloaded automatically');
                var out = [mkGroupRow(
                  uiText(lang, '自定义样式 (custom.css)', 'Custom CSS (custom.css)'),
                  presetHint,
                  mkSwitch(s.customCssEnabled, function (v) { applyPatch({ customCssEnabled: v }); })
                )];
                if (s.customCssEnabled) {
                  var ta = h('textarea', { className: 'cb-textarea', placeholder: '/* Custom CSS injected into Codex Desktop */' });
                  ta.value = state.customCss || '';
                  function persistCss() {
                    if (state.cssTimer) {
                      clearTimeout(state.cssTimer);
                      state.cssTimer = 0;
                    }
                    if (!state.cssDirty) return;
                    state.cssDirty = false;
                    Promise.resolve(ctx.onSaveCustomCss(state.customCss)).catch(function () {});
                  }
                  ta.addEventListener('input', function () {
                    state.customCss = ta.value;
                    state.cssDirty = true;
                    if (ctx.onLiveCustomCss) ctx.onLiveCustomCss(state.customCss);
                    if (state.cssTimer) clearTimeout(state.cssTimer);
                    state.cssTimer = setTimeout(persistCss, 350);
                  });
                  ta.addEventListener('blur', persistCss);
                  out.push(mkSubDrawer([ta]));
                }
                return out;
              }
            }
          ]
        },
        {
          id: 'general-wallpaper',
          category: 'general',
          custom: true,
          keywords: 'wallpaper background image card 壁纸 背景 图片 卡片',
          render: renderWallpaperCard
        },
        {
          id: 'beams-effects',
          category: 'beams',
          title: uiText(lang, '流光与动效', 'Beams & halos'),
          items: [
            {
              id: 'composerWorkingBeam',
              keywords: 'working composer beam webgl palette speed preview 流光 输入框 配色 速度 预览',
              render: function () {
                var out = [mkGroupRow(
                  uiText(lang, '工作时输入框流光 (WebGL SDF)', 'Working Composer Border Beam'),
                  uiText(lang, 'Codex 生成时沿圆角边框旋转流光，空闲时自动淡出零占用', 'Animated SDF border glow when Codex is generating; fades out idle'),
                  mkSwitch(s.composerWorkingBeam, function (v) { applyPatch({ composerWorkingBeam: v }); })
                )];
                if (s.composerWorkingBeam) {
                  out.push(mkSubDrawer([
                    h('div', { className: 'cb-sub-row' }, [
                      h('div', {}, [
                        h('div', { className: 'cb-sub-title', text: uiText(lang, '流光配色', 'Beam palette') }),
                        h('div', { className: 'cb-setting-desc', text: uiText(lang, '选择工作时输入框流光光环的色板', 'Choose the color palette for the working composer beam') })
                      ]),
                      mkSwatches(palettes, s.composerWorkingBeamPalette, function (v) { applyPatch({ composerWorkingBeamPalette: v }); })
                    ]),
                    h('div', { className: 'cb-sub-row cb-sub-row-sep' }, [
                      h('div', { className: 'cb-sub-title', text: uiText(lang, '流光速度', 'Beam speed') }),
                      mkSlider({
                        min: 25,
                        max: 200,
                        step: 5,
                        value: s.composerWorkingBeamSpeed,
                        formatValue: function (v) { return (v / 100).toFixed(2) + 'x'; },
                        onLive: function (v) {
                          state.settings.composerWorkingBeamSpeed = v;
                          if (ctx.onLivePreview) ctx.onLivePreview({ composerWorkingBeamSpeed: v });
                        },
                        onCommit: function (v) { applyPatch({ composerWorkingBeamSpeed: v }); }
                      })
                    ]),
                    h('div', { className: 'cb-sub-row cb-sub-row-sep' }, [
                      h('div', {}, [
                        h('div', { className: 'cb-sub-title', text: uiText(lang, '试用预览', 'Live preview') }),
                        h('div', { className: 'cb-setting-desc', text: state.beamPreview ? uiText(lang, '预览中：返回对话即可看到输入框旋转流光', 'Preview active on composer frame') : uiText(lang, '空闲时也可强制预览流光效果', 'Force-show composer beam while idle') })
                      ]),
                      h('button', {
                        type: 'button',
                        className: state.beamPreview ? 'cb-btn cb-btn-primary' : 'cb-btn',
                        onClick: function () {
                          state.beamPreview = !state.beamPreview;
                          if (ctx.onToggleBeamPreview) ctx.onToggleBeamPreview(state.beamPreview);
                          render();
                        },
                        text: state.beamPreview ? uiText(lang, '停止预览', 'Stop preview') : uiText(lang, '试用预览', 'Try preview')
                      })
                    ])
                  ]));
                }
                return out;
              }
            },
            {
              id: 'composerQuotaHalo',
              keywords: 'composer quota halo 额度 光环 外框 5h weekly 周期 颜色',
              render: function () {
                var out = [mkGroupRow(
                  uiText(lang, '输入框外框额度光环', 'Composer Quota Halo'),
                  uiText(lang, '沿输入框外框弧度显示指定周期的剩余额度进度条', 'Progress halo around the composer proportional to remaining quota'),
                  mkSwitch(s.composerQuotaHalo, function (v) { applyPatch({ composerQuotaHalo: v }); })
                )];
                if (s.composerQuotaHalo) {
                  out.push(mkSubDrawer([
                    h('div', { className: 'cb-sub-row' }, [
                      h('div', {}, [
                        h('div', { className: 'cb-sub-title', text: uiText(lang, '光环额度周期', 'Quota halo window') }),
                        h('div', { className: 'cb-setting-desc', text: uiText(lang, '自动模式取 5 小时与周限额中较低一项', 'Auto tracks the lower of 5-hour and weekly limits') })
                      ]),
                      h('select', {
                        className: 'cb-select',
                        onChange: function (e) { applyPatch({ composerQuotaHaloWindow: e.target.value }); }
                      }, [
                        h('option', { value: 'auto', selected: s.composerQuotaHaloWindow === 'auto', text: uiText(lang, '自动（较低项）', 'Auto (lower)') }),
                        h('option', { value: '5h', selected: s.composerQuotaHaloWindow === '5h', text: uiText(lang, '5 小时限额', '5-hour limit') }),
                        h('option', { value: 'weekly', selected: s.composerQuotaHaloWindow === 'weekly', text: uiText(lang, '周限额', 'Weekly limit') })
                      ])
                    ]),
                    h('div', { className: 'cb-sub-row cb-sub-row-sep' }, [
                      h('div', { className: 'cb-sub-title', text: uiText(lang, '光环配色', 'Halo tone') }),
                      h('select', {
                        className: 'cb-select',
                        onChange: function (e) { applyPatch({ composerQuotaHaloTone: e.target.value }); }
                      }, [
                        h('option', { value: 'semantic', selected: s.composerQuotaHaloTone === 'semantic', text: uiText(lang, '语义彩色', 'Semantic') }),
                        h('option', { value: 'monochrome', selected: s.composerQuotaHaloTone === 'monochrome', text: uiText(lang, '静谧单色', 'Monochrome') })
                      ])
                    ])
                  ]));
                }
                return out;
              }
            },
            {
              id: 'sidebarRunningBeam',
              keywords: 'sidebar running beam sync spinner 侧栏 流光 扫光 脉冲 琥珀 隐藏 旋转',
              render: function () {
                var out = [mkGroupRow(
                  uiText(lang, '侧栏运行中会话流光', 'Sidebar Running Session Beam'),
                  uiText(lang, '围绕侧栏运行中会话显示流光边框，等待确认时自动切换为琥珀色', 'Highlights active sidebar threads with sweep or pulse beam; amber when awaiting approval'),
                  mkSwitch(s.sidebarRunningBeam, function (v) { applyPatch({ sidebarRunningBeam: v }); })
                )];
                if (s.sidebarRunningBeam) {
                  var effPal = s.sidebarRunningBeamPalette === 'sync'
                    ? (s.composerWorkingBeamPalette || 'gemini')
                    : (s.sidebarRunningBeamPalette || 'gemini');
                  var sbStyle = s.sidebarRunningBeamStyle || 'sweep';
                  var sbSpeed = (Number(s.sidebarRunningBeamSpeed) || 100) / 100;
                  var sampleEl = h('div', {
                    className: 'cb-beam-sample',
                    'data-testid': 'cb-sidebar-beam-stage',
                    style: { '--cb-sb-speed': String(sbSpeed) }
                  }, [
                    h('span', { className: 'cb-run-dot', 'data-state': 'running' }),
                    h('span', { className: 'cb-run-title', text: uiText(lang, '预览：进行中的会话', 'Preview: Active conversation') }),
                    h('span', { className: 'cb-badge cb-badge-primary', text: uiText(lang, '进行中', 'Running') })
                  ]);
                  if (CB.resolveSidebarStops && CB.createSidebarBeamLayer) {
                    var stops = CB.resolveSidebarStops(effPal, 'ok');
                    for (var si = 0; si < 6; si++) {
                      sampleEl.style.setProperty('--cb-stop-' + si, stops[si]);
                    }
                    sampleEl.appendChild(CB.createSidebarBeamLayer(sbStyle));
                  }

                  out.push(mkSubDrawer([
                    h('div', { className: 'cb-sub-row' }, [
                      h('div', {}, [
                        h('div', { className: 'cb-sub-title', text: uiText(lang, '流光样式', 'Beam style') }),
                        h('div', { className: 'cb-setting-desc', text: uiText(lang, '选择底部扫光、内发光脉冲或外光晕脉冲动效', 'Choose bottom sweep, inner pulse, or outer pulse glow') })
                      ]),
                      h('select', {
                        className: 'cb-select',
                        onChange: function (e) { applyPatch({ sidebarRunningBeamStyle: e.target.value }); }
                      }, [
                        h('option', { value: 'sweep', selected: sbStyle === 'sweep', text: uiText(lang, '底部扫光', 'Bottom sweep') }),
                        h('option', { value: 'inner-pulse', selected: sbStyle === 'inner-pulse', text: uiText(lang, '内发光脉冲', 'Inner pulse') }),
                        h('option', { value: 'outer-pulse', selected: sbStyle === 'outer-pulse', text: uiText(lang, '外光晕脉冲', 'Outer pulse') })
                      ])
                    ]),
                    h('div', { className: 'cb-sub-row cb-sub-row-sep' }, [
                      h('div', { className: 'cb-sub-title', text: uiText(lang, '侧栏流光配色', 'Sidebar beam palette') }),
                      mkSwatches(sbPalettes, s.sidebarRunningBeamPalette || 'gemini', function (v) { applyPatch({ sidebarRunningBeamPalette: v }); })
                    ]),
                    h('div', { className: 'cb-sub-row cb-sub-row-sep' }, [
                      h('div', { className: 'cb-sub-title', text: uiText(lang, '侧栏流光速度', 'Sidebar beam speed') }),
                      mkSlider({
                        min: 25,
                        max: 200,
                        step: 5,
                        value: s.sidebarRunningBeamSpeed,
                        formatValue: function (v) { return (v / 100).toFixed(2) + 'x'; },
                        onLive: function (v) {
                          state.settings.sidebarRunningBeamSpeed = v;
                          sampleEl.style.setProperty('--cb-sb-speed', String(v / 100));
                          if (ctx.onLivePreview) ctx.onLivePreview({ sidebarRunningBeamSpeed: v });
                        },
                        onCommit: function (v) { applyPatch({ sidebarRunningBeamSpeed: v }); }
                      })
                    ]),
                    h('div', { className: 'cb-beam-stage' }, [sampleEl]),
                    h('div', { className: 'cb-sub-row cb-sub-row-sep' }, [
                      h('div', {}, [
                        h('div', { className: 'cb-sub-title', text: uiText(lang, '试用预览', 'Live preview') }),
                        h('div', { className: 'cb-setting-desc', text: state.sidebarPreview ? uiText(lang, '左侧边栏已展示流光与进行中示例项', 'Showing sample beam in left sidebar') : uiText(lang, '空闲时在左侧边栏预览流光边框', 'Preview beam and monitor row in sidebar while idle') })
                      ]),
                      h('button', {
                        type: 'button',
                        className: state.sidebarPreview ? 'cb-btn cb-btn-primary' : 'cb-btn',
                        onClick: function () {
                          state.sidebarPreview = !state.sidebarPreview;
                          if (ctx.onToggleSidebarPreview) ctx.onToggleSidebarPreview(state.sidebarPreview);
                          render();
                        },
                        text: state.sidebarPreview ? uiText(lang, '停止预览', 'Stop preview') : uiText(lang, '试用预览', 'Try preview')
                      })
                    ]),
                    mkSubToggleRow(
                      uiText(lang, '隐藏原生运行中旋转图标', 'Hide native running spinner'),
                      uiText(lang, '隐藏侧栏运行中会话行内置的加载旋转指示器', 'Hide native loading spinners on running sidebar rows'),
                      Boolean(s.sidebarHideNativeSpinner),
                      function (v) { applyPatch({ sidebarHideNativeSpinner: v }); },
                      'cb-setting-row-hide-spinner',
                      true
                    )
                  ]));
                }
                return out;
              }
            }
          ]
        },
        {
          id: 'beams-sidebar',
          category: 'beams',
          title: uiText(lang, '侧栏与布局', 'Sidebar & layout'),
          items: [
            {
              id: 'sidebarMonitorGroup',
              keywords: 'sidebar monitor unread keep read 侧栏 任务监控 未读 已读保留',
              render: function () {
                var out = [mkGroupRow(
                  uiText(lang, '侧栏顶部任务监控分组', 'Sidebar running monitor group'),
                  uiText(lang, '在侧栏顶部置顶展示进行中会话与等待确认提醒，空闲自动隐藏', 'Pin active threads and approval alerts at the sidebar top'),
                  mkSwitch(s.sidebarMonitorGroup, function (v) { applyPatch({ sidebarMonitorGroup: v }); })
                )];
                if (s.sidebarMonitorGroup) {
                  out.push(mkSubDrawer([
                    mkSubToggleRow(
                      uiText(lang, '在顶部分组保留未读会话', 'Keep unread chats in top group'),
                      uiText(lang, '后台完成尚未查看的会话留在顶部分组，查看已读后自动移出', 'Keep finished unread threads pinned until viewed'),
                      s.sidebarUnreadSection,
                      function (v) { applyPatch({ sidebarUnreadSection: v }); }
                    ),
                    mkSubToggleRow(
                      uiText(lang, '在顶部分组保留已查看会话', 'Keep read chats in top group'),
                      uiText(lang, '已查看的会话留在「已读保留」分组（上限 20 条），可单条移除或清空', 'Keep viewed threads in Recently Read (max 20) until manually cleared'),
                      Boolean(s.sidebarKeepReadInMonitor),
                      function (v) { applyPatch({ sidebarKeepReadInMonitor: v }); },
                      null,
                      true
                    )
                  ]));
                }
                return out;
              }
            },
            {
              id: 'taskbarUnreadBadge',
              keywords: 'taskbar badge unread 标题 未读 窗口',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, '窗口标题未读提醒 (N)', 'Window title unread badge (N)'),
                  uiText(lang, '后台会话完成时在窗口与任务栏标题前显示未读数字', 'Show unread count prefix in the Codex window title'),
                  mkSwitch(s.taskbarUnreadBadge, function (v) { applyPatch({ taskbarUnreadBadge: v }); })
                )];
              }
            },
            {
              id: 'multiWindowActions',
              keywords: 'multi window new window popout 多开 新窗口 中键 并排',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, '多开窗口快捷按钮', 'Multi-window quick actions'),
                  uiText(lang, '在左侧导航栏增加「新建聊天窗口」按钮，并在侧栏会话行提供悬停新窗口打开及中键直开', 'Add a New Window rail button plus hover pop-out & middle-click actions on sidebar threads'),
                  mkSwitch(s.multiWindowActions !== false, function (v) { applyPatch({ multiWindowActions: v }); })
                )];
              }
            }
          ]
        },
        {
          id: 'features-telemetry',
          category: 'features',
          title: uiText(lang, '统计与指示器', 'Telemetry & indicators'),
          items: [
            {
              id: 'numberUnit',
              keywords: 'number unit token 计数单位 万 亿',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, 'Token 计数单位', 'Token unit'),
                  uiText(lang, '切换 Token 缩写格式：国际 K / M / B 或中文 万 / 亿', 'Choose abbreviated units for token counts'),
                  h('select', {
                    className: 'cb-select',
                    onChange: function (e) { applyPatch({ numberUnit: e.target.value }); }
                  }, [
                    h('option', { value: 'intl', selected: s.numberUnit === 'intl', text: 'K / M / B' }),
                    h('option', { value: 'zh', selected: s.numberUnit === 'zh', text: uiText(lang, '万 / 亿', '10K / 100M (CJK)') })
                  ])
                )];
              }
            },
            {
              id: 'currency',
              keywords: 'currency usd cny eur jpy 币种 汇率 费用',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, '费用显示币种', 'Display currency'),
                  uiText(lang, '切换概览、价格表与会话统计中参考费用的显示币种', 'Choose display currency for cost estimates across Overview, Pricing, and popovers'),
                  h('select', {
                    className: 'cb-select',
                    onChange: function (e) { applyPatch({ currency: e.target.value }); }
                  }, ['USD', 'CNY', 'EUR', 'JPY', 'HKD', 'TWD', 'GBP'].map(function (c) {
                    return h('option', { value: c, selected: s.currency === c, text: c });
                  }))
                )];
              }
            },
            {
              id: 'composerContextRing',
              keywords: 'composer context ring 上下文 圆环',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, '上下文圆环', 'Context ring'),
                  uiText(lang, '在输入框底栏显示上下文窗口占用圆环与分类拆解浮窗', 'Show the context usage ring and category breakdown popover in the composer'),
                  mkSwitch(s.composerContextRing, function (v) { applyPatch({ composerContextRing: v }); })
                )];
              }
            },
            {
              id: 'composerSpeedStats',
              keywords: 'composer speed stats tps 速度 码表 统计',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, '速度与统计', 'Speed & statistics'),
                  uiText(lang, '在输入框底栏显示生成速度码表，点击或悬停查看吞吐趋势与缓存节省', 'Show the speedometer dial in the composer with throughput sparkline and cache savings'),
                  mkSwitch(s.composerSpeedStats, function (v) { applyPatch({ composerSpeedStats: v }); })
                )];
              }
            },
            {
              id: 'composerQuotaIndicator',
              keywords: 'composer quota window 5h weekly dual hidden 输入框 额度 5小时 每周',
              render: function () {
                var out = [mkGroupRow(
                  uiText(lang, '输入框额度指示器', 'Composer quota indicator'),
                  uiText(lang, '在输入框底栏显示 5 小时与每周剩余额度双环，悬停查看 7 天节奏规划', 'Show 5h & weekly quota rings in the composer with 7-day pace details'),
                  mkSwitch(s.composerQuotaIndicator, function (v) { applyPatch({ composerQuotaIndicator: v }); })
                )];
                if (s.composerQuotaIndicator) {
                  out.push(mkSubDrawer([
                    h('div', { className: 'cb-sub-row' }, [
                      h('div', {}, [
                        h('div', { className: 'cb-sub-title', text: uiText(lang, '额度周期维度', 'Quota window') }),
                        h('div', { className: 'cb-setting-desc', text: uiText(lang, '选择显示双环或单独显示 5 小时 / 每周限额', 'Choose dual rings or single 5h / weekly limit') })
                      ]),
                      h('select', {
                        className: 'cb-select',
                        onChange: function (e) { applyPatch({ composerQuotaWindow: e.target.value }); }
                      }, [
                        h('option', { value: 'dual', selected: s.composerQuotaWindow === 'dual', text: uiText(lang, '5h + 周（双环）', '5h + Weekly') }),
                        h('option', { value: 'auto', selected: s.composerQuotaWindow === 'auto', text: uiText(lang, '自动较低项', 'Auto (lower)') }),
                        h('option', { value: '5h', selected: s.composerQuotaWindow === '5h', text: uiText(lang, '仅 5 小时', '5h only') }),
                        h('option', { value: 'weekly', selected: s.composerQuotaWindow === 'weekly', text: uiText(lang, '仅每周', 'Weekly only') })
                      ])
                    ])
                  ]));
                }
                return out;
              }
            },
            {
              id: 'composerIndicatorTone',
              keywords: 'muted icon only 静谧灰 仅图标 底栏 指标 样式',
              render: function () {
                if (!s.composerContextRing && !s.composerSpeedStats && !s.composerQuotaIndicator) return [];
                return [mkSubDrawer([
                  h('div', { className: 'cb-sub-row' }, [
                    h('div', {}, [
                      h('div', { className: 'cb-sub-title', text: uiText(lang, '底栏指标样式', 'Composer indicator style') }),
                      h('div', { className: 'cb-setting-desc', text: uiText(lang, '切换语义彩色或低干扰静谧灰样式', 'Choose semantic colors or muted monochrome for composer indicators') })
                    ]),
                    h('select', {
                      className: 'cb-select',
                      onChange: function (e) { applyPatch({ composerMutedStyle: e.target.value === 'muted' }); }
                    }, [
                      h('option', { value: 'semantic', selected: !s.composerMutedStyle, text: uiText(lang, '语义彩色', 'Semantic') }),
                      h('option', { value: 'muted', selected: Boolean(s.composerMutedStyle), text: uiText(lang, '静谧灰', 'Muted gray') })
                    ])
                  ]),
                  mkSubToggleRow(
                    uiText(lang, '仅显示图标', 'Icon only'),
                    uiText(lang, '隐藏底栏百分比与 tok/s 文本标签，仅保留极简图标', 'Hide inline percentages and tok/s labels, keeping minimal icons'),
                    Boolean(s.composerIconOnly),
                    function (v) { applyPatch({ composerIconOnly: v }); },
                    null,
                    true
                  )
                ])];
              }
            },
            {
              id: 'turnStatsFooter',
              keywords: 'turn stats footer 对话 底栏统计',
              render: function () {
                return [mkGroupRow(
                  uiText(lang, '会话末尾底栏统计', 'Turn footer telemetry'),
                  uiText(lang, '在对话末尾展示所用模型、缓存命中率、Token 用量、生成速度与估算费用', 'Show model, cache hit rate, tokens, speed, and cost at the end of the thread'),
                  mkSwitch(s.turnStatsFooter, function (v) { applyPatch({ turnStatsFooter: v }); })
                )];
              }
            }
          ]
        },
        {
          id: 'system-config',
          category: 'system',
          title: uiText(lang, '配置与维护', 'Config & reset'),
          items: [
            {
              id: 'configTransfer',
              keywords: 'export import backup reset defaults 导出 导入 备份 恢复默认 设置',
              render: function () {
                var importInput = h('input', {
                  type: 'file',
                  accept: '.json,application/json',
                  'data-testid': 'cb-import-settings-input',
                  style: { display: 'none' }
                });
                importInput.addEventListener('change', function () {
                  var file = importInput.files && importInput.files[0];
                  importInput.value = '';
                  if (!file) return;
                  state.configBusy = true;
                  state.configFeedback = null;
                  render();
                  var reader = new FileReader();
                  reader.onload = function () {
                    try {
                      var parsed = JSON.parse(String(reader.result || '{}'));
                      var nextSettings = (parsed && typeof parsed.settings === 'object' && !Array.isArray(parsed.settings))
                        ? parsed.settings
                        : (parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null);
                      if (!nextSettings) throw new Error('Invalid JSON');
                      var nextCss = parsed && typeof parsed.customCss === 'string' ? parsed.customCss : null;
                      ctx.onUpdateSettings(nextSettings).then(function (updated) {
                        if (nextCss != null && ctx.onSaveCustomCss) {
                          state.customCss = nextCss;
                          return ctx.onSaveCustomCss(nextCss).then(function () { return updated; });
                        }
                        return updated;
                      }).then(function (updated) {
                        state.configBusy = false;
                        if (updated) state.settings = Object.assign({}, updated);
                        state.configFeedback = { tone: 'ok', text: uiText(lang, '已导入配置并热生效', 'Settings imported and applied') };
                        render();
                      }).catch(function (err) {
                        state.configBusy = false;
                        state.configFeedback = { tone: 'error', text: (err && err.message) || uiText(lang, '导入失败', 'Import failed') };
                        render();
                      });
                    } catch (_e) {
                      state.configBusy = false;
                      state.configFeedback = { tone: 'error', text: uiText(lang, '配置文件格式无效', 'Invalid JSON settings file') };
                      render();
                    }
                  };
                  reader.readAsText(file);
                });

                function doExport() {
                  try {
                    var payload = JSON.stringify({
                      version: 1,
                      exportedAt: new Date().toISOString(),
                      settings: state.settings,
                      customCss: state.customCss || ''
                    }, null, 2);
                    var blob = new Blob([payload], { type: 'application/json' });
                    var url = URL.createObjectURL(blob);
                    var a = document.createElement('a');
                    a.href = url;
                    a.download = 'codex-beauty-settings.json';
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
                    state.configFeedback = { tone: 'ok', text: uiText(lang, '已导出 codex-beauty-settings.json', 'Exported codex-beauty-settings.json') };
                    render();
                  } catch (err) {
                    state.configFeedback = { tone: 'error', text: (err && err.message) || uiText(lang, '导出失败', 'Export failed') };
                    render();
                  }
                }

                return [h('div', { className: 'cb-group-row', 'data-testid': 'cb-setting-row-configTransfer' }, [
                  h('div', { style: { minWidth: 0, flex: '1 1 240px' } }, [
                    h('div', { className: 'cb-setting-title', text: uiText(lang, '配置备份与重置', 'Settings backup & reset') }),
                    h('div', { className: 'cb-setting-desc', text: uiText(lang, '导出或导入 JSON 配置文件（含自定义 CSS），或将所有设置恢复默认值', 'Export or import a JSON backup (including custom.css), or restore defaults') }),
                    state.configFeedback && h('div', {
                      className: 'cb-config-feedback',
                      'data-tone': state.configFeedback.tone,
                      text: state.configFeedback.text
                    })
                  ]),
                  h('div', { className: 'cb-control-group' }, [
                    importInput,
                    h('button', {
                      type: 'button',
                      className: 'cb-btn',
                      'data-testid': 'cb-export-settings-btn',
                      disabled: state.configBusy,
                      onClick: doExport,
                      text: uiText(lang, '导出配置', 'Export')
                    }),
                    h('button', {
                      type: 'button',
                      className: 'cb-btn',
                      'data-testid': 'cb-import-settings-btn',
                      disabled: state.configBusy,
                      onClick: function () { importInput.click(); },
                      text: uiText(lang, '导入配置', 'Import')
                    }),
                    h('button', {
                      type: 'button',
                      className: 'cb-btn',
                      'data-testid': 'cb-reset-btn',
                      disabled: state.configBusy,
                      onClick: function () {
                        ctx.onResetSettings().then(function (d) {
                          if (d) {
                            state.settings = Object.assign({}, d);
                            state.configFeedback = { tone: 'ok', text: uiText(lang, '已恢复全部默认设置', 'Restored default settings') };
                            render();
                          }
                        });
                      },
                      text: uiText(lang, '恢复默认设置', 'Reset defaults')
                    })
                  ])
                ])];
              }
            }
          ]
        },
        {
          id: 'system-about',
          category: 'system',
          title: uiText(lang, '关于与运行环境', 'About & runtime'),
          items: [
            {
              id: 'about',
              keywords: 'about version runtime threads codex beauty agy-powertools 关于 版本 运行环境',
              render: function () {
                var dash = state.dashboard || {};
                var snap = (ctx.getSnapshot && ctx.getSnapshot()) || {};
                var maxCtx = snap.contextWindow && snap.contextWindow.maxTokens
                  ? fmtTokens(snap.contextWindow.maxTokens, state.settings.numberUnit || 'intl')
                  : '-';
                var sessions = dash.totals && dash.totals.sessions != null ? String(dash.totals.sessions) : '-';
                return [
                  mkGroupRow(
                    'Codex Beauty v1.0.0',
                    uiText(lang, '基于本地 CDP 与 WebGL 的非侵入式 Codex Desktop 视觉增强插件（灵感来自 WhiteBr1ck/agy-powertools）', 'Non-invasive CDP & WebGL UI enhancement plugin for OpenAI Codex Desktop (inspired by WhiteBr1ck/agy-powertools)'),
                    h('span', { className: 'cb-badge cb-badge-primary', text: uiText(lang, '零依赖注入', 'Zero-dep overlay') })
                  ),
                  mkGroupRow(
                    uiText(lang, '本地索引会话 / 上下文窗口上限', 'Indexed local threads / context limit'),
                    dash.codexDir || '~/.codex',
                    h('span', { className: 'cb-stat-v', text: sessions + ' threads · ' + maxCtx })
                  )
                ];
              }
            }
          ]
        }
      ];

      var listHost = h('div', { className: 'cb-settings-content' });
      var tabBtns = {};

      function renderSettingsBody() {
        listHost.innerHTML = '';
        var q = (state.settingsSearch || '').trim().toLowerCase();
        var tokens = q ? q.split(/\s+/).filter(Boolean) : [];

        function matches(str) {
          if (tokens.length === 0) return true;
          var hay = String(str || '').toLowerCase();
          return tokens.every(function (tk) { return hay.indexOf(tk) !== -1; });
        }

        Object.keys(tabBtns).forEach(function (cid) {
          var isAct = !q && cid === state.settingsTab;
          tabBtns[cid].setAttribute('data-active', isAct ? 'true' : 'false');
          tabBtns[cid].setAttribute('aria-selected', isAct ? 'true' : 'false');
          tabBtns[cid].tabIndex = cid === state.settingsTab ? 0 : -1;
        });

        var container = h('div', { className: 'cb-setting-section' });
        var renderedCount = 0;

        sections.forEach(function (sec) {
          if (!q && sec.category !== state.settingsTab) return;
          if (sec.custom) {
            if (!q || matches(sec.keywords + ' ' + (sec.title || ''))) {
              container.appendChild(sec.render());
              renderedCount++;
            }
            return;
          }
          var matchedRows = [];
          sec.items.forEach(function (it) {
            if (q) {
              var nodes = it.render();
              var nodeText = nodes.map(function (n) { return n.textContent || ''; }).join(' ');
              if (!matches(it.keywords + ' ' + sec.title + ' ' + nodeText)) return;
              nodes.forEach(function (n) { matchedRows.push(n); });
            } else {
              it.render().forEach(function (n) { matchedRows.push(n); });
            }
          });
          if (matchedRows.length === 0) return;
          renderedCount++;
          var card = h('div', { className: 'cb-group-card' }, matchedRows);
          if (!q && sec.bareInTab) {
            container.appendChild(card);
          } else {
            container.appendChild(h('div', { className: 'cb-section-block' }, [
              h('h3', { className: 'cb-section-heading', text: sec.title }),
              card
            ]));
          }
        });

        if (renderedCount === 0) {
          listHost.appendChild(h('div', { className: 'cb-group-card cb-empty-state', 'data-testid': 'cb-settings-search-empty' }, [
            h('div', { style: { fontWeight: 600, color: 'var(--cb-fg)' }, text: uiText(lang, '未找到匹配的设置项', 'No matching settings') }),
            h('button', {
              type: 'button',
              className: 'cb-btn',
              onClick: function () {
                state.settingsSearch = '';
                searchInput.value = '';
                renderSettingsBody();
              },
              text: uiText(lang, '清除搜索', 'Clear search')
            })
          ]));
          return;
        }

        listHost.appendChild(container);
      }

      state.rerenderSettingsBody = renderSettingsBody;

      function activateCat(cid) {
        if (SETTINGS_CATS.indexOf(cid) === -1) return;
        state.settingsTab = cid;
        saveKey(SETTINGS_CAT_KEY, cid);
        state.settingsSearch = '';
        searchInput.value = '';
        listHost.scrollTop = 0;
        renderSettingsBody();
      }

      function onCatKeydown(ev, idx) {
        var nextIdx = idx;
        if (ev.key === 'ArrowRight') nextIdx = (idx + 1) % subTabs.length;
        else if (ev.key === 'ArrowLeft') nextIdx = (idx - 1 + subTabs.length) % subTabs.length;
        else if (ev.key === 'Home') nextIdx = 0;
        else if (ev.key === 'End') nextIdx = subTabs.length - 1;
        else return;
        ev.preventDefault();
        var nextId = subTabs[nextIdx].id;
        activateCat(nextId);
        if (tabBtns[nextId]) tabBtns[nextId].focus();
      }

      var searchClearBtn = h('button', {
        type: 'button',
        className: 'cb-search-clear-btn',
        'data-testid': 'cb-settings-search-clear',
        style: { display: state.settingsSearch ? 'inline-flex' : 'none' },
        title: uiText(lang, '清除搜索', 'Clear search'),
        text: '×',
        onClick: function () {
          state.settingsSearch = '';
          searchInput.value = '';
          searchClearBtn.style.display = 'none';
          renderSettingsBody();
          searchInput.focus();
        }
      });

      var searchInput = h('input', {
        type: 'search',
        className: 'cb-search-input-inner',
        'data-testid': 'cb-settings-search',
        placeholder: uiText(lang, '搜索设置…', 'Search settings…')
      });
      searchInput.value = state.settingsSearch || '';
      searchInput.addEventListener('input', function () {
        state.settingsSearch = searchInput.value;
        searchClearBtn.style.display = state.settingsSearch ? 'inline-flex' : 'none';
        renderSettingsBody();
      });

      var searchIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      searchIcon.setAttribute('width', '14');
      searchIcon.setAttribute('height', '14');
      searchIcon.setAttribute('viewBox', '0 0 24 24');
      searchIcon.setAttribute('fill', 'none');
      searchIcon.setAttribute('stroke', 'currentColor');
      searchIcon.setAttribute('stroke-width', '2');
      searchIcon.setAttribute('aria-hidden', 'true');
      var sc = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      sc.setAttribute('cx', '11'); sc.setAttribute('cy', '11'); sc.setAttribute('r', '7');
      var sp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      sp.setAttribute('d', 'm20 20-3.5-3.5');
      searchIcon.appendChild(sc);
      searchIcon.appendChild(sp);

      var searchWrap = h('div', { className: 'cb-search-wrap' }, [searchIcon, searchInput, searchClearBtn]);

      var tabsNav = h('nav', {
        className: 'cb-page-tabs cb-settings-tabs',
        role: 'tablist',
        'data-testid': 'cb-settings-categories'
      }, subTabs.map(function (t, idx) {
        var btn = h('button', {
          type: 'button',
          className: 'cb-page-tab',
          role: 'tab',
          'data-testid': 'cb-subtab-' + t.id,
          'data-active': !state.settingsSearch && state.settingsTab === t.id ? 'true' : 'false',
          onClick: function () { activateCat(t.id); },
          onKeydown: function (ev) { onCatKeydown(ev, idx); },
          text: t.label
        });
        tabBtns[t.id] = btn;
        return btn;
      }));

      body.appendChild(h('div', { className: 'cb-settings-nav' }, [tabsNav, searchWrap]));
      body.appendChild(listHost);
      renderSettingsBody();
    }

    var dashboardRequest = 0;
    function isUsageTab(tab) {
      return tab === 'overview' || tab === 'requests' || tab === 'errors';
    }

    function triggerLoad(force) {
      if (!ctx.loadDashboard) return;
      var request = ++dashboardRequest;
      var tab = state.tab;
      var usage = isUsageTab(tab) ? Object.assign({}, state.usageQuery, {
        view: tab,
        status: tab === 'requests' ? state.usageQuery.status : '',
        day: tab === 'overview' ? '' : state.usageQuery.day,
        search: tab === 'overview' ? '' : state.usageQuery.search
      }) : undefined;
      state.error = '';
      state.loading = !state.dashboard || Boolean(usage && !state.usage);
      state.refreshing = true;
      render();
      ctx.loadDashboard({ force: Boolean(force), usage: usage }).then(function (dash) {
        if (closed || !page.isConnected || request !== dashboardRequest) return;
        state.loading = false;
        state.refreshing = false;
        if (dash) {
          state.dashboard = dash;
          if (usage && dash.usage) {
            state.usage = dash.usage;
            state.usageQuery.model = dash.usage.model;
            state.usageQuery.project = dash.usage.project;
          } else if (usage) state.error = 'empty';
        } else state.error = 'empty';
        render();
      }).catch(function (err) {
        if (closed || !page.isConnected || request !== dashboardRequest) return;
        state.loading = false;
        state.refreshing = false;
        state.error = (err && err.message) || 'error';
        render();
      });
    }

    function switchOuterTab(nextTab) {
      var resolved = OUTER_TABS.indexOf(nextTab) !== -1 ? nextTab : 'overview';
      if (state.tab === resolved) return;
      state.tab = resolved;
      saveKey(PAGE_TAB_KEY, resolved);
      if (isUsageTab(resolved)) {
        state.usage = null;
        triggerLoad(false);
      } else {
        render();
        if (resolved === 'quota' && ctx.onQuotaOpen) ctx.onQuotaOpen();
      }
    }

    function render() {
      if (closed) return;
      var sameTab = lastRenderedTab === state.tab;
      var prevScrollEl = sameTab ? (page.querySelector('.cb-settings-content') || page.querySelector('.cb-page-content')) : null;
      var prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;
      lastRenderedTab = state.tab;
      var activeEl = document.activeElement;
      var activeTestId = activeEl && activeEl.getAttribute ? activeEl.getAttribute('data-testid') : '';
      var lang = state.settings.language || 'en';

      var outerTabDefs = [
        { id: 'overview', label: uiText(lang, '概览', 'Overview') },
        { id: 'requests', label: uiText(lang, '请求事件', 'Requests') },
        { id: 'errors', label: uiText(lang, '错误事件', 'Errors') },
        { id: 'quota', label: uiText(lang, '额度', 'Quota') },
        { id: 'pricing', label: uiText(lang, '价格', 'Pricing') },
        { id: 'settings', label: uiText(lang, '设置', 'Settings') }
      ];

      page.innerHTML = '';
      var headerWrap = h('div', { className: 'cb-page-header-wrap' }, [
        h('div', { className: 'cb-page-header' }, [
          h('div', { className: 'cb-page-title-wrap' }, [
            h('div', { className: 'cb-page-icon' }, [h('span', { className: 'cb-fab-dot' })]),
            h('h1', { className: 'cb-page-title', text: 'Codex Beauty' })
          ]),
          h('div', { className: 'cb-page-toolbar' }, [
            h('div', { className: 'cb-page-tabs', role: 'tablist' }, outerTabDefs.map(function (td) {
              return h('button', {
                type: 'button',
                className: 'cb-page-tab',
                role: 'tab',
                'data-testid': 'cb-tab-' + td.id,
                'data-active': state.tab === td.id ? 'true' : 'false',
                onClick: function () { switchOuterTab(td.id); },
                text: td.label
              });
            })),
            (isUsageTab(state.tab) || state.tab === 'pricing') && ctx.loadDashboard && h('button', {
              type: 'button',
              className: 'cb-btn',
              style: { minWidth: '72px', height: '30px' },
              disabled: state.refreshing,
              onClick: function () { triggerLoad(true); },
              text: state.refreshing ? uiText(lang, '刷新中...', 'Refreshing') : uiText(lang, '刷新', 'Refresh')
            }),
            h('button', {
              type: 'button',
              className: 'cb-page-close-btn',
              'data-testid': 'cb-page-close',
              onClick: close,
              text: uiText(lang, '← 返回', '← Back')
            })
          ])
        ])
      ]);
      page.appendChild(headerWrap);

      var scrollEl = null;
      if (state.tab === 'settings') {
        var body = h('div', { className: 'cb-page-body-settings' });
        renderSettings(body);
        page.appendChild(body);
        scrollEl = body.querySelector('.cb-settings-content');
      } else {
        var content = h('div', { className: 'cb-page-content' });
        var inner = h('div', { className: 'cb-page-inner' });
        if (isUsageTab(state.tab)) {
          var usageQuery = Object.assign({}, state.usageQuery, { view: state.tab });
          if (state.tab === 'overview') usageQuery.day = '';
          CB.renderUsageOverview(inner, {
            data: state.usage, query: usageQuery, display: state.usageDisplay,
            settings: state.settings, loading: state.loading, error: state.error,
            queryChange: function (patch) {
              if (USAGE_RANGES.indexOf(patch.range) !== -1) saveKey(USAGE_RANGE_KEY, patch.range);
              Object.assign(state.usageQuery, patch);
              state.usage = null;
              if (patch.range === 'custom' && (!state.usageQuery.start || !state.usageQuery.end)) render();
              else triggerLoad(false);
            },
            displayChange: function (key, value) { state.usageDisplay[key] = value; render(); },
            drill: function (patch) {
              Object.assign(state.usageQuery, { page: 1, day: '', status: '', search: '' }, patch);
              var tab = patch.view || 'requests';
              if (tab === state.tab) triggerLoad(false);
              else switchOuterTab(tab);
            }
          });
        }
        else if (state.tab === 'quota') renderQuotaTab(inner);
        else if (state.tab === 'pricing') renderPricingTab(inner);
        content.appendChild(inner);
        page.appendChild(content);
        scrollEl = content;
      }

      if (scrollEl) {
        if (prevScrollTop > 0) scrollEl.scrollTop = prevScrollTop;
        var syncScrolled = function () {
          if (scrollEl.scrollTop > 2) headerWrap.setAttribute('data-scrolled', 'true');
          else headerWrap.removeAttribute('data-scrolled');
        };
        syncScrolled();
        scrollEl.addEventListener('scroll', syncScrolled, { passive: true });
      }

      if (activeTestId === 'cb-settings-search') {
        var refocus = page.querySelector('[data-testid="cb-settings-search"]');
        if (refocus && typeof refocus.focus === 'function') {
          try {
            refocus.focus();
            var len = refocus.value ? refocus.value.length : 0;
            if (typeof refocus.setSelectionRange === 'function') refocus.setSelectionRange(len, len);
          } catch {}
        }
      }
    }

    render();
    document.body.appendChild(page);
    syncPageBounds();

    if (typeof ResizeObserver === 'function') {
      ro = new ResizeObserver(syncPageBounds);
      var surf = findMainSurfaceTarget();
      var sbEl = document.querySelector('[data-sidebar-navigation-root]');
      var railEl = document.querySelector('[data-app-navigation-rail="true"]');
      if (surf) ro.observe(surf);
      if (sbEl) ro.observe(sbEl);
      if (railEl) ro.observe(railEl);
      ro.observe(document.documentElement);
    }

    triggerLoad(false);
    if (state.tab === 'quota' && ctx.onQuotaOpen) ctx.onQuotaOpen();

    return {
      close: close,
      setTab: function (nextTab) {
        if (closed) return;
        switchOuterTab(nextTab);
      },
      refresh: function () {
        if (!closed) render();
      },
      isOpen: function () {
        return !closed && page.isConnected;
      }
    };
  }

  CB.openDashboardModal = openDashboardModal;
  CB.openDashboardPage = openDashboardModal;
})();
