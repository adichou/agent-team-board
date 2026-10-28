import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBuild } from './lite-build-util.mjs';

async function openLog(t) {
  const f = await openBuild(t, { versions: [], async setup(environment) {
    for (let n = 0; n < 65; n++) await environment.git.run(['commit', '--only', '-m', n % 2 ? `feat: alice 提交 ${n}` : `chore: bob 提交 ${n}`, '--', '.gitignore']);
    await environment.git.run(['branch', 'dev']);
    await environment.git.run(['switch', 'dev']);
  } });
  await f.page.locator('[data-bld-tab="branches"]').click();
  await f.page.locator('[data-branch="dev"]').first().click();
  await expect(f.page.locator('#bldLogSize')).toBeEnabled();
  return f;
}

/**
 * 编号：SC-BUILD-LOG-01
 * 场景：真实Git提交历史分页、失败保留旧页并重试目标页。
 * 输入：【Git】65条提交，dev分支。【界面】打开日志，下一页时注入一次503，点击重试。
 * 预期：初页50条、失败仍停在首50条；重试请求offset50并显示最后15条。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#logPagingFailureKeepsLoadedDataAndRetriesTarget
 */
test('SC-BUILD-LOG-01 分页失败保留与目标页重试', { timeout: 30_000 }, async t => {
  const f = await openLog(t);
  await expect(f.page.locator('.bld-log-range')).toContainText('1–50');
  await f.environment.http.injectFault({ method: 'GET', path: '/api/build/branch-log', status: 503, body: { error: '日志暂不可读' }, once: true });
  await f.page.locator('[data-pg="next"]').click();
  await expect(f.page.locator('#buildView')).toContainText('日志暂不可读');
  await expect(f.page.locator('.bld-log-range')).toContainText('1–50');
  await f.page.locator('#bldLogRetry').click();
  await expect(f.page.locator('.bld-log-range')).toContainText('51–65');
  const latest = f.requests('GET', '/api/build/branch-log').at(-1);
  assert.equal(new URLSearchParams(latest.query).get('offset'), '50', '重试应使用失败目标页的偏移');
});

/**
 * 编号：SC-BUILD-LOG-02
 * 场景：搜索高亮/过滤保留关键词，清除恢复完整历史。
 * 输入：【Git】65条alice/bob交错提交。【界面】搜索alice、切过滤、清除。
 * 预期：请求q和mode正确，清除后恢复65条，切模式不丢关键词。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#searchModesPreserveQueryAndPagination
 */
test('SC-BUILD-LOG-02 搜索模式与清除', { timeout: 30_000 }, async t => {
  const f = await openLog(t);
  await f.page.locator('#bldLogSearchInput').fill('alice');
  await f.page.locator('#bldLogSearchGo').click();
  await expect(f.page.locator('#bldLogSearchInput')).toBeEnabled();
  await f.page.locator('[data-log-mode="filter"]').check();
  await expect(f.page.locator('#bldLogSearchInput')).toBeEnabled();
  await expect(f.page.locator('#bldLogSearchInput')).toHaveValue('alice');
  const request = f.requests('GET', '/api/build/branch-log').at(-1);
  assert.equal(new URLSearchParams(request.query).get('q'), 'alice', '切换模式应保留搜索词');
  assert.equal(new URLSearchParams(request.query).get('mode'), 'filter', '应传递过滤模式');
  await f.page.locator('[data-log-search-clear]').first().click();
  await expect(f.page.locator('#bldLogSearchInput')).toHaveValue('');
  await expect(f.page.locator('.bld-log-range')).toContainText('共 65 条');
});

/**
 * 编号：SC-BUILD-LOG-03
 * 场景：切换分支清空搜索并回首页，保留过滤模式。
 * 输入：【Git】main/dev同一提交历史。【界面】搜索alice、切过滤，再选择main。
 * 预期：新分支请求无旧关键词，offset为0，过滤模式保留。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#branchChangeResetsSearchButPreservesMode
 */
test('SC-BUILD-LOG-03 切分支重置关键词与分页', { timeout: 30_000 }, async t => {
  const f = await openLog(t);
  await f.page.locator('#bldLogSearchInput').fill('alice');
  await f.page.locator('#bldLogSearchGo').click();
  await expect(f.page.locator('#bldLogSearchInput')).toBeEnabled();
  await f.page.locator('[data-log-mode="filter"]').check();
  await expect(f.page.locator('#bldLogSearchInput')).toBeEnabled();
  await f.page.locator('[data-branch="main"]').first().click();
  await expect(f.page.locator('#bldLogSearchInput')).toHaveValue('');
  await expect(f.page.locator('[data-log-mode="filter"]')).toBeChecked();
  await expect.poll(() => new URLSearchParams(f.requests('GET', '/api/build/branch-log').at(-1).query).get('branch')).toBe('main');
  const query = new URLSearchParams(f.requests('GET', '/api/build/branch-log').at(-1).query);
  assert.equal(query.get('branch'), 'main', '应读取当前选择的main分支');
  assert.equal(query.get('offset'), '0', '切换分支应回到首页');
  assert.equal(query.get('q'), null, '不能携带旧分支搜索词');
});
