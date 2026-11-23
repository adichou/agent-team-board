// REQ-20261031-004：批量任务 auto-commit（收尾链）页面黑盒 —— 收尾结果的用户可见面。
// 断言口径：用户可见的业务规格——「待人工确认提交」挂起卡片、队列暂停通知、确认闭环的
// 队列恢复；确认记录种子复用 tasks 模块 confirm-data（收尾挂起的真实落账形态）。
// 页面启动、模拟 Agent 实际回执及 Git 收口的联动场景见 batch-agent.test.mjs；
// 前身 auto-commit-pre-dirty-20260913-006.test.mjs 已退役。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_PROJECT_ROOT, i_openDevelop, i_seedBatch, i_seedRun, i_boardData, i_item, i_BATCH_ID, i_RUN_ID } from '../../lib/batch-util.mjs';
import { i_CONFIRM_ID, i_confirmRecord } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

/**
 * 场景：等待人工确认时从页面暂停再恢复，Agent 核对和领取仍应受阻；人工确认后继续领取。
 * 输入：【文件】待确认提交、运行中批次及另一条已计划需求；【界面】暂停、恢复并确认补交；【Agent】核对和领取。
 * 预期：确认前核对说明待人工确认且领取受阻，确认后放行后续条目。
 * 单号：BUG-20261025-001。
 */
test('待确认提交在暂停恢复后仍阻塞 Agent，确认完成后继续派发', async function test_待确认提交在暂停恢复后仍阻塞_Agent_确认完成后继续派发(t) {
  // 输入：【文件】待确认提交、运行中批次及另一条已计划需求；【界面】暂停、恢复并确认补交；【Agent】核对和领取。
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
    i_seedBatch(fs, { pauseRequested: false });
  }, gitChanges: dirty }));
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "待确认提交在暂停恢复后仍阻塞 Agent，确认完成后继续派发：f.page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause'), "待确认提交在暂停恢复后仍阻塞 Agent，确认完成后继续派发：f.page.locator('#batchPause')").toContainText('恢复后续领取');
  await f.page.locator('#batchPause').click();
  await expect(f.page.locator('#batchPause'), "待确认提交在暂停恢复后仍阻塞 Agent，确认完成后继续派发：f.page.locator('#batchPause')").toContainText('暂停后续领取');
  const check = await f_mockAgent.json(['batch', 'check']);
  const next = await f_mockAgent.run(['batch', 'next', '--by', 'mock-agent']);
  assert.equal(check.nextAction, 'stop', '待确认期间核对不得放行');
  assert.notEqual(next.code, 0, '待确认期间领取应暂停');
  assert.match(next.err, /暂停后续领取/, '领取应提示队列已暂停');
  assert.match(check.notice, /待人工确认/, '挂起提示应指出需要人工确认');
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000 , message: "待确认提交在暂停恢复后仍阻塞 Agent，确认完成后继续派发：() => t_confirmRecord(f).state"}).toBe('resolved');
  const resumed = await f_mockAgent.json(['batch', 'check']);
  assert.equal(resumed.nextAction, 'continue', '确认完成后核对应允许继续');
  const assigned = await f_mockAgent.json(['batch', 'next', '--by', 'mock-agent']);
  assert.equal(assigned.itemId, 'REQ-20261001-001', '确认后应领取下一条已计划需求');
});

/**
 * 场景：存在待确认提交时，运行中的任务需要先由 Agent 核对。
 * 输入：【文件】一个待确认提交和一个正在执行的运行；【界面】查看任务面板；【Agent】核对批次。
 * 预期：页面同时展示确认与执行，核对优先提示在途运行而非继续派发。
 * 单号：BUG-20261025-001。
 */
test('待确认提交与在途执行并存时优先提示核对在途', async function test_待确认提交与在途执行并存时优先提示核对在途(t) {
  // 输入：【文件】一个待确认提交和一个正在执行的运行；【界面】查看任务面板；【Agent】核对批次。
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'in-progress', owner: 'seed-owner' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    i_seedBatch(fs, { currentRunId: i_RUN_ID });
    i_seedRun(fs, { phase: 'running', finishedAt: null });
  } }));
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "待确认提交与在途执行并存时优先提示核对在途：f.page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  const check = await f_mockAgent.json(['batch', 'check']);
  assert.equal(check.nextAction, 'needs_attention', '在途执行应要求核对');
  assert.match(check.notice, /当前执行未收尾/, '核对提示应指明仍在执行');
  assert.match(check.notice, /REQ-20261001-001/, '核对提示应指明在途条目');
});

/**
 * 场景：存在待确认提交时，用户终止批次后 Agent 核对应遵循终止状态。
 * 输入：【文件】待确认提交和运行中批次；【界面】确认终止；【Agent】核对批次。
 * 预期：页面展示终止，核对停止派发并说明人工终止。
 * 单号：BUG-20261025-001。
 */
test('待确认提交存在时人工终止优先于挂起', async function test_待确认提交存在时人工终止优先于挂起(t) {
  // 输入：【文件】待确认提交和运行中批次；【界面】确认终止；【Agent】核对批次。
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    i_seedBatch(fs);
  } }));
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "待确认提交存在时人工终止优先于挂起：f.page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  await f.page.locator('#batchAbort').click();
  await f.page.locator('.confirm-box .modal-foot button', { hasText: '终止任务' }).click();
  await expect(f.page.locator('#batchDrawer'), "待确认提交存在时人工终止优先于挂起：f.page.locator('#batchDrawer')").toContainText('任务已人工终止');
  const check = await f_mockAgent.json(['batch', 'check']);
  assert.equal(check.nextAction, 'stop', '人工终止应停止派发');
  assert.match(check.notice, /人工终止/, '核对应提示人工终止');
});

/**
 * 场景：结束批次仍存在未处理的人工确认时，Agent 核对历史批次。
 * 输入：【文件】结束批次及未闭环的待确认提交；【界面】查看待确认卡；【Agent】按批次号核对和领取。
 * 预期：核对保留挂起原因，不提示可启动新一轮；领取受阻，历史批次仍为结束状态。
 * 单号：BUG-20261025-001。
 */
test('队列已结束但确认未闭环时不提示可启动新一轮', async function test_队列已结束但确认未闭环时不提示可启动新一轮(t) {
  // 输入：【文件】结束批次及未闭环的待确认提交；【界面】查看待确认卡；【Agent】按批次号核对和领取。
  const f = await i_openDevelop(t, i_boardData({ seed(fs) {
    i_seedDevelopConfirm(fs);
    i_seedBatch(fs, { status: 'finished' });
  } }));
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "队列已结束但确认未闭环时不提示可启动新一轮：f.page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  const check = await f_mockAgent.json(['batch', 'check', '--batch', i_BATCH_ID]);
  const next = await f_mockAgent.run(['batch', 'next', '--batch', i_BATCH_ID, '--by', 'mock-agent']);
  assert.equal(check.nextAction, 'stop', '待确认提交应阻止继续');
  assert.match(check.notice, /待人工确认/, '核对应指出仍有待确认提交');
  assert.doesNotMatch(check.notice, /可启动新一轮/, '待确认时不得提示启动新一轮');
  assert.notEqual(next.code, 0, '待确认时不能继续领取');
  const after = await f_mockAgent.json(['batch', 'check', '--batch', i_BATCH_ID]);
  assert.equal(after.status, 'finished', '核对不能改变历史批次状态');
});

/**
 * 场景：待确认提交与待人工核对的批次同时存在。
 * 输入：【文件】待确认提交、待核对批次及失败记录；【界面】查看任务；【Agent】核对批次。
 * 预期：核对优先提示处理失败记录，不继续派发。
 * 单号：BUG-20261025-001。
 */
test('待确认提交与失败记录并存时优先提示人工核对', async function test_待确认提交与失败记录并存时优先提示人工核对(t) {
  // 输入：【文件】待确认提交、待核对批次及失败记录；【界面】查看任务；【Agent】核对批次。
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    i_seedBatch(fs, { status: 'needs_attention' });
    i_seedRun(fs, { phase: 'failed', reason: '模拟执行失败' });
  } }));
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "待确认提交与失败记录并存时优先提示人工核对：f.page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  const check = await f_mockAgent.json(['batch', 'check', '--batch', i_BATCH_ID]);
  assert.equal(check.nextAction, 'needs_attention', '失败记录应要求人工核对');
  assert.match(check.notice, /任务待人工核对/, '核对提示应说明失败记录需要人工处理');
});

/**
 * 场景：收尾存在待人工路径时，任务页置顶挂起卡片与队列暂停通知。
 * 输入：【文件】收尾挂起世界种子（waiting develop 确认 + running 批次 pauseRequested）+ 初始文件变更；【界面】任务模块「AI 开发」面板。
 * 预期：挂起卡片带「查看并确认」与「重新核验」；概况显示队列已暂停并指名待人工确认提交。
 * 单号：REQ-20261031-004；来源 auto-commit-pre-dirty-20260913-006.test.mjs#P3（实际收口流程见 batch-agent.test.mjs）。
 */
test('SC-BATCH-36 收尾挂起卡片与队列暂停通知', async function test_SC_BATCH_36_收尾挂起卡片与队列暂停通知(t) {
  // 输入：装载收尾挂起世界并打开任务面板
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    i_seedBatch(fs, { pauseRequested: true });
  }, gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] }));
  // 预期 1：挂起卡片可见，带查看与核验入口
  const card = f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`);
  await expect(card, "挂起卡片可见，带查看与核验入口：card").toBeVisible();
  await expect(card.getByRole('button', { name: '查看并确认' }), "挂起卡片可见，带查看与核验入口：card.getByRole('button', { name: '查看并确认' })").toBeVisible();
  await expect(card.getByRole('button', { name: '重新核验' }), "挂起卡片可见，带查看与核验入口：card.getByRole('button', { name: '重新核验' })").toBeVisible();
  // 预期 2：队列阻塞横幅与暂停通知可见，卡片含原因与提交统计
  await expect(f.page.locator('#batchDrawer'), "队列阻塞横幅与暂停通知可见，卡片含原因与提交统计：f.page.locator('#batchDrawer')").toContainText('待人工确认（1）——阻塞队列，确认后才继续');
  await expect(f.page.locator('#batchDrawer'), "队列阻塞横幅与暂停通知可见，卡片含原因与提交统计：f.page.locator('#batchDrawer')").toContainText('已请求暂停后续领取');
  await expect(f.page.locator('#batchDrawer'), "队列阻塞横幅与暂停通知可见，卡片含原因与提交统计：f.page.locator('#batchDrawer')").toContainText('待人工确认提交');
  await expect(f.page.locator('#batchDrawer'), "队列阻塞横幅与暂停通知可见，卡片含原因与提交统计：f.page.locator('#batchDrawer')").toContainText('自动提交不完整');
});

/**
 * 场景：确认并继续真实补交后恢复——记录闭环、挂起卡片退场。
 * 输入：【文件】同 SC-BATCH-36 种子；【命令】用户级 npm 测试通过；【界面】查看并确认 → 确认并继续。
 * 预期：确认记录 resolved；git 账本产生补交提交；挂起卡片退场。
 * 单号：REQ-20261031-004；来源 auto-commit-pre-dirty-20260913-006.test.mjs#P6（回执重试见 batch-agent.test.mjs）。
 */
test('SC-BATCH-37 确认并继续后挂起退场', async function test_SC_BATCH_37_确认并继续后挂起退场(t) {
  let f;
  // 输入：装载收尾挂起世界（porcelain 随补交提交动态收敛；项目无测试脚本——服务端按声明文件范围核验）
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }, null, 2) + '\n');
    i_seedBatch(fs, { pauseRequested: true });
  }, gitChanges: dirty }));
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await expect(f.page.locator('#confirmForm'), "SC-BATCH-37 确认并继续后挂起退场：f.page.locator('#confirmForm')").toBeVisible();
  // 输入：点确认并继续（授权补交剩余路径）
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：确认记录闭环为 resolved
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000 , message: "确认记录闭环为 resolved：() => t_confirmRecord(f).state"}).toBe('resolved');
  // 预期 2：补交提交落 git 账本
  await expect.poll(() => JSON.stringify(f.environment.git.i_log()), { timeout: 20_000 , message: "补交提交落 git 账本：() => JSON.stringify(f.environment.git.t_log())"}).toContain('人工确认补交');
  // 预期 3：挂起卡片退场
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "挂起卡片退场：f.page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toHaveCount(0);
});

/**
 * 场景：保持挂起不解除队列。
 * 输入：【文件】同 SC-BATCH-36 种子；【界面】面板内填写说明后点「保持挂起」。
 * 预期：面板消息已保持挂起；记录仍 waiting；挂起卡片与队列暂停通知保持。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P6（面板语义详见 SC-CONFIRM-07）。
 */
test('SC-BATCH-38 保持挂起队列不恢复', async function test_SC_BATCH_38_保持挂起队列不恢复(t) {
  // 输入：装载收尾挂起世界，面板内保持挂起
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    i_seedBatch(fs, { pauseRequested: true });
  }, gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] }));
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await f.page.locator('#confirmNote').fill('稍后核对');
  await f.page.locator('#confirmKeepBtn').click();
  // 预期 1：面板确认已保持挂起，记录仍 waiting
  await expect(f.page.locator('#confirmPanelMsg'), "面板确认已保持挂起，记录仍 waiting：f.page.locator('#confirmPanelMsg')").toContainText('已保持挂起');
  assert.equal(i_confirmRecord(f).state, 'waiting', '保持挂起不得解除记录');
  // 预期 2：挂起卡片（含保持说明）与队列阻塞横幅保持
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "挂起卡片（含保持说明）与队列阻塞横幅保持：f.page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  await expect(f.page.locator('#batchDrawer'), "挂起卡片（含保持说明）与队列阻塞横幅保持：f.page.locator('#batchDrawer')").toContainText('保持挂起说明：稍后核对');
  await expect(f.page.locator('#batchDrawer'), "挂起卡片（含保持说明）与队列阻塞横幅保持：f.page.locator('#batchDrawer')").toContainText('待人工确认（1）——阻塞队列，确认后才继续');
});

/**
 * 场景：正常收尾（无待人工路径）无挂起面。
 * 输入：【文件】running 批次 + planned 条目、无确认记录；【界面】任务模块「AI 开发」面板。
 * 预期：无挂起卡片；概况无「队列已暂停」通知。
 * 单号：REQ-20261031-004；来源 auto-commit-pre-dirty-20260913-006.test.mjs#P4（实际收口流程见 batch-agent.test.mjs）。
 */
test('SC-BATCH-39 正常收尾无挂起面', async function test_SC_BATCH_39_正常收尾无挂起面(t) {
  // 输入：装载无确认记录的运行中批次
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) { i_seedBatch(fs); } }));
  // 预期 1：无挂起卡片
  await expect(f.page.locator('[data-confirm-card]'), "无挂起卡片：f.page.locator('[data-confirm-card]')").toHaveCount(0);
  // 预期 2：概况无队列暂停通知
  await expect(f.page.locator('#batchDrawer'), "概况无队列暂停通知：f.page.locator('#batchDrawer')").not.toContainText('队列已暂停');
});
