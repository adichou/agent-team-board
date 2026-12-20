// REQ-20261217-008 红灯用例（SPEC-01）：看板装配等待改为「真实时钟下启动看板，启动后再冻结时钟」。
// 覆盖面：先冻结 lite-timer（cron 系页面用例的既有装配顺序）再 i_openBoard 时，serve 冷启动应在
// 解冻窗口内真实完成（f_ensureServer），开板返回时时钟已冻结回用例设定的起点——现状拨动循环在
// 开板期间逐拍推进 200ms，开板后时钟被拨走，本用例预期 1 红灯；改后零改动口径成立。
// 环境边界：只冻结 lite-timer（不装 page.clock、不注入遮蔽绑定），装配与业务全走 i_openBoard
// 既有链路（lite 四门面 + CLI 入口），不 Mock 自研业务步骤。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

const f_EPOCH = Date.parse('2026-12-11T08:00:00.000Z');

/**
 * 场景：冻结 lite-timer 时钟（指定纪元）后开板，看板服务在真实时钟下启动，启动完成后时钟冻结回
 * 用例设定的起点，用例业务看到的仍是自己设定的时间。
 * 输入：liteTimer.t_mock({ now: 纪元 }) 冻结（先于开板，页面用例既有装配顺序）；i_openBoard 开板
 *       （spawn atb serve 冷启动 + 卷复位 + 播种 + 页面 goto）。
 * 预期：开板完成后 liteTimer.now() 仍等于纪元（现状红灯点：拨动循环把时钟拨走）；时钟仍冻结且由
 *       测试控制推进；页面就绪（#reqView 可见）作装配成功基线。
 * 单号：REQ-20261217-008（SPEC-01）
 */
test('冻结时钟开板后时钟仍在用例设定的起点', async function testFrozenClockOpenBoardKeepsEpoch(t) {
  // 输入：先冻结再开板（既有装配顺序，59 个冻结时钟用例文件零改动的口径面）
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => liteTimer.t_unmock());
  const fixture = await i_openBoard(t, i_boardData({ items: [i_item(1)] }));

  // 预期 1：开板完成后时钟仍在起点（现状：拨动循环已把时钟推进 200ms×N，此断言红灯）
  assert.equal(liteTimer.now(), f_EPOCH, '开板完成后虚拟时钟应仍在用例设定的起点（服务真实时钟启动，启动后重新冻结）');
  // 预期 2：时钟仍冻结，推进语义由测试控制
  await liteTimer.t_advanceMs(1000);
  assert.equal(liteTimer.now(), f_EPOCH + 1000, '重新冻结后推进语义应正常（推进 1000ms 后时刻为起点+1000）');
  // 预期 3：装配成功基线——看板视图真实渲染
  await fixture.page.locator('#reqView').waitFor({ timeout: 10_000 });
  const visible = await fixture.page.locator('#reqView').isVisible();
  assert.ok(visible, '开板后看板需求视图应可见（装配成功的基线证据）');
});
