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

const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-refine-existing-refs-')));
const f_ROOT = path.join(f_TEMP, 'project');
// Node 的真实依赖解析同时服务内存项目和与其同级的条目工作区。
fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
after(() => { fs.t_unmock(); fs.rmSync(f_TEMP, { recursive: true, force: true }); });
const f_BOARD = `${f_ROOT}/agent-team-board`;
const f_ID = 'REQ-20261201-001';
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
 * 单号：REQ-20261201-001。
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

// 私有：外部 Node 测试运行器的输出是环境输入——按名称模式逐个给出样本用例的结果；只有「交回后补充用例」
// 回答断言失败（红灯输入），其余样本都已被实现、回答通过。greenFollowup 为真时连补充用例也回答通过（绿用例输入）。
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
// 私有：装配独立项目并返回 Agent 句柄。lint 配置原样取自仓库；tests 为进入基线提交的样本用例清单；refs 为条目用例文档里已有的登记。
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
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ refine: { autoPlanAfterDone: true } }));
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
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。
  const next = await agent.run(['refine', 'next', '--by', 'analysis', '--json']);
  const run = JSON.parse(next.out);
  const readme = f_README + '\n## 规格\n\n- **SPEC-01 保存草稿。** 提交后重新打开可读到草稿。\n';
  fs.writeFileSync(`${run.itemDir}/README.md`, readme);
  return { agent, next, run, readme };
}

// 私有：写入样本用例文档，编号可由场景设置为不一致。每项规格条目带自己的「##### SC-数字」
// 用例说明块（REQ-20260916-008：只有引用块没有说明块按「没有专用用例」退回）。
function f_writeCases(run, id) {
  const content = `# 用例\n\n## 用例统计\n\n1 例。\n\n## 具体用例\n\n### ${id} 保存草稿。\n\n提交后重新打开可读到草稿。\n\n##### SC-01 保存草稿\n\n- 对应预期：${id}。\n- 操作：登记进入映射核验的样本测试。\n- 预期：帮助命令的退出码等于用例期望（红灯输入）。\n\n${f_ref(f_CASE.name)}\n`;
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, content);
  return content;
}

// 私有：经真实 CLI 上报当前轮次。
function f_submit(agent, run) {
  return agent.run(['refine', 'done', run.runId, '--summary', '核对草稿规格与用例', '--json']);
}

/**
 * 场景：编号缺项、多项时退回，修正之后按新提交复核。
 * 输入：【CLI】先上报 SPEC-02，用 SPEC-01 修正并重报。
 * 预期：反馈不一致编号，保留两次条目提交，来源分支哈希保持原值。
 * 单号：REQ-20261201-001。
 */
test('SC-02 不一致退回后使用新提交复核', async function testRejectedMapping(t) {
  const { agent, next, run, readme } = await f_prepare(t);
  assert.equal(next.code, 0, '应领取独立工作区');
  const git = i_gitFace(f_ROOT);
  const worktree = i_gitFace(run.worktree.path);
  const source = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const before = worktree.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const invalid = f_writeCases(run, 'SPEC-02');
  const rejected = await f_submit(agent, run);
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), source, '退回时来源分支哈希应保持原值');
  assert.notEqual(rejected.code, 0, '提交内的规格映射不一致应退回');
  assert.match(rejected.err + rejected.out, /SPEC-01/, '退回应指出缺少映射的规格编号');
  const rejectedHash = worktree.i_run(['rev-parse', 'HEAD']).stdout.trim();
  assert.notEqual(rejectedHash, before, '退回后应保留原上报提交');
  const dir = path.relative(run.worktree.path, run.itemDir);
  assert.equal(worktree.i_run(['show', `${rejectedHash}:${dir}/test-cases.md`]).stdout, invalid, '退回提交应保存错误映射供核对');
  const corrected = f_writeCases(run, 'SPEC-01');
  const retried = await f_submit(agent, run);
  assert.equal(retried.code, 0, `修正后应通过复核：${retried.err}`);
  assert.notEqual(worktree.i_run(['rev-parse', 'HEAD']).stdout.trim(), rejectedHash, '重报应生成新提交');
  assert.equal(worktree.i_run(['show', `HEAD:${dir}/README.md`]).stdout, readme, '重报提交应保存本次 README 规格');
  assert.equal(worktree.i_run(['show', `HEAD:${dir}/test-cases.md`]).stdout, corrected, '重报提交应保存修正后的映射');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), source, '重报通过后来源分支仍应保持原值');
});
