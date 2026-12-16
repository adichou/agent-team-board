# BUG-20261216-008 全量测试红灯：REQ-20261215-003 取消「待测试」档后 product-docs 用例仍点 confirming 档，SC-01～04 共 4 例等待超时

- 状态：accepted（已接受）
- 归属：独立 Bug（引入来源见 design.md）
- 引入来源：REQ-20261215-003（取消「待测试」档并同步修订既有用例时，漏改本用例文件的档位引用；经 `atb show` 核验存在）
- 创建：2026-12-16T03:30:43.662Z

## 问题现象

REQ-20261215-003 合回 dev 后的自动全量测试（run 日志 agent-team-board/runtime/dispatch/fulltest-2026-12-16T03-22-05-440Z.log，被测提交 c0ceee5f4）2450 例中 4 例失败，全部集中在同一个文件：scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs（REQ-20261215-005「代码检视报告摘要增加产品文档变更统计」的回归用例）。

- 失败用例与日志行号：SC-01 根目录文档与 SKILL 文档新增进产品文档变更（not ok 1501，日志 7612 行）、SC-02 根目录文档修改与 SKILL 文档删除同进产品文档变更（1502，7630 行）、SC-03 分类边界：既有归属不变且子目录文档不进产品文档（1503，7648 行）、SC-04 无产品文档提交时摘要行显示无变更（1504，7666 行）。
- 四例在同一公共步骤失败：都经私有步骤 f_review 进入生成流程，其第一行 `await i_lane(f, 'confirming')`（75 行）去点看板档位筛选条里的「待测试」档（`#filterBar [data-filter="confirming"]`）。REQ-20261215-003 已把看板档位改为 submitted / accepted / planned / developing / merged / done 六档（scripts/web/actions/board.mjs 的 f_LANES，feat 提交 46ac09064），该档位已不存在，点击等待 30 秒超时（TimeoutError，元素不存在）。
- 时间线对照（已核对两轮全量日志）：REQ-20261215-003 合回前的全量（fulltest-2026-12-16T02-55-08-076Z.log，被测提交 80608102f）这 4 例全部通过；合回后（03-22-05 日志）4 例全部转红。失败确定性复现，不是偶发。
- 原因已定位（不是产品缺陷）：REQ-20261215-003 的 test 提交 2318f9b32 已把同款写法的 5 个用例文件（retire-batch-settings、commit-hash-facade、test-change-details、test-changes、tests-row-timeline）的 confirming 改成 developing，唯独漏改本文件 75 行。用例种子是 in-progress 条目，在新档位口径下落在 developing（开发中）档，所以改成 developing 即可。
- 受影响范围：只有这 4 例受影响；产品代码行为符合 REQ-20261215-003 已确认规格，不判产品缺陷。详细排查过程见 design.md「根因分析」。

## 复现步骤

1. 准备环境与数据：检出含 REQ-20261215-003 的 agent-team-board 代码（如 dev 提交 c0ceee5f4 或之后），在仓库根执行 `npm install` 装好依赖。
2. 从实际入口执行操作：`node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs`（跑全文件或任一用例均可）。
3. 记录出现问题的位置及结果：修复前 4 例全部失败于同一位置——用例文件 75 行（f_review 内 `i_lane(f, 'confirming')`），等待 `#filterBar [data-filter="confirming"]` 30 秒超时（TimeoutError，元素不存在）；失败用例名与全量日志 7612 / 7630 / 7648 / 7666 行一致。也可只读日志复现：打开 agent-team-board/runtime/dispatch/fulltest-2026-12-16T03-22-05-440Z.log 对应行。

修复后口径（已在本单工作区实测）：只把 75 行的档位键 confirming 改为 developing（连同其上相邻注释行），同命令重跑 4 例全部通过（pass 4 / fail 0）。

## 预期行为

### EXPECT-01 用例按新档位口径选档，四例全部转绿

product-docs-req-20261215-005.test.mjs 四例共用的 f_review 步骤把档位键 confirming 改为 developing：用例种子是 in-progress 条目，REQ-20261215-003 新口径下 in-progress 归 developing（开发中）档（scripts/web/actions/board.mjs f_laneOf），与同批修订提交 2318f9b32 的 5 个用例文件口径一致；本单不改产品代码，无业务取舍。

验收条件（可观察）：在含 REQ-20261215-003 的代码上执行 `node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs`，4 例全部通过（pass 4 / fail 0，无超时）；npm run lint 0 错误 0 警告；下一轮 dev 全量测试不再出现这 4 例的 not ok。本单工作区已按此验收实测通过。

### EXPECT-02 除该处外，测试里没有其他会踩空的 confirming 直点

修复只落在漏改的这一处，其余 confirming 出现点保持现状，不因本单扩大改动。全仓核对结论（`grep -rn confirming scripts/`）：其余出现点分两类，均为有意设计、当前不触发失败——① REQ-20261215-003 自己的用例（merged-status-board、merged-status-drawer）与 merge-state-req-20261210-002 用例按「档位存在才点」的条件式写法，用于新旧分栏双态兼容；② retire-batch-settings-req-20261124-004.test.mjs 74 行的条件分支 `status === 'in-progress' ? 'confirming' : 'accepted'`，现有两处调用都传默认 accepted，confirming 分支当前不可达、不影响结果（该行是否顺手统一由人工在核对本单时定夺，本单不改）。

验收条件（可观察）：全仓 grep confirming 的结果与本节列出的两类一致，没有新的无条件 `i_lane(f, 'confirming')`；EXPECT-01 的四例回归保持通过。

### 界面设计

本单只改测试用例里的档位键引用，不改任何界面布局、控件、文案与状态反馈。

#### 界面展示

不涉及界面改动（本单修复前后看板与检视报告的呈现完全一致；如需对照，修复前的失败形态是测试用例在等一个已取消的「待测试」档筛选项，属测试代码问题，不是界面缺陷）。
