// BUG-20261204-006 定时测试失败用例重跑无超时：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 覆盖面：单个文件的重跑挂住不退出时，未到时限不提前判超时；超过时限后挂住的重跑进程被结束、该轮
// 按「未取得结果」处理，两轮后整轮正常落账，摘要与自动提 Bug 沿用既有口径（EXPECT-03 / EXPECT-04）；
// 重跑子进程同时以独立进程组启动（EXPECT-01 机制面在重跑阶段的落点，终止 / 超时才能整组结束）。
// 环境边界经 litenvi-node：栈命令替身按段分支回应（REQ-20261218-006 SPEC-03 修订接线——静态检查
// 段 eslint 替身即时通过；覆盖率测试段栈命令经 node 命令钩子装配受控 TAP 与退出码，命令边界替身，
// 不替换归属、重跑、提 Bug 逻辑）；重跑的 node --test 不打桩，交给内置虚拟测试运行器真实执行挂住的
// 用例（不登记用户级 node 替身——它按 PATH 序遮蔽系统 node，会让重跑落到替身而不是真实运行器）；
// 时钟边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生）；ATB_CRON_TICK_MS=170 加速到期检查。 挂住的用例文件放真实临时目录（经 sourceDirectories 排除出内存卷，用例结束即删除）：内置虚拟测试 运行器在 Worker 里执行测试文件，读不到内存卷里的文件。
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

// 到期节奏加速：原生环境旋钮（创建期读取），只压缩等待、行为语义不变（170ms 为无已知到点时的
// 兜底节奏取值）。场景隔离改用「每小时单到点分钟」任务（7 * * * *，创建时刻 10:00:30 所在分钟
// 不回溯，窗口内到点分钟为 10:07）：REQ-20261208-006 调度器改按下一到点时刻自排后，每分钟任务
// 在两轮重跑超时收尾的同一推进窗口就会把收尾时刻当成未处理的到点分钟立即另起新运行，污染
// 「最多两轮」的进程计数；单到点分钟任务的下一次到点在 11:07，落在观测窗口之外（原「170 不
// 整除重跑时限」的相位错开法对按到点自排的调度器不再成立，2026-12-10 REQ-20261209-001 第 2 次
// 交回分析适配：只改装配与等待方式，断言值全部不变）
const f_originalTick = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_originalTick === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_originalTick;
});
process.env.ATB_CRON_TICK_MS = '170';

// 单个文件一次重跑的时限（README EXPECT-03）：10 分钟，与仓库里「整个测试文件一次运行」的既有上限同值
const f_RERUN_LIMIT_MS = 10 * 60_000;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_BUGS_DIR = `${i_BOARD_ROOT}/data/bugs`;
const f_EPOCH = Date.parse('2026-11-25T10:00:30.000Z');
const f_MSG_FIRST = '期望按更新时间倒序，实际按创建顺序';

// 挂住的重跑目标文件：同名用例挂住不退出（保活定时器让进程不会自行结束）。此时尚未进入内存世界，
// 临时目录落在真实磁盘；用例经 sourceDirectories 把它排除出内存卷。
const f_HANG_DIR = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bug6-rerun-hang-')));
const f_HANG_FILE = path.join(f_HANG_DIR, 'orphan-case.test.mjs');
fs.writeFileSync(f_HANG_FILE, [
  "import { test } from 'node:test';",
  '',
  "test('SC-B-01 无主失败用例', async function testHung() {",
  '  setInterval(() => {}, 1000);',
  '  await new Promise(() => {});',
  '});',
  '',
].join('\n'));

// 首轮全量 TAP：一条无法归属的失败用例（进入重跑）
const f_TAP_FIRST_ROUND = [
  'TAP version 13',
  'not ok 1 - SC-B-01 无主失败用例',
  '  ---',
  "    code: 'ERR_ASSERTION'",
  `    message: ${f_MSG_FIRST}`,
  `    at: Test.<anonymous> (${f_HANG_FILE}:8:3)`,
  '  ...',
  '# tests 1',
  '# pass 0',
  '# fail 1',
  '',
].join('\n');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
const f_bugDirs = (f) => f.environment.fs.listDir(f_BUGS_DIR).filter((n) => n.startsWith('BUG-')).sort();

// 栈命令替身装配（REQ-20261218-006 SPEC-03 两段命令形态）：eslint 用户替身回应静态检查段（清单
// 声明的 lint 脚本步骤，即时通过）。覆盖率测试段的受控回包由用例内的 node 命令钩子交付
//（见 SC-BUG6-06 的 setup）——这里刻意不登记用户级 node 替身：用户级条目会按 PATH 序遮蔽系统
// node，重跑闸门的 runBuiltin 会落到替身而不是内置虚拟测试运行器，挂住用例无法真实执行。
function f_setupStackStubs(options) {
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // 清单声明脚本：生产侧不读脚本名，lint 步骤取自栈 lint 方法
  mgr.t_defineUserCommand('eslint', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      proc.emit('exit', 0, null); proc.emit('close', 0, null); // 静态检查段即时通过（REQ-20261218-006 SPEC-03：栈目录命令）
    },
  });
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

// 私有：真实事件循环让路——向服务端发一次真实定时任务列表请求，经真实回环 socket 往返让出事件
// 循环（REQ-20261212-004：不再用裸 setImmediate 让路排空）。被测的迟到收尾若存在（如未随自然
// 结束清除的超时定时器），会在往返期间落定，随后的观察条件与断言才能如实核对；不按真实时间等待。
async function f_serverRoundTrip(f) {
  return f.environment.http.request('GET', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
}

/**
 * 场景：首轮有一条失败用例，重跑该文件时用例挂住不退出——未到时限不提前超时；超过时限后挂住的重跑
 * 进程被结束、该轮按「未取得结果」处理，两轮后整轮落账为失败，摘要与自动提 Bug 沿用既有口径。
 * 输入：【文件】真实临时目录里的挂住用例文件 orphan-case.test.mjs；【命令】栈命令替身——静态检查段
 * 即时通过，覆盖率测试段退出码 1、一条失败 TAP（REQ-20261218-006 SPEC-03 修订接线）；【时钟】推进到触发分钟，之后以每次重跑实际启动时刻（spawn 回调里读取的虚拟时钟）为
 * 基准，依次推进到 基准+时限−1 秒、再过 2 秒、第二轮基准+时限+2 秒（时限属于单次重跑本身，
 * 从该次重跑实际启动起算——README EXPECT-03 口径；不能拿触发分钟后的当前时钟当基准）。
 * 预期：未到时限时重跑进程仍在、账本 running；到时限后两次挂住的重跑都被结束；账本 failed、摘要含两轮
 * 「重跑未取得结果」、保留首轮错误；自动 Bug 记录首轮错误；全局面板摘要可见该说明。
 * 单号：BUG-20261204-006（EXPECT-03 / EXPECT-04）
 */
test('SC-BUG6-06 重跑挂住超过时限后按未取得结果收口并结束进程', async function testRerunTimeoutEndsHungProcess(t) {
  t.after(() => { fs.rmSync(f_HANG_DIR, { recursive: true, force: true }); });
  await f_mockClock(t);
  const reruns = [];
  const rerunStarts = []; // 每次重跑 spawn 时的虚拟时钟时刻 = 该次重跑时限的实际起点
  const ended = { count: 0 };
  const f = await i_openBoard(t, {
    sourceDirectories: [f_HANG_DIR],
    setup({ fs }) {
      const stubs = { fs, exitCode: 1, stdout: f_TAP_FIRST_ROUND };
      f_setupStackStubs(stubs);
      const node = mgr.command('node'); // 系统命令条目（无用户级 node 替身遮蔽）
      node.t_onRun((call, runBuiltin) => {
        if (call.argv.includes('--experimental-test-coverage')) { // 覆盖率段（栈命令，REQ-20261218-006 SPEC-03）：装配受控回包，不进重跑闸门
          return { status: stubs.exitCode, stdout: stubs.stdout || '', stderr: '' };
        }
        if (!call.argv.includes('--test')) return undefined; // 其余 node 调用：回落真实实现
        reruns.push([...call.argv]);
        rerunStarts.push(liteTimer.now()); // 实现的时限定时器与 spawn 同步注册，起点即此刻虚拟时钟
        const running = runBuiltin(); // 重跑不打桩：交给内置虚拟测试运行器真实执行挂住的用例
        const onEnded = () => { ended.count += 1; }; // 该次重跑进程结束时才会结算
        running.then(onEnded, onEnded);
        return running;
      });
      t.after(() => node.t_onRun(null));
    },
  });
  assert.deepEqual(f_runs(f), [], '触发前没有运行记录');
  assert.deepEqual(f_bugDirs(f), [], '触发前没有自动登记的 Bug');
  const created = await f.environment.http.request('POST', `/api/cron-tasks?project=${encodeURIComponent(i_PROJECT_ROOT)}`, { name: '夜间全量测试', cron: '7 * * * *', enabled: true });
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);

  // 输入：推进到触发分钟（10:07:00，见文件头场景口径），首轮失败后进入重跑；重跑进程挂住
  await liteTimer.t_advanceMs(391_000);
  await expect.poll(() => reruns.length, { timeout: 15_000, message: '首轮失败后应启动重跑' }).toBe(1);
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '运行应已落账本' }).toBe('running');
  assert.ok(reruns[0].includes(f_HANG_FILE), `重跑应针对首轮失败的文件：${JSON.stringify(reruns[0])}`);
  // 预期 0（EXPECT-01 机制面）：重跑的 node --test 同样以独立进程组启动——终止与超时都要按进程组
  // 整组结束，只杀一层会把测试文件执行进程留成孤儿（现场遗留即此形态）。按重跑形态实参定位
  //（--test-name-pattern；覆盖率段栈命令同样带 --test，须排除错配）
  const rerunSpawn = liteChildProcess.t_calls().find((call) => call.command === 'node' && call.args.includes('--test-name-pattern'));
  assert.ok(rerunSpawn, '重跑 node --test 的 spawn 调用应出现在进程门面调用账本中');
  assert.equal(rerunSpawn.options.detached, true, `重跑子进程应以独立进程组启动（spawn detached）：${JSON.stringify(rerunSpawn.options)}`);
  assert.equal(ended.count, 0, '基线：挂住的重跑进程此刻仍在运行');

  // 预期 1：未到时限不得提前结束重跑、不得提前判超时（时限从重跑实际启动时刻起算；
  // 重跑在触发分钟的到期结算内就启动了，比初始推进结束时的当前时钟早，不能拿当前时钟当基准）
  await liteTimer.t_advanceMs(rerunStarts[0] + f_RERUN_LIMIT_MS - 1_000 - liteTimer.now());
  // 预期 1：未到时限不得提前结束重跑、不得提前判超时（REQ-20261212-004：固定让路排空改等可观察
  // 条件——每轮尝试先让路再核对不变式，提前收尾若回归会在这里被观察到）
  await expect.poll(async () => {
    const listed = await f_serverRoundTrip(f);
    return listed.status === 200 && ended.count === 0 && reruns.length === 1 && f_runs(f)[0]?.status === 'running';
  }, { timeout: 15_000, message: `未到时限（${f_RERUN_LIMIT_MS - 1_000}ms）不得提前结束重跑进程、不得提前判超时或开始下一轮` }).toBe(true);
  assert.equal(ended.count, 0, `未到时限（${f_RERUN_LIMIT_MS - 1_000}ms）不得提前结束重跑进程`);
  assert.equal(f_runs(f)[0].status, 'running', '未到时限时整轮应仍在运行');
  assert.equal(reruns.length, 1, '未到时限时不应开始下一轮重跑');

  // 预期 2：超过时限后，挂住的重跑进程被结束（REQ-20261212-004：固定让路排空改等可观察条件）
  await liteTimer.t_advanceMs(2_000);
  await expect.poll(() => ended.count, { timeout: 15_000, message: `单个文件的重跑超过时限 ${f_RERUN_LIMIT_MS}ms 后，挂住的重跑进程应被结束` }).toBe(1);

  // 预期 3：按既有口径进入第二轮重跑，同样超时收口；最多两轮
  await expect.poll(() => reruns.length, { timeout: 15_000, message: '第一轮未取得结果后应进入第二轮重跑' }).toBe(2);
  // 推进到第二轮重跑自身的到期点为止：超时收口在到点即发生，不再多推余量。7 * * * * 下运行收尾
  // 后的下一个到点分钟在 11:07（见文件头场景口径），收尾不会在同一推进窗口拉起新一轮 cron 运行，
  // 这里「最多两轮」的进程计数只含本轮重跑
  await liteTimer.t_advanceMs(rerunStarts[1] + f_RERUN_LIMIT_MS - liteTimer.now());
  // 预期 3：第二轮挂住的重跑进程同样在时限后被结束（REQ-20261212-004：固定让路排空改等可观察条件）
  await expect.poll(() => ended.count, { timeout: 15_000, message: '第二轮挂住的重跑进程同样应在时限后被结束' }).toBe(2);
  assert.equal(reruns.length, 2, '最多重跑两轮，不得出现第三轮');
  await expect.poll(() => f_runs(f)[0]?.status, { timeout: 15_000, message: '两轮都超时后整轮应落账结束，不再停在运行中' }).toBe('failed');

  // 预期 4：落账口径——沿用「重跑未取得结果」，相关用例按仍失败处理
  const run = f_runs(f)[0];
  assert.equal(run.exitCode, 1, '首轮真实退出码不改写');
  assert.deepEqual([run.test.ran, run.test.pass, run.test.fail], [true, 0, 1], '首轮 TAP 计数保持原值');
  assert.equal(run.rerun.rounds, 2, '两轮重跑都执行过');
  assert.deepEqual(run.rerun.passedOnRerun, [], '挂住的重跑没有取得结果，不得把用例计为通过');
  assert.equal(run.failures.length, 1, '最终保留一条失败用例');
  assert.equal(run.failures[0].name, 'SC-B-01 无主失败用例', '保留的仍是首轮那条失败用例');
  assert.equal(run.failures[0].message, f_MSG_FIRST, '未取得新的用例结果时保留首轮错误信息');
  assert.equal(run.failures[0].rerunRounds, 2, '该用例参与了两轮重跑');
  assert.match(run.summary, /第\s*1\s*轮[\s\S]*重跑[\s\S]*未取得结果/, `摘要应写明第一轮重跑未取得结果：${run.summary}`);
  assert.match(run.summary, /第\s*2\s*轮[\s\S]*重跑[\s\S]*未取得结果/, `摘要应写明第二轮重跑未取得结果：${run.summary}`);
  assert.doesNotMatch(run.summary, /已人工终止/, '超时收口不是人工终止，摘要不得写成已人工终止');

  // 预期 5：自动提 Bug 沿用既有口径——为仍失败的用例登记一条 Bug，记录首轮错误
  const bugs = f_bugDirs(f);
  assert.equal(bugs.length, 1, `仍失败的用例应恰自动登记 1 条 Bug：${bugs.join(',')}`);
  const readme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${bugs[0]}/README.md`);
  assert.match(readme, new RegExp(f_MSG_FIRST.slice(0, 12)), 'Bug 应记录首轮失败信息');
  assert.deepEqual(run.bugIds, [bugs[0]], `账本应关联自动 Bug 单号：${JSON.stringify(run.bugIds)}`);

  // 预期 6：用户在全局面板看到的结果摘要含「重跑未取得结果」说明
  await f.page.locator('#btnGlobal').click();
  const summary = f.page.locator('[aria-label="定时测试结果"] .cron-run-summary-text');
  await expect(summary, '全局面板摘要应可见「重跑未取得结果」说明').toContainText(/重跑[\s\S]*未取得结果/);
});
