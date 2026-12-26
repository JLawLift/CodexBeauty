export function localDateKey(ms) {
  const date = new Date(ms);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-');
}

function startOfDay(ms, offset = 0) {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset).getTime();
}

function resolveRange(query, rateLimits, now) {
  const day = 86_400_000;
  const today = new Date(now);
  const daysSinceMonday = (today.getDay() + 6) % 7;
  const week = startOfDay(now, -daysSinceMonday);
  const quota = rateLimits?.secondary;
  const duration = (quota?.windowMinutes || 10080) * 60_000;
  const reset = quota?.resetsAtMs;
  const activeQuota = reset > now && reset - duration <= now;
  const parseDay = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? Date.parse(value + 'T00:00:00') : NaN;
  const customStart = parseDay(query.start);
  const customEnd = parseDay(query.end);
  switch (query.range) {
    case 'today': return [startOfDay(now), now, false];
    case '24h': return [now - day, now, false];
    case 'yesterday': return [startOfDay(now, -1), startOfDay(now), false];
    case 'week': return [week, now, false];
    case 'month': return [startOfDay(now, 1 - today.getDate()), now, false];
    case '30d': return [startOfDay(now, -29), now, false];
    case 'all': return [null, now, false];
    case 'custom':
      return customStart <= customEnd ? [customStart, startOfDay(customEnd, 1), false] : [0, 0, false];
    default:
      return activeQuota ? [reset - duration, reset, false] : [week, now, true];
  }
}

function stats() {
  return { requests: 0, errors: 0, aggregates: 0, tokens: 0, input: 0, cached: 0, output: 0,
    reasoning: 0, cost: 0, saved: 0, timedOutput: 0, duration: 0, peak: 0, firstToken: [] };
}

function add(group, event) {
  if (event.status === 'error') {
    group.errors++;
    return;
  }
  if (event.status === 'recorded') group.requests++;
  else group.aggregates++;
  group.tokens += event.tokens;
  group.input += event.input;
  group.cached += event.cached;
  group.output += event.output;
  group.reasoning += event.reasoning;
  group.cost += event.cost;
  group.saved += event.saved;
  if (event.duration && event.output) {
    group.duration += event.duration;
    group.timedOutput += event.output;
    group.peak = Math.max(group.peak, event.output * 1000 / event.duration);
  }
  if (event.ttft > 0) group.firstToken.push(event.ttft);
}

function summarize({ timedOutput, duration, firstToken, ...group }) {
  firstToken.sort((a, b) => a - b);
  const percentile = fraction => firstToken[Math.ceil(firstToken.length * fraction) - 1] ?? null;
  return {
    ...group,
    cacheHit: group.input ? group.cached * 100 / group.input : null,
    avgTps: duration ? timedOutput * 1000 / duration : null,
    avgTtft: firstToken.length ? firstToken.reduce((sum, ms) => sum + ms, 0) / firstToken.length : null,
    p50: percentile(0.5),
    p90: percentile(0.9)
  };
}

function groupedStats(events, key) {
  const groups = new Map();
  for (const event of events) {
    const id = event[key] || '';
    if (!groups.has(id)) groups.set(id, { id, ...stats() });
    add(groups.get(id), event);
  }
  return [...groups.values()].sort((a, b) => b.tokens - a.tokens).map(summarize);
}

function cacheDrops(events) {
  const drops = new Set();
  const previous = new Map();
  for (const event of events) {
    if (event.status !== 'recorded' || event.input < 2000) continue;
    const key = event.thread + '\0' + event.model;
    const last = previous.get(key);
    if (last && event.at - last.at <= 180_000 && last.cached >= 4000 && last.cached / last.input >= 0.5 &&
        event.input >= Math.max(4000, last.input * 0.6) &&
        (event.cached === 0 || (event.cached / event.input < 0.2 && event.cached < last.cached * 0.5 &&
         last.cached / last.input - event.cached / event.input >= 0.4))) {
      drops.add(event);
    }
    previous.set(key, event);
  }
  return drops;
}

export function buildUsageOverview(events, rateLimits, query, now = Date.now()) {
  const [start, end, weeklyFallback] = resolveRange(query, rateLimits, now);
  const inRange = events.filter(event => (start === null || event.at >= start) && event.at < Math.min(end, now));
  const model = inRange.some(event => event.model === query.model) ? query.model : '';
  const project = typeof query.project === 'string' && inRange.some(event => (event.cwd || '') === query.project)
    ? query.project : null;
  const matchesModel = event => !model || event.model === model;
  const matchesProject = event => project === null || (event.cwd || '') === project;
  const selected = inRange.filter(event => matchesModel(event) && matchesProject(event));
  const totals = stats();
  for (const event of selected) add(totals, event);
  const models = groupedStats(inRange.filter(matchesProject), 'model');
  const projects = groupedStats(inRange.filter(matchesModel), 'cwd');
  const days = new Map();
  const lastHeatDay = Math.min(end || now, now) - 1;
  const firstHeatDay = startOfDay(lastHeatDay, -370);
  for (const event of selected) {
    if (event.at < firstHeatDay) continue;
    const date = localDateKey(event.at);
    if (!days.has(date)) days.set(date, stats());
    add(days.get(date), event);
  }
  const heatmap = Array.from({ length: 371 }, (_, index) => {
    const at = startOfDay(lastHeatDay, index - 370);
    const date = localDateKey(at);
    const { requests = 0, errors = 0, tokens = 0, cost = 0 } = days.get(date) || {};
    return { date, requests: requests + errors, tokens, cost, inRange: start === null || startOfDay(at, 1) > start };
  });
  const trendStart = start ?? selected[0]?.at ?? startOfDay(now);
  const trendSpan = Math.max(1, Math.min(end, now) - trendStart);
  const timelineSize = 32;
  const trend = Array.from({ length: timelineSize }, () => ({ requests: 0, tokens: 0, cost: 0 }));
  const healthByModel = new Map();
  for (const event of selected) {
    const index = Math.min(timelineSize - 1, Math.floor((event.at - trendStart) / trendSpan * timelineSize));
    if (event.status !== 'aggregate') trend[index].requests++;
    trend[index].tokens += event.tokens || 0;
    trend[index].cost += event.cost || 0;
    if (event.status === 'aggregate') continue;
    if (!healthByModel.has(event.model)) {
      healthByModel.set(event.model, Array.from({ length: timelineSize }, () => ({ recorded: 0, error: 0 })));
    }
    healthByModel.get(event.model)[index][event.status]++;
  }
  const health = [...healthByModel].map(([id, buckets]) => ({ id, buckets }));
  const projectActivity = new Map();
  for (const event of inRange) {
    if (!matchesModel(event)) continue;
    const id = event.cwd || '';
    if (!projectActivity.has(id)) {
      projectActivity.set(id, Array.from({ length: 28 }, () => ({ requests: 0, tokens: 0, cost: 0 })));
    }
    const index = Math.min(27, Math.floor((event.at - (start ?? inRange[0].at)) /
      Math.max(1, Math.min(end, now) - (start ?? inRange[0].at)) * 28));
    const bucket = projectActivity.get(id)[index];
    if (event.status !== 'aggregate') bucket.requests++;
    bucket.tokens += event.tokens || 0;
    bucket.cost += event.cost || 0;
  }
  for (const item of projects) item.activity = projectActivity.get(item.id);
  const status = query.status;
  const day = query.day;
  const search = typeof query.search === 'string' ? query.search.trim().toLowerCase() : '';
  const drops = status === 'cache-drop' || query.view === 'requests' ? cacheDrops(events) : new Set();
  const entries = query.view === 'requests' || query.view === 'errors' ? selected.filter(event => {
    if (query.view === 'errors' && event.status !== 'error') return false;
    if (status === 'cache-drop' && !drops.has(event)) return false;
    if ((status === 'recorded' || status === 'error') && event.status !== status) return false;
    if (day && localDateKey(event.at) !== day) return false;
    return !search || [event.model, event.title, event.cwd, event.error]
      .some(value => value?.toLowerCase().includes(search));
  }) : [];
  const pageSize = 50;
  const pages = Math.max(1, Math.ceil(entries.length / pageSize));
  const page = Math.max(1, Math.min(pages, Math.trunc(Number(query.page)) || 1));
  const offset = (page - 1) * pageSize;
  return {
    start, end, weeklyFallback, model, project, totals: summarize(totals),
    heatmap, trend, health, models, projects, page, pages, count: entries.length,
    entries: entries.slice(Math.max(0, entries.length - offset - pageSize), entries.length - offset)
      .reverse().map(event => ({ ...event, cacheDrop: drops.has(event) }))
  };
}
