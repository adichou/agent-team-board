// BUG-20261128-006 「待人工确认提交」面板提供「解除挂起」入口（浏览器黑盒，lite 链：真实页面 +
// 生产前后端；环境边界经 litenvi-node 内存卷 / 内存 git / socket 服务，故障只在传输响应阶段注入）。
// 覆盖 README EXPECT-03（入口作废记录、不触发核验；失败保留挂起可重试；放弃不改现场）、
// EXPECT-05（分析类挂起不提供入口、服务端同样拒绝）。命令行侧「退回已计划自动作废」由
// bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs 承接。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_CONFIRM_ID, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_BOARD_ROOT } from '../../lib/lite-board.mjs';

// 「解除挂起」入口按钮（面板底部，仅提交挂起且仍 waiting 时出现）
const f_cancelEntry = (f) => f.page.locator('#confirmCancelBtn');

// 确认任务账本（核验 / 确认并继续 异步任务的落账处）：没有文件 = 本轮没有启动过任何核验任务
function f_confirmTasks(f) {
  try {
    return JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks;
  } catch {
    return {};
  }
}

/**
 * 场景：EXPECT-03 面板「解除挂起」一次点击闭环——确认对话框点「解除挂起」后记录作废、
 * 卡片离开活动清单、面板给出可见反馈，且全程没有启动核验任务。
 * 输入：一条「待人工确认提交」记录（waiting）；任务页打开其确认面板，点「解除挂起」，对话框再点「解除挂起」。
 * 预期：记录 state=cancelled 且留 cancelled 事件、原原因保留；活动卡片数量为 0；
 * 面板消息含「已解除挂起」；确认任务账本中没有该条目的任务（没有跑核验 / 测试）。
 * 单号 BUG-20261128-006（EXPECT-03）。
 * 单号：BUG-20261128-006。 */
test('SC-04 解除挂起入口作废记录且不触发核验', async function test_SC_04_解除挂起入口作废记录且不触发核验(t) {
  // 输入：打开「待人工确认提交」面板
  const f = await i_openConfirmation(t, 'develop');
  // 基线：记录 waiting、活动卡片 1 张、尚无任何确认任务
  const readRec = () => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`)).items[i_CONFIRM_ID];
  const before = readRec();
  assert.equal(before.state, 'waiting', '解除前记录应为 waiting');
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), '解除前应有活动卡片').toHaveCount(1);
  assert.deepEqual(Object.keys(f_confirmTasks(f)), [], '解除前不应有确认任务');

  // 输入：点面板底部「解除挂起」，对话框再点「解除挂起」
  assert.equal(await f_cancelEntry(f).count(), 1, '提交挂起面板底部应有「解除挂起」入口');
  await f_cancelEntry(f).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '解除挂起', exact: true }).click({ timeout: 10_000 });

  // 预期 1：记录作废并留痕、原因保留（独立观测：确认账本）
  await expect.poll(() => readRec().state, { message: 'SC-04 解除挂起入口作废记录且不触发核验：() => f_readConfirmState()' }).toBe('cancelled');
  const rec = readRec();
  assert.ok((rec.events || []).some((e) => e.kind === 'cancelled'), `作废事件应留痕：${JSON.stringify((rec.events || []).map((e) => e.kind))}`);
  assert.equal(rec.reason, before.reason, '作废后挂起原因应保留');

  // 预期 2：卡片离开活动清单（先等记录作废这个完成点，再做「不出现」断言）
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), '作废后不应再出现在活动清单').toHaveCount(0);

  // 预期 3：面板给出可见反馈
  await expect(f.page.locator('#confirmPanelMsg'), '面板应提示已解除挂起').toContainText('已解除挂起', { timeout: 15_000 });

  // 预期 4：没有启动任何核验 / 确认任务（解除挂起不跑核验、不跑测试）
  assert.deepEqual(Object.keys(f_confirmTasks(f)), [], `解除挂起不应启动确认任务：${JSON.stringify(f_confirmTasks(f))}`);
  assert.equal(rec.verify, null, '解除挂起不应写入核验结论');
});

/**
 * 场景：EXPECT-04 解除失败时保留挂起与入口、可重试；放弃解除不改现场。
 * 输入：同 SC-04 现场；第一次点「解除挂起」后响应被闸门挂起再注入失败；解除故障后重试；
 * 重试成功后再次进入面板点「解除挂起」、对话框点「取消」。
 * 预期：失败期间记录仍 waiting、面板显示失败消息且按钮恢复可用；重试后记录 cancelled；
 * 对话框点「取消」不产生任何写请求。
 * 单号 BUG-20261128-006（EXPECT-04）。
 * 单号：BUG-20261128-006。 */
test('SC-05 解除挂起失败保留现场且可重试', async function test_SC_05_解除挂起失败保留现场且可重试(t) {
  // 输入：打开面板；为解除请求注入一次失败回包（传输层替换响应，请求根本不到达服务端）
  const f = await i_openConfirmation(t, 'develop');
  const readRec = () => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`)).items[i_CONFIRM_ID];
  f.environment.http.injectFault({
    method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/cancel`, status: 500, body: { error: '解除挂起失败（注入）' }, once: true,
  });
  assert.equal(await f_cancelEntry(f).count(), 1, '提交挂起面板底部应有「解除挂起」入口');
  await f_cancelEntry(f).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '解除挂起', exact: true }).click({ timeout: 10_000 });

  // 预期 1：面板显示失败、记录保持 waiting、入口恢复可用
  await expect(f.page.locator('#confirmPanelMsg'), '失败应给出可见提示').toContainText('解除挂起失败', { timeout: 15_000 });
  assert.equal(readRec().state, 'waiting', '失败后记录应保持 waiting');
  await expect(f.page.locator('#confirmCancelBtn'), '失败后入口应恢复可用').toBeEnabled();
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), '失败后活动卡片应仍在').toHaveCount(1);

  // 输入：故障已是一次性，重试
  assert.equal(await f_cancelEntry(f).count(), 1, '提交挂起面板底部应有「解除挂起」入口');
  await f_cancelEntry(f).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '解除挂起', exact: true }).click({ timeout: 10_000 });
  // 预期 2：重试成功
  await expect.poll(() => readRec().state, { message: 'SC-05 解除挂起失败保留现场且可重试：() => f_readConfirmState()' }).toBe('cancelled');
});

/**
 * 场景：EXPECT-04 对话框点「取消」不解除挂起。
 * 输入：同 SC-04 现场；点「解除挂起」后在对话框点「取消」。
 * 预期：记录仍 waiting、没有 cancelled 事件、没有发出解除请求、活动卡片仍在。
 * 单号 BUG-20261128-006（EXPECT-04）。
 * 单号：BUG-20261128-006。 */
test('SC-06 放弃解除挂起不改变记录', async function test_SC_06_放弃解除挂起不改变记录(t) {
  // 输入：打开面板，点「解除挂起」后对话框点「取消」
  const f = await i_openConfirmation(t, 'develop');
  assert.equal(await f_cancelEntry(f).count(), 1, '提交挂起面板底部应有「解除挂起」入口');
  await f_cancelEntry(f).click();
  await f.page.locator('.confirm-box').getByRole('button', { name: '取消', exact: true }).click({ timeout: 10_000 });
  // 完成点：对话框关闭
  await expect(f.page.locator('.confirm-box'), '对话框应关闭').toHaveCount(0);

  // 预期 1：记录仍 waiting、无作废事件
  const rec = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`)).items[i_CONFIRM_ID];
  assert.equal(rec.state, 'waiting', '放弃后记录应保持 waiting');
  assert.ok(!(rec.events || []).some((e) => e.kind === 'cancelled'), '放弃后不应有作废事件');
  // 预期 2：没有发出解除请求
  assert.deepEqual(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/cancel`), [], '放弃后不应发出解除请求');
  // 预期 3：活动卡片仍在
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), '活动卡片应仍在').toHaveCount(1);
});

/**
 * 场景：EXPECT-05 「解除挂起」只属于提交挂起——分析问题挂起不提供入口，直接调接口也被拒绝。
 * 输入：一条「待人工确认分析」记录；打开其面板；再直接 POST /api/confirms/<ID>/cancel。
 * 预期：面板没有「解除挂起」按钮；接口返回 400 且说明只有提交挂起可解除；记录保持 waiting。
 * 单号 BUG-20261128-006（EXPECT-05）。
 * 单号：BUG-20261128-006。 */
test('SC-07 分析类挂起不提供解除入口且接口拒绝', async function test_SC_07_分析类挂起不提供解除入口且接口拒绝(t) {
  // 输入：打开分析挂起面板
  const f = await i_openConfirmation(t, 'analyze');
  // 预期 1：没有「解除挂起」入口
  assert.equal(await f_cancelEntry(f).count(), 0, '分析挂起面板不应有解除挂起入口');

  // 输入：绕过页面直接调接口
  const res = await f.environment.http.request('POST', `/api/confirms/${i_CONFIRM_ID}/cancel?project=${encodeURIComponent('/mock/project')}`, {});
  // 预期 2：服务端拒绝并说明原因
  assert.equal(res.status, 400, `分析挂起的解除请求应被拒绝（400）：${res.status} ${JSON.stringify(res.json)}`);
  assert.match(String(res.json?.error), /待人工确认提交/, `拒绝原因应说明仅提交挂起可解除：${JSON.stringify(res.json)}`);
  // 预期 3：记录不受影响
  const rec = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`)).items[i_CONFIRM_ID];
  assert.equal(rec.state, 'waiting', '被拒后记录应保持 waiting');
});
