// REQ-20261215-004 发布步携带行为（移植修复）的服务契约用例：黑盒经 lite 链驱动生产前后端，
// 直接请求发布运行接口并读运行记录观察，不开页面。本单重写发布模块时按「沿用」口径携带两项
// 既有修复：①凭证失效定性（BUG-20261215-009 EXPECT-02：404 + whoami 答复未登录才定性，不再
// 误报「包不存在」）；②网页验证的 script 启动失败分流（BUG-20261215-010：包装命令没启动 npm
// 就退出时给出明确提示，不误报账号不支持）。原修复的用例驱动旧发布页签（随旧机制淘汰），本
// 文件把两项行为钉在新流程的接口契约上。
// 环境边界：npm 命令（test / view / publish / whoami）在命令边界打桩；script 终端包装命令经
// mgr.t_defineUserCommand 注册用户级命令（输出与退出时机可控）；git 推送挂测试远端。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_CONFIG_FILE, i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_REGISTRY = 'https://registry.example.test/';
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];
// 真实 npm 对带失效凭证的发布回 404（与「包不存在」同码，单看输出不可区分）
const f_PUBLISH_404_STDERR = [
  'npm notice Tarball Contents',
  'npm notice 1.9kB scripts/lib/module-1.mjs',
  'npm error code E404',
  "npm error 404 Not Found - PUT https://registry.npmjs.org/release-demo - Not found",
  "npm error 404 'release-demo@2.0.2' is not in this registry.",
  'npm error 404',
].join('\n');
// npm whoami 在凭证失效仓库上的答复（E401 ——「未登录」的明确形态）
const f_WHOAMI_401_STDERR = [
  'npm error code E401',
  'npm error 401 Unauthorized - GET https://registry.npmjs.org/-/user?orgkey=npm.user',
  'npm error Invalid or revoked token',
].join('\n');
// 无终端环境真实 npm 被 EOTP 拒绝的输出（REQ-20261210-005 实测形态）
const f_EOTP_STDERR = [
  'npm error code EOTP',
  'npm error This operation requires a one-time password from your authenticator.',
  'npm error You can provide a one-time password by passing --otp=<code> to the command you ran.',
].join('\n');
// macOS 27 的 script 对套接字 stdin 启动即报的真实报错行（BUG-20261215-010 README 实测逐字）
const f_SCRIPT_STDERR = 'script: tcgetattr/ioctl: Operation not supported on socket';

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

// 装配：发布文档、版本计划（2.0.2）与已合入条目种子，package.json 带 publishConfig.registry 并
// 真实提交进 main（dev 指向同一提交并检出）；npm 按脚本回包；git 推送挂测试远端。
// publishOf / whoamiOf 分别回 npm publish 与 npm whoami 的回包（null 回包 = 走环境内建实现）。
async function f_openPublish(t, { publishOf = null, whoamiOf = null } = {}) {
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
    npm.t_onRun(async (call) => {
      const [action] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const target = String(call.argv[1] || '');
        if (target.includes(`@${f_VERSION.version}`)) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test') return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      if (action === 'publish') return publishOf ? publishOf(call) : null;
      if (action === 'whoami') return whoamiOf ? whoamiOf(call) : null;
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
  f.remote = remote;
  return f;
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

/**
 * 场景：发布被 404 拒绝且登录态查询答复「未登录」时，publish 步定性为凭证失效（authRequired）
 * 而不是误报「包不存在」——BUG-20261215-009 EXPECT-02 随本单重写携带到新发布步。
 * 输入：【文件】package.json 配置发布仓库；【边界】npm publish 回真实事故形态的 E404，
 * npm whoami 回 E401（凭证失效）。【操作】创建发布运行并直接启动，等运行收尾。
 * 预期：运行失败收尾；publish 步失败且带 authRequired 标记；运行错误定性为凭证失效（消息点名
 * 发布仓库、kind 为 npm-auth）且完整原始 404 stderr 留痕；定性恰好补一次 whoami 查询。
 * 单号：REQ-20261215-004（携带 BUG-20261215-009 行为）。
 */
test('SC-AUTH-01 发布步404配合whoami未登录被定性为凭证失效', async function testPublishAuthClassified(t) {
  // 输入：publish 恒回 E404、whoami 恒回 E401，创建并直接启动发布
  let publishCalls = 0, whoamiCalls = 0;
  const f = await f_openPublish(t, {
    publishOf: () => { publishCalls += 1; return { status: 1, stdout: '', stderr: f_PUBLISH_404_STDERR }; },
    whoamiOf: () => { whoamiCalls += 1; return { status: 1, stdout: '', stderr: f_WHOAMI_401_STDERR }; },
  });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f, runId);
  // 预期 1：运行失败收尾，失败停在 publish 步（前十二步已完成，版本已置为已发布）
  assert.equal(run.status, 'failed', `发布应失败收尾，实得：${run.status}（${run.error?.message || ''}）`);
  const publishStep = (run.steps || []).find((s) => s.key === 'publish');
  assert.equal(publishStep?.status, 'failed', `publish 步应失败，实得：${publishStep?.status}（${publishStep?.error || ''}）`);
  assert.equal((run.steps || []).filter((s) => s.key !== 'publish').every((s) => s.status === 'done'), true,
    `publish 前的十二步应全部完成，实得：${JSON.stringify((run.steps || []).map((s) => [s.key, s.status]))}`);
  // 预期 2：定性为凭证失效——publish 步带 authRequired 标记，消息点名发布仓库，不再误报包不存在
  assert.equal(publishStep?.authRequired, true, 'publish 步应带 authRequired 标记（BUG-20261215-009 携带行为）');
  assert.ok(run.error?.message?.includes('未登录或登录凭证已失效'), `失败消息应定性凭证失效，实得：${run.error?.message}`);
  assert.ok(run.error?.message?.includes(f_REGISTRY), `失败消息应点名发布仓库，实得：${run.error?.message}`);
  assert.equal(run.error?.kind, 'npm-auth', `运行错误 kind 应为 npm-auth，实得：${run.error?.kind}`);
  // 预期 3：完整原始 stderr 留痕（BUG-20261210-004 口径：404 现场可查）
  assert.ok(String(run.error?.stderr || '').includes('npm error code E404'), `原始 404 stderr 应随运行错误留痕，实得：${String(run.error?.stderr || '').slice(0, 200)}`);
  // 预期 4：404 后恰好补一次登录态查询（不臆断、不重复）
  assert.equal(publishCalls, 1, `npm publish 应恰好执行一次，实得：${publishCalls}`);
  assert.equal(whoamiCalls, 1, `定性应恰好补一次 whoami 查询，实得：${whoamiCalls}`);
});

/**
 * 场景：网页验证的终端包装命令 script 自身启动失败（对套接字 stdin 报 tcgetattr 退出）时，
 * 按包装命令故障给出明确提示——不误报「账号可能仅支持验证码」（BUG-20261215-010 随本单重写
 * 携带到新流程）。输入：【文件】package.json 配置发布仓库；【边界】npm publish 回 EOTP 拒绝
 *（publish 步带 otpRequired），script 用户命令无输出、以报错行退出 1。【操作】启动发布等
 * EOTP 失败，请求网页验证并等运行收尾。
 * 预期：网页验证运行失败；错误消息为「无法启动终端包装命令 script」并带原始报错行，不含
 * 「仅支持验证器验证码」的账号能力表述；script 以真实终端形态发起。
 * 单号：REQ-20261215-004（携带 BUG-20261215-010 行为）。
 */
test('SC-WEB-01 网页验证script启动失败给出包装命令提示', async function testWebAuthScriptStartupFailure(t) {
  // 输入：publish 恒回 EOTP（获得 otpRequired 的失败运行）；script 注册为启动即报错退出
  const f = await f_openPublish(t, { publishOf: () => ({ status: 1, stdout: '', stderr: f_EOTP_STDERR }) });
  const scriptCalls = [];
  mgr.t_defineUserCommand('script', {
    async i_run(argv, ctx, proc) {
      scriptCalls.push([...argv]);
      proc.stderr.write(`${f_SCRIPT_STDERR}\n`);
      proc.emit('exit', 1, null);
      proc.emit('close', 1, null);
    },
  });
  const runId = await f_startPublish(f);
  const failed = await f_waitRunFinished(f, runId);
  // 基线：首轮发布以 EOTP 失败，publish 步带 otpRequired（网页验证入口的前提）
  const publishStep = (failed.steps || []).find((s) => s.key === 'publish');
  assert.equal(publishStep?.otpRequired, true, `首轮发布应以 EOTP 失败并带 otpRequired，实得：${publishStep?.status}（${publishStep?.error || ''}）`);
  // 输入：请求网页验证（终端方式重跑 npm 发布）
  const web = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/web-auth`, {});
  assert.equal(web.status, 200, `网页验证请求应受理，实得：${web.status} ${JSON.stringify(web.json)}`);
  const run = await f_waitRunFinished(f, runId);
  // 预期 1：script 以真实终端形态发起（-q /dev/null npm publish … --browser=false）
  assert.equal(scriptCalls.length, 1, `script 应恰好发起一次，实得：${scriptCalls.length}`);
  assert.deepEqual(scriptCalls[0]?.slice(0, 3), ['-q', '/dev/null', 'npm'], `script 前三个参数应为终端包装形态，实得：${JSON.stringify(scriptCalls[0])}`);
  assert.ok(scriptCalls[0]?.includes('--browser=false'), `script 应带 --browser=false，实得：${JSON.stringify(scriptCalls[0])}`);
  // 预期 2：按包装命令故障提示，不误报账号能力
  assert.ok(run.error?.message?.includes('无法启动终端包装命令 script'), `应给出包装命令启动失败提示，实得：${run.error?.message}`);
  assert.ok(run.error?.message?.includes(f_SCRIPT_STDERR), `提示应带 script 原始报错行，实得：${run.error?.message}`);
  assert.equal(run.error?.message?.includes('该账号可能仅支持验证器验证码'), false, `不得误报账号不支持网页验证，实得：${run.error?.message}`);
  assert.equal(run.error?.kind, 'web-auth', `运行错误 kind 应为 web-auth，实得：${run.error?.kind}`);
});
