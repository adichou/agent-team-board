// REQ-20261210-013 定时发布设置面板（SC-1 / SC-2 / SC-11）：真实页面与生产前后端的黑盒用例，
// 经 lite 链（lite-board → atb serve）驱动。覆盖：设置页左栏出现「定时发布」分区与默认配置
//（启用=开、周期=每 1 周、触发时刻说明）；保存写入 runtime/tasks/settings.json 的
// scheduledRelease 分区并回显；服务契约对非法周期（1～4 之外）整体拒绝且不影响既有分区。
// 分析阶段登记：实现前（设置分区与保存透传均未实现）以下用例均为有效断言红灯——
// SC-1 / SC-2 红在「定时发布」面板不存在，SC-11 红在服务端仍忽略未知分区返回 200。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_boardData, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

// 打开看板并进入设置页（设置页左栏分类 + 单屏面板，REQ-20261031-001 口径）。
async function f_openSettings(t, options = {}) {
  const f = await i_openBoard(t, i_boardData(options));
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(f.page.locator('#settingsView'), '设置页应可见').toBeVisible();
  return f;
}

/** 场景：设置页新增「定时发布」分区（SC-1）——左栏入口、单屏面板与默认配置（启用=开、
 * 周期=每 1 周、触发时刻说明）。实现前红灯：左栏没有「定时发布」按钮，面板不存在。
 * 输入：已初始化看板（无种子条目），从真实页面进入设置页。
 * 预期 1：左栏「设置分区」导航出现「定时发布」按钮，点击切入单屏面板（settings-schedule 可见）。
 * 预期 2：面板内「启用定时发布」复选开关默认勾选（开启）。
 * 预期 3：面板内「发布周期」下拉默认选中「每 1 周」，且提供每 2 / 3 / 4 周选项（最长 4 周）。
 * 预期 4：面板展示固定说明「每周六 09:00（看板所在机器当地时间）自动创建发布计划」。
 * 单号：REQ-20261210-013（SC-1）
 */
test('SC-SR-01 设置页定时发布分区与默认配置', async function testScheduledReleasePanelDefaults(t) {
  // 输入：进入设置页
  const f = await f_openSettings(t);
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });

  // 预期 1：左栏出现「定时发布」入口并切入面板
  const navBtn = nav.getByRole('button', { name: '定时发布', exact: true });
  assert.equal(await navBtn.count(), 1, `设置左栏应有「定时发布」分区按钮，实得：${await navBtn.count()} 个`);
  await navBtn.click();
  await expect(f.page.locator('#settings-schedule'), '定时发布面板应切入可见').toBeVisible({ timeout: 3000 });

  // 预期 2：启用开关默认开启
  await expect(f.page.getByLabel('启用定时发布'), '启用定时发布开关应在面板内').toBeVisible({ timeout: 3000 });
  await expect(f.page.getByLabel('启用定时发布'), '启用定时发布应默认勾选（开启）').toBeChecked();

  // 预期 3：周期默认每 1 周，可选 1～4 周
  const weeks = f.page.getByLabel('发布周期');
  await expect(weeks, '发布周期下拉应在面板内').toBeVisible({ timeout: 3000 });
  await expect(weeks, '发布周期应默认每 1 周').toHaveValue('1');
  const optionLabels = await weeks.locator('option').allInnerTexts();
  assert.deepEqual(optionLabels, ['每 1 周', '每 2 周', '每 3 周', '每 4 周'], `周期选项应为每 1～4 周，实得：${JSON.stringify(optionLabels)}`);

  // 预期 4：触发时刻说明在位
  await expect(f.page.locator('#settings-schedule'), '触发时刻说明应展示周六 09:00 当地时间口径')
    .toContainText('每周六 09:00（看板所在机器当地时间）自动创建发布计划', { timeout: 3000 });
});

/** 场景：修改周期后保存（SC-2）——配置写入 runtime/tasks/settings.json 的 scheduledRelease
 * 分区、就近反馈「已保存」，切走再切回（重新渲染）后按已保存值回显。实现前红灯：面板不存在，
 * 无法操作保存。
 * 输入：进入设置页 → 「定时发布」面板 → 周期改为「每 4 周」→ 点「保存」→ 切到「需求」视图
 * 再回「设置」（触发面板重新渲染）。
 * 预期 1：保存后就近状态反馈出现「已保存」。
 * 预期 2：settings.json 出现 scheduledRelease 分区且为 { enabled: true, intervalWeeks: 4 }。
 * 预期 3：重新渲染后的面板回显周期=每 4 周、开关仍开启。
 * 单号：REQ-20261210-013（SC-2）
 */
test('SC-SR-02 保存周期并持久化回显', async function testScheduledReleaseSavePersists(t) {
  // 输入：进入定时发布面板并把周期改为每 4 周
  const f = await f_openSettings(t);
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  const navBtn = nav.getByRole('button', { name: '定时发布', exact: true });
  assert.equal(await navBtn.count(), 1, `设置左栏应有「定时发布」分区按钮（未实现即红灯），实得：${await navBtn.count()} 个`);
  await navBtn.click();
  await f.page.getByLabel('发布周期').selectOption('4');

  // 输入：点保存
  await f.page.getByRole('button', { name: '保存', exact: true }).click();

  // 预期 1：就近反馈已保存
  await expect(f.page.locator('#settings-schedule'), '保存后就近状态应反馈已保存').toContainText('已保存', { timeout: 3000 });

  // 预期 2：scheduledRelease 分区落盘
  const settingsFile = `${i_BOARD_ROOT}/runtime/tasks/settings.json`;
  const saved = JSON.parse(f.environment.fs.readTextFile(settingsFile));
  assert.deepEqual(saved.scheduledRelease, { enabled: true, intervalWeeks: 4 },
    `settings.json 应含 scheduledRelease 分区，实得：${JSON.stringify(saved.scheduledRelease)}`);

  // 预期 3：切走再切回（重新渲染）后按已保存值回显
  await f.page.getByRole('button', { name: '需求', exact: true }).click();
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await nav.getByRole('button', { name: '定时发布', exact: true }).click();
  await expect(f.page.getByLabel('发布周期'), '重开后周期应回显每 4 周').toHaveValue('4', { timeout: 3000 });
  await expect(f.page.getByLabel('启用定时发布'), '重开后开关应保持开启').toBeChecked();
});

/** 场景：服务契约拒绝非法周期（SC-11）——页面控件只提供 1～4 周，非法输入按服务契约经公开
 * 接口直发（与 build-service-contract 同口径）：intervalWeeks 超出 1～4 时整体拒绝（400 与
 * 可读错误），不产生半截配置，既有分区不受影响。实现前红灯：服务端忽略未知分区返回 200。
 * 输入：种子 refine.autoPlanAfterDone=true 的设置；POST /api/tasks/settings 携带
 * scheduledRelease.intervalWeeks=5。
 * 预期 1：响应 400，错误说明非空。
 * 预期 2：settings.json 不落 scheduledRelease 分区（整体拒绝，无半截配置）。
 * 预期 3：既有分区 refine.autoPlanAfterDone 保持 true。
 * 单号：REQ-20261210-013（SC-11）
 */
test('SC-SR-03 非法周期整体拒绝', async function testScheduledReleaseInvalidWeeksRejected(t) {
  // 输入：种子既有分区 + 直发非法周期
  const f = await i_openBoard(t, i_boardData({ seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  } }));
  const res = await f.environment.http.request('POST', '/api/tasks/settings', {
    scheduledRelease: { enabled: true, intervalWeeks: 5 },
  });

  // 预期 1：整体拒绝（400）且错误说明非空
  assert.equal(res.status, 400, `非法周期应整体拒绝，实得：${res.status} ${JSON.stringify(res.json)}`);
  assert.match(String(res.json?.error || ''), /周期|intervalWeeks/, '错误说明应指出周期非法');

  // 预期 2：scheduledRelease 分区不落盘
  const saved = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/tasks/settings.json`));
  assert.equal(saved.scheduledRelease, undefined, `非法值不得落盘，实得：${JSON.stringify(saved.scheduledRelease)}`);

  // 预期 3：既有分区不受影响
  assert.equal(saved.refine?.autoPlanAfterDone, true, '既有 refine 分区应保持原值');
});
