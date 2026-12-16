// REQ-20261215-004 一键发布动作清单（运行记录契约）：黑盒用例经 lite 链驱动生产前后端，
// 直接请求发布运行接口并读运行记录观察，不开页面。覆盖：点发布直接执行、四项检查是动作清单
// 前四步且任一步失败即停（SPEC-19 / SPEC-20）、十三步顺序（SPEC-21）、全量测试失败只自动重跑
// 失败用例一次（SPEC-22）、不再有「写回版本号并提交」步（SPEC-23）、发布成功固化 items.json
// 且已发布版本的条目清单读它（SPEC-03 / SPEC-24）。
// 环境边界：npm 命令（test/view）与 git 推送经命令边界打桩（scripts/tests/lib/publish-remote.mjs），
// 内存 Git 与内存文件系统由 lite 链装配；pack 交给环境内建实现（本地版本包模式生成包快照）。
// 实现前红灯：发布运行创建要求已合并版本与手选条目（400）、启动要求预检令牌、动作清单仍是旧七步。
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
const f_ITEMS_FILE = `${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/items.json`;
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];
// 改后的动作清单：十三步，前四步是检查，不再有 writeback（SPEC-19 / SPEC-21 / SPEC-23）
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
// npm test 有一个失败用例时的 TAP 输出（失败用例名带 RERUN-DEMO 标记，供重跑断言定位）
const f_TAP_FAIL = [
  '> release-demo@2.0.2 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  'ok 1 - 用例 1',
  'ok 2 - 用例 2',
  'not ok 3 - SC-RERUN-DEMO 失败示例用例',
  '  ---',
  "  error: 'Expected values to be strictly equal:'",
  '  ...',
  'ok 4 - 用例 4',
  '1..4',
  '# tests 4',
  '# pass 3',
  '# fail 1',
].join('\n');

// 装配：六份发布文档、版本计划（2.0.2）与已合入条目种子，package.json / package-lock.json 为
// pkgVersion 并真实提交进 main（dev 指向同一提交并检出）；npm test / npm view 按脚本回包，
// npm pack / publish 不打桩（本地版本包模式生成包快照）；git 推送挂测试远端。
// testScript(n) 返回第 n 次 npm test 的回包（null 时默认全部通过）。
async function f_openPublish(t, { pkgVersion = '2.0.2', testScript = null, remoteOptions = {} } = {}) {
  let remote = null;
  const f = await i_openBoard(t, { git: false, seed(fs) {
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    // 版本计划种子：只填版本号的草稿
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/version.json`, JSON.stringify(f_VERSION));
    // 已合入条目种子：待测试（已上报）条目，归属提交在下方 setup 提交进 dev / main
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    remote = i_createPublishRemote(remoteOptions);
    t.after(i_installPublishRemote(remote));
    // npm 命令边界打桩：test 按次数回包、view 区分「精确版本不存在」与「历史版本列表」；
    // pack / publish 不打桩，交给环境内建实现（本地版本包模式）
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    let testCalls = 0;
    npm.t_onRun(async (call) => {
      const [action, name] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const target = String(call.argv[1] || '');
        if (target.includes(`@${pkgVersion}`)) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test' || (action === 'run' && name === 'test')) {
        testCalls += 1;
        const outcome = testScript ? testScript(testCalls) : null;
        if (outcome) return outcome;
        return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      }
      return undefined;
    });
    // 输入：main 提交（发布文档 + 版本文件），dev 指向同一提交并检出；主题带条目单号构成「已合入」
    env.fs.writeTextFile(f_PKG_FILE, f_manifest(pkgVersion));
    env.fs.writeTextFile(f_LOCK_FILE, f_lock(pkgVersion));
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
async function f_waitRunFinished(http, runId) {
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
  assert.equal(started.status, 200, `点发布应直接启动动作清单（不再要求预检令牌），实得：${started.status} ${JSON.stringify(started.json)}`);
  return runId;
}

// 读取版本清单（GET /api/build/state）。
async function f_versions(f) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  return res.json.versions || [];
}

// 发布运行目录里的安装包文件名清单。
function f_tarballs(runId) {
  return liteFs.readdirSync(`${f_RUNS_ROOT}/${runId}`).filter((name) => name.endsWith('.tgz'));
}

// 测试执行类命令调用（npm test / node --test 两种形态都算）。
function f_testCalls() {
  return liteChildProcess.t_calls().filter((call) => {
    if (call.command === 'npm') {
      const [action, name] = call.args;
      return action === 'test' || (action === 'run' && name === 'test');
    }
    if (call.command === 'node') return call.args.includes('--test');
    return false;
  });
}

/** 场景：四项检查就绪时一键发布按十三步顺序成功（SPEC-19 / SPEC-20 / SPEC-21 / SPEC-23 / SPEC-03 / SPEC-24）。
 * 输入：【文件】dev / main 的 package.json 与 package-lock.json 都是 2.0.2（检查 1、3 通过）；
 * 依赖相对 main 无变化（检查 2 通过）；唯一条目已合入、无在途任务（检查 4 通过）；
 * npm test 全过。【操作】创建发布运行并直接启动，等运行收尾。
 * 预期 1：动作清单十三步、前四步是检查，且没有「写回版本号并提交」步。
 * 预期 2：发布成功；main 包含 dev 提交并打上 v2.0.2 标签；dev、main 与标签都推到远端。
 * 预期 3：只有 main 打包产物保留（dev 打包成功后删除）。
 * 预期 4：发布成功时范围固化 items.json，版本清单读它作为条目清单。
 * 单号：REQ-20261215-004
 */
test('SC-01 一键发布按十三步顺序成功', async function testPublishThirteenStepsSucceed(t) {
  const f = await f_openPublish(t);
  // 输入：创建发布运行并直接启动
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  // 预期 1：十三步新顺序，前四步是检查，没有写回版本号步
  assert.deepEqual((run?.steps || []).map((s) => s.key), f_NEW_STEPS,
    `动作清单应按十三步新顺序执行，实得：${JSON.stringify((run?.steps || []).map((s) => s.key))}`);
  assert.equal(run?.status, 'succeeded', `四项检查就绪的版本应发布成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  // 预期 2：dev 合入 main、打标签、推送三者
  const git = f.environment.git;
  const mainSha = git.i_run(['rev-parse', 'main']).stdout.trim();
  assert.equal(git.i_run(['rev-parse', 'dev']).stdout.trim(), mainSha, '合并后 main 应包含 dev 的全部提交');
  assert.equal(git.i_run(['rev-parse', 'v2.0.2']).stdout.trim(), mainSha, '标签 v2.0.2 应打在 main 最新提交上');
  const pushedBranches = [...new Set(f.remote.pushes.filter((p) => p.ok).map((p) => p.branch))].sort();
  assert.deepEqual(pushedBranches, ['dev', 'main', 'v2.0.2'], `dev、main 与版本标签都应推到远端，实得：${JSON.stringify(f.remote.pushes)}`);
  // 预期 3：只有 main 打包产物保留
  assert.deepEqual(f_tarballs(runId), ['release-demo-2.0.2.tgz'], `应只保留 main 打包产物，实得：${JSON.stringify(f_tarballs(runId))}`);
  // 预期 4：范围固化 items.json，已发布版本的条目清单读它
  const itemsRaw = liteFs.readFileSync(f_ITEMS_FILE, 'utf8');
  assert.ok(itemsRaw.includes('REQ-20261001-001'), `发布成功应固化范围到 items.json，实得：${itemsRaw.slice(0, 300)}`);
  const versions = await f_versions(f);
  assert.deepEqual((versions[0]?.items || []).map((it) => it.itemId), ['REQ-20261001-001'],
    `已发布版本的条目清单应读 items.json，实得：${JSON.stringify(versions[0]?.items)}`);
});

/** 场景：dev 全量测试失败时只自动重跑失败用例一次（SPEC-22）。
 * 输入：【文件】同 SC-01；npm test 第一次回 1 个失败用例（SC-RERUN-DEMO），之后全部通过。
 * 【操作】创建发布运行并直接启动，等运行收尾。
 * 预期 1：发布最终成功，dev-test 步为已完成且记下重跑情况。
 * 预期 2：恰好一次重跑命令指向失败用例（命令参数含失败用例名），不是重跑整个全量。
 * 单号：REQ-20261215-004
 */
test('SC-02 全量测试失败只重跑失败用例一次', async function testPublishRerunsOnlyFailedCases(t) {
  const f = await f_openPublish(t, { testScript: (n) => (n === 1 ? { status: 1, stdout: f_TAP_FAIL, stderr: '' } : null) });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  // 预期 1：失败用例重跑通过视为该步通过，发布继续到成功
  assert.equal(run?.status, 'succeeded', `失败用例重跑通过后发布应成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const devTest = (run?.steps || []).find((s) => s.key === 'dev-test');
  assert.equal(devTest?.status, 'done', `dev 全量测试步应为已完成，实得：${devTest?.status}`);
  assert.ok(JSON.stringify(devTest?.rerun || '').includes('SC-RERUN-DEMO'), `应记下失败用例的重跑情况，实得：${JSON.stringify(devTest)}`);
  // 预期 2：恰好一次重跑命令指向失败用例
  const rerunCalls = f_testCalls().filter((call) => call.args.join(' ').includes('SC-RERUN-DEMO'));
  assert.equal(rerunCalls.length, 1, `应恰好一次只重跑失败用例，实得：${JSON.stringify(f_testCalls().map((c) => c.args))}`);
});

/** 场景：版本号未写入 dev 时停在第一步，后面的步骤不执行（SPEC-19 / SPEC-22）。
 * 输入：【文件】dev / main 的版本文件都是 1.2.2（检查 1 不通过）。【操作】创建发布运行并直接启动，等运行收尾。
 * 预期：运行以失败收尾，version-check 步失败，其余十二步保持未执行。
 * 单号：REQ-20261215-004
 */
test('SC-03 检查不通过停在第一步', async function testPublishStopsWhenVersionNotWritten(t) {
  const f = await f_openPublish(t, { pkgVersion: '1.2.2' });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(f.environment.http, runId);
  assert.equal(run?.status, 'failed', `版本号未写入 dev 时发布应失败收尾，实得：${run?.status}`);
  const statuses = Object.fromEntries((run?.steps || []).map((s) => [s.key, s.status]));
  assert.equal(statuses['version-check'], 'failed', `第一步应失败，实得：${statuses['version-check']}`);
  assert.deepEqual(f_NEW_STEPS.slice(1).map((key) => statuses[key]), Array(12).fill('pending'),
    `失败后其余步骤应保持未执行，实得：${JSON.stringify(statuses)}`);
});
