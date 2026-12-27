// REQ-20261211-008 红灯用例：代码检视报告摘要的逐项 OK 显示与用例执行情况状态行。
// 真实页面黑盒：内存 Git 关联提交 + 真实「代码检视」生成管线（服务端逐笔分析 + 留痕提交），
// 只在 Node 测试命令边界供应原始 TAP，不替换报告生成、解析或页面逻辑；决定性断言读摘要区
// 行文字与覆盖率块状态行文字。逐项 OK（SPEC-01/02/03）与执行情况状态行（SPEC-04/05）是
// 本单尚未实现的新行为，登记用例当前红灯是预期；文件末尾两个护栏用例（免检条件不满足时
// 维持计数）当前已绿，按护栏口径不登记进条目用例文档。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_boardData, i_item, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_SUMMARY = '#reportSummary';
const f_REG_TEST = 'scripts/tests/reg.test.mjs';
const f_ANALYSIS_TEST = 'scripts/tests/analysis.test.mjs';
const f_ANALYSIS_SOURCE = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\ntest("分析用例甲", function caseAlpha() { assert.equal(1, 1); });\ntest("分析用例乙", function caseBeta() { assert.equal(2, 2); });\n';

// 私有：登记引用块（code-ref-js 围栏 JSON，与条目用例文档同一形态）。
function f_refsDoc(pairs) {
  return pairs.map(({ path, method }) => `\x60\x60\x60code-ref-js\n${JSON.stringify({ path, method })}\n\x60\x60\x60`).join('\n');
}

// 私有：主仓写入文件并提交（主题含单号才进关联提交），返回提交结果。
function f_commit(f, subject, files) {
  for (const [file, contents] of Object.entries(files)) fs.writeFileSync(`${i_PROJECT_ROOT}/${file}`, contents);
  const git = f.environment.git;
  const stage = git.i_run(['add', '--', ...Object.keys(files)]);
  assert.equal(stage.status, 0, `暂存应成功：${stage.stderr}`);
  const committed = git.i_run(['commit', '-m', subject]);
  assert.equal(committed.status, 0, `提交应成功：${committed.stderr}`);
  return committed;
}

// 私有：摘要行定位（按分类文字过滤；行内文字含「详情」按钮文字）。
function f_row(page, category) {
  return page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).filter({ hasText: category });
}

// 私有：点基本信息「代码检视」，等生成结束（按钮恢复可用）且摘要区出现报告行。
async function f_generate(page) {
  const button = page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).first(), '生成后摘要区应显示报告行').toBeVisible({ timeout: 15_000 });
}

// 私有：只在 Node 测试命令边界供应覆盖率命令的原始输出（登记用例按标题对号 TAP 行），
// 不替换报告生成业务；两次调用（若有）都走这里。
function f_stubCoverage(t, stdout, status = 0) {
  const node = mgr.command('node');
  node.t_onRun((call) => {
    if (call.argv[0] !== '--test' || call.options.cwd !== i_PROJECT_ROOT) return undefined;
    return { status, stdout, stderr: '' };
  });
  t.after(() => node.t_onRun(null));
}

// 私有：覆盖率块顶部「用例执行情况」状态行定位器（独立段落，以固定前缀开头）。
function f_execLine(page) {
  return page.locator(`${f_SUMMARY} [data-summary-block="runs"] p`).filter({ hasText: '用例执行情况' });
}

/**
 * 场景：配置与公开接口都没有任何记录、测试只有一笔合入提交时，三行摘要逐项显示 OK。
 * 输入：【文件】历史条目无登记用例；唯一关联提交只新增一个测试文件（配置 / 接口 / 文档均无触达）；
 * 【界面】点基本信息的「代码检视」，读摘要区各行。
 * 预期：配置行「配置变更 · OK」、测试行「测试用例变更 · OK」（一次合入记录）、公开接口行
 * 「公开接口变更 · OK」；需求说明文档变更行维持「无变更」不显示 OK；OK 行详情入口保留，
 * 空配置分类点开详情仍是「本分类无变更」。
 * 单号：REQ-20261211-008（SPEC-01 / SPEC-02 条件① / SPEC-03 / SPEC-06）。
 */
test('SC-01 免检分类显示 OK 且文档行与详情入口维持现状', async function testSummaryShowsOkWhenNothingToReview(t) {
  // 输入：历史条目 + 一笔只新增测试文件的关联提交；无登记用例（覆盖率生成被既有规则拒绝，不影响变更报告）。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  f_commit(f, `test: 新增分析用例 ${a.id}`, { 'scripts/tests/only.test.mjs': 'import { test } from "node:test";\ntest("唯一用例", function onlyCase() {});\n' });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期 1（SPEC-01）：配置变更行无记录 → 计数段显示 OK
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /^配置变更\s*·\s*OK\s*详情$/, `无记录的配置行应显示 OK，实际：\n${configText}`);
  assert.doesNotMatch(configText, /新增 0/, `无记录的配置行不得再显示全 0 计数，实际：\n${configText}`);

  // 预期 2（SPEC-02 条件①）：测试行只有一笔合入记录 → OK
  const testsText = await f_row(f.page, '测试用例变更').innerText();
  assert.match(testsText, /^测试用例变更\s*·\s*OK\s*详情$/, `一笔合入的测试行应显示 OK，实际：\n${testsText}`);

  // 预期 3（SPEC-03）：公开接口行无记录 → OK
  const apiText = await f_row(f.page, '公开接口变更').innerText();
  assert.match(apiText, /^公开接口变更\s*·\s*OK\s*详情$/, `无记录的公开接口行应显示 OK，实际：\n${apiText}`);

  // 预期 4（SPEC-06）：需求说明文档变更行不参与 OK 判定，维持「无变更」
  const docsText = await f_row(f.page, '需求说明文档变更').innerText();
  assert.match(docsText, /^需求说明文档变更\s*·\s*无变更\s*详情$/, `需求说明文档行应维持现状空态文案，实际：\n${docsText}`);
  assert.doesNotMatch(docsText, /OK/, `需求说明文档行不参与 OK 判定，实际：\n${docsText}`);

  // 预期 5（SPEC-06）：OK 行详情入口保留，空分类点开详情仍显示「本分类无变更」
  assert.equal(await f_row(f.page, '配置变更').locator('[data-summary-tips]').count(), 1, 'OK 行应保留「详情」入口');
  await f_row(f.page, '配置变更').locator('[data-summary-tips]').click();
  const dialog = f.page.getByRole('dialog');
  await dialog.locator('.case-tips-split-left').waitFor();
  assert.match(await dialog.innerText(), /本分类无变更/, '空配置分类的详情弹层应维持「本分类无变更」空态');
  await f.page.getByRole('dialog').getByRole('button', { name: '关闭' }).click();
  assert.equal(await f.page.locator('.case-tips-overlay').count(), 0, '关闭后弹层应移除');
});

/**
 * 场景：测试用例变更多笔提交但触达文件全部是新增时，测试行显示 OK 且保留登记用例段；
 * 配置与接口有记录的分类不显示 OK。
 * 输入：【文件】登记甲乙两例；两笔关联提交各新增一个测试文件（全新增），另一笔关联提交修改
 * eslint 配置；【界面】点基本信息的「代码检视」，读摘要区各行。
 * 预期：测试行「测试用例变更 · OK · 已登记用例共 2 条」（免检条件②满足、登记段保留）；配置行
 * 维持「新增 0 · 修改 1 · 删除 0」不显示 OK；公开接口行无记录显示 OK。
 * 单号：REQ-20261211-008（SPEC-02 条件② / SPEC-01 反向 / SPEC-03）。
 */
test('SC-02 测试行两笔全新增提交显示 OK 并保留登记用例段', async function testTestsRowOkWhenAllNewFilesAcrossCommits(t) {
  // 输入：登记两例 + 三笔关联提交（两笔全新增测试文件、一笔修改配置）。
  const refs = f_refsDoc([{ path: f_REG_TEST, method: 'caseAlpha' }, { path: f_REG_TEST, method: 'caseBeta' }]);
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z', docs: { 'test-cases.md': refs } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/eslint.config.mjs`, 'export default [];\n');
  } }));
  f_stubCoverage(t, 'TAP version 13\nok 1 - 分析用例甲\nok 2 - 分析用例乙\n# tests 2\n# pass 2\n# fail 0\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_REG_TEST}`, f_ANALYSIS_SOURCE);
  // eslint.config.mjs 已随播种基线提交（提交主题不含单号，不进关联提交）——这里只需两笔全新增
  // 测试提交与一笔带单号的配置修改提交。
  f_commit(f, `test: 新增登记用例 ${a.id}`, { [f_REG_TEST]: f_ANALYSIS_SOURCE });
  f_commit(f, `test: 追加全新增测试 ${a.id}`, { 'scripts/tests/extra.test.mjs': 'import { test } from "node:test";\ntest("追加用例", function extraCase() {});\n' });
  f_commit(f, `chore: 调整 lint 规则 ${a.id}`, { 'eslint.config.mjs': 'export default [{ rules: { eqeqeq: "error" } }];\n' });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期 1（SPEC-02 条件②）：两笔提交触达的测试文件都是新增 → 测试行 OK 且登记段保留
  const testsText = await f_row(f.page, '测试用例变更').innerText();
  assert.match(testsText, /^测试用例变更\s*·\s*OK\s*·\s*已登记用例共 2 条\s*详情$/, `全新增多笔提交的测试行应显示 OK 并保留登记用例段，实际：\n${testsText}`);
  assert.doesNotMatch(testsText, /文件新增/, `免检时测试行不得再显示文件计数，实际：\n${testsText}`);

  // 预期 2（SPEC-01 反向）：配置行有记录 → 维持计数、不显示 OK
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /^配置变更\s*·\s*新增 0 · 修改 1 · 删除 0\s*详情$/, `有记录的配置行应维持计数显示，实际：\n${configText}`);
  assert.doesNotMatch(configText, /OK/, `有记录的配置行不得显示 OK，实际：\n${configText}`);

  // 预期 3（SPEC-03）：公开接口行无记录 → OK
  const apiText = await f_row(f.page, '公开接口变更').innerText();
  assert.match(apiText, /^公开接口变更\s*·\s*OK\s*详情$/, `无记录的公开接口行应显示 OK，实际：\n${apiText}`);
});

/**
 * 场景：登记用例在覆盖率运行中全部通过时，覆盖率块顶部显示「用例执行情况 OK」。
 * 输入：【文件】登记甲乙两例且夹具文件就位；【命令】Node 测试命令边界返回两例全绿 TAP（退出码 0）；
 * 【界面】点基本信息的「代码检视」，读覆盖率块。
 * 预期：覆盖率块出现恰好一条以「用例执行情况」开头的状态行，文字为「用例执行情况：OK（通过 2）」。
 * 单号：REQ-20261211-008（SPEC-04）。
 */
test('SC-03 全部用例通过时覆盖率块显示执行情况 OK', async function testExecutionStatusOkWhenAllCasesPass(t) {
  // 输入：登记两例全绿。
  const refs = f_refsDoc([{ path: f_ANALYSIS_TEST, method: 'caseAlpha' }, { path: f_ANALYSIS_TEST, method: 'caseBeta' }]);
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z', docs: { 'test-cases.md': refs } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  f_stubCoverage(t, 'TAP version 13\nok 1 - 分析用例甲\nok 2 - 分析用例乙\n# tests 2\n# pass 2\n# fail 0\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_ANALYSIS_TEST}`, f_ANALYSIS_SOURCE);
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期（SPEC-04）：状态行存在且为全通过文案
  const line = f_execLine(f.page);
  assert.equal(await line.count(), 1, '覆盖率块应恰好显示一条用例执行情况状态行');
  assert.equal((await line.innerText()).trim(), '用例执行情况：OK（通过 2）', `全通过时应显示执行情况 OK 及通过数，实际：\n${await line.innerText()}`);
});

/**
 * 场景：登记用例中有显式跳过（SKIP）时，其余全部通过仍显示执行情况 OK 并附跳过数。
 * 输入：【文件】登记甲乙两例且夹具文件就位；【命令】Node 测试命令边界返回「一通过一跳过」TAP；
 * 【界面】点基本信息的「代码检视」，读覆盖率块。
 * 预期：状态行为「用例执行情况：OK（通过 1 · 跳过 1）」——跳过如实附注、不阻断 OK。
 * 单号：REQ-20261211-008（SPEC-04）。
 */
test('SC-04 存在跳过用例时执行情况 OK 附跳过数', async function testExecutionStatusSkippedShownWithOk(t) {
  // 输入：一通过一跳过的 TAP。
  const refs = f_refsDoc([{ path: f_ANALYSIS_TEST, method: 'caseAlpha' }, { path: f_ANALYSIS_TEST, method: 'caseBeta' }]);
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z', docs: { 'test-cases.md': refs } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  f_stubCoverage(t, 'TAP version 13\nok 1 - 分析用例甲\nok 2 - 分析用例乙 # SKIP 暂缓执行\n# tests 2\n# pass 1\n# skip 1\n# fail 0\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_ANALYSIS_TEST}`, f_ANALYSIS_SOURCE);
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期（SPEC-04）：OK 附跳过数
  const line = f_execLine(f.page);
  assert.equal(await line.count(), 1, '覆盖率块应恰好显示一条用例执行情况状态行');
  assert.equal((await line.innerText()).trim(), '用例执行情况：OK（通过 1 · 跳过 1）', `有跳过时 OK 应附跳过数，实际：\n${await line.innerText()}`);
});

/**
 * 场景：登记用例存在失败时，状态行如实显示失败与通过计数、不出现 OK。
 * 输入：【文件】登记甲乙两例且夹具文件就位；【命令】Node 测试命令边界返回「一过一败」TAP（退出码 1）；
 * 【界面】点基本信息的「代码检视」，读覆盖率块。
 * 预期：状态行为「用例执行情况：失败 1 · 通过 1」，不含「OK」。
 * 单号：REQ-20261211-008（SPEC-05）。
 */
test('SC-05 存在失败用例时状态行如实显示且不出现 OK', async function testExecutionStatusNotOkWhenCasesFail(t) {
  // 输入：一过一败的 TAP，退出码 1。
  const refs = f_refsDoc([{ path: f_ANALYSIS_TEST, method: 'caseAlpha' }, { path: f_ANALYSIS_TEST, method: 'caseBeta' }]);
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z', docs: { 'test-cases.md': refs } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  f_stubCoverage(t, 'TAP version 13\nok 1 - 分析用例甲\nnot ok 2 - 分析用例乙\n# tests 2\n# pass 1\n# fail 1\n', 1);
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_ANALYSIS_TEST}`, f_ANALYSIS_SOURCE);
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期（SPEC-05）：失败段 + 通过段，无 OK
  const line = f_execLine(f.page);
  assert.equal(await line.count(), 1, '覆盖率块应恰好显示一条用例执行情况状态行');
  const text = (await line.innerText()).trim();
  assert.equal(text, '用例执行情况：失败 1 · 通过 1', `有失败时应如实显示失败与通过计数，实际：\n${text}`);
  assert.doesNotMatch(text, /OK/, `有失败时不得显示 OK，实际：\n${text}`);
});

/**
 * 场景：登记用例缺席运行输出（TAP 里没有对号结果行）时，状态行显示缺席计数、不出现 OK。
 * 输入：【文件】登记甲乙两例且夹具文件就位；【命令】Node 测试命令边界返回只含甲例的 TAP；
 * 【界面】点基本信息的「代码检视」，读覆盖率块。
 * 预期：状态行为「用例执行情况：缺席 1 例 · 通过 1」，不含「OK」。
 * 单号：REQ-20261211-008（SPEC-05）。
 */
test('SC-06 登记用例缺席运行结果时状态行显示缺席计数', async function testExecutionStatusNotOkWhenCaseAbsent(t) {
  // 输入：TAP 只有甲例，乙例缺席运行输出。
  const refs = f_refsDoc([{ path: f_ANALYSIS_TEST, method: 'caseAlpha' }, { path: f_ANALYSIS_TEST, method: 'caseBeta' }]);
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z', docs: { 'test-cases.md': refs } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  f_stubCoverage(t, 'TAP version 13\nok 1 - 分析用例甲\n# tests 1\n# pass 1\n# fail 0\n');
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_ANALYSIS_TEST}`, f_ANALYSIS_SOURCE);
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期（SPEC-05）：缺席段 + 通过段，无 OK
  const line = f_execLine(f.page);
  assert.equal(await line.count(), 1, '覆盖率块应恰好显示一条用例执行情况状态行');
  const text = (await line.innerText()).trim();
  assert.equal(text, '用例执行情况：缺席 1 例 · 通过 1', `有用例缺席时应如实显示缺席与通过计数，实际：\n${text}`);
  assert.doesNotMatch(text, /OK/, `有用例缺席时不得显示 OK，实际：\n${text}`);
});

/**
 * 场景：测试用例变更多笔提交且含修改时，测试行维持文件计数、不显示 OK（护栏用例，不登记）。
 * 输入：【文件】历史条目无登记用例；两笔关联提交先后新增、修改同一测试文件；【界面】点基本
 * 信息的「代码检视」，读测试行。
 * 预期：测试行「测试用例变更 · 文件新增 1 · 修改 1 · 删除 0 · 详情」，不含 OK——免检两个条件
 * （单笔合入 / 全新增）都不满足，防止实现把 OK 判定放宽到有修改的场景。
 * 单号：REQ-20261211-008（SPEC-02 反向）。
 */
test('护栏 测试多笔且含修改时维持文件计数', async function testTestsRowKeepsCountsWhenModifiedAcrossCommits(t) {
  // 输入：同一测试文件先新增后修改，两笔关联提交。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  f_commit(f, `test: 新增护栏用例 ${a.id}`, { 'scripts/tests/guard.test.mjs': 'import { test } from "node:test";\ntest("护栏用例", function guardCase() {});\n' });
  f_commit(f, `test: 修改护栏用例 ${a.id}`, { 'scripts/tests/guard.test.mjs': 'import { test } from "node:test";\ntest("护栏用例", function guardCase() { assert.equal(1, 1); });\n' });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期（SPEC-02 反向）：维持文件计数，不显示 OK
  const testsText = await f_row(f.page, '测试用例变更').innerText();
  assert.match(testsText, /^测试用例变更\s*·\s*文件新增 1 · 修改 1 · 删除 0\s*详情$/, `多笔且含修改的测试行应维持文件计数，实际：\n${testsText}`);
  assert.doesNotMatch(testsText, /OK/, `免检条件不满足时测试行不得显示 OK，实际：\n${testsText}`);
});

/**
 * 场景：公开接口分类有变更记录时，接口行维持计数、不显示 OK（护栏用例，不登记）。
 * 输入：【文件】package.json 与 index.mjs 随播种基线提交（不带单号）；一笔关联提交给 index.mjs
 * 新增导出；【界面】点基本信息的「代码检视」，读公开接口行。
 * 预期：接口行「公开接口变更 · 新增 0 · 修改 1 · 删除 0 · 详情」，不含 OK——有记录的分类不得
 * 显示 OK，防止实现把 OK 判定放宽到有变更的场景。
 * 单号：REQ-20261211-008（SPEC-03 反向）。
 */
test('护栏 接口有记录时维持计数', async function testApiRowKeepsCountsWhenInterfaceChanged(t) {
  // 输入：package.json 与 index.mjs 已随播种基线提交（主题不含单号，不进关联提交）；一笔关联
  // 提交修改 index.mjs 新增导出 → 接口文件状态为修改。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/index.mjs`, 'export const base = 1;\n');
  } }));
  f_commit(f, `feat: 新增公开接口 ${a.id}`, { 'index.mjs': 'export const base = 1;\nexport function publicNew() {}\n' });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期（SPEC-03 反向）：接口行维持计数，不显示 OK
  const apiText = await f_row(f.page, '公开接口变更').innerText();
  assert.match(apiText, /^公开接口变更\s*·\s*新增 0 · 修改 1 · 删除 0\s*详情$/, `有记录的公开接口行应维持计数，实际：\n${apiText}`);
  assert.doesNotMatch(apiText, /OK/, `有记录的公开接口行不得显示 OK，实际：\n${apiText}`);
});
