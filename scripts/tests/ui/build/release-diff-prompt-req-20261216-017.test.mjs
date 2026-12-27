// REQ-20261216-017 清单对比「复制分析提示词」服务端契约：黑盒用例经 lite 链驱动生产服务，
// 直接请求生产 HTTP 接口观察，不开页面。覆盖：按版本计划生成分析提示词（SPEC-02 的提示词
// 内容六要素）与版本计划编号非法 / 不存在时的 400（SPEC-02 异常流程）。
// 实现前红灯：POST /api/build/release-diff/prompt 尚不存在（404）。
// 2026-12-17 分析修订（夹具过期，实现不动）：REQ-20261216-018 SPEC-09 删除写死路径表后
// commands/ 不再默认归类为公开接口变更，夹具改为 package.json 声明 bin / exports 参与
// 识别（改 bin/cli、新增 dist/index.js），提示词断言同步换成这两条路径。
// 2026-12-25 分析修订（REQ-20261221-004）：页签对外接口组改读项目目录 catalog 手动条目，
// 入口文件经 catalog 预置参与归类，提示词断言不变。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_boardData, i_BOARD_ROOT, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_versionFile } from '../../lib/lite-build-util.mjs';

const f_VERSION_ID = 'BLD-20261216-001';
const f_VERSION_NO = '2.0.3';
const f_ITEM = { itemId: 'REQ-20261210-001', title: '示例需求条目' };

// 双分支共有基线：配置、产品文档、公开接口与内部实现各一枚（写入 seed，随基线提交进 main 与 dev）。
// 公开接口经 package.json 的 bin / exports 声明参与识别（REQ-20261216-018 SPEC-03 口径）。
const f_PKG_FIELDS = { name: 'release-demo', bin: { cli: 'bin/cli' }, exports: { '.': './dist/index.js' } };
function f_pkg(fields) {
  return `${JSON.stringify({ ...f_PKG_FIELDS, ...fields }, null, 2)}\n`;
}
function f_seedBaseFiles(fs) {
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_pkg({ version: '1.0.0' }));
  fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新日志\n\n## 1.0.0\n\n- 基线\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/bin`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/bin/cli`, '#!/usr/bin/env node\nconsole.log("v1");\n');
  fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/lib`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/lib/inner.mjs`, 'export const inner = 1;\n');
}

// 预置项目目录 catalog：bin / exports 入口文件以对外接口文件手动条目参与归类
//（REQ-20261221-004 起页签对外接口组不再按清单入口自动识别，改为读分类条目）。
function f_seedCatalog() {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/project-dirs`, { recursive: true });
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/project-dirs/catalog.json`, JSON.stringify({
    version: 1, updatedAt: '2026-12-25T00:00:00.000Z', migratedAt: '2026-12-25T00:00:00.000Z',
    manual: {
      allCode: [], tests: [], build: [], ui: [], skills: [], config: [], docs: [],
      api: [{ path: 'bin/cli', type: 'file' }, { path: 'dist/index.js', type: 'file' }],
    },
  }));
}

// 播种带关联条目的版本计划（提示词的溯源线索来自版本记录 items）。
function f_seedVersion(fs) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION_ID}`, { recursive: true });
  fs.writeFileSync(i_versionFile(f_VERSION_ID), JSON.stringify({
    id: f_VERSION_ID, name: '示例版本', version: f_VERSION_NO, status: 'draft', items: [f_ITEM],
  }));
}

// dev 相对 main 的发布相关变更：改 package.json（配置）、改 bin/cli 与新增 dist/index.js
// （bin / exports 声明的公开接口）、改 README.md 与删 CHANGELOG.md（文档），另改内部实现
// 一处（不应出现在提示词里）。
async function f_setupShippedChanges(env) {
  const w = (p, s) => env.fs.writeTextFile(`${i_PROJECT_ROOT}/${p}`, s);
  w('package.json', f_pkg({ version: '2.0.3' }));
  w('bin/cli', '#!/usr/bin/env node\nconsole.log("v2");\n');
  w('dist/index.js', 'export default 2;\n');
  w('README.md', '# demo\n\n新版说明\n');
  w('scripts/lib/inner.mjs', 'export const inner = 2;\n');
  assert.equal(env.git.i_run(['rm', '--', 'CHANGELOG.md']).status, 0, '夹具应实际删除产品文档');
  assert.equal(env.git.i_run(['add', '--', 'package.json', 'README.md', 'bin', 'dist', 'scripts']).status, 0, '夹具变更应实际暂存');
  assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 REQ-20261216-017']).status, 0, '夹具应实际提交到 dev');
}

// 请求提示词生成接口（POST /api/build/release-diff/prompt，参数 id = 版本计划编号）。
async function f_requestPrompt(f, id) {
  return f.environment.http.request('POST', '/api/build/release-diff/prompt', { id });
}

/** 场景：按版本计划生成变更分析提示词（SPEC-02 提示词内容六要素）。
 * 输入：【数据】dev 相对 main：改 package.json、改 bin/cli、新增 dist/index.js（bin / exports
 * 声明的公开接口）、改 README.md、删 CHANGELOG.md（另有内部实现改动一处）；版本计划
 * BLD-20261216-001（2.0.3）关联条目 REQ-20261210-001；【操作】POST /api/build/release-diff/prompt
 * 请求生成。
 * 预期：返回 200 且 prompt 为非空字符串，含项目根路径、版本计划编号与版本号、对比基准 main 与 dev。
 * 预期 2：prompt 含三类五个文件路径及 A/M/D 变更类型标记，不含内部实现文件。
 * 预期 3：prompt 含三项分析任务（变更详情 / 用户影响 / 来源需求）、只分析不修改代码的约束、
 *          溯源方法（git diff、git log main..dev、atb commit which）与关联条目编号和标题。
 * 单号：REQ-20261216-017
 */
test('SC-01 提示词按版本计划生成且包含六要素', async function testReleaseDiffPromptContainsAnalysisBrief(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedBaseFiles(fs);
      f_seedVersion(fs);
      f_seedCatalog();
    },
    setup: f_setupShippedChanges,
  }));
  // 输入：请求生成提示词
  const res = await f_requestPrompt(f, f_VERSION_ID);
  assert.equal(res.status, 200, `提示词生成接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  const prompt = String(res.json?.prompt || '');
  assert.ok(prompt.length > 0, '应返回非空提示词');
  // 预期 1：项目与版本信息、对比基准
  assert.ok(prompt.includes(i_PROJECT_ROOT), `提示词应含项目根路径，实得：${prompt.slice(0, 400)}`);
  assert.ok(prompt.includes(f_VERSION_ID) && prompt.includes(f_VERSION_NO), '提示词应含版本计划编号与版本号');
  assert.ok(prompt.includes('main') && prompt.includes('dev'), '提示词应含对比基准分支 main 与被比分支 dev');
  // 预期 2：三类文件路径与变更类型；内部实现不出现
  for (const p of ['package.json', 'bin/cli', 'dist/index.js', 'README.md', 'CHANGELOG.md']) {
    assert.ok(prompt.includes(p), `提示词应含变更文件路径 ${p}，实得：${prompt.slice(0, 600)}`);
  }
  for (const mark of ['A', 'M', 'D']) {
    assert.ok(prompt.includes(mark), `提示词应含变更类型标记 ${mark}（A 新增 / M 修改 / D 删除）`);
  }
  assert.ok(!prompt.includes('scripts/lib/inner.mjs'), '内部实现改动不得写进提示词清单');
  // 预期 3：三项分析任务、只读约束、溯源方法、关联条目线索
  assert.ok(prompt.includes('变更详情') && prompt.includes('用户影响') && prompt.includes('来源需求'), '提示词应含三项分析任务（变更详情 / 用户影响 / 来源需求）');
  assert.ok(prompt.includes('不修改'), '提示词应约束 Agent 只分析、不修改代码');
  assert.ok(prompt.includes('git diff') && prompt.includes('git log') && prompt.includes('atb commit which'), '提示词应给出差异查看与需求溯源方法');
  assert.ok(prompt.includes('main..dev'), '溯源命令应以 main..dev 为提交范围');
  assert.ok(prompt.includes(f_ITEM.itemId) && prompt.includes(f_ITEM.title), '提示词应含版本计划关联条目编号与标题');
});

/** 场景：版本计划编号不存在时生成接口返回 400（SPEC-02 异常流程，数据层既有口径）。
 * 输入：【数据】同基线；【操作】以不存在的版本计划编号请求生成。
 * 预期：返回 400（数据层「找不到版本计划」报错），不产生提示词。
 * 单号：REQ-20261216-017
 */
test('SC-02 版本计划编号不存在返回 400', async function testReleaseDiffPromptRejectsUnknownVersion(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedBaseFiles(fs);
      f_seedVersion(fs);
    },
    setup: f_setupShippedChanges,
  }));
  // 输入：不存在的版本计划编号
  const res = await f_requestPrompt(f, 'BLD-20991231-999');
  // 预期：400 明确报错（实现前红灯：接口尚不存在，404）
  assert.equal(res.status, 400, `版本计划编号不存在应返回 400，实得：${res.status} ${JSON.stringify(res.json)}`);
});
