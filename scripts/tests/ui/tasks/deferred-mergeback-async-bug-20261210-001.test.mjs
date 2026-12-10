// BUG-20261210-001 延后合回的空闲补做不在服务事件循环上同步跑 lint：定时测试结束后，/api/board
// 轮询触发的补做（cron-tasks f_catchUpMergeBacks → manual-closeout i_retryDeferredMergeBack →
// worktree i_mergeBack）其合回前验证经 i_mergeBackAsync 以 spawn 后台执行，lint 挂起期间看板
// 服务照常响应，放行后补做完成（dev 前进、工作区清理）。
// 看板服务经 i_openBoard 启动真实 atb serve；手工认领与上报经模拟 Agent 走真实 CLI；「定时测试
// 正在运行」经 cron 账本（runtime/cron/runs.json）播种 running 记录、结束后改写终态（账本为跨
// 进程事实来源，播种属环境边界状态控制，与 REQ-20261201-011 用例同法）；lint 只在外部命令边界
// 控制——异步面按闸门挂起，「闸门是否被领取」即 lint 是否走异步通道的证据。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'catchup-async';
const f_ITEM_ID = 'REQ-20261001-001';
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_WORKSPACE_FILE = `${i_BOARD_ROOT}/runtime/workspaces/${f_ITEM_ID}.json`;
const f_MANUAL_RUN_FILE = `${i_BOARD_ROOT}/runtime/dispatch/runs/manual-${f_ITEM_ID}/run.json`;

// lint 命令替身：闸门挂起/放行只在异步面（spawn）生效；同步面即时成功兜底（本流程不经过同步面
// lint，命中即说明实现走错了通道）。其余命令回落内置虚拟命令。
function f_stubCommands(t) {
  const ctl = { lint: { calls: [], holds: [], held: [], auto: { status: 0, stdout: '', stderr: '' } } };
  const handler = (call) => {
    const { argv, options } = call;
    if (!(argv.includes('run') && argv.includes('lint'))) return undefined;
    ctl.lint.calls.push(options?.cwd);
    const gate = ctl.lint.holds.shift();
    if (!gate) return Promise.resolve(ctl.lint.auto);
    ctl.lint.held.push(gate);
    return gate.promise;
  };
  t.after(() => { mgr.command('npm').t_onRun(null); });
  mgr.command('npm').t_onRun(handler);
  return {
    ctl,
    hold: () => ctl.lint.holds.push(Promise.withResolvers()),
    release: (result) => {
      const gate = ctl.lint.held.find((gate) => !gate.done);
      assert.ok(gate, '放行失败：没有待放行的 lint 闸门');
      gate.done = true;
      gate.resolve(result);
    },
  };
}

// 私有：播种一条运行中的定时测试记录（跨进程账本事实——上报的合回延后判定与空闲补做都读它）。
function f_seedRunningCron(f) {
  const startedAt = new Date('2026-12-10T10:00:30.000Z').toISOString();
  f.environment.fs.writeTextFile(f_RUNS_FILE, JSON.stringify({
    version: 1,
    runs: [{
      id: 'cr-seeded-catchup', taskId: 'cron-seeded', taskName: '夜间全量测试',
      triggerAt: startedAt, startedAt, status: 'running', exitCode: null, durationMs: null,
      lint: null, test: null, summary: '', failures: [], excludedCount: 0, bugIds: [],
      rerun: { rounds: 0, passedOnRerun: [], output: '' },
    }],
    deferrals: [], skipped: [],
    trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null },
  }));
}

// 私有：把播种的运行改写为终态（模拟定时测试跑完的账本事实），空闲补做自此放行。
function f_finishSeededCron(f) {
  const ledger = JSON.parse(f.environment.fs.readTextFile(f_RUNS_FILE));
  const run = ledger.runs.find((row) => row.id === 'cr-seeded-catchup');
  run.status = 'ok';
  run.finishedAt = new Date('2026-12-10T10:01:30.000Z').toISOString();
  run.exitCode = 0;
  run.durationMs = 60_000;
  f.environment.fs.writeTextFile(f_RUNS_FILE, JSON.stringify(ledger));
}

/**
 * 场景：SC-03 定时测试结束后的延后合回补走异步通道：看板轮询触发补做，lint 闸门挂起期间
 * /api/health 正常响应；放行后补做完成（dev 前进、工作区清理、延后标记清除）。
 * 输入：【文件】项目清单带 lint 脚本入库（认领前提交）；【命令】真实 CLI 认领建工作区、写实现、
 * 运行中上报（合回延后）；【命令替身】cron 账本播种 running→终态；lint 闸门挂起；
 * 【界面/API】看板轮询 GET /api/board 触发空闲补做。
 * 预期：lint 闸门被领取（异步通道）；挂起期间 /api/health 毫秒级 200；放行 lint 后工作区记录
 * 删除、dev 出现本单提交、manual 运行记录 mergeBackDeferred 清除。
 * 单号：BUG-20261210-001。
 */
test('SC-03 延后合回补做走异步通道且 lint 挂起期间看板照常响应', async function testDeferredCatchupRunsLintAsyncWithoutBlocking(t) {
  const stub = f_stubCommands(t);
  const a = i_item(1, { status: 'accepted' });
  assert.equal(a.id, f_ITEM_ID, '前置：默认条目编号应与工作区记录路径一致');
  const f = await i_openBoard(t, i_boardData({ items: [a] }));
  // 输入：项目清单带 lint 脚本入库（认领建工作区后工作区也有）；认领须在播种 running 定时测试之前
  //（定时测试运行中认领被互斥暂缓）
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'package.json'),
    JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', scripts: { lint: 'node lint.js' } }));
  f.environment.fs.writeTextFile(path.join(i_PROJECT_ROOT, 'lint.js'), '// 示例 lint 脚本\n');
  f.environment.git.i_run(['add', '--', 'package.json', 'lint.js']);
  const committed = f.environment.git.i_run(['commit', '-m', 'chore: 项目清单与 lint 脚本']);
  assert.equal(committed.status, 0, `前置：lint 脚本入库应成功：${committed.stderr || committed.stdout}`);
  const devBefore = f.environment.git.i_run(['rev-parse', 'dev']).stdout.trim();
  // 输入：手工认领（真实 CLI 建独立工作区），播种运行中的定时测试，工作区写本单实现，运行中上报（合回延后）
  await f_agent.call(['claim', a.id, '--by', f_OWNER]);
  f_seedRunningCron(f);
  const workspace = JSON.parse(liteFs.readFileSync(f_WORKSPACE_FILE, 'utf8'));
  assert.equal(typeof workspace.path, 'string', '前置：认领应登记工作区路径');
  liteFs.mkdirSync(path.dirname(path.join(workspace.path, 'src/feat.js')), { recursive: true });
  liteFs.writeFileSync(path.join(workspace.path, 'src/feat.js'), 'export const feat = 1;\n');
  const report = await f_agent.call(['report', a.id, '--framework', 'node:test', '--summary', '完成', '--by', f_OWNER]);
  assert.match(report, /延后|定时测试/, `运行中上报应说明合回延后：${report}`);
  // 预期（前置确认）：运行中不合回——dev 不前进、工作区保留、延后标记落账
  assert.equal(f.environment.git.i_run(['rev-parse', 'dev']).stdout.trim(), devBefore, '定时测试运行中上报不得合回 dev');
  assert.equal(liteFs.existsSync(f_WORKSPACE_FILE), true, '合回延后时工作区记录应保留');
  const manualRun = JSON.parse(liteFs.readFileSync(f_MANUAL_RUN_FILE, 'utf8'));
  assert.ok(manualRun.mergeBackDeferred, `上报应留下延后合回标记：${JSON.stringify(manualRun.mergeBackDeferred)}`);
  // 输入：lint 闸门先挂起，再把播种的定时测试改写为终态（空闲），看板轮询触发补做
  stub.hold();
  f_finishSeededCron(f);
  const board = await f.environment.http.request('GET', '/api/board');
  assert.equal(board.status, 200, `看板轮询应正常返回：HTTP ${board.status}`);
  // 预期 1：补做已启动并停在验证上——lint 闸门被领取，延后标记保持未清除（补做进行中；
  // 修复前补做在服务线程 spawnSync 跑 lint：同步面抢到闸门后立即抛错收场，延后标记随之清除）
  await expect.poll(() => stub.ctl.lint.held.length, { timeout: 15_000, message: '轮询就绪：lint 闸门应被补做领取' }).toBe(1);
  await expect.poll(() => Boolean(JSON.parse(liteFs.readFileSync(f_MANUAL_RUN_FILE, 'utf8')).mergeBackDeferred), { timeout: 15_000, message: '轮询就绪：补做进行中延后标记应保持未清除' }).toBe(true);
  // 预期 2：lint 挂起期间 /api/health 毫秒级返回（事件循环未被同步 lint 占住）
  const began = Date.now();
  const health = await f.environment.http.request('GET', '/api/health');
  const elapsed = Date.now() - began;
  assert.equal(health.status, 200, `lint 挂起期间 /api/health 应正常响应：${JSON.stringify(health.json).slice(0, 200)}`);
  assert.ok(elapsed < 3_000, `lint 挂起期间 /api/health 应毫秒级返回（实测 ${elapsed}ms）`);
  // 输入：放行 lint（成功），补做继续走完
  stub.release({ status: 0, stdout: '', stderr: '' });
  // 预期 3：补做完成——工作区记录删除、dev 前进、延后标记清除
  await expect.poll(() => liteFs.existsSync(f_WORKSPACE_FILE), { timeout: 30_000, message: '补做完成后工作区记录应被清理' }).toBe(false);
  assert.notEqual(f.environment.git.i_run(['rev-parse', 'dev']).stdout.trim(), devBefore, '补做完成后 dev 应前进到含本单改动');
  const manualRunAfter = JSON.parse(liteFs.readFileSync(f_MANUAL_RUN_FILE, 'utf8'));
  assert.equal(manualRunAfter.mergeBackDeferred ?? null, null, '补做完成后延后合回标记应清除');
  assert.equal(f.environment.git.i_log().some((commit) => commit.subject.includes(a.id)), true, '补做完成后 dev 上应出现本单的提交');
});
