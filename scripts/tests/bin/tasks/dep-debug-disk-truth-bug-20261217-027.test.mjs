// BUG-20261217-027 依赖库调试开关只反映保存的设置，不检测磁盘（SC-01～SC-04）：Node 栈的清单
// debug 字段改为只认磁盘——node_modules/<库名> 是符号链接才是调试中，任务设置里保存的值不再参与
// 显示（EXPECT-01 / EXPECT-04）；识别不缓存，同一次会话里磁盘一变、下一次拉清单立即反映
// （EXPECT-02）；应用动作跟随磁盘——设置残留「打开」而磁盘无链接时，关闭动作零命令直接成功、
// 不执行 npm（EXPECT-05）；打开其他库时，磁盘上有链接但保存记录没记的库会被同一条命令带上，
// 不被换回（EXPECT-05 的应用跟随磁盘面）。
// 用例经 mock agent 在内存世界跑真实 CLI；npm 机制命令在命令边界用替身装配，替身按真实 npm 行为
// 落效果（BUG-20261217-020 / BUG-20261217-022 同一装配口径）：install --no-save <目录…> 只把本条
// 参数里的库换成符号链接，其余库恢复 npm 版本普通目录；无参数 install 把全部链接换回普通目录。
// 实现前红灯：SC-01 红在 debug 取保存的 true；SC-02 红在换回后第二次识别仍报 true；SC-03 红在
// 残留记录触发一次多余的 npm install；SC-04 红在第二条命令只带 B、A 的外部链接被换回。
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
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：装配 npm 命令替身——按真实 npm 行为落效果（BUG-20261217-022 装配口径）：每条命令执行后，
// 只有「本条 install --no-save 参数里出现的库」是符号链接，其余库一律是 npm 版本的普通目录；
// 无参数 install 把全部库换回普通目录。其余 argv 一律失败。每次调用记进账本 calls（argv）供
// 机制命令契约断言。
function f_installNpm(projectRoot, libsDir, libNames, calls) {
  const restoreAll = (linkNames) => {
    fs.mkdirSync(`${projectRoot}/node_modules`, { recursive: true });
    for (const name of libNames) {
      const p = `${projectRoot}/node_modules/${name}`;
      fs.rmSync(p, { recursive: true, force: true });
      if (linkNames.includes(name)) fs.symlinkSync(`${libsDir}/${name}`, p, 'dir');
      else {
        fs.mkdirSync(p, { recursive: true });
        fs.writeFileSync(`${p}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
      }
    }
  };
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      calls.push({ argv: [...argv] });
      const joined = argv.join(' ');
      if (joined === 'install') {
        restoreAll([]);
        return { status: 0, stdout: 'up to date\n', stderr: '' };
      }
      if (/^install --no-save /.test(joined)) {
        restoreAll(argv.slice(2).map((d) => path.basename(d)));
        return { status: 0, stdout: 'added 2 packages\n', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm install 与 npm install --no-save <目录…>\n' };
    },
  });
}

// 私有：装配独立项目世界（看板目录 + 按声明顺序写清单 + 父目录下同名开发目录 + 任务设置 + 预置
// 链接态 / npm 安装态）并按需注册 npm 替身，返回 Agent、npm 调用账本与各路径。清单、任务设置与
// node_modules 形态属测试夹具装配（内存卷样例世界），不是看板应用数据直写。
function f_world(t, {
  libs = ['demo-lib'],       // package.json dependencies 声明顺序（清单输出顺序）
  settingsDeps = {},         // 任务设置 depDebug.deps 种子
  links = [],                // 预置为符号链接的库名（磁盘链接态前置）
  plainDirs = [],            // 预置为 npm 安装普通目录的库名（npm install 换回后的磁盘形态）
  npm = false,               // true 时注册 npm 替身（需要观测或执行机制命令的用例）
} = {}) {
  // 同用例多世界时先交还上一卷再建新卷（未 mock 时为安全空操作）——lite-fs 内存实现未覆盖
  // mkdtempSync，上一卷未交还就建卷会报「未覆盖根内操作」。
  fs.t_unmock();
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dep-debug-disk-')));
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_LIBS_DIR = `${f_ROOT}-libs`;
  t.after(() => {
    fs.rmSync(f_ROOT, { recursive: true, force: true });
    fs.rmSync(f_LIBS_DIR, { recursive: true, force: true });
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
  if (npm) f_installNpm(f_ROOT, f_LIBS_DIR, libs, npmCalls);
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: Object.fromEntries(libs.map((n) => [n, '1.0.0'])) }, null, 2)}\n`);
  for (const name of libs) {
    fs.mkdirSync(`${f_LIBS_DIR}/${name}`, { recursive: true });
    fs.writeFileSync(`${f_LIBS_DIR}/${name}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
  }
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ depDebug: { parentDir: f_LIBS_DIR, deps: settingsDeps } }));
  fs.mkdirSync(`${f_ROOT}/node_modules`, { recursive: true });
  for (const name of links) fs.symlinkSync(`${f_LIBS_DIR}/${name}`, `${f_ROOT}/node_modules/${name}`, 'dir');
  for (const name of plainDirs) {
    fs.mkdirSync(`${f_ROOT}/node_modules/${name}`, { recursive: true });
    fs.writeFileSync(`${f_ROOT}/node_modules/${name}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
  }
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), f_ROOT, f_BOARD, f_LIBS_DIR, npmCalls };
}

// 私有：断言消息里只放可打印净化后的输出尾部（CLI 用法输出含控制字节会卡报告器，同既有用例口径）。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 200);
}

// 私有：某个库在 node_modules 下是否为符号链接（不存在按非链接）。
function f_isLinked(w, name) {
  try { return fs.lstatSync(`${w.f_ROOT}/node_modules/${name}`).isSymbolicLink(); } catch { return false; }
}

/** 场景：设置残留「打开」而磁盘已换回 npm 普通目录时，清单按磁盘报为关闭（EXPECT-01 的 CLI 面，
 * 也是 EXPECT-04 命令行与页面同口径的面）——`atb deps list --json` 与页面共用 i_depDebugView，
 * debug 只反映 node_modules 真实形态。实现前红灯：debug 取任务设置保存的 true。
 * 输入：package.json 声明 demo-lib；父目录有同名开发目录；任务设置 deps['demo-lib']=true（残留）；
 * node_modules/demo-lib 是 npm 安装的普通目录（无参数 npm install 换回后的形态）；不注册 npm
 * 替身（清单识别不应触发任何命令）。
 * 操作：agent 终端执行 atb deps list --json。
 * 预期：命令成功（退出码 0）且输出可解析 JSON。
 * 预期 2：deps 恰为 demo-lib 一项，识别到开发目录且 debug 为 false（磁盘不是链接即关闭）。
 * 预期 3：清单识别不执行任何 npm 命令。
 * 单号：BUG-20261217-027（EXPECT-01 / EXPECT-04）
 */
test('SC-01 设置残留打开而磁盘是普通目录时清单报为关闭', async function testDepsListReportsPlainDirAsDebugOff(t) {
  // 输入：残留记录 + npm 安装普通目录的世界（不触发任何命令）
  const w = f_world(t, { settingsDeps: { 'demo-lib': true }, plainDirs: ['demo-lib'] });
  assert.equal(f_isLinked(w, 'demo-lib'), false, '装配：node_modules/demo-lib 应为普通目录（非链接）');
  const r = await w.agent.run(['deps', 'list', '--json']);

  // 预期 1：命令成功且输出 JSON
  assert.equal(r.code, 0, `atb deps list --json 应成功：${f_tail(r.err || r.out)}`);
  const view = JSON.parse(r.out.trim());

  // 预期 2：按磁盘实际形态报为关闭（实现前红灯：任务设置残留 true 使 debug 报 true）
  assert.deepEqual(view.deps, [
    { name: 'demo-lib', stack: 'node', devDir: `${w.f_LIBS_DIR}/demo-lib`, debug: false },
  ], `磁盘不是链接时应报 debug false，实得：${JSON.stringify(view.deps)}`);

  // 预期 3：识别不执行命令
  assert.equal(w.npmCalls.length, 0, '清单识别不应执行任何 npm 命令');
});

/** 场景：同一次会话里不缓存——链接被换回后下一次拉清单立即反映（EXPECT-02 的 CLI 面）。实现前
 * 红灯：换回后第二次识别仍按残留记录报 true。
 * 输入：node_modules/demo-lib 是符号链接、任务设置 deps['demo-lib']=true 的世界；中途用 lite-fs
 * 把链接换回 npm 安装普通目录（模拟用户在项目根执行无参数 npm install 的磁盘效果）。
 * 操作：atb deps list --json 两次，两次之间替换磁盘形态。
 * 预期：第一次识别 debug 为 true（基线：链接在，显示打开）。
 * 预期 2：换回普通目录后第二次识别 debug 立即为 false，无需重启看板。
 * 单号：BUG-20261217-027（EXPECT-02）
 */
test('SC-02 链接换回后下一次识别立即反映', async function testDepsListReflectsDiskChangeImmediately(t) {
  // 输入：调试态世界（链接 + 残留 true）
  const w = f_world(t, { settingsDeps: { 'demo-lib': true }, links: ['demo-lib'] });
  const first = await w.agent.run(['deps', 'list', '--json']);

  // 预期 1：基线——链接在时报为调试中
  assert.equal(first.code, 0, `第一次识别应成功：${f_tail(first.err || first.out)}`);
  const firstView = JSON.parse(first.out.trim());
  assert.equal(firstView.deps[0].debug, true, '链接在时第一次识别应报 debug true');

  // 输入：模拟无参数 npm install 的磁盘效果——链接换回普通目录
  fs.rmSync(`${w.f_ROOT}/node_modules/demo-lib`, { recursive: true, force: true });
  fs.mkdirSync(`${w.f_ROOT}/node_modules/demo-lib`, { recursive: true });
  fs.writeFileSync(`${w.f_ROOT}/node_modules/demo-lib/package.json`, JSON.stringify({ name: 'demo-lib', version: '1.0.0' }));
  const second = await w.agent.run(['deps', 'list', '--json']);

  // 预期 2：立即反映磁盘变化（实现前红灯：残留记录使第二次识别仍报 true）
  assert.equal(second.code, 0, `第二次识别应成功：${f_tail(second.err || second.out)}`);
  const secondView = JSON.parse(second.out.trim());
  assert.equal(secondView.deps[0].debug, false, `链接换回后下一次识别应立即报 debug false，实得：${JSON.stringify(secondView.deps)}`);
  assert.equal(w.npmCalls.length, 0, '识别不缓存：两次识别都不应执行任何 npm 命令');
});

/** 场景：设置残留「打开」而磁盘无链接时，关闭动作零命令直接成功（EXPECT-05 的 CLI 面）——
 * 没有链接可换回就不执行 npm。实现前红灯：残留记录使命令按「要关闭」处理，执行一次无参数
 * npm install。
 * 输入：任务设置 deps['demo-lib']=true（残留）、node_modules/demo-lib 是 npm 安装普通目录的世界；
 * npm 替身在命令边界装配（按真实 npm 行为落效果）以观测是否执行命令。
 * 操作：agent 终端执行 atb deps debug demo-lib --off，独立观测 npm 账本、链接态与清单。
 * 预期：命令成功（退出码 0）。
 * 预期 2：npm 账本为空——磁盘上没有链接可换回，不执行任何 npm 命令。
 * 预期 3：node_modules/demo-lib 仍是普通目录；清单识别 debug 为 false。
 * 单号：BUG-20261217-027（EXPECT-05）
 */
test('SC-03 残留记录下的关闭动作零命令直接成功', async function testDepsDebugOffWithoutLinkRunsNoCommand(t) {
  // 输入：残留 true + 普通目录的世界，npm 替身观测命令
  const w = f_world(t, { settingsDeps: { 'demo-lib': true }, plainDirs: ['demo-lib'], npm: true });
  const r = await w.agent.run(['deps', 'debug', 'demo-lib', '--off']);

  // 预期 1：成功退出
  assert.equal(r.code, 0, `关闭应成功：${f_tail(r.err || r.out)}`);

  // 预期 2：零命令（实现前红灯：offNode 认残留记录，执行了一次无参数 npm install）
  assert.deepEqual(w.npmCalls, [], `磁盘无链接时关闭不应执行 npm 命令，实得：${JSON.stringify(w.npmCalls)}`);

  // 预期 3：磁盘形态不变、清单报关闭
  assert.equal(f_isLinked(w, 'demo-lib'), false, 'node_modules/demo-lib 应保持普通目录（不被改动）');
  const view = await w.agent.run(['deps', 'list', '--json']);
  const parsed = JSON.parse(view.out.trim());
  assert.equal(parsed.deps[0].debug, false, `关闭后清单应报 debug false，实得：${JSON.stringify(parsed.deps)}`);
});

/** 场景：打开一个库时，磁盘上有链接但保存记录没记「打开」的库被同一条命令带上（EXPECT-05 的
 * 应用跟随磁盘面）——不因记录缺失把已有链接换回。实现前红灯：未提到的库沿用保存记录（false），
 * 第二条命令只带 B，A 的外部链接被 npm 换回普通目录。
 * 输入：package.json 按 A、B 顺序声明两库，均有开发目录；node_modules/demo-lib-a 是指向开发目录
 * 的符号链接（看板之外装入）、任务设置 deps['demo-lib-a']=false（记录没记打开）；
 * npm 替身按真实 npm 行为只把本条 --no-save 参数里的库做成链接。
 * 操作：agent 终端执行 atb deps debug demo-lib-b --on，独立观测 npm 账本与两库链接态。
 * 预期：命令成功（退出码 0）。
 * 预期 2：恰好一条 npm 命令，同时带 A、B 两个开发目录（A 在前，按清单声明顺序）。
 * 预期 3：打开 B 后 A 仍是符号链接、B 是符号链接。
 * 单号：BUG-20261217-027（EXPECT-05）
 */
test('SC-04 打开其他库时磁盘已有链接的库被同一条命令带上', async function testDepsDebugOnKeepsExternallyLinkedLib(t) {
  // 输入：A 外部链接 + 记录 false 的世界，npm 替身落真实效果
  const w = f_world(t, {
    libs: ['demo-lib-a', 'demo-lib-b'],
    settingsDeps: { 'demo-lib-a': false },
    links: ['demo-lib-a'],
    npm: true,
  });
  assert.equal(f_isLinked(w, 'demo-lib-a'), true, '装配：demo-lib-a 应已是本地链接（外部装入前置）');
  const r = await w.agent.run(['deps', 'debug', 'demo-lib-b', '--on']);

  // 预期 1：成功退出
  assert.equal(r.code, 0, `打开 B 应成功：${f_tail(r.err || r.out)}`);

  // 预期 2：一条命令带上两个开发目录（实现前红灯：只带 B，A 的链接被换回）
  assert.deepEqual(w.npmCalls.map((c) => c.argv.slice(2).map((d) => path.basename(d))), [['demo-lib-a', 'demo-lib-b']], `应恰好一条同时带 A 与 B 的命令，实得：${JSON.stringify(w.npmCalls)}`);

  // 预期 3：A 的链接保持、B 建成链接
  assert.equal(f_isLinked(w, 'demo-lib-a'), true, '打开 B 后 demo-lib-a 的已有链接应保持（应用跟随磁盘）');
  assert.equal(f_isLinked(w, 'demo-lib-b'), true, 'demo-lib-b 应是符号链接');
});
