(function () {
  function openDashboardModal(ctx) {
    var h = CB.h;
    var uiText = CB.uiText;
    var fmtTokens = CB.fmtTokens;
    var fmtMoney = CB.fmtMoney;

    var existing = document.querySelector('[data-cb-root="modal"]');
    if (existing) existing.parentElement.removeChild(existing);

    var state = {
      tab: ctx.initialTab || 'overview',
      settingsTab: 'general',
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
      wpPicking: false,
      wpError: '',
      wpThumbs: {}
    };

    var backdrop = h('div', { className: 'cb-modal-backdrop', 'data-cb-root': 'modal' });
    var modal = h('div', { className: 'cb-modal' });
    backdrop.appendChild(modal);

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
      flushPendingCss();
      document.removeEventListener('keydown', onKeyDown, true);
      if (backdrop.parentElement) backdrop.parentElement.removeChild(backdrop);
    }

    function onKeyDown(ev) {
      if (ev.key === 'Escape') close();
    }

    backdrop.addEventListener('mousedown', function (ev) {
      if (ev.target === backdrop) close();
    });
    document.addEventListener('keydown', onKeyDown, true);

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
          if (!backdrop.isConnected) return;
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

    function renderOverview(body) {
      var lang = state.settings.language || 'en';
      var unit = state.settings.numberUnit || 'intl';
      var currency = state.settings.currency || 'USD';

      if (state.loading && !state.dashboard) {
        body.appendChild(h('div', { className: 'cb-card', text: uiText(lang, '正在加载 ~/.codex 用量数据...', 'Loading ~/.codex telemetry...') }));
        return;
      }

      if (state.error && !state.dashboard) {
        body.appendChild(h('div', {
          className: 'cb-card',
          'data-testid': 'cb-dashboard-error',
          style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }
        }, [
          h('div', {}, [
            h('div', { className: 'cb-setting-title', text: uiText(lang, '无法获取用量统计', 'Unable to load usage statistics') }),
            h('div', {
              className: 'cb-setting-desc',
              text: uiText(lang, '未连接到 Codex Beauty 后台守护进程（或连接已断开）。请双击桌面「Codex Beauty」快捷方式启动后重试。', 'Daemon is not connected. Launch via the "Codex Beauty" shortcut and retry.')
            })
          ]),
          h('button', {
            type: 'button',
            className: 'cb-btn cb-btn-primary',
            onClick: function () { triggerLoad(true); },
            text: uiText(lang, '重试加载', 'Retry')
          })
        ]));
        return;
      }

      var dash = state.dashboard || { totals: {}, heatmap: [], models: [], recentSessions: [], rateLimits: null };
      var tot = dash.totals || {};

      body.appendChild(h('div', { className: 'cb-kpi-grid' }, [
        h('div', { className: 'cb-card' }, [
          h('div', { className: 'cb-kpi-label', text: uiText(lang, '请求次数 / 会话', 'Requests / sessions') }),
          h('div', { className: 'cb-kpi-value', text: String(tot.requests || 0) }),
          h('div', { className: 'cb-kpi-sub', text: uiText(lang, (tot.sessions || 0) + ' 个本地会话', (tot.sessions || 0) + ' local threads') })
        ]),
        h('div', { className: 'cb-card' }, [
          h('div', { className: 'cb-kpi-label', text: uiText(lang, '累计 Token', 'Total tokens') }),
          h('div', { className: 'cb-kpi-value', text: fmtTokens(tot.totalTokens || 0, unit) }),
          h('div', { className: 'cb-kpi-sub', text: uiText(lang, '平均速度 ' + (tot.avgTps != null ? tot.avgTps + ' tok/s' : '-'), 'Avg ' + (tot.avgTps != null ? tot.avgTps + ' tok/s' : '-')) })
        ]),
        h('div', { className: 'cb-card' }, [
          h('div', { className: 'cb-kpi-label', text: uiText(lang, '缓存命中率', 'Cache hit rate') }),
          h('div', { className: 'cb-kpi-value', text: tot.cacheHitPercent != null ? tot.cacheHitPercent + '%' : '-' }),
          h('div', { className: 'cb-kpi-sub', text: uiText(lang, '缓存读取 ' + fmtTokens(tot.cachedInputTokens || 0, unit), 'Cached ' + fmtTokens(tot.cachedInputTokens || 0, unit)) })
        ]),
        h('div', { className: 'cb-card' }, [
          h('div', { className: 'cb-kpi-label', text: uiText(lang, 'API 参考费用', 'Est. API cost') }),
          h('div', { className: 'cb-kpi-value', text: fmtMoney(tot.costUsd || 0, currency) }),
          h('div', { className: 'cb-kpi-sub', text: uiText(lang, '输出 ' + fmtTokens(tot.outputTokens || 0, unit), 'Output ' + fmtTokens(tot.outputTokens || 0, unit)) })
        ])
      ]));

      if (dash.rateLimits) {
        var rl = dash.rateLimits;
        var rlCard = h('div', { className: 'cb-card' }, [
          h('div', { className: 'cb-pop-head', style: { padding: '0 0 8px' } }, [
            h('span', { className: 'cb-setting-title', text: uiText(lang, '当前账号限额状态', 'Current Codex Rate Limits') }),
            rl.planType && h('span', { className: 'cb-badge cb-badge-primary', text: String(rl.planType).toUpperCase() })
          ])
        ]);
        var grid = h('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' } });
        [['5 小时限额', '5-hour limit', rl.primary], ['每周限额', 'Weekly limit', rl.secondary]].forEach(function (pair) {
          var b = pair[2];
          if (!b) return;
          var color = CB.quotaSemanticColor(b.remainingPercent, false);
          var reset = CB.fmtResetCountdown(b.resetsAtMs, lang);
          grid.appendChild(h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } }, [
            h('div', { className: 'cb-stat-row', style: { padding: 0 } }, [
              h('span', { className: 'cb-stat-k', text: uiText(lang, pair[0], pair[1]) }),
              h('span', { className: 'cb-stat-v', text: uiText(lang, '剩余 ' + Math.round(b.remainingPercent) + '%', Math.round(b.remainingPercent) + '% left') + (reset ? ' · ' + reset : '') })
            ]),
            h('div', { className: 'cb-quota-bar-track' }, [
              h('div', { className: 'cb-quota-bar-fill', style: { width: b.remainingPercent + '%', background: color } })
            ])
          ]));
        });
        rlCard.appendChild(grid);
        body.appendChild(rlCard);
      }

      // 53-week Heatmap
      var hm = Array.isArray(dash.heatmap) ? dash.heatmap : [];
      if (hm.length > 0) {
        var hmGrid = h('div', { className: 'cb-heatmap-wrap' });
        for (var col = 0; col < 53; col++) {
          var colEl = h('div', { className: 'cb-heatmap-col' });
          for (var r = 0; r < 7; r++) {
            var idx = col * 7 + r;
            var cell = hm[idx];
            if (!cell) continue;
            colEl.appendChild(h('div', {
              className: 'cb-heatmap-cell',
              'data-level': String(cell.level || 0),
              title: cell.date + ' · ' + fmtTokens(cell.tokens, unit) + ' tokens · ' + cell.requests + ' reqs · ' + fmtMoney(cell.costUsd, currency)
            }));
          }
          hmGrid.appendChild(colEl);
        }
        body.appendChild(h('div', { className: 'cb-card' }, [
          h('div', { className: 'cb-pop-head', style: { padding: '0 0 8px' } }, [
            h('span', { className: 'cb-setting-title', text: uiText(lang, '近 53 周用量热力图', '53-Week Activity Heatmap') }),
            h('span', { className: 'cb-kpi-sub', text: uiText(lang, '数据来源 ~/.codex', 'Source ~/.codex') })
          ]),
          hmGrid
        ]));
      }

      // Models breakdown
      var models = Array.isArray(dash.models) ? dash.models : [];
      if (models.length > 0) {
        var tbody = h('tbody', {}, models.map(function (m) {
          return h('tr', {}, [
            h('td', { style: { fontWeight: 600 }, text: m.shortModel || m.model }),
            h('td', { text: String(m.requests) }),
            h('td', { text: fmtTokens(m.totalTokens, unit) + ' (' + m.sharePercent + '%)' }),
            h('td', { text: m.cacheHitPercent != null ? m.cacheHitPercent + '%' : '-' }),
            h('td', { text: m.avgTps != null ? m.avgTps + ' tok/s' : '-' }),
            h('td', { text: fmtMoney(m.costUsd, currency) })
          ]);
        }));
        body.appendChild(h('div', { className: 'cb-card' }, [
          h('div', { className: 'cb-setting-title', style: { marginBottom: '8px' }, text: uiText(lang, '模型用量分布', 'Model Breakdown') }),
          h('table', { className: 'cb-table' }, [
            h('thead', {}, h('tr', {}, [
              h('th', { text: uiText(lang, '模型', 'Model') }),
              h('th', { text: uiText(lang, '请求', 'Reqs') }),
              h('th', { text: 'Token' }),
              h('th', { text: uiText(lang, '缓存命中', 'Cache') }),
              h('th', { text: uiText(lang, '速度', 'Speed') }),
              h('th', { text: uiText(lang, '参考费用', 'Est. Cost') })
            ])),
            tbody
          ])
        ]));
      }
    }

    function renderSettings(body) {
      var s = state.settings;
      var lang = s.language || 'en';

      var subTabs = [
        { id: 'general', label: uiText(lang, '常规与外观', 'General & Appearance') },
        { id: 'effects', label: uiText(lang, '动效与侧栏', 'Effects & Sidebar') },
        { id: 'stats', label: uiText(lang, '统计与额度', 'Stats & Quota') },
        { id: 'css', label: uiText(lang, '自定义样式', 'Custom CSS') }
      ];

      var palettes = [
        { value: 'gemini', label: 'Gemini', dot: 'linear-gradient(135deg,#4285f4,#ea4335,#fbbc05)' },
        { value: 'aurora', label: uiText(lang, '极光', 'Aurora'), dot: 'linear-gradient(135deg,#29e09e,#26bdff,#db70fa)' },
        { value: 'colorful', label: uiText(lang, '炫彩', 'Colorful'), dot: 'linear-gradient(135deg,#33d170,#ad57f2,#fa57a3)' },
        { value: 'neon', label: uiText(lang, '霓虹', 'Neon'), dot: 'linear-gradient(135deg,#00d6fa,#4766ff,#fa3394)' },
        { value: 'accent', label: uiText(lang, '主题色', 'Accent'), dot: 'var(--cb-primary)' },
        { value: 'quota', label: uiText(lang, '额度色', 'Quota'), dot: '#10b981' }
      ];

      var items = [];
      function addItem(category, keywords, node) {
        items.push({ category: category, keywords: keywords.toLowerCase(), node: node });
      }

      // --- 1. General & Appearance ---
      addItem('general', 'enable master switch 启用 总开关 codex beauty', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '启用 Codex Beauty', 'Enable Codex Beauty') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '总开关：关闭后隐藏所有注入的视觉元素', 'Master switch for all injected visual overlays') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          mkSwitch(s.enabled, function (v) { applyPatch({ enabled: v }); })
        ])
      ]));

      addItem('general', 'language 界面语言 中文 english', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '界面语言', 'Interface language') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '切换概览面板与指示器文本语言', 'Language used for dashboard and telemetry labels') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          h('select', {
            className: 'cb-select',
            onChange: function (e) { applyPatch({ language: e.target.value }); }
          }, [
            h('option', { value: 'en', selected: s.language !== 'zh-CN', text: 'English' }),
            h('option', { value: 'zh-CN', selected: s.language === 'zh-CN', text: '简体中文' })
          ])
        ])
      ]));

      addItem('general', 'compact spacing 紧凑排版 间距 density', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '紧凑排版', 'Compact spacing') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '适度收紧对话正文行高与段落垂直间距，同屏显示更多内容', 'Slightly tighten line height and vertical spacing in threads') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          mkSwitch(s.compactLayout, function (v) { applyPatch({ compactLayout: v }); })
        ])
      ]));

      addItem('general', 'multi window new window popout 多开 新窗口 中键 并排', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '多开窗口快捷按钮', 'Multi-window quick actions') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '在左侧导航栏增加「新建聊天窗口」按钮，并在侧栏会话行提供悬停新窗口打开按钮及中键直开', 'Add a New Window rail button plus hover pop-out & middle-click actions on sidebar threads') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          mkSwitch(s.multiWindowActions !== false, function (v) { applyPatch({ multiWindowActions: v }); })
        ])
      ]));

      addItem('general', 'font weight family 字体 字重 微软雅黑 jetbrains cascadia fira consolas', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '本地字体与字重', 'Local Fonts & Weight') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '分别配置界面正文、代码块字体及正文字重', 'Customize UI font, monospace font, and base font weight') })
        ]),
        h('div', { className: 'cb-control-group' }, [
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
        ])
      ]));

      addItem('general', 'user bubble tint 用户消息 气泡 着色 颜色', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '用户消息气泡着色', 'User message bubble tint') }),
          h('div', { style: { marginTop: '8px' } }, [
            mkSwatches([
              { value: 'accent', label: uiText(lang, '强调色', 'Accent'), dot: 'var(--cb-primary)' },
              { value: 'blue', label: uiText(lang, '天蓝', 'Blue'), dot: '#3b82f6' },
              { value: 'emerald', label: uiText(lang, '翡翠', 'Emerald'), dot: '#10b981' },
              { value: 'violet', label: uiText(lang, '紫罗兰', 'Violet'), dot: '#8b5cf6' },
              { value: 'amber', label: uiText(lang, '琥珀', 'Amber'), dot: '#f59e0b' },
              { value: 'rose', label: uiText(lang, '玫瑰', 'Rose'), dot: '#f43f5e' }
            ], s.userBubbleTintPreset, function (v) { applyPatch({ userBubbleTintPreset: v }); })
          ])
        ]),
        h('div', { className: 'cb-control-group' }, [
          mkSlider({
            min: 10,
            max: 100,
            step: 2,
            value: s.userBubbleTintStrength,
            formatValue: function (v) { return v + '%'; },
            onLive: function (v) {
              state.settings.userBubbleTintStrength = v;
              document.documentElement.style.setProperty('--cb-bubble-strength', v + '%');
            },
            onCommit: function (v) { applyPatch({ userBubbleTintStrength: v }); }
          }),
          mkSwitch(s.userBubbleTintEnabled, function (v) { applyPatch({ userBubbleTintEnabled: v }); })
        ])
      ]));

      // Codex Desktop local wallpaper path manager & card switcher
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
            onClick: function () {
              applyPatch({ wallpaperEnabled: false, wallpaperActivePath: '' });
            },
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
            onClick: function () {
              applyPatch({ wallpaperEnabled: true, wallpaperActivePath: p });
            },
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

      addItem('general', 'wallpaper background image card 壁纸 背景 图片 卡片', h('div', { className: 'cb-card cb-wp-card-section' }, [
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
      ]));

      // --- 2. Effects & Sidebar ---
      addItem('effects', 'working composer beam webgl 流光 输入框 预览', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '工作时输入框流光 (WebGL SDF)', 'Working Composer Border Beam') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, 'Codex 生成时沿圆角边框旋转流光，空闲时自动淡出零占用', 'Animated SDF border glow when Codex is generating') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          h('button', {
            type: 'button',
            className: state.beamPreview ? 'cb-btn cb-btn-primary' : 'cb-btn',
            onClick: function () {
              state.beamPreview = !state.beamPreview;
              if (ctx.onToggleBeamPreview) ctx.onToggleBeamPreview(state.beamPreview);
              render();
            },
            text: state.beamPreview ? uiText(lang, '停止预览', 'Stop preview') : uiText(lang, '试用流光预览', 'Preview beam')
          }),
          mkSwitch(s.composerWorkingBeam, function (v) { applyPatch({ composerWorkingBeam: v }); })
        ])
      ]));

      addItem('effects', 'beam palette speed 流光 配色 速度 gemini aurora neon', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '流光配色与旋转速度', 'Beam palette & speed') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '选择边框流光配色方案并调节循环速度', 'Choose border beam colors and rotation speed') })
        ]),
        h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px', flexShrink: 0 } }, [
          mkSwatches(palettes, s.composerWorkingBeamPalette, function (v) { applyPatch({ composerWorkingBeamPalette: v }); }),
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
        ])
      ]));

      addItem('effects', 'composer quota halo 额度 光环 外框 5h weekly 周期 颜色', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '输入框外框额度光环', 'Composer Quota Halo') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '沿输入框外框弧度显示指定周期的剩余额度进度条', 'Progress halo around the composer proportional to remaining quota') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          h('select', {
            className: 'cb-select',
            onChange: function (e) { applyPatch({ composerQuotaHaloWindow: e.target.value }); }
          }, [
            h('option', { value: 'auto', selected: s.composerQuotaHaloWindow === 'auto', text: uiText(lang, '周期: 自动较低项', 'Window: Auto') }),
            h('option', { value: '5h', selected: s.composerQuotaHaloWindow === '5h', text: uiText(lang, '周期: 5 小时', 'Window: 5h') }),
            h('option', { value: 'weekly', selected: s.composerQuotaHaloWindow === 'weekly', text: uiText(lang, '周期: 每周', 'Window: Weekly') })
          ]),
          h('select', {
            className: 'cb-select',
            onChange: function (e) { applyPatch({ composerQuotaHaloTone: e.target.value }); }
          }, [
            h('option', { value: 'semantic', selected: s.composerQuotaHaloTone === 'semantic', text: uiText(lang, '语义彩色', 'Semantic') }),
            h('option', { value: 'monochrome', selected: s.composerQuotaHaloTone === 'monochrome', text: uiText(lang, '静谧单色', 'Monochrome') })
          ]),
          mkSwitch(s.composerQuotaHalo, function (v) { applyPatch({ composerQuotaHalo: v }); })
        ])
      ]));

      addItem('effects', 'sidebar running beam 侧栏 流光 扫光 脉冲 琥珀', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '侧栏运行中会话流光', 'Sidebar Running Session Beam') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '支持扫光与 3 光点脉冲，等待确认时自动切换琥珀色', 'Highlights active threads in sidebar with sweep or 3-spotlight pulse') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          h('button', {
            type: 'button',
            className: state.sidebarPreview ? 'cb-btn cb-btn-primary' : 'cb-btn',
            onClick: function () {
              state.sidebarPreview = !state.sidebarPreview;
              if (ctx.onToggleSidebarPreview) ctx.onToggleSidebarPreview(state.sidebarPreview);
              render();
            },
            text: state.sidebarPreview ? uiText(lang, '停止预览', 'Stop preview') : uiText(lang, '预览侧栏流光', 'Preview')
          }),
          h('select', {
            className: 'cb-select',
            onChange: function (e) { applyPatch({ sidebarRunningBeamStyle: e.target.value }); }
          }, [
            h('option', { value: 'sweep', selected: s.sidebarRunningBeamStyle === 'sweep', text: uiText(lang, '底部扫光', 'Sweep') }),
            h('option', { value: 'inner-pulse', selected: s.sidebarRunningBeamStyle === 'inner-pulse', text: uiText(lang, '内发光脉冲', 'Inner pulse') }),
            h('option', { value: 'outer-pulse', selected: s.sidebarRunningBeamStyle === 'outer-pulse', text: uiText(lang, '外光晕脉冲', 'Outer pulse') })
          ]),
          mkSwitch(s.sidebarRunningBeam, function (v) { applyPatch({ sidebarRunningBeam: v }); })
        ])
      ]));

      addItem('effects', 'sidebar beam palette speed 侧栏 流光 配色 速度', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '侧栏流光配色与速度', 'Sidebar beam palette & speed') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '独立配置侧栏任务流光颜色与呼吸速度', 'Configure sidebar beam colors and speed independently') })
        ]),
        h('div', { style: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px', flexShrink: 0 } }, [
          mkSwatches(palettes, s.sidebarRunningBeamPalette, function (v) { applyPatch({ sidebarRunningBeamPalette: v }); }),
          mkSlider({
            min: 25,
            max: 200,
            step: 5,
            value: s.sidebarRunningBeamSpeed,
            formatValue: function (v) { return (v / 100).toFixed(2) + 'x'; },
            onLive: function (v) {
              state.settings.sidebarRunningBeamSpeed = v;
              if (ctx.onLivePreview) ctx.onLivePreview({ sidebarRunningBeamSpeed: v });
            },
            onCommit: function (v) { applyPatch({ sidebarRunningBeamSpeed: v }); }
          })
        ])
      ]));

      addItem('effects', 'sidebar monitor unread badge 侧栏 任务监控 未读 标题', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '侧栏顶部任务监控 & 未读栏目', 'Sidebar monitor & unread section') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '在侧栏顶部置顶进行中/未读已完成任务，并在窗口标题显示未读数 (N)', 'Pin running & unread threads at sidebar top and show (N) in window title') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          mkSwatches([
            { value: 'mon', label: uiText(lang, '监控分组', 'Monitor'), active: s.sidebarMonitorGroup, chip: true },
            { value: 'unread', label: uiText(lang, '未读栏目', 'Unread'), active: s.sidebarUnreadSection, chip: true },
            { value: 'badge', label: uiText(lang, '标题未读(N)', 'Title (N)'), active: s.taskbarUnreadBadge, chip: true }
          ], '', function (v) {
            if (v === 'mon') applyPatch({ sidebarMonitorGroup: !s.sidebarMonitorGroup });
            if (v === 'unread') applyPatch({ sidebarUnreadSection: !s.sidebarUnreadSection });
            if (v === 'badge') applyPatch({ taskbarUnreadBadge: !s.taskbarUnreadBadge });
          })
        ])
      ]));

      // --- 3. Stats & Quota ---
      var quotaModeVal = s.composerQuotaIndicator ? (s.composerQuotaWindow || 'dual') : 'off';
      addItem('stats', 'composer quota window 5h weekly dual hidden 输入框 额度 显示 5小时 每周 隐藏', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '输入框额度显示', 'Composer quota display') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '选择输入框右下角显示的额度维度（双环或单独显示 5 小时 / 每周额度）', 'Choose which quota window(s) appear in the composer pill') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          mkSwatches([
            { value: 'dual', label: uiText(lang, '5h + 周', '5h + 7d'), active: quotaModeVal === 'dual', chip: true },
            { value: '5h', label: uiText(lang, '仅 5 小时', '5h only'), active: quotaModeVal === '5h', chip: true },
            { value: 'weekly', label: uiText(lang, '仅每周', 'Weekly only'), active: quotaModeVal === 'weekly', chip: true },
            { value: 'auto', label: uiText(lang, '自动较低项', 'Auto lower'), active: quotaModeVal === 'auto', chip: true },
            { value: 'off', label: uiText(lang, '隐藏', 'Hidden'), active: quotaModeVal === 'off', chip: true }
          ], '', function (v) {
            if (v === 'off') applyPatch({ composerQuotaIndicator: false });
            else applyPatch({ composerQuotaIndicator: true, composerQuotaWindow: v });
          })
        ])
      ]));

      addItem('stats', 'composer telemetry context speed muted icon only 上下文 速度 静谧灰 仅图标 指示器', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '上下文 / 速度指示器与外观', 'Context, Speed & Pill Style') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '控制上下文圆环、吞吐速度胶囊以及静谧灰/仅图标极简样式', 'Toggle context ring, throughput pill, muted monochrome, or icon-only mode') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          mkSwatches([
            { value: 'ctx', label: uiText(lang, '上下文', 'Context'), active: s.composerContextRing, chip: true },
            { value: 'spd', label: uiText(lang, '速度', 'Speed'), active: s.composerSpeedStats, chip: true },
            { value: 'muted', label: uiText(lang, '静谧灰', 'Muted'), active: s.composerMutedStyle, chip: true },
            { value: 'iconOnly', label: uiText(lang, '仅图标', 'Icon only'), active: s.composerIconOnly, chip: true }
          ], '', function (v) {
            if (v === 'ctx') applyPatch({ composerContextRing: !s.composerContextRing });
            if (v === 'spd') applyPatch({ composerSpeedStats: !s.composerSpeedStats });
            if (v === 'muted') applyPatch({ composerMutedStyle: !s.composerMutedStyle });
            if (v === 'iconOnly') applyPatch({ composerIconOnly: !s.composerIconOnly });
          })
        ])
      ]));

      addItem('stats', 'turn stats footer 对话 底栏统计', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '底栏统计', 'Turn Stats') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '在会话末尾显示用量和速度', 'Show usage and generation speed at the end of the conversation') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          mkSwitch(s.turnStatsFooter, function (v) { applyPatch({ turnStatsFooter: v }); })
        ])
      ]));

      addItem('stats', 'number unit currency usd cny 计数单位 币种 汇率', h('div', { className: 'cb-setting-row' }, [
        h('div', {}, [
          h('div', { className: 'cb-setting-title', text: uiText(lang, '计数单位与显示币种', 'Number Units & Currency') }),
          h('div', { className: 'cb-setting-desc', text: uiText(lang, '切换 Token 缩写格式（K/M/B 或 万/亿）与参考费用币种', 'Choose token abbreviation format and cost display currency') })
        ]),
        h('div', { className: 'cb-control-group' }, [
          h('select', {
            className: 'cb-select',
            onChange: function (e) { applyPatch({ numberUnit: e.target.value }); }
          }, [
            h('option', { value: 'intl', selected: s.numberUnit === 'intl', text: 'K / M / B' }),
            h('option', { value: 'zh', selected: s.numberUnit === 'zh', text: uiText(lang, '万 / 亿', '10K / 100M (CJK)') })
          ]),
          h('select', {
            className: 'cb-select',
            onChange: function (e) { applyPatch({ currency: e.target.value }); }
          }, ['USD', 'CNY', 'EUR', 'JPY', 'HKD', 'TWD', 'GBP'].map(function (c) {
            return h('option', { value: c, selected: s.currency === c, text: c });
          }))
        ])
      ]));

      // --- 4. Custom CSS ---
      var cssCard = h('div', { className: 'cb-card' }, [
        h('div', { className: 'cb-pop-head', style: { padding: '0 0 8px' } }, [
          h('span', { className: 'cb-setting-title', text: uiText(lang, '自定义样式 (custom.css)', 'Custom CSS (custom.css)') }),
          mkSwitch(s.customCssEnabled, function (v) { applyPatch({ customCssEnabled: v }); })
        ]),
        (function () {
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
          return h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } }, [
            ta,
            h('div', { style: { display: 'flex', justifyContent: 'flex-end', alignItems: 'center' } }, [
              h('button', {
                type: 'button',
                className: 'cb-btn',
                'data-testid': 'cb-reset-btn',
                onClick: function () { ctx.onResetSettings().then(function (d) { if (d) { state.settings = d; render(); } }); },
                text: uiText(lang, '恢复默认设置', 'Reset defaults')
              })
            ])
          ]);
        })()
      ]);
      addItem('css', 'custom css stylesheet reset defaults 自定义 样式 重置 恢复默认', cssCard);

      // Sub-tab bar + persistent search input
      var listHost = h('div', { className: 'cb-settings-content' });
      var tabBtns = {};

      function renderSettingsBody() {
        listHost.innerHTML = '';
        var q = (state.settingsSearch || '').trim().toLowerCase();
        var filtered = items.filter(function (it) {
          if (q) {
            var txt = (it.keywords + ' ' + (it.node.textContent || '')).toLowerCase();
            return txt.indexOf(q) !== -1;
          }
          return it.category === state.settingsTab;
        });

        Object.keys(tabBtns).forEach(function (tid) {
          var isAct = !q && tid === state.settingsTab;
          tabBtns[tid].className = isAct ? 'cb-subtab-btn is-active' : 'cb-subtab-btn';
        });

        if (filtered.length === 0) {
          listHost.appendChild(h('div', {
            className: 'cb-card',
            style: { textAlign: 'center', color: 'var(--cb-fg-muted)', padding: '24px 16px', fontSize: '12.5px' },
            text: uiText(lang, '未找到匹配的设置项', 'No matching settings found')
          }));
          return;
        }

        var sec = h('div', { className: 'cb-setting-section' });
        filtered.forEach(function (it) {
          sec.appendChild(it.node);
        });
        listHost.appendChild(sec);
      }

      var searchInput = h('input', {
        type: 'search',
        className: 'cb-search-input',
        'data-testid': 'cb-settings-search',
        placeholder: uiText(lang, '搜索设置项…', 'Search settings…')
      });
      searchInput.value = state.settingsSearch || '';
      searchInput.addEventListener('input', function () {
        state.settingsSearch = searchInput.value;
        renderSettingsBody();
      });

      var tabsWrap = h('div', { className: 'cb-subtabs' }, subTabs.map(function (t) {
        var btn = h('button', {
          type: 'button',
          className: state.settingsTab === t.id ? 'cb-subtab-btn is-active' : 'cb-subtab-btn',
          'data-testid': 'cb-subtab-' + t.id,
          onClick: function () {
            state.settingsTab = t.id;
            state.settingsSearch = '';
            searchInput.value = '';
            renderSettingsBody();
          },
          text: t.label
        });
        tabBtns[t.id] = btn;
        return btn;
      }));

      body.appendChild(h('div', { className: 'cb-subtabs-bar' }, [tabsWrap, searchInput]));
      body.appendChild(listHost);
      renderSettingsBody();
    }

    function triggerLoad(force) {
      if (!ctx.loadDashboard) return;
      state.error = '';
      if (!state.dashboard) state.loading = true;
      else state.refreshing = true;
      render();
      ctx.loadDashboard({ force: Boolean(force) }).then(function (dash) {
        if (!backdrop.isConnected) return;
        state.loading = false;
        state.refreshing = false;
        if (dash) state.dashboard = dash;
        else if (!state.dashboard) state.error = 'empty';
        render();
      }).catch(function (err) {
        if (!backdrop.isConnected) return;
        state.loading = false;
        state.refreshing = false;
        state.error = (err && err.message) || 'error';
        render();
      });
    }

    function render() {
      var prevScrollEl = modal.querySelector('.cb-settings-content');
      var prevScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;
      var activeEl = document.activeElement;
      var activeTestId = activeEl && activeEl.getAttribute ? activeEl.getAttribute('data-testid') : '';
      var lang = state.settings.language || 'en';
      modal.innerHTML = '';
      modal.appendChild(h('div', { className: 'cb-modal-header' }, [
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '10px' } }, [
          h('span', { className: 'cb-fab-dot' }),
          h('strong', { text: 'Codex Beauty' }),
          h('div', { className: 'cb-modal-tabs' }, [
            h('button', {
              type: 'button',
              className: 'cb-tab-btn',
              'data-active': state.tab === 'overview' ? 'true' : 'false',
              onClick: function () { state.tab = 'overview'; render(); },
              text: uiText(lang, '用量概览', 'Usage Overview')
            }),
            h('button', {
              type: 'button',
              className: 'cb-tab-btn',
              'data-active': state.tab === 'settings' ? 'true' : 'false',
              onClick: function () { state.tab = 'settings'; render(); },
              text: uiText(lang, '外观与设置', 'Appearance & Settings')
            })
          ])
        ]),
        h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } }, [
          state.tab === 'overview' && ctx.loadDashboard && h('button', {
            type: 'button',
            className: 'cb-btn',
            style: { minWidth: '72px', height: '28px' },
            disabled: state.refreshing,
            onClick: function () { triggerLoad(true); },
            text: state.refreshing ? uiText(lang, '刷新中...', 'Refreshing') : uiText(lang, '刷新', 'Refresh')
          }),
          h('button', { type: 'button', className: 'cb-close-btn', onClick: close, text: '✕' })
        ])
      ]));

      var body = h('div', {
        className: state.tab === 'settings' ? 'cb-modal-body cb-modal-body-settings' : 'cb-modal-body'
      });
      if (state.tab === 'overview') renderOverview(body);
      else renderSettings(body);
      modal.appendChild(body);
      var nextScrollEl = modal.querySelector('.cb-settings-content');
      if (nextScrollEl && prevScrollTop > 0) {
        nextScrollEl.scrollTop = prevScrollTop;
      }
      if (activeTestId === 'cb-settings-search') {
        var refocus = modal.querySelector('[data-testid="cb-settings-search"]');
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
    document.body.appendChild(backdrop);

    triggerLoad(false);
  }

  CB.openDashboardModal = openDashboardModal;
})();
