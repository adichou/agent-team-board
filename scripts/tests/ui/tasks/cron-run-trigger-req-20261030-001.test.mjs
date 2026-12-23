// REQ-20261030-001 定时任务运行时行为：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 环境边界经 litenvi-node：npm 用户命令替身控制 npm test 的输出/退出码/挂起（命令边界，不替换
// 调度与执行逻辑）；服务端到期检查的时钟边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生）（未 mock 时透传原生，与 dispatch-world / 覆盖率日期用例 同型装配）；到期节奏经原生环境旋钮 ATB_CRON_TICK_MS 加速（缺省 30000，仅压缩等待、语义不变）。 覆盖面：空闲时到期触发执行 npm test 并落执行账本、全局摘要更新（SPEC-03/05）；存在在途时按小时 延后并逐次留痕、解除后真正启动（SPEC-07）；定时运行期间领取不派发、跑完后恢复（SPEC-07 反向）；
// 运行中人工终止（二次确认）与终止后领取恢复（SPEC-08）。
// 失败处理与自动提 Bug 在 cron-run-failure 文件；界面 CRUD 在 cron-tasks-ui 文件。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard, i_seedHold } from '../../lib/lite-board.mjs';

// 到期节奏加速：server/cron 侧原生环境旋钮（创建期读取）——真实时钟的 30s tick 会拖垮用例预算；
// 100ms 档只压缩等待、行为语义不变（与 dispatch-scheduling 的 ATB_TICK_MS 同型用法）。
const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_HOLDS_FILE = `${i_BOARD_ROOT}/runtime/holds/holds.json`;
const f_ATB_CLI = fileURLToPath(new URL('../../../atb.mjs', import.meta.url));
const f_EPOCH = Date.parse('2026-11-25T10:00:30.000Z'); // 创建任务时刻 10:00:30（所在分钟不回溯触发）
const f_FIRST_DUE = f_EPOCH + 30_000; // 下一触发分钟 10:01:00
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', 'ok 3 - c', '# tests 3', '# pass 3', '# fail 0', ''].join('\n');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);

// 栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）：eslint 替身回应静态检查段（清单声明的
// lint 脚本步骤），node 替身回应覆盖率测试段（栈目录覆盖率命令）；gate 非空时挂起进程不退出，
// 由用例分段写入输出后释放（两段按到达序共用一份 gate）。calls 记录每次 [命令, ...argv] 供命令断言。
function f_setupStackCommands(options) {
  let f_nodeSeq = 0;
  // 内置 node 实现（REQ-20261218-006：node 替身只拦覆盖率测试段形态；CLI 经 node 直拉
  //（spawn node <…>/atb.mjs …）回落内置实现真实执行，不进替身）
  const f_builtinNode = mgr.command('node').t_impl?.() ?? null;
  let seq = 0;
  const exitCode = options.exitCode ?? 0;
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查 lint 与 test:coverage 脚本配置
    mgr.t_defineUserCommand('eslint', {
    i_runSync: () => ({ status: options.lint?.exitCode ?? 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls?.push(['eslint', ...argv]);
      if (options.spawnError) { queueMicrotask(() => proc.emit('error', options.spawnError)); return; } // 启动失败模拟（REQ-20261208-006：延后一个微任务派发 error 事件）
      const lint = options.lint ?? {};
      if (lint.stdout) proc.stdout.write(lint.stdout);
      proc.emit('exit', lint.exitCode ?? 0, null); // 静态检查段即时通过（原语义：闸门只挂覆盖率测试段）
      proc.emit('close', lint.exitCode ?? 0, null);
    },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: options.test?.exitCode ?? options.exitCode ?? 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (f_builtinNode && String(argv[0] ?? '').endsWith('atb.mjs')) return f_builtinNode.i_run(argv, ctx, proc); // CLI 直拉回落内置 node
      options.calls?.push(['node', ...argv]);
      if (options.spawnError) { queueMicrotask(() => proc.emit('error', options.spawnError)); return; } // 启动失败模拟（REQ-20261208-006：延后一个微任务派发 error 事件）
      f_nodeSeq += 1; // 覆盖率测试段到达序（函数型 stdout / exitCode 的入参）
      const f_unwrap = (v) => (typeof v === 'function' ? v(f_nodeSeq) : v);
      const conf = options.test ?? {};
      const out = f_unwrap(conf.stdout ?? options.stdout);
      if (out) proc.stdout.write(out);
      if (options.gateTest ?? options.gate) { (options.gateTest ?? options.gate).push(proc); return; }
      proc.emit('exit', f_unwrap(conf.exitCode ?? options.exitCode) ?? 0, null);
      proc.emit('close', f_unwrap(conf.exitCode ?? options.exitCode) ?? 0, null);
    },
  });
}
const f_release = (gate) => {
  for (const proc of gate.splice(0)) { proc.emit('exit', 0, null); proc.emit('close', 0, null); }
};

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

// 创建每分钟触发的定时任务（POST 公开接口，README SPEC-03 契约）
const f_createTask = (f, body = { name: '夜间全量测试', cron: '* * * * *', enabled: true }) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, body);

// 经真实 CLI 入口领取（与 Agent 用例同边界：spawn node scripts/atb.mjs claim …）
async function f_spawnAtb(args) {
  const child = liteChildProcess.spawn('node', [f_ATB_CLI, ...args], { cwd: i_PROJECT_ROOT });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += String(chunk); });
  child.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const closed = await liteChildProcess.waitForClose(child);
  return { ...closed, stdout, stderr };
}

/**
 * 场景：空闲时 cron 到期触发——服务端执行 npm test（替身成功），执行账本落 runtime/cron/runs.json
 * （状态 ok、退出码、耗时、起止时间、TAP 计数、输出摘要），配置 lastHandledAt 更新，全局页摘要更新。
 * 输入：【命令】npm 替身（退出码 0、TAP 3 通过）；【界面/API】POST /api/cron-tasks 创建每分钟任务；
 * 【时钟】虚拟时钟推进跨入下一触发分钟。
 * 预期：npm 恰一次 ['test']；账本一条 ok 记录且字段齐全；页面「定时测试结果」区摘要更新。
 * 单号 REQ-20261030-001（SPEC-03 / SPEC-05）。
 * 当前红灯原因：POST /api/cron-tasks 尚不存在（定时任务整体未实现），创建状态码断言失败。
 * 单号：REQ-20261030-001。 */
test('SC-CR-01 空闲时到期触发执行npm test并落账本', async function test_SC_CR_01_空闲时到期触发执行npm_test并落账本(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, {
    setup({ fs }) { f_setupStackCommands({ fs, exitCode: 0, stdout: f_TAP_OK, calls }); }, // setup 晚于卷装配：命令替身落内存卷
  });
  // 基线：无账本、无调用
  assert.equal(f_exists(f, f_RUNS_FILE), false, '触发前不应有运行账本');
  assert.equal(calls.length, 0, '创建前不应有 npm 调用');
  // 输入：创建任务并推进到下一触发分钟（创建分钟不回溯）
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201,
    `创建定时任务接口应可用（SPEC-01/03 未实现）：HTTP ${created.status} ${JSON.stringify(created.json ?? created.text ?? '').slice(0, 200)}`);
  await liteTimer.t_advanceMs(61_000);
  // npm 恰一次全量调用
  await expect.poll(() => calls.length, { timeout: 15_000, message: '到期触发应已进入 npm 调用' }).toBeGreaterThanOrEqual(1);
  // REQ-20261208-006 调度推进压缩到单次事件轮次后，lint 段 close 到测试段 spawn 晚一个事件轮——
  // 等两段都已拉起再断言序列（同 SC-CR-03 的装配等待口径，REQ-20261209-001）
  await expect.poll(() => calls.length, { timeout: 15_000, message: '两段编排下 test:coverage 段应已拉起（装配等待）' }).toBe(2);
  f_assertTwoSegmentCalls(calls, `定时运行应按两段编排先 npm run lint 再 npm run test:coverage（REQ-20261209-001 修订，不再执行 npm test；实际 ${JSON.stringify(calls)}）`);
  // 独立持久化事实：执行账本（账本行先以 running 出现，运行终态经命令替身 close 事件派发、晚于
  // 行出现一个真实事件轮次——REQ-20261208-006 调度推进压缩到单次事件轮次后需对状态本身轮询观察，
  // 探针实测状态序列 running -> ok；预期值不变）
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '运行账本应落盘' }).toBe(1);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '执行成功应记 ok' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.exitCode, 0, '退出码应如实记录');
  assert.equal(run.test.ran, true, '测试段应标记已运行');
  assert.equal(run.test.pass, 3, '用例计数应取 TAP 汇总（# pass）');
  assert.equal(run.test.fail, 0, '用例计数应取 TAP 汇总（# fail）');
  assert.ok(typeof run.durationMs === 'number' && run.durationMs >= 0, '应记录耗时');
  assert.ok(run.startedAt && run.finishedAt, '应记录开始/结束时间');
  assert.ok(String(run.test.output || '').includes('# pass 3'), '输出摘要应含实际输出');
  assert.ok(run.taskName === '夜间全量测试' && run.taskId, '账本应关联任务');
  // 同一分钟不重复触发的持久基础
  const cfg = f_readJson(f, f_TASKS_FILE);
  assert.ok(cfg.tasks[0].lastHandledAt, '触发后应更新 lastHandledAt');
  // 全局页摘要更新
  await f.page.locator('#btnGlobal').click();
  await expect(f.page.locator('#globalPanel'), '点「全局」后应打开全局面板').toBeVisible();
  const region = f.page.locator('#globalPanel [aria-label="定时测试结果"]');
  await expect(region.getByText(/夜间全量测试/).first(), '运行后全局面板应显示该任务结果').toBeVisible({ timeout: 15_000 });
  await expect(region.getByText(/3 通过 \/ 0 失败/), '摘要卡应显示用例计数').toBeVisible();
});

/**
 * 场景：到触发点时存在在途（条目已声明等待人工决策）——本次不启动，一小时后重试；仍存在再延后
 * 一小时（每次留痕：在途来源 + 下一次尝试时间）；人工复工解除在途后，到点真正启动。
 * 输入：【文件】种子条目 REQ-20261001-001 + holds.json（holding）；【命令】npm 替身成功；
 * 【时钟】推进 1 分钟 → 1 小时 → 1 小时（中间在解除在途）。
 * 预期：首次与二次到点均零运行、deferrals 逐条留痕且 nextAttemptAt=触发分钟+N 小时；解除后运行成功。
 * 单号 REQ-20261030-001（SPEC-07）。
 * 当前红灯原因：POST /api/cron-tasks 尚不存在（空闲判定与延后依赖定时任务能力），创建状态码断言失败。
 * 单号：REQ-20261001-001；REQ-20261030-001。 */
test('SC-CR-02 在途时按小时延后留痕解除后触发', async function test_SC_CR_02_在途时按小时延后留痕解除后触发(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1)],
    seed(fs) { i_seedHold(fs, 'REQ-20261001-001'); },
    setup({ fs }) { f_setupStackCommands({ fs, exitCode: 0, stdout: f_TAP_OK, calls }); },
  }));
  // 基线：在途（等待人工决策）在场，无账本
  assert.equal(f_exists(f, f_RUNS_FILE), false, '触发前不应有运行账本');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201,
    `创建定时任务接口应可用（SPEC-07 未实现）：HTTP ${created.status} ${JSON.stringify(created.json ?? created.text ?? '').slice(0, 200)}`);
  // 第一次到点（10:01）：在途 → 不启动 + 延后留痕
  await liteTimer.t_advanceMs(61_000);
  assert.equal(f_runs(f).length, 0, `存在在途时不得启动运行：${JSON.stringify(f_runs(f)).slice(0, 200)}`);
  assert.equal(calls.length, 0, '延后期间不得调用 npm');
  const deferrals1 = f_readJson(f, f_RUNS_FILE).deferrals || [];
  assert.equal(deferrals1.length, 1, '每次延后都应留痕');
  assert.match(deferrals1[0].reason, /REQ-20261001-001|等待人工决策/, `延后原因应写明在途来源：${deferrals1[0].reason}`);
  assert.equal(Date.parse(deferrals1[0].nextAttemptAt), f_FIRST_DUE + 3_600_000,
    `下一次尝试应为触发分钟 + 1 小时：${deferrals1[0].nextAttemptAt}`);
  // 第二次到点（11:01）：仍在途 → 继续延后并再留痕
  await liteTimer.t_advanceMs(3_600_000);
  const deferrals2 = f_readJson(f, f_RUNS_FILE).deferrals || [];
  assert.equal(deferrals2.length, 2, '仍存在在途应继续按小时延后并逐次留痕');
  assert.equal(Date.parse(deferrals2[1].nextAttemptAt), f_FIRST_DUE + 2 * 3_600_000,
    `第二次尝试应为触发分钟 + 2 小时：${deferrals2[1].nextAttemptAt}`);
  assert.equal(f_runs(f).length, 0, '第二次到点仍不应有运行');
  // 解除在途（人工答复并复工 → hold 非 holding）
  f.environment.fs.writeTextFile(f_HOLDS_FILE, JSON.stringify({
    version: 1, archived: {},
    items: { 'REQ-20261001-001': { itemId: 'REQ-20261001-001', state: 'resumed', round: 1, declaredAt: '2026-11-25T09:00:00.000Z', declaredBy: 'codex', runId: null, reason: '等待产品决策', questions: [], events: [] } },
  }));
  // 第三次到点（12:01）：空闲 → 真正启动
  // （运行终态晚于账本行出现一个真实事件轮次——对状态本身轮询观察，同 SC-CR-01 口径；
  //   REQ-20261208-006 第 3 次分析修订，预期值不变）
  await liteTimer.t_advanceMs(3_600_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '解除在途后到点应启动运行' }).toBe(1);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '解除后运行应成功' }).toBe('ok');
  assert.equal(calls.length, 2, '解除后应恰执行两段编排：lint 与 test:coverage 各一次（REQ-20261209-001）');
});

/**
 * 场景：定时运行进行中（npm 替身 lint 段即时通过、test:coverage 段挂起，REQ-20261209-001 两段编排）
 * 发起领取——立即返回等待提示（stdout 含「定时测试运行中」
 * 与重试指引）、退出码非 0、不产生认领；释放闸门跑完后再次领取成功、条目进入开发中。
 * 输入：【文件】种子已计划条目 REQ-20261001-001；【命令】npm 替身 test:coverage 段挂起后释放；【时钟】推进到触发。
 * 预期：运行挂起期间 claim 非零退出 + stdout 等待提示 + 条目保持 planned；跑完后 claim 退出 0 且
 * 状态 in-progress（认领锁产生）。
 * 单号 REQ-20261030-001（SPEC-07 反向互斥）。
 * 当前红灯原因：POST /api/cron-tasks 尚不存在（领取互斥依赖定时运行），创建状态码断言失败。
 * 单号：REQ-20261209-001；REQ-20261001-001；REQ-20261030-001。 */
test('SC-CR-03 定时运行期间领取等待跑完恢复', async function test_SC_CR_03_定时运行期间领取等待跑完恢复(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'planned' })],
    setup({ fs }) { f_setupStackCommands({ fs, exitCode: 0, stdout: f_TAP_OK, calls, gate }); },
  }));
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201,
    `创建定时任务接口应可用（SPEC-07 未实现）：HTTP ${created.status} ${JSON.stringify(created.json ?? created.text ?? '').slice(0, 200)}`);
  await liteTimer.t_advanceMs(61_000);
  // 运行已开始且被闸门挂起：账本 running
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '到期应启动运行' }).toBe(1);
  assert.equal(f_runs(f)[0].status, 'running', '挂起中的运行应保持 running 记录');
  await expect.poll(() => calls.length, { timeout: 15_000, message: '两段编排下 lint 段应已即时通过、test:coverage 段应已拉起并被闸门挂起（装配等待，REQ-20261209-001）' }).toBe(2);
  f_assertTwoSegmentCalls(calls, '挂起中的应是 test:coverage 段，lint 段已先行通过（REQ-20261209-001 两段编排）');
  // 输入：运行期间发起领取
  const claim1 = await f_spawnAtb(['claim', 'REQ-20261001-001', '--by', 'tester']);
  assert.notEqual(claim1.code, 0, `定时测试运行中领取应不派发（非零退出）：${claim1.stdout} ${claim1.stderr}`);
  assert.match(claim1.stdout, /定时测试运行中/, `等待提示应明确（stdout 含「定时测试运行中」）：${claim1.stdout}`);
  assert.match(claim1.stdout, /重试/, `应附重试指引：${claim1.stdout}`);
  const state1 = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/REQ-20261001-001.json`));
  assert.equal(state1.status, 'planned', '等待期间不得改动条目状态');
  assert.equal(state1.owner ?? null, null, '等待期间不得产生认领锁');
  // 释放闸门 → 跑完 → 领取恢复
  f_release(gate);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '释放后运行应完成' }).toBe('ok');
  const claim2 = await f_spawnAtb(['claim', 'REQ-20261001-001', '--by', 'tester']);
  assert.equal(claim2.code, 0, `定时任务跑完后领取应成功：${claim2.stdout} ${claim2.stderr}`);
  const state2 = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/REQ-20261001-001.json`));
  assert.equal(state2.status, 'in-progress', '领取后条目应进入开发中');
  assert.ok(state2.owner, '领取应产生认领锁');
});

/**
 * 场景：运行挂起（卡死）时经任务模块「定时任务」页签人工终止——二次确认后本次运行记为已人工终止
 * （aborted，不记通过），运行中指示解除；终止后等待中的领取可立即开始。
 * 输入：【文件】种子已计划条目；【命令】npm 替身挂起；【界面】定时任务页签 → 终止 → 确认对话框终止。
 * 预期：账本 aborted 且留痕含「已人工终止」；终止后 claim 退出 0。
 * 单号 REQ-20261030-001（SPEC-08）。
 * 当前红灯原因：POST /api/cron-tasks 尚不存在（终止入口依赖定时任务能力），创建状态码断言失败。
 * 单号：REQ-20261030-001。 */
test('SC-CR-07 运行中人工终止后等待任务可开始', async function test_SC_CR_07_运行中人工终止后等待任务可开始(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'planned' })],
    setup({ fs }) { f_setupStackCommands({ fs, exitCode: 0, stdout: f_TAP_OK, calls, gate }); },
  }));
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201,
    `创建定时任务接口应可用（SPEC-08 未实现）：HTTP ${created.status} ${JSON.stringify(created.json ?? created.text ?? '').slice(0, 200)}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).length, { timeout: 15_000, message: '到期应启动运行' }).toBe(1);
  assert.equal(f_runs(f)[0].status, 'running', '挂起中的运行应保持 running 记录');
  // 页面：定时任务页签显示运行中与终止入口
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(f.page.locator('#runsView'), '点「任务」页签后应进入任务模块').toBeVisible();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await expect(f.page.getByText('运行中').first(), '运行中的任务应显示运行中指示').toBeVisible({ timeout: 15_000 });
  await f.page.getByRole('button', { name: '终止', exact: true }).click();
  // 二次确认
  const dialog = f.page.getByRole('dialog');
  await expect(dialog, '终止应弹二次确认对话框').toBeVisible();
  await dialog.getByRole('button', { name: '终止', exact: true }).click();
  // 终止留痕：aborted 且含「已人工终止」标注，不记通过
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '终止后账本应落终态' }).toBe('aborted');
  const run = f_runs(f)[0];
  assert.match(JSON.stringify(run), /已人工终止/, `账本应留「已人工终止」标注：${JSON.stringify(run).slice(0, 300)}`);
  // 终止后等待中的新任务可开始
  const claim = await f_spawnAtb(['claim', 'REQ-20261001-001', '--by', 'tester']);
  assert.equal(claim.code, 0, `人工终止后领取应立即成功：${claim.stdout} ${claim.stderr}`);
  const state = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/REQ-20261001-001.json`));
  assert.equal(state.status, 'in-progress', '终止后领取应正常认领');
});

/** 场景：SC-CR-11 历史满额后先延后再运行——两组历史都裁最旧，累计裁剪数增加且有时间留痕。
 * 输入：【数据】运行历史 50 条满额、延后历史 100 条满额、已有裁剪计数与在途挂起；【命令】全量
 * 通过 TAP；【时钟】推进到触发分钟与重试时刻。
 * 预期：延后再启动分两次裁剪——延后裁掉最旧（累计 +1）、运行裁掉最旧（累计 +1），两类历史各
 * 保持上限条数，最近裁剪时间更新。
 * 单号：REQ-20261030-001 */
test('SC-CR-11 账本超出保留上限时裁最旧并留痕', async function test_SC_CR_11_账本超出保留上限时裁最旧并留痕(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], seed(fs) {
    i_seedHold(fs, 'REQ-20261001-001');
    fs.writeFileSync(f_RUNS_FILE, JSON.stringify({ version: 1,
      runs: Array.from({ length: 50 }, (_, n) => ({ id: `old-${n}`, taskId: 'old-task', taskName: '历史任务', triggerAt: new Date(f_EPOCH - (50 - n) * 86_400_000).toISOString(), startedAt: new Date(f_EPOCH - (50 - n) * 86_400_000).toISOString(), finishedAt: new Date(f_EPOCH - (50 - n) * 86_400_000 + 1000).toISOString(), status: 'ok', durationMs: 1000, exitCode: 0, test: { ran: true, pass: 1, fail: 0, output: '' }, failures: [], bugIds: [] })),
      deferrals: Array.from({ length: 100 }, (_, n) => ({ at: new Date(f_EPOCH - (100 - n) * 86_400_000).toISOString(), taskId: 'old-task', reason: `旧延后-${n}`, nextAttemptAt: new Date(f_EPOCH - (100 - n) * 86_400_000 + 3_600_000).toISOString() })),
      trimmed: { runs: 2, deferrals: 3, lastTrimmedAt: '2026-01-01T00:00:00.000Z' },
    }));
  }, setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls }); } }));
  assert.equal(f_runs(f).length, 50, '运行历史初始满额');
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建接口应成功：${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  let ledger = f_readJson(f, f_RUNS_FILE);
  assert.equal(ledger.deferrals.length, 100, '延后历史保持100条');
  assert.equal(ledger.deferrals.some(row => row.reason === '旧延后-0'), false, '裁掉最旧延后');
  assert.equal(ledger.trimmed.deferrals, 4, '累计延后裁剪数加1');
  f.environment.fs.writeTextFile(f_HOLDS_FILE, JSON.stringify({ version: 1, items: {}, archived: {} }));
  await liteTimer.t_advanceMs(3_600_000);
  await expect.poll(() => calls.length, { message: '解除在途后到点启动' }).toBeGreaterThanOrEqual(1);
  await expect.poll(() => f_runs(f).some(row => row.taskName === '夜间全量测试' && row.status === 'ok'), { message: '新运行结束' }).toBe(true);
  ledger = f_readJson(f, f_RUNS_FILE);
  assert.equal(ledger.runs.length, 50, '运行历史保持50条');
  assert.equal(ledger.runs.some(row => row.id === 'old-0'), false, '裁掉最旧运行');
  assert.equal(ledger.trimmed.runs, 3, '累计运行裁剪数加1');
  assert.ok(Date.parse(ledger.trimmed.lastTrimmedAt) >= f_FIRST_DUE, '更新最近裁剪时间');
});

/** 场景：SC-CT-05 在途时到点与再次延后——任务行显示原因 / 下次时间而非运行中，停用取消待重试。
 * 输入：【数据】一条启用定时任务与在途挂起；【界面】任务行观察两次延后与停用操作；【时钟】推进
 * 触发与重试时刻。
 * 预期：行显示「已延后」、挂起原因与下次尝试时间，无终止按钮；重复被阻塞计数「2 次」且下次
 * 时间顺延一小时；停用后提示消失、停用持久化、到点不再运行、不再追加延后尝试。
 * 单号：REQ-20261030-001 */
test('SC-CT-05 到点被延后时的任务行', async function test_SC_CT_05_到点被延后时的任务行(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], seed(fs) { i_seedHold(fs, 'REQ-20261001-001'); }, setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls }); } }));
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建接口应成功：${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="cron"]').click();
  const row = f.page.locator('#runsView [data-task-id]').filter({ hasText: '夜间全量测试' });
  await expect(row, '行显示延后徽标').toContainText('已延后');
  await expect(row, '说明未启动及原因').toContainText('REQ-20261001-001');
  await expect(row, '说明下次尝试时间').toContainText('下次尝试');
  await expect(row.getByRole('button', { name: '终止', exact: true }), '延后时没有运行可以终止').toHaveCount(0);
  const first = f_readJson(f, f_RUNS_FILE).deferrals[0].nextAttemptAt;
  await liteTimer.t_advanceMs(3_600_000);
  await expect(row, '重复被阻塞显示延后2次').toContainText('2 次');
  const second = f_readJson(f, f_RUNS_FILE).deferrals[1].nextAttemptAt;
  assert.equal(Date.parse(second) - Date.parse(first), 3_600_000, '下次时间继续顺延一小时');
  await row.getByRole('switch').click();
  await expect(row, '停用取消延后提示').toContainText('已停用');
  await expect(row, '停用后没有下次尝试说明').not.toContainText('下次尝试');
  assert.equal(f_readJson(f, f_TASKS_FILE).tasks[0].enabled, false, '停用持久化');
  await liteTimer.t_advanceMs(3_600_000);
  assert.equal(calls.length, 0, '停用后到点不运行');
  assert.equal(f_readJson(f, f_RUNS_FILE).deferrals.length, 2, '停用后不再追加延后尝试');
});

/** 场景：SC-TP-01 定时测试挂起期间查看分析 / 开发页签——提示等待、终止需确认、取消不终止，
 * 运行结束提示解除。
 * 输入：【数据】一条启用定时任务，运行挂在挂起窗口；【界面】分析 / 开发两面板查看提示并尝试
 * 终止（确认框取消），放行运行结束后再看两面板。
 * 预期：两面板均提示定时测试运行中并明确等待；终止需二次确认、取消不终止；运行结束后等待提示
 * 解除、终止入口不残留。
 * 单号：REQ-20261030-001 */
test('SC-TP-01 定时测试运行期间AI面板的提示', async function test_SC_TP_01_定时测试运行期间AI面板的提示(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls, gate }); } });
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建接口应成功：${created.status}`);
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待运行进入挂起窗口' }).toBe('running');
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  for (const mode of ['refine', 'develop']) {
    await f.page.locator(`[data-bmode="${mode}"]`).click();
    const panel = f.page.locator('#runsView');
    await expect(panel, '两个面板均提示定时测试在运行').toContainText('定时测试运行中');
    await expect(panel, '状态行明确等待').toContainText('等待定时测试结束');
    await panel.getByRole('button', { name: '终止测试', exact: true }).click();
    const dialog = f.page.getByRole('dialog');
    await expect(dialog, '终止测试需要二次确认').toBeVisible();
    await dialog.getByRole('button', { name: '取消', exact: true }).click();
    assert.equal(f_runs(f)[0].status, 'running', '取消确认不终止测试');
  }
  f_release(gate);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '释放后运行正常完成' }).toBe('ok');
  for (const mode of ['refine', 'develop']) {
    await f.page.locator(`[data-bmode="${mode}"]`).click();
    await expect(f.page.locator('#runsView'), '运行结束后等待提示解除').not.toContainText('等待定时测试结束');
    await expect(f.page.getByRole('button', { name: '终止测试', exact: true }), '运行结束不残留终止入口').toHaveCount(0);
  }
});

// 私有：播种已完结条目留下的手工归因。
function f_seedManualAttribution(fs) {
  const itemId = 'REQ-20261001-001';
  const runId = `manual-${itemId}`;
  const dir = `${i_BOARD_ROOT}/runtime/dispatch/runs/${runId}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify({ itemId, runId, executor: 'manual', batchId: null, phase: 'reserved' }));
}

/**
 * 场景：仅有手工认领归因时，经定时任务公开接口创建任务并到点。
 * 输入：【文件】已完结需求及 manual-REQ-20261001-001；【命令】npm 测试成功；【时钟】推进至 10:01。
 * 预期：执行一次 npm test，无延后记录。
 * 单号：BUG-20261130-002。
 */
test('SC-MANUAL-01 手工归因不阻塞定时任务', async function testManualAttributionAllowsCron(t) {
  // 输入：已结束的条目留下 reserved 手工归因。
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'done' })],
    seed: f_seedManualAttribution,
    setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls }); },
  }));
  assert.equal(f_runs(f).length, 0, '到点前无定时运行');
  const created = await f_createTask(f);
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  await liteTimer.t_advanceMs(61_000);

  // 预期 1：到点启动且未新增延后。
  assert.equal(f_runs(f).length, 1, '已结束条目的手工归因不应挡住定时任务');
  // REQ-20261208-006 调度推进压缩后测试段晚一个事件轮拉起——等两段都已拉起再断言序列（同 SC-CR-03 口径）
  await expect.poll(() => calls.length, { timeout: 15_000, message: '两段编排下 test:coverage 段应已拉起（装配等待）' }).toBe(2);
  f_assertTwoSegmentCalls(calls, '到点应执行两段编排各一次（REQ-20261209-001 修订）');
  assert.deepEqual(f_readJson(f, f_RUNS_FILE).deferrals, [], '不应为手工归因新增延后记录');
});

/**
 * 场景：服务接续已被延后的任务，在重试时间重新判断空闲。
 * 输入：【文件】手工归因、原任务及历史延后记录；【接口】PUT 编辑任务名拉起到期检查（GET 只读不拉起）；
 * 【时钟】推进到 10:01 重试。
 * 预期：原任务如期启动，历史延后留痕保留，待重试标记清除。
 * 单号：BUG-20261130-002。
 */
test('SC-MANUAL-02 已延后的任务自动恢复', async function testCronRetriesPastManualAttribution(t) {
  // 输入：09:01 曾被手工归因误挡，10:01 重试。
  await f_mockClock(t);
  const calls = [];
  const at = '2026-11-25T09:01:00.000Z';
  const nextAttemptAt = '2026-11-25T10:01:00.000Z';
  const reason = 'REQ-20261001-001 AI 开发运行在途（run manual-REQ-20261001-001）';
  const history = { at, nextAttemptAt, reason, taskId: 'legacy', taskName: '恢复测试' };
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'done' })],
    seed(fs) {
      f_seedManualAttribution(fs);
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/cron`, { recursive: true });
      fs.writeFileSync(f_TASKS_FILE, JSON.stringify({ version: 1, tasks: [{
        id: 'legacy', name: '恢复测试', cron: '1 9 * * *', enabled: true, createdAt: at,
        pendingRetry: { at, reason, nextAttemptAt, count: 1 },
      }] }));
      fs.writeFileSync(f_RUNS_FILE, JSON.stringify({ version: 1, runs: [], deferrals: [history] }));
    },
    setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls }); },
  }));
  assert.equal(f_runs(f).length, 0, '重试时间前无运行记录');
  // 经变更入口拉起到期检查循环：只改任务名，不动开关与待重试标记（GET 只读不拉起循环）。
  const edited = await f.environment.http.request('PUT', `/api/cron-tasks/legacy?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '恢复测试' });
  assert.equal(edited.status, 200, '编辑任务应成功并拉起到期检查');
  await liteTimer.t_advanceMs(61_000);

  // 预期 1：重试执行原任务并保留历史。
  assert.equal(f_runs(f).length, 1, '历史延后任务应在重试时间启动');
  assert.equal(f_runs(f)[0].taskId, 'legacy', '重试应运行原任务');
  assert.deepEqual(f_readJson(f, f_RUNS_FILE).deferrals, [history], '历史延后记录应保留且无新增');
  assert.equal(f_readJson(f, f_TASKS_FILE).tasks[0].pendingRetry ?? null, null, '启动后应清除待重试标记');
  // REQ-20261208-006 调度推进压缩后测试段晚一个事件轮拉起——等两段都已拉起再断言序列（同 SC-CR-03 口径）
  await expect.poll(() => calls.length, { timeout: 15_000, message: '两段编排下 test:coverage 段应已拉起（装配等待）' }).toBe(2);
  f_assertTwoSegmentCalls(calls, '重试应执行两段编排各一次（REQ-20261209-001 修订）');
});

/**
 * 场景：手工归因与真实批次运行共存时，定时任务仍延后。
 * 输入：【文件】手工归因及未回执的 run-real；【时钟】推进至 10:01。
 * 预期：到点不启动，延后原因指向 run-real，下次 11:01 尝试。
 * 单号：BUG-20261130-002。
 */
test('SC-MANUAL-03 真实运行仍触发延后', async function testCronPointsToRealDispatch(t) {
  // 输入：同时存在两类运行记录。
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      f_seedManualAttribution(fs);
      const dir = `${i_BOARD_ROOT}/runtime/dispatch/runs/run-real`;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(`${dir}/run.json`, JSON.stringify({
        itemId: 'REQ-20261001-002', runId: 'run-real', executor: 'codex', batchId: 'batch-real', phase: 'reserved',
      }));
    },
    setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls }); },
  }));
  const created = await f_createTask(f);
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  assert.equal(f_exists(f, f_RUNS_FILE), false, '触发前无延后账本');
  await liteTimer.t_advanceMs(61_000);

  // 预期 1：只为真实开发运行延后。
  assert.equal(f_runs(f).length, 0, '真实开发未回执时定时任务应继续等待');
  assert.deepEqual(calls, [], '延后期间不能执行 npm test');
  const [deferral] = f_readJson(f, f_RUNS_FILE).deferrals;
  assert.match(deferral.reason, /REQ-20261001-002.*run-real/, '延后原因应指向真实的批次开发运行');
  assert.equal(Date.parse(deferral.nextAttemptAt), f_FIRST_DUE + 3_600_000, '下次应在一小时后尝试');
});

// REQ-20261211-004 SPEC-01 影响修订：test:coverage 段经 npm `--` 附加一路 node:test sidecar
// reporter（tap→stdout 保留，stdout 输出与既有口径一致），所以本文件对 npm 替身 calls 的
// 两段编排断言改为结构化形态：段序列（lint / test:coverage 交替）与段名钉死不变；附加的
// 4 个参数按形态断言——前两个固定（tap→stdout），reporter 模块与事件文件是运行产物
//（runtime/cron 下，文件名含运行 id），按「目录 + 文件名形态」断言，不做完整路径精确相等
//（路径含运行 id 与绝对数据目录，不是用例可预知的稳定契约）。
function f_assertTwoSegmentCalls(calls, message) {
  assert.equal(calls.length % 2, 0, `${message}（段数应为偶数：静态检查与覆盖率测试成对）`);
  const expectedCommands = [];
  for (let i = 0; i < calls.length / 2; i++) expectedCommands.push(['eslint'], ['node']);
  assert.deepEqual(calls.map((argv) => argv.slice(0, 1)), expectedCommands, message);
  for (const testArgv of calls.filter((argv) => argv[0] === 'node')) {
    assert.deepEqual(testArgv.slice(1, 3), ['--test', '--experimental-test-coverage'], '覆盖率段为栈目录命令（node --test --experimental-test-coverage，REQ-20261218-006 SPEC-03）');
    assert.match(String(testArgv[3]), /^--test-coverage-exclude=/, '栈命令自带覆盖率统计范围排除旗标（REQ-20261218-006 SPEC-03）');
    const sidecar = testArgv.slice(-4);
    assert.deepEqual(sidecar.slice(0, 2), ['--test-reporter=tap', '--test-reporter-destination=stdout'], 'sidecar 先保留 tap→stdout（REQ-20261211-004 SPEC-01）');
    assert.match(String(sidecar[2]), /^--test-reporter=.+\/runtime\/cron\/slow-case-reporter\.mjs$/, '附加 reporter 模块在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
    assert.match(String(sidecar[3]), /^--test-reporter-destination=.+\/runtime\/cron\/tmp-case-events-.+\.jsonl$/, '附加事件文件在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
  }
}
