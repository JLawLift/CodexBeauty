import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

export const DEFAULT_SETTINGS = Object.freeze({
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
  wallpaperPaths: Object.freeze([]),
  wallpaperActivePath: '',
  wallpaperOpacity: 32,
  wallpaperBlur: 0,
  wallpaperFit: 'cover'
});

const ENUMS = {
  language: ['en', 'zh-CN'],
  userBubbleTintPreset: ['accent', 'blue', 'emerald', 'violet', 'amber', 'rose', 'custom'],
  composerWorkingBeamPalette: ['gemini', 'aurora', 'colorful', 'neon', 'accent', 'quota'],
  composerQuotaHaloWindow: ['auto', '5h', 'weekly'],
  composerQuotaHaloTone: ['semantic', 'monochrome'],
  composerQuotaWindow: ['dual', 'auto', '5h', 'weekly'],
  sidebarRunningBeamStyle: ['sweep', 'inner-pulse', 'outer-pulse'],
  sidebarRunningBeamPalette: ['sync', 'gemini', 'aurora', 'colorful', 'neon', 'accent', 'quota'],
  uiFontWeight: ['default', '400', '500'],
  numberUnit: ['intl', 'zh'],
  currency: ['USD', 'CNY', 'EUR', 'JPY', 'HKD', 'TWD', 'GBP'],
  themePreset: ['default', 'warm-paper', 'morandi', 'pixel-mascots'],
  wallpaperFit: ['cover', 'contain']
};

const CUSTOM_CSS_MAX_BYTES = 256 * 1024;

export function resolveDataDir(customDir) {
  return customDir || process.env.CODEX_BEAUTY_DATA_DIR || join(homedir(), '.codex-beauty');
}

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function sanitizeWallpaperPaths(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  const isWin = process.platform === 'win32';
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.replace(/\0/g, '').trim();
    if (!clean || clean.length > 512) continue;
    const key = isWin ? clean.toLowerCase() : clean;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 24) break;
  }
  return out;
}

function cloneSettings(s) {
  return {
    ...s,
    wallpaperPaths: [...(s.wallpaperPaths || [])]
  };
}

export function sanitizeSettings(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  const out = cloneSettings(DEFAULT_SETTINGS);
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (typeof DEFAULT_SETTINGS[key] === 'boolean' && typeof input[key] === 'boolean') {
      out[key] = input[key];
    } else if (ENUMS[key] && ENUMS[key].includes(input[key])) {
      out[key] = input[key];
    }
  }
  if (typeof input.userBubbleTintColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(input.userBubbleTintColor.trim())) {
    out.userBubbleTintColor = input.userBubbleTintColor.trim();
  }
  const cleanFont = v => (typeof v === 'string' ? v.replace(/[;{}<>]/g, '').trim().slice(0, 120) : '');
  if (typeof input.uiFontFamily === 'string') out.uiFontFamily = cleanFont(input.uiFontFamily);
  if (typeof input.codeFontFamily === 'string') out.codeFontFamily = cleanFont(input.codeFontFamily);
  out.userBubbleTintStrength = clampInt(input.userBubbleTintStrength, 10, 100, DEFAULT_SETTINGS.userBubbleTintStrength);
  out.composerWorkingBeamSpeed = clampInt(input.composerWorkingBeamSpeed, 25, 200, DEFAULT_SETTINGS.composerWorkingBeamSpeed);
  out.sidebarRunningBeamSpeed = clampInt(input.sidebarRunningBeamSpeed, 25, 200, DEFAULT_SETTINGS.sidebarRunningBeamSpeed);
  out.wallpaperPaths = sanitizeWallpaperPaths(input.wallpaperPaths);
  const rawActive = typeof input.wallpaperActivePath === 'string' ? input.wallpaperActivePath.replace(/\0/g, '').trim() : '';
  if (rawActive) {
    const isWin = process.platform === 'win32';
    const matchKey = isWin ? rawActive.toLowerCase() : rawActive;
    const matched = out.wallpaperPaths.find(p => (isWin ? p.toLowerCase() : p) === matchKey);
    out.wallpaperActivePath = matched || '';
  } else {
    out.wallpaperActivePath = '';
  }
  out.wallpaperOpacity = clampInt(input.wallpaperOpacity, 10, 100, DEFAULT_SETTINGS.wallpaperOpacity);
  out.wallpaperBlur = clampInt(input.wallpaperBlur, 0, 24, DEFAULT_SETTINGS.wallpaperBlur);
  return out;
}

function atomicWrite(filePath, content) {
  mkdirSync(dirname(filePath), { recursive: true });
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmp, content, 'utf8');
  renameSync(tmp, filePath);
}

export function createSettingsStore(dataDir = resolveDataDir()) {
  const settingsPath = join(dataDir, 'settings.json');
  const customCssPath = join(dataDir, 'custom.css');

  let cached = null;

  function load() {
    try {
      if (existsSync(settingsPath)) {
        const raw = JSON.parse(readFileSync(settingsPath, 'utf8'));
        cached = sanitizeSettings(raw);
        return cloneSettings(cached);
      }
    } catch {
      // Fallback to defaults if corrupted
    }
    cached = cloneSettings(DEFAULT_SETTINGS);
    return cloneSettings(cached);
  }

  function get() {
    return cached ? cloneSettings(cached) : load();
  }

  function update(patch) {
    const next = sanitizeSettings({ ...get(), ...(patch && typeof patch === 'object' ? patch : {}) });
    cached = next;
    atomicWrite(settingsPath, `${JSON.stringify(next, null, 2)}\n`);
    return cloneSettings(next);
  }

  function reset() {
    cached = cloneSettings(DEFAULT_SETTINGS);
    atomicWrite(settingsPath, `${JSON.stringify(cached, null, 2)}\n`);
    return cloneSettings(cached);
  }

  function loadCustomCss() {
    try {
      if (!existsSync(customCssPath)) return '';
      const raw = readFileSync(customCssPath, 'utf8');
      return Buffer.byteLength(raw, 'utf8') <= CUSTOM_CSS_MAX_BYTES ? raw : raw.slice(0, CUSTOM_CSS_MAX_BYTES);
    } catch {
      return '';
    }
  }

  function saveCustomCss(css) {
    const text = typeof css === 'string' ? css : '';
    if (Buffer.byteLength(text, 'utf8') > CUSTOM_CSS_MAX_BYTES) {
      throw new Error('Custom CSS exceeds 256KB limit.');
    }
    atomicWrite(customCssPath, text);
    return text;
  }

  return {
    dataDir,
    settingsPath,
    customCssPath,
    get,
    update,
    reset,
    loadCustomCss,
    saveCustomCss
  };
}
