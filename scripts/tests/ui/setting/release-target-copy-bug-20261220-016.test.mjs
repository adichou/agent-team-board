// BUG-20261220-016 设置页「上架目标」说明文案与当前发布流程一致：真实页面与生产前后端。
// REQ-20261215-004 已删除旧五步 / 六步版本计划与「ASC 上架状态」检测项，但设置页「上架目标」
// 折叠区「各目标的具体影响」三行说明与两个选项描述仍引用旧流程——本单用例断言：
// ① App Store 行与选项描述改为当前实际（统一十三步动作清单、第⑬步按本地版本包口径完成）；
// ② NPM / 不涉及行与「不涉及」选项描述不再引用「五步」；③ 英文界面词条随新中文文案同步。
// 入口：ui 分区——经 i_openSettings 装配（spawn `atb serve` + 浏览器导航设置页），内存卷播种
// 项目 package.json；等待与断言分离（等待只用纯等待原语与 expect 可观察条件，不使用固定睡眠），
// 结果一律 node assert 断言——实现前运行应失败（有效断言红灯）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_PROJECT_ROOT, i_seedHomepageData } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

// 播种：默认看板数据 + 未配置 npm 发布的 package.json（上架目标面板常规形态：三选项可自由切换）。
function f_seedPlainPackage(fs) {
  i_seedHomepageData(fs);
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '0.1.0' }));
}

// 可观察完成信号：上架目标面板加载完成——先等面板骨架挂载，再等「正在读取上架目标…」占位从 DOM 消失。
async function f_waitReleasePanelSettled(f) {
  const panel = f.page.locator('.release-target');
  await panel.waitFor({ state: 'attached', timeout: 20_000 });
  await panel.locator('p[role="status"]', { hasText: '正在读取上架目标' }).waitFor({ state: 'detached', timeout: 20_000 });
}

// 可观察完成信号：界面语言已切到英文（#btnLang 文本变为「中」；翻译层在同一绘制内同步重译已渲染面板）。
async function f_switchLangEn(f) {
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('#btnLang'), '顶栏语言按钮应显示「中」（当前已切英文）').toHaveText('中', { timeout: 10_000 });
}

// 真实用户操作：展开「各目标的具体影响」折叠区（点击 summary）。
async function f_openFold(f) {
  await f.page.locator('.release-target details.settings-fold summary').click();
}

// 观测：折叠区三行说明的文本内容（含当前语言下已渲染的翻译结果）。
async function f_foldLines(f) {
  return f.page.locator('.release-target details.settings-fold p').allTextContents();
}

// 观测：指定上架目标单选项的描述文本（label 全文，含目标名与描述）。
async function f_optionDesc(f, value) {
  return f.page.locator('.release-target label.rt-opt')
    .filter({ has: f.page.locator(`input[name="releaseTarget"][value="${value}"]`) })
    .textContent();
}

/**
 * 场景：设置页上架目标折叠区的 App Store 说明与当前发布流程一致（页面黑盒 + 真实渲染）。
 * 输入：【文件】未配置 npm 发布的 package.json；【界面】设置 → 上架目标 → 展开「各目标的具体影响」。
 * 预期：App Store 行含「十三步」「本地版本包」表述，不再出现已退役的「六步」「ASC 上架状态」
 *       「上架区域」描述；App Store 选项描述不再引用退役的「上架检查」流程。
 * 单号：BUG-20261220-016
 */
test('SC-01 折叠区 App Store 行描述十三步清单与本地版本包口径', async function testFoldAppStoreCopyMatchesCurrentFlow(t) {
  // 输入：未配置 npm 发布的项目；打开设置 → 上架目标面板，展开折叠区
  const f = await i_openSettings(t, { seed: f_seedPlainPackage, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  await f_openFold(f);
  const lines = await f_foldLines(f);

  // 预期 1：App Store 行不再出现已退役的六步流程与检测项描述
  const appStoreLine = lines.find((l) => l.startsWith('App Store：'));
  assert.ok(appStoreLine, '装配前置：折叠区应有「App Store：」说明行');
  assert.doesNotMatch(appStoreLine, /六步/, `预期 1：App Store 行不应再出现「六步」（旧六步流程已随 REQ-20261215-004 删除），实际：${appStoreLine}`);
  assert.doesNotMatch(appStoreLine, /ASC 上架状态/, `预期 1：App Store 行不应再出现「ASC 上架状态」检测项描述（该检测项已退役），实际：${appStoreLine}`);
  assert.doesNotMatch(appStoreLine, /上架区域/, `预期 1：App Store 行不应再出现「上架区域」描述（当前版本计划无上架区域），实际：${appStoreLine}`);

  // 预期 2：与当前实际一致——发布统一执行十三步动作清单，第⑬步按本地版本包口径完成
  assert.match(appStoreLine, /十三步/, `预期 2：App Store 行应说明发布统一执行十三步动作清单，实际：${appStoreLine}`);
  assert.match(appStoreLine, /本地版本包/, `预期 2：App Store 行应说明第⑬步按本地版本包口径完成，实际：${appStoreLine}`);

  // 预期 3：App Store 选项描述不再引用退役的「上架检查」流程
  const appStoreDesc = await f_optionDesc(f, 'app-store');
  assert.ok(appStoreDesc, '装配前置：应渲染 App Store 选项描述');
  assert.doesNotMatch(appStoreDesc, /上架检查/, `预期 3：App Store 选项描述不应再引用退役的「上架检查」流程，实际：${appStoreDesc}`);
});

/**
 * 场景：折叠区 NPM / 不涉及行与「不涉及」选项描述不再引用已退役的五步流程（同区域同族过期文案一并修正）。
 * 输入：【文件】未配置 npm 发布的 package.json；【界面】设置 → 上架目标 → 展开「各目标的具体影响」。
 * 预期：折叠区全文不含「五步 / 六步」；NPM 行仍说明 npm 发布按 package.json 的 npm 发布配置启用；
 *       「不涉及」行说明第⑬步跳过发布；「不涉及」选项描述不含「五步」。
 * 单号：BUG-20261220-016
 */
test('SC-02 NPM 与不涉及行不再引用退役五步流程', async function testFoldNpmNoneCopyMatchesCurrentFlow(t) {
  // 输入：未配置 npm 发布的项目；打开设置 → 上架目标面板，展开折叠区
  const f = await i_openSettings(t, { seed: f_seedPlainPackage, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  await f_openFold(f);
  const lines = await f_foldLines(f);
  const foldText = lines.join('\n');

  // 预期 1：折叠区全文不含退役的五步 / 六步说法
  assert.doesNotMatch(foldText, /五步|六步/, `预期 1：折叠区不应再引用已退役的五步 / 六步版本计划，实际：\n${foldText}`);

  // 预期 2：NPM 行仍写清 npm 发布按 package.json 的 npm 发布配置启用
  const npmLine = lines.find((l) => l.startsWith('NPM：'));
  assert.ok(npmLine, '装配前置：折叠区应有「NPM：」说明行');
  assert.match(npmLine, /package\.json/, `预期 2：NPM 行应说明 npm 发布按 package.json 配置启用，实际：${npmLine}`);
  assert.match(npmLine, /npm 发布配置/, `预期 2：NPM 行应说明 npm 发布配置语义，实际：${npmLine}`);

  // 预期 3：「不涉及」行说明第⑬步跳过发布
  const noneLine = lines.find((l) => l.startsWith('不涉及：'));
  assert.ok(noneLine, '装配前置：折叠区应有「不涉及：」说明行');
  assert.match(noneLine, /跳过发布/, `预期 3：「不涉及」行应说明第⑬步跳过发布（其余步骤照常），实际：${noneLine}`);

  // 预期 4：「不涉及」选项描述不再引用五步
  const noneDesc = await f_optionDesc(f, 'none');
  assert.ok(noneDesc, '装配前置：应渲染「不涉及」选项描述');
  assert.doesNotMatch(noneDesc, /五步/, `预期 4：「不涉及」选项描述不应再出现「五步」，实际：${noneDesc}`);
});

/**
 * 场景：英文界面同一区域的词条随新中文文案同步（词典以中文原文全文为键，键一致才译出）。
 * 输入：【文件】未配置 npm 发布的 package.json；【界面】设置 → 上架目标 → 展开折叠区 → 顶栏语言按钮切英文。
 * 预期：折叠区显示英文译文且含「13-step」，不再出现退役译文（six steps / five steps）与中文原文兜底。
 * 单号：BUG-20261220-016
 */
test('SC-03 英文界面词条与当前流程同步', async function testReleaseTargetCopyEnglishTranslationUpdated(t) {
  // 输入：打开设置 → 上架目标面板，展开折叠区后切英文
  const f = await i_openSettings(t, { seed: f_seedPlainPackage, panel: '上架目标' });
  await f_waitReleasePanelSettled(f);
  await f_openFold(f);
  await f_switchLangEn(f);
  const lines = await f_foldLines(f);
  const foldText = lines.join('\n');

  // 预期 1：不再出现退役译文与中文原文兜底（全文匹配未命中才兜底显示中文）
  assert.doesNotMatch(foldText, /six steps|five steps/i, `预期 1：英文译文不应再描述退役的 six steps / five steps 流程，实际：\n${foldText}`);
  assert.doesNotMatch(foldText, /六步|五步/, `预期 1：折叠区不应出现中文原文兜底（英文词条键应与新中文原文逐字一致），实际：\n${foldText}`);

  // 预期 2：译文含 13-step 表述（与十三步动作清单一致）
  assert.match(foldText, /13-step/, `预期 2：英文译文应含「13-step」表述，实际：\n${foldText}`);
});
