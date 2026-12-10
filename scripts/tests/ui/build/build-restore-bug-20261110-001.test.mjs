import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_VERSION } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

/**
 * 场景：用户在分支浏览刷新，首次状态读取失败，重试成功后恢复原页签。
 * 输入：【文件】草稿版本；【界面】切分支浏览、刷新、重试；【网络】一次 503 与重试响应闸门。
 * 预期：错误可重试，成功后恢复 branches，重复刷新不丢快照且不产生业务写入。
 * 单号：BUG-20261110-001。
 */
test('SC-BUILD-RESTORE-01 首次读取失败后重试仍恢复分支页签', async function testRestoreAfterRetry(t) {
  const f = await i_openBuild(t);
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).waitFor({ state: 'visible' });
  await f.page.locator('[data-bld-tab="branches"]').click();
  await expect(f.page.locator('[data-bld-tab="branches"]'), '刷新前应选中分支浏览').toHaveClass(/active/);
  const before = await f.page.evaluate(key => JSON.parse(sessionStorage.getItem(key)), `atb.viewstate:${i_PROJECT_ROOT}`);
  assert.equal(before.build.tab, 'branches', '真实页签切换应写入分支浏览快照');
  assert.equal(f.requests('POST', /\/api\/build\//).length, 0, '准备浏览快照不得产生构建写请求');

  // 输入：首次失败先落定，再挂起用户主动重试，避免用真实时间猜测请求顺序。
  await f.environment.http.injectFault({ method: 'GET', path: '/api/build/state', phase: 'response', status: 503, body: { error: '首次读取暂不可用' }, once: true });
  await f.page.reload();
  await expect(f.page.locator('#buildView'), '首次失败应显示可理解的错误').toContainText('首次读取暂不可用');
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve());
  await f.environment.http.injectFault({ method: 'GET', path: '/api/build/state', phase: 'response', wait: gate.promise, once: true });
  const retryRequest = f.page.waitForRequest(request => new URL(request.url()).pathname === '/api/build/state');
  await f.page.locator('#bldRetryLoad').click();
  await retryRequest;
  assert.equal(f.requests('POST', /\/api\/build\//).length, 0, '重试在途不得产生构建写请求');
  gate.resolve();

  // 预期：成功数据到达后消费暂存快照，下一次刷新仍保持同一浏览位置。
  await expect(f.page.locator('[data-bld-tab="branches"]'), '重试成功必须恢复分支浏览快照').toHaveClass(/active/);
  await f.page.reload();
  await expect(f.page.locator('[data-bld-tab="branches"]'), '再次刷新仍应停留分支浏览').toHaveClass(/active/);
  assert.equal(f.requests('POST', /\/api\/build\//).length, 0, '恢复和重复刷新均不得写入构建业务数据');
});
