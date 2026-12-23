// BUG-20261204-007 定时测试整轮耗时：QA 补充路径分支用例（AI 测试轮，只增用例）。
// 与同目录 cron-duration-whole-round-bug-20261204-007.test.mjs 的三条已确认用例互补，覆盖它们没走到的分支：
// 全量直接通过（无重跑）、任务行 / 历史行 / 复制文本三个显示点、运行中「—」、重跑超时收口、lint 失败提 Bug、
// 输出截断提 Bug、覆盖率命令启动失败、人工终止后迟到回调、跨天、多文件分组重跑。断言口径与已确认用例一致：
// 终态 durationMs ≈ finishedAt − startedAt（±1 秒）。
// 环境边界经 litenvi-node：栈命令替身按段分支挂起与放行（REQ-20261218-006 SPEC-03 修订接线——静态
// 检查段 eslint 形态、覆盖率测试段 node 栈命令形态；lint 失败 / 输出截断 / 启动失败三个分支的注入点
// 相应改为独立段：静态检查段失败（SC-QA-05）、覆盖率命令输出截断（SC-QA-06）、覆盖率命令启动失败
//（SC-QA-07））、node --test 替身闸门挂起重跑、
// scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生），各阶段耗时用 t_advanceMs 推进。 每轮重跑推进 5 分钟，先于 BUG-20261204-006 的每轮 10 分钟虚拟超时放行（超时场景用例除外，它就是要触发超时）。 入口装配：atb serve（bin）+ 首页 /?project=/mock/project。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_clipboard, i_openBoard } from '../../lib/lite-board.mjs';

const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_BUGS_DIR = `${i_BOARD_ROOT}/data/bugs`;
const f_EPOCH = Date.parse('2026-12-04T09:30:05.000Z'); // 现场实测那轮的开始时刻（虚拟时钟纪元）
const f_FULL_MS = 600_000;       // 覆盖率测试段（或静态检查段）：10 分钟
const f_RERUN_MS = 300_000;      // 每轮失败重跑：5 分钟（小于每轮 10 分钟虚拟超时）
const f_TOLERANCE_MS = 1000;     // README 验收：耗时与 finishedAt − startedAt 误差 1 秒以内
const f_RERUN_TIMEOUT_MS = 10 * 60_000; // BUG-20261204-006：每轮重跑的虚拟超时

const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? JSON.parse(f.environment.fs.readTextFile(f_RUNS_FILE)).runs : []);
const f_runById = (f, id) => f_runs(f).find((r) => r && r.id === id) || null;
const f_bugDirs = (f) => f.environment.fs.listDir(f_BUGS_DIR).filter((n) => n.startsWith('BUG-')).sort();
const f_wholeMs = (run) => Date.parse(run.finishedAt) - Date.parse(run.startedAt);
// 与已确认用例同一断言口径：终态 durationMs 与整轮（finishedAt − startedAt）相差不超过 1 秒
const f_assertWhole = (run, expectedMs, label) => {
  const wholeMs = f_wholeMs(run);
  assert.equal(wholeMs, expectedMs, `${label}：整轮时长应为 ${expectedMs}ms：${wholeMs}`);
  assert.ok(Math.abs((run.durationMs ?? -1) - wholeMs) <= f_TOLERANCE_MS,
    `${label}：终态 durationMs 应等于整轮：durationMs=${run.durationMs}，整轮=${wholeMs}`);
};

const f_TAP_OK = ['TAP version 13', 'ok 1 - SC-OK-01 通过用例', '# tests 1', '# pass 1', '# fail 0', ''].join('\n');
// 首轮全量 TAP：一条无法归属的失败用例（进入重跑）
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
const f_TAP_RERUN_OK = [
  'TAP version 13',
  'ok 1 - SC-B-01 无法归属的失败用例',
  '# tests 1',
  '# pass 1',
  '# fail 0',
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
// 首轮全量 TAP：两条无法归属的失败用例分布在不同文件（重跑按文件分组，每轮两组进程）
const f_TAP_FAIL_TWO_FILES = [
  'TAP version 13',
  'not ok 1 - SC-B-01 甲文件的失败用例',
  '  ---',
  "    code: 'ERR_ASSERTION'",
  '    message: 甲文件失败',
  '    at: Test.<anonymous> (/mock/project/scripts/tests/file-a.test.mjs:8:3)',
  '  ...',
  'not ok 2 - SC-B-02 乙文件的失败用例',
  '  ---',
  "    code: 'ERR_ASSERTION'",
  '    message: 乙文件失败',
  '    at: Test.<anonymous> (/mock/project/scripts/tests/file-b.test.mjs:5:3)',
  '  ...',
  '# tests 2',
  '# pass 0',
  '# fail 2',
  '',
].join('\n');
// 重跑 TAP：与所在文件无关，两条都报失败（每个分组进程只认得自己文件里那条用例名）
const f_TAP_RERUN_FAIL_TWO = [
  'TAP version 13',
  'not ok 1 - SC-B-01 甲文件的失败用例',
  '  ---',
  "    code: 'ERR_ASSERTION'",
  '    message: 甲文件失败（重跑轮复现）',
  '    at: Test.<anonymous> (/mock/project/scripts/tests/file-a.test.mjs:8:3)',
  '  ...',
  'not ok 2 - SC-B-02 乙文件的失败用例',
  '  ---',
  "    code: 'ERR_ASSERTION'",
  '    message: 乙文件失败（重跑轮复现）',
  '    at: Test.<anonymous> (/mock/project/scripts/tests/file-b.test.mjs:5:3)',
  '  ...',
  '# tests 2',
  '# pass 0',
  '# fail 2',
  '',
].join('\n');
// lint 失败：非零退出且没有任何 TAP 行
const f_LINT_ERROR_OUTPUT = [
  '/mock/project/scripts/lib/demo.mjs',
  '  3:5  error  demo is not defined  no-undef',
  '',
  '✖ 1 problem (1 error, 0 warnings)',
  '',
].join('\n');
// 输出截断：超过保存上限（12 万字符）且保存范围内没有任何用例行
const f_TRUNCATED_OUTPUT = Array.from({ length: 6000 }, (_, i) => `  ${i}:1  error  too many errors  no-undef`).join('\n');

// 栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）：把被闸门的段停在挂起态（不发 exit/close），
// 由测试推进虚拟时钟后放行（命令边界替身）。gate 挂覆盖率测试段（栈目录 node 命令）；lintGate 非空时
// 挂静态检查段（清单 lint 脚本步骤 eslint 形态），否则静态检查段即时通过。
function f_setupStackGated(fs, gate, lintGate = null) {
  fs.writeTextFile('/mock/project/package.json', JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // 清单声明脚本：生产侧不读脚本名，lint 步骤取自栈 lint 方法
  mgr.t_defineUserCommand('eslint', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (lintGate) { lintGate.push(proc); return; } // SC-QA-05：闸门挂静态检查段（lint 失败在检查段触发）
      proc.emit('exit', 0, null); proc.emit('close', 0, null); // 静态检查段即时通过（REQ-20261218-006 SPEC-03：栈目录命令）
    },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
 // REQ-20261218-006 SPEC-03：node 替身回应覆盖率测试段（栈目录命令），闸门只挂该段
      gate.push(proc);
      },
  });
}

// 放行挂起的全量进程：写入受控输出后按给定退出码收尾
const f_releaseNpm = (gate, code, stdout) => {
  for (const proc of gate.splice(0)) {
    if (stdout) proc.stdout.write(stdout);
    proc.emit('exit', code, null);
    proc.emit('close', code, null);
  }
};

// 重跑进程替身：node --test 调用按序挂起（Promise 闸门），测试推进时钟后按轮放行；非测试进程回落真实实现
function f_setupRerunGated(t, calls) {
  const gates = [];
  const node = mgr.command('node');
  node.t_onRun((call) => {
    if (!call.argv.includes('--test') || call.argv.includes('--experimental-test-coverage')) return undefined; // 覆盖率段（栈命令，REQ-20261218-006 SPEC-03）不进重跑闸门，交回命令替身
    calls.push([...call.argv]);
    return new Promise((resolve) => gates.push(resolve));
  });
  t.after(() => {
    node.t_onRun(null);
    for (const resolve of gates.splice(0)) resolve({ status: 1, stdout: '', stderr: '' }); // 兜底放行
  });
  return gates;
}

// 时钟：lite-timer 从固定纪元 mock（虚拟时钟），用例结束卸载
async function f_mockClock(t, epoch = f_EPOCH) {
  liteTimer.t_mock({ now: epoch });
  t.after(() => { liteTimer.t_unmock(); });
}

const f_projectQuery = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;
const f_createTask = (f, body) => f.environment.http.request('POST', `/api/cron-tasks${f_projectQuery}`, body);
const f_triggerRun = (f, id) =>
  f.environment.http.request('POST', `/api/cron-tasks/${encodeURIComponent(id)}/run${f_projectQuery}`, {});

// 创建任务并手动触发一次运行，返回 runId
async function f_createAndTrigger(f) {
  const created = await f_createTask(f, { name: '夜间全量测试', cron: '30 2 * * *', enabled: true });
  assert.ok([200, 201].includes(created.status), `创建定时任务应成功：HTTP ${created.status}`);
  const triggered = await f_triggerRun(f, created.json.task.id);
  assert.equal(triggered.status, 200, `手动运行接口应受理：HTTP ${triggered.status}`);
  assert.ok(triggered.json.runId, '受理响应应给出 runId');
  return triggered.json.runId;
}

// 等覆盖率测试段进入挂起，推进 10 分钟后按给定输出与退出码放行
async function f_fullStage(npmGate, code, stdout) {
  await expect.poll(() => npmGate.length, { timeout: 15_000, message: '覆盖率测试段应进入挂起' }).toBe(1);
  await liteTimer.t_advanceMs(f_FULL_MS);
  f_releaseNpm(npmGate, code, stdout);
}

// SC-QA-05 驱动（REQ-20261218-006 SPEC-03 分段语义）：等静态检查段进入挂起，推进 10 分钟后按给定
// 输出与退出码放行——lint 失败改在静态检查段独立触发（旧形态经「npm test 前置检查」，两段编排后
// 静态检查是独立命令段）
async function f_lintStage(lintGate, code, stdout) {
  await expect.poll(() => lintGate.length, { timeout: 15_000, message: '静态检查段应进入挂起' }).toBe(1);
  await liteTimer.t_advanceMs(f_FULL_MS);
  f_releaseNpm(lintGate, code, stdout);
}

// 等第 index 轮（从 1 数）重跑进入挂起，推进 5 分钟后按给定结果放行
async function f_rerunStage(rerunCalls, rerunGates, index, code, stdout) {
  await expect.poll(() => rerunCalls.length, { timeout: 15_000, message: `重跑应进入第 ${index} 轮` }).toBe(index);
  await liteTimer.t_advanceMs(f_RERUN_MS);
  rerunGates[index - 1]({ status: code, stdout, stderr: '' });
}

async function f_openCronTab(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
}
const f_taskRow = (f, name) => f.page.locator('#runsView [data-task-id]').filter({ hasText: name });
// 全局面板「定时测试结果」区
const f_globalRegion = (f) => f.page.locator('#globalPanel [aria-label="定时测试结果"]');

/**
 * 场景：全量测试直接通过、没有失败用例的一轮（EXPECT-02「无失败轮次口径不变」）。
 * 输入：【命令】npm 替身挂起全量后以通过 TAP、退出码 0 放行；【时钟】全量推进 10 分钟。
 * 预期：终态 ok、不重跑、不提 Bug；durationMs＝600000ms，与 finishedAt − startedAt 相差不超过 1 秒；
 * 全局面板摘要卡「耗时」显示 10m0s（页面 zh 往返翻译渲染为「10m0 秒」）。
 * 单号 BUG-20261204-007（EXPECT-02）。
 * 单号：BUG-20261204-007。 */
test('SC-QA-01 全量直接通过的一轮耗时等于全量阶段', async function test_SC_QA_01_pass_without_rerun_duration(t) {
  await f_mockClock(t);
  const npmGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackGated(fs, npmGate); } });
  f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const runId = await f_createAndTrigger(f);
  await f_fullStage(npmGate, 0, f_TAP_OK);
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: '全量通过应落通过终态' }).toBe('ok');

  const run = f_runById(f, runId);
  assert.equal(run.rerun.rounds, 0, '场景前提：没有失败用例不应重跑');
  assert.equal(rerunCalls.length, 0, '场景前提：不应启动重跑进程');
  assert.equal(f_bugDirs(f).length, 0, '场景前提：全量通过不提 Bug');
  f_assertWhole(run, f_FULL_MS, '无失败轮次');
  await f.page.locator('#btnGlobal').click();
  const cardHead = f_globalRegion(f).locator('[data-cron-latest] .cron-summary-head');
  await expect.poll(async () => /耗时/.test(String(await cardHead.textContent().catch(() => ''))) ? 'ready' : '',
    { timeout: 15_000, message: '摘要卡应渲染「耗时」字段' }).toBe('ready');
  const cardText = String(await cardHead.textContent());
  assert.ok(/10m0(?:s| 秒)/.test(cardText), `摘要卡「耗时」应显示全量阶段 10m0s：${cardText.trim()}`);
});

/**
 * 场景：README「界面设计」列出的三个显示点——任务行「最近一次」说明、历史行、「复制结果与输出」文本。
 * 先跑一轮失败重跑（整轮 20 分钟），再跑一轮全量通过（10 分钟），让第一轮进入历史行。
 * 输入：【命令】npm 替身两轮挂起；重跑替身两轮仍失败；【时钟】各阶段推进；【界面】任务页定时页签、全局面板、复制按钮。
 * 预期：任务行「最近一次」含耗时 20m0；历史行（第一轮）耗时 20m0；复制文本「耗时：10m0s」与最新摘要卡一致。
 * 单号 BUG-20261204-007（EXPECT-01 显示点 2、3）。
 * 单号：BUG-20261204-007。 */
test('SC-QA-02 任务行历史行与复制文本显示整轮耗时', async function test_SC_QA_02_display_points_show_whole_duration(t) {
  await f_mockClock(t);
  const npmGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackGated(fs, npmGate); } });
  const rerunGates = f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const runId = await f_createAndTrigger(f);
  await f_fullStage(npmGate, 1, f_TAP_FAIL);
  await f_rerunStage(rerunCalls, rerunGates, 1, 1, f_TAP_RERUN_FAIL);
  await f_rerunStage(rerunCalls, rerunGates, 2, 1, f_TAP_RERUN_FAIL);
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: '两轮重跑后应落入失败终态' }).toBe('failed');
  f_assertWhole(f_runById(f, runId), f_FULL_MS + f_RERUN_MS * 2, '失败重跑轮');

  // 显示点 3a：任务行「最近一次」说明
  await f_openCronTab(f);
  const row = f_taskRow(f, '夜间全量测试');
  await expect.poll(async () => /耗时 20m0(?:s| 秒)/.test(String(await row.textContent().catch(() => ''))),
    { timeout: 15_000, message: '任务行「最近一次」应显示整轮耗时' }).toBe(true);

  // 第二轮：全量直接通过（整轮 10 分钟），第一轮进入历史行
  const f_tasksView = async () => (await f.environment.http.request('GET', `/api/cron-tasks${f_projectQuery}`)).json.tasks;
  const secondTaskId = (await f_tasksView())[0].id;
  const secondTriggered = await f_triggerRun(f, secondTaskId);
  assert.equal(secondTriggered.status, 200, `第二轮手动运行接口应受理：HTTP ${secondTriggered.status}`);
  await f_fullStage(npmGate, 0, f_TAP_OK);
  await expect.poll(() => f_runById(f, secondTriggered.json.runId)?.status, { timeout: 15_000, message: '第二轮应落通过终态' }).toBe('ok');

  // 显示点 2：历史行（第一轮）；3b：复制文本（最新一轮）
  await f.page.locator('#btnGlobal').click();
  const region = f_globalRegion(f);
  const historyRow = region.locator(`[data-run-id="${runId}"]`);
  await expect.poll(async () => /耗时 20m0(?:s| 秒)/.test(String(await historyRow.textContent().catch(() => ''))),
    { timeout: 15_000, message: '历史行应显示整轮耗时' }).toBe(true);
  await region.getByRole('button', { name: '复制结果与输出', exact: true }).click();
  await expect.poll(() => i_clipboard(f), { timeout: 15_000, message: '复制文本应包含耗时行' }).toContain('耗时：10m0s');
});

/**
 * 场景：失败重跑挂起期间的运行中记录（EXPECT-03「运行中不显示误导值」）。
 * 输入：【命令】npm 替身挂起全量（失败 TAP）、重跑替身挂起不放行；【时钟】全量 10 分钟 + 重跑 5 分钟。
 * 预期：运行中账本 durationMs 为空；全局面板摘要卡「耗时」显示「—」（不会显示只含全量段的 10m0s）；
 * 全局接口的最近一次展示面 durationMs 为 null。
 * 单号 BUG-20261204-007（EXPECT-03）。
 * 单号：BUG-20261204-007。 */
test('SC-QA-03 重跑挂起期间不显示偏小的固定耗时', async function test_SC_QA_03_running_shows_no_misleading_duration(t) {
  await f_mockClock(t);
  const npmGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackGated(fs, npmGate); } });
  f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const runId = await f_createAndTrigger(f);
  await f_fullStage(npmGate, 1, f_TAP_FAIL);
  await expect.poll(() => rerunCalls.length, { timeout: 15_000, message: '失败应进入第一轮重跑' }).toBe(1);
  await liteTimer.t_advanceMs(f_RERUN_MS);

  assert.equal(f_runById(f, runId).status, 'running', '场景前提：重跑挂起期间仍在运行');
  assert.equal(f_runById(f, runId).durationMs ?? null, null, '运行中账本不得写入 durationMs');
  const global = await f.environment.http.request('GET', `/api/cron/global?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
  const latest = global.json.projects.find((p) => p.latest)?.latest ?? null;
  assert.ok(latest, '全局接口应给出最近一次运行');
  assert.equal(latest.durationMs ?? null, null, '运行中的展示面 durationMs 应为空');
  await f.page.locator('#btnGlobal').click();
  const runningHead = f_globalRegion(f).locator('[data-cron-latest] .cron-summary-head');
  let headText = '';
  await expect.poll(async () => {
    headText = String(await runningHead.textContent().catch(() => ''));
    return /耗时/.test(headText) ? 'ready' : '';
  }, { timeout: 15_000, message: '运行中的摘要卡应渲染「耗时」字段' }).toBe('ready');
  assert.match(headText, /耗时\s*—/, `运行中的摘要卡「耗时」应显示「—」：${headText.trim()}`);
  assert.doesNotMatch(headText, /10m0/, `运行中的摘要卡不得显示只含全量段的 10m0：${headText.trim()}`);
});

/**
 * 场景：每轮重跑挂住、触发 BUG-20261204-006 的 10 分钟虚拟超时（按「未取得结果」收口）的失败轮。
 * 输入：【命令】npm 替身挂起全量（失败 TAP）；重跑替身挂起且始终不放行；【时钟】全量 10 分钟 + 每轮重跑 10 分钟。
 * 预期：两轮重跑都因超时收口、终态 failed；durationMs＝1800000ms，与 finishedAt − startedAt 相差不超过 1 秒
 *（超时收口的路径同样要把重跑段计入）。
 * 单号 BUG-20261204-007（EXPECT-01，重跑超时分支）。
 * 单号：BUG-20261204-006；BUG-20261204-007。 */
test('SC-QA-04 重跑超时收口的一轮耗时覆盖整轮', async function test_SC_QA_04_rerun_timeout_covers_whole_duration(t) {
  await f_mockClock(t);
  const npmGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackGated(fs, npmGate); } });
  f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const runId = await f_createAndTrigger(f);
  await f_fullStage(npmGate, 1, f_TAP_FAIL);
  // 两轮重跑都挂住：各推进 10 分钟触发超时，不放行
  for (const round of [1, 2]) {
    await expect.poll(() => rerunCalls.length, { timeout: 15_000, message: `重跑应进入第 ${round} 轮` }).toBe(round);
    await liteTimer.t_advanceMs(f_RERUN_TIMEOUT_MS);
  }
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: '两轮超时后应落入失败终态' }).toBe('failed');

  const run = f_runById(f, runId);
  assert.equal(run.rerun.rounds, 2, '场景前提：两轮重跑都应执行');
  assert.match(run.rerun.output, /未取得结果/, '场景前提：重跑应按超时未取得结果收口');
  f_assertWhole(run, f_FULL_MS + f_RERUN_TIMEOUT_MS * 2, '重跑超时轮');
});

/**
 * 场景：静态检查段失败（清单 lint 脚本步骤退出非 0、输出没有任何 TAP 行）并自动提 Bug 的一轮
 *（REQ-20261218-006 SPEC-03 修订驱动：旧形态 lint 失败经「npm test 前置检查」触发，两段编排后
 * 静态检查是独立命令段，lint 失败改在该段触发）。
 * 输入：【命令】栈命令替身——静态检查段挂起后以 lint 报错输出、退出码 1 放行；【时钟】静态检查段
 * 推进 10 分钟。
 * 预期：终态 failed、测试未运行、自动提 1 条 Bug；durationMs 与 finishedAt − startedAt 相差不超过 1 秒；
 * 自动 Bug 正文「当次运行」行耗时与账本 durationMs 相差不超过 1 秒。
 * 单号 BUG-20261204-007（EXPECT-01，lint 失败提 Bug 分支）。
 * 单号：REQ-20261218-006；BUG-20261204-007。 */
test('SC-QA-05 lint失败自动提Bug的一轮耗时与账本一致', async function test_SC_QA_05_lint_failure_duration_matches_ledger(t) {
  await f_mockClock(t);
  const npmGate = [];
  const lintGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackGated(fs, npmGate, lintGate); } });
  f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const runId = await f_createAndTrigger(f);
  await f_lintStage(lintGate, 1, f_LINT_ERROR_OUTPUT);
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: 'lint 失败应落失败终态' }).toBe('failed');

  const run = f_runById(f, runId);
  assert.equal(run.lint.ok, false, '场景前提：应判定 lint 失败');
  assert.equal(run.test.ran, false, '场景前提：lint 失败时测试未运行');
  assert.equal(f_bugDirs(f).length, 1, '场景前提：lint 失败应自动提 1 条 Bug');
  f_assertWhole(run, f_FULL_MS, 'lint 失败轮');
  const bugReadme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${f_bugDirs(f)[0]}/README.md`);
  const runLine = /当次运行：.*?耗时\s*(\d+)ms/.exec(bugReadme);
  assert.ok(runLine, `自动 Bug 正文应记录当次运行耗时：${bugReadme.slice(0, 300)}`);
  assert.ok(Math.abs(Number(runLine[1]) - run.durationMs) <= f_TOLERANCE_MS,
    `自动 Bug 正文的耗时（${runLine[1]}ms）应与账本一致（${run.durationMs}ms）`);
});

/**
 * 场景：覆盖率测试段输出超过保存上限被截断、保存范围内没有任何用例行，自动提 Bug 的一轮
 *（BUG-20261201-003 路径；REQ-20261218-006 SPEC-03 修订驱动：截断注入点从「npm test 前置 lint
 * 输出」改为覆盖率命令输出，静态检查段在两段编排下独立先行通过）。
 * 输入：【命令】栈命令替身挂起覆盖率测试段后以 12 万字符以上的报错、退出码 1 放行；【时钟】覆盖率
 * 测试段推进 10 分钟。
 * 预期：终态 failed、自动提 1 条 Bug；durationMs 与 finishedAt − startedAt 相差不超过 1 秒；
 * 自动 Bug 正文「当次运行」行耗时与账本 durationMs 相差不超过 1 秒。
 * 单号 BUG-20261204-007（EXPECT-01，输出截断提 Bug 分支）。
 * 单号：BUG-20261201-003；REQ-20261218-006；BUG-20261204-007。 */
test('SC-QA-06 输出截断自动提Bug的一轮耗时与账本一致', async function test_SC_QA_06_truncated_output_duration_matches_ledger(t) {
  await f_mockClock(t);
  const npmGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackGated(fs, npmGate); } });
  f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const runId = await f_createAndTrigger(f);
  await f_fullStage(npmGate, 1, f_TRUNCATED_OUTPUT);
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: '输出截断应落失败终态' }).toBe('failed');

  const run = f_runById(f, runId);
  assert.equal(run.lint.ok, true, '场景前提：静态检查段应已独立通过（两段编排，REQ-20261218-006 SPEC-03）');
  assert.equal(f_bugDirs(f).length, 1, '场景前提：输出截断应自动提 1 条 Bug');
  f_assertWhole(run, f_FULL_MS, '输出截断轮');
  const bugReadme = f.environment.fs.readTextFile(`${f_BUGS_DIR}/${f_bugDirs(f)[0]}/README.md`);
  const runLine = /当次运行：.*?耗时\s*(\d+)ms/.exec(bugReadme);
  assert.ok(runLine, `自动 Bug 正文应记录当次运行耗时：${bugReadme.slice(0, 300)}`);
  assert.ok(Math.abs(Number(runLine[1]) - run.durationMs) <= f_TOLERANCE_MS,
    `自动 Bug 正文的耗时（${runLine[1]}ms）应与账本一致（${run.durationMs}ms）`);
});

/**
 * 场景：覆盖率测试段进程启动失败（环境级，如命令无法发起）的一轮（REQ-20261218-006 SPEC-03 修订
 * 驱动：旧形态注入点为「npm test 启动失败」，两段编排后启动失败落在覆盖率命令段）。
 * 输入：【命令】栈命令替身挂起覆盖率测试段后直接发 error 事件（启动失败）；【时钟】固定纪元。
 * 预期：终态 failed、测试未运行、不提 Bug；durationMs 与 finishedAt − startedAt 相差不超过 1 秒（不为负、不为空）。
 * 单号 BUG-20261204-007（EXPECT-01 边界，启动失败分支）。
 * 单号：REQ-20261218-006；BUG-20261204-007。 */
test('SC-QA-07 覆盖率命令启动失败的一轮耗时与账本一致', async function test_SC_QA_07_spawn_error_duration_matches_ledger(t) {
  await f_mockClock(t);
  const npmGate = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackGated(fs, npmGate); } });
  // 不装重跑闸门钩子（本例启动失败即收尾、到不了重跑）：node 命令钩子会把替身的 error 事件经
  // runBuiltin 包装转成「退出码 1 + stderr」回包，只有无钩子的直连替身才能把 error 作为启动失败
  // 送达进程边界（生产 spawnSegment 的 child.on('error')）
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const runId = await f_createAndTrigger(f);
  await expect.poll(() => npmGate.length, { timeout: 15_000, message: '覆盖率测试段应进入挂起' }).toBe(1);
  for (const proc of npmGate.splice(0)) proc.emit('error', new Error('spawn node ENOENT'));
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: '启动失败应落失败终态' }).toBe('failed');

  const run = f_runById(f, runId);
  assert.equal(run.test.ran, false, '场景前提：启动失败时测试未运行');
  assert.match(run.lint.error, /启动失败/, '场景前提：应记为覆盖率命令启动失败');
  assert.equal((run.bugIds ?? []).length, 0, '场景前提：启动失败不提 Bug');
  f_assertWhole(run, 0, '覆盖率命令启动失败轮');
});

/**
 * 场景：第一轮重跑挂起期间人工终止，之后迟到的重跑结果才到达。
 * 输入：【命令】npm 替身挂起全量（失败 TAP）、重跑替身挂起；【时钟】全量 10 分钟 + 重跑 5 分钟后终止；
 * 【界面】任务行「终止」→ 对话框确认；终止后才放行重跑闸门。
 * 预期：终止时账本记 aborted，durationMs＝900000ms（终止时刻 − 开始时刻，终止前的实际时长）；
 * 迟到的重跑结果放行后记录逐字段不变（durationMs 不被改写、状态不变、不产生新运行）。
 * 单号 BUG-20261204-007（README「已人工终止的轮次沿用现有 aborted 落账值」+ EXPECT-03）。
 * 单号：BUG-20261204-007。 */
test('SC-QA-08 重跑期间人工终止后迟到结果不改写耗时', async function test_SC_QA_08_abort_during_rerun_keeps_aborted_duration(t) {
  await f_mockClock(t);
  const npmGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackGated(fs, npmGate); } });
  const rerunGates = f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const runId = await f_createAndTrigger(f);
  await f_fullStage(npmGate, 1, f_TAP_FAIL);
  await expect.poll(() => rerunCalls.length, { timeout: 15_000, message: '失败应进入第一轮重跑' }).toBe(1);
  await liteTimer.t_advanceMs(f_RERUN_MS);

  await f_openCronTab(f);
  const row = f_taskRow(f, '夜间全量测试');
  await row.getByRole('button', { name: '终止', exact: true }).click();
  await f.page.getByRole('dialog').getByRole('button', { name: '终止', exact: true }).click();
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: '确认终止后应落已人工终止' }).toBe('aborted');

  const aborted = f_runById(f, runId);
  f_assertWhole(aborted, f_FULL_MS + f_RERUN_MS, '人工终止轮');
  const snapshot = JSON.parse(JSON.stringify(aborted));
  // 迟到的重跑结果：终止之后才放行，再推进 1 分钟让后续回调跑完
  rerunGates[0]({ status: 1, stdout: f_TAP_RERUN_FAIL, stderr: '' });
  await liteTimer.t_advanceMs(60_000);
  assert.deepEqual(f_runById(f, runId), snapshot, '迟到结果不得改写已终止记录的耗时与状态');
  assert.equal(f_runs(f).filter((r) => r.id === runId).length, 1, '不得产生同一运行的新记录');
  assert.equal(f_bugDirs(f).length, 0, '已终止的运行不得再自动提 Bug');
  const view = await f.environment.http.request('GET', `/api/cron-tasks${f_projectQuery}`);
  assert.equal(view.json.running, null, '终止后不应残留运行中状态');
});

/**
 * 场景：整轮跨越 UTC 零点（开始 23:55，重跑结束后已次日）的失败重跑转通过轮。
 * 输入：【时钟】纪元 2026-12-04T23:55:00.000Z；全量 10 分钟 + 重跑 5 分钟；【命令】npm / 重跑替身挂起。
 * 预期：终态 ok；finishedAt 落在次日；durationMs＝900000ms，与 finishedAt − startedAt 相差不超过 1 秒（跨天不重置、不少算）。
 * 单号 BUG-20261204-007（EXPECT-01，时钟跨天边界）。
 * 单号：BUG-20261204-007。 */
test('SC-QA-09 跨天的一轮耗时覆盖整轮', async function test_SC_QA_09_cross_midnight_covers_whole_duration(t) {
  await f_mockClock(t, Date.parse('2026-12-04T23:55:00.000Z'));
  const npmGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackGated(fs, npmGate); } });
  const rerunGates = f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const runId = await f_createAndTrigger(f);
  await f_fullStage(npmGate, 1, f_TAP_FAIL);
  await f_rerunStage(rerunCalls, rerunGates, 1, 0, f_TAP_RERUN_OK);
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: '重跑转通过应落通过终态' }).toBe('ok');

  const run = f_runById(f, runId);
  assert.ok(String(run.finishedAt).startsWith('2026-12-05T00:'), `场景前提：结束时刻应已跨到次日：${run.finishedAt}`);
  assert.equal(run.rerun.rounds, 1, '场景前提：应有一轮重跑');
  f_assertWhole(run, f_FULL_MS + f_RERUN_MS, '跨天轮');
});

/**
 * 场景：两条无法归属的失败用例分布在不同文件——重跑按文件分组，每轮启动两组重跑进程，共两轮四组。
 * 输入：【命令】npm 替身挂起全量（两条失败）；重跑替身四组依次挂起，各推进 5 分钟后放行（仍失败）。
 * 预期：共四组重跑、两轮；终态 failed；durationMs＝2400000ms（全量 10 分 + 四组重跑各 5 分），
 * 与 finishedAt − startedAt 相差不超过 1 秒（分组重跑的每组耗时都计入）。
 * 单号 BUG-20261204-007（EXPECT-01，多文件分组重跑分支）。
 * 单号：BUG-20261204-007。 */
test('SC-QA-10 多文件分组重跑的一轮耗时覆盖整轮', async function test_SC_QA_10_multi_file_rerun_covers_whole_duration(t) {
  await f_mockClock(t);
  const npmGate = [];
  const rerunCalls = [];
  const f = await i_openBoard(t, { setup({ fs }) { f_setupStackGated(fs, npmGate); } });
  const rerunGates = f_setupRerunGated(t, rerunCalls);
  t.after(() => f_releaseNpm(npmGate, 1, ''));
  const runId = await f_createAndTrigger(f);
  await f_fullStage(npmGate, 1, f_TAP_FAIL_TWO_FILES);
  for (let group = 1; group <= 4; group += 1) await f_rerunStage(rerunCalls, rerunGates, group, 1, f_TAP_RERUN_FAIL_TWO);
  await expect.poll(() => f_runById(f, runId)?.status, { timeout: 15_000, message: '两轮重跑后应落入失败终态' }).toBe('failed');

  const run = f_runById(f, runId);
  assert.equal(run.rerun.rounds, 2, '场景前提：两轮重跑都应执行');
  assert.equal(rerunCalls.length, 4, `场景前提：每轮两组文件应共启动四组重跑：${rerunCalls.length}`);
  f_assertWhole(run, f_FULL_MS + f_RERUN_MS * 4, '多文件分组重跑轮');
});
