# 测试报告 — REQ-20261204-006 需求抽屉栏按钮布局优化

- 时间：2026-12-05T23:08:29.941Z
- 执行者：sess_af4cdb2b-13b7-4f2c-848e-4e905b08e40f
- 测试框架：Node.js 内置 test runner + Playwright(lite 装配真实浏览器) + ESLint

## 开发自测

- 工作区：/Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-006
- 上报时工作区 HEAD：9acaf081c42aa043bcf050709b3d1fac2fc8c044

纯前端布局迁移：index.html 把 #selGroup/#selectOperable/#selectNone/#laneQuickEntry 四节点原样迁入 #filterBar（#filterChips 之后、#reqSortToggle 之前，DOM 顺序即纵排顺序），删除 #captionActions 空壳；style.css 新增栏内纵排样式（按钮 44px 与排序同轴、文字按钮沿用档位 chips 竖排形态与 primary/warn 语义配色、计数竖排弱化），清理退役的 .caption-actions 与 margin-left:auto 规则；app.js 显隐启停逻辑不动（按 id 查找迁容器不失效，迁入按钮是静态子元素不随刷新重建）。验证：本单 5 条红灯用例全部转绿，关联 requirements-batch 10 例与 requirements-tasks 7 例全绿无回归，npm run lint（eslint . --max-warnings 0）退出码 0；真实渲染实测 computed style 与几何确认 DOM 顺序、同轴与配色符合设计。

## 明细

（过程证据口径：「npm test」全量退出码 0 即为本单证据；覆盖率不在此自报，统一以
「npm run test:coverage」（node --test --experimental-test-coverage）内置报告与
「代码检视」页的实测报告为准，仅作报告不设套件内自证门槛；过程输出仅留存本地临时目录调试）

<!-- atb-closeout-verification -->

## 合回前验证

- 2026-12-05T23:08:37.620Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-006 · 9acaf081c42aa043bcf050709b3d1fac2fc8c044 · `npm run lint` · 通过（退出码 0）
- 2026-12-05T23:09:45.627Z · /Users/adichou/Documents/src/agent-team-board-worktrees/REQ-20261204-006 · 9acaf081c42aa043bcf050709b3d1fac2fc8c044 · `node --test --test-name-pattern ^(?:SC-01 三组操作按钮迁入左下角筛选栏并按序纵排|SC-02 AI 快捷入口按选中档显示正确按钮且紧贴排序按钮上方|SC-03 全选全不选迁到 AI 快捷入口上方且档位规则不变|SC-04 批量动作按钮出现在全选上方并按档正确|SC-05 纵排控件同轴对齐且筛选栏无横向溢出)$ scripts/tests/ui/requirements/rail-actions-req-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 三组操作按钮迁入左下角筛选栏并按序纵排
ok 2 - SC-02 AI 快捷入口按选中档显示正确按钮且紧贴排序按钮上方
ok 3 - SC-03 全选全不选迁到 AI 快捷入口上方且档位规则不变
ok 4 - SC-04 批量动作按钮出现在全选上方并按档正确
ok 5 - SC-05 纵排控件同轴对齐且筛选栏无横向溢出
````


## 合回后复验

依赖清单和锁文件无变更，无需安装。

- 2026-12-05T23:09:48.018Z · /Users/adichou/Documents/src/agent-team-board · 6c43e340961f80ad261999e88b7b36717fd68e72 · `node --test --test-name-pattern ^(?:SC-01 三组操作按钮迁入左下角筛选栏并按序纵排|SC-02 AI 快捷入口按选中档显示正确按钮且紧贴排序按钮上方|SC-03 全选全不选迁到 AI 快捷入口上方且档位规则不变|SC-04 批量动作按钮出现在全选上方并按档正确|SC-05 纵排控件同轴对齐且筛选栏无横向溢出)$ scripts/tests/ui/requirements/rail-actions-req-20261204-006.test.mjs` · 通过（退出码 0）

````text
ok 1 - SC-01 三组操作按钮迁入左下角筛选栏并按序纵排
ok 2 - SC-02 AI 快捷入口按选中档显示正确按钮且紧贴排序按钮上方
ok 3 - SC-03 全选全不选迁到 AI 快捷入口上方且档位规则不变
ok 4 - SC-04 批量动作按钮出现在全选上方并按档正确
ok 5 - SC-05 纵排控件同轴对齐且筛选栏无横向溢出
````


完整命令和日志保存在 `/Users/adichou/Documents/src/agent-team-board/agent-team-board/runtime/commits/verification/REQ-20261204-006/1796512117558-6bf32a1c`。
