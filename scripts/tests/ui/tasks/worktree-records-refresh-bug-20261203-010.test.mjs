// BUG-20261203-010 EXPECT-02 的补充用例（QA 头脑风暴补路径分支）：运行记录页签已经打开（已按「在途」
// 渲染过一轮）之后，工作区状态发生变化——页面靠轮询重绘时，工作区一格要跟着账本变，不能停在旧状态
//（本单根因：记录行渲染签名曾不含 worktree.state，状态变化不触发重绘）。看板服务经 i_openDevelop 启动真实
// atb serve 并进入任务页；领取、认领、上报、回执经模拟 Agent 走真实 CLI，页面只读不造状态。
// 本文件只放本单新增用例，避免与其他条目共享文件末尾冲突。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';

import { i_openDevelop, i_openPane, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'wt-qa';

// 私有：经 loop 入口领取队首条目并认领，返回 loop next 的返回值
async function f_reserve(owner) {
  const next = await f_mockAgent.json(['loop', 'next', '--by', owner, '--json']);
  await f_mockAgent.call(['claim', next.itemId, '--by', owner]);
  return next;
}

// 私有：在工作区里写一个文件（按需建父目录）
function f_writeInWorktree(worktreePath, rel, text) {
  liteFs.mkdirSync(path.dirname(path.join(worktreePath, rel)), { recursive: true });
  liteFs.writeFileSync(path.join(worktreePath, rel), text);
}

/** 场景：合回失败前就打开了「运行记录」页签（页面已按当时的工作区状态渲染过），随后回执合回失败挂起。
 * 输入：【命令】loop 领取并认领，工作区写实现并上报；【界面】先打开「运行记录」页签读这行；【命令】把看板
 * 目录切到别的分支后交回执（合回失败挂起）。
 * 预期：页签保持打开，页面经轮询刷新后这行的工作区一格出现并显示「合回失败」，不出现「已合回并删除」，
 * 悬停提示保持完整工作区路径。
 * 单号：BUG-20261203-010。
 */
test('SC-44 运行记录页签已打开时合回失败状态随账本刷新', async function testOpenRecordsPaneRefreshesWorktreeState(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [a] }));
  // 输入：领取并认领，工作区里写实现并上报
  const next = await f_reserve(f_OWNER);
  assert.equal(next.itemId, a.id, '批量领取应领到这条需求');
  assert.equal(typeof next.worktree?.path, 'string', 'loop next 的返回应带工作区路径');
  f_writeInWorktree(next.worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  await f_mockAgent.call(['report', a.id, '--summary', '完成', '--by', f_OWNER, '--run', next.runId]);
  // 输入：合回前先打开「运行记录」页签，让页面按当时的状态渲染一轮（此时还没有工作区一格）
  const records = await i_openPane(f, 'records');
  await expect(records.locator('.attempt-table tbody tr', { hasText: a.id }), '合回前运行记录应有这条运行').toBeVisible();
  assert.equal(await records.locator('[data-wt-run]').count(), 0, '合回前不应提前出现工作区一格');
  const cell = records.locator(`[data-wt-run="${next.runId}"]`);
  // 输入：把看板目录切到别的分支后交回执（合回失败挂起）
  f.environment.git.i_run(['switch', '-c', 'feature-qa']);
  const receipt = await f_mockAgent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(receipt.autoCommit.status, 'failed', '看板目录不在 dev 时合回应失败');
  assert.ok(receipt.suspended, '合回失败应挂起当前条目');
  // 预期 1：页签不重开，仅靠页面轮询，工作区一格刷新为合回失败
  await expect(cell, '页签已打开时合回失败状态应随轮询刷新').toContainText('合回失败', { timeout: 20_000 });
  await expect(cell, '清理未确认完成前不得显示已合回并删除').not.toContainText('已合回并删除');
  // 预期 2：悬停提示保持完整工作区路径
  await expect(cell, '工作区一格应保留工作区路径作为悬停提示').toHaveAttribute('title', next.worktree.path);
  assert.equal(liteFs.existsSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`), true, '合回失败挂起时工作区记录应仍在');
});
