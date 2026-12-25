# BUG-20261225-005 守卫夹具拷贝清单缺 project-dirs-store 与 config-scope，全量测试 29 例守卫拦截用例红灯

- 状态：accepted（已接受，AI 分析完善中）
- 引入来源：REQ-20261221-004（功能提交 4a31c4a9b 给 scripts/lib/commit-store.mjs 新增 `import { i_readProjectDirs } from './project-dirs-store.mjs'`，未同步 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES 拷贝清单；单号与 merged 状态经 `atb list` 核验存在）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-25T05:13:31.201Z

一句话概括：测试夹具模拟的「Agent 宿主 + 守卫」世界里，守卫依赖的新模块没被拷进去，守卫一启动就报错，宿主按「钩子运行失败」放行——29 条「应该被拦截」的用例因此集体假红。修复是把缺的两个模块补进拷贝清单。

## 问题现象

dev 全量测试（2026-12-25 13:06，`agent-team-board/runtime/dispatch/fulltest-2026-12-25T05-06-00-919Z.log`）红灯从上一轮的 4 例涨到 34 例，其中 29 例集中在守卫/状态直写拦截域（bin/agent 目录 9 个测试文件），失败形态两类：

1. **工具层异常冒出**：本应「守卫拦截 + 有拦截文案」的用例，实际收到 litenvi 工具层错误 `File has not been read yet. Read it first before writing to it.`（守卫没拦、工具层前置检查先失败），如 hooks.test.mjs S1/S2/S3、guard-fixture-closure-branches 81/83/85/86 等 12 例；
2. **`blocked:false` 断言失败**：断言「应被拦截」得 false，如 S6 裸提交、S8 人工专属状态、SPEC-17-01/02、SC-05/07/10/11 等 17 例（其中 SPEC-17-01 的返回值显示 atb 命令真实执行并被 CLI 拒绝——守卫没在工具边界拦住）。

另有 3 例直接点名根因：87「夹具拷贝清单缺少守卫依赖：scripts/lib/project-dirs-store.mjs、scripts/lib/config-scope.mjs——请同步 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES」；82「commit-store.mjs → ./project-dirs-store.mjs 相对导入解析不到文件」；89「Cannot find module …/plugin/scripts/lib/project-dirs-store.mjs imported from …/commit-store.mjs」。

失败稳定：代表性文件主仓单跑 2 遍结果一致（hooks.test.mjs 两遍均 7 失败），全量重跑 2 轮转通过 0。以上为已复现事实（诊断阶段在临时工作区用两行补丁做过因果实证，见 design.md）。

## 复现步骤

1. 准备环境：主仓 dev 分支（或本条目工作区），依赖已安装（工作区沿 `agent-team-board-worktrees/node_modules` 符号链解析）。
2. 从真实入口执行：

```bash
cd /Users/adichou/Documents/src/agent-team-board
node --test scripts/tests/bin/agent/hooks.test.mjs
# 期望 14 例全过；实际 S1/S2/S3/S6/S7/S8/S10 七例 not ok（"File has not been read yet" 或 blocked:false）
```

3. 记录出现问题的位置及结果：9 个受影响文件（合计 29 例红灯）为 bin/agent/ 下 codex.test.mjs(1)、guard-fixture-closure-branches-bug-20261204-005.test.mjs(6)、guard-fixture-closure-bug-20261204-005.test.mjs(1)、guard-fixture-dep-root-bug-20261224-005.test.mjs(1)、guard-fixture-load-bug-20261222-001.test.mjs(2)、hooks.test.mjs(7)、lite-ai-agent-req-20261126-004.test.mjs(3)、merged-state-guard-req-20261215-003.test.mjs(2)、mock-agent-init-adapter-req-20261130-002.test.mjs(6)。
4. 本单分析新增的红灯用例同口径复现：

```bash
cd /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-005
node --test scripts/tests/bin/agent/guard-fixture-dep-chain-bug-20261225-005.test.mjs
# 当前 2 例均 not ok（分析阶段红灯，属预期）；修复后应 2 例全过
```

## 预期行为

修复（MODULE_COPIES 补两项）后应发生什么按下面三项预期逐条验收；每项给出可观察的判定条件，哪些现有行为不能改变也已写明。

- EXPECT-01 拷贝清单补齐 commit-store 传递依赖链，副本集闭合
- EXPECT-02 夹具世界守卫裁决恢复：直写与补丁两类边界都被拦、写入不生效
- EXPECT-03 既有 29 例拦截用例恢复通过，全量回到仅剩已登记散点

### EXPECT-01 拷贝清单补齐 commit-store 传递依赖链，副本集闭合

`scripts/tests/lib/mock-agent.mjs` 的 MODULE_COPIES 包含 `scripts/lib/project-dirs-store.mjs` 与 `scripts/lib/config-scope.mjs` 两项（REQ-20261221-004 引入），夹具临时插件根里两份副本真实存在，commit-store 副本经真实 ESM 加载成功——二级传递链 project-dirs-store → config-scope 在副本集内闭合，守卫子进程不再启动即失败。
验收条件：本单新增用例 SC-01 三组断言全绿（清单含两项、副本存在、加载不抛错）；文件内按既有惯例补注释记录本次复发（REQ-20261221-004）。

### EXPECT-02 夹具世界守卫裁决恢复：直写与补丁两类边界都被拦、写入不生效

夹具世界里的守卫副本正常启动并裁决：经 mock Agent 对 runtime/status 状态文件 Write 直写被拦截（blocked=true、原因含「已拦截」），不出现「File has not been read yet」工具层异常；经 Codex apply_patch 整文件替换改写状态文件同样被拦截且不冒「找不到补丁上下文」补丁解析异常；两种拦截都发生在写入/应用之前，状态文件内容不变。
验收条件：本单新增用例 SC-01（直写边界）与 SC-02（补丁边界）全绿；状态文件内容不被改动的断言保持成立。

### EXPECT-03 既有 29 例拦截用例恢复通过，全量回到仅剩已登记散点

bin/agent 九个受影响文件（合计 29 例，清单见复现步骤）全部恢复通过——这些用例断言的「守卫拦截 + 拦截文案」既有语义不变、输入不变，只随夹具修复转绿；全量测试红灯只剩 BUG-20261225-006 / 007 / 008 / 009 已登记散点。
验收条件：九个受影响文件按 `node --test scripts/tests/bin/agent/<文件>` 逐个或经 `npm test` 全量跑为 0 fail；本单不为此新增重复用例（豁免说明见 test-cases.md EXPECT-03 节）。

## 验收说明

- **验收方式**：lint + 关联用例跑绿。开发在 MODULE_COPIES 补两项并补注释后，执行 `npm run lint`（0 错误 0 警告）与本单关联用例（下方命令），再按 EXPECT-03 核对九文件 29 例恢复。
- **本单关联用例**：`scripts/tests/bin/agent/guard-fixture-dep-chain-bug-20261225-005.test.mjs`（SC-01 / SC-02，登记见 test-cases.md）。分析阶段实测 2 例红灯（缺项时缺项点名 + 「File has not been read yet」/「找不到补丁上下文」两种短路表象），修复后应 2 例全过。
- **验收命令**（在条目工作区执行）：

```bash
cd /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261225-005
npm run lint
node --test scripts/tests/bin/agent/guard-fixture-dep-chain-bug-20261225-005.test.mjs
node --test scripts/tests/bin/agent/hooks.test.mjs scripts/tests/bin/agent/guard-fixture-closure-bug-20261204-005.test.mjs
# 期望：lint 无输出（0 错误 0 警告）；两文件全部 ok
```

- **不能改变的行为**：29 例既有用例的断言与输入一律不改（它们本来是对的）；守卫「拦截 + 已拦截文案 + 写入不生效」的既有口径不变；MODULE_COPIES 之外的夹具装配逻辑（依赖根符号链、排除清单等）本单不动。
- **未覆盖范围**：其余技术栈（Swift/Python 栈）守卫夹具是否共用此清单未展开（场景登记 SCEN-4，处置 UC-1）；正式修复后的全量测试由开发阶段执行。

## 界面展示

不涉及界面改动（本单只修测试夹具的模块拷贝清单数据，不改任何页面、CLI 交互或文案）。

## 根因与证据（详见 design.md）

- 引入提交 4a31c4a9b（REQ-20261221-004，2026-12-25 12:28 合回）给 commit-store.mjs 加了 `./project-dirs-store.mjs` 导入（该模块再导入 `./config-scope.mjs` 叶子），MODULE_COPIES 两项都没有——守卫副本进程启动即 import 失败，宿主按「钩子运行失败放行」的既有口径（mock-agent.mjs 夹具注释，BUG-20261204-001 修复 / BUG-20261222-011 复发记录）继续执行工具，拦截断言整体失真。
- 时间线证据：12:25 那轮全量（fulltest-2026-12-25T04-25-32-634Z.log，4a31c4a9b 合回前）恰 4 例红灯；12:28 合回后 13:06 那轮 34 例。
- 因果实证：在临时 worktree（独立分支，未动主仓）仅给 MODULE_COPIES 补 `scripts/lib/project-dirs-store.mjs`、`scripts/lib/config-scope.mjs` 两行，hooks.test.mjs 14 例全过（2 遍），其余 8 个受影响文件合计 38 例全过 0 失败——29 例全部由此一处缺口解释，无第二根因。
- 分析复核（2026-12-25，本工作区）：import 行号（commit-store.mjs 第 20 行）、MODULE_COPIES 现状（缺两项）、config-scope.mjs 无任何导入（叶子）、project-dirs-store.mjs 全部 4 个使用点中只有 commit-store.mjs 在守卫 import 闭包内（server.mjs / release-inspect.mjs / case-dev-changes.mjs 不经守卫副本加载，不受夹具影响）——以上逐项对照真实代码核实成立。

## 建议修复方向

在 `scripts/tests/lib/mock-agent.mjs` 的 MODULE_COPIES 补两项：`scripts/lib/project-dirs-store.mjs`、`scripts/lib/config-scope.mjs`（后者为叶子无导入；project-dirs-store 还导入已在清单内的 core-base.mjs 与 stack-support/js/lintest-info.mjs，闭包即闭合），并按文件内既有惯例补注释记录本次复发（REQ-20261221-004）。

原诊断建议的「源码 import 闭包 vs MODULE_COPIES 静态比对守护」经分析核实**已经存在**：guard-fixture-closure-bug-20261204-005.test.mjs 预期 1 即该静态对账，本轮全量失败 87 的点名消息正是它的断言输出——无需另加守护。本单分析已按家族惯例新增回归防线用例（guard-fixture-dep-chain-bug-20261225-005.test.mjs）钉住这次的具体缺口。

## 未验证项

- 正式修复后的开发验收已按上文「验收方式」执行并通过（2026-12-25，条目工作区）：`npm run lint` 退出码 0；本单关联用例 2 例全过；九个受影响文件合计 52 例全过 0 fail（含恢复的 29 例拦截用例）。全量 `npm test` 未在开发阶段重跑（v2 口径验证范围为 lint + 本单关联用例；全量红灯散点归属 BUG-20261225-006 / 007 / 008 / 009 各自登记跟进）。
- 其余技术栈（Swift/Python 栈）的守卫夹具是否共用此清单未展开（处置：UC-1，见 test-cases.md 场景登记）。
