// REQ-20261210-005 npm 两步验证（网页验证 + 验证器验证码）浏览器功能用例：真实页面与生产前后端，
// 环境边界使用 litenvi-node（lite 链）。npm 仓库行为在「npm 命令」边界模拟（mgr.command('npm')
// 钩子 + t_after 复位，错误输出按真实 npm 的 EOTP 形态——条目 README 实测结论 1）；网页验证的
// 「终端内 npm 发布」在 OS 命令 script 边界模拟（mgr.t_defineUserCommand 注册用户级命令：流式
// 输出 + 信号观察 + 闸门控制完成时机，输出形态按条目 README 实测结论 3/4）。SC-8-01 的两处计时
// 由测试时钟控制（REQ-20261214-002）：页面侧经统一入口暂停 page.clock，Node 侧 lite-timer 冻结
// ——等待上限定时器在产品侧接 lite-timer（SPEC-01）后才受冻结约束。用例注释格式：
// 用例上方「场景/输入/预期/单号」四要素；用例体内「输入：」标记操作，断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_pausePageClock } from '../../lib/req-selectors.mjs'; // REQ-20261208-006：页面时钟统一入口
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_registry = 'https://registry.example.test/';
// 真实 npm 在无终端环境被 EOTP 拒绝时的错误输出（条目 README 实测结论 1 原样形态）
const f_EOTP_STDERR = [
  'npm error code EOTP',
  'npm error This operation requires a one-time password from your authenticator.',
  'npm error You can provide a one-time password by passing --otp=<code> to the command you ran.',
  'npm error If you already provided a one-time password then it is likely that you either typoed it, or it timed out. Please try again.',
].join('\n');
// 网页验证路径 npm 打印的验证网址（实测结论 3：「Authenticate your account at:」下一行是网址）
const f_AUTH_URL = 'https://www.npmjs.com/auth/cli/otp-e2e-check';
const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };

async function f_openPublishWith(t, pkgExtra = {}) {
  // 输入：九份发布文档落盘 + package.json 配置 publishConfig.registry + 对应条目提交与 dev 分支
  let remote;
  const pkg = { name: 'release-demo', version: '1.2.3', publishConfig: { registry: f_registry }, ...pkgExtra };
  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(i_PROJECT_ROOT + '/package.json', JSON.stringify(pkg));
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

// 等发布动作出现结果（就绪信号）：失败时结果区 alert 可见、成功时主按钮变「已发布」
function f_waitOutcome(f, label) {
  const page = f.page;
  return expect(page.locator('[data-rel-ver] [role="alert"], [data-rel-publish]:has-text("已发布")').first(), label).toBeVisible();
}

function f_calls(command) {
  // 命令账本（t_calls）记录的参数字段是 args（lite-child_process.mjs：calls.push({ command, args })），
  // 不是钩子回调里的 argv 形态——按账本实际字段过滤。
  return liteChildProcess.t_calls().filter(call => call.command === 'npm' && call.args[0] === command);
}

function f_runId(f) {
  return f.requests('POST', '/api/build-publish/from-build')[0].serverResponse.json.run.id;
}

const f_runsRoot = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_runJsonPath = runId => `${f_runsRoot}/${runId}/run.json`;
const f_runJson = (f, runId) => JSON.parse(f.environment.fs.readTextFile(f_runJsonPath(runId)));
const f_runJsonText = (f, runId) => f.environment.fs.readTextFile(f_runJsonPath(runId));
const f_status = f => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));

// 在 npm 命令边界挂钩子：publish 调用逐次记录 argv 并按 byCall(序号, call) 回包；其余命令回落内置。
// 钩子经 t_after 复位（句柄配置不随内存世界复位而消失）。
function f_hookNpm(t, byCall) {
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  const publishes = [];
  npm.t_onRun(call => {
    if (call.argv[0] !== 'publish') return undefined;
    publishes.push([...call.argv]);
    return byCall(publishes.length, call);
  });
  return publishes;
}

// 打开到「EOTP 失败且验证面板已呈现」的现场：夹具 → 检查 → 钩子 → 确认 → 等待失败结果 →
// 断言面板存在（实现前这里是本文件所有用例的统一红灯点）。
async function f_openEotpPanel(t, byCall) {
  const f = await f_openPublishWith(t);
  await f_check(f);
  const publishes = f_hookNpm(t, byCall);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f, 'npm 步骤应以 EOTP 失败并出现结果区提示');
  const panel = f.page.locator('[data-rel-otp-panel]');
  assert.equal(await panel.count(), 1, 'EOTP 后发布页签应呈现两步验证面板（网页验证入口 + 验证码输入）');
  return { f, publishes, panel };
}

// SC-1 边界用例（共存轮 run-20261211-093001-2d1f 新增）的现场：夹具 → 检查 → 钩子 → 确认 →
// 等待失败结果——不预设面板存在与否，由用例自行断言（面板出现与否正是这几例的验证点）。
async function f_openFailedPublish(t, byCall) {
  const f = await f_openPublishWith(t);
  await f_check(f);
  const publishes = f_hookNpm(t, byCall);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f, 'npm 步骤应失败并出现结果区提示');
  return { f, publishes };
}

// —— 以下三个桩是「含 EOTP 字样 / one-time password 文案但缺少完整结构化标志」的非真实形态
//（README 实测结论 7：真实 npm 对一切 EOTP 失败输出规范化文案——code EOTP 行 + 规范句）。SC-1
// 收窄后它们必须走既有明确失败路径，不弹验证面板；三种形态分别对应 BUG-20261210-005（SC-01/
// 02/03/05）、BUG-20261210-004（SC-01/04）、BUG-20261210-004（SC-02）已确认用例的桩形态——
// 本单收窄触发后与那两单用例在同一输入上共存，对方用例零修改。
// 形态一：有 code EOTP 行、无规范句（bug-005 明确拒绝桩形态）
const f_B005_FORM_STDERR = 'npm error code EOTP\nnpm error 401 Unauthorized - OTP required';
// 形态二：规范句带「401 」前缀——非 npm 渲染器形态（bug-004 SC-01/04 EOTP 桩形态，含清单开头）
const f_B004_FORM_STDERR = [
  'npm notice Tarball Contents',
  ...Array.from({ length: 40 }, (_, n) => `npm notice ${n + 1}.9kB scripts/lib/module-${n + 1}.mjs`),
  'npm notice Tarball Details',
  'npm error code EOTP',
  'npm error 401 This operation requires a one-time password from your authenticator.',
  'npm error A complete log of this run can be found in: /home/demo/.npm/_logs/2026-12-10T14_11_38_034Z-debug-0.log',
].join('\n');
// 形态三：「one-time password」文案但错误码是 EAUTH（bug-004 SC-02 超长说明桩的等价短形态）
const f_EAUTH_FORM_STDERR = [
  'npm error code EAUTH',
  'npm error 401 the registry rejected the upload because this account must confirm the operation with a one-time password from the linked authenticator device',
].join('\n');

// 网页验证的「终端内 npm」夹具：在 script 命令边界注册用户级命令。i_run 先流式输出验证网址、
// 挂起等待闸门（模拟用户在浏览器完成验证），放行后按 exitCode 退出；ctx.onSignal 记录终止信号
//（取消 / 超时终止 npm 进程的可观测点）。返回 { scriptCalls, terminated, release }，其中
// terminated 是 getter——闭包变量在信号回调里才赋值，按值快照会永远返回注册时的 null。
function f_installScriptNpm(t, { url = f_AUTH_URL, exitCode = 0, hang = true } = {}) {
  const scriptCalls = [];
  let terminated = null;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  mgr.t_defineUserCommand('script', {
    async i_run(argv, ctx, proc) {
      scriptCalls.push([...argv]);
      if (url) proc.stdout.write(`Authenticate your account at:\n${url}\n`);
      ctx.onSignal(name => {
        terminated = name;
        proc.emit('exit', null, name);
        proc.emit('close', null, name);
        return true;
      });
      if (!hang) {
        if (!url) proc.stdout.write('This operation requires a one-time password.\nEnter OTP: \n');
        proc.emit('exit', exitCode, null);
        proc.emit('close', exitCode, null);
        return;
      }
      await gate;
      if (exitCode === 0) proc.stdout.write('+ release-demo@1.2.3\n');
      proc.emit('exit', exitCode, null);
      proc.emit('close', exitCode, null);
    },
  });
  t.after(() => release());
  // terminated 用 getter 暴露闭包当前值：信号回调注册在返回之后才可能触发，
  // 按值快照会把注册时的 null 固化进返回对象（SIGTERM 观测点失真）。
  return { scriptCalls, get terminated() { return terminated; }, release };
}

const f_stateApi = async f => {
  const res = await f.environment.http.request('GET', `/api/build-publish/state?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(res.status, 200, `状态接口应返回 200（实际 ${res.status}）`);
  return res.json;
};

/**
 * 场景：npm 发布被 EOTP 拒绝（账号开启两步验证）后，发布页签呈现两步验证面板——网页验证入口与
 * 验证器验证码输入都在；npm 步骤在运行记录中带 otpRequired 标记；已成功步骤与已发布状态保持；
 * 面板错误区显示 npm 的 EOTP 提示原文（自行提取，不是被截断后的尾部两行）。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】进入发布确认并确认；【边界】npm publish
 * 首次调用返回真实 EOTP 错误输出。
 * 预期：面板含两个入口；npm 步骤 otpRequired=true 且保持失败样式、released 步保持完成、版本
 * release.confirmedAt 已落盘；推送恰好 main、dev 各一次；面板错误文案含 npm 原句。
 * 单号：REQ-20261210-005（SC-1）。
 */
test('SC-1-01 EOTP 后呈现两步验证面板并保持已发布', async function testEotpFailureShowsTwoFactorPanel(t) {
  const { f, publishes, panel } = await f_openEotpPanel(t, () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }));
  // 预期 1：面板含网页验证入口与验证码输入两个入口
  await expect(panel.locator('[data-rel-otp-web]'), '面板应含网页验证入口').toBeVisible();
  await expect(panel.locator('[data-rel-otp-code]'), '面板应含验证码输入').toBeVisible();
  // 预期 2：npm 步骤带 otpRequired 标记且保持失败样式；released 步保持完成、运行失败终态
  const run = f_runJson(f, f_runId(f));
  const npmStep = run.steps.find(step => step.key === 'npm');
  assert.equal(npmStep.otpRequired, true, 'npm 步骤应带 otpRequired 标记（刷新后面板仍在的依据）');
  assert.equal(npmStep.status, 'failed', 'npm 步骤保持失败样式（重试资格不变）');
  assert.equal(run.steps.find(step => step.key === 'released').status, 'done', '版本计划置为已发布步骤保持完成');
  assert.equal(run.status, 'failed', '运行仍为失败终态');
  // 预期 3：版本保持已发布，前四步没有重做
  assert.ok(f_status(f).release?.confirmedAt, '版本应保持已发布');
  assert.deepEqual(f.remote.pushes.map(p => p.branch), ['main', 'dev'], '推送应恰好 main、dev 各一次');
  assert.equal(publishes.length, 1, '无验证码尝试恰好一次');
  // 预期 4：面板错误区显示 npm 的 EOTP 原句（不是截断后的尾部——「authenticator」句不在尾部两行内）
  await expect(panel.locator('[data-rel-otp-error]'), '面板错误区应显示 npm 原文').toContainText('one-time password from your authenticator');
});

/**
 * 场景：错误输出只有 code EOTP 行、没有 npm 规范句（非真实 npm 形态，README 实测结论 7）——
 * 不满足 SC-1 的结构化标志，不弹验证面板，走既有「仓库明确失败」路径（失败横幅 + stderr 留痕 +
 * 重试入口）。收窄实现前红灯：宽匹配把该形态误判为两步验证并弹面板。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】确认发布；【边界】npm publish 回
 * 「code EOTP + 401 Unauthorized - OTP required」形态失败（bug-005 已确认桩形态）。
 * 预期：无面板；失败提示含 npm 发布失败与报错行、重试入口保留；运行失败终态、npm 步骤不带
 * otpRequired、运行记录保留原始 stderr；无验证码尝试恰好一次。
 * 单号：REQ-20261210-005（SC-1 异常流程）。
 */
test('SC-1-02 非规范 EOTP 形态不弹面板走既有失败横幅', async function testNonCanonicalEotpCodeStaysPlainFailure(t) {
  const { f, publishes } = await f_openFailedPublish(t, () => ({ status: 1, stdout: '', stderr: f_B005_FORM_STDERR }));
  // 预期 1：不呈现两步验证面板（结构化标志不完整——缺规范句）
  assert.equal(await f.page.locator('[data-rel-otp-panel]').count(), 0, '非规范 EOTP 形态不得弹验证面板');
  // 预期 2：走既有明确失败横幅——失败提示含 npm 报错、重试入口保留
  const alert = f.page.locator('[data-rel-ver] [role="alert"]');
  await expect(alert, '应呈现既有失败提示').toBeVisible();
  await expect(alert, '失败提示应含 npm 发布失败与报错行').toContainText('npm 发布失败');
  await expect(f.page.locator('[data-rel-retry-publish]'), '既有重试入口应保留').toHaveCount(1);
  // 预期 3：运行失败终态、npm 步骤不带 otpRequired、运行记录保留原始 stderr
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'failed', '运行为失败终态');
  const npmStep = run.steps.find(step => step.key === 'npm');
  assert.equal(npmStep.otpRequired, undefined, '非两步验证场景不得写 otpRequired 标记');
  assert.ok(String(run.error?.stderr || '').includes('401 Unauthorized - OTP required'), '运行记录应保留原始 stderr');
  assert.equal(publishes.length, 1, '无验证码尝试恰好一次');
});

/**
 * 场景：错误输出含规范句原文但该行带「401 」前缀、且开头是文件清单（bug-004 SC-01/04 已确认桩
 * 形态——真实 npm 的 EOTP 渲染不会有这种行结构）——不满足 SC-1 结构化标志，不弹面板，走既有
 * 明确失败路径。收窄实现前红灯：宽匹配误弹面板且 EOTP 分支不留 stderr。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】确认发布；【边界】npm publish 回
 * 「清单 + code EOTP + 401 前缀规范句 + 日志行」形态失败。
 * 预期：无面板；失败提示含末尾报错（EOTP 与 one-time password）、不含开头清单；运行记录保留
 * 开头清单片段与末尾完整报错行；npm 步骤不带 otpRequired；版本保持已发布。
 * 单号：REQ-20261210-005（SC-1 异常流程）。
 */
test('SC-1-03 四〇一前缀规范句形态不弹面板并保留 stderr', async function test401PrefixedSentenceStaysPlainFailure(t) {
  const { f, publishes } = await f_openFailedPublish(t, () => ({ status: 1, stdout: '', stderr: f_B004_FORM_STDERR }));
  // 预期 1：不呈现两步验证面板（规范句行被 401 前缀破坏，非 npm 渲染器形态）
  assert.equal(await f.page.locator('[data-rel-otp-panel]').count(), 0, '非规范 EOTP 形态不得弹验证面板');
  // 预期 2：失败提示含末尾真实报错、不含开头清单（bug-004 修复后的既有口径）
  const alert = f.page.locator('[data-rel-ver] [role="alert"]');
  const reason = await alert.textContent();
  assert.match(reason, /EOTP/, '失败提示应包含末尾 npm 错误码 EOTP');
  assert.match(reason, /one-time password/, '失败提示应包含 EOTP 的错误说明');
  assert.doesNotMatch(reason, /Tarball Contents/, '失败提示不得包含开头的清单标题');
  await expect(f.page.locator('[data-rel-retry-publish]'), '既有重试入口应保留').toHaveCount(1);
  // 预期 3：运行记录保留开头清单片段与末尾完整报错行（既有 stderr 留痕口径）、无 otpRequired
  const recordText = f_runJsonText(f, f_runId(f));
  assert.ok(recordText.includes('Tarball Contents'), '运行记录应保留 stderr 开头的清单片段');
  assert.ok(recordText.includes('npm error 401 This operation requires a one-time password from your authenticator.'), '运行记录应保留 stderr 末尾的完整报错行');
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.steps.find(step => step.key === 'npm').otpRequired, undefined, '非两步验证场景不得写 otpRequired 标记');
  // 预期 4：版本保持已发布、无验证码尝试恰好一次
  assert.ok(f_status(f).release?.confirmedAt, 'npm 失败时版本应保持已发布');
  assert.equal(publishes.length, 1, '无验证码尝试恰好一次');
});

/**
 * 场景：错误文案含「one-time password」但错误码是 EAUTH（bug-004 SC-02 已确认桩形态）——
 * 不是两步验证错误，不弹面板，走既有明确失败路径。收窄实现前红灯：宽匹配按文案误弹面板。
 * 输入：【文件】release-demo@1.2.3 已配置模拟仓库；【界面】确认发布；【边界】npm publish 回
 * 「code EAUTH + 含 one-time password 的 401 说明」形态失败。
 * 预期：无面板；失败提示含 EAUTH 报错、重试入口保留；运行失败终态、npm 步骤不带 otpRequired、
 * 运行记录保留原始 stderr；无验证码尝试恰好一次。
 * 单号：REQ-20261210-005（SC-1 异常流程）。
 */
test('SC-1-04 其他错误码含 one-time password 文案不弹面板', async function testAuthenticatorTextWithOtherCodeStaysPlainFailure(t) {
  const { f, publishes } = await f_openFailedPublish(t, () => ({ status: 1, stdout: '', stderr: f_EAUTH_FORM_STDERR }));
  // 预期 1：不呈现两步验证面板（错误码非 EOTP，文案命中不算）
  assert.equal(await f.page.locator('[data-rel-otp-panel]').count(), 0, '非 EOTP 错误码不得弹验证面板');
  // 预期 2：走既有明确失败横幅——失败提示含 EAUTH 报错、重试入口保留
  const alert = f.page.locator('[data-rel-ver] [role="alert"]');
  await expect(alert, '应呈现既有失败提示').toBeVisible();
  await expect(alert, '失败提示应含 EAUTH 报错').toContainText('EAUTH');
  await expect(f.page.locator('[data-rel-retry-publish]'), '既有重试入口应保留').toHaveCount(1);
  // 预期 3：运行失败终态、npm 步骤不带 otpRequired、运行记录保留原始 stderr
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'failed', '运行为失败终态');
  const npmStep = run.steps.find(step => step.key === 'npm');
  assert.equal(npmStep.otpRequired, undefined, '非两步验证场景不得写 otpRequired 标记');
  assert.ok(String(run.error?.stderr || '').includes('npm error code EAUTH'), '运行记录应保留原始 stderr');
  assert.equal(publishes.length, 1, '无验证码尝试恰好一次');
});

/**
 * 场景：在验证面板输入验证器验证码提交后，看板以 --otp=<验证码> 只重跑 npm 步并成功落盘。
 * 输入：【界面】EOTP 面板输入 123456 并提交；【边界】npm publish 第二次调用（带 --otp）回成功。
 * 预期：第二次调用带 --otp=123456 与同一产物；不重新打包、不重跑前四步（推送恰好各一次）；
 * 运行成功、npm 步骤完成、版本落盘已发布。
 * 单号：REQ-20261210-005（SC-2）。
 */
test('SC-2-01 验证码重试只重跑 npm 步并成功落盘', async function testAuthenticatorCodeRetryUploadsWithOtp(t) {
  const { f, publishes, panel } = await f_openEotpPanel(t, n => n === 1 ? { status: 1, stdout: '', stderr: f_EOTP_STDERR } : { status: 0, stdout: '+ release-demo@1.2.3\n', stderr: '' });
  // 输入：面板输入验证码并提交
  await panel.locator('[data-rel-otp-code]').fill('123456');
  await panel.locator('[data-rel-otp-submit]').click();
  // 预期 1：重试恰好再上传一次，且带 --otp=123456 与同一产物
  await expect(f.page.locator('[data-rel-publish]'), '验证成功后应标记已发布').toHaveText('已发布', { timeout: 15000 });
  assert.equal(publishes.length, 2, '重试恰好再上传一次');
  assert.ok(publishes[1].includes('--otp=123456'), '重试必须带 --otp=123456 参数');
  assert.equal(publishes[1][1], publishes[0][1], '重试必须沿用同一产物 tarball');
  // 预期 2：不重新打包、不重跑前四步
  assert.equal(f_calls('pack').length, 1, '重试不得重新打包');
  assert.deepEqual(f.remote.pushes.map(p => p.branch), ['main', 'dev'], '推送应恰好 main、dev 各一次');
  // 预期 3：运行成功落盘、npm 步骤完成、版本已发布
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'succeeded', '运行应落盘成功');
  assert.equal(run.steps.find(step => step.key === 'npm').status, 'done', 'npm 步骤应完成');
  assert.ok(f_status(f).release?.confirmedAt, '版本应落盘已发布');
});

/**
 * 场景：验证码留空直接提交——不发起 npm 上传，面板内提示需要输入验证码。
 * 输入：【界面】EOTP 面板验证码留空点提交。
 * 预期：npm publish 账本仍为首次失败的 1 次；面板保留且出现需要输入的提示。
 * 单号：REQ-20261210-005（SC-5）。
 */
test('SC-5-01 空验证码提交不发 npm 并提示', async function testEmptyOtpSubmitRejectedWithoutNpm(t) {
  const { f, publishes, panel } = await f_openEotpPanel(t, () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }));
  // 输入：验证码留空直接提交
  await panel.locator('[data-rel-otp-submit]').click();
  // 预期 1：不执行 npm 上传，面板保留
  await expect(panel, '空输入后面板应保留').toBeVisible();
  assert.equal(publishes.length, 1, '空输入不得发起 npm 上传');
  // 预期 2：面板内出现需要输入验证码的提示
  await expect(panel.locator('[data-rel-otp-error]'), '应提示需要输入验证码').toContainText('验证码');
});

/**
 * 场景：点击「网页验证」后，看板以终端方式执行 npm 发布（命令账本可观测的 script 形态），npm
 * 输出中的验证网址在等待期间即呈现为可点击链接；用户在浏览器完成验证（闸门放行）后 npm 自动
 * 继续上传并成功，运行落盘成功，直接 npm 发布调用恰好一次。
 * 输入：【界面】EOTP 面板点击网页验证；【边界】script 用户命令先输出验证网址并挂起，放行后退出 0。
 * 预期：script 形态为 -q /dev/null npm publish <同一产物> --registry <同一仓库> --browser=false；
 * 等待期间网址链接可见且 href 指向验证网址；等待中网页验证与验证码提交均禁用；完成后运行成功。
 * 单号：REQ-20261210-005（SC-3）。
 */
test('SC-3-01 网页验证呈现网址并自动完成上传', async function testWebAuthPresentsUrlAndCompletesUpload(t) {
  const { f, publishes, panel } = await f_openEotpPanel(t, () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }));
  const web = f_installScriptNpm(t, { exitCode: 0, hang: true });
  // 输入：点击网页验证入口
  await panel.locator('[data-rel-otp-web]').click();
  // 预期 1：看板以终端方式执行 npm 发布（命令账本可观测；禁用 npm 自行打开浏览器；沿用同一产物与仓库）
  await expect.poll(() => web.scriptCalls.length, { timeout: 10000, message: '网页验证应发起一次终端内 npm 发布' }).toBe(1);
  assert.deepEqual(web.scriptCalls[0].slice(0, 3), ['-q', '/dev/null', 'npm'], 'script 形态应为 -q /dev/null npm …');
  assert.equal(web.scriptCalls[0][3], 'publish', '终端内命令应为 npm publish');
  assert.ok(web.scriptCalls[0].includes('--browser=false'), '必须禁用 npm 自行打开浏览器（--browser=false）');
  assert.equal(web.scriptCalls[0].includes(f_registry), true, '网页验证应沿用同一仓库');
  assert.ok(web.scriptCalls[0].some(arg => String(arg).endsWith('release-demo-1.2.3.tgz')), '网页验证应沿用同一产物 tarball');
  // 预期 2：npm 仍在等待（闸门未放行）时，验证网址已呈现为可点击链接
  const urlLink = f.page.locator('[data-rel-otp-url] a');
  await expect(urlLink, '等待期间应呈现验证网址链接').toBeVisible({ timeout: 15000 });
  assert.equal(await urlLink.getAttribute('href'), f_AUTH_URL, '链接应指向 npm 验证网址');
  // 预期 3：等待期间验证码提交与网页验证入口禁用（不并发两条发布进程）
  await expect(f.page.locator('[data-rel-otp-submit]'), '等待期间验证码提交应禁用').toBeDisabled();
  await expect(f.page.locator('[data-rel-otp-web]'), '等待期间网页验证入口应禁用').toBeDisabled();
  // 输入：用户在浏览器完成安全密钥验证（放行闸门，npm 成功退出）
  web.release();
  // 预期 4：npm 退出 0 后运行成功落盘；直接 npm 发布调用恰好一次（网页验证重试由 npm 内部完成）
  await expect(f.page.locator('[data-rel-publish]'), '网页验证完成后应标记已发布').toHaveText('已发布', { timeout: 15000 });
  assert.equal(publishes.length, 1, '直接 npm 发布调用恰好一次');
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'succeeded', '运行应落盘成功');
  assert.ok(f_status(f).release?.confirmedAt, '版本应落盘已发布');
});

/**
 * 场景：验证网址的隐私边界——等待期间只经状态接口附带（内存呈现），不写入任何磁盘文件；运行
 * 结束后状态接口不再返回网址，磁盘始终无痕迹。
 * 输入：【界面】网页验证等待中读取运行记录与状态接口；放行完成后再读一次。
 * 预期：等待期间 run.json 不含网址、状态接口在途运行带 otp.url；结束后状态接口不含网址、
 * run.json 仍不含网址。
 * 单号：REQ-20261210-005（SC-4）。
 */
test('SC-4-01 验证网址不落盘且运行结束不再返回', async function testAuthUrlNeverPersistedAndClearedAfterRun(t) {
  const { f, panel } = await f_openEotpPanel(t, () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }));
  const web = f_installScriptNpm(t, { exitCode: 0, hang: true });
  const runId = f_runId(f);
  await panel.locator('[data-rel-otp-web]').click();
  const urlLink = f.page.locator('[data-rel-otp-url] a');
  await expect(urlLink, '等待期间应呈现验证网址链接').toBeVisible({ timeout: 15000 });
  // 预期 1：等待期间磁盘上的运行记录不含验证网址；状态接口在途运行附带内存网址（otp.url）
  assert.equal(f_runJsonText(f, runId).includes(f_AUTH_URL), false, '运行记录不得写入验证网址');
  const during = await f_stateApi(f);
  const active = (during.runs || []).find(r => r.id === runId);
  assert.equal(active?.otp?.url, f_AUTH_URL, '等待期间状态接口应附带在途运行的验证网址（otp.url）');
  // 输入：用户完成验证，npm 成功退出
  web.release();
  await expect(f.page.locator('[data-rel-publish]'), '网页验证完成后应标记已发布').toHaveText('已发布', { timeout: 15000 });
  // 预期 2：运行结束后状态接口不再返回网址
  const after = await f_stateApi(f);
  assert.equal(JSON.stringify(after).includes(f_AUTH_URL), false, '运行结束后状态接口不得再返回验证网址');
  // 预期 3：磁盘运行记录始终无网址痕迹
  assert.equal(f_runJsonText(f, runId).includes(f_AUTH_URL), false, '运行结束后运行记录仍不得包含验证网址');
});

/**
 * 场景：账号只支持验证器验证码（经典 OTP）时，网页验证后 npm 未给出验证网址即以非 0 退出——
 * 看板不无限等待：如实显示 npm 错误并提示改用验证码方式，面板保留且可改走验证码路径成功。
 * 输入：【界面】点击网页验证；【边界】script 用户命令输出「Enter OTP:」提示、无网址、退出 1；
 * 随后面板输入 123456 提交，npm publish 带 --otp 回成功。
 * 预期：script 恰好发起一次；失败反馈含改用验证码的提示；改走验证码后运行成功落盘。
 * 单号：REQ-20261210-005（SC-6）。
 */
test('SC-6-01 网页验证无网址退出后提示改用验证码', async function testWebAuthWithoutUrlFallsBackToCodeGuidance(t) {
  // npm 桩按调用参数区分（SC-5-02 同款）：无验证码/错误码回 EOTP，--otp=123456 回成功——
  // 本用例后段「改走验证码后成功」的断言要求带正确验证码的调用能成功，不能恒回 EOTP。
  const { f, publishes, panel } = await f_openEotpPanel(t, (n, call) => {
    const otp = (call.argv || []).find(arg => typeof arg === 'string' && arg.startsWith('--otp='));
    return otp === '--otp=123456' ? { status: 0, stdout: '+ release-demo@1.2.3\n', stderr: '' } : { status: 1, stdout: '', stderr: f_EOTP_STDERR };
  });
  const web = f_installScriptNpm(t, { url: null, exitCode: 1, hang: false });
  // 输入：点击网页验证（npm 进入终端输入等待后直接退出）
  await panel.locator('[data-rel-otp-web]').click();
  await expect.poll(() => web.scriptCalls.length, { timeout: 10000, message: '网页验证应发起一次终端内 npm 发布' }).toBe(1);
  // 预期 1：npm 无网址退出后运行失败，反馈含改用验证码的提示
  await expect(f.page.locator('[data-rel-ver]'), '应如实呈现 npm 失败并提示改用验证码').toContainText('验证码', { timeout: 15000 });
  await expect(panel, '失败后面板应保留').toBeVisible();
  // 输入：改走验证器验证码路径
  await panel.locator('[data-rel-otp-code]').fill('123456');
  await panel.locator('[data-rel-otp-submit]').click();
  // 预期 2：验证码重试成功，运行落盘成功；script 恰好一次、直接 npm 发布恰好两次（首次失败 + 验证码成功）
  await expect(f.page.locator('[data-rel-publish]'), '改走验证码后应标记已发布').toHaveText('已发布', { timeout: 15000 });
  assert.equal(web.scriptCalls.length, 1, '网页验证只发起一次');
  assert.equal(publishes.length, 2, '直接 npm 发布调用应为首次失败 + 验证码成功共两次');
  assert.ok(publishes[1].includes('--otp=123456'), '验证码重试必须带 --otp=123456');
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'succeeded', '运行应落盘成功');
});

/**
 * 场景：网页验证等待期间用户取消——看板终止 npm 进程（命令收到终止信号）、运行置为已取消、
 * 版本保持已发布、无重复上传；面板保留可重新发起验证。
 * 输入：【界面】网页验证等待中点击「取消等待」；【边界】script 用户命令挂起并记录终止信号。
 * 预期：npm 进程收到 SIGTERM 并结束；运行 run.json 状态 canceled；版本 release.confirmedAt 保持；
 * 直接 npm 发布调用仍为 1 次；面板仍在（可重新发起）。
 * 单号：REQ-20261210-005（SC-7）。
 */
test('SC-7-01 等待期间取消终止 npm 并取消运行', async function testCancelWebAuthTerminatesNpmAndCancelsRun(t) {
  const { f, publishes, panel } = await f_openEotpPanel(t, () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }));
  const web = f_installScriptNpm(t, { exitCode: 0, hang: true });
  const runId = f_runId(f);
  await panel.locator('[data-rel-otp-web]').click();
  await expect(f.page.locator('[data-rel-otp-url]'), '取消前应处于等待态（呈现验证网址）').toBeVisible({ timeout: 15000 });
  // 输入：点击取消等待
  await f.page.locator('[data-rel-otp-cancel]').click();
  // 预期 1：npm 进程收到终止信号（被终止而不是残留等待）
  await expect.poll(() => web.terminated, { timeout: 10000, message: '取消应终止网页验证的 npm 进程' }).toEqual('SIGTERM');
  // 预期 2：运行落盘为已取消；版本保持已发布；无重复上传
  await expect.poll(() => { try { return f_runJson(f, runId).status; } catch { return null; } }, { timeout: 10000, message: '取消后运行应落盘为 canceled' }).toBe('canceled');
  assert.ok(f_status(f).release?.confirmedAt, '取消后版本应保持已发布（置为已发布之后的取消不回退）');
  assert.equal(publishes.length, 1, '被拒绝的首次请求不算上传，取消后不得重复提交');
  assert.equal(web.scriptCalls.length, 1, '网页验证只发起一次');
  // 预期 3：面板保留（可重新发起验证）
  await expect(f.page.locator('[data-rel-otp-panel]'), '取消后面板应保留以便重新发起').toBeVisible();
});

/**
 * 场景：网页验证等待超时——等待上限可经发布配置注入（npmWebAuthTimeoutMs），两处计时都由测试
 * 时钟控制（REQ-20261214-002）：页面轮询只随页面时钟推进发出（REQ-20261208-006 统一入口），
 * 等待上限只随 Node 虚拟时钟推进到时（lite-timer 门面；产品侧一行导入接线由开发按 SPEC-01 落地）。
 * 到上限时看板结束等待并终止 npm 进程，运行失败且提示可重试或改用验证码；面板保留。
 * 输入：【接口】POST /api/build-publish/config 配置 npmWebAuthTimeoutMs=30000（取值远大于页面
 * 轮询与断言的真实耗时上限：接线前原生定时器在用例窗口内不可能到时，红绿判定不依赖真实时间
 * 竞速；时钟驱动下该值不影响行为）；【界面】暂停页面时钟、冻结 Node 时钟后点击网页验证，推进
 * 页面时钟 100 毫秒触发第一次轮询；【边界】script 用户命令一直挂起（模拟用户始终未完成验证）。
 * 预期：推进页面时钟后验证网址呈现（超时前处于等待态）；推进 Node 时钟到等待上限后 npm 进程
 * 被终止、运行落盘失败且原因含「超时」、面板保留 otpRequired 标记、直接 npm 发布调用仍为 1 次。
 * 单号：REQ-20261214-002（SPEC-01 / SPEC-02）；原 REQ-20261210-005 SC-8 的断言逐条保留。
 */
test('SC-8-01 等待超时结束并提示可重试', async function testWebAuthWaitTimeoutFailsRunWithRetryHint(t) {
  const { f, publishes, panel } = await f_openEotpPanel(t, () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }));
  const config = await f.environment.http.request('POST', `/api/build-publish/config?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { npmWebAuthTimeoutMs: 30_000 });
  assert.equal(config.status, 200, '发布配置接口应接受 npmWebAuthTimeoutMs');
  const web = f_installScriptNpm(t, { exitCode: 0, hang: true });
  const runId = f_runId(f);
  await i_pausePageClock(t, f); // REQ-20261208-006：页面时钟经统一入口安装并暂停，轮询只随推进发出，随例恢复
  liteTimer.t_mock(); // Node 时钟冻结：等待上限只在推进时到时（REQ-20261214-002 SPEC-01 接线后生效）
  t.after(() => liteTimer.t_unmock()); // 收尾还原（SPEC-03）：不把冻结时钟泄漏给同进程其他用例
  await panel.locator('[data-rel-otp-web]').click();
  await f.page.clock.runFor(100); // 推进页面时钟一个轮询间隔（OTP_POLL_MS）：触发第一次轮询
  await expect(f.page.locator('[data-rel-otp-url]'), '超时前应处于等待态（呈现验证网址）').toBeVisible({ timeout: 15000 });
  // 预期 1：推进 Node 时钟到等待上限后 npm 进程被终止。接线判据：等待上限已由 lite-timer 管理、
  // 推进即到时终止（信号在 kill 内同步送达）；接线前定时器是原生的，推进不产生任何效果，
  // 本断言即红灯（ERR_ASSERTION）。
  await liteTimer.t_advanceMs(30_000);
  assert.equal(web.terminated, 'SIGTERM', '推进 Node 时钟到等待上限后 npm 应被终止（等待上限应由 lite-timer 管理）');
  // 原有断言逐条保留（时钟驱动下条件在推进返回时已成立，poll 即刻通过）
  await expect.poll(() => web.terminated, { timeout: 10000, message: '超时应终止网页验证的 npm 进程' }).toEqual('SIGTERM');
  await expect.poll(() => { try { const run = f_runJson(f, runId); return `${run.status}|${run.error?.message || ''}`; } catch { return null; } }, { timeout: 10000, message: '超时后运行应落盘失败并带超时说明' }).toMatch(/^failed\|.*超时/);
  // 预期 2：面板保留（otpRequired 标记仍在），可重试或改用验证码；无重复提交
  assert.equal(f_runJson(f, runId).steps.find(step => step.key === 'npm').otpRequired, true, '超时后 npm 步骤应保留 otpRequired 标记');
  await expect(panel, '超时后面板应保留').toBeVisible();
  assert.equal(publishes.length, 1, '超时终止不得重复提交');
});

/**
 * 场景：错误或过期验证码——npm 再次以 EOTP 拒绝，错误如实显示、输入保留可改、可再提交成功；
 * 验证码值不出现在任何磁盘文件（运行记录）。
 * 输入：【界面】面板先提交 000000（npm 回 EOTP），再提交 123456（npm 回成功）。
 * 预期：错误提交后面板保留、错误区含 npm 原句、输入值保留、otpRequired 仍为 true、run.json 文本
 * 不含 000000；改提交 123456 后运行成功落盘。
 * 单号：REQ-20261210-005（SC-5；验证码不落盘关联 SC-4）。
 */
test('SC-5-02 错误验证码如实反馈不落盘且可再试', async function testWrongOtpShowsNpmErrorAndCanBeRetried(t) {
  const { f, publishes, panel } = await f_openEotpPanel(t, (n, call) => {
    const otp = (call.argv || []).find(arg => typeof arg === 'string' && arg.startsWith('--otp='));
    return otp === '--otp=123456' ? { status: 0, stdout: '+ release-demo@1.2.3\n', stderr: '' } : { status: 1, stdout: '', stderr: f_EOTP_STDERR };
  });
  const runId = f_runId(f);
  // 输入：提交错误验证码 000000
  await panel.locator('[data-rel-otp-code]').fill('000000');
  await panel.locator('[data-rel-otp-submit]').click();
  // 预期 1：npm 再次 EOTP，面板保留、错误区显示 npm 原句、输入值保留、标记仍在
  await expect.poll(() => publishes.length, { timeout: 10000, message: '错误验证码应发起第二次上传尝试' }).toBe(2);
  await expect(panel, '错误验证码后面板应保留').toBeVisible();
  await expect(panel.locator('[data-rel-otp-error]'), '错误区应显示 npm 原句').toContainText('one-time password from your authenticator');
  assert.equal(await panel.locator('[data-rel-otp-code]').inputValue(), '000000', '错误后输入值应保留可改');
  assert.equal(f_runJson(f, runId).steps.find(step => step.key === 'npm').otpRequired, true, '错误验证码后 otpRequired 标记应保留');
  // 预期 2：验证码值不落盘
  assert.equal(f_runJsonText(f, runId).includes('000000'), false, '运行记录不得包含验证码值');
  // 输入：改提交正确验证码 123456
  await panel.locator('[data-rel-otp-code]').fill('123456');
  await panel.locator('[data-rel-otp-submit]').click();
  // 预期 3：重试成功落盘；上传调用恰三次（首次失败 + 错误码失败 + 正确码成功）
  await expect(f.page.locator('[data-rel-publish]'), '改用正确验证码后应标记已发布').toHaveText('已发布', { timeout: 15000 });
  assert.equal(publishes.length, 3, '上传调用应为首次失败 + 错误码失败 + 正确码成功');
  assert.ok(f_status(f).release?.confirmedAt, '版本应落盘已发布');
  const run = f_runJson(f, runId);
  assert.equal(run.status, 'succeeded', '运行应落盘成功');
  assert.equal(f_runJsonText(f, runId).includes('000000'), false, '成功后运行记录仍不得包含错误验证码值');
});
