import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openDevelop, i_openRefine, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';
import { i_openReqBoard, i_readState } from '../../lib/lite-board.mjs';
import { i_SEL, i_row, i_openItem, i_drawerTab, i_holdQuestion, i_searchDocHit } from '../../lib/req-selectors.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'mock-agent';

function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout;
}

function f_setupGit() {
  f_git(['init', '-b', 'dev']);
  f_git(['add', '-A', '--', '.']);
  f_git(['commit', '-q', '-m', '初始化']);
}

function f_assertNoTrackedTraces(id) {
  const dir = `${i_BOARD_ROOT}/data/requirements/${id}`;
  assert.equal(liteFs.existsSync(`${dir}/confirmations.md`), false, '条目目录不应产生确认留痕');
  assert.equal(liteFs.existsSync(`${dir}/decisions.md`), false, '条目目录不应产生决策留痕');
  assert.doesNotMatch(f_git(['status', '--porcelain', '-uall']), /confirmations\.md|decisions\.md/, 'Git 状态不应包含留痕文件');
  assert.doesNotMatch(f_git(['ls-files']), /confirmations\.md|decisions\.md/, 'Git 不应跟踪留痕文件');
}

/**
 * 场景：开发收口失败触发待确认，人从页面核验、保持并确认继续。
 * 输入：【文件】已计划需求与 Git 基线；【界面】启动任务、核验和确认；【Agent】领取、实施并上报，收口 add 注入失败。
 * 预期：声明及人工操作的留痕写入 runtime，条目目录和 Git 均不出现留痕文件。
 * 单号：BUG-20260918-003；REQ-20261031-004。
 */
test('开发待确认完整流程的留痕保存在 runtime', async function test_开发待确认完整流程的留痕保存在_runtime(t) {
  // 输入：【文件】已计划需求与 Git 基线；【界面】启动任务、核验和确认；【Agent】领取、实施并上报，收口 add 注入失败。
  const id = 'REQ-20261001-021';
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(21, { status: 'planned' })],
    seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n'); }, git: false, setup: f_setupGit }));
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchDrawer'), "开发待确认完整流程的留痕保存在 runtime：f.page.locator('#batchDrawer')").toContainText('待启动');
  const run = JSON.parse(await f_mockAgent.call(['batch', 'next', '--by', f_OWNER, '--json']));
  assert.equal(run.itemId, id, '应领取目标需求');
  await f_mockAgent.call(['claim', id, '--by', f_OWNER]);
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${id}/README.md`, '\n实施内容\n');
  await f_mockAgent.call(['report', id, '--summary', '实施完成', '--by', f_OWNER, '--run', run.runId]);
  const remove = mgr.command('git').t_inject({ subcommand: 'add', exit: 128, stderr: 'fatal: index.lock: File exists\n' });
  try {
    const receipt = JSON.parse(await f_mockAgent.call(['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']));
    assert.equal(receipt.autoCommit.status, 'failed', '应通过实际收口失败触发待确认');
  } finally { remove(); }
  const trace = `${i_BOARD_ROOT}/runtime/confirms/confirmations/${id}.md`;
  await expect.poll(() => liteFs.existsSync(trace), { message: "开发待确认完整流程的留痕保存在 runtime：() => liteFs.existsSync(trace)" }).toBe(true);
  assert.match(liteFs.readFileSync(trace, 'utf8'), /declared/, '声明事件应写入 runtime');
  f_assertNoTrackedTraces(id);
  await expect(f.page.locator(`[data-confirm-card="${id}"]`), "开发待确认完整流程的留痕保存在 runtime：f.page.locator(`[data-confirm-card=\"${id}\"]`)").toBeVisible({ timeout: 15000 });
  await f.page.locator(`[data-confirm-panel="${id}"]`).click();
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => liteFs.readFileSync(trace, 'utf8'), { timeout: 20000 , message: "开发待确认完整流程的留痕保存在 runtime：() => liteFs.readFileSync(trace, 'utf8')"}).toMatch(/verified/);
  await f.page.locator('#confirmNote').fill('人工核对');
  await f.page.locator('#confirmKeepBtn').click();
  await expect(f.page.locator('#confirmPanelMsg'), "开发待确认完整流程的留痕保存在 runtime：f.page.locator('#confirmPanelMsg')").toContainText('已保持挂起');
  assert.match(liteFs.readFileSync(trace, 'utf8'), /kept/, '保持挂起事件应写入 runtime');
  await f.page.locator('#confirmContinueBtn').click();
  await expect(f.page.locator(`[data-confirm-card="${id}"]`), "开发待确认完整流程的留痕保存在 runtime：f.page.locator(`[data-confirm-card=\"${id}\"]`)").toHaveCount(0, { timeout: 20000 });
  const doc = liteFs.readFileSync(trace, 'utf8');
  assert.match(doc, /confirmed/, '确认事件应写入 runtime');
  assert.match(doc, /第 1 轮/, '留痕应保留轮次');
  f_assertNoTrackedTraces(id);
});

/**
 * 场景：页面启动分析，Agent 声明挂起，人作答确认后 Agent 续领并完成分析。
 * 输入：【文件】待完善的已接受需求；【界面】启动、回答问题并确认；【Agent】领取、挂起、续领和完成。
 * 预期：runtime 留痕包含问题、答复和关闭事件，条目目录与 Git 不产生确认留痕。
 * 单号：BUG-20260918-003；REQ-20261031-004。
 */
test('分析挂起到续跑完成的留痕保存在 runtime', async function test_分析挂起到续跑完成的留痕保存在_runtime(t) {
  // 输入：【文件】待完善的已接受需求；【界面】启动、回答问题并确认；【Agent】领取、挂起、续领和完成。
  const id = 'REQ-20261001-026';
  const f = await i_openRefine(t, i_boardData({ items: [i_item(26, { status: 'accepted', description: '待补充' })],
    seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n'); }, git: false, setup: f_setupGit }));
  await f.page.locator('#refineCreate').click();
  await expect(f.page.locator('#refinePause'), "分析挂起到续跑完成的留痕保存在 runtime：f.page.locator('#refinePause')").toBeVisible();
  const first = JSON.parse(await f_mockAgent.call(['refine', 'next', '--by', f_OWNER, '--json']));
  assert.equal(first.itemId, id, '应领取待完善需求');
  const declared = await f_mockAgent.call(['refine', 'hold', first.runId, '--reason', '方案待确认', '--question', '选 A 还是 B？', '--by', f_OWNER]);
  assert.match(declared, /runtime\/confirms\/confirmations/, 'Agent 提示应指向 runtime 留痕');
  const trace = `${i_BOARD_ROOT}/runtime/confirms/confirmations/${id}.md`;
  assert.match(liteFs.readFileSync(trace, 'utf8'), /选 A 还是 B/, '声明问题应写入 runtime');
  await expect(f.page.locator(`[data-confirm-card="${id}"]`), "分析挂起到续跑完成的留痕保存在 runtime：f.page.locator(`[data-confirm-card=\"${id}\"]`)").toBeVisible({ timeout: 15000 });
  await f.page.locator(`[data-confirm-panel="${id}"]`).click();
  await f.page.locator('[data-cq="q1"]').fill('采用方案甲');
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => JSON.parse(liteFs.readFileSync(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`, 'utf8')).items[id].state, { timeout: 15000 , message: "分析挂起到续跑完成的留痕保存在 runtime：() => JSON.parse(liteFs.readFileSync(`${t_BOARD_ROOT}/runtime/confirms/confirms.json`, 'utf8')).items[id].stat"}).toBe('confirmed');
  const next = JSON.parse(await f_mockAgent.call(['refine', 'next', '--by', f_OWNER, '--json']));
  assert.equal(next.itemId, id, '确认后应续领同一需求');
  assert.notEqual(next.runId, first.runId, '续跑应使用新运行');
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${id}/README.md`, '\n补充完整的业务说明与验收内容。\n');
  const done = JSON.parse(await f_mockAgent.call(['refine', 'done', next.runId, '--summary', '完善完成', '--json']));
  assert.equal(done.result, 'done', '续跑应实际完成');
  const doc = liteFs.readFileSync(trace, 'utf8');
  assert.match(doc, /选 A 还是 B/, '应保留问题');
  assert.match(doc, /采用方案甲/, '应保留答复');
  assert.match(doc, /第 1 轮/, '应保留轮次');
  assert.match(doc, /closed|done/, '应记录完成闭环事件');
  f_assertNoTrackedTraces(id);
});

/**
 * 场景：Agent 声明待人工决策，人从页面作答并复工，再由 Agent 声明第二轮。
 * 输入：【文件】已计划需求与 Git 基线；【Agent】领取认领、声明两问并交 blocked 回执；【界面】作答复工。
 * 预期：两轮问题、答复和复工事件写入 runtime；条目目录及 Git 不产生决策留痕。
 * 单号：BUG-20260918-003；REQ-20261031-004。
 */
test('Agent 声明决策与页面复工生成多轮 runtime 留痕', async function test_Agent_声明决策与页面复工生成多轮_runtime_留痕(t) {
  // 输入：【文件】已计划需求与 Git 基线；【Agent】领取认领、声明两问并交 blocked 回执；【界面】作答复工。
  const id = 'REQ-20261001-022';
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(22, { status: 'planned' })],
    seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n'); }, git: false, setup: f_setupGit }));
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchDrawer'), "Agent 声明决策与页面复工生成多轮 runtime 留痕：f.page.locator('#batchDrawer')").toContainText('待启动');
  const run = JSON.parse(await f_mockAgent.call(['batch', 'next', '--by', f_OWNER, '--json']));
  await f_mockAgent.call(['claim', id, '--by', f_OWNER]);
  const declared = await f_mockAgent.call(['hold', 'declare', id, '--question', '首批平台范围？', '--question', '覆盖率口径？', '--by', f_OWNER, '--run', run.runId]);
  assert.match(declared, /agent-team-board\/runtime\/holds\/decisions/, 'Agent 提示应指向 runtime');
  await f_mockAgent.call(['run', 'receipt', run.runId, '--result', 'blocked', '--reason', '待人工决策', '--json']);
  const trace = `${i_BOARD_ROOT}/runtime/holds/decisions/${id}.md`;
  assert.match(liteFs.readFileSync(trace, 'utf8'), /首批平台范围/, '声明问题应写入 runtime');
  f_assertNoTrackedTraces(id);
  await f.page.locator('[data-view="status"]').first().click();
  const card = f.page.locator(i_SEL.holdCardOf(id));
  await expect(card, "Agent 声明决策与页面复工生成多轮 runtime 留痕：card").toBeVisible();
  await card.locator(i_SEL.holdAnswerButton).click();
  await f.page.locator(i_holdQuestion('q1')).fill('先做 iOS');
  await f.page.locator(i_holdQuestion('q2')).fill('按分支覆盖');
  await f.page.locator(i_SEL.holdPanelSave).click();
  await expect(f.page.locator(i_SEL.holdPanelMessage), "Agent 声明决策与页面复工生成多轮 runtime 留痕：f.page.locator(t_SEL.holdPanelMessage)").toContainText('决策已齐备');
  await f.page.locator(i_SEL.holdPanelCancel).click();
  await card.locator(i_SEL.holdResumeButton).click();
  await expect.poll(() => i_readState(f, id).status, { message: "Agent 声明决策与页面复工生成多轮 runtime 留痕：() => t_readState(f, id).status" }).toBe('planned');
  let doc = liteFs.readFileSync(trace, 'utf8');
  assert.match(doc, /先做 iOS/, '应记录人工答复');
  assert.match(doc, /resumed/, '应记录复工事件');
  f_assertNoTrackedTraces(id);
  await f_mockAgent.call(['claim', id, '--by', 'mock-agent-2']);
  await f_mockAgent.call(['hold', 'declare', id, '--question', '第二轮问题？', '--by', 'mock-agent-2']);
  doc = liteFs.readFileSync(trace, 'utf8');
  assert.match(doc, /第 2 轮/, '应保留第二轮');
  assert.match(doc, /首批平台范围/, '应保留上一轮问题');
  f_assertNoTrackedTraces(id);
});

/**
 * 场景：条目目录遗留历史确认与决策文件时，页面详情和搜索不展示它们。
 * 输入：【文件】一个需求含普通文档和两个带独特词的旧留痕文件；【界面】打开详情并搜索各词。
 * 预期：普通文档页签和搜索可用，旧留痕页签和搜索结果均不出现。
 * 单号：BUG-20260918-003；REQ-20261031-004。
 */
test('历史留痕不进入页面文档页签和搜索', async function test_历史留痕不进入页面文档页签和搜索(t) {
  // 输入：【文件】一个需求含普通文档和两个带独特词的旧留痕文件；【界面】打开详情并搜索各词。
  const id = 'REQ-20261001-023';
  const f = await i_openReqBoard(t, i_boardData({ items: [i_item(23, { docs: {
    'README.md': '# 普通文档\n\n普通可搜索词青鸟\n',
    'confirmations.md': '# 历史确认\n\n隐蔽确认词水杉\n',
    'decisions.md': '# 历史决策\n\n隐蔽决策词火山\n',
  } })] }));
  await i_openItem(f, id);
  await expect(f.page.locator(i_drawerTab('README.md')), "历史留痕不进入页面文档页签和搜索：f.page.locator(t_drawerTab('README.md'))").toBeVisible();
  await expect(f.page.locator(i_drawerTab('confirmations.md')), "历史留痕不进入页面文档页签和搜索：f.page.locator(t_drawerTab('confirmations.md'))").toHaveCount(0);
  await expect(f.page.locator(i_drawerTab('decisions.md')), "历史留痕不进入页面文档页签和搜索：f.page.locator(t_drawerTab('decisions.md'))").toHaveCount(0);
  await f.page.locator(i_SEL.drawerCloseButton).click();
  for (const word of ['隐蔽确认词水杉', '隐蔽决策词火山']) {
    await f.page.locator(i_SEL.searchInput).fill(word);
    await f.page.locator(i_SEL.searchInput).press('Enter');
    await expect(f.page.locator(i_SEL.searchFeedback), "历史留痕不进入页面文档页签和搜索：f.page.locator(t_SEL.searchFeedback)").toContainText(/没有|无.*命中|未找到/);
    await expect(i_row(f, id), "历史留痕不进入页面文档页签和搜索：t_row(f, id)").toHaveCount(0);
  }
  await f.page.locator(i_SEL.searchInput).fill('普通可搜索词青鸟');
  await f.page.locator(i_SEL.searchInput).press('Enter');
  await expect(f.page.locator(i_searchDocHit(id)).first(), "历史留痕不进入页面文档页签和搜索：f.page.locator(t_searchDocHit(id)).first()").toBeVisible();
});

/**
 * 场景：Agent 将其他条目已跟踪的历史确认留痕迁出，实际交回执自动收口。
 * 输入：【文件】其他条目的历史确认文件已入库；【界面】启动任务；【Agent】删除旧文件、迁入 runtime 并上报。
 * 预期：自动提交包含旧文件删除，Git 不再跟踪旧路径，runtime 保留内容。
 * 单号：BUG-20260918-003；REQ-20261031-004。
 */
test('其他条目历史留痕出库随 Agent 自动收口提交', async function test_其他条目历史留痕出库随_Agent_自动收口提交(t) {
  // 输入：【文件】其他条目的历史确认文件已入库；【界面】启动任务；【Agent】删除旧文件、迁入 runtime 并上报。
  const id = 'REQ-20261001-024', other = 'REQ-20261001-025';
  const old = `agent-team-board/data/requirements/${other}/confirmations.md`;
  const trace = `${i_BOARD_ROOT}/runtime/confirms/confirmations/${other}.md`;
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(24, { status: 'planned' }), i_item(25, { status: 'submitted', docs: { 'confirmations.md': '历史确认内容\n' } })],
    seed(fs) { fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n'); }, git: false, setup: f_setupGit }));
  assert.match(f_git(['ls-files']), /confirmations\.md/, '初始历史留痕应已被跟踪');
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchDrawer'), "其他条目历史留痕出库随 Agent 自动收口提交：f.page.locator('#batchDrawer')").toContainText('待启动');
  const run = JSON.parse(await f_mockAgent.call(['batch', 'next', '--by', f_OWNER, '--json']));
  assert.equal(run.itemId, id, '应领取迁移实施需求');
  await f_mockAgent.call(['claim', id, '--by', f_OWNER]);
  f_git(['rm', '-q', '--', old]);
  liteFs.mkdirSync(`${i_BOARD_ROOT}/runtime/confirms/confirmations`, { recursive: true });
  liteFs.writeFileSync(trace, '历史确认内容\n');
  await f_mockAgent.call(['report', id, '--summary', '实施完成', '--by', f_OWNER, '--run', run.runId]);
  const receipt = JSON.parse(await f_mockAgent.call(['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']));
  assert.equal(receipt.autoCommit.status, 'committed', '迁移删除应实际自动提交');
  assert.match(f_git(['diff-tree', '--no-commit-id', '--name-only', '-r', receipt.autoCommit.commits[0]]), /confirmations\.md/, '提交快照应包含历史文件删除');
  assert.doesNotMatch(f_git(['ls-files']), /confirmations\.md/, '历史留痕不应继续被 Git 跟踪');
  assert.equal(liteFs.readFileSync(trace, 'utf8'), '历史确认内容\n', 'runtime 应保留历史内容');
  assert.match(f_git(['log', '--format=%s']), new RegExp(`doc: .* ${id}`), '迁移提交主题应包含本条目编号');
  await f.page.reload();
  await expect(f.page.locator('[data-confirm-card]'), "其他条目历史留痕出库随 Agent 自动收口提交：f.page.locator('[data-confirm-card]')").toHaveCount(0);
});
