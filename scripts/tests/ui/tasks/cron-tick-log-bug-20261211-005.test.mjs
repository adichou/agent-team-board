// BUG-20261211-005 定时任务到期检查逐次留痕的黑盒用例（EXPECT-02，开发阶段随实现登记：留痕
// 载体 runtime/cron/ticks.log 与裁剪口径经人工确认——2026-12-12 看板决策 q1/q2/q3：独立 JSON
// 行文件、超过约 1MB 裁剪保留最近约一半、本单不做页面展示）。覆盖判定结果：没有任务到点、
// 启动运行、延后、跳过各留一行，检查自身抛错也留一行（带错误信息）；记录只追加，超限只保留
// 最近约一半完整记录。触发行为不变由既有定时任务用例回归守护（EXPECT-03 护栏，不登记）。
// 真实页面与生产前后端；环境边界只用 litenvi-node（lite-timer 虚拟时钟经 node:module register
// hook 遮蔽注入 scripts/lib/cron-tasks.mjs，与 cron-skip-reason / cron-tick-idle 用例同型装配；
// lite-fs 内存卷承载任务配置、账本与留痕文件；npm 用户命令替身控制运行输出）。
// 到期节奏：ATB_CRON_TICK_MS=5000（缺省 30000）——只影响「无已知到点」的兜底检查节奏；到点
// 判定仍按 cron 下一到点时刻准点调度，不受该旋钮影响。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入：cron-tasks.mjs 的时间绑定改走 lite-timer（本文件不统计触发次数，不包计数壳）。
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_TIMER_SOURCE = import.meta.resolve('litenvi-node/lite-timer.mjs');
const f_timerPrepend = `
import liteTimer from ${JSON.stringify(f_TIMER_SOURCE)};
export const setTimeout = liteTimer.setTimeout;
export const clearTimeout = liteTimer.clearTimeout;
export const setInterval = liteTimer.setInterval;
export const clearInterval = liteTimer.clearInterval;
export const Date = liteTimer.Date;
`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

// 到期节奏加速（服务端每次重排读取的环境旋钮；收尾恢复原值）。
const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '5000';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TICKS_FILE = `${i_BOARD_ROOT}/runtime/cron/ticks.log`;
const f_EPOCH = Date.parse('2026-12-11T10:00:30.000Z'); // 创建任务时刻 10:00:30（所在分钟不回溯触发）

// 私有：给定时刻之后（含所在分钟）的下一个本地时间第 7 分 / 第 17 分。cron 表达式按看板服务
// 所在机器的本地时区解释，期望值同口径推算，不硬编码 UTC 时刻。
function f_nextMinuteSlot(minute, ms) {
  const d = new Date(ms);
  d.setMinutes(minute, 0, 0);
  return d.getTime() > ms ? d.getTime() : d.getTime() + 3_600_000;
}

// 私有：读取留痕文件并逐行解析（缺失或不存在按空数组；行必须是可解析 JSON——由各用例断言）。
function f_tickLines(f) {
  if (!f.environment.fs.exists(f_TICKS_FILE)) return [];
  return f.environment.fs.readTextFile(f_TICKS_FILE).split('\n').filter((line) => line.trim()).map((line) => JSON.parse(line));
}

// 私有：种子项目 package.json 的 lint 与 test:coverage 脚本。BUG-20261214-003 影响修订：
// REQ-20261214-003 起创建接口在落任务前按运行时同口径检测项目脚本配置，缺脚本返回 409 拒绝
// 创建——不启动运行的场景也须先过创建检测；种子口径与 REQ-20261209-001 两段编排同族用例一致。
function f_seedProjectPackage(fs) {
  fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } }));
}

// 私有：npm 用户命令替身——记录每次 argv 并按给定 TAP 立即退出（命令边界替身，不替换调度与
// 执行逻辑）。REQ-20261209-001 两段编排：lint 段即时通过、测试段输出成功 TAP。
function f_setupNpm(fs, calls) {
  f_seedProjectPackage(fs); // REQ-20261209-001 两段编排：启动前检查 lint 与 test:coverage 脚本配置
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') {
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      calls.push([...argv]);
      proc.stdout.write(['TAP version 13', 'ok 1 - a', 'ok 2 - b', '1..2', '# tests 2', '# pass 2', '# fail 0', ''].join('\n'));
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
}

// 私有：经公开接口创建每小时单到点分钟的启用定时任务，返回创建应答。
const f_createTask = (f, minute) =>
  f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: `${minute} * * * *`, enabled: true });

/**
 * 场景：启动运行的到期检查要留一行（EXPECT-02 正常流程「启动运行」），且记录只追加——后续
 * 检查只新增行、不改写既有行；每行都带检查时刻与判定结果，启动行带任务与被判定的触发时刻。
 * 输入：【时钟】lite-timer 从固定纪元 mock（cron-tasks.mjs 的时间绑定经遮蔽注入落到虚拟时钟）；
 *       【页面】打开看板并经公开接口创建 7 * * * * 定时任务（创建时刻 10:00:30，到点分钟为
 *       10:07）；【命令】npm 替身即时成功——推进到 10:07 启动第一次运行，再推进到 11:07 启动
 *       第二次运行。
 * 预期：1. 两次到点各启动一次 npm（触发行为不变）；2. 每次启动的检查各留一行：verdict 为
 *        「启动运行」，taskId / taskName 对应本任务，triggerAt 为对应到点分钟，at 为检查时刻；
 *       3. 第二次读取的留痕文件以第一次读取的全部内容为前缀（只追加）；4. 文件每行都是合法
 *        JSON 且至少带 at 与 verdict。
 * 单号：BUG-20261211-005（EXPECT-02；登记时随实现编写：无留痕文件时「启动检查应留一行」失败）。
 */
test('启动运行的到期检查留一行且记录只追加', async function testTickLogStartedLineAppendOnly(t) {
  // 输入：虚拟时钟纪元固定；npm 替身就位；看板打开并创建每小时第 7 分钟到点的启用任务
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const calls = [];
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], setup({ fs }) { f_setupNpm(fs, calls); } }));
  const created = await f_createTask(f, 7);
  assert.ok(created.status === 200 || created.status === 201, `创建任务接口应成功：${created.status}`);
  const taskId = JSON.parse(f.environment.fs.readTextFile(f_TASKS_FILE)).tasks[0].id;
  const firstDueMs = f_nextMinuteSlot(7, f_EPOCH);

  // 输入：推进到第一个到点分钟（10:07），到点检查启动运行
  await liteTimer.t_advanceMs(firstDueMs - liteTimer.now() + 10_000);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '到点任务应启动 npm' }).toBeGreaterThanOrEqual(1);
  await expect.poll(() => f_tickLines(f).filter((line) => line.verdict === 'started').length, { timeout: 10_000, message: '启动运行的到期检查应留一行' }).toBeGreaterThanOrEqual(1);

  // 预期 2：启动行带任务与被判定的触发时刻、检查时刻
  const before = f.environment.fs.readTextFile(f_TICKS_FILE);
  const firstStarted = f_tickLines(f).filter((line) => line.verdict === 'started').at(-1);
  assert.equal(firstStarted.taskId, taskId, '启动留痕应对应本任务');
  assert.equal(firstStarted.taskName, '夜间全量测试', '启动留痕应带任务名');
  assert.equal(firstStarted.triggerAt, new Date(firstDueMs).toISOString(), '启动留痕的触发时刻应为到点分钟');
  assert.equal(firstStarted.at, new Date(firstDueMs).toISOString(), '启动检查发生在到点分钟内');

  // 输入：推进到第二个到点分钟（11:07），下一次到点检查再次启动
  await liteTimer.t_advanceMs(3_700_000);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '下一个到点分钟应再次启动' }).toBeGreaterThanOrEqual(2);

  // 预期 3：记录只追加——既有行原样保留，新增行只会在后面
  const after = f.environment.fs.readTextFile(f_TICKS_FILE);
  assert.ok(after.startsWith(before), '留痕记录只追加：既有行不得改写');
  const starteds = f_tickLines(f).filter((line) => line.verdict === 'started');
  assert.ok(starteds.length >= 2, `每个到点分钟的启动检查应各留一行（实际 ${starteds.length} 行）`);
  assert.equal(starteds.at(-1).triggerAt, new Date(firstDueMs + 3_600_000).toISOString(), '第二次启动留痕对应下一个到点分钟');

  // 预期 4：每行都是合法 JSON（解析自 f_tickLines）且至少带检查时刻与判定结果
  for (const line of f_tickLines(f)) {
    assert.ok(line.at && !Number.isNaN(Date.parse(line.at)), `每行留痕应带检查时刻（实际：${JSON.stringify(line)}）`);
    assert.ok(String(line.verdict || '').length > 0, `每行留痕应带判定结果（实际：${JSON.stringify(line)}）`);
  }
});

/**
 * 场景：没有任务到点与错过跳过的到期检查各留一行（EXPECT-02 正常流程「没有任务到点」与
 * 「跳过」）。窗口口径与 cron-skip-reason 用例同型：任务配置在触发分钟内不可读（到期判定按
 * 空配置看不到任务），窗口内的兜底检查即「没有任务到点」的检查；恢复配置后的下一次兜底检查
 * 以「触发分钟已过」落跳过判定——服务全程存活（接口前后应答 200）。
 * 输入：【时钟】lite-timer 从固定纪元 mock；【页面】打开看板并经公开接口创建 17 * * * * 任务
 *       （到点分钟 10:17）；【文件】把任务配置写成非法 JSON 横跨 10:17，错过前后接口 200，
 *       过分钟后恢复原配置内容。
 * 预期：1. 窗口内至少一行「没有任务到点」留痕，且其检查时刻落在触发分钟之后（证明窗口内
 *        检查确曾运行）；2. 恢复后的跳过检查留一行：taskId 对应本任务、triggerAt 为错过的
 *        那一分钟、原因保留说明且不断言「服务未运行」（与 EXPECT-01 口径一致）；3. 账本
 *        skipped 与留痕行同源一致（行为不变）。
 * 单号：BUG-20261211-005（EXPECT-02；登记时随实现编写：无留痕文件时窗口留痕断言失败）。
 */
test('没有任务到点与错过跳过的检查各留一行', async function testTickLogNoTaskAndSkippedLines(t) {
  // 输入：虚拟时钟纪元固定；看板打开并创建每小时第 17 分钟到点的启用任务（本场景不启动运行，
  // 无需 npm 替身）
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], setup({ fs }) { f_seedProjectPackage(fs); } }));
  const created = await f_createTask(f, 17);
  assert.ok(created.status === 200 || created.status === 201, `创建任务接口应成功：${created.status}`);
  const configBefore = JSON.parse(f.environment.fs.readTextFile(f_TASKS_FILE));
  const taskId = configBefore.tasks[0].id;
  const triggerMs = f_nextMinuteSlot(17, f_EPOCH);

  // 输入：错过前服务应答正常；随后让任务配置不可读并跨过触发分钟
  const beforeMiss = await f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(beforeMiss.status, 200, '错过触发分钟前服务应答正常');
  f.environment.fs.writeTextFile(f_TASKS_FILE, '{"tasks":'); // 非法 JSON：到期判定按空配置处理
  await liteTimer.t_advanceMs(triggerMs - liteTimer.now() + 200_000); // 10:17 → 10:20:40：配置不可读横跨到点分钟

  // 预期 1：窗口内的兜底检查留「没有任务到点」一行，检查时刻落在触发分钟之后（窗口内检查确曾运行）
  const afterMiss = await f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(afterMiss.status, 200, '错过触发分钟后服务仍在应答（服务全程运行）');
  const windowLines = f_tickLines(f).filter((line) => line.verdict === 'no-task');
  assert.ok(windowLines.length >= 1, `配置不可读窗口内的到期检查应留「没有任务到点」记录（实际 ${windowLines.length} 行）`);
  assert.ok(windowLines.some((line) => line.at >= new Date(triggerMs).toISOString()), '窗口留痕的检查时刻应落在触发分钟之后');

  // 输入：恢复原配置内容，兜底检查补判定错过的那一分钟
  f.environment.fs.writeTextFile(f_TASKS_FILE, JSON.stringify(configBefore));
  await liteTimer.t_advanceMs(10_000);
  await expect.poll(() => (JSON.parse(f.environment.fs.readTextFile(f_RUNS_FILE)).skipped || []).length, { timeout: 10_000, message: '错过触发分钟应落跳过留痕' }).toBeGreaterThanOrEqual(1);

  // 预期 2：跳过检查留一行——对应本任务、触发时刻为错过的那一分钟、原因不断言「服务未运行」
  await expect.poll(() => f_tickLines(f).filter((line) => line.verdict === 'skipped').length, { timeout: 10_000, message: '跳过判定应留一行' }).toBeGreaterThanOrEqual(1);
  const skipLine = f_tickLines(f).filter((line) => line.verdict === 'skipped').at(-1);
  assert.equal(skipLine.taskId, taskId, '跳过留痕应对应本任务');
  assert.equal(skipLine.triggerAt, new Date(triggerMs).toISOString(), '跳过留痕的触发时刻应为错过的那一分钟');
  assert.ok(String(skipLine.reason || '').length > 0, '跳过留痕应保留原因说明');
  assert.ok(!String(skipLine.reason).includes('服务未运行'), `服务运行中错过的留痕原因不应断言「服务未运行」（实际：${skipLine.reason}）`);

  // 预期 3（行为不变）：账本 skipped 留痕与留痕行同源一致
  const ledger = JSON.parse(f.environment.fs.readTextFile(f_RUNS_FILE));
  const skipEntry = ledger.skipped.at(-1);
  assert.equal(skipEntry.taskId, skipLine.taskId, '账本跳过留痕与检查留痕对应同一任务');
  assert.equal(skipEntry.reason, skipLine.reason, '账本跳过原因与检查留痕一致');
});

/**
 * 场景：有阻塞来源时到点检查延后并留一行（EXPECT-02 正常流程「延后」）。阻塞经内存卷预置一条
 * 在途的 AI 分析运行记录（f_findCronBlocker 的第 1 优先级检查），到点判定按既有口径延后并写
 * 账本 deferrals；留痕行应带任务、触发时刻、延后原因与下次尝试时刻（按小时顺延）。
 * 输入：【时钟】lite-timer 从固定纪元 mock；【页面】打开看板、预置在途分析运行、经公开接口
 *       创建 7 * * * * 任务（到点分钟 10:07）；推进到 10:07 后。
 * 预期：1. 延后检查留一行：taskId 对应本任务、triggerAt 为到点分钟、原因写明在途来源、
 *        nextAttemptAt 为顺延一小时后的时刻；2. 行为不变：账本 deferrals 落同因留痕，任务
 *        pendingRetry.nextAttemptAt 同步顺延。
 * 单号：BUG-20261211-005（EXPECT-02；登记时随实现编写：无留痕文件时延后留痕断言失败）。
 */
test('延后判定留一行并带下次尝试时刻', async function testTickLogDeferredLine(t) {
  // 输入：虚拟时钟纪元固定；看板打开、预置一条在途的 AI 分析运行（阻塞来源）、创建到点任务
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], setup({ fs }) {
    f_seedProjectPackage(fs); // BUG-20261214-003 影响修订：创建检测要求项目预置 lint 与 test:coverage 脚本
    fs.writeTextFile(`${i_BOARD_ROOT}/runtime/refine/runs/run-20261008-120000-0202/run.json`, JSON.stringify({ runId: 'run-20261008-120000-0202', itemId: 'REQ-20261008-001', phase: 'claimed', executor: 'zcode-dev-batch' }));
  } }));
  const created = await f_createTask(f, 7);
  assert.ok(created.status === 200 || created.status === 201, `创建任务接口应成功：${created.status}`);
  const taskId = JSON.parse(f.environment.fs.readTextFile(f_TASKS_FILE)).tasks[0].id;
  const firstDueMs = f_nextMinuteSlot(7, f_EPOCH);

  // 输入：推进到到点分钟之后（10:07:10）
  await liteTimer.t_advanceMs(firstDueMs - liteTimer.now() + 10_000);

  // 预期 1：延后检查留一行，带任务、触发时刻、在途原因与下次尝试时刻（按小时顺延）
  await expect.poll(() => f_tickLines(f).filter((line) => line.verdict === 'deferred').length, { timeout: 10_000, message: '延后判定应留一行' }).toBeGreaterThanOrEqual(1);
  const deferLine = f_tickLines(f).filter((line) => line.verdict === 'deferred').at(-1);
  assert.equal(deferLine.taskId, taskId, '延后留痕应对应本任务');
  assert.equal(deferLine.triggerAt, new Date(firstDueMs).toISOString(), '延后留痕的触发时刻应为到点分钟');
  assert.ok(String(deferLine.reason || '').includes('运行在途'), `延后原因应写明在途来源（实际：${deferLine.reason}）`);
  assert.equal(deferLine.nextAttemptAt, new Date(firstDueMs + 3_600_000).toISOString(), '延后留痕应带下次尝试时刻（顺延一小时）');

  // 预期 2（行为不变）：账本延后留痕同因、任务待重试时刻同步顺延
  await expect.poll(() => {
    try { return (JSON.parse(f.environment.fs.readTextFile(f_RUNS_FILE)).deferrals || []).length; } catch { return 0; }
  }, { timeout: 10_000, message: '账本应落延后留痕' }).toBeGreaterThanOrEqual(1);
  const ledger = JSON.parse(f.environment.fs.readTextFile(f_RUNS_FILE));
  assert.equal(ledger.deferrals.at(-1).reason, deferLine.reason, '账本延后原因与检查留痕一致');
  const taskAfter = JSON.parse(f.environment.fs.readTextFile(f_TASKS_FILE)).tasks[0];
  assert.equal(taskAfter.pendingRetry?.nextAttemptAt, deferLine.nextAttemptAt, '任务待重试时刻与延后留痕一致');
});

/**
 * 场景：到期检查自身抛错也要留一行（EXPECT-02 异常边界）。经文件边界注入「执行账本路径被目录
 * 占用」（内存卷与真实 rename(2) 同口径：文件落到既有目录 EISDIR）——到点启动路径里任务已处理
 * 下标先落盘、随后启动写账本必失败，检查抛错；错误留痕不受影响（写的是独立留痕文件），且
 * 已处理下标已推进，下一到点分钟照常重排，循环继续检查、继续留痕，服务不受影响。
 * 输入：【时钟】lite-timer 从固定纪元 mock；【页面】打开看板并创建 7 * * * * 任务；【文件】
 *       创建后把 runtime/cron/runs.json 预置为目录；推进到 10:07 与 11:07 之后。
 * 预期：1. 到点检查各留一行「error」且带非空错误信息，不因出错就没有记录；2. 启动未成功
 *        （无 started 留痕）；3. 注入后服务仍应答 200；4. 第二个到点分钟再次留错误行（循环
 *        未因抛错停摆）。
 * 单号：BUG-20261211-005（EXPECT-02；登记时随实现编写：无留痕文件时错误留痕断言失败）。
 */
test('检查自身抛错也留一行且循环继续', async function testTickLogErrorLine(t) {
  // 输入：虚拟时钟纪元固定；看板打开并创建到点任务；随后把账本路径预置为目录（写账本必失败）
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], setup({ fs }) { f_seedProjectPackage(fs); } }));
  const created = await f_createTask(f, 7);
  assert.ok(created.status === 200 || created.status === 201, `创建任务接口应成功：${created.status}`);
  const firstDueMs = f_nextMinuteSlot(7, f_EPOCH);
  liteFs.mkdirSync(f_RUNS_FILE, { recursive: true }); // 注入：runs.json 被目录占用（rename 落目录 EISDIR）

  // 输入：推进到第一个到点分钟之后（10:07:10）
  await liteTimer.t_advanceMs(firstDueMs - liteTimer.now() + 10_000);

  // 预期 1：抛错的检查留一行 error 且带非空错误信息；预期 2：启动未成功（无 started 行）
  await expect.poll(() => f_tickLines(f).filter((line) => line.verdict === 'error').length, { timeout: 10_000, message: '抛错的到期检查应留一行错误记录' }).toBeGreaterThanOrEqual(1);
  const errorLine = f_tickLines(f).filter((line) => line.verdict === 'error').at(-1);
  assert.ok(String(errorLine.error || '').length > 0, `错误留痕应带错误信息（实际：${JSON.stringify(errorLine)}）`);
  assert.ok(!f_tickLines(f).some((line) => line.verdict === 'started'), '账本写失败的检查不应留启动记录');

  // 预期 3：注入后服务仍应答正常
  const alive = await f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  assert.equal(alive.status, 200, '检查抛错后服务仍应答正常');

  // 预期 4：下一到点分钟（11:07）循环继续检查、再次留错误行——出错不停摆、每次都有记录
  await liteTimer.t_advanceMs(3_600_000);
  await expect.poll(() => f_tickLines(f).filter((line) => line.verdict === 'error').length, { timeout: 10_000, message: '下一到点分钟应继续检查并留痕' }).toBeGreaterThanOrEqual(2);
});

/**
 * 场景：留痕文件超过约 1MB 时裁剪、保留最近约一半完整记录（人工确认口径 q2）。历史留痕经
 * 内存卷预置约 1.2MB（40 行 × 约 30KB，行本身是合法留痕记录），到点检查追加新行后触发裁剪；
 * 保留内容须仍能回答「最后一次检查是什么时候」（新行在）与近期触发的判定（最近的历史行在），
 * 同时触发行为不变（EXPECT-03）：裁剪不拖慢到点检查，任务照常启动。
 * 输入：【时钟】lite-timer 从固定纪元 mock；【页面】打开看板、预置超限留痕文件、创建 7 * * * *
 *       任务；【命令】npm 替身即时成功；推进到 10:07 之后。
 * 预期：1. 到点任务照常启动（留痕写入不拖慢检查）；2. 裁剪后文件低于约 1MB，最旧的历史行
 *        已被裁去、最近的历史行保留、新留痕行在，总行数约为原来的一半。
 * 单号：BUG-20261211-005（EXPECT-02；登记时随实现编写：无裁剪时文件仍超限断言失败）。
 */
test('留痕文件超限裁剪保留最近约一半', async function testTickLogTrimKeepsRecentHalf(t) {
  // 输入：虚拟时钟纪元固定；预置约 1.2MB 历史留痕（40 行 × 约 30KB）；npm 替身就位；创建到点任务
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const calls = [];
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1)], setup({ fs }) {
    f_setupNpm(fs, calls);
    const pad = 'x'.repeat(30_000); // 每行约 30KB（ASCII 1 字符 = 1 字节）：40 行约 1.2MB，超限但裁半后不再触限
    const lines = [];
    for (let i = 0; i < 40; i += 1) lines.push(JSON.stringify({ at: new Date(f_EPOCH - 3_600_000 + i * 1_000).toISOString(), verdict: 'no-task', seq: i, pad }));
    fs.writeTextFile(f_TICKS_FILE, lines.join('\n') + '\n');
  } }));
  const created = await f_createTask(f, 7);
  assert.ok(created.status === 200 || created.status === 201, `创建任务接口应成功：${created.status}`);
  assert.ok(f.environment.fs.exists(f_TICKS_FILE), '预置留痕文件应在场');
  assert.ok(f.environment.fs.readTextFile(f_TICKS_FILE).length > 1_000_000, '预置留痕应已超过约 1MB 上限');
  const firstDueMs = f_nextMinuteSlot(7, f_EPOCH);

  // 输入：推进到到点分钟之后（10:07:10）——追加新行触发裁剪
  await liteTimer.t_advanceMs(firstDueMs - liteTimer.now() + 10_000);

  // 预期 1（EXPECT-03）：到点任务照常启动——留痕写入没有拖慢到点检查
  await expect.poll(() => calls.length, { timeout: 10_000, message: '到点任务应照常启动 npm' }).toBeGreaterThanOrEqual(1);
  await expect.poll(() => f_tickLines(f).filter((line) => line.verdict === 'started').length, { timeout: 10_000, message: '启动检查应留一行' }).toBeGreaterThanOrEqual(1);

  // 预期 2：裁剪保留最近约一半完整记录——新行在、最近历史行在、最旧历史行被裁、文件低于上限
  const text = f.environment.fs.readTextFile(f_TICKS_FILE);
  const lines = f_tickLines(f);
  assert.ok(text.length <= 1_000_000, `裁剪后文件应低于约 1MB（实际 ${text.length} 字节）`);
  const seqs = lines.map((line) => line.seq).filter((seq) => seq !== undefined);
  assert.ok(!seqs.includes(0), '最旧的历史行应被裁去');
  assert.ok(seqs.includes(39), '最近的历史行应保留（可查近期判定）');
  assert.ok(lines.length >= 20 && lines.length <= 24, `裁剪后应只保留最近约一半（实际 ${lines.length} 行）`);
  const startedRow = lines.find((line) => line.verdict === 'started');
  assert.ok(startedRow, '留痕应保留本次启动检查行（可查近期触发的判定）');
  assert.equal(startedRow.at, new Date(firstDueMs).toISOString(), '启动行对应本次到点分钟（可查最后一次检查时刻）');
});
