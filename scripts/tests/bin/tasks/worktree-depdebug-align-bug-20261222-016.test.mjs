// 覆盖面：BUG-20261222-016 依赖库调试未覆盖条目工作区——Agent 在工作区内安装依赖后，工作区
// 自己的 node_modules 实体目录遮蔽了认领时建在存放根的共享链接，工作区内解析到的是已发布版本，
// 项目根的调试链接不再可见。期望行为（README EXPECT-01～EXPECT-04）：
// - 续认/复工复用已有工作区时自动把「项目根处于调试中 ∩ 工作区清单声明」的库经统一应用通道
//   （i_applyDepDebug，npm install --no-save 开发目录、清单与锁文件逐字节不变）装进工作区，
//   失败点名不静默（EXPECT-01 / EXPECT-02 / EXPECT-03）；
// - 新增 atb deps sync <条目ID> 手动对齐命令（主仓根执行），供 Agent 在工作区装完依赖后调用
//   （EXPECT-01）；npm 报成功但链接未落时回读校验失败点名库（EXPECT-03）；
// - 工作区没有自己的 node_modules 时零命令静默跳过（共享链接已覆盖解析，安装反而会造出遮蔽
//   实体目录；EXPECT-04）。
// 实现前红灯：SC-01 红在续认后没有任何工作区内的对齐命令；SC-02 红在 deps sync 是未知子命令；
// SC-03 红在没有任何机制命令尝试；SC-04 红在命令不存在（未知子命令非零退出）。护栏（未配置
// 父目录/根上无调试库时静默零命令、认领不受对齐失败阻断等）不登记。
// 业务真实执行：atb CLI 经 mock agent 在内存 Git 世界跑真实认领/续认；npm 在命令边界按真实
// npm 行为落效果（--no-save 只链本条参数里的库、其余一律 npm 版本实体目录，2026-12-17 实测
// 口径，同 BUG-20261218-005 用例装配）；链接态从内存卷独立观测，对齐命令与执行顺序从工具调用
// 账本独立观测。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 系统命令集显式安装（导入不登记）：node 供 CLI/agent 的虚拟子进程、git 供夹具仓库与工作区的
// 内存 Git、os 供临时目录装配。
t_installNodeCommands();
t_installOs();
t_installGit();

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_ITEM = 'REQ-20261222-401';

// 私有：按真实 npm 行为模拟一次 install 的落效（目标根取命令的 cwd——项目根或工作区各有自己的
// node_modules）——本条 --no-save 参数里的库换成指向开发目录的符号链接（skipLinkFor 里的库例外，
// 模拟 npm 报成功但链接未落），其余库一律 npm 版本普通目录；wanted 为空即全部换回 npm 版本。
function f_emulateInstall(targetRoot, libsDir, libs, wanted, skipLinkFor) {
  fs.mkdirSync(`${targetRoot}/node_modules`, { recursive: true });
  for (const name of libs) {
    const p = `${targetRoot}/node_modules/${name}`;
    fs.rmSync(p, { recursive: true, force: true });
    if (wanted.includes(name) && !skipLinkFor.includes(name)) {
      fs.symlinkSync(`${libsDir}/${name}`, p, 'dir');
    } else {
      fs.mkdirSync(p, { recursive: true });
      fs.writeFileSync(`${p}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
    }
  }
}

// 私有：装配 npm 命令替身——install --no-save <目录> 与无参数 install 成功并按真实 npm 行为落效
// （效果落在命令自己的 cwd 上），其余 argv 一律失败；每次调用记进共享账本（argv、cwd）供对齐
// 命令契约断言。
function f_installNpmStub(t, world, { skipLinkFor = [] } = {}) {
  mgr.command('npm').t_onRun((call) => {
    const cwd = call.options && call.options.cwd ? String(call.options.cwd) : world.f_ROOT;
    world.toolCalls.push({ cmd: 'npm', argv: [...call.argv], cwd });
    const argv = call.argv;
    if (argv[0] === 'install' && argv.includes('--no-save')) {
      const wanted = argv.slice(1).filter((a) => a !== '--no-save' && !a.startsWith('-')).map((a) => path.basename(a));
      f_emulateInstall(cwd, world.f_LIBS_DIR, world.libs, wanted, skipLinkFor);
      return { status: 0, stdout: 'added packages\n', stderr: '' };
    }
    if (argv[0] === 'install' && argv.length === 1) {
      f_emulateInstall(cwd, world.f_LIBS_DIR, world.libs, [], skipLinkFor);
      return { status: 0, stdout: 'up to date\n', stderr: '' };
    }
    if (argv.includes('run') || argv.includes('test')) return { status: 0, stdout: '', stderr: '' };
    return undefined; // 其余形态（如 mock agent 环境装配的 npm install -g）回落内置命令集
  });
  t.after(() => { mgr.command('npm').t_onRun(null); });
}

// 私有：装配独立项目世界（内存 Git dev 基线 + 1 条已计划条目 + 调试库声明 + 父目录开发目录 +
// 项目根 node_modules 调试链接 + 任务设置父目录），返回 Agent 与世界句柄。工作区路径按产品布局
// 推导（仓库上级目录的 <仓库名>-worktrees/<条目编号>）。skipLinkFor 传给 npm 替身（SC-03 用）。
function f_world(t, { libs, skipLinkFor = [] } = {}) {
  fs.t_unmock(); // 先交还上一卷再建新卷（未 mock 时为安全空操作）——lite-fs 未覆盖 mkdtempSync
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-wt-depdebug-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_LIBS_DIR = `${f_ROOT}-libs`;
  const f_WT = `${f_ROOT}-worktrees/${f_ITEM}`;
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
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261221-012）：条目工作区布局下
  // 依赖在存放根链接里，不排除会被内存卷遮住，atb 环境装配的 npm 依赖检查误判缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const world = { f_ROOT, f_BOARD, f_LIBS_DIR, f_WT, libs, toolCalls: [] };
  f_installNpmStub(t, world, { skipLinkFor });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  fs.copyFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, `${f_ROOT}/scripts/state-guard.mjs`);
  // 被测项目清单：依赖声明调试库 + 锁文件（清单逐字节不变的独立观测对象）
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({
    name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' },
    scripts: { lint: 'node lint.js', test: 'node --test' },
    dependencies: Object.fromEntries(libs.map((n) => [n, '1.0.0'])),
  }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/package-lock.json`, `${JSON.stringify({ name: 'demo', lockfileVersion: 3, version: '1.0.0' }, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ITEM}.json`, JSON.stringify({ id: f_ITEM, type: 'requirement', status: 'planned', title: '工作区对齐条目', createdAt: '2026-12-22T00:01:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ITEM}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ITEM} 工作区对齐条目\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ITEM}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'package-lock.json', 'hooks', 'scripts/atb.mjs', 'scripts/state-guard.mjs', 'agent-team-board/data']);
  git.i_run(['commit', '-m', 'chore: 测试基线 BUG-20261222-016']);
  // 依赖调试夹具：父目录开发目录 + 项目根 node_modules 本地调试链接 + 任务设置父目录配置
  for (const name of libs) {
    fs.mkdirSync(`${f_LIBS_DIR}/${name}`, { recursive: true });
    fs.writeFileSync(`${f_LIBS_DIR}/${name}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
  }
  fs.mkdirSync(`${f_ROOT}/node_modules`, { recursive: true });
  for (const name of libs) fs.symlinkSync(`${f_LIBS_DIR}/${name}`, `${f_ROOT}/node_modules/${name}`, 'dir');
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ depDebug: { parentDir: f_LIBS_DIR, deps: {} } }));
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  return { agent, git, world };
}

// 私有：模拟 Agent 在工作区内安装依赖后的磁盘形态——工作区自己的 node_modules 实体目录，
// 各库都是 npm 版本普通目录（遮蔽存放根的共享链接，即本 Bug 的现象现场）。
function f_seedNpmInstalled(worktree, libsDir, libs) {
  f_emulateInstall(worktree, libsDir, libs, [], []);
}

// 私有：某个库在 <base>/node_modules 下是否为指向开发目录的本地链接（是符号链接、且能解析到
// 其内 package.json 才算）。解析半边经 statSync 穿链接观测——litenvi 内存卷的 existsSync 不解析
// 中间符号链接（同 BUG-20261218-005 用例的实测口径）；残链 statSync 抛 ENOENT 按未对齐处理。
function f_isLinkedAt(base, name) {
  try {
    return fs.lstatSync(`${base}/node_modules/${name}`).isSymbolicLink()
      && fs.statSync(`${base}/node_modules/${name}/package.json`).isFile();
  } catch {
    return false;
  }
}

// 私有：从工具账本取「工作区内的 npm install --no-save <开发目录…>」（统一应用通道对齐的调用
// 形态）；同时观察 cwd，项目根的恢复/安装调用不混入。
function f_worktreeInstalls(world) {
  return world.toolCalls.filter((c) => c.cmd === 'npm' && c.argv[0] === 'install' && c.argv.includes('--no-save') && c.cwd === world.f_WT);
}

/**
 * 场景：复工认领自动对齐（EXPECT-01 / EXPECT-02 / SC-01）。同 owner 续认复用已有工作区时，
 * 工作区已有自己的 node_modules（依赖已装、解析被遮蔽），应自动把「项目根处于调试中 ∩ 工作区
 * 清单声明」的库经统一应用通道装进工作区。修复前续认不做任何对齐，工作区停留在 npm 版本。
 * 输入：【文件】内存 Git 世界 1 条已计划条目，项目根 package.json 声明 demo-lib-a / demo-lib-b，
 * 两库均为本地调试链接（任务设置配置父目录）；真实认领建工作区后模拟 Agent 装依赖（工作区出现
 * 实体 node_modules）；【命令】mock agent 真实执行 claim → 装依赖 → 同 owner 续认。
 * 预期：SC-01 复工认领自动把项目根调试链接装进已装依赖的工作区（下列各项逐条成立）。
 * 预期 1（红灯断言）：续认应自动对齐——恰好一条 npm install --no-save 同时带两库开发目录、
 * cwd 为工作区（单条命令防互相冲掉）。预期 2（红灯断言）：工作区内两库都是可解析的本地链接。
 * 预期 3：项目根链接保持不变。预期 4：工作区 package.json 与 package-lock.json 逐字节不变。
 * 单号：BUG-20261222-016（EXPECT-01 / EXPECT-02）
 */
test('SC-01 复工认领自动把项目根调试链接装进已装依赖的工作区', async function testClaimRealignsWorktreeDebugLinks(t) {
  const libs = ['demo-lib-a', 'demo-lib-b'];
  const { agent, world: w } = f_world(t, { libs });
  // 输入：真实认领建工作区。装配基线：新工作区没有自己的 node_modules，对齐零命令跳过。
  const claim1 = await agent.run(['claim', f_ITEM, '--by', 'w1']);
  assert.equal(claim1.code, 0, `装配：认领应成功：${claim1.err || claim1.out}`);
  assert.equal(f_worktreeInstalls(w).length, 0, `装配基线：新认领工作区没有自己的 node_modules，对齐应零命令跳过，实际 ${JSON.stringify(w.toolCalls)}`);
  // 输入：模拟 Agent 在工作区内安装依赖——工作区出现自己的 node_modules 实体目录（现象现场）
  f_seedNpmInstalled(w.f_WT, w.f_LIBS_DIR, libs);
  for (const name of libs) {
    assert.equal(f_isLinkedAt(w.f_WT, name), false, `装配基线：装依赖后工作区内 ${name} 应先是 npm 版本实体目录`);
  }
  const manifestBefore = fs.readFileSync(`${w.f_WT}/package.json`, 'utf8');
  const lockBefore = fs.readFileSync(`${w.f_WT}/package-lock.json`, 'utf8');
  // 操作：同 owner 续认（复工口径）——应自动对齐
  const claim2 = await agent.run(['claim', f_ITEM, '--by', 'w1']);
  assert.equal(claim2.code, 0, `续认应成功：${claim2.err || claim2.out}`);
  // 预期 1（红灯断言）：对齐经统一应用通道——恰好一条 npm install --no-save 同时带两库开发目录、cwd 为工作区
  const installs = f_worktreeInstalls(w);
  assert.equal(installs.length, 1, `复工认领应在工作区内恰好执行一条 npm install --no-save 对齐命令，实际 ${JSON.stringify(w.toolCalls)}`);
  const dirs = installs[0].argv.slice(1).filter((a) => a !== '--no-save' && !a.startsWith('-')).map((a) => path.basename(a)).sort();
  assert.deepEqual(dirs, ['demo-lib-a', 'demo-lib-b'], `对齐命令应同一条命令带上两库开发目录（逐库多条会互相冲掉），实际 ${JSON.stringify(installs[0].argv)}`);
  // 预期 2（红灯断言）：工作区内两库都是可解析的本地调试链接
  for (const name of libs) {
    assert.ok(f_isLinkedAt(w.f_WT, name), `复工认领后工作区内 ${name} 应是可解析的本地调试链接，实际仍是 npm 版本实体目录`);
  }
  // 预期 3：项目根链接保持不变（对齐只进工作区，不动项目根）
  for (const name of libs) {
    assert.ok(f_isLinkedAt(w.f_ROOT, name), `项目根的 ${name} 调试链接不应被工作区对齐改动`);
  }
  // 预期 4：工作区 package.json 与 package-lock.json 逐字节不变（--no-save）
  assert.equal(fs.readFileSync(`${w.f_WT}/package.json`, 'utf8'), manifestBefore, '对齐不得改动工作区 package.json（与项目根同一机制：--no-save）');
  assert.equal(fs.readFileSync(`${w.f_WT}/package-lock.json`, 'utf8'), lockBefore, '对齐不得改动工作区 package-lock.json（与项目根同一机制：--no-save）');
});

/**
 * 场景：手动对齐命令（EXPECT-01 / SC-02）。Agent 在工作区内安装依赖后，可从主仓根执行
 * atb deps sync <条目ID>，把项目根调试中的库对齐进工作区——本 Bug 主场景（新认领 → 装依赖 →
 * 链接丢失）的补救入口。修复前 deps sync 是未知子命令，以非 0 退出。
 * 输入：【文件】同 SC-01 的世界（两库调试链接）；认领后模拟 Agent 装依赖；【命令】mock agent
 * 真实执行 claim → 装依赖 → deps sync <条目ID>。
 * 预期：SC-02 atb deps sync 把项目根调试库对齐进工作区（单条命令、清单不变）（下列各项逐条成立）。
 * 预期 1（红灯断言）：命令成功退出（现状未知子命令退出 1）。预期 2（红灯断言）：恰好一条
 * npm install --no-save 同时带两库开发目录、cwd 为工作区。预期 3（红灯断言）：工作区内两库
 * 都是可解析的本地链接。预期 4：清单与锁文件逐字节不变。预期 5：项目根链接保持不变。
 * 单号：BUG-20261222-016（EXPECT-01 / EXPECT-02）
 */
test('SC-02 atb deps sync 把项目根调试库对齐进工作区（单条命令、清单不变）', async function testDepsSyncAlignsWorktreeInOneCommand(t) {
  const libs = ['demo-lib-a', 'demo-lib-b'];
  const { agent, world: w } = f_world(t, { libs });
  // 输入：真实认领建工作区并模拟 Agent 装依赖（工作区出现实体 node_modules）
  const claim = await agent.run(['claim', f_ITEM, '--by', 'w1']);
  assert.equal(claim.code, 0, `装配：认领应成功：${claim.err || claim.out}`);
  f_seedNpmInstalled(w.f_WT, w.f_LIBS_DIR, libs);
  const manifestBefore = fs.readFileSync(`${w.f_WT}/package.json`, 'utf8');
  const lockBefore = fs.readFileSync(`${w.f_WT}/package-lock.json`, 'utf8');
  // 操作：Agent 在工作区装完依赖后，从主仓根手动对齐
  const sync = await agent.run(['deps', 'sync', f_ITEM]);
  // 预期 1（红灯断言）：命令成功退出——修复前是未知子命令
  assert.equal(sync.code, 0, `atb deps sync 应成功退出，实际退出码 ${sync.code}：${sync.out}${sync.err}`);
  // 预期 2（红灯断言）：对齐经统一应用通道——恰好一条 npm install --no-save 同时带两库开发目录、cwd 为工作区
  const installs = f_worktreeInstalls(w);
  assert.equal(installs.length, 1, `atb deps sync 应在工作区内恰好执行一条 npm install --no-save，实际 ${JSON.stringify(w.toolCalls)}`);
  const dirs = installs[0].argv.slice(1).filter((a) => a !== '--no-save' && !a.startsWith('-')).map((a) => path.basename(a)).sort();
  assert.deepEqual(dirs, ['demo-lib-a', 'demo-lib-b'], `对齐命令应同一条命令带上两库开发目录（逐库多条会互相冲掉），实际 ${JSON.stringify(installs[0].argv)}`);
  // 预期 3（红灯断言）：工作区内两库都是可解析的本地调试链接
  for (const name of libs) {
    assert.ok(f_isLinkedAt(w.f_WT, name), `对齐后工作区内 ${name} 应是可解析的本地调试链接，实际仍是 npm 版本实体目录`);
  }
  // 预期 4：工作区 package.json 与 package-lock.json 逐字节不变（--no-save）
  assert.equal(fs.readFileSync(`${w.f_WT}/package.json`, 'utf8'), manifestBefore, '对齐不得改动工作区 package.json（与项目根同一机制：--no-save）');
  assert.equal(fs.readFileSync(`${w.f_WT}/package-lock.json`, 'utf8'), lockBefore, '对齐不得改动工作区 package-lock.json（与项目根同一机制：--no-save）');
  // 预期 5：项目根链接保持不变
  for (const name of libs) {
    assert.ok(f_isLinkedAt(w.f_ROOT, name), `项目根的 ${name} 调试链接不应被 atb deps sync 改动`);
  }
});

/**
 * 场景：回读校验失败点名报出（EXPECT-03 / SC-03）。npm 机制命令报成功但工作区链接未落时，
 * 对齐必须以非 0 退出并点名库、附手动指引，不得静默继续或把「打开」落盘。
 * 输入：【文件】同 SC-01 的世界但只有 demo-lib-a，且 npm 替身被配置为「报成功但不落链接」
 * （skipLinkFor，模拟工具异常形态）；认领后模拟 Agent 装依赖；【命令】deps sync <条目ID>。
 * 预期：SC-03 npm 报成功但链接未落时对齐失败并点名库（下列各项逐条成立）。
 * 预期 1（红灯断言）：机制命令已真实尝试——恰好一条 npm install --no-save、cwd 为工作区
 * （修复前命令不存在，没有任何调用）。预期 2：命令以非 0 退出（不静默成功）。预期 3：原因
 * 点名 demo-lib-a 并附手动指引。预期 4：不落半截状态——工作区仍是实体目录、任务设置不记「打开」。
 * 单号：BUG-20261222-016（EXPECT-03）
 */
test('SC-03 npm 报成功但链接未落时对齐失败并点名库', async function testDepsSyncFailureNamesLib(t) {
  const libs = ['demo-lib-a'];
  const { agent, world: w } = f_world(t, { libs, skipLinkFor: libs });
  // 输入：认领建工作区并模拟 Agent 装依赖（工作区出现实体 node_modules）
  const claim = await agent.run(['claim', f_ITEM, '--by', 'w1']);
  assert.equal(claim.code, 0, `装配：认领应成功：${claim.err || claim.out}`);
  f_seedNpmInstalled(w.f_WT, w.f_LIBS_DIR, libs);
  // 操作：手动对齐（npm 会报成功但不落链接，回读校验必须发现）
  const sync = await agent.run(['deps', 'sync', f_ITEM]);
  // 预期 1（红灯断言）：机制命令已真实尝试——恰好一条 npm install --no-save、cwd 为工作区
  const installs = f_worktreeInstalls(w);
  assert.equal(installs.length, 1, `对齐应先在工作区内真实执行机制命令（一条 npm install --no-save），实际 ${JSON.stringify(w.toolCalls)}`);
  // 预期 2：回读失败不静默——命令以非 0 退出码结束
  assert.notEqual(sync.code, 0, `回读校验失败时 atb deps sync 应以非 0 退出码结束，实际退出码 ${sync.code}：${sync.out}`);
  // 预期 3：原因点名库并附手动指引
  const message = `${sync.out}\n${sync.err}`;
  assert.ok(message.includes('demo-lib-a'), `失败原因应点名 demo-lib-a，实际：${message.slice(0, 300)}`);
  assert.match(message, /手动/, `失败原因应附手动安装指引，实际：${message.slice(0, 300)}`);
  // 预期 4：不落半截状态——工作区仍是实体目录，任务设置不记「打开」
  assert.equal(f_isLinkedAt(w.f_WT, 'demo-lib-a'), false, '回读失败时工作区 node_modules/demo-lib-a 不应被谎报为链接形态');
  const settings = JSON.parse(fs.readFileSync(`${w.f_BOARD}/runtime/tasks/settings.json`, 'utf8'));
  assert.notEqual(settings?.depDebug?.deps?.['demo-lib-a'], true, '回读校验失败不得把「打开」落盘到任务设置（不产生半截状态）');
});

/**
 * 场景：无需对齐时零命令跳过（EXPECT-04 / SC-04）。新认领的工作区没有自己的 node_modules，
 * 依赖解析沿存放根的共享链接命中项目根，已能看到调试链接；此时对齐必须零命令成功且不长出
 * 实体目录（安装反而会造出遮蔽共享链接的 node_modules）。
 * 输入：【文件】同 SC-01 的世界但只有 demo-lib-a；认领后不做装依赖模拟；【命令】deps sync <条目ID>。
 * 预期：SC-04 无自有 node_modules 的新工作区对齐零命令跳过（下列各项逐条成立）。
 * 预期 1（红灯断言）：零命令成功——现状未知子命令以非 0 退出。预期 2：没有执行任何 npm 命令。
 * 预期 3：工作区没有因此长出 node_modules 实体目录。预期 4：项目根调试链接保持不变。
 * 单号：BUG-20261222-016（EXPECT-04）
 */
test('SC-04 无自有 node_modules 的新工作区对齐零命令跳过', async function testDepsSyncSkipsWorktreeWithoutOwnNodeModules(t) {
  const libs = ['demo-lib-a'];
  const { agent, world: w } = f_world(t, { libs });
  // 输入：认领建工作区，不装依赖（工作区没有自己的 node_modules）
  const claim = await agent.run(['claim', f_ITEM, '--by', 'w1']);
  assert.equal(claim.code, 0, `装配：认领应成功：${claim.err || claim.out}`);
  assert.equal(fs.existsSync(`${w.f_WT}/node_modules`), false, '装配基线：新认领工作区不应有自己的 node_modules');
  const npmCallsBefore = w.toolCalls.length;
  // 操作：手动对齐
  const sync = await agent.run(['deps', 'sync', f_ITEM]);
  // 预期 1（红灯断言）：零命令成功——修复前是未知子命令
  assert.equal(sync.code, 0, `无需对齐时 atb deps sync 应零命令成功，实际退出码 ${sync.code}：${sync.out}${sync.err}`);
  // 预期 2：没有执行任何 npm 命令
  assert.equal(w.toolCalls.length, npmCallsBefore, `跳过时不应执行任何 npm 命令，实际 ${JSON.stringify(w.toolCalls.slice(npmCallsBefore))}`);
  // 预期 3：工作区没有因此长出 node_modules 实体目录
  assert.equal(fs.existsSync(`${w.f_WT}/node_modules`), false, '零命令跳过不得在工作区创建 node_modules 实体目录（会遮蔽存放根的共享链接）');
  // 预期 4：项目根调试链接保持不变
  assert.ok(f_isLinkedAt(w.f_ROOT, 'demo-lib-a'), '项目根的调试链接应保持不变');
});
