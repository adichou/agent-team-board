// REQ-20261221-004 红灯用例：设置新增「项目目录」分区（面板七行分类表、保存语义、添加弹窗、
// eslint.config.mjs 优先与保存校验）。真实页面黑盒：lite 装配（内存卷 + 真实服务端），经设置
// 左栏导航与面板控件操作，独立观测 catalog 落盘（runtime/project-dirs/catalog.json）。
// 分区此前不存在，登记用例当前红灯是预期（首个失败点为即时 count 断言，非等待超时或加载错误）。
// 分类表由八行收敛为七行（去掉「所有代码」行）随 REQ-20261225-004 修订：行序、保存语义与
// 校验场景不受影响，原八行断言改七行，跨分类重叠改用 测试代码/SKILLS 文件 两行表达。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

// 项目目录存储唯一数据源（SPEC-05），独立观测读这里。
const f_CATALOG_FILE = `${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`;

// 七行固定顺序（README SPEC-01 表；「所有代码」行随 REQ-20261225-004 移除）。
const f_ROW_KEYS = ['tests', 'build', 'ui', 'skills', 'config', 'docs', 'api'];

// 无 eslint 基线：只有根清单（配置文件默认行据此识别 package.json；.gitattributes/.gitignore
// 由 git 基线写入，也属配置默认行，断言只挑 package.json 不做整表相等）。
function f_seedBase(fs, withEslint = false) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, '{"name":"dirs-demo","version":"1.0.0"}');
  if (withEslint) {
    // 静态 AST 解析只认「名字含 createConfig 的调用」的字符串字面量实参（与现行 testDir 同口径）。
    fs.writeFileSync(`${i_PROJECT_ROOT}/eslint.config.mjs`, [
      "import { createLayoutConfig } from 'atb-eslint-plugin/config.mjs';",
      'export function createConfig() {',
      "  return createLayoutConfig({ testDir: 'custom/tests', browserDir: 'web-ui', skillsDir: 'doc-skills' });",
      '}',
      '',
    ].join('\n'));
  }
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

// 打开设置并进入「项目目录」面板。红灯核验口径：先用既有「任务流程」导航按钮作面板就绪信号，
// 再对新导航按钮与面板容器做即时 count 断言——分区未实现时立即得到 ERR_ASSERTION，不做长时间
// 等待（等待超时不算有效红灯）。
async function f_openDirsPanel(t, boardOptions = {}) {
  const f = await i_openSettings(t, boardOptions);
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  await expect(nav.getByRole('button', { name: '任务流程', exact: true }), '设置左栏应渲染就绪').toBeVisible();
  const navDirs = nav.getByRole('button', { name: '项目目录', exact: true });
  assert.equal(await navDirs.count(), 1, '设置左栏应在「任务流程」之后新增「项目目录」导航（REQ-20261221-004 SPEC-01，红灯：分区尚未实现）');
  await navDirs.click();
  const panel = f.page.locator('#settings-dirs');
  assert.equal(await panel.count(), 1, '应存在「项目目录」面板容器 #settings-dirs（REQ-20261221-004 SPEC-01，红灯）');
  return { f, panel };
}

// 按分类键取表行。
function f_row(panel, key) {
  return panel.locator(`[data-pd-row="${key}"]`);
}

/** 场景：设置左栏新增「项目目录」分区，面板为七行固定顺序的分类表（「所有代码」行随
 * REQ-20261225-004 移除）。
 * 输入：【数据】无 eslint.config.mjs 的 JS 项目；【界面】打开设置 → 点「项目目录」导航。
 * 预期：导航含「项目目录」按钮，面板出现且七行按 测试代码/构建代码/界面代码/SKILLS
 * 文件/配置文件/产品使用文档/对外接口文件 固定顺序排列。
 * 预期 2：可改行（三个文件类与无 eslint 时的目录行）有「+ 添加」；顶部提示说明未检测到
 * eslint.config.mjs。
 * 单号：REQ-20261221-004（SPEC-01）
 */
test('SC-01 项目目录导航与七行分类表', async function testProjectDirsNavAndRows(t) {
  const { panel } = await f_openDirsPanel(t, i_boardData({ seed: (fs) => f_seedBase(fs) }));
  // 预期 1：七行固定顺序
  const rows = panel.locator('[data-pd-row]');
  assert.equal(await rows.count(), 7, '面板应为七行分类表，实得行数见诊断');
  const keys = await rows.evaluateAll((els) => els.map((el) => el.getAttribute('data-pd-row')));
  assert.deepEqual(keys, f_ROW_KEYS, `七行应按固定顺序排列，实得：${JSON.stringify(keys)}`);
  // 预期 2：可改行有「+ 添加」；顶部提示未检测到 eslint.config.mjs
  for (const key of ['tests', 'config', 'docs', 'api']) {
    assert.equal(await f_row(panel, key).locator(`[data-pd-add="${key}"]`).count(), 1, `${key} 行应提供「+ 添加」`);
  }
  await expect(panel.locator('[data-pd-eslint-hint]'), '顶部提示应说明未检测到 eslint.config.mjs').toContainText('未检测到 eslint.config.mjs');
});

/** 场景：条目显示与两行结构——目录显示「目录/*」、文件显示具体路径；文件类分默认行与手动行；
 * 对外接口默认行在未识别出入口时显示说明句（REQ-20261225-005 换新文案）；空行不显示占位文字。
 * 输入：【数据】预置 catalog 手动条目（产品使用文档目录 docs/guide、配置文件 config/extra.ini），
 * package.json 无入口字段；【界面】打开项目目录面板。
 * 预期：产品使用文档的手动目录条目显示「目录/*」形态；配置文件手动条目显示具体路径
 * 且带 ×；配置文件默认行含 package.json 且不带 ×；对外接口行含「未从 package.json 识别出对外
 * 接口入口，可手动添加」说明句；构建代码行无「未配置」。
 * 单号：REQ-20261221-004（SPEC-01）；说明句文案随 REQ-20261225-005（SPEC-05）修订
 */
test('SC-02 条目显示形态与默认手动两行', async function testRowDisplayRules(t) {
  const { panel } = await f_openDirsPanel(t, i_boardData({
    seed(fs) {
      f_seedBase(fs);
      f_seedCatalog(fs, {
        tests: [], build: [], ui: [], skills: [],
        config: [{ path: 'config/extra.ini', type: 'file' }],
        docs: [{ path: 'docs/guide', type: 'dir' }],
        api: [],
      });
    },
  }));
  // 预期 1：目录条目显示「目录/*」，文件条目显示具体路径
  await expect(f_row(panel, 'docs').locator('[data-pd-entry="docs/guide"]'), '目录条目应显示 docs/guide/*').toContainText('docs/guide/*');
  await expect(f_row(panel, 'config').locator('[data-pd-entry="config/extra.ini"]'), '文件条目应显示具体路径').toContainText('config/extra.ini');
  // 预期 2：配置文件默认行（package.json）不带 ×，手动行带 × 与「+ 添加」
  await expect(f_row(panel, 'config').locator('[data-pd-default="package.json"]'), '默认行应含 package.json').toBeVisible();
  assert.equal(await f_row(panel, 'config').locator('[data-pd-remove="package.json"]').count(), 0, '默认行条目不能带 ×');
  assert.equal(await f_row(panel, 'config').locator('[data-pd-remove="config/extra.ini"]').count(), 1, '手动条目应带 ×');
  // 预期 3：对外接口默认行在未识别出入口时显示说明句（REQ-20261225-005 新文案，行渲染后即时
  // 读取）；构建代码空行不显示「未配置」占位
  await f_row(panel, 'api').waitFor();
  const apiRowText = await f_row(panel, 'api').innerText();
  assert.match(apiRowText, /未从 package\.json 识别出对外接口入口，可手动添加/, '对外接口行应显示未识别出入口的说明句（REQ-20261225-005 新文案）');
  assert.equal(await f_row(panel, 'build').getByText('未配置').count(), 0, '构建代码空行不应显示「未配置」占位文字');
});

/** 场景：修改要点「保存」才生效——删除是未保存的更改，保存落盘、取消回滚。
 * 输入：【数据】预置 catalog 含配置文件手动条目 config/extra.ini；【界面】点该条目 × 后分别
 * 走「取消」与「保存」两条路径，全程独立观测 catalog 落盘。
 * 预期：删除后保存栏显示「有未保存的更改」、两按钮可点、就近反馈「已删除 …」；取消后条目回滚、
 * catalog 未变；保存后 catalog 真实删除该条目、状态「已保存」、按钮回到不可点。
 * 单号：REQ-20261221-004（SPEC-02）
 */
test('SC-03 保存才生效与取消回滚', async function testSaveCancelSemantics(t) {
  const { f, panel } = await f_openDirsPanel(t, i_boardData({
    seed(fs) {
      f_seedBase(fs);
      f_seedCatalog(fs, {
        tests: [], build: [], ui: [], skills: [],
        config: [{ path: 'config/extra.ini', type: 'file' }],
        docs: [], api: [],
      });
    },
  }));
  const configRow = f_row(panel, 'config');
  const save = panel.locator('#pdSave');
  const cancel = panel.locator('#pdCancel');
  const status = panel.locator('#pdStatus');
  // 基线：无更改时按钮不可点
  await expect(status, '初始状态应为已加载设置').toHaveText('已加载设置');
  await expect(save, '无更改时保存应不可点').toBeDisabled();
  await expect(cancel, '无更改时取消应不可点').toBeDisabled();
  // 输入：删除手动条目（未保存更改）
  await configRow.locator('[data-pd-remove="config/extra.ini"]').click();
  await expect(status, '更改后应提示有未保存的更改').toHaveText('有未保存的更改');
  await expect(panel.locator('[data-pd-feedback]'), '删除后就近反馈应点名删除的条目').toContainText('已删除 config/extra.ini');
  // 预期 1：取消回滚——条目回到列表，catalog 未变
  await cancel.click();
  await expect(configRow.locator('[data-pd-entry="config/extra.ini"]'), '取消后条目应回到列表').toBeVisible();
  assert.equal(f_readCatalog(f).manual.config.length, 1, '取消不应改写 catalog');
  await expect(save, '回滚后保存应回到不可点').toBeDisabled();
  // 预期 2：保存落盘——catalog 真实删除该条目，状态已保存
  await configRow.locator('[data-pd-remove="config/extra.ini"]').click();
  await save.click();
  await expect(status, '保存后状态应显示已保存').toHaveText('已保存');
  const stored = f_readCatalog(f);
  assert.ok(stored, '保存后 catalog 应落盘');
  assert.equal(stored.manual.config.length, 0, '保存后配置文件手动条目应真实删除');
});

/** 场景：添加弹窗按目录或按文件——按分类默认选中、按目录得到一条「目录/*」草稿、非法路径被拒
 * 且保留已填内容、回车等同添加、Esc 关闭；未保存前不落盘。
 * 输入：【界面】无 catalog 项目里依次打开 产品使用文档（按文件）、测试代码（按目录）、配置文件
 * 三个添加弹窗操作。
 * 预期：文件类默认选中「按文件」、目录类默认选中「按目录」；按文件与按目录的草稿条目进对应行
 * 且 catalog 未落盘；绝对路径与含 .. 路径给出可操作错误且输入保留；Esc 关闭弹窗。
 * 单号：REQ-20261221-004（SPEC-03）
 */
test('SC-04 添加弹窗模式与路径校验', async function testAddDialogModesAndValidation(t) {
  const { f, panel } = await f_openDirsPanel(t, i_boardData({ seed: (fs) => f_seedBase(fs) }));
  const dialog = panel.locator('[role="dialog"]');
  const modeOf = (value) => dialog.locator(`[name="pdAddMode"][value="${value}"]`);
  // 输入 1：文件类弹窗默认按文件，添加一条文件草稿
  await f_row(panel, 'docs').locator('[data-pd-add="docs"]').click();
  await expect(dialog, '点「+ 添加」应打开弹窗').toBeVisible();
  await expect(dialog, '弹窗标题应点名目标分类').toContainText('往「产品使用文档」添加');
  await expect(modeOf('file'), '文件类应默认选中「按文件」').toBeChecked();
  await dialog.locator('#pdAddInput').fill('docs/guide/setup.md');
  await dialog.locator('[data-pd-add-confirm]').click();
  await expect(f_row(panel, 'docs').locator('[data-pd-entry="docs/guide/setup.md"]'), '按文件添加应产生具体文件草稿条目').toBeVisible();
  assert.equal(f_readCatalog(f), null, '未保存前 catalog 不应落盘');
  // 输入 2：目录类弹窗默认按目录，回车等同添加，得到「目录/*」草稿
  await f_row(panel, 'tests').locator('[data-pd-add="tests"]').click();
  await expect(modeOf('dir'), '目录类应默认选中「按目录」').toBeChecked();
  const input = dialog.locator('#pdAddInput');
  await input.fill('custom/tests');
  await input.press('Enter');
  await expect(f_row(panel, 'tests').locator('[data-pd-entry="custom/tests"]'), '按目录添加应产生目录条目').toBeVisible();
  await expect(f_row(panel, 'tests').locator('[data-pd-entry="custom/tests"]'), '目录条目应显示目录/* 形态').toContainText('custom/tests/*');
  // 输入 3：非法路径被拒不落盘且已填内容保留，Esc 关闭
  await f_row(panel, 'config').locator('[data-pd-add="config"]').click();
  await input.fill('/etc/passwd');
  await dialog.locator('[data-pd-add-confirm]').click();
  await expect(dialog.locator('[data-pd-add-error]'), '绝对路径应被拒并给出可操作提示').toContainText('只能填仓库根相对路径');
  assert.equal(await input.inputValue(), '/etc/passwd', '被拒后已填内容应保留');
  await input.fill('../outside');
  await dialog.locator('[data-pd-add-confirm]').click();
  await expect(dialog.locator('[data-pd-add-error]'), '含 .. 路径应被拒').toContainText('只能填仓库根相对路径');
  assert.equal(f_readCatalog(f), null, '非法路径不能触发落盘');
  await input.press('Escape');
  await expect(dialog, 'Esc 应关闭弹窗').not.toBeVisible();
});

/** 场景：eslint.config.mjs 优先——四项目录类只读且取值来自该文件（未显式写的取缺省值，构建代码
 * 为空），没有该文件时七行全部可改。
 * 输入：【数据】其一 eslint.config.mjs 声明 testDir/browserDir/skillsDir（buildToolDir 未写）；
 * 其二不写该文件；【界面】分别打开项目目录面板。
 * 预期：有该文件时顶部提示已读取，测试代码/构建代码/界面代码/SKILLS 文件四行显示配置值（构建
 * 代码为空）且无 × 无「+ 添加」；其余四行可改。没有该文件时顶部提示未检测到，测试代码行可改。
 * 单号：REQ-20261221-004（SPEC-04）
 */
test('SC-05 eslint 配置优先与只读行', async function testEslintConfigPriority(t) {
  // 其一：有 eslint.config.mjs
  const withEslint = await f_openDirsPanel(t, i_boardData({ seed: (fs) => f_seedBase(fs, true) }));
  await expect(withEslint.panel.locator('[data-pd-eslint-hint]'), '顶部提示应说明已读取 eslint.config.mjs').toContainText('已读取 eslint.config.mjs');
  const readonlyExpectations = [
    ['tests', 'custom/tests/*'],
    ['build', null],
    ['ui', 'web-ui/*'],
    ['skills', 'doc-skills/*'],
  ];
  for (const [key, shown] of readonlyExpectations) {
    const row = f_row(withEslint.panel, key);
    if (shown) await expect(row, `${key} 行应显示 eslint 声明值 ${shown}`).toContainText(shown);
    assert.equal(await row.locator('[data-pd-remove]').count(), 0, `${key} 只读行不应有 ×`);
    assert.equal(await row.locator('[data-pd-add]').count(), 0, `${key} 只读行不应有「+ 添加」`);
  }
  // 其二：没有 eslint.config.mjs——八行全部可改
  const noEslint = await f_openDirsPanel(t, i_boardData({ seed: (fs) => f_seedBase(fs, false) }));
  await expect(noEslint.panel.locator('[data-pd-eslint-hint]'), '顶部提示应说明未检测到 eslint.config.mjs').toContainText('未检测到 eslint.config.mjs');
  assert.equal(await f_row(noEslint.panel, 'tests').locator('[data-pd-add="tests"]').count(), 1, '没有 eslint 时测试代码行应可改');
});

/** 场景：保存校验——同一条目出现在两个分类被拒并提示所在分类；目录范围重叠允许保存。
 * 输入：【界面】草稿里把文件 shared.md 同时加进 产品使用文档 与 配置文件 后保存；删掉其一再
 * 保存；再把 目录 scripts 加进测试代码、目录 scripts/tests 加进 SKILLS 文件 后保存。
 * 预期：跨分类重复保存被拒、错误点名它已在产品使用文档、catalog 不落盘；去重后保存成功；
 * 范围重叠的两个目录条目保存成功并真实落盘。
 * 单号：REQ-20261221-004（SPEC-09）
 */
test('SC-06 跨分类重复被拒与范围重叠允许', async function testCrossCategoryDuplicateRejected(t) {
  const { f, panel } = await f_openDirsPanel(t, i_boardData({ seed: (fs) => f_seedBase(fs) }));
  const save = panel.locator('#pdSave');
  const openAdd = async (key, mode, path) => {
    await f_row(panel, key).locator(`[data-pd-add="${key}"]`).click();
    const dialog = panel.locator('[role="dialog"]');
    await dialog.locator(`[name="pdAddMode"][value="${mode}"]`).check();
    await dialog.locator('#pdAddInput').fill(path);
    await dialog.locator('[data-pd-add-confirm]').click();
  };
  // 输入 1：shared.md 同时进两个分类，保存被拒
  await openAdd('docs', 'file', 'shared.md');
  await openAdd('config', 'file', 'shared.md');
  await save.click();
  await expect(panel.locator('[data-pd-save-error]'), '跨分类重复应保存被拒并提示所在分类').toContainText('产品使用文档');
  assert.equal(f_readCatalog(f), null, '被拒的保存不应落盘');
  // 输入 2：从产品使用文档草稿删掉后保存成功
  await f_row(panel, 'docs').locator('[data-pd-remove="shared.md"]').click();
  await save.click();
  await expect(panel.locator('#pdStatus'), '去重后保存应成功').toHaveText('已保存');
  assert.equal(f_readCatalog(f).manual.config.length, 1, 'shared.md 应落在配置文件分类');
  // 输入 3：范围重叠的目录条目（测试代码 scripts 与 SKILLS 文件 scripts/tests）保存成功
  await openAdd('tests', 'dir', 'scripts');
  await openAdd('skills', 'dir', 'scripts/tests');
  await save.click();
  await expect(panel.locator('#pdStatus'), '范围重叠保存应成功').toHaveText('已保存');
  const stored = f_readCatalog(f);
  assert.deepEqual(stored.manual.tests, [{ path: 'scripts', type: 'dir' }], '测试代码应含 scripts 目录条目');
  assert.deepEqual(stored.manual.skills, [{ path: 'scripts/tests', type: 'dir' }], 'SKILLS 文件应含 scripts/tests 目录条目（范围重叠允许）');
});
