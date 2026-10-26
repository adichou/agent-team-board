import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBuild, selectVersion, VERSION } from './build-util.mjs';
import { PROJECT_ROOT } from '../utils.mjs';

/**
 * 编号：SC-BUILD-RICH-01
 * 场景：发布文档相对图片加载与失效占位。
 * 输入：【文件】合并版本，根README含./good.svg和./missing.png，good.svg有效。【界面】进入文档审查。
 * 预期：相对路径经带项目的raw端点读取，有效图显示；缺失图显示原路径占位，无裸裂图。
 * 单号：REQ-20261025-001；来源：md-rich-rules.mjs#L3-1、L3-2、L4-1
 */
test('SC-BUILD-RICH-01 相对图片与失败占位', { timeout: 30_000 }, async t => {
  const f = await openBuild(t, { versions: [{ ...VERSION, status: 'merged' }], seed(fs) {
    fs.writeFileSync(`${PROJECT_ROOT}/README.md`, '# 图片\n\n![有效图](./good.svg)\n\n![失效图](./missing.png)\n');
    fs.writeFileSync(`${PROJECT_ROOT}/good.svg`, '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="red"/></svg>');
  } });
  await selectVersion(f);
  await f.page.locator('[data-step="docs"]').click();
  await f.page.locator('[data-pf-review]').click();
  await expect(f.page.locator('#bldReviewWrap img[alt="有效图"]')).toBeVisible();
  await expect(f.page.locator('#bldReviewWrap img[alt="有效图"]')).toHaveAttribute('src', /\/api\/fs\/raw\?/);
  await expect(f.page.locator('#bldReviewWrap .md-img-fallback')).toContainText('missing.png');
  await expect(f.page.locator('#bldReviewWrap img[alt="失效图"]')).toHaveCount(0);
  assert.ok(f.requests('GET', '/api/fs/raw').length >= 2, '图片应走真实文件读取端点');
});
