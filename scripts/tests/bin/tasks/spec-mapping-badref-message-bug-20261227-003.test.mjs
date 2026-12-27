// BUG-20261227-003：条目用例文档里的 code-ref 引用块「写法不合规」（缺 method 等坏块）被拦下时，
// 不得吞掉 REQ-20260916-008 的「没有专用用例」判定——拦下信息须同时包含 BUG-20261226-004
// EXPECT-04 的要素（点名文档与第几个引用块、原因、正确写法）和 REQ-20260916-008 SPEC-1/SPEC-3
// 的要素（规格编号、「登记内容不可解析」说明、豁免标准形态「豁免专用用例：理由」）。
// 覆盖四个入口：report --dry-run（SC-01）、atb report（SC-02）、run receipt reported（SC-03）、
// refine done 领取时已有的坏块（SC-04）。经 mock agent 在内存 Git 世界驱动真实 atb CLI，
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git）。
// 现状缺陷：坏块检查前置短路了规格映射判定，拦下输出只有写法不合规文案（2026-12-27 分析轮实测）。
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
const f_TEMP_D = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-badref-msg-report-')));
const f_TEMP_R = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-badref-msg-refine-')));
const f_ROOT_D = path.join(f_TEMP_D, 'project');
const f_ROOT_R = path.join(f_TEMP_R, 'project');
// Node 的真实依赖解析同时服务内存项目和与其同级的条目工作区。
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP_D, 'node_modules'), 'dir');
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP_R, 'node_modules'), 'dir');
after(() => {
  fs.t_unmock();
  fs.rmSync(f_TEMP_D, { recursive: true, force: true });
  fs.rmSync(f_TEMP_R, { recursive: true, force: true });
});
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_FILE = 'scripts/tests/bin/tasks/sample-badref-msg.test.mjs';
// 样例用例：title 为用例名，name 为回调方法名。
const f_CASE = { title: '坏块消息样例红灯', name: 'testBadRefMsgSample' };
const f_ID_D = 'REQ-20261227-301'; // 上报世界（report / dry-run / receipt）的样例条目
const f_ID_R = 'REQ-20261227-302'; // 分析回执世界（refine done）的样例条目
const f_BOARD_D = `${f_ROOT_D}/agent-team-board`;
const f_BOARD_R = `${f_ROOT_R}/agent-team-board`;
const f_DOC_D = `${f_BOARD_D}/data/requirements/${f_ID_D}`;
const f_DOC_REL_D = `agent-team-board/data/requirements/${f_ID_D}`;
const f_STATUS_D = `${f_BOARD_D}/runtime/status/${f_ID_D}.json`;
const f_LOCK_D = `${f_BOARD_D}/runtime/.locks/${f_ID_D}.lock`;
const f_PLANNED_HISTORY = [{ from: 'accepted', to: 'planned', at: '2026-12-03T01:00:00Z', by: 'human' }];
const f_ACCEPTED_HISTORY = [{ from: 'planned', to: 'accepted', at: '2026-12-03T00:30:00Z', by: 'human' }];

// 样例测试文件的导入区：样本用例经真实 CLI 帮助命令取得退出码后断言（运行器输出由命令边界给出）。
const f_SAMPLE_HEAD = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
`;
// 私有：样本用例正文——回调具名，经真实 CLI 帮助命令取得退出码后断言。
function f_sampleCase() {
  return `/** 场景：登记进入规格映射核验的样本测试。
 * 输入：经宿主终端执行 atb 帮助命令（node atb.mjs --help）。
 * 预期：帮助命令的退出码等于用例期望（1）。
 * 单号：BUG-20261227-003。
 */
test('${f_CASE.title}', async function ${f_CASE.name}(t) {
  child.t_mock();
  t_install();
  t.after(() => child.t_unmock());
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '样本断言：帮助命令的退出码应等于用例期望');
});
`;
}

// 私有：code-ref-js 引用块原文——合法登记（path + method）与坏块（缺 method 字段）。
const f_REF_GOOD = '```code-ref-js\n' + JSON.stringify({ path: f_FILE, method: f_CASE.name }) + '\n```';
const f_REF_BAD = '```code-ref-js\n' + JSON.stringify({ path: f_FILE }) + '\n```';
const f_SPEC_01 = '保存草稿。 样例规格甲。';

// 私有：带编号规格的 README——`## 规格` 节列出带编号清单。
const f_readmeOf = () => '# 规格样例\n\n## 背景\nAI 分析补全 README 的规格清单。\n\n## 痛点\n规格与用例需要逐项对应。\n\n## 规格\n\n- **SPEC-01 保存草稿。 样例规格甲。**\n';
// 私有：用例说明块（五级标题 + 正文）。
function f_scBlock() {
  return '##### SC-09 保存后重新打开仍为新值\n\n保存草稿后重新打开应读到相同内容。\n';
}
// 私有：SPEC-01 条目——sc：是否带用例说明块；ref：条目下的引用块原文。
function f_entry({ sc = true, ref = f_REF_GOOD } = {}) {
  const lines = [`### SPEC-01 ${f_SPEC_01}`, '', f_SPEC_01, ''];
  if (sc) lines.push(f_scBlock(), '');
  lines.push(`${ref}\n`);
  return lines.join('\n');
}
// 私有：样例条目的用例文档。
const f_casesDoc = (entries) => `# 测试用例 — 规格样例\n\n## 具体用例\n\n${entries.join('\n')}`;

// 私有：外部 Node 测试运行器的输出是环境输入——样本用例报为断言失败（登记红灯口径）。
function f_runnerOutput() {
  return { status: 1, stdout: `TAP version 13\nnot ok 1 - ${f_CASE.title}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n1..1\n`, stderr: '' };
}
// 私有：外部命令边界。Node 测试运行器按上面口径回答；ESLint 用仓库真实配置和官方 Linter
// 检查目标文件；其余调用回落内置实现。
function f_boundaryCommand(call) {
  if (call.argv.includes('--test')) return f_runnerOutput();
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

// 私有：装配上报世界（claim → report / report --dry-run / run receipt）。
// readme / cases 为条目文档原文。
function f_worldReport(t, { readme, cases }) {
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT_D });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_boundaryCommand);
  // 样例世界的 npm 边界：登记核对不依赖 npm；npm run lint 照常通过，其余 npm 调用一律失败。
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint\n' };
    },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD_D}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC_D, { recursive: true });
  fs.mkdirSync(`${f_ROOT_D}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT_D}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT_D}/scripts/tests/bin/tasks`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT_D}/scripts/state-guard.mjs`);
  // name 覆盖为非 ATB 名字：避免被构建同源校验判成 ATB 构建本体、合回被拒（对齐既有同目录用例）。
  fs.writeFileSync(`${f_ROOT_D}/package.json`, JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), name: 'fixture-badref-msg-project', bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT_D}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT_D}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT_D}/${f_FILE}`, f_SAMPLE_HEAD + f_sampleCase());
  fs.writeFileSync(`${f_BOARD_D}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(f_STATUS_D, JSON.stringify({ id: f_ID_D, status: 'planned', title: '坏块消息样例', createdAt: '2026-12-03T00:00:00Z', history: f_PLANNED_HISTORY }));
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
function f_worldAnalysis(t, { readme, cases }) {
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT_R });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  mgr.command('node').t_onRun(f_boundaryCommand);
  // 样例世界没有装配 npm：分析回执不依赖 npm（本例在引用核验处即被拦，跑不到测试与 lint）。
  mgr.t_defineUserCommand('npm', {
    i_runSync() { return { status: 1, stdout: '', stderr: '样例世界没有装配 npm 命令\n' }; },
  });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD_R}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_BOARD_R}/data/requirements/${f_ID_R}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT_R}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT_R}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT_R}/scripts/tests/bin/tasks`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT_R}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${f_ROOT_R}/package.json`, JSON.stringify({ ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), name: 'fixture-badref-msg-project', bin: { atb: 'scripts/atb.mjs' } }, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT_R}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT_R}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT_R}/${f_FILE}`, f_SAMPLE_HEAD + f_sampleCase());
  fs.writeFileSync(`${f_BOARD_R}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD_R}/runtime/status/${f_ID_R}.json`, JSON.stringify({ id: f_ID_R, type: 'requirement', status: 'accepted', title: '坏块消息样例分析', createdAt: '2026-12-03T00:00:00Z', history: f_ACCEPTED_HISTORY }));
  fs.writeFileSync(`${f_BOARD_R}/data/requirements/${f_ID_R}/README.md`, readme);
  fs.writeFileSync(`${f_BOARD_R}/data/requirements/${f_ID_R}/test-cases.md`, cases);
  const git = i_gitFace(f_ROOT_R);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT_R}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data', f_FILE]);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return i_createMockAgent({ projectRoot: f_ROOT_R });
}

// 私有：上报世界认领样例条目并返回工作区路径（前置断言认领成功）；loop 预留后须用同一会话名认领。
async function f_claimReportWorld(agent, owner = 'dev-test') {
  const claimed = await agent.run(['claim', f_ID_D, '--by', owner]);
  assert.equal(claimed.code, 0, `认领应成功：${claimed.err}`);
  const worktree = (await agent.json(['show', f_ID_D])).worktree;
  assert.equal(typeof worktree?.path, 'string', '前置：认领后 atb show --json 应给出工作区路径');
  return worktree.path;
}
// 私有：读回条目状态文件的原文（用于比对上报前后是否被改写）。
const f_statusTextD = () => fs.readFileSync(f_STATUS_D, 'utf8');
// 私有：来源分支（dev）当前提交哈希——核对被拦下的上报不移动来源分支。
const f_devHeadD = (git) => git.i_run(['rev-parse', 'dev']).stdout.trim();

/**
 * 场景：SC-01 试运行拦下坏引用块时同时写明规格编号、不可解析与豁免形态（对应 EXPECT-01）。
 * 输入：【文件】上报世界，SPEC-01 条目只有坏引用块（缺 method 字段）、没有说明块。
 * 【命令】claim 后 atb report --dry-run。
 * 预期：拦下信息同时含写法不合规点名与正确写法（BUG-20261226-004 要素），以及规格编号、
 *       「不可解析」、豁免标准形态（REQ-20260916-008 要素）。
 * 单号：BUG-20261227-003。
 */
test('SC-01 试运行拦下坏引用块时同时写明规格编号与不可解析', async function testDryRunBlockedBadRefKeepsSpecMapping(t) {
  const { agent } = f_worldReport(t, { readme: f_readmeOf(), cases: f_casesDoc([f_entry({ sc: false, ref: f_REF_BAD })]) });
  await f_claimReportWorld(agent);
  const dry = await agent.run(['report', f_ID_D, '--dry-run']);
  const text = dry.out + dry.err;
  assert.notEqual(dry.code, 0, '坏引用块时试运行必须拦下');
  // BUG-20261226-004 EXPECT-04 要素：点名文档、第几个引用块、正确写法（不得为了补信息而丢掉）。
  assert.match(text, /test-cases\.md/, '应点名用例文档');
  assert.match(text, /引用块 1/, '应点名第几个引用块');
  assert.match(text, /写法不合规/, '应写明写法不合规及原因');
  assert.match(text, /"path"/, '应给出带双引号键的正确写法');
  // REQ-20260916-008 SPEC-1/SPEC-3 要素：规格编号、不可解析、豁免标准形态（当前 dev 全部缺失）。
  assert.match(text, /规格 SPEC-01 没有专用用例/, '应写明规格编号与「没有专用用例」判定');
  assert.match(text, /不可解析/, '应如实说明登记内容不可解析');
  assert.match(text, /豁免专用用例：理由/, '应提示豁免的标准形态');
});

/**
 * 场景：SC-02 正式上报拦下坏引用块时同时写明规格编号、不可解析与豁免形态（对应 EXPECT-01）。
 * 输入：【文件】同 SC-01；【命令】claim 后 atb report。
 * 预期：写报告、改状态之前拦下且两组要素齐全；不写报告、不改状态、不动认领锁、来源分支不移动。
 * 单号：BUG-20261227-003。
 */
test('SC-02 正式上报拦下坏引用块时同时写明规格编号与不可解析', async function testReportBlockedBadRefKeepsSpecMapping(t) {
  const { agent, git } = f_worldReport(t, { readme: f_readmeOf(), cases: f_casesDoc([f_entry({ sc: false, ref: f_REF_BAD })]) });
  const worktreePath = await f_claimReportWorld(agent);
  const statusBefore = f_statusTextD();
  const devHeadBefore = f_devHeadD(git);
  const report = await agent.run(['report', f_ID_D, '--framework', 'node --test', '--summary', '开发完成']);
  const text = report.out + report.err;
  assert.notEqual(report.code, 0, '坏引用块时正式上报必须拦下');
  assert.match(text, /test-cases\.md/, '应点名用例文档');
  assert.match(text, /引用块 1/, '应点名第几个引用块');
  assert.match(text, /写法不合规/, '应写明写法不合规及原因');
  assert.match(text, /"path"/, '应给出带双引号键的正确写法');
  assert.match(text, /规格 SPEC-01 没有专用用例/, '应写明规格编号与「没有专用用例」判定');
  assert.match(text, /不可解析/, '应如实说明登记内容不可解析');
  assert.match(text, /豁免专用用例：理由/, '应提示豁免的标准形态');
  assert.equal(fs.existsSync(path.join(worktreePath, f_DOC_REL_D, 'test-report.md')), false, '被拦下时不得在工作区写报告');
  assert.equal(f_statusTextD(), statusBefore, '被拦下时不得改写条目状态文件');
  assert.equal(fs.existsSync(f_LOCK_D), true, '被拦下时不得释放认领锁');
  assert.equal(f_devHeadD(git), devHeadBefore, '被拦下时来源分支提交哈希应保持不变');
});

/**
 * 场景：SC-03 回执拦下坏引用块时同时写明规格编号、不可解析与豁免形态（对应 EXPECT-01）。
 * 输入：【文件】上报世界全绿文档；【命令】loop next → claim → report 成功 → 改坏用例文档
 *（换成坏引用块并删说明块）→ run receipt reported。
 * 预期：回执拦下且两组要素齐全；运行不记 reported，原报告保留。
 * 单号：BUG-20261227-003。
 */
test('SC-03 回执拦下坏引用块时同时写明规格编号与不可解析', async function testReceiptBlockedBadRefKeepsSpecMapping(t) {
  const { agent } = f_worldReport(t, { readme: f_readmeOf(), cases: f_casesDoc([f_entry()]) });
  const next = await agent.run(['loop', 'next', '--by', 'loop-dev', '--json']);
  assert.equal(next.code, 0, `loop 领取应成功：${next.err}`);
  const loopRun = JSON.parse(next.out);
  assert.equal(loopRun.itemId, f_ID_D, '前置：应领到样例条目');
  const worktreePath = await f_claimReportWorld(agent, 'loop-dev');
  const casesFile = path.join(worktreePath, f_DOC_REL_D, 'test-cases.md');
  const reported = await agent.run(['report', f_ID_D, '--summary', '开发完成', '--run', loopRun.runId]);
  assert.equal(reported.code, 0, `前置：全绿文档的上报应成功：${reported.err}`);
  const reportFile = path.join(worktreePath, f_DOC_REL_D, 'test-report.md');
  const savedReport = fs.readFileSync(reportFile, 'utf8');
  fs.writeFileSync(casesFile, f_casesDoc([f_entry({ sc: false, ref: f_REF_BAD })]));
  const receipt = await agent.run(['run', 'receipt', loopRun.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  const text = receipt.out + receipt.err;
  assert.notEqual(receipt.code, 0, '回执发现坏引用块时必须拒绝');
  assert.match(text, /test-cases\.md/, '应点名用例文档');
  assert.match(text, /引用块 1/, '应点名第几个引用块');
  assert.match(text, /写法不合规/, '应写明写法不合规及原因');
  assert.match(text, /"path"/, '应给出带双引号键的正确写法');
  assert.match(text, /规格 SPEC-01 没有专用用例/, '应写明规格编号与「没有专用用例」判定');
  assert.match(text, /不可解析/, '应如实说明登记内容不可解析');
  assert.match(text, /豁免专用用例：理由/, '应提示豁免的标准形态');
  const runFile = `${f_BOARD_D}/runtime/dispatch/runs/${loopRun.runId}/run.json`;
  assert.notEqual(JSON.parse(fs.readFileSync(runFile, 'utf8')).phase, 'reported', '被拒绝的回执不得把运行记为 reported');
  assert.equal(fs.readFileSync(reportFile, 'utf8'), savedReport, '回执被拦后原报告应原样保留');
});

/**
 * 场景：SC-04 分析回执拦下领取时已有的坏引用块时同时写明规格编号与不可解析（对应 EXPECT-02）。
 * 输入：【文件】分析世界，领取前用例文档就带坏引用块（SPEC-01 条目、无说明块）；refine next 后
 * 补写带编号规格的 README；【命令】refine next → 写文档 → refine done。
 * 预期：拦下信息同时含写法不合规点名与正确写法，以及规格编号、「不可解析」、豁免标准形态；
 *       分析运行不记完成。
 * 单号：BUG-20261227-003。
 */
test('SC-04 分析回执拦下领取时已有的坏引用块时同时写明规格编号与不可解析', async function testRefineDoneBadRefKeepsSpecMapping(t) {
  const agent = f_worldAnalysis(t, { readme: '# 规格样例\n\n## 背景\nAI 开发完成后经 atb report 上报。\n', cases: f_casesDoc([f_entry({ sc: false, ref: f_REF_BAD })]) });
  const next = await agent.run(['refine', 'next', '--by', 'analysis', '--json']);
  assert.equal(next.code, 0, `分析 loop 领取应成功：${next.err || next.out}`);
  const run = JSON.parse(next.out);
  assert.equal(typeof run.worktree?.path, 'string', '前置：分析领取应带条目工作区');
  fs.writeFileSync(path.join(run.itemDir, 'README.md'), f_readmeOf());
  const done = await agent.run(['refine', 'done', run.runId, '--summary', '补全规格清单', '--json']);
  const text = done.out + done.err;
  assert.notEqual(done.code, 0, '领取时已有的坏引用块必须拦下分析回执');
  // BUG-20261226-004 EXPECT-04 要素（不得为了补信息而丢掉）。
  assert.match(text, /引用块 1/, '应点名第几个引用块');
  assert.match(text, /写法不合规/, '应写明写法不合规及原因');
  assert.match(text, /"path"/, '应给出带双引号键的正确写法');
  // REQ-20260916-008 SPEC-1/SPEC-3 要素（当前 dev 全部缺失）。
  assert.match(text, /规格 SPEC-01 没有专用用例/, '应写明规格编号与「没有专用用例」判定');
  assert.match(text, /不可解析/, '应如实说明登记内容不可解析');
  assert.match(text, /豁免专用用例：理由/, '应提示豁免的标准形态');
  const runFile = `${f_BOARD_R}/runtime/refine/runs/${run.runId}/run.json`;
  assert.notEqual(JSON.parse(fs.readFileSync(runFile, 'utf8')).phase, 'done', '被拦下的分析运行不得记完成');
});
