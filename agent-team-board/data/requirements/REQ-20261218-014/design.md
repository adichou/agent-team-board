# 设计 — REQ-20261218-014 支持在 package.json 显式声明 ATB 项目语言

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

ATB 目前只凭 typescript 依赖把 Node 项目识别成 TypeScript 项目，用 .mjs 写用例的项目无法表达「我是 JS 项目」。本单让项目在 package.json 用 `"atb": { "language": "js" | "ts" }` 显式声明语言；不写时保持自动检测。

## 方案

（技术选型、接口设计、影响面）

- **统一读取口**：显式声明在语言路由（`scripts/lib/stack-support/lang-router.mjs` 的 `i_getLanguages`）统一读取——先看 `atb.language`，是 js / ts 就按声明路由，否则回落现有自动检测。命中规则：声明 js → 只命中 js（不再因 typescript 依赖命中 ts）；声明 ts → 命中 js 与 ts（与自动识别到 typescript 依赖时相同，TypeScript 项目同时是 Node.js 项目）；Swift 工程文件的识别与声明无关。领取 / 派发提示、分析回执核验、lint 规则指引、覆盖率 / 定时任务 / 发布栈解析都经这一处，不各自读清单。
- **下游三处怎么变**（人工 u2）：
  - 定时任务 `scripts/lib/cron-tasks.mjs` 的 `f_executeRun` 按 `i_getLanguages` 取 Node 系栈清单逐栈跑覆盖率，不需要改代码，结果随路由结果变化（SPEC-09）。
  - 条目覆盖率提取 `scripts/lib/case-coverage.mjs` 的 `i_runCoverage` 只用 `i_getLanguages(root).length` 判「有没有识别出技术栈」，选哪个栈跑由引用文件扩展名决定，不需要改代码，结果不随声明变化（SPEC-08，回归守护）。
  - 发布栈解析 `scripts/lib/build-publish.mjs` 的 `f_releaseStackOf` 取命中栈里第一个带 release-info 的栈；js 与 ts 的 release-info 是同一份实现（ts 再导出 js），不需要改代码，结果不随声明变化（SPEC-10，回归守护）。
- **设置页**：`scripts/server.mjs` 的 `f_detectTaskStacks` 不经语言路由，改为调用同一个读取口后再映射成 stacks（声明 js → 不含 typescript；声明 ts → 含 typescript；其余沿用 typescript 依赖判断），Swift 工程文件识别不变；接口另带一个「识别结果来自显式声明」的标记。页面 `scripts/web/app.js` 的 `f_testRunnerSettingsHtml` 按 stacks 显隐不变，提示行在该标记为真时于技术栈清单后追加固定片段「（来自 package.json 显式声明）」（SPEC-07，人工 u3）。
- **中英文案**：片段作为一条静态词条登记进 `scripts/web/i18n.js` 的静态英文词典——键「（来自 package.json 显式声明）」、译文「(declared in package.json)」；技术栈名（Node / TypeScript / Swift）是标识，照旧不翻译。分析阶段不改业务源码，词条由开发阶段落地，SC-19 守护。
- **非法声明**：只提示、不中断——`atb refine next` 输出一句点名字段路径 atb.language 与允许值 js、ts 的提示；语言值大小写敏感；`atb refine done` 回执侧回落自动检测、不拒绝、不重复提示（人工 u1）。
- **本仓声明**：本仓 package.json 随本单加上 `"atb": { "language": "js" }`，typescript 依赖保留（README Q4 定稿，SPEC-11）。package.json 的「//」登记键只管依赖写法，不需要改。
- **文档**：`skills/references/stack-support.md` 补两种声明写法与不写时的自动检测规则。
- **依赖**：不新增第三方库，无 licenses.md。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

- 分析轮时本仓被识别为 TypeScript，当时的 20 例用例登记为 .test.ts、本机 Node v22.12.0 无法执行，按人工确认的口径以 `--no-red-tests` 声明完成分析；其中 18 例红灯、2 例（SC-15 / SC-16）为回归守护。现已定：用例统一为 .test.mjs，开发阶段已全部转绿。
- 本仓加声明后按 JS 路由，`npm test` 的用例通配是 `*.test.mjs`。本单用例已统一改为 .test.mjs 并入全量测试，不保留 .test.ts（本仓没有配置 TypeScript 测试命令）；分析轮留下的 .test.ts 副本已删除，test-cases.md 与 README 只引用 .test.mjs。
- 本仓声明守护用例（SC-20）写进既有的 scripts/tests/config/package.test.mjs。BUG-20261220-002 原计划把同一条守护加进 package.test.mjs，与本单 SC-20 重复，是否合并由人工在该 Bug 单续跑时决定。
- 回归守护用例 SC-15 / SC-16 在 `refine done` 的红灯核验口径下属绿灯，不满足「每例红灯」；本单按人工许可以 `--no-red-tests` 声明，未经该核验，人工核对时请留意这两例的红绿性质。
- BUG-20261220-001 / BUG-20261220-002（本仓 .mjs 用例被门槛拒绝）依赖本单合回并在本仓加声明后才能登记红灯用例，顺序是先本单、后两张 Bug 单。
- 无声明项目的识别结果不变，由既有用例（refine-stack-mismatch-bug-2026121717、ts-cases-req-20261216-009、test-runner-settings-req-20261218-001）守护。
