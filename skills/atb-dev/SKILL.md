---
name: atb-dev
description: 按已确认的规格和用例开发需求或修复 Bug：功能开发、Bug 修复、按 TDD 实现与跑绿时使用；保持 UI 样式一致和文档易读，不删改已确认用例或 lint 规则换取通过。项目引入 litenvi 后按 v2 只跑 lint 与本单关联用例；未引入按 v1 先写用例跑红再实现。
---

# AI 开发（atb-dev）

> **扩展指引**：动手前先检查项目根下是否存在 `skills/atb-dev-ext/SKILL.md`——存在则读它，作为本技能在这个项目的补充；扩展内容与本技能冲突时以本技能（通用技能）为准，扩展不覆盖通用规则；不存在时流程不受影响，照常进行。

修改业务实现满足已确认的需求与测试，保持所在项目的界面风格和工程约定。不能通过改变验证标准把失败“改成通过”。

## 阅读顺序（路由）

- **本文件**：适用范围与开工检查（主干）。
- [core.md](./core.md)：与模式无关的开发方法——不可通过修改验证标准换取通过、UI 样式一致性、发现规格 / 用例 / 环境问题的处理、验证与交付原则。
- **按「是否引入 litenvi」二选一**（看板提示词会直接给出判定与路径；自己发起时按同一标准判断：项目清单声明 litenvi-node 或 litenvi-swift 即已引入）：
  - 未引入 → [v1.md](./v1.md)：开发阶段补用例，先写用例跑红再实现；验证按项目原有要求，要求全量则全量。
  - 已引入 → [v2.md](./v2.md)：按已确认用例实现，跑 lint 静态扫描与本单关联用例；新增用例登记与规格逐项对应核对；再按技术栈读 [tech/node.md](./tech/node.md) 或 [tech/swift.md](./tech/swift.md)。
- 通用参考：断言与等待规则见 [测试写作通用参考](../references/test-writing.md)；注释四要素见 [测试用例注释通用规范](../references/test-comments.md)；文档行文见 [通俗文档指引](../references/plain-language.md)；项目启用 `atb/no-undeclared-entry-in-test` 时的入口分区见 [Node 测试入口与分区](../references/test-entry.md)；方法与对象的访问级别见 [访问级别与接口边界参考](../references/access-levels.md)。
- 使用 ATB 时，领取、上报与收尾按 [atb-req 主技能](../atb-req/SKILL.md) 与 [收尾规则](../atb-req/closeout.md) 执行；分析侧对应技能是 [atb-refine](../atb-refine/SKILL.md)。

## 阅读和适用范围

- 所有项目都可使用通用方法；没有引入 litenvi 时，也能按 v1 要求开发，不需要为使用本技能安装 litenvi 或初始化 ATB。
- 已引入 litenvi 时，再按 v2 与 tech 文件执行。ATB 项目以项目清单是否声明 litenvi 依赖为准；其他项目以现有明确配置或用户授权为准，不自行启用。
- 未引入时执行项目原有的 lint、测试和交付要求；若原来要求全量测试，仍需全量。“无需全量”只属于已引入的 litenvi 场景（v2），不能从通用部分获得该豁免。
- 使用 ATB 时沿已有条目、RUN-ID 和 owner 认领，流程铁律见 [atb-req 主技能](../atb-req/SKILL.md)；其他项目按自己的任务流程推进，不虚构运行编号或引入新的状态系统。
- ATB git 项目认领后，本单改动只写在该条目的独立工作区里（认领输出的「工作区：<路径>」），看板目录保持干净；开发期间怀疑已确认用例写错时走 `atb return-analysis <ID> --reason "…"` 交回分析，不自行改用例（REQ-20261125-005）。
