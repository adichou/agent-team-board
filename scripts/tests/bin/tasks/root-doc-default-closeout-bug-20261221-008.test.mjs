// 覆盖面：条目工作区里未提交的根目录文档改动随本单收口进 dev，不带回主仓保持未提交
//（BUG-20261221-008 默认值翻转）——前一条改根文档的条目合回后主仓无残留，后一条继续改同一批根
// 文档再合回不被挡下（EXPECT-01）；BUG-20261222-015 修订：条目 README 里的 atb:root-docs-hold
// 反向声明已下线，写了声明的根文档改动照常进 dev、回执去向清单无 held（EXPECT-02）；
// 回执点名每个根文档改动的去向与承载提交（EXPECT-03）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实 loop next / claim / report / run receipt
// / loop mergeback，收口合回走生产分组提交代码；环境边界走 litenvi-node 门面（lite-fs 内存卷 +
// lite-child_process + lite-cmd-git 真 Git）。被测项目刻意使用不含 litenvi-node 与 lint 脚本的清单：
// 本单验证收口归组行为，不把用例登记等 litenvi 专属门槛混进来；样例条目 README 无编号规格，
// 规格映射核对按既有口径跳过。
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
const f_ITEM_DIR = 'agent-team-board/data/requirements/REQ-20261008-001';
// 根目录文档基线：两个条目先后在同一批文件上各自补充内容（真实开发顺序的文档形状——后一条在
// 前一条合回后的最新文档上继续追加自己的小节）。
const f_BASE_README = '# 项目说明\n\n## 简介\n\n基线介绍。\n\n## 功能\n\n基线功能。\n\n## 变更记录\n\n基线变更。\n';
const f_BASE_FEATURES = '# FEATURES\n\n## 功能清单\n\n- 既有功能 A\n';
// 各条目的改动按「当前内容 → 新内容」的变换给出：条目一基于 dev 基线改（README 简介段后插入、
// FEATURES 末尾追加小节）；条目二在前一条合回后的 dev 版本上改（README 末尾追加变更记录、
// FEATURES 标题行补副标题），与真实开发在后一条工作区检出内容上继续编辑一致。
const f_ITEM_EDITS = {
  1: {
    'README.md': () => '# 项目说明\n\n## 简介\n\n基线介绍。\n\n第一单补充的简介说明。\n\n## 功能\n\n基线功能。\n\n## 变更记录\n\n基线变更。\n',
    'FEATURES.md': () => `${f_BASE_FEATURES}\n## 第一单功能\n\n- 第一单能力 X\n`,
  },
  2: {
    'README.md': (current) => `${current}\n第二单追加的变更记录。\n`,
    'FEATURES.md': (current) => current.replace('# FEATURES\n', '# FEATURES（第二单更新副标题）\n'),
  },
};
const f_PASS_TAP = '# tests 8\n# pass 8\n# fail 0\n';

// 私有：在指定目录下写一个文件（按需建父目录）。
function f_write(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：装配 npm 命令边界——npm run lint 恒成功；npm test 按通过留痕（串行合回后的全量测试用）。
function f_installNpm() {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      if (argv[0] === 'test') return { status: 0, stdout: f_PASS_TAP, stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint 与 npm test\n' };
    },
  });
}

// 私有：装配独立项目（内存 Git 世界 dev 基线 + N 条已计划条目 + 根目录文档基线）并返回模拟
// Agent 与 Git 观测句柄。devConcurrency 传 1 时写入派发设置（上报回执当场合回）；不传时用缺省
// 并发度 3（上报只登记待合回，由 loop mergeback 串行合回）。
function f_world(t, { items = 2, devConcurrency = null } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-root-doc-default-')));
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
  if (devConcurrency !== null) {
    fs.writeFileSync(`${f_BOARD}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency } }));
  }
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  for (let i = 1; i <= items; i++) {
    const id = `REQ-20261008-00${i}`;
    fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: `根文档默认进 dev 条目 ${i}`, createdAt: `2026-12-21T00:0${i}:00Z`, history: [] }));
    const doc = `${f_BOARD}/data/requirements/${id}`;
    fs.mkdirSync(doc, { recursive: true });
    fs.writeFileSync(`${doc}/README.md`, `# ${id} 根文档默认进 dev 条目 ${i}\n\n## 背景\n\n示例条目：未声明根目录文档改动默认随收口进 dev。\n`);
    fs.writeFileSync(`${doc}/design.md`, `# 设计 — ${id}\n\n示例设计说明。\n`);
  }
  f_write(f_ROOT, 'README.md', f_BASE_README);
  f_write(f_ROOT, 'FEATURES.md', f_BASE_FEATURES);
  f_write(f_ROOT, 'GUIDE.md', '# GUIDE\n\n基线使用说明。\n');
  const git = i_gitFace(f_ROOT);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT };
}

// 私有：模拟一个开发子代理完整上报——loop next、认领、在工作区写实现与根文档改动、report、receipt。
// index 是条目序号（1/2），决定套用哪一组根文档改动（后一条的改动作用在其工作区检出的当前内容上，
// 即前一条合回后的 dev 版本）；extraFiles 是上报前追加写入工作区的额外文件；holdMarker 为真时在
// 条目 README 追加反向声明行（BUG-20261222-015 起该行只是普通 HTML 注释，用于验证声明不再影响
// 收口去向）。返回 { id, runId, wt, receipt }。
async function f_reportCycle(agent, owner, index, { holdMarker = false, extraFiles = {} } = {}) {
  const next = await agent.json(['loop', 'next', '--by', owner]);
  await agent.call(['claim', next.itemId, '--by', owner, '--run', next.runId]);
  const wt = (await agent.json(['show', next.itemId])).worktree.path;
  f_write(wt, `src/feat-${owner}.js`, `export const feat = '${owner}';\n`);
  for (const [rel, edit] of Object.entries(f_ITEM_EDITS[index])) {
    f_write(wt, rel, edit(fs.readFileSync(path.join(wt, rel), 'utf8')));
  }
  for (const [rel, text] of Object.entries(extraFiles)) f_write(wt, rel, text);
  if (holdMarker) {
    const itemReadme = path.join(wt, `${f_ITEM_DIR}/README.md`);
    assert.ok(fs.existsSync(itemReadme), `装配：工作区条目 README 应存在：${itemReadme}`);
    fs.appendFileSync(itemReadme, '\n<!-- atb:root-docs-hold GUIDE.md -->\n');
  }
  await agent.call(['report', next.itemId, '--framework', 'node --test', '--summary', '完成', '--by', owner, '--run', next.runId]);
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
 * 场景：EXPECT-01 未声明根文档默认随收口进 dev，前一条合回不再挡住后一条（对应验收标准 1）。
 * 输入：【文件】dev 基线含 README.md 与 FEATURES.md；两条已计划条目先后开发：第一条在工作区改
 * 这批根文档且不提交、不写任何声明，report 后延迟合回；【命令】loop mergeback、loop fulltest
 * --result pass（首轮全量测试按真实结果归档，loop 回空闲）；随后第二条在合回后的最新 dev 上继续
 * 改同一批根文档，再 report、loop mergeback。
 * 预期：第一条合回成功且主仓 git status 无未提交差异（旧默认在这里把根文档带回主仓，第二条的
 * 合回冲突检查正是被这份残留挡下）；第二条合回同样成功、无失败条目；两条各有一笔触及 README.md
 * 与 FEATURES.md 的 doc 提交，dev 树同时含两单改动；两笔回执 rootDocs 把两个根文档记为随文档组
 * 进 dev（延迟合回无提交 hash）；工作区删除。
 * 单号：BUG-20261221-008
 */
test('EXPECT-01 未声明根文档随收口进 dev 前一条合回不再挡后一条', async function testBatchMergebackRootDocsRideDev(t) {
  const { agent, git, f_ROOT } = f_world(t, { items: 2 });
  // 输入：第一条开发上报，根文档改动不提交、不写声明
  const first = await f_reportCycle(agent, 'w1', 1);
  // 预期 0（基线）：延迟合回模式
  assert.equal(first.receipt.autoCommit.status, 'deferred', `上报应延迟合回：${JSON.stringify(first.receipt.autoCommit)}`);
  // 输入：第一条串行合回，首轮全量测试按真实结果归档（归档后 loop 回空闲才能开下一轮）
  const firstMerge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(firstMerge.code, 0, `第一条合回应正常结束：${firstMerge.err || firstMerge.out}`);
  const firstPayload = JSON.parse(firstMerge.out.trim());
  assert.equal(firstPayload.failed, 0, `第一条不应合回失败：${JSON.stringify(firstPayload.results)}`);
  assert.equal(firstPayload.merged, 1, `第一条应合回成功：${JSON.stringify(firstPayload.results)}`);
  const archive = await agent.run(['loop', 'fulltest', '--result', 'pass', '--summary', '样例世界全量通过']);
  assert.equal(archive.code, 0, `首轮全量测试应按真实结果归档：${archive.err || archive.out}`);
  // 预期 1：第一条合回后主仓无未提交差异——旧默认会把根文档带回主仓，第二条正是被这份残留挡下
  assert.equal(git.i_run(['status', '--porcelain', '-uall']).stdout.trim(), '', '第一条合回后主仓工作区应无未提交差异');
  // 输入：第二条在前一条合回后的 dev 基础上继续改同一批根文档并上报、合回
  const second = await f_reportCycle(agent, 'w2', 2);
  assert.equal(second.receipt.autoCommit.status, 'deferred', `上报应延迟合回：${JSON.stringify(second.receipt.autoCommit)}`);
  const mergeback = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(mergeback.code, 0, `第二条合回应正常结束：${mergeback.err || mergeback.out}`);
  const payload = JSON.parse(mergeback.out.trim());
  // 预期 2：第二条不被前一条挡下，无失败条目
  assert.equal(payload.failed, 0, `后一条不应有合回失败：${JSON.stringify(payload.results)}`);
  assert.equal(payload.merged, 1, `第二条应合回成功：${JSON.stringify(payload.results)}`);
  // 预期 3：合回全部结束后主仓同样无未提交差异
  assert.equal(git.i_run(['status', '--porcelain', '-uall']).stdout.trim(), '', '合回结束后主仓工作区应无未提交差异');
  // 预期 4：两个条目各有一笔触及 README.md 的 doc 提交，dev 树同时含两单改动
  for (const cycle of [first, second]) {
    const docCommit = f_itemCommits(git, cycle.id).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('README.md'));
    assert.ok(docCommit, `${cycle.id} 应有触及 README.md 的文档提交：${f_commitSummary(git, cycle.id)}`);
  }
  const headReadme = git.i_run(['show', 'HEAD:README.md']).stdout;
  assert.ok(headReadme.includes('第一单补充的简介说明'), `dev 的 README.md 应含第一单改动：${JSON.stringify(headReadme)}`);
  assert.ok(headReadme.includes('第二单追加的变更记录'), `dev 的 README.md 应含第二单改动：${JSON.stringify(headReadme)}`);
  // 预期 5：FEATURES.md 同样随文档组进 dev，dev 树含两单改动
  const headFeatures = git.i_run(['show', 'HEAD:FEATURES.md']).stdout;
  assert.ok(headFeatures.includes('第一单能力 X'), `dev 的 FEATURES.md 应含第一单改动：${JSON.stringify(headFeatures)}`);
  assert.ok(headFeatures.includes('第二单更新副标题'), `dev 的 FEATURES.md 应含第二单改动：${JSON.stringify(headFeatures)}`);
  // 预期 6：回执 rootDocs 把两个根文档记为随文档组进 dev（延迟合回，无提交 hash）
  for (const cycle of [first, second]) {
    for (const rel of ['README.md', 'FEATURES.md']) {
      const entry = f_rootDocEntry(cycle.receipt, rel);
      assert.equal(entry.destination, 'dev-doc-group', `${cycle.id} 的 ${rel} 应随文档组进 dev：${JSON.stringify(entry)}`);
    }
  }
  // 预期 7：实现进 dev（dev 检出即含实现文件，无未提交遗留已由预期 3 的 porcelain 断言覆盖）、工作区删除
  for (const [cycle, owner] of [[first, 'w1'], [second, 'w2']]) {
    assert.ok(f_itemCommits(git, cycle.id).some((commit) => commit.subject.startsWith('feat:') && commit.paths.some((p) => p.startsWith('src/'))), `${cycle.id} 的实现应进 dev：${f_commitSummary(git, cycle.id)}`);
    assert.equal(fs.readFileSync(path.join(f_ROOT, `src/feat-${owner}.js`), 'utf8'), `export const feat = '${owner}';\n`, `${cycle.id} 的实现应出现在 dev 检出里`);
    assert.equal(fs.existsSync(cycle.wt), false, `${cycle.id} 合回成功后工作区应删除`);
  }
});

/**
 * 场景：EXPECT-02 反向声明不再把根文档挡在 dev 外——声明行只是普通 HTML 注释，写了声明的根文档
 * 改动照常随收口 doc 组进 dev，回执去向清单无 held（BUG-20261222-015 修订：原「人工出口」随特性
 * 下线，改验「声明不影响去向」）。
 * 输入：【文件】dev 基线含 GUIDE.md；条目工作区在条目 README 追加反向声明行
 * atb:root-docs-hold GUIDE.md，改 GUIDE.md 与实现文件且都不提交；【命令】report、run receipt
 *（并发度 1，回执当场合回）。
 * 预期：收口 committed；GUIDE.md 随文档组进 dev（有触及它的 doc 提交、HEAD 内容含本单改动）；
 * 主仓无 GUIDE.md 未提交差异；回执 rootDocs 点名 GUIDE.md 去向为 dev-doc-group、整份清单无 held；
 * 实现照常进 dev；工作区删除。
 * 单号：BUG-20261221-008 / BUG-20261222-015
 */
test('EXPECT-02 反向声明不再把根文档挡在 dev 外，去向清单无 held', async function testHoldDeclarationDocsRideDevCloseout(t) {
  const { agent, git, f_ROOT } = f_world(t, { items: 1, devConcurrency: 1 });
  // 输入：工作区写反向声明行并改 GUIDE.md 与实现（都在上报前完成）
  const cycle = await f_reportCycle(agent, 'w1', 1, {
    holdMarker: true,
    extraFiles: { 'GUIDE.md': '# GUIDE\n\n基线使用说明。\n\n本单补充的使用说明。\n' },
  });
  const receipt = cycle.receipt;
  // 预期 0：收口按 committed 完成
  assert.equal(receipt.autoCommit.status, 'committed', `收口应完成：${JSON.stringify(receipt.autoCommit)}`);
  // 预期 1：写了声明的 GUIDE.md 照常随文档组进 dev——有触及它的 doc 提交，HEAD 内容含本单改动
  const docCommit = f_itemCommits(git, cycle.id).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes('GUIDE.md'));
  assert.ok(docCommit, `写了声明的 GUIDE.md 应随文档组进 dev：${f_commitSummary(git, cycle.id)}`);
  assert.ok(git.i_run(['show', 'HEAD:GUIDE.md']).stdout.includes('本单补充的使用说明'), 'dev 的 GUIDE.md 应含本单改动');
  // 预期 2：主仓不出现 GUIDE.md 未提交差异（旧声明会把改动带回主仓，此处必须为空）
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
 * 场景：EXPECT-03 回执点名每个根文档改动的去向与承载提交（对应验收标准 2 回执可核对）。
 * 输入：【文件】dev 基线含 README.md 与 FEATURES.md；条目工作区改这两个根文档与实现文件且都不
 * 提交、不写声明；【命令】report、run receipt（并发度 1，回执当场合回）。
 * 预期：收口 committed；回执 rootDocs 每个改动的根文档一条，去向为 dev-doc-group 且带承载提交的
 * hash 与主题行（主题含条目编号）；无 hold 声明时不出现 held 项；工作区删除。
 * 单号：BUG-20261221-008
 */
test('EXPECT-03 回执点名根文档改动的去向与承载提交', async function testReceiptNamesRootDocDestination(t) {
  const { agent, git } = f_world(t, { items: 1, devConcurrency: 1 });
  // 输入：工作区改两个根文档与实现，都不提交、不写声明
  const cycle = await f_reportCycle(agent, 'w1', 1);
  const receipt = cycle.receipt;
  // 预期 0：收口按 committed 完成
  assert.equal(receipt.autoCommit.status, 'committed', `收口应完成：${JSON.stringify(receipt.autoCommit)}`);
  // 预期 1：回执 rootDocs 每个改动的根文档一条，去向为随文档组进 dev
  for (const rel of ['README.md', 'FEATURES.md']) {
    const entry = f_rootDocEntry(receipt, rel);
    assert.equal(entry.destination, 'dev-doc-group', `${rel} 应记为随文档组进 dev：${JSON.stringify(entry)}`);
    // 预期 2：去向条目带承载提交的 hash 与主题行（主题含条目编号），hash 能对上 dev 上触及该文件的 doc 提交
    const docCommit = f_itemCommits(git, cycle.id).find((commit) => commit.subject.startsWith('doc:') && commit.paths.includes(rel));
    assert.ok(docCommit, `dev 应有触及 ${rel} 的文档提交：${f_commitSummary(git, cycle.id)}`);
    assert.equal(entry.hash, docCommit.hash, `${rel} 的去向提交 hash 应对上 dev 的文档提交：${JSON.stringify(entry)}`);
    assert.ok(String(entry.subject || '').includes(cycle.id), `${rel} 的去向提交主题应含条目编号：${JSON.stringify(entry)}`);
  }
  // 预期 3：去向清单每项都是随文档组进 dev（BUG-20261222-015 起不再有 held 取值）
  const rootDocs = receipt.autoCommit.rootDocs;
  assert.ok(rootDocs.every((row) => row.destination === 'dev-doc-group'), `去向清单应全为 dev-doc-group：${JSON.stringify(rootDocs)}`);
  // 预期 4：工作区删除
  assert.equal(fs.existsSync(cycle.wt), false, '收口成功后工作区应删除');
});
