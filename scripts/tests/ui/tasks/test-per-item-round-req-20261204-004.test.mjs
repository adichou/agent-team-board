// REQ-20261204-004 AI 测试支持指定条目——指定条目收尾后本轮自动结束（面板可再点开始）的浏览器黑盒用例。
// 装配：非 Git 项目；两条已上报的待测试条目；看板点「按条目发起」开指定轮，随后经真实 atb CLI（与调度
// 会话同边界）指定领取并交失败回执。断言只看页面可见控件、接口请求账本与本轮状态落盘，不读产品源码、
// 不替换业务函数。装配见 scripts/tests/lib/lite-board.mjs（对齐 test-loop-panel-req-20260908-024 的世界形态）。
// 当前实现没有按条目入口与指定领取：用例在按条目入口处按规格预期跑红，作为开发输入。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { fileURLToPath } from 'node:url';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard, i_readItems } from '../../lib/lite-board.mjs';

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

// 私有：打开看板，进入任务页签的「AI 测试」分区并等面板就绪（启动区 / 状态行其一出现）。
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

const f_A = f_reported(1).id;
const f_B = f_reported(2).id;

/**
 * 场景：SPEC-04 指定轮处理完即结束——指定条目收尾后本轮自动结束，面板可再点「开始」。
 * 输入：【页面】A、B 两条待测试条目；点 B 行「按条目发起」开指定轮。【命令】经真实 CLI 指定领取 B
 * （atb test next B --by qa-1 --json）并交失败回执（atb test fail <RUN-ID>）。
 * 预期 1：指定领取领到 B；预期 2：回执后本轮结束（loop.json 落 finishedAt）；预期 3：再点「开始」能成功
 * 开新一轮（启动请求返回 200），A 仍是待测试、留在队列。
 * 单号：REQ-20261204-004。
 */
test('SPEC-04 SC-10 指定条目收尾后本轮自动结束', async function test_spec04_sc10_指定条目收尾后本轮自动结束(t) {
  // 输入：两条待测试条目，进入 AI 测试分区，点 B 行按条目发起
  const f = await f_openTestPanel(t, { items: [f_reported(1), f_reported(2)] });
  const drawer = f.page.locator('#batchDrawer');
  const entryB = drawer.locator('.task-queue-item').filter({ hasText: f_B }).getByRole('button', { name: '按条目发起' });
  assert.equal(await entryB.count(), 1, `${f_B} 行应有「按条目发起」按钮（当前实现没有按条目入口）`);
  const before = f.requests('POST', '/api/test/create').length;
  await entryB.click();
  await expect.poll(() => f.requests('POST', '/api/test/create').length, { message: '按条目发起应发出启动请求' }).toBe(before + 1);
  assert.equal(f.requests('POST', '/api/test/create').at(-1).serverResponse?.status, 200, '按条目发起应启动成功');
  // 输入：经真实 CLI 指定领取 B
  const next = await f_atb(['test', 'next', f_B, '--by', 'qa-1', '--json']);
  // 预期 1：领到指定的 B
  assert.equal(next.code, 0, `指定领取应成功：${next.out} ${next.err}`);
  const receipt = JSON.parse(next.stdout);
  assert.equal(receipt.itemId, f_B, `指定领取应领到 ${f_B}：${next.stdout.slice(0, 400)}`);
  // 输入：对 B 交失败回执
  const failed = await f_atb(['test', 'fail', receipt.runId, '--reason', '示例回执：指定轮收尾验证']);
  assert.equal(failed.code, 0, `失败回执应成功：${failed.stdout} ${failed.stderr}`);
  // 预期 2：指定条目收尾后本轮自动结束
  await expect.poll(() => {
    const raw = f.environment.fs.exists(f_LOOP_FILE) ? f.environment.fs.readTextFile(f_LOOP_FILE) : '';
    return raw ? Boolean(JSON.parse(raw).finishedAt) : false;
  }, { message: '指定条目收尾后本轮应自动结束（finishedAt 落盘）' }).toBe(true);
  // 输入：再点「开始」开新一轮
  const createsBefore = f.requests('POST', '/api/test/create').length;
  await drawer.getByRole('button', { name: '开始', exact: true }).click();
  await expect.poll(() => f.requests('POST', '/api/test/create').length, { message: '本轮结束后应可再点开始' }).toBe(createsBefore + 1);
  // 预期 3：新轮启动成功，A 仍是待测试、留在队列
  assert.equal(f.requests('POST', '/api/test/create').at(-1).serverResponse?.status, 200, '本轮结束后再点开始应成功（不再卡「已有进行中的任务」）');
  const statusA = i_readItems(f).find((entry) => entry.id === f_A);
  assert.equal(statusA?.status, 'in-progress', `A 应仍是待测试（in-progress 且带上报标记）：${JSON.stringify(statusA)}`);
  assert.ok(statusA?.agentCompletedAt, 'A 的上报标记不应被指定轮收尾改动');
});
