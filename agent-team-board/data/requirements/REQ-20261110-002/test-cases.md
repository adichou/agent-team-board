# 测试用例 — REQ-20261110-002 「待人工确认」的地方运行测试不要运行全量测试，只运行所涉及的用例即可

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。规格与验收条件见同目录 README.md，方案骨架见 design.md。

## 用例统计

本单登记 4 个新行为红灯用例，均在 UI 分区（`scripts/tests/ui/tasks/`）。另有 8 个既有用例受影响（2 个行为修订、6 个装配修订），其中 4 个在 UI 分区、4 个在 bin 分区（`scripts/tests/bin/tasks/`，同样经浏览器页面驱动）。这 8 例仅作影响与关联回归说明，不登记为本单新行为用例。——全部为浏览器黑盒用例（lite 链：真实页面 + 生产前后端，环境边界经 litenvi-node 的命令/文件/git 门面控制；UI 分区——启动 `scripts/atb.mjs serve`，经 `http://127.0.0.1:<port>/?project=/mock/project` 进入任务页确认面板）。涉及文件分组依据 `i_TEST_PATH_PREFIX`（`scripts/tests/`）口径，测试复验行为的直接断言对象是确认面板动作（重新核验 / 确认并继续）落账的 `verify.test` 与命令调用账本（`liteChildProcess.t_calls()`）。

### 用例与规格映射

| 规格维度 | 用例（编号 · 文件 · 方法） | 状态 |
| --- | --- | --- |
| SPEC-01 涉及用例判定（git 历史 ∪ 候选/账面） | SC-CF-02（并集行为证据：已提交 + 补交文件都在命令参数中）· `scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs` | 新增 |
| SPEC-02 重新核验只运行涉及用例 | SC-CF-01 · 同上；SC-TASK-VERIFY-01/02（异步/互斥面回归装配修订）· `scripts/tests/ui/tasks/verify-async.test.mjs` | SC-CF-01 新增；SC-TASK-VERIFY-01/02 装配修订 |
| SPEC-03 确认并继续只运行涉及用例 | SC-CF-02 · 同上新文件；SC-CONFIRM-19（失败拦截面，装配+替身修订）· `scripts/tests/ui/tasks/confirms.test.mjs` | SC-CF-02 新增；SC-CONFIRM-19 修订 |
| SPEC-04 无涉及用例跳过 | SC-CF-03 · 新文件；SC-CONFIRM-33（跳过条件与原因随涉及口径修订）· `scripts/tests/ui/tasks/confirms.test.mjs` | SC-CF-03 新增；SC-CONFIRM-33 修订 |
| SPEC-05 失败拦截与既有异常口径 | SC-CF-04 · 新文件；confirm-multi-instance 4 例（多实例/中断/迟到结果面，装配修订）· `scripts/tests/bin/tasks/confirm-multi-instance.test.mjs` | SC-CF-04 新增；4 例装配修订 |

超时口径（60 分钟链）、服务重启留痕、过期写回守卫等既有异常面不重复立例：由 SC-CONFIRM-28/32（未修订，应保持绿）、confirm-multi-instance 未修订 7 例与 SC-TASK-VERIFY 系列承载，本轮核查其断言不依赖「npm test」字面形态。

入口链：`i_openConfirmation` → `i_openBoard` → `node scripts/atb.mjs serve` → 首页 `/?project=/mock/project` → 任务页确认卡片。复用已安装的 litenvi-node 0.1.0（`file:../litenvi-node`），未增依赖。

本轮对 SC-CF-01/02/04 的装配断言移入用例本体；SC-CF-01/02 加强为精确文件参数断言，验证没有夹带无关文件或重复文件，原有业务预期不变。

### 关联验证记录（上一分析轮留存，本轮复核见下）

| 命令 | 范围 | 结果 |
| --- | --- | --- |
| `npx eslint <本单全部涉改测试文件>` | lint 静态扫描 | 通过（0 错误 0 警告） |
| `node --test scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs` | 新用例 4 例 | 4 红——全部为未实现行为的断言红灯（node --test 调用 0 次、`cmd:"npm test"` 未 skipped、确认未被拦截），非装配问题 |
| `node --test scripts/tests/ui/tasks/verify-async.test.mjs` | 装配修订 2 例 | 2 绿（双命令替身共用闸门，两阶段实现下运行中窗口都成立） |
| `node --test scripts/tests/ui/tasks/confirms.test.mjs` | 全文件 31 例 | 28 绿；SC-CONFIRM-19 / SC-CONFIRM-33 红为本单预期红灯；SC-CONFIRM-11 为工作区既有红（与本单无关，已用单文件 stash 对照原版复现同样红灯，未修订） |
| `node --test scripts/tests/bin/tasks/confirm-multi-instance.test.mjs` | 全文件 13 例 | 13 绿——含 4 个装配修订用例（当前实现下经 npm 替身承载「测试运行中」窗口；实现后由 node --test 行为钩子承载，窗口语义不变） |

红灯即开发输入：实现 `node --test <涉及用例>` 直连与「无涉及用例跳过」口径后，上述预期红灯应转绿；SC-CONFIRM-11 不在本单范围。

### 本轮复核（run-20261124-171951-c4aa，2026-11-24）

- `npm run lint`：改前真实执行退出 0；改后复核亦退出 0（0 错误、0 警告）。未修改任何 lint 规则、配置或扫描范围。
- `node --test scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs`：修改前 4 例均为断言红灯，非超时或装配错误；修改后复核亦退出 0（0 错误、0 警告）。
- `node --test scripts/tests/ui/tasks/verify-async.test.mjs scripts/tests/ui/tasks/confirms.test.mjs scripts/tests/bin/tasks/confirm-multi-instance.test.mjs`：退出 1，46 例中 43 通过、3 失败。verify-async 2 通过、multi-instance 13 通过；confirms 31 例中 28 通过，SC-CONFIRM-19 在等待 waiting 时观察到 resolved 后轮询到期（受本单尚未实现影响，但不是登记红灯），SC-CONFIRM-33 直接断言旧 skipped 原因文本失败，SC-CONFIRM-11 直接断言超时提示为空失败（本轮未触碰该方法，不把它归作本单新增行为红灯）。没有跳过、取消或待办。
- 上一轮提到的 stash 对照属于原文留存，本轮未重复做任何 stash 或工作区回退。共享文件保留原状。本轮只修改本单专用测试及条目文档，没有改业务实现、依赖或测试报告。

### 用例影响与变更说明

**直接修订的既有用例（先列明影响，再已完成修订）：**

| 用例编号与名称 | 实际文件/方法 | 规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-CONFIRM-19 测试失败时继续被拒绝 | `scripts/tests/ui/tasks/confirms.test.mjs` · `test_SC_CONFIRM_19_测试失败时继续被拒绝` | SPEC-03：测试复验从 npm test 全量改为 node --test 涉及用例；失败拦截语义不变 | 失败注入对象从 npm 命令改为 node 命令（退出码 1）；世界补本单测试文件候选（涉及集非空）；npm 替身保留成功回包防实现透传 | 修改：不修订则实现后涉及集为空 → skipped → 确认成功，用例意图（失败拦截）失效 | `node --test --test-name-pattern="SC-CONFIRM-19" scripts/tests/ui/tasks/confirms.test.mjs` |
| SC-CONFIRM-33 核验无涉及用例按 skipped 跳过 | 同上 · `test_SC_CONFIRM_33_核验无涉及用例按_skipped_跳过` | SPEC-04：跳过条件从「项目无 package.json / 未配置测试脚本」收敛为「涉及用例为空」，package.json 不再参与判定 | 断言原因文案从 `/无 package.json/` 改为 `/无涉及测试用例/`；npm 零调用断言保留，世界仍删除 package.json 作回归形态 | 修改：旧断言在新口径下必然失败（原因文案换口径） | 同上（pattern=SC-CONFIRM-33） |
| SC-TASK-VERIFY-01 核验异步任务闭环 | `scripts/tests/ui/tasks/verify-async.test.mjs` · `test_SC_TASK_VERIFY_01_核验异步任务闭环` | SPEC-02：测试执行命令变化影响装配，行为断言（任务句柄/阶段/结论）不变 | 测试命令替身从仅 npm 扩展为 npm+node 共用同一闸门；世界播种本单涉及测试文件（setup 经 git 含单号提交） | 装配修订：不修订则实现后涉及集空 → skipped → stage 不到 test，用例失效 | `node --test scripts/tests/ui/tasks/verify-async.test.mjs` |
| SC-TASK-VERIFY-02 运行中互斥与完成解除 | 同上 · `test_SC_TASK_VERIFY_02_运行中互斥与完成解除` | 同上 | 同上（两段闸门） | 同上 | 同上 |
| 第二实例启动不会中断第一实例正在确认的任务 | `scripts/tests/bin/tasks/confirm-multi-instance.test.mjs` · `test_第二实例启动不会中断第一实例正在确认的任务` | SPEC-05/既有异步面：测试命令变化影响装配 | 候选加本单测试文件（?? 状态）；npm/node 双替身共用闸门 | 装配修订：不修订则实现后无测试可跑 → 无运行中窗口 | `node --test scripts/tests/bin/tasks/confirm-multi-instance.test.mjs` |
| 新实例完成确认后旧测试失败不能回退结果 | 同上 · `test_新实例完成确认后旧测试失败不能回退结果` | 同上 | npm/node 双替身共用计数（第一轮挂起失败、第二轮成功） | 同上 | 同上 |
| 新实例恢复时保留中断留痕和旧核验结论 | 同上 · `test_新实例恢复时保留中断留痕和旧核验结论` | 同上（核验路径，候选须清零） | setup 经 git 以含单号消息提交涉及文件（git 历史路提供涉及集）；npm/node 双替身共用闸门 | 同上 | 同上 |
| 原实例退出后第二实例提示确认任务已中断 | 同上 · `test_原实例退出后第二实例提示确认任务已中断` | 同上 | 候选加本单测试文件；npm/node 双替身共用闸门 | 同上 | 同上 |

**影响但未修订（跨条目，须向该条目/后续轮次交底）：**

| 用例编号与名称 | 实际文件/方法 | 影响 | 不修订的原因与建议 |
| --- | --- | --- | --- |
| SC-PROG-01/02/03/04（4 例） | `scripts/tests/ui/tasks/verify-test-progress-req20261101-001.test.mjs` | 该文件断言 `testRec.cmd.includes('npm test')` 与文案 `测试未通过（npm test 退出码 1）`；本单落地后命令变为 `node --test <涉及文件>`、其世界（无涉及用例种子）会走 skipped，stage 到 test 的断言也会失效 | 该文件是**未跟踪的新文件**，属另一未实施条目 REQ-20261101-001（测试运行中显示具体用例）的预期红灯用例，不是既有绿用例；本轮不修改其他条目的交付物。REQ-20261101-001 实施时若本单已落地，需按本单口径同步其装配（涉及用例种子 + node 命令替身）与命令断言；两单的落地顺序会影响该文件断言基线，建议主调度在派发 REQ-20261101-001 时携带本说明 |

**核查后不受影响（未修订）的关联用例**：confirms.test.mjs 的 SC-CONFIRM-18/21/23/24/25/26/27/28/30/32/34（核验通过/超时口径/只读扫描/幂等/换轮等，断言不依赖命令字面形态，skipped 路径下语义不变）；confirm-multi-instance.test.mjs 未修订 9 例（409 互斥、恢复闭环、PID 复用、幂等、换轮——npm 即时成功替身在 skipped 路径下闲置无害，本轮实跑 13 例全绿佐证）。

### 本轮尚未覆盖的范围

本轮 4 例直接验证选例命令、补交并集、空集与失败拦截；没有新建超时终止、取消、git 查询失败、删除测试文件、多个历史提交及极大量文件的直接用例。多实例竞态及互斥由关联既有用例验证，不将其通过推断为所有取消/超时分支已覆盖。

## 具体用例

> 「当前红灯原因」一栏描述未实现状态下该用例的失败形态，作为开发输入；实现后应转绿。

### SPEC-01 涉及用例判定（git 历史 ∪ 候选/账面，scripts/tests/ 前缀，去重）

#### 正常流程

##### SC-CF-02 确认并继续补交后只运行涉及用例（兼 SPEC-01 并集证据）

- 对应规格：SPEC-03 主行为；SPEC-01（已提交的 `scripts/tests/mock-scoped.test.mjs` 与候选未入库的 `scripts/tests/mock-pending.test.mjs` 两路并集都在命令参数中）。
- 前置数据：开发确认种子（`i_seedDevelopConfirm`）；已入库涉及文件（setup 改写内容后以含单号消息 `test: 涉及用例 REQ-20261008-001` 提交，模拟本单收口 test 组）；候选另有 `?? scripts/tests/mock-pending.test.mjs`；npm/node 命令替身（node 记录 argv）。
- 入口操作：任务页确认面板点「确认并继续」（授权补交 → 测试复验 → resolved）。
- 预期：记录 resolved；node 替身恰一次 `--test` 调用且参数同时包含两个涉及文件、无 `**` 全量 glob；npm 调用数为 0；落账 `verify.test.cmd` 含 `node --test`。
- 独立观测：node 替身 argv 记录、`liteChildProcess.t_calls()` npm 计数、确认记录 JSON（resolved / verify.test）。
- 实际文件/方法：`scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs` · `test_SC_CF_02_确认并继续补交后只运行涉及用例`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs","method":"test_SC_CF_02_确认并继续补交后只运行涉及用例"}
```
- 当前红灯原因：node --test 调用 0 次（当前实现跑 npm test，npm 替身成功 → 确认 resolved，但涉及用例命令断言失败）。

### SPEC-02 重新核验只运行涉及用例

#### 正常流程

##### SC-CF-01 重新核验只运行本单涉及用例

- 对应规格：SPEC-02（含 SPEC-01 的 git 历史路）。
- 前置数据：同上种子（候选清零：gitChanges 为空，涉及文件经 git 含单号提交入库）；npm/node 替身。
- 入口操作：确认面板点「重新核验」。
- 预期：任务 done 且 `verify.ok=true`；node 替身恰一次 `--test` 调用、参数含涉及文件、无全量 glob；npm 调用数为 0；`verify.test.cmd` 含 `node --test` 与文件名。
- 独立观测：node 替身 argv、`t_calls()` npm 计数、确认记录 `verify.test`。
- 实际文件/方法：同上文件 · `test_SC_CF_01_重新核验只运行本单涉及用例`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs","method":"test_SC_CF_01_重新核验只运行本单涉及用例"}
```
- 当前红灯原因：node --test 调用 0 次（当前实现 `cmd:"npm test"`）。

### SPEC-03 确认并继续只运行涉及用例

SC-CF-02 同时覆盖此规格，具体输入、操作、预期及代码引用见 SPEC-01，统计只计一次。

### SPEC-04 无涉及用例时跳过测试复验

#### 正常流程

##### SC-CF-03 无涉及用例时跳过测试复验

- 对应规格：SPEC-04。
- 前置数据：开发确认种子（世界无 `scripts/tests/` 文件、无本单含单号提交）；npm/node 替身（均不应被调用）。
- 入口操作：点「重新核验」。
- 预期：任务 done 且核验通过；`verify.test.skipped=true` 且原因含「无涉及测试用例」；npm 与 node --test 均零调用；记录保持 waiting（核验不隐式确认）。
- 独立观测：确认记录 `verify.test`、`t_calls()` 命令账本。
- 实际文件/方法：`scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs` · `test_SC_CF_03_无涉及用例时跳过测试复验`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs","method":"test_SC_CF_03_无涉及用例时跳过测试复验"}
```
- 当前红灯原因：当前实现跑 npm test 成功（`{"cmd":"npm test","ok":true}`），skipped 断言失败。

### SPEC-05 涉及用例失败与既有异常口径保持

#### 异常流程

##### SC-CF-04 涉及用例失败仍拦截确认

- 对应规格：SPEC-05（失败拦截 + 文案模板含实际命令与退出码 + 挂起保持可重试）。
- 前置数据：种子 + 涉及文件 git 含单号提交；node 替身退出码 1、npm 替身成功。
- 入口操作：点「确认并继续」。
- 预期：任务 done 但 `result.ok=false`，记录保持 waiting；原因文案匹配 `测试未通过（node --test…退出码 1）`；node --test 恰一次调用、npm 零调用（拦截结论来自涉及用例）。
- 独立观测：确认记录 reasons、node 替身 argv、npm 调用计数。
- 实际文件/方法：`scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs` · `test_SC_CF_04_涉及用例失败仍拦截确认`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs","method":"test_SC_CF_04_涉及用例失败仍拦截确认"}
```
- 当前红灯原因：当前实现 npm 成功 → 确认 `ok:true` resolved，拦截断言失败。
