// BUG-20261217-020 依赖库调试模式关不掉（SC-04）：node_modules/<库名> 仍是本地链接、任务设置却记为
// 关闭时，设置页「依赖库调试」清单的开关必须按真实状态显示为打开，用户才有入口再关一次；点关闭后
// 链接真正换回普通目录、开关回到关闭。真实页面与生产前后端的黑盒用例，经 lite 链
// （i_openSettings → lite-board → atb serve）驱动；npm 机制命令在命令边界装配替身，替身按真实 npm
// 行为落效果（无参数 install 保留 file: 写法装入的链接，npm update <库名> 换回普通目录）。
// 实现前红灯：开关显示为未勾选（清单只读任务设置，不看链接）。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

const f_LIB = 'demo-lib';
const f_LIBS = '/mock/libs';
const f_SETTINGS_FILE = `${i_BOARD_ROOT}/runtime/tasks/settings.json`;
const f_LINK_PATH = `${i_PROJECT_ROOT}/node_modules/${f_LIB}`;

// 种子形态：项目清单（demo-lib）+ 父目录 /mock/libs（demo-lib 有同名开发目录且含 package.json）+
// 任务设置 depDebug 父目录、开关记为关闭 + node_modules/demo-lib 已是指向开发目录的本地链接
//（链接由看板之外的方式装入、设置却记为关闭——用户遇到的现场形态）。
function f_seedWorld() {
  return (seedFs) => {
    seedFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', dependencies: { [f_LIB]: '1.0.0' } }));
    seedFs.mkdirSync(`${f_LIBS}/${f_LIB}`, { recursive: true });
    seedFs.writeFileSync(`${f_LIBS}/${f_LIB}/package.json`, JSON.stringify({ name: f_LIB, version: '1.0.0' }));
    seedFs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
    seedFs.writeFileSync(f_SETTINGS_FILE, JSON.stringify({ depDebug: { parentDir: f_LIBS, deps: { [f_LIB]: false } } }));
    // 链接用 lite-fs 门面直接建：种子入口的 fs 观测面未透出 symlinkSync（种子在开板卷复位之后执行，
    // 写入落的是同一内存卷）
    fs.mkdirSync(`${i_PROJECT_ROOT}/node_modules`, { recursive: true });
    fs.symlinkSync(`${f_LIBS}/${f_LIB}`, f_LINK_PATH, 'dir');
  };
}

// 私有：可观察完成信号——左栏「依赖库调试」按钮出现与否布尔化（失败转 ERR_ASSERTION 而非等待超时）。
async function f_waitDepsNav(f, timeout = 6000) {
  const appeared = await f.page.getByRole('navigation', { name: '设置分区', exact: true })
    .getByRole('button', { name: '依赖库调试', exact: true })
    .waitFor({ state: 'attached', timeout }).then(() => true, () => false);
  assert.equal(appeared, true, '设置页左栏应出现「依赖库调试」分区按钮');
}

// 私有：切入「依赖库调试」面板并等清单区出现（二阶段加载完成的完成信号）。
async function f_openDepPanel(f) {
  await f_waitDepsNav(f);
  await f.page.getByRole('navigation', { name: '设置分区', exact: true })
    .getByRole('button', { name: '依赖库调试', exact: true }).click();
  const shown = await f.page.locator('#settings-deps').waitFor({ state: 'visible', timeout: 6000 }).then(() => true, () => false);
  assert.equal(shown, true, '「依赖库调试」面板应可见（#settings-deps）');
  const listed = await f.page.locator('#depList').waitFor({ state: 'attached', timeout: 6000 }).then(() => true, () => false);
  assert.equal(listed, true, '面板应有依赖清单区 #depList');
}

// 私有：就近状态文字出现指定片段（开关动作完成的完成信号）。
async function f_waitStatus(f, fragment, timeout = 15000) {
  const appeared = await f.page.locator('#depStatus').filter({ hasText: fragment })
    .waitFor({ state: 'visible', timeout }).then(() => true, () => false);
  const actual = await f.page.locator('#depStatus').innerText().catch(() => '(状态文字不存在)');
  assert.ok(appeared, `状态文字应出现「${fragment}」，实际：${actual.slice(0, 200)}`);
}

// 私有：node_modules/demo-lib 当前是否为符号链接（不存在按非链接）——独立于页面的文件系统观测。
function f_isLinked() {
  try { return fs.lstatSync(f_LINK_PATH).isSymbolicLink(); } catch { return false; }
}

// 私有：装配 npm 命令替身——按真实 npm 行为落效果：无参数 install 保留已有链接（file: 写法装入
// 且锁文件留有 link 条目的实测行为），update demo-lib 把链接换回普通目录；其余 argv 失败。调用记进
// 账本供命令契约断言。
function f_installNpm(calls) {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      calls.push({ argv: [...argv] });
      const joined = argv.join(' ');
      if (joined === 'install') return { status: 0, stdout: 'up to date\n', stderr: '' };
      if (joined === `update ${f_LIB}`) {
        fs.rmSync(f_LINK_PATH, { recursive: true, force: true });
        fs.mkdirSync(f_LINK_PATH, { recursive: true });
        fs.writeFileSync(`${f_LINK_PATH}/package.json`, JSON.stringify({ name: f_LIB, version: '1.0.0' }));
        return { status: 0, stdout: 'updated 1 package\n', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '设置页用例世界只装配了 npm install 与 npm update demo-lib\n' };
    },
  });
}

/** 场景：链接还在、设置记为关闭时页面开关显示为打开，点关闭后真正恢复（SC-04）——清单的开关
 * 状态与 node_modules 真实状态一致；关闭动作走开关接口后链接换回普通目录。实现前红灯：开关显示
 * 未勾选（清单只读任务设置）。
 * 输入：种子世界（node_modules/demo-lib 为本地链接，任务设置 deps['demo-lib']=false）；npm 替身在
 * 开板后装配（无参数 install 保留链接、update demo-lib 恢复）。
 * 操作：进入面板读开关勾选状态；点开关执行关闭、等完成反馈；独立观测链接态、设置文件与 npm 账本；
 * 再读开关勾选状态。
 * 预期 1：进入面板时「调试模式：demo-lib」开关为勾选（按链接真实状态显示打开）。
 * 预期 2：取消勾选后点「保存」，状态文字含「已保存」（勾选只改打算、保存才执行，交互随
 * BUG-20261217-022 修订；修订前为点开关即执行并反馈「已关闭」）。
 * 预期 3：node_modules/demo-lib 不再是符号链接；npm 账本为先 install、后 update demo-lib。
 * 预期 4：任务设置 deps['demo-lib'] 为 false，开关回到未勾选。
 * 单号：BUG-20261217-020（EXPECT-02 / EXPECT-01）
 */
test('SC-04 链接还在时页面开关显示打开并可再次关闭', async function testDepDebugSwitchShowsOnWhileLinkRemains(t) {
  // 输入：种子世界开板后装配 npm 替身（用户级命令替身落内存卷 /mock/bin，开板的卷复位会清掉
  // 先注册的替身，故替身须在 i_openSettings 之后注册）
  const f = await i_openSettings(t, { seed: f_seedWorld() });
  const npmCalls = [];
  f_installNpm(npmCalls);
  t.after(() => { mgr.command('npm').t_onRun(null); });
  assert.equal(f_isLinked(), true, '装配：初始 node_modules/demo-lib 应为本地链接');
  await f_openDepPanel(f);
  const sw = f.page.getByLabel(`调试模式：${f_LIB}`);
  assert.equal(await sw.count(), 1, 'demo-lib 行应有调试开关');

  // 预期 1：链接还在 → 开关显示打开
  assert.equal(await sw.isChecked(), true, '链接还在、设置记为关闭时，开关应按真实状态显示为打开');

  // 预期 2：取消勾选后点保存（BUG-20261217-022 起勾选只改打算）的完成反馈
  await sw.uncheck();
  assert.deepEqual(npmCalls, [], `取消勾选不应执行 npm，实得：${JSON.stringify(npmCalls)}`);
  await f.page.locator('#depSave').click();
  await f_waitStatus(f, '已保存');

  // 预期 3：链接真正换回普通目录；机制命令契约
  assert.equal(f_isLinked(), false, '关闭后 node_modules/demo-lib 不应再是符号链接');
  assert.deepEqual(npmCalls.map((c) => c.argv.join(' ')), ['install', `update ${f_LIB}`], `应先 install 再 update ${f_LIB}，实得：${JSON.stringify(npmCalls)}`);

  // 预期 4：设置仍记为关闭，开关回到未勾选
  const file = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(file.depDebug.deps[f_LIB], false, `关闭后开关应落盘 false，实得：${JSON.stringify(file.depDebug)}`);
  assert.equal(await sw.isChecked(), false, '关闭完成后开关应回到未勾选');
});
