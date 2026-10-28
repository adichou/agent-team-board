import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBuild, VERSION, versionFile } from './lite-build-util.mjs';
import { PROJECT_ROOT, BOARD_ROOT } from '../lite-board.mjs';

const names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const files = Object.fromEntries(names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const reviewed = Object.fromEntries(Object.entries(files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const version = { ...VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: reviewed }, docs: { commitHash: '01'.repeat(20), files, scopeFp: 'test-scope', scopeStale: false } };

async function openPublish(t, options = {}) {
  const f = await openBuild(t, { versions: [{ ...version, ...options.version }], faults: options.faults || [], seed(fs) {
    for (const name of names) fs.writeFileSync(`${PROJECT_ROOT}/${name}`, `# ${name}\n`);
    if (options.version?.release) {
      const id = 'BPUB-00000000-0000-4000-8000-000000000001';
      fs.mkdirSync(`${BOARD_ROOT}/runtime/builds/publish-runs/${id}`, { recursive: true });
      fs.writeFileSync(`${BOARD_ROOT}/runtime/builds/publish-runs/${id}/run.json`, JSON.stringify({ id, bldId: VERSION.id, status: 'succeeded', version: '1.2.3' }));
    }
  }, async setup(env) {
    await env.git.run(['commit', '--only', '-m', 'feat: 发布条目 REQ-20261008-001', '--', 'README.md']);
    await env.git.run(['branch', 'dev', env.git.log()[0].hash]);
  } });
  await f.page.locator(`[data-ver-id="${VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]')).toBeVisible();
  return f;
}

/**
 * 编号：SC-BUILD-PUBLISH-01
 * 场景：已合并版本先检查，人工确认后才发布。
 * 输入：【文件】九份审查通过且已提交的发布文档。【Git】对应条目提交、dev分支。【界面】打开发布，等待检查，确认发布。
 * 预期：检查读取真实计划，不提前start；确认携带计划token，版本落盘published，页面返回发布步骤。
 * 单号：REQ-20261025-001；来源：build-publish-migration.mjs#mergedVersionChecksThenWaitsForExplicitConfirmation
 */
test('SC-BUILD-PUBLISH-01 检查与明确确认分离', { timeout: 30_000 }, async t => {
  const f = await openPublish(t);
  assert.equal(f.requests('POST', '/api/build-publish/from-build').length, 0, '进入发布步骤不创建发布运行');
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo')).toHaveText('确认发布');
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/build-publish/from-build')[0].body), { bldId: VERSION.id, version: '1.2.3' }, '发布检查绑定选中版本与发行号');
  const plan = f.environment.http.requests.find(r => /\/api\/build-publish\/run\/[^/]+\/plan$/.test(r.path));
  assert.ok(plan?.serverResponse.json.plan.token, '真实检查应返回计划token');
  assert.equal(f.environment.http.requests.filter(r => r.path.endsWith('/start')).length, 0, '检查成功不等于授权发布');
  await f.page.locator('#bldRelGo').click();
  await expect(f.page.locator('#bldPublishWrap')).toHaveCount(0);
  assert.deepEqual(JSON.parse(f.environment.http.requests.find(r => r.path.endsWith('/start')).body), { token: plan.serverResponse.json.plan.token }, '确认应提交当前计划token');
  assert.ok(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))).release.confirmedAt, '确认后真实版本记录应标记已发布');
});

/**
 * 编号：SC-BUILD-PUBLISH-02
 * 场景：发布检查失败后可以重新检查。
 * 输入：【文件/Git】已合并发布版。【界面】precheck一次503，关闭错误，再次打开发行。
 * 预期：失败不读取计划、不start；重试完成检查后仍等待人工确认。
 * 单号：REQ-20261025-001；来源：build-publish-migration.mjs#checkFailureNeverReadsPlanOrStartsAndRetryChecksAgain
 */
test('SC-BUILD-PUBLISH-02 检查失败重试不提前发布', { timeout: 30_000 }, async t => {
  const f = await openPublish(t, { faults: [{ method: 'POST', path: /\/api\/build-publish\/run\/[^/]+\/precheck$/, status: 503, body: { error: '检查通道暂不可用' }, once: true }] });
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldPublishWrap')).toContainText('检查通道暂不可用');
  assert.equal(f.environment.http.requests.filter(r => r.path.endsWith('/plan') || r.path.endsWith('/start')).length, 0, '失败检查不能取得计划或发布');
  await f.page.locator('#bldRelBack').click();
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo')).toHaveText('确认发布');
  assert.equal(f.environment.http.requests.filter(r => r.path.endsWith('/precheck')).length, 2, '重试应重新检查');
  assert.equal(f.environment.http.requests.filter(r => r.path.endsWith('/start')).length, 0, '重试仍需明确确认');
});

/**
 * 编号：SC-BUILD-PUBLISH-03
 * 场景：检查在途禁止关闭和重复创建。
 * 输入：【文件/Git】已合并发布版。【界面】from-build响应闸门延迟，点击发布，观察禁用，再放行。
 * 预期：取消和确认按钮禁用，请求一次；放行后进入待确认。
 * 单号：REQ-20261025-001；来源：build-publish-migration.mjs#busyCheckCannotCloseOrCreateDuplicateFlow
 */
test('SC-BUILD-PUBLISH-03 检查在途防重与关闭保护', { timeout: 30_000 }, async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const f = await openPublish(t, { faults: [{ method: 'POST', path: '/api/build-publish/from-build', phase: 'response', wait: gate, once: true }] });
  t.after(release);
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelCancel')).toBeDisabled();
  await expect(f.page.locator('#bldRelGo')).toBeDisabled();
  await expect.poll(() => f.requests('POST', '/api/build-publish/from-build').length).toBe(1);
  release();
  await expect(f.page.locator('#bldRelGo')).toHaveText('确认发布');
  assert.equal(f.requests('POST', '/api/build-publish/from-build').length, 1, '检查完成不重复创建');
});

/**
 * 编号：SC-BUILD-PUBLISH-04
 * 场景：草稿与已发布版本只读发布入口。
 * 输入：【文件】先草稿，再已发布版本。【界面】进入各自发布步骤。
 * 预期：发布按钮禁用，不创建发布运行。
 * 单号：REQ-20261025-001；来源：build-publish-migration.mjs#unmergedAndPublishedVersionsNeverCreatePublishRun
 */
test('SC-BUILD-PUBLISH-04 草稿和已发布版本禁止重复发布', { timeout: 30_000 }, async t => {
  for (const input of [{ status: 'draft', items: [{ itemId: 'REQ-20261008-001', commits: ['02'.repeat(20)] }] }, { release: { confirmedAt: '2026-10-08T04:00:00.000Z', confirmedRunId: 'BPUB-00000000-0000-4000-8000-000000000001' } }]) {
    const f = await openPublish(t, { version: input });
    await expect(f.page.locator('[data-rel-publish]')).toBeDisabled();
    assert.equal(f.requests('POST', '/api/build-publish/from-build').length, 0, '只读版本不能创建发布运行');
  }
});
