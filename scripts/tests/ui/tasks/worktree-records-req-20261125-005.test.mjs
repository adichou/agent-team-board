// REQ-20261125-005 任务模块的运行记录与待人工确认（SPEC-11、SPEC-05）：运行记录显示工作区路径与状态、
// 「交回分析」的回执显示原因、合回失败进入待人工确认并在人工处理后「确认并继续」完成合回。
// 看板服务经 i_openBoard 启动真实 atb serve 并进入任务页；领取、认领、上报、回执经模拟 Agent 走真实 CLI，
// 页面只读不造状态（确认面板上的核验、保持挂起、确认并继续是人工在页面上的真实点击）。
// 本文件还承接两个被本单淘汰的既有用例的验证点：确认闭环的留痕保存在 runtime（原 confirm-runtime-traces），
// 以及页面的只读 Git 扫描不争用索引锁（原 confirm-git-lock）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openDevelop, i_openPane, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'wt-dev';
const f_NEXT_HINT = 'atb loop next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）';

// 私有：经 loop 入口领取队首条目并认领，返回 loop next 的返回值
//（REQ-20261201-012 移除批次机制：不再有 batch create/next，loop next 实时领已计划队列队首）。
async function f_batchReserve(owner) {
  const next = await f_mockAgent.json(['loop', 'next', '--by', owner, '--json']);
  await f_mockAgent.call(['claim', next.itemId, '--by', owner]);
  return next;
}

// 私有：在工作区里写一个文件（按需建父目录）。
function f_writeInWorktree(worktreePath, rel, text) {
  liteFs.mkdirSync(path.dirname(path.join(worktreePath, rel)), { recursive: true });
  liteFs.writeFileSync(path.join(worktreePath, rel), text);
}

/**
 * 场景：SC-40 运行记录显示工作区路径与状态。
 * 输入：【命令】loop 领取两个条目：甲上报并合回，乙受阻停放；【界面】打开任务页的「运行记录」页签，读两行记录。
 * 预期：合回成功且清理完整成功（工作区目录删除、工作区记录删除）时，甲那行的工作区状态如实显示「已合回并删除」，悬停提示是它的工作区路径；乙那行的状态是「已停放」。BUG-20261203-010 修订：原「已合回，清理待处理」断言的前提（内存 Git 无法核对分支与删除）已失效，litenvi-node 模拟 Git 实测清理可完整成功，界面应如实展示清理成功结果。
 * 单号：REQ-20261125-005。
 */
test('SC-40 运行记录显示工作区路径与状态', async function testRunRecordsShowWorktreePathAndState(t) {
  const a = i_item(1, { status: 'planned' });
  const b = i_item(2, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [a, b] }));
  // 输入：甲走完整的批量收口
  const merged = await f_batchReserve(f_OWNER);
  assert.equal(merged.itemId, a.id, '批量领取应先领到甲');
  assert.equal(typeof merged.worktree?.path, 'string', f_NEXT_HINT);
  f_writeInWorktree(merged.worktree.path, 'src/feat.js', 'export const feat = 1;\n');
  await f_mockAgent.call(['report', a.id, '--summary', '完成', '--by', f_OWNER, '--run', merged.runId]);
  await f_mockAgent.json(['run', 'receipt', merged.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  // 输入：乙领取后交受阻回执
  const parked = await f_batchReserve(f_OWNER);
  assert.equal(parked.itemId, b.id, '甲收口后应领到乙');
  f_writeInWorktree(parked.worktree.path, 'src/wip.js', 'export const wip = 1;\n');
  await f_mockAgent.json(['run', 'receipt', parked.runId, '--result', 'blocked', '--reason', '等待口径确认', '--safe-to-continue']);
  // 输入：打开「运行记录」页签
  const records = await i_openPane(f, 'records');
  // 预期 1：清理完整成功后甲那行如实显示已合回并删除，悬停提示是工作区路径
  assert.equal(liteFs.existsSync(merged.worktree.path), false, '合回收口成功后工作区目录应已删除');
  assert.equal(liteFs.existsSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`), false, '合回收口成功后工作区记录应已删除');
  const mergedCell = records.locator(`[data-wt-run="${merged.runId}"]`);
  await expect(mergedCell, '运行记录应渲染甲那行的工作区一格').toBeVisible();
  assert.match(await mergedCell.textContent(), /已合回并删除/, '清理确实成功完成时应如实显示已合回并删除');
  await expect(mergedCell, '运行记录应保留它的工作区路径作为悬停提示').toHaveAttribute('title', merged.worktree.path);
  // 预期 2：乙那行显示已停放
  await expect(records.locator(`[data-wt-run="${parked.runId}"]`), '停放的运行应显示工作区已停放').toContainText('已停放');
});

/**
 * 场景：SC-41 「交回分析」的回执显示原因。
 * 输入：【命令】loop 领取一个条目交回分析，原因写「SC-01 断言与规格不符」；【界面】打开任务页的「运行记录」页签，读这行记录。
 * 预期：结果标注是「交回分析」；原因一栏是「SC-01 断言与规格不符」。
 * 单号：REQ-20261125-005。
 */
test('SC-41 「交回分析」的回执显示原因', async function testReturnedReceiptShowsReason(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [a] }));
  const reason = 'SC-01 断言与规格不符';
  // 输入：领取并认领后交回分析
  const run = await f_batchReserve(f_OWNER);
  assert.equal(run.itemId, a.id, '批量领取应领到这条需求');
  const raw = await f_mockAgent.run(['run', 'receipt', run.runId, '--result', 'returned', '--reason', reason, '--json']);
  // 预期 1：回执被接受，结果就是交回分析
  assert.equal(raw.code, 0, `交回分析的回执应被接受：${raw.err || raw.out}`);
  assert.equal(JSON.parse(raw.out).result, 'returned', '回执结果应是交回分析');
  // 输入：打开「运行记录」页签
  const records = await i_openPane(f, 'records');
  // 预期 2：这行记录的结果标注是交回分析，原因一栏是回执里写的原因
  const row = records.locator('.attempt-table tbody tr', { hasText: a.id });
  await expect(row, '交回分析的运行结果应标注为交回分析').toContainText('交回分析');
  await expect(row, '交回分析的运行记录应显示回执原因').toContainText(reason);
});

/**
 * 场景：SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回。
 * 输入：【命令】loop 领取并认领，工作区写实现并上报；回执前把看板目录切到别的分支（合回失败）；【界面】读确认卡；人工把看板目录切回 dev 后打开确认面板，核验、保持挂起、确认并继续。
 * 预期：回执里合回失败并挂起，dev 不变；确认卡可见且原因提到看板目录不在 dev；页面的只读 Git 扫描关闭可选锁、不取得索引锁；确认闭环的留痕保存在 runtime，条目目录与 Git 不出现留痕文件；确认并继续后卡片消失，dev 出现本单提交，工作区删除，运行记录如实显示已合回并删除（BUG-20261203-010 修订：模拟 Git 下清理实测完整成功，界面应如实展示；清理未确认完成时才显示「已合回，清理待处理」）。
 * 单号：REQ-20261125-005。
 */
test('SC-42 合回失败进入待人工确认，处理后「确认并继续」完成合回', async function testMergeFailureConfirmAndContinueCompletesMerge(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [a] }));
  const card = f.page.locator(`[data-confirm-card="${a.id}"]`);
  // 输入：批量领取并认领，工作区里写实现并上报
  const next = await f_batchReserve(f_OWNER);
  assert.equal(next.itemId, a.id, '批量领取应领到这条需求');
  assert.equal(typeof next.worktree?.path, 'string', f_NEXT_HINT);
  f_writeInWorktree(next.worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  await f_mockAgent.call(['report', a.id, '--summary', '完成', '--by', f_OWNER, '--run', next.runId]);
  // 输入：回执前把看板目录切到别的分支，再交回执
  const devBefore = f.environment.git.i_run(['rev-parse', 'dev']).stdout.trim();
  f.environment.git.i_run(['switch', '-c', 'feature-x']);
  const receipt = await f_mockAgent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  // 预期 1：合回失败并挂起，dev 不变
  assert.equal(receipt.autoCommit.status, 'failed', `看板目录不在 dev 时合回应失败：${JSON.stringify(receipt)}`);
  assert.ok(receipt.suspended, '合回失败应挂起当前条目');
  assert.equal(f.environment.git.i_run(['rev-parse', 'dev']).stdout.trim(), devBefore, '合回失败时 dev 不应变化');
  // 预期 2：确认卡可见，原因里提到看板目录不在 dev
  await expect(card, '合回失败的条目应出现确认卡').toBeVisible({ timeout: 15_000 });
  await expect(card, '确认卡的原因应提到看板目录不在 dev').toContainText('dev');
  // 输入：模拟人工处理——把看板目录切回 dev，再打开确认面板；期间记录页面发起的 Git 状态扫描
  f.environment.git.i_run(['switch', 'dev']);
  const scans = [];
  const removeScan = mgr.command('git').t_inject({ checkpoint: 'status-scan', onHit(event) { scans.push({ optionalLocks: event.optionalLocks, lockAcquired: event.lockAcquired }); } });
  try {
    await f.page.locator(`[data-confirm-panel="${a.id}"]`).click();
    await expect(f.page.locator('#confirmForm'), '确认面板应打开').toBeVisible();
    await expect.poll(() => scans.length > 0, { timeout: 15_000, message: '打开确认面板后页面应发起 Git 状态扫描' }).toBe(true);
  } finally { removeScan(); }
  // 预期 3：页面的只读 Git 扫描关闭可选锁，不取得索引锁
  assert.equal(scans.every((scan) => scan.optionalLocks === false), true, '页面的只读 Git 扫描应关闭可选锁');
  assert.equal(scans.every((scan) => scan.lockAcquired === false), true, '页面的只读 Git 扫描不得取得索引锁');
  // 输入：在确认面板上核验、保持挂起
  const trace = `${i_BOARD_ROOT}/runtime/confirms/confirmations/${a.id}.md`;
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => liteFs.existsSync(trace), { message: '确认留痕应写入 runtime' }).toBe(true);
  await expect.poll(() => liteFs.readFileSync(trace, 'utf8'), { timeout: 20_000, message: '核验事件应写入 runtime 留痕' }).toMatch(/verified/);
  await f.page.locator('#confirmNote').fill('人工处理：已把看板目录切回 dev');
  await f.page.locator('#confirmKeepBtn').click();
  await expect(f.page.locator('#confirmPanelMsg'), '保持挂起后应有提示').toContainText('已保持挂起');
  assert.match(liteFs.readFileSync(trace, 'utf8'), /kept/, '保持挂起事件应写入 runtime 留痕');
  // 输入：确认并继续
  await f.page.locator('#confirmContinueBtn').click();
  await expect(card, '确认并继续后确认卡应消失').toHaveCount(0, { timeout: 20_000 });
  // 预期 4：确认闭环的留痕保存在 runtime，条目目录和 Git 都不出现留痕文件
  const traceDoc = liteFs.readFileSync(trace, 'utf8');
  assert.match(traceDoc, /declared/, '声明事件应写入 runtime 留痕');
  assert.match(traceDoc, /confirmed/, '确认事件应写入 runtime 留痕');
  assert.match(traceDoc, /第 1 轮/, '留痕应保留轮次');
  const itemDir = `${i_BOARD_ROOT}/data/requirements/${a.id}`;
  assert.equal(liteFs.existsSync(`${itemDir}/confirmations.md`), false, '条目目录不应产生确认留痕');
  assert.equal(liteFs.existsSync(`${itemDir}/decisions.md`), false, '条目目录不应产生决策留痕');
  assert.doesNotMatch(f.environment.git.i_run(['status', '--porcelain', '-uall']).stdout, /confirmations\.md|decisions\.md/, 'Git 状态不应包含留痕文件');
  assert.doesNotMatch(f.environment.git.i_run(['ls-files']).stdout, /confirmations\.md|decisions\.md/, 'Git 不应跟踪留痕文件');
  // 预期 5：合回完成——dev 出现本单的提交，工作区删除，运行记录如实显示已合回并删除
  assert.equal(f.environment.git.i_log().some((commit) => commit.subject.includes(a.id)), true, '确认并继续后 dev 上应出现本单的提交');
  assert.equal(liteFs.existsSync(next.worktree.path), false, '确认并继续后工作区应删除');
  assert.equal(liteFs.existsSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`), false, '确认并继续后工作区记录应已删除');
  const records = await i_openPane(f, 'records');
  const mergedCell = records.locator(`[data-wt-run="${next.runId}"]`);
  await expect(mergedCell, '运行记录应渲染本条运行的工作区一格').toBeVisible();
  // 页签切换纯前端复用旧渲染，状态经页面轮询刷新（BUG-20261203-010 附带发现①：刷新滞后约 8 秒，另单建议），
  // 这里等待页面自身的轮询刷新到账本终态再断言。
  await expect(mergedCell, '清理确实成功完成时运行记录应如实显示已合回并删除（经轮询刷新）').toContainText('已合回并删除', { timeout: 20_000 });
});

/**
 * 场景：SC-43 合回失败挂起期间，运行记录如实显示「合回失败」，不得提前宣称「已合回并删除」（BUG-20261203-010
 * EXPECT-02 不变量：清理结果未确认完成前不得显示已合回并删除）。
 * 输入：【命令】loop 领取并认领，工作区写实现并上报；回执前把看板目录切到别的分支（合回失败挂起）；【界面】
 * 打开任务页的「运行记录」页签，读这行记录的工作区一格。
 * 预期：工作区一格如实显示「合回失败」，不出现「已合回并删除」；悬停提示保留完整工作区路径。
 * 单号：BUG-20261203-010。
 */
test('SC-43 合回失败挂起时运行记录如实显示合回失败', async function testMergeSuspensionShowsFailureNotMerged(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [a] }));
  // 输入：批量领取并认领，工作区里写实现并上报
  const next = await f_batchReserve(f_OWNER);
  assert.equal(next.itemId, a.id, '批量领取应领到这条需求');
  f_writeInWorktree(next.worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  await f_mockAgent.call(['report', a.id, '--summary', '完成', '--by', f_OWNER, '--run', next.runId]);
  // 输入：回执前把看板目录切到别的分支，交回执（合回失败挂起，工作区与工作区记录此时都还在）
  f.environment.git.i_run(['switch', '-c', 'feature-y']);
  const receipt = await f_mockAgent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(receipt.autoCommit.status, 'failed', '看板目录不在 dev 时合回应失败');
  assert.ok(receipt.suspended, '合回失败应挂起当前条目');
  assert.equal(liteFs.existsSync(next.worktree.path), true, '合回失败挂起时工作区目录应仍在');
  assert.equal(liteFs.existsSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`), true, '合回失败挂起时工作区记录应仍在');
  // 输入：打开「运行记录」页签
  const records = await i_openPane(f, 'records');
  const cell = records.locator(`[data-wt-run="${next.runId}"]`);
  await expect(cell, '运行记录应渲染本条运行的工作区一格').toBeVisible();
  // 预期 1：清理未确认完成前如实显示「合回失败」，不得提前显示「已合回并删除」
  await expect(cell, '合回失败挂起时工作区一格应如实显示合回失败').toContainText('合回失败');
  await expect(cell, '清理未确认完成前不得显示已合回并删除').not.toContainText('已合回并删除');
  // 预期 2：悬停提示保留完整工作区路径
  await expect(cell, '工作区一格应保留工作区路径作为悬停提示').toHaveAttribute('title', next.worktree.path);
});
