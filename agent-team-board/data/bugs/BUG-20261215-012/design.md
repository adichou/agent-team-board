# 设计 — BUG-20261215-012 发布写回版本号不更新插件清单 plugin.json：npm 包已是 2.0.1，ZCode 插件版本仍显示 2.0.0

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 引入来源（源单）

- 引入来源：REQ-20261212-005（编号已经 `atb list` 核验真实存在）。该需求把「写回版本号并提交」加进动作清单（`f_writeBackStep` / `f_writeBackAndCommit` / `f_writeBackToMain`），范围明确限定为 `package.json` 与 `package-lock.json` 两个文件；此前版本号由人工随版本一起手改（REQ-20261208-001 把包与三份插件清单一起改为 2.0.0），写回自动化后清单落在范围之外，从此每次发布都会落后一个版本。

## 根因分析

以当前 dev 工作区源码为准：

1. **写回范围只有两个文件**：`f_writeBackVersions`（scripts/lib/build-publish.mjs 约 178 行起）读 `package.json` 与 lock，只替换 `[['version']]` 与 `[['version'],['packages','','version']]` 两处路径；`f_writeBackAndCommit` 提交的 pathspec 也只有这两个文件（`i_commitPaths(root,['package.json', …lock])`），`f_versionFilesDirty` 的脏检查同样只看这两个。
2. **三份清单从未被写回**：仓库 dev 上 `.zcode-plugin/plugin.json`、`.claude-plugin/plugin.json`、`.codex-plugin/plugin.json` 的 `version` 均为 2.0.0，最后一次改动是提交 c0fc6804（2026-12-10，REQ-20261208-001 手工改为 2.0.0）；2.0.1 的写回提交 9bd0d86c 只含两个 npm 文件。
3. **ZCode 以清单版本为准**：`~/.zcode/cli/plugins/installed_plugins.json` 登记 `agent-team-board@personal` 为 `2.0.0`，安装路径 `cache/personal/agent-team-board/2.0.0`；个人市场源目录是指向 `/usr/local/lib/node_modules/agent-team-board` 的符号链接，全局包已是 2.0.1 内容，但版本标签取自清单的 2.0.0。

## 方案

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可与 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

- **版本文件清单**：新增一个「版本文件」枚举（`package.json`、lock、三份插件清单中存在者），写回、脏检查、提交 pathspec、main 写回四处共用同一清单，避免再次漏项。替换沿用 `f_replaceVersionIn` 的路径精确替换（只动 `version` 字段），清单没有该字段时跳过并在步骤说明里列出。
- **读取失败口径**：清单读取失败与 `package.json` 读取失败同口径（写回失败、前面不写任何文件）；先全部读入内存再写，保持现有「读失败时未写任何东西」的顺序。
- **预检提醒**：在发布页签自动检查里加一项非阻断提醒——清单 `version` 与 `package.json` 的 `version` 不一致时列出。
- **不引入开源库**：纯文件读写与渲染文字改动，无新依赖。

## 影响面（改动点清单）

「写回版本号」这一步共有四个使用点读「版本文件」清单，四处必须共用同一份清单（package.json、lock、三份插件清单中存在者），否则会再漏：

1. **dev 写回**：`f_writeBackVersions` 读入并替换 `version`（scripts/lib/build-publish.mjs 约 178 行）。
2. **脏检查与提交范围**：`f_versionFilesDirty`（约 273 行）与 `f_writeBackAndCommit` 的提交 pathspec（约 280 行）。
3. **main 写回**：`f_writeBackToMain` 在 main 临时工作树里做同样替换（约 290 行）。
4. **步骤说明**：`f_writeBackStep` 返回给动作清单的 detail（约 316 行）——清单没有 `version` 字段或不是合法 JSON 时跳过该清单并在说明里列出。

另有两处读取面：

5. **发布自动检查**：`i_precheck`（约 679 行）新增非阻断提醒项——清单 `version` 与 `package.json` 不一致时列出（形态同「已完成未挑选条目」提醒行：`ok:true, advisory:true`）。
6. **读取失败口径**：清单读取失败与 `package.json` 同口径——先全部读入内存再写，任何一份读失败时一个文件都不写、写回失败（保持现有「读失败时未写任何东西」的顺序）。

## 既有用例影响核查（反查结论）

按被改动入口反查全部调用方测试文件，逐个核对：

| 既有用例文件 | 是否受影响 | 核查依据 |
| --- | --- | --- |
| scripts/tests/ui/build/publish-writeback-order-req-20261212-005.test.mjs（SC-01~08、SC-10） | 不受影响 | 夹具项目没有插件清单，「存在的清单」为空集——「版本号提交只含 package.json 与 package-lock.json」等断言在修复后依然成立；「版本已一致不产生空提交」（SC-05）由「内容不变不写文件」保证 |
| scripts/tests/ui/build/main-test-precheck-req-20261214-005.test.mjs（SC-01~04） | 不受影响 | 夹具清单版本与包一致（无提醒项产生）；检查行断言按「main 全量测试」标签定位单行，不数检查行总数 |
| scripts/tests/ui/build/build-publish.test.mjs | 不受影响 | 断言请求数与计划 token，不数检查行；夹具无 package.json，不触发版本检查与清单提醒 |
| scripts/tests/ui/build/dep-versions-req-20261213-004.test.mjs、build-local-deps-req-20261116-003.test.mjs | 不受影响 | 同上：检查行按标签定位；夹具无插件清单 |
| scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs（SC-NPM-02） | 不受影响（存量红灯与本单实现无关） | 该例断言真实仓库文件的三份清单与包同版本；当前 2.0.0 ≠ 2.0.1 是存量数据问题（README「说明」节），修复合入后由下一次发布自动对齐，不属本单用例修订范围 |

## 用例设计（红灯用例）

本单登记 4 个红灯用例（scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs），覆盖：正常写回含三份清单（dev 与 main、只替换 version 字段）、坏清单跳过并在步骤说明列明、清单读取失败整体失败不写任何文件、存量不一致时自动检查提醒不阻断。「清单与包版本一致时检查不出现提醒项」并入 SC-01 作为反向断言；「无插件清单的项目行为不变」由既有 REQ-20261212-005 用例继续守护（不重复登记）；「版本已一致不产生空提交」由既有 SC-05 继续守护。

## 风险与边界

1. **待人工确认 — 范围**：三份清单是 ATB 自己作为多宿主插件的结构；其他用 ATB 管理的项目可能没有清单，也可能有别的带版本的文件（如 `Info.plist`、`pyproject.toml`）。本单只覆盖三份标准位置的插件清单，不做可配置的「版本文件列表」；需要的话另立需求。
2. **清单 `version` 缺失时**：只跳过并提示，不自动补字段——补字段属于改变插件清单结构，超出写回的范围。
3. **main 写回**：`f_writeBackToMain` 在临时工作树里对 main 上的版本文件做同样替换，需同样覆盖清单；main 上没有清单时自然跳过。
4. **存量 2.0.1**：修复合入后下一次发布会把清单对齐到新版本；在此之前 ZCode 里仍显示 2.0.0。本机靠目录源符号链接内容已是 2.0.1，不影响使用。
5. **不影响 npm 发布**：npm 只读 `package.json`，清单版本落后不影响 npm 包；影响面是各宿主的插件市场更新判断。

## 实施记录（2026-12-16，dev-14）

全部改动集中在 `scripts/lib/build-publish.mjs`，按方案落地：

1. **版本文件全集（新）**：`f_PLUGIN_MANIFESTS` 常量（三份标准位置清单路径）+ `f_existingManifests`（项目根里实际存在者）+ `f_versionFilePaths`（package.json、lock 存在时、存在的清单）。写回、脏检查、提交 pathspec、main 写回四处共用同一清单，不再各自拼列表。
2. **`f_writeBackVersions` 重写**：保持「先全部读入内存再写」顺序——package.json、lock 之后逐份读入存在的清单，任何一份读取失败（权限等）抛 `无法读取插件清单 <路径>：…`，此时一个文件都没写（与 package.json 读失败同口径）；清单不是合法 JSON 或缺 `version` 字段时跳过该清单（不改、不新增字段）并以 `skipped`（路径 + 原因）返回；健康清单沿用 `f_replaceVersionIn` 只精确替换 `version` 字段。写入顺序 package.json → lock → 清单，任一文件写失败时把本次已写过的文件恢复原文（把既有「lock 写失败恢复 package.json」推广到清单）。
3. **`f_versionFilesDirty` / `f_writeBackAndCommit`**：脏检查与提交 pathspec 都改用 `f_versionFilePaths`；提交仍走 `i_commitPaths`（add -A + commit --only），未改动文件（异常清单）不会进入提交。返回值从「提交号或 null」改为 `{committed, skipped}`，把跳过清单带给步骤说明。
4. **`f_writeBackToMain`**：main 免提交判定从「包与 lock 已一致」扩为「包、lock 与 main 上存在的清单都已一致或无需改动」——main 上的清单按 `git show refs/heads/<main>:<路径>` 读取，损坏或缺 `version` 字段与写回侧跳过口径一致（不算需改动）；main 工作树里走同一 `f_writeBackAndCommit`，`skipped` 一并返回。main 没有 package.json 时整步跳过（现状不变）。
5. **`f_writeBackStep`**：dev 与 main 两侧的 `skipped` 按路径合并去重后附在说明末尾——「；未更新的清单：<路径>（原因）」，多份逐个列出（README 界面设计口径）；失败路径不变（kind: writeback，错误点名清单路径）。
6. **发布自动检查（EXPECT-02）**：`i_precheck` 的版本检查项（npm 发布 / 本地版本包）通过之后追加非阻断提醒项——`f_manifestVersionMismatches` 只读对比存在的清单与包版本，不一致时列 `{label:'插件清单版本', ok:true, advisory:true, detail:'插件清单版本与 package.json 不一致：<路径> <清单版本> ≠ <包版本>…'}`，多份清单在同一提醒项内逐个列出；清单损坏 / 缺 `version` 字段不在检查里提醒（写回步骤会跳过并列明），package.json 缺失或损坏时版本检查项已另行报告、不重复提醒。提醒放在版本检查项的既有 try 块内，通过后包版本一定可读，不引入新的空 catch（`atb/no-silent-catch`）。

验证（v2 口径，只跑 lint 与本单关联用例）：

- `npm run lint`（`--max-warnings 0`）：0 错误 0 警告。
- 本单 4 条登记用例 `node --test scripts/tests/ui/build/publish-writeback-plugin-manifests-bug-20261215-012.test.mjs`：4 pass / 0 fail（开发前红灯，实现后全绿）。
- 受影响既有用例：`publish-writeback-order-req-20261212-005.test.mjs` 9 pass / 0 fail；`main-test-precheck-req-20261214-005.test.mjs` 4 pass / 0 fail。
- 未新增用例，test-cases.md 无需补登记；README 无 `## 规格` 编号清单，规格映射核对不适用。
