import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT, i_boardData, i_item } from '../../lib/lite-board.mjs';

/**
 * 场景：需求列表与发布版本时间在三个浏览器本地时区正确展示，跨年、显式偏移及空值可读。
 * 输入：【文件】四种有效时间的需求和版本，版本另有null/缺失/空串/invalid；【浏览器】依次设置上海、洛杉矶和UTC；【界面】重载需求后在发布页点「更多」展开版本页签并逐个选中看详情头部。
 * 预期：需求显示月日时分，发布保留年；跨年及显式偏移按本地时间；版本空值/非法显示—；无业务写入。
 * 单号：REQ-20261031-004；来源time-local-fmt.mjs 可见app/build两模块。
 */
test('SC-BUILD-TIME-01 三时区跨年偏移与空值页面矩阵', async function test_SC_BUILD_TIME_01_三时区跨年偏移与空值页面矩阵(t) {
  // 输入：【文件】四种有效时间的需求和版本，版本另有null/缺失/空串/invalid；【浏览器】依次设置上海、洛杉矶和UTC；【界面】重载需求后在发布页点「更多」展开版本页签并逐个选中看详情头部。
  const dates = ['2026-09-28T09:56:07.000Z', '2026-12-31T23:30:09Z', '2026-01-01T00:30:11Z', '2026-09-28T17:56:07+08:00'];
  const times = {
    'Asia/Shanghai': ['2026-09-28 17:56', '2027-01-01 07:30', '2026-01-01 08:30', '2026-09-28 17:56'],
    'America/Los_Angeles': ['2026-09-28 02:56', '2026-12-31 15:30', '2025-12-31 16:30', '2026-09-28 02:56'],
    UTC: ['2026-09-28 09:56', '2026-12-31 23:30', '2026-01-01 00:30', '2026-09-28 09:56'],
  };
  const inputs = [...dates, null, undefined, '', 'invalid'];
  const f = await i_openBoard(t, i_boardData({ items: dates.map((updatedAt, n) => i_item(n + 1, { updatedAt })), seed(fs) {
    for (const [n, updatedAt] of inputs.entries()) {
      const id = `BLD-20261008-${101 + n}`;
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${id}/version.json`, JSON.stringify({ id, name: `时间${n}`, status: 'draft', items: [], updatedAt }));
    }
  } }));
  const protocol = await f.context.newCDPSession(f.page);
  try {
    for (const [timezoneId, expected] of Object.entries(times)) {
      await protocol.send('Emulation.setTimezoneOverride', { timezoneId });
      await f.page.goto(`${new URL(f.page.url()).origin}/?project=${encodeURIComponent(i_PROJECT_ROOT)}`);
      for (let n = 0; n < dates.length; n++) await expect(f.page.locator(`#reqList [data-id="REQ-20261001-${String(n + 1).padStart(3, '0')}"] .m-time`), "SC-BUILD-TIME-01 三时区跨年偏移与空值页面矩阵：f.page.locator(`#reqList [data-id=\"REQ-20261001-${String(n + 1).padStart(3, '0')}\"] .m-time`)").toHaveText(expected[n].slice(5));
      await f.page.getByRole('button', { name: '发布', exact: true }).click();
      // REQ-20261207-004：版本计划改顶部页签且默认只渲染前 3 个，先点「更多」展开全部页签；
      // 更新时间不再随页签渲染，展示在选中版本的详情头部，逐个点页签后断言详情头部文字
      await f.page.locator('#buildView .rel-detail').waitFor();
      await f.page.locator('#bldMoreVers').click();
      for (let n = 0; n < inputs.length; n++) {
        await f.page.locator(`[data-ver-id="BLD-20261008-${101 + n}"]`).click();
        await expect(f.page.locator('#buildView .rel-detail-head'), "SC-BUILD-TIME-01 三时区跨年偏移与空值页面矩阵：f.page.locator('#buildView .rel-detail-head')").toContainText(`更新 ${expected[n] || '—'}`);
      }
    }
    assert.equal(f.requests('POST', /./).length, 0, '切时区和浏览时间不能写入版本或条目');
  } finally { await protocol.send('Emulation.setTimezoneOverride', { timezoneId: 'Asia/Shanghai' }); await protocol.detach(); }
});
