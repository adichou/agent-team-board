// 发布页内测页签「签名能力预检失败」浏览器功能用例：错误指引首屏（缺失能力分组标注）、
// 一键修复入口与二次确认弹窗（取消零执行）、查看原始错误详情展开（REQ-20260930-002 C6a
// 页画面）。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期
// 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_selectVersion, i_VERSION } from '../../lib/lite-build-util.mjs';
import { i_CONFIG_FILE } from '../../lib/lite-board.mjs';

const f_CAP_FAILED = {
  ...i_VERSION, id: 'BLD-20261008-002', name: '能力缺失版', version: '1.0.1',
  beta: {
    status: 'failed', version: '1.0.1', build: '101', whatsNew: null, sku: null,
    startedAt: '2026-09-30T00:00:00.000Z', completedAt: null, simulated: false,
    testFlightUrl: null, ascEntry: null, infoSync: null,
    error: {
      message: 'altool 输出原始日志片段',
      guide: '签名能力预检未通过：App ID 缺失下列能力（推送、App Groups）',
      detail: 'altool 输出原始日志片段',
      at: '2026-09-30T00:00:00.000Z',
    },
    capabilityCheck: {
      state: 'failed', checkedAt: '2026-09-30T00:00:00.000Z',
      missing: [
        { capability: 'PUSH_NOTIFICATIONS', label: '推送（Push Notifications）', values: ['development'], fixable: true },
        { capability: 'APP_GROUPS', label: 'App Groups', values: ['group.demo'], fixable: false },
      ],
    },
  },
};

async function f_openBetaTab(t, version) {
  const f = await i_openBuild(t, { versions: [version], seed(fs) {
    fs.writeFileSync(i_CONFIG_FILE, JSON.stringify({ version: 1, revision: 1, productIds: { project: 'demo' }, releaseTargets: { project: 'app-store' } }));
  } });
  // 输入：选中目标版本；先进发布步触发五步装配，App Store 目标装配返回后页签补齐「内测」步
  await i_selectVersion(f, version.id);
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-step="beta"]'), "检查当前操作结果：f.page.locator('[data-step=\"beta\"]')").toBeVisible();
  await f.page.locator('[data-step="beta"]').click();
  const pane = f.page.locator(`[data-beta-ver="${version.id}"]`);
  await expect(pane, "检查当前操作结果：pane").toBeVisible();
  return { f, pane };
}

/** 场景：能力预检失败指引首屏——缺失能力逐项标注「可经 ASC API 自动启用 / 需人工处理」，
 * 一键修复入口可见，人工路径说明与「查看原始错误详情」折叠区在位（展开见原始错误）。
 * 单号 REQ-20260930-002（来源 req-20260930-002.test.mjs）。 */
test('SC-BUILD-BP-01 能力预检失败指引首屏', async function test_SC_BUILD_BP_01_能力预检失败指引首屏(t) {
  // 输入：内测失败（能力预检 failed）版本进入内测页签
  const { f, pane } = await f_openBetaTab(t, f_CAP_FAILED);
  // 预期 1：指引首屏标题与两项能力分组标注
  const fixBox = pane.locator('.bld-beta-fix');
  await expect(fixBox, "指引首屏标题与两项能力分组标注：fixBox").toContainText('签名能力预检未通过：App ID 缺失下列能力');
  await expect(fixBox, "指引首屏标题与两项能力分组标注：fixBox").toContainText('推送（Push Notifications）');
  await expect(fixBox, "指引首屏标题与两项能力分组标注：fixBox").toContainText('可经 ASC API 自动启用');
  await expect(fixBox, "指引首屏标题与两项能力分组标注：fixBox").toContainText('App Groups');
  await expect(fixBox, "指引首屏标题与两项能力分组标注：fixBox").toContainText('需人工处理');
  // 预期 2：一键修复入口可见，人工路径说明在位
  await expect(fixBox.locator('[data-beta-fixcap]'), "一键修复入口可见，人工路径说明在位：fixBox.locator('[data-beta-fixcap]')").toBeVisible();
  await expect(fixBox, "一键修复入口可见，人工路径说明在位：fixBox").toContainText('iCloud 容器注册与关联、App Groups 等无 API 项须人工处理');
  // 预期 3：原始错误折叠区默认收起，展开后显示原始错误
  const detail = pane.locator('.bld-beta-err-detail');
  await expect(detail, "原始错误折叠区默认收起，展开后显示原始错误：detail").toBeAttached();
  assert.equal(await detail.evaluate((el) => el.open), false, '原始错误详情应默认折叠');
  await detail.locator('summary').click();
  await expect(detail.locator('pre'), "原始错误折叠区默认收起，展开后显示原始错误：detail.locator('pre')").toContainText('altool 输出原始日志片段');
});

/** 场景：一键修复二次确认门槛（页画面）——点击修复先出确认弹窗（警示文案 + 仅白名单内
 * 可修复能力清单），取消关闭且零修复请求（无确认不发生账号变更）。
 * 单号 REQ-20260930-002（来源 req-20260930-002.test.mjs）。 */
test('SC-BUILD-BP-02 一键修复确认门槛取消零执行', async function test_SC_BUILD_BP_02_一键修复确认门槛取消零执行(t) {
  // 输入：进入内测页签，点击一键修复
  const { f, pane } = await f_openBetaTab(t, f_CAP_FAILED);
  await pane.locator('[data-beta-fixcap]').click();
  // 预期 1：确认弹窗出现，标题带版本、警示文案与仅可修复能力（推送）在列，不可修复项（App Groups）不入清单
  const modal = f.page.locator('#bldBetaFixWrap');
  await expect(modal, "确认弹窗出现，标题带版本、警示文案与仅可修复能力（推送）在列，不可修复项（App Groups）不入清单：modal").toBeVisible();
  await expect(modal, "确认弹窗出现，标题带版本、警示文案与仅可修复能力（推送）在列，不可修复项（App Groups）不入清单：modal").toContainText(`一键修复确认（${f_CAP_FAILED.id}）`);
  await expect(modal, "确认弹窗出现，标题带版本、警示文案与仅可修复能力（推送）在列，不可修复项（App Groups）不入清单：modal").toContainText('即将修改开发者账号');
  // 预期 1b：可修复清单仅白名单内能力（推送），不可修复项（App Groups）不入清单
  const rows = modal.locator('.rel-modal-body ul li');
  await expect(rows, "可修复清单仅白名单内能力（推送），不可修复项（App Groups）不入清单：rows").toHaveCount(1);
  await expect(rows.first(), "可修复清单仅白名单内能力（推送），不可修复项（App Groups）不入清单：rows.first()").toContainText('推送（Push Notifications）');
  // 输入：点取消
  await modal.locator('#bldBetaFixCancel').click();
  // 预期 2：弹窗关闭且零修复请求（无确认不执行）
  await expect(modal, "弹窗关闭且零修复请求（无确认不执行）：modal").toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/beta/fix-capabilities').length, 0, '取消后不得发起修复请求');
});
