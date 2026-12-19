# 测试用例

## 用例统计

四条既有用例在当前基线均已通过，新增红灯 0 条。BUG-20261218-007 的提交 `1de533751` 已修订 SC-13 的旧预期，`654e92ab5` 修复分类，`439ae64af` 清理技能正文。

## 预期行为回归

| 编号 | 名称 | 文件 | 方法 | 输入与预期 |
| --- | --- | --- | --- | --- |
| SC-07 | 未声明 atb-lintest 时 lint 配置不进配置变更 | scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs | testNoLintestDepKeepsConfigsOut | 项目无 atb-lintest 依赖，两个 lint 配置不被通用扩展名规则误归类。 |
| SC-13 | 旧白名单路径不再默认归类 | scripts/tests/ui/build/release-diff-rules-req-20261216-018.test.mjs | testLegacyWhitelistGone | 旧预期将 JSON 文件排除；已确认规则按扩展名保留 JSON，非配置类型继续保持未归类。 |
| SC-01 | 技术栈接入指南全文不含完整条目单号 | scripts/tests/bin/commands/stack-support-doc-packaging-bug-20261217-006.test.mjs | testStackSupportDocHasNoCompleteItemIds | 检查技术栈指南，不含完整条目编号且维护规则仍可读。 |
| SC-PACK-01 | 打包 skills 文档全文无单号且扫描覆盖发布清单 | scripts/tests/config/package.test.mjs | test_打包skills文档全文无单号且扫描覆盖发布清单 | 按真实发布清单扫描随包文件，无完整编号。 |

实跑命令：`node --test --test-name-pattern 'SC-07|SC-13|SC-01|SC-PACK-01' scripts/tests/{ui/build/release-diff-rules-req-20261216-018,bin/commands/stack-support-doc-packaging-bug-20261217-006,config/package}.test.mjs`。四条目标与同名编号匹配到的另一条用例均通过，共 5 通过、0 失败。
