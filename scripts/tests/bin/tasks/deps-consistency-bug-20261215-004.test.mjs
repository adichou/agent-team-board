// 覆盖面：已安装依赖与锁文件声明不一致时，ATB 在动手前核对并拦下（BUG-20261215-004）——
// 依赖一致时合回后自动发起全量测试照常（SC-01 装配段，一致性放行零打扰）；实装版本被改旧后
// `loop fulltest --rerun` 复测不再发起测试并点名包、实际版本、声明版本与修复命令（SC-01）；
// 实装版本不一致时串行合回不合回、测试零发起、报错点名四要素（SC-02）；声明了依赖但 node_modules
// 目录缺失时提示先安装而不是放行报找不到模块（SC-03）。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实认领 / 上报 / 合回 / 复测入口；
// 环境边界走 litenvi-node 门面（lite-fs 内存卷 + lite-child_process + lite-cmd-git 真 Git），
// npm 边界装配可配置的 npm test 结果，命令账本（次数 / 参数 / 工作目录）作外部命令观测面；
// 依赖漂移由夹具直接写内存卷 node_modules/<包>/package.json 与 package-lock.json 制造——两个文件
// 正是核对逻辑的读取对象，形状与真实 npm 锁文件（lockfileVersion 3 packages 映射）一致。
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

// 私有：装配独立项目（Git 世界 dev 基线 + N 条已计划条目），并在项目根布置依赖一致性核对的三份
// 读取对象：package.json（dependencies.demo-pkg=1.2.0）、package-lock.json（packages 映射声明
// node_modules/demo-pkg@1.2.0）、node_modules/demo-pkg/package.json（实装版本 installedVersion）。
// installedVersion 与声明不同即制造「实装漂移」；传 null 表示目录缺失（未安装）。npm 未传时不注册
// 用户级 npm。返回 Agent、Git 观测句柄、npm 账本与项目根路径。
function f_world(t, { items = 1, npm = null, installedVersion = '1.2.0' } = {}) {
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-deps-consistency-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => { fs.rmSync(f_ROOT, { recursive: true, force: true }); });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  t.after(() => { mgr.command('git').t_onRun(null); mgr.command('node').t_onRun(null); child.t_unmock(); liteProcess.t_unmock(); fs.t_unmock(); });
  const calls = [];
  const npmState = npm ? f_installNpm(calls, npm) : null;
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目用最小清单 + test 脚本，清单声明 demo-pkg@1.2.0；合回后 ATB 发起的 npm test 边界由
  // npm 命令账本观测；不配 lint 脚本，收口验证不跑 lint，保持本单聚焦依赖核对边界。
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' }, scripts: { test: 'node --test' }, dependencies: { 'demo-pkg': '1.2.0' } }, null, 2)}\n`);
  // 锁文件用真实 npm lockfileVersion 3 形状：packages 映射含根条目与顶层安装条目，声明版本 1.2.0
  fs.writeFileSync(`${f_ROOT}/package-lock.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', lockfileVersion: 3, packages: { '': { name: 'demo', version: '1.0.0', dependencies: { 'demo-pkg': '1.2.0' } }, 'node_modules/demo-pkg': { version: '1.2.0' } } }, null, 2)}\n`);
  if (installedVersion !== null) {
    fs.mkdirSync(`${f_ROOT}/node_modules/demo-pkg`, { recursive: true });
    fs.writeFileSync(`${f_ROOT}/node_modules/demo-pkg/package.json`, `${JSON.stringify({ name: 'demo-pkg', version: installedVersion }, null, 2)}\n`);
  }
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  for (let i = 1; i <= items; i++) {
    const id = `REQ-20261215-20${i}`;
    fs.writeFileSync(`${f_BOARD}/runtime/status/${id}.json`, JSON.stringify({ id, type: 'requirement', status: 'planned', title: `依赖核对条目 ${i}`, createdAt: `2026-12-15T00:0${i}:00Z`, history: [] }));
    const doc = `${f_BOARD}/data/requirements/${id}`;
    fs.mkdirSync(doc, { recursive: true });
    fs.writeFileSync(`${doc}/README.md`, `# ${id} 依赖核对条目 ${i}\n`);
    fs.writeFileSync(`${doc}/design.md`, `# 设计 ${id}\n`);
  }
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'package-lock.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261215-004']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), git, f_ROOT, f_BOARD, calls, npmState };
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

/**
 * 场景：SC-01 实装依赖版本与锁文件声明不一致时，显式复测入口不再发起测试并点名四要素；一致时照常发起。
 * 输入：【Git 世界】依赖一致（实装 1.2.0 = 锁文件声明 1.2.0）+ 1 条待合回运行 + npm test 装配为退出码 0；
 * 【命令】loop mergeback（合回成功、自动发起一次全量测试）→ 把 node_modules/demo-pkg 实装版本改写为
 * 0.9.0 模拟漂移 → loop fulltest --rerun。
 * 预期 1：一致时基线成立——合回成功且 npm test 恰好发起一次（一致性放行零打扰）；
 * 预期 2：漂移后 --rerun 不再发起 npm test（账本保持 1 次）；预期 3：提示点名包名 demo-pkg、
 * 实际安装版本 0.9.0、锁文件声明版本 1.2.0 与修复命令 npm install / npm ci。
 * 单号：BUG-20261215-004（EXPECT-01 / EXPECT-04）。
 */
test('SC-01 实装版本漂移后复测入口拦下并点名四要素', async function testRerunBlockedByDependencyMismatch(t) {
  const { agent, f_ROOT, calls } = f_world(t, { npm: { testStatus: 0, testStdout: '# tests 1\n# pass 1\n# fail 0\n' } });
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：依赖一致时合回（基线：核对放行、照常发起测试）
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `依赖一致时合回应成功：${f_tail(merge.err || merge.out)}`);
  assert.equal(f_testCalls(calls).length, 1, `依赖一致时合回后应照常发起一次 npm test：${JSON.stringify(f_testCalls(calls))}`);
  // 输入：把实装版本改旧，制造「装的不是声明的」漂移（直接改核对读取的实装清单）
  fs.writeFileSync(path.join(f_ROOT, 'node_modules', 'demo-pkg', 'package.json'), `${JSON.stringify({ name: 'demo-pkg', version: '0.9.0' }, null, 2)}\n`);
  const rerun = await agent.run(['loop', 'fulltest', '--rerun', '--json']);
  // 预期 2：漂移后复测入口不得再发起测试
  assert.equal(f_testCalls(calls).length, 1, `实装版本不一致时 --rerun 不得发起 npm test（应保持 1 次）：${JSON.stringify(f_testCalls(calls))}`);
  // 预期 3：提示点名四要素——包名、实际版本、声明版本、修复命令
  const out = `${rerun.out}\n${rerun.err}`;
  assert.match(out, /demo-pkg/, `提示应点名不一致的包名：${f_tail(out)}`);
  assert.match(out, /0\.9\.0/, `提示应含实际安装版本 0.9.0：${f_tail(out)}`);
  assert.match(out, /1\.2\.0/, `提示应含锁文件声明版本 1.2.0：${f_tail(out)}`);
  assert.match(out, /npm (install|ci)/, `提示应给出修复命令 npm install / npm ci：${f_tail(out)}`);
});

/**
 * 场景：SC-02 实装依赖版本不一致时串行合回被拦下：不合回、测试零发起、报错点名四要素。
 * 输入：【Git 世界】实装 1.1.0 与锁文件声明 1.2.0 不一致 + 1 条待合回运行 + npm test 装配为退出码 0；
 * 【命令】loop mergeback。
 * 预期 1：合回不执行——dev 分支无新提交；预期 2：npm test 零发起；预期 3：提示点名包名 demo-pkg、
 * 实际安装版本 1.1.0、锁文件声明版本 1.2.0 与修复命令。
 * 单号：BUG-20261215-004（EXPECT-02）。
 */
test('SC-02 实装版本不一致时串行合回被拦下并点名四要素', async function testMergebackBlockedByDependencyMismatch(t) {
  const { agent, git, calls } = f_world(t, { npm: { testStatus: 0, testStdout: '# tests 1\n# pass 1\n# fail 0\n' }, installedVersion: '1.1.0' });
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：实装版本不一致时执行串行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：合回不执行——dev 无新提交（Git 独立观测）
  const devAfter = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  assert.equal(devAfter, devBefore, `依赖不一致时合回不得改写 dev（期望保持 ${devBefore.slice(0, 8)}，实际 ${devAfter.slice(0, 8)}）`);
  // 预期 2：npm test 零发起（外部命令账本）
  assert.equal(f_testCalls(calls).length, 0, `依赖不一致时不得发起 npm test：${JSON.stringify(f_testCalls(calls))}`);
  // 预期 3：提示点名四要素
  const out = `${merge.out}\n${merge.err}`;
  assert.match(out, /demo-pkg/, `提示应点名不一致的包名：${f_tail(out)}`);
  assert.match(out, /1\.1\.0/, `提示应含实际安装版本 1.1.0：${f_tail(out)}`);
  assert.match(out, /1\.2\.0/, `提示应含锁文件声明版本 1.2.0：${f_tail(out)}`);
  assert.match(out, /npm (install|ci)/, `提示应给出修复命令 npm install / npm ci：${f_tail(out)}`);
});

/**
 * 场景：SC-03 声明了依赖但 node_modules 目录缺失时，动手前提示先安装而不是放行。
 * 输入：【Git 世界】清单与锁文件声明 demo-pkg@1.2.0、node_modules 里没有该包目录 + 1 条待合回运行；
 * 【命令】loop mergeback。
 * 预期 1：合回不执行——dev 分支无新提交；预期 2：npm test 零发起；预期 3：提示点名未安装的包名
 * demo-pkg 并给出安装命令 npm install / npm ci。
 * 单号：BUG-20261215-004（EXPECT-03）。
 */
test('SC-03 依赖目录缺失时提示先安装并拦下合回', async function testMissingDependencyPromptsInstall(t) {
  const { agent, git, calls } = f_world(t, { npm: { testStatus: 0, testStdout: '# tests 1\n# pass 1\n# fail 0\n' }, installedVersion: null });
  const devBefore = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  const { claim } = await f_reportCycle(agent, 'w1');
  assert.ok(claim, '装配：上报周期应成功');
  // 输入：依赖目录缺失时执行串行合回
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1：合回不执行——dev 无新提交（Git 独立观测）
  const devAfter = git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  assert.equal(devAfter, devBefore, `依赖未安装时合回不得改写 dev（期望保持 ${devBefore.slice(0, 8)}，实际 ${devAfter.slice(0, 8)}）`);
  // 预期 2：npm test 零发起，不带着缺依赖的环境跑测试
  assert.equal(f_testCalls(calls).length, 0, `依赖未安装时不得发起 npm test：${JSON.stringify(f_testCalls(calls))}`);
  // 预期 3：提示点名未安装的包并给出安装命令
  const out = `${merge.out}\n${merge.err}`;
  assert.match(out, /demo-pkg/, `提示应点名未安装的包名：${f_tail(out)}`);
  assert.match(out, /npm (install|ci)/, `提示应给出安装命令 npm install / npm ci：${f_tail(out)}`);
});
