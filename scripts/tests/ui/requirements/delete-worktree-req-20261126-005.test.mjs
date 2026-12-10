// REQ-20261126-005 看板「待接受」条目的删除入口在带有关联工作区时的页面功能用例：确认框提示会一并清理
// 工作区、确认后条目与工作区一起消失、工作区有未交付内容时删除被阻止并说明原因与路径、人工处理后可从
// 原入口重试、删除进行中入口禁用不重复提交、英文界面文案。看板服务经 i_openReqBoard 启动真实 atb serve
// 并导航首页；工作区经真实批量完善领取（refine next）创建，再由人工驳回回待接受，页面只读不造状态；
// 工作区路径取自 atb show --json。页面定位沿用 README「界面设计」列出的 data-* 标记。
// 断言用 node:assert：页面事实先经 f_eventually 等到（最多 3 秒）再断言，行为未实现时给出的是
// 断言红灯，而不是等待超时。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_clipboard, i_openReqBoard, i_boardData, i_item, i_itemDirectory, i_readState, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_SEL, i_lane, i_row, i_openItem } from '../../lib/req-selectors.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_WORKTREE_HINT = '批量完善领取已接受条目时应创建工作区并在返回里给出路径（REQ-20261125-005 SPEC-01）';
const f_DRAFT = '工作区里没提交的草稿\n';

// 私有：删除确认框与「删除被阻止」对话框（后者带 data-delete-blocked 标记）。
const f_confirmBox = (f) => f.page.locator('.confirm-wrap .confirm-box:not([data-delete-blocked])');
const f_blockedBox = (f) => f.page.locator('.confirm-box[data-delete-blocked]');
// 私有：条目的工作区记录文件（运行数据，看板目录 runtime 下）。
const f_recordFile = (id) => `${i_BOARD_ROOT}/runtime/workspaces/${id}.json`;
// 私有：分支引用是否存在——rev-parse --verify --quiet 的退出码，1 表示引用不存在。
const f_refStatus = (f, branch) => f.environment.git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]).status;

// 私有：等待一条页面事实成立（最多 3 秒），返回是否成立。登记用例据此用 node:assert 断言，
// 行为尚未实现时得到的是断言红灯而不是等待超时。
async function f_eventually(check) {
  return expect.poll(check, { message: '等待页面事实成立（最多 3 秒，结果交回用例断言）', timeout: 3000 }).toBe(true).then(() => true, () => false);
}

// 私有：装配「带工作区的待接受条目」并重新载入页面到待接受档。看板里一条已接受条目（extraItems 为
// 另外的待接受条目）+ 声明 litenvi 的清单；批量完善领取（创建工作区）后释放运行，人工驳回回待接受。
// settle 在驳回之后、重新载入之前执行。
async function f_openSubmittedWithWorktree(t, { settle = null, extraItems = [] } = {}) {
  const a = i_item(1, { status: 'accepted' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [a, ...extraItems],
    seed: (filesystem) => {
      filesystem.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', devDependencies: { 'litenvi-node': '0.1.0' } }));
    },
  }));
  // REQ-20261201-012：refine create 随批次机制取消——领取即开新一轮，refine next 直接领取
  const run = await f_agent.json(['refine', 'next', '--by', 'r1', '--json']);
  await f_agent.call(['refine', 'release', run.runId, '--reason', '换人重做']);
  await f_agent.call(['status', a.id, 'submitted']);
  const worktree = (await f_agent.json(['show', a.id])).worktree;
  if (settle) settle(worktree?.path);
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await i_lane(f, 'submitted');
  return { a, f, worktree };
}

// 私有：在确认框里点「删除」（中文界面）。
async function f_confirmDelete(f) {
  await f_confirmBox(f).getByRole('button', { name: '删除', exact: true }).click();
}

/**
 * 场景：SC-10 待接受卡片点「删除」并确认后，条目与关联工作区一并删除。
 * 输入：【界面】待接受卡片点「删除」，点「删除」确认。
 * 预期：卡片消失；条目目录、状态文件、工作区目录、工作区记录、工作分支与书签分支都不存在；dev 新增一条删除留痕提交；成功提示说明已删除并已清理关联工作区。
 * 单号：REQ-20261126-005。
 */
test('SC-10 待接受卡片删除后条目与关联工作区一并删除', async function testCardDeleteCleansWorktree(t) {
  const { a, f, worktree } = await f_openSubmittedWithWorktree(t);
  // 基线：条目在待接受，工作区目录与记录都在
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  assert.equal(i_readState(f, a.id).status, 'submitted', '基线：条目应在待接受');
  assert.equal(liteFs.existsSync(worktree.path), true, '基线：工作区目录应存在');
  assert.equal(f.environment.fs.exists(f_recordFile(a.id)), true, '基线：工作区记录应存在');
  // 输入：点卡片上的「删除」，在确认框里点「删除」
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await f_confirmBox(f).waitFor({ state: 'visible' });
  await f_confirmDelete(f);
  await i_row(f, a.id).waitFor({ state: 'detached' });
  // 预期 1：工作区目录、记录、工作分支与书签分支一并清理
  assert.equal(liteFs.existsSync(worktree.path), false, '工作区目录应随条目一并删除');
  assert.equal(f.environment.fs.exists(f_recordFile(a.id)), false, '工作区记录应删除');
  assert.equal(f_refStatus(f, worktree.branch), 1, '工作分支应删除');
  assert.equal(f_refStatus(f, worktree.bookmark), 1, '书签分支应删除');
  // 预期 2：条目目录与状态文件删除（原有行为）
  assert.equal(f.environment.fs.exists(i_itemDirectory(a)), false, '条目目录应删除');
  assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/runtime/status/${a.id}.json`), false, '状态文件应删除');
  // 预期 3：dev 新增一条删除留痕提交
  assert.equal(f.environment.git.i_log().at(-1).subject, `doc: 删除待接受条目 ${a.id}`, 'dev 最新提交应是删除留痕');
  // 预期 4：成功提示说明已删除这条条目，并已清理关联工作区
  const toastText = await f.page.locator(i_SEL.toast).textContent();
  assert.ok(toastText.includes(`已删除 ${a.id}`), `成功提示应说明已删除这条条目：${toastText}`);
  assert.ok(toastText.includes('已清理关联工作区'), `成功提示应说明已清理关联工作区：${toastText}`);
});

/**
 * 场景：SC-11 工作区有未提交改动时删除被阻止：说明原因与路径，处理后可从原入口重试。
 * 输入：【界面】打开详情，点详情里的「删除」并确认；点「复制工作区路径」；点「关闭」；【文件】删掉工作区里的未跟踪草稿；再点详情里的「删除」并确认。
 * 预期：出现「删除被阻止」对话框，说明无法删除、原因提到未提交改动、路径等于工作区路径、已保留可重新删除；服务端以 409 回应并带回原因代码与路径；条目、状态、工作区目录、草稿与记录都还在；剪贴板里是工作区路径；关闭后原入口还在；重试成功后卡片与详情关闭，工作区目录与记录删除。
 * 单号：REQ-20261126-005。
 */
test('SC-11 工作区有未提交改动时删除被阻止，处理后可从原入口重试', async function testBlockedDeleteShowsReasonAndPath(t) {
  const { a, f, worktree } = await f_openSubmittedWithWorktree(t, {
    settle: (wt) => { liteFs.writeFileSync(path.join(wt, 'notes.txt'), f_DRAFT); },
  });
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  // 输入：打开详情，点详情里的「删除」并确认
  await i_openItem(f, a.id);
  await f.page.locator(i_SEL.drawerDeleteButton).click();
  await f_confirmBox(f).waitFor({ state: 'visible' });
  await f_confirmDelete(f);
  await expect.poll(() => f.requests('DELETE', `/api/item/${a.id}`).length, { message: '删除请求应已发出' }).toBe(1);
  // 预期 1：出现「删除被阻止」对话框，说明无法删除、原因、路径与已保留可重新删除
  assert.equal(await f_eventually(() => f_blockedBox(f).isVisible()), true, '工作区有未提交改动时应弹出删除被阻止对话框');
  const boxText = await f_blockedBox(f).innerText();
  assert.ok(boxText.includes('无法删除'), `对话框标题应说明无法删除这条条目：${boxText}`);
  assert.ok((await f_blockedBox(f).locator('[data-block-reason]').innerText()).includes('未提交改动'), `应说明工作区有未提交改动：${boxText}`);
  assert.equal(await f_blockedBox(f).locator('[data-block-path]').innerText(), worktree.path, '对话框应显示工作区路径');
  assert.ok(boxText.includes('已保留'), `应说明条目与工作区已保留：${boxText}`);
  assert.ok(boxText.includes('重新删除'), `应提示处理后可重新删除：${boxText}`);
  // 预期 2：服务端以「被阻止」回应，带回原因代码与工作区路径
  const response = f.requests('DELETE', `/api/item/${a.id}`)[0].serverResponse;
  assert.equal(response.status, 409, '删除被阻止时服务端应回应 409');
  assert.equal(response.json.blocked?.reason, 'uncommitted-changes', '回应应带原因代码 uncommitted-changes');
  assert.equal(response.json.blocked?.path, worktree.path, '回应应带工作区路径');
  // 预期 3：条目、状态、工作区目录、草稿与记录都还在，卡片与详情都还开着，「删除中」标注已消失
  assert.equal(i_readState(f, a.id).status, 'submitted', '被阻止的删除不得改变条目状态');
  assert.equal(f.environment.fs.exists(i_itemDirectory(a)), true, '被阻止的删除不得移除条目目录');
  assert.equal(liteFs.existsSync(path.join(worktree.path, 'notes.txt')), true, '被阻止的删除不得删除工作区里的草稿');
  assert.equal(f.environment.fs.exists(f_recordFile(a.id)), true, '被阻止的删除不得删除工作区记录');
  assert.equal(await i_row(f, a.id).count(), 1, '被阻止的删除后卡片应还在');
  assert.equal(await f.page.locator(`[data-delete-busy="${a.id}"]`).count(), 0, '被阻止后「删除中」标注应消失');
  assert.equal(await f.page.locator(i_SEL.drawerDeleteButton).isEnabled(), true, '被阻止后删除入口应恢复可用');
  // 输入：点「复制工作区路径」
  await f_blockedBox(f).locator('[data-delete-copy-path]').click();
  // 预期 4：剪贴板里是完整的工作区路径
  assert.equal(await f_eventually(async () => (await i_clipboard(f)) === worktree.path), true, '点复制后剪贴板应是完整的工作区路径');
  // 输入：关闭对话框
  await f_blockedBox(f).getByRole('button', { name: '关闭', exact: true }).click();
  await f_blockedBox(f).waitFor({ state: 'detached' });
  // 预期 5：原入口还在，可以重试
  assert.equal(await f.page.locator(i_SEL.drawerDeleteButton).isEnabled(), true, '被阻止后详情里的删除入口应保留');
  // 输入：人工丢弃草稿后，从详情里的同一个入口重试
  liteFs.unlinkSync(path.join(worktree.path, 'notes.txt'));
  await f.page.locator(i_SEL.drawerDeleteButton).click();
  await f_confirmBox(f).waitFor({ state: 'visible' });
  await f_confirmDelete(f);
  await i_row(f, a.id).waitFor({ state: 'detached' });
  // 预期 6：重试成功，详情关闭，工作区目录与记录删除
  assert.equal(await f.page.locator(i_SEL.drawerTitle).count(), 0, '重试成功后详情应关闭');
  assert.equal(liteFs.existsSync(worktree.path), false, '重试成功后工作区目录应删除');
  assert.equal(f.environment.fs.exists(f_recordFile(a.id)), false, '重试成功后工作区记录应删除');
});

/**
 * 场景：SC-12 英文界面显示对应的英文文案。
 * 输入：【界面】工作区留有未提交草稿；点顶栏切到英文；打开详情点「删除」并确认；关闭阻止对话框；丢弃草稿后再次删除。
 * 预期：确认框的工作区说明、阻止对话框的标题、原因、指引与按钮、重试成功的提示都是英文。
 * 单号：REQ-20261126-005。
 */
test('SC-12 英文界面显示对应的英文文案', async function testEnglishTexts(t) {
  const { a, f, worktree } = await f_openSubmittedWithWorktree(t, {
    settle: (wt) => { liteFs.writeFileSync(path.join(wt, 'notes.txt'), f_DRAFT); },
  });
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  // 输入：切到英文，打开详情，点「删除」
  await f.page.locator('#btnLang').click();
  await i_openItem(f, a.id);
  await f.page.locator(i_SEL.drawerDeleteButton).click();
  await f_confirmBox(f).waitFor({ state: 'visible' });
  // 预期 1：确认框的工作区说明是英文，并带工作区路径
  const hint = f_confirmBox(f).locator('[data-confirm-worktree]');
  assert.equal(await f_eventually(() => hint.isVisible()), true, '英文下确认框应说明会一并清理独立工作区');
  const hintText = await hint.innerText();
  assert.ok(hintText.includes('separate workspace'), `英文下确认框的工作区说明应是英文：${hintText}`);
  assert.ok(hintText.includes(worktree.path), `英文下确认框也应给出工作区路径：${hintText}`);
  // 输入：确认删除
  await f_confirmBox(f).getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => f.requests('DELETE', `/api/item/${a.id}`).length, { message: '删除请求应已发出' }).toBe(1);
  // 预期 2：阻止对话框的标题、原因、指引与按钮都是英文
  assert.equal(await f_eventually(() => f_blockedBox(f).isVisible()), true, '英文下也应弹出删除被阻止对话框');
  const boxText = await f_blockedBox(f).innerText();
  assert.ok(boxText.includes(`Cannot delete ${a.id}`), `英文下阻止对话框标题应是 Cannot delete：${boxText}`);
  assert.ok((await f_blockedBox(f).locator('[data-block-reason]').innerText()).includes('uncommitted changes'), `英文下原因应提到 uncommitted changes：${boxText}`);
  assert.equal(await f_blockedBox(f).locator('[data-block-path]').innerText(), worktree.path, '英文下路径仍应是工作区路径');
  assert.ok(boxText.includes('are all kept'), `英文下应说明条目与工作区都已保留：${boxText}`);
  assert.equal(await f_blockedBox(f).getByRole('button', { name: 'Copy workspace path', exact: true }).count(), 1, '英文下应有 Copy workspace path 按钮');
  // 输入：关闭对话框，丢弃草稿后再次删除
  await f_blockedBox(f).getByRole('button', { name: 'Close', exact: true }).click();
  await f_blockedBox(f).waitFor({ state: 'detached' });
  liteFs.unlinkSync(path.join(worktree.path, 'notes.txt'));
  await f.page.locator(i_SEL.drawerDeleteButton).click();
  await f_confirmBox(f).waitFor({ state: 'visible' });
  await f_confirmBox(f).getByRole('button', { name: 'Delete', exact: true }).click();
  await i_row(f, a.id).waitFor({ state: 'detached' });
  // 预期 3：重试成功的提示是英文，工作区目录删除
  const toastText = await f.page.locator(i_SEL.toast).textContent();
  assert.ok(toastText.includes('separate workspace removed'), `英文下成功提示应说明独立工作区已清理：${toastText}`);
  assert.equal(liteFs.existsSync(worktree.path), false, '英文下重试成功后工作区目录应删除');
});

/**
 * 场景：SC-13 删除进行中不重复提交。
 * 输入：【界面】把删除请求挂起；点卡片「删除」并确认；放行请求。
 * 预期：请求在途时卡片标注「删除中」、删除入口禁用，工作区目录还在；放行后删除完成，全程只有一次删除请求，工作区目录与记录删除。
 * 单号：REQ-20261126-005。
 */
test('SC-13 删除进行中不重复提交', async function testDeleteInFlightBlocksDuplicate(t) {
  const { a, f, worktree } = await f_openSubmittedWithWorktree(t);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  const gate = Promise.withResolvers();
  const removeGate = f.environment.http.injectFault({ method: 'DELETE', path: `/api/item/${a.id}`, wait: gate.promise, once: true });
  try {
    // 输入：点卡片「删除」并确认（请求被挂起）
    await i_row(f, a.id).locator(i_SEL.deleteButton).click();
    await f_confirmBox(f).waitFor({ state: 'visible' });
    await f_confirmDelete(f);
    await expect.poll(() => f.requests('DELETE', `/api/item/${a.id}`).length, { message: '删除请求应已发出' }).toBe(1);
    // 预期 1：请求在途时卡片标注「删除中」、删除入口禁用，工作区目录还在
    assert.equal(await f_eventually(() => f.page.locator(`[data-delete-busy="${a.id}"]`).isVisible()), true, '删除进行中卡片应标注「删除中」');
    assert.equal(await i_row(f, a.id).locator(i_SEL.deleteButton).isDisabled(), true, '删除进行中卡片的删除入口应禁用');
    assert.equal(liteFs.existsSync(worktree.path), true, '删除完成前工作区目录应还在');
  } finally {
    gate.resolve();
    removeGate();
  }
  // 预期 2：放行后删除完成，全程只有一次删除请求
  await i_row(f, a.id).waitFor({ state: 'detached' });
  assert.equal(f.requests('DELETE', `/api/item/${a.id}`).length, 1, '删除进行中不得重复发出删除请求');
  assert.equal(liteFs.existsSync(worktree.path), false, '放行后工作区目录应删除');
  assert.equal(f.environment.fs.exists(f_recordFile(a.id)), false, '放行后工作区记录应删除');
});

/**
 * 场景：SC-14 确认框只在条目带有关联工作区时多一行说明，并给出工作区路径。
 * 输入：【界面】两条待接受条目：甲没有工作区，乙有；分别点卡片「删除」读确认框（甲点「取消」关闭）。
 * 预期：甲的确认框没有工作区说明这一行；乙的确认框有这一行，说明会一并清理工作区并给出乙的工作区路径。
 * 单号：REQ-20261126-005。
 */
test('SC-14 确认框只在带工作区时提示会一并清理并给出路径', async function testConfirmHintOnlyWithWorktree(t) {
  const plain = i_item(2);
  const { a, f, worktree } = await f_openSubmittedWithWorktree(t, { extraItems: [plain] });
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  // 输入：没有工作区的甲点「删除」，读确认框后点「取消」
  await i_row(f, plain.id).locator(i_SEL.deleteButton).click();
  await f_confirmBox(f).waitFor({ state: 'visible' });
  assert.equal(await f_confirmBox(f).locator('[data-confirm-worktree]').count(), 0, '没有关联工作区的条目，确认框不应出现工作区说明');
  await f_confirmBox(f).getByRole('button', { name: '取消', exact: true }).click();
  await f_confirmBox(f).waitFor({ state: 'detached' });
  // 输入：有工作区的乙点「删除」
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await f_confirmBox(f).waitFor({ state: 'visible' });
  // 预期：乙的确认框有工作区说明这一行，并给出工作区路径
  const hint = f_confirmBox(f).locator('[data-confirm-worktree]');
  assert.equal(await f_eventually(() => hint.isVisible()), true, '条目有关联工作区时确认框应提示会一并清理');
  const hintText = await hint.innerText();
  assert.ok(hintText.includes('工作区'), `确认框的工作区说明应提到工作区：${hintText}`);
  assert.ok(hintText.includes(worktree.path), `确认框应给出工作区路径：${hintText}`);
});
