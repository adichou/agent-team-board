// 需求页韧性与多窗口（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境
// 边界使用 litenvi-node（lite 链）。覆盖面：首读失败标记离线与重载恢复、关闭编辑面板后迟到
// 读取不回填、文档迟到响应不覆盖新页签、搜索旧响应不覆盖新关键词、新建条目不抢占当前详情、
// 轮询吸收其他浏览器页面变更、无项目空态与管理入口、切换项目隔离列表与新建目标。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_PROJECT_ROOT, i_BOARD_ROOT, i_SCRATCH_ROOT, i_REGISTRY_FILE, i_openReqBoard, i_readItems } from '../../lib/lite-board.mjs';
import path from 'node:path';
import { i_row, i_openItem, i_search, i_SEL, i_drawerTab, i_rowOf, i_rowAcceptOf, i_panelText } from '../../lib/req-selectors.mjs';

import { i_boardData, i_item } from '../../lib/lite-board.mjs';

/** 场景：首次看板读取失败与重载恢复。
 * 输入：【接口】页面首次 GET /api/board 注入一次性 503 故障；【界面】打开首页后整页 reload。
 * 预期：首读失败标记离线；重载后真实列表可见、标记恢复在线；磁盘数据无自动写入。
 * 单号：REQ-20261021-001；REQ-20261022-001（来源 native-process-scenarios.mjs）。 */
test('SC-REQ-ROBUST-01 首次看板读取失败与重载恢复', async function test_SC_REQ_ROBUST_01_首次看板读取失败与重载恢复(t) {
  // 输入：一个待接受条目 REQ-20261001-001；页面首次 GET /api/board 注入一次性 503（看板暂不可读）
  const a = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [a], faults: [{ method: 'GET', path: '/api/board', status: 503, body: { error: '看板暂不可读' }, once: true }] }));
  // 预期 1：首读失败标记离线
  await expect(f.page.locator(i_SEL.pollState), "首读失败标记离线：f.page.locator(t_SEL.pollState)").toHaveClass(/off/);
  // 输入：浏览器 reload
  await f.page.reload();
  // 预期 2：重载后真实列表可见、标记恢复在线
  await expect(i_row(f, a.id), "重载后真实列表可见、标记恢复在线：t_row(f, a.id)").toBeVisible();
  await expect(f.page.locator(i_SEL.pollState), "重载后真实列表可见、标记恢复在线：f.page.locator(t_SEL.pollState)").not.toHaveClass(/off/);
  // 预期 3：磁盘数据无自动写入
  assert.equal(i_readItems(f).length, 1, '磁盘数据无自动写入');
});

/** 场景：关闭编辑面板后迟到读取不回填。
 * 输入：【接口】README 文档 GET 被闸门挂起；【界面】点「重命名」进加载态后立即关闭面板，放行
 * 闸门。
 * 预期：该请求恰一次且有响应；面板保持关闭，迟到旧响应不重开面板、不改变任何状态。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-ROBUST-02 关闭编辑面板后迟到读取不回填', async function test_SC_REQ_ROBUST_02_关闭编辑面板后迟到读取不回填(t) {
  // 输入：一个待接受条目 REQ-20261001-001；注入挂起故障——README 文档 GET 被闸门挂起
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, wait: gate.promise, once: true });
  try {
    // 输入：点条目「重命名」（编辑面板进入加载态），面板尚在加载时点关闭
    await i_row(f, a.id).locator(i_SEL.renameButton).click();
    await expect(f.page.locator(i_SEL.editLoading), "SC-REQ-ROBUST-02 关闭编辑面板后迟到读取不回填：f.page.locator(t_SEL.editLoading)").toBeVisible();
    await f.page.locator(i_SEL.editCloseButton).click();
    // 输入：释放闸门，让迟到的 README 响应到达
  } finally { gate.resolve(); }
  // 预期 1：该请求恰一次且有响应
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).filter(r => r.response).length, { message: "该请求恰一次且有响应：() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).filter(r => r.response).length" }).toBe(1);
  // 预期 2：面板保持关闭，迟到的旧响应不重开面板、不改变任何状态
  await expect(f.page.locator(i_SEL.editModal), "面板保持关闭，迟到的旧响应不重开面板、不改变任何状态：f.page.locator(t_SEL.editModal)").toBeHidden();
});

/** 场景：文档迟到响应不覆盖新页签。
 * 输入：【数据】另有 design.md 的条目，README GET 被闸门挂起；【界面】点 README 页签（挂起中）
 * 切到 design 页签，放行闸门。
 * 预期：design 正文立即显示；迟到 README 响应被丢弃（有响应恰一次但不渲染）；design 正文与
 * 选中页签保持。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-ROBUST-03 文档迟到响应不覆盖新页签', async function test_SC_REQ_ROBUST_03_文档迟到响应不覆盖新页签(t) {
  // 输入：一个条目 REQ-20261001-001，除 README 外另有 design.md（正文「当前设计正文」）；
  // README 的 GET 被闸门挂起
  const a = i_item(1, { docs: { 'design.md': '# 当前设计正文' } }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: `/api/item/${a.id}/doc/README.md`, wait: gate.promise, once: true });
  try {
    // 输入：点 README 页签（请求挂起中）后切到 design.md 页签
    await f.page.locator(i_drawerTab('README.md')).click();
    await expect.poll(() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).length, { message: "SC-REQ-ROBUST-03 文档迟到响应不覆盖新页签：() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).length" }).toBe(1);
    await f.page.locator(i_drawerTab('design.md')).click();
    // 预期 1：design 正文立即显示
    await expect(f.page.locator(i_SEL.docView), "design 正文立即显示：f.page.locator(t_SEL.docView)").toContainText('当前设计正文');
    // 输入：释放闸门
  } finally { gate.resolve(); }
  // 预期 2：迟到的 README 响应被丢弃——有响应恰一次但不渲染
  await expect.poll(() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).filter(r => r.response).length, { message: "迟到的 README 响应被丢弃——有响应恰一次但不渲染：() => f.requests('GET', `/api/item/${a.id}/doc/README.md`).filter(r => r.response).length" }).toBe(1);
  // 预期 3：design 正文与选中页签保持
  await expect(f.page.locator(i_SEL.docView), "design 正文与选中页签保持：f.page.locator(t_SEL.docView)").toContainText('当前设计正文');
  await expect(f.page.locator(i_drawerTab('design.md')), "design 正文与选中页签保持：f.page.locator(t_drawerTab('design.md'))").toHaveAttribute('aria-selected', 'true');
});

/** 场景：搜索旧响应不覆盖新关键词——结果面板始终展示当前关键词命中，列表不随搜索收窄。
 * 输入：【数据】「旧词」「新词」两个条目，旧词搜索 GET 被闸门挂起；【界面】搜旧词（挂起中）
 * 改搜新词，放行旧请求。
 * 预期：面板只展示新词命中、输入框保持新词、列表保持全量两行；旧响应到达后被丢弃，面板仍只
 * 展示新词命中。
 * 单号：REQ-20261021-001；REQ-20261207-002（命中移入结果面板，列表保持全量）。 */
test('SC-REQ-ROBUST-04 搜索旧响应不覆盖新关键词', async function test_SC_REQ_ROBUST_04_搜索旧响应不覆盖新关键词(t) {
  // 输入：两个待接受条目「旧词需求」「新词需求」；「旧词」的搜索 GET 被闸门挂起
  const a = i_item(1, { title: '旧词需求' }), b = i_item(2, { title: '新词需求' }), f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', query: { q: '旧词' }, wait: gate.promise, once: true });
  const f_panelIds = () => f.page.locator('#searchPanel .hit-row.item').evaluateAll(nodes => nodes.map(n => n.dataset.hitId));
  try {
    // 输入：搜「旧词」（请求挂起中），不等结果直接改搜「新词」
    await i_search(f, '旧词');
    await f.page.locator(i_SEL.searchInput).press('Enter');
    await expect.poll(() => f.requests('GET', '/api/search').length, { message: "SC-REQ-ROBUST-04 搜索旧响应不覆盖新关键词：() => f.requests('GET', '/api/search').length" }).toBe(1);
    await i_search(f, '新词');
    await f.page.locator(i_SEL.searchInput).press('Enter');
    // 预期 1：面板只展示新词命中；输入框保持，列表保持全量两行（面板缺失时先由 assert 判定红灯）
    const panelText04 = await i_panelText(f);
    assert.ok(panelText04.includes('「新词」'), `改词后结果面板应保持打开并回显新词（实得：${panelText04.slice(0, 120)}）`);
    await expect.poll(f_panelIds, { message: "面板只展示新词命中：() => f_panelIds()" }).toEqual([b.id]);
    await expect(f.page.locator(i_SEL.searchInput), "输入框保持新词：f.page.locator(t_SEL.searchInput)").toHaveValue('新词');
    await expect(f.page.locator(i_SEL.reqRows), "列表不随搜索收窄（保持全量两行）：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
    // 输入：释放旧请求
  } finally { gate.resolve(); }
  // 预期 2：旧响应到达后被丢弃——两次请求均有响应，面板仍只展示新词命中
  await expect.poll(() => f.requests('GET', '/api/search').filter(r => r.response).length, { message: "旧响应到达后被丢弃——两次请求均有响应：() => f.requests('GET', '/api/search').filter(r => r.response).length" }).toBe(2);
  await expect.poll(f_panelIds, { message: "旧响应到达面板仍只展示新词命中：() => f_panelIds()" }).toEqual([b.id]);
  await expect(f.page.locator(i_SEL.reqRows), "列表保持全量两行：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
});

/** 场景：新建条目不抢占当前详情。
 * 输入：【界面】详情抽屉已打开时点「新建」填标题提交。
 * 预期：新条目出现在列表、弹窗关闭；原条目详情保持打开不被抢占；磁盘条目变 2 条。
 * 单号：REQ-20261021-001；REQ-20260908-017（来源 new-item-nav.test.mjs）。 */
test('SC-REQ-ROBUST-05 新建条目不抢占当前详情', async function test_SC_REQ_ROBUST_05_新建条目不抢占当前详情(t) {
  // 输入：一个待接受条目 REQ-20261001-001，详情抽屉已打开；点「新建」填标题「新条目不抢详情」并提交
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('新条目不抢详情');
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 1：新条目出现在列表、弹窗关闭
  await expect(f.page.locator(i_SEL.newModal), "新条目出现在列表、弹窗关闭：f.page.locator(t_SEL.newModal)").toBeHidden();
  await expect(f.page.locator(i_SEL.reqList), "新条目出现在列表、弹窗关闭：f.page.locator(t_SEL.reqList)").toContainText('新条目不抢详情');
  // 预期 2：原条目详情保持打开不被抢占
  await expect(f.page.locator(i_SEL.drawerTitle), "原条目详情保持打开不被抢占：f.page.locator(t_SEL.drawerTitle)").toHaveText(a.title);
  // 预期 3：磁盘条目变 2 条
  assert.equal(i_readItems(f).length, 2, '磁盘条目变 2 条');
});

/** 场景：轮询吸收另一个浏览器页面的变更。
 * 输入：【界面】页面 A 打开条目详情，新开页面 B（同一会话）对该条目执行「接受」，回看页面 A
 * 的列表与详情。
 * 预期：A 经轮询吸收外部变更——列表移除该条目；详情状态更新为已接受（多窗口一致性）。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-ROBUST-06 轮询吸收另一个浏览器页面的变更', async function test_SC_REQ_ROBUST_06_轮询吸收另一个浏览器页面的变更(t) {
  // 输入：一个待接受条目 REQ-20261001-001，页面 A 已打开其详情抽屉；新开页面 B（同一会话）
  const a = i_item(1), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id);
  const second = await f.context.newPage();
  await second.goto(f.page.url());
  await expect(second.locator(i_rowOf(a.id)), "SC-REQ-ROBUST-06 轮询吸收另一个浏览器页面的变更：second.locator(t_rowOf(a.id))").toBeVisible();
  // 输入：在页面 B 对该条目执行「接受」，回看页面 A 的列表与详情
  await second.locator(i_rowAcceptOf(a.id)).click();
  // 预期 1：A 经轮询吸收外部变更——列表移除该条目
  await expect(i_row(f, a.id), "A 经轮询吸收外部变更——列表移除该条目：t_row(f, a.id)").toHaveCount(0);
  // 预期 2：详情状态更新为已接受（多窗口一致性）
  await expect(f.page.locator(i_SEL.drawerInfoPane), "详情状态更新为已接受（多窗口一致性）：f.page.locator(t_SEL.drawerInfoPane)").toContainText('已接受');
  await second.close();
});

/** 场景：无项目空态与管理入口。
 * 输入：【界面】打开项目管理面板，移出当前唯一项目并确认，关闭面板后再从入口重新打开。
 * 预期：显示「暂无项目」卡、初始化卡隐藏；移出只改注册表（项目数据目录仍在磁盘）；管理面板
 * 可再次打开。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-ROBUST-07 无项目空态与管理入口', async function test_SC_REQ_ROBUST_07_无项目空态与管理入口(t) {
  // 输入：已初始化的看板项目（标准铺设），打开项目管理面板
  const f = await i_openReqBoard(t, i_boardData());
  await f.page.locator(i_SEL.projectManageButton).click();
  // 输入：移出当前唯一项目并确认
  await f.page.locator(i_SEL.projectRemoveOf(i_PROJECT_ROOT)).click();
  await f.page.locator(i_SEL.projectRemoveConfirm).click();
  // 预期 1：显示「暂无项目」卡、初始化卡隐藏
  await expect(f.page.locator(i_SEL.noProjectCard), "显示「暂无项目」卡、初始化卡隐藏：f.page.locator(t_SEL.noProjectCard)").toBeVisible();
  await expect(f.page.locator(i_SEL.initCard), "显示「暂无项目」卡、初始化卡隐藏：f.page.locator(t_SEL.initCard)").toBeHidden();
  // 预期 2：移出只改注册表——项目数据目录仍在磁盘
  assert.ok(f.environment.fs.exists(i_BOARD_ROOT), '移出列表不能删除项目数据');
  // 输入：关闭面板后再从入口重新打开
  await f.page.locator(i_SEL.projectModalClose).click();
  await f.page.locator(i_SEL.projectManageOpenButton).click();
  // 预期 3：管理面板可再次打开
  await expect(f.page.locator(i_SEL.projectModal), "管理面板可再次打开：f.page.locator(t_SEL.projectModal)").toBeVisible();
});

/** 场景：切换项目隔离列表与新建目标。
 * 输入：【数据】两个独立内存项目（各含自有条目）同时注册；【界面】项目下拉切到第二项目，点
 * 「新建」填标题提交。
 * 预期：切换后只显示第二项目条目（列表隔离）；新建横幅提示目标为第二项目；创建 POST 的
 * project 参数指向第二项目、状态目录落 2 个条目文件；主项目条目不受影响。
 * 单号：REQ-20261021-001。 */
test('SC-REQ-ROBUST-08 切换项目隔离列表与新建目标', async function test_SC_REQ_ROBUST_08_切换项目隔离列表与新建目标(t) {
  // 输入：两个独立内存项目——主项目（条目 001）与第二项目（卷内 scratch 根承接，含自有条目
  //「另一个项目需求」与标准目录骨架），registry 同时注册两个项目；原 Git worktree 承接口径
  // 随 lite 化退役：内存 Git 无工作树语义，第二项目改为独立播种
  const a = i_item(1), other = path.join(i_SCRATCH_ROOT, 'other'), b = i_item(2, { title: '另一个项目需求' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    for (const path of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${other}/agent-team-board/${path}`, { recursive: true });
    fs.mkdirSync(`${other}/agent-team-board/data/requirements/${b.id}`, { recursive: true });
    fs.writeFileSync(`${other}/agent-team-board/data/requirements/${b.id}/README.md`, `# ${b.title}\n\n## 描述\n\n正文`);
    fs.writeFileSync(`${other}/agent-team-board/runtime/status/${b.id}.json`, JSON.stringify(b));
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, other] }));
  } }));
  // 输入：项目下拉切到第二项目
  await f.page.locator(i_SEL.projectSelect).selectOption(other);
  // 预期 1：切换后只显示第二项目条目（列表隔离）
  await expect(i_row(f, b.id), "切换后只显示第二项目条目（列表隔离）：t_row(f, b.id)").toBeVisible();
  await expect(i_row(f, a.id), "切换后只显示第二项目条目（列表隔离）：t_row(f, a.id)").toHaveCount(0);
  // 输入：点「新建」填标题「第二项目新增」提交
  await f.page.locator(i_SEL.newButton).click();
  // 预期 2：新建横幅提示目标为 other 项目
  await expect(f.page.locator(i_SEL.newProjectBanner), "新建横幅提示目标为 other 项目：f.page.locator(t_SEL.newProjectBanner)").toContainText('other');
  await f.page.locator(i_SEL.newTitleInput).fill('第二项目新增');
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 3：提交后弹窗关闭，创建 POST 的 project 参数指向第二项目，状态目录落 2 个条目文件
  await expect(f.page.locator(i_SEL.newModal), "提交后弹窗关闭，创建 POST 的 project 参数指向第二项目，状态目录落 2 个条目文件：f.page.locator(t_SEL.newModal)").toBeHidden();
  const call = f.requests('POST', '/api/new')[0];
  assert.equal(new URLSearchParams(call.query).get('project'), other, '切换项目隔离列表与新建目标');
  assert.equal(f.environment.fs.listDir(`${other}/agent-team-board/runtime/status`).length, 2, '切换项目隔离列表与新建目标');
  // 预期 4：主项目条目不受影响
  assert.equal(i_readItems(f).length, 1, '主项目条目不受影响');
});

/** 场景：前端对「未知接口」错误附加重启指引——常驻服务路由在启动时固化而静态前端实时读盘，
 * 代码更新后旧服务对新接口回 404「未知接口」，页面动作失败提示必须带 atb serve 自愈指引
 * 而非裸报错。输入：【请求】POST /api/new 注入 404「未知接口」载荷；【界面】开新建面板填
 * 标题提交。预期：- toast 含原始错误与「看板服务版本过旧…atb serve…刷新」完整指引
 * - 磁盘零写入（404 不创建条目）。
 * 单号：BUG-20260907-017（来源 serve-stale.test.mjs T4 静态护栏段的行为化迁移）。 */
test('SC-REQ-ROBUST-09 未知接口错误附加重启指引', async function test_SC_REQ_ROBUST_09_未知接口错误附加重启指引(t) {
  const a = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：注入旧服务形态——POST /api/new 回 404「未知接口」
  await f.environment.http.injectFault({ method: 'POST', path: '/api/new', status: 404, body: { error: '未知接口：POST /api/new' }, once: true });
  await f.page.locator(i_SEL.newButton).click();
  await f.page.locator(i_SEL.newTitleInput).fill('旧服务上的创建尝试');
  await f.page.locator(i_SEL.newSubmitButton).click();
  // 预期 1：toast 含原始错误与完整重启指引（apiError 识别「未知接口：」前缀追加指引）
  await expect(f.page.locator(i_SEL.toast), "toast 含原始错误与完整重启指引（apiError 识别「未知接口：」前缀追加指引）：f.page.locator(t_SEL.toast)").toContainText('未知接口：POST /api/new');
  await expect(f.page.locator(i_SEL.toast), "toast 含原始错误与完整重启指引（apiError 识别「未知接口：」前缀追加指引）：f.page.locator(t_SEL.toast)").toContainText('看板服务版本过旧');
  await expect(f.page.locator(i_SEL.toast), "toast 含原始错误与完整重启指引（apiError 识别「未知接口：」前缀追加指引）：f.page.locator(t_SEL.toast)").toContainText('atb serve');
  // 预期 2：404 不创建条目，磁盘零写入
  assert.equal(i_readItems(f).length, 1, '未知接口 404 不得创建条目');
});

