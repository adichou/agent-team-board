// REQ-20261218-012 基本信息面板呈现黄色工作区状态详情：详情抽屉「基本信息」页签在警示工作区
// 状态（停放 / 合回失败 / 清理待处理）下新增「工作区状态」整行——状态词与卡片标注同词、完整
// 原因全文、完整工作区路径（可复制），出现状态行时不再单独渲染「工作区」字段。
// 覆盖面（登记红灯，实现前应红在「工作区状态」行缺失的行为断言 ERR_ASSERTION）：
//   SC-01 受阻停放（真实 CLI loop 领取 + blocked 回执）——状态行带状态词 / 原因全文 / 路径 / 复制
//         入口，且「工作区」字段不再重复渲染（切回看板目录重建后仍成立，SPEC-01 / SPEC-04）；
//   SC-02 合回失败（真实 CLI 认领 + 看板目录切离 dev 后上报）——状态行显示完整原因全文，卡片
//         标注仍是缩写摘要（SPEC-01 / SPEC-02）；
//   SC-03 清理待处理（播种带清理记录的工作区记录，目录不存在）——状态行补上详情里此前完全没有
//         的工作区路径（SPEC-01 / SPEC-03）；
//   SC-04 交回分析停放（真实 CLI 交回分析）——状态行自包含原因与路径，顶部停放提示条照旧
//         （SPEC-01 / SPEC-06 基线断言）；
//   SC-05 重新进计划的交回停放——状态行与卡片口径一致不带原因、路径照常（SPEC-02）；
//   SC-06 无原因且目录失效的停放（播种记录）——只显示状态词、路径可复制到剪贴板（SPEC-02 / SPEC-03）；
//   SC-07 英文界面——「工作区状态」标签与状态词显示英文、原因按原文显示（SPEC-05）。
// 护栏（不登记、不计红灯，当前即绿，实现后必须保持绿）：G1 在途独立工作区、G2 无工作区条目
// 都不出现「工作区状态」行（SPEC-04 的边界）。
// 分区依据：scripts/web 详情抽屉页面行为用例，ui 分区（requirements），经 i_openReqBoard 真实
// 启动 atb serve 并导航首页；CLI 动作经 i_createMockAgent 在虚拟世界完整执行 atb.mjs，人工专属
// 状态流转经 i_createHumanTerminal。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_clipboard, i_openReqBoard, i_boardData, i_item, i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'wt-status-dev';

// 私有：人工在终端的入口（每次调用新建一个模拟终端，执行人工专属命令）。
const f_human = () => i_createHumanTerminal({ projectRoot: i_PROJECT_ROOT });

// 私有：基本信息页签的定位器（状态行与「工作区」字段断言都在这个范围内）。
const f_infoPane = (f) => f.page.locator('#drawer [data-pane="info"]');

// 私有：「工作区状态」整行的定位器（实现按 design.md 的 data-wt-status 钩子渲染）。
const f_statusRow = (f) => f_infoPane(f).locator('[data-wt-status]');

// 私有：某张卡片的工作区标注定位器。
const f_flagOf = (f, id) => f.page.locator(`[data-wt-flag="${id}"]`);

// 私有：重新载入页面并切到指定档位（CLI 动作会改变条目所在档位，重载后按档位查看）。
async function f_reloadAtLane(f, lane) {
  await f.page.reload();
  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });
  await i_lane(f, lane);
}

// 私有：经真实 CLI 制造「受阻停放」现场：loop 领取预留、认领、交 blocked 回执，再由人工移入
// 计划（对齐 BUG-20261212-001 SC-07 的既定口径），返回 CLI show 的工作区信息。
async function f_parkByBlockedReceipt(id, reason) {
  const run = await f_mockAgent.json(['loop', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, id, `loop 领取应领到目标条目（实际：${run.itemId}）`);
  await f_mockAgent.call(['claim', id, '--by', f_OWNER]);
  await f_mockAgent.json(['run', 'receipt', run.runId, '--result', 'blocked', '--reason', reason, '--safe-to-continue']);
  await f_human().call(['status', id, 'planned']);
  const shown = await f_mockAgent.json(['show', id]);
  assert.equal(shown.worktree?.state, 'parked', '受阻回执后工作区应停放');
  return shown;
}

/**
 * 场景：SC-01 受阻停放的条目在基本信息显示「已停放」状态行（SPEC-01 / SPEC-04）。
 * 输入：【命令】loop 领取、认领、交受阻回执、人工移入计划；【界面】已计划档打开该条目详情基本信息，再点「切回看板目录」重建。
 * 预期：基本信息出现「工作区状态」行，带与卡片一致的状态词「已停放」、完整受阻原因全文、完整工作区路径与复制入口；「工作区」字段不再重复渲染，切回看板目录后仍成立。
 * 单号：REQ-20261218-012。
 */
test('SC-01 受阻停放的条目在基本信息显示「已停放」状态行', async function testBlockedParkedShowsWorkspaceStatusRow(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const reason = '等待口径确认：SC-03 的前置数据该用真实形状';
  const shown = await f_parkByBlockedReceipt(a.id, reason);
  const worktreePath = shown.worktree.path;
  await f_reloadAtLane(f, 'planned');
  await i_openItem(f, a.id);
  // 锚点（现状成立）：基本信息页签随详情打开可见
  await expect(f_infoPane(f), '打开详情应看到基本信息页签').toBeVisible();
  // 预期 1（实现前红灯）：基本信息出现「工作区状态」行
  assert.equal(await f_statusRow(f).count(), 1, '受阻停放条目的基本信息应出现「工作区状态」行');
  const rowText = (await f_statusRow(f).innerText()).replace(/\s+/g, ' ');
  // 预期 2：状态词与卡片一致，带完整原因全文与完整路径
  assert.ok(rowText.includes('已停放'), `状态行应显示与卡片一致的状态词「已停放」（实际：${rowText}）`);
  assert.ok(rowText.includes(reason), `状态行应显示完整受阻原因全文（实际：${rowText}）`);
  assert.ok(rowText.includes(worktreePath), `状态行应显示完整工作区路径（实际：${rowText}）`);
  assert.equal(await f_statusRow(f).locator('[data-copy-wt]').count(), 1, '状态行应带「复制完整路径」入口');
  // 预期 3：状态行出现时「工作区」字段不再重复渲染
  assert.equal(await f_infoPane(f).getByText('工作区', { exact: true }).count(), 0, '状态行出现时基本信息不应再单独渲染「工作区」字段');
  // 预期 4：切回看板目录重建后状态行仍在、字段仍不出现
  const switchButton = f.page.locator('#drawer [data-wt-switch]');
  await expect(switchButton, '停放条目应保留工作区切换按钮').toBeVisible();
  await switchButton.click();
  await expect(switchButton, '切回看板目录后按钮应变为「切换到工作区」（抽屉已重建）').toHaveText('切换到工作区');
  assert.equal(await f_statusRow(f).count(), 1, '切回看板目录后「工作区状态」行应仍在');
  assert.equal(await f_infoPane(f).getByText('工作区', { exact: true }).count(), 0, '切回看板目录后也不应单独渲染「工作区」字段');
});

/**
 * 场景：SC-02 合回失败的条目在基本信息显示「合回失败」状态行与完整原因（SPEC-01 / SPEC-02）。
 * 输入：【命令】认领后把看板目录切离 dev 再上报（合回失败），切回 dev；【界面】开发中档打开详情基本信息。
 * 预期：状态行显示「合回失败」与完整失败原因全文（卡片标注仍是缩写摘要）以及完整工作区路径。
 * 单号：REQ-20261218-012。
 */
test('SC-02 合回失败的条目在基本信息显示「合回失败」状态行与完整原因', async function testMergeFailedShowsFullReasonRow(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f_mockAgent.call(['claim', a.id, '--by', f_OWNER]);
  f.environment.git.i_run(['switch', '-c', 'feature-x']);
  const reason = '上报时看板目录不在 dev：dev 已前进到其他提交，合回被拒绝，请先同步 dev 再重新上报';
  await f_mockAgent.call(['report', a.id, '--summary', '完成', '--by', f_OWNER]);
  f.environment.git.i_run(['switch', 'dev']);
  const shown = await f_mockAgent.json(['show', a.id]);
  assert.equal(shown.worktree?.state, 'merge-failed', '上报时看板目录不在 dev 应记录合回失败');
  await f_reloadAtLane(f, 'developing');
  await i_openItem(f, a.id);
  await expect(f_infoPane(f), '打开详情应看到基本信息页签').toBeVisible();
  // 预期 1（实现前红灯）：基本信息出现「工作区状态」行
  assert.equal(await f_statusRow(f).count(), 1, '合回失败条目的基本信息应出现「工作区状态」行');
  const rowText = (await f_statusRow(f).innerText()).replace(/\s+/g, ' ');
  // 预期 2：状态行带完整原因全文与路径；卡片标注仍是缩写摘要（不把完整原因放进卡片）
  assert.ok(rowText.includes('合回失败'), `状态行应显示与卡片一致的状态词「合回失败」（实际：${rowText}）`);
  assert.ok(rowText.includes(shown.worktree.reason), `状态行应显示完整失败原因全文（实际：${rowText}）`);
  assert.ok(rowText.includes(shown.worktree.path), `状态行应显示完整工作区路径（实际：${rowText}）`);
  const cardText = ((await f_flagOf(f, a.id).innerText()) || '').trim();
  assert.ok(!cardText.includes(shown.worktree.reason), `卡片标注应保持缩写摘要、不带完整原因（实际：${cardText}）`);
});

/**
 * 场景：SC-03 清理待处理的条目在基本信息显示「已合回，清理待处理」状态行（SPEC-01 / SPEC-03）。
 * 输入：【文件】播种带清理记录与原因的工作区记录（目录不存在）；【界面】已计划档打开详情基本信息。
 * 预期：状态行显示「已合回，清理待处理」、原因全文与工作区路径——路径此前在详情里任何位置都没有；顶部清理提示条照旧显示原因。
 * 单号：REQ-20261218-012。
 */
test('SC-03 清理待处理的条目在基本信息显示「已合回，清理待处理」状态行', async function testCleanupPendingShowsPathRow(t) {
  const a = i_item(1, { status: 'planned' });
  const reason = '合回落账成功，但清理工作区目录失败：目录被其他进程占用';
  const worktreePath = `${i_PROJECT_ROOT}-worktrees/${a.id}`;
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/workspaces`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`, JSON.stringify({
      itemId: a.id, path: worktreePath, branch: `atb/${a.id}`, state: 'parked', cleanup: {}, reason,
    }));
  } }));
  await f_reloadAtLane(f, 'planned');
  await i_openItem(f, a.id);
  await expect(f_infoPane(f), '打开详情应看到基本信息页签').toBeVisible();
  // 基线（现状成立）：顶部清理提示条照旧显示标题与原因（清理提示条无 data 标记，按 .wt-notice 类定位）
  await expect(f.page.locator('#drawer .wt-notice'), '清理待处理条目顶部提示条应照旧显示').toContainText('已合回，清理待处理');
  await expect(f.page.locator('#drawer .wt-notice'), '清理提示条应保留原因').toContainText(reason);
  // 预期 1（实现前红灯）：基本信息出现「工作区状态」行
  assert.equal(await f_statusRow(f).count(), 1, '清理待处理条目的基本信息应出现「工作区状态」行');
  const rowText = (await f_statusRow(f).innerText()).replace(/\s+/g, ' ');
  // 预期 2：状态词与卡片一致，带原因全文；目录不存在路径仍来自工作区记录照常显示
  assert.ok(rowText.includes('已合回，清理待处理'), `状态行应显示与卡片一致的状态词（实际：${rowText}）`);
  assert.ok(rowText.includes(reason), `状态行应显示完整原因全文（实际：${rowText}）`);
  assert.ok(rowText.includes(worktreePath), `目录已不存在时状态行仍应显示记录里的工作区路径（实际：${rowText}）`);
});

/**
 * 场景：SC-04 交回分析停放的条目在基本信息显示带原因的状态行，顶部提示条照旧（SPEC-01 / SPEC-06）。
 * 输入：【命令】认领后交回分析；【界面】已接受档打开详情基本信息。
 * 预期：顶部停放提示条照旧显示原因与路径；基本信息状态行同样自包含——「已停放」+ 完整交回原因 + 完整路径。
 * 单号：REQ-20261218-012。
 */
test('SC-04 交回分析停放的条目在基本信息显示带原因的状态行', async function testReturnedForAnalysisRowKeepsNotice(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const reason = 'SC-01 断言与规格不符：预期写成了保存后的返回值，应核对落盘结果';
  await f_mockAgent.call(['claim', a.id, '--by', f_OWNER]);
  await f_mockAgent.call(['return-analysis', a.id, '--reason', reason, '--by', f_OWNER]);
  const shown = await f_mockAgent.json(['show', a.id]);
  assert.equal(shown.worktree?.state, 'parked', '交回分析后工作区应停放');
  const fullReason = shown.worktree.reason;
  assert.equal(fullReason, `交回分析：${reason}`, '交回原因应带「交回分析：」前缀写入工作区记录');
  await f_reloadAtLane(f, 'accepted');
  await i_openItem(f, a.id);
  await expect(f_infoPane(f), '打开详情应看到基本信息页签').toBeVisible();
  // 基线（现状成立）：顶部停放提示条照旧显示原因与路径
  const notice = f.page.locator('#drawer [data-wt-notice="parked"]');
  await expect(notice, '交回分析停放的顶部提示条应照旧显示').toBeVisible();
  await expect(notice, '顶部提示条应保留完整交回原因').toContainText(fullReason);
  // 预期 1（实现前红灯）：基本信息出现「工作区状态」行
  assert.equal(await f_statusRow(f).count(), 1, '交回分析停放条目的基本信息应出现「工作区状态」行');
  const rowText = (await f_statusRow(f).innerText()).replace(/\s+/g, ' ');
  // 预期 2：状态行自包含——状态词、完整交回原因与路径
  assert.ok(rowText.includes('已停放'), `状态行应显示状态词「已停放」（实际：${rowText}）`);
  assert.ok(rowText.includes(fullReason), `状态行应显示完整交回原因（实际：${rowText}）`);
  assert.ok(rowText.includes(shown.worktree.path), `状态行应显示完整工作区路径（实际：${rowText}）`);
});

/**
 * 场景：SC-05 重新进计划的交回停放状态行与卡片口径一致，不带原因（SPEC-02）。
 * 输入：【命令】认领后交回分析、人工移入计划；【界面】已计划档读卡片标注与详情基本信息。
 * 预期：卡片标注只剩「已停放」；状态行同样只显示状态词、不显示这次已处理完的交回原因，路径照常显示。
 * 单号：REQ-20261218-012。
 */
test('SC-05 重新进计划的交回停放状态行不带原因', async function testReplannedRowOmitsReason(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const reason = 'SC-02 预期漏了失败分支：应补写失败后再重试的预期';
  await f_mockAgent.call(['claim', a.id, '--by', f_OWNER]);
  await f_mockAgent.call(['return-analysis', a.id, '--reason', reason, '--by', f_OWNER]);
  await f_human().call(['status', a.id, 'planned']);
  const shown = await f_mockAgent.json(['show', a.id]);
  assert.equal(shown.worktree?.reason, `交回分析：${reason}`, '重新进计划后工作区记录的原因应原样保留');
  await f_reloadAtLane(f, 'planned');
  // 基线（现状成立）：卡片标注只剩「已停放」，证明这轮交回已被重新进计划处理
  const flagText = ((await f_flagOf(f, a.id).innerText()) || '').trim();
  assert.equal(flagText, '已停放', `重新进计划后卡片标注应只剩「已停放」（实际：${flagText}）`);
  await i_openItem(f, a.id);
  await expect(f_infoPane(f), '打开详情应看到基本信息页签').toBeVisible();
  // 预期 1（实现前红灯）：基本信息出现「工作区状态」行
  assert.equal(await f_statusRow(f).count(), 1, '重新进计划的停放条目基本信息应出现「工作区状态」行');
  const rowText = (await f_statusRow(f).innerText()).replace(/\s+/g, ' ');
  // 预期 2：状态行与卡片口径一致——只显示状态词，不带这次已处理完的交回原因；路径照常
  assert.ok(rowText.includes('已停放'), `状态行应显示状态词「已停放」（实际：${rowText}）`);
  assert.ok(!rowText.includes(reason), `状态行不应显示已处理完的交回原因（实际：${rowText}）`);
  assert.ok(rowText.includes(shown.worktree.path), `状态行应显示完整工作区路径（实际：${rowText}）`);
});

/**
 * 场景：SC-06 无原因且目录已失效的停放条目只显示状态词，路径可复制（SPEC-02 / SPEC-03）。
 * 输入：【文件】播种无原因字段的停放工作区记录（路径指向不存在的目录）；【界面】已计划档打开详情基本信息并点状态行里的复制按钮。
 * 预期：状态行只显示「已停放」、不渲染原因栏；显示记录里的工作区路径，点复制后剪贴板是完整路径。
 * 单号：REQ-20261218-012。
 */
test('SC-06 无原因且目录已失效的停放条目只显示状态词，路径可复制', async function testNoReasonSeededRowShowsCopyablePath(t) {
  const a = i_item(1, { status: 'planned' });
  const worktreePath = `${i_PROJECT_ROOT}-worktrees/${a.id}`;
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/workspaces`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`, JSON.stringify({
      itemId: a.id, path: worktreePath, branch: `atb/${a.id}`, state: 'parked',
    }));
  } }));
  await f_reloadAtLane(f, 'planned');
  await i_openItem(f, a.id);
  await expect(f_infoPane(f), '打开详情应看到基本信息页签').toBeVisible();
  // 预期 1（实现前红灯）：基本信息出现「工作区状态」行
  assert.equal(await f_statusRow(f).count(), 1, '无原因停放条目的基本信息应出现「工作区状态」行');
  // 预期 2：无原因时不渲染原因栏，只显示状态词；目录失效路径仍来自工作区记录
  assert.equal(await f_statusRow(f).locator('[data-wt-status-reason]').count(), 0, '记录无原因时状态行不应渲染原因栏');
  const rowText = (await f_statusRow(f).innerText()).replace(/\s+/g, ' ');
  assert.ok(rowText.includes('已停放'), `状态行应显示状态词「已停放」（实际：${rowText}）`);
  assert.ok(rowText.includes(worktreePath), `目录失效时状态行仍应显示记录里的工作区路径（实际：${rowText}）`);
  // 预期 3：点复制入口后剪贴板是完整路径
  await f_statusRow(f).locator('[data-copy-wt]').click();
  await expect.poll(() => i_clipboard(f), { message: '点状态行复制入口后剪贴板应是完整工作区路径' }).toBe(worktreePath);
});

/**
 * 场景：SC-07 英文界面下「工作区状态」标签与状态词显示英文（SPEC-05）。
 * 输入：【文件】播种带原因的停放工作区记录；【界面】已计划档打开详情，切到英文读基本信息。
 * 预期：标签显示「Workspace status」、状态词显示「Parked」，原因与路径是用户数据按原文显示。
 * 单号：REQ-20261218-012。
 */
test('SC-07 英文界面下「工作区状态」标签与状态词显示英文', async function testEnglishWorkspaceStatusLabel(t) {
  const a = i_item(1, { status: 'planned' });
  const reason = '受阻：等待口径确认';
  const worktreePath = `${i_PROJECT_ROOT}-worktrees/${a.id}`;
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/workspaces`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/workspaces/${a.id}.json`, JSON.stringify({
      itemId: a.id, path: worktreePath, branch: `atb/${a.id}`, state: 'parked', reason,
    }));
  } }));
  await f_reloadAtLane(f, 'planned');
  await i_openItem(f, a.id);
  await f.page.locator('#btnLang').click();
  // 预期 1（实现前红灯）：英文界面同样出现「工作区状态」行
  assert.equal(await f_statusRow(f).count(), 1, '英文界面下停放条目的基本信息同样应出现「工作区状态」行');
  // 预期 2：标签与状态词显示英文；原因与路径按原文显示
  await expect(f_statusRow(f).locator('label'), '英文界面标签应显示 Workspace status').toHaveText('Workspace status');
  await expect(f_statusRow(f).locator('.flag'), '英文界面状态词应显示 Parked').toHaveText('Parked');
  const rowText = (await f_statusRow(f).innerText()).replace(/\s+/g, ' ');
  assert.ok(rowText.includes(reason), `原因是用户数据，英文界面也应按原文显示（实际：${rowText}）`);
  assert.ok(rowText.includes(worktreePath), `英文界面状态行应显示完整工作区路径（实际：${rowText}）`);
});

/**
 * 场景：G1（护栏，不登记）在途独立工作区不出现「工作区状态」行（SPEC-04 边界）。
 * 输入：【命令】认领（在途工作区）；【界面】开发中档打开详情基本信息。
 * 预期：不出现状态行；在途提示条照旧，呈现保持现状。
 * 单号：REQ-20261218-012。
 */
test('G1 在途独立工作区不出现「工作区状态」行', async function testActiveWorktreeHasNoStatusRow(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await f_mockAgent.call(['claim', a.id, '--by', f_OWNER]);
  const shown = await f_mockAgent.json(['show', a.id]);
  assert.equal(shown.worktree?.state ?? 'active', 'active', '认领后工作区应在途');
  await f_reloadAtLane(f, 'developing');
  await i_openItem(f, a.id);
  await expect(f_infoPane(f), '打开详情应看到基本信息页签').toBeVisible();
  assert.equal(await f_statusRow(f).count(), 0, '在途独立工作区不应出现「工作区状态」行');
  // 基线：在途提示条照旧显示
  await expect(f.page.locator('#drawer [data-wt-notice="active"]'), '在途提示条应照旧显示').toBeVisible();
});

/**
 * 场景：G2（护栏，不登记）无工作区的条目不出现「工作区状态」行与「工作区」字段（SPEC-04 边界）。
 * 输入：【界面】已计划档打开无工作区条目的详情基本信息。
 * 预期：不出现状态行，「工作区」字段照常不渲染。
 * 单号：REQ-20261218-012。
 */
test('G2 无工作区的条目不出现「工作区状态」行', async function testNoWorktreeHasNoStatusRow(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const shown = await f_mockAgent.json(['show', a.id]);
  assert.equal(shown.worktree ?? null, null, '未认领条目不应有工作区');
  await f_reloadAtLane(f, 'planned');
  await i_openItem(f, a.id);
  await expect(f_infoPane(f), '打开详情应看到基本信息页签').toBeVisible();
  assert.equal(await f_statusRow(f).count(), 0, '无工作区条目不应出现「工作区状态」行');
});
