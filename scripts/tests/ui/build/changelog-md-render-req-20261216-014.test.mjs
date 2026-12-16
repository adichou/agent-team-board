// REQ-20261216-014 发布版本变更记录 markdown 渲染（页面契约）：真实页面与生产前后端的黑盒
// 用例，经 lite 链装配（spawn atb serve + 共享浏览器）。覆盖：基本信息页签的变更记录引用块
// 按 markdown 渲染——标题/粗体/行内代码/链接/列表渲染为对应元素、源码记号不再当正文显示
// （SPEC-01）；渲染沿用看板净化口径——script 元素整体剥离、on* 事件属性剥离、普通 HTML
// 保留展示（SPEC-02）。
// 实现前红灯：引用块仍是纯文本 <pre class="bld-changelog-quote">（内无任何渲染元素，
// ** 与 ## 等源码记号原样显示）。断言一律用 node:assert（带诊断消息），失败即 ERR_ASSERTION。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

// 等详情区渲染落定：首屏 loading（.rel-loading）结束后 .rel-detail 才出现，
// 点版本页签前先等就绪，避免与 loading 态竞争。
async function f_waitDetailReady(f) {
  await f.page.locator('#buildView .rel-detail').waitFor();
}

// 选中示例版本并进入基本信息页签，返回变更记录引用块定位器。引用块元素只在段落读取完成、
// 内容同步渲染后才出现在 DOM，因此其可见即代表后续元素计数与文本读取稳定。
async function f_openInfoQuote(f) {
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="info"]').click();
  const quote = f.page.locator('.bld-changelog-quote');
  await expect(quote, '变更记录引用块应出现在基本信息页签').toBeVisible();
  return quote;
}

/** 场景：发布版本基本信息页签的变更记录引用块按 markdown 渲染（SPEC-01）。
 * 输入：【数据】项目根 CHANGELOG.md 含 2.0.2 段（二级标题、粗体、行内代码、链接、两条列表
 * 项）与 2.0.1 旧段；版本计划 BLD-20261008-001（版本号 2.0.2）；【操作】打开发布模块，选中
 * 2.0.2 版本进入基本信息页签，读引用块的渲染元素与可见文本。
 * 预期 1：引用块出现渲染后的元素——版本标题为 h2 且含「2.0.2 示例版本」、粗体为 strong 且
 * 文本「重点修复」、行内代码为 code 且文本「atb report」、链接为带正确地址的 a 恰一个、两条
 * 列表项为 li 且顺序一致；
 * 预期 2：引用块可见文本不再包含 markdown 源码记号（** 与 ## ）。
 * 单号：REQ-20261216-014
 */
test('SC-01 变更记录引用块按 markdown 渲染', async function testChangelogQuoteRendersMarkdown(t) {
  // 输入：种子 CHANGELOG.md（2.0.2 段含各类 markdown 元素）并打开发布模块
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2', name: '示例版本' }],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新日志\n\n## 2.0.2 示例版本\n\n本版包含**重点修复**与 `atb report` 改进，详见[发布说明](https://example.com/release)。\n\n- 修复示例问题一\n- 修复示例问题二\n\n## 2.0.1 旧版本\n\n- 旧内容\n');
    },
  });
  await f_waitDetailReady(f);
  const quote = await f_openInfoQuote(f);
  // 预期 1：markdown 语义渲染为对应元素（引用块可见即内容已同步渲染完成，按元素计数钉住）
  const counts = {
    h2: await quote.locator('h2').count(),
    strong: await quote.locator('strong').count(),
    code: await quote.locator('code').count(),
    link: await quote.locator('a[href="https://example.com/release"]').count(),
    li: await quote.locator('li').count(),
  };
  assert.equal(counts.h2, 1, `版本标题应渲染为二级标题（h2 恰一个），实得：${counts.h2}`);
  const h2Text = await quote.locator('h2').innerText();
  assert.ok(h2Text.includes('2.0.2 示例版本'), `版本标题应含「2.0.2 示例版本」，实得：${h2Text}`);
  assert.equal(counts.strong, 1, `粗体「重点修复」应渲染为 strong 元素（恰一个），实得：${counts.strong}`);
  assert.equal(await quote.locator('strong').innerText(), '重点修复', 'strong 展示文本应为「重点修复」');
  assert.equal(counts.code, 1, `行内代码「atb report」应渲染为 code 元素（恰一个），实得：${counts.code}`);
  assert.equal(await quote.locator('code').innerText(), 'atb report', 'code 展示文本应为「atb report」');
  assert.equal(counts.link, 1, `发布说明应渲染为带正确地址的链接（恰一个），实得：${counts.link}`);
  const listTexts = (await quote.locator('li').allInnerTexts()).map((s) => s.trim());
  assert.deepEqual(listTexts, ['修复示例问题一', '修复示例问题二'], '两条变更应渲染为 li 列表项且顺序一致');
  // 预期 2：源码记号不再当正文显示
  const quoteText = await quote.innerText();
  assert.ok(!quoteText.includes('**'), `引用块不应再显示加粗记号 **，实得：${quoteText}`);
  assert.ok(!quoteText.includes('## '), `引用块不应再显示标题记号 ##，实得：${quoteText}`);
});

/** 场景：变更记录渲染沿用看板净化口径——脚本剥离、事件属性剥离、普通 HTML 保留（SPEC-02）。
 * 输入：【数据】CHANGELOG.md 2.0.2 段含 <script>window.__atbPwned = 1</script> 与
 * <b onmouseover="alert(1)">提醒事项</b>；版本计划 BLD-20261008-001（版本号 2.0.2）；
 * 【操作】进入基本信息页签，读引用块的元素与可见文本。
 * 预期 1：<b> 标签保留展示（恰一个且文本「提醒事项」），引用块内无任何带 onmouseover 事件
 * 属性的元素；
 * 预期 2：引用块内无 script 元素、可见文本不含脚本源码（__atbPwned）——脚本不进入页面、
 * 无从执行。
 * 单号：REQ-20261216-014
 */
test('SC-02 变更记录渲染净化脚本与事件属性', async function testChangelogQuoteSanitizesHtml(t) {
  // 输入：种子含内联脚本与事件属性的 CHANGELOG 段并打开发布模块
  const f = await i_openBuild(t, {
    versions: [{ ...i_VERSION, version: '2.0.2', name: '示例版本' }],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新日志\n\n## 2.0.2 示例版本\n\n<script>window.__atbPwned = 1</script>\n\n<b onmouseover="alert(1)">提醒事项</b>\n\n- 正常条目\n\n## 2.0.1 旧版本\n\n- 旧内容\n');
    },
  });
  await f_waitDetailReady(f);
  const quote = await f_openInfoQuote(f);
  // 预期 1：普通 HTML 保留展示、事件属性被剥离
  const bCount = await quote.locator('b').count();
  assert.equal(bCount, 1, `带 <b> 标签的提醒内容应保留展示（b 恰一个），实得：${bCount}`);
  assert.equal(await quote.locator('b').innerText(), '提醒事项', '<b> 展示文本应为「提醒事项」');
  const onAttrCount = await quote.locator('[onmouseover]').count();
  assert.equal(onAttrCount, 0, `引用块内不得残留 onmouseover 事件属性，实得：${onAttrCount} 个`);
  // 预期 2：脚本整体剥离、不进入页面
  const scriptCount = await quote.locator('script').count();
  assert.equal(scriptCount, 0, `引用块内不得存在 script 元素，实得：${scriptCount} 个`);
  const quoteText = await quote.innerText();
  assert.ok(!quoteText.includes('__atbPwned'), `脚本源码不应作为文本展示，实得：${quoteText}`);
});
