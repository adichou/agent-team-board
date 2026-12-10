# 设计 — BUG-20261209-004 筛选栏图标区分不清：批量操作与全选雷同，AI 快捷入口三个档位共用同一播放图标

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261206-001（经条目目录核验真实存在，`agent-team-board/data/bugs/BUG-20261206-001/`）。

归因：BUG-20261206-001 把需求页筛选栏的「▶ + 文字」AI 快捷入口与平铺批量按钮收敛成纯图标 + 二级菜单（本次工作区分支已含该改动）。改图标时：

1. 批量操作触发按钮选了「方框 + 两横线」图形，与同一菜单里「全选」的「方框 + 勾」共用方框主体，隐喻上也没有「操作」的含义——雷同是这次收敛直接引入的。
2. AI 快捷入口把旧长按钮的「▶」播放语义固化成了一颗写死的「圆圈 + 实心播放三角」内联 SVG，只换 aria-label / title 不换图形——「三档一图标」由此引入。
3. 播放三角用 `fill="currentColor" stroke="none"` 实心画法，偏离了项目既有图标的线框语汇（全选 / 排序 / 复制均为 16×16、描边 1.6、圆角端点、无填充）。

## 根因分析

直接原因在 `scripts/web/index.html` 两处内联 SVG（本工作区行号，供定位不作为断言依据）：

- `#batchMenuToggle`（约 105–107 行）：静态「方框 + 两横线」图形。
- `#laneQuickEntry`（约 117 行）：静态「圆圈 + 实心播放三角」图形，任何档位都不变。

配合逻辑在 `scripts/web/app.js` `f_syncAcceptance`（约 2016–2027 行）：切档时只同步 `aria-label` 与 `title`（`laneQuickModel` 产出），从不触碰按钮内的 SVG——图形层缺一个「随档切换」的挂钩，这是写死图标的机制性原因。样式侧无额外装饰（`.rail-toggle` 图标盒），四个图标的问题全部出在图形内容本身，改四处内联 SVG 即可，不需要动 CSS 布局与显隐规则。

## 方案

只换图形、不换行为：按 README「界面设计」节的参考画法替换四处内联 SVG（16×16 视框、`fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"`）：

1. `#batchMenuToggle` 静态替换为扳手线稿（index.html 一处）。
2. `#laneQuickEntry` 的图标随档切换：推荐在 `f_syncAcceptance` 既有 `conf` 分支内按 `lane`（accepted / planned / confirming）把按钮内的 SVG 整棵替换为对应图标（文档 + 笔 / 尖括号 + 斜杆 / 清单 + 勾），仅在档位或内容变化时写入，避免每次同步都重写 DOM。
3. **硬约束：按钮内任一时刻恰有一个内联 SVG**。既有确认用例 BUG-20261206-001 SC-01 断言按钮内 `querySelectorAll('svg').length === 1`，不能采用「三棵 SVG 并存、用 hidden 类切换」的画法；整棵替换（或等价的单实例切换）不破坏该断言。
4. 不新增任何文案与 i18n 词条（读屏名称、悬停提示全部沿用现状）；不动 `laneQuickModel` 的显隐 / 禁用 / 点击链路。

**开源选型（REQ-20260909-015）**：未引入图标库。理由：本单只需 4 个 16px 图标，项目既有图标全部是手绘内联 SVG（无图标依赖），为 4 个图形引入 lucide 之类依赖属于引入成本高于自研；四个图形为本单在 16×16 网格上独立布点的线稿（参照开源图标社区对扳手 / 文档加笔 / 代码 / 清单加勾隐喻的通行构造，未复制任何库的路径数据）。未复制库源码，不创建 licenses.md。

## 风险与边界

- **语义回归风险**：图标替换与 aria-label 同处 `f_syncAcceptance`，实现时不得改变既有显隐 / 禁用 / aria 逻辑；EXPECT-04 的护栏由既有用例（BUG-20261206-001 SC-01 / SC-06、requirements-tasks、rail-actions-paths、requirements-batch、project）守护，本单新用例也内联复断读屏名称。
- **单 SVG 约束**：见方案第 3 条，三棵并存会让既有确认用例红灯。
- **测试装配**：新用例在 `scripts/tests/ui/requirements/`（ui 分区，入口 `i_openReqBoard` → 真实 `atb serve` + 真实浏览器），图形断言基于页面实测（`getBBox` / `getPointAtLength` / 计算样式），不比对源码字符串；`getPointAtLength` / `getBBox` 为 Chromium 稳定 API（SVGGeometryElement），Playwright 环境可用。
- **视觉打磨**：参考画法已按几何采样核对形状成立；开发可在保持隐喻、规格（16/1.6/round/无填充）与测试签名的前提下微调坐标。
- 深浅色：图形用 `currentColor`，主题与悬停反色自动跟随，无需按主题出图；禁用态沿用整钮置灰。

## 实施与验证记录

实现按上方方案落地，与参考画法一致，未偏离：

1. `scripts/web/index.html`：`#batchMenuToggle` 图标整棵换成扳手线稿（单条 path，与菜单「全选」不再同构）；`#laneQuickEntry` 静态 SVG 换成已接受档「文档 + 笔」线稿，旧「圆圈 + 实心播放三角」退场。两处 SVG 的视框 / 尺寸 / 描边属性不变（16×16、1.6、round、无填充）。
2. `scripts/web/app.js`：新增档位图标表 `LANE_QUICK_ICON_MARKUP`（accepted 文档 + 笔 / planned 尖括号 + 斜杆 / confirming 清单 + 勾）；`f_syncAcceptance` 既有 `conf` 分支内按档整棵替换按钮内 SVG 的图形子节点，用 `dataset.laneIcon` 记录当前档，档位未变不重写 DOM（轮询高频同步不受影响）。显隐、禁用、aria-label、title 逻辑一行未动。
3. 测试 helper 终点采样（`ex` / `ey`）为第 2 轮分析修订的未提交现场（run-20261210-044010-9742），本轮原样保留并随收口一并合回，断言语义未改。

验证（2026-12-10，本工作区实跑）：

- 本单用例 `node --test scripts/tests/ui/requirements/rail-icons-bug-20261209-004.test.mjs` → pass 3 / fail 0（SC-01 扳手签名、SC-02 三档三图两两不同、SC-03 统一规格含排序基线对照）。
- 护栏用例（EXPECT-04 涉及面按需运行）：`batch-menu-icons-bug-20261206-001` + `requirements-batch` + `rail-actions-paths-req-20261204-006` → pass 23 / fail 0；`requirements-tasks` + `test-loop-panel-req-20260908-024` → pass 7 / fail 0；`scripts/tests/ui/project/project.test.mjs` → pass 22 / fail 0。读屏名称、悬停提示、恰一棵 SVG、显隐禁用与点击行为均未回退。
- lint `npm run lint`（`eslint . --max-warnings 0`）→ 0 错误 0 警告。
