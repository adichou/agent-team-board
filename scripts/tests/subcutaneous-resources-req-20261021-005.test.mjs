// 公共入口收敛的架构回归：调用方声明资源，内部助手不成为测试驱动的公开 API。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from '@babel/parser';
import * as environment from 'litenvi-node/environment.mjs';

/**
 * 编号：SC-RESOURCES-01；单号：REQ-20261021-005。
 * 场景：浏览器装配拥有资源初始化与路由安装。
 * 输入：统一环境入口、ATB 装配模块的导入声明。
 * 预期：浏览器装配方法为 openBrowserEnvironment，项目不再直接导入复制与路由工具。
 */
test('SC-RESOURCES-01 one public browser assembly entry', () => {
  assert.equal(typeof environment.openBrowserEnvironment, 'function');
  assert.equal(environment.copyDirectoryToMemory, undefined);
  assert.equal(environment.createMemoryRoute, undefined);
  const ast = parse(readFileSync(new URL('./blackbox/utils.mjs', import.meta.url), 'utf8'), { sourceType: 'module' });
  const imports = ast.program.body.filter(node => node.type === 'ImportDeclaration').map(node => node.source.value);
  assert.ok(imports.includes('litenvi-node/environment.mjs'));
  assert.ok(!imports.includes('litenvi-node/playwright.mjs'));
  assert.ok(!imports.includes('litenvi-node/files.mjs'));
});
