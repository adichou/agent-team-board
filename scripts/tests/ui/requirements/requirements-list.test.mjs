// 需求列表页（Status Board「需求」模块）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：空态与未初始化引导、六档筛选计数（Bug 统一展示）、服务端
// 五种排序与刷新记忆、标题/单号搜索与清除、文档正文命中跳转、搜索空态与失败重试、已完成
// 上限截断与历史定位。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_checkedSort, i_hitsItself, i_pausePageClock, i_lane, i_openBatchMenu, i_openItem, i_pickSort, i_row, i_search, i_searchDocHit, i_drawerTab, i_SEL, i_panelText, i_waitPanelRow } from '../../lib/req-selectors.mjs';

import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openReqBoard, i_readState, i_readItems } from '../../lib/lite-board.mjs';
import { i_boardData, i_item, i_itemDirectory, i_seedHomepageData, i_CONFIG_FILE, i_INITIAL_CONFIG, i_UPDATED_ROOT } from '../../lib/lite-board.mjs';

/** 场景：初始化后的需求列表空态，打开首页直接观察，不隐式生成条目或官网配置。
 * 输入：【数据】已初始化看板的空项目（无任何条目）；【界面】打开首页观察并整页刷新重读。
 * 预期：六档 chips 齐全且计数全 0；列表显示创建引导、详情显示选择提示；全程无业务 POST、轮询
 * 在线标记「实时连接」；刷新重读不隐式生成条目或官网配置。
 * 单号：REQ-20261021-001；REQ-20261021-003（来源 subcutaneous-data-req-20261021-003.test.mjs）。 */
test('SC-REQ-LIST-01 已初始化的空列表', async function test_SC_REQ_LIST_01_已初始化的空列表(t) {
  // 输入：已初始化看板的空项目（标准铺设：registry/runtime config/目录骨架，无任何条目）
  const f = await i_openReqBoard(t, i_boardData());
  // 预期 1：六档 chips 齐全且计数全 0
  await expect(f.page.locator(i_SEL.laneChips), "六档 chips 齐全且计数全 0：f.page.locator(t_SEL.laneChips)").toHaveCount(6);
  await expect(f.page.locator(i_SEL.laneCounts), "六档 chips 齐全且计数全 0：f.page.locator(t_SEL.laneCounts)").toHaveText(['0', '0', '0', '0', '0', '0']);
  // 预期 2：列表显示创建引导，详情显示选择提示
  await expect(f.page.locator(i_SEL.reqList), "列表显示创建引导，详情显示选择提示：f.page.locator(t_SEL.reqList)").toContainText('暂无需求或 Bug');
  await expect(f.page.locator(i_SEL.drawer), "列表显示创建引导，详情显示选择提示：f.page.locator(t_SEL.drawer)").toContainText('选择左侧列表中的条目查看详情');
  // 预期 3：全程无业务 POST；轮询在线标记为「实时连接」
  assert.equal(f.environment.http.requests.filter(r => r.method === 'POST').length, 0, '全程无业务 POST；轮询在线标记为「实时连接」');
  await expect(f.page.locator(i_SEL.pollState), "全程无业务 POST；轮询在线标记为「实时连接」：f.page.locator(t_SEL.pollState)").toHaveAttribute('title', '实时连接：每 2 秒自动刷新');
  assert.deepEqual(i_readItems(f), [], '默认装配不应隐式生成条目');
  assert.equal(f.environment.fs.exists(i_CONFIG_FILE), false, '默认装配不应隐式生成官网配置');
  await f.page.reload();
  await expect(f.page.locator(i_SEL.reqList), "全程无业务 POST；轮询在线标记为「实时连接」：f.page.locator(t_SEL.reqList)").toContainText('暂无需求或 Bug');
  assert.deepEqual(i_readItems(f), [], '再次读取空列表不应产生条目');
  assert.equal(f.environment.fs.exists(i_CONFIG_FILE), false, '刷新不应生成官网配置');
  assert.equal(f.environment.http.requests.filter(r => r.method === 'POST').length, 0, '两次读取都不能隐式写入');
});

/**
 * 场景：需求与 Bug 种子先于扩展回调落盘，页面读取覆盖文档与同一份官网配置。
 * 输入：【文件】需求含 design.md「扩展设计正文」，独立 Bug；扩展回调铺设官网配置及两个 Git 仓库。
 * 【界面】打开需求设计页签，再打开 Bug 说明页签。
 * 预期：扩展回调可读取基础文件；两类条目和覆盖文档通过真实页面可见，重读无写入。
 * 单号：REQ-20261031-004；REQ-20261021-003（来源 subcutaneous-data-req-20261021-003.test.mjs）；
 * REQ-20261021-007（来源 blackbox-rename-req-20261021-007.test.mjs）。
 */
test('SC-REQ-LIST-09 基础种子与扩展播种顺序', async function test_SC_REQ_LIST_09_基础种子与扩展播种顺序(t) {
  // 输入：【文件】需求含 design.md「扩展设计正文」，独立 Bug；扩展回调铺设官网配置及两个 Git 仓库。  【界面】打开需求设计页签，再打开 Bug 说明页签。
  const requirement = i_item(1, { docs: { 'design.md': '# 扩展设计正文' } });
  const bug = i_item(2, { id: 'BUG-20261001-002', type: 'bug' });
  const f = await i_openReqBoard(t, i_boardData({ items: [requirement, bug], seed(fs) {
    assert.ok(liteFs.existsSync(`${i_itemDirectory(requirement)}/README.md`), '扩展播种前需求说明应已存在');
    assert.equal(liteFs.readFileSync(`${i_itemDirectory(requirement)}/design.md`, 'utf8'), '# 扩展设计正文', '扩展播种前覆盖文档应已落盘');
    i_seedHomepageData(fs);
  } }));

  assert.equal(i_readItems(f).length, 2, '基础铺设应保留需求与独立 Bug');
  assert.equal(i_readState(f, requirement.id).title, requirement.title, '状态读取应返回同一份种子');
  assert.match(f.environment.fs.readTextFile(`${i_itemDirectory(bug)}/README.md`), /## 现象/, 'Bug 说明应按 Bug 模板生成');
  assert.equal(f.environment.fs.readTextFile(`${i_itemDirectory(requirement)}/design.md`), '# 扩展设计正文', '设计文档不应被默认模板覆盖');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE)), i_INITIAL_CONFIG, '官网配置应来自扩展播种');
  assert.match(f.environment.fs.readTextFile(`${i_UPDATED_ROOT}/.git/refs/heads/main`), /^[0-9a-f]{40}\n$/, '扩展播种应铺设官网 Git 引用');

  await expect(i_row(f, requirement.id), "SC-REQ-LIST-09 基础种子与扩展播种顺序：t_row(f, requirement.id)").toBeVisible();
  await expect(i_row(f, bug.id), "SC-REQ-LIST-09 基础种子与扩展播种顺序：t_row(f, bug.id)").toBeVisible();
  await i_openItem(f, requirement.id);
  await f.page.locator(i_drawerTab('design.md')).click();
  await expect(f.page.locator(i_SEL.docView), "SC-REQ-LIST-09 基础种子与扩展播种顺序：f.page.locator(t_SEL.docView)").toContainText('扩展设计正文');
  await i_openItem(f, bug.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect(f.page.locator(i_SEL.docView), "SC-REQ-LIST-09 基础种子与扩展播种顺序：f.page.locator(t_SEL.docView)").toContainText('现象');
  await expect(f.page.locator(i_SEL.docView), "SC-REQ-LIST-09 基础种子与扩展播种顺序：f.page.locator(t_SEL.docView)").toContainText(bug.description);

  assert.equal(i_readItems(f).length, 2, '读取页面后条目数应保持不变');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE)), i_INITIAL_CONFIG, '页面读取不得改变官网配置');
  assert.equal(f.environment.http.requests.filter(r => r.method === 'POST').length, 0, '展示种子不应发出写请求');
});

/** 场景：未初始化项目的引导与页面初始化。
 * 输入：【数据】仅存在空项目目录（无看板数据）；【界面】打开首页点「初始化」按钮。
 * 预期：首页显示初始化卡、看板隐藏；初始化后看板可见并在内存文件系统生成 runtime/config.json。
 * 单号：REQ-20261021-001；BUG-20261014-002（来源 init-git-resilience-bug-20261014-002.test.mjs）。 */
test('SC-REQ-LIST-02 未初始化项目可通过页面初始化', async function test_SC_REQ_LIST_02_未初始化项目可通过页面初始化(t) {
  // 输入：仅存在空项目目录（lite 真实项目根），无 agent-team-board 数据（uninitializedBoard 跳过标准铺设）
  const f = await i_openReqBoard(t, i_boardData({ uninitializedBoard: true }));
  // 预期 1：首页显示初始化卡，看板隐藏
  await expect(f.page.locator(i_SEL.initCard), "首页显示初始化卡，看板隐藏：f.page.locator(t_SEL.initCard)").toBeVisible();
  await expect(f.page.locator(i_SEL.board), "首页显示初始化卡，看板隐藏：f.page.locator(t_SEL.board)").toBeHidden();
  // 输入：点击「初始化」按钮
  await f.page.locator(i_SEL.initButton).click();
  // 预期 2：初始化后看板可见，内存文件系统中生成 runtime/config.json
  await expect(f.page.locator(i_SEL.board), "初始化后看板可见，内存文件系统中生成 runtime/config.json：f.page.locator(t_SEL.board)").toBeVisible();
  assert.ok(f.environment.fs.exists(`${i_BOARD_ROOT}/runtime/config.json`), '未初始化项目可通过页面初始化');
});

/** 场景：六档筛选与计数，Bug 与需求统一展示。
 * 输入：【数据】七个条目覆盖全部档位（含一条 Bug 与一条已合入）；【界面】依次切换六个档位看
 * 计数与列表，再打开已完成条目详情。
 * 预期：六档计数正确、每档只显示该档条目（Bug 与需求统一展示）、磁盘条目数不变；提交标记按
 * 状态出现（待接受/已接受/已计划/开发中未上报无徽标，待测试与已完成显示「未提交」）；已完成
 * 详情无「请人工测试」提示。
 * 单号：REQ-20261021-001；BUG-20260908-020（来源 accepted-batch-entry.test.mjs）；
 * REQ-20260906-013（来源 confirm-lane.test.mjs）；BUG-20260907-016（来源 req-filter-removed.test.mjs）；
 * REQ-20261031-004（来源 app-controls-completion.mjs#itemVisibilityRulesRetainStatusAndTypeMeaning）。 */
test('SC-REQ-LIST-03 六档状态与 Bug 统一展示', async function test_SC_REQ_LIST_03_六档状态与_Bug_统一展示(t) {
  // 输入：七个条目覆盖全部档位——待接受（含一条 BUG-20261001-007）、已接受、已计划、开发中
  //（in-progress 未认领）、已合入（status merged，REQ-20261215-003 起为独立状态）、已完成各一条
  const items = [i_item(1), i_item(2, { status: 'accepted' }), i_item(3, { status: 'planned' }),
    i_item(4, { status: 'in-progress', owner: 'codex' }),
    i_item(5, { status: 'merged', agentCompletedAt: '2026-10-07T10:00:00.000Z' }),
    i_item(6, { status: 'done' }), i_item(7, { id: 'BUG-20261001-007', type: 'bug' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  // 预期 1：六档计数 [2,1,1,1,1,1]
  await expect(f.page.locator(i_SEL.laneCounts), "六档计数 [2,1,1,1,1,1]：f.page.locator(t_SEL.laneCounts)").toHaveText(['2', '1', '1', '1', '1', '1']);
  // 输入：依次切换六个档位，收集每档列表行的条目 id
  for (const [key, ids] of [['submitted', [items[0].id, items[6].id]], ['accepted', [items[1].id]],
    ['planned', [items[2].id]], ['developing', [items[3].id]], ['merged', [items[4].id]], ['done', [items[5].id]]]) {
    await i_lane(f, key);
    // 预期 2：每档只显示该档条目
    assert.deepEqual((await f.page.locator(i_SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id))).sort(), ids.sort(), '每档只显示该档条目');
  }
  // 预期 3：磁盘条目共 7 条不变
  assert.equal(i_readItems(f).length, 7, '磁盘条目共 7 条不变');
  // 预期 4：提交标记按状态出现——待接受/已接受/已计划行无提交徽标（含 Bug 行），
  // 开发中未上报行同样无徽标；待测试（已上报）与已完成行显示「未提交」徽标（无 Git 提交时的真实状态）
  await i_lane(f, 'submitted');
  await expect(i_row(f, items[0].id).locator('.commit-badge'), "提交标记按状态出现——待接受/已接受/已计划行无提交徽标（含 Bug 行），：t_row(f, items[0].id).locator('.commit-badge')").toHaveCount(0);
  await expect(i_row(f, items[6].id).locator('.commit-badge'), "提交标记按状态出现——待接受/已接受/已计划行无提交徽标（含 Bug 行），：t_row(f, items[6].id).locator('.commit-badge')").toHaveCount(0);
  await i_lane(f, 'accepted');
  await expect(i_row(f, items[1].id).locator('.commit-badge'), "提交标记按状态出现——待接受/已接受/已计划行无提交徽标（含 Bug 行），：t_row(f, items[1].id).locator('.commit-badge')").toHaveCount(0);
  await i_lane(f, 'planned');
  await expect(i_row(f, items[2].id).locator('.commit-badge'), "提交标记按状态出现——待接受/已接受/已计划行无提交徽标（含 Bug 行），：t_row(f, items[2].id).locator('.commit-badge')").toHaveCount(0);
  await i_lane(f, 'developing');
  await expect(i_row(f, items[3].id).locator('.commit-badge'), "提交标记按状态出现——待接受/已接受/已计划行无提交徽标（含 Bug 行），：t_row(f, items[3].id).locator('.commit-badge')").toHaveCount(0);
  await i_lane(f, 'merged');
  await expect(i_row(f, items[4].id).locator('.commit-badge'), "提交标记按状态出现——待接受/已接受/已计划行无提交徽标（含 Bug 行），：t_row(f, items[4].id).locator('.commit-badge')").toHaveText('未提交');
  await i_lane(f, 'done');
  await expect(i_row(f, items[5].id).locator('.commit-badge'), "提交标记按状态出现——待接受/已接受/已计划行无提交徽标（含 Bug 行），：t_row(f, items[5].id).locator('.commit-badge')").toHaveText('未提交');
  // 预期 5：待测试提示只挂非完成态——已完成详情无「请人工测试」（待测试档正向断言见 ASSOC-01）
  await i_openItem(f, items[5].id);
  await expect(f.page.locator(i_SEL.drawer), "待测试提示只挂非完成态——已完成详情无「请人工测试」（待测试档正向断言见 ASSOC-01）：f.page.locator(t_SEL.drawer)").not.toContainText('请人工测试');
});

/** 场景：服务端五种排序与刷新记忆。
 * 输入：【数据】三个创建/更新时间交错的条目；【界面】排序菜单依次选五种排序，reload 页面。
 * 预期：每种排序的列表顺序与期望一致、排序请求带 sort 参数；刷新后排序选择保持。
 * 单号：REQ-20261021-001；REQ-20260908-002（来源 list-sort.test.mjs）；REQ-20260910-016（来源
 * sort-locate-group-20260910-016.test.mjs）。 */
test('SC-REQ-LIST-04 排序与浏览器刷新记忆', async function test_SC_REQ_LIST_04_排序与浏览器刷新记忆(t) {
  // 输入：三个待接受条目，创建/更新时间刻意交错（a 更新最晚但创建最早，c 创建最晚），保证五种排序的期望顺序互不相同
  const a = i_item(1, { createdAt: '2026-10-01T01:00:00Z', updatedAt: '2026-10-03T01:00:00Z' });
  const b = i_item(2, { createdAt: '2026-10-02T01:00:00Z', updatedAt: '2026-10-01T01:00:00Z' });
  const c = i_item(3, { createdAt: '2026-10-03T01:00:00Z', updatedAt: '2026-10-02T01:00:00Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b, c] }));
  // 输入：依次在排序菜单中选 updated-desc/updated-asc/created-desc/created-asc/id-asc
  //（REQ-20261124-001：排序入口从副标题行的下拉改为筛选栏底部的图标按钮 + 选项菜单，行为不变）
  for (const [sort, expected] of [['updated-desc', [a.id, c.id, b.id]], ['updated-asc', [b.id, c.id, a.id]],
    ['created-desc', [c.id, b.id, a.id]], ['created-asc', [a.id, b.id, c.id]], ['id-asc', [a.id, b.id, c.id]]]) {
    await i_pickSort(f, sort);
    // 预期 1：每种排序的列表顺序与期望一致
    await expect.poll(() => f.page.locator(i_SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id)), { message: "每种排序的列表顺序与期望一致：() => f.page.locator(t_SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id))" }).toEqual(expected);
  }
  // 预期 2：排序请求带 sort 参数
  await expect.poll(() => f.requests('GET', '/api/board').some(r => new URLSearchParams(r.query).get('sort') === 'id-asc'), { message: "排序请求带 sort 参数：() => f.requests('GET', '/api/board').some(r => new URLSearchParams(r.query).get('sort') === 'id-asc')" }).toBe(true);
  // 输入：reload 页面
  await f.page.reload();
  // 预期 3：刷新后排序选择保持 id-asc（排序菜单里的选中项）
  assert.equal(await i_checkedSort(f), 'id-asc', '刷新后排序选择保持 id-asc');
});

/** 场景：标题、单号搜索命中进右侧结果面板（关键词与范围回显），列表不再就地收窄；清除恢复全量并关面板。
 * 单号：REQ-20261021-001；REQ-20260910-009（来源 search-module-20260910-009.test.mjs）；
 * REQ-20261031-004（来源 application-composition.mjs#searchUsesRealDomainAndCurrentInput）；
 * REQ-20261207-002（命中改在 #searchPanel 面板展示，列表不再随搜索收窄）。
 * 输入：【数据】标题含关键词与不含关键词的两个条目；【界面】按带空白的标题词、标题词与完整
 * 单号分别回车搜索，点「清空搜索」。
 * 预期：恰一次搜索请求、关键词归一（去首尾空白）且绑定当前项目；命中进面板并回显关键词与模块
 * 范围；列表保持全量不收窄；清除后关面板、输入框清空、状态不变。 */
test('SC-REQ-LIST-05 搜索标题和编号并清除', async function test_SC_REQ_LIST_05_搜索标题和编号并清除(t) {
  // 输入：两个待接受条目「支持星际检索」「本地文件管理」
  const a = i_item(1, { title: '支持星际检索' }), b = i_item(2, { title: '本地文件管理' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  // 页面时钟暂停：输入后的 250 毫秒自动搜索不会到期，下面的「恰一次搜索请求」不依赖回车按下的快慢
  await i_pausePageClock(t, f);
  // 输入：先按带首尾空白的标题词「␣␣星际␣␣」搜索回车（真实搜索域与当前原始输入）
  await i_search(f, '  星际  ');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：恰一次搜索请求，关键词归一（去首尾空白）且绑定当前项目；命中进面板，列表保持全量两行
  //（面板缺失时先由 assert 判定红灯，REQ-20261207-002；列表收窄断言在其后）
  const panelText05 = await i_panelText(f);
  assert.ok(panelText05.includes('「星际」'), `搜索后结果面板应打开并回显关键词（实得：${panelText05.slice(0, 120)}）`);
  await expect(i_row(f, a.id), "恰一次搜索请求，关键词归一（去首尾空白）且绑定当前项目：t_row(f, a.id)").toBeVisible();
  await expect(f.page.locator(i_SEL.reqRows), "列表不随搜索收窄（保持全量两行）：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
  const searches = f.requests('GET', '/api/search');
  assert.equal(searches.length, 1, '搜索标题和编号并清除');
  const params = new URLSearchParams(searches[0].query);
  assert.equal(params.get('q'), '星际', '搜索标题和编号并清除');
  assert.equal(params.get('project'), i_PROJECT_ROOT, '搜索标题和编号并清除');
  // 输入：分别按标题词「星际」与完整单号搜索回车
  for (const query of ['星际', a.id]) {
    await i_search(f, query);
    await f.page.locator(i_SEL.searchInput).press('Enter');
    // 预期 2：每次面板可见且回显关键词与模块范围；命中的甲在面板，未命中的乙不在
    const hitIds = () => f.page.locator('#searchPanel .hit-row.item').evaluateAll(nodes => nodes.map(n => n.dataset.hitId));
    await expect(f.page.locator(i_SEL.searchPanel), "搜索结果面板可见：f.page.locator(t_SEL.searchPanel)").toBeVisible();
    await expect(f.page.locator(i_SEL.searchPanel), "面板回显关键词与模块范围：f.page.locator(t_SEL.searchPanel)").toContainText(`「${query}」`);
    await expect(f.page.locator(i_SEL.searchPanel), "面板回显关键词与模块范围：f.page.locator(t_SEL.searchPanel)").toContainText('需求');
    await expect.poll(hitIds, { message: "命中只含目标条目甲：() => hitIds()" }).toEqual([a.id]);
    await expect(f.page.locator(i_SEL.reqRows), "列表不随搜索收窄（保持全量两行）：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
  }
  // 输入：点「清空搜索」
  await f.page.locator(i_SEL.searchClear).click();
  // 预期 3：清除后关面板、输入框清空、列表保持全量、条目状态不变
  await expect(f.page.locator(i_SEL.searchPanel), "清除后结果面板应关闭：f.page.locator(t_SEL.searchPanel)").toBeHidden();
  await expect(f.page.locator(i_SEL.searchInput), "清除后输入框清空：f.page.locator(t_SEL.searchInput)").toHaveValue('');
  await expect(f.page.locator(i_SEL.reqRows), "清除后列表保持全量 2 行：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
  assert.equal(i_readState(f, a.id).status, 'submitted', '搜索标题和编号并清除');
});

/** 场景：文档正文搜索命中进面板，点击命中打开对应说明。
 * 输入：【数据】标题不含关键词、描述正文含独特词的条目；【界面】搜该词回车，点面板中的文档
 * 命中行。
 * 预期：搜索返回文档级命中（面板文档命中行可见）；点击后详情打开该条目并显示含关键词的说明
 * 正文，面板保持打开。
 * 单号：REQ-20261021-001；REQ-20261207-002（文档命中行移入结果面板）。 */
test('SC-REQ-LIST-06 文档命中可打开对应说明', async function test_SC_REQ_LIST_06_文档命中可打开对应说明(t) {
  // 输入：一个条目 REQ-20261001-001，标题不含关键词，描述正文含独特词「量子桥接」（描述会写入 README.md 正文）
  const a = i_item(1, { description: '说明包含量子桥接关键字。' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：搜索「量子桥接」回车
  await i_search(f, '量子桥接');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：搜索返回文档级命中（面板文档命中行 data-hit-doc=README.md 可见）
  const docRowCount = await i_waitPanelRow(f, i_searchDocHit(a.id));
  assert.ok(docRowCount > 0, `搜索应返回文档级命中（面板文档命中行 data-hit-doc=README.md，实得 ${docRowCount} 行）`);
  const hit = f.page.locator(i_searchDocHit(a.id)).first();
  // 输入：在文档命中行上点击
  await hit.click();
  // 预期 2：详情打开该条目并显示含关键词的说明正文，面板保持打开
  await expect(f.page.locator(i_SEL.docView), "详情打开该条目并显示含关键词的说明正文：f.page.locator(t_SEL.docView)").toContainText('量子桥接');
  await expect(f.page.locator(i_SEL.searchPanel), "点击命中后面板保持打开：f.page.locator(t_SEL.searchPanel)").toBeVisible();
});

/** 场景：无结果搜索与失败重试（空态与错误都在结果面板内呈现）。
 * 输入：【数据】一个条目；【接口】搜索 GET 注入一次性 503 故障；【界面】搜不存在的关键词回车
 * （空态），再搜「需求」触发失败后点面板内重试。
 * 预期：空结果在面板内有明确反馈；失败不伪装成空结果、错误文案在面板内可见；重试恢复且关键词
 * 保留。
 * 单号：REQ-20261021-001；REQ-20261207-002（空态/失败/重试从反馈条移入面板）。 */
test('SC-REQ-LIST-07 搜索空态与失败重试', async function test_SC_REQ_LIST_07_搜索空态与失败重试(t) {
  // 输入：一个待接受条目 REQ-20261001-001，搜索不存在的独特关键词（空态）
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1)] }));
  // 页面时钟暂停：自动搜索不会到期，下面的一次性 503 故障一定落在回车那次请求上（被自动搜索抢先消费则错误文案不出现）
  await i_pausePageClock(t, f);
  await i_search(f, '不存在的独特关键词');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：空结果在面板内有明确反馈（面板缺失时先由 assert 判定红灯）
  const panelText07 = await i_panelText(f);
  assert.ok(/没有|无.*命中|未找到/.test(panelText07), `空结果应在面板内有明确反馈（实得：${panelText07.slice(0, 120)}）`);
  // 输入：注入一次性故障（搜索 GET 返回 503）后搜索「需求」
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', status: 503, body: { error: '搜索服务暂不可用' }, once: true });
  await i_search(f, '需求');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 2：失败不伪装成空结果，错误文案在面板内可见
  await expect(f.page.locator(i_SEL.searchPanel), "失败不伪装成空结果，错误文案在面板内可见：f.page.locator(t_SEL.searchPanel)").toContainText('搜索服务暂不可用');
  // 输入：点面板内重试按钮
  await f.page.locator(i_SEL.searchRetry).click();
  // 预期 3：重试恢复且关键词保留
  await expect(f.page.locator(i_SEL.searchPanel), "重试恢复且关键词保留：f.page.locator(t_SEL.searchPanel)").not.toContainText('搜索服务暂不可用');
  await expect(f.page.locator(i_SEL.searchInput), "重试恢复且关键词保留：f.page.locator(t_SEL.searchInput)").toHaveValue('需求');
});

/** 场景：已完成列表默认上限与历史搜索。
 * 输入：【数据】101 条已完成条目（最早一条必然在 100 条之外）；【界面】切已完成档看列表，再
 * 搜最早一条的标题。
 * 预期：列表恰 100 行且提示条数为 100（截断说明）；搜索可命中列表上限之外的历史条目（面板
 * 展示，列表不收窄仍为 100 行）。
 * 单号：REQ-20261021-001；REQ-20260908-002（来源 list-sort.test.mjs）。 */
test('SC-REQ-LIST-08 已完成上限和历史定位', async function test_SC_REQ_LIST_08_已完成上限和历史定位(t) {
  // 输入：101 条已完成条目「归档需求001…101」，更新时间自 2026-10-01T00:00 起每分钟递增
  //（最早一条 = 归档需求001，必然被截断在 100 条之外）
  const items = Array.from({ length: 101 }, (_, n) => i_item(n + 1, { status: 'done', title: `归档需求${String(n + 1).padStart(3, '0')}`, updatedAt: new Date(Date.UTC(2026, 9, 1, 0, n)).toISOString() }));
  const f = await i_openReqBoard(t, i_boardData({ items }));
  // 输入：切「已完成」档
  await i_lane(f, 'done');
  // 预期 1：列表恰 100 行且提示条数为 100（截断说明）
  await expect(f.page.locator(i_SEL.reqRows), "列表恰 100 行且提示条数为 100（截断说明）：f.page.locator(t_SEL.reqRows)").toHaveCount(100);
  await expect(f.page.locator(i_SEL.reqCount), "列表恰 100 行且提示条数为 100（截断说明）：f.page.locator(t_SEL.reqCount)").toContainText('100');
  // 输入：搜索最早一条的独特标题
  await i_search(f, '归档需求001');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 2：搜索可命中列表上限之外的历史条目（REQ-20261207-002：命中在结果面板展示，列表不收窄仍为 100 行）
  const hitRow08 = await i_waitPanelRow(f, '#searchPanel .hit-row.item[data-hit-id="' + items[0].id + '"]');
  assert.ok(hitRow08 > 0, `面板应命中列表上限之外的历史条目（实得 ${hitRow08} 行）`);
  await expect(f.page.locator(i_SEL.reqRows), "列表保持 100 行上限不随搜索变化").toHaveCount(100);
});

/** 场景：列表行不渲染与档位/单号重复的状态与类型徽章，操作按钮图标化并与单号同排。
 * 输入：【数据】五档条目各一（含待测试与已完成）；【界面】各档看列表行操作区与徽章，打开详情
 * 看头部。
 * 预期：待接受行操作图标化（四个 icon-act 图标按钮，动作语义由 aria-label 承载）且与单号同排；
 * 六档列表行与详情头部均无状态/类型徽章。
 * 单号：BUG-20260907-010（来源 card-flag-dedup.test.mjs）；BUG-20260908-024（来源
 * planned-chip-dedup.test.mjs）；BUG-20260908-004（来源 type-chip-removed.test.mjs）；
 * BUG-20260910-007（来源 bug-row-acts-icon-20260910-007.test.mjs）。 */
test('SC-REQ-VISUAL-01 行徽章去重与图标操作', async function test_SC_REQ_VISUAL_01_行徽章去重与图标操作(t) {
  // 输入：五档条目各一——待接受 / 已接受 / 已计划 / 待测试（in-progress + agentCompletedAt）/ 已完成
  const items = [i_item(1), i_item(2, { status: 'accepted' }), i_item(3, { status: 'planned' }),
    i_item(4, { status: 'in-progress', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z' }),
    i_item(5, { status: 'done' })];
  const f = await i_openReqBoard(t, i_boardData({ items }));
  // 预期 1：待接受行操作图标化——复制/接受/编辑/删除四个 icon-act 图标按钮，动作语义由 aria-label 承载
  const rowA = i_row(f, items[0].id);
  await expect(rowA.locator('.row-acts .btn.icon-act'), "待接受行操作图标化——复制/接受/编辑/删除四个 icon-act 图标按钮，动作语义由 aria-label 承载：rowA.locator('.row-acts .btn.icon-act')").toHaveCount(4);
  await expect(rowA.locator('[data-accept-id]'), "待接受行操作图标化——复制/接受/编辑/删除四个 icon-act 图标按钮，动作语义由 aria-label 承载：rowA.locator('[data-accept-id]')").toHaveAttribute('aria-label', `接受 ${items[0].id}`);
  await expect(rowA.locator('[data-rename-id]'), "待接受行操作图标化——复制/接受/编辑/删除四个 icon-act 图标按钮，动作语义由 aria-label 承载：rowA.locator('[data-rename-id]')").toHaveAttribute('aria-label', `编辑 ${items[0].id} 标题与描述`);
  // 预期 2：操作按钮与单号同一行（card-top 内同排，y 坐标一致）
  const cidBox = await rowA.locator('.cid').boundingBox();
  const actBox = await rowA.locator('.row-acts .icon-act').first().boundingBox();
  assert.ok(Math.abs(cidBox.y - actBox.y) < 8, `操作按钮应与单号同排：y ${cidBox.y} vs ${actBox.y}`);
  // 预期 3：六档任意档位的列表行均无状态/类型徽章（单号前缀已区分类型、档位自身已表达状态）
  for (const key of ['submitted', 'accepted', 'planned', 'developing', 'merged', 'done']) {
    await i_lane(f, key);
    await expect(f.page.locator('#reqList .req-row .chip'), "六档任意档位的列表行均无状态/类型徽章（单号前缀已区分类型、档位自身已表达状态）：f.page.locator('#reqList .req-row .chip')").toHaveCount(0, { message: `档位 ${key} 行内不得有 chip 徽章` });
  }
  // 预期 4：详情抽屉头部同样无类型徽章
  await i_lane(f, 'submitted');
  await i_openItem(f, items[0].id);
  await expect(f.page.locator('#drawer .chip'), "详情抽屉头部同样无类型徽章：f.page.locator('#drawer .chip')").toHaveCount(0);
});

/** 场景：全选/全不选为内联 SVG 图标菜单项（批量操作二级菜单内，保留 aria-label 与悬浮说明），
 * 点选执行后菜单收起、触发按钮角标显示勾选数，筛选栏无平铺按钮组、勾选零跳变。
 * 单号：REQ-20260910-026（来源 caption-toolbar-icons-20260910-026.test.mjs）；BUG-20260910-019
 * （来源 bug-select-icon-svg-20260910-019.test.mjs）；REQ-20260910-008（来源
 * caption-toolbar-20260910-008.test.mjs）；BUG-20260909-009（来源 caption-two-row-20260909-009.test.mjs）；
 * BUG-20261206-001（修订：平铺图标按钮收敛进批量操作二级菜单）。
 * 输入：【数据】三个待接受条目；【界面】展开批量操作菜单看全选 / 全不选菜单项并点选执行。
 * 预期：两个菜单项内容为内联 SVG（16 viewBox、无 ☑/☐ 字形、aria-label 承载语义、全不选初始
 * 禁用）；点选执行后菜单收起、触发按钮角标显示勾选数；筛选栏无平铺按钮组、勾选零跳变。 */
test('SC-REQ-VISUAL-02 全选图标与工具栏单行布局', async function test_SC_REQ_VISUAL_02_全选图标与工具栏单行布局(t) {
  // 输入：三个待接受条目
  const items = [i_item(1), i_item(2), i_item(3)], f = await i_openReqBoard(t, i_boardData({ items }));
  // BUG-20261206-001 修订：全选 / 全不选不再是筛选栏平铺图标按钮，改为「批量操作」二级菜单的
  // 菜单项（保留原 id 与 aria-label）——图标口径断言移到展开后的菜单内；
  // 修订前断言的 #captionActions / #reqCaption 工具栏已随 REQ-20261204-006 迁移移除（此前为遗留红灯）。
  const selectAll = f.page.locator(i_SEL.selectAllButton), selectNone = f.page.locator(i_SEL.selectNoneButton);
  // 输入：展开批量操作菜单
  await i_openBatchMenu(f);
  // 预期 1：两个菜单项内容为内联 SVG（带勾方框 / 空方框），不再使用 ☑/☐ 字形，语义由 aria-label 承载
  await expect(selectAll.locator('svg'), "两菜单项内容为内联 SVG（带勾方框 / 空方框），不再使用 ☑/☐ 字形，语义由 aria-label 承载：selectAll.locator('svg')").toHaveCount(1);
  await expect(selectNone.locator('svg'), "两菜单项内容为内联 SVG（带勾方框 / 空方框），不再使用 ☑/☐ 字形，语义由 aria-label 承载：selectNone.locator('svg')").toHaveCount(1);
  await expect(selectAll, "两菜单项内容为内联 SVG（带勾方框 / 空方框），不再使用 ☑/☐ 字形，语义由 aria-label 承载：selectAll").toHaveAttribute('aria-label', '全选');
  await expect(selectNone, "两菜单项内容为内联 SVG（带勾方框 / 空方框），不再使用 ☑/☐ 字形，语义由 aria-label 承载：selectNone").toHaveAttribute('aria-label', '全不选');
  await expect(selectNone, "两菜单项内容为内联 SVG（带勾方框 / 空方框），不再使用 ☑/☐ 字形，语义由 aria-label 承载：selectNone").toBeDisabled();
  const allText = await selectAll.textContent();
  assert.equal(allText.includes('☑') || allText.includes('☐'), false, '不得再使用投票框字形');
  // 预期 2：SVG 口径——viewBox 16、fill=none、stroke=currentColor，勾形 polyline 仅全选独有
  const allSvg = await selectAll.locator('svg').evaluate(el => ({
    viewBox: el.getAttribute('viewBox'), fill: el.getAttribute('fill'), stroke: el.getAttribute('stroke'),
    hidden: el.getAttribute('aria-hidden'), polyline: el.querySelectorAll('polyline').length,
  }));
  assert.deepEqual(allSvg, { viewBox: '0 0 16 16', fill: 'none', stroke: 'currentColor', hidden: 'true', polyline: 1 }, '全选图标口径在菜单项内保持');
  assert.equal(await selectNone.locator('svg').evaluate(el => el.querySelectorAll('polyline').length), 0, '全不选图标不得带勾形 polyline');
  // 预期 3：菜单项保留原悬浮说明（title 沿用原文案，图标化后语义双通道承载）
  await expect(selectAll, "菜单项保留原悬浮说明：selectAll").toHaveAttribute('title', '全选：仅勾选当前筛选档内可见的可操作条目（待接受 / 已接受 / 已计划；叠搜索范围）');
  // 预期 4：勾选后菜单收起（点选即执行）不产生固定第二行——筛选栏仍是纵排图标，无平铺按钮组
  await f.page.locator(i_SEL.selectAllButton).click();
  await expect(f.page.locator(i_SEL.batchMenu), "点选后菜单应收起：f.page.locator(t_SEL.batchMenu)").toBeHidden();
  await expect(f.page.locator(i_SEL.batchCountBadge), "全选后触发按钮角标显示勾选数：f.page.locator(t_SEL.batchCountBadge)").toHaveText('3');
});

/** 场景：图标盒尺寸边界——全选/全不选按钮 26×24 定宽等高盒、内联 SVG 渲染 13×13（不随字体
 * 漂移）；行内操作图标保持 13px 字形与 26px 盒宽（工具栏图标调整不外溢到卡片操作区）；
 * 工具栏布局口径随批量操作收敛为二级菜单调整（BUG-20261206-001）：筛选栏操作区图标按钮与排序按钮
 * 同款图标盒；全选 / 全不选为菜单内菜单项（图标口径见 SC-REQ-VISUAL-02）。
 * 单号：REQ-20261031-004（修订）；BUG-20260910-017（行内图标口径）；BUG-20261206-001（修订）。
 * 输入：【数据】三个待接受条目（行内操作图标出现在待接受行）；【界面】看批量操作触发按钮与
 * 行内操作图标尺寸，展开菜单看全选 / 全不选归属。
 * 预期：触发按钮约 44×40 图标盒且为内联 SVG 图标按钮；行内图标字号 13px、盒宽约 26px（不外溢）；
 * 全选 / 全不选在菜单内可见，平铺批量动作组 #selGroup 不存在。 */
test('SC-REQ-VISUAL-06 图标盒尺寸边界与布局口径', async function test_SC_REQ_VISUAL_06_图标盒尺寸边界与布局口径(t) {
  // 输入：三个待接受条目（行内操作图标出现在待接受行）
  const items = [i_item(1), i_item(2), i_item(3)], f = await i_openReqBoard(t, i_boardData({ items }));
  // 预期 1：「批量操作」触发按钮渲染为与排序按钮同款的约 44×40 图标盒、内联 SVG 图标（允许亚像素舍入）
  const toggle = f.page.locator(i_SEL.batchMenuToggle);
  const toggleBox = await toggle.boundingBox();
  assert.ok(Math.abs(toggleBox.width - 44) <= 2 && Math.abs(toggleBox.height - 40) <= 2, `批量操作触发按钮应约 44×40 图标盒：${toggleBox.width}×${toggleBox.height}`);
  assert.equal(await toggle.locator('svg').count(), 1, '批量操作触发按钮应为内联 SVG 图标按钮（无文字）');
  // 预期 2：行内操作图标字形仍 13px、盒宽约 26px（不外溢）
  const actIcon = i_row(f, items[0].id).locator('.row-acts .btn.icon-act').first();
  assert.equal(await actIcon.evaluate(el => getComputedStyle(el).fontSize), '13px', '行内操作图标字号 13px 不变');
  const actBox = await actIcon.boundingBox();
  assert.ok(Math.abs(actBox.width - 26) <= 1, `行内操作图标盒宽应约 26px：${actBox.width}`);
  // 预期 3：全选 / 全不选归属批量菜单——菜单展开后在菜单内可见，不再有筛选栏平铺按钮组
  await i_openBatchMenu(f);
  const menu = f.page.locator(i_SEL.batchMenu);
  for (const [name, sel] of [['全选', i_SEL.selectAllButton], ['全不选', i_SEL.selectNoneButton]]) {
    await expect(f.page.locator(sel), `${name}应为批量菜单内的菜单项`).toBeVisible();
    await expect(f.page.locator(sel), `${name}应为批量菜单内的菜单项`).toHaveCount(1);
  }
  assert.equal(await f.page.locator('#selGroup').count(), 0, '平铺批量动作组 #selGroup 不应再存在');
});

/** 场景：排序入口与搜索入口分处筛选栏底部和窗口左下角，两者不重叠；窄视口（502px）下都完整可见、可点。
 * 原场景「排序下拉与搜索框同排等高、窄视口不堆叠」随 REQ-20261124-001 取消：排序不再是副标题行里的下拉、
 * 搜索也不再与它同排，替代验证为两个新入口互不遮挡、窄视口下仍可用。
 * 单号：REQ-20261124-001（修订）；REQ-20260910-025（来源 sort-search-align-20260910-025.test.mjs）；
 * BUG-20260910-018（来源 bug-sort-search-flat-20260910-018.test.mjs）；BUG-20260911-001（来源
 * bug-sort-search-flat-recurrence-20260911-001.test.mjs）。
 * 输入：【界面】已初始化看板依次用 1440px 与 502px 视口观察排序与搜索两个入口。
 * 预期：两个入口都完整落在视口内、互不重叠、中心点可点到自己（没有被遮挡或裁切）。 */
test('SC-REQ-VISUAL-03 排序搜索分置不重叠', async function test_SC_REQ_VISUAL_03_排序搜索分置不重叠(t) {
  // 输入：已初始化看板（排序入口在筛选栏底部，搜索入口在窗口左下角），依次用 1440px 与 502px 视口观察
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1)] }));
  const sort = f.page.locator(i_SEL.sortToggle), search = f.page.locator(i_SEL.searchToggle);
  assert.equal(await sort.count(), 1, '筛选栏底部应有排序图标按钮');
  for (const [width, height] of [[1440, 1000], [502, 900]]) {
    await f.page.setViewportSize({ width, height });
    // 预期 1：两个入口都完整落在视口内
    const sortBox = await sort.boundingBox(), searchBox = await search.boundingBox();
    for (const [name, box] of [['排序', sortBox], ['搜索', searchBox]]) {
      assert.ok(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= height,
        `${width}px 视口下${name}入口应完整可见（实得 ${JSON.stringify(box)}）`);
    }
    // 预期 2：两个入口不重叠
    const apart = sortBox.x + sortBox.width <= searchBox.x || searchBox.x + searchBox.width <= sortBox.x
      || sortBox.y + sortBox.height <= searchBox.y || searchBox.y + searchBox.height <= sortBox.y;
    assert.equal(apart, true, `${width}px 视口下排序入口与搜索入口不应重叠（排序 ${JSON.stringify(sortBox)}，搜索 ${JSON.stringify(searchBox)}）`);
    // 预期 3：两个入口的中心点都能点到自己（没有被遮挡或裁切）
    assert.equal(await i_hitsItself(sort), true, `${width}px 视口下排序入口应可点`);
    assert.equal(await i_hitsItself(search), true, `${width}px 视口下搜索入口应可点`);
  }
});

/**
 * 场景：模块搜索 250ms 防抖——249ms 不发请求、到点恰一次；Enter 立即执行并取消待发防抖不重复。
 * 输入：【界面】假时钟控制下输入关键词不回车推进 249/1ms；再输入新词回车后推进 400ms。
 * 预期：防抖窗口内零搜索请求；到点恰一次；Enter 立即出结果且后续无重复请求。
 * 单号：REQ-20261031-004（来源 app-controls-completion.mjs#searchSchedulingUsesDelayAndEnterCancelsIt、app-residual-completion.mjs#searchDebounceDefaultIsOwnedByAction）。
 */
test('SC-REQ-LIST-10 搜索防抖与Enter立即执行', async function test_SC_REQ_LIST_10_搜索防抖与Enter立即执行(t) {
  const a = i_item(1, { title: '防抖甲' }), b = i_item(2, { title: '防抖乙' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  // 页面时钟冻结：假时钟默认随真实时间推进，fill 往返耗时会先消耗防抖窗，使 fastForward(249) 实际越过
  // 250ms 合法触发；冻结后窗口才是纯 249ms。暂停时刻须晚于安装时刻——同一时刻在负载下会报
  // Cannot fast-forward to the past（install 到 pauseAt 之间时钟已随真实时间走过）
  await i_pausePageClock(t, f);
  const reads0 = f.requests('GET', '/api/search').length;
  // 输入：输入关键词不回车，推进 249ms
  await i_search(f, '防抖甲');
  await f.page.clock.fastForward(249);
  assert.equal(f.requests('GET', '/api/search').length, reads0, '防抖窗口（249ms）内不得发出搜索');
  // 输入：推进到 250ms
  await f.page.clock.fastForward(1);
  // 预期 1：到点恰一次搜索并命中
  await expect.poll(() => f.requests('GET', '/api/search').length, { message: "到点恰一次搜索并命中：() => f.requests('GET', '/api/search').length" }).toBe(reads0 + 1);
  await expect(i_row(f, a.id), "到点恰一次搜索并命中：t_row(f, a.id)").toBeVisible();
  // 输入：换新词直接回车（Enter 立即执行），随后推进 400ms
  await i_search(f, '防抖乙');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  await expect.poll(() => f.requests('GET', '/api/search').length, { message: "到点恰一次搜索并命中：() => f.requests('GET', '/api/search').length" }).toBe(reads0 + 2);
  await expect(i_row(f, b.id), "到点恰一次搜索并命中：t_row(f, b.id)").toBeVisible();
  await f.page.clock.fastForward(400);
  // 预期 2：Enter 已取消待发防抖，不重复搜索
  assert.equal(f.requests('GET', '/api/search').length, reads0 + 2, 'Enter 后不得再触发防抖重复搜索');
});

/**
 * 场景：档位浏览态进快照——切换档位后整页刷新回到同一档位（含行内容）。
 * 输入：【文件】待接受与已接受条目各一。【界面】切「已接受」档后 reload。
 * 预期：刷新后仍停在同一档位的选择器状态与行内容。
 * 单号：REQ-20261031-004（来源 app-residual-completion.mjs#filterChangeOwnsRenderAndSnapshot 档位段）。
 */
test('SC-REQ-LIST-11 档位刷新恢复', async function test_SC_REQ_LIST_11_档位刷新恢复(t) {
  const a = i_item(1), b = i_item(2, { status: 'accepted' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  await i_lane(f, 'accepted');
  await expect(i_row(f, b.id), "SC-REQ-LIST-11 档位刷新恢复：t_row(f, b.id)").toBeVisible();
  // 输入：整页刷新
  await f.page.reload();
  // 预期：档位选择与行内容恢复
  await expect(f.page.locator(i_SEL.laneChipOf('accepted')), "档位选择与行内容恢复：f.page.locator(t_SEL.laneChipOf('accepted'))").toHaveClass(/active/);
  await expect(i_row(f, b.id), "档位选择与行内容恢复：t_row(f, b.id)").toBeVisible();
  await expect(i_row(f, a.id), "档位选择与行内容恢复：t_row(f, a.id)").toHaveCount(0);
});

/**
 * 场景：排序稳定性——同秒更新回退单号升序；
 * 切换排序后重新应用更新时间排序仍保持稳定。
 * 输入：【文件】两条同秒更新的条目（单号序与时间序交错）。【界面】切最新更新排序；
 * 再切创建时间降序，最后切回更新时间降序。
 * 预期：同秒两条按单号升序稳定排列；创建时间排序改变行序，切回后恢复稳定次序。
 * 单号：REQ-20261031-004（来源 board-sort.mjs#sortKeysResolveOnServer 稳定段）。
 */
test('SC-REQ-LIST-12 同秒排序稳定与切换恢复', async function test_SC_REQ_LIST_12_同秒排序稳定与切换恢复(t) {
  // 输入：【文件】两条同秒更新的条目（单号序与时间序交错）。【界面】切最新更新排序；  再切创建时间降序，最后切回更新时间降序。
  const a = i_item(1, { createdAt: '2026-10-01T01:00:00Z', updatedAt: '2026-10-02T00:00:00Z' });
  const b = i_item(2, { createdAt: '2026-10-02T01:00:00Z', updatedAt: '2026-10-02T00:00:00Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [b, a] }));
  await i_pickSort(f, 'updated-desc');
  // 预期 1：同秒更新的两条按单号升序稳定排列（不因种子顺序抖动）
  await expect.poll(() => f.page.locator(i_SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id)), { message: "同秒更新的两条按单号升序稳定排列（不因种子顺序抖动）：() => f.page.locator(t_SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id))" }).toEqual([a.id, b.id]);
  await i_pickSort(f, 'created-desc');
  await expect.poll(() => f.page.locator(i_SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id)), { message: "同秒更新的两条按单号升序稳定排列（不因种子顺序抖动）：() => f.page.locator(t_SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id))" }).toEqual([b.id, a.id]);
  await i_pickSort(f, 'updated-desc');
  await expect.poll(() => f.page.locator(i_SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id)), { message: "同秒更新的两条按单号升序稳定排列（不因种子顺序抖动）：() => f.page.locator(t_SEL.reqRows).evaluateAll(nodes => nodes.map(n => n.dataset.id))" }).toEqual([a.id, b.id]);
});

/**
 * 场景：已有搜索结果的重查在途或失败时保留结果，重试恢复且关键词不变。
 * 输入：【文件】两个标题含共享词的条目；【界面】先搜索成功，再挂起相同查询503响应、放行后点击重试。
 * 预期：在途及失败均保留既有两条，显示明确错误，重试清错；全程无条目写入。
 * 单号：REQ-20261031-004；来源form-search-migration.mjs#searchLoadingErrorsAndRetryPreserveOldResults。
 */
test('SC-REQ-LIST-13 搜索重查失败保留既有结果', async function test_SC_REQ_LIST_13_搜索重查失败保留既有结果(t) {
  // 输入：【文件】两个标题含共享词的条目；【界面】先搜索成功，再挂起相同查询503响应、放行后点击重试。
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1, { title: '共享搜索甲' }), i_item(2, { title: '共享搜索乙' })] }));
  await i_search(f, '共享搜索'); await f.page.locator(i_SEL.searchInput).press('Enter');
  await expect(f.page.locator(i_SEL.reqRows), "SC-REQ-LIST-13 搜索重查失败保留既有结果：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', phase: 'response', wait: gate.promise, status: 503, body: { error: '搜索重查离线' }, once: true });
  try {
    const before = f.requests('GET', '/api/search').length;
    await f.page.locator(i_SEL.searchInput).press('Enter'); await expect.poll(() => f.requests('GET', '/api/search').length, { message: "SC-REQ-LIST-13 搜索重查失败保留既有结果：() => f.requests('GET', '/api/search').length" }).toBe(before + 1);
    await expect(f.page.locator(i_SEL.reqRows), "SC-REQ-LIST-13 搜索重查失败保留既有结果：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
    gate.resolve();
    const panelText13 = await i_panelText(f);
    assert.ok(panelText13.includes('搜索重查离线'), `搜索重查失败应在面板内呈现错误（实得：${panelText13.slice(0, 120)}）`);
    await expect(f.page.locator(i_SEL.reqRows), "SC-REQ-LIST-13 搜索重查失败保留既有结果：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
    await f.page.locator(i_SEL.searchRetry).click(); await expect(f.page.locator(i_SEL.searchPanel), "SC-REQ-LIST-13 搜索重查失败保留既有结果（错误在面板内呈现，REQ-20261207-002）：f.page.locator(t_SEL.searchPanel)").not.toContainText('搜索重查离线');
    await expect(f.page.locator(i_SEL.searchInput), "SC-REQ-LIST-13 搜索重查失败保留既有结果：f.page.locator(t_SEL.searchInput)").toHaveValue('共享搜索'); await expect(f.page.locator(i_SEL.reqRows), "SC-REQ-LIST-13 搜索重查失败保留既有结果：f.page.locator(t_SEL.reqRows)").toHaveCount(2);
    assert.equal(f.requests('POST', /./).length, 0, '搜索失败与重试不能修改条目');
  } finally { gate.resolve(); }
});
