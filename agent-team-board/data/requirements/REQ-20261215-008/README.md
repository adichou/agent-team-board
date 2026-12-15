# REQ-20261215-008 技能统一从 runtime/skills 读取并复制到项目，参考文档的要求进技能主干、检查文案和守护用例

- 状态：submitted（待人工接受）
- 创建：2026-12-15T12:34:14.596Z

## 描述

## 背景

atb 的技能正文（atb-req、atb-refine、atb-dev 和 5 份参考文档）写在 skills/ 下，但没有被稳定遵守。两方面的原因：

- 位置不固定。正文只在 atb 仓库根目录的 skills/（源码）和各宿主插件安装目录里，插件路径随宿主和安装方式变化。使用方项目里没有这些文件，lint 报错和提示词想引导 Agent 去读某份文档时，写不出一个所有项目都能读到的路径。
- 要求只在文档里，没有检查。参考文档只以链接出现在技能的「通用参考」一行里；由文档衍生的 lint 规则文案不引用文档；四要素注释的规则只查「有注释」。结果是 atb 仓库 1902 个用例里约 365 个注释缺「输入」或「预期」，atb-eslint-plugin 192 个用例四要素齐全 0 个，litenvi-node 355 个里只有 3 个齐全。

## 规格

### 一、技能统一从 runtime/skills 读取

1. 唯一的运行时位置。所有项目（包括 atb 仓库自己）都从 agent-team-board/runtime/skills/ 读取技能。宿主插件里的技能、AGENTS.md、atb 生成的各类提示词、lint 报错文案，引用技能文档时一律指向这个项目内路径。
2. 根目录 skills/ 只是源码，运行时不再直接读取，只作为复制来源。
3. 复制规则。atb init、atb serve 以及其他会初始化看板的命令（refine、loop 领取等）执行时先刷新 runtime/skills/：
   - 当前项目是 atb（按 package.json 的 name 为 agent-team-board 判断）：把根目录 skills/ 下的全部文件复制到 runtime/skills/；
   - 不是 atb：先把 atb 安装目录里的 skills/ 复制到 runtime/skills/，再把项目根目录的 skills/ 复制到 runtime/skills/（没有就跳过）。
   复制后所有项目的 runtime/skills/ 结构相同：通用技能和 references 在前，项目自己的扩展技能在后。
   同名文件的处理：
   - atb 项目：根目录 skills/ 就是通用技能的源码，同一个文件只有一份，不存在覆盖问题；
   - 非 atb 项目：项目根目录 skills/ 里与 atb 安装目录同名的文件不允许覆盖，以 atb 安装程序的文件为准。第二步复制时跳过这些同名文件，保留第一步复制来的版本，并在命令输出里列出被跳过的文件，提示项目根目录下的同名文件不会生效。
4. 每次都刷新，runtime/skills/ 不进 git。atb 仓库没有特殊处理：改了源码，下一次执行上述命令就同步。
5. 宿主插件里注册的技能改成壳，放在 plugin/skills/，插件清单的 skills 指向它。壳保留 name 和 description，正文只写「读取 agent-team-board/runtime/skills/<技能名>/SKILL.md 并执行」；文件不存在时提示先执行 atb init。包内 skills/ 保留完整正文不动，作为非 atb 项目的复制来源。
6. 通用技能里「检查项目根下是否存在 skills/atb-xxx-ext/SKILL.md」的扩展指引，改为检查 runtime/skills/ 下的同名目录。扩展技能里指向通用技能和参考文档的相对链接不用改，复制后在 runtime/skills/ 里仍是同级关系。

### 二、参考文档的要求不再被忽略

7. 技能主干写明要求，不只留链接。5 份参考文档（test-comments.md、test-writing.md、test-entry.md、access-levels.md、plain-language.md）里的每条要求，在对应技能主干里都有一句明确的规则，不点链接也知道要做什么；参考文档保留完整说明和示例。
8. 检查文案自带要求并指向文档。由参考文档衍生的 lint 规则（在 atb-eslint-plugin、atb-swift-lint 实现），报错文案直接写明怎么改，并注明「文档名 › 章节名」，路径用 agent-team-board/runtime/skills/references/。规则与文档的初步对应关系：test-comments.md 对 no-missing-test-comment、no_undocumented_test；access-levels.md 对 no-wrong-access-level、no-out-of-level-access 等；test-entry.md 对 no-undeclared-entry-in-test、no-missing-bin-tests 等；test-writing.md 对 no-fixed-sleep-in-test、no-invalid-test-assertions 等。分析阶段逐条核对。
9. 参考文档每个章节有稳定标题，供技能和检查文案引用。
10. 守护用例守住对应关系：references 下每份文档的每个章节，至少被一条技能主干规则或一条检查文案引用；新增章节没人认领时测试失败并列出未引用的章节。
11. 无法用 lint 检查的要求（plain-language.md 的行文要求、test-writing.md 里等待时机和基线断言这类设计原则），在第 7 项的技能主干规则里写明，并列入回执前的自查清单。
12. atb 仓库里开发期间改了根目录 skills/，报错和提示词指向的 runtime/skills/ 在下一次执行命令后就同步，不需要额外的路径配置。

### 三、守护用例

13. 覆盖：atb 项目和其他项目两种复制路径；复制后 runtime/skills/ 结构正确；重复执行后旧文件被替换；非 atb 项目的同名文件不覆盖、输出里列出被跳过的文件；壳文件只含指引；第 10 项的章节引用检查。

## 未覆盖范围

- 各 lint 规则文案的具体改法在 atb-eslint-plugin、atb-swift-lint 实现，本单只约定格式和对应关系。
- 方法体内的「// 输入：」「// 预期 N：」标注不在本单范围。

## 关联需求

- atb-eslint-plugin REQ-20261215-005、atb-swift-lint REQ-20261215-005（四要素逐项检查、报错文案引用文档路径）。
- 本仓库 REQ-20261215-007（存量用例注释整改）。
- 本单由原 REQ-20261215-006（参考文档防忽略）与原 REQ-20261215-008（技能复制到 runtime）合并而成。

## 验收标准

- [ ] （待补充）
