// REQ-20261207-001 追加失败记录后自动把既有自动 Bug 退回已接受：浏览器黑盒用例（lite 链：真实
// 页面 + 生产前后端，装配与 cron-run-failure 同型）。环境边界经 litenvi-node：npm 用户命令替身
// 返回受控失败 TAP（命令边界，不替换解析、归属、提 Bug、退回逻辑）；时钟边界经 node:module
// register hook 向 scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽绑定；ATB_CRON_TICK_MS=100 加速
// 到期检查。既有自动 Bug 按运行时状态文件形状播种（只写初始条件：状态 + 正文标记 + 现场），
// 追加与退回之后的变化全部由真实定时任务运行产生。
// 覆盖面：已计划 / 开发中已上报追加后自动退回已接受（SPEC-01 / SPEC-02）；已接受、待接受不动
// 的护栏断言（SPEC-01 不动分支，既有行为，不登记红灯）；开发中未上报防呆不退回且原因落账
//（SPEC-03，定时任务路径可达的一类——活跃 hold / 等待确认整轮延后见 README，另在发布路径覆盖）；
// 受阻原因在「查看输出」明细与复制文本可见（SPEC-05）。
// 说明：定时任务在项目有活跃 hold / 等待确认时整轮按既有口径延后（cron-tasks f_findCronBlocker），
// 因此待人工决策 / 待人工确认分析两类防呆不在本文件触发，由发布路径用例覆盖
//（main-test-bug-return-req-20261207-001.test.mjs）。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_clipboard, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；模块尚未创建时钩子静默不生效，红灯不受影响）
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_BUGS_DIR = `${i_BOARD_ROOT}/data/bugs`;
const f_BUG_ID = 'BUG-20261001-009';
const f_BUG_LOCK = `${i_BOARD_ROOT}/runtime/.locks/${f_BUG_ID}.lock`;
const f_EPOCH = Date.parse('2026-12-06T10:00:30.000Z');
const f_CASE = 'CR-RET-01 示例失败用例';
const f_MSG_1 = '期望按更新时间倒序，实际按创建顺序';
const f_MSG_2 = '期望按更新时间倒序，实际仍为创建顺序（重跑轮次）';
// 自动登记标记（与 scripts/lib/cron-tasks.mjs f_AUTO_BUG_MARKER 同一行文字，去重识别判据）
const f_AUTO_BUG_MARKER = '- 来源：定时任务自动登记（REQ-20261030-001）';

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_bugState = (f) => f_readJson(f, `${i_BOARD_ROOT}/runtime/status/${f_BUG_ID}.json`);
const f_bugReadme = (f) => f.environment.fs.readTextFile(`${f_BUGS_DIR}/${f_BUG_ID}/README.md`);
const f_runs = (f) => {
  try { return f_readJson(f, f_RUNS_FILE).runs; } catch { return []; }
};
const f_lockExists = (f) => f.environment.fs.exists(f_BUG_LOCK);
const f_refineStateOf = (f) => {
  try { return f_readJson(f, `${i_BOARD_ROOT}/runtime/refine/states.json`).items[f_BUG_ID]; } catch { return null; }
};

// npm 用户命令替身：返回受控输出与退出码，stdout 经 proc.stdout.write 交付（命令边界替身，
// 不替换解析/归属/提 Bug/退回逻辑）
function f_setupNpm(options) {
    options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') { // REQ-20261209-001 两段编排：lint 段缺省即时通过
        const lint = options.lint ?? { exitCode: 0 };
        if (lint.stdout) proc.stdout.write(lint.stdout);
        proc.emit('exit', lint.exitCode ?? 0, null);
        proc.emit('close', lint.exitCode ?? 0, null);
        return;
      }
      if (options.stdout) proc.stdout.write(options.stdout);
      proc.emit('exit', options.exitCode, null);
      proc.emit('close', options.exitCode, null);
    },
  });
}

// 重跑只截获 Node 测试进程；服务启动继续真实执行
function f_setupRerun(t, response) {
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (!call.argv.includes('--test')) return undefined;
    return response();
  });
  t.after(() => node.t_onRun(null));
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

const f_createTask = (f) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '* * * * *', enabled: true });

// 失败 TAP：一条无法归属的失败用例（文件名不带单号，不落入预期红灯排除）
const f_TAP_FAIL = (message) => [
  'TAP version 13',
  `not ok 1 - ${f_CASE}`,
  '  ---',
  "    code: 'ERR_ASSERTION'",
  `    message: ${message}`,
  '    at: Test.<anonymous> (/mock/project/scripts/tests/orphan-case.test.mjs:8:3)',
  '  ...',
  '# tests 1',
  '# pass 0',
  '# fail 1',
  '',
].join('\n');

// 既有自动 Bug 的正文（含自动登记标记与同一失败用例名：f_findOpenAutoBug 的去重识别判据）
function f_bugReadmeSeed() {
  return [
    `# ${f_BUG_ID} 定时测试失败：${f_CASE}`,
    '',
    f_AUTO_BUG_MARKER,
    '看板定时任务「夜间全量测试」在 2026-12-06T03:00:00.000Z 触发的全量测试有未被排除的失败用例，由看板自动登记。',
    '',
    `- 失败用例：${f_CASE}`,
    '- 所在测试文件：/mock/project/scripts/tests/orphan-case.test.mjs',
    `- 错误信息：${f_MSG_1}`,
    '',
    '- 当次运行：run-20261206-030000-seed · 退出码 1',
    '',
    '引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。',
  ].join('\n');
}

// 播种一条既有自动 Bug（i_item 形状，状态与现场按用例需要覆写）
function f_bugItem(overrides = {}) {
  return i_item(9, {
    id: f_BUG_ID,
    type: 'bug',
    title: `定时测试失败：${f_CASE}`,
    status: 'planned',
    description: '定时任务自动登记的失败 Bug。',
    docs: { 'README.md': f_bugReadmeSeed() },
    ...overrides,
  });
}

// 播种认领锁（开发中现场的一部分；writeFileSync 自动建父目录）
function f_seedLock(filesystem) {
  filesystem.writeFileSync(f_BUG_LOCK, JSON.stringify({ owner: 'worker-a', at: '2026-12-06T09:12:00.000Z' }));
}

// 播种一条开发中已上报的现场覆写（owner + 上报标记 + 上次上报摘要）
function f_reportedOverrides() {
  return {
    status: 'in-progress',
    owner: 'worker-a',
    agentCompletedAt: '2026-12-06T09:30:00.000Z',
    lastReport: { at: '2026-12-06T09:30:00.000Z', coverage: null, framework: 'node:test', summary: '本单用例全绿', runId: null },
  };
}

// 创建任务并推进一个触发分钟，等待本次运行落到失败终态，返回该轮运行记录
async function f_runOnceToFailed(t, f) {
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务应成功：HTTP ${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '本次运行应落到失败终态' }).toBe('failed');
  return f_runs(f)[0];
}

// 进入任务页定时任务签并展开运行明细（任务卡下方的运行结果区），返回结果区定位器
async function f_openRunDetail(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  const region = f.page.locator('#runsView [data-cron-result]').first();
  await expect(region.getByRole('button', { name: '查看输出', exact: true }), '运行结束后明细入口应出现').toBeVisible();
  await region.getByRole('button', { name: '查看输出', exact: true }).click();
  return region;
}

// 打开全局面板「定时测试结果」区（复制按钮在项目分组的头部），返回项目分组定位器
async function f_openGlobalRegion(f) {
  await f.page.locator('#btnGlobal').click();
  const region = f.page.locator('[aria-label="定时测试结果"]').first();
  await expect(region.locator('[data-cron-copy-latest]'), '全局面板应提供「复制结果与输出」').toBeVisible();
  return region;
}

/**
 * 场景：SC-RET-01 已计划的自动 Bug，追加失败记录后自动退回已接受（README SPEC-01 正常流程）。
 * 输入：播种已计划自动 Bug（正文带自动登记标记与同一失败用例名）+ 认领锁；定时任务失败并命中去重追加。
 * 预期：Bug 状态回 accepted；owner / agentCompletedAt / lastReport 清空；认领锁删除；历史新增
 * 「→ 已接受」记录且备注含「追加失败记录」与本次运行编号；完善索引置未完善；追加记录保留在正文；
 * 运行结论仍为 failed 且不写受阻原因。
 * 单号 REQ-20261207-001（SPEC-01 / SPEC-04）。
 * 当前红灯原因：追加后不做状态退回（f_ensureAutoBug 只写正文），Bug 保持已计划。 */
test('SC-RET-01 已计划的自动Bug追加失败记录后自动退回已接受', async function testPlannedAutoBugReturnsToAcceptedAfterAppend(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, i_boardData({
    items: [f_bugItem({ status: 'planned' })],
    seed(fs) { f_seedLock(fs); },
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FAIL(f_MSG_2) });
      f_setupRerun(t, () => ({ status: 1, stdout: f_TAP_FAIL(f_MSG_2), stderr: '' }));
    },
  }));
  // 基线：退回前是已计划 + 认领锁在场
  assert.equal(f_bugState(f).status, 'planned', '基线：播种 Bug 应处于已计划');
  assert.ok(f_lockExists(f), '基线：认领锁应存在');

  const run = await f_runOnceToFailed(t, f);
  assert.deepEqual(run.bugIds, [f_BUG_ID], `本次运行应命中既有自动 Bug 去重追加：${JSON.stringify(run.bugIds)}`);
  assert.ok(f_bugReadme(f).includes('## 追加失败记录'), '追加失败记录应写入 Bug 正文');
  assert.ok(f_bugReadme(f).includes(f_MSG_2), '追加记录应含本次失败信息');

  // 预期 1：状态回已接受，认领者与上报字段清空（SPEC-01）
  const st = f_bugState(f);
  assert.equal(st.status, 'accepted', `追加后应自动退回已接受：${st.status}`);
  assert.equal(st.owner, null, '退回后认领者应清空');
  assert.equal(st.agentCompletedAt, null, '退回后上报标记应清除');
  assert.equal(st.lastReport, null, '退回后上次上报摘要应清除');
  // 预期 2：认领锁释放（SPEC-01 清理口径）
  assert.ok(!f_lockExists(f), '退回后认领锁应删除');
  // 预期 3：历史留痕系统退回及原因（SPEC-01）
  const edge = (st.history || []).find((h) => h.from === 'planned' && h.to === 'accepted');
  assert.ok(edge, `历史应含「已计划 → 已接受」记录：${JSON.stringify(st.history)}`);
  assert.ok(String(edge.note || '').includes('追加失败记录'), `退回备注应写明触发原因：${edge && edge.note}`);
  assert.ok(String(edge.note || '').includes(run.id), `退回备注应含本次运行编号 ${run.id}：${edge && edge.note}`);
  // 预期 4：完善索引置未完善（进入已接受钩子，回到分析队列）
  assert.equal(f_refineStateOf(f)?.state, 'unrefined', `退回后完善状态应为未完善：${JSON.stringify(f_refineStateOf(f))}`);
  // 预期 5：运行结论不受影响、成功退回不写受阻原因（SPEC-04 / SPEC-05 反向）
  assert.match(String(run.summary || ''), /npm test 失败/, `运行摘要仍按测试结果：${run.summary}`);
  assert.ok(!run.bugReturnError, `退回成功不得写受阻原因：${JSON.stringify(run.bugReturnError)}`);
});

/**
 * 场景：SC-RET-02 开发中（已上报待测试）的自动 Bug，追加失败记录后自动退回已接受并完成清理
 *（README SPEC-02 正常流程）。
 * 输入：播种开发中已上报自动 Bug（owner + agentCompletedAt + lastReport + 认领锁）；定时任务失败命中追加。
 * 预期：同 SPEC-01 清理口径——状态回 accepted、认领者与上报标记清空、认领锁删除、历史留痕；
 * 运行结论不变。
 * 单号 REQ-20261207-001（SPEC-02 / SPEC-04）。
 * 当前红灯原因：追加后不做状态退回（f_ensureAutoBug 只写正文），Bug 保持开发中。 */
test('SC-RET-02 开发中已上报的自动Bug追加后退回已接受并完成清理', async function testReportedAutoBugReturnsToAcceptedAfterAppend(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, i_boardData({
    items: [f_bugItem(f_reportedOverrides())],
    seed(fs) { f_seedLock(fs); },
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FAIL(f_MSG_2) });
      f_setupRerun(t, () => ({ status: 1, stdout: f_TAP_FAIL(f_MSG_2), stderr: '' }));
    },
  }));
  // 基线：待测试现场（开发中 + 上报标记 + 认领锁）
  const before = f_bugState(f);
  assert.equal(before.status, 'in-progress', '基线：播种 Bug 应处于开发中');
  assert.ok(before.agentCompletedAt, '基线：应带上报标记');
  assert.ok(f_lockExists(f), '基线：认领锁应存在');

  const run = await f_runOnceToFailed(t, f);

  const st = f_bugState(f);
  assert.equal(st.status, 'accepted', `追加后应自动退回已接受：${st.status}`);
  assert.equal(st.owner, null, '退回后认领者应清空');
  assert.equal(st.agentCompletedAt, null, '退回后上报标记应清除');
  assert.equal(st.lastReport, null, '退回后上次上报摘要应清除');
  assert.ok(!f_lockExists(f), '退回后认领锁应删除');
  const edge = (st.history || []).find((h) => h.from === 'in-progress' && h.to === 'accepted');
  assert.ok(edge, `历史应含「开发中 → 已接受」记录：${JSON.stringify(st.history)}`);
  assert.ok(String(edge.note || '').includes('追加失败记录'), `退回备注应写明触发原因：${edge && edge.note}`);
  assert.ok(String(edge.note || '').includes(run.id), `退回备注应含本次运行编号 ${run.id}：${edge && edge.note}`);
  assert.ok(f_bugReadme(f).includes('## 追加失败记录'), '追加记录应保留在正文');
  assert.equal(run.status, 'failed', '运行结论不受退回影响');
});

/**
 * 场景：SC-RET-03 已接受的自动 Bug，追加失败记录后状态不动（README SPEC-01 的已接受分支护栏，
 * 既有行为、不登记红灯，随套件守护实现不得越界）。
 * 输入：播种已接受自动 Bug；定时任务失败命中追加。
 * 预期：状态保持 accepted；历史无新增「→ 已接受」记录；追加记录照常写入正文。
 * 单号 REQ-20261207-001（SPEC-01）。 */
test('SC-RET-03 已接受的自动Bug追加后状态不动', async function testAcceptedAutoBugStaysAfterAppend(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, i_boardData({
    items: [f_bugItem({ status: 'accepted' })],
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FAIL(f_MSG_2) });
      f_setupRerun(t, () => ({ status: 1, stdout: f_TAP_FAIL(f_MSG_2), stderr: '' }));
    },
  }));
  const run = await f_runOnceToFailed(t, f);
  assert.deepEqual(run.bugIds, [f_BUG_ID], `应命中既有自动 Bug 去重追加：${JSON.stringify(run.bugIds)}`);
  const st = f_bugState(f);
  assert.equal(st.status, 'accepted', `已接受 Bug 应保持已接受：${st.status}`);
  assert.equal((st.history || []).filter((h) => h.to === 'accepted').length, 0, '不得产生重复的「→ 已接受」历史记录');
  assert.ok(f_bugReadme(f).includes('## 追加失败记录'), '追加记录照常写入');
});

/**
 * 场景：SC-RET-04 待接受的自动 Bug，追加失败记录后保持待接受，明细与复制文本不显示受阻行
 *（README SPEC-01 的待接受分支护栏 + SPEC-05 反向分支，既有行为、不登记红灯）。
 * 输入：播种待接受自动 Bug；定时任务失败命中追加；进入任务页展开明细、打开全局面板复制。
 * 预期：状态保持 submitted（不替人接受）；追加记录照常；明细与复制文本都不出现「自动退回未完成」。
 * 单号 REQ-20261207-001（SPEC-01 / SPEC-05）。 */
test('SC-RET-04 待接受的自动Bug追加后保持待接受且明细不显示受阻行', async function testSubmittedAutoBugStaysAndNoBlockedLine(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, i_boardData({
    items: [f_bugItem({ status: 'submitted' })],
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FAIL(f_MSG_2) });
      f_setupRerun(t, () => ({ status: 1, stdout: f_TAP_FAIL(f_MSG_2), stderr: '' }));
    },
  }));
  const run = await f_runOnceToFailed(t, f);
  assert.deepEqual(run.bugIds, [f_BUG_ID], `应命中既有自动 Bug 去重追加：${JSON.stringify(run.bugIds)}`);
  assert.equal(f_bugState(f).status, 'submitted', `待接受 Bug 应保持待接受：${f_bugState(f).status}`);
  assert.ok(f_bugReadme(f).includes('## 追加失败记录'), '追加记录照常写入');
  assert.ok(!run.bugReturnError, `未尝试退回不得写受阻原因：${JSON.stringify(run.bugReturnError)}`);
  // SPEC-05 反向分支：任务页明细与全局面板复制文本都不显示「自动退回未完成」
  const region = await f_openRunDetail(f);
  await expect(region, '未尝试退回的明细不得显示受阻行').not.toContainText('自动退回未完成');
  const globalRegion = await f_openGlobalRegion(f);
  await globalRegion.locator('[data-cron-copy-latest]').click();
  await expect.poll(async () => i_clipboard(f), { message: '复制文本应就绪' }).toBeTruthy();
  assert.ok(!(await i_clipboard(f)).includes('自动退回未完成'), '复制文本不得包含受阻行');
});

/**
 * 场景：SC-RET-05 开发中且未上报的自动 Bug 不退回，原因写进运行记录（README SPEC-03 第 1 类 +
 * SPEC-04 异常流程；定时任务路径可达的一类防呆——hold / 等待确认会让整轮延后，见文件头说明）。
 * 输入：播种开发中未上报 Bug（有认领者与认领锁，无上报标记）；定时任务失败命中追加。
 * 预期：状态、认领者、认领锁原样不动；追加记录保留；运行记录 bugReturnError 含 Bug 单号与
 * 「仍在开发中未上报」原因；运行仍按测试结果记 failed、摘要结构不变。
 * 单号 REQ-20261207-001（SPEC-03 / SPEC-04）。
 * 当前红灯原因：账本还没有 bugReturnError 字段，退回尝试与落账均未实现。 */
test('SC-RET-05 开发中未上报不退回且原因写进运行记录', async function testUnreportedAutoBugNotReturnedWithReasonInRun(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, i_boardData({
    items: [f_bugItem({ status: 'in-progress', owner: 'worker-a' })],
    seed(fs) { f_seedLock(fs); },
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FAIL(f_MSG_2) });
      f_setupRerun(t, () => ({ status: 1, stdout: f_TAP_FAIL(f_MSG_2), stderr: '' }));
    },
  }));
  const run = await f_runOnceToFailed(t, f);

  const st = f_bugState(f);
  assert.equal(st.status, 'in-progress', `未上报 Bug 不得退回：${st.status}`);
  assert.equal(st.owner, 'worker-a', '认领者应原样保留');
  assert.ok(f_lockExists(f), '认领锁应原样保留');
  assert.ok(f_bugReadme(f).includes('## 追加失败记录'), '追加记录应照常保留');
  assert.ok(typeof run.bugReturnError === 'string' && run.bugReturnError.includes(f_BUG_ID),
    `运行记录应写明受阻单号：${JSON.stringify(run.bugReturnError)}`);
  assert.match(String(run.bugReturnError || ''), /仍在开发中未上报/, `受阻原因应沿用既有拦截文案：${run.bugReturnError}`);
  assert.equal(run.status, 'failed', '受阻不影响运行结论');
  assert.match(String(run.summary || ''), /npm test 失败/, `运行摘要仍按测试结果：${run.summary}`);
});

/**
 * 场景：SC-RET-06 受阻原因在「查看输出」明细与复制文本可见（README SPEC-05 界面展示）。
 * 输入：同 SC-RET-05 的受阻现场（开发中未上报）；定时任务失败命中追加后，进任务页展开明细、
 * 打开全局面板复制。
 * 预期：任务页明细出现「自动退回未完成：<原因>」一行（含 Bug 单号）；全局面板「复制结果与输出」
 * 文本包含同一行。
 * 单号 REQ-20261207-001（SPEC-05）。
 * 当前红灯原因：运行明细不渲染受阻行（f_cronRunDetailHtml 无对应输出），复制文本同样没有。 */
test('SC-RET-06 受阻原因在查看输出与复制文本可见', async function testBlockedReasonVisibleInDetailAndCopy(t) {
  await f_mockClock(t);
  const f = await i_openBoard(t, i_boardData({
    items: [f_bugItem({ status: 'in-progress', owner: 'worker-a' })],
    seed(fs) { f_seedLock(fs); },
    setup({ fs }) {
      f_setupNpm({ fs, exitCode: 1, stdout: f_TAP_FAIL(f_MSG_2) });
      f_setupRerun(t, () => ({ status: 1, stdout: f_TAP_FAIL(f_MSG_2), stderr: '' }));
    },
  }));
  const run = await f_runOnceToFailed(t, f);
  assert.ok(String(run.bugReturnError || '').length > 0, '基线：本次运行应落受阻原因（SPEC-03）');

  const region = await f_openRunDetail(f);
  await expect(region, '明细应展示受阻行').toContainText('自动退回未完成');
  await expect(region, '受阻行应含 Bug 单号').toContainText(f_BUG_ID);
  const globalRegion = await f_openGlobalRegion(f);
  await globalRegion.locator('[data-cron-copy-latest]').click();
  await expect.poll(async () => i_clipboard(f), { message: '复制文本应就绪' })
    .toBeTruthy();
  const copied = await i_clipboard(f);
  assert.ok(copied.includes('自动退回未完成'), `复制文本应包含受阻行：${copied.slice(0, 400)}`);
  assert.ok(copied.includes(f_BUG_ID), `复制文本受阻行应含单号：${copied.slice(0, 400)}`);
});
