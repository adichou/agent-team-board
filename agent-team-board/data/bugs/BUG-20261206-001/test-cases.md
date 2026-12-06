# 测试用例 — BUG-20261206-001 AI 开发、测试、分析等按钮要改成图标。全选和全不选，以及操作按钮（移入计划，接受，驳回等）要改成像排序一样的二级菜单

## 用例统计

- **总用例数**：本单新登记红灯用例 **6 例**（SC-01～SC-06，按预期行为 EXPECT-01～06 各 1 例），全部给开发实现前预期红灯、实现后应转绿。
- **分组**（按预期行为）：
  - EXPECT-01 AI 快捷入口改成图标按钮 → SC-01，1 例（含待接受档隐藏守护）。
  - EXPECT-02 全选 / 全不选与批量操作收敛为「批量操作」二级菜单 → SC-02，1 例（含按档菜单项集合、无勾选禁用、计数行与角标、非可勾选档隐藏）。
  - EXPECT-03 菜单开合与键盘交互对齐排序菜单口径 → SC-03，1 例（含 Esc 焦点回触发按钮、焦点移出收起、点外收起、开合可重复）。
  - EXPECT-04 菜单项执行原动作，批量行为不回退 → SC-04，1 例（菜单全选 / 移入计划 / 驳回待接受，状态以 `runtime/status` 独立落盘观测）。
  - EXPECT-05 筛选栏布局收敛 → SC-05，1 例（三图标纵排同轴、无平铺文字按钮、无横向溢出）。
  - EXPECT-06 中英文界面同步 → SC-06，1 例（入口 aria-label、触发按钮、菜单项与计数行英文）。
- **测试文件与方法**：均在 `scripts/tests/ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs`，六个具名测试回调（见各预期条目内的 code-ref-js 引用）。
- **测试入口与装配（ui/ 分区）**：文件在 `scripts/tests/ui/requirements/`；入口链 `i_openReqBoard`（`scripts/tests/lib/lite-board.mjs`，spawn `scripts/atb.mjs serve` + lite-browser 真实浏览器）→ 导航业务首页 `/?project=…` → 等 `#reqView` 与首轮轮询就绪；种子数据 `i_boardData` + `i_item`；操作与定位经 `scripts/tests/lib/req-selectors.mjs`（新增 `i_openBatchMenu` 展开二级菜单、`i_SEL.batchMenuToggle / batchMenu / batchSelCount / batchCountBadge` 选择器）。未调用其他 helper 链。
- **环境边界说明**：页面为真实浏览器渲染，断言全部来自页面实测（`textContent` / `aria-label` / `getClientRects` / `getBoundingClientRect` / 复选框状态 / 菜单焦点）与独立落盘读取（`i_readState` 读 `runtime/status/<ID>.json`）；不检查源码字符串、不 Mock 业务函数、无故障注入。流转链路的服务端行为不在本单新用例重复验证（由修订后的既有批量用例守护）。
- **实际运行命令**：`node --test scripts/tests/ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs`（在分析工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261206-001` 执行）。
- **预期红灯与实际结果**：6 例全部红灯（`ERR_ASSERTION`，2026-12-06 实跑，`# pass 0 / # fail 6`）：
  - SC-01：`accepted 档：入口应图标化（无可见文字；现状为「▶ AI 分析」文字按钮）`——expected `''`，actual `'▶ AI 分析'`。
  - SC-02：`筛选栏应有「批量操作」触发按钮（现状无，平铺按钮组未收敛）`——expected `1`，actual `0`。
  - SC-03：`筛选栏应有「批量操作」触发按钮（现状无，交互无从谈起）`——expected `1`，actual `0`。
  - SC-04：`筛选栏应有「批量操作」触发按钮（现状无，菜单动作无从执行）`——expected `1`，actual `0`。
  - SC-05：`筛选栏应有「批量操作」触发按钮（现状无，布局未收敛）`——expected `truthy`，actual `null`。
  - SC-06：`筛选栏应有「批量操作」触发按钮（现状无）`——expected `1`，actual `0`。
  - 说明：存在性断言用 `locator.count()` 等即时判定先行判红（元素缺失立即 `ERR_ASSERTION`，不靠超时冒充红灯）；断言链在触发按钮之后继续展开菜单交互、菜单项集合、动作落盘、布局与英文断言（实现只做一半时对应断言仍红）。
- **lint**：`npm run lint`（`eslint . --max-warnings 0`）0 错误 0 警告（2026-12-06 实跑，含新用例文件与修订文件）。
- **未覆盖范围**：菜单内 Esc 不关详情抽屉 / 面板的不冒泡细节未单独立例（与排序菜单同一事件机制，SC-03 覆盖 Esc 收起与焦点回归）；批量流转的服务端失败清单、跨项目停止等异常分支不在本单新用例重复登记（入口改菜单后由修订后的 `requirements-batch.test.mjs` SC-REQ-BATCH-06 / 09 / 10 继续守护）；i18n 词条零新增（全部复用既有词条），英文断言只覆盖本单涉及的入口与菜单文案。

## 用例影响（既有用例修订与淘汰清单）

本单把批量操作入口从筛选栏平铺按钮改为二级菜单、AI 入口改图标，直点旧按钮 / 断言旧文案的既有用例按规则随本单直接修订；修订后在本轮真实运行均为红灯（行为未实现，实现后应全绿）。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令与结果 |
| --- | --- | --- | --- | --- | --- |
| SC-REQ-BATCH-01～10（10 例全量） | `scripts/tests/ui/requirements/requirements-batch.test.mjs` 各 `test_SC_REQ_BATCH_*` | EXPECT-02/03/04 | 点「全选 / 全不选 / 接受所选 / 移入计划 / 驳回待接受 / 移出计划」前须先展开批量菜单；`#selGroup` 平铺组与 `#selCount` 计数退场 | 修改：统一加 `i_openBatchMenu` 展开步骤；计数断言改读菜单状态行 `#batchSelCount` 与触发按钮角标 `#batchCountBadge`；「动作组隐藏」类断言改角标隐藏 / 触发按钮显隐；SC-08 在途禁用改在展开的菜单内观察（流转期间菜单保持展开） | `node --test scripts/tests/ui/requirements/requirements-batch.test.mjs` → `# pass 0 / # fail 10`（红灯原因均为触发按钮缺失） |
| SC-REQ-VISUAL-02 全选图标与工具栏单行布局 | 同文件 `test_SC_REQ_VISUAL_02_全选图标与工具栏单行布局` | EXPECT-02/03 | 全选 / 全不选从平铺图标按钮改为菜单内菜单项；原断言对象 `#captionActions` / `#reqCaption` 已被 REQ-20261204-006 迁移移除（本单分析前即为遗留红灯） | 修改：图标口径断言移到展开后的菜单内（SVG / aria-label / title 保留），工具栏单行断言改为「点选执行后菜单收起 + 角标计数」，删除已失效的 `#captionActions` / `#reqCaption` 断言 | `node --test --test-name-pattern="SC-REQ-VISUAL" …requirements-list.test.mjs` → 2 例红（本例与 SC-06） |
| SC-REQ-VISUAL-06 图标盒尺寸边界与布局口径 | 同文件 `test_SC_REQ_VISUAL_06_图标盒尺寸边界与布局口径` | EXPECT-05 | 选择组 26×24 盒断言随平铺组退场；`.sel-group` 布局口径被二级菜单形态取代 | 修改：改为「批量操作」触发按钮约 44×40 图标盒 + 行内图标口径保持 + 全选 / 全不选归属批量菜单 + `#selGroup` 不存在 | 同上命令 → 2 例红 |
| SC-SITE-I18N-02 动态渲染跟译与插值回填 | `scripts/tests/ui/site/site-i18n.test.mjs` `test_SC_SITE_I18N_02_动态渲染跟译与插值回填` | EXPECT-06 | 计数插值「N selected」从平铺工具条改在批量菜单状态行观察 | 修改：勾选后展开菜单读 `#batchSelCount`；全选后重开菜单再读 | `node --test --test-name-pattern="SC-SITE-I18N-02" …site-i18n.test.mjs` → 1 例红 |
| SC-PROJECT-20 切项目清理选择并重发搜索 | `scripts/tests/ui/project/project.test.mjs`（SC-PROJECT-20 用例） | EXPECT-02 | 点「全选」前须展开批量菜单 | 修改：加 `i_openBatchMenu` 一行，其余不动 | `node --test --test-name-pattern="SC-PROJECT-20" …project.test.mjs` → 1 例红 |
| SC-DISPATCH-22 空队列不调模型与后置计划实时领取 | `scripts/tests/ui/tasks/dispatch-scheduling.test.mjs`（SC-DISPATCH-22 用例） | EXPECT-04 | 点「移入计划」前须展开批量菜单 | 修改：加 `i_openBatchMenu` 一行，其余不动 | `node --test --test-name-pattern="SC-DISPATCH-22" …dispatch-scheduling.test.mjs` → 1 例红 |
| 8.1 待测试档 AI 测试入口跳任务页签 / 8.8 英文界面 | `scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs` 两具名用例 | EXPECT-01/06 | 入口图标化后无「▶ AI 测试 / ▶ AI testing」可见文案 | 修改：文案断言改读 `aria-label`（中文「AI 测试」/ 英文「AI testing」）+ 无可见文字断言；英文 title 翻译断言保持 | `node --test --test-name-pattern="8.1\|8.8" …test-loop-panel-req-20260908-024.test.mjs` → 2 例红 |
| rail-actions SC-01～05（5 例整文件） | `scripts/tests/ui/requirements/rail-actions-req-20261204-006.test.mjs`（已删除） | EXPECT-02/05 取代 | 该文件断言的前提——「批量动作组 / 全选 / 全不选 / AI 入口以按钮形态纵排在筛选栏」——被本单明确取消（收敛为触发按钮 + 二级菜单），断言对象不复存在 | **淘汰**（非因难以通过）：规格证明原布局取消；替代验证 = 本单新登记 SC-02（按档菜单项集合与显隐启停规则保持）、SC-05（三图标纵排同轴不越界，承接其纵排 / 对齐断言）与修订后的 requirements-batch（行为不回退）；SC-02 的 AI 入口按档显隐承接原 SC-02 规则 | 淘汰前基线 `# pass 5 / # fail 0`（2026-12-06 实跑） |

不受影响的核查范围：`requirements-tasks.test.mjs`（只断言快捷入口显隐 / 启停 / 点击，与图标化兼容）、`requirements-transitions.test.mjs` 与 `confirm-close-on-plan-bug-20261128-004.test.mjs`（详情抽屉按钮，不在本单范围）、`layout-req-20261124-001.test.mjs`（排序菜单本身不变）、`site-i18n` 其余用例、`i18n-wiring.test.mjs`（词条零新增）。`scripts/tests/lib/req-selectors.mjs` 为测试装配：新增批量菜单选择器与 `i_openBatchMenu`（短超时快速失败），`selectionBar / selectionCount` 两个旧选择器随平铺组退场删除，全部引用点已随修订清理（全仓 grep 无残留）。

## 具体用例

### EXPECT-01 AI 快捷入口改成图标按钮

预期原文：已接受 / 已计划 / 待测试三个档位下，筛选栏的 AI 快捷入口（`#laneQuickEntry`）不再显示「▶ AI 分析」等文字，只显示一个内联 SVG 图标；`aria-label` 按档为「AI 分析 / AI 开发 / AI 测试」，title 沿用现状长说明；点击行为、无候选禁用、创建中禁用、非入口档隐藏全部与现状一致。

#### 正常流程

##### SC-01 三档入口图标化、读屏名称与悬浮提示按档正确

- **对应预期**：EXPECT-01（图标化 + aria-label/title 按档 + 显隐规则不回退）。
- **前置数据**：内存卷播种待接受 / 已接受 / 已计划 / 待测试各一条。
- **真实入口操作**：lite 装配打开看板需求页 → 待接受档实测入口隐藏 → 依次切「已接受 / 已计划 / 待测试」档，页面实测入口的可见文字、SVG 数量、`aria-label` 与 title。
- **预期**：待接受档入口隐藏；三档入口可见文本为空、恰含一个内联 SVG；`aria-label` 分别为「AI 分析 / AI 开发 / AI 测试」；title 含对应档名（既有说明保留）。修复前实际红灯：已接受档可见文本为「▶ AI 分析」。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs", "method": "testAiQuickEntryIsIconOnlyWithAriaLabelPerLane"}
```

### EXPECT-02 全选 / 全不选与批量操作收敛为「批量操作」二级菜单

预期原文：可勾选档筛选栏新增「批量操作」图标触发按钮（`#batchMenuToggle`，`aria-label`=批量操作、`aria-expanded`/`aria-controls` 随开合），点击展开浮层菜单 `#batchMenu`；原六个按钮保留原 id / 文案 / title 移入菜单，按档显示（待接受：接受所选；已接受：移入计划 + 驳回待接受；已计划：移出计划），启停规则不变（无勾选流转项禁用、全不选无勾选禁用）；菜单顶部状态行「已选 N 项」，触发按钮角标显示当前档勾选数；非可勾选档触发按钮整体隐藏。

#### 正常流程

##### SC-02 触发按钮与菜单项按档一一对应、启停计数角标齐备

- **对应预期**：EXPECT-02（触发按钮 + 菜单项一一对应 + 计数行与角标 + 非可勾选档隐藏）。
- **前置数据**：播种待接受 / 已接受 / 已计划 / 已完成各一条。
- **真实入口操作**：已接受档实测触发按钮在场与 aria 语义 → 展开菜单实测计数行、菜单项集合与禁用态 → 勾选一条实测角标「1」与流转项启用 → 依次切待接受 / 已计划 / 已完成档实测菜单集合与触发按钮显隐。
- **预期**：见预期原文；已完成档触发按钮整体隐藏。修复前实际红灯：`#batchMenuToggle` 不存在（count 0）。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs", "method": "testBatchMenuTriggerAndItemsMapOneToOnePerLane"}
```

### EXPECT-03 菜单开合与键盘交互对齐排序菜单口径

预期原文：点击触发按钮开合菜单；展开后焦点进入菜单（首个可用菜单项）；Esc 只收起菜单且焦点回触发按钮；焦点移出菜单收起；点击菜单与触发按钮以外只收起菜单；收起后可再次展开；每次收起后 `aria-expanded=false`。

#### 正常流程

##### SC-03 展开 / Esc / 焦点移出 / 点外收起 / 开合可重复

- **对应预期**：EXPECT-03（开合与键盘交互对齐排序菜单）。
- **前置数据**：已接受档一条条目。
- **真实入口操作**：展开菜单并读焦点位置 → 按 Esc 读菜单状态与 `document.activeElement` → 重开后按 Tab 使焦点移出 → 再重开后点击列表区（菜单与触发按钮以外）→ 再点触发按钮做开合切换。
- **预期**：展开时 `aria-expanded=true` 且焦点在菜单内；Esc 后菜单隐藏、焦点为 `#batchMenuToggle`；焦点移出与点外均收起；开合可重复。修复前实际红灯：触发按钮不存在。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs", "method": "testBatchMenuOpenCloseAndKeyboardParityWithSortMenu"}
```

### EXPECT-04 菜单项执行原动作，批量行为不回退

预期原文：经菜单点「全选」勾选当前档全部条目并收起菜单；经菜单点「移入计划 / 驳回待接受」走原批量链路，状态以 `runtime/status` 独立落盘；未勾选条目不受影响；流转完成后勾选清除、角标隐藏。

#### 正常流程

##### SC-04 菜单全选与移入计划 / 驳回待接受均独立落盘

- **对应预期**：EXPECT-04（菜单动作落盘 + 未选条目不变 + 勾选清除）。
- **前置数据**：三条已接受条目 A/B/C。
- **真实入口操作**：菜单「全选」→ 读复选框与角标 → 菜单「全不选」清场 → 只勾选 A 经菜单「移入计划」→ 轮询读 A 状态 → 勾选 B 经菜单「驳回待接受」→ 轮询读 B 状态 → 读角标隐藏。
- **预期**：全选后 3 个复选框勾选、角标「3」；A 落盘 `planned`、B 落盘 `submitted`、C 保持 `accepted`（独立观测 `i_readState`，不以界面文案下结论）；流转后勾选清除、角标隐藏。修复前实际红灯：触发按钮不存在。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs", "method": "testMenuActionsPersistThroughOriginalBatchPipeline"}
```

### EXPECT-05 筛选栏布局收敛

预期原文：可勾选档下操作区收敛为最多三个图标按钮（批量操作 → AI 快捷入口 → 排序），图标化、与排序按钮同中轴、不越界、无横向溢出；平铺按钮组 `#selGroup` 与「移入计划 / 接受所选 / ▶ AI」等文字按钮退场。

#### 正常流程

##### SC-05 勾选态下三图标同轴纵排、平铺按钮退场、无横向溢出

- **对应预期**：EXPECT-05（布局收敛 + 平铺退场 + 不溢出）。
- **前置数据**：已接受档两条条目并勾选一条（三图标与角标同时可见）。
- **真实入口操作**：页面实测筛选栏横向溢出量、三个可见图标的可见文本 / SVG / 归属容器 / 水平中心与排序按钮偏差，以及 `#selGroup` 存在性与栏内文字按钮清单。
- **预期**：三图标均可见、在筛选栏内、可见文本为空、与排序按钮中心偏差 ≤3px；溢出 ≤1px；`#selGroup` 不存在；文字按钮清单为空。修复前实际红灯：触发按钮不存在（平铺按钮组仍在场）。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs", "method": "testRailConvergesToThreeIconButtonsWithoutFlatButtons"}
```

### EXPECT-06 中英文界面同步

预期原文：英文界面下 AI 入口 `aria-label` 为「AI analysis」、触发按钮 `aria-label` 为「Batch actions」、菜单项与「已选 N 项」状态行按既有词条显示英文（「Select all / Select none / 1 selected」）。

#### 正常流程

##### SC-06 英文界面入口读屏名称与菜单文案同步翻译

- **对应预期**：EXPECT-06（中英文同步）。
- **前置数据**：已接受档一条条目。
- **真实入口操作**：点「中/EN」切英文并确认 `lang=en` → 读入口与触发按钮 `aria-label` → 展开菜单读菜单项文本 → 勾选条目读计数行。
- **预期**：`AI analysis` / `Batch actions`；菜单含「Select all / Select none」；计数行「1 selected」。修复前实际红灯：触发按钮不存在。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs", "method": "testEnglishLocaleTranslatesEntryAriaAndMenuItems"}
```
