# 测试用例

## 用例统计

现有四条用例全通过，本次新增红灯 0 条。当前工作区已经包含 BUG-20261217-007 的夹具修复，影响的是 SC-04 的输入装配，既有 CLI 断言继续适用。

| 编号 | 名称 | 文件 | 方法 | 影响 |
| --- | --- | --- | --- | --- |
| SC-04 | 未声明 typescript 的项目维持现状不误标 | scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs | testNonTypeScriptProjectsKeepCurrentPrompt | 既有修复移除了清单继承来的 TypeScript 声明，确保真实 CLI 读取无 TypeScript 的项目清单。 |

## 预期行为回归

运行 `node --test scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs`。SC-01 至 SC-03 验证实际声明时仍生成 TypeScript 指引，SC-04 验证未声明时两个真实入口均不生成 TypeScript 内容。当前实跑 4 通过、0 失败；历史报告的红灯由早先修复覆盖。
