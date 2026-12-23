// 顶栏实时状态徽标（site 模块）浏览器功能用例：真实页面真实渲染，环境边界使用 litenvi-node
// （lite 链）。覆盖面：徽标结构位置（logo 右上角叠加容器）、叠加定位与 halo、在线配色与
// title、轮询失败离线降级与自动恢复。用例注释格式：用例上方一行「场景」；语句中「输入」
// 标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData } from '../../lib/lite-board.mjs';

const f_styleOf = (page, selector, properties) => page.locator(selector).first().evaluate(
  (el, props) => Object.fromEntries(props.map(p => [p, getComputedStyle(el)[p]])), properties);

/** 场景：徽标结构与叠加定位——#pollState 渲染在 .brand 的徽标容器 .logo-badge 内（与 .logo
 * 同容器、不在 .top-actions 中），.logo-badge 为定位基准、.poll 绝对定位负偏移悬出 logo
 * 右上角并带 halo 底色与 logo 渐变隔离。
 * 输入：【界面】空看板默认视口打开看徽标结构。
 * 预期：#pollState 渲染在 .brand 的 .logo-badge 内（不在 .top-actions）；.logo-badge 为定位
 * 基准、.poll 绝对定位负偏移悬出 logo 右上角并带 halo 底色。
 * 单号：REQ-20260906-009（来源 logo-poll-badge.test.mjs）。 */
test('SC-SITE-POLL-01 徽标结构与叠加定位', async function test_SC_SITE_POLL_01_徽标结构与叠加定位(t) {
  // 输入：空看板默认视口打开
  const f = await i_openBoard(t, i_boardData());
  // 预期 1：#pollState 位于 .brand 内的 .logo-badge 容器且容器含 .logo；.top-actions 内无状态点
  const structure = await f.page.evaluate(() => {
    const poll = document.getElementById('pollState');
    const badge = poll?.closest('.logo-badge');
    return {
      hasPoll: !!poll,
      badgeInBrand: !!badge && !!badge.closest('.brand'),
      badgeHasLogo: !!badge?.querySelector('.logo'),
      inTopActions: !!document.querySelector('.top-actions #pollState'),
    };
  });
  assert.deepEqual(structure,
    { hasPoll: true, badgeInBrand: true, badgeHasLogo: true, inTopActions: false },
    `徽标应渲染在 .brand 的 .logo-badge 内且不回 .top-actions（实得 ${JSON.stringify(structure)}）`);
  // 预期 2：.logo-badge 为定位基准（relative），.poll 绝对定位且 top / right 负偏移悬出
  const badgeStyle = await f_styleOf(f.page, '.logo-badge', ['position']);
  assert.equal(badgeStyle.position, 'relative', '徽标容器应为定位基准');
  const pollStyle = await f_styleOf(f.page, '#pollState', ['position', 'top', 'right', 'boxShadow']);
  assert.equal(pollStyle.position, 'absolute', '状态点应绝对定位叠加');
  assert.ok(pollStyle.top.startsWith('-'), `角标应向上悬出（top=${pollStyle.top}）`);
  assert.ok(pollStyle.right.startsWith('-'), `角标应向右悬出（right=${pollStyle.right}）`);
  // 预期 3：压在 logo 渐变上需有 halo 底色隔离（box-shadow 非 none）
  assert.notEqual(pollStyle.boxShadow, 'none', '角标应有 halo 底色与 logo 渐变隔离');
});

/** 场景：在线态——连接指示为实心「●」、无 off class、title 为在线说明；颜色取
 * var(--done) 绿色。
 * 输入：【界面】空看板打开等服务连接后读状态点。
 * 预期：在线为实心「●」、无 off class、title 为在线说明、颜色与 var(--done) 一致。
 * 单号：REQ-20260906-009（来源 logo-poll-badge.test.mjs）；REQ-20260903-002（来源 layout.test.mjs）。 */
test('SC-SITE-POLL-02 在线配色与提示', async function test_SC_SITE_POLL_02_在线配色与提示(t) {
  // 输入：空看板打开，等服务连接
  const f = await i_openBoard(t, i_boardData());
  // 预期 1：在线为实心圆点，仅保留图标（不带说明文字）
  await expect(f.page.locator('#pollState'), "在线为实心圆点，仅保留图标（不带说明文字）：f.page.locator('#pollState')").toHaveText('●');
  const cls = await f.page.locator('#pollState').getAttribute('class');
  assert.ok(!/\boff\b/.test(cls ?? ''), `在线态不得带 off class（实得 class="${cls}"）`);
  // 预期 2：title 为在线说明（说明放悬停提示）
  assert.equal(await f.page.locator('#pollState').getAttribute('title'), '实时连接：每 2 秒自动刷新',
    '在线 title 应为轮询说明');
  // 预期 3：颜色与 var(--done) 一致（探针对照，规避 var 解析值差异）
  const colors = await f.page.evaluate(() => {
    const probe = document.createElement('span');
    probe.style.color = 'var(--done)';
    document.body.appendChild(probe);
    const done = getComputedStyle(probe).color;
    probe.remove();
    return { poll: getComputedStyle(document.getElementById('pollState')).color, done };
  });
  assert.equal(colors.poll, colors.done, `在线「●」应为 var(--done) 绿（实得 ${colors.poll} vs ${colors.done}）`);
});

/** 场景：轮询失败离线降级与自动恢复——注入 /api/board 503 后下个轮询周期转空心「○」、
 * 加 off class、title 换离线说明、颜色取 var(--muted) 灰；故障移除后自动恢复在线实心绿。
 * 输入：【接口】注入 /api/board 持续 503 后移除故障。
 * 预期：下个轮询周期转空心「○」、加 off class、离线 title、var(--muted) 灰；故障移除后自动
 * 恢复在线实心绿。
 * 单号：REQ-20260906-009（来源 logo-poll-badge.test.mjs）；REQ-20260903-002（来源 layout.test.mjs）。 */
test('SC-SITE-POLL-03 离线降级与自动恢复', async function test_SC_SITE_POLL_03_离线降级与自动恢复(t) {
  // 输入：空看板打开并确认在线，随后注入 /api/board 持续 503
  const f = await i_openBoard(t, i_boardData());
  await expect(f.page.locator('#pollState'), "SC-SITE-POLL-03 离线降级与自动恢复：f.page.locator('#pollState')").toHaveText('●');
  const removeFault = f.environment.http.injectFault({ method: 'GET', path: '/api/board', status: 503 });
  try {
    // 预期 1：下个轮询周期（2s）转离线空心圆
    await expect.poll(() => f.page.locator('#pollState').textContent(), { timeout: 10_000, message: '轮询失败应转离线空心圆' }).toBe('○');
    // 预期 2：off class + 离线 title + var(--muted) 灰
    const cls = await f.page.locator('#pollState').getAttribute('class');
    assert.ok(/\boff\b/.test(cls ?? ''), `离线态应带 off class（实得 class="${cls}"）`);
    assert.equal(await f.page.locator('#pollState').getAttribute('title'), '服务离线：数据停止刷新',
      '离线 title 应为离线说明');
    const colors = await f.page.evaluate(() => {
      const probe = document.createElement('span');
      probe.style.color = 'var(--muted)';
      document.body.appendChild(probe);
      const muted = getComputedStyle(probe).color;
      probe.remove();
      return { poll: getComputedStyle(document.getElementById('pollState')).color, muted };
    });
    assert.equal(colors.poll, colors.muted, `离线「○」应为 var(--muted) 灰（实得 ${colors.poll} vs ${colors.muted}）`);
  } finally {
    // 输入：移除故障，等待下个轮询周期
    removeFault();
  }
  // 预期 3：自动恢复在线实心圆
  await expect.poll(() => f.page.locator('#pollState').textContent(), { timeout: 10_000, message: '故障移除后应自动恢复在线' }).toBe('●');
});
