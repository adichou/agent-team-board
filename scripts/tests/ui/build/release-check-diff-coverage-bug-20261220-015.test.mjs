// BUG-20261220-015 版本检查需求要保证清单对比中变更的项都要检查到：黑盒用例经 lite 链驱动生产
// 前后端观察——直接请求生产 HTTP 接口（不开页面）。覆盖：说明正文带上清单对比的变更清单
//（EXPECT-01）、每个变更项都有对应检查要求并留痕（EXPECT-02）、无变更时如实表述（EXPECT-03）。
// 实现前红灯：发布检查需求说明正文只有静态文档清单，不含任何变更路径，也没有按变更项
// 核对路径可达性 / 描述准确性的要求；无变更场景没有如实表述。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import fs from 'litenvi-node/lite-fs.mjs';

const f_VERSION = '2.0.2';
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_README_FILE = `${i_PROJECT_ROOT}/README.md`;
const f_ESLINT_FILE = `${i_PROJECT_ROOT}/eslint.config.mjs`;
const f_BIN_FILE = `${i_PROJECT_ROOT}/bin/cli.js`;

const f_manifest = (version) => `${JSON.stringify({ name: 'release-demo', version, private: true, bin: { demo: 'bin/cli.js' } }, null, 2)}\n`;

// 创建版本计划：只传版本号（新契约）。
async function f_createVersion(f, version) {
  return f.environment.http.request('POST', '/api/build/version', { version });
}

// 看板里的发布检查需求（标题形如「<版本号> 发布检查第 X 次」）。
async function f_checkReqs(f) {
  const res = await f.environment.http.request('GET', '/api/board');
  assert.equal(res.status, 200, `看板清单接口应可用，实得：${res.status}`);
  return (res.json.items || [])
    .filter((it) => new RegExp(`^${f_VERSION} 发布检查第 \\d+ 次$`).test(String(it.title || '')));
}

// 读取某条目文档（GET /api/item/<id>/doc/<name>）。
async function f_itemDoc(f, id, name) {
  const res = await f.environment.http.request('GET', `/api/item/${encodeURIComponent(id)}/doc/${name}`);
  assert.equal(res.status, 200, `条目文档 ${name} 应可读，实得：${res.status}`);
  return String(res.json?.content || '');
}

// 创建版本计划并返回自动创建的发布检查需求（应恰有一条第 1 次检查）。
async function f_createVersionAndCheckReq(f) {
  const created = await f_createVersion(f, f_VERSION);
  assert.equal(created.status, 200, `只填版本号应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  const reqs = await f_checkReqs(f);
  assert.equal(reqs.length, 1, `创建即稳定应触发第 1 次发布检查需求，实得：${JSON.stringify(reqs.map((it) => it.title))}`);
  return reqs[0];
}

// 预置项目目录 catalog：bin/cli.js 以对外接口文件手动条目参与归类（REQ-20261221-004 起页签
// 对外接口组不再按清单入口自动识别，改为读分类条目）。
function f_seedCatalog() {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/project-dirs`, { recursive: true });
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`, JSON.stringify({
    version: 1, updatedAt: '2026-12-25T00:00:00.000Z', migratedAt: '2026-12-25T00:00:00.000Z',
    manual: {
      allCode: [], tests: [], build: [], ui: [], skills: [], config: [], docs: [],
      api: [{ path: 'bin/cli.js', type: 'file' }],
    },
  }));
}

// 发布夹具：main 提交发布基线（package.json 带 bin 声明 + README），dev 在其上提交变更——
// 修改 README.md（产品文档）、新增 eslint.config.mjs（配置）、新增 bin/cli.js（对外接口文件
// 手动条目命中）。withDevChanges 为假时 dev 与 main 指向同一提交（无变更场景）。
async function f_openBoardWithDiff(t, { withDevChanges = true } = {}) {
  return i_openBoard(t, { git: false, ...i_boardData({
    items: [i_item(1, { status: 'submitted' })],
    seed() { f_seedCatalog(); },
  }), async setup(env) {
    env.fs.writeTextFile(f_PKG_FILE, f_manifest(f_VERSION));
    env.fs.writeTextFile(f_README_FILE, '# README\n\n基线说明。\n');
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', 'package.json', 'README.md']).status, 0, '夹具基线文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'chore: 发布基线']).status, 0, '夹具应实际提交基线');
    const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向基线提交');
    if (!withDevChanges) return;
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应切到 dev 分支');
    env.fs.writeTextFile(f_README_FILE, '# README\n\n2.0.2 新行为说明。\n');
    env.fs.writeTextFile(f_ESLINT_FILE, 'export default [];\n');
    env.fs.writeTextFile(f_BIN_FILE, '#!/usr/bin/env node\nconsole.log("demo");\n');
    assert.equal(env.git.i_run(['add', '--', 'README.md', 'eslint.config.mjs', 'bin/cli.js']).status, 0, '夹具变更文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 变更 BUG-20261220-015']).status, 0, '夹具应实际提交 dev 变更');
  } });
}

/** 场景：发布检查需求说明正文带上清单对比的变更清单（EXPECT-01）。
 * 输入：【文件】main 发布基线，dev 修改 README.md、新增 eslint.config.mjs 与 bin/cli.js；【操作】创建版本计划触发第 1 次发布检查需求，读其 README 说明。
 * 预期：说明含清单对比来源的变更清单表述。
 * 预期 2：各组变更路径全部逐行列出——bin/cli.js（对外接口文件新增）、eslint.config.mjs（配置文件新增）、README.md（产品使用文档修改）。
 * 单号：BUG-20261220-015
 */
test('SC-01 说明正文列出清单对比的全部变更项', async function testCheckReqDescriptionListsDiffItems(t) {
  const f = await f_openBoardWithDiff(t, { withDevChanges: true });
  const req = await f_createVersionAndCheckReq(f);
  const readme = await f_itemDoc(f, req.id, 'README.md');
  // 预期 1：说明写明变更清单来自清单对比
  assert.ok(readme.includes('清单对比'), `说明正文应写明变更清单来自清单对比，实得：${readme.slice(0, 600)}`);
  // 预期 2：各组变更路径全部列出
  assert.ok(readme.includes('bin/cli.js'), `对外接口文件 bin/cli.js 应列入说明，实得：${readme}`);
  assert.ok(readme.includes('eslint.config.mjs'), `配置文件 eslint.config.mjs 应列入说明，实得：${readme}`);
  assert.ok(readme.includes('README.md'), `产品使用文档 README.md 应列入说明，实得：${readme}`);
  assert.ok(readme.includes('新增'), `变更状态应标注新增，实得：${readme.slice(0, 900)}`);
  assert.ok(readme.includes('修改'), `变更状态应标注修改，实得：${readme.slice(0, 900)}`);
});

/** 场景：说明对每个变更项写明检查维度与留痕要求（EXPECT-02）。
 * 输入：同 SC-01 夹具；【操作】创建版本计划后读发布检查需求说明。
 * 预期：说明要求核对路径可达性（入口与配置变更的检查维度）。
 * 预期 2：说明要求核对描述准确性（产品文档变更的检查维度）。
 * 预期 3：说明要求每个变更项的检查结论写进 test-report.md 留痕。
 * 单号：BUG-20261220-015
 */
test('SC-02 说明要求逐项核对可达性与准确性并留痕', async function testCheckReqDescriptionRequiresPerItemChecks(t) {
  const f = await f_openBoardWithDiff(t, { withDevChanges: true });
  const req = await f_createVersionAndCheckReq(f);
  const readme = await f_itemDoc(f, req.id, 'README.md');
  // 预期 1：路径可达性检查要求
  assert.ok(readme.includes('可达'), `说明应要求核对路径可达性，实得：${readme}`);
  // 预期 2：描述准确性检查要求
  assert.ok(readme.includes('准确'), `说明应要求核对产品文档描述准确性，实得：${readme}`);
  // 预期 3：按变更项留痕要求
  assert.ok(readme.includes('test-report'), `说明应要求检查结论写进 test-report.md 留痕，实得：${readme}`);
});

/** 场景：四组均无变更时说明如实表述、不虚构变更项（EXPECT-03）。
 * 输入：【文件】dev 与 main 指向同一提交（无变更）；【操作】创建版本计划后读发布检查需求说明。
 * 预期：说明按 REQ-20261221-004 四组口径写明四组均无变更、按既有清单复查（红灯：现说明仍是
 * 「三类均无变更」措辞）。
 * 预期 2：说明不虚构任何变更路径条目。
 * 单号：BUG-20261220-015
 */
test('SC-03 无变更时说明如实表述', async function testCheckReqDescriptionNoDiffTruthful(t) {
  const f = await f_openBoardWithDiff(t, { withDevChanges: false });
  const req = await f_createVersionAndCheckReq(f);
  const readme = await f_itemDoc(f, req.id, 'README.md');
  // 预期 1：如实写明无变更（分组措辞随清单对比四组口径更新）
  assert.ok(readme.includes('四组均无变更'), `说明应如实写明四组均无变更（红灯：现说明为三类措辞），实得：${readme.slice(0, 600)}`);
  // 预期 2：不虚构变更条目（不存在「- 新增 / - 修改 / - 删除」开头的变更行）
  const diffRows = readme.split('\n').filter((line) => /^-\s*(新增|修改|删除)\s/.test(line));
  assert.deepEqual(diffRows, [], `无变更时说明不应虚构变更条目，实得：${JSON.stringify(diffRows)}`);
});
