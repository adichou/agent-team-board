// REQ-20261221-004 红灯用例：清单对比页签读取「项目目录」（SPEC-06 / SPEC-08）。页签分组改四组
//（SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件），按分类条目（默认行加手动行）匹配归组，
// 文件条目优先、目录条目取最长、手动条目优先于默认规则，测试代码变更整笔不列入；设置保存后
// 页签读到新条目、页签移出删除 catalog 手动条目。真实页面黑盒：lite 装配（内存卷 + 内存 Git +
// 真实服务端），分组结构兼经 GET /api/build/release-diff 响应独立观测。页签仍为三组且读旧声明
// 存储，登记用例当前红灯是预期（首个失败点为即时断言，非等待超时）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_openBoard, i_PROJECT_ROOT, i_setDefaultStorageSeed } from '../../lib/lite-board.mjs';

// REQ-20261219-004 修订（随合并同步，用例之外的装配层缺省，各用例标题与正文不变）：其发布模块
// 特性开关合入后，标准模式默认不渲染「发布」页签；本文件 SC-09 / SC-11 经 f_openDiffTab 打开
// 清单对比页签需要该入口存在。沿 019-004 在 lite-build-util i_openBuild 的同款缺省口径，本文件
// 装配层统一显式开启发布模块（用例显式传入 storageSeed 时以其为准）。
i_setDefaultStorageSeed({ 'atb.moduleFlags.build': 'on' });

const f_CATALOG_FILE = `${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`;

// 页签四组固定顺序（README SPEC-06）。
const f_DIFF_TITLES = ['SKILLS 文件', '配置文件', '产品使用文档', '对外接口文件'];

// JS 项目基线：根清单（bin 入口指向 bin/cli.mjs）+ 产品文档；git 基线把它们带进 main 与 dev。
function f_seedJsBase(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({
    name: 'dirs-diff-demo', version: '1.0.0', bin: { 'dirs-diff-demo': 'bin/cli.mjs' },
  }));
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
}

// 播种一个草稿版本计划（清单对比页签挂在版本计划下，无版本计划时页签入口不存在）。
function f_seedVersionPlan(fs) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${i_VERSION.id}`, { recursive: true });
  fs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(i_VERSION));
}

// 预置 catalog 手动条目（装配期初始条件；migratedAt 置位避免触发迁移）。
function f_seedCatalog(fs, manual) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/project-dirs`, { recursive: true });
  fs.writeFileSync(f_CATALOG_FILE, JSON.stringify({
    version: 1, updatedAt: '2026-12-25T00:00:00.000Z', migratedAt: '2026-12-25T00:00:00.000Z', manual,
  }));
}

// dev 侧变更：按 { 文件: 内容 } 写入内存卷并提交到 dev（页签只看 main..dev 分支差异）。
function f_commitDev(env, subject, files) {
  const entries = Object.entries(files);
  for (const [file, contents] of entries) {
    const target = `${i_PROJECT_ROOT}/${file}`;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
  assert.equal(env.git.i_run(['add', '--', ...entries.map(([file]) => file)]).status, 0, '夹具变更应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', subject]).status, 0, '夹具应实际提交到 dev');
}

// 打开指定版本的清单对比页签。
async function f_openDiffTab(f) {
  await f.page.getByRole('button', { name: '发布', exact: true }).click();
  await expect(f.page.locator('#buildView'), '应进入发布视图').toBeVisible();
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="diff"]').click();
  await expect(f.page.locator('.bld-diff-grp').first(), '清单对比分组应随数据加载渲染').toBeVisible();
}

// 经生产 HTTP 接口读取清单对比载荷（页签数据层，与页面渲染同源）。
async function f_fetchDiff(f) {
  const res = await f.environment.http.request('GET', `/api/build/release-diff?id=${encodeURIComponent(i_VERSION.id)}`);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status}`);
  return res.json;
}

/** 场景：页签分四组并按分类条目匹配归组——手动目录/文件条目命中各自分组；配置默认规则命中
 * package.json；package.json bin 入口按默认清单（REQ-20261225-005 SPEC-01/06）归对外接口组；
 * 测试代码条目命中的变更整笔不进四组、也不进「添加文件」候选（README SPEC-06 只排除测试代码）；
 * 内部实现未命中任何条目，不进四组、照旧留在候选 extra（与既有 015-004 / 021「未归类文件
 * 如实留候选」口径一致）。
 * 输入：【数据】预置 catalog（docs 目录 docs/guide、api 文件 api/iface.json、skills 目录
 * skills-ext、tests 目录 my-tests），package.json bin 指向 bin/cli.mjs；dev 一笔提交触碰
 * docs/guide/index.md、api/iface.json、skills-ext/g.md、my-tests/a.test.mjs、package.json、
 * bin/cli.mjs、scripts/lib/inner.mjs；【界面】先经生产接口核对分组与候选，再打开清单对比页签
 * 看渲染。
 * 预期：分组恰为四组；docs/guide/index.md 在产品使用文档组（手动标记）、api/iface.json 与
 * bin/cli.mjs（bin 入口，默认清单）在对外接口组、skills-ext/g.md 在 SKILLS 文件组、package.json
 * 在配置文件组；my-tests/a.test.mjs 不在任何分组也不在候选 extra；scripts/lib/inner.mjs 不进
 * 四组、候选 extra 恰含这一个未归类文件。
 * 单号：REQ-20261221-004（SPEC-06）；bin 入口归组预期随 REQ-20261225-005（SPEC-06）修订
 */
test('SC-09 页签四组按条目归组且测试代码不列入候选', async function testDiffTabFourGroups(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedJsBase(fs);
      f_seedVersionPlan(fs);
      f_seedCatalog(fs, {
        allCode: [], tests: [{ path: 'my-tests', type: 'dir' }], build: [], ui: [],
        skills: [{ path: 'skills-ext', type: 'dir' }],
        config: [], docs: [{ path: 'docs/guide', type: 'dir' }],
        api: [{ path: 'api/iface.json', type: 'file' }],
      });
    },
    setup: async (env) => {
      f_commitDev(env, 'feat: 目录分类夹具', {
        'package.json': JSON.stringify({ name: 'dirs-diff-demo', version: '1.0.1', bin: { 'dirs-diff-demo': 'bin/cli.mjs' } }),
        'docs/guide/index.md': '# 指南\n',
        'api/iface.json': '{ "openapi": "3.0" }\n',
        'skills-ext/g.md': '# 技能\n',
        'my-tests/a.test.mjs': "import { test } from 'node:test';\ntest('x', () => {});\n",
        'bin/cli.mjs': '#!/usr/bin/env node\nconsole.log(1);\n',
        'scripts/lib/inner.mjs': 'export const inner = 1;\n',
      });
    },
  }));
  // 预期 1：生产接口载荷按四组归组（页签同源数据；红灯口径：现响应仍为三组，即时断言失败）
  const payload = await f_fetchDiff(f);
  assert.deepEqual(Object.keys(payload.groups), ['skills', 'config', 'docs', 'api'], `分组应为四组，实得：${JSON.stringify(Object.keys(payload.groups))}`);
  assert.deepEqual(payload.groups.docs.map((r) => r.path), ['docs/guide/index.md'], '产品使用文档组应按手动目录条目命中 docs/guide/index.md');
  assert.deepEqual(payload.groups.api.map((r) => r.path), ['api/iface.json', 'bin/cli.mjs'], '对外接口组应含手动条目 api/iface.json 与 package.json bin 入口 bin/cli.mjs（REQ-20261225-005 默认清单）');
  assert.deepEqual(payload.groups.skills.map((r) => r.path), ['skills-ext/g.md'], 'SKILLS 文件组应按手动目录条目命中 skills-ext/g.md');
  assert.ok(payload.groups.config.some((r) => r.path === 'package.json'), '配置文件组应按默认规则命中 package.json');
  const extraPaths = payload.extra.map((r) => r.path);
  const groupedPaths = Object.values(payload.groups).flat().map((r) => r.path);
  // 预期 1b：测试代码条目命中的变更整笔不进四组、也不进候选 extra（README SPEC-06）
  assert.ok(!groupedPaths.includes('my-tests/a.test.mjs'), `my-tests/a.test.mjs 不应出现在四组中（实得分组：${JSON.stringify(payload.groups)}）`);
  assert.ok(!extraPaths.includes('my-tests/a.test.mjs'), `my-tests/a.test.mjs 不应出现在「添加文件」候选 extra（实得：${JSON.stringify(extraPaths)}）`);
  // 预期 1c：内部实现未命中任何条目——不进四组，照旧留在候选 extra（015-004 / 021 同口径守护；
  // bin 入口自 REQ-20261225-005 起按 package.json 默认清单归对外接口组，不再落候选）
  assert.ok(!groupedPaths.includes('scripts/lib/inner.mjs'),
    `内部实现不应出现在四组中（实得分组：${JSON.stringify(payload.groups)}）`);
  assert.deepEqual([...extraPaths].sort(), ['scripts/lib/inner.mjs'],
    `未命中条目的内部实现应如实留在候选 extra，实得：${JSON.stringify(extraPaths)}`);
  // 预期 2：页签渲染四组且标题顺序一致；手动条目行带「补充」标记
  await f_openDiffTab(f);
  const titles = await f.page.locator('.bld-diff-grp-h span').allInnerTexts();
  assert.deepEqual(titles.filter((s) => !/^（\d+）$/.test(s)), f_DIFF_TITLES, `页签分组标题应为四组，实得：${JSON.stringify(titles)}`);
  const docsGroup = f.page.locator('.bld-diff-grp', { has: f.page.locator('[data-diff-grp="docs"]') });
  await expect(docsGroup.locator('.bld-diff-manual'), '手动条目行应带补充标记').toHaveText('补充');
});

/** 场景：匹配优先级——文件条目优先于目录条目，多条目录条目命中时取路径最长的分类。
 * 输入：【数据】预置 catalog：配置文件目录条目 scripts/*、SKILLS 文件目录条目 scripts/ext/*、
 * 产品使用文档文件条目 scripts/tests-plan.md；dev 一笔提交触碰 scripts/tests-plan.md、
 * scripts/ext/x.md 与 scripts/lib/a.mjs；经生产接口读分组。
 * 预期：scripts/tests-plan.md 按文件条目归产品使用文档（优先于配置文件目录条目，且不重复出现）；
 * scripts/ext/x.md 按更长目录条目归 SKILLS 文件；scripts/lib/a.mjs 归配置文件。
 * 单号：REQ-20261221-004（SPEC-06）
 */
test('SC-10 文件条目优先与目录最长匹配', async function testDiffMatchPrecedence(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedJsBase(fs);
      f_seedVersionPlan(fs);
      f_seedCatalog(fs, {
        allCode: [], tests: [], build: [], ui: [],
        skills: [{ path: 'scripts/ext', type: 'dir' }],
        config: [{ path: 'scripts', type: 'dir' }],
        docs: [{ path: 'scripts/tests-plan.md', type: 'file' }],
        api: [],
      });
    },
    setup: async (env) => {
      f_commitDev(env, 'feat: 匹配优先级夹具', {
        'scripts/tests-plan.md': '# 计划\n',
        'scripts/ext/x.md': '# 扩展\n',
        'scripts/lib/a.mjs': 'export const a = 1;\n',
      });
    },
  }));
  const payload = await f_fetchDiff(f);
  assert.deepEqual(payload.groups.docs.map((r) => r.path), ['scripts/tests-plan.md'], '文件条目应优先于目录条目（scripts/tests-plan.md 归产品使用文档）');
  assert.deepEqual(payload.groups.skills.map((r) => r.path), ['scripts/ext/x.md'], '更长目录条目应胜出（scripts/ext/x.md 归 SKILLS 文件）');
  assert.ok(payload.groups.config.some((r) => r.path === 'scripts/lib/a.mjs'), 'scripts/lib/a.mjs 应归配置文件目录条目');
  assert.ok(!payload.groups.config.some((r) => r.path === 'scripts/tests-plan.md'), 'scripts/tests-plan.md 不应同时出现在配置文件组（一个文件只归一组）');
});

/** 场景：三处读取一致（SPEC-08 设置 ↔ 页签方向）——设置里添加手动条目保存后，页签按新条目
 * 分组；页签行上「移出」删除 catalog 手动条目，设置里对应手动条目消失。
 * 输入：【数据】dev 一笔提交新增 docs/extra.md（未命中任何条目）；【界面】设置 → 项目目录
 * 按文件添加 docs/extra.md 并保存 → 打开页签确认归组与标记 → 点「移出」→ 回设置看手动行。
 * 预期：保存后 catalog 落盘；页签产品使用文档组出现 docs/extra.md 且带补充标记；移出后该文件
 * 从页签消失、catalog 手动条目删除，设置面板产品使用文档手动行不再含它。
 * 单号：REQ-20261221-004（SPEC-06 / SPEC-08）
 */
test('SC-11 设置保存同步页签且页签移出回写存储', async function testSettingsSaveSyncsWithDiffTab(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) { f_seedJsBase(fs); f_seedVersionPlan(fs); },
    setup: async (env) => f_commitDev(env, 'feat: 新增随版文档', { 'docs/extra.md': '# 额外\n' }),
  }));
  // 输入：设置面板按文件添加 docs/extra.md 并保存（红灯口径：面板未实现，导航即时断言先失败）
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  await expect(nav.getByRole('button', { name: '任务流程', exact: true }), '设置左栏应渲染就绪').toBeVisible();
  const navDirs = nav.getByRole('button', { name: '项目目录', exact: true });
  assert.equal(await navDirs.count(), 1, '设置左栏应出现「项目目录」导航（REQ-20261221-004 SPEC-01，红灯）');
  await navDirs.click();
  const panel = f.page.locator('#settings-dirs');
  assert.equal(await panel.count(), 1, '应存在「项目目录」面板容器（红灯）');
  await panel.locator('[data-pd-row="docs"] [data-pd-add="docs"]').click();
  const dialog = panel.locator('[role="dialog"]');
  await dialog.locator('#pdAddInput').fill('docs/extra.md');
  await dialog.locator('[data-pd-add-confirm]').click();
  await panel.locator('#pdSave').click();
  await expect(panel.locator('#pdStatus'), '保存应成功').toHaveText('已保存');
  const stored = JSON.parse(f.environment.fs.readTextFile(f_CATALOG_FILE));
  assert.deepEqual(stored.manual.docs, [{ path: 'docs/extra.md', type: 'file' }], 'catalog 应落盘手动条目');
  // 预期 1：页签按新条目归组并带补充标记
  await f_openDiffTab(f);
  const docsGroup = f.page.locator('.bld-diff-grp', { has: f.page.locator('[data-diff-grp="docs"]') });
  await expect(docsGroup.locator('[data-diff-file="docs/extra.md"]'), '页签应按新条目列出 docs/extra.md').toBeVisible();
  await expect(docsGroup.locator('.bld-diff-manual'), '手动条目应带补充标记').toHaveText('补充');
  // 输入：页签行上移出，等页签刷新（回到默认归类即不再列出）
  await docsGroup.locator('[data-diff-remove="docs/extra.md"]').click();
  await expect(docsGroup.locator('[data-diff-file="docs/extra.md"]'), '移出后该文件应从页签消失').toHaveCount(0);
  // 预期 2：catalog 手动条目真实删除
  const afterRemove = JSON.parse(f.environment.fs.readTextFile(f_CATALOG_FILE));
  assert.deepEqual(afterRemove.manual.docs, [], '移出应删除 catalog 手动条目');
  // 预期 3：回到设置，手动行不再含该条目
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await nav.getByRole('button', { name: '项目目录', exact: true }).click();
  await expect(f.page.locator('#settings-dirs [data-pd-row="docs"]'), '移出后设置手动行应不再有该条目').not.toContainText('docs/extra.md');
});
