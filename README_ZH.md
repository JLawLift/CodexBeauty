# Codex Beauty

[English](README.md) | **简体中文**

参考 [agy-powertools](https://github.com/WhiteBr1ck/agy-powertools) 视觉设计为 **OpenAI Codex Desktop** 打造的零依赖、无侵入界面增强插件。

通过本机 Chrome DevTools Protocol (CDP) 挂载并只读解析 `~/.codex` 中的 SQLite 与 JSONL 会话数据，不修改 Codex 客户端安装包文件，也无需联网或额外 npm 依赖（Node.js `>= 22.13` 原生运行）。默认界面语言为英文，可在插件设置中切换为简体中文。

## 界面预览

以下截图取自 Codex Beauty 的[独立视觉预览](#1-启动独立视觉预览无需重启-codex)，使用演示会话和用量数据。

### 工作界面

生成时，流光沿输入框边缘移动，外层光环显示剩余额度。左侧集中显示进行中和未读会话，导航栏上可新建聊天窗口。右侧是轮次目录，输入框上方显示最近一轮的统计。

![Codex Beauty 工作界面，展示输入框流光、额度光环、侧栏监控、新建聊天窗口按钮和轮次目录](docs/images/workspace.png)

### 输入框状态条

悬停或点击输入框右下角的状态指标即可展开详情。

| 上下文窗口 | 生成速度 | 双环额度 |
| --- | --- | --- |
| ![上下文分类拆解与输入缓存复用比例](docs/images/context.png) | ![会话统计与近期吞吐图，悬停可查看单次请求](docs/images/speed.png) | ![5 小时与每周剩余额度及重置时间](docs/images/quota.png) |

### 用量概览

用量看板汇总请求数、Token、缓存命中率和 API 参考费用，并展示 53 周用量热力图与各模型的用量分布。

![浅色用量看板，展示汇总指标、53 周热力图和模型用量分布](docs/images/usage-overview.png)

### 设置

在预览的 **Settings → Effects & Sidebar（设置 → 动效与侧栏）** 中，可以调整输入框流光的配色和速度，选择额度光环显示的周期，并配置侧栏动效。

![Codex Beauty 设置页，展示输入框流光、额度光环和侧栏动效选项](docs/images/settings.png)

## 核心特性

- **工作时输入框流光（WebGL SDF 着色器）**：生成时沿输入框圆角边框流畅旋转，空闲自动淡出；内置 `Gemini`、`极光`、`炫彩`、`霓虹`、`主题色`、`额度色` 6 套配色与 `0.25x - 2.0x` 无级调速（WebGL 不可用时自动降级为 SVG 虚线流光）。
- **输入框外框额度光环**：沿输入框外框显示剩余额度进度光环（支持自动/5小时/每周维度及语义彩色/静谧单色）。
- **输入框状态条 & 悬浮详情卡**：
  - **上下文圆环**：显示当前上下文占用百分比，悬浮/点击查看分类拆解（系统指令、工具调用、用户消息、助手回复、思维推理、剩余空间）与本步输入缓存复用比例。
  - **速度码表**：指针随 `tok/s` 对数转动，弹出卡内含交互式近期吞吐折线图（支持十字准星悬停查看单次请求速度/模型/时间）、轮次与请求数、API 参考费用、缓存命中率及思考 Token 占比。
  - **同心双环额度**：外环 `5h` 限额 + 内环每周限额（支持 `5h + 周` / 单独 `5h` / 单独每周 / 自动较低项 / 隐藏），实时同步 Codex 额度状态与重置卡余额，并支持独立弹窗二次确认使用重置卡。
- **原生多开窗口增强**：在左侧导航栏增加「新建聊天窗口」按钮，并在侧栏会话行与监控组提供悬停新窗口打开（`↗`）及鼠标中键直开支持。
- **侧栏运行中会话流光与监控**：围绕侧栏正在运行的会话显示扫光、内发光脉冲或外光晕脉冲，等待审批时自动切换为琥珀色；支持置顶进行中/未读任务监控分组与任务栏未读角标。
- **排版、气泡与用量看板**：紧凑排版、用户消息气泡着色、字体/字重设置、`custom.css` 实时热重载、悬浮轮次目录与底部轮次统计，以及包含 **53 周用量热力图** 和模型分布表的控制面板。

## 快速开始

### 1. 启动独立视觉预览（无需重启 Codex）

直接用本机真实的 `~/.codex` 会话数据在浏览器中预览全部视觉效果和实时调参：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-preview.ps1
# 然后在浏览器打开 http://127.0.0.1:4177
```

### 2. 一键桌面快捷方式（Windows 推荐）

运行下方命令会在本机桌面和项目根目录生成启动快捷方式（`*.lnk` 与 `assets/*.ico` 已默认被 Git 忽略，仅在本地生成）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\create-shortcut.ps1
```

以后直接双击桌面上的 **Codex Beauty** 图标，即可无黑窗静默启动（或接管）带调试端口的 Codex Desktop 并自动挂载插件；当你退出 Codex Desktop 时，后台守护进程也会自动退出。

### 3. 命令行手动启动 / 挂载

```powershell
# 查看当前 ~/.codex 数据和调试端口状态
node .\bin\codex-beauty.mjs status

# 启动（或带 -Relaunch 重启）带调试端口的 Codex Desktop 并自动注入界面
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\launch-codex.ps1 -Relaunch
```

如果 Codex Desktop 已经在调试端口（默认 `9229`）运行，可直接启动挂载守护进程：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\start-daemon.ps1
```

## 目录结构

- `bin/codex-beauty.mjs` — CLI 入口（`launch` / `daemon` / `preview` / `status`）
- `lib/codex-data.mjs` — 只读解析 `~/.codex/state_5.sqlite`、`models_cache*.json` 与 `sessions/**/*.jsonl`
- `lib/pricing.mjs` — OpenAI / Codex 模型费用估算与 `K/M/B` / `万/亿` 格式化
- `lib/settings.mjs` — 原子化配置持久化（默认保存在 `~/.codex-beauty/`，默认界面语言为英文 `en`）
- `lib/cdp.mjs` & `lib/host.mjs` — CDP 端口多窗口发现、`Runtime.addBinding` 双向通信与热推送
- `lib/bundle.mjs` & `client/*.js` — 无构建零依赖前端视觉层（WebGL SDF 流光、SVG 仪表与弹窗、侧栏光效、看板）
- `lib/preview-server.mjs` — 独立高保真预览服务器
- `test/verify.mjs` — 自动化校验脚本（`node test/verify.mjs`）

## 开源协议与致谢

- 本项目基于 [MIT License](LICENSE) 开源。
- 视觉设计、交互样式与部分前端动效思路参考并致谢开源项目 [WhiteBr1ck/agy-powertools](https://github.com/WhiteBr1ck/agy-powertools)（`Copyright (c) 2026 WhiteBr1ck and contributors`，MIT License）。
- 桌面快捷方式图标由 `scripts/create-shortcut.ps1` 在用户本机自动提取生成，本仓库不直接分发第三方客户端图标资产。
