## 概览

- 关联提交：5 条（其中纯报告留痕 2 条不计入本报告）
- 开发变更文件：3 个

## 配置变更

- 本轮无

## 测试用例变更

- 统计口径：文件状态、用例增删改与代码差异均相对本轮 AI 开发开始时的工作区（认领时留存基线）；开发前已有且内容未改的测试文件不计开发变更
- 用例总数：2（test-cases.md 登记引用解析到的现存用例）· AI 开发后变更：新增 0 · 修改 0 · 删除 0
- 本轮无

## 公开接口变更

- 本轮无

## 需求说明文档变更

- c96fe88 doc: 创建条目 BUG-20261202-004
  - `agent-team-board/data/bugs/BUG-20261202-004/README.md`（新增文件）：行 +27 −0
    - + # BUG-20261202-004 既有红灯：confirms 套件 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 上持续失败，原因未排查
    - + 
    - + - 状态：submitted（待人工接受）
    - + - 归属：独立 Bug（引入来源见 design.md）
    - + - 创建：2026-12-02T02:46:40.742Z
    - + 
    - + ## 现象
    - + 
    - + ## 问题现象
    - + 
    - + confirms.test.mjs 里的 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 分支上单独运行也失败，断言信息固定为「60秒可测时钟到期后必须显示超时及可重试提示」，实际读到的是空字符串（期望匹配「请求超时…60 秒…可重试」）。
    - + 
    - + ## 线索
    - + 
    - + - 2026-11-27 修复 BUG-20261127-004 时就已记录它是「与本单无关的既有红灯，原因尚未排查」，此后一直没有单独登记。
    - + - 2026-12-02 修复 BUG-20261202-002 时做了对照：在同一工作区把 server.mjs 换回修复前的版本再跑这一条，失败信息完全相同，确认不是列表接口那处改动引入的。
    - + - 同文件其余用例（SC-CONFIRM-01 到 14、19 等）通过。
    - + 
    - + ## 期望
    - + 
    - + 确认面板的 60 秒超时释放逻辑本身是否正常：如果只是用例或可测时钟装配的问题，修订用例；如果超时提示确实出不来，按缺陷修复。
    - + 
    - + ## 复现步骤
    - + 
    - + 1.
    - + 
    - + ## 期望行为
  - `agent-team-board/data/bugs/BUG-20261202-004/design.md`（新增文件）：行 +25 −0
    - + # 设计 — BUG-20261202-004 既有红灯：confirms 套件 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 上持续失败，原因未排查
    - + 
    - + > 由 Agent 在 /dev 开发前补充，人可随时批注。
    - + 
    - + ## 引入来源（源单）
    - + 
    - + 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - + 
    - + - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - + - 引入来源：未定位（排查过程：…）
    - + - （登记时暂空：尚未排查）
    - + 
    - + ## 根因分析
    - + 
    - + ## 方案
    - + 
    - + **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - + （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - + 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - + MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - + 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - + 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - + 未使用开源库的条目不创建该文件。
    - + 
    - + ## 风险与边界
- 4ce0b3e doc: 既有红灯：confirms 套件 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 上持续失败，原因未排查 BUG-20261202-004
  - `agent-team-board/data/bugs/BUG-20261202-004/README.md`（修改文件）：行 +55 −10
    - + - 引入来源：REQ-20261102-001（已核验存在；其测试用例先行入库、生产代码改动未随收口进入 dev，排查过程见 design.md）
    - + confirms.test.mjs 里的 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 分支上单独运行也失败，断言信息固定为「60秒可测时钟到期后必须显示超时及可重试提示」，实际读到的是空字符串（期望匹配「请求超时…60 秒…可重试」）。同一根因还波及 browser-timer.test.mjs 里同口径改写的「确认超时：page.clock 触发、释放忙态与重试落盘」（本单排查时新发现并一并登记）。
    - + 排查复现证据（2026-12-02，条目工作区 atb/BUG-20261202-004）：
    - + - 单独运行 SC-CONFIRM-11，约 1.2 秒后失败：`ERR_ASSERTION`，`assert.match`（confirms.test.mjs 第 255 行）期望 `/请求超时.*60 秒.*可重试/`，实际 `''`（面板反馈区被点击时的清空逻辑清掉后一直没等到超时提示）。
    - + - 真实浏览器使用不受影响：现行超时用原生 `AbortSignal.timeout(60_000)`，按真实时间 60 秒仍会触发超时提示。所以这是「已入库用例口径」与「生产实现」脱节导致的测试红灯，不是用户可感知的超时失灵。
    - + 
    - + 线索（登记时记录，均已核实）：
    - + 
    - + - 同文件其余用例（SC-CONFIRM-01 到 14、19 等）通过；同文件 SC-CONFIRM-34（成功路径计时器清理护栏）也通过——失败只出现在「依赖 page.clock 触发 60 秒超时」的场景。
    - + - 根因结论（详见 design.md）：REQ-20261102-001 把用例改写为 page.clock 口径并入库（提交 25088868），但对应的生产实现改动（`f_reqOpts` 改 AbortController+setTimeout）从未提交进 dev——该单唯一的开发提交 1eef0cce 只改了一个测试文件，全仓提交历史检索不到 `f_reqFetch` 等实现代码。
    - + 1. 准备环境与数据：进入 BUG-20261202-004 条目工作区（dev 同源的 `atb/BUG-20261202-004` 分支），无需额外数据；测试自建内存看板世界（waiting 分析确认 + page.clock 冻结 + HTTP 闸门挂起 continue 响应）。
    - + 2. 从实际入口执行操作：运行单例命令
    - +    `node --test --test-name-pattern 'SC-CONFIRM-11' scripts/tests/ui/tasks/confirms.test.mjs`
    - +    （单独运行也失败，排除用例顺序耦合；用例本身从真实页面点击「确认并继续」发起请求）。
    - + 3. 记录出现问题的位置及结果：`page.clock.fastForward(60_000)` 后，断言在 confirms.test.mjs 第 255 行失败——面板反馈区 `#confirmPanelMsg` 实际为空字符串，未出现「请求超时（60 秒无响应）（可重试）」提示。
    - + 4. 同根因旁证：`node --test --test-name-pattern '确认超时：page.clock' scripts/tests/ui/tasks/browser-timer.test.mjs` 同样红灯，实际同样为空字符串（期望匹配「请求超时…60 秒」）。
    - + 
    - + 修复方向确认（登记时的「期望」）：确认面板的 60 秒超时释放逻辑本身在真实浏览器里是正常的；问题出在 REQ-20261102-001 的生产实现未落库，导致按其新口径写好的用例永远等不到超时。因此不修订用例，按 REQ-20261102-001 既有规格补齐生产实现后让用例转绿。逐项预期如下：
    - + 
    - + ### EXPECT-01 60 秒可测时钟到期显示超时并释放忙态（可重试）
    - + 
    - + 前置：waiting 分析确认；page.clock 冻结时间；目标动作请求的响应被 HTTP 闸门挂起。操作：从真实页面点击动作按钮（「确认并继续」或「保持挂起」），确认在途按钮禁用、请求恰 1 次，然后 `fastForward(60_000)` 推进假时钟。预期：
    - + 
    - + - 面板反馈区出现超时提示（匹配「请求超时…60 秒…（可重试）」）；
    - + - 动作按钮恢复可用（忙态释放）；
    - + - 不自动重发——该动作写请求总数仍为 1。
    - + 
    - + ### EXPECT-02 迟到响应不改写超时结果
    - + 
    - + 放行被闸门挂起的迟到响应后：超时提示不被改写、不产生第二次自动请求；对「保持挂起」场景，随后的人工重试真实成功（提示「已保持挂起」、说明落盘、记录保持 waiting、重复读取一致、请求恰 2 次）。这些断言位于 EXPECT-01 两条用例的内部后段。
    - + 
    - + ### EXPECT-03 修复补齐后登记红灯转绿，其余行为不变
    - + 
    - + 按 REQ-20261102-001 README 的 SPEC-01/02/04 补齐生产实现（`f_reqOpts` 改 AbortController+setTimeout，abort 原因为 TimeoutError，请求 settle 后 clearTimeout；删 lite-browser-timer 的 AbortSignal 导入与「无 AbortSignal.timeout 降级」分支）后：
    - + 
    - + - EXPECT-01 登记的 2 条红灯用例转绿（EXPECT-02 断言随之真正执行并通过）；
    - + - 其余经 `f_reqOpts` 的动作（重新核验/草稿作答/保持挂起/确认并继续）超时行为等价，用户可见文案映射零改动；
    - + - 确认面板、浏览器计时器与批量周期 gate 关联用例及 `npm run lint` 保持通过（importmap 与 /vendor 路由按 SPEC-04 因 board.mjs 周期垫片仍依赖而收敛保留）。
    - + 
    - + ### 界面设计（修复后不变，作为回归基线）
    - + 
    - + 本单不改任何布局与样式——修复只是把超时计时器换回 page.clock 可控制的实现，下述界面行为即修复后的验收基线：
    - + 
    - + - **布局（现状）**：确认面板自上而下为问题/作答区（必答项 `[data-cq]`）、处理说明输入、动作按钮区（保存草稿 / 保持挂起 / 确认并继续 / 关闭）、反馈消息区（`#confirmPanelMsg`，aria-live）。无待确认项时空态提示，可从任务页卡片重开面板恢复。
    - + - **交互行为（现状）**：动作请求在途 → 按钮区全部禁用；60 秒无响应 → 反馈区显示「确认失败：请求超时（60 秒无响应）（可重试）」（保持挂起动作为「保持挂起失败：…」前缀），按钮恢复可点，重试走同一路径；必答未完成 → 就地拦截提示；服务失败 → 错误提示且输入保留。
    - + - **状态反馈（现状）**：超时提示出现后，迟到响应不改写提示、不触发第二次请求；正常成功显示「已确认并加入续跑队列…」/「已保持挂起…」。
    - + 
    - + #### 界面展示
    - + 
    - + 可交互演示见 [./ui-demo.html](./ui-demo.html)（单文件、内联 CSS/JS、无外网依赖，浏览器直接打开）。演示模拟确认面板两条动作的完整状态机：在途禁用 → 虚拟时钟快进 60 秒触发超时 → 提示与按钮恢复 → 放行迟到响应不改写提示，并提供正常成功、必答拦截、服务失败、空态等状态对照（覆盖 EXPECT-01/02 的用户可见断言）。
    - + 
    - + ## 验收说明
    - + 
    - + - 本单以「登记的 2 条红灯用例转绿」+「关联回归通过」为验收；实现细节以 REQ-20261102-001 README 规格原文为准，不重新设计。
    - + - 用例文件本轮零修改：SC-CONFIRM-11 与「确认超时：page.clock 触发、释放忙态与重试落盘」已按正确口径断言，红灯本身就是缺陷证据（用例映射见 test-cases.md）。
    - − ## 现象
    - − 
    - − confirms.test.mjs 里的 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 分支上单独运行也失败，断言信息固定为「60秒可测时钟到期后必须显示超时及可重试提示」，实际读到的是空字符串（期望匹配「请求超时…60 秒…可重试」）。
    - − ## 线索
    - − - 同文件其余用例（SC-CONFIRM-01 到 14、19 等）通过。
    - − ## 期望
    - − 
    - − 确认面板的 60 秒超时释放逻辑本身是否正常：如果只是用例或可测时钟装配的问题，修订用例；如果超时提示确实出不来，按缺陷修复。
    - − 
    - − 1.
  - `agent-team-board/data/bugs/BUG-20261202-004/design.md`（修改文件）：行 +37 −11
    - + 引入来源：REQ-20261102-001（编号经 `atb show REQ-20261102-001` 核验真实存在，状态 done）。
    - + 归因排查过程（证据均可复查）：
    - + 1. 该单把确认面板 60 秒超时的**测试用例**改写为 page.clock 口径并先期入库：提交 25088868（2026-11-25 19:02，「test: AI 分析阶段修订的确认用例入库」）改写了 confirms.test.mjs 的 SC-CONFIRM-11；同口径的 browser-timer.test.mjs 用例随后也在 dev 上。
    - + 2. 该单的**生产代码改动**（`f_reqOpts()` 从 `AbortSignal.timeout` 改为 AbortController+setTimeout，并删垫片导入与降级分支——见其 README SPEC-01）从未进入 dev：唯一的开发提交 1eef0cce（2026-11-25 22:29，「fix: 人工确认补交」）只改了一个测试文件（confirm-lock-forms-bug-20261013-001.test.mjs，+42−12）；其 dev-changes.md 也自述「开发变更文件：1 个」，没有任何源码文件。
    - + 3. 文档与代码矛盾：该单 test-report.md 声称「改 AbortController+setTimeout…f_reqOpts 改 f_reqFetch」，但全仓提交历史检索 `git log --all -S "f_reqFetch"` 只命中文档提交，任何代码提交里都没有该函数；当前 dev 的 scripts/web/actions/confirms.mjs 仍保留 lite-browser-timer 的 `AbortSignal` 导入（第 10 行）与 `AbortSignal.timeout` 降级实现（第 56-70 行），全 scripts/web 无任何 AbortController。
    - + 4. 结论：红灯由 REQ-20261102-001 引入——新口径用例入库时生产实现未随收口落库，dev 长期停留在该单 SPEC-03 预言的「先红」状态（「当前实现不受 page.clock 控制，改写后的用例预期先红；换成 setTimeout 实现后转绿」），其「转绿」一半只在该单当时的工作区发生过，未留存到 dev。
    - + 
    - + 用人话讲：测试用「假时钟」把 60 秒压缩成瞬间触发，但生产代码的超时计时器不归假时钟管，所以测试里超时永远不来。
    - + 
    - + 链路细节：
    - + 
    - + 1. SC-CONFIRM-11 用 Playwright 的 `page.clock.install + pauseAt` 冻结时间，点击「确认并继续」后让 HTTP 闸门挂住响应，再 `fastForward(60_000)` 推进 60 秒，然后断言面板出现「请求超时（60 秒无响应）（可重试）」。
    - + 2. 生产实现（confirms.mjs `f_reqOpts`）给请求挂的信号来自 `AbortSignal.timeout(60_000)`——虽然经 lite-browser-timer 门面导入，但门面在无人 mock 时（信号触发链已随用例改写退役，测试里不再有 `t_mock`）直接透传浏览器**原生** `AbortSignal.timeout`。
    - + 3. 原生 `AbortSignal.timeout` 的计时在 Chromium C++ 侧实现，不走页面里 JS 可见的 `setTimeout`/`Date`，而 `page.clock` 只接管 JS 可见计时器——`fastForward(60_000)` 推不动它，超时中止在测试时间窗内永不发生。
    - + 4. 于是 fetch 永远悬挂、`confirmContinueAction` 的 catch 不执行、按钮保持禁用，`#confirmPanelMsg` 停留在点击时清空后的空串；`assert.match('', /请求超时…/)` 抛 `ERR_ASSERTION`——正是观察到的红灯。browser-timer.test.mjs 同口径用例（保持挂起动作）同因红灯。
    - + 5. 真实浏览器不受影响：真实时间下原生信号 60 秒后照常中止，用户能看到超时提示并可重试。缺陷本质是「实现未跟上已入库的用例口径」，不是功能回归。
    - + 
    - + 按 REQ-20261102-001 README 已确认的规格补齐生产实现，不重新设计、不改用例：
    - + 1. **SPEC-01/02（实现替换，行为等价）**：`scripts/web/actions/confirms.mjs` 的 `f_reqOpts()` 改为创建 `AbortController`，用 `setTimeout(CONFIRM_REQ_TIMEOUT_MS)` 到期 `controller.abort(new DOMException('…', 'TimeoutError'))`；`controller.signal` 照常放入请求参数；请求 settle（成功/失败/超时）后 `clearTimeout`，不残留计时器。删掉「无 `AbortSignal.timeout` 则降级无超时」分支；`f_confirmRequestError` 文案映射零改动。`CONFIRM_REQ_TIMEOUT_MS` 保持 60_000。
    - + 2. **SPEC-04（信号链退役）**：删除 confirms.mjs 第 10 行 `import { AbortSignal } from 'litenvi-node/lite-browser-timer.mjs'`；importmap 条目、`/vendor/litenvi-node/lite-browser-timer.mjs` 路由与 board.mjs 的 `setInterval`/`clearInterval` 周期垫片按该单 SPEC-04「收敛保留」口径**继续保留**（批量用例的 interval gate 仍依赖），不删。
    - + 3. **验证口径**：本单登记的 2 条红灯用例（confirms.test.mjs SC-CONFIRM-11、browser-timer.test.mjs「确认超时：page.clock 触发、释放忙态与重试落盘」）转绿后，完整运行这两个文件与 scripts/tests/ui/batch/batch-agent.test.mjs，`npm run lint` 通过。
    - + 
    - + **开源选型（REQ-20260909-015）**：本单不引入新开源库——实现方案是 REQ-20261102-001 已确认的原生 Web API 组合（AbortController + setTimeout），沿用项目既有依赖（playwright / litenvi-node 不变），无 licenses.md。
    - + 
    - + 
    - + - **行为等价性**：替换后用户可见行为（在途禁用 → 60 秒超时提示 → 按钮恢复可重试 → 迟到响应不改写）与现行真实浏览器行为一致；风险点集中在「settle 后 clearTimeout 的清理纪律」——漏清理会在成功路径残留 60 秒计时器，SC-CONFIRM-34（成功路径推进 61 秒无延迟副作用）是护栏。
    - + - **不越界**：不改服务端、不改其它 action 的请求装配、不动 board.mjs 周期 gate、不迁移其余普通 setTimeout 场景（REQ-20261102-001 范围外事项继续范围外）。
    - + - **流程风险**：REQ-20261102-001 状态是 done 但验收清单未勾、实现不在 dev——本单修复后建议人工复核该单收口链路为何丢失生产改动（避免同类「文档绿、代码无」再次发生）。
    - + 
    - + ## 实施记录（2026-12-02 开发轮）
    - + 
    - + 按 design 方案补齐 REQ-20261102-001 未落库的生产实现，只改 `scripts/web/actions/confirms.mjs`：
    - + 
    - + - `f_reqOpts` 改为 `f_reqFetch(url, opts, project)`：内部创建 `AbortController`，`setTimeout(CONFIRM_REQ_TIMEOUT_MS)` 到期 `controller.abort(new DOMException('…', 'TimeoutError'))`，`i_fetchApi(url, { …opts, signal }, project).finally(() => clearTimeout(timer))`——请求 settle（成功/失败/超时）后必清计时器，成功路径不残留 60 秒挂起计时器（SC-CONFIRM-34 护栏验证）。五个动作调用点（verify/keep/answer/continue/cancel）改走 `f_reqFetch`；`f_confirmRequestError` 文案映射零改动。
    - + - 删除第 10 行 `import { AbortSignal } from 'litenvi-node/lite-browser-timer.mjs'` 与「无 AbortSignal.timeout 降级」分支；importmap、/vendor 路由与 board.mjs 周期垫片按 SPEC-04「收敛保留」口径未动。
    - + 
    - + TDD：登记红灯先复跑确认（SC-CONFIRM-11、browser-timer「确认超时」两例红），实现后两例转绿；全文件 confirms 31/31、browser-timer 3/3、batch-agent 11 例中 1 红（「长标题…完整保留」，在纯 dev 上同样红，属 BUG-20261201-008 登记范围的既有问题，与本单无关）；`npx eslint scripts/web/actions/confirms.mjs --max-warnings 0` 0 错 0 警告。
    - − 本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：
    - − - 引入来源：REQ-… / BUG-…（编号需经 `atb list` 核验真实存在）
    - − - 引入来源：未定位（排查过程：…）
    - − - （登记时暂空：尚未排查）
    - − **开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
    - − （Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
    - − 且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
    - − MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
    - − 强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
    - − 引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
    - − 未使用开源库的条目不创建该文件。

## 界面数据

```dev-changes-json
{"itemId":"BUG-20261202-004","commits":3,"excluded":2,"unreadable":[],"timeline":[{"short":"c96fe88","subject":"doc: 创建条目 BUG-20261202-004","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261202-004/README.md","status":"A","lines":{"added":["# BUG-20261202-004 既有红灯：confirms 套件 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 上持续失败，原因未排查","","- 状态：submitted（待人工接受）","- 归属：独立 Bug（引入来源见 design.md）","- 创建：2026-12-02T02:46:40.742Z","","## 现象","","## 问题现象","","confirms.test.mjs 里的 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 分支上单独运行也失败，断言信息固定为「60秒可测时钟到期后必须显示超时及可重试提示」，实际读到的是空字符串（期望匹配「请求超时…60 秒…可重试」）。","","## 线索","","- 2026-11-27 修复 BUG-20261127-004 时就已记录它是「与本单无关的既有红灯，原因尚未排查」，此后一直没有单独登记。","- 2026-12-02 修复 BUG-20261202-002 时做了对照：在同一工作区把 server.mjs 换回修复前的版本再跑这一条，失败信息完全相同，确认不是列表接口那处改动引入的。","- 同文件其余用例（SC-CONFIRM-01 到 14、19 等）通过。","","## 期望","","确认面板的 60 秒超时释放逻辑本身是否正常：如果只是用例或可测时钟装配的问题，修订用例；如果超时提示确实出不来，按缺陷修复。","","## 复现步骤","","1.","","## 期望行为"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# BUG-20261202-004 既有红灯：confirms 套件 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 上持续失败，原因未排查"},{"k":"add","t":""},{"k":"add","t":"- 状态：submitted（待人工接受）"},{"k":"add","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"add","t":"- 创建：2026-12-02T02:46:40.742Z"},{"k":"add","t":""},{"k":"add","t":"## 现象"},{"k":"add","t":""},{"k":"add","t":"## 问题现象"},{"k":"add","t":""},{"k":"add","t":"confirms.test.mjs 里的 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 分支上单独运行也失败，断言信息固定为「60秒可测时钟到期后必须显示超时及可重试提示」，实际读到的是空字符串（期望匹配「请求超时…60 秒…可重试」）。"},{"k":"add","t":""},{"k":"add","t":"## 线索"},{"k":"add","t":""},{"k":"add","t":"- 2026-11-27 修复 BUG-20261127-004 时就已记录它是「与本单无关的既有红灯，原因尚未排查」，此后一直没有单独登记。"},{"k":"add","t":"- 2026-12-02 修复 BUG-20261202-002 时做了对照：在同一工作区把 server.mjs 换回修复前的版本再跑这一条，失败信息完全相同，确认不是列表接口那处改动引入的。"},{"k":"add","t":"- 同文件其余用例（SC-CONFIRM-01 到 14、19 等）通过。"},{"k":"add","t":""},{"k":"add","t":"## 期望"},{"k":"add","t":""},{"k":"add","t":"确认面板的 60 秒超时释放逻辑本身是否正常：如果只是用例或可测时钟装配的问题，修订用例；如果超时提示确实出不来，按缺陷修复。"},{"k":"add","t":""},{"k":"add","t":"## 复现步骤"},{"k":"add","t":""},{"k":"add","t":"1."},{"k":"add","t":""},{"k":"add","t":"## 期望行为"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261202-004/design.md","status":"A","lines":{"added":["# 设计 — BUG-20261202-004 既有红灯：confirms 套件 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 上持续失败，原因未排查","","> 由 Agent 在 /dev 开发前补充，人可随时批注。","","## 引入来源（源单）","","本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","","## 根因分析","","## 方案","","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。","","## 风险与边界"],"removed":[],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":1,"rows":[{"k":"add","t":"# 设计 — BUG-20261202-004 既有红灯：confirms 套件 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 上持续失败，原因未排查"},{"k":"add","t":""},{"k":"add","t":"> 由 Agent 在 /dev 开发前补充，人可随时批注。"},{"k":"add","t":""},{"k":"add","t":"## 引入来源（源单）"},{"k":"add","t":""},{"k":"add","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":""},{"k":"add","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"add","t":"- 引入来源：未定位（排查过程：…）"},{"k":"add","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":""},{"k":"add","t":"## 根因分析"},{"k":"add","t":""},{"k":"add","t":"## 方案"},{"k":"add","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"add","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"add","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"add","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"add","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"add","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"add","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":""},{"k":"add","t":"## 风险与边界"}]}]}}],"entryFields":[]},{"short":"4ce0b3e","subject":"doc: 既有红灯：confirms 套件 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 上持续失败，原因未排查 BUG-20261202-004","config":[],"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261202-004/README.md","status":"M","lines":{"added":["- 引入来源：REQ-20261102-001（已核验存在；其测试用例先行入库、生产代码改动未随收口进入 dev，排查过程见 design.md）","confirms.test.mjs 里的 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 分支上单独运行也失败，断言信息固定为「60秒可测时钟到期后必须显示超时及可重试提示」，实际读到的是空字符串（期望匹配「请求超时…60 秒…可重试」）。同一根因还波及 browser-timer.test.mjs 里同口径改写的「确认超时：page.clock 触发、释放忙态与重试落盘」（本单排查时新发现并一并登记）。","排查复现证据（2026-12-02，条目工作区 atb/BUG-20261202-004）：","- 单独运行 SC-CONFIRM-11，约 1.2 秒后失败：\u0060ERR_ASSERTION\u0060，\u0060assert.match\u0060（confirms.test.mjs 第 255 行）期望 \u0060/请求超时.*60 秒.*可重试/\u0060，实际 \u0060''\u0060（面板反馈区被点击时的清空逻辑清掉后一直没等到超时提示）。","- 真实浏览器使用不受影响：现行超时用原生 \u0060AbortSignal.timeout(60_000)\u0060，按真实时间 60 秒仍会触发超时提示。所以这是「已入库用例口径」与「生产实现」脱节导致的测试红灯，不是用户可感知的超时失灵。","","线索（登记时记录，均已核实）：","","- 同文件其余用例（SC-CONFIRM-01 到 14、19 等）通过；同文件 SC-CONFIRM-34（成功路径计时器清理护栏）也通过——失败只出现在「依赖 page.clock 触发 60 秒超时」的场景。","- 根因结论（详见 design.md）：REQ-20261102-001 把用例改写为 page.clock 口径并入库（提交 25088868），但对应的生产实现改动（\u0060f_reqOpts\u0060 改 AbortController+setTimeout）从未提交进 dev——该单唯一的开发提交 1eef0cce 只改了一个测试文件，全仓提交历史检索不到 \u0060f_reqFetch\u0060 等实现代码。","1. 准备环境与数据：进入 BUG-20261202-004 条目工作区（dev 同源的 \u0060atb/BUG-20261202-004\u0060 分支），无需额外数据；测试自建内存看板世界（waiting 分析确认 + page.clock 冻结 + HTTP 闸门挂起 continue 响应）。","2. 从实际入口执行操作：运行单例命令","   \u0060node --test --test-name-pattern 'SC-CONFIRM-11' scripts/tests/ui/tasks/confirms.test.mjs\u0060","   （单独运行也失败，排除用例顺序耦合；用例本身从真实页面点击「确认并继续」发起请求）。","3. 记录出现问题的位置及结果：\u0060page.clock.fastForward(60_000)\u0060 后，断言在 confirms.test.mjs 第 255 行失败——面板反馈区 \u0060#confirmPanelMsg\u0060 实际为空字符串，未出现「请求超时（60 秒无响应）（可重试）」提示。","4. 同根因旁证：\u0060node --test --test-name-pattern '确认超时：page.clock' scripts/tests/ui/tasks/browser-timer.test.mjs\u0060 同样红灯，实际同样为空字符串（期望匹配「请求超时…60 秒」）。","","修复方向确认（登记时的「期望」）：确认面板的 60 秒超时释放逻辑本身在真实浏览器里是正常的；问题出在 REQ-20261102-001 的生产实现未落库，导致按其新口径写好的用例永远等不到超时。因此不修订用例，按 REQ-20261102-001 既有规格补齐生产实现后让用例转绿。逐项预期如下：","","### EXPECT-01 60 秒可测时钟到期显示超时并释放忙态（可重试）","","前置：waiting 分析确认；page.clock 冻结时间；目标动作请求的响应被 HTTP 闸门挂起。操作：从真实页面点击动作按钮（「确认并继续」或「保持挂起」），确认在途按钮禁用、请求恰 1 次，然后 \u0060fastForward(60_000)\u0060 推进假时钟。预期：","","- 面板反馈区出现超时提示（匹配「请求超时…60 秒…（可重试）」）；","- 动作按钮恢复可用（忙态释放）；","- 不自动重发——该动作写请求总数仍为 1。","","### EXPECT-02 迟到响应不改写超时结果","","放行被闸门挂起的迟到响应后：超时提示不被改写、不产生第二次自动请求；对「保持挂起」场景，随后的人工重试真实成功（提示「已保持挂起」、说明落盘、记录保持 waiting、重复读取一致、请求恰 2 次）。这些断言位于 EXPECT-01 两条用例的内部后段。","","### EXPECT-03 修复补齐后登记红灯转绿，其余行为不变","","按 REQ-20261102-001 README 的 SPEC-01/02/04 补齐生产实现（\u0060f_reqOpts\u0060 改 AbortController+setTimeout，abort 原因为 TimeoutError，请求 settle 后 clearTimeout；删 lite-browser-timer 的 AbortSignal 导入与「无 AbortSignal.timeout 降级」分支）后：","","- EXPECT-01 登记的 2 条红灯用例转绿（EXPECT-02 断言随之真正执行并通过）；","- 其余经 \u0060f_reqOpts\u0060 的动作（重新核验/草稿作答/保持挂起/确认并继续）超时行为等价，用户可见文案映射零改动；","- 确认面板、浏览器计时器与批量周期 gate 关联用例及 \u0060npm run lint\u0060 保持通过（importmap 与 /vendor 路由按 SPEC-04 因 board.mjs 周期垫片仍依赖而收敛保留）。","","### 界面设计（修复后不变，作为回归基线）","","本单不改任何布局与样式——修复只是把超时计时器换回 page.clock 可控制的实现，下述界面行为即修复后的验收基线：","","- **布局（现状）**：确认面板自上而下为问题/作答区（必答项 \u0060[data-cq]\u0060）、处理说明输入、动作按钮区（保存草稿 / 保持挂起 / 确认并继续 / 关闭）、反馈消息区（\u0060#confirmPanelMsg\u0060，aria-live）。无待确认项时空态提示，可从任务页卡片重开面板恢复。","- **交互行为（现状）**：动作请求在途 → 按钮区全部禁用；60 秒无响应 → 反馈区显示「确认失败：请求超时（60 秒无响应）（可重试）」（保持挂起动作为「保持挂起失败：…」前缀），按钮恢复可点，重试走同一路径；必答未完成 → 就地拦截提示；服务失败 → 错误提示且输入保留。","- **状态反馈（现状）**：超时提示出现后，迟到响应不改写提示、不触发第二次请求；正常成功显示「已确认并加入续跑队列…」/「已保持挂起…」。","","#### 界面展示","","可交互演示见 [./ui-demo.html](./ui-demo.html)（单文件、内联 CSS/JS、无外网依赖，浏览器直接打开）。演示模拟确认面板两条动作的完整状态机：在途禁用 → 虚拟时钟快进 60 秒触发超时 → 提示与按钮恢复 → 放行迟到响应不改写提示，并提供正常成功、必答拦截、服务失败、空态等状态对照（覆盖 EXPECT-01/02 的用户可见断言）。","","## 验收说明","","- 本单以「登记的 2 条红灯用例转绿」+「关联回归通过」为验收；实现细节以 REQ-20261102-001 README 规格原文为准，不重新设计。","- 用例文件本轮零修改：SC-CONFIRM-11 与「确认超时：page.clock 触发、释放忙态与重试落盘」已按正确口径断言，红灯本身就是缺陷证据（用例映射见 test-cases.md）。"],"removed":["## 现象","","confirms.test.mjs 里的 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 分支上单独运行也失败，断言信息固定为「60秒可测时钟到期后必须显示超时及可重试提示」，实际读到的是空字符串（期望匹配「请求超时…60 秒…可重试」）。","## 线索","- 同文件其余用例（SC-CONFIRM-01 到 14、19 等）通过。","## 期望","","确认面板的 60 秒超时释放逻辑本身是否正常：如果只是用例或可测时钟装配的问题，修订用例；如果超时提示确实出不来，按缺陷修复。","","1."],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":3,"rows":[{"k":"ctx","t":"- 状态：submitted（待人工接受）"},{"k":"ctx","t":"- 归属：独立 Bug（引入来源见 design.md）"},{"k":"ctx","t":"- 创建：2026-12-02T02:46:40.742Z"},{"k":"add","t":"- 引入来源：REQ-20261102-001（已核验存在；其测试用例先行入库、生产代码改动未随收口进入 dev，排查过程见 design.md）"},{"k":"ctx","t":""},{"k":"del","t":"## 现象"},{"k":"del","t":""},{"k":"ctx","t":"## 问题现象"},{"k":"ctx","t":""},{"k":"del","t":"confirms.test.mjs 里的 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 分支上单独运行也失败，断言信息固定为「60秒可测时钟到期后必须显示超时及可重试提示」，实际读到的是空字符串（期望匹配「请求超时…60 秒…可重试」）。"},{"k":"add","t":"confirms.test.mjs 里的 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 分支上单独运行也失败，断言信息固定为「60秒可测时钟到期后必须显示超时及可重试提示」，实际读到的是空字符串（期望匹配「请求超时…60 秒…可重试」）。同一根因还波及 browser-timer.test.mjs 里同口径改写的「确认超时：page.clock 触发、释放忙态与重试落盘」（本单排查时新发现并一并登记）。"},{"k":"ctx","t":""},{"k":"del","t":"## 线索"},{"k":"add","t":"排查复现证据（2026-12-02，条目工作区 atb/BUG-20261202-004）："},{"k":"ctx","t":""},{"k":"add","t":"- 单独运行 SC-CONFIRM-11，约 1.2 秒后失败：\u0060ERR_ASSERTION\u0060，\u0060assert.match\u0060（confirms.test.mjs 第 255 行）期望 \u0060/请求超时.*60 秒.*可重试/\u0060，实际 \u0060''\u0060（面板反馈区被点击时的清空逻辑清掉后一直没等到超时提示）。"},{"k":"add","t":"- 真实浏览器使用不受影响：现行超时用原生 \u0060AbortSignal.timeout(60_000)\u0060，按真实时间 60 秒仍会触发超时提示。所以这是「已入库用例口径」与「生产实现」脱节导致的测试红灯，不是用户可感知的超时失灵。"},{"k":"add","t":""},{"k":"add","t":"线索（登记时记录，均已核实）："},{"k":"add","t":""},{"k":"ctx","t":"- 2026-11-27 修复 BUG-20261127-004 时就已记录它是「与本单无关的既有红灯，原因尚未排查」，此后一直没有单独登记。"},{"k":"ctx","t":"- 2026-12-02 修复 BUG-20261202-002 时做了对照：在同一工作区把 server.mjs 换回修复前的版本再跑这一条，失败信息完全相同，确认不是列表接口那处改动引入的。"},{"k":"del","t":"- 同文件其余用例（SC-CONFIRM-01 到 14、19 等）通过。"},{"k":"add","t":"- 同文件其余用例（SC-CONFIRM-01 到 14、19 等）通过；同文件 SC-CONFIRM-34（成功路径计时器清理护栏）也通过——失败只出现在「依赖 page.clock 触发 60 秒超时」的场景。"},{"k":"add","t":"- 根因结论（详见 design.md）：REQ-20261102-001 把用例改写为 page.clock 口径并入库（提交 25088868），但对应的生产实现改动（\u0060f_reqOpts\u0060 改 AbortController+setTimeout）从未提交进 dev——该单唯一的开发提交 1eef0cce 只改了一个测试文件，全仓提交历史检索不到 \u0060f_reqFetch\u0060 等实现代码。"},{"k":"ctx","t":""},{"k":"del","t":"## 期望"},{"k":"del","t":""},{"k":"del","t":"确认面板的 60 秒超时释放逻辑本身是否正常：如果只是用例或可测时钟装配的问题，修订用例；如果超时提示确实出不来，按缺陷修复。"},{"k":"del","t":""},{"k":"ctx","t":"## 复现步骤"},{"k":"ctx","t":""},{"k":"del","t":"1."},{"k":"add","t":"1. 准备环境与数据：进入 BUG-20261202-004 条目工作区（dev 同源的 \u0060atb/BUG-20261202-004\u0060 分支），无需额外数据；测试自建内存看板世界（waiting 分析确认 + page.clock 冻结 + HTTP 闸门挂起 continue 响应）。"},{"k":"add","t":"2. 从实际入口执行操作：运行单例命令"},{"k":"add","t":"   \u0060node --test --test-name-pattern 'SC-CONFIRM-11' scripts/tests/ui/tasks/confirms.test.mjs\u0060"},{"k":"add","t":"   （单独运行也失败，排除用例顺序耦合；用例本身从真实页面点击「确认并继续」发起请求）。"},{"k":"add","t":"3. 记录出现问题的位置及结果：\u0060page.clock.fastForward(60_000)\u0060 后，断言在 confirms.test.mjs 第 255 行失败——面板反馈区 \u0060#confirmPanelMsg\u0060 实际为空字符串，未出现「请求超时（60 秒无响应）（可重试）」提示。"},{"k":"add","t":"4. 同根因旁证：\u0060node --test --test-name-pattern '确认超时：page.clock' scripts/tests/ui/tasks/browser-timer.test.mjs\u0060 同样红灯，实际同样为空字符串（期望匹配「请求超时…60 秒」）。"},{"k":"ctx","t":""},{"k":"ctx","t":"## 期望行为"},{"k":"add","t":""},{"k":"add","t":"修复方向确认（登记时的「期望」）：确认面板的 60 秒超时释放逻辑本身在真实浏览器里是正常的；问题出在 REQ-20261102-001 的生产实现未落库，导致按其新口径写好的用例永远等不到超时。因此不修订用例，按 REQ-20261102-001 既有规格补齐生产实现后让用例转绿。逐项预期如下："},{"k":"add","t":""},{"k":"add","t":"### EXPECT-01 60 秒可测时钟到期显示超时并释放忙态（可重试）"},{"k":"add","t":""},{"k":"add","t":"前置：waiting 分析确认；page.clock 冻结时间；目标动作请求的响应被 HTTP 闸门挂起。操作：从真实页面点击动作按钮（「确认并继续」或「保持挂起」），确认在途按钮禁用、请求恰 1 次，然后 \u0060fastForward(60_000)\u0060 推进假时钟。预期："},{"k":"add","t":""},{"k":"add","t":"- 面板反馈区出现超时提示（匹配「请求超时…60 秒…（可重试）」）；"},{"k":"add","t":"- 动作按钮恢复可用（忙态释放）；"},{"k":"add","t":"- 不自动重发——该动作写请求总数仍为 1。"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-02 迟到响应不改写超时结果"},{"k":"add","t":""},{"k":"add","t":"放行被闸门挂起的迟到响应后：超时提示不被改写、不产生第二次自动请求；对「保持挂起」场景，随后的人工重试真实成功（提示「已保持挂起」、说明落盘、记录保持 waiting、重复读取一致、请求恰 2 次）。这些断言位于 EXPECT-01 两条用例的内部后段。"},{"k":"add","t":""},{"k":"add","t":"### EXPECT-03 修复补齐后登记红灯转绿，其余行为不变"},{"k":"add","t":""},{"k":"add","t":"按 REQ-20261102-001 README 的 SPEC-01/02/04 补齐生产实现（\u0060f_reqOpts\u0060 改 AbortController+setTimeout，abort 原因为 TimeoutError，请求 settle 后 clearTimeout；删 lite-browser-timer 的 AbortSignal 导入与「无 AbortSignal.timeout 降级」分支）后："},{"k":"add","t":""},{"k":"add","t":"- EXPECT-01 登记的 2 条红灯用例转绿（EXPECT-02 断言随之真正执行并通过）；"},{"k":"add","t":"- 其余经 \u0060f_reqOpts\u0060 的动作（重新核验/草稿作答/保持挂起/确认并继续）超时行为等价，用户可见文案映射零改动；"},{"k":"add","t":"- 确认面板、浏览器计时器与批量周期 gate 关联用例及 \u0060npm run lint\u0060 保持通过（importmap 与 /vendor 路由按 SPEC-04 因 board.mjs 周期垫片仍依赖而收敛保留）。"},{"k":"add","t":""},{"k":"add","t":"### 界面设计（修复后不变，作为回归基线）"},{"k":"add","t":""},{"k":"add","t":"本单不改任何布局与样式——修复只是把超时计时器换回 page.clock 可控制的实现，下述界面行为即修复后的验收基线："},{"k":"add","t":""},{"k":"add","t":"- **布局（现状）**：确认面板自上而下为问题/作答区（必答项 \u0060[data-cq]\u0060）、处理说明输入、动作按钮区（保存草稿 / 保持挂起 / 确认并继续 / 关闭）、反馈消息区（\u0060#confirmPanelMsg\u0060，aria-live）。无待确认项时空态提示，可从任务页卡片重开面板恢复。"},{"k":"add","t":"- **交互行为（现状）**：动作请求在途 → 按钮区全部禁用；60 秒无响应 → 反馈区显示「确认失败：请求超时（60 秒无响应）（可重试）」（保持挂起动作为「保持挂起失败：…」前缀），按钮恢复可点，重试走同一路径；必答未完成 → 就地拦截提示；服务失败 → 错误提示且输入保留。"},{"k":"add","t":"- **状态反馈（现状）**：超时提示出现后，迟到响应不改写提示、不触发第二次请求；正常成功显示「已确认并加入续跑队列…」/「已保持挂起…」。"},{"k":"add","t":""},{"k":"add","t":"#### 界面展示"},{"k":"add","t":""},{"k":"add","t":"可交互演示见 [./ui-demo.html](./ui-demo.html)（单文件、内联 CSS/JS、无外网依赖，浏览器直接打开）。演示模拟确认面板两条动作的完整状态机：在途禁用 → 虚拟时钟快进 60 秒触发超时 → 提示与按钮恢复 → 放行迟到响应不改写提示，并提供正常成功、必答拦截、服务失败、空态等状态对照（覆盖 EXPECT-01/02 的用户可见断言）。"},{"k":"add","t":""},{"k":"add","t":"## 验收说明"},{"k":"add","t":""},{"k":"add","t":"- 本单以「登记的 2 条红灯用例转绿」+「关联回归通过」为验收；实现细节以 REQ-20261102-001 README 规格原文为准，不重新设计。"},{"k":"add","t":"- 用例文件本轮零修改：SC-CONFIRM-11 与「确认超时：page.clock 触发、释放忙态与重试落盘」已按正确口径断言，红灯本身就是缺陷证据（用例映射见 test-cases.md）。"}]}]}},{"path":"agent-team-board/data/bugs/BUG-20261202-004/design.md","status":"M","lines":{"added":["引入来源：REQ-20261102-001（编号经 \u0060atb show REQ-20261102-001\u0060 核验真实存在，状态 done）。","归因排查过程（证据均可复查）：","1. 该单把确认面板 60 秒超时的**测试用例**改写为 page.clock 口径并先期入库：提交 25088868（2026-11-25 19:02，「test: AI 分析阶段修订的确认用例入库」）改写了 confirms.test.mjs 的 SC-CONFIRM-11；同口径的 browser-timer.test.mjs 用例随后也在 dev 上。","2. 该单的**生产代码改动**（\u0060f_reqOpts()\u0060 从 \u0060AbortSignal.timeout\u0060 改为 AbortController+setTimeout，并删垫片导入与降级分支——见其 README SPEC-01）从未进入 dev：唯一的开发提交 1eef0cce（2026-11-25 22:29，「fix: 人工确认补交」）只改了一个测试文件（confirm-lock-forms-bug-20261013-001.test.mjs，+42−12）；其 dev-changes.md 也自述「开发变更文件：1 个」，没有任何源码文件。","3. 文档与代码矛盾：该单 test-report.md 声称「改 AbortController+setTimeout…f_reqOpts 改 f_reqFetch」，但全仓提交历史检索 \u0060git log --all -S \"f_reqFetch\"\u0060 只命中文档提交，任何代码提交里都没有该函数；当前 dev 的 scripts/web/actions/confirms.mjs 仍保留 lite-browser-timer 的 \u0060AbortSignal\u0060 导入（第 10 行）与 \u0060AbortSignal.timeout\u0060 降级实现（第 56-70 行），全 scripts/web 无任何 AbortController。","4. 结论：红灯由 REQ-20261102-001 引入——新口径用例入库时生产实现未随收口落库，dev 长期停留在该单 SPEC-03 预言的「先红」状态（「当前实现不受 page.clock 控制，改写后的用例预期先红；换成 setTimeout 实现后转绿」），其「转绿」一半只在该单当时的工作区发生过，未留存到 dev。","","用人话讲：测试用「假时钟」把 60 秒压缩成瞬间触发，但生产代码的超时计时器不归假时钟管，所以测试里超时永远不来。","","链路细节：","","1. SC-CONFIRM-11 用 Playwright 的 \u0060page.clock.install + pauseAt\u0060 冻结时间，点击「确认并继续」后让 HTTP 闸门挂住响应，再 \u0060fastForward(60_000)\u0060 推进 60 秒，然后断言面板出现「请求超时（60 秒无响应）（可重试）」。","2. 生产实现（confirms.mjs \u0060f_reqOpts\u0060）给请求挂的信号来自 \u0060AbortSignal.timeout(60_000)\u0060——虽然经 lite-browser-timer 门面导入，但门面在无人 mock 时（信号触发链已随用例改写退役，测试里不再有 \u0060t_mock\u0060）直接透传浏览器**原生** \u0060AbortSignal.timeout\u0060。","3. 原生 \u0060AbortSignal.timeout\u0060 的计时在 Chromium C++ 侧实现，不走页面里 JS 可见的 \u0060setTimeout\u0060/\u0060Date\u0060，而 \u0060page.clock\u0060 只接管 JS 可见计时器——\u0060fastForward(60_000)\u0060 推不动它，超时中止在测试时间窗内永不发生。","4. 于是 fetch 永远悬挂、\u0060confirmContinueAction\u0060 的 catch 不执行、按钮保持禁用，\u0060#confirmPanelMsg\u0060 停留在点击时清空后的空串；\u0060assert.match('', /请求超时…/)\u0060 抛 \u0060ERR_ASSERTION\u0060——正是观察到的红灯。browser-timer.test.mjs 同口径用例（保持挂起动作）同因红灯。","5. 真实浏览器不受影响：真实时间下原生信号 60 秒后照常中止，用户能看到超时提示并可重试。缺陷本质是「实现未跟上已入库的用例口径」，不是功能回归。","","按 REQ-20261102-001 README 已确认的规格补齐生产实现，不重新设计、不改用例：","1. **SPEC-01/02（实现替换，行为等价）**：\u0060scripts/web/actions/confirms.mjs\u0060 的 \u0060f_reqOpts()\u0060 改为创建 \u0060AbortController\u0060，用 \u0060setTimeout(CONFIRM_REQ_TIMEOUT_MS)\u0060 到期 \u0060controller.abort(new DOMException('…', 'TimeoutError'))\u0060；\u0060controller.signal\u0060 照常放入请求参数；请求 settle（成功/失败/超时）后 \u0060clearTimeout\u0060，不残留计时器。删掉「无 \u0060AbortSignal.timeout\u0060 则降级无超时」分支；\u0060f_confirmRequestError\u0060 文案映射零改动。\u0060CONFIRM_REQ_TIMEOUT_MS\u0060 保持 60_000。","2. **SPEC-04（信号链退役）**：删除 confirms.mjs 第 10 行 \u0060import { AbortSignal } from 'litenvi-node/lite-browser-timer.mjs'\u0060；importmap 条目、\u0060/vendor/litenvi-node/lite-browser-timer.mjs\u0060 路由与 board.mjs 的 \u0060setInterval\u0060/\u0060clearInterval\u0060 周期垫片按该单 SPEC-04「收敛保留」口径**继续保留**（批量用例的 interval gate 仍依赖），不删。","3. **验证口径**：本单登记的 2 条红灯用例（confirms.test.mjs SC-CONFIRM-11、browser-timer.test.mjs「确认超时：page.clock 触发、释放忙态与重试落盘」）转绿后，完整运行这两个文件与 scripts/tests/ui/batch/batch-agent.test.mjs，\u0060npm run lint\u0060 通过。","","**开源选型（REQ-20260909-015）**：本单不引入新开源库——实现方案是 REQ-20261102-001 已确认的原生 Web API 组合（AbortController + setTimeout），沿用项目既有依赖（playwright / litenvi-node 不变），无 licenses.md。","","","- **行为等价性**：替换后用户可见行为（在途禁用 → 60 秒超时提示 → 按钮恢复可重试 → 迟到响应不改写）与现行真实浏览器行为一致；风险点集中在「settle 后 clearTimeout 的清理纪律」——漏清理会在成功路径残留 60 秒计时器，SC-CONFIRM-34（成功路径推进 61 秒无延迟副作用）是护栏。","- **不越界**：不改服务端、不改其它 action 的请求装配、不动 board.mjs 周期 gate、不迁移其余普通 setTimeout 场景（REQ-20261102-001 范围外事项继续范围外）。","- **流程风险**：REQ-20261102-001 状态是 done 但验收清单未勾、实现不在 dev——本单修复后建议人工复核该单收口链路为何丢失生产改动（避免同类「文档绿、代码无」再次发生）。","","## 实施记录（2026-12-02 开发轮）","","按 design 方案补齐 REQ-20261102-001 未落库的生产实现，只改 \u0060scripts/web/actions/confirms.mjs\u0060：","","- \u0060f_reqOpts\u0060 改为 \u0060f_reqFetch(url, opts, project)\u0060：内部创建 \u0060AbortController\u0060，\u0060setTimeout(CONFIRM_REQ_TIMEOUT_MS)\u0060 到期 \u0060controller.abort(new DOMException('…', 'TimeoutError'))\u0060，\u0060i_fetchApi(url, { …opts, signal }, project).finally(() => clearTimeout(timer))\u0060——请求 settle（成功/失败/超时）后必清计时器，成功路径不残留 60 秒挂起计时器（SC-CONFIRM-34 护栏验证）。五个动作调用点（verify/keep/answer/continue/cancel）改走 \u0060f_reqFetch\u0060；\u0060f_confirmRequestError\u0060 文案映射零改动。","- 删除第 10 行 \u0060import { AbortSignal } from 'litenvi-node/lite-browser-timer.mjs'\u0060 与「无 AbortSignal.timeout 降级」分支；importmap、/vendor 路由与 board.mjs 周期垫片按 SPEC-04「收敛保留」口径未动。","","TDD：登记红灯先复跑确认（SC-CONFIRM-11、browser-timer「确认超时」两例红），实现后两例转绿；全文件 confirms 31/31、browser-timer 3/3、batch-agent 11 例中 1 红（「长标题…完整保留」，在纯 dev 上同样红，属 BUG-20261201-008 登记范围的既有问题，与本单无关）；\u0060npx eslint scripts/web/actions/confirms.mjs --max-warnings 0\u0060 0 错 0 警告。"],"removed":["本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：","- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）","- 引入来源：未定位（排查过程：…）","- （登记时暂空：尚未排查）","**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入","（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道","且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：","MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等","强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /","引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），","未使用开源库的条目不创建该文件。"],"addedOmitted":0,"removedOmitted":0,"hunks":[{"start":4,"rows":[{"k":"ctx","t":""},{"k":"ctx","t":"## 引入来源（源单）"},{"k":"ctx","t":""},{"k":"del","t":"本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）："},{"k":"add","t":"引入来源：REQ-20261102-001（编号经 \u0060atb show REQ-20261102-001\u0060 核验真实存在，状态 done）。"},{"k":"ctx","t":""},{"k":"del","t":"- 引入来源：REQ-… / BUG-…（编号需经 \u0060atb list\u0060 核验真实存在）"},{"k":"del","t":"- 引入来源：未定位（排查过程：…）"},{"k":"del","t":"- （登记时暂空：尚未排查）"},{"k":"add","t":"归因排查过程（证据均可复查）："},{"k":"ctx","t":""},{"k":"add","t":"1. 该单把确认面板 60 秒超时的**测试用例**改写为 page.clock 口径并先期入库：提交 25088868（2026-11-25 19:02，「test: AI 分析阶段修订的确认用例入库」）改写了 confirms.test.mjs 的 SC-CONFIRM-11；同口径的 browser-timer.test.mjs 用例随后也在 dev 上。"},{"k":"add","t":"2. 该单的**生产代码改动**（\u0060f_reqOpts()\u0060 从 \u0060AbortSignal.timeout\u0060 改为 AbortController+setTimeout，并删垫片导入与降级分支——见其 README SPEC-01）从未进入 dev：唯一的开发提交 1eef0cce（2026-11-25 22:29，「fix: 人工确认补交」）只改了一个测试文件（confirm-lock-forms-bug-20261013-001.test.mjs，+42−12）；其 dev-changes.md 也自述「开发变更文件：1 个」，没有任何源码文件。"},{"k":"add","t":"3. 文档与代码矛盾：该单 test-report.md 声称「改 AbortController+setTimeout…f_reqOpts 改 f_reqFetch」，但全仓提交历史检索 \u0060git log --all -S \"f_reqFetch\"\u0060 只命中文档提交，任何代码提交里都没有该函数；当前 dev 的 scripts/web/actions/confirms.mjs 仍保留 lite-browser-timer 的 \u0060AbortSignal\u0060 导入（第 10 行）与 \u0060AbortSignal.timeout\u0060 降级实现（第 56-70 行），全 scripts/web 无任何 AbortController。"},{"k":"add","t":"4. 结论：红灯由 REQ-20261102-001 引入——新口径用例入库时生产实现未随收口落库，dev 长期停留在该单 SPEC-03 预言的「先红」状态（「当前实现不受 page.clock 控制，改写后的用例预期先红；换成 setTimeout 实现后转绿」），其「转绿」一半只在该单当时的工作区发生过，未留存到 dev。"},{"k":"add","t":""},{"k":"ctx","t":"## 根因分析"},{"k":"ctx","t":""},{"k":"add","t":"用人话讲：测试用「假时钟」把 60 秒压缩成瞬间触发，但生产代码的超时计时器不归假时钟管，所以测试里超时永远不来。"},{"k":"add","t":""},{"k":"add","t":"链路细节："},{"k":"add","t":""},{"k":"add","t":"1. SC-CONFIRM-11 用 Playwright 的 \u0060page.clock.install + pauseAt\u0060 冻结时间，点击「确认并继续」后让 HTTP 闸门挂住响应，再 \u0060fastForward(60_000)\u0060 推进 60 秒，然后断言面板出现「请求超时（60 秒无响应）（可重试）」。"},{"k":"add","t":"2. 生产实现（confirms.mjs \u0060f_reqOpts\u0060）给请求挂的信号来自 \u0060AbortSignal.timeout(60_000)\u0060——虽然经 lite-browser-timer 门面导入，但门面在无人 mock 时（信号触发链已随用例改写退役，测试里不再有 \u0060t_mock\u0060）直接透传浏览器**原生** \u0060AbortSignal.timeout\u0060。"},{"k":"add","t":"3. 原生 \u0060AbortSignal.timeout\u0060 的计时在 Chromium C++ 侧实现，不走页面里 JS 可见的 \u0060setTimeout\u0060/\u0060Date\u0060，而 \u0060page.clock\u0060 只接管 JS 可见计时器——\u0060fastForward(60_000)\u0060 推不动它，超时中止在测试时间窗内永不发生。"},{"k":"add","t":"4. 于是 fetch 永远悬挂、\u0060confirmContinueAction\u0060 的 catch 不执行、按钮保持禁用，\u0060#confirmPanelMsg\u0060 停留在点击时清空后的空串；\u0060assert.match('', /请求超时…/)\u0060 抛 \u0060ERR_ASSERTION\u0060——正是观察到的红灯。browser-timer.test.mjs 同口径用例（保持挂起动作）同因红灯。"},{"k":"add","t":"5. 真实浏览器不受影响：真实时间下原生信号 60 秒后照常中止，用户能看到超时提示并可重试。缺陷本质是「实现未跟上已入库的用例口径」，不是功能回归。"},{"k":"add","t":""},{"k":"ctx","t":"## 方案"},{"k":"ctx","t":""},{"k":"del","t":"**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入"},{"k":"del","t":"（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道"},{"k":"del","t":"且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单："},{"k":"del","t":"MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等"},{"k":"del","t":"强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /"},{"k":"del","t":"引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），"},{"k":"del","t":"未使用开源库的条目不创建该文件。"},{"k":"add","t":"按 REQ-20261102-001 README 已确认的规格补齐生产实现，不重新设计、不改用例："},{"k":"ctx","t":""},{"k":"add","t":"1. **SPEC-01/02（实现替换，行为等价）**：\u0060scripts/web/actions/confirms.mjs\u0060 的 \u0060f_reqOpts()\u0060 改为创建 \u0060AbortController\u0060，用 \u0060setTimeout(CONFIRM_REQ_TIMEOUT_MS)\u0060 到期 \u0060controller.abort(new DOMException('…', 'TimeoutError'))\u0060；\u0060controller.signal\u0060 照常放入请求参数；请求 settle（成功/失败/超时）后 \u0060clearTimeout\u0060，不残留计时器。删掉「无 \u0060AbortSignal.timeout\u0060 则降级无超时」分支；\u0060f_confirmRequestError\u0060 文案映射零改动。\u0060CONFIRM_REQ_TIMEOUT_MS\u0060 保持 60_000。"},{"k":"add","t":"2. **SPEC-04（信号链退役）**：删除 confirms.mjs 第 10 行 \u0060import { AbortSignal } from 'litenvi-node/lite-browser-timer.mjs'\u0060；importmap 条目、\u0060/vendor/litenvi-node/lite-browser-timer.mjs\u0060 路由与 board.mjs 的 \u0060setInterval\u0060/\u0060clearInterval\u0060 周期垫片按该单 SPEC-04「收敛保留」口径**继续保留**（批量用例的 interval gate 仍依赖），不删。"},{"k":"add","t":"3. **验证口径**：本单登记的 2 条红灯用例（confirms.test.mjs SC-CONFIRM-11、browser-timer.test.mjs「确认超时：page.clock 触发、释放忙态与重试落盘」）转绿后，完整运行这两个文件与 scripts/tests/ui/batch/batch-agent.test.mjs，\u0060npm run lint\u0060 通过。"},{"k":"add","t":""},{"k":"add","t":"**开源选型（REQ-20260909-015）**：本单不引入新开源库——实现方案是 REQ-20261102-001 已确认的原生 Web API 组合（AbortController + setTimeout），沿用项目既有依赖（playwright / litenvi-node 不变），无 licenses.md。"},{"k":"add","t":""},{"k":"ctx","t":"## 风险与边界"},{"k":"add","t":""},{"k":"add","t":"- **行为等价性**：替换后用户可见行为（在途禁用 → 60 秒超时提示 → 按钮恢复可重试 → 迟到响应不改写）与现行真实浏览器行为一致；风险点集中在「settle 后 clearTimeout 的清理纪律」——漏清理会在成功路径残留 60 秒计时器，SC-CONFIRM-34（成功路径推进 61 秒无延迟副作用）是护栏。"},{"k":"add","t":"- **不越界**：不改服务端、不改其它 action 的请求装配、不动 board.mjs 周期 gate、不迁移其余普通 setTimeout 场景（REQ-20261102-001 范围外事项继续范围外）。"},{"k":"add","t":"- **流程风险**：REQ-20261102-001 状态是 done 但验收清单未勾、实现不在 dev——本单修复后建议人工复核该单收口链路为何丢失生产改动（避免同类「文档绿、代码无」再次发生）。"},{"k":"add","t":""},{"k":"add","t":"## 实施记录（2026-12-02 开发轮）"},{"k":"add","t":""},{"k":"add","t":"按 design 方案补齐 REQ-20261102-001 未落库的生产实现，只改 \u0060scripts/web/actions/confirms.mjs\u0060："},{"k":"add","t":""},{"k":"add","t":"- \u0060f_reqOpts\u0060 改为 \u0060f_reqFetch(url, opts, project)\u0060：内部创建 \u0060AbortController\u0060，\u0060setTimeout(CONFIRM_REQ_TIMEOUT_MS)\u0060 到期 \u0060controller.abort(new DOMException('…', 'TimeoutError'))\u0060，\u0060i_fetchApi(url, { …opts, signal }, project).finally(() => clearTimeout(timer))\u0060——请求 settle（成功/失败/超时）后必清计时器，成功路径不残留 60 秒挂起计时器（SC-CONFIRM-34 护栏验证）。五个动作调用点（verify/keep/answer/continue/cancel）改走 \u0060f_reqFetch\u0060；\u0060f_confirmRequestError\u0060 文案映射零改动。"},{"k":"add","t":"- 删除第 10 行 \u0060import { AbortSignal } from 'litenvi-node/lite-browser-timer.mjs'\u0060 与「无 AbortSignal.timeout 降级」分支；importmap、/vendor 路由与 board.mjs 周期垫片按 SPEC-04「收敛保留」口径未动。"},{"k":"add","t":""},{"k":"add","t":"TDD：登记红灯先复跑确认（SC-CONFIRM-11、browser-timer「确认超时」两例红），实现后两例转绿；全文件 confirms 31/31、browser-timer 3/3、batch-agent 11 例中 1 红（「长标题…完整保留」，在纯 dev 上同样红，属 BUG-20261201-008 登记范围的既有问题，与本单无关）；\u0060npx eslint scripts/web/actions/confirms.mjs --max-warnings 0\u0060 0 错 0 警告。"}]}]}}],"entryFields":[]},{"short":"edca23a","subject":"fix: 既有红灯：confirms 套件 SC-CONFIRM-11「六十秒超时释放忙态」在 dev 上持续失败，原因未排查 BUG-20261202-004","config":[],"tests":[],"api":[],"docs":[],"entryFields":[]}],"config":[],"deps":{"files":[],"added":[],"changed":[],"removed":[]},"tests":[],"api":[],"docs":[{"path":"agent-team-board/data/bugs/BUG-20261202-004/README.md","status":"A"},{"path":"agent-team-board/data/bugs/BUG-20261202-004/design.md","status":"A"}],"entryFields":[],"testBaseline":{"state":"ok"},"testCases":{"total":2,"invalidRefs":[],"added":0,"modified":0,"removed":0,"unknownFiles":0}}
```
