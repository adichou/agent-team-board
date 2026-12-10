# 测试用例 — REQ-20261124-001 界面布局优化

## 用例统计

本轮登记 **18 个新行为的红灯用例**：17 个在新文件 `scripts/tests/ui/site/layout-req-20261124-001.test.mjs`，1 个是改写的既有布局用例（`SC-REQ-VISUAL-03`，在 `scripts/tests/ui/requirements/requirements-list.test.mjs`）。另外修订了 **26 个既有界面用例**，让它们经过新的入口继续验证「搜索和排序的行为不变」；这些用例不登记为红灯，也没有删改它们原有的断言。没有占位用例。

这次改动只挪动了搜索、排序的位置并改了入口形态，所以用例分两类：一类验证**新位置、新入口本身**（下表 18 个）；另一类是**原来就有的搜索、排序行为**，由修订后的既有用例经新入口继续跑（见下方「既有用例修订」）。

| 规格维度 | 条数 | 用例与回调 |
| --- | --- | --- |
| SPEC-01 去掉模块副标题、副标题行收起 | 1 | SC-01 `testSubtitlesRemovedAndHeadCollapsed` |
| SPEC-02 搜索工具条（正常流程） | 4 | SC-02 `testSearchDockPinnedBottomLeft`、SC-03 `testSearchToggleExpandsInput`、SC-04 `testSlashShortcutExpandsSearch`、SC-05 `testSearchDockSharedByModules` |
| SPEC-02 搜索工具条（收起、失败与竞态） | 4 | SC-06 `testSearchDockCollapseRules`、SC-07 `testSearchDockRestoresWithKeyword`、SC-08 `testSearchFailureKeepsDockExpanded`、SC-09 `testLateSearchResponseAfterModuleSwitch` |
| SPEC-03 排序入口（正常流程） | 4 | SC-10 `testSortToggleAtRailBottom`、SC-11 `testSortMenuListsFiveOptions`、SC-12 `testPickSortReordersAndCloses`、SC-13 `testSortToggleVisibility` |
| SPEC-03 排序入口（收起与自动刷新） | 2 | SC-14 `testSortMenuDismissKeepsSort`、SC-15 `testSortMenuSurvivesBoardRefresh` |
| SPEC-04 两个入口不重叠、窄窗口可用 | 2 | SC-16 `testSearchToggleStaysAboveNarrowDrawer`；SC-REQ-VISUAL-03 `test_SC_REQ_VISUAL_03_排序搜索分置不重叠` |
| 界面文案中英文同步 | 1 | SC-17 `testEnglishCopyOfNewEntries` |

**入口与装配。** 用例都在 `ui/` 分区：经 `i_openBoard` 实际运行 `scripts/atb.mjs serve`，用浏览器打开 `http://127.0.0.1:{动态端口}/?project=…`。调用链是：用例 → `scripts/tests/lib/lite-board.mjs`（`i_openBoard` / `i_openReqBoard` 启动看板并打开页面）+ `scripts/tests/lib/req-selectors.mjs`（选择器与页面操作）。环境边界使用 litenvi-node：看板数据放在内存文件里，搜索失败和迟到响应用 `injectFault` 在接口边界注入，不替换任何业务函数。本轮没有新增依赖，复用工作区现有的 litenvi-node。

**共享的页面操作（`req-selectors.mjs`）。** 搜索框默认收起、排序变成图标菜单之后，原先「直接往输入框里打字」「直接操作下拉框」的写法要多一步展开。为了不在 26 个用例里重复这段步骤，新增了四个只负责展开和操作的助手，它们不含断言：

- `i_search(f, 关键词)`：工具条收起时先点搜索图标展开，再输入；
- `i_openSearch(f)`：只展开搜索；
- `i_pickSort(f, 排序键)`：菜单收起时先点排序图标，再点对应的文字选项；
- `i_checkedSort(f)`：读出菜单里当前选中的排序键。

另有 `i_hitsItself(定位器)`，在一个控件的中心点做命中检测，用来确认它没被遮挡、也没被容器裁切。选择器表里删掉了已经退役的排序下拉 `#reqSort`（`sortSelect`），新增 `searchDock`、`searchToggle`、`sortToggle`、`sortMenu`、`sortOptionOf`。

**本轮执行结果。**

- 命令 ①：17 例全部红灯，退出码 1。每例都在第一条新行为断言处失败（`ERR_ASSERTION`）——SC-01 失败在「需求模块仍显示副标题」，其余失败在「搜索图标 / 排序图标还不存在」。整文件约 3 秒。
- 命令 ②：红灯，失败在「筛选栏底部应有排序图标按钮」。
- `npm run lint`：退出 0，0 错误、0 警告。
- 命令 ③（修订后的既有用例，抽跑 11 例）：8 例修订过的为红，红在等待新入口 `#searchToggle` / `#reqSortToggle` 出现（每例约 30 秒后超时）。这是入口尚未实现造成的，不是装配问题；实现之后应当转绿。3 例核对后保留的用例仍为绿。
- 其余修订过的测试文件用空名称模式加载过一遍（12 个文件全部加载成功），确认导入都能解析、没有语法或引用错误。

### 2026-11-28 续跑影响

停放工作区已包含界面实现。本轮保留所有原用例登记及预期，按下表修正测试操作后，运行 `node --test scripts/tests/ui/site/layout-req-20261124-001.test.mjs scripts/tests/ui/requirements/requirements-list.test.mjs`。34 项中 33 项通过，SC-17 是唯一的有效断言红灯。英文排序按钮的读屏名称实际为「Sort: 最新更新」，预期为「Sort: Recently updated」。`npm run lint` 通过。

开发定位：`scripts/web/app.js` 的 `f_syncReqSortEntry` 将中文排序项填入动态读屏名称。静态翻译表已有「最新更新」的英文翻译，实际渲染仍保留了中文排序项。

| 用例 | 文件与方法 | 修订依据 |
| --- | --- | --- |
| SC-02 固定搜索入口 | `layout-req-20261124-001.test.mjs` · `testSearchDockPinnedBottomLeft` | SPEC-02。滚轮派发后先等实际滚动，再检查位置。原断言保留。 |
| SC-11 五项排序菜单 | 同上 · `testSortMenuListsFiveOptions` | SPEC-03。在每个标签内按排序键匹配选项，避免重复嵌套菜单外层选择器。保留命中检查。 |
| SC-16 窄屏搜索入口、SC-17 英文文案 | 同上 · `testSearchToggleStaysAboveNarrowDrawer`、`testEnglishCopyOfNewEntries` | SPEC-04 与英文界面。修正同一菜单标签定位，保留点击与结果断言。 |
| SC-12、SC-15、SC-REQ-LIST-04、SC-REQ-LIST-12 | 布局和需求列表用例共用的 `req-selectors.mjs` · `i_pickSort` | SPEC-03。改用已定位选项的父标签，保留原排序、记忆和选中项断言。 |

### 既有用例修订

搜索和排序只改了位置与入口形态，所以下面这些用例**原来的输入和预期都不变**，只在操作步骤上改为经新入口进入：把「直接填搜索框」换成 `i_search`、把「操作排序下拉」换成 `i_pickSort`。它们现在的红灯来自新入口尚未实现，因此不登记为分析红灯。命令编号见下方「复核命令」。

| 用例编号与名称 | 实际文件 / 方法 | 对应规格变化 | 受影响的输入、预期或副作用 | 修订动作及原因 | 本轮执行 |
| --- | --- | --- | --- | --- | --- |
| SC-REQ-LIST-04 排序与浏览器刷新记忆 | `requirements-list.test.mjs` · `test_SC_REQ_LIST_04_排序与浏览器刷新记忆` | SPEC-03 排序入口改为筛选栏底部的图标菜单 | 五种排序的选择方式；刷新后的「选中项」改从菜单里读 | 选择改经 `i_pickSort`；刷新记忆改用 `i_checkedSort` 断言。原下拉 `#reqSort` 不再存在 | 命令 ③：红（等待排序图标） |
| SC-REQ-LIST-05 搜索标题和编号并清除 | 同上 · `test_SC_REQ_LIST_05_搜索标题和编号并清除` | SPEC-02 搜索框默认收起 | 输入关键词前要先展开 | 输入改经 `i_search`；清除按钮、请求次数、条目状态的断言不变 | 命令 ③：红（等待搜索图标） |
| SC-REQ-LIST-06 文档命中可打开对应说明 | 同上 · `test_SC_REQ_LIST_06_文档命中可打开对应说明` | 同上 | 同上 | 同上 | 文件已加载验证，未单独执行 |
| SC-REQ-LIST-07 搜索空态与失败重试 | 同上 · `test_SC_REQ_LIST_07_搜索空态与失败重试` | 同上 | 同上 | 同上 | 同上 |
| SC-REQ-LIST-08 已完成上限和历史定位 | 同上 · `test_SC_REQ_LIST_08_已完成上限和历史定位` | 同上 | 同上 | 同上 | 同上 |
| SC-REQ-LIST-10 搜索防抖与 Enter 立即执行 | 同上 · `test_SC_REQ_LIST_10_搜索防抖与Enter立即执行` | 同上 | 同上；受控页面时钟下的防抖断言不变 | 同上 | 同上 |
| SC-REQ-LIST-12 同秒排序稳定与切换恢复 | 同上 · `test_SC_REQ_LIST_12_同秒排序稳定与切换恢复` | SPEC-03 | 三次切换排序的方式 | 选择改经 `i_pickSort`；行序断言不变 | 同上 |
| SC-REQ-LIST-13 搜索重查失败保留既有结果 | 同上 · `test_SC_REQ_LIST_13_搜索重查失败保留既有结果` | SPEC-02 | 首次输入要先展开 | 输入改经 `i_search`；回车、在途与失败的断言不变 | 同上 |
| SC-REQ-BATCH-02 搜索范围内批量接受 | `requirements-batch.test.mjs` · `test_SC_REQ_BATCH_02_搜索范围内批量接受` | SPEC-02 | 同上 | 输入改经 `i_search` | 同上 |
| SC-REQ-TASK-02 AI 分析创建与提示词复制不受搜索勾选收窄 | `requirements-tasks.test.mjs` · `test_SC_REQ_TASK_02_AI_分析创建与提示词复制不受搜索勾选收窄` | SPEC-02 | 同上 | 同上 | 同上 |
| SC-REQ-ROBUST-04 搜索旧响应不覆盖新关键词 | `requirements-resilience.test.mjs` · `test_SC_REQ_ROBUST_04_搜索旧响应不覆盖新关键词` | SPEC-02 | 两次输入都要能到达输入框 | 输入改经 `i_search` | 同上 |
| SC-REQ-DETAIL-07 刷新恢复筛选搜索详情与文档 | `requirements-detail.test.mjs` · `test_SC_REQ_DETAIL_07_刷新恢复筛选搜索详情与文档` | SPEC-02 | 刷新前输入要先展开；刷新后只读输入框的值，不受影响 | 输入改经 `i_search` | 命令 ③：红（等待搜索图标） |
| SC-SEARCH-01 / 02 / 03 / 04 / 07 | `search-api.test.mjs` · `test_SC_SEARCH_01_单号片段跨类型命中大小写不敏感`、`test_SC_SEARCH_02_标题关键词跨类型精确命中`、`test_SC_SEARCH_03_文档双命中结构与行号正文`、`test_SC_SEARCH_04_H1_不算内容命中`、`test_SC_SEARCH_07_每类五十条截断与页面提示` | SPEC-02 | 同上 | 输入改经 `i_search`；命中集合、行号正文、截断提示的断言不变 | SC-SEARCH-01 已执行：红（等待搜索图标）；其余文件已加载验证 |
| SC-REQ-SEARCH-01 / 02 | `requirements-races.test.mjs` · `test_SC_REQ_SEARCH_01_新搜索胜过迟到旧响应`、`test_SC_REQ_SEARCH_02_清空搜索使在途响应失效` | SPEC-02 | 同上 | 输入改经 `i_search`；闸门与迟到响应的断言不变 | SC-REQ-SEARCH-01 已执行：红（等待搜索图标）；SC-REQ-SEARCH-02 文件已加载验证 |
| SC-PROJECT-20 切项目清理选择并重发搜索 | `project.test.mjs` · `test_SC_PROJECT_20_切项目清理选择并重发搜索` | SPEC-02 | 同上 | 输入改经 `i_search` | 文件已加载验证，未单独执行 |
| SC-TASK-04 / 13 / 19 与「仅分析批次的队列和记录随搜索及清空刷新」 | `tasks.test.mjs` · `test_SC_TASK_04_开发任务生命周期与提示词`、`test_SC_TASK_13_启动预览排除已认领与离开面板零确认读`、`test_SC_TASK_19_队列记录搜索保留总数与顺序`、`test_仅分析批次的队列和记录随搜索及清空刷新` | SPEC-02（任务模块共用同一个搜索入口） | 同上 | 输入改经 `i_search`；任务面板过滤、请求数的断言不变 | SC-TASK-19 已执行：红（等待搜索图标）；其余文件已加载验证 |
| 历史留痕不进入页面文档页签和搜索 | `tasks/confirm-runtime-traces.test.mjs` · `test_历史留痕不进入页面文档页签和搜索` | SPEC-02 | 同上 | 同上 | 文件已加载验证，未单独执行 |
| SC-SETTING-12 工作台壳层与模块页签布局（第 3 条预期） | `settings.test.mjs` · `test_SC_SETTING_12_工作台壳层与模块页签布局` | SPEC-01、SPEC-02 | 第 3 条预期原为「副标题行承载搜索与排序且可见」，新规格下不再成立 | 第 3 条预期改为：顶栏和副标题行都不再承载搜索与排序；设置模块没有副标题时副标题行整行收起。第 1、2、4、5 条预期不变 | 命令 ③：红（断言「副标题行不再承载搜索与排序」） |

**改写并登记的一例。** `SC-REQ-VISUAL-03` 原场景是「排序下拉与搜索框同排等高、窄视口不堆叠」。排序不再是副标题行里的下拉，搜索也不再与它同排，这条行为已经取消（REQ-20260910-025、BUG-20260910-018、BUG-20260911-001 所守护的布局随本单退出）。用例编号保留，场景改写为新布局下的同类保证：排序入口在筛选栏底部、搜索入口在窗口左下角，两者不重叠，1440px 与 502px 视口下都完整可见、可点。它登记为红灯用例，见 SPEC-04 分组。

**核对后保留、不需要修改的既有用例。**

- `SC-SITE-06 需求纵向筛选栏`（`site-layout.test.mjs` · `test_SC_SITE_06_需求纵向筛选栏`）：筛选栏仍是 `#reqView` 的首个子元素、64px 宽、纵向排列、六档竖排文字、仅需求模块显示。新增的排序图标不带档位按钮的类名和 `data-filter`，六档的断言不受影响。已执行，绿。
- `SC-REQ-DETAIL-11 全局快捷键与输入保护`（`test_SC_REQ_DETAIL_11_全局快捷键与输入保护`）：按「/」后输入框获得焦点这一预期不变，新实现下同样成立，继续作为快捷键的回归保护。已执行，绿。
- `SC-SITE-I18N-03 属性翻译与语言记忆`（`test_SC_SITE_I18N_03_属性翻译与语言记忆`）：只读输入框的占位提示属性，不要求输入框可见。已执行，绿。
- `SC-PROJECT-22 启动优先级与失效快照恢复矩阵`（`test_SC_PROJECT_22_启动优先级与失效快照恢复矩阵`）：只读恢复后输入框的值。文件已加载验证。
- `SC-SITE-01` / `02` / `04` / `05`、`SC-REQ-DETAIL-08`：只断言顶栏、列表与详情两栏、窄屏覆盖层和弹窗尺寸，不涉及副标题行、搜索框和排序的位置。核对断言后未执行。

### 复核命令

登记的红灯用例：

```sh
# ①
node --test scripts/tests/ui/site/layout-req-20261124-001.test.mjs
# ②
node --test --test-name-pattern="SC-REQ-VISUAL-03" scripts/tests/ui/requirements/requirements-list.test.mjs
```

修订后的既有用例（开发实现后应当全部转绿；③ 是本轮抽跑的那一批）：

```sh
# ③
node --test --test-name-pattern="SC-REQ-LIST-04|SC-REQ-LIST-05|SC-REQ-VISUAL-03|SC-REQ-SEARCH-01|SC-SEARCH-01|SC-TASK-19|SC-SETTING-12|SC-SITE-06|SC-REQ-DETAIL-07|SC-REQ-DETAIL-11|SC-SITE-I18N-03" scripts/tests/ui/requirements/requirements-list.test.mjs scripts/tests/ui/requirements/requirements-races.test.mjs scripts/tests/ui/requirements/search-api.test.mjs scripts/tests/ui/tasks/tasks.test.mjs scripts/tests/ui/setting/settings.test.mjs scripts/tests/ui/site/site-layout.test.mjs scripts/tests/ui/requirements/requirements-detail.test.mjs scripts/tests/ui/site/site-i18n.test.mjs

node --test --test-name-pattern="SC-REQ-LIST-(0[45678]|1[023])" scripts/tests/ui/requirements/requirements-list.test.mjs
node --test --test-name-pattern="SC-REQ-BATCH-02" scripts/tests/ui/requirements/requirements-batch.test.mjs
node --test --test-name-pattern="SC-REQ-TASK-02" scripts/tests/ui/requirements/requirements-tasks.test.mjs
node --test --test-name-pattern="SC-REQ-ROBUST-04" scripts/tests/ui/requirements/requirements-resilience.test.mjs
node --test --test-name-pattern="SC-REQ-DETAIL-(07|11)" scripts/tests/ui/requirements/requirements-detail.test.mjs
node --test --test-name-pattern="SC-SEARCH-0[12347]" scripts/tests/ui/requirements/search-api.test.mjs
node --test --test-name-pattern="SC-REQ-SEARCH-0[12]" scripts/tests/ui/requirements/requirements-races.test.mjs
node --test --test-name-pattern="SC-PROJECT-(20|22)" scripts/tests/ui/project/project.test.mjs
node --test --test-name-pattern="SC-TASK-(04|13|19)|仅分析批次的队列和记录随搜索及清空刷新" scripts/tests/ui/tasks/tasks.test.mjs
node --test --test-name-pattern="历史留痕不进入页面文档页签和搜索" scripts/tests/ui/tasks/confirm-runtime-traces.test.mjs
node --test --test-name-pattern="SC-SETTING-12" scripts/tests/ui/setting/settings.test.mjs
node --test --test-name-pattern="SC-SITE-0[12456]" scripts/tests/ui/site/site-layout.test.mjs
node --test --test-name-pattern="SC-SITE-I18N-03" scripts/tests/ui/site/site-i18n.test.mjs
npm run lint
```

### 未覆盖范围

- 浏览器存储不可用（隐私模式）时排序仍然生效：这是调整前就有的行为，本轮没有为它新增用例。
- 深色主题下的外观、原生外壳（app 版）里的显示：只能人工查看，演示 `ui-demo.html` 里有深色主题可以对照。
- 搜索框展开、收起过程中的过渡动画：用例只验证展开和收起之后的结果，不验证动画过程。

## 具体用例

### SPEC-01 去掉模块副标题、副标题行收起

#### SC-01 三个模块不再显示副标题，副标题行不占高度

依次进入需求、发布、任务模块：页面不再出现「从想法到验收，跟进每一项工作」，副标题行不显示，内容区顶边紧贴顶栏底边。设置模块的空副标题行同样收起；命令模块的副标题行保留。切到英文界面再走一遍三个模块，英文的副标题翻译句也不出现。全程只读。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSubtitlesRemovedAndHeadCollapsed"}
```

### SPEC-02 搜索工具条移到窗口左下角

#### 正常流程

##### SC-02 搜索入口固定在窗口左下角且默认收起

三十条待接受条目。窗口左下角有一个搜索图标按钮，读屏名称是「搜索当前模块」，默认收起、输入框不显示；图标距窗口左缘、下缘都在 80px 以内。工具条是固定悬浮的（不挂在顶栏、副标题行或内容区里）。用鼠标把列表向下滚动后，图标位置不变。切到任务模块位置仍然不变；命令、设置模块不显示搜索入口。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSearchDockPinnedBottomLeft"}
```

##### SC-03 点击搜索图标展开输入框并聚焦

点击搜索图标：搜索框展开、焦点进入输入框、图标标记为已展开。范围标签是「需求」，占位提示与调整前一致；没有关键词时不显示清除按钮，输入关键词后清除按钮出现。再点一次图标，搜索框收起。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSearchToggleExpandsInput"}
```

##### SC-04 快捷键「/」展开搜索，Esc 收起

焦点不在输入区域时按「/」：搜索框展开并获得焦点。输入框为空时按 Esc：搜索框收起，焦点回到搜索图标。设置模块不显示搜索，按「/」也不会出现搜索入口。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSlashShortcutExpandsSearch"}
```

##### SC-05 三个模块共用同一个搜索入口，关键词保留

两个标题不同的条目，在需求模块搜索只命中第一条的关键词。带着关键词切到发布、任务模块：搜索图标的位置不变、保持展开、关键词保留，范围标签变成「发布」「任务」，占位提示随模块变化。切回需求模块，结果照旧只命中一条。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSearchDockSharedByModules"}
```

#### 异常流程（收起、失败与竞态）

##### SC-06 空输入点击外部或 Esc 收起，有内容时不收起

展开后不输入，点击页面其他位置：收起。重新展开并搜索只命中一条的关键词，再点击其他位置：保持展开、关键词保留。回到输入框按 Esc：先清空关键词，列表恢复两行，反馈条隐藏，焦点留在输入框，工具条保持展开。再按一次 Esc：收起，焦点回到搜索图标。全程零写请求，条目状态不变。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSearchDockCollapseRules"}
```

##### SC-07 刷新后有关键词直接展开，没有则保持收起

搜索只命中一条的关键词后整页刷新：工具条直接展开、关键词恢复、结果照旧。点清除按钮再刷新：工具条保持收起，输入框不显示。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSearchDockRestoresWithKeyword"}
```

##### SC-08 搜索失败保留关键词并保持展开，重试后恢复

在搜索接口上注入一次 503 故障，经新入口搜索。反馈条显示失败原因和重试按钮；工具条保持展开，关键词保留。点重试后不再显示失败，条目恢复显示，工具条仍展开。全程只多发了一次搜索请求，没有写请求。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSearchFailureKeepsDockExpanded"}
```

##### SC-09 搜索在途时切换模块，迟到的旧响应不改变入口状态

把搜索响应挂起，经新入口搜索后切到任务模块：工具条仍展开、关键词保留、范围标签是「任务」。放行迟到的旧响应：这三项都不变。全程零写请求。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testLateSearchResponseAfterModuleSwitch"}
```

### SPEC-03 排序工具移到筛选栏底部

#### 正常流程

##### SC-10 排序图标位于筛选栏底部、六档之下

排序图标在筛选栏内；筛选栏仍是 64px 宽、六档齐全。图标排在六个档位下方，与档位按钮同一条中轴线。图标贴着栏底：窗口从 1000px 高变到 700px 高，它到栏底的距离不变。它不是档位按钮（没有档位类名和 `data-filter`）。读屏名称和悬浮提示是「排序：最新更新」。把窗口压到 560px 高、六档需要滚动时：图标仍贴底、完整可点，被滚动的档位仍能点到。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSortToggleAtRailBottom"}
```

##### SC-11 点击排序图标展开五项菜单，当前项选中

菜单默认收起。点击排序图标后菜单展开，图标标记为已展开。五项的文字与顺序是「最新更新 / 最早更新 / 最新创建 / 最早创建 / 单号」，排序键与调整前一致，默认选中「最新更新」。菜单完整落在视口内，每一项的中心点都能点到自己，没有被筛选栏裁切或遮挡。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSortMenuListsFiveOptions"}
```

##### SC-12 选择排序后列表重排、菜单收起并记住选择

三个更新时间交错的条目，默认按最新更新排列。展开菜单点选「最早更新」：列表重排，看板请求带上新的排序键，菜单收起，图标的提示变成「排序：最早更新」。整页刷新后：列表顺序、图标提示和菜单选中项都保持。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testPickSortReordersAndCloses"}
```

##### SC-13 排序入口只在需求模块且看板已初始化时显示

切到任务模块排序入口隐藏，切回需求模块恢复。换到一个尚未初始化看板的项目：显示初始化引导卡，排序入口不显示，搜索入口仍然显示（与调整前一致）。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSortToggleVisibility"}
```

#### 异常流程（收起与自动刷新）

##### SC-14 点击菜单外或 Esc 只收起菜单，不改变排序

先选「最新创建」。展开菜单后点击页面其他位置：菜单收起，列表顺序和排序提示不变。再展开菜单按 Esc：菜单收起，焦点回到排序图标，排序和选中项不变。两次收起都没有重新拉取其他排序的看板数据。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSortMenuDismissKeepsSort"}
```

##### SC-15 排序菜单展开时遇到自动刷新，入口不被重建

展开排序菜单。趁菜单开着，往看板数据里新增一条条目，等自动刷新把新条目渲染出来。菜单仍然展开，选中项不变。此时仍能点选「单号」：列表按单号重排，菜单收起。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSortMenuSurvivesBoardRefresh"}
```

### SPEC-04 两个入口不重叠、窄窗口可用

##### SC-16 窄屏详情覆盖层出现时搜索图标仍可见可点

760×900 的窄视口下打开一条条目的详情，详情以覆盖层呈现。左下角的搜索图标没有被覆盖层挡住：仍然可见，中心点能点到自己。点一下，搜索框展开，详情仍然打开。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testSearchToggleStaysAboveNarrowDrawer"}
```

##### SC-REQ-VISUAL-03 排序与搜索分置、不重叠

在 1440×1000 和 502×900 两个视口下观察：筛选栏底部的排序图标和窗口左下角的搜索图标都完整落在视口内，两者不重叠，中心点都能点到自己。

```code-ref-js
{"path":"scripts/tests/ui/requirements/requirements-list.test.mjs","method":"test_SC_REQ_VISUAL_03_排序搜索分置不重叠"}
```

### 界面文案中英文同步

##### SC-17 英文界面下新入口的文案同步

切到英文界面。搜索图标的读屏名称与悬浮提示是「Search this module」；展开后范围标签是「Requirements」，占位提示是「Search reqs / bugs / docs…」。排序图标的读屏名称与悬浮提示是「Sort: Recently updated」，菜单五项依次是「Recently updated / Oldest updated / Newest created / Oldest created / ID」。点选「ID」后，图标的提示变成「Sort: ID」。

```code-ref-js
{"path":"scripts/tests/ui/site/layout-req-20261124-001.test.mjs","method":"testEnglishCopyOfNewEntries"}
```
