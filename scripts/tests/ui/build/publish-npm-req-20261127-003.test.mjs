import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_registry = 'https://registry.example.test/';
const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };

async function f_openPublish(t) {
  // 输入：九份发布文档落盘 + 对应条目提交与 dev 分支（审查记录与文档哈希在版本对象内）
  let remote;
  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(i_PROJECT_ROOT + '/package.json', JSON.stringify({ name: 'release-demo', version: '1.2.3', publishConfig: { registry: f_registry } }));
  }, async setup(env) {
    // REQ-20261201-010：发布先推送 main、dev 再置为已发布、再发 npm——夹具配上测试远端
    //（内存 Git 无传输能力，用「git 命令」边界上的极简远端代替本地裸仓库）
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_names, 'package.json']).status, 0, '发布文档应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '发布文档应实际提交');
    const hash = env.git.i_log()[0].hash;
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '发布夹具应在 dev 分支');
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  f.remote = remote;
  return f;
}

// 等发布动作出现结果（就绪信号）：成功时主按钮变「已发布」，失败时结果区出现提示——结果区可能在
// 发布页签，也可能（旧实现）在还开着的弹窗里；断言由用例自己写
function f_waitOutcome(f, label) {
  const page = f.page;
  return expect(page.locator('[data-rel-ver] [role="alert"], #bldPublishWrap [role="alert"], [data-rel-publish]:has-text("已发布"), #bldRelQuery').first(), label).toBeVisible();
}


function f_calls(command) {
  return liteChildProcess.t_calls().filter(call => call.command === 'npm' && call.args[0] === command);
}

function f_status(f) {
  return JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
}

async function f_check(f) {
  await f.page.locator('[data-rel-publish]').click();
  await f.page.getByRole('button', { name: '确认发布', exact: true }).waitFor();
}

/**
 * 场景：从版本发布步骤二次确认后，先推送 main、dev 并置为已发布，然后才提交到 npm 仓库。
 * 输入：【文件】release-demo@1.2.3，已配置模拟仓库；【界面】进入发布确认。
 * 预期：二次确认才提交到仓库，且提交时版本已是已发布，以命令账本和落盘版本为准。
 * 单号：REQ-20261127-003、REQ-20261201-010
 */
test('SC-NPM-01 二次确认才提交到仓库', async function testConfirmNpm(t) {
  // 输入：打开已合并版本并开始检查。
  const f = await f_openPublish(t);
  await f_check(f);
  // 预期 1：明确确认前没有上传，弹窗展示实际包及仓库。
  assert.equal(f_calls('publish').length, 0, '预检不得提交到 npm');
  assert.match(await f.page.locator('#bldPublishWrap').innerText(), /release-demo-1\.2\.3\.tgz/, '确认窗口应展示打包得到的产物');
  await expect(f.page.locator('#bldPublishWrap'), '确认窗口应展示目标仓库').toContainText(f_registry);
  // 输入：确认发布（记录每次上传时版本是否已置为已发布）。
  const releasedAtUpload = [];
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun((call) => { if (call.argv[0] === 'publish') releasedAtUpload.push(!!f_status(f).release?.confirmedAt); return undefined; });
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f, 'SC-NPM-01：发布动作结束后发布页签可见');
  // 预期 2：仅上传确认产物一次，且上传时版本已置为已发布（推送 main、dev 已先完成）。
  await expect(f.page.locator('[data-rel-publish]'), '成功后页面应标记已发布').toHaveText('已发布');
  assert.deepEqual(f.remote.pushes.map(p => p.branch), ['main', 'dev'], 'npm 上传前应已推送 main 与 dev');
  assert.equal(f_calls('publish').length, 1, '确认后恰好一次上传');
  assert.deepEqual(releasedAtUpload, [true], 'npm 上传时版本必须已置为已发布');
  assert.ok(f_calls('publish')[0].args.some(arg => arg.endsWith('release-demo-1.2.3.tgz')), '必须上传检查过的归档');
  assert.ok(f_status(f).release?.confirmedAt, '已发布状态应落盘');
});

/**
 * 场景：从版本发布步骤取消确认不提交。
 * 输入：【文件】release-demo@1.2.3，已配置模拟仓库；【界面】进入发布确认。
 * 预期：取消确认不提交，以命令账本和落盘版本为准。
 * 单号：REQ-20261127-003
 */
test('SC-NPM-02 取消确认不提交', async function testCancelNpm(t) {
  // 输入：打开已合并版本并开始检查。
  const f = await f_openPublish(t);
  await f_check(f);
  // 预期 1：确认窗口已加载 npm 产物。
  assert.match(await f.page.locator('#bldPublishWrap').innerText(), /release-demo-1\.2\.3\.tgz/, '取消前应进入 npm 确认状态');
  // 输入：取消。
  await f.page.locator('#bldRelCancel').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  // 预期 2：取消后不向模拟仓库上传，也不更新发布状态。
  assert.equal(f_calls('publish').length, 0, '取消后不应上传');
  assert.equal(f_status(f).release?.confirmedAt, undefined, '取消后保持版本未发布');
});

/**
 * 场景：从版本发布步骤仓库拒绝上传后，版本保留已发布并显示失败原因。
 * 输入：【文件】release-demo@1.2.3，已配置模拟仓库；【界面】进入发布确认。仓库拒绝上传。
 * 预期：仓库拒绝后版本保持已发布（推送已完成，不回退），失败原因在发布页签可见，
 * 以命令账本和落盘版本为准。
 * 单号：REQ-20261127-003、REQ-20261201-010
 */
test('SC-NPM-03 仓库拒绝后保留已发布', async function testRejectNpm(t) {
  // 输入：打开已合并版本并开始检查。
  const f = await f_openPublish(t);
  await f_check(f);
  // 输入：在命令边界注入仓库拒绝并确认。
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(call => call.argv[0] === 'publish' ? { status: 1, stdout: '', stderr: 'E403 仓库拒绝上传' } : undefined);
  await f.page.locator('#bldRelGo').click();
  // 预期 1：失败原因可见，版本保持已发布。
  await f_waitOutcome(f, 'SC-NPM-03：发布动作结束后发布页签可见');
  assert.equal(await f.page.locator('#bldPublishWrap').count(), 0, 'npm 失败后弹窗应关闭，结果在发布页签显示');
  assert.match(await f.page.locator('[data-rel-ver]').innerText(), /仓库拒绝上传/, '仓库拒绝应显示具体原因');
  assert.equal(f_calls('publish').length, 1, '故障来自一次实际模拟上传调用');
  assert.ok(f_status(f).release?.confirmedAt, 'npm 被拒时版本应保持已发布');
});

/**
 * 场景：从版本发布步骤响应超时后查询已提交版本。
 * 输入：【文件】release-demo@1.2.3，已配置模拟仓库；【界面】进入发布确认。目标仓库接收后丢失响应。
 * 预期：响应超时后查询已提交版本，以命令账本和落盘版本为准；上传发生在版本置为已发布之后。
 * 单号：REQ-20261127-003、REQ-20261201-010
 */
test('SC-NPM-04 响应超时后查询已提交版本', async function testReconcileNpm(t) {
  // 输入：打开已合并版本并开始检查。
  const f = await f_openPublish(t);
  await f_check(f);
  const before = f_calls('view').length;
  // 输入：令模拟仓库先实际接收版本，再丢失返回响应。
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  let releasedAtUpload = null;
  npm.t_onRun(async (call, runBuiltin) => {
    if (call.argv[0] !== 'publish') return undefined;
    releasedAtUpload = !!f_status(f).release?.confirmedAt;
    await runBuiltin();
    return { status: 1, stdout: '', stderr: 'ETIMEDOUT' };
  });
  await f.page.locator('#bldRelGo').click();
  // 预期 1：查询确认目标版本存在后 npm 一步才算完成。
  await f_waitOutcome(f, 'SC-NPM-04：发布动作结束后发布页签可见');
  await expect(f.page.locator('[data-rel-publish]'), '查到已提交版本后页面应标记已发布').toHaveText('已发布');
  assert.equal(releasedAtUpload, true, 'npm 上传时版本必须已置为已发布');
  const queries = f_calls('view').slice(before);
  assert.equal(queries.length, 1, '超时后应向仓库查询一次');
  assert.ok(queries[0].args.includes('release-demo@1.2.3'), '查询必须绑定确认过的精确版本');
  assert.ok(queries[0].args.some(arg => arg.includes(f_registry)), '应查询上传的目标仓库');
  assert.equal(f_calls('publish').length, 1, '结果不明时不得重复上传');
  assert.ok(f_status(f).release?.confirmedAt, '对账成功后版本应落盘已发布');
});

/**
 * 场景：版本提交返回超时，随后查询仓库也失败。
 * 输入：【文件】release-demo@1.2.3 及模拟仓库；【界面】通过预检并二次确认。
 * 预期：页面进入待核对，允许查询但不重复提交，版本保持已发布。
 * 单号：REQ-20261127-003、REQ-20261201-010
 */
test('SC-NPM-05 查询失败时维持待核对且保留已发布', async function testQueryFailureNpm(t) {
  // 输入：进入确认后注入仓库传输错误。
  const f = await f_openPublish(t);
  await f_check(f);
  const before = f_calls('view').length;
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(call => {
    if (call.argv[0] === 'publish') return { status: 1, stdout: '', stderr: 'ETIMEDOUT' };
    if (call.argv[0] === 'view') return { status: 1, stdout: '', stderr: 'EAI_AGAIN 仓库暂不可用' };
    return undefined;
  });
  await f.page.locator('#bldRelGo').click();
  // 预期 1：一次上传遇到不明结果，随后一次查询失败，页面停留待核对。
  await f_waitOutcome(f, 'SC-NPM-05：发布动作结束后发布页签可见');
  assert.equal(await f.page.locator('#bldPublishWrap').count(), 0, 'npm 结果不明时弹窗应关闭，结果在发布页签显示');
  assert.match(await f.page.locator('[data-rel-ver]').innerText(), /待核对/, '查询失败后应展示结果待核对');
  assert.ok(await f.page.locator('[data-rel-query]').count() === 1, '应保留重新查询的入口');
  assert.equal(f_calls('publish').length, 1, '查询失败不得重复提交');
  assert.equal(f_calls('view').length - before, 1, '确认后应实际尝试查询仓库');
  assert.ok(f_status(f).release?.confirmedAt, 'npm 结果不明时版本应保持已发布');
});
