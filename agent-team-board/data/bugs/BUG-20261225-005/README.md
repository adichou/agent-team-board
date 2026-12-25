# BUG-20261225-005 守卫夹具拷贝清单缺 project-dirs-store 与 config-scope，全量测试 29 例守卫拦截用例红灯

- 状态：submitted（待人工接受）
- 引入来源：REQ-20261221-004（功能提交 4a31c4a9b 给 scripts/lib/commit-store.mjs 新增 `import { i_readProjectDirs } from './project-dirs-store.mjs'`，未同步 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES 拷贝清单）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T05:13:31.201Z

## 现象

dev 全量测试（2026-12-25 13:06，`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log`）红灯从上一轮的 4 例涨到 34 例，其中 29 例集中在守卫/状态直写拦截域（bin/agent 目录 9 个测试文件），失败形态两类：

1. **工具层异常冒出**：本应「守卫拦截 + 有拦截文案」的用例，实际收到 litenvi 工具层错误 `File has not been read yet. Read it first before writing to it.`（守卫没拦、工具层前置检查先失败），如 hooks.test.mjs S1/S2/S3、guard-fixture-closure-branches 81/83/85/86 等 12 例；
2. **`blocked:false` 断言失败**：断言「应被拦截」得 false，如 S6 裸提交、S8 人工专属状态、SPEC-17-01/02、SC-05/07/10/11 等 17 例（其中 SPEC-17-01 的返回值显示 atb 命令真实执行并被 CLI 拒绝——守卫没在工具边界拦住）。

另有 3 例直接点名根因：87「夹具拷贝清单缺少守卫依赖：scripts/lib/project-dirs-store.mjs、scripts/lib/config-scope.mjs——请同步 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES」；82「commit-store.mjs → ./project-dirs-store.mjs 相对导入解析不到文件」；89「Cannot find module …/plugin/scripts/lib/project-dirs-store.mjs imported from …/commit-store.mjs」。

失败稳定：代表性文件主仓单跑 2 遍结果一致（hooks.test.mjs 两遍均 7 失败），全量重跑 2 轮转通过 0。

## 复现步骤

```bash
cd /Users/adichou/Documents/src/agent-team-board
node --test scripts/tests/bin/agent/hooks.test.mjs
# 期望 14 例全过；实际 S1/S2/S3/S6/S7/S8/S10 七例 not ok（"File has not been read yet" 或 blocked:false）
```

9 个受影响文件（合计 29 例红灯）：bin/agent/ 下 codex.test.mjs(1)、guard-fixture-closure-branches-bug-20261204-005.test.mjs(6)、guard-fixture-closure-bug-20261204-005.test.mjs(1)、guard-fixture-dep-root-bug-20261224-005.test.mjs(1)、guard-fixture-load-bug-20261222-001.test.mjs(2)、hooks.test.mjs(7)、lite-ai-agent-req-20261126-004.test.mjs(3)、merged-state-guard-req-20261215-003.test.mjs(2)、mock-agent-init-adapter-req-20261130-002.test.mjs(6)。

## 期望行为

MODULE_COPIES 与守卫的传递 import 闭包同步（mock-agent.mjs 注释自述的维护要求），守卫副本在夹具世界正常加载，29 例拦截用例全部恢复「守卫拦截 + 拦截文案」的断言通过；全量测试回到 34 例以外仅剩已登记的其余散点（BUG-20261225-006 / 007 / 008 / 009）。

## 根因与证据（详见 design.md）

- 引入提交 4a31c4a9b（REQ-20261221-004，2026-12-25 12:28 合回）给 commit-store.mjs 加了 `./project-dirs-store.mjs` 导入（该模块再导入 `./config-scope.mjs`），MODULE_COPIES 两项都没有——守卫副本进程启动即 import 失败，宿主按「钩子运行失败」放行（SC-14 既有口径），拦截断言整体失真。
- 时间线证据：12:25 那轮全量（fulltest-2026-12-25T04-25-32-634Z.log，4a31c4a9b 合回前）恰 4 例红灯；12:28 合回后 13:06 那轮 34 例。
- 因果实证：在临时 worktree（独立分支，未动主仓）仅给 MODULE_COPIES 补 `scripts/lib/project-dirs-store.mjs`、`scripts/lib/config-scope.mjs` 两行，hooks.test.mjs 14 例全过（2 遍），其余 8 个受影响文件合计 38 例全过 0 失败——29 例全部由此一处缺口解释，无第二根因。

## 建议修复方向

在 `scripts/tests/lib/mock-agent.mjs` 的 MODULE_COPIES 补两项：`scripts/lib/project-dirs-store.mjs`、`scripts/lib/config-scope.mjs`（后者为叶子无导入；project-dirs-store 还导入已在清单内的 core-base.mjs 与 stack-support/js/lintest-info.mjs，闭包即闭合），并按文件内既有惯例补注释记录本次复发。可一并评估把「守卫 import 闭包与拷贝清单一致性」做成静态守护（guard-fixture-closure 系列已在做运行时核对，但核对本身依赖副本先齐）。

## 未验证项

- 正式修复后的全量测试未跑（本单只做了 worktree 两行补丁的等价验证）；其余项目（Swift/Python 栈）的守卫夹具是否共用此清单未展开。
