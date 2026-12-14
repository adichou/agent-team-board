# 用例文档 — BUG-20261214-003（REQ-20261214-003/004 合回后 6 例既有用例确定性失败）

按预期行为分组。本单为回归修复：不新增用例文件、不实现新行为，全部修订是既有用例的 fixture 种子与断言文案更新，修订后关联用例全绿——因此本单声明无红灯用例（`--no-red-tests`），引用一律用文字定位（文件 + 具名方法），不设 code-ref-js 引用块。

## 用例统计

- 总用例数：修订 6 例（分布在 3 个既有测试文件）；新增 0 例、删除 0 例、占位 0 例。
- EXPECT-01 预置脚本的既有用例创建任务照旧成功（fixture 修订）：5 例（SC-01～SC-05）。
- EXPECT-02 V1 生效模式试运行提示的断言更新（断言修订）：1 例（SC-06）。
- EXPECT-03 缺脚本拦截行为不回退（护栏）：0 例登记——由 REQ-20261214-003 自有用例守护，见该节豁免说明。
- 无红灯声明原因：本单无新行为——6 例失败根因是既有用例 fixture 缺 package.json 种子与 SC-15 文案断言过时；修订后行为断言全部按原预期通过，409 拦截与 V1 跳过等新行为已由源单自有用例覆盖（cron-create-script-setup-req-20261214-003.test.mjs 11 例等）。
- 本轮执行记录（2026-12-14，条目工作区）：`node --test scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs` → 5 pass / 0 fail；`node --test scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` → 9 pass / 0 fail；`node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs` → 16 pass / 0 fail；`npx eslint --max-warnings 0`（三文件）0 错误 0 警告。生产源码零改动。开发上报前同命令复核同结果（2026-12-14）。

### 用例影响与修订说明

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-01 没有任务到点与错过跳过的检查各留一行 | scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs · testTickLogNoTaskAndSkippedLines | EXPECT-01：创建前置补齐脚本种子，创建恢复 201 | 输入新增 package.json 种子；留痕断言（no-task/skipped 行、账本一致性）不变 | 修改：setup 接入 f_seedProjectPackage——REQ-20261214-003 创建检测拦下无种子创建（409） | node --test scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs |
| SC-02 延后判定留一行并带下次尝试时刻 | 同上文件 · testTickLogDeferredLine | EXPECT-01 同上 | 输入新增种子（保留在途分析运行预置）；延后留痕断言不变 | 修改：setup 内补 f_seedProjectPackage，原因同上 | 同上 |
| SC-03 检查自身抛错也留一行且循环继续 | 同上文件 · testTickLogErrorLine | EXPECT-01 同上 | 输入新增种子（保留 runs.json 目录注入）；错误留痕断言不变 | 修改：setup 接入 f_seedProjectPackage，原因同上 | 同上 |
| SC-04 SC-CT-01 定时任务页签创建任务并持久化重启恢复 | scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs · test_SC_CT_01_定时任务页签创建任务并持久化重启恢复 | EXPECT-01：表单保存恢复成功路径 | 输入新增种子；页面断言（列表出现新任务、tasks.json 落盘、重启恢复）不变 | 修改：打开看板后调用 f_seedProjectPackage——表单保存被 409 拒导致页面断言失败 | node --test scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs |
| SC-05 SC-CT-04 页签任务列表标明所属项目 | 同上文件 · test_SC_CT_04_页签任务列表标明所属项目 | EXPECT-01 同上 | 输入新增种子；项目归属与配置断言不变 | 修改：同 SC-04 | 同上 |
| SC-06 SC-15 未引入 litenvi-node 的项目试运行提示不检查 | scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs · testDryRunSkipsProjectsWithoutLitenvi | EXPECT-02：跳过提示改按生效模式 V1 文案 | 输入不变（清单未声明 litenvi-node 的世界）；断言从 /litenvi-node/ 改为新文案；不上报副作用断言保持 | 修改：断言与四要素注释对齐 REQ-20261214-004 后实际输出「本项目 litenvi 生效模式为 V1，不做用例登记检查」 | node --test scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs |

## 具体用例

### EXPECT-01 预置脚本的既有用例创建任务照旧成功

完整预期：REQ-20261214-003 的创建检测（POST /api/cron-tasks 落任务前检测 lint 与 test:coverage，缺脚本 409 且不落任务）保持不变；受影响用例的项目内存卷补齐 package.json 种子（scripts.lint 与 scripts.test:coverage 两键齐全，口径与 REQ-20261209-001 同族用例一致）后，创建恢复成功且原行为断言按原预期通过。验收条件：cron-tick-log 5/5、cron-tasks-ui 9/9 全绿；409 拦截行为不回退（EXPECT-03）。

#### 正常流程

##### SC-01 没有任务到点与错过跳过的检查各留一行

- 场景：服务运行中创建每小时第 17 分钟到点的启用定时任务，验证「没有任务到点」与「错过跳过」各留一行检查留痕（三例共用同一创建前置）。
- 输入：lite-timer 虚拟时钟从固定纪元 mock；项目内存卷预置 package.json（lint 与 test:coverage 齐全，BUG-20261214-003 影响修订新增）；经公开接口 POST /api/cron-tasks 创建任务。
- 预期：创建应答 200/201（修订前 409「创建任务接口应成功：409」）；no-task/skipped 行带任务与触发时刻，账本与留痕同源一致。
- 独立观测：runtime/cron/ticks.log 与 runtime/cron/runs.json（内存卷文件直读）。
- 定位：scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs · testTickLogNoTaskAndSkippedLines。
- 单号：BUG-20261214-003（EXPECT-01；修订既有用例，非新登记红灯）。

##### SC-02 延后判定留一行并带下次尝试时刻

- 场景：同一创建前置，验证到期检查判延后时留一行并带下次尝试时刻。
- 输入：同 SC-01（改为第 7 分钟到点，另保留在途分析运行预置）；项目内存卷预置 package.json（同 SC-01 种子口径）。
- 预期：创建应答 200/201（修订前 409 拦截）；延后行带顺延一小时的下次尝试时刻。
- 独立观测：同 SC-01。
- 定位：scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs · testTickLogDeferredLine。
- 单号：BUG-20261214-003（EXPECT-01；修订既有用例，非新登记红灯）。

##### SC-03 检查自身抛错也留一行且循环继续

- 场景：同一创建前置，验证检查自身抛错时留一行且循环继续。
- 输入：同 SC-01（改为第 7 分钟到点，另把 runs.json 路径预置为目录使写账本必失败）；项目内存卷预置 package.json（同 SC-01 种子口径）。
- 预期：创建应答 200/201（修订前 409 拦截）；错误行带非空错误信息且循环继续。
- 独立观测：同 SC-01。
- 定位：scripts/tests/ui/tasks/cron-tick-log-bug-20261211-005.test.mjs · testTickLogErrorLine。
- 单号：BUG-20261214-003（EXPECT-01；修订既有用例，非新登记红灯）。

##### SC-04 SC-CT-01 表单保存成功后列表即时出现新任务且持久化重启恢复

- 场景：任务页签 → 新建定时任务 → 填名称与 cron → 保存，验证创建、落盘与重启恢复。
- 输入：打开看板后项目内存卷预置 package.json（BUG-20261214-003 影响修订新增）；页面真实表单操作（名称「夜间全量测试」、cron「30 2 * * *」）。
- 预期：保存成功关闭表单、列表即时出现新任务（修订前被 409 拦、断言「保存后列表应即时出现新任务」失败）；tasks.json 落盘且 id/name/cron/enabled 正确；重新加载后任务与启停状态从配置恢复。
- 独立观测：内存卷 tasks.json 直读 + 页面可见控件。
- 定位：scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs · test_SC_CT_01_定时任务页签创建任务并持久化重启恢复。
- 单号：BUG-20261214-003（EXPECT-01；修订既有用例 REQ-20261030-001 SC-CT-01）。

##### SC-05 SC-CT-04 表单保存成功且任务归属当前项目

- 场景：新建任务后切换页签再切回，验证项目路径始终一致、配置归当前项目。
- 输入：打开看板后预置 package.json（同 SC-04 口径）；表单创建「项目归属验证」。
- 预期：保存成功（修订前 409 拦截致断言「新任务保存成功」失败）；列表标明所属项目且切换页签后不变；tasks.json 首任务名正确。
- 独立观测：内存卷 tasks.json 直读 + 页面可见文本。
- 定位：scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs · test_SC_CT_04_页签任务列表标明所属项目。
- 单号：BUG-20261214-003（EXPECT-01；修订既有用例 REQ-20261030-001 SC-CT-04）。

#### 异常流程

缺脚本时的创建拒绝（409 + missingScripts 详情 + 确认后 setup-scripts 补写）是 REQ-20261214-003 的既有异常行为，不由本单用例覆盖——见 EXPECT-03 的护栏说明；本单修订后的用例不覆盖该路径，避免与源单自有用例重复。

### EXPECT-02 V1 生效模式试运行提示的断言更新

完整预期：REQ-20261214-004 起登记检查按生效模式装配（人工指定优先、回落清单推导），清单未声明 litenvi-node 即生效 V1，`atb report --dry-run` 提示「= 本项目 litenvi 生效模式为 V1，不做用例登记检查。」；试运行行为不变（退出码 0、不写报告、不改状态、不释放认领锁）。验收条件：case-registration 文件 16/16 全绿，SC-15 不上报副作用断言逐条保持。

#### 正常流程

##### SC-06 SC-15 未引入 litenvi-node 的项目试运行提示按 V1 生效模式文案

- 场景：清单未声明 litenvi-node 的项目，开发新增未登记用例后 `atb report --dry-run`。
- 输入：f_world 世界 litenvi: false；atb claim 后向条目专属测试文件追加未登记用例；执行 report --dry-run。
- 预期：退出码 0 且输出匹配「litenvi 生效模式为 V1，不做用例登记检查」（修订前断言 /litenvi-node/ 失配，实际输出已是 V1 文案）；试运行不写 test-report.md（看板目录与工作区）、不改条目状态、不释放认领锁。
- 独立观测：命令输出与退出码、条目目录与工作区的报告文件存在性、状态文件前后快照。
- 定位：scripts/tests/bin/tasks/case-registration-req-20261125-004.test.mjs · testDryRunSkipsProjectsWithoutLitenvi。
- 单号：BUG-20261214-003（EXPECT-02；修订既有用例 REQ-20261125-004 SC-15 断言）。

#### 异常流程

V2 生效（清单声明或人工指定 V2）时照常执行登记检查，该路径由 REQ-20261125-004 自有其余用例（SC-01～SC-14、SC-16 等 15 例，本轮全绿）继续守护，本单不重复登记。

### EXPECT-03 缺脚本拦截行为不回退（护栏）

豁免专用用例：护栏行为完全由源单 REQ-20261214-003 自有用例守护（scripts/tests/ui/tasks/cron-create-script-setup-req-20261214-003.test.mjs 11 例：缺脚本 409 与 missingScripts 详情、pkgUnavailable 标记、确认后 setup-scripts 补写并创建、写入失败不落半截等），本单不修改也不重复登记护栏用例（分析上报合同：护栏用例不登记）；本单修订仅补 fixture 种子，生产检测代码零改动，护栏行为无从被本单削弱。

## 未覆盖范围

- UC-01 两例偶发失败的全量稳定性排查（cron-create-script-setup SC-CS-09 全量下按钮超时、scheduled-release-skip-reason 1113 全量下 serve 装配失败）（结论：不做——登记时已明确偶发 2 例不计入本 Bug 范围且两例单文件复跑两遍均绿，属全量并发下的状态/时序敏感问题，需独立定位全量调度与预算占用，超出本单 fixture/断言修订边界；登记建议「修复 6 例确定性回归时一并排查」留待独立单）。
