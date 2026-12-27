// 站点模块导航浏览器功能用例：真实看板页面渲染的模块导航收敛为
// 需求/发布/任务/命令 + 末位设置（讨论/文件/营销/发布入口暂态隐藏、全局入口移至顶栏），
// 且无 CI 模块残留页面面（REQ-20260908-004 回退 CI 看板）。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard } from '../../lib/lite-board.mjs';

/** 场景：真实页面模块导航结构——顶栏模块页签恰为 需求(status)/发布(build)/任务(runs)/命令(commands)
 * + 末位设置(settings)，无 CI 页签，逐页签切换均无 ci 视图容器。
 * 输入：【界面】空看板打开真实页面（REQ-20261219-004 修订：发布模块受特性开关控制、标准模式默认关，
 * 本例显式开启发布模块保持原导航结构口径；默认导航不含发布页签的口径由该单 SC-01 覆盖），逐页签切换。
 * 预期：导航页签按序恰为五项且无 data-view=ci；每个页签切换后无 ci 视图容器。
 * 单号：REQ-20260908-004（来源 revert-ci-board.test.mjs）。 */
test('SC-SITE-11 模块导航结构与 CI 无残留', async function test_SC_SITE_11_模块导航结构与_CI_无残留(t) {
  // 输入：空看板打开真实页面（显式开启发布模块，保持本例原有导航结构口径）
  const f = await i_openBoard(t, { storageSeed: { 'atb.moduleFlags.build': 'on' } });
  // 预期 1：模块页签按序恰为五项，且无 data-view="ci"
  const views = await f.page.locator('.module-nav [data-view]').evaluateAll(
    (els) => els.map((el) => el.getAttribute('data-view')));
  assert.deepEqual(views, ['status', 'build', 'runs', 'commands', 'settings'],
    '导航应为 需求/构建/任务 + 末位设置（CI 已回退，讨论/文件/营销/发布暂隐藏）');
  // 输入：逐页签切换
  for (const view of views) {
    await f.page.locator(`.module-nav [data-view="${view}"]`).click();
    // 预期 2：每个页签切换后页面无 ci 视图容器（#ciView 不存在）
    await expect(f.page.locator('#ciView'), "每个页签切换后页面无 ci 视图容器（#ciView 不存在）：f.page.locator('#ciView')").toHaveCount(0);
  }
});
