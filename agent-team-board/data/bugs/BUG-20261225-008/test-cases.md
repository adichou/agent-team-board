# 测试用例 — BUG-20261225-008 检视报告摘要新增第六分类后两个存量用例仍断言五行

## 用例统计

- **本单登记红灯用例数：0 条**（无红灯声明，理由随 refine done 回执留存，条目不自动转入计划、待人工核对）。理由：本单修复只改存量测试断言、生产行为零改动——摘要六分类已由 REQ-20261221-004（提交 4a31c4a9b）实现且正确，修订后的用例在当前代码上即为绿；红灯登记针对「本单新行为」，本单没有新行为（旧断言的红恰恰是本 Bug 症状本身，不能登记为验收红灯）。
- 修订既有用例：2 文件 2 例（EXPECT-01 → SC-01、EXPECT-02 → SC-02），修订内容均为「行数断言 5 → 6 + 补 SKILLS 行空态断言 + 注释同步六分类口径」，其余断言零改动。
- 护栏（不登记、不写进条目用例）：`project-dirs-review-req-20261221-004.test.mjs` 3 例守护 SKILLS 非空新行为（EXPECT-03 / UC-01）。
- 文件与方法：`scripts/tests/ui/requirements/item-report.test.mjs` — `testItemReportGeneration`（SC-01）；`scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` — `testPerCommitReview`（SC-02）。入口与装配均沿用用例原有形态：真实页面（lite-board 装配、loopback + 共享浏览器）点「代码检视」生成报告，Git 与数据在内存世界。
- 红绿结果（2026-12-25，本单工作区 `atb/BUG-20261225-008` 基线 809917502，Node v22.12.0）：
  - 修订前基线：两文件 4 例中恰 SC-ITEM-REPORT-01 与 SC-PER-COMMIT-01 两例红（红点均在五行断言，actual 6），与诊断及全量失败日志一致；
  - 修订后：两文件 4 例全绿（`# pass 4 / # fail 0`）；
  - lint：`npm run lint`（`eslint . --max-warnings 0`）退出码 0；两修订文件单独 `npx eslint <文件> --max-warnings 0` 同样 0 错 0 警；
  - 护栏：`project-dirs-review-req-20261221-004.test.mjs` 3/3 绿。
- 执行命令（仓库根执行）：
  - 本单关联用例：`node --test scripts/tests/ui/requirements/item-report.test.mjs scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs`
  - 护栏回归：`node --test scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs`
  - 静态检查：`npm run lint`

### 用例影响及变更说明（按入口反查留档）

反查方式：以摘要渲染唯一出口为入口——`scripts/web/app.js` 检视摘要 rows 数组渲染为 `.report-row`，每行「详情」按钮带 `data-summary-tips="<行位置>"` 索引——全仓检索引用 `.report-row` 的 23 个测试文件并逐个核对取行方式：

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息（testItemReportGeneration） | scripts/tests/ui/requirements/item-report.test.mjs | 无生产行为变化；断言口径从五分类同步为六分类（EXPECT-01） | 行数断言 5 → 6；补 SKILLS 行空态断言；文件头注释与断言处行注释同步口径 | **修改**（分析轮直接修订并实测转绿）；其余断言（tips 索引 0/1/2 弹层、标签取行、统计口径文案、详情内容、复制、语言切换）逐条复核不受行序影响、零改动 | `node --test scripts/tests/ui/requirements/item-report.test.mjs` |
| SC-PER-COMMIT-01 保留临时测试及分析与混合提交（testPerCommitReview） | scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs | 同上（EXPECT-02） | `toHaveCount(5)` → `(6)`；补空态断言；方法注释与行注释同步 | **修改**（同上） | `node --test scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` |
| SC-PER-COMMIT-02 无法读取一笔时保留其余记录（testMissingCommitDoesNotHideNeighbors） | 同上文件 | 无 | 无 | **保留不改**：按标签（hasText「需求说明文档变更」）断言空态，不依赖行数与行序；修订后实测通过 | 同上 |
| SKILLS 检查项新行为 3 例 | scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs | 无（本单不改变其口径） | 无 | **保留不改**：REQ-20261221-004 同批用例已按六分类新口径断言，作为 EXPECT-03 护栏随回归核验 | `node --test scripts/tests/ui/requirements/project-dirs-review-req-20261221-004.test.mjs` |

其余 19 个引用 `.report-row` 的测试文件：取行全部按标签（`filter` / `hasText`）或按块（`data-summary-block`）定位，无一处按摘要行数断言；本轮全量测试恰只有上表前两例红，佐证无漏网（文件清单与行序证据见 design.md）。

## 场景登记

- SCEN-01 生成逐笔检视报告后，摘要「关键代码变更」块恰六行，顺序为 配置 → 测试用例 → 公开接口 → 需求说明 → SKILLS 文件 → 产品文档（对应：EXPECT-01 SC-01）
- SCEN-02 无项目目录 SKILLS 文件条目时，「SKILLS 文件变更」行计数段显示空态「无变更」且保留「详情」入口（对应：EXPECT-01 SC-01 / EXPECT-02 SC-02）
- SCEN-03 逐笔检视（per-commit 夹具四笔提交）摘要六行、SKILLS 行空态，既有按标签断言与提交顺序断言不受行序影响（对应：EXPECT-02 SC-02）
- SCEN-04 SKILLS 非空场景（命中条目的逐笔清单、载荷 skills 数组、落盘「## SKILLS 文件变更」小节）不回退（处置：UC-01）

## 未覆盖范围

- **UC-01 SKILLS 非空逐笔清单与落盘小节（EXPECT-03）不在本单登记。** 已有护栏用例守护：`project-dirs-review-req-20261221-004.test.mjs`（REQ-20261221-004 同批用例，3 例）覆盖载荷 skills 数组、摘要 SKILLS 行与「## SKILLS 文件变更」小节；护栏用例不登记、不写进条目用例，随回归命令核验（结论：当前 3/3 绿，本单修订须保持其通过）。此外两修订用例自身的其余既有断言（弹层、复制、统计口径等）继续承载各自原有验收，本单不重复登记。

## 具体用例

### EXPECT-01 item-report 用例按六分类口径通过

`scripts/tests/ui/requirements/item-report.test.mjs` 的 SC-ITEM-REPORT-01（testItemReportGeneration）对摘要「关键代码变更」块的断言更新为六分类：① `.report-row` 行数断言 5 → 6（配置变更、测试用例变更、公开接口变更、需求说明文档变更、SKILLS 文件变更、产品文档变更）；② 补第六行存在性断言——本夹具无项目目录 SKILLS 文件条目，「SKILLS 文件变更」行计数段显示空态「无变更」（文档类口径，与产品文档行同构）；③ 用例内其余断言逐条复核后保持不变且继续通过：按索引点弹层（`data-summary-tips` 0/1/2，位于插入点之前）、按标签取行、统计口径文案、详情弹层、复制与语言切换均不受行序影响。验收：`node --test scripts/tests/ui/requirements/item-report.test.mjs` 2 例全绿；修订文件 lint 0 错 0 警。

#### 正常流程

##### SC-01 摘要恰六行且 SKILLS 行空态（修订 SC-ITEM-REPORT-01）

- 对应预期行为：EXPECT-01（SCEN-01 / SCEN-02）。
- 前置数据：沿用该用例既有夹具（JS 项目 + demo 用例的 test-cases.md + 三笔提交素材），无项目目录 SKILLS 文件条目。
- 真实入口操作：待测试条目详情点「代码检视」生成报告（页面入口，等待生成完成留在基本信息）。
- 修订后断言：① 行数断言 `.report-row` count 为 6，诊断消息列六分类名；② `filter({ hasText: 'SKILLS 文件变更' })` 行 containText「无变更」；③ 其后既有断言（配置/测试/公开接口弹层 tips 索引 0/1/2、统计口径文案、详情内容、复制、语言切换）全部保持。
- 实际文件/方法：`scripts/tests/ui/requirements/item-report.test.mjs` → `test('SC-ITEM-REPORT-01 …', testItemReportGeneration)`（本单为无红灯声明条目，不保留 code-ref 引用块，以方法名定位）。

### EXPECT-02 per-commit 用例按六分类口径通过

`scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` 的 SC-PER-COMMIT-01（testPerCommitReview）行数断言 `toHaveCount(5)` 改为 `toHaveCount(6)`，方法注释与行注释同步六分类口径，并补「SKILLS 文件变更」行空态「无变更」断言（本夹具同样无 SKILLS 条目）；后续按标签（filter hasText「测试用例变更」）打开详情与提交顺序断言不变。同文件 SC-PER-COMMIT-02（testMissingCommitDoesNotHideNeighbors）按标签断言需求说明行空态，不受影响、保持通过。验收：`node --test scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` 2 例全绿。

#### 正常流程

##### SC-02 逐笔摘要六行且 SKILLS 行空态（修订 SC-PER-COMMIT-01）

- 对应预期行为：EXPECT-02（SCEN-02 / SCEN-03）。
- 前置数据：沿用该用例既有夹具（四笔真实提交：分析轮新增、文档轮调整、纯留痕、混合删除）。
- 真实入口操作：开发中泳道打开条目详情，点「代码检视」生成逐笔报告。
- 修订后断言：① `toHaveCount(6)`（「检视应提供六个分类」）；② `changes.filter({ hasText: 'SKILLS 文件变更' })` containText「无变更」；③ 其后既有断言（按标签打开测试用例详情、新增/修改/删除提交顺序）全部保持。
- 实际文件/方法：`scripts/tests/ui/requirements/per-commit-req-20261201-002.test.mjs` → `test('SC-PER-COMMIT-01 …', testPerCommitReview)`（同上，不保留 code-ref 引用块）。

### EXPECT-03 新旧行为都不回退

① 修订不得弱化两文件内任何其他既有断言（弹层结构、复制内容、统计口径、语言切换等）；② SKILLS 非空场景（命中项目目录 SKILLS 文件条目的逐笔清单、载荷 skills 数组、落盘「## SKILLS 文件变更」小节）由 REQ-20261221-004 同批用例 `project-dirs-review-req-20261221-004.test.mjs`（3 例）守护，本单不重复登记、修订后保持全绿（见用例文档未覆盖范围 UC-01）。

豁免专用用例：不回退属性由既有护栏用例守护（`project-dirs-review-req-20261221-004.test.mjs` 3 例当前 3/3 绿）与两修订用例自身的其余既有断言承载，护栏用例不登记、不写进条目用例，随回归命令核验（见 UC-01）。
