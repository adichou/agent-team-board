// BUG-20261210-005：npm 一步「确定失败」（仓库明确拒绝，npmPending=false）后的收口能力。
// 全部用例经真实发布页签（Playwright）驱动完整发布流程（检查 → 确认 → 五步动作 → 失败后续跑），
// npm 仓库用 litenvi 内置模拟（publish / view 按仓库地址隔离、不触网），git 远端用
// publish-remote 在「git 命令」边界模拟；看板前后端生产逻辑不打桩，只控制 npm / git 环境边界。
// 覆盖：EXPECT-01（确定失败后提供「查询版本」入口：查到即收口不重复上传、查询失败转待核对）
// 与 EXPECT-02（重试上传前先查询：查到即收口不再上传、确认不存在恰好上传一次、查询失败不重复提交）。
// 「人工已在外部发布」的形态用「仓库实际已收到首次上传、看板却收到明确拒绝」表达——看板视角
// 与 Bug 现场一致（仓库已有该版本而运行记为确定失败），独立事实以命令账本与运行记录落盘为准。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_registry = 'https://registry.example.test/';
const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };

async function f_openPublish(t) {
  let remote;
  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(i_PROJECT_ROOT + '/package.json', JSON.stringify({ name: 'release-demo', version: '1.2.3', publishConfig: { registry: f_registry } }));
  }, async setup(env) {
    // 发布先推送 main、dev 再置为已发布、再发 npm——夹具配上测试远端（内存 Git 无传输能力）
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
  return f;
}

// npm 命令账本（publish / view / pack …），command 为 npm、args[0] 为子命令
function f_calls(sub) {
  return liteChildProcess.t_calls().filter(call => call.command === 'npm' && call.args[0] === sub);
}

// 落盘版本计划（release.confirmedAt 是「版本已是已发布」的独立事实）
function f_status(f) {
  return JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
}

// 发布运行记录（重试复用同发行版本号的失败运行，目录里始终恰有一次运行）
function f_runRecord(f) {
  const runsDir = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
  const ids = f.environment.fs.listDir(runsDir);
  assert.equal(ids.length, 1, '夹具全程应只有一次发布运行');
  return JSON.parse(f.environment.fs.readTextFile(`${runsDir}/${ids[0]}/run.json`));
}

// 注入：仓库以「需要一次性验证码（EOTP）」明确拒绝上传。state.receive=true 时首次上传让内置
// 模拟仓库实际收到该版本（等同人工已在终端发布成功），看板收到的仍是明确拒绝——复现本 Bug
// 的前置形态：仓库已有该版本，而运行记为确定失败（npmPending=false）。
function f_eotpReject(state) {
  return async (call, runBuiltin) => {
    if (call.argv[0] !== 'publish') return undefined;
    state.publishes += 1;
    if (state.receive && state.publishes === 1) await runBuiltin();
    return { status: 1, stdout: '', stderr: 'npm error code EOTP\nnpm error 401 Unauthorized - OTP required' };
  };
}

async function f_check(f) {
  await f.page.locator('[data-rel-publish]').click();
  await f.page.getByRole('button', { name: '确认发布', exact: true }).waitFor();
}

// 发布流程结束信号：确认弹窗关闭——npm 项目（main 未配置 test 脚本）确认后弹窗内直显进度，
// 成功 / 明确失败 / 待核对收尾都清空 releaseFlow 回到发布页签；弹窗关闭即服务端已回包，
// 运行记录与命令账本已稳定（主按钮在「已发布」态恒为禁用，不能以按钮可用性判断结束）。
async function f_waitSettled(f, label) {
  await expect(f.page.locator('#bldPublishWrap'), label).toHaveCount(0);
}

// 发布页签失败区已按服务端运行记录渲染（失败提示可见），之后的界面断言与入口计数才稳定
async function f_waitFailurePane(f, label) {
  await expect(f.page.locator('[data-rel-ver] [role="alert"]'), label).toBeVisible();
}

// 输入装配：走完一次真实发布（检查 → 确认 → 五步），注入仓库 EOTP 明确拒绝并等待结束。
// 返回夹具与注入状态；调用方先用 f_assertRejectedBaseline 核对操作前基线。
async function f_publishRejected(t, state) {
  const f = await f_openPublish(t);
  await f_check(f);
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(f_eotpReject(state));
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f, '发布流程应结束（确认弹窗关闭）');
  await f_waitFailurePane(f, '发布页签应显示失败结果');
  return f;
}

// 操作前基线：发布以「确定失败」收尾——运行 failed、npmPending=false、npm 一步记录失败、
// 版本计划保持已发布落盘。这是 EXPECT-01（查询收口）与 EXPECT-02（重试预查）的共同前置。
function f_assertRejectedBaseline(f, label) {
  const run = f_runRecord(f);
  assert.equal(run.status, 'failed', `${label}：运行应以失败收尾`);
  assert.equal(run.npmPending, false, `${label}：仓库明确拒绝后应为确定失败（非待核对）`);
  const npmStep = (run.steps || []).find((s) => s.key === 'npm');
  assert.equal(npmStep?.status, 'failed', `${label}：npm 一步应记录失败`);
  assert.ok(f_status(f).release?.confirmedAt, `${label}：版本计划应保持已发布落盘`);
}

/**
 * 场景：npm 一步被仓库明确拒绝（等同人工已在外部发布同一版本）后，从发布页签点「查询版本」收口。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】发布确认后 npm 一步 EOTP 明确失败，
 * 模拟仓库实际已收到该版本；点失败区「查询版本」。
 * 预期：确定失败形态同时提供「重试」与「查询版本」；查询查到即把 npm 一步标「仓库已有该版本」、
 * 运行置为发布成功，且不产生新的上传（命令账本与运行记录落盘为准）。
 * 单号：BUG-20261210-005（EXPECT-01）
 */
test('SC-01 确定失败后提供查询版本入口且查到即收口不重复上传', async function testQueryEntryAfterDefiniteFailureReconciles(t) {
  // 输入：发布被仓库明确拒绝（EOTP），模拟仓库已实际收到该版本（等同人工已在外部发布成功）
  const f = await f_publishRejected(t, { receive: true, publishes: 0 });
  const publishesBefore = f_calls('publish').length;
  f_assertRejectedBaseline(f, 'SC-01');

  // 预期 1：确定失败形态的失败区同时保留「重试」并提供「查询版本」入口（实现前红灯：只有重试）
  assert.equal(await f.page.locator('[data-rel-retry-publish]').count(), 1, '确定失败后应保留重试入口');
  assert.equal(await f.page.locator('[data-rel-query]').count(), 1, '确定失败后应提供查询版本入口');

  // 输入：点「查询版本」向同一仓库查询同一精确版本
  await f.page.locator('[data-rel-query]').click();

  // 预期 2：查到即收口——动作清单 npm 一步变为完成
  await expect(f.page.locator('[data-rel-step="npm"][data-status="done"]'), 'SC-01：查询确认后 npm 一步应标完成').toBeVisible();

  // 预期 3：独立事实——运行置为发布成功、npm 一步说明「仓库已有该版本」、没有新的上传
  const run = f_runRecord(f);
  assert.equal(run.status, 'succeeded', '查询确认后运行应置为发布成功');
  assert.equal(run.npmPending, false, '收口后不应停留待核对');
  const npmStep = (run.steps || []).find((s) => s.key === 'npm');
  assert.equal(npmStep?.status, 'done', 'npm 一步应标记完成');
  assert.match(String(npmStep?.detail || ''), /仓库已有该版本/, 'npm 一步应说明仓库已有该版本');
  assert.equal(f_calls('publish').length, publishesBefore, '查询收口不得产生新的上传');
  const views = f_calls('view');
  assert.ok(views.length >= 1, '查询应实际向仓库发起查询');
  assert.ok(views.some((c) => c.args.includes('release-demo@1.2.3')), '查询必须绑定确认过的精确版本');
  assert.ok(views.some((c) => c.args.some((arg) => String(arg).includes(f_registry))), '应查询发布时的目标仓库');
  assert.ok(f_status(f).release?.confirmedAt, '版本计划应保持已发布落盘');
});

/**
 * 场景：npm 一步确定失败后点「查询版本」，仓库查询失败。
 * 输入：【文件】release-demo@1.2.3 及模拟仓库；【界面】发布确认后 EOTP 明确失败，注入查询失败
 * （EAI_AGAIN）后点失败区「查询版本」。
 * 预期：运行转「结果待核对」并保留再次查询入口，不重复上传，版本计划保持已发布。
 * 单号：BUG-20261210-005（EXPECT-01）
 */
test('SC-02 确定失败后查询失败转待核对并保留再次查询入口', async function testQueryFailureTurnsPendingAndKeepsEntry(t) {
  // 输入：发布被仓库明确拒绝（EOTP，仓库已实际收到版本）；随后注入查询失败
  const f = await f_openPublish(t);
  await f_check(f);
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  let publishes = 0;
  npm.t_onRun(async (call, runBuiltin) => {
    if (call.argv[0] === 'publish') {
      publishes += 1;
      if (publishes === 1) {
        await runBuiltin();
        return { status: 1, stdout: '', stderr: 'npm error code EOTP\nnpm error 401 Unauthorized - OTP required' };
      }
    }
    if (call.argv[0] === 'view') return { status: 1, stdout: '', stderr: 'EAI_AGAIN 仓库暂不可用' };
    return undefined;
  });
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f, 'SC-02：发布流程应结束');
  await f_waitFailurePane(f, 'SC-02：发布页签应显示失败结果');
  f_assertRejectedBaseline(f, 'SC-02');

  // 预期 1：确定失败形态应提供查询版本入口（实现前红灯：只有重试）
  assert.equal(await f.page.locator('[data-rel-query]').count(), 1, '确定失败后应提供查询版本入口');

  // 输入：点「查询版本」，注入的仓库查询失败
  await f.page.locator('[data-rel-query]').click();

  // 预期 2：转「结果待核对」并保留再次查询入口（查询失败路径允许界面自动等待刷新）
  await expect(f.page.locator('[data-rel-ver]'), 'SC-02：查询失败后应提示结果待核对').toContainText('待核对');
  assert.equal(await f.page.locator('[data-rel-query]').count(), 1, '查询失败后应保留再次查询入口');

  // 预期 3：独立事实——运行转待核对形态、没有重复上传、版本计划保持已发布
  const run = f_runRecord(f);
  assert.equal(run.status, 'failed', '查询失败后运行保持失败');
  assert.equal(run.npmPending, true, '查询失败应转待核对形态');
  assert.equal(f_calls('publish').length, 1, '查询失败不得重复上传');
  assert.ok(f_status(f).release?.confirmedAt, '版本计划应保持已发布落盘');
});

/**
 * 场景：仓库已有该版本（人工已在外部发布）时点「重试」，重试上传前应先查询并直接收口。
 * 输入：【文件】release-demo@1.2.3 及模拟仓库；【界面】EOTP 明确失败（仓库实际已收到版本）后
 * 点「重试」→ 重新检查 → 再次确认。
 * 预期：重试先向仓库查询同一精确版本，查到即标「仓库已有该版本」并置为发布成功，
 * 不再执行 npm publish（命令账本与运行记录落盘为准）。
 * 单号：BUG-20261210-005（EXPECT-02）
 */
test('SC-03 仓库已有该版本时重试先查询并直接收口不再上传', async function testRetryReconcilesWithoutUploadWhenVersionExists(t) {
  // 输入：发布被仓库明确拒绝（EOTP），模拟仓库已实际收到该版本
  const f = await f_publishRejected(t, { receive: true, publishes: 0 });
  f_assertRejectedBaseline(f, 'SC-03');
  const publishesBefore = f_calls('publish').length;
  const viewsBefore = f_calls('view').length;

  // 输入：点「重试」→ 重新检查确认（重试只做失败及之后的动作）
  await f.page.locator('[data-rel-retry-publish]').click();
  await f.page.getByRole('button', { name: '确认发布', exact: true }).waitFor();
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f, 'SC-03：重试流程应结束');

  // 预期 1：重试收口后页面回到已发布态
  await expect(f.page.locator('[data-rel-publish]'), 'SC-03：重试收口后应标记已发布').toHaveText('已发布');

  // 预期 2：独立事实——上传前先查询同一精确版本、没有第二次上传、运行与 npm 一步落盘为成功
  assert.equal(f_calls('publish').length, publishesBefore, '仓库已有该版本时重试不得再次上传');
  const views = f_calls('view').slice(viewsBefore);
  assert.ok(views.length >= 1, '重试上传前应先向仓库查询（实现前红灯：直接再次上传）');
  assert.ok(views.some((c) => c.args.includes('release-demo@1.2.3')), '重试查询必须绑定确认过的精确版本');
  const run = f_runRecord(f);
  assert.equal(run.status, 'succeeded', '重试收口后运行应置为发布成功');
  const npmStep = (run.steps || []).find((s) => s.key === 'npm');
  assert.equal(npmStep?.status, 'done', 'npm 一步应标记完成');
  assert.match(String(npmStep?.detail || ''), /仓库已有该版本/, 'npm 一步应说明仓库已有该版本');
  assert.ok(f_status(f).release?.confirmedAt, '版本计划应保持已发布落盘');
});

/**
 * 场景：仓库没有该版本时点「重试」，上传前应先查询确认不存在、再恰好上传一次。
 * 输入：【文件】release-demo@1.2.3 及模拟仓库；【界面】首次上传被 E403 明确拒绝（仓库未接收），
 * 点「重试」→ 重新检查 → 再次确认（重试的上传放行内置模拟仓库）。
 * 预期：重试时先向仓库查询同一精确版本（E404），随后恰好执行一次上传并成功，
 * 查询必须发生在第二次上传之前（命令账本顺序为准）。
 * 单号：BUG-20261210-005（EXPECT-02）
 */
test('SC-04 仓库没有该版本时重试先查询再恰好上传一次', async function testRetryQueriesBeforeUploadWhenVersionMissing(t) {
  // 输入：首次上传被仓库明确拒绝（E403，仓库未实际接收）；重试的上传放行内置模拟仓库
  const f = await f_openPublish(t);
  await f_check(f);
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  let publishes = 0;
  npm.t_onRun((call) => {
    if (call.argv[0] !== 'publish') return undefined;
    publishes += 1;
    if (publishes === 1) return { status: 1, stdout: '', stderr: 'npm error code E403\nnpm error 403 Forbidden - 上传被仓库明确拒绝' };
    return undefined;
  });
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f, 'SC-04：第一次发布流程应结束');
  await f_waitFailurePane(f, 'SC-04：发布页签应显示失败结果');
  f_assertRejectedBaseline(f, 'SC-04');
  const ledger = () => liteChildProcess.t_calls().filter((c) => c.command === 'npm');
  const npmCallsBefore = ledger().length;

  // 输入：点「重试」→ 重新检查确认
  await f.page.locator('[data-rel-retry-publish]').click();
  await f.page.getByRole('button', { name: '确认发布', exact: true }).waitFor();
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f, 'SC-04：重试流程应结束');

  // 预期 1：重试上传成功，页面回到已发布态
  await expect(f.page.locator('[data-rel-publish]'), 'SC-04：重试上传成功后应标记已发布').toHaveText('已发布');

  // 预期 2：独立事实——第二次上传之前必须先查询同一精确版本（实现前红灯：直接上传没有查询）
  const calls = ledger().slice(npmCallsBefore);
  const viewIdx = calls.findIndex((c) => c.args[0] === 'view');
  const secondPublishIdx = calls.findIndex((c) => c.args[0] === 'publish');
  assert.ok(secondPublishIdx >= 0, '重试应恰好再上传一次');
  assert.ok(viewIdx >= 0 && viewIdx < secondPublishIdx, '重试上传前应先向仓库查询同一精确版本');
  const view = calls[viewIdx];
  assert.ok(view.args.includes('release-demo@1.2.3'), '重试查询必须绑定确认过的精确版本');
  assert.ok(view.args.some((arg) => String(arg).includes(f_registry)), '重试查询应指向发布时的目标仓库');

  // 预期 3：独立事实——恰好一次新上传、运行置为发布成功、版本计划保持已发布
  assert.equal(publishes, 2, '重试应恰好执行一次新上传');
  const run = f_runRecord(f);
  assert.equal(run.status, 'succeeded', '重试上传成功后运行应置为发布成功');
  assert.ok(f_status(f).release?.confirmedAt, '版本计划应保持已发布落盘');
});

/**
 * 场景：重试时仓库查询失败，不得重复提交并转「待核对」。
 * 输入：【文件】release-demo@1.2.3 及模拟仓库；【界面】首次上传被 EOTP 明确拒绝，重试全程
 * 注入仓库查询失败（EAI_AGAIN），点「重试」→ 重新检查 → 再次确认。
 * 预期：重试上传前查询失败即转「结果待核对」（npmPending=true），不执行上传、保留查询入口，
 * 版本计划保持已发布（沿用确认不存在才允许重新提交的现行原则）。
 * 单号：BUG-20261210-005（EXPECT-02）
 */
test('SC-05 重试时仓库查询失败转待核对且不重复上传', async function testRetryQueryFailureStaysPendingWithoutUpload(t) {
  // 输入：发布被仓库明确拒绝（EOTP）；重试全程注入查询失败
  const f = await f_openPublish(t);
  await f_check(f);
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  let publishes = 0;
  npm.t_onRun((call) => {
    if (call.argv[0] === 'publish') {
      publishes += 1;
      return { status: 1, stdout: '', stderr: 'npm error code EOTP\nnpm error 401 Unauthorized - OTP required' };
    }
    if (call.argv[0] === 'view') return { status: 1, stdout: '', stderr: 'EAI_AGAIN 仓库暂不可用' };
    return undefined;
  });
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f, 'SC-05：第一次发布流程应结束');
  await f_waitFailurePane(f, 'SC-05：发布页签应显示失败结果');
  f_assertRejectedBaseline(f, 'SC-05');

  // 输入：点「重试」→ 重新检查确认（重试全程查询失败）
  await f.page.locator('[data-rel-retry-publish]').click();
  await f.page.getByRole('button', { name: '确认发布', exact: true }).waitFor();
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f, 'SC-05：重试流程应结束');

  // 预期 1：独立事实——重试上传前查询失败即转待核对形态，没有第二次上传（实现前红灯：
  // 现行重试直接再次上传并以确定失败收尾）
  const run = f_runRecord(f);
  assert.equal(run.npmPending, true, '重试时仓库查询失败应转待核对形态');
  assert.equal(publishes, 1, '重试查询失败不得再次上传');
  assert.equal(run.status, 'failed', '查询失败后运行保持失败');

  // 预期 2：页面提示结果待核对并保留再次查询入口，版本计划保持已发布落盘
  await expect(f.page.locator('[data-rel-ver]'), 'SC-05：重试查询失败应提示结果待核对').toContainText('待核对');
  assert.equal(await f.page.locator('[data-rel-query]').count(), 1, '应保留再次查询入口');
  assert.ok(f_status(f).release?.confirmedAt, '版本计划应保持已发布落盘');
});
