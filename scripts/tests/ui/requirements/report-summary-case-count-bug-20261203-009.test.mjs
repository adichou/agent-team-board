// BUG-20261203-009 回归：代码检视报告摘要「测试用例变更」行在文件计数之外同时显示本单登记用例
// 总数，并标明文件口径。真实页面黑盒：虚拟 Agent 执行真实 CLI 认领与上报（历史场景不认领），
// 开发改动在真实内存 Git 里提交，再从条目详情基本信息生成检视报告、读摘要区行文字。只在 Node
// 测试命令边界供应 TAP，不替换报告生成业务；不 Mock 自研业务，不预置报告内容。
// 口径依据（人工确认，批次 RFB-20261203-143）：
// - 基线可用：行 = 「测试用例变更 · 文件新增 N · 修改 M · 删除 K · 已登记用例共 T 条」；
// - 缺开发基线：文件计数段显示「缺少开发基线，无法统计」，登记用例总数照常；
// - 登记用例总数取不到（无 code-ref 登记，或旧报告无用例数据）时省略用例段，不用 0 冒充。
// REQ-20261211-008 修订：三个场景的夹具改为两笔测试触达（含修改），使「测试用例变更」不满足
// 该单的免检条件、文件计数口径仍可观测；配置行无记录的对照断言随免检规格翻转为「OK」。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_boardData, i_item, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_SUMMARY = '#reportSummary';
const f_TEST = 'scripts/tests/analysis.test.mjs';
const f_TEST_SOURCE = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("分析用例甲", function caseAlpha() { assert.equal(1, 1); });\ntest("分析用例乙", function caseBeta() { assert.equal(2, 2); });\n';

// 私有：基本信息摘要区里的「测试用例变更」行（按分类文字定位）。
function f_row(page) {
  return page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).filter({ hasText: '测试用例变更' });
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

// 私有：点基本信息的「代码检视」，等生成结束（按钮恢复可用）且摘要区出现报告行。
async function f_generateFromInfo(page) {
  const button = page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(f_row(page).first(), '生成后摘要区应显示测试用例变更行').toBeVisible({ timeout: 15_000 });
}

// 私有：装配看板与条目。historical=true 时为历史条目（无认领、无开发开始基线），改动以带单号的
// 一次提交入库；否则走真实认领 + 上报（建立开发基线），上报后再人工改测试文件并带单号提交。
// registered=false 时 test-cases.md 不带 code-ref-js 登记引用（登记用例总数取不到）。
async function f_board(t, { historical = false, registered = true, lane = 'developing' } = {}) {
  const refs = registered ? ['caseAlpha', 'caseBeta'].map(method => `\x60\x60\x60code-ref-js\n${JSON.stringify({ path: f_TEST, method })}\n\x60\x60\x60`).join('\n') : '# 测试用例（无登记引用）\n';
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
    // 历史条目：无开发基线，改动以两笔带单号的提交入库（先新增后人工复核修改）——两笔触达让
    // 「测试用例变更」不满足 REQ-20261211-008 的免检条件，文件计数口径仍可观测。
    fs.writeFileSync(`${i_PROJECT_ROOT}/production.mjs`, 'export const value = 2;\n');
    git.i_run(['add', f_TEST, 'production.mjs']);
    git.i_run(['commit', '-m', `test: 人工维护测试 ${a.id}`]);
    fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TEST}`, f_TEST_SOURCE.replace('assert.equal(1, 1)', 'assert.equal(3, 3)'));
    git.i_run(['add', f_TEST]);
    git.i_run(['commit', '-m', `test: 人工复核测试 ${a.id}`]);
  } else {
    // 正常条目：分析提交不带单号（不进关联提交），真实认领并上报建立开发基线，上报后人工两次
    // 修改并带单号提交——两笔触达让「测试用例变更」不满足 REQ-20261211-008 的免检条件，
    // 文件计数口径仍可观测。
    git.i_run(['add', '--', f_TEST]);
    git.i_run(['commit', '-m', 'test: 分析阶段用例入库']);
    const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
    await agent.call(['claim', a.id, '--by', 'test-case-count']);
    const worktree = (await agent.json(['show', a.id])).worktree;
    assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径');
    fs.writeFileSync(`${worktree.path}/production.mjs`, 'export const value = 2;\n');
    await agent.call(['report', a.id, '--summary', '测试行显示用例数', '--by', 'test-case-count']);
    fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TEST}`, f_TEST_SOURCE.replace('assert.equal(1, 1)', 'assert.equal(3, 3)'));
    git.i_run(['add', f_TEST]);
    git.i_run(['commit', '-m', `test: 人工维护测试 ${a.id}`]);
    fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TEST}`, f_TEST_SOURCE.replace('assert.equal(3, 3)', 'assert.equal(4, 4)'));
    git.i_run(['add', f_TEST]);
    git.i_run(['commit', '-m', `test: 人工复核测试 ${a.id}`]);
  }
  // 档位随分栏调整搬迁（REQ-20261215-003）：登记用例存在时收口验证在命令边界上不可执行
  //（合回挂起，条目保持开发中，看开发中档）；无登记引用时收口无需跑用例，合回落账成功、
  // 条目自动置为已合入（merged 档，由调用方按现场传入 lane）。
  await i_lane(f, lane);
  await i_openItem(f, a.id);
  await f_generateFromInfo(f.page);
  return { ...f, a };
}

/** 场景：开发基线可用时，「测试用例变更」行同时显示文件计数（标明文件口径）和登记用例总数。
 * 输入：【文件】分析登记 2 例（甲、乙），真实认领并上报后人工两次修改该测试文件并带单号提交
 *（两笔触达——REQ-20261211-008 免检口径下不满足免检条件，文件计数仍展示）；【界面】点基本
 * 信息的「代码检视」，读摘要区。
 * 预期：测试行为「测试用例变更 · 文件新增 0 · 修改 2 · 删除 0 · 已登记用例共 2 条」——文件口径
 * 标明、用例总数与「测试用例覆盖率」块的「用例总数」是同一个数字；对照的配置行无记录显示 OK
 *（REQ-20261211-008 修订，原「全 0 计数原模板」断言随规格翻转）。
 * 单号：BUG-20261203-009（EXPECT-01）；修订依据 REQ-20261211-008 SPEC-01/SPEC-02。 */
test('SC-01 基线可用时测试行显示文件数与登记用例总数', async function testTestsRowShowsFileAndCaseCounts(t) {
  const f = await f_board(t);
  const text = await f_row(f.page).innerText();
  assert.match(text, /^测试用例变更\s*·\s*文件新增 0 · 修改 2 · 删除 0\s*·\s*已登记用例共 2 条\s*详情$/, `测试行应标明文件口径并显示登记用例总数，实际：\n${text}`);
  // 用例总数与覆盖率块同源：下方「测试用例覆盖率」块的用例总数也是 2。
  const runs = await f.page.locator(`${f_SUMMARY} [data-summary-block="runs"]`).innerText();
  assert.match(runs, /用例总数 2/, `覆盖率块的用例总数应为 2，与行上的登记用例总数同源，实际：\n${runs}`);
  // 对照：配置行无任何记录——REQ-20261211-008 起免检分类显示 OK，不再显示全 0 计数。
  const configText = await f.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).filter({ hasText: '配置变更' }).innerText();
  assert.match(configText, /^配置变更\s*·\s*OK\s*详情$/, `无记录的配置行应显示 OK，实际：\n${configText}`);
});

/** 场景：缺开发基线（历史条目）时，测试行不显示文件计数数字、改说明原因，登记用例总数照常。
 * 输入：【文件】分析登记 2 例；无认领无基线，改动以两笔带单号提交入库（先新增后复核修改——
 * REQ-20261211-008 免检口径下不满足免检条件）；【界面】点基本信息的「代码检视」。
 * 预期：测试行为「测试用例变更 · 文件新增 1 · 修改 1 · 删除 0 · 已登记用例共 2 条」——不拿 Git
 * 逐笔文件数冒充开发归属（不出现「缺少开发基线」口径），登记用例总数照常展示。
 * 单号：BUG-20261203-009（EXPECT-02，人工确认口径）；修订依据 REQ-20261211-008 SPEC-02。 */
test('SC-02 缺开发基线时测试行不显示文件计数并保留用例总数', async function testTestsRowMissingBaseline(t) {
  const f = await f_board(t, { historical: true });
  const text = await f_row(f.page).innerText();
  assert.match(text, /^测试用例变更\s*·\s*文件新增 1 · 修改 1 · 删除 0\s*·\s*已登记用例共 2 条\s*详情$/, `缺基线时测试行应保留文件计数与登记用例总数，实际：\n${text}`);
  assert.doesNotMatch(text, /缺少开发基线/, `缺基线时不得再用 Git 逐笔文件数冒充，实际：\n${text}`);
});

/** 场景：登记用例总数取不到时，测试行省略用例段、不用 0 冒充。
 * 输入：态一为无登记引用的新报告（基线可用，人工两次修改测试文件——两笔触达不满足
 * REQ-20261211-008 免检条件，文件计数仍展示）；态二为旧报告（落盘数据没有 testCases 字段的
 * 已受理条目，测试文件一新增一修改——避免免检判定替换计数）；【界面】分别打开详情看摘要区。
 * 预期：两态的测试行都只保留文件计数（标明文件口径），不出现任何形式的用例数；旧报告文件计数
 * 行为与现状一致。
 * 单号：BUG-20261203-009（EXPECT-03）；修订依据 REQ-20261211-008 SPEC-02。 */
test('SC-03 无登记用例总数时测试行省略用例段', async function testTestsRowOmitsCaseCountWithoutData(t) {
  // 态一：新报告、基线可用、无登记引用——只保留文件计数。（无登记引用时收口验证无需跑用例，
  // 合回落账成功、条目自动置为已合入——REQ-20261215-003——打开已合入档。）
  const f = await f_board(t, { registered: false, lane: 'merged' });
  const text = await f_row(f.page).innerText();
  assert.match(text, /^测试用例变更\s*·\s*文件新增 0 · 修改 2 · 删除 0\s*详情$/, `无登记总数时测试行应只保留文件计数，实际：\n${text}`);
  assert.doesNotMatch(text, /已登记用例共|用例总数/, `无登记总数时不得出示任何形式的用例数，实际：\n${text}`);

  // 态二：旧报告（无 testBaseline / testCases 字段）——同样省略用例段，文件计数与现状一致
  //（测试文件一新增一修改，不满足 REQ-20261211-008 免检条件，计数保留）。
  const legacyPayload = {
    itemId: f.a.id, commits: 1, excluded: 0,
    config: [{ path: 'scripts/demo.mjs', status: 'A', added: ['export const first = 1;'], changed: [], removed: [] }],
    tests: [
      { path: f_TEST, status: 'A', added: [], removed: [], modified: [], unknown: false },
      { path: 'scripts/tests/legacy-extra.test.mjs', status: 'M', added: [], removed: [], modified: [], unknown: false },
    ],
    api: [], unreadable: [],
  };
  const staleChanges = ['# 代码检视报告', '', '\x60\x60\x60dev-changes-json', JSON.stringify(legacyPayload), '\x60\x60\x60', ''].join('\n');
  const legacyItem = i_item(2, { status: 'accepted', docs: { 'dev-changes.md': staleChanges } });
  const f2 = await i_openReqBoard(t, i_boardData({ items: [legacyItem], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/scripts/demo.mjs`, 'export const first = 1;\n');
  } }));
  await i_lane(f2, 'accepted');
  await i_openItem(f2, legacyItem.id);
  const legacyRow = f2.page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).filter({ hasText: '测试用例变更' });
  await expect(legacyRow, '旧报告摘要区应照常显示测试用例变更行').toBeVisible({ timeout: 15_000 });
  const legacyText = await legacyRow.innerText();
  assert.match(legacyText, /^测试用例变更\s*·\s*文件新增 1 · 修改 1 · 删除 0\s*详情$/, `旧报告测试行应保留文件计数并标明文件口径，实际：\n${legacyText}`);
  assert.doesNotMatch(legacyText, /已登记用例共|用例总数/, `旧报告无用例数据时不得出示用例数，实际：\n${legacyText}`);
});
