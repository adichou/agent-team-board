// 需求页面浏览器功能用例：真实页面与生产前后端，环境边界使用 litenvi-node。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { PROJECT_ROOT, BOARD_ROOT  } from '../utils.mjs';
import { openReqBoard, row, openItem, readItems, SEL, drawerTab, rowOf, rowAcceptOf } from './req-util.mjs';
import { boardData, item } from '../baord-data.mjs';

/**
 * 编号：SC-REQ-ROBUST-01
 * 场景：首次看板读取失败与重载恢复。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001；页面首次 GET /api/board 注入一次性 503
 *   （看板暂不可读）。
 * 【界面】① 观察连接状态标记；② 浏览器 reload。
 * 预期：首读失败标记离线；重载后真实列表可见、标记恢复在线；磁盘数据无自动写入。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ROBUST-01 首次看板读取失败与重载恢复', { timeout: 30_000 }, async t => {
  const a = item(1);
  const f = await openReqBoard(t, boardData({ items: [a], faults: [{ method: 'GET', path: '/api/board', status: 503, body: { error: '看板暂不可读' }, once: true }] }));
  await expect(f.page.locator(SEL.pollState)).toHaveClass(/off/);
  await f.page.reload();
  await expect(row(f, a.id)).toBeVisible();
  await expect(f.page.locator(SEL.pollState)).not.toHaveClass(/off/);
  assert.equal(readItems(f).length, 1);
});

/**
 * 编号：SC-REQ-ROBUST-02
 * 场景：关闭编辑面板后迟到读取不回填。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001；注入挂起故障——README 文档 GET 被闸门挂起。
 * 【界面】① 点条目「重命名」（编辑面板进入加载态）；② 面板尚在加载时点关闭；③ 释放闸门
 *   让迟到的 README 响应到达。
 * 预期：面板保持关闭，迟到的旧响应不重开面板、不改变任何状态（该请求恰一次且有响应）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ROBUST-02 关闭编辑面板后迟到读取不回填', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, wait: gate.promise, once: true });
  try {
    await row(f, a.id).locator(SEL.renameButton).click();
    await expect(f.page.locator(SEL.editLoading)).toBeVisible();
    await f.page.locator(SEL.editCloseButton).click();
  } finally { gate.resolve(); }
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).filter(r => r.response).length).toBe(1);
  await expect(f.page.locator(SEL.editModal)).toBeHidden();
});

/**
 * 编号：SC-REQ-ROBUST-03
 * 场景：文档迟到响应不覆盖新页签。
 * 输入：
 * 【文件】一个条目 REQ-20261001-001，除 README 外另有 design.md（正文「当前设计正文」）；
 *   README 的 GET 被闸门挂起。
 * 【界面】① 点 README 页签（请求挂起）；② 切到 design.md 页签（正文立即显示）；③ 释放闸门。
 * 预期：迟到的 README 响应被丢弃（有响应恰一次但不渲染）；design 正文与选中页签保持。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ROBUST-03 文档迟到响应不覆盖新页签', { timeout: 30_000 }, async t => {
  const a = item(1, { docs: { 'design.md': '# 当前设计正文' } }), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, wait: gate.promise, once: true });
  try {
    await f.page.locator(drawerTab('README.md')).click();
    await expect.poll(() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).length).toBe(1);
    await f.page.locator(drawerTab('design.md')).click();
    await expect(f.page.locator(SEL.docView)).toContainText('当前设计正文');
  } finally { gate.resolve(); }
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).filter(r => r.response).length).toBe(1);
  await expect(f.page.locator(SEL.docView)).toContainText('当前设计正文');
  await expect(f.page.locator(drawerTab('design.md'))).toHaveAttribute('aria-selected', 'true');
});

/**
 * 编号：SC-REQ-ROBUST-04
 * 场景：搜索旧响应不覆盖新关键词。
 * 输入：
 * 【文件】两个待接受条目：「旧词需求」「新词需求」；「旧词」的搜索 GET 被闸门挂起。
 * 【界面】① 搜「旧词」（请求挂起）；② 不等结果直接改搜「新词」（正常返回）；③ 释放旧请求。
 * 预期：新词结果与输入框保持；旧响应到达后被丢弃，旧条目不出现（两次请求均有响应）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ROBUST-04 搜索旧响应不覆盖新关键词', { timeout: 30_000 }, async t => {
  const a = item(1, { title: '旧词需求' }), b = item(2, { title: '新词需求' }), f = await openReqBoard(t, boardData({ items: [a, b] }));
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', query: { q: '旧词' }, wait: gate.promise, once: true });
  try {
    await f.page.locator(SEL.searchInput).fill('旧词');
    await f.page.locator(SEL.searchInput).press('Enter');
    await expect.poll(() => f.requests('GET', '/api/search').length).toBe(1);
    await f.page.locator(SEL.searchInput).fill('新词');
    await f.page.locator(SEL.searchInput).press('Enter');
    await expect(row(f, b.id)).toBeVisible();
    await expect(row(f, a.id)).toBeHidden();
  } finally { gate.resolve(); }
  await expect.poll(() => f.requests('GET', '/api/search').filter(r => r.response).length).toBe(2);
  await expect(f.page.locator(SEL.searchInput)).toHaveValue('新词');
  await expect(row(f, b.id)).toBeVisible();
  await expect(row(f, a.id)).toBeHidden();
});

/**
 * 编号：SC-REQ-ROBUST-05
 * 场景：新建条目不抢占当前详情。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001，详情抽屉已打开。
 * 【界面】① 点「新建」填标题「新条目不抢详情」并提交；② 观察列表与原详情抽屉。
 * 预期：新条目出现在列表、弹窗关闭；原条目详情保持打开不被抢占；磁盘条目变 2 条。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ROBUST-05 新建条目不抢占当前详情', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  await f.page.locator(SEL.newButton).click();
  await f.page.locator(SEL.newTitleInput).fill('新条目不抢详情');
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  await expect(f.page.locator(SEL.reqList)).toContainText('新条目不抢详情');
  await expect(f.page.locator(SEL.drawerTitle)).toHaveText(a.title);
  assert.equal(readItems(f).length, 2);
});

/**
 * 编号：SC-REQ-ROBUST-06
 * 场景：轮询吸收另一个浏览器页面的变更。
 * 输入：
 * 【文件】一个待接受条目 REQ-20261001-001；页面 A 已打开其详情抽屉。
 * 【界面】① 新开页面 B（同一会话）并对该条目执行「接受」；② 回看页面 A 的列表与详情。
 * 预期：A 经轮询吸收外部变更——列表移除该条目、详情状态更新为已接受（多窗口一致性）。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ROBUST-06 轮询吸收另一个浏览器页面的变更', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openReqBoard(t, boardData({ items: [a] }));
  await openItem(f, a.id);
  const second = await f.context.newPage();
  await second.goto(f.page.url());
  await expect(second.locator(rowOf(a.id))).toBeVisible();
  await second.locator(rowAcceptOf(a.id)).click();
  await expect(row(f, a.id)).toHaveCount(0);
  await expect(f.page.locator(SEL.drawerInfoPane)).toContainText('已接受');
  await second.close();
});

/**
 * 编号：SC-REQ-ROBUST-07
 * 场景：无项目空态与管理入口。
 * 输入：
 * 【文件】已初始化的看板项目（标准铺设）。
 * 【界面】① 打开项目管理面板；② 移出当前唯一项目并确认；③ 关闭面板后再从入口重新打开。
 * 预期：显示「暂无项目」卡、初始化卡隐藏；移出只改注册表——项目数据目录仍在磁盘；
 *   管理面板可再次打开。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ROBUST-07 无项目空态与管理入口', { timeout: 30_000 }, async t => {
  const f = await openReqBoard(t, boardData());
  await f.page.locator(SEL.projectManageButton).click();
  await f.page.locator(SEL.projectRemoveOf(PROJECT_ROOT)).click();
  await f.page.locator(SEL.projectRemoveConfirm).click();
  await expect(f.page.locator(SEL.noProjectCard)).toBeVisible();
  await expect(f.page.locator(SEL.initCard)).toBeHidden();
  assert.ok(f.environment.fs.exists(BOARD_ROOT), '移出列表不能删除项目数据');
  await f.page.locator(SEL.projectModalClose).click();
  await f.page.locator(SEL.projectManageOpenButton).click();
  await expect(f.page.locator(SEL.projectModal)).toBeVisible();
});

/**
 * 编号：SC-REQ-ROBUST-08
 * 场景：切换项目隔离列表与新建目标。
 * 输入：
 * 【文件】两个独立内存项目：主项目（条目 001）与第二项目 /mock/other（Git worktree 承接，
 *   含自有条目「另一个项目需求」与标准目录骨架；装配时经生产接口移除 worktree 复制的
 *   主项目条目）；registry 同时注册两个项目。
 * 【界面】① 项目下拉切到第二项目；② 观察列表隔离；③ 点「新建」填标题「第二项目新增」提交。
 * 预期：切换后只显示第二项目条目；新建横幅提示目标为 other 项目；创建 POST 的 project
 *   参数指向第二项目，状态目录落 2 个条目文件；主项目条目不受影响。
 * 单号：REQ-20261021-001
 */
test('SC-REQ-ROBUST-08 切换项目隔离列表与新建目标', { timeout: 30_000 }, async t => {
  const a = item(1), other = '/mock/other', b = item(2, { title: '另一个项目需求' });
  const f = await openReqBoard(t, boardData({ items: [a], seed(fs) {
    for (const path of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${other}/agent-team-board/${path}`, { recursive: true });
    fs.mkdirSync(`${other}/agent-team-board/data/requirements/${b.id}`, { recursive: true });
    fs.writeFileSync(`${other}/agent-team-board/data/requirements/${b.id}/README.md`, `# ${b.title}\n\n## 描述\n\n正文`);
    fs.writeFileSync(`${other}/agent-team-board/runtime/status/${b.id}.json`, JSON.stringify(b));
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
    fs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [PROJECT_ROOT, other] }));
  }, async setup(environment) {
    environment.git.run(['worktree', 'add', other]);
    const result = await environment.http.request('DELETE', `/api/item/${a.id}?project=${encodeURIComponent(other)}`);
    assert.equal(result.status, 200, '工作树装配时通过生产接口移除复制的第一项目条目');
  } }));
  await f.page.locator(SEL.projectSelect).selectOption(other);
  await expect(row(f, b.id)).toBeVisible();
  await expect(row(f, a.id)).toHaveCount(0);
  await f.page.locator(SEL.newButton).click();
  await expect(f.page.locator(SEL.newProjectBanner)).toContainText('other');
  await f.page.locator(SEL.newTitleInput).fill('第二项目新增');
  await f.page.locator(SEL.newSubmitButton).click();
  await expect(f.page.locator(SEL.newModal)).toBeHidden();
  const call = f.requests('POST', '/api/new')[0];
  assert.equal(new URLSearchParams(call.query).get('project'), other);
  assert.equal(f.environment.fs.listDir(`${other}/agent-team-board/runtime/status`).length, 2);
  assert.equal(readItems(f).length, 1);
});

