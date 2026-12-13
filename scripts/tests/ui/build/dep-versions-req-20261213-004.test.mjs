// REQ-20261213-004 发布自动检查「依赖版本是否存在」浏览器功能用例：真实页面与生产前后端，
// 环境边界使用 litenvi-node（lite 链内存 Git 与内存卷；npm 查询经 lite-cmd-node 命令集的
// t_onRun 打桩，不触网）。覆盖面：只确认相对合并前 main 基线新增 / 变更的依赖、不可校验形态
// 如实列出、file:/link: 不重复检查、无基线回退全部依赖、查询在项目根执行且不带仓库参数、
// 全部存在通过并计数、无变化不查询、版本不存在点名拦截、无法确认拦截、无 package.json 如实标注。
// 断言保留在用例本体；helper 只做装配、操作与读取，返回独立观测事实。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_DOC_NAMES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
// 新增检查项的固定名称（README 规格：检查项名称定为「依赖版本是否存在」）。
const f_ROW_LABEL = '依赖版本是否存在';

// 独立读取：npm view 调用账本（命令、参数、cwd），不调用被测业务逻辑。
function f_viewCalls() {
  return liteChildProcess.t_calls().filter(call => call.command === 'npm' && call.args[0] === 'view');
}

// 装配：npm view 打桩——按「包名@版本声明」键回给定结果；未命中键一律回 E404。
// 返回解除函数经 t.after 还原，不把桩泄漏给后续用例。
function f_stubNpmView(t, responses) {
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(call => {
    if (call.argv[0] !== 'view') return undefined;
    const hit = responses[call.argv[1]];
    return hit || { status: 1, stdout: '', stderr: `npm error code E404\nnpm error Not Found: ${call.argv[1]}\n` };
  });
}

// 操作：发布页点击「发布」执行真实检查并等待弹窗落定，返回弹窗文本、检查行、计划/发布请求账本。
async function f_runPublishCheck(f) {
  await f.page.locator('[data-rel-publish]').click();
  await expect.poll(async () => await f.page.locator('#bldPublishWrap').innerText(), { timeout: 15000, message: '发布检查应落定为通过或未通过' }).toMatch(/检查已全部通过|检查未通过/);
  return {
    text: await f.page.locator('#bldPublishWrap').innerText(),
    rows: await f.page.locator('#bldPublishWrap .bld-rel-checks li').allInnerTexts(),
    gateRequests: f.environment.http.requests.filter(request => /\/plan$|\/start$/.test(request.path)).length,
    startRequests: f.environment.http.requests.filter(request => request.path.endsWith('/start')).length,
  };
}

// 装配：发布检查夹具——九份发布文档与基线清单先提交进 main（该提交即合并前基线 H0），main
// 清单与基线有内容差异时再把现清单提交上去（H1），dev 指向 main 头；版本记录按 withBaseline
// 决定是否带 merge.baselineMainSha。mainManifest 为 null 表示项目没有 package.json；与基线
// 内容相同时跳过写入与条目提交（空提交在内存 Git 会失败），main 头即基线头。
async function f_openPublishFixture(t, { baselineManifest = null, mainManifest = null, withBaseline = true } = {}) {
  const files = Object.fromEntries(f_DOC_NAMES.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
  const reviewed = Object.fromEntries(Object.entries(files).map(([name, hash]) => [name, { hash, at: '2026-12-13T00:00:00.000Z' }]));
  const baselineText = baselineManifest ? `${JSON.stringify(baselineManifest, null, 2)}\n` : null;
  const mainText = mainManifest ? `${JSON.stringify(mainManifest, null, 2)}\n` : null;
  const f = await i_openBuild(t, { git: false, versions: [{ ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261213-004', commits: ['01'.repeat(20)] }], review: { files: reviewed }, docs: { commitHash: '01'.repeat(20), files, scopeFp: 'test-scope', scopeStale: false } }], seed(fs) {
    for (const name of f_DOC_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    if (baselineText) fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, baselineText);
  }, async setup(env) {
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    const firstFiles = baselineText ? [...f_DOC_NAMES, 'package.json'] : [...f_DOC_NAMES];
    assert.equal(env.git.i_run(['add', '--', ...firstFiles]).status, 0, '基线文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'chore: main 依赖基线']).status, 0, '基线提交应实际创建');
    const baselineSha = env.git.i_log()[0].hash;
    let mainSha = baselineSha;
    if (mainText && mainText !== baselineText) {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/package.json`, mainText);
      assert.equal(env.git.i_run(['add', '--', 'package.json']).status, 0, 'main 现清单应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261213-004']).status, 0, '条目提交应实际创建');
      mainSha = env.git.i_log()[0].hash;
    }
    assert.equal(env.git.i_run(['branch', 'dev', mainSha]).status, 0, 'dev 应指向实际提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? mainSha : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = baselineSha;
    record.merge = { startedAt: '2026-12-13T00:00:00.000Z', finishedAt: '2026-12-13T00:05:00.000Z', error: null, baseBranch: 'dev', mainSha, ...(withBaseline ? { baselineMainSha: baselineSha } : {}) };
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]'), '发布步骤应提供「发布」入口').toBeVisible();
  return f;
}

/** 场景：main 相对基线只新增了 git 地址、workspace:、npm: 别名、latest 四类不可校验声明，
 * 用户执行发布检查。
 * 输入：【文件】基线清单与 main 清单（四个新增声明如上）；【Git】内存 main 与 dev、版本记录带
 * 基线；【npm】view 打桩（不应被调用）；【界面】点击发布。
 * 预期：检查通过；新检查行如实列出四个「未校验」依赖；全程零 npm view（不查询）。
 * 单号：REQ-20261213-004。 */
test('不可校验声明形态不查询并如实列出未校验', async function testUncheckableSpecFormsListedWithoutQuery(t) {
  const baselineManifest = { name: '联调示例', version: '1.2.3', private: true, dependencies: { 'left-pad': '1.3.0' } };
  const mainManifest = { name: '联调示例', version: '1.2.3', private: true, dependencies: { 'left-pad': '1.3.0' }, devDependencies: {
    'git-dep': 'git+https://github.com/user/repo.git', 'ws-dep': 'workspace:*', 'alias-dep': 'npm:@scope/pkg@1.2.3', 'latest-dep': 'latest',
  } };
  const f = await f_openPublishFixture(t, { baselineManifest, mainManifest });
  f_stubNpmView(t, {});
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查通过（不可校验声明不算失败）。
  assert.match(observed.text, /检查已全部通过/, '仅含不可校验声明时应检查通过');
  // 预期 2：新检查行存在且把四个不可校验依赖逐个列为「未校验」。
  const row = observed.rows.find(candidate => candidate.includes(f_ROW_LABEL));
  assert.ok(row, `检查结果应包含「${f_ROW_LABEL}」项：${observed.rows.join(' | ')}`);
  for (const name of ['git-dep', 'ws-dep', 'alias-dep', 'latest-dep']) {
    assert.ok(row.includes(name), `检查行应点名未校验依赖 ${name}：${row}`);
  }
  assert.match(row, /未校验/, `检查行应写明「未校验」：${row}`);
  // 预期 3：独立事实——全程未发起任何 npm view（不访问网络）。
  assert.equal(f_viewCalls().length, 0, '不可校验声明不得发起 npm view 查询');
});

/** 场景：main 相对基线只新增了一个 file: 本地依赖，用户执行发布检查。
 * 输入：【文件】基线清单干净、main 清单 dependencies 带 file: 声明；【Git】内存 main 与 dev、
 * 版本记录带基线；【npm】view 打桩（不应被调用）；【界面】点击发布。
 * 预期：file:/link: 声明由既有「main 本地依赖」检查项报告（该行 ✕ 并给指引）；新检查行不点名
 * 该依赖（不重复检查）、不发起查询。
 * 单号：REQ-20261213-004。 */
test('file 声明由既有本地依赖检查负责且新检查项不重复报告', async function testLocalProtocolSpecsLeftToExistingLocalDepsCheck(t) {
  const baselineManifest = { name: '联调示例', version: '1.2.3', private: true, devDependencies: { eslint: '9.39.4' } };
  const mainManifest = { name: '联调示例', version: '1.2.3', private: true, devDependencies: { eslint: '9.39.4' }, dependencies: { 'atb-eslint-plugin': 'file:../atb-eslint-plugin' } };
  const f = await f_openPublishFixture(t, { baselineManifest, mainManifest });
  f_stubNpmView(t, {});
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：既有「main 本地依赖」行不通过并点名 file: 依赖（守护口径不变）。
  const localRow = observed.rows.find(candidate => candidate.includes('main 本地依赖'));
  assert.ok(localRow && localRow.includes('✕') && localRow.includes('file:../atb-eslint-plugin'), `file: 依赖应由「main 本地依赖」行报告：${observed.rows.join(' | ')}`);
  // 预期 2：新检查行不点名该 file: 依赖（不重复检查）。
  const row = observed.rows.find(candidate => candidate.includes(f_ROW_LABEL));
  assert.ok(row, `检查结果应包含「${f_ROW_LABEL}」项：${observed.rows.join(' | ')}`);
  assert.ok(!row.includes('atb-eslint-plugin') && !row.includes('file:'), `新检查行不得重复报告 file: 依赖：${row}`);
  // 预期 3：独立事实——全程未发起任何 npm view。
  assert.equal(f_viewCalls().length, 0, 'file:/link: 声明不得发起 npm view 查询');
});

/** 场景：版本计划建立于本功能上线前（版本记录没有 merge.baselineMainSha），main 清单带两个
 * 依赖，用户执行发布检查。
 * 输入：【文件】基线与 main 清单内容相同（若按基线差集将无可查项）；【Git】内存 main 与 dev、
 * 版本记录无基线字段；【npm】view 打桩两个依赖均存在；【界面】点击发布。
 * 预期：按 main 现有全部依赖确认（两个都被查询且查询成功）；检查行通过并说明「未找到合并前
 * 基线，已检查全部依赖」。
 * 单号：REQ-20261213-004。 */
test('读不到合并前基线时按全部依赖确认并说明', async function testMissingBaselineChecksAllMainDepsWithNote(t) {
  const manifest = { name: '联调示例', version: '1.2.3', private: true, dependencies: { 'left-pad': '^1.4.0' }, devDependencies: { eslint: '9.39.4' } };
  const f = await f_openPublishFixture(t, { baselineManifest: manifest, mainManifest: manifest, withBaseline: false });
  f_stubNpmView(t, { 'left-pad@^1.4.0': { status: 0, stdout: '1.4.2\n', stderr: '' }, 'eslint@9.39.4': { status: 0, stdout: '9.39.4\n', stderr: '' } });
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查通过。
  assert.match(observed.text, /检查已全部通过/, '无基线回退全部依赖确认后应通过');
  const row = observed.rows.find(candidate => candidate.includes(f_ROW_LABEL));
  assert.ok(row, `检查结果应包含「${f_ROW_LABEL}」项：${observed.rows.join(' | ')}`);
  assert.ok(row.includes('✓'), `无基线回退的检查行应通过：${row}`);
  // 预期 2：明细说明未找到基线、已检查全部依赖。
  assert.match(row, /未找到合并前基线，已检查全部依赖/, `检查行应说明无基线回退：${row}`);
  // 预期 3：独立事实——main 现有的两个依赖（跨两个分组）都被查询。
  const names = f_viewCalls().map(call => call.args[1]).sort();
  assert.deepEqual(names, ['eslint@9.39.4', 'left-pad@^1.4.0'], '无基线时应查询 main 现有全部依赖');
});

/** 场景：main 相对基线有一个依赖升版（left-pad 1.3.0 → ^1.4.0）、新增一个依赖（right-pad
 * 2.0.0），另一个依赖未变（eslint），且两个变更依赖在 npm 上都存在。
 * 输入：【文件】基线与 main 清单如上；【Git】内存 main 与 dev、版本记录带基线；【npm】view
 * 打桩两个变更依赖均存在；【界面】点击发布。
 * 预期：只对两个变更依赖发起查询；每条查询在项目根执行、命令形如 npm view <包名>@<版本声明>
 * version 且不指定仓库（沿用项目自身 npm 配置）；未变的 eslint 不查询。
 * 单号：REQ-20261213-004。 */
test('只对新增与版本变化的依赖在项目根发起查询', async function testQueriesChangedDepsInProjectRootWithProjectConfig(t) {
  const baselineManifest = { name: '联调示例', version: '1.2.3', private: true, dependencies: { 'left-pad': '1.3.0' }, devDependencies: { eslint: '9.39.4' } };
  const mainManifest = { name: '联调示例', version: '1.2.3', private: true, dependencies: { 'left-pad': '^1.4.0', 'right-pad': '2.0.0' }, devDependencies: { eslint: '9.39.4' } };
  const f = await f_openPublishFixture(t, { baselineManifest, mainManifest });
  f_stubNpmView(t, { 'left-pad@^1.4.0': { status: 0, stdout: '1.4.2\n', stderr: '' }, 'right-pad@2.0.0': { status: 0, stdout: '2.0.0\n', stderr: '' } });
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查通过（两个变更依赖均确认存在）。
  assert.match(observed.text, /检查已全部通过/, '变更依赖均存在时应检查通过');
  // 预期 2：查询恰好覆盖两个变更依赖（按「包名@版本声明」），未变的 eslint 不查询。
  const calls = f_viewCalls();
  const names = calls.map(call => call.args[1]).sort();
  assert.deepEqual(names, ['left-pad@^1.4.0', 'right-pad@2.0.0'], '应只查询两个变更依赖');
  // 预期 3：命令口径——每条查询带 version 字段、在项目根执行、不另外指定仓库。
  for (const call of calls) {
    assert.equal(call.args[2], 'version', `查询命令应以 version 结尾：npm ${call.args.join(' ')}`);
    assert.equal(call.options.cwd, i_PROJECT_ROOT, `查询应在项目根执行：${call.options.cwd}`);
    assert.ok(!call.args.some(arg => String(arg).startsWith('--registry')), '查询命令不得指定仓库（沿用项目自身 npm 配置）');
  }
});

/** 场景：main 相对基线有一个依赖升版且该版本在 npm 上存在，用户执行发布检查。
 * 输入：【文件】基线 devDependencies eslint 9.39.4、main 升为 10.0.0；【Git】内存 main 与
 * dev、版本记录带基线；【npm】view 打桩 eslint@10.0.0 存在；【界面】点击发布。
 * 预期：检查通过，新检查行明细按固定句式写明确认了几个依赖。
 * 单号：REQ-20261213-004。 */
test('变更依赖全部存在时通过并写明确认个数', async function testAllExistPassesWithConfirmedCount(t) {
  const baselineManifest = { name: '联调示例', version: '1.2.3', private: true, devDependencies: { eslint: '9.39.4' } };
  const mainManifest = { name: '联调示例', version: '1.2.3', private: true, devDependencies: { eslint: '10.0.0' } };
  const f = await f_openPublishFixture(t, { baselineManifest, mainManifest });
  f_stubNpmView(t, { 'eslint@10.0.0': { status: 0, stdout: '10.0.0\n', stderr: '' } });
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查通过并进入二次确认（弹窗含「确认发布」，不自动发布）。
  assert.match(observed.text, /检查已全部通过/, '变更依赖存在时应检查通过');
  assert.match(observed.text, /确认发布/, '通过后应进入二次确认');
  assert.equal(observed.startRequests, 0, '检查通过不得自动发布');
  // 预期 2：新检查行通过，明细按「N 个变更依赖均已在 npm 仓库确认」句式写明个数。
  const row = observed.rows.find(candidate => candidate.includes(f_ROW_LABEL));
  assert.ok(row, `检查结果应包含「${f_ROW_LABEL}」项：${observed.rows.join(' | ')}`);
  assert.ok(row.includes('✓'), `确认存在后检查行应通过：${row}`);
  assert.match(row, /1 个变更依赖均已在 npm 仓库确认/, `明细应写明确认个数：${row}`);
});

/** 场景：依赖声明相对基线没有任何变化，用户执行发布检查。
 * 输入：【文件】基线清单与 main 清单完全相同；【Git】内存 main 与 dev、版本记录带基线；
 * 【npm】view 打桩（不应被调用）；【界面】点击发布。
 * 预期：检查通过，明细写明「依赖声明无变化，未查询仓库」；全程零 npm view（离线可发布）。
 * 单号：REQ-20261213-004。 */
test('依赖无变化时通过且不查询仓库', async function testUnchangedDepsPassWithoutQuerying(t) {
  const manifest = { name: '联调示例', version: '1.2.3', private: true, dependencies: { 'left-pad': '1.3.0' }, devDependencies: { eslint: '9.39.4' } };
  const f = await f_openPublishFixture(t, { baselineManifest: manifest, mainManifest: manifest });
  f_stubNpmView(t, {});
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查通过，明细写明无变化未查询。
  assert.match(observed.text, /检查已全部通过/, '依赖无变化时应检查通过');
  const row = observed.rows.find(candidate => candidate.includes(f_ROW_LABEL));
  assert.ok(row, `检查结果应包含「${f_ROW_LABEL}」项：${observed.rows.join(' | ')}`);
  assert.ok(row.includes('✓'), `无变化的检查行应通过：${row}`);
  assert.match(row, /依赖声明无变化，未查询仓库/, `明细应写明未查询仓库：${row}`);
  // 预期 2：独立事实——全程未发起任何 npm view。
  assert.equal(f_viewCalls().length, 0, '依赖无变化不得发起 npm view 查询');
});

/** 场景：main 相对基线新增的依赖版本在 npm 上不存在（left-pad@9.9.9 查无此版本），另一个新增
 * 依赖存在，用户执行发布检查。
 * 输入：【文件】基线干净、main 新增 right-pad@1.0.0（存在）与 left-pad@9.9.9（E404）；
 * 【Git】内存 main 与 dev、版本记录带基线；【npm】view 打桩 left-pad@9.9.9 回 E404；
 * 【界面】点击发布。
 * 预期：检查未通过；新检查行 ✕ 点名「分组/包名/版本声明」并给出三条处理指引与镜像同步提示；
 * 不读取发布计划、不发布。
 * 单号：REQ-20261213-004。 */
test('版本不存在时点名依赖并拦住发布', async function testMissingVersionFailsWithNamedRowsAndGuidance(t) {
  const baselineManifest = { name: '联调示例', version: '1.2.3', private: true, devDependencies: { eslint: '9.39.4' } };
  const mainManifest = { name: '联调示例', version: '1.2.3', private: true, dependencies: { 'right-pad': '1.0.0', 'left-pad': '9.9.9' }, devDependencies: { eslint: '9.39.4' } };
  const f = await f_openPublishFixture(t, { baselineManifest, mainManifest });
  f_stubNpmView(t, { 'right-pad@1.0.0': { status: 0, stdout: '1.0.0\n', stderr: '' } });
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查未通过。
  assert.match(observed.text, /检查未通过/, '存在 npm 上找不到的版本时应检查未通过');
  // 预期 2：新检查行 ✕，逐项点名「分组/包名/版本声明」；行位在「main 本地依赖」之后并列新增。
  const row = observed.rows.find(candidate => candidate.includes(f_ROW_LABEL));
  assert.ok(row, `检查结果应包含「${f_ROW_LABEL}」项：${observed.rows.join(' | ')}`);
  assert.ok(row.includes('✕'), `找不到版本时检查行应标记不通过：${row}`);
  assert.ok(row.includes('dependencies/left-pad') && row.includes('9.9.9'), `检查行应点名分组/包名/版本声明：${row}`);
  assert.ok(!row.includes('right-pad'), `存在的依赖不应被点名：${row}`);
  const localIndex = observed.rows.findIndex(candidate => candidate.includes('main 本地依赖'));
  const newIndex = observed.rows.findIndex(candidate => candidate.includes(f_ROW_LABEL));
  assert.ok(newIndex > localIndex, `新检查行应在「main 本地依赖」之后：${observed.rows.join(' | ')}`);
  // 预期 3：处理指引三要点齐全（改版本提交带条目编号、重新添加条目、重新合并后重新检查）。
  assert.match(row, /条目编号/, `指引应提示提交主题带条目编号：${row}`);
  assert.match(row, /重新添加/, `指引应提示重新添加相关条目：${row}`);
  assert.match(row, /重新合并/, `指引应提示重新合并后重新检查：${row}`);
  // 预期 4：附镜像同步延迟提示（刚发布的版本可稍后重新检查）。
  assert.match(row, /镜像/, `明细应提示镜像同步延迟：${row}`);
  // 预期 5：不读取发布计划、不发布（等待人工处理后重新检查；底部只有「返回」，无确认入口）。
  assert.equal(observed.gateRequests, 0, '预检未过不得读取计划或发布');
  assert.equal(observed.startRequests, 0, '预检未过不得发布');
  assert.ok(!observed.text.includes('确认发布'), '检查未过不得出现确认发布入口');
  assert.ok(!JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, '检查未过不得发布');
});

/** 场景：查询仓库时网络不通（npm 报连接错误，不是「找不到版本」），用户执行发布检查。
 * 输入：同 SC-09 夹具，但 view 打桩回网络错误（ECONNREFUSED）；【界面】点击发布。
 * 预期：检查未通过；明细以「无法确认」开头并带 npm 报错摘要，不把查询失败说成「版本不存在」；
 * 不读取发布计划、不发布。
 * 单号：REQ-20261213-004。 */
test('查询失败按无法确认拦住发布', async function testUnverifiableQueryFailsAsCannotConfirm(t) {
  const baselineManifest = { name: '联调示例', version: '1.2.3', private: true, devDependencies: { eslint: '9.39.4' } };
  const mainManifest = { name: '联调示例', version: '1.2.3', private: true, dependencies: { 'left-pad': '9.9.9' }, devDependencies: { eslint: '9.39.4' } };
  const f = await f_openPublishFixture(t, { baselineManifest, mainManifest });
  f_stubNpmView(t, { 'left-pad@9.9.9': { status: 1, stdout: '', stderr: 'npm error network ECONNREFUSED 查询仓库失败\n' } });
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查未通过。
  assert.match(observed.text, /检查未通过/, '查询无法确认时应检查未通过');
  // 预期 2：明细以「无法确认」开头并带 npm 报错摘要，不写成「版本不存在」。
  const row = observed.rows.find(candidate => candidate.includes(f_ROW_LABEL));
  assert.ok(row, `检查结果应包含「${f_ROW_LABEL}」项：${observed.rows.join(' | ')}`);
  assert.ok(row.includes('✕'), `无法确认时检查行应标记不通过：${row}`);
  assert.match(row, /无法确认/, `明细应以「无法确认」开头说明：${row}`);
  assert.match(row, /ECONNREFUSED/, `明细应带 npm 报错摘要：${row}`);
  assert.ok(!row.includes('找不到'), `查询失败不得说成版本不存在：${row}`);
  // 预期 3：不读取发布计划、不发布。
  assert.equal(observed.gateRequests, 0, '预检未过不得读取计划或发布');
  assert.equal(observed.startRequests, 0, '预检未过不得发布');
});

/** 场景：项目没有 package.json（非 Node 项目），用户执行发布检查。
 * 输入：【文件】仅九份发布文档；【Git】内存 main 与 dev、版本记录带基线字段；【npm】view
 * 打桩（不应被调用）；【界面】点击发布。
 * 预期：检查通过，新检查行如实标注「无 package.json（非 Node 项目），未检测依赖」，不静默跳过。
 * 单号：REQ-20261213-004。 */
test('无 package.json 项目通过并如实标注未检测', async function testNoPackageJsonPassesWithNote(t) {
  const f = await f_openPublishFixture(t, {});
  f_stubNpmView(t, {});
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查通过。
  assert.match(observed.text, /检查已全部通过/, '无清单项目应检查通过');
  // 预期 2：新检查行通过并如实标注未检测（不静默跳过——行必须存在且写明原因）。
  const row = observed.rows.find(candidate => candidate.includes(f_ROW_LABEL));
  assert.ok(row, `检查结果应包含「${f_ROW_LABEL}」项：${observed.rows.join(' | ')}`);
  assert.ok(row.includes('✓'), `无清单项目的检查行应通过：${row}`);
  assert.match(row, /无 package\.json（非 Node 项目），未检测依赖/, `检查行应如实标注未检测：${row}`);
  // 预期 3：独立事实——零 npm view。
  assert.equal(f_viewCalls().length, 0, '无清单项目不得发起 npm view 查询');
});
