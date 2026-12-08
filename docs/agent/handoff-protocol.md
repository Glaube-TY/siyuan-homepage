# 通用 Planner–Executor 交接协议

交接目录保存任务、回执和审阅结论。Git 提交固定每轮验收的源码版本。本协议用于本仓 Planner（规划与验收方）与 Executor（开发与实测方）的持续协作。

## 角色与目录

- **Planner** 编写任务单与技术材料，审阅 Git 提交、源码差异与实拍证据，出具审阅结论并规划下一波次。
- **Executor** 按 [仓库规范](../../AGENTS.md) 与任务涉及的 `docs/agent/*.md` 执行实现、构建部署、实测与提交，记录回执与证据。

交接根目录固定为本仓已忽略目录 `.agent-handoff/gemini-handoff/`。每项任务使用独立子目录，编号为 `YYYYMMDD-<short-kebab-name>`。交接记录、实拍截图和本地临时诊断留在本地，不进入公开 Git 仓库。

| 路径（相对任务目录） | 写入方 | 内容 |
| --- | --- | --- |
| `task.md` | Planner | 目标、允许/禁止范围、前置阅读和可判定验收条件。先于材料创建。 |
| `materials/` | Planner | 方案规格（如 `spec.md`）、采集清单、参考图和审阅单 `review-N.md`。 |
| `receipt.md` | Executor | 本轮状态和按日期追加的执行与验证记录。 |
| `evidence/` | Executor | 脱敏文本证据、真机实拍与窄视口/桌面截图。 |
| `work/` | Executor | 可选。本机临时测量 JSON、构建与同步哈希校验日志。 |

## 方案协商与双向盲点审查（RFC）

涉及移动端交互架构重构、跨组件共享基础层、布局/存储契约或重大边界时，先在 `.agent-handoff/gemini-handoff/<YYYYMMDD-short-name>-rfc/` 只读讨论：

- Planner 写 `planner-notes.md`；
- Executor 写 `codex-notes.md`。

评审者独立复核业务目标、源码与运行边界，指出遗漏、隐含假设及替代设计。Planner 汇总共识、分歧和建议默认值，经用户确认后再派发正式实现任务。

## 任务单 `task.md`

任务从 `OPEN` 开始。需指定基准时在元数据填写 `base_commit`；需要自动双向唤醒时填写 `delivery: local` 与 `planner_session`。

```markdown
---
task_id: YYYYMMDD-short-name
date: "YYYY-MM-DD"
base_commit: "<基准 Git SHA>"
delivery: local
planner_session: "orca_session_id:<Planner会话ID>"
status: OPEN
---

# 任务：<简明标题>

## 目标
预期结果与核心问题。

## 范围
- 允许修改的内容。
- 禁止修改的内容（含数据保护、主题/作用域边界与禁止发布边界）。

## 前置阅读
- `AGENTS.md`、任务相关的 `docs/agent/*.md` 与 `materials/` 材料。

## 验收条件
1. 可判定的条件及对应验证方法（区分工程构建、DOM/CSS 诊断与真机实拍）。
```

## 执行回执 `receipt.md`

元数据指向最新一轮记录。`status` 取 `DONE`、`PARTIAL` 或 `BLOCKED`。`commit` 填实际提交的完整 SHA（只读摸底任务填基线 SHA，未提交填 `NONE`）。每轮提交回执时，`verdict` 为 `PENDING`。

```markdown
---
task_id: YYYYMMDD-short-name
date: "YYYY-MM-DD"
round: 1
status: DONE
verdict: PENDING
commit: "<Git SHA 或 NONE>"
delivery: local
---

# 执行回执

## YYYY-MM-DD · 第 1 轮

状态 `DONE`，提交 `<Git SHA 或 NONE>`。

### 变更摘要
- 改动文件及结果。

### 文本证据（必填）
- 验收项、命令或操作、实测结果（含构建、桌面部署、同步 SHA-256 核验与真机实测结果）。

### 证据附件
- `evidence/<文件名>` 对应的验收项、模式（浅/深色）与来源（真机实拍 / 桌面窄视口）。无附件时写“无”。

### 遗留问题与风险
- 待确认项、失败项或阻塞原因。无遗留项时写“无”。
```

规则：

- 方案存在、编译通过、桌面窄视口模拟、真机实测是不同状态，不得相互替代；未运行的检查标记 `NOT_RUN`。
- 每个验收项先记录文本证据（通过数、像素/尺寸、哈希一致结果或界面状态），再附 `evidence/` 截图，逐张标注来源与对应验收项。
- 截图和日志中的凭据、令牌、真实账号或隐私内容必须脱敏或遮罩。

## 审阅与返工 `materials/review-N.md`

`N` 对应被审阅的回执轮次，从 `1` 开始。Planner 按回执 SHA 核对 Git 提交、源码 diff、工程/同步证据与 `evidence/` 全部截图。审阅结论写入同轮文件，`verdict` 取 `ACCEPTED` 或 `REWORK`。

```markdown
---
task_id: YYYYMMDD-short-name
date: "YYYY-MM-DD"
round: 1
commit: "<被审阅回执的 Git SHA 或 NONE>"
verdict: REWORK
---

# 第 1 轮审阅

## 验收结果
- 验收项、结论及依据（引用源码路径、回执记录与截图文件名）。

## 返工要求
- 对应验收项、待补内容、允许范围和复验截图要求。通过时写“无”。
```

1. 任务编号、轮次和提交均匹配时，以审阅单结论为准；未审阅提交为 `PENDING`。
2. `REWORK` 触发下一轮。Executor 保留原 `task.md` 与 `review-N.md`，完成修复和复验后递增 `round`，按日期追加回执记录与新证据。
3. 全部验收项通过后，Planner 记录 `ACCEPTED`，并按路线推进下一波次。

## 仓库提交与发布边界

- 严格遵守 [AGENTS.md](../../AGENTS.md)：只在 `main` 分支开发和提交，不擅自创建/推送其他分支。
- 每轮正式代码验收任务完成后，**提交并推送至 `origin/main` 并核对远端 SHA**，方便 Planner 按固定提交核对 diff；禁止 `force push`、`reset --hard`、`git clean -fd` 或夹带用户未确认修改。
- **严禁擅自打包发布**：未经用户明确指令，禁止执行 `pnpm release`、修改版本号、打 Git Tag 或触发公开渠道发版。

## 本地自动双向交接（Orca CLI）

采用 `delivery: local` 时，截图直接保留在任务目录 `evidence/`（不受网页附件上限约束），双方通过 Orca CLI 互相派单与唤醒（具体会话 ID 保存在本地 `.agent-handoff/gemini-handoff/README.md` 与任务 `task.md` 中）：

- **Planner 派单给 Executor**：
  ```powershell
  orca agent send "orca_session_id:<Executor会话ID>" "请读取 .agent-handoff/gemini-handoff/<task_id>/task.md 与 materials/。按 AGENTS.md 与对应 docs/agent/ 规范执行并实测，完成后按协议写 receipt.md 与 evidence/，并用 orca agent send 唤醒 Planner。" --json
  ```
- **Planner 派发返工**：
  ```powershell
  orca agent send "orca_session_id:<Executor会话ID>" "请读取 .agent-handoff/gemini-handoff/<task_id>/materials/review-<N>.md。按要求返工和复验，递增 receipt.md 轮次并按日期追加结果，完成后用 orca agent send 唤醒 Planner。" --json
  ```
- **Executor 完成后唤醒 Planner**：
  ```powershell
  orca agent send "orca_session_id:<Planner会话ID>" "已完成 <task_id> 第 <round> 轮（status: <DONE|PARTIAL|BLOCKED>，commit: <SHA>），回执与截图见 .agent-handoff/gemini-handoff/<task_id>/receipt.md，请 Planner 审图验收。" --json
  ```

## 阶段 / 周回执

Planner 按需汇总指定日期区间内的执行和审阅记录：

1. **已验收**：列出 `ACCEPTED` 的任务编号、日期、主要改善与提交 SHA。
2. **待确认与返工**：列出 `PENDING`、`REWORK`、`PARTIAL` 或 `BLOCKED` 的任务编号、卡点与所需决策。
3. **下一步工作**：按当前路线和未闭环项排序。
