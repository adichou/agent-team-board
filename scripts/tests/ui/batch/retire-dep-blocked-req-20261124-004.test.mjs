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
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

// 私有：两条已计划条目 + 旧策略文件（第一条依赖一条未完成的前置条目）。
function f_legacyDependencyBoard(first, second) {
  return i_boardData({ items: [first, second], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(f_POLICY_PATH, JSON.stringify({ version: 1, items: { [first.id]: { dependsOn: ['REQ-20260901-009'] } } }));
  } });
}

/**
 * 场景：存量项目里给已计划条目配过依赖，「AI 开发」面板开出实时 loop 时不再区分依赖受阻
 *（REQ-20261201-012：启动 = 开出 loop，无批次账本；两条已计划条目都保持可领）。
 * 输入：【文件】两条已计划条目，旧策略文件让第一条依赖一条未完成的前置条目；【界面】打开「AI 开发」面板并点「启动」。
 * 预期：面板统计只报已计划候选数，不含「受依赖阻塞」；启动提示不带受阻数；两条条目都能被逐个领取。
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

  // 输入：点「启动」开出 loop（REQ-20261201-012：无批次状态 chip，启动请求成功即装配完成）
  const created = f.page.waitForResponse((r) => r.url().includes('/api/batch/create') && r.request().method() === 'POST');
  await f.page.locator('#devStart').click();
  assert.equal((await created).status(), 200, '启动应开出 loop');
  await expect(f.page.locator('#toast'), '启动后应出现结果提示').toBeVisible();

  // 预期 2：启动提示不再带受阻数
  const toastText = await f.page.locator('#toast').innerText();
  assert.doesNotMatch(toastText, /受阻/, `启动提示不应再带受阻数，实际提示：${toastText}`);

  // 预期 3：两条已计划条目都能被领取（依赖不再把条目排除出实时队列）。loop 世界按最旧优先
  // 串行领取（在途未收尾时不派新项），第一条走完认领-受阻回执离开队列后，第二条即可被领取。
  const runA = await f_agent.json(['loop', 'next', '--by', 'dep-worker-a']);
  assert.equal(runA.itemId, first.id, '第一条已计划条目应可领取');
  await f_agent.call(['claim', first.id, '--by', 'dep-worker-a']);
  await f_agent.call(['run', 'receipt', runA.runId, '--result', 'blocked', '--reason', '装配受阻收尾', '--json']);
  const runB = await f_agent.json(['loop', 'next', '--by', 'dep-worker-b']);
  assert.equal(runB.itemId, second.id, '第一条收尾后第二条已计划条目应同样可领取');
});

/**
 * 场景：loop 命令的输出与结果里不再有依赖受阻信息（REQ-20261201-012：batch create/check/summary
 * 随批次机制取消——CLI 入口为 loop next / loop check）。
 * 输入：【文件】两条已计划条目，旧策略文件让第一条依赖一条未完成的前置条目；【命令】loop check 与 loop next。
 * 预期：输出不含「受依赖阻塞」；check 的提示与计数不含「依赖受阻」和受阻待处理计数；领取成功。
 * 单号：REQ-20261124-004（SPEC-04-2）。
 */
test('SC-10 批次命令输出不再提依赖受阻', async function testBatchCommandsDropDependencyBlocked(t) {
  // 输入：两条已计划条目 + 旧策略文件，打开看板后经真实 CLI 核对
  const first = i_item(1, { status: 'planned' });
  const second = i_item(2, { status: 'planned' });
  const f = await i_openDevelop(t, f_legacyDependencyBoard(first, second));
  // 预期 1：核对输出不含「受依赖阻塞」，待处理计数含两条已计划条目
  const checked = await f_agent.json(['loop', 'check']);
  assert.equal(/依赖受阻|受依赖阻塞/.test(JSON.stringify(checked)), false, `check 结果不应再含依赖受阻，实际：${JSON.stringify(checked)}`);
  assert.equal(checked.counts.remaining, 2, '两条已计划条目都应计入待处理');

  // 输入：领取一条
  const next = await f_agent.run(['loop', 'next', '--by', 'dep-worker']);

  // 预期 2：领取成功且输出不含依赖受阻、不带受阻计数
  assert.equal(next.code, 0, `loop next 应成功，实际输出：${next.out} ${next.err}`);
  assert.doesNotMatch(`${next.out}\n${next.err}`, /依赖受阻|受依赖阻塞/, `领取输出不应再提依赖受阻，实际输出：${next.out}`);
  assert.match(next.out, new RegExp(first.id), '应领取第一条已计划条目');
});
