// REQ-20260916-008 规格条目「没有专用用例」判定：规格条目只有 code-ref-js 引用块、条目范围内没有
// 「##### SC-xx」用例说明块时要被拦下并写明规格编号与被复用的用例；条目内写一行「豁免专用用例：理由」
//（全角冒号、理由非空）才放行。既有三项判定（同编号、文字一致、至少一个引用）行为不变。
// 两条上报路径各成一个假世界：分析回执（refine next → refine done）与开发上报（claim → atb report /
// report --dry-run / loop 领取后的 run receipt）。经 Agent CLI 驱动完整 atb 逻辑，环境数据仅落 lite
// 内存卷；外部 Node 测试运行器与 ESLint 命令在命令边界承接。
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

// 私有：两个假世界的内存卷根（真盘临时目录只借路径，数据全部落卷，结束时清理）。
const f_TEMP_R = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-no-dedicated-refine-')));
const f_TEMP_D = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-no-dedicated-report-')));
const f_ROOT_R = path.join(f_TEMP_R, 'project');
const f_ROOT_D = path.join(f_TEMP_D, 'project');
// Node 的真实依赖解析同时服务内存项目和与其同级的条目工作区。
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP_R, 'node_modules'), 'dir');
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP_D, 'node_modules'), 'dir');
after(() => {
  fs.t_unmock();
  fs.rmSync(f_TEMP_R, { recursive: true, force: true });
  fs.rmSync(f_TEMP_D, { recursive: true, force: true });
});
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_FILE = 'scripts/tests/bin/tasks/sample-req-20260916-008.test.mjs';
// 样本用例目录：title 为用例名，name 为回调方法名。
const f_CASE = { title: '规格映射样例红灯', name: 'testSpecMappingSample', scene: '登记进入规格映射核验的样本测试' };
const f_ID_R = 'REQ-20261204-202'; // 分析回执世界的样例条目
const f_ID_D = 'REQ-20261204-201'; // 开发上报世界的样例条目
const f_ID_BUG = 'BUG-20261204-203'; // 无编号规格（Bug 条目）的样例条目
const f_BOARD_R = `${f_ROOT_R}/agent-team-board`;
const f_BOARD_D = `${f_ROOT_D}/agent-team-board`;
const f_DOC_R = `${f_BOARD_R}/data/requirements/${f_ID_R}`;
const f_DOC_D = `${f_BOARD_D}/data/requirements/${f_ID_D}`;
const f_DOC_REL_D = `agent-team-board/data/requirements/${f_ID_D}`;
const f_STATUS_D = `${f_BOARD_D}/runtime/status/${f_ID_D}.json`;
const f_LOCK_D = `${f_BOARD_D}/runtime/.locks/${f_ID_D}.lock`;
const f_PLANNED_HISTORY = [{ from: 'accepted', to: 'planned', at: '2026-12-03T01:00:00Z', by: 'human' }];
const f_ACCEPTED_HISTORY = [{ from: 'planned', to: 'accepted', at: '2026-12-03T00:30:00Z', by: 'human' }];

// 样本测试文件的导入区：样本用例经真实 CLI 帮助命令取得退出码后断言（运行器输出由命令边界给出）。
const f_SAMPLE_HEAD = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
`;
// 私有：样本用例正文——回调具名，经真实 CLI 帮助命令取得退出码后断言。
function f_sampleCase({ title, name, scene }) {
  return `/** 场景：${scene}
 * 输入：经宿主终端执行 atb 帮助命令（node atb.mjs --help）。
 * 预期：帮助命令的退出码等于用例期望（1）。
 * 单号：REQ-20260916-008。
 */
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

// 私有：code-ref-js 引用块原文——登记样本用例（path + method）。
const f_REF = '```code-ref-js\n' + JSON.stringify({ path: f_FILE, method: f_CASE.name }) + '\n```';
// 私有：缺 method 字段的引用块（登记内容不可解析的样例）。
const f_REF_BAD = '```code-ref-js\n' + JSON.stringify({ path: f_FILE }) + '\n```';
// 私有：豁免行的三种形态——有效（全角冒号+非空理由）、半角冒号、空理由。
const f_EXEMPT_OK = '豁免专用用例：本规格由既有用例覆盖，已人工核对';
const f_EXEMPT_HALF = '豁免专用用例:本规格由既有用例覆盖';
const f_EXEMPT_EMPTY = '豁免专用用例：';

// 私有：样例条目的带编号规格清单（编号 → 完整规格文字，与 README 规格项逐字一致）。
const f_SPECS = [
  ['SPEC-01', '保存草稿。 样例规格甲。'],
  ['SPEC-02', '读取草稿。 样例规格乙。'],
  ['SPEC-03', '删除草稿。 样例规格丙。'],
];
// 私有：无编号规格的存量 README（规格节只有一句话，没有带编号的清单）。
const f_README_PLAIN = '# 规格样例\n\n## 背景\nAI 开发完成后经 atb report 上报。\n\n## 痛点\n开发上报不核对规格和用例是否逐项对应。\n\n## 规格\n开发上报核对规格映射；不通过时拦下。\n';
// 私有：Bug 条目的 README（问题现象 / 复现步骤 / 期望行为，没有规格节）。
const f_README_BUG = '# 修复样例\n\n## 问题现象\n草稿保存后丢失。\n\n## 复现步骤\n保存草稿后重新打开。\n\n## 期望行为\n草稿仍在。\n';

// 私有：带编号规格的 README——`## 规格` 节列出带编号清单。
function f_readmeOf(specs) {
  return `# 规格样例\n\n## 背景\nAI 分析补全 README 的规格清单。\n\n## 痛点\n规格与用例需要逐项对应。\n\n## 规格\n\n${specs.map(([id, text]) => `- **${id} ${text}**`).join('\n')}\n`;
}
// 私有：用例说明块（五级标题 + 正文）。
function f_scBlock() {
  return '##### SC-09 保存后重新打开仍为新值\n\n保存草稿后重新打开应读到相同内容。\n';
}
// 私有：样例条目的用例文档条目——sc：是否带用例说明块；scSub：说明块是否写进 #### 子小节；
// exempt：条目内的豁免行；ref：条目下的引用块原文（null 表示没有引用块）。
function f_entry({ id, text, sc = true, scSub = false, exempt = null, ref = f_REF }) {
  const lines = [`### ${id} ${text}`, '', text, ''];
  if (scSub) lines.push('#### 正常流程', '');
  if (sc) lines.push(f_scBlock(), '');
  if (exempt) lines.push(`${exempt}\n`);
  if (ref) lines.push(`${ref}\n`);
  return lines.join('\n');
}
// 私有：样例条目的用例文档——条目清单拼成整份文档。
const f_casesDoc = (entries) => `# 测试用例 — 规格样例\n\n## 具体用例\n\n${entries.join('\n')}`;
// 私有：默认全绿的用例文档——每项规格都有说明块与引用块。
const f_casesAllGreen = () => f_casesDoc(f_SPECS.map(([id, text]) => f_entry({ id, text })));
// 私有：无编号规格条目的用例文档（引用块挂在无编号条目下，不参与规格映射）。
const f_casesUnnumbered = `# 测试用例 — 规格样例\n\n## 具体用例\n\n### EXPECT 样本\n\n#### SC 样本用例\n\n样本说明。\n\n${f_REF}\n`;

// 私有：外部 Node 测试运行器的输出是环境输入（开发上报世界）——异步调用（无 timeout）把样本用例
// 报为断言失败（分析红灯口径）；同步调用（带 timeout，收口合回验证）全部回答通过。
function f_runnerOutputD(argv, options = {}) {
  const at = argv.indexOf('--test-name-pattern');
  const names = at === -1 ? [] : argv[at + 1].replace(/^\^\(\?:/, '').replace(/\)\$$/, '').split('|').filter(Boolean);
  const red = Number(options.timeout) > 0 ? new Set() : new Set([f_CASE.title]);
  const rows = names.map((name, index) => (red.has(name)
    ? `not ok ${index + 1} - ${name}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n`
    : `ok ${index + 1} - ${name}\n`));
  const failed = names.filter((name) => red.has(name)).length;
  return { status: failed ? 1 : 0, stdout: `TAP version 13\n${rows.join('')}1..${names.length}\n`, stderr: '' };
}
// 私有：外部命令边界（开发上报世界）。Node 测试运行器按上面口径回答；ESLint 用仓库真实配置和
// 官方 Linter 检查目标文件；其余调用回落内置实现。
function f_boundaryCommandD(call) {
  if (call.argv.includes('--test')) return f_runnerOutputD(call.argv, call.options);
  if (!call.argv[0]?.includes('eslint')) return undefined;
  const cwd = call.options.cwd;
  const files = call.argv.filter((arg) => arg.endsWith('.mjs') && !arg.includes('eslint'));
  const results = files.map((file) => {
    const filename = path.resolve(cwd, file);
    const messages = new Linter({ cwd }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
    return { filePath: filename, messages, errorCount: messages.filter((m) => m.severity === 2).length, warningCount: messages.filter((m) => m.severity === 1).length };
  });
  return { status: results.some((r) => r.errorCount || r.warningCount) ? 1 : 0, stdout: JSON.stringify(results), stderr: '' };
}
// 私有：外部 Node 测试运行器的输出是环境输入（分析回执世界）——新登记的样本用例回答红灯
//（分析阶段先写失败用例的 TDD 口径）。
function f_runnerOutputR() {
  return { status: 1, stdout: `TAP version 13\nnot ok 1 - ${f_CASE.title}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n1..1\n`, stderr: '' };
}
// 私有：外部命令边界（分析回执世界）——与分析上报的样例世界同一写法。
function f_boundaryCommandR(call) {
  if (call.argv.includes('--test')) return f_runnerOutputR();
  if (!call.argv[0]?.includes('eslint')) return undefined;
  const cwd = call.options.cwd;
  const files = call.argv.filter((arg) => arg.endsWith('.mjs') && !arg.includes('eslint'));
  const results = files.map((file) => {
    const filename = path.resolve(cwd, file);
    const messages = new Linter({ cwd }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
    return { filePath: filename, messages, errorCount: messages.filter((m) => m.severity === 2).length, warningCount: messages.filter((m) => m.severity === 1).length };
  });
  return { status: results.some((r) => r.errorCount || r.warningCount) ? 1 : 0, stdout: JSON.stringify(results), stderr: '' };
}

// 私有：装配开发上报世界（claim → report / report --dry-run / loop 领取后的 run receipt）。
// readme / cases 为条目文档原文，缺省是三项规格全绿的形态。
function f_worldD(t, { readme = f_readmeOf(f_SPECS), cases = f_casesAllGreen() } = {}) {
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT_D });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_boundaryCommandD);
  // 样例世界的 npm 边界：收口合回验证按项目清单的 lint 入口执行「npm run lint」，样例项目照常通过；其余 npm 调用一律失败。
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint\n' };
    },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD_D}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC_D, { recursive: true });
  fs.mkdirSync(`${f_ROOT_D}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT_D}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT_D}/scripts/tests/bin/tasks`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT_D}/scripts/state-guard.mjs`);
  // name 覆盖为非 ATB 名字（BUG-20261218-018 适配）：避免被构建同源校验判成 ATB 构建本体、合回被拒。
  fs.writeFileSync(`${f_ROOT_D}/package.json`, JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), name: 'fixture-nodc-project', bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT_D}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT_D}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT_D}/${f_FILE}`, f_SAMPLE_HEAD + f_sampleCase(f_CASE));
  fs.writeFileSync(`${f_BOARD_D}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(f_STATUS_D, JSON.stringify({ id: f_ID_D, status: 'planned', title: '规格样例', createdAt: '2026-12-03T00:00:00Z', history: f_PLANNED_HISTORY }));
  fs.writeFileSync(`${f_DOC_D}/README.md`, readme);
  fs.writeFileSync(`${f_DOC_D}/test-cases.md`, cases);
  const git = i_gitFace(f_ROOT_D);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT_D}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data', f_FILE]);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT_D }), git };
}

// 私有：装配分析回执世界（refine next → 写文档 → refine done），带工作区口径。
function f_worldR(t, { id = f_ID_R, type = 'requirement', readme = f_readmeOf([f_SPECS[0]]), cases = '# 测试用例 — 规格样例\n\n## 具体用例\n\n### EXPECT 样本\n\n#### SC 样本用例\n\n样本说明。\n\n' } = {}) {
  const docDir = type === 'bug' ? `${f_BOARD_R}/data/bugs/${id}` : f_DOC_R;
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT_R });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_boundaryCommandR);
  // 样例世界没有装配 npm：分析回执不依赖 npm（lint 走 eslint 边界、红灯走 node 边界）。
  mgr.t_defineUserCommand('npm', {
    i_runSync() { return { status: 1, stdout: '', stderr: '样例世界没有装配 npm 命令\n' }; },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD_R}/${dir}`, { recursive: true });
  fs.mkdirSync(docDir, { recursive: true });
  fs.mkdirSync(`${f_ROOT_R}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT_R}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT_R}/scripts/tests/bin/tasks`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT_R}/scripts/state-guard.mjs`);
  // name 覆盖为非 ATB 名字（BUG-20261218-018 适配）：避免被构建同源校验判成 ATB 构建本体、合回被拒。
  fs.writeFileSync(`${f_ROOT_R}/package.json`, JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), name: 'fixture-nodc-project', bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT_R}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT_R}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT_R}/${f_FILE}`, f_SAMPLE_HEAD + f_sampleCase(f_CASE));
  fs.writeFileSync(`${f_BOARD_R}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD_R}/runtime/status/${id}.json`, JSON.stringify({ id, type, status: 'accepted', title: '规格样例分析', createdAt: '2026-12-03T00:00:00Z', history: f_ACCEPTED_HISTORY }));
  fs.writeFileSync(`${docDir}/README.md`, readme);
  fs.writeFileSync(`${docDir}/test-cases.md`, cases);
  const git = i_gitFace(f_ROOT_R);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT_R}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data', f_FILE]);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return i_createMockAgent({ projectRoot: f_ROOT_R });
}

// 私有：分析 loop 领取样例条目并断言拿到工作区，返回运行信息（runId / itemDir / worktree）。
async function f_refineNextR(agent) {
  const next = await agent.run(['refine', 'next', '--by', 'analysis', '--json']);
  assert.equal(next.code, 0, `分析 loop 领取应成功：${next.err || next.out}`);
  const run = JSON.parse(next.out);
  assert.equal(typeof run.worktree?.path, 'string', '前置：分析领取应带条目工作区');
  return run;
}
// 私有：分析回执世界的运行账本文件。
const f_runFileR = (runId) => `${f_BOARD_R}/runtime/refine/runs/${runId}/run.json`;
// 私有：经真实 CLI 交分析回执。
const f_submitR = (agent, run) => agent.run(['refine', 'done', run.runId, '--summary', '核对规格与用例映射', '--json']);

// 私有：开发上报世界认领样例条目并返回工作区路径（前置断言认领成功）。
async function f_claimD(agent, owner = 'dev-test') {
  const claimed = await agent.run(['claim', f_ID_D, '--by', owner]);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  const worktree = (await agent.json(['show', f_ID_D])).worktree;
  assert.equal(typeof worktree?.path, 'string', '认领后 atb show --json 应给出工作区路径');
  return worktree.path;
}
// 私有：工作区里该条目的条目目录——开发期间的用例文档改动写在这里。
const f_worktreeDocD = (worktreePath) => path.join(worktreePath, f_DOC_REL_D);
// 私有：读回条目状态文件的原文（用于比对上报前后是否被改写）。
const f_statusTextD = () => fs.readFileSync(f_STATUS_D, 'utf8');
// 私有：来源分支（dev）当前提交哈希——核对被拦下的上报不移动来源分支。
const f_devHeadD = (git) => git.i_run(['rev-parse', 'dev']).stdout.trim();
// 私有：反馈里逐条列出的规格问题行（以「规格」「用例文档」「README」开头的原因行）。
const f_problemLines = (text) => text.split('\n').map((line) => line.trim()).filter((line) => /^(规格|用例文档|README)/.test(line));
// 私有：新判定的问题行——写明规格编号、被复用用例（登记的测试文件与方法）与豁免的标准形态。
function f_assertNoDedicatedProblem(text, spec = 'SPEC-01') {
  assert.match(text, new RegExp(`规格 ${spec} 没有专用用例`), '应判「没有专用用例」并写明规格编号');
  assert.match(text, /scripts\/tests\/bin\/tasks\/sample-req-20260916-008\.test\.mjs/, '应写明被复用用例的测试文件');
  assert.match(text, /testSpecMappingSample/, '应写明被复用用例的方法名');
  assert.match(text, /豁免专用用例：理由/, '应提示豁免的标准形态');
}

/**
 * 场景：1.1 条目既有用例说明块又有引用块，不报新问题（对应规格 1）。
 * 输入：【文件】分析回执世界，SPEC-01 条目范围内既有 SC-09 说明块又有引用块。
 * 【命令】refine next → 写文档 → refine done。
 * 预期：回执成功，不出现「没有专用用例」问题。
 * 单号：REQ-20260916-008。
 */
test('1.1 条目既有说明块又有引用块时分析回执照常通过', async function testRefAndCaseBlockPassesRefineDone(t) {
  const agent = f_worldR(t);
  const run = await f_refineNextR(agent);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1] })]));
  const done = await f_submitR(agent, run);
  assert.equal(done.code, 0, `有说明块的条目分析回执应成功：${done.err}`);
  assert.equal(JSON.parse(done.out).result, 'done', '回执应记完成');
  assert.doesNotMatch(done.out + done.err, /没有专用用例/, '不应出现「没有专用用例」问题');
});

/**
 * 场景：1.2 父项和子项共用同一条用例且两边都有说明块，不报（对应规格 1）。
 * 输入：【文件】README 含父项 SPEC-01 与子项 SPEC-01-1，两个条目各自有 SC-09 说明块与引用块。
 * 【命令】claim 后 atb report --dry-run。
 * 预期：试运行通过，不因 SC 编号在文档里出现两次而报问题。
 * 单号：REQ-20260916-008。
 */
test('1.2 父项和子项共用同一条用例且两边都有说明块时不报', async function testParentChildSharedCaseNotFlagged(t) {
  const specs = [['SPEC-01', '保存草稿。 样例规格甲。'], ['SPEC-01-1', '保存草稿的原子性。 样例规格甲一。']];
  const { agent } = f_worldD(t, {
    readme: f_readmeOf(specs),
    cases: f_casesDoc(specs.map(([id, text]) => f_entry({ id, text }))),
  });
  await f_claimD(agent);
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  assert.equal(dry.code, 0, `父/子都有说明块时不应拦下：${dry.out}${dry.err}`);
  const text = dry.out + dry.err;
  assert.match(text, /规格映射核对通过：README 2 项规格均有对应用例/, '应按两个条目核对通过');
  assert.doesNotMatch(text, /没有专用用例/, '不应出现「没有专用用例」问题');
});

/**
 * 场景：1.3 说明块写在该条目的 #### 子小节里，算有专用用例（对应规格 1）。
 * 输入：【文件】SPEC-01 条目的 #### 正常流程小节下写 SC-09 说明块，条目正文只有引用块。
 * 【命令】claim 后 atb report --dry-run。
 * 预期：说明块按条目范围内识别，不报「没有专用用例」。
 * 单号：REQ-20260916-008。
 */
test('1.3 说明块写在子小节里也算有专用用例', async function testCaseBlockInSubsectionCounts(t) {
  const { agent } = f_worldD(t, {
    readme: f_readmeOf([f_SPECS[0]]),
    cases: f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], scSub: true })]),
  });
  await f_claimD(agent);
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  assert.equal(dry.code, 0, `子小节里的说明块应被识别：${dry.out}${dry.err}`);
  assert.doesNotMatch(dry.out + dry.err, /没有专用用例/, '不应出现「没有专用用例」问题');
});

/**
 * 场景：1.4 条目只有引用块、没有用例说明块，判「没有专用用例」并拦下（对应规格 1 与规格 3 的问题信息要求）。
 * 输入：【文件】分析回执世界，SPEC-01 条目范围内只有登记了样本用例的引用块。
 * 【命令】refine next → 写文档 → refine done。
 * 预期：回执被拦；问题信息写明规格编号 SPEC-01、被复用用例的测试文件与方法，并能和缺映射、
 *       文字不一致、没有用例引用等其他问题行区分开。
 * 单号：REQ-20260916-008。
 */
test('1.4 只有引用块没有说明块时分析回执被拦并写明被复用用例', async function testRefOnlyEntryBlockedWithReusedCase(t) {
  const agent = f_worldR(t);
  const run = await f_refineNextR(agent);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false })]));
  const done = await f_submitR(agent, run);
  const text = done.out + done.err;
  assert.notEqual(done.code, 0, '只有引用块的条目应被拦下');
  f_assertNoDedicatedProblem(text);
  assert.doesNotMatch(text, /没有对应条目/, '不得误报缺映射');
  assert.doesNotMatch(text, /文字不一致/, '不得误报文字不一致');
  assert.doesNotMatch(text, /没有用例引用/, '不得误报没有用例引用');
  assert.notEqual(JSON.parse(fs.readFileSync(f_runFileR(run.runId), 'utf8')).phase, 'done', '运行不得记完成');
});

/**
 * 场景：1.5 引用块登记内容不可解析时仍拦下（对应规格 1）。
 * 输入：【文件】SPEC-01 条目只有引用块（围栏内容缺 method 字段）、没有说明块。
 * 【命令】claim 后 atb report --dry-run。
 * 预期：仍判「没有专用用例」并拦下；问题信息提示登记内容不可解析，不因解析失败放行。
 * 单号：REQ-20260916-008。
 */
test('1.5 引用块登记内容不可解析时仍拦下', async function testUnparseableRefStillBlocked(t) {
  const { agent } = f_worldD(t, {
    readme: f_readmeOf([f_SPECS[0]]),
    cases: f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false, ref: f_REF_BAD })]),
  });
  await f_claimD(agent);
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const text = dry.out + dry.err;
  assert.notEqual(dry.code, 0, '登记内容不可解析时必须拦下');
  assert.match(text, /规格 SPEC-01 没有专用用例/, '应写明规格编号');
  assert.match(text, /不可解析/, '应提示登记内容不可解析');
  assert.match(text, /豁免专用用例：理由/, '应提示豁免的标准形态');
});

/**
 * 场景：2.1（分析侧）README 没有带编号规格的 Bug 条目不受影响（对应规格 2）。
 * 输入：【文件】Bug 条目（README 无规格节），用例文档无编号条目、引用块挂在无编号条目下。
 * 【命令】refine next → 写文档 → refine done。
 * 预期：不做「没有专用用例」核对，回执照常成功。
 * 单号：REQ-20260916-008。
 */
test('2.1a 无编号规格的 Bug 条目分析回执不受影响', async function testUnnumberedBugReadmePassesRefineDone(t) {
  const agent = f_worldR(t, { id: f_ID_BUG, type: 'bug', readme: f_README_BUG });
  const run = await f_refineNextR(agent);
  assert.equal(run.itemId, f_ID_BUG, '前置：应领到 Bug 条目');
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, f_casesUnnumbered);
  const done = await f_submitR(agent, run);
  assert.equal(done.code, 0, `无编号规格的 Bug 条目回执应照常成功：${done.err}`);
  assert.equal(JSON.parse(done.out).result, 'done', '回执应记完成');
  assert.doesNotMatch(done.out + done.err, /没有专用用例/, '不应做「没有专用用例」核对');
});

/**
 * 场景：2.1（上报侧）README 没有带编号规格的条目不受影响（对应规格 2）。
 * 输入：【文件】存量形态条目（README 规格节无编号清单）；【命令】claim 后 atb report --dry-run 再 atb report。
 * 预期：试运行与正式上报都注明未做规格映射核对、照常通过；不显示核对通过。
 * 单号：REQ-20260916-008。
 */
test('2.1b 无编号规格的条目上报不受影响并注明未核对', async function testUnnumberedReadmePassesReport(t) {
  const { agent } = f_worldD(t, { readme: f_README_PLAIN, cases: f_casesUnnumbered });
  await f_claimD(agent);
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const reported = await agent.run(['report', f_ID_D, '--summary', '存量条目上报']);
  for (const [name, result] of [['试运行', dry], ['正式上报', reported]]) {
    const text = result.out + result.err;
    assert.equal(result.code, 0, `${name}：无编号规格的条目不应被拦下：${result.err}`);
    assert.match(text, /README 无编号规格，未做规格映射核对/, `${name}：应注明未做规格映射核对`);
    assert.doesNotMatch(text, /规格映射核对通过/, `${name}：未核对不得显示为核对通过`);
    assert.doesNotMatch(text, /没有专用用例/, `${name}：不应做「没有专用用例」核对`);
  }
  assert.equal(JSON.parse(f_statusTextD()).lastReport?.summary, '存量条目上报', '正式上报应照常记录');
});

/**
 * 场景：2.2 分析回执被拦后修正用例文档，可用原 RUN-ID 重新回执（对应规格 2）。
 * 输入：【文件】SPEC-01 条目只有引用块；【命令】refine done 被拦 → 修正 → 原 RUN-ID 再 done。
 * 预期：首次回执非零退出、运行不记完成；修正后同一运行回执成功。
 * 单号：REQ-20260916-008。
 */
test('2.2 分析回执被拦后原 RUN-ID 修正重报成功', async function testRefineDoneBlockedThenResubmitSameRun(t) {
  const agent = f_worldR(t);
  const run = await f_refineNextR(agent);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false })]));
  const blocked = await f_submitR(agent, run);
  assert.notEqual(blocked.code, 0, '只有引用块时回执应被拦下');
  assert.notEqual(JSON.parse(fs.readFileSync(f_runFileR(run.runId), 'utf8')).phase, 'done', '被拦后运行不得记完成');
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1] })]));
  const retried = await f_submitR(agent, run);
  assert.equal(retried.code, 0, `修正后原 RUN-ID 回执应成功：${retried.err}`);
  assert.equal(JSON.parse(fs.readFileSync(f_runFileR(run.runId), 'utf8')).phase, 'done', '重报成功后运行应记完成');
});

/**
 * 场景：2.3 atb report 正式上报被拦（对应规格 2）。
 * 输入：【文件】SPEC-01 条目只有引用块，其余规格全绿；【命令】claim 后改工作区文档再 atb report。
 * 预期：在写报告、改状态之前被拦下，问题行写明规格编号与被复用用例；不写报告、不改状态、
 *       不动认领锁、来源分支不移动、不触发收口提交。
 * 单号：REQ-20260916-008。
 */
test('2.3 只有引用块时正式上报在写报告之前被拦下', async function testReportBlockedBeforeWritingReport(t) {
  const { agent, git } = f_worldD(t);
  const worktreePath = await f_claimD(agent);
  const casesFile = `${f_worktreeDocD(worktreePath)}/test-cases.md`;
  const devHeadBefore = f_devHeadD(git);
  const devCommitsBefore = git.i_log().length;
  const statusBefore = f_statusTextD();
  fs.writeFileSync(casesFile, f_casesDoc([
    f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false }),
    f_entry({ id: 'SPEC-02', text: f_SPECS[1][1] }),
    f_entry({ id: 'SPEC-03', text: f_SPECS[2][1] }),
  ]));
  const blocked = await agent.run(['report', f_ID_D, '--summary', '开发完成']);
  const text = blocked.out + blocked.err;
  assert.notEqual(blocked.code, 0, '只有引用块的条目上报必须被拦下');
  f_assertNoDedicatedProblem(text);
  assert.doesNotMatch(text, /规格 SPEC-0[23] /, '不应把说明块齐全的规格列为问题');
  assert.equal(fs.existsSync(`${f_DOC_D}/test-report.md`), false, '被拦下时不得在看板目录写报告');
  assert.equal(fs.existsSync(`${f_worktreeDocD(worktreePath)}/test-report.md`), false, '被拦下时不得在工作区写报告');
  assert.equal(f_statusTextD(), statusBefore, '被拦下时不得改写条目状态文件');
  assert.equal(fs.existsSync(f_LOCK_D), true, '被拦下时不得释放认领锁');
  assert.equal(f_devHeadD(git), devHeadBefore, '被拦下时来源分支提交哈希应保持不变');
  assert.equal(git.i_log().length, devCommitsBefore, '被拦下时不得触发收口提交');
});

/**
 * 场景：2.4 atb report --dry-run 只读列出同样的问题（对应规格 2）。
 * 输入：【文件】同 2.3；【命令】先 atb report --dry-run 再 atb report。
 * 预期：试运行非零退出并列出与正式上报相同的问题行；不提交、不写报告、不改状态、不动认领锁，
 *       来源分支与条目分支都不新增提交。
 * 单号：REQ-20260916-008。
 */
test('2.4 试运行只读列出「没有专用用例」问题', async function testDryRunListsSameProblemsReadOnly(t) {
  const { agent, git } = f_worldD(t);
  const worktreePath = await f_claimD(agent);
  const wtGit = i_gitFace(worktreePath);
  fs.writeFileSync(`${f_worktreeDocD(worktreePath)}/test-cases.md`, f_casesDoc([
    f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false }),
    f_entry({ id: 'SPEC-02', text: f_SPECS[1][1] }),
    f_entry({ id: 'SPEC-03', text: f_SPECS[2][1] }),
  ]));
  const statusBefore = f_statusTextD();
  const devHeadBefore = f_devHeadD(git);
  const devCommitsBefore = git.i_log().length;
  const wtHeadBefore = wtGit.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  assert.notEqual(dry.code, 0, '存在「没有专用用例」问题时试运行应非零退出');
  f_assertNoDedicatedProblem(dry.out + dry.err);
  assert.equal(fs.existsSync(`${f_DOC_D}/test-report.md`), false, '试运行不得在看板目录写报告');
  assert.equal(fs.existsSync(`${f_worktreeDocD(worktreePath)}/test-report.md`), false, '试运行不得在工作区写报告');
  assert.equal(f_statusTextD(), statusBefore, '试运行不得改写条目状态文件');
  assert.equal(fs.existsSync(f_LOCK_D), true, '试运行不得释放认领锁');
  assert.equal(f_devHeadD(git), devHeadBefore, '试运行不得移动来源分支');
  assert.equal(git.i_log().length, devCommitsBefore, '试运行不得产生收口提交');
  assert.equal(wtGit.i_run(['rev-parse', 'HEAD']).stdout.trim(), wtHeadBefore, '试运行不得向条目分支提交文档');
  const blocked = await agent.run(['report', f_ID_D, '--summary', '开发完成']);
  assert.notEqual(blocked.code, 0, '正式上报应同样被拦下');
  assert.deepEqual(f_problemLines(dry.out + dry.err), f_problemLines(blocked.out + blocked.err), '试运行与正式上报应列出相同的问题行');
});

/**
 * 场景：2.5 loop 领取后的 reported 回执被拦（对应规格 2）。
 * 输入：【文件】全绿条目；【命令】loop next → claim → report --run 成功 → 改坏用例文档（删说明块留引用块）
 * → run receipt reported；补回说明块后用同一运行再回执。
 * 预期：回执被拦，运行不记 reported、不自动提交、原报告保留；补齐后同一运行回执成功。
 * 单号：REQ-20260916-008。
 */
test('2.5 loop 回执在删除说明块后被拦且补齐后可重报', async function testLoopReceiptBlockedUntilDocsFixed(t) {
  const { agent, git } = f_worldD(t);
  const next = await agent.run(['loop', 'next', '--by', 'loop-dev', '--json']);
  assert.equal(next.code, 0, `loop 领取应成功：${next.err}`);
  const loopRun = JSON.parse(next.out);
  assert.equal(loopRun.itemId, f_ID_D, '前置：应领到样例条目');
  const worktreePath = await f_claimD(agent, 'loop-dev');
  const casesFile = `${f_worktreeDocD(worktreePath)}/test-cases.md`;
  const runFile = `${f_BOARD_D}/runtime/dispatch/runs/${loopRun.runId}/run.json`;
  const reported = await agent.run(['report', f_ID_D, '--summary', '开发完成', '--run', loopRun.runId]);
  assert.equal(reported.code, 0, `前置：全绿文档的上报应成功：${reported.err}`);
  const reportFile = `${f_worktreeDocD(worktreePath)}/test-report.md`;
  const savedReport = fs.readFileSync(reportFile, 'utf8');
  const devCommitsBefore = git.i_log().length;
  fs.writeFileSync(casesFile, f_casesDoc(f_SPECS.map(([id, text]) => f_entry({ id, text, sc: false }))));
  const receiptArgs = ['run', 'receipt', loopRun.runId, '--result', 'reported', '--report-ref', 'test-report.md'];
  const blockedReceipt = await agent.run(receiptArgs);
  const blockedText = blockedReceipt.out + blockedReceipt.err;
  assert.notEqual(blockedReceipt.code, 0, '回执发现「没有专用用例」时必须拒绝');
  assert.match(blockedText, /规格 SPEC-01 没有专用用例/, '回执失败反馈应写明规格编号');
  assert.match(blockedText, /testSpecMappingSample/, '回执失败反馈应写明被复用用例');
  assert.notEqual(JSON.parse(fs.readFileSync(runFile, 'utf8')).phase, 'reported', '被拒绝的回执不得把运行记为 reported');
  assert.equal(JSON.parse(fs.readFileSync(runFile, 'utf8')).autoCommit, undefined, '被拒绝的回执不得自动提交');
  assert.equal(fs.readFileSync(reportFile, 'utf8'), savedReport, '回执被拦后原报告应原样保留');
  assert.equal(git.i_log().length, devCommitsBefore, '回执被拦后不得执行收口提交');
  fs.writeFileSync(casesFile, f_casesAllGreen());
  const received = await agent.run(receiptArgs);
  assert.equal(received.code, 0, `补齐后同一运行的回执应成功：${received.err}`);
  assert.equal(JSON.parse(fs.readFileSync(runFile, 'utf8')).phase, 'reported', '补齐后运行应记为 reported');
});

/**
 * 场景：3.1 有效豁免行放行，并在结果里报告豁免编号（对应规格 3）。
 * 输入：【文件】SPEC-01 条目只有引用块、没有说明块，条目内写「豁免专用用例：理由」。
 * 【命令】claim 后 atb report。
 * 预期：上报成功，通过文案注明 SPEC-01 豁免专用用例；报告照常写入、认领锁释放。
 * 单号：REQ-20260916-008。
 */
test('3.1 有效豁免行放行并报告豁免编号', async function testValidExemptionPassesAndReportsId(t) {
  const { agent } = f_worldD(t, {
    readme: f_readmeOf([f_SPECS[0]]),
    cases: f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false, exempt: f_EXEMPT_OK })]),
  });
  await f_claimD(agent);
  const reported = await agent.run(['report', f_ID_D, '--summary', '豁免后开发完成']);
  const text = reported.out + reported.err;
  assert.equal(reported.code, 0, `有效豁免的条目上报应成功：${text}`);
  assert.match(text, /规格映射核对通过：README 1 项规格均有对应用例/, '应说明映射核对通过');
  assert.match(text, /其中 SPEC-01 豁免专用用例/, '应列出豁免的规格编号');
  assert.doesNotMatch(text, /没有专用用例/, '豁免的条目不得列为问题');
  assert.match(fs.readFileSync(`${f_DOC_D}/test-report.md`, 'utf8'), /豁免后开发完成/, '上报成功后应写入测试报告');
  assert.equal(JSON.parse(f_statusTextD()).lastReport?.summary, '豁免后开发完成', '上报成功后条目应记录本次上报');
  assert.equal(fs.existsSync(f_LOCK_D), false, '上报成功后应按原规则释放认领锁');
});

/**
 * 场景：3.2 部分豁免：豁免项放行、其余仍拦（对应规格 3）。
 * 输入：【文件】SPEC-01、SPEC-02 都只有引用块，只在 SPEC-01 条目内写有效豁免行。
 * 【命令】claim 后 atb report --dry-run。
 * 预期：整体仍拦下；问题只列 SPEC-02（含编号与被复用用例），同时列出 SPEC-01 已豁免，两条信息不混淆。
 * 单号：REQ-20260916-008。
 */
test('3.2 部分豁免时豁免项放行其余仍拦', async function testPartialExemptionListsExemptAndProblem(t) {
  const { agent } = f_worldD(t, {
    readme: f_readmeOf([f_SPECS[0], f_SPECS[1]]),
    cases: f_casesDoc([
      f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false, exempt: f_EXEMPT_OK }),
      f_entry({ id: 'SPEC-02', text: f_SPECS[1][1], sc: false }),
    ]),
  });
  await f_claimD(agent);
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const text = dry.out + dry.err;
  assert.notEqual(dry.code, 0, '存在未豁免的「没有专用用例」时必须拦下');
  f_assertNoDedicatedProblem(text, 'SPEC-02');
  assert.doesNotMatch(text, /规格 SPEC-01 没有专用用例/, '已豁免的 SPEC-01 不得列为问题');
  assert.match(text, /已豁免专用用例：SPEC-01/, '应同时列出已豁免的规格编号');
});

/**
 * 场景：3.3 无豁免行或形态不符时拦下（对应规格 3）。
 * 输入：【文件】四个样例——①条目内没有豁免行；②半角冒号；③冒号后无理由；④豁免行写在 README 规格里。
 * 【命令】各自 atb report --dry-run。
 * 预期：四种情况都按未豁免处理、拦下，问题信息提示标准形态「豁免专用用例：理由」。
 * 单号：REQ-20260916-008。
 */
test('3.3 无豁免行或形态不符时按未豁免拦下', async function testExemptionFormMismatchStillBlocked(t) {
  const { agent } = f_worldD(t, {
    readme: f_readmeOf([f_SPECS[0]]),
    cases: f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false })]),
  });
  const worktreePath = await f_claimD(agent);
  const docDir = f_worktreeDocD(worktreePath);
  const variants = [
    { name: '①没有豁免行', doc: () => fs.writeFileSync(`${docDir}/test-cases.md`, f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false })])) },
    { name: '②半角冒号', doc: () => fs.writeFileSync(`${docDir}/test-cases.md`, f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false, exempt: f_EXEMPT_HALF })])) },
    { name: '③空理由', doc: () => fs.writeFileSync(`${docDir}/test-cases.md`, f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false, exempt: f_EXEMPT_EMPTY })])) },
    {
      name: '④写在 README 里',
      doc: () => {
        fs.writeFileSync(`${docDir}/README.md`, `${f_readmeOf([f_SPECS[0]])}豁免专用用例：理由写在 README 不构成豁免\n`);
        fs.writeFileSync(`${docDir}/test-cases.md`, f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1], sc: false })]));
      },
    },
  ];
  for (const variant of variants) {
    variant.doc();
    const dry = await agent.run(['report', f_ID_D, '--dry-run']);
    const text = dry.out + dry.err;
    assert.notEqual(dry.code, 0, `${variant.name}：必须按未豁免拦下`);
    assert.match(text, /规格 SPEC-01 没有专用用例/, `${variant.name}：应写明规格编号`);
    assert.match(text, /豁免专用用例：理由/, `${variant.name}：应提示标准形态（全角冒号、理由非空、写在用例文档条目内）`);
  }
});

/**
 * 场景：4.1（上报侧）四项核对全过时整体照常通过（对应规格 4）。
 * 输入：【文件】三项规格都有同编号条目、文字一致、引用块与说明块；【命令】claim 后 atb report。
 * 预期：上报成功，反馈保持现有口径且不出现豁免说明。
 * 单号：REQ-20260916-008。
 */
test('4.1a 四项核对全过时上报照常通过', async function testAllSpecsWithBlocksPassReport(t) {
  const { agent } = f_worldD(t);
  await f_claimD(agent);
  const reported = await agent.run(['report', f_ID_D, '--summary', '开发完成']);
  const text = reported.out + reported.err;
  assert.equal(reported.code, 0, `全绿文档上报应成功：${text}`);
  assert.match(text, /用例登记检查通过/, '现有用例登记检查的反馈应保留');
  assert.match(text, /规格映射核对通过：README 3 项规格均有对应用例/, '应保持现有通过文案');
  assert.doesNotMatch(text, /豁免专用用例/, '没有豁免时不得出现豁免说明');
  assert.equal(JSON.parse(f_statusTextD()).lastReport?.summary, '开发完成', '上报应照常记录');
});

/**
 * 场景：4.1（分析侧）四项核对全过时分析回执照常通过（对应规格 4）。
 * 输入：【文件】三项规格都有同编号条目、文字一致、引用块与说明块；【命令】refine done。
 * 预期：回执成功，不出现「没有专用用例」问题。
 * 单号：REQ-20260916-008。
 */
test('4.1b 四项核对全过时分析回执照常通过', async function testAllSpecsWithBlocksPassRefineDone(t) {
  const agent = f_worldR(t, { readme: f_readmeOf(f_SPECS) });
  const run = await f_refineNextR(agent);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, f_casesAllGreen());
  const done = await f_submitR(agent, run);
  assert.equal(done.code, 0, `全绿文档分析回执应成功：${done.err}`);
  assert.equal(JSON.parse(done.out).result, 'done', '回执应记完成');
  assert.doesNotMatch(done.out + done.err, /没有专用用例/, '不应出现「没有专用用例」问题');
});

/**
 * 场景：4.2 缺同编号条目仍按原样报（对应规格 4）。
 * 输入：【文件】README 有 SPEC-03，用例文档没有 SPEC-03 条目；【命令】atb report --dry-run。
 * 预期：仍报缺映射，文案与拦截行为与现在一致；不额外报「没有专用用例」。
 * 单号：REQ-20260916-008。
 */
test('4.2 缺同编号条目仍按原样报', async function testMissingEntryStillReportedAsBefore(t) {
  const { agent } = f_worldD(t);
  const worktreePath = await f_claimD(agent);
  fs.writeFileSync(`${f_worktreeDocD(worktreePath)}/test-cases.md`,
    f_casesDoc([f_entry({ id: 'SPEC-01', text: f_SPECS[0][1] }), f_entry({ id: 'SPEC-02', text: f_SPECS[1][1] })]));
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const text = dry.out + dry.err;
  assert.notEqual(dry.code, 0, '缺映射时试运行必须拦下');
  assert.match(text, /规格 SPEC-03 在用例文档没有对应条目/, '应保持缺映射的问题行');
  assert.doesNotMatch(text, /规格 SPEC-03 没有专用用例/, '缺映射的条目不得叠加报「没有专用用例」');
  assert.doesNotMatch(text, /规格 SPEC-0[12] /, '不应把映射齐全的规格列为问题');
});

/**
 * 场景：4.3 规格文字不一致仍按原样报（对应规格 4）。
 * 输入：【文件】SPEC-03 条目存在且有说明块与引用块，但正文里 README 的规格文字被改写。
 * 【命令】atb report --dry-run。
 * 预期：仍报文字不一致；有说明块的条目不叠加报「没有专用用例」。
 * 单号：REQ-20260916-008。
 */
test('4.3 规格文字不一致仍按原样报', async function testTextMismatchStillReportedAsBefore(t) {
  const { agent } = f_worldD(t);
  const worktreePath = await f_claimD(agent);
  fs.writeFileSync(`${f_worktreeDocD(worktreePath)}/test-cases.md`, f_casesDoc([
    f_entry({ id: 'SPEC-01', text: f_SPECS[0][1] }),
    f_entry({ id: 'SPEC-02', text: f_SPECS[1][1] }),
    f_entry({ id: 'SPEC-03', text: '删除草稿。 样例规格丙（被改写）。' }),
  ]));
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const text = dry.out + dry.err;
  assert.notEqual(dry.code, 0, '文字不一致时试运行必须拦下');
  assert.match(text, /规格 SPEC-03 的完整规格文字与用例文档不一致/, '应保持文字不一致的问题行');
  assert.doesNotMatch(text, /规格 SPEC-03 没有专用用例/, '有说明块的条目不得叠加报「没有专用用例」');
});

/**
 * 场景：4.4 没有用例引用仍按原样报，且不与新判定重复报（对应规格 4）。
 * 输入：【文件】SPEC-03 条目存在、文字一致，但既没有引用块也没有说明块；【命令】atb report --dry-run。
 * 预期：仍报「没有用例引用（code-ref-js）」；不叠加报「没有专用用例」。
 * 单号：REQ-20260916-008。
 */
test('4.4 没有用例引用仍按原样报且不重复报', async function testNoRefStillReportedWithoutDoubleFlag(t) {
  const { agent } = f_worldD(t);
  const worktreePath = await f_claimD(agent);
  fs.writeFileSync(`${f_worktreeDocD(worktreePath)}/test-cases.md`, f_casesDoc([
    f_entry({ id: 'SPEC-01', text: f_SPECS[0][1] }),
    f_entry({ id: 'SPEC-02', text: f_SPECS[1][1] }),
    f_entry({ id: 'SPEC-03', text: f_SPECS[2][1], sc: false, ref: null }),
  ]));
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const text = dry.out + dry.err;
  assert.notEqual(dry.code, 0, '没有用例引用时试运行必须拦下');
  assert.match(text, /规格 SPEC-03 没有用例引用/, '应保持没有用例引用的问题行');
  assert.doesNotMatch(text, /规格 SPEC-03 没有专用用例/, '没有引用的条目不得叠加报「没有专用用例」');
  assert.doesNotMatch(text, /规格 SPEC-0[12] /, '不应把说明块齐全的规格列为问题');
});

/**
 * 场景：1.6 说明块写成四级标题（#### SC-xx）不算用例说明块（对应规格 1 的「五级标题」口径）。
 * 输入：【文件】SPEC-01 条目只有引用块，把说明块写成 `#### SC-09 …` 四级标题。
 * 【命令】claim 后 atb report --dry-run。
 * 预期：四级标题不构成 `##### SC-数字` 说明块，仍判「没有专用用例」并拦下。
 * 单号：REQ-20260916-008。
 */
test('1.6 四级标题的 SC 块不算用例说明块仍拦下', async function testFourLevelScHeadingNotCounted(t) {
  const { agent } = f_worldD(t, {
    readme: f_readmeOf([f_SPECS[0]]),
    cases: f_casesDoc([`### SPEC-01 ${f_SPECS[0][1]}\n\n${f_SPECS[0][1]}\n\n#### SC-09 保存后重新打开仍为新值\n\n保存草稿后重新打开应读到相同内容。\n\n${f_REF}\n`]),
  });
  await f_claimD(agent);
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const text = dry.out + dry.err;
  assert.notEqual(dry.code, 0, '四级标题的 SC 块不构成五级说明块，必须拦下');
  assert.match(text, /规格 SPEC-01 没有专用用例/, '应判「没有专用用例」并写明规格编号');
  assert.match(text, /豁免专用用例：理由/, '应提示豁免的标准形态');
});

/**
 * 场景：1.7 标题不以「SC-数字」开头（如「说明块 SC-09」）不算用例说明块（对应规格 1 的 SC 编号口径）。
 * 输入：【文件】SPEC-01 条目只有引用块，写了一个 `##### 说明块 SC-09 …` 五级标题（SC 前有前缀文字）。
 * 【命令】claim 后 atb report --dry-run。
 * 预期：标题不以 SC-数字开头不算说明块，仍判「没有专用用例」并拦下。
 * 单号：REQ-20260916-008。
 */
test('1.7 SC 前有前缀文字的标题不算用例说明块仍拦下', async function testNonNumericScHeadingNotCounted(t) {
  const { agent } = f_worldD(t, {
    readme: f_readmeOf([f_SPECS[0]]),
    cases: f_casesDoc([`### SPEC-01 ${f_SPECS[0][1]}\n\n${f_SPECS[0][1]}\n\n##### 说明块 SC-09 保存后重新打开仍为新值\n\n保存草稿后重新打开应读到相同内容。\n\n${f_REF}\n`]),
  });
  await f_claimD(agent);
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const text = dry.out + dry.err;
  assert.notEqual(dry.code, 0, '不以 SC-数字开头的五级标题不算说明块，必须拦下');
  assert.match(text, /规格 SPEC-01 没有专用用例/, '应判「没有专用用例」并写明规格编号');
});

/**
 * 场景：1.8 说明块写在下一个规格条目开始之后（超出本条目范围）不能替前一条目豁免（对应规格 1 的条目范围口径）。
 * 输入：【文件】SPEC-01 条目只有引用块；给 SPEC-01 补的 `##### SC-01 …` 说明块误写在 `### SPEC-02` 标题之后
 *（落在 SPEC-02 的条目范围内），SPEC-02 自己另有 SC-09 说明块与引用块。
 * 【命令】claim 后 atb report --dry-run。
 * 预期：SPEC-01 仍判「没有专用用例」并拦下；SPEC-02 不受牵连、不列为问题。
 * 单号：REQ-20260916-008。
 */
test('1.8 说明块写在下一个条目范围里不算前一条目专用', async function testScBlockBeyondEntryRangeNotAttributed(t) {
  const { agent } = f_worldD(t, {
    readme: f_readmeOf([f_SPECS[0], f_SPECS[1]]),
    cases: f_casesDoc([
      `### SPEC-01 ${f_SPECS[0][1]}\n\n${f_SPECS[0][1]}\n\n${f_REF}\n`,
      `### SPEC-02 ${f_SPECS[1][1]}\n\n${f_SPECS[1][1]}\n\n##### SC-01 误写在 SPEC-02 范围里的说明块\n\n保存草稿后重新打开应读到相同内容。\n\n##### SC-09 读取草稿的说明块\n\n读取草稿后内容一致。\n\n${f_REF}\n`,
    ]),
  });
  await f_claimD(agent);
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const text = dry.out + dry.err;
  assert.notEqual(dry.code, 0, '超出条目范围的说明块不能替前一条目豁免，必须拦下');
  assert.match(text, /规格 SPEC-01 没有专用用例/, 'SPEC-01 应判「没有专用用例」');
  assert.doesNotMatch(text, /规格 SPEC-02 没有专用用例/, '说明块落在 SPEC-02 范围内，SPEC-02 不应列为问题');
});

/**
 * 场景：3.4 豁免行写在代码围栏内不算有效豁免（对应规格 3 的「条目正文里写一行」口径）。
 * 输入：【文件】SPEC-01 条目只有引用块，豁免行写在普通 ``` 围栏内部而非条目正文。
 * 【命令】claim 后 atb report --dry-run。
 * 预期：围栏内容不算条目正文的豁免行，仍按未豁免拦下并提示标准形态。
 * 单号：REQ-20260916-008。
 */
test('3.4 豁免行写在代码围栏内不算有效豁免仍拦下', async function testExemptLineInsideFenceNotCounted(t) {
  const { agent } = f_worldD(t, {
    readme: f_readmeOf([f_SPECS[0]]),
    cases: f_casesDoc([`### SPEC-01 ${f_SPECS[0][1]}\n\n${f_SPECS[0][1]}\n\n\`\`\`\n豁免专用用例：围栏内的豁免行不是条目正文\n\`\`\`\n\n${f_REF}\n`]),
  });
  await f_claimD(agent);
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const text = dry.out + dry.err;
  assert.notEqual(dry.code, 0, '围栏内的豁免行不构成有效豁免，必须拦下');
  assert.match(text, /规格 SPEC-01 没有专用用例/, '应判「没有专用用例」并写明规格编号');
  assert.match(text, /豁免专用用例：理由/, '应提示豁免的标准形态');
});

/**
 * 场景：3.5 豁免行写在该条目的 #### 子小节里算「条目内」豁免（对应规格 3 的条目内口径的正向边界）。
 * 输入：【文件】SPEC-01 条目只有引用块，有效豁免行写在 `#### 补充说明` 子小节内。
 * 【命令】claim 后 atb report --dry-run。
 * 预期：子小节属于条目范围内，豁免有效、放行并列出豁免编号。
 * 单号：REQ-20260916-008。
 */
test('3.5 豁免行写在条目子小节内算条目内豁免放行', async function testExemptInSubsectionPasses(t) {
  const { agent } = f_worldD(t, {
    readme: f_readmeOf([f_SPECS[0]]),
    cases: f_casesDoc([`### SPEC-01 ${f_SPECS[0][1]}\n\n${f_SPECS[0][1]}\n\n#### 补充说明\n\n${f_EXEMPT_OK}\n\n${f_REF}\n`]),
  });
  await f_claimD(agent);
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const text = dry.out + dry.err;
  assert.equal(dry.code, 0, `子小节内的有效豁免行应放行：${text}`);
  assert.match(text, /其中 SPEC-01 豁免专用用例/, '应列出豁免的规格编号');
  assert.doesNotMatch(text, /没有专用用例/, '豁免后不得列为问题');
});
