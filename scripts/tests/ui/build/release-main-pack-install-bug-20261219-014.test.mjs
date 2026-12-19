// BUG-20261219-014 main 本地打包前在隔离工作树安装依赖：黑盒用例经 lite 链驱动生产前后端，
// 直接请求发布运行接口并读运行记录观察，不开页面。覆盖：main 打包工作树里先 npm ci（有锁文件）
// / npm install（无锁文件）再打包，产物保留、隔离目录清理（EXPECT-01）；安装失败时第⑨步失败
// 并写明安装原因、不产生产物（EXPECT-02）。
// 环境边界：npm 命令（install/ci/test/view）与 git 推送经命令边界打桩，npm pack / publish 交给
// 环境内建实现（本地版本包模式生成包快照）；内存 Git 与内存文件系统由 lite 链装配。
// 实现前红灯：f_mainPackStep 在隔离工作树直接打包、不装依赖，命令账本里找不到 pack 工作树的
// npm ci / install 调用，安装失败注入也不会命中。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];

const f_manifest = (version) => `${JSON.stringify({ name: 'release-demo', version, private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
const f_lock = (version) => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;

// npm test 全部通过时的 TAP 输出
const f_TAP_PASS = [
  '> release-demo@2.0.2 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  ...Array.from({ length: 12 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`),
  '1..12',
  '# tests 12',
  '# pass 12',
  '# fail 0',
].join('\n');

// npm 命令账本（install / ci 两类）按发生顺序记录：{ argv, cwd }。
function f_installCalls() {
  return liteChildProcess.t_calls()
    .filter((call) => call.command === 'npm' && ['install', 'ci'].includes(String(call.args[0])))
    .map((call) => ({ argv: [...call.args], cwd: String(call.options?.cwd ?? '') }));
}

// 指定工作树里的 npm 打包调用（命令账本按发生顺序，含 cwd）。
function f_packCallsIn(worktreeCwd) {
  return liteChildProcess.t_calls()
    .filter((call) => call.command === 'npm' && call.args[0] === 'pack' && String(call.options?.cwd ?? '') === worktreeCwd);
}

// 装配：六份发布文档、版本计划（2.0.2）与已合入条目种子，package.json（与可选锁文件）真实提交
// 进 main（dev 指向同一提交并检出）；npm install/ci 全部成功（packInstallFails 时打包工作树里的
// 安装回失败）、test 回 TAP 通过、view 回 E404，pack / publish 不打桩（本地版本包模式）；
// git 推送挂测试远端。
async function f_openPublish(t, { withLockfile = true, packInstallFails = false } = {}) {
  let remote = null;
  const f = await i_openBoard(t, { git: false, seed(fs) {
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
      const [action, name] = call.argv;
      if (action === 'install' || action === 'ci') {
        if (packInstallFails && String(call.options?.cwd ?? '').includes('/pack-')) {
          return { status: 1, stdout: '', stderr: 'npm error code EACCES\nnpm error syscall mkdir\n' };
        }
        return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      }
      if (action === 'view') {
        const target = String(call.argv[1] || '');
        if (target.includes('@2.0.2')) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test' || (action === 'run' && name === 'test')) return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      return undefined;
    });
    env.fs.writeTextFile(f_PKG_FILE, f_manifest('2.0.2'));
    if (withLockfile) env.fs.writeTextFile(f_LOCK_FILE, f_lock('2.0.2'));
    const staged = withLockfile ? [...f_DOCS, 'package.json', 'package-lock.json'] : [...f_DOCS, 'package.json'];
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...staged]).status, 0, '夹具文件应实际暂存');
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
async function f_waitRunFinished(http, runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '发布运行应收尾（进入 succeeded / failed / canceled）' }).toMatch(/^(succeeded|failed|canceled)$/);
  return f_readRun(runId);
}

// 创建发布运行草稿并直接启动。
async function f_startPublish(f) {
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION.id, version: f_VERSION.version });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  assert.equal(started.status, 200, `点发布应直接启动动作清单，实得：${started.status} ${JSON.stringify(started.json)}`);
  return runId;
}

// 发布运行目录里的安装包文件名清单。
function f_tarballs(runId) {
  try {
    return liteFs.readdirSync(`${f_RUNS_ROOT}/${runId}`).filter((name) => name.endsWith('.tgz'));
  } catch (error) {
    assert.equal(error?.code, 'ENOENT', `读取发布运行目录失败：${error?.message}`);
    return [];
  }
}

/**
 * 场景：有锁文件时 main 打包前在隔离工作树里 npm ci，随后打包成功、产物保留、隔离目录清理。
 * 输入：【文件】dev / main 的 package.json 与 package-lock.json 都是 2.0.2；npm install/ci 全部成功。
 * 【操作】创建发布运行并直接启动，等运行收尾。
 * 预期 1：发布成功，main-pack 步已完成，发布运行目录保留 release-demo-2.0.2.tgz。
 * 预期 2：命令账本里打包工作树（pack-<运行号> 目录）先有 npm ci 调用、后有 npm pack 调用。
 * 预期 3：运行结束后打包工作树目录已清理，不存在。
 * 单号：BUG-20261219-014
 */
test('SC-01 main 打包前在隔离工作树安装依赖并成功打包', async function testMainPackInstallsDepsBeforePack(t) {
  const f = await f_openPublish(t);
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  // 预期 1：发布成功、第⑨步完成、产物保留
  assert.equal(run?.status, 'succeeded', `带锁文件的版本应发布成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const mainPack = (run?.steps || []).find((s) => s.key === 'main-pack');
  assert.equal(mainPack?.status, 'done', `main 本地打包步应为已完成，实得：${JSON.stringify(mainPack)}`);
  assert.deepEqual(f_tarballs(runId), ['release-demo-2.0.2.tgz'], `main 打包产物应保留在发布运行目录，实得：${JSON.stringify(f_tarballs(runId))}`);
  // 预期 2：打包工作树里先安装（npm ci）后打包
  const packWorktreeCalls = f_installCalls().filter((c) => c.cwd.endsWith(`pack-${runId}`));
  assert.ok(packWorktreeCalls.length >= 1, `main 打包工作树里应有依赖安装调用，实得：${JSON.stringify(f_installCalls().map((c) => c.cwd))}`);
  assert.equal(packWorktreeCalls[0].argv[0], 'ci', `有锁文件时应按锁文件用 npm ci，实得：${JSON.stringify(packWorktreeCalls.map((c) => c.argv))}`);
  const packCalls = f_packCallsIn(packWorktreeCalls[0].cwd);
  assert.equal(packCalls.length, 1, `打包工作树里应恰好一次 npm pack，实得：${JSON.stringify(packCalls)}`);
  const allCalls = liteChildProcess.t_calls().filter((call) => call.command === 'npm' && String(call.options?.cwd ?? '') === packWorktreeCalls[0].cwd);
  const ciIndex = allCalls.findIndex((call) => ['install', 'ci'].includes(String(call.args[0])));
  const packIndex = allCalls.findIndex((call) => call.args[0] === 'pack');
  assert.ok(ciIndex > -1 && packIndex > ciIndex, `npm pack 应发生在打包工作树安装依赖之后，实得：${JSON.stringify(allCalls.map((c) => c.args[0]))}`);
  // 预期 3：隔离目录用后清理
  const packWorktree = packWorktreeCalls[0].cwd;
  let exists = true;
  try { liteFs.statSync(packWorktree); } catch (error) { exists = error?.code !== 'ENOENT'; }
  assert.equal(exists, false, `打包工作树用后应清理，实得：${packWorktree} 仍存在`);
});

/**
 * 场景：无锁文件时 main 打包工作树里改用 npm install，随后打包成功。
 * 输入：【文件】dev / main 只有 package.json（2.0.2），无 package-lock.json；npm install/ci 全部成功。
 * 【操作】创建发布运行并直接启动，等运行收尾。
 * 预期 1：发布成功，main-pack 步已完成。
 * 预期 2：打包工作树（pack-<运行号> 目录）里的安装调用是 npm install 而不是 npm ci。
 * 单号：BUG-20261219-014
 */
test('SC-02 无锁文件的打包工作树用 npm install', async function testMainPackUsesInstallWithoutLockfile(t) {
  const f = await f_openPublish(t, { withLockfile: false });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  // 预期 1：发布成功、第⑨步完成
  assert.equal(run?.status, 'succeeded', `无锁文件的版本应发布成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const mainPack = (run?.steps || []).find((s) => s.key === 'main-pack');
  assert.equal(mainPack?.status, 'done', `main 本地打包步应为已完成，实得：${JSON.stringify(mainPack)}`);
  // 预期 2：打包工作树里用 npm install
  const packWorktreeCalls = f_installCalls().filter((c) => c.cwd.endsWith(`pack-${runId}`));
  assert.ok(packWorktreeCalls.length >= 1, `main 打包工作树里应有依赖安装调用，实得：${JSON.stringify(f_installCalls().map((c) => c.cwd))}`);
  assert.equal(packWorktreeCalls[0].argv[0], 'install', `无锁文件时应使用 npm install，实得：${JSON.stringify(packWorktreeCalls.map((c) => c.argv))}`);
});

/**
 * 场景：打包工作树里依赖安装失败时第⑨步失败并写明安装原因，不产生产物。
 * 输入：【文件】同 SC-01；npm install/ci 在打包工作树（pack- 目录）里回非零退出与 npm 错误输出。
 * 【操作】创建发布运行并直接启动，等运行收尾。
 * 预期 1：运行失败，main-pack 步失败且错误写明「安装依赖失败」。
 * 预期 2：发布运行目录没有 .tgz 产物；打标签、推送等后续步骤未执行。
 * 单号：BUG-20261219-014
 */
test('SC-03 打包工作树安装失败时第⑨步失败并写明原因', async function testMainPackFailsWhenInstallFails(t) {
  const f = await f_openPublish(t, { packInstallFails: true });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  // 预期 1：第⑨步失败并写明安装原因
  assert.equal(run?.status, 'failed', `打包工作树安装失败时发布应失败收尾，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const mainPack = (run?.steps || []).find((s) => s.key === 'main-pack');
  assert.equal(mainPack?.status, 'failed', `main 本地打包步应失败，实得：${JSON.stringify(mainPack)}`);
  assert.ok(/安装依赖失败/.test(String(mainPack?.error || '')), `失败原因应写明安装依赖失败，实得：${JSON.stringify(mainPack?.error)}`);
  // 预期 2：没有产物、后续步骤未执行
  assert.deepEqual(f_tarballs(runId), [], `安装失败不应产出 npm 包，实得：${JSON.stringify(f_tarballs(runId))}`);
  const statuses = Object.fromEntries((run?.steps || []).map((s) => [s.key, s.status]));
  assert.notEqual(statuses.tag, 'done', `安装失败时打标签步不应已执行，实得：${JSON.stringify(statuses)}`);
  assert.notEqual(statuses.push, 'done', `安装失败时推送步不应已执行，实得：${JSON.stringify(statuses)}`);
});
