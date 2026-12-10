// 条目详情不再展示 Agent 自报的覆盖率（BUG-20261129-006）浏览器功能用例：真实页面与生产前后端，
// 环境边界使用 litenvi-node（lite 链）。存量条目的状态文件里已存有旧 lastReport.coverage——缺陷现场
// 即「未测量却被记成 0%」；修复后基本信息页的「最近报告」与上报通知都只保留时间、框架名和待测试提示。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { i_openReqBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem, i_SEL } from '../../lib/req-selectors.mjs';

// 私有：基本信息页「最近报告」一行（label 与其值同在一个 div 内）。
const f_reportRow = (f) => f.page.locator('#drawer label', { hasText: '最近报告' }).locator('xpath=..');
// 私有：基本信息页的上报完成通知（绿色提示条）。
const f_reportNotice = (f) => f.page.locator('#drawer .notice.ok');

/** 场景：存量条目被旧版本 atb 记成「覆盖率 0%」——摘要写「未测量覆盖率」却带 --coverage 0。
 * 输入：【文件】in-progress 条目，lastReport.coverage = 0、框架 node:test；【界面】切「待测试」档打开详情。
 * 预期：「最近报告」一行显示上报时间与框架名，不出现百分比；上报完成通知不带覆盖率，
 * 「请人工测试」提示保留。
 * 单号：BUG-20261129-006。 */
test('SC-04 存量旧覆盖率 0 不再显示且时间与框架名保留', async function testLegacyZeroCoverageHiddenWithFrameworkKept(t) {
  // 输入：存量条目——旧版本记下的覆盖率 0 与带框架名的最近报告
  const a = i_item(1, {
    status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-11-29T06:39:00.000Z',
    lastReport: { at: '2026-11-29T06:39:00.000Z', coverage: 0, framework: 'node:test', summary: '未测量覆盖率', runId: null },
  });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  // 预期 1：最近报告一行保留时间与框架名，不出现百分比
  const row = f_reportRow(f);
  await row.waitFor({ state: 'visible', timeout: 10_000 });
  // 浏览器时区下的显示：上报时间 2026-11-29T06:39Z 的「月-日 时:分」，由页面同一格式规则给出
  const shownTime = await f.page.evaluate(() => {
    const d = new Date('2026-11-29T06:39:00.000Z');
    const p = (n) => String(n).padStart(2, '0');
    return `${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
  });
  const rowText = await row.innerText();
  assert.ok(rowText.includes(shownTime), `最近报告应显示上报时间 ${shownTime}：${rowText}`);
  assert.ok(rowText.includes('node:test'), `最近报告应显示框架名：${rowText}`);
  assert.ok(!rowText.includes('%'), `最近报告不得再出现自报覆盖率百分比：${rowText}`);
  // 预期 2：上报完成通知不带覆盖率，待测试提示保留
  const notice = f_reportNotice(f);
  await notice.waitFor({ state: 'visible', timeout: 10_000 });
  const noticeText = await notice.innerText();
  assert.ok(noticeText.includes('Agent 已上报完成'), `应有上报完成通知：${noticeText}`);
  assert.ok(noticeText.includes('请人工测试'), `应提示人工测试：${noticeText}`);
  assert.ok(!noticeText.includes('覆盖率') && !noticeText.includes('%'), `上报完成通知不得再带覆盖率：${noticeText}`);
});

/** 场景：存量条目被记下一个非零的自报覆盖率（85），且没有填写测试框架。
 * 输入：【文件】in-progress 条目，lastReport.coverage = 85、框架为空；【界面】切「待测试」档打开详情。
 * 预期：「最近报告」一行只显示上报时间，不拼接百分比，也不出现多余的分隔符。
 * 单号：BUG-20261129-006。 */
test('SC-05 存量旧覆盖率 85 不再显示且无框架时只显示时间', async function testLegacyNonZeroCoverageHiddenWithoutFramework(t) {
  // 输入：存量条目——非零自报覆盖率、未填写框架
  const a = i_item(1, {
    status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z',
    lastReport: { at: '2026-10-07T10:00:00.000Z', coverage: 85, framework: '', summary: '已完成', runId: null },
  });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  // 预期 1：最近报告一行只有时间文本（「月-日 时:分」），没有百分比与分隔符
  const row = f_reportRow(f);
  await row.waitFor({ state: 'visible', timeout: 10_000 });
  const rowText = await row.innerText();
  assert.match(rowText, /^最近报告\s*\d{2}-\d{2} \d{2}:\d{2}$/, `最近报告未填框架时应只有时间：${rowText}`);
  // 预期 2：上报完成通知不带覆盖率，待测试提示保留
  const notice = f_reportNotice(f);
  await notice.waitFor({ state: 'visible', timeout: 10_000 });
  const noticeText = await notice.innerText();
  assert.ok(noticeText.includes('Agent 已上报完成，请人工测试'), `上报完成通知应为不带覆盖率的固定文案：${noticeText}`);
  // 预期 3：详情其余部分照常显示认领者
  const drawerText = await f.page.locator(i_SEL.drawer).innerText();
  assert.ok(drawerText.includes('codex'), `详情应照常显示认领者：${drawerText.slice(0, 300)}`);
});
