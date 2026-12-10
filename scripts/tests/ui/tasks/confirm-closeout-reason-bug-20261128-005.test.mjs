// BUG-20261128-005 「待人工确认提交」面板的挂起原因归类回归（浏览器黑盒：真实页面 + 生产前后端）。
// 背景：收口在「合回前验证」失败时，挂起原因取到的是 Node 警告并被截断，面板用这句话去匹配失败
// 归类，匹配不上就显示「原因未知（未匹配已知失败归类）」。本文件把修复后的面板表现
//（README EXPECT-04）锁成用例：原因文字带「关联用例未通过」时，面板归类条直接说清是关联用例没通过
// 并给出处理指引，不再显示「原因未知」；错误块仍保留完整原因供复制排查。
// 装配与 confirms.test.mjs 的 SC-CONFIRM-12 同源：打开开发确认记录后，把真实收口会写出的原因文字
// 写进确认账本，再重开面板（服务端逐请求读盘，重开即取回）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openConfirmation, i_confirmRecord, i_CONFIRM_ID } from '../../lib/confirms-util.mjs';
import { i_BOARD_ROOT } from '../../lib/lite-board.mjs';

// 收口在关联用例红灯时写出的原因文字（前缀「自动提交失败：」由挂起登记加上）。
const f_CASE = 'SC-POST-REPORT-05 测试报告提交失败后人工补提交，重试不重复提交';
const f_REASON = `自动提交失败：合回前验证失败：关联用例未通过（1 条）：${f_CASE} 期望 'committed' 实际 'failed'`;
const f_FULL = `合回前验证失败：关联用例未通过（1 条）：${f_CASE} 期望 'committed' 实际 'failed' 附：(node:93196) Warning: Using the inspector with --test`;

/**
 * 场景：SC-04 挂起原因为「关联用例未通过」时，面板归类不再显示「原因未知」。
 * 输入：【数据】开发确认记录的 reason / error.summary / error.full 换成收口写出的关联用例失败原因；【操作】重开面板。
 * 预期：归类条说明是关联用例未通过并给出处理指引（先看失败用例，重试无效）；页面上没有「原因未知」；
 *        错误块保留完整原因里的用例名、期望与实际，可展开复制；纯读取不发出任何确认请求。
 * 单号：BUG-20261128-005。
 */
test('SC-04 关联用例未通过时面板归类不再显示原因未知', async function testPanelClassifiesFailedCases(t) {
  // 输入：打开开发确认面板，再把关联用例失败的原因写进确认账本
  const f = await i_openConfirmation(t, 'develop', { gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] });
  const ledgerFile = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
  const ledger = JSON.parse(f.environment.fs.readTextFile(ledgerFile));
  ledger.items[i_CONFIRM_ID].reason = f_REASON;
  ledger.items[i_CONFIRM_ID].error = { summary: f_REASON.slice('自动提交失败：'.length, '自动提交失败：'.length + 160), full: f_FULL };
  f.environment.fs.writeTextFile(ledgerFile, JSON.stringify(ledger, null, 2));
  await f.page.locator('#confirmPanelCancel').click();
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await expect(f.page.locator('#confirmForm'), '检查当前操作结果：重开面板').toBeVisible();

  // 归类条与面板其余内容同一次渲染：先等任意归类条出现，再用断言核对它的类别与文字
  const bar = f.page.locator('.confirm-classify').first();
  await expect(bar, '检查当前操作结果：面板归类条已渲染').toBeVisible({ timeout: 10_000 });
  const barClass = String(await bar.getAttribute('class'));
  const barText = await bar.innerText();

  // 预期 1：归类条落在「关联用例未通过」这一类，说清结论与处理指引
  assert.ok(barClass.split(/\s+/).includes('k-case-failed'), `归类条应归入 case-failed 一类，实际类别：${barClass}；文字：${barText}`);
  assert.match(barText, /关联用例未通过/, `归类条结论应说明是关联用例未通过，实际：${barText}`);
  assert.match(barText, /用例/, `归类条应给出处理指引（先看失败用例），实际：${barText}`);
  // 预期 2：整个任务页不再出现「原因未知」
  const pageText = await f.page.locator('#reqView').innerText();
  assert.ok(!pageText.includes('原因未知'), `页面不应再显示原因未知，实际页面文字：${pageText.slice(0, 400)}`);
  assert.equal(await f.page.locator('.confirm-classify.k-unknown').count(), 0, '不得再出现未知归类条');
  // 预期 3：错误块保留失败用例名、期望与实际，可展开完整原因
  const summaryText = await f.page.locator('.confirm-err-summary').innerText();
  assert.ok(summaryText.includes(f_CASE), `错误摘要应以失败用例开头，实际：${summaryText}`);
  assert.ok(summaryText.includes("实际 'failed'"), `错误摘要应给出实际值，实际：${summaryText}`);
  await f.page.locator('.confirm-err-full summary').click();
  await expect(f.page.locator('.confirm-err-full pre'), '检查当前操作结果：完整错误已展开').toBeVisible();
  const fullText = await f.page.locator('.confirm-err-full pre').innerText();
  assert.ok(fullText.includes(f_CASE), `完整原因应保留失败用例名，实际：${fullText}`);
  assert.ok(fullText.includes('Using the inspector'), `完整原因应保留附加警告原文，实际：${fullText}`);
  // 预期 4：打开面板是纯读取，不自动确认、不改记录
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 0, '查看原因不得自动确认');
  assert.equal(i_confirmRecord(f).state, 'waiting', '查看原因不得改变挂起状态');
});
