// REQ-20261031-004：批量任务 auto-commit（收尾链）页面黑盒 —— 收尾结果的用户可见面。
// 断言口径：用户可见的业务规格——「待人工确认提交」挂起卡片、队列暂停通知、确认闭环的
// 队列恢复；确认记录种子复用 tasks 模块 confirm-data（收尾挂起的真实落账形态）。
// 收尾链的 git 归因层（快照/差集/提交历史）无法经页面驱动，已移入 batch-cli（SC-BATCH-40~46，
// 与工人链同口径挂起待 mock 基建）；前身 auto-commit-pre-dirty-20260913-006.test.mjs（已退役）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { PROJECT_ROOT, openDevelop, seedBatch, boardData, item } from './batch-util.mjs';
import { CONFIRM_ID, confirmRecord } from '../tasks/confirms-util.mjs';
import { seedDevelopConfirm } from '../tasks/confirm-data.mjs';

/**
 * 场景：收尾存在待人工路径时，任务页置顶挂起卡片与队列暂停通知。
 * 输入：【文件】收尾挂起世界种子（waiting develop 确认 + running 批次 pauseRequested）+ porcelain 脚刻；【界面】任务模块「AI 开发」面板。
 * 预期：挂起卡片带「查看并确认」与「重新核验」；概况显示队列已暂停并指名待人工确认提交。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P3（git 归因层见 batch-cli SC-BATCH-42）。
 */
test('SC-BATCH-36 收尾挂起卡片与队列暂停通知', async t => {
  // 输入：装载收尾挂起世界并打开任务面板
  const f = await openDevelop(t, boardData({ items: [item(1, { status: 'planned' })], seed(fs) {
    seedDevelopConfirm(fs);
    seedBatch(fs, { pauseRequested: true });
  }, gitStatus: ['?? .gitignore', '?? package.json', '?? src/feature.js'] }));
  // 预期 1：挂起卡片可见，带查看与核验入口
  const card = f.page.locator(`[data-confirm-card="${CONFIRM_ID}"]`);
  await expect(card).toBeVisible();
  await expect(card.getByRole('button', { name: '查看并确认' })).toBeVisible();
  await expect(card.getByRole('button', { name: '重新核验' })).toBeVisible();
  // 预期 2：队列阻塞横幅与暂停通知可见，卡片含原因与提交统计
  await expect(f.page.locator('#batchDrawer')).toContainText('待人工确认（1）——阻塞队列，确认后才继续');
  await expect(f.page.locator('#batchDrawer')).toContainText('已请求暂停后续领取');
  await expect(f.page.locator('#batchDrawer')).toContainText('待人工确认提交');
  await expect(f.page.locator('#batchDrawer')).toContainText('自动提交不完整');
});

/**
 * 场景：确认并继续真实补交后恢复——记录闭环、挂起卡片退场。
 * 输入：【文件】同 SC-BATCH-36 种子；【命令】用户级 npm 测试通过；【界面】查看并确认 → 确认并继续。
 * 预期：确认记录 resolved；git 账本产生补交提交；挂起卡片退场。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P6（队列恢复语义，git 归因层见 batch-cli SC-BATCH-45）。
 */
test('SC-BATCH-37 确认并继续后挂起退场', async t => {
  let f;
  // 输入：装载收尾挂起世界（porcelain 随补交提交动态收敛；项目无测试脚本——服务端按声明文件范围核验）
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await openDevelop(t, boardData({ items: [item(1, { status: 'planned' })], seed(fs) {
    seedDevelopConfirm(fs);
    fs.writeFileSync(`${PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }, null, 2) + '\n');
    seedBatch(fs, { pauseRequested: true });
  }, gitStatus: () => dirty.filter((line) => !f || !f.environment.git.isCommitted(line.slice(3))) }));
  await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
  await expect(f.page.locator('#confirmForm')).toBeVisible();
  // 输入：点确认并继续（授权补交剩余路径）
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：确认记录闭环为 resolved
  await expect.poll(() => confirmRecord(f).state, { timeout: 20_000 }).toBe('resolved');
  // 预期 2：补交提交落 git 账本
  await expect.poll(() => JSON.stringify(f.environment.git.log()), { timeout: 20_000 }).toContain('人工确认补交');
  // 预期 3：挂起卡片退场
  await expect(f.page.locator(`[data-confirm-card="${CONFIRM_ID}"]`)).toHaveCount(0);
});

/**
 * 场景：保持挂起不解除队列。
 * 输入：【文件】同 SC-BATCH-36 种子；【界面】面板内填写说明后点「保持挂起」。
 * 预期：面板消息已保持挂起；记录仍 waiting；挂起卡片与队列暂停通知保持。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P6（面板语义详见 SC-CONFIRM-07）。
 */
test('SC-BATCH-38 保持挂起队列不恢复', async t => {
  // 输入：装载收尾挂起世界，面板内保持挂起
  const f = await openDevelop(t, boardData({ items: [item(1, { status: 'planned' })], seed(fs) {
    seedDevelopConfirm(fs);
    seedBatch(fs, { pauseRequested: true });
  }, gitStatus: ['?? .gitignore', '?? package.json', '?? src/feature.js'] }));
  await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
  await f.page.locator('#confirmNote').fill('稍后核对');
  await f.page.locator('#confirmKeepBtn').click();
  // 预期 1：面板确认已保持挂起，记录仍 waiting
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('已保持挂起');
  assert.equal(confirmRecord(f).state, 'waiting', '保持挂起不得解除记录');
  // 预期 2：挂起卡片（含保持说明）与队列阻塞横幅保持
  await expect(f.page.locator(`[data-confirm-card="${CONFIRM_ID}"]`)).toBeVisible();
  await expect(f.page.locator('#batchDrawer')).toContainText('保持挂起说明：稍后核对');
  await expect(f.page.locator('#batchDrawer')).toContainText('待人工确认（1）——阻塞队列，确认后才继续');
});

/**
 * 场景：正常收尾（无待人工路径）无挂起面。
 * 输入：【文件】running 批次 + planned 条目、无确认记录；【界面】任务模块「AI 开发」面板。
 * 预期：无挂起卡片；概况无「队列已暂停」通知。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P4（git 归因层见 batch-cli SC-BATCH-43）。
 */
test('SC-BATCH-39 正常收尾无挂起面', async t => {
  // 输入：装载无确认记录的运行中批次
  const f = await openDevelop(t, boardData({ items: [item(1, { status: 'planned' })], seed(fs) { seedBatch(fs); } }));
  // 预期 1：无挂起卡片
  await expect(f.page.locator('[data-confirm-card]')).toHaveCount(0);
  // 预期 2：概况无队列暂停通知
  await expect(f.page.locator('#batchDrawer')).not.toContainText('队列已暂停');
});
