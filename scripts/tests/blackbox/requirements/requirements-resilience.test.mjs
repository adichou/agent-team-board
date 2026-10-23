// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, PROJECT_ROOT, BOARD_ROOT } from '../utils.mjs';
import { row, openItem, readItems } from './req-util.mjs';
import { boardData, item } from '../baord-data.mjs';

/**
 * 编号：SC-REQ-ROBUST-01
 * 场景：首次看板读取失败与重载恢复。
 * 输入：首次 GET board 返回 503。
 * 预期：连接标记离线，重载后恢复真实列表，不自动写数据。
 * 单号：REQ-20261021-001
 * 方法：board.fetchBoard、app.boot。
 */
test('SC-REQ-ROBUST-01 首次看板读取失败与重载恢复', { timeout: 30_000 }, async t => {
  const a = item(1);
  const f = await openBoard(t, boardData({ items: [a], faults: [{ method: 'GET', path: '/api/board', status: 503, body: { error: '看板暂不可读' }, once: true }] }));
  await expect(f.page.locator('#pollState')).toHaveClass(/off/);
  await f.page.reload();
  await expect(row(f, a.id)).toBeVisible();
  await expect(f.page.locator('#pollState')).not.toHaveClass(/off/);
  assert.equal(readItems(f).length, 1);
});

/**
 * 编号：SC-REQ-ROBUST-02
 * 场景：关闭编辑面板后迟到读取不回填。
 * 输入：README 请求等待，先关闭编辑面板再释放。
 * 预期：面板保持关闭，旧响应不重新打开面板或改状态。
 * 单号：REQ-20261021-001
 * 方法：items.loadEditContent seq 守卫、app.closeEditPanel。
 */
test('SC-REQ-ROBUST-02 关闭编辑面板后迟到读取不回填', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  const gate = Promise.withResolvers();
  f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, wait: gate.promise, once: true });
  try {
    await row(f, a.id).locator('[data-rename-id]').click();
    await expect(f.page.locator('#editLoading')).toBeVisible();
    await f.page.locator('#editClose').click();
  } finally { gate.resolve(); }
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).filter(r => r.response).length).toBe(1);
  await expect(f.page.locator('#editModalWrap')).toBeHidden();
});

/**
 * 编号：SC-REQ-ROBUST-03
 * 场景：文档迟到响应不覆盖新页签。
 * 输入：说明请求等待，期间切到设计页，再释放说明。
 * 预期：设计正文和选中页签保持，说明旧响应丢弃。
 * 单号：REQ-20261021-001
 * 方法：items.loadDoc docSeq 守卫。
 */
test('SC-REQ-ROBUST-03 文档迟到响应不覆盖新页签', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'design.md': '# 当前设计正文' } }), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  const gate = Promise.withResolvers();
  f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, wait: gate.promise, once: true });
  try {
    await f.page.locator('#drawer [data-tab="README.md"]').click();
    await expect.poll(() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).length).toBe(1);
    await f.page.locator('#drawer [data-tab="design.md"]').click();
    await expect(f.page.locator('#docView')).toContainText('当前设计正文');
  } finally { gate.resolve(); }
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).filter(r => r.response).length).toBe(1);
  await expect(f.page.locator('#docView')).toContainText('当前设计正文');
  await expect(f.page.locator('#drawer [data-tab="design.md"]')).toHaveAttribute('aria-selected', 'true');
});

/**
 * 编号：SC-REQ-ROBUST-04
 * 场景：搜索旧响应不覆盖新关键词。
 * 输入：旧搜索请求等待，输入新词完成后释放旧请求。
 * 预期：新词结果与反馈保持，不显示旧条目。
 * 单号：REQ-20261021-001
 * 方法：app.runSearch seq 守卫、items.searchItems。
 */
test('SC-REQ-ROBUST-04 搜索旧响应不覆盖新关键词', { timeout: 30_000 }, async t => {
  const a = item(1, { title: '旧词需求' }), b = item(2, { title: '新词需求' }), f = await openBoard(t, boardData({ items: [a, b] }));
  const gate = Promise.withResolvers();
  f.environment.http.injectFault({ method: 'GET', path: '/api/search', query: { q: '旧词' }, wait: gate.promise, once: true });
  try {
    await f.page.locator('#searchInput').fill('旧词');
    await f.page.locator('#searchInput').press('Enter');
    await expect.poll(() => f.requests('GET', '/api/search').length).toBe(1);
    await f.page.locator('#searchInput').fill('新词');
    await f.page.locator('#searchInput').press('Enter');
    await expect(row(f, b.id)).toBeVisible();
    await expect(row(f, a.id)).toBeHidden();
  } finally { gate.resolve(); }
  await expect.poll(() => f.requests('GET', '/api/search').filter(r => r.response).length).toBe(2);
  await expect(f.page.locator('#searchInput')).toHaveValue('新词');
  await expect(row(f, b.id)).toBeVisible();
  await expect(row(f, a.id)).toBeHidden();
});

/**
 * 编号：SC-REQ-ROBUST-05
 * 场景：新建条目不抢占当前详情。
 * 输入：保持旧条目详情，另行创建新条目。
 * 预期：新条目出现在列表，原详情仍保持打开。
 * 单号：REQ-20261021-001
 * 方法：items.createNewFormActions.submit、board.registerItemBaseline。
 */
test('SC-REQ-ROBUST-05 新建条目不抢占当前详情', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator('#btnNew').click();
  await f.page.locator('#fTitle').fill('新条目不抢详情');
  await f.page.locator('#fSubmit').click();
  await expect(f.page.locator('#modalWrap')).toBeHidden();
  await expect(f.page.locator('#reqList')).toContainText('新条目不抢详情');
  await expect(f.page.locator('#drawer h2')).toHaveText(a.title);
  assert.equal(readItems(f).length, 2);
});

/**
 * 编号：SC-REQ-ROBUST-06
 * 场景：轮询吸收另一个浏览器页面的变更。
 * 输入：第二页接受同一条目，第一页面等待轮询。
 * 预期：第一页面列表移除待接受条目，详情更新为已接受。
 * 单号：REQ-20261021-001
 * 方法：board.startPolling/fetchBoard、items.refreshDrawer。
 */
test('SC-REQ-ROBUST-06 轮询吸收另一个浏览器页面的变更', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  const second = await f.context.newPage();
  await second.goto(f.page.url());
  await expect(second.locator(`#reqList [data-id="${a.id}"]`)).toBeVisible();
  await second.locator(`#reqList [data-accept-id="${a.id}"]`).click();
  await expect(row(f, a.id)).toHaveCount(0);
  await expect(f.page.locator('#drawer [data-pane="info"]')).toContainText('已接受');
  await second.close();
});

/**
 * 编号：SC-REQ-ROBUST-07
 * 场景：无项目空态与管理入口。
 * 输入：从项目管理面板移出当前唯一项目。
 * 预期：显示暂无项目卡，隐藏初始化卡，管理按钮打开面板。
 * 单号：REQ-20261021-001
 * 方法：project.resolveInitialProject、app.js syncEmptyCards。
 */
test('SC-REQ-ROBUST-07 无项目空态与管理入口', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, boardData());
  await f.page.locator('#btnProjManage').click();
  await f.page.locator(`[data-pj-remove="${PROJECT_ROOT}"]`).click();
  await f.page.locator('#projRemoveOk').click();
  await expect(f.page.locator('#noProjectCard')).toBeVisible();
  await expect(f.page.locator('#initCard')).toBeHidden();
  assert.ok(f.environment.fs.exists(BOARD_ROOT), '移出列表不能删除项目数据');
  await f.page.locator('#projClose').click();
  await f.page.locator('#btnOpenProjManage').click();
  await expect(f.page.locator('#projModalWrap')).toBeVisible();
});

/**
 * 编号：SC-REQ-ROBUST-08
 * 场景：切换项目隔离列表与新建目标。
 * 输入：两个独立内存项目，切换第二项目后创建条目。
 * 预期：列表与新建目标同步，创建请求和文件均归第二项目。
 * 单号：REQ-20261021-001
 * 方法：app.switchProject、project.createProjectBootActions、items.submitNewItem。
 */
test('SC-REQ-ROBUST-08 切换项目隔离列表与新建目标', { timeout: 30_000 }, async t => {
  const a = item(1), other = '/mock/other', b = item(2, { title: '另一个项目需求' });
  const f = await openBoard(t, boardData({ items: [a], seed(fs) {
    for (const path of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${other}/agent-team-board/${path}`, { recursive: true });
    fs.mkdirSync(`${other}/agent-team-board/data/requirements/${b.id}`, { recursive: true });
    fs.writeFileSync(`${other}/agent-team-board/data/requirements/${b.id}/README.md`, `# ${b.title}\n\n## 描述\n\n正文`);
    fs.writeFileSync(`${other}/agent-team-board/runtime/status/${b.id}.json`, JSON.stringify(b));
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
    fs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [PROJECT_ROOT, other] }));
  }, async setup(environment) {
    // 第二个看板位于独立内存工作树，Git 命令由库现有 worktree 能力承接。
    environment.git.run(['worktree', 'add', other]);
    const result = await environment.http.request('DELETE', `/api/item/${a.id}?project=${encodeURIComponent(other)}`);
    assert.equal(result.status, 200, '工作树装配时通过生产接口移除复制的第一项目条目');
  } }));
  await f.page.locator('#projectSel').selectOption(other);
  await expect(row(f, b.id)).toBeVisible();
  await expect(row(f, a.id)).toHaveCount(0);
  await f.page.locator('#btnNew').click();
  await expect(f.page.locator('#newProjBanner')).toContainText('other');
  await f.page.locator('#fTitle').fill('第二项目新增');
  await f.page.locator('#fSubmit').click();
  await expect(f.page.locator('#modalWrap')).toBeHidden();
  const call = f.requests('POST', '/api/new')[0];
  assert.equal(new URLSearchParams(call.query).get('project'), other);
  assert.equal(f.environment.fs.listDir(`${other}/agent-team-board/runtime/status`).length, 2);
  assert.equal(readItems(f).length, 1);
});

