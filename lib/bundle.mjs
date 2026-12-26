import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = dirname(dirname(fileURLToPath(import.meta.url)));

const CLIENT_FILES = [
  'client/styles.js',
  'client/themes.js',
  'client/beam-webgl.js',
  'client/popovers.js',
  'client/sidebar-beam.js',
  'client/extras.js',
  'client/usage-overview.js',
  'client/dashboard-panel.js',
  'client/codex-beauty-ui.js'
];

export function buildClientBundle({ initial = null } = {}) {
  const chunks = CLIENT_FILES.map(rel => {
    const abs = join(ROOT_DIR, rel);
    return `/* === ${rel} === */\n${readFileSync(abs, 'utf8')}`;
  });
  const body = chunks.join('\n\n');
  const hash = createHash('sha1').update(body).digest('hex').slice(0, 12);
  const bootstrapJson = initial ? JSON.stringify(initial) : 'null';

  const code = `(function(){
  var __CB_HASH__ = ${JSON.stringify(hash)};
  var __CB_BOOTSTRAP__ = ${bootstrapJson};
  if (globalThis.__codexBeautyHash === __CB_HASH__ && globalThis.__codexBeautyMounted) {
    return;
  }
  if (typeof globalThis.__codexBeautyDispose === 'function') {
    try { globalThis.__codexBeautyDispose(); } catch {}
  }
  try {
    document.querySelectorAll('[data-cb-root], style[id^="codex-beauty"]').forEach(function (n) {
      if (n.parentElement) n.parentElement.removeChild(n);
    });
  } catch {}
  globalThis.__codexBeautyHash = __CB_HASH__;
  globalThis.__codexBeautyBootstrap = __CB_BOOTSTRAP__;
  var CB = (globalThis.__codexBeautyModules = {});
${body}
  if (typeof CB.mount === 'function') {
    CB.mount();
  }
})();`;

  return { code, hash };
}
