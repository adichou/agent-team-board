// BUG-20261215-010 npm 两步验证「浏览器验证」在 macOS 27 上立即失败：看板以默认 stdio（pipe，
// libuv 实现为 Unix 套接字对）启动 macOS 的 script 命令，新版 script 对套接字 stdin 启动即报
// 「tcgetattr/ioctl: Operation not supported on socket」退出——npm 根本没被启动，面板却兜底误报
// 「该账号可能仅支持验证器验证码」。两个红灯用例（EXPECT-01 / EXPECT-02）：script 命令不在
// litenvi 命令集内（OS 特有命令），本文件注册「行为忠实」的用户级 script——按真实 macOS 27
// script 的关键行为分叉：stdin 被接管（pipe）时启动即失败（复现 Bug 形态），stdin 未接管
// （ignore）时把 npm 挂进伪终端（嵌套 spawn）。npm 仍是唯一业务替身：用户级 npm（/mock/bin，
// PATH 序先于系统命令——即「夹具目录前置 PATH」的 litenvi 形态）只接管 script 转发的网页验证
// 形态（argv 带 --browser=false），其余 npm 调用（pack / view / 首次直接发布）转发系统命令。
// 首次发布流程的 EOTP 回包钩子因此挂系统 npm 绝对路径（f_SYSTEM_NPM）：用户级命令的注册表
// 条目跨卷复位存活，上一例注册后 mgr.command('npm') 配置寻址会命中陈旧条目（文件已清、执行
// 寻址会跳过它，但配置寻址不会），绝对路径寻址不受遮蔽污染。发布流程其余边界沿用
// REQ-20261210-005 用例装配：git 远端用 publish-remote 在「git 命令」边界模拟，看板前后端
// 生产逻辑不打桩。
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
// 系统 npm 命令（node 命令集）在命令系统卷内的注册路径：配置寻址经绝对路径取得，不受用户级
// 同名命令遮蔽（lite-cmd-node f_NODE_COMMAND_PATH 同款路径口径）
const f_SYSTEM_NPM = '/mock-cmd/usr/local/bin/npm';
// 真实 npm 在无终端环境被 EOTP 拒绝时的错误输出（REQ-20261210-005 实测原样形态）
const f_EOTP_STDERR = [
  'npm error code EOTP',
  'npm error This operation requires a one-time password from your authenticator.',
  'npm error You can provide a one-time password by passing --otp=<code> to the command you ran.',
  'npm error If you already provided a one-time password then it is likely that you either typoed it, or it timed out. Please try again.',
].join('\n');
// 网页验证路径 npm 打印的验证网址（实测结论：「Authenticate your account at:」下一行是网址）
const f_AUTH_URL = 'https://www.npmjs.com/auth/cli/otp-bug-20261215-010';
// macOS 27.0.1 的 script 以 pipe stdin 启动时的真实报错行（BUG-20261215-010 README 实测逐字）
const f_SCRIPT_STDERR = 'script: tcgetattr/ioctl: Operation not supported on socket';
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

function f_runId(f) {
  return f.requests('POST', '/api/build-publish/from-build')[0].serverResponse.json.run.id;
}

const f_runsRoot = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_runJson = (f, runId) => JSON.parse(f.environment.fs.readTextFile(`${f_runsRoot}/${runId}/run.json`));
const f_status = f => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));

// 在系统 npm 命令边界挂钩子（绝对路径寻址，理由见文件头）：publish 调用逐次记录 argv 并按
// byCall(序号, call) 回包；其余命令回落内置。钩子经 t_after 复位（句柄配置不随内存世界复位
// 而消失）。
function f_hookNpm(t, byCall) {
  const npm = mgr.command(f_SYSTEM_NPM);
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
// 断言面板存在。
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

/**
 * 本单核心夹具：注册「行为忠实」的 script 用户级命令 + npm 网页验证替身，复现并验收本单根因。
 * 注册时机在 EOTP 面板出现之后：首次直接发布（pack / view / publish）全部发生在注册前，走
 * 系统 npm 命令与既有钩子机制；注册后只有 script 转发的嵌套 npm 调用。
 * script 按 macOS 27 真实形态分叉（scriptCalls 记录每次调用的 argv）：stdin 被接管（子进程
 * stdio[0] 为 pipe，实现侧 proc.stdin 非 null）时输出真实报错行并以退出码 1 结束——npm 未被
 * 启动；stdin 未接管（ignore，proc.stdin 为 null）时嵌套 spawn npm 替身并转发输出、信号与
 * 退出码。npm 替身（--browser=false 网页验证形态）输出验证网址后挂起等待闸门（模拟用户在
 * 浏览器完成验证），放行后输出成功行退出 0；其余形态转发系统 npm。webNpmStarts 记录网页验证
 * 形态的 npm 启动次数（「npm 是否被启动」的独立观测）。返回 { scriptCalls, webNpmStarts,
 * release }；release 兜底放行，防止用例中断时闸门永不兑现挂住等待链。
 */
function f_installFaithfulScript(t, { url = f_AUTH_URL } = {}) {
  const scriptCalls = [];
  let webNpmStarts = 0;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  mgr.t_defineUserCommand('npm', {
    async i_run(argv, ctx, proc) {
      if (!argv.includes('--browser=false')) {
        // 非网页验证形态（pack / view / 直接发布）：转发系统 npm（内置模拟与钩子机制不变）
        const inner = liteChildProcess.spawn(f_SYSTEM_NPM, argv, { cwd: ctx.cwd(), env: ctx.env });
        inner.stdout.on('data', chunk => proc.stdout.write(chunk));
        inner.stderr.on('data', chunk => proc.stderr.write(chunk));
        inner.once('close', (code, signal) => {
          proc.emit('exit', code, signal);
          proc.emit('close', code, signal);
        });
        return;
      }
      // script 转发的网页验证形态：交出验证网址、等待用户完成（闸门）、成功退出
      webNpmStarts++;
      if (url) proc.stdout.write(`Authenticate your account at:\n${url}\n`);
      await gate;
      proc.stdout.write('+ release-demo@1.2.3\n');
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
  mgr.t_defineUserCommand('script', {
    async i_run(argv, ctx, proc) {
      scriptCalls.push([...argv]);
      if (proc.stdin) {
        // stdin 被接管：macOS 27 的 script 对套接字 / 管道 stdin 启动即失败，npm 未被启动
        proc.stderr.write(`${f_SCRIPT_STDERR}\n`);
        proc.emit('exit', 1, null);
        proc.emit('close', 1, null);
        return;
      }
      // stdin 未接管：script 正常启动，把 npm 挂进伪终端（替身），转发输出 / 信号 / 退出码
      const npm = liteChildProcess.spawn('npm', argv.slice(2), { cwd: ctx.cwd(), env: ctx.env });
      npm.stdout.on('data', chunk => proc.stdout.write(chunk));
      npm.stderr.on('data', chunk => proc.stderr.write(chunk));
      ctx.onSignal(name => {
        npm.kill(name);
        return true;
      });
      npm.once('close', (code, signal) => {
        proc.emit('exit', code, signal);
        proc.emit('close', code, signal);
      });
    },
  });
  t.after(() => release());
  return { scriptCalls, get webNpmStarts() { return webNpmStarts; }, release };
}

/**
 * script 自身启动失败形态夹具（EXPECT-01 异常分支）：script 输出真实报错行后立即退出 1，
 * 没有任何 npm 输出——npm 未被启动。文案分流（本单新行为）应把它与「npm 已启动但无网址」
 * 区分开。不注册 npm 替身：本形态下 script 未启动 npm，网页验证路径不应有任何 npm 调用。
 */
function f_installFailingScript(t) {
  const scriptCalls = [];
  mgr.t_defineUserCommand('script', {
    async i_run(argv, ctx, proc) {
      scriptCalls.push([...argv]);
      proc.stderr.write(`${f_SCRIPT_STDERR}\n`);
      proc.emit('exit', 1, null);
      proc.emit('close', 1, null);
    },
  });
  return { scriptCalls };
}

/**
 * 场景：网页验证冒烟——看板启动 script 时不得接管其标准输入（ignore），script 得以启动并把
 * npm 挂进伪终端；npm 交出的验证网址在等待期间呈现为链接，用户完成验证（闸门放行）后 npm
 * 自动继续上传、运行落盘成功。这是修复后「任何启动方式下浏览器验证可用」（EXPECT-02）与
 * 「拿到网址并等待完成」（EXPECT-01 正常）的合并验收；修复前 script 因 stdin 被接管而启动即
 * 失败（tcgetattr/ioctl），网址永不呈现——本用例红灯。
 * 输入：【界面】EOTP 面板点击网页验证；【边界】忠实 script 夹具按 stdin 形态分叉；npm 替身
 * 输出网址后挂起，闸门放行后退出 0。
 * 预期：命令账本中 script 调用恰一次、stdio[0] 为 ignore、形态 -q /dev/null npm …；等待期间
 * 网址链接可见且指向验证网址；放行后主按钮变已发布、运行成功落盘；直接 npm 发布恰好一次。
 * 单号：BUG-20261215-010（EXPECT-01 / EXPECT-02）。
 */
test('SC-1-01 网页验证冒烟 script 启动交出网址并自动完成上传', async function testWebAuthSmokeFaithfulScriptDeliversUrlAndSucceeds(t) {
  const { f, publishes, panel } = await f_openEotpPanel(t, () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }));
  const web = f_installFaithfulScript(t, { url: f_AUTH_URL });
  // 输入：点击「用安全密钥完成验证（浏览器验证）」
  await panel.locator('[data-rel-otp-web]').click();
  // 预期 1：script 被启动（stdin 未接管——修复前 pipe 形态下 script 报 tcgetattr/ioctl 退出，
  // 面板只落误导提示；此处以命令账本锁定启动事实与 spawn 形态）
  await expect.poll(() => web.scriptCalls.length, { timeout: 10000, message: '网页验证应发起一次终端内 npm 发布' }).toBe(1);
  const scriptCall = liteChildProcess.t_calls().find(call => call.command === 'script');
  assert.ok(scriptCall, '命令账本应记录 script 调用');
  assert.equal(scriptCall.options.stdio?.[0], 'ignore', 'script 的标准输入必须不接管（ignore）：接管形态在 macOS 27 上让 script 启动即失败（本单根因）');
  assert.deepEqual(web.scriptCalls[0].slice(0, 3), ['-q', '/dev/null', 'npm'], 'script 形态应为 -q /dev/null npm …');
  assert.equal(web.scriptCalls[0].includes('--browser=false'), true, '必须禁用 npm 自行打开浏览器（--browser=false）');
  // 预期 2：等待期间 npm 交出的验证网址呈现为链接（script 启动成功的用户可见结果）
  const urlLink = f.page.locator('[data-rel-otp-url] a');
  await expect(urlLink, '等待期间应呈现验证网址链接').toBeVisible({ timeout: 15000 });
  assert.equal(await urlLink.getAttribute('href'), f_AUTH_URL, '链接应指向 npm 验证网址');
  // 输入：用户在浏览器完成安全密钥验证（放行闸门，npm 成功退出）
  web.release();
  // 预期 3：npm 退出 0 后自动继续上传并成功落盘；直接 npm 发布恰好一次（网页验证的重试由 npm 内部完成）
  await expect(f.page.locator('[data-rel-publish]'), '网页验证完成后应标记已发布').toHaveText('已发布', { timeout: 15000 });
  assert.equal(publishes.length, 1, '直接 npm 发布调用恰好一次');
  assert.equal(web.webNpmStarts, 1, '网页验证路径的 npm 应恰被 script 启动一次');
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'succeeded', '运行应落盘成功');
  assert.ok(f_status(f).release?.confirmedAt, '版本应落盘已发布');
  // 预期 4：script 恰好启动一次，无重复启动
  assert.equal(web.scriptCalls.length, 1, 'script 恰好启动一次');
});

/**
 * 场景：script 自身启动失败（npm 未被启动、输出里只有 script 的报错行）时，面板给出「终端
 * 包装命令启动失败」的明确提示与终端替代做法，不再兜底误报「该账号可能仅支持验证器验证码」；
 * 验证码入口保持可用（可就地改走验证码）。修复前两类失败混为一谈、一律附误导提示——本用例
 * 红灯。
 * 输入：【界面】EOTP 面板点击网页验证；【边界】script 夹具输出真实报错行后立即退出 1，无任何
 * npm 输出。
 * 预期：面板错误区含「无法启动终端包装命令 script」与终端替代做法、不含「该账号可能仅支持
 * 验证器验证码」；面板保留且验证码输入与提交可用；运行失败终态、otpRequired 标记保留、
 * script 恰好一次且 npm 未被网页验证路径启动。
 * 单号：BUG-20261215-010（EXPECT-01 异常—script 自身启动失败）。
 */
test('SC-2-01 script 启动失败给出明确提示不误报账号不支持', async function testScriptStartupFailureShowsDistinctGuidance(t) {
  const { f, publishes, panel } = await f_openEotpPanel(t, () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }));
  const web = f_installFailingScript(t);
  // 输入：点击网页验证（script 未启动 npm 即报错退出）
  await panel.locator('[data-rel-otp-web]').click();
  await expect.poll(() => web.scriptCalls.length, { timeout: 10000, message: '网页验证应发起一次终端内 npm 发布' }).toBe(1);
  // 等待失败结果经页面轮询刷新到面板错误区（只要出现文案即视为结果已落库；文案内容用同步
  // 断言核对，红灯以 ERR_ASSERTION 判定）
  await expect.poll(async () => (await panel.locator('[data-rel-otp-error]').textContent().catch(() => '')) || '', { timeout: 15000, message: '网页验证失败结果应呈现到面板错误区' }).not.toBe('');
  // 预期 1：面板错误区为「终端包装命令启动失败」的明确提示（含报错行与终端替代做法）
  const errorText = (await panel.locator('[data-rel-otp-error]').textContent()).trim();
  assert.ok(errorText.includes('无法启动终端包装命令 script'), `script 启动失败应给出明确提示，实际：${errorText}`);
  assert.ok(errorText.includes('tcgetattr/ioctl: Operation not supported on socket'), `提示应含 script 的报错行，实际：${errorText}`);
  assert.ok(errorText.includes('请在终端执行 npm publish 完成验证'), `提示应给出终端替代做法，实际：${errorText}`);
  // 预期 2：不再误报「该账号可能仅支持验证器验证码」（本次失败与账号能力无关）
  assert.equal(errorText.includes('该账号可能仅支持验证器验证码'), false, `script 启动失败不得误报为账号不支持，实际：${errorText}`);
  // 预期 3：面板保留且验证码入口保持可用（可就地改走验证码方式）
  await expect(panel, '失败后面板应保留').toBeVisible();
  await expect(panel.locator('[data-rel-otp-code]'), '验证码输入应保持可用').toBeEnabled();
  await expect(panel.locator('[data-rel-otp-submit]'), '验证码提交应保持可用').toBeEnabled();
  // 预期 4：运行失败终态、otpRequired 标记保留；script 恰好一次、npm 未被启动（直接发布仍只有
  // 首次被拒的一次）
  const run = f_runJson(f, f_runId(f));
  assert.equal(run.status, 'failed', '运行应为失败终态');
  assert.equal(run.steps.find(step => step.key === 'npm').otpRequired, true, 'npm 步骤应保留 otpRequired 标记');
  assert.equal(web.scriptCalls.length, 1, 'script 恰好启动一次');
  assert.equal(publishes.length, 1, 'npm 未被网页验证路径启动（仅首次被拒的直接发布一次）');
});
