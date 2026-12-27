// REQ-20261225-005 红灯用例：发布清单对比按 package.json 入口清单归组（SPEC-06）——未发布版本
// 按当前工作区清单把入口文件变更归入「对外接口文件」组，已发布版本按版本标签侧的「当时」清单
// 归组（不用当前工作区清单）；手动条目照旧优先于默认清单。真实页面黑盒：lite 装配（内存卷 +
// 内存 Git + 真实服务端），分组结构经 GET /api/build/release-diff 独立观测、页签渲染经共享真实
// 浏览器操作，分析提示词同源断言。登记时入口清单分组尚未实现（api 默认行恒为空），红灯为分组
// 载荷的即时 deepEqual 断言（ERR_ASSERTION），非等待超时。实现完成后交回分析修订（2026-12-25）：
// SC-08 预期 4 的期望值原写作带「M 」状态前缀，与取值 row.path（原始路径，不带前缀）自相矛盾，
// 实现正确时恒不可过——期望改为原始路径，修订后本文件用例全部实测通过。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_boardData, i_openBoard, i_PROJECT_ROOT, i_setDefaultStorageSeed } from '../../lib/lite-board.mjs';

// 发布模块特性开关（REQ-20261219-004）：标准模式默认不渲染「发布」页签，本文件统一显式开启。
i_setDefaultStorageSeed({ 'atb.moduleFlags.build': 'on' });

const f_CATALOG_FILE = `${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`;
const f_VERSION_ID = i_VERSION.id; // 假根看板计数器日期固定，编号可硬断言
const f_VERSION_NO = '2.0.2';
const f_T0 = '2026-12-25T00:00:00.000Z';
// 发布运行编号按生产形态（BPUB-UUID）播种（对齐 release-diff-released-bug-20261218-021 夹具）。
const f_BPUB = 'BPUB-8c1d2e3f-4a5b-4c6d-8e9f-0a1b2c3d4e5f';

// 预置 catalog 手动条目（装配期初始条件；migratedAt 置位避免触发迁移）。
function f_seedCatalog(fs, manual) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/project-dirs`, { recursive: true });
  fs.writeFileSync(f_CATALOG_FILE, JSON.stringify({
    version: 1, updatedAt: '2026-12-25T00:00:00.000Z', migratedAt: '2026-12-25T00:00:00.000Z', manual,
  }));
}

// 在项目根写一批相对路径文件。
function f_seedFiles(fs, files) {
  for (const [rel, content] of Object.entries(files)) {
    const target = `${i_PROJECT_ROOT}/${rel}`;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content ?? 'export const demo = 1;\n');
  }
}

// 播种草稿版本计划（清单对比页签挂在版本计划下）。
function f_seedVersionPlan(fs) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION_ID}`, { recursive: true });
  fs.writeFileSync(i_versionFile(f_VERSION_ID), JSON.stringify(i_VERSION));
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
  await f.page.locator(`[data-ver-id="${f_VERSION_ID}"]`).click();
  await f.page.locator('[data-step="diff"]').click();
  await expect(f.page.locator('.bld-diff-grp').first(), '清单对比分组应随数据加载渲染').toBeVisible();
}

// 经生产 HTTP 接口读取清单对比载荷（页签数据层，与页面渲染同源）。
async function f_fetchDiff(f) {
  const res = await f.environment.http.request('GET', `/api/build/release-diff?id=${encodeURIComponent(f_VERSION_ID)}`);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status}`);
  return res.json;
}

// 组行格式化（状态 + 路径）。
const f_pathsOf = (rows) => (rows || []).map((row) => `${row.status} ${row.path}`);

/** 场景：未发布版本的清单对比按工作区 package.json 入口清单归组——入口文件变更进「对外接口
 * 文件」组不再落候选，手动条目照旧优先于默认清单，内部实现照旧留候选；分析提示词同源列组
 * （SPEC-06）。
 * 输入：【数据】package.json：bin 对象指向 bin/cli.mjs，exports「.」指向 dist/index.mjs、
 * 「./rules/*」指向 ./scripts/rules/*.mjs；catalog 手动条目：dist 目录归配置文件、
 * scripts/rules/a.mjs 归对外接口（与默认清单重复）、my-tests 目录归测试代码；dev 一笔提交修改
 * 上述入口文件、内部实现与测试，并改 package.json 版本号；【界面】先经生产接口核对分组，再打开
 * 页签看渲染，最后请求分析提示词。
 * 预期：api 组恰含 bin/cli.mjs、scripts/rules/a.mjs（手动重复条目，带补充标记）、
 * scripts/rules/sub/c.mjs（通配展开）；dist/index.mjs 按手动目录条目归配置文件（手动优先）；
 * my-tests 测试文件整笔不进四组与候选；scripts/lib/inner.mjs 照旧留候选；提示词含 bin/cli.mjs。
 * 单号：REQ-20261225-005（SPEC-06）
 */
test('SC-08 清单对比按入口清单归组且手动条目照旧优先', async function testDiffGroupsEntryFilesViaManifest(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedFiles(fs, {
        'package.json': JSON.stringify({
          name: 'api-live-demo', version: '1.0.0',
          bin: { cli: 'bin/cli.mjs' },
          exports: { '.': './dist/index.mjs', './rules/*': './scripts/rules/*.mjs' },
        }),
        'bin/cli.mjs': '#!/usr/bin/env node\nconsole.log("v1");\n',
        'dist/index.mjs': 'export const index = 1;\n',
        'scripts/rules/a.mjs': 'export const a = 1;\n',
        'scripts/rules/sub/c.mjs': 'export const c = 1;\n',
        'scripts/lib/inner.mjs': 'export const inner = 1;\n',
        'README.md': '# demo\n\n基线说明\n',
      });
      f_seedVersionPlan(fs);
      f_seedCatalog(fs, {
        allCode: [], tests: [{ path: 'my-tests', type: 'dir' }], build: [], ui: [],
        skills: [], config: [{ path: 'dist', type: 'dir' }],
        docs: [], api: [{ path: 'scripts/rules/a.mjs', type: 'file' }],
      });
    },
    setup: async (env) => {
      f_commitDev(env, 'feat: 入口清单归组夹具 REQ-20261225-005', {
        'package.json': JSON.stringify({
          name: 'api-live-demo', version: '1.0.1',
          bin: { cli: 'bin/cli.mjs' },
          exports: { '.': './dist/index.mjs', './rules/*': './scripts/rules/*.mjs' },
        }),
        'bin/cli.mjs': '#!/usr/bin/env node\nconsole.log("v2");\n',
        'dist/index.mjs': 'export const index = 2;\n',
        'scripts/rules/a.mjs': 'export const a = 2;\n',
        'scripts/rules/sub/c.mjs': 'export const c = 2;\n',
        'scripts/lib/inner.mjs': 'export const inner = 2;\n',
        'my-tests/x.test.mjs': "import { test } from 'node:test';\ntest('x', () => {});\n",
      });
    },
  }));
  // 预期 1：api 组恰含入口文件的变更（红灯点：当前 api 默认行恒为空，入口文件落候选 extra）
  const payload = await f_fetchDiff(f);
  assert.deepEqual(f_pathsOf(payload.groups.api), [
    'M bin/cli.mjs', 'M scripts/rules/a.mjs', 'M scripts/rules/sub/c.mjs',
  ], `入口文件变更应按 package.json 清单进对外接口组，实得：${JSON.stringify(payload.groups.api)}`);
  // 预期 2：手动条目照旧优先于默认清单——dist/index.mjs 按手动目录条目归配置文件
  assert.deepEqual(f_pathsOf(payload.groups.config), ['M dist/index.mjs', 'M package.json'], `手动目录条目应优先命中配置文件组，实得：${JSON.stringify(payload.groups.config)}`);
  // 预期 3：测试代码条目命中的变更整笔不进四组、也不进候选
  const groupedPaths = Object.values(payload.groups).flat().map((row) => row.path);
  const extraPaths = payload.extra.map((row) => row.path);
  assert.ok(!groupedPaths.includes('my-tests/x.test.mjs'), '测试代码变更不应出现在四组中');
  assert.ok(!extraPaths.includes('my-tests/x.test.mjs'), '测试代码变更不应出现在候选 extra');
  // 预期 4：内部实现未命中任何条目，照旧留在候选（候选行取原始路径，不带状态前缀）
  assert.deepEqual(extraPaths, ['scripts/lib/inner.mjs'], `未命中条目的内部实现应留在候选，实得：${JSON.stringify(extraPaths)}`);
  // 预期 5：页签渲染 api 组行且手动重复条目带「补充」标记
  await f_openDiffTab(f);
  const apiGroup = f.page.locator('.bld-diff-grp', { has: f.page.locator('[data-diff-grp="api"]') });
  await expect(apiGroup.locator('[data-diff-file="bin/cli.mjs"]'), '页签 api 组应列出 bin/cli.mjs 行').toBeVisible();
  await expect(apiGroup.locator('.bld-diff-manual'), '手动重复条目应带补充标记').toHaveText('补充');
  // 预期 6：分析提示词与页签同源——api 组列出入库文件
  const promptRes = await f.environment.http.request('POST', '/api/build/release-diff/prompt', { id: f_VERSION_ID });
  assert.equal(promptRes.status, 200, `分析提示词接口应可用，实得：${promptRes.status}`);
  assert.ok(String(promptRes.json?.prompt || '').includes('bin/cli.mjs'), '分析提示词的对外接口组应列出入库文件 bin/cli.mjs');
});

/** 场景：已发布版本（精确锚点）的清单对比按版本标签侧的「当时」package.json 归组——发布后
 * 工作区清单再变化不影响还原结果（SPEC-06）。
 * 输入：【数据】发布基线 package.json exports「.」指向 dist/old.mjs；发布变更：package.json 改为
 * exports「.」指向 dist/shipped.mjs、「./rules/*」指向 ./dist/rules/*.mjs，新增 dist/shipped.mjs 与
 * dist/rules/r1.mjs，修改 dist/old.mjs；发布落点（main 快进合并、打标签 v2.0.2、播种发布运行
 * 账本）后 dev 前进一笔把工作区清单改为指向 dist/latest.mjs；【操作】请求清单对比接口并打开页签。
 * 预期：api 组按标签清单恰含 A dist/rules/r1.mjs 与 A dist/shipped.mjs；dist/old.mjs（标签清单
 * 未列）留候选 extra；发布后工作区清单指向的 dist/latest.mjs 不影响分组；精确锚点无提示标注。
 * 单号：REQ-20261225-005（SPEC-06）
 */
test('SC-09 已发布版本按版本标签侧当时清单归组', async function testReleasedDiffGroupsByTagManifest(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedFiles(fs, {
        'package.json': `${JSON.stringify({ name: 'api-rel-demo', version: '1.0.0', exports: { '.': './dist/old.mjs' } }, null, 2)}\n`,
        'dist/old.mjs': 'export const old = 1;\n',
        'README.md': '# demo\n\n基线说明\n',
      });
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION_ID}`, { recursive: true });
      fs.writeFileSync(i_versionFile(f_VERSION_ID), JSON.stringify({
        ...i_VERSION, version: f_VERSION_NO, name: '示例版本',
        release: { confirmedAt: f_T0, confirmedRunId: f_BPUB },
      }));
    },
    setup: async (env) => {
      // 发布变更：改清单（指向 shipped 与 dist/rules 通配）、新增入口文件、改旧入口文件
      f_commitDev(env, 'feat: 发布变更 REQ-20261225-005', {
        'package.json': `${JSON.stringify({
          name: 'api-rel-demo', version: f_VERSION_NO,
          exports: { '.': './dist/shipped.mjs', './rules/*': './dist/rules/*.mjs' },
        }, null, 2)}\n`,
        'dist/shipped.mjs': 'export const shipped = 1;\n',
        'dist/rules/r1.mjs': 'export const r1 = 1;\n',
        'dist/old.mjs': 'export const old = 2;\n',
      });
      // 发布落点：main 快进合并 dev → 打版本标签 → 播种发布运行账本（frozen.mainSha）
      const mainSha = env.git.i_run(['rev-parse', 'refs/heads/main']).stdout.trim();
      const devSha = env.git.i_run(['rev-parse', 'refs/heads/dev']).stdout.trim();
      assert.notEqual(mainSha, devSha, '夹具前置：dev 应领先 main 才能模拟发布合并');
      assert.equal(env.git.i_run(['switch', 'main']).status, 0, '夹具应切到 main 模拟发布合并');
      assert.equal(env.git.i_run(['merge', '--ff-only', 'dev']).status, 0, '夹具应把 main 快进合并到 dev');
      assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应切回 dev');
      assert.equal(env.git.i_run(['tag', `v${f_VERSION_NO}`, devSha]).status, 0, '夹具应打版本标签');
      env.fs.writeTextFile(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${f_BPUB}/run.json`, JSON.stringify({
        id: f_BPUB, bldId: f_VERSION_ID, productId: 'project', bldName: '示例版本', version: f_VERSION_NO,
        status: 'succeeded', createdAt: f_T0, updatedAt: f_T0, logs: [],
        frozen: { mainBranch: 'main', mainSha, devSha, version: f_VERSION_NO, items: [] },
        steps: [{ key: 'released', status: 'done', label: '版本计划置为已发布' }],
      }));
      // 发布后 dev 前进：工作区清单改指向 latest（还原结果不得使用当前清单）
      f_commitDev(env, 'chore: 发布后清单继续演进 REQ-20261225-005', {
        'package.json': `${JSON.stringify({
          name: 'api-rel-demo', version: f_VERSION_NO, exports: { '.': './dist/latest.mjs' },
        }, null, 2)}\n`,
      });
    },
  }));
  // 预期 1：api 组按标签侧「当时」清单归组（红灯点：当前 api 默认行恒为空，两文件落候选）
  const payload = await f_fetchDiff(f);
  assert.deepEqual(f_pathsOf(payload.groups.api), [
    'A dist/rules/r1.mjs', 'A dist/shipped.mjs',
  ], `已发布版本应按版本标签侧清单归组入口文件，实得：${JSON.stringify(payload.groups.api)}`);
  // 预期 2：标签清单未列的旧入口文件留候选；发布后工作区清单指向的 latest 不影响分组
  const extraPaths = payload.extra.map((row) => `${row.status} ${row.path}`);
  assert.ok(extraPaths.includes('M dist/old.mjs'), `标签清单未列的旧入口文件应留候选 extra，实得：${JSON.stringify(extraPaths)}`);
  assert.ok(!extraPaths.includes('A dist/shipped.mjs'), '标签清单列出的入口文件不应留在候选 extra');
  // 预期 3：精确锚点下不携带近似或无法还原提示
  assert.equal((payload.stack?.notices || []).join('\n'), '', '精确锚点下不应携带提示标注');
  // 预期 4：页签渲染 api 组两条入口文件行
  await f_openDiffTab(f);
  const apiGroup = f.page.locator('.bld-diff-grp', { has: f.page.locator('[data-diff-grp="api"]') });
  await expect(apiGroup.locator('[data-diff-file="dist/shipped.mjs"]'), '页签 api 组应列出 dist/shipped.mjs 行').toBeVisible();
  await expect(apiGroup.locator('[data-diff-file="dist/rules/r1.mjs"]'), '页签 api 组应列出通配展开的 dist/rules/r1.mjs 行').toBeVisible();
});
