import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { t_openBoard, t_PROJECT_ROOT } from '../../lib/lite-board.mjs';

/**
 * 场景：旧文档离开时补写任务快照，下一次测试装配仍从干净的需求视图开始。
 * 输入：【界面】进入任务模块；【浏览器环境】旧文档 pagehide 时补写 runs 会话快照；重新装配。
 * 预期：旧文档补写不能越过隔离边界；新页面显示需求视图并保存 status，且没有业务写请求。
 * 单号：BUG-20261117-001。
 */
test('SC-BOARD-ISOLATION-01 旧页面离开时补写的快照不污染下一次装配', async function testOldPageSnapshotDoesNotLeak(t) {
  const first = await t_openBoard(t);
  await first.page.locator('[data-view="runs"]').first().click();
  await expect(first.page.locator('#batchDrawer'), '旧页面应已进入任务模块').toBeVisible();
  const key = `atb.viewstate:${t_PROJECT_ROOT}`;
  const initial = await first.page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), key);
  assert.equal(initial.view, 'runs', '输入基线应为任务视图的浏览快照');

  // 输入：在浏览器环境固定旧文档退出时的补写，不替换应用的快照函数。
  await first.page.evaluate(key => {
    window.addEventListener('pagehide', () => {
      sessionStorage.setItem(key, JSON.stringify({ v: 1, view: 'runs', batchMode: 'develop' }));
    }, { once: true });
  }, key);
  const second = await t_openBoard(t);

  // 预期：初始化的清理必须发生在旧文档最后一次写入之后。
  await expect(second.page.locator('#reqView'), '新页面必须从需求视图开始').toBeVisible();
  const snapshot = await second.page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), key);
  assert.equal(snapshot.view, 'status', '新页面快照不得继承旧文档退出时补写的 runs');
  assert.equal(second.requests('POST', /^\/api\//).length, 0, '页面隔离与重新加载不得产生业务写请求');
});
