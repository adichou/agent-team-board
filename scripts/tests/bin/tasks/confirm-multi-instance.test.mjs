import assert from 'node:assert/strict';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_CONFIRM_ID, i_confirmRecord, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';

async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}
// ---------- BUG-20261027-002 冲突路径归属探测（确认并继续触发的同条目互斥，页面链路） ----------
// 历史现场：confirms-verify.mjs#continueCommitsAndResolves（已退役）在旧 VM 环境因
// process.kill / spawnSync ps 未声明被环境收口判失败；lite 链页面链路已把两类探测安全承接
//（进程替身信号 0 仅查内存登记表、ps 经 mgr 命令系统可声明可观测）。以下用例补齐冲突路径
// 的三种归属判定（存活互斥 / 退出恢复 / 复用恢复）与 legacy 零探测形态，全部页面驱动，
// 不向真实进程发信号、不启动真实服务进程。
// REQ-20261110-002 起确认闭环直连 node --test <本单涉及用例>（不再 npm test 全量）：依赖
//「测试运行中」窗口的用例改为 npm / node 双命令替身共用同一闸门或计数，并播种本单涉及
// 测试文件（候选 untracked 或 git 含单号提交），保证两阶段实现下窗口都成立。
const f_npmOk = {
  i_runSync: () => ({ status: 0, stdout: 'ok\n', stderr: '' }),
  i_run(_argv, _ctx, child) { child.emit('exit', 0, null); child.emit('close', 0, null); },
};
// REQ-20261110-002 起确认闭环直连 node --test <本单涉及用例>（不再 npm test 全量）：确认路径
// 用例的候选加入本单测试文件（untracked，补交后自然并入涉及集）；核验路径用例（候选须清零）
// 在 setup 经 git 以含单号消息提交涉及文件入库。npm 侧沿用用户命令替身（挂闸门/计数）；node
// 侧用命令行为钩子（t_onRun）只拦截 --test 调用且挂/摘写在测试函数体内——不能用
// t_defineUserCommand 整名遮蔽 node：本文件用例要 spawn node 起第二服务实例（serve），整名
// 遮蔽会拦死实例启动；而钩子的回落路径会聚合输出（serve 的流式 stdout 提示等不到），故第二
// 实例 spawn 前须先摘钩子（t_onRun(null)），其后如需下一轮测试拦截再挂回。两阶段实现下
//「测试运行中」窗口都成立。
const f_SCOPED_TEST = 'scripts/tests/mock-scoped.test.mjs';
const f_seedScopedDirty = (fs) => {
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_SCOPED_TEST}`, "import { test } from 'node:test';\ntest('涉及用例', () => {});\n");
};
// node --test 拦截钩子的统一 handler 形态：非 --test 的 node 调用返回 undefined 落回内置虚拟
// node；--test 调用交调用方 handler（返回结果对象或经 Promise 的闸门回包）。
const f_nodeTestHook = (handler) => (call) => {
  if (!call.argv.includes('--test')) return undefined;
  return Promise.resolve().then(() => handler(call));
};
function f_commitScopedTest(env) {
  env.fs.writeTextFile(`${i_PROJECT_ROOT}/${f_SCOPED_TEST}`, "import { test } from 'node:test';\ntest('涉及用例（收口提交版）', () => {});\n");
  const added = env.git.i_run(['add', '--', f_SCOPED_TEST]);
  assert.equal(added.status, 0, `播种涉及用例提交失败（add）：${added.stderr || added.stdout}`);
  const committed = env.git.i_run(['commit', '-m', `test: 涉及用例 ${i_CONFIRM_ID}`]);
  assert.equal(committed.status, 0, `播种涉及用例提交失败（commit）：${committed.stderr || committed.stdout}`);
}
// 与 probeProcessStartTime 的本地时区解析配对：播种 ownerStartedAt = 本地 2020-01-01 午夜的
// UTC ISO，ps 哨兵回包 = 同一时刻的 lstart 字面量——同机同语境内两值恒等（|diff|=0 ≤ 5s 容差），
// 不依赖具体时区；换成其他哨兵即判定不匹配。
const f_SENTINEL_LSTART = 'Wed Jan  1 00:00:00 2020';
const f_sentinelStartedAt = () => new Date(2020, 0, 1, 0, 0, 0).toISOString();
const f_psCalls = (f) => liteChildProcess.t_calls().filter(c => c.command === 'ps');
const f_seedRunningTask = (fs, owner) => {
  i_seedDevelopConfirm(fs);
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`, JSON.stringify({ version: 1, tasks: {
    [i_CONFIRM_ID]: { itemId: i_CONFIRM_ID, taskId: 'seeded-owner-task', action: 'continue', status: 'running',
      stage: 'test', startedAt: '2026-11-01T00:00:00.000Z', updatedAt: '2026-11-01T00:00:00.000Z',
      timeoutMs: 3_600_000, ...owner, by: 'board', result: null },
  } }));
};

/**
 * 场景：归属实例存活且启动时间匹配时，确认并继续被服务端互斥拒绝（409），任务原样保留。
 * 输入：【文件】running 任务归属 = 页面链路服务实例自身身份（page fetch /api/health 取
 * zone 世界 pid，同历史现场 4242=服务自身 pid 的形态）+ 启动时间哨兵；【命令】ps 声明为同一
 * 哨兵（时间匹配分支）；【界面】点「确认并继续」。
 * 预期：409 页面提示可重试、播种任务原样（taskId/status 不变）、记录 waiting、无中断事件；
 * ps 探测入观测账本且参数为 ['-p', pid, '-o', 'lstart=']（时间匹配分支在声明世界执行）。
 * 单号：BUG-20261027-002（来源 confirms-verify.mjs#continueCommitsAndResolves 409 互斥段）。
 */
test('归属实例存活且时间匹配时确认并继续被互斥拒绝', async function test_归属实例存活且时间匹配时确认并继续被互斥拒绝(t) {
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    seed(fs) { f_seedRunningTask(fs, { ownerPid: 4242, ownerStartedAt: f_sentinelStartedAt() }); },
    setup() { mgr.t_defineUserCommand('ps', { i_runSync: () => ({ status: 0, stdout: `${f_SENTINEL_LSTART}\n`, stderr: '' }) }); },
  });
  // 输入：取页面链路服务实例自身身份（zone 世界 pid + startedAt），覆写播种任务归属为同源值
  const health = await f.page.evaluate(async () => { const r = await fetch('/api/health'); return await r.json(); });
  const tasksFile = `${i_BOARD_ROOT}/runtime/confirms/tasks.json`;
  const ledger = JSON.parse(f.environment.fs.readTextFile(tasksFile));
  ledger.tasks[i_CONFIRM_ID].ownerPid = health.pid;
  f.environment.fs.writeTextFile(tasksFile, JSON.stringify(ledger));
  // 输入：确认并继续（REQ-20261208-005 决定一：真实用户无法点击禁用按钮——页面防线用禁用态
  // 断言验证；服务端 409 互斥防线经页面同源的 Playwright 请求通道直连真实服务端验证，
  // 与浏览器同一 socket 与同一服务端上下文，接口请求照常入观测账本）
  await expect(f.page.locator('#confirmContinueBtn'), '页面互斥：播种 running 任务后确认按钮应禁用').toBeDisabled();
  const origin = new URL(f.page.url()).origin;
  const rejected = await f.page.request.post(`${origin}/api/confirms/${i_CONFIRM_ID}/continue`, { data: {} });
  const rejectedBody = await rejected.json().catch(() => null);
  // 预期 1：服务端互斥 409 且文案说明任务运行中，记录保持 waiting
  assert.equal(rejected.status(), 409, `归属存活时确认并继续应被互斥拒绝（实际 ${rejected.status()}：${JSON.stringify(rejectedBody)}）`);
  assert.match(String(rejectedBody?.error || ''), /确认任务运行中|运行中/, `互斥拒绝文案应说明任务运行中：${JSON.stringify(rejectedBody)}`);
  assert.equal(i_confirmRecord(f).state, 'waiting', '互斥拒绝不得改变记录状态');
  // 预期 2：播种任务原样保留（taskId/status 不变，无恢复中断）
  const taskAfter = JSON.parse(f.environment.fs.readTextFile(tasksFile)).tasks[i_CONFIRM_ID];
  assert.equal(taskAfter.taskId, 'seeded-owner-task', '存活归属的任务不得被恢复中断');
  assert.equal(taskAfter.status, 'running', '存活归属的任务保持运行');
  assert.ok(!(i_confirmRecord(f).events || []).some(e => e.kind === 'task-interrupted'), '存活归属不得留下中断事件');
  // 预期 3：ps 探测在声明世界执行并入观测账本（参数为启动时间探测形态）
  const calls = f_psCalls(f);
  assert.equal(calls.length, 1, `启动时间探测应恰一次且经命令系统（实际账本：${JSON.stringify(liteChildProcess.t_calls().map(c => c.command))}）`);
  assert.deepEqual(calls[0].args, ['-p', String(health.pid), '-o', 'lstart='], '探测参数应为 ps -p <pid> -o lstart=');
});

/**
 * 场景：归属实例存活但启动时间探测不可用（ps 未声明）时，按生产口径退化为存在性判定，
 * 仍保持互斥拒绝（宁可漏恢复，不误伤存活实例）。
 * 输入：【文件】running 任务归属 = 页面链路服务实例自身 pid；【命令】不声明 ps（派发按
 * ENOENT 失败）；【界面】点「确认并继续」。
 * 预期：409 拒绝、任务原样、无中断事件；未声明的 ps 调用仍入观测账本（未声明调用可被发现）。
 * 单号：BUG-20261027-002。
 */
test('归属实例存活但探测不可用时退化为存在性判定保持互斥', async function test_归属实例存活但探测不可用时退化为存在性判定保持互斥(t) {
  // 输入：【文件】running 任务归属 = 页面链路服务实例自身 pid；【命令】不声明 ps（派发按  ENOENT 失败）；【界面】点「确认并继续」。
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    seed(fs) { f_seedRunningTask(fs, { ownerPid: 4242, ownerStartedAt: f_sentinelStartedAt() }); },
    setup() { mgr.t_defineUserCommand('npm', f_npmOk); }, // 不声明 ps
  });
  const health = await f.page.evaluate(async () => { const r = await fetch('/api/health'); return await r.json(); });
  const tasksFile = `${i_BOARD_ROOT}/runtime/confirms/tasks.json`;
  const ledger = JSON.parse(f.environment.fs.readTextFile(tasksFile));
  ledger.tasks[i_CONFIRM_ID].ownerPid = health.pid;
  f.environment.fs.writeTextFile(tasksFile, JSON.stringify(ledger));
  // 输入：确认并继续（REQ-20261208-005 决定一：页面防线用禁用态断言，服务端 409 防线经页面同源请求通道直连验证）
  await expect(f.page.locator('#confirmContinueBtn'), '页面互斥：running 任务在场时确认按钮应禁用').toBeDisabled();
  const origin = new URL(f.page.url()).origin;
  const rejected = await f.page.request.post(`${origin}/api/confirms/${i_CONFIRM_ID}/continue`, { data: {} });
  const rejectedBody = await rejected.json().catch(() => null);
  // 预期 1：探测不可用退化为存在性判定（pid 在登记表）→ 保持互斥 409
  assert.equal(rejected.status(), 409, `探测不可用时确认并继续应保持互斥拒绝（实际 ${rejected.status()}：${JSON.stringify(rejectedBody)}）`);
  assert.match(String(rejectedBody?.error || ''), /确认任务运行中|运行中/, `互斥拒绝文案应说明任务运行中：${JSON.stringify(rejectedBody)}`);
  assert.equal(i_confirmRecord(f).state, 'waiting', '退化存在性判定仍应保持互斥');
  const taskAfter = JSON.parse(f.environment.fs.readTextFile(tasksFile)).tasks[i_CONFIRM_ID];
  assert.equal(taskAfter.taskId, 'seeded-owner-task', '探测不可用不得误伤存活实例的任务');
  // 预期 2：未声明的 ps 调用仍入账（未声明调用可被发现，不静默穿透）
  assert.equal(f_psCalls(f).length, 1, '未声明的 ps 探测应留调用账目（派发失败也在列）');
});

/**
 * 场景：归属实例已退出时，确认并继续先恢复落账（中断留痕）再接受新任务，补交、测试与
 * resolved 闭环照常完成——历史 continueCommitsAndResolves 迁移场景的冲突路径闭环。
 * 输入：【文件】running 任务归属 = 已 SIGKILL 退出的虚拟子进程 pid；【命令】ps 声明为匹配
 * 哨兵（存在性判定先行：已退出时时间不咨询）+ npm 即过；【界面】点「确认并继续」。
 * 预期：恢复中断事件落记录、新任务完成（result.ok）且补交提交入 Git 账本、记录 resolved；
 * ps 零调用（存在性已判死，不再探测启动时间）。
 * 单号：BUG-20261027-002（来源 confirms-verify.mjs#continueCommitsAndResolves 闭环段）。
 */
test('归属实例已退出时确认并继续先恢复再接受并完成闭环', async function test_归属实例已退出时确认并继续先恢复再接受并完成闭环(t) {
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  let exited;
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    seed(fs) {
      exited = liteChildProcess.spawn('node', ['-e', 'setInterval(() => {}, 1000)']);
      exited.kill('SIGKILL'); // 立即退出：登记表除名（close 随微任务回放，早于面板就绪后的覆写）
      f_seedRunningTask(fs, { ownerPid: 4242, ownerStartedAt: f_sentinelStartedAt() });
    },
    setup() {
      mgr.t_defineUserCommand('ps', { i_runSync: () => ({ status: 0, stdout: `${f_SENTINEL_LSTART}\n`, stderr: '' }) });
      mgr.t_defineUserCommand('npm', f_npmOk);
    },
  });
  // 输入：面板就绪后把任务归属覆写为已退出子进程 pid（SIGKILL 已在播种时发出，close 随微任务
  // 回放、登记表除名早于面板就绪；不可对已死子进程补挂 waitForClose——事件已发射将永久等待）
  const tasksFile = `${i_BOARD_ROOT}/runtime/confirms/tasks.json`;
  const seeded = JSON.parse(f.environment.fs.readTextFile(tasksFile));
  seeded.tasks[i_CONFIRM_ID].ownerPid = exited.pid;
  f.environment.fs.writeTextFile(tasksFile, JSON.stringify(seeded));
  // 输入：确认并继续（REQ-20261208-005 决定一：页面防线用禁用态断言，恢复中断 + 新任务闭环的
  // 服务端防线经页面同源请求通道直连触发——服务端处理与异步闭环照常真实执行）
  await expect(f.page.locator('#confirmContinueBtn'), '页面互斥：running 任务在场时确认按钮应禁用').toBeDisabled();
  const origin = new URL(f.page.url()).origin;
  const confirmBefore = i_confirmRecord(f);
  const accepted = await f.page.request.post(`${origin}/api/confirms/${i_CONFIRM_ID}/continue`, { data: { fingerprint: confirmBefore.fingerprint, note: '' } });
  const acceptedBody = await accepted.json().catch(() => null);
  assert.equal(accepted.status(), 200, `归属已退出时确认并继续应被接受（实际 ${accepted.status()}：${JSON.stringify(acceptedBody)}）`);
  assert.equal(acceptedBody?.accepted, true, '恢复接管应返回 accepted（新任务异步执行）');
  // 预期 1：恢复中断事件落确认记录，新任务接受并完成（测试真实执行）
  await expect.poll(() => (i_confirmRecord(f).events || []).some(e => e.kind === 'task-interrupted'), { timeout: 15_000 , message: "恢复中断事件落确认记录，新任务接受并完成（测试真实执行）：() => (t_confirmRecord(f).events || []).some(e => e.kind === 'task-interrupted')"}).toBe(true);
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000 , message: "恢复中断事件落确认记录，新任务接受并完成（测试真实执行）：() => t_confirmRecord(f).state"}).toBe('resolved');
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[i_CONFIRM_ID]?.status, { timeout: 20_000 , message: "恢复中断事件落确认记录，新任务接受并完成（测试真实执行）：() => JSON.parse(f.environment.fs.readTextFile(`${t_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[t_CONFIRM"}).toBe('done');
  const finished = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[i_CONFIRM_ID];
  assert.equal(finished.result.ok, true, '接管的新任务应真实完成');
  assert.notEqual(finished.taskId, 'seeded-owner-task', '新任务应为新句柄');
  // 预期 2：补交提交入 Git 账本（指纹声明的自属路径 src/feature.js 真实入库；.gitignore /
  // package.json 已在 run 快照声明、非本次补交候选——与 SC-CONFIRM-07 候选扫描差集口径一致）
  assert.ok(f.environment.git.i_log().length > 0, '确认并继续应产生补交提交');
  assert.equal(f.environment.git.i_isCommitted('src/feature.js'), true, '补交应包含指纹声明的 src/feature.js');
  // 预期 3：已退出归属不再做启动时间探测（存在性判定先行）
  assert.equal(f_psCalls(f).length, 0, '归属已退出时不应再探测启动时间');
});

/**
 * 场景：归属 pid 被其他进程复用（pid 存活但 ps 实测启动时间与归属记录不符）时，确认并继续
 * 先恢复再接受，不把复用进程误判为原实例。
 * 输入：【文件】running 任务归属 = 存活虚拟子进程 pid + 2020 哨兵启动时间；【命令】ps 声明
 * 返回 2026 时间（不匹配，> 5s 容差）+ npm 即过；【界面】点「确认并继续」。
 * 预期：恢复中断事件落记录，新任务接受并完成 resolved；ps 探测入账且时间不匹配分支生效。
 * 单号：BUG-20261027-002。
 */
test('归属 pid 被复用时间不匹配时确认并继续先恢复再接受', async function test_归属_pid_被复用时间不匹配时确认并继续先恢复再接受(t) {
  // 输入：【文件】running 任务归属 = 存活虚拟子进程 pid + 2020 哨兵启动时间；【命令】ps 声明  返回 2026 时间（不匹配，> 5s 容差）+ npm 即过；【界面】点「确认并继续」。
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  let owner;
  // 孤儿守护先于播种注册：种子阶段失败也回收存活子进程（其 ref 定时器会扣住测试进程不退）
  t.after(() => { try { owner?.kill('SIGKILL'); } catch (error) { console.warn(`测试收尾结束守护进程失败：${error.message}`); } });
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    seed(fs) {
      owner = liteChildProcess.spawn('node', ['-e', 'setInterval(() => {}, 1000)']);
      f_seedRunningTask(fs, { ownerPid: owner.pid, ownerStartedAt: f_sentinelStartedAt() });
    },
    setup() {
      mgr.t_defineUserCommand('ps', { i_runSync: () => ({ status: 0, stdout: 'Mon Nov  2 10:00:00 2026\n', stderr: '' }) });
      mgr.t_defineUserCommand('npm', f_npmOk);
    },
  });
  // 输入：确认并继续（REQ-20261208-005 决定一：页面防线用禁用态断言，时间不匹配的恢复闭环
  // 经页面同源请求通道直连触发——服务端处理与异步闭环照常真实执行）
  await expect(f.page.locator('#confirmContinueBtn'), '页面互斥：running 任务在场时确认按钮应禁用').toBeDisabled();
  const origin = new URL(f.page.url()).origin;
  const confirmBefore = i_confirmRecord(f);
  const accepted = await f.page.request.post(`${origin}/api/confirms/${i_CONFIRM_ID}/continue`, { data: { fingerprint: confirmBefore.fingerprint, note: '' } });
  const acceptedBody = await accepted.json().catch(() => null);
  assert.equal(accepted.status(), 200, `时间不匹配时确认并继续应被接受（实际 ${accepted.status()}：${JSON.stringify(acceptedBody)}）`);
  assert.equal(acceptedBody?.accepted, true, '恢复接管应返回 accepted（新任务异步执行）');
  // 预期 1：时间不匹配 → 判定复用 → 恢复中断 + 新任务完成闭环
  await expect.poll(() => (i_confirmRecord(f).events || []).some(e => e.kind === 'task-interrupted'), { timeout: 15_000 , message: "时间不匹配 → 判定复用 → 恢复中断 + 新任务完成闭环：() => (t_confirmRecord(f).events || []).some(e => e.kind === 'task-interrupted')"}).toBe(true);
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000 , message: "时间不匹配 → 判定复用 → 恢复中断 + 新任务完成闭环：() => t_confirmRecord(f).state"}).toBe('resolved');
  const finished = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[i_CONFIRM_ID];
  assert.equal(finished.status, 'done', '复用归属应先恢复再接受新任务');
  assert.equal(finished.result.ok, true, '接管的新任务应真实完成');
  // 预期 2：启动时间探测入账（时间比对分支在声明世界执行）
  assert.equal(f_psCalls(f).length, 1, '复用判定应恰一次启动时间探测');
  assert.deepEqual(f_psCalls(f)[0].args, ['-p', String(owner.pid), '-o', 'lstart='], '探测参数应为 ps -p <pid> -o lstart=');
});

/**
 * 场景：历史无归属任务（本修复前写入、无 ownerPid）在确认并继续时保持互斥拒绝（保守口径），
 * 且不产生任何进程探测调用。
 * 输入：【文件】running 任务无 ownerPid/ownerStartedAt；【界面】点「确认并继续」。
 * 预期：409 拒绝、任务原样、无中断事件；观测账本零 ps 探测（legacy 短路，不探测）。
 * 单号：BUG-20261027-002（来源 continueCommitsAndResolves 409 互斥段的历史形态）。
 */
test('历史无归属任务保持互斥且零探测', async function test_历史无归属任务保持互斥且零探测(t) {
  // 输入：【文件】running 任务无 ownerPid/ownerStartedAt；【界面】点「确认并继续」。
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    seed(fs) { f_seedRunningTask(fs, {}); }, // 无 ownerPid/ownerStartedAt：legacy 形态
    setup() { mgr.t_defineUserCommand('npm', f_npmOk); },
  });
  // 输入：确认并继续（REQ-20261208-005 决定一：页面防线用禁用态断言，legacy 保守拒绝的 409
  // 服务端防线经页面同源请求通道直连验证）
  await expect(f.page.locator('#confirmContinueBtn'), '页面互斥：running 任务在场时确认按钮应禁用').toBeDisabled();
  const origin = new URL(f.page.url()).origin;
  const rejected = await f.page.request.post(`${origin}/api/confirms/${i_CONFIRM_ID}/continue`, { data: {} });
  const rejectedBody = await rejected.json().catch(() => null);
  // 预期 1：保守拒绝（无法核对归属 → 不恢复不接管）
  assert.equal(rejected.status(), 409, `legacy 任务确认并继续应被保守拒绝（实际 ${rejected.status()}：${JSON.stringify(rejectedBody)}）`);
  assert.match(String(rejectedBody?.error || ''), /确认任务运行中|运行中/, `互斥拒绝文案应说明任务运行中：${JSON.stringify(rejectedBody)}`);
  assert.equal(i_confirmRecord(f).state, 'waiting', 'legacy 任务互斥不得解除');
  const taskAfter = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[i_CONFIRM_ID];
  assert.equal(taskAfter.taskId, 'seeded-owner-task', 'legacy 任务原样保留');
  assert.ok(!(i_confirmRecord(f).events || []).some(e => e.kind === 'task-interrupted'), 'legacy 任务不得被中断');
  // 预期 2：零探测——legacy 短路不触达进程探测
  assert.equal(f_psCalls(f).length, 0, '历史无归属任务不得触发进程探测');
});


/**
 * 场景：页面确认尚在运行时，另一个服务实例启动并打开同一看板。
 * 输入：【文件】历史无归属任务；【界面】启动确认，再通过第二实例打开确认面板；【命令】挂起测试命令；
 *       第二实例 serve 携带独立实例登记路径（ATB_SERVER_REGISTRY，REQ-20261222-006 单实例闸门装配，
 *       与首实例登记互不串写）。
 * 预期：历史任务中断，存活任务保持运行且不能重复确认，放行后确认成功。
 * 单号：BUG-20260922-004、BUG-20261023-001、BUG-20261027-001。
 */
test('第二实例启动不会中断第一实例正在确认的任务', async function test_第二实例启动不会中断第一实例正在确认的任务(t) {
  // 输入：【文件】历史无归属任务；【界面】启动确认，再通过第二实例打开确认面板；【命令】挂起测试命令。
  const gate = Promise.withResolvers();
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js', `?? ${f_SCOPED_TEST}`];
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    seed(fs) { i_seedDevelopConfirm(fs); f_seedScopedDirty(fs); },
    setup({ fs }) {
      fs.writeTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`, JSON.stringify({ version: 1, tasks: {
        'REQ-20261008-099': { itemId: 'REQ-20261008-099', taskId: 'legacy-task', status: 'running' },
      } }));
      mgr.t_defineUserCommand('npm', {
        i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
        i_run(_argv, _ctx, child) { gate.promise.then(() => { child.emit('exit', 0, null); child.emit('close', 0, null); }); },
      });
    },
  });
  // node --test 拦截钩子（实现后承载确认测试运行中窗口）；清理与挂载同测试体登记
  t.after(() => { gate.resolve(); mgr.command('node').t_onRun(null); });
  mgr.command('node').t_onRun(f_nodeTestHook(() => gate.promise.then(() => ({ status: 0, stdout: '', stderr: '' }))));
  const task = () => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[i_CONFIRM_ID];
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => task()?.status, { timeout: 15_000 , message: "第二实例启动不会中断第一实例正在确认的任务：() => task()?.status"}).toBe('running');
  const initial = task();
  // 第二实例 spawn 前摘 node 钩子：serve 需内置虚拟 node 且依赖流式 stdout（钩子回落会聚合输出）
  mgr.command('node').t_onRun(null);
  const port = await f_freePort();
  // REQ-20261222-006 单实例闸门装配：本实例携带独立登记路径（ATB_SERVER_REGISTRY），与页面首实例
  // 的缺省登记互不串写，闸门各自看到「没有实例」；验证意图（跨实例任务归属）与断言不变。
  const server = liteChildProcess.spawn('atb', ['serve'], {
    cwd: i_PROJECT_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_SERVER_REGISTRY: '/mock/server-instance/confirm-multi/second-instance.json' }),
  });
  const closed = liteChildProcess.waitForClose(server);
  t.after(async () => { server.kill('SIGKILL'); await closed; });
  let stderr = '';
  server.stderr.on('data', data => { stderr += data; });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', data => { if (String(data).includes('http')) resolve(); });
    server.once('exit', () => reject(new Error(`第二实例启动失败：${stderr}`)));
  });
  const other = await f.context.newPage();
  t.after(() => other.close());
  await other.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  await other.getByRole('button', { name: '任务', exact: true }).click();
  await expect(other.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "第二实例启动不会中断第一实例正在确认的任务：other.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  assert.equal(task().taskId, initial.taskId, '新实例应保留原任务标识');
  assert.equal(task().status, 'running', '新实例不能中断存活实例的任务');
  const legacy = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks['REQ-20261008-099'];
  assert.equal(legacy.status, 'interrupted', '无归属的历史任务应按重启恢复');
  await other.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await expect(other.locator('#confirmContinueBtn'), "第二实例启动不会中断第一实例正在确认的任务：other.locator('#confirmContinueBtn')").toBeDisabled();
  assert.equal(task().taskId, initial.taskId, '重复确认不能替换存活实例的任务');
  gate.resolve();
  await expect.poll(() => task()?.status, { timeout: 20_000 , message: "第二实例启动不会中断第一实例正在确认的任务：() => task()?.status"}).toBe('done');
  assert.equal(task().result.ok, true, '原实例的确认任务应成功完成');
  assert.equal(i_confirmRecord(f).state, 'resolved', '确认记录应完成闭环');
  assert.ok((i_confirmRecord(f).events || []).some(event => event.kind === 'confirmed'), '确认事件应保留');
  assert.ok(!(i_confirmRecord(f).events || []).some(event => event.kind === 'task-interrupted'), '存活任务不能留下中断事件');
});

/**
 * 场景：旧实例确认仍在测试时，新实例恢复并完成确认，旧测试随后失败。
 * 输入：【命令】第一轮测试挂起并返回失败、第二轮测试成功，进程启动时间探测返回不一致；【界面】分别在两个实例确认；
 *       第二实例 serve 携带独立实例登记路径（ATB_SERVER_REGISTRY，REQ-20261222-006 单实例闸门装配）。
 * 预期：新确认成功后，旧失败不得回退确认记录或覆盖新任务。
 * 单号：BUG-20260922-004。
 */
test('新实例完成确认后旧测试失败不能回退结果', async function test_新实例完成确认后旧测试失败不能回退结果(t) {
  // 输入：【命令】第一轮测试挂起并返回失败、第二轮测试成功，进程启动时间探测返回不一致；【界面】分别在两个实例确认。
  const gate = Promise.withResolvers();
  const oldExited = Promise.withResolvers();
  let f, count = 0;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js', `?? ${f_SCOPED_TEST}`];
  // 测试命令计数回包（npm 用户命令替身 + node --test 行为钩子共用同一 count）：
  // 第一轮挂起并返回失败（退出码 3）、第二轮立即成功——两阶段实现下同一窗口语义。
  const f_testRunResult = () => {
    count += 1;
    return count === 1
      ? gate.promise.then(() => { oldExited.resolve(); return { status: 3, stdout: '', stderr: '' }; })
      : Promise.resolve({ status: 0, stdout: '', stderr: '' });
  };
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    seed(fs) { i_seedDevelopConfirm(fs); f_seedScopedDirty(fs); },
    setup() {
      mgr.t_defineUserCommand('ps', { i_runSync: () => ({ status: 0, stdout: 'Wed Jan  1 00:00:00 2020\n', stderr: '' }) });
      mgr.t_defineUserCommand('npm', {
        i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
        i_run(_argv, _ctx, child) { f_testRunResult().then(r => { child.emit('exit', r.status, null); child.emit('close', r.status, null); }); },
      });
    },
  });
  // node --test 拦截钩子（清理与挂载同测试体登记）
  t.after(() => { gate.resolve(); mgr.command('node').t_onRun(null); });
  mgr.command('node').t_onRun(f_nodeTestHook(() => f_testRunResult()));
  const task = () => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[i_CONFIRM_ID];
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => count, { timeout: 15_000 , message: "新实例完成确认后旧测试失败不能回退结果：() => count"}).toBe(1);
  const staleTaskId = task().taskId;
  // 第二实例 spawn 前摘 node 钩子（serve 需内置虚拟 node 与流式 stdout），就绪后重挂（第二轮确认的测试拦截）
  mgr.command('node').t_onRun(null);
  const port = await f_freePort();
  // REQ-20261222-006 单实例闸门装配：本实例携带独立登记路径（ATB_SERVER_REGISTRY），验证意图与断言不变。
  const server = liteChildProcess.spawn('atb', ['serve'], {
    cwd: i_PROJECT_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_SERVER_REGISTRY: '/mock/server-instance/confirm-multi/new-instance-recovery.json' }),
  });
  const closed = liteChildProcess.waitForClose(server);
  t.after(async () => { server.kill('SIGKILL'); await closed; });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', data => { if (String(data).includes('http')) resolve(); });
    server.once('exit', () => reject(new Error('新实例启动失败')));
  });
  const page = await f.context.newPage();
  t.after(() => page.close());
  await page.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  await page.getByRole('button', { name: '任务', exact: true }).click();
  await page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await expect.poll(() => task()?.status, { message: "新实例完成确认后旧测试失败不能回退结果：() => task()?.status" }).toBe('interrupted');
  // 第二轮确认的测试拦截：重挂 node --test 钩子（第二实例已启动完毕，不再 spawn node）
  mgr.command('node').t_onRun(f_nodeTestHook(() => f_testRunResult()));
  await page.locator('#confirmContinueBtn').click();
  await expect.poll(() => task()?.taskId, { message: "新实例完成确认后旧测试失败不能回退结果：() => task()?.taskId" }).not.toBe(staleTaskId);
  await expect.poll(() => task()?.status, { timeout: 15_000 , message: "新实例完成确认后旧测试失败不能回退结果：() => task()?.status"}).toBe('done');
  assert.equal(task().result.ok, true, '新实例应成功确认');
  const completedTaskId = task().taskId;
  assert.equal(i_confirmRecord(f).state, 'resolved', '新实例应完成确认');
  gate.resolve();
  await oldExited.promise;
  // REQ-20261212-004：让路排空改等可观察条件——先等确认记录落定为 resolved（expect.poll 的每轮
  // 尝试自带真实事件循环推进，旧实例的迟到收尾若存在会在这里落定），再断言两次确认各执行一次测试。
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 15_000, message: "新实例完成确认后旧测试失败不能回退结果：() => t_confirmRecord(f).state" }).toBe('resolved');
  assert.equal(count, 2, '两次确认应各执行一次测试');
  assert.equal(task().taskId, completedTaskId, '旧任务不得覆盖新任务');
  assert.ok(!i_confirmRecord(f).events.some(event => event.kind === 'confirm-rejected'), '旧失败不得增加拒绝事件');
});

/**
 * 场景：旧核验测试未结束时，新实例恢复任务，旧核验随后成功。
 * 输入：【命令】挂起测试并让进程启动时间探测返回不一致；【界面】启动核验并打开新实例；
 *       新实例 serve 携带独立实例登记路径（ATB_SERVER_REGISTRY，REQ-20261222-006 单实例闸门装配）。
 * 预期：中断事件和迟到的核验事件都保留，确认记录仍等待人工处理。
 * 单号：BUG-20260922-004。
 */
test('新实例恢复时保留中断留痕和旧核验结论', async function test_新实例恢复时保留中断留痕和旧核验结论(t) {
  // 输入：【命令】挂起测试并让进程启动时间探测返回不一致；【界面】启动核验并打开新实例。
  const gate = Promise.withResolvers();
  let started = false;
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    setup(env) {
      mgr.t_defineUserCommand('ps', { i_runSync: () => ({ status: 0, stdout: 'Wed Jan  1 00:00:00 2020\n', stderr: '' }) });
      f_commitScopedTest(env); // 核验路径候选须清零：涉及用例经 git 历史（含单号提交）提供
      mgr.t_defineUserCommand('npm', {
        i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
        i_run(_argv, _ctx, child) {
          started = true;
          gate.promise.then(() => { child.emit('exit', 0, null); child.emit('close', 0, null); });
        },
      });
    },
  });
  // node --test 拦截钩子（实现后承载核验测试运行中窗口）；清理与挂载同测试体登记
  t.after(() => { gate.resolve(); mgr.command('node').t_onRun(null); });
  mgr.command('node').t_onRun(f_nodeTestHook(() => { started = true; return gate.promise.then(() => ({ status: 0, stdout: '', stderr: '' })); }));
  const task = () => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[i_CONFIRM_ID];
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => started, { timeout: 15_000 , message: "新实例恢复时保留中断留痕和旧核验结论：() => started"}).toBe(true);
  // 第二实例 spawn 前摘 node 钩子（serve 需内置虚拟 node 与流式 stdout）
  mgr.command('node').t_onRun(null);
  const port = await f_freePort();
  // REQ-20261222-006 单实例闸门装配：本实例携带独立登记路径（ATB_SERVER_REGISTRY），验证意图与断言不变。
  const server = liteChildProcess.spawn('atb', ['serve'], {
    cwd: i_PROJECT_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_SERVER_REGISTRY: '/mock/server-instance/confirm-multi/verify-recovery.json' }),
  });
  const closed = liteChildProcess.waitForClose(server);
  t.after(async () => { server.kill('SIGKILL'); await closed; });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', data => { if (String(data).includes('http')) resolve(); });
    server.once('exit', () => reject(new Error('新实例启动失败')));
  });
  const page = await f.context.newPage();
  t.after(() => page.close());
  await page.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  await page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "新实例恢复时保留中断留痕和旧核验结论：page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  await expect.poll(() => task()?.status, { message: "新实例恢复时保留中断留痕和旧核验结论：() => task()?.status" }).toBe('interrupted');
  gate.resolve();
  await expect.poll(() => (i_confirmRecord(f).events || []).some(event => event.kind === 'verified'), { timeout: 15_000 , message: "新实例恢复时保留中断留痕和旧核验结论：() => (t_confirmRecord(f).events || []).some(event => event.kind === 'verified')"}).toBe(true);
  const record = i_confirmRecord(f);
  const events = record.events.map(event => event.kind);
  assert.equal(record.state, 'waiting', '核验不能替代人工确认');
  assert.ok(events.indexOf('task-interrupted') >= 0, '恢复中断事件应保留');
  assert.ok(events.indexOf('task-interrupted') < events.indexOf('verified'), '中断留痕应先于核验结果');
  assert.equal(task().status, 'interrupted', '迟到结果不能复活任务账本');
});

/**
 * 场景：任务属主 PID 被复用时，页面展示新实例恢复后的确认任务。
 * 输入：【文件】记录旧启动时间与当前存活 PID 的确认任务；【命令】模拟 ps 返回新的启动时间；【界面】打开新实例；
 *       新实例 serve 携带独立实例登记路径（ATB_SERVER_REGISTRY，REQ-20261222-006 单实例闸门装配）。
 * 预期：启动时间不一致的任务被标记中断。
 * 单号：BUG-20261023-001。
 */
test('属主 PID 已被复用时新实例恢复历史确认任务', async function test_属主_PID_已被复用时新实例恢复历史确认任务(t) {
  // 输入：【文件】记录旧启动时间与当前存活 PID 的确认任务；【命令】模拟 ps 返回新的启动时间；【界面】打开新实例。
  let owner;
  const f = await i_openConfirmation(t, 'develop', {
    setup({ fs }) {
      owner = liteChildProcess.spawn('node', ['-e', 'setInterval(() => {}, 1000)']);
      mgr.t_defineUserCommand('ps', { i_runSync: () => ({ status: 0, stdout: 'Mon Nov  2 10:00:00 2026\n', stderr: '' }) });
      fs.writeTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`, JSON.stringify({ version: 1, tasks: {
        [i_CONFIRM_ID]: { itemId: i_CONFIRM_ID, taskId: 'reused-owner', status: 'running', ownerPid: owner.pid, ownerStartedAt: '2020-01-01T00:00:00.000Z' },
      } }));
    },
  });
  t.after(() => owner.kill('SIGKILL'));
  const port = await f_freePort();
  // REQ-20261222-006 单实例闸门装配：本实例携带独立登记路径（ATB_SERVER_REGISTRY），验证意图与断言不变。
  const server = liteChildProcess.spawn('atb', ['serve'], {
    cwd: i_PROJECT_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_SERVER_REGISTRY: '/mock/server-instance/confirm-multi/owner-reuse.json' }),
  });
  const closed = liteChildProcess.waitForClose(server);
  t.after(async () => { server.kill('SIGKILL'); await closed; });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', data => { if (String(data).includes('http')) resolve(); });
    server.once('exit', () => reject(new Error('新实例启动失败')));
  });
  const page = await f.context.newPage();
  t.after(() => page.close());
  await page.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  await page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "属主 PID 已被复用时新实例恢复历史确认任务：page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  const task = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[i_CONFIRM_ID];
  assert.equal(task.status, 'interrupted', '启动时间不同的进程不能被当作旧任务属主');
  assert.match(task.reason, /已退出/, '中断理由应指明原实例已退出');
});

/**
 * 场景：resolved 后重复确认幂等拒绝（过期写回守卫的幂等子段，页面服务端防线）。
 * 输入：【命令】npm 即过完成确认闭环；【界面】确认完成后经页面同源 fetch 直 POST 确认端点
 *（与面板「已确认恢复」按钮同一端点与载荷形态；resolved 卡片已退出任务列表，面板按钮路径
 * 由闭环用例覆盖，此处直击服务端幂等）。
 * 预期：服务端幂等返回（任务 result.idempotent=true），记录保持 resolved、confirmed 事件不重复。
 * 单号：BUG-20260922-004（来源 to-do/bug-20260922-004.test.mjs C1 幂等子段；该文件随迁移退役）。
 */
test('resolved 后重复确认幂等拒绝不复活等待', async function test_resolved_后重复确认幂等拒绝不复活等待(t) {
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    setup() { mgr.t_defineUserCommand('npm', f_npmOk); },
  });
  const tasksFile = `${i_BOARD_ROOT}/runtime/confirms/tasks.json`;
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000 , message: "resolved 后重复确认幂等拒绝不复活等待：() => t_confirmRecord(f).state"}).toBe('resolved');
  const before = i_confirmRecord(f);
  const postsBefore = f.requests('POST', new RegExp(`/api/confirms/${i_CONFIRM_ID}/continue`)).length;
  // 输入：同源重复提交确认（携带闭环时的同一内容指纹；闭环后面板入口已收口，服务端幂等防线
  // 经页面同源的 Playwright 请求通道直连真实服务端验证——REQ-20261208-005 决定一）
  const origin = new URL(f.page.url()).origin;
  await f.page.request.post(`${origin}/api/confirms/${i_CONFIRM_ID}/continue`, { data: { fingerprint: before.fingerprint, note: '' } });
  await expect.poll(
    () => f.requests('POST', new RegExp(`/api/confirms/${i_CONFIRM_ID}/continue`)).length,
    { timeout: 10_000 , message: "resolved 后重复确认幂等拒绝不复活等待：() => f.requests('POST', new RegExp(`/api/confirms/${t_CONFIRM_ID}/continue`)).length"},
  ).toBeGreaterThan(postsBefore);
  const after = i_confirmRecord(f);
  assert.equal(after.state, 'resolved', '重复确认不得复活 waiting');
  assert.deepEqual(after.events.map(e => e.kind), before.events.map(e => e.kind), '不得重复写 confirmed 事件');
  // 异步任务包装器会新建任务句柄；核心幂等在记录层（不复活不重复事件），任务自身正常完成
  await expect.poll(
    () => JSON.parse(f.environment.fs.readTextFile(tasksFile)).tasks[i_CONFIRM_ID]?.status,
    { timeout: 15_000 , message: "resolved 后重复确认幂等拒绝不复活等待：() => JSON.parse(f.environment.fs.readTextFile(tasksFile)).tasks[t_CONFIRM_ID]?.status"},
  ).toBe('done');
  const taskAfter = JSON.parse(f.environment.fs.readTextFile(tasksFile)).tasks[i_CONFIRM_ID];
  assert.ok(taskAfter.result && taskAfter.result.idempotent === true, `幂等确认应返回 idempotent：${JSON.stringify(taskAfter.result)}`);
});

/**
 * 场景：resolved 后重复核验幂等跳过（过期写回守卫的核验幂等子段，页面服务端防线）。
 * 输入：【命令】npm 即过完成确认闭环；【界面】resolved 后经 dispatchEvent 程序化触发「重新核验」。
 * 预期：服务端幂等跳过——不写 verified 事件、不改 resolved 终态、任务账本原样。
 * 单号：BUG-20260922-004（来源 to-do/bug-20260922-004.test.mjs C4；该文件随迁移退役）。
 */
test('resolved 后重复核验幂等跳过不覆写闭环记录', async function test_resolved_后重复核验幂等跳过不覆写闭环记录(t) {
  // 输入：【命令】npm 即过完成确认闭环；【界面】resolved 后经 dispatchEvent 程序化触发「重新核验」。
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    setup() { mgr.t_defineUserCommand('npm', f_npmOk); },
  });
  const tasksFile = `${i_BOARD_ROOT}/runtime/confirms/tasks.json`;
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000 , message: "resolved 后重复核验幂等跳过不覆写闭环记录：() => t_confirmRecord(f).state"}).toBe('resolved');
  const before = i_confirmRecord(f);
  const taskBefore = JSON.parse(f.environment.fs.readTextFile(tasksFile)).tasks[i_CONFIRM_ID];
  const postsBefore = f.requests('POST', new RegExp(`/api/confirms/${i_CONFIRM_ID}/verify`)).length;
  // 输入：闭环后重复核验（面板入口已收口，服务端幂等防线经页面同源请求通道直连真实服务端验证——
  // REQ-20261208-005 决定一：不用程序化事件、不在 page.evaluate 里发写请求）
  const origin = new URL(f.page.url()).origin;
  await f.page.request.post(`${origin}/api/confirms/${i_CONFIRM_ID}/verify`, { data: {} });
  await expect.poll(
    () => f.requests('POST', new RegExp(`/api/confirms/${i_CONFIRM_ID}/verify`)).length,
    { timeout: 10_000 , message: "resolved 后重复核验幂等跳过不覆写闭环记录：() => f.requests('POST', new RegExp(`/api/confirms/${t_CONFIRM_ID}/verify`)).length"},
  ).toBeGreaterThan(postsBefore);
  const after = i_confirmRecord(f);
  assert.equal(after.state, 'resolved', 'resolved 后核验应幂等跳过，不改终态');
  assert.ok(!after.events.some(e => e.kind === 'verified'), '闭环记录不得新增 verified 事件');
  assert.deepEqual(after.events.map(e => e.kind), before.events.map(e => e.kind), '事件账本不得被覆写');
  // 异步任务包装器会新建任务句柄并正常完成；核心幂等在记录层（不覆写闭环记录）
  await expect.poll(
    () => JSON.parse(f.environment.fs.readTextFile(tasksFile)).tasks[i_CONFIRM_ID]?.status,
    { timeout: 15_000 , message: "resolved 后重复核验幂等跳过不覆写闭环记录：() => JSON.parse(f.environment.fs.readTextFile(tasksFile)).tasks[t_CONFIRM_ID]?.status"},
  ).toBe('done');
  const taskAfter = JSON.parse(f.environment.fs.readTextFile(tasksFile)).tasks[i_CONFIRM_ID];
  assert.ok(taskAfter.result && taskAfter.result.idempotent === true, `幂等核验应返回 idempotent：${JSON.stringify(taskAfter.result)}`);
});

/**
 * 场景：换轮数据模型——归档重开新一轮后，页面写只落新一轮活动记录，旧轮归档冻结。
 * 输入：【命令】npm 即过完成第 1 轮确认闭环；【文件】按 declareCommitConfirm 归档产物形态
 * 直接落账第 2 轮 waiting 记录（下一单挂起声明）；【界面】对第 2 轮触发页面核验。
 * 预期：verified 事件写入第 2 轮活动记录（round=2、保持 waiting）；第 1 轮归档条目事件与
 * resolved 终态不被覆盖。并发过期写回段（滞留任务与换轮同时发生）因页面互斥/所有权防线
 * （BUG-20261027-002 系列修复）已无公共流程承载点，随原文件退役不承接。
 * 单号：BUG-20260922-004（来源 to-do/bug-20260922-004.test.mjs C3 的页面可承载段；该文件随迁移退役）。
 */
test('换轮归档隔离：新一轮记录承接核验写、旧轮归档冻结', async function test_换轮归档隔离_新一轮记录承接核验写_旧轮归档冻结(t) {
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    setup() { mgr.t_defineUserCommand('npm', f_npmOk); },
  });
  const confirmsFile = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000 , message: "换轮归档隔离：新一轮记录承接核验写、旧轮归档冻结：() => t_confirmRecord(f).state"}).toBe('resolved');
  const round1 = i_confirmRecord(f);
  // 输入：下一单挂起声明——第 1 轮整条移入归档，第 2 轮 waiting 记录落账（declareCommitConfirm 的归档产物形态）
  const ledger = JSON.parse(f.environment.fs.readTextFile(confirmsFile));
  ledger.archived[i_CONFIRM_ID] = [...(ledger.archived[i_CONFIRM_ID] || []), round1];
  ledger.items[i_CONFIRM_ID] = {
    ...round1,
    round: 2,
    state: 'waiting',
    confirmedAt: null,
    events: [{ at: new Date().toISOString(), kind: 'declared', by: 'codex', note: '下一单提交挂起，重开确认轮' }],
  };
  f.environment.fs.writeTextFile(confirmsFile, JSON.stringify(ledger, null, 2));
  // 输入：对第 2 轮触发页面核验（等待中的核验按钮可正常点击——REQ-20261208-005 起不用程序化事件）
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => (i_confirmRecord(f).events || []).some(e => e.kind === 'verified'), { timeout: 15_000 , message: "换轮归档隔离：新一轮记录承接核验写、旧轮归档冻结：() => (t_confirmRecord(f).events || []).some(e => e.kind === 'verified')"}).toBe(true);
  // 预期 1：核验写落第 2 轮活动记录，保持 waiting
  const active = i_confirmRecord(f);
  assert.equal(active.round, 2, '活动记录应为第 2 轮');
  assert.equal(active.state, 'waiting', '核验不替代人工确认');
  // 预期 2：第 1 轮归档冻结——事件与终态不被新轮写入覆盖
  const ledgerAfter = JSON.parse(f.environment.fs.readTextFile(confirmsFile));
  const archived = ledgerAfter.archived[i_CONFIRM_ID];
  assert.equal(archived.length, 1, '归档应恰含第 1 轮一条');
  assert.deepEqual(archived[0].events.map(e => e.kind), round1.events.map(e => e.kind), '第 1 轮归档事件不得被覆盖');
  assert.equal(archived[0].state, 'resolved', '归档保持 resolved 终态');
});

/**
 * 场景：原实例突然退出后，独立注册表和共享注册表实例分别启动。
 * 输入：【文件】隔离项目注册表；【界面】确认任务运行中终止其服务，在新实例重新核验；【命令】挂起测试命令；
 *       两个 serve 各携带独立实例登记路径（ATB_SERVER_REGISTRY，REQ-20261222-006 单实例闸门装配；
 *       「独立 / 共享」的注册表口径仍是项目注册表 ATB_REGISTRY，验证意图与断言不变）。
 * 预期：独立注册表不触碰任务，共享注册表标记中断，页面可重新核验。
 * 单号：BUG-20261023-001。
 */
test('原实例退出后第二实例提示确认任务已中断', async function test_原实例退出后第二实例提示确认任务已中断(t) {
  // 输入：【文件】隔离项目注册表；【界面】确认任务运行中终止其服务，在新实例重新核验；【命令】挂起测试命令。
  const gate = Promise.withResolvers();
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js', `?? ${f_SCOPED_TEST}`];
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    seed(fs) { i_seedDevelopConfirm(fs); f_seedScopedDirty(fs); },
    setup({ fs }) {
      fs.writeTextFile('/mock/isolated-project/agent-team-board/data/.keep', '');
      fs.writeTextFile('/mock/isolated-registry.json', JSON.stringify({ version: 1, projects: ['/mock/isolated-project'] }));
      mgr.t_defineUserCommand('npm', {
        i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
        i_run(_argv, _ctx, child) { gate.promise.then(() => { child.emit('exit', 0, null); child.emit('close', 0, null); }); },
      });
    },
  });
  // node --test 拦截钩子（实现后承载确认测试运行中窗口）；清理与挂载同测试体登记
  t.after(() => { gate.resolve(); mgr.command('node').t_onRun(null); });
  mgr.command('node').t_onRun(f_nodeTestHook(() => gate.promise.then(() => ({ status: 0, stdout: '', stderr: '' }))));
  // 负载加固（EXPECT-08）：任务状态文件由「确认并继续」异步落盘，读谓词改「文件存在才读」——
  // 文件未落盘时返回 undefined 让 poll 继续等（可观察等待，不吞 ENOENT 错）；poll 等到终态后
  // 的直接读取（ownerPid 等）都发生在文件已存在之后。
  const task = () => {
    let raw = null;
    try { raw = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)); } catch { return null; }
    return raw?.tasks?.[i_CONFIRM_ID] || null;
  };
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => task()?.status, { timeout: 15_000 , message: "原实例退出后第二实例提示确认任务已中断：() => task()?.status"}).toBe('running');
  const ownerPid = task().ownerPid;
  liteProcess.kill(ownerPid, 'SIGKILL');
  // 第二实例 spawn 前摘 node 钩子（serve 需内置虚拟 node 与流式 stdout），共享实例就绪后重挂（重新核验的测试拦截）
  mgr.command('node').t_onRun(null);
  const isolatedPort = await f_freePort();
  // REQ-20261222-006 单实例闸门装配：两个 serve 各携带独立登记路径（ATB_SERVER_REGISTRY），互不
  // 串写也覆盖不到页面首实例的缺省登记；「独立 / 共享」验证口径（项目注册表 ATB_REGISTRY）不变。
  const isolated = liteChildProcess.spawn('atb', ['serve'], {
    cwd: '/mock/isolated-project', env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(isolatedPort), ATB_REGISTRY: '/mock/isolated-registry.json', ATB_SERVER_REGISTRY: '/mock/server-instance/confirm-multi/isolated-instance.json' }),
  });
  const isolatedClosed = liteChildProcess.waitForClose(isolated);
  t.after(async () => { isolated.kill('SIGKILL'); await isolatedClosed; });
  await new Promise((resolve, reject) => {
    isolated.stdout.on('data', data => { if (String(data).includes('http')) resolve(); });
    isolated.once('exit', () => reject(new Error('隔离实例启动失败')));
  });
  assert.equal(task().status, 'running', '独立注册表实例不能恢复其他项目的任务');
  const port = await f_freePort();
  const server = liteChildProcess.spawn('atb', ['serve'], {
    cwd: i_PROJECT_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_SERVER_REGISTRY: '/mock/server-instance/confirm-multi/shared-instance.json' }),
  });
  const closed = liteChildProcess.waitForClose(server);
  t.after(async () => { server.kill('SIGKILL'); await closed; });
  await new Promise((resolve, reject) => {
    server.stdout.on('data', data => { if (String(data).includes('http')) resolve(); });
    server.once('exit', () => reject(new Error('第二实例启动失败')));
  });
  const page = await f.context.newPage();
  t.after(() => page.close());
  await page.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  await page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "原实例退出后第二实例提示确认任务已中断：page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  await expect.poll(() => task()?.status, { message: "原实例退出后第二实例提示确认任务已中断：() => task()?.status" }).toBe('interrupted');
  assert.match(task().reason, /已退出/, '中断理由应指明原实例已退出');
  assert.ok(i_confirmRecord(f).events.some(event => event.kind === 'task-interrupted'), '确认记录应留下中断事件');
  const interruptedTaskId = task().taskId;
  await page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  // 重新核验的测试拦截：重挂 node --test 钩子（第二实例已启动完毕，不再 spawn node）
  mgr.command('node').t_onRun(f_nodeTestHook(() => gate.promise.then(() => ({ status: 0, stdout: '', stderr: '' }))));
  await page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => task()?.taskId, { message: "原实例退出后第二实例提示确认任务已中断：() => task()?.taskId" }).not.toBe(interruptedTaskId);
  gate.resolve();
  await expect.poll(() => task()?.status, { timeout: 15_000 , message: "原实例退出后第二实例提示确认任务已中断：() => task()?.status"}).toBe('done');
  assert.equal(task().result.ok, true, '中断后应能通过页面重新核验');
});
