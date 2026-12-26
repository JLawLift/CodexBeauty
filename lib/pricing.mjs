/**
 * Reference pricing (USD per 1M tokens) and formatting helpers for OpenAI / Codex models.
 */

const MODEL_RATES = [
  { label: 'GPT-6', match: /^gpt-6/i, input: 2.5, cachedInput: 0.25, output: 10.0 },
  { label: 'GPT-5.3 Codex Mini', match: /^gpt-5\.?3?-?codex-mini/i, input: 0.5, cachedInput: 0.05, output: 2.0 },
  { label: 'GPT-5.3 Codex', match: /^gpt-5\.?3?-?codex/i, input: 1.75, cachedInput: 0.175, output: 14.0 },
  { label: 'GPT-5.2 Pro', match: /^gpt-5\.?2-?pro/i, input: 15.0, cachedInput: 1.5, output: 60.0 },
  { label: 'GPT-5 Mini', match: /^gpt-5.*mini/i, input: 0.25, cachedInput: 0.025, output: 2.0 },
  { label: 'GPT-5 Nano', match: /^gpt-5.*nano/i, input: 0.05, cachedInput: 0.005, output: 0.4 },
  { label: 'GPT-5', match: /^gpt-5/i, input: 1.25, cachedInput: 0.125, output: 10.0 },
  { label: 'o4-mini', match: /^o4-mini/i, input: 1.1, cachedInput: 0.275, output: 4.4 },
  { label: 'o3-pro', match: /^o3-pro/i, input: 20.0, cachedInput: 2.0, output: 80.0 },
  { label: 'o3-mini', match: /^o3-mini/i, input: 1.1, cachedInput: 0.55, output: 4.4 },
  { label: 'o3', match: /^o3/i, input: 2.0, cachedInput: 0.5, output: 8.0 },
  { label: 'Codex Mini', match: /^codex-mini/i, input: 1.5, cachedInput: 0.375, output: 6.0 },
  { label: 'GPT-4.1 Mini', match: /^gpt-4\.1-mini/i, input: 0.4, cachedInput: 0.1, output: 1.6 },
  { label: 'GPT-4.1', match: /^gpt-4\.1/i, input: 2.0, cachedInput: 0.5, output: 8.0 }
];

const DEFAULT_RATE = { input: 2.5, cachedInput: 0.25, output: 10.0 };

export const CURRENCY_META = {
  USD: { symbol: '$', rate: 1, decimals: 2 },
  CNY: { symbol: '¥', rate: 7.25, decimals: 2 },
  EUR: { symbol: '€', rate: 0.92, decimals: 2 },
  JPY: { symbol: '¥', rate: 154, decimals: 0 },
  HKD: { symbol: 'HK$', rate: 7.78, decimals: 2 },
  TWD: { symbol: 'NT$', rate: 32.5, decimals: 1 },
  GBP: { symbol: '£', rate: 0.79, decimals: 2 }
};

export function getPricingTable() {
  return MODEL_RATES.map(r => ({
    label: r.label,
    input: r.input,
    cachedInput: r.cachedInput,
    output: r.output,
    cacheDiscountPercent: r.input > 0 ? Math.round((1 - r.cachedInput / r.input) * 100) : 0
  }));
}

export function resolveModelRate(model) {
  const name = typeof model === 'string' ? model.trim() : '';
  if (!name) return DEFAULT_RATE;
  for (const entry of MODEL_RATES) {
    if (entry.match.test(name)) return entry;
  }
  return DEFAULT_RATE;
}

/**
 * In OpenAI Responses / Codex accounting, `cached_input_tokens` is a subset of `input_tokens`,
 * and `reasoning_output_tokens` is a subset of `output_tokens`.
 */
export function estimateUsageCostUsd(model, usage) {
  if (!usage || typeof usage !== 'object') return 0;
  const rate = resolveModelRate(model);
  const totalIn = Math.max(0, Number(usage.input_tokens ?? usage.inputTokens) || 0);
  const cachedIn = Math.min(totalIn, Math.max(0, Number(usage.cached_input_tokens ?? usage.cachedInputTokens) || 0));
  const freshIn = Math.max(0, totalIn - cachedIn);
  const out = Math.max(0, Number(usage.output_tokens ?? usage.outputTokens) || 0);
  return (freshIn * rate.input + cachedIn * rate.cachedInput + out * rate.output) / 1_000_000;
}

export function estimateCacheSavingsUsd(model, usage) {
  if (!usage || typeof usage !== 'object') return 0;
  const rate = resolveModelRate(model);
  const totalIn = Math.max(0, Number(usage.input_tokens ?? usage.inputTokens) || 0);
  const cachedIn = Math.min(totalIn, Math.max(0, Number(usage.cached_input_tokens ?? usage.cachedInputTokens) || 0));
  return Math.max(0, (cachedIn * (rate.input - rate.cachedInput)) / 1_000_000);
}

export function formatTokens(value, unit = 'intl') {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return '-';
  if (n === 0) return '0';
  if (unit === 'zh') {
    if (n >= 1e8) return `${(n / 1e8).toFixed(2)}亿`;
    if (n >= 1e4) return `${(n / 1e4).toFixed(n >= 1e6 ? 0 : 1)}万`;
    if (n >= 1000) return `${(n / 1000).toFixed(1)}K`;
    return String(Math.round(n));
  }
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e8 ? 1 : 2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}K`;
  return String(Math.round(n));
}

export function formatMoney(usd, currency = 'USD') {
  const n = Number(usd);
  if (!Number.isFinite(n)) return '-';
  const meta = CURRENCY_META[currency] || CURRENCY_META.USD;
  const val = n * meta.rate;
  if (val > 0 && val < 0.01 && meta.decimals >= 2) {
    return `${meta.symbol}${val.toFixed(4)}`;
  }
  return `${meta.symbol}${val.toFixed(meta.decimals)}`;
}

export function formatDuration(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n < 0) return '-';
  if (n < 1000) return `${Math.round(n)}ms`;
  const sec = n / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m}m ${s}s`;
}
