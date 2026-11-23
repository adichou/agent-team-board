import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openReqBoard, i_boardData, i_item, i_clipboard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_openItem, i_drawerTab, i_SEL } from '../../lib/req-selectors.mjs';

const f_markdown = ['# 标题', '', '第一段第一行', '第一段第二行', '', '- 项目一', '- 项目二', '  ```js', '  const x = 1;', '  ```', '', '- 松散项一', '', '- 松散项二', '', '| 列A | 列B |', '| -- | -- |', '| a1 | b1 |', '', '> 引用行', '', '> 另一引用', '', '```', '代码一', '```', '', '````', '内含 ``` 三反引号', '````', '', '1. 有序项', '- 无序项', '', '---', '', '- 列表项', '懒续行段落', '', '尾段'].join('\n');

/**
 * 场景：完整Markdown块在正式文档右键菜单复制正确源行范围。
 * 输入：【文件】40行README覆盖标题、跨行段落、缩进围栏/松散列表、表格、跨空行引用、变长围栏、异族列表、分隔线和懒续行；【界面】逐块右键讨论。
 * 预期：每块行范围与原文对应，引用带真实条目路径和讨论要求，恰一个尾换行；复制不改文档或发送写请求。
 * 单号：REQ-20261031-004；来源items-doc-rules.mjs#parseAndMatch、docRefBuilding。
 */
test('SC-REQ-DOC-01 完整块形态的正式引用行号', async function test_SC_REQ_DOC_01_完整块形态的正式引用行号(t) {
  // 输入：【文件】40行README覆盖标题、跨行段落、缩进围栏/松散列表、表格、跨空行引用、变长围栏、异族列表、分隔线和懒续行；【界面】逐块右键讨论。
  const a = i_item(1, { docs: { 'README.md': f_markdown } }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id); await f.page.locator(i_drawerTab('README.md')).click();
  const blocks = [['heading', 1, 1], ['para', 3, 4], ['list', 6, 14], ['table', 16, 18], ['quote', 20, 20], ['quote', 22, 22], ['fence', 24, 26], ['fence', 28, 30], ['list', 32, 32], ['list', 33, 33], ['hr', 35, 35], ['list', 37, 38], ['para', 40, 40]];
  await expect(f.page.locator(`${i_SEL.docView} [data-doc-start]`), "SC-REQ-DOC-01 完整块形态的正式引用行号：f.page.locator(`${t_SEL.docView} [data-doc-start]`)").toHaveCount(blocks.length);
  for (const [kind, start, end] of blocks) {
    const block = f.page.locator(`${i_SEL.docView} > [data-doc-start="${start}"]`);
    await expect(block, "SC-REQ-DOC-01 完整块形态的正式引用行号：block").toHaveAttribute('data-doc-kind', kind);
    await expect(block, "SC-REQ-DOC-01 完整块形态的正式引用行号：block").toHaveAttribute('data-doc-end', String(end));
    await block.scrollIntoViewIfNeeded();
    await f.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await block.click({ button: 'right' });
    await f.page.getByRole('menuitem', { name: '💬 讨论', exact: true }).click();
    const range = start === end ? `第 ${start} 行` : `第 ${start}–${end} 行`;
    await expect.poll(() => i_clipboard(f), { message: "SC-REQ-DOC-01 完整块形态的正式引用行号：() => t_clipboard(f)" }).toContain(`${a.id} / README.md ${range}`);
    const ref = await i_clipboard(f);
    assert.ok(ref.includes(`文档：${i_PROJECT_ROOT}/agent-team-board/data/requirements/${a.id}/README.md`), '引用应使用真实项目内条目路径');
    assert.match(ref, /【讨论要求】|同轮同步执行 git commit/, '引用应包含讨论约定');
    assert.ok(ref.endsWith('\n') && !ref.endsWith('\n\n'), '复制引用以恰一个换行结束');
  }
  assert.equal(f.requests('POST', /./).length, 0, '文档引用只读不写入');
});

/**
 * 场景：正文原生选区定位精确行，列表选区使用整块范围。
 * 输入：【文件】同40行README；【界面】在已渲染文本建立浏览器原生选区（段落第二行、围栏代码、列表文本），右键讨论。
 * 预期：依次复制第4行、第25行、6–14行及所选原文，不以生产私有方法计算期望。
 * 单号：REQ-20261031-004；来源items-doc-rules.mjs#selectionLines。
 */
test('SC-REQ-DOC-02 选区精确行与整块回退', async function test_SC_REQ_DOC_02_选区精确行与整块回退(t) {
  // 输入：【文件】同40行README；【界面】在已渲染文本建立浏览器原生选区（段落第二行、围栏代码、列表文本），右键讨论。
  const a = i_item(1, { docs: { 'README.md': f_markdown } }), f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id); await f.page.locator(i_drawerTab('README.md')).click();
  for (const [start, selected, range] of [[3, '第一段第二行', '第 4 行'], [24, '代码一', '第 25 行'], [6, '项目二', '第 6–14 行']]) {
    const block = f.page.locator(`${i_SEL.docView} > [data-doc-start="${start}"]`);
    await block.scrollIntoViewIfNeeded();
    await block.evaluate((el, text) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const index = node.textContent.indexOf(text);
        if (index < 0) continue;
        const range = document.createRange(); range.setStart(node, index); range.setEnd(node, index + text.length);
        const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range); break;
      }
    }, selected);
    const point = await f.page.evaluate(() => {
      const box = window.getSelection().getRangeAt(0).getBoundingClientRect();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    });
    await f.page.mouse.click(point.x, point.y, { button: 'right' });
    await f.page.getByRole('menuitem', { name: '💬 讨论', exact: true }).click();
    await expect.poll(() => i_clipboard(f), { message: "SC-REQ-DOC-02 选区精确行与整块回退：() => t_clipboard(f)" }).toContain(`${a.id} / README.md ${range}`);
    assert.ok((await i_clipboard(f)).includes(`原文：\n${selected}`), '引用应保留所选原文');
  }
  assert.equal(f.requests('POST', /./).length, 0, '选区引用不能保存或创建条目');
});

/**
 * 场景：需求、独立Bug和归属Bug的引用均使用各自真实路径。
 * 输入：【文件】三种目录的README；【界面】逐项打开文档，无选区右键第一行复制讨论引用。
 * 预期：三种目录路径准确，单行无区间符、无所选原文段，Bug单同样附带讨论约定。
 * 单号：REQ-20261031-004；来源items-doc-rules.mjs#docRefBuilding。
 */
test('SC-REQ-DOC-03 引用路径的需求与两类Bug矩阵', async function test_SC_REQ_DOC_03_引用路径的需求与两类Bug矩阵(t) {
  // 输入：【文件】三种目录的README；【界面】逐项打开文档，无选区右键第一行复制讨论引用。
  const req = i_item(1), standalone = i_item(2, { id: 'BUG-20261001-002', type: 'bug' }), nested = i_item(3, { id: 'BUG-20261001-003', type: 'bug', parent: req.id });
  const f = await i_openReqBoard(t, i_boardData({ items: [req, standalone], seed(fs) {
    fs.writeFileSync(`${i_BOARD_ROOT}/data/requirements/${req.id}/bugs/${nested.id}/README.md`, `# ${nested.id}\n\n## 描述\n\n归属Bug正文\n`);
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${nested.id}.json`, JSON.stringify(nested));
  } }));
  for (const [a, directory] of [[req, `requirements/${req.id}`], [standalone, `bugs/${standalone.id}`], [nested, `requirements/${req.id}/bugs/${nested.id}`]]) {
    await i_openItem(f, a.id); await f.page.locator(i_drawerTab('README.md')).click();
    await f.page.evaluate(() => window.getSelection().removeAllRanges());
    await f.page.locator(`${i_SEL.docView} > [data-doc-start="1"]`).click({ button: 'right' });
    await f.page.getByRole('menuitem', { name: '💬 讨论', exact: true }).click();
    await expect.poll(() => i_clipboard(f), { message: "SC-REQ-DOC-03 引用路径的需求与两类Bug矩阵：() => t_clipboard(f)" }).toContain(`${a.id} / README.md 第 1 行`);
    const ref = await i_clipboard(f);
    assert.ok(ref.includes(`${i_PROJECT_ROOT}/agent-team-board/data/${directory}/README.md`), '引用路径应与实际条目目录一致');
    assert.equal(ref.includes('原文：'), false, '无选区引用不添加原文段');
    assert.match(ref, /【讨论要求】/, '所有条目类型均包含讨论要求');
  }
});

/**
 * 场景：正式文档仅接管单文件html/htm演示链接，其他形态保留原行为。
 * 输入：【文件】README含11种链接形态及两个演示文件；【界面】查看所有链接并实际打开三种受支持写法。
 * 预期：./、裸文件和htm均绑定本条目/项目、新标签和noopener；其余不改写；实际演示可读且opener为空，浏览零写。
 * 单号：REQ-20261031-004；来源items-doc-link.mjs#demoLinkForms。
 */
test('SC-REQ-DOC-04 演示链接完整形态矩阵', async function test_SC_REQ_DOC_04_演示链接完整形态矩阵(t) {
  // 输入：【文件】README含11种链接形态及两个演示文件；【界面】查看所有链接并实际打开三种受支持写法。
  const forms = [['dot', './ui-demo.html'], ['bare', 'ui-demo.html'], ['htm', 'layout-demo.htm'], ['http', 'https://example.com/page.html'], ['anchor', '#section'], ['subdir', 'sub/page.html'], ['parent', '../../other.html'], ['root', '/abs.html'], ['empty', ''], ['markdown', './notes.md'], ['query', 'ui-demo.html?x=1']];
  const a = i_item(1, { docs: { 'README.md': '# 链接矩阵\n\n' + forms.map(([label, href]) => `[${label}](${href})`).join('\n\n'), 'ui-demo.html': '<h1>真实演示内容</h1>', 'layout-demo.htm': '<h1>真实演示内容</h1>' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_openItem(f, a.id); await f.page.locator(i_drawerTab('README.md')).click();
  for (const [index, [label, href]] of forms.entries()) {
    const link = f.page.locator(i_SEL.docView).getByRole('link', { name: label, exact: true });
    if (index < 3) {
      const name = index === 2 ? 'layout-demo.htm' : 'ui-demo.html';
      const rewritten = new URL(await link.getAttribute('href'), f.page.url());
      assert.equal(rewritten.pathname, `/api/item/${a.id}/demo/${name}`, '演示应绑定本条目文件');
      assert.equal(rewritten.searchParams.get('project'), i_PROJECT_ROOT, '演示应绑定当前项目');
      await expect(link, "SC-REQ-DOC-04 演示链接完整形态矩阵：link").toHaveAttribute('target', '_blank');
      await expect(link, "SC-REQ-DOC-04 演示链接完整形态矩阵：link").toHaveAttribute('rel', /noopener/);
      const opened = f.context.waitForEvent('page'); await link.click(); const popup = await opened;
      try {
        await expect(popup.getByRole('heading', { name: '真实演示内容' }), "SC-REQ-DOC-04 演示链接完整形态矩阵：popup.getByRole('heading', { name: '真实演示内容' })").toBeVisible();
        assert.equal(await popup.evaluate(() => window.opener), null, '演示标签不能取得看板引用');
      } finally { await popup.close(); }
    } else {
      await expect(link, "SC-REQ-DOC-04 演示链接完整形态矩阵：link").toHaveAttribute('href', href);
      assert.equal(await link.getAttribute('target'), null, '不支持的形态不强制新标签');
    }
  }
  assert.equal(f.requests('POST', /./).length, 0, '链接浏览和演示预检不能改文件');
});

/**
 * 场景：文档截图只接管attachments单文件名，支持编码空格、懒加载、灯箱与真实404占位。
 * 输入：【文件】a b.png有效PNG，c.png缺失；README另有子目录、HTTPS回环、data和根相对图片；【界面】查看两种接管URL、点击放大，再释放缺失图片响应。
 * 预期：前两种正确改写并lazy，灯箱复用同URL；其他形态不改为条目附件，外链失败展示原地址；缺失图明确无法加载。
 * 单号：REQ-20261031-004；来源items-doc-link.mjs#docImageForms。
 */
test('SC-REQ-DOC-05 截图形态灯箱与失败占位', async function test_SC_REQ_DOC_05_截图形态灯箱与失败占位(t) {
  // 输入：【文件】a b.png有效PNG，c.png缺失；README另有子目录、HTTPS回环、data和根相对图片；【界面】查看两种接管URL、点击放大，再释放缺失图片响应。
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jGd0AAAAASUVORK5CYII=', 'base64');
  const untouched = ['attachments/sub/d.png', 'https://127.0.0.1:1/a.png', `data:image/png;base64,${png.toString('base64')}`, '/static/a.png', '#anchor'];
  const a = i_item(1, { docs: { 'README.md': '# 截图矩阵\n\n![rel](attachments/a%20b.png)\n\n![dot](./attachments/c.png)\n\n' + untouched.map((src, n) => `![keep${n}](${src})`).join('\n\n') } });
  const gate = Promise.withResolvers();
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) { fs.writeFileSync(`${i_BOARD_ROOT}/data/requirements/${a.id}/attachments/a b.png`, png); }, faults: [`/api/item/${a.id}/attachment/c.png`, '/attachments/sub/d.png', '/static/a.png'].map(path => ({ method: 'GET', path, phase: 'response', wait: gate.promise, once: true })) }));
  try {
    await i_openItem(f, a.id); await f.page.locator(i_drawerTab('README.md')).click();
    for (const [alt, name] of [['rel', 'a b.png'], ['dot', 'c.png']]) {
      const image = f.page.locator(`${i_SEL.docView} img[alt="${alt}"]`);
      const url = new URL(await image.getAttribute('src'), f.page.url());
      assert.equal(decodeURIComponent(url.pathname), `/api/item/${a.id}/attachment/${name}`, '接管URL应解码再按文件名编码');
      assert.equal(url.searchParams.get('project'), i_PROJECT_ROOT, '截图应绑定当前项目');
      await expect(image, "SC-REQ-DOC-05 截图形态灯箱与失败占位：image").toHaveAttribute('loading', 'lazy');
    }
    for (const [index, src] of untouched.entries()) {
      if (index === 1 || index === 4) await expect(f.page.locator(`${i_SEL.docView} .md-img-fallback`).filter({ hasText: src }), "SC-REQ-DOC-05 截图形态灯箱与失败占位：f.page.locator(`${t_SEL.docView} .md-img-fallback`).filter({ hasText: src })").toContainText(src);
      else await expect(f.page.locator(`${i_SEL.docView} img[alt="keep${index}"]`), "SC-REQ-DOC-05 截图形态灯箱与失败占位：f.page.locator(`${t_SEL.docView} img[alt=\"keep${index}\"]`)").toHaveAttribute('src', src);
    }
    const image = f.page.locator(`${i_SEL.docView} img[alt="rel"]`);
    const url = await image.getAttribute('src'); await image.click();
    await expect(f.page.locator('#oncallLightbox'), "SC-REQ-DOC-05 截图形态灯箱与失败占位：f.page.locator('#oncallLightbox')").toBeVisible();
    await expect(f.page.locator('#oncallLightbox img'), "SC-REQ-DOC-05 截图形态灯箱与失败占位：f.page.locator('#oncallLightbox img')").toHaveAttribute('src', url);
    gate.resolve();
    await expect(f.page.locator(i_SEL.docView), "SC-REQ-DOC-05 截图形态灯箱与失败占位：f.page.locator(t_SEL.docView)").toContainText('截图 c.png 无法加载');
    assert.equal(f.requests('POST', /./).length, 0, '截图浏览不能写文件或创建条目');
  } finally { gate.resolve(); }
});
