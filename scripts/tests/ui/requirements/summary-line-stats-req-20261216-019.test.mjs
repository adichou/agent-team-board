// REQ-20261216-019 红灯用例：代码检视报告摘要的「变更行数」汇总段与落盘概览行。
// 真实页面黑盒：内存 Git 关联提交 + 真实「代码检视」生成管线（服务端逐笔分析 + 留痕提交），
// 只在 Node 测试命令边界之外不动任何环境钩子（夹具无登记用例，覆盖率生成按既有规则拒绝，
// 不阻塞变更报告）；不替换报告生成、解析或页面逻辑。汇总段「变更行数：新增 X 行 · 修改 Y 行 ·
// 删除 Z 行」、落盘概览「- 变更行数：…」与空态「变更行数：无变更」是本单尚未实现的新行为，
// 登记用例当前红灯是预期；SC-05 的旧报告兼容态（打开不显示汇总段）现状成立作绿灯基线，
// 其「重新生成后显示」的新预期红灯在第二阶段。
// BUG-20261217-002 口径修订（2026-12-17 分析轮）：「变更行数」收窄为源代码口径——SC-02 的
// 测试文件行数不再计入汇总（断言「新增 2 行」改为「新增 0 行」），其余各例夹具只涉源码 /
// 留痕文件、断言不变；修订依据与影响反查见 BUG-20261217-002 条目 test-cases.md 影响留档。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_SUMMARY = '#reportSummary';

// 私有：摘要行定位（按分类文字过滤；行内文字含「详情」按钮文字）。
function f_row(page, category) {
  return page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).filter({ hasText: category });
}

// 私有：「关键代码变更」块正文（含生成时间行、变更行数汇总段与分类摘要行清单）。
function f_changesBlock(page) {
  return page.locator(`${f_SUMMARY} [data-summary-block="changes"]`);
}

// 私有：点基本信息「代码检视」，等生成结束（按钮恢复可用）且摘要区出现报告行。
async function f_generate(page) {
  const button = page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).first(), '生成后摘要区应显示报告行').toBeVisible({ timeout: 15_000 });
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

// 私有：读落盘 dev-changes.md 的「## 概览」节（到下一个二级标题为止）。
function f_overviewSection(f, item) {
  const text = f.environment.fs.readTextFile(`${i_itemDirectory(item)}/dev-changes.md`);
  const head = /^## 概览\s*$/m.exec(text);
  assert.ok(head, '落盘报告应有「## 概览」节');
  const rest = text.slice(head.index + head[0].length);
  const next = /^\s*## /m.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
}

/**
 * 场景：唯一关联提交只改一个业务源码文件的内部实现（无导出面变化、不属其他分类）时，
 * 摘要「关键代码变更」块在分类清单上方显示变更行数汇总段，为 0 的段如实显示 0。
 * 输入：【文件】scripts/tool.mjs 随播种基线提交，唯一关联提交把其中 1 行改成另一行（删 1 增 1 相邻配对）；
 * 【界面】点基本信息的「代码检视」，读变更块正文与配置行。
 * 预期：块内出现「变更行数：新增 0 行 · 修改 1 行 · 删除 0 行」；分类摘要行维持现状
 *（配置行无记录仍显示 OK）——汇总段是新增段落，不改变既有分类行。
 * 单号：REQ-20261216-019（SPEC-01）。
 */
test('SC-01 摘要显示变更行数汇总段（单文件改实现）', async function testLineStatsShownAfterGenerate(t) {
  // 输入：播种基线提交 scripts/tool.mjs v1；一笔关联提交改 1 行。
  const v1 = 'const step = (n) => n + 1;\nconst start = 0;\nconsole.log(step(start));\n';
  const v2 = 'const step = (n) => n + 1;\nconst start = 1;\nconsole.log(step(start));\n';
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/scripts/tool.mjs`, v1);
  } }));
  f_commit(f, `feat: 调整辅助脚本实现 ${a.id}`, { 'scripts/tool.mjs': v2 });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期 1（基线）：报告已装载——无记录的配置行维持既有 OK 口径，汇总段不得挤掉分类行。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /^配置变更\s*·\s*OK\s*详情$/, `配置行应维持既有 OK 口径，实际：\n${configText}`);

  // 预期 2（SPEC-01）：分类清单上方出现汇总段，删 1 增 1 相邻配对计「修改 1」，为 0 段如实显示 0。
  const blockText = await f_changesBlock(f.page).innerText();
  assert.match(blockText, /变更行数：新增 0 行 · 修改 1 行 · 删除 0 行/, `变更块应显示变更行数汇总段（单行改写计修改 1），实际：\n${blockText}`);
});

/**
 * 场景：三个数按配对口径跨文件聚合——源文件把连续 2 行改写成 1 行（计修改 1、删除 1），
 * 另一笔提交新增测试文件 2 行（测试代码不属于源代码，行数不计入汇总）。
 * 输入：【文件】scripts/tool.mjs 随播种基线提交，第一笔关联提交把第 2～3 行替换为 1 行，
 * 第二笔关联提交新增 scripts/tests/reg.test.mjs（2 行）；【界面】点基本信息的「代码检视」，读变更块正文。
 * 预期：汇总段为「变更行数：新增 0 行 · 修改 1 行 · 删除 1 行」——删 2 增 1 按位置配对出修改 1、
 * 剩余删除 1；新增测试文件的 2 行不计入汇总（原口径把测试文件也累加，随 BUG-20261217-002
 * 收窄为源代码口径而修订）。
 * 单号：REQ-20261216-019（SPEC-02）；口径修订：BUG-20261217-002。
 */
test('SC-02 三数按配对口径跨文件聚合', async function testLineStatsAggregatesPairingAcrossFiles(t) {
  // 输入：播种基线 tool.mjs 四行；一笔替换两行为一行、一笔新增两行测试文件。
  const v1 = 'const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;\n';
  const v2 = 'const a = 1;\nconst b23 = 23;\nconst d = 4;\n';
  const regTest = 'import { test } from "node:test";\ntest("回归用例", function regCase() {});\n';
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/scripts/tool.mjs`, v1);
  } }));
  f_commit(f, `feat: 精简辅助脚本 ${a.id}`, { 'scripts/tool.mjs': v2 });
  f_commit(f, `test: 新增回归用例 ${a.id}`, { 'scripts/tests/reg.test.mjs': regTest });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期 1（基线）：测试用例行按既有口径显示一笔合入（免检显示 OK），报告已装载。
  const testsText = await f_row(f.page, '测试用例变更').innerText();
  assert.match(testsText, /^测试用例变更\s*·\s*OK/, `一笔合入的测试行应维持既有 OK 口径，实际：\n${testsText}`);

  // 预期 2（SPEC-02，BUG-20261217-002 收窄口径）：跨文件配对聚合只统计源代码——删 2 增 1 计
  // 修改 1、删除 1；新增测试文件的 2 行不计入（原断言「新增 2 行」为收窄前口径）。
  const blockText = await f_changesBlock(f.page).innerText();
  assert.match(blockText, /变更行数：新增 0 行 · 修改 1 行 · 删除 1 行/, `汇总段应只按源代码跨文件配对聚合（新增 0 · 修改 1 · 删除 1），实际：\n${blockText}`);
});

/**
 * 场景：落盘报告概览节同步写变更行数，与摘要汇总段同源一致。
 * 输入：同 SC-01 的单文件改实现夹具；【文件】生成后读条目目录 dev-changes.md 的「## 概览」节。
 * 预期：概览节保留既有「开发变更文件：1 个」行，并在其后新增「- 变更行数：新增 0 行 · 修改 1 行 · 删除 0 行」行，
 * 数字与摘要段一致。
 * 单号：REQ-20261216-019（SPEC-03）。
 */
test('SC-03 落盘报告概览写入变更行数', async function testLineStatsWrittenToReportOverview(t) {
  // 输入：同 SC-01——播种基线 + 一笔改 1 行的关联提交。
  const v1 = 'const step = (n) => n + 1;\nconst start = 0;\nconsole.log(step(start));\n';
  const v2 = 'const step = (n) => n + 1;\nconst start = 1;\nconsole.log(step(start));\n';
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/scripts/tool.mjs`, v1);
  } }));
  f_commit(f, `feat: 调整辅助脚本实现 ${a.id}`, { 'scripts/tool.mjs': v2 });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期 1（基线）：概览节保留既有「开发变更文件」总数行（本单夹具恰为 1 个其它代码文件）。
  const overview = f_overviewSection(f, a);
  assert.match(overview, /- 开发变更文件：1 个/, `概览应保留开发变更文件总数行，实际：\n${overview}`);

  // 预期 2（SPEC-03）：概览新增变更行数行，数字与摘要段同口径（新增 0 · 修改 1 · 删除 0）。
  assert.match(overview, /- 变更行数：新增 0 行 · 修改 1 行 · 删除 0 行/, `概览应新增变更行数行并与摘要段一致，实际：\n${overview}`);
});

/**
 * 场景：可统计变更行数为 0（唯一关联提交只触达报告留痕文件，整笔被排除）时，汇总段显示
 * 「变更行数：无变更」，不显示三个 0 段。
 * 输入：【文件】条目目录内 dev-changes.md 随一笔带单号提交入库（纯报告留痕提交）；【界面】点
 * 基本信息的「代码检视」，读变更块正文。
 * 预期：块内出现「变更行数：无变更」，且不出现「变更行数：新增」等 0 段形态；分类摘要行维持
 * 既有空态（配置行 OK）。
 * 单号：REQ-20261216-019（SPEC-05）。
 */
test('SC-04 无可统计变更时汇总段显示无变更', async function testLineStatsEmptyShowsNoChange(t) {
  // 输入：唯一关联提交只含条目目录的报告留痕文件（dev-changes.md），整笔排除、无任何开发变更文件。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const itemRel = path.relative(i_PROJECT_ROOT, i_itemDirectory(a));
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  f_commit(f, `chore: 报告留痕 ${a.id}`, { [`${itemRel}/dev-changes.md`]: 'dev-changes placeholder\n' });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期 1（基线）：报告已装载——配置行维持既有 OK 口径。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /^配置变更\s*·\s*OK\s*详情$/, `配置行应维持既有 OK 口径，实际：\n${configText}`);

  // 预期 2（SPEC-05）：无可统计变更时汇总段显示「无变更」。
  const blockText = await f_changesBlock(f.page).innerText();
  assert.match(blockText, /变更行数：无变更/, `无可统计变更时汇总段应显示「变更行数：无变更」，实际：\n${blockText}`);

  // 预期 3（SPEC-05）：不显示三个 0 段冒充统计。
  assert.doesNotMatch(blockText, /变更行数：新增/, `无变更时汇总段不得显示 0 段，实际：\n${blockText}`);
});

/**
 * 场景：旧报告（界面数据载荷没有行数统计）打开时不显示汇总段、不用 0 冒充，分类行照常显示；
 * 点「代码检视」重新生成后按新口径显示汇总段。
 * 输入：【文件】条目目录预置一份旧格式 dev-changes.md（含 dev-changes-json 围栏、无行数统计字段）；
 * 一笔关联提交把 scripts/tool.mjs 的 1 行改成另一行；【界面】打开条目读变更块，再点基本信息
 * 的「代码检视」重新生成后复读变更块。
 * 预期：打开（未重新生成）时块内不出现「变更行数：」且分类行照常显示；重新生成后出现
 * 「变更行数：新增 0 行 · 修改 1 行 · 删除 0 行」。
 * 单号：REQ-20261216-019（SPEC-04）。
 */
test('SC-05 旧报告不显示汇总段，重新生成后显示', async function testLegacyReportHidesLineStatsUntilRegenerate(t) {
  // 输入：旧格式报告载荷（无行数统计字段）+ 一笔改 1 行的关联提交。
  const v1 = 'const step = (n) => n + 1;\nconst start = 0;\nconsole.log(step(start));\n';
  const v2 = 'const step = (n) => n + 1;\nconst start = 1;\nconsole.log(step(start));\n';
  const legacyPayload = {
    itemId: 'REQ-20261216-019', commits: 0, excluded: 0, unreadable: [],
    timeline: [], config: [], tests: [], api: [], docs: [], productDocs: [], entryFields: [],
    deps: { files: [], added: [], changed: [], removed: [] },
    testCases: { total: null, invalidRefs: [] },
  };
  const legacyReport = [
    '## 概览', '', '- 关联提交：0 条（其中纯报告留痕 0 条不计入本报告）', '- 开发变更文件：0 个', '',
    '## 界面数据', '', '```dev-changes-json', JSON.stringify(legacyPayload), '```', '',
  ].join('\n');
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z', docs: { 'dev-changes.md': legacyReport } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/scripts/tool.mjs`, v1);
  } }));
  f_commit(f, `feat: 调整辅助脚本实现 ${a.id}`, { 'scripts/tool.mjs': v2 });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);

  // 预期 1（SPEC-04 兼容态）：旧报告打开时分类行照常显示，且不出现「变更行数：」汇总段。
  // 兼容态面板异步装载，先等装载完成（加载占位消失）再读正文（BUG-20261217-002 分析轮补就绪等待）。
  await expect(f_changesBlock(f.page), '旧报告装载完成（加载占位消失）').not.toContainText('正在加载', { timeout: 15_000 });
  const beforeText = await f_changesBlock(f.page).innerText();
  assert.match(beforeText, /配置变更/, `旧报告应照常显示分类摘要行，实际：\n${beforeText}`);
  assert.doesNotMatch(beforeText, /变更行数：/, `旧报告不得显示行数汇总段或 0 冒充，实际：\n${beforeText}`);

  // 预期 2（SPEC-04 重新生成）：点「代码检视」重新生成后按新口径显示汇总段。
  await f_generate(f.page);
  const afterText = await f_changesBlock(f.page).innerText();
  assert.match(afterText, /变更行数：新增 0 行 · 修改 1 行 · 删除 0 行/, `重新生成后应显示变更行数汇总段，实际：\n${afterText}`);
});
