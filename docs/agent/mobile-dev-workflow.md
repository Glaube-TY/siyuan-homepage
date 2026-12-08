# 移动端开发部署与真机验收规范

本文件固定本插件的「桌面测试空间部署 → 思源自动同步核验 → Android 真机实测实拍」闭环流程，仅在任务涉及移动端 UI、交互、响应式、移动主页、移动通知或真机联调时读取。

本机具体路径、设备序列号和活跃会话 ID 保存在 gitignored 本地配置（`.siyuan-dev-target.json` 与 `.agent-handoff/mobile-env.json`），不写入公开仓库。

## 1. 环境前置与安全铁律

- **测试空间唯一性**：桌面端与手机端统一使用既有专用开发测试空间（桌面路径由 `.siyuan-dev-target.json` 的 `pluginDir` 指定，对应 `data/plugins`）。严禁为测试另建空间、修改用户正式空间、或破坏/清空测试空间既有业务数据、主题与同步配置。
- **ADB 设备强绑定**：本机可能同时连接模拟器与其他设备，**所有 ADB 命令必须显式携带 `-s <serial>`**（从 `.agent-handoff/mobile-env.json` 读取），严禁裸执行 `adb shell` 或 `adb forward`。
- **真机电源与清理**：仅在实测操作与截图期间唤醒真机屏幕；每轮实测结束后必须息屏并核对恢复原息屏基线（`screen_off_timeout`、`stay_on_while_plugged_in`），删除手机 `/sdcard/` 临时截图，并移除所有临时 `adb forward` 转发。
- **测试状态还原**：若验收需要临时切换浅/深色外观或进入特定子面板，截取完成后必须恢复原外观与页面状态，不覆盖用户原有插件布局或持久化设置。

## 2. 标准单轮交付与验收闭环（6 步）

每轮涉及移动端改动的代码任务必须按顺序走完以下闭环：

### 第 1 步：工程与静态检查

在仓库根目录执行与改动范围匹配的检查：

- `pnpm typecheck`
- `pnpm lint`
- `git diff --check`

### 第 2 步：构建并增量部署到桌面思源测试空间

- 优先执行 `pnpm build`（内部依次执行 `build:robot-electron`、`build:app`、`build:kernel` 及 `pnpm sync-dev`）。
- `pnpm sync-dev` 会把 `dist/` 增量镜像至 `dev/`，再通过 `scripts/dev_deploy.js` 增量镜像到 `.siyuan-dev-target.json` 指向的 `<测试空间>/data/plugins/siyuan-homepage`。仅复制内容发生变化的产物，不会把未改动静态资源反复推入思源同步队列，且产物体积与正式版一致。
- 禁止在常规验收期间长期挂起 `pnpm dev`（watch 模式启用 `VITE_SOURCEMAP=inline`，产物过大且会在保存瞬间频繁触发思源同步）。若仅做本地快速开发构建，可使用 `pnpm build:dev`（无内联 sourcemap，并自动同步至桌面测试空间），但每轮提交前仍以 `pnpm build` 作为最终验收产物。

### 第 3 步：核验桌面 → 手机云同步已到位（SHA-256 强校验）

思源桌面测试空间与手机测试空间配置了自动云同步，但**禁止靠固定 sleep 猜测同步已完成**。必须做确定性文件哈希比对：

1. 建立临时端口转发：`adb -s <serial> forward tcp:<localPort> tcp:6806`（手机端 `org.b3log.siyuan` 内置内核监听 `127.0.0.1:6806`）。
2. 比对桌面测试空间 `data/plugins/siyuan-homepage/` 下的 `index.js`、`index.css`、`plugin.json` 与手机端 `http://127.0.0.1:<localPort>/plugins/siyuan-homepage/<file>` 的**字节数与 SHA-256**。
3. 若尚未一致，等待思源自动同步完成（或在测试空间按正常入口触发同步）后重试校验，直到三项哈希全部一致。
4. 校验完成立即清理临时转发：`adb -s <serial> forward --remove tcp:<localPort>`。

### 第 4 步：重载手机端思源插件运行态

确认同步哈希一致且同步已静止后，使手机端 WebView 实际加载新版插件资源：

- 优先通过思源移动端界面执行重载 UI，或在确认同步队列空闲后温和重启 `org.b3log.siyuan` 并通过其导出入口启动：
  ```powershell
  adb -s <serial> shell am start -n org.b3log.siyuan/.BootActivity
  ```
  注：`org.b3log.siyuan/.MainActivity` 为非导出 Activity，拉起前台统一使用 `.BootActivity`（若任务栈停留在系统设置子页，发送一次 `KEYCODE_BACK` 回到思源主界面）。

### 第 5 步：双层实测与截图取证（互不替代）

思源 Android 官方正式包未开启 `DEBUGGABLE`，因此不暴露 `@webview_devtools_remote` 调试套接字，且 `uiautomator` 仅暴露顶层 `org.b3log.siyuan:id/webView` 容器节点。据此固定**双层互补验证**：

1. **精细 DOM / CSS / Console / 几何诊断层（桌面或手机内核 `/stage/build/mobile/`）**：
   - 使用 Chromium / Playwright 移动触控视口（匹配真机 CSS 逻辑尺寸，如 `393×873`、`390×844`、`360×800`，开启 `hasTouch: true`）访问思源 `/stage/build/mobile/`。
   - 核查 Console 零未捕获异常、计算样式与对比度、横向零溢出、触控热区（核心可点控件 `>= 44×44 CSS px`）、表单与弹层几何对齐及主题变量生效情况。
   - 若验证桌面预览/模拟，回执中必须显式标注来源为「窄视口模拟」，绝不冒充真机实拍。
2. **Android 真机实操与实拍层（必跑）**：
   - 在真机前台通过 `adb -s <serial> shell input tap / swipe / keyevent` 完成真实触控路径，验证真实系统 WebView（如 Chromium 116）渲染、顶部状态栏与底部手势条安全区、与思源本体工具栏/Toast/返回手势的协调、长按/拖拽/Bottom Sheet 体验、软键盘弹出时的可视区与浅/深色切换表现。
   - 采集原图统一使用手机落盘再拉取的方式（避免 Windows PowerShell 5.1 文本重定向破坏 PNG 二进制）：
     ```powershell
     adb -s <serial> shell screencap -p /sdcard/hp_verify.png
     adb -s <serial> pull /sdcard/hp_verify.png "<任务目录>/evidence/<文件名>.png"
     adb -s <serial> shell rm -f /sdcard/hp_verify.png
     ```
   - 所有实拍 PNG 须校验文件头为标准 PNG 且像素清晰，脱敏处理敏感数据后逐张在 `receipt.md` 登记来源与对应验收项。

### 第 6 步：收尾、提交与交接

1. 恢复真机息屏状态与原电源参数、恢复测试空间原外观/主题、确认 `adb -s <serial> forward --list` 为空。
2. 核对 `git status --short`、`git diff --stat`、`git diff --check`，按 [交接协议](handoff-protocol.md) 提交并推送至 `origin/main`（核对远端 SHA；严禁擅自执行 `pnpm release`、修改版本号或打 Git Tag 打包发布）。
3. 写入任务目录 `receipt.md`（包含构建结果、同步 SHA-256 一致记录、双层实测文本证据与 `evidence/` 清单），并通过 `orca agent send` 唤醒 Planner 审图验收。

## 3. 移动端全面优化的分波次节奏

遵循先摸底、后架构、再按模块逐波闭环的节奏，避免一次性大改失控：

1. **Phase 0（只读真机基线摸底）**：不改源码，在真机完整采集当前移动端全部核心界面、入口、Sheet、代表性组件、工作台和设置页的浅/深色实拍图，供 Planner 输出系统性问题清单与分波方案。
2. **RFC（按需）**：涉及移动端导航骨架、手势/返回栈、统一 Sheet/弹窗容器或跨组件布局规范调整时，先经 Planner–Executor 只读 RFC 双向盲点审查再动代码。
3. **Wave 1..N（模块分波实施与逐波验收）**：每波聚焦清晰范围，逐波完成「编码 → 部署桌面 → 云同步 SHA-256 核验 → 真机实测实拍 → Planner 审阅 `ACCEPTED` / `REWORK`」，确保每一波在真机上可感知、无回归。
