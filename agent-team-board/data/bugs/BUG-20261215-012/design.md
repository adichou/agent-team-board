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

## 风险与边界

1. **待人工确认 — 范围**：三份清单是 ATB 自己作为多宿主插件的结构；其他用 ATB 管理的项目可能没有清单，也可能有别的带版本的文件（如 `Info.plist`、`pyproject.toml`）。本单只覆盖三份标准位置的插件清单，不做可配置的「版本文件列表」；需要的话另立需求。
2. **清单 `version` 缺失时**：只跳过并提示，不自动补字段——补字段属于改变插件清单结构，超出写回的范围。
3. **main 写回**：`f_writeBackToMain` 在临时工作树里对 main 上的版本文件做同样替换，需同样覆盖清单；main 上没有清单时自然跳过。
4. **存量 2.0.1**：修复合入后下一次发布会把清单对齐到新版本；在此之前 ZCode 里仍显示 2.0.0。本机靠目录源符号链接内容已是 2.0.1，不影响使用。
5. **不影响 npm 发布**：npm 只读 `package.json`，清单版本落后不影响 npm 包；影响面是各宿主的插件市场更新判断。
