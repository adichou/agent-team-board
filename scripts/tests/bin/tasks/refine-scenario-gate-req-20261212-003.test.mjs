// REQ-20261212-003 SPEC-04：refine done 的场景引用与处置核验（衔接既有规格映射核验与
// REQ-20261211-006 悬空项核验）。经宿主终端工具完整执行 atb.mjs（i_createMockAgent），业务真实
// 运行，看板数据落 lite 内存卷；外部 ESLint 命令边界由本文件承接（真实规则检查样例文件），
// node --test 红灯检查提供样例 TAP。装配与写法沿用 refine-pending-gate-req-20261211-006.test.mjs。
// 覆盖面：场景对应引用缺规格 / 缺闭合标记 / 处置引用落空 / 用例编号落空 → 完成被拒（红灯，
// 待核验实现转绿）；无场景登记与登记闭合合规 → 照常完成（护栏，不登记）。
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

const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-refine-scenario-gate-')));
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

// 条目基础正文：三段齐全、含一条编号规格（供规格映射核验）、探测文本不含界面关键词，不触发 UI 演示三查。
const f_README_BASE = [
  '# 场景核验',
  '',
  '## 背景',
  '分析执行者在用例文档登记会改变业务结果的关键场景。',
  '## 痛点',
  '场景的引用与处置无人校验，引用落空无人发现。',
  '## 规格',
  '- SPEC-01 样例规格：场景核验随完成回执执行，登记项引用与处置闭合才记完成。',
  '',
].join('\n');
// 私有：领取后写入的用例文档全文——SPEC-01 条目（完整规格文字 + 样例引用 + 专用用例说明块），
// scenarios 为场景登记节内的列表条目行数组（null 表示整节缺失）。
function f_caseDoc(scenarios) {
  const registry = Array.isArray(scenarios) ? [`## 场景登记`, '', ...scenarios, ''] : [];
  return [
    '# 用例',
    '',
    '### SPEC-01 样例规格',
    '',
    'SPEC-01 样例规格：场景核验随完成回执执行，登记项引用与处置闭合才记完成。',
    '',
    f_ref(),
    '',
    '##### SC-01 样例用例说明块',
    '',
    '样例引用为核验装配提供 code-ref-js 用例引用与专用用例说明块。',
    '',
    ...registry,
  ].join('\n');
}
// 私有：用例文档追加「未覆盖范围」节（items 为列表条目行数组）——处置合规变体配套。
function f_uncoveredSection(items) {
  return [`### 未覆盖范围`, '', ...items, ''].join('\n');
}

// 私有：装配一次完善运行；readme 为领取后写入的条目 README 全文，scenarios 为场景登记行数组
//（null 表示节缺失），uncovered 为用例文档追加的未覆盖范围节文字（含前导空行）。
async function f_setup(t, { readme = f_README_BASE, scenarios = null, uncovered = '' } = {}) {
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
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, status: 'accepted', title: '场景核验', createdAt: '2026-10-08T00:00:00Z', history: [] }));
  fs.writeFileSync(`${f_DOC}/README.md`, '# 场景核验\n\n待补充\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'scripts/atb.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  // REQ-20261201-012：loop 世界领取即开新一轮，不再有 refine create。
  const next = await f_reserveLegacyRefine(agent, 'refine-test');
  const run = JSON.parse(next.out);
  // 领取后写入本轮分析产出：登记用例（样例红灯）、条目 README 与用例文档（可带场景登记节与未覆盖范围节）。
  fs.writeFileSync(`${f_ROOT}/${f_FILE}`, f_SOURCE);
  fs.writeFileSync(`${f_DOC}/README.md`, readme);
  fs.writeFileSync(`${f_DOC}/test-cases.md`, f_caseDoc(scenarios) + uncovered);
  return { agent, run, git };
}
function f_state() { return JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, 'utf8')); }
function f_ledger(runId) { return JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/refine/runs/${runId}/run.json`, 'utf8')); }

/**
 * 场景：SC-01 场景对应引用的规格编号不在 README 规格清单时，完成回执必须被拒（真实入口：宿主终端执行 atb refine done）。
 * 输入：【文件】用例文档场景登记 SCEN-01 写「（对应：SPEC-99 SC-01）」，README 规格清单无 SPEC-99；【Git】dev 基线，领取后文档已变更。
 * 预期：退出码非 0，报错点名 SCEN-01 与 SPEC-99、指出所在文件并给修正方式；条目保持已接受、运行不记完成。
 * 单号：REQ-20261212-003。
 */
test('SC-01 对应引用缺规格完成被拒', async function testScenarioRefMissingSpecRejectsDone(t) {
  const { agent, run } = await f_setup(t, {
    scenarios: ['- SCEN-01：用户打开项目后被撤销权限。（对应：SPEC-99 SC-01）'],
  });
  assert.equal(f_state().status, 'accepted', '回执前条目保持已接受');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '场景引用落空的回执', '--json']);
  // 预期 1：对应引用的规格编号不在 README 规格清单时完成被拒
  assert.notEqual(result.code, 0, '场景对应引用不存在的规格编号时完成必须被拒');
  // 预期 2：报错点名场景编号与缺失的规格编号，并指出登记所在文件
  assert.match(result.err + result.out, /SCEN-01/, '拒绝信息应点名场景编号 SCEN-01');
  assert.match(result.err + result.out, /SPEC-99/, '拒绝信息应点明引用的规格编号 SPEC-99');
  assert.match(result.err + result.out, /test-cases/, '拒绝信息应指出登记项所在文件');
  // 预期 3：条目保持已接受、运行不记完成，修正后可原 RUN-ID 重试
  assert.equal(f_state().status, 'accepted', '拒绝后条目不得被自动计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝时运行账本不得记完成');
});

/**
 * 场景：SC-02 场景登记项缺「对应」与「处置」闭合标记时，完成回执必须被拒（真实入口：atb refine done）。
 * 输入：【文件】用例文档场景登记 SCEN-01 只写场景描述，无任何闭合标记；【Git】dev 基线。
 * 预期：退出码非 0，报错点名 SCEN-01 并说明两种闭合写法；条目保持已接受、运行不记完成。
 * 单号：REQ-20261212-003。
 */
test('SC-02 场景缺闭合标记完成被拒', async function testScenarioWithoutClosureRejectsDone(t) {
  const { agent, run } = await f_setup(t, {
    scenarios: ['- SCEN-01：用户打开项目后被撤销权限再提交尚未保存的编辑。'],
  });
  assert.equal(f_state().status, 'accepted', '回执前条目保持已接受');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '场景缺闭合标记的回执', '--json']);
  // 预期 1：场景既无对应也无处置闭合标记时完成被拒
  assert.notEqual(result.code, 0, '场景登记缺闭合标记时完成必须被拒');
  // 预期 2：报错点名场景编号并说明两种闭合写法
  assert.match(result.err + result.out, /SCEN-01/, '拒绝信息应点名缺闭合标记的场景 SCEN-01');
  assert.match(result.err + result.out, /对应/, '拒绝信息应说明「对应」闭合写法');
  assert.match(result.err + result.out, /处置/, '拒绝信息应说明「处置」闭合写法');
  // 预期 3：条目保持已接受、运行不记完成
  assert.equal(f_state().status, 'accepted', '拒绝后条目不得被自动计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝时运行账本不得记完成');
});

/**
 * 场景：SC-03 场景处置引用的未覆盖编号不在未覆盖范围节时，完成回执必须被拒（真实入口：atb refine done）。
 * 输入：【文件】用例文档场景登记 SCEN-01 写「（处置：UC-99）」，未覆盖范围节无 UC-99；【Git】dev 基线。
 * 预期：退出码非 0，报错点名 SCEN-01 与 UC-99、指出修正方式；条目保持已接受、运行不记完成。
 * 单号：REQ-20261212-003。
 */
test('SC-03 处置引用落空完成被拒', async function testScenarioUncoveredRefMissingRejectsDone(t) {
  const { agent, run } = await f_setup(t, {
    scenarios: ['- SCEN-01：列表下发场景不单独验证。（处置：UC-99）'],
  });
  assert.equal(f_state().status, 'accepted', '回执前条目保持已接受');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '处置引用落空的回执', '--json']);
  // 预期 1：处置引用的未覆盖编号不存在时完成被拒
  assert.notEqual(result.code, 0, '处置引用的未覆盖编号不在未覆盖范围节时完成必须被拒');
  // 预期 2：报错点名场景编号与落空的编号，并指出登记所在文件
  assert.match(result.err + result.out, /SCEN-01/, '拒绝信息应点名场景编号 SCEN-01');
  assert.match(result.err + result.out, /UC-99/, '拒绝信息应点明引用的未覆盖编号 UC-99');
  assert.match(result.err + result.out, /test-cases/, '拒绝信息应指出登记项所在文件');
  // 预期 3：条目保持已接受、运行不记完成
  assert.equal(f_state().status, 'accepted', '拒绝后条目不得被自动计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝时运行账本不得记完成');
});

/**
 * 场景：SC-04 场景对应引用的用例编号不在对应规格条目内时，完成回执必须被拒（真实入口：atb refine done）。
 * 输入：【文件】用例文档场景登记 SCEN-01 写「（对应：SPEC-01 SC-88）」，SPEC-01 条目内只有 SC-01 用例说明块；【Git】dev 基线。
 * 预期：退出码非 0，报错点名 SCEN-01 与 SC-88；条目保持已接受、运行不记完成。
 * 单号：REQ-20261212-003。
 */
test('SC-04 用例编号落空完成被拒', async function testScenarioCaseRefMissingRejectsDone(t) {
  const { agent, run } = await f_setup(t, {
    scenarios: ['- SCEN-01：提交时权限已撤销的草稿保留。（对应：SPEC-01 SC-88）'],
  });
  assert.equal(f_state().status, 'accepted', '回执前条目保持已接受');
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '用例编号落空的回执', '--json']);
  // 预期 1：对应引用的用例编号不在对应规格条目内时完成被拒
  assert.notEqual(result.code, 0, '场景对应引用的用例编号落空时完成必须被拒');
  // 预期 2：报错点名场景编号与落空的用例编号，并指出登记所在文件
  assert.match(result.err + result.out, /SCEN-01/, '拒绝信息应点名场景编号 SCEN-01');
  assert.match(result.err + result.out, /SC-88/, '拒绝信息应点明引用的用例编号 SC-88');
  assert.match(result.err + result.out, /test-cases/, '拒绝信息应指出登记项所在文件');
  // 预期 3：条目保持已接受、运行不记完成
  assert.equal(f_state().status, 'accepted', '拒绝后条目不得被自动计划');
  assert.notEqual(f_ledger(run.runId).phase, 'done', '拒绝时运行账本不得记完成');
});

/**
 * 场景：护栏——条目无场景登记节时完成照常通过，核验不新增任何输入要求（真实入口：atb refine done）。
 * 输入：【文件】README 与用例文档无场景登记节；【Git】dev 基线。
 * 预期：完成成功、系统提交产出并自动转入计划。
 * 单号：REQ-20261212-003。
 */
test('护栏 无场景登记条目照常完成', async function testCleanItemCompletesNormally(t) {
  const { agent, run, git } = await f_setup(t);
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '无场景登记照常完成', '--json']);
  // 预期 1：无场景登记节不新增门槛，完成成功并自动转入计划
  assert.equal(result.code, 0, `无场景登记条目应照常完成：${result.err}`);
  assert.equal(f_state().status, 'planned', '完成成功后条目应自动转入计划');
  assert.equal(f_ledger(run.runId).phase, 'done', '完成成功应记入运行账本');
  // 预期 2：分析产出照常由系统提交入库
  assert.ok(git.i_log().some(c => c.subject.includes(f_ID)), '分析产出应有归属本单的系统提交');
});

/**
 * 场景：护栏——场景登记闭合合规（对应与处置引用均存在、未覆盖项结论合规）时完成照常通过（真实入口：atb refine done）。
 * 输入：【文件】场景登记两项分别对应 SPEC-01 SC-01 与处置 UC-01；未覆盖范围节 UC-01 结论合规；【Git】dev 基线。
 * 预期：完成成功并自动转入计划，闭合合规的场景登记不拦截。
 * 单号：REQ-20261212-003。
 */
test('护栏 闭合合规条目照常完成', async function testConcludedScenarioCompletesNormally(t) {
  const { agent, run } = await f_setup(t, {
    scenarios: [
      '- SCEN-01：用户打开项目后被撤销权限。（对应：SPEC-01 SC-01）',
      '- SCEN-02：列表下发场景不单独验证。（处置：UC-01）',
    ],
    uncovered: f_uncoveredSection(['- UC-01：列表下发场景不单独验证。（结论：不做——现有看板形态不需要）']),
  });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '闭合合规照常完成', '--json']);
  // 预期 1：对应与处置闭合合规、未覆盖项结论合规时完成成功并自动转入计划
  assert.equal(result.code, 0, `闭合合规条目应照常完成：${result.err}`);
  assert.equal(f_state().status, 'planned', '完成成功后条目应自动转入计划');
  assert.equal(f_ledger(run.runId).phase, 'done', '完成成功应记入运行账本');
});
