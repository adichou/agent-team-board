# REQ-20261215-006 参考文档防忽略：技能主干写明要求、检查文案自带要求并引用文档、守护用例守住对应关系

- 状态：submitted（待人工接受）
- 创建：2026-12-15T12:22:33.783Z

## 描述

## 背景

skills/references 下有 5 份参考文档：test-comments.md（测试注释四要素）、test-writing.md（测试写作）、test-entry.md（Node 测试入口与分区）、access-levels.md（访问级别）、plain-language.md（通俗文档）。它们现在只在 atb-req、atb-refine、atb-dev 的「通用参考」一行里以链接出现，要求本身不在技能主干里；lint 规则的报错文案也不引用它们。

结果是写了的要求没有被遵守。按用例逐个统计：atb-swift-lint 里有一个用例同文件前一个写对、后一个漏了四要素；atb 本仓库 1902 个用例里 365 个注释存在但缺「输入」或「预期」；atb-eslint-plugin 192 个用例四要素齐全 0 个；litenvi-node 355 个里只有 3 个齐全。lint 只查「有注释」，没查的要素就普遍缺失。

## 规格

1. 技能主干写明要求，不只留链接。5 份参考文档里的每条要求，在对应技能（atb-req、atb-refine、atb-dev 的 SKILL.md 或 core.md）主干里都有一句明确的规则，读技能时不点链接也能知道要做什么；参考文档保留完整说明和示例。
2. 检查文案自带要求并指向文档。凡是由这些参考文档衍生出的 lint 规则（在 atb-eslint-plugin 与 atb-swift-lint 实现），报错文案直接写明该怎么改，并注明来自哪份文档的哪一节。初步对应关系如下，分析阶段逐条核对：
   - test-comments.md：no-missing-test-comment、no_undocumented_test（已单独立项，见关联需求）；
   - access-levels.md：no-wrong-access-level、no-out-of-level-access 等；
   - test-entry.md：no-undeclared-entry-in-test、no-missing-bin-tests 等；
   - test-writing.md：no-fixed-sleep-in-test、no-skip-test-execution、no-invalid-test-assertions 等。
3. 参考文档给每个章节提供稳定的标题，供技能和检查文案引用；引用时写「文档名 › 章节名」。
4. 守护用例守住对应关系。新增一条配置守护用例：references 下每份文档的每个章节，至少被一条技能主干规则或一条检查文案引用；新增章节没人认领时测试失败并列出未引用的章节。
5. 无法用 lint 检查的要求（如 plain-language.md 的行文要求、test-writing.md 里关于等待时机和基线断言的设计原则），在第 1 项的技能主干规则里写明，并在交接与回执的自查清单里列出，回执前逐项核对。
6. 文档下发到项目：atb init 或 atb refine 把 references 复制进项目的 agent-team-board 目录，让检查文案指向的路径在使用方项目里能读到，且与项目当时使用的 atb 版本一致。

## 未覆盖范围

- 各 lint 规则文案的具体改法在 atb-eslint-plugin、atb-swift-lint 各自仓库实现，本单只约定格式和对应关系。
- 方法体内的「// 输入：」「// 预期 N：」标注不在本单范围。

## 关联需求

- atb-eslint-plugin REQ-20261215-005、atb-swift-lint REQ-20261215-005（四要素逐项检查与报错文案）。

## 验收标准

- [ ] （待补充）
