// BUG-20261217-002 红灯用例：代码检视报告「变更行数」收窄为源代码口径。
// 真实页面黑盒：内存 Git 关联提交 + 真实「代码检视」生成管线（服务端逐笔分析 + 落盘提交），
// 只在 Node 测试命令边界之外不动任何环境钩子；不替换报告生成、解析或页面逻辑。
// 期望行为（登记用例当前红灯，属本单尚未实现的新行为）：
//   EXPECT-01 混合变更只统计源代码行数——配置 / 测试 / 依赖清单 / 各类文档行数不再累加进汇总；
//   EXPECT-02 无源代码变更时汇总段如实显示「变更行数：无变更」，不拿配置与测试行数冒充；
//   EXPECT-03 分类清单与逐笔明细保持现状——只收窄行数统计口径，分类行、md 小节与文件总数不变。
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

// 私有：「关键代码变更」块正文（含变更行数汇总段与分类摘要行清单）。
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

// 私有：读落盘 dev-changes.md 指定二级标题节（到下一个二级标题为止）。
function f_sectionOf(f, item, heading) {
  const text = f.environment.fs.readTextFile(`${i_itemDirectory(item)}/dev-changes.md`);
  const head = new RegExp(`^## ${heading}\\s*$`, 'm').exec(text);
  assert.ok(head, `落盘报告应有「## ${heading}」节`);
  const rest = text.slice(head.index + head[0].length);
  const next = /^\s*## /m.exec(rest);
  return next ? rest.slice(0, next.index) : rest;
}

/**
 * 场景：同一笔关联提交同时改业务源码、新增测试文件与新增配置文件时，变更行数只统计源代码——
 * 测试与配置文件的行数不再累加进汇总段。
 * 输入：【文件】scripts/tool.mjs 随播种基线提交，唯一关联提交把其中连续 2 行改写成 1 行
 *（删 2 增 1，配对口径计修改 1、删除 1），同笔新增测试文件 scripts/tests/reg.test.mjs（2 行）
 * 与配置文件 tool.config.mjs（3 行）；【界面】点基本信息的「代码检视」，读变更块正文与落盘概览。
 * 预期：汇总段与落盘概览均为「变更行数：新增 0 行 · 修改 1 行 · 删除 1 行」——只有源码文件的
 * 行数进汇总；测试 +2、配置 +3 不计入（现状会把三者累加成「新增 5 行」，本例红灯）。
 * 单号：BUG-20261217-002（EXPECT-01）。
 */
test('SC-01 混合变更只统计源代码行数', async function testLineStatsCountSourceOnlyInMixedCommit(t) {
  // 输入：播种基线 tool.mjs 四行；一笔关联提交改两行为一行，并新增测试文件与配置文件。
  const v1 = 'const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;\n';
  const v2 = 'const a = 1;\nconst b23 = 23;\nconst d = 4;\n';
  const regTest = 'import { test } from "node:test";\ntest("回归用例", function regCase() {});\n';
  const config = '// 夹具配置\nexport const level = 2;\nexport const mode = "fast";\n';
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/scripts/tool.mjs`, v1);
  } }));
  f_commit(f, `feat: 精简辅助脚本并补测试与配置 ${a.id}`, {
    'scripts/tool.mjs': v2,
    'scripts/tests/reg.test.mjs': regTest,
    'tool.config.mjs': config,
  });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期 1（基线）：报告已装载——概览的开发变更文件总数维持全分类口径（源码 + 测试 + 配置）。
  const overview = f_sectionOf(f, a, '概览');
  assert.match(overview, /- 开发变更文件：3 个/, `概览应保留开发变更文件总数行（三类文件照常计数），实际：\n${overview}`);

  // 预期 2（EXPECT-01）：变更行数只统计源代码——删 2 增 1 计修改 1、删除 1；测试 +2 与配置 +3 不计入。
  assert.match(overview, /- 变更行数：新增 0 行 · 修改 1 行 · 删除 1 行/, `概览变更行数应只含源码行数（新增 0 · 修改 1 · 删除 1），实际：\n${overview}`);
  const blockText = await f_changesBlock(f.page).innerText();
  assert.match(blockText, /变更行数：新增 0 行 · 修改 1 行 · 删除 1 行/, `摘要段变更行数应只含源码行数（新增 0 · 修改 1 · 删除 1），实际：\n${blockText}`);
});

/**
 * 场景：唯一关联提交只新增配置文件与测试文件（无任何源代码文件变更）时，变更行数如实显示
 * 无变更，同时两类文件的分类呈现不受行数口径收窄影响。
 * 输入：【文件】一笔关联提交新增配置文件 tool.config.mjs（3 行）与测试文件
 * scripts/tests/reg.test.mjs（2 行）；【界面】点基本信息的「代码检视」，读变更块正文、配置行
 * 与落盘报告的概览 / 配置变更 / 测试用例变更三节。
 * 预期：汇总段与落盘概览均为「变更行数：无变更」，不出现「变更行数：新增」等 0 段冒充
 *（现状会把 5 行累加成「新增 5 行」，本例红灯）；配置、测试分类行与 md 小节仍如实列出
 * 两个文件，概览「开发变更文件：2 个」不变（EXPECT-03：只收窄行数口径，清单不动）。
 * 单号：BUG-20261217-002（EXPECT-02 / EXPECT-03）。
 */
test('SC-02 纯配置与测试变更时显示无变更', async function testLineStatsIgnoreConfigAndTestOnlyChanges(t) {
  // 输入：一笔关联提交只含配置文件与测试文件（均无源代码）。
  const regTest = 'import { test } from "node:test";\ntest("回归用例", function regCase() {});\n';
  const config = '// 夹具配置\nexport const level = 2;\nexport const mode = "fast";\n';
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  f_commit(f, `chore: 补充配置与回归测试 ${a.id}`, {
    'scripts/tests/reg.test.mjs': regTest,
    'tool.config.mjs': config,
  });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期 1（EXPECT-03 基线）：分类清单不受行数口径影响——配置、测试行照常显示，md 小节列出两个文件。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /^配置变更\s*·/, `配置行应仍在摘要区显示真实分类，实际：\n${configText}`);
  const configSection = f_sectionOf(f, a, '配置变更');
  assert.match(configSection, /tool\.config\.mjs/, `配置变更小节仍应列出配置文件（行数收窄不改清单），实际：\n${configSection}`);
  const testsSection = f_sectionOf(f, a, '测试用例变更');
  assert.match(testsSection, /reg\.test\.mjs/, `测试用例变更小节仍应列出测试文件，实际：\n${testsSection}`);
  const overview = f_sectionOf(f, a, '概览');
  assert.match(overview, /- 开发变更文件：2 个/, `概览应保留开发变更文件总数行（两个文件照常计数），实际：\n${overview}`);

  // 预期 2（EXPECT-02）：无源代码变更时汇总如实显示「无变更」，不拿配置与测试行数冒充。
  assert.match(overview, /- 变更行数：无变更/, `概览变更行数应显示无变更（配置与测试行数不计入），实际：\n${overview}`);
  const blockText = await f_changesBlock(f.page).innerText();
  assert.match(blockText, /变更行数：无变更/, `无源代码变更时汇总段应显示「变更行数：无变更」，实际：\n${blockText}`);

  // 预期 3（EXPECT-02）：不显示三个 0 段以外的行数冒充形态。
  assert.doesNotMatch(blockText, /变更行数：新增/, `汇总段不得显示行数数字冒充统计，实际：\n${blockText}`);
});

/**
 * 场景：唯一关联提交只改依赖清单、条目说明文档与产品文档（无任何源代码文件变更）时，
 * 依赖清单与各类文档行数同样不计入，变更行数如实显示无变更。
 * 输入：【文件】一笔关联提交修改 package.json（新增 dependencies 区块引入 1 个依赖，+4 行）、
 * 新增 package-lock.json（4 行）、条目目录 notes.md（1 行）与根 README.md（3 行）；【界面】点
 * 基本信息的「代码检视」，读变更块正文与落盘报告的概览 / 配置变更节。
 * 预期：汇总段与落盘概览均为「变更行数：无变更」——现状会把依赖 +8、文档 +4 累加成
 * 「新增 12 行 · 修改 1 行」（本例红灯）；配置变更小节仍按既有口径呈现 package.json 依赖明细与
 * package-lock.json（依赖并入配置分类的呈现不变，EXPECT-03）。
 * 单号：BUG-20261217-002（EXPECT-02 / EXPECT-03）。
 */
test('SC-03 依赖清单与文档变更不计入行数', async function testLineStatsIgnoreDepsAndDocChanges(t) {
  // 输入：播种基线 package.json 四行；一笔关联提交只含依赖清单、条目说明与根产品文档。
  const pkgV1 = '{\n  "name": "fixture",\n  "type": "module"\n}\n';
  const pkgV2 = '{\n  "name": "fixture",\n  "version": "1.0.0",\n  "type": "module",\n  "dependencies": {\n    "left-pad": "1.3.0"\n  }\n}\n';
  const lock = '{\n  "lockfileVersion": 3,\n  "requires": true\n}\n';
  const notes = '条目补充说明。\n';
  const rootReadme = '# 夹具项目\n\n只用于检视报告行数口径验证。\n';
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const itemRel = path.relative(i_PROJECT_ROOT, i_itemDirectory(a));
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, pkgV1);
  } }));
  f_commit(f, `chore: 登记依赖版本并补充说明 ${a.id}`, {
    'package.json': pkgV2,
    'package-lock.json': lock,
    [`${itemRel}/notes.md`]: notes,
    'README.md': rootReadme,
  });
  await i_lane(f, 'developing');
  await i_openItem(f, a.id);
  await f_generate(f.page);

  // 预期 1（EXPECT-03 基线）：依赖清单仍按既有口径并入配置变更小节，文档分类照常呈现。
  const configSection = f_sectionOf(f, a, '配置变更');
  assert.match(configSection, /package-lock\.json/, `配置变更小节应仍列出依赖锁文件（依赖并入配置的呈现不变），实际：\n${configSection}`);
  assert.match(configSection, /package\.json/, `配置变更小节应仍列出依赖清单文件，实际：\n${configSection}`);
  const overview = f_sectionOf(f, a, '概览');
  assert.match(overview, /- 开发变更文件：4 个/, `概览应保留开发变更文件总数行（四个文件照常计数），实际：\n${overview}`);

  // 预期 2（EXPECT-02）：依赖清单与文档行数不计入——无源代码变更时汇总如实显示「无变更」。
  assert.match(overview, /- 变更行数：无变更/, `概览变更行数应显示无变更（依赖与文档行数不计入），实际：\n${overview}`);
  const blockText = await f_changesBlock(f.page).innerText();
  assert.match(blockText, /变更行数：无变更/, `依赖与文档变更时汇总段应显示「变更行数：无变更」，实际：\n${blockText}`);
  assert.doesNotMatch(blockText, /变更行数：新增/, `汇总段不得显示行数数字冒充统计，实际：\n${blockText}`);
});
