// REQ-20261213-005 红灯用例：检视报告把 JSON / YAML / TOML 文件纳入「配置变更」分类。
// 真实页面黑盒：内存 Git 关联提交 + 真实「代码检视」生成管线（服务端逐笔分析 + 留痕提交），
// 不替换报告生成或解析逻辑；决定性断言读界面数据载荷（dev-changes-json 围栏）、落盘报告
// 的「配置变更」小节与摘要区/详情弹层。四类扩展名归入配置变更是本单尚未实现的新行为，
// 登记用例当前红灯是预期（断言失败均为 ERR_ASSERTION，非加载或等待错误）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { expect } from '@playwright/test'; // 仅用于等待就绪信号，决定性断言一律 node:assert
import fs from 'litenvi-node/lite-fs.mjs';
import { i_boardData, i_item, i_itemDirectory, i_openReqBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

// SPEC-01 期望纳入配置变更的四类扩展名样例路径（检视范围内任意目录）。
const f_EXPECT_PATHS = ['config/app-settings.json', 'deploy/ci.yaml', 'deploy/pipeline.yml', 'build/Cargo.toml'];

// 私有：在内存仓库写入文件（自动建父目录）并提交（主题含单号才进关联提交），返回短编号。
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

// 私有：截取落盘报告「配置变更」小节（到下一个二级标题为止）。
function f_configSection(f, item) {
  const matched = /## 配置变更\n([\s\S]*?)\n## /.exec(f_report(f, item));
  return matched ? matched[1] : '';
}

// 私有：摘要行定位（按分类文字过滤；行内文字含「详情」按钮文字）。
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

/**
 * 场景：一笔关联提交新增四种扩展名的配置文件，核验汇总与逐笔两个视图都把它们归入配置变更。
 * 输入：【文件】内存仓库种子 package.json；【Git】一笔含单号提交新增 config/app-settings.json、
 * deploy/ci.yaml、deploy/pipeline.yml、build/Cargo.toml；【界面】点基本信息「代码检视」生成报告，
 * 读摘要区「配置变更」行、落盘报告与「详情」弹层。
 * 预期：四条路径进入汇总配置清单（状态「新增文件」且带行级差异）、逐笔清单（timeline[].config）
 * 与落盘「配置变更」小节；摘要行计数显示「新增 4 · 修改 0 · 删除 0」；详情弹层能看到四条路径。
 * 单号：REQ-20261213-005（SPEC-01）。
 */
test('SC-01 四种扩展名新增进配置变更（汇总与逐笔）', async function testConfigExtensionsClassifiedAsConfig(t) {
  // 输入：内存仓库一笔含单号提交，新增四个新扩展名配置文件。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
  } }));
  const short = f_commit(f, `feat: 纳入工具链配置 ${a.id}`, {
    'config/app-settings.json': '{\n  "theme": "dark",\n  "telemetry": false,\n  "features": { "reviewBoard": true }\n}\n',
    'deploy/ci.yaml': '# 持续集成流水线\nstages:\n  - lint\n  - test\nnodes: 2\n',
    'deploy/pipeline.yml': 'trigger:\n  branches:\n    include:\n      - main\npool: default\n',
    'build/Cargo.toml': '[package]\nname = "review-board"\nversion = "0.2.0"\n\n[dependencies]\nserde = "1"\n',
  });
  await f_review(f, a);
  // 预期 0（输入事实）：四条路径确实进了本单关联提交的最终提交树。
  for (const p of f_EXPECT_PATHS) assert.equal(f.environment.git.i_isCommitted(p), true, `输入事实：${p} 应已在提交树中`);

  // 预期 1（SPEC-01 汇总）：汇总配置清单包含四条路径，JSON 文件状态为新增且带行级差异。
  const payload = f_payload(f, a);
  const aggregatePaths = payload.config.map((c) => c.path);
  for (const p of f_EXPECT_PATHS) assert.ok(aggregatePaths.includes(p), `汇总配置清单应包含 ${p}，实际：${JSON.stringify(aggregatePaths)}`);
  const jsonItem = payload.config.find((c) => c.path === 'config/app-settings.json');
  assert.equal(jsonItem.status, 'A', '新增的 JSON 配置净状态应为「新增文件」');
  assert.ok(jsonItem.added.includes('  "theme": "dark",'), '汇总行级差异应包含新增行内容');

  // 预期 2（SPEC-01 逐笔）：逐笔清单（timeline[].config）包含四条路径并展示该笔新增行。
  const entry = payload.timeline.find((e) => e.short === short);
  assert.ok(entry, `逐笔清单应包含本单提交 ${short}`);
  const perCommitPaths = entry.config.map((c) => c.path);
  for (const p of f_EXPECT_PATHS) assert.ok(perCommitPaths.includes(p), `逐笔配置清单应包含 ${p}，实际：${JSON.stringify(perCommitPaths)}`);
  const yamlItem = entry.config.find((c) => c.path === 'deploy/ci.yaml');
  assert.equal(yamlItem.status, 'A', '逐笔视图里新增的 YAML 文件状态应为「新增文件」');
  assert.ok(yamlItem.lines.added.includes('nodes: 2'), '逐笔行级差异应包含该笔新增行');

  // 预期 3（SPEC-01 落盘报告）：dev-changes.md「配置变更」小节列出四条路径与新增内容。
  const section = f_configSection(f, a);
  for (const p of f_EXPECT_PATHS) assert.ok(section.includes(p), `落盘报告配置变更小节应包含 ${p}，实际：${section}`);
  assert.ok(section.includes('"theme": "dark"'), '落盘报告应展示行级新增内容');

  // 预期 4（SPEC-01 摘要行）：配置变更行计数显示四笔新增。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /新增 4 · 修改 0 · 删除 0/, `配置变更摘要行应显示四笔新增，实际：${configText}`);

  // 预期 5（SPEC-01 弹层）：配置变更详情弹层的逐笔清单能看到四条路径。
  await f_row(f.page, '配置变更').locator('[data-summary-tips]').click();
  const dialogText = await f.page.getByRole('dialog').innerText();
  for (const p of f_EXPECT_PATHS) assert.ok(dialogText.includes(p), `配置变更详情弹层应包含 ${p}，实际：${dialogText}`);
});

/**
 * 场景：同一提交修改一个 JSON 配置并删除一个 TOML 配置，核验修改/删除同样进配置变更。
 * 输入：【文件】仓库种子已有 config/app-settings.json 与 build/tools.toml（基线提交内）；
 * 【Git】一笔含单号提交修改 app-settings.json（改值并新增一行）、删除 tools.toml；【界面】生成
 * 检视报告，读汇总清单、逐笔清单、落盘小节与摘要行。
 * 预期：app-settings.json 净状态「修改文件」（行级差异同时含被删旧值与新增行），tools.toml 净状态
 * 「删除文件」（行级差异为被删内容、无新增行）；摘要行显示「新增 0 · 修改 1 · 删除 1」。
 * 单号：REQ-20261213-005（SPEC-01）。
 */
test('SC-02 JSON 修改与 TOML 删除同进配置变更', async function testConfigExtensionModifyAndDelete(t) {
  // 输入：种子先放进两个真实配置文件，再一笔提交修改其一、删除其一。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/config`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/config/app-settings.json`, '{\n  "theme": "dark",\n  "telemetry": false\n}\n');
    volume.mkdirSync(`${i_PROJECT_ROOT}/build`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/build/tools.toml`, '[tools]\nlint = "eslint"\nfmt = "prettier"\n');
  } }));
  f_commit(f, `feat: 调整运行配置 ${a.id}`, {
    'config/app-settings.json': '{\n  "theme": "light",\n  "telemetry": false,\n  "features": { "reviewBoard": true }\n}\n',
    'build/tools.toml': null,
  });
  await f_review(f, a);
  // 预期 0（输入事实）：修改后的 JSON 在提交树中，被删的 TOML 已不在。
  assert.equal(f.environment.git.i_isCommitted('config/app-settings.json'), true, '输入事实：修改后的 JSON 应在提交树中');
  assert.equal(f.environment.git.i_isCommitted('build/tools.toml'), false, '输入事实：被删的 TOML 不应在提交树中');

  // 预期 1（SPEC-01 汇总）：修改的 JSON 状态为修改且差异含旧值与新值；删除的 TOML 状态为删除且差异为被删内容。
  const payload = f_payload(f, a);
  const jsonItem = payload.config.find((c) => c.path === 'config/app-settings.json');
  assert.ok(jsonItem, '汇总配置清单应包含被修改的 JSON 配置');
  assert.equal(jsonItem.status, 'M', '修改的 JSON 配置净状态应为「修改文件」');
  assert.ok(jsonItem.removed.includes('  "theme": "dark",'), '行级差异应包含被替换的旧值');
  assert.ok(jsonItem.added.includes('  "theme": "light",'), '行级差异应包含替换后的新值');
  const tomlItem = payload.config.find((c) => c.path === 'build/tools.toml');
  assert.ok(tomlItem, '汇总配置清单应包含被删除的 TOML 配置');
  assert.equal(tomlItem.status, 'D', '被删除的 TOML 配置净状态应为「删除文件」');
  assert.ok(tomlItem.removed.includes('[tools]'), '删除文件的行级差异应为被删内容');
  assert.equal(tomlItem.added.length, 0, '删除文件不应有新增行');

  // 预期 2（SPEC-01 逐笔）：该笔提交的逐笔清单同时含修改与删除，行级差异与实际提交一致。
  const entry = payload.timeline[0];
  const perCommitPaths = entry.config.map((c) => c.path);
  assert.ok(perCommitPaths.includes('config/app-settings.json') && perCommitPaths.includes('build/tools.toml'), `逐笔配置清单应同时包含修改与删除的文件，实际：${JSON.stringify(perCommitPaths)}`);
  assert.equal(entry.config.find((c) => c.path === 'build/tools.toml').status, 'D', '逐笔视图里删除文件状态应为「删除文件」');
  assert.ok(entry.config.find((c) => c.path === 'build/tools.toml').lines.removed.includes('fmt = "prettier"'), '逐笔行级差异应包含被删行');

  // 预期 3（SPEC-01 落盘报告）：配置变更小节列出两个文件与被删内容。
  const section = f_configSection(f, a);
  assert.ok(section.includes('config/app-settings.json') && section.includes('build/tools.toml'), `落盘报告配置变更小节应包含两个文件，实际：${section}`);
  assert.ok(section.includes('fmt = "prettier"'), '落盘报告应展示被删行内容');

  // 预期 4（SPEC-01 摘要行）：计数显示修改一、删除一。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /新增 0 · 修改 1 · 删除 1/, `配置变更摘要行应显示修改一、删除一，实际：${configText}`);
});

/**
 * 场景：一笔提交同时触碰既有配置文件、根 package.json、子目录 package.json 与新扩展名配置，
 * 核验现有识别与依赖、入口字段检查保留且不重复归类。
 * 输入：【文件】种子已有 eslint.config.mjs 与含依赖、bin 的 package.json；【Git】一笔含单号提交：
 * 修改 eslint.config.mjs、修改根 package.json（新增依赖 + 改 bin）、新增 deploy/extra.yml、
 * 新增子目录 tools/package.json；【界面】生成检视报告并读载荷与摘要行。
 * 预期：eslint.config.mjs 仍归配置变更；新增依赖（diff@9.0.0）与入口字段（"bin"）变更照旧上报；
 * 根 package.json 不出现在配置文件清单；子目录 package.json 与 extra.yml 按普通配置归入；
 * 摘要行计数「新增 2 · 修改 2 · 删除 0」（含 package.json 依赖特殊项恒为修改）。
 * 单号：REQ-20261213-005（SPEC-02）。
 */
test('SC-03 现有配置识别与 package.json 检查保留', async function testExistingConfigRecognitionPreserved(t) {
  // 输入：一笔提交同时触碰既有配置、根清单、子目录清单与新扩展名配置。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'fixture', type: 'module', dependencies: { 'litenvi-node': '1.1.0' }, bin: { atb: 'bin/atb' } })}\n`);
    volume.writeFileSync(`${i_PROJECT_ROOT}/eslint.config.mjs`, 'export default [];\n');
  } }));
  const short = f_commit(f, `feat: 更新构建配置 ${a.id}`, {
    'eslint.config.mjs': 'export default [{ rules: { eqeqeq: "error" } }];\n',
    'package.json': `${JSON.stringify({ name: 'fixture', type: 'module', dependencies: { 'litenvi-node': '1.1.0', diff: '9.0.0' }, bin: { atb: 'bin/main.mjs' } })}\n`,
    'deploy/extra.yml': 'retries: 3\n',
    'tools/package.json': `${JSON.stringify({ name: 'tooling' })}\n`,
  });
  await f_review(f, a);

  // 预期 1（SPEC-02 保留）：eslint.config.mjs 照旧归配置变更；根 package.json 走依赖与入口检查、
  // 不重复出现在配置文件清单；子目录 package.json 与新扩展名文件按普通配置归入。
  const payload = f_payload(f, a);
  const aggregatePaths = payload.config.map((c) => c.path);
  const eslintItem = payload.config.find((c) => c.path === 'eslint.config.mjs');
  assert.ok(eslintItem, '既有配置识别应保留：eslint.config.mjs 应归配置变更');
  assert.equal(eslintItem.status, 'M', 'eslint.config.mjs 净状态应为「修改文件」');
  assert.ok(!aggregatePaths.includes('package.json'), `根 package.json 不应重复归入配置文件清单，实际：${JSON.stringify(aggregatePaths)}`);
  assert.ok(aggregatePaths.includes('deploy/extra.yml'), '新扩展名 YAML 应归配置变更');
  assert.ok(aggregatePaths.includes('tools/package.json'), '子目录 package.json 应按普通配置文件归入配置变更');
  const nestedItem = payload.config.find((c) => c.path === 'tools/package.json');
  assert.equal(nestedItem.status, 'A', '子目录 package.json 净状态应为「新增文件」');

  // 预期 2（SPEC-02 依赖与入口）：依赖明细新增 diff@9.0.0，入口字段 "bin" 变更照旧登记。
  assert.ok(payload.deps.files.includes('package.json'), '根 package.json 应仍在依赖明细文件清单');
  assert.ok(payload.deps.added.some((d) => d.name === 'diff' && d.version === '9.0.0' && d.section === 'dependencies'), '依赖明细应包含新增依赖 diff@9.0.0');
  assert.ok(payload.entryFields.some((x) => x.key === '"bin"'), `入口字段变更应登记 "bin"，实际：${JSON.stringify(payload.entryFields)}`);

  // 预期 3（SPEC-02 逐笔）：该笔提交的逐笔清单既有配置文件也有 package.json 依赖特殊项。
  const entry = payload.timeline.find((e) => e.short === short);
  assert.ok(entry, `逐笔清单应包含本单提交 ${short}`);
  const depsItem = entry.config.find((c) => c.deps);
  assert.ok(depsItem, '逐笔配置清单应包含 package.json 依赖特殊项');
  assert.ok(depsItem.deps.added.some((d) => d.name === 'diff'), '逐笔依赖明细应包含新增依赖 diff');
  assert.ok(entry.config.some((c) => c.path === 'eslint.config.mjs'), '逐笔清单应包含 eslint.config.mjs');

  // 预期 4（SPEC-02 摘要行）：计数为新增二（extra.yml + 子目录 package.json）、修改二（eslint + 依赖项）。
  const configText = await f_row(f.page, '配置变更').innerText();
  assert.match(configText, /新增 2 · 修改 2 · 删除 0/, `配置变更摘要行应显示新增二、修改二，实际：${configText}`);
});

/**
 * 场景：一笔提交同时新增项目配置与看板条目目录内的附件 JSON，另有未提交的草稿 TOML，
 * 核验检视范围边界不因新扩展名改变。
 * 输入：【文件】看板数据目录已有本条目；【Git】一笔含单号提交新增 config/real.json 与
 * agent-team-board/data/requirements/<单号>/attachments/extra.json；【文件】写入 config/draft.toml
 * 但不暂存不提交；【界面】生成检视报告并读载荷、逐笔清单与落盘小节。
 * 预期：config/real.json 归入配置变更；看板数据目录的附件 JSON 不出现在汇总清单、逐笔清单与
 * 落盘小节；未提交的 draft.toml 也不出现在报告中。
 * 单号：REQ-20261213-005（SPEC-03）。
 */
test('SC-04 看板数据目录与未提交文件不进配置变更', async function testBoardDataAndUncommittedExcluded(t) {
  // 输入：一笔提交新增项目配置与条目附件 JSON，另写一个未提交的草稿 TOML。
  const a = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-01T00:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const attachment = `agent-team-board/data/requirements/${a.id}/attachments/extra.json`;
  f_commit(f, `feat: 新增项目配置 ${a.id}`, {
    'config/real.json': '{\n  "reviewers": ["atlas"]\n}\n',
    [attachment]: '{\n  "note": "看板附件数据"\n}\n',
  });
  fs.mkdirSync(`${i_PROJECT_ROOT}/config`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/config/draft.toml`, '[draft]\nmode = "preview"\n');
  await f_review(f, a);
  // 预期 0（输入事实）：未提交文件不在提交树，附件 JSON 确已进提交。
  assert.equal(f.environment.git.i_isCommitted('config/draft.toml'), false, '输入事实：未提交的 draft.toml 不应在提交树中');
  assert.equal(f.environment.git.i_isCommitted(attachment), true, '输入事实：看板附件 JSON 应已在提交树中');

  // 预期 1（SPEC-03 边界）：汇总配置清单只含项目配置，不含看板数据与未提交文件。
  const payload = f_payload(f, a);
  const aggregatePaths = payload.config.map((c) => c.path);
  assert.ok(aggregatePaths.includes('config/real.json'), '项目配置应归入配置变更');
  assert.ok(!aggregatePaths.includes(attachment), `看板数据目录的附件 JSON 不应进配置变更，实际：${JSON.stringify(aggregatePaths)}`);
  assert.ok(!aggregatePaths.includes('config/draft.toml'), '未提交的草稿文件不应进报告');

  // 预期 2（SPEC-03 边界）：逐笔清单同样不含看板数据与未提交文件。
  const entry = payload.timeline[0];
  const perCommitPaths = entry.config.map((c) => c.path);
  assert.deepEqual(perCommitPaths, ['config/real.json'], `逐笔配置清单应只含项目配置，实际：${JSON.stringify(perCommitPaths)}`);

  // 预期 3（SPEC-03 落盘报告）：配置变更小节不含附件 JSON 与草稿 TOML。
  const section = f_configSection(f, a);
  assert.ok(section.includes('config/real.json'), '落盘报告配置变更小节应包含项目配置');
  assert.ok(!section.includes('extra.json'), '落盘报告配置变更小节不应包含看板附件 JSON');
  assert.ok(!section.includes('draft.toml'), '落盘报告配置变更小节不应包含未提交文件');
});
