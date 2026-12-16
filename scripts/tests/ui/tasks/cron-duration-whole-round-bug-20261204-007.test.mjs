// BUG-20261204-007 定时测试整轮耗时：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 缺陷：scripts/lib/cron-tasks.mjs 在全量 npm test 进程退出后立刻计算 durationMs，失败用例重跑
//（node --test）与自动提 Bug 发生在该计算之后，终态落账、界面卡片/历史行、复制文本与自动 Bug
// 正文都显示只含全量段的偏小值；期望终态「耗时」＝整轮（finishedAt − startedAt，±1 秒）。
// 环境边界经 litenvi-node：npm 用户命令替身挂起全量进程（命令边界，不替换解析/归属/提 Bug 逻辑），
// 重跑进程替身经 mgr.command('node').t_onRun 闸门挂起；时钟边界经 node:module register hook 向
// scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽绑定，各阶段耗时用 t_advanceMs 手动推进（无真实睡眠）。
// 注意（BUG-20261204-006 合并后口径）：f_runNodeTest 给每轮重跑加了 10 分钟虚拟超时
//（RERUN_TIMEOUT_MS，超时整组终止并按「未取得结果」收口），所以每轮重跑的时钟推进必须小于
// 10 分钟并在超时前经闸门放行——本文件取每轮 5 分钟；若推进超过 10 分钟，超时先触发，
// 之后的闸门放行是无效操作，轮次会被提前收口、场景前提不再成立。
// 覆盖面：EXPECT-01（失败重跑轮 / 重跑转通过轮）与 EXPECT-04（历史记录不回写）；EXPECT-02 / 03
// 为行为不变规格，豁免理由见条目 test-cases.md。入口装配：atb serve（bin）+ 首页 /?project=/mock/project。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

// 时钟遮蔽注入（仅 cron-tasks.mjs；模块尚未创建时钩子静默不生效，红灯不受影响）
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_BUGS_DIR = `${i_BOARD_ROOT}/data/bugs`;
const f_EPOCH = Date.parse('2026-12-04T09:30:05.000Z'); // 现场实测那轮的开始时刻（虚拟时钟纪元）
const f_FULL_MS = 600_000;  // 全量 npm test 阶段：10 分钟
const f_RERUN_MS = 300_000; // 每轮失败重跑：5 分钟（小于每轮 10 分钟虚拟超时，放行先于超时触发）

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);
const f_runById = (f, id) => f_runs(f).find((r) => r && r.id === id) || null;
const f_bugDirs = (f) => f.environment.fs.listDir(f_BUGS_DIR).filter((n) => n.startsWith('BUG-')).sort();

// 首轮全量 TAP：一条无法归属的失败用例（进入重跑）；重跑轮仍失败与转通过的 TAP 同型
const f_TAP_FAIL = [
  'TAP version 13',
  'ok 1 - SC-OK-01 通过用例',
  'not ok 2 - SC-B-01 无法归属的失败用例',
  '  ---',
  "    code: 'ERR_ASSERTION'",
  '    message: 期望保存后重读为新值，实际仍为旧值',
  '    at: Test.<anonymous> (/mock/project/scripts/tests/orphan-case.test.mjs:8:3)',
  '  ...',
  '# tests 2',
  '# pass 1',
  '# fail 1',
  '',
].join('\n');
const f_TAP_RERUN_FAIL = [
  'TAP version 13',
  'not ok 1 - SC-B-01 无法归属的失败用例',
  '  ---',
  "    code: 'ERR_ASSERTION'",
  '    message: 期望保存后重读为新值，实际仍为旧值（重跑轮复现）',
  '    at: Test.<anonymous> (/mock/project/scripts/tests/orphan-case.test.mjs:8:3)',
  '  ...',
  '# tests 1',
  '# pass 0',
  '# fail 1',
  '',
].join('\n');
const f_TAP_RERUN_OK = [
  'TAP version 13',
  'ok 1 - SC-B-01 无法归属的失败用例',
  '# tests 1',
  '# pass 1',
  '# fail 0',
  '',
].join('\n');

// npm 用户命令替身：把全量进程停在挂起态（不发 exit/close），由测试推进虚拟时钟后放行。
// 命令边界替身：不替换解析、归属、提 Bug 等自研业务步骤。
function f_setupNpmGated(fs, calls, gate) {
  fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') { calls.push([...argv]); proc.emit('exit', 0, null); proc.emit('close', 0, null); return; } // REQ-20261209-001 两段编排：lint 段即时通过，闸门只挂测试段
      calls.push([...argv]);
      gate.push(proc);
    },
  });
}

// 放行挂起的全量进程：写入受控 TAP 后按给定退出码收尾
const f_releaseNpm = (gate, code, stdout) => {
  for (const proc of gate.splice(0)) {
    if (stdout) proc.stdout.write(stdout);
    proc.emit('exit', code, null);
    proc.emit('close', code, null);
  }
};

// 重跑进程替身：node --test 调用按序挂起（返回 Promise 闸门），测试推进时钟后按轮放行；
// 非测试进程（server / CLI）回落真实命令实现。
function f_setupRerunGated(t, calls) {
  const gates = [];
  const node = mgr.command('node');
  node.t_onRun((call) => {
    if (!call.argv.includes('--test')) return undefined;
    calls.push([...call.argv]);
    return new Promise((resolve) => gates.push(resolve));
  });
  t.after(() => {
    node.t_onRun(null);
    for (const resolve of gates.splice(0)) resolve({ status: 1, stdout: '', stderr: '' }); // 兜底放行
  });
  return gates;
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
}

const f_projectQuery = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;
const f_createTask = (f, body) => f.environment.http.request('POST', `/api/cron-tasks${f_projectQuery}`, body);
const f_triggerRun = (f, id) =>
  f.environment.http.request('POST', `/api/cron-tasks/${encodeURIComponent(id)}/run${f_projectQuery}`, {});

/**
 * 场景：失败重跑并自动提 Bug 的一轮——终态「耗时」应等于整轮（全量 10 分 + 两轮重跑各 5 分）。
 * 输入：【命令】npm 替身挂起全量、node --test 替身挂起重跑；【时钟】各阶段用 t_advanceMs 推进
 * （每轮重跑推进 5 分钟，先于 BUG-20261204-006 的每轮 10 分钟虚拟超时放行）；
 * 【接口】创建任务 + 手动「立即运行」；【界面】全局面板「定时测试结果」摘要卡。
 * 预期：账本终态 durationMs ≈ finishedAt − startedAt（±1 秒）＝1200000ms；摘要卡显示 20m0s；
 * 自动 Bug 正文「当次运行」行耗时与卡片一致；运行中不得提前写入 durationMs（EXPECT-03 口径）。
 * 单号 BUG-20261204-007（EXPECT-01）。
 * 缺陷形态（修复前）：durationMs 只含全量段（600000ms ≠ 整轮 1200000ms），卡片显示 10m0s；
 * 本单修复实现落地后本用例应转绿。 */
test('SC-01 重跑轮耗时覆盖整轮', async function test_SC_01_rerun_round_covers_whole_duration(t) {
  await f_mockClock(t);
  const npmCalls = [];
  const npmGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupNpmGated(fs, npmCalls, npmGate); } });
  const rerunGates = f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, '')); // 兜底放行：用例提前失败时让在途进程收尾
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), `创建定时任务应成功：HTTP ${created.status}`);
  const triggered = await f_triggerRun(f, created.json.task.id);
  assert.equal(triggered.status, 200, `手动运行接口应受理：HTTP ${triggered.status}`);
  const runId = triggered.json.runId;
  assert.ok(runId, '受理响应应给出 runId');
  // 全量阶段：挂起期间推进 10 分钟，再以失败 TAP（退出码 1）放行
  await expect.poll(() => npmGate.length, { timeout: 15_000, message: '全量 npm test 应进入挂起' }).toBe(1);
  await liteTimer.t_advanceMs(f_FULL_MS);
  f_releaseNpm(npmGate, 1, f_TAP_FAIL);
  // 第一轮重跑：挂起期间推进 5 分钟（先于每轮 10 分钟虚拟超时），再放行（仍失败）
  await expect.poll(() => rerunCalls.length, { timeout: 15_000, message: '失败应进入第一轮重跑' }).toBe(1);
  await liteTimer.t_advanceMs(f_RERUN_MS);
  rerunGates[0]({ status: 1, stdout: f_TAP_RERUN_FAIL, stderr: '' });
  // 第二轮重跑：挂起期间推进 5 分钟后放行；运行中账本不得提前写入 durationMs（EXPECT-03 现行口径）
  await expect.poll(() => rerunCalls.length, { timeout: 15_000, message: '仍失败应进入第二轮重跑' }).toBe(2);
  assert.equal(f_runById(f, runId).durationMs ?? null, null, '运行中不得提前写入 durationMs');
  await liteTimer.t_advanceMs(f_RERUN_MS);
  rerunGates[1]({ status: 1, stdout: f_TAP_RERUN_FAIL, stderr: '' });
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: '两轮重跑后应落入失败终态' }).toBe('failed');

  // 独立事实：账本终态记录（场景前提先行确认，耗时口径是本单断言点）
  const run = f_runById(f, runId);
  assert.equal(run.rerun.rounds, 2, '场景前提：失败用例应重跑两轮');
  assert.equal(f_bugDirs(f).length, 1, '场景前提：无法归属的失败应自动提 1 条 Bug');
  const wholeMs = Date.parse(run.finishedAt) - Date.parse(run.startedAt);
  assert.equal(wholeMs, f_FULL_MS + f_RERUN_MS * 2, `整轮时长应为全量 10 分 + 两轮重跑 10 分：${wholeMs}`);
  assert.ok(Math.abs((run.durationMs ?? -1) - wholeMs) <= 1000,
    `终态 durationMs 应等于整轮（finishedAt − startedAt）：durationMs=${run.durationMs}，整轮=${wholeMs}`);
  // 界面事实：全局面板摘要卡「耗时」显示整轮（先等卡片渲染出耗时字段，再断言数值）。
  // 页面 zh 往返翻译会把以 s 结尾的文本段按「◇ 秒」词条译回中文（i18n.js ZH_PATTERNS），
  // f_cronDuration 的「20m0s」在页面上实际渲染为「20m0 秒」；断言兼容两种形态，
  // 只要排除修复前只含全量段的「10m0s / 10m0 秒」即可。
  await f.page.locator('#btnGlobal').click();
  const cardHead = f.page.locator('#globalPanel [aria-label="定时测试结果"] [data-cron-latest] .cron-summary-head');
  let cardText = '';
  await expect.poll(async () => {
    cardText = String(await cardHead.textContent().catch(() => ''));
    return /耗时/.test(cardText) ? 'ready' : '';
  }, { timeout: 15_000, message: '摘要卡应渲染「耗时」字段' }).toBe('ready');
  assert.ok(/20m0(?:s| 秒)/.test(cardText), `摘要卡「耗时」应显示整轮 20m0s（页面渲染为「20m0 秒」同义）：${cardText.trim()}`);
  // 自动 Bug 正文：运行行「耗时」与卡片一致（同为整轮 1200000ms）
  const bugReadme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${f_bugDirs(f)[0]}/README.md`);
  const runLine = /当次运行：.*?耗时\s*(\d+)ms/.exec(bugReadme);
  assert.ok(runLine, `自动 Bug 正文应记录当次运行耗时：${bugReadme.slice(0, 300)}`);
  assert.ok(Math.abs(Number(runLine[1]) - wholeMs) <= 1000,
    `自动 Bug 正文的耗时（${runLine[1]}ms）应与卡片一致（整轮 ${wholeMs}ms）`);
});

/**
 * 场景：重跑转通过的一轮（终态 ok，REQ-20261215-001 起自动登记 1 条转通过 Bug）——整轮耗时同样要覆盖重跑段。
 * 输入：【命令】npm 替身挂起全量（失败 TAP）、重跑替身第一轮返回通过 TAP；【时钟】全量 10 分 +
 * 重跑 5 分（先于每轮 10 分钟虚拟超时放行，BUG-20261204-006 口径）。
 * 预期：status ok、rerun.rounds=1、自动登记 1 条转通过 Bug 且正文带「- 转通过用例」登记行；
 * 终态 durationMs ≈ finishedAt − startedAt（±1 秒）＝900000ms。
 * 单号 BUG-20261204-007（EXPECT-01，ok 终态分支）；BUG-20261216-006（登记口径随 REQ-20261215-001 修订）。
 * 缺陷形态（修复前）：durationMs 只含全量段（600000ms ≠ 整轮 900000ms）；本单修复实现落地后应转绿。 */
test('SC-02 重跑转通过轮耗时覆盖整轮', async function test_SC_02_rerun_passed_covers_whole_duration(t) {
  await f_mockClock(t);
  const npmCalls = [];
  const npmGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupNpmGated(fs, npmCalls, npmGate); } });
  const rerunGates = f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), `创建定时任务应成功：HTTP ${created.status}`);
  const triggered = await f_triggerRun(f, created.json.task.id);
  assert.equal(triggered.status, 200, `手动运行接口应受理：HTTP ${triggered.status}`);
  const runId = triggered.json.runId;
  await expect.poll(() => npmGate.length, { timeout: 15_000, message: '全量 npm test 应进入挂起' }).toBe(1);
  await liteTimer.t_advanceMs(f_FULL_MS);
  f_releaseNpm(npmGate, 1, f_TAP_FAIL);
  await expect.poll(() => rerunCalls.length, { timeout: 15_000, message: '失败应进入第一轮重跑' }).toBe(1);
  await liteTimer.t_advanceMs(f_RERUN_MS);
  rerunGates[0]({ status: 0, stdout: f_TAP_RERUN_OK, stderr: '' }); // 重跑第一轮即转通过
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: '重跑转通过应落通过终态' }).toBe('ok');

  const run = f_runById(f, runId);
  assert.equal(run.rerun.rounds, 1, '场景前提：应有一轮重跑');
  // BUG-20261216-006 修订：重跑转通过也是真实偶发失败，自动登记 1 条待接受 Bug（原「转通过不提
  // Bug」断言与 REQ-20261215-001 SPEC-01 冲突，随其实现转绿）
  assert.equal(f_bugDirs(f).length, 1, `重跑转通过后应自动登记 1 条 Bug（REQ-20261215-001）：${f_bugDirs(f).join(',')}`);
  assert.match(f.environment.fs.readTextFile(`${f_BUGS_DIR}/${f_bugDirs(f)[0]}/README.md`), /- 转通过用例：SC-B-01 无法归属的失败用例/, 'Bug 正文应有「- 转通过用例」登记行记录转通过用例名');
  const wholeMs = Date.parse(run.finishedAt) - Date.parse(run.startedAt);
  assert.equal(wholeMs, f_FULL_MS + f_RERUN_MS, `整轮时长应为全量 10 分 + 重跑 5 分：${wholeMs}`);
  assert.ok(Math.abs((run.durationMs ?? -1) - wholeMs) <= 1000,
    `终态 durationMs 应等于整轮（含重跑段）：durationMs=${run.durationMs}，整轮=${wholeMs}`);
});

/**
 * 场景：账本已有一条旧口径历史记录（12m38s，只含全量段）——修复后新跑一轮，历史记录逐字段不变，
 * 新记录的终态耗时为新口径整轮。
 * 输入：【文件】种子 runs.json 一条 failed 历史记录（durationMs=758000ms，取实测数值）；
 * 【命令】npm/重跑替身挂起；【时钟】全量 10 分 + 两轮重跑各 5 分（先于每轮 10 分钟虚拟超时放行，
 * BUG-20261204-006 口径）。
 * 预期：历史记录深比较不变（EXPECT-04）；本轮终态 durationMs ≈ finishedAt − startedAt（±1 秒）＝1200000ms。
 * 单号 BUG-20261204-007（EXPECT-04 + EXPECT-01 回归）。
 * 缺陷形态（修复前）：本轮 durationMs 只含全量段（600000ms ≠ 整轮 1200000ms）；本单修复实现落地后应转绿。 */
test('SC-03 新口径落账不回写历史记录', async function test_SC_03_history_record_not_rewritten(t) {
  await f_mockClock(t);
  const f_OLD_RUN = {
    id: 'cr-seedold-0001',
    taskId: 'ct-seedold',
    taskName: '昨日全量',
    triggerAt: '2026-12-03T09:30:05.000Z',
    startedAt: '2026-12-03T09:30:05.000Z',
    finishedAt: '2026-12-03T09:42:43.000Z',
    status: 'failed',
    exitCode: 1,
    durationMs: 758_000, // 12m38s：旧口径只含全量段的历史值，修复后必须原样保留
    lint: { ok: true, error: '' },
    test: { ran: true, pass: 300, fail: 269, output: '' },
    summary: 'npm test 失败（历史旧口径记录）',
    failures: [],
    excludedCount: 0,
    bugIds: [],
    rerun: { rounds: 2, passedOnRerun: [], output: '' },
  };
  const npmCalls = [];
  const npmGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, {
    seed(filesystem) {
      filesystem.writeFileSync(f_RUNS_FILE, JSON.stringify({ version: 1, runs: [f_OLD_RUN], deferrals: [], skipped: [] }));
    },
    setup({ fs }) { f_setupNpmGated(fs, npmCalls, npmGate); },
  });
  const rerunGates = f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), `创建定时任务应成功：HTTP ${created.status}`);
  const triggered = await f_triggerRun(f, created.json.task.id);
  assert.equal(triggered.status, 200, `手动运行接口应受理：HTTP ${triggered.status}`);
  const runId = triggered.json.runId;
  await expect.poll(() => npmGate.length, { timeout: 15_000, message: '全量 npm test 应进入挂起' }).toBe(1);
  await liteTimer.t_advanceMs(f_FULL_MS);
  f_releaseNpm(npmGate, 1, f_TAP_FAIL);
  // 仍失败会自动进入下一轮：两轮重跑各挂起、推进 5 分钟后放行（先于每轮 10 分钟虚拟超时）
  await expect.poll(() => rerunCalls.length, { timeout: 15_000, message: '失败应进入第一轮重跑' }).toBe(1);
  await liteTimer.t_advanceMs(f_RERUN_MS);
  rerunGates[0]({ status: 1, stdout: f_TAP_RERUN_FAIL, stderr: '' });
  await expect.poll(() => rerunCalls.length, { timeout: 15_000, message: '仍失败应进入第二轮重跑' }).toBe(2);
  await liteTimer.t_advanceMs(f_RERUN_MS);
  rerunGates[1]({ status: 1, stdout: f_TAP_RERUN_FAIL, stderr: '' });
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: '两轮重跑后应落入失败终态' }).toBe('failed');

  // EXPECT-04：历史记录逐字段不变（含旧口径 durationMs）
  assert.deepEqual(f_runById(f, f_OLD_RUN.id), f_OLD_RUN, '历史记录不得被改写（含旧口径 durationMs）');
  // 本轮新口径：终态耗时为整轮
  const run = f_runById(f, runId);
  assert.equal(run.rerun.rounds, 2, '场景前提：失败用例应重跑两轮');
  const wholeMs = Date.parse(run.finishedAt) - Date.parse(run.startedAt);
  assert.equal(wholeMs, f_FULL_MS + f_RERUN_MS * 2, `整轮时长应为全量 10 分 + 两轮重跑 10 分：${wholeMs}`);
  assert.ok(Math.abs((run.durationMs ?? -1) - wholeMs) <= 1000,
    `终态 durationMs 应等于整轮：durationMs=${run.durationMs}，整轮=${wholeMs}`);
});
