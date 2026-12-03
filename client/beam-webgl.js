(function () {
  var BEAM_PALETTES = {
    gemini: [
      [0.26, 0.52, 0.96, 1],
      [0.61, 0.45, 0.80, 1],
      [0.92, 0.26, 0.21, 1],
      [0.98, 0.55, 0.20, 1],
      [0.98, 0.74, 0.02, 1],
      [0.20, 0.66, 0.33, 1]
    ],
    aurora: [
      [0.16, 0.88, 0.62, 1],
      [0.15, 0.74, 0.98, 1],
      [0.46, 0.38, 0.98, 1],
      [0.86, 0.44, 0.98, 1]
    ],
    colorful: [
      [0.20, 0.82, 0.44, 1],
      [0.18, 0.58, 0.95, 1],
      [0.68, 0.34, 0.95, 1],
      [0.98, 0.34, 0.64, 1],
      [0.98, 0.62, 0.22, 1]
    ],
    neon: [
      [0.00, 0.84, 0.98, 1],
      [0.28, 0.40, 1.00, 1],
      [0.82, 0.20, 0.98, 1],
      [0.98, 0.20, 0.58, 1]
    ]
  };

  var BEAM_QUOTA_PALETTES = {
    ok: [[0.05, 0.58, 0.53, 0.45], [0.06, 0.73, 0.51, 1], [0.20, 0.83, 0.60, 1], [0.06, 0.73, 0.51, 0.45]],
    warning: [[0.85, 0.47, 0.02, 0.45], [0.96, 0.62, 0.04, 1], [0.98, 0.75, 0.14, 1], [0.96, 0.62, 0.04, 0.45]],
    critical: [[0.86, 0.15, 0.15, 0.45], [0.94, 0.27, 0.27, 1], [0.97, 0.44, 0.44, 1], [0.94, 0.27, 0.27, 0.45]]
  };

  var BEAM_VERT_SRC = 'attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}';

  var BEAM_FRAG_SRC = `
    precision highp float;
    const float PI = 3.14159265359;
    uniform vec2 u_res;
    uniform float u_dpr;
    uniform vec2 u_size;
    uniform float u_pad;
    uniform float u_radius;
    uniform float u_phase;
    uniform float u_arc;
    uniform float u_glow;
    uniform float u_intensity;
    uniform float u_fade;
    uniform float u_dark;
    uniform vec4 u_colors[8];
    uniform int u_count;

    float sdRoundedBox(vec2 p, vec2 hs, float r) {
      vec2 q = abs(p) - (hs - r);
      return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
    }

    float perimeterParam(vec2 p, vec2 hs, float r) {
      vec2 ih = max(hs - r, vec2(0.0));
      float q = PI * r * 0.5;
      float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
      float baseBL = ih.y + q + 2.0 * ih.x;
      float baseL = baseBL + q;
      float baseTL = baseL + 2.0 * ih.y;
      float baseTR = baseTL + q + 2.0 * ih.x;
      vec2 ap = abs(p);
      float s;
      if (ap.x > ih.x && ap.y > ih.y) {
        vec2 v = ap - ih;
        float ang = atan(v.y, v.x);
        if (p.x >= 0.0 && p.y >= 0.0) s = ih.y + r * ang;
        else if (p.x < 0.0 && p.y >= 0.0) s = baseBL + r * (PI * 0.5 - ang);
        else if (p.x < 0.0) s = baseTL + r * ang;
        else s = baseTR + r * (PI * 0.5 - ang);
      } else if ((hs.x - ap.x) < (hs.y - ap.y)) {
        if (p.x >= 0.0) s = p.y >= 0.0 ? p.y : L + p.y;
        else s = baseL + (ih.y - p.y);
      } else {
        if (p.y >= 0.0) s = ih.y + q + (ih.x - p.x);
        else s = baseTL + q + (p.x + ih.x);
      }
      return fract(s / max(L, 0.001));
    }

    vec4 getColor(int idx) {
      if (idx <= 0) return u_colors[0];
      if (idx == 1) return u_colors[1];
      if (idx == 2) return u_colors[2];
      if (idx == 3) return u_colors[3];
      if (idx == 4) return u_colors[4];
      if (idx == 5) return u_colors[5];
      if (idx == 6) return u_colors[6];
      return u_colors[7];
    }

    vec4 samplePalette(float t) {
      if (u_count <= 1) return u_colors[0];
      float x = clamp(t, 0.0, 1.0) * float(u_count - 1);
      int i = int(floor(x));
      if (i > u_count - 2) i = u_count - 2;
      float f = x - float(i);
      return mix(getColor(i), getColor(i + 1), f);
    }

    vec2 boundaryPoint(float s, vec2 hs, float r) {
      vec2 ih = max(hs - r, vec2(0.0));
      float q = PI * r * 0.5;
      float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
      float rr = max(r, 0.001);
      s = s - L * floor(s / max(L, 0.001));
      float l = ih.y;
      if (s < l) return vec2(hs.x, s); s -= l;
      l = q; if (s < l) { float a = s / rr; return vec2(ih.x, ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
      l = 2.0 * ih.x; if (s < l) return vec2(ih.x - s, hs.y); s -= l;
      l = q; if (s < l) { float a = PI * 0.5 + s / rr; return vec2(-ih.x, ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
      l = 2.0 * ih.y; if (s < l) return vec2(-hs.x, ih.y - s); s -= l;
      l = q; if (s < l) { float a = PI + s / rr; return vec2(-ih.x, -ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
      l = 2.0 * ih.x; if (s < l) return vec2(-ih.x + s, -hs.y); s -= l;
      l = q; if (s < l) { float a = PI * 1.5 + s / rr; return vec2(ih.x, -ih.y) + r * vec2(cos(a), sin(a)); } s -= l;
      return vec2(hs.x, -ih.y + s);
    }

    vec4 orbitGlowBlobs(vec2 p, float distIn, vec2 hs, float r, float sigmaBase) {
      vec2 ih = max(hs - r, vec2(0.0));
      float q = PI * r * 0.5;
      float L = 4.0 * ih.x + 4.0 * ih.y + 4.0 * q;
      float delta = u_arc * L / 48.0;
      float sigma = max(sigmaBase, 0.72 * delta);
      if (distIn > 3.0 * sigma) return vec4(0.0);
      float inv2s2 = 0.5 / (sigma * sigma);
      float norm = delta / (sigma * 2.50663);
      float start = 1.0 - u_arc;
      vec4 acc = vec4(0.0);
      for (int k = 0; k < 48; k++) {
        float t = (float(k) + 0.5) / 48.0;
        float sp = fract(start + t * u_arc + u_phase);
        vec2 pt = boundaryPoint(sp * L, hs, r);
        vec2 dv = p - pt;
        float g = exp(-dot(dv, dv) * inv2s2);
        if (g < 0.003) continue;
        float bell = pow(sin(PI * t), 1.6);
        vec4 c4 = samplePalette(t);
        float v = g * norm * bell * clamp(c4.a, 0.0, 1.0);
        acc += vec4(c4.rgb * v, v);
      }
      return acc;
    }

    void main() {
      if (u_fade <= 0.001) { gl_FragColor = vec4(0.0); return; }
      vec2 pos = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_dpr;
      vec2 hs = u_size * 0.5;
      float r = min(u_radius, min(hs.x, hs.y));
      vec2 p = pos - (vec2(u_pad) + hs);
      float sd = sdRoundedBox(p, hs, r);
      if (sd > u_pad) { gl_FragColor = vec4(0.0); return; }
      float distIn = max(0.0, -sd);
      float outsideMask = 1.0 - smoothstep(0.0, 4.4, max(0.0, sd));
      float insideMask = smoothstep(2.4, -0.4, sd);
      vec4 acc = vec4(0.0);
      float aParam = perimeterParam(p, hs, r);
      float tt = (fract(aParam - u_phase) - (1.0 - u_arc)) / u_arc;
      if (tt >= 0.0) {
        float profile = pow(sin(PI * clamp(tt, 0.0, 1.0)), 1.2);
        float crispBoost = mix(1.12, 1.0, u_dark);
        float crisp = crispBoost * (1.0 - smoothstep(0.45, 2.05, abs(sd))) * smoothstep(2.1, -0.2, sd);
        float haloWt = mix(0.46, 0.62, u_dark);
        float halo = haloWt * exp(-distIn / max(u_glow * 0.14, 0.7)) * outsideMask;
        vec4 c4 = samplePalette(tt);
        float w = (crisp + halo) * profile * clamp(c4.a, 0.0, 1.0);
        acc += vec4(c4.rgb * w, w);
      }
      vec4 blobs = orbitGlowBlobs(p, distIn, hs, r, max(u_glow, 0.001) * 0.72);
      float blobGain = mix(0.32, 0.54, u_dark) * max(insideMask, 0.24 * outsideMask);
      acc += blobGain * blobs;
      float total = acc.a;
      if (total <= 0.0001) { gl_FragColor = vec4(0.0); return; }
      vec3 rgb = acc.rgb / total;
      float alpha = clamp(total * u_intensity * u_fade, 0.0, 1.0);
      gl_FragColor = vec4(rgb * alpha, alpha);
    }
  `;

  var accentProbeCtx = null;
  function resolveAccentRgb() {
    try {
      if (!accentProbeCtx) {
        var c = document.createElement('canvas');
        c.width = 1;
        c.height = 1;
        accentProbeCtx = c.getContext('2d', { willReadFrequently: true });
      }
      var cs = getComputedStyle(document.documentElement);
      var raw = (cs.getPropertyValue('--cb-primary') || cs.getPropertyValue('--accent-color') || '#3b82f6').trim();
      accentProbeCtx.clearRect(0, 0, 1, 1);
      accentProbeCtx.fillStyle = raw || '#3b82f6';
      accentProbeCtx.fillRect(0, 0, 1, 1);
      var d = accentProbeCtx.getImageData(0, 0, 1, 1).data;
      if (d[3] > 0) return [d[0] / 255, d[1] / 255, d[2] / 255];
    } catch {}
    return [0.23, 0.51, 0.96];
  }

  function resolveBeamColors(paletteKey, quotaTone) {
    if (paletteKey === 'quota' && quotaTone && BEAM_QUOTA_PALETTES[quotaTone]) {
      return BEAM_QUOTA_PALETTES[quotaTone];
    }
    if (paletteKey === 'accent' || (paletteKey === 'quota' && !quotaTone)) {
      var rgb = resolveAccentRgb();
      var hi = [Math.min(1, rgb[0] * 1.18 + 0.12), Math.min(1, rgb[1] * 1.18 + 0.12), Math.min(1, rgb[2] * 1.18 + 0.12)];
      return [[rgb[0], rgb[1], rgb[2], 0.32], [rgb[0], rgb[1], rgb[2], 1], [hi[0], hi[1], hi[2], 1], [rgb[0], rgb[1], rgb[2], 0.32]];
    }
    return BEAM_PALETTES[paletteKey] || BEAM_PALETTES.gemini;
  }

  function initBeamGl(canvas) {
    var gl =
      canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true, depth: false, stencil: false }) ||
      canvas.getContext('experimental-webgl', { alpha: true, antialias: false, premultipliedAlpha: true, depth: false, stencil: false });
    if (!gl) return null;

    function compile(type, src) {
      var sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    }

    var vs = compile(gl.VERTEX_SHADER, BEAM_VERT_SRC);
    var fs = compile(gl.FRAGMENT_SHADER, BEAM_FRAG_SRC);
    if (!vs || !fs) {
      if (vs) gl.deleteShader(vs);
      if (fs) gl.deleteShader(fs);
      return null;
    }
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    var buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    var locPos = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(locPos);
    gl.vertexAttribPointer(locPos, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(prog);
    var u = function (name) { return gl.getUniformLocation(prog, name); };
    return {
      gl: gl,
      prog: prog,
      buf: buf,
      loc: {
        res: u('u_res'), dpr: u('u_dpr'), size: u('u_size'), pad: u('u_pad'), radius: u('u_radius'),
        phase: u('u_phase'), arc: u('u_arc'), glow: u('u_glow'), intensity: u('u_intensity'),
        fade: u('u_fade'), dark: u('u_dark'), colors: u('u_colors[0]'), count: u('u_count')
      }
    };
  }

  function svgEl(tag, attrs) {
    var el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    if (attrs) {
      for (var k in attrs) {
        if (attrs[k] != null) el.setAttribute(k, String(attrs[k]));
      }
    }
    return el;
  }

  function createComposerEffectsController() {
    var overlay = document.createElement('div');
    overlay.className = 'cb-composer-overlay';
    overlay.setAttribute('data-cb-root', 'composer-overlay');

    var frameEl = null;
    var mountParent = null;
    var overlayMode = 'sibling';
    var ro = null;
    var followRaf = 0;
    var followUntil = 0;
    var box = { w: 0, h: 0, r: 20 };
    var lastPos = { l: NaN, t: NaN };

    var canvas = document.createElement('canvas');
    canvas.className = 'cb-beam-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    overlay.appendChild(canvas);

    var fallbackSvg = null;
    var quotaSvg = null;

    var st = {
      phase: 0.62,
      fade: 0,
      lastTs: 0,
      raf: 0,
      timer: 0,
      glState: null,
      glFailed: false,
      active: false,
      paletteKey: 'gemini',
      quotaTone: '',
      speedScale: 1,
      showBeam: false,
      showQuotaHalo: false,
      quotaPct: null,
      haloMono: false
    };

    var pad = 6;
    var flat = new Float32Array(32);
    var lastPaletteSig = '';
    var colorCount = 0;

    function isDarkMode() {
      var doc = document.documentElement;
      return doc.classList.contains('dark') || doc.classList.contains('cb-dark') || doc.getAttribute('data-theme') === 'dark';
    }

    function clearSched() {
      if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
      if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
    }

    function ensureFallbackSvg() {
      if (fallbackSvg) return fallbackSvg;
      fallbackSvg = svgEl('svg', { class: 'cb-beam-fallback-svg', fill: 'none', 'aria-hidden': 'true' });
      overlay.appendChild(fallbackSvg);
      return fallbackSvg;
    }

    function renderFallbackBeam() {
      var svg = ensureFallbackSvg();
      if (!st.showBeam || box.w < 20 || box.h < 20) {
        svg.setAttribute('data-active', 'false');
        return;
      }
      var p = 5, inset = 0.5;
      var r = Math.max(4, Math.min(box.r, (box.w - inset * 2) / 2, (box.h - inset * 2) / 2));
      var l = p + inset, t = p + inset, ri = p + box.w - inset, b = p + box.h - inset;
      var d = 'M ' + (l + r) + ' ' + t + ' H ' + (ri - r) + ' A ' + r + ' ' + r + ' 0 0 1 ' + ri + ' ' + (t + r) +
        ' V ' + (b - r) + ' A ' + r + ' ' + r + ' 0 0 1 ' + (ri - r) + ' ' + b + ' H ' + (l + r) +
        ' A ' + r + ' ' + r + ' 0 0 1 ' + l + ' ' + (b - r) + ' V ' + (t + r) + ' A ' + r + ' ' + r + ' 0 0 1 ' + (l + r) + ' ' + t + ' Z';
      var cols = resolveBeamColors(st.paletteKey, st.quotaTone);
      var toRgb = function (c) { return 'rgb(' + Math.round(c[0] * 255) + ',' + Math.round(c[1] * 255) + ',' + Math.round(c[2] * 255) + ')'; };
      svg.setAttribute('viewBox', '0 0 ' + (box.w + p * 2).toFixed(1) + ' ' + (box.h + p * 2).toFixed(1));
      svg.style.setProperty('--cb-beam-speed', String(st.speedScale));
      svg.setAttribute('data-active', st.active ? 'true' : 'false');
      svg.innerHTML = '';
      var defs = svgEl('defs');
      var grad = svgEl('linearGradient', { id: 'cb-beam-fb-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
      grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': toRgb(cols[0]) }));
      grad.appendChild(svgEl('stop', { offset: '50%', 'stop-color': toRgb(cols[Math.floor(cols.length / 2)]) }));
      grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': toRgb(cols[cols.length - 1]) }));
      defs.appendChild(grad);
      svg.appendChild(defs);
      svg.appendChild(svgEl('path', {
        class: 'cb-beam-fallback-arc',
        d: d,
        pathLength: '100',
        stroke: 'url(#cb-beam-fb-grad)',
        'stroke-width': '2',
        'stroke-linecap': 'round',
        'stroke-dasharray': '32 68'
      }));
    }

    function renderQuotaHalo() {
      if (!st.showQuotaHalo || st.quotaPct == null || box.w < 20 || box.h < 20) {
        if (quotaSvg) quotaSvg.style.display = 'none';
        return;
      }
      if (!quotaSvg) {
        quotaSvg = svgEl('svg', { class: 'cb-quota-halo-svg', fill: 'none', 'aria-hidden': 'true' });
        overlay.insertBefore(quotaSvg, overlay.firstChild);
      }
      quotaSvg.style.display = '';
      var pct = Math.max(0, Math.min(100, st.quotaPct));
      var tone = pct < 20 ? 'critical' : pct < 50 ? 'warning' : 'ok';
      var p = 5, inset = 0.5;
      var w = box.w, hPx = box.h;
      var r = Math.max(4, Math.min(box.r, (w - inset * 2) / 2, (hPx - inset * 2) / 2));
      var l = p + inset, t = p + inset, ri = p + w - inset, b = p + hPx - inset;
      var openPath = 'M ' + (l + r) + ' ' + t + ' H ' + (ri - r) + ' A ' + r + ' ' + r + ' 0 0 1 ' + ri + ' ' + (t + r) +
        ' V ' + (b - r) + ' A ' + r + ' ' + r + ' 0 0 1 ' + (ri - r) + ' ' + b + ' H ' + (l + r) +
        ' A ' + r + ' ' + r + ' 0 0 1 ' + l + ' ' + (b - r) + ' V ' + (t + r) + ' A ' + r + ' ' + r + ' 0 0 1 ' + (l + r) + ' ' + t;
      var closedPath = openPath + ' Z';
      var full = pct >= 99.8, empty = pct <= 0.4;
      var d = full || empty ? closedPath : openPath;
      var stops = tone === 'critical'
        ? ['#DC2626', '#EF4444', '#F87171']
        : tone === 'warning'
          ? ['#D97706', '#F59E0B', '#FBBF24']
          : ['#0D9488', '#10B981', '#34D399'];
      var glowStroke = st.haloMono ? 'color-mix(in srgb, var(--cb-fg) 20%, transparent)' : 'url(#cb-halo-grad)';
      var arcStroke = st.haloMono ? 'color-mix(in srgb, var(--cb-fg) 38%, transparent)' : 'url(#cb-halo-grad)';
      var dash = full ? null : empty ? '0.01 100' : pct.toFixed(2) + ' 100';
      var dashOffset = full || empty ? null : String(-(100 - pct));

      quotaSvg.setAttribute('data-tone', tone);
      quotaSvg.setAttribute('data-halo-tone', st.haloMono ? 'monochrome' : 'semantic');
      quotaSvg.setAttribute('data-dimmed', st.showBeam && st.active ? 'true' : 'false');
      quotaSvg.setAttribute('viewBox', '0 0 ' + (w + p * 2).toFixed(1) + ' ' + (hPx + p * 2).toFixed(1));
      quotaSvg.innerHTML = '';

      if (!st.haloMono) {
        var defs = svgEl('defs');
        var grad = svgEl('linearGradient', { id: 'cb-halo-grad', x1: '0%', y1: '0%', x2: '100%', y2: '100%' });
        grad.appendChild(svgEl('stop', { offset: '0%', 'stop-color': stops[0] }));
        grad.appendChild(svgEl('stop', { offset: '55%', 'stop-color': stops[1] }));
        grad.appendChild(svgEl('stop', { offset: '100%', 'stop-color': stops[2] }));
        defs.appendChild(grad);
        quotaSvg.appendChild(defs);
      }
      if (!full) {
        quotaSvg.appendChild(svgEl('path', { class: 'cb-quota-halo-track', d: closedPath, fill: 'none', 'stroke-width': '1.65' }));
      }
      if (!empty) {
        quotaSvg.appendChild(svgEl('path', {
          class: 'cb-quota-halo-glow',
          d: d, pathLength: '100', stroke: glowStroke, 'stroke-width': '4.2', 'stroke-linecap': 'round',
          'stroke-dasharray': dash, 'stroke-dashoffset': dashOffset
        }));
      }
      quotaSvg.appendChild(svgEl('path', {
        class: 'cb-quota-halo-stroke',
        d: d, pathLength: '100', stroke: arcStroke, 'stroke-width': '1.65', 'stroke-linecap': 'round',
        'stroke-dasharray': empty ? '4 4' : dash, 'stroke-dashoffset': dashOffset
      }));
    }

    function scheduleNext() {
      if (document.hidden || !(st.active || st.fade > 0.001)) return;
      if (document.hasFocus && !document.hasFocus()) {
        if (!st.timer) {
          st.timer = setTimeout(function () {
            st.timer = 0;
            if (!document.hidden && (st.active || st.fade > 0.001) && !st.raf) {
              st.raf = requestAnimationFrame(drawFrame);
            }
          }, 50);
        }
      } else {
        if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
        if (!st.raf) st.raf = requestAnimationFrame(drawFrame);
      }
    }

    function drawFrame(now) {
      st.raf = 0;
      if (document.hidden) { st.lastTs = 0; return; }
      measure();
      if (!st.showBeam || box.w < 20 || box.h < 20) {
        st.fade = 0;
        st.lastTs = 0;
        if (st.glState) {
          st.glState.gl.clearColor(0, 0, 0, 0);
          st.glState.gl.clear(st.glState.gl.COLOR_BUFFER_BIT);
        }
        return;
      }

      if (!st.glState && !st.glFailed) {
        st.glState = initBeamGl(canvas);
        if (!st.glState) {
          st.glFailed = true;
          canvas.style.display = 'none';
          renderFallbackBeam();
          return;
        }
      }
      if (st.glFailed || !st.glState) return;

      var dt = st.lastTs ? Math.min(0.1, Math.max(0, (now - st.lastTs) / 1000)) : 0.016;
      st.lastTs = now;
      if (st.active) st.fade = Math.min(1, st.fade + dt / 0.32);
      else st.fade = Math.max(0, st.fade - dt / 0.55);
      st.phase = (st.phase + (dt * st.speedScale) / 2.8) % 1;

      var gl = st.glState.gl;
      var loc = st.glState.loc;
      if (gl.isContextLost && gl.isContextLost()) {
        st.glState = null;
        st.glFailed = true;
        canvas.style.display = 'none';
        renderFallbackBeam();
        return;
      }

      var dpr = Math.min(2, Math.max(1, globalThis.devicePixelRatio || 1));
      var cssW = box.w + pad * 2, cssH = box.h + pad * 2;
      var pxW = Math.max(1, Math.round(cssW * dpr)), pxH = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== pxW || canvas.height !== pxH) {
        canvas.width = pxW;
        canvas.height = pxH;
        gl.viewport(0, 0, pxW, pxH);
      }

      if (st.fade <= 0.001) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        st.lastTs = 0;
        return;
      }

      var dark = isDarkMode();
      var palSig = st.paletteKey + ':' + st.quotaTone + ':' + (dark ? 1 : 0);
      if (palSig !== lastPaletteSig || st.paletteKey === 'accent') {
        var cols = resolveBeamColors(st.paletteKey, st.quotaTone);
        colorCount = Math.min(8, cols.length);
        for (var i = 0; i < colorCount; i++) {
          flat.set(cols[i], i * 4);
          flat[i * 4 + 3] = cols[i][3] != null ? cols[i][3] : 1;
        }
        lastPaletteSig = palSig;
      }

      var easedFade = st.fade * st.fade * (3 - 2 * st.fade);
      gl.useProgram(st.glState.prog);
      gl.uniform2f(loc.res, pxW, pxH);
      gl.uniform1f(loc.dpr, dpr);
      gl.uniform2f(loc.size, box.w, box.h);
      gl.uniform1f(loc.pad, pad);
      gl.uniform1f(loc.radius, Math.max(4, Math.min(box.r, box.w / 2, box.h / 2)));
      gl.uniform1f(loc.phase, st.phase);
      gl.uniform1f(loc.arc, 0.34);
      gl.uniform1f(loc.glow, dark ? 12.5 : 9.0);
      gl.uniform1f(loc.intensity, dark ? 0.96 : 0.90);
      gl.uniform1f(loc.fade, easedFade);
      gl.uniform1f(loc.dark, dark ? 1.0 : 0.0);
      gl.uniform4fv(loc.colors, flat);
      gl.uniform1i(loc.count, colorCount);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

      if (st.active || st.fade > 0.001) scheduleNext();
      else st.lastTs = 0;
    }

    function measure() {
      if (!frameEl || !frameEl.isConnected) {
        overlay.style.display = 'none';
        return;
      }
      var rect = frameEl.getBoundingClientRect();
      if (!rect || rect.width < 20 || rect.height < 20) {
        overlay.style.display = 'none';
        return;
      }
      overlay.style.display = '';
      var r = parseFloat(getComputedStyle(frameEl).borderRadius) || 20;
      var left = rect.left;
      var top = rect.top;
      if (overlayMode === 'sibling' && mountParent && mountParent.isConnected) {
        var pr = mountParent.getBoundingClientRect();
        left = rect.left - pr.left;
        top = rect.top - pr.top;
      }
      if (!Number.isFinite(lastPos.l) || !Number.isFinite(lastPos.t) || Math.abs(lastPos.l - left) > 0.25 || Math.abs(lastPos.t - top) > 0.25) {
        lastPos.l = left;
        lastPos.t = top;
        overlay.style.left = left.toFixed(2) + 'px';
        overlay.style.top = top.toFixed(2) + 'px';
      }
      if (Math.abs(box.w - rect.width) > 0.25 || Math.abs(box.h - rect.height) > 0.25 || Math.abs(box.r - r) > 0.25) {
        box = { w: rect.width, h: rect.height, r: r };
        overlay.style.width = rect.width.toFixed(2) + 'px';
        overlay.style.height = rect.height.toFixed(2) + 'px';
        overlay.style.borderRadius = r.toFixed(1) + 'px';
        renderQuotaHalo();
        if (st.glFailed) renderFallbackBeam();
        else if (st.active || st.fade > 0.001) scheduleNext();
      }
    }

    function stepFollow(now) {
      followRaf = 0;
      measure();
      if (now < followUntil && frameEl && frameEl.isConnected) {
        followRaf = requestAnimationFrame(stepFollow);
      }
    }

    function startFollowLoop() {
      followUntil = performance.now() + 360;
      if (!followRaf) followRaf = requestAnimationFrame(stepFollow);
    }

    function onWindowResize() {
      measure();
      startFollowLoop();
    }

    function attach(targetFrame) {
      if (targetFrame) targetFrame.classList.remove('cb-composer-host');
      if (frameEl === targetFrame && overlay.isConnected) {
        measure();
        return;
      }
      if (frameEl) {
        frameEl.removeEventListener('transitionrun', startFollowLoop);
        frameEl.removeEventListener('transitionend', measure);
      }
      frameEl = targetFrame;
      if (ro) { ro.disconnect(); ro = null; }
      if (!frameEl) {
        if (overlay.parentElement) overlay.parentElement.removeChild(overlay);
        return;
      }

      frameEl.addEventListener('transitionrun', startFollowLoop);
      frameEl.addEventListener('transitionend', measure);

      var parent = frameEl.parentElement;
      var canUseSibling = false;
      if (parent && parent !== document.body && parent !== document.documentElement) {
        var pcs = getComputedStyle(parent);
        if (pcs.overflowX === 'visible' && pcs.overflowY === 'visible') {
          canUseSibling = true;
          if (pcs.position === 'static') parent.style.position = 'relative';
        }
      }

      if (canUseSibling) {
        overlayMode = 'sibling';
        mountParent = parent;
        overlay.classList.remove('cb-composer-overlay-fixed');
        parent.appendChild(overlay);
      } else {
        overlayMode = 'fixed';
        mountParent = document.body;
        overlay.classList.add('cb-composer-overlay-fixed');
        document.body.appendChild(overlay);
      }

      lastPos = { l: NaN, t: NaN };
      box = { w: 0, h: 0, r: 20 };
      var frameZ = parseInt(getComputedStyle(frameEl).zIndex, 10);
      overlay.style.zIndex = String(Number.isFinite(frameZ) ? Math.max(30, frameZ + 2) : 30);
      measure();

      if (typeof ResizeObserver === 'function') {
        ro = new ResizeObserver(function () {
          measure();
          startFollowLoop();
        });
        ro.observe(frameEl);
        if (mountParent && mountParent !== document.body) ro.observe(mountParent);
        ro.observe(document.documentElement);
      }
    }

    function update(opts) {
      st.showBeam = Boolean(opts.showBeam);
      st.active = Boolean(opts.showBeam && opts.active);
      st.paletteKey = opts.paletteKey || 'gemini';
      st.quotaTone = opts.quotaTone || '';
      st.speedScale = Math.max(0.25, Math.min(2, Number(opts.speedScale) || 1));
      st.showQuotaHalo = Boolean(opts.showQuotaHalo);
      st.quotaPct = opts.quotaPct;
      st.haloMono = Boolean(opts.haloMono);

      measure();
      renderQuotaHalo();
      if (st.glFailed) {
        renderFallbackBeam();
      } else if (st.active || st.fade > 0.001) {
        scheduleNext();
      }
    }

    function onWake() {
      if (document.hidden) { clearSched(); st.lastTs = 0; return; }
      measure();
      if (st.active || st.fade > 0.001) scheduleNext();
    }

    document.addEventListener('visibilitychange', onWake);
    window.addEventListener('focus', onWake);
    window.addEventListener('blur', onWake);
    window.addEventListener('resize', onWindowResize);

    function dispose() {
      clearSched();
      if (followRaf) { cancelAnimationFrame(followRaf); followRaf = 0; }
      if (ro) { ro.disconnect(); ro = null; }
      if (frameEl) {
        frameEl.removeEventListener('transitionrun', startFollowLoop);
        frameEl.removeEventListener('transitionend', measure);
      }
      document.removeEventListener('visibilitychange', onWake);
      window.removeEventListener('focus', onWake);
      window.removeEventListener('blur', onWake);
      window.removeEventListener('resize', onWindowResize);
      if (st.glState) {
        try {
          st.glState.gl.deleteBuffer(st.glState.buf);
          st.glState.gl.deleteProgram(st.glState.prog);
          var ext = st.glState.gl.getExtension('WEBGL_lose_context');
          if (ext) ext.loseContext();
        } catch {}
        st.glState = null;
      }
      if (overlay.parentElement) overlay.parentElement.removeChild(overlay);
    }

    return { attach: attach, update: update, dispose: dispose };
  }

  CB.resolveBeamColors = resolveBeamColors;
  CB.createComposerEffectsController = createComposerEffectsController;
})();
