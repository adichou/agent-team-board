import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from '@babel/parser';
import * as environment from 'litenvi-node/environment.mjs';

/**
 * 场景：ATB 页面测试清理旧装配入口与失效的后端自证脚本。
 * 输入：本仓库测试目录中的旧入口文件路径。
 * 预期：业务断言承接后旧文件退出测试树，库测试与静态约束分别集中保留。
 * 单号：REQ-20261031-004。
 */
test('旧浏览器装配及专属覆盖率探针已退役', () => {
  for (const file of [
    'blackbox/utils.mjs', 'blackbox/baord-data.mjs',
    'lib/native-process-scenarios.mjs', 'native-process-req-20261022-001.test.mjs',
    'native-coverage-req-20261022-001.test.mjs',
    'lib/native-selfverify-hook.mjs', 'lib/native-selfverify-register.mjs', 'lib/native-selfverify-capture.cjs',
    'subcutaneous-data-req-20261021-003.test.mjs', 'subcutaneous-bridge-req-20261020-001.test.mjs',
    'subcutaneous-litenvi-req-20261021-004.test.mjs', 'subcutaneous-resources-req-20261021-005.test.mjs',
    'subcutaneous-environment-req-20261021-006.test.mjs',
    'blackbox-utils-req-20261021-010.test.mjs', 'blackbox-rename-req-20261021-007.test.mjs',
  ]) assert.equal(existsSync(new URL(file, import.meta.url)), false, `${file} 应由集中检查或当前黑盒场景承接`);
  assert.equal(existsSync(new URL('./library-capabilities-req-20261031-004.test.mjs', import.meta.url)), true,
    '库通用浏览器场景应集中保留');
});

/**
 * 场景：通用能力由库提供，浏览器依赖由调用方注入。
 * 输入：litenvi-node 的包依赖清单。
 * 预期：生产依赖不强制安装 Playwright；旧 ATB 入口的导入断言退役。
 * 单号：REQ-20261031-004；来源 SC-LITENVI-02 / REQ-20261021-004。
 */
test('SC-LITENVI-02 库核心无 Playwright 强制依赖', () => {
  const library = new URL('./', import.meta.resolve('litenvi-node/environment.mjs'));
  const pkg = JSON.parse(readFileSync(new URL('package.json', library), 'utf8'));
  assert.equal(pkg.dependencies.playwright, undefined, '浏览器由消费者注入');
  assert.equal(pkg.dependencies['@playwright/test'], undefined, '测试框架不得成为核心生产依赖');
});

/**
 * 场景：公开入口提供浏览器装配，内部资源和路由助手不公开。
 * 输入：库的统一 environment 入口。
 * 预期：装配入口可调用，内部助手不成为公共 API。
 * 单号：REQ-20261031-004；来源 SC-RESOURCES-01 / REQ-20261021-005。
 */
test('SC-RESOURCES-01 一个公开浏览器装配入口', () => {
  assert.equal(typeof environment.openBrowserEnvironment, 'function', '库应提供浏览器装配');
  assert.equal(environment.copyDirectoryToMemory, undefined, '资源复制助手应保持内部实现');
  assert.equal(environment.createMemoryRoute, undefined, '路由助手应保持内部实现');
});

/**
 * 场景：统一环境入口保留既有公开能力与文件布局。
 * 输入：environment 模块导出和库目录。
 * 预期：公共能力存在，内部助手不公开，独立 files 文件不存在。
 * 单号：REQ-20261031-004；来源 SC-ENV-01 / REQ-20261021-006。
 */
test('SC-ENV-01 统一环境入口合同', () => {
  assert.equal(typeof environment.openBrowserEnvironment, 'function', '应保留浏览器装配入口');
  assert.equal(typeof environment.buildMockEnvironment, 'function', '应保留内存环境装配');
  assert.equal(typeof environment.buildProcessEnvironment, 'function', '应保留库的进程环境装配');
  assert.equal(typeof environment.createElement, 'function', '应保留元素环境能力');
  assert.equal(typeof environment.setFileWriteError, 'function', '应保留写入失败注入能力');
  assert.equal(environment.copyDirectoryToMemory, undefined, '复制助手不公开');
  assert.equal(environment.createMemoryRoute, undefined, '路由助手不公开');
  assert.equal(existsSync(new URL('files.mjs', import.meta.resolve('litenvi-node/environment.mjs'))), false,
    '资源复制应继续由装配入口管理');
});

/**
 * 场景：需求与设置工具保留公开方法及单向依赖。
 * 输入：当前两个业务工具模块的导出与完整导入声明。
 * 预期：有效导出和业务模块边界检查保持，旧 common 专属断言退役。
 * 单号：REQ-20261031-004；来源 REQ-20261021-010。
 */
test('业务工具保留有效导出与依赖约束', async () => {
  const requirements = await import('./blackbox/requirements/req-util.mjs');
  const setting = await import('./blackbox/setting/setting_util.mjs');
  for (const name of ['itemDirectory', 'lane', 'row', 'readState', 'readItems', 'openItem']) {
    assert.equal(typeof requirements[name], 'function', `需求方法 ${name} 应由 req-util 提供`);
  }
  assert.equal(typeof setting.openHomepageSettings, 'function', '设置方法应由 setting_util 提供');
  for (const file of ['requirements/req-util.mjs', 'setting/setting_util.mjs']) {
    const ast = parse(readFileSync(new URL(`./blackbox/${file}`, import.meta.url), 'utf8'), { sourceType: 'module' });
    const dependencies = ast.program.body
      .filter(node => ['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type))
      .filter(node => node.source).map(node => node.source.value);
    assert.ok(dependencies.every(source => !/baord-data|board-fixture/.test(source)), `${file} 不应反向依赖公共数据`);
    assert.ok(dependencies.every(source => !/req-util|setting_util/.test(source)), `${file} 不应依赖其他业务工具模块`);
  }
});

/**
 * 场景：黑盒聚合入口保持当前目录布局。
 * 输入：测试目录中的聚合入口与历史目录路径。
 * 预期：新入口存在，旧入口和目录保持退役。
 * 单号：REQ-20261031-004；来源 BB-RENAME-01 / REQ-20261021-007。
 */
test('BB-RENAME-01 黑盒聚合入口布局', () => {
  assert.equal(existsSync(new URL('./blackbox.test.mjs', import.meta.url)), true, '聚合入口应可发现');
  assert.equal(existsSync(new URL('./subcutaneous/', import.meta.url)), false, '旧目录已退役');
  assert.equal(existsSync(new URL('./subcutaneous.test.mjs', import.meta.url)), false, '旧入口已退役');
});
