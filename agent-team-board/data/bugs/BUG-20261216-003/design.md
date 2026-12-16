# 设计 — BUG-20261216-003 构建发布页在途防重用例 SC-BUILD-PUBLISH-03 失败：检查中占位按钮不再渲染 #bldRelGo，既有用例等待逻辑未适配

> 由 Agent 在分析阶段补全，人可随时批注。

## 引入来源（源单）

- 引入来源：BUG-20261215-009（npm 登录态预检、文案与看板内登录入口；编号经 `atb show BUG-20261215-009` 核验真实存在，当前待人工确认完成）

引入机制：BUG-20261215-009 的修复提交 cdeb11ccb（`scripts/web/build.js` `renderPublishConfirm`）把「发布前检查」过渡态页脚从

```html
<button type="button" class="btn primary" id="bldRelGo" disabled>发布检查中…</button>
```

改为

```html
<button type="button" class="btn primary" disabled>发布检查中…</button>
```

（提交内注释：「检查中占位按钮不再复用主按钮 id（bldRelGo）——检查终态（确认 / 未通过）才出现主按钮，按可见等待 #bldRelGo 的调用方不会命中『正在检查』过渡态」。）该变更让「等 `#bldRelGo` 可见」的调用方等到的一定是终态，修掉了过渡态误命中；但它同时改变了「检查在途」的 DOM 契约，SC-BUILD-PUBLISH-03 原本恰好依赖旧契约（过渡态存在被禁用的 `#bldRelGo`）来表达「确认不可用」，于是合回后全量测试稳定红灯。这是测试侧未同步适配造成的用例债务，不是产品缺陷。

## 根因分析

按「定位根因时把上下文调用链分析清楚」的要求，逐层核查如下。

1. **失败断言与真实 DOM 的差异**：SC-BUILD-PUBLISH-03 预期 1 第二条断言在检查请求被闸门挂起期间等 `#bldRelGo` 变为 disabled。当前过渡态页脚只有两个按钮：`#bldRelCancel`（禁用）与不带 id 的占位主按钮（禁用，文案「发布检查中…」），`#bldRelGo` 数量为 0，Playwright 等待 5 秒超时报 `element(s) not found`。实测复现命令与输出见 README「复现步骤」。
2. **产品行为是有意变更、不能回退**：回退该形态等于重新引入 BUG-20261215-009 修掉的问题——该单用例 `publish-npm-auth-bug-20261215-009.test.mjs` 的 `f_waitCheckSettled` 以「`#bldRelGo` 可见或『检查未通过』标题可见」判定检查落定，SC-02 还断言检查不通过时 `#bldRelGo` 数量为 0；过渡态若重新渲染 `#bldRelGo`，这些用例会误命中过渡态或直接红灯。因此修复方向只能是用例适配。
3. **原业务意图在新形态下仍然成立（调用链核查）**：SC-BUILD-PUBLISH-03 的业务源头是 REQ-20261025-001 / BUG-20260928-002 的「检查在途禁用关闭与确认按钮、防重复创建」。逐条核查当前实现：
   - 关闭保护：取消按钮 `#bldRelCancel` 在过渡态渲染为禁用（`cancelBtn(true)`），点击事件根本不会派发；遮罩点击（`#bldPublishWrap` 空白区）与 `dismissOverlay` 兜底路径都走 `closePublishFlow`，其中 `if (!flow || flow.busy) return` ——`doPublishCheck` 在发起检查时置 `flow.busy = true`、`finally` 才清掉，检查在途期间所有关闭路径均被守护（`build.js` 注释「busy 中不可关」）。核查确认未被本次形态变更破坏。
   - 防重复创建：发布主按钮在 `flowBusy` 时禁用并显示「发布中…」（`publishControls`），`openPublishConfirm` 入口还有 `if (state.releaseFlow) return` 第二道闸。核查确认仍成立。
   - 终态放行：响应放行后 `doPublishCheck` 把 `flow.phase` 推进到 `confirm`，`#bldRelGo` 以「确认发布」出现——原预期 2 的断言仍准确，无需修改。
4. **其余使用点反查（不擅自扩大改动范围）**：全仓测试对 `#bldRelGo` 的引用逐条反查（清单与结论见 test-cases.md「用例影响与修订依据」）：`#bldRelBack, #bldRelGo:not([disabled])` 形态等的是终态（过渡态两者都不存在或不可点，继续等待）；`toHaveText('确认发布')` 等的是确认终态；`publish-npm-req-20261127-003` 的 `#bldRelGo` toBeDisabled 断言发生在「发布中」执行态（该阶段仍渲染带 id 的禁用主按钮）；BUG-20261215-009 用例按新契约断言。合回后全量测试连续两轮也只有 SC-BUILD-PUBLISH-03 一条失败，与反查结论一致。
5. **失败形态说明**：该用例当前的失败是 Playwright expect 失败，TAP 诊断码为 `ERR_TEST_FAILURE`（非 `ERR_ASSERTION`）；分析登记门槛要求有效断言红灯为 `ERR_ASSERTION` 形态，且目标行为已在生产代码实现——登记修订后的用例即为绿灯。两种口径下都不存在「本单新行为的红灯用例」，随 refine done 以 `--no-red-tests` 申报并交人工核对。

## 方案

**不回退产品形态，修订用例等待逻辑适配新契约**。改动范围仅 `scripts/tests/ui/build/build-publish.test.mjs` 的 SC-BUILD-PUBLISH-03 一条用例：

1. 预期 1（检查在途）改为按新契约断言，并按「先断基线再断变化、否定断言前先等可观察条件」的原则排序：先断 `#bldRelCancel` 禁用（过渡态特征之一），再断占位主按钮可见且文案为「发布检查中…」且禁用（确认过渡态已真正呈现，避免否定断言在弹窗未渲染阶段假通过），随后断 `#bldRelGo` 元素数量为 0（新契约的回归护栏），保留「发布主按钮显示『发布中…』」与「`from-build` 请求恰好 1 次」两条原断言。
2. 预期 2（放行后进入待确认）保留原断言不动：`#bldRelGo` 文本「确认发布」、`from-build` 仍 1 次。
3. 用例的方法级注释与「预期 1/2」行内注释同步更新，注明适配依据（BUG-20261215-009 形态变更 + 本单单号），不删任何一条仍成立的验证。

修订后的验收与实测结果（单跑轮次、lint、改动范围核对）见 test-cases.md「执行记录」；预期行为与用例的逐项映射（EXPECT-01/02/03 → SC-01/02/03）也在同一文档。产品界面、i18n 文案、lint 规则、依赖清单均零改动，无 licenses.md（未引入开源库）。

**开源选型（REQ-20260909-015）**：本单为既有用例适配，不引入任何新依赖；无合适开源库可替代的「自研」环节（用例等待逻辑修订）属于测试代码维护，不涉及选型。未使用开源库，不创建 licenses.md。

## 风险与边界

- **不弱化验证**：旧断言「过渡态 `#bldRelGo` 禁用」验证的是「确认不可用」，新断言组合（`#bldRelGo` 数量 0 + 占位按钮禁用）对同一业务事实的验证更严格而非更弱；原预期 2 全部保留。
- **不为过检改装配**：不新增 litenvi 能力、不动夹具（`f_openPublish` 的闸门挂起正是过渡态的可控注入手段）、不改任何 lint 规则或忽略项。
- **检查期间遮罩点击 / ESC 关闭路径未被用例覆盖**：属 BUG-20260928-002 时代的既有保护（`flow.busy` 守护），行为正确且与本单形态变更无关，本单不扩测（核查过程见根因分析第 3 条）；如需为这些路径补用例，建议另行登记，不在本单扩大。
- **回滚边界**：若人工判定应保留旧 DOM 形态（过渡态渲染禁用的 `#bldRelGo`），则应改为在 BUG-20261215-009 条目内重开讨论（会影响其已登记用例），本单不执行该方向。

## 实施记录（开发轮，2026-12-16）

开发轮沿分析轮停放在工作区的修订现场实施并复验，未再改动用例内容（分析轮已把 SC-BUILD-PUBLISH-03 的断言与注释改到新契约，见上文方案；工作区提交 e25992fe1）。开发轮逐条核对了实现与规格的一致性：

- 生产 DOM 契约核对：`scripts/web/build.js` 检查中过渡态页脚为「禁用的 `#bldRelCancel` + 禁用的无 id 占位主按钮（文案「发布检查中…」）」（`renderPublishConfirm` 内 `foot(cancelBtn(true), …)`），确认终态才渲染 `#bldRelGo`「确认发布」——与修订断言逐条一致。
- 断言顺序核对：预期 1 先断取消禁用与占位按钮文案/禁用（确认过渡态已真正呈现），再断 `#bldRelGo` 数量 0，符合「否定断言前先等可观察条件」；预期 2（放行后「确认发布」、请求仍 1 次）逐字保留。
- 开发轮实测（工作区 `/Users/adichou/Documents/src/agent-team-board-worktrees/BUG-20261216-003`，与 test-cases.md 执行记录同命令）：
  - 单跑被测用例 `node --test --test-name-pattern "SC-BUILD-PUBLISH-03" scripts/tests/ui/build/build-publish.test.mjs`：1/1 通过，退出码 0。
  - 全文件回归 3 轮 `node --test scripts/tests/ui/build/build-publish.test.mjs`：每轮 10/10 通过、退出码 0。
  - 与相邻同族文件并行跑一次（连同 BUG-20261215-009 契约用例）：两文件 19/19 通过、退出码 0。
  - `npm run lint`：退出码 0、0 错误 0 警告（结果见 test-report.md）。
- 改动范围：`git diff dev...HEAD` 仅本测试文件的 SC-03 用例（断言与注释）+ 条目文档（README/design/test-cases/ui-demo），无业务源码、无 lint 规则改动；本单未引入开源库，无 licenses.md。
