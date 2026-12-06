# BUG-20261205-002 用例清单

## 用例统计

总数：10 条用例（2026-12-06 AI 测试轮核对）。其中 2 条是分析阶段登记的红灯用例（2026-12-05 在未修复代码上实测红灯，SC-01、SC-02）；另 8 条是 AI 测试轮（QA）对照规格和路径分支补充的用例（SC-03～SC-10，只增不改，既有用例原样保留）。QA 轮实测：9 绿、1 红——红灯是 SC-10（定时任务页签的新建表单草稿会被拉取失败的一拍清空，见该用例说明）；2026-12-06 开发轮修复 SC-10 后本单 10 条用例全部通过（修复与验证记录见 test-report.md）。EXPECT-04 为「不可改变的行为」约束，豁免专用用例（理由见该条目内说明）。全部用例集中在同一文件：`scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs`。

| 预期行为 | 用例编号 | 数量 | 实际文件 / 方法 |
| --- | --- | --- | --- |
| EXPECT-01 轮询不清未保存草稿（含异常与恢复） | SC-01、SC-02、SC-03、SC-04、SC-05、SC-07、SC-08 | 7 | 同上文件 · `test_SC_01_first_poll_keeps_dispatch_draft`、`test_SC_02_failed_cron_poll_keeps_draft`、`test_SC_03_first_poll_keeps_focus`、`test_SC_04_first_poll_keeps_all_config_drafts`、`test_SC_05_empty_tasks_first_poll_keeps_draft`、`test_SC_07_hung_first_poll_keeps_draft`、`test_SC_08_real_cron_change_keeps_dispatch_draft` |
| EXPECT-02 异常与恢复路径同样不清草稿 | SC-02（异常分支并回）、SC-06、SC-10 | 2（SC-02 不重复计） | 同上文件 · `test_SC_02_failed_cron_poll_keeps_draft`（与 EXPECT-01 共用一例，统计只计一次）、`test_SC_06_repeated_failures_keep_draft`、`test_SC_10_cron_form_draft_survives_failed_poll` |
| EXPECT-03 定时任务真实变化仍随轮询更新 | SC-09（原豁免；QA 补了专用用例） | 1 | 同上文件 · `test_SC_09_cron_tab_region_rerender_keeps_controls` |
| EXPECT-04 已保存配置回显与保存动作不变 | 无（豁免） | 0 | — |

**用例影响**：本条为首次分析，无既有用例受本单规格影响。核查范围：任务页轮询与定时任务展示相关用例（`cron-tasks-ui-req-20261030-001`、`cron-stage-view-req-20261204-001`、`cron-stage-run-req-20261204-001`、`cron-stage-marker-req-20261204-001`、`cron-run-trigger-req-20261030-001`）断言的都是「真实数据变化要反映到界面」，与本单「未变化（含首轮不相关数据到达、拉取失败）不得整抽屉重建」不冲突，本单修复不应触碰其断言；派发面板既有用例（`dispatch.test.mjs`、`dispatch-running / dispatch-scheduling / dispatch-timeout / dispatch-model-api` 等）覆盖保存配置、派发状态与执行记录行为，未断言「首轮轮询可重建抽屉」，不受影响。开发修复后上述护栏用例须保持通过（EXPECT-03 的验收面）。

**入口与装配（atb/no-undeclared-entry-in-test）**：文件分区 `ui/tasks`；清单入口为 package.json `bin` 的 `atb`（uiTest.startup `atb serve`），经 `scripts/tests/lib/lite-board.mjs` 的 `i_openBoard` 装配（liteHttp / liteServer / liteChildProcess / liteFs 门面 + liteBrowser 共享页面）；UI 首跳页面 `/?project=/mock/project`。派发（Codex）面板经**会话快照 + 刷新恢复**这一真实入口打开（页签行无派发入口：写入 sessionStorage 快照 `atb.viewstate:<项目根>`（`view:'runs'`、`batchMode:'codex'`）后 `page.reload()`，boot 经 `applyViewSnapshot` 恢复——与「上次会话停在派发面板时按 Cmd+R 刷新」同链路，REQ-20260910-001）。环境边界控制：页面周期定时经 `litenvi-node/lite-browser-timer` 门面接管（刷新后重新 `t_mock`），`i_tickIntervals` 手动推进主轮询，不靠真实睡眠；接口故障经环境 http 门面注入一次 503（传输层，业务代码路径与真实 5xx 一致），不 Mock 自研业务步骤；种子数据只写定时任务配置文件（空闲任务，载荷轮询间逐字稳定），派发面板数据由生产前后端真实拉取。

**红灯说明（2026-12-05 实测留证）**：两例在未修复代码上真实执行失败，退出码 1（2 fail / 0 pass），红灯点均为用户可见草稿被清——`assert.equal(输入框值, '33', …)` 实际 `'60' !== '33'`（ERR_ASSERTION）：首轮定时任务签名无基线（`scripts/web/app.js` 的 `cronTasksSig` 初始空串），首个载荷（成功或失败）必判「有变化」驱动 `f_renderBatchDrawer` 整抽屉重建，`#cxTimeout` 按已保存配置回填。SC-01 红在 `test.mjs` 第 71 行（首轮正常载荷拍），SC-02 红在第 99 行（失败拍）；SC-02 恢复拍的断言随首轮失败未及执行，修复后随全例转绿验证。两例红灯前都断言了时序前提（输入时 `/api/cron-tasks` 请求数为 0），保证红灯归因于首轮观察而非环境抖动。

**运行命令**：

```bash
node --test scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs
npm run lint
```

**AI 测试轮补充说明（2026-12-06）**：SC-03～SC-10 追加在同一测试文件末尾，复用该文件既有的打开面板、输入草稿、推进轮询等私有助手；定时任务页签经「任务」→「定时任务」页签这一真实入口打开。新增助手 `f_waitLedger` 按条件等请求记录进入账本（每轮事件循环复查，5 秒未出现即失败），不用固定睡眠猜时序。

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

#### QA 补充：焦点与多字段草稿

##### SC-03 首轮轮询不丢输入焦点

- 对应预期行为：EXPECT-01（「抽屉未重建（输入焦点不丢）」的焦点面）。
- 前置数据：同 SC-01。
- 入口操作：打开派发面板 → 选中「单项时限」输入框用键盘逐键输入 33 → 打 `data-probe='sc3'` 代号 → 推进一拍主轮询。
- 明确预期：输入框仍为 `'33'`，代号保持，焦点仍在 `#cxTimeout`（`document.activeElement`）。
- 独立观测：Playwright 直读输入框值、`document.activeElement.id`、节点代号。
- 不应发生的变化：输入节点被替换、焦点落到别的元素。
- 实际文件 / 方法：`scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs` · `test_SC_03_first_poll_keeps_focus`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs","method":"test_SC_03_first_poll_keeps_focus"}
```

##### SC-04 首轮轮询保留运行配置区全部未保存草稿

- 对应预期行为：EXPECT-01（README 影响面：时限 / 路径 / 重试次数都没有草稿暂存）。
- 前置数据：同 SC-01。
- 入口操作：打开派发面板 → 单项时限改 33、CLI 路径改 `/mock/codex-cli`、网络重试改 3、勾选「重启后自动继续」，都不保存 → 四个控件各打代号 → 推进两拍主轮询。
- 明确预期：四个控件的值与勾选状态全部保留，四个节点都未被替换。
- 独立观测：Playwright 直读各控件值 / 勾选状态、节点代号。
- 不应发生的变化：任一控件回填已保存配置（60 / 空 / 2 / 未勾选）。
- 实际文件 / 方法：同上文件 · `test_SC_04_first_poll_keeps_all_config_drafts`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs","method":"test_SC_04_first_poll_keeps_all_config_drafts"}
```

##### SC-05 无定时任务时首轮轮询不清草稿

- 对应预期行为：EXPECT-01（空值边界：任务列表为空）。
- 前置数据：不种定时任务（首轮 `/api/cron-tasks` 载荷 `tasks` 为空数组）。
- 入口操作：打开派发面板 → 填 33 不保存、打 `data-probe='sc5'` → 推进两拍主轮询。
- 明确预期：两拍后输入框仍为 `'33'`、代号保持。
- 独立观测：同 SC-01。
- 不应发生的变化：空任务列表的首轮到达触发整抽屉重建。
- 实际文件 / 方法：同上文件 · `test_SC_05_empty_tasks_first_poll_keeps_draft`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs","method":"test_SC_05_empty_tasks_first_poll_keeps_draft"}
```

##### SC-07 首轮定时任务请求挂起时不清草稿

- 对应预期行为：EXPECT-01 / EXPECT-02（慢响应面：请求迟迟不返回）。
- 前置数据：同 SC-01。
- 入口操作：打开派发面板 → 填 33 不保存、打 `data-probe='sc7'` → 经环境 http 门面把首轮 `GET /api/cron-tasks` 挂起（放行后继续真实处理）→ 发起一拍轮询，等请求记录进入账本且未完成 → 断言草稿 → 放行 → 等这一拍结束。
- 明确预期：挂起期间输入框 `'33'`、代号保持；放行后请求以 200 完成，输入框仍 `'33'`、代号保持（首次成功到达不补重建）。
- 独立观测：请求账本（记录 `finished` / `status`）、输入框值、节点代号。
- 不应发生的变化：慢响应期间或放行后整抽屉重建、清草稿。
- 实际文件 / 方法：同上文件 · `test_SC_07_hung_first_poll_keeps_draft`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs","method":"test_SC_07_hung_first_poll_keeps_draft"}
```

##### SC-08 定时任务真实变化时派发面板草稿仍保留

- 对应预期行为：EXPECT-01 与 EXPECT-03 同时成立（真实变化只更新消费它的区域，不波及派发面板）。
- 前置数据：同 SC-01。
- 入口操作：打开派发面板 → 填 33 不保存、打 `data-probe='sc8'` → 推进首轮 → 经真实接口 `PUT /api/cron-tasks/ct-draft-1` 把种子任务停用 → 再推进一拍。
- 明确预期：真实变化这一拍后输入框仍 `'33'`、代号保持。
- 独立观测：接口回包状态码、输入框值、节点代号。
- 不应发生的变化：定时任务数据变化驱动整抽屉重建派发面板。
- 实际文件 / 方法：同上文件 · `test_SC_08_real_cron_change_keeps_dispatch_draft`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs","method":"test_SC_08_real_cron_change_keeps_dispatch_draft"}
```

### EXPECT-02 异常与恢复路径同样不清草稿

定时任务拉取失败时不得整抽屉重建、不得清草稿；故障解除后的下一轮轮询拿到数据时也不得补一次重建。
验收：见 EXPECT-01 异常流程 SC-02（与本条共用同一用例，统计只计一次）；QA 补充 SC-06、SC-10。

##### SC-06 定时任务连续两拍失败后恢复均不清草稿且派发面板无错误提示

- 对应预期行为：EXPECT-02（持续性故障，不是只失败一次；派发面板不出现错误刷屏）。
- 前置数据：同 SC-01。
- 入口操作：打开派发面板 → 填 33 不保存、打 `data-probe='sc6'` → 持续注入 `GET /api/cron-tasks` 503 → 推进两拍（失败拍，第二拍错误签名与第一拍相同）→ 解除故障 → 再推进一拍（恢复拍）。
- 明确预期：两拍失败期间与恢复拍输入框都为 `'33'`、代号保持；派发抽屉内「定时任务读取失败」提示条数与故障前相同（为 0）。
- 独立观测：输入框值、节点代号、抽屉内失败提示条数。
- 不应发生的变化：派发面板出现定时任务错误提示、整抽屉重建、清草稿。
- 实际文件 / 方法：同上文件 · `test_SC_06_repeated_failures_keep_draft`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs","method":"test_SC_06_repeated_failures_keep_draft"}
```

##### SC-10 定时任务页签新建表单草稿不因拉取失败被清空

- 对应预期行为：EXPECT-02（「不得清草稿」在定时任务页签表单上的面；README 影响面写明「其他页签面板里未保存的输入同样受同一机制影响」）。
- 前置数据：同 SC-01。
- 入口操作：点「任务」→「定时任务」页签 → 推进首轮（任务列表已显示）→ 点「新建定时任务」→ 任务名称输入「草稿任务」不保存 → 注入 `GET /api/cron-tasks` 一次 503 → 推进一拍。
- 明确预期：失败拍后定时任务分区出现失败提示，新建表单仍在，任务名称仍是「草稿任务」。
- 独立观测：分区失败提示条数（同时证明故障注入触达）、表单存在、名称输入框值。
- 不应发生的变化：正在填写的表单被关闭或已输入的任务名称被清空。
- QA 轮结果：**红灯**（2026-12-06 实测）：失败提示出现、表单仍在，但任务名称被清成空串——定时任务数据变化时 `f_renderCronPanelRegion` 整体替换 `.cron-panel` 分区，新建 / 编辑表单在分区内，输入框不是状态驱动，替换后按空值重画。属待人工确认的范围问题（见 QA 回执 issue）。
- 修复结果：**绿灯**（2026-12-06 开发轮）：`f_renderCronPanelRegion` 替换分区前先取表单 live 输入值与焦点位置，替换重绑后回填——重绘只反映任务列表与失败提示的变化，不再清掉正在填写的表单草稿；修复后本单 10 条用例全部通过（见 test-report.md）。
- 实际文件 / 方法：同上文件 · `test_SC_10_cron_form_draft_survives_failed_poll`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs","method":"test_SC_10_cron_form_draft_survives_failed_poll"}
```

### EXPECT-03 定时任务真实变化仍随轮询更新（不可改变的行为）

定时任务数据出现真实变化时，对应区域仍随轮询刷新：定时任务页签首次数据到达与任务列表、AI 分析 / AI 开发页签的「定时测试运行中」提示、全局面板定时测试结果区、运行中已用时间就地更新。
验收：修复后既有定时任务用例保持通过。

##### SC-09 定时任务页签首轮到达只重绘分区且启停开关仍可用

- 对应预期行为：EXPECT-03（定时任务页签首次数据到达仍要出数据；分区被就地重绘后交互不能失效）。
- 前置数据：同 SC-01。
- 入口操作：点「任务」→「定时任务」页签 → 给页签行按钮打代号 → 推进首轮 → 点种子任务的启停开关 → 等停用请求进入账本 → 等开关显示为关。
- 明确预期：首轮后任务「夜间全量测试」出现在分区里；页签行按钮代号保持（抽屉未整建）；点开关发出真实 `PUT /api/cron-tasks/ct-draft-1`，开关变为关，配置文件里 `enabled` 为 `false`。
- 独立观测：任务名文本、页签按钮代号、请求账本、开关 `aria-checked`、`runtime/cron/tasks.json` 内容。
- 不应发生的变化：分区重绘后开关点击无响应（事件未重绑）、抽屉整体重建。
- 实际文件 / 方法：同上文件 · `test_SC_09_cron_tab_region_rerender_keeps_controls`。

```code-ref-js
{"path":"scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs","method":"test_SC_09_cron_tab_region_rerender_keeps_controls"}
```

豁免专用用例（保留原说明，本条已另有 SC-09）：这是「行为不变」约束——真实变化要照常反映是现行实现已满足的行为（首轮到达在消费区域内呈现也属现状行为），为它登记的专用用例只可能是绿灯，不属于分析阶段可登记的红灯。护栏由既有用例承担：`cron-tasks-ui-req-20261030-001`（页签首次载入、创建、启停、删除、全局面板结果区）、`cron-stage-view-req-20261204-001`（已用时间就地更新不重建结果区、历史展开与焦点保持）、`cron-stage-run / cron-stage-marker-req-20261204-001`（运行阶段进度）。开发实施时这些用例随 `npm test` 全量回归，不得为过本单两例而删改其断言。

### EXPECT-04 已保存配置的回显与保存动作不变（不可改变的行为）

打开、重建或刷新页面后，「运行配置」区各输入框显示已保存配置值（单项时限默认 60）；「保存配置」的校验、提交与持久化行为不变。
验收：SC-01 / SC-02 已在基线段断言「回显 60」；保存动作行为由既有用例护栏。

豁免专用用例：现状已满足——面板按已保存配置渲染（`dispatchConfiguration` 回填，服务端默认 `timeoutMin` 60），保存链路有既有用例覆盖（`dispatch.test.mjs` 保存配置系列），无可登记的红灯；SC-01 / SC-02 的基线断言（`toHaveValue('60')`）已覆盖回显面，作为该口径的护栏。
