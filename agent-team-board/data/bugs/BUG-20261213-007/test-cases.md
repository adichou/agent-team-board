# BUG-20261213-007 用例文档

本单是护栏用例修订单：REQ-20261212-002 按已确认规格（SPEC-01）把任务模块批量抽屉的顶部头部行换成左缘竖向导航，REQ-20261107-002 的既有护栏 SC-REQ-TABSROW-05 还在断言旧头部结构，合回后每轮全量稳定失败。按 v2 约定「规格影响先说明，再直接修订用例」，分析阶段直接完成修订；修订后的用例必须全绿才能证明回归收口。本档先讲清用例总量与影响，再按预期行为逐条列出用例说明。

## 用例统计

- **总数**：修订既有用例 1 条（SC-REQ-TABSROW-05 通用头部样式作用域隔离）；新增 0 条、删除 0 条。同文件其余 6 条（SC-REQ-TABSROW-01～04、06、07）不受影响、断言不变。
- **登记的红灯用例**：0 条。原因：本单要「实现」的对象就是这条过期护栏用例本身——界面形态符合 REQ-20261212-002 已确认规格且已合入 dev（实施提交 253db69d），本单没有要开发的新行为；修订后断言针对的新结构（nav.batch-rail 等）在 dev 上已存在，按实际行为执行即为绿灯，红灯登记只针对「修复尚未完成」的行为。按 v2 约定随 `refine done --no-red-tests` 声明，本档不放 code-ref-js 引用块，用例定位以「文件 · 方法名」给出。
- **护栏（不登记，已实测）**：REQ-20261212-002 自己的用例文件 `scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs`（5 条，含左缘导航结构与头部行退场断言）整文件通过；REQ-20261107-002 同文件其余 6 条用例通过。

### 用例影响（受 REQ-20261212-002 SPEC-01 影响的既有用例，逐条列明）

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-REQ-TABSROW-05 通用头部样式作用域隔离 | `scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` · `test_SC_REQ_TABSROW_05_通用头部样式作用域隔离` | 原预期 2/3 断言对象被合法取消：#batchDrawer .drawer-head 可见、paddingTop 12px、头部行内无 .drawer-tabs——头部行与 12px 专属规则（`.batch-drawer .drawer-head { padding: 12px 18px 0 }`）已随 SPEC-01 退场；原预期 1（#drawer 页签行作用域新样式）不变 | 修订后四条断言：① 预期 1 保留（#drawer 单号行内页签行 padding 0、无底边线、flex-grow 1）；② 接替结构在位（nav.batch-rail 可见 + 五入口 data-bmode 齐备）；③ 退场断言（#batchDrawer .drawer-head count 0，防旧结构回潮）；④ 隔离意图等价保留且更严（#batchDrawer .drawer-tabs count 0，范围从旧头部行扩到整个任务面板） | 修改（等价断言迁移到新结构，2026-12-13；用例编号/文件/方法名不变，保住 REQ-20261107-002 条目文档 code-ref 可解析） | `node --test scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` |

### 本轮执行记录（2026-12-13，本单工作区）

- 修订前：整文件运行 7 例 1 败，SC-REQ-TABSROW-05 报 `Error: element(s) not found`（#batchDrawer .drawer-head 不存在）——与定时全量日志 fulltest-2026-12-13T13-01-39-569Z.log（not ok 1266）一致。
- 修订后：整文件运行 7/7 通过；单跑该用例通过。
- 护栏：`scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs` 整文件 5/5 通过。
- lint：`npx eslint scripts/tests/ui/requirements/drawer-tabs-row.test.mjs --max-warnings 0` 通过；`npm run lint` 全仓 0 错误 0 警告。

### 未覆盖范围

- UC-01 style.css 约 L887-888 REQ-20261107-002 的作用域注释（「任务面板头部（.batch-drawer .drawer-head）不受影响」）随该消费者退场变得陈旧：纯注释、无行为影响；属业务源码，本单不改（结论：不做——不在本单范围，建议随下次触碰该段样式的条目顺带更新，是否另立单由人工决定）。
- UC-02 讨论抽屉 #ocDetail 的 .drawer-tabs 独立行护栏：讨论模块已随 REQ-20261201-005 删除，该消费者不存在（结论：不做——对象已不存在，无需护栏）。

## 具体用例

### EXPECT-01 SC-REQ-TABSROW-05 修订为等价断言后通过

预期行为（原文）：保留原用例编号 / 文件 / 方法名，断言迁移到新结构——#drawer 作用域新样式照常生效、nav.batch-rail 接替结构在位、旧头部行退场、页签行不外溢任务模块。判定：单独运行通过；整文件 7/7 通过。

#### 正常流程

##### SC-01 修订后断言在新结构上逐项成立

- 对应预期行为：EXPECT-01。
- 前置：看板打开（`i_openReqBoard` 播种一个条目），条目详情已打开；随后点顶栏切到任务模块（`#navRuns`）。
- 输入与操作：① 在条目详情抽屉读取 `#drawer .card-top .drawer-tabs` 计算样式；② 切到任务模块后读取 `#batchDrawer nav.batch-rail` 可见性与五入口 `data-bmode` 枚举；③ 检查 `#batchDrawer .drawer-head` 与 `#batchDrawer .drawer-tabs` 数量。
- 预期：① paddingTop 0px、borderBottomWidth 0px、flexGrow 1；② nav.batch-rail 可见，data-bmode 为 refine/develop/summary/translate/cron 各一；③ .drawer-head 与 .drawer-tabs 均为 count 0。
- 独立观测：真实页面 DOM 与计算样式（Playwright expect + getComputedStyle），不从返回值互证。
- 实际文件/方法：`scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` · `test_SC_REQ_TABSROW_05_通用头部样式作用域隔离`。
- 状态：已修订，单跑与整文件运行实测通过（2026-12-13）。

### EXPECT-02 护栏意图不减弱，既有行为不回退

预期行为（原文）：不删用例、不放宽断言，隔离意图等价保留；REQ-20261107-002 其余 6 条与 REQ-20261212-002 自己的用例文件保持通过。判定：两文件整文件运行全部通过（2026-12-13 实测）。

#### 正常流程

##### SC-02 同文件其余用例与关联护栏文件不回归

- 对应预期行为：EXPECT-02。
- 前置：同 SC-01 修订后的测试文件。
- 输入与操作：整文件运行 `drawer-tabs-row.test.mjs`（7 条）与护栏文件 `tasks-rail-layout-req-20261212-002.test.mjs`（5 条）。
- 预期：两文件全部用例通过——REQ-20261107-002 的页签位置 / 集合顺序 / 切换交互 / 窄屏换行 / 可达性 / 渲染矩阵不回退，左缘导航新结构断言不受本单修订影响。
- 独立观测：node:test TAP 结果（pass/fail 计数）。
- 实际文件/方法：同上文件整文件运行（方法清单见各自文件内具名用例）。
- 状态：实测通过（2026-12-13）。

### EXPECT-03 修订后全量测试不再为该用例报失败

预期行为（原文）：本单合回后，定时全量测试不再出现 SC-REQ-TABSROW-05 失败，回归收口；对照基线为合回前 14bb8d2b 全量（该用例 ok 1250）。

#### 正常流程

##### SC-03 定时全量不再出现该失败项

- 对应预期行为：EXPECT-03。
- 前置：本单修订随收口合回 dev。
- 输入与操作：下一轮定时全量测试（fulltest）。
- 预期：失败清单中不再出现 SC-REQ-TABSROW-05（not ok 计数较合回轮少这一条）。
- 独立观测：`agent-team-board/runtime/dispatch/fulltest-*.log` 与归属处置文档。
- 实际文件/方法：全量测试入口（`npm test`，同 dev 全量口径）。
- 状态：随本单合回后由下一轮定时全量验证（本单工作区内整文件与护栏均已实测通过）。
