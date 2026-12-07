# 设计 — BUG-20261207-007 atb apidocs 命令组没写进总 --help，也没登记到看板命令注册表

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261201-006（文档与翻译增加 API 文档检测），提交 `47e44b87`。该单在 `scripts/atb.mjs` 里加了 `apidocs` 的分发和它自己的用法文本，但没有改总帮助 `USAGE`，也没有改 `scripts/lib/cli-registry.mjs`。
- 源单状态（登记时）：in-progress，Agent 已完成、等待人工确认。是否驳回该单的完成、改在本单修复，由人工决定。

## 根因分析

登记时已定位到的线索（修复阶段复核）：

- 总帮助是一段手写的固定文本 `USAGE`（`scripts/atb.mjs` 第 90 行起），`atb --help` 直接打印它，不会自动包含新命令。新增命令时必须手工加进去，这次漏了。
- 命令注册表 `scripts/lib/cli-registry.mjs` 是看板「命令」页的唯一事实源，同样是手工维护，这次也漏了。
- 没有测试拦住：`cli-registry.mjs` 文件头注释说注册表与 CLI 的同步由 `scripts/tests/req-20260920-004.test.mjs` 保证，但这个测试文件在当前仓库里已经找不到；现在引用该单号的测试只有 `scripts/tests/ui/commands/commands.test.mjs`，登记时跑了一遍，14 例全过，没有报出 `apidocs` 缺失。

## 方案

（待修复阶段补充。）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 分析复核（2026-12-07，refine 阶段实测）

登记时定位的线索全部复核属实，并补齐了三处漏改的精确位置：

- 总帮助：`scripts/atb.mjs` 第 90 行起的手写 `USAGE` 字符串，`f_main` 开头（第 286 行）原样打印。现有段落含 `docscheck`（第 196–203 行）与 `skillscheck`（第 205–212 行），无 `apidocs` 段。`atb --help` 在读取数据目录之前就打印退出，实测输出 131 行、0 处 `apidocs`。
- 注册表：`scripts/lib/cli-registry.mjs` 的 `f_CLI_GROUPS` 数组现有 13 个分组（data / item / batch / run / hold / confirm / refine / summary / translate / docscheck / skillscheck / query / serve），无 `apidocs` 组。该数组被 `scripts/server.mjs` 两处消费：`GET /api/cli/commands`（第 2854 行，`i_visibleGroups()` 只下发非 agentOnly 分组）与 `POST /api/cli/run`（第 3068 行，`i_validateRunRequest()` 白名单校验，未注册一律 400「未注册命令」）。
- apidocs 用法文本：`scripts/atb.mjs` 第 1653 行起的 `API_DOCS_USAGE`，列出 6 个子命令；第 1730 行起实际存在并分发第 7 个子命令 `draft-prompt`，用法文本没有它。
- 同步测试缺口：文件头注释说「注册表与 CLI 的同步性由 scripts/tests/req-20260920-004.test.mjs 兜底」，该文件已不存在；现行 `scripts/tests/ui/commands/commands.test.mjs` 只测看板页面交互，不断言注册表与 CLI 命令面双向一致，所以三个缺口都没有测试报错。本单的用例（见 test-cases.md）补上 `apidocs` 组的登记断言，但「注册表与全量命令面双向比对」的一般性同步测试仍缺，属待确认扩展，不在本单范围内实现。

**agentOnly 口径（修复按此执行，人工不同意请批注）**：`apidocs` 全部 7 个子命令都是 Agent 会话工作流命令——`issue / done / fail` 需要 Agent 手里的 RUN-ID，`start / draft-prompt` 的产物是交给 AI 的提示词，`show` 缺省读最新 run；人工侧的对应操作（启动查漏补缺、逐条决断差异、定稿入库）已由看板「文档与翻译」页的专属接口承接（`scripts/server.mjs` 第 2323 行 `POST /api/build/docs-api/finalize` 等经 `i_finalizeApiDocs`、`by: 'board'`）。因此整组按 REQ-20260922-001 既有做法标组级 `agentOnly`：注册表登记全部命令，看板「命令」页隐藏，网页下发被拒文案为「AI Agent 会话工作流命令」。这与 `summary` / `translate` / `docscheck` / `skillscheck` 四组的现行登记完全同构。

## 风险与边界

- 注册表里怎么登记要看这组命令的用途：`start / issue / done / fail` 需要 Agent 会话里的执行编号，人工在看板上执行没有意义，可能应按 REQ-20260922-001 加 agentOnly；这一点留到修复阶段按既有做法核对。
- 加进总帮助后，接口文档初稿（修好 BUG-20261207-006 之后）会自动带上这一组。
