// 搜索结果面板（REQ-20261207-002）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：输入关键词右侧面板打开且模块列表不再就地收窄、反馈条移除、
// 需求组条目/文档分组计数、命中行点击打开对应详情且面板保持、面板关闭/清词/全局面板互斥、
// 发布组版本命中与版本卡片不收窄、任务组队列/记录命中与点击开详情、迟到旧响应竞态、
// 失败重试、空态、每类 50 条截断、刷新后关键词恢复面板重开。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';

import { i_openReqBoard, i_openBoard, i_boardData, i_item, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_search, i_SEL, i_row, i_panelText, i_waitPanelRow } from '../../lib/req-selectors.mjs';

const f_ZEBRA = 'ZEBRA-CROSSING';

// 命中行数据收集：面板内条目命中单号列表
const f_panelItemIds = (f) => f.page.locator('#searchPanel .hit-row.item').evaluateAll(nodes => nodes.map(n => n.dataset.hitId));

/** 场景：需求模块输入关键词回车后右侧搜索结果面板打开（关键词与范围回显），模块列表不再就地收窄、
 * 顶部搜索反馈条移除。 单号：REQ-20261207-002（SC-01 / SC-02）。 */
test('SP-01 搜索打开右侧面板且列表不再收窄', async function test_SP_01_搜索打开右侧面板且列表不再收窄(t) {
  // 输入：两个待接受条目「支持星际检索」「本地文件管理」
  const a = i_item(1, { title: '支持星际检索' }), b = i_item(2, { title: '本地文件管理' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  // 输入：搜「星际」回车
  await i_search(f, '星际');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：右侧面板打开，头部回显关键词与当前模块范围「需求」（面板缺失时 i_panelText 返回空串，由 assert 判定红灯）
  const panelText1 = await i_panelText(f);
  assert.ok(panelText1.includes('「星际」') && panelText1.includes('需求'), `搜索后右侧结果面板应打开且回显关键词与范围（实得：${panelText1.slice(0, 120)}）`);
  // 预期 2：模块列表不再收窄——两行都在（SC-02）
  await expect(f.page.locator(i_SEL.reqRows), '有关键词时列表应保持全量两行').toHaveCount(2);
  await expect(i_row(f, a.id), '命中的甲仍在列表').toBeVisible();
  await expect(i_row(f, b.id), '未命中的乙也仍在列表').toBeVisible();
  // 预期 3：顶部搜索反馈条移除，不再出现
  await expect(f.page.locator(i_SEL.searchFeedback), '搜索反馈条应已移除').toHaveCount(0);
  // 预期 4：需求模块搜索请求恰一次且绑定当前项目
  const searches = f.requests('GET', '/api/search');
  assert.equal(searches.length, 1, '需求搜索应恰发一次 /api/search');
  const params = new URLSearchParams(searches[0].query);
  assert.equal(params.get('q'), '星际', '搜索词应去首尾空白归一');
  assert.ok(params.get('project'), '搜索请求应绑定当前项目');
});

/** 场景：面板按模块分组展示命中并显示命中数——需求组内「条目 N」「文档 N」子组，行结构与数据一致。
 * 单号：REQ-20261207-002（SC-03）。 */
test('SP-02 面板按组展示命中数与行结构', async function test_SP_02_面板按组展示命中数与行结构(t) {
  // 输入：一条需求（标题含 ZEBRA-CROSSING，描述与 design.md 正文各含一次关键词；
  // README 标题行是 H1 不算内容命中——同 SC-SEARCH-04 口径，关键词须写进正文）
  const f = await i_openReqBoard(t, i_boardData({ items: [
    i_item(1, { title: `面板分组 ${f_ZEBRA}`, description: `面板分组方案说明 ${f_ZEBRA} 出现在正文`, docs: { 'design.md': `# 设计\n\n方案采用 ${f_ZEBRA} 布局。\n` } }),
    i_item(2, { title: '无关的条目' }),
  ] }));
  // 输入：搜 ZEBRA-CROSSING 回车
  await i_search(f, f_ZEBRA);
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：条目子组头「条目 1」，恰一条命中且为甲（面板缺失时先由 assert 判定红灯）
  const panelText2 = await i_panelText(f);
  assert.ok(panelText2.includes('条目 1'), `面板应打开且条目子组头显示命中数（实得：${panelText2.slice(0, 120)}）`);
  await expect(f.page.locator(i_SEL.searchPanelBody), '条目子组头应显示命中数').toContainText('条目 1');
  await expect.poll(() => f_panelItemIds(f), { message: '条目命中应为甲' }).toEqual(['REQ-20261001-001']);
  // 预期 2：文档子组头「文档 2」，两行带单号与文档名
  await expect(f.page.locator(i_SEL.searchPanelBody), '文档子组头应显示命中数').toContainText('文档 2');
  const docRows = await f.page.locator('#searchPanel .hit-row.doc').evaluateAll(nodes => nodes.map(n => ({ id: n.dataset.hitId, doc: n.dataset.hitDoc })));
  assert.deepEqual(docRows.map(d => `${d.id}/${d.doc}`).sort(), ['REQ-20261001-001/README.md', 'REQ-20261001-001/design.md'], '文档命中行应为 README 与 design 两行');
});

/** 场景：点击面板命中行打开对应详情（条目行开条目详情、文档行开详情并定位文档页签），面板保持打开、
 * 可连续点看多条命中（SC-04：点击后面板保持打开——两类命中行直接连点，不经关详情中转）。
 * 单号：REQ-20261207-002（SC-04）。 */
test('SP-03 点击命中行打开详情且面板保持', async function test_SP_03_点击命中行打开详情且面板保持(t) {
  // 输入：一条需求，README 正文含「量子桥接」（描述写入 README 正文）
  const a = i_item(1, { title: '量子桥接条目', description: '说明包含量子桥接关键字。' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：搜「量子桥接」回车，点击文档命中行
  await i_search(f, '量子桥接');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  const docHitCount = await i_waitPanelRow(f, '#searchPanel .hit-row.doc');
  assert.ok(docHitCount > 0, `文档命中行应出现在面板（实得 ${docHitCount} 行）`);
  const docHit = f.page.locator('#searchPanel .hit-row.doc').first();
  await docHit.click();
  // 预期 1：详情打开该条目、定位到含关键词的文档页签，面板保持打开
  await expect(f.page.locator(i_SEL.drawerTitle), '点击文档命中应打开条目详情').toHaveText(a.title);
  await expect(f.page.locator(i_SEL.docView), '详情应定位到含关键词的文档').toContainText('量子桥接');
  await expect(f.page.locator(i_SEL.searchPanel), '点击命中后面板应保持打开').toBeVisible();
  // 输入：面板保持打开，直接连点条目命中行（SC-04「可连续点看多条命中」；结果面板与全局面板同形态、
  // 覆盖详情抽屉所在右列——BUG-20260910-004 同款覆盖模型，抽屉 ✕ 在面板下层，规格的连贯点看不经关详情）
  await f.page.locator('#searchPanel .hit-row.item').first().click();
  // 预期 2：条目命中行把详情切回基本信息页签（openDrawer 重置 tab=info），标题不变、面板仍打开
  await expect(f.page.locator(i_SEL.drawerTitle), '点击条目命中应打开条目详情').toHaveText(a.title);
  await expect(f.page.locator(i_SEL.drawerInfoPane), '条目命中应把详情切回基本信息页签').toBeVisible();
  await expect(f.page.locator(i_SEL.docView), '文档页签应随基本信息切换收起').toBeHidden();
  await expect(f.page.locator(i_SEL.searchPanel), '连续点击命中后面板应保持打开').toBeVisible();
});

/** 场景：面板 ✕ 与输入框有词 Esc 都是清词关面板、列表保持全量；面板与全局任务面板同侧互斥。
 * 单号：REQ-20261207-002（SC-06）。 */
test('SP-04 关闭清空联动与全局面板互斥', async function test_SP_04_关闭清空联动与全局面板互斥(t) {
  // 输入：两个待接受条目
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1), i_item(2)] }));
  // 输入：先打开全局任务面板，再搜「需求」回车
  await f.page.locator('#btnGlobal').click();
  await i_search(f, '需求');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：搜索面板打开且全局面板被关闭（互斥；面板缺失时先由 assert 判定红灯）
  const panelText4 = await i_panelText(f);
  assert.ok(panelText4.includes('「需求」'), `搜索后结果面板应打开（实得：${panelText4.slice(0, 120)}）`);
  await expect(f.page.locator('#globalPanel'), '搜索面板打开时全局面板应关闭').toBeHidden();
  // 输入：点面板右上 ✕
  await f.page.locator(i_SEL.searchPanelClose).click();
  // 预期 2：面板关闭、输入框清空、列表保持全量两行
  await expect(f.page.locator(i_SEL.searchPanel), '点 ✕ 后面板应关闭').toBeHidden();
  await expect(f.page.locator(i_SEL.searchInput), '点 ✕ 后关键词应清空').toHaveValue('');
  await expect(f.page.locator(i_SEL.reqRows), '清词后列表应保持全量两行').toHaveCount(2);
  // 输入：再搜一次，在输入框内按 Esc
  await i_search(f, '需求');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  await expect(f.page.locator(i_SEL.searchPanel), '再次搜索后面板应打开').toBeVisible();
  await f.page.locator(i_SEL.searchInput).press('Escape');
  // 预期 3：有词 Esc 同样清词关面板
  await expect(f.page.locator(i_SEL.searchPanel), '有词按 Esc 后面板应关闭').toBeHidden();
  await expect(f.page.locator(i_SEL.searchInput), '有词按 Esc 后关键词应清空').toHaveValue('');
  await expect(f.page.locator(i_SEL.reqRows), 'Esc 清词后列表应保持全量两行').toHaveCount(2);
});

/** 场景：发布模块搜索——版本命中进面板「版本 N」组，版本列表不收窄，不发搜索请求。
 * 版本卡片已随 REQ-20261207-004 改为顶部版本页签，「不收窄」断言落在页签行（SPEC-02 / SPEC-04）。
 * 单号：REQ-20261207-002（SC-01 / SC-02 / SC-03）。 */
test('SP-05 发布模块版本命中进面板且卡片不收窄', async function test_SP_05_发布模块版本命中进面板且卡片不收窄(t) {
  // 输入：三个版本（v1.0 / v2.0 / v3.0）进入发布页
  const versions = [
    { id: 'BLD-20261008-001', name: 'v1.0', description: '一', status: 'draft', items: [] },
    { id: 'BLD-20261008-002', name: 'v2.0', description: '二', status: 'draft', items: [] },
    { id: 'BLD-20261008-003', name: 'v3.0', description: '三', status: 'draft', items: [] },
  ];
  const f = await i_openBuild(t, { versions });
  // 输入：搜「v1.0」回车
  await i_search(f, 'v1.0');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：面板打开，「版本 1」组恰一条命中（BLD-20261008-001；面板缺失时先由 assert 判定红灯）
  const panelText5 = await i_panelText(f);
  assert.ok(panelText5.includes('版本 1'), `发布搜索后结果面板应打开且版本子组计数正确（实得：${panelText5.slice(0, 120)}）`);
  await expect(f.page.locator(i_SEL.searchPanelBody), '版本子组头应显示命中数').toContainText('版本 1');
  const verIds = await f.page.locator('#searchPanel .hit-row.version').evaluateAll(nodes => nodes.map(n => n.dataset.hitId));
  assert.deepEqual(verIds, ['BLD-20261008-001'], '版本命中应恰为 v1.0');
  // 预期 2：版本页签行保持三枚不收窄（SC-02；REQ-20261207-004 起卡片改页签，页签行数据源始终全量）
  await expect(f.page.locator('.bld-ver-tab[data-ver-id]'), '版本页签应保持全量三枚').toHaveCount(3);
  // 预期 3：发布搜索为前端过滤，不发 /api/search
  assert.equal(f.requests('GET', '/api/search').length, 0, '发布搜索不应发 /api/search');
});

/** 场景：任务模块搜索——队列/记录命中进面板「队列 N」「记录 N」组，点击任务行打开对应条目详情，
 * 任务面板队列与记录不再就地过滤。 单号：REQ-20261207-002（SC-03 / SC-04 / SC-02）。 */
test('SP-06 任务模块命中进面板且队列记录不过滤', async function test_SP_06_任务模块命中进面板且队列记录不过滤(t) {
  // 输入：四条已计划待处理（三条标题含 needle）+ 七条已收尾运行记录（最新一条条目标题含 needle）
  // + 一条在途运行点亮运行态面板（对齐 SC-TASK-19 的数据口径）
  const pending = Array.from({ length: 4 }, (_, n) => i_item(n + 1, { status: 'planned', title: n ? `needle ${n + 1}` : 'other' }));
  const f = await i_openBoard(t, i_boardData({ items: [...pending, i_item(107, { id: 'REQ-20261008-107', status: 'done', title: 'needle record' })], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-live-search`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-live-search/run.json`, JSON.stringify({ version: 1, runId: 'run-live-search', itemId: pending[0].id, owner: 'w0', executor: 'subagent', phase: 'running', createdAt: '2026-10-08T03:55:00Z' }));
    for (let n = 1; n <= 7; n++) {
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-record-${n}`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/run-record-${n}/run.json`, JSON.stringify({ version: 1, runId: `run-record-${n}`, itemId: `REQ-20261008-${100 + n}`, owner: 'w0', executor: 'subagent', phase: 'reported', finishedAt: `2026-10-08T04:0${n}:00Z`, createdAt: `2026-10-08T04:0${n}:00Z` }));
    }
  } }));
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="develop"]').click();
  await expect(f.page.locator('#batchDrawer'), '装配：任务面板应打开').toBeVisible();
  // 输入：搜「needle」回车
  await i_search(f, 'needle');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：面板打开，「队列 3」「记录 1」分组与命中数正确（面板缺失时先由 assert 判定红灯）
  const panelText6 = await i_panelText(f);
  assert.ok(panelText6.includes('队列 3') && panelText6.includes('记录 1'), `任务搜索后结果面板应打开且队列/记录计数正确（实得：${panelText6.slice(0, 120)}）`);
  await expect(f.page.locator(i_SEL.searchPanelBody), '队列子组头应显示命中数 3').toContainText('队列 3');
  await expect(f.page.locator(i_SEL.searchPanelBody), '记录子组头应显示命中数 1').toContainText('记录 1');
  const taskIds = await f.page.locator('#searchPanel .hit-row.task').evaluateAll(nodes => nodes.map(n => n.dataset.hitId));
  assert.equal(taskIds.filter(id => id === 'REQ-20261008-107').length, 1, '记录组应含 needle record 对应条目');
  assert.equal(taskIds.length, 4, '任务组共 4 行（队列 3 + 记录 1）');
  // 预期 2：队列/记录面板保持全量，不再出现「被搜索过滤」（SC-02）
  await f.page.locator('[data-task-pane="queue"][data-task-scope="develop"]').click();
  await expect(f.page.locator('.task-queue'), '队列应保持全量 4 条').toContainText('共 4 条');
  await expect(f.page.locator('.task-queue'), '队列不得出现搜索过滤字样').not.toContainText('被搜索过滤');
  await f.page.locator('[data-task-pane="records"][data-task-scope="develop"]').click();
  await expect(f.page.locator('.task-records'), '记录应保持全量 8 条口径').toContainText('共 8 条');
  await expect(f.page.locator('.task-records'), '记录不得出现搜索过滤字样').not.toContainText('被搜索过滤');
  // 预期 3：点击记录组任务行打开对应条目详情（needle record）
  const recordRow = f.page.locator('#searchPanel .hit-row.task[data-hit-id="REQ-20261008-107"]');
  await recordRow.click();
  await expect(f.page.locator(i_SEL.drawerTitle), '点击任务命中应打开对应条目详情').toHaveText('needle record');
  // 预期 4：任务搜索为前端过滤，不发 /api/search、不写任务
  assert.equal(f.requests('GET', '/api/search').length, 0, '任务搜索不应发 /api/search');
  assert.equal(f.requests('POST', /./).length, 0, '任务搜索不应产生写请求');
});

/** 场景：旧词响应迟到不覆盖新词的面板结果——面板始终展示当前关键词的命中。
 * 单号：REQ-20261207-002（SC-07）。 */
test('SP-07 迟到旧响应不覆盖新词面板结果', async function test_SP_07_迟到旧响应不覆盖新词面板结果(t) {
  // 输入：旧词甲与新词乙两条需求；旧词搜索的响应被闸门延迟
  const a = i_item(1, { title: '旧词甲' }), b = i_item(2, { title: '新词乙' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b] })), gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：先搜「旧词甲」（响应挂起），再搜「新词乙」
    await i_search(f, '旧词甲');
    await f.page.locator(i_SEL.searchInput).press('Enter');
    await expect.poll(() => f.requests('GET', '/api/search').length, { message: '旧词请求应已发出' }).toBe(1);
    await i_search(f, '新词乙');
    await f.page.locator(i_SEL.searchInput).press('Enter');
    // 预期 1：面板只展示新词乙的命中，不含旧词甲（面板缺失时先由 assert 判定红灯）
    const panelText7 = await i_panelText(f);
    assert.ok(panelText7.includes('「新词乙」'), `改词后结果面板应保持打开并回显新词（实得：${panelText7.slice(0, 120)}）`);
    await expect.poll(() => f_panelItemIds(f), { message: '面板应展示新词乙命中' }).toEqual(['REQ-20261001-002']);
    // 输入：释放迟到的旧响应
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/search').filter(r => r.response).length, { message: '旧响应应已返回' }).toBe(2);
    // 预期 2：旧响应到达后面板仍只展示新词乙
    await expect.poll(() => f_panelItemIds(f), { message: '迟到旧响应不得覆盖新词结果' }).toEqual(['REQ-20261001-002']);
  } finally { gate.resolve(); }
});

/** 场景：搜索失败在面板内报错并提供重试，关键词保留，重试成功恢复结果展示。
 * 单号：REQ-20261207-002（SC-08）。 */
test('SP-08 搜索失败面板报错与重试恢复', async function test_SP_08_搜索失败面板报错与重试恢复(t) {
  // 输入：一条待接受条目；注入一次性 503 故障后搜索
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1)] }));
  await f.environment.http.injectFault({ method: 'GET', path: '/api/search', status: 503, body: { error: '搜索服务暂不可用' }, once: true });
  await i_search(f, '需求');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：面板内显示失败原因与重试按钮，关键词保留（面板缺失时先由 assert 判定红灯）
  const panelText8 = await i_panelText(f);
  assert.ok(panelText8.includes('搜索服务暂不可用'), `失败原因应显示在面板内（实得：${panelText8.slice(0, 120)}）`);
  await expect(f.page.locator(i_SEL.searchRetry), '面板内应有重试按钮').toBeVisible();
  await expect(f.page.locator(i_SEL.searchInput), '失败时关键词应保留').toHaveValue('需求');
  // 输入：点面板内重试
  await f.page.locator(i_SEL.searchRetry).click();
  // 预期 2：重试后错误消失、命中展示；共两次搜索请求、零写请求
  await expect(f.page.locator(i_SEL.searchPanel), '重试后不应再显示失败').not.toContainText('搜索服务暂不可用');
  await expect.poll(() => f_panelItemIds(f), { message: '重试后应展示命中' }).toEqual(['REQ-20261001-001']);
  assert.equal(f.requests('GET', '/api/search').length, 2, '失败后重试应恰多发一次搜索请求');
  assert.equal(f.requests('POST', /./).length, 0, '搜索失败与重试不应产生写请求');
});

/** 场景：关键词合法但无命中时面板显示空态提示，模块列表保持全量。
 * 单号：REQ-20261207-002（SC-09）。 */
test('SP-09 无命中面板空态且列表不受影响', async function test_SP_09_无命中面板空态且列表不受影响(t) {
  // 输入：两个待接受条目，搜不存在的独特关键词
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1), i_item(2)] }));
  await i_search(f, '不存在的独特关键词');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：面板打开且出现空态提示（面板缺失时先由 assert 判定红灯）
  const panelText9 = await i_panelText(f);
  assert.ok(/没有|无.*命中|未找到/.test(panelText9), `无命中时面板应打开并显示空态提示（实得：${panelText9.slice(0, 120)}）`);
  await expect(f.page.locator(i_SEL.searchPanelBody), '面板应显示空态提示').toContainText(/没有|无.*命中|未找到/);
  // 预期 2：列表保持全量两行
  await expect(f.page.locator(i_SEL.reqRows), '空命中时列表应保持全量两行').toHaveCount(2);
});

/** 场景：任一子组命中超过 50 条时该组最多展示 50 行并显示截断提示。
 * 单号：REQ-20261207-002（SC-10）。 */
test('SP-10 子组超五十条截断提示', async function test_SP_10_子组超五十条截断提示(t) {
  // 输入：55 个标题含「截断词」的待接受条目
  const items = Array.from({ length: 55 }, (_, n) => i_item(n + 1, { title: `截断词 ${n + 1}` }));
  const f = await i_openReqBoard(t, i_boardData({ items }));
  // 输入：搜「截断词」回车
  await i_search(f, '截断词');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：条目子组最多展示 50 行（行缺失时先由 assert 判定红灯）
  const hitCount10 = await i_waitPanelRow(f, '#searchPanel .hit-row.item');
  assert.equal(hitCount10, 50, `条目命中应截断为 50 行（实得 ${hitCount10} 行）`);
  // 预期 2：面板出现截断提示
  await expect(f.page.locator(i_SEL.searchPanelBody), '应显示截断提示').toContainText('仅显示部分结果');
  // 预期 3：列表保持全量 55 行不收窄
  await expect(f.page.locator(i_SEL.reqRows), '列表应保持全量 55 行').toHaveCount(55);
});

/** 场景：整页刷新后快照关键词恢复，面板随之重新搜索并打开展示结果。
 * 单号：REQ-20261207-002（SC-05）。 */
test('SP-11 刷新后关键词恢复且面板重开', async function test_SP_11_刷新后关键词恢复且面板重开(t) {
  // 输入：两个待接受条目，搜「需求 1」回车出命中
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(1), i_item(2)] }));
  await i_search(f, '需求 1');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  const panelText11a = await i_panelText(f);
  assert.ok(panelText11a.includes('「需求 1」'), `搜索后面板应打开（实得：${panelText11a.slice(0, 120)}）`);
  // 输入：整页刷新
  await f.page.reload();
  // 预期 1：关键词恢复到输入框，面板重新打开并展示该词命中（面板缺失时先由 assert 判定红灯）
  await expect(f.page.locator(i_SEL.searchInput), '刷新后关键词应恢复').toHaveValue('需求 1');
  const panelText11 = await i_panelText(f);
  assert.ok(panelText11.includes('「需求 1」'), `刷新后面板应随恢复的关键词重开（实得：${panelText11.slice(0, 120)}）`);
  await expect.poll(() => f_panelItemIds(f), { message: '重开的面板应展示恢复词的命中' }).toEqual(['REQ-20261001-001']);
});
