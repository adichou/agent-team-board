// REQ-20261201-011 手工 /dev 认领中的条目也算在途：定时测试启动前避让——浏览器黑盒用例
// （lite 链：真实页面 + 生产前后端）。环境边界经 litenvi-node：npm 用户命令替身控制 npm test
// 输出/退出码（命令边界，不替换调度与空闲判定逻辑）；服务端到期检查的时钟边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生）（与 cron-run-trigger 同型装配）；到期节奏经原生环境旋钮 ATB_CRON_TICK_MS=100 加速。手工 /dev 认领经真实 atb CLI （spawn scripts/atb.mjs claim …），与 Agent 用例同边界。 覆盖面（README 规格 MD-1）：手工认领在途时到点不启动、按小时延后并留痕（原因写明手工开发
// 在途条目）；定时测试的手动「立即运行」入口同口径拒绝且原因一致、不启动不留运行记录。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { fileURLToPath } from 'node:url';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 到期节奏加速：服务端原生环境旋钮（仅压缩等待、行为语义不变）。
const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_ATB_CLI = fileURLToPath(new URL('../../../atb.mjs', import.meta.url));
const f_EPOCH = Date.parse('2026-12-01T10:00:30.000Z'); // 创建任务时刻 10:00:30（所在分钟不回溯触发）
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
    options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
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

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

const f_createTask = (f, body = { name: '夜间全量测试', cron: '* * * * *', enabled: true }) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, body);

// 经真实 CLI 入口手工认领（与 Agent /dev 用例同边界：spawn node scripts/atb.mjs claim …）。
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
 * 场景：会话以 atb claim 手工认领（/dev）后条目开发中，定时任务到点——空闲判定视为 AI 开发在途：
 * 不启动、按小时延后并留痕（原因写明手工开发在途的条目编号与「/dev 认领中」），npm 零调用；
 * 下一个尝试点仍在认领中则继续延后。
 * 输入：【命令】真实 CLI 认领 REQ-20261001-001（--by md-dev）+ npm 替身成功；【接口】POST
 * /api/cron-tasks 创建每分钟任务；【时钟】虚拟时钟推进到 10:01 触发、再推进一小时到 11:01。
 * 预期：两次到点均零运行、零 npm 调用；deferrals 两条，原因含「REQ-20261001-001 手工 AI 开发
 * 在途（/dev 认领中）」，nextAttemptAt 逐次顺延一小时。
 * 单号：REQ-20261201-011（README 规格 MD-1 到点延后分支）。
 * 当前红灯原因：空闲判定不认手工认领（BUG-20261130-002 有意排除 manual 记录），到点直接启动
 * 运行，零运行与延后留痕断言失败。 */
test('SC-MD-01 手工认领在途时到点延后并留痕', async function test_SC_MD_01_手工认领在途时到点延后并留痕(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'accepted' })],
    setup({ fs }) { f_setupStackCommands({ fs, exitCode: 0, stdout: f_TAP_OK, calls }); },
  }));
  // 输入：手工 /dev 认领（真实 CLI），条目进入开发中并持有认领锁
  const claim = await f_spawnAtb(['claim', 'REQ-20261001-001', '--by', 'md-dev']);
  console.log('CLAIM-DEBUG:', claim.code, JSON.stringify(String(claim.stdout).slice(0, 400)), JSON.stringify(String(claim.stderr).slice(0, 400)));
  assert.equal(claim.code, 0, `手工认领应成功：${claim.stdout} ${claim.stderr}`);
  const state = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/REQ-20261001-001.json`));
  assert.equal(state.status, 'in-progress', '认领后条目应进入开发中');
  assert.equal(f_exists(f, `${i_BOARD_ROOT}/runtime/.locks/REQ-20261001-001.lock`), true, '认领应产生认领锁');
  // 基线：无运行账本
  assert.equal(f_exists(f, f_RUNS_FILE), false, '触发前不应有运行账本');
  const created = await f_createTask(f);
  assert.ok([200, 201].includes(created.status), `创建定时任务接口应成功：HTTP ${created.status}`);
  // 第一次到点（10:01）：手工开发在途 → 不启动 + 延后留痕
  await liteTimer.t_advanceMs(61_000);
  assert.equal(f_runs(f).length, 0, `手工开发在途时不得启动运行：${JSON.stringify(f_runs(f)).slice(0, 200)}`);
  assert.equal(calls.length, 0, '延后期间不得调用 npm');
  const ledger1 = f_readJson(f, f_RUNS_FILE);
  assert.equal(ledger1.deferrals.length, 1, '每次延后都应留痕');
  assert.match(ledger1.deferrals[0].reason, /REQ-20261001-001 手工 AI 开发在途（\/dev 认领中）/,
    `延后原因应写明手工开发在途来源：${ledger1.deferrals[0].reason}`);
  assert.equal(Date.parse(ledger1.deferrals[0].nextAttemptAt), f_FIRST_DUE + 3_600_000,
    `下一次尝试应为触发分钟 + 1 小时：${ledger1.deferrals[0].nextAttemptAt}`);
  // 第二次到点（11:01）：仍在认领中 → 继续延后
  await liteTimer.t_advanceMs(3_600_000);
  assert.equal(f_runs(f).length, 0, '第二次到点仍不应有运行');
  assert.equal(calls.length, 0, '第二次延后仍不得调用 npm');
  const ledger2 = f_readJson(f, f_RUNS_FILE);
  assert.equal(ledger2.deferrals.length, 2, '仍在途应继续按小时延后并逐次留痕');
  assert.equal(Date.parse(ledger2.deferrals[1].nextAttemptAt), f_FIRST_DUE + 2 * 3_600_000,
    `第二次尝试应为触发分钟 + 2 小时：${ledger2.deferrals[1].nextAttemptAt}`);
});

/**
 * 场景：手工认领在途时从任务模块对任务「立即运行」（POST /api/cron-tasks/<id>/run，任务行同一
 * 服务端入口）——空闲判定同口径拒绝：返回非 2xx、错误原因与到点延后一致（写明手工开发在途
 * 条目），不写运行记录、不调用 npm。
 * 输入：【命令】真实 CLI 认领 REQ-20261001-001 + npm 替身成功；【接口】创建任务后手动触发。
 * 预期：HTTP 409、error 含「REQ-20261001-001 手工 AI 开发在途」；运行账本不存在；npm 零调用。
 * 单号：REQ-20261201-011（README 规格 MD-1 手动立即运行分支）。
 * 当前红灯原因：空闲判定不认手工认领，立即运行被受理并启动一次运行，409 与零运行断言失败。 */
test('SC-MD-06 手工认领在途时立即运行被拒', async function test_SC_MD_06_手工认领在途时立即运行被拒(t) {
  await f_mockClock(t);
  const calls = [];
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'accepted' })],
    setup({ fs }) { f_setupStackCommands({ fs, exitCode: 0, stdout: f_TAP_OK, calls }); },
  }));
  const claim = await f_spawnAtb(['claim', 'REQ-20261001-001', '--by', 'md-dev']);
  console.log('CLAIM-DEBUG:', claim.code, JSON.stringify(String(claim.stdout).slice(0, 400)), JSON.stringify(String(claim.stderr).slice(0, 400)));
  assert.equal(claim.code, 0, `手工认领应成功：${claim.stdout} ${claim.stderr}`);
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), `创建定时任务接口应成功：HTTP ${created.status}`);
  assert.equal(f_exists(f, f_RUNS_FILE), false, '触发前不应有运行账本');
  // 输入：手工开发在途时手动立即运行
  const res = await f.environment.http.request(
    'POST',
    `/api/cron-tasks/${encodeURIComponent(created.json.task.id)}/run?project=${encodeURIComponent(i_PROJECT_ROOT)}`,
    {});
  assert.equal(res.status, 409, `手工开发在途时立即运行应被拒绝：HTTP ${res.status} ${JSON.stringify(res.json ?? res.text).slice(0, 200)}`);
  assert.match(String(res.json?.error || ''), /REQ-20261001-001 手工 AI 开发在途/,
    `拒绝原因应与到点延后一致（写明手工开发在途）：${JSON.stringify(res.json)}`);
  assert.equal(f_exists(f, f_RUNS_FILE), false, '被拒绝不应写运行记录');
  assert.equal(calls.length, 0, '被拒绝不应调用 npm');
});
