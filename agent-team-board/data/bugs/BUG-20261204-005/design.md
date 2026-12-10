# 设计 — BUG-20261204-005 定时测试失败：SC-01 留存时就不存在的文件条目不拦下上报 等 269 条用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

本 Bug 是定时全量测试（REQ-20261030-001）在 2026-12-04T01:30:00.000Z 运行（runId cr-mx8b3peu-c03n）后自动登记的，269 条失败不是单一引入点，经 dev 分支 `git log -S` 定位 + 工作区实跑核实，归到三个源单（单号均经 `atb list` 核验真实存在）：

- 家族一（约 251 条）：REQ-20261201-012「去掉批次概念：AI 分析与 AI 开发各是一个实时 loop」——提交 26c602fe 移除了 `refine create` / `batch create` / 暂停恢复等批次入口，但未同步迁移仍按批次流程编写的存量用例（bin/agent、bin/tasks）与界面用例（ui/*）。
- 家族二（17 条）：REQ-20261203-001「测试复验按文件类型选择运行器」——提交 e0ba8f16 给 `scripts/lib/commit-store.mjs` 新增 `./task-settings.mjs`、`./core-base.mjs` 相对导入，守卫的传递依赖闭包扩大，而 scripts/tests/lib/mock-agent.mjs 钩子夹具的模块拷贝清单（MODULE_COPIES）未同步。
- 家族三（1 条）：REQ-20261203-003「定时任务去掉变异测试部分，全量测试加上分支覆盖率统计」——提交 f4de343d 把 `--experimental-test-coverage` 同时写进 `test` 与 `test:coverage`，与 AGENTS.md 质量基线（`npm test` 不含覆盖率参数）及既有护栏用例 scripts/tests/config/package.test.mjs 冲突。
- 附带发现（不计数）：SPEC-10 失败重跑机制随 REQ-20261203-003 引入，但在定时运行现场从未取得过结果（12-01、12-02、12-04 三次运行一致，两轮全空、零转绿）——现场失效原因未定位，与家族三同源单但属执行面缺陷。

## 根因分析

**家族一：机制移除留下了测试债。** REQ-20261201-012 的产品语义已经落地（`refine next` 直接领取、服务器对 `refine create` / `refine pause` 返回「批次机制已移除」错误，界面已改为实时 loop 面板：无暂停按钮，有在途卡片与「启动新一轮」），但约 251 条旧用例的输入与断言仍锚定旧机制。三种表现：

1. 直接调用已移除命令：mock 终端断言 `refine create` / `batch create` 退出码 0，现在命令返回 1 + 指引文案（baseline-stale-entries SC-01/04/08/09、case-registration SC-06 等实跑核实）。
2. 解析已移除命令的 JSON 出参：夹具对 `refine create --json` 的错误文本做 `JSON.parse`，抛「Unexpected end of JSON input」（refine-verification f_setup 45 条，实跑核实 SC-01）。
3. 断言批次界面元素：点「开始」后期望 `#refinePause` 可见、或期望批次暂停/恢复文案，实时 loop 面板已无这些元素，Playwright 5 秒超时（refine-agent、tasks SC-TASK-02 实跑核实）。登记时多行错误块被记成空消息「|-」，215 条空消息失败大多属本家族。

**家族二：夹具拷贝清单跟不上守卫依赖闭包。** mock-agent.mjs 的钩子夹具把守卫复制进非 Git 临时插件根再执行（MODULE_COPIES = state-guard.mjs、lib/commit-store.mjs、lib/publish-flow.mjs）。e0ba8f16 之后 commit-store.mjs 顶部多了 `import { i_loadTaskSettings } from './task-settings.mjs'` 与 `import { i_dataDirFrom } from './core-base.mjs'`，副本里没有这两个文件，守卫模块加载即抛错、进程以非 2 退出码结束；宿主钩子分发只认退出码 2 为拦截，其余一律按放行——守卫在夹具世界被整体短路。于是：Write/Edit 未先读文件时穿过钩子、被 litenvi-node 工具自身的「先读后写」检查拦下（错误「File has not been read yet…」，与守卫无关，属工具层），apply_patch 穿过钩子后因补丁上下文不存在抛「找不到补丁上下文」，Bash 裸提交穿过钩子真实执行、断言「应被拦截」失败。拦截与放行语义本身没有变，变的是夹具让守卫根本没跑起来。

**家族三：需求落地与既有护栏正面冲突。** AGENTS.md 质量基线写明「交付前 `npm test` 全量必须通过（不含覆盖率参数，不以覆盖率失败）」，覆盖率统一经 `npm run test:coverage` 按需采集；package.test.mjs 的护栏断言固化了这一口径。f4de343d 为给定时全量补分支覆盖率与耗时统计，把 `--experimental-test-coverage` 同时加进两个脚本——需求目标（定时覆盖率统计）与实现手段（改 `npm test`）错位，撞上受护栏保护的全量命令。定稿口径（2026-12-04 续跑，与 REQ-20261203-003 已确认用例对齐）：回退 `test` 脚本改动恢复基线形态，定时任务侧机制不动（仍唯一一次 `npm test`、统计取自其输出），参数移除后输出无覆盖率报告时按该单 SPEC-05 记「本次未采集到分支覆盖率」；耗时统计不依赖覆盖率参数照常。

**附带发现：重跑机制现场失效（待定位）。** f_rerunFailures 对每个失败文件组执行 `node --test --test-name-pattern '^<用例名>$' <文件>`，按 TAP 输出对账。分析在主仓以同参数、同门面（litenvi-node 透传原生 spawn）复刻，单条命令正常返回 TAP 并能解析出 `not ok` 结论；而三次定时运行两轮全部「未取得结果」、passedOnRerun 恒为空——说明失效与定时服务进程的运行现场相关（环境变量、工作目录、进程状态或当时代码版本），仓库内测试无法稳定复现，需在定时环境加注记定位。该缺陷不改变 269 条失败的真实性（抽样全部可稳定复现），但削弱了「复跑转绿即移出」的降噪能力。

## 方案

**开源选型（REQ-20260909-015）**：本单是测试债清偿与夹具修复，全部使用仓库现有设施（node:test、Playwright、litenvi-node、atb-eslint-plugin），不引入新库，无需维护 licenses.md。

按家族分四步，顺序即优先级：

1. **家族一（主体）**：把批次流程用例迁移到实时 loop 口径——
   - 命令类：夹具准备改用现行领取链路（`refine next --by <owner>` 开轮 + 条目 accepted 预置），删除/改写对 `refine create`、`batch create`、`refine pause` 的成功断言；确需验证「已移除命令的负向反馈」的，断言现行错误指引文案。
   - JSON 出参类：`f_setup` 等夹具不再解析 `refine create --json`，改从 `refine next --json` 取 runId 与运行上下文。
   - 界面类：按现行面板改元素断言（开始按钮 → 在途卡片/统计行/「启动新一轮」/提示词区；暂停元素断言删除或改为「不存在暂停入口」的负向断言），场景语义（领取-回执-收口、挂起-确认-续跑等）保持原单验收意图。
   - 迁移红线：只换机制不放宽断言；原单的异常分支（回执被拒、终止、确认续跑等）必须保留等价覆盖。
2. **家族二**：mock-agent.mjs 的 MODULE_COPIES 补齐 `scripts/lib/task-settings.mjs`、`scripts/lib/core-base.mjs`；同时新增一条防线用例（本单分析已登记红灯）：按拷贝清单装配守卫副本并真实执行状态直写拦截，断言副本可加载（隐含闭包完整）且返回拦截退出码 2——今后守卫依赖再扩大时该用例先行红灯提醒同步清单。17 条受影响守卫用例的断言不改，夹具修好即转绿。
3. **家族三**：`package.json` 的 `test` 脚本移除 `--experimental-test-coverage`，恢复引号递归形态（对齐 AGENTS.md 基线与 package.test.mjs 护栏）；`test:coverage` 保留覆盖率参数。定时任务侧不动：维持 REQ-20261203-003 已确认机制——全量命令保持 `npm test` 且只执行一次，覆盖率与耗时统计取自这一次输出，不另起第二遍采集；参数移除后输出无覆盖率报告时按该单 SPEC-05 已确认行为记「本次未采集到分支覆盖率」，耗时统计解析 TAP `duration_ms` 照常（2026-12-04 续跑定稿口径，替代原「改经任务侧另起装配」的写法——那会与其「只跑一次」用例冲突）。若人工后续希望定时运行仍带覆盖率，另行立单安排（如 `npm test -- --experimental-test-coverage` 单次透传），本单不做；反向取舍（放宽基线让脚本自带参数）如被选择须同步修订 AGENTS.md 与 package.test.mjs 并在发布文档说明——默认不采用。
4. **附带发现（EXPECT-04，诊断注记留痕口径）**：在定时重跑执行处加现场留痕（每次重跑 spawn 的退出码、输出长度、错误摘要入 rerun 注记，已随开发轮实现于 cron-tasks.mjs f_runNodeTest / f_rerunDiagnose），让「未取得结果」可诊断；「两轮全空」的根因需下次定时运行据注记实证——若注记指向代码缺陷，由人工决定是否另立新单修复，不在本单追加规格。

## 残码与范围裁定（2026-12-05 交回分析轮）

开发轮实跑发现 9 条登记用例的失败成因与原家族归类不符，且 269 条之外另有一条 dev 基线即红的用例，交回分析裁定。以下结论全部在本单工作区以源码核对 + 真实执行验证（代表用例实跑：SC-SETTING-04 失败于 `#rtSave` 停在禁用态、SC-REQ-DETAIL-09 失败于「💬 讨论」菜单项 30 秒不出现、SC-BATCH-COMMIT-01 失败于页签集合缺「AI 测试」）。

### 裁定一：讨论引用 3 条（SC-REQ-DETAIL-09、SC-REQ-DETAIL-15、SC-48）断言已删能力——删除用例，并清理 app.js 菜单残骸

REQ-20261201-005 已确认删除讨论模块（含右键讨论引用菜单，其实施记录明写「app.js 删除……右键讨论引用菜单（块标注机制保留——待确认计划装饰复用）」），兄弟用例 SC-REQ-DOC-01/02/03 已随该单删除。但 app.js 的删除作业只摘掉了动作层函数，菜单残骸整链还在并全局挂接：

- `scripts/web/app.js`：右键菜单链路完整保留——`f_resolveDocSelection`（选区→引用映射，内部调用已删的 `items.docSelLines`，悬空）、`docCtxMenuEl` 单例与 `f_closeDocCtxMenu` / `f_openDocCtxMenu`、`f_onDocCtxDiscuss`（调用已删的 `app.copyDocumentReference`）、`f_onDocCtxMenu`（调用已删的 `app.docContextAvailable` 与 `buildDocRef`）以及 `document.addEventListener('contextmenu', f_onDocCtxMenu)` 全局监听；另有一行孤儿注释「讨论引用格式：相对路径:行号」。右键文档时处理器在悬空调用处抛 TypeError、菜单永不出现——这就是 3 条用例红灯的机制。
- `scripts/web/style.css`：`.doc-ctx-item` 三段样式（约 2224–2238 行）随菜单失去唯一消费方。

**口径：3 条用例删除**（依据 REQ-20261201-005 规格——行为已取消，与该单删 SC-REQ-DOC-01/02/03 同据），残码按上列清单清理，**块标注机制（`parseDocBlocks` / `docBlockMatches` / doc-pending 待计划装饰）必须保留**。删除后无需替代用例：「文档右键不再有自定义菜单」属无入口形态，由残码清理验收（页面无 `doc-ctx-menu` 元素、grep 无 `docSelLines` / `docContextAvailable` / `copyDocumentReference` / `buildDocRef` 悬空引用）与既有护栏（requirements-tab-restore 等）共同守护。清理为开发轮实施，本分析轮不动源码。

### 裁定二：上架目标 6 条（SC-SETTING-04/05/17/18、SC-SETTING-TARGET-01、SC-SETTINGS-LAYOUT-02）断言的是在用能力——用例与断言一律保留，恢复被删的桥接函数

开发轮原判断「断言 REQ-20261201-005 已确认删除的能力」**不成立，予以更正**。证据链：

- 服务端 `/api/build-publish/config` 完整在用：`scripts/lib/build-publish-api.mjs` 的 GET/POST 都支持 `releaseTargets` 读写并透出 `ascConfigured`，文件头注释明写「设置页『上架目标』分区读写共用本接口」（REQ-20260929-004 引入）。
- 配置的消费方全部在保留的构建模块：`scripts/lib/publish-flow.mjs` `f_publishStepsFor`（目标为 App Store 时版本计划切六步并加「内测」门禁）、`scripts/lib/build-publish.mjs`（发布检查按目标增加「ASC 上架状态」检测项）、`scripts/web/actions/build.mjs`（内测入口按目标门禁）。设置页保存成功文案「版本计划页签与发布检查按新目标即时生效」描述的就是这些在用行为。
- 断裂点仅在动作桥：`scripts/web/actions/settings.mjs` 的 `loadReleaseTargetSettings` / `saveReleaseTargetSettings` 调用 `window.ATBActions.release.fetchPublishConfig` / `savePublishConfig`，而这两个包装函数原在 `actions/release.mjs` 内，REQ-20261201-005 按模块整文件删除时把它们一并带走（`bridge.mjs` 挂载清单本就没有 release 域）。REQ-20261201-005 的影响表未列任何 settings 用例——设置页这半段属删除作业留下的悬空残码，不是被取消的行为。

**口径：6 条用例保留、断言一字不放宽**（其对应规格 REQ-20260929-004 / REQ-20261025-001 / REQ-20261031-004 仍有效）；开发轮在保留域恢复两个包装函数（如并入 `actions/homepageRepo.mjs`——它已在调同一接口，或由 settings 域自持），恢复后 6 条自然转绿。归属更正：这 6 条原归入家族一，实际成因是 REQ-20261201-005 残码，家族一迁移主体相应减为约 242 条。

### 裁定三：SC-BATCH-COMMIT-01（269 条之外）纳入本单一并同步

`scripts/tests/ui/batch/batch-commit-retire.test.mjs` 的 SC-BATCH-COMMIT-01 断言任务模块模式页签恰为「AI 分析 / AI 开发 / AI 总结 / AI 翻译 / 定时任务」，实测失败于页签集合多了「AI 测试」——REQ-20260908-024 于 2026-12-04 20:11（+0800）合入 dev，晚于本单定时运行（09:30），故不在 269 条清单。性质与家族一完全相同（实现推进后存量断言未同步）。

**口径：纳入本单。** 修订动作 = 页签集合断言加入「AI 测试」（用例守护意图「无批量 Commit 残留」不变，集合比对本就是无序的，非放宽）；其余两条 SC-BATCH-COMMIT-02/03 不受影响。纳入理由：本单目标即「先恢复全量测试绿」，该例已在 dev 基线稳定复现，若不处理，下次定时运行会为这条已知差异另立重复条目；开发轮实施修订并随本单转绿验证。

## 风险与边界

- 家族一涉及约 30 个测试文件、251 条用例的机制迁移，工作量集中且容易夹带断言弱化——评审时按「迁移 diff 不得删除或放宽与批次无关的断言」把关；lint 与既有护栏用例（case-registration 的登记门槛测试、refine-verification 的核验合同测试）本身也在迁移范围，改完后它们仍须守住所约束的行为。
- 家族二的防线用例是静态装配 + 真实子进程执行，注意在用例收尾清理临时目录、不残留常驻资源；不要为绕过入口检查把行为测试降级为纯源码字符串扫描。
- 家族三动 `package.json` scripts 属于根清单改动：`npm test` 形态被 package.test.mjs 与 AGENTS.md 双重锚定，两个口径必须同步改，不能只动一处。
- EXPECT-04 的现场差异在仓库测试外，无法在本单内闭环验证；本单交付止于诊断注记留痕，根因需下次定时运行实证。覆盖率口径已定稿（对齐基线、任务侧机制不动），如需让定时运行继续带覆盖率属新条目范围（建议见 README EXPECT-03 待确认）。
- 修复完成前，定时任务每天仍会自动登记/追加同类失败条目；本单收口后下次运行应转绿，若仍出失败按新增明细归因，不并入本单。

## 实施记录（2026-12-05 续跑开发轮）

接续停放现场完成收口，全部改动只落在条目工作区。分四块：

1. **EXPECT-05 现场接续与复验**（停放现场已有未提交改动，核对与裁定一致后保留）：
   - 上架目标桥接恢复：`scripts/web/actions/settings.mjs` 设置域自持 `f_fetchPublishConfig` / `f_savePublishConfig` 两个薄壳（经既有 `i_fetchApi` 走 `/api/build-publish/config`），替换原 `window.ATBActions.release.*` 悬空调用；6 条上架目标用例断言一字未改全部转绿（settings 20/20、target-isolation + layout 5/5）。
   - 讨论引用菜单残码清理：app.js 右键菜单链路（`f_resolveDocSelection` / 菜单单例 / `f_onDocCtxDiscuss` / `f_onDocCtxMenu` / document contextmenu 监听 / 孤儿注释）、app.mjs 与 application.mjs 的 `closeDocCtxMenu` 挂接、style.css `.doc-ctx-item` 三段样式全部移除；块标注机制（`parseDocBlocks` / `docBlockMatches` / doc-pending）保留（grep 7 处命中）。3 条断言已删能力的用例删除（requirements-detail SC-REQ-DETAIL-09/15、worktree-drawer SC-48），文件内其余用例照家族一口径迁移。
   - 验收 grep 全过：`ATBActions.release` / `docSelLines` / `docContextAvailable` / `copyDocumentReference` / `buildDocRef` / `doc-ctx-menu` / `doc-ctx-item` 在 scripts/web/ 均 0 命中。
   - SC-BATCH-COMMIT-01：页签集合断言已含「AI 测试」（随 BUG-20261204-001 提交 965970e3 入库），本工作区 4/4 绿。
2. **SC-DISPATCH-17 修复（本轮唯一产品源码改动，重归因）**：登记表归家族一「派发链路迁移」，实跑定位真实成因是产品缺陷——REQ-20261125-005（提交 882e8bd6，`git log -S "tasksChanged && state.view === 'runs'"` 定位）给主轮询加了 `f_refreshCronTasks`，定时数据**首次到达**即整板 `f_renderBatchDrawer()`：进入任务模块时 cron 数据尚无缓存（eager 刷新只拉 dispatch 数据），首轮轮询数据落定恰在用户开始交互之后，整板重建把派发页未保存的输入草稿与焦点一并抹掉，违背 REQ-20261031-004「轮询签名不变不重建面板、不覆盖尚未保存输入」的既有收敛口径。修复（scripts/web/app.js）：`f_refreshCronTasks` 的渲染按消费方分流——`cron` 页签展示任务列表，保持整板重绘；`refine` / `develop` 只有顶部「定时测试运行中」横幅消费运行状态，新增 `f_syncCronBanner()` 就地替换横幅节点并重绑终止按钮（横幅无变化时无操作）；其余子面板（codex/test/summary/translate）无 cron 数据消费，不再动 DOM。断言一字未改，dispatch.test.mjs 21/21 转绿。引入来源：REQ-20261125-005（单号经 `atb list` 核验存在）。
   - **连带修复（同类缺口，SC-06 / SC-08 复红暴露）**：去掉 cron 首到整板重建后，refine-hold-continue 的 SC-06 / SC-08（登记 269 之一，停放迁移后已绿）复红——原先这两例靠 cron 首到重建「顺带」刷新 AI 分析概况区的待确认队列横幅，自身无重绘触发（确认清单变化只驱动置顶卡片区 #confirmArea，不驱动面板 overview 横幅）。按 confirms.mjs 契约注释「清单任务页置顶卡片与队列横幅共用」补齐：新增 `f_syncConfirmQueueBanner()` 并接入 `f_renderConfirmArea`，确认清单变化时按现行面板数据就地替换概况区横幅并补绑条目跳转（AI 分析 / AI 开发两模式；启动区形态无横幅槽位不插入）。该两例断言一字未改转绿（6/6）。
3. **家族一迁移主体与家族二、三**：此前开发轮停放提交（0f8e3a39 / 4f70bb29 / 1916504a）已完成——家族二 MODULE_COPIES 补齐 + 防线用例、家族三 `test` 脚本回退、EXPECT-04 重跑诊断注记、约 30 个测试文件的批次链路迁移。本轮全量复验（bin/agent 137/137、bin/tasks 82/82、config/package + 防线用例 8/8、UI 分区全量）。
4. **验证命令与结果**（详见 test-report.md）：`npm run lint` 0 错误 0 警告；受影响 56 文件逐组实跑全绿；UI 分区全量连带回归 1113 例 1111 通过，2 例失败（drawer-tabs-row SC-REQ-TABSROW-05、retire-batch-settings SC-05）经两文件各自连续 3 次单独实跑 0 失败确认为加载竞态，且不在 269 清单、文件未被本单改动。本单未新增用例，test-cases.md 无需补登记。

## 实施记录（2026-12-05 接续复验轮，run-20261205-788）

第二次交回分析后的重新认领轮。本轮不改用例、不改本单实现，工作有三项：

1. **认领时 dev 同步冲突解决**：认领触发系统自动 `git merge dev`（MERGE_HEAD 6496b869，即 REQ-20261204-001 合回后的 dev），冲突两文件按「两侧语义并存」解决并 `git add`（merge 完成态未提交，留系统收口处理）：`scripts/lib/cron-tasks.mjs`——本单 EXPECT-04 的重跑诊断（`f_spawnErrorText` / `f_rerunDiagnose` / `roundSpawns`）与他单的 `stages.rerun` 进度落账（`fileIndex` / 注释块）并存；`scripts/web/app.js`——本单 SC-DISPATCH-17 的按消费方分流渲染保留，其上追加他单新增的 `f_patchCronStageElapsed()` 就地已用毫秒刷新行（阶段视图只渲染在定时任务页签与全局面板，与分流不冲突：非 cron 子面板无 `[data-cron-stages]` 节点，该函数为无操作）。合并对本单上轮全部改动文件零覆盖（`git diff ORIG_HEAD -- <file>` 逐文件 0 差异——dev 侧已含相同内容）。
2. **269 清单全量复验**：lint 0 错 0 警；bin/agent 203/203、bin/tasks 132/132（两分区全量，含防线用例与 package 护栏）；269 清单 ui 文件 40 个按组分批实跑全部通过；合并交互面（dispatch / refine-hold-continue / confirms / cron-coverage-duration）抽验通过。逐项命令与退出码见 test-report.md「2026-12-05 接续复验轮」节与 runtime/dispatch/runs/run-20261205-788/reverify-inventory.md。
3. **发现他单 i18n 回归并交人工决策（hold）**：REQ-20261204-001（d0757f58）给 `scripts/web/i18n.js` 的 EN_DYNAMIC 新增 `'◇ 秒': '$1s'`，反向（en→zh 往返）编译出的锚定正则是 `^(.+?)s$`——中文模式下任何以字母 s 结尾的界面文本被改写为「… 秒」（实测 `src/feature.js` → `src/feature.j 秒`、`.test.mjs` → `.test.mj 秒`；DOM 探针证实同一 `f.path` 的 title/文本节点被改写而 `data-confirm-diff` 原样，损坏点在 i18n 文本/属性改写层）。269 清单内 SC-22（ui item-delete-tests）因此稳定红灯；269 清单外另有 4 例同因红灯（confirms SC-CONFIRM-07、item-delete SC-08、req-detail-testcase SC-CASES-TAB-01、retire-batch-settings SC-06），均已在主仓 dev 基线（6496b869）复现同签名，与本单改动无关。是否在本单内修复该缺陷属范围取舍（design「残码与范围裁定」口径由分析轮裁定新增范围；EXPECT-04 先例为「由人工决定是否另立新单」），按仓库规则 hold 交人工，证据与备选最小修复方案见 runtime/dispatch/runs/run-20261205-788/i18n-regression-evidence.md。另：他单 cron-stage-run SC-02 在 4 文件批组下失败、单独复跑绿，dev 基线同批组同败，属他单用例自身负载竞态，不涉本单。

## 实施记录（2026-12-05 i18n 修复轮，run-20261205-790）

hold q1 人工裁定（复工）：授权在本单内修复 i18n 退化模板缺陷，不另立新单（SC-22 属 269 清单，不修无法收口）。本轮只做这一处产品源码改动，不改任何用例：

1. **修复（scripts/web/i18n.js）**：`ZH_PATTERNS` 反向（en→zh）词典编译处新增过滤——英文模板去掉 `$N` 占位符与空白后剩余字面量不足 3 个字符的词条不参与反向往返。全 681 条 EN_DYNAMIC 中恰跳过 5 条，全部为「占位符 + 单字符字面量」退化类（'◇ 秒': '$1s'、'◇ 分 ◇ 秒': '$1m $2s'、'◇ 小时 ◇ 分': '$1h $2m'、'◇ 天': '$1 d'、'◇ 小时': '$1 h'；后两条为早期提交 6f2ead600 带入的同类缺陷，本轮一并根因清除）。锚点=3 的边界词条（'$1 min' 等）保留。正向词典不受影响；时长文案由渲染层按当前语言重渲染，往返缺口无实际感知面（cron-duration-whole-round 用例断言本就兼容两种形态）。
2. **验证**：修复前基线实跑受影响 4 文件 5 败（与 788 轮证据一致），修复后 5 例全部转绿（SC-22、SC-08、SC-CASES-TAB-01、SC-06、SC-CONFIRM-07）；lint 0 错 0 警；bin/agent 203/203、bin/tasks 132/132、config 护栏 7/7。逐项命令与退出码见 test-report.md 本轮节与 runtime/dispatch/runs/run-20261205-790/i18n-fix-verification.md。
3. **新增明细归因（不并入本单）**：269 清单外发现 SC-SITE-I18N-01（ui site-i18n 顶栏切换往返）dev 基线既有红——REQ-20261204-001 同提交（d0757f58）在 EN 新增 `'等待中': 'Pending'`，与既有 `'待接受': 'Pending'` 撞英文值，反向精确表 ZH_EXACT 按文件序后者覆盖前者，zh→en→zh 往返后需求筛选档回不到「待接受」（HEAD 快照实跑复现同败；Node 探针证实 HEAD 与修复版 `t('Pending')` 同返回「等待中」，与本轮 ZH_PATTERNS 改动无关）。机制为精确表撞值，不属 hold 授权的退化模板缺陷；该用例不在 269 清单，修复涉及词典反查歧义策略取舍，按 design「若仍出失败按新增明细归因，不并入本单」口径留档，待另立新单或人工裁定归属。

## 归因记录（2026-12-07 分析轮：12-06 定时运行追加失败）

本轮领取缺失原因「缺验收说明」——README 顶层缺以「验收」开头的节。本轮补「验收说明」节（汇总各 EXPECT 验收口径与现场实证），并对 12-06T23:30Z 运行（cr-mxch5gpp-of65）追加的 5 条失败做归属裁定。本轮不改源码、不改任何测试文件、无新登记用例。

**269 清单现场验收实证**：12-05T14:30Z 运行（cr-mxaieyw7-dc9i，本单修复 773f78ea 合回 dev 后触发）保留失败 269 → 1，唯一失败 SC-SITE-I18N-01 不在 269 清单（REQ-20261204-001 引入，后由 BUG-20261205-005 修复）——EXPECT-01/02/03/05 现场零复现。EXPECT-04 现场：12-05 与 12-06 两次运行 rerun.rounds=2 且 passedOnRerun 各留痕一条复跑转绿（「8.8 AI 测试分区文案中英文同步」，runs.json 可核）——此前 12-01/12-02/12-04 三次「两轮全空」现象消失，注记留痕与现场复跑均达验收。

**追加 5 条失败的归属裁定（均不在 269 清单、与本单改动文件零交集，不并入本单）**：

| 用例 | 定位方式与引入提交 | 归属 | 2026-12-07 复验 |
| --- | --- | --- | --- |
| analysis-test-result-req-20261124-007 SC-01/02/03（点 `#filterBar [data-filter="accepted"]` 30 秒超时） | git bisect（好端 c6c738c1 实测绿、坏端 HEAD 实测红，收敛 6 轮）：c593c764（REQ-20261206-002「ATB 支持 beta 模式」feat，改 server.mjs/launch-mode.mjs/app.js/index.html/style.css/i18n.js） | REQ-20261206-002 引入的回归 | 最新 dev（33185eb8）仍稳定红 |
| SC-BUG-004-08 语言按钮连点两下停在中文（期望 #btnLang 文本 EN、实得「中」） | git bisect（好端 c6c738c1 实测绿、坏端 HEAD 实测红，收敛 6 轮）：8e7677f1（REQ-20261126-002「默认模式下给用户提供需求/bug 反馈渠道」feat，改 app.js +143 / i18n.js +24 / index.html +48 / server.mjs +139） | REQ-20261126-002 引入的回归 | 最新 dev（33185eb8）仍稳定红 |
| SC-03 beta 模式缺省端口 7777（serve-beta-mode-req-20261206-002） | 单跑未复现（当前 dev 同命令 10.1 秒通过）；该文件即 REQ-20261206-002 自己的验收用例 | REQ-20261206-002 自身（全量并发竞态为推断，非实证） | 单跑绿 |

bisect 证据要点（命令与判据）：临时工作树 `git worktree add /tmp/atb-bisect-1206`（用后已清理，主仓与本单工作区未动），探针 `node --test --test-name-pattern "^SC-BUG-004-08" scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs` 与 `^SC-01 最近一次成功上报覆盖旧摘要且重读不重跑$`（对应文件 analysis-test-result-req-20261124-007.test.mjs），退出码作 good/bad 判据。SC-08 组坏端边界 8e7677f1（其父 e93ece48 实测绿）；analysis 组坏端边界 c593c764（其父 7725b3c4 实测绿）。辅助排除：analysis 测试文件与其依赖夹具（lite-board/req-selectors/mock-agent）在 7418c217..HEAD 区间未被任何提交修改；夹具页面裸开探针（同款看板数据、无 analysis 用例专属装配）筛选档可见可点——失败只在用例专属装配路径出现，页面本身渲染正常。

回归修复安排（原单回修或另立 Bug）属范围取舍，按 EXPECT-04 先例由人工决定；如另立新单，定时任务自动登记承接。dev 在本轮时点后仍在前进（REQ-20261126-002 于 12-07 20:05 追加一轮开发），两处回归是否被顺带修复需下次定时运行或人工复验。

## 实施记录（2026-12-07 续开发复验轮，run-20261207-840）

上一轮分析（补「验收说明」节）后重新认领的复验轮。本轮按用例文档「交接要点」执行：不改源码、不改任何用例、无新登记用例，只做全量复验并上报。工作区为停放复用的旧工作区（HEAD d0f2fcac，含 12-05 修复合回 773f78ea 与后续他单改动，工作区干净无未提交改动）。

**复验结果（全部在本工作区实跑）**：`npm run lint` 退出码 0（0 错误 0 警告）；本单登记防线用例（guard-fixture-closure 两文件）7/7 绿；bin/agent 分区 245/245、bin/tasks 分区 158/158、config/package 护栏 7/7 全绿；UI 抽验——EXPECT-05 六条上架目标用例 + SC-BATCH-COMMIT-01 组 29/29 绿（settings / settings-target-project-isolation / settings-layout / batch-commit-retire 四文件）、269 清单 tasks 组 72/72 绿（tasks / refine-agent / dispatch / refine-hold-continue / item-delete-tests 五文件）、refine-verification 迁移文件与 BUG-20261204-009 菜单用例组 16/16 绿。269 清单本轮抽验零复现。

**EXPECT-05 讨论菜单清理裁定已被后续单替代（重要口径更新）**：本单 2026-12-05 轮按当时裁定清理了讨论引用右键菜单残码；其后 BUG-20261204-009（独立登记的 Bug，2026-12-06 由人工预期驱动修复并合入 dev，提交 534c86a5 / dab2e32d）**恢复了**该右键菜单入口，其条目文档明示「REQ-20261201-005 的删除裁定对本入口作废」。故 EXPECT-05 验收条件中「页面上不存在 doc-ctx-menu 元素」「grep 无 docSelLines / docContextAvailable / copyDocumentReference 悬空引用」三条对讨论菜单部分不再适用——当前 grep 命中的是恢复后的在用实现而非残码；被本单删除的 3 条用例（SC-REQ-DETAIL-09/15、SC-48）保持删除，其行为覆盖已由 BUG-20261204-009 自己的两个专属测试文件（doc-ctx-menu-bug-20261204-009.test.mjs 与 -qa 变体，本工作区实跑绿）承接，终态自洽、本单无需回补。EXPECT-05 的另一半验收（上架目标桥接恢复）仍然成立并已复验：`ATBActions.release` 在 scripts/web/ 为 0 命中，块标注机制（parseDocBlocks / docBlockMatches）保留，六条上架目标用例断言一字未改全绿。

**已知范围外红灯（不属本单，归属裁定见上节）**：analysis-test-result-req-20261124-007 SC-01/02/03 在本工作区仍红——成因是 REQ-20261206-002 的 c593c764（beta 模式）回归（该提交在本工作区历史内），2026-12-07 分析轮已逐条 bisect 归因裁定不并入本单；本单对该文件的 269 清单原失败（SC-01～04 的批次链路成因）已随家族一迁移转绿，SC-04 本轮实跑通过。两处回归的修复安排由人工决定，不由本单动手。

## 归因更正与范围变更（2026-12-09：SC-03 并入本单）

**更正上节结论。** 2026-12-07 分析轮把 SC-03 beta 模式缺省端口 7777 记为「单跑绿、现场未复现、全量并发竞态（推断）」并裁定不并入本单。该推断不成立：失败与并发无关，原因已查明并稳定复现。

**根因。** 用例文件 `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` 的两个辅助函数在“不传端口”时，把测试进程的环境原样传给被启动的 `serve`：

- `f_defaultServe`：`baseEnv = { ...process.env, ATB_REGISTRY, PATH }`，显式展开继承了 `process.env.ATB_PORT`（文件第 118 行附近）。
- `f_betaServe`：经钩子夹具世界执行 `node …/atb.mjs serve`，同样会拿到测试进程环境里的 `ATB_PORT`（`ATB_PORT=8888` 时可复现 12-06 的报错，见下表）。

而 `serve` 选端口的优先级（`scripts/atb.mjs` `f_serveCmd`）是：`--port` → 环境变量 `ATB_PORT` → 按模式取缺省值。用例想验的是第三档“缺省值”，却让第二档抢先生效。

**为什么只在定时任务里失败。** 定时任务由看板服务拉起（`scripts/lib/cron-tasks.mjs` 用 `spawn('npm', ['test'], { cwd, detached })`，不传 `env`，完整继承服务进程环境）。`serve` 启动守护进程时注入 `ATB_PORT` 和 `ATB_MODE`，所以 beta 看板（7777）拉起的定时任务里带着 `ATB_PORT=7777`。在普通终端里手动跑没有这个变量，所以“单跑绿”。

**复现（2026-12-09，命令 `node --test --test-name-pattern="SC-03" <该文件>`）。**

| 环境 | 结果 | 报错 |
| --- | --- | --- |
| 无 `ATB_PORT` | 通过 | — |
| `ATB_PORT=7777` | 失败 | 命令启动（默认模式）缺省端口应保持 8888，实际 7777（与 cr-mxfe61sy-se4r 一致） |
| `ATB_PORT=8888` | 失败 | 源码启动（beta 模式）缺省端口应为 7777，实际 8888（与 cr-mxch5gpp-of65 一致） |

当前运行中的看板进程环境核实为 `ATB_PORT=7777`、`ATB_MODE=beta`。

**范围变更。** 经用户决定（2026-12-09），SC-03 的用例缺陷并入本单修复，不再另立单、也不转 REQ-20261206-002。12-06 那轮的另外 4 条失败（analysis-test-result 3 条、SC-BUG-004-08）的归属裁定不变。

**方案（待开发轮落实）。**

- 只改测试代码，不改业务代码。`serve` “环境变量 `ATB_PORT` 优先于缺省值”是 REQ-20260908-004 的既有行为，保持不动。
- 两个辅助函数在“不传端口”时，从子进程环境中剔除 `ATB_PORT` 与 `ATB_MODE`；显式传端口时照常设置 `ATB_PORT`。
- 新增一条专属用例（登记在开发轮）：在测试进程环境里预设 `ATB_PORT` 为一个无关值，断言 SC-03 所依赖的辅助函数传给 `serve` 的环境不含它。这条用例先红后绿，作为本项修复的红灯证据。
- SC-03 本身（REQ-20261206-002 的用例）的断言一字不改，只改它调用的辅助函数。

## 分析记录（2026-12-09 第二轮：EXPECT-06 防线用例登记）

上一节方案第 3 条的专属用例按分析轮职责改在本轮登记（红灯用例登记本属分析阶段交付，开发轮只落实修复使其转绿）。本轮动作与结果：

- 在 `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` 末尾追加本单防线用例 SC-BUG-20261204-005-01（`testDefaultPortIgnoresInheritedAtbPortEnv`）：自注入 `ATB_PORT=7777` / `8888` 两轮环境，各以两种启动方式（node 源码入口 / 安装形态 atb 命令）启动不带端口参数的 serve，经守护进程 spawn 账本断言缺省端口不受环境影响（beta 7777 / default 8888），finally 恢复环境原值——红灯确定性成立、不依赖外部环境。
- 登记时实跑（条目工作区）：该文件 8 例 7 绿 1 红，红灯断言「注入 ATB_PORT=7777 时命令启动（默认模式）缺省端口应保持 8888，实际 7777」与 12-09 定时现场（cr-mxfe61sy-se4r）报错同型；`ATB_PORT=7777 ATB_MODE=beta` 环境下单独复跑既有 SC-03 报错与现场逐字一致。lint：本文件 `npx eslint` 与全仓 `npm run lint` 均 0 错误 0 警告。
- 未动部分：SC-01 ~ SC-07 断言一字未改；`f_betaServe` / `f_defaultServe` 的剔除修复留给开发轮（上一节方案，判据 8/8 绿）；业务代码零改动（EXPECT-06d）。
- 用例登记与运行证据详见 test-cases.md「2026-12-09 分析轮新登记的红灯用例」节与 EXPECT-06 具体用例节。

## 实施记录（2026-12-09 EXPECT-06 开发轮，run-20261209-881）

按上一节方案落实，全部改动只在 `scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` 的两个辅助函数，SC-01 ~ SC-07 与防线用例断言一字未改，业务代码零改动：

1. **`f_betaServe`（源码启动）**：不传端口时，在 serve 调用期间把测试进程环境里的 `ATB_PORT` / `ATB_MODE` 临时剔除、finally 恢复原值。原因：宿主 Bash 的子进程环境按 `liteProcess.env` 快照，而 mock 世界未显式给 env 时它与测试进程环境单轨同源，`i_createMockAgent` 的 env 覆盖只能改值不能删键，临时剔除是唯一真实「从子进程环境剔除」的落点。
2. **`f_defaultServe`（命令启动）**：不传端口时按按键过滤重建子进程环境副本（`Object.fromEntries` 过滤掉两个变量，其余照常继承）；显式传端口时照常设置 `ATB_PORT`。剔除分支用过滤重建而非对展开自 `process.env` 的副本做成员赋值——静态契约 `atb/no-unrestored-process-state-in-test` 把「对进程环境派生对象的成员赋值」按进程状态修改核对原值恢复登记，字面量构造形态与其口径一致（首轮实现的 `env.ATB_PORT = String(port)` 成员赋值被该规则拦下，已按其意图改写，未动任何 lint 规则或配置）。

**验证（全部在条目工作区实跑）**：

- 修复前：该文件 8 例 7 绿 1 红，红灯即登记的 SC-BUG-20261204-005-01（断言「注入 ATB_PORT=7777 时命令启动（默认模式）缺省端口应保持 8888，实际 7777」，与登记逐字一致）——先红落实。
- 修复后：`node --test scripts/tests/bin/tasks/serve-beta-mode-req-20261206-002.test.mjs` 8/8 绿（退出码 0）；`ATB_PORT=7777 ATB_MODE=beta node --test --test-name-pattern "SC-03 beta" <同文件>` 绿（定时现场同款环境）；`ATB_PORT=8888 <同命令>` 绿（12-06 现场反方向）。
- lint：本文件 `npx eslint` 与全仓 `npm run lint`（`eslint . --max-warnings 0`）均退出码 0。
- EXPECT-06c（由 beta 看板拉起的定时任务里该用例不再失败）按口径待下次定时运行实证；EXPECT-06d 已满足——`scripts/atb.mjs` / `scripts/server.mjs` / `scripts/lib/launch-mode.mjs` 零改动。
