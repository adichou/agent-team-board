// 构建页分支浏览浏览器功能用例：分支账本注册 master 后分支页真实展示 master 行
//（REQ-20260916-005 U3 在 lite 世界的可达面；「本地缺少 main 分支」提示需 main 与解析主分支
// 双缺，lite 分支账本恒含 main——该瞬态面随退役记入台账说明）。
// （设置页 Git 工作流职责句中英切换用例 SC-BUILD-BRH-02 随 REQ-20261031-001 单屏面板化删除：
//   职责描述句已从面板下线、由仓库文档承载，词典键同步删除。）
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。

import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData } from '../../lib/lite-board.mjs';

/** 场景：分支浏览真实分支账本——经 git.t_run 注册 master 分支后，分支页本地组展示 master 行
 * 与当前分支 dev 行，不出现「本地缺少 main 分支」提示（lite 账本恒含 main）。
 * 单号 REQ-20260916-005（来源 req-main-branch-fallback-20260916-005.test.mjs）。 */
test('SC-BUILD-BRH-01 分支浏览注册 master 行', async function test_SC_BUILD_BRH_01_分支浏览注册_master_行(t) {
  // 输入：空看板打开，经内存 git 账本注册 master 分支，进入构建模块分支浏览页签
  const f = await i_openBoard(t, i_boardData());
  await f.environment.git.i_run(['branch', 'master']);
  await f.page.locator('[data-view="build"]').click();
  await f.page.locator('[data-bld-tab="branches"]').click();
  // 预期 1：本地组展示当前分支 dev 行与注册的 master 行
  await expect(f.page.locator('#buildView [data-branch="dev"]').first(), "本地组展示当前分支 dev 行与注册的 master 行：f.page.locator('#buildView [data-branch=\"dev\"]').first()").toBeVisible();
  await expect(f.page.locator('#buildView [data-branch="master"]'), "本地组展示当前分支 dev 行与注册的 master 行：f.page.locator('#buildView [data-branch=\"master\"]')").toBeVisible();
  // 预期 2：不出现「本地缺少 main 分支」误导提示（main 在账本中存在）
  await expect(f.page.locator('#buildView'), "不出现「本地缺少 main 分支」误导提示（main 在账本中存在）：f.page.locator('#buildView')").not.toContainText('本地缺少 main 分支');
});
