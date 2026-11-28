// BUG-20261126-008 「已停放 / 合回失败」标注文本过长，遮盖单号、挤占操作按钮。
// 经真实 CLI 制造停放（批量受阻回执）与合回失败（report 时看板目录不在 dev）条目，
// 在看板列表卡片上做布局测量：首行无横向溢出、单号单行完整、操作按钮完整落在卡片内、
// 悬停提示含完整原因与工作区路径。修复前长原因场景预期红灯（EXPECT-01 / EXPECT-02 / EXPECT-03）；
// 短原因的既有展示口径由 REQ-20261125-005 的 SC-37 守护，不在本单登记。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_openReqBoard, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_lane } from '../../lib/req-selectors.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'wt-dev';
// 达到行内摘要截断上限（18 字）的真实受阻原因：与登录联调相关的待人工决策场景。
const f_LONG_REASON = '等待人工决策：需要账号在真机上执行登录联调，请提供测试账号后复工';

// 私有：批量开发流程把条目领到工作区（返回 batch next 结果，含 runId 与工作区路径）。
async function f_claimToWorktree(id) {
  await f_mockAgent.call(['batch', 'create', '--json']);
  const run = await f_mockAgent.json(['batch', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, id, '批量领取应领到目标条目');
  assert.equal(typeof run.worktree?.path, 'string', 'REQ-20261125-005：batch next 应返回工作区路径');
  await f_mockAgent.call(['claim', id, '--by', f_OWNER]);
  return run;
}

// 私有：读指定卡片首行的布局事实（真实页面测量，不检查源码）。
// idLines 用 Range 行盒数量判断单号是否折行；topOverflow / actsOverflow 用滚动宽度差判断溢出。
async function f_cardTopLayout(page, id) {
  return page.locator(`#reqList .req-row[data-id="${id}"]`).evaluate((row) => {
    const rectOf = (el) => el.getBoundingClientRect();
    const top = row.querySelector('.card-top');
    const idBox = row.querySelector('.item-id');
    const cid = idBox.querySelector('.cid');
    const flag = row.querySelector('.wt-flag');
    const acts = row.querySelector('.row-acts');
    const range = document.createRange();
    range.selectNodeContents(cid);
    const textRect = range.getBoundingClientRect();
    return {
      hasFlag: !!flag,
      flagText: flag ? flag.textContent : '',
      flagTitle: flag ? flag.getAttribute('title') : '',
      idLines: range.getClientRects().length,
      idBoxWidth: rectOf(idBox).width,
      idTextWidth: textRect.width,
      topOverflow: top.scrollWidth - top.clientWidth,
      actsOverflow: acts.scrollWidth - acts.clientWidth,
      buttonsOutside: [...acts.querySelectorAll('button')].filter((b) => rectOf(b).right > rectOf(top).right + 0.5).length,
    };
  });
}

// 私有：断言「标注不破坏卡片首行布局」的公共不变量（EXPECT-01 / EXPECT-02 / EXPECT-03 共用口径）。
function f_assertCardTopIntact(layout, label) {
  assert.equal(layout.idLines, 1, `${label}：单号应单行完整显示（实际折成 ${layout.idLines} 行）`);
  assert.ok(
    layout.idBoxWidth >= layout.idTextWidth - 0.5,
    `${label}：单号容器应容得下完整单号文本（容器 ${layout.idBoxWidth.toFixed(1)}px < 文本 ${layout.idTextWidth.toFixed(1)}px，单号被压缩遮盖）`,
  );
  assert.ok(layout.topOverflow <= 1, `${label}：卡片首行不应横向溢出（超出 ${layout.topOverflow}px）`);
  assert.ok(layout.actsOverflow <= 1, `${label}：操作按钮区不应内部横向滚动（溢出 ${layout.actsOverflow}px）`);
  assert.equal(layout.buttonsOutside, 0, `${label}：操作按钮不应被挤出卡片首行可视范围（${layout.buttonsOutside} 个越界）`);
}

// 私有：重载页面并切到指定档位（回执会改变条目所在档位数据，重载后按档位筛选查看）。
async function f_reloadAtLane(f, lane) {
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await i_lane(f, lane);
}

/**
 * 场景：SC-01 长原因停放标注不遮盖单号、不挤占按钮（常规笔记本宽度，EXPECT-01）。
 * 输入：【命令】批量开发领取、留一点在途改动后交受阻回执（原因达 18 字截断上限）；【界面】视口 1280px，开发中档读卡片布局与悬停提示。
 * 预期：单号单行完整、首行无溢出、按钮完整在卡片内；标注以「已停放」开头、悬停含完整原因与工作区路径。
 * 单号：BUG-20261126-008。
 */
test('SC-01 长原因停放标注不遮盖单号、不挤占按钮（1280px）', async function testLongReasonParkedFlagKeepsCardTopIntactAtLaptopWidth(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], viewport: { width: 1280, height: 1000 } }));
  // 输入：批量开发领取后留一点在途改动（对齐真实受阻现场），再交长原因受阻回执
  const run = await f_claimToWorktree(a.id);
  liteFs.mkdirSync(path.join(run.worktree.path, 'src'), { recursive: true });
  liteFs.writeFileSync(path.join(run.worktree.path, 'src/a.js'), 'export const a = 1;\n');
  await f_mockAgent.json(['run', 'receipt', run.runId, '--result', 'blocked', '--reason', f_LONG_REASON, '--safe-to-continue']);
  // 独立事实：工作区确已停放且原因完整落账（CLI 公开读路径，不读内部文件）
  const shown = await f_mockAgent.json(['show', a.id]);
  assert.equal(shown.worktree?.state, 'parked', '受阻回执后工作区应停放');
  assert.equal(shown.worktree?.reason, f_LONG_REASON, '停放记录应保留完整原因');
  // 输入：开发中档查看该卡片
  await f_reloadAtLane(f, 'developing');
  const flag = f.page.locator(`[data-wt-flag="${a.id}"]`);
  await expect(flag, '停放的条目应显示工作区标注').toBeVisible();
  const layout = await f_cardTopLayout(f.page, a.id);
  // 基线：标注信息不丢失（既有行为保持）
  assert.equal(layout.hasFlag, true, '停放的条目应有工作区标注');
  assert.ok(layout.flagText.startsWith('已停放'), '标注行内应以「已停放」开头');
  assert.ok(layout.flagTitle.includes(f_LONG_REASON), '悬停提示应含完整原因');
  assert.ok(layout.flagTitle.includes(run.worktree.path), '悬停提示应含工作区路径');
  // 预期（本单新行为）：标注过长不得遮盖单号、挤占按钮
  f_assertCardTopIntact(layout, '1280px 长原因停放卡片');
});

/**
 * 场景：SC-02 宽屏布局最窄档（约 1024px 视口）下同样成立（EXPECT-02）。
 * 输入：【命令】同 SC-01 的长原因停放；【界面】视口 1024px，开发中档读卡片布局。
 * 预期：同样的布局不变量成立；标注按可用空间截断，悬停信息不丢失。
 * 单号：BUG-20261126-008。
 */
test('SC-02 最窄档窗口下长原因停放标注同样不破坏布局（1024px）', async function testLongReasonParkedFlagKeepsCardTopIntactAtNarrowestWidth(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], viewport: { width: 1024, height: 1000 } }));
  // 输入：与 SC-01 相同的长原因停放流程
  const run = await f_claimToWorktree(a.id);
  liteFs.mkdirSync(path.join(run.worktree.path, 'src'), { recursive: true });
  liteFs.writeFileSync(path.join(run.worktree.path, 'src/a.js'), 'export const a = 1;\n');
  await f_mockAgent.json(['run', 'receipt', run.runId, '--result', 'blocked', '--reason', f_LONG_REASON, '--safe-to-continue']);
  // 输入：开发中档查看该卡片（最窄档列表栏约 324px）
  await f_reloadAtLane(f, 'developing');
  const flag = f.page.locator(`[data-wt-flag="${a.id}"]`);
  await expect(flag, '停放的条目应显示工作区标注').toBeVisible();
  const layout = await f_cardTopLayout(f.page, a.id);
  // 基线：标注信息不丢失
  assert.ok(layout.flagText.startsWith('已停放'), '标注行内应以「已停放」开头');
  assert.ok(layout.flagTitle.includes(f_LONG_REASON), '悬停提示应含完整原因');
  assert.ok(layout.flagTitle.includes(run.worktree.path), '悬停提示应含工作区路径');
  // 预期（本单新行为）：窄窗口下布局不变量同样成立
  f_assertCardTopIntact(layout, '1024px 长原因停放卡片');
});

/**
 * 场景：SC-03 同一渲染路径的「合回失败」标注在原因较长时同样不破坏布局（EXPECT-03）。
 * 输入：【命令】认领并改动后，把看板目录切离 dev 再上报（自然产生合回失败，上报不受阻断），切回 dev；
 * 【界面】视口 1280px，待测试档读卡片布局。
 * 预期：单号单行完整、首行无溢出、按钮完整在卡片内；标注以「合回失败」开头并带较长原因摘要、悬停含完整原因与工作区路径。
 * 单号：BUG-20261126-008。
 */
test('SC-03 长原因合回失败标注不遮盖单号、不挤占按钮（1280px）', async function testMergeFailedLongReasonFlagKeepsCardTopIntact(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], viewport: { width: 1280, height: 1000 } }));
  // 输入：手工认领并改动，把看板目录切离 dev 再上报，制造合回失败（对齐 REQ-20261125-005 SC-37 丙的口径）
  await f_mockAgent.call(['claim', a.id, '--by', f_OWNER]);
  const worktree = (await f_mockAgent.json(['show', a.id])).worktree;
  assert.equal(typeof worktree?.path, 'string', '认领后应有独立工作区（REQ-20261125-005）');
  liteFs.mkdirSync(path.join(worktree.path, 'src'), { recursive: true });
  liteFs.writeFileSync(path.join(worktree.path, 'src/c.js'), 'export const c = 1;\n');
  f.environment.git.i_run(['switch', '-c', 'feature-x']);
  await f_mockAgent.call(['report', a.id, '--summary', '完成', '--by', f_OWNER]);
  f.environment.git.i_run(['switch', 'dev']);
  // 独立事实：工作区记录为合回失败，原因较长（达到行内摘要截断上限，构成本单长文本场景）
  const shown = await f_mockAgent.json(['show', a.id]);
  assert.equal(shown.worktree?.state, 'merge-failed', '上报合回失败后工作区应记录 merge-failed');
  assert.ok(typeof shown.worktree?.reason === 'string' && shown.worktree.reason.length >= 15,
    `合回失败原因应足够长以触发本单场景（实际：${shown.worktree?.reason}）`);
  // 输入：待测试档查看该卡片
  await f_reloadAtLane(f, 'confirming');
  const flag = f.page.locator(`[data-wt-flag="${a.id}"]`);
  await expect(flag, '合回失败的条目应显示工作区标注').toBeVisible();
  const layout = await f_cardTopLayout(f.page, a.id);
  // 基线：标注信息不丢失
  assert.ok(layout.flagText.startsWith('合回失败'), '标注行内应以「合回失败」开头');
  assert.ok(layout.flagTitle.includes(shown.worktree.reason), '悬停提示应含完整原因');
  assert.ok(layout.flagTitle.includes(worktree.path), '悬停提示应含工作区路径');
  // 预期（本单新行为）：同一渲染路径适用相同布局不变量
  f_assertCardTopIntact(layout, '1280px 长原因合回失败卡片');
});
