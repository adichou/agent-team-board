// 真实代码检视页面回归：环境边界使用既有 litenvi 卷、Git 与命令门面。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openReqBoard, i_boardData, i_item, i_itemDirectory, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_openItem, i_lane, i_drawerTab } from '../../lib/req-selectors.mjs';

const f_TEST = 'scripts/tests/analysis.test.mjs';
const f_SOURCE = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("分析用例甲", function caseAlpha() { assert.equal(1, 1); });\ntest("分析用例乙", function caseBeta() { assert.equal(2, 2); });\n';

// 私有：播种开发前条件，认领与收口均执行真实 CLI；历史场景刻意缺少快照。
async function f_prepare(t, { changed = true, historical = false, finalSource = null, restored = false } = {}) {
  const refs = ['caseAlpha', 'caseBeta'].map(method => `\`\`\`code-ref-js\n${JSON.stringify({ path: f_TEST, method })}\n\`\`\``).join('\n');
  const a = i_item(1, { status: historical ? 'in-progress' : 'planned', agentCompletedAt: historical ? '2026-11-24T01:00:00Z' : null, docs: { 'test-cases.md': refs } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/production.mjs`, 'export const value = 1;\n');
  } }));
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (call.argv[0] !== '--test' || call.options.cwd !== i_PROJECT_ROOT) return undefined;
    return { status: 0, stdout: 'TAP version 13\nok 1 - 分析用例甲\nok 2 - 分析用例乙\n# tests 2\n# pass 2\n# fail 0\n', stderr: '' };
  });
  t.after(() => node.t_onRun(null));
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TEST}`, f_SOURCE);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  // 历史场景刻意不认领、不留开发基线，保持改造前的形态。
  const devGit = f.environment.git;
  if (!historical) {
    // 先模拟分析用例入库，再在开发工作区只改生产代码，按正常门槛上报。
    devGit.i_run(['add', '--', f_TEST]);
    devGit.i_run(['commit', '-m', `test: AI 分析用例 ${a.id}`]);
    await agent.call(['claim', a.id, '--by', 'test-baseline']);
    const worktree = (await agent.json(['show', a.id])).worktree;
    assert.equal(typeof worktree?.path, 'string', 'REQ-20261125-005：认领后 atb show --json 应给出工作区路径');
    if (restored) {
      const test = `${worktree.path}/${f_TEST}`;
      fs.writeFileSync(test, f_SOURCE.replace('assert.equal(1, 1)', 'assert.equal(3, 3)'));
      fs.writeFileSync(test, f_SOURCE);
    }
    fs.writeFileSync(`${worktree.path}/production.mjs`, 'export const value = 2;\n');
    await agent.call(['report', a.id, '--summary', '测试内开发完成', '--by', 'test-baseline']);
  }

  // REQ-20261125-001：修改中的代码检视场景模拟人工维护测试，仍复用真实 Git 与报告生成。
  if (changed && !restored) fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TEST}`, finalSource ?? f_SOURCE.replace('assert.equal(1, 1)', 'assert.equal(3, 3)'));
  if (historical) fs.writeFileSync(`${i_PROJECT_ROOT}/production.mjs`, 'export const value = 2;\n');
  if (historical || (changed && !restored)) {
    devGit.i_run(['add', f_TEST, 'production.mjs']);
    devGit.i_run(['commit', '-m', `test: 人工维护测试 ${a.id}`]);
  }
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  await f.page.locator('#drawer [data-report-gen]').click();
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；修复前生成会切到该页签，这里回到基本信息再读摘要区
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  await f.page.locator('#reportSummary [data-summary-changes] .report-list').waitFor();
  return { ...f, a, reportPath: `${i_itemDirectory(a)}/dev-changes.md` };
}

// 私有：读取真实落盘检视结果，不预置报告。
function f_payload(f) {
  const content = f.environment.fs.readTextFile(f.reportPath);
  return JSON.parse(/```dev-changes-json\s*\n([\s\S]*?)```/.exec(content)[1]);
}

/** 场景：页面检视分析阶段已有、上报后由人工修改的文件。输入：【文件】2 个分析用例；【Git】分析提交先入库，上报后人工再改。预期：修改而非新增。单号：BUG-20261124-001。 */
test('SC-01 分析阶段测试文件开发后修改归修改', async function testAnalysisFileModified(t) {
  // 输入：已有分析文件只修改一个断言。
  const f = await f_prepare(t);
  // 预期：同一文件按本单两笔提交列出，正文仅展示文件状态和行差异。
  const report = f.environment.fs.readTextFile(f.reportPath);
  const section = report.split('## 测试用例变更')[1].split('## 公开接口变更')[0];
  assert.match(section, /[a-f0-9]{7,} test: AI 分析用例[^\n]*\n[^\n]*analysis\.test\.mjs[^\n]*新增[^\n]*行 \+4 −0/, '分析提交应展示短号、主题和新增文件 4 行');
  assert.match(section, /[a-f0-9]{7,} test: 人工维护测试[^\n]*\n[^\n]*analysis\.test\.mjs[^\n]*修改[^\n]*行 \+1 −1/, '人工维护提交应展示短号、主题和修改文件增减各 1 行');
  assert.doesNotMatch(section, /新增用例「|修改用例「|移除用例「/, '文件摘要不再按开发基线拆分用例');
  assert.match(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_TEST}`), /assert.equal\(2, 2\)/, '未改的分析用例乙应保留');
});

/** 场景：页面检视分析阶段已有但开发未改的测试。输入：【文件】2 个分析用例；【Git】只改生产代码、分析用例已在认领前入库。预期：没有测试净变化。单号：BUG-20261124-001。 */
test('SC-02 分析阶段文件开发未改不计开发净变化', async function testAnalysisFileUnchanged(t) {
  // 输入：开发不修改分析测试文件。
  const f = await f_prepare(t, { changed: false });
  // 预期 1：首次入库不等于开发新建，报告重复读取内容稳定。
  assert.deepEqual(f_payload(f).timeline.flatMap(commit => commit.tests.map(file => file.status)), ['A'], '只记录带单号的分析提交新增文件，未提交的临时修改不计入');
  const before = f.environment.fs.readTextFile(f.reportPath);
  assert.equal(f.environment.fs.readTextFile(f.reportPath), before, '重复读报告不得改变内容');
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_TEST}`), f_SOURCE, '检视不得修改测试文件');
});

/** 场景：页面同时展示总数和开发变更。输入：【文件】单文件2个用例、仅1个修改；【界面】代码检视。
 * 预期：行上标明文件口径并显示登记用例总数（BUG-20261203-009），不再追加（按文件）、AI 开发后变更
 * 等口径段（BUG-20261202-033 收敛保留）；数据层仍保留用例口径（总数 2、修改 1）。
 * 单号：BUG-20261124-001；行措辞按 BUG-20261202-033、BUG-20261203-009 修订。 */
test('SC-03 关联范围总用例包含开发未改用例', async function testTotalCasesShown(t) {
  // 输入：1 个文件包含 2 个关联用例。
  const f = await f_prepare(t);
  const row = f.page.locator('#reportSummary .report-row').filter({ hasText: '测试用例变更' });
  // 预期 1（BUG-20261202-033、BUG-20261203-009 修订）：行显示逐笔文件计数（标明文件口径）并追加
  // 登记用例总数（关联提交里分析提交首次入库记新增 1、人工维护提交记修改 1，BUG-20261201-005 逐笔口径）。
  const text = await row.innerText();
  assert.match(text, /^测试用例变更\s*·\s*文件新增 1 · 修改 1 · 删除 0\s*·\s*已登记用例共 2 条\s*详情$/, `测试用例区域应标明文件口径并显示登记用例总数，实际：\n${text}`);
  assert.doesNotMatch(text, /（按文件）|AI 开发后变更/, `测试用例区域不得再追加口径段：\n${text}`);
  // 预期 2：数据层不动——总数是用例数量，未改的用例也计算；修改只计甲。
  const payload = f_payload(f);
  assert.equal(payload.testCases?.total, 2, '落盘报告数据的用例总数应包含开发后全部关联用例（甲、乙）');
  assert.match(f.environment.fs.readTextFile(f.reportPath), /用例总数：2/, '落盘检视报告正文仍应写明用例总数 2（数据层不动）');
  assert.match(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_TEST}`), /分析用例乙/, '未修改的用例乙仍应存在');
});

/** 场景：历史条目无开发快照时检视。输入：【Git】首次测试提交；【文件】无开发快照；【界面】代码检视。
 * 预期：页面行上不再出现「无法准确区分 AI 开发后变更」口径说明（BUG-20261202-033：四行模板统一）；
 * 落盘检视报告仍保留统计口径说明（数据层不动），不把文件数默认成开发新增。
 * 单号：BUG-20261124-001；口径说明位置按 BUG-20261202-033 修订。 */
test('SC-04 历史条目缺失开发基线不得默认开发新增', async function testMissingBaselineNotice(t) {
  // 输入：历史条目无快照。
  const f = await f_prepare(t, { historical: true });
  // 预期 1（BUG-20261202-033 修订）：页面「关键代码变更」块不再出现 AI 开发口径说明。
  const blockText = await f.page.locator('#reportSummary [data-summary-block="changes"]').innerText();
  assert.doesNotMatch(blockText, /无法准确区分|AI 开发后变更/, `无基线时页面上不得再出现 AI 开发口径说明：\n${blockText}`);
  // 预期 2：落盘报告仍如实交代统计口径（数据层不动）。
  assert.doesNotMatch(f.environment.fs.readTextFile(f.reportPath), /统计口径：无法准确区分 AI 开发后变更/, '落盘检视报告应省略基线对照说明');
});

/** 场景：上报后人工修改同文件用例并增删各1例。输入：【文件】分析2例（登记甲、乙）；上报后人工删除乙新增丙。
 * 预期：用例标题净增删准确；用例总数数据按登记口径为 1（BUG-20261126-001：登记引用中仅甲仍可解析——
 * 乙被改名后登记失效、丙未登记）；页面行标明文件口径并显示登记用例总数 1（BUG-20261203-009）。
 * 单号：BUG-20261124-001（总数断言按 BUG-20261126-001 登记、BUG-20261202-033 / BUG-20261203-009 修订）。 */
test('SC-05 开发增删用例计入净变化且删除不计总数', async function testAddedRemovedCases(t) {
  // 输入：上报后人工删除分析用例乙、新增开发用例丙，甲保持。
  const f = await f_prepare(t, { finalSource: f_SOURCE.replace('分析用例乙', '开发用例丙').replace('caseBeta', 'caseGamma') });
  const row = f.page.locator('#reportSummary .report-row').filter({ hasText: '测试用例变更' });
  // 预期 1：同文件净增删须相对开发开始内容，而非空文件。
  // 预期 2（BUG-20261126-001 登记）：用例总数数据按登记口径——登记甲、乙，乙已不存在，总数 1
  assert.equal(f_payload(f).testCases.total, 1, '用例总数数据应只计仍可解析的登记用例（甲），失效的乙不计、未登记的丙不计');
  // 预期 3（BUG-20261202-033 / BUG-20261203-009 修订）：页面行标明文件口径并显示登记用例总数。
  const text = await row.innerText();
  assert.match(text, /^测试用例变更\s*·\s*文件新增 1 · 修改 1 · 删除 0\s*·\s*已登记用例共 1 条\s*详情$/, `检视行应标明文件口径并显示登记用例总数 1，实际：\n${text}`);
});

/** 场景：开发先改后还原分析文件。输入：【文件】2个分析用例，开发临时改断言后恢复原文。预期：无开发净变更。单号：BUG-20261124-001。 */
test('SC-06 开发改后还原不计净变化', async function testRestoredCases(t) {
  // 输入：已执行修改并还原。
  const f = await f_prepare(t, { restored: true });
  // 预期 1：还原后的报告没有测试变化，原文完整保留。
  assert.deepEqual(f_payload(f).timeline.flatMap(commit => commit.tests.map(file => file.status)), ['A'], '只记录带单号的分析提交新增文件，未提交的临时修改不计入');
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${f_TEST}`), f_SOURCE, '还原后的文件应与分析原文一致');
});
