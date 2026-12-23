// REQ-20261211-006：refine done 的两项新完成核验（悬空待确认项清零、未覆盖范围用户结论）。
// 经宿主终端工具完整执行 atb.mjs（i_createMockAgent），业务真实运行，看板数据落 lite 内存卷；
// 外部 ESLint 命令边界由本文件承接（真实规则检查样例文件），node --test 红灯检查提供样例 TAP。
// 覆盖面：悬空 PEND / 未覆盖 UC 缺结论 / 另立单缺编号 / 做引用缺规格 → 完成被拒；无事项与结论齐全 → 照常完成（护栏）。
import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { Linter } from 'eslint';
import { createConfig } from '../../../../eslint.config.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-refine-pending-gate-')));
const f_SOURCE_ROOT = `${f_ROOT}/scripts`;
fs.mkdirSync(`${f_SOURCE_ROOT}/tests/bin/tasks`, { recursive: true });
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), `${f_ROOT}/node_modules`, 'dir');
after(() => { fs.t_unmock(); fs.rmSync(f_ROOT, { recursive: true, force: true }); });
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261008-001';
const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_FILE = 'scripts/tests/bin/tasks/sample.test.mjs';
const f_SOURCE = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
/** 场景：给核验器提供真实断言失败输入，真实帮助命令成功但样本期望退出码 1。 输入：样本 CLI 的 --help 命令，经 mock agent 命令通道真实执行。 预期：退出码 1，样本期望与实际不符（红灯输入）。 单号：REQ-20261008-001 */
test('新行为', async function testNewBehavior(t) {
  fs.t_mock({ exclude: [${JSON.stringify(f_REPOSITORY)}, ${JSON.stringify(f_SOURCE_ROOT)}] });
  child.t_mock();
  t_install();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '红灯输入：帮助命令成功时，期望退出码 1 应产生断言失败');
});
`;
// 私有：仅承接外部 ESLint 命令，实际文件、配置和规则均真实检查。
function f_lintCommand(call) {
  // 外部 Node runner 输出是环境输入，ATB 的解析、归因与 Git 提交仍完整执行。
  if (call.argv.includes('--test')) return { status: 1, stdout: "TAP version 13\nnot ok 1 - 新行为\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n1..1\n", stderr: '' };
  if (!call.argv[0]?.includes('eslint') || call.options.cwd !== f_ROOT) return undefined;
  const files = call.argv.filter(arg => arg.endsWith('.mjs') && !arg.includes('eslint'));
  const results = files.map(file => {
    const filename = path.resolve(f_ROOT, file);
    const messages = new Linter({ cwd: f_ROOT }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
    return { filePath: filename, messages, errorCount: messages.filter(m => m.severity === 2).length, warningCount: messages.filter(m => m.severity === 1).length };
  });
  return { status: results.some(r => r.errorCount || r.warningCount) ? 1 : 0, stdout: JSON.stringify(results), stderr: '' };
}
const f_ref = (method = 'testNewBehavior', path = f_FILE) => '```code-ref-js\n' + JSON.stringify({ path, method }) + '\n```';
// 私有：样例项目的清单——依赖等字段取自仓库清单，命令入口声明样例自己的桩入口 scripts/atb.mjs（样例用例驱动的正是它）。
function f_sampleManifest() {
  return JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n';
}

// 私有：模拟启用测试工作区前已经领取的分析（领取时摘除 litenvi-node 声明，回执恢复完整核验配置）。
async function f_reserveLegacyRefine(agent, owner) {
  const file = `${f_ROOT}/package.json`;
  const original = fs.readFileSync(file, 'utf8');
  const manifest = JSON.parse(original);
  if (manifest.dependencies) delete manifest.dependencies['litenvi-node'];
  if (manifest.devDependencies) delete manifest.devDependencies['litenvi-node'];
  fs.writeFileSync(file, JSON.stringify(manifest));
  try {
    return await agent.run(['refine', 'next', '--by', owner, '--json']);
  } finally {
    fs.writeFileSync(file, original);
  }
}

// 条目基础正文：三段齐全、探测文本不含界面关键词，不触发 UI 演示三查。
const f_README_BASE = '# 回执核验\n\n## 背景\n分析执行者提交回执。\n## 痛点\n悬空事项无人拦截。\n## 规格\n悬空时完成被拒。\n';
// 私有：README 追加「待人工确认」登记项（line 为整行列表条目）。
function f_pendingReadme(line) {
  return `${f_README_BASE}\n## 待人工确认\n\n${line}\n`;
}
// 私有：用例文档追加「未覆盖范围」节（items 为列表条目行数组）。
function f_uncoveredSection(items) {
  return `### 未覆盖范围\n\n${items.join('\n')}\n`;
}

// 私有：装配一次完善运行；readme 为领取后写入的条目 README 全文，uncovered 为用例文档追加的未覆盖范围节。
async function f_setup(t, { readme = f_README_BASE, uncovered = '' } = {}) {
  fs.t_mock({ exclude: [fileURLToPath(new URL('../../../../', import.meta.url)), fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_lintCommand);
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  // 私有装配：ESLint 配置原样来自仓库，不另造规则；清单的依赖声明取自仓库，命令入口声明样例自己的桩入口。
  for (const name of ['package.json', 'eslint.config.mjs']) {
    fs.writeFileSync(`${f_ROOT}/${name}`, name === 'package.json' ? f_sampleManifest() : fs.readFileSync(`${f_REPOSITORY}${name}`, 'utf8'));
  }
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, status: 'accepted', title: '完成核验', createdAt: '2026-10-08T00:00:00Z', history: [] }));
  fs.writeFileSync(`${f_DOC}/README.md`, '# 回执核验\n\n待补充\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'scripts/atb.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  // REQ-20261201-012：loop 世界领取即开新一轮，不再有 refine create。
  const next = await f_reserveLegacyRefine(agent, 'refine-test');
  const run = JSON.parse(next.out);
  // 领取后写入本轮分析产出：登记用例、条目 README（可带待人工确认节）与未覆盖范围节。
  fs.writeFileSync(`${f_ROOT}/${f_FILE}`, f_SOURCE);
  fs.writeFileSync(`${f_DOC}/README.md`, readme);
  fs.writeFileSync(`${f_DOC}/test-cases.md`, `# 用例\n\n${f_ref()}\n${uncovered ? `\n${uncovered}` : ''}`);
  return { agent, run, git };
}
function f_state() { return JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, 'utf8')); }
function f_ledger(runId) { return JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/refine/runs/${runId}/run.json`, 'utf8')); }

/**
 * 场景：SC-01 条目文档登记项结论为「待答复」时，完成回执必须被拒（真实入口：宿主终端执行 atb refine done）。
 * 输入：【文件】README 待人工确认节登记 PEND-01（结论：待答复）；【Git】dev 基线，领取后文档已变更。
 * 预期：退出码非 0，报错点名 PEND-01 与所在文件并提示 refine hold 作答；条目保持已接受、运行不记完成。
 * 单号：REQ-20261211-006。
 */
test('SC-01 悬空待确认项完成被拒', async function testDanglingPendingRejectsDone(t) {
  const { agent, run } = await f_setup(t, {
    readme: f_pendingReadme('- PEND-01：是否一并修复关联入口。（结论：待答复）'),
  });
  assert.equal(f_state().status, 'accepted', '回执前条目保持已接受');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '悬空项未清零的回执', '--json']);
  // 预期 1：完成被拒——结论为待答复的登记项是悬空项，不得记完成
  assert.notEqual(result.code, 0, '存在结论为待答复的登记项时完成必须被拒');
  // 预期 2：报错逐项点名悬空编号与所在文件，并指引经 refine hold 由人工作答
  assert.match(result.err + result.out, /PEND-01/, '拒绝信息应点名悬空编号 PEND-01');
  assert.match(result.err + result.out, /README/, '拒绝信息应指出登记项所在文件');
  assert.match(result.err + result.out, /refine hold|出路|作答/, '拒绝信息应给出合规出路与作答通道');
  // 预期 3：条目保持已接受、运行不记完成，修正后可原 RUN-ID 重试
  assert.equal(f_state().status, 'accepted', '拒绝后条目不得被自动计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝时运行账本不得记完成');
});

/**
 * 场景：SC-02 登记项整行缺「结论：」字段时同样视为悬空，完成被拒（真实入口：atb refine done）。
 * 输入：【文件】README 待人工确认节登记 PEND-01 但整行无结论字段；【Git】dev 基线。
 * 预期：退出码非 0，报错点名 PEND-01 缺结论；条目保持已接受、运行不记完成。
 * 单号：REQ-20261211-006。
 */
test('SC-02 待确认项缺结论字段完成被拒', async function testPendingWithoutConclusionRejectsDone(t) {
  const { agent, run } = await f_setup(t, {
    readme: f_pendingReadme('- PEND-01：是否一并修复关联入口。'),
  });
  assert.equal(f_state().status, 'accepted', '回执前条目保持已接受');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '缺结论字段的回执', '--json']);
  // 预期 1：缺结论字段的登记项视为悬空，完成被拒
  assert.notEqual(result.code, 0, '登记项整行缺结论字段时完成必须被拒');
  // 预期 2：报错点名编号与所在文件
  assert.match(result.err + result.out, /PEND-01/, '拒绝信息应点名缺结论的登记项 PEND-01');
  assert.match(result.err + result.out, /README/, '拒绝信息应指出登记项所在文件');
  // 预期 3：条目保持已接受、运行不记完成
  assert.equal(f_state().status, 'accepted', '拒绝后条目不得被自动计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝时运行账本不得记完成');
});

/**
 * 场景：SC-03 「另立单」结论缺新条目编号属于合规结论缺要素，完成被拒（真实入口：atb refine done）。
 * 输入：【文件】README 登记 PEND-01 结论为另立单但没有写条目编号；【Git】dev 基线。
 * 预期：退出码非 0，报错点名 PEND-01 缺编号；条目保持已接受、运行不记完成。
 * 单号：REQ-20261211-006。
 */
test('SC-03 另立单缺编号完成被拒', async function testNewItemConclusionWithoutIdRejectsDone(t) {
  const { agent, run } = await f_setup(t, {
    readme: f_pendingReadme('- PEND-01：是否另立单处理关联缺陷。（结论：另立单——）'),
  });
  assert.equal(f_state().status, 'accepted', '回执前条目保持已接受');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '另立单缺编号的回执', '--json']);
  // 预期 1：另立单缺编号视为结论缺要素，完成被拒
  assert.notEqual(result.code, 0, '另立单结论缺新条目编号时完成必须被拒');
  // 预期 2：报错点名编号并指出缺的要素
  assert.match(result.err + result.out, /PEND-01/, '拒绝信息应点名结论缺要素的登记项 PEND-01');
  assert.match(result.err + result.out, /编号/, '拒绝信息应说明缺的是新条目编号');
  // 预期 3：条目保持已接受、运行不记完成
  assert.equal(f_state().status, 'accepted', '拒绝后条目不得被自动计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝时运行账本不得记完成');
});

/**
 * 场景：SC-04 未覆盖范围有登记项而无用户结论时完成被拒，且已有结论的项不再拦截（真实入口：atb refine done）。
 * 输入：【文件】test-cases.md 未覆盖范围节 UC-01 已结论不做、UC-02 缺结论；【Git】dev 基线。
 * 预期：退出码非 0，报错点名 UC-02 与所在文件；条目保持已接受、运行不记完成。
 * 单号：REQ-20261211-006。
 */
test('SC-04 未覆盖范围缺结论只点名缺结论项', async function testUncoveredWithoutConclusionRejectsDone(t) {
  const { agent, run } = await f_setup(t, {
    uncovered: f_uncoveredSection([
      '- UC-01：项目列表随看板下发。（结论：不做——当前看板形态不需要）',
      '- UC-02：会话入口提示文案统一。（结论：待结论）',
    ]),
  });
  assert.equal(f_state().status, 'accepted', '回执前条目保持已接受');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '未覆盖范围缺结论的回执', '--json']);
  // 预期 1：存在无用户结论的未覆盖项时完成被拒
  assert.notEqual(result.code, 0, '未覆盖范围存在无结论登记项时完成必须被拒');
  // 预期 2：报错点名缺结论的 UC-02 与所在文件；已有结论的 UC-01 不是拦截对象
  assert.match(result.err + result.out, /UC-02/, '拒绝信息应点名缺结论的登记项 UC-02');
  assert.match(result.err + result.out, /test-cases/, '拒绝信息应指出登记项所在文件');
  // 预期 3：条目保持已接受、运行不记完成
  assert.equal(f_state().status, 'accepted', '拒绝后条目不得被自动计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝时运行账本不得记完成');
});

/**
 * 场景：SC-05 「做」结论引用 README 规格清单中不存在的规格编号时完成被拒（真实入口：atb refine done）。
 * 输入：【文件】test-cases.md 未覆盖范围 UC-01 结论为做——转 SPEC-09，README 规格清单无 SPEC-09；【Git】dev 基线。
 * 预期：退出码非 0，报错点名 SPEC-09；条目保持已接受、运行不记完成。
 * 单号：REQ-20261211-006。
 */
test('SC-05 做结论引用不存在的规格被拒', async function testDoConclusionMissingSpecRejectsDone(t) {
  const { agent, run } = await f_setup(t, {
    uncovered: f_uncoveredSection([
      '- UC-01：项目列表随看板下发。（结论：做——转 SPEC-09）',
    ]),
  });
  assert.equal(f_state().status, 'accepted', '回执前条目保持已接受');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '做引用缺规格的回执', '--json']);
  // 预期 1：做引用的规格编号不在 README 规格清单时完成被拒
  assert.notEqual(result.code, 0, '做结论引用不存在的规格编号时完成必须被拒');
  // 预期 2：报错点明引用的编号不在 README 规格清单
  assert.match(result.err + result.out, /SPEC-09/, '拒绝信息应点明引用的规格编号 SPEC-09');
  assert.match(result.err + result.out, /README/, '拒绝信息应指出规格清单所在文件');
  // 预期 3：条目保持已接受、运行不记完成
  assert.equal(f_state().status, 'accepted', '拒绝后条目不得被自动计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝时运行账本不得记完成');
});

/**
 * 场景：护栏——条目无待人工确认登记项、无未覆盖范围登记项时完成照常通过（真实入口：atb refine done）。
 * 输入：【文件】README 三段正文无登记项；用例文档只有登记引用；【Git】dev 基线。
 * 预期：完成成功、系统提交产出并自动转入计划；核验不新增任何输入要求。
 * 单号：REQ-20261211-006。
 */
test('护栏 无事项条目照常完成', async function testCleanItemCompletesNormally(t) {
  const { agent, run, git } = await f_setup(t);
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '无登记项照常完成', '--json']);
  // 预期 1：无登记项不新增门槛，完成成功并自动转入计划
  assert.equal(result.code, 0, `无登记项条目应照常完成：${result.err}`);
  assert.equal(f_state().status, 'planned', '完成成功后条目应自动转入计划');
  assert.equal(f_ledger(run.runId).phase, 'done', '完成成功应记入运行账本');
  // 预期 2：分析产出照常由系统提交入库
  assert.ok(git.i_log().some(c => c.subject.includes(f_ID)), '分析产出应有归属本单的系统提交');
});

/**
 * 场景：护栏——登记项结论全部合规（已答复 / 另立单 / 不处理、未覆盖项均不做）时完成照常通过（真实入口：atb refine done）。
 * 输入：【文件】README 待人工确认三项结论合规；用例文档未覆盖范围一项结论不做；【Git】dev 基线。
 * 预期：完成成功并自动转入计划，合规结论不拦截。
 * 单号：REQ-20261211-006。
 */
test('护栏 结论齐全条目照常完成', async function testConcludedItemsCompleteNormally(t) {
  const { agent, run } = await f_setup(t, {
    readme: f_pendingReadme([
      '- PEND-01：是否一并修复关联入口。（结论：已答复——随本单修复；落实：已纳入本单规格）',
      '- PEND-02：小问题是否另立单。（结论：另立单——REQ-20261008-002）',
      '- PEND-03：提示文案是否调整。（结论：不处理——影响仅限提示文案）',
    ].join('\n')),
    uncovered: f_uncoveredSection([
      '- UC-01：项目列表随看板下发。（结论：不做——当前看板形态不需要）',
    ]),
  });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '结论齐全照常完成', '--json']);
  // 预期 1：三种合规结论与不做结论均放行，完成成功并自动转入计划
  assert.equal(result.code, 0, `结论齐全条目应照常完成：${result.err}`);
  assert.equal(f_state().status, 'planned', '完成成功后条目应自动转入计划');
  assert.equal(f_ledger(run.runId).phase, 'done', '完成成功应记入运行账本');
});
