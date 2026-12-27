// 覆盖面：BUG-20261218-005 合回后复验的依赖安装把本地调试链接换回 npm 版本且无任何恢复——
// 期望行为：依赖安装前先记录处于调试模式的库（磁盘链接形态为准），安装成功后经 dep-debug.mjs
// 统一应用通道自动恢复（单条 npm install --no-save 全部开发目录 + 回读校验），恢复完成后再跑
// 合回后复验；恢复失败时清理待处理留痕并点名库，复验不在 npm 版本上继续；同步（CLI loop
// mergeback → spawnSync）与异步（看板确认并继续 → spawn）两条执行面分别覆盖。
// 业务真实执行：atb CLI / 看板服务经 mock agent 与真实 serve 在内存 Git 世界跑真实认领 / 改清单 /
// 上报 / 合回；npm 在命令边界按真实 npm 行为落效果（每条 install 都按清单重整 node_modules——只有
// 本条 --no-save 参数里的库是链接，其余一律 npm 版本；2026-12-17 临时目录实测口径，同
// BUG-20261217-022 用例装配）；链接态从内存卷独立观测，恢复命令与执行顺序从工具调用账本独立观测。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { i_gitFace, i_seedGitRepository } from '../../lib/atb-git-proxy.mjs';
import { i_ensureServer } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_sourceExcludeRoots } from '../../lib/installed-atb.mjs';

// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node 供 CLI/agent 的虚拟子进程、
// npm 供 i_installedAtbEnv 的 npm install -g 内存安装、git 供夹具仓库与工作区/合回的内存 Git。
t_installNodeCommands();
t_installOs();
t_installGit();

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_CASE_REL = 'tests/sample.test.mjs';
const f_CASE_NAME = '验证探针';
const f_METHOD = 'testDepDebugRestoreProbe';
const f_SYNC_ITEM = 'REQ-20261218-401';
const f_ASYNC_ITEM = 'REQ-20261218-402';
const f_ASYNC_OWNER = 'depdebug';
const f_EPOCH = Date.parse('2026-12-01T10:00:00.000Z');

// 私有：按真实 npm 行为模拟一次 install 的 node_modules 落效——每条命令执行后，只有「本条
// --no-save 参数里出现的库」是链接，其余库一律换成 npm 版本的普通目录（BUG-20261217-022 实测口径）。
function f_emulateNpmInstall(world, libs, wanted) {
  fs.mkdirSync(`${world.f_ROOT}/node_modules`, { recursive: true });
  for (const name of libs) {
    const p = `${world.f_ROOT}/node_modules/${name}`;
    fs.rmSync(p, { recursive: true, force: true });
    if (wanted.includes(name)) fs.symlinkSync(`${world.f_LIBS_DIR}/${name}`, p, 'dir');
    else {
      fs.mkdirSync(p, { recursive: true });
      fs.writeFileSync(`${p}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
    }
  }
}

// 私有：npm / node 命令钩子——npm 的 install 形态按真实 npm 行为落效果并记入账本（无参数 install
// 全部换回 npm 版本；--no-save 只链本条参数里的库）；lint / test 类调用返回通过（异步面 lint 首轮
// 可切换失败让上报收口真实挂起确认）；其余 npm 形态（如 atb 安装的 npm install -g）返回 undefined
// 回落内置命令集。node 带 --test 的验证调用返回「用例名通过」TAP，CLI 本体与守卫钩子的 node 调用
// 回落内置真实执行。两类调用本体（argv / cwd）按发生顺序记入同一账本 world.toolCalls。
function f_installToolStubs(t, world, { libs, lintState = null } = {}) {
  mgr.command('npm').t_onRun((call) => {
    world.toolCalls.push({ cmd: 'npm', argv: [...call.argv], cwd: call.options && call.options.cwd });
    const argv = call.argv;
    if (lintState && argv[0] === 'run' && argv[1] === 'lint') {
      return lintState.lintFails
        ? { status: 1, stdout: '', stderr: '首轮装配：示例 lint 失败（BUG-20261218-005）\n' }
        : { status: 0, stdout: '', stderr: '' };
    }
    if (argv[0] === 'install' && argv.length === 1) {
      f_emulateNpmInstall(world, libs, []);
      return { status: 0, stdout: 'up to date\n', stderr: '' };
    }
    if (argv[0] === 'install' && argv.includes('--no-save')) {
      const wanted = argv.slice(1).filter((a) => a !== '--no-save' && !a.startsWith('-')).map((a) => path.basename(a));
      f_emulateNpmInstall(world, libs, wanted);
      return { status: 0, stdout: 'added packages\n', stderr: '' };
    }
    if (argv.includes('run') || argv.includes('test')) return { status: 0, stdout: '', stderr: '' };
    return undefined; // 其余形态（如 mock agent 安装的 npm install -g）回落内置命令集
  });
  mgr.command('node').t_onRun((call) => {
    world.toolCalls.push({ cmd: 'node', argv: [...call.argv], cwd: call.options && call.options.cwd });
    if (!call.argv.includes('--test')) return undefined;
    return { status: 0, stdout: `TAP version 13\nok 1 - ${world.caseName}\n1..1\n# tests 1\n# pass 1\n# fail 0\n`, stderr: '' };
  });
  t.after(() => { mgr.command('npm').t_onRun(null); mgr.command('node').t_onRun(null); });
}

// 私有：装配同步面独立项目（内存 Git 世界 dev 基线 + 1 条已计划条目 + lint 脚本 + 依赖声明 +
// 父目录开发目录 + node_modules 调试链接 + 任务设置）并返回世界句柄。dropDevDir 用于恢复失败
// 场景：删除开发目录让链接变残链（lstat 仍识别为链接、devDir 识别为空，对应统一通道点名失败）。
function f_syncWorld(t, { libs, dropDevDir = false } = {}) {
  fs.t_unmock(); // 先交还上一卷再建新卷（未 mock 时为安全空操作）——lite-fs 未覆盖 mkdtempSync
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-mergeback-depdebug-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_LIBS_DIR = `${f_ROOT}-libs`;
  t.after(() => {
    fs.rmSync(f_ROOT, { recursive: true, force: true });
    fs.rmSync(f_LIBS_DIR, { recursive: true, force: true });
    fs.rmSync(`${f_ROOT}-worktrees`, { recursive: true, force: true });
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    mgr.command('npm').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
  });
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const world = { f_ROOT, f_BOARD, f_LIBS_DIR, toolCalls: [], caseName: f_CASE_NAME };
  f_installToolStubs(t, world, { libs });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目清单：依赖声明两个调试库 + lint 脚本（合回前验证 / 合回后复验同一组装点）
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({
    name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' },
    scripts: { lint: 'node lint.js', test: 'node --test' },
    dependencies: Object.fromEntries(libs.map((n) => [n, '1.0.0'])),
  }, null, 2)}\n`);
  // 锁文件基线（REQ-20261218-005 修订）：SC-01 / SC-02 的依赖安装触发源改为锁文件单独改动——
  // REQ-20261224-004 起 package.json 改动在合回前转人工确认，CLI（loop mergeback）通道没有确认
  // 入口、原「bump package.json 版本号」的条目合不回；锁文件不触发内置确认（SPEC-04），改动锁
  // 文件同样经 i_dependenciesChanged 触发合回后依赖安装，恢复场景回归保持可达。
  fs.writeFileSync(`${f_ROOT}/package-lock.json`, `${JSON.stringify({
    name: 'demo', version: '1.0.0', lockfileVersion: 3, packages: { '': { name: 'demo', version: '1.0.0' } },
  }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_SYNC_ITEM}.json`, JSON.stringify({ id: f_SYNC_ITEM, type: 'requirement', status: 'planned', title: '依赖恢复条目', createdAt: '2026-12-18T00:01:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_SYNC_ITEM}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_SYNC_ITEM} 依赖恢复条目\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_SYNC_ITEM}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'package-lock.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261218-005']);
  // 依赖调试夹具：父目录开发目录 + node_modules 本地调试链接 + 任务设置父目录配置
  for (const name of libs) {
    fs.mkdirSync(`${f_LIBS_DIR}/${name}`, { recursive: true });
    fs.writeFileSync(`${f_LIBS_DIR}/${name}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
  }
  fs.mkdirSync(`${f_ROOT}/node_modules`, { recursive: true });
  for (const name of libs) fs.symlinkSync(`${f_LIBS_DIR}/${name}`, `${f_ROOT}/node_modules/${name}`, 'dir');
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ depDebug: { parentDir: f_LIBS_DIR, deps: {} } }));
  if (dropDevDir) fs.rmSync(`${f_LIBS_DIR}/${libs[0]}`, { recursive: true, force: true });
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  return { agent, git, world };
}

// 私有：在工作区写登记用例（条目用例文档的 code-ref-js 引用块 + 可执行样例测试文件）。
function f_registerCase(worktree, itemId) {
  const ref = JSON.stringify({ path: f_CASE_REL, method: f_METHOD });
  fs.mkdirSync(path.join(worktree, 'agent-team-board', 'data', 'requirements', itemId), { recursive: true });
  fs.writeFileSync(path.join(worktree, 'agent-team-board', 'data', 'requirements', itemId, 'test-cases.md'),
    '# 测试用例\n\n```code-ref-js\n' + ref + '\n```\n');
  fs.mkdirSync(path.dirname(path.join(worktree, f_CASE_REL)), { recursive: true });
  fs.writeFileSync(path.join(worktree, f_CASE_REL), `import { test } from 'node:test';\ntest('${f_CASE_NAME}', function ${f_METHOD}() {});\n`);
}

// 私有：从工具账本取「项目根的无参数 npm install」（合回后复验的依赖安装调用形态）。
function f_bareInstalls(world) {
  return world.toolCalls.filter((c) => c.cmd === 'npm' && c.argv.length === 1 && c.argv[0] === 'install' && c.cwd === world.f_ROOT);
}

// 私有：从工具账本取「项目根的 npm install --no-save <开发目录…>」（统一应用通道的恢复调用形态）。
function f_restoreCalls(world) {
  return world.toolCalls.filter((c) => c.cmd === 'npm' && c.argv[0] === 'install' && c.argv.includes('--no-save') && c.cwd === world.f_ROOT);
}

// 私有：从工具账本取「项目根的 node --test」（合回后复验的登记用例执行形态）。
function f_recheckCalls(world) {
  return world.toolCalls.filter((c) => c.cmd === 'node' && c.argv.includes('--test') && c.cwd === world.f_ROOT);
}

// 私有：某个库在 node_modules 下是否为指向开发目录的本地链接（是符号链接、链接可解析到开发
// 目录且其内 package.json 在位才算）。解析半边经 statSync 穿链接观测——litenvi 内存卷的
// existsSync 不解析中间符号链接（2026-12-18 实测 existsSync(链接/package.json) 恒为 false，
// statSync / readFileSync 正常），existsSync 在卷内不可满足；残链（目标已删）statSync 抛
// ENOENT，按未恢复处理，不会把残链误判为已恢复（分析轮修订，BUG-20261218-005）。
function f_isDebugLinked(world, name) {
  try {
    return fs.lstatSync(`${world.f_ROOT}/node_modules/${name}`).isSymbolicLink()
      && fs.statSync(`${world.f_ROOT}/node_modules/${name}/package.json`).isFile();
  } catch {
    return false;
  }
}

/**
 * 场景：CLI 串行合回（同步执行面）改了依赖锁文件后，合回后复验的依赖安装把两个调试库的本地链接
 * 换回 npm 版本且不做任何恢复（EXPECT-01 / EXPECT-02 / SC-01）。修复前安装后链接全部丢失、
 * 没有任何恢复命令，atb deps list 显示调试关闭，静默不一致。
 * 输入：【文件】内存 Git 世界 1 条已计划条目，项目根 package.json 声明 demo-lib-a / demo-lib-b，
 * 两库均为本地调试链接（node_modules 符号链接指向父目录开发目录，任务设置配置父目录）；
 * 工作区里登记一条样例用例并 bump 锁文件版本号（触发依赖安装；REQ-20261224-004 起 package.json
 * 改动在合回前转人工确认、CLI 通道没有确认入口，夹具改经锁文件单独改动触发同一安装路径）；
 * 【命令】mock agent 真实执行 loop next → claim → report → receipt → loop mergeback → deps list。
 * 预期：SC-01 合回后依赖安装自动恢复调试链接且恢复先于复验（下列各项逐条成立）。
 * 预期 1（基线）：合回真实完成且依赖安装恰好一条无参数 npm install 在项目根执行。
 * 预期 2（红灯断言）：安装完成后两个库自动恢复为本地链接（node_modules 符号链接且可解析到
 * 开发目录）。预期 3（红灯断言）：恢复走统一应用通道——恰好一条 npm install --no-save 同时带
 * 两个开发目录（不逐库多条互相冲掉）。预期 4（红灯断言）：恢复先于复验——恢复命令在账本中
 * 先于项目根的 node --test 复验调用。预期 5：atb deps list 显示两库调试均为开。
 * 单号：BUG-20261218-005（EXPECT-01 / EXPECT-02）
 */
test('SC-01 合回后依赖安装自动恢复调试链接且恢复先于复验', async function testSyncMergebackRestoresDebugLinks(t) {
  const { agent, git, world: w } = f_syncWorld(t, { libs: ['demo-lib-a', 'demo-lib-b'] });
  // 输入：真实认领建工作区，写登记用例并 bump 锁文件版本号（触发依赖安装），上报回执后串行合回
  const claimed = await agent.run(['loop', 'next', '--by', 'w1', '--json']);
  assert.equal(claimed.code, 0, `装配：loop next 应成功：${claimed.err || claimed.out}`);
  const claim = JSON.parse(claimed.out.trim());
  assert.ok(claim.itemId, `装配：应领到已计划条目：${claimed.out}`);
  await agent.call(['claim', claim.itemId, '--by', 'w1', '--run', claim.runId]);
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  assert.ok(worktree?.path, '装配：认领后应给出工作区路径');
  f_registerCase(worktree.path, f_SYNC_ITEM);
  const lock = JSON.parse(fs.readFileSync(`${worktree.path}/package-lock.json`, 'utf8'));
  lock.version = '1.0.1';
  lock.packages[''].version = '1.0.1';
  fs.writeFileSync(`${worktree.path}/package-lock.json`, `${JSON.stringify(lock, null, 2)}\n`);
  const devBefore = git.i_run(['rev-parse', 'dev']).stdout.trim();
  const report = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', 'w1', '--run', claim.runId]);
  assert.equal(report.code, 0, `装配：上报应成功：${report.err || report.out}`);
  const receipt = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  assert.equal(receipt.code, 0, `装配：回执应成功：${receipt.err || receipt.out}`);
  const merge = await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  assert.equal(merge.code, 0, `装配基线：合回命令应正常结束：${merge.err || merge.out}`);
  const mergePayload = JSON.parse(merge.out.trim());
  assert.equal(mergePayload.merged, 1, `装配基线：条目应真实合回，实际 ${JSON.stringify(mergePayload.results)}`);
  assert.notEqual(git.i_run(['rev-parse', 'dev']).stdout.trim(), devBefore, '装配基线：合回后 dev 应前进');
  // 预期 1（基线）：依赖安装恰好一条无参数 npm install 在项目根执行（清单已变触发安装）
  const installs = f_bareInstalls(w);
  assert.equal(installs.length, 1, `依赖安装应在项目根恰好执行一次无参数 npm install，实际 ${JSON.stringify(w.toolCalls.map((c) => [c.cmd, ...c.argv, c.cwd]))}`);
  // 预期 2（红灯断言）：安装完成后两个调试库自动恢复为本地链接——修复前被换回 npm 版本普通目录
  for (const name of ['demo-lib-a', 'demo-lib-b']) {
    assert.ok(f_isDebugLinked(w, name),
      `合回后依赖安装应自动恢复 ${name} 的本地调试链接（node_modules/${name} 应是指向开发目录且可解析的符号链接），实际不是链接`);
  }
  // 预期 3（红灯断言）：恢复经统一应用通道——恰好一条 npm install --no-save 同时带两个开发目录
  const restores = f_restoreCalls(w);
  assert.equal(restores.length, 1, `调试模式恢复应经统一应用通道恰好执行一条 npm install --no-save 命令，实际 ${JSON.stringify(w.toolCalls.map((c) => [c.cmd, ...c.argv, c.cwd]))}`);
  const restoredLibs = restores[0].argv.slice(1).filter((a) => a !== '--no-save' && !a.startsWith('-')).map((a) => path.basename(a)).sort();
  assert.deepEqual(restoredLibs, ['demo-lib-a', 'demo-lib-b'], `恢复命令应同时带上两个库的开发目录（单条命令，避免逐库互相冲掉），实际 ${JSON.stringify(restores[0].argv)}`);
  // 预期 4（红灯断言）：恢复先于复验——恢复命令先于项目根的 node --test 复验调用
  const rechecks = f_recheckCalls(w);
  assert.ok(rechecks.length >= 1, '装配基线：合回后复验应在项目根执行登记用例（node --test）');
  const restoreIdx = w.toolCalls.findIndex((c) => c === restores[0]);
  const recheckIdx = w.toolCalls.findIndex((c) => c === rechecks[0]);
  assert.ok(restoreIdx < recheckIdx, `调试模式恢复应先于合回后复验执行（恢复命令在 node --test 之前），实际账本顺序 ${JSON.stringify(w.toolCalls.map((c) => [c.cmd, ...c.argv, c.cwd]))}`);
  // 预期 5：用户可见状态——atb deps list 显示两库调试均为开
  const list = await agent.run(['deps', 'list', '--json']);
  assert.equal(list.code, 0, `deps list 应成功：${list.err || list.out}`);
  const view = JSON.parse(list.out.trim());
  for (const name of ['demo-lib-a', 'demo-lib-b']) {
    const dep = (view.deps || []).find((d) => d.name === name);
    assert.ok(dep, `deps list 应包含 ${name}，实际 ${list.out.slice(0, 200)}`);
    assert.equal(dep.debug, true, `合回后 atb deps list 中 ${name} 的调试状态应为开（磁盘链接已恢复）`);
  }
});

/**
 * 场景：恢复失败不静默（EXPECT-03 / SC-02）——开发目录缺失（残链）时自动恢复必然失败，
 * 合回后复验应按失败留痕：清理待处理、原因点名库，且不在 npm 版本的 node_modules 上继续复验。
 * 修复前没有任何恢复动作，合回复验静默跑在 npm 版本上并正常清理，开发者无从得知。
 * 输入：【文件】同 SC-01 的世界但只声明 demo-lib-a，且其开发目录已删除（node_modules 链接为
 * 残链，lstat 仍为链接、统一通道识别不到开发目录）；工作区登记样例用例并 bump 锁文件版本号
 * （REQ-20261224-004 起 package.json 改动在合回前转人工确认，夹具改经锁文件单独改动触发同一
 * 安装路径）；【命令】mock agent 真实执行 loop next → claim → report → receipt → loop mergeback。
 * 预期：SC-02 恢复失败时清理待处理点名库且复验不继续（下列各项逐条成立）。
 * 预期 1（基线）：依赖安装已执行（锁文件已变，链接被安装步骤换回 npm 版本目录）。
 * 预期 2（红灯断言）：恢复失败后清理记录保留（不静默清理成功），状态停留清理待处理。
 * 预期 3（红灯断言）：失败原因点名 demo-lib-a。
 * 预期 4（红灯断言）：复验不继续——项目根没有 node --test 复验调用（不跑在 npm 版本上）。
 * 单号：BUG-20261218-005（EXPECT-03）
 */
test('SC-02 恢复失败时清理待处理点名库且复验不继续', async function testSyncMergebackRestoreFailureNamed(t) {
  const { agent, git, world: w } = f_syncWorld(t, { libs: ['demo-lib-a'], dropDevDir: true });
  // 输入：真实认领建工作区，写登记用例并 bump 锁文件版本号，上报回执后串行合回
  const claimed = await agent.run(['loop', 'next', '--by', 'w1', '--json']);
  assert.equal(claimed.code, 0, `装配：loop next 应成功：${claimed.err || claimed.out}`);
  const claim = JSON.parse(claimed.out.trim());
  assert.ok(claim.itemId, `装配：应领到已计划条目：${claimed.out}`);
  await agent.call(['claim', claim.itemId, '--by', 'w1', '--run', claim.runId]);
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  assert.ok(worktree?.path, '装配：认领后应给出工作区路径');
  f_registerCase(worktree.path, f_SYNC_ITEM);
  const lock = JSON.parse(fs.readFileSync(`${worktree.path}/package-lock.json`, 'utf8'));
  lock.version = '1.0.1';
  lock.packages[''].version = '1.0.1';
  fs.writeFileSync(`${worktree.path}/package-lock.json`, `${JSON.stringify(lock, null, 2)}\n`);
  const report = await agent.run(['report', claim.itemId, '--framework', 'node --test', '--summary', '样例上报', '--by', 'w1', '--run', claim.runId]);
  assert.equal(report.code, 0, `装配：上报应成功：${report.err || report.out}`);
  const receipt = await agent.run(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']);
  assert.equal(receipt.code, 0, `装配：回执应成功：${receipt.err || receipt.out}`);
  await agent.run(['loop', 'mergeback', '--by', 'merger', '--json']);
  // 预期 1（基线）：依赖安装已执行——链接被换回 npm 版本普通目录
  const installs = f_bareInstalls(w);
  assert.equal(installs.length, 1, `依赖安装应在项目根执行一次无参数 npm install，实际 ${JSON.stringify(w.toolCalls.map((c) => [c.cmd, ...c.argv, c.cwd]))}`);
  assert.equal(f_isDebugLinked(w, 'demo-lib-a'), false, '装配基线：开发目录缺失时安装后不应存在可解析的调试链接（残链已被安装换回 npm 版本）');
  // 预期 2（红灯断言）：恢复失败不静默——工作区清理记录保留待人工处理，不停留成功清理
  const recFile = `${w.f_BOARD}/runtime/workspaces/${claim.itemId}.json`;
  assert.ok(fs.existsSync(recFile), '自动恢复失败时应按失败留痕（清理记录保留），实际记录已被删除、合回静默通过');
  const rec = JSON.parse(fs.readFileSync(recFile, 'utf8'));
  assert.equal(rec.state, 'cleanup-pending', `恢复失败后记录应停留清理待处理，实际 ${rec.state}`);
  // 预期 3（红灯断言）：失败原因点名库
  assert.ok(String(rec.reason || '').includes('demo-lib-a'), `失败原因应点名 demo-lib-a 与原因，实际：${String(rec.reason || '')}`);
  // 预期 4（红灯断言）：复验不继续——不在 npm 版本的 node_modules 上执行登记用例
  const rechecks = f_recheckCalls(w);
  assert.equal(rechecks.length, 0, `恢复失败时合回后复验不应继续（登记用例不应在 npm 版本的 node_modules 上执行），实际执行了 ${rechecks.length} 次`);
});

// 私有：经 HTTP 门面向看板发 JSON 请求，返回状态码与解析后的 JSON（同 env-atbdir-async 口径）。
function f_request(port, method, pathname, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const headers = payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {};
    const request = liteHttp.request({ hostname: '127.0.0.1', port, path: pathname, method, headers }, (response) => {
      let text = '';
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch (error) { json = { parseError: String(error), text }; }
        resolve({ status: response.statusCode, json, text });
      });
      response.on('error', reject);
    });
    request.on('error', reject);
    if (payload) request.write(payload);
    request.end();
  });
}

// 私有：装配异步面 serve 世界——内存卷夹具项目（lint 脚本 + planned 条目 + dev 基线仓库 +
// 依赖声明），世界装配与启动等待由共享 i_ensureServer 承接；夹具播种在 setup 里（spawn 前
// 写入落在内存卷），node_modules 调试链接与任务设置在服务就绪后补种（不进 Git 基线）。
async function f_startBoard(t, lintState) {
  fs.t_unmock(); // 先交还上一卷再建新卷（未 mock 时为安全空操作）——lite-fs 未覆盖 mkdtempSync
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-depdebug-async-')));
  const workspaceFile = path.join(root, 'agent-team-board', 'runtime', 'workspaces', `${f_ASYNC_ITEM}.json`);
  t.after(() => {
    child.t_unmock();
    liteServer.t_unmock();
    liteHttp.t_unmock();
    fs.t_unmock();
    liteProcess.t_unmock();
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(`${root}-libs`, { recursive: true, force: true });
    fs.rmSync(`${root}-worktrees`, { recursive: true, force: true });
  });
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  const registryFile = path.join(root, 'projects.json');
  const world = { f_ROOT: root, f_LIBS_DIR: `${root}-libs`, toolCalls: [], caseName: f_CASE_NAME };
  f_installToolStubs(t, world, { libs: ['demo-lib'], lintState });
  const { port } = await i_ensureServer(t, {
    projectRoot: root,
    env: { ATB_REGISTRY: registryFile },
    setup() {
      const boardDir = path.join(root, 'agent-team-board');
      for (const dir of [path.join('data', 'requirements', f_ASYNC_ITEM), 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
        fs.mkdirSync(path.join(boardDir, dir), { recursive: true });
      }
      fs.writeFileSync(path.join(root, '.gitignore'), 'node_modules/\n');
      fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({
        name: 'demo', version: '1.0.0', type: 'module',
        scripts: { lint: 'node lint.js', test: 'node --test' },
        dependencies: { 'demo-lib': '1.0.0' },
      }));
      fs.writeFileSync(path.join(boardDir, 'data', 'requirements', f_ASYNC_ITEM, 'README.md'), `# ${f_ASYNC_ITEM} 依赖恢复示例\n\n## 描述\n\n验证合回后依赖安装自动恢复本地调试链接的示例需求。\n\n## 验收标准\n\n- 确认并继续重试合回成功。\n`);
      fs.writeFileSync(path.join(boardDir, 'runtime', 'status', `${f_ASYNC_ITEM}.json`), JSON.stringify({
        id: f_ASYNC_ITEM, type: 'requirement', title: '依赖恢复示例', status: 'planned', parent: null, owner: null,
        createdAt: '2026-12-18T00:00:00.000Z', updatedAt: '2026-12-18T00:00:00.000Z',
        agentCompletedAt: null, lastReport: null, history: [],
      }));
      fs.writeFileSync(registryFile, JSON.stringify({ version: 1, projects: [root] }));
      i_seedGitRepository(root);
    },
  });
  await expect.poll(async () => {
    try { return (await f_request(port, 'GET', '/api/health')).status; } catch (error) { return `health: ${String(error)}`; }
  }, { timeout: 20_000, message: '等待看板健康接口就绪' }).toBe(200);
  // 依赖调试夹具在服务就绪后补种：父目录开发目录 + node_modules 本地链接 + 任务设置父目录
  fs.mkdirSync(`${world.f_LIBS_DIR}/demo-lib`, { recursive: true });
  fs.writeFileSync(`${world.f_LIBS_DIR}/demo-lib/package.json`, JSON.stringify({ name: 'demo-lib', version: '1.0.0' }));
  fs.mkdirSync(`${root}/node_modules`, { recursive: true });
  fs.symlinkSync(`${world.f_LIBS_DIR}/demo-lib`, `${root}/node_modules/demo-lib`, 'dir');
  fs.writeFileSync(path.join(root, 'agent-team-board', 'runtime', 'tasks', 'settings.json'), JSON.stringify({ depDebug: { parentDir: world.f_LIBS_DIR, deps: {} } }));
  return {
    ...world, root, port, q: `?project=${encodeURIComponent(root)}`,
    git: i_gitFace(root),
    agent: i_createMockAgent({ projectRoot: root }),
    workspaceFile,
  };
}

/**
 * 场景：异步执行面（看板面板「确认并继续」重试合回，服务端后台执行）同样要在依赖安装后自动
 * 恢复调试链接（EXPECT-01 / EXPECT-02 / SC-03）。修复前安装把链接换回 npm 版本且无恢复命令，
 * 随后的后台复验跑在 npm 版本的库上。
 * 输入：【文件】内存 Git 世界 1 条已计划条目（清单声明 demo-lib 且为本地调试链接），工作区登记
 * 样例用例并 bump 清单版本号（REQ-20261224-004 起该改动本身让上报收口在合回前验证之前因
 * package.json 内置确认挂起）；首轮 lint 装配为失败态，人工确认后放行再重试合回；【接口】
 * 人工经确认接口「确认并继续」触发后台异步合回（受保护确认以 allowProtected 重入，其余核验照常）。
 * 预期：SC-03 确认并继续异步合回后依赖安装自动恢复调试链接（下列各项逐条成立）。
 * 预期 1（基线）：确认任务真实完成、工作区记录清理、dev 前进，依赖安装在项目根执行。
 * 预期 2（红灯断言）：demo-lib 恢复为本地链接。预期 3（红灯断言）：恢复经统一应用通道恰好一条
 * npm install --no-save。预期 4（红灯断言）：恢复先于项目根的 node --test 复验调用。
 * 单号：BUG-20261218-005（EXPECT-01 / EXPECT-02）
 */
test('SC-03 确认并继续异步合回后依赖安装自动恢复调试链接', async function testAsyncMergebackRestoresDebugLinks(t) {
  const lintState = { lintFails: true };
  const board = await f_startBoard(t, lintState);
  // 输入：mock agent 真实认领建工作区，bump 清单并写登记用例；上报收口因 package.json 内置确认挂起
  await board.agent.call(['claim', f_ASYNC_ITEM, '--by', f_ASYNC_OWNER]);
  const workspace = JSON.parse(fs.readFileSync(board.workspaceFile, 'utf8'));
  assert.ok(workspace.path, `装配：认领应登记工作区路径：${JSON.stringify(workspace).slice(0, 200)}`);
  f_registerCase(workspace.path, f_ASYNC_ITEM);
  const manifest = JSON.parse(fs.readFileSync(path.join(workspace.path, 'package.json'), 'utf8'));
  manifest.version = '1.0.1';
  fs.writeFileSync(path.join(workspace.path, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  const devBefore = board.git.i_run(['rev-parse', 'dev']).stdout.trim();
  const report = await board.agent.call(['report', f_ASYNC_ITEM, '--framework', 'node --test', '--summary', '完成', '--by', f_ASYNC_OWNER]);
  assert.match(String(report), /确认|失败|挂起/, `装配：首轮收口应因 package.json 内置确认挂起待人工确认：${String(report).slice(0, 300)}`);
  const pendingList = await f_request(board.port, 'GET', `/api/confirms${board.q}`);
  const pending = (pendingList.json?.items || []).find((it) => it.itemId === f_ASYNC_ITEM);
  assert.ok(pending, `装配：应挂起待人工确认条目：${pendingList.text.slice(0, 300)}`);
  const detail = await f_request(board.port, 'GET', `/api/confirms/${encodeURIComponent(f_ASYNC_ITEM)}${board.q}`);
  assert.ok(detail.json?.fingerprint, `装配：确认详情应带内容指纹：${detail.text.slice(0, 200)}`);
  // 输入：放行 lint，人工经确认接口「确认并继续」重试合回（服务端后台异步执行）
  lintState.lintFails = false;
  const posted = await f_request(board.port, 'POST', `/api/confirms/${encodeURIComponent(f_ASYNC_ITEM)}/continue${board.q}`,
    { fingerprint: detail.json.fingerprint, note: '', include: [] });
  assert.equal(posted.status, 200, `确认并继续应受理：HTTP ${posted.status} ${posted.text}`);
  assert.equal(posted.json?.ok, true, `确认并继续应成功受理：${posted.text}`);
  // 预期 1（基线）：确认任务真实完成、合回落地——任务 done、工作区记录清理、dev 前进、安装执行
  await expect.poll(async () => {
    const task = await f_request(board.port, 'GET', `/api/confirms/${encodeURIComponent(f_ASYNC_ITEM)}/task${board.q}`);
    return task.json?.task?.status;
  }, { timeout: 30_000, message: '确认并继续任务应真实完成' }).toBe('done');
  await expect.poll(() => fs.existsSync(board.workspaceFile), { timeout: 20_000, message: '合回成功后工作区记录应被清理' }).toBe(false);
  assert.notEqual(board.git.i_run(['rev-parse', 'dev']).stdout.trim(), devBefore, '装配基线：合回后 dev 应前进');
  const installs = f_bareInstalls(board);
  assert.ok(installs.length >= 1, `装配基线：合回后复验应在项目根执行依赖安装，实际 ${JSON.stringify(board.toolCalls.map((c) => [c.cmd, ...c.argv, c.cwd]))}`);
  // 预期 2（红灯断言）：demo-lib 恢复为本地链接——修复前被安装换回 npm 版本普通目录
  assert.ok(f_isDebugLinked(board, 'demo-lib'), '异步执行面同样应在依赖安装后自动恢复 demo-lib 的本地调试链接，实际不是链接');
  // 预期 3（红灯断言）：恢复经统一应用通道恰好一条 npm install --no-save
  const restores = f_restoreCalls(board);
  assert.equal(restores.length, 1, `异步执行面的恢复应经统一应用通道恰好一条 npm install --no-save，实际 ${JSON.stringify(board.toolCalls.map((c) => [c.cmd, ...c.argv, c.cwd]))}`);
  // 预期 4（红灯断言）：恢复先于复验——恢复命令先于项目根的 node --test 复验调用
  const rechecks = f_recheckCalls(board);
  assert.ok(rechecks.length >= 1, '装配基线：合回后复验应在项目根执行登记用例（node --test）');
  const restoreIdx = board.toolCalls.findIndex((c) => c === restores[0]);
  const recheckIdx = board.toolCalls.findIndex((c) => c === rechecks[0]);
  assert.ok(restoreIdx < recheckIdx, `调试模式恢复应先于合回后复验执行（恢复命令在 node --test 之前），实际账本顺序 ${JSON.stringify(board.toolCalls.map((c) => [c.cmd, ...c.argv, c.cwd]))}`);
});
