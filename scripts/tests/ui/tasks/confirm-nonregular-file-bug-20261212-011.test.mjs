// BUG-20261212-011 「待人工确认提交」面板对依赖软链接合回失败的归类回归（浏览器黑盒：真实页面 +
// 生产前后端）。背景：合回在验证输入核对时遇到被误提交进分支的 node_modules 软链接，挂起原因取
// 「合回失败：不是可安全回带的常规文件：<工作区>/node_modules」，面板用这句话匹配失败归类，匹配
// 不上就显示「原因未知（未匹配已知失败归类）」，没有告诉人该怎么处理。本文件把修复后的面板表现
// （README EXPECT-05）锁成用例：原因文字带「不是可安全回带的常规文件」时，面板归类条说明是误提交
// 的非常规文件（依赖软链接）挡住合回，并给出可照做的处理步骤（git rm 移除后重试）；错误块仍保留
// 完整原因供复制排查。
// 装配与 confirm-closeout-reason-bug-20261128-005 同源：打开开发确认记录后，把真实收口会写出的
// 原因文字写进确认账本（挂起登记加「自动提交失败：」前缀、完整原因随 error 留痕），再重开面板
//（服务端逐请求读盘，重开即取回）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openConfirmation, i_confirmRecord, i_CONFIRM_ID } from '../../lib/confirms-util.mjs';
import { i_BOARD_ROOT } from '../../lib/lite-board.mjs';

// 合回在依赖软链接上失败时，收口写出的原因文字（前缀「自动提交失败：」由挂起登记加上）。
const f_REASON = `自动提交失败：合回失败：不是可安全回带的常规文件：/tmp/demo-proj-worktrees/${'BUG-20261212-011'}/node_modules`;
const f_FULL = `合回失败：不是可安全回带的常规文件：/tmp/demo-proj-worktrees/BUG-20261212-011/node_modules`;

/**
 * 场景：SC-05 挂起原因为「非常规文件（依赖软链接）挡住合回」时，面板归类给出结论与可照做的恢复步骤。
 * 输入：【数据】开发确认记录的 reason / error.summary / error.full 换成收口写出的软链接合回失败原因；【操作】重开面板。
 * 预期：归类条不再是「原因未知」，而是独立归类（非常规文件类），结论点明依赖软链接挡住合回，
 *        指引给出可照做的命令（git rm node_modules）与重试入口（重新核验 / 确认并继续）；
 *        错误块保留完整原因里的路径与「不是可安全回带的常规文件」原文，可展开复制；纯读取不发出任何确认请求。
 * 单号：BUG-20261212-011。
 */
test('SC-05 依赖软链接合回失败时面板归类给出恢复步骤', async function testPanelClassifiesNonRegularFileFailure(t) {
  // 输入：打开开发确认面板，再把软链接合回失败的原因写进确认账本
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

  // 预期 1：归类条落在「非常规文件」这一类，不再显示「原因未知」
  assert.ok(barClass.split(/\s+/).includes('k-non-regular-file'), `归类条应归入 non-regular-file 一类，实际类别：${barClass}；文字：${barText}`);
  assert.match(barText, /非常规文件|软链接/, `归类条结论应点明是非常规文件（依赖软链接），实际：${barText}`);
  // 预期 2：指引给出可照做的处理步骤：移除误提交的软链接（git rm node_modules）并回看板重试
  assert.match(barText, /git rm/, `归类条指引应给出移除命令（git rm），实际：${barText}`);
  assert.match(barText, /node_modules/, `归类条指引应点名误提交的路径 node_modules，实际：${barText}`);
  assert.match(barText, /重新核验|确认并继续/, `归类条指引应给出重试入口（重新核验 / 确认并继续），实际：${barText}`);
  // 预期 3：整个任务页不再出现「原因未知」
  const pageText = await f.page.locator('#reqView').innerText();
  assert.ok(!pageText.includes('原因未知'), `页面不应再显示原因未知，实际页面文字：${pageText.slice(0, 400)}`);
  assert.equal(await f.page.locator('.confirm-classify.k-unknown').count(), 0, '不得再出现未知归类条');
  // 预期 4：错误块保留完整原因原文，可展开复制。完整原因 details 默认折叠，先点 summary 展开、
  // 等 pre 可见再读取（折叠时 innerText 读到空串），与 confirm-closeout-reason-bug-20261128-005 SC-04 同口径
  await f.page.locator('.confirm-err-full summary').click();
  await expect(f.page.locator('.confirm-err-full pre'), '检查当前操作结果：完整错误已展开').toBeVisible();
  const fullText = await f.page.locator('.confirm-err-full pre').innerText();
  assert.ok(fullText.includes('不是可安全回带的常规文件'), `完整原因应保留失败原文，实际：${fullText}`);
  assert.ok(fullText.includes('node_modules'), `完整原因应保留误提交路径，实际：${fullText}`);
  // 预期 5：打开面板是纯读取，不自动确认、不改记录
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 0, '查看原因不得自动确认');
  assert.equal(i_confirmRecord(f).state, 'waiting', '查看原因不得改变挂起状态');
});
