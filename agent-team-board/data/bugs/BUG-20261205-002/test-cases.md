# BUG-20261205-002 用例清单

## 用例统计

总数：2 条红灯用例（本轮分析新登记，2026-12-05 在本工作区对未修复代码实测红灯），覆盖 EXPECT-01（正常流程与异常流程各一条）；EXPECT-02、EXPECT-03、EXPECT-04 为「不可改变的行为」约束（现状已满足），豁免专用用例（理由见各条目内说明）。全部用例集中在同一文件：`scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs`。

| 预期行为 | 用例编号 | 数量 | 实际文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 轮询不清未保存草稿（含异常与恢复） | SC-01、SC-02 | 2 | 同上文件 · `test_SC_01_first_poll_keeps_dispatch_draft`、`test_SC_02_failed_cron_poll_keeps_draft` |
| EXPECT-02 异常与恢复路径同样不清草稿 | SC-02（异常分支并回） | — | 同上文件 · `test_SC_02_failed_cron_poll_keeps_draft`（与 EXPECT-01 共用一例，统计只计一次） |
| EXPECT-03 定时任务真实变化仍随轮询更新 | 无（豁免） | 0 | — |
| EXPECT-04 已保存配置回显与保存动作不变 | 无（豁免） | 0 | — |

**用例影响**：本条为首次分析，无既有用例受本单规格影响。核查范围：任务页轮询与定时任务展示相关用例（`cron-tasks-ui-req-20261030-001`、`cron-stage-view-req-20261204-001`、`cron-stage-run-req-20261204-001`、`cron-stage-marker-req-20261204-001`、`cron-run-trigger-req-20261030-001`）断言的都是「真实数据变化要反映到界面」，与本单「未变化（含首轮不相关数据到达、拉取失败）不得整抽屉重建」不冲突，本单修复不应触碰其断言；派发面板既有用例（`dispatch.test.mjs`、`dispatch-running / dispatch-scheduling / dispatch-timeout / dispatch-model-api` 等）覆盖保存配置、派发状态与执行记录行为，未断言「首轮轮询可重建抽屉」，不受影响。开发修复后上述护栏用例须保持通过（EXPECT-03 的验收面）。

**入口与装配（atb/no-undeclared-entry-in-test）**：文件分区 `ui/tasks`；清单入口为 package.json `bin` 的 `atb`（uiTest.startup `atb serve`），经 `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard` 装配（liteHttp / liteServer / liteChildProcess / liteFs 门面 + liteBrowser 共享页面）；UI 首跳页面 `/?project=/mock/project`。派发（Codex）面板经**会话快照 + 刷新恢复**这一真实入口打开（页签行无派发入口：写入 sessionStorage 快照 `atb.viewstate:<项目根>`（`view:'runs'`、`batchMode:'codex'`）后 `page.reload()`，boot 经 `applyViewSnapshot` 恢复——与「上次会话停在派发面板时按 Cmd+R 刷新」同链路，REQ-20260910-001）。环境边界控制：页面周期定时经 `litenvi-node/lite-browser-timer` 门面接管（刷新后重新 `t_mock`），`i_tickIntervals` 手动推进主轮询，不靠真实睡眠；接口故障经环境 http 门面注入一次 503（传输层，业务代码路径与真实 5xx 一致），不 Mock 自研业务步骤；种子数据只写定时任务配置文件（空闲任务，载荷轮询间逐字稳定），派发面板数据由生产前后端真实拉取。

**红灯说明（2026-12-05 实测留证）**：两例在未修复代码上真实执行失败，退出码 1（2 fail / 0 pass），红灯点均为用户可见草稿被清——`assert.equal(输入框值, '33', …)` 实际 `'60' !== '33'`（ERR_ASSERTION）：首轮定时任务签名无基线（`scripts/web/app.js` 的 `cronTasksSig` 初始空串），首个载荷（成功或失败）必判「有变化」驱动 `f_renderBatchDrawer` 整抽屉重建，`#cxTimeout` 按已保存配置回填。SC-01 红在 `test.mjs` 第 71 行（首轮正常载荷拍），SC-02 红在第 99 行（失败拍）；SC-02 恢复拍的断言随首轮失败未及执行，修复后随全例转绿验证。两例红灯前都断言了时序前提（输入时 `/api/cron-tasks` 请求数为 0），保证红灯归因于首轮观察而非环境抖动。

**运行命令**：

```bash
node --test scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs
npm run lint
```

## 具体用例

### EXPECT-01 轮询不清未保存草稿（含异常与恢复）

派发面板自身数据（派发状态、执行记录、待处理记录）和定时任务载荷都没有真实变化时，主轮询不得整抽屉重建，「单项时限」等未保存输入保持用户输入值、焦点不丢；首轮「签名尚未设值」不得被当作数据变化；定时任务数据首次到达只允许影响消费它的界面区域（EXPECT-03 的区域清单），不得波及派发面板；拉取失败与故障恢复后的首次成功拉取同样不清草稿、不重建。
验收：打开派发面板 → 输入 33（不保存）→ 推进至少两拍轮询（载荷逐字稳定），输入框仍为 33 且输入节点未被重建；失败拍与恢复拍同样保留。

#### 正常流程

##### SC-01 打开派发面板后首轮轮询不清未保存草稿

- 对应预期行为：EXPECT-01 正常流程（并回归 README 复现步骤）。
- 前置数据：种子一条启用的空闲定时任务（`runtime/cron/tasks.json`，cron 极少命中，用例内推进不触发运行）；派发无在途执行（新数据卷）；页面定时已接管，轮询只随手动推进发生。
- 入口操作：会话快照（`view:'runs'` + `batchMode:'codex'`）+ `page.reload()` 恢复打开派发面板 → 等「单项时限」按已保存值 60 回显 → `fill('33')` 不保存 → 给输入节点打 `data-probe='sc1'` 代号 → 手动推进一拍主轮询（首轮定时任务拉取，载荷逐字稳定）→ 再推进一拍。
- 明确预期：首轮拍后输入框仍为 `'33'`，`data-probe` 代号保持（未整抽屉重建）；第二拍（稳定态）后仍为 `'33'`。
- 独立观测：Playwright 定位器直读输入框值（用户可见事实）；`data-probe` 属性在输入节点上直读（重建即丢，节点身份事实）；请求账本 `GET /api/cron-tasks` 计数（首轮拉取发生在输入之后，保证归因）。
- 不应发生的变化：输入节点不被替换；已保存值 60 不被写回输入框；派发面板不闪烁重建。
- 实际文件 / 方法：`scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs` · `test_SC_01_first_poll_keeps_dispatch_draft`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs","method":"test_SC_01_first_poll_keeps_dispatch_draft"}
```

#### 异常流程

##### SC-02 定时任务拉取失败与恢复均不清草稿

- 对应预期行为：EXPECT-01 异常流程（EXPECT-02 的验收面，并回）。
- 前置数据：同 SC-01 装配。
- 入口操作：打开派发面板并回显 60 → `fill('33')` 不保存、打 `data-probe='sc2'` 代号 → 注入 `GET /api/cron-tasks` 一次 503（环境门面，传输层）→ 推进一拍（失败拍）→ 再推进一拍（故障已消费，首次成功拉取）。
- 明确预期：失败拍后输入框仍为 `'33'`、代号保持（失败载荷 `{error:…}` 不得触发整抽屉重建）；恢复拍后仍为 `'33'`、代号保持（首次成功拉取不得补一次重建）。
- 独立观测：同 SC-01 的三个独立观测面；故障消费由 `once` 语义保证（第二拍必为真实成功拉取）。
- 不应发生的变化：派发面板不因定时任务链路失败或恢复而重建、不清草稿、不出现错误刷屏；定时任务失败提示仍归定时任务分区呈现（不在本例断言面内）。
- 实际文件 / 方法：同上文件 · `test_SC_02_failed_cron_poll_keeps_draft`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs","method":"test_SC_02_failed_cron_poll_keeps_draft"}
```

### EXPECT-02 异常与恢复路径同样不清草稿

定时任务拉取失败时不得整抽屉重建、不得清草稿；故障解除后的下一轮轮询拿到数据时也不得补一次重建。
验收：见 EXPECT-01 异常流程 SC-02（与本条共用同一用例，统计只计一次）。

### EXPECT-03 定时任务真实变化仍随轮询更新（不可改变的行为）

定时任务数据出现真实变化时，对应区域仍随轮询刷新：定时任务页签首次数据到达与任务列表、AI 分析 / AI 开发页签的「定时测试运行中」提示、全局面板定时测试结果区、运行中已用时间就地更新。
验收：修复后既有定时任务用例保持通过。

豁免专用用例：这是「行为不变」约束——真实变化要照常反映是现行实现已满足的行为（首轮到达在消费区域内呈现也属现状行为），为它登记的专用用例只可能是绿灯，不属于分析阶段可登记的红灯。护栏由既有用例承担：`cron-tasks-ui-req-20261030-001`（页签首次载入、创建、启停、删除、全局面板结果区）、`cron-stage-view-req-20261204-001`（已用时间就地更新不重建结果区、历史展开与焦点保持）、`cron-stage-run / cron-stage-marker-req-20261204-001`（运行阶段进度）。开发实施时这些用例随 `npm test` 全量回归，不得为过本单两例而删改其断言。

### EXPECT-04 已保存配置的回显与保存动作不变（不可改变的行为）

打开、重建或刷新页面后，「运行配置」区各输入框显示已保存配置值（单项时限默认 60）；「保存配置」的校验、提交与持久化行为不变。
验收：SC-01 / SC-02 已在基线段断言「回显 60」；保存动作行为由既有用例护栏。

豁免专用用例：现状已满足——面板按已保存配置渲染（`dispatchConfiguration` 回填，服务端默认 `timeoutMin` 60），保存链路有既有用例覆盖（`dispatch.test.mjs` 保存配置系列），无可登记的红灯；SC-01 / SC-02 的基线断言（`toHaveValue('60')`）已覆盖回显面，作为该口径的护栏。
