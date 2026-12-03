# Codex Beauty

[English](README.md) | **简体中文**

参考 [agy-powertools](https://github.com/WhiteBr1ck/agy-powertools) 视觉设计为 **OpenAI Codex Desktop** 打造的零依赖、无侵入界面增强插件。

## 整体设计

- **无侵入 CDP 挂载**：通过本机 Chrome DevTools Protocol 注入渲染层，不修改 Codex 客户端安装包文件，客户端更新后依然可用。
- **零外部依赖**：基于 Node.js（`>= 22.13`）原生运行，前端采用无构建 WebGL / SVG / CSS，无需额外 npm 依赖。
- **本地只读 + 实时同步**：只读解析 `~/.codex` 中的 SQLite 与 JSONL 会话数据，并与客户端实时限流状态保持同步。
- **原生多窗口支持**：自动发现并同时增强所有并发打开的 Codex Desktop 窗口。

## 核心功能

### 输入框流光、额度光环与状态条

- **工作流光（WebGL）**：生成时沿输入框圆角边框流畅旋转（6 套配色、`0.25x–2.0x` 调速，不支持 WebGL 时自动降级为 SVG 虚线）。
- **外框额度光环**：沿输入框外边缘显示剩余 `5h` / 每周额度进度（支持语义彩色与静谧单色）。

![桌面 Work 输入框，左侧为工具和状态指标，右侧为模型、麦克风和生成控制](docs/images/workspace.png)

悬停或点击输入框下方状态指标即可查看详情：

- **上下文圆环**：实时显示上下文占用比例、各类 Token 占比拆解与输入缓存命中率。
- **速度码表**：对数刻度 `tok/s` 指针、交互式近期吞吐折线图、轮次统计与 API 参考费用。
- **同心双环额度**：外环 `5h` + 内环每周限额（支持 `5h + 周` / 单独 `5h` / 单独每周 / 自动较低项 / 隐藏）、重置倒计时，以及重置卡余额与独立弹窗二次确认。

| 上下文窗口 | 生成速度 | 双环额度 |
| --- | --- | --- |
| ![上下文分类拆解与输入缓存复用比例](docs/images/context.png) | ![会话统计与近期吞吐图，悬停可查看单次请求](docs/images/speed.png) | ![5 小时与每周剩余额度、重置时间及可用重置卡](docs/images/quota.png) |

### 原生多开窗口与侧栏监控

- **多开窗口入口**：左侧导航栏新增「新建聊天窗口」按钮，侧栏会话行与监控区支持悬停弹出按钮（`↗`）及鼠标中键在新窗口直开。
- **侧栏流光与监控分组**：为运行中会话提供扫光 / 内脉冲 / 外脉冲动效（等待审批切换琥珀色），置顶进行中与未读完成监控分组，并同步任务栏未读角标。

![同时打开两个 Work 会话和一个普通聊天的桌面实拍](docs/images/multi-window.png)

### 用量概览与即时设置

- **用量看板**：汇总请求数、累计 Token、缓存命中率与 API 参考费用，并提供 53 周活动热力图及模型分布明细。

![浅色用量看板，展示汇总指标、53 周热力图和模型用量分布](docs/images/usage-overview.png)

- **分类设置与样式定制**：支持搜索与分类调整动效、字体字重、紧凑排版、用户气泡着色、轮次底部统计及 `custom.css` 热重载，所有修改即时生效（默认英文界面，可在设置中切换简体中文）。

![Codex Beauty 设置页，展示输入框流光、额度光环和侧栏动效选项](docs/images/settings.png)

## 快速开始

- **桌面快捷方式（Windows 推荐）**：在本地生成静默启动快捷方式（仅在本地创建 `.lnk` 与 `.ico`，不会被 Git 跟踪），之后双击桌面 **Codex Beauty** 图标即可：
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\create-shortcut.ps1
  ```
- **独立视觉预览**：无需重启 Codex，读取本机 `~/.codex` 数据并在 `http://127.0.0.1:4177` 预览效果：
  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-preview.ps1
  ```
- **命令行启动 / 挂载**：
  ```powershell
  node .\bin\codex-beauty.mjs status
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\launch-codex.ps1 -Relaunch
  # 若 Codex 已开启调试端口 (9229)，可直接挂载守护进程：
  powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-daemon.ps1
  ```

## 开源协议与致谢

- 基于 [MIT License](LICENSE) 开源。
- 视觉设计与交互灵感参考并致谢 [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools)（`Copyright (c) 2026 WhiteBr1ck and contributors`，MIT License）。
