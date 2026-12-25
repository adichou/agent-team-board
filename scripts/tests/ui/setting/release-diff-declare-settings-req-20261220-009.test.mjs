// REQ-20261220-009 红灯用例：设置「任务流程」面板新增「清单对比补充文件」分区（唯一添加入口）。
// 真实页面黑盒：lite 装配（内存卷 + 内存 Git + 真实服务端），经设置分区控件添加 / 预览目录 /
// 手填校验，独立观测声明落盘（runtime/builds/release-diff-declares.json）与清单对比页签展示。
// 分区此前不存在，登记用例当前红灯是预期（断言失败为断言错误，非加载或等待错误）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

// 声明存储唯一数据源（SPEC-04），独立观测读这里。
const f_DECLARES_FILE = `${i_BOARD_ROOT}/runtime/builds/release-diff-declares.json`;

// JS 项目基线：根清单 + 产品文档随基线进 main 与 dev；docs/unchanged 有目录但无 dev 变更。
function f_seedJsBase(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, '{"name":"declare-demo","version":"1.0.0"}');
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/docs/unchanged`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/docs/unchanged/index.md`, '# 已有文档');
}

// dev 侧变更：两个未归类文件（候选）+ 两层目录变更（目录预览批量添加）。
// 注意：候选不能选 .ini / .json 等共享配置扩展名（BUG-20261217-024 会自动归「配置变更」，
// 不再是未归类候选），这里用 assets/logo.svg（非配置扩展名、非 docs 精确命中）。
async function f_setupDevChanges(env) {
  for (const file of ['tools/gen-docs.mjs', 'assets/logo.svg', 'docs/guide/index.md', 'docs/guide/ref/options.md']) {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/${file}`, 'dev change\n');
  }
  assert.equal(env.git.i_run(['add', '--', 'tools', 'assets', 'docs']).status, 0, '夹具变更应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布变更 REQ-20261220-009']).status, 0, '夹具应实际提交到 dev');
}

// 播种一个草稿版本计划：清单对比页签挂在版本计划下（SC-02 切发布视图需要版本行入口）。
function f_seedVersionPlan(fs) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${i_VERSION.id}`, { recursive: true });
  fs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(i_VERSION));
}

// 打开设置并进入任务流程面板的「清单对比补充文件」分区。
// 断言「清单对比补充文件」分区已渲染。分区壳随任务流程面板同步渲染（数据异步加载、加载中
// 显示占位），所以先用既有「测试运行器」分区作为面板就绪信号，再直接清点分区壳——红灯核验
// 口径：分区未实现时立即得到 ERR_ASSERTION，不做长时间等待（等待超时不算有效红灯）。
async function f_expectSection(f) {
  const section = f.page.locator('#settings-flow section[aria-label="清单对比补充文件"]');
  await expect(f.page.locator('#settings-flow section.test-runner-settings'), '任务流程面板应渲染就绪').toBeVisible();
  assert.equal(await section.count(), 1, '设置「任务流程」面板应出现「清单对比补充文件」分区（REQ-20261220-009 SPEC-01，红灯：分区尚未实现）');
  return section;
}

async function f_openDeclareSection(t, seedExtra) {
  // REQ-20261219-004 修订：SC-02 经 f_gotoDiffTab 点「发布」页签进入发布视图，显式开启发布模块保持原口径
  const f = await i_openSettings(t, i_boardData({
    storageSeed: { 'atb.moduleFlags.build': 'on' },
    seed(fs) { f_seedJsBase(fs); f_seedVersionPlan(fs); if (seedExtra) seedExtra(fs); },
    setup: f_setupDevChanges,
  }));
  const section = await f_expectSection(f);
  return { f, section };
}

// 独立读取声明存储；未落盘返回 null。
function f_readDeclares(f) {
  try { return JSON.parse(f.environment.fs.readTextFile(f_DECLARES_FILE)); } catch { return null; }
}

// 从设置页切到发布视图并打开指定版本的清单对比页签。
async function f_gotoDiffTab(f) {
  await f.page.getByRole('button', { name: '发布', exact: true }).click();
  await expect(f.page.locator('#buildView'), '应进入发布视图').toBeVisible();
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="diff"]').click();
  await expect(f.page.locator('.bld-diff-grp').first(), '清单对比分组应随数据加载渲染').toBeVisible();
}

/** 场景：设置「任务流程」面板新增「清单对比补充文件」分区，控件齐备且与「测试运行器」并列。
 * 输入：【数据】JS 项目，dev 相对 main 有未归类候选 tools/gen-docs.mjs、assets/logo.svg；
 * 【界面】打开设置 → 任务流程面板。
 * 预期：分区出现在面板内，且「测试运行器」分区同样在面板内（并列）。
 * 预期 2：三个分类单选且默认选中「配置变更」；候选列出未归类文件（含看板路径不出现在候选——本夹具无看板变更，至少不报错）；手填路径、目录预览、添加按钮与历史清单齐备。
 * 单号：REQ-20261220-009（SPEC-01）
 */
test('SC-01 设置分区渲染且控件齐备', async function testDeclareSectionRendered(t) {
  const { f, section } = await f_openDeclareSection(t);
  // 预期 1：分区与「测试运行器」并列出现在任务流程面板
  await expect(f.page.locator('#settings-flow section.test-runner-settings'), '测试运行器分区应仍在面板内').toBeVisible();
  // 预期 2：分类单选三组、默认配置变更
  assert.equal(await section.locator('[name="rdDeclareCat"]').count(), 3, '分区应提供三个分类单选');
  await expect(section.locator('[name="rdDeclareCat"][value="config"]'), '分类默认应选中「配置变更」').toBeChecked();
  // 预期 2（续）：候选、手填、目录预览、添加与历史清单齐备
  await expect(section.locator('[data-rd-declare-file="tools/gen-docs.mjs"]'), '候选应列出未归类文件 tools/gen-docs.mjs').toBeVisible();
  await expect(section.locator('[data-rd-declare-file="assets/logo.svg"]'), '候选应列出未归类文件 assets/logo.svg').toBeVisible();
  await expect(section.locator('#rdDeclareManual'), '分区应提供手填路径输入').toBeVisible();
  await expect(section.locator('#rdDeclareDir'), '分区应提供目录路径输入').toBeVisible();
  await expect(section.getByRole('button', { name: '预览目录' }), '分区应提供目录预览按钮').toBeVisible();
  await expect(section.locator('#rdDeclareAdd'), '分区应提供添加按钮').toBeVisible();
  await expect(section.locator('#rdDeclareHistory'), '分区应显示历史清单').toBeVisible();
});

/** 场景：设置分区勾选候选并添加为「配置变更」，声明落盘且清单对比页签读到同一声明。
 * 输入：【界面】勾选 tools/gen-docs.mjs、保持默认分类、点「添加」；随后切到发布视图打开清单对比。
 * 预期：状态行提示已添加；声明存储真实落盘（路径分类 config）。
 * 预期 2：清单对比页签该文件出现在配置变更分组并带「补充」标记（共享存储，SPEC-04）。
 * 单号：REQ-20261220-009（SPEC-01 / SPEC-04）
 */
test('SC-02 设置添加候选落盘且页签同步', async function testSettingsAddPersistsAndSyncs(t) {
  const { f, section } = await f_openDeclareSection(t);
  assert.equal(f_readDeclares(f), null, '添加前声明存储不应存在');
  // 输入：勾选候选并添加
  await section.locator('[data-rd-declare-file="tools/gen-docs.mjs"]').check();
  await section.locator('#rdDeclareAdd').click();
  // 预期 1：状态反馈 + 独立落盘事实
  await expect(section.locator('#rdDeclareStatus'), '添加后应显示成功状态').toContainText('已添加');
  const stored = f_readDeclares(f);
  assert.ok(stored, '添加后声明存储应落盘');
  assert.equal(stored.files['tools/gen-docs.mjs']?.category, 'config', '声明分类应为配置变更');
  // 预期 2：清单对比页签按同一声明显示补充标记
  await f_gotoDiffTab(f);
  await expect(f.page.locator('.bld-diff-manual'), '页签应按声明显示补充标记').toHaveText('补充');
});

/** 场景：手填绝对路径、含 .. 路径与看板条目目录路径被拒，声明不落盘。
 * 输入：【界面】手填三种非法路径并逐次点「添加」。
 * 预期：每次都给出可操作错误（沿用数据层文案），声明存储始终未落盘。
 * 单号：REQ-20261220-009（SPEC-01 异常流程；承接 REQ-20261218-017 看板目录排除）
 */
test('SC-03 手填非法路径被拒不落盘', async function testManualInvalidPathsRejected(t) {
  const { f, section } = await f_openDeclareSection(t);
  for (const [path, message] of [
    ['/etc/passwd', '只能填仓库根相对路径'],
    ['../outside', '只能填仓库根相对路径'],
    ['agent-team-board/data/notes/release.md', '看板'],
  ]) {
    await section.locator('#rdDeclareManual').fill(path);
    await section.locator('#rdDeclareAdd').click();
    // 预期：错误可操作且不落盘
    await expect(section.locator('#rdDeclareError'), `应解释 ${path} 被拒的原因`).toContainText(message);
    assert.equal(f_readDeclares(f), null, `非法路径 ${path} 不能写声明存储`);
  }
});

/** 场景：分区按目录预览并批量添加；无变更与非法目录给可操作反馈且确认不可用。
 * 输入：【界面】目录填 docs/guide 预览后确认添加；再逐次填 docs/unchanged、../outside 预览。
 * 预期：预览含直接与嵌套文件，确认后两条路径按当前分类落盘。
 * 预期 2：无变更目录与越界目录分别给出原因反馈，确认按钮禁用且不落盘。
 * 单号：REQ-20261220-009（SPEC-01；承接 REQ-20261218-017 目录预览能力，口径改为项目级）
 */
test('SC-04 目录预览批量添加与非法目录反馈', async function testDirectoryPreviewAndBatchAdd(t) {
  const { f, section } = await f_openDeclareSection(t);
  // 输入：预览 docs/guide 并确认添加（默认分类配置变更）
  await section.locator('#rdDeclareDir').fill('docs/guide');
  await section.getByRole('button', { name: '预览目录' }).click();
  const preview = section.getByRole('region', { name: '目录预览' });
  await expect(preview, '预览应显示目录匹配的文件总数').toContainText('2 个文件');
  await expect(preview, '预览应包含目录下的直接文件').toContainText('docs/guide/index.md');
  await expect(preview, '预览应包含嵌套子目录下的文件').toContainText('docs/guide/ref/options.md');
  await section.locator('#rdDeclareDirGo').click();
  // 预期 1：两条路径按当前分类落盘，历史清单可见
  const stored = f_readDeclares(f);
  assert.ok(stored, '确认添加后声明存储应落盘');
  assert.equal(stored.files['docs/guide/index.md']?.category, 'config', '直接文件应按当前分类声明');
  assert.equal(stored.files['docs/guide/ref/options.md']?.category, 'config', '嵌套文件应按当前分类声明');
  await expect(section.locator('#rdDeclareHistory'), '历史清单应包含直接文件').toContainText('docs/guide/index.md');
  // 输入：非法与无变更目录（以确认添加后的声明快照为基线，验证无效预览不改写存储）
  const before = JSON.stringify(f_readDeclares(f));
  for (const [path, message] of [
    ['docs/unchanged', '没有符合条件的变更'],
    ['../outside', '仓库相对路径'],
  ]) {
    await section.locator('#rdDeclareDir').fill(path);
    await section.getByRole('button', { name: '预览目录' }).click();
    // 预期 2：可操作反馈且确认不可用、不改写存储
    await expect(section.locator('#rdDeclareError'), `应解释 ${path} 无法添加的原因`).toContainText(message);
    await expect(section.locator('#rdDeclareDirGo'), `不能确认 ${path} 的无效预览`).toBeDisabled();
    assert.equal(JSON.stringify(f_readDeclares(f)), before, `无效目录 ${path} 预览不能改写声明存储`);
  }
});

/** 场景：无候选时空态提示；历史清单对不在仓库的路径标注「仓库中暂无此路径」。
 * 输入：【数据】其一为无 dev 变更的项目；其二预置一条不存在路径的声明（装配期初始条件）。
 * 预期：无变更项目里候选区显示「本次没有待归类的变更文件」。
 * 预期 2：历史清单显示 docs/future.md 并带「仓库中暂无此路径」标注。
 * 单号：REQ-20261220-009（SPEC-01；承接 REQ-20261216-018 SC-18 空态与未入库标注）
 */
test('SC-05 候选空态与历史未入库标注', async function testEmptyStateAndMissingNote(t) {
  // 其一：无 dev 变更 → 候选空态
  const empty = await i_openSettings(t, i_boardData({ seed: f_seedJsBase, setup: async () => {} }));
  const emptySection = await f_expectSection(empty);
  await expect(emptySection.getByText('本次没有待归类的变更文件'), '无候选时应显示空态提示').toBeVisible();
  // 其二：预置一条未入库声明
  const f = await i_openSettings(t, i_boardData({
    seed(fs) {
      f_seedJsBase(fs);
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds`, { recursive: true });
      fs.writeFileSync(f_DECLARES_FILE, JSON.stringify({ updatedAt: '2026-12-20T00:00:00.000Z', files: { 'docs/future.md': { category: 'docs', addedAt: '2026-12-20T00:00:00.000Z' } } }));
    },
    setup: f_setupDevChanges,
  }));
  const section = await f_expectSection(f);
  // 预期 2：历史清单标注未入库路径
  await expect(section.locator('#rdDeclareHistory'), '历史清单应包含预置路径').toContainText('docs/future.md');
  await expect(section.locator('#rdDeclareHistory'), '未入库路径应带标注').toContainText('仓库中暂无此路径');
});
