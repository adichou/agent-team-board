# 测试用例 — BUG-20261202-023 定时任务变异测试跑绿（登记归因缺陷）

本轮是「批量完善」批次的文档分析：核验被点名用例的真实情形、定位根因并补条目文档，**不新增可执行测试**（回执按 --no-red-tests 声明，理由见文末）。下文先给用例统计与影响，再按预期行为分组列出开发阶段应落地的推导用例与受影响的既有用例。

## 用例统计

- 推导用例共 4 条（TC-01~TC-04，待开发落地，含建议的文件与方法名）；受影响既有用例 3 条（E-01~E-03，修订在开发阶段执行）。
- 预期行为对应：EXPECT-01 → TC-01；EXPECT-02 → TC-02；EXPECT-03 → TC-03；EXPECT-04 → TC-04。
- 验证入口统一为 REQ-20261127-001 的既有变异测试文件 `scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`（fixture 支持 Git 合入窗口、混合 TAP、加载失败等装配，见 SC-MUT-01~06）。
- 本轮红灯情况：无。推导用例属登记层行为修复（cron-tasks.mjs），按批次口径只补文档、由开发随修随登记红灯；本轮未改任何可执行测试文件。
- 未覆盖范围：变异运行的端到端重放与 SC-CASES-TAB-06 在缺 REQ-20261201-002 实现环境下的实跑（需浏览器环境）本轮未执行，结论依据当次运行账本（cr-mx5mo02y-zgs0）三轮全绿用例清单的直接证据。

### 用例影响说明

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| E-01 SC-MUT-03 稳定跑绿需要三次并复用 Bug | scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs · testStableGreen | EXPECT-01/02 | 现断言只查「提了一个 Bug、下轮复用」，不检查提单用例名与引入来源——恰好放过了 cases[0] 命名与未定位缺陷 | 开发修订：补断言「提单用例名 == 当日断言变更用例」「来源 == 带来断言变更的条目」；修订随本单开发登记红灯后转绿 | `node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs` |
| E-02 SC-MUT-05 红绿混合不算稳定跑绿 | scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs · testMixedMutation | EXPECT-03 | 现断言只查 unstable 记录与不提单；文件级判定下「文件内有失败 → 跑绿核验对象被吞」的漏报不被发现 | 开发修订：夹具改为「同文件 1 例当日断言变更且跑绿 + 1 例断言失败」，补断言「跑绿核验对象单独记录、稳定时提单」 | 同上 |
| E-03 SC-CASES-TAB-06 测试按钮一键生成覆盖率报告落盘留痕与重复生成跳过 | scripts/tests/ui/requirements/req-detail-testcase.test.mjs · testCoverageReportGenerationAndCommit（属 REQ-20261201-002 既有用例） | EXPECT-01 待确认项 | 在缺失 REQ-20261201-002 实现的基线上三轮全绿（当次运行账本实证）——改写后的断言不能区分新旧实现 | 先经人工确认二选一：补强断言使其在缺实现时失败，或核实行为无差异后调整用例定位；不得删减/放宽断言 | `node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs` |

## 具体用例

### EXPECT-01 提单点名当日核验对象用例

#### 正常流程

##### TC-01 稳定跑绿提单的用例名等于当日断言变更用例（建议新增）

- 前置数据：按既有 fixture 装配 Git 合入窗口——昨日窗口内一条 test 提交只改某测试文件中一个用例的断言，实现提交在窗口内（基线不含）；复验 TAP 预置为该文件全部用例通过（含当日未变用例）。
- 真实入口操作：运行定时测试全量后接变异阶段（f_runMutationPhase），判 stable-green 自动提单。
- 明确预期：提单标题与 README「用例名」是**当日断言有变更的用例**；当日未变用例（哪怕也在文件里跑绿）不进入提单；同一文件多条核验对象跑绿时全部列出。
- 独立观测：读提单生成的 Bug README 文本与 mutation.results；对照当日 diff-tree 对该文件的改动范围核对用例名。
- 实际文件/方法（建议）：scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs · 新增具名回调 `testStableGreenNamesChangedCases`（或在 E-01 内扩展）。
- 验证方式：`node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`。

### EXPECT-02 引入来源归属到带来断言变更的条目

#### 正常流程

##### TC-02 文件名不含单号时按用例登记归属条目（建议新增）

- 前置数据：同 TC-01 夹具，且当日断言变更用例已在某条目 test-cases.md 以 code-ref-js 登记（path + method），测试文件名不含该条目编号（复刻本单情形：登记在 REQ-20261107-001、断言变更来自 REQ-20261201-002）。
- 真实入口操作：同 TC-01，触发稳定跑绿提单。
- 明确预期：Bug README 的「引入来源」写带来用例或断言变更的条目编号，不再是「未定位」；确实无法归属时才写「未定位」并附排查过程。
- 独立观测：读 Bug README 的引入来源行；与夹具中登记条目、断言变更条目核对。
- 实际文件/方法（建议）：scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs · 新增具名回调 `testAttributionByRegisteredMethod`。
- 验证方式：`node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`。

### EXPECT-03 判定按用例粒度，混合结果不漏报

#### 异常流程

##### TC-03 同文件混合结果时跑绿核验对象不漏报（建议新增）

- 前置数据：既有 mixed fixture 改为同一文件内「1 例当日断言变更且跑绿 + 1 例断言失败」，其余用例当日未变。
- 真实入口操作：触发变异阶段复验该文件。
- 明确预期：mutation.results 同时含该文件的断言失败记录与跑绿的核验对象记录（不是整文件「没问题」）；文件全绿才判 stable-green 提单、只提核验对象；红绿混合仍记 unstable、非断言错误仍记未核验且不提单。
- 独立观测：读 run.mutation.results 的逐用例 status/cases 与提单结果；断言「没有发生漏报」前先等复验达到可观察完成点（fixture 已有完成信号）。
- 实际文件/方法（建议）：scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs · 新增具名回调 `testMixedFileStillReportsGreenCases`（或并入 E-02 修订）。
- 验证方式：`node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`。

### EXPECT-04 既有行为与提单去重不回归

#### 正常流程

##### TC-04 判定口径与去重回归保护（建议新增）

- 前置数据：同 TC-01 夹具加一轮已存在的未完成变异 Bug（README 含变异标记行、同一测试文件、同一用例名）。
- 真实入口操作：再次触发稳定跑绿。
- 明确预期：不新提单、向既有 Bug 追加「追加跑绿记录」；基线窗口 reflog 归属、worktree 任何出口清理、主分支保留失败文件不进核验的行为不变；SC-MUT-01~06 全部保持通过。
- 独立观测：读追加后的 Bug README 追加节、mutation.results 的 bugId、worktree 目录清单。
- 实际文件/方法（建议）：scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs · 新增具名回调 `testRerunGreenAppendsSameBug`（SC-MUT-03 已覆盖复用主路径，此例补「登记层修复后本单 README 仍可被命中」的口径）。
- 验证方式：`node --test scripts/tests/ui/tasks/cron-mutation-req-20261127-001.test.mjs`。

## 红灯声明

本轮为文档分析，未新增可执行测试、未改任何测试文件，无红灯用例；上述 TC-01~TC-04 与 E-01~E-03 的修订由开发阶段落地并登记红灯。
