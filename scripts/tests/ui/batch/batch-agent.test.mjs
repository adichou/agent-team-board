import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

import { i_openDevelop, i_openPane, i_seedBatch, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';
import { i_lane, i_openItem, i_drawerAct } from '../../lib/req-selectors.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_ID = 'REQ-20261001-001';
const f_OWNER = 'mock-agent';

function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout;
}

async function f_start(t, { items = [i_item(1, { status: 'planned' })], seed = () => {}, setup = () => {}, git: f_git = true, timerMock = false } = {}) {
  const f = await i_openDevelop(t, i_boardData({ items, seed, setup, git: f_git, timerMock }));
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchDrawer'), "检查当前操作结果：f.page.locator('#batchDrawer')").toContainText('待启动');
  return f;
}

/**
 * 场景：批次创建参数校验与页面启动后的重复创建门控。
 * 输入：【文件】一条已计划需求；【Agent】使用已移除参数创建；【界面】启动任务；【Agent】再次创建。
 * 预期：无效参数被拒且页面仍可启动；启动后重复创建被拒，页面展示待启动。
 * 单号：REQ-20261031-004；原 SC-BATCH-14、15、35。
 */
test('创建参数和重复启动从 Agent 与页面共同验证', async function test_创建参数和重复启动从_Agent_与页面共同验证(t) {
  // 输入：【文件】一条已计划需求；【Agent】使用已移除参数创建；【界面】启动任务；【Agent】再次创建。
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(4, { status: 'planned' })] }));
  for (const [args, reason] of [
    [['batch', 'create', '--limit', '10'], /上限设置已移除/],
    [['batch', 'create', '--dev', '张三'], /开发人员设置已移除/],
  ]) {
    const result = await f_mockAgent.run(args);
    assert.notEqual(result.code, 0, '已移除的参数应被拒绝');
    assert.match(result.err + result.out, reason, '应提示对应参数已移除');
  }
  await expect(f.page.locator('#devStart'), "创建参数和重复启动从 Agent 与页面共同验证：f.page.locator('#devStart')").toBeEnabled();
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchDrawer'), "创建参数和重复启动从 Agent 与页面共同验证：f.page.locator('#batchDrawer')").toContainText('待启动');
  const duplicate = await f_mockAgent.run(['batch', 'create']);
  assert.notEqual(duplicate.code, 0, '已有批次时不得重复创建');
  assert.match(duplicate.err + duplicate.out, /已有进行中的任务/, '应说明已有任务');
  await expect(f.page.locator('#devStart'), "创建参数和重复启动从 Agent 与页面共同验证：f.page.locator('#devStart')").toHaveCount(0);
});

/**
 * 场景：用户从页面终止批次，Agent 尝试暂停和恢复该终态批次。
 * 输入：【文件】一条已计划需求；【界面】启动并终止；【Agent】查询摘要并尝试暂停和恢复。
 * 预期：终止状态如实展示，暂停和恢复均失败，终态字段保持不变。
 * 单号：REQ-20261031-004；原 SC-BATCH-18、19。
 */
test('页面终止后 Agent 不能恢复终态批次', async function test_页面终止后_Agent_不能恢复终态批次(t) {
  // 输入：【文件】一条已计划需求；【界面】启动并终止；【Agent】查询摘要并尝试暂停和恢复。
  const f = await f_start(t, { items: [i_item(10, { status: 'planned' })] });
  const summary = await f_mockAgent.json(['batch', 'summary']);
  const batchId = summary.batch.batchId;
  await f.page.locator('#batchAbort').click();
  await f.page.locator('.confirm-box .modal-foot button', { hasText: '终止任务' }).click();
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), "页面终止后 Agent 不能恢复终态批次：f.page.locator('#batchDrawer .chip.batch-st')").toContainText('已终止');
  for (const args of [['batch', 'pause', '--batch', batchId], ['batch', 'pause', '--batch', batchId, '--off']]) {
    const result = await f_mockAgent.run(args);
    assert.notEqual(result.code, 0, '终态批次不得暂停或恢复');
  }
  const after = await f_mockAgent.json(['batch', 'summary', '--batch', batchId]);
  assert.equal(after.batch.status, 'finished', '批次应保持结束');
  assert.equal(after.batch.abortRequested, true, '终止标记应保留');
  assert.equal(after.batch.pauseRequested, false, '拒绝操作不得写入暂停标记');
});

/**
 * 场景：Agent 删除尚未执行的批次并再次删除同一批次。
 * 输入：【文件】一条已计划需求；【界面】启动任务；【Agent】删除该待启动批次两次。
 * 预期：首次删除成功，重复删除失败，页面重新展示启动按钮。
 * 单号：REQ-20261031-004；原 SC-BATCH-20。
 */
test('Agent 删除待启动批次后页面可重新启动', async function test_Agent_删除待启动批次后页面可重新启动(t) {
  // 输入：【文件】一条已计划需求；【界面】启动任务；【Agent】删除该待启动批次两次。
  const f = await f_start(t, { items: [i_item(12, { status: 'planned' })] });
  const batchId = (await f_mockAgent.json(['batch', 'summary'])).batch.batchId;
  await f_mockAgent.call(['batch', 'delete', batchId]);
  const repeat = await f_mockAgent.run(['batch', 'delete', batchId]);
  assert.notEqual(repeat.code, 0, '不得重复删除不存在的批次');
  assert.match(repeat.out + repeat.err, /找不到批次/, '应提示找不到批次');
  await f.page.reload();
  await expect(f.page.locator('#devStart'), "Agent 删除待启动批次后页面可重新启动：f.page.locator('#devStart')").toBeEnabled();
});

/**
 * 场景：任务启动后，用户再把需求移入计划，Agent 完成首项后继续领取。
 * 输入：【文件】一条已计划与一条已接受需求；【界面】启动任务后将后者移入计划；【Agent】完成首项并领取下一项。
 * 预期：后置计划的需求无需重新建批即可领取，页面状态显示已计划。
 * 单号：REQ-20261031-004；原 SC-BATCH-24。
 */
test('任务启动后新计划的需求进入 Agent 候选', async function test_任务启动后新计划的需求进入_Agent_候选(t) {
  // 输入：【文件】一条已计划与一条已接受需求；【界面】启动任务后将后者移入计划；【Agent】完成首项并领取下一项。
  const f = await f_start(t, { items: [i_item(13, { status: 'planned' }), i_item(14, { status: 'accepted' })] });
  await f.page.locator('[data-view="status"]').first().click();
  await i_lane(f, 'accepted');
  await i_openItem(f, 'REQ-20261001-014');
  await f.page.locator(i_drawerAct('planned')).click();
  await expect.poll(async () => (await f_mockAgent.json(['show', 'REQ-20261001-014'])).status, { message: "任务启动后新计划的需求进入 Agent 候选：async () => (await f_mockAgent.json(['show', 'REQ-20261001-014'])).status" }).toBe('planned');
  const first = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  assert.equal(first.itemId, 'REQ-20261001-013', '原计划需求应先领取');
  await f_mockAgent.call(['claim', first.itemId, '--by', f_OWNER]);
  await f_mockAgent.call(['report', first.itemId, '--summary', '实施完成', '--by', f_OWNER, '--run', first.runId]);
  await f_mockAgent.json(['run', 'receipt', first.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  const next = await f_mockAgent.json(['batch', 'next', '--by', 'other-agent']);
  assert.equal(next.itemId, 'REQ-20261001-014', '新计划需求应进入现有批次');
  await f.page.locator('[data-view="runs"]').first().click();
  await expect(f.page.locator('#batchDrawer'), "任务启动后新计划的需求进入 Agent 候选：f.page.locator('#batchDrawer')").toContainText('执行中');
});

/**
 * 场景：已有 100 条结束批次时，Agent 创建新任务。
 * 输入：【文件】100 条已结束的历史批次和一条已计划需求；【Agent】创建新批次；【界面】查看任务。
 * 预期：最旧批次被清理，保留 100 条，新批次可在页面显示为待启动。
 * 单号：REQ-20261031-004；原 SC-BATCH-34。
 */
test('创建新批次时清理超出上限的历史批次', async function test_创建新批次时清理超出上限的历史批次(t) {
  // 输入：【文件】100 条已结束的历史批次和一条已计划需求；【Agent】创建新批次；【界面】查看任务。
  const base = `${i_BOARD_ROOT}/runtime/dispatch/batches`;
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(16, { status: 'planned' })], seed(fs) {
    for (let i = 0; i < 100; i++) {
      const id = `batch-history-${String(i).padStart(3, '0')}`;
      fs.mkdirSync(`${base}/${id}`, { recursive: true });
      fs.writeFileSync(`${base}/${id}/batch.json`, JSON.stringify({
        batchId: id, mode: 'zcode', agent: 'subagent', projectRoot: i_PROJECT_ROOT,
        createdAt: '2025-01-01T00:00:00.000Z', lastActivityAt: '2025-01-01T00:00:00.000Z',
        candidates: [], prompt: '历史任务', status: 'finished', pauseRequested: false,
        abortRequested: false, currentRunId: null,
      }));
    }
  } }));
  assert.equal(f.environment.fs.listDir(base).length, 100, '初始应有 100 条历史批次');
  const created = await f_mockAgent.json(['batch', 'create']);
  assert.equal(created.created, true, '应创建新批次');
  const remaining = f.environment.fs.listDir(base);
  assert.equal(remaining.length, 100, '创建后应保留 100 条批次');
  assert.ok(!remaining.includes('batch-history-000'), '应清理最旧批次');
  assert.ok(remaining.includes(created.batchId), '新批次应保留');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), "创建新批次时清理超出上限的历史批次：f.page.locator('#batchDrawer .chip.batch-st')").toContainText('待启动');
});

/**
 * 场景：存在两条存量排队任务时，Agent 删除队首并继续领取。
 * 输入：【文件】两条先后创建的待启动批次和一条已计划需求；【Agent】删除队首并领取。
 * 预期：后位批次成为队首，Agent 能领取需求，页面展示执行中。
 * 单号：REQ-20261031-004；原 SC-BATCH-21。
 */
test('删除存量队首后 Agent 从后位批次领取', async function test_删除存量队首后_Agent_从后位批次领取(t) {
  // 输入：【文件】两条先后创建的待启动批次和一条已计划需求；【Agent】删除队首并领取。
  const firstId = 'batch-20261001-000000-00b1';
  const secondId = 'batch-20261001-000000-00b2';
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(17, { status: 'planned' })], seed(fs) {
    i_seedBatch(fs, { batchId: firstId, createdAt: '2026-10-01T00:00:00.000Z', status: 'prepared' });
    i_seedBatch(fs, { batchId: secondId, createdAt: '2026-10-02T00:00:00.000Z', status: 'prepared' });
  } }));
  assert.equal((await f_mockAgent.json(['batch', 'summary'])).batch.batchId, firstId, '初始应由最早批次占据队首');
  await f_mockAgent.call(['batch', 'delete', firstId]);
  const next = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  assert.equal(next.batchId, secondId, '删除队首后应从后位批次领取');
  assert.equal(next.itemId, 'REQ-20261001-017', '应领取已计划需求');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), "删除存量队首后 Agent 从后位批次领取：f.page.locator('#batchDrawer .chip.batch-st')").toContainText('执行中');
});

/**
 * 场景：用户启动任务，Agent 领取后页面暂停并恢复领取。
 * 输入：【文件】两条已计划需求；【界面】启动、暂停、恢复；【Agent】领取和尝试再次领取。
 * 预期：在途任务保留，暂停时不得派发，恢复后仍不得绕过在途互斥。
 * 单号：REQ-20261031-004；原 SC-BATCH-16、17、31、32。
 */
test('页面暂停与恢复约束 Agent 领取', async function test_页面暂停与恢复约束_Agent_领取(t) {
  // 输入：【文件】两条已计划需求；【界面】启动、暂停、恢复；【Agent】领取和尝试再次领取。
  const f = await f_start(t, { items: [i_item(1, { status: 'planned' }), i_item(2, { status: 'planned' })] });
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause'), "页面暂停与恢复约束 Agent 领取：f.page.locator('#batchPause')").toContainText('恢复后续领取');
  const paused = await f_mockAgent.run(['batch', 'next', '--by', f_OWNER, '--json']);
  assert.notEqual(paused.code, 0, '暂停时不得领取');
  assert.match(paused.err + paused.out, /暂停/, '应说明暂停原因');
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause'), "页面暂停与恢复约束 Agent 领取：f.page.locator('#batchPause')").toContainText('暂停后续领取');
  const first = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  assert.equal(first.itemId, f_ID, 'Agent 应领取队首需求');
  const runPath = `${i_BOARD_ROOT}/runtime/dispatch/runs/${first.runId}/run.json`;
  const before = f.environment.fs.readTextFile(runPath);
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause'), "页面暂停与恢复约束 Agent 领取：f.page.locator('#batchPause')").toContainText('恢复后续领取');
  const blocked = await f_mockAgent.run(['batch', 'next', '--by', 'other-agent', '--json']);
  assert.notEqual(blocked.code, 0, '暂停时不得领取');
  assert.match(blocked.err + blocked.out, /未收尾|暂停/, '应说明无法领取的原因');
  assert.equal(f.environment.fs.readTextFile(runPath), before, '暂停不得修改在途运行');
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause'), "页面暂停与恢复约束 Agent 领取：f.page.locator('#batchPause')").toContainText('暂停后续领取');
  const occupied = await f_mockAgent.run(['batch', 'next', '--by', 'other-agent', '--json']);
  assert.notEqual(occupied.code, 0, '恢复后在途运行仍应阻止再次领取');
});

/**
 * 场景：页面启动任务，模拟 Agent 经领取、认领、上报与回执完成一项。
 * 输入：【文件】两条已计划需求；【界面】启动任务；【Agent】完整执行第一项并领取第二项。
 * 预期：错误回执被拒，正确回执可重复提交且不重复计数；页面显示执行记录并可继续领取。
 * 单号：REQ-20261031-004；原 SC-BATCH-22、23、27、28、29。
 */
test('Agent 完成回执后页面展示记录并续派', async function test_Agent_完成回执后页面展示记录并续派(t) {
  // 输入：【文件】两条已计划需求；【界面】启动任务；【Agent】完整执行第一项并领取第二项。
  const f = await f_start(t, { items: [i_item(1, { status: 'planned' }), i_item(2, { status: 'planned' })] });
  const first = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  assert.equal(first.itemId, f_ID, '应优先领取最早需求');
  await f_mockAgent.call(['claim', first.itemId, '--by', f_OWNER]);
  const occupied = await f_mockAgent.run(['claim', 'REQ-20261001-002', '--by', 'other-agent']);
  assert.notEqual(occupied.code, 0, '在途认领应阻止其他需求并行实施');
  await f_mockAgent.call(['report', first.itemId, '--summary', '实施完成', '--by', f_OWNER, '--run', first.runId]);
  const invalid = await f_mockAgent.run(['run', 'receipt', first.runId, '--result', 'failed', '--reason', 'x'.repeat(300), '--json']);
  assert.notEqual(invalid.code, 0, '过长原因应被拒绝');
  const receiptArgs = ['run', 'receipt', first.runId, '--result', 'reported', '--report-ref', 'test-report.md'];
  const receipt = await f_mockAgent.json(receiptArgs);
  assert.equal(receipt.result, 'reported', '回执应上报完成');
  const again = await f_mockAgent.json(receiptArgs);
  assert.equal(again.result, 'reported', '重复回执应保持完成结果');
  const summary = await f_mockAgent.json(['batch', 'summary']);
  assert.equal(summary.counts.reported, 1, '重复回执不得重复计数');
  const show = await f_mockAgent.json(['show', first.itemId]);
  assert.equal(show.lastReport.runId, first.runId, '报告应关联本次运行');
  const second = await f_mockAgent.json(['batch', 'next', '--by', 'other-agent']);
  assert.equal(second.itemId, 'REQ-20261001-002', '报告后应续派下一项');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), "Agent 完成回执后页面展示记录并续派：f.page.locator('#batchDrawer')").toContainText('执行中');
});

/**
 * 场景：Agent 释放已预留但尚未认领的运行，再次领取。
 * 输入：【文件】一条已计划需求；【界面】启动任务；【Agent】领取、释放并再次领取。
 * 预期：释放后需求仍是已计划，新运行可重新领取该需求。
 * 单号：REQ-20261031-004；原 SC-BATCH-26。
 */
test('Agent 释放预留后任务可再次领取', async function test_Agent_释放预留后任务可再次领取(t) {
  // 输入：【文件】一条已计划需求；【界面】启动任务；【Agent】领取、释放并再次领取。
  const id = 'REQ-20261001-005';
  const f = await f_start(t, { items: [i_item(5, { status: 'planned' })] });
  const first = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  assert.equal(first.itemId, id, '首次领取应对应已计划需求');
  await f_mockAgent.call(['run', 'release', first.runId, '--reason', '认领冲突']);
  assert.equal((await f_mockAgent.json(['show', id])).status, 'planned', '释放不能改变条目状态');
  const second = await f_mockAgent.json(['batch', 'next', '--by', 'other-agent']);
  assert.equal(second.itemId, id, '释放后需求应重新可领取');
  assert.notEqual(second.runId, first.runId, '重新领取应产生新运行');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), "Agent 释放预留后任务可再次领取：f.page.locator('#batchDrawer')").toContainText('执行中');
});

/**
 * 场景：Agent 报告环境失败，用户从任务页面恢复批次。
 * 输入：【文件】两条已计划需求；【界面】挂起周期定时、手动刷新并在异常后恢复；【Agent】领取并交不安全失败回执。
 * 预期：异常期间停止派发，未领取需求仍为已计划；恢复后可领取另一需求。
 * 单号：REQ-20261031-004；原 SC-BATCH-30。
 */
test('失败回执暂停批次，页面恢复后续派', async function test_失败回执暂停批次_页面恢复后续派(t) {
  // 输入：【文件】两条已计划需求；【界面】挂起周期定时、手动刷新并在异常后恢复；【Agent】领取并交不安全失败回执。
  const f = await f_start(t, { timerMock: true, items: [i_item(6, { status: 'planned' }), i_item(7, { status: 'planned' })] });
  const pollsBefore = f.requests('GET', '/api/board').length;
  const first = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  const lock = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/.locks/impl.lock`));
  assert.equal(lock.batchId, first.batchId, '预留锁应记录所属批次');
  await f_mockAgent.call(['claim', first.itemId, '--by', f_OWNER]);
  const claimedLock = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/.locks/impl.lock`));
  assert.equal(claimedLock.batchId, first.batchId, '认领后锁应保留所属批次');
  const failed = await f_mockAgent.json(['run', 'receipt', first.runId, '--result', 'failed', '--reason', '环境异常', '--no-safe-to-continue']);
  assert.equal(failed.result, 'failed', '失败回执应真实落账');
  const next = await f_mockAgent.run(['batch', 'next', '--by', 'other-agent', '--json']);
  assert.notEqual(next.code, 0, '待核对时不得派发');
  assert.equal((await f_mockAgent.json(['show', 'REQ-20261001-007'])).status, 'planned', '未领取的条目应保持已计划');
  assert.equal(f.requests('GET', '/api/board').length, pollsBefore, '未推进 gate 时不得自动轮询');
  await f.environment.timers.i_tickIntervals();
  assert.equal(f.requests('GET', '/api/board').length, pollsBefore + 1, '手动一步应执行一次实际主轮询');
  await expect(f.page.locator('#batchDrawer'), "失败回执暂停批次，页面恢复后续派：f.page.locator('#batchDrawer')").toContainText('待核对', { timeout: 15000 });
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause'), "失败回执暂停批次，页面恢复后续派：f.page.locator('#batchPause')").toContainText('恢复后续领取');
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause'), "失败回执暂停批次，页面恢复后续派：f.page.locator('#batchPause')").toContainText('暂停后续领取');
  const resumed = await f_mockAgent.json(['batch', 'next', '--by', 'other-agent']);
  assert.equal(resumed.itemId, 'REQ-20261001-007', '人工恢复后应领取剩余需求');
});

/**
 * 场景：用户启动两项任务，Agent 依次执行并查询分页记录。
 * 输入：【文件】两条已计划需求；【界面】启动任务并手动推进轮询；【Agent】两次领取认领上报及回执，再查询记录。
 * 预期：两项均已上报，记录带标题且分页返回一项，页面可查看运行记录。
 * 单号：REQ-20261031-004；原 SC-BATCH-22、23、32。
 */
test('Agent 顺序执行后记录和分页可查询', async function test_Agent_顺序执行后记录和分页可查询(t) {
  // 输入：【文件】两条已计划需求；【界面】启动任务并手动推进轮询；【Agent】两次领取认领上报及回执，再查询记录。
  const f = await f_start(t, { timerMock: true, items: [i_item(8, { status: 'planned' }), i_item(9, { status: 'planned' })] });
  const pollsBefore = f.requests('GET', '/api/board').length;
  for (const [index, id] of ['REQ-20261001-008', 'REQ-20261001-009'].entries()) {
    const owner = `mock-agent-${index}`;
    const next = await f_mockAgent.json(['batch', 'next', '--by', owner]);
    assert.equal(next.itemId, id, '应按队列顺序领取');
    await f_mockAgent.call(['claim', id, '--by', owner]);
    await f_mockAgent.call(['report', id, '--summary', '实施完成', '--by', owner, '--run', next.runId]);
    await f_mockAgent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  }
  const check = await f_mockAgent.json(['batch', 'check']);
  assert.equal(check.nextAction, 'stop', '全部处理后应停止派发');
  assert.equal(check.counts.reported, 2, '应统计两次上报');
  const records = await f_mockAgent.json(['batch', 'records']);
  assert.ok(records.total >= 2, '应保留两次运行记录');
  assert.ok(Buffer.byteLength(JSON.stringify(records)) <= 2048, '记录载荷应不超过 2 KiB');
  const page = await f_mockAgent.json(['batch', 'records', '--offset', '1', '--limit', '1']);
  assert.equal(page.records.length, 1, '分页应返回一条记录');
  assert.equal(f.requests('GET', '/api/board').length, pollsBefore, 'Agent 执行期间不得自动推进页面主轮询');
  await f.environment.timers.i_tickIntervals();
  assert.equal(f.requests('GET', '/api/board').length, pollsBefore + 1, '记录刷新应由一次手动轮询驱动');
  const recordsPane = await i_openPane(f, 'records');
  await expect(recordsPane, "Agent 顺序执行后记录和分页可查询：recordsPane").toContainText('REQ-20261001-008');
});

/**
 * 场景：Agent 收口时保留领取前已脏但实施期间未修改的文件。
 * 输入：【文件】跟踪文件领取前修改；【界面】启动任务；【Agent】认领后新增业务文件、测试文件和条目说明。
 * 预期：本次三类改动提交，预先修改且未动的文件保留工作区；页面没有待人工确认。
 * 单号：REQ-20261031-004；原 SC-BATCH-41、43。
 */
test('未触碰的预留前脏文件不进入自动提交', async function test_未触碰的预留前脏文件不进入自动提交(t) {
  // 输入：【文件】跟踪文件领取前修改；【界面】启动任务；【Agent】认领后新增业务文件、测试文件和条目说明。
  const rel = 'src/preexisting.js';
  const f = await f_start(t, { git: false,
    items: [i_item(3, { status: 'planned' })],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
      fs.mkdirSync(`${i_PROJECT_ROOT}/src`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/${rel}`, 'base\n');
    },
    setup() {
      f_git(['init', '-b', 'dev']);
      f_git(['add', '-A', '--', '.']);
      f_git(['commit', '-q', '-m', '初始化']);
      liteFs.appendFileSync(`${i_PROJECT_ROOT}/${rel}`, '领取前修改\n');
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/scratch.txt`, '领取前未跟踪\n');
    },
  });
  const first = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  await f_mockAgent.call(['claim', first.itemId, '--by', f_OWNER]);
  liteFs.appendFileSync(`${i_PROJECT_ROOT}/scratch.txt`, '本次补充\n');
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/src/new.js`, '本次业务\n');
  liteFs.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/scripts/tests/new.test.mjs`, '本次测试\n');
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${first.itemId}/README.md`, '\n本次文档\n');
  await f_mockAgent.call(['report', first.itemId, '--summary', '实施完成', '--by', f_OWNER, '--run', first.runId]);
  const receipt = await f_mockAgent.json(['run', 'receipt', first.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(receipt.autoCommit.status, 'committed', '本次改动应自动提交');
  assert.equal(receipt.autoCommit.commits.length, 3, `文档、测试和业务应分别提交：${JSON.stringify(receipt.autoCommit)}；${f_git(['status', '--porcelain'])}`);
  assert.ok(!receipt.autoCommit.pendingManual?.includes(rel), '未触碰的旧改动不应要求人工确认');
  const status = f_git(['status', '--porcelain']);
  assert.match(status, /src\/preexisting\.js/, '旧改动应保留');
  assert.doesNotMatch(status, /src\/new\.js|new\.test\.mjs|scratch\.txt/, '本次业务、测试与修改过的未跟踪文件应已提交');
  await f.page.reload();
  await expect(f.page.locator('[data-confirm-card]'), "未触碰的预留前脏文件不进入自动提交：f.page.locator('[data-confirm-card]')").toHaveCount(0);
});
/**
 * 场景：用户启动任务，Agent 收口预留前已修改且实施期间再次修改的文件。
 * 输入：【文件】受 Git 跟踪的源码在领取前已修改；【界面】启动任务并手动推进轮询；【Agent】领取认领后继续修改并上报。
 * 预期：自动收口显式标记待人工路径，页面展示待确认，不将该路径提交。
 * 单号：REQ-20261031-004；原 SC-BATCH-40、41、42。
 */
test('预留前脏文件再次修改后进入页面人工确认', async function test_预留前脏文件再次修改后进入页面人工确认(t) {
  // 输入：【文件】受 Git 跟踪的源码在领取前已修改；【界面】启动任务并手动推进轮询；【Agent】领取认领后继续修改并上报。
  const rel = 'src/pre-dirty.js';
  const f = await f_start(t, { git: false, timerMock: true,
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
      fs.mkdirSync(`${i_PROJECT_ROOT}/src`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/${rel}`, 'base\n');
    },
    setup() {
      f_git(['init', '-b', 'dev']);
      f_git(['add', '-A', '--', '.']);
      f_git(['commit', '-q', '-m', '初始化']);
      liteFs.appendFileSync(`${i_PROJECT_ROOT}/${rel}`, '领取前修改\n');
    },
  });
  const pollsBefore = f.requests('GET', '/api/board').length;
  const first = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  await f_mockAgent.call(['claim', first.itemId, '--by', f_OWNER]);
  liteFs.appendFileSync(`${i_PROJECT_ROOT}/${rel}`, '实施期间修改\n');
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${f_ID}/README.md`, '\n实施补充\n');
  await f_mockAgent.call(['report', first.itemId, '--summary', '实施完成', '--by', f_OWNER, '--run', first.runId]);
  const receipt = await f_mockAgent.json(['run', 'receipt', first.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.ok(receipt.autoCommit.pendingManual?.includes(rel), '回执应指出领取前已脏且再次修改的路径');
  assert.match(f_git(['status', '--porcelain']), /src\/pre-dirty\.js/, '待人工路径应保留在工作区');
  assert.equal(f.requests('GET', '/api/board').length, pollsBefore, '收口期间页面主轮询应保持挂起');
  await f.environment.timers.i_tickIntervals();
  assert.equal(f.requests('GET', '/api/board').length, pollsBefore + 1, '人工确认卡应通过手动轮询实际加载');
  await expect(f.page.locator(`[data-confirm-card="${f_ID}"]`), "预留前脏文件再次修改后进入页面人工确认：f.page.locator(`[data-confirm-card=\"${f_ID}\"]`)").toBeVisible({ timeout: 15000 });
  const before = f_git(['rev-list', '--count', 'HEAD']);
  const repeated = await f_mockAgent.json(['run', 'receipt', first.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(repeated.result, 'reported', '重复回执应保持已上报');
  assert.equal(f_git(['rev-list', '--count', 'HEAD']), before, '重复回执不得产生新提交');
  const retry = await f_mockAgent.json(['run', 'autocommit', first.runId]);
  assert.equal(retry.autoCommit.status, 'skipped', '等待人工确认时自动提交重试应跳过');
  assert.match(retry.autoCommit.reason, /待人工确认/, '重试应指向人工确认');
  assert.equal(f_git(['rev-list', '--count', 'HEAD']), before, '自动提交重试不得产生重复提交');
});

/**
 * 场景：Agent 上报带长标题需求，自动提交保留完整标题。
 * 输入：【文件】长标题已计划需求和已初始化 Git；【界面】启动任务；【Agent】领取认领并上报文档修改。
 * 预期：文档自动提交，提交主题完整包含长标题与单号，页面无待人工确认。
 * 单号：REQ-20261031-004；BUG-20260914-021；原 SC-BATCH-46。
 */
test('长标题在 Agent 自动收口提交中完整保留', async function test_长标题在_Agent_自动收口提交中完整保留(t) {
  // 输入：【文件】长标题已计划需求和已初始化 Git；【界面】启动任务；【Agent】领取认领并上报文档修改。
  const title = '分支浏览页面中的 main 分支通过发布流程推送的文字删掉';
  const id = 'REQ-20261001-011';
  const f = await f_start(t, { git: false,
    items: [i_item(11, { status: 'planned', title })],
    seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n'); },
    setup() {
      f_git(['init', '-b', 'dev']);
      f_git(['add', '-A', '--', '.']);
      f_git(['commit', '-q', '-m', '初始化']);
    },
  });
  const run = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, id, '应领取长标题需求');
  await f_mockAgent.call(['claim', id, '--by', f_OWNER]);
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${id}/README.md`, '\n实施文档\n');
  await f_mockAgent.call(['report', id, '--summary', '实施完成', '--by', f_OWNER, '--run', run.runId]);
  const receipt = await f_mockAgent.json(['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(receipt.autoCommit.status, 'committed', '条目文档应自动提交');
  const subjects = f_git(['log', '--format=%s']).trim().split('\n');
  assert.ok(subjects.includes(`doc: ${title} ${id}`), '提交主题应完整保留长标题和单号');
  await f.page.reload();
  await expect(f.page.locator('[data-confirm-card]'), "长标题在 Agent 自动收口提交中完整保留：f.page.locator('[data-confirm-card]')").toHaveCount(0);
});

/**
 * 场景：Agent 收口时仅剩领取前已脏且本次再次修改的文件。
 * 输入：【文件】已跟踪源码领取前已修改；【界面】启动任务并手动推进轮询；【Agent】认领后修改源码，上报并预先提交条目文档。
 * 预期：自动收口跳过并列明待人工文件，不产生自动提交，页面展示待确认。
 * 单号：REQ-20261031-004；原 SC-BATCH-44。
 */
test('只有待人工文件时自动收口如实跳过', async function test_只有待人工文件时自动收口如实跳过(t) {
  // 输入：【文件】已跟踪源码领取前已修改；【界面】启动任务并手动推进轮询；【Agent】认领后修改源码，上报并预先提交条目文档。
  const id = 'REQ-20261001-015';
  const rel = 'src/only-pending.js';
  const f = await f_start(t, { git: false, timerMock: true,
    items: [i_item(15, { status: 'planned' })],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
      fs.mkdirSync(`${i_PROJECT_ROOT}/src`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/${rel}`, 'base\n');
    },
    setup() {
      f_git(['init', '-b', 'dev']);
      f_git(['add', '-A', '--', '.']);
      f_git(['commit', '-q', '-m', '初始化']);
      liteFs.appendFileSync(`${i_PROJECT_ROOT}/${rel}`, '领取前修改\n');
    },
  });
  const pollsBefore = f.requests('GET', '/api/board').length;
  const run = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  await f_mockAgent.call(['claim', id, '--by', f_OWNER]);
  liteFs.appendFileSync(`${i_PROJECT_ROOT}/${rel}`, '实施期间修改\n');
  await f_mockAgent.call(['report', id, '--summary', '实施完成', '--by', f_OWNER, '--run', run.runId]);
  f_git(['add', '-A', '--', `agent-team-board/data/requirements/${id}`]);
  f_git(['commit', '-q', '-m', '预先提交文档']);
  const before = f_git(['rev-list', '--count', 'HEAD']);
  const receipt = await f_mockAgent.json(['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(receipt.autoCommit.status, 'skipped', '无可自动提交文件时应跳过');
  assert.ok(receipt.autoCommit.pendingManual?.includes(rel), '应列出待人工文件');
  assert.equal(f_git(['rev-list', '--count', 'HEAD']), before, '不得产生新的自动提交');
  assert.equal(f.requests('GET', '/api/board').length, pollsBefore, '待人工路径收口期间页面主轮询应保持挂起');
  await f.environment.timers.i_tickIntervals();
  assert.equal(f.requests('GET', '/api/board').length, pollsBefore + 1, '手动一步应实际刷新待人工确认卡');
  await expect(f.page.locator(`[data-confirm-card="${id}"]`), "只有待人工文件时自动收口如实跳过：f.page.locator(`[data-confirm-card=\"${id}\"]`)").toBeVisible({ timeout: 15000 });
});

