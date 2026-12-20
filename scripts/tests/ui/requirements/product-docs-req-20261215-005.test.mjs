// REQ-20261215-005 红灯用例：检视报告把产品文档（仓库根第一层 .md 与 skills/ 目录下 .md）
// 纳入新分类「产品文档变更」，摘要区新增统计行与「详情」弹层。
// 真实页面黑盒：内存 Git 关联提交 + 真实「代码检视」生成管线（服务端逐笔分析 + 留痕提交），
// 不替换报告生成或解析逻辑；决定性断言读界面数据载荷（dev-changes-json 围栏）、落盘报告的
// 「产品文档变更」小节与摘要区/详情弹层。产品文档分类是本单尚未实现的新行为，登记用例当前
// 红灯是预期（载荷字段与小节文字都按缺失取空后再断言，失败均为 ERR_ASSERTION，非加载或等待错误）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_SUMMARY = '#reportSummary';

// SPEC-01 期望纳入产品文档变更的四条样例路径（根目录第一层文档 + skills/ 目录文档）。
const f_EXPECT_PATHS = ['README.md', 'GUIDE_en.md', 'skills/atb-req/SKILL.md', 'skills/references/plain-language.md'];

// 私有：在内存仓库写入文件（自动建父目录）并提交（主题含单号才进关联提交），返回提交短编号。
function f_commit(f, subject, files) {
  const entries = Object.entries(files);
  for (const [file, contents] of entries) {
    const target = `${i_PROJECT_ROOT}/${file}`;
    if (contents === null) {
      fs.rmSync(target);
      continue;
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, contents);
  }
  const git = f.environment.git;
  const stage = git.i_run(['add', '--', ...entries.map(([file]) => file)]);
  assert.equal(stage.status, 0, `暂存应成功：${stage.stderr}`);
  const committed = git.i_run(['commit', '-m', subject]);
  assert.equal(committed.status, 0, `提交应成功：${committed.stderr}`);
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim().slice(0, 7);
}

// 私有：读落盘 dev-changes.md。
function f_report(f, item) {
  return f.environment.fs.readTextFile(`${i_itemDirectory(item)}/dev-changes.md`);
}

// 私有：解析报告内的界面数据围栏（dev-changes-json）。
function f_payload(f, item) {
  return JSON.parse(/```dev-changes-json\s*\n([\s\S]*?)```/.exec(f_report(f, item))[1]);
}

// 私有：截取落盘报告「产品文档变更」小节（到下一个二级标题为止）；小节不存在返回空串，
// 红灯按缺失内容断言，不抛加载错误。
function f_productSection(f, item) {
  const matched = /## 产品文档变更\n([\s\S]*?)\n## /.exec(f_report(f, item));
  return matched ? matched[1] : '';
}

// 私有：摘要行文字（按分类名前缀定位；行不存在时断言给出实际行清单，保持 ERR_ASSERTION 红灯）。
async function f_rowTextOf(page, category) {
  const rows = await page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).allInnerTexts();
  const row = rows.find((t) => t.replace(/\s+/g, ' ').startsWith(category));
  assert.ok(row, `摘要区应有「${category}」行，实际行清单：\n${rows.join('\n')}`);
  return row;
}

// 私有：点基本信息「代码检视」，等生成结束（按钮恢复可用）且摘要区出现报告行。
async function f_generate(page) {
  const button = page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`).first(), '生成后摘要区应显示报告行').toBeVisible({ timeout: 15_000 });
}

// 私有：打开条目并生成检视报告（切到开发中档（in-progress 条目归 developing；REQ-20261215-003 起
// confirming「待测试」档已取消）→ 点开条目 → 生成）。
async function f_review(f, item) {
  await i_lane(f, 'developing');
  await i_openItem(f, item.id);
  await f_generate(f.page);
}

// 私有：打开某分类的详情弹层并返回弹层文字。
async function f_openTipsOf(page, category) {
  await page.locator(`${f_SUMMARY} [data-summary-changes] .report-row`)
    .filter({ hasText: category })
    .locator('[data-summary-tips]')
    .click();
  return page.getByRole('dialog').innerText();
}

/**
 * 场景：一笔关联提交同时新增两份根目录文档与两份 SKILL 文档，核验产品文档进新分类的统计与详情。
 * 输入：【文件】内存仓库种子 package.json；【Git】一笔含单号提交新增 README.md、GUIDE_en.md、
 * skills/atb-req/SKILL.md、skills/references/plain-language.md（多行真实文档形状）；【界面】点
 * 基本信息「代码检视」生成报告，读摘要区「产品文档变更」行、落盘报告与「详情」弹层。
 * 预期：四条路径进入汇总产品文档清单（状态「新增文件」）、逐笔清单（timeline[].productDocs，带该笔
 * 行级差异）与落盘「产品文档变更」小节；摘要行计数显示「新增 4 · 修改 0 · 删除 0」；详情弹层能看到
 * 四条路径；概览「开发变更文件」计数把四份产品文档计入（迁移自「其它代码变更」仅计数口径，总数不变）。
 * 单号：REQ-20261215-005（SPEC-01 / SPEC-02）。
 */
test('SC-01 根目录文档与 SKILL 文档新增进产品文档变更', async function testProductDocsClassifiedAsProductDocs(t) {
  // 输入：内存仓库一笔含单号提交，新增两份根目录文档与两份 SKILL 文档。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  const short = f_commit(f, `doc: 补充产品文档与技能说明 ${a.id}`, {
    'README.md': '# 演示项目\n\n面向评审者的产品说明。\n\n## 安装\n\n执行 `npm install` 完成安装。\n',
    'GUIDE_en.md': '# Guide (English)\n\nInstall: run `npm install`.\n\nFirst run: open the board and import a project.\n',
    'skills/atb-req/SKILL.md': '---\nname: atb-req\n---\n\n# 使用说明\n\n按看板流程登记与验收条目。\n',
    'skills/references/plain-language.md': '# 通俗文档指引\n\n先讲结论，再给必要细节。\n',
  });
  await f_review(f, a);
  // 预期 0（输入事实）：四条路径确实进了本单关联提交的最终提交树。
  for (const p of f_EXPECT_PATHS) assert.equal(f.environment.git.i_isCommitted(p), true, `输入事实：${p} 应已在提交树中`);

  // 预期 1（SPEC-01 汇总）：汇总产品文档清单包含四条路径，根目录文档状态为「新增文件」。
  const payload = f_payload(f, a);
  const aggregatePaths = (payload.productDocs || []).map((d) => d.path);
  for (const p of f_EXPECT_PATHS) assert.ok(aggregatePaths.includes(p), `汇总产品文档清单应包含 ${p}，实际：${JSON.stringify(aggregatePaths)}`);
  const readme = (payload.productDocs || []).find((d) => d.path === 'README.md');
  assert.equal(readme.status, 'A', '新增的根目录文档净状态应为「新增文件」');

  // 预期 2（SPEC-02 逐笔）：逐笔清单（timeline[].productDocs）包含四条路径并展示该笔新增行。
  const entry = payload.timeline.find((e) => e.short === short);
  assert.ok(entry, `逐笔清单应包含本单提交 ${short}`);
  const perCommitPaths = (entry.productDocs || []).map((d) => d.path);
  for (const p of f_EXPECT_PATHS) assert.ok(perCommitPaths.includes(p), `逐笔产品文档清单应包含 ${p}，实际：${JSON.stringify(perCommitPaths)}`);
  const skill = (entry.productDocs || []).find((d) => d.path === 'skills/atb-req/SKILL.md');
  assert.equal(skill.status, 'A', '逐笔视图里新增的 SKILL 文档状态应为「新增文件」');
  assert.ok(skill.lines.added.includes('按看板流程登记与验收条目。'), '逐笔行级差异应包含该笔新增行');

  // 预期 3（SPEC-02 落盘报告）：dev-changes.md「产品文档变更」小节列出四条路径与新增内容。
  const section = f_productSection(f, a);
  for (const p of f_EXPECT_PATHS) assert.ok(section.includes(p), `落盘报告产品文档变更小节应包含 ${p}，实际：${section}`);
  assert.ok(section.includes('面向评审者的产品说明'), '落盘报告应展示行级新增内容');

  // 预期 4（SPEC-01 摘要行）：产品文档变更行计数显示四笔新增。
  const rowText = await f_rowTextOf(f.page, '产品文档变更');
  assert.match(rowText.replace(/\s+/g, ' '), /产品文档变更 · 新增 4 · 修改 0 · 删除 0/, `产品文档变更摘要行应显示四笔新增，实际：${rowText}`);

  // 预期 5（SPEC-02 弹层）：产品文档变更详情弹层的逐笔清单能看到四条路径。
  const dialogText = await f_openTipsOf(f.page, '产品文档变更');
  for (const p of f_EXPECT_PATHS) assert.ok(dialogText.includes(p), `产品文档变更详情弹层应包含 ${p}，实际：${dialogText}`);

  // 预期 6（SPEC-02 概览计数护栏）：四份产品文档计入「开发变更文件」总数（迁移不丢计数）。
  assert.match(f_report(f, a), /- 开发变更文件：4 个/, `概览「开发变更文件」计数应把四份产品文档计入，实际：\n${f_report(f, a).split('\n').slice(0, 8).join('\n')}`);
});

/**
 * 场景：一笔关联提交修改根目录文档并删除 SKILL 文档，核验修改 / 删除形态的状态与行级差异。
 * 输入：【文件】仓库种子已有 README.md、CHANGELOG.md 与 skills/atb-req/closeout.md（基线提交内）；
 * 【Git】一笔含单号提交修改 README.md（替换一行并新增一行）、删除 closeout.md（未触达
 * CHANGELOG.md）；【界面】生成检视报告，读汇总清单、逐笔清单、落盘小节与摘要行。
 * 预期：README.md 净状态「修改文件」（差异同时含被替换旧值与新增行），closeout.md 净状态「删除文件」
 * （差异为被删内容、无新增行）；逐笔清单状态一致且差异与实际提交一致；落盘小节含被删内容；
 * 摘要行计数「新增 0 · 修改 1 · 删除 1」；未触达的 CHANGELOG.md 不进清单。
 * 单号：REQ-20261215-005（SPEC-01 / SPEC-02）。
 */
test('SC-02 根目录文档修改与 SKILL 文档删除同进产品文档变更', async function testProductDocModifyAndDelete(t) {
  // 输入：种子先放进三份真实文档（基线提交内），再一笔提交修改其一、删除其一。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# 演示项目\n\n面向评审者的产品说明。\n');
    volume.writeFileSync(`${i_PROJECT_ROOT}/CHANGELOG.md`, '# 更新记录\n\n- 2.0.0：初始版本。\n');
    volume.mkdirSync(`${i_PROJECT_ROOT}/skills/atb-req`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/skills/atb-req/closeout.md`, '# 收尾规则\n\n上报前先跑关联用例。\n');
  } }));
  f_commit(f, `doc: 修订产品说明并删除过时收尾文档 ${a.id}`, {
    'README.md': '# 演示项目\n\n面向使用者的上手说明。\n\n## 安装\n\n执行 `npm install` 完成安装。\n',
    'skills/atb-req/closeout.md': null,
  });
  await f_review(f, a);
  // 预期 0（输入事实）：修改后的 README 在提交树中，被删的收尾文档已不在，CHANGELOG 未触达。
  assert.equal(f.environment.git.i_isCommitted('README.md'), true, '输入事实：修改后的 README.md 应在提交树中');
  assert.equal(f.environment.git.i_isCommitted('skills/atb-req/closeout.md'), false, '输入事实：被删的收尾文档不应在提交树中');

  // 预期 1（SPEC-01 汇总）：修改的 README 状态为修改且差异含旧值与新值；删除的收尾文档状态为删除且差异为被删内容。
  const payload = f_payload(f, a);
  const aggregate = payload.productDocs || [];
  const readme = aggregate.find((d) => d.path === 'README.md');
  assert.ok(readme, `汇总产品文档清单应包含被修改的 README.md，实际：${JSON.stringify(aggregate.map((d) => d.path))}`);
  assert.equal(readme.status, 'M', '修改的根目录文档净状态应为「修改文件」');
  const closeout = aggregate.find((d) => d.path === 'skills/atb-req/closeout.md');
  assert.ok(closeout, `汇总产品文档清单应包含被删除的收尾文档，实际：${JSON.stringify(aggregate.map((d) => d.path))}`);
  assert.equal(closeout.status, 'D', '被删除的 SKILL 文档净状态应为「删除文件」');
  assert.ok(!aggregate.some((d) => d.path === 'CHANGELOG.md'), '未触达的 CHANGELOG.md 不应进产品文档清单');

  // 预期 2（SPEC-02 逐笔）：该笔提交的逐笔清单同时含修改与删除，行级差异与实际提交一致。
  const entry = payload.timeline[0];
  const perCommit = entry.productDocs || [];
  const perCommitReadme = perCommit.find((d) => d.path === 'README.md');
  assert.ok(perCommitReadme, `逐笔产品文档清单应包含被修改的 README.md，实际：${JSON.stringify(perCommit.map((d) => d.path))}`);
  assert.equal(perCommitReadme.status, 'M', '逐笔视图里修改文件状态应为「修改文件」');
  assert.ok(perCommitReadme.lines.removed.includes('面向评审者的产品说明。'), '逐笔行级差异应包含被替换的旧值');
  assert.ok(perCommitReadme.lines.added.includes('面向使用者的上手说明。'), '逐笔行级差异应包含替换后的新值');
  const perCommitCloseout = perCommit.find((d) => d.path === 'skills/atb-req/closeout.md');
  assert.equal(perCommitCloseout.status, 'D', '逐笔视图里删除文件状态应为「删除文件」');
  assert.ok(perCommitCloseout.lines.removed.includes('上报前先跑关联用例。'), '逐笔行级差异应包含被删行');
  assert.equal(perCommitCloseout.lines.added.length, 0, '删除文件不应有新增行');

  // 预期 3（SPEC-02 落盘报告）：产品文档变更小节列出两个文件与被删内容。
  const section = f_productSection(f, a);
  assert.ok(section.includes('README.md') && section.includes('skills/atb-req/closeout.md'), `落盘报告产品文档变更小节应包含两个文件，实际：${section}`);
  assert.ok(section.includes('上报前先跑关联用例'), '落盘报告应展示被删行内容');

  // 预期 4（SPEC-01 摘要行）：计数显示修改一、删除一。
  const rowText = await f_rowTextOf(f.page, '产品文档变更');
  assert.match(rowText.replace(/\s+/g, ' '), /产品文档变更 · 新增 0 · 修改 1 · 删除 1/, `产品文档变更摘要行应显示修改一、删除一，实际：${rowText}`);
});

/**
 * 场景：一笔提交同时触碰根目录文档、SKILL 文档、skills 之外的子目录文档、hooks/ 下 .md 与条目
 * README，核验产品文档分类的边界与既有分类归属不变。
 * 输入：【文件】看板已有本条目（条目 README 随基线提交入库）；【Git】一笔含单号提交：新增根目录
 * AGENTS.md 与 skills/atb-dev/SKILL.md、新增 guides/notes.md（skills 之外的子目录文档）、新增
 * hooks/extra.md、修改条目 README.md；【界面】生成检视报告并读载荷与摘要行。
 * 预期：产品文档清单只含 AGENTS.md 与 skills/atb-dev/SKILL.md（状态「新增文件」）；guides/notes.md
 * 不进产品文档分类也不进需求说明文档分类；hooks/extra.md 维持「配置变更」归属；条目 README.md
 * 维持「需求说明文档变更」归属（状态「修改文件」）；摘要行「产品文档变更」计数「新增 2 · 修改 0 ·
 * 删除 0」，「需求说明文档变更」与「配置变更」行计数不因本单变化。
 * 单号：REQ-20261215-005（SPEC-03）。
 */
test('SC-03 分类边界：既有归属不变且子目录文档不进产品文档', async function testProductDocBoundaries(t) {
  // 输入：一笔提交同时触碰产品文档、范围外文档、hooks 文件与条目 README。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  const itemReadme = `agent-team-board/data/requirements/${a.id}/README.md`;
  f_commit(f, `doc: 补充协作文档 ${a.id}`, {
    'AGENTS.md': '# 协作规则\n\n改动前先登记条目。\n',
    'skills/atb-dev/SKILL.md': '---\nname: atb-dev\n---\n\n# 开发方法\n\n先跑红再实现。\n',
    'guides/notes.md': '# 内部笔记\n\n非产品文档的子目录记录。\n',
    'hooks/extra.md': '# 钩子说明\n\n随 hooks 目录维护的说明。\n',
    [itemReadme]: `# ${a.id} 需求 1\n\n## 描述\n\n补充验收标准后的描述。\n\n## 验收标准\n\n- 页面操作符合预期。\n`,
  });
  await f_review(f, a);
  // 预期 0（输入事实）：五条路径都在提交树中。
  for (const p of ['AGENTS.md', 'skills/atb-dev/SKILL.md', 'guides/notes.md', 'hooks/extra.md', itemReadme]) {
    assert.equal(f.environment.git.i_isCommitted(p), true, `输入事实：${p} 应已在提交树中`);
  }

  // 预期 1（SPEC-03 产品文档边界）：清单只含根目录 AGENTS.md 与 skills 下的 SKILL 文档。
  const payload = f_payload(f, a);
  const aggregatePaths = (payload.productDocs || []).map((d) => d.path);
  assert.deepEqual([...aggregatePaths].sort(), ['AGENTS.md', 'skills/atb-dev/SKILL.md'], `汇总产品文档清单应只含两份产品文档，实际：${JSON.stringify(aggregatePaths)}`);
  assert.ok((payload.productDocs || []).every((d) => d.status === 'A'), '两份产品文档净状态应为「新增文件」');
  assert.ok(!aggregatePaths.includes('guides/notes.md'), 'skills 之外的子目录文档不应进产品文档分类');
  assert.ok(!payload.docs.some((d) => d.path === 'guides/notes.md'), 'skills 之外的子目录文档也不应进需求说明文档分类');

  // 预期 2（SPEC-03 既有归属不变）：hooks/ 下 .md 维持配置变更；条目 README 维持需求说明文档变更。
  assert.ok(payload.config.some((c) => c.path === 'hooks/extra.md'), 'hooks/ 下的 .md 文件应维持「配置变更」归属');
  const itemDoc = payload.docs.find((d) => d.path === itemReadme);
  assert.ok(itemDoc, `条目 README 应维持「需求说明文档变更」归属，实际：${JSON.stringify(payload.docs.map((d) => d.path))}`);
  assert.equal(itemDoc.status, 'M', '条目 README 净状态应为「修改文件」');

  // 预期 3（SPEC-03 摘要行）：产品文档行新增二；需求说明文档行修改一；配置行新增一（均为同源计数）。
  const productRow = await f_rowTextOf(f.page, '产品文档变更');
  assert.match(productRow.replace(/\s+/g, ' '), /产品文档变更 · 新增 2 · 修改 0 · 删除 0/, `产品文档变更摘要行应显示新增二，实际：${productRow}`);
  const docsRow = await f_rowTextOf(f.page, '需求说明文档变更');
  assert.match(docsRow.replace(/\s+/g, ' '), /需求说明文档变更 · 新增 0 · 修改 1 · 删除 0/, `需求说明文档变更摘要行应维持修改一，实际：${docsRow}`);
  const configRow = await f_rowTextOf(f.page, '配置变更');
  assert.match(configRow.replace(/\s+/g, ' '), /配置变更 · 新增 1 · 修改 0 · 删除 0/, `配置变更摘要行应维持新增一（hooks/ .md），实际：${configRow}`);
});

/**
 * 场景：一笔关联提交不触碰任何产品文档（只新增一个配置文件），核验摘要行空态显示「无变更」
 * 且详情弹层为空态。
 * 输入：【文件】内存仓库种子 package.json；【Git】一笔含单号提交新增 config/app-settings.json；
 * 【界面】生成检视报告，读摘要区「产品文档变更」行并点开「详情」。
 * 预期：摘要区有「产品文档变更」行且计数段显示「无变更」（对齐需求说明文档变更行口径，不显示
 * OK）；详情弹层左栏显示「本分类无变更」。
 * 单号：REQ-20261215-005（SPEC-04）。
 */
test('SC-04 无产品文档提交时摘要行显示无变更', async function testProductDocsEmptyRowShowsNoChange(t) {
  // 输入：唯一关联提交只新增一个项目配置文件，不触碰产品文档。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  f_commit(f, `feat: 调整应用配置 ${a.id}`, {
    'config/app-settings.json': '{\n  "theme": "dark",\n  "telemetry": false\n}\n',
  });
  await f_review(f, a);
  // 预期 0（输入事实）：提交里没有产品文档路径。
  assert.equal(f.environment.git.i_isCommitted('config/app-settings.json'), true, '输入事实：配置文件应在提交树中');

  // 预期 1（SPEC-04 空态）：产品文档变更行存在且计数段为「无变更」，不显示 OK。
  const rowText = await f_rowTextOf(f.page, '产品文档变更');
  const normalized = rowText.replace(/\s+/g, ' ');
  assert.match(normalized, /产品文档变更 · 无变更/, `无产品文档变更时摘要行应显示「无变更」，实际：${rowText}`);
  assert.doesNotMatch(normalized, /OK/, `空态沿用需求说明文档变更行口径，不应显示 OK，实际：${rowText}`);

  // 预期 2（SPEC-04 弹层空态）：详情弹层左栏显示「本分类无变更」。
  const dialogText = await f_openTipsOf(f.page, '产品文档变更');
  assert.match(dialogText.replace(/\s+/g, ' '), /本分类无变更/, `空分类详情弹层应显示「本分类无变更」，实际：${dialogText}`);
});
