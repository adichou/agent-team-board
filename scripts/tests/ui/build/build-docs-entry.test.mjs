// 构建页「文档与翻译」步骤入口浏览器功能用例：AI 总结 / AI 翻译提示词预览默认折叠且复制
// 按钮可达（REQ-20260921-007）、页面无「AI 写作」残留；完结对核对话框整体移除后无残留元素、
// 校对能力由 ③ 入口与右侧建议栏承载不回退（REQ-20260924-003）。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openDocuments } from '../../lib/lite-build-util.mjs';
import { i_clipboard } from '../../lib/lite-board.mjs';

const f_DEFAULT_DOCS = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];

/** 输入：审查对话框中逐文件通过默认语言五份文档（解锁校对 / 翻译提交门禁）。 */
async function f_approveDefaultDocs(f) {
  await f.page.locator('[data-pf-review]').click();
  for (const file of f_DEFAULT_DOCS) {
    await f.page.locator(`[data-review-tab="${file.replace('.md', '')}"]`).click();
    await f.page.locator(`[data-review-approve="${file}"]`).click();
    await expect(f.page.locator(`[data-review-approve="${file}"]`), "检查当前操作结果：f.page.locator(`[data-review-approve=\"${file}\"]`)").toContainText('已审核');
  }
  await f.page.locator('[data-review-close], #bldReviewClose').first().click();
}

/** 场景：提示词预览默认折叠且复制可达——① AI 总结触发的提示词框（details.bld-docs-prompt-box）
 * 默认不带 open（复制按钮随宿主折叠，展开即可达），展开后提示词全文 textarea 与复制按钮可见；
 * 发布页无「AI 写作」旧文案。 单号 REQ-20260921-007（来源 req-20260921-007.test.mjs）。 */
test('SC-BUILD-DE-01 提示词预览默认折叠无旧文案', async function test_SC_BUILD_DE_01_提示词预览默认折叠无旧文案(t) {
  // 输入：已合并版本进入文档与翻译步，点 ① AI 总结
  const f = await i_openDocuments(t);
  await f.page.locator('[data-pf-summary]').click();
  // 预期 1：提示词框已出现且默认折叠（details 无 open）
  const boxes = f.page.locator('details.bld-docs-prompt-box');
  await expect(boxes.first(), "提示词框已出现且默认折叠（details 无 open）：boxes.first()").toBeAttached();
  const openCount = await boxes.evaluateAll((els) => els.filter((el) => el.open).length);
  assert.equal(openCount, 0, '提示词预览应默认折叠（不带 open）');
  // 输入：展开总结提示词框
  const summaryBox = f.page.locator('details.bld-docs-prompt-box:has([data-pf-copy-prompt]) textarea.bld-docs-prompt');
  await summaryBox.locator('xpath=ancestor::details').locator('summary').click();
  // 预期 2：展开后提示词全文 textarea 与复制提示词按钮可见可达
  await expect(summaryBox, "展开后提示词全文 textarea 与复制提示词按钮可见可达：summaryBox").toBeVisible();
  await expect(f.page.locator('[data-pf-copy-prompt]'), "展开后提示词全文 textarea 与复制提示词按钮可见可达：f.page.locator('[data-pf-copy-prompt]')").toBeVisible();
  // 预期 3：发布页无「AI 写作」旧文案残留
  await expect(f.page.locator('#buildView'), "发布页无「AI 写作」旧文案残留：f.page.locator('#buildView')").not.toContainText('AI 写作');
});

/** 场景：完结对核对话框整体移除无残留——文档与翻译步（含 AI 总结运行前后）不渲染
 * data-pf-finalize / data-pf-checks 与「确认完结」等完结对核元素。
 * 单号 REQ-20260924-003（来源 req-20260924-003.test.mjs）。 */
test('SC-BUILD-DE-02 完结对核对话框无残留', async function test_SC_BUILD_DE_02_完结对核对话框无残留(t) {
  // 输入：进入文档与翻译步并触发一次 AI 总结（覆盖按钮区重渲染前后两个时点）
  const f = await i_openDocuments(t);
  await f.page.locator('[data-pf-summary]').click();
  await expect(f.page.locator('[data-pf-copy-prompt]').first(), "SC-BUILD-DE-02 完结对核对话框无残留：f.page.locator('[data-pf-copy-prompt]').first()").toBeAttached();
  // 预期：完结对核元素零残留
  await expect(f.page.locator('[data-pf-finalize]'), "完结对核元素零残留：f.page.locator('[data-pf-finalize]')").toHaveCount(0);
  await expect(f.page.locator('[data-pf-checks]'), "完结对核元素零残留：f.page.locator('[data-pf-checks]')").toHaveCount(0);
  await expect(f.page.locator('#buildView'), "完结对核元素零残留：f.page.locator('#buildView')").not.toContainText('确认完结');
  await expect(f.page.locator('#buildView'), "完结对核元素零残留：f.page.locator('#buildView')").not.toContainText('运行自动检查');
});

/** 场景：校对能力不随对话框移除——默认语言过审后 ③ AI 校对入口真实可用（提示词复制进
 * 剪贴板并出成功回执），右侧校对建议栏（docscheck 结果唯一呈现位）常驻渲染。
 * 单号 REQ-20260924-003（来源 req-20260924-003.test.mjs）。 */
test('SC-BUILD-DE-03 校对入口与建议栏保留', async function test_SC_BUILD_DE_03_校对入口与建议栏保留(t) {
  // 输入：进入文档与翻译步，审查对话框逐文件通过默认语言五份文档
  const f = await i_openDocuments(t);
  await expect(f.page.locator('.bld-docs-chk'), "SC-BUILD-DE-03 校对入口与建议栏保留：f.page.locator('.bld-docs-chk')").toBeVisible();
  await expect(f.page.locator('.bld-docs-chk'), "SC-BUILD-DE-03 校对入口与建议栏保留：f.page.locator('.bld-docs-chk')").toContainText('校对建议');
  await f_approveDefaultDocs(f);
  // 输入：点击 ③ AI 校对（复制校对提示词）
  await f.page.locator('[data-pf-proofstep]').click();
  // 预期 1：成功回执出现（校对启动并复制）
  await expect(f.page.locator('#toast'), "成功回执出现（校对启动并复制）：f.page.locator('#toast')").toContainText('AI 校对提示词已复制');
  // 预期 2：校对提示词写入剪贴板
  await expect.poll(() => i_clipboard(f), { timeout: 5000 , message: "校对提示词写入剪贴板：() => t_clipboard(f)"}).toContain('校对');
});
