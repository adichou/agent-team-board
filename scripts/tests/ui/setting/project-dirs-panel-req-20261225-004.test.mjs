// REQ-20261225-004 红灯用例：设置「项目目录」分区去掉「所有代码」配置项（七行分类表、提示
// 文案「八行」改「七行」且中英文词典同步、旧「所有代码」条目读取丢弃且保存不再写回）。
// 真实页面黑盒：lite 装配（内存卷 + 真实服务端），经设置左栏导航与面板控件操作，独立观测
// catalog 落盘（runtime/project-dirs/catalog.json）。上轮分析实测三例红灯（首个失败点为
// 提示/行数/落盘字段的即时断言）；实现已在停放工作区完成，SC-02 词典访问路径按交回分析
// 反馈修订（i_pageI18n() 只挂 _dict，取 ._dict.EN）后三例全绿，作为七行行为回归护栏。
// UI 分区入口：经 i_openSettings 执行 uiTest.startup 启动并导航到首页（helper 链
// i_openSettings → i_openBoard → lite-board 装配，全部实际调用）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';
import { i_pageI18n } from '../../lib/i18n-page-script.mjs';

// 项目目录存储唯一数据源（本单 SPEC-03），独立观测读这里。
const f_CATALOG_FILE = `${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`;

// 七行固定顺序（README SPEC-01：第一行「测试代码」，其余六行顺序不变）。
const f_ROW_KEYS_SEVEN = ['tests', 'build', 'ui', 'skills', 'config', 'docs', 'api'];

// 无 eslint 基线：只有根清单（面板据此识别 package.json 配置默认行）。
function f_seedBase(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, '{"name":"dirs-demo","version":"1.0.0"}');
}

// 预置 catalog（装配期初始条件；migratedAt 置位表示迁移已完成，面板读取不触发迁移）。
function f_seedCatalog(fs, manual) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/project-dirs`, { recursive: true });
  fs.writeFileSync(f_CATALOG_FILE, JSON.stringify({
    version: 1,
    updatedAt: '2026-12-25T00:00:00.000Z',
    migratedAt: '2026-12-25T00:00:00.000Z',
    manual,
  }));
}

// 独立读取 catalog；未落盘返回 null。
function f_readCatalog(f) {
  try { return JSON.parse(f.environment.fs.readTextFile(f_CATALOG_FILE)); } catch { return null; }
}

// 打开设置并进入「项目目录」面板，等分区数据就绪（顶部提示行渲染）。红灯核验口径：就绪后
// 再做行数 / 文案 / 落盘字段的即时断言，未实现行为立即得到 ERR_ASSERTION，不做长时间等待。
async function f_openDirsPanel(t, boardOptions = {}) {
  const f = await i_openSettings(t, boardOptions);
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  await expect(nav.getByRole('button', { name: '项目目录', exact: true }), '设置左栏应保留「项目目录」导航').toBeVisible();
  await nav.getByRole('button', { name: '项目目录', exact: true }).click();
  const panel = f.page.locator('#settings-dirs');
  await expect(panel.locator('[data-pd-eslint-hint]'), '分区数据就绪后顶部提示行应渲染').toBeVisible();
  return { f, panel };
}

/** 场景：「项目目录」分类表收敛为七行且不再出现「所有代码」行（SPEC-01，从设置页真实导航进入）。
 * 输入：【数据】无 eslint.config.mjs 的 JS 项目；【界面】打开设置 → 点「项目目录」导航。
 * 预期：面板分类表恰七行，按 测试代码/构建代码/界面代码/SKILLS 文件/配置文件/产品使用文档/
 * 对外接口文件 固定顺序排列；表内不存在「所有代码」行；第一行为「测试代码」。
 * 单号：REQ-20261225-004（SPEC-01）
 */
test('SC-01 分类表收敛为七行且无所有代码行', async function testDirsPanelSevenRows(t) {
  const { panel } = await f_openDirsPanel(t, i_boardData({ seed: (fs) => f_seedBase(fs) }));
  // 预期 1：恰七行且按固定顺序排列（上轮红灯为实得八行，实现后转绿）
  const rows = panel.locator('[data-pd-row]');
  assert.equal(await rows.count(), 7, '分类表应收敛为七行，实得行数见诊断');
  const keys = await rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-pd-row')));
  assert.deepEqual(keys, f_ROW_KEYS_SEVEN, `七行应按固定顺序排列（第一行测试代码），实得：${JSON.stringify(keys)}`);
  // 预期 2：表内不存在「所有代码」行，可改行的「+ 添加」只落在剩余可改行
  assert.equal(await panel.locator('[data-pd-row="allCode"]').count(), 0, '分类表不应再有「所有代码」行');
  for (const key of ['tests', 'config', 'docs', 'api']) {
    assert.equal(await panel.locator(`[data-pd-row="${key}"]`).locator(`[data-pd-add="${key}"]`).count(), 1, `${key} 行应保留「+ 添加」`);
  }
  assert.equal(await panel.locator('[data-pd-add="allCode"]').count(), 0, '不应再有「所有代码」的「+ 添加」入口');
});

/** 场景：未检测到 eslint.config.mjs 时提示写「七行」，中英文词典同步改译；已检测到时的提示不变
 * （SPEC-02，提示行从真实面板读取，英文词典经页面 i18n 层的 Node 契约导入核对）。
 * 输入：【数据】其一无 eslint.config.mjs，其二写入该文件；【界面】分别打开项目目录面板读提示行。
 * 预期：未检测到时提示为「未检测到 eslint.config.mjs：七行都可以在下面修改或补充。」；EN 词典
 * 含该句的 seven rows 译法且不再保留八行词条；已检测到时提示仍以「已读取 eslint.config.mjs」开头。
 * 单号：REQ-20261225-004（SPEC-02）
 */
test('SC-02 提示文案七行与中英文词典同步', async function testHintSevenRowsAndI18nSync(t) {
  const { panel } = await f_openDirsPanel(t, i_boardData({ seed: (fs) => f_seedBase(fs) }));
  // 预期 1：未检测到 eslint.config.mjs 时提示写「七行」（上轮红灯为实现写「八行」；
  // 就绪后读文本做即时断言，不用自动重试等待——等待超时不构成有效红灯）
  const hintText = await panel.locator('[data-pd-eslint-hint]').innerText();
  assert.ok(hintText.includes('未检测到 eslint.config.mjs：七行都可以在下面修改或补充。'), `未检测到 eslint 时提示应写七行，实得提示：${hintText}`);
  // 预期 2：EN 静态词典同步——含七行词条、不再保留八行词条（词典挂 ATBI18N._dict 下，
  // 经 i_pageI18n()._dict 取；上轮误写成 i_pageI18n().EN 会先抛 TypeError，已按交回分析反馈修订）
  const dict = i_pageI18n()._dict;
  const sevenKey = '未检测到 eslint.config.mjs：七行都可以在下面修改或补充。';
  const eightKey = '未检测到 eslint.config.mjs：八行都可以在下面修改或补充。';
  assert.ok(dict.EN[sevenKey], 'EN 词典应含「七行」提示词条');
  assert.match(dict.EN[sevenKey], /all seven rows/i, '「七行」提示的英文译文应写 all seven rows');
  assert.ok(!Object.prototype.hasOwnProperty.call(dict.EN, eightKey), 'EN 词典不应再保留「八行」提示词条');
  // 预期 3：已检测到 eslint.config.mjs 时的提示不变（回归项）
  const withEslint = await f_openDirsPanel(t, i_boardData({
    seed(fs) {
      f_seedBase(fs);
      fs.writeFileSync(`${i_PROJECT_ROOT}/eslint.config.mjs`, [
        "import { createLayoutConfig } from 'atb-eslint-plugin/config.mjs';",
        'export function createConfig() {',
        "  return createLayoutConfig({ testDir: 'custom/tests' });",
        '}',
        '',
      ].join('\n'));
    },
  }));
  await expect(withEslint.panel.locator('[data-pd-eslint-hint]'), '已检测到 eslint 时提示应保持原文').toContainText('已读取 eslint.config.mjs');
});

/** 场景：已保存数据里遗留的旧「所有代码」条目读取时静默丢弃、不影响其他分类，保存后不再写回
 * （SPEC-03，从真实面板删除其余条目并保存，独立观测 catalog 落盘）。
 * 输入：【数据】预置 catalog：所有代码 scripts 目录 + 配置文件 config/extra.ini + 产品使用文档
 * docs/guide；【界面】打开面板 → 点配置文件条目 × → 点「保存」。
 * 预期：面板无「所有代码」行、其余条目正常显示（读取不报错）；保存成功后 catalog 的 manual
 * 不再含 allCode 键，产品使用文档条目原样保留，配置文件条目真实删除。
 * 单号：REQ-20261225-004（SPEC-03）
 */
test('SC-03 旧所有代码条目读取丢弃且保存不再写回', async function testLegacyAllCodeDropped(t) {
  const { f, panel } = await f_openDirsPanel(t, i_boardData({
    seed(fs) {
      f_seedBase(fs);
      f_seedCatalog(fs, {
        allCode: [{ path: 'scripts', type: 'dir' }],
        tests: [], build: [], ui: [], skills: [],
        config: [{ path: 'config/extra.ini', type: 'file' }],
        docs: [{ path: 'docs/guide', type: 'dir' }],
        api: [],
      });
    },
  }));
  // 预期 1：读取不报错——无「所有代码」行，其余分类条目正常显示（上轮红灯为 allCode 行仍渲染）
  assert.equal(await panel.locator('[data-pd-row="allCode"]').count(), 0, '分类表不应再有「所有代码」行');
  await expect(panel.locator('[data-pd-entry="config/extra.ini"]'), '配置文件条目应正常显示').toBeVisible();
  await expect(panel.locator('[data-pd-entry="docs/guide"]'), '产品使用文档条目应正常显示').toBeVisible();
  // 输入：删除配置文件手动条目并保存（未保存的更改 → 保存落盘）
  await panel.locator('[data-pd-row="config"]').locator('[data-pd-remove="config/extra.ini"]').click();
  await panel.locator('#pdSave').click();
  await expect(panel.locator('#pdStatus'), '保存应成功且不因旧分类报错').toHaveText('已保存');
  // 预期 2：落盘事实——manual 不再含 allCode 键、其余分类原样保留（上轮红灯为 allCode 键仍写回）
  const stored = f_readCatalog(f);
  assert.ok(stored, '保存后 catalog 应落盘');
  assert.ok(!Object.prototype.hasOwnProperty.call(stored.manual, 'allCode'), '保存后 manual 不应再写回「所有代码」分类');
  assert.deepEqual(stored.manual.docs, [{ path: 'docs/guide', type: 'dir' }], '产品使用文档条目应原样保留');
  assert.deepEqual(stored.manual.config, [], '配置文件条目应真实删除');
});
