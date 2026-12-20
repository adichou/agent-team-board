// BUG-20261221-002 发布第⑦步合并 dev 到 main 发生冲突时的失败信息：黑盒用例经 lite 链驱动生产
// 前后端，直接请求发布运行接口并读运行记录观察，不开页面。覆盖：合并冲突时错误信息说明是冲突
// 并列出冲突文件（EXPECT-01）、冲突文件很多时有上限并写明总数（EXPECT-02）；同场景顺带核对失败
// 后 main 不被改动、临时工作树已清理（EXPECT-04 护栏断言随 EXPECT-01 场景）。
// 非冲突的 git 失败照常显示 git 报错原文（EXPECT-03）是改动前的既有行为，作为护栏用例写在本文件、
// 不登记进条目用例（现行为已满足，不要求红灯）。
// 环境边界：npm 命令（test/view/install）经 lite-cmd-mgr 打桩，内存 Git 与内存文件系统由 lite 链
// 装配；多冲突与非冲突报错两种 git merge 回包经 mgr.command('git').t_onRun 对 merge 子命令打桩，
// 其余 git 调用回落内建实现。实现前红灯：冲突时错误仍是「git merge 失败：未提供错误信息」。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE'];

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

// 构造 n 行 CONFLICT 冲突输出（文件名带序号，形如真实 git merge 的标准输出）。
const f_conflictOutput = (names) => names.map((name) => `CONFLICT (content): Merge conflict in ${name}`).join('\n') + '\nAutomatic merge failed; fix conflicts and then commit the result.\n';

// 装配：六份发布文档、版本计划（2.0.2）与已合入条目种子，package.json / package-lock.json 为
// 2.0.2 并真实提交进 main；npm test / npm view / npm install 按脚本回包，git 推送挂测试远端。
// diverge 为 true 时让 main 与 dev 分叉并改同一文件同一处（合并必然冲突）。
async function f_openPublish(t, { diverge = false } = {}) {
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
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const target = String(call.argv[1] || '');
        if (target.includes('@2.0.2')) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test' || (action === 'run' && name === 'test')) return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      return undefined;
    });
    // 输入：main 提交（发布文档 + 版本文件），dev 指向同一提交；diverge 时两边各改 README.md 制造冲突
    env.fs.writeTextFile(f_PKG_FILE, f_manifest('2.0.2'));
    env.fs.writeTextFile(f_LOCK_FILE, f_lock('2.0.2'));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    if (diverge) {
      // main 上改 README.md 并提交（离开 dev 可快进范围）
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/README.md`, '# README.md\n\nmain 侧的独立改动。\n');
      assert.equal(env.git.i_run(['add', '--', 'README.md']).status, 0, 'main 侧 README.md 应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'docs: main 侧改动']).status, 0, 'main 侧应实际提交');
      assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应切回 dev 分支');
      // dev 上改同一文件同一处并提交（与 main 侧必然冲突）
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/README.md`, '# README.md\n\ndev 侧的独立改动。\n');
      assert.equal(env.git.i_run(['add', '--', 'README.md']).status, 0, 'dev 侧 README.md 应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 侧改动 REQ-20261001-001']).status, 0, 'dev 侧应实际提交');
    } else {
      assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
    }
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

/** 场景：合并冲突时第⑦步错误信息说明是冲突并列出冲突文件，且失败后 main 不动、临时工作树已清理（EXPECT-01 / EXPECT-04）。
 * 输入：【文件】main 与 dev 从同一提交分叉，两边各改 README.md 同一处（合并必然冲突）；
 * 前六步全部就绪。【操作】创建发布运行并直接启动，等运行收尾。
 * 预期 1：运行失败收尾，merge 步失败，错误信息包含「冲突」字样和冲突文件名 README.md，
 *         不再是「未提供错误信息」。
 * 预期 2：main 分支仍指向合并前的提交（未被写入合并结果），合并用的临时工作树目录已清理。
 * 预期 3：merge 之后的步骤保持未执行。
 * 单号：BUG-20261221-002
 */
test('SC-01 合并冲突时错误信息列出冲突文件且 main 不动', async function testMergeConflictReportsConflictFiles(t) {
  const f = await f_openPublish(t, { diverge: true });
  const git = f.environment.git;
  const mainShaBefore = git.i_run(['rev-parse', 'main']).stdout.trim();
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  // 预期 1：merge 步失败，错误信息说明是冲突并点名冲突文件
  const merge = (run?.steps || []).find((s) => s.key === 'merge');
  assert.equal(merge?.status, 'failed', `合并冲突时 merge 步应失败，实得：${merge?.status} ${JSON.stringify(merge)}`);
  const message = String(merge?.error || '');
  assert.ok(!message.includes('未提供错误信息'), `冲突时不应再报「未提供错误信息」，实得：${message}`);
  assert.ok(message.includes('冲突'), `错误信息应说明是合并有冲突，实得：${message}`);
  assert.ok(message.includes('README.md'), `错误信息应列出冲突文件名 README.md，实得：${message}`);
  // 预期 2：main 不被改动，临时工作树已清理（护栏，与改动前一致）
  assert.equal(git.i_run(['rev-parse', 'main']).stdout.trim(), mainShaBefore, `冲突失败后 main 应仍指向合并前提交，实得：${git.i_run(['rev-parse', 'main']).stdout.trim()}（合并前 ${mainShaBefore}）`);
  assert.equal(liteFs.existsSync(`/mock/.atb-main-test/project/merge-${runId}`), false, '合并用的临时工作树目录应已清理');
  // 预期 3：失败即停，后面的步骤保持未执行
  const statuses = Object.fromEntries((run?.steps || []).map((s) => [s.key, s.status]));
  const afterMerge = ['main-test', 'main-pack', 'tag', 'push', 'released', 'publish'];
  assert.deepEqual(afterMerge.map((key) => statuses[key]), Array(6).fill('pending'), `merge 失败后其余步骤应保持未执行，实得：${JSON.stringify(statuses)}`);
});

/** 场景：冲突文件很多时错误信息有上限并写明冲突文件总数（EXPECT-02）。
 * 输入：【文件】同 SC-01 的分叉仓库；【命令】git merge 子命令打桩回包 30 行 CONFLICT（30 个不同
 * 文件），标准错误为空。【操作】创建发布运行并直接启动，等运行收尾。
 * 预期：merge 步失败，错误信息包含第一个冲突文件路径与总数 30（「等 30 个文件」形态），
 *       信息长度不超过 600 字（不被几百行刷屏，且符合运行记录落盘的截断口径）。
 * 单号：BUG-20261221-002
 */
test('SC-02 冲突文件很多时列出前若干个并写明总数', async function testMergeConflictManyFilesCapped(t) {
  const f = await f_openPublish(t, { diverge: true });
  // 输入：merge 子命令回包 30 个冲突文件（其余 git 调用回落内建实现）
  const names = Array.from({ length: 30 }, (_, i) => `src/mod/file-${String(i + 1).padStart(2, '0')}.js`);
  mgr.command('git').t_onRun((call) => {
    if (call.argv?.[0] !== 'merge') return undefined;
    return { status: 1, stdout: f_conflictOutput(names), stderr: '' };
  });
  t.after(() => mgr.command('git').t_onRun(null));
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  const merge = (run?.steps || []).find((s) => s.key === 'merge');
  assert.equal(merge?.status, 'failed', `合并冲突时 merge 步应失败，实得：${merge?.status} ${JSON.stringify(merge)}`);
  const message = String(merge?.error || '');
  // 预期：说明是冲突、点名冲突文件、写明总数、有长度上限
  assert.ok(message.includes('冲突'), `错误信息应说明是合并有冲突，实得：${message}`);
  assert.ok(message.includes('src/mod/file-01.js'), `错误信息应列出第一个冲突文件，实得：${message}`);
  assert.ok(message.includes('30'), `错误信息应写明冲突文件总数 30，实得：${message}`);
  assert.ok(message.length <= 600, `错误信息应有上限不被刷屏（≤600 字），实得 ${message.length} 字：${message}`);
});

/** 场景：非冲突的合并失败照常显示 git 报错原文（EXPECT-03 护栏：现行为已满足，不要求红灯，不登记进条目用例）。
 * 输入：【文件】同 SC-01 的分叉仓库；【命令】git merge 子命令打桩回包标准错误
 * 「error: refusing to merge unrelated histories」、标准输出为空。【操作】创建发布运行并直接启动。
 * 预期：merge 步失败，错误信息包含 git 的报错原文 refusing to merge unrelated histories。
 * 单号：BUG-20261221-002
 */
test('SC-G01 非冲突失败照常显示 git 报错原文', async function testMergeNonConflictShowsGitError(t) {
  const f = await f_openPublish(t, { diverge: true });
  mgr.command('git').t_onRun((call) => {
    if (call.argv?.[0] !== 'merge') return undefined;
    return { status: 1, stdout: '', stderr: 'error: refusing to merge unrelated histories\n' };
  });
  t.after(() => mgr.command('git').t_onRun(null));
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  const merge = (run?.steps || []).find((s) => s.key === 'merge');
  assert.equal(merge?.status, 'failed', `合并失败时 merge 步应失败，实得：${merge?.status} ${JSON.stringify(merge)}`);
  const message = String(merge?.error || '');
  assert.ok(message.includes('refusing to merge unrelated histories'), `非冲突失败应照常显示 git 报错原文，实得：${message}`);
});
