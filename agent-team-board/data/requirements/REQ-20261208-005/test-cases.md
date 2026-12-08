# 测试用例 — REQ-20261208-005 no-undef 迁入 atb-eslint-plugin 并默认开启，lite-browser 提供浏览器能力替身与观察接口，ATB 删除自有配置并修正越界的界面测试

> TDD 流程：分析阶段登记本单新行为的红灯用例并修订受影响的既有用例；页面侧接线（import map、资源服务、复制模块）属开发阶段，接线完成前修订用例的红态是预期。

## 用例统计

**入口与分区**：界面用例在 `scripts/tests/ui/<area>/`（`uiTest.startup = 'atb serve'`，经 `i_openBoard` 首跳 `http://127.0.0.1:{port}/`，共享 helper 链 `i_openBoard → lite-board.mjs（t_open 复用共享浏览器 / lite-server socket）`）；配置守护在 `scripts/tests/config/eslint.config.test.mjs`（真实 import 根 `eslint.config.mjs` 并对字段断言）。测试辅助模块 `scripts/tests/lib/lite-board.mjs`、`browser-signals.mjs` 随本单同步（`t_` 命名、`i_clipboard` 经门面）。

**用例构成**（真实行为用例；无占位）：

| 维度 | 用例 | 数量 | 文件 / 方法 |
| --- | --- | --- | --- |
| SPEC-02 页面复制经门面 + 事件观察（本单新行为，登记时红灯、实现后绿） | SC-FACADE-01～05 | 5 | 4 个新文件（见具体用例），登记时实测 `not ok`、失败信息为首条断言；实现到位后实测全绿（SC-FACADE-03/05 经第二轮修订，见影响表） |
| SPEC-02 页面接线（import map + 同源资源服务，开发阶段新增，写出即绿） | SC-RES-01～03 | 3 | scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs（接线完成后实测 3 例全绿；分析第二轮已复核登记，见影响表） |
| SPEC-01/03/04/05/06/07/08 | 无新增专用红灯（豁免理由见各规格小节）；验证由修订后的既有用例与插件上游用例承接 | — | — |

**新登记红灯实测记录**（登记轮实测为红 = 分析阶段的 TDD 红灯；开发实现到位后，第二轮分析实测全部转绿）：

| 用例 | 文件 | 登记轮实测（红） | lint（--max-warnings 0） | 第二轮实测（绿） |
| --- | --- | --- | --- | --- |
| SC-FACADE-01 / 02 | scripts/tests/ui/requirements/clipboard-facade-req-20261208-005.test.mjs | 两条均 `not ok`，失败信息「页面应能按包名加载 litenvi-node/lite-browser-clipboard.mjs（需要 import map 映射与同源资源服务提供该模块）」（`false !== true` 断言失败，非加载异常） | 0 错 0 警 | 2/2 绿（开发阶段实测；本轮未再修订） |
| SC-FACADE-03 | scripts/tests/ui/requirements/commit-hash-facade-req-20261208-005.test.mjs | `not ok`，同上断言失败 | 0 错 0 警 | 第二轮补「切 confirming 档 + 点提交状态开关」两步真实操作后 1/1 绿 |
| SC-FACADE-04 | scripts/tests/ui/requirements/right-click-events-facade-req-20261208-005.test.mjs | `not ok`，「页面应能按包名加载 litenvi-node/lite-browser-events.mjs…」断言失败 | 0 错 0 警 | 1/1 绿（开发阶段实测；本轮未再修订） |
| SC-FACADE-05 | scripts/tests/ui/tasks/dispatch-prompt-facade-req-20261208-005.test.mjs | `not ok`，clipboard 门面加载断言失败 | 0 错 0 警 | 第二轮把 t_mock 装配挪到最后一次 reload 之后（页面端门面实例随导航复位）后 1/1 绿 |

**用例影响（修订 / 退役 / 已决）**——诊断来源：最终插件代码 + 本单 options 对工作区只读全量 lint 实测 254 条 / 37 文件（口径：按名字出现次数逐条计数；`no-undef` 65、`unknownName` 67、`clipboardFacade` 51、`windowProperty` 43、`syntheticClick` 15、`fetchWrite` 12、`fixedSleep` 1）。逐文件研判与修订如下（执行命令均为 `node --test <文件>`；开发实现到位后的现状见「当前状态」）。

| 用例编号与名称 | 实际文件 / 方法 | 对应规格 | 受影响的输入 / 预期 | 修订动作及原因 | 本轮执行命令 |
| --- | --- | --- | --- | --- | --- |
| SC-REQ-COPY-02 详情复制失败后保留图标并重试 | ui/requirements/detail-copy-icon-req-20261124-003.test.mjs `testDetailCopyIconRetry` | SPEC-02/06 | 预置内容与写入失败注入原在 `evaluate` 里改 `navigator.clipboard` | 预置改 `t_clipboard.t_mock({ text })`、失败改 `t_mock({ writeError })`（页面生产代码经门面写，门面拒绝即触发页面既定 execCommand 降级）；`document.execCommand` 拦截保留（浏览器内置全局合法）；`t.after` 卸载 | `node --test scripts/tests/ui/requirements/detail-copy-icon-req-20261124-003.test.mjs` |
| SC-05 标题行复制失败保留原剪贴板且可重试 | ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs `testCopyFailureAndRetry` | SPEC-02/06 | 同上（5 条 clipboardFacade） | 同上口径 | `node --test scripts/tests/ui/requirements/dev-changes-copy-icon-bug-20261203-002.test.mjs` |
| SC-01 / SC-G1 / SC-03（复制携带条目信息） | ui/requirements/copy-item-info-bug-20261126-009.test.mjs `testCopyCarriesItemInfoAndNote` 等 3 例 | SPEC-02/06 | 预置 + 失败注入（7 条） | 同上门面口径 | `node --test scripts/tests/ui/requirements/copy-item-info-bug-20261126-009.test.mjs` |
| SC-REQ-ROW-* 行内操作 | ui/requirements/req-row-actions.test.mjs | SPEC-02 | 预置内容（1 条） | `t_mock({ text })` + 卸载 | `node --test scripts/tests/ui/requirements/req-row-actions.test.mjs` |
| 测试报告复制读回 | ui/requirements/item-report.test.mjs（L255） | SPEC-02 | `evaluate` 里 `navigator.clipboard.readText()` | 改 `i_clipboard(f)`（门面透传读真实剪贴板） | `node --test scripts/tests/ui/requirements/item-report.test.mjs` |
| 详情测试用例页复制读回 | ui/requirements/req-detail-testcase.test.mjs（L523） | SPEC-02 | 同上 | 同上 | `node --test scripts/tests/ui/requirements/req-detail-testcase.test.mjs` |
| SC-01/02/06 右键讨论菜单 | ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs | SPEC-02/06 | 预置旧内容 + writeText 故障（7 条） | 预置改 `t_mock({ text })`、故障改 `t_mock({ writeError })` + execCommand 拦截保留；随例卸载。第二轮（开发交回）：SC-06 重试前补 `t_unmock()` 回透传（开发实测故障注入无撤销步骤导致重试仍被拒；同 -qa SC-14 口径），用例级清理仍由开例登记的 `t.after` 承担。**实测 6/6 绿** | `node --test scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009.test.mjs` |
| SC-07～15 右键 QA 矩阵 | ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs | SPEC-02/06 | `__qaCtxPrevented` 自装监听（3 条 windowProperty）+ 预置/降级注入（6 条） | 事件观察改 `t_events.t_watch(['contextmenu'])` + `t_calls()`（helper 内登记 `t_unwatch`）；预置/降级改门面 `t_mock`；SC-14「降级成功」在断言前 `t_unmock()` 回透传再读真实剪贴板（门面不接管 execCommand，读到真实剪贴板即注入撤销的证据）；原「hasOwnProperty 撤销检查」随注入方式取消 | `node --test scripts/tests/ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs` |
| BUG-20261206-002 全文件（SC-01～08） | ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs `f_seedClipboard` / `f_breakClipboard` | SPEC-02 | 预置（1 条）；剪贴板失败注入（4 条，插件修裸 `page` 形参盲区后新露出） | 预置改 `t_mock({ text })`、失败注入改 `t_mock({ writeError })`（均随例卸载，删除页面侧恢复句柄）；SC-03/SC-07 结构随之简化 | `node --test scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs` |
| 词典登记完整性 + 引擎往返（迁出界面测试，REQ-20261208-005 决定三） | **新文件** ui/site/i18n-dict-node-req-20261208-005.test.mjs 4 例（全绿）+ 辅助 scripts/tests/lib/i18n-page-script.mjs | SPEC-06（决定三） | `window.ATBI18N` 词典审计与 translateTree 往返矩阵原在界面测试里驱动（test-loop-panel 8.8 预期 5、site-i18n SC-09/10/11） | 数据层检查移出界面测试：新 Node 层数据用例直接加载页面 i18n 层（scripts/web/i18n.js 有显式 Node 契约：只挂 globalThis.ATBI18N、跳过 DOM），词条清单与往返组合逐条对应；引擎用例以最小节点对象驱动真实 translateTree。原界面文件删除对应 evaluate 断言（标注「断言迁至该文件不是删除」），保留可见结果类断言。**迁入用例实测 4 例全绿；8.8 与 site-i18n 保留用例实测绿** | `node --test scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs` |
| BUG-20261206-003 三例的预置 | ui/tasks/copy-test-prompt-bug-20261206-003.test.mjs `f_seedClipboard` | SPEC-02 | 同上 | 同上（4 个调用点） | `node --test scripts/tests/ui/tasks/copy-test-prompt-bug-20261206-003.test.mjs` |
| SC-CONFIRM-COPY-03 | ui/tasks/confirm-copy-questions-req-20261128-002.test.mjs | SPEC-02 | 预置 + 双通道失败（1 条） | `f_breakClipboard` 保留 execCommand 拦截、writeText 改 `t_mock({ writeError })`；重试前 `t_unmock` 回透传 | `node --test scripts/tests/ui/tasks/confirm-copy-questions-req-20261128-002.test.mjs` |
| SC-CONFIRM-31 切项目隔离 | ui/tasks/confirm-project-isolation.test.mjs | SPEC-02 | 预置基线（1 条） | `t_mock({ text })` + 卸载 | `node --test scripts/tests/ui/tasks/confirm-project-isolation.test.mjs` |
| SC-GT-04 定时结果复制被拒 | ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs（L300） | SPEC-02 | `writeText` 替换为抛错（1 条） | `t_mock({ writeError })` + 卸载；手动复制框断言不变 | `node --test scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs` |
| SC-REQ-TASK-07 快捷创建复制失败 | ui/requirements/requirements-tasks.test.mjs | SPEC-02 | `savedTaskWrite` 替换（5 条） | `t_mock({ writeError })`，finally 与 `t.after` 卸载 | `node --test scripts/tests/ui/requirements/requirements-tasks.test.mjs` |
| SC-TASK-18 会话导航等待复制 | ui/tasks/tasks.test.mjs `test_SC_TASK_18_…` | SPEC-02 | `taskClipboardBoundary` 自建挂起闸门（11 条） | `t_mock({ writeWait: true })` + `t_pendingWrites()` / `t_releaseWrites()`；在途计数读 `t_calls()`；finally 卸载 | `node --test scripts/tests/ui/tasks/tasks.test.mjs` |
| SC-BUILD-ANSWER-10 会话复制先行 | ui/build/build-answer.test.mjs `test_SC_BUILD_ANSWER_10_…` | SPEC-02 | addInitScript 替换 `navigator.clipboard` + `window.clipboardBoundary`（2 条） | `t_mock({ writeWait: true })` + `t_calls()` / `t_pendingWrites()` / `t_releaseWrites()`；删 addInitScript 与带参重载 | `node --test scripts/tests/ui/build/build-answer.test.mjs` |
| SC-CONFIRM-16/22/24 | ui/tasks/confirms.test.mjs | SPEC-02 | `__realWriteText` 替换、预置、`__bugMsgEl` 节点身份（9 条） | 16：`t_mock({ writeError })` + 卸载；22：`t_mock({ text })`；24：节点身份改 ElementHandle 前后对比（`elementHandle()` + `evaluateHandle` + Node 侧 `a === b`），不再挂 window 对象 | `node --test scripts/tests/ui/tasks/confirms.test.mjs` |
| 摘要区复制 + 生成中不刷新 | ui/requirements/retire-batch-settings-req-20261124-004.test.mjs | SPEC-02/06 | 预置 sentinel（1 条）+ `__atbSummaryMarker`（2 条） | 预置改 `t_mock({ text })`；「不刷新页面」改 Node 侧 `page.on('load')` 监听断言未触发 | `node --test scripts/tests/ui/requirements/retire-batch-settings-req-20261124-004.test.mjs` |
| SC-09/SC-10 反馈渠道（诊断清单外，规格覆盖） | ui/requirements/feedback-channel-req-20261126-002.test.mjs `f_seedClipboard` / `f_breakClipboard` | SPEC-02 | helper 以裸 `page` 形参写 `navigator.clipboard`（原规则盲区，插件已修复识别） | 与其他文件同口径门面化 | `node --test scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs` |
| SC-REQ-TABSROW-07 渲染矩阵 | ui/requirements/drawer-tabs-row.test.mjs（21 条：unknownName 10 + no-undef 10 + syntheticClick 2 + windowProperty 1） | SPEC-06 | evaluate 内改 `state.drawer.item`、调 `f_renderDrawer`、改 `DOC_LABEL`、程序化点击 | 「未知状态占位」改真实播种词典外未知状态 Bug（经父需求抽屉「下属 Bug」data-goto 链接打开——未知状态条目不进任何档位列表，这是该形态唯一的真实用户路径）；「文档页签激活态」改真实点击断言；「空条目守卫」「词典缺键回退」为纯内部容错分支（真实操作不可达，见下方不覆盖说明），原断言意图保留在用例注释。第二轮（开发交回）：「上一条」按钮 `aria-disabled="true"` 在 Playwright 1.64 下不可点（可操作性检查视其为未启用，第一轮「locator 可真实点击」判断有误）——改用页面声明的真实键盘路径 `keyboard.press('ArrowLeft')`（按钮 aria-keyshortcuts="ArrowLeft"，全局键盘处理对边界条目不循环）+「停留在首条」断言，同一「已在第一条时试图上一条」用户场景。**第二轮实测 7/7 绿** | `node --test scripts/tests/ui/requirements/drawer-tabs-row.test.mjs` |
| SC-DEMO-TAB-06 + COV-DEMO-TAB-01 | ui/requirements/req-ui-demo-embed-tab.test.mjs（111 条） | SPEC-06 | evaluate 调 `f_applicationActions().items.refreshDrawer()`、改 `state.*`、`window.ATBActions`、`window.fetch` 替换、`#docView.remove()` | SC-06 删文件后改「关抽屉 + 重开」（真实用户操作）；COV：删纯函数矩阵与挂载点缺位/守卫早退（真实操作不可达，注释说明）；迟到回调保留「切页签」「关抽屉」两个真实竞态（预检响应闸门挂起 + 真实点击）；网络异常改 `context.setOffline(true)` 真实离线；详情刷新一律改「fs 变更 + `i_tickIntervals()` 推进一轮轮询」（轮询是 refreshDrawer 的生产入口；`timerMock: true` gate 化）；失败原因双形态、自然页签矩阵保留。第二轮（开发交回）：「文档缺席回落」两期望补齐签名变化——仅删文档不改 /api/board 签名（docs 不进看板载荷，签名不变则轮询剪枝、抽屉不刷新），删/恢复文档的同一轮各补一处状态文件变更让签名真实变化（仍验证同一回落分支），并删去「详情读取失败关闭抽屉」后多余的关闭点击。**第二轮实测 8/8 绿** | `node --test scripts/tests/ui/requirements/req-ui-demo-embed-tab.test.mjs` |
| SC-07 首轮挂起不清草稿 | ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs（2 条） | SPEC-02/06 | `window.__atbQaTick` 存 tick Promise | 改 Node 侧 `const tick = f.environment.timers.i_tickIntervals()`（发起不等待），放行后 `await tick` | `node --test scripts/tests/ui/tasks/dispatch-draft-poll-rebuild-bug-20261205-002.test.mjs` |
| SC-25 / SC-39 | ui/tasks/loop-panel-req-20261201-012.test.mjs（10 条） | SPEC-06 | evaluate 发 POST `/api/batch/create` + `__atbSc39Seen/Observer` MutationObserver | POST 改 `f.environment.http.request`（loopback 直调服务端兜底契约）；瞬态「已复制」改测试进程 `expect.poll` 高频轮询按钮文字（等可观察信号，不挂页面观察器、不睡眠）。第二轮（开发交回）：直调面 JSON 回包只给 `json` 字段——SC-25 的错误文案断言从 `resp.text` 改 `resp.json.error`（原文不放宽）。**第二轮实测 SC-25 绿** | `node --test scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs` |
| W2 i18n 接线 | ui/i18n/i18n-wiring.test.mjs（1 条） | SPEC-06 | 读 `window.ATBI18N` 类型 | 改断言用户可见结果：点 `#btnLang` 后按钮转「中」、档位词条离中文化（翻译层接线的可见证据） | `node --test scripts/tests/ui/i18n/i18n-wiring.test.mjs` |
| 看板轮询在途保护两例 | ui/tasks/board-poll-inflight-bug-20261202-003.test.mjs（1 条 fixedSleep） | SPEC-06 | `waitForTimeout` 真实睡眠 6.5/10.5 秒猜节拍 | `timerMock: true` gate 化 + `i_tickIntervals()` 逐轮推进（轮询注册进门面是生产路径）；「挂起期间不再增加」在 gate 推进后断言账本不变；节拍断言改为「每轮推进恰一次列表请求」。第二轮（开发交回）：放行后先 `await inFlightTick` 等挂起轮次落定（未落定就推进会被在途守卫跳过），再补一次推进使恢复轮询真实发生，然后断言——两例均按 gate 契约补齐。**第二轮实测 2/2 绿** | `node --test scripts/tests/ui/tasks/board-poll-inflight-bug-20261202-003.test.mjs` |
| SC-NPM-09 双击确认 | ui/build/publish-npm-req-20261127-003.test.mjs（2 条） | SPEC-06 | evaluate 内 `go.click(); go.click()` | 改 `locator.dblclick()`（真实用户连击；两击都落在守卫生效窗口，幂等断言不变） | `node --test scripts/tests/ui/build/publish-npm-req-20261127-003.test.mjs` |
| SC-26 解除接口服务端拒绝 | ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs（1 条） | SPEC-06 | evaluate 发 POST | 改 `f.environment.http.request`（同一真实 socket）。第二轮（开发交回）：直调面 JSON 回包只给 `json` 字段——拒绝原因断言从 `JSON.parse(res.text)` 改 `res.json.error`（原文不放宽）。**第二轮实测 SC-26 绿** | `node --test scripts/tests/ui/requirements/worktree-cleanup-release-bug-20261204-004.test.mjs` |
| SC-API-06/07 接口兜底 | ui/build/build-api-docs-req-20261201-006.test.mjs（2 条） | SPEC-06 | evaluate 发 POST | 改 `f.environment.http.request`；回包断言 `.body` → `.json`（账本直调面回包形状） | `node --test scripts/tests/ui/build/build-api-docs-req-20261201-006.test.mjs` |
| SC-GUIDE-06/07 保留名兜底 | ui/build/build-guide-doc-req-20261201-008.test.mjs（2 条） | SPEC-06 | 同上 | 同上 | `node --test scripts/tests/ui/build/build-guide-doc-req-20261201-008.test.mjs` |
| SC-SKC 系列接口兜底 | ui/build/build-skills-doc-req-20261201-007.test.mjs（4 条） | SPEC-06 | 同上 | 同上 | `node --test scripts/tests/ui/build/build-skills-doc-req-20261201-007.test.mjs` |
| 全量测试重复启动兜底 | ui/build/main-full-test-req-20261201-009.test.mjs（1 条） | SPEC-06 | evaluate 重发首笔 start 请求 | 改 `f.environment.http.request('POST', path?project=…, body)`；拒绝断言改状态码 + error 文案 | `node --test scripts/tests/ui/build/main-full-test-req-20261201-009.test.mjs` |
| SC-CONFIRM-12 重复提交幂等 / 重复核验幂等 | bin/tasks/confirm-multi-instance.test.mjs | SPEC-06 | evaluate 发 POST continue/verify（闭环后面板入口收口，服务端幂等防线） | 改经页面同源的 Playwright 请求通道（`f.page.request.post`，与浏览器同一 socket 与服务端上下文，接口请求照常入观测账本）直连真实服务端验证；幂等断言不变。**实测全文件 13 例全绿** | `node --test scripts/tests/bin/tasks/confirm-multi-instance.test.mjs` |
| 归属互斥 5 例（存活匹配 / 探测不可用 / 已退出恢复 / pid 复用 / legacy 保守拒绝） | bin/tasks/confirm-multi-instance.test.mjs 同文件 5 例 | SPEC-06（REQ-20261208-005 决定一） | 在页面互斥禁用态对 `#confirmContinueBtn` 做 `dispatchEvent` 强点（9 条 syntheticClick 中 5 条） | **拆两半**：真实用户无法点击禁用按钮——页面防线改 locator 断言 `toBeDisabled`；服务端防线改 `f.page.request.post` 直连真实服务端：409 互斥（状态码 + 「确认任务运行中」文案 + 记录 waiting + 任务原样 + ps 探测账本）或恢复接管 200 accepted（恢复中断事件、新任务闭环、补交入 Git 等原断言逐条保留；请求体携带记录指纹，与面板按钮同载荷）。删除强点动作与「面板呈现确认失败」断言（该呈现依赖强点渲染） | 同上（13 例全绿） |
| SC-16 在途重试 busy 门控（SC-DISPATCH-10，第二轮再修订） | ui/tasks/dispatch.test.mjs | SPEC-06（决定一） | busy 禁用态 `dispatchEvent` 强点 + 「页面不产生第二请求」断言 | 删强点；故障改 response 阶段（重试真实受理后回包挂起），服务端防线改 `f.page.request.post` 直连重复请求：`ok:false` + 拒绝文案取「两种合法拒绝之一」（执行在途 → 「当前有执行进行中」；执行已收尾且派生更新执行记录 → M13 「已有更新的执行记录」——按到达时序出现其一，触发条件已写入用例注释）+ 运行记录数不变。**第二轮实测绿（连跑两次稳定）** | `node --test scripts/tests/ui/tasks/dispatch.test.mjs` |
| SC-REQ-BATCH-08 批量接受在途禁止重复 | ui/requirements/requirements-batch.test.mjs | SPEC-06（决定一） | 同上形态（`dispatchEvent` 强点） | 删强点；故障改 response 阶段（接受真实受理后回包挂起，条目已落 accepted）；页面侧 `toBeDisabled` + 账本恰 1 条；服务端防线 `f.page.request.post` 重复接受 → 403「网页端不允许 accepted → accepted」+ 状态不被二次改写。**实测绿** | `node --test scripts/tests/ui/requirements/requirements-batch.test.mjs` |
| 审核处理中不重复触发 | ui/build/build-review-approve-busy-bug-20261207-008.test.mjs | SPEC-06（决定一） | busy 禁用态 `dispatchEvent` 强点 | 删强点；页面侧 `toBeDisabled` + 账本恰 1 条（原断言保留）；服务端防线：同一内容重复审核经 `f.page.request.post` 直连 → 200 幂等、审核留痕每文件仍一条且 hash 不变。**实测绿** | `node --test scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs` |
| busy 中三关闭入口 | ui/tasks/confirms.test.mjs（busy 段） | SPEC-06（决定一） | busy 禁用态 `dispatchEvent` 强点 | 删强点；页面侧 `toBeDisabled` + 账本恰 1 条；三个在途继续请求放行后服务端防线验证：仅首见受理——任务账本恰 1 条、确认事件恰 1 次、任务闭环 done。**实测绿** | `node --test scripts/tests/ui/tasks/confirms.test.mjs` |
| REQ-20261203-002 配置面用例 | config/eslint.config.test.mjs | SPEC-07/05 | 见下方退役与修订明细 | SC-1.2、SC-1.3 整条退役；SC-2.1、SC-2.2、SC-3.2 去全仓扫描；SC-4.1、SC-4.2 改工厂口径；SC-1.4、SC-2.3 分片查找改生效配置口径；SC-3.4 裸名边界修正；全文件实测 0.9 秒 | `node --test scripts/tests/config/eslint.config.test.mjs` |

**开发阶段测试代码改动（分析第二轮逐 diff 复核确认，均为缺陷修复或 SPEC-08 承接，不动断言）**：

| 改动 | 文件 | 复核结论 | 依据 |
| --- | --- | --- | --- |
| 周期 gate 按例清理在「当前文档无 import map」时跳过驱动 | scripts/tests/lib/lite-board.mjs | **合规**。依据成立：页面端门面实例随导航销毁（lite-browser-clipboard.mjs 契约明示「页面导航得到新的模块实例」），共享页被导航离看板壳后无实例可卸载，强驱动只会报「解析不到模块」；不会掩盖真漏清——页面仍在看板壳时照常驱动卸载，导航本身已使一切页面端状态复位（新实例未装配）。三文件（browser-timer、board-confirm-ledger、confirms-legacy-cache）由红转绿为旁证 | diff 逐行读 + litenvi 契约 |
| `f_breakClipboard` 保留当前预置内容再注入 writeError | ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs | **合规**。修复属实且必要：重复 `t_mock` 是全新内存剪贴板（不继承预置），原实现会把「预置内容仍在、写入失败」的断言打成红；修复为先读当前内存内容连同 writeError 注入（未装配时裸注入），断言未削弱 | diff 逐行读 + 开发实测 8/8 绿 |
| `f_watchDefaultPrevented` 读取改「读即清账」（t_calls 后 t_reset） | ui/requirements/doc-ctx-menu-bug-20261204-009-qa.test.mjs | **合规**。修复对齐原 `window.__qaCtxPrevented.splice(0)` 的读即清语义：同例多段右键的逐段断言不再把前段事件串进后段账本；断言本身未削弱 | diff 逐行读 + 开发实测 10/10 绿 |
| lite-browser 旧接口名改 `t_` | bin/tasks/serve-beta-mode-req-20261206-002.test.mjs、bin/tasks/service-lifecycle.test.mjs | **合规，属第一轮修订清单遗漏**：两文件不经 lite-board、直接 import lite-browser 用旧名 `open/page/close`（SPEC-08 明示无别名），首例必 TypeError。机械改名 `t_open/t_page/t_close`，无断言变化 | diff 逐行读 + 开发实测 7/7、2/2 绿 |
| 新增资源服务用例 3 条（SC-RES-01～03） | ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs | **合规并确认登记**：真实 atb serve + 看板首页入口；回源逐字节一致、JS MIME、no-store 账本核对；白名单 404/穿越 404/POST 405；缺失 500 按模块可定位文案 + 恢复回源。3 个 code-ref 块能解析到唯一具名用例（登记轮已存在，本轮不触碰）。**实测 3/3 绿** | 读全文件 + 开发实测 |

**退役与修订明细（REQ-20261203-002 已确认用例，SPEC-07 修订依据）**：

- **SC-1.2 全仓 lint 无错误无警告、SC-1.3 npm test 经 pretest 先过 lint 门面：整条退役。** 规格依据：SPEC-07——全仓结论由 `npm test` 的前置 lint（`npm run lint`，同一引擎同一配置）保证，每天定时测试把 lint 单列为一个阶段；用例内重复扫描不产生新结论。替代验证：`npm run lint` 退出码 + 修订后的生效配置守护用例（SC-4.1/SC-4.2，护栏不登记红灯）。
- **SC-2.1 浏览器全局不误报**：去掉「全仓扫描 scripts/web 零诊断」段，保留 lintText 探针 + 生效配置断言；新增「浏览器目录不混 Node 全局（process 应报未定义）」——登记时为红（根配置自有分片未删），SPEC-05 收敛后已转绿（实测 14/14）。
- **SC-2.2 Node 全局不误报**：去掉全仓扫描段；分片块查找改为 `calculateConfigForFile` 生效配置口径（自有 scripts/lib 分片删除后按此口径仍成立）。
- **SC-3.2 全源码扫描**：去掉全仓扫描段，保留「两个清理文件 lintFiles 零诊断」（便宜、且直接针对本单清理对象）；全仓结论归前置 lint。
- **SC-4.1 / SC-4.2**：断言口径从「本仓库配置含 no-undef 分片块」改为「**插件工厂给出的生效配置里 `no-undef` 为 error**」；SC-4.1 另断言「根配置产出与同选项工厂产出深度一致（自有分片与页面内部名字声明全部删除）」——登记时为红（自有三段还在），SPEC-05 收敛后已转绿。SC-4.1 同时是 SPEC-05 要求保留的生效配置守护用例（护栏，不登记红灯）。
- **SC-1.4**：探针部分保留；`hooks/**` 分片块查找改 `calculateConfigForFile('hooks/state-guard.mjs')` 生效配置口径（自有分片删除后 hooks 由工厂基线覆盖）。
- **SC-2.3**：探针保留；补采样全局查找改生效配置口径。
- **SC-3.4**：检索收紧为「不带访问级别前缀的裸名」——BUG-20261208-003 在 `scripts/lib/build-git.mjs` 新引入的文件私有函数 `f_showFile` 与 REQ-20261203-002 移除的悬空全局 `showFile` 同名不同物（前者已定义且使用，非死链），按名字边界区分，不放松「死链名字零残留」的原意图。
- BUG-20261117-001、BUG-20261127-006 两例不受影响，未改动。

**当前状态（实现到位后，2026-12-08 第二轮分析末实测）**：

1. **全部转绿**：开发阶段已完成 lint 配置收敛、import map 与资源服务接线、页面复制能力移入 `scripts/web/actions/clipboard.mjs` 经门面写剪贴板——第一轮登记的 TDD 红灯（SC-FACADE-01～05）与所有经门面的既有用例均已转绿；`config/eslint.config.test.mjs` 的 SC-2.1 与 SC-4.1 也随 SPEC-05 收敛转绿（实测 14/14）。
2. **交回分析的 9 条已修订并实测绿**（第二轮分析，逐条见影响表「第二轮」标注与 design.md「第二轮分析」节）：SC-FACADE-03（补切档 + 展开提交状态两步真实操作）、SC-FACADE-05（t_mock 挪到最后一次 reload 之后——页面端门面实例随导航复位）、doc-ctx-menu SC-06（重试前 `t_unmock()` 回透传）、drawer-tabs-row SC-07（aria-disabled 按钮改真实键盘 ← 路径）、COV-DEMO-TAB-01 两期望（删/恢复文档的同一轮补状态文件变更让轮询签名真实变化）、board-poll-inflight 两例（放行后先等挂起轮次落定再补推进）、loop-panel SC-25 与 worktree SC-26（直调面 JSON 回包只给 `json`，错误文案断言改 `json.error` 原文）、dispatch SC-DISPATCH-10（拒绝文案改「两种合法拒绝之一」白名单，触发条件写入注释，不产生第二次执行的断言保留）。
3. **与本单无关的既有失败**（开发阶段在停车提交基线上逐例分诊，见 design.md 实施记录）：`build-edit` SC-BUILD-EDIT-10、`build-time` SC-BUILD-TIME-01、`analysis-test-result` SC-01/02/03、`rail-actions` SC-09、`search-panel` SP-05、`site-i18n` SC-BUG-004-08（两树同红，跨条目/既有问题，不在本单范围）；`bin/test/test-next-specified-branches` 全量偶发挂死（单跑 9/0 绿，与本单无关）。

**未覆盖范围（不单独要求界面覆盖的纯内部分支，原断言意图保留在用例注释）**：

- `f_renderDrawer` 空条目守卫（只在「条目 A 后台轮询在条目 B 未加载完时触发重渲染」的时序窗口走到；读取失败页面会提示并关抽屉）；`DOC_LABEL` 缺键回退（drawerDocTabs 只产出词典内固定页签名）；`f_activateDrawerTab` 挂载点缺位短路；`loadUiDemoFrame` 并发 seq / item 空 / 无演示 / 非演示页签守卫早退；`refreshDrawer` 切项目复核、空抽屉早退、三态视图挂载点缺位早退（req-ui-demo-embed-tab、drawer-tabs-row 注释内逐条说明）。真实用户操作无法把页面内部状态改写到这些分支的前置形态；按 SPEC-06 不改页面内部状态、不给页面新增对外接口。
- 网络层「连接被重置」类真失败（fetch reject）已用 `context.setOffline(true)` 真实离线覆盖于 COV-DEMO-TAB-01。

**原待人工确认项——所有者已裁决并落实（2026-12-08 第二轮）**：

1. **在途/busy 禁用期「程序化强点」5 文件 9 处 → 已决 (a) 并落实**：`dispatch.test.mjs`、`requirements-batch.test.mjs`、`build-review-approve-busy-bug-20261207-008.test.mjs`、`confirms.test.mjs`、`confirm-multi-instance.test.mjs` 全部改为「真实用户无法点击禁用按钮——页面防线用禁用态断言验证（`toBeDisabled`），服务端防线（互斥 409 / 幂等 / 不重复执行）经页面同源的 Playwright 请求通道（`f.page.request.post`）直连真实服务端验证」，页面不发第二个请求的原断言保留；各例的修订明细与实测结果见影响表。通道说明：初版用 `f.environment.http.request`（lite-http 直调面）实测发现其绕过 socket 观测账本与服务端命令世界（确认互斥误判），已全部换成与浏览器同一 socket、同一服务端上下文的 `f.page.request.post`，接口请求照常入观测账本。
2. **boardPerf → 已决（登记为只读观察出口，页面不改）**：插件新增「页面有意公开的只读诊断对象」登记通道并登记 `window.boardPerf`；该用例的观测方式不改，已核对全部用法均为只读（`.length` / `.at(-1)` / `.map`，无赋值无 push，登记后不会被 observationMutation 拦）。相关 5 条 `windowProperty` 诊断由插件登记后消除。
3. **ATBI18N → 已决（移出界面测试，Node 侧直接核对数据，页面不改）**：查证 `scripts/web/i18n.js` 具显式 Node 契约（导入只挂 `globalThis.ATBI18N`、`f_init` 由 `typeof document` 守卫跳过 DOM 接线，文件头注释自述「同时作为 ESM 被引入（Node 下只暴露 globalThis.ATBI18N）」），可直接加载、无需改页面。词典审计与引擎往返矩阵迁至新文件 `scripts/tests/ui/site/i18n-dict-node-req-20261208-005.test.mjs`（4 例，实测全绿），原界面文件删除对应 evaluate 断言并标注「断言迁至该文件不是删除」，保留可见结果类断言。分区说明：页面 i18n 层不是登记配置、本包无 exports 面，迁移用例按分区规则落在 ui 分区（每例仍经 atb serve 启动进首页），数据访问全部在 Node 侧。
4. **插件缺口三项（入口核验 `t_page/t_context`、裸 `page` 形参盲区、lifecycle 归账）→ 已交插件子 Agent 修复并已落地**：本轮全量 lint 复测 `search-api` 误报与裸 `page` 形参漏报均已消除（busy-round 的 `f_breakClipboard` 因盲区修复而新露出，已按同口径门面化）。

**修订后剩余诊断：0**（探针配置全量复测 `scripts/tests/**/*.test.mjs` 与 `scripts/tests/lib/*.mjs`，2026-12-08 第二轮末实测）。

## 具体用例

### SPEC-01 插件默认开启 no-undef 与环境全局声明

**豁免专用用例：** 主体行为在 `atb-eslint-plugin` 仓库由它自己的用例验证；ATB 侧「通过依赖可见的黑盒验证」（工厂对本项目生效配置的检查）由修订后的 SC-2.x / SC-4.x 守护用例承接（护栏用例按登记门槛不登记红灯；其当前 2 条红灯是 SPEC-05 未收敛所致，收敛后转绿）。插件自举零报错由插件仓库自检保证。

### SPEC-02 lite-browser 浏览器能力替身与观察接口

#### 正常流程

##### SC-02 页面复制经剪贴板门面且观察接口可读（四个真实入口 + 右键事件观察）

页面生产代码确实经门面写剪贴板，同时证明页面能按包名加载页面端模块（import map + 资源服务接线）。每例以「页面能否加载门面模块」的可断言布尔值开头——当前为假，红灯落在断言上；接线后整例转绿。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/clipboard-facade-req-20261208-005.test.mjs",
  "method": "test_SC_FACADE_01_复制条目编号经剪贴板门面且观察接口可读"
}
```

前置：一条 submitted 需求（`i_item` 播种）。入口操作：打开详情点「复制单号」按钮。预期：`t_clipboard.t_calls()` 恰一条 `writeText` 且文本为完整单号；`t_readText()` 读到同一单号。清理：`t.after` 卸载内存剪贴板。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/clipboard-facade-req-20261208-005.test.mjs",
  "method": "test_SC_FACADE_02_通用文本复制经剪贴板门面"
}
```

前置：空看板。入口操作：反馈面板填标题点「复制反馈信息」。预期：`t_calls` 恰一条 `writeText`、内容含标题；toast「已复制」。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/commit-hash-facade-req-20261208-005.test.mjs",
  "method": "test_SC_FACADE_03_复制完整提交号经剪贴板门面"
}
```

前置：内存 Git 里一笔主题含条目编号的真实提交。入口操作：详情内双击提交号短号。预期：`t_calls` 恰一条 `writeText` 且文本为元素携带的完整 40 位 hash；`t_readText()` 读回同一 hash。

```code-ref-js
{
  "path": "scripts/tests/ui/tasks/dispatch-prompt-facade-req-20261208-005.test.mjs",
  "method": "test_SC_FACADE_05_调度提示词复制经剪贴板门面"
}
```

前置：已接受需求 + 宿主检测种子；创建分析任务并经模拟 Agent 领取进入运行态。入口操作：点「去新建 Zcode 会话」。预期：`t_calls` 恰一条 `writeText`、内容含「实时取单」与项目根；toast 指向 Zcode。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/right-click-events-facade-req-20261208-005.test.mjs",
  "method": "test_SC_FACADE_04_右键_defaultPrevented_经事件观察门面"
}
```

前置：一条 submitted 需求。入口操作：说明页签描述段落上真实右键（`click({ button: 'right' })`）。预期：自定义「💬 讨论」菜单弹出；`t_events.t_calls()` 恰一条 `contextmenu` 且 `defaultPrevented` 为 true。清理：`t.after` 停观察清账本。

#### 异常流程

「复制失败保留原内容」「写入挂起只写一次」等异常与竞态行为由被修订的既有用例承接（见影响表：detail-copy-icon、copy-item-info SC-03、confirms SC-CONFIRM-16、tasks SC-TASK-18、build-answer SC-BUILD-ANSWER-10 等），不重复登记为新用例。

##### SC-RES-01 页面按包名加载剪贴板与事件观察门面且资源原样回源

页面接线的正面黑盒：看板页按包名动态导入两个页面端模块成功（import map 映射 + 资源服务按白名单回源），资源响应是依赖包内文件的完整源码、JavaScript MIME 且 no-store（观测账本核对缓存头）。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs",
  "method": "test_SC_RES_01_页面按包名加载剪贴板与事件观察门面且资源原样回源"
}
```

##### SC-RES-02 资源白名单不暴露表外依赖且模块地址不接受写请求

非白名单 /vendor 路径（依赖目录、package.json、lite-fs/lite-http、目录穿越形态）一律 404；模块地址 POST 返回 405。沿用定时器模块既有白名单与安全约束。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs",
  "method": "test_SC_RES_02_资源白名单不暴露表外依赖且模块地址不接受写请求"
}
```

##### SC-RES-03 模块缺失返回可诊断服务错误且恢复后原样回源

依赖缺失形态（lite-fs 换成不含依赖模块的内存卷，定时器模块写回卷内以保住共享页清理配对）返回 500，文案按模块可定位且不泄露磁盘路径；依赖恢复后 200 且内容完整。

```code-ref-js
{
  "path": "scripts/tests/ui/requirements/browser-vendor-resource-req-20261208-005.test.mjs",
  "method": "test_SC_RES_03_模块缺失返回可诊断服务错误且恢复后原样回源"
}
```

**豁免专用用例：** `t_timer` 驱动（`browser-signals` 改 `t_timer.*`）由既有 timerMock 用例（board-poll-inflight、dispatch-draft 等）承接；「每例清理」由插件的 `no-uncleanup-injection-in-test` 配对检查强制（本轮已修订文件的 lint 0 错 0 警即其证据），不单独立用例。

### SPEC-03 观察接口登记进 no-observation-data-write-in-test

**豁免专用用例：** 规则登记本身在插件仓库用例验证。ATB 侧黑盒：SC-02 各用例读取 `t_clipboard.t_calls()` / `t_events.t_calls()`（登记后属合法观察读取，修订后文件 lint 0 错 0 警即证明读取放行），不另立用例。

### SPEC-04 page.evaluate 不得越界

**豁免专用用例：** 规则判定在插件仓库由它的 valid/invalid 用例验证；ATB 侧的验证载体就是本轮修订本身——30+ 个测试文件在「工厂 + 本单 options」下从 254 条诊断清到 **0 条**（2026-12-08 第二轮末全量复测），修订后文件的 lint 0 错 0 警即规则对真实仓库文件生效的证据。执行命令：`node node_modules/eslint/bin/eslint.js --max-warnings 0 scripts/tests/ui/`（分目录）。

### SPEC-05 ATB 删除自有配置

**豁免专用用例（护栏不登记）：** 生效配置守护用例即修订后的 SC-4.1（断言「根配置产出与同选项工厂产出深度一致 + 四类受管面生效配置 no-undef 为 error」）与 SC-4.2（受管面范围不缩水），在 `scripts/tests/config/eslint.config.test.mjs`，命令 `node --test scripts/tests/config/eslint.config.test.mjs`。登记时 SC-4.1 为红灯（自有三段未删），SPEC-05 收敛后已转绿；按「护栏用例不登记」口径不写 code-ref。

### SPEC-06 ATB 修正报出来的测试问题

**豁免专用用例：** 验证即影响表所列 30 个文件的修订（真实操作 + 数据夹具 + 门面），不另立新用例；接线完成后的转绿由各文件 `node --test` 命令验收。

### SPEC-07 去掉测试阶段重复的全仓扫描

**豁免专用用例（护栏不登记）：** 退役与修订明细见影响表（SC-1.2、SC-1.3 退役；SC-2.1、SC-2.2、SC-3.2 去扫描；SC-4.1、SC-4.2、SC-1.4、SC-2.3 改口径；SC-3.4 裸名边界）；修订后全文件 0.9 秒（原全仓扫描形态为分钟级），耗时本身即退役效果的核验。

### SPEC-08 lite-browser 改名同步与入口核验补齐

**豁免专用用例：** 辅助模块改造（lite-board、browser-signals）由全部 UI 用例承接（任何一例跑通即证明 `t_open` 复用与 `i_clipboard` 门面链路可用）；插件入口核验补 `t_page/t_context` 属开发阶段跨仓前置项（design.md 风险 1），补齐后以「直接调用 `liteBrowser.t_page()` 的测试文件 lint 0 错」验收。
