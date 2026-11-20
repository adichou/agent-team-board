// 经真实设置页保存 JS 规则，验证 lint、项目技能和 Agent 任务链路。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expect } from '@playwright/test';
import { Linter } from 'eslint';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { createConfig } from 'atb-eslint-plugin/config.mjs';
import { t_openSettings } from '../../lib/setting_util.mjs';
import { t_openBoard, t_PROJECT_ROOT, t_BOARD_ROOT, t_REGISTRY_FILE, t_SCRATCH_ROOT, t_boardData, t_item } from '../../lib/lite-board.mjs';
import { t_createMockAgent } from '../../lib/mock-agent.mjs';

const f_agent = t_createMockAgent({ projectRoot: t_PROJECT_ROOT });
const f_SETTINGS = `${t_BOARD_ROOT}/runtime/tasks/settings.json`;
const f_ANALYSIS = `${t_PROJECT_ROOT}/.agents/skills/atb-js-analysis/SKILL.md`;
const f_DEVELOPMENT = `${t_PROJECT_ROOT}/.agents/skills/atb-js-development/SKILL.md`;
const f_QUALITY = 'atb/no-bad-patterns-in-test';
const f_option = page => page.locator(`#eslintRules input[data-rule="${f_QUALITY}"]`);

// 私有：只装配清单，不预置规则选择或规范结果。
function f_seedNode(fs) {
  fs.writeFileSync(`${t_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'example', type: 'module' }));
}
// 私有：从真实设置按钮等待可观察保存结果。
async function f_save(page) {
  await page.locator('#eslintRulesSave').click();
  await page.locator('#eslintRulesStatus').filter({ hasText: '已保存' }).waitFor();
}

/** 场景：JS 目录展示、必选保护和可选规则保存后影响真实 lint。单号：REQ-20261031-001。 */
test('SC-JS-RULE-01 规则设置与真实 lint 一致', async t => {
  const f = await t_openSettings(t, { seed: f_seedNode });
  await expect(f.page.locator('#eslintRules'), '规则分区应显示').toBeVisible();
  const mandatory = f.page.locator('#eslintRules input[data-rule="atb/no-import-cycles"]');
  await expect(mandatory, '循环依赖规则必选').toBeChecked();
  await expect(mandatory, '必选规则不能关闭').toBeDisabled();
  await expect(f_option(f.page), '测试质量默认开启').toBeChecked();
  const descriptions = await f.page.locator('#eslintRules [data-rule-row] .rule-description').allTextContents();
  assert.equal(descriptions.length, 20, '二十条实际规则全部展示');
  assert.ok(descriptions.every(text => text.trim()), '每条规则都必须有非空说明');
  const before = new Linter({ cwd: t_PROJECT_ROOT }).verify("import {test} from 'node:test'; test('示例', () => {});", createConfig({ root: t_PROJECT_ROOT }), { filename: `${t_PROJECT_ROOT}/scripts/tests/export/example.test.mjs` });
  assert.ok(before.some(item => item.ruleId === f_QUALITY), '缺断言应被实际质量规则报告');
  await f_option(f.page).uncheck();
  assert.equal(f.requests('POST', '/api/eslint/settings').length, 0, '修改草稿不能提前保存');
  await f_save(f.page);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_SETTINGS)).eslint.testRules[f_QUALITY], false, '选择应按布尔值落盘');
  const after = new Linter({ cwd: t_PROJECT_ROOT }).verify("import {test} from 'node:test'; test('示例', () => {});", createConfig({ root: t_PROJECT_ROOT }), { filename: `${t_PROJECT_ROOT}/scripts/tests/export/example.test.mjs` });
  assert.equal(after.filter(item => item.ruleId === f_QUALITY).length, 0, '关闭后实际诊断应消失');
  assert.ok(after.some(item => item.ruleId === 'atb/no-undeclared-entry-in-test'), '未关闭的入口规则仍生效');
  await f.page.reload();
  await expect(f_option(f.page), '刷新应回显选择').not.toBeChecked();
  assert.equal(f.requests('POST', '/api/eslint/settings').length, 1, '刷新不重复保存');
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('#eslintRules h4'), '英文标题应翻译').toHaveText('JavaScript ESLint rules');
  await expect(f.page.locator('#eslintRules [data-rule-row="atb/no-import-cycles"] .rule-description'), '英文规则说明应翻译').toContainText('circular');
});

/** 场景：选择进入分析/开发技能和任务，后续修改不篡改已创建任务。单号：REQ-20261031-001。 */
test('SC-JS-RULE-02 项目技能与分析开发贯通', async t => {
  const f = await t_openSettings(t, t_boardData({ items: [t_item(1, { status: 'accepted' }), t_item(2, { id: 'BUG-20261001-002', type: 'bug', status: 'planned' })], seed: f_seedNode }));
  await f_save(f.page);
  const analysis = f.environment.fs.readTextFile(f_ANALYSIS);
  const development = f.environment.fs.readTextFile(f_DEVELOPMENT);
  assert.match(analysis, /atb\/no-bad-patterns-in-test/, '分析技能应包含选中规则');
  assert.match(development, /atb\/no-import-cycles/, '开发技能应包含必选规则');
  const refined = await f_agent.json(['refine', 'create']);
  const worker = await f_agent.json(['refine', 'next', '--by', 'eslint-analysis']);
  const batch = await f_agent.json(['batch', 'create']);
  const run = await f_agent.json(['batch', 'next', '--by', 'eslint-develop']);
  assert.match(refined.prompt, /atb-js-analysis\/SKILL.md/, '分析提示词应给出项目技能');
  assert.match(worker.testingInstructions, /atb\/no-bad-patterns-in-test/, '分析领取保留已选规则');
  assert.match(batch.prompt, /atb-js-development\/SKILL.md/, '开发提示词应给出项目技能');
  const frozen = f.environment.fs.readTextFile(run.workerSpec);
  assert.match(frozen, /atb\/no-bad-patterns-in-test/, '开发冻结规范包含选中规则');
  await f_option(f.page).uncheck();
  await f_save(f.page);
  assert.doesNotMatch(f.environment.fs.readTextFile(f_ANALYSIS), /atb\/no-bad-patterns-in-test/, '关闭规则应从生成技能移除');
  assert.equal(f.environment.fs.readTextFile(run.workerSpec), frozen, '修改不能回写已有任务快照');
});

/** 场景：服务端拒绝关闭必选和非法值，既有配置及其他项目不受影响。单号：REQ-20261031-001。 */
test('SC-JS-RULE-03 非法选择不产生半截保存', async t => {
  const second = `${t_SCRATCH_ROOT}/js-rules-second`;
  const f = await t_openSettings(t, { seed(fs) {
    f_seedNode(fs);
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) fs.mkdirSync(`${second}/agent-team-board/${dir}`, { recursive: true });
    fs.writeFileSync(`${second}/package.json`, '{"name":"second"}');
    fs.writeFileSync(t_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [t_PROJECT_ROOT, second] }));
  } });
  await f_option(f.page).uncheck();
  await f_save(f.page);
  const saved = f.environment.fs.readTextFile(f_SETTINGS);
  for (const testRules of [{ 'atb/no-import-cycles': false }, { [f_QUALITY]: 'false' }, { unknown: true }]) {
    const response = await f.page.request.post(new URL(`/api/eslint/settings?project=${encodeURIComponent(t_PROJECT_ROOT)}`, f.page.url()).href, { data: { testRules } });
    assert.equal(response.status(), 400, '非法配置必须拒绝');
    assert.equal(f.environment.fs.readTextFile(f_SETTINGS), saved, '非法输入不改既有配置');
  }
  await f.page.locator('#projectSel').selectOption(second);
  await expect(f_option(f.page), '第二项目沿默认开启，不继承第一项目选择').toBeChecked();
  await f_save(f.page);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${second}/agent-team-board/runtime/tasks/settings.json`)).eslint.testRules[f_QUALITY], true, '第二项目独立保存');
  assert.equal(f.environment.fs.readTextFile(f_SETTINGS), saved, '第二项目保存不改变第一项目设置');
});

/** 场景：保存故障保留草稿，重试后真正落盘。单号：REQ-20261031-001。 */
test('SC-JS-RULE-04 保存失败保留草稿并重试', async t => {
  const f = await t_openSettings(t, { seed: f_seedNode });
  await f_option(f.page).uncheck();
  const remove = f.environment.http.injectFault({ method: 'POST', path: '/api/eslint/settings', status: 503, body: { error: '规则保存故障' }, once: true });
  t.after(remove);
  await f.page.locator('#eslintRulesSave').click();
  await expect(f.page.locator('#eslintRulesStatus'), '失败应显示原因').toContainText('规则保存故障');
  await expect(f_option(f.page), '失败应保留草稿').not.toBeChecked();
  await expect(f.page.locator('#eslintRulesSave'), '失败后可以重试').toBeEnabled();
  await f_save(f.page);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_SETTINGS)).eslint.testRules[f_QUALITY], false, '重试必须真正落盘');
});

/** 场景：纯 Swift 设置保持原状，不生成 JS 技能。单号：REQ-20261031-001。 */
test('SC-JS-RULE-05 Swift 不启用 JS 规则设置', async t => {
  const f = await t_openSettings(t, { seed(fs) { fs.writeFileSync(`${t_PROJECT_ROOT}/Package.swift`, '// swift-tools-version: 6.0'); } });
  await expect(f.page.locator('#eslintRules'), '不适用原因应可见').toContainText('仅适用于 JavaScript');
  await expect(f.page.locator('#eslintRulesSave'), 'Swift 无 JS 保存操作').toHaveCount(0);
  const response = await f.page.request.post(new URL(`/api/eslint/settings?project=${encodeURIComponent(t_PROJECT_ROOT)}`, f.page.url()).href, { data: { testRules: {} } });
  assert.equal(response.status(), 400, '服务端同样拒绝 Swift 的 JS 配置');
  assert.equal(f.environment.fs.exists(f_ANALYSIS), false, '不能生成 JS 分析技能');
});

/** 场景：同名人工技能不覆盖，冲突解除后可重新同步。单号：REQ-20261031-001。 */
test('SC-JS-RULE-06 技能冲突保留人工内容', async t => {
  const f = await t_openSettings(t, { seed(fs) { f_seedNode(fs); fs.mkdirSync(`${t_PROJECT_ROOT}/.agents/skills/atb-js-analysis`, { recursive: true }); fs.writeFileSync(f_ANALYSIS, '人工维护技能'); } });
  await f_save(f.page);
  await expect(f.page.locator('#eslintRulesStatus'), '冲突不得显示全部成功').toContainText('冲突');
  assert.equal(f.environment.fs.readTextFile(f_ANALYSIS), '人工维护技能', '人工技能必须原样保留');
  assert.equal(f.environment.fs.exists(f_DEVELOPMENT), false, '任一文件冲突时不写另一份技能');
});


/** 场景：A 保存响应迟到不覆盖 B 的规则与忙态。单号：REQ-20261031-001。 */
test('SC-JS-RULE-07 切项目时旧响应不污染新项目', async t => {
  const second = `${t_SCRATCH_ROOT}/js-race-second`;
  const f = await t_openSettings(t, { seed(volume) {
    f_seedNode(volume);
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) volume.mkdirSync(`${second}/agent-team-board/${dir}`, { recursive: true });
    volume.writeFileSync(`${second}/package.json`, '{"name":"second"}');
    volume.writeFileSync(t_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [t_PROJECT_ROOT, second] }));
  } });
  const old = Promise.withResolvers(), current = Promise.withResolvers();
  const removeOld = f.environment.http.injectFault({ method: 'POST', path: '/api/eslint/settings', query: { project: t_PROJECT_ROOT }, phase: 'response', wait: old.promise, once: true });
  const removeCurrent = f.environment.http.injectFault({ method: 'POST', path: '/api/eslint/settings', query: { project: second }, phase: 'response', wait: current.promise, once: true });
  t.after(() => { old.resolve(); current.resolve(); removeOld(); removeCurrent(); });
  await f_option(f.page).uncheck();
  await f.page.locator('#eslintRulesSave').click();
  await expect(f.page.locator('#eslintRulesSave'), '第一项目保存进入忙态').toBeDisabled();
  await f.page.locator('#projectSel').selectOption(second);
  await expect(f.page.locator('#eslintRulesSave'), '第二项目可独立编辑').toBeEnabled();
  await expect(f_option(f.page), '第二项目保持默认开启').toBeChecked();
  await f.page.locator('#eslintRulesSave').click();
  await expect(f.page.locator('#eslintRulesSave'), '第二项目独立保存进入忙态').toBeDisabled();
  old.resolve();
  await expect.poll(() => f.requests('POST', '/api/eslint/settings').filter(record => new URLSearchParams(record.query).get('project') === t_PROJECT_ROOT && record.response).length, { message: '等待第一项目旧响应实际返回' }).toBe(1);
  await expect(f.page.locator('#eslintRulesSave'), '旧响应不能解除第二项目忙态').toBeDisabled();
  await expect(f_option(f.page), '旧响应不能覆盖第二项目选择').toBeChecked();
  current.resolve();
  await expect(f.page.locator('#eslintRulesSave'), '第二项目保存后恢复操作').toBeEnabled();
  assert.equal(JSON.parse(f.environment.fs.readTextFile(f_SETTINGS)).eslint.testRules[f_QUALITY], false, '第一项目保存自己的关闭选择');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${second}/agent-team-board/runtime/tasks/settings.json`)).eslint.testRules[f_QUALITY], true, '第二项目保存自己的开启选择');
});

/** 场景：第二份技能写入失败，回滚第一份，重试后两份一致且幂等。单号：REQ-20261031-001。 */
test('SC-JS-RULE-08 技能写入失败回滚并可重试', async t => {
  const f = await t_openBoard(t, { seed: f_seedNode });
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  const remove = liteFs.t_inject({ op: 'writeFileSync', matches: target => String(target).startsWith(f_DEVELOPMENT), code: 'ENOSPC' });
  t.after(remove);
  await f_save(f.page);
  await expect(f.page.locator('#eslintRulesStatus'), '技能失败不能报告全部成功').toContainText('失败');
  assert.equal(f.environment.fs.exists(f_ANALYSIS), false, '第二份失败后第一份新文件应回滚');
  assert.equal(f.environment.fs.exists(f_DEVELOPMENT), false, '第二份文件不能残缺落盘');
  remove();
  await f_save(f.page);
  await expect(f.page.locator('#eslintRulesStatus'), '重试应同步成功').toContainText('已同步');
  const analysis = f.environment.fs.readTextFile(f_ANALYSIS);
  const development = f.environment.fs.readTextFile(f_DEVELOPMENT);
  assert.match(analysis, /atb\/no-bad-patterns-in-test/, '分析技能完整包含选择');
  assert.match(development, /atb\/no-bad-patterns-in-test/, '开发技能完整包含同一选择');
  await f_save(f.page);
  assert.equal(f.environment.fs.readTextFile(f_ANALYSIS), analysis, '重复保存分析技能幂等');
  assert.equal(f.environment.fs.readTextFile(f_DEVELOPMENT), development, '重复保存开发技能幂等');
});
