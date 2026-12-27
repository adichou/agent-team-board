// REQ-20261130-004 定时任务立即运行：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 环境边界经 litenvi-node：npm 用户命令替身返回受控 TAP / 退出码 / 闸门挂起（命令边界，不替换
// 调度、执行、落账逻辑）；时钟边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生）（与 cron-run-trigger 同型装配）；ATB_CRON_TICK_MS=100 加速到期检查。 覆盖面：任务行「立即运行」直接提交并落账标记手动触发（SPEC-01/04/05）；不改变下一次 cron 触发 且到点记录不带标记（SPEC-03/05）；停用任务手动运行后保持停用（SPEC-03）；失败重跑复用自动流程、 人工终止（SPEC-04）；已有运行 / AI 在途时拒绝并提示原因、并发只启动一次、任务不存在（SPEC-03 异常）；
// 全局结果区标记与复制文本（SPEC-05）。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_clipboard, i_item, i_openBoard, i_seedHold } from '../../lib/lite-board.mjs';

// 到期节奏加速：服务端原生环境旋钮（仅压缩等待、行为语义不变）
const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_EPOCH = Date.parse('2026-11-30T10:00:30.000Z'); // 创建任务时刻 10:00:30（所在分钟不回溯触发）
const f_FIRST_DUE = f_EPOCH + 30_000; // 下一触发分钟 10:01:00
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', 'ok 3 - c', '# tests 3', '# pass 3', '# fail 0', ''].join('\n');
// 首轮失败 TAP：一条无法归属的失败用例（重跑后转通过）
const f_TAP_FAIL = [
  'TAP version 13',
  'ok 1 - SC-OK-01 通过用例',
  'not ok 2 - SC-B-01 偶发失败用例',
  '  ---',
  "    code: 'ERR_ASSERTION'",
  '    message: 偶发失败',
  '    at: Test.<anonymous> (/mock/project/scripts/tests/orphan-case.test.mjs:8:3)',
  '  ...',
  '# tests 2',
  '# pass 1',
  '# fail 1',
  '',
].join('\n');
const f_TAP_RERUN_OK = ['TAP version 13', 'ok 1 - SC-B-01 偶发失败用例', '# tests 1', '# pass 1', '# fail 0', ''].join('\n');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
const f_runPosts = (f) => f.requests('POST', /\/api\/cron-tasks\/[^/]+\/run/).length;

// 栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）：eslint 替身回应静态检查段（清单声明的
// lint 脚本步骤），node 替身回应覆盖率测试段（栈目录覆盖率命令）；gate 非空时挂起进程不退出，
// 由用例分段写入输出后释放（两段按到达序共用一份 gate）。calls 记录每次 [命令, ...argv] 供命令断言。
function f_setupStackCommands(options) {
  let f_nodeSeq = 0;
  // 内置 node 实现（REQ-20261218-006：node 替身只拦覆盖率测试段形态；CLI 经 node 直拉
  //（spawn node <…>/atb.mjs …）回落内置实现真实执行，不进替身）
  const f_builtinNode = mgr.command('node').t_impl?.() ?? null;
  let seq = 0;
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

// 重跑只截获 Node 测试进程；服务启动与 ATB CLI 继续真实执行
function f_setupRerun(t, calls, response) {
  const node = mgr.command('node');
  node.t_onRun((call) => {
    if (!call.argv.includes('--test') || call.argv.includes('--experimental-test-coverage')) return undefined; // 覆盖率段（栈命令，REQ-20261218-006 SPEC-03）不进重跑闸门，交回命令替身
    calls.push([...call.argv]);
    return response(calls.length);
  });
  t.after(() => node.t_onRun(null));
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

const f_projectQuery = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;
const f_createTask = (f, body) =>
  f.environment.http.request('POST', `/api/cron-tasks${f_projectQuery}`, body);
const f_triggerRun = (f, id) =>
  f.environment.http.request('POST', `/api/cron-tasks/${encodeURIComponent(id)}/run${f_projectQuery}`, {});

// 任务模块 → 定时任务页签
async function f_openCronTab(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
}

const f_taskRow = (f, name) => f.page.locator('#runsView [data-task-id]').filter({ hasText: name });

/**
 * 场景：空闲时在任务行点「立即运行」——直接提交（无二次确认），服务端立刻启动一次运行，
 * 账本新增一条带 trigger: "manual" 的记录并跑到终态，行内说明标明手动触发。
 * 输入：【命令】npm 替身成功；【界面】任务行「立即运行：<任务名>」；【接口】POST /api/cron-tasks/<id>/run。
 * 预期：不出现对话框；接口恰一次；账本一条 ok 记录且 trigger 为 manual、triggerAt 记受理时刻；
 * 行内说明含「手动触发」；npm 按两段编排执行 lint 与 test:coverage 各一次。
 * 单号 REQ-20261130-004（SPEC-01 / SPEC-04 / SPEC-05）。
 * BUG-20261211-010 修订：BUG-20261211-008 修复使开板装配在冻结时钟下按驱动预算推进共享虚拟
 * 时钟至 serve 就绪，受理时刻不再是冻结纪元 f_EPOCH；「triggerAt 记受理时刻」改用点击时的
 * 受控时钟读数断言（时钟冻结期间点击前后不走针，受理恰发生在该时刻）。
 * 单号：REQ-20261130-004；BUG-20261211-010；BUG-20261211-008。 */
test('SC-MR-01 空闲时立即运行直接提交并落账', async function testManualRunStartsWhenIdle(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls }); } });
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  await f_openCronTab(f);
  const row = f_taskRow(f, '夜间全量测试');
  await expect(row, '任务行应出现').toBeVisible();
  assert.equal(f_runs(f).length, 0, '操作前不应有运行记录');
  assert.equal(calls.length, 0, '操作前不应调用 npm');
  // 输入：点「立即运行」
  const button = row.getByRole('button', { name: '立即运行：夜间全量测试', exact: true });
  await expect(row, '任务行应出现并完成渲染').toContainText('30 2 * * *');
  assert.equal(await button.count(), 1, '任务行应有「立即运行」按钮（SPEC-01 未实现）');
  await button.click();
  // 受理时刻锚点（BUG-20261211-010 修订）：开板装配在冻结时钟下按驱动预算推进了共享虚拟时钟，
  // 受理时刻不再是 f_EPOCH；时钟冻结期间点击前后不走针，点击时的受控时钟读数即受理时刻。
  const nowAtClick = new Date(liteTimer.now()).toISOString();
  // 受理锚点护栏（BUG-20261211-010 修订）：开板装配只应把共享虚拟时钟向前推进，锚点不得早于冻结纪元
  assert.ok(Date.parse(nowAtClick) >= f_EPOCH, `受理时刻应不早于冻结纪元：${nowAtClick}`);
  // 无二次确认对话框
  assert.equal(await f.page.getByRole('dialog').count(), 0, '立即运行不应弹二次确认对话框');
  await expect.poll(() => f_runs(f).length, { message: '受理后应立刻落运行中记录' }).toBe(1);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '运行应跑到终态' }).toBe('ok');
  // 独立持久化事实：账本记录标记手动触发
  const run = f_runs(f)[0];
  assert.equal(run.trigger, 'manual', '手动运行的账本记录应标 trigger: manual');
  assert.equal(run.triggerAt, nowAtClick, `triggerAt 应记受理时刻（点击时的受控时钟读数 ${nowAtClick}）：${run.triggerAt}`);
  assert.equal(run.exitCode, 0, '退出码应如实记录');
  assert.equal(run.test.pass, 3, '用例计数应取 TAP 汇总');
  f_assertTwoSegmentCalls(calls, '手动运行应按两段编排各执行一次（REQ-20261209-001 修订，不再执行 npm test）');
  assert.equal(f_runPosts(f), 1, '点击一次只应发出一次触发请求');
  assert.equal(await f.page.getByRole('dialog').count(), 0, '运行结束前后都不应出现对话框');
  // 界面：行内说明标明手动触发
  await expect(row, '运行结束后行内说明应以手动触发开头').toContainText('手动触发');
  await expect(row, '行内应显示最近一次结果').toContainText('通过');
  // 任务列表接口带出标记
  const view = await f.environment.http.request('GET', `/api/cron-tasks${f_projectQuery}`);
  assert.equal(view.json.tasks[0].lastRun.trigger, 'manual', '任务列表接口的 lastRun 应带出 trigger');
});

/**
 * 场景：手动运行不改变下一次 cron 触发——创建在 10:00:30 的每分钟任务，10:00:30 手动运行后，
 * 任务配置不变；推进到 10:01 仍按 cron 触发，到点记录不带手动标记。
 * 输入：【命令】npm 替身成功；【接口】POST …/run；【时钟】推进 61 秒到 10:01:00。
 * 预期：手动运行后任务配置与运行前逐字段一致；到点后共两条记录，按受理响应的 runId 找到手动一条
 * （triggerAt=受理时刻、trigger=manual），另一条 triggerAt=10:01:00 且没有 trigger 字段。
 * 单号 REQ-20261130-004（SPEC-03 / SPEC-05）。
 * 开发交回后修订：原写法分两次读账本并用对象引用不等找「另一条」，每次读都是新的解析结果，
 * 手动记录自己也能满足 r !== manual，导致读错记录；改为同一份快照按 runId 区分。
 * BUG-20261217-009 修订：前一例开板装配失败时本例会重新驱动共享虚拟时钟（BUG-20261211-008
 * 机制），冻结纪元不再是受理时刻；triggerAt 改为触发前的受控时钟读数锚点（口径沿用
 * BUG-20261211-010 已人工确认的「受理锚点 + 不早于冻结纪元护栏」），到点记录仍按 cron 分钟断言。
 * 单号：REQ-20261130-004；BUG-20261217-009；BUG-20261211-008；BUG-20261211-010。 */
test('SC-MR-02 手动运行不改变下一次cron触发', async function testManualRunKeepsCronSchedule(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls }); } });
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '* * * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  const before = f_readJson(f, f_TASKS_FILE).tasks[0];
  // 受理时刻锚点（BUG-20261217-009 修订）：时钟冻结期间触发前后不走针，触发前的受控时钟读数即受理时刻
  const triggeredAtMs = liteTimer.now();
  assert.ok(triggeredAtMs >= f_EPOCH, `受理时刻应不早于冻结纪元（BUG-20261211-010 护栏口径）：${new Date(triggeredAtMs).toISOString()}`);
  const res = await f_triggerRun(f, created.json.task.id);
  assert.equal(res.status, 200, `触发接口应受理（SPEC-02 未实现）：HTTP ${res.status} ${JSON.stringify(res.json)}`);
  assert.equal(res.json.trigger, 'manual', '受理响应应标明手动触发');
  assert.ok(res.json.runId, '受理响应应给出 runId');
  await expect.poll(() => f_runs(f)[0]?.status, { message: '手动运行应完成' }).toBe('ok');
  // 手动运行不写触发基线
  const afterManual = f_readJson(f, f_TASKS_FILE).tasks[0];
  assert.deepEqual(afterManual, before, '手动运行不应改动任务的触发基线（lastHandledAt / activatedAt / pendingRetry）');
  // 到点照常触发
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).length, { message: '下一个 cron 触发点应照常触发' }).toBe(2);
  await expect.poll(() => f_runs(f).every((r) => r.status !== 'running'), { message: '到点运行应完成' }).toBe(true);
  // 同一份账本快照里按运行标识区分：手动记录按受理响应的 runId 认，其余那条才是到点记录
  const snapshot = f_runs(f);
  const manual = snapshot.find((r) => r.id === res.json.runId);
  const scheduled = snapshot.find((r) => r.id !== res.json.runId);
  assert.ok(manual && scheduled, '应有一条手动运行和一条到点运行');
  assert.equal(manual.trigger, 'manual', '按 runId 找到的应是手动记录');
  assert.equal(manual.triggerAt, new Date(triggeredAtMs).toISOString(), `手动运行的触发时间应为受理时刻（触发前的受控时钟读数 ${new Date(triggeredAtMs).toISOString()}）：${manual.triggerAt}`);
  assert.equal(scheduled.triggerAt, new Date(f_FIRST_DUE).toISOString(), '到点运行的触发时间应为 cron 分钟');
  assert.equal('trigger' in scheduled, false, '到点触发的运行不应带 trigger 字段');
  assert.equal(new Set(snapshot.map((r) => r.id)).size, 2, '两条记录应是不同的运行');
  f_assertTwoSegmentCalls(calls, '手动一次、到点一次，各执行两段编排（REQ-20261209-001 修订）');
});

/**
 * 场景：停用的任务点「立即运行」——仍可运行一次，运行结束后任务保持停用，行内显示已停用与手动触发结果。
 * 输入：【命令】npm 替身成功；【界面】停用任务行的「立即运行」。
 * 预期：账本一条 manual 记录；配置 enabled 仍为 false；行徽标「已停用」且说明以「手动触发」开头。
 * 单号 REQ-20261130-004（SPEC-03 / SPEC-05）。
 * 当前红灯原因：任务行没有「立即运行」按钮，按钮定位断言失败。
 * 单号：REQ-20261130-004。 */
test('SC-MR-03 停用任务立即运行后保持停用', async function testManualRunKeepsTaskDisabled(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls }); } });
  const created = await f_createTask(f, { name: '停用的夜间任务', cron: '30 2 * * *', enabled: false });
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建停用的定时任务');
  await f_openCronTab(f);
  const row = f_taskRow(f, '停用的夜间任务');
  await expect(row, '停用任务应显示已停用').toContainText('已停用');
  const button = row.getByRole('button', { name: '立即运行：停用的夜间任务', exact: true });
  await expect(row, '停用任务行应出现并完成渲染').toContainText('30 2 * * *');
  assert.equal(await button.count(), 1, '停用的任务也应能立即运行（SPEC-03 未实现）');
  await button.click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '停用任务的手动运行应完成' }).toBe('ok');
  assert.equal(f_runs(f)[0].trigger, 'manual', '停用任务的手动运行同样标记手动触发');
  f_assertTwoSegmentCalls(calls, '应执行两段编排各一次（REQ-20261209-001 修订）');
  assert.equal(f_readJson(f, f_TASKS_FILE).tasks[0].enabled, false, '运行后配置里的启停状态应保持停用');
  await expect(row, '运行后行徽标仍应为已停用').toContainText('已停用');
  await expect(row, '停用任务运行后也应看到手动触发的结果说明').toContainText('手动触发');
  await liteTimer.t_advanceMs(61_000);
  assert.equal(f_runs(f).length, 1, '停用任务到点仍不应自动触发');
});

/**
 * 场景：手动运行复用自动流程——首轮有一条失败用例，重跑后转通过，账本记 rerun，运行结果为通过。
 * 输入：【命令】npm 替身退出码 1 + 失败 TAP；node --test 重跑替身返回通过 TAP；【界面】「立即运行」。
 * 预期：恰一次重跑；账本 rerun.rounds=1、passedOnRerun 含该用例，status 为 ok，trigger 为 manual。
 * 单号 REQ-20261130-004（SPEC-04）。
 * 当前红灯原因：任务行没有「立即运行」按钮，按钮定位断言失败。
 * 单号：REQ-20261130-004。 */
test('SC-MR-04 手动运行失败后复用重跑流程', async function testManualRunRerunsFailures(t) {
  await f_mockClock(t);
  const calls = [];
  const reruns = [];
  const f = await i_openBoard(t, { setup({ fs }) {
    f_setupStackCommands({ fs, exitCode: 1, stdout: f_TAP_FAIL, calls });
    f_setupRerun(t, reruns, () => ({ status: 0, stdout: f_TAP_RERUN_OK, stderr: '' }));
  } });
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  await f_openCronTab(f);
  const row = f_taskRow(f, '夜间全量测试');
  await expect(row, '任务行应出现并完成渲染').toContainText('30 2 * * *');
  assert.equal(await row.getByRole('button', { name: '立即运行：夜间全量测试', exact: true }).count(), 1, '任务行应有「立即运行」按钮（SPEC-01 未实现）');
  await row.getByRole('button', { name: '立即运行：夜间全量测试', exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '重跑后运行应结束' }).toBe('ok');
  const run = f_runs(f)[0];
  assert.equal(run.trigger, 'manual', '手动运行应标记手动触发');
  assert.equal(run.rerun.rounds, 1, '失败用例应被重跑一轮');
  assert.deepEqual(run.rerun.passedOnRerun.map((x) => x.name), ['SC-B-01 偶发失败用例'], '重跑后转通过的用例应记入账本');
  assert.equal(reruns.length, 1, '只应重跑一轮');
  f_assertTwoSegmentCalls(calls, '全量只跑一轮两段编排（REQ-20261209-001 修订）');
});

/**
 * 场景：手动运行挂起时从任务行终止——行内有「终止」，二次确认后账本记已人工终止，手动标记保留，
 * 之后领取可正常进行。
 * 输入：【文件】已计划条目 REQ-20261001-001；【命令】npm 替身挂起；【界面】「立即运行」→「终止」→ 确认。
 * 预期：挂起期间行显示运行中与手动触发；终止后 status=aborted、trigger=manual；claim 退出 0。
 * 单号 REQ-20261130-004（SPEC-04）。
 * 当前红灯原因：任务行没有「立即运行」按钮，按钮定位断言失败。
 * 单号：REQ-20261001-001；REQ-20261130-004。 */
test('SC-MR-05 手动运行可人工终止', async function testManualRunCanBeAborted(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'planned' })],
    setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls, gate }); },
  }));
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  await f_openCronTab(f);
  const row = f_taskRow(f, '夜间全量测试');
  await expect(row, '任务行应出现并完成渲染').toContainText('30 2 * * *');
  assert.equal(await row.getByRole('button', { name: '立即运行：夜间全量测试', exact: true }).count(), 1, '任务行应有「立即运行」按钮（SPEC-01 未实现）');
  await row.getByRole('button', { name: '立即运行：夜间全量测试', exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '手动运行应进入挂起' }).toBe('running');
  await expect(row, '运行中的行应显示运行中').toContainText('运行中');
  await expect(row, '运行中的行应标明手动触发').toContainText('手动触发');
  await expect(row.getByRole('button', { name: '立即运行：夜间全量测试', exact: true }), '运行中的行不应再有立即运行').toHaveCount(0);
  await row.getByRole('button', { name: '终止', exact: true }).click();
  await f.page.getByRole('dialog').getByRole('button', { name: '终止', exact: true }).click();
  await expect.poll(() => f_runs(f)[0]?.status, { message: '确认终止后应落已人工终止' }).toBe('aborted');
  const run = f_runs(f)[0];
  assert.equal(run.trigger, 'manual', '终止后手动标记应保留');
  assert.match(run.summary, /已人工终止/, '账本应写明已人工终止');
  f_release(gate);
  const view = await f.environment.http.request('GET', `/api/cron-tasks${f_projectQuery}`);
  assert.equal(view.json.running, null, '终止后不应残留运行中状态');
});

/**
 * 场景：已有定时测试在运行时，对另一条任务点「立即运行」——服务端拒绝，行内提示含「定时测试运行中」
 * 与正在运行的任务名；不新增运行记录、不多调 npm。运行中的那一行不显示「立即运行」。
 * 输入：【命令】npm 替身 lint 段即时通过、test:coverage 段挂起（REQ-20261209-001 两段编排）；【时钟】
 * 推进到触发分钟让任务 A 运行；【界面】任务 B 行的「立即运行」。
 * 预期：B 行出现警示提示；/run 请求恰一次；账本仍只有 A 的一条 running 记录。
 * 单号 REQ-20261130-004（SPEC-03 异常）。
 * 当前红灯原因：任务行没有「立即运行」按钮，按钮定位断言失败。
 * 单号：REQ-20261209-001；REQ-20261130-004。 */
test('SC-MR-06 已有定时测试运行时拒绝并提示原因', async function testManualRunRejectedWhileRunning(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls, gate }); } });
  const a = await f_createTask(f, { name: '夜间全量测试', cron: '* * * * *', enabled: true });
  const b = await f_createTask(f, { name: '午间回归', cron: '30 12 * * *', enabled: true });
  assert.ok([200, 201].includes(a.status) && [200, 201].includes(b.status), '公开接口应成功创建两条定时任务');
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '任务 A 应到点运行并挂起' }).toBe('running');
  await f_openCronTab(f);
  const rowA = f_taskRow(f, '夜间全量测试');
  const rowB = f_taskRow(f, '午间回归');
  await expect(rowA.getByRole('button', { name: /立即运行/ }), '运行中的行不应显示立即运行').toHaveCount(0);
  await expect(rowB, '任务 B 行应出现并完成渲染').toContainText('30 12 * * *');
  assert.equal(await rowB.getByRole('button', { name: '立即运行：午间回归', exact: true }).count(), 1, '非运行中的任务行应有「立即运行」按钮（SPEC-01 未实现）');
  await rowB.getByRole('button', { name: '立即运行：午间回归', exact: true }).click();
  const error = rowB.locator('[data-cron-run-error]');
  await expect(error, '被拒绝时行内应出现提示').toBeVisible();
  await expect(error, '提示应以无法立即运行开头').toContainText('无法立即运行');
  await expect(error, '原因应写明定时测试运行中').toContainText('定时测试运行中');
  await expect(error, '原因应写明正在运行的任务').toContainText('夜间全量测试');
  await expect(error, '提示应引导稍后重试').toContainText('稍后重试');
  await expect(rowB.getByRole('button', { name: '立即运行：午间回归', exact: true }), '拒绝后按钮应恢复可点').toBeEnabled();
  assert.equal(f_runPosts(f), 1, '点击一次只应发出一次触发请求');
  assert.deepEqual(f_runs(f).map((r) => r.taskName), ['夜间全量测试'], '被拒绝不应新增运行记录');
  assert.equal(calls.length, 2, '任务 A 的两段编排各执行一次（lint 即时通过、test:coverage 挂起中），拒绝 B 不得追加 npm 调用（REQ-20261209-001 两段编排）');
  assert.equal(f_readJson(f, f_RUNS_FILE).deferrals.length, 0, '被拒绝不应留延后记录');
});

/**
 * 场景：有 AI 任务在途（条目等待人工决策）时点「立即运行」——服务端拒绝，行内提示写在途来源；
 * 不调用 npm、不写运行记录和延后记录。
 * 输入：【文件】种子条目 REQ-20261001-001 + holds.json（holding）；【命令】npm 替身成功；【界面】「立即运行」。
 * 预期：行内提示含「REQ-20261001-001」；账本文件不存在；npm 零调用。
 * 单号 REQ-20261130-004（SPEC-03 异常）。
 * 当前红灯原因：任务行没有「立即运行」按钮，按钮定位断言失败。
 * 单号：REQ-20261001-001；REQ-20261130-004。 */
test('SC-MR-07 AI任务在途时拒绝并写在途来源', async function testManualRunRejectedWhileAiInFlight(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1)],
    seed(fs) { i_seedHold(fs, 'REQ-20261001-001'); },
    setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls }); },
  }));
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  await f_openCronTab(f);
  const row = f_taskRow(f, '夜间全量测试');
  await expect(row, '任务行应出现并完成渲染').toContainText('30 2 * * *');
  assert.equal(await row.getByRole('button', { name: '立即运行：夜间全量测试', exact: true }).count(), 1, '任务行应有「立即运行」按钮（SPEC-01 未实现）');
  await row.getByRole('button', { name: '立即运行：夜间全量测试', exact: true }).click();
  const error = row.locator('[data-cron-run-error]');
  await expect(error, '被拒绝时行内应出现提示').toContainText('无法立即运行');
  await expect(error, '原因应写在途来源').toContainText('REQ-20261001-001');
  assert.equal(f_exists(f, f_RUNS_FILE), false, '被拒绝不应写运行记录或延后记录');
  assert.equal(calls.length, 0, '被拒绝不应调用 npm');
});

/**
 * 场景：两个触发请求几乎同时到达——只启动一次运行，一个 200 一个 409。
 * 输入：【命令】npm 替身挂起；【接口】并发两次 POST /api/cron-tasks/<id>/run。
 * 预期：状态码为 [200, 409]；409 响应含可读原因；账本恰一条 running 记录；npm 恰一次。
 * 单号 REQ-20261130-004（SPEC-03 异常：重复提交与竞态）。
 * 当前红灯原因：触发接口不存在（返回 404），状态码断言失败。
 * 单号：REQ-20261130-004。 */
test('SC-MR-08 并发触发只启动一次运行', async function testManualRunConcurrentStartsOnce(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => f_release(gate));
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls, gate }); } });
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  const [r1, r2] = await Promise.all([f_triggerRun(f, created.json.task.id), f_triggerRun(f, created.json.task.id)]);
  assert.deepEqual([r1.status, r2.status].sort(), [200, 409],
    `并发触发应一个受理一个拒绝（SPEC-02/03 未实现）：${r1.status} ${r2.status}`);
  const rejected = r1.status === 409 ? r1 : r2;
  assert.match(String(rejected.json.error), /定时测试运行中/, `拒绝原因应写明已有运行：${JSON.stringify(rejected.json)}`);
  assert.equal(f_runs(f).length, 1, '并发触发只应启动一次运行');
  assert.equal(f_runs(f)[0].status, 'running', '唯一的一次运行应处于挂起');
  assert.equal(f_runs(f)[0].trigger, 'manual', '唯一的一次运行应标记手动触发');
  await expect.poll(() => calls.length, { message: '唯一的一次运行应已进入 npm' }).toBeGreaterThanOrEqual(1);
});

/**
 * 场景：手动运行之后再发生一次到点运行，查看全局结果区——最近一次（到点）不带标记，历史行
 * （手动）带「手动触发」；复制文本里只有手动运行的触发时间行带「（手动触发）」。
 * 输入：【命令】npm 替身成功；【接口】POST …/run；【时钟】推进到 10:01；【界面】全局面板、复制按钮。
 * 预期：摘要卡无「手动触发」；历史行有；两段复制文本各自正确；全局接口运行展示面带出 trigger。
 * 单号 REQ-20261130-004（SPEC-05）。
 * 当前红灯原因：触发接口不存在（返回 404），状态码断言失败。
 * 单号：REQ-20261130-004。 */
test('SC-MR-09 全局结果区标记手动触发与复制文本', async function testGlobalResultsMarkManualRun(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls }); } });
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '* * * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), '公开接口应成功创建定时任务');
  const res = await f_triggerRun(f, created.json.task.id);
  assert.equal(res.status, 200, `触发接口应受理（SPEC-02 未实现）：HTTP ${res.status}`);
  const manualRunId = res.json.runId;
  await expect.poll(() => f_runs(f)[0]?.status, { message: '手动运行应完成' }).toBe('ok');
  await liteTimer.t_advanceMs(61_000);
  await expect.poll(() => f_runs(f).length, { message: '到点应触发第二次运行' }).toBe(2);
  await expect.poll(() => f_runs(f).every((r) => r.status !== 'running'), { message: '到点运行应完成' }).toBe(true);
  // 全局接口运行展示面带出 trigger
  const global = await f.environment.http.request('GET', `/api/cron/global?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  const project = global.json.projects.find((p) => p.latest);
  assert.equal(project.latest.trigger, '', '到点运行的展示面 trigger 应为空');
  assert.equal(project.history.length, 1, '历史列表应只有手动那一次');
  assert.equal(project.history[0].trigger, 'manual', '手动运行的展示面 trigger 应为 manual');
  // 界面：全局结果区
  await f.page.locator('#btnGlobal').click();
  const region = f.page.locator('#globalPanel [aria-label="定时测试结果"]');
  const latestCard = region.locator('[data-cron-latest]');
  await expect(latestCard, '摘要卡应显示到点运行').toBeVisible();
  await expect(latestCard, '到点运行的摘要卡不应带手动触发').not.toContainText('手动触发');
  const historyRow = region.locator(`[data-run-id="${manualRunId}"]`);
  await expect(historyRow, '手动运行应在历史列表').toBeVisible();
  await expect(historyRow, '手动运行的历史行应带手动触发标记').toContainText('手动触发');
  // 复制文本
  await region.getByRole('button', { name: '复制结果与输出', exact: true }).click();
  await expect.poll(() => i_clipboard(f), { message: '标题栏应复制到点运行' }).toContain('触发时间：');
  const latestText = await i_clipboard(f);
  const latestLine = latestText.split('\n').find((l) => l.startsWith('触发时间：'));
  assert.equal(latestLine.includes('手动触发'), false, `到点运行的复制文本不应带手动触发：${latestLine}`);
  await historyRow.getByRole('button', { name: /复制/ }).click();
  await expect.poll(async () => (await i_clipboard(f)).split('\n').find((l) => l.startsWith('触发时间：')), { message: '历史行应复制手动运行' }).toContain('（手动触发）');
});

/**
 * 场景：对不存在的任务调用触发接口——返回 400 与可读原因，不启动运行。
 * 输入：【接口】POST /api/cron-tasks/ct-missing/run。
 * 预期：状态码 400；error 含「定时任务不存在」；账本文件不存在。
 * 单号 REQ-20261130-004（SPEC-03 异常：任务不存在）。
 * 当前红灯原因：触发接口不存在（返回 404），状态码断言失败。
 * 单号：REQ-20261130-004。 */
test('SC-MR-10 任务不存在时触发返回400', async function testTriggerUnknownTask(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackCommands({ fs, stdout: f_TAP_OK, calls }); } });
  const res = await f_triggerRun(f, 'ct-missing');
  assert.equal(res.status, 400, `任务不存在应返回 400（SPEC-02 未实现）：HTTP ${res.status}`);
  assert.match(String(res.json.error), /定时任务不存在/, `应给出可读原因：${JSON.stringify(res.json)}`);
  assert.equal(f_exists(f, f_RUNS_FILE), false, '不应启动运行');
  assert.equal(calls.length, 0, '不应调用 npm');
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
