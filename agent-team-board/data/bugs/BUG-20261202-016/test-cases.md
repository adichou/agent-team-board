# 测试用例 — BUG-20261202-016

## 用例统计

- **总数：2 例**，均为真实行为用例（经看板 HTTP 接口驱动定时任务的变异阶段完整逻辑，用内存 Git 控制合入窗口、打桩 `node --test` 控制复验输出、假时钟控制触发；不 Mock 自研业务步骤），无占位用例、未覆盖范围见文末。
- **按预期行为分组**：
  - EXPECT-01 非用例文件不判跑绿、不提 Bug：SC-MUTH-01（1 例，主分组）
  - EXPECT-02 不以文件路径冒充用例名提单：SC-MUTH-02（1 例，主分组）
  - EXPECT-03 运行成败不受非用例文件影响、真实用例核验不变：由 SC-MUTH-01（运行 ok）与 SC-MUTH-02（真实用例稳定跑绿、运行 failed、唯一 Bug）联合覆盖，不重复计数
- **测试文件与方法**：scripts/tests/ui/tasks/cron-mutation-helper-bug-20261202-016.test.mjs
  - SC-MUTH-01 → testHelperNotACase
  - SC-MUTH-02 → testMixedWindowOnlyRealCase
- **执行命令**：`node --test scripts/tests/ui/tasks/cron-mutation-helper-bug-20261202-016.test.mjs`
- **lint 命令**：`npx eslint scripts/tests/ui/tasks/cron-mutation-helper-bug-20261202-016.test.mjs`
- **当前结果（2026-12-03 分析轮实测）**：2 例全部通过（`# pass 2`、`# fail 0`，退出码 0）；lint 0 错误 0 警告。护栏文件 cron-mutation-bug-20261201-020.test.mjs 与 cron-mutation-req-20261127-001.test.mjs 共 12 例全部通过。
- **为什么没有红灯**：本单描述的误报已由同机理的 BUG-20261201-020 修复覆盖（该修复已在 dev：`node --test` 只输出文件级通过行的文件记为 non-case，不判跑绿、不提 Bug、不使运行失败）。本单两例因此是回归验证，不登记红灯引用；若日后判别被改坏，两例会重新变红。依据见 design.md「与 BUG-20261201-020 的关系」。
- **本轮不要求保持红灯的依据**：无待实现行为；条目是否随 020 一并关闭由人工决定。

### 用例影响与变更说明（2026-12-03 分析轮）

开发交回原因：SC-MUTH-02 与既有 SC-FP-01 冲突。核实为 SC-MUTH-02 夹具缺少 BUG-20261201-011 要求的窗口实现提交，既有用例无需修改。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-MUTH-01 非用例骨架文件不判跑绿不提单 | cron-mutation-helper-bug-20261202-016.test.mjs · testHelperNotACase | EXPECT-01 / EXPECT-03 | 预期收紧：骨架条目状态明确为 non-case、cases 为空、bugId 为空、变异阶段 done；输入不变 | 修改：原断言只写「不等于 stable-green」，改为写明具体状态；补运行前无 Bug 的基线断言 | `node --test scripts/tests/ui/tasks/cron-mutation-helper-bug-20261202-016.test.mjs` |
| SC-MUTH-02 混合窗口只对真实用例提单 | cron-mutation-helper-bug-20261202-016.test.mjs · testMixedWindowOnlyRealCase | EXPECT-02 / EXPECT-03 | 输入修订：窗口内补一笔 REQ-20261101-003 的 feat: 实现提交，并新增零用例 `*.test.mjs` 壳文件；预期收紧：运行 failed、稳定跑绿记录 cases 为具名用例名、壳文件同样 non-case、Bug 正文含用例名 | 修改：没有实现提交时真实用例会被 BUG-20261201-011 的窗口实现核查跳过，验证不到「真实用例照常提单」；壳文件用于验证判定看输出不看文件名 | 同上 |
| SC-FP-01 只有测试变更且无窗口实现时不登记跑绿 Bug | cron-mutation-req-20261127-001.test.mjs · testNoImplNoGreenBug（BUG-20261201-011） | 无变化 | 无 | 保留：本单不改变「无窗口实现不提单」口径，冲突由本单夹具修订消除 | `node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs` |
| SC-MUT-01～06 | cron-mutation-req-20261127-001.test.mjs | 无变化 | 无 | 保留：候选均为真实用例文件，本单不改变其输入与预期 | 同上 |
| SC-MUT-B01/B02 | cron-mutation-bug-20261201-020.test.mjs | 无变化 | 无 | 保留：同机理的守护用例，本单补 lite-board.mjs 场景与壳文件边界 | `node --test scripts/tests/ui/tasks/cron-mutation-bug-20261201-020.test.mjs` |
| tmp-helper-debug（临时诊断） | tmp-helper-debug-bug-20261202-016.test.mjs · debugMixed | 不属于用例 | 内含占位断言，只用于打印账本 | 删除：开发留下的诊断脚本，已由 SC-MUTH-02 的明确断言取代 | — |

- **夹具口径说明**：`node --test` 打桩按真实 node v22 行为返回——零用例文件（骨架、壳文件）返回整文件通过行（`ok 1 - <文件路径>`），真实用例文件返回具名用例行；`npm test` 打桩返回全量通过 TAP。这是对外部命令边界的真实模拟（机理已在本仓实测），不是对业务结果的预置。
- **Node 测试入口归类**：本文件属 ui 分区（经 `i_openBoard` 打开看板、走 HTTP 接口 `/api/cron-tasks` 创建任务）；未调用 bin/export helper，无页面首跳（纯接口驱动）。时钟经 `litenvi-node/lite-timer.mjs` 的 `t_mock` / `t_advanceMs` 控制，并通过模块加载钩子让 cron-tasks.mjs 使用同一假时钟。

## 具体用例

### EXPECT-01 非用例文件不判跑绿、不提 Bug

#### 正常流程

##### SC-MUTH-01 非用例骨架文件不判跑绿不提单

- 对应预期行为：EXPECT-01（关联 EXPECT-03：运行不得因骨架文件标 failed）
- 前置数据：内存 Git 仓库；昨日上海窗口内 dev 快进合入一笔只改 scripts/tests/lib/order-skeleton-bug-20261202-016.mjs（不匹配 `*.test.mjs`、不注册任何用例的骨架）的提交；运行前 `data/bugs` 下无 Bug；定时任务上海时区 `* * * * *`
- 真实入口操作：POST /api/cron-tasks 创建任务，推进假时钟触发运行，等运行账本到达终态（ok/failed）后读账本与 data/bugs
- 预期与观测位置：
  - `run.status` 等于 `ok`
  - `run.mutation.status` 等于 `done`（阶段正常完成，不是未核验）
  - `run.mutation.results` 中骨架文件条目：`status` 等于 `non-case`、`bugId` 为空、`cases` 为空数组
  - `run.mutation.results` 全部条目的状态都不是 `stable-green` / `unverified` / `unstable`
  - `data/bugs` 下 BUG- 目录数等于 0
- 实际文件/方法：scripts/tests/ui/tasks/cron-mutation-helper-bug-20261202-016.test.mjs · testHelperNotACase

### EXPECT-02 不以文件路径冒充用例名提单

#### 正常流程

##### SC-MUTH-02 混合窗口只对真实用例提单

- 对应预期行为：EXPECT-02（关联 EXPECT-03：真实用例核验与提单口径不变）
- 前置数据：同上环境；窗口内先后合入骨架提交、一笔 `feat: 排序行为实现 REQ-20261101-003`（改 scripts/lib/sort-req-20261101-003.mjs，使专属测试文件满足 BUG-20261201-011 的窗口实现核查）、再合入排序用例 scripts/tests/sort-req-20261101-003.test.mjs 与零用例壳文件 scripts/tests/shell-empty-req-20261101-003.test.mjs；运行前无 Bug
- 真实入口操作：同上触发一轮运行，等终态后读运行账本与 Bug 目录
- 预期与观测位置：
  - 真实用例文件条目 `status` 等于 `stable-green`，`cases` 恰为具名用例名 `SC-ORDER 排序遵循更新时间`（不含文件路径）
  - `run.status` 等于 `failed`（真实用例稳定跑绿按既有口径使运行失败）
  - 骨架文件与壳文件条目均：`status` 等于 `non-case`、`bugId` 为空、`cases` 为空
  - `data/bugs` 下恰有 1 个 BUG- 目录；其 README.md 含真实用例文件路径与具名用例名，不含骨架文件路径、不含壳文件路径
- 实际文件/方法：scripts/tests/ui/tasks/cron-mutation-helper-bug-20261202-016.test.mjs · testMixedWindowOnlyRealCase

### EXPECT-03 运行成败与真实用例核验不变

不设独立用例，由 SC-MUTH-01（`run.status` 为 ok）与 SC-MUTH-02（真实用例 stable-green、运行 failed、唯一 Bug）联合覆盖，统计只计一次。异常流程口径：非用例文件按「非用例」留痕，不属于「未真正执行」——后者仅适用于用例文件（加载失败/超时），由 REQ-20261127-001 既有用例 SC-MUT-04/06 继续覆盖，本单不重复登记护栏用例。

### 未覆盖范围

- 骨架文件的 `node --test` 非断言错误输出（如加载失败）：骨架文件不注册用例，加载失败时仍按 020 的判别顺序归未核验并由 SC-MUT-06 口径覆盖，本单不单独设例。
- 界面结果卡对 non-case 条目的展示：由 BUG-20261201-020 的界面用例与演示覆盖，本单不涉及界面变更。
