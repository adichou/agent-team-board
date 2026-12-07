# 设计 — REQ-20261126-002 默认模式下给用户提供需求/bug 反馈渠道

> 分析轮（2026-12-07）先落方案要点供开发轮细化；人可随时批注。规格与界面以 [README.md](./README.md) 为准，用例与红绿结果见 [test-cases.md](./test-cases.md)。

## 背景

用户在任意被管理项目的看板里发现 ATB 产品本身的问题时，没有直达 agent-team-board 项目的反馈渠道，Bug 反馈也缺可定位日志。现状核实与痛点见 README「背景」「痛点」。

**实施顺序**：本单开发排在 REQ-20261206-002（beta 模式）完成之后；beta/默认模式判定口径引用该条并以其确认后的规格为准。

## 方案

（以下为分析轮锚点，开发轮可细化但不得偏离 README 规格 SC-01 至 SC-08。）

- **入口与面板（前端）**：顶栏 `.top-actions` 内「＋ 新建」左侧新增「反馈」按钮（建议 id `#btnFeedback`）；右侧侧拉面板（建议容器 `#feedbackPanelWrap`，字段 `#fbType/#fbTitle/#fbDesc/#fbBanner/#fbSubmit/#fbErrorText/#fbTitleHint/#fbLogNote`，与 ui-demo.html 及用例选择器契约一致）。可见性：默认模式且当前项目非 ATB 项目时显示——服务端在既有项目/健康接口载荷里下发「当前项目是否 ATB 项目」与反馈目标信息，前端据此渲染（含 SC-02 的切换显隐与 SC-08 的 beta 隐藏）。
- **落单通道（服务端）**：新增反馈创建接口（建议 `POST /api/feedback`，沿用 `?project=` 绑定与 `i_AtbError` 错误语义）。服务端按 SC-05 识别标准在注册表（`REGISTRY_PATH`）中定位 agent-team-board 项目（根下同时有 `scripts/atb.mjs`、`name=agent-team-board` 的 package.json、已初始化的 `agent-team-board/data`；多个命中取注册表顺序第一个），复用 `i_createItem` 在其 dataDir 落单（状态 submitted，不提供创建并接受）。
- **Bug 日志采集**：服务端只读截取两来源末尾（各最多 500 行，超长在头部标注已截断）：看板服务日志（`atb serve` 传入的日志路径，缺省 `/tmp/agent-team-board.log`；serve 守护 spawn 时经环境变量把路径传给 server 进程）与当前项目板根 `runtime/logs/perf.log`；写入条目目录 `logs/` 下一个文本附件（头部含来源标注与采集时间，来源缺失/为空标注「（无内容或不可读）」），README 现象节末尾追加引用行。创建与日志写入一次完成，失败整单不落。
- **文案与语言**：全部新增文案按「中文原文为键」同步 EN 静态词条（`scripts/web/i18n.js`），并跑 i18n 相关测试（BUG-20260912-001 基线）。
- **影响面**：`scripts/server.mjs`（新接口 + 项目识别 + 日志采集）、`scripts/web/`（入口、面板、action、i18n）、`scripts/atb.mjs`（serve 守护传递日志路径）；不改 `/api/new` 与新建面板。

### 补充锚点：SC-09 / SC-10 复制反馈信息（2026-12-07 用户补充，尚未实现）

- **按钮与显隐（前端）**：`#fbBanner` 下方新增「复制反馈信息」按钮（建议 id `#fbCopy`，默认隐藏）；由 `f_renderFeedbackBanner` 在目标条进入「未识别」态时显示，其余两态隐藏。
- **复制文本的来源（服务端）**：新增只读接口（建议 `POST /api/feedback/text`，沿用 `?project=` 绑定），接收与提交反馈相同的表单，返回整理好的纯文本，**不创建条目、不写任何文件**。文本放在服务端拼，是因为 Bug 的日志（看板服务日志、当前项目 perf 日志）只有服务端读得到；日志截取复用 `f_readTailLines` 与 `f_collectFeedbackLogs`，保证与 SC-04 附件同口径。
- **写入剪贴板（前端）**：复用 `scripts/web/app.js` 既有的 `f_copyPlain`（`navigator.clipboard` 优先，不可用时降级）。成功 toast「已复制，请粘贴发给 agent-team-board 开发者」，失败 toast「复制失败」；面板不关闭。
- **前置校验**：标题为空时前端拦截并复用 `#fbTitleHint` 必填提示，不发请求。
- **版本号**：取服务端所在安装的 `package.json` 的 `version`。
- **文案与语言**：新增词条按「中文原文为键」登记 `scripts/web/i18n.js`（按钮、成功与失败提示、复制文本内的固定字样）。
- **影响面**：`scripts/server.mjs`（一个只读接口）、`scripts/web/`（按钮、action、i18n）；不改 `/api/feedback` 的落单行为，不改 SC-01 至 SC-07 的既有实现。

**开源选型（REQ-20260909-015）**：自研。理由：全部能力（注册表定位、`i_createItem` 落单、文件截取、既有前端面板组件复用）均在本仓既有实现内有直接对应物，无引入外部库的必要，也未复制任何库源码；不创建 licenses.md。

## 实施记录（开发轮，2026-12-07）

按上方锚点实现，落点与锚点一致，有两处按实现细化：

- **服务端（scripts/server.mjs）**：新增 `POST /api/feedback`（紧邻 `/api/new`，沿用 `?project=` 绑定与 `i_AtbError` 400 语义）；识别标准逐项核对（scripts/atb.mjs 文件、package.json name=agent-team-board、项目根下 agent-team-board/data 目录），按注册表顺序取第一个命中；落单复用 `i_createItem`（状态 submitted，不提供创建并接受），Bug 日志附件写入条目目录 `logs/feedback-logs.log`（固定名，每条反馈独立目录不碰撞），附件引用行随描述在创建时一次写进 README 现象节末尾；日志写入失败即回滚删除条目目录与 runtime/status 状态文件（整单不落，计数器不回退与防碰撞跳号同口径）后报错；创建留痕复用 `i_commitItemCreation`（目标项目非 git 仓库等失败不阻断创建）。日志来源两处：看板服务日志路径经 serve 新传的 `ATB_SERVICE_LOG` 环境变量（atb.mjs 守护 spawn 注入，缺省 /tmp/agent-team-board.log），当前项目 perf 日志按 `?project=` 解析的板根 runtime/logs/perf.log；各取末尾最多 500 行、超长在头部标注已截断、缺失/为空标注「（无内容或不可读）」，全程只读。`/api/health` 新增 `feedback` 载荷：`target`（提交目标 {root, name} 或 null）与 `atbRoots`（注册表内全部满足识别标准的项目根），供前端显隐与目标条渲染。
- **前端**：顶栏 `.top-actions`「＋ 新建」左侧新增 `#btnFeedback`（次级按钮，初始 hidden）；`#feedbackPanelWrap` 侧拉面板与「＋ 新建」同形态（`#fbBanner/#fbType/#fbTitle/#fbTitleHint/#fbDesc/#fbLogNote/#fbErrorText/#fbSubmit`）。入口显隐由 `renderFeedbackEntry(health)` 按「mode 非 beta 且 state.project ∉ atbRoots」判定，随注册表重拉（boot / 项目切换）刷新，显示不依赖 target 可识别；健康读取失败（null）恒隐藏（无法排除 beta）。目标条复用 `.proj-banner` 三态（确认中 / 提交目标：agent-team-board（路径）/ 未识别警示），警示态不禁用提交——按 SC-05 一律交服务端拒绝并给指引。标题为空前端拦截（必填提示可见、零请求，SC-06）；提交中按钮禁用；成功 toast「已反馈到 agent-team-board：<单号>」并关面板；失败错误行面板内展示、输入保留。Esc 链加入反馈面板层；数据通道为 items action 新增 `submitFeedbackItem` 薄壳。文案全部经 scripts/web/i18n.js 登记中英双语（静态 16 条 + 动态 3 条：目标条路径、成功 toast 单号、日志写失败原因），顺带补齐新建表单此前缺词条的「Bug（BUG）」「一句话说清这条需求 / Bug」。
- **验证结果**：`node --test scripts/tests/ui/requirements/feedback-channel-req-20261126-002.test.mjs` → 7 例中 6 绿（SC-01/03/04/05/06/07）；定向 eslint（server.mjs / atb.mjs / app.js / i18n.js / application.mjs / project.mjs / items.mjs / 本单用例文件）0 错误 0 警告；既有用例回归通过：i18n 接线（3）、新建表单提交（3）、项目切换/注册表（22）、项目初始化 + i18n toast（5）、单号防碰撞、创建留痕、任务页 i18n、serve beta 模式（合计 13）。
- **发现已确认用例缺陷（已交回分析）**：SC-02 用例第 98/102 行引用 `i_SEL.projectSel`，但 scripts/tests/lib/req-selectors.mjs 登记的键名为 `projectSelect`（同指 `#projectSel`），`i_SEL.projectSel` 为 undefined——红灯阶段 SC-02 因 `#btnFeedback` 缺失先在首条断言失败，该缺陷被红灯掩盖；实现后用例在 selectOption 处报「expected string, got undefined」无法执行到显隐断言。按「用例问题先交回分析修订、开发不改用例侧文件」规则走 `atb return-analysis` 交回（修订建议：用例改用 `i_SEL.projectSelect`，或分析确认后在 i_SEL 登记 `projectSel` 键名）。

## 实施记录（第 3 轮开发：SC-09 / SC-10 复制反馈信息，2026-12-07）

按上方「补充锚点」实现，两处按已确认用例的硬约束细化：

- **复制走 GET，不走 POST**：锚点建议 `POST /api/feedback/text`，但 SC-09 / SC-10 用例断言复制全程零 POST 请求（创建请求语义）。实现改为 `GET /api/feedback/text`（scripts/server.mjs，紧邻 POST /api/feedback）：表单（type / title / description）经查询参数传入，返回服务端整理好的 `{ text }`——Bug 的两来源日志只有服务端读得到，文本在服务端拼保证与 SC-04 附件同口径。接口只读：不创建条目、不写任何文件，表单校验与落单接口同口径（type 枚举、标题必填）。
- **复制文本内容**（f_buildFeedbackText）：依次为「【agent-team-board 反馈】」头、类型（需求 / Bug）、标题、描述（可留空不落行）、`agent-team-board 版本：<package.json version>`（f_feedbackVersion 读服务端所在安装的 package.json，不可读以「未知」占位）、采集时间（ISO）；Bug 类型末尾整段复用 f_collectFeedbackLogs（与附件同口径，需求类型不含「日志」字样）。前端薄壳为 items action 新增 `fetchFeedbackText`（GET，query 由调用方 encodeURIComponent）。
- **按钮存在性而非显隐**：`#fbCopy` 由 `f_renderFeedbackBanner` 经 `f_syncFeedbackCopyButton` 动态创建/移除（内容区首行、`.btn fb-copy` 次级样式、创建时即绑点击）——未登记护栏断言「目标可识别时面板内没有复制按钮」按 DOM 元素计数（count=0），仅隐藏不满足，按钮必须只在未识别态存在。首帧英文文案由面板打开的 atb:overlay-open 同步翻译覆盖（按钮创建先于派发）。
- **防呆与提示**：标题为空点复制 → `#fbTitleHint` 必填提示可见、零请求（与 SC-06 同口径）；取文失败或剪贴板写入失败 → toast「复制失败」（isErr），面板不关闭、已填内容保留可重试；成功 toast「已复制，请粘贴发给 agent-team-board 开发者」。写剪贴板复用 f_copyPlain（clipboard 优先、execCommand 降级）。
- **文案与语言**：新增静态词条 2 条（复制反馈信息 / 已复制，请粘贴发给 agent-team-board 开发者），失败 toast「复制失败」沿用既有词条（BUG-20261126-004）；复制文本本体是剪贴板内容不属界面文案，不进词典。
- **验证结果**：本单用例 12/12 全绿（红灯 4 例先红后绿：SC-09a/b/c、SC-10，红灯点均为「复制按钮缺失」；SC-01～07 既有 7 例与未登记护栏「目标可识别不显示复制按钮」同步绿）；定向 eslint（server.mjs / app.js / i18n.js / items.mjs / 本单用例文件）0 错误 0 警告；既有用例回归：i18n 接线（4）、新建表单提交与项目初始化（2）、操作 toast 中英往返幂等（2）全绿。

## 风险与边界

- **依赖条目未先行**：REQ-20261206-002 若最终口径与本单理解有出入（尤其 beta 判定与「默认模式不支持导入 agent-team-board 项目」），本单入口可见性逻辑按其口径修订；SC-08 用例在其落地后补。
- **目标识别歧义**：识别标准只认「ATB 开发仓库签名」，不认名字相近的普通项目；识别不到时入口仍显示、提交明确报错（SC-05），避免静默吞反馈。
- **日志敏感性**：日志只取末尾且只读，不扩散整文件；perf 日志为本地留存数据，随条目目录进 git 前须由维护者按既有流程审阅（条目创建留痕口径不变）。
- **并发与重复提交**：提交中禁用按钮防重复；服务端落单走既有单号锁（`.locks/config.lock`）与防碰撞探测，无新并发面。
