// REQ-20261201-010 发布动作顺序（main 全量测试 → 推送 main → 推送 dev → 置为已发布 → 发 npm）
// 浏览器黑盒用例：真实页面 + 生产前后端，经 lite 链驱动；远端 Git 用 scripts/tests/lib/publish-remote.mjs
// 在「git 命令」环境边界上模拟（内存 Git 没有传输能力；见 i_installPublishRemote）。覆盖面：动作顺序与远端结果、远端
// 有新提交时拒绝、推送结果不明先查远端、没有 origin、重试只做失败及之后的动作、npm 未配置
// 显示已跳过、main 全量测试失败后全部停止、置为已发布后上传 npm（成功 / 失败保留已发布并可只重发
// npm / 结果不明先查仓库）。用例注释格式：用例上方一行「场景」；语句中
// 「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };
// 步骤键与界面 data-rel-step 一一对应
const f_registry = 'https://registry.example.test/';
// REQ-20261212-005：main 全量测试之后新增「写回版本号并提交」（writeback）「打包」（pack）两步；
// 项目没有 package.json 时两步与 npm 一样按已跳过展示，有 package.json 时照常执行。
const f_STEPS = ['main-test', 'writeback', 'pack', 'push-main', 'push-dev', 'released', 'npm'];

// 远端模拟（环境边界）：见 scripts/tests/lib/publish-remote.mjs——内存 Git 没有传输能力，挂不了
// 真正的本地裸仓库，所以用「git 命令」边界上的极简远端代替（i_createPublishRemote 建句柄、
// i_installPublishRemote 挂钩子并返回清理函数；挂钩子必须放在 openBoard 的 setup 里）。
// 装配「已合并版本 + 九份已审核文档 + main/dev 同指向一个提交」并进入发布步骤；
// options.remote 透传给远端模拟；options.testScript 时在 main 上提交带 test 脚本的 package.json；
// options.npm 时提交配置了 publishConfig.registry 的 package.json（启用 npm 发布）。
async function f_openPublish(t, options = {}) {
  let remote;
  let heads = {};
  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    if (options.testScript || options.npm) fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'publish-demo', version: '1.2.3', ...(options.testScript ? { scripts: { test: 'node --test' } } : {}), ...(options.npm ? { publishConfig: { registry: f_registry } } : {}) }));
  }, async setup(env) {
    remote = i_createPublishRemote(options.remote);
    t.after(i_installPublishRemote(remote));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');
    const tracked = options.testScript || options.npm ? [...f_names, 'package.json'] : f_names;
    assert.equal(env.git.i_run(['add', '--', ...tracked]).status, 0, '发布文档应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '发布文档应实际提交');
    const hash = env.git.i_log()[0].hash;
    heads = { main: hash, dev: hash };
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '发布夹具应在 dev 分支');
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]'), "检查当前操作结果：f.page.locator('[data-rel-publish]')").toBeVisible();
  f.remote = remote;
  f.heads = heads;
  return f;
}

// 等发布动作结束的就绪信号：执行弹窗关闭，结果改在发布页签显示
function f_waitSettled(f, label) {
  return expect(f.page.locator('#bldPublishWrap'), label).toHaveCount(0);
}

// 检查 → 等待二次确认 → 确认发布（真实入口）→ 等发布动作结束
async function f_checkAndConfirm(f) {
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo'), "检查当前操作结果：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f, "检查当前操作结果：f.page.locator('#bldPublishWrap')");
}

// 等发布动作结束：执行弹窗关闭，结果改在发布页签显示（f_waitSettled）；npm 一步失败时如果实现
// 仍把失败留在弹窗里，这里等到弹窗出现失败字样即可，由调用方的断言判定弹窗应当已关闭
async function f_waitNpmOutcome(f, label) {
  const dialog = f.page.locator('#bldPublishWrap');
  await Promise.race([f_waitSettled(f, label), dialog.getByText(/失败|待核对/).first().waitFor()]);
}

// 失败后点「重试」：重新检查并再次确认 → 等发布动作结束
async function f_retry(f) {
  await f.page.locator('[data-rel-retry-publish]').click();
  await expect(f.page.locator('#bldRelGo'), "检查当前操作结果：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await f_waitSettled(f, "检查当前操作结果：f.page.locator('#bldPublishWrap')");
}

// 读发布页签里步骤清单的状态（键 → 状态）
async function f_stepStatuses(f) {
  const rows = f.page.locator('[data-rel-ver] li[data-rel-step]');
  await expect(rows, "检查当前操作结果：f.page.locator('[data-rel-ver] li[data-rel-step]')").toHaveCount(f_STEPS.length);
  return Object.fromEntries(await rows.evaluateAll(list => list.map(li => [li.dataset.relStep, li.dataset.status])));
}

// 等发布页签出现失败提示（就绪信号）并返回其文字，断言由用例自己写
async function f_failureReason(f, label) {
  const alert = f.page.locator('[data-rel-ver] [role="alert"]');
  await expect(alert, label).toBeVisible();
  return alert.textContent();
}

const f_versionRecord = (f) => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
const f_pushedBranches = (f) => f.remote.pushes.map(p => p.branch);

/** 场景：确认发布后按顺序推送 main、dev 到 origin（不强制），远端指向与本地一致，然后版本才置为已发布；项目未配置 test 脚本与 npm 时两步显示已跳过；不触发官网构建。单号 REQ-20261201-010。 */
test('SC-01 发布按顺序推送 main 和 dev 后才置为已发布', async function testPushOrderThenReleased(t) {
  // 输入：已合并版本，远端 origin 可访问
  const f = await f_openPublish(t);
  // 输入：检查并确认发布
  await f_checkAndConfirm(f);
  // 预期 1：发布完成，主按钮显示「已发布」
  await expect(f.page.locator('[data-rel-publish]'), "SC-01 发布按顺序推送 main 和 dev 后才置为已发布：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  // 预期 2：先推 main 再推 dev，各一次，均不强制
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev'], '推送顺序应为 main 后 dev 且各一次');
  assert.equal(f.remote.pushes.some(p => p.forced), false, '推送不得带强制参数');
  // 预期 3：远端 main / dev 指向本地各自的提交
  assert.equal(f.remote.refs.main, f.heads.main, '远端 main 应为本地 main 提交');
  assert.equal(f.remote.refs.dev, f.heads.dev, '远端 dev 应为本地 dev 提交');
  // 预期 4：版本记录已置为已发布
  assert.ok(f_versionRecord(f).release?.confirmedAt, '推送成功后版本记录应有发布确认');
  // 预期 5：步骤清单逐项状态——未配置 test 脚本、没有 package.json（写回并提交、打包）与未配置 npm 的步骤已跳过，其余成功
  const keys = f.page.locator('[data-rel-ver] li[data-rel-step]');
  await keys.first().waitFor({ state: 'visible' });
  assert.deepEqual(await keys.evaluateAll(list => list.map(li => li.dataset.relStep)), f_STEPS, '动作清单应按顺序显示七步（含写回并提交、打包）');
  assert.deepEqual(await f_stepStatuses(f), { 'main-test': 'skipped', writeback: 'skipped', pack: 'skipped', 'push-main': 'done', 'push-dev': 'done', released: 'done', npm: 'skipped' }, '步骤状态应逐项反映实际结果');
  // 预期 6：全程不触发官网构建类请求
  assert.equal(f.environment.http.requests.filter(r => /site|homepage/.test(r.path) && r.method === 'POST').length, 0, '发布不触发官网构建类请求');
});

/** 场景：远端 main 有本地没有的提交时推送被拒绝，不推 dev、版本保持未发布、显示原因；解决后重试，从推送 main 继续到发布完成。单号 REQ-20261201-010。 */
test('SC-02 远端 main 有新提交时拒绝推送并可重试', async function testRemoteMainDivergedRejectsThenRetry(t) {
  // 输入：远端 main 有本地没有的提交
  const f = await f_openPublish(t, { remote: { diverged: ['main'] } });
  await f_checkAndConfirm(f);
  // 预期 1：版本保持未发布，且只尝试了推送 main，没有推 dev
  assert.equal(f_versionRecord(f).release, undefined, '推送被拒时版本不得置为已发布');
  assert.deepEqual(f_pushedBranches(f), ['main'], 'main 被拒后不得推送 dev');
  // 预期 2：发布页签显示远端拒绝的原因
  assert.match(await f_failureReason(f, "SC-02 远端 main 有新提交时拒绝推送并可重试：f.page.locator('[data-rel-ver] [role=\"alert\"]')"), /fetch first/, '推送被拒时应显示远端拒绝的原因');
  assert.deepEqual(await f_stepStatuses(f), { 'main-test': 'skipped', writeback: 'skipped', pack: 'skipped', 'push-main': 'failed', 'push-dev': 'pending', released: 'pending', npm: 'skipped' }, '失败步骤之后的步骤应未执行');
  // 输入：解决远端分歧后重试（重新检查并确认）
  f.remote.diverged.clear();
  f.remote.refs.main = f.heads.main;
  await f_retry(f);
  // 预期 3：重试从失败的推送 main 继续，再到 dev 与置为已发布
  await expect(f.page.locator('[data-rel-publish]'), "SC-02 远端 main 有新提交时拒绝推送并可重试：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.deepEqual(f_pushedBranches(f), ['main', 'main', 'dev'], '重试应重做失败的推送 main，再做 dev');
  assert.ok(f_versionRecord(f).release?.confirmedAt, '重试成功后版本记录应有发布确认');
});

/** 场景：推送 main 成功、推送 dev 被拒后重试，只重推 dev，不再推 main，然后置为已发布。单号 REQ-20261201-010。 */
test('SC-03 推送 dev 失败后重试不重复推送 main', async function testRetryDoesNotRepushSucceededMain(t) {
  // 输入：远端 dev 有本地没有的提交
  const f = await f_openPublish(t, { remote: { diverged: ['dev'] } });
  await f_checkAndConfirm(f);
  // 预期 1：main 已推成功，版本仍未发布
  assert.equal(f_versionRecord(f).release, undefined, 'dev 未推上时版本不得置为已发布');
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev'], 'main 成功后才尝试 dev');
  // 预期 1b：发布页签显示远端拒绝的原因
  assert.match(await f_failureReason(f, "SC-03 推送 dev 失败后重试不重复推送 main：f.page.locator('[data-rel-ver] [role=\"alert\"]')"), /fetch first/, '推送被拒时应显示远端拒绝的原因');
  // 输入：解决后重试
  f.remote.diverged.clear();
  f.remote.refs.dev = f.heads.dev;
  await f_retry(f);
  // 预期 2：只重推 dev，main 不再推送
  await expect(f.page.locator('[data-rel-publish]'), "SC-03 推送 dev 失败后重试不重复推送 main：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev', 'dev'], '重试只重做失败的 dev');
  assert.ok(f_versionRecord(f).release?.confirmedAt, '重试成功后版本记录应有发布确认');
});

/** 场景：项目没有 origin 远端时发布失败并说明原因，版本保持未发布。单号 REQ-20261201-010。 */
test('SC-04 没有 origin 远端时发布失败并说明', async function testMissingOriginFails(t) {
  // 输入：项目未配置 origin
  const f = await f_openPublish(t, { remote: { configured: false } });
  await f_checkAndConfirm(f);
  // 预期 1：版本未发布，没有任何推送成功
  assert.equal(f_versionRecord(f).release, undefined, '没有远端时版本不得置为已发布');
  assert.equal(f.remote.pushes.some(p => p.ok), false, '没有远端时不应有成功的推送');
  // 预期 2：失败原因提到 origin
  assert.match(await f_failureReason(f, "SC-04 没有 origin 远端时发布失败并说明：f.page.locator('[data-rel-ver] [role=\"alert\"]')"), /origin/, '没有 origin 时原因应提到 origin');
});

/** 场景：推送 main 结果不明（超时）但远端其实已有同一提交——先查远端，确认后不重推，继续推 dev 并置为已发布。单号 REQ-20261201-010。 */
test('SC-05 推送结果不明时先查远端且不重复推送', async function testUnknownPushResultIsCheckedAgainstRemote(t) {
  // 输入：推送 main 超时，但远端 main 已经是本地提交
  const f = await f_openPublish(t);
  f.remote.unknown.add('main');
  f.remote.refs.main = f.heads.main;
  await f_checkAndConfirm(f);
  // 预期 1：发布完成，main 只推了一次
  await expect(f.page.locator('[data-rel-publish]'), "SC-05 推送结果不明时先查远端且不重复推送：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev'], '远端已有时不得重推 main');
  // 预期 2：确实查询过远端
  assert.ok(f.remote.queries.length >= 1, '结果不明时应先查询远端');
  assert.ok(f_versionRecord(f).release?.confirmedAt, '确认远端已有后应继续发布');
});

/** 场景：推送 main 结果不明且远端没有该提交——重新推送成功后继续发布。单号 REQ-20261201-010。 */
test('SC-06 结果不明且远端没有时重新推送', async function testUnknownPushResultNotOnRemoteIsRetried(t) {
  // 输入：第一次推送 main 超时，远端没有该提交
  const f = await f_openPublish(t, { remote: { unknown: ['main'] } });
  await f_checkAndConfirm(f);
  // 预期 1：重新推送 main 后继续 dev，发布完成
  await expect(f.page.locator('[data-rel-publish]'), "SC-06 结果不明且远端没有时重新推送：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.deepEqual(f_pushedBranches(f), ['main', 'main', 'dev'], '远端没有时应重推 main 再推 dev');
  assert.equal(f.remote.refs.main, f.heads.main, '重推后远端 main 应为本地提交');
});

/** 场景：推送 main 结果不明且远端也查不到——发布失败并说明结果待核对，版本保持未发布，不推 dev；远端恢复后重试完成。单号 REQ-20261201-010。 */
test('SC-07 结果不明且远端查不到时失败待核对', async function testUnknownPushResultUnverifiableFails(t) {
  // 输入：推送 main 超时且远端查询失败
  const f = await f_openPublish(t, { remote: { unknown: ['main'], lsRemoteUnavailable: true } });
  await f_checkAndConfirm(f);
  // 预期 1：版本未发布，结果不明时没有推 dev
  assert.equal(f_versionRecord(f).release, undefined, '结果不明时版本不得置为已发布');
  assert.deepEqual(f_pushedBranches(f), ['main'], '结果不明时不得继续推 dev');
  // 预期 1b：失败原因说明结果待核对
  assert.match(await f_failureReason(f, "SC-07 结果不明且远端查不到时失败待核对：f.page.locator('[data-rel-ver] [role=\"alert\"]')"), /待核对/, '结果查不到时应说明待核对');
  // 输入：远端恢复可查询后重试
  f.remote.lsRemoteUnavailable = false;
  await f_retry(f);
  // 预期 2：重试先查远端（远端没有）再推送，最终发布完成
  await expect(f.page.locator('[data-rel-publish]'), "SC-07 结果不明且远端查不到时失败待核对：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.deepEqual(f_pushedBranches(f), ['main', 'main', 'dev'], '重试应重推 main 再推 dev');
});

/** 场景：main 全量测试失败时发布停止——不推送、版本保持未发布，显示失败原因。单号 REQ-20261201-010。 */
test('SC-08 main 全量测试失败后不推送', async function testMainTestFailureStopsPublish(t) {
  // 输入：项目配置了 test 脚本；npm / node 跑测试一律失败
  const f = await f_openPublish(t, { testScript: true });
  t.after(() => mgr.command('npm').t_onRun(null));
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('npm').t_onRun(call => (call.argv.includes('test') ? { status: 1, stdout: '', stderr: 'not ok 1 - 示例用例' } : undefined));
  mgr.command('node').t_onRun(call => (call.argv.includes('--test') ? { status: 1, stdout: '', stderr: 'not ok 1 - 示例用例' } : undefined));
  await f_checkAndConfirm(f);
  // 预期 1：版本未发布，没有任何推送
  assert.equal(f_versionRecord(f).release, undefined, '测试失败时版本不得置为已发布');
  assert.deepEqual(f_pushedBranches(f), [], '测试失败后不得推送');
  // 预期 1b：发布失败并显示测试失败
  assert.match(await f_failureReason(f, "SC-08 main 全量测试失败后不推送：f.page.locator('[data-rel-ver] [role=\"alert\"]')"), /示例用例/, '测试失败时应显示失败用例');
  // 预期 1c（REQ-20261212-005）：动作清单七步里，写回并提交、打包排在 main 全量测试之后且都未开始
  const keys = f.page.locator('[data-rel-ver] li[data-rel-step]');
  await keys.first().waitFor({ state: 'visible' });
  assert.deepEqual(await keys.evaluateAll(list => list.map(li => li.dataset.relStep)), f_STEPS, '测试失败后动作清单应显示七步（含写回并提交、打包）');
  assert.deepEqual(await f_stepStatuses(f), { 'main-test': 'failed', writeback: 'pending', pack: 'pending', 'push-main': 'pending', 'push-dev': 'pending', released: 'pending', npm: 'skipped' }, '测试失败后其余步骤应未执行');
});

/** 场景：main 全量测试失败且有多个失败用例时，失败原因用「、」连接逐个列出全部失败用例名（BUG-20261203-010
 * EXPECT-01：只报数量无法另单追踪）。单号 BUG-20261203-010。 */
test('SC-15 全量测试失败原因逐个列出多个失败用例名', async function testMultipleFailureNamesListed(t) {
  // 输入：项目配置了 test 脚本；npm / node 跑测试一律失败，TAP 输出含三条 not ok
  const stderr = 'not ok 1 - 示例用例甲\nnot ok 2 - 示例用例乙\nnot ok 3 - 示例用例丙\n# fail 3\n';
  const f = await f_openPublish(t, { testScript: true });
  t.after(() => mgr.command('npm').t_onRun(null));
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('npm').t_onRun(call => (call.argv.includes('test') ? { status: 1, stdout: '', stderr } : undefined));
  mgr.command('node').t_onRun(call => (call.argv.includes('--test') ? { status: 1, stdout: '', stderr } : undefined));
  await f_checkAndConfirm(f);
  // 预期 1：版本未发布，没有任何推送
  assert.equal(f_versionRecord(f).release, undefined, '测试失败时版本不得置为已发布');
  assert.deepEqual(f_pushedBranches(f), [], '测试失败后不得推送');
  // 预期 2：失败原因逐个列出三个用例名，用「、」连接
  assert.match(await f_failureReason(f, "SC-15 全量测试失败原因逐个列出多个失败用例名：f.page.locator('[data-rel-ver] [role=\"alert\"]')"), /示例用例甲、示例用例乙、示例用例丙/, '多个失败用例名应逐个列出并用「、」连接');
  // 预期 3：main-test 失败，其余步骤未执行
  assert.deepEqual(await f_stepStatuses(f), { 'main-test': 'failed', writeback: 'pending', pack: 'pending', 'push-main': 'pending', 'push-dev': 'pending', released: 'pending', npm: 'skipped' }, '测试失败后其余步骤应未执行');
});

/** 场景：main 全量测试失败且失败用例超过 5 个时，失败原因列出前 5 个用例名并以「等 N 个」收尾（不无限刷屏，
 * 但仍可另单追踪）。单号 BUG-20261203-010。 */
test('SC-16 失败用例超过 5 个时列前 5 个并以等 N 个收尾', async function testFailureNamesTruncatedAfterFive(t) {
  // 输入：六条 not ok 失败
  const names = ['用例一', '用例二', '用例三', '用例四', '用例五', '用例六'];
  const stderr = `${names.map((name, index) => `not ok ${index + 1} - ${name}`).join('\n')}\n# fail 6\n`;
  const f = await f_openPublish(t, { testScript: true });
  t.after(() => mgr.command('npm').t_onRun(null));
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('npm').t_onRun(call => (call.argv.includes('test') ? { status: 1, stdout: '', stderr } : undefined));
  mgr.command('node').t_onRun(call => (call.argv.includes('--test') ? { status: 1, stdout: '', stderr } : undefined));
  await f_checkAndConfirm(f);
  // 预期 1：版本未发布，没有任何推送
  assert.equal(f_versionRecord(f).release, undefined, '测试失败时版本不得置为已发布');
  assert.deepEqual(f_pushedBranches(f), [], '测试失败后不得推送');
  // 预期 2：失败原因列前 5 个用例名并以「等 6 个」收尾；第 6 个不再逐个列出
  const reason = await f_failureReason(f, "SC-16 失败用例超过 5 个时列前 5 个并以等 N 个收尾：f.page.locator('[data-rel-ver] [role=\"alert\"]')");
  assert.match(reason, /用例一、用例二、用例三、用例四、用例五 等 6 个/, '超过 5 个时应列前 5 个并以等 N 个收尾');
  assert.doesNotMatch(reason, /用例六/, '超出收尾数量的用例名不逐个列出');
});

/** 场景：main 全量测试失败但输出没有可解析的失败用例清单（如 npm 启动即崩溃）时，失败原因回退为
 * npm 错误摘要——仍不得只报数量而不给任何线索。单号 BUG-20261203-010。 */
test('SC-17 无可解析失败清单时回退 npm 错误摘要', async function testFailureWithoutListFallsBackToNpmReason(t) {
  // 输入：npm test 失败但 stderr 没有 not ok 行
  const stderr = 'npm error Lifecycle script `test` failed.\nnpm error errno 1';
  const f = await f_openPublish(t, { testScript: true });
  t.after(() => mgr.command('npm').t_onRun(null));
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('npm').t_onRun(call => (call.argv.includes('test') ? { status: 1, stdout: '', stderr } : undefined));
  mgr.command('node').t_onRun(call => (call.argv.includes('--test') ? { status: 1, stdout: '', stderr } : undefined));
  await f_checkAndConfirm(f);
  // 预期 1：版本未发布，没有任何推送
  assert.equal(f_versionRecord(f).release, undefined, '测试失败时版本不得置为已发布');
  assert.deepEqual(f_pushedBranches(f), [], '测试失败后不得推送');
  // 预期 2：失败原因不含「0 个用例」式空数量，回退带上 npm 错误摘要原文
  const reason = await f_failureReason(f, "SC-17 无可解析失败清单时回退 npm 错误摘要：f.page.locator('[data-rel-ver] [role=\"alert\"]')");
  assert.match(reason, /errno 1/, '无失败清单时失败原因应回退为 npm 错误摘要');
  assert.doesNotMatch(reason, /0 个用例/, '无失败清单时不得显示臆造的 0 个用例数量');
});

// npm 命令账本：command 为 publish / view 的调用
const f_npmCalls = (command) => liteChildProcess.t_calls().filter(call => call.command === 'npm' && call.args[0] === command);

/** 场景：配置了 npm 的项目，推送 main、dev 成功并把版本置为已发布之后才上传 npm；上传成功时 npm 一步显示成功。单号 REQ-20261201-010。 */
test('SC-09 置为已发布后才上传 npm', async function testNpmUploadHappensAfterReleased(t) {
  // 输入：已合并版本，配置了 npm 仓库；记录每次 npm 上传时版本是否已置为已发布
  const releasedAtUpload = [];
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun((call) => { if (call.argv[0] === 'publish') releasedAtUpload.push(!!f_versionRecord(f).release?.confirmedAt); return undefined; });
  const f = await f_openPublish(t, { npm: true });
  await f_checkAndConfirm(f);
  // 预期 1：推送 main、dev 各一次且在 npm 之前已完成
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev'], 'npm 上传前应已推送 main 与 dev');
  // 预期 2：恰好一次上传，且上传时版本已经是「已发布」
  assert.equal(f_npmCalls('publish').length, 1, '确认后恰好一次 npm 上传');
  assert.deepEqual(releasedAtUpload, [true], 'npm 上传时版本必须已置为已发布');
  // 预期 3：上传成功后 npm 一步显示成功，主按钮为「已发布」
  assert.deepEqual(await f_stepStatuses(f), { 'main-test': 'skipped', writeback: 'done', pack: 'done', 'push-main': 'done', 'push-dev': 'done', released: 'done', npm: 'done' }, 'npm 成功时各步状态');
  await expect(f.page.locator('[data-rel-publish]'), "SC-09 置为已发布后才上传 npm：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
});

/** 场景：npm 仓库拒绝上传时，版本保持「已发布」，发布页签显示上传失败与「重试」；重试只再上传 npm，不再推送、不重复置为已发布。单号 REQ-20261201-010。 */
test('SC-10 npm 上传失败保留已发布且重试只发 npm', async function testNpmRejectKeepsReleasedAndRetryOnlyNpm(t) {
  // 输入：配置了 npm；仓库第一次拒绝、第二次接受
  let attempts = 0;
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun((call) => { if (call.argv[0] !== 'publish') return undefined; attempts += 1; return attempts === 1 ? { status: 1, stdout: '', stderr: 'E403 仓库拒绝上传' } : undefined; });
  const f = await f_openPublish(t, { npm: true });
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo'), "SC-10 npm 上传失败保留已发布且重试只发 npm：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await f_waitNpmOutcome(f, "SC-10 npm 上传失败保留已发布且重试只发 npm：f.page.locator('#bldPublishWrap')");
  // 预期 1：版本保持已发布，推送已完成
  assert.ok(f_versionRecord(f).release?.confirmedAt, 'npm 失败不得回退已发布');
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev'], 'npm 失败前 main 与 dev 应已推送');
  // 预期 2：发布页签显示上传失败原因，主按钮仍为「已发布」且不可再点
  assert.equal(await f.page.locator('#bldPublishWrap').count(), 0, 'npm 失败后弹窗应关闭，结果在发布页签显示');
  assert.match(await f_failureReason(f, "SC-10 npm 上传失败保留已发布且重试只发 npm：f.page.locator('[data-rel-ver] [role=\"alert\"]')"), /仓库拒绝上传/, 'npm 失败应显示原因');
  await expect(f.page.locator('[data-rel-publish]'), "SC-10 npm 上传失败保留已发布且重试只发 npm：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.deepEqual(await f_stepStatuses(f), { 'main-test': 'skipped', writeback: 'done', pack: 'done', 'push-main': 'done', 'push-dev': 'done', released: 'done', npm: 'failed' }, '只有 npm 一步失败');
  // 输入：点「重试」并再次确认
  await f_retry(f);
  // 预期 3：只再上传 npm，没有再推送，发布完成
  await expect(f.page.locator('[data-rel-publish]'), "SC-10 npm 上传失败保留已发布且重试只发 npm：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.equal(f_npmCalls('publish').length, 2, '重试应只再上传一次 npm');
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev'], '重试不得重复推送');
  assert.equal(await f_stepStatuses(f).then(x => x.npm), 'done', '重试后 npm 一步应成功');
});

/** 场景：项目配置了 test 脚本且 main 全量测试通过时，「main 全量测试」一步显示成功（不是已跳过），随后按顺序推送 main、dev 并置为已发布。单号 REQ-20261201-010。 */
test('SC-12 main 全量测试通过后继续发布', async function testMainTestPassContinuesPublish(t) {
  // 输入：项目配置了 test 脚本；npm test 一律通过
  const f = await f_openPublish(t, { testScript: true });
  t.after(() => mgr.command('npm').t_onRun(null));
  t.after(() => mgr.command('node').t_onRun(null));
  const testRuns = [];
  mgr.command('npm').t_onRun(call => { if (call.argv.includes('test')) { testRuns.push([...call.argv]); return { status: 0, stdout: '# pass 12\n# fail 0', stderr: '' }; } return undefined; });
  mgr.command('node').t_onRun(call => (call.argv.includes('--test') ? { status: 0, stdout: 'ok 1 - 示例用例', stderr: '' } : undefined));
  await f_checkAndConfirm(f);
  // 预期 1：main 全量测试实际执行过
  assert.ok(testRuns.length >= 1, '配置了 test 脚本时应实际执行 main 全量测试');
  // 预期 2：发布完成，main、dev 各推送一次
  await expect(f.page.locator('[data-rel-publish]'), "SC-12 main 全量测试通过后继续发布：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev'], '测试通过后应依次推送 main 与 dev');
  // 预期 3：main 全量测试一步显示成功而不是已跳过
  assert.deepEqual(await f_stepStatuses(f), { 'main-test': 'done', writeback: 'done', pack: 'done', 'push-main': 'done', 'push-dev': 'done', released: 'done', npm: 'skipped' }, '测试通过时 main 全量测试一步应显示成功');
  // 预期 4：版本置为已发布
  assert.ok(f_versionRecord(f).release?.confirmedAt, '测试通过后版本应置为已发布');
});

/** 场景：推送 dev 结果不明（超时）但远端 dev 已是本地提交——先查远端，确认后不重推 dev，继续置为已发布。单号 REQ-20261201-010。 */
test('SC-13 推送 dev 结果不明先查远端且不重复推送', async function testUnknownDevPushResultCheckedAgainstRemote(t) {
  // 输入：推送 dev 超时，但远端 dev 已经是本地提交
  const f = await f_openPublish(t);
  f.remote.unknown.add('dev');
  f.remote.refs.dev = f.heads.dev;
  await f_checkAndConfirm(f);
  // 预期 1：发布完成，dev 只推了一次
  await expect(f.page.locator('[data-rel-publish]'), "SC-13 推送 dev 结果不明先查远端且不重复推送：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev'], '远端 dev 已有本地提交时不得重推 dev');
  // 预期 2：确实查询过远端
  assert.ok(f.remote.queries.length >= 1, '结果不明时应先查询远端');
  assert.equal(f.remote.refs.dev, f.heads.dev, '远端 dev 应保持本地提交');
  assert.ok(f_versionRecord(f).release?.confirmedAt, '确认远端已有后应继续发布');
});

/** 场景：推送 dev 结果不明（超时）且远端没有该提交——重新推送 dev 一次成功后继续发布。单号 REQ-20261201-010。 */
test('SC-14 推送 dev 结果不明且远端没有时重新推送', async function testUnknownDevPushResultNotOnRemoteIsRetried(t) {
  // 输入：第一次推送 dev 超时，远端没有该提交
  const f = await f_openPublish(t, { remote: { unknown: ['dev'] } });
  await f_checkAndConfirm(f);
  // 预期 1：重推 dev 后发布完成
  await expect(f.page.locator('[data-rel-publish]'), "SC-14 推送 dev 结果不明且远端没有时重新推送：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev', 'dev'], '远端没有时应重推 dev 再置为已发布');
  assert.equal(f.remote.refs.dev, f.heads.dev, '重推后远端 dev 应为本地提交');
});

/** 场景：npm 上传结果不明、仓库也查不到时显示「待核对」，版本保持已发布，不重复上传；再次查询确认仓库没有该版本后，重试只重发 npm，不推送。单号 REQ-20261201-010。 */
test('SC-11 npm 结果不明先查仓库再重试只发 npm', async function testNpmUnknownResultQueriesRegistryThenRetryNpmOnly(t) {
  // 输入：上传超时；第一次查询失败，第二次查询确认仓库没有该版本；第二次上传成功
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  let uploads = 0;
  let views = 0;
  npm.t_onRun((call) => {
    if (call.argv[0] === 'publish') { uploads += 1; return uploads === 1 ? { status: 1, stdout: '', stderr: 'ETIMEDOUT' } : undefined; }
    if (call.argv[0] === 'view') { views += 1; return views === 1 ? { status: 1, stdout: '', stderr: 'EAI_AGAIN 仓库暂不可用' } : { status: 1, stdout: '', stderr: 'E404 Not Found' }; }
    return undefined;
  });
  const f = await f_openPublish(t, { npm: true });
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo'), "SC-11 npm 结果不明先查仓库再重试只发 npm：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await f_waitNpmOutcome(f, "SC-11 npm 结果不明先查仓库再重试只发 npm：f.page.locator('#bldPublishWrap')");
  // 预期 1：待核对、不重复上传，版本保持已发布
  assert.equal(await f.page.locator('#bldPublishWrap').count(), 0, 'npm 结果不明时弹窗应关闭，结果在发布页签显示');
  assert.match(await f_failureReason(f, "SC-11 npm 结果不明先查仓库再重试只发 npm：f.page.locator('[data-rel-ver] [role=\"alert\"]')"), /待核对/, '结果不明应显示待核对');
  assert.equal(f_npmCalls('publish').length, 1, '结果不明时不得重复上传');
  assert.ok(f_versionRecord(f).release?.confirmedAt, '结果不明时版本仍保持已发布');
  // 输入：点「查询版本」，仓库确认没有该版本
  await f.page.locator('[data-rel-query]').click();
  await expect(f.page.locator('[data-rel-retry-publish]'), "SC-11 npm 结果不明先查仓库再重试只发 npm：f.page.locator('[data-rel-retry-publish]')").toBeVisible();
  // 预期 2：查询本身不上传；确认没有后才允许重试
  assert.equal(f_npmCalls('publish').length, 1, '查询不得触发上传');
  // 输入：重试并再次确认
  await f_retry(f);
  // 预期 3：只重发 npm，不推送
  await expect(f.page.locator('[data-rel-publish]'), "SC-11 npm 结果不明先查仓库再重试只发 npm：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.equal(f_npmCalls('publish').length, 2, '重试应只再上传一次 npm');
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev'], '重试不得重复推送');
});
