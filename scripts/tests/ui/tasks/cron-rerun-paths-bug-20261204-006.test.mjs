// BUG-20261204-006 AI 测试补路径分支（QA）：重跑超时与人工终止的相邻分支，浏览器黑盒用例
//（lite 链：真实页面 + 生产前后端，手动触发定时测试）。
// 覆盖面（登记在条目 test-cases.md 的 SC-BUG6-QA01～QA04）：
// - 重跑在时限内完成（EXPECT-04.2）：自然结束后撤销时限，之后时钟越过时限不再触发终止、不改写账本；
// - 第一轮重跑超时、第二轮在时限内转通过（EXPECT-03 / EXPECT-04 交叉）：首轮失败现场留痕，整轮记通过，
//   自动登记 1 条转通过 Bug（BUG-20261216-006 随 REQ-20261215-001 修订）；
// - 重跑阶段人工终止（EXPECT-01）：挂住的重跑进程被结束、首轮计数不被改写，迟到的超时定时不改写账本、
//   不再起下一轮、不提 Bug；重复终止被拒；
// - 全量阶段已输出通过汇总但尚未退出时人工终止（EXPECT-01 竞态）：不按通过落账、不提 Bug。
// 环境边界经 litenvi-node：栈命令替身按段分支回应（REQ-20261218-006 SPEC-03 修订接线——静态检查
// 段为清单 lint 脚本步骤 eslint 形态，替身即时通过；覆盖率测试段为栈目录 node --test 形态，命令
// 边界装配受控 TAP 与退出码，不替换归属、重跑、落账逻辑）；重跑的 node --test 不打桩，交给内置
// 虚拟测试运行器真实执行（node 替身只在挂起形态按需登记，不遮蔽系统 node——重跑必须落到真实运行器）；
// 时钟边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时
// 透传原生），以每次重跑实际启动时刻为基准推进，无裸睡眠。 重跑目标文件放真实临时目录并经
// sourceDirectories 排除出内存卷：用例先看标记文件在不在——在就通过， 不在就挂住不退出
//（保活定时器 + 永不 resolve），同一文件可按需呈现「转通过」或「挂住」。
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

// 单个文件一次重跑的时限（README EXPECT-03）：10 分钟
const f_RERUN_LIMIT_MS = 10 * 60_000;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_BUGS_DIR = `${i_BOARD_ROOT}/data/bugs`;
const f_EPOCH = Date.parse('2026-11-25T10:00:30.000Z');
const f_MSG_FIRST = '期望按更新时间倒序，实际按创建顺序';
const f_CASE_NAME = 'SC-B-01 无主失败用例';
const f_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// 重跑目标文件：标记文件在则通过，不在则挂住（临时目录在真实磁盘，用例结束即删除）
const f_CASE_DIR = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bug6-qa-rerun-')));
const f_CASE_FILE = path.join(f_CASE_DIR, 'flaky-case.test.mjs');
const f_MARKER = path.join(f_CASE_DIR, 'pass.marker');
fs.writeFileSync(f_CASE_FILE, [
  "import { test } from 'node:test';",
  "import fs from 'node:fs';",
  '',
  `test('${f_CASE_NAME}', async function testHungOrPass() {`,
  `  if (fs.existsSync(${JSON.stringify(f_MARKER)})) return;`,
  '  setInterval(() => {}, 1000);',
  '  await new Promise(() => {});',
  '});',
  '',
].join('\n'));
after(() => { fs.rmSync(f_CASE_DIR, { recursive: true, force: true }); });

// 首轮全量 TAP：一条无法归属的失败用例（进入重跑）
const f_TAP_FIRST_ROUND = [
  'TAP version 13',
  `not ok 1 - ${f_CASE_NAME}`,
  '  ---',
  "    code: 'ERR_ASSERTION'",
  `    message: ${f_MSG_FIRST}`,
  `    at: Test.<anonymous> (${f_CASE_FILE}:8:3)`,
  '  ...',
  '# tests 1',
  '# pass 0',
  '# fail 1',
  '',
].join('\n');

// 全量阶段已输出通过汇总、但进程尚未退出的 TAP
const f_TAP_ALL_PASS = [
  'TAP version 13',
  `ok 1 - ${f_CASE_NAME}`,
  '# tests 1',
  '# pass 1',
  '# fail 0',
  '',
].join('\n');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
const f_bugDirs = (f) => f.environment.fs.listDir(f_BUGS_DIR).filter((n) => n.startsWith('BUG-')).sort();

// 私有：栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）——eslint 替身回应静态检查段（清单
// 声明的 lint 脚本步骤，缺省即时通过）；覆盖率测试段由 f_openRerunBoard 的 node 命令钩子装配受控
// 回包。hang 形态（QA04 挂起全量段）例外：登记用户级 node 替身承接钩子回落——部分输出后挂住不
// 退出，等人工终止按进程组结束；该形态不进重跑（终止在重跑之前），不遮蔽重跑真实执行。
function f_setupStackCommands({ fs, exitCode, stdout, hang }) {
  fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // 清单声明脚本：生产侧不读脚本名，lint 步骤取自栈 lint 方法
  mgr.t_defineUserCommand('eslint', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      proc.emit('exit', 0, null); // 静态检查段缺省即时通过（REQ-20261218-006 SPEC-03：栈目录命令）
      proc.emit('close', 0, null);
    },
  });
  if (hang) {
    mgr.t_defineUserCommand('node', {
      i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
      i_run(argv, ctx, proc) {
        if (hang) { hang(proc); return; }
        if (stdout) proc.stdout.write(stdout);
        proc.emit('exit', exitCode, null);
        proc.emit('close', exitCode, null);
      },
    });
  }
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

// 私有：真实事件循环让路——向服务端发一次真实定时任务列表请求，经真实回环 socket 往返让出事件
// 循环（REQ-20261212-004：不再用裸 setImmediate 让路排空）。被测的迟到收尾若存在（如未随自然
// 结束清除的超时定时器），会在往返期间落定，随后的观察条件与断言才能如实核对；不按真实时间等待。
async function f_serverRoundTrip(f) {
  return f.environment.http.request('GET', `/api/cron-tasks${f_Q}`);
}

// 私有：装配看板并记下每次重跑的启动参数、启动时刻（时限的实际起点）与结束次数；onSpawn 可在该次
// 重跑启动前调整环境（例如写入标记文件让用例转通过）。覆盖率测试段（栈命令）在此装配受控回包；
// 挂起形态（QA04）回落到 f_setupStackCommands 登记的用户级 node 替身（部分输出后挂住）。重跑的
// node --test 不打桩：无用户级 node 遮蔽时 runBuiltin 即系统内置虚拟测试运行器的真实执行。
async function f_openRerunBoard(t, { npm, onSpawn = null }) {
  const reruns = [];
  const rerunStarts = [];
  const ended = { count: 0 };
  const f = await i_openBoard(t, {
    sourceDirectories: [f_CASE_DIR],
    setup({ fs }) {
      f_setupStackCommands({ ...npm, fs });
      const node = mgr.command('node');
      node.t_onRun((call, runBuiltin) => {
        if (call.argv.includes('--experimental-test-coverage')) { // 覆盖率段（栈命令，REQ-20261218-006 SPEC-03）：不进重跑闸门
          if (npm.hang) return undefined; // 挂起形态：回落用户级 node 替身（部分输出后挂住，等终止）
          return { status: npm.exitCode ?? 1, stdout: npm.stdout || '', stderr: '' }; // 受控回包（首轮 TAP）
        }
        if (!call.argv.includes('--test')) return undefined; // 其余 node 调用：回落真实实现
        reruns.push([...call.argv]);
        rerunStarts.push(liteTimer.now());
        if (onSpawn) onSpawn(reruns.length);
        const running = runBuiltin(); // 重跑不打桩：交给内置虚拟测试运行器真实执行
        const onEnded = () => { ended.count += 1; };
        running.then(onEnded, onEnded);
        return running;
      });
      t.after(() => node.t_onRun(null));
    },
  });
  return { f, reruns, rerunStarts, ended };
}

// 私有：创建一个不会自然到期的定时任务，返回任务 ID
async function f_createTask(f) {
  const created = await f.environment.http.request('POST', `/api/cron-tasks${f_Q}`, { name: '夜间全量测试', cron: '0 0 1 1 *', enabled: true });
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  return created.json.task.id;
}

// 私有：手动触发一次运行
async function f_trigger(f, taskId) {
  const triggered = await f.environment.http.request('POST', `/api/cron-tasks/${taskId}/run${f_Q}`);
  assert.equal(triggered.status, 200, `手动触发应成功：HTTP ${triggered.status}`);
}

// 私有：创建任务并手动触发一次运行
async function f_createAndTrigger(f) {
  const taskId = await f_createTask(f);
  await f_trigger(f, taskId);
  return taskId;
}

async function f_abort(f, taskId) {
  return f.environment.http.request('POST', `/api/cron-tasks/${taskId}/abort${f_Q}`);
}

/**
 * 场景：首轮有一条失败用例，重跑该文件时用例在时限内通过——超时机制不应影响正常偏慢的重跑。
 * 输入：【文件】重跑目标文件在重跑启动前已能看到转通过标记；【命令】栈命令替身——静态检查段即时
 * 通过，覆盖率测试段退出码 1、一条失败 TAP（REQ-20261218-006 SPEC-03 修订接线）；
 * 【时钟】重跑自然结束后，再推进到该次重跑起点 + 时限 + 1 分钟。
 * 预期：重跑一轮即转通过，账本 ok、保留失败为空、不出现「重跑未取得结果」，自动登记 1 条转通过
 * Bug 且运行记录关联该单（BUG-20261216-006 随 REQ-20261215-001 修订）；越过时限后账本不再变化、
 * 没有第二次重跑。
 * 单号：BUG-20261204-006（EXPECT-04 验收条件 2）；BUG-20261216-006（登记口径修订）
 * BUG-20261217-009 修订：标记改在重跑启动钩子里写入——钩子在本例开板装配完成后触发，lite-fs 对
 * 临时目录的透传必已生效、标记落在真实磁盘；不再在用例开头写（装配尚未建立透传时写入会落在内存
 * 卷，上一例装配失败留下的透传状态会让本例误判标记已清理）。
 */
test('SC-BUG6-QA01 重跑在时限内转通过后越过时限不再终止或改写账本', async function testRerunWithinLimitNotKilledLater(t) {
  await f_mockClock(t);
  const { f, reruns, rerunStarts, ended } = await f_openRerunBoard(t, {
    npm: { exitCode: 1, stdout: f_TAP_FIRST_ROUND },
    onSpawn(count) { if (count === 1) fs.writeFileSync(f_MARKER, 'pass'); },
  });
  await f_createAndTrigger(f);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '重跑转通过后整轮应落账' }).toBe('ok');
  assert.equal(reruns.length, 1, '只应重跑一轮');
  const run = f_runs(f)[0];
  assert.deepEqual([run.test.ran, run.test.pass, run.test.fail], [true, 0, 1], '首轮 TAP 计数保持原值');
  assert.equal(run.rerun.rounds, 1, '重跑一轮即转通过');
  assert.deepEqual(run.rerun.passedOnRerun.map((p) => [p.name, p.round]), [[f_CASE_NAME, 1]], '该用例记为第 1 轮重跑转通过');
  assert.deepEqual(run.failures, [], '重跑转通过后没有保留失败');
  assert.doesNotMatch(run.summary, /未取得结果/, `时限内完成的重跑不得出现「未取得结果」：${run.summary}`);
  // BUG-20261216-006 修订：重跑转通过也是真实偶发失败，自动登记 1 条待接受 Bug（原「转通过不提
  // Bug」断言与 REQ-20261215-001 SPEC-01 冲突，随其实现转绿）
  assert.equal(f_bugDirs(f).length, 1, `重跑转通过后应自动登记 1 条 Bug（REQ-20261215-001）：${f_bugDirs(f).join(',')}`);
  assert.deepEqual(run.bugIds, f_bugDirs(f), '运行记录关联 Bug 字段应指向自动登记的转通过 Bug');
  assert.match(f.environment.fs.readTextFile(`${f_BUGS_DIR}/${f_bugDirs(f)[0]}/README.md`), /- 转通过用例：SC-B-01 无主失败用例/, 'Bug 正文应有「- 转通过用例」登记行记录转通过用例名');

  // 越过时限：已自然结束的重跑不会再被终止，账本保持原样（REQ-20261212-004：固定让路排空改等
  // 可观察条件——每轮尝试先让路再核对不变式，迟到的超时收尾若回归会在这里被观察到）
  await liteTimer.t_advanceMs(rerunStarts[0] + f_RERUN_LIMIT_MS + 60_000 - liteTimer.now());
  await expect.poll(async () => {
    const listed = await f_serverRoundTrip(f);
    return listed.status === 200 && ended.count === 1 && reruns.length === 1 && JSON.stringify(f_runs(f)[0]) === JSON.stringify(run);
  }, { timeout: 15_000, message: '越过时限后不得再终止或改写账本（重跑只结束一次、不出现第二轮、账本保持原样）' }).toBe(true);
  assert.equal(ended.count, 1, '重跑只启动过一次，也只结束过一次');
  assert.equal(reruns.length, 1, '越过时限后不再有重跑');
  assert.deepEqual(f_runs(f)[0], run, '越过时限后账本记录不得被改写');
});

/**
 * 场景：第一轮重跑挂住超时（未取得结果），第二轮重跑在时限内转通过。
 * 输入：【文件】重跑目标文件第一轮看不到标记（挂住），第二轮启动前标记写入（转通过）；【命令】栈命令
 * 替身——静态检查段即时通过，覆盖率测试段退出码 1、一条失败 TAP；【时钟】以每次重跑实际启动时刻为基准，
 * 第一轮推进到时限，第二轮完成后越过时限。
 * 预期：第一轮挂住的进程到时限被结束、摘要记第一轮未取得结果；第二轮转通过；整轮 ok、无保留失败，
 * 自动登记 1 条转通过 Bug 且运行记录关联该单（BUG-20261216-006 随 REQ-20261215-001 修订）；
 * 摘要不写第二轮未取得结果，也不写成已人工终止。
 * 单号：BUG-20261204-006（EXPECT-03 验收条件 1、2 / EXPECT-04 验收条件 2）；BUG-20261216-006（登记口径修订）
 * BUG-20261217-009 修订：标记状态改在重跑启动钩子里自持——第一轮启动前删标记（挂住）、第二轮启动前
 * 写标记（转通过），钩子在本例开板装配完成后触发、透传必已生效，标记必落在真实磁盘。原写法在用例
 * 开头删标记：上一例装配失败会让那次删除落在内存卷、真实标记残留，首轮重跑瞬间转通过，运行直接
 * ok，「运行应已落账本」的 running 基线永远等不到（2026-12-16 全量三次复现同一形态）。
 */
test('SC-BUG6-QA02 首轮重跑超时后第二轮在时限内转通过', async function testSecondRerunPassesAfterFirstTimeout(t) {
  await f_mockClock(t);
  const { f, reruns, rerunStarts, ended } = await f_openRerunBoard(t, {
    npm: { exitCode: 1, stdout: f_TAP_FIRST_ROUND },
    onSpawn(count) {
      if (count === 1) fs.rmSync(f_MARKER, { force: true }); // 第一轮必须挂住：启动前清掉上一例可能残留的标记
      if (count === 2) fs.writeFileSync(f_MARKER, 'pass'); // 第二轮启动前写入：转通过
    },
  });
  await f_createAndTrigger(f);
  await expect.poll(() => reruns.length, { timeout: 15_000, message: '首轮失败后应启动第一轮重跑' }).toBe(1);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '运行应已落账本' }).toBe('running');
  assert.equal(ended.count, 0, '基线：第一轮重跑挂住未结束');

  await liteTimer.t_advanceMs(rerunStarts[0] + f_RERUN_LIMIT_MS - liteTimer.now());
  // REQ-20261212-004：固定让路排空改等可观察条件——第一轮挂住的重跑进程在到时限后被结束
  await expect.poll(() => ended.count, { timeout: 15_000, message: '第一轮挂住的重跑进程应在到时限后被结束' }).toBe(1);
  await expect.poll(() => reruns.length, { timeout: 15_000, message: '第一轮未取得结果后应进入第二轮' }).toBe(2);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '第二轮转通过后整轮应落账' }).toBe('ok');

  const run = f_runs(f)[0];
  assert.equal(run.rerun.rounds, 2, '两轮重跑都执行过');
  assert.deepEqual(run.rerun.passedOnRerun.map((p) => [p.name, p.round]), [[f_CASE_NAME, 2]], '该用例记为第 2 轮重跑转通过');
  assert.deepEqual(run.failures, [], '第二轮转通过后没有保留失败');
  assert.match(run.summary, /第\s*1\s*轮[\s\S]*未取得结果/, `摘要应写明第一轮重跑未取得结果：${run.summary}`);
  assert.doesNotMatch(run.summary, /第\s*2\s*轮[\s\S]*未取得结果/, `第二轮取得了结果，摘要不得写第二轮未取得结果：${run.summary}`);
  assert.doesNotMatch(run.summary, /已人工终止/, '超时收口不是人工终止');
  // BUG-20261216-006 修订：重跑转通过也是真实偶发失败，自动登记 1 条待接受 Bug（原「转通过不提
  // Bug」断言与 REQ-20261215-001 SPEC-01 冲突，随其实现转绿）
  assert.equal(f_bugDirs(f).length, 1, `重跑转通过后应自动登记 1 条 Bug（REQ-20261215-001）：${f_bugDirs(f).join(',')}`);
  assert.deepEqual(run.bugIds, f_bugDirs(f), '运行记录关联 Bug 字段应指向自动登记的转通过 Bug');
  assert.match(f.environment.fs.readTextFile(`${f_BUGS_DIR}/${f_bugDirs(f)[0]}/README.md`), /- 转通过用例：SC-B-01 无主失败用例/, 'Bug 正文应有「- 转通过用例」登记行记录转通过用例名');
  assert.equal(run.stages.rerun.status, 'passed-after-rerun', '重跑阶段结论应为重跑后通过');

  await liteTimer.t_advanceMs(rerunStarts[1] + f_RERUN_LIMIT_MS + 60_000 - liteTimer.now());
  // 越过时限：最多两轮，不出现第三轮，账本保持原样（REQ-20261212-004：固定让路排空改等可观察条件）
  await expect.poll(async () => {
    const listed = await f_serverRoundTrip(f);
    return listed.status === 200 && reruns.length === 2 && JSON.stringify(f_runs(f)[0]) === JSON.stringify(run);
  }, { timeout: 15_000, message: '越过时限后不出现第三轮重跑、账本记录不得被改写' }).toBe(true);
  assert.equal(reruns.length, 2, '最多两轮，不出现第三轮');
  assert.deepEqual(f_runs(f)[0], run, '越过时限后账本记录不得被改写');
});

/**
 * 场景：失败重跑阶段用例挂住，用户在任务页点「终止」，之后重跑的时限才到——迟到的超时不得改写账本。
 * 输入：【文件】重跑目标文件挂住；【命令】栈命令替身——静态检查段即时通过，覆盖率测试段退出码 1、
 * 一条失败 TAP；【界面/API】没有运行时先调
 * 终止（应被拒），触发运行并进入挂住的重跑后调终止，再连续重复终止；【时钟】终止后推进到重跑时限之后。
 * 预期：没有运行时终止返回 409 且不产生账本；终止后挂住的重跑进程被结束，账本 aborted、摘要已人工终止、
 * 首轮计数保持原值、重跑阶段记已终止；越过时限后账本不变、不起第二轮、不提 Bug；重复终止返回 409。
 * 单号：BUG-20261204-006（EXPECT-01 验收条件 2 / EXPECT-03 迟到回调）
 * BUG-20261217-009 修订：标记改在重跑启动钩子里删除（与 QA02 同口径，状态自持、不依赖上一例
 * 的装配结果），用例开头的删除随之取消。
 */
test('SC-BUG6-QA03 重跑阶段人工终止后迟到的超时不改写账本', async function testAbortDuringRerunIgnoresLateTimeout(t) {
  await f_mockClock(t);
  const { f, reruns, rerunStarts, ended } = await f_openRerunBoard(t, {
    npm: { exitCode: 1, stdout: f_TAP_FIRST_ROUND },
    onSpawn(count) { if (count === 1) fs.rmSync(f_MARKER, { force: true }); },
  });
  const taskId = await f_createTask(f);
  const idle = await f_abort(f, taskId);
  assert.equal(idle.status, 409, `没有运行中的定时测试时终止应拒绝：HTTP ${idle.status} ${idle.text}`);
  assert.equal(idle.json.ok, false, '被拒的终止应返回失败标记');
  assert.match(idle.json.error, /没有运行中的定时测试/, `拒绝原因应说明没有运行中的定时测试：${idle.text}`);
  assert.deepEqual(f_runs(f), [], '被拒的终止不得产生运行记录');
  await f_trigger(f, taskId);
  await expect.poll(() => reruns.length, { timeout: 15_000, message: '首轮失败后应启动重跑' }).toBe(1);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '运行应已落账本' }).toBe('running');
  assert.equal(ended.count, 0, '基线：重跑挂住未结束');
  const before = f_runs(f)[0];
  assert.equal(before.test, null, '基线：运行中的记录尚未写入用例结果（结果在整轮结束时才落账）');

  // 输入：对挂住的重跑点「终止」
  const aborted = await f_abort(f, taskId);
  assert.equal(aborted.status, 200, `人工终止应成功：HTTP ${aborted.status} ${aborted.text}`);
  await expect.poll(() => ended.count, { timeout: 15_000, message: '终止后挂住的重跑进程应被结束' }).toBe(1);
  const run = f_runs(f)[0];
  assert.equal(run.status, 'aborted', '终止后该轮应记 aborted');
  assert.match(run.summary, /已人工终止/, `摘要应写明已人工终止：${run.summary}`);
  assert.equal(run.test, null, '人工终止不把任何用例结果计为通过或失败（与终止前一致）');
  assert.equal(run.stages.rerun.status, 'aborted', '重跑阶段应记已终止');

  const again = await f_abort(f, taskId);
  assert.equal(again.status, 409, `终止清账后重复终止应拒绝：HTTP ${again.status} ${again.text}`);

  // 迟到的超时：重跑时限在终止之后才到（REQ-20261212-004：固定让路排空改等可观察条件——迟到的
  // 超时收尾若回归会在这里被观察到）
  await liteTimer.t_advanceMs(rerunStarts[0] + f_RERUN_LIMIT_MS + 60_000 - liteTimer.now());
  await expect.poll(async () => {
    const listed = await f_serverRoundTrip(f);
    return listed.status === 200 && reruns.length === 1 && f_bugDirs(f).length === 0 && JSON.stringify(f_runs(f)[0]) === JSON.stringify(run);
  }, { timeout: 15_000, message: '终止后不得再起下一轮重跑、迟到的超时不得改写账本、人工终止不自动提 Bug' }).toBe(true);
  assert.equal(reruns.length, 1, '终止后不得再起下一轮重跑');
  assert.deepEqual(f_runs(f)[0], run, '迟到的超时不得改写已终止的账本记录');
  assert.deepEqual(f_bugDirs(f), [], '人工终止的运行不自动提 Bug');
});

/**
 * 场景：覆盖率测试段已经输出通过汇总、进程还没退出，此刻用户点「终止」——不得按通过落账。
 * 输入：【命令】栈命令替身（用户级 node，挂起形态）写出全量通过的 TAP 后挂起不退出；【界面/API】
 * 触发运行、等输出落定后调终止。
 * 预期：账本 aborted、摘要已人工终止、不写用例通过数、不提 Bug。
 * 单号：BUG-20261204-006（EXPECT-01 验收条件 2）
 */
test('SC-BUG6-QA04 全量已输出通过汇总但未退出时终止不按通过落账', async function testAbortAfterPassOutputStaysAborted(t) {
  let exited = false;
  const { f, reruns } = await f_openRerunBoard(t, {
    npm: { exitCode: 0, stdout: '', hang(proc) { proc.stdout.write(f_TAP_ALL_PASS); proc.on('exit', () => { exited = true; }); } },
  });
  const taskId = await f_createAndTrigger(f);
  // 全量测试的 TAP 起始行已被接收并落账（测试阶段记进行中），但进程尚未退出
  await expect.poll(() => f_runs(f)[0]?.stages?.test?.status, { timeout: 15_000, message: '全量测试输出应已被接收' }).toBe('running');

  const aborted = await f_abort(f, taskId);
  assert.equal(aborted.status, 200, `人工终止应成功：HTTP ${aborted.status} ${aborted.text}`);
  await expect.poll(() => exited, { timeout: 15_000, message: '终止后全量测试子进程应被结束' }).toBe(true);
  // REQ-20261212-004：固定让路排空改等可观察条件——等账本落为 aborted 再核对终止口径
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '终止后该轮应记 aborted' }).toBe('aborted');
  const run = f_runs(f)[0];
  assert.match(run.summary, /已人工终止/, `摘要应写明已人工终止：${run.summary}`);
  assert.equal(run.test ? run.test.pass : null, null, '人工终止不得把用例计为通过');
  assert.equal(reruns.length, 0, '终止后不得进入重跑');
  assert.deepEqual(f_bugDirs(f), [], '人工终止的运行不自动提 Bug');
});
