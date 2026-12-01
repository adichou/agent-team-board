// REQ-20261124-004：「AI 开发」不再区分受依赖阻塞的条目——面板统计、启动回执、atb batch create /
// check / summary 的结果里都不再有依赖受阻信息。真实页面与 atb CLI（bin 声明入口），世界为
// lite 内存卷；存量 policies.json 只作为初始输入（下线前的旧数据）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_PROJECT_ROOT, i_BOARD_ROOT, i_openDevelop, i_boardData, i_item } from '../../lib/batch-util.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_POLICY_PATH = `${i_BOARD_ROOT}/runtime/dispatch/policies.json`;

// 私有：两条已计划条目 + 旧策略文件（第一条依赖一条未完成的前置条目）。
function f_legacyDependencyBoard(first, second) {
  return i_boardData({ items: [first, second], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(f_POLICY_PATH, JSON.stringify({ version: 1, items: { [first.id]: { dependsOn: ['REQ-20260901-009'] } } }));
  } });
}

/**
 * 场景：存量项目里给已计划条目配过依赖，「AI 开发」面板启动批次时不再区分依赖受阻。
 * 输入：【文件】两条已计划条目，旧策略文件让第一条依赖一条未完成的前置条目；【界面】打开「AI 开发」面板并点「启动」。
 * 预期：面板统计只报已计划候选数，不含「受依赖阻塞」；启动提示不带受阻数；两条条目都进入批次候选。
 * 单号：REQ-20261124-004（SPEC-04-2）。
 */
test('SC-09 AI 开发面板不再提受依赖阻塞', async function testDevelopPanelDropsDependencyBlocked(t) {
  // 输入：两条已计划条目 + 旧策略文件，打开「AI 开发」面板
  const first = i_item(1, { status: 'planned' });
  const second = i_item(2, { status: 'planned' });
  const f = await i_openDevelop(t, f_legacyDependencyBoard(first, second));

  // 预期 1：启动区统计只报已计划候选数，不再有「受依赖阻塞」
  const stats = f.page.locator('#batchDrawer .batch-stats');
  await expect(stats, '启动区应显示候选统计').toBeVisible();
  const statsText = await stats.innerText();
  assert.doesNotMatch(statsText, /受依赖阻塞/, `面板统计不应再提受依赖阻塞，实际文字：${statsText}`);

  // 输入：点「启动」创建批次
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchDrawer .chip.batch-st'), '启动后面板应显示批次状态').toBeVisible();
  await expect(f.page.locator('#toast'), '启动后应出现结果提示').toBeVisible();

  // 预期 2：启动提示不再带受阻数
  const toastText = await f.page.locator('#toast').innerText();
  assert.doesNotMatch(toastText, /受阻/, `启动提示不应再带受阻数，实际提示：${toastText}`);

  // 预期 3：两条已计划条目都进入批次候选（依赖不再把条目排除出候选）
  const ledgerDir = `${i_BOARD_ROOT}/runtime/dispatch/batches`;
  const ledgers = f.environment.fs.listDir(ledgerDir).map(name => JSON.parse(f.environment.fs.readTextFile(`${ledgerDir}/${name}/batch.json`)));
  assert.equal(ledgers.length, 1, '启动后应恰有一份批次账本');
  assert.deepEqual([...ledgers[0].candidates].sort(), [first.id, second.id].sort(), '两条已计划条目都应进入批次候选');
});

/**
 * 场景：atb batch create / check / summary 的输出与结果里不再有依赖受阻信息。
 * 输入：【文件】两条已计划条目，旧策略文件让第一条依赖一条未完成的前置条目；【命令】建批次后查看 check 与 summary。
 * 预期：创建成功且文本输出不含「受依赖阻塞」、结果不带动阻计数；check 与 summary 的结果不含「依赖受阻」和受阻待处理计数。
 * 单号：REQ-20261124-004（SPEC-04-2）。
 */
test('SC-10 批次命令输出不再提依赖受阻', async function testBatchCommandsDropDependencyBlocked(t) {
  // 输入：两条已计划条目 + 旧策略文件，打开看板后经真实 CLI 建批次
  const first = i_item(1, { status: 'planned' });
  const second = i_item(2, { status: 'planned' });
  const f = await i_openDevelop(t, f_legacyDependencyBoard(first, second));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  // 只创建一次：已有待启动批次时再次 create 会按「同一时间只有一轮执行」拒绝（REQ-20260913-003 既有行为，与本单无关）
  const created = await agent.run(['batch', 'create', '--json']);

  // 预期 1：创建成功，命令输出不含「受依赖阻塞」
  assert.equal(created.code, 0, `batch create 应成功，实际输出：${created.out} ${created.err}`);
  assert.doesNotMatch(created.out, /受依赖阻塞/, `创建输出不应再提受依赖阻塞，实际输出：${created.out}`);
  const createdJson = JSON.parse(created.out);
  assert.equal('blocked' in createdJson.counts, false, `创建结果不应再带受阻计数，实际：${JSON.stringify(createdJson.counts)}`);
  assert.equal(createdJson.counts.candidates, 2, '两条已计划条目都应计入候选');

  // 输入：查看 check 与 summary
  const batchId = createdJson.batchId;
  const checked = await agent.json(['batch', 'check', '--batch', batchId]);
  const summary = await agent.json(['batch', 'summary', '--batch', batchId]);

  // 预期 2：check 与 summary 结果不含「依赖受阻」和受阻待处理 / 受阻计数
  assert.equal(/依赖受阻/.test(JSON.stringify(checked)), false, `check 结果不应再含依赖受阻，实际：${JSON.stringify(checked)}`);
  assert.equal('blockedPending' in checked.counts, false, `check 计数不应再有受阻待处理，实际：${JSON.stringify(checked.counts)}`);
  assert.equal(/依赖受阻/.test(JSON.stringify(summary)), false, `summary 结果不应再含依赖受阻，实际：${JSON.stringify(summary)}`);
  assert.equal('blockedCount' in summary, false, `summary 结果不应再有受阻计数，实际键：${Object.keys(summary).join('、')}`);
});
