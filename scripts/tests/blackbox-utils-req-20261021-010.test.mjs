import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from '@babel/parser';
import { runCases } from './web-actions/utils.mjs';

/**
 * 场景：按业务目录使用黑盒公共方法，并检查公共数据的单向依赖。
 * 输入：加载公共、需求、设置三个工具模块及公共数据模块的完整导入声明。
 * 预期：
 *   - 需求和设置方法由各自工具模块提供，公共层不再暴露业务方法
 *   - 工具模块不依赖公共数据，公共层不依赖业务目录
 *   - 公共数据可依赖需求工具，需求与设置工具互不依赖
 * 单号：REQ-20261021-010
 */
async function businessUtilitiesHaveOneWayDependencies() {
  const common = await import('./blackbox/utils.mjs');
  const requirements = await import('./blackbox/requirements/req-util.mjs');
  const setting = await import('./blackbox/setting/setting_util.mjs');
  assert.equal(typeof common.openBoard, 'function', '公共层应保留浏览器装配方法');
  assert.equal(typeof common.clipboard, 'function', '公共层应保留通用剪贴板方法');
  for (const name of ['itemDirectory', 'lane', 'row', 'readState', 'readItems', 'openItem']) {
    assert.equal(typeof requirements[name], 'function', `需求方法 ${name} 应由 req-util 提供`);
    assert.equal(name in common, false, `公共层不应继续暴露需求方法 ${name}`);
  }
  assert.equal(typeof setting.openHomepageSettings, 'function', '设置方法应由 setting_util 提供');
  assert.equal('openHomepageSettings' in common, false, '公共层不应继续暴露设置方法');
  for (const file of ['utils.mjs', 'requirements/req-util.mjs', 'setting/setting_util.mjs']) {
    const ast = parse(readFileSync(new URL(`./blackbox/${file}`, import.meta.url), 'utf8'), { sourceType: 'module' });
    const dependencies = ast.program.body
      .filter(node => ['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration'].includes(node.type))
      .filter(node => node.source).map(node => node.source.value);
    assert.ok(dependencies.every(source => !/baord-data|board-fixture/.test(source)), `${file} 不应反向依赖公共数据`);
    assert.ok(dependencies.every(source => !/req-util|setting_util/.test(source)), `${file} 不应依赖其他业务工具模块`);
  }
  console.log('✓ Business utilities have one-way dependencies');
}

await runCases([businessUtilitiesHaveOneWayDependencies]);
