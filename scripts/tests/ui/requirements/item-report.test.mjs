// REQ-20261031-001 测试报告：基本信息「测试」按钮一键生成两块报告并切到「测试报告」页签。
// 第一块测试用例评审（先统计、后覆盖率，真实生成管线）；第二块代码变更评审（关联提交
// 四类归档：配置/依赖/测试用例/公开接口，排除分析/文档轮 doc 提交）。命令经 litenvi 钩子
// 预置输出，数据与 git 均在内存卷。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import { i_openReqBoard as openBaseBoard, i_boardData as baseBoardData, i_item, i_itemDirectory as baseItemDirectory } from '../../lib/lite-board.mjs';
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

/** 场景：待测试条目（开发中且 Agent 已上报）的基本信息出现「测试」按钮，一键生成测试报告
 * ——开发代码变更四类归档（排除分析/文档轮）、覆盖率报告落盘留痕，完成后自动切到
 * 「测试报告」页签两块呈现。
 * 输入：【文件】JS 项目与引用 demo 用例的 test-cases.md；【Git】基线 chore 提交（不含单号）、
 * 一条 feat 提交同时变更配置/依赖/公开接口/测试用例并新增测试与生产文件、一条分析轮 doc 提交；
 * 【界面】待确认泳道打开条目，点击「测试」。
 * 预期：自动切页签且两块标题齐备；覆盖率表呈现；变更报告含配置（eslint.config.mjs）、
 * 依赖（新增 demo-lib，并入配置变更分类）、测试用例（demo.test.mjs）、公开接口（新增导出 pointFn/extraFn、
 * 修改导出 base/default）；测试用例详情弹层按新增/修改/删除三组拆分（新文件归新增组、
 * 存量文件归修改组、删除文件仅列路径）；公开接口详情弹层按导出（函数/变量，含 default）
 * 粒度三组拆分，入口之外模块导出与 t_ 均行内 ⚠ 并顶部汇总提示；
 * 分析轮 doc 提交列入排除清单；dev-changes.md 落条目目录并留痕提交（pathspec 仅该文件）。
 * 单号：REQ-20261031-001。 */
test('SC-ITEM-REPORT-01 一键生成测试报告两块并切页签', async function testItemReportGeneration(t) {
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
    // 无用例标题的工具文件：修改组「用例标题无变化」标注与删除组仅列路径的分组素材
    fs.writeFileSync(`${f_PROJECT_ROOT}/scripts/tests/muted-helper.mjs`, 'export const mutedA = 1;\n');
    fs.writeFileSync(`${f_PROJECT_ROOT}/scripts/tests/gone-helper.mjs`, 'export const goneA = 1;\n');
  } }));
  // 本单开发提交（feat，主题含单号）：四类变更各一（条目创建由看板自动 doc 留痕，天然构成排除素材）
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: './scripts/atb.mjs' }, exports: { './lib/point.mjs': './scripts/lib/point.mjs' }, dependencies: { 'demo-lib': '^1.0.0' } }, null, 2) + '\n');
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/eslint.config.mjs`, 'export default [{ rules: { eqeqeq: "error" } }];\n');
  // .gitignore 追加一行（git 播种会自动追加 runtime 忽略项，整文件覆写会误删成 −1）
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/.gitignore`, `${f.environment.fs.readTextFile(`${f_PROJECT_ROOT}/.gitignore`)}dist\n`);
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/scripts/lib/point.mjs`, 'export const base = 2;\n\nexport function pointFn(n) {\n  return n + 1;\n}\n\nexport function i_pointHelper(n) {\n  return n - 1;\n}\n\nexport const t_probeFixture = 1;\n\nexport default { base, pointFn };\n');
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/${f_DEMO_TEST_FILE}`, `${f_DEMO_SOURCE}\nexport function probeCase() {}\n\ntest("新增的演示用例", () => {\n  assert.ok(true);\n});\n`);
  // 新增文件（A 净状态）：弹层三组拆分的「新增」组素材（新测试文件 + 新生产导出）
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/scripts/tests/extra.test.mjs`, 'import { test } from \'node:test\';\nimport assert from \'node:assert/strict\';\n\ntest("额外的演示用例", () => {\n  assert.ok(true);\n});\n');
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/scripts/lib/extra.mjs`, 'export function extraFn(n) {\n  return n * 2;\n}\n');
  // 修改无用例标题的工具文件（M + 无标题增减）、删除基线工具文件（D + 无标题增减）
  f.environment.fs.writeTextFile(`${f_PROJECT_ROOT}/scripts/tests/muted-helper.mjs`, 'export const mutedA = 1;\n\nexport const mutedB = 2;\n');
  liteFs.rmSync(`${f_PROJECT_ROOT}/scripts/tests/gone-helper.mjs`);
  const addResult = f.environment.git.i_run(['add', 'package.json', 'eslint.config.mjs', '.gitignore', 'scripts/lib/point.mjs', f_DEMO_TEST_FILE, 'scripts/tests/extra.test.mjs', 'scripts/lib/extra.mjs', 'scripts/tests/muted-helper.mjs', 'scripts/tests/gone-helper.mjs']);
  const statusProbe = f.environment.git.i_run(['status', '--porcelain']);
  assert.equal(addResult.status, 0, `开发变更暂存应成功：${addResult.stderr || addResult.stdout} · 状态：${statusProbe.stdout}`);
  const commitResult = f.environment.git.i_run(['commit', '-m', `feat: 开发变更样本 ${a.id}`]);
  assert.equal(commitResult.status, 0, `开发提交应成功：${commitResult.stderr || commitResult.stdout} · 状态：${statusProbe.stdout}`);
  // 分析轮 doc 提交（主题含单号，仅条目目录文档）：应被排除
  f.environment.fs.writeTextFile(`${f_itemDirectory(a)}/README.md`, '# 条目（分析轮补充）\n');
  f.environment.git.i_run(['add', `agent-team-board/data/requirements/${a.id}/README.md`]);
  assert.equal(f.environment.git.i_run(['commit', '-m', `doc: 分析轮补充 ${a.id}`]).status, 0, '分析轮提交应成功');
  f.commandOutputs.coverage = { status: 0, stdout: [
    'TAP version 13', 'ok 1 - 通过用例α',
    '# tests 1', '# pass 1', '# fail 0',
    '# start of coverage report',
    '# file                     | line % | branch % | funcs % | uncovered lines',
    '# -------------------------|--------|----------|---------|----------------',
    '#   demo.test.mjs           | 90.00  | 80.00    | 70.00   | 3',
    '# all files                | 90.00  | 80.00    | 70.00   |',
    '# end of coverage report', '',
  ].join('\n'), stderr: '' };

  // 输入：待确认泳道打开条目基本信息，点击「测试」按钮
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  const genBtn = f.page.locator('#drawer [data-report-gen]');
  await expect(genBtn, '待测试条目基本信息应提供「代码评审」按钮').toHaveText('代码评审');
  await expect(genBtn, '样式应与操作按钮同族（次级强调 accent）').toHaveClass(/accent/);
  // 覆盖率命令挂起替身：制造生成中途窗口（开发代码变更先落盘留痕，覆盖率命令等待放行）
  let f_releaseCoverage;
  f.commandOutputs.gate = { entered() {}, wait: new Promise((r) => { f_releaseCoverage = r; }) };
  await genBtn.click();
  // 生成中重新打开同一详情：openDrawer 整体重建抽屉——忙态须随重建保留（此前只写在旧按钮
  // 节点上，重建后按钮看似恢复「代码评审」，用户误判已完成且迟迟不自动跳页签）
  await i_openItem(f, a.id);
  const busyBtn = f.page.locator('#drawer [data-report-gen]');
  await expect(busyBtn, '生成中重建详情后按钮忙态应保留').toHaveText('评审中…');
  await expect(busyBtn, '生成中按钮应禁用防重复点击').toBeDisabled();
  f_releaseCoverage();

  // 预期 1：生成完成（按钮文案恢复「代码评审」且可用），随后自动切到「代码评审」页签
  await expect(genBtn, '生成完成后按钮文案应恢复').toHaveText('代码评审', { timeout: 20000 });
  await expect(genBtn, '生成完成后按钮恢复可用').toBeEnabled();
  await expect(f.page.locator(i_drawerTab('coverage')), '完成后应切到测试报告页签').toHaveClass(/active/, { timeout: 30000 });
  await expect(f.page.locator('#docView [data-report-block="runs"] summary'), '第一块标题').toHaveText('测试用例评审');
  await expect(f.page.locator('#docView [data-report-block="changes"] summary'), '第二块标题').toHaveText('代码变更评审');

  // 预期 2：第一块先统计（用例总数/通过）、后覆盖率情况（真实生成管线产物）
  await expect(f.page.locator('#docView [data-report-block="runs"]'), '统计节先于覆盖率节').toContainText('用例统计');
  await expect(f.page.locator('#docView [data-report-block="runs"]'), '统计应含通过计数').toContainText('通过：1');
  await expect(f.page.locator('#docView [data-report-block="runs"] .coverage-report pre').first(), '覆盖率表应呈现').toContainText('# start of coverage report');

  // 预期 3：第二块为聚合摘要行（分类 · 数量 + 「详情」弹提示框展示变更内容）
  const devChangesText = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/dev-changes.md`);
  assert.match(devChangesText, /```dev-changes-json\n\{/, 'md 末尾应附界面弹层数据围栏');
  const changes = f.page.locator('#docView [data-report-block="changes"] .report-list');
  await expect(changes.locator('.report-row'), '五行分类摘要（依赖变更并入配置变更）').toHaveCount(5);
  // 详情弹提示框：配置变更左右两栏——左栏按新增/修改/删除三组列文件统计（可点选），右栏显示
  // 选中文件的行级增删（+新增/−移除），点击左栏文件即刷新右栏
  await changes.locator('[data-report-tips="0"]').click();
  const configTips = f.page.locator('.case-tips-overlay .case-tips');
  const configLeft = configTips.locator('.case-tips-split-left');
  const configRight = configTips.locator('.case-tips-split-right');
  // 弹层加宽（宽版类）且左栏 1/3 右栏 2/3：宽度比例实测锁定
  await expect(configTips, '配置弹层应加宽为宽版').toHaveClass(/case-tips-wide/);
  const leftBox = await configLeft.boundingBox();
  const rightBox = await configRight.boundingBox();
  assert.ok(leftBox && rightBox, '两栏应渲染出可测盒子');
  assert.ok(Math.abs(leftBox.width / rightBox.width - 0.5) < 0.08, `左栏应约为右栏一半（1/3 : 2/3），实际 ${leftBox.width}/${rightBox.width}`);
  assert.ok(leftBox.width + rightBox.width > 900, `宽版弹层内容总宽应 >900px，实际 ${leftBox.width + rightBox.width}`);
  // 弹层加高（最小 72vh）：两栏随弹层等高拉伸
  const tipsBox = await configTips.boundingBox();
  assert.ok(tipsBox.height > 450, `宽版弹层应加高（>450px），实际 ${tipsBox.height}`);
  assert.ok(Math.abs(leftBox.height - rightBox.height) < 4, `两栏应等高拉伸，实际 ${leftBox.height}/${rightBox.height}`);
  await expect(configLeft, '配置弹层左栏新增组空态应显式呈现').toContainText('新增（0）');
  await expect(configLeft, '配置弹层左栏修改组应含两配置文件与 package.json 依赖项').toContainText('修改（3）');
  await expect(configLeft, '左栏应列 .gitignore 与行数').toContainText('.gitignore （+1 −0）');
  await expect(configLeft, '左栏应列 eslint.config.mjs 与行数').toContainText('eslint.config.mjs （+1 −1）');
  await expect(configLeft, '左栏应列 package.json 依赖项与彩色计数').toContainText('package.json');
  await expect(configLeft, '左栏应含彩色依赖计数').toContainText('新增 1');
  await expect(configLeft, '配置弹层左栏删除组空态应显式呈现').toContainText('删除（0）');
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
  await expect(configLeft.locator('.case-tips-count.mid').first(), '修改组计数应为橙色').toHaveText('（3）');
  await expect(configLeft.locator('.case-tips-count.warn').first(), '删除组计数应为红色').toHaveText('（0）');
  // 点选 package.json 依赖项：右栏切为依赖明细（绿色新增行带版本与区块）
  await configLeft.locator('button', { hasText: 'package.json' }).click();
  await expect(configRight.locator('.dv-line.add .dv-text'), 'package.json 项右栏应为绿色新增依赖行').toContainText('demo-lib@^1.0.0（dependencies）');
  // 弹层尺寸恒定：右栏内容切换（单行/双行/依赖明细）不改变弹层高度与宽度
  const stableBox = await configTips.boundingBox();
  assert.ok(Math.abs(stableBox.height - tipsBox.height) < 1 && Math.abs(stableBox.width - tipsBox.width) < 1, `弹层尺寸应恒定不随内容变化，初始 ${tipsBox.width}×${tipsBox.height}，切换后 ${stableBox.width}×${stableBox.height}`);
  await configTips.locator('.close').click();
  await expect(f.page.locator('.case-tips-overlay'), '关闭后配置弹层应移除').toHaveCount(0);
  // 详情弹提示框：公开接口变更按接口（函数/变量，含 default）粒度三组拆分——新增接口覆盖
  // 全部生产代码（入口外标 ⚠ 非外部接口定义），修改/删除接口仅列举 package.json
  // bin/exports/main 入口文件（point.mjs 经 exports 指向入范围），入口内修改标 ⚠ 外部
  // 接口变更，i_ 不出现
  await changes.locator('[data-report-tips="2"]').click();
  const apiTips = f.page.locator('.case-tips-overlay .case-tips');
  await expect(apiTips, '公开接口弹层新增组应按接口粒度计数').toContainText('新增接口（3）');
  await expect(apiTips, '新增组入口外新文件函数应标非外部接口').toContainText('- extraFn（scripts/lib/extra.mjs） ⚠ 非外部接口定义');
  await expect(apiTips, '新增组入口文件（exports 指向）新函数不标').toContainText('- pointFn（scripts/lib/point.mjs）');
  await expect(apiTips, '新增组入口文件 t_ 成员变量不标').toContainText('- t_probeFixture（scripts/lib/point.mjs）');
  await expect(apiTips, '公开接口弹层修改组应按接口粒度计数').toContainText('修改接口（2）');
  await expect(apiTips, '入口文件修改接口应标外部接口变更').toContainText('- base（scripts/lib/point.mjs） ⚠ 外部接口变更');
  await expect(apiTips, '入口文件聚合对象修改应标外部接口变更').toContainText('- default（scripts/lib/point.mjs） ⚠ 外部接口变更');
  await expect(apiTips, '公开接口弹层删除组空态应显式呈现').toContainText('删除接口（0）');
  await expect(apiTips, '顶部汇总应两段分列显著提示').toContainText('其中 1 个新增接口不在外部接口定义中，2 处修改/删除为外部接口变更（影响调用方）');
  // ⚠ 标注高亮徽标（非纯文本）：入口外新增 + 入口文件修改各就各位
  await expect(apiTips.locator('.case-tips-flag'), '入口外新增与入口内修改标注应高亮徽标呈现').toHaveText(['⚠ 非外部接口定义', '⚠ 外部接口变更', '⚠ 外部接口变更']);
  // 关闭按钮沿用既有 ✕ 图标口径（icon-btn，与抽屉/面板关闭一致），不用文字按钮
  await expect(apiTips.locator('.close'), '关闭按钮应为 icon-btn ✕ 图标').toHaveClass(/icon-btn/, { timeout: 5000 });
  await expect(apiTips.locator('.close'), '关闭按钮应用 ✕ 图标而非文字').toHaveText('✕');
  // 每组独立复制：组标题 + 全文行（含 ⚠ 标注）入剪贴板，供粘贴给 Agent 进一步修改
  await f.page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await apiTips.locator('[data-tips-copy="新增接口"]').click();
  const copied = await f.page.evaluate(() => navigator.clipboard.readText());
  assert.match(copied, /【公开接口变更】\n新增接口（3）\n- extraFn（scripts\/lib\/extra\.mjs） ⚠ 非外部接口定义\n- pointFn（scripts\/lib\/point\.mjs）\n- t_probeFixture（scripts\/lib\/point\.mjs）/, '新增接口组复制应含组标题与全文（入口文件新增不标）');
  assert.doesNotMatch(copied, /修改接口|删除接口/, '单组复制不得夹带其他分组');
  await apiTips.locator('[data-tips-copy="修改接口"]').click();
  const copiedModify = await f.page.evaluate(() => navigator.clipboard.readText());
  assert.match(copiedModify, /【公开接口变更】\n修改接口（2）\n- base（scripts\/lib\/point\.mjs） ⚠ 外部接口变更\n- default（scripts\/lib\/point\.mjs） ⚠ 外部接口变更/, '修改接口组复制应含组标题与全文（入口文件修改标 ⚠）');
  assert.doesNotMatch(await apiTips.textContent(), /i_pointHelper/, 'i_ 包内协作导出不入公开接口弹层');
  await apiTips.locator('.close').click();
  await expect(f.page.locator('.case-tips-overlay'), '关闭后弹层应移除').toHaveCount(0);
  // 测试用例变更弹层：左右两栏（同配置弹层）——左栏按文件状态三组列测试文件（彩色用例计数），
  // 右栏为选中文件的用例标题增删（绿增/红删）；修改文件无标题变化给注、删除文件给无用例注
  await changes.locator('[data-report-tips="1"]').click();
  const testTips = f.page.locator('.case-tips-overlay .case-tips');
  const testLeft = testTips.locator('.case-tips-split-left');
  const testRight = testTips.locator('.case-tips-split-right');
  await expect(testTips, '用例弹层应加宽为宽版两栏').toHaveClass(/case-tips-wide/);
  await expect(testLeft, '左栏新增组应含新测试文件').toContainText('新增（1）');
  await expect(testLeft, '左栏修改组应含存量测试文件').toContainText('修改（2）');
  await expect(testLeft, '左栏删除组应含删除测试文件').toContainText('删除（1）');
  await expect(testLeft.locator('.case-tips-file').first(), '首个可见项（新增组 extra.test.mjs）应默认选中').toHaveClass(/active/);
  await expect(testRight.locator('.dv-line.add .dv-text'), '右栏应为绿色新增用例标题行').toContainText('额外的演示用例');
  await testLeft.locator('button', { hasText: 'demo.test.mjs' }).click();
  await expect(testRight.locator('.dv-line.add .dv-text'), '点选 demo 后右栏刷新为其新增标题').toContainText('新增的演示用例');
  await testLeft.locator('button', { hasText: 'muted-helper.mjs' }).click();
  await expect(testRight.locator('.dv-line.note'), '修改文件无标题变化应给注').toContainText('（用例标题无变化）');
  await testLeft.locator('button', { hasText: 'gone-helper.mjs' }).click();
  await expect(testRight.locator('.dv-line.note'), '删除文件应给无用例标题变更注').toContainText('（无用例标题变更）');
  await f.page.locator('.case-tips-overlay .close').click();
  await expect(f.page.locator('.case-tips-overlay'), '关闭后弹层应移除').toHaveCount(0);
  // dev-changes.md 工件仍保留完整明细清单（人类可读），i_ 不单列
  assert.doesNotMatch(devChangesText, /i_pointHelper/, 'i_ 包内协作导出不属公开接口（随文件归其它代码变更，不单列）');
  assert.match(devChangesText, /## 界面数据[\s\S]*```dev-changes-json/, 'md 末尾应附界面弹层数据围栏');

  // 预期 4：分析轮 doc 提交排除——列入排除清单弹层与 md 工件；基线 chore（不含单号）不入关联提交
  await changes.locator('[data-report-tips="4"]').click();
  await expect(f.page.locator('.case-tips-overlay .case-tips'), '排除清单弹层应列出分析轮提交').toContainText(`doc: 分析轮补充 ${a.id}`);
  await f.page.locator('.case-tips-overlay .close').click();
  const reportText = f.environment.fs.readTextFile(`${f_itemDirectory(a)}/dev-changes.md`);
  assert.doesNotMatch(reportText, /不含单号/, '不含单号的提交不应入报告');
  assert.match(reportText, /## 配置变更[\s\S]*eslint\.config\.mjs/, '配置变更应归档 eslint.config.mjs');
  assert.match(reportText, /## 配置变更[\s\S]*package\.json 新增依赖：demo-lib@\^1\.0\.0/, '依赖明细应并入配置变更小节归档（带版本）');
  assert.match(reportText, /## 测试用例变更[\s\S]*demo\.test\.mjs/, '测试用例变更应归档测试文件');
  assert.match(reportText, /## 公开接口变更[\s\S]*新增接口 pointFn/, '公开接口变更应含新增接口');
  assert.match(reportText, /## 公开接口变更[\s\S]*修改接口 base、default/, '公开接口变更应含实现变更的同名接口与聚合对象 default（入口文件经 exports 指向入列举范围）');
  assert.match(reportText, /新增接口 extraFn · [0-9a-f]+ · ⚠ 1 个新增接口不在外部接口定义中/, '入口外新增应在 md 标注非外部接口');
  assert.match(reportText, /修改接口 base、default · [0-9a-f]+ · ⚠ 2 处外部接口变更/, '入口文件修改应在 md 标注外部接口变更');
  assert.match(reportText, /## 排除的分析\/文档轮提交[\s\S]*doc: 分析轮补充/, '排除清单应含分析轮提交');

  // 预期 5：dev-changes.md 落条目目录并留痕提交（pathspec 仅该文件）
  const reportPath = `${f_itemDirectory(a)}/dev-changes.md`;
  assert.ok(f.environment.fs.exists(reportPath), '开发代码变更报告应落条目目录');
  const changeCommit = f.environment.git.i_log().filter(c => c.subject === `doc: 开发代码变更报告 ${a.id}`).pop();
  assert.ok(changeCommit, '开发代码变更报告应留痕提交');
  assert.deepEqual(changeCommit.paths, [`agent-team-board/data/requirements/${a.id}/dev-changes.md`], '留痕提交 pathspec 应仅报告文件');
  assert.equal(liteFs.t_isPassthrough(reportPath), false, '报告路径必须属于内存域');
  // 预期 6：两块支持折叠——点击第二块 summary 收起（open 属性移除），再点展开内容保留
  const changesBlock = f.page.locator('#docView [data-report-block="changes"]');
  await changesBlock.locator('summary').click();
  await expect(changesBlock, '收起后 details 应移除 open').not.toHaveAttribute('open', '');
  await changesBlock.locator('summary').click();
  await expect(changesBlock, '再展开应恢复 open').toHaveAttribute('open', '');
  await expect(changesBlock.locator('.report-list'), '展开后内容保留').toBeVisible();
});

/** 场景：生成中途切换到其他条目——完成不跨条目跳转。
 * 输入：【文件】两个条目（条目1待测试）；【界面】条目1点「代码评审」（覆盖率命令挂起）→
 * 生成中打开条目2详情 → 放行命令完成生成 → 重新打开条目1。
 * 预期：条目2详情不被自动切到「代码评审」页签（仅当仍停留生成条目详情才切换）；
 * 重新打开条目1按钮恢复可用（忙态已随生成完成清除）。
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
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  await f.page.locator('#drawer [data-report-gen]').click();
  // 生成中证据：开发代码变更先落盘留痕，覆盖率命令仍被 gate 挂起（POST 在途）
  await expect.poll(() => f.environment.git.i_log().some((c) => c.subject === `doc: 开发代码变更报告 ${a.id}`), { timeout: 15000, message: '生成中途应已落盘开发代码变更留痕' }).toBe(true);
  await i_lane(f, 'submitted'); // 条目2在已上报泳道：切泳道后行可见方可打开详情
  await i_openItem(f, b.id);
  await expect(f.page.locator('#drawer [data-tab="info"]'), '生成中打开条目2应停留基本信息').toHaveClass(/active/);
  // 放行完成生成：自动切换仅限仍停留生成条目详情——条目2不得被跨条目切页签
  f_releaseCoverage();
  // 覆盖率命令已消费并完成：覆盖率留痕提交出现（证明 gate 真实挂起过、生成真实跑完）
  await expect.poll(() => f.environment.git.i_log().some((c) => c.subject === `doc: 测试覆盖率报告 ${a.id}`), { timeout: 15000, message: '放行后覆盖率生成应完成并留痕' }).toBe(true);
  await expect(f.page.locator('#drawer [data-tab="coverage"]'), '完成后不得跨条目切到代码评审页签').not.toHaveClass(/active/, { timeout: 10000 });
  // 重新打开条目1：按钮恢复可用（忙态已随生成完成清除，迟到的跳转不跨条目补发）
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);
  await expect(f.page.locator('#drawer [data-report-gen]'), '重新打开后按钮应恢复可用').toBeEnabled({ timeout: 15000 });
});
