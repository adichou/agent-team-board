// BUG-20261212-009 上报规格映射的退回反馈不应出现需求/Bug 单号：经 Agent CLI 真实入口
//（atb report --dry-run 只读试运行）用映射不齐的条目文档触发 blocked 反馈，反馈全文除条目号外
// 不得出现完整单号，且仍逐条指出不合格项与修正口径。世界与 REQ-20261201-003 的映射用例同形：
// lite-git 工作区 + 真实 CLI + 生产 lint 配置内存核验，零真实进程。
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

const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-mapping-feedback-')));
const f_ROOT = path.join(f_TEMP, 'project');
// Node 的真实依赖解析同时服务内存项目和与其同级的条目工作区。
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
after(() => { fs.t_unmock(); fs.rmSync(f_TEMP, { recursive: true, force: true }); });
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20260101-100';
const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
const f_DOC_REL = `agent-team-board/data/requirements/${f_ID}`;
const f_STATUS = `${f_BOARD}/runtime/status/${f_ID}.json`;
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_FILE = 'scripts/tests/bin/tasks/sample-mapping-feedback.test.mjs';

// 样例条目的带编号规格清单：编号 → 完整规格文字（与 README 规格项逐字一致）。
const f_SPECS = [
  ['SPEC-01', '开发上报核对规格映射。 样例规格甲。'],
  ['SPEC-02', '以提交版本为准。 样例规格乙。'],
];
const f_PLANNED_HISTORY = [{ from: 'accepted', to: 'planned', at: '2026-12-01T01:00:00Z', by: 'human' }];
const f_README_NUMBERED = `# 开发上报核对规格映射\n\n## 背景\nAI 开发完成后经 atb report 上报。\n\n## 痛点\n开发上报不核对规格和用例是否逐项对应。\n\n## 规格\n\n${f_SPECS.map(([id, text]) => `- **${id} ${text}**`).join('\n')}\n`;
const f_ANALYSIS_CASE = { title: '分析登记用例', name: 'testAnalysisCase', scene: '分析阶段登记的规格验收' };

// 私有：样本用例正文——回调具名，经真实 CLI 帮助命令取得退出码后断言。
function f_sampleCase({ title, name, scene }) {
  return `/** 场景：${scene} */
test('${title}', async function ${name}(t) {
  child.t_mock();
  t_install();
  t.after(() => child.t_unmock());
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '样本断言：帮助命令的退出码应等于用例期望');
});
`;
}

// 私有：外部 Node 测试运行器的输出是环境输入——样本用例回答断言失败（登记红灯输入）。
function f_runnerOutput() {
  return { status: 1, stdout: `TAP version 13\nnot ok 1 - ${f_ANALYSIS_CASE.title}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n1..1\n`, stderr: '' };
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

const f_ref = (method, file = f_FILE) => '```code-ref-js\n' + JSON.stringify({ path: file, method }) + '\n```';

// 私有：样例条目的用例文档——只保留部分规格的映射（缺 SPEC-02 触发 blocked 反馈）。
function f_casesDoc(entries) {
  const body = entries.map(([id, text]) => {
    const head = `### ${id} ${text}\n\n${text}\n\n${f_ref(f_ANALYSIS_CASE.name)}`;
    const scBlock = `\n\n#### 正常流程\n\n##### SC-${id.split('-')[1]} ${id} 的专用用例\n\n验证 ${id} 的规格（样本断言：帮助命令的退出码）。\n`;
    return (head + scBlock).trim() + '\n';
  });
  return `# 测试用例 — ${f_ID}\n\n## 具体用例\n\n${body.join('\n')}`;
}

// 私有：认领条目并返回工作区路径（前置断言认领成功）。
async function f_claim(agent) {
  const claimed = await agent.run(['claim', f_ID, '--by', 'dev-test']);
  assert.equal(claimed.code, 0, `装配：认领应成功：${claimed.err}`);
  const worktree = (await agent.json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', '装配：认领后 atb show --json 应给出工作区路径');
  return worktree.path;
}

// 私有：装配独立项目并返回 Agent 句柄。lint 配置原样取自仓库；readme / cases 为条目文档原文。
function f_world(t, { readme = f_README_NUMBERED, cases = f_casesDoc(f_SPECS) } = {}) {
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_boundaryCommand);
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/${f_FILE}`, `import assert from 'node:assert/strict';\nimport { test } from 'node:test';\nimport { fileURLToPath } from 'node:url';\nimport child from 'litenvi-node/lite-child_process.mjs';\nimport { t_install } from 'litenvi-node/lite-cmd-node.mjs';\n\n${f_sampleCase(f_ANALYSIS_CASE)}`);
  fs.writeFileSync(f_STATUS, JSON.stringify({ id: f_ID, status: 'planned', title: '开发上报核对规格映射', createdAt: '2026-12-01T00:00:00Z', history: f_PLANNED_HISTORY }));
  fs.writeFileSync(`${f_DOC}/README.md`, readme);
  fs.writeFileSync(`${f_DOC}/test-cases.md`, cases);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data', f_FILE]);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git };
}

// 私有：找出一篇文本里所有条目编号命中的行，返回「行号：命中编号」清单；无命中返回空数组。
// 只认完整编号（REQ-/BUG- + 8 位日期 + 3 位序号），不误伤 <REQ-ID>、REQ-/BUG- 等占位写法。
// 条目号与其工作区路径属条目本体引用，先剥离再扫描。
function f_itemIdHits(text) {
  const hits = [];
  for (const [index, line] of String(text ?? '').split('\n').entries()) {
    const found = line.match(/\b(?:REQ|BUG)-\d{8}-\d{3}\b/g);
    if (found) hits.push(`第${index + 1}行 ${found.join('、')}：${line.trim().slice(0, 40)}`);
  }
  return hits;
}

/**
 * 场景：上报规格映射退回反馈全文（除条目号外）不含看板条目编号，且仍逐条指出不合格项与修正口径。
 * 输入：【Git】已分析入库的条目；【命令】atb claim 后用例文档只保留 SPEC-01，经 atb report --dry-run
 *       只读试运行触发映射退回反馈。
 * 预期：试运行非零退出并逐条列出缺失的规格编号（SPEC-02 缺映射）；反馈全文除条目号外搜不到
 *       完整单号；以 README 规格为准补齐后重新上报的修正口径保留。
 * 单号：BUG-20261212-009
 */
test('SC-01 上报映射退回反馈除条目号外全文没有单号且指引完整', async function testReportMappingFeedbackHasNoRuleItemIds(t) {
  // 输入：映射不齐的条目文档 + 只读试运行
  const { agent } = f_world(t);
  const worktreePath = await f_claim(agent);
  fs.writeFileSync(path.join(worktreePath, f_DOC_REL, 'test-cases.md'), f_casesDoc([f_SPECS[0]]));
  const dry = await agent.run(['report', f_ID, '--dry-run']);

  // 预期 1：试运行真实退回并逐条指出缺失的规格编号（指引含义基线）
  assert.notEqual(dry.code, 0, `预期 1：存在映射问题时试运行应非零退出，实际 ${dry.code}`);
  const feedback = `${dry.out}\n${dry.err}`;
  assert.ok(feedback.includes('规格 SPEC-02 在用例文档没有对应条目'), `预期 1：反馈应点名 SPEC-02 缺映射，实际：${feedback.slice(0, 400)}`);
  assert.ok(feedback.includes('重新上报'), '预期 1：反馈应给出补齐后重新上报的修正口径');

  // 预期 2：反馈全文除条目号本身外没有条目编号（登记时判定行带规则单号，修复后应去编号仍可读）
  const hits = f_itemIdHits(feedback.split(`${f_ID}`).join('<条目号>'));
  assert.deepEqual(hits, [], `预期 2：上报映射退回反馈不应出现条目编号（条目号除外），命中：\n${hits.join('\n')}`);
});
