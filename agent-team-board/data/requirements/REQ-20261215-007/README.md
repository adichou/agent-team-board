# REQ-20261215-007 存量测试用例注释整改为方法级四要素

- 状态：submitted（待人工接受）
- 创建：2026-12-15T12:23:27.518Z

## 描述

## 背景

按 skills/references/test-comments.md 的要求，每个测试用例上方紧邻的注释要依次写「场景：」「输入：」「预期：」「单号：」。本仓库现在开了 no-missing-test-comment 和 requireItemNumberInTest，只保证注释存在并带单号，所以 1902 个用例都有注释、单号一个不缺，但大量注释缺「输入」或「预期」。

按用例逐个统计（按标签文字匹配的启发式脚本，不是 lint 输出；用别的措辞写了输入、预期但没带标签的也会被算作缺失）：

- 四要素齐全 1537 个（81%）；
- 缺「输入」标签 341 个，缺「预期」标签 357 个，缺「场景」标签 21 个；
- 两项缺其一的用例约 365 个，分布在 65 个测试文件里。

按目录看，集中在 ui/requirements、ui/tasks、ui/site 三处：

| 目录 | 文件数 | 缺输入 | 缺预期 | 缺场景 |
| --- | --- | --- | --- | --- |
| scripts/tests/ui/requirements | 28 | 179 | 178 | 3 |
| scripts/tests/ui/tasks | 17 | 61 | 75 | 5 |
| scripts/tests/ui/site | 7 | 42 | 42 | 0 |
| scripts/tests/bin/agent | 3 | 12 | 12 | 13 |
| scripts/tests/ui/setting、ui/commands、ui/project | 各 1 | 11–12 | 11–12 | 0 |
| scripts/tests/bin/tasks、ui/batch、ui/i18n | 共 7 | 4–8 | 4–8 | 0 |

典型写法是整段只有「场景」和「单号」，输入被挪到方法体里的行注释，预期揉在场景那一段里（例如 scripts/tests/ui/build/build-merge-docsmanaged-bug-20261215-005.test.mjs 的 SC-01 到 SC-03）。

## 规格

1. 这 65 个文件里缺要素的用例注释全部改成四段式：场景、输入、预期、单号各占一行，按 test-comments.md 的写法。
2. 只改注释，不改用例代码和断言；输入和预期从现有注释和用例代码里提炼，不臆造用例没有验证的内容。原文里写对的输入、预期保留原意，只调整到对应要素下。
3. 整改后开启 atb-eslint-plugin 的四要素逐项检查（见关联需求），npm run lint 0 错误 0 警告。
4. 整改前先跑一遍新规则拿到准确的缺失清单，以规则输出为准，本描述里的统计只作规模参考。
5. 文件多，按目录分批提交，每批 lint 通过。

## 未覆盖范围

- 方法体内的「// 输入：」「// 预期 N：」标注不在本单范围。
- 新规则的实现在 atb-eslint-plugin，不在本单范围；本单依赖它发布并在本仓库启用后才能开始。

## 关联需求

- atb-eslint-plugin REQ-20261215-005（四要素逐项检查与报错文案）。
- 本仓库 REQ-20261215-006（参考文档防忽略）。

## 验收标准

- [ ] （待补充）
