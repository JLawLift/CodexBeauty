# Codex Beauty

**English** | [简体中文](README_ZH.md)

A zero-dependency, non-invasive UI enhancement plugin for **OpenAI Codex Desktop**, inspired by the visual design of [agy-powertools](https://github.com/WhiteBr1ck/agy-powertools).

It attaches via local Chrome DevTools Protocol (CDP) and reads local SQLite & JSONL session telemetry in `~/.codex` read-only — without modifying Codex installation files, requiring network access, or installing third-party npm packages (runs natively on Node.js `>= 22.13`).

## Screenshots

These screenshots show Codex Beauty’s [standalone visual preview](#1-standalone-visual-preview-no-codex-restart-needed) with sample sessions and usage data.

### Workspace

The composer beam highlights active generation, and the outer halo tracks the remaining quota. The sidebar groups running and unread chats, and the left navigation rail has a new-chat-window button. The turn outline sits on the right, with the latest turn’s stats just above the composer.

![Codex Beauty workspace with a running composer beam, quota halo, task monitor, new-chat-window button, and turn outline](docs/images/workspace.png)

### Composer telemetry

Hover over or click a status indicator at the bottom right of the composer to open its details.

| Context window | Generation speed | Dual-ring quota |
| --- | --- | --- |
| ![Context breakdown and input cache reuse](docs/images/context.png) | ![Session statistics and throughput chart with a hovered request](docs/images/speed.png) | ![Remaining 5-hour and weekly quota and their reset times](docs/images/quota.png) |

### Usage overview

The usage dashboard shows request and token totals, cache hit rate, estimated API cost, a 53-week activity heatmap, and usage by model.

![Light-theme usage overview with summary metrics, a 53-week activity heatmap, and model breakdown](docs/images/usage-overview.png)

### Settings

In the preview, open **Settings → Effects & Sidebar** to change the composer beam’s palette and speed, choose which quota the halo displays, and configure sidebar effects.

![Codex Beauty settings showing composer beam, quota halo, and sidebar controls](docs/images/settings.png)

## Visual Features

- **WebGL SDF Working Composer Beam**: Smoothly orbits the rounded composer border while Codex is generating and fades out cleanly when idle. Includes 6 palettes (`Gemini`, `Aurora`, `Colorful`, `Neon`, `Accent`, `Quota`) and `0.25x - 2.0x` speed scaling (with automatic SVG dashed fallback when WebGL is unavailable).
- **Outer Composer Quota Halo**: Displays remaining rate-limit headroom along the outer composer frame (`Auto`, `5h`, or `Weekly`), with semantic status colors or monochrome styling.
- **Composer Telemetry Strip & Popovers**:
  - **Context Ring**: Shows context window utilization percentage; hover/click for token breakdown (system & tools, tool calls, user messages, assistant replies, reasoning trace, free space) and input cache hit rate.
  - **Speedometer**: Logarithmic `tok/s` gauge with an interactive recent-throughput sparkline (hover crosshair for per-request speed, model, and timestamp), turns/requests count, estimated API cost, cache hit rate, and reasoning token ratio.
  - **Dual-Ring Quota Indicator**: Outer `5h` limit + inner `7d` weekly limit (`5h + 7d`, `5h only`, `Weekly only`, `Auto lower`, or `Hidden`), synced in real time with Codex rate limits and live reset card status + standalone confirmation modal.
- **Native Multi-Window Actions**: Adds a **New chat window** button to the navigation rail plus hover pop-out buttons (`↗`) and middle-click support on sidebar threads and monitor items.
- **Sidebar Running Beam & Task Monitor**: Highlights active threads with `Sweep`, `Inner Pulse`, or `Outer Pulse` animations (switching to amber when awaiting approval), pins an active/unread monitor section at the top of the sidebar, and updates taskbar unread counts.
- **Typography, Bubble Tint & Usage Dashboard**: Compact spacing, customizable user bubble tint, local UI/code font & weight controls, live `custom.css` hot-reload, floating turn outline navigation, turn stats footer, and a **53-Week Activity Heatmap** dashboard (English UI by default, with optional Chinese UI switch in Settings).

## Quick Start

### 1. Standalone Visual Preview (No Codex Restart Needed)

Preview all visual effects, live telemetry charts, and settings directly in your browser using your local `~/.codex` data:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-preview.ps1
# Open http://127.0.0.1:4177 in your browser
```

### 2. One-Click Desktop Shortcut (Recommended on Windows)

Generate a local desktop & project shortcut (`Codex Beauty.lnk` and `assets/codex-beauty.ico` are created locally and ignored by Git):

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\create-shortcut.ps1
```

Double-click **Codex Beauty** on your Desktop to silently launch (or attach to) Codex Desktop with debugging enabled; the background daemon exits automatically when Codex Desktop closes.

### 3. Manual CLI Launch / Attach

```powershell
# Inspect local ~/.codex data and CDP port status
node .\bin\codex-beauty.mjs status

# Launch (or relaunch) Codex Desktop with CDP port 9229 and auto-inject overlays
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\launch-codex.ps1 -Relaunch
```

If Codex Desktop is already running on CDP port `9229`, attach the host daemon directly:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-daemon.ps1
```

## Directory Structure

- `bin/codex-beauty.mjs` — CLI entry point (`launch` / `daemon` / `preview` / `status`)
- `lib/codex-data.mjs` — Read-only parser for `~/.codex/state_5.sqlite`, `models_cache*.json`, and `sessions/**/*.jsonl`
- `lib/pricing.mjs` — OpenAI / Codex model pricing estimation and `K/M/B` / `10K/100M` formatting
- `lib/settings.mjs` — Atomic settings & `custom.css` persistence (stored in `~/.codex-beauty/`)
- `lib/cdp.mjs` & `lib/host.mjs` — Multi-window CDP target discovery, `Runtime.addBinding` RPC bridge, and live snapshot push
- `lib/bundle.mjs` & `client/*.js` — Zero-build client visual layer (WebGL SDF shader, SVG gauges/popovers, sidebar beams, dashboard)
- `lib/preview-server.mjs` — Standalone visual preview server
- `test/verify.mjs` — Automated verification suite (`node test/verify.mjs`)

## License & Acknowledgments

- Licensed under the [MIT License](LICENSE).
- Visual design, interactive layouts, and shader/telemetry concepts were inspired by [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools) (`Copyright (c) 2026 WhiteBr1ck and contributors`, MIT License).
- Shortcut icons are extracted locally from your installed Codex client by `scripts/create-shortcut.ps1` and are not redistributed in this repository.
