import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { estimateCacheSavingsUsd, estimateUsageCostUsd, getPricingTable } from './pricing.mjs';
import { resolveDataDir } from './settings.mjs';
import { buildUsageOverview, localDateKey } from './usage-overview.mjs';

const DEFAULT_CONTEXT_WINDOW = 200_000;
const RUNNING_STALE_MS = 90_000;
const CACHE_LIMIT = 400;

export function resolveCodexDir(customDir) {
  return customDir || process.env.CODEX_HOME || join(homedir(), '.codex');
}

export function stripExtendedPath(p) {
  if (typeof p !== 'string') return '';
  return p.replace(/^\\\\\?\\/, '');
}

function toMs(val) {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val < 1e12 ? val * 1000 : val;
  }
  if (typeof val === 'string' && val.trim()) {
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : null;
  }
  return null;
}

export function formatShortModel(model) {
  if (!model || typeof model !== 'string') return '';
  return model
    .replace(/^gpt-/i, 'GPT-')
    .replace(/-codex/i, '-Codex')
    .trim();
}

export function loadModelsCache(codexDir = resolveCodexDir()) {
  const map = new Map();
  const tryFiles = ['models_cache.codex_work_desktop.json', 'models_cache.json'];
  for (const name of tryFiles) {
    const p = join(codexDir, name);
    if (!existsSync(p)) continue;
    try {
      const parsed = JSON.parse(readFileSync(p, 'utf8'));
      const list = Array.isArray(parsed?.models) ? parsed.models : [];
      for (const m of list) {
        if (!m?.slug) continue;
        if (!map.has(m.slug)) {
          map.set(m.slug, {
            slug: m.slug,
            displayName: m.display_name || m.slug,
            contextWindow: Number(m.context_window) > 0 ? Number(m.context_window) : null
          });
        }
      }
    } catch {
      // Ignore unreadable model cache
    }
  }
  return map;
}

function walkJsonlFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      walkJsonlFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.jsonl')) {
      out.push(full);
    }
  }
  return out;
}

export function loadSessionIndex(codexDir = resolveCodexDir()) {
  const map = new Map();
  const p = join(codexDir, 'session_index.jsonl');
  if (!existsSync(p)) return map;
  try {
    const lines = readFileSync(p, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const obj = JSON.parse(line);
        if (obj?.id) {
          map.set(obj.id, {
            title: obj.thread_name || '',
            updatedAtMs: toMs(obj.updated_at) || 0
          });
        }
      } catch {
        // Ignore partial line
      }
    }
  } catch {
    // Ignore
  }
  return map;
}

export function listThreads(codexDir = resolveCodexDir()) {
  const indexMap = loadSessionIndex(codexDir);
  const sqlitePath = join(codexDir, 'state_5.sqlite');
  const threads = [];
  const seen = new Set();

  if (existsSync(sqlitePath)) {
    let db = null;
    try {
      db = new DatabaseSync(sqlitePath, { readOnly: true });
      const rows = db
        .prepare(
          'SELECT id, rollout_path, created_at, updated_at, cwd, title, model, tokens_used FROM threads ORDER BY updated_at DESC'
        )
        .all();
      for (const r of rows) {
        if (!r?.id) continue;
        seen.add(r.id);
        const idxInfo = indexMap.get(r.id);
        const rolloutPath = stripExtendedPath(r.rollout_path || '');
        const cleanTitle = (idxInfo?.title || r.title || '').replace(/\s+/g, ' ').trim();
        threads.push({
          id: r.id,
          rolloutPath,
          createdAtMs: toMs(r.created_at) || 0,
          updatedAtMs: Math.max(toMs(r.updated_at) || 0, idxInfo?.updatedAtMs || 0),
          cwd: stripExtendedPath(r.cwd || ''),
          title: cleanTitle || r.id.slice(0, 8),
          model: r.model || '',
          tokensUsed: Number(r.tokens_used) || 0
        });
      }
    } catch {
      // Fallback below
    } finally {
      try {
        db?.close();
      } catch {
        // Ignore
      }
    }
  }

  if (threads.length === 0) {
    const files = walkJsonlFiles(join(codexDir, 'sessions'));
    for (const f of files) {
      const m = f.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\.jsonl$/i);
      const id = m ? m[1] : f;
      if (seen.has(id)) continue;
      seen.add(id);
      let st = null;
      try {
        st = statSync(f);
      } catch {
        continue;
      }
      const idxInfo = indexMap.get(id);
      threads.push({
        id,
        rolloutPath: f,
        createdAtMs: st.birthtimeMs || st.mtimeMs,
        updatedAtMs: Math.max(st.mtimeMs, idxInfo?.updatedAtMs || 0),
        cwd: '',
        title: idxInfo?.title || id.slice(0, 8),
        model: '',
        tokensUsed: 0
      });
    }
    threads.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }

  return threads;
}

function normalizeRateLimits(raw, updatedAtMs = null) {
  if (!raw || typeof raw !== 'object') return null;
  const mapBucket = (b, defaultWinMin) => {
    if (!b || typeof b !== 'object') return null;
    const used = Number(b.used_percent);
    if (!Number.isFinite(used)) return null;
    const clampedUsed = Math.max(0, Math.min(100, used));
    const remaining = Math.max(0, Math.min(100, +(100 - clampedUsed).toFixed(1)));
    const resetsAtMs = b.resets_at != null ? toMs(Number(b.resets_at)) : null;
    return {
      usedPercent: +clampedUsed.toFixed(1),
      remainingPercent: remaining,
      fraction: remaining / 100,
      windowMinutes: Number(b.window_minutes) || defaultWinMin,
      resetsAtMs
    };
  };
  const primary = mapBucket(raw.primary, 300);
  const secondary = mapBucket(raw.secondary, 10080);
  if (!primary && !secondary) return null;
  return {
    limitId: raw.limit_id || 'codex',
    planType: raw.plan_type || null,
    primary,
    secondary,
    updatedAtMs
  };
}

function buildContextCategories({ usedTokens, maxTokens, weights }) {
  const safeMax = Math.max(1, maxTokens || DEFAULT_CONTEXT_WINDOW);
  const safeUsed = Math.max(0, Math.min(safeMax, usedTokens || 0));
  const rawTotal =
    weights.system + weights.tools + weights.user + weights.assistant + weights.reasoning;

  const entries = [
    { key: 'system', label: 'System & instructions', w: weights.system || (safeUsed > 0 ? 1200 : 0) },
    { key: 'tools', label: 'Tool calls & outputs', w: weights.tools },
    { key: 'user', label: 'User messages', w: weights.user },
    { key: 'assistant', label: 'Assistant replies', w: weights.assistant },
    { key: 'reasoning', label: 'Reasoning trace', w: weights.reasoning }
  ].filter(e => e.w > 0);

  const wSum = entries.reduce((acc, e) => acc + e.w, 0);
  const categories = [];
  let allocated = 0;

  if (safeUsed > 0 && wSum > 0) {
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      const tok =
        i === entries.length - 1
          ? Math.max(0, safeUsed - allocated)
          : Math.round((e.w / wSum) * safeUsed);
      allocated += tok;
      if (tok > 0) {
        categories.push({
          key: e.key,
          label: e.label,
          tokens: tok,
          percent: +((tok / safeMax) * 100).toFixed(1)
        });
      }
    }
  } else if (safeUsed > 0 && rawTotal === 0) {
    categories.push({
      key: 'user',
      label: 'Active context',
      tokens: safeUsed,
      percent: +((safeUsed / safeMax) * 100).toFixed(1)
    });
  }

  const freeTokens = Math.max(0, safeMax - safeUsed);
  categories.push({
    key: 'free',
    label: 'Free space',
    tokens: freeTokens,
    percent: +((freeTokens / safeMax) * 100).toFixed(1)
  });

  return categories;
}

export function parseRolloutFile(filePath, modelsMap = new Map(), cache = null) {
  const cleanPath = stripExtendedPath(filePath);
  if (!cleanPath || !existsSync(cleanPath)) return null;
  let st = null;
  try {
    st = statSync(cleanPath);
  } catch {
    return null;
  }

  const cacheKey = cleanPath;
  if (cache && cache.has(cacheKey)) {
    const hit = cache.get(cacheKey);
    if (hit.mtimeMs === st.mtimeMs && hit.size === st.size) {
      if (hit.data.isRunning && Date.now() - st.mtimeMs >= RUNNING_STALE_MS) {
        hit.data.isRunning = false;
        hit.data.awaitingApproval = false;
      }
      return hit.data;
    }
  }

  let rawText = '';
  try {
    rawText = readFileSync(cleanPath, 'utf8');
  } catch {
    return null;
  }

  const lines = rawText.split(/\r?\n/);
  let threadId = '';
  let model = '';
  let cwd = '';
  let originator = '';
  let startedAtMs = null;
  let updatedAtMs = st.mtimeMs;
  let taskActive = false;
  let taskStartedCount = 0;
  let taskCompleteCount = 0;
  let lastTaskStartedMs = null;
  let lastTaskCompleteMs = null;
  let awaitingApproval = false;
  let compactions = 0;
  let toolCount = 0;
  let turnCount = 0;

  let prevActivityMs = null;
  const requests = [];
  const seenResponseIds = new Set();

  let lastTokenCountInfo = null;
  let lastRateLimits = null;
  let modelContextWindow = null;

  const weights = {
    system: 1600,
    tools: 0,
    user: 0,
    assistant: 0,
    reasoning: 0
  };

  for (const line of lines) {
    if (!line || !line.trim()) continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    const tsMs = toMs(obj.timestamp);
    if (tsMs) {
      if (startedAtMs == null) startedAtMs = tsMs;
      updatedAtMs = tsMs;
    }

    if (obj.type === 'session_meta' && obj.payload) {
      threadId = obj.payload.session_id || obj.payload.id || threadId;
      cwd = stripExtendedPath(obj.payload.cwd || cwd);
      originator = obj.payload.originator || originator;
      if (obj.payload.model) model = obj.payload.model;
    } else if (obj.type === 'turn_context' && obj.payload) {
      turnCount++;
      if (obj.payload.model) model = obj.payload.model;
      if (obj.payload.cwd) cwd = stripExtendedPath(obj.payload.cwd);
      if (tsMs) prevActivityMs = tsMs;
    } else if (obj.type === 'event_msg' && obj.payload) {
      const pt = obj.payload.type;
      if (pt === 'task_started') {
        taskActive = true;
        taskStartedCount++;
        lastTaskStartedMs = tsMs || updatedAtMs;
        awaitingApproval = false;
        if (tsMs) prevActivityMs = tsMs;
      } else if (pt === 'task_complete' || pt === 'turn_aborted' || pt === 'task_failed' || pt === 'turn_cancelled' || pt === 'error') {
        taskActive = false;
        taskCompleteCount++;
        lastTaskCompleteMs = tsMs || updatedAtMs;
        awaitingApproval = false;
      } else if (pt === 'exec_approval_request' || pt === 'apply_patch_approval_request') {
        awaitingApproval = true;
      } else if (pt === 'context_compacted') {
        compactions++;
      } else if (pt === 'token_count') {
        if (obj.payload.info) {
          lastTokenCountInfo = obj.payload.info;
          if (Number(obj.payload.info.model_context_window) > 0) {
            modelContextWindow = Number(obj.payload.info.model_context_window);
          }
        }
        const rl = normalizeRateLimits(obj.payload.rate_limits, tsMs || updatedAtMs);
        if (rl) lastRateLimits = rl;
      }
    } else if (obj.type === 'response_item' && obj.payload) {
      const pt = obj.payload.type;
      if (pt === 'custom_tool_call' || pt === 'function_call' || pt === 'web_search_call' || pt === 'local_shell_call') {
        toolCount++;
        const len = JSON.stringify(obj.payload).length;
        weights.tools += Math.max(80, Math.round(len / 4));
      } else if (pt === 'custom_tool_call_output' || pt === 'function_call_output') {
        const len = JSON.stringify(obj.payload).length;
        weights.tools += Math.max(80, Math.round(len / 4));
      } else if (pt === 'reasoning') {
        const len = JSON.stringify(obj.payload).length;
        weights.reasoning += Math.max(40, Math.round(len / 4));
      } else if (pt === 'message') {
        const role = obj.payload.role;
        const len = JSON.stringify(obj.payload.content || '').length;
        const est = Math.max(20, Math.round(len / 4));
        if (role === 'user') weights.user += est;
        else if (role === 'assistant') weights.assistant += est;
        else weights.system += est;
      } else if (pt === 'additional_tools') {
        const len = JSON.stringify(obj.payload).length;
        weights.system += Math.max(200, Math.round(len / 4));
      }
    } else if (obj.type === 'token_usage_record' && obj.payload?.usage) {
      const respId = obj.payload.response_id || `idx-${requests.length}`;
      if (seenResponseIds.has(respId)) continue;
      seenResponseIds.add(respId);

      const u = obj.payload.usage;
      const inTok = Math.max(0, Number(u.input_tokens) || 0);
      const cachedIn = Math.min(inTok, Math.max(0, Number(u.cached_input_tokens) || 0));
      const freshIn = Math.max(0, inTok - cachedIn);
      const outTok = Math.max(0, Number(u.output_tokens) || 0);
      const reasonTok = Math.min(outTok, Math.max(0, Number(u.reasoning_output_tokens) || 0));
      const totalTok = Number(u.total_tokens) > 0 ? Number(u.total_tokens) : inTok + outTok;

      let durMs = null;
      if (tsMs && prevActivityMs && tsMs > prevActivityMs) {
        const delta = tsMs - prevActivityMs;
        if (delta >= 200 && delta <= 180_000) durMs = delta;
      }
      if (tsMs) prevActivityMs = tsMs;

      const tps = durMs && outTok > 0 ? Number(((outTok * 1000) / durMs).toFixed(1)) : null;
      const reqModel = obj.payload.model || model || '';
      const costUsd = estimateUsageCostUsd(reqModel, {
        input_tokens: inTok,
        cached_input_tokens: cachedIn,
        output_tokens: outTok
      });
      const cacheSavedUsd = estimateCacheSavingsUsd(reqModel, {
        input_tokens: inTok,
        cached_input_tokens: cachedIn
      });

      requests.push({
        idx: requests.length + 1,
        timestampMs: tsMs || updatedAtMs,
        model: reqModel,
        inputTokens: freshIn,
        rawInputTokens: inTok,
        cachedInputTokens: cachedIn,
        outputTokens: outTok,
        reasoningTokens: reasonTok,
        totalTokens: totalTok,
        durationMs: durMs,
        tps,
        costUsd,
        cacheSavedUsd
      });
    }
  }

  const totalFromRecords = requests.reduce(
    (acc, r) => {
      acc.inputTokens += r.inputTokens;
      acc.rawInputTokens += r.rawInputTokens;
      acc.cacheReadTokens += r.cachedInputTokens;
      acc.outputTokens += r.outputTokens;
      acc.thinkingTokens += r.reasoningTokens;
      acc.totalTokens += r.totalTokens;
      acc.costUsd += r.costUsd;
      acc.cacheSavedUsd += r.cacheSavedUsd || 0;
      if (r.durationMs) acc.modelTimeMs += r.durationMs;
      return acc;
    },
    {
      inputTokens: 0,
      rawInputTokens: 0,
      cacheReadTokens: 0,
      outputTokens: 0,
      thinkingTokens: 0,
      totalTokens: 0,
      costUsd: 0,
      cacheSavedUsd: 0,
      modelTimeMs: 0
    }
  );

  // If token_usage_record wasn't emitted (older CLI versions), fall back to token_count.info.total_token_usage
  const fallbackTot = lastTokenCountInfo?.total_token_usage;
  if (requests.length === 0 && fallbackTot) {
    const rawIn = Math.max(0, Number(fallbackTot.input_tokens) || 0);
    const cached = Math.min(rawIn, Math.max(0, Number(fallbackTot.cached_input_tokens) || 0));
    const out = Math.max(0, Number(fallbackTot.output_tokens) || 0);
    const reason = Math.min(out, Math.max(0, Number(fallbackTot.reasoning_output_tokens) || 0));
    totalFromRecords.rawInputTokens = rawIn;
    totalFromRecords.cacheReadTokens = cached;
    totalFromRecords.inputTokens = Math.max(0, rawIn - cached);
    totalFromRecords.outputTokens = out;
    totalFromRecords.thinkingTokens = reason;
    totalFromRecords.totalTokens = Number(fallbackTot.total_tokens) || rawIn + out;
    totalFromRecords.costUsd = estimateUsageCostUsd(model, fallbackTot);
    totalFromRecords.cacheSavedUsd = estimateCacheSavingsUsd(model, fallbackTot);
  }

  const cacheHitPercent =
    totalFromRecords.rawInputTokens > 0
      ? Number(((totalFromRecords.cacheReadTokens / totalFromRecords.rawInputTokens) * 100).toFixed(1))
      : null;

  const tpsItems = requests.filter(r => r.tps != null && r.tps > 0 && r.outputTokens > 0 && r.durationMs > 0);
  const sumOutTps = tpsItems.reduce((n, r) => n + r.outputTokens, 0);
  const sumDurTps = tpsItems.reduce((n, r) => n + r.durationMs, 0);
  const avgTps = sumDurTps > 0 ? Number(((sumOutTps * 1000) / sumDurTps).toFixed(1)) : null;
  const peakTps = tpsItems.length ? Math.max(...tpsItems.map(r => r.tps)) : null;
  const latestTps = tpsItems.length ? tpsItems[tpsItems.length - 1].tps : null;

  const dursRaw = requests.filter(r => r.durationMs != null && r.durationMs > 0).map(r => r.durationMs);
  let durationStats = null;
  if (dursRaw.length > 0) {
    const durs = [...dursRaw].sort((a, b) => a - b);
    const pctVal = p => durs[Math.min(durs.length - 1, Math.max(0, Math.ceil(p * durs.length) - 1))];
    const durSum = durs.reduce((n, v) => n + v, 0);
    durationStats = {
      count: durs.length,
      latest: dursRaw[dursRaw.length - 1],
      avg: Math.round(durSum / durs.length),
      p50: pctVal(0.5),
      p90: pctVal(0.9)
    };
  }

  const reqModelMap = new Map();
  for (const r of requests) {
    const mk = r.model || model || 'unknown';
    const meta = modelsMap.get(mk);
    const entry = reqModelMap.get(mk) || {
      model: mk,
      shortModel: formatShortModel(meta?.displayName || mk) || 'Unknown',
      requests: 0,
      totalTokens: 0,
      costUsd: 0,
      cacheSavedUsd: 0
    };
    entry.requests += 1;
    entry.totalTokens += r.totalTokens;
    entry.costUsd += r.costUsd;
    entry.cacheSavedUsd += r.cacheSavedUsd || 0;
    reqModelMap.set(mk, entry);
  }
  const telemetryModels = [...reqModelMap.values()].sort((a, b) => b.totalTokens - a.totalTokens);

  // Context window calculation from latest request
  const lastUsage = lastTokenCountInfo?.last_token_usage;
  const lastReq = requests.length ? requests[requests.length - 1] : null;
  const latestRawIn = lastUsage
    ? Math.max(0, Number(lastUsage.input_tokens) || 0)
    : lastReq?.rawInputTokens || 0;
  const latestCachedIn = lastUsage
    ? Math.min(latestRawIn, Math.max(0, Number(lastUsage.cached_input_tokens) || 0))
    : lastReq?.cachedInputTokens || 0;
  const latestFreshIn = Math.max(0, latestRawIn - latestCachedIn);
  const latestOut = lastUsage ? Math.max(0, Number(lastUsage.output_tokens) || 0) : lastReq?.outputTokens || 0;

  const modelMeta = model ? modelsMap.get(model) : null;
  const maxTokens = modelContextWindow || modelMeta?.contextWindow || DEFAULT_CONTEXT_WINDOW;
  const usedTokens = latestRawIn + latestOut;
  const usedPercent = maxTokens > 0 ? Number(Math.min(100, (usedTokens / maxTokens) * 100).toFixed(1)) : null;

  const categories = buildContextCategories({ usedTokens, maxTokens, weights });

  const now = Date.now();
  const isRunning = Boolean(taskActive && now - st.mtimeMs < RUNNING_STALE_MS);

  const data = {
    threadId,
    model,
    shortModel: formatShortModel(modelMeta?.displayName || model),
    cwd,
    originator,
    startedAtMs: startedAtMs || st.birthtimeMs || st.mtimeMs,
    updatedAtMs,
    mtimeMs: st.mtimeMs,
    size: st.size,
    isRunning,
    awaitingApproval: isRunning && awaitingApproval,
    contextWindow: {
      usedTokens,
      maxTokens,
      usedPercent,
      inputTokens: latestFreshIn,
      cacheReadTokens: latestCachedIn,
      totalInputTokens: latestRawIn,
      compactions,
      categories
    },
    telemetry: {
      turnCount: Math.max(turnCount, 1),
      stepCount: requests.length || (lastTokenCountInfo ? 1 : 0),
      requestCount: requests.length,
      toolCount,
      totalTokens: totalFromRecords.totalTokens,
      inputTokens: totalFromRecords.inputTokens,
      rawInputTokens: totalFromRecords.rawInputTokens,
      cacheReadTokens: totalFromRecords.cacheReadTokens,
      outputTokens: totalFromRecords.outputTokens,
      thinkingTokens: totalFromRecords.thinkingTokens,
      cacheHitPercent,
      tps: avgTps,
      peakTps,
      latestTps,
      modelTimeMs: totalFromRecords.modelTimeMs,
      durationStats,
      models: telemetryModels,
      costUsd: totalFromRecords.costUsd,
      cacheSavedUsd: totalFromRecords.cacheSavedUsd
    },
    requests: requests.slice(-24),
    rateLimits: lastRateLimits
  };

  if (cache) {
    if (cache.size >= CACHE_LIMIT) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }
    cache.set(cacheKey, { mtimeMs: st.mtimeMs, size: st.size, data });
  }

  return data;
}

export function listUnreadThreads(codexDir = resolveCodexDir(), limit = 12) {
  const sqlitePath = join(codexDir, 'state_5.sqlite');
  if (!existsSync(sqlitePath)) return [];
  let db = null;
  try {
    db = new DatabaseSync(sqlitePath, { readOnly: true });
    const rows = db
      .prepare(
        `SELECT r.thread_id AS id, r.first_unread_turn, r.last_published_turn, t.title, t.model, t.updated_at
         FROM thread_read_receipts r
         JOIN threads t ON t.id = r.thread_id
         WHERE r.first_unread_turn IS NOT NULL AND length(r.first_unread_turn) > 0
         ORDER BY t.updated_at DESC
         LIMIT ?`
      )
      .all(Math.max(1, Number(limit) || 12));
    return rows.map(r => ({
      id: r.id,
      title: (r.title || r.id.slice(0, 8)).replace(/\s+/g, ' ').trim(),
      model: r.model || '',
      shortModel: formatShortModel(r.model || ''),
      updatedAtMs: toMs(r.updated_at) || 0,
      watermark: String(r.last_published_turn || r.first_unread_turn || r.updated_at || '')
    }));
  } catch {
    return [];
  } finally {
    try {
      db?.close();
    } catch {
      // Ignore
    }
  }
}

export function parseRolloutSummaryFast(filePath, modelsMap = new Map()) {
  const cleanPath = stripExtendedPath(filePath);
  if (!cleanPath || !existsSync(cleanPath)) return null;
  let st = null;
  try {
    st = statSync(cleanPath);
  } catch {
    return null;
  }

  let rawText = '';
  try {
    rawText = readFileSync(cleanPath, 'utf8');
  } catch {
    return null;
  }

  const lines = rawText.split(/\r?\n/);
  let model = '';
  let updatedAtMs = st.mtimeMs;
  let prevActivityMs = null;
  let requestCount = 0;
  let inputTokens = 0;
  let rawInputTokens = 0;
  let cacheReadTokens = 0;
  let outputTokens = 0;
  let thinkingTokens = 0;
  let totalTokens = 0;
  let costUsd = 0;
  let cacheSavedUsd = 0;
  let tpsOutSum = 0;
  let tpsDurSum = 0;
  let lastTokenCountInfo = null;
  let lastRateLimits = null;
  let modelContextWindow = null;
  let lastReqRawIn = 0;
  let lastReqOut = 0;
  const seenResp = new Set();
  const events = [];
  let cwd = '';
  let turnHasError = false;
  let lastUsageAtMs = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line) continue;
    const relevant =
      line.includes('"token_usage_record"') ||
      line.includes('"token_count"') ||
      line.includes('"turn_context"') ||
      line.includes('"session_meta"') ||
      line.includes('"task_started"') ||
      line.includes('"task_failed"') ||
      line.includes('"error"');
    if (!relevant) continue;

    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }
    const tsMs = toMs(obj.timestamp);
    if (tsMs) updatedAtMs = tsMs;

    if (obj.type === 'session_meta' && obj.payload) {
      if (obj.payload.model) model = obj.payload.model;
      if (obj.payload.cwd) cwd = stripExtendedPath(obj.payload.cwd);
    } else if (obj.type === 'turn_context' && obj.payload) {
      if (obj.payload.model) model = obj.payload.model;
      if (obj.payload.cwd) cwd = stripExtendedPath(obj.payload.cwd);
      if (tsMs) prevActivityMs = tsMs;
    } else if (obj.type === 'event_msg' && obj.payload) {
      const pt = obj.payload.type;
      if (pt === 'task_started') {
        turnHasError = false;
        if (tsMs) prevActivityMs = tsMs;
      } else if (pt === 'error' || (pt === 'task_failed' && !turnHasError)) {
        turnHasError = true;
        events.push({
          at: tsMs || updatedAtMs, model, cwd, status: 'error',
          error: String(obj.payload.message || obj.payload.error || pt).slice(0, 2000)
        });
      } else if (pt === 'token_count') {
        if (obj.payload.info) {
          lastTokenCountInfo = obj.payload.info;
          lastUsageAtMs = tsMs || updatedAtMs;
          if (Number(obj.payload.info.model_context_window) > 0) {
            modelContextWindow = Number(obj.payload.info.model_context_window);
          }
        }
        const rl = normalizeRateLimits(obj.payload.rate_limits, tsMs || updatedAtMs);
        if (rl) lastRateLimits = rl;
      }
    } else if (obj.type === 'token_usage_record' && obj.payload?.usage) {
      const respId = obj.payload.response_id || `idx-${requestCount}`;
      if (seenResp.has(respId)) continue;
      seenResp.add(respId);

      const u = obj.payload.usage;
      const inTok = Math.max(0, Number(u.input_tokens) || 0);
      const cachedIn = Math.min(inTok, Math.max(0, Number(u.cached_input_tokens) || 0));
      const freshIn = Math.max(0, inTok - cachedIn);
      const outTok = Math.max(0, Number(u.output_tokens) || 0);
      const reasonTok = Math.min(outTok, Math.max(0, Number(u.reasoning_output_tokens) || 0));
      const reqTotal = Number(u.total_tokens) > 0 ? Number(u.total_tokens) : inTok + outTok;

      let durMs = null;
      if (tsMs && prevActivityMs && tsMs > prevActivityMs) {
        const delta = tsMs - prevActivityMs;
        if (delta >= 200 && delta <= 180_000) durMs = delta;
      }
      if (tsMs) prevActivityMs = tsMs;

      if (durMs && outTok > 0) {
        tpsOutSum += outTok;
        tpsDurSum += durMs;
      }

      const reqModel = obj.payload.model || model || '';
      requestCount++;
      inputTokens += freshIn;
      rawInputTokens += inTok;
      cacheReadTokens += cachedIn;
      outputTokens += outTok;
      thinkingTokens += reasonTok;
      totalTokens += reqTotal;
      const requestCost = estimateUsageCostUsd(reqModel, {
        input_tokens: inTok,
        cached_input_tokens: cachedIn,
        output_tokens: outTok
      });
      const requestSavings = estimateCacheSavingsUsd(reqModel, {
        input_tokens: inTok,
        cached_input_tokens: cachedIn
      });
      costUsd += requestCost;
      cacheSavedUsd += requestSavings;
      events.push({
        at: tsMs || updatedAtMs, model: reqModel, cwd, status: 'recorded',
        input: inTok, cached: cachedIn, output: outTok, reasoning: reasonTok, tokens: reqTotal,
        cost: requestCost, saved: requestSavings, duration: durMs,
        ttft: Number(obj.payload.ttft_ms) || null
      });
      lastReqRawIn = inTok;
      lastReqOut = outTok;
    }
  }

  const fallbackTot = lastTokenCountInfo?.total_token_usage;
  if (requestCount === 0 && fallbackTot) {
    const rawIn = Math.max(0, Number(fallbackTot.input_tokens) || 0);
    const cached = Math.min(rawIn, Math.max(0, Number(fallbackTot.cached_input_tokens) || 0));
    const out = Math.max(0, Number(fallbackTot.output_tokens) || 0);
    const reason = Math.min(out, Math.max(0, Number(fallbackTot.reasoning_output_tokens) || 0));
    rawInputTokens = rawIn;
    cacheReadTokens = cached;
    inputTokens = Math.max(0, rawIn - cached);
    outputTokens = out;
    thinkingTokens = reason;
    totalTokens = Number(fallbackTot.total_tokens) || rawIn + out;
    costUsd = estimateUsageCostUsd(model, fallbackTot);
    cacheSavedUsd = estimateCacheSavingsUsd(model, fallbackTot);
    events.push({
      at: lastUsageAtMs || updatedAtMs, model, cwd, status: 'aggregate',
      input: rawIn, cached, output: out, reasoning: reason, tokens: totalTokens,
      cost: costUsd, saved: cacheSavedUsd
    });
  }

  const lastUsage = lastTokenCountInfo?.last_token_usage;
  const latestRawIn = lastUsage ? Math.max(0, Number(lastUsage.input_tokens) || 0) : lastReqRawIn;
  const latestOut = lastUsage ? Math.max(0, Number(lastUsage.output_tokens) || 0) : lastReqOut;
  const modelMeta = model ? modelsMap.get(model) : null;
  const maxTokens = modelContextWindow || modelMeta?.contextWindow || DEFAULT_CONTEXT_WINDOW;
  const usedTokens = latestRawIn + latestOut;
  const usedPercent = maxTokens > 0 ? Number(Math.min(100, (usedTokens / maxTokens) * 100).toFixed(1)) : null;

  return {
    mtimeMs: st.mtimeMs,
    size: st.size,
    model,
    shortModel: formatShortModel(modelMeta?.displayName || model),
    updatedAtMs,
    requestCount,
    totalTokens,
    inputTokens,
    rawInputTokens,
    cacheReadTokens,
    outputTokens,
    thinkingTokens,
    costUsd,
    cacheSavedUsd,
    tpsOutSum,
    tpsDurSum,
    usedPercent,
    rateLimits: lastRateLimits,
    events
  };
}

export function createCodexDataService(codexDir = resolveCodexDir(), { cacheFile } = {}) {
  const rolloutCache = new Map();
  const diskCachePath = cacheFile === null ? '' : (cacheFile || join(resolveDataDir(), 'rollout-cache.json'));
  const diskCache = new Map();
  let diskCacheLoaded = false;
  const prevRunningIds = new Set();
  const completedSinceBoot = new Map();
  let modelsCache = { at: 0, map: new Map() };
  let dashboardCache = { at: 0, data: null };

  function ensureDiskCacheLoaded() {
    if (diskCacheLoaded) return;
    diskCacheLoaded = true;
    if (!diskCachePath || !existsSync(diskCachePath)) return;
    try {
      const parsed = JSON.parse(readFileSync(diskCachePath, 'utf8'));
      const entries = parsed?.version === 3 ? parsed?.entries : null;
      if (entries && typeof entries === 'object') {
        for (const [k, v] of Object.entries(entries)) {
          if (v && Number.isFinite(v.mtimeMs) && Number.isFinite(v.size)) {
            diskCache.set(k, v);
          }
        }
      }
    } catch {
      // Ignore corrupt cache
    }
  }

  function saveDiskCache() {
    if (!diskCachePath) return;
    try {
      mkdirSync(dirname(diskCachePath), { recursive: true });
      const entries = {};
      for (const [k, v] of diskCache.entries()) {
        entries[k] = v;
      }
      const tmp = `${diskCachePath}.${process.pid}.${Date.now()}.tmp`;
      writeFileSync(tmp, JSON.stringify({ version: 3, entries }), 'utf8');
      renameSync(tmp, diskCachePath);
    } catch {
      // Ignore disk cache write failures
    }
  }

  function getModelsMap() {
    const now = Date.now();
    if (now - modelsCache.at > 30_000 || modelsCache.map.size === 0) {
      modelsCache = { at: now, map: loadModelsCache(codexDir) };
    }
    return modelsCache.map;
  }

  function pickNewerRateLimits(a, b) {
    if (!a) return b || null;
    if (!b) return a || null;
    return (Number(b.updatedAtMs) || 0) > (Number(a.updatedAtMs) || 0) ? b : a;
  }

  function getThreadSnapshot(requestedThreadId = '') {
    const modelsMap = getModelsMap();
    const threads = listThreads(codexDir);
    let target = null;
    if (requestedThreadId) {
      target = threads.find(t => t.id === requestedThreadId) || null;
    }
    if (!target && threads.length > 0) {
      target = threads[0];
    }

    const parsed = target?.rolloutPath ? parseRolloutFile(target.rolloutPath, modelsMap, rolloutCache) : null;
    let rateLimits = parsed?.rateLimits || null;

    // Check recent 20 threads for active running beams, latest global rateLimits & completed transitions
    const runningThreads = [];
    const currentRunningIds = new Set();
    for (const t of threads.slice(0, 20)) {
      if (!t.rolloutPath) continue;
      const p = parseRolloutFile(t.rolloutPath, modelsMap, rolloutCache);
      if (p?.rateLimits) {
        rateLimits = pickNewerRateLimits(rateLimits, p.rateLimits);
      }
      if (p?.isRunning) {
        currentRunningIds.add(t.id);
        runningThreads.push({
          id: t.id,
          title: t.title,
          model: p.model || t.model || '',
          shortModel: p.shortModel || formatShortModel(t.model || ''),
          awaitingApproval: p.awaitingApproval,
          updatedAtMs: p.updatedAtMs || t.updatedAtMs || 0
        });
      }
    }

    for (const prevId of prevRunningIds) {
      if (!currentRunningIds.has(prevId)) {
        const matched = threads.find(t => t.id === prevId);
        if (matched) {
          completedSinceBoot.set(prevId, {
            id: matched.id,
            title: matched.title,
            model: matched.model || '',
            shortModel: formatShortModel(matched.model || ''),
            updatedAtMs: matched.updatedAtMs || Date.now(),
            watermark: `done:${matched.updatedAtMs || Date.now()}`
          });
        }
      }
    }
    prevRunningIds.clear();
    for (const id of currentRunningIds) prevRunningIds.add(id);

    const unreadMap = new Map();
    for (const u of listUnreadThreads(codexDir, 12)) {
      if (!currentRunningIds.has(u.id)) unreadMap.set(u.id, u);
    }
    for (const [id, u] of completedSinceBoot.entries()) {
      if (!currentRunningIds.has(id) && !unreadMap.has(id)) {
        unreadMap.set(id, u);
      }
    }
    const unreadThreads = [...unreadMap.values()]
      .sort((a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0))
      .slice(0, 10);

    const reqs = parsed?.requests || [];
    const lastReq = reqs.length ? reqs[reqs.length - 1] : null;
    const latestTurnStats = parsed
      ? {
          totalTokens: parsed.telemetry.totalTokens || 0,
          latestTokens: lastReq ? lastReq.totalTokens : 0,
          cacheHitPercent: parsed.telemetry.cacheHitPercent,
          tps: parsed.telemetry.latestTps ?? parsed.telemetry.tps,
          costUsd: parsed.telemetry.costUsd || 0,
          durationMs: lastReq?.durationMs || parsed.telemetry.modelTimeMs || 0
        }
      : null;

    return {
      threadId: target?.id || requestedThreadId || '',
      title: target?.title || '',
      model: parsed?.model || target?.model || '',
      shortModel: parsed?.shortModel || formatShortModel(target?.model || ''),
      cwd: parsed?.cwd || target?.cwd || '',
      updatedAtMs: parsed?.updatedAtMs || target?.updatedAtMs || 0,
      isRunning: Boolean(parsed?.isRunning),
      awaitingApproval: Boolean(parsed?.awaitingApproval),
      contextWindow: parsed?.contextWindow || {
        usedTokens: 0,
        maxTokens: DEFAULT_CONTEXT_WINDOW,
        usedPercent: 0,
        inputTokens: 0,
        cacheReadTokens: 0,
        totalInputTokens: 0,
        compactions: 0,
        categories: [{ key: 'free', label: 'Free space', tokens: DEFAULT_CONTEXT_WINDOW, percent: 100 }]
      },
      telemetry: parsed?.telemetry || {
        turnCount: 0,
        stepCount: 0,
        requestCount: 0,
        toolCount: 0,
        totalTokens: target?.tokensUsed || 0,
        inputTokens: 0,
        rawInputTokens: 0,
        cacheReadTokens: 0,
        outputTokens: 0,
        thinkingTokens: 0,
        cacheHitPercent: null,
        tps: null,
        peakTps: null,
        latestTps: null,
        modelTimeMs: 0,
        costUsd: 0
      },
      requests: reqs,
      rateLimits,
      runningThreads,
      unreadThreads,
      latestTurnStats
    };
  }

  function getDashboardSummary({ force = false, usage } = {}) {
    const now = Date.now();
    if (!force && dashboardCache.data && now - dashboardCache.at < 30_000) {
      const { data, events } = dashboardCache;
      return usage ? { ...data, usage: buildUsageOverview(events, data.rateLimits, usage, now) } : data;
    }

    ensureDiskCacheLoaded();
    const modelsMap = getModelsMap();
    const threads = listThreads(codexDir);
    const dailyMap = new Map();
    const modelMap = new Map();
    let sessionsCount = 0;
    let totalRequests = 0;
    let totalTokens = 0;
    let inputTokens = 0;
    let rawInputTokens = 0;
    let cachedInputTokens = 0;
    let outputTokens = 0;
    let thinkingTokens = 0;
    let costUsd = 0;
    let cacheSavedUsd = 0;
    let tpsOutSum = 0;
    let tpsDurSum = 0;
    let latestRateLimits = null;
    let cacheDirty = false;
    const recentSessions = [];
    const events = [];

    for (const t of threads) {
      if (!t.rolloutPath) continue;
      const cleanPath = stripExtendedPath(t.rolloutPath);
      if (!cleanPath) continue;

      let st = null;
      try {
        st = statSync(cleanPath);
      } catch {
        continue;
      }

      let s = null;
      const cached = diskCache.get(cleanPath);
      if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) {
        s = cached;
      } else {
        s = parseRolloutSummaryFast(cleanPath, modelsMap);
        if (!s) continue;
        diskCache.set(cleanPath, s);
        cacheDirty = true;
      }

      sessionsCount++;
      latestRateLimits = pickNewerRateLimits(latestRateLimits, s.rateLimits);
      for (const event of s.events) {
        events.push({
          ...event, model: event.model || t.model || 'unknown', cwd: event.cwd || t.cwd,
          thread: t.id, title: t.title
        });
      }

      totalRequests += s.requestCount;
      totalTokens += s.totalTokens;
      inputTokens += s.inputTokens;
      rawInputTokens += s.rawInputTokens;
      cachedInputTokens += s.cacheReadTokens;
      outputTokens += s.outputTokens;
      thinkingTokens += s.thinkingTokens;
      costUsd += s.costUsd;
      cacheSavedUsd += s.cacheSavedUsd || 0;
      tpsOutSum += s.tpsOutSum;
      tpsDurSum += s.tpsDurSum;

      const dayKey = localDateKey(s.updatedAtMs || t.updatedAtMs || now);
      const dayEntry = dailyMap.get(dayKey) || { date: dayKey, tokens: 0, requests: 0, costUsd: 0 };
      dayEntry.tokens += s.totalTokens;
      dayEntry.requests += s.requestCount;
      dayEntry.costUsd += s.costUsd;
      dailyMap.set(dayKey, dayEntry);

      const mKey = s.model || t.model || 'unknown';
      const mEntry = modelMap.get(mKey) || {
        model: mKey,
        shortModel: s.shortModel || formatShortModel(mKey) || 'Unknown',
        sessions: 0,
        requests: 0,
        totalTokens: 0,
        inputTokens: 0,
        rawInputTokens: 0,
        cachedInputTokens: 0,
        outputTokens: 0,
        thinkingTokens: 0,
        costUsd: 0,
        cacheSavedUsd: 0,
        outSum: 0,
        durSum: 0
      };
      mEntry.sessions += 1;
      mEntry.requests += s.requestCount;
      mEntry.totalTokens += s.totalTokens;
      mEntry.inputTokens += s.inputTokens;
      mEntry.rawInputTokens += s.rawInputTokens;
      mEntry.cachedInputTokens += s.cacheReadTokens;
      mEntry.outputTokens += s.outputTokens;
      mEntry.thinkingTokens += s.thinkingTokens;
      mEntry.costUsd += s.costUsd;
      mEntry.cacheSavedUsd += s.cacheSavedUsd || 0;
      mEntry.outSum += s.tpsOutSum;
      mEntry.durSum += s.tpsDurSum;
      modelMap.set(mKey, mEntry);

      if (recentSessions.length < 20) {
        recentSessions.push({
          id: t.id,
          title: t.title,
          model: s.shortModel || s.model || t.model,
          totalTokens: s.totalTokens,
          usedPercent: s.usedPercent,
          costUsd: s.costUsd,
          updatedAtMs: s.updatedAtMs || t.updatedAtMs,
          isRunning: false
        });
      }
    }

    if (cacheDirty) {
      saveDiskCache();
    }

    // Build 53 weeks (371 days) aligned to end today
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const maxDayTokens = Math.max(1, ...[...dailyMap.values()].map(d => d.tokens));
    const heatmap = [];
    for (let offset = 370; offset >= 0; offset--) {
      const d = new Date(today.getTime() - offset * 86_400_000);
      const key = localDateKey(d.getTime());
      const entry = dailyMap.get(key) || { date: key, tokens: 0, requests: 0, costUsd: 0 };
      let level = 0;
      if (entry.tokens > 0) {
        const ratio = entry.tokens / maxDayTokens;
        level = ratio > 0.65 ? 4 : ratio > 0.35 ? 3 : ratio > 0.12 ? 2 : 1;
      }
      heatmap.push({ ...entry, level });
    }

    const models = [...modelMap.values()]
      .sort((a, b) => b.totalTokens - a.totalTokens)
      .map(m => ({
        model: m.model,
        shortModel: m.shortModel,
        sessions: m.sessions,
        requests: m.requests,
        totalTokens: m.totalTokens,
        inputTokens: m.inputTokens,
        cachedInputTokens: m.cachedInputTokens,
        outputTokens: m.outputTokens,
        thinkingTokens: m.thinkingTokens,
        sharePercent: totalTokens > 0 ? Number(((m.totalTokens / totalTokens) * 100).toFixed(1)) : 0,
        costSharePercent: costUsd > 0 ? Number(((m.costUsd / costUsd) * 100).toFixed(1)) : 0,
        cacheHitPercent:
          m.rawInputTokens > 0 ? Number(((m.cachedInputTokens / m.rawInputTokens) * 100).toFixed(1)) : null,
        avgTps: m.durSum > 0 ? Number(((m.outSum * 1000) / m.durSum).toFixed(1)) : null,
        costUsd: m.costUsd,
        cacheSavedUsd: m.cacheSavedUsd
      }));

    const result = {
      codexDir,
      totals: {
        sessions: sessionsCount,
        requests: totalRequests,
        totalTokens,
        inputTokens,
        cachedInputTokens,
        outputTokens,
        thinkingTokens,
        cacheHitPercent: rawInputTokens > 0 ? Number(((cachedInputTokens / rawInputTokens) * 100).toFixed(1)) : null,
        costUsd,
        cacheSavedUsd,
        avgTps: tpsDurSum > 0 ? Number(((tpsOutSum * 1000) / tpsDurSum).toFixed(1)) : null
      },
      heatmap,
      models,
      recentSessions,
      rateLimits: latestRateLimits,
      pricingTable: getPricingTable()
    };

    events.sort((a, b) => a.at - b.at);
    dashboardCache = { at: now, data: result, events };
    return usage ? { ...result, usage: buildUsageOverview(events, latestRateLimits, usage, now) } : result;
  }

  return {
    codexDir,
    getThreadSnapshot,
    getDashboardSummary,
    listThreads: () => listThreads(codexDir)
  };
}
