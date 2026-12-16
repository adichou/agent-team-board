// 版本工作流（发布页版本创建/删除/合并/添加条目）浏览器功能用例：真实页面与生产前后端，
// 环境边界使用 litenvi-node（lite 链）。覆盖面：候选资格与全选、空选择拦截、创建持久化与
// 整组提交关联、删除确认/失败重试、读取失败重试、添加条目跨版本占用排除、创建单飞、合并
// 确认与失败重试。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按
// 「预期 1/2/…」逐条注释。
import { i_commitFixtureChange } from '../../lib/atb-git-proxy.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_advancePollUntil, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_pausePageClock } from '../../lib/req-selectors.mjs'; // REQ-20261208-006：页面时钟统一入口

// 候选条目种子；REQ-20261210-003 起候选口径要求其关联提交已合回 dev，由各用例在装配期落归属
// 提交（主题含单号）；REQ-20261215-003 起候选口径为「已合入」独立状态——种子按 merged 播种
const f_awaiting = (number, overrides = {}) => i_item(number, { status: 'merged', agentCompletedAt: '2026-10-01T08:00:00.000Z', ...overrides });

/** 场景：创建面板只列未占用「已合入」条目，支持全选全不选；勾选不创建版本；候选行原生
 * tips 只显示标题；无候选空态口径只出现一次；「＋ 新建版本」在页签工具行可用。候选口径自
 * BUG-20260913-001 的「仅已完成」修订为 REQ-20261210-003 的「已合入」，再随 REQ-20261215-003 改为「已合入」独立状态。 单号 REQ-20261210-003（候选口径修订）。 单号 REQ-20261025-001（来源 build-workflows-migration.mjs#candidateEligibilityAndAllSelection）。 单号 BUG-20260914-004（来源 bug-build-candidate-occupied-20260914-004.test.mjs）。 单号 BUG-20260914-002（来源 bug-build-pick-all-render-20260914-002.test.mjs）。 单号 REQ-20260913-001（来源 build-ui.test.mjs）。 单号 BUG-20260913-002（来源 bug-build-candidate-tips-title-20260913-002.test.mjs）。 单号 BUG-20260914-008（来源 bug-build-scope-dup-empty-20260914-008.test.mjs）。 单号 REQ-20260915-003（来源 build-release-card-items-search-20260915-003.test.mjs）。 */
test('SC-BUILD-FLOW-01 候选资格与全选全不选', async function test_SC_BUILD_FLOW_01_候选资格与全选全不选(t) {
  // 输入：四条需求——001 已合入但已被版本占用、002 已合入、003 已完成、004 已合入状态但无归属提交（两种口径下都不进候选）；打开新建版本面板
  const items = [f_awaiting(1), f_awaiting(2), i_item(3, { status: 'done' }), f_awaiting(4)];
  const f = await i_openBuild(t, { ...i_boardData({ items }), versions: [{ ...i_VERSION, items: [{ itemId: items[0].id, commits: [] }] }], async setup(env) {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature-1.txt`, '需求一已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature-1.txt']).status, 0, '需求一提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求一实现 ${items[0].id}`]).status, 0, '需求一归属提交应落在 dev');
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature-2.txt`, '需求二已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature-2.txt']).status, 0, '需求二提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求二实现 ${items[1].id}`]).status, 0, '需求二归属提交应落在 dev');
  } });
  await f.page.locator('#bldNewBtn').click();
  // 预期 1：仅 002 可选（001 被占用、003 已完成、004 无归属提交都不进候选）
  await expect(f.page.locator('[data-pick="createPanel"]'), "仅 002 可选：f.page.locator('[data-pick=\"createPanel\"]')").toHaveCount(1);
  await expect(f.page.locator(`[data-pick="createPanel"][data-item="${items[1].id}"]`), "仅 002 可选：f.page.locator(`[data-pick=\"createPanel\"][data-item=\"${items[1].id}\"]`)").toBeVisible();
  // 输入：全选后全不选
  await f.page.locator('#bldPickAll').click();
  await expect(f.page.locator('[data-pick="createPanel"]:checked'), "仅 002 可选：f.page.locator('[data-pick=\"createPanel\"]:checked')").toHaveCount(1);
  await f.page.locator('#bldPickNone').click();
  await expect(f.page.locator('[data-pick="createPanel"]:checked'), "仅 002 可选：f.page.locator('[data-pick=\"createPanel\"]:checked')").toHaveCount(0);
  // 预期 2：勾选操作零创建请求
  assert.equal(f.requests('POST', '/api/build/version').length, 0, '勾选不创建版本');
  // 预期 2b：候选行原生 tips 只显示标题（不含单号，与版本详情正文条目行口径一致）
  const tips = await f.page.locator(`label.check:has([data-pick="createPanel"][data-item="${items[1].id}"]) .bld-cand-title`).getAttribute('title');
  assert.equal(tips, items[1].title, `候选行 tips 应只显示标题，实得：${tips}`);
  // 预期 2c：无已合入条目看板打开创建面板——空态口径「暂无已合入的条目」只出现一次（REQ-20261215-003）
  const f2 = await i_openBuild(t, { ...i_boardData({ items: [i_item(9, { status: 'in-progress' })] }), versions: [] });
  await f2.page.locator('#bldNewBtn').click();
  await expect(f2.page.locator('.bld-cand-empty'), "无已合入条目看板打开创建面板——空态口径「暂无已合入的条目」只出现一次：f2.page.locator('.bld-cand-empty')").toContainText('暂无已合入的条目');
  const emptyText = await f2.page.locator('#buildView').innerText();
  assert.equal(emptyText.split('暂无已合入的条目').length - 1, 1, '空态口径不得重复出现');
});

/** 场景：没有勾选条目时创建被拦截——明确提示、零创建请求。单号 REQ-20261025-001（来源 build-workflows-migration.mjs#emptySelectionDoesNotCreate）。 */
test('SC-BUILD-FLOW-02 空选择不创建版本', async function test_SC_BUILD_FLOW_02_空选择不创建版本(t) {
  // 输入：一个未占用的已完成需求；新建面板不勾选，填版本名称后创建
  const f = await i_openBuild(t, { ...i_boardData({ items: [i_item(1, { status: 'done' })] }), versions: [] });
  await f.page.locator('#bldNewBtn').click();
  await expect(f.page.locator('#bldCreateBtn'), "SC-BUILD-FLOW-02 空选择不创建版本：f.page.locator('#bldCreateBtn')").toBeEnabled();
  await f.page.locator('#bldNewName').fill('空选择版本');
  await f.page.locator('#bldCreateBtn').click();
  // 预期：提示「请至少勾选一个条目」，零创建请求
  await expect(f.page.locator('#buildView [role="alert"]'), "提示「请至少勾选一个条目」，零创建请求：f.page.locator('#buildView [role=\"alert\"]')").toContainText('请至少勾选一个条目');
  assert.equal(f.requests('POST', '/api/build/version').length, 0, '空选择不能发送创建');
});

/** 场景：已合入需求整组纳入新版本（自动关联其 dev 提交）；服务端落盘、刷新不重复创建。
 * 候选口径修订见 REQ-20261210-003（原为无关联提交的已完成需求）。单号 REQ-20261025-001（来源 build-workflows-migration.mjs#creationAssociatesWholeCommitGroup）。 */
test('SC-BUILD-FLOW-03 创建版本与刷新', async function test_SC_BUILD_FLOW_03_创建版本与刷新(t) {
  // 输入：一个已合入需求（无版本，dev 上有归属提交）；新建面板填名称/版本号并勾选需求后创建
  const a = f_awaiting(1);
  const f = await i_openBuild(t, { ...i_boardData({ items: [a] }), versions: [], async setup(env) {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature.txt`, '需求一已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature.txt']).status, 0, '需求一提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求一实现 ${a.id}`]).status, 0, '需求一归属提交应落在 dev');
  } });
  await f.page.locator('#bldNewBtn').click();
  await expect(f.page.locator('#bldCreateBtn'), "SC-BUILD-FLOW-03 创建版本与刷新：f.page.locator('#bldCreateBtn')").toBeEnabled();
  await f.page.locator('#bldNewName').fill('新版本');
  await f.page.locator('#bldNewVersion').fill('1.1.0');
  await f.page.locator(`[data-pick="createPanel"][data-item="${a.id}"]`).check();
  await f.page.locator('#bldCreateBtn').click();
  // 预期 1：恰一次创建，请求来自真实表单，整组关联 dev 上的归属提交
  await expect(f.page.locator('#bldNewName'), "恰一次创建，请求来自真实表单，整组关联 dev 上的归属提交：f.page.locator('#bldNewName')").toHaveCount(0);
  const calls = f.requests('POST', '/api/build/version');
  assert.equal(calls.length, 1, '一次创建只发送一次请求');
  const body = JSON.parse(calls[0].body);
  assert.equal(body.name, '新版本', '请求名称应来自真实表单');
  const mergedHash = f.environment.git.i_log()[0].hash;
  assert.deepEqual(body.items, [{ itemId: a.id, commits: [mergedHash] }], '已合入需求应整组关联其 dev 归属提交');
  // 预期 2：真实版本文件落盘
  const created = calls[0].serverResponse.json.version;
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(created.id))).name, '新版本', '真实版本文件应落盘');
  // 输入：连续两次刷新
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    // 预期 3：刷新仍显示该版本
    await expect(f.page.locator(`[data-ver-id="${created.id}"]`), "刷新仍显示该版本：f.page.locator(`[data-ver-id=\"${created.id}\"]`)").toContainText('新版本');
  }
  // 预期 4：刷新不重复创建
  assert.equal(f.requests('POST', '/api/build/version').length, 1, '两次刷新不重复创建');
});

/** 场景：删除版本必须明确确认——取消零写入，确认删一次且文件消失、列表回空态；删除入口在
 * 版本卡片标题行，AI 完善入口在右侧详情概况描述头。单号 REQ-20261025-001（来源 build-workflows-migration.mjs#deleteVersionRefreshesSelectionAndEmptyState）。 单号 REQ-20260913-001（来源 build-ui.test.mjs）。 单号 BUG-20260913-004（来源 bug-build-ver-card-acts-20260913-004.test.mjs）。 */
test('SC-BUILD-FLOW-04 删除取消与确认', async function test_SC_BUILD_FLOW_04_删除取消与确认(t) {
  // 输入：一个草稿版本；选中版本确认 AI 完善入口在详情概况头
  const f = await i_openBuild(t);
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await expect(f.page.locator(`[data-ver-answer="${i_VERSION.id}"]`), "SC-BUILD-FLOW-04 删除取消与确认：f.page.locator(`[data-ver-answer=\"${t_VERSION.id}\"]`)").toBeVisible();
  // 输入：点击卡片删除后在确认框取消
  await f.page.locator(`[data-ver-delete="${i_VERSION.id}"]`).click();
  await expect(f.page.locator('#bldDeleteWrap'), "SC-BUILD-FLOW-04 删除取消与确认：f.page.locator('#bldDeleteWrap')").toBeVisible();
  await f.page.locator('#bldDeleteCancel').click();
  // 预期 1：取消零写入、版本保留
  assert.equal(f.requests('POST', '/api/build/version/delete').length, 0, '取消删除不能写入');
  assert.equal(f.environment.fs.exists(i_versionFile(i_VERSION.id)), true, '取消应保留版本');
  // 输入：再次删除并确认
  await f.page.locator(`[data-ver-delete="${i_VERSION.id}"]`).click();
  await f.page.locator('#bldDeleteGo').click();
  // 预期 2：真实删除恰一次，版本文件消失、列表回空态
  await expect(f.page.locator('[data-ver-id]'), "真实删除恰一次，版本文件消失、列表回空态：f.page.locator('[data-ver-id]')").toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/delete').length, 1, '确认只删除一次');
  assert.equal(f.environment.fs.exists(i_versionFile(i_VERSION.id)), false, '真实服务器应删除版本文件');
});

/** 场景：版本删除失败保留版本文件并允许重试。单号 REQ-20261025-001（来源 build-workflows-migration.mjs#failedDeletionKeepsVersionAndAllowsRetry）。 */
test('SC-BUILD-FLOW-05 删除失败保留并重试', async function test_SC_BUILD_FLOW_05_删除失败保留并重试(t) {
  // 输入：一个版本；delete 一次 409「版本合并中」
  const f = await i_openBuild(t);
  await expect(f.page.locator(`[data-ver-delete="${i_VERSION.id}"]`), "SC-BUILD-FLOW-05 删除失败保留并重试：f.page.locator(`[data-ver-delete=\"${t_VERSION.id}\"]`)").toBeVisible();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/delete', status: 409, body: { error: '版本合并中' }, once: true });
  // 输入：确认删除（失败）
  await f.page.locator(`[data-ver-delete="${i_VERSION.id}"]`).click();
  await f.page.locator('#bldDeleteGo').click();
  // 预期 1：失败文案可见、版本文件保留
  await expect(f.page.locator('#toast'), "失败文案可见、版本文件保留：f.page.locator('#toast')").toContainText('删除失败');
  assert.equal(f.environment.fs.exists(i_versionFile(i_VERSION.id)), true, '失败不能删除版本文件');
  // 输入：再次确认删除
  await f.page.locator(`[data-ver-delete="${i_VERSION.id}"]`).click();
  await f.page.locator('#bldDeleteGo').click();
  // 预期 2：重试删除成功，失败与重试各一次请求
  await expect(f.page.locator('[data-ver-id]'), "重试删除成功，失败与重试各一次请求：f.page.locator('[data-ver-id]')").toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/delete').length, 2, '失败与重试各一次');
});

/** 场景：版本模块初次读取失败明确报错，重试展示真实版本且零写请求。单号 REQ-20261025-001（来源 build-boundary-completion.mjs#releaseEntryWaitsForActualRead）。 */
test('SC-BUILD-FLOW-06 版本读取失败重试', async function test_SC_BUILD_FLOW_06_版本读取失败重试(t) {
  // 输入：state 一次 503「发布数据不可读」
  const f = await i_openBuild(t, { faults: [{ method: 'GET', path: '/api/build/state', status: 503, body: { error: '发布数据不可读' }, once: true }] });
  // 预期 1：错误原因可见
  await expect(f.page.locator('#buildView'), "错误原因可见：f.page.locator('#buildView')").toContainText('发布数据不可读');
  // 输入：点击重试
  await f.page.locator('#bldRetryLoad').click();
  // 预期 2：真实版本展示，零创建请求
  await expect(f.page.locator(`[data-ver-id="${i_VERSION.id}"]`), "真实版本展示，零创建请求：f.page.locator(`[data-ver-id=\"${t_VERSION.id}\"]`)").toBeVisible();
  assert.equal(f.requests('POST', '/api/build/version').length, 0, '读取重试不创建版本');
});

/** 场景：新版本自动纳入所选条目的全部提交（整组关联，无需手选）。单号 REQ-20261025-001（来源 build-workflows-migration.mjs#creationAssociatesWholeCommitGroup）。 单号 BUG-20260921-015（来源 bug-20260921-015.test.mjs）。 单号 REQ-20260927-002（来源 req-20260927-002.test.mjs）。 */
test('SC-BUILD-FLOW-07 整组自动关联全部提交', async function test_SC_BUILD_FLOW_07_整组自动关联全部提交(t) {
  // 输入：一个已合入需求（REQ-20261210-003 候选口径）；两条主题均含该需求编号的提交，登记 dev 分支
  const a = f_awaiting(1);
  const f = await i_openBuild(t, { ...i_boardData({ items: [a] }), versions: [], async setup(environment) {
    i_commitFixtureChange(environment, ['commit', '--only', '-m', `feat: 第一组 ${a.id}`, '--', '.gitignore']);
    const readme = `${i_PROJECT_ROOT}/agent-team-board/data/requirements/${a.id}/README.md`;
    environment.fs.writeTextFile(readme, `${environment.fs.readTextFile(readme)}\n第二组实现说明\n`);
    assert.equal(environment.git.i_run(['commit', '--only', '-m', `test: 第二组 ${a.id}`, '--', `agent-team-board/data/requirements/${a.id}/README.md`]).status, 0, '第二组改动应实际提交');
    await environment.git.i_run(['branch', 'dev']);
  } });
  const hashes = f.environment.git.i_log().map(entry => entry.hash).sort();
  assert.equal(hashes.length, 2, '世界中应恰有两条关联提交');
  // 输入：新建版本并勾选该需求
  await f.page.locator('#bldNewBtn').click();
  await expect(f.page.locator('#bldCreateBtn'), "SC-BUILD-FLOW-07 整组自动关联全部提交：f.page.locator('#bldCreateBtn')").toBeEnabled();
  await f.page.locator('#bldNewName').fill('整组关联版本');
  await f.page.locator('#bldNewVersion').fill('1.1.0');
  await f.page.locator(`[data-pick="createPanel"][data-item="${a.id}"]`).check();
  await f.page.locator('#bldCreateBtn').click();
  // 预期：只纳入所选需求，且完整关联两条真实提交 hash（整组不遗漏）
  await expect(f.page.locator('#bldNewName'), "只纳入所选需求，且完整关联两条真实提交 hash（整组不遗漏）：f.page.locator('#bldNewName')").toHaveCount(0);
  const payload = JSON.parse(f.requests('POST', '/api/build/version')[0].body);
  assert.equal(payload.items.length, 1, '只纳入所选的一个需求');
  assert.deepEqual(payload.items[0].commits.slice().sort(), hashes, '应完整关联两条真实提交hash');
});

/** 场景：添加条目排除所有版本的占用（含其他版本），当前版本真实追加且不影响他人；添加的
 * 条目由服务端整组自动关联其全部提交。候选口径修订见 REQ-20261210-003（未占用候选为待测试
 * 已合入条目）。 单号 REQ-20261210-003（候选口径修订）。 单号 REQ-20261025-001（来源 build-workflows-migration.mjs#addCandidatesExcludeEveryVersionOccupancy）。 单号 BUG-20260921-015（来源 bug-20260921-015.test.mjs）。 单号 BUG-20260914-004（来源 bug-build-candidate-occupied-20260914-004.test.mjs）。 单号 REQ-20260927-002（来源 req-20260927-002.test.mjs）。 */
test('SC-BUILD-FLOW-08 添加条目排除跨版本占用', async function test_SC_BUILD_FLOW_08_添加条目排除跨版本占用(t) {
  // 输入：001 在当前版本、002 在另一版本、003 已合入未占用（dev 上有其提交）、004 待测试未合入；
  // 当前版本点添加条目
  const items = [i_item(1, { status: 'done' }), i_item(2, { status: 'done' }), f_awaiting(3), f_awaiting(4)];
  const other = { ...i_VERSION, id: 'BLD-20261008-002', items: [{ itemId: items[1].id, commits: [] }] };
  const f = await i_openBuild(t, { ...i_boardData({ items }), versions: [{ ...i_VERSION, items: [{ itemId: items[0].id, commits: [] }] }, other], async setup(env) {
    i_commitFixtureChange(env, ['commit', '--only', '-m', `feat: 添加候选提交 ${items[2].id}`, '--', '.gitignore']);
    await env.git.i_run(['branch', 'dev']);
  } });
  const candidateHash = f.environment.git.i_log()[0].hash;
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('#bldAddItem').click();
  // 预期 1：候选仅 003 可选
  await expect(f.page.locator('[data-pick="addPanel"]'), "候选仅 003 可选：f.page.locator('[data-pick=\"addPanel\"]')").toHaveCount(1);
  // 输入：勾选 003 并确认
  await f.page.locator(`[data-pick="addPanel"][data-item="${items[2].id}"]`).check();
  await f.page.locator('#bldAddSubmit').click();
  // 预期 2：载荷只含未占用的已合入条目，payload 携带其整组自动关联提交（REQ-20260927-002
  // 口径：整组 commits 数组随条目上送）
  await expect(f.page.locator('#bldAddSubmit'), "载荷只含未占用的已合入条目，payload 携带其整组自动关联提交（REQ-20260927-002：f.page.locator('#bldAddSubmit')").toHaveCount(0);
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/build/version/items')[0].body), { id: i_VERSION.id, action: 'add', items: [{ itemId: items[2].id, commits: [candidateHash] }] }, '添加只提交未占用的已合入条目');
  // 预期 3：当前版本真实追加，且服务端整组自动关联候选条目的全部提交
  const stored = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.deepEqual(stored.items.map(x => x.itemId), [items[0].id, items[2].id], '当前版本应真实追加关联');
  assert.deepEqual(stored.items[1].commits, [candidateHash], '添加条目应整组自动关联其全部提交');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(other.id))).items, other.items, '其他版本关联不受影响');
});

/** 场景：创建在途禁用提交、只发一次请求；放行后生成一个版本并保留首次名称。候选种子按
 * REQ-20261210-003 口径改为已合入条目。 单号 REQ-20261210-003（候选口径修订）。 单号 REQ-20261025-001（来源 build-workflows-migration.mjs#creationIsSingleFlight）。 */
test('SC-BUILD-FLOW-09 创建在途禁止重复提交', async function test_SC_BUILD_FLOW_09_创建在途禁止重复提交(t) {
  // 输入：一条已合入需求（dev 上有归属提交）；创建响应被闸门挂起
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const a = f_awaiting(1);
  const f = await i_openBuild(t, { ...i_boardData({ items: [a] }), versions: [], faults: [{ method: 'POST', path: '/api/build/version', phase: 'response', wait: gate, once: true }], async setup(env) {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature.txt`, '需求一已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature.txt']).status, 0, '需求一提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求一实现 ${a.id}`]).status, 0, '需求一归属提交应落在 dev');
  } });
  t.after(release);
  // 输入：填写并勾选后提交（响应挂起）
  await f.page.locator('#bldNewBtn').click();
  await expect(f.page.locator('#bldCreateBtn'), "SC-BUILD-FLOW-09 创建在途禁止重复提交：f.page.locator('#bldCreateBtn')").toBeEnabled();
  await f.page.locator('#bldNewName').fill('只创建一次');
  await f.page.locator('[data-pick="createPanel"]').check();
  await f.page.locator('#bldCreateBtn').click();
  // 预期 1：提交按钮禁用、请求只发一次
  await expect(f.page.locator('#bldCreateBtn'), "提交按钮禁用、请求只发一次：f.page.locator('#bldCreateBtn')").toBeDisabled();
  await expect.poll(() => f.requests('POST', '/api/build/version').length, { message: "提交按钮禁用、请求只发一次：() => f.requests('POST', '/api/build/version').length" }).toBe(1);
  // 输入：放行响应
  release();
  // 预期 2：面板收起、在途与完成合计只创建一次、首次名称持久化
  await expect(f.page.locator('#bldNewName'), "面板收起、在途与完成合计只创建一次、首次名称持久化：f.page.locator('#bldNewName')").toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version').length, 1, '在途与完成只创建一次');
  assert.equal(f.requests('POST', '/api/build/version')[0].serverResponse.json.version.name, '只创建一次', '首次表单名称应持久化');
});

/** 场景：合并确认取消零请求，失败恢复控件且版本保留，重试成功显示已合并。单号 REQ-20261025-001（来源 build-workflows-migration.mjs#mergeFeedbackAndDuplicateGuard）。 单号 REQ-20260926-002（来源 req-20260926-002.test.mjs）。 单号 BUG-20260928-001（来源 bug-20260928-001.test.mjs）。 */
test('SC-BUILD-FLOW-10 合并确认与失败后重试', async function test_SC_BUILD_FLOW_10_合并确认与失败后重试(t) {
  // 输入：待合并版本（条目已在 dev 上提交）；main 初始提交与 dev 分支 + dev 上的条目提交
  const f = await i_openBuild(t, { ...i_boardData({ items: [i_item(1, { status: 'done' })] }), versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: 'REQ-20261001-001', commits: ['02'.repeat(20)] }] }], async setup(env) {
    i_commitFixtureChange(env, ['commit', '--only', '-m', 'feat: 待合并条目 REQ-20261001-001', '--', '.gitignore']);
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    record.items[0].commits = [env.git.i_run(['rev-parse', 'HEAD']).stdout.trim()];
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  // 输入：打开合并确认框后取消
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('[data-step="merge"]').click({ timeout: 3_000 });
  await expect(f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`), "SC-BUILD-FLOW-10 合并确认与失败后重试：f.page.locator(`[data-ver-merge=\"${t_VERSION.id}\"]`)").toBeVisible();
  await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('#bldMergeCancel').click({ timeout: 3_000 });
  // 预期 1：取消零合并请求
  assert.equal(f.requests('POST', '/api/build/version/merge').length, 0, '取消合并不能发写请求');
  // 输入：再确认时合并注入一次 503
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/merge', status: 503, body: { error: '合并暂不可用' }, once: true });
  await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('#bldMergeGo').click({ timeout: 3_000 });
  // 预期 2：失败文案可见、控件恢复、版本未合并
  await expect(f.page.locator('#toast'), "失败文案可见、控件恢复、版本未合并：f.page.locator('#toast')").toContainText('合并暂不可用');
  await expect(f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`), "失败文案可见、控件恢复、版本未合并：f.page.locator(`[data-ver-merge=\"${t_VERSION.id}\"]`)").toBeEnabled();
  // 输入：重试合并
  await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('#bldMergeGo').click({ timeout: 3_000 });
  // 预期 3：版本真实合并，失败与重试各一次请求
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).status, { message: "版本真实合并，失败与重试各一次请求：() => JSON.parse(f.environment.fs.readTextFile(t_versionFile(t_VERSION.id))).status" }).toBe('merged');
  assert.equal(f.requests('POST', '/api/build/version/merge').length, 2, '失败和重试各合并一次');
});

/** 场景：合并页签呈现隔离分析一行汇总与折叠明细，不再渲染与详情重复的「发布范围」区块；
 * 可合并版本的主按钮无禁用归因。单号 REQ-20260921-015（来源 req-20260921-015.test.mjs）。 单号 REQ-20260927-004（来源 req-20260927-004.test.mjs）。 单号 BUG-20260921-014（来源 bug-build-merge-scope-removal-20260921-014.test.mjs）。 单号 BUG-20260920-006（来源 bug-build-merge-click-feedback-20260920-006.test.mjs）。 单号 BUG-20260926-003（来源 bug-20260926-003.test.mjs）。 */
test('SC-BUILD-FLOW-11 合并页隔离分析呈现', async function test_SC_BUILD_FLOW_11_合并页隔离分析呈现(t) {
  // 输入：待合并版本（条目已在 dev 上提交），打开合并页签
  const f = await i_openBuild(t, { ...i_boardData({ items: [i_item(1, { status: 'done' })] }), versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: 'REQ-20261001-001', commits: ['02'.repeat(20)] }] }], async setup(env) {
    i_commitFixtureChange(env, ['commit', '--only', '-m', 'feat: 待合并条目 REQ-20261001-001', '--', '.gitignore']);
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    record.items[0].commits = [env.git.i_run(['rev-parse', 'HEAD']).stdout.trim()];
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('[data-step="merge"]').click({ timeout: 3_000 });
  // 预期 1：隔离分析以一行汇总 + 明细折叠呈现（含「隔离分析」区块标题）
  await expect(f.page.locator('#buildView'), "隔离分析以一行汇总 + 明细折叠呈现（含「隔离分析」区块标题）：f.page.locator('#buildView')").toContainText('隔离分析');
  // 预期 2：合并页签不再渲染「发布范围」区块（与详情信息重复，已移除）
  const mergeText = await f.page.locator('#buildView').innerText();
  assert.equal(mergeText.includes('发布范围'), false, '合并页签不得再渲染发布范围区块');
  // 预期 3：可合并版本的主合并按钮可点击（无 aria-disabled 归因）
  const mergeBtn = f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`);
  await expect(mergeBtn, "可合并版本的主合并按钮可点击（无 aria-disabled 归因）：mergeBtn").toBeVisible();
  assert.equal(await mergeBtn.getAttribute('aria-disabled'), null, '可合并版本主按钮不应带禁用归因');
});

/**
 * 场景：构建模块浏览快照恢复——刷新带 view=build 重进后落回离开前的子页签（分支浏览）。
 * 输入：【界面】版本列表就绪后点击分支浏览，带 view=build 重进。
 * 预期：构建页可见且快照页签 active（分支浏览），不回落默认页签。
 * 单号 REQ-20261031-004（来源 app-boundary-completion.mjs#moduleDispatchPreservesRestoreAndReleaseOrder 页签恢复段）。
 */
test('SC-BUILD-FLOW-12 构建页签快照恢复', async function testBuildTabSnapshotRestore(t) {
  // 输入：等待真实版本列表就绪，通过页面操作建立快照，避免初始加载覆盖直接注入的存储。
  const f = await i_openBuild(t);
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).waitFor({ state: 'visible' });
  await f.page.locator('[data-bld-tab="branches"]').click();
  const url = new URL(f.page.url());
  url.searchParams.set('view', 'build');
  await f.page.goto(url.href);
  await expect(f.page.locator('#buildView'), "SC-BUILD-FLOW-12 构建页签快照恢复：f.page.locator('#buildView')").toBeVisible();
  // 满载并发（9 路 Playwright 并行）下快照恢复链路 restore→refresh→render 可超默认 5s
  // （实测 5.8s 未达），放宽至 15s——同文件 FLOW-13 同口径；真回归仍限时变红，不挂死。
  await expect(f.page.locator('[data-bld-tab="branches"]'), "SC-BUILD-FLOW-12 构建页签快照恢复：f.page.locator('[data-bld-tab=\"branches\"]')").toHaveClass(/active/, { timeout: 15_000 });
});

/**
 * 场景：构建页轮询随进出收敛——重复进入不叠加读取（无重复轮询爆发），离开页面后读取停增。
 * 输入：【界面】进出构建页两次记录 /state 读取基线；停留两个轮询周期后切回需求页再推进两个周期。
 * 预期：停留期间读取按轮询节奏有限增长（无叠加爆发）；离开后读取计数不再增加。
 * 计时信号：顶栏徽标的独立节拍请求 /api/dispatch/pending（REQ-20261211-009 SPEC-03a：徽标在
 * 任何模块都每 2 秒一拍）——BUG-20261213-006 起发布模块主刷新停拍，/api/board 不再可当计时器。
 * 单号 REQ-20261031-004（来源 build-lifecycle-completion.mjs#repeatedLifecycleReconcileDoesNotDuplicateReadOrPoll 可观察段）；单号 BUG-20261213-006（计时信号随 REQ-20261211-009 刷新规则修订）。
 */
test('SC-BUILD-FLOW-13 轮询随进出收敛', async function test_SC_BUILD_FLOW_13_轮询随进出收敛(t) {
  // REQ-20261208-006（SPEC-05）：预装暂停页面时钟驱动轮询——推进触发轮询后断言，不再真实等待 2 秒以上
  const f = await i_openBuild(t, { pageClock: true });
  const reads = () => f.requests('GET', '/api/build/state').length;
  // 输入：整页刷新重进一次（重复进入；暂停时钟随 reload 延续，轮询由推进触发）
  await f.page.reload();
  await expect(f.page.locator('#buildView'), "SC-BUILD-FLOW-13 轮询随进出收敛：f.page.locator('#buildView')").toBeVisible();
  const base = reads();
  // 预期 1：空闲停留不产生叠加轮询——以徽标独立节拍 /api/dispatch/pending 的推进为可观察时钟
  //（推进到第 1 拍、第 2 拍各被观察到为止；在途保护合并掉的拍不产生读取），build/state 增量仍 ≤ 3
  //（BUG-20261210-003：推进一次后这一拍可能被在途保护跳过且不补发，改用「推进到观察到为止」）
  const badgePolls = () => f.requests('GET', '/api/dispatch/pending').length;
  const basePolls = badgePolls();
  await i_advancePollUntil(f, () => badgePolls() >= basePolls + 1, { message: '空闲停留期间徽标节拍应推进第 1 拍' });
  await i_advancePollUntil(f, () => badgePolls() >= basePolls + 2, { message: '空闲停留期间徽标节拍应推进第 2 拍' });
  assert.ok(reads() - base <= 3, `空闲停留不得叠加轮询读取，实得 +${reads() - base}`);
  // 输入：再重进一次（每次进入恰一次进入读取，不重复叠加）
  await f.page.reload();
  await expect(f.page.locator('#buildView'), "空闲停留不产生叠加轮询——以徽标独立节拍两个轮询周期为可观察时钟，build/state 增量仍 ≤ 3：f.page.locator('#buildView')").toBeVisible();
  await expect.poll(() => reads(), { message: "空闲停留不产生叠加轮询——以徽标独立节拍两个轮询周期为可观察时钟，build/state 增量仍 ≤ 3：() => reads()" }).toBeGreaterThan(base);
  // 输入：切回需求页（离开构建模块；徽标节拍在任何模块都继续，逐轮推进观察）
  await f.page.locator('[data-view="status"]').first().click();
  // 预期 2：离开后读取停增——以徽标独立节拍推进为可观察时钟（推进到观察到为止）
  const badgePollsAfterLeave = () => f.requests('GET', '/api/dispatch/pending').length;
  await i_advancePollUntil(f, () => badgePollsAfterLeave() > basePolls, { message: '离开构建页后徽标节拍应继续推进' });
  const pollsMid = badgePollsAfterLeave();
  const afterLeave = reads();
  await i_advancePollUntil(f, () => badgePollsAfterLeave() > pollsMid, { message: '离开构建页后徽标节拍应继续推进下一拍' });
  assert.equal(reads(), afterLeave, '离开构建页后不得继续读取构建状态');
});

/**
 * 场景：已发布和合并中版本不可删除，旧浏览快照引用删除版本和旧步骤时安全回落。
 * 输入：【文件】published/merging版本及空版本列表；【界面】查看删除按钮，写入历史浏览快照（deleted/link）后重进发布页。
 * 预期：锁定版本按钮禁用且零删除；失效选择不显示旧详情，旧link回落计划而不读取旧版发布流程，浏览零写。
 * 单号：REQ-20261031-004；来源build-boundary-completion.mjs#buildVersionAndReviewModels、build-lifecycle-completion.mjs#restoredLegacyStepAndMissingVersionConverge。
 */
test('SC-BUILD-FLOW-14 删除资格与失效旧快照', async function test_SC_BUILD_FLOW_14_删除资格与失效旧快照(t) {
  // 输入：【文件】published/merging版本及空版本列表；【界面】查看删除按钮，写入历史浏览快照（deleted/link）后重进发布页。
  for (const version of [{ ...i_VERSION, release: { confirmedAt: '2026-11-02T07:00:00Z', confirmedRunId: 'BPUB-00000000-0000-4000-8000-000000000001' } }, { ...i_VERSION, status: 'merging' }]) {
    const f = await i_openBuild(t, { versions: [version] });
    await expect(f.page.locator(`[data-ver-delete="${i_VERSION.id}"]`), "SC-BUILD-FLOW-14 删除资格与失效旧快照：f.page.locator(`[data-ver-delete=\"${t_VERSION.id}\"]`)").toBeDisabled();
    assert.equal(f.requests('POST', '/api/build/version/delete').length, 0, '锁定版本不可删除');
  }
  const f = await i_openBuild(t, { versions: [] });
  await f.page.evaluate(([key, snapshot]) => sessionStorage.setItem(key, JSON.stringify(snapshot)),
    ['atb.viewstate:/mock/project', { v: 1, view: 'build', build: { tab: 'versions', selVerId: 'deleted', step: 'link' } }]);
  const url = new URL(f.page.url()); url.searchParams.set('view', 'build');
  await f.page.goto(url.href);
  await expect(f.page.locator('#buildView'), "SC-BUILD-FLOW-14 删除资格与失效旧快照：f.page.locator('#buildView')").toBeVisible();
  await expect(f.page.locator('#bldEditInfo'), "SC-BUILD-FLOW-14 删除资格与失效旧快照：f.page.locator('#bldEditInfo')").toHaveCount(0);
  await expect(f.page.locator('[data-ver-id]'), "SC-BUILD-FLOW-14 删除资格与失效旧快照：f.page.locator('[data-ver-id]')").toHaveCount(0);
  assert.equal(f.requests('GET', /deleted/).length, 0, '失效选择不能读取删除版本的流程或发布状态');
  assert.equal(f.requests('POST', /./).length, 0, '恢复浏览快照不能写业务数据');
});

/**
 * 场景：文档/发布步骤在途只显示加载，不因重复点击或重渲染叠加读取，离开文档步骤停止后台同步。
 * 输入：【文件】已合并版本；【界面】冻结浏览器时钟，挂起真实publish-plan与发布state响应，重复进入相同步骤并放行。
 * 预期：每个在途接口只读一次；放行前加载、后控件就绪；文档按15秒只同步一次，离开后不再同步；全程零POST。
 * 单号：REQ-20261031-004；来源build-lifecycle-completion.mjs#repeatedLifecycleReconcileDoesNotDuplicateReadOrPoll、build-boundary-completion.mjs#releaseEntryWaitsForActualRead。
 */
test('SC-BUILD-FLOW-15 步骤在途单读与离开停止同步', async function test_SC_BUILD_FLOW_15_步骤在途单读与离开停止同步(t) {
  // 输入：【文件】已合并版本；【界面】冻结浏览器时钟，挂起真实publish-plan与发布state响应，重复进入相同步骤并放行。
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, status: 'merged' }] });
  const plan = Promise.withResolvers(), release = Promise.withResolvers();
  await i_pausePageClock(t, f); // REQ-20261208-006：时钟经统一入口安装并暂停，随例恢复
  await f.environment.http.injectFault({ method: 'GET', path: '/api/build/publish-plan', phase: 'response', wait: plan.promise, once: true });
  try {
    await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
    await f.page.locator('[data-step="docs"]').click();
    await expect.poll(() => f.requests('GET', '/api/build/publish-plan').length, { message: "SC-BUILD-FLOW-15 步骤在途单读与离开停止同步：() => f.requests('GET', '/api/build/publish-plan').length" }).toBe(1);
    await f.page.locator('[data-step="docs"]').click();
    await expect(f.page.locator('#buildView'), "SC-BUILD-FLOW-15 步骤在途单读与离开停止同步：f.page.locator('#buildView')").toContainText('正在加载发布流程数据');
    assert.equal(f.requests('GET', '/api/build/publish-plan').length, 1, '文档在途重入只读一次');
    plan.resolve();
    await expect(f.page.locator('#bldDocLangs'), "SC-BUILD-FLOW-15 步骤在途单读与离开停止同步：f.page.locator('#bldDocLangs')").toBeEnabled();
    const summaries = f.requests('GET', '/api/build/docs-summary/current').length;
    await f.page.clock.fastForward(15_000);
    await expect.poll(() => f.requests('GET', '/api/build/docs-summary/current').length, { message: "SC-BUILD-FLOW-15 步骤在途单读与离开停止同步：() => f.requests('GET', '/api/build/docs-summary/current').length" }).toBe(summaries + 1);
    await f.page.locator('[data-step="plan"]').click();
    await f.page.clock.fastForward(30_000);
    assert.equal(f.requests('GET', '/api/build/docs-summary/current').length, summaries + 1, '离开文档步骤不能继续同步');
    assert.equal(f.requests('GET', '/api/build/publish-plan').length, 1, '重复渲染不能重复装载发布计划');

    await f.environment.http.injectFault({ method: 'GET', path: '/api/build-publish/state', phase: 'response', wait: release.promise, once: true });
    await f.page.locator('[data-step="release"]').click();
    await expect.poll(() => f.requests('GET', '/api/build-publish/state').length, { message: "SC-BUILD-FLOW-15 步骤在途单读与离开停止同步：() => f.requests('GET', '/api/build-publish/state').length" }).toBe(1);
    await expect(f.page.locator('#buildView'), "SC-BUILD-FLOW-15 步骤在途单读与离开停止同步：f.page.locator('#buildView')").toContainText('正在加载发布记录');
    await f.page.locator('[data-step="release"]').click();
    assert.equal(f.requests('GET', '/api/build-publish/state').length, 1, '发布在途重入只读一次');
    release.resolve();
    await expect(f.page.locator('[data-rel-publish]'), "SC-BUILD-FLOW-15 步骤在途单读与离开停止同步：f.page.locator('[data-rel-publish]')").toBeVisible();
    assert.equal(f.requests('POST', /./).length, 0, '步骤读取不能隐式发布或保存');
  } finally { plan.resolve(); release.resolve(); await f.page.goto('about:blank'); }
});

/**
 * 场景：两个所选条目共享源码和发布文档祖先时，合并页分别去重计数并保持原计划。
 * 输入：【Git】完整内存Git：main基线，dev共享源码祖先、README文档祖先、A/B各一提交；版本引用A/B。【界面】进入合并步骤并展开明细。
 * 预期：源码祖先1个、影响2项、文档祖先1个；两个祖先只各展示一次，重读不改计划、不执行合并。
 * 单号：REQ-20261031-004；来源build-boundary-completion.mjs#mergeScopeKeepsClassificationAndDeduplication。
 */
test('SC-BUILD-FLOW-16 共享祖先分类去重与读取不变', async function test_SC_BUILD_FLOW_16_共享祖先分类去重与读取不变(t) {
  // 输入：【Git】完整内存Git：main基线，dev共享源码祖先、README文档祖先、A/B各一提交；版本引用A/B。【界面】进入合并步骤并展开明细。
  const a = i_item(1, { status: 'done' }), b = i_item(2, { status: 'done' });
  const f = await i_openBuild(t, { git: false, ...i_boardData({ items: [a, b] }), async setup(env) {
    const commands = [
      ['init', '-b', 'main'],
      ['add', '.gitignore'], ['commit', '-m', 'chore: 基线'],
      ['switch', '-c', 'dev'],
    ];
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
    for (const argv of commands) assert.equal((await env.git.i_run(argv)).status, 0, `环境准备应成功：${argv.join(' ')}`);
    for (const [file, message] of [['src/shared.js', 'feat: 共享源码祖先'], ['README.md', 'doc: 发布文档祖先'], ['src/a.js', `feat: 条目A ${a.id}`], ['src/b.js', `feat: 条目B ${b.id}`]]) {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/${file}`, `${message}\n`);
      assert.equal((await env.git.i_run(['add', file])).status, 0, '测试Git应暂存指定文件');
      assert.equal((await env.git.i_run(['commit', '-m', message])).status, 0, '测试Git应生成真实内存提交');
    }
    const aHash = (await env.git.i_run(['rev-parse', 'HEAD~1'])).stdout.trim();
    const bHash = (await env.git.i_run(['rev-parse', 'HEAD'])).stdout.trim();
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify({ ...i_VERSION, items: [{ itemId: a.id, commits: [aHash.toUpperCase()] }, { itemId: b.id, commits: [bHash] }] }));
  } });
  const before = f.environment.fs.readTextFile(i_versionFile(i_VERSION.id));
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="merge"]').click();
  await expect(f.page.locator('.bld-iso-sum'), "SC-BUILD-FLOW-16 共享祖先分类去重与读取不变：f.page.locator('.bld-iso-sum')").toContainText('发现 2 个所选条目的共 1 个未选祖先提交');
  await expect(f.page.locator('.bld-iso-docs summary'), "SC-BUILD-FLOW-16 共享祖先分类去重与读取不变：f.page.locator('.bld-iso-docs summary')").toContainText('另有 1 个发布文档提交');
  await f.page.locator('.bld-iso-deps summary').click();
  await f.page.locator('.bld-iso-docs summary').click();
  await expect(f.page.locator('.bld-iso-deps li'), "SC-BUILD-FLOW-16 共享祖先分类去重与读取不变：f.page.locator('.bld-iso-deps li')").toHaveCount(1);
  await expect(f.page.locator('.bld-iso-deps li'), "SC-BUILD-FLOW-16 共享祖先分类去重与读取不变：f.page.locator('.bld-iso-deps li')").toContainText('共享源码祖先');
  await expect(f.page.locator('.bld-iso-docs li'), "SC-BUILD-FLOW-16 共享祖先分类去重与读取不变：f.page.locator('.bld-iso-docs li')").toHaveCount(1);
  await expect(f.page.locator('.bld-iso-docs li'), "SC-BUILD-FLOW-16 共享祖先分类去重与读取不变：f.page.locator('.bld-iso-docs li')").toContainText('发布文档祖先');
  assert.equal(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)), before, '范围分析不得改写版本计划');
  assert.equal(f.requests('POST', /api\/build\/version\/merge/).length, 0, '只读分析不能执行合并');
});

/** 场景：创建面板版本名称 / 版本号输入框位于面板顶部——候选加载态之前、候选清单与全选栏
 * 之前，各只渲染一次；候选请求挂起（正在读取条目）时两框仍可填写，放行后候选行出现在两框
 * 之下。候选种子按 REQ-20261210-003 口径改为已合入条目。 单号 REQ-20261210-003（候选口径修订）。 单号 BUG-20260922-006（来源 bug-20260922-006.test.mjs）。 单号 BUG-20261214-001（候选加载中先等特性开关清单读回再操作，避开面板整块重绘瞬间）。 */
test('SC-BUILD-FLOW-17 创建面板输入框位于候选之前', async function test_SC_BUILD_FLOW_17_创建面板输入框位于候选之前(t) {
  // 输入：一条已合入需求（REQ-20261210-003 候选口径，dev 上有归属提交）；候选请求闸门挂起后打开创建面板
  const gate = Promise.withResolvers();
  const a = f_awaiting(1);
  const f = await i_openBuild(t, { ...i_boardData({ items: [a] }), versions: [], faults: [{ method: 'GET', path: '/api/build/candidates', phase: 'response', wait: gate.promise, once: true }], async setup(env) {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature.txt`, '需求一已合回 dev\n');
    assert.equal(env.git.i_run(['add', '--', 'feature.txt']).status, 0, '需求一提交应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', `feat: 需求一实现 ${a.id}`]).status, 0, '需求一归属提交应落在 dev');
  } });
  t.after(() => gate.resolve());
  await f.page.locator('#bldNewBtn').click();
  // 预期 1：候选加载态在途，两输入框已渲染且可填写
  await expect(f.page.locator('#buildView'), "候选加载态在途，两输入框已渲染且可填写：f.page.locator('#buildView')").toContainText('正在读取条目');
  // 等特性开关清单读回再操作：清单读回会让面板整块重绘一次（与候选加载无关），读数与输入不能落在重绘瞬间
  await f.page.locator('#buildView [data-flag-notice]', { hasText: '特性开关加载中' }).waitFor({ state: 'detached' });
  const nameBox = await f.page.locator('#bldNewName').boundingBox();
  const verBox = await f.page.locator('#bldNewVersion').boundingBox();
  assert.ok(nameBox && verBox, '候选加载中两输入框应已渲染');
  await f.page.locator('#bldNewName').fill('加载中也可填写');
  await f.page.locator('#bldNewVersion').fill('2.0.0');
  await expect(f.page.locator('#bldNewName'), "候选加载态在途，两输入框已渲染且可填写：f.page.locator('#bldNewName')").toHaveValue('加载中也可填写');
  await expect(f.page.locator('#bldNewVersion'), "候选加载态在途，两输入框已渲染且可填写：f.page.locator('#bldNewVersion')").toHaveValue('2.0.0');
  // 输入：放行候选请求
  gate.resolve();
  // 预期 2：候选行出现且位于两输入框之下（读取错误提示位之后、全选栏之前）
  await expect(f.page.locator('[data-pick="createPanel"]'), "候选行出现且位于两输入框之下（读取错误提示位之后、全选栏之前）：f.page.locator('[data-pick=\"createPanel\"]')").toHaveCount(1);
  const rowBox = await f.page.locator('[data-pick="createPanel"]').boundingBox();
  assert.ok(rowBox.y > nameBox.y && rowBox.y > verBox.y, `候选行应在两输入框之下（行 y=${rowBox.y}，名称 y=${nameBox.y}）`);
  const pickBarBox = await f.page.locator('.bld-pick-bar').boundingBox();
  assert.ok(nameBox.y < pickBarBox.y && verBox.y < pickBarBox.y, '两输入框应在全选栏之前');
  // 预期 3：两输入框全局各只渲染一次
  await expect(f.page.locator('#bldNewName'), "两输入框全局各只渲染一次：f.page.locator('#bldNewName')").toHaveCount(1);
  await expect(f.page.locator('#bldNewVersion'), "两输入框全局各只渲染一次：f.page.locator('#bldNewVersion')").toHaveCount(1);
});

/** 场景：共享提交（同一提交关联多个条目）在合并页以单行说明呈现——非告警形态、title 列出
 * 全部关联条目、中英往返文案一致。 单号 BUG-20260921-018（来源 bug-20260921-018.test.mjs）。 */
test('SC-BUILD-FLOW-18 共享提交单行说明呈现', async function test_SC_BUILD_FLOW_18_共享提交单行说明呈现(t) {
  // 输入：两个已完成条目关联同一提交（多对多），版本待合并
  const hash = '02'.repeat(20);
  const f = await i_openBuild(t, { ...i_boardData({ items: [i_item(1, { status: 'done' }), i_item(2, { status: 'done' })] }), versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: 'REQ-20261001-001', commits: [hash] }, { itemId: 'REQ-20261001-002', commits: [hash] }] }], async setup(env) {
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('[data-step="merge"]').click({ timeout: 3_000 });
  // 预期 1：共享提交单行说明可见（非 alert 形态），title 列出短 hash 与全部关联条目
  const note = f.page.locator('.bld-iso-note');
  await expect(note, "共享提交单行说明可见（非 alert 形态），title 列出短 hash 与全部关联条目：note").toContainText('共享提交 1 处按提交 hash 去重，挑选合并只执行一次');
  assert.equal(await note.getAttribute('role'), null, '共享提交说明不应是告警（role=alert）形态');
  const noteTitle = await note.getAttribute('title');
  assert.ok(noteTitle.includes('（关联 REQ-20261001-001、REQ-20261001-002）'), `title 应列出全部关联条目（实际：${noteTitle}）`);
  // 输入：切英文再切回中文
  await f.page.locator('#btnLang').click();
  await expect(note, "共享提交单行说明可见（非 alert 形态），title 列出短 hash 与全部关联条目：note").toContainText('deduplicated by commit hash');
  await f.page.locator('#btnLang').click();
  await expect(note, "共享提交单行说明可见（非 alert 形态），title 列出短 hash 与全部关联条目：note").toContainText('共享提交 1 处按提交 hash 去重');
});

/** 场景：无关联提交的待测试条目视为未合入、不进候选（REQ-20261210-003 候选口径修订——原
 * REQ-20260929-001「无提交条目仍可纳入版本」的前提随「已合入」收窄失效；候选必有
 * 已合入提交，「暂无关联提交（仍可纳入版本）」提示不再出现）。
 * 单号 REQ-20261210-003（候选口径修订，原 REQ-20260929-001 前提失效）。 */
test('SC-BUILD-FLOW-19 无提交待测试条目未合入不进候选', async function test_SC_BUILD_FLOW_19_无提交条目未合入不进候选(t) {
  // 输入：一个待测试需求（无任何 Git 提交，未合入）；新建面板候选列表
  const a = f_awaiting(1);
  const f = await i_openBuild(t, { ...i_boardData({ items: [a] }), versions: [] });
  await f.page.locator('#bldNewBtn').click();
  // 预期 1：无关联提交的待测试条目不进候选，面板显示空态口径
  await expect(f.page.locator('.bld-cand-empty'), "无关联提交的待测试条目不进候选（面板空态）：f.page.locator('.bld-cand-empty')").toBeVisible();
  assert.equal(await f.page.locator(`[data-pick="createPanel"][data-item="${a.id}"]`).count(), 0, '未合入条目不应出现在候选列表');
  assert.equal(f.requests('POST', '/api/build/version').length, 0, '候选为空不得产生创建请求');
});

/** 场景：仅含无提交条目的版本走合并确认——版本真实置 merged、零 cherry-pick/提交动作、
 * 主分支引用不变（无提交版本不改变主分支）。单号 REQ-20260929-001（来源 req-20260929-001.test.mjs）。 */
test('SC-BUILD-FLOW-20 空提交版本合并零重放', async function test_SC_BUILD_FLOW_20_空提交版本合并零重放(t) {
  // 输入：待合并版本只关联一个无提交已完成条目；Git 初始提交与 dev 分支
  const f = await i_openBuild(t, { ...i_boardData({ items: [i_item(1, { status: 'done' })] }), versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: 'REQ-20261001-001', commits: [] }] }], async setup(env) {
    i_commitFixtureChange(env, ['commit', '--only', '-m', 'chore: 初始提交', '--', '.gitignore']);
    await env.git.i_run(['branch', 'dev']);
  } });
  const commitsBefore = f.environment.git.i_log().length;
  const mainBefore = f.environment.git.i_run(['rev-parse', 'main']).stdout.trim();
  // 输入：打开合并确认并确认合并
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('[data-step="merge"]').click({ timeout: 3_000 });
  await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click({ timeout: 3_000 });
  await f.page.locator('#bldMergeGo').click({ timeout: 3_000 });
  // 预期 1：版本真实合并
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).status, { message: "版本真实合并：() => JSON.parse(f.environment.fs.readTextFile(t_versionFile(t_VERSION.id))).status" }).toBe('merged');
  // 预期 2：零提交动作、主分支引用不变（无提交条目不产生重放动作）
  assert.equal(f.environment.git.i_log().length, commitsBefore, '空提交合并不得产生 git commit 动作');
  assert.equal(f.environment.git.i_run(['rev-parse', 'main']).stdout.trim(), mainBefore, '无提交版本不改变主分支');
});

/** 场景：存量旧别名 version.json（items[].commit 单值、无 commits 数组）读路径兼容——版本
 * 详情条目关联提交按归一后的 commits 展示短 hash，不显示「暂无关联提交」。
 * 单号 REQ-20260929-001（来源 req-20260929-001.test.mjs）。 */
test('SC-BUILD-FLOW-21 旧别名提交读路径兼容', async function test_SC_BUILD_FLOW_21_旧别名提交读路径兼容(t) {
  // 输入：播种旧别名形态版本（commit 单值，无 commits 数组）
  const hash = 'ab'.repeat(20);
  const f = await i_openBuild(t, { ...i_boardData({ items: [i_item(1, { status: 'done' })] }), versions: [{ ...i_VERSION, items: [{ itemId: 'REQ-20261001-001', commit: hash }] }] });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  // 预期：条目关联提交按旧别名归一显示短 hash（读路径兼容，页面可正常呈现）
  await expect(f.page.locator('.bld-item-commit').first(), "条目关联提交按旧别名归一显示短 hash（读路径兼容，页面可正常呈现）：f.page.locator('.bld-item-commit').first()").toHaveText(hash.slice(0, 8));
});
