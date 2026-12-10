import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_drawerTab, i_openItem, i_SEL } from '../../lib/req-selectors.mjs';

function f_highlighted(locator) {
  return locator.evaluate((element, docView) => {
    for (let block = element; block && !block.matches(docView); block = block.parentElement) {
      const style = getComputedStyle(block);
      const visibleBackground = style.backgroundColor !== 'transparent' && style.backgroundColor !== 'rgba(0, 0, 0, 0)';
      const accentEdge = parseFloat(style.borderInlineStartWidth) >= 2 && style.borderInlineStartStyle === 'solid';
      if (visibleBackground && accentEdge) return true;
    }
    return false;
  }, i_SEL.docView);
}

/**
 * 场景：看板需求详情的需求说明只高亮待确认小节，保留原文。
 * 输入：【文件】README.md 有「待确认：」标签与相邻列表、其后普通段落，以及「待确认事项」小节（含子标题「上线安排」和条目「确认是否分批上线」）及同级「实施清单」；【界面】打开需求后点需求说明。
 * 预期：标签及相邻列表、待确认标题及其子标题与列表存在可见的淡底和左侧色条，周围普通段落无高亮。原 Markdown 不变，阅读不发送写请求。
 * 单号：REQ-20261124-005。
 */
test('SC-01 需求说明只高亮待确认小节', async function testHighlightPendingSection(t) {
  // 输入：含已确认、待确认及后续实施小节的需求说明。
  const readme = [
    '# 需求说明', '', '## 已确认记录', '', '保留现有入口。', '',
    '待确认：', '', '1. 谁负责检查名单？', '', '值班记录放在现有目录。', '',
    '## 待确认事项', '', '### 上线安排', '', '- 确认是否分批上线', '',
    '## 实施清单', '', '核对变更记录。', '',
  ].join('\n');
  const item = i_item(1, { docs: { 'README.md': readme } });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  const path = i_itemDirectory(item) + '/README.md';
  const writesBefore = f.requests('POST', /./).length;

  // 预期 1：先核对内存卷中的原文件，再从实际页签载入文档。
  assert.equal(f.environment.fs.readTextFile(path), readme, '打开详情前应已存在含三节的需求说明原文');
  await i_openItem(f, item.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  const doc = f.page.locator(i_SEL.docView);
  await doc.getByText('核对变更记录。', { exact: true }).waitFor();
  await expect(doc.getByRole('heading', { name: '待确认事项', exact: true }), '需求说明应正常展示待确认事项标题').toBeVisible();

  // 预期 2：高亮限于待确认小节，普通内容和源文件维持原样。
  const before = doc.getByText('保留现有入口。', { exact: true });
  const after = doc.getByText('核对变更记录。', { exact: true });
  assert.equal(await f_highlighted(before), false, '待确认小节之前的已确认正文应使用普通样式');
  assert.equal(await f_highlighted(after), false, '后续同级实施清单应结束待确认小节的高亮');
  assert.equal(await f_highlighted(doc.getByText('值班记录放在现有目录。', { exact: true })), false, '紧邻问题清单之后的普通段落不应延续高亮');
  assert.equal(f.environment.fs.readTextFile(path), readme, '打开说明后 Markdown 原字节应保持一致');
  assert.equal(f.requests('POST', /./).length, writesBefore, '打开需求说明应保持只读');
  const highlights = {
    标签: await f_highlighted(doc.getByText('待确认：', { exact: true })),
    相邻列表: await f_highlighted(doc.getByText('谁负责检查名单？', { exact: true })),
    小节标题: await f_highlighted(doc.getByRole('heading', { name: '待确认事项', exact: true })),
    子标题: await f_highlighted(doc.getByRole('heading', { name: '上线安排', exact: true })),
    小节列表: await f_highlighted(doc.getByText('确认是否分批上线', { exact: true })),
  };
  assert.deepEqual(highlights, {
    标签: true, 相邻列表: true, 小节标题: true, 子标题: true, 小节列表: true,
  }, '待确认标签和其相邻列表、待确认小节的标题和正文都应带淡底和左侧色条');
});

/**
 * 场景：从需求详情打开设计文档，显式前缀标出的单条问题分别高亮。
 * 输入：【文件】设计文档含加粗全角前缀「待确认：缓存多久」、列表半角前缀「待确认: 记录方式」、正文解释和围栏代码各一；【界面】打开设计文档，查看问题里的「正文」链接。
 * 预期：两条问题各有淡色背景及左侧色条，链接和列表结构保留，普通解释及代码示例按平常样式展示。源文件无变化。
 * 单号：REQ-20261124-005。
 */
test('SC-02 设计文档高亮显式标记的段落与列表项', async function testHighlightExplicitDesignQuestions(t) {
  // 输入：两种显式标记、有相同词的解释和代码示例。
  const design = [
    '# 设计文档', '', '## 方案', '', '**待确认：**缓存多久（[正文](#docView)）。', '',
    '- 待确认: 记录方式', '- 日志含操作时间', '',
    '这里解释待确认的使用约定。', '', '```text', '待确认：展示样例', '```', '',
  ].join('\n');
  const item = i_item(1, { docs: { 'design.md': design } });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  const path = i_itemDirectory(item) + '/design.md';
  const writesBefore = f.requests('POST', /./).length;

  // 预期 1：设计原文存在，页签完成加载后保留真实链接及列表结构。
  assert.equal(f.environment.fs.readTextFile(path), design, '打开详情前设计文档应包含两条带前缀的问题');
  await i_openItem(f, item.id);
  await f.page.locator(i_drawerTab('design.md')).click();
  const doc = f.page.locator(i_SEL.docView);
  const link = doc.getByRole('link', { name: '正文', exact: true });
  await link.waitFor();
  await expect(link, '问题中的正文链接应保留原有页内锚点').toHaveAttribute('href', '#docView');
  const questionItem = doc.getByRole('listitem').filter({ hasText: '记录方式' });
  await expect(questionItem, '待确认的记录方式应维持一个列表项').toBeVisible();

  // 预期 2：只有显式标记的问题被突出显示，普通内容与来源保持。
  assert.equal(await f_highlighted(doc.getByText('这里解释待确认的使用约定。', { exact: true })), false, '普通说明中提及的待确认一词不应让整段高亮');
  assert.equal(await f_highlighted(doc.locator('pre code').filter({ hasText: '待确认：展示样例' })), false, '围栏代码中的待确认前缀不应触发文档高亮');
  assert.equal(await f_highlighted(doc.getByRole('listitem').filter({ hasText: '日志含操作时间' })), false, '待确认列表项旁的普通条目应保持原样式');
  assert.equal(f.environment.fs.readTextFile(path), design, '渲染设计文档不应改写 Markdown 原文');
  assert.equal(f.requests('POST', /./).length, writesBefore, '打开设计文档不应发送写请求');
  assert.equal(await f_highlighted(link), true, '加粗前缀应使含正文链接的整条设计问题具有淡底和左侧色条');
  assert.equal(await f_highlighted(questionItem), true, '半角冒号前缀应使记录方式列表项具有淡底和左侧色条');
});

/**
 * 场景：说明请求迟到、设计请求失败后重新打开设计，检查高亮没有串到其他页签。
 * 输入：【文件】README.md 含「旧说明问题」，design.md 含「设计恢复问题」；【界面】挂起 README 的 GET，切设计让 GET 失败一次（503），旧响应到达后从基本信息重新打开设计。
 * 预期：设计失败理由可见，迟到的说明不渲染；重读后只显示设计正文及问题高亮，两份源文档保持原样。
 * 单号：REQ-20261124-005。
 */
test('SC-03 文档读取失败并重读后只高亮当前页签的问题', async function testHighlightAfterDocumentRecovery(t) {
  // 输入：区分 README 和 design 中的问题，通过 HTTP 边界控制顺序。
  const readme = '# 说明\n\n## 待确认\n\n旧说明问题\n';
  const design = '# 设计\n\n## 待确认\n\n设计恢复问题\n';
  const item = i_item(1, { docs: { 'README.md': readme, 'design.md': design } });
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  const entry = i_itemDirectory(item);
  const writesBefore = f.requests('POST', /./).length;
  const readmeEndpoint = '/api/item/' + item.id + '/doc/README.md';
  const designEndpoint = '/api/item/' + item.id + '/doc/design.md';
  const gate = Promise.withResolvers();
  const removeReadmeFault = f.environment.http.injectFault({ method: 'GET', path: readmeEndpoint, wait: gate.promise, once: true });
  const removeDesignFault = f.environment.http.injectFault({ method: 'GET', path: designEndpoint, status: 503, body: { error: '设计暂不可读' }, once: true });

  // 预期 1：模拟起点各自有正文；切换后的 503 由现有读取提示显示。
  const doc = f.page.locator(i_SEL.docView);
  try {
    assert.equal(f.environment.fs.readTextFile(entry + '/README.md'), readme, '运行前说明文件应含旧说明问题');
    assert.equal(f.environment.fs.readTextFile(entry + '/design.md'), design, '运行前设计文件应含设计恢复问题');
    await i_openItem(f, item.id);
    await f.page.locator(i_drawerTab('README.md')).click();
    await expect.poll(() => f.requests('GET', readmeEndpoint).length, { message: '说明 GET 应被挂起一次，之后再切换设计页签' }).toBe(1);
    await f.page.locator(i_drawerTab('design.md')).click();
    await expect(f.page.locator(i_SEL.toast), '设计 GET 的单次 503 应呈现实际错误').toContainText('设计暂不可读');

    // 输入：等说明迟到的响应到达，再从基本信息重新打开设计。
    gate.resolve();
    await expect.poll(() => f.requests('GET', readmeEndpoint).filter(request => request.response).length, { message: '等旧说明 GET 返回，验证过期内容不会显示' }).toBe(1);
    await expect(f.page.locator(i_drawerTab('design.md')), '旧说明返回后设计页签应仍选中').toHaveAttribute('aria-selected', 'true');
    await expect(doc.getByText('旧说明问题', { exact: true }), '已失败的设计页不能出现旧说明问题').toHaveCount(0);
    await f.page.locator(i_drawerTab('info')).click();
    await f.page.locator(i_drawerTab('design.md')).click();
    const current = doc.getByText('设计恢复问题', { exact: true });
    await current.waitFor();

    // 预期 2：读成功后只显示并高亮当前文档的问题，原始文件保持原样。
    await expect(doc.getByText('旧说明问题', { exact: true }), '设计恢复后不得显示旧说明问题').toHaveCount(0);
    assert.equal(f.environment.fs.readTextFile(entry + '/README.md'), readme, '迟到响应不能改写说明源文件');
    assert.equal(f.environment.fs.readTextFile(entry + '/design.md'), design, '失败与重读不能改写设计源文件');
    assert.equal(f.requests('POST', /./).length, writesBefore, '失败与重读过程应保持只读');
    assert.equal(await f_highlighted(current), true, '重读成功后应为当前设计问题呈现淡底和左侧色条');
  } finally {
    gate.resolve();
    removeReadmeFault();
    removeDesignFault();
  }
});
