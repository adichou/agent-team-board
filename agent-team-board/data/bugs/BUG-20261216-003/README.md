# BUG-20261216-003 构建发布页在途防重用例 SC-BUILD-PUBLISH-03 失败：检查中占位按钮不再渲染 #bldRelGo，既有用例等待逻辑未适配

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-16T00:39:41.077Z
- 引入来源：BUG-20261215-009（npm 登录态预检改造把「发布前检查」过渡态的占位按钮改为主按钮终态才渲染，过渡态不再复用 `bldRelGo` id；编号经 `atb show` 核验真实存在）

## 问题现象

合回 dev 后的全量测试（提交 6c4e4e67）连续 2 轮失败同一条既有用例：`scripts/tests/ui/build/build-publish.test.mjs` 的 SC-BUILD-PUBLISH-03「检查在途防重与关闭保护」。失败点在预期 1 的第二条断言——`await expect(f.page.locator('#bldRelGo')).toBeDisabled()`：检查请求被夹具闸门挂起、弹窗停在「发布前检查」过渡态时，页面里已经**不存在** `#bldRelGo` 这个元素，断言等了 5 秒后报 `element(s) not found`（Playwright expect 失败，TAP 诊断码 `ERR_TEST_FAILURE`），属稳定失败、非偶发。

原因是产品侧的一次**有意的界面形态变更**：BUG-20261215-009 修复「等待 `#bldRelGo` 可见的调用方误命中『正在检查』过渡态」时，把过渡态占位按钮的主按钮 id（`bldRelGo`）去掉了——现在只有检查终态（二次确认 / 未通过）才渲染 `#bldRelGo` 主按钮。该形态是那个单的设计意图，并有它的用例守护（`publish-npm-auth-bug-20261215-009.test.mjs` 断言检查不通过时 `#bldRelGo` 数量为 0），不能回退；而 SC-BUILD-PUBLISH-03 仍按旧 DOM 形态在过渡态等待 `#bldRelGo`，没有同步适配。

产品功能本身没有缺陷：检查在途时取消按钮禁用（关闭保护）、确认入口不可用（占位按钮禁用）、`from-build` 请求只创建一次（防重复）这些业务保障都还在，只是「确认不可用」的 DOM 表达从「`#bldRelGo` 存在且禁用」变成了「`#bldRelGo` 不渲染、占位按钮禁用」。受影响范围反查结论：全仓测试对 `#bldRelGo` 的其余引用都按终态等待（`#bldRelGo:not([disabled])`、`toHaveText('确认发布')`、发布中禁用等），只有 SC-BUILD-PUBLISH-03 一条用例在过渡态断言它的存在，逐条反查清单见 test-cases.md「用例影响与修订依据」。

## 复现步骤

1. 准备环境与数据：条目工作区内执行（本单工作区：`/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-003`，分支 `atb/BUG-20261216-003`）；先 `npm install` 装好依赖（含 `cron-parser` 等本地链接依赖，未装时用例会在装配阶段报「npm 依赖未准备」而非本现象）；无需其他种子，用例夹具自带内存 Git、发布远端与检查请求闸门。
2. 从实际入口触发（稳定复现）：`node --test --test-name-pattern "SC-BUILD-PUBLISH-03" scripts/tests/ui/build/build-publish.test.mjs`。用例把 `POST /api/build-publish/from-build` 的响应用闸门挂起，点击「发布」后弹窗停在「发布前检查」过渡态。
3. 记录出现问题的位置及结果：预期 1 第二条断言失败——`expect(locator('#bldRelGo')).toBeDisabled()` 等待 5000ms 后报 `element(s) not found`；同一时刻页面实际形态是：弹窗标题「发布前检查」、状态行「正在按检查规则检查…」、取消按钮禁用、占位主按钮「发布检查中…」禁用且**不带 id**。整条用例失败退出（退出码 1），同文件其余用例不受影响。

## 预期行为

- **EXPECT-01 检查在途时弹窗按新 DOM 契约呈现：主按钮不渲染、占位按钮与取消按钮禁用、防重复创建**（验证用例：SC-01）

`POST /api/build-publish/from-build` 的响应被挂起（检查在途）时，「发布前检查」过渡态弹窗应呈现：取消按钮（`#bldRelCancel`）禁用；占位主按钮「发布检查中…」禁用且**不携带 `bldRelGo` id**——`#bldRelGo` 元素数量为 0（BUG-20261215-009 的契约：主按钮只在检查终态出现，让按可见等待 `#bldRelGo` 的调用方不会误命中过渡态）；发布区主按钮显示「发布中…」；`from-build` 发布检查请求恰好创建 1 次。验收条件：修订后的 SC-BUILD-PUBLISH-03 预期 1 按上述断言逐项通过，且断言顺序先确认过渡态已呈现（占位按钮文案可见）再断 `#bldRelGo` 不存在，避免否定断言在弹窗未渲染阶段假通过。

- **EXPECT-02 检查响应放行后进入待确认终态：主按钮出现且为「确认发布」，检查不重复创建**（验证用例：SC-02）

放行挂起的检查响应后，弹窗应从过渡态进入「发布二次确认」终态：`#bldRelGo` 主按钮出现且文本为「确认发布」；`from-build` 请求仍只有 1 次（检查完成不重复创建）。原有业务保障不得改变：取消按钮在过渡态不可用、终态恢复可用；从「点发布」到「确认发布」之间没有任何一步跳过人工确认。验收条件：修订后的 SC-BUILD-PUBLISH-03 预期 2 断言通过（原断言保留）。

- **EXPECT-03 SC-BUILD-PUBLISH-03 适配后通过，同文件其余用例与全量测试不受影响**（验证用例：SC-03）

适配只改 SC-BUILD-PUBLISH-03 的等待与断言逻辑，不回退 BUG-20261215-009 的产品形态、不动业务源码（`scripts/web/`、`scripts/lib/`）、不改 lint 规则。验收条件：该文件单跑全部用例通过（本轮修订后实测 3 轮全绿，见 test-cases.md 执行记录）；`npm run lint`（`eslint . --max-warnings 0`）0 错误 0 警告；修订前该用例对当前代码的失败形态（Playwright expect 报 `ERR_TEST_FAILURE` 而非 `ERR_ASSERTION`）不构成本单可登记的红灯用例——目标行为已在生产代码实现，登记即绿灯，故随 refine done 以 `--no-red-tests` 申报。

### 界面设计

本单不改产品界面；界面展示用于固化「检查在途防重与关闭保护」在新旧 DOM 形态下的验收对照，供用例适配与人工核对着参考。

#### 界面展示

发布直线流程弹窗各阶段的形态与 DOM 契约（过渡态无 `#bldRelGo`、终态才有主按钮）见条目目录内可交互演示 [./ui-demo.html](./ui-demo.html)：可切换「补填版本号 / 检查中 / 二次确认 / 检查未通过 / 发布中」五个阶段，每阶段同步给出「`#bldRelGo` 是否存在」的实时探测结果与「旧用例期望 vs 新契约」对照说明；演示覆盖正常（检查通过进确认）、失败（检查未通过）与过渡（检查中挂起）状态，样式沿用看板既有主题（浅深色跟随系统）。
