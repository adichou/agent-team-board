import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_openRefine, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';
import { i_lane, i_row, i_openItem, i_drawerAct } from '../../lib/req-selectors.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'refine-agent';
const f_readme = id => `${i_BOARD_ROOT}/data/${id.startsWith('BUG-') ? 'bugs' : 'requirements'}/${id}/README.md`;
// REQ-20261201-012：refine records 子命令随批次账本取消——运行记录改为直读账本（独立观测）。
function f_loopRuns(f) {
  const dir = `${i_BOARD_ROOT}/runtime/refine/runs`;
  return f.environment.fs.listDir(dir).map((name) => JSON.parse(f.environment.fs.readTextFile(`${dir}/${name}/run.json`)));
}

// REQ-20261201-012：点「开始」开出实时分析 loop（POST /api/refine/create）；loop 世界没有
// 「暂停后续领取」控件，创建请求成功即装配完成（运行态由领取后在途运行点亮）。
async function f_start(t, items) {
  const f = await i_openRefine(t, i_boardData({ items }));
  await expect(f.page.locator('#refineCreate'), "检查当前操作结果：f.page.locator('#refineCreate')").toBeEnabled();
  const created = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.locator('#refineCreate').click();
  assert.equal((await created).status(), 200, '装配：开出分析 loop 应成功');
  return f;
}

/**
 * 场景：Agent 领取需求后，只有实际修改文档才能完成。
 * 输入：【文件】已接受需求；【界面】启动完善；【Agent】领取、不修改直接回执、补全文档后回执。
 * 预期：未改文档的回执被拒，实际补全后完成并可查询。
 * 单号：BUG-20260908-011、REQ-20260907-003、REQ-20261031-004。
 */
test('领取后未修改拒绝完成，Agent 补全后收口', async function test_领取后未修改拒绝完成_Agent_补全后收口(t) {
  // 输入：【文件】已接受需求；【界面】启动完善；【Agent】领取、不修改直接回执、补全文档后回执。
  const target = i_item(1, { status: 'accepted', description: '待补充' });
  const f = await f_start(t, [target]);
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, target.id, '应领取目标需求');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), "领取后未修改拒绝完成，Agent 补全后收口：f.page.locator('#batchDrawer')").toContainText(target.id);
  const rejected = await f_agent.run(['refine', 'done', run.runId, '--summary', '没有修改']);
  assert.notEqual(rejected.code, 0, '领取后未修改应拒绝完成');
  assert.match(rejected.err + rejected.out, /未检测到补全变更|基线一致/, '应说明文档没有变化');
  liteFs.appendFileSync(f_readme(target.id), '\n补充业务说明和验收内容，供后续实施与检查。\n');
  const done = await f_agent.json(['refine', 'done', run.runId, '--summary', '补全文档']);
  assert.equal(done.result, 'done', '领取后有修改才完成');
  assert.equal(done.itemId, target.id, '回执应关联原条目');
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.counts.done, 1, '完成计数应为一');
  assert.equal(check.counts.skipped, 0, '正常完成不应产生跳过记录');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), "领取后未修改拒绝完成，Agent 补全后收口：f.page.locator('#batchDrawer')").toContainText('补全文档');
});

/**
 * 场景：（已随 REQ-20261201-012 淘汰，留此说明避免编号断档）原「页面暂停与恢复约束 Agent 领取和释放」：
 * 分析侧「暂停后续领取」（#refinePause / refine pause / /api/refine/pause）随批次机制整体取消——
 * loop 世界只有终止本轮与逐条挂起（refine hold），没有整队暂停态；挂起不阻塞队列由
 * refine-hold-continue 文件覆盖。
 * 单号：REQ-20260907-003、REQ-20261031-004（淘汰记录见 BUG-20261204-001 test-cases.md）。
 */
/**
 * 场景：最后一条在途时，用户在页面接受新的需求。
 * 输入：【文件】一个已接受需求和一个待接受需求；【界面】启动完善并接受新需求；【Agent】领取首条并上报失败。
 * 预期：批次继续运行并吸收新需求，下一次领取返回新需求。
 * 单号：REQ-20260907-003、REQ-20261031-004。
 */
test('在途期间页面接受的新需求进入后续候选', async function test_在途期间页面接受的新需求进入后续候选(t) {
  // 输入：【文件】一个已接受需求和一个待接受需求；【界面】启动完善并接受新需求；【Agent】领取首条并上报失败。
  const first = i_item(4, { status: 'accepted', description: '待补充' });
  const second = i_item(5, { status: 'submitted', description: '待补充' });
  const f = await f_start(t, [first, second]);
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, first.id, '首轮应领取已接受条目');
  await f.page.locator('[data-view="status"]').first().click();
  await i_lane(f, 'submitted');
  await i_row(f, second.id).getByRole('button', { name: `接受 ${second.id}`, exact: true }).click();
  await expect(f.page.locator('#toast'), "在途期间页面接受的新需求进入后续候选：f.page.locator('#toast')").toContainText('已接受');
  const failed = await f_agent.json(['refine', 'fail', run.runId, '--reason', '信息不足']);
  assert.equal(failed.result, 'failed', '首轮失败应真实记账');
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.nextAction, 'continue', '仍有新候选时应继续');
  const next = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(next.itemId, second.id, '应领取页面新接受的条目');
});

/**
 * 场景：涉及界面的 Bug 缺演示文件，Agent 补齐演示后完成。
 * 输入：【文件】已接受的按钮缺陷；【界面】启动完善；【Agent】领取、补说明、交回执，再补演示和链接。
 * 预期：缺演示时拒绝完成，补齐后完成，页面可看到回执。
 * 单号：BUG-20260910-011、REQ-20261031-004。
 */
test('界面缺陷必须补演示才可完成', async function test_界面缺陷必须补演示才可完成(t) {
  // 输入：【文件】已接受的按钮缺陷；【界面】启动完善；【Agent】领取、补说明、交回执，再补演示和链接。
  const bug = i_item(6, { id: 'BUG-20261001-006', type: 'bug', status: 'accepted', title: '按钮置灰态缺失', description: '待补充' });
  const f = await f_start(t, [bug]);
  const next = await f_agent.call(['refine', 'next', '--by', f_OWNER]);
  assert.match(next, new RegExp(bug.id), '应领取界面缺陷');
  assert.match(next, /涉及 UI 需界面展示/, '领取原因应提示界面展示');
  assert.match(next, /涉及 UI 的 Bug 同样须界面展示/, '领取指引应覆盖 UI Bug');
  assert.match(next, /ui-demo\.html/, '领取指引应说明演示文件');
  const runId = next.match(/runId:\s*(run-[^，）\s]+)/)?.[1];
  assert.ok(runId, '领取结果应包含运行编号');
  const document = '# 按钮置灰态缺失\n\n## 现象\n点击保存按钮后没有置灰，可重复提交。\n\n## 复现步骤\n1. 打开功能\n2. 点击保存按钮\n\n## 期望行为\n提交中按钮置灰，不可重复点击。\n\n## 验收说明\n- 修复后检查保存状态。\n\n## 界面展示\n- 布局：保存按钮位于表单底部。\n';
  liteFs.writeFileSync(f_readme(bug.id), document.split('\n## 界面展示')[0]);
  const noSection = await f_agent.run(['refine', 'done', runId, '--summary', '补充四节']);
  assert.notEqual(noSection.code, 0, '缺少界面展示章节时不得完成');
  assert.match(noSection.err + noSection.out, /涉及 UI 需界面展示/, '应说明缺少界面展示');
  liteFs.writeFileSync(f_readme(bug.id), document);
  const rejected = await f_agent.run(['refine', 'done', runId, '--summary', '补充说明']);
  assert.notEqual(rejected.code, 0, '缺少演示时不得完成');
  assert.match(rejected.err + rejected.out, /ui-demo\.html/, '应指出缺少演示文件');
  liteFs.writeFileSync(`${i_BOARD_ROOT}/data/bugs/${bug.id}/ui-demo.html`, '<!doctype html><html><body><button>保存</button></body></html>\n');
  liteFs.writeFileSync(f_readme(bug.id), document + '\n- [交互演示](./ui-demo.html)\n');
  const done = await f_agent.json(['refine', 'done', runId, '--summary', '补充演示']);
  assert.equal(done.result, 'done', '补齐演示后应完成');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), "界面缺陷必须补演示才可完成：f.page.locator('#batchDrawer')").toContainText('补充演示');
});

/**
 * 场景：已完成完善的需求在页面被驳回后再次接受。
 * 输入：【文件】两个已接受需求；【界面】启动完善、驳回首条并重新接受；【Agent】完成首轮，处理另一条并续领首条。
 * 预期：重新接受的需求排在其他候选之后，重新领取并留有两条独立运行。
 * 单号：REQ-20260907-003、REQ-20261031-004。
 */
test('页面驳回再接受后 Agent 重新领取并再次完善', async function test_页面驳回再接受后_Agent_重新领取并再次完善(t) {
  // 输入：【文件】两个已接受需求；【界面】启动完善、驳回首条并重新接受；【Agent】完成首轮，处理另一条并续领首条。
  const first = i_item(7, { status: 'accepted', description: '待补充' });
  const second = i_item(8, { status: 'accepted', description: '待补充' });
  const f = await f_start(t, [first, second]);
  const initial = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(initial.itemId, first.id, '应先领取首条');
  liteFs.appendFileSync(f_readme(first.id), '\n首次完善需求内容\n');
  assert.equal((await f_agent.json(['refine', 'done', initial.runId, '--summary', '首次完善'])).result, 'done', '首轮应完成');
  await f.page.locator('[data-view="status"]').first().click();
  await i_lane(f, 'accepted');
  await i_openItem(f, first.id);
  await f.page.locator(i_drawerAct('submitted')).click();
  await expect(f.page.locator('#toast'), "页面驳回再接受后 Agent 重新领取并再次完善：f.page.locator('#toast')").toContainText('已驳回');
  await f.page.locator(i_drawerAct('accepted')).click();
  await expect(f.page.locator('#toast'), "页面驳回再接受后 Agent 重新领取并再次完善：f.page.locator('#toast')").toContainText('已接受');
  const other = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(other.itemId, second.id, '其他候选应排在重新接受的条目前面');
  await f_agent.json(['refine', 'fail', other.runId, '--reason', '信息不足']);
  const again = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(again.itemId, first.id, '重新接受后应再次领取');
  assert.notEqual(again.runId, initial.runId, '新一轮应使用新的运行编号');
  liteFs.appendFileSync(f_readme(first.id), '\n第二次补充需求内容\n');
  assert.equal((await f_agent.json(['refine', 'done', again.runId, '--summary', '二次完善'])).result, 'done', '二次完善应完成');
  assert.equal(f_loopRuns(f).filter(record => record.itemId === first.id).length, 2, '同一条目应有两条运行记录');
});

/**
 * 场景：需求与 Bug 并行完善，一个完成、另一个失败。
 * 输入：【文件】一个已接受需求和一个已接受 Bug；【界面】启动完善；【Agent】并行领取、补充需求、上报完成和失败。
 * 预期：两路领取不同条目；回执与统计分别记录完成和失败，页面展示两项结果。
 * 单号：REQ-20260907-003、REQ-20260922-004、REQ-20261031-004。
 */
test('需求和 Bug 并行领取并分别完成和失败', async function test_需求和_Bug_并行领取并分别完成和失败(t) {
  // 输入：【文件】一个已接受需求和一个已接受 Bug；【界面】启动完善；【Agent】并行领取、补充需求、上报完成和失败。
  const req = i_item(9, { status: 'accepted', description: '待补充' });
  const bug = i_item(10, { id: 'BUG-20261001-010', type: 'bug', status: 'accepted', title: '导出异常', description: '待补充' });
  const f = await f_start(t, [req, bug]);
  // REQ-20261201-012：领取即开新一轮，「重复创建」「开发人员参数」守卫随批次创建一起取消；
  // 调度提示词页签在进入运行态（有在途运行）后可见。
  const first = await f_agent.json(['refine', 'next', '--by', 'agent-one']);
  const second = await f_agent.json(['refine', 'next', '--by', 'agent-two']);
  await f.page.reload();
  await expect(f.page.locator('#refinePrompt'), "需求和 Bug 并行领取并分别完成和失败：f.page.locator('#refinePrompt')").toContainText('atb refine next');
  assert.equal(first.itemId, req.id, '需求应先领取');
  assert.equal(second.itemId, bug.id, '第二路应领取不同的 Bug');
  assert.notEqual(first.runId, second.runId, '并行运行应有不同编号');
  liteFs.appendFileSync(f_readme(req.id), '\n完善业务规则和验收说明。\n');
  const done = await f_agent.json(['refine', 'done', first.runId, '--summary', '需求已完善']);
  assert.equal(done.itemId, req.id, '完成回执应包含需求编号');
  assert.equal(done.title, req.title, '完成回执应包含需求标题');
  const waiting = await f_agent.json(['refine', 'check']);
  assert.equal(waiting.nextAction, 'needs_attention', '仅剩在途任务时应等待回执');
  const failed = await f_agent.json(['refine', 'fail', second.runId, '--reason', '缺少复现信息']);
  assert.equal(failed.itemId, bug.id, '失败回执应包含 Bug 编号');
  assert.equal(failed.title, bug.title, '失败回执应包含 Bug 标题');
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.nextAction, 'stop', '全部回执后应停止');
  assert.equal(check.counts.done, 1, '完成数应为一');
  assert.equal(check.counts.failed, 1, '失败数应为一');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), "需求和 Bug 并行领取并分别完成和失败：f.page.locator('#batchDrawer')").toContainText('需求已完善');
  await expect(f.page.locator('#batchDrawer'), "需求和 Bug 并行领取并分别完成和失败：f.page.locator('#batchDrawer')").toContainText('缺少复现信息');
  // REQ-20261201-012：records/summary 子命令随批次账本取消——账本事实改由运行记录直读核对。
  const ledgers = f_loopRuns(f);
  assert.ok(ledgers.some((r) => r.itemId === req.id && r.phase === 'done'), '运行账本应包含需求的完成记录');
  assert.ok(ledgers.some((r) => r.itemId === bug.id && r.phase === 'failed'), '运行账本应包含 Bug 的失败记录');
});

/**
 * 场景：涉及界面的需求未创建演示，Agent 补齐后完成。
 * 输入：【文件】已接受需求；【界面】启动完善；【Agent】领取并补说明，先后提交缺演示和补齐演示的回执。
 * 预期：缺演示被拒，补齐文件与链接后完成，页面显示完成回执。
 * 单号：BUG-20260910-011、REQ-20261031-004。
 */
test('界面需求缺演示时拒绝完成，补齐后通过', async function test_界面需求缺演示时拒绝完成_补齐后通过(t) {
  // 输入：【文件】已接受需求；【界面】启动完善；【Agent】领取并补说明，先后提交缺演示和补齐演示的回执。
  const req = i_item(11, { status: 'accepted', title: '筛选需求', description: '待补充' });
  const f = await f_start(t, [req]);
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, req.id, '应领取需求');
  const document = '# 筛选需求\n\n## 描述\n新增筛选面板与刷新按钮，点击后列表切换加载与结果状态，便于用户快速筛选。\n\n## 验收标准\n\n- [x] 可筛选\n\n## 界面展示\n\n- 布局：顶栏按钮和候选清单。\n';
  liteFs.writeFileSync(f_readme(req.id), document);
  const rejected = await f_agent.run(['refine', 'done', run.runId, '--summary', '补充需求']);
  assert.notEqual(rejected.code, 0, '缺少演示时不得完成');
  assert.match(rejected.err + rejected.out, /ui-demo\.html/, '应提示缺少演示');
  liteFs.writeFileSync(`${run.itemDir}/ui-demo.html`, '<!doctype html><html><body><button>筛选</button></body></html>\n');
  liteFs.writeFileSync(f_readme(req.id), document + '\n- [交互演示](./ui-demo.html)\n');
  const done = await f_agent.json(['refine', 'done', run.runId, '--summary', '需求演示已补齐']);
  assert.equal(done.result, 'done', '补齐后应完成');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), "界面需求缺演示时拒绝完成，补齐后通过：f.page.locator('#batchDrawer')").toContainText('需求演示已补齐');
});

/**
 * 场景：用户经页面终止本轮后，核对如实显示已终止，Agent 领取被停派（loop 世界无暂停/恢复与批次摘要）。
 * 输入：【文件】已接受需求；【界面】点「开始」开出分析 loop、点「终止本轮」并确认；【Agent】终止后 refine next。
 * 预期：页面显示已终止与人工终止说明；refine next 返回 stop aborted 不再派发；本轮终止标记保持。
 * 单号：BUG-20260908-015、REQ-20261031-004（暂停/恢复与批次摘要断言随 REQ-20261201-012 取消）。
 */
test('页面终止后 Agent 不能暂停或恢复完善任务', async function test_页面终止后_Agent_不能暂停或恢复完善任务(t) {
  // 输入：【文件】已接受需求；【界面】开轮并终止；【Agent】终止后领取。
  const req = i_item(12, { status: 'accepted', description: '待补充' });
  const f = await f_start(t, [req]);
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.ok(run.runId, '领取应有运行编号');
  // 输入：页面终止本轮（二次确认）
  await f.page.locator('#refineAbort').click();
  await f.page.locator('.confirm-box .modal-foot button', { hasText: '终止任务' }).click();
  await expect(f.page.locator('#batchDrawer'), "页面终止后 Agent 不能暂停或恢复完善任务：f.page.locator('#batchDrawer')").toContainText('已终止');
  // 预期：核对显示已终止，领取停派且终止标记保持
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.status, 'aborted', '核对应显示本轮已终止');
  const next = await f_agent.run(['refine', 'next', '--by', f_OWNER]);
  assert.notEqual(next.code, 0, '终止后不应再派发');
  assert.match(next.err + next.out, /任务已终止/, '领取应说明任务已终止');
});

/**
 * 场景：待接受需求只有被用户接受后才能进入分析候选。
 * 输入：【文件】一个待接受需求；【界面】查看分析空态，接受条目并启动分析；【Agent】领取并查看文本指引。
 * 预期：接受前不能启动，接受后可启动和领取，指引要求补 README 并说明界面展示。
 * 单号：REQ-20260908-020、REQ-20261031-004。
 */
test('页面接受需求后才能启动分析并由 Agent 领取', async function test_页面接受需求后才能启动分析并由_Agent_领取(t) {
  // 输入：【文件】一个待接受需求；【界面】查看分析空态，接受条目并启动分析；【Agent】领取并查看文本指引。
  const req = i_item(13, { status: 'submitted', description: '待补充' });
  const f = await i_openRefine(t, i_boardData({ items: [req] }));
  await expect(f.page.locator('#refineCreate'), "页面接受需求后才能启动分析并由 Agent 领取：f.page.locator('#refineCreate')").toHaveCount(0);
  await expect(f.page.locator('#batchDrawer'), "页面接受需求后才能启动分析并由 Agent 领取：f.page.locator('#batchDrawer')").toContainText('暂无可完善候选');
  assert.equal(f.requests('POST', '/api/refine/create').length, 0, '无候选时不得创建分析');
  await f.page.locator('[data-view="status"]').first().click();
  await i_lane(f, 'submitted');
  await i_row(f, req.id).getByRole('button', { name: `接受 ${req.id}`, exact: true }).click();
  await expect(f.page.locator('#toast'), "页面接受需求后才能启动分析并由 Agent 领取：f.page.locator('#toast')").toContainText('已接受');
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="refine"]').click();
  await expect(f.page.locator('#refineCreate'), "页面接受需求后才能启动分析并由 Agent 领取：f.page.locator('#refineCreate')").toBeEnabled();
  // REQ-20261201-012：点「开始」开出实时 loop（等创建请求成功；无暂停控件）
  const created = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.locator('#refineCreate').click();
  assert.equal((await created).status(), 200, '开出分析 loop 应成功');
  const output = await f_agent.call(['refine', 'next', '--by', f_OWNER]);
  assert.match(output, new RegExp(req.id), '应领取刚接受的需求');
  assert.match(output, /需求只补 README/, '领取指引应说明需求文档范围');
  assert.match(output, /界面展示/, '领取指引应包含界面展示');
  assert.doesNotMatch(output, /\/design\/test-cases/, '指引不应要求补 design 或 test-cases');
});

/**
 * 场景：候选中有条目目录损坏、另一条被用户移入计划时，只领取有效需求。
 * 输入：【文件】三条已接受需求（其一目录随后被删、其一被移入计划）；【界面】开出分析 loop；
 * 【Agent】逐条领取并完成有效需求。
 * 预期：领取只落在有效需求上；损坏与已移计划的条目没有运行记录；本轮统计如实地处理 1。
 *（出局记录账本随 REQ-20261201-012 取消——loop 候选实时读取，失效条目在领取时自然出局。）
 * 单号：BUG-20260908-011、REQ-20261031-004。
 */
test('指定候选目录损坏及状态变化后只领取有效需求', async function test_指定候选目录损坏及状态变化后只领取有效需求(t) {
  // 输入：三条已接受需求；装配后删掉其一目录、把其二移入计划
  const damaged = i_item(17, { status: 'accepted', description: '待补充' });
  const planned = i_item(18, { status: 'accepted', description: '待补充' });
  const valid = i_item(19, { status: 'accepted', description: '待补充' });
  const f = await f_start(t, [damaged, planned, valid]);
  await f.page.locator('[data-view="status"]').first().click();
  await i_lane(f, 'accepted');
  await i_openItem(f, planned.id);
  await f.page.locator(i_drawerAct('planned')).click();
  await expect(f.page.locator('#toast'), "指定候选目录损坏及状态变化后只领取有效需求：f.page.locator('#toast')").toContainText('已移入计划');
  liteFs.rmSync(`${i_BOARD_ROOT}/data/requirements/${damaged.id}`, { recursive: true, force: true });
  // 预期 1：只领到剩余的有效需求，回执完成
  const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, valid.id, '只应领取剩余的有效需求');
  liteFs.appendFileSync(f_readme(valid.id), '\nAgent 补充业务说明与验收内容。\n');
  const receipt = await f_agent.json(['refine', 'done', run.runId, '--summary', '完成有效需求']);
  assert.equal(receipt.result, 'done', '有效需求应完成');
  // 预期 2：失效条目没有运行记录，本轮统计为已处理 1、无待处理
  const runsDir = `${i_BOARD_ROOT}/runtime/refine/runs`;
  const ledgers = f.environment.fs.listDir(runsDir).map((name) => JSON.parse(f.environment.fs.readTextFile(`${runsDir}/${name}/run.json`)));
  assert.deepEqual(ledgers.map((r) => r.itemId), [valid.id], '损坏与已移计划的条目不应有运行记录');
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.counts.done, 1, '完成数应为一');
  assert.equal(check.counts.remaining, 0, '不得留有待处理候选');
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="refine"]').click();
  await expect(f.page.locator('#batchDrawer .task-stats'), "指定候选目录损坏及状态变化后只领取有效需求：f.page.locator('#batchDrawer .task-stats')").toContainText('已处理 1');
});
/**
 * 场景：分析失败后不重复派发，继续处理后续候选。
 * 输入：【文件】两个已接受需求；【界面】启动分析；【Agent】领取首条并上报失败，再领取第二条。
 * 预期：失败记录保留且首条不被重领；全部处理后停止。
 * 单号：BUG-20260908-010、REQ-20261031-004。
 */
test('分析失败后继续领取其他候选并正常收尾', async function test_分析失败后继续领取其他候选并正常收尾(t) {
  // 输入：【文件】两个已接受需求；【界面】启动分析；【Agent】领取首条并上报失败，再领取第二条。
  const first = i_item(20, { status: 'accepted', description: '待补充' });
  const second = i_item(21, { status: 'accepted', description: '待补充' });
  const f = await f_start(t, [first, second]);
  const one = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(one.itemId, first.id, '应先领取首条需求');
  assert.equal((await f_agent.json(['refine', 'fail', one.runId, '--reason', '信息不足'])).result, 'failed', '失败回执应落账');
  const two = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(two.itemId, second.id, '失败后应领取下一条而不是重领');
  liteFs.appendFileSync(f_readme(second.id), '\n补充业务背景与验收内容。\n');
  await f_agent.json(['refine', 'done', two.runId, '--summary', '完成第二项']);
  const check = await f_agent.json(['refine', 'check']);
  assert.equal(check.nextAction, 'stop', '所有候选处理后应停止');
  assert.equal(check.counts.remaining, 0, '应无剩余候选');
  assert.equal(f_loopRuns(f).filter(r => r.itemId === first.id).length, 1, '失败条目不得反复领取');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), "分析失败后继续领取其他候选并正常收尾：f.page.locator('#batchDrawer')").toContainText('已结束');
});

/**
 * 场景：已完善需求移入计划后又从页面移出计划。
 * 输入：【文件】两个已接受需求；【界面】启动分析、将首项移入并移出计划；【Agent】先完成首项，再处理后续候选。
 * 预期：重新回到已接受的首项再次进入候选，可重新领取并完成。
 * 单号：BUG-20260908-010、REQ-20261031-004。
 */
test('页面移出计划后需求再次进入分析候选', async function test_页面移出计划后需求再次进入分析候选(t) {
  // 输入：【文件】两个已接受需求；【界面】启动分析、将首项移入并移出计划；【Agent】先完成首项，再处理后续候选。
  const first = i_item(22, { status: 'accepted', description: '待补充' });
  const second = i_item(23, { status: 'accepted', description: '待补充' });
  const f = await f_start(t, [first, second]);
  const one = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(one.itemId, first.id, '应先领取首条需求');
  liteFs.appendFileSync(f_readme(first.id), '\n首次补充需求说明。\n');
  assert.equal((await f_agent.json(['refine', 'done', one.runId, '--summary', '首次完善'])).result, 'done', '首轮应完成');
  await f.page.locator('[data-view="status"]').first().click();
  await i_lane(f, 'accepted');
  await i_openItem(f, first.id);
  await f.page.locator(i_drawerAct('planned')).click();
  await expect(f.page.locator('#toast'), "页面移出计划后需求再次进入分析候选：f.page.locator('#toast')").toContainText('已移入计划');
  await f.page.locator(i_drawerAct('accepted')).click();
  await expect(f.page.locator('#toast'), "页面移出计划后需求再次进入分析候选：f.page.locator('#toast')").toContainText('已移出计划');
  const other = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(other.itemId, second.id, '原有候选应先处理');
  await f_agent.json(['refine', 'fail', other.runId, '--reason', '信息不足']);
  const again = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(again.itemId, first.id, '移出计划后应重新领取首条');
  assert.notEqual(again.runId, one.runId, '重新领取应产生新运行');
  liteFs.appendFileSync(f_readme(first.id), '\n再次补充需求说明。\n');
  assert.equal((await f_agent.json(['refine', 'done', again.runId, '--summary', '再次完善'])).result, 'done', '再次完善应完成');
});

/**
 * 场景：非界面 Bug 和明确声明不涉及界面改动的 Bug 完善后不需要演示。
 * 输入：【文件】两条已接受 Bug；【界面】启动分析；【Agent】逐条领取并补全文档。
 * 预期：两条均不创建演示文件即可完成，页面展示处理数量。
 * 单号：BUG-20260910-011、REQ-20261031-004。
 */
test('非界面缺陷及不涉及界面改动的声明不要求演示', async function test_非界面缺陷及不涉及界面改动的声明不要求演示(t) {
  // 输入：【文件】两条已接受 Bug；【界面】启动分析；【Agent】逐条领取并补全文档。
  const plain = i_item(24, { id: 'BUG-20261001-024', type: 'bug', status: 'accepted', title: '导出内容为空', description: '待补充' });
  const declared = i_item(25, { id: 'BUG-20261001-025', type: 'bug', status: 'accepted', title: '点击导出按钮导出为空', description: '待补充' });
  const f = await f_start(t, [plain, declared]);
  for (const [bug, phenomenon, section] of [
    [plain, '导出的账本文件内容为空，日志无报错。', ''],
    [declared, '点击导出按钮后导出的文件内容为空。', '\n## 界面展示\n\n本缺陷不涉及界面改动，无需界面示意。\n'],
  ]) {
    const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
    assert.equal(run.itemId, bug.id, '应按顺序领取缺陷');
    liteFs.writeFileSync(f_readme(bug.id), `# ${bug.title}\n\n## 现象\n${phenomenon}\n\n## 复现步骤\n1. 打开功能\n2. 执行操作\n\n## 期望行为\n表现与期望一致，可按步骤验证。\n\n## 验收说明\n- 修复后可按步骤验证。\n${section}`);
    const receipt = await f_agent.json(['refine', 'done', run.runId, '--summary', `完善 ${bug.id}`]);
    assert.equal(receipt.result, 'done', '不要求界面演示的缺陷应完成');
    assert.equal(liteFs.existsSync(`${i_BOARD_ROOT}/data/bugs/${bug.id}/ui-demo.html`), false, '不应虚构演示文件');
  }
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer .task-stats'), "非界面缺陷及不涉及界面改动的声明不要求演示：f.page.locator('#batchDrawer .task-stats')").toContainText('已处理 2');
});

/**
 * 场景：缺陷标题或现象包含界面关键词时，领取提示展示要求。
 * 输入：【文件】标题含顶栏和现象含边框的两条已接受 Bug，以及仅标题含界面词的完整需求；【界面】启动分析；【Agent】逐条领取。
 * 预期：两条 Bug 领取原因均提示界面展示，需求不因标题被要求界面展示。
 * 单号：BUG-20260910-011、REQ-20261031-004。
 */
test('缺陷标题和现象中的界面关键词触发展示要求', async function test_缺陷标题和现象中的界面关键词触发展示要求(t) {
  // 输入：【文件】标题含顶栏和现象含边框的两条已接受 Bug，以及仅标题含界面词的完整需求；【界面】启动分析；【Agent】逐条领取。
  const title = i_item(26, { id: 'BUG-20261001-026', type: 'bug', status: 'accepted', title: '列表顶栏在窄屏下消失', description: '待补充' });
  const border = i_item(27, { id: 'BUG-20261001-027', type: 'bug', status: 'accepted', title: '异常现象', description: '待测试列表出现异常紫蓝色边框，其余表现正常。' });
  const req = i_item(28, { status: 'accepted', title: '界面文案优化', docs: { 'README.md': '# 需求\n\n## 描述\n调整账本冻结口径与出局落账顺序，全部改动位于数据层完成，说明长度超过三十个字符。\n\n## 验收标准\n\n- [x] 判定只看 README\n' } });
  await f_start(t, [req, title, border]);
  const requirement = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(requirement.itemId, req.id, '应先领取需求');
  assert.equal(requirement.reasons.some(reason => reason.includes('界面展示')), false, '需求标题不能触发界面展示要求');
  await f_agent.json(['refine', 'fail', requirement.runId, '--reason', '暂不完善']);
  for (const bug of [title, border]) {
    const run = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
    assert.equal(run.itemId, bug.id, '应领取对应缺陷');
    assert.ok(run.reasons.includes('涉及 UI 需界面展示'), '界面关键词应触发展示要求');
    await f_agent.json(['refine', 'fail', run.runId, '--reason', '暂不完善']);
  }
  const result = await f_agent.json(['refine', 'check']);
  assert.equal(result.nextAction, 'stop', '所有领取的条目均已交回执');
});

/**
 * 场景：分析 loop 的调度提示词展示现行 Bug 界面演示要求，重复读取一致且不落批次账本。
 * 输入：【文件】已接受 Bug；【界面】开出分析 loop、领取进入运行态后打开提示词页签并刷新。
 * 预期：提示词页签显示现行 Bug 演示口径（涉及 UI 的 Bug 同样须提供界面展示、可另建 ui-demo.html），
 * 两次读取一致；批次提示词账本已随 REQ-20261201-012 取消（提示词不落盘，展示层实时归一）。
 * 单号：BUG-20260910-011、REQ-20261031-004。
 */
test('分析提示词在页面展示现行 Bug 演示要求且重复读取一致', async function test_分析提示词在页面展示现行_Bug_演示要求且重复读取一致(t) {
  // 输入：已接受 Bug 开轮并领取（进入运行态后提示词页签可见）
  const bug = i_item(29, { id: 'BUG-20261001-029', type: 'bug', status: 'accepted', title: '导出异常', description: '待补充' });
  const f = await f_start(t, [bug]);
  await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  await f.page.reload();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]').click();
  const shown = f.page.locator('#refinePrompt');
  // 预期 1：现行 Bug 演示口径完整
  await expect(shown, '分析提示词应含 Bug 界面演示要求').toContainText('涉及 UI 的 Bug');
  await expect(shown, '分析提示词应含同样须提供界面展示').toContainText('同样须提供界面展示');
  await expect(shown, '分析提示词应含 ui-demo.html 约定').toContainText('涉及 UI 的需求或 Bug 可另建约定的 ui-demo.html');
  // 输入：刷新后再读同一页签
  await f.page.reload();
  await f.page.locator('[data-task-pane="prompt"][data-task-scope="refine"]').click();
  // 预期 2：重复读取一致，且没有批次提示词账本可被回写
  await expect(shown, '再次读取应同样含界面展示要求').toContainText('同样须提供界面展示');
  assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/runtime/refine/batches`), false, 'loop 世界不应再有批次提示词账本目录');
});
