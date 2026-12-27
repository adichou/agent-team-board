// REQ-20261225-005 红灯用例：设置「项目目录」对外接口文件默认行读取 package.json 入口清单
//（SPEC-01 ～ SPEC-05 / SPEC-07 / SPEC-08）。真实页面黑盒：lite 装配（内存卷 + 真实服务端），
// 经设置左栏导航进入「项目目录」面板，按 package.json 的 exports / bin / main / types 四字段
// 断言默认行条目、说明句三态、手动行去重显示与英文文案。默认清单功能尚未实现（api 默认行恒为
// 空、说明句恒为旧文案），登记用例当前红灯是预期：首个失败点为等待行渲染后的即时 count /
// deepEqual 断言（ERR_ASSERTION），非等待超时或加载错误。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

// 项目目录存储唯一数据源（catalog 落盘独立观测；manual 手动条目保存语义由本单 SC-10 与
// REQ-20261221-004 既有用例共同守护）。
const f_CATALOG_FILE = `${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`;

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

// 在项目根写一批相对路径文件（内容缺省为一行导出，仅为存在性与扩展名服务）。
function f_seedFiles(fs, files) {
  for (const [rel, content] of Object.entries(files)) {
    const target = `${i_PROJECT_ROOT}/${rel}`;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content ?? 'export const demo = 1;\n');
  }
}

// 打开设置并进入「项目目录」面板；等待对外接口文件行随数据加载渲染（加载占位阶段行不存在，
// 行渲染即数据已到，随后的即时读取不与加载竞态）。
async function f_openDirsPanel(t, boardOptions = {}) {
  const f = await i_openSettings(t, boardOptions);
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  await expect(nav.getByRole('button', { name: '任务流程', exact: true }), '设置左栏应渲染就绪').toBeVisible();
  await nav.getByRole('button', { name: '项目目录', exact: true }).click();
  const panel = f.page.locator('#settings-dirs');
  await panel.locator('[data-pd-row="api"]').waitFor();
  return { f, panel };
}

// 按分类键取表行。
function f_row(panel, key) {
  return panel.locator(`[data-pd-row="${key}"]`);
}

// 读对外接口文件行默认条目（服务端下发顺序，即排序后清单）。
async function f_apiDefaultPaths(panel) {
  return f_row(panel, 'api').locator('[data-pd-default]').evaluateAll((els) => els.map((el) => el.getAttribute('data-pd-default')));
}

/** 场景：对外接口文件默认行按 package.json 四字段识别入口——字符串直接取，对象 / 数组逐层取
 * 字符串值（条件导出多层嵌套取到底），bin 对象每个命令的目标都取（SPEC-01）。
 * 输入：【数据】package.json 同时含 main、types、bin（对象两命令）、exports（字符串值 +
 * import/require/node.default 三层嵌套 + 直接字符串键）；全部指向存在的 .mjs/.js/.cjs/.d.ts 文件；
 * 【界面】打开设置 →「项目目录」面板。
 * 预期：默认行列出全部 9 个入口文件（排序后），与字段形态无关。
 * 单号：REQ-20261225-005（SPEC-01）
 */
test('SC-01 四字段全形态识别入口清单', async function testApiDefaultsListAllManifestFields(t) {
  const { panel } = await f_openDirsPanel(t, i_boardData({
    seed(fs) {
      f_seedFiles(fs, {
        'package.json': JSON.stringify({
          name: 'api-demo', version: '1.0.0',
          main: './lib/main-entry.mjs',
          types: './types/index.d.ts',
          bin: { one: './bin/one.mjs', two: './bin/two.js' },
          exports: {
            '.': './dist/root.mjs',
            './extra': { import: './dist/extra-esm.mjs', require: './dist/extra-cjs.cjs', node: { default: './dist/extra-node.mjs' } },
            './plugin': './scripts/plugin.mjs',
          },
        }),
        'lib/main-entry.mjs': 'export const main = 1;\n',
        'types/index.d.ts': 'export declare const t: number;\n',
        'bin/one.mjs': '#!/usr/bin/env node\n',
        'bin/two.js': '#!/usr/bin/env node\n',
        'dist/root.mjs': 'export const root = 1;\n',
        'dist/extra-esm.mjs': 'export const esm = 1;\n',
        'dist/extra-cjs.cjs': 'module.exports = 1;\n',
        'dist/extra-node.mjs': 'export const node = 1;\n',
        'scripts/plugin.mjs': 'export const plugin = 1;\n',
      });
      f_seedCatalog(fs, { allCode: [], tests: [], build: [], ui: [], skills: [], config: [], docs: [], api: [] });
    },
  }));
  // 输入：打开面板读默认行条目（行渲染即数据已到）
  const paths = await f_apiDefaultPaths(panel);
  // 预期 1：四字段全部形态的入口文件都进默认清单（排序后恰为 9 条）
  assert.deepEqual(paths, [
    'bin/one.mjs', 'bin/two.js',
    'dist/extra-cjs.cjs', 'dist/extra-esm.mjs', 'dist/extra-node.mjs', 'dist/root.mjs',
    'lib/main-entry.mjs', 'scripts/plugin.mjs', 'types/index.d.ts',
  ], `默认行应按 package.json 四字段列出全部入口文件，实得：${JSON.stringify(paths)}`);
  // 预期 2：默认行条目不带 ×（× 只在手动行）
  assert.equal(await f_row(panel, 'api').locator('[data-pd-remove]').count(), 0, '默认行条目不应带删除按钮 ×');
  // 预期 3：手动行「+ 添加」照旧可用
  assert.equal(await f_row(panel, 'api').locator('[data-pd-add="api"]').count(), 1, '对外接口文件行应保留「+ 添加」入口');
});

/** 场景：含通配的入口值按项目实际文件展开成具体路径，展开不到任何文件时不产生条目（SPEC-02）。
 * 输入：【数据】package.json 的 exports 值含 ./scripts/rules/*.mjs（实际有 a.mjs、b.mjs 与
 * 子目录 sub/c.mjs）与 ./scripts/none/*.mjs（目录不存在），bin 为字符串 ./bin/str.mjs；
 * 【界面】打开面板。
 * 预期：通配展开为实际存在的 3 个 .mjs（* 跨路径段命中子目录文件），空展开条目不产生条目，
 * bin 字符串直接计入；默认行共 4 条。
 * 单号：REQ-20261225-005（SPEC-02）
 */
test('SC-02 通配按实际文件展开且空展开不产条目', async function testApiDefaultsExpandGlobsToRealFiles(t) {
  const { panel } = await f_openDirsPanel(t, i_boardData({
    seed(fs) {
      f_seedFiles(fs, {
        'package.json': JSON.stringify({
          name: 'api-glob-demo', version: '1.0.0',
          bin: './bin/str.mjs',
          exports: { './rules/*': './scripts/rules/*.mjs', './empty/*': './scripts/none/*.mjs' },
        }),
        'bin/str.mjs': '#!/usr/bin/env node\n',
        'scripts/rules/a.mjs': 'export const a = 1;\n',
        'scripts/rules/b.mjs': 'export const b = 1;\n',
        'scripts/rules/sub/c.mjs': 'export const c = 1;\n',
      });
      f_seedCatalog(fs, { allCode: [], tests: [], build: [], ui: [], skills: [], config: [], docs: [], api: [] });
    },
  }));
  // 输入：打开面板读默认行条目
  const paths = await f_apiDefaultPaths(panel);
  // 预期 1：通配展开为实际文件（含子目录命中），空展开不产生条目，bin 字符串直接计入
  assert.deepEqual(paths, [
    'bin/str.mjs', 'scripts/rules/a.mjs', 'scripts/rules/b.mjs', 'scripts/rules/sub/c.mjs',
  ], `通配条目应按实际文件展开且空展开不产条目，实得：${JSON.stringify(paths)}`);
  // 预期 2：识别出条目时不显示说明句
  assert.equal(await f_row(panel, 'api').locator('.pd-default-note').count(), 0, '识别出入口后不应再显示说明句');
});

/** 场景：入口值按扩展名与存在性过滤——非白名单扩展名、不存在的文件、指向目录的条目都不列
 * （SPEC-03），白名单内存在的文件照常列出（对照组）。
 * 输入：【数据】package.json：main 指向 .json（扩展名不支持）、types 指向不存在的 .d.ts、
 * bin 对象含存在的 .cjs（对照组）、exports 含指向目录（./lib 与 ./lib/）与不存在的 .js；
 * 【界面】打开面板。
 * 预期：默认行恰为 bin/exists.cjs 一条，其余四类候选全部不列。
 * 单号：REQ-20261225-005（SPEC-03）
 */
test('SC-03 扩展名白名单存在性与目录条目过滤', async function testApiDefaultsFilterExtensionsAndExistence(t) {
  const { panel } = await f_openDirsPanel(t, i_boardData({
    seed(fs) {
      f_seedFiles(fs, {
        'package.json': JSON.stringify({
          name: 'api-filter-demo', version: '1.0.0',
          main: './lib/entry.json',
          types: './types/missing.d.ts',
          bin: { tool: './bin/exists.cjs' },
          exports: { './dir': './lib', './dir-slash': './lib/', './missing': './lib/nope.js' },
        }),
        'bin/exists.cjs': 'module.exports = 1;\n',
        'lib/keep.mjs': 'export const keep = 1;\n',
      });
      f_seedCatalog(fs, { allCode: [], tests: [], build: [], ui: [], skills: [], config: [], docs: [], api: [] });
    },
  }));
  // 输入：打开面板读默认行条目
  const paths = await f_apiDefaultPaths(panel);
  // 预期 1：仅扩展名白名单内且存在的文件列入；目录与不存在 / 不支持扩展名的候选不列
  assert.deepEqual(paths, ['bin/exists.cjs'], `默认行应只保留白名单扩展名且存在的入口文件，实得：${JSON.stringify(paths)}`);
  // 预期 2：识别出条目时不显示说明句
  assert.equal(await f_row(panel, 'api').locator('.pd-default-note').count(), 0, '识别出入口后不应再显示说明句');
});

/** 场景：默认行像「配置文件」一样显示只读默认条目，旧说明句不再出现，手动行两件套照旧
 * （SPEC-04）。
 * 输入：【数据】package.json exports 指向两个存在的文件；catalog 预置对外接口手动条目
 * dist/manual-note.mjs；【界面】打开面板。
 * 预期：默认行两条（无 ×），行内不再出现「默认规则按代码符号自动判定」旧说明句、说明句元素
 * 不存在；手动条目带 × 照旧显示，「+ 添加」保留。
 * 单号：REQ-20261225-005（SPEC-04）
 */
test('SC-04 默认行只读展示且旧说明句下线', async function testApiDefaultRowShowsReadonlyEntries(t) {
  const { panel } = await f_openDirsPanel(t, i_boardData({
    seed(fs) {
      f_seedFiles(fs, {
        'package.json': JSON.stringify({
          name: 'api-row-demo', version: '1.0.0',
          exports: { '.': './dist/app.mjs', './util': './dist/util.js' },
        }),
        'dist/app.mjs': 'export const app = 1;\n',
        'dist/util.js': 'export const util = 1;\n',
      });
      f_seedCatalog(fs, { allCode: [], tests: [], build: [], ui: [], skills: [], config: [], docs: [], api: [{ path: 'dist/manual-note.mjs', type: 'file' }] });
    },
  }));
  // 输入：打开面板读行内容
  const paths = await f_apiDefaultPaths(panel);
  const rowText = await f_row(panel, 'api').innerText();
  // 预期 1：默认行显示 package.json 识别出的条目（红灯点：当前默认行恒为空）
  assert.deepEqual(paths, ['dist/app.mjs', 'dist/util.js'], `默认行应显示识别出的入口条目，实得：${JSON.stringify(paths)}`);
  // 预期 2：旧说明句不再出现，说明句元素不存在
  assert.ok(!rowText.includes('默认规则按代码符号自动判定'), `识别出入口后不应再显示旧自动判定说明句，实得：${rowText}`);
  assert.equal(await f_row(panel, 'api').locator('.pd-default-note').count(), 0, '识别出入口后不应渲染说明句元素');
  // 预期 3：手动行照旧——手动条目带 ×，「+ 添加」保留
  await expect(f_row(panel, 'api').locator('[data-pd-entry="dist/manual-note.mjs"]'), '手动条目应照旧显示').toBeVisible();
  assert.equal(await f_row(panel, 'api').locator('[data-pd-add="api"]').count(), 1, '手动行「+ 添加」应保留');
});

/** 场景：没有 package.json 或清单为空时默认行显示新说明句，手动添加照常可用并保存落盘；
 * 无 package.json 项目与只有 Package.swift 的 Swift 项目同样显示（SPEC-05）。
 * 输入：【数据】三态项目——其一 package.json 无四个入口字段，其二无 package.json，其三只有
 * Package.swift；【界面】各自打开面板读说明句；其一点「+ 添加」按文件加 manual/extra.mjs 并保存。
 * 预期：三态说明句均为「未从 package.json 识别出对外接口入口，可手动添加」；添加保存后状态
 * 「已保存」，catalog 手动条目真实落盘。
 * 单号：REQ-20261225-005（SPEC-05）
 */
test('SC-05 无入口三态说明句与手动添加照常可用', async function testApiDefaultNoteStatesAndManualAddStillWorks(t) {
  // 态 1：package.json 无入口字段——读说明句并做一次手动添加保存
  const empty = await f_openDirsPanel(t, i_boardData({
    seed(fs) {
      f_seedFiles(fs, { 'package.json': JSON.stringify({ name: 'api-empty-demo', version: '1.0.0' }) });
      f_seedCatalog(fs, { allCode: [], tests: [], build: [], ui: [], skills: [], config: [], docs: [], api: [] });
    },
  }));
  // 输入：读说明句文本
  const noteText = await empty.panel.locator('[data-pd-row="api"] .pd-default-note').innerText();
  // 预期 1：清单为空时说明句为新文案（红灯点：当前为旧自动判定说明句）
  assert.match(noteText, /未从 package\.json 识别出对外接口入口，可手动添加/, `清单为空时说明句应为新文案，实得：${noteText}`);
  // 输入：手动按文件添加 manual/extra.mjs 并保存
  await f_row(empty.panel, 'api').locator('[data-pd-add="api"]').click();
  const dialog = empty.panel.locator('[role="dialog"]');
  await dialog.locator('#pdAddInput').fill('manual/extra.mjs');
  await dialog.locator('[data-pd-add-confirm]').click();
  await empty.panel.locator('#pdSave').click();
  await expect(empty.panel.locator('#pdStatus'), '保存应成功').toHaveText('已保存');
  const stored = f_readCatalog(empty.f);
  assert.deepEqual(stored?.manual?.api, [{ path: 'manual/extra.mjs', type: 'file' }], '手动添加应照常落盘 catalog');
  // 态 2：无 package.json 项目——同一句说明
  const noPkg = await f_openDirsPanel(t, i_boardData({ seed: () => {} }));
  const noPkgNote = await noPkg.panel.locator('[data-pd-row="api"] .pd-default-note').innerText();
  assert.match(noPkgNote, /未从 package\.json 识别出对外接口入口，可手动添加/, `无 package.json 时说明句应为新文案，实得：${noPkgNote}`);
  // 态 3：只有 Package.swift 的 Swift 项目——沿用同一句说明
  const swift = await f_openDirsPanel(t, i_boardData({
    seed: (fs) => fs.writeFileSync(`${i_PROJECT_ROOT}/Package.swift`, '// swift-tools-version:5.9\nimport PackageDescription\n'),
  }));
  const swiftNote = await swift.panel.locator('[data-pd-row="api"] .pd-default-note').innerText();
  assert.match(swiftNote, /未从 package\.json 识别出对外接口入口，可手动添加/, `Swift 项目说明句应沿用新文案，实得：${swiftNote}`);
});

/** 场景：手动条目与默认清单重复时对外接口行只显示一次（默认行），catalog 手动条目保留、保存
 * 不因同一分类内重复被拒（SPEC-07）。
 * 输入：【数据】package.json exports 指向 scripts/plugin.mjs 与 scripts/other.mjs（都存在），
 * catalog 预置手动条目 scripts/plugin.mjs（与默认清单重复）；【界面】打开面板观察两行，再手动
 * 添加 manual/new.mjs 保存。
 * 预期：默认行两条齐全；重复条目只在默认行显示（手动行不再列出）；catalog 手动条目保留；追加
 * 保存成功且两条手动条目都在 catalog。
 * 单号：REQ-20261225-005（SPEC-07）
 */
test('SC-06 默认与手动重复面板只显示一次且保存不拒', async function testApiDefaultManualDuplicateShowsOnce(t) {
  const { f, panel } = await f_openDirsPanel(t, i_boardData({
    seed(fs) {
      f_seedFiles(fs, {
        'package.json': JSON.stringify({
          name: 'api-dup-demo', version: '1.0.0',
          exports: { './plugin': './scripts/plugin.mjs', './other': './scripts/other.mjs' },
        }),
        'scripts/plugin.mjs': 'export const plugin = 1;\n',
        'scripts/other.mjs': 'export const other = 1;\n',
      });
      f_seedCatalog(fs, { allCode: [], tests: [], build: [], ui: [], skills: [], config: [], docs: [], api: [{ path: 'scripts/plugin.mjs', type: 'file' }] });
    },
  }));
  // 输入：打开面板读两行显示与 catalog
  const defaultPaths = await f_apiDefaultPaths(panel);
  // 预期 1：默认行显示 package.json 识别出的两条（红灯点：当前默认行恒为空）
  assert.deepEqual(defaultPaths, ['scripts/other.mjs', 'scripts/plugin.mjs'], `默认行应显示识别出的入口条目，实得：${JSON.stringify(defaultPaths)}`);
  // 预期 2：与默认清单重复的手动条目只在默认行显示一次，手动行不再列出
  assert.equal(await f_row(panel, 'api').locator('[data-pd-entry="scripts/plugin.mjs"]').count(), 0, '与默认清单重复的手动条目不应在手动行重复显示');
  // 预期 3：显示去重不改存储——catalog 手动条目保留
  const before = f_readCatalog(f);
  assert.deepEqual(before?.manual?.api, [{ path: 'scripts/plugin.mjs', type: 'file' }], '显示去重不应改写 catalog 手动条目');
  // 输入：再手动添加一条并保存（同一分类内默认与手动重复不被拒绝）
  await f_row(panel, 'api').locator('[data-pd-add="api"]').click();
  const dialog = panel.locator('[role="dialog"]');
  await dialog.locator('#pdAddInput').fill('manual/new.mjs');
  await dialog.locator('[data-pd-add-confirm]').click();
  await panel.locator('#pdSave').click();
  await expect(panel.locator('#pdStatus'), '同分类内默认与手动重复不拒绝保存').toHaveText('已保存');
  // 预期 4：保存后 catalog 含重复条目与新条目
  const after = f_readCatalog(f);
  assert.deepEqual(after?.manual?.api, [
    { path: 'scripts/plugin.mjs', type: 'file' }, { path: 'manual/new.mjs', type: 'file' },
  ], '保存后 catalog 应同时保留重复的手动条目与新增条目');
});

/** 场景：英文界面下说明句随词典切换为英文（SPEC-08，新说明句词条中英文同步）。
 * 输入：【数据】无 package.json 项目（说明句态）；【界面】打开面板后点顶栏语言按钮切英文，读说明句。
 * 预期：说明句显示英文词条（含 package.json 字样），不残留中文原文。
 * 单号：REQ-20261225-005（SPEC-08）
 */
test('SC-07 英文界面说明句中英文同步', async function testApiDefaultNoteEnglishTranslation(t) {
  const { f, panel } = await f_openDirsPanel(t, i_boardData({ seed: () => {} }));
  // 输入：切英文后读说明句（applyLang 同步翻译整页）
  await f.page.locator('#btnLang').click();
  const noteText = await f_row(panel, 'api').locator('.pd-default-note').innerText();
  // 预期 1：说明句已是英文词条（红灯点：当前只有旧说明句的英文词条）
  assert.ok(noteText.includes('package.json'), `英文界面下说明句应显示英文词条（含 package.json 字样），实得：${noteText}`);
  // 预期 2：不残留中文原文
  assert.ok(!noteText.includes('未从 package.json 识别出'), `英文界面下说明句不应残留中文原文，实得：${noteText}`);
});
