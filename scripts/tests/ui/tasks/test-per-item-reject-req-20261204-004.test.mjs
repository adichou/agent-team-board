// REQ-20261204-004 AI 测试支持指定条目——AI 测试（QA）轮补的看板异常反馈用例（浏览器黑盒）。
// 覆盖分析轮用例没走到的分支：面板未刷新时条目已不可领、本轮进行中点「按条目发起」、暂不可领取条目不显示入口。
// 装配：非 Git 项目（领取不建工作区）；真实页面 + 生产前后端（lite 链）；条目状态变化经真实 atb CLI 触发。
// 断言只看页面可见控件、接口请求账本、剪贴板与本轮状态落盘，不读产品源码、不替换业务函数。
// 装配见 scripts/tests/lib/lite-board.mjs（对齐 test-per-item-entry-req-20261204-004 的世界形态）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { fileURLToPath } from 'node:url';
import { i_BOARD_ROOT, i_clipboard, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

const f_LOOP_FILE = `${i_BOARD_ROOT}/runtime/test/loop.json`;
const f_ATB_CLI = fileURLToPath(new URL('../../../atb.mjs', import.meta.url));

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

// 私有：打开看板，进入任务页签的「AI 测试」分区并等面板就绪（启动区 / 状态行 / 读取失败说明其一出现）。
async function f_openTestPanel(t, provided = {}) {
  const f = await i_openBoard(t, i_boardData({ git: false, ...provided }));
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#batchDrawer [data-bmode="test"]').click();
  await expect(f.page.locator('#batchDrawer'), '任务抽屉应可见').toBeVisible();
  await f.page.waitForSelector('#batchDrawer .dev-start, #batchDrawer .batch-status-line, #batchDrawer .notice.warn', { timeout: 10_000 });
  return f;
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

// 私有：真实 CLI 指定领取一项并交失败回执（模拟另一个会话处理过这条条目），返回运行编号。
async function f_claimAndFail(itemId, owner) {
  const claimed = await f_atb(['test', 'next', itemId, '--by', owner, '--json']);
  assert.equal(claimed.code, 0, `前置：另一会话指定领取应成功：${claimed.stdout} ${claimed.stderr}`);
  const receipt = JSON.parse(claimed.stdout);
  const failed = await f_atb(['test', 'fail', receipt.runId, '--reason', '示例回执：另一会话无法补用例']);
  assert.equal(failed.code, 0, `前置：失败回执应成功：${failed.stdout} ${failed.stderr}`);
  return receipt.runId;
}

const f_A = f_reported(1).id;
const f_B = f_reported(2).id;

/**
 * 场景：SPEC-03 看板按条目发起的异常反馈——面板还没刷新时，要发起的条目已被别的会话处理过、此刻不可领。
 * 输入：【页面】A、B 两条待测试条目，启动区队列已显示 B 行按钮。【命令】另一会话经真实 CLI 指定领取 B
 * 并交失败回执。【页面】不刷新，点击 B 行「按条目发起」。
 * 预期 1：按条目启动请求被服务端拒绝（非 200），错误写明 B 的编号与不可领原因；预期 2：toast 原样展示该
 * 提示；预期 3：不复制提示词（剪贴板里没有带 B 编号的领取命令）；预期 4：面板状态不变——仍是启动区，
 * 本轮状态文件未被写成新一轮。
 * 单号：REQ-20261204-004。
 */
test('SPEC-03 SC-20 条目已不可领时按条目发起提示编号与原因且不开轮', async function test_spec03_sc20_条目已不可领时按条目发起提示编号与原因且不开轮(t) {
  // 输入：两条待测试条目，进入 AI 测试分区启动区
  const f = await f_openTestPanel(t, { items: [f_reported(1), f_reported(2)] });
  const drawer = f.page.locator('#batchDrawer');
  const entryB = drawer.locator('.task-queue-item').filter({ hasText: f_B }).getByRole('button', { name: '按条目发起' });
  assert.equal(await entryB.count(), 1, `${f_B} 行应有「按条目发起」按钮`);
  // 输入：另一会话处理了 B，面板未刷新时点击 B 行按条目发起
  await f_claimAndFail(f_B, 'other-session');
  // 另一会话的指定轮收尾会写本轮状态：以它之后的落盘内容作为「点击前」基准
  const loopBefore = f.environment.fs.readTextFile(f_LOOP_FILE);
  const before = f.requests('POST', '/api/test/create').length;
  await entryB.click();
  await expect.poll(() => f.requests('POST', '/api/test/create').length, { message: '点击按条目发起应发出启动请求' }).toBe(before + 1);
  const request = f.requests('POST', '/api/test/create').at(-1);
  // 预期 1：服务端拒绝，错误带编号与原因
  const response = request.serverResponse;
  assert.notEqual(response?.status, 200, `条目不可领时按条目启动不应成功：${JSON.stringify(response?.json)}`);
  const errorText = JSON.stringify(response?.json ?? {});
  assert.ok(errorText.includes(f_B), `服务端错误应写明条目编号 ${f_B}：${errorText.slice(0, 400)}`);
  assert.match(errorText, /失败回执|不可领|不能发起/, `服务端错误应写明不可领原因：${errorText.slice(0, 400)}`);
  // 预期 2：toast 原样展示
  const toast = f.page.locator(i_SEL.toast);
  await expect(toast, '应提示条目不可领').toContainText('不能发起 AI 测试', { timeout: 10_000 });
  await expect(toast, 'toast 应写明条目编号').toContainText(f_B);
  // 预期 3：不复制提示词
  const clipboard = await i_clipboard(f);
  assert.ok(!clipboard.includes(f_B), `条目不可领时不应复制带编号的提示词，剪贴板：${clipboard.slice(0, 200)}`);
  // 预期 4：面板状态不变
  await expect(drawer.locator('.dev-start'), '被拒后面板应仍是启动区').toBeVisible({ timeout: 10_000 });
  assert.equal(await drawer.getByRole('button', { name: '终止本轮', exact: true }).count(), 0, '被拒后不应出现运行中的终止按钮');
  assert.equal(f.environment.fs.readTextFile(f_LOOP_FILE), loopBefore, '被拒时不应改写本轮状态');
});

/**
 * 场景：SPEC-03 本轮进行中点「按条目发起」——同一时间只有一轮执行。
 * 输入：【页面】A、B 两条待测试条目；点「开始」开一轮（未领取）；切到运行中面板的「队列」页签，
 * 点 A 行「按条目发起」。
 * 预期 1：运行中面板的「队列」页签里可领行同样有「按条目发起」入口；预期 2：按条目启动请求被拒绝（非 200），
 * toast 提示「已有进行中的任务：同一时间只有一轮执行」；预期 3：本轮状态不变（起点不变、未改成指定轮）。
 * 单号：REQ-20261204-004。
 */
test('SPEC-03 SC-21 本轮进行中点按条目发起提示同一时间只有一轮执行', async function test_spec03_sc21_本轮进行中点按条目发起提示同一时间只有一轮执行(t) {
  // 输入：两条待测试条目，点「开始」开一轮
  const f = await f_openTestPanel(t, { items: [f_reported(1), f_reported(2)] });
  const drawer = f.page.locator('#batchDrawer');
  await drawer.locator('#testStart').click();
  await expect.poll(() => f.requests('POST', '/api/test/create').length, { message: '点「开始」应发出启动请求' }).toBe(1);
  assert.equal(f.requests('POST', '/api/test/create').at(-1).serverResponse?.status, 200, '前置：开始一轮应成功');
  await expect(drawer.locator('.batch-status-line .chip.batch-st'), '应进入运行中面板').toBeVisible({ timeout: 10_000 });
  const loopBefore = f.environment.fs.readTextFile(f_LOOP_FILE);
  // 输入：切到「队列」页签，点 A 行按条目发起
  await drawer.locator('.task-pane-tab[data-task-scope="test"][data-task-pane="queue"]').click();
  const entryA = drawer.locator('.task-queue-item').filter({ hasText: f_A }).getByRole('button', { name: '按条目发起' });
  // 预期 1：运行中面板的队列页签可领行有入口
  assert.equal(await entryA.count(), 1, `运行中面板「队列」页签的 ${f_A} 行应有「按条目发起」按钮`);
  await entryA.click();
  await expect.poll(() => f.requests('POST', '/api/test/create').length, { message: '点击按条目发起应发出启动请求' }).toBe(2);
  const response = f.requests('POST', '/api/test/create').at(-1).serverResponse;
  // 预期 2：被拒并按现有口径提示
  assert.notEqual(response?.status, 200, `本轮进行中按条目发起不应再开一轮：${JSON.stringify(response?.json)}`);
  await expect(f.page.locator(i_SEL.toast), '应提示同一时间只有一轮执行').toContainText('已有进行中的任务：同一时间只有一轮执行', { timeout: 10_000 });
  // 预期 3：本轮状态不变
  const loopAfter = JSON.parse(f.environment.fs.readTextFile(f_LOOP_FILE));
  const loop = JSON.parse(loopBefore);
  assert.equal(loopAfter.startedAt, loop.startedAt, '被拒时本轮起点不应被重置');
  assert.ok(!loopAfter.specifiedItemId, `被拒时不应把本轮改成指定轮：${JSON.stringify(loopAfter)}`);
});

/**
 * 场景：SPEC-03 暂不可领取的条目不显示「按条目发起」入口，折叠提示保持现状。
 * 输入：【文件】B 的认领锁被别的会话持有（AI 测试在途）。【页面】进入 AI 测试分区的「队列」页签。
 * 预期 1：可领的 A 行有且仅有一个「按条目发起」按钮，队列里没有 B 的行；预期 2：显示「另有 1 项暂不可领取」，
 * 悬停说明写明 B 的编号与原因；预期 3：整段队列列表的按钮总数为 1。
 * 单号：REQ-20261204-004。
 */
test('SPEC-03 SC-22 暂不可领取的条目不显示按条目发起入口', async function test_spec03_sc22_暂不可领取的条目不显示按条目发起入口(t) {
  const f = await f_openTestPanel(t, { items: [f_reported(1), f_reported(2)] });
  // 输入：另一会话领走 B（在途），再刷新面板
  const claimed = await f_atb(['test', 'next', f_B, '--by', 'other-session', '--json']);
  assert.equal(claimed.code, 0, `前置：另一会话指定领取 B 应成功：${claimed.stdout} ${claimed.stderr}`);
  await f.page.locator('#batchDrawer [data-bmode="refine"]').click();
  await f.page.locator('#batchDrawer [data-bmode="test"]').click();
  const drawer = f.page.locator('#batchDrawer');
  // B 在途时面板是运行中形态：队列列表在「队列」页签里
  await drawer.locator('.task-pane-tab[data-task-scope="test"][data-task-pane="queue"]').click();
  await expect(drawer.locator('.task-queue-item').filter({ hasText: f_A }), '刷新后可领的 A 应留在队列').toBeVisible({ timeout: 10_000 });
  await expect(drawer.locator('.task-queue-item').filter({ hasText: f_B }), '在途的 B 不应出现在可领队列').toHaveCount(0);
  // 预期 1：A 行有入口、B 没有行
  const rowA = drawer.locator('.task-queue-item').filter({ hasText: f_A });
  assert.equal(await rowA.getByRole('button', { name: '按条目发起' }).count(), 1, `${f_A} 行应有「按条目发起」按钮`);
  assert.equal(await drawer.locator('[data-test-item-start]').count(), 1, '队列列表只应有一个按条目发起按钮');
  // 预期 2：折叠提示写明 B 与原因
  const skippedNote = drawer.getByText('另有 1 项暂不可领取');
  await expect(skippedNote, '应显示暂不可领取条数').toBeVisible();
  const hover = await skippedNote.getAttribute('title');
  assert.ok(hover.includes(f_B), `暂不可领取说明应写明条目编号 ${f_B}：${hover}`);
});
