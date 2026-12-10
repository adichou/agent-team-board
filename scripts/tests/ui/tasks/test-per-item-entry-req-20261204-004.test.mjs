// REQ-20261204-004 AI 测试支持指定条目——看板「AI 测试」分区按条目发起入口的浏览器黑盒用例。
// 装配：非 Git 项目（领取不建工作区）；两条已上报的待测试条目；真实页面 + 生产前后端（lite 链）。
// 断言只看页面可见控件与接口请求账本、本轮状态落盘，不读产品源码、不替换业务函数。
// 装配见 scripts/tests/lib/lite-board.mjs（对齐 test-loop-panel-req-20260908-024 的世界形态）。
// 当前实现没有按条目入口：队列行没有「按条目发起」按钮，本用例按规格预期跑红，作为开发输入。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

const f_LOOP_FILE = `${i_BOARD_ROOT}/runtime/test/loop.json`;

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

// 私有：打开看板，进入任务页签的「AI 测试」分区并等启动区就绪。
async function f_openTestPanel(t, provided = {}) {
  const f = await i_openBoard(t, i_boardData({ git: false, ...provided }));
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#batchDrawer [data-bmode="test"]').click();
  await expect(f.page.locator('#batchDrawer'), '任务抽屉应可见').toBeVisible();
  await f.page.waitForSelector('#batchDrawer .dev-start, #batchDrawer .batch-status-line, #batchDrawer .notice.warn', { timeout: 10_000 });
  return f;
}

const f_A = f_reported(1).id;
const f_B = f_reported(2).id;

/**
 * 场景：SPEC-03 看板按条目发起——「AI 测试」分区启动区队列的可领条目行有「按条目发起」入口，
 * 点击后按该条目开一轮并复制带条目编号的指定调度提示词。
 * 输入：【页面】A、B 两条待测试条目；进入任务页「AI 测试」分区启动区，点击 B 行的「按条目发起」。
 * 预期 1：B 行（以及可领的 A 行）各有「按条目发起」按钮；预期 2：点击后发出按条目启动请求且成功（200），
 * 请求携带条目编号，返回的提示词包含 B 的编号、带编号的领取命令与只领该条的说明；预期 3：本轮状态落盘。
 * 单号：REQ-20261204-004。
 */
test('SPEC-03 SC-09 队列行按条目发起并复制指定提示词', async function test_spec03_sc09_队列行按条目发起并复制指定提示词(t) {
  // 输入：两条待测试条目，进入 AI 测试分区启动区
  const f = await f_openTestPanel(t, { items: [f_reported(1), f_reported(2)] });
  const drawer = f.page.locator('#batchDrawer');
  const rowB = drawer.locator('.task-queue-item').filter({ hasText: f_B });
  const rowA = drawer.locator('.task-queue-item').filter({ hasText: f_A });
  const entryB = rowB.getByRole('button', { name: '按条目发起' });
  // 预期 1：可领条目行有按条目发起入口
  assert.equal(await entryB.count(), 1, `${f_B} 行应有且仅有一个「按条目发起」按钮（当前实现没有按条目入口）`);
  assert.equal(await rowA.getByRole('button', { name: '按条目发起' }).count(), 1, `${f_A} 行也应有「按条目发起」按钮`);
  // 输入：点击 B 行的按条目发起
  const before = f.requests('POST', '/api/test/create').length;
  await entryB.click();
  await expect.poll(() => f.requests('POST', '/api/test/create').length, { message: '按条目发起应发出按条目启动请求' }).toBe(before + 1);
  const request = f.requests('POST', '/api/test/create').at(-1);
  const response = request.serverResponse;
  assert.equal(response?.status, 200, `按条目发起应启动成功：${JSON.stringify(response?.json)}`);
  // 预期 2：启动请求携带条目编号，返回的提示词带编号、领取命令与只领该条的说明
  assert.ok(JSON.stringify(request.body ?? request.postData ?? '').includes(f_B), `启动请求应携带条目编号 ${f_B}`);
  const prompt = String(response.json?.prompt || '');
  assert.ok(prompt.includes(f_B), `按条目发起复制的调度提示词应包含条目编号 ${f_B}：${prompt.slice(0, 400)}`);
  assert.match(prompt, new RegExp(`test next\\s+${f_B}`), '提示词应带指定条目的领取命令（test next <条目ID>）');
  assert.match(prompt, /只领取|仅领取|只测试|指定条目/, '提示词应说明本轮只领取并测试该指定条目');
  // 预期 3：本轮状态落盘（本轮已开始）
  const loop = JSON.parse(f.environment.fs.readTextFile(f_LOOP_FILE));
  assert.ok(loop.startedAt, '按条目发起应写本轮状态（startedAt 落盘）');
});
