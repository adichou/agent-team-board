import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBuild, VERSION, versionFile } from './lite-build-util.mjs';
import { boardData, item } from '../lite-board.mjs';

/**
 * 编号：SC-BUILD-FLOW-01
 * 场景：创建面板只列出未占用的已完成条目，支持全选全不选。
 * 输入：【文件】四条需求：001 已被版本占用、002/003 已完成、004 开发中。【界面】新建版本、全选、全不选。
 * 预期：只显示 002/003，空提交条目仍可选，勾选操作不创建版本。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#candidateEligibilityAndAllSelection
 */
test('SC-BUILD-FLOW-01 候选资格与全选全不选', { timeout: 30_000 }, async t => {
  const items = [1, 2, 3, 4].map(n => item(n, { status: n === 4 ? 'in-progress' : 'done' }));
  const f = await openBuild(t, { ...boardData({ items }), versions: [{ ...VERSION, items: [{ itemId: items[0].id, commits: [] }] }] });
  await f.page.locator('#bldNewBtn').click();
  await expect(f.page.locator('[data-pick="createPanel"]')).toHaveCount(2);
  for (const a of items.slice(1, 3)) await expect(f.page.locator(`[data-pick="createPanel"][data-item="${a.id}"]`)).toBeVisible();
  await f.page.locator('#bldPickAll').click();
  await expect(f.page.locator('[data-pick="createPanel"]:checked')).toHaveCount(2);
  await f.page.locator('#bldPickNone').click();
  await expect(f.page.locator('[data-pick="createPanel"]:checked')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version').length, 0, '勾选不创建版本');
});

/**
 * 编号：SC-BUILD-FLOW-02
 * 场景：没有勾选条目时不能创建版本。
 * 输入：【文件】一个未占用的已完成需求。【界面】新建版本、不勾选、填写版本名称并创建。
 * 预期：显示请至少勾选一个条目，没有创建写请求。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#emptySelectionDoesNotCreate
 */
test('SC-BUILD-FLOW-02 空选择不创建版本', { timeout: 30_000 }, async t => {
  const f = await openBuild(t, { ...boardData({ items: [item(1, { status: 'done' })] }), versions: [] });
  await f.page.locator('#bldNewBtn').click();
  await expect(f.page.locator('#bldCreateBtn')).toBeEnabled();
  await f.page.locator('#bldNewName').fill('空选择版本');
  await f.page.locator('#bldCreateBtn').click();
  await expect(f.page.locator('#buildView [role="alert"]')).toContainText('请至少勾选一个条目');
  assert.equal(f.requests('POST', '/api/build/version').length, 0, '空选择不能发送创建');
});

/**
 * 编号：SC-BUILD-FLOW-03
 * 场景：没有关联提交的已完成需求仍可纳入新版本。
 * 输入：【文件】一个已完成需求，无版本。【界面】新建、填写名称与版本号、勾选需求、创建、刷新两次。
 * 预期：服务端持久化版本和空提交数组，创建恰一次，刷新仍显示版本。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#creationAssociatesWholeCommitGroup
 */
test('SC-BUILD-FLOW-03 创建版本与刷新', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'done' });
  const f = await openBuild(t, { ...boardData({ items: [a] }), versions: [] });
  await f.page.locator('#bldNewBtn').click();
  await expect(f.page.locator('#bldCreateBtn')).toBeEnabled();
  await f.page.locator('#bldNewName').fill('新版本');
  await f.page.locator('#bldNewVersion').fill('1.1.0');
  await f.page.locator(`[data-pick="createPanel"][data-item="${a.id}"]`).check();
  await f.page.locator('#bldCreateBtn').click();
  await expect(f.page.locator('#bldNewName')).toHaveCount(0);
  const calls = f.requests('POST', '/api/build/version');
  assert.equal(calls.length, 1, '一次创建只发送一次请求');
  const body = JSON.parse(calls[0].body);
  assert.equal(body.name, '新版本', '请求名称应来自真实表单');
  assert.deepEqual(body.items, [{ itemId: a.id, commits: [] }], '空提交需求仍应整组关联');
  const created = calls[0].serverResponse.json.version;
  assert.equal(JSON.parse(f.environment.fs.readTextFile(versionFile(created.id))).name, '新版本', '真实版本文件应落盘');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator(`[data-ver-id="${created.id}"]`)).toContainText('新版本');
  }
  assert.equal(f.requests('POST', '/api/build/version').length, 1, '两次刷新不重复创建');
});

/**
 * 编号：SC-BUILD-FLOW-04
 * 场景：删除版本需明确确认，取消保留版本。
 * 输入：【文件】一个草稿版本。【界面】删除→取消，再删除→确认删除。
 * 预期：取消零写入；确认删除一次，文件消失，列表恢复空态。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#deleteVersionRefreshesSelectionAndEmptyState
 */
test('SC-BUILD-FLOW-04 删除取消与确认', { timeout: 30_000 }, async t => {
  const f = await openBuild(t);
  await f.page.locator(`[data-ver-delete="${VERSION.id}"]`).click();
  await expect(f.page.locator('#bldDeleteWrap')).toBeVisible();
  await f.page.locator('#bldDeleteCancel').click();
  assert.equal(f.requests('POST', '/api/build/version/delete').length, 0, '取消删除不能写入');
  assert.equal(f.environment.fs.exists(versionFile(VERSION.id)), true, '取消应保留版本');
  await f.page.locator(`[data-ver-delete="${VERSION.id}"]`).click();
  await f.page.locator('#bldDeleteGo').click();
  await expect(f.page.locator('[data-ver-id]')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/delete').length, 1, '确认只删除一次');
  assert.equal(f.environment.fs.exists(versionFile(VERSION.id)), false, '真实服务器应删除版本文件');
});

/**
 * 编号：SC-BUILD-FLOW-05
 * 场景：版本删除失败保留版本并允许重试。
 * 输入：【文件】一个版本；delete 一次 409「版本合并中」。【界面】确认删除失败，再确认删除。
 * 预期：首次显示错误且文件保留；再次成功删除。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#failedDeletionKeepsVersionAndAllowsRetry
 */
test('SC-BUILD-FLOW-05 删除失败保留并重试', { timeout: 30_000 }, async t => {
  const f = await openBuild(t);
  await expect(f.page.locator(`[data-ver-delete="${VERSION.id}"]`)).toBeVisible();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/delete', status: 409, body: { error: '版本合并中' }, once: true });
  await f.page.locator(`[data-ver-delete="${VERSION.id}"]`).click();
  await f.page.locator('#bldDeleteGo').click();
  await expect(f.page.locator('#toast')).toContainText('删除失败');
  assert.equal(f.environment.fs.exists(versionFile(VERSION.id)), true, '失败不能删除版本文件');
  await f.page.locator(`[data-ver-delete="${VERSION.id}"]`).click();
  await f.page.locator('#bldDeleteGo').click();
  await expect(f.page.locator('[data-ver-id]')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/delete').length, 2, '失败与重试各一次');
});

/**
 * 编号：SC-BUILD-FLOW-06
 * 场景：版本模块初次读取失败后重试。
 * 输入：【文件】一个草稿版本；state 一次 503「发布数据不可读」。【界面】进入发布并重试。
 * 预期：错误有明确原因；重试后显示真实版本，没有写请求。
 * 单号：REQ-20261025-001；来源：build-boundary-completion.mjs#releaseEntryWaitsForActualRead
 */
test('SC-BUILD-FLOW-06 版本读取失败重试', { timeout: 30_000 }, async t => {
  const f = await openBuild(t, { faults: [{ method: 'GET', path: '/api/build/state', status: 503, body: { error: '发布数据不可读' }, once: true }] });
  await expect(f.page.locator('#buildView')).toContainText('发布数据不可读');
  await f.page.locator('#bldRetryLoad').click();
  await expect(f.page.locator(`[data-ver-id="${VERSION.id}"]`)).toBeVisible();
  assert.equal(f.requests('POST', '/api/build/version').length, 0, '读取重试不创建版本');
});

/**
 * 编号：SC-BUILD-FLOW-07
 * 场景：新版本自动纳入所选条目的全部提交。
 * 输入：【文件】一个已完成需求。【Git】两条主题均含该需求编号的真实沙盒提交，建立dev。【界面】新建版本并勾选需求。
 * 预期：请求包含两条真实hash，无需手选单个提交，不遗漏整组关联。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#creationAssociatesWholeCommitGroup
 */
test('SC-BUILD-FLOW-07 整组自动关联全部提交', { timeout: 30_000 }, async t => {
  const a = item(1, { status: 'done' });
  const f = await openBuild(t, { ...boardData({ items: [a] }), versions: [], async setup(environment) {
    await environment.git.run(['commit', '--only', '-m', `feat: 第一组 ${a.id}`, '--', '.gitignore']);
    await environment.git.run(['commit', '--only', '-m', `test: 第二组 ${a.id}`, '--', `agent-team-board/data/requirements/${a.id}/README.md`]);
    await environment.git.run(['branch', 'dev']);
  } });
  const hashes = f.environment.git.log().map(entry => entry.hash).sort();
  assert.equal(hashes.length, 2, '世界中应恰有两条关联提交');
  await f.page.locator('#bldNewBtn').click();
  await expect(f.page.locator('#bldCreateBtn')).toBeEnabled();
  await f.page.locator('#bldNewName').fill('整组关联版本');
  await f.page.locator('#bldNewVersion').fill('1.1.0');
  await f.page.locator(`[data-pick="createPanel"][data-item="${a.id}"]`).check();
  await f.page.locator('#bldCreateBtn').click();
  await expect(f.page.locator('#bldNewName')).toHaveCount(0);
  const payload = JSON.parse(f.requests('POST', '/api/build/version')[0].body);
  assert.equal(payload.items.length, 1, '只纳入所选的一个需求');
  assert.deepEqual(payload.items[0].commits.slice().sort(), hashes, '应完整关联两条真实提交hash');
});

/**
 * 编号：SC-BUILD-FLOW-08
 * 场景：现有版本添加条目时排除所有版本的占用。
 * 输入：【文件】001在当前版本、002在另一版本，003已完成未占用、004开发中。【界面】添加条目，全选并确认。
 * 预期：仅003可选，真实版本记录追加003且空提交保留，不改变其他版本。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#addCandidatesExcludeEveryVersionOccupancy
 */
test('SC-BUILD-FLOW-08 添加条目排除跨版本占用', { timeout: 30_000 }, async t => {
  const items = [1, 2, 3, 4].map(n => item(n, { status: n === 4 ? 'in-progress' : 'done' }));
  const other = { ...VERSION, id: 'BLD-20261008-002', items: [{ itemId: items[1].id, commits: [] }] };
  const f = await openBuild(t, { ...boardData({ items }), versions: [{ ...VERSION, items: [{ itemId: items[0].id, commits: [] }] }, other] });
  await f.page.locator(`[data-ver-id="${VERSION.id}"]`).click();
  await f.page.locator('#bldAddItem').click();
  await expect(f.page.locator('[data-pick="addPanel"]')).toHaveCount(1);
  await f.page.locator(`[data-pick="addPanel"][data-item="${items[2].id}"]`).check();
  await f.page.locator('#bldAddSubmit').click();
  await expect(f.page.locator('#bldAddSubmit')).toHaveCount(0);
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/build/version/items')[0].body), { id: VERSION.id, action: 'add', items: [{ itemId: items[2].id, commits: [] }] }, '添加只提交未占用的已完成条目');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))).items.map(x => x.itemId), [items[0].id, items[2].id], '当前版本应真实追加关联');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(other.id))).items, other.items, '其他版本关联不受影响');
});

/**
 * 编号：SC-BUILD-FLOW-09
 * 场景：创建在途禁止二次提交。
 * 输入：【文件】一条已完成需求。【界面】填写并勾选，创建响应闸门延迟，观察控件后放行。
 * 预期：提交禁用且请求一次，放行生成一个版本，保留首次名称。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#creationIsSingleFlight
 */
test('SC-BUILD-FLOW-09 创建在途禁止重复提交', { timeout: 30_000 }, async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const f = await openBuild(t, { ...boardData({ items: [item(1, { status: 'done' })] }), versions: [], faults: [{ method: 'POST', path: '/api/build/version', phase: 'response', wait: gate, once: true }] });
  t.after(release);
  await f.page.locator('#bldNewBtn').click();
  await expect(f.page.locator('#bldCreateBtn')).toBeEnabled();
  await f.page.locator('#bldNewName').fill('只创建一次');
  await f.page.locator('[data-pick="createPanel"]').check();
  await f.page.locator('#bldCreateBtn').click();
  await expect(f.page.locator('#bldCreateBtn')).toBeDisabled();
  await expect.poll(() => f.requests('POST', '/api/build/version').length).toBe(1);
  release();
  await expect(f.page.locator('#bldNewName')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version').length, 1, '在途与完成只创建一次');
  assert.equal(f.requests('POST', '/api/build/version')[0].serverResponse.json.version.name, '只创建一次', '首次表单名称应持久化');
});

/**
 * 编号：SC-BUILD-FLOW-10
 * 场景：合并确认取消、失败反馈与重试。
 * 输入：【文件】草稿版本。【Git】main提交与dev。【界面】取消一次合并，再确认时一次503，随后重试。
 * 预期：取消无请求，失败恢复控件且版本保留，重试成功显示已合并。
 * 单号：REQ-20261025-001；来源：build-workflows-migration.mjs#mergeFeedbackAndDuplicateGuard
 */
test('SC-BUILD-FLOW-10 合并确认与失败后重试', { timeout: 30_000 }, async t => {
  const f = await openBuild(t, { ...boardData({ items: [item(1, { status: 'done' })] }), versions: [{ ...VERSION, merge: {}, items: [{ itemId: 'REQ-20261001-001', commits: ['02'.repeat(20)] }] }], async setup(env) {
    await env.git.run(['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    await env.git.run(['branch', 'dev']);
    await env.git.run(['switch', 'dev']);
    await env.git.run(['commit', '--only', '-m', 'feat: 待合并条目 REQ-20261001-001', '--', '.gitignore']);
  } });
  await f.page.locator(`[data-ver-id="${VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('[data-step="merge"]').click({ timeout: 3_000 });
  await expect(f.page.locator(`[data-ver-merge="${VERSION.id}"]`)).toBeVisible();
  await f.page.locator(`[data-ver-merge="${VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('#bldMergeCancel').click({ timeout: 3_000 });
  assert.equal(f.requests('POST', '/api/build/version/merge').length, 0, '取消合并不能发写请求');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/merge', status: 503, body: { error: '合并暂不可用' }, once: true });
  await f.page.locator(`[data-ver-merge="${VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('#bldMergeGo').click({ timeout: 3_000 });
  await expect(f.page.locator('#toast')).toContainText('合并暂不可用');
  await expect(f.page.locator(`[data-ver-merge="${VERSION.id}"]`)).toBeEnabled();
  await f.page.locator(`[data-ver-merge="${VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('#bldMergeGo').click({ timeout: 3_000 });
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))).status).toBe('merged');
  assert.equal(f.requests('POST', '/api/build/version/merge').length, 2, '失败和重试各合并一次');
});
