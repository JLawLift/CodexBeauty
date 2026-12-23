(function () {
  var CATEGORY_COLORS = {
    system: '#6366f1',
    tools: '#f59e0b',
    user: '#3b82f6',
    assistant: '#10b981',
    reasoning: '#a855f7',
    free: 'var(--cb-secondary)'
  };

  var CATEGORY_NAMES = {
    'zh-CN': {
      system: '系统指令与工具定义',
      tools: '工具调用与输出',
      user: '用户输入消息',
      assistant: '助手回复内容',
      reasoning: '思维推理过程',
      free: '剩余可用空间'
    },
    en: {
      system: 'System & tools',
      tools: 'Tool calls & outputs',
      user: 'User messages',
      assistant: 'Assistant replies',
      reasoning: 'Reasoning trace',
      free: 'Free space'
    }
  };

  var CURRENCY_META = {
    USD: { symbol: '$', rate: 1, decimals: 2 },
    CNY: { symbol: '¥', rate: 7.25, decimals: 2 },
    EUR: { symbol: '€', rate: 0.92, decimals: 2 },
    JPY: { symbol: '¥', rate: 154, decimals: 0 },
    HKD: { symbol: 'HK$', rate: 7.78, decimals: 2 },
    TWD: { symbol: 'NT$', rate: 32.5, decimals: 1 },
    GBP: { symbol: '£', rate: 0.79, decimals: 2 }
  };

  function uiText(lang, zh, en) {
    return lang === 'zh-CN' ? zh : en;
  }

  function fmtTokens(value, unit) {
    var n = Number(value);
    if (!Number.isFinite(n) || n < 0) return '-';
    if (n === 0) return '0';
    if (unit === 'zh') {
      if (n >= 1e8) return (n / 1e8).toFixed(2) + '亿';
      if (n >= 1e4) return (n / 1e4).toFixed(n >= 1e6 ? 0 : 1) + '万';
      if (n >= 1000) return (n / 1000).toFixed(1) + 'K';
      return String(Math.round(n));
    }
    if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e8 ? 1 : 2) + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K';
    return String(Math.round(n));
  }

  function fmtMoney(usd, currency) {
    var n = Number(usd);
    if (!Number.isFinite(n)) return '-';
    var meta = CURRENCY_META[currency] || CURRENCY_META.USD;
    var val = n * meta.rate;
    if (val > 0 && val < 0.01 && meta.decimals >= 2) return meta.symbol + val.toFixed(4);
    return meta.symbol + val.toFixed(meta.decimals);
  }

  function fmtDuration(ms) {
    var n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return '-';
    if (n < 1000) return Math.round(n) + 'ms';
    var sec = n / 1000;
    if (sec < 60) return sec.toFixed(1) + 's';
    var m = Math.floor(sec / 60);
    var s = Math.round(sec % 60);
    return m + 'm ' + s + 's';
  }

  function fmtResetCountdown(ms, lang) {
    if (!Number.isFinite(ms)) return '';
    var diff = ms - Date.now();
    if (diff <= 0) return '';
    var totalMin = Math.max(1, Math.ceil(diff / 60000));
    var days = Math.floor(totalMin / 1440);
    var hours = Math.floor((totalMin % 1440) / 60);
    var mins = totalMin % 60;
    if (lang === 'zh-CN') {
      if (days > 0) return hours > 0 ? days + '天' + hours + '小时后' : days + '天后';
      if (hours > 0) return mins > 0 ? hours + '小时' + mins + '分后' : hours + '小时后';
      return mins + '分后';
    }
    if (days > 0) return hours > 0 ? days + 'd ' + hours + 'h' : days + 'd';
    if (hours > 0) return mins > 0 ? hours + 'h ' + mins + 'm' : hours + 'h';
    return mins + 'm';
  }

  function quotaSemanticColor(pct, muted) {
    if (muted) return 'currentColor';
    if (pct == null) return 'currentColor';
    if (pct < 20) return 'var(--cb-error)';
    if (pct < 50) return 'var(--cb-warning)';
    return 'var(--cb-success)';
  }

  function svgEl(tag, attrs) {
    var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) {
      for (var k in attrs) {
        if (attrs[k] != null) {
          el.setAttribute(k, String(attrs[k]));
          if ((k === 'stroke' || k === 'fill') && String(attrs[k]).startsWith('var(--cb-')) {
            el.style.setProperty(k, String(attrs[k]), 'important');
          }
        }
      }
    }
    return el;
  }

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      for (var k in attrs) {
        var v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'className') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'style' && typeof v === 'object') {
          for (var sk in v) {
            if (sk.startsWith('--')) el.style.setProperty(sk, v[sk]);
            else if (sk === 'color' && String(v[sk]).startsWith('var(--cb-')) el.style.setProperty(sk, v[sk], 'important');
            else el.style[sk] = v[sk];
          }
        }
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    if (Array.isArray(children)) {
      for (var i = 0; i < children.length; i++) {
        if (children[i] != null && children[i] !== false) {
          el.appendChild(typeof children[i] === 'string' ? document.createTextNode(children[i]) : children[i]);
        }
      }
    } else if (children != null && children !== false) {
      el.appendChild(typeof children === 'string' ? document.createTextNode(children) : children);
    }
    return el;
  }

  function createContextRingSvg(percent, muted) {
    var clamped = Math.min(100, Math.max(0, Number(percent) || 0));
    var stroke = muted ? 'currentColor' : clamped >= 90 ? 'var(--cb-error)' : clamped >= 75 ? 'var(--cb-warning)' : 'var(--cb-primary)';
    var circ = 40.84;
    var svg = svgEl('svg', { width: 16, height: 16, viewBox: '0 0 18 18', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('circle', { cx: 9, cy: 9, r: 6.5, fill: 'none', stroke: 'currentColor', 'stroke-opacity': 0.2, 'stroke-width': 2 }));
    if (clamped > 0) {
      svg.appendChild(svgEl('circle', {
        cx: 9, cy: 9, r: 6.5, fill: 'none', stroke: stroke, 'stroke-width': 2,
        'stroke-linecap': 'round', 'stroke-dasharray': circ, 'stroke-dashoffset': circ * (1 - clamped / 100),
        transform: 'rotate(-90 9 9)'
      }));
    }
    return svg;
  }

  function createSpeedometerSvg(tps) {
    var deg = tps == null
      ? -80
      : Math.round(Math.max(-105, Math.min(105, -105 + (Math.log1p(Math.max(0, Number(tps)) / 15) / Math.log1p(240 / 15)) * 210)));
    var svg = svgEl('svg', {
      width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none',
      stroke: 'currentColor', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true'
    });
    svg.appendChild(svgEl('circle', { cx: 12, cy: 12, r: 9.1, 'stroke-width': 2.1 }));
    svg.appendChild(svgEl('path', { d: 'M7.7 16.3a6.1 6.1 0 1 1 8.6 0', 'stroke-width': 1.55, 'stroke-opacity': 0.35 }));
    var needle = svgEl('line', { x1: 12, y1: 12.2, x2: 12, y2: 6.4, 'stroke-width': 2 });
    needle.style.transformOrigin = '12px 12.2px';
    needle.style.transform = 'rotate(' + deg + 'deg)';
    needle.style.transition = 'transform 220ms ease-out';
    svg.appendChild(needle);
    svg.appendChild(svgEl('circle', { cx: 12, cy: 12.2, r: 1.5, fill: 'currentColor', stroke: 'none' }));
    return svg;
  }

  function createSingleQuotaRingSvg(percent, color) {
    var clamped = Math.min(100, Math.max(0, Number(percent) || 0));
    var circ = 40.84;
    var svg = svgEl('svg', { width: 16, height: 16, viewBox: '0 0 18 18', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('circle', { cx: 9, cy: 9, r: 6.5, fill: 'none', stroke: color, 'stroke-opacity': 0.2, 'stroke-width': 1.9 }));
    svg.appendChild(svgEl('circle', {
      cx: 9, cy: 9, r: 6.5, fill: 'none', stroke: color, 'stroke-width': 1.9,
      'stroke-linecap': 'round', 'stroke-dasharray': circ, 'stroke-dashoffset': circ * (1 - clamped / 100),
      transform: 'rotate(-90 9 9)'
    }));
    svg.appendChild(svgEl('path', { d: 'M9.6 5.5L7.1 9.4H9.1L8.4 12.5L10.9 8.6H8.9Z', fill: color }));
    return svg;
  }

  function createDualQuotaRingSvg(outerPct, innerPct, outerColor, innerColor, muted) {
    var oc = Math.min(100, Math.max(0, Number(outerPct) || 0));
    var ic = Math.min(100, Math.max(0, Number(innerPct) || 0));
    var outerCirc = 46.5;
    var innerCirc = 25.76;
    var svg = svgEl('svg', { width: 17, height: 17, viewBox: '0 0 18 18', 'aria-hidden': 'true' });
    svg.appendChild(svgEl('circle', { cx: 9, cy: 9, r: 7.4, fill: 'none', stroke: outerColor, 'stroke-opacity': 0.2, 'stroke-width': 2 }));
    if (oc > 0) {
      svg.appendChild(svgEl('circle', {
        cx: 9, cy: 9, r: 7.4, fill: 'none', stroke: outerColor, 'stroke-width': 2,
        'stroke-linecap': 'round', 'stroke-dasharray': outerCirc, 'stroke-dashoffset': outerCirc * (1 - oc / 100),
        transform: 'rotate(-90 9 9)'
      }));
    }
    svg.appendChild(svgEl('circle', { cx: 9, cy: 9, r: 4.1, fill: 'none', stroke: innerColor, 'stroke-opacity': muted ? 0.16 : 0.22, 'stroke-width': 2 }));
    if (ic > 0) {
      svg.appendChild(svgEl('circle', {
        cx: 9, cy: 9, r: 4.1, fill: 'none', stroke: innerColor, 'stroke-opacity': muted ? 0.72 : 1, 'stroke-width': 2,
        'stroke-linecap': 'round', 'stroke-dasharray': innerCirc, 'stroke-dashoffset': innerCirc * (1 - ic / 100),
        transform: 'rotate(-90 9 9)'
      }));
    }
    return svg;
  }

  function renderContextPopover(data, settings) {
    var lang = settings.language || 'en';
    var unit = settings.numberUnit || 'intl';
    var cw = (data && data.contextWindow) || {};
    var cats = Array.isArray(cw.categories) ? cw.categories : [];
    var nonFree = cats.filter(function (c) { return c.key !== 'free' && Number(c.percent) > 0; });

    var segEls = new Map();
    var rowEls = new Map();
    function setHover(key) {
      segEls.forEach(function (el, k) {
        if (key == null) { el.removeAttribute('data-dimmed'); el.removeAttribute('data-active'); }
        else if (k === key) { el.removeAttribute('data-dimmed'); el.setAttribute('data-active', 'true'); }
        else { el.setAttribute('data-dimmed', 'true'); el.removeAttribute('data-active'); }
      });
      rowEls.forEach(function (el, k) {
        if (key == null) { el.removeAttribute('data-dimmed'); el.removeAttribute('data-active'); }
        else if (k === key) { el.removeAttribute('data-dimmed'); el.setAttribute('data-active', 'true'); }
        else { el.setAttribute('data-dimmed', 'true'); el.removeAttribute('data-active'); }
      });
    }

    var usedHeadline = cw.usedPercent == null
      ? fmtTokens(cw.usedTokens, unit)
      : uiText(lang, '已使用 ' + cw.usedPercent + '%', cw.usedPercent + '% used');
    var capRight = cw.maxTokens ? fmtTokens(cw.usedTokens, unit) + ' / ' + fmtTokens(cw.maxTokens, unit) : fmtTokens(cw.usedTokens, unit);

    var bar = h('div', { className: 'cb-ctx-bar', role: 'meter', 'aria-valuenow': cw.usedPercent || 0, 'aria-valuemin': 0, 'aria-valuemax': 100 });
    nonFree.forEach(function (c) {
      var seg = h('span', {
        className: 'cb-ctx-seg',
        style: { width: Math.max(0.6, Number(c.percent) || 0) + '%', background: CATEGORY_COLORS[c.key] || 'var(--cb-primary)' },
        onMouseenter: function () { setHover(c.key); },
        onMouseleave: function () { setHover(null); }
      });
      segEls.set(c.key, seg);
      bar.appendChild(seg);
    });

    var rowsWrap = h('div', {});
    var nameMap = CATEGORY_NAMES[lang === 'zh-CN' ? 'zh-CN' : 'en'];
    cats.forEach(function (c) {
      var dotStyle = { background: CATEGORY_COLORS[c.key] || 'var(--cb-primary)' };
      if (c.key === 'free') dotStyle.boxShadow = 'inset 0 0 0 1px var(--cb-border)';
      var row = h('div', {
        className: 'cb-ctx-row',
        onMouseenter: function () { setHover(c.key); },
        onMouseleave: function () { setHover(null); }
      }, [
        h('span', { className: 'cb-ctx-dot', style: dotStyle }),
        h('span', { className: 'cb-ctx-name', text: nameMap[c.key] || c.label }),
        h('span', { className: 'cb-ctx-tok', text: fmtTokens(c.tokens, unit) }),
        h('span', { className: 'cb-ctx-pct', text: c.percent == null ? '-' : Number(c.percent).toFixed(1) + '%' })
      ]);
      rowEls.set(c.key, row);
      rowsWrap.appendChild(row);
    });

    var root = h('div', {}, [
      h('div', { className: 'cb-pop-head' }, [
        h('span', { className: 'cb-pop-title', text: uiText(lang, '上下文窗口', 'Context window') }),
        cw.compactions > 0 && h('span', { className: 'cb-badge', text: uiText(lang, '已压缩 ' + cw.compactions + ' 次', 'Compacted ' + cw.compactions + 'x') })
      ]),
      h('div', { className: 'cb-pop-hero' }, [
        h('span', { className: 'cb-pop-hero-val', text: usedHeadline }),
        h('span', { className: 'cb-pop-hero-sub', text: capRight })
      ]),
      bar,
      rowsWrap
    ]);

    var stepTotalIn = (cw.cacheReadTokens || 0) + (cw.inputTokens || 0);
    if (stepTotalIn > 0) {
      var cachePctNum = Math.min(100, Math.max(0, (cw.cacheReadTokens / stepTotalIn) * 100));
      var newPctNum = Math.max(0, 100 - cachePctNum);
      root.appendChild(h('div', { className: 'cb-sep' }));
      root.appendChild(h('div', { className: 'cb-step-cache-bar' }, [
        cachePctNum > 0 && h('span', {
          className: 'cb-step-cache-seg',
          style: { width: cachePctNum.toFixed(2) + '%', background: 'var(--cb-primary)', borderRadius: newPctNum > 0 ? '9999px 2px 2px 9999px' : '9999px' }
        }),
        newPctNum > 0 && h('span', {
          className: 'cb-step-cache-seg',
          style: { width: newPctNum.toFixed(2) + '%', background: 'var(--cb-warning)', borderRadius: cachePctNum > 0 ? '2px 9999px 9999px 2px' : '9999px' }
        })
      ]));
      root.appendChild(h('div', { className: 'cb-ctx-row' }, [
        h('span', { className: 'cb-ctx-dot', style: { background: 'var(--cb-primary)', borderRadius: '9999px' } }),
        h('span', { className: 'cb-ctx-name', text: uiText(lang, '缓存复用上下文', 'Cached context') }),
        h('span', { className: 'cb-ctx-tok', text: fmtTokens(cw.cacheReadTokens, unit) }),
        h('span', { className: 'cb-ctx-pct', text: cachePctNum.toFixed(1) + '%' })
      ]));
      root.appendChild(h('div', { className: 'cb-ctx-row' }, [
        h('span', { className: 'cb-ctx-dot', style: { background: 'var(--cb-warning)', borderRadius: '9999px' } }),
        h('span', { className: 'cb-ctx-name', text: uiText(lang, '本步新增输入', 'New input') }),
        h('span', { className: 'cb-ctx-tok', text: fmtTokens(cw.inputTokens, unit) }),
        h('span', { className: 'cb-ctx-pct', text: newPctNum.toFixed(1) + '%' })
      ]));
    }

    if (data && data.shortModel) {
      root.appendChild(h('div', { className: 'cb-sep' }));
      root.appendChild(h('div', { className: 'cb-stat-row' }, [
        h('span', { className: 'cb-stat-k', text: uiText(lang, '当前模型', 'Model') }),
        h('span', { className: 'cb-stat-v', text: data.shortModel })
      ]));
    }

    return root;
  }

  function renderSpeedStatsPopover(data, settings) {
    var lang = settings.language || 'en';
    var unit = settings.numberUnit || 'intl';
    var currency = settings.currency || 'USD';
    var tel = (data && data.telemetry) || {};
    var reqs = Array.isArray(data && data.requests) ? data.requests : [];
    var series = reqs.filter(function (r) { return r && r.tps > 0; }).slice(-14);

    function row(k, v, indent) {
      return h('div', { className: indent ? 'cb-stat-row cb-stat-row-indent' : 'cb-stat-row' }, [
        h('span', { className: 'cb-stat-k', text: k }),
        h('span', { className: 'cb-stat-v', text: v })
      ]);
    }

    var copyBtn = h('button', {
      type: 'button',
      className: 'cb-copy-mini-btn',
      text: uiText(lang, '复制统计', 'Copy'),
      onClick: function () {
        var lines = [
          (data && data.shortModel ? data.shortModel + ' · ' : '') + uiText(lang, '会话统计', 'Session Telemetry'),
          uiText(lang, '轮次 / 请求: ', 'Turns / Reqs: ') + (tel.turnCount || 0) + ' / ' + (tel.requestCount || 0),
          uiText(lang, '累计 Token: ', 'Total Tokens: ') + fmtTokens(tel.totalTokens, unit),
          uiText(lang, '缓存命中率: ', 'Cache Hit: ') + (tel.cacheHitPercent != null ? tel.cacheHitPercent + '%' : '-'),
          uiText(lang, '平均速度: ', 'Avg Speed: ') + (tel.tps != null ? tel.tps + ' tok/s' : '-'),
          uiText(lang, '参考费用: ', 'Est. Cost: ') + fmtMoney(tel.costUsd || 0, currency)
        ];
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(lines.join('\n')).then(function () {
            copyBtn.textContent = uiText(lang, '已复制 ✓', 'Copied ✓');
            setTimeout(function () { copyBtn.textContent = uiText(lang, '复制统计', 'Copy'); }, 1400);
          }).catch(function () {});
        }
      }
    });

    var savedHint = tel.cacheSavedUsd > 0
      ? uiText(lang, '缓存预估节省 ' + fmtMoney(tel.cacheSavedUsd, currency), 'Est. cache saved ' + fmtMoney(tel.cacheSavedUsd, currency))
      : '';

    var costRow = tel.costUsd != null
      ? h('div', { className: 'cb-stat-row', title: savedHint || null }, [
          h('span', { className: 'cb-stat-k', text: uiText(lang, 'API 参考费用', 'Est. API cost') }),
          h('span', { className: 'cb-stat-v', style: { display: 'inline-flex', alignItems: 'center', gap: '5px' } }, [
            h('span', { text: fmtMoney(tel.costUsd, currency) }),
            tel.cacheSavedUsd > 0 && h('span', {
              className: 'cb-saved-pill',
              title: savedHint,
              text: uiText(lang, '省 ' + fmtMoney(tel.cacheSavedUsd, currency), 'Saved ' + fmtMoney(tel.cacheSavedUsd, currency))
            })
          ])
        ])
      : null;

    var root = h('div', {}, [
      h('div', { className: 'cb-pop-head' }, [
        h('span', { className: 'cb-pop-title', text: uiText(lang, '会话统计', 'Session telemetry') }),
        h('div', { style: { display: 'inline-flex', alignItems: 'center', gap: '6px' } }, [
          data && data.shortModel && h('span', { className: 'cb-badge', text: data.shortModel }),
          copyBtn
        ])
      ]),
      row(uiText(lang, '轮次 / 请求', 'Turns / requests'), (tel.turnCount || 0) + ' / ' + (tel.requestCount || 0)),
      row(uiText(lang, '累计 Token', 'Total tokens'), fmtTokens(tel.totalTokens, unit)),
      costRow,
      row(uiText(lang, '平均速度', 'Avg speed'), tel.tps != null ? tel.tps + ' tok/s' : '-'),
      row(uiText(lang, '峰值速度', 'Peak speed'), tel.peakTps != null ? tel.peakTps + ' tok/s' : '-'),
      row(uiText(lang, '最近速度', 'Latest speed'), tel.latestTps != null ? tel.latestTps + ' tok/s' : '-')
    ]);

    if (series.length >= 2) {
      var cwW = 252, cwH = 52, padX = 5, padTop = 7, padBot = 5;
      var vals = series.map(function (x) { return x.tps; });
      var avgVal = tel.tps || vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
      var maxVal = Math.max.apply(null, vals.concat([avgVal, 1])) * 1.08;
      var minVal = Math.max(0, Math.min.apply(null, vals.concat([avgVal])) * 0.72);
      var span = Math.max(maxVal - minVal, 1);
      var toY = function (v) { return cwH - padBot - ((v - minVal) / span) * (cwH - padTop - padBot); };
      var coords = series.map(function (pt, i) {
        return {
          x: padX + (i / Math.max(series.length - 1, 1)) * (cwW - padX * 2),
          y: toY(pt.tps),
          pt: pt
        };
      });
      var lineD = 'M' + coords[0].x.toFixed(1) + ',' + coords[0].y.toFixed(1);
      for (var i = 0; i < coords.length - 1; i++) {
        var p0 = coords[i], p1 = coords[i + 1], cx = (p0.x + p1.x) / 2;
        lineD += ' C' + cx.toFixed(1) + ',' + p0.y.toFixed(1) + ' ' + cx.toFixed(1) + ',' + p1.y.toFixed(1) + ' ' + p1.x.toFixed(1) + ',' + p1.y.toFixed(1);
      }
      var areaD = lineD + ' L' + coords[coords.length - 1].x.toFixed(1) + ',' + (cwH - 2) + ' L' + coords[0].x.toFixed(1) + ',' + (cwH - 2) + ' Z';
      var avgY = toY(avgVal);
      var lastC = coords[coords.length - 1];

      var headLeft = h('span', { className: 'cb-stat-k', text: uiText(lang, '近期吞吐趋势', 'Recent throughput') });
      var headRight = h('span', {
        className: 'cb-spark-meta',
        text: uiText(lang, '近 ' + series.length + ' 次 均值 ' + Number(avgVal).toFixed(1) + ' tok/s', 'Last ' + series.length + ' avg ' + Number(avgVal).toFixed(1) + ' tok/s')
      });

      var sparkSvg = svgEl('svg', { viewBox: '0 0 ' + cwW + ' ' + cwH, style: 'width:100%;height:' + cwH + 'px;display:block;overflow:visible;cursor:crosshair' });
      var defs = svgEl('defs');
      var grad = svgEl('linearGradient', { id: 'cb-spark-grad', x1: '0', y1: '0', x2: '0', y2: '1' });
      grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': 'var(--cb-primary)', 'stop-opacity': '0.26' }));
      grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': 'var(--cb-primary)', 'stop-opacity': '0' }));
      defs.appendChild(grad);
      sparkSvg.appendChild(defs);
      sparkSvg.appendChild(svgEl('line', { x1: padX, y1: avgY.toFixed(1), x2: cwW - padX, y2: avgY.toFixed(1), stroke: 'var(--cb-muted)', 'stroke-width': 1, 'stroke-dasharray': '3 3', opacity: 0.55 }));
      sparkSvg.appendChild(svgEl('path', { d: areaD, fill: 'url(#cb-spark-grad)' }));
      sparkSvg.appendChild(svgEl('path', { d: lineD, fill: 'none', stroke: 'var(--cb-primary)', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
      var idleGlow = svgEl('circle', { cx: lastC.x.toFixed(1), cy: lastC.y.toFixed(1), r: 4.5, fill: 'var(--cb-primary)', opacity: 0.22 });
      var idleDot = svgEl('circle', { cx: lastC.x.toFixed(1), cy: lastC.y.toFixed(1), r: 2.5, fill: 'var(--cb-primary)' });
      var cross = svgEl('line', { x1: 0, y1: 2, x2: 0, y2: cwH - 2, stroke: 'var(--cb-fg)', 'stroke-width': 1, 'stroke-dasharray': '2 2', opacity: 0.35, style: 'display:none' });
      var hoverDot = svgEl('circle', { cx: 0, cy: 0, r: 3.5, fill: 'var(--cb-card)', stroke: 'var(--cb-primary)', 'stroke-width': 2, style: 'display:none' });
      sparkSvg.appendChild(idleGlow);
      sparkSvg.appendChild(idleDot);
      sparkSvg.appendChild(cross);
      sparkSvg.appendChild(hoverDot);

      var detailLeft = h('span', { className: 'cb-spark-detail-left' });
      var detailRight = h('span', { className: 'cb-spark-detail-right' });
      var lastPt = series[series.length - 1];

      function setSparkDetail(pt) {
        if (!pt) {
          detailLeft.textContent = '';
          detailRight.textContent = '';
          return;
        }
        var outStr = uiText(lang, '输出 ', 'Out ') + fmtTokens(pt.outputTokens || 0, unit);
        var durStr = pt.durationMs ? ' · ' + fmtDuration(pt.durationMs) : '';
        detailLeft.textContent = outStr + durStr;
        var rawIn = Number(pt.rawInputTokens) || 0;
        var cIn = Number(pt.cachedInputTokens) || 0;
        if (rawIn > 0) {
          detailRight.textContent = uiText(lang, '缓存 ', 'Cache ') + Math.round((cIn / rawIn) * 100) + '%';
        } else {
          detailRight.textContent = pt.model || '';
        }
      }
      setSparkDetail(lastPt);

      sparkSvg.addEventListener('mousemove', function (ev) {
        var rect = sparkSvg.getBoundingClientRect();
        var relX = rect.width > 0 ? ((ev.clientX - rect.left) / rect.width) * cwW : 0;
        var best = coords[0], bestD = Infinity;
        for (var j = 0; j < coords.length; j++) {
          var d = Math.abs(coords[j].x - relX);
          if (d < bestD) { bestD = d; best = coords[j]; }
        }
        idleGlow.style.display = 'none';
        idleDot.style.display = 'none';
        cross.style.display = '';
        hoverDot.style.display = '';
        cross.setAttribute('x1', best.x.toFixed(1));
        cross.setAttribute('x2', best.x.toFixed(1));
        hoverDot.setAttribute('cx', best.x.toFixed(1));
        hoverDot.setAttribute('cy', best.y.toFixed(1));
        headLeft.className = 'cb-spark-val';
        headLeft.textContent = '#' + best.pt.idx + ' ' + best.pt.tps + ' tok/s';
        var tStr = best.pt.timestampMs ? new Date(best.pt.timestampMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }) : '';
        headRight.textContent = [best.pt.model, tStr].filter(Boolean).join(' · ') || uiText(lang, '单次请求', 'Request');
        setSparkDetail(best.pt);
      });

      sparkSvg.addEventListener('mouseleave', function () {
        idleGlow.style.display = '';
        idleDot.style.display = '';
        cross.style.display = 'none';
        hoverDot.style.display = 'none';
        headLeft.className = 'cb-stat-k';
        headLeft.textContent = uiText(lang, '近期吞吐趋势', 'Recent throughput');
        headRight.textContent = uiText(lang, '近 ' + series.length + ' 次 均值 ' + Number(avgVal).toFixed(1) + ' tok/s', 'Last ' + series.length + ' avg ' + Number(avgVal).toFixed(1) + ' tok/s');
        setSparkDetail(lastPt);
      });

      root.appendChild(h('div', { className: 'cb-spark-card' }, [
        h('div', { className: 'cb-spark-head' }, [headLeft, headRight]),
        sparkSvg,
        h('div', { className: 'cb-spark-detail' }, [detailLeft, detailRight])
      ]));
    }

    root.appendChild(h('div', { className: 'cb-stat-row', title: savedHint || null }, [
      h('span', { className: 'cb-stat-k', text: uiText(lang, '缓存命中率', 'Cache hit') }),
      h('span', { className: 'cb-stat-v', text: tel.cacheHitPercent != null ? tel.cacheHitPercent + '%' : '-' })
    ]));

    var durTip = '';
    if (tel.durationStats) {
      var ds = tel.durationStats;
      durTip = uiText(
        lang,
        '最近 ' + fmtDuration(ds.latest) + ' | P50 ' + fmtDuration(ds.p50) + ' | P90 ' + fmtDuration(ds.p90) + ' | 均值 ' + fmtDuration(ds.avg),
        'Latest ' + fmtDuration(ds.latest) + ' | P50 ' + fmtDuration(ds.p50) + ' | P90 ' + fmtDuration(ds.p90) + ' | Avg ' + fmtDuration(ds.avg)
      );
    }
    var durRow = h('div', { className: 'cb-stat-row cb-stat-row-indent', title: durTip || null }, [
      h('span', { className: 'cb-stat-k', text: uiText(lang, '估算模型耗时', 'Model duration') }),
      h('span', { className: 'cb-stat-v', text: fmtDuration(tel.modelTimeMs) })
    ]);

    var modelMini = null;
    if (Array.isArray(tel.models) && tel.models.length > 1) {
      modelMini = h('div', { className: 'cb-model-mini-list' }, tel.models.slice(0, 4).map(function (m) {
        var share = tel.totalTokens > 0 ? Math.round((m.totalTokens / tel.totalTokens) * 100) : 0;
        return h('span', {
          className: 'cb-model-mini-chip',
          text: (m.shortModel || m.model) + ' · ' + share + '% · ' + fmtMoney(m.costUsd || 0, currency)
        });
      }));
    }

    var moreWrap = h('div', { style: { display: 'none' } }, [
      row(uiText(lang, '新增输入', 'Fresh input'), fmtTokens(tel.inputTokens, unit), true),
      row(uiText(lang, '缓存读取', 'Cache read'), fmtTokens(tel.cacheReadTokens, unit), true),
      row(uiText(lang, '输出 Token', 'Output'), fmtTokens(tel.outputTokens, unit), true),
      row(uiText(lang, '思考 Token', 'Reasoning'), tel.outputTokens > 0 && tel.thinkingTokens > 0
        ? fmtTokens(tel.thinkingTokens, unit) + ' (' + Math.min(100, Math.round((tel.thinkingTokens / tel.outputTokens) * 100)) + '%)'
        : fmtTokens(tel.thinkingTokens, unit), true),
      row(uiText(lang, '工具调用', 'Tool calls'), String(tel.toolCount || 0), true),
      durRow,
      modelMini
    ]);

    var arrow = h('span', { text: '▸' });
    var toggleBtn = h('button', {
      type: 'button',
      className: 'cb-disclosure-btn',
      onClick: function () {
        var open = moreWrap.style.display !== 'none';
        moreWrap.style.display = open ? 'none' : '';
        arrow.textContent = open ? '▸' : '▾';
        try {
          root.dispatchEvent(new CustomEvent('cb-popover-resize', { bubbles: true }));
        } catch {}
      }
    }, [
      h('span', { text: uiText(lang, '更多统计', 'More statistics') }),
      arrow
    ]);

    root.appendChild(toggleBtn);
    root.appendChild(moreWrap);
    return root;
  }

  function openResetConfirmModal(opts) {
    var o = opts || {};
    var lang = o.lang || 'en';
    var existing = document.querySelector('[data-cb-root="reset-confirm-modal"]');
    if (existing && existing.parentElement) existing.parentElement.removeChild(existing);

    var state = {
      busy: false,
      done: false,
      feedback: null
    };

    var backdrop = h('div', { className: 'cb-modal-backdrop', 'data-cb-root': 'reset-confirm-modal' });
    var modal = h('div', { className: 'cb-modal cb-confirm-modal' });
    backdrop.appendChild(modal);

    function close() {
      if (state.busy) return;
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

    function render() {
      modal.innerHTML = '';
      modal.appendChild(h('div', { className: 'cb-modal-header' }, [
        h('div', { style: { display: 'flex', alignItems: 'center', gap: '8px' } }, [
          h('span', { className: 'cb-fab-dot' }),
          h('strong', { text: uiText(lang, '确认使用重置卡', 'Confirm reset card') })
        ]),
        h('button', { type: 'button', className: 'cb-close-btn', disabled: state.busy, onClick: close, text: '✕' })
      ]));

      var bodyItems = [
        h('div', {
          text: uiText(
            lang,
            '确定要消耗 1 张重置卡来重置当前 5 小时与每周额度吗？此操作不可撤销。',
            'Consume 1 reset card to reset your current 5-hour and weekly rate limits? This action cannot be undone.'
          )
        }),
        h('div', { className: 'cb-confirm-summary' }, [
          h('div', { style: { fontWeight: 600, color: 'var(--cb-fg)' }, text: o.cardTitle || uiText(lang, '额度重置卡', 'Usage reset card') }),
          o.expiryText && h('div', { className: 'cb-reset-meta', text: o.expiryText }),
          h('div', { className: 'cb-reset-meta', text: uiText(lang, '当前剩余可用：' + (o.availableCount || 1) + ' 张', 'Available: ' + (o.availableCount || 1)) })
        ])
      ];

      if (state.feedback) {
        var fb = state.feedback;
        var cls = fb.tone === 'ok'
          ? 'cb-reset-msg cb-reset-msg-ok'
          : fb.tone === 'warn'
            ? 'cb-reset-msg cb-reset-msg-warn'
            : 'cb-reset-msg cb-reset-msg-err';
        bodyItems.push(h('div', { className: cls, 'data-testid': 'cb-confirm-feedback', text: fb.text }));
        if (fb.needsSettings && typeof o.onOpenCodexUsageSettings === 'function') {
          bodyItems.push(h('div', { style: { display: 'flex', justifyContent: 'flex-start' } }, [
            h('button', {
              type: 'button',
              className: 'cb-btn',
              'data-testid': 'cb-open-codex-usage-btn',
              text: uiText(lang, '前往 Codex 用量设置', 'Open Codex usage settings'),
              onClick: function () {
                close();
                o.onOpenCodexUsageSettings();
              }
            })
          ]));
        }
      }

      modal.appendChild(h('div', { className: 'cb-confirm-body' }, bodyItems));

      var footerBtns = state.done
        ? [
            h('button', {
              type: 'button',
              className: 'cb-btn cb-btn-primary',
              'data-testid': 'cb-confirm-done-btn',
              onClick: close,
              text: uiText(lang, '完成', 'Done')
            })
          ]
        : [
            h('button', {
              type: 'button',
              className: 'cb-btn',
              'data-testid': 'cb-confirm-cancel-btn',
              disabled: state.busy,
              onClick: close,
              text: uiText(lang, '取消', 'Cancel')
            }),
            h('button', {
              type: 'button',
              className: 'cb-btn cb-btn-primary',
              'data-testid': 'cb-confirm-submit-btn',
              disabled: state.busy || typeof o.onConsume !== 'function',
              text: state.busy ? uiText(lang, '重置中…', 'Resetting…') : uiText(lang, '确认使用', 'Confirm'),
              onClick: function () {
                if (state.busy || typeof o.onConsume !== 'function') return;
                state.busy = true;
                state.feedback = null;
                render();
                Promise.resolve(o.onConsume(o.creditId)).then(function (res) {
                  state.busy = false;
                  var out = res || {};
                  if (out.ok) {
                    state.done = true;
                    state.feedback = {
                      tone: 'ok',
                      text: uiText(lang, '已成功使用重置卡，额度已重置', 'Usage limits reset')
                    };
                  } else if (out.needsSettings) {
                    state.feedback = {
                      tone: 'warn',
                      needsSettings: true,
                      text: uiText(lang, 'Codex 客户端未开启「允许助手使用重置」，请在原生用量设置中直接使用或开启该选项。', 'Enable assistant usage resets in Codex settings or redeem directly there.')
                    };
                  } else if (out.code === 'nothing_to_reset') {
                    state.feedback = {
                      tone: 'warn',
                      text: uiText(lang, '当前额度尚未耗尽，暂无需重置', 'Your usage does not need a reset right now')
                    };
                  } else if (out.code === 'already_redeemed') {
                    state.feedback = {
                      tone: 'warn',
                      text: uiText(lang, '该重置卡已被使用', 'This reset was already used')
                    };
                  } else if (out.code === 'no_credit') {
                    state.feedback = {
                      tone: 'warn',
                      text: uiText(lang, '暂无可用重置卡', 'No resets are available')
                    };
                  } else {
                    state.feedback = {
                      tone: 'err',
                      text: out.message || uiText(lang, '重置失败，请稍后重试', 'Could not reset usage. Please try again.')
                    };
                  }
                  render();
                }).catch(function (err) {
                  state.busy = false;
                  state.feedback = {
                    tone: 'err',
                    text: (err && err.message) || uiText(lang, '重置失败，请稍后重试', 'Could not reset usage. Please try again.')
                  };
                  render();
                });
              }
            })
          ];

      modal.appendChild(h('div', { className: 'cb-confirm-footer' }, footerBtns));
    }

    render();
    document.body.appendChild(backdrop);
    return backdrop;
  }

  function computeWeeklyPace(bucket, nowMs) {
    var now = Number.isFinite(nowMs) ? nowMs : Date.now();
    if (!bucket || !Number.isFinite(bucket.resetsAtMs) || bucket.resetsAtMs <= now || !Number.isFinite(bucket.remainingPercent)) {
      return null;
    }
    var windowMs = Number(bucket.windowMinutes) >= 1440 ? Number(bucket.windowMinutes) * 60000 : 7 * 86400000;
    var totalDays = Math.max(1, Math.round(windowMs / 86400000));
    var remainingMs = Math.max(0, bucket.resetsAtMs - now);
    var elapsedMs = Math.max(0, windowMs - remainingMs);
    var remainingPct = Math.max(0, Math.min(100, Number(bucket.remainingPercent)));
    var expectedRemainingPct = Math.max(0, Math.min(100, (remainingMs / windowMs) * 100));
    var deltaPct = remainingPct - expectedRemainingPct;
    var status = deltaPct >= 3 ? 'surplus' : deltaPct <= -3 ? 'fast' : 'steady';
    var dayIndex = Math.min(totalDays, Math.max(1, Math.floor(elapsedMs / 86400000) + 1));
    var remainingDays = remainingMs / 86400000;
    var dailyBudgetPct = remainingDays > 0.05 ? remainingPct / remainingDays : remainingPct;
    var usedPct = Math.max(0, 100 - remainingPct);
    var estDaysLeft = null;
    if (remainingPct <= 0.05) {
      estDaysLeft = 0;
    } else if (elapsedMs >= 6 * 3600000 && usedPct >= 0.5) {
      estDaysLeft = remainingPct / (usedPct / (elapsedMs / 86400000));
    }
    return {
      totalDays: totalDays,
      dayIndex: dayIndex,
      remainingPct: remainingPct,
      expectedRemainingPct: expectedRemainingPct,
      deltaPct: deltaPct,
      status: status,
      dailyBudgetPct: dailyBudgetPct,
      estDaysLeft: estDaysLeft
    };
  }

  function buildQuotaBarWithPace(b, lang, isWeekly) {
    var rem = b.remainingPercent;
    var color = quotaSemanticColor(rem, false);
    var pace = isWeekly ? computeWeeklyPace(b, Date.now()) : null;
    var fill = h('div', { className: 'cb-quota-bar-fill', style: { width: rem + '%', background: color } });
    var trackChildren = [rem > 0 ? fill : null];
    if (pace) {
      var refTip = uiText(
        lang,
        '7 天匀速参考剩余: ' + Math.round(pace.expectedRemainingPct) + '%',
        'Even 7d reference remaining: ' + Math.round(pace.expectedRemainingPct) + '%'
      );
      trackChildren.push(h('div', {
        className: 'cb-pace-marker',
        style: { left: Math.max(2, Math.min(98, pace.expectedRemainingPct)).toFixed(1) + '%' },
        title: refTip
      }));
    }
    var track = h('div', { className: 'cb-quota-bar-track' }, trackChildren);
    var paceStrip = null;
    if (pace) {
      var absDelta = Math.round(Math.abs(pace.deltaPct));
      var statusLabel = pace.status === 'surplus'
        ? uiText(lang, '结余 +' + absDelta + '%', 'Surplus +' + absDelta + '%')
        : pace.status === 'fast'
          ? uiText(lang, '超前 -' + absDelta + '%', 'Fast -' + absDelta + '%')
          : uiText(lang, '节奏平稳', 'On pace');
      var parts = [
        uiText(lang, '第 ' + pace.dayIndex + '/' + pace.totalDays + ' 天', 'Day ' + pace.dayIndex + '/' + pace.totalDays),
        uiText(lang, '日均可用 ' + pace.dailyBudgetPct.toFixed(1) + '%', pace.dailyBudgetPct.toFixed(1) + '%/day')
      ];
      if (pace.estDaysLeft != null) {
        parts.push(uiText(lang, '预计可撑 ' + pace.estDaysLeft.toFixed(1) + ' 天', '~' + pace.estDaysLeft.toFixed(1) + 'd runway'));
      }
      paceStrip = h('div', { className: 'cb-pace-strip' }, [
        h('span', { className: 'cb-pace-pill', 'data-status': pace.status, text: statusLabel }),
        h('span', { className: 'cb-pace-meta', text: parts.join(' · ') })
      ]);
    }
    return { track: track, paceStrip: paceStrip };
  }

  function renderQuotaPopover(rateLimits, settings, onOpenDashboard, resetOpts) {
    var lang = settings.language || 'en';
    var rl = rateLimits || {};
    var opts = resetOpts || {};
    var root = h('div', {}, [
      h('div', { className: 'cb-pop-head' }, [
        h('span', { className: 'cb-pop-title', text: uiText(lang, 'Codex 账号额度', 'Codex rate limits') }),
        rl.planType && h('span', { className: 'cb-badge cb-badge-primary', text: String(rl.planType).toUpperCase() })
      ])
    ]);

    function addBucket(label, b, isWeekly) {
      if (!b) return;
      var rem = b.remainingPercent;
      var resetText = fmtResetCountdown(b.resetsAtMs, lang);
      var built = buildQuotaBarWithPace(b, lang, isWeekly);
      root.appendChild(h('div', { className: 'cb-quota-group' }, [
        h('div', { className: 'cb-stat-row', style: { padding: '0' } }, [
          h('span', { className: 'cb-stat-k', text: label }),
          h('span', { className: 'cb-stat-v', text: uiText(lang, '剩余 ' + Math.round(rem) + '%', Math.round(rem) + '% left') })
        ]),
        built.track,
        built.paceStrip,
        resetText && h('div', { style: { fontSize: '11px', color: 'var(--cb-muted)', textAlign: 'right' }, text: uiText(lang, resetText + '重置', 'Resets in ' + resetText) })
      ]));
    }

    if (rl.primary || rl.secondary) {
      addBucket(uiText(lang, '5 小时限额 · 外环', '5-hour limit · outer ring'), rl.primary, false);
      addBucket(uiText(lang, '每周限额 · 内环', 'Weekly limit · inner ring'), rl.secondary, true);
    } else {
      root.appendChild(h('div', { style: { padding: '10px 6px', color: 'var(--cb-muted)' }, text: uiText(lang, '当前会话暂无额度采样，发送一次消息后自动采集。', 'No rate-limit sample yet in recent sessions.') }));
    }

    function fmtExpiry(ms) {
      if (!ms || !Number.isFinite(ms)) return '';
      var d = new Date(ms);
      if (!Number.isFinite(d.getTime())) return '';
      var y = d.getFullYear();
      var mo = String(d.getMonth() + 1).padStart(2, '0');
      var da = String(d.getDate()).padStart(2, '0');
      var hh = String(d.getHours()).padStart(2, '0');
      var mm = String(d.getMinutes()).padStart(2, '0');
      return y + '-' + mo + '-' + da + ' ' + hh + ':' + mm;
    }

    function localizeCardTitle(title) {
      if (!title) return uiText(lang, '额度重置卡', 'Usage reset card');
      if (lang === 'zh-CN' && /Full reset\s*\(Weekly\s*\+\s*5\s*hr\)/i.test(title)) {
        return '全额重置（5 小时 + 每周）';
      }
      return title;
    }

    function notifyResize() {
      try {
        root.dispatchEvent(new CustomEvent('cb-popover-resize', { bubbles: true }));
      } catch {}
    }

    var rc = opts.resetCredits || null;
    var credits = (rc && Array.isArray(rc.credits)) ? rc.credits : [];
    var availableCredits = credits.filter(function (c) { return !c.status || c.status === 'available'; });
    var availableCount = rc && rc.availableCount != null ? Number(rc.availableCount) : availableCredits.length;
    var firstCredit = availableCredits[0] || credits[0] || null;
    var isLoading = Boolean(rc && rc.loading);

    var resetState = {
      confirming: false,
      busy: false,
      feedback: null
    };

    var badgeClass = 'cb-badge';
    var badgeText = uiText(lang, '未同步', 'Unavailable');
    if (isLoading && (!rc || rc.availableCount == null)) {
      badgeText = uiText(lang, '查询中…', 'Checking…');
    } else if (rc && availableCount > 0) {
      badgeClass = 'cb-badge cb-badge-ok';
      badgeText = uiText(lang, '可用 ' + availableCount + ' 张', availableCount + ' available');
    } else if (rc && rc.error && !rc.fetchedAtMs) {
      badgeText = uiText(lang, '未同步', 'Unavailable');
    } else if (rc && rc.availableCount != null) {
      badgeText = uiText(lang, '暂无可用', '0 available');
    }

    var refreshBtn = h('button', {
      type: 'button',
      className: 'cb-reset-refresh',
      'data-testid': 'cb-reset-refresh',
      disabled: isLoading || resetState.busy || typeof opts.onRefresh !== 'function',
      title: uiText(lang, '刷新重置卡状态', 'Refresh reset cards'),
      text: '↻',
      onClick: function (ev) {
        ev.stopPropagation();
        if (typeof opts.onRefresh === 'function') Promise.resolve(opts.onRefresh()).catch(function () {});
      }
    });

    var card = h('div', { className: 'cb-reset-card', 'data-testid': 'cb-reset-card' }, [
      h('div', { className: 'cb-reset-head' }, [
        h('div', { className: 'cb-reset-title' }, [
          h('span', { text: uiText(lang, '重置卡', 'Reset cards') }),
          refreshBtn
        ]),
        h('span', { className: badgeClass, 'data-testid': 'cb-reset-status', text: badgeText })
      ])
    ]);

    if (rc && availableCount > 0 && firstCredit) {
      var expStr = fmtExpiry(firstCredit.expiresAtMs);
      var metaParts = [localizeCardTitle(firstCredit.title)];
      if (expStr) metaParts.push(uiText(lang, '有效期至 ' + expStr, 'Expires ' + expStr));
      card.appendChild(h('div', { className: 'cb-reset-meta', text: metaParts.join(' · ') }));
    } else if (rc && availableCount > 0) {
      card.appendChild(h('div', { className: 'cb-reset-meta', text: uiText(lang, '已同步可用张数', 'Available count synced') }));
    } else if (isLoading) {
      card.appendChild(h('div', { className: 'cb-reset-meta', text: uiText(lang, '正在同步账号重置卡状态…', 'Syncing reset card status…') }));
    } else if (rc && rc.error) {
      card.appendChild(h('div', { className: 'cb-reset-meta', text: uiText(lang, '暂未能同步重置卡状态，点击 ↻ 重试或前往 Codex 设置查看', 'Unable to sync reset cards. Click ↻ or check Codex settings.') }));
    } else if (rc && rc.availableCount != null) {
      card.appendChild(h('div', { className: 'cb-reset-meta', text: uiText(lang, '当前账号暂无可用的额度重置卡', 'No rate-limit reset cards available') }));
    } else {
      card.appendChild(h('div', { className: 'cb-reset-meta', text: uiText(lang, '等待 Codex 客户端同步账号重置卡信息…', 'Waiting for Codex account reset card sync…') }));
    }

    var actionHost = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } });

    function renderActions() {
      actionHost.innerHTML = '';
      if (resetState.feedback) {
        var fb = resetState.feedback;
        var cls = fb.tone === 'ok'
          ? 'cb-reset-msg cb-reset-msg-ok'
          : fb.tone === 'warn'
            ? 'cb-reset-msg cb-reset-msg-warn'
            : 'cb-reset-msg cb-reset-msg-err';
        actionHost.appendChild(h('div', { className: cls, text: fb.text }));
        if (fb.needsSettings && typeof opts.onOpenCodexUsageSettings === 'function') {
          actionHost.appendChild(h('div', { className: 'cb-reset-actions' }, [
            h('button', {
              type: 'button',
              className: 'cb-reset-btn',
              'data-testid': 'cb-open-codex-usage-btn',
              text: uiText(lang, '前往 Codex 用量设置', 'Open Codex usage settings'),
              onClick: function (ev) {
                ev.stopPropagation();
                opts.onOpenCodexUsageSettings();
              }
            })
          ]));
        }
      }

      if (availableCount > 0 && typeof opts.onConsume !== 'function' && typeof opts.onOpenCodexUsageSettings === 'function') {
        actionHost.appendChild(h('button', {
          type: 'button',
          className: 'cb-reset-btn cb-reset-btn-primary',
          text: uiText(lang, '前往 Codex 用量设置', 'Open Codex usage settings'),
          onClick: function (ev) {
            ev.stopPropagation();
            opts.onOpenCodexUsageSettings();
          }
        }));
      } else if (availableCount > 0) {
        actionHost.appendChild(h('div', { className: 'cb-reset-actions' }, [
          h('span', { style: { fontSize: '11px', color: 'var(--cb-muted)' }, text: uiText(lang, '点击后弹窗确认', 'Opens confirmation dialog') }),
          h('button', {
            type: 'button',
            className: 'cb-reset-btn cb-reset-btn-primary',
            'data-testid': 'cb-use-reset-btn',
            disabled: resetState.busy || typeof opts.onConsume !== 'function',
            text: uiText(lang, '使用重置卡', 'Use reset card'),
            onClick: function (ev) {
              ev.stopPropagation();
              if (typeof opts.onClosePopover === 'function') opts.onClosePopover();
              var exp = firstCredit ? fmtExpiry(firstCredit.expiresAtMs) : '';
              openResetConfirmModal({
                lang: lang,
                creditId: firstCredit && firstCredit.id,
                cardTitle: localizeCardTitle(firstCredit && firstCredit.title),
                expiryText: exp ? uiText(lang, '有效期至 ' + exp, 'Expires ' + exp) : '',
                availableCount: availableCount,
                onConsume: opts.onConsume,
                onOpenCodexUsageSettings: opts.onOpenCodexUsageSettings
              });
            }
          })
        ]));
      }
    }

    renderActions();
    card.appendChild(actionHost);
    root.appendChild(h('div', { className: 'cb-sep' }));
    root.appendChild(card);

    if (typeof onOpenDashboard === 'function') {
      root.appendChild(h('div', { className: 'cb-sep' }));
      root.appendChild(h('button', {
        type: 'button',
        className: 'cb-disclosure-btn',
        onClick: onOpenDashboard
      }, [
        h('span', { text: uiText(lang, '打开用量概览与外观设置', 'Open Usage Overview & Settings') }),
        h('span', { text: '›' })
      ]));
    }
    return root;
  }

  function createPopoverManager() {
    var currentPop = null;
    var currentKey = '';
    var currentTrigger = null;
    var closeTimer = 0;
    var ro = null;

    function disconnectObserver() {
      if (ro) {
        try { ro.disconnect(); } catch {}
        ro = null;
      }
    }

    function close() {
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = 0; }
      disconnectObserver();
      if (currentTrigger) currentTrigger.removeAttribute('data-open');
      if (currentPop && currentPop.parentElement) currentPop.parentElement.removeChild(currentPop);
      currentPop = null;
      currentKey = '';
      currentTrigger = null;
    }

    function scheduleClose() {
      if (closeTimer) clearTimeout(closeTimer);
      closeTimer = setTimeout(close, 180);
    }

    function cancelClose() {
      if (closeTimer) { clearTimeout(closeTimer); closeTimer = 0; }
    }

    function positionPop(pop, anchor) {
      if (!pop || !anchor || !anchor.isConnected) return;
      var rect = anchor.getBoundingClientRect();
      var vw = window.innerWidth, vh = window.innerHeight;
      var pw = pop.offsetWidth || 292;
      var left = Math.max(10, Math.min(vw - pw - 10, rect.right - pw));
      var availAbove = rect.top - 18;
      var availBelow = vh - rect.bottom - 18;
      pop.style.left = left + 'px';
      if (availAbove >= 220 || availAbove >= availBelow) {
        var maxHAbove = Math.max(180, Math.min(480, availAbove));
        pop.style.maxHeight = maxHAbove + 'px';
        pop.style.top = 'auto';
        pop.style.bottom = Math.max(10, vh - rect.top + 8) + 'px';
      } else {
        var maxHBelow = Math.max(180, Math.min(480, availBelow));
        pop.style.maxHeight = maxHBelow + 'px';
        pop.style.bottom = 'auto';
        pop.style.top = Math.max(10, rect.bottom + 8) + 'px';
      }
    }

    function reposition() {
      if (currentPop && currentTrigger) {
        positionPop(currentPop, currentTrigger);
      }
    }

    function open(key, anchor, contentEl) {
      cancelClose();
      if (currentPop && currentKey === key && currentTrigger === anchor) {
        if (contentEl) {
          currentPop.innerHTML = '';
          currentPop.appendChild(contentEl);
        }
        positionPop(currentPop, anchor);
        return;
      }
      if (currentPop) close();
      currentKey = key;
      currentTrigger = anchor;
      anchor.setAttribute('data-open', 'true');
      var pop = h('div', { className: 'cb-popover', 'data-cb-root': 'popover' }, [contentEl]);
      pop.addEventListener('mouseenter', cancelClose);
      pop.addEventListener('mouseleave', scheduleClose);
      pop.addEventListener('cb-popover-resize', function () {
        positionPop(pop, anchor);
      });
      document.body.appendChild(pop);
      if (typeof ResizeObserver === 'function') {
        ro = new ResizeObserver(function () {
          if (currentPop === pop) positionPop(pop, anchor);
        });
        ro.observe(pop);
      }
      positionPop(pop, anchor);
      currentPop = pop;
    }

    function onDocClick(ev) {
      if (!currentPop) return;
      if (currentPop.contains(ev.target)) return;
      if (currentTrigger && currentTrigger.contains(ev.target)) return;
      close();
    }

    function onKeyDown(ev) {
      if (ev.key === 'Escape') close();
    }

    function onResize() {
      reposition();
    }

    document.addEventListener('mousedown', onDocClick, true);
    document.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onResize);

    return {
      open: open,
      close: close,
      reposition: reposition,
      scheduleClose: scheduleClose,
      cancelClose: cancelClose,
      isOpenKey: function (k) { return currentPop && currentKey === k; },
      dispose: function () {
        close();
        document.removeEventListener('mousedown', onDocClick, true);
        document.removeEventListener('keydown', onKeyDown, true);
        window.removeEventListener('resize', onResize);
      }
    };
  }

  CB.uiText = uiText;
  CB.fmtTokens = fmtTokens;
  CB.fmtMoney = fmtMoney;
  CB.fmtDuration = fmtDuration;
  CB.fmtResetCountdown = fmtResetCountdown;
  CB.quotaSemanticColor = quotaSemanticColor;
  CB.h = h;
  CB.createContextRingSvg = createContextRingSvg;
  CB.createSpeedometerSvg = createSpeedometerSvg;
  CB.createSingleQuotaRingSvg = createSingleQuotaRingSvg;
  CB.createDualQuotaRingSvg = createDualQuotaRingSvg;
  CB.renderContextPopover = renderContextPopover;
  CB.renderSpeedStatsPopover = renderSpeedStatsPopover;
  CB.computeWeeklyPace = computeWeeklyPace;
  CB.buildQuotaBarWithPace = buildQuotaBarWithPace;
  CB.renderQuotaPopover = renderQuotaPopover;
  CB.openResetConfirmModal = openResetConfirmModal;
  CB.createPopoverManager = createPopoverManager;
})();
