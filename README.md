# Codex Beauty

**English** | [简体中文](README_ZH.md)

A zero-dependency, non-invasive UI enhancement plugin for **OpenAI Codex Desktop**, inspired by [agy-powertools](https://github.com/WhiteBr1ck/agy-powertools).

## Overall Design

- **Non-Invasive CDP Overlay**: Attaches via local Chrome DevTools Protocol (`--remote-debugging-port`) without altering Codex installation files, surviving app updates cleanly.
- **Zero Dependencies**: Runs natively on Node.js (`>= 22.13`) with a zero-build WebGL / SVG / CSS client layer — no bundler or external npm packages required.
- **Local & Real-Time Telemetry**: Combines read-only parsing of `~/.codex` (SQLite + JSONL rollouts) with live rate-limit sync inside Codex Desktop.
- **Multi-Window Ready**: Automatically discovers and pushes state updates across concurrent Codex Desktop windows.

## Features

### Working Beam, Quota Halo & Composer Telemetry

- **WebGL Working Beam**: Animated SDF border beam while generating (6 palettes, `0.25x–2.0x` speed, automatic SVG fallback).
- **Outer Quota Halo**: Remaining `5h` / `7d` headroom rendered along the composer frame with semantic or monochrome tones.

![Desktop Work composer with telemetry beside the left-side tools and model, microphone, and generation controls on the right](docs/images/workspace.png)

Hover or click any indicator on the bottom-left telemetry strip to inspect detailed metrics:

- **Context Ring**: Token utilization percentage, category breakdown, and cache hit ratio.
- **Speedometer**: Logarithmic `tok/s` gauge, interactive throughput sparkline, turns/requests count, and estimated API cost.
- **Dual-Ring Quota**: Outer `5h` + inner `7d` limits (`5h + 7d`, `5h only`, `Weekly only`, `Auto`, or `Hidden`), reset countdowns, and Reset Card status with standalone confirmation.

| Context window | Generation speed | Dual-ring quota |
| --- | --- | --- |
| ![Context breakdown and input cache reuse](docs/images/context.png) | ![Session statistics and throughput chart with a hovered request](docs/images/speed.png) | ![Remaining 5-hour and weekly quota, reset times, and an available reset card](docs/images/quota.png) |

### Native Multi-Window & Sidebar Monitor

- **Multi-Window Pop-Out**: Adds a **New chat window** button on the left rail, plus hover pop-out buttons (`↗`) and middle-click opening on sidebar threads and monitor items.
- **Sidebar Beams & Monitor**: Highlights running threads (`Sweep`, `Inner Pulse`, `Outer Pulse`, amber when awaiting approval), pins a running/unread monitor section, and updates taskbar unread counts.

![Two Work conversations and one regular chat open in separate desktop windows](docs/images/multi-window.png)

### Usage Overview & Live Settings

- **Usage Dashboard**: Summary KPIs, 53-week activity heatmap, and per-model usage breakdown.

![Light-theme usage overview with summary metrics, a 53-week activity heatmap, and model breakdown](docs/images/usage-overview.png)

- **Instant Settings & Customization**: Categorized searchable settings for animations, typography & font weights, compact layout, bubble tint, turn stats footer, and `custom.css` hot-reload (English by default, with optional Chinese UI in Settings).

![Codex Beauty settings showing composer beam, quota halo, and sidebar controls](docs/images/settings.png)

## Quick Start

- **Windows Shortcut (Recommended)**: Generate a silent launcher shortcut (creates local `.lnk` and `.ico`, ignored by Git), then double-click **Codex Beauty** on your Desktop:
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\create-shortcut.ps1
  ```
- **Standalone Browser Preview**: Preview visual effects and settings against your local `~/.codex` data at `http://127.0.0.1:4177`:
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-preview.ps1
  ```
- **Manual CLI**:
  ```powershell
  node .\bin\codex-beauty.mjs status
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\launch-codex.ps1 -Relaunch
  # Or attach to an already-running CDP port (9229):
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-daemon.ps1
  ```

## License & Credits

- Licensed under the [MIT License](LICENSE).
- Inspired by [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools) (`Copyright (c) 2026 WhiteBr1ck and contributors`, MIT License).
