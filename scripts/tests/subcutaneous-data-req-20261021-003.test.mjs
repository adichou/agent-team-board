// 公共数据与公共方法的边界回归：验证内存播种、依赖方向和独立浏览器装配。
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { parse } from '@babel/parser';
import { bootAtbEnvironment } from './web-actions/utils.mjs';
import { boardData, item, seedHold, seedHomepageData, CONFIG_FILE, INITIAL_CONFIG, UPDATED_ROOT } from './blackbox/baord-data.mjs';
import { BOARD_ROOT, openBoard } from './blackbox/utils.mjs';
import { itemDirectory, readState, readItems } from './blackbox/requirements/req-util.mjs';

if (!vm.SourceTextModule) {
  const child = spawnSync(process.execPath, ['--experimental-vm-modules', fileURLToPath(import.meta.url)], {
    stdio: 'inherit', timeout: 30_000,
  });
  assert.ifError(child.error);
  process.exit(Number(child.status !== 0));
}

/**
 * 编号：SC-DATA-01；单号：REQ-20261021-003。
 * 场景：公共方法不反向依赖公共数据，旧模块彻底移除。
 * 输入：两个完整模块的 import 声明。
 * 预期：utils 不导入 baord-data；数据模块不引入浏览器装配，旧文件不存在。
 */
test('SC-DATA-01 one-way dependency and module responsibilities', () => {
  const imports = file => parse(readFileSync(new URL(file, import.meta.url), 'utf8'), { sourceType: 'module' })
    .program.body.filter(node => node.type === 'ImportDeclaration').map(node => node.source.value);
  assert.ok(!imports('./blackbox/utils.mjs').some(source => /baord-data|board-fixture/.test(source)));
  assert.ok(imports('./blackbox/baord-data.mjs').includes('./utils.mjs'));
  assert.ok(!imports('./blackbox/baord-data.mjs').includes('@playwright/test'));
  assert.equal(existsSync(new URL('./blackbox/board-fixture.mjs', import.meta.url)), false);
});

/**
 * 编号：SC-DATA-02；单号：REQ-20261021-003。
 * 场景：看板数据初始化、扩展播种顺序及官网配置初始化。
 * 输入：需求、Bug、覆盖文档、人工决策和官网内存 Git 数据。
 * 预期：公共方法读取相同数据，扩展播种能读到基础条目，初始化不访问宿主文件。
 */
test('SC-DATA-02 seed board and homepage data through shared methods', async () => {
  const requirement = item(1, { docs: { 'design.md': '# 方案' } });
  const bug = item(2, { id: 'BUG-20261001-002', type: 'bug' });
  const environment = await bootAtbEnvironment(boardData({ items: [requirement, bug], seed(fs) {
    assert.ok(fs.existsSync(`${itemDirectory(requirement)}/README.md`));
    seedHold(fs, requirement.id);
    seedHomepageData(fs);
  } }));
  try {
    const fixture = { environment };
    assert.equal(readState(fixture, requirement.id).title, requirement.title);
    assert.equal(readItems(fixture).length, 2);
    assert.match(environment.fs.readTextFile(`${itemDirectory(bug)}/README.md`), /## 现象/);
    assert.equal(environment.fs.readTextFile(`${itemDirectory(requirement)}/design.md`), '# 方案');
    assert.equal(JSON.parse(environment.fs.readTextFile(`${BOARD_ROOT}/runtime/holds/holds.json`)).items[requirement.id].state, 'holding');
    assert.deepEqual(JSON.parse(environment.fs.readTextFile(CONFIG_FILE)), INITIAL_CONFIG);
    assert.ok(environment.fs.exists(`${UPDATED_ROOT}/.git/refs/heads/main`));
  } finally { await environment.dispose(); }
});

/**
 * 编号：SC-DATA-03；单号：REQ-20261021-003。
 * 场景：公共方法独立打开页面，无用例数据时不隐式生成条目或官网配置。
 * 输入：不提供任何数据初始化回调。
 * 预期：需求列表为空、官网配置文件不存在，默认浏览器装配可独立使用并正常清理。
 */
test('SC-DATA-03 browser methods work without fixture data', { timeout: 30_000 }, async t => {
  const fixture = await openBoard(t);
  await expect(fixture.page.locator('#reqList')).toContainText('暂无需求或 Bug');
  assert.deepEqual(readItems(fixture), []);
  assert.equal(fixture.environment.fs.exists(CONFIG_FILE), false);
});
