// 覆盖面：条目登记的根目录 Markdown 随独立工作区开发收口提交（REQ-20261213-003）——登记标记行
// 生效、同步与冲突边界；BUG-20261221-008 修订：未声明根文档改动默认随收口进 dev（SC-03 按新默认
// 断言，登记标记保留为显式「进 dev」声明）。业务真实执行：atb CLI 经 mock agent 在内存 Git 世界
// 跑真实 loop next / claim / report / run receipt / run autocommit，收口合回走生产分组提交代码；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git）。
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
const f_BASE_FEATURES = '# FEATURES\n\n## 功能清单\n\n- 既有功能 A\n';
const f_ITEM_SECTION = '\n## 本单新增\n\n- 需求能力 X\n';

// 私有：在指定目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：装配独立项目（内存 Git 世界 dev 基线 + 一条已计划条目 + 根目录文档基线）并返回模拟
// Agent 与 Git 观测句柄。marker 写进条目 README（登记标记行，空串表示未登记）；files 为进入
// 基线提交的额外文件（相对项目根）。开发并发度固定 1：上报回执当场合回。
function f_world(t, { marker = '', files = {} } = {}) {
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
  const readme = marker
    ? `# ${f_ID} 根目录文档随收口示例\n\n${marker}\n\n## 背景\n\n示例条目：登记的根目录文档随独立工作区收口提交。\n`
    : `# ${f_ID} 根目录文档随收口示例\n\n## 背景\n\n示例条目：未登记根目录文档，收口行为保持现状。\n`;
  f_write(f_ROOT, `${f_ITEM_DIR}/README.md`, readme);
  f_write(f_ROOT, `${f_ITEM_DIR}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', title: '根目录文档随收口示例', status: 'planned', createdAt: '2026-12-13T00:00:00.000Z', history: [] }));
  f_write(f_ROOT, 'FEATURES.md', f_BASE_FEATURES);
  for (const [rel, text] of Object.entries(files)) f_write(f_ROOT, rel, text);
  const git = i_gitFace(f_ROOT);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD };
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

/**
 * 场景：SC-01 登记的根目录文档与源码一起修改，收口后都进 dev（对应 SPEC-01 正常流程）。
 * 输入：【文件】条目 README 登记标记行列出 FEATURES.md；【Git 世界】dev 基线含 FEATURES.md；
 * 【命令】loop next、claim、在工作区写 src/feat.js 并给 FEATURES.md 追加本单小节、report --run、run receipt。
 * 预期：收口 committed；dev 出现触及 FEATURES.md 的文档提交，dev 树含本单小节；业务提交照常；
 * 主工作区无 FEATURES.md 的未提交遗留；atb commit log 能查到文档提交；只快进 dev 且工作区删除。
 * 单号：REQ-20261213-003
 */
test('SC-01 登记文档与源码一起随收口提交进 dev', async function testRegisteredDocAndSourceRideCloseout(t) {
  const { agent, git, f_ROOT } = f_world(t, { marker: '<!-- atb:root-docs FEATURES.md -->' });
  // 输入：领取并在工作区同时改源码与登记文档
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  assert.equal(typeof wt, 'string', 'atb loop next 的返回应带工作区路径');
  f_write(wt, 'src/feat.js', "export const feat = '需求能力 X';\n");
  f_write(wt, 'FEATURES.md', `${f_BASE_FEATURES}${f_ITEM_SECTION}`);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const receipt = await f_reportAndReceipt(agent, next);
  // 预期 1：收口按 committed 完成
  assert.equal(receipt.autoCommit.status, 'committed', `收口应完成：${JSON.stringify(receipt.autoCommit)}`);
  // 预期 2：dev 出现触及登记文档的文档提交（本单新行为）
  const docCommit = f_itemCommits(git).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('FEATURES.md'));
  assert.ok(docCommit, `dev 应有触及 FEATURES.md 的文档提交：${f_commitSummary(git)}`);
  // 预期 3：dev 树里的 FEATURES.md 含本单小节
  assert.ok(f_headContent(git, 'FEATURES.md').includes('本单新增'), 'dev 的 FEATURES.md 应含本单新增小节');
  // 预期 4：业务提交照常
  assert.ok(f_itemCommits(git).some((commit) => commit.subject.startsWith('feat:') && commit.paths.includes('src/feat.js')), `dev 应有触及 src/feat.js 的业务提交：${f_commitSummary(git)}`);
  // 预期 5：主工作区不再有登记文档的未提交遗留
  assert.deepEqual(f_dirtyLines(git, 'FEATURES.md'), [], '收口后主工作区不应再有 FEATURES.md 的未提交改动');
  // 预期 6：atb commit log 能按单号查到文档提交
  const log = await agent.json(['commit', 'log', f_ID]);
  assert.ok(log.some((row) => row.hash === docCommit.hash), `atb commit log 应能查到文档提交 ${docCommit.hash.slice(0, 10)}：${JSON.stringify(log)}`);
  // 预期 7：只快进（dev 前进）且工作区删除
  assert.notEqual(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '收口应快进 dev');
  assert.equal(fs.existsSync(wt), false, '收口成功后工作区应删除');
});

/**
 * 场景：SC-02 仅修改登记文档、未动源码，收口照常并提交文档（对应 SPEC-01 正常流程）。
 * 输入：【文件】条目 README 登记标记行列出 FEATURES.md；【命令】领取后只给工作区 FEATURES.md
 * 追加本单小节，report --run、run receipt。
 * 预期：收口 committed；dev 出现触及 FEATURES.md 的文档提交且无业务提交；dev 树含本单小节；工作区删除。
 * 单号：REQ-20261213-003
 */
test('SC-02 仅改登记文档时收口照常并提交文档', async function testDocOnlyChangeRidesCloseout(t) {
  const { agent, git } = f_world(t, { marker: '<!-- atb:root-docs FEATURES.md -->' });
  // 输入：领取后只改登记文档
  const next = await f_claim(agent);
  f_write(next.worktree.path, 'FEATURES.md', `${f_BASE_FEATURES}${f_ITEM_SECTION}`);
  const receipt = await f_reportAndReceipt(agent, next);
  // 预期 1：收口按 committed 完成
  assert.equal(receipt.autoCommit.status, 'committed', `收口应完成：${JSON.stringify(receipt.autoCommit)}`);
  // 预期 2：dev 出现触及登记文档的文档提交（本单新行为）
  const docCommit = f_itemCommits(git).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('FEATURES.md'));
  assert.ok(docCommit, `dev 应有触及 FEATURES.md 的文档提交：${f_commitSummary(git)}`);
  // 预期 3：dev 树含本单小节，且仅改文档不产生业务提交
  assert.ok(f_headContent(git, 'FEATURES.md').includes('本单新增'), 'dev 的 FEATURES.md 应含本单新增小节');
  assert.deepEqual(f_itemCommits(git).filter((commit) => commit.subject.startsWith('feat:')), [], '仅改文档不应产生业务提交');
  // 预期 4：工作区删除
  assert.equal(fs.existsSync(next.worktree.path), false, '收口成功后工作区应删除');
});

/**
 * 场景：SC-03 未声明根文档默认随收口进 dev，带目录分隔的登记项不生效（对应 SPEC-02 边界；
 * BUG-20261221-008 修订：未声明根文档改动默认随本单收口进 dev，不再带回主仓保持未提交）。
 * 输入：【文件】标记行为「atb:root-docs FEATURES.md docs/notes.md」（后者带目录分隔）；基线含
 * FEATURES.md、GUIDE.md、docs/notes.md；【命令】领取后在工作区改 src/feat.js、FEATURES.md、
 * GUIDE.md、docs/notes.md，report --run、run receipt。
 * 预期：FEATURES.md 进文档提交；未声明的 GUIDE.md 同样随本单文档提交进 dev（主工作区无未提交
 * 差异）；docs/notes.md 维持既有业务归组进 dev；工作区删除。
 * 单号：REQ-20261213-003 / BUG-20261221-008
 */
test('SC-03 未声明根文档默认随收口进 dev，带目录分隔的登记项不生效', async function testUnregisteredPathsUnaffected(t) {
  const { agent, git } = f_world(t, {
    marker: '<!-- atb:root-docs FEATURES.md docs/notes.md -->',
    files: { 'GUIDE.md': '# GUIDE\n\n基线说明。\n', 'docs/notes.md': '# notes\n\n基线记录。\n' },
  });
  // 输入：工作区同时改源码、登记文档、未声明文档与带目录分隔的登记项
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_write(wt, 'src/feat.js', "export const feat = '需求能力 X';\n");
  f_write(wt, 'FEATURES.md', `${f_BASE_FEATURES}${f_ITEM_SECTION}`);
  f_write(wt, 'GUIDE.md', '# GUIDE\n\n基线说明。\n\n本单补充说明。\n');
  f_write(wt, 'docs/notes.md', '# notes\n\n基线记录。\n\n本单记录。\n');
  const receipt = await f_reportAndReceipt(agent, next);
  // 预期 0：收口按 committed 完成
  assert.equal(receipt.autoCommit.status, 'committed', `收口应完成：${JSON.stringify(receipt.autoCommit)}`);
  // 预期 1：登记文档进文档提交
  const docCommit = f_itemCommits(git).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('FEATURES.md'));
  assert.ok(docCommit, `dev 应有触及 FEATURES.md 的文档提交：${f_commitSummary(git)}`);
  // 预期 2：未声明根文档默认随本单文档提交进 dev，主工作区无未提交差异（BUG-20261221-008 新默认）
  const guideCommit = f_itemCommits(git).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('GUIDE.md'));
  assert.ok(guideCommit, `未声明的 GUIDE.md 应随本单文档提交进 dev：${f_commitSummary(git)}`);
  assert.deepEqual(f_dirtyLines(git, 'GUIDE.md'), [], '未声明的 GUIDE.md 不应带回主工作区保留为未提交改动');
  assert.ok(f_headContent(git, 'GUIDE.md').includes('本单补充说明'), 'dev 的 GUIDE.md 应含本单补充说明');
  // 预期 3：带目录分隔的登记项不生效，维持既有业务归组
  const bizCommit = f_itemCommits(git).find((commit) => commit.subject.startsWith('feat:') && commit.paths.includes('docs/notes.md'));
  assert.ok(bizCommit, `docs/notes.md 应按既有归组随业务提交进 dev：${f_commitSummary(git)}`);
  assert.equal(docCommit.paths.includes('docs/notes.md'), false, '带目录分隔的登记项不应进入文档提交');
  // 预期 4：工作区删除
  assert.equal(fs.existsSync(wt), false, '收口成功后工作区应删除');
});

/**
 * 场景：SC-04 同步自 dev 的文档内容不计入本单文档提交（对应 SPEC-03 归属边界）。
 * 输入：【文件】登记 FEATURES.md 与 GUIDE.md；工作区只改 FEATURES.md 与 src/feat.js；
 * 【Git 世界】领取后他人在 dev 提交 GUIDE.md 的维护说明行（随上报同步进工作区，本单未改它）；
 * 【命令】report --run（触发同步）、run receipt。
 * 预期：dev 的 FEATURES.md 含本单小节、GUIDE.md 保留 dev 侧内容；文档提交只触及 FEATURES.md，
 * 差异不含同步带来的 GUIDE.md 他人行；未改动的登记文档不产生额外提交；业务提交照常。
 * 单号：REQ-20261213-003
 */
test('SC-04 同步自 dev 的文档内容不计入本单文档提交', async function testSyncedDocContentNotAttributed(t) {
  const { agent, git, f_ROOT } = f_world(t, {
    marker: '<!-- atb:root-docs FEATURES.md GUIDE.md -->',
    files: { 'GUIDE.md': '# GUIDE\n\n基线使用说明。\n' },
  });
  // 输入：工作区只改 FEATURES.md 与源码；他人在 dev 提交 GUIDE.md（本单未改它）
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_write(wt, 'src/feat.js', "export const feat = '需求能力 X';\n");
  f_write(wt, 'FEATURES.md', `${f_BASE_FEATURES}${f_ITEM_SECTION}`);
  f_write(f_ROOT, 'GUIDE.md', '# GUIDE\n\n基线使用说明。\n\n他人补充的维护说明。\n');
  git.i_run(['add', 'GUIDE.md']);
  git.i_run(['commit', '-m', 'chore: 更新使用说明']);
  const receipt = await f_reportAndReceipt(agent, next);
  // 预期 0：收口按 committed 完成
  assert.equal(receipt.autoCommit.status, 'committed', `收口应完成：${JSON.stringify(receipt.autoCommit)}`);
  // 预期 1：登记文档进文档提交（本单新行为）
  const docCommit = f_itemCommits(git).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('FEATURES.md'));
  assert.ok(docCommit, `dev 应有触及 FEATURES.md 的文档提交：${f_commitSummary(git)}`);
  // 预期 2：dev 树含本单小节，dev 侧 GUIDE.md 内容保留
  assert.ok(f_headContent(git, 'FEATURES.md').includes('本单新增'), 'dev 的 FEATURES.md 应含本单新增小节');
  assert.ok(f_headContent(git, 'GUIDE.md').includes('他人补充的维护说明'), 'dev 的 GUIDE.md 应保留 dev 侧新增行');
  // 预期 3：文档提交不含同步带来的 GUIDE.md 他人行，也未给未改动的登记文档单列提交
  const patch = git.i_run(['show', docCommit.hash]).stdout;
  assert.equal(patch.includes('他人补充的维护说明'), false, '文档提交差异不应含同步自 dev 的 GUIDE.md 他人行');
  assert.equal(docCommit.paths.includes('GUIDE.md'), false, '本单未改动的登记文档不应进入文档提交');
  // 预期 4：业务提交照常
  assert.ok(f_itemCommits(git).some((commit) => commit.subject.startsWith('feat:') && commit.paths.includes('src/feat.js')), `dev 应有触及 src/feat.js 的业务提交：${f_commitSummary(git)}`);
});

/**
 * 场景：SC-05 主工作区对登记文档的未提交改动使收口失败，处理后重试完成文档提交（对应 SPEC-03 冲突边界）。
 * 输入：【文件】登记 FEATURES.md；主仓工作区把 FEATURES.md 改成人工版本（不提交）；工作区写
 * src/feat.js 并追加本单小节；【命令】report --run、run receipt（收口失败）、git checkout 丢弃人工改动、run autocommit 重试。
 * 预期：回执自动收口 failed 且挂起、dev 不变、工作区保留并标合回失败、人工改动不被覆盖；
 * 丢弃人工改动后重试 committed，dev 出现触及 FEATURES.md 的文档提交，工作区删除。
 * 单号：REQ-20261213-003
 */
test('SC-05 主工作区同文档改动使收口失败，处理后重试完成文档提交', async function testConflictFailsThenRetryLandsDocCommit(t) {
  const { agent, git, f_ROOT } = f_world(t, { marker: '<!-- atb:root-docs FEATURES.md -->' });
  // 输入：工作区改源码与登记文档；主仓工作区同文档留人工未提交改动
  const next = await f_claim(agent);
  const wt = next.worktree.path;
  f_write(wt, 'src/feat.js', "export const feat = '需求能力 X';\n");
  f_write(wt, 'FEATURES.md', `${f_BASE_FEATURES}${f_ITEM_SECTION}`);
  f_write(f_ROOT, 'FEATURES.md', `${f_BASE_FEATURES}人工版本 H\n`);
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  await agent.call(['report', next.itemId, '--summary', '完成', '--by', 'w1', '--run', next.runId]);
  const receipt = await agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  // 预期 1：收口失败并挂起，现场不变（沿用现行冲突处理）
  assert.equal(receipt.autoCommit.status, 'failed', `主工作区同文档未提交改动时收口应失败：${JSON.stringify(receipt.autoCommit)}`);
  assert.ok(receipt.suspended, '收口失败应挂起当前条目');
  assert.equal(git.i_run(['rev-parse', 'HEAD']).stdout.trim(), devBefore, '收口失败时 dev 不应变化');
  assert.ok(fs.readFileSync(path.join(f_ROOT, 'FEATURES.md'), 'utf8').includes('人工版本 H'), '主工作区的人工改动不应被覆盖');
  assert.equal((await agent.json(['show', f_ID])).worktree.state, 'merge-failed', '工作区应标为合回失败');
  // 输入：人工核对后丢弃主工作区改动，用原运行重试收口
  git.i_run(['checkout', '--', 'FEATURES.md']);
  const retry = await agent.json(['run', 'autocommit', next.runId]);
  // 预期 2：重试完成收口，登记文档的提交落实进 dev（本单新行为）
  assert.equal(retry.autoCommit.status, 'committed', `重试应完成收口：${JSON.stringify(retry.autoCommit)}`);
  const docCommit = f_itemCommits(git).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('FEATURES.md'));
  assert.ok(docCommit, `重试后 dev 应有触及 FEATURES.md 的文档提交：${f_commitSummary(git)}`);
  assert.ok(f_headContent(git, 'FEATURES.md').includes('本单新增'), 'dev 的 FEATURES.md 应含本单新增小节');
  // 预期 3：工作区删除
  assert.equal(fs.existsSync(wt), false, '重试成功后工作区应删除');
});
