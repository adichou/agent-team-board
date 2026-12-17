// 覆盖面：依赖库调试模式（项目根 node_modules 里的包是指向本地目录的符号链接）不再误报
// 传递依赖未安装（BUG-20261217-025）——只经由链接库引入的传递依赖（含多级传递、链接库
// peerDependencies / optionalDependencies 声明的包及其依赖）不要求出现在项目根 node_modules，
// 合回放行且拒绝提示不点名被跳过的包（SC-01～SC-04、SC-05）；同时被非链接包依赖的传递依赖
// 照常核对版本与安装（护栏 EXPECT-02）；链接库本身、无链接基线照旧（护栏 EXPECT-03 / EXPECT-04）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实上报 / 合回入口，依赖核对在合回
// 动作前由 worktree.mjs 的合回入口触发；环境边界走 litenvi-node 门面（lite-fs 内存卷 +
// lite-child_process + lite-cmd-git 真 Git），npm 边界装配可配置的 npm run lint / npm test 结果。
// 依赖调试模式由夹具直接在内存卷布置：链接库实装目录用 lite-fs symlinkSync 指向项目外
// local-libs 目录（带自身 node_modules，对齐 npm install --no-save 本地链接的真实形态），
// package.json / package-lock.json / node_modules 正是被核对逻辑读取的对象，锁文件用真实
// npm lockfileVersion 3 packages 映射形状。
import assert from 'node:assert/strict';
import { test } from 'node:test';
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
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：装配 npm 命令边界——npm run lint 恒成功；npm test 的退出码与输出可配置，每次调用都记进
// 共享账本 calls（argv、cwd）供外部命令边界断言（发起与否、发起次数）。
function f_installNpm(calls, { testStatus = 0, testStdout = '' } = {}) {
  const state = { testStatus, testStdout };
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      if (argv[0] === 'run' && argv[1] === 'lint') return { status: 0, stdout: '', stderr: '' };
      if (argv[0] === 'test') return { status: state.testStatus, stdout: state.testStdout, stderr: '' };
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm run lint 与 npm test\n' };
    },
  });
  return state;
}

// 私有：装配独立项目（Git 世界 dev 基线 + 1 条已计划条目），并在项目根布置依赖一致性核对的
// 读取对象：package.json（dependencies=rootDeps）、package-lock.json（packages 映射：根条目 +
// lockEntries）、node_modules 实装（installed：普通目录实装；links：本地链接——实装目录是符号
// 链接，指向项目外 local-libs/<包名>，目标目录带自身 package.json 与自带 node_modules，对齐
// npm install --no-save 本地链接、依赖由链接目标提供的真实形态）。npm test 装配为退出码 0。
// 返回 Agent、Git 观测句柄、npm 账本与项目根路径。
function f_world(t, { rootDeps = {}, lockEntries = {}, installed = {}, links = {} } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-deps-link-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_LIBS = `${f_ROOT}-local-libs`; // 链接目标目录：项目外（对齐真实调试模式 ../<库名> 形态）
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); fs.rmSync(f_LIBS, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  const calls = [];
  f_installNpm(calls, { testStatus: 0, testStdout: '# tests 1\n# pass 1\n# fail 0\n' });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目用最小清单 + test 脚本，清单声明 rootDeps；合回后 ATB 发起的 npm test 边界由
  // npm 命令账本观测；不配 lint 脚本，收口验证不跑 lint，保持本单聚焦依赖核对边界。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' }, scripts: { test: 'node --test' }, dependencies: rootDeps }, null, 2)}\n`);
  // 锁文件用真实 npm lockfileVersion 3 形状：packages 映射含根条目与顶层安装条目
  fs.writeFileSync(`${f_ROOT}/package-lock.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', lockfileVersion: 3, packages: { '': { name: 'demo', version: '1.0.0', dependencies: rootDeps }, ...lockEntries } }, null, 2)}\n`);
  for (const [name, version] of Object.entries(installed)) {
    fs.mkdirSync(`${f_ROOT}/node_modules/${name}`, { recursive: true });
    fs.writeFileSync(`${f_ROOT}/node_modules/${name}/package.json`, `${JSON.stringify({ name, version }, null, 2)}\n`);
  }
  for (const [name, { version, deps = {} }] of Object.entries(links)) {
    const target = `${f_LIBS}/${name}`;
    fs.mkdirSync(target, { recursive: true });
    fs.writeFileSync(`${target}/package.json`, `${JSON.stringify({ name, version }, null, 2)}\n`);
    for (const [dep, depVersion] of Object.entries(deps)) {
      fs.mkdirSync(`${target}/node_modules/${dep}`, { recursive: true });
      fs.writeFileSync(`${target}/node_modules/${dep}/package.json`, `${JSON.stringify({ name: dep, version: depVersion }, null, 2)}\n`);
    }
    fs.mkdirSync(`${f_ROOT}/node_modules`, { recursive: true });
    fs.symlinkSync(target, `${f_ROOT}/node_modules/${name}`);
  }
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  const id = 'REQ-20261217-901';
  fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: '链接依赖核对条目', createdAt: '2026-12-17T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${id}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${id} 链接依赖核对条目\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'package-lock.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261217-025']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD, calls };
}

// 私有：模拟开发子代理完整上报——loop next、认领、在工作区写实现文件、report（报告由 CLI 生成）、receipt。
// 返回 { claim, receipt }：receipt 为解析后的回执 JSON（失败时 null）。
async function f_reportCycle(agent, owner) {
  const claimed = await agent.run(['loop', 'next', '--by', owner, '--json']);
  if (claimed.code !== 0) return { claim: null, receipt: null };
  const claim = JSON.parse(claimed.out.trim());
  if (!claim.itemId) return { claim: null, receipt: null };
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', owner, '--run', claim.runId]);
  if (claimedNow.code !== 0) return { claim, receipt: null };
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  // 在工作区写一个实现文件（与既有收口用例同口径）；报告由 atb report 在工作区条目目录生成，夹具不手写。
  fs.mkdirSync(path.join(worktree.path, 'src'), { recursive: true });
  fs.writeFileSync(path.join(worktree.path, 'src', `feat-${owner}.js`), `export const feat = '${owner}';\n`);
  const reportRun = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', owner, '--run', claim.runId]);
  if (reportRun.code !== 0) return { claim, receipt: null };
  const receiptRun = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  const receipt = receiptRun.code === 0 ? JSON.parse(receiptRun.out.trim()) : null;
  return { claim, receipt };
}

// 私有：断言消息里只放可打印净化后的命令输出尾部——CLI 输出可能含控制字节，原样内嵌断言消息
// 会卡住 node:test 的失败报告器，统一过 f_tail。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 300);
}

// 私有：npm test 的调用账本（外部命令边界观测面）。
function f_testCalls(calls) {
  return calls.filter((call) => call.argv[0] === 'test');
}

// 私有：dev 分支当前提交（合回成败的 Git 独立观测面）——loop mergeback 是批量形态、命令退出码
// 恒为 0，成败要看 dev 是否前进与 npm test 是否发起。
function f_devHead(git) {
  return git.i_run(['rev-parse', 'HEAD']).stdout.trim();
}

/**
 * 场景：SC-01 只经由本地链接库引入的传递依赖未装在项目根时，合回前的依赖核对放行。
 * 输入：【Git 世界】根直接依赖 demo-pkg（普通实装 1.2.0）与 link-lib（实装目录是符号链接，指向
 * 项目外 local-libs/link-lib，目标自带装好 x-pkg 的 node_modules）；锁文件声明 x-pkg@1.0.0 是
 * link-lib 的传递依赖，项目根 node_modules 里没有 x-pkg；npm test 装配为退出码 0；1 条待合回运行；
 * 【命令】loop mergeback。
 * 预期 1：合回成功（现状被依赖核对拦下——红灯）；预期 2：合回后照常自动发起一次 npm test，
 * 核对静默放行零打扰；预期 3：输出不点名 x-pkg、不出现依赖核对拒绝前缀。
 * 单号：BUG-20261217-025（EXPECT-01 / EXPECT-05）。
 */
test('SC-01 链接库的传递依赖未装在项目根时合回放行', async function testLinkTransitiveDepsNotRequired(t) {
  const { agent, git, calls } = f_world(t, {
    rootDeps: { 'demo-pkg': '1.2.0', 'link-lib': '2.0.0' },
    lockEntries: {
      'node_modules/demo-pkg': { version: '1.2.0' },
      'node_modules/link-lib': { version: '2.0.0', dependencies: { 'x-pkg': '1.0.0' } },
      'node_modules/x-pkg': { version: '1.0.0' },
    },
    installed: { 'demo-pkg': '1.2.0' },
    links: { 'link-lib': { version: '2.0.0', deps: { 'x-pkg': '1.0.0' } } },
  });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const devBefore = f_devHead(git);
  // 输入：x-pkg 只经链接库 link-lib 引入且未装在项目根时执行串行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：合回成功（dev 前进）——只经链接引入的传递依赖不得当作「未安装」拦下合回
  assert.notEqual(f_devHead(git), devBefore, `链接库的传递依赖未装在项目根时合回应前进 dev（现状被依赖核对拦下）：${f_tail(merge.err || merge.out)}`);
  // 预期 2：核对静默放行，合回后照常自动发起一次 npm test
  assert.equal(f_testCalls(calls).length, 1, `合回成功后应照常发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
  // 预期 3：输出不点名被跳过的包，也不出现依赖核对拒绝前缀
  const out = `${merge.out}\n${merge.err}`;
  assert.doesNotMatch(out, /x-pkg/, `输出不得点名只经链接引入的传递依赖 x-pkg：${f_tail(out)}`);
  assert.doesNotMatch(out, /依赖一致性核对未通过/, `输出不得出现依赖核对拒绝前缀：${f_tail(out)}`);
});

/**
 * 场景：SC-02 多级传递（链接库 → 中间包 → 深层包）整条链都未装在项目根时，合回放行。
 * 输入：【Git 世界】根直接依赖只有 link-lib（符号链接）；锁文件声明 link-lib 依赖 mid-pkg、
 * mid-pkg 依赖 deep-pkg，两个包在项目根 node_modules 里都不存在（由链接目标侧提供）；npm test
 * 装配为退出码 0；1 条待合回运行；【命令】loop mergeback。
 * 预期 1：合回成功（现状报 mid-pkg、deep-pkg 未安装拦下合回——红灯）；预期 2：输出不点名
 * mid-pkg 与 deep-pkg。
 * 单号：BUG-20261217-025（EXPECT-01 / EXPECT-05）。
 */
test('SC-02 链接库的多级传递依赖未装在项目根时合回放行', async function testMultiLevelTransitiveUnderLinkNotRequired(t) {
  const { agent, git, calls } = f_world(t, {
    rootDeps: { 'link-lib': '2.0.0' },
    lockEntries: {
      'node_modules/link-lib': { version: '2.0.0', dependencies: { 'mid-pkg': '1.0.0' } },
      'node_modules/mid-pkg': { version: '1.0.0', dependencies: { 'deep-pkg': '1.1.0' } },
      'node_modules/deep-pkg': { version: '1.1.0' },
    },
    installed: {},
    links: { 'link-lib': { version: '2.0.0', deps: { 'mid-pkg': '1.0.0', 'deep-pkg': '1.1.0' } } },
  });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const devBefore = f_devHead(git);
  // 输入：链接库下两级传递依赖（mid-pkg、deep-pkg）都不在项目根时执行串行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：合回成功（dev 前进）——链接不展开后整条传递链都不可达，不得拦下合回
  assert.notEqual(f_devHead(git), devBefore, `链接库的多级传递依赖未装在项目根时合回应前进 dev：${f_tail(merge.err || merge.out)}`);
  // 预期 2：输出不点名链条上任何被跳过的包
  const out = `${merge.out}\n${merge.err}`;
  assert.doesNotMatch(out, /mid-pkg/, `输出不得点名链接库直接依赖 mid-pkg：${f_tail(out)}`);
  assert.doesNotMatch(out, /deep-pkg/, `输出不得点名链接库二级依赖 deep-pkg：${f_tail(out)}`);
  assert.equal(f_testCalls(calls).length, 1, `合回成功后应照常发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
});

/**
 * 场景：SC-03 只经链接库 peerDependencies 声明、项目根未安装的包，不再当作未安装拦下合回。
 * 输入：【Git 世界】根直接依赖只有 link-lib（符号链接）；锁文件声明 link-lib 的
 * peerDependencies 里有 peer-pkg@1.0.0（npm 提升安装条目），项目根 node_modules 里没有
 * peer-pkg；npm test 装配为退出码 0；1 条待合回运行；【命令】loop mergeback。
 * 预期 1：合回成功（现状报 peer-pkg 未安装拦下合回——红灯）；预期 2：输出不点名 peer-pkg。
 * 单号：BUG-20261217-025（EXPECT-01 / EXPECT-05）。
 */
test('SC-03 只经链接库 peerDependencies 引入的包未装时合回放行', async function testPeerDepDeclaredOnlyByLinkSkipped(t) {
  const { agent, git, calls } = f_world(t, {
    rootDeps: { 'link-lib': '2.0.0' },
    lockEntries: {
      'node_modules/link-lib': { version: '2.0.0', peerDependencies: { 'peer-pkg': '1.0.0' } },
      'node_modules/peer-pkg': { version: '1.0.0' },
    },
    installed: {},
    links: { 'link-lib': { version: '2.0.0', deps: {} } },
  });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const devBefore = f_devHead(git);
  // 输入：peer-pkg 只经链接库的 peerDependencies 声明且未装在项目根时执行串行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：合回成功（dev 前进）——peerDependencies 声明的依赖同样只经链接引入，不得拦下合回
  assert.notEqual(f_devHead(git), devBefore, `只经链接 peerDependencies 引入的包未装时合回应前进 dev：${f_tail(merge.err || merge.out)}`);
  // 预期 2：输出不点名 peer-pkg
  const out = `${merge.out}\n${merge.err}`;
  assert.doesNotMatch(out, /peer-pkg/, `输出不得点名只经链接 peerDependencies 引入的 peer-pkg：${f_tail(out)}`);
  assert.equal(f_testCalls(calls).length, 1, `合回成功后应照常发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
});

/**
 * 场景：SC-04 链接库 optionalDependencies 依赖的可选包及其普通依赖都未装在项目根时，合回放行。
 * 输入：【Git 世界】根直接依赖只有 link-lib（符号链接）；锁文件声明 link-lib 的
 * optionalDependencies 里有 opt-pkg@1.0.0（条目 optional: true）、opt-pkg 普通依赖
 * opt-child-pkg@1.0.0，两个包在项目根 node_modules 里都不存在；npm test 装配为退出码 0；
 * 1 条待合回运行；【命令】loop mergeback。
 * 预期 1：合回成功（现状 opt-pkg 因 optional 跳过、但其普通依赖 opt-child-pkg 被报未安装
 * 拦下合回——红灯）；预期 2：输出不点名 opt-pkg 与 opt-child-pkg。
 * 单号：BUG-20261217-025（EXPECT-01 / EXPECT-05）。
 */
test('SC-04 链接库可选依赖及其依赖未装在项目根时合回放行', async function testOptionalTransitiveUnderLinkSkipped(t) {
  const { agent, git, calls } = f_world(t, {
    rootDeps: { 'link-lib': '2.0.0' },
    lockEntries: {
      'node_modules/link-lib': { version: '2.0.0', optionalDependencies: { 'opt-pkg': '1.0.0' } },
      'node_modules/opt-pkg': { version: '1.0.0', optional: true, dependencies: { 'opt-child-pkg': '1.0.0' } },
      'node_modules/opt-child-pkg': { version: '1.0.0' },
    },
    installed: {},
    links: { 'link-lib': { version: '2.0.0', deps: { 'opt-pkg': '1.0.0', 'opt-child-pkg': '1.0.0' } } },
  });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const devBefore = f_devHead(git);
  // 输入：可选依赖 opt-pkg 及其普通依赖 opt-child-pkg 都只经链接引入且未装时执行串行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：合回成功（dev 前进）——链接不展开后可选包与它的依赖都不可达，不得拦下合回
  assert.notEqual(f_devHead(git), devBefore, `链接库可选依赖及其依赖未装在项目根时合回应前进 dev：${f_tail(merge.err || merge.out)}`);
  // 预期 2：输出不点名可选包与其依赖
  const out = `${merge.out}\n${merge.err}`;
  assert.doesNotMatch(out, /opt-pkg/, `输出不得点名可选依赖 opt-pkg：${f_tail(out)}`);
  assert.doesNotMatch(out, /opt-child-pkg/, `输出不得点名可选包的依赖 opt-child-pkg：${f_tail(out)}`);
  assert.equal(f_testCalls(calls).length, 1, `合回成功后应照常发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
});

/**
 * 场景：SC-05 混合场景下拒绝提示只点名真实不一致的包，不出现被跳过的包。
 * 输入：【Git 世界】根直接依赖 demo-pkg（普通实装 1.2.0）与 link-lib（符号链接）；锁文件声明
 * demo-pkg 依赖 miss-pkg@1.5.0、link-lib 依赖 x-pkg@1.0.0；miss-pkg 在项目根确实未安装（真实
 * 不一致），x-pkg 只经链接引入未安装（应跳过）；npm test 装配为退出码 0；1 条待合回运行；
 * 【命令】loop mergeback。
 * 预期 1：合回仍被拦（miss-pkg 真实缺失必须拦，不放宽）；预期 2：npm test 零发起；预期 3：
 * 提示点名 miss-pkg 与修复命令；预期 4：提示不出现被跳过的 x-pkg（现状提示同时点名——红灯）。
 * 单号：BUG-20261217-025（EXPECT-02 / EXPECT-05）。
 */
test('SC-05 拒绝提示只点名真实不一致的包不出现被跳过的包', async function testRejectionMessageOmitsSkippedPackages(t) {
  const { agent, git, calls } = f_world(t, {
    rootDeps: { 'demo-pkg': '1.2.0', 'link-lib': '2.0.0' },
    lockEntries: {
      'node_modules/demo-pkg': { version: '1.2.0', dependencies: { 'miss-pkg': '1.5.0' } },
      'node_modules/link-lib': { version: '2.0.0', dependencies: { 'x-pkg': '1.0.0' } },
      'node_modules/miss-pkg': { version: '1.5.0' },
      'node_modules/x-pkg': { version: '1.0.0' },
    },
    installed: { 'demo-pkg': '1.2.0' },
    links: { 'link-lib': { version: '2.0.0', deps: { 'x-pkg': '1.0.0' } } },
  });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const devBefore = f_devHead(git);
  // 输入：miss-pkg（非链接依赖、未装）与 x-pkg（只经链接、未装）同时存在时执行串行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  const out = `${merge.out}\n${merge.err}`;
  // 预期 1：真实缺失的 miss-pkg 仍要拦下合回（dev 不前进），不因链接跳过而放宽
  assert.equal(f_devHead(git), devBefore, `真实缺失的传递依赖未装时合回不得前进 dev：${f_tail(out)}`);
  // 预期 2：不得带着缺依赖的环境发起 npm test
  assert.equal(f_testCalls(calls).length, 0, `依赖不一致时不得发起 npm test：${JSON.stringify(f_testCalls(calls))}`);
  // 预期 3：提示点名真实缺失的包与修复命令
  assert.match(out, /miss-pkg/, `提示应点名真实缺失的 miss-pkg：${f_tail(out)}`);
  assert.match(out, /npm (install|ci)/, `提示应给出修复命令 npm install / npm ci：${f_tail(out)}`);
  // 预期 4：提示不得出现被跳过的 x-pkg
  assert.doesNotMatch(out, /x-pkg/, `提示不得出现只经链接引入、被跳过的 x-pkg：${f_tail(out)}`);
});

/**
 * 场景：护栏（EXPECT-02，实现前后行为一致，不登记红灯）——只经链接引入的传递依赖若同时被
 * 非链接的直接依赖引用，未安装时仍要拦下合回。
 * 输入：【Git 世界】x-pkg 同时被 link-lib（符号链接）与 demo-pkg（普通实装）声明依赖，项目根
 * node_modules 里没有 x-pkg；npm test 装配为退出码 0；1 条待合回运行；【命令】loop mergeback。
 * 预期 1：合回被拦；预期 2：npm test 零发起；预期 3：提示点名 x-pkg 与修复命令。
 * 单号：BUG-20261217-025（EXPECT-02）。
 */
test('护栏：共享传递依赖未安装时仍拦下合回', async function testSharedTransitiveStillChecked(t) {
  const { agent, git, calls } = f_world(t, {
    rootDeps: { 'demo-pkg': '1.2.0', 'link-lib': '2.0.0' },
    lockEntries: {
      'node_modules/demo-pkg': { version: '1.2.0', dependencies: { 'x-pkg': '1.0.0' } },
      'node_modules/link-lib': { version: '2.0.0', dependencies: { 'x-pkg': '1.0.0' } },
      'node_modules/x-pkg': { version: '1.0.0' },
    },
    installed: { 'demo-pkg': '1.2.0' },
    links: { 'link-lib': { version: '2.0.0', deps: { 'x-pkg': '1.0.0' } } },
  });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const devBefore = f_devHead(git);
  // 输入：x-pkg 同时被非链接的 demo-pkg 依赖且未装时执行串行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  const out = `${merge.out}\n${merge.err}`;
  // 预期 1：合回被拦（dev 不前进）——可达的传递依赖不放宽
  assert.equal(f_devHead(git), devBefore, `被非链接包依赖的 x-pkg 未装时合回不得前进 dev：${f_tail(out)}`);
  // 预期 2：npm test 零发起
  assert.equal(f_testCalls(calls).length, 0, `依赖不一致时不得发起 npm test：${JSON.stringify(f_testCalls(calls))}`);
  // 预期 3：提示点名 x-pkg 与修复命令
  assert.match(out, /x-pkg/, `提示应点名缺失的 x-pkg：${f_tail(out)}`);
  assert.match(out, /npm (install|ci)/, `提示应给出修复命令 npm install / npm ci：${f_tail(out)}`);
});

/**
 * 场景：护栏（EXPECT-02，实现前后行为一致，不登记红灯）——共享传递依赖已安装但版本与锁文件
 * 声明不符时，仍按版本不一致拦下合回。
 * 输入：【Git 世界】x-pkg 同时被 link-lib（符号链接）与 demo-pkg（普通实装）依赖，项目根实装
 * x-pkg@0.9.0 与锁文件声明 1.0.0 不符；npm test 装配为退出码 0；1 条待合回运行；
 * 【命令】loop mergeback。
 * 预期 1：合回被拦；预期 2：提示点名 x-pkg 的实际版本 0.9.0 与声明版本 1.0.0。
 * 单号：BUG-20261217-025（EXPECT-02）。
 */
test('护栏：共享传递依赖版本不符时仍报版本不一致', async function testSharedTransitiveVersionMismatchStillChecked(t) {
  const { agent, git, calls } = f_world(t, {
    rootDeps: { 'demo-pkg': '1.2.0', 'link-lib': '2.0.0' },
    lockEntries: {
      'node_modules/demo-pkg': { version: '1.2.0', dependencies: { 'x-pkg': '1.0.0' } },
      'node_modules/link-lib': { version: '2.0.0', dependencies: { 'x-pkg': '1.0.0' } },
      'node_modules/x-pkg': { version: '1.0.0' },
    },
    installed: { 'demo-pkg': '1.2.0', 'x-pkg': '0.9.0' },
    links: { 'link-lib': { version: '2.0.0', deps: { 'x-pkg': '1.0.0' } } },
  });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const devBefore = f_devHead(git);
  // 输入：x-pkg 实装 0.9.0 与声明 1.0.0 不符时执行串行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  const out = `${merge.out}\n${merge.err}`;
  // 预期 1：合回被拦（dev 不前进）——可达的传递依赖照常核对版本
  assert.equal(f_devHead(git), devBefore, `共享传递依赖版本不符时合回不得前进 dev：${f_tail(out)}`);
  // 预期 2：提示点名 x-pkg 的实际与声明版本，npm test 零发起
  assert.match(out, /x-pkg/, `提示应点名版本不符的 x-pkg：${f_tail(out)}`);
  assert.match(out, /0\.9\.0/, `提示应含实际安装版本 0.9.0：${f_tail(out)}`);
  assert.match(out, /1\.0\.0/, `提示应含锁文件声明版本 1.0.0：${f_tail(out)}`);
  assert.equal(f_testCalls(calls).length, 0, `依赖不一致时不得发起 npm test：${JSON.stringify(f_testCalls(calls))}`);
});

/**
 * 场景：护栏（EXPECT-04，现状已成立，不登记红灯）——链接库本身版本随链接目标走，即使与锁文件
 * 声明不同也不核对、不拦合回。
 * 输入：【Git 世界】根直接依赖只有 link-lib（符号链接），链接目标 package.json 版本 9.9.9 与
 * 锁文件声明 2.0.0 不同；npm test 装配为退出码 0；1 条待合回运行；【命令】loop mergeback。
 * 预期 1：合回成功；预期 2：合回后照常发起一次 npm test，输出无依赖核对拒绝前缀。
 * 单号：BUG-20261217-025（EXPECT-04）。
 */
test('护栏：链接库本身与锁文件声明不同也不核对', async function testLinkedLibItselfNotChecked(t) {
  const { agent, git, calls } = f_world(t, {
    rootDeps: { 'link-lib': '2.0.0' },
    lockEntries: {
      'node_modules/link-lib': { version: '2.0.0' },
    },
    installed: {},
    links: { 'link-lib': { version: '9.9.9', deps: {} } },
  });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const devBefore = f_devHead(git);
  // 输入：链接目标版本 9.9.9 与锁文件声明 2.0.0 不同时执行串行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  const out = `${merge.out}\n${merge.err}`;
  // 预期 1：合回成功（dev 前进）——链接包本身按原口径跳过
  assert.notEqual(f_devHead(git), devBefore, `链接库本身不核对时合回应前进 dev：${f_tail(merge.err || merge.out)}`);
  // 预期 2：核对静默放行，照常发起一次 npm test
  assert.equal(f_testCalls(calls).length, 1, `合回成功后应照常发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
  assert.doesNotMatch(out, /依赖一致性核对未通过/, `输出不得出现依赖核对拒绝前缀：${f_tail(out)}`);
});

/**
 * 场景：护栏（EXPECT-03，现状已成立，不登记红灯）——没有任何本地链接、全部依赖一致时，合回
 * 放行且发起全量测试，核对零打扰。
 * 输入：【Git 世界】根直接依赖 demo-pkg、link-lib、x-pkg 全部普通实装且与锁文件声明一致（无
 * 任何符号链接）；npm test 装配为退出码 0；1 条待合回运行；【命令】loop mergeback。
 * 预期 1：合回成功；预期 2：合回后照常发起一次 npm test。
 * 单号：BUG-20261217-025（EXPECT-03）。
 */
test('护栏：无链接且依赖一致时合回放行发起全量测试', async function testNoLinkAllConsistentPasses(t) {
  const { agent, git, calls } = f_world(t, {
    rootDeps: { 'demo-pkg': '1.2.0', 'link-lib': '2.0.0', 'x-pkg': '1.0.0' },
    lockEntries: {
      'node_modules/demo-pkg': { version: '1.2.0' },
      'node_modules/link-lib': { version: '2.0.0' },
      'node_modules/x-pkg': { version: '1.0.0' },
    },
    installed: { 'demo-pkg': '1.2.0', 'link-lib': '2.0.0', 'x-pkg': '1.0.0' },
    links: {},
  });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  const devBefore = f_devHead(git);
  // 输入：无任何链接、依赖全部一致时执行串行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：合回成功（dev 前进）——一致放行零打扰
  assert.notEqual(f_devHead(git), devBefore, `无链接且依赖一致时合回应前进 dev：${f_tail(merge.err || merge.out)}`);
  // 预期 2：合回后照常发起一次 npm test
  assert.equal(f_testCalls(calls).length, 1, `合回成功后应照常发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
});
