// BUG-20261212-008 延后合回补做完成后，服务端补做兜底定时器不再按固定节奏空转的黑盒用例
//（分析阶段登记红灯）。独立成文件的原因：补做定时器的句柄按项目登记在调度模块的模块级表里，
// 同一进程里先跑过的用例解绑时钟后句柄仍留在表内，后跑的用例不会再拉起定时器，计数会失真；
// node --test 每个文件独立进程，单放一个文件才能观测到定时器的真实节奏。
// 真实页面与生产前后端，环境边界使用 litenvi-node（lite 链）：npm 用户命令替身控制 npm test 的
// 输出/退出码（命令边界，不替换调度与执行逻辑）；cron-tasks.mjs 的时间绑定显式从
// litenvi-node/lite-timer.mjs 导入（REQ-20261212-004 起取代注入遮蔽，与 cron-tick-idle 用例
// 同一装配）；补做定时器的节奏观测改走两条公开通道——到期检查次数经 ticks.log 逐次留痕计数
//（每次到期检查恰写一行），补做定时器停表经 liteTimer.t_pendingCount() 只读查询未触发定时器
// 总数：停表后虚拟时钟上应只剩三个与补做无关的已知常驻句柄（2026-12-17 实测上界 3，
// REQ-20261212-004 分析修订——见预期 3 内的逐个来源），不应多出补做循环的自排句柄；
// 兜底节奏沿用原生环境旋钮 ATB_CRON_TICK_MS=100（缺省 30000）。
// 红灯背景：REQ-20261211-009 新增的补做定时器按兜底节奏固定间隔自排，补做完成、已没有待补做
// 事项时也不停，生产环境每 30 秒空转一次。人工已确认口径：没有待补做事项时不安排兜底定时器，
// 有待补做事项时再按兜底节奏调度。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 兜底节奏加速：服务端原生环境旋钮（创建期读取）；收尾恢复原值。
const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TICKS_FILE = `${i_BOARD_ROOT}/runtime/cron/ticks.log`;

// 私有：读到期检查留痕行数（文件缺失按 0——首次检查前还没有留痕）；每次到期检查恰写一行，
// 行数即检查次数（BUG-20261211-005 留痕口径）。
const f_tickLines = (f) => {
  try { return f.environment.fs.readTextFile(f_TICKS_FILE).split('\n').filter(Boolean).length; } catch { return 0; }
};
const f_EPOCH = Date.parse('2026-11-25T10:00:30.000Z'); // 打开看板时刻 10:00:30；7 * * * * 在拨快窗口内的到点分钟为 10:07
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', '1..2', '# tests 2', '# pass 2', '# fail 0', ''].join('\n');
const f_DEFERRED_ITEM = 'REQ-20261001-009';
// 手工开发收口被延后的运行记录（runtime/dispatch/runs/manual-<单号>/run.json）。不播种工作区记录：
// 补做按「残留标记直接清除」通路清掉标记，合回本身不是本例的被测对象。
const f_DEFERRED_RUN_FILE = `${i_BOARD_ROOT}/runtime/dispatch/runs/manual-${f_DEFERRED_ITEM}/run.json`;
const f_DEFERRED_RUN = JSON.stringify({
  runId: `manual-${f_DEFERRED_ITEM}`,
  itemId: f_DEFERRED_ITEM,
  executor: 'manual',
  phase: 'reported',
  mergeBackDeferred: { at: '2026-11-25T09:00:00.000Z', cronRunId: null, reason: '定时测试运行中，合回延后' },
});

// npm 用户命令替身：记录每次 argv 并立即正常退出（命令边界替身，不替换调度逻辑）；两段编排所需的
// lint 与 test:coverage 脚本种子一并补齐。
function f_setupNpm(fs, calls) {
  fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } }));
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

/**
 * 场景：延后合回被补做、没有待补做事项之后，服务端的补做兜底定时器不再按固定节奏空转。
 * 输入：【时钟】lite-timer 从固定纪元起 mock；【文件】一条带延后标记的手工开发运行记录；【页面】
 *       打开看板并经公开接口创建 7 * * * * 定时任务；推进 5 秒让补做发生，等标记清除后记录
 *       到期检查留痕基线，再 t_advanceMs 拨快一小时。
 * 预期：标记被清除（补做已发生）；此后一小时里到期检查留痕不超过 10 行——只有到期检查在 10:07
 *       到点，补做定时器因为没有待补做事项不再每 100 毫秒空转一次；到点任务照常启动；窗口落定后
 *       虚拟时钟上只剩三个已知常驻句柄、不残留补做循环的自排定时器（t_pendingCount 只读查询，
 *       上界 3 的实测依据见预期 3 内说明）。
 * 单号：BUG-20261212-008（登记时红灯：补做完成后补做定时器仍按兜底节奏自排，一小时触发约 36000 次）。
 */
test('延后合回补做完成后补做定时器不再按固定节奏空转', async function testIdleCatchUpLoopStopsWhenNothingDeferred(t) {
  // 输入：虚拟时钟纪元固定；npm 替身与延后标记就位；看板打开并创建每小时单到点分钟任务
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const calls = [];
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], setup({ fs }) {
    f_setupNpm(fs, calls);
    fs.writeTextFile(f_DEFERRED_RUN_FILE, f_DEFERRED_RUN);
  } }));
  const created = await f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '7 * * * *', enabled: true });
  assert.ok(created.status === 200 || created.status === 201, `创建任务接口应成功：${created.status}`);
  assert.equal(f.environment.fs.exists(f_DEFERRED_RUN_FILE), true, '基线：带延后标记的手工开发运行记录应已播种');

  // 输入：推进 5 秒（兜底节奏 100 毫秒，共 50 次检查机会），让延后的合回被补做
  await liteTimer.t_advanceMs(5_000);
  // 预期 1：延后标记被清除（补做已发生；没有工作区记录时按残留标记直接清除）
  await expect.poll(() => {
    try { return JSON.parse(f.environment.fs.readTextFile(f_DEFERRED_RUN_FILE)).mergeBackDeferred === null; } catch { return false; }
  }, { timeout: 15_000, message: '延后合回标记应被补做清除' }).toBe(true);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_DEFERRED_RUN_FILE)).mergeBackDeferred, null, '补做后延后合回标记应已清除');

  // 输入：没有待补做事项后记录留痕基线，虚拟时钟拨快一小时
  const ticksBefore = f_tickLines(f);
  await liteTimer.t_advanceMs(3_600_000);

  // 预期 2：到点检查照常启动到点任务
  await expect.poll(() => calls.length, { timeout: 10_000, message: '到点任务应启动 npm' }).toBeGreaterThanOrEqual(1);
  assert.ok(f.environment.fs.exists(f_RUNS_FILE), '启动应落执行账本');

  // 预期 3（本单新行为）：补做定时器不再自排——一小时里只有到期检查触发（ticks.log 留痕不超过
  // 10 行；REQ-20261212-004 起检查计数经逐次留痕，替代撤掉的注入计数壳），且窗口落定后虚拟时钟
  // 上只剩三个与补做无关的已知常驻句柄（t_pendingCount 只读查询）。上界 3 是 2026-12-17 的实测
  // 值（REQ-20261212-004 分析修订，替代估算的 ≤2）：同一用例不播种延后标记的对照运行停表后同样
  // 稳定剩 3，且再推进 24 小时计数不变——逐个来源为：
  // ① perf-log 阻塞心跳：server.mjs 启动顶层 i_startPerfBlockWatch() 的 1 秒 setInterval，常驻
  //   不清除，服务存活期间恒占 1 个；
  // ② 派发执行器周期取单循环：server.mjs 启动恢复核对 f_schedulerFor(p) 对已初始化项目建即
  //   s.start()，scheduler.mjs loop() 按 ATB_TICK_MS（缺省 4 秒）自排 setTimeout，本例 1 个项目
  //   恒占 1 个；
  // ③ cron 到期检查自排句柄：本例创建的 7 * * * * 任务经 i_ensureCronLoop 按「下一个可能到点
  //   时刻」自排 setTimeout（10:07 触发后重排到 11:07），恒占 1 个。
  // 三者都与补做无关；补做循环若仍按兜底节奏自排，停表后计数会涨到 4 及以上，本断言即红。
  const fires = f_tickLines(f) - ticksBefore;
  assert.ok(fires <= 10, `没有待补做事项后补做定时器不应再按兜底节奏空转（一小时到期检查应不超过 10 次，实际 ${fires} 次）`);
  const pending = liteTimer.t_pendingCount();
  assert.ok(pending <= 3, `补做定时器停表后虚拟时钟上应只剩三个已知常驻句柄（阻塞心跳、派发取单循环、到期检查自排），不应再有补做循环的自排定时器（实际待触发 ${pending} 个）`);
});
