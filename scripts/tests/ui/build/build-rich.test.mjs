// 版本富文本（发布文档审查弹层的图片渲染）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：相对路径图片经带项目的 raw 端点读取、失效图片原路径
// 占位不裸裂。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按
// 「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_selectVersion, i_VERSION } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

/** 场景：发布文档相对图片走真实 raw 端点加载，失效图片显示原路径占位而非裸裂图。单号 REQ-20261025-001（来源 md-rich-rules.mjs#L3-1、L3-2、L4-1）。 单号 REQ-20260921-011（来源 req-20260921-011.test.mjs）。 */
test('SC-BUILD-RICH-01 相对图片与失败占位', async function test_SC_BUILD_RICH_01_相对图片与失败占位(t) {
  // 输入：合并版本；根 README 含有效图 good.svg 与缺失图 missing.png 的相对引用
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, status: 'merged' }], seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# 图片\n\n![有效图](./good.svg)\n\n![失效图](./missing.png)\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/good.svg`, '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="red"/></svg>');
  } });
  await i_selectVersion(f);
  await f.page.locator('[data-step="docs"]').click();
  // 等发布流程数据就绪再点审查：审查按钮恒渲染，但 pf 未就绪时 openReview 只弹 toast 不开
  // 弹窗——串行下点击通常跑赢数据加载，高负载（并行跑批 / 慢机）会输掉竞态；语言集输入框
  // 仅在 phase==='ready' 时可编辑，以其作为就绪信号（重负载实测就绪可达 19s，放宽到 30s）
  await expect(f.page.locator('#bldDocLangs'), "SC-BUILD-RICH-01 相对图片与失败占位：f.page.locator('#bldDocLangs')").toBeEnabled({ timeout: 30_000 });
  await f.page.locator('[data-pf-review]').click();
  // 预期 1：有效图经 /api/fs/raw 真实读取并展示
  await expect(f.page.locator('#bldReviewWrap img[alt="有效图"]'), "有效图经 /api/fs/raw 真实读取并展示：f.page.locator('#bldReviewWrap img[alt=\"有效图\"]')").toBeVisible({ timeout: 15_000 });
  await expect(f.page.locator('#bldReviewWrap img[alt="有效图"]'), "有效图经 /api/fs/raw 真实读取并展示：f.page.locator('#bldReviewWrap img[alt=\"有效图\"]')").toHaveAttribute('src', /\/api\/fs\/raw\?/);
  // 预期 2：缺失图显示原路径占位、不渲染 img（无裸裂图）
  await expect(f.page.locator('#bldReviewWrap .md-img-fallback'), "缺失图显示原路径占位、不渲染 img（无裸裂图）：f.page.locator('#bldReviewWrap .md-img-fallback')").toContainText('missing.png', { timeout: 10_000 });
  await expect(f.page.locator('#bldReviewWrap img[alt="失效图"]'), "缺失图显示原路径占位、不渲染 img（无裸裂图）：f.page.locator('#bldReviewWrap img[alt=\"失效图\"]')").toHaveCount(0);
  // 预期 3：图片确实走真实文件读取端点
  assert.ok(f.requests('GET', '/api/fs/raw').length >= 2, '图片应走真实文件读取端点');
});

/**
 * 场景：正式发布文档的相对图片归一、越界拒绝和失败文案中英往返。
 * 输入：【文件】README含./、裸文件、子目录../及../../图片；根目录good.svg；【网络】挂起真实raw响应；【界面】审查文档，放行后切语言往返。
 * 预期：相对URL按路径轻归一并绑定项目，懒加载且标记；三种合法写法真实加载，越界明确占位并保留路径；切换语言后重新打开的占位采用当前语言，不改文档。
 * 单号：REQ-20261031-004；来源md-rich-rules.mjs#L2-1、L3-1、L3-2。
 */
test('SC-BUILD-RICH-02 相对路径矩阵与占位双语', async function test_SC_BUILD_RICH_02_相对路径矩阵与占位双语(t) {
  // 输入：【文件】README含./、裸文件、子目录../及../../图片；根目录good.svg；【网络】挂起真实raw响应；【界面】审查文档，放行后切语言往返。
  const gate = Promise.withResolvers();
  const forms = [['dot', './good.svg', 'good.svg'], ['bare', 'good.svg', 'good.svg'], ['parent', 'assets/../good.svg', 'good.svg'], ['escape', '../../../outside.svg', '../../../outside.svg']];
  const text = '# 路径矩阵\n\n' + forms.map(([alt, src]) => `![${alt}](${src})`).join('\n\n');
  const f = await i_openBuild(t, { versions: [{ ...i_VERSION, status: 'merged' }], seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, text);
    fs.writeFileSync(`${i_PROJECT_ROOT}/good.svg`, '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16"/></svg>');
  }, faults: [{ method: 'GET', path: '/api/fs/raw', phase: 'response', wait: gate.promise }] });
  try {
    await i_selectVersion(f); await f.page.locator('[data-step="docs"]').click(); await expect(f.page.locator('#bldDocLangs'), "SC-BUILD-RICH-02 相对路径矩阵与占位双语：f.page.locator('#bldDocLangs')").toBeEnabled();
    await f.page.locator('[data-pf-review]').click();
    for (const [alt, , rel] of forms) {
      const image = f.page.locator(`#bldReviewWrap img[alt="${alt}"]`);
      await expect(image, "SC-BUILD-RICH-02 相对路径矩阵与占位双语：image").toHaveAttribute('loading', 'lazy'); await expect(image, "SC-BUILD-RICH-02 相对路径矩阵与占位双语：image").toHaveAttribute('data-md-rich', '1');
      const url = new URL(await image.getAttribute('src'), f.page.url());
      assert.equal(url.pathname, '/api/fs/raw', '正式文档应使用项目文件读取端点');
      assert.equal(url.searchParams.get('path'), rel, '相对路径应轻归一，越界部分交端点拒绝');
      assert.equal(url.searchParams.get('project'), i_PROJECT_ROOT, '图片应绑定真实项目');
    }
    gate.resolve();
    for (const alt of ['dot', 'bare', 'parent']) await expect.poll(() => f.page.locator(`#bldReviewWrap img[alt="${alt}"]`).evaluate(el => el.naturalWidth), { message: "SC-BUILD-RICH-02 相对路径矩阵与占位双语：() => f.page.locator(`#bldReviewWrap img[alt=\"${alt}\"]`).evaluate(el => el.naturalWidth)" }).toBe(16);
    const fallback = f.page.locator('#bldReviewWrap .md-img-fallback');
    await expect(fallback, "SC-BUILD-RICH-02 相对路径矩阵与占位双语：fallback").toContainText('图片 ../../../outside.svg 无法加载');
    await f.page.locator('[data-review-close]').first().click();
    await f.page.locator('#btnLang').click(); await f.page.locator('[data-pf-review]').click();
    await expect(fallback, "SC-BUILD-RICH-02 相对路径矩阵与占位双语：fallback").toContainText('failed to load');
    await expect(fallback, "SC-BUILD-RICH-02 相对路径矩阵与占位双语：fallback").toContainText('../../../outside.svg');
    await f.page.locator('[data-review-close]').first().click();
    await f.page.locator('#btnLang').click(); await f.page.locator('[data-pf-review]').click();
    await expect(fallback, "SC-BUILD-RICH-02 相对路径矩阵与占位双语：fallback").toContainText('图片 ../../../outside.svg 无法加载');
    assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/README.md`), text, '预览和语言切换不能修改原文');
    assert.equal(f.requests('POST', /\/docs\/save/).length, 0, '图片预览不能保存文档');
  } finally { gate.resolve(); }
});
