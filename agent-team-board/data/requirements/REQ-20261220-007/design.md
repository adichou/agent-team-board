# 设计 — REQ-20261220-007 2.0.2 发布检查第 2 次

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

（技术选型、接口设计、影响面）

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界

## 追加改动：许可证文件名改为 LICENSE（2026-12-20 人工指定）

**改了什么**：仓库根的许可证文件从 `LICENSE.md` 改名为不带扩展名的 `LICENSE`，内容逐字照抄
`/Users/adichou/Documents/src/litenvi-node/LICENSE`（MIT，版权行 `Copyright (c) 2026 adi chou`）。
产品里所有把许可证文件名写死为 `LICENSE.md` 的地方同步改为 `LICENSE`。

**为什么**：开源项目的惯例是许可证文件不带扩展名（npm、GitHub 都按 `LICENSE` 识别），
`.md` 后缀反而让部分工具认不出来。这是发布检查中发现并由人工指定的统一口径。

**旧文件名不再兼容**：产品一律只认 `LICENSE`，不做对旧名 `LICENSE.md` 的兼容读取或回退
（不留双读逻辑）。守卫豁免、文档清单、发布检查提示等都按新名单名判定。

**影响了哪些文件**（工作区相对路径）：

- 文件本身：删除 `LICENSE.md`，新建 `LICENSE`（内容不变，仍是 MIT 正文）。
- 打包清单：`package.json` 的 `files` 里 `"LICENSE.md"` 改为 `"LICENSE"`。
- 发布文档流水线：`scripts/lib/publish-flow.mjs`（单文件类文档恒为无扩展名的 `LICENSE`，
  未编写提示文案同步）、`scripts/server.mjs`（文档保存白名单注释）。
- 守卫与收口：`scripts/state-guard.mjs`（根第一层产品文档豁免正则改为命中裸 `LICENSE`，
  旧名不再豁免）、`scripts/lib/git-flow.mjs` 与 `scripts/lib/worktree.mjs`（根第一层文档
  判定把无扩展名的 `LICENSE` 与 `.md` 同等对待——改动不随收口提交、保留给发布文档流程）。
- 发布检查与清单对比：`scripts/lib/release-stability.mjs`（检查提示只认 `LICENSE`）、
  `scripts/lib/release-inspect.mjs`（裸 `LICENSE` 归入产品文档，含 files 清单精确命中）。
- 前端：`scripts/web/i18n.js`（13 处中英文词条键值同步改为 `LICENSE`）、
  `scripts/web/style.css`（注释）。审查对话框渲染不按扩展名分支，无需改动。
- 根文档与技能文档：`README.md` / `README_en.md`（开源协议链接）、`AGENTS.md` /
  `AGENTS_en.md`（规则文字）、`skills/atb-req/closeout.md`（根第一层文档口径）。
- 测试夹具与断言：14 个 `f_DOCS` 夹具清单（`scripts/tests/ui/build/` 13 个 +
  `scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014`）、
  `scripts/tests/bin/agent/root-doc-guard-req-20261216-001`（许可证豁免用例改用 `LICENSE`）、
  `scripts/tests/bin/commands/plugin-publish-req-20261126-001`（用户包应含 `LICENSE`）。
  只改文件名相关断言与夹具，未放宽任何断言。

**验证结果**：`npm run lint` 0 错误 0 警告；改动相关的 16 个测试文件、7 个 i18n 测试文件、
`scripts/tests/config/package.test.mjs`、hooks / eslint 配置测试、release-diff 与
release-stability 两个用例族全部通过（共 185 例，0 失败）；全仓 `grep "LICENSE\.md"`
（排除 node_modules / .git / agent-team-board/）已无残留，CHANGELOG 历史版本记录无需保留该字样。
