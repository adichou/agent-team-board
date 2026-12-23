// 覆盖面：条目 README 的 atb:root-docs-hold 反向声明与 atb:root-docs 旧登记标记删除后不再影响
// 收口去向（BUG-20261222-015）——写了反向声明的根文档改动照常随本单收口 doc 组进 dev、主仓无
// 残留（EXPECT-01，SC-01）；反向声明与旧登记标记同写、原「hold 优先」的场景同口径进 dev
//（EXPECT-01，SC-02）；收口回执根文档去向清单不再出现 held 取值（EXPECT-02，随 SC-01/SC-02
// 断言）。业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实 loop next / claim / report /
// run receipt，收口合回走生产分组提交代码；环境边界走 litenvi-node 门面（lite-fs 内存卷 +
// lite-child_process + lite-cmd-git 真 Git）。被测项目刻意使用不含 litenvi-node 与 lint 脚本的
// 清单：本单验证收口归组行为，不把用例登记等 litenvi 专属门槛混进来；样例条目 README 无编号
// 规格，规格映射核对按既有口径跳过。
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
// 工作区存放根的 node_modules 链接（工作区布局的依赖解析路径）同样走真实盘：atb 安装检查沿
// 源码目录逐级向上核对依赖，须能透过链接读到看板目录那份 node_modules（主仓布局无此路径，不受影响）。
const f_STORAGE_NODE_MODULES = path.join(path.dirname(f_REPOSITORY), 'node_modules');
const f_ID = 'REQ-20261008-001';
const f_ITEM_DIR = `agent-team-board/data/requirements/${f_ID}`;
const f_BASE_GUIDE = '# GUIDE\n\n基线使用说明。\n';
const f_GUIDE_EDITED = '# GUIDE\n\n基线使用说明。\n\n本单补充的使用说明。\n';
const f_PASS_TAP = '# tests 8\n# pass 8\n# fail 0\n';

// 私有：在指定目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：装配 npm 命令边界——npm run lint 恒成功；npm test 按通过留痕（合回后全量测试用）。
function f_installNpm() {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      if (argv[0] === 'test') return { status: 0, stdout: f_PASS_TAP, stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint 与 npm test\n' };
    },
  });
}

// 私有：装配独立项目（内存 Git 世界 dev 基线 + 一条已计划条目 + 根目录文档基线）并返回模拟
// Agent 与 Git 观测句柄。开发并发度固定 1：上报回执当场合回。
function f_world(t) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-root-docs-hold-removal-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT, f_STORAGE_NODE_MODULES] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  f_installNpm();
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_BOARD}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} 根文档标记删除示例\n\n## 背景\n\n示例条目：验证反向声明删除后收口去向不再受标记影响。\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 — ${f_ID}\n\n示例设计说明。\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: '根文档标记删除示例', createdAt: '2026-12-22T00:00:00Z', history: [] }));
  f_write(f_ROOT, 'GUIDE.md', f_BASE_GUIDE);
  const git = i_gitFace(f_ROOT);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT };
}

// 私有：模拟一个开发子代理完整上报——loop next、认领、在工作区写实现与根文档改动、按
// markerLines 在条目 README 追加标记行（删除后均为普通注释）、report、receipt。
// 返回 { id, runId, wt, receipt }。
async function f_reportCycle(agent, markerLines) {
  const next = await agent.json(['loop', 'next', '--by', 'w1']);
  await agent.call(['claim', next.itemId, '--by', 'w1', '--run', next.runId]);
  const wt = (await agent.json(['show', next.itemId])).worktree.path;
  f_write(wt, 'src/feat-w1.js', 'export const feat = \'w1\';\n');
  f_write(wt, 'GUIDE.md', f_GUIDE_EDITED);
  const itemReadme = path.join(wt, `${f_ITEM_DIR}/README.md`);
  assert.ok(fs.existsSync(itemReadme), `装配：工作区条目 README 应存在：${itemReadme}`);
  fs.appendFileSync(itemReadme, `\n${markerLines.join('\n')}\n`);
  await agent.call(['report', next.itemId, '--framework', 'node --test', '--summary', '完成', '--by', 'w1', '--run', next.runId]);
  const receipt = await agent.json(['run', 'receipt', next.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  return { id: next.itemId, runId: next.runId, wt, receipt };
}

// 私有：dev 上主题含单号的提交（时间升序，含触及路径）。
function f_itemCommits(git, id) {
  return git.i_log().filter((commit) => commit.subject.includes(id));
}

// 私有：本单 dev 提交的「主题 + 路径」摘要（断言消息用）。
function f_commitSummary(git, id) {
  return JSON.stringify(f_itemCommits(git, id).map((commit) => [commit.subject.slice(0, 40), commit.paths]));
}

// 私有：主仓 porcelain 状态里涉及某文件的行。
function f_dirtyLines(git, name) {
  return git.i_run(['status', '--porcelain', '-uall']).stdout.split('\n').filter((line) => line.endsWith(name));
}

// 私有：回执 rootDocs 清单里某根文档的去向条目。
function f_rootDocEntry(receipt, rel) {
  const rootDocs = receipt.autoCommit?.rootDocs;
  assert.ok(Array.isArray(rootDocs), `回执应有根文档去向清单 rootDocs：${JSON.stringify(receipt.autoCommit)}`);
  const entry = rootDocs.find((row) => row.rel === rel);
  assert.ok(entry, `回执应点名 ${rel} 的去向：${JSON.stringify(rootDocs)}`);
  return entry;
}

/**
 * 场景：EXPECT-01 反向声明不再影响收口去向——写了 atb:root-docs-hold 的根文档改动照常随收口
 * doc 组进 dev、主仓无残留（同时覆盖 EXPECT-02 回执去向不为 held）。
 * 输入：【文件】dev 基线含 GUIDE.md；条目工作区在条目 README 追加反向声明行
 * atb:root-docs-hold GUIDE.md，改 GUIDE.md 与实现文件且都不提交；【命令】loop next、claim、
 * report、run receipt（开发并发度 1，回执当场合回）。
 * 预期：收口 committed；GUIDE.md 随文档组进 dev（有触及它的 doc 提交、HEAD 内容含本单改动）；
 * 主仓无 GUIDE.md 未提交差异；回执 rootDocs 点名 GUIDE.md 且去向为 dev-doc-group、整份清单
 * 无 held；实现照常进 dev；工作区删除。
 * 单号：BUG-20261222-015
 */
test('SC-01 写了反向声明的根文档改动照常进 dev', async function testHeldDeclarationDocsRideDevCloseout(t) {
  const { agent, git, f_ROOT } = f_world(t);
  // 输入：工作区写反向声明行并改 GUIDE.md 与实现（都在上报前完成）
  const cycle = await f_reportCycle(agent, ['<!-- atb:root-docs-hold GUIDE.md -->']);
  const receipt = cycle.receipt;
  // 预期 0（基线）：收口按 committed 完成
  assert.equal(receipt.autoCommit.status, 'committed', `收口应完成：${JSON.stringify(receipt.autoCommit)}`);
  // 预期 1：声明的 GUIDE.md 随文档组进 dev——有触及它的 doc 提交，HEAD 内容含本单改动
  const docCommit = f_itemCommits(git, cycle.id).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('GUIDE.md'));
  assert.ok(docCommit, `声明的 GUIDE.md 应随文档组进 dev：${f_commitSummary(git, cycle.id)}`);
  assert.ok(git.i_run(['show', 'HEAD:GUIDE.md']).stdout.includes('本单补充的使用说明'), 'dev 的 GUIDE.md 应含本单改动');
  // 预期 2：主仓不出现 GUIDE.md 未提交差异（现行行为会把它带回主仓，此处必须为空）
  assert.equal(f_dirtyLines(git, 'GUIDE.md').length, 0, '合回后主仓不应有 GUIDE.md 的未提交差异');
  // 预期 3：回执 rootDocs 点名 GUIDE.md 去向为 dev-doc-group，整份清单无 held
  const entry = f_rootDocEntry(receipt, 'GUIDE.md');
  assert.equal(entry.destination, 'dev-doc-group', `回执应把 GUIDE.md 记为随文档组进 dev：${JSON.stringify(entry)}`);
  assert.ok(receipt.autoCommit.rootDocs.every((row) => row.destination !== 'held'), `回执去向清单不应出现 held：${JSON.stringify(receipt.autoCommit.rootDocs)}`);
  // 预期 4：实现照常进 dev，工作区删除
  assert.ok(f_itemCommits(git, cycle.id).some((commit) => commit.subject.startsWith('feat:') && commit.paths.some((p) => p.startsWith('src/'))), `实现应进 dev：${f_commitSummary(git, cycle.id)}`);
  assert.equal(fs.existsSync(cycle.wt), false, '收口成功后工作区应删除');
});

/**
 * 场景：EXPECT-01 反向声明与旧登记标记 atb:root-docs 同写同一文档、原「hold 优先」的分支随两个
 * 标记一并删除——改动照常进 dev、去向 dev-doc-group（同时覆盖 EXPECT-02 清单无 held 与
 * EXPECT-03 旧标记删除后的行为面）。
 * 输入：【文件】dev 基线含 GUIDE.md；条目工作区在条目 README 同时追加登记标记行
 * atb:root-docs GUIDE.md 与反向声明行 atb:root-docs-hold GUIDE.md，改 GUIDE.md 与实现文件且都
 * 不提交；【命令】loop next、claim、report、run receipt（开发并发度 1，回执当场合回）。
 * 预期：收口 committed；GUIDE.md 随文档组进 dev（有触及它的 doc 提交、HEAD 内容含本单改动）；
 * 主仓无 GUIDE.md 未提交差异；回执 rootDocs 点名 GUIDE.md 且去向为 dev-doc-group、整份清单
 * 无 held；实现照常进 dev；工作区删除。
 * 单号：BUG-20261222-015
 */
test('SC-02 反向声明与旧登记标记同写不再有 hold 优先', async function testHoldAndRegisteredMarkersBothInert(t) {
  const { agent, git, f_ROOT } = f_world(t);
  // 输入：工作区同时写登记标记与反向声明两行，改 GUIDE.md 与实现（都在上报前完成）
  const cycle = await f_reportCycle(agent, ['<!-- atb:root-docs GUIDE.md -->', '<!-- atb:root-docs-hold GUIDE.md -->']);
  const receipt = cycle.receipt;
  // 预期 0（基线）：收口按 committed 完成
  assert.equal(receipt.autoCommit.status, 'committed', `收口应完成：${JSON.stringify(receipt.autoCommit)}`);
  // 预期 1：同写标记的 GUIDE.md 随文档组进 dev——有触及它的 doc 提交，HEAD 内容含本单改动
  const docCommit = f_itemCommits(git, cycle.id).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('GUIDE.md'));
  assert.ok(docCommit, `同写标记的 GUIDE.md 应随文档组进 dev：${f_commitSummary(git, cycle.id)}`);
  assert.ok(git.i_run(['show', 'HEAD:GUIDE.md']).stdout.includes('本单补充的使用说明'), 'dev 的 GUIDE.md 应含本单改动');
  // 预期 2：主仓不出现 GUIDE.md 未提交差异（现行行为按 hold 优先把它带回主仓，此处必须为空）
  assert.equal(f_dirtyLines(git, 'GUIDE.md').length, 0, '合回后主仓不应有 GUIDE.md 的未提交差异');
  // 预期 3：回执 rootDocs 点名 GUIDE.md 去向为 dev-doc-group，整份清单无 held
  const entry = f_rootDocEntry(receipt, 'GUIDE.md');
  assert.equal(entry.destination, 'dev-doc-group', `回执应把 GUIDE.md 记为随文档组进 dev：${JSON.stringify(entry)}`);
  assert.ok(receipt.autoCommit.rootDocs.every((row) => row.destination !== 'held'), `回执去向清单不应出现 held：${JSON.stringify(receipt.autoCommit.rootDocs)}`);
  // 预期 4：实现照常进 dev，工作区删除
  assert.ok(f_itemCommits(git, cycle.id).some((commit) => commit.subject.startsWith('feat:') && commit.paths.some((p) => p.startsWith('src/'))), `实现应进 dev：${f_commitSummary(git, cycle.id)}`);
  assert.equal(fs.existsSync(cycle.wt), false, '收口成功后工作区应删除');
});
