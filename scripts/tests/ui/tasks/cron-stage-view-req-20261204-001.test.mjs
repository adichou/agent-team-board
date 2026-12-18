// REQ-20261204-001 定时测试运行进度（展示口径）：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 环境边界经 litenvi-node：npm 用户命令替身以闸门挂起并分段交付输出（REQ-20261209-001 两段编排：
// lint 段与 test:coverage 段按进程边界推进；命令边界，不替换调度、执行、落账逻辑）；
// 时钟边界：scripts/lib/cron-tasks.mjs 显式从 litenvi-node/lite-timer.mjs 导入时间绑定（未 t_mock 时透传原生） （与 cron-run-trigger 同型装配）。页面周期定时挂起，经 i_runPollCycle 推进并等刷新落定（REQ-20261208-006）。 覆盖面：上线前的历史运行不显示阶段且不报错（SPEC-08）、切换英文后阶段进度完整显示英文（SPEC-09）、 已用时间随刷新递增且不重建结果区（SPEC-02）、已结束运行在历史展开里可回看阶段耗时（SPEC-02）。 运行链路与阶段起点判定见 cron-stage-run / cron-stage-marker 文件。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_BOARD_ROOT, i_openBoard, i_runPollCycle } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_RUNS_FILE = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
const f_TASK_NAME = '每天自动化测试';
const f_T0 = '2026-12-04T09:30:05.000Z'; // 本轮运行开始的虚拟时刻
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', '# tests 1', '# pass 1', '# fail 0', ''].join('\n');

const f_readJson = (f, p) => JSON.parse(f.environment.fs.readTextFile(p));
const f_exists = (f, p) => f.environment.fs.exists(p);
const f_runs = (f) => (f_exists(f, f_RUNS_FILE) ? f_readJson(f, f_RUNS_FILE).runs : []);

// 读定位钩子的文字（空白归一）；钩子不存在返回 null，由用例断言——读取处不等待、不判定
async function f_text(locator) {
  if (await locator.count() !== 1) return null;
  return (await locator.textContent()).replace(/\s+/g, ' ').trim();
}
// 阶段块与阶段行的定位钩子（README 界面设计列出的 data-* 标记）：全局弹窗与任务模块各一份
const f_globalStages = (f) => f.page.locator('#cronResultsRegion [data-cron-stages]');
const f_runsStages = (f) => f.page.locator('#runsView [data-cron-stages]');
const f_row = (block, stage) => block.locator(`[data-stage="${stage}"]`);
// 读一份阶段块及其四行文字（lint / test / rerun / summary 与整块 whole）；任一钩子不存在时对应值为 null
async function f_stageTexts(block) {
  const [whole, lint, test, rerun, summary] = await Promise.all([f_text(block), ...['lint', 'test', 'rerun', 'summary'].map((stage) => f_text(f_row(block, stage)))]);
  return { whole, lint, test, rerun, summary };
}
// 读某个时刻在页面上的「时:分:秒」显示（页面本地时区的纯格式化，不涉及被测业务）
const f_clockText = (f, iso) => f.page.evaluate((value) => {
  const d = new Date(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}, iso);

// 栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）：eslint 替身回应静态检查段（清单声明的
// lint 脚本步骤），node 替身回应覆盖率测试段（栈目录覆盖率命令）；gate 非空时挂起进程不退出，
// 由用例分段写入输出后释放（两段按到达序共用一份 gate）。calls 记录每次 [命令, ...argv] 供命令断言。
function f_setupStackCommands(options) {
  let f_nodeSeq = 0;
  // 内置 node 实现（REQ-20261218-006：node 替身只拦覆盖率测试段形态；CLI 经 node 直拉
  //（spawn node <…>/atb.mjs …）回落内置实现真实执行，不进替身）
  const f_builtinNode = mgr.command('node').t_impl?.() ?? null;
  options.fs.writeTextFile('/mock/project/package.json', JSON.stringify({
    name: 'demo-project', version: '1.0.0',
    scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' },
  }));
    mgr.t_defineUserCommand('eslint', {
    i_runSync: () => ({ status: options.lint?.exitCode ?? 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      options.calls?.push(['eslint', ...argv]);
      if (options.spawnError) { queueMicrotask(() => proc.emit('error', options.spawnError)); return; } // 启动失败模拟（REQ-20261208-006：延后一个微任务派发 error 事件）
      const lint = options.lint ?? {};
      if (lint.stdout) proc.stdout.write(lint.stdout);
      if (options.gateLint ?? options.gate) { (options.gateLint ?? options.gate).push(proc); return; }
      proc.emit('exit', lint.exitCode ?? 0, null);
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
// 释放挂起的 npm 进程：补写剩余输出并按退出码结束
function f_finishStack(proc, text, code = 0) {
  if (text) proc.stdout.write(text);
  proc.emit('exit', code, null);
  proc.emit('close', code, null);
}

async function f_mockClock(t) {
  liteTimer.t_mock({ now: Date.parse(f_T0) });
  t.after(() => { liteTimer.t_unmock(); });
}

// 种子：一条启用的定时任务（cron 取极少命中的时刻，用例内的时钟推进不会触发到期运行）
function f_seedTask(fs) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1,
    tasks: [{ id: 'ct-stage-1', name: f_TASK_NAME, cron: '0 3 1 1 *', enabled: true, createdAt: f_T0, updatedAt: f_T0, activatedAt: f_T0, lastHandledAt: null }],
  }));
}
// 上线前产生的运行记录样例（既有账本口径：没有 stages 字段）
const f_oldRun = (id, triggerAt, status) => ({
  id, taskId: 'ct-stage-1', taskName: f_TASK_NAME, triggerAt, startedAt: triggerAt,
  finishedAt: new Date(Date.parse(triggerAt) + 60_000).toISOString(), status,
  exitCode: status === 'ok' ? 0 : 1, durationMs: 60_000,
  lint: { ok: true, error: '' },
  test: { ran: true, pass: 40, fail: status === 'ok' ? 0 : 1, output: 'TAP version 13\n# tests 40\n# pass 40\n# fail 0\n' },
  summary: status === 'ok' ? '覆盖率测试通过（通过 40 · 失败 0）' : '覆盖率测试失败（保留 1 条失败用例）',
  failures: [], excludedCount: 0, bugIds: [], rerun: { rounds: 0, passedOnRerun: [], output: '' },
});
// 种子：定时任务 + 两条上线前的历史运行（最近一次通过，更早一次失败）
function f_seedHistory(fs) {
  f_seedTask(fs);
  fs.writeFileSync(f_RUNS_FILE, JSON.stringify({
    version: 1,
    runs: [f_oldRun('cr-old-2', '2026-12-02T02:30:00.000Z', 'failed'), f_oldRun('cr-old-1', '2026-12-03T02:30:00.000Z', 'ok')],
    deferrals: [], skipped: [], trimmed: { runs: 0, deferrals: 0, lastTrimmedAt: null },
  }));
}

// 推进一轮页面轮询并等刷新结束（页签数据与已用时间都随轮询更新）
const f_refresh = (f) => i_runPollCycle(f); // REQ-20261208-006：推进一个页面时钟轮询周期并等刷新落定

// 任务模块 →「定时任务」页签：页签数据只随主轮询拉取，挂起页面定时后须手动推进一轮，
// 再等任务行（既有元素）出现
async function f_openCronTab(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
  await f_refresh(f);
  await f.page.locator('#runsView [data-task-id]').filter({ hasText: f_TASK_NAME }).waitFor({ state: 'visible', timeout: 10_000 });
}

// 任务行点「立即运行」，等运行中指示（行内「终止」按钮）出现后返回任务行
async function f_startRun(f) {
  const row = f.page.locator('#runsView [data-task-id]').filter({ hasText: f_TASK_NAME });
  await row.getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await row.getByRole('button', { name: '终止', exact: true }).waitFor({ state: 'visible', timeout: 10_000 });
  return row;
}

// 打开全局面板，等最近一次摘要卡渲染完成（摘要卡先于阶段列表存在的既有元素）
async function f_openGlobal(f) {
  await f.page.locator('#btnGlobal').click();
  await f.page.locator('#cronResultsRegion .cron-summary-card').first().waitFor({ state: 'visible', timeout: 10_000 });
  await f.page.clock.runFor(50); // REQ-20261208-006 陷阱 2：弹窗渲染挂起的 i18n 重翻译（setTimeout(0)）在暂停时钟下需推进冲刷
}
// 关闭全局面板（面板会遮挡顶栏按钮，切换语言等顶栏操作须先关闭）
async function f_closeGlobal(f) {
  await f.page.locator('#globalPanelClose').click();
  await f.page.locator('#globalPanel.hidden').waitFor({ state: 'attached', timeout: 10_000 });
}

/**
 * 场景：账本里只有两条上线前的历史运行（没有阶段信息）；触发一次新运行后，在全局弹窗同时查看
 * 新运行的阶段进度与旧记录的展示。
 * 输入：【文件】一条启用的定时任务、两条上线前的运行记录；【命令】npm 替身挂起不输出；
 * 【界面】任务模块「定时任务」页签 → 任务行「立即运行」→ 顶栏「全局」→ 旧记录「查看输出」。
 * 预期：新运行的摘要卡显示阶段列表；两条旧记录仍在历史列表，展开后照常显示摘要与输出、没有阶段
 * 列表，不出现读取失败，账本里的旧记录不被改写；任务模块只对新运行显示一个阶段列表；旧记录作为
 * 最近一次时的行内说明照常。
 * 单号：REQ-20261204-001（SPEC-08）。
 * 当前红灯原因：新运行没有阶段列表可显示（账本无 stages 字段、界面未实现），摘要卡阶段列表断言失败；
 * 旧记录断言须等本单实现后才有回归意义，与其同例执行。 */
test('SC-05 上线前的历史运行不显示阶段且不报错', async function testLegacyRunWithoutStagesRendersAsBefore(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_OK); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedHistory, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  // 基线：账本里只有两条上线前的运行记录，都没有 stages 字段
  const oldRunsBefore = f_runs(f).map((run) => JSON.stringify(run));
  assert.equal(oldRunsBefore.length, 2, '操作前账本应只有两条上线前的运行记录');
  assert.equal(f_runs(f).some((run) => run.stages !== undefined), false, '上线前的运行记录不应有 stages 字段');
  await f_openCronTab(f);
  // 基线：旧记录作为最近一次时的行内说明照常显示；此时任务模块没有阶段列表
  const lastRunNote = await f_text(f.page.locator('#runsView .cron-lastrun'));
  assert.notEqual(lastRunNote, null, '上线前的运行记录作为最近一次时，任务行应有最近一次说明');
  assert.ok(lastRunNote.includes('最近一次') && lastRunNote.includes('通过'), `上线前的最近一次说明应照常显示：${lastRunNote}`);
  assert.equal(await f_text(f_runsStages(f)), null, '没有新运行时任务模块不应出现阶段列表');
  // 输入：触发一次新运行（挂起在静态检查阶段），打开全局面板
  await f_startRun(f);
  await f_openGlobal(f);
  // 预期 1：新运行的最近一次摘要卡显示阶段列表
  assert.notEqual(await f_text(f_globalStages(f)), null, '新运行的摘要卡应显示阶段列表');
  // 预期 2：两条旧记录照常留在历史列表，不显示阶段列表
  assert.equal(await f.page.locator('#cronResultsRegion .cron-run-row').count(), 2, '两条旧记录都应在历史列表');
  assert.equal(await f.page.locator('#cronResultsRegion .cron-run-row [data-cron-stages]').count(), 0, '上线前的历史运行不应显示阶段列表');
  // 输入：展开旧记录「查看输出」
  await f.page.locator('#cronResultsRegion [data-cron-expand="cr-old-1"]').click();
  const detail = f.page.locator('#cronResultsRegion .cron-run-row[data-run-id="cr-old-1"] .cron-run-detail');
  await detail.waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 3：旧记录展开后照常显示摘要与输出，仍没有阶段列表；整个项目分组没有读取失败
  const detailText = await f_text(detail);
  assert.notEqual(detailText, null, '旧记录的「查看输出」展开区应存在');
  assert.ok(detailText.includes('覆盖率测试通过（通过 40 · 失败 0）') && detailText.includes('# pass 40'), `旧记录展开应照常显示摘要与输出：${detailText}`);
  assert.equal(await f.page.locator('#cronResultsRegion .cron-run-row[data-run-id="cr-old-1"] [data-cron-stages]').count(), 0, '旧记录展开后不应出现阶段列表');
  const projectText = await f_text(f.page.locator('#cronResultsRegion .cron-project'));
  assert.notEqual(projectText, null, '全局弹窗应有该项目的结果分组');
  assert.ok(!projectText.includes('读取失败'), `旧记录不应引起读取失败：${projectText}`);
  // 预期 4：任务模块只对新运行显示一个阶段列表
  assert.equal(await f.page.locator('#runsView [data-cron-stages]').count(), 1, '任务模块只应对进行中的新运行显示阶段列表');
  // 预期 5：查看与新运行都不改写上线前的运行记录
  assert.deepEqual(f_runs(f).filter((run) => run.id.startsWith('cr-old-')).map((run) => JSON.stringify(run)), oldRunsBefore, '上线前的运行记录不应被改写');
});

/**
 * 场景：定时测试运行中把界面切到英文，查看任务模块与全局弹窗的阶段进度，再切回中文。
 * 输入：【文件】一条启用的定时任务；【命令】npm 替身挂起不输出；【界面】任务行「立即运行」→
 * 顶栏语言按钮切英文 → 顶栏「全局」→ 关闭面板 → 语言按钮切回中文；【时钟】推进 43 分 12 秒。
 * 预期：英文下阶段名、状态、开始时间与已用文字都是英文（Lint / In progress / Elapsed 43m 12s 等），
 * 阶段列表里没有汉字；切回中文后恢复「静态检查（lint）」与「已用 43 分 12 秒」。
 * 单号：REQ-20261204-001（SPEC-09）。
 * 当前红灯原因：界面没有阶段列表，英文阶段列表断言失败。 */
test('SC-06 切换英文后阶段进度完整显示英文', async function testStageProgressInEnglish(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_OK); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  await f_openCronTab(f);
  await f_startRun(f);
  await liteTimer.t_advanceMs(2_592_000);
  // 输入：切到英文并刷新
  await f.page.locator('#btnLang').click();
  await f_refresh(f);
  // 预期 1：任务模块的阶段列表完整显示英文，没有汉字
  const startText = await f_clockText(f, f_T0);
  let runsBlock = (await f_stageTexts(f_runsStages(f))).whole;
  assert.notEqual(runsBlock, null, '英文下任务模块应显示阶段列表');
  assert.ok(runsBlock.includes('Lint') && runsBlock.includes('In progress') && runsBlock.includes('Elapsed 43m 12s'), `英文下静态检查行应为 Lint · In progress · Elapsed 43m 12s：${runsBlock}`);
  assert.ok(runsBlock.includes('Full test run') && runsBlock.includes('Failure rerun') && runsBlock.includes('Final result') && runsBlock.includes('Pending'), `英文下其余三个阶段名、本轮结论行名与等待中应为英文：${runsBlock}`);
  assert.ok(runsBlock.includes(`Started ${startText}`), `英文下开始时间行应为 Started：${runsBlock}`);
  assert.equal(/[\u4e00-\u9fff]/.test(runsBlock), false, `英文下阶段列表不应残留汉字：${runsBlock}`);
  // 输入：打开全局面板
  await f_openGlobal(f);
  // 预期 2：全局弹窗同样是英文
  const globalBlock = await f_text(f_globalStages(f));
  assert.notEqual(globalBlock, null, '英文下全局弹窗应显示阶段列表');
  assert.ok(globalBlock.includes('In progress') && globalBlock.includes('Elapsed 43m 12s') && globalBlock.includes('Pending'), `英文下全局弹窗阶段进度应为英文：${globalBlock}`);
  assert.equal(/[\u4e00-\u9fff]/.test(globalBlock), false, `英文下全局弹窗阶段列表不应残留汉字：${globalBlock}`);
  // 输入：关闭面板，切回中文并刷新
  await f_closeGlobal(f);
  await f.page.locator('#btnLang').click();
  await f_refresh(f);
  // 预期 3：恢复中文
  runsBlock = (await f_stageTexts(f_runsStages(f))).whole;
  assert.notEqual(runsBlock, null, '切回中文后任务模块仍应显示阶段列表');
  assert.ok(runsBlock.includes('静态检查（lint）') && runsBlock.includes('进行中') && runsBlock.includes('已用 43 分 12 秒'), `切回中文后应恢复中文阶段进度：${runsBlock}`);
});

/**
 * 场景：定时测试运行中，在全局弹窗展开一条历史运行的「查看输出」并把键盘焦点放在「复制结果与输出」
 * 按钮上，之后界面刷新已用时间。
 * 输入：【文件】一条启用的定时任务、两条上线前的运行记录；【命令】npm 替身挂起不输出；
 * 【界面】任务行「立即运行」→ 顶栏「全局」→ 历史运行「查看输出」→ 聚焦「复制结果与输出」；
 * 【时钟】推进 7 秒后推进一轮轮询。
 * 预期：已用时间由「不足 1 秒」变为「7 秒」；历史运行保持展开，焦点仍在「复制结果与输出」按钮上。
 * 单号：REQ-20261204-001（SPEC-02）。
 * 当前红灯原因：界面没有阶段列表，任务模块阶段列表断言失败。 */
test('SC-07 已用时间刷新不重建结果区', async function testElapsedRefreshKeepsExpandedStateAndFocus(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_OK); });
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedHistory, setup({ fs }) { f_setupStackCommands({ fs, calls, gate }); } });
  await f_openCronTab(f);
  await f_startRun(f);
  assert.notEqual(await f_text(f_runsStages(f)), null, '运行中任务模块应显示阶段列表');
  // 输入：打开全局面板，展开历史运行，聚焦「复制结果与输出」
  await f_openGlobal(f);
  await f.page.locator('#cronResultsRegion [data-cron-expand="cr-old-1"]').click();
  const detail = f.page.locator('#cronResultsRegion .cron-run-row[data-run-id="cr-old-1"] .cron-run-detail');
  await detail.waitFor({ state: 'visible', timeout: 10_000 });
  const copyButton = f.page.locator('#cronResultsRegion [data-cron-copy-latest]');
  await copyButton.focus();
  const before = await f_stageTexts(f_globalStages(f));
  assert.ok(before.lint, `聚焦后全局弹窗应显示阶段列表：${JSON.stringify(before)}`);
  assert.ok(before.lint.includes('已用 不足 1 秒'), `刷新前已用时间应不足 1 秒：${before.lint}`);
  // 输入：推进 7 秒并刷新
  await liteTimer.t_advanceMs(7_000);
  await f_refresh(f);
  // 预期 1：已用时间更新为 7 秒
  const after = await f_stageTexts(f_globalStages(f));
  assert.ok(after.lint, `刷新后全局弹窗仍应显示阶段列表：${JSON.stringify(after)}`);
  assert.ok(after.lint.includes('已用 7 秒'), `刷新后已用时间应更新为 7 秒：${after.lint}`);
  // 预期 2：刷新不重建结果区——历史运行保持展开，键盘焦点不丢
  assert.equal(await detail.count(), 1, '已用时间刷新后历史运行应保持展开');
  assert.equal(await f.page.evaluate(() => document.activeElement?.hasAttribute('data-cron-copy-latest') ?? false), true, '已用时间刷新不应让「复制结果与输出」按钮丢失焦点');
});

/**
 * 场景：一次定时测试成功结束（静态检查 38 秒、全量测试 3 分 06 秒），之后又有新的一次运行；
 * 在全局弹窗展开这条已结束运行的「查看输出」回看各阶段耗时。
 * 输入：【文件】一条启用的定时任务；【命令】第一次运行的两段都挂起：lint 段推进 38 秒后释放为
 * 退出码 0（REQ-20261209-001 两段编排修订：阶段分界=进程边界，不再写 test 脚本标题行），测试段
 * 再推进 3 分 06 秒后释放为通过的 TAP；第二次运行两段直接通过；【界面】任务行「立即运行」两次 →
 * 顶栏「全局」→ 历史运行「查看输出」；【时钟】第一次运行中推进 38 秒与 3 分 06 秒，两次运行之间
 * 推进 1 分钟。
 * 预期：第一次运行的账本记静态检查通过 38 秒、全量测试通过 3 分 06 秒；它进入历史列表后，
 * 「查看输出」展开里显示同样的阶段列表；最近一次摘要卡（第二次运行）也有自己的阶段列表。
 * 单号：REQ-20261204-001（SPEC-02）；修订依据 REQ-20261209-001（SPEC-01）。
 * 当前红灯原因：账本没有 stages 字段，运行开始的静态检查状态断言失败。 */
test('SC-10 结束后的运行在历史展开里可回看各阶段耗时', async function testFinishedRunKeepsStageDurationsInHistory(t) {
  await f_mockClock(t);
  const calls = [];
  const gate = [];
  t.after(() => { for (const proc of gate.splice(0)) f_finishStack(proc, f_TAP_OK); });
  let seq = 0;
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedTask, setup({ fs }) {
    fs.writeTextFile('/mock/project/package.json', JSON.stringify({
      name: 'demo-project', version: '1.0.0',
      scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' },
    })); // REQ-20261209-001 两段编排：启动前检查脚本配置
    // REQ-20261218-006 SPEC-03：两段命令为栈目录形态——eslint 替身回应静态检查段，node 替身回应
    // 覆盖率测试段；seq 以到达序计数（第一次运行的两段都挂起，由用例分段放行）
    mgr.t_defineUserCommand('eslint', {
      i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
      i_run(argv, ctx, proc) {
        seq += 1;
        calls.push(['eslint', ...argv]);
        if (seq <= 2) { gate.push(proc); return; } // 第一次运行的静态检查段挂起；第二次运行的静态检查段直接通过
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
      },
    });
    mgr.t_defineUserCommand('node', {
      i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
      i_run(argv, ctx, proc) {
        seq += 1;
        calls.push(['node', ...argv]);
        if (seq <= 2) { gate.push(proc); return; } // 第一次运行的覆盖率测试段挂起，由用例分段放行
        proc.stdout.write(f_TAP_OK);
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
      },
    });
  } });
  // 基线：无运行记录
  assert.deepEqual(f_runs(f), [], '操作前不应有运行记录');
  // 输入：第一次运行——推进 38 秒后释放 lint 进程（阶段分界=进程边界），再推进 3 分 06 秒后以通过的 TAP 结束测试段
  await f_openCronTab(f);
  await f_startRun(f);
  assert.deepEqual(calls, [['eslint', '.']], 'lint 进程应先行且测试进程未启动（REQ-20261209-001 两段编排）');
  await liteTimer.t_advanceMs(38_000);
  assert.equal(f_runs(f)[0]?.stages?.lint?.status, 'running', `lint 进程结束前应处于静态检查进行中：${JSON.stringify(f_runs(f)[0].stages)}`);
  f_finishStack(gate.shift(), '', 0);
  await expect.poll(() => calls.length, { timeout: 10_000, message: '等待 test:coverage 进程启动（装配等待）' }).toBe(2);
  await expect.poll(() => f_runs(f)[0]?.stages?.test?.status, { message: '等待全量测试阶段开始（装配等待）' }).toBe('running');
  await liteTimer.t_advanceMs(186_000);
  f_finishStack(gate.shift(), f_TAP_OK);
  await expect.poll(() => f_runs(f)[0]?.status, { message: '等待第一次运行结束（装配等待）' }).toBe('ok');
  // 预期 1：第一次运行的账本保留各阶段耗时
  assert.equal(f_runs(f)[0].stages?.lint?.durationMs, 38_000, '静态检查耗时应保留为 38 秒');
  assert.equal(f_runs(f)[0].stages?.test?.durationMs, 186_000, '全量测试耗时应保留为 3 分 06 秒');
  // 输入：推进 1 分钟后第二次运行（两段直接通过），第一次进入历史列表
  await liteTimer.t_advanceMs(60_000);
  await f_refresh(f);
  await f.page.locator('#runsView [data-task-id]').getByRole('button', { name: `立即运行：${f_TASK_NAME}`, exact: true }).click();
  await expect.poll(() => f_runs(f)[1]?.status, { message: '等待第二次运行结束（装配等待）' }).toBe('ok');
  await f_refresh(f);
  f_assertTwoSegmentCalls(calls, '两次运行各执行两段编排（REQ-20261209-001 修订，不再执行 npm test）');
  // 输入：打开全局面板，展开第一次运行的「查看输出」
  await f_openGlobal(f);
  const firstId = f_runs(f)[0].id;
  await f.page.locator(`#cronResultsRegion [data-cron-expand="${firstId}"]`).click();
  const detail = f.page.locator(`#cronResultsRegion .cron-run-row[data-run-id="${firstId}"] .cron-run-detail`);
  await detail.waitFor({ state: 'visible', timeout: 10_000 });
  // 预期 2：历史展开里显示第一次运行的阶段列表与耗时
  const historyStages = detail.locator('[data-cron-stages]');
  assert.notEqual(await f_text(historyStages), null, '历史运行「查看输出」展开里应显示阶段列表');
  const view = await f_stageTexts(historyStages);
  assert.ok(view.whole && view.lint && view.test && view.rerun && view.summary, `历史展开里应显示完整四行的阶段列表：${JSON.stringify(view)}`);
  assert.ok(view.lint.includes('静态检查（lint）') && view.lint.includes('通过') && view.lint.includes('38 秒'), `历史展开的静态检查行应显示通过与 38 秒：${view.lint}`);
  assert.ok(view.test.includes('全量测试') && view.test.includes('通过') && view.test.includes('3 分 06 秒'), `历史展开的全量测试行应显示通过与 3 分 06 秒：${view.test}`);
  assert.ok(view.rerun.includes('无需重跑'), `历史展开的失败重跑行应显示无需重跑：${view.rerun}`);
  assert.ok(view.summary.includes('通过'), `历史展开的汇总结果行应显示通过：${view.summary}`);
  // 预期 3：最近一次摘要卡（第二次运行）有自己的一份阶段列表
  assert.equal(await f.page.locator('#cronResultsRegion .cron-summary-card [data-cron-stages]').count(), 1, '最近一次摘要卡应显示它自己的阶段列表');
});

// REQ-20261211-004 SPEC-01 影响修订：test:coverage 段经 npm `--` 附加一路 node:test sidecar
// reporter（tap→stdout 保留，stdout 输出与既有口径一致），所以本文件对 npm 替身 calls 的
// 两段编排断言改为结构化形态：段序列（lint / test:coverage 交替）与段名钉死不变；附加的
// 4 个参数按形态断言——前两个固定（tap→stdout），reporter 模块与事件文件是运行产物
//（runtime/cron 下，文件名含运行 id），按「目录 + 文件名形态」断言，不做完整路径精确相等
//（路径含运行 id 与绝对数据目录，不是用例可预知的稳定契约）。
function f_assertTwoSegmentCalls(calls, message) {
  assert.equal(calls.length % 2, 0, `${message}（段数应为偶数：静态检查与覆盖率测试成对）`);
  const expectedCommands = [];
  for (let i = 0; i < calls.length / 2; i++) expectedCommands.push(['eslint'], ['node']);
  assert.deepEqual(calls.map((argv) => argv.slice(0, 1)), expectedCommands, message);
  for (const testArgv of calls.filter((argv) => argv[0] === 'node')) {
    assert.deepEqual(testArgv.slice(1, 3), ['--test', '--experimental-test-coverage'], '覆盖率段为栈目录命令（node --test --experimental-test-coverage，REQ-20261218-006 SPEC-03）');
    assert.match(String(testArgv[3]), /^--test-coverage-exclude=/, '栈命令自带覆盖率统计范围排除旗标（REQ-20261218-006 SPEC-03）');
    const sidecar = testArgv.slice(-4);
    assert.deepEqual(sidecar.slice(0, 2), ['--test-reporter=tap', '--test-reporter-destination=stdout'], 'sidecar 先保留 tap→stdout（REQ-20261211-004 SPEC-01）');
    assert.match(String(sidecar[2]), /^--test-reporter=.+\/runtime\/cron\/slow-case-reporter\.mjs$/, '附加 reporter 模块在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
    assert.match(String(sidecar[3]), /^--test-reporter-destination=.+\/runtime\/cron\/tmp-case-events-.+\.jsonl$/, '附加事件文件在 runtime/cron 运行产物目录（REQ-20261211-004 SPEC-01）');
  }
}
