(function () {
  var colors = ['#4386cd', '#52a270', '#9068bd', '#c98c42', '#d47291', '#3b9aa5'];

  function svgNode(tag, attrs) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    return node;
  }

  function usageChart(values) {
    var max = Math.max(1, ...values);
    var points = values.map(function (value, index) {
      return (index * 280 / (values.length - 1)).toFixed(1) + ',' + (36 - value * 32 / max).toFixed(1);
    }).join(' ');
    var svg = svgNode('svg', { viewBox: '0 0 280 40', preserveAspectRatio: 'none', class: 'cb-usage-spark', 'aria-hidden': 'true' });
    svg.appendChild(svgNode('polygon', { points: '0,40 ' + points + ' 280,40', fill: 'currentColor', opacity: '.10' }));
    svg.appendChild(svgNode('polyline', { points: points, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'vector-effect': 'non-scaling-stroke' }));
    return svg;
  }

  function renderUsageOverview(body, ctx) {
    var h = CB.h;
    var q = ctx.query;
    var view = q.view;
    var data = ctx.data;
    var lang = ctx.settings.language || 'en';
    var unit = ctx.settings.numberUnit || 'intl';
    var currency = ctx.settings.currency || 'USD';
    function t(zh, en) { return CB.uiText(lang, zh, en); }
    function tokens(value) { return CB.fmtTokens(value, unit); }
    function money(value) { return CB.fmtMoney(value, currency); }
    function count(value) { return Number(value).toLocaleString(lang); }
    function duration(value) { return value == null ? '–' : CB.fmtDuration(value); }
    function percent(value) { return value == null ? '–' : value.toFixed(1) + '%'; }
    function date(value) { return new Date(value).toLocaleDateString(lang); }
    function go(patch) { ctx.queryChange(Object.assign({ page: 1 }, patch)); }
    function labelProject(id) { return id ? id.split(/[/\\]/).filter(Boolean).pop() || id : t('未归属工作区', 'Unassigned'); }
    function button(label, action, attrs) {
      return h('button', Object.assign({ type: 'button', className: 'cb-usage-pill', text: label, onClick: action }, attrs));
    }
    function select(label, value, options, onChange) {
      return h('select', {
        className: 'cb-select cb-usage-select', 'aria-label': label, onChange: function (ev) { onChange(ev.target.value); }
      }, options.map(function (item) {
        return h('option', { value: item[0], text: item[1], selected: item[0] === value });
      }));
    }
    function card(title, content, actions, extraClass) {
      return h('section', { className: 'cb-card cb-usage-card ' + (extraClass || '') }, [
        h('div', { className: 'cb-usage-card-head' }, [h('h2', { text: title }), actions]),
        content
      ]);
    }
    function table(headers, rows) {
      if (!rows.length) return h('p', { className: 'cb-kpi-sub', text: t('此筛选条件下暂无数据', 'No data matches these filters') });
      return h('div', { className: 'cb-usage-table-wrap' }, [
        h('table', { className: 'cb-table cb-usage-table' }, [
          h('thead', {}, [h('tr', {}, headers.map(function (label) { return h('th', { scope: 'col', text: label }); }))]),
          h('tbody', {}, rows)
        ])
      ]);
    }
    function metricToggles(key, current) {
      return h('div', { className: 'cb-usage-segments' }, [
        ['tokens', 'Token'], ['requests', t('请求', 'Requests')], ['cost', t('费用', 'Cost')]
      ].map(function (item) {
        return button(item[1], function () { ctx.displayChange(key, item[0]); }, { 'aria-pressed': String(current === item[0]) });
      }));
    }
    function formatMetric(key, value) {
      return key === 'cost' ? money(value) : key === 'requests' ? count(value) : tokens(value);
    }
    function drill(patch) { ctx.drill(patch); }

    var presets = [
      ['weeklyQuota', t('本轮周限额内用量', 'Current weekly quota')],
      ['today', t('今天', 'Today')], ['24h', t('最近 24 小时', 'Last 24 hours')],
      ['yesterday', t('昨天', 'Yesterday')], ['week', t('本周', 'This week')],
      ['month', t('本月', 'This month')], ['30d', t('最近 30 天', 'Last 30 days')],
      ['all', t('全部时间', 'All time')], ['custom', t('自定义', 'Custom')]
    ];
    var controls = h('div', { className: 'cb-usage-toolbar', 'data-testid': 'cb-usage-toolbar' }, [
      select(t('时间范围', 'Time range'), q.range, presets, function (range) {
        go({ range: range, day: '' });
      }),
      data && q.range !== 'custom' && h('span', { className: 'cb-kpi-sub', text: data.start === null
        ? t('全部时间', 'All time') : date(data.start) + ' – ' + date(data.end - 1) +
          (data.weeklyFallback ? t(' · 额度周期不可用，按本周统计', ' · Using this calendar week') : '') })
    ]);
    if (q.range === 'custom') {
      var startInput = h('input', { type: 'date', value: q.start || '', required: true, 'aria-label': t('开始日期', 'Start date') });
      var endInput = h('input', { type: 'date', value: q.end || '', required: true, 'aria-label': t('结束日期', 'End date') });
      controls.appendChild(h('form', {
        className: 'cb-usage-inline',
        onSubmit: function (ev) {
          ev.preventDefault();
          if (startInput.value > endInput.value) {
            endInput.setCustomValidity(t('结束日期须不早于开始日期', 'Choose an end date on or after the start date'));
            endInput.reportValidity();
            return;
          }
          go({ start: startInput.value, end: endInput.value, day: '' });
        }
      }, [startInput, endInput, h('button', { className: 'cb-usage-pill', text: t('应用', 'Apply') })]));
      endInput.addEventListener('input', function () { endInput.setCustomValidity(''); });
      startInput.addEventListener('input', function () { endInput.setCustomValidity(''); });
    }
    if (q.model) controls.appendChild(button(q.model + ' ×', function () { go({ model: '' }); }, { title: t('清除模型筛选', 'Clear model filter') }));
    if (q.project !== null) controls.appendChild(button(labelProject(q.project) + ' ×', function () { go({ project: null }); },
      { title: q.project || t('清除工作区筛选', 'Clear workspace filter') }));
    if (q.day) controls.appendChild(button(q.day + ' ×', function () { go({ day: '' }); }, { title: t('清除日期筛选', 'Clear day filter') }));
    if (view === 'overview' && (q.model || q.project !== null)) {
      controls.appendChild(button(t('查看筛选请求', 'View filtered requests'), function () { drill({}); }));
    }
    body.appendChild(controls);
    if (ctx.error) body.appendChild(h('p', { role: 'alert', text: t('无法获取用量统计，请刷新重试。', 'Unable to load usage. Refresh to retry.') }));
    if (!data) {
      if (ctx.loading) body.appendChild(h('p', { role: 'status', className: 'cb-kpi-sub', text: t('正在读取本地用量…', 'Loading local usage…') }));
      return;
    }

    function metricCard(label, value, detail, key, action) {
      return h('section', { className: 'cb-card cb-usage-card cb-usage-metric' }, [
        h('div', { className: 'cb-kpi-label', text: label }),
        action ? button(value, action, { className: 'cb-usage-value cb-usage-link' })
          : h('div', { className: 'cb-usage-value', text: value }),
        h('div', { className: 'cb-usage-detail' }, detail),
        usageChart(data.trend.map(function (point) { return point[key]; }))
      ]);
    }

    if (view !== 'overview') {
      var search = h('input', { type: 'search', value: q.search || '', 'aria-label': t('搜索事件', 'Search events'),
        placeholder: t('搜索模型、会话、工作区', 'Search models, threads, workspaces') });
      body.appendChild(h('div', { className: 'cb-usage-toolbar' }, [
        view === 'requests' && select(t('事件状态', 'Event status'), q.status || '', [
          ['', t('全部状态', 'All statuses')], ['recorded', t('已记录请求', 'Recorded')],
          ['error', t('错误', 'Errors')], ['cache-drop', t('缓存骤降', 'Cache drops')]
        ], function (status) { go({ status: status }); }),
        h('form', { className: 'cb-usage-inline', onSubmit: function (ev) { ev.preventDefault(); go({ search: search.value }); } }, [
          search, h('button', { className: 'cb-usage-pill', text: t('搜索', 'Search') }),
          q.search && button(t('清除', 'Clear'), function () { go({ search: '' }); })
        ]),
        h('span', { className: 'cb-kpi-sub', text: count(data.count) + t(' 条事件', ' events') })
      ]));
      body.appendChild(card(view === 'errors' ? t('错误事件', 'Error events') : t('请求事件', 'Request events'), table([
        t('时间', 'Time'), t('模型 / 会话', 'Model / Thread'), t('状态', 'Status'), 'Token', t('缓存命中', 'Cache hit'), t('费用', 'Cost'), t('详情', 'Details')
      ], data.entries.map(function (event) {
        var error = event.status === 'error';
        var status = error ? t('错误', 'Error') : event.cacheDrop ? t('缓存骤降', 'Cache drop') :
          event.status === 'aggregate' ? t('会话累计', 'Thread total') : t('已记录', 'Recorded');
        return h('tr', {}, [
          h('td', { text: new Date(event.at).toLocaleString(lang) }),
          h('td', {}, [h('div', { text: event.model }), h('div', { className: 'cb-kpi-sub', title: event.cwd, text: event.title })]),
          h('td', { text: status, 'data-tone': error ? 'error' : event.cacheDrop ? 'warning' : null }),
          h('td', { text: error ? '–' : tokens(event.tokens) }),
          h('td', { text: event.input ? percent(event.cached * 100 / event.input) : '–' }),
          h('td', { text: error ? '–' : money(event.cost) }),
          h('td', {}, [
            event.error && h('span', { title: event.error, text: event.error }),
            event.error && navigator.clipboard && button(t('复制', 'Copy'), function (ev) {
              var target = ev.currentTarget;
              navigator.clipboard.writeText(event.error).then(function () {
                target.textContent = t('已复制', 'Copied');
              }).catch(function () { target.textContent = t('复制失败', 'Copy failed'); });
            })
          ])
        ]);
      }))));
      if (data.pages > 1) body.appendChild(h('div', { className: 'cb-usage-toolbar' }, [
        button(t('上一页', 'Previous'), function () { go({ page: data.page - 1 }); }, { disabled: data.page <= 1 }),
        h('span', { text: data.page + ' / ' + data.pages }),
        button(t('下一页', 'Next'), function () { go({ page: data.page + 1 }); }, { disabled: data.page >= data.pages })
      ]));
      return;
    }

    var totals = data.totals;
    body.appendChild(h('div', { className: 'cb-usage-metrics' }, [
      metricCard(t('请求次数', 'Requests'), count(totals.requests + totals.errors), [
        button(count(totals.requests) + t(' 已记录', ' recorded'), function () { drill({ status: 'recorded' }); }, { className: 'cb-usage-link', 'data-tone': 'good' }),
        button(count(totals.errors) + t(' 错误', ' errors'), function () { drill({ view: 'errors' }); }, { className: 'cb-usage-link', 'data-tone': 'error' }),
        totals.aggregates > 0 && h('span', { className: 'cb-kpi-sub', text: t('部分旧会话仅有累计用量', 'Some older threads only have usage totals') })
      ], 'requests', function () { drill({}); }),
      metricCard(t('累计 Token', 'Total tokens'), tokens(totals.tokens), [
        h('span', { text: tokens(totals.input) + t(' 输入 / ', ' input / ') + tokens(totals.output) + t(' 输出', ' output') }),
        h('span', { text: t('缓存命中 ', 'Cache hit ') + percent(totals.cacheHit) + ' (' + tokens(totals.cached) + ')' })
      ], 'tokens'),
      metricCard(t('参考费用', 'Estimated cost'), money(totals.cost), [
        totals.requests > 0 && totals.aggregates === 0 && h('span', { text: t('单次均价 ', 'Average per recorded request ') + money(totals.cost / totals.requests) }),
        h('span', { text: t('缓存节省 ', 'Cache savings ') + money(totals.saved) })
      ], 'cost')
    ]));

    var heatMetric = ctx.display.heatmap;
    var heatMax = Math.max(1, ...data.heatmap.map(function (cell) { return cell[heatMetric]; }));
    var heatGrid = h('div', { className: 'cb-usage-heat-grid' }, data.heatmap.map(function (cell) {
      var value = cell[heatMetric];
      var level = value > 0 ? Math.max(1, Math.ceil(Math.sqrt(value / heatMax) * 4)) : 0;
      var tip = cell.date + ' · ' + formatMetric(heatMetric, value);
      var attrs = { className: 'cb-heatmap-cell', title: tip, 'data-level': level, 'data-outside': String(!cell.inRange) };
      return cell.tokens || cell.requests || cell.cost
        ? button('', function () { drill({ day: cell.date }); }, Object.assign({ 'aria-label': tip }, attrs))
        : h('span', attrs);
    }));
    body.appendChild(card(t('用量热力图', 'Activity heatmap'), h('div', { className: 'cb-usage-heat-scroll' }, [
      heatGrid, h('div', { className: 'cb-usage-axis' }, [0, 91, 182, 273, 370].map(function (index) {
        return h('span', { text: data.heatmap[index].date.slice(5).replace('-', '/') });
      }))
    ]), metricToggles('heatmap', heatMetric)));

    var healthRows = data.health.map(function (line) {
      var recorded = 0;
      var errors = 0;
      var cells = line.buckets.map(function (bucket) {
        recorded += bucket.recorded;
        errors += bucket.error;
        return h('span', {
          'data-tone': bucket.error ? 'error' : bucket.recorded ? 'good' : 'empty',
          title: bucket.recorded + t(' 已记录，', ' recorded, ') + bucket.error + t(' 错误', ' errors')
        });
      });
      return h('div', { className: 'cb-usage-health-row' }, [
        h('span', { text: line.id, title: line.id }), h('div', { className: 'cb-usage-health-strip' }, cells),
        h('span', { text: percent(recorded * 100 / (recorded + errors)) })
      ]);
    });
    body.appendChild(card(t('模型健康时间线', 'Model health timeline'),
      h('div', { className: 'cb-usage-health' }, healthRows.length ? healthRows :
        [h('span', { className: 'cb-kpi-sub', text: t('暂无请求或错误记录', 'No request or error events') })]),
      h('span', { className: 'cb-kpi-sub', text: t('按日志中的已记录请求和错误事件计算', 'Based on recorded request and error events') })));

    function distribution(title, groups, metric, name, selected, toggle) {
      var ranked = groups.filter(function (item) { return item[metric] > 0; })
        .sort(function (a, b) { return b[metric] - a[metric]; });
      var total = ranked.reduce(function (sum, item) { return sum + item[metric]; }, 0);
      var svg = svgNode('svg', { viewBox: '0 0 88 88', class: 'cb-donut-svg', 'aria-hidden': 'true' });
      svg.appendChild(svgNode('circle', { cx: 44, cy: 44, r: 35, fill: 'none', stroke: 'var(--cb-secondary)', 'stroke-width': 12 }));
      var offset = 0;
      var legend = ranked.map(function (item, index) {
        var ratio = item[metric] / total * 100;
        var color = colors[index % colors.length];
        svg.appendChild(svgNode('circle', { cx: 44, cy: 44, r: 35, fill: 'none', stroke: color, 'stroke-width': 12,
          pathLength: 100, 'stroke-dasharray': ratio + ' ' + (100 - ratio), 'stroke-dashoffset': -offset, transform: 'rotate(-90 44 44)',
          opacity: selected != null && selected !== item.id ? '.35' : '1' }));
        offset += ratio;
        return h('button', { type: 'button', className: 'cb-dist-row', 'aria-pressed': String(selected === item.id), title: item.id,
          onClick: function () { toggle(item.id); } }, [
          h('span', { className: 'cb-dist-dot', style: { background: color } }),
          h('span', { className: 'cb-dist-name', text: name(item.id) }),
          h('span', { className: 'cb-dist-val', text: percent(ratio) + ' · ' + formatMetric(metric, item[metric]) })
        ]);
      });
      return card(title, h('div', { className: 'cb-dist-body' }, [
        svg, h('div', { className: 'cb-dist-legend' }, legend.length ? legend : [h('span', { className: 'cb-kpi-sub', text: t('暂无数据', 'No data') })])
      ]), h('span', { className: 'cb-kpi-sub', text: formatMetric(metric, total) }), 'cb-dist-card');
    }
    function toggleModel(model) { go({ model: q.model === model ? '' : model }); }
    function toggleProject(project) { go({ project: q.project === project ? null : project }); }
    body.appendChild(h('div', { className: 'cb-dist-grid' }, [
      distribution(t('Token 分布', 'Token distribution'), data.models, 'tokens', String, q.model || null, toggleModel),
      distribution(t('费用分布', 'Cost distribution'), data.models, 'cost', String, q.model || null, toggleModel)
    ]));
    var projectMetric = ctx.display.project;
    var rankedProjects = data.projects.slice().sort(function (a, b) { return b[projectMetric] - a[projectMetric]; });
    var shown = ctx.display.expanded ? rankedProjects : rankedProjects.slice(0, 6);
    if (rankedProjects.length) {
      var projectCard = distribution(t('工作区分布', 'Workspace distribution'), rankedProjects, projectMetric, labelProject, q.project, toggleProject);
      var projectMax = Math.max(1, ...shown.map(function (item) {
        return Math.max(...item.activity.map(function (bucket) { return bucket[projectMetric]; }));
      }));
      projectCard.appendChild(h('div', { className: 'cb-usage-health' }, shown.map(function (item) {
        return h('div', { className: 'cb-usage-health-row' }, [
          button(labelProject(item.id), function () { toggleProject(item.id); }, { className: 'cb-usage-link', title: item.id }),
          h('div', { className: 'cb-usage-health-strip' }, item.activity.map(function (bucket) {
            return h('span', { className: 'cb-usage-project-cell', title: formatMetric(projectMetric, bucket[projectMetric]),
              style: { '--cb-usage-strength': Math.ceil(bucket[projectMetric] / projectMax * 90) + '%' } });
          })),
          button(t('请求', 'Requests'), function () { drill({ project: item.id }); })
        ]);
      })));
      projectCard.appendChild(h('div', { className: 'cb-usage-toolbar' }, [
        metricToggles('project', projectMetric),
        rankedProjects.length > 6 && button(ctx.display.expanded ? t('收起', 'Show less') : t('查看全部', 'Show all'),
          function () { ctx.displayChange('expanded', !ctx.display.expanded); })
      ]));
      body.appendChild(projectCard);
    }
    body.appendChild(card(t('模型数据', 'Model statistics'), table([
      t('模型', 'Model'), t('请求次数', 'Requests'), 'Token', t('缓存命中', 'Cache hit'), t('费用', 'Cost'),
      t('平均首字', 'Avg TTFT'), t('平均速度', 'Avg speed'), t('峰值速度', 'Peak speed')
    ], data.models.map(function (item) {
      function speed(value) { return value ? value.toFixed(1) + ' tok/s' : '–'; }
      return h('tr', { 'data-active': String(q.model === item.id) }, [
        h('td', {}, [
          button(item.id, function () { toggleModel(item.id); }, { className: 'cb-usage-link', 'aria-pressed': String(q.model === item.id) }),
          button('↗', function () { drill({ model: item.id }); }, { 'aria-label': t('查看模型请求：', 'View requests for ') + item.id })
        ]),
        h('td', { text: count(item.requests + item.errors) }),
        h('td', { text: tokens(item.tokens), title: t('新输入 / 缓存输入 / 输出 / 推理', 'Fresh input / cached input / output / reasoning') +
          ': ' + [item.input - item.cached, item.cached, item.output, item.reasoning].map(tokens).join(' / ') }),
        h('td', { text: percent(item.cacheHit) }),
        h('td', { text: money(item.cost) }),
        h('td', { text: duration(item.avgTtft), title: 'P50 ' + duration(item.p50) + ' · P90 ' + duration(item.p90) }),
        h('td', { text: speed(item.avgTps) }), h('td', { text: speed(item.peak) })
      ]);
    }))));
  }

  CB.renderUsageOverview = renderUsageOverview;
})();
