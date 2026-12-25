// REQ-20261031-001 测试报告：基本信息「代码检视」按钮一键生成两块报告。BUG-20261202-005 起报告只在
// 基本信息摘要区显示（「代码检视」页签已去掉），生成完成后不离开基本信息。
// 第一块关键代码变更（关联提交六类呈现：配置/测试用例/需求说明/公开接口/SKILLS 文件/产品文档——
// REQ-20261215-005 增加第五分类，REQ-20261221-004 增加第六分类「SKILLS 文件变更」
// （BUG-20261225-008 同步本文件行数断言），其它与排除不出现在检视报告）；第二块测试用例覆盖率
// （先统计、后未覆盖行清单，真实生成管线）。命令经 litenvi 钩子预置输出，数据与 git 均在内存卷。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { i_openReqBoard as openBaseBoard, i_boardData as baseBoardData, i_clipboard, i_item, i_itemDirectory as baseItemDirectory } from '../../lib/lite-board.mjs';
import { i_openItem, i_drawerTab, i_lane } from '../../lib/req-selectors.mjs';

const f_DEMO_TEST_FILE = 'scripts/tests/demo.test.mjs';
const f_PROJECT_ROOT = '/mock/item-report-project';
const f_DEMO_SOURCE = liteFs.readFileSync(fileURLToPath(new URL('../../lib/fixtures/case-execution.fixture.mjs', import.meta.url)), 'utf8');

const f_boardData = provided => baseBoardData({ ...provided, projectRoot: f_PROJECT_ROOT });
const f_itemDirectory = entry => baseItemDirectory(entry, f_PROJECT_ROOT);

// 私有：node 命令钩子——覆盖率运行返回预置输出（与 req-detail-testcase 同一装配口径）。
async function f_openReqBoard(t, provided) {
  const fixture = await openBaseBoard(t, provided);
  const outputs = { coverage: null, gate: null };
  const entry = mgr.command('node');
  entry.t_onRun(async call => {
    if (call.argv[0] !== '--test' || call.options.cwd !== f_PROJECT_ROOT) return undefined;
    const gate = outputs.gate;
    outputs.gate = null;
    if (gate) { gate.entered(); await gate.wait; }
    if (call.argv.includes('--experimental-test-coverage')) {
      if (!outputs.coverage) throw new Error('未配置本次覆盖率命令的原始输出');
      return outputs.coverage;
    }
    throw new Error('未配置命令输出');
  });
  t.after(() => { outputs.gate?.release(); entry.t_onRun(null); });
  return { ...fixture, commandOutputs: outputs };
}

/** 场景：待测试条目（开发中且 Agent 已上报）的基本信息出现「代码检视」按钮，一键生成测试报告
 * ——开发代码变更三类归档呈现（配置/测试用例/公开接口）、覆盖率报告落盘留痕，完成后留在基本信息、
 * 摘要区就地显示两块（BUG-20261202-005：「代码检视」页签已去掉）。
 * 输入：【文件】JS 项目与引用 demo 用例的 test-cases.md；【Git】基线 chore 提交（不含单号）、
 * 一条 feat 提交同时变更配置/依赖/公开接口/测试用例并新增测试与生产文件、一条分析轮 doc 提交；
 * 【界面】待确认泳道打开条目，点击「测试」。
 * 预期：留在基本信息且摘要区两块标题齐备；覆盖率表呈现；变更报告含配置（eslint.config.mjs）、
 * 依赖（新增 demo-lib，并入配置变更分类）、测试用例（demo.test.mjs）、公开接口（新增导出 pointFn/extraFn、
 * 修改导出 base/default）；测试用例详情弹层按新增/修改/删除三组拆分（新文件归新增组、
 * 存量文件归修改组、删除文件仅列路径）；公开接口详情弹层按导出（函数/变量，含 default）
 * 粒度三组拆分，入口之外模块导出与 t_ 均行内 ⚠ 并顶部汇总提示；
 * 分析轮条目 README 在需求说明分类可见；dev-changes.md 落条目目录并留痕提交（pathspec 仅该文件）。
 * 单号：REQ-20261031-001。 */
test('SC-ITEM-REPORT-01 一键生成测试报告两块并留在基本信息', async function testItemReportGeneration(t) {
  // 输入：JS 项目 + test-cases.md 引用 demo 用例；条目为待测试（开发中 + Agent 已上报）；种子含配置、清单与生产模块
  const casesMd = ['# 测试用例', '', '```code-ref-js', JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'passCase' }, null, 2), '```', ''].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': casesMd } });
  const f = await f_openReqBoard(t, f_boardData({ items: [a], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
    fs.writeFileSync(`${f_PROJECT_ROOT}/eslint.config.mjs`, 'export default [];\n');
    // 第二个配置文件：配置弹层左右两栏点选切换素材（默认选中首文件 vs 点击切换详情）
    fs.writeFileSync(`${f_PROJECT_ROOT}/.gitignore`, 'node_modules\n');
    fs.writeFileSync(`${f_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: './scripts/atb.mjs' }, exports: { './lib/point.mjs': './scripts/lib/point.mjs' }, dependencies: {} }, null, 2) + '\n');
    // CLI 入口（bin 指向 scripts/atb.mjs）：项目入口形态素材（本场景不触碰，不参与断言）
    fs.writeFileSync(`${f_PROJECT_ROOT}/scripts/atb.mjs`, 'import { base } from \'./lib/point.mjs\';\n\nconsole.log(base);\n');
    fs.writeFileSync(`${f_PROJECT_ROOT}/scripts/lib/point.mjs`, 'export const base = 1;\n\nexport default { base };\n');
    // 无用例标题的工具文件（测试基建）：零计数「标题无变化·实现有变更」标注素材
    fs.writeFileSync(`${f_PROJECT_ROOT}/scripts/tests/muted-helper.mjs`, 'export const mutedA = 1;\n');
    fs.writeFileSync(`${f_PROJECT_ROOT}/scripts/tests/gone-helper.mjs`, 'export const goneA = 1;\n');
  } }));
  // 本单开发提交（feat，主题含单号）：三类变更素材（条目创建由看板自动 doc 留痕构成排除计数素材）
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: './scripts/atb.mjs' }, exports: { './lib/point.mjs': './scripts/lib/point.mjs' }, dependencies: { 'demo-lib': '^1.0.0' } }, null, 2) + '\n');
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/eslint.config.mjs`, 'export default [{ rules: { eqeqeq: "error" } }];\n');
  // .gitignore 追加一行（git 播种会自动追加 runtime 忽略项，整文件覆写会误删成 −1）
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/.gitignore`, `${f.environment.fs.readTextFile(`${f_PROJECT_ROOT}/.gitignore`)}dist\n`);
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/scripts/lib/point.mjs`, 'export const base = 2;\n\nexport function pointFn(n) {\n  return n + 1;\n}\n\nexport function i_pointHelper(n) {\n  return n - 1;\n}\n\nexport const t_probeFixture = 1;\n\nexport default { base, pointFn };\n');
  const demoNext = `${f_DEMO_SOURCE}\nexport function probeCase() {}\n\ntest("新增的演示用例", () => {\n  assert.ok(true);\n});\n`;
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, demoNext);
  const probeLine = demoNext.split('\n').findIndex((l) => l.includes('probeCase')) + 1; // 本单新增行：未覆盖清单素材
  // 新增文件（A 净状态）：弹层三组拆分的「新增」组素材（新测试文件 + 新生产导出）
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/scripts/tests/extra.test.mjs`, 'import { test } from \'node:test\';\nimport assert from \'node:assert/strict\';\n\ntest("额外的演示用例", () => {\n  assert.ok(true);\n});\n');
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/scripts/lib/extra.mjs`, 'export function extraFn(n) {\n  return n * 2;\n}\n');
  // 修改/删除无用例标题的工具文件（测试基建）：零计数行与实现有变更注；新增行内嵌 ```
  // 围栏（测试夹具常见形态）——payload 落盘须转义，不得截断前端围栏正则（空态回归锚点）
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/scripts/tests/muted-helper.mjs`, 'export const mutedA = 1;\n\nexport const mutedB = 2;\n\nexport const mdFence = \'\n```code-ref-js\n{"path":"x"}\n```\n\';\n');
  liteFs.rmSync(`${f_PROJECT_ROOT}/scripts/tests/gone-helper.mjs`);
  const addResult = f.environment.git.i_run(['add', 'package.json', 'eslint.config.mjs', '.gitignore', 'scripts/lib/point.mjs', f_DEMO_TEST_FILE, 'scripts/tests/extra.test.mjs', 'scripts/lib/extra.mjs', 'scripts/tests/muted-helper.mjs', 'scripts/tests/gone-helper.mjs']);
  const statusProbe = f.environment.git.i_run(['status', '--porcelain']);
  assert.equal(addResult.status, 0, `开发变更暂存应成功：${addResult.stderr || addResult.stdout} · 状态：${statusProbe.stdout}`);
  const commitResult = f.environment.git.i_run(['commit', '-m', `feat: 开发变更样本 ${a.id}`]);
  assert.equal(commitResult.status, 0, `开发提交应成功：${commitResult.stderr || commitResult.stdout} · 状态：${statusProbe.stdout}`);
  // 分析轮 doc 提交（主题含单号，仅条目目录文档）：应出现在需求说明分类
  f.environment.fs.writeTextFile(`${f_itemDirectory(a)}/README.md`, '# 条目（分析轮补充）\n');
  f.environment.git.i_run(['add', `agent-team-board/data/requirements/${a.id}/README.md`]);
  assert.equal(f.environment.git.i_run(['commit', '-m', `doc: 分析轮补充 ${a.id}`]).status, 0, '分析轮提交应成功');
  f.commandOutputs.coverage = { status: 0, stdout: [
    'TAP version 13', 'ok 1 - 通过用例α',
    '# tests 1', '# pass 1', '# fail 0',
    '# start of coverage report',
    '# file                     | line % | branch % | funcs % | uncovered lines',
    '# -------------------------|--------|----------|---------|----------------',
    '# scripts                  |        |          |         |',
    '#   tests                  |        |          |         |',
    `#     demo.test.mjs         | 90.00  | 80.00    | 70.00   | 3 ${probeLine}`,
    '# all files                | 90.00  | 80.00    | 70.00   |',
    '# end of coverage report', '',
  ].join('\n'), stderr: '' };

  // 输入：待确认泳道打开条目基本信息，点击「代码检视」按钮
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  const genBtn = f.page.locator('#drawer [data-report-gen]');
  await expect(genBtn, '待测试条目基本信息应提供「代码检视」按钮').toHaveText('代码检视');
  await expect(genBtn, '样式应与操作按钮同族（次级强调 accent）').toHaveClass(/accent/);
  // 覆盖率命令挂起替身：制造生成中途窗口（开发代码变更先落盘留痕，覆盖率命令等待放行）
  let f_releaseCoverage;
  f.commandOutputs.gate = { entered() {}, wait: new Promise((r) => { f_releaseCoverage = r; }) };
  await genBtn.click();
  // 生成中重新打开同一详情：openDrawer 整体重建抽屉——忙态须随重建保留（此前只写在旧按钮
  // 节点上，重建后按钮看似恢复「代码检视」，用户误判已完成且迟迟不刷新摘要区）
  await i_openItem(f, a.id);
  const busyBtn = f.page.locator('#drawer [data-report-gen]');
  await expect(busyBtn, '生成中重建详情后按钮忙态应保留').toHaveText('检视中…');
  await expect(busyBtn, '生成中按钮应禁用防重复点击').toBeDisabled();
  f_releaseCoverage();

  // 预期 1：生成完成（按钮文案恢复「代码检视」且可用），留在基本信息、摘要区就地显示报告
  //（BUG-20261202-005：「代码检视」页签已去掉，原「完成后切到页签」改为不离开基本信息）
  await expect(genBtn, '生成完成后按钮文案应恢复').toHaveText('代码检视', { timeout: 20000 });
  await expect(genBtn, '生成完成后按钮恢复可用').toBeEnabled();
  assert.match(await f.page.locator(i_drawerTab('info')).getAttribute('class'), /active/, 'SC-ITEM-REPORT-01 生成完成后应留在基本信息（BUG-20261202-005：「代码检视」页签已去掉，不再切页签）');
  assert.equal(await f.page.locator('#drawer [data-tab="coverage"]').count(), 0, '详情页不应再有「代码检视」页签');
  await expect(f.page.locator('#reportSummary [data-summary-block="changes"] .block-head h1'), '第一块标题（一级标题）').toHaveText('关键代码变更');
  await expect(f.page.locator('#reportSummary [data-summary-meta]'), '顶部应显示检视报告生成时间').toContainText('检视报告生成时间：');
  await expect(f.page.locator('#reportSummary [data-summary-block="runs"] .block-head h1'), '第二块标题（一级标题）').toHaveText('测试用例覆盖率');
  // 两块顺序（用户口径换位）：关键代码变更在上、测试用例覆盖率在下
  assert.deepEqual(
    await f.page.locator('#reportSummary [data-summary-block]').evaluateAll((els) => els.map((el) => el.dataset.summaryBlock)),
    ['changes', 'runs'],
    '两块顺序应为 关键代码变更 → 测试用例覆盖率',
  );

  // 预期 2：第二块（测试用例覆盖率）先统计（用例总数/通过）、后未覆盖行清单（真实生成管线
  // 产物）；二级标题「用例统计」「覆盖率」不在页签展示（用户口径），仅保留「标准错误输出」；
  // 统计与汇总按普通行显示（各项以「 · 」连成一行，不渲染为列表）；块头按钮文案为「复制」
  const runsBlock = f.page.locator('#reportSummary [data-summary-block="runs"]');
  await expect(runsBlock.locator('[data-summary-copy]'), '块头复制按钮文案应为「复制」').toHaveText('复制');
  await expect(runsBlock, '统计应含通过计数').toContainText('通过 1');
  await expect(runsBlock.locator('.coverage-report ul'), '用例统计不渲染为列表').toHaveCount(0);
  await expect(runsBlock.locator('.coverage-report .report-line'), '统计与汇总各显示为普通行').toHaveText(['用例总数 1 · 通过 1 · 失败 0', '本单新增行覆盖 3/4（75.00%）']);
  await expect(runsBlock.locator('.coverage-report h2, .coverage-report .md-h2'), '二级标题「用例统计」「覆盖率」不展示（摘要区里的小节标题是同款样式的普通块）').toHaveText(['标准错误输出']);
  await expect(runsBlock.locator('.coverage-report pre').first(), '覆盖率表应呈现（未覆盖行清单）').toContainText('uncovered lines');
  // 未覆盖清单只认本单新增代码行：既有的第 3 行（基线代码）不入清单，本单新增的 probeCase 行
  // 入清单；汇总为本单净新增代码行口径（新增 4 行代码：probeCase + 新用例 3 行，其中 1 行
  // 未覆盖 → 3/4）
  await expect(runsBlock.locator('.coverage-report pre').first(), '未覆盖清单应列本单新增的 probeCase 行').toContainText(`scripts/tests/demo.test.mjs | ${probeLine}`);
  assert.match(f.environment.fs.readTextFile(`${f_itemDirectory(a)}/coverage-report.md`), /本单新增行覆盖：3\/4（75\.00%）/, '汇总应为本单净新增代码行口径（4 行新增代码、1 行未覆盖）');

  // 预期 3：第一块（关键代码变更）为聚合摘要行（分类 · 数量 + 「详情」弹提示框展示变更内容）
  const devChangesText = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/dev-changes.md`);
  assert.match(devChangesText, /```dev-changes-json\n\{/, 'md 末尾应附界面弹层数据围栏');
  const changes = f.page.locator('#reportSummary [data-summary-block="changes"] .report-list');
  await changes.waitFor();
  // REQ-20261221-004：第六分类「SKILLS 文件变更」行加入后（BUG-20261225-008 同步行数断言，
  // 第五分类见 REQ-20261215-005），新报告摘要共六行（配置/测试/公开接口/需求说明/SKILLS 文件/
  // 产品文档）；本夹具不含 SKILLS 文件条目与产品文档路径，两行均显示空态「无变更」
  assert.equal(await changes.locator('.report-row').count(), 6, '报告应摘要显示配置、测试、公开接口、需求说明、SKILLS 文件与产品文档六类');
  await expect(changes.locator('.report-row').filter({ hasText: 'SKILLS 文件变更' }), '第六分类 SKILLS 文件变更行应显示空态「无变更」').toContainText('无变更');
  // 摘要行统计口径统一（REQ-20261208-004 SPEC-03）：配置行按文件净状态 新增·修改·删除 计数；测试行
  // 不再做开发基线对照、不区分基线可用与否。REQ-20261211-008 SPEC-02 条件①：夹具四项测试触达
  //（demo.test.mjs 修改、extra.test.mjs 新增、muted-helper.mjs 修改、gone-helper.mjs 删除）都在同一笔
  // feat 提交里——触达测试文件的提交只有 1 笔（一次合入记录），行内文件计数段显示「OK」，
  // 已登记用例总数段保留；文件净状态计数（新增 1 / 修改 2 / 删除 1）改由下方测试弹层的文件行
  // 状态标记核对，守护意图不变
  await expect(changes, '配置行应为状态计数（gitignore+eslint+package.json 均修改）').toContainText('配置变更 · 新增 0 · 修改 3 · 删除 0');
  await expect(changes, '测试用例行单笔合入应显示 OK 并保留登记用例总数 1（REQ-20261211-008 SPEC-02 条件①：触达测试文件的提交只有 1 笔；文件计数新增 1/修改 2/删除 1 仍由弹层文件行核对）').toContainText('测试用例变更 · OK · 已登记用例共 1 条');
  // 详情弹提示框：配置变更左右两栏——左栏按提交时间线列出该笔提交下的文件（BUG-20261201-005：
  // 由「新增/修改/删除三组」改为「提交 → 目录 → 文件」，文件行带状态标记；可点选），右栏显示
  // 选中文件的行级增删（+新增/−移除），点击左栏文件即刷新右栏
  await changes.locator('[data-summary-tips="0"]').click();
  const configTips = f.page.locator('.case-tips-overlay .case-tips');
  const configLeft = configTips.locator('.case-tips-split-left');
  const configRight = configTips.locator('.case-tips-split-right');
  // 弹层加宽（宽版类）且左栏约 40% 右栏约 60%（BUG-20261202-005：由 1/3 : 2/3 放宽左栏）：宽度比例实测锁定
  await expect(configTips, '配置弹层应加宽为宽版').toHaveClass(/case-tips-wide/);
  const leftBox = await configLeft.boundingBox();
  const rightBox = await configRight.boundingBox();
  assert.ok(leftBox && rightBox, '两栏应渲染出可测盒子');
  assert.ok(Math.abs(leftBox.width / rightBox.width - 2 / 3) < 0.04, `左栏应约为右栏的三分之二（40% : 60%），实际 ${leftBox.width}/${rightBox.width}`);
  assert.ok(leftBox.width + rightBox.width > 900, `宽版弹层内容总宽应 >900px，实际 ${leftBox.width + rightBox.width}`);
  // 弹层加高（BUG-20261202-005：约 79vh，不小于原 72vh）：两栏随弹层等高拉伸
  const tipsBox = await configTips.boundingBox();
  assert.ok(tipsBox.height > 450, `宽版弹层应加高（>450px），实际 ${tipsBox.height}`);
  assert.ok(Math.abs(leftBox.height - rightBox.height) < 4, `两栏应等高拉伸，实际 ${leftBox.height}/${rightBox.height}`);
  // BUG-20261201-005：三组计数改为按文件行状态标记核对——三个文件均为修改，没有新增/删除
  await expect(configLeft.locator('[data-split-file][data-split-status="M"]'), '配置弹层左栏应有三个修改文件（两配置文件与 package.json 依赖项）').toHaveCount(3);
  await expect(configLeft.locator('[data-split-file][data-split-status="A"]'), '配置弹层左栏不应有新增文件').toHaveCount(0);
  await expect(configLeft.locator('[data-split-file][data-split-status="D"]'), '配置弹层左栏不应有删除文件').toHaveCount(0);
  // BUG-20261202-005 修订（EXPECT-05，取代 BUG-20261201-005 的「无文件的一笔也列出」）：进入逐笔容器的
  // 提交都带文件；夹具里「doc: 分析轮补充」这笔在配置分类下没有文件，不再列出，所以是一笔
  await expect(configLeft.locator('[data-split-commit]'), '配置弹层左栏应只列出有文件的一笔提交（无文件的 doc 提交不列出）').toHaveCount(1);
  // BUG-20261202-005 修订：文件行分成两行显示——第一行文件名 + 状态标记，第二行行数计数（原为同一行「文件名 （+1 −0）」）
  await expect(configLeft.locator('[data-split-file=".gitignore"]'), '左栏 .gitignore 文件行应带修改标记与行数').toHaveText('.gitignore修改（+1 −0）');
  await expect(configLeft.locator('[data-split-file="eslint.config.mjs"]'), '左栏 eslint.config.mjs 文件行应带修改标记与行数').toHaveText('eslint.config.mjs修改（+1 −1）');
  await expect(configLeft, '左栏应列 package.json 依赖项与彩色计数').toContainText('package.json');
  await expect(configLeft, '左栏应含彩色依赖计数').toContainText('新增 1');
  // 默认选中首文件（.gitignore 按路径序在前）：右栏显示其详情（git diff 配色行：+ 绿 / − 红）
  await expect(configLeft.locator('.case-tips-file').first(), '首文件应默认选中').toHaveClass(/active/);
  await expect(configRight, '右栏应默认显示首文件详情').toContainText('.gitignore');
  await expect(configRight.locator('.dv-line.add .dv-text'), '.gitignore 新增行应为绿色新增行').toContainText('dist');
  await expect(configRight.locator('.dv-line.add .dv-sign'), '新增行标记应为 +').toHaveText('+');
  // 点击左栏 eslint.config.mjs：右栏刷新为该文件详情（前一文件内容不再出现）
  await configLeft.locator('button', { hasText: 'eslint.config.mjs' }).click();
  await expect(configRight.locator('.dv-line.add .dv-text'), '点选后新增行内容刷新').toContainText('export default [{ rules: { eqeqeq: "error" } }];');
  await expect(configRight.locator('.dv-line.del .dv-text'), '点选后移除行内容刷新').toContainText('export default [];');
  await expect(configRight.locator('.dv-line.add'), '新增行应为单条（前一文件内容已切走）').toHaveCount(1);
  // git diff 计数配色：文件行 +N 绿 −M 红，组计数 新增绿/修改橙/删除红
  await expect(configLeft.locator('.case-tips-cadd').first(), '文件行 +N 应为绿色计数').toHaveText('+1');
  await expect(configLeft.locator('.case-tips-cdel').first(), '文件行 −M 应为红色计数').toHaveText('−0');
  // BUG-20261201-005：状态标记配色沿用组计数色板——修改橙（mid）
  await expect(configLeft.locator('[data-split-file][data-split-status="M"] .case-tips-count.mid'), '三个修改文件行的状态标记应为橙色「修改」').toHaveText(['修改', '修改', '修改']);
  // 点选 package.json 依赖项：右栏切为依赖明细（绿色新增行带版本与区块）
  await configLeft.locator('button', { hasText: 'package.json' }).click();
  await expect(configRight.locator('.dv-line.add .dv-text'), 'package.json 项右栏应为绿色新增依赖行').toContainText('demo-lib@^1.0.0（dependencies）');
  // 弹层尺寸恒定：右栏内容切换（单行/双行/依赖明细）不改变弹层高度与宽度
  const stableBox = await configTips.boundingBox();
  assert.ok(Math.abs(stableBox.height - tipsBox.height) < 1 && Math.abs(stableBox.width - tipsBox.width) < 1, `弹层尺寸应恒定不随内容变化，初始 ${tipsBox.width}×${tipsBox.height}，切换后 ${stableBox.width}×${stableBox.height}`);
  await configTips.locator('.close').click();
  await expect(f.page.locator('.case-tips-overlay'), '关闭后配置弹层应移除').toHaveCount(0);
  // 详情弹提示框：公开接口变更左右两栏（同配置弹层，用户口径）——左栏按文件净状态三组列文件
  //（次文本彩色接口计数），右栏为选中文件的接口明细 dv 行（新增 + 绿 / 修改 ± 灰注 / 删除 − 红，
  // ⚠ 徽标：入口外新增标非外部接口定义，入口内修改/删除标外部接口变更）；新增接口覆盖全部
  // 生产代码，修改/删除仅列举 package.json bin/exports/main 入口文件（point.mjs 经 exports
  // 指向入范围），i_ 不出现
  await changes.locator('[data-summary-tips="2"]').click();
  const apiTips = f.page.locator('.case-tips-overlay .case-tips');
  const apiLeft = apiTips.locator('.case-tips-split-left');
  const apiRight = apiTips.locator('.case-tips-split-right');
  await expect(apiTips, '公开接口弹层应加宽为宽版两栏').toHaveClass(/case-tips-wide/);
  // BUG-20261201-005：三组计数改为按文件行状态标记核对——入口外新文件为新增、入口文件为修改、没有删除
  await expect(apiLeft.locator('[data-split-file][data-split-status="A"]'), '左栏新增文件应为入口外新文件').toHaveText(/extra\.mjs/);
  await expect(apiLeft.locator('[data-split-file][data-split-status="M"]'), '左栏修改文件应为入口文件').toHaveText(/point\.mjs/);
  await expect(apiLeft.locator('[data-split-file][data-split-status="D"]'), '左栏不应有删除文件').toHaveCount(0);
  await expect(apiLeft.locator('[data-split-file][data-split-status="A"] .case-tips-count.ok'), '新增文件行的状态标记应为绿色「新增」').toHaveText('新增');
  await expect(apiLeft.locator('.case-tips-file').first(), '默认选中新增组首文件 extra.mjs').toHaveClass(/active/);
  await expect(apiRight, '右栏入口外新增接口为绿行').toContainText('extraFn');
  await expect(apiTips.locator('.case-tips-flag'), '入口外新增接口应高亮徽标').toHaveText(['⚠ 非外部接口定义']);
  await expect(apiTips, '顶部汇总应两段分列显著提示').toContainText('其中 1 个新增接口不在外部接口定义中，2 处修改/删除为外部接口变更（影响调用方）');
  // 点选入口文件 point.mjs：新增接口无标（入口内），修改接口 ± 注行标外部接口变更
  await apiLeft.locator('button', { hasText: 'point.mjs' }).click();
  await expect(apiRight, '入口文件新增接口不标').toContainText('pointFn');
  await expect(apiRight, '入口文件修改接口为 ± 注行').toContainText('base');
  // ⚠ 标注高亮徽标（非纯文本）：入口文件修改行（新增行不标）
  await expect(apiTips.locator('.case-tips-flag'), '入口文件修改标注应高亮徽标呈现').toHaveText(['⚠ 外部接口变更', '⚠ 外部接口变更']);
  // 关闭按钮沿用既有 ✕ 图标口径（icon-btn，与抽屉/面板关闭一致），不用文字按钮
  await expect(apiTips.locator('.close'), '关闭按钮应为 icon-btn ✕ 图标').toHaveClass(/icon-btn/, { timeout: 5000 });
  await expect(apiTips.locator('.close'), '关闭按钮应用 ✕ 图标而非文字').toHaveText('✕');
  // 单文件复制：接口明细（含 ⚠ 标注）入剪贴板，供粘贴给 Agent 进一步修改
  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  // BUG-20261203-002 修订：复制入口从右栏移到弹层标题行（关闭按钮左侧）并改为图标，点击位置随之迁移
  await apiTips.locator('.case-tips-head [data-split-copy]').click();
  const copiedModify = await i_clipboard(f); // REQ-20261208-005：读取经剪贴板门面透传读真实剪贴板
  assert.match(copiedModify, /【公开接口变更】scripts\/lib\/point\.mjs（新增 2 · 修改 2 · 删除 0）\n\+ pointFn\n\+ t_probeFixture\n± base ⚠ 外部接口变更\n± default ⚠ 外部接口变更/, '单文件复制应含接口明细全文（入口文件新增不标、修改标 ⚠）');
  assert.doesNotMatch(await apiTips.textContent(), /i_pointHelper/, 'i_ 包内协作导出不入公开接口弹层');
  await apiTips.locator('.close').click();
  await expect(f.page.locator('.case-tips-overlay'), '关闭后弹层应移除').toHaveCount(0);
  // 测试用例变更弹层：左右两栏（同配置弹层）——BUG-20261201-005：左栏由「文件状态三组（新增组
  // 默认折叠）」改为按提交时间线列出该笔提交下的测试文件（文件行带状态标记，彩色双计数；
  // 代码有变更的测试文件一律入统计，零计数行标注「标题无变化·实现有变更」），默认选中首笔
  // 提交的首个文件；右栏为选中文件的全量代码变更点（行级 diff：+ 绿 / − 红）
  await changes.locator('[data-summary-tips="1"]').click();
  const testTips = f.page.locator('.case-tips-overlay .case-tips');
  const testLeft = testTips.locator('.case-tips-split-left');
  const testRight = testTips.locator('.case-tips-split-right');
  await expect(testTips, '用例弹层应加宽为宽版两栏').toHaveClass(/case-tips-wide/);
  // 同配置弹层口径（BUG-20261202-005 修订，EXPECT-05）：测试分类下第二笔（doc）没有文件，不列出，只有一笔
  await expect(testLeft.locator('[data-split-commit]'), '左栏应只列出有文件的一笔提交（无文件的 doc 提交不列出）').toHaveCount(1);
  await expect(testLeft.locator('[data-split-file][data-split-status="A"]'), '左栏新增文件应为新测试文件').toHaveText(/extra\.test\.mjs/);
  await expect(testLeft.locator('[data-split-file][data-split-status="M"]'), '左栏修改文件应为存量测试文件与无标题变化文件').toHaveText([/demo\.test\.mjs/, /muted-helper\.mjs/]);
  await expect(testLeft.locator('[data-split-file][data-split-status="D"]'), '左栏删除文件应为删除的测试文件').toHaveText(/gone-helper\.mjs/);
  await expect(testLeft.locator('[data-split-file][data-split-status="D"] .case-tips-count.warn'), '删除文件行的状态标记应为红色「删除」').toHaveText('删除');
  await expect(testLeft, '零计数行应标注实现有变更').toContainText('muted-helper.mjs');
  await expect(testLeft, '零计数标注文案应呈现').toContainText('标题无变化·实现有变更');
  await expect(testLeft.locator('button', { hasText: 'demo.test.mjs' }), '默认应选中修改组首项（检视重点）').toHaveClass(/active/);
  await expect(testRight, '右栏默认展示修改文件 diff').toContainText('test("新增的演示用例"');
  await testLeft.locator('button', { hasText: 'extra.test.mjs' }).click();
  await expect(testRight, '展开新增组点选后右栏为其 diff').toContainText('test("额外的演示用例"');
  await testLeft.locator('button', { hasText: 'muted-helper.mjs' }).click();
  await expect(testRight, '零标题文件右栏展示真实实现变更行').toContainText('export const mutedB = 2;');
  await expect(testRight, '含围栏的 diff 行完整呈现（payload 转义不截断弹层解析）').toContainText('```code-ref-js');
  await testLeft.locator('button', { hasText: 'gone-helper.mjs' }).click();
  await expect(testRight, '删除文件右栏展示被删代码行').toContainText('export const goneA = 1;');
  await f.page.locator('.case-tips-overlay .close').click();
  await expect(f.page.locator('.case-tips-overlay'), '关闭后弹层应移除').toHaveCount(0);
  // dev-changes.md 工件仍保留完整明细清单（人类可读），i_ 不单列
  assert.doesNotMatch(devChangesText, /i_pointHelper/, 'i_ 包内协作导出不属公开接口（随文件归其它代码变更，不单列）');
  assert.match(devChangesText, /## 界面数据[\s\S]*```dev-changes-json/, 'md 末尾应附界面弹层数据围栏');

  // 预期 4：分析轮规格差异可见，其他代码和无条目编号的基线不进入分类。
  const reportText = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/dev-changes.md`);
  assert.doesNotMatch(reportText, /## 其它代码变更|## 排除的分析/, '检视报告 md 不设其它/排除小节');
  assert.doesNotMatch(JSON.stringify(devChangesText), /"other":\[|"excludedCommits":\[?/, 'payload 不携带 other/excludedCommits');
  const analysisCommit = f.environment.git.i_log().find(commit => commit.subject === `doc: 分析轮补充 ${a.id}`);
  assert.ok(reportText.includes(analysisCommit.hash.slice(0, 7)), '落盘报告应标明分析轮 README 的提交编号');
  await changes.locator('.report-row').filter({ hasText: '需求说明文档变更' }).getByRole('button', { name: '详情' }).click();
  await expect(f.page.getByRole('dialog'), '需求说明详情应展示分析轮的提交主题').toContainText('分析轮补充');
  await f.page.getByRole('dialog').getByRole('button', { name: '关闭' }).click();
  assert.doesNotMatch(reportText, /不含单号/, '不含单号的提交不应入报告');
  assert.match(reportText, /## 配置变更[\s\S]*eslint\.config\.mjs/, '配置变更应归档 eslint.config.mjs');
  assert.match(reportText, /## 配置变更[\s\S]*package\.json 新增依赖：demo-lib@\^1\.0\.0/, '依赖明细应并入配置变更小节归档（带版本）');
  assert.match(reportText, /## 测试用例变更[\s\S]*demo\.test\.mjs/, '测试用例变更应归档测试文件');
  assert.match(reportText, /## 公开接口变更[\s\S]*新增接口 pointFn/, '公开接口变更应含新增接口');
  assert.match(reportText, /## 公开接口变更[\s\S]*修改接口 base、default/, '公开接口变更应含实现变更的同名接口与聚合对象 default（入口文件经 exports 指向入列举范围）');
  assert.match(reportText, /新增接口 extraFn · [0-9a-f]+ · ⚠ 1 个新增接口不在外部接口定义中/, '入口外新增应在 md 标注非外部接口');
  assert.match(reportText, /修改接口 base、default · [0-9a-f]+ · ⚠ 2 处外部接口变更/, '入口文件修改应在 md 标注外部接口变更');

  // 预期 5：dev-changes.md 落条目目录并留痕提交（pathspec 仅该文件）
  const reportPath = `${f_itemDirectory(a)}/dev-changes.md`;
  assert.ok(f.environment.fs.exists(reportPath), '开发代码变更报告应落条目目录');
  const changeCommit = f.environment.git.i_log().filter(c => c.subject === `doc: 开发代码变更报告 ${a.id}`).pop();
  assert.ok(changeCommit, '开发代码变更报告应留痕提交');
  assert.deepEqual(changeCommit.paths, [`agent-team-board/data/requirements/${a.id}/dev-changes.md`], '留痕提交 pathspec 应仅报告文件');
  assert.equal(liteFs.t_isPassthrough(reportPath), false, '报告路径必须属于内存域');
  // 预期 6：两块平铺不折叠（用户口径去掉折叠显示）——块为普通 section、无 summary 折叠结构，
  // 内容直接可见
  // 摘要区重新渲染后两块才在 DOM 里：先等两块的内容可见，再读结构（直接读会在渲染完成前读到空）
  await expect(f.page.locator('#reportSummary [data-summary-block="changes"] .report-list'), '内容平铺直接可见').toBeVisible();
  await expect(f.page.locator('#reportSummary [data-summary-block="runs"] .report-list, #reportSummary [data-summary-block="runs"] .coverage-report').first(), '覆盖率内容平铺直接可见').toBeVisible();
  const blockShapes = await f.page.locator('#reportSummary [data-summary-block]').evaluateAll((els) => els.map((el) => `${el.tagName}:${el.querySelectorAll(':scope > summary').length}`));
  assert.deepEqual(blockShapes, ['SECTION:0', 'SECTION:0'], `两块应为平铺 section 且无 summary：${blockShapes.join(' / ')}`);
  // 预期 7：顶部生成时间行随界面语言翻译（动态词条：时间插值）——切英文译文、切回中文还原
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切换后界面语言为英文').toHaveAttribute('lang', 'en');
  await expect(f.page.locator('#reportSummary [data-summary-meta]'), '英文界面生成时间行应翻译').toHaveText(/^Review report generated at: \d{2}-\d{2} \d{2}:\d{2}$/);
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), '切回后界面语言为中文').toHaveAttribute('lang', 'zh-CN');
  await expect(f.page.locator('#reportSummary [data-summary-meta]'), '切回中文生成时间行应还原').toHaveText(/^检视报告生成时间：\d{2}-\d{2} \d{2}:\d{2}$/);
});

/** 场景：生成中途切换到其他条目——完成不跨条目跳转。
 * 输入：【文件】两个条目（条目1待测试）；【界面】条目1点「代码检视」（覆盖率命令挂起）→
 * 生成中打开条目2详情 → 放行命令完成生成 → 重新打开条目1。
 * 预期：条目2详情的摘要区不被条目1的生成结果刷新（仅当仍停留生成条目详情才刷新）；
 * 重新打开条目1按钮恢复可用（忙态已随生成完成清除）。BUG-20261202-005：「代码检视」页签已去掉。
 * 单号：REQ-20261031-001。 */
test('SC-ITEM-REPORT-02 生成完成不跨条目跳转', async function testItemReportNoCrossJump(t) {
  // 输入：条目1待测试（引用 demo 用例，生成挂起中）、条目2默认态；生成中切换到条目2详情
  const casesMd = ['# 测试用例', '', '```code-ref-js', JSON.stringify({ path: f_DEMO_TEST_FILE, method: 'passCase' }, null, 2), '```', ''].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-11-21T00:00:00.000Z', docs: { 'test-cases.md': casesMd } });
  const b = i_item(2);
  const f = await f_openReqBoard(t, f_boardData({ items: [a, b], seed(fs) {
    fs.writeFileSync(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, f_DEMO_SOURCE);
    fs.writeFileSync(`${f_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: {} }, null, 2) + '\n');
  } }));
  let f_releaseCoverage;
  f.commandOutputs.gate = { entered() {}, wait: new Promise((r) => { f_releaseCoverage = r; }), release() {} };
  f.commandOutputs.coverage = { status: 0, stdout: [
    'TAP version 13', 'ok 1 - 通过用例α',
    '# tests 1', '# pass 1', '# fail 0',
    '# start of coverage report',
    '# file                     | line % | branch % | funcs % | uncovered lines',
    '# -------------------------|--------|----------|---------|----------------',
    '# all files                | 100.00 | 100.00   | 100.00  |',
    '# end of coverage report', '',
  ].join('\n'), stderr: '' };
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f.page.locator('#drawer [data-report-gen]').click();
  // 生成中证据：开发代码变更先落盘留痕，覆盖率命令仍被 gate 挂起（POST 在途）
  await expect.poll(() => f.environment.git.i_log().some((c) => c.subject === `doc: 开发代码变更报告 ${a.id}`), { timeout: 15000, message: '生成中途应已落盘开发代码变更留痕' }).toBe(true);
  await i_lane(f, 'submitted'); // 条目2在已上报泳道：切泳道后行可见方可打开详情
  await i_openItem(f, b.id);
  await expect(f.page.locator('#drawer [data-tab="info"]'), '生成中打开条目2应停留基本信息').toHaveClass(/active/);
  // 放行完成生成：刷新仅限仍停留生成条目详情——条目2不得被跨条目刷新摘要区
  f_releaseCoverage();
  // 覆盖率命令已消费并完成：覆盖率留痕提交出现（证明 gate 真实挂起过、生成真实跑完）
  await expect.poll(() => f.environment.git.i_log().some((c) => c.subject === `doc: 测试覆盖率报告 ${a.id}`), { timeout: 15000, message: '放行后覆盖率生成应完成并留痕' }).toBe(true);
  await expect(f.page.locator('#drawer [data-tab="info"]'), '完成后条目2仍应停留在基本信息').toHaveClass(/active/, { timeout: 10000 });
  assert.equal(await f.page.locator('#drawer [data-report-gen]').count(), 0, '条目2不是待测试条目，不得出现「代码检视」按钮');
  assert.deepEqual(await f.page.locator('#reportSummary .report-row').allTextContents(), [], '条目2没有检视报告，不得被条目1迟到的生成结果刷新出摘要');
  // 重新打开条目1：按钮恢复可用（忙态已随生成完成清除，迟到的刷新不跨条目补发）
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await expect(f.page.locator('#drawer [data-report-gen]'), '重新打开后按钮应恢复可用').toBeEnabled({ timeout: 15000 });
});
