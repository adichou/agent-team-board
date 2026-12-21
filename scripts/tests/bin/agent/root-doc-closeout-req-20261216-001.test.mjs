// 覆盖面：工作分支上已提交的产品文档（SPEC-18 清单：README/GUIDE/FEATURES/CHANGELOG/AGENTS/DESIGN/
// LICENSE 及语言变体）随独立工作区开发收口自动进 dev 的 doc 组（REQ-20261216-001，提交即视同已登记）；
// BUG-20261221-008 修订：未提交未声明的产品文档改动默认同样随收口进 dev（SC-07 按新默认断言）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实 loop next / claim / report / run receipt，
// 收口合回走生产分组提交代码；工作分支上的过程提交由用例经内存 Git 在工作区真实创建；环境边界走
// litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git）。
// 被测项目刻意使用不含 litenvi-node 与 lint 脚本的清单：本单验证收口归组行为，不把用例登记等
// litenvi 专属门槛混进来；样例条目 README 无编号规格，规格映射核对按既有口径跳过。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import path from 'node:path';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 工作区存放根的 node_modules 链接（工作区布局的依赖解析路径）同样走真实盘：atb 安装检查沿源码
// 目录逐级向上核对依赖，须能透过链接读到看板目录那份 node_modules（主仓布局无此路径，不受影响）。
const f_STORAGE_NODE_MODULES = path.join(path.dirname(f_REPOSITORY), 'node_modules');
const f_ID = 'REQ-20261008-001';
const f_ITEM_DIR = `agent-team-board/data/requirements/${f_ID}`;
// 根目录产品文档基线（进 dev 基线提交，工作区检出后可直接改动）
const f_BASE_DESIGN = '# DESIGN\n\n基线设计说明。\n';
const f_BASE_GUIDE = '# GUIDE\n\n基线使用说明。\n';
const f_ITEM_SECTION = '\n## 本单新增\n\n- 设计与教程补充。\n';

// 私有：在指定目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：装配独立项目（内存 Git 世界 dev 基线 + 一条已计划条目 + 根目录文档基线）并返回模拟
// Agent 与 Git 观测句柄。开发并发度固定 1：上报回执当场合回。
function f_world(t, { files = {} } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-root-doc-closeout-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT, f_STORAGE_NODE_MODULES] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
  f_write(f_ROOT, `${f_ITEM_DIR}/README.md`, `# ${f_ID} 产品文档随收口示例\n\n## 背景\n\n示例条目：工作分支上已提交的产品文档随收口自动进 dev。\n`);
  f_write(f_ROOT, `${f_ITEM_DIR}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', title: '产品文档随收口示例', status: 'planned', createdAt: '2026-12-16T00:00:00.000Z', history: [] }));
  f_write(f_ROOT, 'DESIGN.md', f_BASE_DESIGN);
  f_write(f_ROOT, 'GUIDE.md', f_BASE_GUIDE);
  for (const [rel, text] of Object.entries(files)) f_write(f_ROOT, rel, text);
  const git = i_gitFace(f_ROOT);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT };
}

// 私有：批量领取并认领条目（loop next + claim --run），返回运行信息（含工作区路径）。
async function f_claim(agent) {
  const next = await agent.json(['loop', 'next', '--by', 'w1']);
  await agent.call(['claim', next.itemId, '--by', 'w1', '--run', next.runId]);
  return next;
}

// 私有：上报并交 reported 回执，返回回执 JSON（并发度 1 时回执当场合回）。
async function f_reportAndReceipt(agent, next) {
  await agent.call(['report', next.itemId, '--summary', '完成', '--by', 'w1', '--run', next.runId]);
  return await agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
}

// 私有：dev 上主题含单号的提交（时间升序，含触及路径）。
function f_itemCommits(git) {
  return git.i_log().filter((commit) => commit.subject.includes(f_ID));
}

// 私有：读主仓当前 HEAD 提交树里某文件的内容。
function f_headContent(git, rel) {
  return git.i_run(['show', `HEAD:${rel}`]).stdout;
}

// 私有：主仓 porcelain 状态里涉及某文件的行。
function f_dirtyLines(git, name) {
  return git.i_run(['status', '--porcelain', '-uall']).stdout.split('\n').filter((line) => line.endsWith(name));
}

// 私有：本单 dev 提交的「主题 + 路径」摘要（断言消息用）。
function f_commitSummary(git) {
  return JSON.stringify(f_itemCommits(git).map((commit) => [commit.subject.slice(0, 40), commit.paths]));
}

// 私有：在工作区给根目录文档追加本单小节，并以合规主题提交（模拟 Agent 开发过程提交）。
function f_commitInWorktree(wt, name, itemId) {
  fs.writeFileSync(path.join(wt, name), `${name === 'DESIGN.md' ? f_BASE_DESIGN : f_BASE_GUIDE}${f_ITEM_SECTION}`);
  const wgit = i_gitFace(wt);
  const run = wgit.i_run(['commit', '-m', `doc: 更新${name === 'DESIGN.md' ? '设计说明' : '使用教程'} ${itemId}`, '--', name]);
  assert.equal(run.status, 0, `前置：工作区过程提交应成功（${name}）：${run.stderr || run.stdout}`);
}

/**
 * 场景：SC-06 工作分支上已提交的产品文档随收口 doc 组进 dev（对应 SPEC-04 正常流程）。
 * 输入：【文件】dev 基线含 DESIGN.md，条目 README 无登记标记；【命令】loop next、claim，在工作区
 * 给 DESIGN.md 追加本单小节并以合规主题提交（过程提交），report --run、run receipt。
 * 预期：收口 committed；dev 出现触及 DESIGN.md 的 doc 组提交且 dev 树含本单小节；主工作区无
 * DESIGN.md 未提交遗留（提交即视同已登记，不再带回）；工作区删除。
 * 单号：REQ-20261216-001
 */
test('SC-06 已提交的产品文档随收口 doc 组进 dev', async function testCommittedProductDocRidesCloseout(t) {
  const { agent, git } = f_world(t);
  // 输入：领取认领后在工作区提交产品文档改动
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  assert.equal(typeof wt, 'string', 'atb loop next 的返回应带工作区路径');
  f_commitInWorktree(wt, 'DESIGN.md', next.itemId);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const receipt = await f_reportAndReceipt(agent, next);
  // 预期 1：收口按 committed 完成
  assert.equal(receipt.autoCommit.status, 'committed', `收口应完成：${JSON.stringify(receipt.autoCommit)}`);
  // 预期 2：dev 出现触及 DESIGN.md 的 doc 组提交（本单新行为：提交即视同已登记）
  const docCommit = f_itemCommits(git).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('DESIGN.md'));
  assert.ok(docCommit, `dev 应有触及 DESIGN.md 的文档提交：${f_commitSummary(git)}`);
  // 预期 3：dev 树里的 DESIGN.md 含本单小节
  assert.ok(f_headContent(git, 'DESIGN.md').includes('本单新增'), 'dev 的 DESIGN.md 应含本单新增小节');
  // 预期 4：主工作区无 DESIGN.md 未提交遗留（不再按未登记带回）
  assert.deepEqual(f_dirtyLines(git, 'DESIGN.md'), [], `收口后主工作区不应有 DESIGN.md 的未提交改动：${JSON.stringify(f_dirtyLines(git, 'DESIGN.md'))}`);
  // 预期 5：只快进 dev 且工作区删除
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '收口应快进 dev');
  assert.equal(fs.existsSync(wt), false, '收口成功后工作区应删除');
});

/**
 * 场景：SC-07 已提交与未提交未声明的产品文档都随收口进 dev（对应 SPEC-04 边界；
 * BUG-20261221-008 修订：未提交未声明的根文档改动默认随本单收口进 dev，不再带回主仓）。
 * 输入：【文件】dev 基线含 DESIGN.md 与 GUIDE.md，条目 README 无登记标记；【命令】领取后在工作区
 * 提交 DESIGN.md 改动（合规主题），GUIDE.md 追加本单小节但保持未提交，report --run、run receipt。
 * 预期：收口 committed；DESIGN.md 与 GUIDE.md 都进 dev 的 doc 组提交且含本单小节；主工作区无两者
 * 的未提交遗留；工作区删除。
 * 单号：REQ-20261216-001 / BUG-20261221-008
 */
test('SC-07 已提交与未提交未声明的产品文档都随收口进 dev', async function testCommittedAndUncommittedDocsSplit(t) {
  const { agent, git } = f_world(t);
  // 输入：工作区提交 DESIGN.md，GUIDE.md 只改不提交
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_commitInWorktree(wt, 'DESIGN.md', next.itemId);
  fs.writeFileSync(path.join(wt, 'GUIDE.md'), `${f_BASE_GUIDE}${f_ITEM_SECTION}`);
  const receipt = await f_reportAndReceipt(agent, next);
  // 预期 0：收口按 committed 完成
  assert.equal(receipt.autoCommit.status, 'committed', `收口应完成：${JSON.stringify(receipt.autoCommit)}`);
  // 预期 1：已提交的 DESIGN.md 进 doc 组提交且内容进 dev
  const docCommit = f_itemCommits(git).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('DESIGN.md'));
  assert.ok(docCommit, `dev 应有触及 DESIGN.md 的文档提交：${f_commitSummary(git)}`);
  assert.ok(f_headContent(git, 'DESIGN.md').includes('本单新增'), 'dev 的 DESIGN.md 应含本单新增小节');
  // 预期 2：未提交未声明的 GUIDE.md 默认随本单文档提交进 dev，主工作区无未提交遗留（BUG-20261221-008 新默认）
  const guideCommit = f_itemCommits(git).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('GUIDE.md'));
  assert.ok(guideCommit, `未提交未声明的 GUIDE.md 应随本单文档提交进 dev：${f_commitSummary(git)}`);
  assert.deepEqual(f_dirtyLines(git, 'GUIDE.md'), [], '未提交未声明的 GUIDE.md 不应带回主工作区保留为未提交改动');
  assert.ok(f_headContent(git, 'GUIDE.md').includes('本单新增'), 'dev 的 GUIDE.md 应含本单新增小节');
  // 预期 3：工作区删除
  assert.equal(fs.existsSync(wt), false, '收口成功后工作区应删除');
});
