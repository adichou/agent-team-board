// BUG-20261220-018 已配置 ASC 凭据时上架目标区域不得出现凭据缺失字样：真实页面与生产前后端。
// BUG-20261220-016 重写折叠区 App Store 行时句末写死「未检测到 ASC 凭据时需先完成配置」——该句
// 为静态说明、不区分凭据状态；而「未检测到 ASC 凭据」字样是凭据缺失警告条（⚠ 条，credentialsMissing
// 条件渲染）的专用开头，既有用例 SC-SETTING-18 以该字样做「凭据已配置时不应出现」的否定断言。
// 本单用例断言：① ASC 凭据已配置（~/.appstoreconnect/config.json 存在）时 .release-target 区域
// 不含「未检测到 ASC 凭据」；② 折叠区 App Store 行保留「十三步」「本地版本包」语义基线
// （BUG-20261220-016 的修复成果不被本单改写回退）。
// 入口：ui 分区——经 i_openSettings 装配（spawn `atb serve` + 浏览器导航设置页），内存卷播种凭据
// 文件；等待与断言分离（等待只用纯等待原语与 expect 可观察条件，不使用固定睡眠），实现前运行
// 应失败（有效断言红灯）。
import path from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openSettings } from '../../lib/setting_util.mjs';
import { i_PROJECT_ROOT, i_REGISTRY_FILE, i_seedHomepageData } from '../../lib/lite-board.mjs';

// 播种：默认看板数据 + 未配置 npm 发布的 package.json（三选项可自由切换）+ ASC 凭据已配置（{} 即视为已配置）。
function f_seedConfiguredCredentials(fs) {
  i_seedHomepageData(fs);
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '0.1.0' }));
  fs.writeFileSync(`${path.dirname(i_REGISTRY_FILE)}/../.appstoreconnect/config.json`, '{}');
}

/**
 * 场景：ASC 凭据已配置时，设置页「上架目标」区域（含「各目标的具体影响」折叠区）不出现凭据缺失字样（页面黑盒 + 真实渲染）。
 * 输入：【文件】未配置 npm 发布的 package.json + ~/.appstoreconnect/config.json 已存在；【界面】设置 → 上架目标 → 展开折叠区。
 * 预期：App Store 行保留「十三步」「本地版本包」语义；.release-target 区域全文不含「未检测到 ASC 凭据」（该字样只属于缺凭据警告条）。
 * 单号：BUG-20261220-018
 */
test('SC-01 已配置 ASC 凭据时上架目标区域不含凭据缺失字样', async function testConfiguredCredentialsRegionOmitsMissingPhrase(t) {
  // 输入：ASC 凭据已配置的项目；打开设置 → 上架目标面板，展开「各目标的具体影响」折叠区
  const f = await i_openSettings(t, { seed: f_seedConfiguredCredentials, panel: '上架目标' });
  const panel = f.page.locator('.release-target');
  await panel.waitFor({ state: 'attached', timeout: 20_000 });
  // 等待：加载占位「正在读取上架目标…」从 DOM 消失（面板读取完成信号），不使用固定睡眠
  await panel.locator('p[role="status"]', { hasText: '正在读取上架目标' }).waitFor({ state: 'detached', timeout: 20_000 });
  await panel.locator('details.settings-fold summary').click();

  // 预期 1（语义基线）：折叠区渲染唯一的 App Store 说明行，仍描述十三步清单与本地版本包口径（BUG-20261220-016 修复成果不被本单改写回退）
  const appStoreLine = panel.locator('details.settings-fold p').filter({ hasText: 'App Store：' });
  await expect(appStoreLine, '装配前置：折叠区应渲染唯一的「App Store：」说明行').toHaveCount(1);
  await expect(appStoreLine, 'App Store 行应保留「十三步」语义（改写文案不得回退 BUG-20261220-016 的修复成果）').toContainText('十三步');
  await expect(appStoreLine, 'App Store 行应保留「本地版本包」口径（改写文案不得回退 BUG-20261220-016 的修复成果）').toContainText('本地版本包');

  // 预期 2（主断言，当前红灯）：凭据已配置时区域不含「未检测到 ASC 凭据」——该字样是缺凭据警告条专用标记，静态说明文案不得泄漏该字样
  const regionText = await panel.textContent();
  assert.equal(regionText.includes('未检测到 ASC 凭据'), false,
    '已配置 ASC 凭据时上架目标区域不应出现「未检测到 ASC 凭据」字样（该字样应只属于缺凭据警告条，静态说明不得携带）');
});
