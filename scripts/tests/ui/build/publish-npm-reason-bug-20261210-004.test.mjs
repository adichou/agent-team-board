// BUG-20261210-004 发布失败提示截断：npm publish 失败的真实报错排在 stderr 末尾（前面是
// Tarball Contents 文件清单），失败原因必须以末尾报错为准、不得取开头清单；发布运行记录保留
// 原始输出；「明确拒绝 / 结果不明」判定不因提取方式变化失效；git 推送失败提示一并取末尾报错
//（README 预期行为 EXPECT-01 ~ EXPECT-04）。
// 浏览器黑盒用例：真实页面 + 生产前后端（atb serve）；npm / git 命令在 litenvi 命令边界注入
// 长输出失败回包（环境边界打桩，不 Mock 业务函数）。观察面：发布页签失败提示
//（[data-rel-ver] [role="alert"]）、npm 命令账本（liteChildProcess.t_calls）、发布运行记录
// run.json 与版本计划落账（内存卷）。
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
const f_runsRoot = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };

// npm publish 失败 stderr 的开头清单（约 1800 字符，超出现 f_npmExec 的 1000 字符头部窗口，
// 真实报错全部落在窗口之外——BUG-20261210-004 根因现场）
const f_noticeLines = (count) => [...Array(count).keys()].map(n => `npm notice ${n + 1}.9kB scripts/lib/module-${n + 1}.mjs`);
const f_listHead = ['npm notice Tarball Contents', ...f_noticeLines(40), 'npm notice Tarball Details', 'npm notice total files: 40'];

const f_eotpErrorLine = 'npm error 401 This operation requires a one-time password from your authenticator.';
const f_eotpStderr = [...f_listHead,
  'npm error code EOTP',
  f_eotpErrorLine,
  'npm error A complete log of this run can be found in: /home/demo/.npm/_logs/2026-12-10T14_11_38_034Z-debug-0.log',
].join('\n');

// SC-02：报错说明行本身超长（超过现有 300 字符摘要上限），提示须在末尾截断并以「…」标注
const f_eauthDetail = 'the registry rejected the tarball upload because this account must confirm the operation with a one-time password from the linked authenticator device; supply the current code with --otp or verify identity interactively, then retry the publish before the session token expires and the upload window for this release candidate closes';
const f_eauthStderr = [...f_listHead, 'npm error code EAUTH', `npm error 401 ${f_eauthDetail}`].join('\n');

// SC-03：stderr 取不到 npm 错误行（纯 notice 行），提示退回 stderr 末尾内容
const f_noticesStderr = [...f_listHead, 'npm notice filename: release-demo-1.2.3.tgz', 'npm notice package size: 65.2 kB'].join('\n');

// SC-06：末尾网络错误码——f_NPM_UNKNOWN_RE 应命中（结果不明），长清单噪声不得改变判定
const f_econnresetStderr = [...f_listHead, 'npm error code ECONNRESET', 'npm error network socket connection reset while uploading the tarball'].join('\n');

// SC-05：末尾明确拒绝码——仍按「仓库明确拒绝」处理，不转仓库对账
const f_e403Stderr = [...f_listHead, 'npm error code E403', 'npm error 403 Forbidden - PUT https://registry.example.test/release-demo - Package upload blocked by registry policy'].join('\n');

// SC-07：git push 失败 stderr——开头是传输进度行（约 2500 字符），真实拒绝原因在末尾
const f_pushStderr = [
  'Enumerating objects: 156, done.',
  'Counting objects: 100% (156/156), done.',
  ...[...Array(40).keys()].map(n => `Writing objects:  ${Math.round(((n + 1) / 40) * 100)}% (156/156), 1.20 MiB | 2.40 MiB/s`),
  'To origin',
  ' ! [rejected]        main -> main (fetch first)',
  'error: failed to push some refs to origin',
  "hint: Updates were rejected because the remote contains work that you do not have locally.",
].join('\n');

async function f_openPublish(t) {
  // 输入：九份发布文档落盘 + 对应条目提交与 dev 分支 + 项目 package.json 配置 npm 仓库
  let remote;
  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'release-demo', version: '1.2.3', publishConfig: { registry: f_registry } }));
  }, async setup(env) {
    // 发布先推送 main、dev 再置为已发布、再发 npm——夹具配上测试远端（内存 Git 无传输能力，
    // 用「git 命令」边界上的极简远端代替，见 scripts/tests/lib/publish-remote.mjs）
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

// 等发布动作出现结果（就绪信号）：失败时结果区出现提示、成功时主按钮变「已发布」——断言由用例自己写
function f_waitOutcome(f, label) {
  const page = f.page;
  return expect(page.locator('[data-rel-ver] [role="alert"], #bldPublishWrap [role="alert"], [data-rel-publish]:has-text("已发布"), #bldRelQuery').first(), label).toBeVisible();
}

// 读发布页签的失败提示（断言由用例自己写）
async function f_failureReason(f, label) {
  const alert = f.page.locator('[data-rel-ver] [role="alert"]');
  await expect(alert, label).toBeVisible();
  return alert.textContent();
}

// npm 命令账本：按子命令取调用记录
const f_npmCalls = (command) => liteChildProcess.t_calls().filter(call => call.command === 'npm' && call.args[0] === command);

// 在 npm 命令边界注入回包（用例结束自动卸载钩子）
function f_injectNpm(t, handler) {
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(handler);
}

// 检查并进入二次确认弹窗
async function f_check(f) {
  await f.page.locator('[data-rel-publish]').click();
  await f.page.getByRole('button', { name: '确认发布', exact: true }).waitFor();
}

// 读发布运行记录（本夹具每次发布恰一轮）
const f_runs = (f) => f.environment.fs.listDir(f_runsRoot).map(id => JSON.parse(f.environment.fs.readTextFile(`${f_runsRoot}/${id}/run.json`)));

// 读版本计划的发布落账
const f_versionRecord = (f) => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));

/**
 * 场景：npm publish 失败且 stderr 开头是长文件清单、末尾是 EOTP 报错行——失败提示必须取末尾报错。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】检查并二次确认发布；
 * 【命令】npm publish 注入非零失败回包，stderr 约 2100 字符：40 行文件清单 + 末尾 EOTP 报错行。
 * 预期：失败提示包含末尾错误码与说明（EOTP、one-time password），不包含开头清单内容；
 * 版本保持已发布（npm 前各步已完成）。
 * 单号：BUG-20261210-004（README EXPECT-01）
 */
test('SC-01 失败提示取末尾 EOTP 报错、不取开头文件清单', async function testEotpShownInsteadOfTarballList(t) {
  // 输入：打开已合并版本并进入二次确认，注入清单在前、报错在后的 publish 失败回包
  const f = await f_openPublish(t);
  f_injectNpm(t, call => call.argv[0] === 'publish' ? { status: 1, stdout: '', stderr: f_eotpStderr } : undefined);
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  // 预期 1：失败提示含末尾真实报错（错误码 EOTP 与 401 说明），不含开头文件清单内容
  const reason = await f_failureReason(f, 'SC-01：发布失败提示可见');
  assert.match(reason, /EOTP/, '失败提示应包含末尾 npm 错误码 EOTP');
  assert.match(reason, /one-time password/, '失败提示应包含 EOTP 的错误说明');
  assert.doesNotMatch(reason, /Tarball Contents/, '失败提示不得包含开头的清单标题');
  assert.doesNotMatch(reason, /scripts\/lib\/module-/, '失败提示不得包含开头的文件清单条目');
  // 预期 2：npm 一步失败不回退已发布——版本计划保持发布落账
  assert.ok(f_versionRecord(f).release?.confirmedAt, 'npm 失败时版本应保持已发布');
});

/**
 * 场景：报错说明行本身超长（超过 300 字符摘要上限）时，提示在末尾截断并以省略号标注。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】检查并二次确认发布；
 * 【命令】npm publish 注入非零失败回包，末尾为 EAUTH 错误码行与超长 401 说明行。
 * 预期：提示保留错误码与说明开头、以「…」结尾标注截断；说明结尾与开头清单不进提示。
 * 单号：BUG-20261210-004（README EXPECT-01 异常分支）
 */
test('SC-02 超长报错行末尾截断并以省略号标注', async function testOverlongErrorLineTruncatedWithEllipsis(t) {
  // 输入：进入二次确认，注入末尾为超长说明行的 publish 失败回包
  const f = await f_openPublish(t);
  f_injectNpm(t, call => call.argv[0] === 'publish' ? { status: 1, stdout: '', stderr: f_eauthStderr } : undefined);
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  // 预期 1：提示保留报错行开头（错误码 EAUTH 与说明开头内容），并在末尾以「…」标注截断
  const reason = (await f_failureReason(f, 'SC-02：发布失败提示可见')).trimEnd();
  assert.match(reason, /EAUTH/, '失败提示应包含末尾 npm 错误码 EAUTH');
  assert.ok(reason.includes(f_eauthDetail.slice(0, 80)), '失败提示应保留报错说明的开头内容');
  assert.ok(reason.endsWith('…'), '超长报错应在末尾截断并以省略号标注');
  // 预期 2：截断不得无声吞掉结尾——说明的结尾内容与开头清单都不进提示
  assert.ok(!reason.includes(f_eauthDetail.slice(-80)), '被截断的说明结尾不得进提示');
  assert.doesNotMatch(reason, /scripts\/lib\/module-/, '失败提示不得包含开头的文件清单条目');
});

/**
 * 场景：stderr 里取不到 npm 错误行（纯 notice 行）时，提示退回 stderr 的末尾内容。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】检查并二次确认发布；
 * 【命令】npm publish 注入非零失败回包，stderr 全为清单类 notice 行（末尾为打包结果行）。
 * 预期：失败提示包含 stderr 末尾内容（package size 行），开头清单不进提示；版本保持已发布。
 * 单号：BUG-20261210-004（README EXPECT-01 异常分支）
 */
test('SC-03 取不到错误行时退回 stderr 末尾内容', async function testTailFallbackWithoutErrorLines(t) {
  // 输入：进入二次确认，注入无错误行、只有清单行的 publish 失败回包
  const f = await f_openPublish(t);
  f_injectNpm(t, call => call.argv[0] === 'publish' ? { status: 1, stdout: '', stderr: f_noticesStderr } : undefined);
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  // 预期 1：提示取 stderr 末尾内容（打包结果行），开头清单标题不进提示
  const reason = await f_failureReason(f, 'SC-03：发布失败提示可见');
  assert.match(reason, /package size: 65\.2 kB/, '无错误行时失败提示应退回 stderr 末尾内容');
  assert.doesNotMatch(reason, /Tarball Contents/, '失败提示不得包含开头的清单标题');
  // 预期 2：npm 一步失败不回退已发布
  assert.ok(f_versionRecord(f).release?.confirmedAt, 'npm 失败时版本应保持已发布');
});

/**
 * 场景：npm publish 失败后，发布运行记录保留原始 stderr 供查证（开头片段 + 末尾完整报错行）。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】检查并二次确认发布；
 * 【命令】npm publish 注入非零失败回包（清单在前、EOTP 报错在末尾）。
 * 预期：运行记录恰一轮且为失败终态，run.json 里同时可查到开头清单片段与末尾完整报错行。
 * 单号：BUG-20261210-004（README EXPECT-02）
 */
test('SC-04 运行记录保留开头片段与末尾完整报错行', async function testRunRecordKeepsOriginalStderr(t) {
  // 输入：进入二次确认并确认发布，注入 EOTP 失败回包
  const f = await f_openPublish(t);
  f_injectNpm(t, call => call.argv[0] === 'publish' ? { status: 1, stdout: '', stderr: f_eotpStderr } : undefined);
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f, 'SC-04：发布动作结束');
  // 预期 1：运行记录恰一轮，且同时保留 stderr 开头清单片段与末尾完整报错行
  const runs = f_runs(f);
  assert.equal(runs.length, 1, '本夹具应恰产生一轮发布运行记录');
  const record = JSON.stringify(runs[0]);
  assert.ok(record.includes('Tarball Contents'), '运行记录应保留 stderr 开头的清单片段');
  assert.ok(record.includes(f_eotpErrorLine), '运行记录应保留 stderr 末尾的完整报错行');
  // 预期 2：运行为失败终态（记录与失败提示同源一致）
  assert.equal(runs[0].status, 'failed', 'npm 失败后运行应为失败终态');
});

/**
 * 场景：stderr 开头是长文件清单、末尾是明确拒绝码 E403 时，仍按「仓库明确拒绝」处理。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】检查并二次确认发布；
 * 【命令】npm publish 注入非零失败回包（40 行清单 + 末尾 E403 拒绝行）。
 * 预期：失败提示包含 E403 与拒绝说明；不转仓库对账（无 view 查询）、恰好一次上传；
 * 版本保持已发布。
 * 单号：BUG-20261210-004（README EXPECT-03）
 */
test('SC-05 长清单加末尾 E403 仍按明确拒绝且提示含 E403', async function testExplicitRejectWithLongNoiseKeepsBranch(t) {
  // 输入：进入二次确认，注入清单在前、E403 拒绝在末尾的 publish 失败回包
  const f = await f_openPublish(t);
  f_injectNpm(t, call => call.argv[0] === 'publish' ? { status: 1, stdout: '', stderr: f_e403Stderr } : undefined);
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f, 'SC-05：发布动作结束');
  // 预期 1：明确拒绝的提示含 E403 与拒绝说明；判定不受清单噪声影响（无对账查询、一次上传）
  const reason = await f_failureReason(f, 'SC-05：发布失败提示可见');
  assert.match(reason, /E403/, '明确拒绝时失败提示应包含 E403 错误码');
  assert.match(reason, /Forbidden/, '失败提示应包含拒绝说明');
  assert.equal(f_npmCalls('view').length, 0, '明确拒绝不得触发仓库对账查询');
  assert.equal(f_npmCalls('publish').length, 1, '明确拒绝恰好一次上传');
  // 预期 2：版本保持已发布
  assert.ok(f_versionRecord(f).release?.confirmedAt, 'npm 被拒时版本应保持已发布');
});

/**
 * 场景：stderr 开头是长文件清单、末尾是网络错误码 ECONNRESET 时，仍按「结果不明」转仓库对账。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】检查并二次确认发布；
 * 【命令】npm publish 注入非零失败回包（40 行清单 + 末尾 ECONNRESET）；npm view 注入查询失败。
 * 预期：自动对账一次（view 恰一次）、页面提示待核对；不重复上传；运行记录落 npmPending。
 * 单号：BUG-20261210-004（README EXPECT-03）
 */
test('SC-06 长清单加末尾网络错误码按结果不明转对账', async function testUnknownResultWithLongNoiseReconciles(t) {
  // 输入：进入二次确认，注入清单在前、ECONNRESET 在末尾的 publish 失败回包与失败的版本查询
  const f = await f_openPublish(t);
  f_injectNpm(t, call => {
    if (call.argv[0] === 'publish') return { status: 1, stdout: '', stderr: f_econnresetStderr };
    if (call.argv[0] === 'view') return { status: 1, stdout: '', stderr: 'EAI_AGAIN 仓库暂不可用' };
    return undefined;
  });
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f, 'SC-06：发布动作结束');
  // 预期 1：末尾网络错误码按「结果不明」处理——自动向仓库查询对账一次，页面提示待核对
  assert.equal(f_npmCalls('view').length, 1, '结果不明应自动向仓库查询对账一次');
  assert.match(await f_failureReason(f, 'SC-06：发布失败提示可见'), /待核对/, '对账失败后应提示结果待核对');
  // 预期 2：不重复上传，运行记录落 npmPending 等恢复后再次查询
  assert.equal(f_npmCalls('publish').length, 1, '结果不明不得重复上传');
  assert.equal(f_runs(f)[0].npmPending, true, '运行记录应落 npmPending 状态');
});

/**
 * 场景：git push 失败且 stderr 开头是传输进度行、末尾是远端拒绝——推送失败提示取末尾报错。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】检查并二次确认发布；
 * 【命令】git 命令边界注入：remote 返回 origin，push 注入非零失败回包（约 2500 字符进度噪声
 * 加末尾 fetch first 拒绝块）。
 * 预期：推送失败提示包含末尾拒绝原因（fetch first、failed to push some refs），不含开头进度
 * 噪声；推送失败即停止，版本保持未发布。
 * 单号：BUG-20261210-004（README EXPECT-04）
 */
test('SC-07 推送被拒时提示含末尾拒绝原因、不含开头进度噪声', async function testPushFailureShowsTailError(t) {
  // 输入：打开已合并版本并进入二次确认，在 git 命令边界注入长进度噪声加末尾拒绝的 push 失败
  const f = await f_openPublish(t);
  const git = mgr.command('git');
  t.after(() => git.t_onRun(null));
  git.t_onRun(call => {
    const argv = call.argv.filter(arg => !['--no-optional-locks', '--no-pager', '--porcelain'].includes(arg));
    if (argv[0] === 'remote') return { status: 0, stdout: 'origin', stderr: '' };
    if (argv[0] === 'push') return { status: 1, stdout: '', stderr: f_pushStderr };
    return undefined;
  });
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  // 预期 1：失败提示含末尾远端拒绝原因，不含开头的传输进度行
  const reason = await f_failureReason(f, 'SC-07：推送失败提示可见');
  assert.match(reason, /fetch first/, '推送失败提示应包含末尾的远端拒绝标记');
  assert.match(reason, /failed to push some refs/, '推送失败提示应包含末尾的失败原因');
  assert.doesNotMatch(reason, /Enumerating objects: 156/, '推送失败提示不得包含开头的进度噪声');
  // 预期 2：推送失败即停止——版本保持未发布
  assert.equal(f_versionRecord(f).release?.confirmedAt, undefined, '推送被拒时版本不得置为已发布');
});
