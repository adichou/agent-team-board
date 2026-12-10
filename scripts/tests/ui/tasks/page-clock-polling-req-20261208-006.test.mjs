// REQ-20261208-006 看板主轮询改由页面时钟驱动的黑盒用例（分析阶段红灯：功能未实现）。
// 真实页面与生产前后端，环境边界使用 litenvi-node（lite 链）；时间边界经 lite-board 的统一入口
// pageClock 选项——打开看板前安装并暂停页面时钟，再用 clock.runFor 推进触发轮询。
// 红灯背景：登记时主轮询经 lite-browser-timer 门面注册（scripts/web/actions/board.mjs），页面
// 时钟推进触发不了它（实测探针：暂停时钟下 runFor 两轮零触发，真实时间才触发）；开发改回原生
// setInterval 后本组用例转绿。推进后的请求落账晚于 runFor 返回（真实 socket 往返后账目才出现，
// 探针实测 runFor 返回即读为 0、约 100ms 后为 1），断言经 expect.poll 等落账再读——第 3 次分析
// 按开发交回证据修订观察方式（run-20261210-890），各条断言预期值不变。
// 用例注释格式：用例上方一段「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';

/**
 * 场景：预装并暂停页面时钟后打开看板，推进页面时钟即触发主轮询（SPEC-01/SPEC-03 统一入口口径）。
 * 输入：【页面】lite-board pageClock 选项（时钟在页面加载前安装，暂停在安装时刻一小时后），
 *       看板就绪后清点 /api/board 请求基线，clock.runFor(2000) 推进两轮。
 * 预期：每轮推进至少触发一次 /api/board 主轮询（轮询周期 2000 毫秒），两轮共至少两次，
 *       且看板保持已连接状态——等真实轮询的用例从此不再真等 2 秒以上。
 * 单号：REQ-20261208-006（SPEC-01、SPEC-03、SPEC-05；现状红灯：门面注册的轮询不受页面时钟控制）。
 */
test('预装页面时钟后推进即触发主轮询', async function testPageClockDrivesBoardPolling(t) {
  // 输入：一条已计划条目；经统一入口在页面加载前安装并暂停页面时钟
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })], pageClock: true }));
  const baseline = f.requests('GET', '/api/board').length; // 首轮轮询发生在观测账目清点起点之前，基线允许为 0

  // 预期 1：推进 2000 毫秒（一个轮询周期）触发至少一次主轮询
  // （请求落账晚于 runFor 返回——真实 socket 往返后账目才出现，经 expect.poll 等落账再断言，
  //   同 lite-board i_runPollCycle 口径；REQ-20261208-006 第 3 次分析修订观察方式，预期值不变）
  await f.page.clock.runFor(2000);
  await expect.poll(() => f.requests('GET', '/api/board').length,
    { timeout: 10_000, message: `推进一个轮询周期应触发主轮询（基线 ${baseline}）` }).toBeGreaterThanOrEqual(baseline + 1);
  const afterFirst = f.requests('GET', '/api/board').length;

  // 预期 2：再推进一轮仍触发，页面保持已连接（轮询内容断言与既有轮询用例同口径：请求发生即页面刷新链路已跑通）
  await f.page.clock.runFor(2000);
  await expect.poll(() => f.requests('GET', '/api/board').length,
    { timeout: 10_000, message: '第二轮推进应继续触发主轮询' }).toBeGreaterThanOrEqual(afterFirst + 1);
  // 连接态同样等落定再断言（账目入账早于回包送达页面，即时读 title 可能仍在「连接中…」）：
  // web-first 断言自动等待，预期值不变（title 不为「连接中…」）
  await expect(f.page.locator('#pollState'), '推进触发的轮询应让看板保持已连接').not.toHaveAttribute('title', '连接中…');
});
