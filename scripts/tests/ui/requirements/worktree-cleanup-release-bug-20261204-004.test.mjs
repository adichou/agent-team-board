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
  await i_lane(f, 'confirming');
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
