// REQ-20261221-004 红灯用例：旧数据首读迁移与「任务流程」面板调整（SPEC-05）。预置旧任务设置
// testing.testDirs 与旧补充声明 release-diff-declares.json，打开「项目目录」面板触发首读迁移，
// 独立观测 catalog 落盘与旧文件保留；另断言任务流程面板不再有「清单对比补充文件」分区与
// 「测试目录」输入框。迁移与面板调整尚未实现，登记用例当前红灯是预期（首个失败点为即时断言）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

const f_CATALOG_FILE = `${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`;
const f_DECLARES_FILE = `${i_BOARD_ROOT}/runtime/builds/release-diff-declares.json`;
// 旧任务设置的生产存储位置是 <dataDir>/runtime/tasks/settings.json（task-settings.mjs
// f_taskSettingsPath 口径）；分析版种子漏写 runtime/ 前缀（2026-12-25 开发修正：夹具路径
// 对齐生产事实，断言与预期不变）。
const f_SETTINGS_FILE = `${i_BOARD_ROOT}/runtime/tasks/settings.json`;

// 旧数据基线：任务设置里填过测试目录，补充声明里三个分类各一条。
function f_seedLegacy(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, '{"name":"migrate-demo","version":"1.0.0"}');
  fs.mkdirSync(`${i_BOARD_ROOT}/tasks`, { recursive: true });
  fs.writeFileSync(f_SETTINGS_FILE, JSON.stringify({ testing: { testDirs: ['custom/tests'] } }));
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds`, { recursive: true });
  fs.writeFileSync(f_DECLARES_FILE, JSON.stringify({
    updatedAt: '2026-12-20T00:00:00.000Z',
    files: {
      'cfg/extra.ini': { category: 'config', addedAt: '2026-12-20T00:00:00.000Z' },
      'docs/legacy.md': { category: 'docs', addedAt: '2026-12-20T00:00:00.000Z' },
      'api/iface.json': { category: 'api', addedAt: '2026-12-20T00:00:00.000Z' },
    },
  }));
}

// 独立读取 catalog；未落盘返回 null。
function f_readCatalog(f) {
  try { return JSON.parse(f.environment.fs.readTextFile(f_CATALOG_FILE)); } catch { return null; }
}

// 打开设置并进入「项目目录」面板（红灯核验口径：既有「任务流程」导航作就绪信号，新导航即时
// count 断言，分区未实现时立即得到 ERR_ASSERTION，不做长时间等待）。
async function f_openDirsPanel(t, boardOptions = {}) {
  const f = await i_openSettings(t, boardOptions);
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  await expect(nav.getByRole('button', { name: '任务流程', exact: true }), '设置左栏应渲染就绪').toBeVisible();
  const navDirs = nav.getByRole('button', { name: '项目目录', exact: true });
  assert.equal(await navDirs.count(), 1, '设置左栏应出现「项目目录」导航（REQ-20261221-004 SPEC-01，红灯：分区尚未实现）');
  await navDirs.click();
  const panel = f.page.locator('#settings-dirs');
  assert.equal(await panel.count(), 1, '应存在「项目目录」面板容器 #settings-dirs（SPEC-01，红灯）');
  return { f, panel };
}

/** 场景：旧数据首读迁移一次——任务设置测试目录并入测试代码，旧补充声明按原分类并入手动行；
 * 旧文件保留；重复读取不重复迁移。
 * 输入：【数据】预置旧任务设置（testDirs: custom/tests）与旧声明（config/docs/api 各一条）；
 * 【界面】打开项目目录面板读取迁移结果，切走再回设置重新读取一次。
 * 预期：面板各行显示迁移条目（测试代码 custom/tests/*；配置/文档/对外接口手动行各含迁移文件）；
 * catalog 落盘且 migratedAt 非空、manual 与旧数据一一对应；旧 settings.json 与声明文件原样保留；
 * 重新读取后各条目仍是一份（不翻倍）。
 * 单号：REQ-20261221-004（SPEC-05）
 */
test('SC-07 旧数据首读迁移一次且旧文件保留', async function testLegacyMigrationOnce(t) {
  const { f, panel } = await f_openDirsPanel(t, i_boardData({ seed: f_seedLegacy }));
  // 预期 1：面板各行显示迁移条目
  await expect(panel.locator('[data-pd-row="tests"] [data-pd-entry="custom/tests"]'), '测试代码行应含迁移的测试目录').toBeVisible();
  await expect(panel.locator('[data-pd-row="config"] [data-pd-entry="cfg/extra.ini"]'), '配置文件手动行应含迁移条目').toBeVisible();
  await expect(panel.locator('[data-pd-row="docs"] [data-pd-entry="docs/legacy.md"]'), '产品使用文档手动行应含迁移条目').toBeVisible();
  await expect(panel.locator('[data-pd-row="api"] [data-pd-entry="api/iface.json"]'), '对外接口文件手动行应含迁移条目').toBeVisible();
  // 预期 2：catalog 落盘且迁移只做一次
  const stored = f_readCatalog(f);
  assert.ok(stored, '首读后 catalog 应落盘');
  assert.ok(stored.migratedAt, 'catalog 应带迁移标记 migratedAt');
  assert.deepEqual(stored.manual.tests, [{ path: 'custom/tests', type: 'dir' }], '测试目录应迁为目录条目');
  assert.deepEqual(stored.manual.config, [{ path: 'cfg/extra.ini', type: 'file' }], '配置声明应迁为文件条目');
  assert.deepEqual(stored.manual.docs, [{ path: 'docs/legacy.md', type: 'file' }], '文档声明应迁为文件条目');
  assert.deepEqual(stored.manual.api, [{ path: 'api/iface.json', type: 'file' }], '对外接口声明应迁为文件条目');
  // 预期 3：旧文件保留不删
  const settings = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.deepEqual(settings.testing.testDirs, ['custom/tests'], '旧任务设置文件应原样保留');
  const declares = JSON.parse(f.environment.fs.readTextFile(f_DECLARES_FILE));
  assert.equal(declares.files['cfg/extra.ini'].category, 'config', '旧声明文件应原样保留');
  // 预期 4：重复读取不重复迁移（切走再回设置重新读取一次）
  await f.page.getByRole('button', { name: '需求', exact: true }).click();
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  await nav.getByRole('button', { name: '项目目录', exact: true }).click();
  const repainted = f.page.locator('#settings-dirs');
  assert.equal(await repainted.locator('[data-pd-row="tests"] [data-pd-entry="custom/tests"]').count(), 1, '重复读取后测试代码条目不应翻倍');
  assert.equal(await repainted.locator('[data-pd-row="config"] [data-pd-entry="cfg/extra.ini"]').count(), 1, '重复读取后配置条目不应翻倍');
  const again = f_readCatalog(f);
  assert.deepEqual(again.manual, stored.manual, '重复读取后 catalog 内容不应变化');
});

/** 场景：「任务流程」面板调整——「清单对比补充文件」分区移除，「测试运行器」分区移除「测试目录」
 * 输入框并留指引。
 * 输入：【数据】任意 JS 项目；【界面】打开设置 → 任务流程面板。
 * 预期：面板内无「清单对比补充文件」分区；测试运行器分区无测试目录输入框（#trtDirs），原位置
 * 有「测试目录已移到项目目录的测试代码」指引；分区其余控件（保存按钮）仍在。
 * 单号：REQ-20261221-004（SPEC-05）
 */
test('SC-08 任务流程面板移除分区与测试目录输入框', async function testFlowPanelAdjustments(t) {
  const f = await i_openSettings(t, i_boardData({ seed: f_seedLegacy }));
  const flow = f.page.locator('#settings-flow');
  await expect(flow.locator('section.test-runner-settings'), '任务流程面板应渲染就绪').toBeVisible();
  // 预期 1：清单对比补充文件分区移除
  assert.equal(await flow.locator('section[aria-label="清单对比补充文件"]').count(), 0, '「清单对比补充文件」分区应随本单移除（REQ-20261221-004 SPEC-05，红灯：尚未移除）');
  // 预期 2：测试目录输入框移除并留指引
  const runner = flow.locator('section.test-runner-settings');
  assert.equal(await runner.locator('#trtDirs').count(), 0, '「测试目录」输入框应随本单移除（红灯：尚未移除）');
  await expect(runner, '原位置应留测试目录迁移指引').toContainText('测试目录已移到项目目录的测试代码');
  await expect(runner.locator('#trtSave'), '测试运行器保存按钮应保留').toBeVisible();
});
