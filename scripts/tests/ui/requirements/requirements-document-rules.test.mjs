// 本文件原含 SC-REQ-DOC-01/02/03（文档右键「💬 讨论」复制讨论引用的块行号/选区/路径矩阵）。
// REQ-20261201-005 删讨论模块时按「入口不复存在」一并删除了这三个用例，但该前提对右键入口
// 不成立——引用是复制给 Agent 会话的一段文字，不依赖看板内讨论模块；BUG-20261204-009 已恢复
// 该入口，行号/选区/路径矩阵由该单的 doc-ctx-menu-bug-20261204-009.test.mjs（SC-01～SC-06）
// 按当前文档结构重新登记承接，旧例不在此恢复；演示链接与截图灯箱是被保留功能，用例继续守护。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openReqBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_openItem, i_drawerTab, i_SEL } from '../../lib/req-selectors.mjs';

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
