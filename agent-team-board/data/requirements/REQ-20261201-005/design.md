# 设计 — REQ-20261201-005 删除已隐藏的讨论（含条目讨论纪要）、文件、营销、发布、增长数据各模块的代码、文档和测试用例

> 由 Agent 在 /dev 开发前补充，人可随时批注。

## 背景

## 方案

（技术选型、接口设计、影响面）——实施记录见文末「实施记录」。

## 实施记录

- **迁移（内测保留）**：`release-store.mjs` → `beta-store.mjs`、`release-apple.mjs` → `beta-apple.mjs`（git mv 保留历史）；
  删除仅发布模块使用的入口（创建/校验/恢复/列运行/日志读取/官网仓配置/冲突错误等）与 `i_runApplePipeline`（发布八阶段编排，
  内测推送走 beta-flow `i_runBetaPush`），`i_realExec` 自 release-git 内联为文件私有 `f_realExec`；保留内测实际消费面：
  i_readRun / i_mutateRun / i_appendStageLog / i_pushEvidence / i_scrubSecrets / i_saveSkuMapping / i_readSkuMap / i_APPLE_STAGES。
- **服务端**：删除 /api/oncall/*、/api/discussion*、/api/req-disc*、/api/marketing/*、/api/release/*、/api/product-release/*
  六域路由与处理器、Oncall codex 后台执行器、成长数据代理与营销导入；内测端点（/api/build/beta*）保留。
- **CLI**：删除 atb oncall / atb disc 子命令与用法段、atb growth 工作流；其余子命令不动。
- **前端**：删除 oncall.js / marketing.js / release.js / req-disc.js / wunderbaum.*/ banner.js 与五个 actions 文件；
  app.js 删除四视图渲染、disc 页签与讨论纪要面板、来源讨论行、右键讨论引用菜单（块标注机制保留——待确认计划装饰复用）、
  文件视图与横幅、搜索文件桶入口（后端文件桶按 REQ-20261031-004 保留）；#oncallLightbox 保留（附件/文档图片共用），
  其关闭交互自 oncall.js 迁入 index.html 内联脚本（点击 / Esc）。
- **文档**：SKILL.md 数据布局树去掉 discussions/ oncall/（按 2026-12-02 作答保留历史记录与旧条目 README 来源讨论）。
- **共享保留**：/api/fs、/api/fs/file、/api/fs/raw（项目浏览 / 文档页签 / 代码检视 / 附件读取）、搜索文件桶、
  marked / mermaid / highlight / diff-view / gitgraph、设置页官网仓库分区、DOC_LABEL 与页签规则、待人工确认。

**开源选型（REQ-20260909-015）**：本单为删除，不引入新依赖；未使用开源库，不创建 licenses.md。

**开源选型（REQ-20260909-015）**：动手自研前先评估是否有成熟、维护中的开源库，优先复用——以依赖方式引入
（Node/Web 项目走 npm，Apple 平台走 SPM / CocoaPods），禁止复制开源库源码进项目仓库；仅当库无包分发渠道
且确需使用时才允许 vendor（内嵌源码），须在 licenses.md 标注复制范围与原因。License 只用开源友好白名单：
MIT / Apache-2.0 / BSD-2-Clause / BSD-3-Clause / ISC / 0BSD / Unlicense；GPL / LGPL / AGPL / SSPL 等
强传染许可及 License 不明的库禁止引入。自研须写明理由（三选一）：引用了哪些库 / 无合适库的原因 /
引入成本高于自研的原因。引入开源库须在条目目录维护 licenses.md（库名 / 版本 / 引入方式 / License / 仓库地址），
未使用开源库的条目不创建该文件。

## 风险与边界
