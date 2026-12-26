CB.STYLES_CSS = `
:root {
  --cb-bg: var(--bg-primary, #ffffff);
  --cb-card: var(--bg-elevated-primary, #ffffff);
  --cb-secondary: var(--bg-secondary, rgba(15, 23, 42, 0.05));
  --cb-fg: var(--text-primary, #0f172a);
  --cb-fg-soft: var(--text-secondary, #334155);
  --cb-muted: var(--text-tertiary, #64748b);
  --cb-border: var(--border-default, rgba(15, 23, 42, 0.12));
  --cb-primary: var(--accent-color, var(--color-accent, #2563eb));
  --cb-success: #10b981;
  --cb-warning: #f59e0b;
  --cb-error: #ef4444;
  --cb-shadow: 0 12px 32px rgba(15, 23, 42, 0.12), 0 2px 8px rgba(15, 23, 42, 0.06);
  --cb-bubble-tint: var(--cb-primary);
  --cb-bubble-strength: 22%;
}

html.dark,
html[data-theme="dark"],
html.cb-dark {
  --cb-bg: var(--bg-primary, #171717);
  --cb-card: var(--bg-elevated-primary, #212121);
  --cb-secondary: var(--bg-secondary, rgba(255, 255, 255, 0.07));
  --cb-fg: var(--text-primary, #f3f4f6);
  --cb-fg-soft: var(--text-secondary, #d1d5db);
  --cb-muted: var(--text-tertiary, #9ca3af);
  --cb-border: var(--border-default, rgba(255, 255, 255, 0.12));
  --cb-primary: var(--accent-color, var(--color-accent, #60a5fa));
  --cb-shadow: 0 18px 42px rgba(0, 0, 0, 0.48), 0 4px 12px rgba(0, 0, 0, 0.28);
}

/* === Composer Halo & WebGL Working Beam === */
.cb-composer-overlay {
  position: absolute;
  pointer-events: none;
  z-index: 30;
  overflow: visible;
  box-sizing: border-box;
}

.cb-composer-overlay-fixed {
  position: fixed;
}

.cb-quota-halo-svg {
  position: absolute;
  inset: -5px;
  width: calc(100% + 10px);
  height: calc(100% + 10px);
  pointer-events: none;
  overflow: visible;
  z-index: 2;
  transition: opacity 260ms ease;
}

.cb-quota-halo-svg[data-dimmed="true"] {
  opacity: 0.25;
}

.cb-quota-halo-track {
  stroke: color-mix(in srgb, var(--cb-fg) 8%, transparent);
}

.cb-quota-halo-glow {
  filter: blur(4px);
  opacity: 0.34;
  transition: stroke-dasharray 460ms cubic-bezier(.22, 1, .36, 1), stroke-dashoffset 460ms cubic-bezier(.22, 1, .36, 1), opacity 260ms ease;
}

html.cb-dark .cb-quota-halo-glow,
.dark .cb-quota-halo-glow {
  opacity: 0.44;
}

.cb-quota-halo-stroke {
  opacity: 0.84;
  transition: stroke-dasharray 460ms cubic-bezier(.22, 1, .36, 1), stroke-dashoffset 460ms cubic-bezier(.22, 1, .36, 1), opacity 260ms ease;
}

.cb-quota-halo-svg[data-halo-tone="monochrome"] .cb-quota-halo-glow {
  opacity: 0.3;
}

.cb-quota-halo-svg[data-halo-tone="monochrome"] .cb-quota-halo-stroke {
  opacity: 0.92;
}

.cb-beam-canvas {
  position: absolute;
  inset: -6px;
  width: calc(100% + 12px);
  height: calc(100% + 12px);
  pointer-events: none;
  display: block;
  z-index: 3;
}

.cb-beam-fallback-svg {
  position: absolute;
  inset: -5px;
  width: calc(100% + 10px);
  height: calc(100% + 10px);
  pointer-events: none;
  overflow: visible;
  z-index: 3;
  opacity: 0;
  transition: opacity 420ms ease;
}

.cb-beam-fallback-svg[data-active="true"] {
  opacity: 1;
}

@keyframes cb-beam-dash {
  from { stroke-dashoffset: 0; }
  to { stroke-dashoffset: -100; }
}

.cb-beam-fallback-arc {
  animation: cb-beam-dash calc(2.8s / var(--cb-beam-speed, 1)) linear infinite;
}

.cb-beam-fallback-svg:not([data-active="true"]) .cb-beam-fallback-arc {
  animation-play-state: paused;
}

/* === Composer Telemetry Strip === */
.cb-composer-strip {
  grid-column: 1 / -1;
  justify-self: start;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 6px;
  margin-right: 4px;
  flex-shrink: 0;
  font-family: inherit;
  font-variant-numeric: tabular-nums;
  position: relative;
  z-index: 5;
}

/* Inline row inside MultilineFooter .row-start-2 */
[data-cb-inline-row="true"] > .col-start-1 > [class*="grow-"] {
  flex-grow: 0 !important;
  flex-shrink: 0 !important;
}

[data-cb-inline-row="true"] > .cb-composer-strip {
  grid-column: auto;
  margin-left: 8px;
  margin-right: auto;
  min-width: 0;
  flex-shrink: 1;
  overflow: hidden;
}

/* Match active-chat rounded-rect shape & proportions on Home single-line composer */
:is([class*="DefaultSurface"], [class*="HomeDefaultSurface"])[data-composer-layout="single-line"]:has([data-cb-singleline-host="true"]) {
  --composer-single-line-radius: var(--composer-border-radius, 22px);
  --composer-surface-border-radius: var(--composer-border-radius, 22px);
  border-radius: var(--composer-border-radius, 22px) !important;
}

/* 2-row balanced grid for SingleLineFooter so shape & baseline match active chat */
[data-cb-singleline-host="true"] {
  grid-template-columns: auto minmax(0, 1fr) auto !important;
  row-gap: 8px !important;
  padding: 12px 10px 8px !important;
}

[data-cb-singleline-host="true"] > [class*="FooterInput"] {
  grid-column: 1 / -1 !important;
  grid-row: 1 !important;
  min-height: 40px;
  align-self: start !important;
  padding-left: 6px;
}

[data-cb-singleline-host="true"] > :first-child {
  grid-column: 1 !important;
  grid-row: 2 !important;
  align-self: center !important;
}

[data-cb-singleline-host="true"] > .cb-composer-strip {
  grid-column: 2 !important;
  grid-row: 2 !important;
  align-self: center !important;
  justify-self: start !important;
  margin: 0 4px !important;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}

[data-cb-singleline-host="true"] > [class*="justify-self-end"] {
  grid-column: 3 !important;
  grid-row: 2 !important;
  align-self: center !important;
}

.cb-trigger-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 8px;
  border-radius: 9999px;
  border: 1px solid color-mix(in srgb, var(--cb-fg) 8%, transparent);
  background: color-mix(in srgb, var(--cb-secondary) 75%, transparent);
  color: var(--cb-fg-soft);
  font-size: 11.5px;
  line-height: 1;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
  transition: background 140ms ease, color 140ms ease, border-color 140ms ease, transform 120ms ease;
}

.cb-trigger-btn:hover,
.cb-trigger-btn[data-open="true"] {
  background: color-mix(in srgb, var(--cb-fg) 10%, transparent);
  color: var(--cb-fg);
  border-color: color-mix(in srgb, var(--cb-fg) 16%, transparent);
}

.cb-trigger-btn:active {
  transform: scale(0.97);
}

.cb-trigger-btn[data-muted="true"] {
  color: var(--cb-muted);
}

.cb-trigger-btn[data-icon-only="true"] {
  width: 26px;
  padding: 0;
  justify-content: center;
}

.cb-trigger-btn[data-icon-only="true"] .cb-trigger-label {
  display: none;
}

.cb-trigger-label {
  font-variant-numeric: tabular-nums;
}

/* === Popovers === */
@keyframes cb-pop-in {
  from { opacity: 0; transform: translate3d(0, 4px, 0) scale(0.98); }
  to { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }
}

.cb-popover {
  position: fixed;
  z-index: 99998;
  width: 292px;
  max-width: calc(100vw - 20px);
  max-height: min(460px, calc(100vh - 24px));
  overflow-y: auto;
  scrollbar-width: thin;
  border-radius: 12px;
  border: 1px solid var(--cb-border);
  background: var(--cb-card);
  color: var(--cb-fg);
  box-shadow: var(--cb-shadow);
  padding: 8px;
  font-size: 12px;
  line-height: 1.45;
  animation: cb-pop-in 130ms cubic-bezier(.16, 1, .3, 1) both;
  backdrop-filter: blur(14px);
}

.cb-pop-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 4px 6px 6px;
}

.cb-pop-title {
  font-size: 11.5px;
  font-weight: 500;
  color: var(--cb-muted);
}

.cb-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  padding: 1px 7px;
  border-radius: 9999px;
  background: var(--cb-secondary);
  color: var(--cb-muted);
  font-weight: 500;
}

.cb-badge-primary {
  background: color-mix(in srgb, var(--cb-primary) 15%, transparent);
  color: var(--cb-primary);
}

.cb-pop-hero {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  padding: 0 6px 8px;
  font-variant-numeric: tabular-nums;
}

.cb-pop-hero-val {
  font-size: 14px;
  font-weight: 600;
  color: var(--cb-fg);
}

.cb-pop-hero-sub {
  font-size: 11.5px;
  color: var(--cb-muted);
}

.cb-ctx-bar {
  display: flex;
  height: 7px;
  gap: 1.5px;
  border-radius: 9999px;
  overflow: hidden;
  background: var(--cb-secondary);
  margin: 0 6px 10px;
}

.cb-ctx-seg {
  height: 100%;
  transition: opacity 140ms ease, filter 140ms ease;
  cursor: pointer;
}

.cb-ctx-seg[data-dimmed="true"],
.cb-ctx-row[data-dimmed="true"] {
  opacity: 0.32;
}

.cb-ctx-row {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 3px 6px;
  border-radius: 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  transition: background 120ms ease, opacity 140ms ease;
}

.cb-ctx-row[data-active="true"],
.cb-ctx-row:hover {
  background: var(--cb-secondary);
}

.cb-ctx-dot {
  width: 9px;
  height: 9px;
  border-radius: 2.5px;
  flex-shrink: 0;
}

.cb-ctx-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--cb-fg-soft);
}

.cb-ctx-tok {
  color: var(--cb-muted);
  white-space: nowrap;
}

.cb-ctx-pct {
  min-width: 3.5em;
  text-align: right;
  font-weight: 600;
  color: var(--cb-fg);
}

.cb-sep {
  height: 1px;
  background: color-mix(in srgb, var(--cb-border) 80%, transparent);
  margin: 7px 6px;
}

.cb-step-cache-bar {
  display: flex;
  height: 6px;
  gap: 1.5px;
  border-radius: 9999px;
  overflow: hidden;
  background: var(--cb-secondary);
  margin: 2px 6px 6px;
}

.cb-step-cache-seg {
  height: 100%;
  transition: width 220ms ease;
}

.cb-stat-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 3px 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.cb-stat-row-indent {
  padding-left: 16px;
}

.cb-stat-k {
  color: var(--cb-muted);
}

.cb-stat-v {
  color: var(--cb-fg);
  font-weight: 500;
  white-space: nowrap;
}

.cb-spark-card {
  margin: 6px 6px;
  padding: 8px 10px 7px;
  border-radius: 8px;
  border: 1px solid var(--cb-border);
  background: color-mix(in srgb, var(--cb-secondary) 55%, transparent);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.cb-spark-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  font-size: 11px;
  min-height: 15px;
  font-variant-numeric: tabular-nums;
}

.cb-spark-val {
  color: var(--cb-fg);
  font-weight: 600;
  white-space: nowrap;
}

.cb-spark-meta {
  color: var(--cb-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cb-disclosure-btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--cb-muted);
  font-size: 11.5px;
  cursor: pointer;
}

.cb-disclosure-btn:hover {
  background: var(--cb-secondary);
  color: var(--cb-fg);
}

.cb-quota-group {
  padding: 7px 6px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.cb-quota-bar-track {
  position: relative;
  width: 100%;
  height: 6px;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--cb-fg) 11%, transparent);
  overflow: visible;
}

.cb-quota-bar-fill {
  height: 100%;
  min-width: 4px;
  border-radius: 9999px;
  transition: width 220ms ease;
}

.cb-pace-marker {
  position: absolute;
  top: -2px;
  width: 2px;
  height: 10px;
  transform: translateX(-50%);
  border-radius: 9999px;
  background: var(--cb-fg);
  opacity: 0.72;
  box-shadow: 0 0 0 1px var(--cb-card);
  pointer-events: auto;
}

.cb-pace-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

.cb-pace-pill {
  padding: 1px 6px;
  border-radius: 9999px;
  font-weight: 600;
  line-height: 1.35;
  background: color-mix(in srgb, var(--cb-fg) 10%, transparent);
  color: var(--cb-fg-soft);
}

.cb-pace-pill[data-status="surplus"] {
  background: color-mix(in srgb, var(--cb-success) 16%, transparent);
  color: var(--cb-success);
}

.cb-pace-pill[data-status="fast"] {
  background: color-mix(in srgb, var(--cb-warning) 18%, transparent);
  color: var(--cb-warning);
}

.cb-pace-meta {
  color: var(--cb-muted);
  white-space: nowrap;
}

.cb-spark-detail {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 16px;
  font-size: 10.5px;
  color: var(--cb-muted);
  font-variant-numeric: tabular-nums;
}

.cb-spark-detail-left,
.cb-spark-detail-right {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cb-saved-pill {
  padding: 0 5px;
  border-radius: 9999px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.5;
  background: color-mix(in srgb, var(--cb-success) 15%, transparent);
  color: var(--cb-success);
}

.cb-model-mini-list {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  padding: 6px 6px 2px 16px;
}

.cb-model-mini-chip {
  padding: 2px 7px;
  border-radius: 6px;
  border: 1px solid color-mix(in srgb, var(--cb-border) 80%, transparent);
  background: var(--cb-secondary);
  color: var(--cb-fg-soft);
  font-size: 10.5px;
  font-variant-numeric: tabular-nums;
}

/* === Sidebar Running Session Beam === */
[data-cb-sb-running="true"] {
  position: relative !important;
  isolation: isolate;
  border-radius: 8px;
}

[data-cb-sb-state="waiting"] {
  --cb-stop-0: #D97706;
  --cb-stop-1: #F59E0B;
  --cb-stop-2: #FCD34D;
  --cb-stop-3: #FCD34D;
  --cb-stop-4: #F59E0B;
  --cb-stop-5: #D97706;
}

.cb-sb-beam-layer {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  overflow: hidden;
  z-index: 20;
}

.cb-sb-beam-glow,
.cb-sb-beam-border {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  pointer-events: none;
  overflow: hidden;
}

.cb-sb-beam-border {
  padding: 1.2px;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
}

.cb-sb-fade {
  position: absolute;
  inset: 0;
  pointer-events: none;
  -webkit-mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,.42) 5%, #000 13%, #000 87%, rgba(0,0,0,.42) 95%, transparent 100%);
  mask-image: linear-gradient(90deg, transparent 0%, rgba(0,0,0,.42) 5%, #000 13%, #000 87%, rgba(0,0,0,.42) 95%, transparent 100%);
}

@keyframes cb-sb-sweep {
  0% { transform: translate3d(-65%, 0, 0); opacity: 0.72; }
  50% { opacity: 1; }
  100% { transform: translate3d(105%, 0, 0); opacity: 0.72; }
}

@keyframes cb-sb-pulse-in {
  0%, 100% { opacity: 0.35; transform: scale(0.985); }
  50% { opacity: 0.92; transform: scale(1.01); }
}

@keyframes cb-sb-pulse-out {
  0% { opacity: 0.85; box-shadow: inset 0 0 0 1px var(--cb-stop-1); }
  50% { opacity: 0.38; box-shadow: inset 0 0 14px 1px var(--cb-stop-2); }
  100% { opacity: 0.85; box-shadow: inset 0 0 0 1px var(--cb-stop-1); }
}

.cb-sb-slide {
  position: absolute;
  inset: 0;
  pointer-events: none;
  will-change: transform, opacity;
  animation: cb-sb-sweep calc(2.8s / var(--cb-sb-speed, 1)) linear infinite;
}

.cb-sb-plume,
.cb-sb-edge {
  position: absolute;
  left: 0;
  background: linear-gradient(90deg, transparent 0%, var(--cb-stop-0) 12%, var(--cb-stop-1) 28%, var(--cb-stop-2) 44%, var(--cb-stop-3) 60%, var(--cb-stop-4) 76%, var(--cb-stop-5) 88%, transparent 100%);
}

.cb-sb-plume {
  bottom: -9px;
  width: 54%;
  min-width: 90px;
  max-width: 152px;
  height: 18px;
  filter: blur(9px);
  opacity: 0.38;
}

.cb-sb-edge {
  bottom: -1.5px;
  width: 58%;
  min-width: 98px;
  max-width: 162px;
  height: 4px;
  filter: blur(0.45px);
  opacity: 0.96;
}

.cb-sb-p1,
.cb-sb-p2,
.cb-sb-p3 {
  display: none;
  position: absolute;
  border-radius: 9999px;
  pointer-events: none;
  filter: blur(8px);
}

@keyframes cb-sb-p1 {
  0% { transform: translate3d(-36%, -44%, 0) scale(.78, .86); opacity: .08; }
  24% { transform: translate3d(-8%, -46%, 0) scale(1.2, 1.1); opacity: .94; }
  52% { transform: translate3d(26%, -40%, 0) scale(.96, .94); opacity: .44; }
  74% { transform: translate3d(12%, 42%, 0) scale(.76, .85); opacity: .06; }
  100% { transform: translate3d(-36%, -44%, 0) scale(.78, .86); opacity: .08; }
}

@keyframes cb-sb-p2 {
  0% { transform: translate3d(38%, 44%, 0) scale(.76, .86); opacity: .07; }
  28% { transform: translate3d(12%, 46%, 0) scale(1.22, 1.12); opacity: .96; }
  58% { transform: translate3d(-28%, 42%, 0) scale(1.02, .96); opacity: .48; }
  80% { transform: translate3d(-12%, -42%, 0) scale(.75, .85); opacity: .06; }
  100% { transform: translate3d(38%, 44%, 0) scale(.76, .86); opacity: .07; }
}

@keyframes cb-sb-p3 {
  0% { transform: translate3d(44%, -26%, 0) scale(.78, .88); opacity: .06; }
  22% { transform: translate3d(32%, -44%, 0) scale(1.16, 1.08); opacity: .92; }
  46% { transform: translate3d(42%, 32%, 0) scale(.88, .94); opacity: .22; }
  68% { transform: translate3d(-34%, 44%, 0) scale(1.18, 1.1); opacity: .88; }
  88% { transform: translate3d(-44%, -22%, 0) scale(.8, .86); opacity: .12; }
  100% { transform: translate3d(44%, -26%, 0) scale(.78, .88); opacity: .06; }
}

.cb-sb-beam-layer[data-style="inner-pulse"] .cb-sb-slide,
.cb-sb-beam-layer[data-style="outer-pulse"] .cb-sb-slide {
  display: none;
}

.cb-sb-beam-layer[data-style="inner-pulse"] .cb-sb-p1,
.cb-sb-beam-layer[data-style="inner-pulse"] .cb-sb-p2,
.cb-sb-beam-layer[data-style="inner-pulse"] .cb-sb-p3,
.cb-sb-beam-layer[data-style="outer-pulse"] .cb-sb-p1,
.cb-sb-beam-layer[data-style="outer-pulse"] .cb-sb-p2,
.cb-sb-beam-layer[data-style="outer-pulse"] .cb-sb-p3 {
  display: block;
  inset: -14px 10%;
}

.cb-sb-beam-layer[data-style="inner-pulse"] .cb-sb-p1,
.cb-sb-beam-layer[data-style="outer-pulse"] .cb-sb-p1 {
  background: radial-gradient(circle, var(--cb-stop-0) 0%, transparent 66%);
  animation: cb-sb-p1 calc(4.2s / var(--cb-sb-speed, 1)) ease-in-out infinite;
}

.cb-sb-beam-layer[data-style="inner-pulse"] .cb-sb-p2,
.cb-sb-beam-layer[data-style="outer-pulse"] .cb-sb-p2 {
  background: radial-gradient(circle, var(--cb-stop-2) 0%, transparent 66%);
  animation: cb-sb-p2 calc(4.6s / var(--cb-sb-speed, 1)) ease-in-out infinite;
}

.cb-sb-beam-layer[data-style="inner-pulse"] .cb-sb-p3,
.cb-sb-beam-layer[data-style="outer-pulse"] .cb-sb-p3 {
  background: radial-gradient(circle, var(--cb-stop-4) 0%, transparent 66%);
  animation: cb-sb-p3 calc(5.0s / var(--cb-sb-speed, 1)) ease-in-out infinite;
}

.cb-sb-beam-layer[data-style="inner-pulse"] .cb-sb-beam-glow {
  background: linear-gradient(120deg, color-mix(in srgb, var(--cb-stop-0) 14%, transparent), color-mix(in srgb, var(--cb-stop-2) 18%, transparent), color-mix(in srgb, var(--cb-stop-4) 14%, transparent));
  animation: cb-sb-pulse-in calc(2.4s / var(--cb-sb-speed, 1)) ease-in-out infinite;
}

.cb-sb-beam-layer[data-style="inner-pulse"] .cb-sb-beam-border {
  background: linear-gradient(120deg, var(--cb-stop-0), var(--cb-stop-2), var(--cb-stop-4));
  animation: cb-sb-pulse-in calc(2.4s / var(--cb-sb-speed, 1)) ease-in-out infinite;
}

.cb-sb-beam-layer[data-style="outer-pulse"] .cb-sb-beam-border {
  background: linear-gradient(90deg, var(--cb-stop-0), var(--cb-stop-2), var(--cb-stop-4), var(--cb-stop-0));
  animation: cb-sb-pulse-out calc(2.1s / var(--cb-sb-speed, 1)) ease-in-out infinite;
}

.cb-sb-unread-dot {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: var(--cb-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--cb-primary) 26%, transparent);
  pointer-events: none;
  z-index: 21;
  transition: opacity 120ms ease;
}

[data-app-action-sidebar-thread-row]:hover .cb-sb-unread-dot {
  opacity: 0;
}

[data-cb-sb-has-popout="true"] {
  position: relative !important;
}

.cb-sb-popout-btn {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid var(--cb-border);
  background: color-mix(in srgb, var(--cb-card) 92%, transparent);
  color: var(--cb-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  z-index: 25;
  transition: opacity 120ms ease, background 120ms ease, color 120ms ease;
}

[data-app-action-sidebar-thread-row]:hover .cb-sb-popout-btn,
[data-app-action-sidebar-thread-row]:focus-within .cb-sb-popout-btn,
.cb-sb-popout-btn:focus-visible {
  opacity: 1;
  pointer-events: auto;
}

.cb-sb-popout-btn:hover {
  background: var(--cb-secondary);
  color: var(--cb-fg);
}

.cb-run-popout-btn {
  width: 20px;
  height: 20px;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--cb-muted);
  flex-shrink: 0;
  opacity: 0;
  cursor: pointer;
  transition: opacity 120ms ease, background 120ms ease, color 120ms ease;
}

.cb-run-item:hover .cb-run-popout-btn,
.cb-run-item:focus-within .cb-run-popout-btn {
  opacity: 0.9;
}

.cb-run-popout-btn:hover {
  opacity: 1;
  background: color-mix(in srgb, var(--cb-fg) 10%, transparent);
  color: var(--cb-fg);
}

/* === Sidebar Running & Unread Monitor Group === */
.cb-run-group {
  margin: 4px 8px 8px;
  padding: 6px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--cb-border) 75%, transparent);
  background: color-mix(in srgb, var(--cb-secondary) 55%, transparent);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cb-run-sec {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.cb-run-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 2px 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--cb-muted);
}

.cb-run-head-left {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.cb-run-count {
  padding: 0 6px;
  border-radius: 9999px;
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  background: color-mix(in srgb, var(--cb-fg) 10%, transparent);
  color: var(--cb-fg-soft);
}

.cb-run-clear-btn {
  border: 0;
  background: transparent;
  color: var(--cb-muted);
  font-size: 12px;
  padding: 1px 6px;
  border-radius: 5px;
  cursor: pointer;
}

.cb-run-clear-btn:hover {
  background: color-mix(in srgb, var(--cb-fg) 8%, transparent);
  color: var(--cb-fg);
}

.cb-run-item {
  position: relative;
  width: 100%;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 6px 8px;
  border: 0;
  border-radius: 8px;
  background: color-mix(in srgb, var(--cb-card) 65%, transparent);
  color: var(--cb-fg-soft);
  font-size: 14px;
  line-height: 1.35;
  text-align: left;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;
}

.cb-run-item:hover {
  background: color-mix(in srgb, var(--cb-fg) 8%, var(--cb-card));
  color: var(--cb-fg);
}

.cb-run-item-read {
  opacity: 0.72;
}

.cb-run-item-read:hover {
  opacity: 1;
}

.cb-run-dot {
  width: 6px;
  height: 6px;
  border-radius: 9999px;
  flex-shrink: 0;
  background: var(--cb-success);
}

.cb-run-dot[data-state="waiting"] {
  background: var(--cb-warning);
}

.cb-run-dot[data-state="unread"] {
  background: var(--cb-primary);
}

.cb-run-dot[data-state="read"] {
  background: var(--cb-muted);
  opacity: 0.65;
}

.cb-run-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cb-run-meta {
  font-size: 12px;
  color: var(--cb-muted);
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;
}

.cb-run-dismiss-btn {
  width: 18px;
  height: 18px;
  border-radius: 5px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--cb-muted);
  font-size: 13px;
  line-height: 1;
  flex-shrink: 0;
  opacity: 0;
  cursor: pointer;
  transition: opacity 120ms ease, background 120ms ease, color 120ms ease;
}

.cb-run-item:hover .cb-run-dismiss-btn,
.cb-run-dismiss-btn:focus-visible {
  opacity: 0.9;
}

.cb-run-dismiss-btn:hover {
  opacity: 1;
  background: color-mix(in srgb, var(--cb-error) 16%, transparent);
  color: var(--cb-error);
}

/* === Turn Footer Stats === */
.cb-turn-stats {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 6px;
  padding: 2px 9px;
  border-radius: 9999px;
  background: color-mix(in srgb, var(--cb-secondary) 68%, transparent);
  color: var(--cb-muted);
  font-size: 11px;
  font-variant-numeric: tabular-nums;
}

.cb-copy-mini-btn {
  border: 1px solid var(--cb-border);
  background: var(--cb-secondary);
  color: var(--cb-fg-soft);
  border-radius: 6px;
  padding: 2px 7px;
  font-size: 10.5px;
  cursor: pointer;
}

.cb-copy-mini-btn:hover {
  color: var(--cb-fg);
  border-color: color-mix(in srgb, var(--cb-fg) 24%, transparent);
}

/* === Compact Layout & User Bubble Tinting === */
html.cb-compact [data-turn-key] p,
html.cb-compact [data-turn-key] li,
html.cb-compact [data-message-author-role] p,
html.cb-compact [data-message-author-role] li {
  line-height: 1.42 !important;
}

html.cb-compact [data-turn-key] p + p,
html.cb-compact [data-message-author-role] p + p {
  margin-top: 0.45em !important;
}

html.cb-bubble-tint [data-message-author-role="user"] > div,
html.cb-bubble-tint [data-message-author-role="user"] .cb-mock-user-bubble {
  background-color: color-mix(in srgb, var(--cb-bubble-tint) var(--cb-bubble-strength), var(--cb-secondary)) !important;
  border: 1px solid color-mix(in srgb, var(--cb-bubble-tint) 34%, transparent) !important;
  border-radius: 14px;
}

/* === Left Navigation Rail Trigger & Dashboard / Settings Modal === */
.cb-rail-btn {
  position: relative;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--cb-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: background 140ms ease, color 140ms ease, transform 120ms ease;
}

.cb-rail-btn:hover {
  background: color-mix(in srgb, var(--cb-fg) 10%, transparent);
  color: var(--cb-fg);
}

.cb-rail-btn-titlebar {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  -webkit-app-region: no-drag;
}

.cb-rail-btn[data-active="true"] {
  background: color-mix(in srgb, var(--cb-primary) 16%, transparent);
  color: var(--cb-primary);
}

.cb-page {
  position: fixed;
  z-index: 45;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  overflow: hidden;
  background: var(--cb-bg);
  color: var(--cb-fg);
  font-size: 13px;
  box-sizing: border-box;
  animation: cb-pop-in 120ms ease-out both;
}

html.cb-wallpaper-active .cb-page {
  background: transparent;
  backdrop-filter: blur(18px);
}

.cb-page-header-wrap {
  position: relative;
  z-index: 5;
  width: 100%;
  box-sizing: border-box;
  padding: 16px 28px 12px;
  border-bottom: 1px solid color-mix(in srgb, var(--cb-border) 55%, transparent);
  transition: border-color 140ms ease;
}

.cb-page-header-wrap[data-scrolled="true"] {
  border-bottom-color: var(--cb-border);
}

.cb-page-header {
  width: 100%;
  max-width: 920px;
  margin-inline: auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}

.cb-page-title-wrap {
  display: inline-flex;
  align-items: center;
  gap: 10px;
}

.cb-page-icon {
  width: 30px;
  height: 30px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--cb-primary) 13%, var(--cb-card));
  border: 1px solid color-mix(in srgb, var(--cb-primary) 24%, transparent);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.cb-page-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: -0.02em;
  line-height: 1.25;
  color: var(--cb-fg);
}

.cb-page-toolbar {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.cb-page-tabs {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 2px;
  min-height: 32px;
  border-radius: 9999px;
  border: 1px solid var(--cb-border);
  background: color-mix(in srgb, var(--cb-secondary) 55%, transparent);
  box-sizing: border-box;
}

.cb-page-tab {
  min-height: 26px;
  padding: 0 12px;
  border-radius: 9999px;
  border: 0;
  background: transparent;
  color: var(--cb-muted);
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 120ms ease, color 120ms ease;
}

.cb-page-tab:hover {
  color: var(--cb-fg);
}

.cb-page-tab[data-active="true"] {
  background: var(--cb-card);
  color: var(--cb-fg);
  font-weight: 600;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.14);
}

.cb-page-close-btn {
  height: 30px;
  padding: 0 11px;
  border-radius: 8px;
  border: 1px solid var(--cb-border);
  background: var(--cb-card);
  color: var(--cb-fg-soft);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
}

.cb-page-close-btn:hover {
  background: var(--cb-secondary);
  color: var(--cb-fg);
  border-color: color-mix(in srgb, var(--cb-fg) 22%, transparent);
}

.cb-page-content {
  min-height: 0;
  overflow-y: auto;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
  padding: 18px 28px 36px;
}

.cb-page-inner {
  width: 100%;
  max-width: 920px;
  margin-inline: auto;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.cb-page-body-settings {
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding-top: 12px;
}

.cb-page .cb-subtabs-bar {
  width: 100%;
  max-width: 976px;
  margin-inline: auto;
  padding: 0 28px 12px;
  box-sizing: border-box;
}

.cb-page .cb-settings-content {
  padding: 14px 28px 36px;
}

.cb-page .cb-setting-section {
  width: 100%;
  max-width: 920px;
  margin-inline: auto;
  gap: 12px;
}

.cb-page .cb-textarea {
  min-height: 220px;
}

.cb-page .cb-wp-grid {
  grid-template-columns: repeat(auto-fill, minmax(156px, 1fr));
  gap: 12px;
}
}

.cb-rail-btn:active {
  transform: scale(0.95);
}

.cb-rail-btn-fallback {
  position: fixed;
  left: 8px;
  bottom: 16px;
  z-index: 99990;
  background: color-mix(in srgb, var(--cb-card) 88%, transparent);
  border: 1px solid var(--cb-border);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.14);
}

.cb-rail-tip {
  position: fixed;
  z-index: 99999;
  padding: 5px 9px;
  border-radius: 8px;
  border: 1px solid var(--cb-border);
  background: var(--cb-card);
  color: var(--cb-fg);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
  pointer-events: none;
  box-shadow: var(--cb-shadow);
  animation: cb-pop-in 110ms ease-out both;
}

.cb-fab-dot {
  width: 7px;
  height: 7px;
  border-radius: 9999px;
  background: linear-gradient(135deg, #4285f4, #a855f7, #ec4899);
}

.cb-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 99999;
  background: rgba(0, 0, 0, 0.46);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  animation: cb-pop-in 140ms ease-out both;
}

.cb-modal {
  width: min(860px, 100%);
  height: min(82vh, 660px);
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  border: 1px solid var(--cb-border);
  background: var(--cb-card);
  color: var(--cb-fg);
  box-shadow: var(--cb-shadow);
  overflow: hidden;
  font-size: 13px;
}

.cb-modal-header {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 18px;
  border-bottom: 1px solid var(--cb-border);
}

.cb-modal-tabs {
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: var(--cb-secondary);
}

.cb-tab-btn {
  padding: 5px 12px;
  border-radius: 7px;
  border: 0;
  background: transparent;
  color: var(--cb-muted);
  font-size: 12.5px;
  font-weight: 500;
  cursor: pointer;
}

.cb-tab-btn[data-active="true"] {
  background: var(--cb-card);
  color: var(--cb-fg);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
}

.cb-modal-body {
  flex: 1 1 auto;
  min-height: 0;
  padding: 16px 18px 20px;
  overflow-y: auto;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.cb-modal-body-settings {
  overflow: hidden;
  padding: 12px 18px 0;
  gap: 0;
}

.cb-close-btn {
  width: 28px;
  height: 28px;
  border-radius: 8px;
  border: 0;
  background: transparent;
  color: var(--cb-muted);
  font-size: 16px;
  cursor: pointer;
}

.cb-close-btn:hover {
  background: var(--cb-secondary);
  color: var(--cb-fg);
}

.cb-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

@media (max-width: 680px) {
  .cb-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.cb-card {
  border: 1px solid var(--cb-border);
  border-radius: 12px;
  padding: 12px 14px;
  background: color-mix(in srgb, var(--cb-secondary) 36%, transparent);
}

.cb-kpi-label {
  font-size: 11.5px;
  color: var(--cb-muted);
  margin-bottom: 4px;
}

.cb-kpi-value {
  font-size: 20px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.cb-kpi-sub {
  font-size: 11px;
  color: var(--cb-muted);
  margin-top: 2px;
}

.cb-heatmap-wrap {
  display: grid;
  grid-template-columns: repeat(53, minmax(0, 1fr));
  gap: 3px;
}

.cb-heatmap-col {
  display: grid;
  grid-template-rows: repeat(7, 10px);
  gap: 3px;
}

.cb-heatmap-cell {
  border-radius: 2px;
  background: color-mix(in srgb, var(--cb-fg) 7%, transparent);
}

.cb-heatmap-cell[data-level="1"] { background: color-mix(in srgb, var(--cb-primary) 28%, transparent); }
.cb-heatmap-cell[data-level="2"] { background: color-mix(in srgb, var(--cb-primary) 52%, transparent); }
.cb-heatmap-cell[data-level="3"] { background: color-mix(in srgb, var(--cb-primary) 76%, transparent); }
.cb-heatmap-cell[data-level="4"] { background: var(--cb-primary); }

.cb-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.cb-table th {
  text-align: left;
  font-weight: 500;
  color: var(--cb-muted);
  padding: 6px 8px;
  border-bottom: 1px solid var(--cb-border);
}

.cb-table td {
  padding: 7px 8px;
  border-bottom: 1px solid color-mix(in srgb, var(--cb-border) 55%, transparent);
}

.cb-setting-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cb-section-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--cb-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.cb-setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  min-height: 48px;
  padding: 10px 14px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--cb-border) 55%, transparent);
  background: color-mix(in srgb, var(--cb-secondary) 42%, transparent);
}

.cb-setting-title {
  font-weight: 500;
  color: var(--cb-fg);
}

.cb-setting-desc {
  font-size: 11.5px;
  color: var(--cb-muted);
  margin-top: 2px;
}

.cb-control-group {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex-wrap: wrap;
  flex-shrink: 0;
}

.cb-btn {
  height: 30px;
  min-width: 108px;
  padding: 0 12px;
  border-radius: 8px;
  border: 1px solid var(--cb-border);
  background: var(--cb-card);
  color: var(--cb-fg);
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  white-space: nowrap;
  transition: background 140ms ease, border-color 140ms ease;
}

.cb-btn:hover {
  background: color-mix(in srgb, var(--cb-fg) 7%, var(--cb-card));
  border-color: color-mix(in srgb, var(--cb-fg) 22%, transparent);
}

.cb-select {
  -webkit-appearance: none;
  appearance: none;
  height: 30px;
  min-width: 112px;
  padding: 0 28px 0 10px;
  border-radius: 8px;
  border: 1px solid var(--cb-border);
  background-color: var(--cb-card);
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%238b95a5' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 9px center;
  background-size: 12px 12px;
  color: var(--cb-fg);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.cb-select:hover {
  border-color: color-mix(in srgb, var(--cb-fg) 24%, transparent);
}

.cb-btn-primary {
  background: var(--cb-primary);
  color: #ffffff;
  border-color: transparent;
}

.cb-btn-primary:hover {
  background: color-mix(in srgb, var(--cb-primary) 88%, #000);
  border-color: transparent;
}

.cb-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.cb-btn:disabled:hover {
  background: var(--cb-card);
  border-color: var(--cb-border);
}

.cb-btn-primary:disabled:hover {
  background: var(--cb-primary);
  border-color: transparent;
}

.cb-slider-wrap {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
  min-width: 210px;
}

.cb-slider {
  -webkit-appearance: none;
  appearance: none;
  width: 156px;
  height: 20px;
  margin: 0;
  padding: 0;
  background: transparent;
  cursor: pointer;
  outline: none;
}

.cb-slider::-webkit-slider-runnable-track {
  height: 4px;
  border-radius: 9999px;
  background: linear-gradient(
    to right,
    var(--cb-primary) var(--cb-slider-pct, 50%),
    color-mix(in srgb, var(--cb-fg) 22%, transparent) var(--cb-slider-pct, 50%)
  );
}

.cb-slider::-webkit-slider-thumb {
  -webkit-appearance: none;
  appearance: none;
  width: 14px;
  height: 14px;
  border-radius: 9999px;
  margin-top: -5px;
  background: var(--cb-primary);
  border: 2px solid var(--cb-card);
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.35);
  transition: transform 120ms ease;
}

.cb-slider:hover::-webkit-slider-thumb {
  transform: scale(1.12);
}

.cb-slider-val {
  min-width: 44px;
  text-align: right;
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--cb-fg-soft);
}

.cb-switch {
  position: relative;
  width: 36px;
  height: 20px;
  border-radius: 9999px;
  border: 0;
  background: color-mix(in srgb, var(--cb-fg) 22%, transparent);
  cursor: pointer;
  transition: background 140ms ease;
  flex-shrink: 0;
}

.cb-switch[data-checked="true"] {
  background: var(--cb-primary);
}

.cb-switch::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 16px;
  height: 16px;
  border-radius: 9999px;
  background: #ffffff;
  transition: transform 140ms ease;
}

.cb-switch[data-checked="true"]::after {
  transform: translateX(16px);
}

.cb-swatch-row {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 6px;
  flex-wrap: wrap;
}

.cb-swatch-pill {
  height: 28px;
  min-width: 68px;
  padding: 0 10px;
  border-radius: 9999px;
  border: 1px solid var(--cb-border);
  background: var(--cb-card);
  color: var(--cb-fg-soft);
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  cursor: pointer;
  transition: border-color 140ms ease, background 140ms ease, color 140ms ease;
}

.cb-swatch-pill:hover {
  border-color: color-mix(in srgb, var(--cb-fg) 25%, transparent);
  color: var(--cb-fg);
}

.cb-swatch-pill[data-active="true"] {
  border-color: var(--cb-primary);
  background: color-mix(in srgb, var(--cb-primary) 16%, transparent);
  color: var(--cb-fg);
  font-weight: 600;
}

.cb-swatch-dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.cb-chip-toggle {
  min-width: 80px;
}

.cb-textarea {
  width: 100%;
  min-height: 110px;
  border-radius: 8px;
  border: 1px solid var(--cb-border);
  background: var(--cb-bg);
  color: var(--cb-fg);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  padding: 8px 10px;
  resize: vertical;
  box-sizing: border-box;
}

.cb-quota-segs {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.cb-quota-seg {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.cb-quota-tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 0 4px;
  height: 14px;
  border-radius: 4px;
  font-size: 9.5px;
  font-weight: 700;
  line-height: 1;
  letter-spacing: 0.01em;
  background: color-mix(in srgb, currentColor 14%, transparent);
  opacity: 0.88;
}

.cb-quota-val {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.cb-quota-div {
  width: 1px;
  height: 10px;
  background: color-mix(in srgb, var(--cb-fg) 22%, transparent);
  opacity: 0.85;
}

.cb-subtabs-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 0;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--cb-border);
}

.cb-settings-content {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
  padding: 12px 2px 18px 0;
}

.cb-subtabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.cb-subtab-btn {
  appearance: none;
  border: 1px solid transparent;
  background: transparent;
  color: var(--cb-muted);
  border-radius: 7px;
  padding: 5px 11px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.14s ease, color 0.14s ease, border-color 0.14s ease;
}

.cb-subtab-btn:hover {
  color: var(--cb-fg);
  background: var(--cb-secondary);
}

.cb-subtab-btn.is-active {
  background: var(--cb-secondary);
  border-color: var(--cb-border);
  color: var(--cb-fg);
}

.cb-search-input {
  min-width: 190px;
  flex: 0 1 230px;
  height: 29px;
  border-radius: 8px;
  border: 1px solid var(--cb-border);
  background: var(--cb-bg);
  color: var(--cb-fg);
  font-size: 12px;
  padding: 0 10px;
  outline: none;
  box-sizing: border-box;
  transition: border-color 0.14s ease;
}

.cb-search-input::placeholder {
  color: var(--cb-muted);
  opacity: 0.75;
}

.cb-search-input:focus {
  border-color: var(--cb-primary);
}

.cb-badge-ok {
  background: color-mix(in srgb, var(--cb-success) 16%, transparent);
  color: var(--cb-success);
}

.cb-reset-card {
  margin: 4px 4px 6px;
  padding: 9px 10px;
  border-radius: 9px;
  border: 1px solid var(--cb-border);
  background: color-mix(in srgb, var(--cb-secondary) 55%, transparent);
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.cb-reset-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.cb-reset-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--cb-fg);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.cb-reset-refresh {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  border: 0;
  background: transparent;
  color: var(--cb-muted);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  padding: 0;
  transition: background 120ms ease, color 120ms ease;
}

.cb-reset-refresh:hover:not(:disabled) {
  background: var(--cb-secondary);
  color: var(--cb-fg);
}

.cb-reset-refresh:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.cb-reset-meta {
  font-size: 11px;
  color: var(--cb-muted);
  line-height: 1.4;
}

.cb-reset-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
}

.cb-reset-btn {
  height: 27px;
  padding: 0 11px;
  border-radius: 7px;
  border: 1px solid var(--cb-border);
  background: var(--cb-bg);
  color: var(--cb-fg);
  font-size: 11.5px;
  font-weight: 600;
  cursor: pointer;
  transition: opacity 120ms ease, filter 120ms ease;
}

.cb-reset-btn:hover:not(:disabled) {
  filter: brightness(1.06);
}

.cb-reset-btn-primary {
  background: var(--cb-primary);
  border-color: transparent;
  color: #fff;
}

.cb-reset-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.cb-reset-msg {
  font-size: 11px;
  line-height: 1.4;
  padding: 6px 8px;
  border-radius: 7px;
  background: var(--cb-secondary);
  color: var(--cb-fg-soft);
}

.cb-reset-msg-ok {
  background: color-mix(in srgb, var(--cb-success) 14%, transparent);
  color: var(--cb-success);
}

.cb-reset-msg-warn {
  background: color-mix(in srgb, var(--cb-warning) 14%, transparent);
  color: var(--cb-warning);
}

.cb-reset-msg-err {
  background: color-mix(in srgb, var(--cb-error) 14%, transparent);
  color: var(--cb-error);
}

.cb-confirm-modal {
  width: min(420px, 100%);
  height: auto;
  max-height: min(80vh, 420px);
}

.cb-confirm-body {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--cb-fg-soft);
}

.cb-confirm-summary {
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid var(--cb-border);
  background: color-mix(in srgb, var(--cb-secondary) 55%, transparent);
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cb-confirm-footer {
  padding: 12px 18px 16px;
  border-top: 1px solid var(--cb-border);
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}

.cb-wallpaper-layer {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  overflow: hidden;
  background: #f8fafc;
}

html.cb-dark .cb-wallpaper-layer,
.dark .cb-wallpaper-layer {
  background: #141416;
}

.cb-wallpaper-img {
  position: absolute;
  inset: -24px;
  background-position: center center;
  background-repeat: no-repeat;
  background-size: var(--cb-wp-fit, cover);
  opacity: var(--cb-wp-opacity, 0.32);
  filter: blur(var(--cb-wp-blur, 0px));
  transition: opacity 180ms ease, filter 180ms ease;
}

.cb-wallpaper-scrim {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.08) 0%, rgba(255, 255, 255, 0.16) 100%);
}

html.cb-dark .cb-wallpaper-scrim,
.dark .cb-wallpaper-scrim {
  background: linear-gradient(180deg, rgba(14, 15, 18, 0.18) 0%, rgba(14, 15, 18, 0.32) 100%);
}

html.cb-wallpaper-active body {
  background: transparent !important;
}

html.cb-wallpaper-active [data-app-shell-surface-backing="true"] {
  background: color-mix(in srgb, var(--cb-bg) 22%, transparent) !important;
}

html.cb-wallpaper-active [data-app-shell-main-surface] {
  background: transparent !important;
}

.cb-wp-card-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.cb-wp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.cb-wp-error {
  font-size: 11.5px;
  color: var(--cb-error);
  padding: 5px 8px;
  border-radius: 7px;
  background: color-mix(in srgb, var(--cb-error) 12%, transparent);
}

.cb-wp-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--cb-secondary) 55%, transparent);
}

.cb-wp-ctrl-item {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.cb-wp-ctrl-label {
  font-size: 11.5px;
  color: var(--cb-muted);
  white-space: nowrap;
}

.cb-wp-empty {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 18px 12px;
  border-radius: 10px;
  border: 1px dashed var(--cb-border);
  background: transparent;
  cursor: pointer;
  transition: border-color 140ms ease, background 140ms ease;
}

.cb-wp-empty:hover {
  border-color: var(--cb-primary);
  background: color-mix(in srgb, var(--cb-primary) 6%, transparent);
}

.cb-wp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(128px, 1fr));
  gap: 10px;
}

.cb-wp-item {
  position: relative;
  display: flex;
  flex-direction: column;
  border-radius: 10px;
  border: 1.5px solid var(--cb-border);
  background: var(--cb-card);
  overflow: hidden;
  cursor: pointer;
  transition: border-color 140ms ease, transform 120ms ease, box-shadow 140ms ease;
}

.cb-wp-item:hover {
  border-color: color-mix(in srgb, var(--cb-primary) 60%, var(--cb-border));
}

.cb-wp-item[data-active="true"] {
  border-color: var(--cb-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--cb-primary) 22%, transparent);
}

.cb-wp-thumb {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 10;
  background: var(--cb-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.cb-wp-img-el {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cb-wp-none-thumb {
  background: repeating-linear-gradient(
    -45deg,
    color-mix(in srgb, var(--cb-secondary) 80%, transparent),
    color-mix(in srgb, var(--cb-secondary) 80%, transparent) 8px,
    transparent 8px,
    transparent 16px
  );
  color: var(--cb-muted);
  font-size: 12px;
  font-weight: 600;
}

.cb-wp-missing,
.cb-wp-loading {
  font-size: 11px;
  color: var(--cb-muted);
  padding: 0 6px;
  text-align: center;
}

.cb-wp-missing {
  color: var(--cb-warning);
}

.cb-wp-active-badge {
  position: absolute;
  left: 6px;
  top: 6px;
  padding: 2px 6px;
  border-radius: 9999px;
  background: var(--cb-primary);
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.2;
}

.cb-wp-remove {
  position: absolute;
  right: 5px;
  top: 5px;
  width: 20px;
  height: 20px;
  border-radius: 9999px;
  border: 0;
  background: rgba(15, 23, 42, 0.68);
  color: #fff;
  font-size: 13px;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0;
  transition: opacity 120ms ease, background 120ms ease;
}

.cb-wp-item:hover .cb-wp-remove,
.cb-wp-remove:focus-visible {
  opacity: 1;
}

.cb-wp-remove:hover {
  background: var(--cb-error);
}

.cb-wp-name {
  padding: 6px 8px;
  font-size: 11.5px;
  color: var(--cb-fg);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* === Usage Overview Filter & Compact Split Distribution === */
.cb-filter-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 12px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--cb-primary) 38%, transparent);
  background: color-mix(in srgb, var(--cb-primary) 12%, transparent);
  font-size: 12px;
}

.cb-filter-chip {
  font-weight: 600;
  color: var(--cb-fg);
}

.cb-filter-clear-btn {
  border: 1px solid var(--cb-border);
  background: var(--cb-card);
  color: var(--cb-fg-soft);
  border-radius: 7px;
  padding: 2px 9px;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
}

.cb-filter-clear-btn:hover {
  color: var(--cb-fg);
  border-color: var(--cb-primary);
}

.cb-dist-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

@media (max-width: 680px) {
  .cb-dist-grid {
    grid-template-columns: 1fr;
  }
}

.cb-dist-card {
  display: flex;
  flex-direction: column;
}

.cb-dist-body {
  display: flex;
  align-items: center;
  gap: 14px;
}

.cb-donut-svg {
  width: 86px;
  height: 86px;
  flex-shrink: 0;
}

.cb-dist-legend {
  flex: 1;
  min-width: 0;
  max-height: 112px;
  overflow-y: auto;
  scrollbar-width: thin;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.cb-dist-row {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 3px 6px;
  border-radius: 6px;
  font-size: 11.5px;
  cursor: pointer;
  transition: background 120ms ease, opacity 140ms ease;
}

.cb-dist-row:hover,
.cb-dist-row[data-active="true"] {
  background: color-mix(in srgb, var(--cb-primary) 14%, transparent);
}

.cb-dist-row[data-dimmed="true"] {
  opacity: 0.48;
}

.cb-dist-dot {
  width: 8px;
  height: 8px;
  border-radius: 9999px;
  flex-shrink: 0;
}

.cb-dist-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--cb-fg-soft);
  font-weight: 500;
}

.cb-dist-val {
  color: var(--cb-muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.cb-table-row-clickable {
  cursor: pointer;
  transition: background 120ms ease;
}

.cb-table-row-clickable:hover {
  background: color-mix(in srgb, var(--cb-fg) 5%, transparent);
}

.cb-table-row-clickable[data-active="true"] {
  background: color-mix(in srgb, var(--cb-primary) 14%, transparent);
}

/* === Hide Native Sidebar Running Spinner === */
html.cb-hide-sb-spinner [data-app-action-sidebar-thread-row] [data-loading-indicator],
html.cb-hide-sb-spinner [data-app-action-sidebar-thread-row] [class*="animate-spin"] {
  display: none !important;
}

/* === Nested Settings Tabs, Grouped Cards & Sub-Drawers === */
.cb-settings-nav {
  flex-shrink: 0;
  width: 100%;
  max-width: 976px;
  margin-inline: auto;
  padding: 0 28px 12px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  flex-wrap: wrap;
  border-bottom: 1px solid var(--cb-border);
}

.cb-settings-tabs {
  flex: 0 1 auto;
  max-width: 100%;
  overflow-x: auto;
  scrollbar-width: none;
}

.cb-settings-tabs::-webkit-scrollbar {
  display: none;
}

.cb-search-wrap {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 190px;
  max-width: 260px;
  flex: 1 1 210px;
  height: 32px;
  padding: 0 8px 0 10px;
  border-radius: 8px;
  border: 1px solid var(--cb-border);
  background: var(--cb-card);
  color: var(--cb-muted);
  box-sizing: border-box;
  transition: border-color 140ms ease, box-shadow 140ms ease;
}

.cb-search-wrap:focus-within {
  border-color: var(--cb-primary);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--cb-primary) 16%, transparent);
}

.cb-search-input-inner {
  width: 100%;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  color: var(--cb-fg);
  font: inherit;
  font-size: 12.5px;
}

.cb-search-input-inner::-webkit-search-cancel-button {
  -webkit-appearance: none;
  appearance: none;
}

.cb-search-clear-btn {
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 9999px;
  background: transparent;
  color: var(--cb-muted);
  font-size: 14px;
  line-height: 1;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
}

.cb-search-clear-btn:hover {
  background: color-mix(in srgb, var(--cb-fg) 10%, transparent);
  color: var(--cb-fg);
}

.cb-section-block {
  display: flex;
  flex-direction: column;
}

.cb-section-heading {
  margin: 0 0 8px 2px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--cb-fg);
}

.cb-group-card {
  border-radius: 12px;
  border: 1px solid var(--cb-border);
  background: color-mix(in srgb, var(--cb-secondary) 28%, var(--cb-card));
  overflow: hidden;
  display: flex;
  flex-direction: column;
}

.cb-group-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 13px 16px;
  border-bottom: 1px solid color-mix(in srgb, var(--cb-border) 62%, transparent);
}

.cb-group-card > :last-child {
  border-bottom: 0;
}

.cb-sub-drawer {
  padding: 12px 16px 14px;
  background: color-mix(in srgb, var(--cb-secondary) 52%, transparent);
  border-bottom: 1px solid color-mix(in srgb, var(--cb-border) 62%, transparent);
  display: flex;
  flex-direction: column;
  gap: 11px;
}

.cb-sub-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}

.cb-sub-row-sep {
  padding-top: 10px;
  border-top: 1px solid color-mix(in srgb, var(--cb-border) 58%, transparent);
}

.cb-sub-title {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--cb-fg);
  line-height: 1.4;
}

.cb-bubble-color-pill {
  position: relative;
  height: 28px;
  padding: 0 10px;
  border-radius: 9999px;
  border: 1px solid var(--cb-border);
  background: var(--cb-card);
  color: var(--cb-fg-soft);
  font-size: 12px;
  font-weight: 500;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  overflow: hidden;
}

.cb-bubble-color-pill[data-active="true"] {
  border-color: var(--cb-primary);
  background: color-mix(in srgb, var(--cb-primary) 16%, transparent);
  color: var(--cb-fg);
  font-weight: 600;
}

.cb-bubble-color-pill input[type="color"] {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0;
  cursor: pointer;
  border: 0;
  padding: 0;
}

.cb-bubble-stage {
  display: flex;
  justify-content: flex-end;
  padding: 12px 14px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--cb-border) 82%, transparent);
  background: var(--cb-bg);
}

.cb-bubble-preview {
  max-width: 82%;
  padding: 8px 13px;
  border-radius: 14px;
  font-size: 13px;
  color: var(--cb-fg);
  background-color: color-mix(in srgb, var(--cb-bubble-tint, var(--cb-primary)) var(--cb-bubble-strength, 22%), var(--cb-secondary));
  border: 1px solid color-mix(in srgb, var(--cb-bubble-tint, var(--cb-primary)) 34%, transparent);
}

.cb-beam-stage {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px 18px;
  border-radius: 10px;
  border: 1px solid color-mix(in srgb, var(--cb-border) 82%, transparent);
  background: var(--cb-bg);
}

.cb-beam-sample {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  width: 100%;
  max-width: 340px;
  padding: 8px 12px;
  border-radius: 9px;
  background: var(--cb-card);
  border: 1px solid color-mix(in srgb, var(--cb-border) 72%, transparent);
  font-size: 13px;
  color: var(--cb-fg);
  box-sizing: border-box;
}

.cb-config-feedback {
  margin-top: 6px;
  font-size: 12px;
  font-weight: 500;
}

.cb-config-feedback[data-tone="ok"] {
  color: var(--cb-success);
}

.cb-config-feedback[data-tone="error"] {
  color: var(--cb-error);
}

.cb-discount-pill {
  display: inline-block;
  padding: 1px 6px;
  border-radius: 9999px;
  font-size: 10.5px;
  font-weight: 600;
  background: color-mix(in srgb, var(--cb-success) 15%, transparent);
  color: var(--cb-success);
}

.cb-usage-toolbar,
.cb-usage-inline,
.cb-usage-segments {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.cb-usage-select,
.cb-usage-inline input {
  min-height: 32px;
  border-radius: 999px;
  background-color: var(--cb-secondary);
}

.cb-usage-inline input {
  border: 1px solid var(--cb-border);
  color: var(--cb-fg);
  box-sizing: border-box;
  padding: 4px 10px;
  font: inherit;
}

.cb-usage-pill,
.cb-usage-link {
  color: var(--cb-fg);
  font: inherit;
  cursor: pointer;
}

.cb-usage-pill {
  border: 1px solid var(--cb-border);
  border-radius: 999px;
  padding: 5px 10px;
  background: transparent;
}

.cb-usage-pill:hover,
.cb-usage-pill[aria-pressed="true"] {
  background: var(--cb-secondary);
}

.cb-usage-pill:disabled {
  opacity: .45;
  cursor: default;
}

.cb-usage-link {
  background: transparent;
  border: 0;
  padding: 0;
  text-align: left;
}

.cb-usage-link:hover,
.cb-usage-link[aria-pressed="true"] {
  text-decoration: underline;
}

.cb-usage-segments {
  flex-wrap: nowrap;
  gap: 2px;
  padding: 2px;
  border: 1px solid var(--cb-border);
  border-radius: 999px;
}

.cb-usage-segments .cb-usage-pill {
  border: 0;
}

.cb-usage-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.cb-usage-card {
  background: transparent;
  padding: 16px 18px;
}

.cb-usage-card-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
}

.cb-usage-card-head h2 {
  font: inherit;
  font-weight: 600;
  font-size: 15px;
  margin: 0;
}

.cb-usage-metric {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 140px;
}

.cb-usage-card .cb-usage-value {
  font-size: clamp(22px, 3.4vw, 32px);
  font-weight: 650;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
}

.cb-usage-detail {
  display: flex;
  flex-wrap: wrap;
  column-gap: 12px;
  row-gap: 3px;
  color: var(--cb-muted);
  font-size: 12px;
}

.cb-usage-detail > span {
  flex-basis: 100%;
}

.cb-usage-spark {
  display: block;
  width: 100%;
  height: 34px;
  margin-top: auto;
  color: var(--cb-primary);
}

.cb-usage-heat-scroll,
.cb-usage-table-wrap {
  overflow-x: auto;
}

.cb-usage-heat-grid {
  display: grid;
  grid-auto-flow: column;
  grid-template-columns: repeat(53, minmax(7px, 1fr));
  grid-template-rows: repeat(7, auto);
  gap: 3px;
}

.cb-usage-heat-grid .cb-heatmap-cell {
  display: block;
  box-sizing: border-box;
  width: 100%;
  height: auto;
  aspect-ratio: 1;
  padding: 0;
  border: 0;
  border-radius: 3px;
}

.cb-usage-heat-grid button {
  cursor: pointer;
}

.cb-usage-heat-grid [data-outside="true"] {
  opacity: .38;
}

.cb-usage-axis,
.cb-usage-heat-grid {
  min-width: 540px;
}

.cb-usage-axis {
  display: flex;
  justify-content: space-between;
  margin-top: 7px;
  font-size: 11px;
  color: var(--cb-muted);
}

.cb-usage-health {
  display: grid;
  gap: 8px;
}

.cb-dist-body + .cb-usage-health,
.cb-usage-health + .cb-usage-toolbar {
  margin-top: 14px;
}

.cb-usage-health-row {
  display: grid;
  grid-template-columns: minmax(72px, 18%) minmax(120px, 1fr) minmax(38px, auto);
  gap: 8px;
  align-items: center;
  font-size: 12px;
}

.cb-usage-health-row > :first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.cb-usage-health-strip {
  display: flex;
  gap: 3px;
}

.cb-usage-health-strip > span {
  flex: 1;
  min-width: 0;
  height: 15px;
  border-radius: 3px;
  background: var(--cb-secondary);
}

.cb-usage-health-strip [data-tone="good"] {
  background: color-mix(in srgb, var(--cb-success) 68%, transparent);
}

.cb-usage-health-strip [data-tone="error"] {
  background: var(--cb-error);
}

.cb-usage-health-strip .cb-usage-project-cell {
  background: color-mix(in srgb, var(--cb-primary) var(--cb-usage-strength), var(--cb-secondary));
}

.cb-usage-detail [data-tone="good"] { color: var(--cb-success); }
.cb-usage-detail [data-tone="error"],
.cb-usage-table [data-tone="error"] { color: var(--cb-error); }
.cb-usage-table [data-tone="warning"] { color: var(--cb-warning); }

.cb-usage-card .cb-dist-row {
  width: 100%;
  border: 0;
  color: var(--cb-fg);
  background: transparent;
  text-align: left;
}

.cb-usage-card .cb-dist-row:hover,
.cb-usage-card .cb-dist-row[aria-pressed="true"],
.cb-usage-table tr[data-active="true"] {
  background: color-mix(in srgb, var(--cb-primary) 12%, transparent);
}

.cb-usage-table td {
  vertical-align: top;
}

.cb-usage-table td .cb-usage-pill {
  margin-inline-start: 6px;
}

.cb-usage-table td:last-child {
  min-width: 100px;
  max-width: 260px;
  overflow-wrap: anywhere;
}

@media (max-width: 620px) {
  .cb-usage-metrics {
    grid-template-columns: 1fr;
  }
}

.cb-empty-state {
  padding: 32px 18px;
  align-items: center;
  justify-content: center;
  gap: 12px;
  text-align: center;
}
`;
