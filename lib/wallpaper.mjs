import { execFile } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, normalize } from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export const SUPPORTED_WALLPAPER_EXTS = Object.freeze([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.bmp',
  '.avif',
  '.svg'
]);

const MIME_MAP = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml'
};

const RASTER_RESIZABLE_EXTS = new Set(['.png', '.jpg', '.jpeg', '.bmp', '.gif']);
const MAX_WALLPAPER_BYTES = 20 * 1024 * 1024;
const THUMB_RESIZE_THRESHOLD_BYTES = 1.5 * 1024 * 1024;
const CACHE_LIMIT = 48;

export function normalizeWallpaperPath(filePath) {
  if (typeof filePath !== 'string') return '';
  let clean = filePath.replace(/\0/g, '').trim();
  if (
    (clean.startsWith('"') && clean.endsWith('"')) ||
    (clean.startsWith("'") && clean.endsWith("'"))
  ) {
    clean = clean.slice(1, -1).trim();
  }
  if (!clean || clean.length > 512) return '';
  return normalize(clean);
}

export function isSupportedWallpaperPath(filePath) {
  const clean = normalizeWallpaperPath(filePath);
  if (!clean) return false;
  return SUPPORTED_WALLPAPER_EXTS.includes(extname(clean).toLowerCase());
}

async function generateWindowsThumbnailDataUrl(filePath) {
  const psScript = [
    '$ErrorActionPreference = "Stop"',
    'Add-Type -AssemblyName System.Drawing',
    `$srcPath = '${filePath.replace(/'/g, "''")}'`,
    '$img = [System.Drawing.Image]::FromFile($srcPath)',
    'try {',
    '  $maxDim = 480',
    '  $scale = [Math]::Min($maxDim / [Math]::Max(1, $img.Width), $maxDim / [Math]::Max(1, $img.Height))',
    '  if ($scale -gt 1) { $scale = 1 }',
    '  $w = [Math]::Max(1, [int][Math]::Round($img.Width * $scale))',
    '  $h = [Math]::Max(1, [int][Math]::Round($img.Height * $scale))',
    '  $bmp = New-Object System.Drawing.Bitmap($w, $h)',
    '  $g = [System.Drawing.Graphics]::FromImage($bmp)',
    '  try {',
    '    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic',
    '    $g.DrawImage($img, 0, 0, $w, $h)',
    '  } finally { $g.Dispose() }',
    '  $ms = New-Object System.IO.MemoryStream',
    '  try {',
    '    $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" } | Select-Object -First 1',
    '    $ep = New-Object System.Drawing.Imaging.EncoderParameters(1)',
    '    $ep.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]82)',
    '    $bmp.Save($ms, $codec, $ep)',
    '    [Console]::Out.Write([Convert]::ToBase64String($ms.ToArray()))',
    '  } finally { $ms.Dispose(); $bmp.Dispose() }',
    '} finally { $img.Dispose() }'
  ].join('\n');

  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-NonInteractive', '-Command', psScript],
    { timeout: 15_000, maxBuffer: 8 * 1024 * 1024, windowsHide: true }
  );
  const b64 = String(stdout || '').trim();
  if (!b64) return null;
  return `data:image/jpeg;base64,${b64}`;
}

async function pickWallpapersWindows() {
  const psScript = [
    '$ErrorActionPreference = "Stop"',
    '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
    'Add-Type -AssemblyName System.Windows.Forms',
    'Add-Type -AssemblyName System.Drawing',
    '[System.Windows.Forms.Application]::EnableVisualStyles()',
    'Add-Type -TypeDefinition @"',
    'using System;',
    'using System.Runtime.InteropServices;',
    'public static class CbWin32Focus {',
    '  public static readonly IntPtr HWND_TOPMOST = new IntPtr(-1);',
    '  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr hWndInsertAfter, int X, int Y, int cx, int cy, uint uFlags);',
    '  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hWnd);',
    '}',
    '"@',
    '$owner = New-Object System.Windows.Forms.Form',
    "$owner.Text = 'Select Wallpaper Image(s)'",
    '$owner.TopMost = $true',
    '$owner.ShowInTaskbar = $true',
    '$owner.Opacity = 0',
    '$owner.StartPosition = [System.Windows.Forms.FormStartPosition]::CenterScreen',
    '$owner.Size = New-Object System.Drawing.Size(1, 1)',
    '$dlg = New-Object System.Windows.Forms.OpenFileDialog',
    '$dlg.Multiselect = $true',
    '$dlg.CheckFileExists = $true',
    "$dlg.Title = 'Select Wallpaper Image(s)'",
    "$dlg.Filter = 'Image Files|*.png;*.jpg;*.jpeg;*.webp;*.gif;*.bmp;*.avif;*.svg|All Files|*.*'",
    'try {',
    '  $owner.Show()',
    '  [System.Windows.Forms.Application]::DoEvents()',
    '  $owner.Activate()',
    '  try {',
    '    [void][CbWin32Focus]::SetWindowPos($owner.Handle, [CbWin32Focus]::HWND_TOPMOST, 0, 0, 0, 0, 0x0003)',
    '    [void][CbWin32Focus]::SetForegroundWindow($owner.Handle)',
    '  } catch {}',
    '  $res = $dlg.ShowDialog($owner)',
    '  if ($res -eq [System.Windows.Forms.DialogResult]::OK) {',
    '    ConvertTo-Json -InputObject @($dlg.FileNames) -Compress',
    '  } else {',
    "    Write-Output '[]'",
    '  }',
    '} finally {',
    '  $dlg.Dispose()',
    '  $owner.Close()',
    '  $owner.Dispose()',
    '}'
  ].join('\n');

  const encoded = Buffer.from(psScript, 'utf16le').toString('base64');
  const { stdout } = await execFileAsync(
    'powershell.exe',
    ['-NoProfile', '-STA', '-EncodedCommand', encoded],
    { timeout: 300_000, maxBuffer: 4 * 1024 * 1024, windowsHide: true }
  );
  const parsed = JSON.parse(String(stdout || '[]').trim() || '[]');
  return Array.isArray(parsed) ? parsed : typeof parsed === 'string' ? [parsed] : [];
}

async function pickWallpapersMac() {
  const script =
    'set chosen to choose file with prompt "Select Wallpaper Image(s)" of type {"public.image"} with multiple selections allowed\n' +
    'set out to {}\n' +
    'repeat with f in chosen\n' +
    '  set end of out to POSIX path of f\n' +
    'end repeat\n' +
    'set AppleScript\'s text item delimiters to "\\n"\n' +
    'return out as text';
  try {
    const { stdout } = await execFileAsync('osascript', ['-e', script], { timeout: 300_000 });
    return String(stdout || '')
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean);
  } catch (err) {
    if (String(err?.message || '').includes('User canceled')) return [];
    throw err;
  }
}

async function pickWallpapersLinux() {
  try {
    const { stdout } = await execFileAsync(
      'zenity',
      [
        '--file-selection',
        '--multiple',
        '--separator=\n',
        '--title=Select Wallpaper Image(s)',
        '--file-filter=Image Files | *.png *.jpg *.jpeg *.webp *.gif *.bmp *.avif *.svg'
      ],
      { timeout: 300_000 }
    );
    return String(stdout || '')
      .split(/\r?\n/)
      .map(s => s.trim())
      .filter(Boolean);
  } catch (err) {
    if (err?.code === 1) return [];
    throw err;
  }
}

export function createWallpaperService() {
  const cache = new Map();

  function setCache(key, entry) {
    if (cache.has(key)) cache.delete(key);
    if (cache.size >= CACHE_LIMIT) {
      const oldest = cache.keys().next().value;
      if (oldest) cache.delete(oldest);
    }
    cache.set(key, entry);
  }

  function validateWallpaperPath(filePath) {
    const clean = normalizeWallpaperPath(filePath);
    const name = clean ? basename(clean) : '';
    if (!clean) {
      return { ok: false, path: '', name: '', exists: false, size: 0, error: 'Invalid path' };
    }
    if (!isSupportedWallpaperPath(clean)) {
      return { ok: false, path: clean, name, exists: existsSync(clean), size: 0, error: 'Unsupported image format' };
    }
    if (!existsSync(clean)) {
      return { ok: false, path: clean, name, exists: false, size: 0, error: 'File not found' };
    }
    let st = null;
    try {
      st = statSync(clean);
    } catch {
      return { ok: false, path: clean, name, exists: false, size: 0, error: 'Cannot access file' };
    }
    if (!st.isFile()) {
      return { ok: false, path: clean, name, exists: false, size: 0, error: 'Path is not a file' };
    }
    if (st.size > MAX_WALLPAPER_BYTES) {
      return { ok: false, path: clean, name, exists: true, size: st.size, error: 'Image exceeds 20MB limit' };
    }
    return { ok: true, path: clean, name, exists: true, size: st.size, mtimeMs: st.mtimeMs, error: '' };
  }

  async function loadWallpaperDataUrl(filePath, { thumbnail = false } = {}) {
    const check = validateWallpaperPath(filePath);
    if (!check.ok) {
      return {
        ok: false,
        path: check.path,
        name: check.name,
        exists: check.exists,
        size: check.size,
        error: check.error
      };
    }

    const isWin = process.platform === 'win32';
    const normKey = isWin ? check.path.toLowerCase() : check.path;
    const cacheKey = `${normKey}|${thumbnail ? 'thumb' : 'full'}`;
    const cached = cache.get(cacheKey);
    if (cached && cached.mtimeMs === check.mtimeMs && cached.size === check.size) {
      return {
        ok: true,
        path: check.path,
        name: check.name,
        exists: true,
        size: check.size,
        dataUrl: cached.dataUrl
      };
    }

    const ext = extname(check.path).toLowerCase();
    let dataUrl = '';
    if (
      thumbnail &&
      isWin &&
      check.size > THUMB_RESIZE_THRESHOLD_BYTES &&
      RASTER_RESIZABLE_EXTS.has(ext)
    ) {
      try {
        dataUrl = (await generateWindowsThumbnailDataUrl(check.path)) || '';
      } catch {
        dataUrl = '';
      }
    }

    if (!dataUrl) {
      const buf = readFileSync(check.path);
      const mime = MIME_MAP[ext] || 'application/octet-stream';
      dataUrl = `data:${mime};base64,${buf.toString('base64')}`;
    }

    setCache(cacheKey, { mtimeMs: check.mtimeMs, size: check.size, dataUrl });
    return {
      ok: true,
      path: check.path,
      name: check.name,
      exists: true,
      size: check.size,
      dataUrl
    };
  }

  async function pickWallpaperFiles() {
    let raw = [];
    if (process.platform === 'win32') raw = await pickWallpapersWindows();
    else if (process.platform === 'darwin') raw = await pickWallpapersMac();
    else raw = await pickWallpapersLinux();

    const seen = new Set();
    const out = [];
    const isWin = process.platform === 'win32';
    for (const item of raw) {
      const clean = normalizeWallpaperPath(item);
      if (!clean || !isSupportedWallpaperPath(clean)) continue;
      const key = isWin ? clean.toLowerCase() : clean;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
    return out;
  }

  return {
    validateWallpaperPath,
    loadWallpaperDataUrl,
    pickWallpaperFiles
  };
}
