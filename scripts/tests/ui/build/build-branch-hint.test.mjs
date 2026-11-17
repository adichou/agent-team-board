// 构建页分支浏览与设置页 Git 工作流职责句浏览器功能用例：分支账本注册 master 后分支页
// 真实展示 master 行（REQ-20260916-005 U3 在 lite 世界的可达面；「本地缺少 main 分支」提示
// 需 main 与解析主分支双缺，lite 分支账本恒含 main——该瞬态面随退役记入台账说明）；设置页
// 职责句中英切换往返（U1/U2 页画面，中文态已有 SC-SETTING 承接）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。

import { test } from 'node:test';
import { expect } from '@playwright/test';
import { t_openBoard, t_boardData } from '../../lib/lite-board.mjs';
import { t_openSettings } from '../../lib/setting_util.mjs';

/** 场景：分支浏览真实分支账本——经 git.t_run 注册 master 分支后，分支页本地组展示 master 行
 * 与当前分支 dev 行，不出现「本地缺少 main 分支」提示（lite 账本恒含 main）。
 * 单号 REQ-20260916-005（来源 req-main-branch-fallback-20260916-005.test.mjs）。 */
test('SC-BUILD-BRH-01 分支浏览注册 master 行', async t => {
  // 输入：空看板打开，经内存 git 账本注册 master 分支，进入构建模块分支浏览页签
  const f = await t_openBoard(t, t_boardData());
  await f.environment.git.t_run(['branch', 'master']);
  await f.page.locator('[data-view="build"]').click();
  await f.page.locator('[data-bld-tab="branches"]').click();
  // 预期 1：本地组展示当前分支 dev 行与注册的 master 行
  await expect(f.page.locator('#buildView [data-branch="dev"]').first(), "本地组展示当前分支 dev 行与注册的 master 行：f.page.locator('#buildView [data-branch=\"dev\"]').first()").toBeVisible();
  await expect(f.page.locator('#buildView [data-branch="master"]'), "本地组展示当前分支 dev 行与注册的 master 行：f.page.locator('#buildView [data-branch=\"master\"]')").toBeVisible();
  // 预期 2：不出现「本地缺少 main 分支」误导提示（main 在账本中存在）
  await expect(f.page.locator('#buildView'), "不出现「本地缺少 main 分支」误导提示（main 在账本中存在）：f.page.locator('#buildView')").not.toContainText('本地缺少 main 分支');
});

/** 场景：设置页 Git 工作流职责句中英切换——中文态句子齐备；切 EN 后职责句被译
 *（dev branch…/branch carries version builds），切回 zh 还原。
 * 单号 REQ-20260916-005（来源 req-main-branch-fallback-20260916-005.test.mjs）。 */
test('SC-BUILD-BRH-02 职责句中英切换往返', async t => {
  // 输入：打开设置页
  const f = await t_openSettings(t);
  const workflow = f.page.locator('.git-workflow');
  // 预期 1：中文职责句齐备（主分支名插值两侧半句）
  await expect(workflow, "中文职责句齐备（主分支名插值两侧半句）：workflow").toContainText('分支承载需求设计、开发和测试；');
  await expect(workflow, "中文职责句齐备（主分支名插值两侧半句）：workflow").toContainText('分支承载版本构建，发布构建物。');
  // 输入：顶栏切换 EN
  await f.page.locator('#btnLang').click();
  // 预期 2：职责句被译为英文（span 拆分两段均可译）
  await expect(workflow, "职责句被译为英文（span 拆分两段均可译）：workflow").toContainText(/dev branch/i);
  await expect(workflow, "职责句被译为英文（span 拆分两段均可译）：workflow").toContainText(/branch carries version builds/i);
  // 输入：切回 zh
  await f.page.locator('#btnLang').click();
  // 预期 3：往返还原
  await expect(workflow, "往返还原：workflow").toContainText('分支承载需求设计、开发和测试；');
  await expect(workflow, "往返还原：workflow").toContainText('分支承载版本构建，发布构建物。');
});
