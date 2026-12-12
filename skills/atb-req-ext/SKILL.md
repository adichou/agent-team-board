---
name: atb-req-ext
description: ATB 本体仓库（agent-team-board）对需求管理技能（atb-req）的项目专属补充：验证范围口径、覆盖率命令与单跑用例命令。
---

# ATB 本体的流程约定（atb-req 扩展）

本文件是 atb-req 技能在 agent-team-board 本体仓库的项目专属补充：通用技能讲所有项目共用的流程，这里只写本仓库自己约定、换一个项目就不成立的内容。两者冲突时以通用技能（atb-req）为准。

## 验证范围

- 本仓库已在 package.json 声明 litenvi-node 依赖（v2 模式）：AI 开发只跑静态检查与本单关联用例——`npm run lint` 加 `node --test <本单关联用例文件>`，不必跑全量。
- 未开启 litenvi 的历史口径保留备用：全量测试 `npm test`（pretest 先跑 lint），要求全量通过。
- 全量测试退出码是交付证据；lint 与关联用例的退出码是 v2 模式的交付证据，不得以文字说明代替。

## 常用命令

| 用途 | 命令 |
| --- | --- |
| 全量测试（pretest 先 lint） | `npm test` |
| 静态检查 | `npm run lint` |
| 覆盖率报告（仅参考，不设门槛） | `npm run test:coverage` |
| 单跑一个用例文件 | `node --test scripts/tests/<area>/<用例名>.test.mjs` |
| 单跑本单关联的多个文件 | `node --test <文件1> <文件2> …` |

## 本仓库的其他约定

- 流程铁律（登记、认领、上报、收口）以仓库根 [AGENTS.md](../../AGENTS.md) 为准，通用做法见 [atb-req](../atb-req/SKILL.md)。
- 写或改测试时的项目专属约定（测试分区、夹具用法、lint 规则对应）见 [atb-refine-ext 的测试约定](../atb-refine-ext/test-writing.md)；开发侧薄入口见 [atb-dev-ext](../atb-dev-ext/SKILL.md)。
- 单跑用例的文件命名与分区规则见 [Node 测试入口与分区](../references/test-entry.md)。
