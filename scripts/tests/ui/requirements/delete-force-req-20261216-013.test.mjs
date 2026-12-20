// REQ-20261216-013 「无法删除」对话框的强制删除入口（危险二次确认）页面功能用例。
// 场景承接 REQ-20261126-005：待接受条目带工作区且工作区有未交付内容时删除被拦（409 + 原因与路径），
// 本单在该对话框新增「强制删除」按钮与危险二次确认：确认后带 force 参数一次删净条目与工作区，取消则
// 现场不动；中英文文案同步。看板服务经 i_openReqBoard 启动真实 atb serve 并导航首页；工作区经真实批量
// 完善领取（refine next）创建，再由人工驳回回待接受，页面只读不造状态；工作区路径取自 atb show --json。
// 页面定位沿用 README「界面设计」列出的 data-* 标记（data-delete-force / data-delete-force-confirm）。
// 断言用 node:assert：页面事实先经 f_eventually 等到（最多 3 秒）再断言，行为未实现时给出的是
// 断言红灯，而不是等待超时。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_openReqBoard, i_boardData, i_item, i_itemDirectory, i_readState, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_SEL, i_lane, i_row } from '../../lib/req-selectors.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_WORKTREE_HINT = '批量完善领取已接受条目时应创建工作区并在返回里给出路径（REQ-20261125-005 SPEC-01）';
const f_DRAFT = '工作区里没提交的草稿\n';

// 私有：删除确认框、「删除被阻止」对话框（带 data-delete-blocked 标记）与强制删除二次确认框。
const f_confirmBox = (f) => f.page.locator('.confirm-wrap .confirm-box:not([data-delete-blocked]):not([data-delete-force-confirm])');
const f_blockedBox = (f) => f.page.locator('.confirm-box[data-delete-blocked]');
const f_forceConfirm = (f) => f.page.locator('.confirm-box[data-delete-force-confirm]');
// 私有：条目的工作区记录文件（运行数据，看板目录 runtime 下）。
const f_recordFile = (id) => `${i_BOARD_ROOT}/runtime/workspaces/${id}.json`;
// 私有：分支引用是否存在——rev-parse --verify --quiet 的退出码，1 表示引用不存在。
const f_refStatus = (f, branch) => f.environment.git.i_run(['rev-parse', '--verify', '--quiet', `refs/heads/${branch}`]).status;

// 私有：等待一条页面事实成立（最多 3 秒），返回是否成立。登记用例据此用 node:assert 断言，
// 行为尚未实现时得到的是断言红灯而不是等待超时。
async function f_eventually(check) {
  return expect.poll(check, { message: '等待页面事实成立（最多 3 秒，结果交回用例断言）', timeout: 3000 }).toBe(true).then(() => true, () => false);
}

// 私有：装配「带工作区且留有未提交草稿的待接受条目」并重新载入页面到待接受档。看板里一条已接受条目
// + 声明 litenvi 的清单；批量完善领取（创建工作区）后释放运行，人工驳回回待接受；驳回后在工作区留下
// 一个未跟踪草稿（删除必被拦）。language 为 'en' 时先切英文再进入操作流程。
async function f_openBlockedScene(t, { language = 'zh' } = {}) {
  const a = i_item(1, { status: 'accepted' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [a],
    seed: (filesystem) => {
      filesystem.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', devDependencies: { 'litenvi-node': '0.1.0' } }));
    },
  }));
  const run = await f_agent.json(['refine', 'next', '--by', 'r1', '--json']);
  await f_agent.call(['refine', 'release', run.runId, '--reason', '换人重做']);
  await f_agent.call(['status', a.id, 'submitted']);
  const worktree = (await f_agent.json(['show', a.id])).worktree;
  liteFs.writeFileSync(path.join(worktree.path, 'notes.txt'), f_DRAFT);
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await i_lane(f, 'submitted');
  if (language === 'en') await f.page.locator('#btnLang').click();
  return { a, f, worktree };
}

// 私有：走完「点删除 → 确认 → 被拦」（中文界面），返回时停在「无法删除」对话框。
async function f_deleteUntilBlocked(f, a) {
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await f_confirmBox(f).waitFor({ state: 'visible' });
  await f_confirmBox(f).getByRole('button', { name: '删除', exact: true }).click();
  await expect.poll(() => f.requests('DELETE', `/api/item/${a.id}`).length, { message: '删除请求应已发出' }).toBe(1);
  assert.equal(await f_eventually(() => f_blockedBox(f).isVisible()), true, '工作区有未提交改动时应弹出删除被阻止对话框');
}

/**
 * 场景：SC-05 「无法删除」对话框点「强制删除」并二次确认后，带 force 参数一次删净条目与工作区。
 * 输入：【界面】工作区有未提交草稿的待接受条目；卡片「删除」并确认被拦；在「无法删除」对话框点「强制删除」，在危险二次确认框点「强制删除」。
 * 预期：对话框出现「强制删除」入口与二次确认框（标题、后果说明齐全）；确认后第二条删除请求带 force:true 且服务端 200；卡片消失，条目目录、状态文件、工作区目录（含草稿）、工作分支、书签分支、工作区记录全部消失；成功提示含「已删除」与「已清理关联工作区」。
 * 单号：REQ-20261216-013。
 */
test('SC-05 强制删除二次确认后带 force 一次删净', async function testForceDeleteFromBlockedDialog(t) {
  const { a, f, worktree } = await f_openBlockedScene(t);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  // 输入：删除并走到「无法删除」对话框
  await f_deleteUntilBlocked(f, a);
  // 预期 1：对话框提供「强制删除」入口（新控件，行为未实现时此处断言红灯）
  assert.equal(await f_eventually(() => f_blockedBox(f).locator('[data-delete-force]').isVisible()), true, '「无法删除」对话框应提供「强制删除」入口');
  // 输入：点「强制删除」→ 危险二次确认框出现
  await f_blockedBox(f).locator('[data-delete-force]').click();
  // 预期 2：二次确认框标题与后果说明齐全（丢弃内容、不可恢复）
  assert.equal(await f_eventually(() => f_forceConfirm(f).isVisible()), true, '点强制删除后应弹出危险二次确认框');
  const confirmTitle = await f_forceConfirm(f).locator('.confirm-title').innerText();
  assert.equal(confirmTitle, `强制删除 ${a.id}？`, `二次确认框标题应说明强制删除这条条目：${confirmTitle}`);
  const confirmText = await f_forceConfirm(f).innerText();
  assert.ok(confirmText.includes('丢弃'), `二次确认应说明将丢弃工作区内容：${confirmText}`);
  assert.ok(confirmText.includes('不可恢复'), `二次确认应说明不可恢复：${confirmText}`);
  // 输入：在二次确认框点「强制删除」
  await f_forceConfirm(f).getByRole('button', { name: '强制删除', exact: true }).click();
  await i_row(f, a.id).waitFor({ state: 'detached' });
  // 预期 3：第二条删除请求带 force:true，服务端 200
  const requests = f.requests('DELETE', `/api/item/${a.id}`);
  assert.equal(requests.length, 2, '确认后应再发出一条删除请求');
  const forced = requests[1];
  assert.equal(JSON.parse(forced.body).force, true, '强制删除请求应带 force:true');
  assert.equal(forced.serverResponse.status, 200, '强制删除应成功（200）');
  // 预期 4：条目目录、状态文件、工作区目录（含草稿）、两条分支与记录全部消失
  assert.equal(f.environment.fs.exists(i_itemDirectory(a)), false, '条目目录应删除');
  assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/runtime/status/${a.id}.json`), false, '状态文件应删除');
  assert.equal(liteFs.existsSync(worktree.path), false, '工作区目录应随条目一并删除');
  assert.equal(liteFs.existsSync(path.join(worktree.path, 'notes.txt')), false, '工作区里的未提交草稿应一并丢弃');
  assert.equal(f.environment.fs.exists(f_recordFile(a.id)), false, '工作区记录应删除');
  assert.equal(f_refStatus(f, worktree.branch), 1, '工作分支应删除');
  assert.equal(f_refStatus(f, worktree.bookmark), 1, '书签分支应删除');
  // 预期 5：成功提示含「已删除」与「已清理关联工作区」
  const toastText = await f.page.locator(i_SEL.toast).textContent();
  assert.ok(toastText.includes(`已删除 ${a.id}`), `成功提示应说明已删除这条条目：${toastText}`);
  assert.ok(toastText.includes('已清理关联工作区'), `成功提示应说明已清理关联工作区：${toastText}`);
});

/**
 * 场景：SC-06 危险二次确认框点「取消」后不发请求，条目与工作区原样。
 * 输入：【界面】同 SC-05 走到「无法删除」对话框；点「强制删除」打开二次确认框后点「取消」。
 * 预期：删除请求仍只有被拦的那一条；确认框与「无法删除」对话框都关闭；条目目录、状态文件、工作区目录、草稿与记录原样，卡片还在，删除入口恢复可用。
 * 单号：REQ-20261216-013。
 */
test('SC-06 取消强制删除后现场原样', async function testForceConfirmCancelKeepsScene(t) {
  const { a, f, worktree } = await f_openBlockedScene(t);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  // 输入：删除并走到「无法删除」对话框，点「强制删除」打开二次确认框
  await f_deleteUntilBlocked(f, a);
  assert.equal(await f_eventually(() => f_blockedBox(f).locator('[data-delete-force]').isVisible()), true, '「无法删除」对话框应提供「强制删除」入口');
  await f_blockedBox(f).locator('[data-delete-force]').click();
  assert.equal(await f_eventually(() => f_forceConfirm(f).isVisible()), true, '点强制删除后应弹出危险二次确认框');
  // 输入：在二次确认框点「取消」
  await f_forceConfirm(f).getByRole('button', { name: '取消', exact: true }).click();
  // 预期 1：不发新的删除请求
  assert.equal(f.requests('DELETE', `/api/item/${a.id}`).length, 1, '取消后不得再发出删除请求');
  // 预期 2：两层对话框都关闭
  assert.equal(await f_eventually(() => f_forceConfirm(f).isVisible()), false, '二次确认框应关闭');
  assert.equal(await f_blockedBox(f).isVisible(), false, '「无法删除」对话框应随之关闭');
  // 预期 3：条目、状态、工作区目录、草稿与记录原样，卡片还在，删除入口恢复可用
  assert.equal(i_readState(f, a.id).status, 'submitted', '取消后条目状态应不变');
  assert.equal(f.environment.fs.exists(i_itemDirectory(a)), true, '取消后条目目录应还在');
  assert.equal(liteFs.existsSync(path.join(worktree.path, 'notes.txt')), true, '取消后工作区里的草稿应保留');
  assert.equal(f.environment.fs.exists(f_recordFile(a.id)), true, '取消后工作区记录应保留');
  assert.equal(await i_row(f, a.id).count(), 1, '取消后卡片应还在');
  assert.equal(await i_row(f, a.id).locator(i_SEL.deleteButton).isEnabled(), true, '取消后删除入口应恢复可用');
});

/**
 * 场景：SC-07 英文界面显示强制删除入口、二次确认与成功提示的英文文案。
 * 输入：【界面】切英文后走「删除 → 被拦 → 强制删除 → 二次确认 → 确认」。
 * 预期：「无法删除」对话框的按钮是 Force delete；二次确认框标题 Force delete <编号>？、正文含 discards 与 cannot be undone；确认后删除成功，提示含 separate workspace removed，工作区目录删除。
 * 单号：REQ-20261216-013。
 */
test('SC-07 英文界面显示强制删除英文文案', async function testForceDeleteEnglishTexts(t) {
  const { a, f, worktree } = await f_openBlockedScene(t, { language: 'en' });
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  // 输入：英文下删除并走到「无法删除」对话框
  await i_row(f, a.id).locator(i_SEL.deleteButton).click();
  await f_confirmBox(f).waitFor({ state: 'visible' });
  await f_confirmBox(f).getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(() => f.requests('DELETE', `/api/item/${a.id}`).length, { message: '删除请求应已发出' }).toBe(1);
  assert.equal(await f_eventually(() => f_blockedBox(f).isVisible()), true, '英文下也应弹出删除被阻止对话框');
  // 预期 1：「强制删除」入口是英文按钮
  const forceBtn = f_blockedBox(f).locator('[data-delete-force]');
  assert.equal(await f_eventually(() => forceBtn.isVisible()), true, '英文下的「无法删除」对话框应提供强制删除入口');
  assert.equal((await forceBtn.innerText()).includes('Force delete'), true, `英文下强制删除按钮应是 Force delete：${await forceBtn.innerText()}`);
  // 输入：点 Force delete 打开二次确认框
  await forceBtn.click();
  assert.equal(await f_eventually(() => f_forceConfirm(f).isVisible()), true, '英文下点强制删除后也应弹出二次确认框');
  // 预期 2：二次确认框标题与正文是英文
  const confirmTitle = await f_forceConfirm(f).locator('.confirm-title').innerText();
  assert.equal(confirmTitle, `Force delete ${a.id}?`, `英文下二次确认标题应是 Force delete <编号>？：${confirmTitle}`);
  const confirmText = await f_forceConfirm(f).innerText();
  assert.ok(confirmText.includes('discards'), `英文下二次确认应说明丢弃内容：${confirmText}`);
  assert.ok(confirmText.includes('cannot be undone'), `英文下二次确认应说明不可恢复：${confirmText}`);
  // 输入：确认强制删除
  await f_forceConfirm(f).getByRole('button', { name: 'Force delete', exact: true }).click();
  await i_row(f, a.id).waitFor({ state: 'detached' });
  // 预期 3：成功提示是英文，工作区目录删除
  const toastText = await f.page.locator(i_SEL.toast).textContent();
  assert.ok(toastText.includes('separate workspace removed'), `英文下成功提示应说明独立工作区已清理：${toastText}`);
  assert.equal(liteFs.existsSync(worktree.path), false, '英文下强制删除成功后工作区目录应删除');
});
