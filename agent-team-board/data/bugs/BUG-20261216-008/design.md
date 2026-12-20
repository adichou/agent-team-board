# 设计 — BUG-20261216-008 全量测试红灯：REQ-20261215-003 取消「待测试」档后 product-docs 用例仍点 confirming 档，SC-01～04 共 4 例等待超时

> 由 Agent 在 /dev 开发前补充，人可随时批注。本单为纯测试修订：不改任何产品代码（scripts/web、scripts/lib 均不动）。

## 引入来源（源单）

- 引入来源：REQ-20261215-003（「已合入」成为独立状态：状态机、看板分栏、发布自动完成、atb 命令与文档一起调整）。已用 `atb show REQ-20261215-003` 核验存在（当前 merged）。

该单做了两件事，本 Bug 由两者的组合引入：

1. feat 提交 46ac09064 把看板档位从含 confirming（待测试）的旧六档改为 submitted / accepted / planned / developing / merged / done（scripts/web/actions/board.mjs 的 f_LANES 与 f_laneOf：in-progress 一律归 developing），confirming 档按其已确认规格取消——产品行为变化本身有规格、有实现、有其自带的回归用例（merged-status-board、merged-status-drawer 等），无问题。
2. 其 test 提交 2318f9b32 同步修订既有用例时改了 5 个同款写法的文件（retire-batch-settings、commit-hash-facade、test-change-details、test-changes、tests-row-timeline 的 confirming → developing），漏掉了 scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs 的 75 行（f_review 里的 `i_lane(f, 'confirming')`）。该文件由 REQ-20261215-005 引入（提交 a8c1a1e31），此后未再改动，所以漏改发生在 REQ-20261215-003 的同步修订环节。

## 根因分析

失败机理：用例种子是 in-progress 条目，打开看板后 f_review 先点「待测试」档筛选项把条目切进列表再打开详情；confirming 档已不存在，Playwright 等待 `#filterBar [data-filter="confirming"]` 30 秒超时（TimeoutError，元素不存在），四例全在同一公共步骤倒下。这解释了两条证据：错误文本完全一致（同一选择器）；02:55 全量（80608102f，不含 REQ-20261215-003）通过、03:22 全量（c0ceee5f4，含）转红——合回引入、确定性复现。

上下文调用链核对（修复前完成，未扩大改动）：

- 谁调用出错点：f_review（75 行）被本文件 4 个用例（testProductDocsClassifiedAsProductDocs、testProductDocModifyAndDelete、testProductDocBoundaries、testProductDocsEmptyRowShowsNoChange）调用，是唯一的 confirming 使用点（本文件内 grep 仅此一处）。
- 同一能力（i_lane 点档位）的其他使用点：全仓 `grep -rn confirming scripts/` 核对——① merged-status-board-req-20261215-003、merged-status-drawer-req-20261215-003、merge-state-req-20261210-002 三处为条件式点击（先 count() 判断档位存在才点），是 REQ-20261215-003 有意保留的新旧分栏双态兼容写法，保留；② retire-batch-settings-req-20261124-004.test.mjs 74 行 `i_lane(f, status === 'in-progress' ? 'confirming' : 'accepted')`，其两处调用（225、276 行）都传默认 accepted，confirming 分支当前不可达，不影响任何用例结果。
- 对 ② 的处置（不擅自扩改）：它属于「同款写法但未触发」的遗留分支，不是本单 4 例失败的成因；是否顺手统一为 developing 属测试范围取舍，留给人工核对本单时定夺，本单不动它。若后续有人给 f_openWithReports 传 in-progress 会踩到同一坑，届时按本单同口径改即可。

结论：测试用例未随 REQ-20261215-003 的档位变化同步，产品代码无缺陷；修复 = 把 75 行档位键 confirming 改为 developing（种子条目在新口径正落 developing 档），与 2318f9b32 的同批修订口径一致。

## 方案

只改 scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs 一处：75 行 `await i_lane(f, 'confirming');` 改为 `await i_lane(f, 'developing');`，并把 73 行相邻注释的「确认待测试档位」改为与新口径一致的说明（注释与代码同步，避免文档误导）。

分析阶段（refine）已在条目工作区完成该修订并实测：`node --test scripts/tests/ui/requirements/product-docs-req-20261215-005.test.mjs` 4 例 pass 4 / fail 0（3.2 秒），`npm run lint` 0 错误 0 警告。开发阶段按 test-cases.md 的验收口径复跑确认后随收口提交合回 dev。

**开源选型（REQ-20260909-015）**：本单为单行测试修订，不引入任何新依赖，无 licenses.md。

## 风险与边界

- 改动面：1 个测试文件、2 行（1 行代码 + 1 行相邻注释）；不触共享 helper（req-selectors.mjs 的 i_lane 未动），不影响其他用例文件。
- 兼容性：developing 档在 REQ-20261215-003 之后的任何 dev 提交上都存在；同批 5 个文件已按同款写法通过全量，口径一致。修复前的旧代码（无 REQ-20261215-003 的检出）不适用 developing 档，但全量测试只在含该单的 dev 上跑，无回退场景。
- 残留风险：retire-batch-settings 74 行的不可达 confirming 分支保留现状（见根因分析），已在 README EXPECT-02 与本文件留痕，供人工核对。
