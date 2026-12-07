# 测试用例 — REQ-20261207-002 搜索结果面板改为全局任务的右侧弹窗面板

> TDD 流程：先在这里列出用例并跑红，再实现代码跑绿。规格编号 SC-01 ~ SC-10 与条目 README「规格」节一一对应。

## 用例统计

- **总数**：本轮登记 **32 条红灯用例**（11 条新建 + 21 条既有用例按新规格修订后转红），全部为真实行为黑盒用例（Playwright 驱动真实页面 + `atb serve` 生产前后端，环境边界使用 litenvi-node lite 链），无占位断言。另有两处不产生红灯的配套修订（见影响表末两行）。
- **新增文件与分区**：`scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs`（11 例，ui 分区）。入口链：`package.json` bin `atb`（scripts/atb.mjs）；UI 启动 `uiTest.startup: 'atb serve'`；helper 链：`i_openReqBoard` / `i_openBuild` / `i_openBoard`（lite-board spawn serve + 页面导航）、`i_search` / `i_SEL`（req-selectors）。发布模块数据经 `lite-build-util` 版本种子，任务模块数据经 `runtime/dispatch/runs/*/run.json` 文件种子。
- **各规格主分组用例数**（每例只计一次主分组，括号内关联其他规格；总数 32）：SC-01 → 3（SP-01〔关联 SC-02〕、SP-05〔关联 SC-02/SC-03〕、SC-REQ-LIST-05〔关联 SC-02/SC-03/SC-06〕）；SC-02 → 8（SP-10 关联主登记在 SC-10；SC-REQ-LIST-08、SC-REQ-BATCH-02、SC-REQ-TASK-02、SC-TASK-19〔关联 SC-03〕、仅分析批次〔关联 SC-03/SC-09〕、历史留痕〔关联 SC-09〕、layout-SC-06〔关联 SC-06〕、layout-SC-07〔关联 SC-05〕）；SC-03 → 6（SP-02、SP-06〔关联 SC-04〕、SC-SEARCH-01/02/03/04）；SC-04 → 2（SP-03、SC-REQ-LIST-06）；SC-05 → 1（SP-11）；SC-06 → 1（SP-04）；SC-07 → 4（SP-07、SC-REQ-SEARCH-01、SC-REQ-SEARCH-02、SC-REQ-ROBUST-04）；SC-08 → 4（SP-08、SC-REQ-LIST-07〔关联 SC-09〕、SC-REQ-LIST-13、layout-SC-08）；SC-09 → 1（SP-09）；SC-10 → 2（SP-10 主登记、SC-SEARCH-07）。
- **本轮实际执行结果**（2026-12-07，工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261207-002`，命令与退出状态如实记录）：
  - `eslint <12 个改动测试文件>`（项目 eslint.config.mjs，atb-eslint-plugin 工厂）→ 通过，0 错误 0 警告。
  - `node --test scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs scripts/tests/ui/requirements/search-api.test.mjs scripts/tests/ui/requirements/requirements-races.test.mjs scripts/tests/ui/requirements/requirements-resilience.test.mjs scripts/tests/ui/requirements/requirements-batch.test.mjs scripts/tests/ui/requirements/requirements-tasks.test.mjs` → 49 例：28 绿 21 红，21 条红全部为本单登记的断言红灯（面板未实现，`#searchPanel` 定位失败或面板内容断言失败，failureType=testCodeFailure）。
  - `node --test scripts/tests/ui/requirements/requirements-list.test.mjs scripts/tests/ui/site/layout-req-20261124-001.test.mjs scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs` → 38 例：28 绿 10 红；9 条红为本单登记，另有 SC-REQ-LIST-04（排序刷新记忆）出现一次非确定性失败，与本单无关（排序路径未改动，复跑即绿，两次复验均绿），不登记、不在本单修订。
  - `node --test scripts/tests/ui/tasks/tasks.test.mjs` → 22 例：20 绿 2 红；2 红（SC-TASK-19、仅分析批次）全部为本单修订用例。
  - 红灯语义与形态：每条登记用例的首个失败断言均为面板缺失/内容不符的 `assert.*` 判定（面板文本经 `i_panelText` 空串兜底读取、命中行经 `i_waitPanelRow` 静默等待后计数），诊断码为 `code: 'ERR_ASSERTION'`、failureType=testCodeFailure，符合 refine done 的有效断言红灯口径； playwright 的 expect/poll 等待类断言只在其后作为绿灯路径使用。无加载错误、超时、取消或装配失败冒充红灯。
- **本轮实际执行结果（修订后，2026-12-07 第二轮，同一工作区）**：本轮为用例修订轮，无新增登记红灯——首轮 21 条登记引用块原文未动，按「再领取沿用上一轮」口径不再要求红灯、不对其执行红灯校验。修订 5 处登记用例（SP-02 种子、SP-03 选择器＋连点流程、layout SC-05 两处行数口径、layout SC-07 断言顺序、tasks 仅分析批次两行口径）后全部转绿，命令与退出状态如实记录：
  - `npx eslint scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs scripts/tests/lib/req-selectors.mjs scripts/tests/ui/site/layout-req-20261124-001.test.mjs scripts/tests/ui/tasks/tasks.test.mjs` → 退出码 0，0 错误 0 警告（未改任何 eslint 规则/配置）。
  - `node --test scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs` → 11 例 11 绿 0 红（SP-02、SP-03 修订后转绿）。
  - `node --test scripts/tests/ui/site/layout-req-20261124-001.test.mjs` → 17 例 17 绿 0 红（SC-05、SC-07 修订后转绿）。
  - `node --test scripts/tests/ui/tasks/tasks.test.mjs` → 22 例 22 绿 0 红（仅分析批次修订后转绿）。
  - 批次一回归：`node --test scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs scripts/tests/ui/requirements/search-api.test.mjs scripts/tests/ui/requirements/requirements-races.test.mjs scripts/tests/ui/requirements/requirements-resilience.test.mjs scripts/tests/ui/requirements/requirements-batch.test.mjs scripts/tests/ui/requirements/requirements-tasks.test.mjs` → 49 例 49 绿 0 红，退出码 0。
  - 批次二回归：`node --test scripts/tests/ui/requirements/requirements-list.test.mjs scripts/tests/ui/site/layout-req-20261124-001.test.mjs scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs` → 38 例 38 绿 0 红，退出码 0（首轮那例 SC-REQ-LIST-04 非确定性失败未再出现）。
  - 两个批次共 9 个文件合计 87 例 0 fail；连同上方 tasks 文件 22 例，本单关联 10 个文件共 109 例全部通过。
  - drawerTitle 选择器收窄的外围回归（改动 helper 影响面核实，超出本单批次）：`node --test` 覆盖 perf-cmd-log-bug-20261203-005、cron-tasks-result-link-i18n-req-20261204-002、test-parallel-runs-i18n-req-20261204-007、requirements-edit、drawer-tabs-row、delete-worktree-req-20261126-005 共 6 文件 34 例 34 绿；requirements-associations、req-ui-demo-embed-tab、requirements-rich、requirements-detail、requirements-transitions、project、site-layout、card-commit-hash-bug-20261129-010 共 8 文件 85 例 85 绿。首趟合并跑出现过一次 SC-REQ-TABSROW-05（通用头部样式作用域隔离，与本单改动无关的样式断言）失败，单独复跑与整组复跑均绿，按偶发记录、不登记。
- **覆盖率**：未运行 `test:coverage`，不宣称覆盖率数字。

### 用例影响（既有用例修订）

搜索呈现从「反馈条 + 列表就地过滤」整体改为「右侧结果面板 + 列表保持全量」（README SC-02，人工作答 q3=A 已确认），以下既有用例的输入不变、预期改为新行为；修订动作=改断言并留痕（注释带 REQ-20261207-002）。选择器约定：命中行从 `#searchFeedback .hit-row.*` 改为 `#searchPanel .hit-row.*`（`i_SEL.searchRetry`、`i_searchDocHit`、`i_SEL.searchPanel/searchPanelBody/searchPanelClose` 已同步到 `scripts/tests/lib/req-selectors.mjs`）。

| 用例编号与名称 | 实际文件/方法 | 对应规格变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-SEARCH-01/02 单号片段与标题关键词命中 | `scripts/tests/ui/requirements/search-api.test.mjs` `test_SC_SEARCH_01_单号片段跨类型命中大小写不敏感` / `test_SC_SEARCH_02_标题关键词跨类型精确命中` | SC-02/SC-03：命中行移入面板 | 命中集合断言不变，观测位置从反馈条改为 `#searchPanel .hit-row.item` | 修改选择器（REQ-20261207-002） | `node --test scripts/tests/ui/requirements/search-api.test.mjs` |
| SC-SEARCH-03/04 文档命中结构与 H1 口径 | 同文件 `test_SC_SEARCH_03_文档双命中结构与行号正文` / `test_SC_SEARCH_04_H1_不算内容命中` | SC-03：文档命中行移入面板 | id/name/line/text 断言不变；文档行观测改为 `#searchPanel .hit-row.doc` | 修改选择器（REQ-20261207-002） | 同上 |
| SC-SEARCH-07 每类 50 条截断 | 同文件 `test_SC_SEARCH_07_每类五十条截断与页面提示` | SC-10：截断提示移入面板 | 直调截断断言不变；页面提示观测改为 `#searchPanel` | 修改选择器（REQ-20261207-002） | 同上 |
| SC-REQ-LIST-05 搜索标题和编号并清除 | `scripts/tests/ui/requirements/requirements-list.test.mjs` `test_SC_REQ_LIST_05_搜索标题和编号并清除` | SC-01/SC-02/SC-03/SC-06：面板回显、列表不收窄、清除关面板 | 原「列表只剩 1 行/恢复 2 行」改为「面板命中 + 列表恒 2 行」；清除断言加面板关闭 | 修改断言（REQ-20261207-002；q3=A 移除就地过滤） | `node --test scripts/tests/ui/requirements/requirements-list.test.mjs` |
| SC-REQ-LIST-06 文档命中可打开对应说明 | 同文件 `test_SC_REQ_LIST_06_文档命中可打开对应说明` | SC-04：点击命中开详情、面板保持 | 命中行选择器改面板；新增面板保持打开断言 | 修改断言（REQ-20261207-002） | 同上 |
| SC-REQ-LIST-07 搜索空态与失败重试 | 同文件 `test_SC_REQ_LIST_07_搜索空态与失败重试` | SC-08/SC-09：空态与失败在面板内呈现 | 空态/错误/重试观测从反馈条改 `#searchPanel`（重试按钮经 `i_SEL.searchRetry` 指面板） | 修改选择器（REQ-20261207-002） | 同上 |
| SC-REQ-LIST-08 已完成上限和历史定位 | 同文件 `test_SC_REQ_LIST_08_已完成上限和历史定位` | SC-02：列表恒为 100 行上限，超限命中只在面板可见 | 原「命中行在列表可见」改为「面板命中 + 列表保持 100 行」 | 修改断言（REQ-20261207-002） | 同上 |
| SC-REQ-LIST-13 搜索重查失败保留既有结果 | 同文件 `test_SC_REQ_LIST_13_搜索重查失败保留既有结果` | SC-08：错误在面板内呈现、列表不受搜索影响 | 错误/重试观测改 `#searchPanel`；「保留 2 行」语义变为列表全量 | 修改选择器（REQ-20261207-002） | 同上 |
| SC-REQ-SEARCH-01 新搜索胜过迟到旧响应 | `scripts/tests/ui/requirements/requirements-races.test.mjs` `test_SC_REQ_SEARCH_01_新搜索胜过迟到旧响应` | SC-07：竞态防护对象从列表收窄改为面板内容 | 「列表只显示乙」改为「面板命中只含乙 + 列表恒 2 行」 | 修改断言（REQ-20261207-002） | `node --test scripts/tests/ui/requirements/requirements-races.test.mjs` |
| SC-REQ-SEARCH-02 清空搜索使在途响应失效 | 同文件 `test_SC_REQ_SEARCH_02_清空搜索使在途响应失效` | SC-06/SC-07：清空即关面板，迟到响应不得重开面板 | 新增「搜索后面板先打开」前置断言；「恢复列表」改为「面板保持关闭 + 列表恒 2 行」 | 修改断言（REQ-20261207-002） | 同上 |
| SC-REQ-ROBUST-04 搜索旧响应不覆盖新关键词 | `scripts/tests/ui/requirements/requirements-resilience.test.mjs` `test_SC_REQ_ROBUST_04_搜索旧响应不覆盖新关键词` | SC-07：同竞态口径移到面板 | 同 SC-REQ-SEARCH-01 | 修改断言（REQ-20261207-002） | `node --test scripts/tests/ui/requirements/requirements-resilience.test.mjs` |
| SC-REQ-BATCH-02 搜索范围内批量接受 | `scripts/tests/ui/requirements/requirements-batch.test.mjs` `test_SC_REQ_BATCH_02_搜索不收窄列表与勾选池`（更名） | SC-02：搜索收窄列表/勾选池的行为取消（q3=A） | 原「全选只选搜索命中 2 条」取消；改为「命中 3 条进面板、列表恒 3 行、全选选当前档 3 条」 | 重写用例并更名（规格证明旧行为已取消：README SC-02） | `node --test scripts/tests/ui/requirements/requirements-batch.test.mjs` |
| SC-REQ-TASK-02 AI 分析创建不受搜索收窄 | `scripts/tests/ui/requirements/requirements-tasks.test.mjs` `test_SC_REQ_TASK_02_AI_分析创建与提示词复制不受搜索勾选收窄` | SC-02：列表不再收窄 | 「列表只剩 1 行」改为「命中进面板 + 列表恒 2 行」；核心断言（候选 2）不变 | 修改断言（REQ-20261207-002） | `node --test scripts/tests/ui/requirements/requirements-tasks.test.mjs` |
| SC-TASK-19 队列记录搜索保留总数与顺序 | `scripts/tests/ui/tasks/tasks.test.mjs` `test_SC_TASK_19_任务命中进面板且队列记录不过滤`（更名） | SC-02/SC-03：任务命中进面板分组，队列/记录不再过滤 | 原「N 条被搜索过滤/共 3 条/记录表 1 行」改为「面板队列 3 记录 1 + 队列共 4 条、记录共 8 条不过滤」 | 重写断言并更名（REQ-20261207-002） | `node --test scripts/tests/ui/tasks/tasks.test.mjs` |
| 仅分析批次的队列和记录随搜索及清空刷新 | 同文件 `test_仅分析批次的任务命中进面板且队列记录不过滤`（更名） | SC-02/SC-03/SC-06：同上，清空关面板 | 同上；新增面板空态与关闭断言 | 重写断言并更名（REQ-20261207-002） | 同上 |
| SC-06 空输入点击外部或 Esc 收起 | `scripts/tests/ui/site/layout-req-20261124-001.test.mjs` `testSearchDockCollapseRules` | SC-02/SC-06：搜索开面板、列表不收窄、Esc 清词关面板 | 「列表恢复」改为「面板开/关 + 列表恒 2 行」；工具条收起规则不变 | 修改断言（REQ-20261207-002） | `node --test scripts/tests/ui/site/layout-req-20261124-001.test.mjs` |
| SC-07 刷新后有关键词直接展开 | 同文件 `testSearchDockRestoresWithKeyword` | SC-05：恢复词让面板重开 | 原「刷新后列表保持命中 1 行」改为「面板重开 + 列表恒 2 行」 | 修改断言（REQ-20261207-002） | 同上 |
| SC-08 搜索失败保留关键词并保持展开 | 同文件 `testSearchFailureKeepsDockExpanded` | SC-08：失败/重试在面板内呈现 | 失败/重试观测改 `#searchPanel`；「条目恢复显示」改为「命中出现在面板」 | 修改断言（REQ-20261207-002） | 同上 |
| 历史留痕不进入页面文档页签和搜索 | `scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs` `test_历史留痕不进入页面文档页签和搜索` | SC-09：空命中在面板呈现空态；列表不收窄 | 「条目行隐藏」改为「面板空态 + 面板零命中行 + 条目行保持可见」；文档命中行经 `i_searchDocHit`（已指面板） | 修改断言（REQ-20261207-002） | `node --test scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs` |
| （不登记红灯）AI 测试面板 i18n 词典清单 | `scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs` 词典完整性键清单 | SC-02：搜索不再过滤待测试队列 | 「没有匹配的待测试条目，清空搜索恢复。」键随过滤取消成为死键，从必需键清单移除（词典条目由开发删除时该用例保持绿） | 修改键清单（REQ-20261207-002）；现状仍绿、不属新行为红灯，不登记引用 | 同上（本轮复跑 12 例 11 绿 1 红，红为上方已登记的历史留痕用例） |
| （不登记红灯）测试选择器 helper | `scripts/tests/lib/req-selectors.mjs` `i_SEL` / `i_searchDocHit` | SC-02 面板选择器约定 | 新增 `searchPanel/searchPanelBody/searchPanelClose`，`searchRetry`、`i_searchDocHit` 改指面板；`searchFeedback` 注明仅用于不存在断言 | 装配层配套（REQ-20261207-002） | eslint 该文件通过 |

### 用例影响（开发轮交回后的用例修订轮，2026-12-07 第二轮）

开发轮实现完成后实测 112/117 绿，5 处登记用例存在编写缺陷（种子、选择器、断言顺序、行数口径），交回分析修订。本轮为用例修订轮：**无新增登记红灯**（首轮 21 条登记引用块原文未动，按领取口径不再要求红灯），5 处修订后全部实测转绿（命令与结果见下方「本轮实际执行结果（修订后）」）。修订只动测试文件与测试 helper，未改 `scripts/web/` 业务实现。

| 用例编号与名称 | 实际文件/方法 | 对应规格 | 缺陷与实测证据 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SP-02 面板按组展示命中数与行结构 | `scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs` `test_SP_02_面板按组展示命中数与行结构` | SC-03 | 种子只有标题含关键词，而 README 标题行是 H1——同单已确认的 H1 口径（SC-SEARCH-04）不算内容命中，API 实测仅 design.md 命中 1 条，页面实得「文档 1」≠ 预期「文档 2」 | 给 `i_item` 种子补 `description: '面板分组方案说明 ZEBRA-CROSSING 出现在正文'`（description 写进 README「描述」正文），README 正文真实命中，预期「文档 2」保持不变 | `node --test scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs` |
| SP-03 点击命中行打开详情且面板保持 | 同文件 `test_SP_03_点击命中行打开详情且面板保持` ＋ `scripts/tests/lib/req-selectors.mjs` `i_SEL.drawerTitle` | SC-04 | 缺陷一：种子含 description 时详情抽屉正文渲染「描述」「验收标准」两个 h2，加上标题共 3 个 h2，`drawerTitle`（`#drawer h2`）配 `toHaveText` 严格断言触发 strict mode violation（实测 resolved to 3 elements）。缺陷二（修订缺陷一后实测暴露）：原「点抽屉 ✕ 关详情再点条目行」中转步走不通——结果面板（fixed 右侧、宽 min(560px, 92vw)、z-index 25）覆盖详情抽屉所在右列，与全局面板同款覆盖模型（BUG-20260910-004「全局任务面板覆盖主工作区含需求抽屉」），面板打开时抽屉 ✕ 在面板下层不可点（playwright 实测 pointer events 被 `#searchPanel` 子树拦截） | 选择器：`i_SEL.drawerTitle` 收窄为 `#drawer .drawer-title-row h2`（标题行容器，条目抽屉头部恒有，对所有用例通用），不改种子、保留描述区块的真实渲染面。流程步：删去「点 ✕ 关详情」中转——SC-04 验收面是「点击后面板保持打开，可连续点看多条命中」，不含关详情中转；改为两类命中行直接连点，并新增可观测区分断言「条目行连点把详情切回基本信息页签（`drawerInfoPane` 可见、`docView` 收起）」，文档页签正文断言保留在第一次点击后，无删改断言换通过。选择器收窄另经外围两组共 14 个用 drawerTitle 的文件回归验证无副作用（见执行结果） | 同上＋全量回归＋外围两组（见执行结果） |
| layout SC-05 三个模块共用同一搜索入口且关键词保留 | `scripts/tests/ui/site/layout-req-20261124-001.test.mjs` `testSearchDockSharedByModules` | SC-02（跨模块关联） | 漏修订：两处 `reqRows toHaveCount(1)`（搜索后、切回需求后）仍是旧的「列表就地收窄」口径，与已确认规格 SC-02「列表保持全量」矛盾（实测列表恒 2 行导致断言失败） | 对齐 layout SC-06 同口径：两处改为「面板可见且回显关键词＋命中甲的行在 `#searchPanel`＋列表恒 2 行」；入口位置、展开态、关键词保留、范围标签等既有断言不变 | `node --test scripts/tests/ui/site/layout-req-20261124-001.test.mjs` |
| layout SC-07 刷新后有关键词直接展开 | 同文件 `testSearchDockRestoresWithKeyword` | SC-05 | dev 原版靠 `reqRows toHaveCount(1)` 的自动等待间接等「刷新后 boot 恢复＋重搜完成」；修订改 `toHaveCount(2)`（立即满足）后，其前面的 `aria-expanded` / `inputValue` 立即断言变成竞态（deterministic 失败，刷新未完成时读到旧值） | 把「面板随恢复词重开」的 `expect(#searchPanel).toBeVisible()`（自动等待恢复完成）挪到 `aria-expanded` / `inputValue` 断言之前，恢复等待语义；其后 `toHaveCount(2)` 保持 | 同上 |
| 仅分析批次的任务命中进面板且队列记录不过滤 | `scripts/tests/ui/tasks/tasks.test.mjs` `test_仅分析批次的任务命中进面板且队列记录不过滤` | SC-02/SC-03 | 队列命中与记录命中同为 items[0] 时面板恰 2 行（同 data-hit-id），`expect.poll(f_taskIds).toEqual([items[0].id])` 只接受 1 行，与本用例前文「队列 1」「记录 1」自相矛盾 | 改为断言「恰两行且都指向 items[0]」：`expect.poll(f_taskIds).toHaveLength(2)` ＋ 每行 data-hit-id 均为 items[0].id，与既有 SP-06 的「poll 行数＋逐行核 id」口径一致 | `node --test scripts/tests/ui/tasks/tasks.test.mjs` |

- **未覆盖范围**（如实说明）：全局面板与搜索面板互斥的反向路径（先开搜索面板再点「全局」关搜索面板）未单列用例（SP-04 只验正向）；任务模块 AI 分析（refine）/Codex 子面板的搜索命中分组只覆盖开发（develop）子面板数据源，其余子面板沿用同一模型未逐个断言；分支浏览页（build 内 tab）局部搜索不在本单范围（README 背景）。

## 具体用例

### SC-01 输入关键词即打开结果面板

#### 正常流程

##### SP-01 需求模块搜索打开右侧面板且回显关键词

- 对应规格：SC-01（回车后面板可见、头部含关键词与「需求」范围）＋ SC-02（列表不收窄、反馈条移除）＋ SC-01 请求口径（恰一次 `/api/search`、q 归一、绑定项目）。
- 前置：两个待接受条目；操作：左下角工具条输入「星际」回车。
- 预期：`#searchPanel` 可见且含「「星际」」「需求」；`#reqList` 保持 2 行；`#searchFeedback` 数量为 0；GET `/api/search` 恰一次且 `q=星际`、`project=当前项目`。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs","method":"test_SP_01_搜索打开右侧面板且列表不再收窄"}
```

##### SP-05 发布模块搜索打开面板并展示版本命中

- 对应规格：SC-01（发布模块不发搜索请求）＋ SC-02/SC-03（版本命中进面板、卡片不收窄）。
- 前置：三个版本进入发布页；操作：搜「v1.0」回车。
- 预期：面板可见且「版本 1」组恰含 BLD-20261008-001；`.rel-card` 保持 3 张；GET `/api/search` 为 0。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs","method":"test_SP_05_发布模块版本命中进面板且卡片不收窄"}
```

##### SC-REQ-LIST-05 搜索标题和编号并清除（面板回显与请求口径）

- 对应规格：SC-01（关键词归一、绑定项目）＋ SC-02（列表恒 2 行）＋ SC-03（命中只含目标条目）＋ SC-06（清除关面板）。
- 前置：两个待接受条目；操作：带空白词/标题词/完整单号三次搜索，最后点「清空搜索」。
- 预期：请求口径不变；面板命中随词变化且只含甲；列表恒 2 行；清除后面板关闭、输入框空。

```code-ref-js
{"path":"scripts/tests/ui/requirements/requirements-list.test.mjs","method":"test_SC_REQ_LIST_05_搜索标题和编号并清除"}
```

### SC-02 结果只在面板展示，就地过滤移除

#### 正常流程

##### SP-10 子组超五十条时列表仍保持全量（主登记在 SC-10）

- 对应规格：SC-02（列表不收窄）＋ SC-10（截断）；主分组与 code-ref-js 引用见下「SC-10」节（同一条用例不重复登记引用）。

##### SC-REQ-LIST-08 搜索可命中列表上限之外的历史条目

- 对应规格：SC-02（列表不随搜索变化）——「搜索能找到 100 条上限之外的条目」的能力面移到面板呈现。
- 前置：101 条已完成条目切已完成档；操作：搜最早一条标题。
- 预期：面板出现该条目命中行；列表保持 100 行。

```code-ref-js
{"path":"scripts/tests/ui/requirements/requirements-list.test.mjs","method":"test_SC_REQ_LIST_08_已完成上限和历史定位"}
```

##### SC-REQ-BATCH-02 搜索不收窄列表与勾选池

- 对应规格：SC-02（勾选池/列表不再被搜索收窄；原「搜索范围内批量接受」行为经 q3=A 确认取消）。
- 前置：3 个待接受 + 1 个已计划（搜索词跨档命中 3 条）；操作：搜索 → 全选 → 接受所选。
- 预期：面板跨档命中 3 条；列表恒 3 行；全选选当前档 3 条；批量接受后 3 条 accepted、丁保持 planned。

```code-ref-js
{"path":"scripts/tests/ui/requirements/requirements-batch.test.mjs","method":"test_SC_REQ_BATCH_02_搜索不收窄列表与勾选池"}
```

##### SC-REQ-TASK-02 AI 分析创建与提示词复制不受搜索勾选收窄

- 对应规格：SC-02（列表不收窄；候选全量口径沿用 REQ-20261031-004 不变）。
- 前置：两个已接受条目切已接受档；操作：搜索带空白词回车 → 勾选甲 → 点快捷入口。
- 预期：命中进面板；列表恒 2 行；toast「候选 2」；`/api/refine/create` 恰一次 200；提示词进剪贴板。

```code-ref-js
{"path":"scripts/tests/ui/requirements/requirements-tasks.test.mjs","method":"test_SC_REQ_TASK_02_AI_分析创建与提示词复制不受搜索勾选收窄"}
```

##### SC-TASK-19 任务命中进面板且队列记录不过滤

- 对应规格：SC-02（队列/记录不过滤）＋ SC-03（队列/记录分组计数）；跨组关联 SC-03。
- 前置：4 条已计划（3 条 needle 标题）+ 8 条运行记录（1 条 needle 对应条目）；操作：develop 面板搜「␣NeEdLe␣」回车。
- 预期：面板「队列 3」「记录 1」共 4 行；队列「最近 2 条 / 共 4 条」、记录「共 8 条」且无「被搜索过滤」；不发 `/api/search`、零写请求。

```code-ref-js
{"path":"scripts/tests/ui/tasks/tasks.test.mjs","method":"test_SC_TASK_19_任务命中进面板且队列记录不过滤"}
```

##### 仅分析批次的任务命中进面板且队列记录不过滤

- 对应规格：SC-02（refine 子面板数据源同一口径）＋ SC-09（空态）＋ SC-06（清空关面板）。
- 前置：2 个已接受候选 + 2 条分析轮记录；操作：搜索单号 → 搜无命中词 → 清空。
- 预期：面板「队列 1」「记录 1」恰两行且都指向目标条目（队列与记录命中同条目，data-hit-id 相同）；队列/记录面板全程显示全部候选；无命中词时面板空态；清空后面板关闭；零请求零写入。

```code-ref-js
{"path":"scripts/tests/ui/tasks/tasks.test.mjs","method":"test_仅分析批次的任务命中进面板且队列记录不过滤"}
```

##### SC-06 空输入点击外部或 Esc 收起而有内容时不收起（工具条规则不随面板化改变）

- 对应规格：SC-02（搜索开面板、列表恒全量）＋ SC-06（Esc 清词关面板、空词只收工具条）；跨组关联 SC-06。
- 前置：两个待接受条目；操作：空词点外收起 → 有词搜索点外不收 → Esc 清词 → 再 Esc 收起。
- 预期：搜索后面板可见、列表恒 2 行；Esc 后面板关、词清、焦点在输入框、工具条保持展开；空词再 Esc 收起并还焦图标；全程零写请求。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSearchDockCollapseRules"}
```

##### SC-07 刷新后有关键词直接展开而无关键词保持收起（恢复词重开面板）

- 对应规格：SC-05（恢复词重开面板）＋ SC-02；跨组关联 SC-05 主登记见下。
- 前置：两个待接受条目搜索后刷新。
- 预期：工具条展开、词恢复、面板重开、列表恒 2 行；清除后刷新保持收起。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSearchDockRestoresWithKeyword"}
```

##### 历史留痕不进入页面文档页签和搜索（空命中与列表不收窄口径）

- 对应规格：SC-09（空态在面板）＋ SC-02（列表不收窄）；跨组关联 SC-09。
- 前置：一个需求带旧留痕文档；操作：搜两个留痕独词与普通词。
- 预期：留痕词在面板空态且零命中行，条目行保持可见；普通词文档命中行在面板可见。

```code-ref-js
{"path":"scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs","method":"test_历史留痕不进入页面文档页签和搜索"}
```

#### 异常流程

（SC-02 无独立异常分支；清词后在途响应作废归入 SC-07。）

### SC-03 命中按模块分组展示并显示命中数

#### 正常流程

##### SP-02 面板按组展示命中数与行结构

- 对应规格：SC-03（条目/文档子组计数与行结构）。
- 前置：一条需求标题、描述（进 README 正文）与 design.md 正文各含一次关键词——README 标题行是 H1 不算内容命中（同 SC-SEARCH-04 口径），关键词必须写进正文；操作：搜该词回车。
- 预期：「条目 1」「文档 2」组头计数正确；条目行 data-hit-id 正确；文档行恰为 README.md 与 design.md 且带 data-hit-doc。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs","method":"test_SP_02_面板按组展示命中数与行结构"}
```

##### SP-06 任务模块命中进面板且队列记录不过滤（分组与点击详情）

- 对应规格：SC-03（队列/记录子组）＋ SC-04（任务行点击开条目详情）；跨组关联 SC-04。
- 前置：同 SC-TASK-19 数据；操作：develop 面板搜「needle」回车并点击记录组任务行。
- 预期：「队列 3」「记录 1」、共 4 行、含 REQ-20261008-107；点击记录行打开 needle record 详情；队列/记录不过滤；零请求零写入。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs","method":"test_SP_06_任务模块命中进面板且队列记录不过滤"}
```

##### SC-SEARCH-01 单号片段跨类型命中大小写不敏感

- 对应规格：SC-03（条目命中集合与行元信息，观测移入面板）。
- 前置：1 需求 + 2 Bug；操作：分别以 req- / REQ- / bug- 回车搜索。
- 预期：面板条目命中集合逐一对应、不混入其他类型；行 title 含单号与标题。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-api.test.mjs","method":"test_SC_SEARCH_01_单号片段跨类型命中大小写不敏感"}
```

##### SC-SEARCH-02 标题关键词跨类型精确命中

- 对应规格：SC-03（标题词命中集合）。
- 前置：同上种子；操作：搜「验证码」回车。
- 预期：面板条目命中恰为需求与归属 Bug。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-api.test.mjs","method":"test_SC_SEARCH_02_标题关键词跨类型精确命中"}
```

##### SC-SEARCH-03 文档双命中结构与行号正文

- 对应规格：SC-03（文档命中行 id/name/line/text 结构）。
- 前置：README 与 design.md 各含关键词；操作：搜该词回车并直调 `/api/search` 独立核对。
- 预期：面板两行文档命中带正确 data 属性；直调 docs 结构逐条含 id/name/line/text。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-api.test.mjs","method":"test_SC_SEARCH_03_文档双命中结构与行号正文"}
```

##### SC-SEARCH-04 H1 不算内容命中

- 对应规格：SC-03（文档桶零命中的既有口径在面板保持）。
- 前置：独立 Bug（README 首行 H1 含单号、正文不含）；操作：搜完整单号回车。
- 预期：面板条目命中该 Bug，文档命中行 0。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-api.test.mjs","method":"test_SC_SEARCH_04_H1_不算内容命中"}
```

#### 异常流程

（SC-03 无独立异常分支；分组为空时呈现归入 SC-09。）

### SC-04 点击命中行打开对应详情

#### 正常流程

##### SP-03 点击命中行打开详情且面板保持

- 对应规格：SC-04（条目行/文档行点击开详情、面板保持打开、可连续点看多条命中）。
- 前置：一条需求 README 含关键词；操作：搜词回车 → 点文档行 → 面板保持打开、直接连点条目行。
- 预期：文档点击后详情打开并定位到文档页签、正文可见；条目行连点把详情切回基本信息页签（文档页签收起）；面板全程保持打开。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs","method":"test_SP_03_点击命中行打开详情且面板保持"}
```

##### SC-REQ-LIST-06 文档命中可打开对应说明

- 对应规格：SC-04（文档命中行点击开详情并定位正文）。
- 前置：一条需求描述含「量子桥接」；操作：搜词回车点文档命中行。
- 预期：详情正文含关键词；面板保持打开。

```code-ref-js
{"path":"scripts/tests/ui/requirements/requirements-list.test.mjs","method":"test_SC_REQ_LIST_06_文档命中可打开对应说明"}
```

#### 异常流程

（点击失效场景（命中行被轮询删除后点击）不在本单范围，沿既有详情竞态防护用例（SC-REQ-SEARCH-03/04）覆盖，不重复登记。）

### SC-05 关键词恢复面板重开

#### 正常流程

##### SP-11 刷新后关键词恢复且面板重开

- 对应规格：SC-05（快照词恢复后面板重新搜索并打开）。
- 前置：两个待接受条目搜「需求 1」出命中；操作：整页刷新。
- 预期：输入框恢复关键词；面板重新打开且展示该词命中。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs","method":"test_SP_11_刷新后关键词恢复且面板重开"}
```

#### 异常流程

（无快照/失效快照回落由 SC-PROJECT-22 既有用例守护（快照词仍恢复到输入框），不属本单新行为，不登记。）

### SC-06 关闭与清空联动（面板可见 ⇔ 有关键词）

#### 正常流程

##### SP-04 关闭清空联动与全局面板互斥

- 对应规格：SC-06（✕/Esc 清词关面板、列表保持全量、与全局面板互斥）。
- 前置：两个待接受条目；操作：开全局面板 → 搜索 → 点面板 ✕ → 再搜 → 输入框 Esc。
- 预期：搜索面板打开时全局面板关闭；✕ 与 Esc 后面板关、输入框空、列表恒 2 行。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs","method":"test_SP_04_关闭清空联动与全局面板互斥"}
```

#### 异常流程

（工具条空词 Esc 收起规则由 layout SC-06 既有断言继续守护（本单已修订其面板部分），不重复登记。）

### SC-07 加载中、旧结果标注与竞态防护

#### 正常流程

（加载态「正在搜索……」由 SP-07/SP-08 的闸门挂起阶段隐式覆盖（面板在响应前已打开），不单独断言 loading 文案。）

#### 异常流程

##### SP-07 迟到旧响应不覆盖新词面板结果

- 对应规格：SC-07（改词后面板只展示新词命中；迟到旧响应作废）。
- 前置：旧词甲/新词乙两条需求，旧词响应闸门挂起；操作：搜旧词 → 响应挂起中改搜新词 → 放行旧响应。
- 预期：面板命中始终只含乙；旧响应到达后仍只含乙。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs","method":"test_SP_07_迟到旧响应不覆盖新词面板结果"}
```

##### SC-REQ-SEARCH-01 新搜索胜过迟到旧响应

- 对应规格：SC-07（同竞态口径）＋ SC-02（列表恒全量）。
- 前置与操作：同 SP-07 场景（既有用例修订）。
- 预期：面板命中只含乙、列表恒 2 行；零保存请求。

```code-ref-js
{"path":"scripts/tests/ui/requirements/requirements-races.test.mjs","method":"test_SC_REQ_SEARCH_01_新搜索胜过迟到旧响应"}
```

##### SC-REQ-SEARCH-02 清空搜索使在途响应失效

- 对应规格：SC-07（清词后在途响应作废，面板不得重开）＋ SC-06。
- 前置与操作：搜索响应挂起中点「清空搜索」再放行旧响应。
- 预期：清空后面板关闭且释放旧响应后仍保持关闭；输入框空、列表恒 2 行。

```code-ref-js
{"path":"scripts/tests/ui/requirements/requirements-races.test.mjs","method":"test_SC_REQ_SEARCH_02_清空搜索使在途响应失效"}
```

##### SC-REQ-ROBUST-04 搜索旧响应不覆盖新关键词

- 对应规格：SC-07（竞态防护回归面，多窗口韧性文件内的同口径守护）。
- 前置与操作：同 SP-07 场景（ fault 按 q 匹配注入）。
- 预期：面板命中只含新词；输入框保持；列表恒 2 行。

```code-ref-js
{"path":"scripts/tests/ui/requirements/requirements-resilience.test.mjs","method":"test_SC_REQ_ROBUST_04_搜索旧响应不覆盖新关键词"}
```

### SC-08 搜索失败与重试

#### 异常流程

##### SP-08 搜索失败面板报错与重试恢复

- 对应规格：SC-08（503 后面板内错误+重试、关键词保留、重试恢复）。
- 前置：一条待接受条目注入一次性 503；操作：搜索 → 点面板重试。
- 预期：面板含「搜索服务暂不可用」与重试按钮；重试后错误消失、命中出现；GET 2 次、POST 0。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs","method":"test_SP_08_搜索失败面板报错与重试恢复"}
```

##### SC-REQ-LIST-07 搜索空态与失败重试（空态与失败同面板呈现）

- 对应规格：SC-08 ＋ SC-09（空态与失败都在面板内，不伪装）。
- 前置与操作：搜不存在词 → 注入 503 搜「需求」→ 点重试。
- 预期：面板空态提示；失败文案可见；重试后错误消失、关键词保留。

```code-ref-js
{"path":"scripts/tests/ui/requirements/requirements-list.test.mjs","method":"test_SC_REQ_LIST_07_搜索空态与失败重试"}
```

##### SC-REQ-LIST-13 搜索重查失败保留既有结果

- 对应规格：SC-08（重查失败错误在面板呈现、列表不受搜索影响）。
- 前置与操作：搜索成功后挂起同查询 503、放行、点重试。
- 预期：面板显示「搜索重查离线」；列表恒 2 行；重试清错、关键词保留；零写入。

```code-ref-js
{"path":"scripts/tests/ui/requirements/requirements-list.test.mjs","method":"test_SC_REQ_LIST_13_搜索重查失败保留既有结果"}
```

##### SC-08 搜索失败保留关键词并保持展开且重试后恢复（工具条规则回归面）

- 对应规格：SC-08（失败时工具条保持展开、重试入口可用）。
- 前置与操作：同 SP-08 场景（工具条视角）。
- 预期：面板内错误与重试；工具条展开、词保留；重试后面板命中出现；GET 2 次 POST 0。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSearchFailureKeepsDockExpanded"}
```

#### 正常流程

（发布/任务模块为前端过滤、无失败路径，不虚构注入；归 SC-08 范围说明见 README。）

### SC-09 无命中空态

#### 异常流程

##### SP-09 无命中面板空态且列表不受影响

- 对应规格：SC-09（空态提示、列表全量）。
- 前置：两个待接受条目；操作：搜不存在的独特关键词。
- 预期：面板打开且含空态提示；列表保持 2 行。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs","method":"test_SP_09_无命中面板空态且列表不受影响"}
```

（历史留痕用例的空命中面已在 SC-02 组登记（跨组关联 SC-09），不重复计数。）

### SC-10 每类命中 50 条截断提示

#### 异常流程

##### SP-10 子组超五十条截断提示（主登记）

- 对应规格：SC-10（超 50 条子组最多 50 行 + 截断提示）＋ SC-02（列表不收窄）。
- 前置：55 个标题含「截断词」的待接受条目；操作：搜「截断词」回车。
- 预期：面板条目组恰 50 行、含「仅显示部分结果」；列表保持全量 55 行。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs","method":"test_SP_10_子组超五十条截断提示"}
```

##### SC-SEARCH-07 每类五十条截断与页面提示（文件桶直调口径 + 面板提示）

- 对应规格：SC-10（truncated 标记与面板提示）。
- 前置：61 个 zzmatch 文件；操作：直调 `/api/search` + 页面同词搜索。
- 预期：直调 files 恰 50 条且 truncated 含 files；面板出现「仅显示部分结果」。

```code-ref-js
{"path":"scripts/tests/ui/requirements/search-api.test.mjs","method":"test_SC_SEARCH_07_每类五十条截断与页面提示"}
```
