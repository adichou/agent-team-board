// BUG-20261217-022 打开一个库会冲掉另一个库的本地链接（SC-01～SC-03）：打开动作改为把「所有要
// 调试的库」放进同一条 npm install --no-save，关闭一个库也只带走它自己。用例经 mock agent 在内存
// 世界跑真实 CLI；npm 机制命令在命令边界用替身装配，替身按真实 npm 行为落效果（2026-12-17 临时
// 目录实测，npm 10.9）：每条 install 命令都按 package.json 与锁文件重整 node_modules——只有出现在
// 本条 --no-save 参数里的库才是链接，其余一律是 npm 版本。
// 实现前红灯：SC-01 红在第二条命令只带 B、A 的链接被换回；SC-02 红在关闭 A 用了无参数 install、
// B 的链接被换回；SC-03 红在命令成功退出就落盘、B 记为打开。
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
const f_LIBS = ['demo-lib-a', 'demo-lib-b'];

// 私有：装配 npm 命令替身——按真实 npm 行为落效果：每条命令执行后，只有「本条 --no-save 参数里
// 出现的库」是链接，其余库一律是 npm 版本的普通目录。linkable 限定替身能够链接的库（其余参数
// 即使出现也落不成链接，用于模拟「命令成功但链接没建成」）。每次调用记进账本 calls（argv）。
function f_installNpm(projectRoot, libsDir, calls, { linkable = f_LIBS } = {}) {
  const restoreAll = (linkNames) => {
    fs.mkdirSync(`${projectRoot}/node_modules`, { recursive: true });
    for (const name of f_LIBS) {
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
        restoreAll(argv.slice(2).map((d) => path.basename(d)).filter((n) => linkable.includes(n)));
        return { status: 0, stdout: 'added 2 packages\n', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '样例世界只装配了 npm install 与 npm install --no-save <目录…>\n' };
    },
  });
}

// 私有：装配独立项目世界（看板目录 + 声明两个库的清单 + 父目录下两个开发目录 + 任务设置）并注册
// npm 替身，返回 Agent、npm 调用账本与项目根。清单、任务设置与链接属测试夹具装配（内存卷样例
// 世界），不是看板应用数据直写。
function f_world(t, { settingsDeps = {}, linkable = f_LIBS } = {}) {
  // 先交还上一卷再建新卷（未 mock 时为安全空操作）——lite-fs 内存实现未覆盖 mkdtempSync，上一卷
  // 未交还就建卷会报「未覆盖根内操作」。
  fs.t_unmock();
  const f_ROOT = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-dep-debug-batch-')));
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
  f_installNpm(f_ROOT, f_LIBS_DIR, npmCalls, { linkable });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', dependencies: Object.fromEntries(f_LIBS.map((n) => [n, '1.0.0'])) }, null, 2)}\n`);
  for (const name of f_LIBS) {
    fs.mkdirSync(`${f_LIBS_DIR}/${name}`, { recursive: true });
    fs.writeFileSync(`${f_LIBS_DIR}/${name}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
  }
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ depDebug: { parentDir: f_LIBS_DIR, deps: settingsDeps } }));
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

// 私有：读任务设置里各库的开关记录。
function f_settingsDeps(w) {
  return JSON.parse(fs.readFileSync(`${w.f_BOARD}/runtime/tasks/settings.json`, 'utf8')).depDebug.deps;
}

/** 场景：先后打开两个库，两个都是本地链接（SC-01）——打开第二个库时，命令必须把已打开的第一个
 * 库一并带上。实现前红灯：第二条命令只带 B，A 的链接被换回 npm 版本。
 * 输入：package.json 声明 demo-lib-a、demo-lib-b；父目录下两个开发目录；npm 替身按真实 npm 行为
 * 只把「本条 --no-save 参数里的库」做成链接。
 * 操作：atb deps debug demo-lib-a --on → atb deps debug demo-lib-b --on，独立观测 npm 账本、链接态与
 * 任务设置。
 * 预期：两条命令都成功（退出码 0）。
 * 预期 2：第二条 npm 命令同时带两个开发目录（先 A 后 B）。
 * 预期 3：两个库在 node_modules 下都是符号链接。
 * 预期 4：任务设置里两个库都记为 true。
 * 单号：BUG-20261217-022（EXPECT-01）
 */
test('SC-01 先后打开两个库后两个都是本地链接', async function testDepsDebugOnKeepsEarlierLinkedLib(t) {
  // 输入：两个库均未打开的世界
  const w = f_world(t);
  const first = await w.agent.run(['deps', 'debug', 'demo-lib-a', '--on']);
  const second = await w.agent.run(['deps', 'debug', 'demo-lib-b', '--on']);

  // 预期 1：两条命令都成功
  assert.equal(first.code, 0, `打开 A 应成功：${f_tail(first.err || first.out)}`);
  assert.equal(second.code, 0, `打开 B 应成功：${f_tail(second.err || second.out)}`);

  // 预期 2：第二条命令带上两个开发目录
  assert.deepEqual(w.npmCalls.map((c) => c.argv.slice(2).map((d) => path.basename(d))), [['demo-lib-a'], ['demo-lib-a', 'demo-lib-b']], `应先只带 A、再同时带 A 与 B，实得：${JSON.stringify(w.npmCalls)}`);

  // 预期 3：两个库都是链接
  assert.equal(f_isLinked(w, 'demo-lib-a'), true, '打开 B 后 demo-lib-a 应仍是符号链接');
  assert.equal(f_isLinked(w, 'demo-lib-b'), true, 'demo-lib-b 应是符号链接');

  // 预期 4：设置里两个都记为打开
  const deps = f_settingsDeps(w);
  assert.deepEqual(deps, { 'demo-lib-a': true, 'demo-lib-b': true }, `两个库都应记为 true，实得：${JSON.stringify(deps)}`);
});

/** 场景：两个库都打开时关闭其中一个，只恢复它自己（SC-02）。实现前红灯：关闭用无参数 install，
 * B 的链接也被换回。
 * 输入：任务设置 demo-lib-a、demo-lib-b 均为 true；node_modules 下两个库都是链接。
 * 操作：atb deps debug demo-lib-a --off。
 * 预期：命令成功（退出码 0）。
 * 预期 2：恰好一条 npm 命令，且是只带 demo-lib-b 开发目录的 install --no-save。
 * 预期 3：demo-lib-a 不再是链接，demo-lib-b 仍是链接。
 * 预期 4：任务设置 demo-lib-a 为 false、demo-lib-b 为 true。
 * 单号：BUG-20261217-022（EXPECT-02）
 */
test('SC-02 关闭一个库不影响另一个已打开的库', async function testDepsDebugOffKeepsOtherLinkedLib(t) {
  // 输入：两个库都已打开的世界
  const w = f_world(t, { settingsDeps: { 'demo-lib-a': true, 'demo-lib-b': true } });
  w.npmCalls.length = 0;
  fs.mkdirSync(`${w.f_ROOT}/node_modules`, { recursive: true });
  for (const name of f_LIBS) fs.symlinkSync(`${w.f_LIBS_DIR}/${name}`, `${w.f_ROOT}/node_modules/${name}`, 'dir');
  const r = await w.agent.run(['deps', 'debug', 'demo-lib-a', '--off']);

  // 预期 1：成功退出
  assert.equal(r.code, 0, `关闭 A 应成功：${f_tail(r.err || r.out)}`);

  // 预期 2：一条只带 B 的命令
  assert.deepEqual(w.npmCalls.map((c) => c.argv.slice(2).map((d) => path.basename(d))), [['demo-lib-b']], `应恰好一条只带 demo-lib-b 的命令，实得：${JSON.stringify(w.npmCalls)}`);

  // 预期 3：A 恢复、B 仍是链接
  assert.equal(f_isLinked(w, 'demo-lib-a'), false, '关闭后 demo-lib-a 不应再是符号链接');
  assert.equal(f_isLinked(w, 'demo-lib-b'), true, 'demo-lib-b 应仍是符号链接');

  // 预期 4：设置只翻转 A
  assert.deepEqual(f_settingsDeps(w), { 'demo-lib-a': false, 'demo-lib-b': true }, `应只把 A 记为 false，实得：${JSON.stringify(f_settingsDeps(w))}`);
});

/** 场景：命令成功退出但有库没建成链接时以失败说明拒绝（SC-03）——不落盘、点名库名、给出手动
 * 命令。实现前红灯：命令成功就落盘。
 * 输入：任务设置 demo-lib-a 为 true 且 A 已是链接；npm 替身对 demo-lib-b 建不成链接（命令仍成功
 * 退出，A 照常是链接）。
 * 操作：atb deps debug demo-lib-b --on。
 * 预期：非 0 退出，说明含 demo-lib-b、含「失败」、含手动命令 npm install --no-save。
 * 预期 2：任务设置里 demo-lib-a 仍为 true、demo-lib-b 未记为 true。
 * 单号：BUG-20261217-022（EXPECT-04）
 */
test('SC-03 有库没建成链接时保存以失败说明拒绝', async function testDepsDebugOnFailsWhenALibIsNotLinked(t) {
  // 输入：A 已打开；替身只能把 A 做成链接
  const w = f_world(t, { settingsDeps: { 'demo-lib-a': true }, linkable: ['demo-lib-a'] });
  fs.mkdirSync(`${w.f_ROOT}/node_modules`, { recursive: true });
  fs.symlinkSync(`${w.f_LIBS_DIR}/demo-lib-a`, `${w.f_ROOT}/node_modules/demo-lib-a`, 'dir');
  const r = await w.agent.run(['deps', 'debug', 'demo-lib-b', '--on']);
  const message = `${r.err}\n${r.out}`;

  // 预期 1：非 0 退出，说明点名 demo-lib-b、含「失败」与手动命令
  assert.notEqual(r.code, 0, '有库没建成链接时应非 0 退出');
  assert.match(message, /demo-lib-b/, `失败说明应点名库名：${f_tail(message)}`);
  assert.match(message, /失败/, `失败说明应含「失败」字样：${f_tail(message)}`);
  assert.match(message, /npm install --no-save/, `失败说明应给出手动命令：${f_tail(message)}`);

  // 预期 2：设置不落盘这次打开
  const deps = f_settingsDeps(w);
  assert.equal(deps['demo-lib-a'], true, `A 应仍记为 true，实得：${JSON.stringify(deps)}`);
  assert.notEqual(deps['demo-lib-b'], true, `B 没建成链接时不得记为 true，实得：${JSON.stringify(deps)}`);
});
