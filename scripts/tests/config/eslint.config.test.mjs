// 实际加载根配置，验证插件、规则、hook 入口和页面入口的接线。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import config from '../../../eslint.config.mjs';

/** 场景：根 ESLint 配置真实组合 ATB 插件与入口检查规则。
 * 输入：【文件】仓库 eslint.config.mjs。
 * 预期：插件存在，hooksDir 接线、UI 启动命令及配置守护均生效。
 * 单号：BUG-20261117-001 */
test('根配置同时守护命令、页面和 hook 配置', function test_根配置同时守护命令_页面和_hook_配置() {
  assert.ok(config.some(block => block.plugins?.atb), 'plugins.atb 应真实注册');
  const entry = config.find(block => block.rules?.['atb/no-undeclared-entry-in-test']);
  const guard = config.find(block => block.rules?.['atb/no-missing-config-tests']);
  assert.equal(entry.rules['atb/no-undeclared-entry-in-test'][1].hooksDir, 'hooks', '入口规则应读取真实 hook 目录');
  assert.equal(entry.rules['atb/no-undeclared-entry-in-test'][1].uiTest.startup, 'atb serve', '页面测试应通过真实 serve 命令启动');
  assert.equal(guard.rules['atb/no-missing-config-tests'][1].hooksDir, 'hooks', 'hook JSON 应接入配置守护');
});

/** 场景：ATB 的 ESLint 配置要求测试注释含条目编号。
 * 输入：【文件】仓库 eslint.config.mjs。
 * 预期：测试注释规则以 error 启用并要求条目编号。
 * 单号：BUG-20261127-006 */
test('根配置启用测试注释编号', function test_根配置启用测试注释编号() {
  const rule = 'atb/no-missing-test-comment';
  const effective = config.filter(block => block.rules?.[rule]).at(-1);
  assert.deepEqual(effective?.rules[rule], ['error', { requireItemNumber: true }], 'ATB 根配置应以 error 要求测试注释包含条目编号');
});
