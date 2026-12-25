// REQ-20261221-011 红灯用例：代码检视报告「配置变更」一节标出受保护文件（SPEC-03），
// 判定按项目自己的受保护路径清单、通用不限 arch/**（SPEC-05），没有清单的项目与现在一致
//（SPEC-05 无清单侧）。真实页面黑盒：lite 装配（内存卷 + 内存 git + 真实服务端），一笔关联
// 提交走真实「代码检视」生成管线（服务端逐笔分析 + 留痕提交），不替换报告生成或解析逻辑；
// 决定性断言读界面载荷（dev-changes-json 围栏）、落盘报告「配置变更」小节、摘要行与详情弹层。
// 配置行 protected 布尔、「（受保护）」落盘标记、摘要「受保护 N」段与弹层徽标都是本单尚未
// 实现的新行为，登记用例当前红灯是预期（断言失败均为 ERR_ASSERTION，非加载或等待错误）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

// 私有：在内存仓库写入文件（自动建父目录）并提交（主题含单号才进关联提交），返回短编号。
function f_commit(f, subject, files) {
  const entries = Object.entries(files);
  for (const [file, contents] of entries) {
    const target = `${i_PROJECT_ROOT}/${file}`;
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

// 私有：受保护路径清单 JSON 文本（展示面与收口同按项目根现读工作区文件）。
function f_listJson(patterns) {
  return `${JSON.stringify({ version: 1, paths: patterns }, null, 2)}\n`;
}

// 私有：读落盘 dev-changes.md。
function f_report(f, item) {
  return f.environment.fs.readTextFile(`${i_itemDirectory(item)}/dev-changes.md`);
}

// 私有：解析报告内的界面数据围栏（dev-changes-json）。
function f_payload(f, item) {
  return JSON.parse(/```dev-changes-json\s*\n([\s\S]*?)```/.exec(f_report(f, item))[1]);
}

// 私有：截取落盘报告「配置变更」小节（到下一个二级标题为止）。
function f_configSection(f, item) {
  const matched = /## 配置变更\n([\s\S]*?)\n## /.exec(f_report(f, item));
  return matched ? matched[1] : '';
}

// 私有：摘要行定位（按分类文字过滤）。
function f_row(page, category) {
  return page.locator('#reportSummary [data-summary-changes] .report-row').filter({ hasText: category });
}

// 私有：点基本信息「代码检视」，等生成结束（按钮恢复可用）且摘要区出现报告行。
async function f_generate(page) {
  const button = page.locator('#drawer [data-report-gen]');
  await button.click();
  await expect(button, '生成结束后基本信息按钮应恢复可用').toBeEnabled({ timeout: 30_000 });
  await expect(page.locator('#reportSummary [data-summary-changes] .report-row').first(), '生成后摘要区应显示报告行').toBeVisible({ timeout: 15_000 });
}

// 私有：打开条目并生成检视报告（确认待测试档位 → 点开条目 → 生成）。
async function f_review(f, item) {
  await i_lane(f, 'developing');
  await i_openItem(f, item.id);
  await f_generate(f.page);
}

/** 场景：SPEC-03 一笔提交同时改动受保护配置文件（arch/ 下，清单登记 arch/**）与普通配置
 * 文件（eslint.config.mjs），核验判定与三处落点：载荷聚合与逐笔配置行带 protected 布尔、
 * 落盘 md 受保护文件排前行尾带「（受保护）」、摘要行最前带「受保护 N」段、详情弹层受保护
 * 文件排前带「受保护」徽标。
 * 输入：【文件】内存仓库种子 package.json、arch/protected-paths.json（清单 paths:
 * ["arch/**"]，工作区文件）与两份配置基线；【Git】一笔含单号提交修改 arch/stack-interface.json
 * （+1 −1）与 eslint.config.mjs（+1 −1）；【界面】生成检视报告后读载荷、落盘小节、摘要行并
 * 打开配置变更详情弹层。
 * 预期：arch 行 protected===true、eslint 行 protected===false（聚合与逐笔同flag）。
 * 预期 2：落盘「配置变更」小节 arch 行带（受保护）标记且位于 eslint 行之前，行数照旧（+1 −1）。
 * 预期 3：摘要行计数为「受保护 1 · 新增 0 · 修改 2 · 删除 0」。
 * 预期 4：弹层中 arch 文件行带「受保护」徽标且排在 eslint 行之前。
 * 单号：REQ-20261221-011
 */
test('SC-03 检视报告配置变更标出受保护文件（数据/落盘/摘要/弹层）', async function testReviewMarksProtectedConfigFiles(t) {
  // 输入：内存仓库种子清单（arch/**）与配置基线，一笔含单号提交改动受保护 + 普通配置各一。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/eslint.config.mjs`, 'export default [];\n');
    volume.mkdirSync(`${i_PROJECT_ROOT}/arch`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/arch/protected-paths.json`, f_listJson(['arch/**']));
    volume.writeFileSync(`${i_PROJECT_ROOT}/arch/stack-interface.json`, '{\n  "interface": "v1"\n}\n');
  } }));
  const short = f_commit(f, `feat: 调整架构清单与 lint 配置 ${a.id}`, {
    'arch/stack-interface.json': '{\n  "interface": "v2"\n}\n',
    'eslint.config.mjs': "export default [{ rules: { eqeqeq: 'error' } }];\n",
  });
  await f_review(f, a);
  // 预期 0（输入事实）：两份配置确实进了本单关联提交的最终提交树。
  for (const p of ['arch/stack-interface.json', 'eslint.config.mjs']) {
    assert.equal(f.environment.git.i_isCommitted(p), true, `输入事实：${p} 应已在提交树中`);
  }

  // 预期 1（SPEC-03 数据）：聚合与逐笔配置行带 protected 布尔，arch 行 true、eslint 行 false。
  const payload = f_payload(f, a);
  const aggArch = payload.config.find((c) => c.path === 'arch/stack-interface.json');
  const aggEslint = payload.config.find((c) => c.path === 'eslint.config.mjs');
  assert.ok(aggArch && aggEslint, `两份配置应都进聚合配置清单，实际：${JSON.stringify(payload.config.map((c) => c.path))}`);
  assert.equal(aggArch.protected, true, `arch/stack-interface.json 应标记受保护（命中 arch/**），实际：${JSON.stringify(aggArch)}`);
  assert.equal(aggEslint.protected, false, `eslint.config.mjs 不受保护，protected 应为 false，实际：${JSON.stringify(aggEslint)}`);
  const entry = payload.timeline.find((e) => e.short === short);
  assert.ok(entry, `逐笔清单应包含本单提交 ${short}`);
  const perArch = entry.config.find((c) => c.path === 'arch/stack-interface.json');
  const perEslint = entry.config.find((c) => c.path === 'eslint.config.mjs');
  assert.ok(perArch && perEslint, `逐笔配置清单应含两份配置，实际：${JSON.stringify(entry.config.map((c) => c.path))}`);
  assert.equal(perArch.protected, true, '逐笔 arch 行应同样带 protected=true');
  assert.equal(perEslint.protected, false, '逐笔 eslint 行应同样带 protected=false');

  // 预期 2（SPEC-03 落盘 md）：受保护文件行排前、行尾带（受保护）、行数照旧。
  const section = f_configSection(f, a);
  const archAt = section.indexOf('`arch/stack-interface.json`（+1 −1）（受保护）');
  const eslintAt = section.indexOf('`eslint.config.mjs`（+1 −1）');
  assert.ok(archAt >= 0, `落盘配置变更小节 arch 行应带行数与（受保护）标记，实际：${section}`);
  assert.ok(eslintAt >= 0, `落盘配置变更小节 eslint 行应照旧带行数（无标记），实际：${section}`);
  assert.ok(archAt < eslintAt, `受保护文件应排在普通配置文件之前，实际 arch@${archAt} eslint@${eslintAt}`);

  // 预期 3（SPEC-03 摘要行）：计数最前带「受保护 1」段。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /受保护 1 · 新增 0 · 修改 2 · 删除 0/, `配置变更摘要行应最前带「受保护 1」段，实际：${configText}`);

  // 预期 4（SPEC-03 弹层）：受保护文件行带「受保护」徽标且排在普通配置文件之前。
  await f.page.locator('#reportSummary [data-summary-block="changes"] [data-summary-tips="0"]').click();
  const tips = f.page.locator('.case-tips-overlay .case-tips');
  const order = await tips.locator('.case-tips-file').evaluateAll((list) => list.map((el) => el.dataset.splitFile));
  const archIdx = order.indexOf('arch/stack-interface.json');
  const eslintIdx = order.indexOf('eslint.config.mjs');
  assert.ok(archIdx >= 0 && eslintIdx >= 0, `弹层应列出两份配置文件，实际：${JSON.stringify(order)}`);
  assert.ok(archIdx < eslintIdx, `弹层受保护文件应排在普通配置文件之前，实际：${JSON.stringify(order)}`);
  const archRowText = await tips.locator('[data-split-file="arch/stack-interface.json"]').innerText();
  assert.ok(archRowText.includes('受保护'), `弹层受保护文件行应带「受保护」徽标，实际：${archRowText}`);
  const eslintRowText = await tips.locator('[data-split-file="eslint.config.mjs"]').innerText();
  assert.ok(!eslintRowText.includes('受保护'), `普通配置文件行不得带「受保护」徽标，实际：${eslintRowText}`);
});

/** 场景：SPEC-05 判定按项目自己的清单、通用不限 arch/**——项目清单只登记 hooks/** 时，
 * hooks/ 下配置文件的改动同样在检视报告标出受保护，arch/ 登记与本例无关。
 * 输入：【文件】内存仓库种子 package.json、eslint.config.mjs 基线与 hooks/** 清单；【Git】
 * 一笔含单号提交新增 hooks/hooks.json（+3 −0）并修改 eslint.config.mjs（+1 −1）；【界面】
 * 生成检视报告读载荷与摘要行。
 * 预期：hooks/hooks.json 行 protected===true、eslint 行 protected===false。
 * 预期 2：摘要行计数「受保护 1 · 新增 1 · 修改 1 · 删除 0」。
 * 单号：REQ-20261221-011
 */
test('SC-05 项目自己的清单（hooks/**）在检视报告同样生效', async function testReviewUsesProjectOwnListHooks(t) {
  // 输入：种子 hooks/** 清单与配置基线，一笔含单号提交新增 hooks 配置并改 lint 配置。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/eslint.config.mjs`, 'export default [];\n');
    volume.mkdirSync(`${i_PROJECT_ROOT}/arch`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/arch/protected-paths.json`, f_listJson(['hooks/**']));
  } }));
  f_commit(f, `chore: 调整钩子配置与 lint 规则 ${a.id}`, {
    'hooks/hooks.json': '{\n  "hooks": {}\n}\n',
    'eslint.config.mjs': "export default [{ rules: { eqeqeq: 'error' } }];\n",
  });
  await f_review(f, a);

  // 预期 1（SPEC-05）：判定读项目自己的清单——hooks/hooks.json 受保护、eslint 不受。
  const payload = f_payload(f, a);
  const hooksRow = payload.config.find((c) => c.path === 'hooks/hooks.json');
  const eslintRow = payload.config.find((c) => c.path === 'eslint.config.mjs');
  assert.ok(hooksRow && eslintRow, `两份配置应都进聚合配置清单，实际：${JSON.stringify(payload.config.map((c) => c.path))}`);
  assert.equal(hooksRow.protected, true, `hooks/hooks.json 应按项目清单 hooks/** 标记受保护，实际：${JSON.stringify(hooksRow)}`);
  assert.equal(eslintRow.protected, false, 'eslint.config.mjs 不受保护，protected 应为 false');
  // 预期 2（SPEC-05）：摘要行同样带「受保护 1」段。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /受保护 1 · 新增 1 · 修改 1 · 删除 0/, `摘要行应按项目清单带「受保护 1」段，实际：${configText}`);
});

/** 场景：SPEC-05 无清单侧——项目没有 arch/protected-paths.json 时，两处展示与现在完全
 * 一致：载荷配置行 protected 一律 false、落盘小节无（受保护）标记、摘要行无「受保护 N」段。
 * 输入：【文件】内存仓库种子 package.json 与配置基线（不放置清单文件）；【Git】一笔含单号
 * 提交新增 arch/demo.json 并修改 eslint.config.mjs；【界面】生成检视报告读载荷、落盘小节
 * 与摘要行。
 * 预期：聚合与逐笔每行 protected===false（无清单项目一律 false）。
 * 预期 2：落盘配置变更小节无「（受保护）」标记，两份配置照常列出（arch JSON 仍归配置分类）。
 * 预期 3：摘要行计数无「受保护」段，格式与现在一致。
 * 单号：REQ-20261221-011
 */
test('SC-06 无清单项目检视报告与现在完全一致', async function testReviewWithoutListStaysAsIs(t) {
  // 输入：无清单项目，一笔含单号提交改动 arch JSON 与 lint 配置。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/eslint.config.mjs`, 'export default [];\n');
  } }));
  f_commit(f, `feat: 调整架构数据与 lint 配置 ${a.id}`, {
    'arch/demo.json': '{\n  "demo": true\n}\n',
    'eslint.config.mjs': "export default [{ rules: { eqeqeq: 'error' } }];\n",
  });
  await f_review(f, a);

  // 预期 1（SPEC-05 无清单侧）：每行 protected 一律 false（不出现任何受保护标记）。
  const payload = f_payload(f, a);
  assert.ok(payload.config.length >= 2, `arch JSON 与 lint 配置应进配置清单，实际：${JSON.stringify(payload.config.map((c) => c.path))}`);
  for (const row of payload.config) {
    assert.equal(row.protected, false, `无清单项目配置行 protected 应一律 false，实际：${JSON.stringify(row)}`);
  }
  for (const e of payload.timeline) {
    for (const row of e.config) assert.equal(row.protected, false, `无清单项目逐笔配置行 protected 应一律 false，实际：${JSON.stringify(row)}`);
  }
  // 预期 2：落盘小节无（受保护）标记，配置照常列出。
  const section = f_configSection(f, a);
  assert.ok(section.includes('arch/demo.json') && section.includes('eslint.config.mjs'), `两份配置应照常列出，实际：${section}`);
  assert.ok(!section.includes('（受保护）'), `无清单项目落盘小节不得出现（受保护）标记，实际：${section}`);
  // 预期 3：摘要行格式与现在一致（无「受保护」段）。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /新增 1 · 修改 1 · 删除 0/, `摘要行应保持现有计数格式，实际：${configText}`);
  assert.ok(!configText.includes('受保护'), `无清单项目摘要行不得出现「受保护」段，实际：${configText}`);
});
