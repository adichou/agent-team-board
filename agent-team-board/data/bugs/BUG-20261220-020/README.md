# BUG-20261220-020 全量测试重跑转通过：SC-03 缺失版本可发起原运行补传

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-20T14:43:46.178Z

## 问题现象

- 来源：全量测试重跑转通过自动登记（REQ-20261215-001）
看板在开发合回 dev 后自动发起的全量测试中，该用例首轮失败、失败用例重跑时转通过，整轮按通过处理，由看板自动登记。两天内出现两次（14:43 与 18:01），均为第 1 轮重跑转通过。

- 转通过用例：SC-03 缺失版本可发起原运行补传（方法 `testMissingVersionOffersUpload`）
- 所在测试文件：/Users/adichou/Documents/src/agent-team-board/scripts/tests/ui/build/release-skipped-npm-bug-20261218-019.test.mjs
- 转通过轮次：第 1 轮（两次记录一致）
- 首轮错误：locator.click: Error: strict mode violation: getByRole('button', { name: '发布', exact: true }) resolved to 2 elements

- 当次运行：fulltest-2026-12-20T14-43-42-390Z.log、fulltest-2026-12-20T18-01-31-914Z.log
- 输出位置：全量测试日志 agent-team-board/runtime/dispatch/
- 被测提交：8222fc28af93ab76b6923a63f6fb65982120b5ed

### 定位结论（分析阶段已查实，非猜测）

失败点在用例 SC-03 第 106 行：`await f.page.reload()` 之后用
`getByRole('button', { name: '发布', exact: true })` 点击「发布」，偶发命中两个元素。页面上可访问名称恰为「发布」的 role=button 有两个（已逐一核对前端源码 `scripts/web/`）：

1. 顶栏模块页签「发布」（`index.html` 的 `.view-tab[data-view="build"]`，恒在）；
2. 版本计划「发布」页签内的发布启动按钮（`scripts/web/build.js` 的 `[data-rel-start]`，选中版本并进入发布页签后渲染，与加载状态无关）。

版本计划页签「发布」（`[data-step="release"]`）带 `role="tab"`，不参与 button 角色匹配，与本次冲突无关。

用例先 `page.reload()`，看板按恢复逻辑（`build.js` restoreView）把页面还原到「已选版本 + 发布页签」需要一点时间：点击先执行时页面上只有顶栏页签一个「发布」按钮（通过）；恢复渲染先完成时启动按钮已出现，同角色同名按钮变两个（strict mode violation，失败）。重跑时点击抢先于渲染，于是「转通过」。这是用例定位器歧义加时序竞争导致的偶发失败（flaky），产品行为本身没有错误，也不会影响线上用户。

## 复现步骤

不必依赖偶发时序，按恢复渲染后的页面状态即可确定性复现：

1. 准备环境与数据：按用例 SC-03 的装配打开看板发布模块（`f_openRelease`：已发布版本 + 一条 Git 成功、npm 跳过的历史运行，npm 桩按 E404 回复）。
2. 从实际入口执行操作：发起一次缺失查询后执行 `page.reload()`，等看板把页面恢复到「已选版本 + 发布页签、发布数据已加载」（此时 `[data-rel-start]`「发布」启动按钮已在页面上）。
3. 记录出现问题的位置及结果：执行 `getByRole('button', { name: '发布', exact: true }).click()`，Playwright 严格模式报「resolved to 2 elements」。原用例失败与否取决于恢复渲染与点击的先后，因此只在全量测试中偶发。

## 期望行为

- EXPECT-01 用例对「发布」模块页签的定位无歧义且确定通过：SC-03 重载后点击模块页签应使用页签自身的稳定属性定位（`.view-tab[data-view="build"]`），不再按可访问名称裸定位；修订后的 SC-03 连续多次运行全部通过，不再出现 strict mode violation，用例意图（回到发布模块继续操作版本与发布页签）不变。验收：修订后的用例文件连续运行（本分析实跑 4 轮）每轮 4 例全绿、ESLint 0 错误 0 警告。
- EXPECT-02 被测产品行为不变：本单只修用例定位方式，不修改任何产品源码——SC-01 ～ SC-04 验证的产品行为（跳过运行保留查询入口、精确查询、缺失补传、超时重试）保持原断言、原预期，全部继续通过。

### 界面展示

不涉及界面改动：本单只消除测试用例的定位器歧义，产品界面、控件与文案均不调整。
