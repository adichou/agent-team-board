// BUG-20261217-020 依赖库调试模式关不掉（SC-01～SC-03）：node_modules/<库名> 是以 file: 写法
// 装入的本地链接时，关闭动作只跑无参数 npm install 解不开链接，开关却显示已关闭。
// 用例经 mock agent 在内存世界跑真实 CLI；npm 机制命令在命令边界用替身装配，替身按真实 npm
// 行为落效果（2026-12-17 临时目录实测，npm 10.9）：链接由 file: 写法装入、锁文件留有 link 条目时，
// 无参数 install 保留链接，npm update <库名> 才换回普通目录。清单、任务设置与链接态用 lite-fs
// 独立观测。
// 实现前红灯：SC-01 红在关闭后链接仍在且只调用了一次 npm；SC-02 红在关闭照样成功并落盘 false；
// SC-03 红在清单把「链接还在、设置记为关闭」的库报成 debug false。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LIB = 'demo-lib';

// 私有：装配 npm 命令替身——按真实 npm 行为落效果，效果可逐命令配置：
// - install --no-save <目录>：把 node_modules/demo-lib 换成指向该目录的符号链接；
// - 无参数 install：keepLink 为 true 时原样保留已有链接（file: 写法装入 + 锁文件 link 条目的实测
//   行为），否则把链接换回普通目录；
// - update demo-lib：keepLink 为 true 时同样保留链接，否则换回普通目录。
// 其余 argv 一律失败。每次调用记进账本 calls（argv）供机制命令契约断言。
function f_installNpm(projectRoot, calls, { installKeepLink = true, updateKeepLink = false } = {}) {
  const linkPath = `${projectRoot}/node_modules/${f_LIB}`;
  const restoreDir = () => {
    fs.rmSync(linkPath, { recursive: true, force: true });
    fs.mkdirSync(linkPath, { recursive: true });
    fs.writeFileSync(`${linkPath}/package.json`, JSON.stringify({ name: f_LIB, version: '1.0.0' }));
  };
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      calls.push({ argv: [...argv] });
      const joined = argv.join(' ');
      if (/^install --no-save /.test(joined)) {
        fs.mkdirSync(path.dirname(linkPath), { recursive: true });
        fs.rmSync(linkPath, { recursive: true, force: true });
        fs.symlinkSync(argv[argv.length - 1], linkPath, 'dir');
        return { status: 0, stdout: 'added 1 package\n', stderr: '' };
      }
      if (joined === 'install') {
        if (!installKeepLink) restoreDir();
        return { status: 0, stdout: 'up to date\n', stderr: '' };
      }
      if (joined === `update ${f_LIB}`) {
        if (!updateKeepLink) restoreDir();
        return { status: 0, stdout: 'updated 1 package\n', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm install --no-save <目录>、npm install 与 npm update demo-lib\n' };
    },
  });
}

// 私有：装配独立项目世界（看板目录 + 清单 + 父目录开发目录 + 任务设置 + node_modules/demo-lib
// 本地链接）并注册 npm 替身，返回 Agent、npm 调用账本与项目根。清单、任务设置与链接属测试夹具
// 装配（内存卷样例世界），不是看板应用数据直写。
function f_world(t, { debugSetting, npm }) {
  // 同用例多世界时先交还上一卷再建新卷（未 mock 时为安全空操作）——lite-fs 内存实现未覆盖
  // mkdtempSync，上一卷未交还就建卷会报「未覆盖根内操作」。
  fs.t_unmock();
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dep-debug-link-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_LIBS = `${f_ROOT}-libs`;
  t.after(() => {
    fs.rmSync(f_ROOT, { recursive: true, force: true });
    fs.rmSync(f_LIBS, { recursive: true, force: true });
    mgr.command('git').t_onRun(null);
    mgr.command('node').t_onRun(null);
    mgr.command('npm').t_onRun(null);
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
  if (npm) f_installNpm(f_ROOT, npmCalls, npm);
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: { [f_LIB]: '1.0.0' } }, null, 2)}\n`);
  fs.mkdirSync(`${f_LIBS}/${f_LIB}`, { recursive: true });
  fs.writeFileSync(`${f_LIBS}/${f_LIB}/package.json`, JSON.stringify({ name: f_LIB, version: '1.0.0' }));
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ depDebug: { parentDir: f_LIBS, deps: { [f_LIB]: debugSetting } } }));
  fs.mkdirSync(`${f_ROOT}/node_modules`, { recursive: true });
  fs.symlinkSync(`${f_LIBS}/${f_LIB}`, `${f_ROOT}/node_modules/${f_LIB}`, 'dir');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), f_ROOT, f_BOARD, f_LIBS, npmCalls };
}

// 私有：断言消息里只放可打印净化后的输出尾部（CLI 用法输出含控制字节会卡报告器，同既有用例口径）。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 200);
}

// 私有：node_modules/demo-lib 当前是否为符号链接（不存在按非链接）。
function f_isLinked(w) {
  try { return fs.lstatSync(`${w.f_ROOT}/node_modules/${f_LIB}`).isSymbolicLink(); } catch { return false; }
}

// 私有：读任务设置里 demo-lib 的开关记录。
function f_debugSetting(w) {
  return JSON.parse(fs.readFileSync(`${w.f_BOARD}/runtime/tasks/settings.json`, 'utf8')).depDebug.deps[f_LIB];
}

/** 场景：链接由 file: 写法装入后执行关闭，恢复为 npm 安装的普通目录（SC-01）——无参数
 * npm install 保留了链接时，关闭动作必须把它真正换回来，再落盘关闭。实现前红灯：关闭后链接仍在，
 * 且只调用了一次 npm。
 * 输入：package.json 声明 demo-lib 1.0.0；父目录有同名开发目录；node_modules/demo-lib 已是指向
 * 开发目录的符号链接；任务设置 deps['demo-lib']=true；npm 替身无参数 install 保留链接、
 * update demo-lib 换回普通目录（真实 npm 实测行为）。
 * 操作：agent 终端执行 atb deps debug demo-lib --off，独立观测 npm 账本、链接态、设置与清单字节。
 * 预期：命令成功（退出码 0）。
 * 预期 2：node_modules/demo-lib 不再是符号链接。
 * 预期 3：先执行无参数 install；链接仍在时再执行 update demo-lib（恰好这两次 npm 调用）。
 * 预期 4：任务设置 deps['demo-lib'] 落盘 false；package.json 逐字节不变。
 * 单号：BUG-20261217-020（EXPECT-01）
 */
test('SC-01 file 写法装入的链接在关闭后恢复为 npm 版本', async function testDepsDebugOffRepairsLinkKeptByPlainInstall(t) {
  // 输入：调试态世界（链接 + 设置 true）+ npm 替身（install 保留链接、update 恢复）；基线清单字节
  const w = f_world(t, { debugSetting: true, npm: { installKeepLink: true, updateKeepLink: false } });
  const pkgBefore = fs.readFileSync(`${w.f_ROOT}/package.json`, 'utf8');
  assert.equal(f_isLinked(w), true, '装配：初始 node_modules/demo-lib 应为本地链接（调试态前置）');
  const r = await w.agent.run(['deps', 'debug', f_LIB, '--off']);

  // 预期 1：成功退出
  assert.equal(r.code, 0, `关闭调试应成功：${f_tail(r.err || r.out)}`);

  // 预期 2：链接真正换回 npm 安装目录
  assert.equal(f_isLinked(w), false, '关闭后 node_modules/demo-lib 不应再是符号链接');

  // 预期 3：机制命令契约——先无参数 install，链接仍在时再 update demo-lib
  assert.deepEqual(w.npmCalls.map((c) => c.argv.join(' ')), ['install', `update ${f_LIB}`], `应先 install 再 update ${f_LIB}，实得：${JSON.stringify(w.npmCalls)}`);

  // 预期 4：开关落盘 false、清单不变
  assert.equal(f_debugSetting(w), false, `关闭后开关应落盘 false，实得：${f_debugSetting(w)}`);
  assert.equal(fs.readFileSync(`${w.f_ROOT}/package.json`, 'utf8'), pkgBefore, 'package.json 应逐字节不变');
});

/** 场景：关闭动作结束仍检测到本地链接时以失败说明拒绝（SC-02）——不落盘关闭、不显示「已关闭」。
 * 实现前红灯：关闭照样成功退出并落盘 false。
 * 输入：同 SC-01 的调试态世界；npm 替身 install 与 update demo-lib 都成功退出但都保留链接。
 * 操作：atb deps debug demo-lib --off，独立观测退出码、输出、链接态与设置。
 * 预期：非 0 退出，说明含库名、含「失败」、含手动恢复办法。
 * 预期 2：输出不含「已关闭」。
 * 预期 3：任务设置 deps['demo-lib'] 仍为 true（开关保持原状）。
 * 单号：BUG-20261217-020（EXPECT-03）
 */
test('SC-02 关闭后链接仍在时以失败说明拒绝', async function testDepsDebugOffFailsWhenLinkRemains(t) {
  // 输入：npm 替身两条命令都保留链接
  const w = f_world(t, { debugSetting: true, npm: { installKeepLink: true, updateKeepLink: true } });
  const r = await w.agent.run(['deps', 'debug', f_LIB, '--off']);
  const message = `${r.err}\n${r.out}`;

  // 预期 1：非 0 退出且说明点名库名、含「失败」与手动恢复办法
  assert.notEqual(r.code, 0, '链接仍在时关闭应非 0 退出');
  assert.match(message, new RegExp(f_LIB), `失败说明应点名库名：${f_tail(message)}`);
  assert.match(message, /失败/, `失败说明应含「失败」字样：${f_tail(message)}`);
  assert.match(message, /npm install demo-lib@/, `失败说明应给出手动恢复办法：${f_tail(message)}`);

  // 预期 2：不出现「已关闭」
  assert.doesNotMatch(message, /已关闭/, `链接未解除时不得提示已关闭：${f_tail(message)}`);

  // 预期 3：开关保持原状（仍为 true），链接事实也仍在
  assert.equal(f_debugSetting(w), true, `关闭失败后开关应保持 true，实得：${f_debugSetting(w)}`);
  assert.equal(f_isLinked(w), true, '装配事实：链接应仍在（替身两条命令都保留链接）');
});

/** 场景：链接还在、任务设置却记为关闭时，清单按真实状态报为调试中（SC-03）——界面据此显示
 * 打开，用户有可点的入口再关一次。实现前红灯：清单报 debug false。
 * 输入：node_modules/demo-lib 是本地链接；任务设置 deps['demo-lib']=false。
 * 操作：agent 终端执行 atb deps list --json。
 * 预期：命令成功（退出码 0）且输出可解析 JSON。
 * 预期 2：deps 恰为 demo-lib 一项，debug 为 true。
 * 单号：BUG-20261217-020（EXPECT-02）
 */
test('SC-03 链接仍在而设置记为关闭时清单报为调试中', async function testDepsListReportsLinkedDepAsDebugOn(t) {
  // 输入：链接在、设置 false 的世界（不触发任何 npm 命令）
  const w = f_world(t, { debugSetting: false, npm: null });
  const r = await w.agent.run(['deps', 'list', '--json']);

  // 预期 1：命令成功且输出 JSON
  assert.equal(r.code, 0, `atb deps list --json 应成功：${f_tail(r.err || r.out)}`);
  const view = JSON.parse(r.out.trim());

  // 预期 2：按链接真实状态报为调试中
  assert.deepEqual(view.deps, [
    { name: f_LIB, stack: 'node', devDir: `${w.f_LIBS}/${f_LIB}`, debug: true },
  ], `链接仍在时应报 debug true，实得：${JSON.stringify(view.deps)}`);
  assert.equal(w.npmCalls.length, 0, '清单识别不应执行任何 npm 命令');
});
