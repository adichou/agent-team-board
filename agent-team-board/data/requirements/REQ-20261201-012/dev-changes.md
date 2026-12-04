## 概览

- 关联提交：2 条（其中纯报告留痕 0 条不计入本报告）
- 开发变更文件：3 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：无法准确区分 AI 开发后变更——开发中途退回已计划后重新认领。撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。下列差异按 Git 提交逐笔展示，不等于开发新增
- 用例总数：26（test-cases.md 登记引用解析到的现存用例；下列差异为 Git 提交逐笔口径，不等于开发新增）
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- 7984e31 doc: 去掉批次概念：AI 分析与 AI 开发各是一个实时 loop，启动后领到队列取空为止，条目能否被领只看条目状态 REQ-20261201-012
  - `agent-team-board/data/requirements/REQ-20261201-012/design.md`（修改文件）：行 +54 −1
    - + 第 4 轮的回归修复只补回一行被误删的导入，不改变任何对外行为，没有新增风险。全量测试目前仍未转绿（原因见文末实施记录），本轮按用户决定不处理。第 5 轮把「开新一轮」的判定收敛到一个函数里，新增一种 400 拒绝（重复启动），见下方第 5 轮实施记录的影响面说明。
    - + ## 实施记录（第 5 轮，2026-12-05）：补上「已有一轮在运行时重复启动被拒绝」（SPEC-03-2）
    - + 
    - + ### 出了什么问题
    - + 
    - + 2026-12-04 晚，AI 测试（run-20261204-231123-7942）对本单六条补登记用例（SC-21～SC-26）实测：5 绿 1 红。红灯是 SC-26「已有一轮在运行时重复启动被拒绝」——在「本轮已开始（`runtime/dispatch/loop.json` 写过 `startedAt`）、无在途运行、队列里还有一条已计划条目」的现场，再点面板「开始」，`POST /api/batch/create` 返回 200 并照常开出新一轮（期望 400，提示「已有进行中的任务：同一时间只有一轮执行」）。这不是别的提交引入的新回归，而是 SPEC-03-2 一直没实现：第 3 轮改造 `/api/batch/create` 时只写了「队列已空则拒绝」，没有写「已有一轮在执行则拒绝」。系统据此把条目退回已计划，本轮按用例修复实现，用例零改动。
    - + 
    - + ### 原因
    - + 
    - + 改造后的 `scripts/server.mjs` 处理 `/api/batch/create` 时只做了一个判断：`i_checkLoop` 显示没有在途运行、且实时队列为空，才拒绝（提示「当前没有可领条目」）；其余情况一律 `i_loopReset` 重置标记并返回 200。`loop.json` 里「本轮已开始」的起点标记（`startedAt`）没有任何消费方，重复点「开始」会把起点时间悄悄改掉、再复制一份调度提示词，让人以为可以同时开两轮。
    - + 
    - + ### 改了什么
    - + 
    - + 只改业务实现两处，用例与 lint 配置零改动：
    - + 
    - + 1. `scripts/lib/batch.mjs` 新增内部接口 `i_loopStart(dataDir)`（包内协作级别，消费方是 server），把「开新一轮」的三个判定收敛到一起，顺序是先拦截、后重置：
    - +    - **已有一轮在执行 → 抛「已有进行中的任务：同一时间只有一轮执行」**（对应 SPEC-03-2）：满足「未终止，且（有在途运行，或本轮已开始且队列里还有可领条目）」即算在执行。终止后放行再开（SPEC-03-4，SC-14/SC-15 守护）；队列已空且无在途时不进入运行态（SPEC-03-1，SC-25 守护）。
    - +    - **队列已空且无在途 → 抛「当前没有可领条目…」**：沿用原措辞与行为。
    - +    - **放行 → `i_loopReset` 写起点标记**，返回候选数。
    - +    - 拒绝路径不触碰 `loop.json`（SC-26 断言起点标记逐字不变）。
    - + 2. `scripts/server.mjs` 的 `/api/batch/create` 处理改为调用 `i_loopStart`，成功回执内容不变（`ok/created/agent/counts/prompt`）。
    - + 
    - + 连带一处访问级别降级：`i_loopReset` 原导出给 server 用，收敛后只剩 batch.mjs 内部使用，全仓无其他消费方（grep 核对，仅注释提及），按项目约定取消导出并改名 `f_loopReset`——这也是 `npm run lint` 的 `atb/no-unused-exports` 判定要求，不是为过 lint 而改规则。
    - + 
    - + ### 先红后绿的证据
    - + 
    - + 修复前（工作区在改动前与 dev 同源）：
    - + 
    - + | 用例 | 命令 | 修复前 | 修复后 |
    - + | ---- | ---- | ---- | ---- |
    - + | SC-26 | `node --test scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` | 红：`重复启动应被拒绝：200 {"ok":true,"created":true,…}`（200 ≠ 400），文件 5/6 通过 | 绿：6/6 |
    - + | SC-21～SC-24 | `node --test scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs` | 绿（15/15） | 绿（15/15） |
    - + | SC-16～SC-18 | `node --test scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs` | 绿（3/3） | 绿（3/3） |
    - + | SC-19、SC-20 | `node --test scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs` | 绿（2/2） | 绿（2/2） |
    - + 
    - + 改动前先实测确认红灯存在（上面的 SC-26 红），再改实现跑绿；`npm run lint` 修复过程中一度报 `i_loopReset` 死导出，按降级处理后 0 错误 0 警告（退出码 0）。
    - + 
    - + ### 影响面对照（不使任何既有用例由绿变红）
    - + 
    - + 改动只影响「重复点开始」这一种 previously-放行的场景；单次启动、终止后重启、队列空拒绝的路径行为不变。在同一工作区改动前后各跑一轮对照：
    - + 
    - + - `scripts/tests/ui/tasks/tasks.test.mjs`（25 例）：改动前后同为 3 绿 22 红——22 条失败全部是既有迁移未完成的失败（该文件属本单「受影响的既有用例」B 类改写范围，按用户决定本轮不处理）。对照方法：先把本单两处源码改动暂存出去、在 dev 原版代码上跑一份纯净基线，再还原改动跑同一文件，逐用例名单见 `runtime/dispatch/runs/run-20261205-765/` 下 pristine-tasks.test-tap.txt（原版）与 after-tasks.test-tap.txt（修复后），两者逐用例一致，无一条由绿变红。
    - + - `scripts/tests/ui/requirements/requirements-tasks.test.mjs`（7 例）：改动前后同为 6 绿 1 红（SC-REQ-TASK-07，既有失败）。
    - + - `scripts/tests/ui/batch/receipt-usage.test.mjs`、`retire-dep-blocked-req-20261124-004.test.mjs`、`worker-spec-refresh-bug-20261202-034.test.mjs`：改动前后同为全红（既有失败），数量不变。
    - + 
    - + ### 上报受阻记录（2026-12-05）：用例保护检查误报，已登记 BUG-20261205-001 待人工决策
    - + 
    - + 修复完成、用例与 lint 全绿之后，`atb report` 被「已确认用例保护检查」拦下：指认 `scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs` 的 SC-04 被「本单修改」。本轮没有触碰任何测试文件（改动只有 `scripts/lib/batch.mjs`、`scripts/server.mjs`），工作区该文件与 dev 完全一致。误报根因：上轮合回后工作区目录被清理，本轮认领在工作区「新建/重建」分支里进行，该分支返回值不带 `baselineSync`，BUG-20261201-006 的基线校正（把 dev 上他单改过的测试文件条目换成目标分支版本）被跳过——基线里留存的还是 r4 认领时的旧版本，而 dev 在 r4 认领后由 BUG-20261204-004（bebf4642）改过这个文件，对照时把 dev 自带的改动误算到本单头上。拦截提示的「恢复到认领时的版本」会把 dev 已合入的他单改动回退掉，不能照做；用例本身没有写错，也不需要交回分析修订。已按 /bug 口径登记 BUG-20261205-001（独立 Bug，不填引入来源），本条目按「需人工决策」流程 hold：请人工决定是批准按 BUG-20261201-006 同一口径校正该文件的基线条目后原运行重新上报，还是先修复 BUG-20261205-001 再重新认领。证据与归因全文：`agent-team-board/runtime/dispatch/runs/run-20261205-765/report-blocked-case-protection.md`。本单第 5 轮修复本身（两处源码改动 + 26/26 用例 + lint 0/0）已完成并随工作区保留。
    - + 
    - + ### 与分析口径的两点说明（供人工复核参考，不阻塞本单）
    - + 
    - + 1. 「已有一轮在执行」里「有在途运行」不要求 `startedAt` 存在：调度会话直接 `loop next` 领取（不经面板「开始」）时 `loop.json` 可能还没写起点标记，此时点「开始」同样按 SPEC-03-2 拒绝，避免人工误以为可以并行开第二会话。终止态（`aborted`）不受此判断影响，仍可再开。
    - + 2. 本轮未动的既有失败：`tasks.test.mjs` 等 B/C 类迁移与本轮之前已存在的失败，按用户在 r4 时的决定继续不处理；本单 26 条登记用例全部绿灯。
    - + 
    - − 第 4 轮的回归修复只补回一行被误删的导入，不改变任何对外行为，没有新增风险。全量测试目前仍未转绿（原因见文末实施记录），本轮按用户决定不处理。

## 本次合回的文件

- `scripts/lib/batch.mjs`
- `scripts/server.mjs`
- `agent-team-board/data/requirements/REQ-20261201-012/design.md`

## 界面数据

```dev-changes-json
{"itemId":"REQ-20261201-012","commits":2,"excluded":0,"unreadable":[],"timeline":[{"short":"7984e31","subject":"doc: 去掉批次概念：AI 分析与 AI 开发各是一个实时 loop，启动后领到队列取空为止，条目能否被领只看条目状态 REQ-20261201-012","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261201-012/design.md","status":"M","lines":{"added":["第 4 轮的回归修复只补回一行被误删的导入，不改变任何对外行为，没有新增风险。全量测试目前仍未转绿（原因见文末实施记录），本轮按用户决定不处理。第 5 轮把「开新一轮」的判定收敛到一个函数里，新增一种 400 拒绝（重复启动），见下方第 5 轮实施记录的影响面说明。","## 实施记录（第 5 轮，2026-12-05）：补上「已有一轮在运行时重复启动被拒绝」（SPEC-03-2）","","### 出了什么问题","","2026-12-04 晚，AI 测试（run-20261204-231123-7942）对本单六条补登记用例（SC-21～SC-26）实测：5 绿 1 红。红灯是 SC-26「已有一轮在运行时重复启动被拒绝」——在「本轮已开始（\u0060runtime/dispatch/loop.json\u0060 写过 \u0060startedAt\u0060）、无在途运行、队列里还有一条已计划条目」的现场，再点面板「开始」，\u0060POST /api/batch/create\u0060 返回 200 并照常开出新一轮（期望 400，提示「已有进行中的任务：同一时间只有一轮执行」）。这不是别的提交引入的新回归，而是 SPEC-03-2 一直没实现：第 3 轮改造 \u0060/api/batch/create\u0060 时只写了「队列已空则拒绝」，没有写「已有一轮在执行则拒绝」。系统据此把条目退回已计划，本轮按用例修复实现，用例零改动。","","### 原因","","改造后的 \u0060scripts/server.mjs\u0060 处理 \u0060/api/batch/create\u0060 时只做了一个判断：\u0060i_checkLoop\u0060 显示没有在途运行、且实时队列为空，才拒绝（提示「当前没有可领条目」）；其余情况一律 \u0060i_loopReset\u0060 重置标记并返回 200。\u0060loop.json\u0060 里「本轮已开始」的起点标记（\u0060startedAt\u0060）没有任何消费方，重复点「开始」会把起点时间悄悄改掉、再复制一份调度提示词，让人以为可以同时开两轮。","","### 改了什么","","只改业务实现两处，用例与 lint 配置零改动：","","1. \u0060scripts/lib/batch.mjs\u0060 新增内部接口 \u0060i_loopStart(dataDir)\u0060（包内协作级别，消费方是 server），把「开新一轮」的三个判定收敛到一起，顺序是先拦截、后重置：","   - **已有一轮在执行 → 抛「已有进行中的任务：同一时间只有一轮执行」**（对应 SPEC-03-2）：满足「未终止，且（有在途运行，或本轮已开始且队列里还有可领条目）」即算在执行。终止后放行再开（SPEC-03-4，SC-14/SC-15 守护）；队列已空且无在途时不进入运行态（SPEC-03-1，SC-25 守护）。","   - **队列已空且无在途 → 抛「当前没有可领条目…」**：沿用原措辞与行为。","   - **放行 → \u0060i_loopReset\u0060 写起点标记**，返回候选数。","   - 拒绝路径不触碰 \u0060loop.json\u0060（SC-26 断言起点标记逐字不变）。","2. \u0060scripts/server.mjs\u0060 的 \u0060/api/batch/create\u0060 处理改为调用 \u0060i_loopStart\u0060，成功回执内容不变（\u0060ok/created/agent/counts/prompt\u0060）。","","连带一处访问级别降级：\u0060i_loopReset\u0060 原导出给 server 用，收敛后只剩 batch.mjs 内部使用，全仓无其他消费方（grep 核对，仅注释提及），按项目约定取消导出并改名 \u0060f_loopReset\u0060——这也是 \u0060npm run lint\u0060 的 \u0060atb/no-unused-exports\u0060 判定要求，不是为过 lint 而改规则。","","### 先红后绿的证据","","修复前（工作区在改动前与 dev 同源）：","","| 用例 | 命令 | 修复前 | 修复后 |","| ---- | ---- | ---- | ---- |","| SC-26 | \u0060node --test scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs\u0060 | 红：\u0060重复启动应被拒绝：200 {\"ok\":true,\"created\":true,…}\u0060（200 ≠ 400），文件 5/6 通过 | 绿：6/6 |","| SC-21～SC-24 | \u0060node --test scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs\u0060 | 绿（15/15） | 绿（15/15） |","| SC-16～SC-18 | \u0060node --test scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs\u0060 | 绿（3/3） | 绿（3/3） |","| SC-19、SC-20 | \u0060node --test scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs\u0060 | 绿（2/2） | 绿（2/2） |","","改动前先实测确认红灯存在（上面的 SC-26 红），再改实现跑绿；\u0060npm run lint\u0060 修复过程中一度报 \u0060i_loopReset\u0060 死导出，按降级处理后 0 错误 0 警告（退出码 0）。","","### 影响面对照（不使任何既有用例由绿变红）","","改动只影响「重复点开始」这一种 previously-放行的场景；单次启动、终止后重启、队列空拒绝的路径行为不变。在同一工作区改动前后各跑一轮对照：","","- \u0060scripts/tests/ui/tasks/tasks.test.mjs\u0060（25 例）：改动前后同为 3 绿 22 红——22 条失败全部是既有迁移未完成的失败（该文件属本单「受影响的既有用例」B 类改写范围，按用户决定本轮不处理）。对照方法：先把本单两处源码改动暂存出去、在 dev 原版代码上跑一份纯净基线，再还原改动跑同一文件，逐用例名单见 \u0060runtime/dispatch/runs/run-20261205-765/\u0060 下 pristine-tasks.test-tap.txt（原版）与 after-tasks.test-tap.txt（修复后），两者逐用例一致，无一条由绿变红。","- \u0060scripts/tests/ui/requirements/requirements-tasks.test.mjs\u0060（7 例）：改动前后同为 6 绿 1 红（SC-REQ-TASK-07，既有失败）。","- \u0060scripts/tests/ui/batch/receipt-usage.test.mjs\u0060、\u0060retire-dep-blocked-req-20261124-004.test.mjs\u0060、\u0060worker-spec-refresh-bug-20261202-034.test.mjs\u0060：改动前后同为全红（既有失败），数量不变。","","### 上报受阻记录（2026-12-05）：用例保护检查误报，已登记 BUG-20261205-001 待人工决策","","修复完成、用例与 lint 全绿之后，\u0060atb report\u0060 被「已确认用例保护检查」拦下：指认 \u0060scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs\u0060 的 SC-04 被「本单修改」。本轮没有触碰任何测试文件（改动只有 \u0060scripts/lib/batch.mjs\u0060、\u0060scripts/server.mjs\u0060），工作区该文件与 dev 完全一致。误报根因：上轮合回后工作区目录被清理，本轮认领在工作区「新建/重建」分支里进行，该分支返回值不带 \u0060baselineSync\u0060，BUG-20261201-006 的基线校正（把 dev 上他单改过的测试文件条目换成目标分支版本）被跳过——基线里留存的还是 r4 认领时的旧版本，而 dev 在 r4 认领后由 BUG-20261204-004（bebf4642）改过这个文件，对照时把 dev 自带的改动误算到本单头上。拦截提示的「恢复到认领时的版本」会把 dev 已合入的他单改动回退掉，不能照做；用例本身没有写错，也不需要交回分析修订。已按 /bug 口径登记 BUG-20261205-001（独立 Bug，不填引入来源），本条目按「需人工决策」流程 hold：请人工决定是批准按 BUG-20261201-006 同一口径校正该文件的基线条目后原运行重新上报，还是先修复 BUG-20261205-001 再重新认领。证据与归因全文：\u0060agent-team-board/runtime/dispatch/runs/run-20261205-765/report-blocked-case-protection.md\u0060。本单第 5 轮修复本身（两处源码改动 + 26/26 用例 + lint 0/0）已完成并随工作区保留。","","### 与分析口径的两点说明（供人工复核参考，不阻塞本单）","","1. 「已有一轮在执行」里「有在途运行」不要求 \u0060startedAt\u0060 存在：调度会话直接 \u0060loop next\u0060 领取（不经面板「开始」）时 \u0060loop.json\u0060 可能还没写起点标记，此时点「开始」同样按 SPEC-03-2 拒绝，避免人工误以为可以并行开第二会话。终止态（\u0060aborted\u0060）不受此判断影响，仍可再开。","2. 本轮未动的既有失败：\u0060tasks.test.mjs\u0060 等 B/C 类迁移与本轮之前已存在的失败，按用户在 r4 时的决定继续不处理；本单 26 条登记用例全部绿灯。",""],"removed":["第 4 轮的回归修复只补回一行被误删的导入，不改变任何对外行为，没有新增风险。全量测试目前仍未转绿（原因见文末实施记录），本轮按用户决定不处理。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":18,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"ctx","t":""},{"k":"del","t":"第 4 轮的回归修复只补回一行被误删的导入，不改变任何对外行为，没有新增风险。全量测试目前仍未转绿（原因见文末实施记录），本轮按用户决定不处理。"},{"k":"add","t":"第 4 轮的回归修复只补回一行被误删的导入，不改变任何对外行为，没有新增风险。全量测试目前仍未转绿（原因见文末实施记录），本轮按用户决定不处理。第 5 轮把「开新一轮」的判定收敛到一个函数里，新增一种 400 拒绝（重复启动），见下方第 5 轮实施记录的影响面说明。"},{"k":"ctx","t":""},{"k":"add","t":"## 实施记录（第 5 轮，2026-12-05）：补上「已有一轮在运行时重复启动被拒绝」（SPEC-03-2）"},{"k":"add","t":""},{"k":"add","t":"### 出了什么问题"},{"k":"add","t":""},{"k":"add","t":"2026-12-04 晚，AI 测试（run-20261204-231123-7942）对本单六条补登记用例（SC-21～SC-26）实测：5 绿 1 红。红灯是 SC-26「已有一轮在运行时重复启动被拒绝」——在「本轮已开始（\u0060runtime/dispatch/loop.json\u0060 写过 \u0060startedAt\u0060）、无在途运行、队列里还有一条已计划条目」的现场，再点面板「开始」，\u0060POST /api/batch/create\u0060 返回 200 并照常开出新一轮（期望 400，提示「已有进行中的任务：同一时间只有一轮执行」）。这不是别的提交引入的新回归，而是 SPEC-03-2 一直没实现：第 3 轮改造 \u0060/api/batch/create\u0060 时只写了「队列已空则拒绝」，没有写「已有一轮在执行则拒绝」。系统据此把条目退回已计划，本轮按用例修复实现，用例零改动。"},{"k":"add","t":""},{"k":"add","t":"### 原因"},{"k":"add","t":""},{"k":"add","t":"改造后的 \u0060scripts/server.mjs\u0060 处理 \u0060/api/batch/create\u0060 时只做了一个判断：\u0060i_checkLoop\u0060 显示没有在途运行、且实时队列为空，才拒绝（提示「当前没有可领条目」）；其余情况一律 \u0060i_loopReset\u0060 重置标记并返回 200。\u0060loop.json\u0060 里「本轮已开始」的起点标记（\u0060startedAt\u0060）没有任何消费方，重复点「开始」会把起点时间悄悄改掉、再复制一份调度提示词，让人以为可以同时开两轮。"},{"k":"add","t":""},{"k":"add","t":"### 改了什么"},{"k":"add","t":""},{"k":"add","t":"只改业务实现两处，用例与 lint 配置零改动："},{"k":"add","t":""},{"k":"add","t":"1. \u0060scripts/lib/batch.mjs\u0060 新增内部接口 \u0060i_loopStart(dataDir)\u0060（包内协作级别，消费方是 server），把「开新一轮」的三个判定收敛到一起，顺序是先拦截、后重置："},{"k":"add","t":"   - **已有一轮在执行 → 抛「已有进行中的任务：同一时间只有一轮执行」**（对应 SPEC-03-2）：满足「未终止，且（有在途运行，或本轮已开始且队列里还有可领条目）」即算在执行。终止后放行再开（SPEC-03-4，SC-14/SC-15 守护）；队列已空且无在途时不进入运行态（SPEC-03-1，SC-25 守护）。"},{"k":"add","t":"   - **队列已空且无在途 → 抛「当前没有可领条目…」**：沿用原措辞与行为。"},{"k":"add","t":"   - **放行 → \u0060i_loopReset\u0060 写起点标记**，返回候选数。"},{"k":"add","t":"   - 拒绝路径不触碰 \u0060loop.json\u0060（SC-26 断言起点标记逐字不变）。"},{"k":"add","t":"2. \u0060scripts/server.mjs\u0060 的 \u0060/api/batch/create\u0060 处理改为调用 \u0060i_loopStart\u0060，成功回执内容不变（\u0060ok/created/agent/counts/prompt\u0060）。"},{"k":"add","t":""},{"k":"add","t":"连带一处访问级别降级：\u0060i_loopReset\u0060 原导出给 server 用，收敛后只剩 batch.mjs 内部使用，全仓无其他消费方（grep 核对，仅注释提及），按项目约定取消导出并改名 \u0060f_loopReset\u0060——这也是 \u0060npm run lint\u0060 的 \u0060atb/no-unused-exports\u0060 判定要求，不是为过 lint 而改规则。"},{"k":"add","t":""},{"k":"add","t":"### 先红后绿的证据"},{"k":"add","t":""},{"k":"add","t":"修复前（工作区在改动前与 dev 同源）："},{"k":"add","t":""},{"k":"add","t":"| 用例 | 命令 | 修复前 | 修复后 |"},{"k":"add","t":"| ---- | ---- | ---- | ---- |"},{"k":"add","t":"| SC-26 | \u0060node --test scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs\u0060 | 红：\u0060重复启动应被拒绝：200 {\"ok\":true,\"created\":true,…}\u0060（200 ≠ 400），文件 5/6 通过 | 绿：6/6 |"},{"k":"add","t":"| SC-21～SC-24 | \u0060node --test scripts/tests/bin/loop/loop-next-req-20261201-012.test.mjs\u0060 | 绿（15/15） | 绿（15/15） |"},{"k":"add","t":"| SC-16～SC-18 | \u0060node --test scripts/tests/bin/commands/new-init-entry-req-20261201-012.test.mjs\u0060 | 绿（3/3） | 绿（3/3） |"},{"k":"add","t":"| SC-19、SC-20 | \u0060node --test scripts/tests/ui/requirements/new-form-entry-req-20261201-012.test.mjs\u0060 | 绿（2/2） | 绿（2/2） |"},{"k":"add","t":""},{"k":"add","t":"改动前先实测确认红灯存在（上面的 SC-26 红），再改实现跑绿；\u0060npm run lint\u0060 修复过程中一度报 \u0060i_loopReset\u0060 死导出，按降级处理后 0 错误 0 警告（退出码 0）。"},{"k":"add","t":""},{"k":"add","t":"### 影响面对照（不使任何既有用例由绿变红）"},{"k":"add","t":""},{"k":"add","t":"改动只影响「重复点开始」这一种 previously-放行的场景；单次启动、终止后重启、队列空拒绝的路径行为不变。在同一工作区改动前后各跑一轮对照："},{"k":"add","t":""},{"k":"add","t":"- \u0060scripts/tests/ui/tasks/tasks.test.mjs\u0060（25 例）：改动前后同为 3 绿 22 红——22 条失败全部是既有迁移未完成的失败（该文件属本单「受影响的既有用例」B 类改写范围，按用户决定本轮不处理）。对照方法：先把本单两处源码改动暂存出去、在 dev 原版代码上跑一份纯净基线，再还原改动跑同一文件，逐用例名单见 \u0060runtime/dispatch/runs/run-20261205-765/\u0060 下 pristine-tasks.test-tap.txt（原版）与 after-tasks.test-tap.txt（修复后），两者逐用例一致，无一条由绿变红。"},{"k":"add","t":"- \u0060scripts/tests/ui/requirements/requirements-tasks.test.mjs\u0060（7 例）：改动前后同为 6 绿 1 红（SC-REQ-TASK-07，既有失败）。"},{"k":"add","t":"- \u0060scripts/tests/ui/batch/receipt-usage.test.mjs\u0060、\u0060retire-dep-blocked-req-20261124-004.test.mjs\u0060、\u0060worker-spec-refresh-bug-20261202-034.test.mjs\u0060：改动前后同为全红（既有失败），数量不变。"},{"k":"add","t":""},{"k":"add","t":"### 上报受阻记录（2026-12-05）：用例保护检查误报，已登记 BUG-20261205-001 待人工决策"},{"k":"add","t":""},{"k":"add","t":"修复完成、用例与 lint 全绿之后，\u0060atb report\u0060 被「已确认用例保护检查」拦下：指认 \u0060scripts/tests/ui/requirements/worktree-reverify-async-bug-20261202-007.test.mjs\u0060 的 SC-04 被「本单修改」。本轮没有触碰任何测试文件（改动只有 \u0060scripts/lib/batch.mjs\u0060、\u0060scripts/server.mjs\u0060），工作区该文件与 dev 完全一致。误报根因：上轮合回后工作区目录被清理，本轮认领在工作区「新建/重建」分支里进行，该分支返回值不带 \u0060baselineSync\u0060，BUG-20261201-006 的基线校正（把 dev 上他单改过的测试文件条目换成目标分支版本）被跳过——基线里留存的还是 r4 认领时的旧版本，而 dev 在 r4 认领后由 BUG-20261204-004（bebf4642）改过这个文件，对照时把 dev 自带的改动误算到本单头上。拦截提示的「恢复到认领时的版本」会把 dev 已合入的他单改动回退掉，不能照做；用例本身没有写错，也不需要交回分析修订。已按 /bug 口径登记 BUG-20261205-001（独立 Bug，不填引入来源），本条目按「需人工决策」流程 hold：请人工决定是批准按 BUG-20261201-006 同一口径校正该文件的基线条目后原运行重新上报，还是先修复 BUG-20261205-001 再重新认领。证据与归因全文：\u0060agent-team-board/runtime/dispatch/runs/run-20261205-765/report-blocked-case-protection.md\u0060。本单第 5 轮修复本身（两处源码改动 + 26/26 用例 + lint 0/0）已完成并随工作区保留。"},{"k":"add","t":""},{"k":"add","t":"### 与分析口径的两点说明（供人工复核参考，不阻塞本单）"},{"k":"add","t":""},{"k":"add","t":"1. 「已有一轮在执行」里「有在途运行」不要求 \u0060startedAt\u0060 存在：调度会话直接 \u0060loop next\u0060 领取（不经面板「开始」）时 \u0060loop.json\u0060 可能还没写起点标记，此时点「开始」同样按 SPEC-03-2 拒绝，避免人工误以为可以并行开第二会话。终止态（\u0060aborted\u0060）不受此判断影响，仍可再开。"},{"k":"add","t":"2. 本轮未动的既有失败：\u0060tasks.test.mjs\u0060 等 B/C 类迁移与本轮之前已存在的失败，按用户在 r4 时的决定继续不处理；本单 26 条登记用例全部绿灯。"},{"k":"add","t":""},{"k":"ctx","t":"## 实施记录（第 4 轮，2026-12-04）：修复「登记条目 / 初始化看板」入口报未定义"},{"k":"ctx","t":""},{"k":"ctx","t":"### 出了什么问题"}]}]}}],"entryFields":[]},{"short":"d1ab162","subject":"feat: 去掉批次概念：AI 分析与 AI 开发各是一个实时 loop，启动后领到队列取空为止，条目能否被领只看条目状态 REQ-20261201-012","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/requirements/REQ-20261201-012/design.md","status":"M"}],"entryFields":[],"testBaseline":{"state":"missing","reason":"开发中途退回已计划后重新认领","detail":"撤单重排或待人工决策复工后，被退回轮次的改动已混入工作区，无法再区分它们与开发前已有内容。"},"testCases":{"total":26,"invalidRefs":[],"added":null,"modified":null,"removed":null,"unknownFiles":0}}
```
