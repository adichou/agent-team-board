// REQ-20261220-010 发布前检查未提交的非条目文档：黑盒用例经 lite 链驱动生产发布前后端，
// 直接请求发布运行接口并读运行记录观察，不开页面。覆盖：第④步「dev 是干净的」拦截未提交的
// 非条目文档并点名（SPEC-01 / SPEC-05）、条目目录内未提交改动不阻塞且通过 detail 可见（SPEC-02）、
// 第⑦步合并前复核拦运行中途新出现的未提交文档（SPEC-03）、非条目与条目路径并存时只点名非条目
// 路径（AC-04）。
// 环境边界：npm 命令（test/view）与 git 推送经命令边界打桩（scripts/tests/lib/publish-remote.mjs），
// 内存 Git 与内存文件系统由 lite 链装配；pack 交给环境内建实现（本地版本包模式生成包快照）。
// 实现前红灯：「dev 是干净的」尚不检查工作区 git 状态——脏文档不拦、通过 detail 无检查结论。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_ITEM_DOC_FILE = `${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE'];
// 改后的动作清单：十三步，前四步是检查（对齐 REQ-20261215-004 既有口径）
const f_NEW_STEPS = ['version-check', 'deps-check', 'remote-version', 'dev-clean', 'dev-test', 'dev-pack', 'merge', 'main-test', 'main-pack', 'tag', 'push', 'released', 'publish'];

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

// 装配：六份发布文档、版本计划（2.0.2）与已合入条目种子，package.json / package-lock.json 为
// pkgVersion 并真实提交进 main（dev 指向同一提交并检出）；npm test / npm view 按脚本回包；
// git 推送挂测试远端。dirty(seed) 在提交前写好工作区里的未跟踪文件；dirtyAfterCommit(fs) 在
// 夹具实际提交之后再改动已跟踪文件，制造真正的未提交修改（提交前改动会被夹具提交吞掉）；
// midRun(fs) 在 npm test 期间写入运行中途才出现的未提交文件（默认不做）。
async function f_openPublish(t, { dirty = null, dirtyAfterCommit = null, midRun = null, failGitStatus = false } = {}) {
  let remote = null;
  const f = await i_openBoard(t, { git: false, seed(fs) {
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    if (dirty) dirty(fs);
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/version.json`, JSON.stringify(f_VERSION));
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(f_ITEM_DOC_FILE, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    remote = i_createPublishRemote({});
    t.after(i_installPublishRemote(remote));
    if (failGitStatus) {
      // 输入：git status 单独失败（其余 git 子命令照常走测试远端），模拟「git 状态取不到」的降级分支。
      // t_onRun 是单处理器替换语义：不能另挂一个只管 status 的桩，否则会把测试远端处理器整个
      // 替换掉（push / remote 查询落到内存 Git 上，发布在推送步失败）。这里在测试远端处理器
      // 外面包一层组合处理器：status 回失败，其余子命令原样委托。
      assert.ok(remote?.i_handler, '测试远端应暴露已挂的 git 处理器供组合委托');
      const remoteHandler = remote.i_handler;
      const gitCmd = mgr.command('git');
      t.after(() => gitCmd.t_onRun(null));
      gitCmd.t_onRun((call) => {
        if (call.argv[0] === 'status') return { status: 1, stdout: '', stderr: 'fatal: not a git repository' };
        return remoteHandler(call);
      });
    }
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
      if (action === 'test' || (action === 'run' && name === 'test')) {
        if (midRun) midRun(liteFs);
        return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      }
      return undefined;
    });
    // 输入：main 提交（发布文档 + 版本文件），dev 指向同一提交并检出；主题带条目单号构成「已合入」
    env.fs.writeTextFile(f_PKG_FILE, f_manifest('2.0.2'));
    env.fs.writeTextFile(f_LOCK_FILE, f_lock('2.0.2'));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
    if (dirtyAfterCommit) dirtyAfterCommit(env.fs);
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

// 运行记录各步骤的 key → status 映射。
function f_stepStatuses(run) {
  return Object.fromEntries((run?.steps || []).map((s) => [s.key, s.status]));
}

// 运行记录各步骤的 key → step 对象映射。
function f_stepMap(run) {
  return Object.fromEntries((run?.steps || []).map((s) => [s.key, s]));
}

/** 场景：已跟踪的非条目文档有未提交修改时，第④步失败点名该文件并停住后续步骤（SPEC-01 / SPEC-05 / AC-01）。
 * 输入：【文件】dev / main 版本文件均为 2.0.2（检查 1、3 通过），唯一条目已合入、无在途任务；
 * 工作区里 README.md（已跟踪、非条目路径）在提交后又被修改且未提交。【操作】创建发布运行并直接启动，等收尾。
 * 预期：运行失败收尾；dev-clean 步 failed 且错误信息含 README.md；其后十二步保持 pending；
 * 版本计划未置为已发布、无标签、无推送。
 * 单号：REQ-20261220-010
 */
test('SC-01 未提交的非条目文档拦住第④步并点名文件', async function testUncommittedNonItemDocBlocksDevClean(t) {
  const f = await f_openPublish(t, { dirtyAfterCommit(fs) {
    // 输入：夹具提交后再次修改 README.md，制造已跟踪非条目文档的未提交修改
    //（必须在提交后改，提交前改会被夹具的 git add + commit 一起提交掉，工作区反而干净）
    fs.writeTextFile(`${i_PROJECT_ROOT}/README.md`, '# README 本地改动未提交\n');
  } });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  assert.equal(run?.status, 'failed', `存在未提交非条目文档时发布应失败收尾，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const statuses = f_stepStatuses(run);
  assert.equal(statuses['dev-clean'], 'failed', `第④步应因未提交的非条目文档失败，实得：${statuses['dev-clean']}`);
  const errorText = JSON.stringify([f_stepMap(run)['dev-clean']?.error, run?.error]);
  assert.ok(errorText.includes('README.md'), `失败信息应点名未提交文件 README.md，实得：${errorText}`);
  assert.deepEqual(f_NEW_STEPS.slice(4).map((key) => statuses[key]), Array(9).fill('pending'),
    `第④步失败后后续九步应保持未执行，实得：${JSON.stringify(statuses)}`);
  // 预期：无发布副作用——无标签、无推送
  assert.deepEqual(f.remote.pushes, [], `失败时不应推送任何分支与标签，实得：${JSON.stringify(f.remote.pushes)}`);
  const git = f.environment.git;
  assert.notEqual(git.i_run(['rev-parse', '--verify', 'v2.0.2']).status, 0, '失败时不应打版本标签');
});

/** 场景：未提交改动全部在条目目录内时第④步通过，发布完整成功且 detail 带检查结论（SPEC-02 / AC-02）。
 * 输入：【文件】版本检查就绪；工作区的未提交内容只有条目目录内的新文件（未跟踪的条目文档）。
 * 【操作】创建发布运行并直接启动，等收尾。
 * 预期：dev-clean 步 done 且 detail 含「无非条目的未提交文档」；发布成功、打标签并推送。
 * 单号：REQ-20261220-010
 */
test('SC-02 条目目录内的未提交改动不阻塞发布', async function testItemDocChangesDoNotBlockPublish(t) {
  const f = await f_openPublish(t, { dirty(fs) {
    // 输入：条目目录内新增未跟踪文档（应被豁免，不参与「dev 是干净的」判定）
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/design`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/design/notes.md`, '# 设计草稿\n');
  } });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  const devClean = f_stepMap(run)['dev-clean'];
  assert.equal(devClean?.status, 'done', `条目目录内的未提交改动不应阻塞第④步，实得：${devClean?.status} ${JSON.stringify(devClean?.error)}`);
  assert.ok(String(devClean?.detail || '').includes('无非条目的未提交文档'),
    `通过说明应写明检查过未提交文档，实得：${JSON.stringify(devClean?.detail)}`);
  assert.equal(run?.status, 'succeeded', `条目改动豁免后发布应成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const pushedBranches = [...new Set(f.remote.pushes.filter((p) => p.ok).map((p) => p.branch))].sort();
  assert.deepEqual(pushedBranches, ['dev', 'main', 'v2.0.2'], `dev、main 与版本标签都应推到远端，实得：${JSON.stringify(f.remote.pushes)}`);
});

/** 场景：第④步通过后运行中途新出现的未提交非条目文档被第⑦步合并前复核拦下（SPEC-03 / AC-03）。
 * 输入：【文件】启动时工作区干净（条目目录豁免内的未跟踪文档除外）；npm test 执行期间在工作区
 * 根部新写未跟踪文档 NOTES.md。【操作】创建发布运行并直接启动，等收尾。
 * 预期：dev-clean 步 done；merge 步 failed 且错误信息含 NOTES.md；tag 及之后步骤保持 pending；无推送。
 * 单号：REQ-20261220-010
 */
test('SC-03 合并前复核拦住运行中途出现的未提交文档', async function testMergeRecheckBlocksMidRunDirtyDoc(t) {
  const f = await f_openPublish(t, { midRun(fs) {
    // 输入：npm test 期间（第④步已通过）新写一个未跟踪的非条目文档
    fs.writeFileSync(`${i_PROJECT_ROOT}/NOTES.md`, '# 运行中途冒出来的未提交文档\n');
  } });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  const statuses = f_stepStatuses(run);
  assert.equal(statuses['dev-clean'], 'done', `启动时工作区无未提交非条目文档，第④步应通过，实得：${statuses['dev-clean']}`);
  assert.equal(statuses['merge'], 'failed', `合并前复核应拦住运行中途出现的未提交文档，实得：${statuses['merge']} ${JSON.stringify(f_stepMap(run)['merge']?.error)}`);
  const mergeError = JSON.stringify([f_stepMap(run)['merge']?.error, run?.error]);
  assert.ok(mergeError.includes('NOTES.md'), `复核失败信息应点名 NOTES.md，实得：${mergeError}`);
  assert.deepEqual(f_NEW_STEPS.slice(9).map((key) => statuses[key]), Array(4).fill('pending'),
    `合并失败后 tag 及之后步骤应保持未执行，实得：${JSON.stringify(statuses)}`);
  assert.deepEqual(f.remote.pushes, [], `合并被拦时不应推送，实得：${JSON.stringify(f.remote.pushes)}`);
});

/** 场景：未跟踪非条目文档与条目目录内未提交改动并存时，失败信息只点名非条目路径（SPEC-01 / AC-04）。
 * 输入：【文件】工作区同时有未跟踪根部文档 NOTES.md 和条目目录内的新文档。【操作】创建发布运行并直接启动，等收尾。
 * 预期：dev-clean 步 failed；错误信息含 NOTES.md 且不含条目目录路径；发布无推送。
 * 单号：REQ-20261220-010
 */
test('SC-04 并存脏路径只点名非条目文档', async function testOnlyNonItemPathsAreNamed(t) {
  const f = await f_openPublish(t, { dirty(fs) {
    // 输入：非条目未跟踪文档 + 条目目录内未提交新文档并存
    fs.writeFileSync(`${i_PROJECT_ROOT}/NOTES.md`, '# 未跟踪的非条目文档\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/extra.md`, '# 条目目录内的未提交文档\n');
  } });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  const statuses = f_stepStatuses(run);
  assert.equal(statuses['dev-clean'], 'failed', `存在未提交非条目文档时第④步应失败，实得：${statuses['dev-clean']}`);
  const errorText = JSON.stringify([f_stepMap(run)['dev-clean']?.error, run?.error]);
  assert.ok(errorText.includes('NOTES.md'), `失败信息应点名非条目文档 NOTES.md，实得：${errorText}`);
  assert.ok(!errorText.includes('agent-team-board/data'), `条目目录路径不应被点名，实得：${errorText}`);
  assert.deepEqual(f.remote.pushes, [], `失败时不应推送，实得：${JSON.stringify(f.remote.pushes)}`);
});

/** 场景：git status 失败（其余 git 能力正常）时第④步按「无法判定」跳过未提交文档检查且不阻塞发布（SPEC-04 / UC-01 降级分支）。
 * 输入：【文件】检查就绪、工作区干净；【环境】git 命令边界对 status 子命令回失败，其余子命令走内存 Git。
 * 【操作】创建发布运行并直接启动，等收尾。
 * 预期：dev-clean 步 done 且 detail 含「未能检查未提交文档」；发布完整成功。
 * 单号：REQ-20261220-010
 */
test('SC-05 git 状态取不到时跳过未提交文档检查不阻塞', async function testGitStatusFailureSkipsDocCheck(t) {
  const f = await f_openPublish(t, { failGitStatus: true });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  const devClean = f_stepMap(run)['dev-clean'];
  assert.equal(devClean?.status, 'done', `git 状态取不到时第④步不应因此失败，实得：${devClean?.status} ${JSON.stringify(devClean?.error)}`);
  assert.ok(String(devClean?.detail || '').includes('未能检查未提交文档'),
    `通过说明应写明无法检查未提交文档及原因，实得：${JSON.stringify(devClean?.detail)}`);
  assert.equal(run?.status, 'succeeded', `降级分支不应阻塞发布，实得：${run?.status} ${JSON.stringify(run?.error)}`);
});
