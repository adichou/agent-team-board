// REQ-20261031-004：批量任务 auto-commit（收尾链）页面黑盒 —— 收尾结果的用户可见面。
// 断言口径：用户可见的业务规格——「待人工确认提交」挂起卡片、确认闭环的队列恢复。
// REQ-20261201-012：批次账本与暂停控件取消——运行态由 loop 运行账本推导（无 batchId 的
// run.json、phase 字段），核对/领取走 atb loop check / loop next。
// 确认记录种子复用 tasks 模块 confirm-data（收尾挂起的真实落账形态）。
// 页面启动、模拟 Agent 实际回执及 Git 收口的联动场景见 batch-agent.test.mjs；
// 前身 auto-commit-pre-dirty-20260913-006.test.mjs 已退役。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_PROJECT_ROOT, i_BOARD_ROOT, i_openDevelop, i_seedRun, i_boardData, i_item } from '../../lib/batch-util.mjs';
import { i_CONFIRM_ID, i_confirmRecord } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

// 私有：把收尾挂起种子的运行记录对齐当前生产 run.json 形态——git-flow 落账用 phase 字段
//（loop 视图按 phase 判终态；旧种子只有 status 字段会被当成在途运行）。
function f_alignConfirmRunShape(fs) {
  const runFile = `${i_BOARD_ROOT}/runtime/dispatch/runs/run-mockconfirm1/run.json`;
  const run = JSON.parse(fs.readTextFile(runFile));
  run.phase = 'reported';
  fs.writeFileSync(runFile, JSON.stringify(run));
}

/**
 * 场景：A 等待人工确认提交时，B 照常可被领走，A 等待确认；人确认并继续后确认闭环、核对继续放行。
 * 输入：【文件】待确认提交、运行中批次及另一条已计划需求；【界面】确认补交；【Agent】核对和领取。
 * 预期：确认前核对放行（不再整队暂停）、B 可被领取；确认记录在领取后仍 waiting；人确认后
 * 记录 resolved、核对仍为 continue。
 * 单号：BUG-20261025-001；经 REQ-20261129-001 修订——原用例断言「待确认提交阻塞 Agent 领取」，
 * 现规格为待确认提交只暂停该条目的收口，后续条目继续派发。
 */
test('待确认提交不阻塞 Agent 领取，确认完成后继续派发', async function test_待确认提交不阻塞_Agent_领取_确认完成后继续派发(t) {
  // 输入：装载收尾挂起世界并打开任务面板（REQ-20261201-012：无批次账本，挂起即实时世界）
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    f_alignConfirmRunShape(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
  }, gitChanges: dirty }));
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), '待确认提交不阻塞 Agent 领取，确认完成后继续派发：待确认提交卡片应可见').toBeVisible();
  // 预期 0b：挂起横幅如实说明后续条目继续派发（REQ-20261201-012 后无暂停控件，暂停通知随批次机制取消）
  await expect(f.page.locator('#batchDrawer .confirm-queue-banner'), '待确认提交不阻塞 Agent 领取，确认完成后继续派发：应显示后续继续派发横幅').toContainText('后续条目继续派发');
  const check = await f_mockAgent.json(['loop', 'check']);
  const next = await f_mockAgent.json(['loop', 'next', '--by', 'mock-agent']);
  assert.equal(check.nextAction, 'continue', '待确认期间核对应放行后续条目');
  assert.equal(next.itemId, 'REQ-20261001-001', '待确认期间应能领取下一条已计划需求');
  assert.doesNotMatch(check.notice || '', /队列挂起/, '核对提示不应再说整个队列挂起');
  assert.equal(i_confirmRecord(f).state, 'waiting', '领取后续条目不得闭环待确认提交');
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000 , message: "待确认提交不阻塞 Agent 领取，确认完成后继续派发：() => i_confirmRecord(f).state"}).toBe('resolved');
  const resumed = await f_mockAgent.json(['loop', 'check']);
  assert.equal(resumed.nextAction, 'needs_attention', 'A 确认完成后仍应等待已领取的 B 回执');
});

/**
 * 场景：存在待确认提交时，运行中的任务需要先由 Agent 核对。
 * 输入：【文件】一个待确认提交和一个正在执行的运行；【界面】查看任务面板；【Agent】核对批次。
 * 预期：页面同时展示确认与执行，核对优先提示在途运行而非继续派发。
 * 单号：BUG-20261025-001。
 */
test('待确认提交与在途执行并存时优先提示核对在途', async function test_待确认提交与在途执行并存时优先提示核对在途(t) {
  // 输入：【文件】一个待确认提交和一个正在执行的 loop 运行（REQ-20261201-012：无批次账本，
  // 在途运行 = 无 batchId 且 phase 未收尾的 run.json）；【界面】查看任务面板；【Agent】loop check。
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'in-progress', owner: 'seed-owner' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    f_alignConfirmRunShape(fs);
    i_seedRun(fs, { phase: 'running', finishedAt: null, omitFields: ['batchId'] });
  } }));
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "待确认提交与在途执行并存时优先提示核对在途：f.page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  const check = await f_mockAgent.json(['loop', 'check']);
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
  // 输入：【文件】待确认提交和在途 loop 运行；【界面】确认终止；【Agent】loop check。
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    f_alignConfirmRunShape(fs);
    i_seedRun(fs, { phase: 'running', finishedAt: null, omitFields: ['batchId'] });
  } }));
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "待确认提交存在时人工终止优先于挂起：f.page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  await f.page.locator('#batchAbort').click();
  await f.page.locator('.confirm-box .modal-foot button', { hasText: '终止任务' }).click();
  await expect(f.page.locator('#batchDrawer'), "待确认提交存在时人工终止优先于挂起：f.page.locator('#batchDrawer')").toContainText('任务已人工终止');
  // REQ-20261201-012：核对口径——在途未收尾时核对给 needs_attention（等待回执），终止态以
  // status=aborted 与「loop next 不再派发」为准（在途收尾后 stop aborted）
  const check = await f_mockAgent.json(['loop', 'check']);
  assert.equal(check.status, 'aborted', '人工终止应落为本轮终止态');
  const next = await f_mockAgent.run(['loop', 'next', '--by', 'mock-agent']);
  assert.match(next.out, /未派发/, '人工终止后不应再派发');
  assert.match(next.out, /任务已终止/, '领取应说明任务已终止');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/loop.json`)).aborted, true, '终止标记应落盘（loop 世界终止 = loop.json 标记）');
});

/**
 * 场景：结束批次仍存在未处理的人工确认时，Agent 核对历史批次。
 * 输入：【文件】结束批次及未闭环的待确认提交；【界面】查看待确认卡；【Agent】按批次号核对和领取。
 * 预期：核对保留挂起原因，不提示可启动新一轮；领取受阻，历史批次仍为结束状态。
 * 单号：BUG-20261025-001。
 */
test('队列已结束但确认未闭环时不提示可启动新一轮', async function test_队列已结束但确认未闭环时不提示可启动新一轮(t) {
  // 输入：【文件】未闭环的待确认提交（REQ-20261201-012：无批次账本，只剩确认挂起世界）；
  // 【界面】查看待确认卡；【Agent】loop check 与 loop next。
  const f = await i_openDevelop(t, i_boardData({ seed(fs) {
    i_seedDevelopConfirm(fs);
    f_alignConfirmRunShape(fs);
  } }));
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "队列已结束但确认未闭环时不提示可启动新一轮：f.page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  const check = await f_mockAgent.json(['loop', 'check']);
  const next = await f_mockAgent.run(['loop', 'next', '--by', 'mock-agent']);
  assert.equal(check.nextAction, 'stop', '待确认提交应阻止继续');
  assert.match(check.notice, /待人工确认/, '核对应指出仍有待确认提交');
  assert.doesNotMatch(check.notice, /可启动新一轮/, '待确认时不得提示启动新一轮');
  // REQ-20261201-012：loop next 的 stop（确认挂起）按退出码 0 返回——以「未派发」与同一句提示为准
  assert.match(next.out, /未派发/, '待确认时不得领取（应输出未派发说明）');
  assert.match(next.out, /待人工确认/, '领取应与核对同报待确认提交');
  const after = await f_mockAgent.json(['loop', 'check']);
  assert.equal(after.status, 'idle', '核对不能改变本轮状态（无批次账本可改；本轮保持未开始）');
  assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/runtime/dispatch/loop.json`), false, '核对与未派发领取不应写终止标记');
});

/**
 * 场景：（已随 REQ-20261201-012 淘汰，留此说明避免编号断档）原「待确认提交与失败记录并存时
 * 优先提示人工核对」：批次世界的核对在存在失败记录时给 needs_attention「任务待人工核对」并
 * 暂停派发；loop 世界失败/受阻回执只影响该条目自身（工作区停放、条目保持认领），队列照常
 * 派发后续条目，核对不再因历史失败记录整队停派——失败明细由面板记录区与计数行如实展示。
 * 单号：BUG-20261025-001（淘汰记录见 BUG-20261204-001 test-cases.md）。
 */
/**
 * 场景：收尾存在待人工路径时，任务页置顶挂起卡片与「后续条目继续派发」横幅
 *（REQ-20261201-012：暂停控件取消，挂起只针对该条目，队列横幅如实说明后续继续）。
 * 输入：【文件】收尾挂起世界种子（waiting develop 确认 + 在途 loop 运行）+ 初始文件变更；
 * 【界面】任务模块「AI 开发」面板。
 * 预期：挂起卡片带「查看并确认」与「重新核验」；横幅指名待人工确认提交与原因。
 * 单号：REQ-20261031-004；来源 auto-commit-pre-dirty-20260913-006.test.mjs#P3（实际收口流程见 batch-agent.test.mjs）。
 */
test('SC-BATCH-36 收尾挂起卡片与后续继续横幅', async function test_SC_BATCH_36_收尾挂起卡片与后续继续横幅(t) {
  // 输入：装载收尾挂起世界并打开任务面板
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    f_alignConfirmRunShape(fs);
    i_seedRun(fs, { phase: 'running', finishedAt: null, omitFields: ['batchId'] });
  }, gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] }));
  // 预期 1：挂起卡片可见，带查看与核验入口
  const card = f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`);
  await expect(card, "挂起卡片可见，带查看与核验入口：card").toBeVisible();
  await expect(card.getByRole('button', { name: '查看并确认' }), "挂起卡片可见，带查看与核验入口：card.getByRole('button', { name: '查看并确认' })").toBeVisible();
  await expect(card.getByRole('button', { name: '重新核验' }), "挂起卡片可见，带查看与核验入口：card.getByRole('button', { name: '重新核验' })").toBeVisible();
  // 预期 2：横幅说明待确认提交数量与后续继续派发（暂停通知已随 REQ-20261201-012 取消），卡片含原因
  await expect(f.page.locator('#batchDrawer .confirm-queue-banner'), "横幅应说明待确认提交并说明后续继续：f.page.locator('#batchDrawer .confirm-queue-banner')").toContainText('1 项待确认提交，后续条目继续派发');
  await expect(f.page.locator('#batchDrawer'), "横幅与卡片应含待人工确认提交与原因：f.page.locator('#batchDrawer')").toContainText('待人工确认提交');
  await expect(f.page.locator('#batchDrawer'), "横幅与卡片应含待人工确认提交与原因：f.page.locator('#batchDrawer')").toContainText('自动提交不完整');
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
    f_alignConfirmRunShape(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }, null, 2) + '\n');
    i_seedRun(fs, { phase: 'running', finishedAt: null, omitFields: ['batchId'] });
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
 * 预期：面板消息已保持挂起；记录仍 waiting；挂起卡片与横幅保持。
 * 单号：REQ-20261031-004；来源auto-commit-pre-dirty-20260913-006.test.mjs#P6（面板语义详见 SC-CONFIRM-07）。
 */
test('SC-BATCH-38 保持挂起队列不恢复', async function test_SC_BATCH_38_保持挂起队列不恢复(t) {
  // 输入：装载收尾挂起世界，面板内保持挂起
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    f_alignConfirmRunShape(fs);
    i_seedRun(fs, { phase: 'running', finishedAt: null, omitFields: ['batchId'] });
  }, gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] }));
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await f.page.locator('#confirmNote').fill('稍后核对');
  await f.page.locator('#confirmKeepBtn').click();
  // 预期 1：面板确认已保持挂起，记录仍 waiting
  await expect(f.page.locator('#confirmPanelMsg'), "面板确认已保持挂起，记录仍 waiting：f.page.locator('#confirmPanelMsg')").toContainText('已保持挂起');
  assert.equal(i_confirmRecord(f).state, 'waiting', '保持挂起不得解除记录');
  // 预期 2：挂起卡片（含保持说明）与待确认横幅保持
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), "挂起卡片（含保持说明）与横幅保持：f.page.locator(`[data-confirm-card=\"${t_CONFIRM_ID}\"]`)").toBeVisible();
  await expect(f.page.locator('#batchDrawer'), "挂起卡片（含保持说明）与横幅保持：f.page.locator('#batchDrawer')").toContainText('保持挂起说明：稍后核对');
  await expect(f.page.locator('#batchDrawer .confirm-queue-banner'), "挂起卡片（含保持说明）与横幅保持：f.page.locator('#batchDrawer .confirm-queue-banner')").toContainText('1 项待确认提交');
});

/**
 * 场景：正常收尾（无待人工路径）无挂起面。
 * 输入：【文件】在途 loop 运行 + planned 条目、无确认记录；【界面】任务模块「AI 开发」面板。
 * 预期：无挂起卡片；概况无待确认横幅。
 * 单号：REQ-20261031-004；来源 auto-commit-pre-dirty-20260913-006.test.mjs#P4（实际收口流程见 batch-agent.test.mjs）。
 */
test('SC-BATCH-39 正常收尾无挂起面', async function test_SC_BATCH_39_正常收尾无挂起面(t) {
  // 输入：装载无确认记录的在途运行
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedRun(fs, { phase: 'running', finishedAt: null, omitFields: ['batchId'] });
  } }));
  // 预期 1：无挂起卡片
  await expect(f.page.locator('[data-confirm-card]'), "无挂起卡片：f.page.locator('[data-confirm-card]')").toHaveCount(0);
  // 预期 2：概况无待确认横幅（REQ-20261201-012 后也不再有「队列已暂停」通知）
  await expect(f.page.locator('#batchDrawer'), "概况无队列暂停通知：f.page.locator('#batchDrawer')").not.toContainText('队列已暂停');
  await expect(f.page.locator('#batchDrawer .confirm-queue-banner'), "概况无待确认横幅：f.page.locator('#batchDrawer .confirm-queue-banner')").toHaveCount(0);
});
