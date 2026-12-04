// REQ-20261201-012 去掉批次概念——任务面板浏览器功能用例：面板改为 loop 视图，不再出现批次入口。
// 用例经真实页面入口（任务页签 → 批量任务分区）渲染断言，不读产品源码、不替换业务函数。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

// 私有：打开任务页签的 AI 开发分区并等面板就绪（启动区或状态行其一出现）。
async function f_openDevelopPanel(t, options = {}) {
  const f = await i_openBoard(t, options);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="develop"]').click();
  await expect(f.page.locator('#batchDrawer'), "检查当前操作结果：f.page.locator('#batchDrawer')").toBeVisible();
  // 就绪信号：启动区或状态行其一出现（轮询落定后再读文本，避免在空面板上做否定断言）
  await f.page.waitForSelector('#batchDrawer .dev-start, #batchDrawer .dev-loop, #batchDrawer .chip.batch-st', { timeout: 10_000 });
  return f;
}

/**
 * 场景：面板以 loop 为中心——没有「创建批次」「重新执行」，标题是「AI 开发 loop」，有开始与复制调度提示词。
 * 输入：【页面】一条已计划条目；打开任务页签的 AI 开发分区。
 * 预期 1：面板文本含「AI 开发 loop」；预期 2：不含「创建批次」「重新执行」；预期 3：有「开始」与「复制调度提示词」按钮。
 * 单号：REQ-20261201-012（SPEC-06-2）。
 */
test('SC-10 任务面板以 loop 为中心且不再出现批次入口', async function test_SC_10_任务面板以_loop_为中心且不再出现批次入口(t) {
  // 输入：一条可领条目
  const f = await f_openDevelopPanel(t, i_boardData({ items: [i_item(1, { status: 'planned' })] }));
  const drawer = f.page.locator('#batchDrawer');
  const text = await drawer.innerText();
  // 预期 1：标题以 loop 命名
  assert.match(text, /AI 开发 loop/, `面板应有「AI 开发 loop」标题：${text.slice(0, 200)}`);
  // 预期 2：没有批次入口
  assert.doesNotMatch(text, /创建批次/, '面板不应再有「创建批次」');
  assert.equal(await drawer.getByRole('button', { name: /重新执行/ }).count(), 0, '面板不应再有「重新执行」按钮');
  // 预期 3：有开始与复制调度提示词
  await expect(drawer.getByRole('button', { name: /^开始/ }), "SC-10 面板应有「开始」按钮").toBeVisible();
  await expect(drawer.getByRole('button', { name: /复制调度提示词/ }), "SC-10 面板应有「复制调度提示词」按钮").toBeVisible();
});

// 私有：在途 loop 运行的运行记录路径与终止标记文件路径（真实根口径；运行记录不带批次编号）。
const f_RUN_FILE = `${i_BOARD_ROOT}/runtime/dispatch/runs/run-loop-abort-1/run.json`;
const f_LOOP_FILE = `${i_BOARD_ROOT}/runtime/dispatch/loop.json`;

// 私有：播种「一轮正在运行」的起始现场——A 已被 w1 领取认领、运行记录在途；B 已计划待领。
function f_seedRunningRound(fs) {
  fs.writeFileSync(f_RUN_FILE, JSON.stringify({
    version: 1, runId: 'run-loop-abort-1', itemId: i_item(1).id, owner: 'w1', executor: 'subagent',
    createdAt: '2026-12-03T10:00:00.000Z', startedAt: '2026-12-03T10:00:05.000Z', phase: 'running',
    childSessionId: null, attempts: 1, cancelRequested: false, reason: null, reportRef: null,
  }));
}

/**
 * 场景：SC-13 面板「终止本轮」要二次确认；取消不发请求；确认后只写终止标记，在途运行记录不动。
 * 输入：【页面】一轮运行中（A 在途、B 待领）；点「终止本轮」→ 先取消 → 再点并确认「终止任务」。
 * 预期 1：有终止按钮，确认框说明不与规格相反（不说在途会被终止、不说释放项目占用）；
 * 预期 2：取消后没有终止请求、终止标记文件不存在；预期 3：确认后发出终止请求并写入终止标记；
 * 预期 4：在途运行记录与终止前逐字相同；预期 5：面板显示「已终止」与人工终止说明，终止按钮退场。
 * 单号：REQ-20261201-012（SPEC-03-4）。
 */
test('SC-13 面板终止本轮需二次确认且不改写在途运行', async function test_SC_13_面板终止本轮需二次确认且不改写在途运行(t) {
  // 输入：一轮运行中
  const f = await f_openDevelopPanel(t, i_boardData({ items: [i_item(1, { status: 'in-progress', owner: 'w1' }), i_item(2, { status: 'planned' })], seed: f_seedRunningRound }));
  const drawer = f.page.locator('#batchDrawer');
  const confirm = f.page.locator('.confirm-wrap');
  const abortButton = drawer.getByRole('button', { name: '终止本轮', exact: true });
  await expect(abortButton, "SC-13 运行中应有「终止本轮」按钮").toBeVisible();
  // 输入：点终止 → 先取消
  await abortButton.click();
  await expect(confirm, "SC-13 点终止后应出现二次确认").toBeVisible();
  // 预期 1：确认框说明与规格一致（在途不受影响、实施锁保留）
  const dialogText = await confirm.innerText();
  assert.doesNotMatch(dialogText, /释放项目占用|标记人工终止/, `确认框不应说在途会被终止或释放占用（规格：在途不受影响）：${dialogText}`);
  assert.match(dialogText, /停止派发后续项/, `确认框应说明终止只停止派发后续项：${dialogText}`);
  await confirm.getByRole('button', { name: '取消', exact: true }).click();
  await expect(confirm, "SC-13 取消后确认框应关闭").toBeHidden();
  // 预期 2：取消没有副作用
  assert.equal(f.requests('POST', '/api/batch/abort').length, 0, '取消二次确认不应发出终止请求');
  assert.equal(f.environment.fs.exists(f_LOOP_FILE), false, '取消二次确认不应写终止标记');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_RUN_FILE)).phase, 'running', '取消后在途运行仍在进行');
  // 输入：再点终止并确认
  const runBefore = f.environment.fs.readTextFile(f_RUN_FILE);
  await abortButton.click();
  await confirm.getByRole('button', { name: '终止任务', exact: true }).click();
  // 预期 3：发出终止请求并写入终止标记
  await expect.poll(() => f.requests('POST', '/api/batch/abort').at(-1)?.serverResponse?.status, { message: "SC-13 确认后应发出终止请求" }).toBe(200);
  assert.equal(f.requests('POST', '/api/batch/abort').length, 1, '确认一次只发一次终止请求');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_LOOP_FILE)).aborted, true, '终止标记应写入磁盘');
  // 预期 4：在途运行记录未被改写
  assert.equal(f.environment.fs.readTextFile(f_RUN_FILE), runBefore, '终止不应改写在途运行记录');
  // 预期 5：面板如实显示已终止，终止按钮退场
  await expect(drawer.locator('.chip.batch-st'), "SC-13 面板状态应为已终止").toHaveText('已终止');
  await expect(drawer, "SC-13 面板应说明任务已人工终止").toContainText('任务已人工终止');
  assert.equal(await drawer.getByRole('button', { name: '终止本轮', exact: true }).count(), 0, '已终止后不应再有终止按钮');
});

/**
 * 场景：SC-14 终止后（在途还没收尾、队列里还有待领条目）可以再开一轮。
 * 输入：【页面】同 SC-13，经面板终止；再点开新一轮的按钮（「开始」或「启动新一轮」）。
 * 预期 1：终止后面板提供开新一轮的入口；预期 2：点击后启动请求成功；预期 3：终止标记被清除；
 * 预期 4：面板回到未终止状态（不再显示「已终止」）；在途运行记录始终不变。
 * 单号：REQ-20261201-012（SPEC-03-4）。
 */
test('SC-14 终止本轮且在途未收尾时可以再开一轮', async function test_SC_14_终止本轮且在途未收尾时可以再开一轮(t) {
  const f = await f_openDevelopPanel(t, i_boardData({ items: [i_item(1, { status: 'in-progress', owner: 'w1' }), i_item(2, { status: 'planned' })], seed: f_seedRunningRound }));
  const drawer = f.page.locator('#batchDrawer');
  const confirm = f.page.locator('.confirm-wrap');
  const runBefore = f.environment.fs.readTextFile(f_RUN_FILE);
  // 输入：经面板终止本轮
  await drawer.getByRole('button', { name: '终止本轮', exact: true }).click();
  await confirm.getByRole('button', { name: '终止任务', exact: true }).click();
  await expect.poll(() => f.environment.fs.exists(f_LOOP_FILE) && JSON.parse(f.environment.fs.readTextFile(f_LOOP_FILE)).aborted, { message: "SC-14 终止标记应写入" }).toBe(true);
  // 预期 1：有开新一轮的入口（在途未收尾、队列里还有 B）——等终止后的重渲染落定（状态为已终止）再读
  await expect(drawer.locator('.chip.batch-st'), "SC-14 终止后面板状态应为已终止").toHaveText('已终止');
  const restart = drawer.getByRole('button', { name: /^(开始|启动新一轮)/ });
  assert.equal(await restart.count(), 1, '终止后应提供「开始 / 启动新一轮」入口（队列里还有待领条目）');
  // 输入：开新一轮
  const createsBefore = f.requests('POST', '/api/batch/create').length;
  await restart.click();
  // 预期 2：启动请求成功
  await expect.poll(() => f.requests('POST', '/api/batch/create').length, { message: "SC-14 开新一轮应发出启动请求" }).toBe(createsBefore + 1);
  const started = f.requests('POST', '/api/batch/create').at(-1).serverResponse;
  assert.equal(started.status, 200, `开新一轮的启动请求应成功：${JSON.stringify(started.json)}`);
  // 预期 3：终止标记被清除
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_LOOP_FILE)).aborted, false, '开新一轮应清除终止标记');
  // 预期 4：面板不再显示已终止；在途运行记录始终不变
  await expect(drawer.locator('.chip.batch-st'), "SC-14 开新一轮后面板应已重渲染").not.toHaveText('已终止');
  assert.equal(f.environment.fs.readTextFile(f_RUN_FILE), runBefore, '终止与再开一轮都不应改写在途运行记录');
});

/**
 * 场景：SC-15 终止后、在途已经收尾、队列里还有待领条目时，仍可以再开一轮。
 * 输入：【页面】同 SC-13，经面板终止；随后在途运行收尾（装配为已上报的账本形态——回执流程由命令行用例守护）；
 *       再点开新一轮的按钮。
 * 预期 1：面板提供开新一轮的入口；预期 2：启动请求成功（不能被「当前没有可领条目」拒绝——B 还在队列里）；
 * 预期 3：终止标记被清除，B 仍在队列里等待被领。
 * 单号：REQ-20261201-012（SPEC-03-4）。
 */
test('SC-15 终止本轮且在途已收尾时可以再开一轮', async function test_SC_15_终止本轮且在途已收尾时可以再开一轮(t) {
  const f = await f_openDevelopPanel(t, i_boardData({ items: [i_item(1, { status: 'in-progress', owner: 'w1' }), i_item(2, { status: 'planned' })], seed: f_seedRunningRound }));
  const drawer = f.page.locator('#batchDrawer');
  const confirm = f.page.locator('.confirm-wrap');
  // 输入：经面板终止本轮
  await drawer.getByRole('button', { name: '终止本轮', exact: true }).click();
  await confirm.getByRole('button', { name: '终止任务', exact: true }).click();
  await expect.poll(() => f.environment.fs.exists(f_LOOP_FILE) && JSON.parse(f.environment.fs.readTextFile(f_LOOP_FILE)).aborted, { message: "SC-15 终止标记应写入" }).toBe(true);
  // 输入：在途运行收尾（账本形态与 run receipt reported 一致）
  const finished = JSON.parse(f.environment.fs.readTextFile(f_RUN_FILE));
  finished.phase = 'reported';
  finished.finishedAt = '2026-12-03T10:30:00.000Z';
  f.environment.fs.writeTextFile(f_RUN_FILE, JSON.stringify(finished));
  // 预期 1：有开新一轮的入口（B 还在队列里）——等面板按「在途已收尾」重渲染落定再读
  await expect.poll(() => f.requests('GET', '/api/batch/current').at(-1)?.serverResponse?.json.current, { message: "SC-15 面板应已读到在途收尾", timeout: 15_000 }).toBe(null);
  const restart = drawer.getByRole('button', { name: /^(开始|启动新一轮)/ });
  assert.equal(await restart.count(), 1, '在途收尾后、队列里还有待领条目时，应提供「开始 / 启动新一轮」入口');
  // 输入：开新一轮
  const createsBefore = f.requests('POST', '/api/batch/create').length;
  await restart.click();
  await expect.poll(() => f.requests('POST', '/api/batch/create').length, { message: "SC-15 开新一轮应发出启动请求" }).toBe(createsBefore + 1);
  // 预期 2：启动请求成功
  const started = f.requests('POST', '/api/batch/create').at(-1).serverResponse;
  assert.equal(started.status, 200, `队列里还有待领条目时开新一轮应成功：${JSON.stringify(started.json)}`);
  // 预期 3：终止标记清除，B 仍在队列
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_LOOP_FILE)).aborted, false, '开新一轮应清除终止标记');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${i_item(2).id}.json`)).status, 'planned', 'B 应仍在队列里等待被领');
});

// 私有：开发运行记录目录（真实根口径；队列已空 / 重复启动都不应在这里产生记录）。
const f_RUNS_DIR = `${i_BOARD_ROOT}/runtime/dispatch/runs`;
// 私有：读运行目录里的记录数（目录不存在按 0 条算）。
const f_runCount = (f) => (f.environment.fs.exists(f_RUNS_DIR) ? f.environment.fs.listDir(f_RUNS_DIR).length : 0);

/**
 * 场景：SC-25 队列已空时启动不进入运行态——开始按钮不可点、启动请求被服务端拒绝、不产生运行记录。
 * 输入：【页面】没有已计划条目（仅一条已提交，不在队列）；打开任务页签的 AI 开发分区。
 * 预期 1：「开始」按钮不可点，并提示没有可领条目；
 * 预期 2：直接发起启动请求被拒（提示「当前没有可领条目」）；预期 3：不产生运行记录，面板保持未运行。
 * 单号：REQ-20261201-012（SPEC-03-1）。
 */
test('SC-25 队列已空时点开始不进入运行态', async function test_SC_25_队列已空时点开始不进入运行态(t) {
  // 输入：只有一条已提交条目（未接受、未移入计划，不在队列里）
  const f = await f_openDevelopPanel(t, i_boardData({ items: [i_item(1, { status: 'submitted' })] }));
  const drawer = f.page.locator('#batchDrawer');
  const start = drawer.locator('#devStart');
  // 预期 1：开始按钮不可点，提示没有可领条目
  await expect(start, "SC-25 无可领条目时应仍渲染「开始」按钮").toBeVisible();
  await expect(start, "SC-25 无可领条目时「开始」应不可点").toBeDisabled();
  const hint = await start.getAttribute('title');
  assert.match(hint ?? '', /没有可领条目|暂无已计划候选/, `无可领条目时应有提示：${hint}`);
  // 预期 2：服务端兜底拒绝——队列已空时启动请求被拒并说明原因
  const resp = await f.page.evaluate(`fetch('/api/batch/create', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((r) => r.text().then((b) => ({ status: r.status, body: b })))`);
  assert.equal(resp.status, 400, `队列已空时启动请求应被拒绝：${resp.status} ${resp.body}`);
  assert.match(resp.body, /当前没有可领条目/, `拒绝提示应说明没有可领条目：${resp.body}`);
  // 预期 3：不产生运行记录，面板保持未运行（预启动态没有运行状态行，也没有终止按钮）
  assert.equal(f_runCount(f), 0, '队列已空时启动不应产生运行记录');
  assert.equal(await drawer.locator('.chip.batch-st').count(), 0, '面板应保持未运行（无运行状态行）');
  assert.equal(await drawer.getByRole('button', { name: '终止本轮', exact: true }).count(), 0, '未运行时不应有「终止本轮」按钮');
});

/**
 * 场景：SC-26 已有一轮在运行（本轮已开始、队列里还有待领条目）时，再次启动被拒绝，不开出新的一轮。
 * 输入：【页面】本轮已开始（loop.json 有 startedAt）、无在途运行、一条已计划条目待领；打开 AI 开发分区点「开始」。
 * 预期 1：启动请求被拒绝，提示「已有进行中的任务：同一时间只有一轮执行」；
 * 预期 2：本轮起点标记不被重置；预期 3：不产生运行记录，条目仍留在队列里等待被领。
 * 单号：REQ-20261201-012（SPEC-03-2）。
 */
test('SC-26 已有一轮在运行时重复启动被拒绝', async function test_SC_26_已有一轮在运行时重复启动被拒绝(t) {
  // 输入：本轮已开始（起点标记落盘）、无在途、队列里有 B 待领
  const f = await f_openDevelopPanel(t, i_boardData({
    items: [i_item(1, { status: 'planned' })],
    seed: (fs) => fs.writeFileSync(f_LOOP_FILE, JSON.stringify({ version: 1, aborted: false, startedAt: '2026-12-04T08:00:00.000Z' })),
  }));
  const drawer = f.page.locator('#batchDrawer');
  const loopBefore = f.environment.fs.readTextFile(f_LOOP_FILE);
  const start = drawer.locator('#devStart');
  await expect(start, "SC-26 一轮进行中应仍渲染「开始」入口").toBeVisible();
  // 输入：再点一次「开始」
  await start.click();
  // 预期 1：启动请求被拒绝并说明同一时间只有一轮执行
  await expect.poll(() => f.requests('POST', '/api/batch/create').at(-1)?.serverResponse?.status, { message: "SC-26 点开始应发出启动请求" }).toBeDefined();
  const started = f.requests('POST', '/api/batch/create').at(-1).serverResponse;
  assert.equal(started.status, 400, `重复启动应被拒绝：${started.status} ${JSON.stringify(started.json)}`);
  assert.match(started.json?.error ?? '', /已有进行中的任务：同一时间只有一轮执行/, `拒绝提示应说明同一时间只有一轮：${JSON.stringify(started.json)}`);
  // 预期 2：本轮起点标记不被重置
  assert.equal(f.environment.fs.readTextFile(f_LOOP_FILE), loopBefore, '重复启动不应重置本轮起点标记');
  // 预期 3：不产生运行记录，条目仍留在队列里
  assert.equal(f_runCount(f), 0, '重复启动不应产生运行记录');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${i_item(1).id}.json`)).status, 'planned', '待领条目应仍在队列里');
});
