// REQ-20261207-001 发布前 main 全量测试自动 Bug 追加失败记录后自动退回已接受：浏览器黑盒用例
//（lite 链装配与 main-full-test-req-20261201-009 同型：真实页面 + 生产前后端，npm 在命令边界打桩，
// main 隔离工作树经内存 Git 真实检出）。既有自动 Bug 按运行时状态文件形状播种（只写初始条件：
// 状态 + 正文标记 + 同版本号），追加与退回之后的变化全部由真实发布流程产生。
// 覆盖面：已计划追加后自动退回已接受、发布结论不变（SPEC-06 正常流程）；待人工决策中 / 未作答
// 分析确认不退回、原因落账 mainTest.bugReturnError、发布结论不变（SPEC-03 第 2、3 类，发布是
// 用户手动动作，可真实触达这两类退回防呆）。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_seedHold } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_NAMES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_FILES = Object.fromEntries(f_NAMES.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_REVIEWED = Object.fromEntries(Object.entries(f_FILES).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_VERSION = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_REVIEWED }, docs: { commitHash: '01'.repeat(20), files: f_FILES, scopeFp: 'test-scope', scopeStale: false } };
const f_MAIN_MANIFEST = { name: 'release-demo', version: '1.2.3', private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } };
const f_BUG_ID = 'BUG-20261001-009';
const f_FAIL_CASE = 'SC-07 发布后保持未发布';
const f_FAIL_FILE = 'tests/release.test.mjs';
const f_FAIL_MESSAGE = 'Expected values to be strictly equal:';
// 发布前 main 全量测试自动登记标记（与 scripts/lib/cron-tasks.mjs f_MAIN_TEST_BUG_MARKER 同行文字）
const f_MAIN_TEST_BUG_MARKER = '- 来源：发布前 main 全量测试自动登记（REQ-20261201-009）';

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

// 既有发布前 main 全量测试自动 Bug 的正文（含登记标记与版本号：i_ensureMainTestBug 的去重识别判据）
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

// 装配：九份发布文档与 main 清单真实提交进 main，dev 指向同一提交并检出；既有自动 Bug 按给定
// 状态播种（planned / 开发中已上报现场），按 seedBlocker 决定是否补一枚活跃防呆记录（hold /
// 等待作答的分析确认——发布是用户手动动作，不受定时任务整轮延后口径影响，可真实触达这两类
// 退回防呆），配置可推送的测试远端。
let remote;
async function f_openPublish(t, { bugOverrides = {}, seedBlocker = null } = {}) {
  const bug = {
    id: f_BUG_ID, type: 'bug', title: '发布前 main 全量测试失败（v1.2.3，1 个用例）',
    status: 'planned', description: '发布前 main 全量测试自动登记的失败 Bug。',
    owner: null, agentCompletedAt: null, lastReport: null,
    ...bugOverrides,
  };
  const f = await i_openBuild(t, { git: false, versions: [f_VERSION], seed(fs) {
    for (const name of f_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(f_MAIN_MANIFEST, null, 2)}\n`);
    fs.mkdirSync(`${i_BOARD_ROOT}/data/bugs/${f_BUG_ID}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/data/bugs/${f_BUG_ID}/README.md`, f_bugReadmeSeed());
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${f_BUG_ID}.json`, JSON.stringify({
      id: bug.id, type: bug.type, title: bug.title, status: bug.status, description: bug.description,
      parent: null, owner: bug.owner, createdAt: '2026-10-01T08:00:00.000Z', updatedAt: '2026-10-01T08:00:00.000Z',
      agentCompletedAt: bug.agentCompletedAt, lastReport: bug.lastReport, history: [], docs: {},
    }));
    if (seedBlocker === 'hold') i_seedHold(fs, f_BUG_ID);
    if (seedBlocker === 'confirm') f_seedAnalyzeConfirm(fs);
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

// 读取：既有自动 Bug 的状态文件与正文
const f_bugState = (f) => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${f_BUG_ID}.json`));
const f_bugReadme = (f) => f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/bugs/${f_BUG_ID}/README.md`);

// 播种等待作答的分析确认记录（kind=analyze、state=waiting，与运行时账本同形状）
function f_seedAnalyzeConfirm(fs) {
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`, JSON.stringify({
    version: 1, archived: {},
    items: {
      [f_BUG_ID]: {
        state: 'waiting', round: 1, kind: 'analyze', itemId: f_BUG_ID, title: '确认分析口径',
        declaredAt: '2026-10-01T09:00:00.000Z', declaredBy: 'analysis-a', reason: '分析发现规格歧义，请人工确认口径',
        questions: [{ id: 'q1', question: '按方案 A 还是方案 B 处理追加失败？', answer: null }],
        projectRoot: i_PROJECT_ROOT, fingerprint: { version: 1, files: {} },
        events: [{ at: '2026-10-01T09:00:00.000Z', kind: 'declared', by: 'analysis-a', note: '声明确认问题' }],
      },
    },
  }));
}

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
 * 场景：SC-RET-09 已计划的发布前 main 全量测试自动 Bug，追加失败记录后自动退回已接受且发布结论
 * 不变（README SPEC-06 正常流程）。
 * 输入：播种已计划自动 Bug（正文带登记标记与 v1.2.3 版本号）；发布失败命中去重追加。
 * 预期：Bug 状态回 accepted、历史留痕（备注含「追加失败记录」与发布运行编号）、追加记录保留；
 * 发布仍失败、版本保持未发布；发布运行 mainTest 关联该 Bug 且不写受阻原因。
 * 单号 REQ-20261207-001（SPEC-06）。
 * 当前红灯原因：追加后不做状态退回（i_ensureMainTestBug 只写正文），Bug 保持已计划。 */
test('SC-RET-07 发布前main全量测试追加后自动退回已接受且发布结论不变', async function testMainTestBugReturnsToAcceptedAfterAppend(t) {
  const f = await f_openPublish(t);
  f_scriptNpm(t);
  await f_confirmAndWait(f);

  // 预期 1：发布结论不变（SPEC-06）
  const run = f_publishRun(f);
  assert.equal(run.status, 'failed', `发布应保持失败：${run.status}`);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '测试失败不得置为已发布');
  assert.deepEqual(run.mainTest?.bugIds, [f_BUG_ID], `发布运行应关联既有自动 Bug：${JSON.stringify(run.mainTest)}`);
  assert.ok(!run.mainTest?.bugReturnError, `退回成功不写受阻原因：${JSON.stringify(run.mainTest)}`);
  // 预期 2：追加记录保留（SPEC-06 沿用 SPEC-01 的追加口径）
  assert.equal(f_bugReadme(f).split('## 追加失败记录').length - 1, 1, '原 Bug 正文应追加 1 条失败记录');
  // 预期 3：状态回已接受并留痕（SPEC-06 同口径退回）
  const st = f_bugState(f);
  assert.equal(st.status, 'accepted', `追加后应自动退回已接受：${st.status}`);
  assert.equal(st.owner, null, '退回后认领者应清空');
  const edge = (st.history || []).find((h) => h.from === 'planned' && h.to === 'accepted');
  assert.ok(edge, `历史应含「已计划 → 已接受」记录：${JSON.stringify(st.history)}`);
  assert.ok(String(edge.note || '').includes('追加失败记录'), `退回备注应写明触发原因：${edge && edge.note}`);
  assert.ok(String(edge.note || '').includes(run.id), `退回备注应含发布运行编号 ${run.id}：${edge && edge.note}`);
});

/**
 * 场景：SC-RET-08 待人工决策中的发布前 main 全量测试自动 Bug 不退回，原因落账且发布结论不变
 *（README SPEC-03 第 2 类，发布路径）。
 * 输入：播种开发中已上报自动 Bug + 活跃 hold（含未答问题）；发布失败命中去重追加。
 * 预期：状态与上报标记原样不动；追加记录保留；发布运行 mainTest.bugReturnError 含单号与
 * 「待人工决策中」原因；发布仍失败、版本保持未发布。
 * 单号 REQ-20261207-001（SPEC-06）。
 * 当前红灯原因：发布运行账本还没有 bugReturnError 字段，退回尝试与落账均未实现。 */
test('SC-RET-08 待人工决策中发布前main测试Bug不退回且原因落账', async function testHeldMainTestBugNotReturnedWithReasonRecorded(t) {
  // 输入：开发中已上报现场 + 活跃 hold（i_seedHold 写入运行时账本，形状与看板待人工确认面板一致）
  const f = await f_openPublish(t, {
    bugOverrides: {
      status: 'in-progress',
      owner: 'worker-a',
      agentCompletedAt: '2026-10-01T09:00:00.000Z',
      lastReport: { at: '2026-10-01T09:00:00.000Z', coverage: null, framework: 'node:test', summary: '本单用例全绿', runId: null },
    },
    seedBlocker: 'hold',
  });
  f_scriptNpm(t);
  await f_confirmAndWait(f);

  const run = f_publishRun(f);
  assert.equal(run.status, 'failed', `发布应保持失败：${run.status}`);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '受阻不得置为已发布');
  assert.deepEqual(run.mainTest?.bugIds, [f_BUG_ID], `发布运行应关联既有自动 Bug：${JSON.stringify(run.mainTest)}`);
  assert.ok(String(run.mainTest?.bugReturnError || '').includes(f_BUG_ID), `发布运行应写明受阻单号：${JSON.stringify(run.mainTest)}`);
  assert.match(String(run.mainTest?.bugReturnError || ''), /待人工决策中/, `受阻原因应沿用既有拦截文案：${run.mainTest?.bugReturnError}`);
  const st = f_bugState(f);
  assert.equal(st.status, 'in-progress', `待人工决策中的 Bug 不得退回：${st.status}`);
  assert.equal(st.owner, 'worker-a', '认领者应原样保留');
  assert.ok(st.agentCompletedAt, '上报标记应原样保留');
  assert.equal(f_bugReadme(f).split('## 追加失败记录').length - 1, 1, '追加记录应照常保留');
});

/**
 * 场景：SC-RET-09 有未作答分析确认记录的发布前 main 全量测试自动 Bug 不退回，原因落账且发布
 * 结论不变（README SPEC-03 第 3 类，发布路径）。
 * 输入：播种开发中已上报自动 Bug + waiting 的分析确认记录；发布失败命中去重追加。
 * 预期：状态与上报标记原样不动；追加记录保留；mainTest.bugReturnError 含单号与「未作答的分析
 * 确认记录」原因；发布仍失败、版本保持未发布。
 * 单号 REQ-20261207-001（SPEC-03）。
 * 当前红灯原因：发布运行账本还没有 bugReturnError 字段，退回尝试与落账均未实现。 */
test('SC-RET-09 未作答分析确认发布前main测试Bug不退回且原因落账', async function testWaitingConfirmMainTestBugNotReturnedWithReasonRecorded(t) {
  // 输入：开发中已上报现场 + 等待作答的分析确认记录（f_seedAnalyzeConfirm 写入运行时账本）
  const f = await f_openPublish(t, {
    bugOverrides: {
      status: 'in-progress',
      owner: 'worker-a',
      agentCompletedAt: '2026-10-01T09:00:00.000Z',
      lastReport: { at: '2026-10-01T09:00:00.000Z', coverage: null, framework: 'node:test', summary: '本单用例全绿', runId: null },
    },
    seedBlocker: 'confirm',
  });
  f_scriptNpm(t);
  await f_confirmAndWait(f);

  const run = f_publishRun(f);
  assert.equal(run.status, 'failed', `发布应保持失败：${run.status}`);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '受阻不得置为已发布');
  assert.deepEqual(run.mainTest?.bugIds, [f_BUG_ID], `发布运行应关联既有自动 Bug：${JSON.stringify(run.mainTest)}`);
  assert.ok(String(run.mainTest?.bugReturnError || '').includes(f_BUG_ID), `发布运行应写明受阻单号：${JSON.stringify(run.mainTest)}`);
  assert.match(String(run.mainTest?.bugReturnError || ''), /未作答的分析确认记录/, `受阻原因应沿用既有拦截文案：${run.mainTest?.bugReturnError}`);
  const st = f_bugState(f);
  assert.equal(st.status, 'in-progress', `待人工确认分析的 Bug 不得退回：${st.status}`);
  assert.ok(st.agentCompletedAt, '上报标记应原样保留');
  assert.equal(f_bugReadme(f).split('## 追加失败记录').length - 1, 1, '追加记录应照常保留');
});
