// REQ-20261125-005 详情抽屉的「切换到工作区 / 切回看板目录」、卡片标注与基本信息里的工作区路径
// （SPEC-09、SPEC-10）。看板服务经 i_openBoard 启动真实 atb serve 并导航首页；认领、批量回执经模拟
// Agent 走真实 CLI，页面只读不造状态；工作区路径取自 atb show --json（或 batch next 的返回）。
// 页面定位沿用 README「界面设计」末尾列出的 data-* 标记。需要观察自动刷新的用例挂起页面周期定时，
// 用 i_tickIntervals() 手动推进，避免真实轮询抢先改变现场。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_clipboard, i_openReqBoard, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_SEL, i_lane, i_openItem, i_drawerTab } from '../../lib/req-selectors.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'wt-dev';
const f_WORKTREE_HINT = '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）';
const f_NEXT_HINT = 'atb batch next 的返回应带工作区路径（REQ-20261125-005 SPEC-01）';

// 私有：条目目录里某份文档在给定根目录（看板目录或工作区）下的路径。
const f_itemDoc = (root, id, name) => path.join(root, 'agent-team-board', 'data', 'requirements', id, name);
// 私有：详情抽屉里的切换按钮、提示条与文档区。
const f_switchButton = (f) => f.page.locator('#drawer [data-wt-switch]');
const f_notice = (f, kind) => f.page.locator(`#drawer [data-wt-notice="${kind}"]`);
const f_docView = (f) => f.page.locator('#docView');

// 私有：经真实 CLI 认领条目，返回详情里的工作区信息（atb show --json 的 worktree 字段）。
async function f_claimWorktree(id) {
  await f_mockAgent.call(['claim', id, '--by', f_OWNER]);
  return (await f_mockAgent.json(['show', id])).worktree;
}

// 私有：在工作区的条目目录里换一份说明文档（内容与看板目录里的不同，用来分辨当前显示的是哪一边）。
function f_writeWorktreeReadme(it, worktreePath, body) {
  liteFs.writeFileSync(f_itemDoc(worktreePath, it.id, 'README.md'), `# ${it.id} ${it.title}\n\n## 描述\n\n${body}\n\n## 验收标准\n\n- 文档内容符合预期。\n`);
}

// 私有：重新载入页面并切到指定档位（认领、上报、回执都会改变条目所在档位；页面 2 秒轮询一次，直接重载最省事）。
async function f_reloadAtLane(f, lane) {
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await i_lane(f, lane);
}

// 私有：推进一次轮询，再切到「开发中」档打开条目详情（挂起了周期定时的用例须手动刷新看板数据）。
async function f_openDeveloping(f, id) {
  await f.environment.timers.i_tickIntervals();
  await i_lane(f, 'developing');
  await i_openItem(f, id);
}

// 私有：读详情「基本信息」里的状态文字、认领者、操作按钮清单与当前档位的卡片数（从页面可见控件读取）。
async function f_runtimeView(f) {
  return f.page.evaluate(() => {
    const pane = document.querySelector('#drawer [data-pane="info"]');
    const ownerCell = pane ? [...pane.querySelectorAll('section > div')].find((cell) => cell.querySelector('label')?.textContent === '认领者') : null;
    return {
      state: pane?.querySelector('.state')?.textContent ?? null,
      owner: ownerCell?.querySelector('span')?.textContent ?? null,
      actions: [...document.querySelectorAll('#drawer [data-act]')].map((button) => button.getAttribute('data-act')),
      cards: document.querySelectorAll('#reqList .req-row').length,
    };
  });
}

/**
 * 场景：SC-30 有工作区时才出现切换按钮，可以切换并切回。
 * 输入：【界面】认领前打开详情；【命令】认领后在工作区的条目目录里换一份说明；【界面】重新打开详情，点「说明」页签，点切换按钮，再点一次。
 * 预期：认领前没有切换按钮；认领后默认显示工作区，常驻提示显示路径；点击切回后提示消失，显示原看板内容。
 * 单号：REQ-20261125-005。
 */
test('SC-30 有工作区时才出现切换按钮，可以切换并切回', async function testSwitchToWorktreeAndBack(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const button = f_switchButton(f);
  const boardText = '需求 1 的原始描述。';
  const worktreeText = '工作区里的描述内容：尚未合回的版本。';
  // 输入：认领前打开详情
  await i_lane(f, 'planned');
  await i_openItem(f, a.id);
  // 预期 1：没有工作区的条目不显示切换按钮
  assert.equal(await button.count(), 0, '没有工作区的条目不显示切换按钮');
  // 输入：认领后在工作区的条目目录里换掉说明
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_writeWorktreeReadme(a, worktree.path, worktreeText);
  // 输入：重新打开详情，看「说明」页签
  await f_reloadAtLane(f, 'developing');
  await i_openItem(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 2：有有效工作区时自动显示工作区，仍可手动切回。
  await expect(f_notice(f, 'active'), '切到工作区后应出现常驻提示').toBeVisible();
  await expect(f_notice(f, 'active'), '常驻提示应说明当前显示的是工作区里的在途内容').toContainText('当前显示工作区里的在途内容，尚未合回 dev');
  await expect(f_notice(f, 'active'), '常驻提示应显示工作区路径').toContainText(worktree.path);
  await expect(f_docView(f), '切到工作区后说明应显示工作区里的内容').toContainText(worktreeText);
  await expect(button, '显示工作区数据时按钮应变为切回看板目录').toHaveText('切回看板目录');
  // 输入：再点一次
  await button.click();
  // 预期 4：提示消失，「说明」恢复成看板目录的内容
  await expect(f.page.locator('#drawer [data-wt-notice]'), '切回看板目录后常驻提示应消失').toHaveCount(0);
  await expect(f_docView(f), '切回看板目录后说明应恢复').toContainText(boardText);
  await expect(button, '恢复看板目录数据后按钮应变为切换到工作区').toHaveText('切换到工作区');
});

/**
 * 场景：SC-31 运行数据和操作按钮不随切换变化。
 * 输入：【命令】认领后在工作区里换一份说明；【界面】打开「基本信息」，记下状态、认领者、操作按钮清单与卡片数；切到工作区后再读一遍。
 * 预期：状态文字（开发中）、认领者、操作按钮清单、卡片数都相同。
 * 单号：REQ-20261125-005。
 */
test('SC-31 运行数据和操作按钮不随切换变化', async function testRuntimeDataAndActionsUnchangedBySwitch(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, i_item(2, { status: 'planned' })] }));
  // 输入：认领后在工作区的条目目录里换掉说明
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_writeWorktreeReadme(a, worktree.path, '工作区里的描述内容：尚未合回的版本。');
  await f_reloadAtLane(f, 'developing');
  await i_openItem(f, a.id);
  // 输入：记下「基本信息」里的状态、认领者、操作按钮清单与卡片数
  const before = await f_runtimeView(f);
  // 预期 1（基线）：状态是开发中，认领者是本次认领的会话，操作按钮是开发中条目的两个操作
  assert.equal(before.state, '开发中', '基线：条目应显示为开发中');
  assert.equal(before.owner, f_OWNER, '基线：认领者应是本次认领的会话');
  assert.deepEqual(before.actions, ['done', 'planned'], '基线：开发中的条目应有「确认完成」「退回已计划」两个操作');
  assert.equal(before.cards, 1, '基线：开发中档位只有这一张卡片');
  // 输入：从默认的工作区切回看板目录。
  await f_switchButton(f).click();
  await expect(f_switchButton(f), '切回后应提供重新切换的入口').toHaveText('切换到工作区');
  const after = await f_runtimeView(f);
  // 预期 2：状态文字、认领者、操作按钮清单、卡片数都不变
  assert.equal(after.state, before.state, '切换数据源不得改变状态文字');
  assert.equal(after.owner, before.owner, '切换数据源不得改变认领者');
  assert.deepEqual(after.actions, before.actions, '切换数据源不得改变操作按钮');
  assert.equal(after.cards, before.cards, '切换数据源不得改变左侧卡片数');
});

/**
 * 场景：SC-32 自动刷新保留手动选择，换条目后重新按工作区可用性选择。
 * 输入：【界面】挂起页面周期定时；甲在途（工作区里的说明与看板目录不同）、乙没有工作区；打开甲并切到工作区；手动触发一次自动刷新；打开乙；再回到甲。
 * 预期：自动刷新后甲仍显示工作区的内容、提示条还在；乙显示看板目录的内容，没有提示条也没有切换按钮；回到甲时重新默认显示工作区。
 * 单号：REQ-20261125-005。
 */
test('SC-32 自动刷新保持所选数据源，换条目后默认显示看板目录', async function testAutoRefreshKeepsSourceNewItemDefaultsBoard(t) {
  const a = i_item(1, { status: 'planned' });
  const b = i_item(2, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b], timerMock: true }));
  const worktreeText = '工作区里的描述内容：尚未合回的版本。';
  // 输入：认领甲并在工作区里换掉说明
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_writeWorktreeReadme(a, worktree.path, worktreeText);
  // 输入：打开甲，切到工作区
  await f_openDeveloping(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect(f_notice(f, 'active'), '切到工作区后应出现常驻提示').toBeVisible();
  // 输入：触发一次自动刷新
  await f.environment.timers.i_tickIntervals();
  // 预期 1：自动刷新后甲仍显示工作区的内容，提示条还在
  await expect(f_docView(f), '自动刷新后仍应显示工作区里的说明').toContainText(worktreeText);
  await expect(f_notice(f, 'active'), '自动刷新后常驻提示应还在').toBeVisible();
  await f_switchButton(f).click();
  await f.environment.timers.i_tickIntervals();
  await expect(f_docView(f), '手动切回看板后，刷新应保留手动选择').toContainText('需求 1 的原始描述。');
  // 输入：打开没有工作区的乙
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await i_lane(f, 'planned');
  await i_openItem(f, b.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 2：乙显示看板目录的内容，没有提示条，也没有切换按钮
  await expect(f_docView(f), '没有工作区的条目应显示看板目录的说明').toContainText('需求 2 的原始描述。');
  await expect(f.page.locator('#drawer [data-wt-notice]'), '没有工作区的条目不应有提示条').toHaveCount(0);
  await expect(f_switchButton(f), '没有工作区的条目不应有切换按钮').toHaveCount(0);
  // 输入：回到甲
  await f.page.locator(i_SEL.drawerCloseButton).click();
  await f_openDeveloping(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  // 预期 3：回到甲时重新默认显示工作区
  await expect(f_docView(f), '回到有工作区的条目时，应默认显示工作区的说明').toContainText(worktreeText);
  await expect(f_notice(f, 'active'), '回到有工作区的条目时，应显示工作区提示').toBeVisible();
});

/**
 * 场景：SC-38 基本信息显示工作区路径，可以复制。
 * 输入：【命令】认领；【界面】打开「基本信息」，读工作区路径，点「复制」。
 * 预期：路径文字等于条目的工作区路径；剪贴板里是完整路径；卡片标注「独立工作区」。
 * 单号：REQ-20261125-005。
 */
test('SC-38 基本信息显示工作区路径，可以复制', async function testInfoShowsCopyableWorktreePath(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：认领后打开「基本信息」
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  await f_reloadAtLane(f, 'developing');
  await i_openItem(f, a.id);
  // 预期：顶部已有完整路径，基本信息不重复显示（BUG-20261126-004）。
  const top = f_notice(f, 'active');
  await expect(top, '顶部提示应显示有效工作区的完整路径').toContainText(worktree.path);
  assert.equal(await f.page.locator('#drawer [data-wt-path], #drawer [data-copy-wt]').count(), 0, '顶部已展示路径时基本信息不应重复显示路径或复制入口');
  const topCopy = top.locator('[data-copy-wt-notice]');
  await expect(topCopy, '顶部复制图标应提供可访问名称').toHaveAccessibleName('复制完整路径');
  await expect(topCopy, '顶部复制图标不应显示文字标签').toHaveText('');

  // 输入：切回看板目录，查看基本信息内的唯一入口。
  await f_switchButton(f).click();
  const shown = f.page.locator('#drawer [data-wt-path]');
  await expect(shown, '在途条目的基本信息应显示工作区路径').toBeVisible();
  // 预期 1：路径文字就是条目的工作区路径
  assert.equal((await shown.innerText()).trim(), worktree.path, '基本信息应显示条目的工作区路径');
  // 预期：基本信息的复制按钮使用纯图标，同时保留可访问名称。
  const copy = f.page.locator('#drawer [data-copy-wt]');
  await expect(copy, '路径复制按钮应提供可访问名称').toHaveAccessibleName('复制完整路径');
  await expect(copy, '紧凑复制按钮不应显示文字标签').toHaveText('');
  // 输入：按键盘激活复制图标
  await copy.press('Enter');
  await expect(f.page.locator('#toast'), '键盘复制后应显示成功反馈').toContainText('已复制');
  // 预期 2：剪贴板里是完整路径
  await expect.poll(() => i_clipboard(f), { message: '点复制后剪贴板应是完整的工作区路径' }).toBe(worktree.path);
  // 预期 3：卡片标注「独立工作区」
  await expect(f.page.locator(`[data-wt-flag="${a.id}"]`), '在途条目的卡片应标注独立工作区').toHaveText('独立工作区');
});

/**
 * 场景：SC-39 英文界面显示对应的英文文案。
 * 输入：【命令】认领后在工作区里换一份说明；【界面】点顶栏切到英文，读卡片标注与切换按钮；切到工作区，读提示条；再切回中文。
 * 预期：英文下标注、按钮、提示条都是英文；切回中文后恢复中文原文。
 * 单号：REQ-20261125-005。
 */
test('SC-39 英文界面显示对应的英文文案', async function testEnglishUiTexts(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：认领后在工作区的条目目录里换掉说明
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_writeWorktreeReadme(a, worktree.path, '工作区里的描述内容：尚未合回的版本。');
  await f_reloadAtLane(f, 'developing');
  await i_openItem(f, a.id);
  // 输入：切到英文
  await f.page.locator('#btnLang').click();
  const button = f_switchButton(f);
  const flag = f.page.locator(`[data-wt-flag="${a.id}"]`);
  // 预期 1：英文下标注与按钮是英文
  await expect(flag, '英文下卡片标注应是 Separate workspace').toHaveText('Separate workspace');
  await expect(button, '英文界面默认工作区时应提供切回按钮').toHaveText('Back to board folder');
  // 预期 2：英文下提示条与切回按钮是英文
  await expect(f_notice(f, 'active'), '英文下提示条应说明当前显示的是工作区里的在途内容').toContainText('Showing in-progress content from the workspace; not merged into dev yet');
  await expect(button, '英文下切回按钮应是 Back to board folder').toHaveText('Back to board folder');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：切回中文后恢复中文原文
  await expect(flag, '切回中文后卡片标注应恢复').toHaveText('独立工作区');
  await expect(f_notice(f, 'active'), '切回中文后提示条应恢复').toContainText('当前显示工作区里的在途内容，尚未合回 dev');
  await expect(button, '切回中文后按钮应恢复').toHaveText('切回看板目录');
});

/**
 * 场景：SC-33 查看期间工作区被合回删除，分支引用清理失败后可在页面重试。
 * 输入：【界面】挂起页面周期定时；打开在途条目并切到工作区；【命令】模拟另一个会话收口（atb report），首次删除分支引用失败；【界面】刷新后从页面重试。
 * 预期：自动切回看板目录并提示清理待处理，切换按钮消失；点击重试后清理完成。
 * 单号：REQ-20261125-005。
 */
test('SC-33 查看期间工作区被合回删除，自动切回并提示', async function testWorktreeMergedWhileViewingSwitchesBack(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], timerMock: true }));
  const worktreeText = '工作区里的描述内容：尚未合回的版本。';
  // 输入：认领甲并在工作区里换掉说明
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  f_writeWorktreeReadme(a, worktree.path, worktreeText);
  // 输入：打开甲并切到工作区
  await f_openDeveloping(f, a.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect(f_docView(f), '切到工作区后说明应显示工作区里的内容').toContainText(worktreeText);
  // 输入：模拟另一个会话收口（修改后的说明合回看板目录，工作区被删除），再触发一次自动刷新
  const undo = mgr.command('git').t_inject({ subcommand: 'update-ref', exit: 1, stderr: '分支引用暂时无法删除', once: true });
  t.after(undo);
  await f_mockAgent.call(['report', a.id, '--summary', '完成', '--by', f_OWNER]);
  await f.environment.timers.i_tickIntervals();
  // 预期：自动切回看板目录的数据并提示，按钮消失
  await expect(f.page.getByText('已合回，清理待处理', { exact: true }).last(), '目录已删除但分支引用清理失败时须明确提示').toBeVisible();
  await expect(f.page.getByRole('button', { name: '重试清理' }), '已合回的条目应提供单独重试入口').toBeVisible();
  await expect(f_switchButton(f), '工作区被合回删除后切换按钮应消失').toHaveCount(0);
  await expect(f_docView(f), '工作区被合回删除后说明应显示看板目录的内容').toContainText(worktreeText);
  // 预期：磁盘目录已删除时，基本信息隐藏路径和复制入口（BUG-20261126-004）。
  assert.equal(liteFs.existsSync(worktree.path), false, '合回后磁盘目录应已删除');
  await f.page.locator(i_drawerTab('info')).click();
  await expect(f.page.locator('#drawer [data-pane="info"]'), '基本信息应已打开').toBeVisible();
  assert.equal(await f.page.locator('#drawer [data-wt-path], #drawer [data-copy-wt]').count(), 0, '待清理分支不应让基本信息显示已删除目录的路径或复制入口');
  // 输入：首次故障已消耗，从页面重试清理。
  await f.page.getByRole('button', { name: '重试清理' }).click();
  await expect(f.page.getByRole('button', { name: '重试清理' }), '遗留分支已移除后，重试入口应消失').toHaveCount(0);

});

/**
 * 场景：SC-34 工作区里缺少文档时如实提示，重试后恢复。
 * 输入：【文件】工作区的条目目录里删掉 design.md（看板目录里有）；【界面】挂起页面周期定时，打开条目切到工作区，点「设计」页签；在工作区里补一份 design.md 后点「重试」。
 * 预期：文档区显示「工作区中未找到」并有重试按钮，不拿看板目录的内容顶替；补上文件并重试后显示工作区里那份 design.md。
 * 单号：REQ-20261125-005。
 */
test('SC-34 工作区里缺少文档时如实提示，重试后恢复', async function testMissingWorktreeDocShowsNotFound(t) {
  const a = i_item(1, { status: 'planned', docs: { 'design.md': '# 设计\n\n看板目录里的设计内容：基线版本。\n' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], timerMock: true }));
  // 输入：认领后删掉工作区条目目录里的 design.md
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  liteFs.rmSync(f_itemDoc(worktree.path, a.id, 'design.md'));
  // 输入：打开条目，切到工作区，点「设计」页签
  await f_openDeveloping(f, a.id);
  await expect(f_notice(f, 'active'), '切到工作区后应出现常驻提示').toBeVisible();
  await f.page.locator(i_drawerTab('design.md')).click();
  // 预期 1：如实提示工作区里没有这份文档，并提供重试；不拿看板目录的内容顶替
  const missing = f.page.locator('#drawer [data-doc-state="missing"]');
  await expect(missing, '工作区里缺少文档时应显示未找到').toBeVisible();
  await expect(missing, '缺少文档的提示应是工作区中未找到').toHaveText('工作区中未找到');
  await expect(f.page.locator('#drawer [data-doc-state="missing"] [data-retry]'), '缺少文档时应提供重试按钮').toHaveCount(1);
  await expect(f_docView(f), '工作区里缺少文档时不得显示看板目录的内容').not.toContainText('看板目录里的设计内容');
  // 输入：在工作区的条目目录里补一份内容不同的 design.md，点「重试」
  const worktreeDesign = '工作区里的设计内容：补上的版本。';
  liteFs.writeFileSync(f_itemDoc(worktree.path, a.id, 'design.md'), `# 设计\n\n${worktreeDesign}\n`);
  await f.page.locator('#drawer [data-retry]').click();
  // 预期 2：显示工作区里那份 design.md
  await expect(f_docView(f), '补上文档并重试后应显示工作区里的设计').toContainText(worktreeDesign);
});

/**
 * 场景：SC-35 工作区目录无效时提示并显示路径，仍可切回。
 * 输入：【文件】把工作区目录里的 .git 指针文件删掉，再留一个别的文件（目录还在，但不再是有效的工作区）；【界面】挂起页面周期定时，打开条目，点切换按钮，再点「切回看板目录」。
 * 预期：点击后提示「工作区目录无效」并显示工作区路径，文档区不显示看板目录的内容；按钮是「切回看板目录」，点击后提示消失、恢复看板目录的内容。
 * 单号：REQ-20261125-005。
 */
test('SC-35 工作区目录无效时提示并显示路径，仍可切回', async function testInvalidWorktreeDirNoticed(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], timerMock: true }));
  // 输入：认领后把工作区目录弄得不再是有效的工作区
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  liteFs.rmSync(path.join(worktree.path, '.git'));
  liteFs.writeFileSync(path.join(worktree.path, 'leftover.txt'), '残留文件\n');
  // 输入：打开条目，看「说明」页签，点切换按钮
  await f_openDeveloping(f, a.id);
  // 预期：目录仍在但已失效时，基本信息隐藏路径和复制入口（BUG-20261126-004）。
  await expect(f.page.locator('#drawer [data-pane="info"]'), '基本信息应已打开').toBeVisible();
  assert.equal(await f.page.locator('#drawer [data-wt-path], #drawer [data-copy-wt]').count(), 0, '失效目录不应提供基本信息路径或复制入口');
  await f.page.locator(i_drawerTab('README.md')).click();
  await expect(f_docView(f), '切换前说明应显示看板目录的内容').toContainText('需求 1 的原始描述。');
  await f_switchButton(f).click();
  // 预期 1：提示工作区目录无效并显示路径，文档区不显示看板目录的内容
  const invalid = f_notice(f, 'invalid');
  await expect(invalid, '工作区目录无效时应给出提示').toBeVisible();
  await expect(invalid, '提示应说明工作区目录无效').toContainText('工作区目录无效');
  await expect(invalid, '提示应显示工作区路径').toContainText(worktree.path);
  await expect(f_docView(f), '工作区目录无效时不得显示看板目录的内容').not.toContainText('需求 1 的原始描述。');
  await expect(f_switchButton(f), '工作区目录无效时按钮仍应是切回看板目录').toHaveText('切回看板目录');
  // 输入：点「切回看板目录」
  await f_switchButton(f).click();
  // 预期 2：提示消失，恢复看板目录的内容
  await expect(f.page.locator('#drawer [data-wt-notice]'), '切回看板目录后提示应消失').toHaveCount(0);
  await expect(f_docView(f), '切回看板目录后说明应恢复').toContainText('需求 1 的原始描述。');
});

/**
 * 场景：SC-36 工作区文档读取失败时提示，重试后恢复。
 * 输入：【界面】挂起页面周期定时，打开在途条目并切到工作区；【HTTP】把读取工作区 design.md 的请求在响应阶段替换成 500；点「设计」页签；撤销故障后点「重试」。
 * 预期：文档区显示「读取失败」并有重试按钮，不拿看板目录的内容顶替；撤销故障并重试后显示工作区里的 design.md。
 * 单号：REQ-20261125-005。
 */
test('SC-36 工作区文档读取失败时提示，重试后恢复', async function testWorktreeDocReadFailureShowsRetry(t) {
  const a = i_item(1, { status: 'planned', docs: { 'design.md': '# 设计\n\n看板目录里的设计内容：基线版本。\n' } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], timerMock: true }));
  const worktreeDesign = '工作区里的设计内容：尚未合回的版本。';
  // 输入：认领后在工作区的条目目录里换一份 design.md
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  liteFs.writeFileSync(f_itemDoc(worktree.path, a.id, 'design.md'), `# 设计\n\n${worktreeDesign}\n`);
  // 输入：打开条目并切到工作区
  await f_openDeveloping(f, a.id);
  await expect(f_notice(f, 'active'), '切到工作区后应出现常驻提示').toBeVisible();
  // 输入：注入故障——读取 design.md 的请求在响应阶段被替换成 500
  const removeFault = f.environment.http.injectFault({ method: 'GET', path: new RegExp(`^/api/item/${a.id}/doc/design\\.md$`), status: 500, body: { error: 'fixture: 工作区文档读取失败' }, phase: 'response' });
  let failed;
  try {
    await f.page.locator(i_drawerTab('design.md')).click();
    failed = f.page.locator('#drawer [data-doc-state="failed"]');
    await expect(failed, '读取工作区文档失败时应显示读取失败').toBeVisible();
  } finally { removeFault(); }
  // 预期 1：提示读取失败并提供重试；不拿看板目录的内容顶替
  await expect(failed, '读取失败的提示应是读取失败').toHaveText('读取失败');
  await expect(f.page.locator('#drawer [data-doc-state="failed"] [data-retry]'), '读取失败时应提供重试按钮').toHaveCount(1);
  await expect(f_docView(f), '读取失败时不得显示看板目录的内容').not.toContainText('看板目录里的设计内容');
  // 输入：撤销故障后点「重试」
  await f.page.locator('#drawer [data-retry]').click();
  // 预期 2：显示工作区里的 design.md
  await expect(f_docView(f), '撤销故障并重试后应显示工作区里的设计').toContainText(worktreeDesign);
});

/**
 * 场景：SC-37 卡片按工作区状态标注「已停放」「合回失败」，没有工作区的条目不标注；点标注直接打开工作区视图。
 * 输入：【命令】乙走批量开发并交受阻回执（停放）；丙手工认领、上报时看板目录不在 dev（合回失败），之后把看板目录切回 dev；丁不动；【界面】重新载入页面，逐档读三张卡片的标注，再点乙的标注。
 * 预期：乙的标注以「已停放」开头并含回执原因，悬停提示里有工作区路径；丙的标注以「合回失败」开头；丁没有标注；点乙的标注后打开乙的详情并直接显示工作区的内容。
 * 单号：REQ-20261125-005。
 */
test('SC-37 卡片按工作区状态标注「已停放」「合回失败」，没有工作区的条目不标注', async function testCardAnnotationsByWorktreeState(t) {
  // 乙最早创建：批量领取会先领到它
  const b = i_item(2, { status: 'planned', createdAt: '2026-09-01T08:00:00.000Z' });
  const c = i_item(3, { status: 'planned' });
  const d = i_item(4, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [b, c, d] }));
  // 输入：乙走批量开发，受阻停放
  await f_mockAgent.call(['batch', 'create', '--json']);
  const runB = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  assert.equal(runB.itemId, b.id, '批量领取应先领到最早创建的乙');
  assert.equal(typeof runB.worktree?.path, 'string', f_NEXT_HINT);
  await f_mockAgent.call(['claim', b.id, '--by', f_OWNER]);
  liteFs.mkdirSync(path.join(runB.worktree.path, 'src'), { recursive: true });
  liteFs.writeFileSync(path.join(runB.worktree.path, 'src/b.js'), 'export const b = 1;\n');
  await f_mockAgent.json(['run', 'receipt', runB.runId, '--result', 'blocked', '--reason', '等待口径确认', '--safe-to-continue']);
  // 输入：丙手工认领，上报时看板目录不在 dev，合回失败；随后把看板目录切回 dev
  await f_mockAgent.call(['claim', c.id, '--by', f_OWNER]);
  const worktreeC = (await f_mockAgent.json(['show', c.id])).worktree;
  assert.equal(typeof worktreeC?.path, 'string', f_WORKTREE_HINT);
  liteFs.mkdirSync(path.join(worktreeC.path, 'src'), { recursive: true });
  liteFs.writeFileSync(path.join(worktreeC.path, 'src/c.js'), 'export const c = 1;\n');
  f.environment.git.i_run(['switch', '-c', 'feature-x']);
  await f_mockAgent.call(['report', c.id, '--summary', '完成', '--by', f_OWNER]);
  f.environment.git.i_run(['switch', 'dev']);
  // 输入：重新载入页面，在「开发中」档读乙的标注
  await f_reloadAtLane(f, 'developing');
  const flagB = f.page.locator(`[data-wt-flag="${b.id}"]`);
  // 预期 1：乙标注已停放与原因，悬停提示里有工作区路径
  await expect(flagB, '停放的条目应标注已停放').toContainText('已停放');
  await expect(flagB, '停放的标注应带上回执里的原因').toContainText('等待口径确认');
  assert.equal((await flagB.getAttribute('title'))?.includes(runB.worktree.path), true, '停放标注的悬停提示应有工作区路径');
  // 输入：切到「待测试」档读丙的标注（丙已上报，合回失败）
  await i_lane(f, 'confirming');
  // 预期 2：丙标注合回失败
  await expect(f.page.locator(`[data-wt-flag="${c.id}"]`), '合回失败的条目应标注合回失败').toContainText('合回失败');
  // 输入：切到「已计划」档读丁的卡片
  await i_lane(f, 'planned');
  // 预期 3：丁没有标注，也不留占位
  await expect(f.page.locator(`[data-wt-flag="${d.id}"]`), '没有工作区的条目不应有标注').toHaveCount(0);
  // 输入：回到「开发中」档，点乙的标注
  await i_lane(f, 'developing');
  await flagB.click();
  // 预期 4：打开乙的详情，并直接显示工作区的内容
  await expect(f.page.locator(i_SEL.drawerItemId).first(), '点标注应打开该条目的详情').toHaveText(b.id);
  await expect(f_notice(f, 'active'), '点标注打开详情后应直接显示工作区的内容').toBeVisible();
});


/**
 * 场景：SC-43 测试用例的源码预览、单跑和全部运行随抽屉数据源切换。
 * 输入：【命令】认领后写入同路径同名用例，使看板版本失败、工作区版本通过。【界面】分别运行。
 * 预期：工作区显示其源码并通过；切回看板目录，显示看板源码并报告失败。
 * 单号：REQ-20261125-005。
 */
test('SC-43 工作区视图的测试运行使用所选目录', async function testCaseRunsFollowWorktreeSource(t) {
  const rel = 'scripts/tests/workspace-source.test.mjs';
  const doc = ['# 测试用例', '', '```code-ref-js', JSON.stringify({ path: rel, method: 'testSource' }), '```', ''].join('\n');
  const a = i_item(1, { status: 'planned', docs: { 'test-cases.md': doc } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], timerMock: true }));
  const worktree = await f_claimWorktree(a.id);
  assert.ok(worktree?.path, f_WORKTREE_HINT);
  const boardFile = path.join(i_PROJECT_ROOT, rel);
  const worktreeFile = path.join(worktree.path, rel);
  for (const [file, value] of [[boardFile, false], [worktreeFile, true]]) {
    liteFs.mkdirSync(path.dirname(file), { recursive: true });
    liteFs.writeFileSync(file, "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\ntest('检查来源', function testSource() { assert.ok(" + value + "); });\n");
  }
  mgr.command('node').t_onRun(call => {
    if (!call.argv.includes('--test') || ![boardFile, worktreeFile].includes(call.argv.at(-1))) return undefined;
    const passed = call.argv.at(-1) === worktreeFile;
    return { status: passed ? 0 : 1, stdout: (passed ? 'ok' : 'not ok') + ' 1 - 检查来源\n' };
  });
  t.after(() => mgr.command('node').t_onRun(null));
  await f_openDeveloping(f, a.id);
  await f.page.locator(i_drawerTab('cases')).click();
  const card = f_docView(f).locator('.coderef');
  const runAll = f.page.locator('#drawer .cr-runall');
  await expect(card, '工作区视图应读取工作区里的测试源码').toContainText('assert.ok(true)');
  await card.locator('.cr-run').click();
  await expect(card.locator('.badge-ok'), '单例运行应通过工作区版本').toBeVisible();
  await runAll.click();
  await expect(card.locator('.badge-ok'), '运行全部应通过工作区版本').toBeVisible();
  await expect(card.locator('.badge-ok'), '通过结果应显示实际执行的工作区目录').toHaveAttribute('title', '当前用例已实际执行且通过\n' + worktree.path);
  await f_switchButton(f).click();
  await expect(card, '切回后应读取看板目录的测试源码').toContainText('assert.ok(false)');
  await runAll.click();
  await expect(f.page.locator('#drawer .cr-nav-status'), '看板目录版本应报告一个失败').toHaveText('失败 1');
});

/**
 * 场景：SC-44 同步 dev 遇到内容冲突后，可复制现场给 Agent。
 * 输入：【命令】认领条目，模拟 Git 报告内容冲突，上报。【界面】打开详情，点击复制给 Agent。
 * 预期：正常时没有此按钮；冲突时剪贴板包含条目、工作区、分支、文件、Git 输出和处理指引。
 * 单号：REQ-20261125-005。
 */
test('SC-44 同步 dev 内容冲突可复制给 Agent', async function testCopyWorktreeMergeConflict(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], timerMock: true }));
  const worktree = await f_claimWorktree(a.id);
  assert.ok(worktree?.path, f_WORKTREE_HINT);
  await f_openDeveloping(f, a.id);
  const copy = f.page.getByRole('button', { name: '复制给 Agent', exact: true });
  await expect(copy, '没有内容冲突时不应显示复制入口').toHaveCount(0);

  const gitOutput = 'CONFLICT (content): Merge conflict in src/shared.js\nAutomatic merge failed; fix conflicts and then commit the result.\n';
  const undo = mgr.command('git').t_inject({ subcommand: 'merge', exit: 1, stderr: gitOutput });
  try {
    const result = await f_mockAgent.run(['report', a.id, '--summary', '完成', '--by', f_OWNER]);
    assert.notEqual(result.code, 0, '内容冲突应中止本轮上报');
  } finally { undo(); }
  await f.environment.timers.i_tickIntervals();
  await expect(copy, '冲突后应显示复制入口').toBeVisible();
  await copy.click();
  await expect.poll(async () => {
    const clipboard = await i_clipboard(f);
    return [a.id, worktree.path, worktree.branch, 'dev', gitOutput.trim(), 'git status', '重新上报']
      .every(part => clipboard.includes(part));
  }, { message: '剪贴板应包含完整的冲突处理上下文' }).toBe(true);
});


/**
 * 场景：SC-48 从工作区的用例文档复制讨论提示词。
 * 输入：【命令】认领并在工作区创建看板目录没有的用例文档。【界面】打开测试用例，右键讨论。
 * 预期：直接读到工作区文档，剪贴板指明工作区与实际 Markdown 文件。
 * 单号：REQ-20261125-005。
 */
test('SC-48 讨论提示词包含工作区和用例文档路径', async function testDiscussionPromptPointsToWorktree(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], timerMock: true }));
  const worktree = await f_claimWorktree(a.id);
  assert.ok(worktree?.path, f_WORKTREE_HINT);
  const file = f_itemDoc(worktree.path, a.id, 'test-cases.md');
  liteFs.writeFileSync(file, '# 测试用例\n\n只在工作区里的讨论正文。\n');
  await f_openDeveloping(f, a.id);
  await f.page.locator(i_drawerTab('cases')).click();
  const paragraph = f_docView(f).locator('p').filter({ hasText: '只在工作区里的讨论正文。' });
  await expect(paragraph, '新建工作区文档应直接可见').toBeVisible();
  await paragraph.click({ button: 'right' });
  await f.page.getByRole('menuitem', { name: '💬 讨论', exact: true }).click();
  await expect.poll(() => i_clipboard(f), { message: '提示词应带真实用例文档路径' }).toContain(file);
  const prompt = await i_clipboard(f);
  assert.ok(prompt.includes(`工作区：${worktree.path}`), '提示词应明确指定 Agent 的工作区');
  assert.match(prompt, /写回该工作区/, '提示词应指明讨论结论的写入目标');
});
