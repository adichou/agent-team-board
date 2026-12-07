// 全局搜索 /api/search（REQ-20260906-015；呈现层 REQ-20261207-002 起移入右侧搜索结果面板）浏览器
// 功能用例：真实页面与生产前后端，环境边界使用 litenvi-node（lite 链）。覆盖面：单号片段跨类型命中
//（大小写不敏感）、标题关键词跨类型、文档双命中结构（id/name/line/text）、README 首行 H1 不算内容
// 命中、缺失/空白 q 三桶空、文件名大小写不敏感与忽略目录、每类 50 条截断与面板截断提示、未初始化
// 项目仅文件桶。REQ-20261207-002：命中行断言从 #searchFeedback 反馈条改到 #searchPanel 结果面板。
// 文件桶页面展示未接线（files 视图隐藏，REQ-20261031-004 已确认范围）：文件桶后端行为经
// 直调请求面核验（真实 handler + 内存卷），不宣称页面覆盖。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';

import { i_PROJECT_ROOT, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_boardData, i_item } from '../../lib/lite-board.mjs';
import { i_search, i_SEL, i_panelText, i_waitPanelRow } from '../../lib/req-selectors.mjs';

const f_RAW_PROJECT = '/mock/search-raw';
const f_ZEBRA = 'ZEBRA-CROSSING';

// 搜索种子：一个需求（README 正文与 design.md 各含关键词）+ 归属 Bug + 独立 Bug（BUG- 前缀单号）
function f_searchSeed(items) {
  return i_boardData({ items });
}

const f_hitIds = (f) => f.page.locator('#searchPanel .hit-row.item').evaluateAll(nodes => nodes.map(n => n.dataset.hitId));

const f_searchReq = (f, q, proj = i_PROJECT_ROOT) =>
  f.environment.http.request('GET', `/api/search?q=${encodeURIComponent(q)}&project=${encodeURIComponent(proj)}`);

/** 场景：单号片段命中大小写不敏感且跨类型精确——REQ- 片段只命中需求、bug- 片段命中两个 Bug。
 * 输入：【文件】需求 REQ-20261001-001、归属 Bug BUG-20261001-002、独立 Bug BUG-20261001-003；
 * 【界面】分别以 req- / REQ- / bug- 回车搜索。预期：条目桶命中集合逐一对应，Bug 单号不混入
 * REQ 片段结果；每行含 type/title/status。
 * 单号：REQ-20260906-015（来源 search-api.test.mjs S2）。 */
test('SC-SEARCH-01 单号片段跨类型命中大小写不敏感', async function test_SC_SEARCH_01_单号片段跨类型命中大小写不敏感(t) {
  const f = await i_openReqBoard(t, f_searchSeed([
    i_item(1, { title: '登录页面支持验证码' }),
    i_item(2, { id: 'BUG-20261001-002', type: 'bug', parent: 'REQ-20261001-001', title: '验证码输入框闪烁' }),
    i_item(3, { id: 'BUG-20261001-003', type: 'bug', title: '无关的标题完全不同' }),
  ]));
  for (const q of ['req-', 'REQ-']) {
    await i_search(f, q);
    await f.page.locator(i_SEL.searchInput).press('Enter');
    // 预期 1：REQ 片段命中需求，两个 Bug 单号不出现（面板缺失时先由 assert 判定红灯，REQ-20261207-002）
    const itemRows = await i_waitPanelRow(f, '#searchPanel .hit-row.item');
    assert.ok(itemRows > 0, `面板应出现条目命中行（实得 ${itemRows} 行）`);
    await expect.poll(() => f_hitIds(f), { message: "REQ 片段命中需求，两个 Bug 单号不出现：() => f_hitIds(f)" }).toEqual(['REQ-20261001-001']);
  }
  // 输入：bug- 片段搜索
  await i_search(f, 'bug-');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 2：bug- 命中归属 Bug 与独立 Bug（大小写不敏感）
  await expect.poll(() => f_hitIds(f), { message: "bug- 命中归属 Bug 与独立 Bug（大小写不敏感）：() => f_hitIds(f)" }).toEqual(['BUG-20261001-002', 'BUG-20261001-003']);
  // 预期 3：条目命中行含 type/title/status（面板行 title 属性带单号与标题）
  const titles = await f.page.locator('#searchPanel .hit-row.item').evaluateAll(nodes => nodes.map(n => n.getAttribute('title')));
  for (const t of titles) assert.ok(/BUG-20261001-\d{3}/.test(t), `命中行应带单号与标题：${t}`);
});

/** 场景：标题关键词精确命中需求与归属 Bug，无关条目不出现。
 * 输入：【文件】同上种子；【界面】以「验证码」回车搜索。预期：条目桶恰含需求与归属 Bug。
 * 单号：REQ-20260906-015（来源 search-api.test.mjs S3）。 */
test('SC-SEARCH-02 标题关键词跨类型精确命中', async function test_SC_SEARCH_02_标题关键词跨类型精确命中(t) {
  // 输入：【文件】同上种子；【界面】以「验证码」回车搜索。
  const f = await i_openReqBoard(t, f_searchSeed([
    i_item(1, { title: '登录页面支持验证码' }),
    i_item(2, { id: 'BUG-20261001-002', type: 'bug', parent: 'REQ-20261001-001', title: '验证码输入框闪烁' }),
    i_item(3, { id: 'BUG-20261001-003', type: 'bug', title: '无关的标题完全不同' }),
  ]));
  await i_search(f, '验证码');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  const itemRows02 = await i_waitPanelRow(f, '#searchPanel .hit-row.item');
  assert.ok(itemRows02 > 0, `面板应出现条目命中行（实得 ${itemRows02} 行）`);
  await expect.poll(() => f_hitIds(f), { message: "SC-SEARCH-02 标题关键词跨类型精确命中：() => f_hitIds(f)" }).toEqual(['REQ-20261001-001', 'BUG-20261001-002']);
});

/** 场景：文档正文命中返回 id/name/line/text——README 正文与 design.md 两处同词双命中。
 * 输入：【文件】需求正文与 design.md 各含 ZEBRA-CROSSING；【界面】以关键词回车搜索。
 * 预期：该条目两条文档命中，文档名恰为 README.md 与 design.md，行号为整数、正文含关键词。
 * 单号：REQ-20260906-015（来源 search-api.test.mjs S4）。 */
test('SC-SEARCH-03 文档双命中结构与行号正文', async function test_SC_SEARCH_03_文档双命中结构与行号正文(t) {
  // 输入：【文件】需求正文与 design.md 各含 ZEBRA-CROSSING；【界面】以关键词回车搜索。
  const f = await i_openReqBoard(t, f_searchSeed([
    i_item(1, {
      title: '登录页面支持验证码',
      description: `补充正文提到 ${f_ZEBRA} 才算内容命中。`,
      docs: { 'design.md': `# 设计\n\n## 实施记录\n\n方案采用 ${f_ZEBRA} 布局算法。\n` },
    }),
  ]));
  await i_search(f, f_ZEBRA);
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：两份文档命中该条目，文档名恰为 README.md 与 design.md（面板缺失时先由 assert 判定红灯）
  const docRows03 = await i_waitPanelRow(f, '#searchPanel .hit-row.doc');
  assert.ok(docRows03 > 0, `面板应出现文档命中行（实得 ${docRows03} 行）`);
  await expect.poll(() => f.page.locator('#searchPanel .hit-row.doc').count(), { timeout: 5_000 , message: "两份文档命中该条目，文档名恰为 README.md 与 design.md：() => f.page.locator('#searchPanel .hit-row.doc').count()"}).toBe(2);
  const docs = await f.page.locator('#searchPanel .hit-row.doc').evaluateAll(nodes => nodes.map(n => ({ id: n.dataset.hitId, doc: n.dataset.hitDoc, title: n.getAttribute('title') })));
  assert.deepEqual(docs.map(d => `${d.id}/${d.doc}`).sort(), ['REQ-20261001-001/README.md', 'REQ-20261001-001/design.md'], `应双文档命中：${JSON.stringify(docs)}`);
  // 预期 2：行号与关键词正文可见（title 形如「单号 / 文档名:行号」且行号为 1 起整数）
  for (const d of docs) {
    const line = Number(d.title.split(':').pop());
    assert.ok(Number.isInteger(line) && line >= 1, `命中行号应为 1 起整数：${d.title}`);
    await expect(f.page.locator('#searchPanel .hit-row.doc').filter({ hasText: d.doc.split('/')[1] || d.doc }), "行号与关键词正文可见（title 形如「单号 / 文档名:行号」且行号为 1 起整数）：f.page.locator('#searchPanel .hit-row.doc').filter({ hasText: d.doc.split('/')[1] || d.doc })").toContainText(f_ZEBRA);
  }
  // 直调独立事实源：响应 docs 结构逐条含 id/name/line/text
  const j = await f_searchReq(f, f_ZEBRA);
  assert.equal(j.status, 200, '文档双命中结构与行号正文');
  const apiDocs = j.json.docs.filter(d => d.id === 'REQ-20261001-001');
  assert.ok(apiDocs.length >= 2, `直调应双文档命中：${JSON.stringify(j.json.docs)}`);
  for (const h of apiDocs) {
    assert.ok(Number.isInteger(h.line) && h.line >= 1, `直调 line 应为整数行号：${JSON.stringify(h)}`);
    assert.ok(String(h.text).includes(f_ZEBRA), `直调 text 应含关键词：${JSON.stringify(h)}`);
  }
});

/** 场景：README 首行 H1 是标题冗余不算内容命中——搜独立 Bug 单号时文档桶为空。
 * 输入：【文件】独立 Bug（README 首行 H1 含其单号，正文不含）；【界面】以完整单号回车搜索。
 * 预期：条目桶命中该 Bug，文档桶零命中。
 * 单号：REQ-20260906-015（来源 search-api.test.mjs S5）。 */
test('SC-SEARCH-04 H1 不算内容命中', async function test_SC_SEARCH_04_H1_不算内容命中(t) {
  // 输入：【文件】独立 Bug（README 首行 H1 含其单号，正文不含）；【界面】以完整单号回车搜索。
  const f = await i_openReqBoard(t, f_searchSeed([
    i_item(1, { id: 'BUG-20261001-001', type: 'bug', title: '无关的标题完全不同' }),
  ]));
  await i_search(f, 'BUG-20261001-001');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 1：条目桶命中该 Bug（面板缺失时先由 assert 判定红灯）
  const itemRows04 = await i_waitPanelRow(f, '#searchPanel .hit-row.item');
  assert.ok(itemRows04 > 0, `面板应出现条目命中行（实得 ${itemRows04} 行）`);
  await expect.poll(() => f_hitIds(f), { message: "条目桶命中该 Bug：() => f_hitIds(f)" }).toEqual(['BUG-20261001-001']);
  // 预期 2：文档桶零命中（H1 是标题冗余）
  assert.equal(await f.page.locator('#searchPanel .hit-row.doc').count(), 0, '搜单号不得把 README 顶行顶成内容命中');
});

/** 场景：缺失 / 空白 q 一律 200 且三桶为空（API 边界合同，页面无法产生缺失 q 故经直调）。
 * 输入：【文件】空看板；【请求】直调缺失 q、空 q、纯空白 q 三形态。
 * 预期：三个响应均 200 且 items/docs/files 全空。
 * 单号：REQ-20260906-015（来源 search-api.test.mjs S1）。 */
test('SC-SEARCH-05 缺失与空白 q 三桶为空', async function test_SC_SEARCH_05_缺失与空白_q_三桶为空(t) {
  // 输入：【文件】空看板；【请求】直调缺失 q、空 q、纯空白 q 三形态。
  const f = await i_openReqBoard(t, i_boardData({ items: [] }));
  const base = `/api/search?project=${encodeURIComponent(i_PROJECT_ROOT)}`;
  for (const qs of ['', '&q=', `&q=${encodeURIComponent('   ')}`]) {
    const j = await f.environment.http.request('GET', `${base}${qs}`);
    assert.equal(j.status, 200, `缺失/空白 q 应 200：${qs}`);
    assert.deepEqual([j.json.items, j.json.docs, j.json.files], [[], [], []], `q=${qs || '(缺失)'} 三桶应为空`);
  }
});

/** 场景：文件名大小写不敏感子串命中并返回相对路径与元数据；node_modules/.git/隐藏目录不进索引。
 * 输入：【文件】src/deep/Logger.MJS、logger-notes.txt 与 node_modules/.git/.hidden 同名文件；
 * 【请求】直调 q=logger。预期：命中大写 MJS 与根下 txt（相对路径、size/mtime 字段齐全），
 * 忽略目录零命中。文件桶页面展示未接线（files 视图隐藏），本例为直调后端行为核验。
 * 单号：REQ-20260906-015（来源 search-api.test.mjs S6/S7）。 */
test('SC-SEARCH-06 文件名大小写命中与忽略目录', async function test_SC_SEARCH_06_文件名大小写命中与忽略目录(t) {
  // 输入：【文件】src/deep/Logger.MJS、logger-notes.txt 与 node_modules/.git/.hidden 同名文件；  【请求】直调 q=logger。
  const f = await i_openReqBoard(t, i_boardData({ items: [], seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/src/app.js`, 'console.log(1)\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/src/deep/Logger.MJS`, 'export const L = 1\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/logger-notes.txt`, 'notes\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/node_modules/pkg/logger.js`, 'x');
    fs.writeFileSync(`${i_PROJECT_ROOT}/.git/logger.cfg`, 'x');
    fs.writeFileSync(`${i_PROJECT_ROOT}/.hidden/logger.txt`, 'x');
  } }));
  const j = await f_searchReq(f, 'logger');
  assert.equal(j.status, 200, '文件名大小写命中与忽略目录');
  const paths = j.json.files.map(x => x.path);
  // 预期 1：大小写不敏感命中（小写词命中大写 MJS）且为相对路径
  assert.ok(paths.includes('src/deep/Logger.MJS'), `应命中 src/deep/Logger.MJS：${JSON.stringify(paths)}`);
  assert.ok(paths.includes('logger-notes.txt'), `应命中根下 logger-notes.txt：${JSON.stringify(paths)}`);
  // 预期 2：size/mtime 元数据齐全
  for (const x of j.json.files) {
    assert.equal(typeof x.size, 'number', `文件命中应含 size：${JSON.stringify(x)}`);
    assert.ok(x.mtime, `文件命中应含 mtime：${JSON.stringify(x)}`);
  }
  // 预期 3：忽略目录零命中
  const joined = paths.join('\n');
  assert.ok(!joined.includes('node_modules'), '不得搜到 node_modules 内文件');
  assert.ok(!joined.includes('.git'), '不得搜到 .git 内文件');
  assert.ok(!joined.includes('.hidden'), '不得搜到隐藏目录内文件');
});

/** 场景：每类结果上限 50 条并带 truncated 标记；搜索结果面板同步出现截断提示。
 * 输入：【文件】61 个 zzmatch 匹配文件；【请求】直调 q=zzmatch；【界面】同词回车搜索。
 * 预期：直调 files 恰 50 条且 truncated 含 files；结果面板出现「仅显示部分结果」提示。
 * 单号：REQ-20260906-015（来源 search-api.test.mjs S8）。 REQ-20261207-002（截断提示移入面板）。 */
test('SC-SEARCH-07 每类五十条截断与页面提示', async function test_SC_SEARCH_07_每类五十条截断与页面提示(t) {
  const f = await i_openReqBoard(t, i_boardData({ items: [], seed(fs) {
    for (let i = 0; i < 61; i++) fs.writeFileSync(`${i_PROJECT_ROOT}/many/zzmatch-${String(i).padStart(2, '0')}.txt`, 'x');
  } }));
  // 预期 1：直调截断为 50 条并标记 files
  const j = await f_searchReq(f, 'zzmatch');
  assert.equal(j.json.files.length, 50, `files 应截断为 50（实际 ${j.json.files.length}）`);
  assert.ok(Array.isArray(j.json.truncated) && j.json.truncated.includes('files'), `truncated 应标记 files：${JSON.stringify(j.json.truncated)}`);
  // 输入：页面同词搜索
  await i_search(f, 'zzmatch');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  // 预期 2：面板出现截断提示（文件桶页面展示未接线，提示为该口径的页面可见面；面板缺失时先由 assert 判定红灯）
  const panelText07 = await i_panelText(f);
  assert.ok(panelText07.includes('仅显示部分结果'), `面板应出现截断提示（实得：${panelText07.slice(0, 120)}）`);
});

/** 场景：未初始化看板的项目仍可搜项目文件，items/docs 为空（直调第二项目根）。
 * 输入：【文件】/mock/search-raw 下 solo-file.md（无看板骨架）；【请求】直调带该 project。
 * 预期：200 且 items/docs 空、files 命中 solo-file.md。
 * 单号：REQ-20260906-015（来源 search-api.test.mjs S9）。 */
test('SC-SEARCH-08 未初始化项目仅文件桶可搜', async function test_SC_SEARCH_08_未初始化项目仅文件桶可搜(t) {
  // 输入：【文件】/mock/search-raw 下 solo-file.md（无看板骨架）；【请求】直调带该 project。
  const f = await i_openReqBoard(t, i_boardData({ items: [], seed(fs) {
    fs.writeFileSync(`${f_RAW_PROJECT}/sub/keep.txt`, 'x');
    fs.writeFileSync(`${f_RAW_PROJECT}/solo-file.md`, 'x');
  } }));
  const j = await f_searchReq(f, 'solo-file', f_RAW_PROJECT);
  assert.equal(j.status, 200, '未初始化项目仅文件桶可搜');
  assert.deepEqual(j.json.items, [], '未初始化项目 items 为空');
  assert.deepEqual(j.json.docs, [], '未初始化项目 docs 为空');
  assert.ok(j.json.files.some(x => x.path === 'solo-file.md'), `应搜到项目文件：${JSON.stringify(j.json.files)}`);
});
