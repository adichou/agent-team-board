// BUG-20261126-001 三个用例数统一以登记引用为准：覆盖率报告「用例统计」与检视报告「用例总数」
// 都只计 test-cases.md 登记引用解析到的用例；缺登记或引用失效时如实说明，不出示其他口径数字。
// 真实页面 + 真实前后端（代码检视按钮 → /api/testing/case-report → 两份报告落盘留痕）；
// 外部覆盖率命令（node --test --experimental-test-coverage）经 lite-cmd-mgr.t_onRun 提供原始
// TAP 与覆盖率表——只控制环境边界，不替换报告生成、解析、留痕提交或页面逻辑；断言读条目
// 目录落盘的报告工件（独立最终事实），不预置报告内容。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_openReqBoard as openBaseBoard, i_boardData as baseBoardData, i_item, i_itemDirectory as baseItemDirectory } from '../../lib/lite-board.mjs';
import { i_openItem, i_drawerTab, i_lane } from '../../lib/req-selectors.mjs';

const f_PROJECT_ROOT = '/mock/case-count-project';
const f_DEMO_TEST_FILE = 'scripts/tests/demo.test.mjs';
const f_EXTRA_TEST_FILE = 'scripts/tests/extra.test.mjs';
// 夹具含两例：passCase（标题「通过用例α」）与 failCase（标题「失败用例β」）——登记引用只指其一，
// 另一例留在文件里充当「未登记用例」，是三个口径岔开的素材。
const f_DEMO_SOURCE = liteFs.readFileSync(fileURLToPath(new URL('../../lib/fixtures/case-execution.fixture.mjs', import.meta.url)), 'utf8');
// 检视关联提交触达的另一份测试文件：其用例不属于本条目（未登记），旧口径会把它的用例数混入用例总数。
const f_EXTRA_SOURCE = 'import { test } from "node:test";\nimport assert from "node:assert/strict";\n\ntest("其他条目的用例", function extraCase() {\n  assert.ok(true);\n});\n';

const f_boardData = provided => baseBoardData({ ...provided, projectRoot: f_PROJECT_ROOT });
const f_itemDirectory = entry => baseItemDirectory(entry, f_PROJECT_ROOT);

// 私有：登记引用块（登记口径的唯一事实源素材）。
const f_refBlock = (method) => ['```code-ref-js', JSON.stringify({ path: f_DEMO_TEST_FILE, method }, null, 2), '```', ''].join('\n');

// 私有：覆盖率命令原始输出——整份文件的 TAP（含未登记用例的行与汇总）+ 原生覆盖率表。
function f_coverageStdout({ tapRows, tests, pass, fail }) {
  return [
    'TAP version 13', ...tapRows, `# tests ${tests}`, `# pass ${pass}`, `# fail ${fail}`,
    '# start of coverage report',
    '# file                     | line % | branch % | funcs % | uncovered lines',
    '# -------------------------|--------|----------|---------|----------------',
    '# all files                | 100.00 | 100.00   | 100.00  |',
    '# end of coverage report', '',
  ].join('\n');
}

// 私有：装配看板、内存卷项目与覆盖率命令替身；输入非法时命令钩子显式失败，不静默透传。
async function f_openBoard(t, { items, seed, coverage = null } = {}) {
  const fixture = await openBaseBoard(t, f_boardData({ items, seed }));
  const entry = mgr.command('node');
  entry.t_onRun(async (call) => {
    if (call.argv[0] !== '--test' || call.options.cwd !== f_PROJECT_ROOT) return undefined;
    if (!call.argv.includes('--experimental-test-coverage')) throw new Error('未预期的 node --test 调用');
    if (!coverage) throw new Error('未配置本次覆盖率命令的原始输出');
    return coverage;
  });
  t.after(() => { entry.t_onRun(null); });
  return fixture;
}

// 私有：条目关联提交（主题含单号）——检视「测试用例变更」范围里「关联提交触达的测试文件」素材。
function f_commitExtraTest(fixture, itemId) {
  fixture.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/${f_EXTRA_TEST_FILE}`, f_EXTRA_SOURCE);
  fixture.environment.git.i_run(['add', f_EXTRA_TEST_FILE]);
  const result = fixture.environment.git.i_run(['commit', '-m', `feat: 检视用例总数素材 ${itemId}`]);
  assert.equal(result.status, 0, `关联提交应成功：${result.stderr || result.stdout}`);
}

// 私有：第二笔关联提交（修改 extra.test.mjs）——REQ-20261211-008 免检口径下，单笔全新增会触发
// 「测试用例变更 · OK」替换计数；补一笔修改让分类不满足免检条件，页面继续显示文件计数，本单要
// 守的「文件口径 + 登记口径」展示才仍可观测。
function f_reviseExtraTest(fixture, itemId) {
  fixture.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/${f_EXTRA_TEST_FILE}`, f_EXTRA_SOURCE.replace('assert.ok(true);', 'assert.equal(1, 1);'));
  fixture.environment.git.i_run(['add', f_EXTRA_TEST_FILE]);
  const result = fixture.environment.git.i_run(['commit', '-m', `feat: 复核检视素材 ${itemId}`]);
  assert.equal(result.status, 0, `复核提交应成功：${result.stderr || result.stdout}`);
}

// 私有：从检视报告 md 解析 dev-changes-json 界面数据围栏（独立读取落盘工件，不依赖页面渲染）。
function f_devChangesPayload(fixture, item) {
  const content = fixture.environment.fs.readTextFile(`${f_itemDirectory(item)}/dev-changes.md`);
  return JSON.parse(/```dev-changes-json\s*\n([\s\S]*?)```/.exec(content)[1]);
}

/** 目标：三个用例数统一以登记引用为准
 * 场景：登记 1 例、文件内有 2 例（另一例未登记且运行失败）——覆盖率报告「用例统计」应只按
 * 登记用例在运行结果中的对应行计数，不再取整份文件的 TAP 汇总；覆盖率表与三节结构保持不变。
 * 输入：【文件】内存卷项目 demo.test.mjs（passCase 通过、failCase 失败）；test-cases.md 只登记
 * passCase；【命令】覆盖率命令返回整份文件的真实形态 TAP（2 例：1 过 1 败）与全绿覆盖率表；
 * 【界面】待测试条目详情点「代码检视」。
 * 预期：coverage-report.md 用例统计为「用例总数 1 · 通过 1 · 失败 0」——未登记的失败用例β不进
 * 统计行；统计节按登记口径注明；三节顺序与标准错误输出节保持既有结构；覆盖率输出带覆盖率表时
 * 覆盖率节保留表格原文、不显示全绿空态提示（REQ-20261218-006 展示行为修订，2026-12-18 用户裁定
 * 改测试断言，见 BUG-20261218-017）。
 * 单号：BUG-20261126-001（EXPECT-01）。 */
test('SC-01 覆盖率统计只计登记用例', async function test_SC_01_覆盖率统计只计登记用例(t) {
  const casesMd = ['# 测试用例', '', '登记口径素材：只登记 passCase，同文件的 failCase 不属于本条目登记。', '', f_refBlock('passCase')].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-26T00:00:00.000Z', docs: { 'test-cases.md': casesMd } });
  const f = await f_openBoard(t, { items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
    fs.writeFileSync(`${f_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: {} }, null, 2) + '\n');
  }, coverage: { status: 1, stderr: '', stdout: f_coverageStdout({ tapRows: ['ok 1 - 通过用例α', 'not ok 2 - 失败用例β'], tests: 2, pass: 1, fail: 1 }) } });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f.page.locator('#drawer [data-report-gen]').click();
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；等生成结束后回到基本信息再读摘要区
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();

  const report = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/coverage-report.md`);
  // 预期 1：用例统计按登记口径——登记 1 例且该例通过，未登记的失败用例不进统计行
  assert.match(report, /- 用例总数：1\n- 通过：1\n- 失败：0/, `用例统计应只计登记用例（passCase 通过；失败用例β未登记不计入）：\n${report}`);
  assert.doesNotMatch(report, /- 用例总数：2/, '不得再出示整份文件的 TAP 汇总总数：\n' + report);
  // 预期 2：统计注明登记口径（呈现形式按设计要点，用例统计节内含「登记」字样即可定位）
  const statsAt = report.indexOf('## 用例统计');
  const coverageAt = report.indexOf('## 覆盖率');
  assert.ok(statsAt !== -1 && coverageAt > statsAt, `报告应有用例统计节且在覆盖率节之前：\n${report}`);
  assert.match(report.slice(statsAt, coverageAt), /登记/, '用例统计节内应注明按登记用例统计的口径：\n' + report);
  // 预期 3（EXPECT-03 保持；覆盖率节展示行为按 REQ-20261218-006 修订，2026-12-18 用户裁定改
  // 测试断言、见 BUG-20261218-017）：三节结构与标准错误输出不变；覆盖率输出带覆盖率表时报告
  // 保留表格原文，全绿也不显示「无未覆盖行」空态提示——空态只属于输出里没有覆盖率表的情形
  const stderrAt = report.indexOf('## 标准错误输出');
  assert.ok(stderrAt > coverageAt, `三节顺序应为用例统计 → 覆盖率 → 标准错误输出：\n${report}`);
  assert.match(report.slice(coverageAt, stderrAt), /# all files\s*\|/, '覆盖率输出带表时覆盖率节应保留表格原文：\n' + report);
  assert.doesNotMatch(report, /（无未覆盖行——本单新增行均已覆盖或无本单新增行）/, '覆盖率输出带表时不再显示全绿空态提示（REQ-20261218-006 展示行为修订）：\n' + report);
  assert.match(report, /## 标准错误输出\n\n````text\n（无）\n````/, '标准错误输出节应保持既有结构：\n' + report);
});

/** 目标：三个用例数统一以登记引用为准
 * 场景：登记 1 例，关联提交却触达了另一份含 1 例的测试文件——检视「测试用例变更」的
 * 「用例总数」应只计登记引用解析到的现存用例（1），不再清点关联范围内全部现存用例（2+1=3）。
 * 输入：【文件】demo.test.mjs（2 例）只登记 passCase；【Git】feat 提交（主题含单号）新增
 * extra.test.mjs（1 例，未登记）；【界面】点「代码检视」。
 * 预期：dev-changes.md 与其界面数据载荷的用例总数为 1；不再出现范围口径的 3。
 * 单号：BUG-20261126-001（EXPECT-01）。 */
test('SC-02 检视用例总数只计登记用例', async function test_SC_02_检视用例总数只计登记用例(t) {
  const casesMd = ['# 测试用例', '', '登记口径素材：只登记 passCase。', '', f_refBlock('passCase')].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-26T00:00:00.000Z', docs: { 'test-cases.md': casesMd } });
  const f = await f_openBoard(t, { items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
    fs.writeFileSync(`${f_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: {} }, null, 2) + '\n');
  }, coverage: { status: 0, stderr: '', stdout: f_coverageStdout({ tapRows: ['ok 1 - 通过用例α', 'ok 2 - 失败用例β'], tests: 2, pass: 2, fail: 0 }) } });
  f_commitExtraTest(f, a.id);
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f.page.locator('#drawer [data-report-gen]').click();
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；等生成结束后回到基本信息再读摘要区
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();

  // 预期：检视报告的用例总数按登记口径（1），范围口径的 3（demo 2 例 + extra 1 例）不再出现
  const payload = f_devChangesPayload(f, a);
  assert.equal(payload.testCases?.total, 1, `界面载荷用例总数应只计登记引用解析到的现存用例（passCase），实际：${JSON.stringify(payload.testCases)}`);
  const report = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/dev-changes.md`);
  assert.match(report, /- 用例总数：1/, `检视报告用例总数应为登记口径的 1：\n${report}`);
  assert.doesNotMatch(report, /- 用例总数：3/, '不得再出示关联范围内全部现存用例的范围口径总数：\n' + report);
});

/** 目标：三个用例数统一以登记引用为准
 * 场景：登记引用里混入一个文件中不存在的方法（ghostCase）——失效引用不计入用例总数，两份
 * 报告都注明失效的登记引用（方法名与个数），不静默丢弃，也不改用整份文件的用例数凑数。
 * 输入：【文件】demo.test.mjs（passCase、failCase 两例）；test-cases.md 登记 passCase + ghostCase；
 * 【Git】feat 提交触达 extra.test.mjs（1 例）；【命令】覆盖率命令返回整份文件 TAP（2 例全过）；
 * 【界面】点「代码检视」。
 * 预期：覆盖率统计与检视用例总数都是 1（可解析登记仅 passCase），两份报告都提到 ghostCase
 * 失效；范围口径的 3 不再出现。
 * 单号：BUG-20261126-001（EXPECT-01 / EXPECT-02）。 */
test('SC-03 失效登记引用不计入总数并注明', async function test_SC_03_失效登记引用不计入总数并注明(t) {
  const casesMd = ['# 测试用例', '', '登记口径素材：passCase 有效，ghostCase 指向不存在的方法。', '', f_refBlock('passCase'), '', f_refBlock('ghostCase')].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-26T00:00:00.000Z', docs: { 'test-cases.md': casesMd } });
  const f = await f_openBoard(t, { items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
    fs.writeFileSync(`${f_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: {} }, null, 2) + '\n');
  }, coverage: { status: 0, stderr: '', stdout: f_coverageStdout({ tapRows: ['ok 1 - 通过用例α', 'ok 2 - 失败用例β'], tests: 2, pass: 2, fail: 0 }) } });
  f_commitExtraTest(f, a.id);
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f.page.locator('#drawer [data-report-gen]').click();
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；等生成结束后回到基本信息再读摘要区
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();

  // 预期 1：两处总数都只计可解析登记（1），并注明失效引用（方法名 ghostCase）
  const coverageReport = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/coverage-report.md`);
  assert.match(coverageReport, /- 用例总数：1/, `覆盖率统计应只计可解析登记（passCase）：\n${coverageReport}`);
  assert.match(coverageReport, /ghostCase/, `覆盖率报告应注明失效登记引用（含方法名）：\n${coverageReport}`);
  const changesReport = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/dev-changes.md`);
  assert.match(changesReport, /- 用例总数：1/, `检视报告用例总数应只计可解析登记：\n${changesReport}`);
  assert.match(changesReport, /无法解析[\s\S]*ghostCase|ghostCase[\s\S]*无法解析/, `检视报告应注明失效登记引用及原因：\n${changesReport}`);
  // 预期 2：范围口径的 3 不再出现（old 口径会把 demo 2 例 + extra 1 例都算进来）
  assert.doesNotMatch(changesReport, /- 用例总数：3/, '不得用范围口径总数凑数：\n' + changesReport);
  const payload = f_devChangesPayload(f, a);
  assert.equal(payload.testCases?.total, 1, `界面载荷用例总数应只计可解析登记，实际：${JSON.stringify(payload.testCases)}`);
});

/** 目标：三个用例数统一以登记引用为准
 * 场景：test-cases.md 没有任何系统能读取的登记引用，但关联提交触达了含用例的测试文件——
 * 检视报告不得出示范围口径的用例总数凑数，应说明原因；覆盖率报告维持「无引用即拒绝生成」。
 * 输入：【文件】test-cases.md 无 code-ref-js 块；【Git】feat 提交（主题含单号）新增
 * extra.test.mjs（1 例）；【界面】点「代码检视」。
 * 预期：dev-changes.md 不再出现「用例总数：<数字>」，原位置说明无登记引用；覆盖率报告文件
 * 不生成（既有拒绝行为保持）；界面载荷 total 为 null。
 * 单号：BUG-20261126-001（EXPECT-02）。 */
test('SC-04 无登记引用时说明原因不出示其他口径数字', async function test_SC_04_无登记引用时说明原因不出示其他口径数字(t) {
  const casesMd = ['# 测试用例', '', '本条目用例尚未登记引用。', ''].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-26T00:00:00.000Z', docs: { 'test-cases.md': casesMd } });
  const f = await f_openBoard(t, { items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: {} }, null, 2) + '\n');
  } });
  f_commitExtraTest(f, a.id);
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f.page.locator('#drawer [data-report-gen]').click();
  // 覆盖率因无登记引用拒绝生成（既有行为），检视报告照常生成——以留痕提交为完成信号
  await expect.poll(() => f.environment.git.i_log().some((c) => c.subject === `doc: 开发代码变更报告 ${a.id}`), { timeout: 20000, message: '检视报告应生成并留痕' }).toBe(true);

  // 预期 1：检视报告不出示范围口径数字，原位置说明无登记引用
  const report = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/dev-changes.md`);
  const payload = f_devChangesPayload(f, a);
  assert.equal(payload.testCases?.total ?? null, null, `无登记引用时用例总数不可知，实际：${JSON.stringify(payload.testCases)}`);
  assert.doesNotMatch(report, /- 用例总数：\d/, '无登记引用时不得出示任何口径的用例总数数字：\n' + report);
  assert.match(report, /无登记引用/, `检视报告应说明无法统计的原因（无登记引用）：\n${report}`);
  // 预期 2：覆盖率报告维持既有拒绝行为——不落盘报告文件
  assert.equal(f.environment.fs.exists(`${f_itemDirectory(a)}/coverage-report.md`), false, '无登记引用时覆盖率报告不应生成（既有拒绝行为保持）');
});

// 私有：页面「关键代码变更 → 测试用例变更」一行（检视的人在页面上看到用例总数的位置）。
const f_changesRow = (page) => page.locator('#reportSummary [data-summary-changes] .report-row').filter({ hasText: '测试用例变更' });

// 私有：该行里带悬停说明的节点收集到的 title 全文（逐个拼接），用于核对说明文字而不依赖具体样式类名。
async function f_rowTitles(row) {
  return row.locator('[title]').evaluateAll(nodes => nodes.map(node => node.getAttribute('title') || '').join('\n'));
}

/** 目标：范围无法确定时如实说明（落盘报告说明，页面行保持统一模板）
 * 场景：test-cases.md 没有任何登记引用——落盘的检视报告写明「无法统计」及原因；页面「测试用例变更」
 * 一行在缺开发基线时不再显示文件计数数字、改说明「缺少开发基线，无法统计」，用例总数取不到则整体
 * 省略用例段（BUG-20261203-009，人工确认口径）。
 * 输入：【文件】test-cases.md 无 code-ref-js 块；【Git】两笔 feat 提交（主题含单号）先新增后修改
 * extra.test.mjs——两笔触达使分类不满足 REQ-20261211-008 免检条件、文件计数仍展示；【界面】点「代码检视」。
 * 预期：页面「测试用例变更」一行显示「文件新增 1 · 修改 1 · 删除 0」，不出示任何形式的用例数；
 * 落盘检视报告仍写明「用例总数：无法统计」及原因（数据层不动）。
 * 单号：BUG-20261126-001（EXPECT-02 说明位置按 BUG-20261202-033 修订为落盘报告；行措辞按
 * BUG-20261203-009 EXPECT-02 / EXPECT-03 修订；夹具按 REQ-20261211-008 SPEC-02 修订）。 */
test('SC-05 无登记引用时页面在原位置说明原因', async function test_SC_05_无登记引用时页面在原位置说明原因(t) {
  const casesMd = ['# 测试用例', '', '本条目用例尚未登记引用。', ''].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-26T00:00:00.000Z', docs: { 'test-cases.md': casesMd } });
  const f = await f_openBoard(t, { items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: {} }, null, 2) + '\n');
  } });
  f_commitExtraTest(f, a.id);
  f_reviseExtraTest(f, a.id);
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  // 基线：生成前没有检视报告，页面上也没有「测试用例变更」一行
  assert.equal(f.environment.fs.exists(`${f_itemDirectory(a)}/dev-changes.md`), false, '生成前不应已有检视报告');
  assert.equal(await f_changesRow(f.page).count(), 0, '生成前页面不应已有「测试用例变更」一行');
  await f.page.locator('#drawer [data-report-gen]').click();
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；修复前生成会切到该页签，这里回到基本信息再读摘要区
  await expect(f.page.locator('#drawer [data-report-gen]'), '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab('info')).getAttribute('class')).includes('active')) await f.page.locator(i_drawerTab('info')).click();
  const row = f_changesRow(f.page);
  await expect(row, '代码检视完成后页面应渲染「测试用例变更」一行').toBeVisible({ timeout: 20000 });

  // 预期 1（BUG-20261202-033、BUG-20261203-009 修订）：缺基线时不显示文件计数数字、说明原因；
  // 登记用例总数取不到（无登记引用），用例段整体省略。REQ-20261211-008 修订：夹具两笔触达
  // 不满足免检条件，文件计数展示保留。
  const text = await row.innerText();
  assert.match(text, /^测试用例变更\s*·\s*文件新增 1 · 修改 1 · 删除 0\s*详情$/, `页面行应省略用例段并保留文件计数，实际：\n${text}`);
  assert.doesNotMatch(text, /（按文件）|用例总数|已登记用例共|缺少开发基线|无法准确区分|AI 开发后变更/, `页面「测试用例变更」一行不得再出示用例数、文件计数数字或口径说明：\n${text}`);
  // 预期 2：行上不再带口径悬停说明（说明位置收敛到落盘报告）
  const titles = await f_rowTitles(row);
  assert.doesNotMatch(titles, /登记引用|无法统计/, `页面行不得再带用例口径悬停说明：\n${titles}`);
  // 预期 3：落盘检视报告仍如实说明无法统计及原因（数据层不动）
  const report = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/dev-changes.md`);
  assert.match(report, /用例总数：无法统计/, `落盘检视报告仍应说明用例总数无法统计：\n${report}`);
  assert.match(report, /无登记引用/, `落盘检视报告仍应说明无登记引用的原因：\n${report}`);
});

/** 目标：失效的登记引用不静默丢弃（落盘报告注明，页面行保持统一模板）
 * 场景：登记引用里有 2 个指向不存在的方法（ghostCase、missingCase）——落盘的两份报告都已注明；
 * 页面「测试用例变更」一行在缺开发基线时说明「缺少开发基线，无法统计」并显示登记用例总数 1（只计
 * 可解析的 passCase），不显示文件计数数字或失效引用说明（BUG-20261202-033、BUG-20261203-009）。
 * 输入：【文件】demo.test.mjs（2 例）；test-cases.md 登记 passCase + ghostCase + missingCase；【Git】两笔
 * feat 提交（主题含单号）先新增后修改 extra.test.mjs——两笔触达使分类不满足 REQ-20261211-008
 * 免检条件、文件计数仍展示；【命令】覆盖率命令返回整份文件 TAP（2 例全过）；【界面】点「代码检视」。
 * 预期：页面「测试用例变更」一行显示「文件新增 1 · 修改 1 · 删除 0 · 已登记用例共 1 条」，不出示
 * 失效引用说明；落盘检视报告与页面覆盖率区块仍注明失效引用（ghostCase、missingCase）。
 * 单号：BUG-20261126-001（EXPECT-02 说明位置按 BUG-20261202-033 修订为落盘报告与覆盖率区块；行措辞
 * 按 BUG-20261203-009 EXPECT-02 修订；夹具按 REQ-20261211-008 SPEC-02 修订）。 */
test('SC-06 失效登记引用时页面注明个数与方法名', async function test_SC_06_失效登记引用时页面注明个数与方法名(t) {
  const casesMd = ['# 测试用例', '', '登记口径素材：passCase 有效，ghostCase 与 missingCase 指向不存在的方法。', '', f_refBlock('passCase'), '', f_refBlock('ghostCase'), '', f_refBlock('missingCase')].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-26T00:00:00.000Z', docs: { 'test-cases.md': casesMd } });
  const f = await f_openBoard(t, { items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
    fs.writeFileSync(`${f_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: {} }, null, 2) + '\n');
  }, coverage: { status: 0, stderr: '', stdout: f_coverageStdout({ tapRows: ['ok 1 - 通过用例α', 'ok 2 - 失败用例β'], tests: 2, pass: 2, fail: 0 }) } });
  f_commitExtraTest(f, a.id);
  f_reviseExtraTest(f, a.id);
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  // 基线：登记引用共 3 个，其中 2 个指向不存在的方法
  assert.equal(f.environment.fs.exists(`${f_PROJECT_ROOT}/scripts/tests/demo.test.mjs`), true, '夹具测试文件应已就位');
  assert.doesNotMatch(f_DEMO_SOURCE, /ghostCase|missingCase/, '失效登记指向的方法不应存在于夹具文件');
  assert.equal(await f_changesRow(f.page).count(), 0, '生成前页面不应已有「测试用例变更」一行');
  await f.page.locator('#drawer [data-report-gen]').click();
  // BUG-20261202-005：「代码检视」页签已去掉，报告只在基本信息摘要区显示；等生成结束后回到基本信息再读摘要区
  await expect(f.page.locator("#drawer [data-report-gen]"), "生成结束后基本信息按钮应恢复可用").toBeEnabled({ timeout: 30000 });
  if (!(await f.page.locator(i_drawerTab("info")).getAttribute("class")).includes("active")) await f.page.locator(i_drawerTab("info")).click();
  const row = f_changesRow(f.page);
  await expect(row, '代码检视完成后页面应渲染「测试用例变更」一行').toBeVisible({ timeout: 20000 });

  const text = await row.innerText();
  // 预期 1（BUG-20261202-033、BUG-20261203-009 修订）：缺基线时说明原因并显示登记用例总数 1，
  // 不出示失效引用说明。REQ-20261211-008 修订：夹具两笔触达不满足免检条件，文件计数展示保留。
  assert.match(text, /^测试用例变更\s*·\s*文件新增 1 · 修改 1 · 删除 0\s*·\s*已登记用例共 1 条\s*详情$/, `页面行应保留文件计数并显示登记用例总数 1，实际：\n${text}`);
  assert.doesNotMatch(text, /（按文件）|用例总数|缺少开发基线|登记引用无法解析|无法准确区分|AI 开发后变更/, `页面行不得再出示文件计数数字或失效引用说明：\n${text}`);
  // 预期 2：行上不再带失效引用的悬停说明
  const titles = await f_rowTitles(row);
  assert.doesNotMatch(titles, /ghostCase|登记引用/, `页面行不得再带失效引用的悬停说明：\n${titles}`);
  // 预期 3：落盘检视报告仍注明失效引用的个数与方法名（不静默丢弃，数据层不动）
  const report = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/dev-changes.md`);
  assert.match(report, /无法解析的登记引用[\s\S]*ghostCase[\s\S]*missingCase/, `落盘检视报告仍应注明失效登记引用：\n${report}`);
  assert.match(report, /- 用例总数：1/, `落盘检视报告的用例总数应仍只计可解析登记（passCase）：\n${report}`);
  // 预期 4：页面覆盖率区块同样注明（两份报告在页面上都注明）
  const coverageBlock = await f.page.locator('#reportSummary [data-summary-block="runs"]').innerText();
  assert.match(coverageBlock, /无法解析的登记引用[\s\S]*ghostCase[\s\S]*missingCase/, `页面覆盖率区块应注明失效登记引用：\n${coverageBlock}`);
});
