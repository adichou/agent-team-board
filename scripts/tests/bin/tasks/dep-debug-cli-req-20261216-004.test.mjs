// REQ-20261216-004 依赖库本地调试模式的 Agent 接口与机制命令（SC-06～SC-11）：
// atb deps list / atb deps debug 经 mock agent 在内存世界跑真实 CLI；npm / swift 机制命令在命令
// 边界用替身装配（外部工具的行为模拟：--no-save 安装落符号链接、无参数 install 恢复普通目录），
// 清单文件、任务设置与 node_modules 链接态用 lite-fs 独立观测。
// 实现前红灯：atb 尚无 deps 命令（未知命令退出 1）——SC-06 红在 deps list 不存在，
// SC-07～SC-09 红在 deps debug 不存在，SC-10 红在 SwiftPM / xcode 清单通道缺失，SC-11 红在
// swift package edit 联调通道缺失。护栏（settings.json 无 depDebug 时不变化）不登记。
// BUG-20261217-027 修订（2026-12-18 分析轮）：debug 显示口径改为只认磁盘（保存的设置不再参与
// 显示），SC-06 预置 node_modules/demo-lib 本地链接使 debug=true 继续取自磁盘事实；其余用例的
// 断言对象是保存落盘值或磁盘事实，不受影响。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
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
import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// SwiftPM 清单样例（url 声明 + path 声明各一；注释剔除后解析，库名取 url 末段去 .git）。
const f_DEMO_PACKAGE_SWIFT = [
  '// swift-tools-version:5.9',
  'import PackageDescription',
  '',
  'let package = Package(',
  '    name: "demo-app",',
  '    dependencies: [',
  '        .package(url: "https://github.com/example/demo-kit.git", from: "1.0.0"),',
  '        .package(path: "../LocalKit"),',
  '    ],',
  ')',
].join('\n') + '\n';

// 私有：装配 npm 命令替身——install --no-save <目录> 与无参数 install 可配置退出码；成功时按真实
// npm 行为落效果（前者把 node_modules/<库名> 换成指向开发目录的符号链接，后者把链接换回普通目录），
// 其余 argv 一律失败。每次调用记进共享账本 calls（argv、cwd）供机制命令契约断言。
function f_installNpm(projectRoot, calls, { installStatus = 0, restoreStatus = 0 } = {}) {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, ctx) {
      calls.push({ argv: [...argv], cwd: ctx && ctx.options ? String(ctx.options.cwd ?? '') : '' });
      const joined = argv.join(' ');
      if (/^install --no-save /.test(joined)) {
        const linkPath = `${projectRoot}/node_modules/${path.basename(argv[argv.length - 1])}`;
        if (installStatus === 0) {
          fs.mkdirSync(path.dirname(linkPath), { recursive: true });
          fs.rmSync(linkPath, { recursive: true, force: true });
          fs.symlinkSync(argv[argv.length - 1], linkPath, 'dir');
        }
        return { status: installStatus, stdout: installStatus === 0 ? 'added 1 package\n' : '', stderr: installStatus === 0 ? '' : 'npm error 样例世界模拟安装失败\n' };
      }
      if (joined === 'install') {
        const linkPath = `${projectRoot}/node_modules/demo-lib`;
        if (restoreStatus === 0) {
          fs.rmSync(linkPath, { recursive: true, force: true });
          fs.mkdirSync(linkPath, { recursive: true });
          fs.writeFileSync(`${linkPath}/package.json`, JSON.stringify({ name: 'demo-lib', version: '1.0.0' }));
        }
        return { status: restoreStatus, stdout: restoreStatus === 0 ? 'changed 1 package\n' : '', stderr: restoreStatus === 0 ? '' : 'npm error 样例世界模拟恢复失败\n' };
      }
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm install --no-save <目录> 与 npm install\n' };
    },
  });
}

// 私有：装配 swift 命令替身——package edit / package end-edit 可配置退出码，其余 argv 一律失败；
// 调用记进共享账本供命令契约断言（swift 本身不落文件效果，联调状态由命令退出码承载）。
function f_installSwift(calls, { status = 0 } = {}) {
  mgr.t_defineUserCommand('swift', {
    i_runSync(argv) {
      calls.push({ argv: [...argv] });
      const joined = argv.join(' ');
      if (/^package (edit|end-edit) /.test(joined)) {
        return { status, stdout: status === 0 ? '' : '', stderr: status === 0 ? '' : 'swift error 样例世界模拟失败\n' };
      }
      return { status: 1, stdout: '', stderr: '样例世界只装配了 swift package edit / end-edit\n' };
    },
  });
}

// 私有：装配独立项目世界（看板目录 + 可选清单 / 父目录开发目录 / 任务设置 / 预置链接态），返回
// Agent、npm / swift 调用账本与各路径。settings 传函数时以父目录为入参现算（父目录路径在世界内生成）。
// 清单、任务设置与链接属测试夹具装配（内存卷样例世界），不是看板应用数据直写。
function f_world(t, {
  dependencies = null,      // package.json dependencies（null = 项目无 package.json）
  libs = [],                // [{ name, file: 'package.json' | 'Package.swift' | null }] 父目录下的检出目录
  packageSwift = null,      // 项目根 Package.swift 内容
  xcodeproj = false,        // 仅检出 xcode 工程（demo.xcodeproj 目录，无任何清单）
  settings = null,          // 任务设置种子对象或 (libsDir) => 对象
  linked = false,           // 预置 node_modules/demo-lib 为指向开发目录的符号链接（调试态前置）
  npm = null,               // { installStatus, restoreStatus } → 注册 npm 替身
  swiftCmd = null,          // { status } → 注册 swift 替身
} = {}) {
  // 同用例多世界时先交还上一卷再建新卷（SC-10 三个世界；未 mock 时为安全空操作）——lite-fs
  // 内存实现未覆盖 mkdtempSync，上一卷未交还就建卷会报「未覆盖根内操作」。
  fs.t_unmock();
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dep-debug-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_LIBS = `${f_ROOT}-libs`;
  t.after(() => {
    fs.rmSync(f_ROOT, { recursive: true, force: true });
    fs.rmSync(f_LIBS, { recursive: true, force: true });
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
  });
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261222-018）：工作区布局下依赖
  // 在存放根 node_modules 链接里，清单不含该链接会被内存卷遮住，依赖检查误报缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const npmCalls = [];
  const swiftCalls = [];
  if (npm) f_installNpm(f_ROOT, npmCalls, npm);
  if (swiftCmd) f_installSwift(swiftCalls, swiftCmd);
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  if (dependencies) {
    fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies }, null, 2)}\n`);
    // 锁文件用真实 npm lockfileVersion 3 形状（与清单一致）；--no-save 联调不应改动它。
    fs.writeFileSync(`${f_ROOT}/package-lock.json`, `${JSON.stringify({
      name: 'demo', version: '1.0.0', lockfileVersion: 3,
      packages: { '': { name: 'demo', version: '1.0.0', dependencies }, ...Object.fromEntries(Object.entries(dependencies).map(([n, v]) => [`node_modules/${n}`, { version: v }])) },
    }, null, 2)}\n`);
  }
  if (packageSwift) fs.writeFileSync(`${f_ROOT}/Package.swift`, packageSwift);
  if (xcodeproj) fs.mkdirSync(`${f_ROOT}/demo.xcodeproj`, { recursive: true });
  for (const lib of libs) {
    const dir = `${f_LIBS}/${lib.name}`;
    fs.mkdirSync(dir, { recursive: true });
    if (lib.file === 'package.json') fs.writeFileSync(`${dir}/package.json`, JSON.stringify({ name: lib.name, version: '1.0.0' }));
    if (lib.file === 'Package.swift') fs.writeFileSync(`${dir}/Package.swift`, '// swift-tools-version:5.9\n');
  }
  const settingsValue = typeof settings === 'function' ? settings(f_LIBS) : settings;
  if (settingsValue) fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify(settingsValue));
  if (linked) {
    fs.mkdirSync(`${f_ROOT}/node_modules`, { recursive: true });
    fs.symlinkSync(`${f_LIBS}/demo-lib`, `${f_ROOT}/node_modules/demo-lib`, 'dir');
  }
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore']);
  git.i_run(['commit', '-m', 'chore: 测试基线 REQ-20261216-004']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), f_ROOT, f_BOARD, f_LIBS, npmCalls, swiftCalls };
}

// 私有：断言消息里只放可打印净化后的输出尾部（CLI 用法输出含控制字节会卡报告器，同既有用例口径）。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 200);
}

/** 场景：atb deps list 输出依赖清单、开发目录识别与调试开关状态（SC-06）——--json 与
 * GET /api/dep-debug/list 同构。实现前红灯：atb 尚无 deps 命令（未知命令退出 1）。
 * 输入：package.json 声明 demo-lib、diff 两依赖；父目录下 demo-lib 有同名开发目录（含 package.json）、
 * diff 只有同名空目录（缺 package.json 不算开发目录）；node_modules/demo-lib 是指向开发目录的
 * 本地链接（调试态前置）；任务设置预置 demo-lib 开关 true（意图留痕）。
 * 修订（BUG-20261217-027）：debug 显示改为只认磁盘（保存的设置不再参与显示），预置本地链接使
 * demo-lib 的 debug=true 继续取自磁盘事实，断言与预期不变。
 * 操作：agent 终端执行 atb deps list --json。
 * 预期：命令成功（退出码 0）且输出可解析 JSON。
 * 预期 2：stacks 为 ['node']、xcodeOnly 为 false。
 * 预期 3：deps 按清单声明顺序输出两库：demo-lib 识别到开发目录且 debug true（目录是链接）；
 * diff devDir null、debug false。
 * 单号：REQ-20261216-004（SPEC-03 / SPEC-08）
 */
test('SC-06 atb deps list 输出清单与调试状态', async function testDepsListReportsDevDirsAndDebugState(t) {
  // 输入：两依赖 + 一识别一未识别的世界 + 预置本地链接与开关 true（BUG-20261217-027 起补预置链接）
  const w = f_world(t, {
    dependencies: { 'demo-lib': '1.0.0', diff: '9.0.0' },
    libs: [{ name: 'demo-lib', file: 'package.json' }, { name: 'diff', file: null }],
    linked: true,
  });
  fs.writeFileSync(`${w.f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ depDebug: { parentDir: w.f_LIBS, deps: { 'demo-lib': true } } }));
  const r = await w.agent.run(['deps', 'list', '--json']);

  // 预期 1：命令成功且输出 JSON
  assert.equal(r.code, 0, `atb deps list --json 应成功：${f_tail(r.err || r.out)}`);
  const view = JSON.parse(r.out.trim());

  // 预期 2：栈检出与 xcodeOnly
  assert.deepEqual(view.stacks, ['node'], `应检出 node 栈，实得：${JSON.stringify(view.stacks)}`);
  assert.equal(view.xcodeOnly, false, '普通 Node 项目 xcodeOnly 应为 false');

  // 预期 3：逐库识别与开关状态（清单声明顺序）
  assert.deepEqual(view.deps, [
    { name: 'demo-lib', stack: 'node', devDir: `${w.f_LIBS}/demo-lib`, debug: true },
    { name: 'diff', stack: 'node', devDir: null, debug: false },
  ], `deps 应含两库且识别与开关正确，实得：${JSON.stringify(view.deps)}`);
});

/** 场景：atb deps debug --on 打开调试模式（SC-07）——执行 npm install --no-save、开关落盘 true、
 * 清单与锁文件不变、重复打开幂等。实现前红灯：deps 命令不存在。
 * 输入：package.json 声明 demo-lib；父目录有同名开发目录；任务设置父目录已配置、开关未记录；
 * npm 替身 install --no-save 成功（落符号链接，模拟真实 npm 效果）。
 * 操作：deps debug demo-lib --on 两次，独立观测 node_modules、设置文件与清单字节。
 * 预期：首次执行退出码 0。
 * 预期 2：恰好一次 npm 调用，argv 为 install --no-save <开发目录>。
 * 预期 3：node_modules/demo-lib 为符号链接（替身按真实 npm 行为落链接）。
 * 预期 4：任务设置 deps['demo-lib'] 落盘 true；package.json 与 package-lock.json 逐字节不变。
 * 预期 5：重复打开幂等——再次执行成功且开关仍为 true。
 * 单号：REQ-20261216-004（SPEC-05 / SPEC-08 / SPEC-09）
 */
test('SC-07 atb deps debug --on 打开调试并落盘', async function testDepsDebugOnLinksLocalDevDir(t) {
  // 输入：单依赖世界 + npm 替身（--no-save 成功）；基线清单字节
  const w = f_world(t, {
    dependencies: { 'demo-lib': '1.0.0' },
    libs: [{ name: 'demo-lib', file: 'package.json' }],
    npm: { installStatus: 0 },
  });
  fs.writeFileSync(`${w.f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ depDebug: { parentDir: w.f_LIBS, deps: {} } }));
  const pkgBefore = fs.readFileSync(`${w.f_ROOT}/package.json`, 'utf8');
  const lockBefore = fs.readFileSync(`${w.f_ROOT}/package-lock.json`, 'utf8');
  const r = await w.agent.run(['deps', 'debug', 'demo-lib', '--on']);

  // 预期 1：成功退出
  assert.equal(r.code, 0, `打开调试应成功：${f_tail(r.err || r.out)}`);

  // 预期 2：机制命令契约
  assert.equal(w.npmCalls.length, 1, `应恰好一次 npm 调用，实际：${JSON.stringify(w.npmCalls)}`);
  assert.match(w.npmCalls[0].argv.join(' '), /^install --no-save/, `应执行 npm install --no-save，实得：${JSON.stringify(w.npmCalls[0].argv)}`);
  assert.ok(w.npmCalls[0].argv.includes(`${w.f_LIBS}/demo-lib`), `应把开发目录传给 npm，实得：${JSON.stringify(w.npmCalls[0].argv)}`);

  // 预期 3：node_modules 为本地符号链接（替身按真实 npm 行为落链接）
  assert.equal(fs.lstatSync(`${w.f_ROOT}/node_modules/demo-lib`).isSymbolicLink(), true, 'node_modules/demo-lib 应为指向开发目录的符号链接');

  // 预期 4：开关落盘 true、清单与锁文件逐字节不变
  const settings = JSON.parse(fs.readFileSync(`${w.f_BOARD}/runtime/tasks/settings.json`, 'utf8'));
  assert.equal(settings.depDebug.deps['demo-lib'], true, `开关应落盘 true，实得：${JSON.stringify(settings.depDebug)}`);
  assert.equal(fs.readFileSync(`${w.f_ROOT}/package.json`, 'utf8'), pkgBefore, 'package.json 应逐字节不变（--no-save 口径）');
  assert.equal(fs.readFileSync(`${w.f_ROOT}/package-lock.json`, 'utf8'), lockBefore, 'package-lock.json 应逐字节不变（--no-save 口径）');

  // 预期 5：重复打开幂等
  const again = await w.agent.run(['deps', 'debug', 'demo-lib', '--on']);
  assert.equal(again.code, 0, `重复打开应幂等成功：${f_tail(again.err || again.out)}`);
  const after = JSON.parse(fs.readFileSync(`${w.f_BOARD}/runtime/tasks/settings.json`, 'utf8'));
  assert.equal(after.depDebug.deps['demo-lib'], true, `重复打开后开关仍应为 true，实得：${JSON.stringify(after.depDebug)}`);
});

/** 场景：atb deps debug --off 关闭调试恢复 npm 版本（SC-08）——执行无参数 npm install、链接换回
 * 普通目录、开关落盘 false。实现前红灯：deps 命令不存在。
 * 输入：调试态世界（任务设置 deps['demo-lib']=true 且 node_modules/demo-lib 已是符号链接）；
 * npm 替身无参数 install 成功（把链接换回普通目录，模拟真实 npm 恢复行为）。
 * 操作：deps debug demo-lib --off，独立观测 npm 账本、链接态、设置与清单字节。
 * 预期：退出码 0。
 * 预期 2：恰好一次 npm 调用且 argv 为无参数 install。
 * 预期 3：node_modules/demo-lib 不再是符号链接（恢复 npm 安装目录）。
 * 预期 4：任务设置 deps['demo-lib'] 落盘 false；package.json 逐字节不变。
 * 单号：REQ-20261216-004（SPEC-06 / SPEC-08）
 */
test('SC-08 atb deps debug --off 关闭恢复 npm 版本', async function testDepsDebugOffRestoresRegistryVersion(t) {
  // 输入：调试态世界 + npm 替身（恢复成功）；基线清单字节
  const w = f_world(t, {
    dependencies: { 'demo-lib': '1.0.0' },
    libs: [{ name: 'demo-lib', file: 'package.json' }],
    settings: (libsDir) => ({ depDebug: { parentDir: libsDir, deps: { 'demo-lib': true } } }),
    linked: true,
    npm: { restoreStatus: 0 },
  });
  const pkgBefore = fs.readFileSync(`${w.f_ROOT}/package.json`, 'utf8');
  assert.equal(fs.lstatSync(`${w.f_ROOT}/node_modules/demo-lib`).isSymbolicLink(), true, '装配：初始应为本地链接（调试态前置）');
  const r = await w.agent.run(['deps', 'debug', 'demo-lib', '--off']);

  // 预期 1：成功退出
  assert.equal(r.code, 0, `关闭调试应成功：${f_tail(r.err || r.out)}`);

  // 预期 2：恢复命令契约（无参数 npm install，仓库「//」登记的恢复口径）
  assert.equal(w.npmCalls.length, 1, `应恰好一次 npm 调用，实际：${JSON.stringify(w.npmCalls)}`);
  assert.equal(w.npmCalls[0].argv.join(' '), 'install', `恢复应执行无参数 npm install，实得：${JSON.stringify(w.npmCalls[0].argv)}`);

  // 预期 3：链接换回 npm 安装目录
  assert.equal(fs.lstatSync(`${w.f_ROOT}/node_modules/demo-lib`).isSymbolicLink(), false, '关闭后 node_modules/demo-lib 不应再是符号链接');

  // 预期 4：开关落盘 false、清单不变
  const settings = JSON.parse(fs.readFileSync(`${w.f_BOARD}/runtime/tasks/settings.json`, 'utf8'));
  assert.equal(settings.depDebug.deps['demo-lib'], false, `关闭后开关应落盘 false，实得：${JSON.stringify(settings.depDebug)}`);
  assert.equal(fs.readFileSync(`${w.f_ROOT}/package.json`, 'utf8'), pkgBefore, 'package.json 应逐字节不变');
});

/** 场景：打开调试失败不置位、未声明库被拒（SC-09）——机制命令非 0 时开关保持关闭、不产生链接；
 * 库不在清单时拒绝并点名库名。实现前红灯：deps 命令不存在（报错文本不含库名与「失败」口径）。
 * 输入：npm 替身 install --no-save 配置为失败（退出码 1）；同一世界追加未声明库 ghost-lib 的开关请求。
 * 操作：deps debug demo-lib --on（失败）→ deps debug ghost-lib --on（未声明）→ 读设置与链接态。
 * 预期：demo-lib 打开非 0 退出，说明含库名与「失败」。
 * 预期 2：开关未置位（无 true 记录）、无本地链接产生。
 * 预期 3：ghost-lib 非声明库被拒（非 0 退出），说明点名 ghost-lib。
 * 单号：REQ-20261216-004（SPEC-05 / SPEC-08）
 */
test('SC-09 打开失败不置位且未声明库被拒', async function testDepsDebugOnFailureKeepsStateOff(t) {
  // 输入：npm 替身安装失败的世界
  const w = f_world(t, {
    dependencies: { 'demo-lib': '1.0.0' },
    libs: [{ name: 'demo-lib', file: 'package.json' }],
    settings: (libsDir) => ({ depDebug: { parentDir: libsDir, deps: {} } }),
    npm: { installStatus: 1 },
  });

  // 场景一：机制命令失败
  const r = await w.agent.run(['deps', 'debug', 'demo-lib', '--on']);
  // 预期 1：非 0 退出且失败说明点名库名与「失败」（实现前红灯：未知命令文本不含这两要素）
  assert.notEqual(r.code, 0, 'npm 安装失败时打开应非 0 退出');
  const message = `${r.err}\n${r.out}`;
  assert.match(message, /demo-lib/, `失败说明应点名库名：${f_tail(message)}`);
  assert.match(message, /失败/, `失败说明应含「失败」字样：${f_tail(message)}`);

  // 预期 2：开关未置位、无链接产生
  const settings = JSON.parse(fs.readFileSync(`${w.f_BOARD}/runtime/tasks/settings.json`, 'utf8'));
  assert.notEqual(settings.depDebug.deps['demo-lib'], true, `失败后开关不得置位 true，实得：${JSON.stringify(settings.depDebug)}`);
  const linkExists = (() => {
    try { return fs.lstatSync(`${w.f_ROOT}/node_modules/demo-lib`).isSymbolicLink(); } catch { return false; }
  })();
  assert.equal(linkExists, false, '失败后不应产生本地链接');

  // 场景二：未声明库被拒
  const ghost = await w.agent.run(['deps', 'debug', 'ghost-lib', '--on']);
  // 预期 3：非 0 退出且说明点名 ghost-lib
  assert.notEqual(ghost.code, 0, '未声明库应被拒绝');
  assert.match(`${ghost.err}\n${ghost.out}`, /ghost-lib/, `拒绝说明应点名库名：${f_tail(ghost.err || ghost.out)}`);
});

/** 场景：SwiftPM 与 xcode 项目的清单识别通道（SC-10）——Package.swift 的 url 声明解析入库、path
 * 声明排除；仅 xcode 工程显示不支持；无任何清单提示未识别技术栈。实现前红灯：deps 命令不存在。
 * 输入：三个世界——① Package.swift（url 声明 demo-kit + path 声明 LocalKit），父目录有 demo-kit
 * 开发目录（含 Package.swift）；② 仅 demo.xcodeproj 工程；③ 无任何清单。
 * 操作：分别 atb deps list --json。
 * 预期：① stacks ['swiftpm']，deps 仅 demo-kit（path 声明排除）且识别到开发目录。
 * 预期 2：② stacks 空、xcodeOnly true、deps 空。
 * 预期 3：③ stacks 空、xcodeOnly false、deps 空。
 * 单号：REQ-20261216-004（SPEC-04 / SPEC-08 / SPEC-09）
 */
test('SC-10 deps list 识别 SwiftPM 与 xcode 边界', async function testDepsListSwiftPackagesAndXcodeUnsupported(t) {
  // 世界①：SwiftPM 项目
  const swiftWorld = f_world(t, {
    packageSwift: f_DEMO_PACKAGE_SWIFT,
    libs: [{ name: 'demo-kit', file: 'Package.swift' }],
  });
  fs.writeFileSync(`${swiftWorld.f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ depDebug: { parentDir: swiftWorld.f_LIBS, deps: {} } }));
  const swiftView = await swiftWorld.agent.run(['deps', 'list', '--json']);
  // 预期 1：url 声明入库、path 声明排除（实现前红灯：未知命令）
  assert.equal(swiftView.code, 0, `SwiftPM 项目 deps list 应成功：${f_tail(swiftView.err || swiftView.out)}`);
  const swiftParsed = JSON.parse(swiftView.out.trim());
  assert.deepEqual(swiftParsed.stacks, ['swiftpm'], `应检出 swiftpm 栈，实得：${JSON.stringify(swiftParsed.stacks)}`);
  assert.deepEqual(swiftParsed.deps, [
    { name: 'demo-kit', stack: 'swiftpm', devDir: `${swiftWorld.f_LIBS}/demo-kit`, debug: false },
  ], `url 声明应入库且 path 声明排除，实得：${JSON.stringify(swiftParsed.deps)}`);

  // 世界②：仅 xcode 工程
  const xcodeWorld = f_world(t, { xcodeproj: true });
  const xcodeView = await xcodeWorld.agent.run(['deps', 'list', '--json']);
  // 预期 2：xcode 项目标记不支持
  assert.equal(xcodeView.code, 0, `xcode 项目 deps list 应成功：${f_tail(xcodeView.err || xcodeView.out)}`);
  const xcodeParsed = JSON.parse(xcodeView.out.trim());
  assert.deepEqual(xcodeParsed.stacks, [], `xcode 项目 stacks 应为空，实得：${JSON.stringify(xcodeParsed.stacks)}`);
  assert.equal(xcodeParsed.xcodeOnly, true, '仅 xcode 工程时 xcodeOnly 应为 true');
  assert.deepEqual(xcodeParsed.deps, [], 'xcode 项目不应有可调试清单');

  // 世界③：无任何清单
  const bareWorld = f_world(t, {});
  const bareView = await bareWorld.agent.run(['deps', 'list', '--json']);
  // 预期 3：未识别技术栈
  assert.equal(bareView.code, 0, `无清单项目 deps list 应成功：${f_tail(bareView.err || bareView.out)}`);
  const bareParsed = JSON.parse(bareView.out.trim());
  assert.deepEqual(bareParsed.stacks, [], `无清单项目 stacks 应为空，实得：${JSON.stringify(bareParsed.stacks)}`);
  assert.equal(bareParsed.xcodeOnly, false, '无清单项目 xcodeOnly 应为 false');
  assert.deepEqual(bareParsed.deps, [], '无清单项目 deps 应为空');
});

/** 场景：SwiftPM 库的调试开关走 swift package 联调（SC-11）——打开执行 swift package edit
 * --path、关闭执行 swift package end-edit，Package.swift 逐字节不变、开关落盘。实现前红灯：
 * deps 命令不存在。
 * 输入：Package.swift 项目（url 声明 demo-kit）；父目录有 demo-kit 开发目录（含 Package.swift）；
 * swift 替身 edit / end-edit 成功。
 * 操作：deps debug demo-kit --on → 读设置与清单字节 → deps debug demo-kit --off → 复读。
 * 预期：打开成功，swift 账本首次调用为 package edit demo-kit --path <开发目录>。
 * 预期 2：开关落盘 true，Package.swift 逐字节不变。
 * 预期 3：关闭成功，swift 账本第二次调用为 package end-edit demo-kit，开关落盘 false。
 * 单号：REQ-20261216-004（SPEC-07 / SPEC-08）
 */
test('SC-11 SwiftPM 调试开关走 swift package 联调', async function testDepsDebugSwiftEditToggles(t) {
  // 输入：SwiftPM 世界 + swift 替身；基线清单字节
  const w = f_world(t, {
    packageSwift: f_DEMO_PACKAGE_SWIFT,
    libs: [{ name: 'demo-kit', file: 'Package.swift' }],
    settings: (libsDir) => ({ depDebug: { parentDir: libsDir, deps: {} } }),
    swiftCmd: { status: 0 },
  });
  const manifestBefore = fs.readFileSync(`${w.f_ROOT}/Package.swift`, 'utf8');
  const on = await w.agent.run(['deps', 'debug', 'demo-kit', '--on']);

  // 预期 1：打开成功且命令契约正确
  assert.equal(on.code, 0, `SwiftPM 打开调试应成功：${f_tail(on.err || on.out)}`);
  assert.equal(w.swiftCalls.length, 1, `应恰好一次 swift 调用，实际：${JSON.stringify(w.swiftCalls)}`);
  assert.equal(w.swiftCalls[0].argv.join(' '), `package edit demo-kit --path ${w.f_LIBS}/demo-kit`, `应执行 swift package edit --path，实得：${JSON.stringify(w.swiftCalls[0].argv)}`);

  // 预期 2：开关落盘 true、清单不变
  const settingsOn = JSON.parse(fs.readFileSync(`${w.f_BOARD}/runtime/tasks/settings.json`, 'utf8'));
  assert.equal(settingsOn.depDebug.deps['demo-kit'], true, `打开后开关应落盘 true，实得：${JSON.stringify(settingsOn.depDebug)}`);
  assert.equal(fs.readFileSync(`${w.f_ROOT}/Package.swift`, 'utf8'), manifestBefore, 'Package.swift 应逐字节不变');

  // 预期 3：关闭契约与落盘
  const off = await w.agent.run(['deps', 'debug', 'demo-kit', '--off']);
  assert.equal(off.code, 0, `SwiftPM 关闭调试应成功：${f_tail(off.err || off.out)}`);
  assert.equal(w.swiftCalls.length, 2, `应恰好两次 swift 调用，实际：${JSON.stringify(w.swiftCalls)}`);
  assert.equal(w.swiftCalls[1].argv.join(' '), 'package end-edit demo-kit', `应执行 swift package end-edit，实得：${JSON.stringify(w.swiftCalls[1].argv)}`);
  const settingsOff = JSON.parse(fs.readFileSync(`${w.f_BOARD}/runtime/tasks/settings.json`, 'utf8'));
  assert.equal(settingsOff.depDebug.deps['demo-kit'], false, `关闭后开关应落盘 false，实得：${JSON.stringify(settingsOff.depDebug)}`);
});
