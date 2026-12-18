// BUG-20261218-020 发布落账范围按发布成功那一刻重算：黑盒用例经 lite 链驱动生产前后端，
// 直接请求发布运行接口并读运行记录、items.json 与条目状态文件观察，不开页面操作。
// 覆盖：版本计划创建之后才合入 dev 的条目随发布自动完成并进固化清单（README EXPECT-01 / EXPECT-02）、
// 计划清单内无关联提交 / 提交已在上一版本标签的条目按「随版本实际发出」补记（EXPECT-03）、
// 未随版本发出的条目不自动完成、不进固化清单（EXPECT-04）、已发布版本清单读 items.json（EXPECT-05）。
// 环境边界：npm 命令（test/view）与 git 推送经命令边界打桩（scripts/tests/lib/publish-remote.mjs），
// 内存 Git 与内存文件系统由 lite 链装配；pack 交给环境内建实现（本地版本包模式生成包快照）。
// 实现前红灯：落账仍消费创建时冻结的清单与计划创建时清单——计划外合入的条目停在「已合入」，
// 无关联提交的计划条目进不了 items.json。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION_ID = 'BLD-20261008-001';
const f_VERSION_FILE = `${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION_ID}/version.json`;
const f_ITEMS_FILE = `${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION_ID}/items.json`;
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_ITEM_DATA_ROOT = `${i_BOARD_ROOT}/data/requirements`;
// git add 用仓库根相对路径（内存 git 以项目根为工作目录，不收绝对路径）
const f_ITEM_DATA_REL = 'agent-team-board/data/requirements';
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];
const f_VERSION_JSON = (items) => JSON.stringify({ id: f_VERSION_ID, name: '示例版本', status: 'draft', version: '2.0.2', items });

const f_manifest = (version) => `${JSON.stringify({ name: 'release-demo', version, private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
const f_lock = (version) => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;

// npm test 全部通过时的 TAP 输出（与既有发布夹具同款）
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

// 准备：条目文档与状态文件写进内存卷。允许先种「已合入」状态、提交随后才进 git（SC-01 的
// 场景就是合入状态先落、提交在发布运行创建后才补），落账判定以提交存在与否为准。
function f_seedItem(fs, number, { status, title }) {
  const item = i_item(number, { status, ...(title ? { title } : {}) });
  const dir = `${f_ITEM_DATA_ROOT}/${item.id}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/README.md`, `# ${item.id} ${item.title}\n\n## 描述\n\n示例条目。\n`);
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${item.id}.json`, JSON.stringify(item));
  return item;
}

// 装配：发布文档与条目种子就绪；npm test / npm view 按脚本回包，git 推送挂测试远端，pack 用
// 环境内建实现；gitSetup(env) 由各场景提交计划内条目并写版本计划 version.json（提交后才有真实提交号）。
async function f_openRelease(t, { seedExtra = () => {}, gitSetup }) {
  const f = await i_openBoard(t, { git: false, seed(fs) {
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    seedExtra(fs);
  }, async setup(env) {
    t.after(i_installPublishRemote(i_createPublishRemote()));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    npm.t_onRun(async (call) => {
      const [action, name] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const target = String(call.argv[1] || '');
        if (target.includes('@2.0.2')) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n', stderr: '' };
      }
      if (action === 'test' || (action === 'run' && name === 'test')) return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      return undefined;
    });
    await gitSetup(env);
  } });
  return f;
}

// 观测：读发布运行记录（run.json 落盘事实；缺失返回 null）。
function f_readRun(runId) {
  try {
    return JSON.parse(liteFs.readFileSync(`${f_RUNS_ROOT}/${runId}/run.json`, 'utf8'));
  } catch (error) {
    assert.equal(error?.code, 'ENOENT', `读取运行记录失败：${error?.message}`);
    return null;
  }
}

// 观测：等运行收尾（succeeded / failed / canceled 任一终态）。
async function f_waitRunFinished(runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 30_000, message: '发布运行应收尾（进入 succeeded / failed / canceled）' }).toMatch(/^(succeeded|failed|canceled)$/);
  return f_readRun(runId);
}

// 操作：从版本计划创建发布运行草稿（不启动）。
async function f_createRun(f) {
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION_ID, version: '2.0.2' });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  return runId;
}

// 操作：启动发布运行（点发布直接执行动作清单）。
async function f_startRun(f, runId) {
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  assert.equal(started.status, 200, `点发布应直接启动动作清单，实得：${started.status} ${JSON.stringify(started.json)}`);
}

// 观测：读版本清单（GET /api/build/state）。
async function f_versions(f) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  return res.json.versions || [];
}

// 观测：读条目状态落盘事实。
function f_readStatus(id) {
  return JSON.parse(liteFs.readFileSync(`${i_BOARD_ROOT}/runtime/status/${id}.json`, 'utf8'));
}

// 观测：清单条目编号排序副本（断言集合相等，不约束清单内排序）。
function f_sortedItemIds(items) {
  return (Array.isArray(items) ? items : []).map((it) => String(it?.itemId || '')).filter(Boolean).sort();
}

/** 场景：版本计划创建之后才合入 dev 的条目（发布检查需求形态）随发布自动完成并进固化清单（EXPECT-01 / EXPECT-02）。
 * 输入：【文件】版本计划 2.0.2 清单为条目 001（已合入、有提交）与条目 003（待接受）；发布运行创建后，
 * 条目 002 的提交才进入 dev（状态已合入）；npm test 全过。【操作】创建发布运行记冻结基线 → 提交
 * 条目 002 → 启动发布并等收尾。
 * 预期 1：发布成功；创建时冻结清单只有 001（基线，002 尚未合入）。
 * 预期 2：001 与 002 状态都为 done，003 保持 submitted；autoDone.completed 含 001、002，不含 003。
 * 预期 3：items.json 为落账时刻重算的范围，同时含 001 与 002、不含 003，002 带真实提交号；
 * 已发布版本清单读 items.json 同口径。
 * 单号：BUG-20261218-020
 */
test('SC-01 计划外合入的条目随发布自动完成并进固化清单', async function testPostPlanMergeItemCompletesOnRelease(t) {
  const f = await f_openRelease(t, {
    seedExtra(fs) {
      f_seedItem(fs, 1, { status: 'merged', title: '示例计划条目' });
      f_seedItem(fs, 2, { status: 'merged', title: '2.0.2 发布检查第 1 次' });
      f_seedItem(fs, 3, { status: 'submitted', title: '示例未合入条目' });
    },
    async gitSetup(env) {
      env.fs.writeTextFile(f_PKG_FILE, f_manifest('2.0.2'));
      env.fs.writeTextFile(f_LOCK_FILE, f_lock('2.0.2'));
      assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
      assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json', `${f_ITEM_DATA_REL}/REQ-20261001-001`]).status, 0, '夹具文件应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交计划条目 001');
      const hashA = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
      assert.equal(env.git.i_run(['branch', 'dev', hashA]).status, 0, 'dev 应指向实际发布提交');
      assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
      env.fs.writeTextFile(f_VERSION_FILE, f_VERSION_JSON([
        { itemId: 'REQ-20261001-001', title: '示例计划条目', commits: [hashA] },
        { itemId: 'REQ-20261001-003', title: '示例未合入条目', commits: [] },
      ]));
    },
  });
  // 输入：创建发布运行，先断冻结基线（此刻 002 还没有提交）
  const runId = await f_createRun(f);
  assert.deepEqual(f_sortedItemIds(f_readRun(runId)?.frozen?.items), ['REQ-20261001-001'],
    '基线：创建时冻结清单应只有计划条目 001，不含尚未合入的 002');
  // 输入：002 此刻才提交进 dev（提交主题末尾单号构成自动关联），状态已是已合入
  const git = f.environment.git;
  assert.equal(git.i_run(['add', '--', `${f_ITEM_DATA_REL}/REQ-20261001-002`]).status, 0, '夹具应暂存条目 002 文档');
  assert.equal(git.i_run(['commit', '-m', 'fix: 发布检查示例条目 REQ-20261001-002']).status, 0, '夹具应实际提交条目 002');
  const hashB = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  // 输入：启动发布并等收尾
  await f_startRun(f, runId);
  const run = await f_waitRunFinished(runId);
  // 预期 1：发布成功
  assert.equal(run?.status, 'succeeded', `发布应成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  // 预期 2：001 与 002 都自动完成，003 不动
  assert.equal(f_readStatus('REQ-20261001-001').status, 'done', '计划条目 001 应随发布自动完成');
  assert.equal(f_readStatus('REQ-20261001-002').status, 'done', '计划外合入的条目 002 应随发布自动完成，不能停在已合入');
  assert.equal(f_readStatus('REQ-20261001-003').status, 'submitted', '未合入条目 003 应保持待接受，不随发布流转');
  const completed = (Array.isArray(run?.autoDone?.completed) ? run.autoDone.completed : []).map(String).sort();
  assert.ok(completed.includes('REQ-20261001-002'), `autoDone.completed 应含计划外条目 002，实得：${JSON.stringify(run?.autoDone)}`);
  assert.ok(!completed.includes('REQ-20261001-003'), `autoDone.completed 不应含未合入条目 003，实得：${JSON.stringify(run?.autoDone)}`);
  // 预期 3：items.json 为落账时刻重算的范围，002 带真实提交号；已发布版本清单读它
  const fixed = JSON.parse(liteFs.readFileSync(f_ITEMS_FILE, 'utf8'));
  assert.equal(fixed.version, '2.0.2', `items.json 应记录版本号 2.0.2，实得：${fixed.version}`);
  assert.deepEqual(f_sortedItemIds(fixed.items), ['REQ-20261001-001', 'REQ-20261001-002'],
    `固化清单应同时含 001 与 002、不含 003，实得：${JSON.stringify(fixed.items)}`);
  const fixedB = (Array.isArray(fixed.items) ? fixed.items : []).find((it) => it?.itemId === 'REQ-20261001-002');
  assert.deepEqual((Array.isArray(fixedB?.commits) ? fixedB.commits : []).map(String).sort(), [hashB],
    `固化清单里 002 应带真实提交号，实得：${JSON.stringify(fixedB)}`);
  const versions = await f_versions(f);
  assert.equal(versions[0]?.released, true, '版本应处于已发布');
  assert.deepEqual(f_sortedItemIds(versions[0]?.items), ['REQ-20261001-001', 'REQ-20261001-002'],
    `已发布版本清单应读 items.json 并同时含 001 与 002，实得：${JSON.stringify(versions[0]?.items)}`);
});

/** 场景：计划清单内无关联提交的条目与提交已在上一版本标签的条目，随发布补记固化清单并自动完成（EXPECT-03 / EXPECT-05）。
 * 输入：【文件】版本计划 2.0.2 清单为条目 004（已合入、无关联提交）与条目 005（已合入，提交在上一版本
 * 标签 v1.0.0 上）；npm test 全过。【操作】创建发布运行记冻结基线 → 启动发布并等收尾。
 * 预期 1：发布成功；004 与 005 状态都为 done，autoDone.completed 含两者（既有自动完成口径保持）。
 * 预期 2：items.json 同时含 004 与 005；已发布版本清单读 items.json 同口径。
 * 单号：BUG-20261218-020
 */
test('SC-02 计划内无提交与提交在上一版本标签的条目补记固化清单', async function testPlanItemsBackfilledIntoItemsJson(t) {
  const f = await f_openRelease(t, {
    seedExtra(fs) {
      f_seedItem(fs, 4, { status: 'merged', title: '示例无提交条目' });
      f_seedItem(fs, 5, { status: 'merged', title: '示例历史条目' });
    },
    async gitSetup(env) {
      assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
      assert.equal(env.git.i_run(['add', '--', ...f_DOCS, `${f_ITEM_DATA_REL}/REQ-20261001-005`]).status, 0, '夹具应暂存条目 005 文档');
      assert.equal(env.git.i_run(['commit', '-m', 'docs: 历史条目初始文档 REQ-20261001-005']).status, 0, '夹具应实际提交条目 005');
      const hashE = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
      assert.equal(env.git.i_run(['tag', 'v1.0.0']).status, 0, '夹具应打上一版本标签 v1.0.0');
      env.fs.writeTextFile(f_PKG_FILE, f_manifest('2.0.2'));
      env.fs.writeTextFile(f_LOCK_FILE, f_lock('2.0.2'));
      assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json', `${f_ITEM_DATA_REL}/REQ-20261001-004`]).status, 0, '夹具应暂存发布文件与条目 004 文档');
      assert.equal(env.git.i_run(['commit', '-m', 'chore: 版本 2.0.2 发布准备']).status, 0, '夹具应实际提交发布准备（主题不带单号，保持 004 无关联提交）');
      assert.equal(env.git.i_run(['branch', 'dev', 'HEAD']).status, 0, 'dev 应指向发布准备提交');
      assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
      env.fs.writeTextFile(f_VERSION_FILE, f_VERSION_JSON([
        { itemId: 'REQ-20261001-004', title: '示例无提交条目', commits: [] },
        { itemId: 'REQ-20261001-005', title: '示例历史条目', commits: [hashE] },
      ]));
    },
  });
  // 输入：创建发布运行，先断冻结基线（004 无关联提交，进不了创建时冻结清单）
  const runId = await f_createRun(f);
  assert.deepEqual(f_sortedItemIds(f_readRun(runId)?.frozen?.items), ['REQ-20261001-005'],
    '基线：创建时冻结清单应只有 005，无关联提交的 004 不在其中');
  // 输入：启动发布并等收尾
  await f_startRun(f, runId);
  const run = await f_waitRunFinished(runId);
  // 预期 1：发布成功，004 与 005 都自动完成
  assert.equal(run?.status, 'succeeded', `发布应成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  assert.equal(f_readStatus('REQ-20261001-004').status, 'done', '无关联提交的计划条目 004 应随发布自动完成');
  assert.equal(f_readStatus('REQ-20261001-005').status, 'done', '提交在上一版本标签的计划条目 005 应随发布自动完成');
  const completed = (Array.isArray(run?.autoDone?.completed) ? run.autoDone.completed : []).map(String).sort();
  assert.deepEqual(completed, ['REQ-20261001-004', 'REQ-20261001-005'],
    `autoDone.completed 应含 004 与 005，实得：${JSON.stringify(run?.autoDone)}`);
  // 预期 2：items.json 按「随版本实际发出」补记计划条目；已发布版本清单读它
  const fixed = JSON.parse(liteFs.readFileSync(f_ITEMS_FILE, 'utf8'));
  assert.deepEqual(f_sortedItemIds(fixed.items), ['REQ-20261001-004', 'REQ-20261001-005'],
    `固化清单应补记无提交条目 004 与历史条目 005，实得：${JSON.stringify(fixed.items)}`);
  const versions = await f_versions(f);
  assert.equal(versions[0]?.released, true, '版本应处于已发布');
  assert.deepEqual(f_sortedItemIds(versions[0]?.items), ['REQ-20261001-004', 'REQ-20261001-005'],
    `已发布版本清单应读 items.json 并含 004 与 005，实得：${JSON.stringify(versions[0]?.items)}`);
});
