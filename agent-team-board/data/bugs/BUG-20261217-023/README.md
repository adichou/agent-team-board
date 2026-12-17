# BUG-20261217-023 业务项目中 Agent 无法提交根目录需求相关文档与 SKILL 文档，收口后留在工作区

- 状态：submitted（待人工接受）
- 归属：独立 Bug（引入来源见 design.md）
- 创建：2026-12-17T11:20:30.904Z

## 现象

问题现象：在 litenvi-node 这类使用 ATB 的业务项目里，Agent 按需求同步了根目录产品文档（FEATURE.md、README.md、GUIDE.md、AGENTS.md、API-export.md 及语言变体），上报收口后这些文档全部以未提交状态留在主仓，没有随本单进入 dev；SKILL 文档（skills/**/SKILL.md）同样没有任何 Agent 可用的提交通道。
复现步骤：1) 在业务项目的条目独立工作区修改根目录文档和 skills/ 下的 SKILL.md；2) 用守卫 scripts/state-guard.mjs（dev 版）探测 git commit -m 'doc: 描述 <单号>' -- README.md：仓库 package.json 的 name 不是 agent-team-board 时一律拦截，改成 agent-team-board 后才放行；3) 即使放行的仓库，FEATURE.md、API-export.md、skills/** 仍被拦截；4) 不提交直接 report，文档被带回主仓保持未提交。
预期行为：业务项目中，Agent 持本单认领锁时能修改并提交与本单相关的根目录文档和 SKILL 文档，上报收口时这些改动随 doc 组进入 dev，主仓不留未提交文档；skill 文档（closeout.md、core.md、atb-dev）与实际行为一致。

## 复现步骤

1.

## 期望行为
