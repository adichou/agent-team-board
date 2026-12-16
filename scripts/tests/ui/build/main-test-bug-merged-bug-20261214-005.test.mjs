// BUG-20261214-005 发布前 main 全量测试通路：同版本自动 Bug 已合入 dev 后不再承接追加。
// 浏览器黑盒用例（lite 链装配与 main-test-bug-return-req-20261207-001 同型：真实页面 + 生产前后端，
// npm 在命令边界打桩，main 隔离工作树经内存 Git 真实检出）。既有自动 Bug 按运行时状态文件形状
// 播种（只写初始条件：状态 + 正文标记与版本行、失败用例登记行 + 合并账本留痕 + 认领锁），
// 追加 / 新建之后的变化全部由真实发布流程产生，独立观测走 README 文件、状态文件与发布运行账本。
// 覆盖面：SC-03 同版本已合入旧单真复发不写入、不尝试退回（发布运行 mainTest.bugReturnError
// 不再出现「已合入 dev，不能退回」），新建待接受 Bug 承接本次失败，发布结论不变（README
// EXPECT-05 已合入分支）；「未合入仍承接退回」分支由 REQ-20261207-001 SC-RET-07 守护，不重复登记。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_NAMES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_FILES = Object.fromEntries(f_NAMES.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_REVIEWED = Object.fromEntries(Object.entries(f_FILES).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_VERSION = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_REVIEWED }, docs: { commitHash: '01'.repeat(20), files: f_FILES, scopeFp: 'test-scope', scopeStale: false } };
const f_MAIN_MANIFEST = { name: 'release-demo', version: '1.2.3', private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } };
const f_BUG_ID = 'BUG-20261214-903';
const f_FAIL_CASE = 'SC-MRG-02 已合入又复发的发布失败用例';
const f_FAIL_FILE = 'tests/release.test.mjs';
const f_FAIL_MESSAGE = 'Expected values to be strictly equal:';
// 发布前 main 全量测试自动登记标记与播种留痕（与 scripts/lib/cron-tasks.mjs f_MAIN_TEST_BUG_MARKER 同行文字）
const f_MAIN_TEST_BUG_MARKER = '- 来源：发布前 main 全量测试自动登记（REQ-20261201-009）';
const f_LOCK = `${i_BOARD_ROOT}/runtime/.locks/${f_BUG_ID}.lock`;
const f_MERGE_RUN_FILE = `${i_BOARD_ROOT}/runtime/commits/runs/run-seed-merge-903/run.json`;

// 环境脚本：node --test 的失败 TAP 输出（非 TTY 下 npm test 的真实输出形态）
const f_TAP_FAIL = [
  '> release-demo@1.2.3 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  'ok 1 - 用例 1',
  `not ok 2 - ${f_FAIL_CASE}`,
  '  ---',
  '  duration_ms: 12.50',
  "  type: 'test'",
  `  location: './${f_FAIL_FILE}:20:3'`,
  "  failureType: 'testCodeFailure'",
  `  error: '${f_FAIL_MESSAGE}'`,
  '  ...',
  '1..2',
  '# tests 2',
  '# pass 1',
  '# fail 1',
  '# duration_ms 4100.4',
].join('\n');

// 既有发布前 main 全量测试自动 Bug 的正文（含登记标记、版本号与失败用例登记行：
// i_ensureMainTestBug 按「标记 + 版本行」识别同版本旧单，登记行内容即本轮真复发的失败用例）
function f_bugReadmeSeed() {
  return [
    `# ${f_BUG_ID} 发布前 main 全量测试失败（v1.2.3，1 个用例）`,
    '',
    f_MAIN_TEST_BUG_MARKER,
    '- 版本：v1.2.3',
    '发布版本 v1.2.3 前在本地 main 的隔离工作树里跑全量测试未通过，由看板自动登记；发布已停止，版本保持未发布。',
    '',
    `- 失败用例：${f_FAIL_CASE}`,
    `- 所在测试文件：${f_FAIL_FILE}`,
    `- 错误信息：${f_FAIL_MESSAGE}`,
    '',
    '- 发布运行：run-seed',
    '',
    '引入来源：未定位（发布前 main 全量测试发现，排查过程见发布运行记录）。',
  ].join('\n');
}

// 装配：九份发布文档与 main 清单真实提交进 main，dev 指向同一提交并检出；既有自动 Bug 播种为
// 开发中已上报待测试（owner + 上报标记 + 认领锁），合并账本播种归属它的 phase=committed 留痕
//（commit-store i_committedItemIndex / core f_isItemMerged 的「已合入」判定事实），配置可推送的测试远端。
let remote;
async function f_openPublish(t) {
  const f = await i_openBuild(t, { git: false, versions: [f_VERSION], seed(fs) {
    for (const name of f_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(f_MAIN_MANIFEST, null, 2)}\n`);
    fs.mkdirSync(`${i_BOARD_ROOT}/data/bugs/${f_BUG_ID}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/data/bugs/${f_BUG_ID}/README.md`, f_bugReadmeSeed());
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${f_BUG_ID}.json`, JSON.stringify({
      id: f_BUG_ID, type: 'bug', title: '发布前 main 全量测试失败（v1.2.3，1 个用例）', status: 'in-progress',
      description: '发布前 main 全量测试自动登记的失败 Bug。',
      parent: null, owner: 'worker-a', createdAt: '2026-12-14T02:00:00.000Z', updatedAt: '2026-12-14T02:00:00.000Z',
      agentCompletedAt: '2026-12-14T03:00:00.000Z',
      lastReport: { at: '2026-12-14T03:00:00.000Z', coverage: null, framework: 'node:test', summary: '本单用例全绿', runId: null },
      history: [], docs: {},
    }));
    fs.writeFileSync(f_LOCK, JSON.stringify({ owner: 'worker-a', at: '2026-12-14T02:30:00.000Z' })); // 开发中现场：认领锁
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/commits/runs/run-seed-merge-903`, { recursive: true });
    fs.writeFileSync(f_MERGE_RUN_FILE, JSON.stringify({
      phase: 'committed',
      itemId: f_BUG_ID,
      commits: [{ hash: 'seed9030abcdef0123456789abcdef0123456789' }],
      batchId: null,
      createdAt: '2026-12-14T03:30:00.000Z',
      finishedAt: '2026-12-14T03:30:05.000Z',
    }));
  }, async setup(env) {
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    const addFiles = [...f_NAMES, 'package.json'];
    assert.equal(env.git.i_run(['add', '--', ...addFiles]).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_log()[0].hash;
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]'), '发布步骤应提供「发布」入口').toBeVisible();
  return f;
}

// 环境脚本：npm install 成功、npm test 返回失败 TAP（命令边界替身）
function f_scriptNpm(t) {
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(async call => {
    const [action, name] = call.argv;
    if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
    if (action === 'test' || (action === 'run' && name === 'test')) return { status: 1, stdout: f_TAP_FAIL, stderr: '' };
    return undefined;
  });
}

// 读取：发布运行账本（runtime/builds/publish-runs/<id>/run.json），本夹具每次发布恰一轮
function f_publishRun(f) {
  const dir = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
  const ids = f.environment.fs.listDir(dir).filter(name => !name.startsWith('.'));
  assert.equal(ids.length, 1, `应恰有一轮发布运行记录：${ids.join(',')}`);
  return JSON.parse(f.environment.fs.readTextFile(`${dir}/${ids[0]}/run.json`));
}

// 读取：既有自动 Bug 的状态文件与正文；Bug 目录清单（识别新建）
const f_bugState = (f) => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${f_BUG_ID}.json`));
const f_bugReadme = (f) => f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/bugs/${f_BUG_ID}/README.md`);
const f_bugDirs = (f) => f.environment.fs.listDir(`${i_BOARD_ROOT}/data/bugs`).filter(name => name.startsWith('BUG-')).sort();
const f_bugStateOf = (f, id) => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${id}.json`));
const f_bugReadmeOf = (f, id) => f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/bugs/${id}/README.md`);

// 操作：点「发布」并等待二次确认弹窗就绪，随后确认发布并等待流程落定（失败后按钮恢复可点）
async function f_confirmAndWait(f) {
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo'), '检查通过后应进入二次确认').toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await expect.poll(async () => {
    const responded = f.environment.http.requests.some(r => r.method === 'POST' && r.path.endsWith('/start') && r.serverResponse);
    if (!responded) return false;
    const button = f.page.locator('[data-rel-publish]');
    return (await button.innerText()) === '已发布' || !(await button.isDisabled());
  }, { timeout: 20_000, message: '发布流程应落定' }).toBe(true);
}

/**
 * 场景：SC-03 同版本的发布前 main 全量测试自动 Bug 已合入 dev（待测试 + 合回留痕），再次发布
 * 失败时不再承接追加，新建待接受 Bug 承接本次失败，发布结论不变（README EXPECT-05 已合入分支）。
 * 输入：播种开发中已上报待测试的同版本自动 Bug（登记标记 + 版本行 + 失败用例登记行 + 认领锁），
 * 合并账本播种归属它的 phase=committed 留痕；发布失败用例名就是旧单登记过的那条（真复发）。
 * 预期：旧单 README 逐字一致、状态与上报标记、认领锁不变；发布运行 mainTest.bugIds 只关联新建的
 * 待接受 Bug、不写受阻原因（不再出现「已合入 dev，不能退回」）；发布仍失败、版本保持未发布。
 * 单号：BUG-20261214-005（EXPECT-05）。
 * 当前红灯原因：i_ensureMainTestBug 只跳过 done、不看合回留痕——旧单被写入追加记录，退回被合回
 * 防呆拦下，mainTest.bugReturnError 写入「已合入 dev，不能退回」，也没有新建 Bug。 */
test('SC-03 已合入同版本发布前main测试Bug不承接追加并新建', async function testMergedMainTestBugNotAppendedAndNewBugFiled(t) {
  const f = await f_openPublish(t);
  f_scriptNpm(t);
  // 基线：播种的合并账本留痕被系统按「已合入」识别——REQ-20261215-003 起已合入是独立状态，
  // 看板轮询即把「开发中 + 已上报 + 合回账本」的存量条目迁移为 merged（mergeState 徽标字段随
  // 徽标取消一并下线，观测面换成状态本身）；留存旧单正文用于逐字比对
  const board = await f.environment.http.request('GET', `/api/board?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(board.status, 200, `看板列表接口应可用：HTTP ${board.status}`);
  const seeded = (board.json?.items || []).find((it) => it.id === f_BUG_ID);
  assert.equal(seeded?.status, 'merged', `基线：播种的合并账本应被系统判为已合入：${JSON.stringify(seeded && seeded.status)}`);
  const seed = f_bugReadme(f);
  await f_confirmAndWait(f);

  // 预期 1：发布结论不变（发布仍失败、版本保持未发布）
  const run = f_publishRun(f);
  assert.equal(run.status, 'failed', `发布应保持失败：${run.status}`);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '测试失败不得置为已发布');
  // 预期 2：不尝试退回，发布运行记录无受阻原因（不再出现「已合入 dev，不能退回」，EXPECT-05）
  assert.ok(!run.mainTest?.bugReturnError, `已合入旧单不得再尝试退回，发布运行记录不得写受阻原因：${JSON.stringify(run.mainTest)}`);
  // 预期 3：新建 Bug 承接本次失败，发布运行账本只关联新单
  const bugs = f_bugDirs(f);
  const newId = bugs.find((id) => id !== f_BUG_ID);
  assert.ok(newId, `已合入的同版本旧单不承接追加，应新建 Bug：${bugs.join(',')}`);
  assert.deepEqual(run.mainTest?.bugIds, [newId], `发布运行应只关联新单：${JSON.stringify(run.mainTest)}`);
  // 预期 4：旧单零变化（README 逐字一致；状态、上报标记、认领者、认领锁不动）
  assert.equal(f_bugReadme(f), seed, '已合入旧单 README 不得被写入追加记录（应与运行前逐字一致）');
  const st = f_bugState(f);
  assert.equal(st.status, 'merged', `已合入旧单状态不得变动（保持已合入，REQ-20261215-003）：${st.status}`);
  assert.equal(st.owner, 'worker-a', '认领者不得清空');
  assert.ok(st.agentCompletedAt, '上报标记不得清除');
  assert.ok(f.environment.fs.exists(f_LOCK), '认领锁不得删除');
  // 预期 5：新单为待接受，正文按同版本登记（登记标记 + 版本行 + 失败用例行）
  const newState = f_bugStateOf(f, newId);
  assert.equal(newState.status, 'submitted', `新 Bug 应处于待接受：${newState.status}`);
  const newReadme = f_bugReadmeOf(f, newId);
  assert.ok(newReadme.includes(f_MAIN_TEST_BUG_MARKER), `新单正文应带发布前 main 测试登记标记：${newReadme.slice(0, 400)}`);
  assert.ok(newReadme.includes('- 版本：v1.2.3'), `新单正文应登记同版本号：${newReadme.slice(0, 400)}`);
  assert.ok(newReadme.includes(`- 失败用例：${f_FAIL_CASE}`), `新单正文应登记本次失败用例：${newReadme.slice(0, 400)}`);
});
