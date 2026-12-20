# BUG-20261219-016 定时任务静态检查段直启 eslint 报 spawn eslint ENOENT：lint 步骤应改回经 npm run 执行，上报收口 lint 也应经 i_stackOf 取栈对象调用

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261218-006（把定时任务静态检查段从固定 `npm run lint` 改为直接启动 lint 脚本拆出的裸命令）
- 创建：2026-12-19T09:52:43.586Z

## 现象

agent-team-board 仓库的定时任务「每天自动化测试」（12-19 16:00 手动触发）整轮失败、耗时 6ms：静态检查段报「eslint . --max-warnings 0 启动失败：spawn eslint ENOENT，测试未运行」，全量测试与失败重跑均未执行。重新点「立即运行」结果相同。

用大白话说：看板想启动 eslint 做静态检查，但系统在 PATH 里找不到叫 `eslint` 的命令，进程根本没起来。`spawn … ENOENT` 就是「要启动的程序不存在」。

这不是环境问题，是代码缺陷：eslint 确实装着（`node_modules/.bin/eslint` 存在），只是定时任务启动它的方式找不到它。

## 复现步骤

1. 准备一个 JS / TS 项目：`package.json` 声明 lint 脚本（如 `"lint": "eslint . --max-warnings 0"`），eslint 只装在项目本地（`node_modules/.bin/eslint`），全局 PATH 里没有 `eslint`。agent-team-board 仓库自己就是这种形态。
2. 在看板「任务」里对该项目新建或编辑一个自动化测试任务，点「立即运行」。
3. 运行记录显示：静态检查段失败，错误「eslint . --max-warnings 0 启动失败：spawn eslint ENOENT，测试未运行」；全量测试、失败重跑均为「未执行」；整轮失败，耗时仅几毫秒。

## 期望行为

### EXPECT-01 静态检查段经 npm run lint 执行，不再直启 eslint

定时任务的静态检查段按 `npm run <lint 脚本名>` 执行（本项目即 `npm run lint`），与开发者平时手跑的命令一致，eslint 能被找到并正常执行。验收：上述复现步骤下点「立即运行」，运行记录里静态检查段实际执行的命令是 `npm run lint`，不再出现「spawn eslint ENOENT」，按 lint 实际结果给出通过 / 失败；运行不再因找不到 eslint 整轮失败。

### EXPECT-02 lint 命令仍取自栈对象，调用方不写死

lint 步骤的命令仍然取自技术栈对象：调用方经 `i_stackOf(语言)` 取栈对象，再调它的 `lint` 方法拿到步骤（人工确认的约定：所有测试执行都走这条路）。改的是 `lint` 方法返回的命令形态，不是让调用方绕开栈对象写死命令。

### EXPECT-03 上报收口的 lint 同样经栈对象取命令

上报收口的 lint（合回前验证、人工重新复验）同样改为经 `i_stackOf` 取栈对象、调 `lint` 方法执行，不再在 `scripts/lib/worktree-verification.mjs` 里写死 `npm run lint`，定时任务与上报收口的 lint 口径一致。验收：`worktree-verification.mjs` 不再出现写死的 `npm run lint`，收口 lint 实际执行的命令来自栈对象的 `lint` 方法。

### EXPECT-04 多栈命中同一 lint 步骤仍只执行一次

多栈项目里多个栈命中同一 lint 步骤时仍只执行一次（去重口径随新命令形态调整）。验收：js + ts 项目两个栈命中同一 lint 脚本时，`npm run lint` 只执行一次。

### EXPECT-05 清单没有 lint 脚本的项目行为不变

清单没有 lint 脚本的项目：定时任务该段维持现状（记未执行、不判失败）；上报收口的 lint 沿用现有「清单有 lint 脚本才跑」的判断，行为不变。

## 界面展示

不涉及界面改动：本单只改定时任务静态检查段与上报收口的命令来源与形态，任务页布局、控件、运行记录展示与状态反馈均不变。

## 验收说明

1. EXPECT-01 / EXPECT-02 / EXPECT-04 由「具体用例」的可执行用例验收（当前红灯，随开发实现转绿）。
2. EXPECT-03 由开发核对 `worktree-verification.mjs` 不再写死 `npm run lint`（黑盒无可观察差异，见用例文档豁免说明）。
3. 相关用例（含 REQ-20261218-006 修订过的定时任务用例）按新口径修订后跑绿；`npm run lint` 0 错误 0 警告。

## 影响范围

- 定时任务静态检查段（`scripts/lib/cron-tasks.mjs`）：JS / TS 项目全部无法执行，整轮直接失败。
- 上报收口：当前写死的 `npm run lint` 能正常执行，本单不改行为，只改取命令的方式。
- 上报时的关联用例测试、发布时的 main 全量测试、条目覆盖率与定时覆盖率（直启 `node`）：均不受影响，`node` 是全局命令。
- 与 REQ-20261218-006 的冲突：该需求规格 SPEC-03 明确写了「静态检查段……同一脚本、不经 npm 包一层」，本单按人工决策改回经 npm 执行，属于对该规格的修订。该需求下断言 `eslint` 命令与 eslint 替身的定时任务用例需要随本单回退（见 design.md「风险与边界」）。

## 验收标准

1. 上述复现步骤下点「立即运行」，静态检查段实际执行 `npm run lint`，eslint 正常启动，按 lint 结果给出通过 / 失败。
2. 上报收口的 lint 命令来自栈对象的 `lint` 方法，`worktree-verification.mjs` 不再出现写死的 `npm run lint`。
3. 相关用例（含 REQ-20261218-006 修订过的定时任务用例）按新口径修订后跑绿；`npm run lint` 0 错误 0 警告。
