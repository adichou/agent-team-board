// REQ-20261203-002 死链清理后的看板行为回归：application 装配层清理（renderBanner 端口项、
// fileInteractionActions、get files）不得影响现有功能——首页加载、项目面板、视图切换照常，
// 页面不抛任何「is not defined」未定义名字错误（真实页面真实渲染）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData } from '../../lib/lite-board.mjs';

/** 场景：SC-3.3 清理后看板行为回归——删除 f_renderBanner 死链后，看板首页正常加载，
 * 项目面板可开可关，模块视图可来回切换，全程页面无未定义名字报错。
 * 输入：空看板默认视口打开首页；【界面】开项目管理面板、关闭、切换需求→命令→需求视图。
 * 预期：首页需求视图就绪；面板与视图切换正常；pageerror 不含「is not defined」。
 * 单号：REQ-20261203-002 */
test('SC-3.3 清理死链后看板首页与面板视图切换无未定义名字报错', async function test_SC_3_3_清理死链后看板行为回归(t) {
  // 输入：空看板默认视口打开首页（uiTest.startup 接线由共享 helper 装配）
  const f = await i_openBoard(t, i_boardData());
  const errors = [], collect = error => errors.push(error.message);
  f.page.on('pageerror', collect); t.after(() => f.page.off('pageerror', collect));
  // 输入：打开项目管理面板再关闭（application 装配层直接服务的既有入口）
  await f.page.locator('#btnProjManage').click();
  await expect(f.page.locator('#projModalWrap'), 'SC-3.3 打开项目管理面板应可见').toBeVisible();
  await f.page.locator('#projClose').click();
  await expect(f.page.locator('#projModalWrap'), 'SC-3.3 关闭后面板应隐藏').toBeHidden();
  // 输入：模块视图切换（需求 → 命令 → 需求）
  await f.page.locator('[data-view="commands"]').click();
  await expect(f.page.locator('[data-view="commands"]'), 'SC-3.3 命令页签应进入激活态').toHaveClass(/active/);
  await f.page.locator('[data-view="status"]').click();
  await expect(f.page.locator('#reqView'), 'SC-3.3 切回需求视图应可见').toBeVisible();
  // 预期：全程页面不抛未定义名字错误
  const undefinedErrors = errors.filter(message => message.includes('is not defined'));
  assert.deepEqual(undefinedErrors, [], `清理后页面不得抛未定义名字错误：${JSON.stringify(errors)}`);
  assert.deepEqual(errors, [], `清理后页面不得有任何脚本抛错：${JSON.stringify(errors)}`);
});
