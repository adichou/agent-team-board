// 版本富文本（发布文档审查弹层的图片渲染）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：相对路径图片经带项目的 raw 端点读取、失效图片原路径
// 占位不裸裂。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按
// 「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBuild, selectVersion, VERSION } from './lite-build-util.mjs';
import { PROJECT_ROOT } from '../lite-board.mjs';

/** 场景：发布文档相对图片走真实 raw 端点加载，失效图片显示原路径占位而非裸裂图。单号 REQ-20261025-001（来源 md-rich-rules.mjs#L3-1、L3-2、L4-1）。 单号 REQ-20260921-011（来源 req-20260921-011.test.mjs）。 */
test('SC-BUILD-RICH-01 相对图片与失败占位', async t => {
  // 输入：合并版本；根 README 含有效图 good.svg 与缺失图 missing.png 的相对引用
  const f = await openBuild(t, { versions: [{ ...VERSION, status: 'merged' }], seed(fs) {
    fs.writeFileSync(`${PROJECT_ROOT}/README.md`, '# 图片\n\n![有效图](./good.svg)\n\n![失效图](./missing.png)\n');
    fs.writeFileSync(`${PROJECT_ROOT}/good.svg`, '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="red"/></svg>');
  } });
  await selectVersion(f);
  await f.page.locator('[data-step="docs"]').click();
  // 等发布流程数据就绪再点审查：审查按钮恒渲染，但 pf 未就绪时 openReview 只弹 toast 不开
  // 弹窗——串行下点击通常跑赢数据加载，高负载（并行跑批 / 慢机）会输掉竞态；语言集输入框
  // 仅在 phase==='ready' 时可编辑，以其作为就绪信号（重负载实测就绪可达 19s，放宽到 30s）
  await expect(f.page.locator('#bldDocLangs')).toBeEnabled({ timeout: 30_000 });
  await f.page.locator('[data-pf-review]').click();
  // 预期 1：有效图经 /api/fs/raw 真实读取并展示
  await expect(f.page.locator('#bldReviewWrap img[alt="有效图"]')).toBeVisible({ timeout: 15_000 });
  await expect(f.page.locator('#bldReviewWrap img[alt="有效图"]')).toHaveAttribute('src', /\/api\/fs\/raw\?/);
  // 预期 2：缺失图显示原路径占位、不渲染 img（无裸裂图）
  await expect(f.page.locator('#bldReviewWrap .md-img-fallback')).toContainText('missing.png', { timeout: 10_000 });
  await expect(f.page.locator('#bldReviewWrap img[alt="失效图"]')).toHaveCount(0);
  // 预期 3：图片确实走真实文件读取端点
  assert.ok(f.requests('GET', '/api/fs/raw').length >= 2, '图片应走真实文件读取端点');
});
