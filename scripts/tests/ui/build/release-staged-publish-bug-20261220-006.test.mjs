// BUG-20261220-006 npm 暂存发布提前判定成功的服务契约用例：黑盒经 lite 链驱动生产前后端，直接
// 请求发布运行接口并读运行记录观察，不开页面。验收点：npm 上传命令退出 0 不等于发布成功——
// publish 步判定成功前先向仓库核对版本可见（含 dist-tags 与校验值）；版本尚未可见时呈现
// 「已上传，等待仓库生效」中间状态并自动轮询，不误报「尚未发布」、不重复上传；校验值不一致
// 如实提示失败；npm 生成的占位版本在结果中提示且不自动删除。
// 红灯口径：现行实现把「npm 进程退出 0」直接当成功（三个出口：直接发布、验证码重试、网页验证），
// 全程不查询仓库——五个用例在现行实现下全部红灯；修复落地后转绿。
// 环境边界：npm 命令（test / view / publish）在命令边界打桩，view 的应答由共用助手
// scripts/tests/lib/npm-view-replies.mjs 提供（发布前冲突检查回 E404、发布后核对应答可见性与
// 真实产物摘要、门控延迟可见）；script 终端包装命令经 mgr.t_defineUserCommand 注册用户级命令
//（退出码可控）；git 推送挂测试远端。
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
const f_PACKAGE = 'release-demo';
// npm 暂存发布生成的占位版本（BUG-20261220-006 README 实测：包仓库为暂存建包生成 0.0.0-stage）
const f_PLACEHOLDER = '0.0.0-stage';
// 无终端环境真实 npm 被 EOTP 拒绝的输出（REQ-20261210-005 实测形态）
const f_EOTP_STDERR = [
  'npm error code EOTP',
  'npm error This operation requires a one-time password from your authenticator.',
  'npm error You can provide a one-time password by passing --otp=<code> to the command you ran.',
].join('\n');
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

const f_manifest = (version) => `${JSON.stringify({ name: f_PACKAGE, version, private: true, publishConfig: { registry: f_REGISTRY }, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
const f_lock = (version) => `${JSON.stringify({ name: f_PACKAGE, version, lockfileVersion: 3, requires: true, packages: { '': { name: f_PACKAGE, version } } }, null, 2)}\n`;

// 装配：发布文档、版本计划（2.0.2）与已合入条目种子，package.json 带 publishConfig.registry 并
// 真实提交进 main（dev 指向同一提交并检出）；npm 按脚本回包（view 应答走共用核对助手）；git
// 推送挂测试远端。publishOf 回 npm publish 的回包；viewReplies 为共用应答句柄（可门控可见性）；
// configExtra 逐键并进发布配置（如 npmVerifyTimeoutMs，默认不传不影响既有用例）。
async function f_openPublish(t, { publishOf = null, viewReplies = null, configExtra = null } = {}) {
  const state = { npmCalls: [], scriptCalls: [] };
  const f = await i_openBoard(t, { git: false, seed(fs) {
    // 上架目标 npm（项目级配置）：publish 步按 npm 目标执行上传
    fs.writeFileSync(i_CONFIG_FILE, JSON.stringify({ version: 1, revision: 1, releaseTargets: { project: 'npm' }, ...(configExtra || {}) }));
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/version.json`, JSON.stringify(f_VERSION));
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    const remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    npm.t_onRun(async (call) => {
      const [action] = call.argv;
      state.npmCalls.push([action, ...call.argv.slice(1)]);
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const reply = viewReplies ? viewReplies.view(call) : null;
        if (reply) return reply;
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' }; // 依赖版本查询回包（依赖检查步）
      }
      if (action === 'test') return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      if (action === 'publish') return publishOf ? publishOf(call) : null;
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
  return { ...f, state };
}

// 注册 script 用户级命令：模拟带伪终端的 npm 发布（网页验证路径），按 exitCode 收尾并记录调用。
function f_installScriptStub(t, { exitCode = 0 } = {}) {
  const calls = [];
  mgr.t_defineUserCommand('script', {
    async i_run(argv, ctx, proc) {
      calls.push([...argv]);
      proc.stdout.write(`npm notice \nnpm notice 📦 ${f_PACKAGE}@${f_VERSION.version}\n`);
      proc.emit('exit', exitCode, null);
      proc.emit('close', exitCode, null);
    },
  });
  return calls;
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

// 读 publish 步（运行记录里的步骤对象；缺失返回 null）。
function f_publishStepOf(run) {
  return (Array.isArray(run?.steps) ? run.steps : []).find((s) => s.key === 'publish') || null;
}

// 等待运行收尾（succeeded / failed / canceled 任一终态）。
async function f_waitRunFinished(runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '发布运行应收尾（进入 succeeded / failed / canceled）' }).toMatch(/^(succeeded|failed|canceled)$/);
  return f_readRun(runId);
}

// 等运行离开首轮失败终态：发起网页验证 / 验证码重试会把运行重启为进行中再收尾，而首轮 EOTP 失败后
// run.json 落着旧 failed 终态——直接等终态会读到旧值提前退出（对齐 release-webauth-autopen 的
// 重启等待口径）。判读不止比状态：新一轮仍失败的收尾（如校验值不一致）在即时桩下毫秒级完成，
// failed → running → failed 的窗口小于轮询间隔，纯状态比对永远读到 failed 必超时——首轮失败的
// 错误说明是「npm 发布需要两步验证」（EOTP 文案），新一轮收尾的错误说明必然不同，按失败说明
// 换代判定新一轮结果已落盘；若发起验证后运行根本不重启（实现缺陷），等待照旧超时报错。
async function f_waitRunRestarted(runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    if (!run) return 'missing';
    if (run.status !== 'failed') return run.status;
    // 状态仍为 failed：错误说明仍是首轮 EOTP 文案即旧终态；说明已换代即新一轮失败已落盘
    const message = String(run.error?.message || '') + String(f_publishStepOf(run)?.error || '');
    return /两步验证|EOTP|one-time password/i.test(message) ? 'stale-eotp-failed' : 'restarted';
  }, {
    timeout: 15_000, interval: 50, message: '发起验证后运行应离开首轮失败终态（重启为进行中，或以与首轮不同的错误说明收尾）',
  }).not.toBe('stale-eotp-failed');
}

// 创建发布运行草稿并直接启动（返回启动请求的 Promise，不等待收尾——用例按需观察在途状态）。
async function f_createRun(f) {
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION.id, version: f_VERSION.version });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  return runId;
}

// 窗口采样：观察运行记录一段有限时间，证明「上传命令退出 0 之后、版本可见之前」运行不提前成功。
// 结束条件：看到等待说明（「已上传…等待」）后再满 waitMs（足以证明期间未提前成功）→ 正常结束；
// 提前成功 → 立即结束（红灯证据）；超过 deadlineMs 两者皆无 → 超时结束（断言会如实报出）。
async function f_sampleWindow(f, runId, { waitMs = 2000, deadlineMs = 20000 } = {}) {
  const seen = { succeeded: false, waitingDetail: null, viewCalls: 0 };
  const startedAt = Date.now();
  let waitingAt = 0;
  while (Date.now() - startedAt < deadlineMs) {
    const run = f_readRun(runId);
    if (run?.status === 'succeeded') { seen.succeeded = true; break; }
    const publishStep = f_publishStepOf(run);
    if (publishStep?.detail && /已上传/.test(publishStep.detail) && /等待/.test(publishStep.detail)) {
      if (!waitingAt) waitingAt = Date.now();
      seen.waitingDetail = publishStep.detail;
    }
    seen.viewCalls = f.state.npmCalls.filter(([action]) => action === 'view').length;
    if (waitingAt && Date.now() - waitingAt >= waitMs) break;
    await f_delay(100);
  }
  return seen;
}

// 首轮发布以 EOTP 失败、publish 步带 otpRequired（网页验证 / 验证码重试入口的公共前提）。
async function f_prepareEotpRun(f) {
  const runId = await f_createRun(f);
  const started = f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  const failed = await f_waitRunFinished(runId);
  await started;
  const publishStep = f_publishStepOf(failed);
  assert.equal(publishStep?.otpRequired, true, `首轮发布应以 EOTP 失败并带 otpRequired，实得：${publishStep?.status}（${publishStep?.error || ''}）`);
  return runId;
}

/**
 * 场景：网页验证完成（npm 进程退出 0）但版本尚未在仓库可见（npm 暂存发布形态）时，publish 步
 * 呈现「已上传，等待仓库生效」中间状态并自动轮询，版本出现后才判定成功——EXPECT-01 / EXPECT-02
 * （网页验证出口）。
 * 输入：【文件】package.json 配置发布仓库；【边界】首轮发布回 EOTP 拒绝（publish 步带
 * otpRequired），script 以退出 0 表示用户完成验证；仓库核对查询在版本可见前回 E404（门控），
 * 放行后回版本可见。【操作】启动发布等 EOTP 失败，发起网页验证（不等请求返回），采样运行记录
 * 观察等待窗口，随后放行可见性并等运行收尾。
 * 预期：版本可见前运行不提前成功（红灯点：现行实现退出 0 即置成功且从不查询仓库）、publish 步
 * 呈「已上传，等待仓库生效」且未置完成、无补传标记、仓库核对查询至少一次；放行后运行自动转为
 * 成功、publish 步完成；上传（script 发布）恰好一次。
 * 单号：BUG-20261220-006
 */
test('SC-01 网页验证退出0后版本未可见先等待生效版本出现再成功', async function testWebAuthWaitsForRegistryVisibility(t) {
  // 输入：仓库核对在版本可见前回 E404；网页验证以退出 0 收尾
  const viewReplies = i_npmViewReplies({ name: f_PACKAGE, version: f_VERSION.version, runsRoot: f_RUNS_ROOT, visibleAfterPublish: false });
  const f = await f_openPublish(t, { publishOf: () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }), viewReplies });
  const scriptCalls = f_installScriptStub(t, { exitCode: 0 });
  const runId = await f_prepareEotpRun(f);
  // 输入：发起网页验证（请求返回即运行收尾，故不等待，先采样观察等待窗口）
  const webRequest = f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/web-auth`, {});
  let seen = null;
  try {
    seen = await f_sampleWindow(f, runId);
    // 预期 1：版本未可见时不得提前判定成功（红灯点：现行实现 npm 退出 0 即置成功、全程无仓库查询）
    assert.equal(seen.succeeded, false, `版本尚未在仓库可见，运行不得提前置为成功（红灯点：现行实现退出 0 即成功，实得 succeeded=${seen.succeeded}）`);
    // 预期 2：publish 步呈现「已上传，等待仓库生效」的进行中状态，未置完成、未失败
    const run = f_readRun(runId);
    const publishStep = f_publishStepOf(run);
    assert.ok(seen.waitingDetail, `版本未可见期间 publish 步应呈现「已上传，等待仓库生效」说明，实得：${publishStep?.detail || '（无）'}`);
    assert.equal(publishStep?.status, 'running', `等待生效期间 publish 步应保持进行中，实得：${publishStep?.status}`);
    assert.notEqual(publishStep?.status, 'done', '等待生效期间 publish 步不得置为完成');
    // 预期 3：延迟窗口不误判为「尚未发布」——不给补传标记、不重复上传
    assert.notEqual(publishStep?.uploadReady, true, '等待生效期间不得置补传标记（uploadReady）诱导重复上传');
    assert.equal(scriptCalls.length, 1, `网页验证上传应恰好一次，实得：${scriptCalls.length}`);
    // 预期 4：判定结果前先向仓库核对（至少一次仓库查询）
    assert.ok(seen.viewCalls >= 1, `判定成功前应向仓库核对版本可见，实得仓库查询 ${seen.viewCalls} 次（红灯点：现行实现一次都不查）`);
  } finally {
    // 放行可见性（对应真实时间线上仓库生效），网页验证请求在用例结束前收口
    viewReplies.setVisibility(true);
    await webRequest;
  }
  // 预期 5：版本出现且核对通过后自动转为成功，publish 步完成
  const run = f_readRun(runId);
  assert.equal(run.status, 'succeeded', `版本可见后运行应自动转为成功，实得：${run.status}（${run.error?.message || ''}）`);
  assert.equal(f_publishStepOf(run)?.status, 'done', `版本可见后 publish 步应置为完成，实得：${f_publishStepOf(run)?.status}（${f_publishStepOf(run)?.error || ''}）`);
  assert.equal(scriptCalls.length, 1, `全程上传应恰好一次，实得：${scriptCalls.length}`);
});

/**
 * 场景：直接发布（无两步验证）npm 退出 0 但版本尚未在仓库可见时，同样先核对后成功——EXPECT-02
 *（直接发布出口，三出口同口径的另一出口）。
 * 输入：【文件】package.json 配置发布仓库；【边界】npm publish 直接回退出 0；仓库核对查询在版本
 * 可见前回 E404（门控），放行后回版本可见。【操作】启动发布（不等收尾），采样运行记录观察等待
 * 窗口，随后放行可见性并等运行收尾。
 * 预期：版本可见前运行不提前成功（红灯点：现行实现退出 0 即置成功）、publish 步呈「已上传，等待
 * 仓库生效」、无补传标记、上传恰好一次；放行后运行自动转为成功、publish 步完成。
 * 单号：BUG-20261220-006
 */
test('SC-02 直接发布退出0后版本未可见先等待生效不误判补传', async function testDirectPublishWaitsForRegistryVisibility(t) {
  // 输入：npm publish 直接成功退出；仓库核对在版本可见前回 E404
  const viewReplies = i_npmViewReplies({ name: f_PACKAGE, version: f_VERSION.version, runsRoot: f_RUNS_ROOT, visibleAfterPublish: false });
  const publishCalls = [];
  const f = await f_openPublish(t, { publishOf: (call) => { publishCalls.push([...call.argv]); return { status: 0, stdout: `+ ${f_PACKAGE}@${f_VERSION.version}\n`, stderr: '' }; }, viewReplies });
  const runId = await f_createRun(f);
  // 输入：启动发布（请求在运行收尾后返回，故不等待，先采样观察等待窗口）
  const startRequest = f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  let seen = null;
  try {
    seen = await f_sampleWindow(f, runId);
    // 预期 1：版本未可见时不得提前判定成功（红灯点：现行实现 npm 退出 0 即置成功、全程无仓库查询）
    assert.equal(seen.succeeded, false, `版本尚未在仓库可见，运行不得提前置为成功（红灯点：现行实现退出 0 即成功，实得 succeeded=${seen.succeeded}）`);
    // 预期 2：publish 步呈现等待生效说明、未置完成
    const publishStep = f_publishStepOf(f_readRun(runId));
    assert.ok(seen.waitingDetail, `版本未可见期间 publish 步应呈现「已上传，等待仓库生效」说明，实得：${publishStep?.detail || '（无）'}`);
    assert.equal(publishStep?.status, 'running', `等待生效期间 publish 步应保持进行中，实得：${publishStep?.status}`);
    // 预期 3：延迟窗口不误判为「尚未发布」——不给补传标记、上传恰好一次
    assert.notEqual(publishStep?.uploadReady, true, '等待生效期间不得置补传标记（uploadReady）诱导重复上传');
    assert.equal(publishCalls.length, 1, `npm publish 应恰好执行一次，实得：${publishCalls.length}`);
    // 预期 4：判定结果前先向仓库核对
    assert.ok(seen.viewCalls >= 1, `判定成功前应向仓库核对版本可见，实得仓库查询 ${seen.viewCalls} 次（红灯点：现行实现一次都不查）`);
  } finally {
    // 放行可见性，启动请求在用例结束前收口
    viewReplies.setVisibility(true);
    await startRequest;
  }
  // 预期 5：版本出现且核对通过后自动转为成功
  const run = await f_waitRunFinished(runId);
  assert.equal(run.status, 'succeeded', `版本可见后运行应自动转为成功，实得：${run.status}（${run.error?.message || ''}）`);
  assert.equal(f_publishStepOf(run)?.status, 'done', `版本可见后 publish 步应置为完成，实得：${f_publishStepOf(run)?.status}（${f_publishStepOf(run)?.error || ''}）`);
});

/**
 * 场景：版本已在仓库可见但校验值与看板记录的打包产物不一致时，不判定成功并如实提示——
 * EXPECT-03（校验值核对）。
 * 输入：【文件】package.json 配置发布仓库；【边界】首轮发布回 EOTP 拒绝，script 以退出 0 收尾；
 * 仓库核对回版本可见，但 dist-shasum 查询回一个与本地产物必然不同的摘要。【操作】启动发布等
 * EOTP 失败，发起网页验证并等运行收尾。
 * 预期：运行失败收尾；publish 步失败且失败说明指出仓库校验值与打包产物不一致；上传恰好一次
 *（红灯点：现行实现退出 0 即置成功，无校验值核对）。
 * 单号：BUG-20261220-006
 */
test('SC-03 校验值与打包产物不一致时失败并如实提示', async function testShasumMismatchFailsHonestly(t) {
  // 输入：仓库版本可见但校验值查询回必然不同的摘要
  const viewReplies = i_npmViewReplies({ name: f_PACKAGE, version: f_VERSION.version, runsRoot: f_RUNS_ROOT, shasumOverride: 'f'.repeat(40) });
  const f = await f_openPublish(t, { publishOf: () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }), viewReplies });
  const scriptCalls = f_installScriptStub(t, { exitCode: 0 });
  const runId = await f_prepareEotpRun(f);
  // 输入：发起网页验证并等运行收尾（先等运行离开首轮失败终态——校验值不一致在即时桩下毫秒级
  // 收尾且新一轮仍为 failed，等待按错误说明换代判读；再等终态读取做断言）
  const webRequest = f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/web-auth`, {});
  await f_waitRunRestarted(runId);
  const run = await f_waitRunFinished(runId);
  await webRequest;
  // 预期 1：校验值不一致不得判定成功，运行失败收尾（红灯点：现行实现退出 0 即成功）
  assert.equal(run.status, 'failed', `校验值不一致时运行应失败收尾而不是成功，实得：${run.status}（${run.error?.message || ''}）`);
  // 预期 2：失败说明如实指出校验值不一致
  const publishStep = f_publishStepOf(run);
  const message = String(run.error?.message || '') + String(publishStep?.error || '');
  assert.match(message, /校验|shasum|不一致/i, `失败说明应指出仓库校验值与打包产物不一致，实得：${message.slice(0, 300)}`);
  assert.equal(publishStep?.status, 'failed', `publish 步应置为失败，实得：${publishStep?.status}（${publishStep?.error || ''}）`);
  // 预期 3：上传恰好一次，不因校验不一致重复上传
  assert.equal(scriptCalls.length, 1, `上传应恰好一次，实得：${scriptCalls.length}`);
});

/**
 * 场景：仓库存在 npm 生成的占位版本（0.0.0-stage）时，发布结果提示占位版本且不自动删除——
 * EXPECT-04（占位版本提示）。
 * 输入：【文件】package.json 配置发布仓库；【边界】首轮发布回 EOTP 拒绝，script 以退出 0 收尾；
 * 仓库核对回版本可见、校验值与产物一致，包元数据 versions 里含占位版本 0.0.0-stage。
 * 【操作】启动发布等 EOTP 失败，发起网页验证并等运行收尾。
 * 预期：运行成功收尾；运行记录（结果说明）里提示占位版本 0.0.0-stage 的存在；全程无 unpublish
 * 命令（红灯点：现行实现退出 0 即成功、不查询仓库，结果里不会有占位版本信息）。
 * 单号：BUG-20261220-006
 */
test('SC-04 占位版本在结果中提示且不自动删除', async function testPlaceholderVersionIsHinted(t) {
  // 输入：仓库版本可见、校验一致，元数据含 npm 生成的占位版本
  const viewReplies = i_npmViewReplies({ name: f_PACKAGE, version: f_VERSION.version, runsRoot: f_RUNS_ROOT, placeholderVersion: f_PLACEHOLDER });
  const f = await f_openPublish(t, { publishOf: () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }), viewReplies });
  f_installScriptStub(t, { exitCode: 0 });
  const runId = await f_prepareEotpRun(f);
  // 输入：发起网页验证并等运行收尾（先等运行离开旧失败终态，再等新终态）
  const webRequest = f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/web-auth`, {});
  await f_waitRunRestarted(runId);
  const run = await f_waitRunFinished(runId);
  await webRequest;
  // 预期 1：运行成功收尾（版本可见、校验一致）
  assert.equal(run.status, 'succeeded', `版本可见且校验一致时运行应成功，实得：${run.status}（${run.error?.message || ''}）`);
  // 预期 2：结果里提示占位版本的存在（红灯点：现行实现不查询仓库，结果里不会有占位版本信息）
  const runText = JSON.stringify(run);
  assert.ok(runText.includes(f_PLACEHOLDER), `发布结果应提示 npm 生成的占位版本 ${f_PLACEHOLDER}，实得：${runText.slice(0, 400)}`);
  // 预期 3：atb 不自动删除占位版本——全程无 unpublish 命令
  const unpublishCalls = f.state.npmCalls.filter(([action]) => action === 'unpublish');
  assert.equal(unpublishCalls.length, 0, `atb 不得自动执行 unpublish，实得：${JSON.stringify(unpublishCalls)}`);
  assert.equal(f_publishStepOf(run)?.status, 'done', `publish 步应置为完成，实得：${f_publishStepOf(run)?.status}`);
});

/**
 * 场景：验证码重试（npm publish --otp 退出 0）后版本尚未在仓库可见时，同样先核对后成功——
 * EXPECT-01 / EXPECT-02（验证码重试出口，三出口同口径的第三个出口）。
 * 输入：【文件】package.json 配置发布仓库；【边界】首轮发布回 EOTP 拒绝，带 --otp 的重试回退出
 * 0；仓库核对查询在版本可见前回 E404（门控），放行后回版本可见。【操作】启动发布等 EOTP 失败，
 * 提交验证码（不等请求返回），采样运行记录观察等待窗口，随后放行可见性并等运行收尾。
 * 预期：版本可见前运行不提前成功（红灯点：现行实现退出 0 即置成功）、publish 步呈「已上传，等待
 * 仓库生效」、无补传标记、带验证码的上传恰好一次；放行后运行自动转为成功、publish 步完成。
 * 单号：BUG-20261220-006
 */
test('SC-05 验证码重试退出0后版本未可见先等待生效', async function testOtpRetryWaitsForRegistryVisibility(t) {
  // 输入：首轮 EOTP；带 --otp 的重试直接成功退出；仓库核对在版本可见前回 E404
  const viewReplies = i_npmViewReplies({ name: f_PACKAGE, version: f_VERSION.version, runsRoot: f_RUNS_ROOT, visibleAfterPublish: false });
  const otpPublishCalls = [];
  const publishOf = (call) => {
    if (call.argv.some((arg) => String(arg).startsWith('--otp='))) {
      otpPublishCalls.push([...call.argv]);
      return { status: 0, stdout: `+ ${f_PACKAGE}@${f_VERSION.version}\n`, stderr: '' };
    }
    return { status: 1, stdout: '', stderr: f_EOTP_STDERR };
  };
  const f = await f_openPublish(t, { publishOf, viewReplies });
  const runId = await f_prepareEotpRun(f);
  // 输入：提交验证码（请求返回即运行收尾，故不等待，先采样观察等待窗口）
  const otpRequest = f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/verify-otp`, { otp: '123456' });
  let seen = null;
  try {
    seen = await f_sampleWindow(f, runId);
    // 预期 1：版本未可见时不得提前判定成功（红灯点：现行实现退出 0 即置成功、全程无仓库查询）
    assert.equal(seen.succeeded, false, `版本尚未在仓库可见，运行不得提前置为成功（红灯点：现行实现退出 0 即成功，实得 succeeded=${seen.succeeded}）`);
    // 预期 2：publish 步呈现等待生效说明、未置完成
    const publishStep = f_publishStepOf(f_readRun(runId));
    assert.ok(seen.waitingDetail, `版本未可见期间 publish 步应呈现「已上传，等待仓库生效」说明，实得：${publishStep?.detail || '（无）'}`);
    assert.equal(publishStep?.status, 'running', `等待生效期间 publish 步应保持进行中，实得：${publishStep?.status}`);
    // 预期 3：延迟窗口不误判——不给补传标记，带验证码的上传恰好一次
    assert.notEqual(publishStep?.uploadReady, true, '等待生效期间不得置补传标记（uploadReady）诱导重复上传');
    assert.equal(otpPublishCalls.length, 1, `带验证码的上传应恰好一次，实得：${otpPublishCalls.length}`);
    // 预期 4：判定结果前先向仓库核对
    assert.ok(seen.viewCalls >= 1, `判定成功前应向仓库核对版本可见，实得仓库查询 ${seen.viewCalls} 次（红灯点：现行实现一次都不查）`);
  } finally {
    // 放行可见性，验证码请求在用例结束前收口
    viewReplies.setVisibility(true);
    await otpRequest;
  }
  // 预期 5：版本出现且核对通过后自动转为成功
  const run = f_readRun(runId);
  assert.equal(run.status, 'succeeded', `版本可见后运行应自动转为成功，实得：${run.status}（${run.error?.message || ''}）`);
  assert.equal(f_publishStepOf(run)?.status, 'done', `版本可见后 publish 步应置为完成，实得：${f_publishStepOf(run)?.status}（${f_publishStepOf(run)?.error || ''}）`);
});

/**
 * 场景：等待到核对上限后仓库仍未见到本次版本（npm 暂存延迟被异常拉长），发布收尾为失败并保持
 * 「查询版本」入口可用——EXPECT-02 的等待终态口径（开发定夺：失败收尾 + npmPending，确认前不
 * 重复提交）。
 * 输入：【文件】package.json 配置发布仓库；【边界】发布配置 npmVerifyTimeoutMs 设为 2000（等待
 * 上限缩至 2 秒）；npm publish 直接回退出 0；仓库核对查询恒回 E404（版本始终不可见）。
 * 【操作】启动发布并等运行收尾，随后调用「查询版本」接口观察对账出口。
 * 预期：运行失败收尾且失败说明指出「已上传但版本尚未在仓库生效」；publish 步失败、无补传标记
 *（uploadReady）、npm publish 恰好一次；npmPending 置位（查询入口保持）；查询接口保持失败并
 * 重申「包已上传，可能仍在仓库生效中」，仍不开补传入口、不重复上传（EXPECT-02：不把已上传
 * 未生效误报为「尚未发布」）。
 * 单号：BUG-20261220-006
 */
test('SC-06 等待到上限仍未生效失败收尾并保持查询入口', async function testVerifyTimeoutFailsWithQueryEntry(t) {
  // 输入：等待上限缩至 2 秒；仓库核对查询恒回 E404；npm publish 直接成功退出
  const viewReplies = i_npmViewReplies({ name: f_PACKAGE, version: f_VERSION.version, runsRoot: f_RUNS_ROOT, visibleAfterPublish: false });
  const publishCalls = [];
  const f = await f_openPublish(t, { configExtra: { npmVerifyTimeoutMs: 2000 }, publishOf: (call) => { publishCalls.push([...call.argv]); return { status: 0, stdout: `+ ${f_PACKAGE}@${f_VERSION.version}\n`, stderr: '' }; }, viewReplies });
  const runId = await f_createRun(f);
  // 输入：启动发布并等运行收尾（等待上限到点后运行应收尾为失败）
  const startRequest = f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  const finished = await f_waitRunFinished(runId);
  await startRequest;
  // 预期 1：等待上限到点后运行失败收尾，失败说明指出「已上传但版本尚未在仓库生效」
  assert.equal(finished.status, 'failed', `等待上限后运行应失败收尾，实得：${finished.status}（${finished.error?.message || ''}）`);
  assert.match(String(finished.error?.message || ''), /已上传但版本尚未在仓库生效/, `失败说明应指出已上传但版本尚未在仓库生效，实得：${finished.error?.message || ''}`);
  // 预期 2：publish 步失败、无补传标记、上传恰好一次（确认前不重复提交）
  const publishStep = f_publishStepOf(finished);
  assert.equal(publishStep?.status, 'failed', `publish 步应置为失败，实得：${publishStep?.status}（${publishStep?.error || ''}）`);
  assert.notEqual(publishStep?.uploadReady, true, '已上传未生效不得置补传标记（uploadReady）诱导重复上传');
  assert.equal(publishCalls.length, 1, `npm publish 应恰好执行一次，实得：${publishCalls.length}`);
  // 预期 3：查询入口保持可用（npmPending 置位）
  assert.equal(finished.npmPending, true, `等待上限收尾应保持查询入口（npmPending 置位），实得：${JSON.stringify(finished.npmPending)}`);
  // 预期 4：查询接口可用且如实重申「包已上传，可能仍在生效中」——不开补传入口、不重复上传
  const queried = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/query`, {});
  assert.equal(queried.status, 200, `查询版本接口应可用，实得：${queried.status} ${JSON.stringify(queried.json)}`);
  const after = queried.json?.run;
  assert.equal(after?.status, 'failed', `查询后运行应保持失败（版本仍未可见，不得翻案成功），实得：${after?.status}`);
  assert.match(String(after?.error?.message || ''), /包已上传/, `查询应重申「包已上传，可能仍在仓库生效中」，实得：${after?.error?.message || ''}`);
  assert.notEqual(f_publishStepOf(after)?.uploadReady, true, '已上传未生效经查询确认缺失时不得开补传入口');
  assert.equal(publishCalls.length, 1, `查询不得重复上传，npm publish 应仍为一次，实得：${publishCalls.length}`);
});
