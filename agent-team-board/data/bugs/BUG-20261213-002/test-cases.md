## 用例统计

本单业务用例 3 条，均为领取时已登记的断言对齐用例，本轮（第三次分析）原样保留、无新增登记：三条断言修订已在上一开发轮完成，条目工作区定向复测 14 项全部通过；dev 因修订未合回，全量测试中这三项仍失败。本轮只更新复测台账与归属文档，无新行为，故没有新增红灯用例。其余失败用例随独立条目核实，台账见 design.md。

| 预期行为 | 既有用例和方法 | 影响与修订 |
| --- | --- | --- |
| EXPECT-01 | TEST-RETIRED-01，atb-test-retire-req-20261210-011.test.mjs，testAtbTestNextPrintsRetiredNoticeWithZeroSideEffects | 下线提示由必须带本单编号改为全文无条目编号，保留退出、提示与无副作用断言；已修订并通过 |
| EXPECT-01 | SC-02，skill-reorg-req-20261211-010.test.mjs，testSkillDirectoryStructureWithTechFiles | 改查扩展技能入口与测试规范文件，保留其余文件检查；已修订并通过 |
| EXPECT-01 | SC-05，skill-reorg-req-20261211-010.test.mjs，testReferencesConditionalWordingAndTestWriting | 在扩展技能文档验证 ATB 专属规则，保留共用参考检查；已修订并通过 |
| EXPECT-02 | 全量测试台账（README 与 design.md） | 豁免专用用例：复测汇总与最终 `npm test` 退出 0 的验收依赖全部关联修复合回，不是单一可用例驱动的行为，归属行为已由各条目用例覆盖 |

环境使用锁文件中的 litenvi-node 1.1.0 和既有测试夹具。项目静态检查运行 `npm run lint`。定向验证运行 `node --test scripts/tests/bin/commands/atb-test-retire-req-20261210-011.test.mjs scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs`。

## 具体用例

### EXPECT-01 对齐已确认的断言

- 从模拟 Agent 的终端运行 `atb test next --by qa-1`，检查输出、退出码和独立存储快照。
- 走既有技能测试入口核对扩展技能目录，查看实际文件与文档规则。两项用例分别核对文件结构与内容边界。

```code-ref-js
{"path":"scripts/tests/bin/commands/atb-test-retire-req-20261210-011.test.mjs","method":"testAtbTestNextPrintsRetiredNoticeWithZeroSideEffects"}
```

```code-ref-js
{"path":"scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs","method":"testSkillDirectoryStructureWithTechFiles"}
```

```code-ref-js
{"path":"scripts/tests/bin/agent/skill-reorg-req-20261211-010.test.mjs","method":"testReferencesConditionalWordingAndTestWriting"}
```

### EXPECT-02 按原因复测并独立跟踪

- 在干净工作区复跑 `npm test`，以进程退出码和实际汇总为准，与原始失败清单逐项比对。运行中断或装配错误应单独记下。
- 本单没有业务行为变更，台账口径记录三次运行（22 → 31 → 17 项失败）与逐项归属；CLI 帮助及各界面行为的修复交对应条目，最终退出 0 验收见 README「验收说明」AC-03。
