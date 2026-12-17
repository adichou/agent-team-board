// BUG-20261211-008 用例：冻结 lite-timer 时钟下 i_openBoard 页面用例不再超时卡死。
// 覆盖面：lite-timer 时钟被测试冻结（t_mock 先于开板，cron 系页面用例的既有装配顺序）时，
// i_openBoard 的 serve 冷启动装配应能完成、页面就绪（EXPECT-01），同进程重复开板不回归
//（EXPECT-02）。环境边界：只冻结 lite-timer 时钟（t_mock/t_unmock 逐例登记，不向业务模块注入
// 遮蔽绑定），页面侧不装 page.clock（本单不涉及页面时间语义）；装配与业务全走 i_openBoard
// 既有链路（lite 四门面 + CLI 入口），不 Mock 自研业务步骤。
// 等待方式（REQ-20261217-008 修订）：f_ensureServer 在真实时钟窗口内启动 serve（解冻 → 纯等
// 退出 → 重冻结），冻结开板不再可能挂死；20 秒守护竞赛退役（真实定时器竞赛被 lint 清零），
// 若共享装配回归成挂死由运行器按文件预算兜底。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

const f_EPOCH = Date.parse('2026-12-11T08:00:00.000Z');

/**
 * 场景：冻结 lite-timer 时钟后首次开板（页面用例先 t_mock 再 i_openBoard，serve 冷启动装配）。
 * 输入：liteTimer.t_mock 冻结时钟；i_openBoard 装配（真实时钟窗口内 spawn atb serve 冷启动 +
 *       卷复位 + 播种 + 页面 goto）。
 * 预期：开板完成并返回 fixture，时钟仍冻结在用例起点；#reqView 可见；#pollState 标题离开「连接中…」。
 * 单号：BUG-20261211-008 · REQ-20261217-008（等待方式修订）
 */
test('冻结 lite-timer 时钟下首次开板完成且页面就绪', async function testFrozenClockFirstOpenCompletes(t) {
  // 输入：t_mock 冻结时钟（先于开板，与 cron 系页面用例同序）
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => liteTimer.t_unmock());

  // 预期 1：开板完成并返回 fixture（共享装配在真实时钟窗口内启动服务，开板后时钟回到起点）
  const fixture = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  assert.equal(liteTimer.now(), f_EPOCH, '开板完成后虚拟时钟应冻结在用例起点（解冻窗口只包含服务启动）');

  // 预期 2：页面就绪——看板视图可见，轮询标题离开「连接中…」（首轮轮询落定）
  await fixture.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await fixture.page.waitForFunction(() => {
    const el = document.querySelector('#pollState');
    return !!el && el.getAttribute('title') !== '连接中…';
  }, null, { timeout: 10_000 });
  const pollTitle = await fixture.page.getAttribute('#pollState', 'title');
  assert.ok(pollTitle !== '连接中…', `首轮轮询应落定：#pollState 标题应离开「连接中…」（实际：${pollTitle}）`);
});

/**
 * 场景：冻结时钟下同进程第二次开板（服务与共享浏览器复用、逐例卷复位与重新 goto）。
 * 输入：时钟保持冻结，同一用例内再次 i_openBoard（换种子条目）。
 * 预期：第二次开板同样完成且页面就绪（修复不得让重复开板回归）。
 * 单号：BUG-20261211-008 · REQ-20261217-008（等待方式修订）
 */
test('冻结时钟下重复开板仍完成且页面就绪', async function testFrozenClockReopenCompletes(t) {
  // 输入：冻结时钟 + 两次开板（第二次换种子条目）
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => liteTimer.t_unmock());

  // 预期 1：首次开板完成
  const first = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));
  assert.ok(first.page, '首次开板应返回带页面的 fixture');

  // 预期 2：第二次开板（复用装配）仍完成且页面就绪
  const second = await i_openBoard(t, i_boardData({ items: [i_item(2)] }));
  await second.page.locator('#reqView').waitFor({ timeout: 10_000 });
});
