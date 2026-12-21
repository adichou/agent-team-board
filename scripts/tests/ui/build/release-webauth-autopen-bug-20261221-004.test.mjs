// BUG-20261221-004 网页验证自动打开浏览器的服务契约用例：黑盒经 lite 链驱动生产前后端，
// 直接请求发布运行接口并读运行记录与 otp 状态观察，不开页面。验收点：npm 交出授权链接后
// 看板在服务端主动用系统默认浏览器打开链接（恰一次、地址正确、轮询不重复）；打开失败不
// 使发布失败、otp 状态带打开失败标记（页面据此提示手动打开）；链接未交出前不打开。
// 环境边界：npm 命令（test / view / publish / whoami）在命令边界打桩；script 终端包装命令与
// macOS 打开命令 open 经 mgr.t_defineUserCommand 注册用户级命令（输出、退出与失败可控）；
// git 推送挂测试远端。网址按现行隐私口径只经内存与 stdout 流转，用例从 open 命令的 argv
// 观察看板实际打开的地址。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { setTimeout as liteSetTimeout } from 'litenvi-node/lite-timer.mjs';
import { i_CONFIG_FILE, i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';
import { i_npmViewReplies } from '../../lib/npm-view-replies.mjs';

const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_REGISTRY = 'https://registry.example.test/';
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE'];
// 无终端环境真实 npm 被 EOTP 拒绝的输出（REQ-20261210-005 实测形态）
const f_EOTP_STDERR = [
  'npm error code EOTP',
  'npm error This operation requires a one-time password from your authenticator.',
  'npm error You can provide a one-time password by passing --otp=<code> to the command you ran.',
].join('\n');
// 网页验证网址示例（npm 网页授权的真实地址形态）
const f_AUTH_URL = 'https://www.npmjs.com/auth/cli/6f1e0c92-7a44-4d5e-9b21-8ac3f7d20e15';
// script 里 npm 的真实输出形状：notice 噪声在前、授权提示与网址在后（BUG-20261221-004 现象的实测形状）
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
// npm 网页验证未完成（非零退出）时的真实输出形状（账号不支持网页验证的回退口径）：护栏场景
//（链接未交出不打开，UC-02）无红灯登记用例，不在此备料；需要时由开发按 EOTP 实测形态自备。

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

// 装配：发布文档、版本计划（2.0.2）与已合入条目种子，package.json 带 publishConfig.registry 并
// 真实提交进 main（dev 指向同一提交并检出）；npm 按脚本回包；git 推送挂测试远端。
async function f_openPublish(t) {
  let remote = null;
  const f = await i_openBoard(t, { git: false, seed(fs) {
    // 上架目标 npm（项目级配置）：publish 步按 npm 目标执行上传
    fs.writeFileSync(i_CONFIG_FILE, JSON.stringify({ version: 1, revision: 1, releaseTargets: { project: 'npm' } }));
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/version.json`, JSON.stringify(f_VERSION));
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    // BUG-20261220-006：发布后仓库核对查询（带 --registry 的精确版本、裸包名元数据、校验值字段）
    // 由共用助手应答——发布前冲突检查仍回 E404，发布后核对回版本可见与运行产物一致的真实摘要；
    // 网页验证退出 0 后的核对查询不再把成功误判为版本缺失。
    const viewReplies = i_npmViewReplies({ name: 'release-demo', version: f_VERSION.version, runsRoot: f_RUNS_ROOT });
    npm.t_onRun(async (call) => {
      const [action] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const verifyReply = viewReplies.view(call);
        if (verifyReply) return verifyReply;
        const target = String(call.argv[1] || '');
        if (target.includes(`@${f_VERSION.version}`)) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test') return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      if (action === 'publish') return { status: 1, stdout: '', stderr: f_EOTP_STDERR };
      if (action === 'whoami') return { status: 0, stdout: 'tester\n', stderr: '' };
      return undefined;
    });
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

// 注册 script 用户级命令：模拟带伪终端的 npm 发布——notice 噪声在前，随后交出（或不交出）
// 授权网址，再等待 openGraceMs 给实现留打开窗口，最后按 exitCode 收尾。calls.script 记录每次调用。
function f_installScriptStub(t, { url = f_AUTH_URL, openGraceMs = 1200, exitCode = 0, stderr = '' } = {}) {
  const calls = { script: [] };
  mgr.t_defineUserCommand('script', {
    async i_run(argv, ctx, proc) {
      calls.script.push([...argv]);
      proc.stdout.write(`${f_NPM_NOTICE_NOISE}\n`);
      await f_delay(150);
      if (url) proc.stdout.write(`Authenticate your account at:\n${url}\n`);
      await f_delay(openGraceMs);
      if (stderr) proc.stderr.write(`${stderr}\n`);
      proc.emit('exit', exitCode, null);
      proc.emit('close', exitCode, null);
    },
  });
  return calls;
}

// 注册 macOS 打开命令 open 的用户级替身：记录每次调用 argv；fail 为真时以报错退出 1。
// 同时提供同步面（i_runSync）——实现无论经异步 spawn 还是同步调用都在命令边界被接管。
function f_installOpenStub({ fail = false } = {}) {
  const calls = [];
  mgr.t_defineUserCommand('open', {
    i_run(argv, ctx, proc) {
      calls.push([...argv]);
      if (fail) {
        proc.stderr.write('open: 找不到指定的文件或目录\n');
        proc.emit('exit', 1, null);
        proc.emit('close', 1, null);
        return;
      }
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
    i_runSync(argv) {
      calls.push([...argv]);
      if (fail) return { status: 1, stdout: '', stderr: 'open: 找不到指定的文件或目录' };
      return { status: 0, stdout: '', stderr: '' };
    },
  });
  return calls;
}

// 创建发布运行草稿并直接启动（新契约：不再有独立检查与二次确认）。
async function f_startPublish(f) {
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION.id, version: f_VERSION.version });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  assert.equal(started.status, 200, `点发布应直接启动动作清单，实得：${started.status} ${JSON.stringify(started.json)}`);
  return runId;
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

// 等待运行收尾（succeeded / failed / canceled 任一终态）。
async function f_waitRunFinished(f, runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '发布运行应收尾（进入 succeeded / failed / canceled）' }).toMatch(/^(succeeded|failed|canceled)$/);
  return f_readRun(runId);
}

// 读运行详情接口（等待期附带 otp 内存状态——现行口径，网页验证等待中的查询出口）。
async function f_readRunApi(f, runId) {
  const res = await f.environment.http.request('GET', `/api/build-publish/run/${encodeURIComponent(runId)}`);
  assert.equal(res.status, 200, `运行详情查询应成功，实得：${res.status} ${JSON.stringify(res.json)}`);
  return res.json?.run || null;
}

// 首轮发布以 EOTP 失败、publish 步带 otpRequired（网页验证入口的公共前提）。
async function f_prepareEotpRun(f) {
  const runId = await f_startPublish(f);
  const failed = await f_waitRunFinished(f, runId);
  const publishStep = (failed.steps || []).find((s) => s.key === 'publish');
  assert.equal(publishStep?.otpRequired, true, `首轮发布应以 EOTP 失败并带 otpRequired，实得：${publishStep?.status}（${publishStep?.error || ''}）`);
  return runId;
}

/**
 * 场景：npm 交出授权网址后，看板在服务端主动用系统默认浏览器打开该网址——恰一次、地址正确，
 * 页面对运行状态的轮询刷新不导致重复打开；用户在浏览器完成验证后发布照常成功收尾。
 * 输入：【文件】package.json 配置发布仓库；【边界】npm publish 回 EOTP 拒绝（publish 步带
 * otpRequired），script 用户命令交出真实形状的授权网址后等待、以退出 0 表示用户完成验证；
 * open 用户命令记录调用并回成功。【操作】启动发布等 EOTP 失败，发起网页验证（不等请求返回），
 * 轮询运行详情等 otp 网址出现，再多查数次运行详情模拟页面轮询，等运行收尾。
 * 预期：open 恰被调用一次且参数带解析出的授权网址；多次轮询后 open 仍只有一次；运行成功收尾。
 * 单号：BUG-20261221-004（EXPECT-01 / EXPECT-02）。
 */
test('SC-1 网页验证交出链接后看板主动打开浏览器恰一次且轮询不重复', async function testWebAuthAutoOpensBrowserOnce(t) {
  // 输入：首轮发布恒回 EOTP；script 交出授权网址后等 1.2 秒再以退出 0 收尾（用户完成验证）；
  // open 替身记录调用
  const f = await f_openPublish(t);
  const scriptCalls = f_installScriptStub(t, { url: f_AUTH_URL, openGraceMs: 1200, exitCode: 0 });
  const openCalls = f_installOpenStub({ fail: false });
  const runId = await f_prepareEotpRun(f);
  // 输入：发起网页验证（请求返回即运行收尾，故不等待，先轮询观察等待期）
  const webRequest = f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/web-auth`, {});
  let webResponse = null;
  try {
    await expect.poll(async () => {
      const run = await f_readRunApi(f, runId);
      return run?.otp?.url || '';
    }, { timeout: 15_000, message: '网页验证等待期应经运行详情附交授权网址' }).toBe(f_AUTH_URL);
    // 输入：模拟页面轮询——网址出现后再连续查询运行详情三次
    for (let i = 0; i < 3; i += 1) await f_readRunApi(f, runId);
    const polledOpenCount = openCalls.length;
    // 预期 1：链接交出后看板主动打开——恰一次、地址为解析出的授权网址（红灯点：当前实现
    // 从不打开，本断言得到 0 次；修复后须恰好 1 次）
    assert.equal(polledOpenCount, 1, `看板应恰好打开一次浏览器，实得：${polledOpenCount} 次（${JSON.stringify(openCalls)}）`);
    assert.ok(openCalls[0]?.includes(f_AUTH_URL), `打开命令参数应带授权网址，实得：${JSON.stringify(openCalls[0])}`);
    // 预期 2：页面轮询刷新不重复打开——多查三次后打开次数不变
    assert.equal(openCalls.length, polledOpenCount, `页面轮询不得触发重复打开，实得：轮询前 ${polledOpenCount} 次、轮询后 ${openCalls.length} 次`);
  } finally {
    // 网页验证请求在用例结束前收口（script 以退出 0 收尾后请求即返回），不留在途请求
    webResponse = await webRequest;
  }
  // 预期 3：用户在浏览器完成验证后发布照常成功收尾（打开动作不得破坏上传链路）
  const run = webResponse.json?.run || (await f_waitRunFinished(f, runId));
  assert.equal(run.status, 'succeeded', `网页验证完成后发布应成功收尾，实得：${run.status}（${run.error?.message || ''}）`);
  assert.equal(scriptCalls.script.length, 1, `script 应恰好发起一次，实得：${scriptCalls.script.length}`);
});

/**
 * 场景：系统打开命令失败（命令报错退出非 0）时，发布不因此失败——等待继续、用户仍可用页面
 * 链接手动完成验证，otp 状态附带打开失败标记供页面提示「请手动打开」。
 * 输入：【文件】package.json 配置发布仓库；【边界】npm publish 回 EOTP 拒绝，script 交出授权
 * 网址后等待并以退出 0 收尾；open 替身以报错退出 1。【操作】发起网页验证，轮询运行详情先等
 * 运行重启进入 running（避免读到首轮 EOTP 的旧 failed 终态），再在等待期反复读运行详情收集
 * otp 状态直到出现打开失败标记（此时 open 已被尝试），最后等运行收尾。
 * 预期：等待期 otp 状态出现打开失败标记；open 恰被调用一次；运行最终成功收尾（打开失败只留
 * 提示，不改变发布结果）。
 * 单号：BUG-20261221-004（EXPECT-04）。
 */
test('SC-2 打开浏览器失败不阻断发布且otp状态带打开失败标记', async function testWebAuthOpenFailureKeepsPublishAlive(t) {
  // 输入：open 替身以报错退出 1；script 正常交出网址并以退出 0 收尾
  const f = await f_openPublish(t);
  f_installScriptStub(t, { url: f_AUTH_URL, openGraceMs: 1500, exitCode: 0 });
  const openCalls = f_installOpenStub({ fail: true });
  const runId = await f_prepareEotpRun(f);
  // 输入：发起网页验证，等待期反复读运行详情收集 otp 状态（页面提示的数据来源）
  const webRequest = f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/web-auth`, {});
  const otpStates = [];
  try {
    // 先等运行重启进入 running：首轮 EOTP 失败后 run.json 落着旧 failed 终态，若直接等终态
    // 会在网页验证尚未重启运行时立刻读到旧 failed 提前退出轮询（otpStates 恒空）
    await expect.poll(async () => (await f_readRunApi(f, runId))?.status || '', {
      timeout: 15_000, interval: 100, message: '发起网页验证后运行应先重启进入 running',
    }).toBe('running');
    // 等待期反复读运行详情收集 otp 状态，直到出现打开失败标记（标记出现即 open 已被尝试过，
    // 断言时机由此落在链接解析与打开尝试之后）
    await expect.poll(async () => {
      const run = await f_readRunApi(f, runId);
      if (run?.otp) otpStates.push(run.otp);
      return otpStates.some((otp) => otp.openFailed === true);
    }, { timeout: 20_000, interval: 100, message: '等待期 otp 状态应出现打开失败标记' }).toBe(true);
    // 预期 1：打开命令确实被尝试过（解析到链接后主动发起）——红灯点：当前实现从不打开，
    // 本断言得到 0 次
    assert.equal(openCalls.length, 1, `打开命令应恰好尝试一次，实得：${openCalls.length} 次（${JSON.stringify(openCalls)}）`);
    assert.ok(openCalls[0]?.includes(f_AUTH_URL), `打开命令参数应带授权网址，实得：${JSON.stringify(openCalls[0])}`);
    // 预期 2：等待期 otp 状态带打开失败标记（当前实现没有该标记与打开动作，
    // 收集到的 otp 状态里永远不会出现打开失败）
    assert.equal(otpStates.some((otp) => otp.openFailed === true), true, `otp 状态应带打开失败标记供页面提示手动打开，实得：${JSON.stringify(otpStates)}`);
    // 预期 3：打开失败不阻断发布——用户用页面链接手动完成验证后运行成功收尾
    const finished = await f_waitRunFinished(f, runId);
    assert.equal(finished.status, 'succeeded', `打开失败后发布应照常成功收尾，实得：${finished.status}（${finished.error?.message || ''}）`);
    assert.equal(String(finished.error?.message || '').includes('打开'), false, `打开失败不得使发布失败留痕，实得：${finished.error?.message || '（无错误）'}`);
  } finally {
    // 网页验证请求在用例结束前收口（运行收尾后请求即返回），不留在途请求
    await webRequest;
  }
});
