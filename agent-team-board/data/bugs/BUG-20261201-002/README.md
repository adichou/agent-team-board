# BUG-20261201-002 UI 契约用例 W1c 失败：发布版 app.js 含 i18n 标识注释，违反翻译层与应用脚本解耦约束

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源：提交 6c37147a，REQ-20261127-001）
- 创建：2026-11-30T19:38:52.497Z

一句话说明：看板的翻译层（`scripts/web/i18n.js`）和应用脚本（`scripts/web/app.js`）约定互不引用，有一条契约用例专门守护这一点；REQ-20261127-001 在 app.js 里新增变异测试摘要时，顺手写了一条提到「i18n」字样的代码注释，于是守护用例在 dev 上一直亮红灯。修复只需要改注释措辞，不改任何界面行为。

## 问题现象

- 用户报告：批量实施 REQ-20261130-005 期间发现 `scripts/tests/ui/i18n/i18n-wiring.test.mjs` 的 W1c「app.js 不引用 i18n 机制」在 dev 上失败。
- 已复现事实（工作区 /Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261201-002，HEAD 71995f1f）：`node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs` → 4 个用例中 1 个失败，W1c 在 `assert.doesNotMatch(f_appJs, /i18n/i, ...)` 处抛出 ERR_ASSERTION。
- 根因：`scripts/web/app.js` 第 4514 行注释「// 每个计数独立成行（与 i18n 动态词条一一对应）」含 `i18n` 字样，命中 `/i18n/i`。
- 引入来源：提交 6c37147a（feat: 定时任务升级为自动化变异测试 … REQ-20261127-001，2026-11-28）新增该注释（`git log -S"与 i18n 动态词条一一对应" -- scripts/web/app.js` 可定位）。
- 影响：i18n 接线用例在 dev 持续红灯，会掩盖真实的双语同步回归；按 AGENTS.md 的全量测试要求也会让 `npm test` 失败。
- 不受影响：`app.js` 里只有这一处含 `i18n`（大小写不敏感检索仅 1 行命中）；运行时行为、页面文案和动态词条均无异常，`i18n.js` 中 REQ-20261127-001 的词条照常存在。
- 待确认：无。

## 复现步骤

1. 环境：Node.js 项目依赖已安装（`npm ci` 或 `npm install`），工作区在 dev 最新提交（71995f1f 或更新，且本单尚未修复）。前置数据：无需任何看板数据。
2. 在仓库根目录执行：`node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs`。
3. 观察结果：W1a、W1b、W2 通过；W1c「app.js 不引用 i18n 机制」失败，诊断信息为「app.js 不应包含 i18n 标识」，失败堆栈指向 `i18n-wiring.test.mjs` 中 `assert.doesNotMatch(f_appJs, /i18n/i, ...)` 这一行。
4. 定位原因：执行 `grep -n -i i18n scripts/web/app.js`，命中第 4514 行的注释。

## 预期行为

修复后的正确结果按下面三项预期逐项判定；用例分组与编号一一对应（见 test-cases.md）。

### EXPECT-01 发布版 app.js 不含 i18n 标识

- 前置环境：看板服务由测试装配通过真实启动命令拉起，浏览器已打开看板首页。
- 系统触发：从页面所在服务读取 `/app.js` 的全文。
- 预期结果：全文不匹配 `/i18n/i`，也不匹配 `/ATBI18N/i`；即 app.js 的代码与注释里都不出现「i18n」「ATBI18N」字样（不区分大小写）。本单的做法是把第 4514 行注释改成不含该字样的措辞（例如「与翻译层动态词条一一对应」），不新增其他文件改动。

### EXPECT-02 修复只改注释，页面行为与文案不变

- 前置环境：app.js 已按 EXPECT-01 修正注释。
- 用户操作：打开看板首页，查看顶栏「全局」面板里定时任务摘要（有 / 无变异测试结果两种数据均可），并切换一次语言。
- 预期结果：变异测试摘要各行的中文与英文显示和修复前一致（词条仍由 i18n.js 的动态词条提供，见其中 REQ-20261127-001 的「变异测试：核验 ◇ 条 · 断言失败 ◇ 条（没问题）」等条目）；除该注释外，app.js 没有其他 diff，i18n.js 没有改动。

### EXPECT-03 不得靠放宽用例来消除红灯

- 前置环境：W1c 用例是 REQ-20260911-005 登记的既有契约用例，断言为 `doesNotMatch(/ATBI18N/i)` 与 `doesNotMatch(/i18n/i)`。
- 系统触发：提交本单修复后重新执行 i18n-wiring.test.mjs。
- 预期结果：W1c 的断言原文和用例名保持不变，并转为通过；同文件 W1a（i18n.js 在 app.js 之前引入）、W1b（顶栏有 #btnLang）、W2（i18n.js 挂载 ATBI18N）继续通过，4 个用例 0 失败。不允许通过改正则、加例外、跳过或删除用例的方式让它变绿。

## 界面展示

不涉及界面改动：本单修复面只有 `scripts/web/app.js` 的一行代码注释，不触碰 `scripts/web/*` 的界面结构、样式、交互、文案和状态反馈，因此不提供 ui-demo.html。看板启发式把本单判为「涉及 UI」是因为标题含「UI 契约用例」，属关键词误命中；按产品既有「不涉及界面改动」兜底口径声明。

## 验收说明

- 可观察判定：在修复后的工作区执行 `node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs`，4 个用例全部通过（ERR_ASSERTION 不再出现）；`git diff` 中 app.js 只有注释措辞变化。
- 验收用例：沿用 REQ-20260911-005 的既有用例 W1c（`test_W1c_app_js_不引用_i18n_机制`），本单不新增重复用例，也不修改既有用例的断言；详见 test-cases.md。
