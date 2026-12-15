// BUG-20261215-011：npm 两步验证面板形态（npm 一步带 otpRequired 的确定失败）下同样提供
// 「查询版本」与「重试」兜底入口。全部用例经真实发布页签（Playwright）驱动完整发布流程
//（检查 → 确认 → 五步动作 → 失败后续跑），npm 仓库用 litenvi 内置模拟（publish / view 按
// 仓库地址隔离、不触网），git 远端用 publish-remote 在「git 命令」边界模拟；看板前后端生产
// 逻辑不打桩。EOTP 拒绝使用真实 npm 的规范错误形态（REQ-20261210-005 实测原样形态）以呈现
// 两步验证面板；覆盖：EXPECT-01（面板形态提供查询入口：查到即收口不重复上传、查询失败转
// 待核对、确认不存在面板保留）与 EXPECT-02 / EXPECT-03（面板形态提供重试入口：重试先查询、
// 确认弹窗独占查询入口、取消后面板形态入口恢复且状态不变）。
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
// 真实 npm 在无终端环境被 EOTP 拒绝时的规范错误输出（REQ-20261210-005 实测原样形态——
// code EOTP 行 + 规范句；面板分支的判定依据）
const f_EOTP_STDERR = [
  'npm error code EOTP',
  'npm error This operation requires a one-time password from your authenticator.',
  'npm error You can provide a one-time password by passing --otp=<code> to the command you ran.',
  'npm error If you already provided a one-time password then it is likely that you either typoed it, or it timed out. Please try again.',
].join('\n');
const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };

async function f_openPublish(t) {
  // 输入：九份发布文档落盘 + package.json 配置 publishConfig.registry + 对应条目提交与 dev 分支
  let remote;
  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(i_PROJECT_ROOT + '/package.json', JSON.stringify({ name: 'release-demo', version: '1.2.3', publishConfig: { registry: f_registry } }));
  }, async setup(env) {
    // 发布先推送 main、dev 再置为已发布、再发 npm——夹具配上测试远端（git 命令边界上的极简远端）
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

async function f_check(f) {
  // 输入：点击发布（检查通过）并等待人工确认入口出现
  await f.page.locator('[data-rel-publish]').click();
  await f.page.getByRole('button', { name: '确认发布', exact: true }).waitFor();
}

// 等发布动作出现结果（就绪信号）：失败时结果区 alert 可见（面板错误区 role=alert）
async function f_waitOutcome(f, label) {
  await expect(f.page.locator('[data-rel-ver] [role="alert"]').first(), label).toBeVisible();
}

// 发布流程结束信号：确认弹窗关闭（重试流程收尾用）
async function f_waitSettled(f, label) {
  await expect(f.page.locator('#bldPublishWrap'), label).toHaveCount(0);
}

function f_calls(sub) {
  // npm 命令账本（t_calls），command 为 npm、args[0] 为子命令
  return liteChildProcess.t_calls().filter(call => call.command === 'npm' && call.args[0] === sub);
}

function f_runId(f) {
  return f.requests('POST', '/api/build-publish/from-build')[0].serverResponse.json.run.id;
}

const f_runsRoot = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_runJson = (f, runId) => JSON.parse(f.environment.fs.readTextFile(`${f_runsRoot}/${runId}/run.json`));
const f_status = f => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));

// 在 npm 命令边界挂钩子：publish 逐次记录并按 state 回包——state.receive=true 时首次上传让
// 内置模拟仓库实际收到该版本（等同人工已在外部发布成功），看板收到的仍是规范 EOTP 拒绝；
// view 不拦截（回落内置模拟仓库：查到回版本号、查不到回 E404）。钩子经 t_after 复位。
function f_hookNpm(t, state) {
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  let publishes = 0;
  npm.t_onRun(async (call, runBuiltin) => {
    if (call.argv[0] !== 'publish') return undefined;
    publishes += 1;
    if (state.receive && publishes === 1) await runBuiltin();
    return { status: 1, stdout: '', stderr: f_EOTP_STDERR };
  });
  return () => publishes;
}

// 打开到「EOTP 失败且两步验证面板已呈现」的现场：夹具 → 检查 → 钩子 → 确认 → 等待失败结果。
// 返回夹具与 publish 计数读取器；面板呈现与否由用例自行断言。
async function f_openOtpPanel(t, state) {
  const f = await f_openPublish(t);
  await f_check(f);
  const publishes = f_hookNpm(t, state);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f, 'npm 步骤应以 EOTP 失败并出现结果区提示');
  return { f, publishes };
}

// 操作前基线：面板形态成立——两步验证面板已呈现、运行失败终态、npm 步骤带 otpRequired、
// released 步完成、版本计划保持已发布落盘、首次被拒的上传恰好一次。
async function f_assertPanelBaseline(f, publishes, label) {
  assert.equal(await f.page.locator('[data-rel-otp-panel]').count(), 1, `${label}：EOTP 后发布页签应呈现两步验证面板`);
  const run = f_runJson(f, f_runId(f));
  const npmStep = run.steps.find(step => step.key === 'npm');
  assert.equal(run.status, 'failed', `${label}：运行应以失败收尾`);
  assert.equal(npmStep.otpRequired, true, `${label}：npm 步骤应带 otpRequired 标记（面板形态成立依据）`);
  assert.equal(run.steps.find(step => step.key === 'released').status, 'done', `${label}：版本计划置为已发布步骤保持完成`);
  assert.ok(f_status(f).release?.confirmedAt, `${label}：版本计划应保持已发布落盘`);
  assert.equal(publishes(), 1, `${label}：首次被拒的上传应恰好一次`);
}

/**
 * 场景：两步验证面板形态（npm 一步带 otpRequired 的确定失败）同样提供「查询版本」入口——
 * 仓库已有该版本（人工已在终端手动发布）时点「查询版本」即向同一仓库核对并收口。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】发布确认后 npm 一步以规范 EOTP
 * 形态失败（面板出现），首次上传已让模拟仓库实际收到该版本；点面板下方「查询版本」。
 * 预期：面板形态同时提供「重试」与「查询版本」；查询查到即把 npm 一步标「仓库已有该版本」、
 * 运行置为发布成功、面板消失回到已发布态，且不产生新的上传。
 * 单号：BUG-20261215-011（EXPECT-01）
 */
test('SC-01 面板形态提供查询版本入口且查到即收口不重复上传', async function testOtpPanelProvidesQueryEntryAndReconciles(t) {
  // 输入：发布被规范 EOTP 拒绝（面板呈现），模拟仓库已实际收到该版本（等同人工已在外部发布）
  const { f, publishes } = await f_openOtpPanel(t, { receive: true });
  const publishesBefore = f_calls('publish').length;
  await f_assertPanelBaseline(f, publishes, 'SC-01');

  // 预期 1：面板形态的页签同时保留「重试」并提供「查询版本」兜底入口（实现前红灯：两入口均缺失）
  assert.equal(await f.page.locator('[data-rel-retry-publish]').count(), 1, 'SC-01：面板形态应提供重试入口');
  assert.equal(await f.page.locator('[data-rel-query]').count(), 1, 'SC-01：面板形态应提供查询版本入口');

  // 输入：点「查询版本」向同一仓库查询同一精确版本
  await f.page.locator('[data-rel-query]').click();

  // 预期 2：查到即收口——动作清单 npm 一步变为完成、面板消失回到已发布态
  await expect(f.page.locator('[data-rel-step="npm"][data-status="done"]'), 'SC-01：查询确认后 npm 一步应标完成').toBeVisible();
  await expect(f.page.locator('[data-rel-publish]'), 'SC-01：收口后应回到已发布态').toHaveText('已发布');

  // 预期 3：独立事实——运行置为发布成功、npm 一步说明「仓库已有该版本」、没有新的上传
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'succeeded', 'SC-01：查询确认后运行应置为发布成功');
  assert.equal(run.npmPending, false, 'SC-01：收口后不应停留待核对');
  const npmStep = (run.steps || []).find((s) => s.key === 'npm');
  assert.equal(npmStep?.status, 'done', 'SC-01：npm 一步应标记完成');
  assert.match(String(npmStep?.detail || ''), /仓库已有该版本/, 'SC-01：npm 一步应说明仓库已有该版本');
  assert.equal(f_calls('publish').length, publishesBefore, 'SC-01：查询收口不得产生新的上传');
  const views = f_calls('view');
  assert.ok(views.length >= 1, 'SC-01：查询应实际向仓库发起查询');
  assert.ok(views.some((c) => c.args.includes('release-demo@1.2.3')), 'SC-01：查询必须绑定确认过的精确版本');
  assert.ok(views.some((c) => c.args.some((arg) => String(arg).includes(f_registry))), 'SC-01：应查询发布时的目标仓库');
  assert.ok(f_status(f).release?.confirmedAt, 'SC-01：版本计划应保持已发布落盘');
});

/**
 * 场景：两步验证面板形态下点「查询版本」，仓库查询失败（网络不可用）。
 * 输入：【文件】release-demo@1.2.3 及模拟仓库；【界面】发布确认后规范 EOTP 失败（面板出现），
 * 注入查询失败（EAI_AGAIN）后点面板下方「查询版本」。
 * 预期：运行转「npm 发布结果待核对」并保留再次查询入口，不重复上传，版本计划保持已发布；
 * 与 BUG-20261210-005 EXPECT-01 的查询失败口径一致。
 * 单号：BUG-20261215-011（EXPECT-01）
 */
test('SC-02 面板形态查询失败转待核对并保留再次查询入口', async function testOtpPanelQueryFailureTurnsPendingAndKeepsEntry(t) {
  // 输入：发布被规范 EOTP 拒绝（面板呈现，仓库未实际收到版本）；随后注入查询失败
  const { f, publishes } = await f_openOtpPanel(t, { receive: false });
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun((call) => call.argv[0] === 'view' ? { status: 1, stdout: '', stderr: 'EAI_AGAIN 仓库暂不可用' } : undefined);
  await f_assertPanelBaseline(f, publishes, 'SC-02');

  // 预期 1：面板形态应提供查询版本入口（实现前红灯：入口缺失）
  assert.equal(await f.page.locator('[data-rel-query]').count(), 1, 'SC-02：面板形态应提供查询版本入口');

  // 输入：点「查询版本」，注入的仓库查询失败
  await f.page.locator('[data-rel-query]').click();

  // 预期 2：转「结果待核对」并保留再次查询入口
  await expect(f.page.locator('[data-rel-ver]'), 'SC-02：查询失败后应提示结果待核对').toContainText('待核对');
  assert.equal(await f.page.locator('[data-rel-query]').count(), 1, 'SC-02：查询失败后应保留再次查询入口');

  // 预期 3：独立事实——运行转待核对形态、没有重复上传、版本计划保持已发布
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'failed', 'SC-02：查询失败后运行保持失败');
  assert.equal(run.npmPending, true, 'SC-02：查询失败应转待核对形态');
  assert.equal(publishes(), 1, 'SC-02：查询失败不得重复上传');
  assert.equal(f_calls('publish').length, 1, 'SC-02：命令账本不得出现新的上传');
  assert.ok(f_status(f).release?.confirmedAt, 'SC-02：版本计划应保持已发布落盘');
});

/**
 * 场景：两步验证面板形态下点「查询版本」，仓库确认该版本尚未发布（E404）。
 * 输入：【文件】release-demo@1.2.3 及模拟仓库；【界面】发布确认后规范 EOTP 失败（面板出现，
 * 仓库未实际收到版本）后点面板下方「查询版本」，内置模拟仓库对 view 回 E404。
 * 预期：保持两步验证面板与失败状态（otpRequired 标记不丢），面板内两个验证入口保留、错误区
 * 如实显示查询结论；不产生上传、不重复提交，版本计划保持已发布。
 * 单号：BUG-20261215-011（EXPECT-01）
 */
test('SC-03 面板形态查询确认不存在时面板保留且标记不丢', async function testOtpPanelQueryMissingKeepsPanelAndFlag(t) {
  // 输入：发布被规范 EOTP 拒绝（面板呈现，仓库未实际收到版本）；查询放行内置模拟仓库（E404）
  const { f, publishes } = await f_openOtpPanel(t, { receive: false });
  await f_assertPanelBaseline(f, publishes, 'SC-03');

  // 预期 1：面板形态应提供查询版本入口（实现前红灯：入口缺失）
  assert.equal(await f.page.locator('[data-rel-query]').count(), 1, 'SC-03：面板形态应提供查询版本入口');

  // 输入：点「查询版本」，仓库确认该版本尚未发布
  await f.page.locator('[data-rel-query]').click();

  // 预期 2：面板原样保留、错误区如实显示查询结论、两个验证入口仍可继续走验证后上传
  await expect(f.page.locator('[data-rel-otp-panel]'), 'SC-03：确认不存在后两步验证面板应保留').toBeVisible();
  await expect(f.page.locator('[data-rel-otp-error]'), 'SC-03：面板错误区应显示仓库查询结论').toContainText('尚未发布');
  await expect(f.page.locator('[data-rel-otp-web]'), 'SC-03：浏览器验证入口应保留').toBeVisible();
  await expect(f.page.locator('[data-rel-otp-submit]'), 'SC-03：验证码提交入口应保留').toBeVisible();

  // 预期 3：独立事实——运行保持失败、otpRequired 标记不丢、无新上传、版本计划保持已发布
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'failed', 'SC-03：确认不存在后运行保持失败');
  assert.equal(run.npmPending, false, 'SC-03：确认不存在不应停留待核对');
  assert.equal(run.steps.find((s) => s.key === 'npm').otpRequired, true, 'SC-03：otpRequired 标记不得因查询丢失');
  assert.equal(publishes(), 1, 'SC-03：查询不得产生上传');
  assert.ok(f_status(f).release?.confirmedAt, 'SC-03：版本计划应保持已发布落盘');
});

/**
 * 场景：仓库已有该版本（人工已在终端手动发布）时，两步验证面板形态下点「重试」，重试上传前
 * 应先查询并直接收口。
 * 输入：【文件】release-demo@1.2.3 及模拟仓库；【界面】发布确认后规范 EOTP 失败（面板出现，
 * 首次上传已让模拟仓库实际收到该版本），点面板下方「重试」→ 重新检查 → 再次确认。
 * 预期：重试先向仓库查询同一精确版本，查到即标「仓库已有该版本」并置为发布成功，不再执行
 * npm publish（与普通失败形态的重试口径一致）；已成功步骤不重做（推送恰好各一次）。
 * 单号：BUG-20261215-011（EXPECT-02）
 */
test('SC-04 面板形态重试先查询并直接收口不再上传', async function testOtpPanelRetryReconcilesWithoutReupload(t) {
  // 输入：发布被规范 EOTP 拒绝（面板呈现），模拟仓库已实际收到该版本
  const { f, publishes } = await f_openOtpPanel(t, { receive: true });
  await f_assertPanelBaseline(f, publishes, 'SC-04');
  const publishesBefore = f_calls('publish').length;
  const viewsBefore = f_calls('view').length;

  // 预期 1：面板形态应提供重试入口（实现前红灯：入口缺失）
  assert.equal(await f.page.locator('[data-rel-retry-publish]').count(), 1, 'SC-04：面板形态应提供重试入口');

  // 输入：点「重试」→ 重新检查确认（重试只做失败及之后的动作）
  await f.page.locator('[data-rel-retry-publish]').click();
  await f.page.getByRole('button', { name: '确认发布', exact: true }).waitFor();
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f, 'SC-04：重试流程应结束（确认弹窗关闭）');

  // 预期 2：重试收口后页面回到已发布态
  await expect(f.page.locator('[data-rel-publish]'), 'SC-04：重试收口后应标记已发布').toHaveText('已发布');

  // 预期 3：独立事实——上传前先查询同一精确版本、没有第二次上传、运行与 npm 一步落盘为成功
  assert.equal(f_calls('publish').length, publishesBefore, 'SC-04：仓库已有该版本时重试不得再次上传');
  const views = f_calls('view').slice(viewsBefore);
  assert.ok(views.length >= 1, 'SC-04：重试上传前应先向仓库查询');
  assert.ok(views.some((c) => c.args.includes('release-demo@1.2.3')), 'SC-04：重试查询必须绑定确认过的精确版本');
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'succeeded', 'SC-04：重试收口后运行应置为发布成功');
  const npmStep = (run.steps || []).find((s) => s.key === 'npm');
  assert.equal(npmStep?.status, 'done', 'SC-04：npm 一步应标记完成');
  assert.match(String(npmStep?.detail || ''), /仓库已有该版本/, 'SC-04：npm 一步应说明仓库已有该版本');
  assert.deepEqual(f.remote.pushes.map((p) => p.branch), ['main', 'dev'], 'SC-04：已成功步骤不重做（推送恰好 main、dev 各一次）');
  assert.ok(f_status(f).release?.confirmedAt, 'SC-04：版本计划应保持已发布落盘');
});

/**
 * 场景：两步验证面板形态下点「重试」打开确认弹窗——查询入口由弹窗独占、不在面板重复渲染
 *（EXPECT-03 互斥）；取消确认回到面板形态后两个兜底入口恢复、运行状态不变。
 * 输入：【文件】release-demo@1.2.3 及模拟仓库；【界面】发布确认后规范 EOTP 失败（面板出现），
 * 点面板下方「重试」→ 确认弹窗出现后点「取消」（#bldRelCancel，确认弹窗阶段的取消按钮）取消。
 * 预期：弹窗打开期间页面无「查询版本」入口（弹窗独占）；取消后面板形态同时恢复「重试」与
 * 「查询版本」；运行保持失败、otpRequired 标记不变、无新上传，版本计划保持已发布。
 * 单号：BUG-20261215-011（EXPECT-02 / EXPECT-03）
 */
test('SC-05 重试弹窗独占查询入口且取消后面板形态入口恢复', async function testOtpPanelRetryCancelReturnsEntriesAndExclusiveQuery(t) {
  // 输入：发布被规范 EOTP 拒绝（面板呈现，仓库未实际收到版本）
  const { f, publishes } = await f_openOtpPanel(t, { receive: false });
  await f_assertPanelBaseline(f, publishes, 'SC-05');

  // 预期 1：面板形态应提供重试入口（实现前红灯：入口缺失）
  assert.equal(await f.page.locator('[data-rel-retry-publish]').count(), 1, 'SC-05：面板形态应提供重试入口');

  // 输入：点「重试」打开确认弹窗
  await f.page.locator('[data-rel-retry-publish]').click();
  await f.page.getByRole('button', { name: '确认发布', exact: true }).waitFor();

  // 预期 2：确认弹窗开着时查询入口由弹窗独占，面板不重复渲染「查询版本」（EXPECT-03 互斥）
  assert.equal(await f.page.locator('[data-rel-query]').count(), 0, 'SC-05：确认弹窗打开期间不得重复渲染查询入口');

  // 输入：点「取消」取消确认（确认弹窗阶段的取消按钮是 #bldRelCancel；#bldRelBack 只在
  // 检查未通过 / 发布失败阶段渲染——2026-12-15 开发实测反馈后修正）
  await f.page.locator('#bldRelCancel').click();
  await f_waitSettled(f, 'SC-05：取消确认后弹窗应关闭');

  // 预期 3：取消后面板形态恢复「重试」与「查询版本」两个兜底入口（实现前红灯：入口缺失）
  assert.equal(await f.page.locator('[data-rel-otp-panel]').count(), 1, 'SC-05：取消后面板应保留');
  assert.equal(await f.page.locator('[data-rel-retry-publish]').count(), 1, 'SC-05：取消后应恢复重试入口');
  assert.equal(await f.page.locator('[data-rel-query]').count(), 1, 'SC-05：取消后应恢复查询版本入口');

  // 预期 4：独立事实——取消确认不改状态：运行保持失败、标记不变、无新上传、版本计划保持已发布
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'failed', 'SC-05：取消确认后运行应保持失败');
  assert.equal(run.steps.find((s) => s.key === 'npm').otpRequired, true, 'SC-05：otpRequired 标记应保持');
  assert.equal(publishes(), 1, 'SC-05：取消确认不得产生上传');
  assert.ok(f_status(f).release?.confirmedAt, 'SC-05：版本计划应保持已发布落盘');
});
