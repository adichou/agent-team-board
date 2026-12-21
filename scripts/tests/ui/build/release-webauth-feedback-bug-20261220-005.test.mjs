// BUG-20261220-005 npm 两步验证「网页验证」可见反馈的红灯用例：黑盒经 lite 链驱动生产前后端与
// 真实页面（SC-01～SC-03 开页面，SC-04 只走接口）。验收点：点击「网页验证」后立即出现进行中
// 反馈且页面进入等待态跟踪（EXPECT-01）；验证网址出现后面板无需手动刷新即呈现「打开验证页」
// 入口、手动打开说明与时效说明（EXPECT-02）；等待期间显示已等待时长且 otp 状态带发起时间、
// 刷新后不归零（EXPECT-03）；链接已交出但未完成验证的失败信息说明真实原因并给出重试/验证码
// 指引（EXPECT-04）。
// 环境边界：npm 命令（install / view / test / publish / whoami）在命令边界打桩；script 终端包装
// 命令经 mgr.t_defineUserCommand 注册用户级命令（输出、网址交付时机与退出可控）；git 推挂测试
// 远端。npm 输出用真实形状：notice 噪声在前、授权提示与网址在后；链接过期 E404 用 npm 轮询
// /-/v1/done 的真实报错形态。红绿灯口径：SC-01～SC-03 当前实现点击后面板全程不更新、otp 无发起
// 时间、失败信息直接透传 E404，断言应得红灯；开发实现后转绿。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { setTimeout as liteSetTimeout } from 'litenvi-node/lite-timer.mjs';
import { i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_CONFIG_FILE, i_item, i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_REGISTRY = 'https://registry.example.test/';
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE'];
// 无终端环境真实 npm 被 EOTP 拒绝的输出（REQ-20261210-005 实测形态）——首轮发布失败、
// publish 步带 otpRequired 是网页验证入口的公共前提。
const f_EOTP_STDERR = [
  'npm error code EOTP',
  'npm error This operation requires a one-time password from your authenticator.',
  'npm error You can provide a one-time password by passing --otp=<code> to the command you ran.',
].join('\n');
// 网页验证网址示例（npm 网页授权的真实地址形态）。
const f_AUTH_URL = 'https://www.npmjs.com/auth/cli/6f1e0c92-7a44-4d5e-9b21-8ac3f7d20e15';
// script 里 npm 的真实输出形状：notice 噪声在前、授权提示与网址在后（BUG-20261221-004 实测形状）。
const f_NPM_NOTICE_NOISE = [
  'npm notice ',
  'npm notice 📦  release-demo@2.0.2',
  'npm notice Tarball Details',
  'npm notice name:          release-demo',
  'npm notice version:       2.0.2',
  'npm notice filename:      release-demo-2.0.2.tgz',
  'npm notice package size:  1.9 kB',
  'npm notice unpacked size: 4.2 kB',
  'npm notice total files:   3',
  'npm notice ',
].join('\n');
// 链接在有效期内未被打开、npm 轮询 /-/v1/done 得 404 退出的真实报错形态（BUG-20261220-005 复现步骤 4）。
const f_NPM_DONE_E404_STDERR = [
  'npm error code E404',
  'npm error 404 Not Found - GET https://registry.npmjs.org/-/v1/done?echo=61f0c4',
  'npm error 404 Not Found',
].join('\n');

const f_manifest = (version) => `${JSON.stringify({ name: 'release-demo', version, private: true, publishConfig: { registry: f_REGISTRY }, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
const f_lock = (version) => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;
// npm test 全部通过时的 TAP 输出
const f_TAP_PASS = [
  'TAP version 13',
  ...Array.from({ length: 4 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`),
  '1..4',
  '# tests 4',
  '# pass 4',
  '# fail 0',
].join('\n');

const f_delay = (ms) => new Promise((resolve) => liteSetTimeout(resolve, ms));

// 注册 script 用户级命令：模拟带伪终端的 npm 发布——notice 噪声在前，urlDelayMs 后交出授权网址，
// openGraceMs 后按 exitCode 收尾（stderr 可选）。calls.script 记录每次调用。
function f_installScriptStub(t, { url = f_AUTH_URL, urlDelayMs = 300, openGraceMs = 9000, exitCode = 0, stderr = '' } = {}) {
  const calls = { script: [] };
  mgr.t_defineUserCommand('script', {
    async i_run(argv, ctx, proc) {
      calls.script.push([...argv]);
      proc.stdout.write(`${f_NPM_NOTICE_NOISE}\n`);
      await f_delay(urlDelayMs);
      if (url) proc.stdout.write(`Authenticate your account at:\n${url}\n`);
      await f_delay(openGraceMs);
      if (stderr) proc.stderr.write(`${stderr}\n`);
      proc.emit('exit', exitCode, null);
      proc.emit('close', exitCode, null);
    },
  });
  return calls;
}

// 装配：发布文档、版本计划（2.0.2）与已合入条目种子，package.json 带 publishConfig.registry 并
// 真实提交进 main（dev 指向同一提交并检出）；npm 恒回 EOTP（首轮失败拿到 otpRequired 入口）；
// git 推送挂测试远端；script 用户命令按 scriptOf 配置注册。返回带页面的夹具（发布页签已打开）。
async function f_openBuildPublish(t, { scriptOf = {} } = {}) {
  let remote = null;
  const f = await i_openBuild(t, { versions: [f_VERSION], git: false, seed(fs) {
    // 上架目标 npm（项目级配置）：publish 步按 npm 目标执行上传
    fs.writeFileSync(i_CONFIG_FILE, JSON.stringify({ version: 1, revision: 1, releaseTargets: { project: 'npm' } }));
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    npm.t_onRun(async (call) => {
      const [action] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const target = String(call.argv[1] || '');
        if (target.includes(`@${f_VERSION.version}`)) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test') return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      if (action === 'publish') return { status: 1, stdout: '', stderr: f_EOTP_STDERR };
      if (action === 'whoami') return { status: 0, stdout: 'tester\n', stderr: '' };
      return undefined;
    });
    f_installScriptStub(t, scriptOf);
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/package.json`, f_manifest(f_VERSION.version));
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/package-lock.json`, f_lock(f_VERSION.version));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
  } });
  return f;
}

// 打开发布页签并从页面点「发布」，等首轮 EOTP 失败面板出现「网页验证」按钮；返回夹具与运行编号。
async function f_openFailedRelease(t, { scriptOf = {} } = {}) {
  const f = await f_openBuildPublish(t, { scriptOf });
  // 版本详情就绪后切到「发布」页签，等发布操作条出现再从页面点「发布」（沿既有发布用例的导航路径）
  await f.page.locator('#buildView .rel-detail').waitFor({ timeout: 30_000 });
  await f.page.locator('[data-step="release"]').click();
  const startBtn = f.page.locator('[data-rel-start]');
  await startBtn.waitFor({ timeout: 30_000 });
  await startBtn.click();
  // 等首轮发布以 EOTP 失败、失败面板出现「网页验证」按钮（执行轮询期间页面自刷新）
  await f.page.locator('[data-rel-webauth]').waitFor({ timeout: 60_000 });
  const state = await f.environment.http.request('GET', '/api/build-publish/state');
  assert.equal(state.status, 200, `发布状态查询应成功，实得：${state.status}`);
  const runId = state.json?.runs?.[0]?.id;
  assert.ok(runId, `应能从发布状态读到运行编号，实得：${JSON.stringify(state.json?.runs?.map((r) => r.id))}`);
  const run = state.json.runs[0];
  assert.equal(run.status, 'failed', `首轮发布应失败（EOTP），实得：${run.status}`);
  assert.equal((run.steps || []).some((s) => s.key === 'publish' && s.otpRequired), true, 'publish 步应带 otpRequired（网页验证入口前提）');
  return { f, runId };
}

// 读取发布运行记录（run.json 落盘事实；缺失返回 null）。
function f_readRun(runId) {
  try {
    return JSON.parse(liteFs.readFileSync(`${f_RUNS_ROOT}/${runId}/run.json`, 'utf8'));
  } catch (error) {
    assert.equal(error?.code, 'ENOENT', `读取运行记录失败：${error?.message}`);
    return null;
  }
}

// 等待运行收尾（succeeded / failed / canceled 任一终态）——限时自旋 + 断言收口（红灯统一为
// AssertionError，不用等待器超时错误，便于红绿灯核验区分「断言红灯」与「挂起/取消」）。
async function f_waitRunFinished(f, runId) {
  const deadline = Date.now() + 30_000;
  let run = null;
  while (Date.now() < deadline) {
    run = f_readRun(runId);
    if (run && /^(succeeded|failed|canceled)$/.test(run.status)) return run;
    await f_delay(300);
  }
  assert.match(run ? run.status : 'missing', /^(succeeded|failed|canceled)$/, `发布运行应收尾（进入 succeeded / failed / canceled），实得：${run ? run.status : 'missing'}`);
  return run;
}

// 读运行详情接口（等待期附带 otp 内存状态——页面等待面板的数据来源）。
async function f_readRunApi(f, runId) {
  const res = await f.environment.http.request('GET', `/api/build-publish/run/${encodeURIComponent(runId)}`);
  assert.equal(res.status, 200, `运行详情查询应成功，实得：${res.status} ${JSON.stringify(res.json)}`);
  return res.json?.run || null;
}

// 读整个构建视图文本（按钮与状态反馈文案都在其中）。
async function f_viewText(f) {
  return f.page.locator('#buildView').innerText();
}

/**
 * 场景：点击「网页验证」后立即给出进行中反馈（EXPECT-01）——按钮进入禁用/加载态，或页面出现
 * 含「已发起网页验证」/「正在获取验证网址」的状态提示；点击后页面进入等待态跟踪。
 * 输入：【文件】package.json 配置发布仓库；【边界】npm publish 回 EOTP 拒绝（publish 步带
 * otpRequired），script 交出网址后等待 5 秒再以退出 0 收尾（反馈窗口内接口一直在途）。
 * 【操作】从失败面板点击「网页验证」，2 秒观察窗口内检查反馈信号，随后等运行收尾。
 * 预期：2 秒内按钮禁用或出现进行中状态提示（红灯点：当前实现点击后无任何变化，接口返回前
 * 页面不更新）。
 * 单号：BUG-20261220-005（EXPECT-01）。
 */
test('SC-01 点击网页验证后立即出现进行中反馈', async function testWebAuthClickShowsImmediateFeedback(t) {
  // 输入：首轮发布恒回 EOTP；script 交出网址后等 5 秒收尾（观察窗口内接口在途）
  const { f, runId } = await f_openFailedRelease(t, { scriptOf: { openGraceMs: 5000, exitCode: 0 } });
  const webBtn = f.page.locator('[data-rel-webauth]');
  await webBtn.click();
  try {
    // 预期：2 秒观察窗口内出现任一进行中反馈信号——按钮禁用，或状态提示文案（限时自旋轮询，
    // 到点无信号即断言红灯，不用等待器超时错误）
    const deadline = Date.now() + 2_000;
    let signal = '';
    while (Date.now() < deadline && !signal) {
      if (await webBtn.count() === 1 && await webBtn.isDisabled()) signal = 'disabled';
      else if (/已发起网页验证|正在获取验证网址/.test(await f_viewText(f))) signal = 'status';
      else await f_delay(100);
    }
    assert.notEqual(signal, '', '点击「网页验证」后应立即出现进行中反馈（按钮禁用/加载态，或含「已发起网页验证」/「正在获取验证网址」的提示）');
  } finally {
    // script 收尾后运行收尾，页面在途请求清空再结束用例
    const run = await f_waitRunFinished(f, runId);
    assert.equal(run.status, 'succeeded', `完成验证后发布应成功收尾，实得：${run.status}（${run.error?.message || ''}）`);
  }
});

/**
 * 场景：验证网址出现时面板醒目提示并提供「打开验证页」入口与时效、手动说明（EXPECT-02）——
 * 点击后无需手动刷新页面。
 * 输入：【文件】package.json 配置发布仓库；【边界】npm publish 回 EOTP 拒绝，script 交出授权
 * 网址后等待 12 秒再以退出 0 收尾。【操作】点击「网页验证」，等面板呈现「打开验证页」入口，
 * 再逐项核对入口与说明。
 * 预期：无需刷新，约一个轮询周期内面板出现「打开验证页」链接（href 为验证网址、新标签打开）；
 * 页面含手动打开说明（「手动打开」/「在浏览器打开」）与时效说明（「有效」+ 分钟数）。
 * （红灯点：当前实现点击后面板全程不更新，等待面板只在手动刷新后出现，且无命名入口与说明。）
 * 单号：BUG-20261220-005（EXPECT-02）。
 */
test('SC-02 验证网址出现后面板醒目提示并提供打开验证页入口与说明', async function testWebAuthPanelShowsProminentOpenEntry(t) {
  const { f, runId } = await f_openFailedRelease(t, { scriptOf: { openGraceMs: 12_000, exitCode: 0 } });
  await f.page.locator('[data-rel-webauth]').click();
  try {
    // 预期 0：无需手动刷新，面板在一个轮询周期内呈现「打开验证页」入口（限时自旋轮询）
    const deadline = Date.now() + 20_000;
    let shown = false;
    while (Date.now() < deadline && !shown) {
      shown = (await f_viewText(f)).includes('打开验证页');
      if (!shown) await f_delay(500);
    }
    assert.equal(shown, true, '点击「网页验证」后无需刷新，验证网址出现后面板应呈现「打开验证页」入口（当前实现面板全程不更新，红灯点）');
    // 预期 1：入口为「打开验证页」链接，指向验证网址且新标签打开
    const openLink = f.page.getByRole('link', { name: '打开验证页' });
    assert.equal(await openLink.count(), 1, `面板应恰有一个「打开验证页」链接入口，实得：${await openLink.count()}`);
    assert.equal(await openLink.getAttribute('href'), f_AUTH_URL, `「打开验证页」应指向验证网址，实得：${await openLink.getAttribute('href')}`);
    assert.equal(await openLink.getAttribute('target'), '_blank', `「打开验证页」应新标签打开，实得：${await openLink.getAttribute('target')}`);
    // 预期 2：说明需要用户打开链接完成验证（手动打开语义）
    const txt = await f_viewText(f);
    assert.equal(/手动打开|在浏览器打开/.test(txt), true, `面板应含手动打开说明（「手动打开」/「在浏览器打开」），实得：${txt.slice(0, 300)}`);
    // 预期 3：说明链接有时效（含「有效」与分钟数）
    assert.equal(/有效/.test(txt) && /\d+\s*分钟/.test(txt), true, `面板应含时效说明（「有效」+ 分钟数），实得：${txt.slice(0, 300)}`);
  } finally {
    // script 收尾后运行收尾，页面在途请求清空再结束用例
    const run = await f_waitRunFinished(f, runId);
    assert.equal(run.status, 'succeeded', `完成验证后发布应成功收尾，实得：${run.status}（${run.error?.message || ''}）`);
  }
});

/**
 * 场景：等待期间显示已等待时长，且 otp 状态带发起时间、刷新后不归零（EXPECT-03）。
 * 输入：【文件】package.json 配置发布仓库；【边界】npm publish 回 EOTP 拒绝，script 交出授权
 * 网址后等待 12 秒再以退出 0 收尾。【操作】点击「网页验证」，等面板出现时长文案，再读运行详情
 * 核对 otp 发起时间。
 * 预期：面板出现「已等待 N 秒」或「剩余 N 秒」；运行详情 otp 状态带可解析的发起时间
 *（如 startedAt）——页面刷新或重进后时长按同一发起时间计算的数据前提。
 * （红灯点：当前实现 otp 只有 url/openFailed，无发起时间；面板也无任何时长文案。）
 * 单号：BUG-20261220-005（EXPECT-03）。
 */
test('SC-03 等待期间显示已等待时长且otp状态带发起时间', async function testWebAuthWaitingShowsElapsedWithStartTime(t) {
  const { f, runId } = await f_openFailedRelease(t, { scriptOf: { openGraceMs: 12_000, exitCode: 0 } });
  await f.page.locator('[data-rel-webauth]').click();
  try {
    // 预期 1：面板出现已等待/剩余时长文案（无需手动刷新；限时自旋轮询）
    const deadline = Date.now() + 20_000;
    let elapsedShown = false;
    while (Date.now() < deadline && !elapsedShown) {
      elapsedShown = /已等待\s*\d+\s*秒|剩余\s*\d+\s*秒/.test(await f_viewText(f));
      if (!elapsedShown) await f_delay(500);
    }
    assert.equal(elapsedShown, true, '等待面板应显示已等待时长（「已等待 N 秒」或「剩余 N 秒」）');
    // 预期 2：otp 状态带可解析的发起时间（刷新 / 重进后时长连续计算的数据前提）
    const run = await f_readRunApi(f, runId);
    assert.ok(run?.otp?.startedAt, `等待期运行详情 otp 应带发起时间（如 startedAt），实得：${JSON.stringify(run?.otp)}`);
    assert.equal(Number.isNaN(Date.parse(run.otp.startedAt)), false, `发起时间应为可解析的时间值，实得：${JSON.stringify(run.otp.startedAt)}`);
  } finally {
    // script 收尾后运行收尾，页面在途请求清空再结束用例
    const run = await f_waitRunFinished(f, runId);
    assert.equal(run.status, 'succeeded', `完成验证后发布应成功收尾，实得：${run.status}（${run.error?.message || ''}）`);
  }
});

/**
 * 场景：链接已交出但未在有效期内完成验证（npm 轮询 done 接口 404 退出）时，失败信息说明真实
 * 原因并给出重试/改用验证码指引（EXPECT-04）。
 * 输入：【文件】package.json 配置发布仓库；【边界】npm publish 回 EOTP 拒绝，script 交出授权
 * 网址后以真实形状的 E404（GET /-/v1/done 404）退出 1。【操作】启动发布等 EOTP 失败，请求网页
 * 验证并等运行收尾。
 * 预期：运行失败收尾（kind 为 web-auth）；失败信息含「验证链接」与「有效期内」语义，并含
 * 「重试」与「验证码」指引（红灯点：当前实现为「网页验证未完成：npm error code E404；…」，
 * 既无真实原因也无指引）。
 * 单号：BUG-20261220-005（EXPECT-04）。
 */
test('SC-04 链接过期退出的失败信息说明真实原因并给出指引', async function testWebAuthTimeoutMessageExplainsRealCause(t) {
  // 输入：script 交出网址后约 1 秒以 E404 收尾（链接未在有效期内被打开的真实形态）
  const { f, runId } = await f_openFailedRelease(t, { scriptOf: { urlDelayMs: 300, openGraceMs: 800, exitCode: 1, stderr: f_NPM_DONE_E404_STDERR } });
  // 输入：请求网页验证并等收尾（接口在验证结束时返回）
  const web = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/web-auth`, {});
  assert.equal(web.status, 200, `网页验证请求应受理，实得：${web.status} ${JSON.stringify(web.json)}`);
  const run = web.json?.run || (await f_waitRunFinished(f, runId));
  // 基线：链接已交出（script 输出含授权提示）且运行失败收尾
  assert.equal(run.status, 'failed', `链接未完成验证时运行应失败收尾，实得：${run.status}`);
  assert.equal(run.error?.kind, 'web-auth', `运行错误 kind 应为 web-auth，实得：${run.error?.kind}`);
  const msg = String(run.error?.message || '');
  // 预期 1：说明真实原因——点名验证链接并表达未在有效期内完成验证
  assert.ok(msg.includes('验证链接'), `失败信息应点名验证链接，实得：${msg}`);
  assert.ok(msg.includes('有效期内'), `失败信息应说明链接时效语义（有效期内），实得：${msg}`);
  // 预期 2：给出后续指引——可重试网页验证或改用验证码
  assert.ok(msg.includes('重试') && msg.includes('验证码'), `失败信息应给出重试/改用验证码指引，实得：${msg}`);
});
