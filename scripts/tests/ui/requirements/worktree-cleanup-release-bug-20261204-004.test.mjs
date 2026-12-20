// BUG-20261204-004 看板条目详情的「解除清理记录」入口：合回后复验失败、修复必须重新开发时，人工在
// 「已合回，收口待处理」提示条点「解除清理记录」，在确认框里填写原因并确认；服务端解除清理记录，
// 工作区与分支保留，条目可以重新认领。另覆盖：解除失败时的反馈与重试、旧版本留下的「已停放但仍有
// 清理记录」照常显示收口待处理、英文界面。
// 看板服务经 i_openReqBoard 启动真实 atb serve 并导航首页；认领与上报经模拟 Agent 走真实 CLI，
// 复验用例进程的结果只在外部命令边界控制，页面只做人工的真实点击，不造状态（旧版本记录形态的
// 输入除外，见对应用例）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openReqBoard, i_boardData, i_item, i_itemDirectory, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_SEL, i_lane, i_openItem, i_rowOf } from '../../lib/req-selectors.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'release-dev';
const f_CASE_REL = 'scripts/tests/bin/example.test.mjs';
const f_RELEASE_PATH = (id) => `/api/item/${id}/worktree-cleanup/release`;
const f_REASON = '修复需要重新开发才能进入 dev';
const f_confirmBox = (f) => f.page.locator('.confirm-wrap .confirm-box');

// 私有：条目的工作区记录文件（运行数据，看板目录 runtime 下）。
const f_recordFile = (id) => `${i_BOARD_ROOT}/runtime/workspaces/${id}.json`;

// 私有：读条目当前的工作区记录；记录已被清理时返回 null。
function f_recordOf(id) {
  return liteFs.existsSync(f_recordFile(id)) ? JSON.parse(liteFs.readFileSync(f_recordFile(id), 'utf8')) : null;
}

// 私有：走到「已合回、收口待处理」——模拟 Agent 认领、在工作区登记用例并上报；修复不在 dev 上，
// 所以主工作区的关联用例始终失败。calls 记录每次关联用例进程的运行目录。只做装配、操作与读取。
async function f_reachPending(t, f, a, calls) {
  await f_agent.call(['claim', a.id, '--by', f_OWNER]);
  const worktree = (await f_agent.json(['show', a.id])).worktree;
  if (typeof worktree?.path !== 'string') return { worktree, reported: null, pending: null };
  const itemRel = path.relative(i_PROJECT_ROOT, i_itemDirectory(a));
  liteFs.mkdirSync(path.dirname(path.join(worktree.path, f_CASE_REL)), { recursive: true });
  liteFs.writeFileSync(path.join(worktree.path, f_CASE_REL), "import { test } from 'node:test';\ntest('验证示例', function testExample() {});\n");
  liteFs.writeFileSync(path.join(worktree.path, itemRel, 'test-cases.md'),
    '# 测试用例\n\n```code-ref-js\n' + JSON.stringify({ path: f_CASE_REL, method: 'testExample' }) + '\n```\n');
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun((call) => {
    if (!call.argv.includes('--test') || !call.argv.some((arg) => arg.endsWith(f_CASE_REL))) return undefined;
    const inMain = call.options.cwd === i_PROJECT_ROOT;
    calls.push(call.options.cwd);
    return { status: inMain ? 1 : 0, stdout: (inMain ? 'not ok' : 'ok') + ' 1 - 验证示例\n', stderr: '' };
  });
  const reported = await f_agent.run(['report', a.id, '--summary', '开发自测通过', '--by', f_OWNER]);
  const pending = (await f_agent.json(['show', a.id])).worktree;
  return { worktree, reported, pending };
}

// 私有：打开「待确认」档里该条目的详情，返回提示条定位器。
async function f_openPendingDetail(f, a) {
  await i_lane(f, 'merged'); // REQ-20261215-003：上报收口合回落账后条目自动置为已合入，在已合入档
  await i_openItem(f, a.id);
  const notice = f.page.locator('#drawer .wt-notice');
  await notice.waitFor({ state: 'visible' });
  return notice;
}

// 私有：在解除确认框里填写原因并点「确认解除」。
async function f_confirmRelease(f, reason) {
  const box = f_confirmBox(f);
  await box.locator('textarea').fill(reason);
  await box.locator('.modal-foot button', { hasText: '确认解除' }).click({ timeout: 10_000 });
}

/**
 * 场景：SC-11 看板条目详情经「解除清理记录」解除：确认框说明影响并要求填写原因，确认后工作区保留。
 * 输入：【命令】模拟 Agent 认领、登记用例、上报（主工作区复验失败）；【界面】切到「待确认」打开详情，
 *       点「解除清理记录」，先点「取消」，再打开、填写原因、点「确认解除」。
 * 预期：提示条有「解除清理记录」按钮且原有「重试收口」保留，此时未发请求；确认框列出原合回提交、说明
 *       「保留」「不再复验」，有原因输入框，原因为空时「确认解除」不可用；取消不发请求；确认后恰好一次
 *       POST /api/item/<ID>/worktree-cleanup/release 且请求体带原因，提示「已解除清理记录」，提示条消失；
 *       工作区记录里清理记录消失、状态为已停放、留痕操作者为看板；工作区目录保留；dev 不动；不运行关联用例。
 * 单号：BUG-20261204-004（EXPECT-05）。
 */
test('SC-11 看板详情经「解除清理记录」解除并保留工作区', async function testBoardReleasesCleanupRecord(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const calls = [];
  const scene = await f_reachPending(t, f, a, calls);
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：上报复验失败后工作区应是已合回待处理');
  const mergedTip = f_recordOf(a.id)?.cleanup?.mergedTip;
  const worktreePath = scene.worktree?.path;
  const devTip = f.environment.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const runsBefore = calls.length;
  const releasePath = f_RELEASE_PATH(a.id);

  // 输入：打开条目详情，读提示条
  const notice = await f_openPendingDetail(f, a);
  const button = notice.getByRole('button', { name: '解除清理记录' });
  // 预期 1：提示条里有「解除清理记录」按钮，原有按钮保留，尚未发请求
  assert.equal(await button.count(), 1, '收口待处理的提示条应提供「解除清理记录」按钮');
  assert.equal(await notice.getByRole('button', { name: '重试收口' }).count(), 1, '原有的「重试收口」应保留');
  assert.equal(f.requests('POST', releasePath).length, 0, '只读查看详情不应发起解除');

  // 输入：点新按钮，读确认框
  await button.click();
  const box = f_confirmBox(f);
  await box.waitFor({ state: 'visible' });
  const boxText = await box.innerText();
  // 预期 2：确认框说明影响、列出原合回提交，原因必填
  assert.ok(boxText.includes('解除清理记录'), `确认框标题应说明是解除清理记录：${boxText}`);
  assert.ok(boxText.includes(String(mergedTip).slice(0, 7)), `确认框应显示原合回提交的短号：${boxText}`);
  assert.ok(boxText.includes('保留') && boxText.includes('不再复验'), `确认框应说明已合回的提交保留、不再复验：${boxText}`);
  assert.equal(await box.locator('textarea').count(), 1, '确认框应提供解除原因的输入框');
  const confirmButton = box.locator('.modal-foot button', { hasText: '确认解除' });
  assert.equal(await confirmButton.count(), 1, `确认框应提供「确认解除」按钮：${boxText}`);
  assert.equal(await confirmButton.isDisabled(), true, '原因为空时「确认解除」应不可用');
  assert.equal(f.requests('POST', releasePath).length, 0, '确认前不应发起解除');

  // 输入：点「取消」
  await box.locator('.modal-foot button', { hasText: '取消' }).click();
  await box.waitFor({ state: 'detached' });
  // 预期 3：取消不发请求、现场不变
  assert.equal(f.requests('POST', releasePath).length, 0, '取消不应发起解除');
  assert.equal(f_recordOf(a.id)?.cleanup?.mergedTip, mergedTip, '取消后清理记录应原样保留');

  // 输入：再次打开，填写原因并确认
  await button.click();
  await box.waitFor({ state: 'visible' });
  await f_confirmRelease(f, f_REASON);
  await expect(f.page.locator(i_SEL.toast), '应提示已解除清理记录').toContainText('已解除清理记录');

  // 预期 4：恰好一次请求且带原因
  const sent = f.requests('POST', releasePath);
  assert.equal(sent.length, 1, '确认后应只发起一次解除请求');
  assert.equal(JSON.parse(sent[0].body).reason, f_REASON, '解除请求应带上填写的原因');

  // 预期 5：清理记录消失、工作区保留、留痕可查；dev 不动；不运行关联用例
  const record = f_recordOf(a.id);
  assert.equal(record?.cleanup, undefined, '解除后工作区记录不应再有清理记录');
  assert.equal(record?.state, 'parked', '解除后工作区记录应变为已停放');
  assert.equal(record?.releasedCleanup?.reason, f_REASON, '解除留痕应记下填写的原因');
  assert.equal(record?.releasedCleanup?.by, 'board', '看板发起的解除，留痕的操作者应是看板');
  assert.equal(liteFs.existsSync(worktreePath), true, '解除应保留工作区目录');
  assert.equal(f.environment.git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devTip, '解除不得改动 dev');
  assert.equal(calls.length, runsBefore, '解除不得运行关联用例');

  // 预期 6：提示条不再显示收口待处理
  await expect(notice, '解除成功后收口待处理的提示条应消失').toHaveCount(0);
  assert.doesNotMatch(await f.page.locator('#drawer').innerText(), /已合回，收口待处理/, '详情不应再显示收口待处理');
});

/**
 * 场景：SC-12 看板解除失败时保留确认框与已填原因并说明失败，可以直接重试成功。
 * 输入：【命令】同 SC-11 现场；【网络】为解除请求注入一次失败回包（503，请求不到达服务端）；
 *       【界面】点「解除清理记录」、填写原因、点「确认解除」；再次点「确认解除」。
 * 预期：失败时确认框保留、原因仍在、框内显示失败原因，「确认解除」恢复可用；清理记录不变、没有解除留痕；
 *       重试成功：确认框关闭、提示「已解除清理记录」、清理记录消失，共两次请求且都带原因。
 * 单号：BUG-20261204-004（EXPECT-05）。
 */
test('SC-12 看板解除失败时保留原因并可重试', async function testBoardReleaseFailureKeepsReasonAndRetries(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const calls = [];
  const scene = await f_reachPending(t, f, a, calls);
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：上报复验失败后工作区应是已合回待处理');
  const mergedTip = f_recordOf(a.id)?.cleanup?.mergedTip;
  const releasePath = f_RELEASE_PATH(a.id);
  // 输入：为解除请求注入一次失败回包
  f.environment.http.injectFault({ method: 'POST', path: releasePath, status: 503, body: { error: '解除清理记录失败（注入）' }, once: true });
  const notice = await f_openPendingDetail(f, a);
  const button = notice.getByRole('button', { name: '解除清理记录' });
  assert.equal(await button.count(), 1, '收口待处理的提示条应提供「解除清理记录」按钮');
  await button.click();
  const box = f_confirmBox(f);
  await box.waitFor({ state: 'visible' });
  await f_confirmRelease(f, f_REASON);

  // 预期 1：确认框保留并显示失败原因，已填原因不丢，可以再次确认
  await expect(box, '解除失败时确认框应保留并显示失败原因').toContainText('解除清理记录失败');
  assert.equal(await box.locator('textarea').inputValue(), f_REASON, '解除失败时已填写的原因不应丢失');
  await expect(box.locator('.modal-foot button', { hasText: '确认解除' }), '解除失败后「确认解除」应恢复可用').toBeEnabled();
  assert.equal(f_recordOf(a.id)?.cleanup?.mergedTip, mergedTip, '解除失败时清理记录应原样保留');
  assert.equal(f_recordOf(a.id)?.releasedCleanup, undefined, '解除失败时不得写解除留痕');
  assert.equal(await f.page.locator('#drawer .wt-notice').count(), 1, '解除失败时收口待处理的提示条应保留');

  // 输入：故障是一次性的，直接再次确认
  await box.locator('.modal-foot button', { hasText: '确认解除' }).click({ timeout: 10_000 });
  await expect(f.page.locator(i_SEL.toast), '重试成功应提示已解除清理记录').toContainText('已解除清理记录');

  // 预期 2：重试成功
  await expect(box, '重试成功后确认框应关闭').toHaveCount(0);
  const sent = f.requests('POST', releasePath);
  assert.equal(sent.length, 2, '失败一次后重试，共应发起两次解除请求');
  assert.deepEqual(sent.map((request) => JSON.parse(request.body).reason), [f_REASON, f_REASON], '两次请求都应带上原因');
  assert.equal(f_recordOf(a.id)?.cleanup, undefined, '重试成功后清理记录应消失');
  assert.equal(f_recordOf(a.id)?.releasedCleanup?.reason, f_REASON, '重试成功后应记下解除原因');
});

/**
 * 场景：SC-13 记录状态是「已停放」但清理记录仍在（旧版本留下的形态，BUG-20261203-006 的真实记录就是这样）时，
 *       看板照常显示「已合回，收口待处理」与解除入口，并可以经看板解除。
 * 输入：【命令】同 SC-11 现场；【文件】把工作区记录的状态字段改写成「已停放」（模拟旧版本停放时写出的记录，
 *       清理记录与复验记录原样保留）；【界面】打开详情，点「解除清理记录」、填写原因、确认。
 * 预期：atb show --json 的工作区状态是 cleanup-pending；卡片标注与详情提示条都按「已合回，收口待处理」显示，
 *       不显示「已停放」；提示条有「重试收口」与「解除清理记录」；经看板解除后清理记录消失。
 * 单号：BUG-20261204-004（EXPECT-05）。
 */
test('SC-13 已停放但仍有清理记录的条目照常显示收口待处理与解除入口', async function testBoardShowsPendingForLegacyParkedRecord(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const calls = [];
  const scene = await f_reachPending(t, f, a, calls);
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：上报复验失败后工作区应是已合回待处理');
  const mergedTip = f_recordOf(a.id)?.cleanup?.mergedTip;
  // 输入：模拟旧版本写出的记录形态——状态是「已停放」，清理记录仍在
  const legacy = { ...f_recordOf(a.id), state: 'parked', reason: '旧版本停放时写下的原因' };
  liteFs.writeFileSync(f_recordFile(a.id), JSON.stringify(legacy, null, 2));

  // 预期 1：产品接口按「已合回待处理」呈现，不再显示已停放
  assert.equal((await f_agent.json(['show', a.id])).worktree?.state, 'cleanup-pending', '记录仍有清理记录时，atb show --json 应按已合回待处理呈现');

  // 输入：打开条目详情，读卡片标注与提示条
  const notice = await f_openPendingDetail(f, a);
  // 预期 2：卡片与提示条都按收口待处理显示，带全部恢复入口
  assert.match(await f.page.locator(i_rowOf(a.id)).innerText(), /已合回，清理待处理/, '卡片标注应显示已合回待处理');
  assert.doesNotMatch(await f.page.locator(i_rowOf(a.id)).innerText(), /已停放/, '仍有清理记录时卡片不应显示已停放');
  assert.match(await notice.innerText(), /已合回，收口待处理/, '详情提示条应显示已合回、收口待处理');
  assert.equal(await notice.getByRole('button', { name: '重试收口' }).count(), 1, '提示条应保留「重试收口」');
  const button = notice.getByRole('button', { name: '解除清理记录' });
  assert.equal(await button.count(), 1, '提示条应提供「解除清理记录」');

  // 输入：经看板解除
  await button.click();
  const box = f_confirmBox(f);
  await box.waitFor({ state: 'visible' });
  await f_confirmRelease(f, f_REASON);
  await expect(f.page.locator(i_SEL.toast), '应提示已解除清理记录').toContainText('已解除清理记录');

  // 预期 3：清理记录消失，留痕记下原因
  assert.equal(f_recordOf(a.id)?.cleanup, undefined, '解除后清理记录应消失');
  assert.equal(f_recordOf(a.id)?.releasedCleanup?.mergedTip, mergedTip, '解除留痕应记下被解除的合回提交');
  assert.equal(f.requests('POST', f_RELEASE_PATH(a.id)).length, 1, '应只发起一次解除请求');
});

/**
 * 场景：SC-14 英文界面下，解除入口、确认框与提示都是英文。
 * 输入：【命令】同 SC-11 现场；【界面】切到英文后打开详情，点「Release pending cleanup」，
 *       填写原因、点「Confirm release」。
 * 预期：提示条按钮为「Release pending cleanup」，原有按钮为「Retry verification」；确认框不残留中文并列出
 *       「Merged commit:」；确认后提示以「Pending cleanup released」开头且不含中文；清理记录消失。
 * 单号：BUG-20261204-004（EXPECT-07）。
 */
test('SC-14 英文界面下解除入口、确认框与提示均为英文', async function testBoardReleaseEntryIsTranslated(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const calls = [];
  const scene = await f_reachPending(t, f, a, calls);
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：上报复验失败后工作区应是已合回待处理');
  // 输入：切到英文（语言按钮在顶栏，需在打开详情前切换）
  await f.page.locator('#btnLang').click();
  const notice = await f_openPendingDetail(f, a);
  const button = notice.getByRole('button', { name: 'Release pending cleanup' });

  // 预期 1：提示条按钮是英文，原有按钮的英文不回归
  assert.equal(await button.count(), 1, '英文界面应提供「Release pending cleanup」按钮');
  assert.equal(await notice.getByRole('button', { name: 'Retry verification' }).count(), 1, '英文界面应保留「Retry verification」');

  // 输入：打开确认框，填写原因并确认
  await button.click();
  const box = f_confirmBox(f);
  await box.waitFor({ state: 'visible' });
  const boxText = await box.innerText();
  // 预期 2：确认框是英文并列出原合回提交
  assert.ok(boxText.includes('Release pending cleanup'), `英文界面确认框标题应为英文：${boxText}`);
  assert.ok(boxText.includes('Merged commit:'), `英文界面确认框应列出原合回提交：${boxText}`);
  assert.doesNotMatch(boxText, /[\u4e00-\u9fff]/, `英文界面确认框不应残留中文：${boxText}`);
  await box.locator('textarea').fill('Fix must be redeveloped');
  await box.locator('.modal-foot button', { hasText: 'Confirm release' }).click({ timeout: 10_000 });
  await expect(f.page.locator(i_SEL.toast), '英文界面应提示已解除').toContainText('Pending cleanup released');

  // 预期 3：提示是英文，清理记录消失
  const toastText = await f.page.locator(i_SEL.toast).innerText();
  assert.doesNotMatch(toastText, /[\u4e00-\u9fff]/, `英文界面提示不应残留中文：${toastText}`);
  assert.equal(f_recordOf(a.id)?.cleanup, undefined, '英文界面解除后清理记录应消失');
});

// ---------- QA 补充用例（2026-12-06）：对照规格补缺口 + 头脑风暴补路径分支 ----------

// 私有：文件存在时删除（用例清理兜底；收口互斥锁可能已在用例内移除）。
function f_removeFileIfPresent(file) {
  if (liteFs.existsSync(file)) liteFs.unlinkSync(file);
}

// 私有：解除确认框里的原因输入框、「取消」与「确认解除」按钮（沿用 SC-11 的确认框定位）。
function f_releaseControls(f) {
  const box = f_confirmBox(f);
  return { box, textarea: box.locator('textarea'), cancel: box.locator('.modal-foot button', { hasText: '取消' }), ok: box.locator('.modal-foot button', { hasText: '确认解除' }) };
}

// 私有：解除留痕账本文件（运行数据，看板目录 runtime 下）。
function f_ledgerOf(id) {
  const file = `${i_BOARD_ROOT}/runtime/workspaces/${id}.releases.json`;
  return liteFs.existsSync(file) ? JSON.parse(liteFs.readFileSync(file, 'utf8')) : null;
}

/**
 * 场景：SC-25 解除请求在途时「取消」与「确认解除」都置灰，Esc 与点击遮罩都不关闭确认框；服务返回后只发过一次请求。
 * 输入：【命令】同 SC-11 现场；【网络】把解除请求挂起（到达服务端前等待放行）；【界面】填写原因、点「确认解除」，
 *       按 Esc、点「取消」、点遮罩；放行请求。
 * 预期：在途时两个按钮都不可用，确认框保留，清理记录仍在；放行后提示「已解除清理记录」、确认框关闭；
 *       全程只有一次解除请求；工作区目录保留。
 * 单号：BUG-20261204-004（EXPECT-05）。
 */
test('SC-25 解除请求在途时按钮置灰且确认框不关闭', async function testBoardReleaseInFlightDisablesButtons(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const calls = [];
  const scene = await f_reachPending(t, f, a, calls);
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：上报复验失败后工作区应是已合回待处理');
  const mergedTip = f_recordOf(a.id)?.cleanup?.mergedTip;
  const releasePath = f_RELEASE_PATH(a.id);
  const gate = Promise.withResolvers();
  const removeGate = f.environment.http.injectFault({ method: 'POST', path: releasePath, wait: gate.promise, once: true });
  try {
    // 输入：打开确认框、填写原因、确认（请求被挂起）
    const notice = await f_openPendingDetail(f, a);
    await notice.getByRole('button', { name: '解除清理记录' }).click();
    const { box, textarea, cancel, ok } = f_releaseControls(f);
    await box.waitFor({ state: 'visible' });
    await textarea.fill(f_REASON);
    await ok.click();
    await expect.poll(() => f.requests('POST', releasePath).length, { message: '解除请求应已发出一次' }).toBe(1);

    // 预期 1：在途时两个按钮都置灰，确认框与清理记录都保留
    await expect(ok, '请求进行中「确认解除」应置灰').toBeDisabled();
    await expect(cancel, '请求进行中「取消」应置灰').toBeDisabled();
    await f.page.keyboard.press('Escape');
    await cancel.evaluate((button) => button.click());
    await f.page.locator('.confirm-wrap').click({ position: { x: 2, y: 2 } });
    await expect(box, '请求进行中 Esc、取消、遮罩都不应关闭确认框').toHaveCount(1);
    assert.equal(f_recordOf(a.id)?.cleanup?.mergedTip, mergedTip, '请求返回前清理记录应仍在');

    // 输入：放行请求
    gate.resolve();
    await expect(f.page.locator(i_SEL.toast), '放行后应提示已解除清理记录').toContainText('已解除清理记录');

    // 预期 2：确认框关闭，只发过一次请求，清理记录消失
    await expect(box, '放行并成功后确认框应关闭').toHaveCount(0);
    assert.equal(f.requests('POST', releasePath).length, 1, '在途期间的操作不得重复发起解除');
    assert.equal(f_recordOf(a.id)?.cleanup, undefined, '放行成功后清理记录应消失');
  } finally {
    gate.resolve();
    removeGate();
  }
});

/**
 * 场景：SC-26 解除接口对缺失或空白原因、以及收口处理进行中给出真实的拒绝，确认框保留原因并可重试。
 * 输入：【命令】同 SC-11 现场；【接口】直接请求解除接口且原因缺失、原因为纯空白；【文件】放置该条目的收口互斥锁
 *       （收口处理进行中）后经确认框解除；移走锁文件后再次确认。
 * 预期：原因缺失与空白都是非 2xx，error 说明必须写原因；收口处理进行中时确认框保留、显示「收口处理正在进行」、
 *       已填原因不丢、清理记录不变、没有留痕账本；锁移走后重试成功，账本恰有一条。
 * 单号：BUG-20261204-004（EXPECT-05、EXPECT-01）。
 */
test('SC-26 解除接口与服务端拒绝原因如实呈现且可重试', async function testBoardReleaseShowsServerRejection(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const calls = [];
  const scene = await f_reachPending(t, f, a, calls);
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：上报复验失败后工作区应是已合回待处理');
  const mergedTip = f_recordOf(a.id)?.cleanup?.mergedTip;
  const releasePath = f_RELEASE_PATH(a.id);
  // 输入走测试进程的 loopback 直调面（REQ-20261208-005 起不在 page.evaluate 里发写请求）；
  // 直调面 JSON 回包只给 json 字段，error 文案从 json.error 取原文逐字断言。
  const post = (body) => f.environment.http.request('POST', releasePath, body).then((res) => ({ status: res.status, body: res.json }));

  // 输入：原因缺失、原因为纯空白
  const missing = await post({});
  const blank = await post({ reason: '   ' });
  // 预期 1：都是非 2xx，error 说明必须写原因，清理记录不变
  assert.ok(missing.status < 200 || missing.status >= 300, `原因缺失时应以非 2xx 拒绝：${missing.status} ${JSON.stringify(missing.body)}`);
  assert.match(String(missing.body?.error), /必须说明原因/, `原因缺失的 error 应说明必须写原因：${JSON.stringify(missing.body)}`);
  assert.ok(blank.status < 200 || blank.status >= 300, `原因为空白时应以非 2xx 拒绝：${blank.status} ${JSON.stringify(blank.body)}`);
  assert.equal(f_recordOf(a.id)?.cleanup?.mergedTip, mergedTip, '被拒后清理记录应仍在');

  // 输入：收口处理进行中（互斥锁被持有）时经确认框解除。BUG-20261217-011 修订：锁持有者播种为
  // 真实存活的虚拟进程（代表正在收口的进程）——收口锁获得「持有者已死按过期锁接管」语义后，
  // 原先播种的测试宿主 pid 在生产世界探测不到（已死），会被接管而误判「锁已释放」；播活进程后
  // 本用例继续验证「活持有者不被接管」，与接管语义互为边界。用例预期不变。
  const lockHolder = liteChildProcess.spawn('node', ['-e', 'setInterval(() => {}, 1000)']);
  t.after(() => lockHolder.kill('SIGKILL'));
  const lockFile = `${i_BOARD_ROOT}/runtime/workspaces/${a.id}.closeout.lock`;
  liteFs.writeFileSync(lockFile, JSON.stringify({ pid: lockHolder.pid }));
  t.after(() => f_removeFileIfPresent(lockFile));
  const notice = await f_openPendingDetail(f, a);
  await notice.getByRole('button', { name: '解除清理记录' }).click();
  const { box, textarea, cancel, ok } = f_releaseControls(f);
  await box.waitFor({ state: 'visible' });
  await f_confirmRelease(f, f_REASON);

  // 预期 2：服务端拒绝如实显示在确认框里，原因不丢，可重试，现场不变
  await expect(box, '收口处理进行中时确认框应保留并显示服务端原因').toContainText('收口处理');
  assert.equal(await textarea.inputValue(), f_REASON, '服务端拒绝时已填写的原因不应丢失');
  await expect(ok, '服务端拒绝后「确认解除」应恢复可用').toBeEnabled();
  await expect(cancel, '服务端拒绝后「取消」应恢复可用').toBeEnabled();
  assert.equal(f_recordOf(a.id)?.cleanup?.mergedTip, mergedTip, '服务端拒绝时清理记录应原样保留');
  assert.equal(f_recordOf(a.id)?.releasedCleanup, undefined, '服务端拒绝时不得写解除留痕');
  assert.equal(f_ledgerOf(a.id), null, '服务端拒绝时不得写留痕账本');

  // 输入：收口处理结束（锁释放）后重试
  liteFs.unlinkSync(lockFile);
  await ok.click();
  await expect(f.page.locator(i_SEL.toast), '锁释放后重试应成功').toContainText('已解除清理记录');

  // 预期 3：重试成功
  await expect(box, '重试成功后确认框应关闭').toHaveCount(0);
  assert.equal(f_recordOf(a.id)?.cleanup, undefined, '重试成功后清理记录应消失');
  assert.equal(f_recordOf(a.id)?.releasedCleanup?.reason, f_REASON, '重试成功后应记下解除原因');
  assert.equal(f_ledgerOf(a.id)?.releases?.length, 1, '重试成功后账本应恰有一条留痕');
});

/**
 * 场景：SC-27 确认框的原因输入框与提交号展示、遮罩关闭不发请求、纯空白原因不能确认；解除成功后卡片标注变化。
 * 输入：【命令】同 SC-11 现场；【界面】打开确认框读占位文字与提交号；填纯空白；填原因后点遮罩；
 *       再打开后确认；读卡片标注。
 * 预期：占位文字是「解除原因（必填）」；原合回提交显示 7 位短号、悬停标题是完整号；纯空白时「确认解除」不可用；
 *       遮罩关闭确认框且不发请求、清理记录不变；成功后卡片标注以「已停放 · 清理记录已解除：」开头并带原因，
 *       不再显示「已合回」；留痕操作者是看板。
 * 单号：BUG-20261204-004（EXPECT-05）。
 */
test('SC-27 确认框细节、遮罩关闭与成功后卡片标注', async function testBoardReleaseDialogDetailsAndCardLabel(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const calls = [];
  const scene = await f_reachPending(t, f, a, calls);
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：上报复验失败后工作区应是已合回待处理');
  const mergedTip = String(f_recordOf(a.id)?.cleanup?.mergedTip);
  const releasePath = f_RELEASE_PATH(a.id);
  const notice = await f_openPendingDetail(f, a);
  const button = notice.getByRole('button', { name: '解除清理记录' });

  // 输入：打开确认框，读占位文字与提交号
  await button.click();
  let controls = f_releaseControls(f);
  await controls.box.waitFor({ state: 'visible' });
  // 预期 1：占位文字与提交号展示
  assert.equal(await controls.textarea.getAttribute('placeholder'), '解除原因（必填）', '原因输入框的占位文字应说明原因必填');
  const mergedLine = controls.box.locator('.confirm-message').first();
  assert.equal(await mergedLine.innerText(), `原合回提交：${mergedTip.slice(0, 7)}`, '确认框应显示原合回提交的 7 位短号');
  assert.equal(await mergedLine.getAttribute('title'), mergedTip, '悬停应能看到原合回提交的完整号');

  // 输入：纯空白原因
  await controls.textarea.fill('   ');
  // 预期 2：纯空白时「确认解除」不可用
  assert.equal(await controls.ok.isDisabled(), true, '原因只有空白时「确认解除」应不可用');

  // 输入：填写原因后点遮罩
  await controls.textarea.fill(f_REASON);
  assert.equal(await controls.ok.isEnabled(), true, '填写原因后「确认解除」应可用');
  await f.page.locator('.confirm-wrap').click({ position: { x: 2, y: 2 } });
  await expect(controls.box, '点遮罩应关闭确认框').toHaveCount(0);
  // 预期 3：遮罩不发请求，清理记录不变
  assert.equal(f.requests('POST', releasePath).length, 0, '点遮罩不应发起解除');
  assert.equal(f_recordOf(a.id)?.cleanup?.mergedTip, mergedTip, '点遮罩后清理记录应原样保留');

  // 输入：再打开后确认
  await button.click();
  controls = f_releaseControls(f);
  await controls.box.waitFor({ state: 'visible' });
  await f_confirmRelease(f, f_REASON);
  await expect(f.page.locator(i_SEL.toast), '应提示已解除清理记录').toContainText('已解除清理记录');

  // 预期 5：卡片标注变为「已停放 · 清理记录已解除：…」，留痕操作者是看板
  // 详情刷新后卡片列表可能稍后才更新：给 3 秒窗口，仍未变化才算问题
  const labelUpdated = await expect.poll(async () => (await f.page.locator(i_rowOf(a.id)).innerText()).includes('已停放'),
    { message: '解除成功后卡片标注应更新为已停放', timeout: 3_000 }).toBe(true).then(() => true, () => false);
  assert.equal(labelUpdated, true, '解除成功后 3 秒内卡片标注应更新为已停放');
  const cardText = await f.page.locator(i_rowOf(a.id)).innerText();
  assert.match(cardText, /已停放 · 清理记录已解除：/, `解除成功后卡片标注应说明清理记录已解除：${cardText}`);
  assert.ok(cardText.includes(f_REASON), `卡片标注应带出解除原因：${cardText}`);
  assert.doesNotMatch(cardText, /已合回/, `解除成功后卡片不应再显示已合回：${cardText}`);
  assert.equal(f_recordOf(a.id)?.releasedCleanup?.by, 'board', '看板发起的解除，留痕的操作者应是看板');
  assert.equal(f.requests('POST', releasePath).length, 1, '点遮罩不得发请求，确认应只发一次');
});

/**
 * 场景：SC-28 在解除确认框里按 Esc 只关闭确认框：不发请求、清理记录不变，详情抽屉保持打开（一次只关一层）。
 * 输入：【命令】同 SC-11 现场；【界面】打开确认框、填写原因后按 Esc。
 * 预期：确认框关闭；没有解除请求；清理记录原样保留；条目详情（「已合回，收口待处理」提示条）仍然打开，
 *       可以再次点开「解除清理记录」。
 * 单号：BUG-20261204-004（EXPECT-05）。
 */
test('SC-28 确认框按 Esc 关闭后详情保持打开', async function testBoardReleaseEscapeKeepsDrawerOpen(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const calls = [];
  const scene = await f_reachPending(t, f, a, calls);
  // 操作前基线：条目已合回、复验失败待处理
  assert.equal(scene.pending?.state, 'cleanup-pending', '前置：上报复验失败后工作区应是已合回待处理');
  const mergedTip = String(f_recordOf(a.id)?.cleanup?.mergedTip);
  const releasePath = f_RELEASE_PATH(a.id);
  const detail = await f_openPendingDetail(f, a);

  // 输入：打开确认框、填写原因后按 Esc
  await detail.getByRole('button', { name: '解除清理记录' }).click();
  const { box, textarea } = f_releaseControls(f);
  await box.waitFor({ state: 'visible' });
  await textarea.fill(f_REASON);
  await f.page.keyboard.press('Escape');
  await expect(box, '按 Esc 应关闭确认框').toHaveCount(0);

  // 预期 1：不发请求，清理记录不变
  assert.equal(f.requests('POST', releasePath).length, 0, '按 Esc 不应发起解除');
  assert.equal(f_recordOf(a.id)?.cleanup?.mergedTip, mergedTip, '按 Esc 后清理记录应原样保留');

  // 预期 2：详情抽屉保持打开，可以再次打开确认框（一次只关一层）
  const detailStillOpen = await expect(detail, '按 Esc 关闭确认框后，条目详情的提示条应保持打开')
    .toBeVisible({ timeout: 3_000 }).then(() => true, () => false);
  assert.equal(detailStillOpen, true, '按 Esc 关闭确认框后，条目详情应保持打开（一次只关一层）');
  await detail.getByRole('button', { name: '解除清理记录' }).click();
  await expect(f_confirmBox(f), '应能再次打开解除确认框').toBeVisible();
});
