// BUG-20261202-033 回归：代码检视报告摘要区去掉重复的「代码检视」按钮；「测试用例变更」行描述
// 与其他三行同模板（不再追加（按文件）、用例总数、AI 开发后变更等口径段）；「测试用例变更」详情
// 弹层顶部不再显示 AI 开发口径说明。测试行的行上措辞已被 BUG-20261203-009 修订（标明文件口径并
// 显示登记用例总数；缺基线时改说明原因），SC-02 / SC-03 按新措辞断言，其余口径段收敛照旧。
// REQ-20261211-008 修订：夹具改为两笔测试触达（含修改）使「测试用例变更」不满足免检条件、文件
// 计数仍可观测；配置行无记录的对照断言随免检规格翻转为「OK」。
// 真实页面黑盒：虚拟 Agent 执行真实 CLI 认领与上报，开发改动
// 在真实内存 Git 里提交，再从条目详情基本信息点「代码检视」；只在 Node 测试命令边界供应 TAP，不替换
// 报告生成业务。落盘报告（dev-changes.md）保留完整口径说明（数据层不动），本单只收敛界面展示。
// 入口口径（BUG-20261202-005 已合入 dev）：「代码检视」页签已取消，生成后停留在基本信息、摘要区
// 就地重读；所以本文件的读取位置统一是基本信息里的摘要区 #reportSummary，不再等页签激活。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_SUMMARY = '#reportSummary';
const f_TEST = 'scripts/tests/analysis.test.mjs';
const f_TEST_SOURCE = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("分析用例甲", function caseAlpha() { assert.equal(1, 1); });\ntest("分析用例乙", function caseBeta() { assert.equal(2, 2); });\n';
const f_SOURCE = '// 上下文起点\nexport const first = 1;\nexport const second = 2;\n';

// 私有：行描述统一模板——四行摘要（配置 / 测试用例 / 公开接口 / 需求说明文档）都只应有
// 「分类 · 新增 N · 修改 M · 删除 K」一种形态，测试行不再有其他三行没有的口径段。
function f_assertUniformRow(text, label, counts, message) {
  assert.match(text, new RegExp(`${label}\\s*·\\s*${counts}`), message);
  assert.doesNotMatch(text, /（按文件）|用例总数|AI 开发后变更|无法准确区分/, `${message}——且不得再追加剧本行独有的口径段：\n${text}`);
}

// 私有：基本信息摘要区里的摘要行（按分类文字定位）。
function f_row(page, category) {
  return page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).filter({ hasText: category });
}

// 私有：只在 Node 测试命令边界供应两例全绿的 TAP（用例执行与覆盖率两次调用都走这里），不替换报告生成业务。
function f_stubTestCommand(t) {
  const node = mgr.command('node');
  node.t_onRun((call) => {
    if (call.argv[0] !== '--test' || call.options.cwd !== i_PROJECT_ROOT) return undefined;
    return { status: 0, stdout: 'TAP version 13\nok 1 - 分析用例甲\nok 2 - 分析用例乙\n# tests 2\n# pass 2\n# fail 0\n', stderr: '' };
  });
  t.after(() => node.t_onRun(null));
}

// 私有：点基本信息的「代码检视」，等生成结束（按钮恢复可用）且摘要区出现报告行后返回按钮定位器。
async function f_generateFromInfo(page) {
  const button = page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).first(), '生成后摘要区应显示报告行').toBeVisible({ timeout: 15_000 });
  return button;
}

// 私有：从摘要行打开详情弹层并等待左栏就绪，返回弹层定位器。
async function f_openTips(page, category) {
  await f_row(page, category).locator('[data-summary-tips]').click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('.case-tips-split-left').waitFor();
  return dialog;
}

// 私有：装配看板与条目。historical=true 时为历史条目（无认领、无开发开始基线），改动以带单号的
// 一次提交入库；否则走真实认领 + 上报（建立开发基线），上报后再人工改测试文件并带单号提交。
async function f_board(t, { historical = false } = {}) {
  const refs = ['caseAlpha', 'caseBeta'].map(method => `\x60\x60\x60code-ref-js\n${JSON.stringify({ path: f_TEST, method })}\n\x60\x60\x60`).join('\n');
  const a = i_item(1, { status: historical ? 'in-progress' : 'planned', agentCompletedAt: historical ? '2026-12-01T00:00:00.000Z' : null, docs: { 'test-cases.md': refs } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/production.mjs`, 'export const value = 1;\n');
  } }));
  f_stubTestCommand(t);
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TEST}`, f_TEST_SOURCE);
  const git = f.environment.git;
  if (historical) {
    // 历史条目：无开发基线，改动以两笔带单号的提交入库（先新增后复核修改）——两笔触达让
    // 「测试用例变更」不满足 REQ-20261211-008 的免检条件，文件计数口径仍可观测。
    fs.writeFileSync(`${i_PROJECT_ROOT}/production.mjs`, 'export const value = 2;\n');
    git.i_run(['add', f_TEST, 'production.mjs']);
    git.i_run(['commit', '-m', `test: 人工维护测试 ${a.id}`]);
    fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TEST}`, f_TEST_SOURCE.replace('assert.equal(1, 1)', 'assert.equal(3, 3)'));
    git.i_run(['add', f_TEST]);
    git.i_run(['commit', '-m', `test: 人工复核测试 ${a.id}`]);
  } else {
    // 正常条目：分析提交不带单号（不进关联提交），真实认领并上报建立开发基线，上报后人工两次
    // 修改并带单号提交（两笔触达——REQ-20261211-008 免检口径下文件计数仍展示）。
    git.i_run(['add', '--', f_TEST]);
    git.i_run(['commit', '-m', 'test: 分析阶段用例入库']);
    const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
    await agent.call(['claim', a.id, '--by', 'test-summary-copy']);
    const worktree = (await agent.json(['show', a.id])).worktree;
    assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径');
    fs.writeFileSync(`${worktree.path}/production.mjs`, 'export const value = 2;\n');
    await agent.call(['report', a.id, '--summary', '测试摘要描述统一', '--by', 'test-summary-copy']);
    fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TEST}`, f_TEST_SOURCE.replace('assert.equal(1, 1)', 'assert.equal(3, 3)'));
    git.i_run(['add', f_TEST]);
    git.i_run(['commit', '-m', `test: 人工维护测试 ${a.id}`]);
    fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TEST}`, f_TEST_SOURCE.replace('assert.equal(3, 3)', 'assert.equal(4, 4)'));
    git.i_run(['add', f_TEST]);
    git.i_run(['commit', '-m', `test: 人工复核测试 ${a.id}`]);
  }
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  await f_generateFromInfo(f.page);
  return { ...f, a, reportPath: `${i_itemDirectory(a)}/dev-changes.md` };
}

/** 场景：摘要区不再重复提供「代码检视」按钮——待测试条目生成前后、已受理条目带旧报告三种状态都检查。
 * 输入：【条目甲】待测试、尚无检视报告，从基本信息点「代码检视」生成；【条目乙】已受理、带一份已生成的检视报告；【界面】打开两条目详情。
 * 预期：生成后仍停在基本信息，摘要区显示报告但没有生成按钮（生成入口只有基本信息一处）；生成前摘要区
 * 整块不显示（BUG-20261202-005 既有口径，本单不改变）；已受理条目摘要区照常显示报告、同样没有按钮。
 * 单号：BUG-20261202-033（EXPECT-01）。 */
test('SC-01 摘要区不再重复提供代码检视按钮', async function testSummaryGenButtonRemoved(t) {
  // 态一：待测试条目、未生成报告——生成前摘要区不显示，基本信息按钮在。
  const refs = ['caseAlpha'].map(method => (`\x60\x60\x60code-ref-js\n${JSON.stringify({ path: f_TEST, method })}\n\x60\x60\x60`)).join('\n');
  const pendingItem = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z', docs: { 'test-cases.md': refs } });
  const f = await i_openReqBoard(t, i_boardData({ items: [pendingItem], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/${f_TEST}`, f_TEST_SOURCE);
    volume.writeFileSync(`${i_PROJECT_ROOT}/scripts/demo.mjs`, f_SOURCE);
  } }));
  f_stubTestCommand(t);
  await i_lane(f, 'confirming');
  await i_openItem(f, pendingItem.id);
  const infoButton = f.page.locator('#drawer [data-report-gen]');
  await expect(infoButton, '待测试条目基本信息应保留「代码检视」按钮').toBeVisible();
  assert.equal(await f.page.locator('#reportSummary').isHidden(), true, '基线：未生成报告时摘要区整块不显示（BUG-20261202-005 既有口径）');
  assert.equal(await f.environment.fs.exists(`${i_itemDirectory(pendingItem)}/dev-changes.md`), false, '基线：操作前尚无检视报告');

  // 态二：从基本信息生成后——留在基本信息，摘要区显示报告，且摘要区内没有生成按钮。
  const button = await f_generateFromInfo(f.page);
  assert.equal(await f.page.locator(`${f_SUMMARY} [data-summary-gen]`).count(), 0, '摘要区不得再重复提供「代码检视」按钮（生成后）');
  assert.equal(await f.page.locator('#drawer [data-summary-gen]').count(), 0, '整个详情里不得再有摘要区生成按钮');
  assert.equal(await f.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).count() > 0, true, '去掉按钮后摘要区仍应显示报告行');
  assert.equal(await infoButton.count(), 1, '生成入口只保留基本信息一处');
  assert.match(await button.innerText(), /代码检视/, '生成结束后基本信息按钮应恢复为「代码检视」');
  assert.equal(await f.page.locator('#drawer [data-tab="coverage"]').count(), 0, '「代码检视」页签已取消（BUG-20261202-005 既有口径），不得回到跳页签');
  assert.match(await f.page.locator('#drawer [data-tab="info"]').getAttribute('class'), /active/, '生成后应停留在基本信息');
  assert.equal(await f.environment.fs.exists(`${i_itemDirectory(pendingItem)}/dev-changes.md`), true, '生成后检视报告应真实落盘');

  // 态三：已受理条目、已生成报告——摘要区照常显示内容，也无按钮；非待测试条目基本信息无生成按钮。
  const stalePayload = {
    itemId: pendingItem.id, commits: 1, excluded: 0,
    config: [{ path: 'scripts/demo.mjs', status: 'A', added: ['export const first = 1;'], changed: [], removed: [] }],
    tests: [], api: [], unreadable: [],
  };
  const staleChanges = ['# 代码检视报告', '', '\x60\x60\x60dev-changes-json', JSON.stringify(stalePayload), '\x60\x60\x60', ''].join('\n');
  const acceptedItem = i_item(2, { status: 'accepted', docs: { 'dev-changes.md': staleChanges } });
  const f2 = await i_openReqBoard(t, i_boardData({ items: [acceptedItem], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/scripts/demo.mjs`, f_SOURCE);
  } }));
  await i_lane(f2, 'accepted');
  await i_openItem(f2, acceptedItem.id);
  await expect(f2.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).first(), '摘要区应照常显示已生成报告').toBeVisible({ timeout: 15_000 });
  assert.equal(await f2.page.locator(`${f_SUMMARY} [data-summary-gen]`).count(), 0, '摘要区不得再重复提供「代码检视」按钮（已生成态）');
  assert.equal(await f2.page.locator('#drawer [data-report-gen]').count(), 0, '非待测试条目基本信息不出现生成按钮（沿用既有条件）');
});

/** 场景：开发基线可用时，「测试用例变更」行标明文件口径并显示登记用例总数（BUG-20261203-009 修订）。
 * 输入：【文件】分析 2 例登记（甲、乙）；真实认领并上报后人工两次修改甲所在测试文件并带单号
 * 提交（两笔触达——REQ-20261211-008 免检口径下文件计数仍展示）；【界面】点基本信息的「代码
 * 检视」，留在基本信息看摘要区。
 * 预期：测试行为「测试用例变更 · 文件新增 0 · 修改 2 · 删除 0 · 已登记用例共 2 条」——文件口径
 * 标明、登记用例总数与覆盖率块同源，不再追加（按文件）、AI 开发后变更等口径段；对照的配置行
 * 无记录显示 OK（REQ-20261211-008 SPEC-01 修订，原「全 0 计数同模板」断言随规格翻转）；落盘
 * 报告仍保留用例口径数据（数据层不动）。
 * 单号：BUG-20261202-033（EXPECT-02）；行措辞按 BUG-20261203-009（EXPECT-01，人工确认）修订，
 * 配置行对照按 REQ-20261211-008 修订。 */
test('SC-02 测试行描述与其他三行同模板', async function testTestsRowTemplateUniform(t) {
  const f = await f_board(t);
  const testsText = await f_row(f.page, '测试用例变更').innerText();
  assert.match(testsText, /^测试用例变更\s*·\s*文件新增 0 · 修改 2 · 删除 0\s*·\s*已登记用例共 2 条\s*详情$/, `测试行应标明文件口径并显示登记用例总数（BUG-20261203-009），实际：\n${testsText}`);
  assert.doesNotMatch(testsText, /（按文件）|AI 开发后变更|无法准确区分/, `测试行不得再追加 033 已收敛的口径段：\n${testsText}`);
  // 对照：配置行无任何记录——REQ-20261211-008 起免检分类显示 OK；OK 行不带任何口径段。
  f_assertUniformRow(await f_row(f.page, '配置变更').innerText(), '配置变更', 'OK', '无记录的配置行应显示 OK 且不带口径段（REQ-20261211-008 修订）');
  // 数据层不动：落盘报告与界面数据围栏仍保留用例口径数据（用例总数按登记口径为 2）。
  const content = f.environment.fs.readTextFile(f.reportPath);
  const payload = JSON.parse(/```dev-changes-json\s*\n([\s\S]*?)```/.exec(content)[1]);
  assert.equal(payload.testCases?.total, 2, '落盘报告的用例总数数据应按登记口径保留 2（数据层不动）');
  assert.match(content, /用例总数：2/, '落盘报告仍应写明用例总数（数据层不动）');
});

/** 场景：历史条目缺失开发基线时，「测试用例变更」行不显示文件计数数字、说明原因，登记用例总数照常
 * （BUG-20261203-009 修订：缺基线时不再拿 Git 逐笔文件数冒充）。
 * 输入：【文件】分析 2 例登记；无认领无基线，改动以两笔带单号提交入库（先新增后复核修改——
 * REQ-20261211-008 免检口径下不满足免检条件）；【界面】点基本信息的「代码检视」。
 * 预期：测试行为「测试用例变更 · 文件新增 1 · 修改 1 · 删除 0 · 已登记用例共 2 条」；行上不再出现
 * 无法准确区分、AI 开发后变更说明；落盘报告仍保留统计口径说明（数据层不动）。
 * 单号：BUG-20261202-033（EXPECT-02）；行措辞按 BUG-20261203-009（EXPECT-02，人工确认）修订，
 * 夹具按 REQ-20261211-008 修订。 */
test('SC-03 历史条目测试行不再出现无法准确区分说明', async function testTestsRowHistoricalNoAiScope(t) {
  const f = await f_board(t, { historical: true });
  const testsText = await f_row(f.page, '测试用例变更').innerText();
  assert.match(testsText, /^测试用例变更\s*·\s*文件新增 1 · 修改 1 · 删除 0\s*·\s*已登记用例共 2 条\s*详情$/, `历史条目测试行应保留文件计数与登记用例总数（BUG-20261203-009），实际：\n${testsText}`);
  assert.doesNotMatch(testsText, /缺少开发基线|AI 开发后变更|无法准确区分/, `历史条目测试行不得再显示缺基线口径或 033 已收敛的口径段：\n${testsText}`);
  // 数据层不动：落盘报告仍如实交代统计口径。
  assert.doesNotMatch(f.environment.fs.readTextFile(f.reportPath), /统计口径：无法准确区分 AI 开发后变更/, '落盘报告不再记录基线口径说明');
});

/** 场景：历史条目缺失开发基线时，「测试用例变更」详情弹层顶部不再显示 AI 开发口径说明。
 * 输入：同历史条目夹具；【界面】点基本信息的「代码检视」，在摘要区打开测试行「详情」。
 * 预期：弹层照常展示逐笔变更内容（左栏有提交与文件，右栏有代码差异）；弹层顶部不再出现「无法准确区分」
 * 「AI 开发后变更」口径说明。
 * 单号：BUG-20261202-033（EXPECT-03）。 */
test('SC-04 测试详情弹层顶部不再显示 AI 开发口径说明', async function testTipsTopNoticeNoAiScope(t) {
  const f = await f_board(t, { historical: true });
  const dialog = await f_openTips(f.page, '测试用例变更');
  const dialogText = await dialog.innerText();
  assert.doesNotMatch(dialogText, /无法准确区分|AI 开发后变更/, `详情弹层顶部不得再显示 AI 开发口径说明：\n${dialogText}`);
  assert.equal(await dialog.locator('.case-tips-split-left [data-split-file]').count() > 0, true, '弹层左栏应照常列出逐笔变更文件（内容不受影响）');
  // 右栏只列「测试用例变更」分类下的文件：默认选中第一笔有文件的提交，其测试文件差异含「分析用例甲」
  //（夹具两笔测试触达为 REQ-20261211-008 免检口径修订；production.mjs 属生产代码，不在此栏）。
  const rightText = await dialog.locator('.case-tips-split-right').innerText();
  assert.match(rightText, /分析用例甲/, '弹层右栏应照常显示这一笔里测试文件的代码差异（内容不受影响）');
  assert.doesNotMatch(rightText, /export const value = 2;/, '右栏不应混入其它分类文件的差异');
});
