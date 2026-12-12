# 设计 — BUG-20261211-002 beta 看板应能查看和使用所有项目（方便开发调试），当前选中普通项目页面空白；默认模式应只列出非 agent-team-board 项目

> 由 Agent 在 /dev 开发前补充，人可随时批注。分析轮（2026-12-11，run-20261211-084753-f862）已填「引入来源」与「根因分析」；「方案」由开发轮细化。

## 引入来源（源单）

本 Bug 由哪个需求 / Bug 引入？登记时可暂空或写「未定位」，修复阶段必须归因（三选一，禁止编造）：

- 引入来源：REQ-20261206-002（编号经条目目录核验真实存在：agent-team-board/data/requirements/REQ-20261206-002）。该条规格 SC-04 把 beta 模式定义为「项目仅限 agent-team-board」，且规格只覆盖导入 / 初始化 / 深链三个入口、未覆盖健康接口的项目列表下发；其用例使用只含允许项目的独立注册表，掩盖了两种模式共用注册表时「列表可见但点不开」的真实表现。反馈入口的 beta 恒隐藏行为同源（REQ-20261126-002 SC-08 依赖同一前提）。

## 根因分析

两种运行模式共用同一份项目注册表（`~/.agent-team-board/projects.json`，环境变量 `ATB_REGISTRY` 可重定向），但「列表下发」与「使用许可」两侧口径不一致：

1. **列表下发侧**：`scripts/server.mjs` 的 `/api/health` 原样返回 `f_loadRegistry().projects`，`defaultProject` 也直接取注册表第一个（`f_defaultProjectRoot`），均不感知运行模式；前端下拉框（`scripts/web/app.js` 的 `f_renderProjectSel`，数据源 `scripts/web/actions/app.mjs` 的 `projectSelectionModel`）拿到的就是这份全量列表。于是 beta 看板列出点不开的普通项目、默认看板列出不让用的 agent-team-board 项目。
2. **使用许可侧**：模式闸门 `f_assertProjectAllowedByMode` 挂在导入（`/api/register`）、初始化（`/api/init`）与 `?project=` 深链（`f_resolveProject` 显式分支）三个入口上：beta 拒绝普通项目（400「beta 模式仅支持 agent-team-board 项目…」），默认模式拒绝 agent-team-board 项目。列表里出现的项目一旦被选中或深链打开，就走到这个闸门被拒——页面停留错误态（beta 选中普通项目空白、默认选中 agent-team-board 不可用）。
3. **反馈入口侧**：`scripts/web/app.js` 的 `f_renderFeedbackEntry` 用 `health.mode !== 'beta'` 在 beta 模式下一律隐藏入口。这是 REQ-20261126-002 交付时的保守口径（当时 beta 只有 agent-team-board 一个项目，入口必然隐藏）；beta 项目范围放开后该判断失去依据，反而挡住开发调试中验证反馈功能。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

（开发轮细化。分析轮核实的实现锚点，全部为既有代码的既有形态，不引入新依赖：）

- **服务端**（`scripts/server.mjs`）：`f_assertProjectAllowedByMode` 删除 beta 拒绝普通项目分支（默认模式拒绝 agent-team-board 的分支与文案保持不变）；`/api/health` 的 `projects` 与 `defaultProject` 按模式过滤下发（默认模式不含 `f_isAtbProjectRoot` 判定为 agent-team-board 的项目，过滤只作用于下发结果，不读写注册表文件；被过滤空时 `defaultProject` 为 null，让既有 `/api/board` 无项目空态通道自然承接）。
- **前端**（`scripts/web/app.js` / `scripts/web/i18n.js`）：`f_renderFeedbackEntry` 去掉 `health.mode !== 'beta'` 模式判断（显隐仅按「当前项目是否 ATB 项目」）；beta 徽标 title 中文原文与 i18n 词条（键「beta 模式：源码启动的 ATB 开发看板，仅支持 agent-team-board 项目」）更新为「beta 模式：源码启动的 ATB 开发看板，可查看和使用所有项目」（英文词条同步）。下拉框与空态引导不新增界面（`f_renderProjectSel` 的空态占位与 `#noProjectCard` 引导卡沿用既有形态）。
- **用例**（分析轮已就位）：修订 `testBetaOnlyAcceptsAtbProject` → `testBetaAcceptsPlainProjects`；新增 7 例红灯用例（SC-01～SC-07，见 test-cases.md 与三个测试文件）。REQ-20261206-002 与 REQ-20261126-002 条目文档中被推翻规格的说明已同步加注。
- **复工收口轮落位调整（2026-12-12，run-20261212-947）**：与 dev 同步来源分支时，dev 的 BUG-20261211-003 已把项目解析收敛进 `lib/project-resolve.mjs`（唯一模式闸门 + 深链判定）。冲突解法：本单语义改到收敛后的唯一落点——lib 拆出共享判定 `i_isAtbProjectRoot`、删除 beta 拒绝分支（默认模式拒绝与文案不变），server.mjs 保留下发过滤 `f_visibleProjectsByMode` 并以薄代理委托 lib；同时修复一处合并回归（注册表路径注入 `i_setProjectRegistryPath`：spawn 出的看板请求期读不到入口 env，逐请求读会误落默认主目录并播种 cwd 污染下发列表，取径改为「进程环境 → 注入值 → 默认主目录」三级）。依据与复验见 test-cases.md「复工收口轮实测」。

## 风险与边界

- **beta 将对普通项目开放全部写操作**（任务、状态、收口合回等），与默认模式读写同一批项目数据——这是「方便开发调试」的直接结果，人工已确认知悉；调试期提交的测试反馈会真实落单，需在看板上自行删除。
- **过滤只动下发、不动注册表**：默认模式的列表过滤不得增删注册表 `projects` 与 `removed`，否则切回 beta 后项目丢失（SC-02 用例以注册表文件快照逐字比对把关）。
- **defaultProject 必须与列表同口径**：被过滤场景下若仍指向 agent-team-board 项目，页面打开会深链加载被拒项目、停留错误态（SC-04 用例把关）。
- **既有拒绝文案保持不变**：默认模式对 agent-team-board 项目的导入 / 初始化 / 深链拒绝行为与文案是 REQ-20261206-002 SC-05 的既有交付，本单不改（SC-02 伴随断言把关）。
