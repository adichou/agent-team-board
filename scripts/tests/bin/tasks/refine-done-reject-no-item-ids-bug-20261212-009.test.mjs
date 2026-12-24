// BUG-20261212-009 分析回执退回提示不应出现需求/Bug 单号：经真实 CLI（atb refine done）分别触发
// 规格映射核验退回与悬空待确认项退回，两段退回提示全文除条目号外不得出现完整单号，且仍能看懂
// 哪里不合格、怎么改。世界与 REQ-20261201-001 的规格基线用例同形：lite-git 工作区 + 真实 CLI +
// 生产 lint 配置内存核验，零真实进程。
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
import { i_sourceExcludeRoots } from '../../lib/installed-atb.mjs';

const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-refine-reject-')));
const f_ROOT = path.join(f_TEMP, 'project');
// Node 的真实依赖解析同时服务内存项目和与其同级的条目工作区。
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
after(() => { fs.t_unmock(); fs.rmSync(f_TEMP, { recursive: true, force: true }); });
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20260101-100';
const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_FILE = 'scripts/tests/bin/tasks/sample.test.mjs';
const f_ACCEPTED_HISTORY = [{ from: 'planned', to: 'accepted', at: '2026-11-28T01:00:00Z', by: 'human' }];

// 样本测试文件的导入区：每个样本用例经真实 CLI 帮助命令取得退出码后断言。
const f_SAMPLE_HEAD = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
`;
// 样本用例目录：title 为用例名，name 为回调方法名。
const f_CASE = { title: '映射示例触发红灯', name: 'testSampleCase', scene: '登记进入映射核验的样本测试' };
const f_README = '# 保存示例\n\n## 背景\n用户通过公开入口保存草稿。\n\n## 痛点\n需要知道草稿是否保存。\n';

// 私有：样本用例正文——回调具名，经真实 CLI 帮助命令取得退出码后断言；expected 为断言期望的退出码。
function f_sampleCase({ title, name, scene, expected = 1 }) {
  return `/** 场景：${scene}
 * 输入：经宿主终端执行 atb 帮助命令（node atb.mjs --help）。
 * 预期：帮助命令的退出码等于用例期望（${expected}）。
 * 单号：REQ-20260101-100。
 */
test('${title}', async function ${name}(t) {
  child.t_mock();
  t_install();
  t.after(() => child.t_unmock());
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, ${expected}, '样本断言：帮助命令的退出码应等于用例期望');
});
`;
}

// 私有：外部 Node 测试运行器的输出是环境输入——按名称模式逐个给出样本用例的结果（红灯输入）。
function f_runnerOutput() {
  return { status: 1, stdout: `TAP version 13\nnot ok 1 - ${f_CASE.title}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n1..1\n`, stderr: '' };
}

// 私有：外部命令边界。Node 测试运行器的输出按样本用例给出；ESLint 用仓库真实配置和官方 Linter 检查目标文件；其余调用回落内置实现。
function f_boundaryCommand(call) {
  if (call.argv.includes('--test')) return f_runnerOutput();
  if (!call.argv[0]?.includes('eslint')) return undefined;
  const cwd = call.options.cwd;
  const files = call.argv.filter(arg => arg.endsWith('.mjs') && !arg.includes('eslint'));
  const results = files.map(file => {
    const filename = path.resolve(cwd, file);
    const messages = new Linter({ cwd }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
    return { filePath: filename, messages, errorCount: messages.filter(m => m.severity === 2).length, warningCount: messages.filter(m => m.severity === 1).length };
  });
  return { status: results.some(r => r.errorCount || r.warningCount) ? 1 : 0, stdout: JSON.stringify(results), stderr: '' };
}

const f_refBody = (method) => JSON.stringify({ path: f_FILE, method }) + '\n';
const f_ref = (method) => '```code-ref-js\n' + f_refBody(method) + '```';

// 私有：装配独立项目并返回 Agent 句柄。lint 配置原样取自仓库；样本用例进入基线提交。
function f_world(t) {
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_boundaryCommand);
  mgr.t_defineUserCommand('npm', {
    i_runSync() { return { status: 1, stdout: '', stderr: '样例世界没有装配 npm 命令\n' }; },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/${f_FILE}`, f_SAMPLE_HEAD + f_sampleCase(f_CASE));
  fs.writeFileSync(f_STATUS, JSON.stringify({ id: f_ID, status: 'accepted', title: '保存示例', createdAt: '2026-11-28T00:00:00Z', history: f_ACCEPTED_HISTORY }));
  fs.writeFileSync(`${f_DOC}/README.md`, f_README);
  fs.writeFileSync(`${f_DOC}/test-cases.md`, `# 测试用例 — ${f_ID}\n\n## 具体用例\n\n### EXPECT 样本\n\n#### SC 样本用例\n\n样本说明。\n\n\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data', f_FILE]);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return i_createMockAgent({ projectRoot: f_ROOT });
}

// 私有：领取样本条目后写入本轮规格，用例文档由场景分别写入。
async function f_prepare(t) {
  const agent = f_world(t);
  const next = await agent.run(['refine', 'next', '--by', 'analysis', '--json']);
  const run = JSON.parse(next.out);
  const readme = f_README + '\n## 规格\n\n- **SPEC-01 保存草稿。** 提交后重新打开可读到草稿。\n';
  fs.writeFileSync(`${run.itemDir}/README.md`, readme);
  return { agent, next, run, readme };
}

// 私有：写入样本用例文档，编号可由场景设置为不一致。每项规格条目带自己的「##### SC-数字」用例说明块。
function f_writeCases(run, id) {
  const content = `# 用例\n\n## 用例统计\n\n1 例。\n\n## 具体用例\n\n### ${id} 保存草稿。\n\n提交后重新打开可读到草稿。\n\n##### SC-01 保存草稿\n\n- 对应预期：${id}。\n- 操作：登记进入映射核验的样本测试。\n- 预期：帮助命令的退出码等于用例期望（红灯输入）。\n\n${f_ref(f_CASE.name)}\n`;
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, content);
  return content;
}

// 私有：经真实 CLI 上报当前轮次。
function f_submit(agent, run) {
  return agent.run(['refine', 'done', run.runId, '--summary', '核对草稿规格与用例', '--json']);
}

// 私有：找出一篇文本里所有条目编号命中的行，返回「行号：命中编号」清单；无命中返回空数组。
// 只认完整编号（REQ-/BUG- + 8 位日期 + 3 位序号），不误伤 <REQ-ID>、REQ-/BUG- 等占位写法。
// 条目号与工作区路径属条目本体引用，先剥离再扫描。
function f_itemIdHits(text) {
  const hits = [];
  for (const [index, line] of String(text ?? '').split('\n').entries()) {
    const found = line.match(/\b(?:REQ|BUG)-\d{8}-\d{3}\b/g);
    if (found) hits.push(`第${index + 1}行 ${found.join('、')}：${line.trim().slice(0, 40)}`);
  }
  return hits;
}

// 私有：对退回输出断言除条目号外无单号（工作区路径含条目编号，一并剥离）。
function f_assertNoRuleIds(label, output) {
  const cleaned = String(output).split(`${f_ID}`).join('<条目号>');
  const hits = f_itemIdHits(cleaned);
  assert.deepEqual(hits, [], `${label}不应出现条目编号（条目号除外），命中：\n${hits.join('\n')}`);
}

/**
 * 场景：规格映射不一致时 atb refine done 退回，提示全文（除条目号外）不含条目编号且仍指明修法。
 * 输入：【文件】登记引用与红灯样本齐备的用例文档，但编号写为 SPEC-02 与 README 的 SPEC-01 不一致。
 * 预期：上报被退回（非 0 退出），提示指出不一致编号、以提交版 README 为准修订并原 RUN-ID 重报；
 *       提示全文除条目号外搜不到完整单号。
 * 单号：BUG-20261212-009
 */
test('SC-01 规格映射退回提示除条目号外全文没有单号且指明修法', async function testSpecMappingRejectMessage(t) {
  const { agent, next, run } = await f_prepare(t);
  assert.equal(next.code, 0, '装配：应领取独立工作区');
  // 输入：用例文档编号与 README 规格不一致，经真实 CLI 上报
  f_writeCases(run, 'SPEC-02');
  const rejected = await f_submit(agent, run);

  // 预期 1：上报真实被退回，提示指出不一致编号与修正口径（指引含义基线）
  assert.notEqual(rejected.code, 0, '预期 1：映射不一致应退回（非 0 退出）');
  const feedback = `${rejected.err}\n${rejected.out}`;
  assert.ok(feedback.includes('规格映射核验未通过'), '预期 1：提示应说明规格映射核验未通过');
  assert.ok(feedback.includes('SPEC-01'), '预期 1：提示应指出不一致的规格编号');
  assert.ok(feedback.includes('重新执行 refine done') || feedback.includes('重新上报') || feedback.includes('重新报'),
    '预期 1：提示应给出修正后如何重报的口径');

  // 预期 2：退回提示全文除条目号外没有条目编号
  f_assertNoRuleIds('规格映射退回提示', feedback);
});

/**
 * 场景：条目文档带悬空待确认项时 atb refine done 退回，提示全文（除条目号外）不含条目编号且给出三种出路。
 * 输入：【文件】用例文档与 README 规格一致，但 README 带「待人工确认」节且 PEND 项缺结论字段。
 * 预期：上报被退回（非 0 退出），提示点名悬空项并列出三种出路（已答复／另立单／不处理）；
 *       提示全文除条目号外搜不到完整单号。
 * 单号：BUG-20261212-009
 */
test('SC-02 悬空待确认退回提示除条目号外全文没有单号且列出出路', async function testPendingGateRejectMessage(t) {
  const { agent, next, run, readme } = await f_prepare(t);
  assert.equal(next.code, 0, '装配：应领取独立工作区');
  // 输入：用例文档与规格一致；README 追加悬空待确认登记项（缺「（结论：…）」字段）
  f_writeCases(run, 'SPEC-01');
  fs.writeFileSync(`${run.itemDir}/README.md`,
    `${readme}\n## 待人工确认\n\n- PEND-1 示例待确认事项：影响范围是否包含历史数据。\n`);
  const rejected = await f_submit(agent, run);

  // 预期 1：上报真实被退回，提示点名悬空项与三种出路（指引含义基线）
  assert.notEqual(rejected.code, 0, '预期 1：悬空待确认应退回（非 0 退出）');
  const feedback = `${rejected.err}\n${rejected.out}`;
  assert.ok(feedback.includes('完成核验未通过'), '预期 1：提示应说明完成核验未通过');
  assert.ok(feedback.includes('PEND-1'), '预期 1：提示应点名悬空的待确认编号');
  assert.ok(feedback.includes('另立单') && feedback.includes('不处理'), '预期 1：提示应列出待确认项的出路口径');

  // 预期 2：退回提示全文除条目号外没有条目编号
  f_assertNoRuleIds('悬空待确认退回提示', feedback);
});
