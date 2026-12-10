# 测试用例 — BUG-20261209-004 筛选栏图标区分不清：批量操作与全选雷同，AI 快捷入口三个档位共用同一播放图标

## 用例统计

- **总用例数**：本单新登记红灯用例 **3 例**（SC-01～SC-03，对应预期行为 EXPECT-01～03 各 1 例），全部给开发实现前预期红灯、实现后应转绿；EXPECT-04 为「不许变」的护栏预期，豁免专用用例（见下）。
- **分组**（按预期行为）：
  - EXPECT-01 批量操作按钮改用扳手线框图标 → SC-01，1 例（方框系退场 + 扳手对角大形签名 + 与「全选」不同构）。
  - EXPECT-02 AI 快捷入口图标随档位切换 → SC-02，1 例（三档三图标两两不同 + 各档隐喻签名 + 播放圆圈退场）。
  - EXPECT-03 四个图标统一线框规格 → SC-03，1 例（批量操作 + 三档 AI 入口 16×16 / 1.6 / 圆角 / 无填充，排序按钮为既有基线对照）。
  - EXPECT-04 读屏名称、悬停提示、禁用态与点击行为不回退（护栏）→ 豁免专用用例，理由：本条是「不许变」的护栏而非新行为，且已被既有确认用例守护（清单见下方「用例影响」），本单新用例内也内联复断了读屏名称与悬停提示作为防回退轻断言；无新增可红灯行为，登记红灯用例会造成无法转绿的假失败。
- **测试文件与方法**：均在 `scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs`，三个具名测试回调（见各预期条目内的 code-ref-js 引用）。
- **测试入口与装配（ui/ 分区）**：文件在 `scripts/tests/ui/requirements/`；入口链 `i_openReqBoard`（`scripts/tests/lib/lite-board.mjs`，spawn `scripts/atb.mjs serve` + lite-browser 真实浏览器）→ 导航业务首页 → 等 `#reqView` 与首轮轮询就绪；种子数据 `i_boardData` + `i_item`；切档经 `i_lane`，定位经 `i_SEL.batchMenuToggle / laneQuickEntry`。未调用其他 helper 链。
- **环境边界说明**：页面为真实浏览器渲染；图形事实全部来自页面实测——`viewBox` 属性、渲染尺寸（`getBoundingClientRect`）、描边规格（`getComputedStyle` 的 `stroke-width` / `stroke-linecap` / `stroke-linejoin`）、形状几何（`getBBox` 包围盒、`getPointAtLength` 起讫点、`polyline.points.numberOfItems`）、实心部件（后代计算样式 `fill !== none` 计数）。隐喻签名用「元素类型序列 + 包围盒几何」表达，不检查源码字符串、不断言具体路径坐标；不 Mock 业务函数、无故障注入。已用同版参考画法（README 界面设计节图形）做注入核对：同一套测量与断言对符合规格的图标全部通过，即本组用例「现在红、按参考画法实现后可绿」。
- **实际运行命令**：`node --test scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs`（在分析工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261209-004` 执行）。
- **预期红灯与实际结果**：3 例全部红灯（`ERR_ASSERTION`，2026-12-10 实跑，`# pass 0 / # fail 3`）：
  - SC-01：`批量操作图标应为纯路径（扳手线稿）；现状为「rect+path」（方框 + 两横线，与全选雷同）`——expected `'path'`，actual `'rect+path'`。
  - SC-02：`AI 分析图标：不应有实心填充部件（线框风格，无填充）`——expected `0`，actual `1`（现状实心播放三角）。
  - SC-03：`AI 分析图标：不应有实心填充部件（线框风格，无填充）`——expected `0`，actual `1`（同上；排序基线与批量操作按钮的规格断言先行通过后，红灯落在 AI 入口实心图形上）。
  - 说明：红灯均为判定断言失败而非等待超时 / 装配错误；规格断言（`f_assertOutlineSpec`）在隐喻断言之前执行，SC-01 红灯落在形状退场断言、SC-02 / SC-03 红灯落在无实心断言上——实现只做一半（例如只换批量操作图标）时对应断言仍红。
- **lint**：`npm run lint`（`eslint . --max-warnings 0`）0 错误 0 警告（2026-12-10 实跑，含新用例文件）。
- **未覆盖范围**：AI 入口点击建任务 / 跳转、无候选与创建中禁用、英文读屏名称（EXPECT-04 护栏）由既有用例守护不在本单重复登记；图标盒 44×40 布局与三按钮纵排对齐由既有 `rail-actions-paths-req-20261204-006` / `layout-req-20261124-001` 用例继续守护；深浅色主题下的颜色取值随 `currentColor` 与主题变量走，不属于本单图形规格断言范围（描边 / 填充的线框口径已覆盖）。

## 用例影响（既有用例修订与淘汰清单）

本单只替换四处内联 SVG 图形，不改任何行为、文案与 i18n。逐一核查既有用例对本单触及元素的断言后，**无受影响用例，无修订、无淘汰**：

| 核查范围 | 结论与依据 |
| --- | --- |
| `batch-menu-icons-bug-20261206-001.test.mjs` SC-01 / SC-06（读屏名称、title、按钮内恰 1 个内联 SVG） | 不受影响：断言口径是「恰一棵 SVG」与 aria-label / title 文本，不钉图形内容；本单在 design.md 把「按钮内任一时刻恰一个内联 SVG」列为实现硬约束（禁三棵并存切换），保证这些确认用例继续通过 |
| `requirements-tasks.test.mjs`、`test-loop-panel-req-20260908-024.test.mjs` 8.1 / 8.8、`rail-actions-paths-req-20261204-006.test.mjs`、`requirements-batch.test.mjs`、`project.test.mjs` | 不受影响：断言显隐 / 启停 / 点击 / aria 属性 / 菜单交互，均与图形内容无关；全仓 grep 核查既有 UI 用例无 `circle` / 播放图形 / 具体 path 坐标断言 |
| `site-i18n.test.mjs`、`i18n-wiring.test.mjs` | 不受影响：本单零新增文案、零 i18n 词条改动 |

## 用例影响（第 2 轮分析修订：SC-02 观察装配补终点采样，run-20261210-044010-9742）

2026-12-10 开发侧第 1 次交回分析（run-20261210-892）：SC-01 / SC-03 与护栏用例已转绿，SC-02 在任何实现下都无法通过——经本轮复核属实，原因是用例自身的观察装配缺陷，不是实现缺陷。本轮按「用例有误走交回分析」流程修订该用例的 helper，断言语义不变。

**缺陷事实**（2026-12-10 本轮实跑复核，红灯位置与开发证据一致）：SC-02 方向断言 `slash.sx > slash.ex && slash.sy < slash.ey` 判定斜杆「自右上划向左下」，消费终点坐标 `ex` / `ey`；但 helper `f_iconFacts` 只用 `el.getPointAtLength(0)` 采样起笔点（输出 `sx` / `sy`），从未采样终点，`slash.ex` / `slash.ey` 恒为 `undefined`，断言恒假（实跑报错「斜杆应自右上划向左下（实测起讫 9.3,3.5 → undefined,undefined）」，红灯恒落在该行）。这与本文档「环境边界说明」登记的观察口径（`getPointAtLength` **起讫点**）不符——登记意图本就包含终点测量，是 helper 实现遗漏了终点字段；README 界面设计节的参考画法 `M9.3 3.5 6.7 12.5` 也确认斜杆应为「起笔右上 (9.3,3.5)、讫笔左下 (6.7,12.5)」，断言阈值与参考画法一致。

| 用例编号与名称 | 实际文件/方法 | 对应预期行为变化 | 受影响输入、预期或副作用 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-02 AI 快捷入口图标随档位切换且各档隐喻正确 | `scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs` → `testLaneQuickEntryIconSwitchesPerLane`（仅 helper `f_iconFacts`） | 无变化：EXPECT-02 预期原文、SC-02 全部断言内容与判定保持不变 | 观察装配补全：`f_iconFacts` 的 shapes 每项新增终点采样 `el.getPointAtLength(el.getTotalLength())` → `ex` / `ey`（视框单位，与 `sx` / `sy` 同精度），供既有方向断言消费 | 修改 helper 补终点观察采样（修「登记口径为起讫点、实现只采起笔点」的用例缺陷）；文件头注释「起笔点」同步为「起讫点」。不删改、不放宽任何断言 | `node --test scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs`（在停放现场工作区执行） |

**修订后验证（第 2 轮，2026-12-10 实跑，停放现场工作区）**：

- 本单关联用例：`node --test scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs` → **pass 3 / fail 0**。SC-02 在停放实现下转绿：斜杆实测起讫 9.3,3.5 → 6.7,12.5（自右上划向左下），方向断言按登记口径成立；修订前同命令实跑为 pass 2 / fail 1，红灯恒落在该方向断言（`ex` / `ey` 为 undefined，任何实现都无法转绿）。
- 护栏用例（litenvi 策略按需运行涉及用例）：`node --test scripts/tests/ui/requirements/batch-menu-icons-bug-20261206-001.test.mjs` → **pass 6 / fail 0**（读屏名称、按钮内恰一棵 SVG 等硬约束未回退）。
- lint：`npx eslint scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs scripts/web/app.js --max-warnings 0` → **0 错误 0 警告**（本单触碰的全部文件）。
- 口径说明：本轮为交回分析的用例修订轮，不新登记引用块，三个既有引用块与领取时记录逐字一致（按规则不再要求红灯）；修订前该用例在任何实现下都红灯，修订后转绿是「补齐观察装配 + 实现已停放在本工作区」共同作用的结果，不代表人工验收通过，后续以看板流程为准。

## 具体用例

### EXPECT-01 批量操作按钮改用扳手线框图标

预期原文：批量操作触发按钮（`#batchMenuToggle`）图标改为扳手线稿，旧「方框 + 两横线」退场，与菜单「全选」的「方框 + 勾」不再同构；显隐规则、读屏名称、位置大小不变；扳手为对角走向（包围盒 ≥8×8、起笔位于右上区域 x≥8、y≤7，头朝右上、柄向左下）。

#### 正常流程

##### SC-01 批量操作触发按钮改用扳手线框图标

- **对应预期**：EXPECT-01（方框退场 + 扳手签名 + 与全选不同构）。
- **前置数据**：内存卷播种一条已接受条目。
- **真实入口操作**：lite 装配打开看板需求页 → 切已接受档等触发按钮可见 → 页面实测按钮内图标的规格事实、元素类型序列、路径包围盒与起笔点，并读菜单「全选」图标的元素类型序列作对照。
- **预期**：见预期原文；统一规格断言（16×16 / 1.6 / round / 无填充 / 恰一棵 SVG）先行通过后，形状退场断言判定扳手是否落地。修复前实际红灯：现状元素序列为「rect+path」（方框 + 两横线仍在）。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs", "method": "testBatchToggleSwitchesToWrenchOutlineIcon"}
```

### EXPECT-02 AI 快捷入口图标随档位切换

预期原文：AI 快捷入口（`#laneQuickEntry`）图标随档位切换——已接受档「文档 + 笔」（文档主体高 ≥10、右下角斜笔）、已计划档「尖括号 + 斜杆 </>」（两折线分居中轴两侧、斜杆宽 ≤4.5 高 ≥6.5 且自右上划向左下）、待测试档「清单 + 勾」（≥2 条横线 + 右下角三点大勾，包围盒 ≥4.5×4.5、位于右下区域）；三档图形两两不同；旧「圆圈 + 实心播放三角」退场（无 circle 形状、无实心部件）；读屏名称与悬停提示保持既有文案。

#### 正常流程

##### SC-02 AI 快捷入口图标随档位切换且各档隐喻正确

- **对应预期**：EXPECT-02（随档换图 + 各档隐喻签名 + 播放圆圈退场）。
- **前置数据**：播种待接受 / 已接受 / 已计划 / 待测试各一条（保证三档入口都可见且候选非空）。
- **真实入口操作**：依次切「已接受 / 已计划 / 待测试」档，每档等入口可见且读屏名称就位后，页面实测按钮内图标的规格、形状几何与三档图形指纹。
- **预期**：见预期原文；读屏名称与悬停提示按既有文案护栏复断。修复前实际红灯：已接受档实心播放三角仍在（实心部件 1 ≠ 0），后续隐喻断言在正确实现前同样不通过。
- **第 2 轮修订（2026-12-10 交回分析）**：仅补 helper `f_iconFacts` 的终点采样（`ex` / `ey`），全部断言语义与判定不变；修订前本例在任何实现下红灯（观察装配缺陷，红灯恒落在斜杆方向断言），修订后随停放实现转绿——依据与验证详见上方「用例影响（第 2 轮分析修订）」。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs", "method": "testLaneQuickEntryIconSwitchesPerLane"}
```

### EXPECT-03 四个图标统一线框规格

预期原文：批量操作扳手与三个 AI 档位图标全部与相邻按钮同规格——16×16 视框与渲染尺寸、描边 1.6、端点与折角圆角、填充 none（无实心部件）、按钮内恰一棵内联 SVG；排序按钮既有线框图标为基线对照（只读不改，现状即须满足，证明规格口径与项目图标语汇一致）。

#### 正常流程

##### SC-03 四个筛选栏图标统一线框规格

- **对应预期**：EXPECT-03（四图标统一规格 + 排序基线对照）。
- **前置数据**：同 SC-02 播种四档条目。
- **真实入口操作**：先实测排序按钮基线图标满足规格 → 切已接受档实测批量操作按钮 → 依次切三档实测 AI 入口按钮，逐处套用同一规格断言。
- **预期**：五处测量（排序基线 + 批量操作 + 三档 AI 入口）全部满足同一规格。修复前实际红灯：AI 入口实心播放部件 1 ≠ 0（批量操作按钮现状已是线框规格，红灯集中暴露在实心图形上）。
- **实际文件/方法**：

```code-ref-js
{"path": "scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs", "method": "testRailIconsShareUnifiedOutlineSpec"}
```

### EXPECT-04 读屏名称、悬停提示、禁用态与点击行为不回退（护栏）

预期原文：三档读屏名称（AI 分析 / AI 开发 / AI 测试）、悬停长说明、无候选禁用、创建中禁用、点击建任务与跳转、批量按钮 aria 属性与菜单交互全部与现状一致。

**豁免专用用例**：本条是「不许变」的护栏而非新行为，无新增可红灯断言；由既有确认用例守护——BUG-20261206-001 `batch-menu-icons-bug-20261206-001.test.mjs` SC-01（三档读屏名称 / title / 恰一棵 SVG）、SC-06（英文读屏名称）、SC-02～SC-05（批量触发按钮与菜单交互、动作落盘、布局收敛）、`requirements-tasks.test.mjs`（入口显隐 / 启停 / 点击）、`test-loop-panel-req-20260908-024.test.mjs` 8.1 / 8.8（AI 测试入口跳转与英文）、`rail-actions-paths-req-20261204-006.test.mjs`（无候选禁用与悬浮说明）。图标替换若改坏这些行为，上述既有用例会红灯。本单 SC-01～SC-03 内已内联复断读屏名称与悬停提示作为防回退轻断言。
