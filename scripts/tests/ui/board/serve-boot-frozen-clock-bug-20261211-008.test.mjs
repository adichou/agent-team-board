// BUG-20261211-008 冻结 lite-timer 时钟下 i_openBoard 页面用例超时卡死（红灯用例，修复未实现）。
// 覆盖面：lite-timer 时钟被测试冻结（t_mock 先于开板，cron 系页面用例的既有装配顺序）时，
// i_openBoard 的 serve 冷启动装配应能完成、页面就绪（EXPECT-01），同进程重复开板不回归
//（EXPECT-02）。环境边界：只冻结 lite-timer 时钟（t_mock/t_unmock 逐例登记，不向业务模块注入
// 遮蔽绑定），页面侧不装 page.clock（本单不涉及页面时间语义）；装配与业务全走 i_openBoard
// 既有链路（lite 四门面 + CLI 入口），不 Mock 自研业务步骤。
// 红灯形态：开板挂死时由 20 秒竞赛守护兜底——竞赛成员的真实定时器是 lint 明确放行的超时竞赛
// 形态（Promise.race 数组成员内的执行器定时器），判负一律由用例本体 assert 完成：守护先到即
// assert.fail 给出定位（挂死转断言红灯，不让用例随装配挂到运行器超时）；守护只作挂死兜底，
// 不用于任何时序判定。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

const f_EPOCH = Date.parse('2026-12-11T08:00:00.000Z');
const f_GUARD_MS = 20_000; // 守护上限：修复后开板秒级完成；冻结挂死时 20 秒足够判负

// 开板带守护：冻结时钟下 i_openBoard 若挂在 serve 装配上，守护先到后由调用方断言判负；
// 开板报错如实带出（装配问题与行为红灯分开呈现）。开板落定后立即撤销守护定时器
//（clearTimeout）：Promise.race 不取消败者，不撤销会让 20 秒原生句柄挂在事件循环上，
// 用例秒级完成后整个文件仍要等守护到期才退出（REQ-20261202-002：不留真实时间流逝的等待残留）。
async function f_openBoardGuarded(t, provided) {
  let opened = null;
  let bootError = null;
  let revokeGuard = () => {};
  const work = i_openBoard(t, provided).then(
    (fixture) => { opened = fixture; },
    (error) => { bootError = error; },
  ).finally(() => revokeGuard());
  await Promise.race([
    work,
    // 守护：race 数组成员内的执行器定时器（lint 放行的超时竞赛形态）。work 先落定时 revokeGuard
    // 撤销守护定时器——Promise.race 不取消败者，不撤销会让 20 秒原生句柄挂在事件循环上，
    // 用例秒级完成后整个文件仍要等守护到期才退出（REQ-20261202-002：不留真实时间流逝的等待残留）。
    new Promise((resolve) => {
      const id = setTimeout(() => resolve(), f_GUARD_MS);
      revokeGuard = () => { clearTimeout(id); resolve(); };
    }),
  ]);
  assert.ok(opened || bootError, '冻结 lite-timer 时钟下 i_openBoard 应在 20 秒守护内完成开板：serve 启动等待不得挂在冻结时钟上（现状挂死即 BUG-20261211-008 本缺陷）');
  assert.ok(opened, `开板应返回可用 fixture${bootError ? `；装配报错：${bootError.message}` : ''}`);
  return opened;
}

/**
 * 场景：冻结 lite-timer 时钟后首次开板（页面用例先 t_mock 再 i_openBoard，serve 冷启动装配）。
 * 输入：liteTimer.t_mock 冻结时钟；i_openBoard 装配（spawn atb serve 冷启动 + 卷复位 + 播种 + 页面 goto）。
 * 预期：开板在守护时限内完成并返回 fixture；#reqView 可见；#pollState 标题离开「连接中…」。
 * 单号：BUG-20261211-008
 */
test('冻结 lite-timer 时钟下首次开板完成且页面就绪', async function testFrozenClockFirstOpenCompletes(t) {
  // 输入：t_mock 冻结时钟（先于开板，与 cron 系页面用例同序）
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => liteTimer.t_unmock());

  // 预期 1：开板完成并返回 fixture（现状挂在 serve 冷启动首轮等待上，由守护断言判负）
  const fixture = await f_openBoardGuarded(t, i_boardData({ items: [i_item(1)] }));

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
 * 预期：第二次开板同样在守护时限内完成且页面就绪（修复不得让重复开板回归）。
 * 单号：BUG-20261211-008
 */
test('冻结时钟下重复开板仍完成且页面就绪', async function testFrozenClockReopenCompletes(t) {
  // 输入：冻结时钟 + 两次开板（第二次换种子条目）
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => liteTimer.t_unmock());

  // 预期 1：首次开板完成
  const first = await f_openBoardGuarded(t, i_boardData({ items: [i_item(1)] }));
  assert.ok(first.page, '首次开板应返回带页面的 fixture');

  // 预期 2：第二次开板（复用装配）仍完成且页面就绪
  const second = await f_openBoardGuarded(t, i_boardData({ items: [i_item(2)] }));
  await second.page.locator('#reqView').waitFor({ timeout: 10_000 });
});
