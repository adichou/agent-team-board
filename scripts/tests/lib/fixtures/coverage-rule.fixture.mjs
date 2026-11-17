// REQ-20261107-001：覆盖率页面使用的源码引用示例，仅作为内存文件供 ATB 解析。
// 页面测试通过命令钩子提供覆盖率输出，不执行本文件或 ESLint。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Linter } from 'eslint';

/** 场景：示例测试通过公开 Linter 接口检查输入文本。
 * 输入：含 debugger 的 JavaScript 文本。
 * 预期：报告 no-debugger 诊断。
 * 单号：REQ-20261107-001。 */
test('规则示例', function testCoverageRuleExample() {
  const messages = new Linter().verify('debugger;', { rules: { 'no-debugger': 'error' } });
  assert.equal(messages[0]?.ruleId, 'no-debugger', '示例输入应报告调试语句');
});
