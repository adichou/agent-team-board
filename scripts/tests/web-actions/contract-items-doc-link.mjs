import '../../web/doc-view.js';
import assert from 'node:assert/strict';
import { bootBoardActionEnvironment, runCases } from './utils.mjs';

// 条目文档链接 / 截图接管的 action 口径行为用例（自 item-demo-link U4、item-shot-ui U6 移植）：
// linkupDocDemo / linkupDocImages 已收归 items action（BUG-20260908-021 / REQ-20260909-009），
// 此处直调真实导出，DOM 以最小替身表达（锚点 / 图片元素满足 getAttribute / addEventListener 契约）。
// 点击预检 guardDemoLinkClick 依赖 window.open / 浏览器导航语义，留 View 侧用例（item-demo-link U5）。

const anchor = (href) => {
  const el = {
    href, target: '', rel: '', title: '', listeners: {},
    getAttribute: (k) => (k === 'href' ? href : null),
  };
  el.addEventListener = (type, handler) => { el.listeners[type] = handler; };
  return el;
};

const image = (src) => ({
  src, listeners: {}, removed: null,
  classList: { add() {} },
  getAttribute: (k) => (k === 'src' ? src : null),
  addEventListener(type, handler) { this.listeners[type] = handler; },
  replaceWith(el) { this.removed = el; },
});

/**
 * 场景：linkupDocDemo 链接形态取舍（业务口径：单文件名 .html/.htm 才接管）。
 * 输入：含 ./ 前缀、裸文件名、.htm、http 绝对、# 锚点、子目录、越出目录、根相对、空串、
 *   非 html 后缀、带查询串共十一种形态的文档容器。
 * 预期：前三类改写到 /api/item/<id>/demo/<name> 并携带 project 查询参数、新标签 + noopener、
 *   挂 click 预检；其余形态 href 原值保留且不挂预检。
 * 单号：BUG-20260908-021（移植自 item-demo-link U4）
 */
async function demoLinkForms() {
  const environment = await bootBoardActionEnvironment();
  try {
    const items = globalThis.ATBDocView;
    const links = {
      dot: anchor('./ui-demo.html'),
      bare: anchor('ui-demo.html'),
      htm: anchor('layout-demo.htm'),
      http: anchor('https://example.com/page.html'),
      anchor: anchor('#section'),
      subdir: anchor('sub/page.html'),
      parent: anchor('../other.html'),
      rootAbs: anchor('/abs.html'),
      empty: anchor(''),
      md: anchor('./notes.md'),
      query: anchor('ui-demo.html?x=1'),
    };
    const view = { querySelectorAll: (sel) => (sel === 'a[href]' ? Object.values(links) : []) };
    items.linkupDocDemo({ state: { project: '/mock/project' }, items: environment.exports.items }, view, 'REQ-20260908-026');

    const rewritten = (a) => decodeURIComponent(a.href);
    assert.match(rewritten(links.dot), /\/api\/item\/REQ-20260908-026\/demo\/ui-demo\.html\?project=/, './ 前缀应改写并带 project');
    assert.match(rewritten(links.bare), /\/demo\/ui-demo\.html/, '裸文件名同样接管');
    assert.match(rewritten(links.htm), /\/demo\/layout-demo\.htm\?/, '.htm 后缀同样接管');
    for (const a of [links.dot, links.bare, links.htm]) {
      assert.equal(a.target, '_blank', '接管链接应新标签打开');
      assert.match(a.rel, /noopener/, '接管链接应带 noopener');
      assert.equal(typeof a.listeners.click, 'function', '接管链接应挂 click 预检监听（BUG-20260909-005）');
    }
    for (const [key, a] of Object.entries(links)) {
      if (['dot', 'bare', 'htm'].includes(key)) continue;
      assert.equal(a.href, a.getAttribute('href'), `${key} 应保持原值不接管`);
      assert.equal(a.target, '', `${key} 不应设 target`);
      assert.equal(a.listeners.click, undefined, `${key} 不应挂预检监听`);
    }
    console.log('✓ linkupDocDemo：单文件名 .html/.htm 接管改写，其余形态原值保留');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：linkupDocImages 截图接管（业务口径：attachments/ 单文件名才接管）。
 * 输入：带编码空格的相对引用、./ 前缀、子目录、https、data:、根相对六种图片。
 * 预期：前两类改写为 /api/item/<id>/attachment/<name>（解码后重编码）并携带 project、
 *   lazy 加载、doc-shot 类；点击挂灯箱显示（#oncallLightbox 由替身文档提供）；后四类原值保留；
 *   error 事件就地替换为「无法加载」占位说明。
 * 单号：REQ-20260909-009（移植自 item-shot-ui U6）
 */
async function docImageForms() {
  const environment = await bootBoardActionEnvironment();
  try {
    const items = globalThis.ATBDocView;
    const lightboxImg = { src: '' };
    const lightbox = {
      querySelector: (sel) => (sel === 'img' ? lightboxImg : null),
      classList: { remove() {}, add() {}, contains: () => true },
    };
    const document = {
      querySelector: (sel) => (sel === '#oncallLightbox' ? lightbox : null),
      createElement: () => ({ className: '', textContent: '' }),
    };
    const rel = image('attachments/a%20b.png');
    const relDot = image('./attachments/c.png');
    const sub = image('attachments/sub/d.png');
    const http = image('https://x.test/a.png');
    const data = image('data:image/png;base64,QUJD');
    const rootAbs = image('/static/a.png');
    const view = { querySelectorAll: (sel) => (sel === 'img' ? [rel, relDot, sub, http, data, rootAbs] : []) };
    // 文档对象经 components.doc 注入（浏览器缺省用全局 document；VM 用例显式提供）
    items.linkupDocImages({ state: { project: '/mock/project' }, doc: document, items: environment.exports.items }, view, 'REQ-20990101-001');

      const want = (name) => `/api/item/REQ-20990101-001/attachment/${encodeURIComponent(name)}?project=%2Fmock%2Fproject`;
      assert.equal(rel.src, want('a b.png'), '相对引用应改写为条目附件端点（解码后重编码）');
      assert.equal(relDot.src, want('c.png'), './ 前缀相对引用应接管');
      assert.equal(rel.loading, 'lazy', '接管图片应懒加载');
      assert.equal(sub.src, 'attachments/sub/d.png', '子目录形态不接管');
      assert.equal(http.src, 'https://x.test/a.png', 'http 绝对地址不接管');
      assert.equal(data.src, 'data:image/png;base64,QUJD', 'data: 不接管');
      assert.equal(rootAbs.src, '/static/a.png', '根相对路径不接管');

      rel.listeners.click();
      assert.equal(lightboxImg.src, rel.src, '点击应复用 #oncallLightbox 显示同一 URL');

      relDot.listeners.error();
      assert.ok(relDot.removed, '失败图应被替换为占位元素');
      assert.match(String(relDot.removed.textContent), /无法加载/, '占位应说明加载失败');
    console.log('✓ linkupDocImages：attachments 单文件名接管改写、灯箱接线、失败占位');
  } finally {
    await environment.dispose();
  }
}

await runCases([demoLinkForms, docImageForms]);
