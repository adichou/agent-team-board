// REQ-20261208-006 定时任务到期检查不再空转的黑盒用例（分析阶段登记：登记时调度器按固定间隔
// 轮询，红灯实测拨快一小时触发约 36000 次；第 1 次开发交回分析后修订场景与断言口径，修订依据
// 见条目 test-cases.md「用例影响」与本文件场景注释）。
// 真实页面与生产前后端，环境边界使用 litenvi-node（lite 链）：npm 用户命令替身控制 npm test 的
// 输出/退出码（命令边界，不替换调度与执行逻辑）；cron-tasks.mjs 的时间绑定显式从
// litenvi-node/lite-timer.mjs 导入（REQ-20261212-004 起取代注入遮蔽，与 cron-run-trigger 用例
// 同一装配），到期检查触发次数改经 ticks.log 逐次留痕计数——每次到期检查恰写一行（BUG-20261211-005），
// 不改时钟语义；
// 到期节奏沿用原生环境旋钮 ATB_CRON_TICK_MS=100（缺省 30000；按下一到点时刻调度后只在无已知到点
// 时兜底，固定间隔空转的旧行为下它决定触发次数——登记时红灯正是 100 毫秒一查触发约 36000 次）。
// 场景口径（REQ-20261208-006 开发交回修订）：断言「拨快一小时触发 ≤10 次」用「每小时至多一个
// 到点分钟」的 cron（7 * * * *）验证——每分钟到点的任务（* * * * *）一小时合法到点 60 次，按
// 下一到点时刻调度的实现每个到点分钟各触发一次检查（停放实现实测 120 次），对它设 10 次上限与
// 「到点任务照常启动」前提结构性冲突；每分钟任务的到点检查次数由既有启动/延后/终止断言口径守护，
// 本用例不设上限。
// 用例注释格式：用例上方一段「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 到期节奏加速：服务端原生环境旋钮（创建期读取）；收尾恢复原值。
const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TICKS_FILE = `${i_BOARD_ROOT}/runtime/cron/ticks.log`;
const f_EPOCH = Date.parse('2026-11-25T10:00:30.000Z'); // 创建任务时刻 10:00:30；7 * * * * 在拨快窗口内的到点分钟为 10:07（创建分钟 10:00 无到点、不回溯触发）
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', '1..2', '# tests 2', '# pass 2', '# fail 0', ''].join('\n');

// npm 用户命令替身：记录每次 argv 并立即正常退出（命令边界替身，不替换调度逻辑）。
// REQ-20261209-001 两段编排：启动前检查 lint 与 test:coverage 脚本配置——npm 替身必须补种子
// （两脚本齐全），缺种子时运行按 SPEC-04 记失败且不派生任何进程，calls 恒 0（2026-12-10
// 分析续轮适配：只补替身装配，用例断言不变）。
function f_setupNpm(fs, calls) {
  fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查 lint 与 test:coverage 脚本配置
  mgr.t_defineUserCommand('eslint', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      proc.emit('exit', 0, null); proc.emit('close', 0, null); // 静态检查段即时通过（REQ-20261218-006 SPEC-03：栈目录命令）
    },
  });
  // REQ-20261218-006 SPEC-03：node 替身回应覆盖率测试段（栈目录命令），原 npm 替身测试段逻辑原样迁移
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      calls.push([...argv]);
      proc.stdout.write(f_TAP_OK);
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
      },
  });
}

// 创建每小时单到点分钟的定时任务（POST 公开接口，与既有定时任务用例同入口；7 * * * * 表示
// 每小时第 7 分钟触发——任一小时窗口内至多一个到点分钟，见文件头场景口径）。
const f_createTask = (f) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '7 * * * *', enabled: true });

// 私有：读到期检查留痕行数（文件缺失按 0——首次检查前还没有留痕）；每次到期检查恰写一行，
// 行数即检查次数（BUG-20261211-005 留痕口径）。
const f_tickLines = (f) => {
  try { return f.environment.fs.readTextFile(f_TICKS_FILE).split('\n').filter(Boolean).length; } catch { return 0; }
};

/**
 * 场景：虚拟时钟拨快一小时时，到期检查不再按固定间隔空转（SPEC-04）——「每小时至多一个到点
 * 分钟」的任务（7 * * * *）在拨快窗口里只有一个到点时刻，按下一到点时刻调度的实现至多触发
 * 个位数检查，到点任务照常启动且断言口径不变（启动并落执行账本）。
 * 输入：【时钟】lite-timer 从固定纪元起 mock（cron-tasks.mjs 的时间绑定显式导入自 lite-timer，
 *       落到虚拟时钟）；【页面】打开看板并经公开接口创建 7 * * * * 定时任务（创建时刻 10:00:30，
 *       窗口内到点分钟为 10:07）；记录到期检查留痕基线后 t_advanceMs 拨快一小时（登记时固定
 *       间隔 100 毫秒一查，同样窗口触发约 36000 次——红灯；每分钟任务场景停放实现实测 120 次
 *       属合法到点检查，不适用本断言，见文件头场景口径）。
 * 预期：拨快后到点任务照常启动（启动口径与既有定时任务用例一致）；到期检查次数不超过
 *       10 次（个位数）——按下一到点时刻调度后，到点分钟之外不再按固定节奏空转探测。
 * 单号：REQ-20261208-006（SPEC-04；登记时红灯：固定间隔空转，一小时触发约 36000 次）。
 */
test('拨快一小时到期检查触发降到个位数且任务照常启动', async function testCronDueCheckIdleEliminated(t) {
  // 输入：虚拟时钟纪元固定；npm 替身就位；看板打开并创建每小时单到点分钟任务
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const calls = [];
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], setup({ fs }) { f_setupNpm(fs, calls); } }));
  const created = await f_createTask(f);
  assert.ok(created.status === 200 || created.status === 201, `创建任务接口应成功：${created.status}`);

  // 输入：记录到期检查留痕基线，虚拟时钟拨快一小时
  const ticksBefore = f_tickLines(f);
  await liteTimer.t_advanceMs(3_600_000);

  // 预期 1：到点任务照常启动（启动行为不变；启动次数口径由既有定时任务用例守护）
  await expect.poll(() => calls.length, { timeout: 10_000, message: '到点任务应启动 npm' }).toBeGreaterThanOrEqual(1);
  assert.ok(f.environment.fs.exists(f_RUNS_FILE), '启动应落执行账本');

  // 预期 2（本单新行为）：到期检查次数不超过 10 次——到点分钟之外不再按固定间隔空转
  //（REQ-20261212-004 起触发次数改经 ticks.log 逐次留痕计数：每次到期检查恰写一行，替代撤掉的注入计数壳）
  const fires = f_tickLines(f) - ticksBefore;
  assert.ok(fires <= 10, `拨快一小时的到期检查触发应不超过 10 次（实际 ${fires} 次——调度器仍在固定间隔空转）`);
});
