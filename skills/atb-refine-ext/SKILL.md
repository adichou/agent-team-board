---
name: atb-refine-ext
description: ATB 本体仓库（agent-team-board）对需求分析技能（atb-refine）的项目专属补充：本仓库写用例时的测试分区、夹具用法与 lint 规则对应。
---

# ATB 本体的分析约定（atb-refine-ext 扩展）

本文件是 atb-refine 技能在 agent-team-board 本体仓库的项目专属补充入口。两者冲突时以通用技能（atb-refine）为准。

## 读什么

在本仓库做需求分析、编写或修订测试用例时，先读通用技能 [atb-refine](../atb-refine/SKILL.md)，再按需读本目录的专属约定：

- [ATB 测试约定](./test-writing.md)：`scripts/tests/` 分区与命名、页面与 Agent 夹具的具体用法、依赖登记约定、ESLint 规则对应、ATB 专属的测试设计要求。
- 用例文档结构与 code-ref 引用语法见通用文档 [atb-refine 的 core](../atb-refine/core.md)，本仓库不另行定义。

本目录其余文档随本扩展技能走，只服务本仓库，不随 npm 包分发。
