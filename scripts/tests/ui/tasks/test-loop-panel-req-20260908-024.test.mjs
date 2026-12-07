// REQ-20260908-024 AI 测试 loop 界面：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 覆盖条目 test-cases.md 规格 8 的 8.1～8.8：待测试档「AI 测试」入口跳转、分区布局、队列已空与
// 重复开始的提示、终止本轮二次确认与再开始、运行中展示（当前条目 / 已用时长 / 可领与已处理计数 /
// 逐条绿红的本轮记录）、加载中与读取失败文案、中英文同步。
// 装配：非 Git 项目（领取不建工作区）；在途运行经真实 atb CLI（atb test next）领取产生，运行账本
// 形态与命令行用例一致；已处理条目的运行记录（逐条绿红）作为初始数据写进任务账本（回执核验由
// 命令行用例守护，本文件只验证面板如何呈现）。接口读取失败 / 加载中经故障注入（响应挂起、503）。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { fileURLToPath } from 'node:url';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

const f_ATB_CLI = fileURLToPath(new URL('../../../atb.mjs', import.meta.url));
const f_TEST_DIR = `${i_BOARD_ROOT}/runtime/test`;
const f_LOOP_FILE = `${f_TEST_DIR}/loop.json`;

// 私有：一条「待测试」条目（in-progress 且已上报）；number 越小上报越早。
function f_reported(number, overrides = {}) {
  const reportedAt = `2026-12-04T01:0${number}:00.000Z`;
  return i_item(number, {
    id: `REQ-20261204-${String(770 + number).padStart(3, '0')}`, title: `待测试条目 ${number}`, status: 'in-progress',
    agentCompletedAt: reportedAt,
    lastReport: { at: reportedAt, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null },
    ...overrides,
  });
}

// 私有：一条已处理条目的运行记录（新用例逐条绿红；红灯时合回成功后退回已计划）。
function f_doneRecord(itemId, title, { runId, at, cases }) {
  return {
    version: 1, runId, itemId, type: 'requirement', itemTitle: title, owner: 'qa-0', executor: 'subagent',
    phase: 'done', createdAt: at, startedAt: null, finishedAt: at, completedAt: at, reportedAt: at,
    reason: null, summary: `补了 ${cases.length} 条用例`, issues: [], existingCaseRefs: [], claim: null,
    worktree: null, targetBranch: null,
    cases: cases.map(([name, result]) => ({ file: 'scripts/tests/ui/sample.test.mjs', method: 'testSample', name, result, detail: result === 'fail' ? '断言失败：退出码与预期不一致' : null })),
    counts: { green: cases.filter(([, result]) => result === 'pass').length, red: cases.filter(([, result]) => result === 'fail').length },
    merge: { status: 'committed', commits: [{ hash: 'abcdef1234567', subject: `test: ${title} ${itemId}` }], reason: null, at, attempts: 1 },
    mergeBackDeferred: null, transition: { status: 'returned-to-planned', at }, attempts: [],
  };
}

// 私有：经真实 CLI 入口执行 atb 命令（与调度会话同边界）。
async function f_atb(args) {
  const proc = liteChildProcess.spawn('node', [f_ATB_CLI, ...args], { cwd: i_PROJECT_ROOT });
  let stdout = '';
  let stderr = '';
  proc.stdout.on('data', (chunk) => { stdout += String(chunk); });
  proc.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const closed = await liteChildProcess.waitForClose(proc);
  return { ...closed, stdout, stderr };
}

// 私有：真实 CLI 领取一项并断言领到的是 expectedId。
async function f_claim(expectedId) {
  const claimed = await f_atb(['test', 'next', '--by', 'qa-1', '--json']);
  assert.equal(claimed.code, 0, `领取应成功：${claimed.stdout} ${claimed.stderr}`);
  const receipt = JSON.parse(claimed.stdout);
  assert.equal(receipt.itemId, expectedId, `应领到最早上报的可领条目 ${expectedId}：${claimed.stdout.slice(0, 300)}`);
  return receipt;
}

// 私有：打开看板，进入任务页签的「AI 测试」分区并等面板就绪（启动区 / 状态行 / 读取失败说明其一出现）。
async function f_openTestPanel(t, provided = {}) {
  const f = await i_openBoard(t, i_boardData({ git: false, ...provided }));
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#batchDrawer [data-bmode="test"]').click();
  await expect(f.page.locator('#batchDrawer'), '检查当前操作结果：f.page.locator(\'#batchDrawer\')').toBeVisible();
  await f.page.waitForSelector('#batchDrawer .dev-start, #batchDrawer .batch-status-line, #batchDrawer .notice.warn', { timeout: 10_000 });
  return f;
}

// 私有：点「开始」并等启动请求返回给定状态码。
async function f_clickStart(f, drawer, status) {
  const before = f.requests('POST', '/api/test/create').length;
  await drawer.getByRole('button', { name: '开始', exact: true }).click();
  await expect.poll(() => f.requests('POST', '/api/test/create').length, { message: '点「开始」应发出启动请求' }).toBe(before + 1);
  const response = f.requests('POST', '/api/test/create').at(-1).serverResponse;
  assert.equal(response.status, status, `启动请求应返回 ${status}：${JSON.stringify(response.json)}`);
  return response.json;
}

/**
 * 场景：待测试档的条目列表处有「AI 测试」入口，点击后跳到任务页签的「AI 测试」分区（只跳转、不建任务）。
 * 输入：【页面】一条待测试条目；切到「待测试」档，点筛选栏的「AI 测试」入口。
 * 预期 1：入口可见且为图标按钮（读屏名称 aria-label 为「AI 测试」，BUG-20261206-001 起不再显示文字）；
 * 预期 2：点击后进入任务页签，「AI 测试」页签为当前分区，面板标题「AI 测试 loop」；
 * 预期 3：跳转不发出启动请求、不写本轮状态。
 * 单号：REQ-20260908-024（test-cases.md 8.1）。
 * 单号：BUG-20261206-001（入口图标化，文案断言改读 aria-label）。
 */
test('8.1 待测试档的 AI 测试入口跳到任务页签 AI 测试分区', async function test_8_1_待测试档的_AI_测试入口跳到任务页签_AI_测试分区(t) {
  // 输入：一条待测试条目，切到待测试档
  const f = await i_openBoard(t, i_boardData({ items: [f_reported(1)], git: false }));
  await f.page.locator(i_SEL.laneChipOf('confirming')).click();
  const entry = f.page.locator(i_SEL.laneQuickEntry);
  // 预期 1：入口可见、为图标按钮（读屏名称正确、无可见文字）
  await expect(entry, '8.1 待测试档应有「AI 测试」入口').toBeVisible();
  await expect(entry, '8.1 入口读屏名称应为「AI 测试」').toHaveAttribute('aria-label', 'AI 测试');
  assert.equal(await entry.evaluate(el => (el.textContent || '').trim()), '', '入口应图标化（无可见文字）');
  assert.equal(await entry.isDisabled(), false, '有待测试条目时入口应可点');
  // 输入：点击入口
  await entry.click();
  // 预期 2：进入任务页签的 AI 测试分区
  await expect(f.page.locator(i_SEL.runsView), '8.1 点击后应进入任务页签').toBeVisible();
  await expect(f.page.locator(i_SEL.reqView), '8.1 进入任务页签后需求列表应让位').toBeHidden();
  await expect(f.page.locator('#batchDrawer [data-bmode="test"]'), '8.1「AI 测试」页签应为当前分区').toHaveClass(/active/);
  await expect(f.page.locator('#batchDrawer'), '8.1 面板标题应为「AI 测试 loop」').toContainText('AI 测试 loop');
  // 预期 3：只跳转，不建任务
  assert.equal(f.requests('POST', '/api/test/create').length, 0, '入口只跳转，不应发出启动请求');
  assert.equal(f.environment.fs.exists(f_LOOP_FILE), false, '跳转不应写本轮状态（尚未开始）');
});

/**
 * 场景：「AI 测试 loop」分区紧挨「AI 分析」「AI 开发」，标题与布局样式沿用 AI 开发分区，有三个按钮。
 * 输入：【页面】两条待测试条目；查看未运行时的分区；点「开始」后经真实 CLI 领取一项，再查看运行中的分区。
 * 预期 1：页签顺序为 AI 分析、AI 开发、AI 测试；预期 2：未运行时是与 AI 开发同款的启动区（标题、开始、复制调度提示词）；
 * 预期 3：运行中有状态行与「开始」「复制调度提示词」「终止本轮」三个按钮；预期 4：二级页签与 AI 开发分区同为概况 / 队列 / 提示词 / 记录。
 * 单号：REQ-20260908-024（test-cases.md 8.2）。
 */
test('8.2 AI 测试 loop 分区布局沿用 AI 开发分区', async function test_8_2_AI_测试_loop_分区布局沿用_AI_开发分区(t) {
  // 输入：两条待测试条目
  const f = await f_openTestPanel(t, { items: [f_reported(1), f_reported(2)] });
  const drawer = f.page.locator('#batchDrawer');
  // 预期 1：页签顺序
  const tabs = await drawer.locator('.batch-modes [data-bmode]').evaluateAll((nodes) => nodes.map((node) => [node.dataset.bmode, node.textContent.trim()]));
  assert.deepEqual(tabs.slice(0, 3), [['refine', 'AI 分析'], ['develop', 'AI 开发'], ['test', 'AI 测试']], `「AI 测试」应紧挨「AI 分析」「AI 开发」：${JSON.stringify(tabs)}`);
  // 预期 2：未运行时的启动区（与 AI 开发同一套结构与样式类）
  const start = drawer.locator('.dev-start');
  await expect(start, '8.2 未运行时应显示启动区').toBeVisible();
  await expect(start.locator('h4.dev-loop'), '8.2 启动区标题应为「AI 测试 loop」').toHaveText('AI 测试 loop');
  await expect(start.getByRole('button', { name: '开始', exact: true }), '8.2 启动区应有「开始」').toBeVisible();
  await expect(start.getByRole('button', { name: '复制调度提示词', exact: true }), '8.2 启动区应有「复制调度提示词」').toBeVisible();
  await expect(start, '8.2 启动区应列出待测试队列').toContainText('REQ-20261204-771');
  // 输入：开始一轮，再经真实 CLI 领取一项
  await f_clickStart(f, drawer, 200);
  await f_claim('REQ-20261204-771');
  // 预期 3：运行中的面板——状态行与三个按钮
  await expect(drawer.locator('.batch-status-line .chip.batch-st'), '8.2 开始并领取后应显示运行状态').toHaveText('执行中');
  await expect(drawer.locator('h4.dev-loop'), '8.2 运行面板标题应为「AI 测试 loop」').toHaveText('AI 测试 loop');
  await expect(drawer.getByRole('button', { name: '开始', exact: true }), '8.2 运行中应有「开始」').toBeVisible();
  await expect(drawer.getByRole('button', { name: '复制调度提示词', exact: true }), '8.2 运行中应有「复制调度提示词」').toBeVisible();
  await expect(drawer.getByRole('button', { name: '终止本轮', exact: true }), '8.2 运行中应有「终止本轮」').toBeVisible();
  // 预期 4：二级页签与 AI 开发分区同款
  const panes = await drawer.locator('.task-pane-tab[data-task-scope="test"]').evaluateAll((nodes) => nodes.map((node) => node.textContent.trim()));
  assert.deepEqual(panes, ['概况', '队列', '提示词', '记录'], `二级页签应与 AI 开发分区同为概况 / 队列 / 提示词 / 记录：${JSON.stringify(panes)}`);
  await expect(drawer.locator('.task-pane[data-pane="overview"][data-pane-scope="test"]'), '8.2 概况应有运行信息区（当前条目信息格或当前运行列表，REQ-20261204-007）').toContainText(/当前条目|当前运行/);
});

/**
 * 场景：没有待测试条目时点「开始」——提示队列已空，面板保持未运行。
 * 输入：【页面】没有待测试条目；点「开始」。
 * 预期 1：提示「当前没有待测试条目」；预期 2：启动请求被服务端拒绝（400）；
 * 预期 3：面板仍是启动区（没有运行状态、没有终止按钮），本轮状态未被写成已开始。
 * 单号：REQ-20260908-024（test-cases.md 8.3）。
 */
test('8.3 队列已空时点开始提示当前没有待测试条目', async function test_8_3_队列已空时点开始提示当前没有待测试条目(t) {
  // 输入：没有待测试条目，点「开始」
  const f = await f_openTestPanel(t, { items: [] });
  const drawer = f.page.locator('#batchDrawer');
  await f_clickStart(f, drawer, 400);
  // 预期 1：提示文案
  await expect(f.page.locator(i_SEL.toast), '8.3 应提示队列已空').toContainText('当前没有待测试条目');
  // 预期 2 已由 f_clickStart 断言（400）；预期 3：面板保持未运行
  await expect(drawer.locator('.dev-start'), '8.3 队列已空时面板应保持启动区').toBeVisible();
  assert.equal(await drawer.locator('.chip.batch-st').count(), 0, '队列已空时不应出现运行状态');
  assert.equal(await drawer.getByRole('button', { name: '终止本轮', exact: true }).count(), 0, '队列已空时不应出现终止按钮');
  assert.equal(await drawer.locator('.batch-status-line').count(), 0, '队列已空时不应出现运行状态行（不显示误导性的「运行中」）');
  assert.equal(f.environment.fs.exists(f_LOOP_FILE), false, '队列已空时不应把本轮写成已开始');
});

/**
 * 场景：已有一轮 AI 测试在运行时再点「开始」——提示同一时间只有一轮执行，不开第二轮。
 * 输入：【页面】两条待测试条目；点「开始」开一轮，经真实 CLI 领取一项；再点「开始」。
 * 预期 1：提示「已有进行中的任务：同一时间只有一轮执行」；预期 2：第二次启动请求被拒绝（400），本轮起点不变、在途运行记录不变。
 * 单号：REQ-20260908-024（test-cases.md 8.4）。
 */
test('8.4 已有运行时再点开始提示同一时间只有一轮执行', async function test_8_4_已有运行时再点开始提示同一时间只有一轮执行(t) {
  // 输入：开始一轮并领取一项
  const f = await f_openTestPanel(t, { items: [f_reported(1), f_reported(2)] });
  const drawer = f.page.locator('#batchDrawer');
  await f_clickStart(f, drawer, 200);
  const receipt = await f_claim('REQ-20261204-771');
  const runFile = `${f_TEST_DIR}/runs/${receipt.runId}/run.json`;
  const runBefore = f.environment.fs.readTextFile(runFile);
  const loopBefore = f.environment.fs.readTextFile(f_LOOP_FILE);
  // 输入：再点「开始」
  await f_clickStart(f, drawer, 400);
  // 预期 1：提示文案
  await expect(f.page.locator(i_SEL.toast), '8.4 应提示同一时间只有一轮执行').toContainText('已有进行中的任务：同一时间只有一轮执行');
  // 预期 2：本轮与在途运行不变
  assert.equal(f.environment.fs.readTextFile(f_LOOP_FILE), loopBefore, '重复开始不应重置本轮起点');
  assert.equal(f.environment.fs.readTextFile(runFile), runBefore, '重复开始不应改写在途运行记录');
  await expect(drawer.locator('.batch-status-line .chip.batch-st'), '8.4 重复开始后仍应是同一轮在运行').toHaveText('执行中');
});

/**
 * 场景：「终止本轮」要二次确认，确认框文字与行为一致；终止后可以再点「开始」开新一轮。
 * 输入：【页面】两条待测试条目；开始一轮并领取一项；点「终止本轮」→ 先取消 → 再点并确认「终止任务」→ 再点「开始」。
 * 预期 1：确认框说明只停止派发后续项、在途不受影响，之后可再开始；
 * 预期 2：取消不发请求、不写终止标记；预期 3：确认后发出终止请求并写入终止标记，在途运行记录不变；
 * 预期 4：面板显示「已终止」；预期 5：之后可以再点「开始」开新一轮（终止标记清除、在途运行记录仍不变）。
 * 单号：REQ-20260908-024（test-cases.md 8.5）。
 */
test('8.5 终止本轮二次确认且之后可以再开始', async function test_8_5_终止本轮二次确认且之后可以再开始(t) {
  // 输入：开始一轮并领取一项
  const f = await f_openTestPanel(t, { items: [f_reported(1), f_reported(2)] });
  const drawer = f.page.locator('#batchDrawer');
  const confirm = f.page.locator('.confirm-wrap');
  await f_clickStart(f, drawer, 200);
  const receipt = await f_claim('REQ-20261204-771');
  const runFile = `${f_TEST_DIR}/runs/${receipt.runId}/run.json`;
  const runBefore = f.environment.fs.readTextFile(runFile);
  const abortButton = drawer.getByRole('button', { name: '终止本轮', exact: true });
  await expect(abortButton, '8.5 运行中应有「终止本轮」').toBeVisible();
  // 输入：点终止 → 先取消
  await abortButton.click();
  await expect(confirm, '8.5 点终止后应出现二次确认').toBeVisible();
  // 预期 1：确认框文字与行为一致
  const dialogText = await confirm.innerText();
  assert.match(dialogText, /停止派发后续项/, `确认框应说明只停止派发后续项：${dialogText}`);
  assert.match(dialogText, /在途[^\n]*不受影响/, `确认框应说明在途不受影响：${dialogText}`);
  assert.doesNotMatch(dialogText, /释放|终止在途|在途[^\n]*被终止/, `确认框不应说在途会被终止或释放占用：${dialogText}`);
  assert.match(dialogText, /再点「开始」/, `确认框应说明之后可以再开始：${dialogText}`);
  await confirm.getByRole('button', { name: '取消', exact: true }).click();
  await expect(confirm, '8.5 取消后确认框应关闭').toBeHidden();
  // 预期 2：取消没有副作用
  assert.equal(f.requests('POST', '/api/test/abort').length, 0, '取消二次确认不应发出终止请求');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_LOOP_FILE)).aborted, false, '取消二次确认不应写终止标记');
  // 输入：再点终止并确认
  await abortButton.click();
  await confirm.getByRole('button', { name: '终止任务', exact: true }).click();
  // 预期 3：发出终止请求并写入终止标记；在途运行记录不被改写
  await expect.poll(() => f.requests('POST', '/api/test/abort').at(-1)?.serverResponse?.status, { message: '8.5 确认后应发出终止请求' }).toBe(200);
  assert.equal(f.requests('POST', '/api/test/abort').length, 1, '确认一次只发一次终止请求');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_LOOP_FILE)).aborted, true, '终止标记应写入');
  assert.equal(f.environment.fs.readTextFile(runFile), runBefore, '终止不应改写在途运行记录');
  // 预期 4：面板如实显示已终止
  await expect(drawer.locator('.chip.batch-st'), '8.5 面板状态应为已终止').toHaveText('已终止');
  // 预期 5：之后可以再点「开始」开新一轮
  await f_clickStart(f, drawer, 200);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_LOOP_FILE)).aborted, false, '再开始应清除终止标记');
  await expect(drawer.locator('.chip.batch-st'), '8.5 再开始后不应仍显示已终止').not.toHaveText('已终止');
  assert.equal(f.environment.fs.readTextFile(runFile), runBefore, '终止与再开始都不应改写在途运行记录');
});

/**
 * 场景：一轮 AI 测试运行中、已处理部分条目——面板显示当前条目、已用时长、可领与已处理计数、本轮记录，记录里能看出每条新增用例是绿是红。
 * 输入：【页面】条目 A 已处理（新用例一绿一红，运行记录作为初始数据写入账本）、B 与 C 待测试；经真实 CLI 领取 B；查看概况与记录分区。
 * 预期 1：当前条目是 B，显示已用时长；预期 2：计数显示可领 1（C）、已处理 1（A）、新用例绿 1 红 1；
 * 预期 3：本轮记录列出 A，绿用例与红用例分别标出，红灯用例名称可见。
 * 单号：REQ-20260908-024（test-cases.md 8.6）。
 */
test('8.6 运行中展示当前条目已用时长计数与逐条绿红的记录', async function test_8_6_运行中展示当前条目已用时长计数与逐条绿红的记录(t) {
  // 输入：A 已处理（账本初始数据），B、C 待测试
  const a = f_reported(1, { status: 'planned', agentCompletedAt: null, lastReport: null });
  const b = f_reported(2);
  const c = f_reported(3);
  const green = '新增用例 1：空队列领取返回停止';
  const red = '新增用例 2：工作区失效的条目不派发';
  const done = f_doneRecord(a.id, a.title, { runId: 'run-20261204-010500-ab12', at: '2026-12-04T01:05:00.000Z', cases: [[green, 'pass'], [red, 'fail']] });
  const f = await f_openTestPanel(t, {
    items: [a, b, c],
    seed(fs) {
      fs.mkdirSync(`${f_TEST_DIR}/runs/${done.runId}`, { recursive: true });
      fs.writeFileSync(`${f_TEST_DIR}/runs/${done.runId}/run.json`, JSON.stringify(done));
      fs.writeFileSync(f_LOOP_FILE, JSON.stringify({ version: 1, aborted: false, startedAt: '2026-12-04T01:04:00.000Z', finishedAt: null }));
    },
  });
  const drawer = f.page.locator('#batchDrawer');
  // 输入：经真实 CLI 领取 B
  const receipt = await f_claim(b.id);
  const overview = drawer.locator('.task-pane[data-pane="overview"][data-pane-scope="test"]');
  // 预期 1：在途运行与已用时长可见（概况形态随 REQ-20261204-007 为「当前运行」列表，此处按信息可见断言）
  await expect(overview, '8.6 应显示在途条目 B').toContainText(b.id);
  await expect(overview, '8.6 应显示已用时长').toContainText(/已用时 \d+:\d{2}/);
  // 预期 2：可领与已处理计数、逐条绿红汇总
  const stats = overview.locator('.task-stats');
  await expect(stats, '8.6 可领计数应为 1（C）').toContainText('可领 1');
  await expect(stats, '8.6 已处理计数应为 1（A）').toContainText('已处理 1');
  await expect(stats, '8.6 新用例应汇总绿 1 红 1').toContainText('绿 1');
  await expect(stats, '8.6 新用例应汇总绿 1 红 1').toContainText('红 1');
  // 预期 3：本轮记录逐条绿红
  await drawer.locator('.task-pane-tab[data-task-scope="test"][data-task-pane="records"]').click();
  const row = drawer.locator(`.task-records tr[data-test-run="${done.runId}"]`);
  await expect(row, '8.6 本轮记录应列出已处理的 A').toContainText(a.id);
  await expect(row.locator('.qa-case.qa-green'), '8.6 绿灯用例应标绿').toContainText('绿');
  await expect(row.locator('.qa-case.qa-green'), '8.6 绿灯用例名称应可见').toContainText(green);
  await expect(row.locator('.qa-case.qa-red'), '8.6 红灯用例应标红').toContainText('红');
  await expect(row.locator('.qa-case.qa-red'), '8.6 红灯用例名称应可见').toContainText(red);
  assert.equal(await row.locator('.qa-case').count(), 2, '记录里应逐条列出全部新增用例');
  // 在途的 B 也有一行记录，标为处理中
  await expect(drawer.locator(`.task-records tr[data-test-run="${receipt.runId}"]`), '8.6 在途的 B 也应出现在记录里').toContainText('处理中');
});

/**
 * 场景：面板数据加载中 / 接口读取失败时，分别显示加载中、读取失败的文字说明，不出现空白或误导性的「运行中」。
 * 输入：【故障】把 /api/test/current 的响应挂起 → 查看分区；放行后再让该接口返回 503 → 查看分区 → 移除故障点「重试」。
 * 预期 1：加载中显示「AI 测试面板加载中…」，没有运行状态与终止按钮；预期 2：放行后读到真实数据；
 * 预期 3：读取失败显示「AI 测试面板读取失败」与服务端原因，没有「执行中」；预期 4：点「重试」后恢复。
 * 单号：REQ-20260908-024（test-cases.md 8.7）。
 */
test('8.7 加载中与读取失败各有文字说明', async function test_8_7_加载中与读取失败各有文字说明(t) {
  const a = f_reported(1);
  // 输入：挂起面板数据读取
  const gate = Promise.withResolvers();
  const loading = await i_openBoard(t, i_boardData({
    items: [a], git: false,
    faults: [{ method: 'GET', path: '/api/test/current', phase: 'response', wait: gate.promise }],
  }));
  try {
    await loading.page.getByRole('button', { name: '任务', exact: true }).click();
    await loading.page.locator('#batchDrawer [data-bmode="test"]').click();
    const drawer = loading.page.locator('#batchDrawer');
    // 预期 1：加载中
    await expect(drawer, '8.7 加载中应有文字说明').toContainText('AI 测试面板加载中');
    assert.doesNotMatch(await drawer.innerText(), /运行中|执行中/, '加载中不应出现误导性的「执行中」');
    assert.equal(await drawer.getByRole('button', { name: '终止本轮', exact: true }).count(), 0, '加载中不应出现终止按钮');
    // 输入：放行
    gate.resolve();
    // 预期 2：读到真实数据（启动区）
    await expect(drawer.locator('.dev-start'), '8.7 放行后应读到真实数据').toBeVisible({ timeout: 15_000 });
  } finally {
    gate.resolve();
  }
  // 输入：接口读取失败
  let removeFault = () => {};
  const failed = await i_openBoard(t, i_boardData({
    items: [a], git: false,
    setup(env) {
      removeFault = env.http.injectFault({ method: 'GET', path: '/api/test/current', status: 503, body: { error: 'AI 测试面板暂不可读（用例注入）' } });
    },
  }));
  await failed.page.getByRole('button', { name: '任务', exact: true }).click();
  await failed.page.locator('#batchDrawer [data-bmode="test"]').click();
  const drawer = failed.page.locator('#batchDrawer');
  // 预期 3：读取失败
  await expect(drawer, '8.7 读取失败应有文字说明').toContainText('AI 测试面板读取失败');
  await expect(drawer, '8.7 读取失败应带出服务端原因').toContainText('AI 测试面板暂不可读（用例注入）');
  assert.doesNotMatch(await drawer.innerText(), /运行中|执行中/, '读取失败不应出现误导性的「执行中」');
  assert.equal(await drawer.getByRole('button', { name: '终止本轮', exact: true }).count(), 0, '读取失败不应出现终止按钮');
  // 输入：移除故障后点「重试」
  removeFault();
  await drawer.getByRole('button', { name: '重试', exact: true }).click();
  // 预期 4：恢复
  await expect(drawer.locator('.dev-start'), '8.7 重试成功后应显示启动区').toBeVisible();
  await expect(drawer, '8.7 重试成功后不应残留读取失败说明').not.toContainText('AI 测试面板读取失败');
});

/**
 * 场景：界面语言切换为英文后，AI 测试分区的全部新增文案都有英文（中文原文为键，静态精确或动态插值同步，无漏翻）。
 * 输入：【页面】一条已处理条目（逐条绿红记录）与一条待测试条目（标题用英文数据）；切到英文；依次查看待测试档入口、分区
 * （未运行 → 运行中 → 终止确认框）、重复开始与读取失败的提示；再用一次全新打开查看加载中与队列已空的提示。
 * 预期 1：入口、页签、标题、按钮、启动区说明为英文；预期 2：运行状态、概况信息（当前条目信息格或当前运行区块）、计数、记录（逐条绿红、合回、流转、表头）为英文；
 * 预期 3：终止确认框标题与说明为英文；预期 4：重复开始、读取失败、加载中、队列已空的提示为英文且不含中文；
 * 预期 5：新增中文文案在词典里都有英文词条（静态精确或动态插值），切回中文还原。
 * 单号：REQ-20260908-024（test-cases.md 8.8）。
 */
test('8.8 AI 测试分区文案中英文同步', async function test_8_8_AI_测试分区文案中英文同步(t) {
  // 输入：A 已处理（账本初始数据）、B 待测试；界面切到英文
  const a = f_reported(1, { status: 'planned', agentCompletedAt: null, lastReport: null, title: 'Reported item 1' });
  const b = f_reported(2, { title: 'Reported item 2' });
  const done = f_doneRecord(a.id, a.title, { runId: 'run-20261204-010500-ab12', at: '2026-12-04T01:05:00.000Z', cases: [['case one', 'pass'], ['case two', 'fail']] });
  const f = await i_openBoard(t, i_boardData({
    items: [a, b], git: false,
    seed(fs) {
      fs.mkdirSync(`${f_TEST_DIR}/runs/${done.runId}`, { recursive: true });
      fs.writeFileSync(`${f_TEST_DIR}/runs/${done.runId}/run.json`, JSON.stringify(done));
    },
  }));
  const page = f.page;
  const f_zh = /[\u4e00-\u9fff]/;
  await page.locator('#btnLang').click();
  await expect(page.locator('html'), '切换后界面语言为英文').toHaveAttribute('lang', 'en');
  // 预期 1：入口、页签、标题、按钮、启动区说明
  await page.locator(i_SEL.laneChipOf('confirming')).click();
  const entry = page.locator(i_SEL.laneQuickEntry);
  await expect(entry, '8.8 英文入口读屏名称（图标化后语义由 aria-label 承载，BUG-20261206-001）').toHaveAttribute('aria-label', 'AI testing');
  assert.equal(await entry.getAttribute('title'), 'Jump to the AI testing section of the Tasks page: AI testing adds test cases only for items awaiting test, independent of checkboxes', '英文入口悬停提示应已翻译');
  await entry.click();
  const drawer = page.locator('#batchDrawer');
  await expect(drawer.locator('[data-bmode="test"]'), '8.8 英文页签').toHaveText('AI testing');
  // 有以前的运行记录、当前没有开着的轮次：面板呈现已结束的轮次（标题与三个按钮为英文）
  await expect(drawer.locator('h4.dev-loop'), '8.8 英文标题').toHaveText('AI testing loop');
  await expect(drawer.locator('.chip.batch-st'), '8.8 英文「已结束」状态').toHaveText('Finished');
  const finishedNotice = await drawer.locator('.notice.ok').innerText();
  assert.doesNotMatch(finishedNotice, f_zh, `英文「本轮已处理完毕」说明不应残留中文：${finishedNotice}`);
  await expect(drawer.getByRole('button', { name: 'Start', exact: true }), '8.8 英文「开始」').toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Copy dispatch prompt', exact: true }), '8.8 英文「复制调度提示词」').toBeVisible();
  // 输入：开始一轮并领取一项
  await drawer.getByRole('button', { name: 'Start', exact: true }).click();
  await expect.poll(() => f.requests('POST', '/api/test/create').at(-1)?.serverResponse?.status, { message: '8.8 英文界面开一轮应成功' }).toBe(200);
  await f_claim(b.id);
  // 预期 2：开一轮后的提示、运行中三个按钮与状态行
  const createdToast = page.locator(i_SEL.toast);
  await expect(createdToast, '8.8 英文开一轮提示').toContainText('AI testing task created and prompt copied');
  await expect(drawer.getByRole('button', { name: 'Start', exact: true }), '8.8 英文运行中「开始」').toBeVisible();
  await expect(drawer.getByRole('button', { name: 'Copy dispatch prompt', exact: true }), '8.8 英文运行中「复制调度提示词」').toBeVisible();
  await expect(drawer.getByRole('button', { name: 'End this round', exact: true }), '8.8 英文「终止本轮」').toBeVisible();
  // 预期 2：运行状态、信息格、计数、记录逐条绿红
  const overview = drawer.locator('.task-pane[data-pane="overview"][data-pane-scope="test"]');
  await expect(drawer.locator('.chip.batch-st'), '8.8 英文运行状态').toHaveText('Running');
  const statusLine = await drawer.locator('.batch-status-line').innerText();
  assert.doesNotMatch(statusLine, f_zh, `英文状态行不应残留中文：${statusLine}`);
  // 概况形态随 REQ-20261204-007 把「当前条目」信息格合并为「当前运行」区块（同 8.2/8.6 口径按概况容器断言）
  const meta = await overview.innerText();
  assert.match(meta, /Current item|Current runs/, `英文概况应有当前条目标签或当前运行区块：${meta}`);
  assert.match(meta, /Elapsed \d+:\d{2}/, `英文概况应有已用时长：${meta}`);
  assert.doesNotMatch(meta, f_zh, `英文概况不应残留中文：${meta}`);
  const statsText = await overview.locator('.task-stats').innerText();
  for (const part of ['Claimable', 'Processed', 'Abnormal', 'Processing', 'New cases', 'Green 1', 'Red 1']) {
    assert.ok(statsText.includes(part), `英文计数应含「${part}」：${statsText}`);
  }
  assert.doesNotMatch(statsText, f_zh, `英文计数不应残留中文：${statsText}`);
  await drawer.locator('.task-pane-tab[data-task-scope="test"][data-task-pane="records"]').click();
  const row = drawer.locator(`.task-records tr[data-test-run="${done.runId}"]`);
  await expect(row.locator('.qa-case.qa-green .chip'), '8.8 英文绿灯标记').toHaveText('Green');
  await expect(row.locator('.qa-case.qa-red .chip'), '8.8 英文红灯标记').toHaveText('Red');
  await expect(row, '8.8 英文合回结论').toContainText('Merged back');
  await expect(row, '8.8 英文流转结论').toContainText('Returned to planned');
  const heads = await drawer.locator('.qa-records thead th').evaluateAll((nodes) => nodes.map((node) => node.textContent.trim()));
  assert.deepEqual(heads, ['Requirements / Bugs', 'Run status', 'Cases added', 'Merge', 'Transition', 'Count'], `英文表头：${JSON.stringify(heads)}`);
  // 预期 3：终止确认框
  await drawer.locator('.task-pane-tab[data-task-scope="test"][data-task-pane="overview"]').click();
  await drawer.getByRole('button', { name: 'End this round', exact: true }).click();
  const confirm = page.locator('.confirm-wrap');
  await expect(confirm.locator('.confirm-title'), '8.8 英文确认框标题').toHaveText('Abort AI testing task?');
  const dialogText = await confirm.innerText();
  assert.match(dialogText, /no further items are dispatched/i, `英文确认框应说明停止派发后续项：${dialogText}`);
  assert.match(dialogText, /in-flight[^\n]*unaffected/i, `英文确认框应说明在途不受影响：${dialogText}`);
  assert.doesNotMatch(dialogText, f_zh, `英文确认框不应残留中文：${dialogText}`);
  await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
  // 预期 4：重复开始的提示
  await drawer.getByRole('button', { name: 'Start', exact: true }).click();
  await expect.poll(() => f.requests('POST', '/api/test/create').length, { message: '8.8 英文界面重复开始应发出请求' }).toBe(2);
  const runningToast = page.locator(i_SEL.toast);
  await expect(runningToast, '8.8 英文重复开始提示').toContainText('Already running: only one round runs at a time');
  assert.doesNotMatch(await runningToast.innerText(), f_zh, `英文重复开始提示不应残留中文：${await runningToast.innerText()}`);
  // 预期 4（续）：读取失败的提示（上一次结果保留 + 失败说明）
  const removeFault = f.environment.http.injectFault({ method: 'GET', path: '/api/test/current', status: 503, body: { error: 'panel unavailable (injected)' } });
  try {
    await expect(drawer, '8.8 英文读取失败说明', { timeout: 15_000 }).toContainText('AI testing panel refresh failed: panel unavailable (injected)');
    assert.doesNotMatch(await drawer.locator('.notice.warn').first().innerText(), f_zh, '英文读取失败说明不应残留中文');
  } finally {
    removeFault();
  }
  // 预期 5：词典登记完整
  const missing = await page.evaluate(() => {
    const { EN, EN_DYNAMIC } = window.ATBI18N._dict;
    const keys = [
      'AI 测试', '▶ AI 测试', 'AI 测试 loop', '已用时长', '可领', '新用例', '绿', '红', '新增用例', '合回', '流转', '已合回', '合回待补做', '无合回步骤',
      '已退回已计划', '停在待测试', '退回失败', '等待子代理回执', '等待合回补做', '已开始一轮：等待调度会话领取', '终止 AI 测试任务？', 'AI 测试面板加载中…',
      '复制调度提示词并开始一轮（子代理以 QA 身份只补用例、不改业务实现）', '复制调度提示词，粘贴到任意 Agent 会话即可开始领取',
      '点击跳到任务页「AI 测试」分区：AI 测试给待测试条目只补用例，与勾选无关', '暂无待测试条目：条目开发上报后进入待测试队列',
      '（空，等待条目开发上报）', '暂无待测试条目：开发上报后的条目会自动进入队列。', // REQ-20261207-002：搜索不再过滤待测试队列，「没有匹配的待测试条目，清空搜索恢复。」随过滤取消退出词典清单
      '任务已人工终止：停止派发后续项；在途子代理请在对应子代理会话人工停止；之后可以再点「开始」开新一轮。',
      '本轮待测试队列已处理完毕：可再点「开始」开新一轮（运行中新上报的条目会重新进入队列）。',
      'AI 测试只补用例、不改业务实现：新用例有红灯时，合回后条目自动退回「已计划」交 AI 开发修正；全绿则停在「待测试」等人工确认完成。',
      '确认后停止派发后续项：不再领取下一项，本轮全部处理记录保留；在途测试不受影响（子代理仍可交回执，新用例照常核验、合回）。在途子代理需在对应 Agent 会话人工停止。之后可以再点「开始」开新一轮。',
      '当前没有待测试条目：条目开发上报（atb report）后进入待测试队列',
      '当前没有待测试条目：有条目的新用例已核验通过、合回等待定时测试结束后自动补做',
      '已有进行中的任务：同一时间只有一轮执行（在途运行未收尾：等待子代理交回执；要在新会话继续本轮请点「复制调度提示词」，要重新开一轮请先「终止本轮」）',
      '已有进行中的任务：同一时间只有一轮执行（本轮已开始、等待调度会话领取；要在新会话继续本轮请点「复制调度提示词」，要重新开一轮请先「终止本轮」）',
    ];
    const dynamicKeys = [
      'AI 测试面板读取失败：◇', 'AI 测试面板刷新失败：◇（显示的是上一次读取的结果）', '绿 ◇ / 红 ◇', '待测试队列（可领 ◇ 项）', '另有 ◇ 项暂不可领取',
      '子代理模式（提示词通用，任意 Agent 会话可执行） · 开始 ◇',
      '✓ AI 测试任务已创建、提示词已复制，请在当前项目的 Agent 会话粘贴发送（待测试候选 ◇；状态：待启动）', '✓ 已终止 AI 测试任务：◇',
      '当前没有待测试条目：暂不可领取——◇',
      '待测试队列（按上报时间最旧优先）：◇——运行中新上报的条目自动进入队列。AI 测试以 QA 身份对待测试条目只补用例：对照规格补缺、头脑风暴补路径分支，红灯就是找到的问题。开始即开一轮：复制调度提示词并粘贴进 Agent 会话，子代理会一直领取到队列取空（复制成功 ≠ 执行中，登记运行后才算执行中）。',
    ];
    return [...keys.filter((key) => !Object.hasOwn(EN, key)).map((key) => `静态：${key}`), ...dynamicKeys.filter((key) => !Object.hasOwn(EN_DYNAMIC, key)).map((key) => `动态：${key}`)];
  });
  assert.deepEqual(missing, [], `新增文案都应有英文词条：${missing.join('；')}`);
  // 预期 5（续）：切回中文还原
  await page.locator('#btnLang').click();
  await expect(drawer.locator('h4.dev-loop'), '切回中文后标题还原').toHaveText('AI 测试 loop');
  // 输入：全新打开（没有待测试条目），先挂起面板数据读取
  const gate = Promise.withResolvers();
  const fresh = await i_openBoard(t, i_boardData({
    items: [], git: false,
    faults: [{ method: 'GET', path: '/api/test/current', phase: 'response', wait: gate.promise }],
  }));
  try {
    await fresh.page.locator('#btnLang').click();
    await fresh.page.getByRole('button', { name: 'Tasks', exact: true }).click();
    await fresh.page.locator('#batchDrawer [data-bmode="test"]').click();
    const freshDrawer = fresh.page.locator('#batchDrawer');
    // 预期 4（续）：加载中的提示
    await expect(freshDrawer, '8.8 英文加载中说明').toContainText('Loading the AI testing panel');
    gate.resolve();
    // 输入：队列已空时点开始
    await expect(freshDrawer.locator('.dev-start'), '8.8 放行后应显示启动区').toBeVisible({ timeout: 15_000 });
    // 预期 1（续）：启动区标题与说明为英文
    await expect(freshDrawer.locator('.dev-start h4.dev-loop'), '8.8 英文启动区标题').toHaveText('AI testing loop');
    const startPar = await freshDrawer.locator('.dev-start p.muted').innerText();
    assert.match(startPar, /Items awaiting test \(oldest report first\): \(empty, waiting for items to be reported\)/, `英文启动区说明应以英文开头：${startPar}`);
    assert.doesNotMatch(startPar, f_zh, `英文启动区说明不应残留中文：${startPar}`);
    await freshDrawer.getByRole('button', { name: 'Start', exact: true }).click();
    await expect.poll(() => fresh.requests('POST', '/api/test/create').at(-1)?.serverResponse?.status, { message: '8.8 英文界面队列已空时启动应被拒绝' }).toBe(400);
    const emptyToast = fresh.page.locator(i_SEL.toast);
    await expect(emptyToast, '8.8 英文队列已空提示').toContainText('No items awaiting test');
    assert.doesNotMatch(await emptyToast.innerText(), f_zh, `英文队列已空提示不应残留中文：${await emptyToast.innerText()}`);
  } finally {
    gate.resolve();
  }
});
