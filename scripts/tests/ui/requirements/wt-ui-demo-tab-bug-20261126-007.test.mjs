// BUG-20261126-007 工作区目录场景，详情页「界面演示」页签按当前查看目录显隐与装载。
// 真实页面与生产前后端，lite 链：经模拟 Agent 走真实 CLI 认领创建工作区，页面只读不造状态；
// 演示文件由用例直接写入看板目录 / 工作区条目目录（Agent 在工作区补文档的真实形态）。
// 页签显隐断言用 node assert（红灯需 ERR_ASSERTION）；playwright expect 仅作等待辅助。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_PROJECT_ROOT, i_openReqBoard, i_boardData, i_item, i_itemDirectory } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_lane, i_openItem, i_drawerTab } from '../../lib/req-selectors.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'wt-demo';

// 单文件演示夹具：内联 CSS/JS、无外网依赖（REQ-20260908-021 约定），标题逐场景区分，
// 用于断言「iframe 装载的是哪个目录里的演示」；按钮 + 输出覆盖演示内交互。
function f_makeDemoHtml(title) {
  return [
    '<!doctype html>',
    '<html lang="zh-CN">',
    '<head><meta charset="utf-8"><title>界面演示</title>',
    '<style>body{font:14px/1.6 sans-serif;padding:16px}</style></head>',
    '<body>',
    `<h1>${title}</h1>`,
    '<input id="demo-input" placeholder="输入">',
    '<button id="demo-btn" type="button">点我</button>',
    '<p id="demo-out">等待操作</p>',
    '<script>',
    "  document.getElementById('demo-btn').addEventListener('click', function () {",
    "    var v = document.getElementById('demo-input').value || '（空）';",
    "    document.getElementById('demo-out').textContent = '已点击：' + v;",
    '  });',
    '</script>',
    '</body></html>',
  ].join('\n');
}

// 私有：把演示文件写进指定根（看板项目根或工作区路径）下的条目目录。
// 工作区路径同样以 /mock/project 开头，按全等区分看板项目根与工作区根。
function f_writeDemo(root, it, title) {
  const directory = root === i_PROJECT_ROOT
    ? i_itemDirectory(it)
    : path.join(root, 'agent-team-board', 'data', 'requirements', it.id);
  liteFs.mkdirSync(directory, { recursive: true });
  liteFs.writeFileSync(path.join(directory, 'ui-demo.html'), f_makeDemoHtml(title));
}

// 私有：经真实 CLI 认领条目（planned → developing，同时创建独立工作区），返回工作区信息。
async function f_claimWorktree(id) {
  await f_mockAgent.call(['claim', id, '--by', f_OWNER]);
  return (await f_mockAgent.json(['show', id])).worktree;
}

// 私有：认领后重载页面（条目已到开发中档），打开详情——有有效工作区时默认工作区视图。
async function f_openDevelopingItem(f, id) {
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await i_lane(f, 'developing');
  await i_openItem(f, id);
}

// 私有：读详情页签序列（data-tab 顺序）。
const f_readTabs = (f) => f.page.locator('#drawer .drawer-tab')
  .evaluateAll((els) => els.map((el) => el.dataset.tab));

// 私有：等界面演示 iframe 装载完成并返回帧内定位器（预检通过后 iframe 才出现）。
async function f_waitDemoFrame(f) {
  await f.page.locator('#docView iframe.ui-demo-frame').waitFor({ timeout: 10_000 });
  return f.page.frameLocator('#docView iframe.ui-demo-frame');
}

const f_switchButton = (f) => f.page.locator('#drawer [data-wt-switch]');
const f_worktreeNotice = (f) => f.page.locator('#drawer [data-wt-notice="active"]');

/**
 * 场景：EXPECT-01/02 工作区条目目录有 ui-demo.html（看板目录还没有）——工作区视图显示
 * 「界面演示」页签，内嵌装载的是工作区里的演示，演示内交互可用。
 * 输入：【命令】认领创建工作区；【文件】工作区条目目录写入演示；【界面】打开详情点页签。
 * 预期：工作区视图页签序列含 ui-demo（紧邻「说明」之后）；帧内标题为工作区版本；演示内按钮可用。
 * 单号：BUG-20261126-007。
 */
test('SC-WTDEMO-01 工作区里有演示文件时页签显示并装载工作区版本', async function test_SC_WTDEMO_01_工作区演示文件页签显示并装载工作区版本(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  // 输入：认领创建工作区，再在工作区条目目录写入演示（看板目录始终没有演示文件）
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）');
  f_writeDemo(worktree.path, a, '工作区演示标题甲');
  // 输入：重载后打开详情（默认工作区视图），确认工作区提示条在场（操作前基线）
  await f_openDevelopingItem(f, a.id);
  await expect(f_worktreeNotice(f), '认领后详情应默认工作区视图（REQ-20261125-005）').toBeVisible();
  // 预期 1：工作区视图页签序列含「界面演示」（显隐按当前查看目录判定）
  const tabs = await f_readTabs(f);
  assert.ok(tabs.includes('ui-demo'), `工作区条目目录有演示文件时应显示界面演示页签：${tabs.join(' → ')}`);
  // 预期 2：页签紧邻「说明」之后（同 REQ-20261107-003 既有口径）
  assert.equal(tabs.indexOf('ui-demo'), tabs.indexOf('README.md') + 1, `界面演示应紧邻说明之后：${tabs.join(' → ')}`);
  // 输入：点击页签装载内嵌演示
  await f.page.locator(i_drawerTab('ui-demo')).click();
  const frame = await f_waitDemoFrame(f);
  // 预期 3：帧内是工作区版本（不是看板目录内容顶替）
  assert.equal(await frame.locator('h1').textContent(), '工作区演示标题甲', '工作区视图应装载工作区里的演示标题');
  // 预期 4：演示内交互可用（工作区文件被真实执行）
  await frame.locator('#demo-input').fill('来自工作区');
  await frame.locator('#demo-btn').click();
  assert.equal(await frame.locator('#demo-out').textContent(), '已点击：来自工作区', '工作区演示内按钮交互应生效');
});

/**
 * 场景：EXPECT-02 两边都有 ui-demo.html 且内容不同——工作区视图装载工作区版本，
 * 不是看板目录版本。
 * 输入：【文件】看板目录播种演示甲；【命令】认领；【文件】工作区写入演示乙；【界面】打开详情点页签。
 * 预期：帧内标题为工作区版本「工作区演示标题乙」。
 * 单号：BUG-20261126-007。
 */
test('SC-WTDEMO-02 两边都有演示文件时工作区视图装载工作区版本', async function test_SC_WTDEMO_02_两边都有演示时装载工作区版本(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [a],
    seed(fs) { f_writeDemo(i_PROJECT_ROOT, a, '看板演示标题乙'); },
  }));
  // 输入：认领后在工作区写另一份内容不同的演示
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）');
  f_writeDemo(worktree.path, a, '工作区演示标题乙');
  // 输入：重载后打开详情（默认工作区视图），点界面演示页签
  await f_openDevelopingItem(f, a.id);
  await expect(f_worktreeNotice(f), '认领后详情应默认工作区视图（REQ-20261125-005）').toBeVisible();
  const tabs = await f_readTabs(f);
  assert.ok(tabs.includes('ui-demo'), `工作区有演示文件时应显示界面演示页签：${tabs.join(' → ')}`);
  await f.page.locator(i_drawerTab('ui-demo')).click();
  const frame = await f_waitDemoFrame(f);
  // 预期：帧内是工作区版本「工作区演示标题乙」，不是看板目录的「看板演示标题乙」
  assert.equal(await frame.locator('h1').textContent(), '工作区演示标题乙', '工作区视图应装载工作区版本而非看板目录版本');
});

/**
 * 场景：EXPECT-03 工作区条目目录没有 ui-demo.html（看板目录有）——工作区视图不显示页签，
 * 不拿看板目录演示顶替；切回看板目录后页签恢复并装载看板版本。
 * 输入：【文件】看板目录播种演示；【命令】认领；【文件】删除工作区继承的演示文件；【界面】打开详情、读页签、切回。
 * 预期：工作区视图页签不含 ui-demo；切回后页签出现且帧内为看板版本。
 * 单号：BUG-20261126-007。
 */
test('SC-WTDEMO-03 工作区没有演示文件时页签隐藏切回后恢复', async function test_SC_WTDEMO_03_工作区无演示时页签隐藏切回恢复(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [a],
    seed(fs) { f_writeDemo(i_PROJECT_ROOT, a, '看板演示标题丙'); },
  }));
  // 输入：认领创建工作区后删掉继承的演示文件
  const worktree = await f_claimWorktree(a.id);
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）');
  const boardDemo = path.join(i_itemDirectory(a), 'ui-demo.html');
  const worktreeDemo = path.join(worktree.path, path.relative(i_PROJECT_ROOT, boardDemo));
  liteFs.unlinkSync(worktreeDemo);
  assert.equal(liteFs.existsSync(worktreeDemo), false, '操作前工作区不得含演示文件');
  assert.equal(liteFs.existsSync(boardDemo), true, '操作前看板目录仍应保留演示文件');
  // 输入：重载后打开详情（默认工作区视图）
  await f_openDevelopingItem(f, a.id);
  await expect(f_worktreeNotice(f), '认领后详情应默认工作区视图（REQ-20261125-005）').toBeVisible();
  // 预期 1：工作区没有演示文件时不显示界面演示页签（显隐按当前查看目录判定）
  const tabs = await f_readTabs(f);
  assert.ok(!tabs.includes('ui-demo'), `工作区目录无演示文件时不应显示界面演示页签：${tabs.join(' → ')}`);
  // 输入：切回看板目录
  await f_switchButton(f).click();
  await expect(f.page.locator('#drawer [data-wt-notice]'), '切回看板目录后工作区提示条应消失').toHaveCount(0);
  // 预期 2：切回后页签恢复，帧内装载看板目录版本
  const boardTabs = await f_readTabs(f);
  assert.ok(boardTabs.includes('ui-demo'), `切回看板目录后应恢复界面演示页签：${boardTabs.join(' → ')}`);
  await f.page.locator(i_drawerTab('ui-demo')).click();
  const frame = await f_waitDemoFrame(f);
  assert.equal(await frame.locator('h1').textContent(), '看板演示标题丙', '看板目录视图应装载看板目录版本');
});
