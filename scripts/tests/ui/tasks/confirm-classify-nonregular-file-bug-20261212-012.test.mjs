// BUG-20261212-012 确认面板挂起原因归类的浏览器黑盒用例：合回失败原因含「不是可安全回带的
// 常规文件：<路径>」（软链接/目录无法按内容回带）时，归类条应归入已知类别——点名路径并给出
// 处理指引，不再显示「原因未知（未匹配已知失败归类）」（README EXPECT-04）。装配与
// confirm-closeout-reason-bug-20261128-005 同源：打开开发确认记录后，把真实合回会写出的原因
// 文字写进确认账本，再重开面板（服务端逐请求读盘，重开即取回）；归类条与面板其余内容同一次渲染。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openConfirmation, i_confirmRecord, i_CONFIRM_ID } from '../../lib/confirms-util.mjs';
import { i_BOARD_ROOT } from '../../lib/lite-board.mjs';

// 合回对非常规文件失败时真实写出的原因文字（前缀「自动提交失败：」由挂起登记加上；
// 路径为工作区内被点名的软链接，含目录段以验证路径完整展示）。
const f_REASON = '自动提交失败：合回重试失败：合回失败：不是可安全回带的常规文件：/Users/demo/worktrees/BUG-20261212-012/node_modules';
const f_FULL = '合回重试失败：合回失败：不是可安全回带的常规文件：/Users/demo/worktrees/BUG-20261212-012/node_modules';

/**
 * 场景：SC-02 挂起原因为「不是可安全回带的常规文件」时，面板归类归入已知类别并点名路径与指引。
 * 输入：【数据】开发确认记录的 reason / error 换成合回对软链接失败的真实原因文字；【操作】重开面板。
 * 预期：归类条归入「非常规文件」一类（非未知），说明是无法按内容回带的软链接/目录、点名
 *        node_modules 路径并给出「移除或改普通文件后重新核验」的指引；页面上没有「原因未知」；
 *        错误块保留完整原因里的路径，可展开复制；纯读取不发出任何确认请求。
 * 单号：BUG-20261212-012。
 */
test('SC-02 非常规文件失败时面板归类点名路径与处理指引，不再显示原因未知', async function testPanelClassifiesNonRegularFileReason(t) {
  // 输入：打开开发确认面板，再把合回对软链接失败的原因写进确认账本
  const f = await i_openConfirmation(t, 'develop', { gitChanges: ['?? .gitignore', '?? src/fix.js'] });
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

  // 预期 1：归类条归入「非常规文件」已知类别（红色警示族，kind non-regular-file），不是未知类
  assert.ok(barClass.split(/\s+/).includes('k-non-regular-file'), `归类条应归入 non-regular-file 一类，实际类别：${barClass}；文字：${barText}`);
  assert.ok(!barClass.split(/\s+/).includes('k-unknown'), `归类条不得归入未知类，实际类别：${barClass}`);
  // 预期 2：归类结论说明是无法按内容回带的软链接/目录，并点名具体路径
  assert.match(barText, /非常规文件|软链接|目录/, `归类条结论应说明是非常规文件（软链接/目录），实际：${barText}`);
  assert.ok(barText.includes('node_modules'), `归类条应点名失败路径 node_modules，实际：${barText}`);
  // 预期 3：处理指引说明先处置再重新核验，直接重试无效
  assert.match(barText, /移除|普通文件/, `归类条应给出移除或改普通文件的指引，实际：${barText}`);
  assert.match(barText, /重新核验/, `归类条指引应指向重新核验，实际：${barText}`);
  assert.match(barText, /重试无效/, `归类条应说明直接重试无效，实际：${barText}`);
  // 预期 4：整个任务页不再出现「原因未知」
  const pageText = await f.page.locator('#reqView').innerText();
  assert.ok(!pageText.includes('原因未知'), `页面不应再显示原因未知，实际页面文字：${pageText.slice(0, 400)}`);
  assert.equal(await f.page.locator('.confirm-classify.k-unknown').count(), 0, '不得再出现未知归类条');
  // 预期 5：错误块保留完整原因里的路径，可展开复制
  const summaryText = await f.page.locator('.confirm-err-summary').innerText();
  assert.ok(summaryText.includes('node_modules'), `错误摘要应保留失败路径，实际：${summaryText}`);
  await f.page.locator('.confirm-err-full summary').click();
  await expect(f.page.locator('.confirm-err-full pre'), '检查当前操作结果：完整错误已展开').toBeVisible();
  const fullText = await f.page.locator('.confirm-err-full pre').innerText();
  assert.ok(fullText.includes('不是可安全回带的常规文件'), `完整原因应保留原始报错，实际：${fullText}`);
  assert.ok(fullText.includes('/Users/demo/worktrees/BUG-20261212-012/node_modules'), `完整原因应保留完整路径，实际：${fullText}`);
  // 预期 6：打开面板是纯读取，不自动确认、不改记录
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 0, '查看原因不得自动确认');
  assert.equal(i_confirmRecord(f).state, 'waiting', '查看原因不得改变挂起状态');
});
