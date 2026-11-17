# 测试结果

2026-11-17 本轮修复后，`npm test` 退出码为 0：lint 通过，686 项测试全部通过，失败、取消、跳过、todo 均为 0，耗时约 163 秒。未测量覆盖率。

## 修复内容与原因

- 模型解析直接复用既有快照构建契约，返回 `{ ok, snapshot }`；使用已有 modelId/reasoningEffort 规则，目录不可用时保留显式配置的尚未验证语义。
- 服务用例在内存卷创建日志目录，经真实 CLI 启动并区分启动进程与服务进程。服务启动时固定实例 PID，健康接口与确认任务共用它，避免请求上下文变化造成身份不一致。信号经公共门面投递，分别验证正常和挂起关闭回调的进程退出、拒绝重连和端口释放。
- 修正实际仓库文档、图片及迁移后夹具的源路径，临时项目的逻辑路径保持。
- 修正超时用例的模块路径，使假时钟真正接到 scripts/lib 的生产模块，保留推进 60 分钟、强杀结算和后续派发验证。
- 中文图片占位预期改为与既有输入和英文预期一致的完整路径。
- 构建恢复修复和稳定回归见 BUG-20261110-001。

## 验证证据

前次全量为 679 项中的 661 项通过、18 项失败。修复前本轮重跑实际文档与图片矩阵，分别复现文档读取失败和原路径不匹配。新增构建恢复回归先在“重试成功必须恢复分支浏览快照”断言处失败；首次修正后再暴露“再次刷新仍应停留分支浏览”失败，补充持久化修正后通过。派发、文档、夹具、关停、多实例确认、超时与构建相关文件均实跑，最后全量收敛。

686 比原总数增加 7：原来用例详情文件在加载阶段失败，修复后其中 7 条用例实际执行，替代原 1 条文件级失败记录；另新增 1 条恢复回归。没有删例或跳过。

- 最终命令：`npm test`，退出码 0，686/686。
- 稳定性复核：SC-BUILD-FLOW-12 与 SC-BUILD-RESTORE-01 连续 5 轮，每轮 2/2，均退出码 0。
- `git diff --check` 通过。
- 全量输出保存在本机 `/tmp/atb-repair-full-20261117.log`，不纳入仓库。

## 来源与交付状态

引入来源仍为未定位：已确认当前未提交的模型解析重建及目录迁移有错误，未将其冒认到历史单号。修复按用户授权及特性分支源码免锁规则完成。新 Bug 仍为 submitted；既有构建 Bug 保持 accepted。未代替人工接受、排期、认领或验收，未执行 atb report、源码提交或推送。条目创建时系统自动生成的文档提交为 0fec802，此提交不包含本轮修复。

## 用户复测补充：内测边界异步收尾

用户报告 SC-BUILD-BETA-07 的查询闸门拒绝错误及 08/09 的共享页面导航冲突。本轮修复前单跑边界文件 25/25 通过，另对 07/08/09/12 进行 8 次重复运行也均通过，未稳定复现原日志；不能宣称已经证明这两处代码窗口是原导航冲突的唯一原因。

已确认的代码风险是：导出内容捕获早于上传完成，f_pushWithGate 原来点击后立即返回，测试可能在 ASC 查询消费闸门之前 reject；07/08/12 还缺少推送终态等待。现 helper 先等待页面显示上传后的“等待 ASC 处理…”阶段，再交还闸门；06/07/08/11/12 在 finally 中拒绝查询并验证失败落账，07 的每个矩阵项各自收尾。保留全部导出配置与文件断言，没有加真实睡眠、自动重跑或更改生产逻辑。

验证：`npm run lint` 退出码 0；`node --test scripts/tests/ui/build/build-beta-boundary.test.mjs scripts/tests/ui/build/build-beta-page.test.mjs scripts/tests/ui/build/build-beta.test.mjs` 退出码 0，29/29，0 跳过。07/08/09/12 连续 5 轮，每轮 4/4，共 20/20。本次按已开启 litenvi 的范围规则运行关联文件，没有再次运行全量；前述 686/686 是上一轮全量结果。日志为 `/tmp/atb-beta-cleanup-20261117.log` 和 `/tmp/atb-beta-after-1.log` 至 `atb-beta-after-5.log`。源码仍留特性分支，未提交或推送。

## 用户复测补充：共享页面初始化顺序

用户报告 batch-agent 的“预留前脏文件再次修改后进入页面人工确认”在初始化期间等待 #reqView 超时，DOM 元素存在但隐藏。本轮原文件单跑 15/15 通过，原日志没有稳定复现。代码检查发现清理发生在旧页面退出之前，存在旧文档补写会话快照、后续恢复到 runs 而非 status 的隔离风险。

新增 SC-BOARD-ISOLATION-01，通过浏览器环境的 pagehide 写回固定构造此先后关系。旧代码在同一 t_openBoard 的 #reqView 等待处稳定超时，约 10 秒，错误形态与用户日志一致；修复后通过。这是隔离边界的确定性回归，并不证明原日志一定由 pagehide 或某个已定位业务回调写入导致。

修复在重建卷前先导航到同源 /api/health 文档，结束旧应用页面；在不运行应用脚本的文档中清空 localStorage/sessionStorage，再重建数据卷、种子与故障，最后加载应用。未修改业务快照恢复规则、批次自动提交行为、等待时限或测试范围。

验证：新增回归与 batch-agent 合计 16/16 通过。最终 `npm test` 退出码 0，687/687，失败、取消、跳过、todo 均为 0，lint 通过，耗时约 173 秒；未测覆盖率。全量日志 `/tmp/atb-board-isolation-full-20261117.log`，跑红日志 `/tmp/atb-board-isolation-red-20261117.log`。相比上一轮全量增加 1 条环境隔离回归。代码留特性分支，未提交或推送，条目人工状态未变。

稳定性补充：batch-agent 全文件与新增隔离回归连续 5 轮均为 16/16，退出码均为 0，共 80 次通过。重复日志为 `/tmp/atb-board-isolation-repeat-1.log` 至 `atb-board-isolation-repeat-5.log`。`git diff --check` 通过。

## 2026-11-17：Agent hook 入口与配置守护

按用户确认的范围，Agent hook 从 `hooksDir` 指定目录的 JSON 声明读取入口，不新增 npm bin 命令。ATB 已接入 `hooksDir: 'hooks'`；原 hook 宿主拦截用例移至 `bin/agent/hooks.test.mjs` 并保留既有场景，补充配置字段断言；新增 `bin/agent/codex.test.mjs`，按真实 Codex command 声明执行守卫，验证状态直写被拦截且文件未变。

验证结果：

- atb-eslint-plugin：`npm test` 退出码 0，含全量 lint；433 条测试全部通过。覆盖目录解析、两种 handler 格式、配置读取与字段断言、实际调用 helper、临时脚本复制来源及拒绝未声明脚本等正反场景。
- ATB：`node --test scripts/tests/bin/agent/hooks.test.mjs scripts/tests/bin/agent/codex.test.mjs` 退出码 0，14 条全部通过。
- ATB 全量 `npm run lint` 退出码 1，剩余 6 条诊断：根 package.json 与 eslint.config.mjs 缺少约定守护测试；i18n-wiring 与 receipt-usage-hint 缺公开导入入口；req-detail-testcase 仍导入原生 fs；skill-desc 没有 UI 启动入口。本次 hook JSON 守护与 bin 用例均无诊断，未以此宣称 ATB 全量测试通过。
- 两仓 `git diff --check` 通过；相关 ATB 测试编写和需求分析 skill 结构校验通过。

## 2026-11-17：三仓 lint 整改完结

用户要求检查 ATB、litenvi-node、atb-eslint-plugin 的 lint 并修复错误，并确认新增严格的 config 测试分区。此前报告中的 6 条 ATB 存量诊断已全部处理。

主要变更：配置守护与 config 分区共用实际读取和字段断言的数据来源检查，拒绝路径字符串、假读取对象、局部假配置和未调用函数。三仓补齐或迁移了真实根配置守护。ATB 国际化检查通过真实页面执行，技能检查通过 CLI 帮助和真实打包产物执行，原有要求与断言保留。mock Agent 逐例复位补齐进程门面装配。litenvi-node 原生 FS 边界对照归入原生对照文件，浏览器静态资源经明确排除源码目录的 lite-fs 提供。

保留原生 IO 的具体文件已明确登记：ATB 覆盖率页签使用原生 fs 独立核验报告与 Git 未落真实磁盘；litenvi-node 的原生对照、Node 原生接口身份和真实 socket 验证保留独立观察，未用内存响应替换。

入口分析器仅展开 hook JSON 和明确的脚本复制列表，避免业务数据矩阵导致组合爆炸；保留原分析预算，没有增大预算或跳过错误。ATB 的 test/test:coverage 递归 glob 加引号，避免 shell 在新增浅层配置测试后只展开出两份文件。

最终验证：

| 仓库 | lint | 完整 npm test |
| --- | --- | --- |
| agent-team-board | 退出码 0，无错误和警告 | 691/691，退出码 0 |
| litenvi-node | 退出码 0，无错误和警告 | 262/262，退出码 0 |
| atb-eslint-plugin | 退出码 0，无错误和警告 | 447/447，退出码 0 |

三仓 git diff --check 通过。未执行手工提交或推送，未改写条目状态。
## 2026-11-17 命令钩子与页面测试边界调整

用户确认页面用例只验证 ATB 如何消费 Node 命令结果。本轮为 litenvi-node 的异步分派补齐 `t_onRun`，支持直接返回原始结果、Promise 闸门、回落及包装内置实现。同步入口明确拒绝 Promise，取消或卸载后既不投递迟到结果，也不启动迟到的内置回落；无钩子的命令保留原有执行路径。

ATB 的七条用例改为命令边界提供 TAP、标准错误、退出码和覆盖率表，源码示例与项目数据全部留在内存卷。真实页面、服务端解析、变更行求交、报告保存、Git 留痕、重复生成与滚动恢复继续执行。删除真实 ESM 临时目录、依赖软链接和原生 fs 导入，并移除对应 ESLint 例外。模拟表中的指标只作为输入，不是实测覆盖率。

验证结果：

- 新增回归先复现异步分派绕过钩子、同步误收 Promise；追加回归复现取消后的迟到内置回落，修复后通过。
- ATB 相关页面与配置用例：9/9 通过；最终 `npm test`：691/691 通过，退出码 0。
- litenvi-node 最终 `npm test`：267/267 通过，退出码 0；保留原有真实 Node 执行与覆盖率能力测试。
- ATB、litenvi-node、atb-eslint-plugin 三仓 lint 均通过；本轮未禁用规则或增加例外。`git diff --check` 通过。

改动仍在工作区，未执行手工提交或推送，也未修改条目状态。

## 2026-11-18 配置工厂入参精简复核

已删除 nativeProcessTests、plugins、ignores 三个入参；继续传入时明确报错。原生对照与模块导入例外共用精确文件、模块和理由登记，按工作区最新命名统一为 exceptionFilesAllowModules。内置 atb 插件注册和默认忽略层保留，ATB 不再传入额外插件或忽略项。文件系统例外不能顺带授权子进程，原生进程授权也不豁免本包命令分区和公开导入要求。

三仓 lint 通过。atb-eslint-plugin 全量 452/452 通过，ATB 配置守护 2/2 通过。litenvi-node 全量执行 267 条，266 通过、1 失败：lite-child_process.test.mjs 的“exec 资源清理”观测到 exits=1；单独复核该例通过。该例以 20ms 超时、setImmediate 后卸载、35ms 观察窗构造时序，存在卸载前超时的窗口，本轮未更改其断言或把单独通过当成全量通过。参数精简没有改动子进程执行实现。

另用真实 Linter 只读验证 no-bad-test-patterns 的误报和漏报，提出改进建议，尚未修改该规则或启用它。

## 2026-11-18 测试质量规则启用与架构预检

用户确认按前述建议修正 no-bad-test-patterns，删除 scanPath、所有 exceptionFiles 和断言名称白名单，并默认以 error 启用。具名/别名导入、Node 内置模块双写法、套件与 hook、TestContext helper、Promise 聚合及异常断言消费统一按实际来源判断。最小可读性检查只要求紧邻说明、非空名称和诊断，预期编号及内容质量交由 skill 和评审。未调用函数、恒假分支、return 后代码和只有 expect 没有 matcher 的调用不能补足断言。

存量断言只补充诊断消息，原输入、比较值和断言方法保留。时间用例改为实际信号、明确的操作/截止竞赛和可控超时钟。exec 卸载验证通过 liteChildProcess.t_mock({ timers: liteTimer }) 控制超时，消除真实 20ms 超时与卸载的竞争。去掉睡眠后暴露出 socket 弃连路径内部 Promise 不结算，已修复；请求账本增加 aborted/finished 观测，卸载关闭发出真实 close。

新增并默认启用 no-test-boundary-violations，覆盖可确认的业务函数替换、测试文件依赖、生产依赖测试目录、共享库反向依赖声明命令、模块加载写盘、活账本篡改、命令钩子清理和进程原值恢复。保留可写环境数据及独立调用快照的合法用途。循环检查改用真实 AST，识别包名自引用与再导出，不再扫描字符串载荷，文件变更后缓存失效。动态来源、跨模块回调和任意业务分层不宣称完整覆盖。

第一阶段全量通过：ATB 691/691，litenvi-node 267/267，插件 472/472。架构预检阶段 ATB 首轮 690/691，SC-DISPATCH-15 因 check 要求最终选中而与“开启被拒绝、恢复关闭”冲突；改为真实 click 后保留全部拒绝、配置及副作用断言，派发文件 21/21 通过，最终全量 691/691 通过。

最终验证：ATB npm test 691/691 通过，litenvi-node npm test 267/267 通过，atb-eslint-plugin npm test 521/521 通过，均退出码 0。原生、门面、页面和规则自身用例均未跳过。三仓最终 lint 与 git diff --check 复核通过；未测量覆盖率。没有提交、推送或变更人工状态。
