// BUG-20261217-027 依赖库调试开关只反映保存的设置，不检测磁盘（SC-05～SC-08，页面面）：设置页
// 「依赖库调试」面板的开关回显改为按磁盘检测——每次打开面板、点「刷新」、保存后的重新识别都以
// node_modules/<库名> 是否符号链接为准，任务设置里残留的值不再让开关显示打开（EXPECT-01）；
// 同一次会话里链接被换回后点「刷新」立即反映（EXPECT-02）；显示关闭后可直接勾选保存重新打开
// （EXPECT-03）；只改父目录不碰勾选并保存不执行任何 npm 命令（EXPECT-05）。
// 真实页面与生产前后端的黑盒用例，经 lite 链（i_openSettings → lite-board → atb serve）驱动；
// npm 机制命令在命令边界装配替身，替身按真实 npm 行为落效果（BUG-20261217-022 同一装配口径）：
// install --no-save <目录> 建符号链接，无参数 install 把链接换回普通目录。磁盘形态用 lite-fs 独立观测。
// 实现前红灯：SC-05 红在开关按残留记录显示勾选；SC-06 红在刷新后仍显示勾选；SC-07 红在初始
// 显示勾选（后续「显示关闭后重新打开」无从验证）；SC-08 红在保存执行了一次 npm install --no-save。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import path from 'node:path';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

const f_LIB = 'demo-lib';
const f_LIBS = '/mock/libs';
const f_SETTINGS_FILE = `${i_BOARD_ROOT}/runtime/tasks/settings.json`;
const f_LINK_PATH = `${i_PROJECT_ROOT}/node_modules/${f_LIB}`;

// 私有：把 node_modules/demo-lib 预置为 npm 安装的普通目录（无参数 npm install 换回后的磁盘形态）。
function f_seedPlainDir(seedFs) {
  seedFs.mkdirSync(f_LINK_PATH, { recursive: true });
  seedFs.writeFileSync(`${f_LINK_PATH}/package.json`, JSON.stringify({ name: f_LIB, version: '1.0.0' }));
}

// 种子形态：项目清单（demo-lib）+ 父目录 /mock/libs（demo-lib 有同名开发目录且含 package.json）+
// 任务设置 depDebug 父目录、开关残留「打开」+ node_modules/demo-lib 为 npm 安装普通目录
//（BUG-20261217-027 的现场形态：设置记为打开、磁盘已不是链接）。
function f_seedWorld(diskShape) {
  return (seedFs) => {
    seedFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', dependencies: { [f_LIB]: '1.0.0' } }));
    seedFs.mkdirSync(`${f_LIBS}/${f_LIB}`, { recursive: true });
    seedFs.writeFileSync(`${f_LIBS}/${f_LIB}/package.json`, JSON.stringify({ name: f_LIB, version: '1.0.0' }));
    seedFs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
    seedFs.writeFileSync(f_SETTINGS_FILE, JSON.stringify({ depDebug: { parentDir: f_LIBS, deps: { [f_LIB]: true } } }));
    if (diskShape === 'plain') {
      f_seedPlainDir(seedFs);
    } else {
      // 链接用 lite-fs 门面直接建：种子入口的 fs 观测面未透出 symlinkSync（种子在开板卷复位之后
      // 执行，写入落的是同一内存卷）——同 BUG-20261217-020 用例口径。
      fs.mkdirSync(`${i_PROJECT_ROOT}/node_modules`, { recursive: true });
      fs.symlinkSync(`${f_LIBS}/${f_LIB}`, f_LINK_PATH, 'dir');
    }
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

// 私有：就近状态文字出现指定片段（保存动作完成的完成信号）。
async function f_waitStatus(f, fragment, timeout = 15000) {
  const appeared = await f.page.locator('#depStatus').filter({ hasText: fragment })
    .waitFor({ state: 'visible', timeout }).then(() => true, () => false);
  const actual = await f.page.locator('#depStatus').innerText().catch(() => '(状态文字不存在)');
  assert.ok(appeared, `状态文字应出现「${fragment}」，实际：${actual.slice(0, 200)}`);
}

// 私有：「调试模式：demo-lib」开关勾选状态在预算内到达指定值与否布尔化（expect 轮询等待，
// 超时失败布尔化转 ERR_ASSERTION；红灯预算取短值控制整文件执行时长）。
async function f_waitChecked(f, checked, timeout = 8000) {
  let matched = false;
  try {
    await expect(f.page.getByLabel(`调试模式：${f_LIB}`), `开关应显示为${checked ? '勾选' : '未勾选'}`).toBeChecked({ checked, timeout });
    matched = true;
  } catch { matched = false; }
  assert.equal(matched, true, `开关应按磁盘实际状态显示为${checked ? '勾选' : '未勾选'}`);
}

// 私有：等清单区第 N 次 GET /api/dep-debug/list 到达（点「刷新」后重新识别完成的完成信号）。
async function f_waitListFetch(f, baseline, timeout = 6000) {
  await expect.poll(() => f.requests('GET', '/api/dep-debug/list').length, { timeout, intervals: [100], message: `点「刷新」后应重新拉取依赖清单（第 ${baseline + 1} 次 GET /api/dep-debug/list）` }).toBe(baseline + 1);
}

// 私有：node_modules/demo-lib 当前是否为符号链接（不存在按非链接）——独立于页面的文件系统观测。
function f_isLinked() {
  try { return fs.lstatSync(f_LINK_PATH).isSymbolicLink(); } catch { return false; }
}

// 私有：装配 npm 命令替身——按真实 npm 行为落效果：install --no-save <目录> 把 node_modules/demo-lib
// 换成指向该目录的符号链接；无参数 install 换回普通目录；其余 argv 失败。调用记进账本供命令契约
// 断言。须在 i_openSettings 之后注册（用户级命令替身落内存卷 /mock/bin，开板卷复位会清掉）。
function f_installNpm(calls) {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      calls.push({ argv: [...argv] });
      const joined = argv.join(' ');
      if (/^install --no-save /.test(joined)) {
        fs.mkdirSync(path.dirname(f_LINK_PATH), { recursive: true });
        fs.rmSync(f_LINK_PATH, { recursive: true, force: true });
        fs.symlinkSync(argv[argv.length - 1], f_LINK_PATH, 'dir');
        return { status: 0, stdout: 'added 1 package\n', stderr: '' };
      }
      if (joined === 'install') {
        fs.rmSync(f_LINK_PATH, { recursive: true, force: true });
        fs.mkdirSync(f_LINK_PATH, { recursive: true });
        fs.writeFileSync(`${f_LINK_PATH}/package.json`, JSON.stringify({ name: f_LIB, version: '1.0.0' }));
        return { status: 0, stdout: 'changed 1 package\n', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '设置页用例世界只装配了 npm install --no-save <目录> 与 npm install\n' };
    },
  });
}

/** 场景：设置残留「打开」而磁盘已换回 npm 普通目录时，页面开关显示未勾选（EXPECT-01 的页面面），
 * 清单接口与页面同口径报关闭。实现前红灯：开关按残留记录显示勾选。
 * 输入：种子世界（任务设置 deps['demo-lib']=true 残留；node_modules/demo-lib 为 npm 安装普通目录）；
 * 不注册 npm 替身（打开面板不应执行任何命令）。
 * 操作：打开设置页切入「依赖库调试」面板，读开关勾选状态；再经生产 HTTP 接口读清单归一结果。
 * 预期：进入面板时「调试模式：demo-lib」开关为未勾选（磁盘不是链接）。
 * 预期 2：GET /api/dep-debug/list 的 deps[0].debug 为 false（与页面同一数据源）。
 * 单号：BUG-20261217-027（EXPECT-01）
 */
test('SC-05 残留打开而磁盘是普通目录时页面开关显示未勾选', async function testDepDebugSwitchShowsOffForPlainDir(t) {
  // 输入：残留 true + npm 安装普通目录的世界
  const f = await i_openSettings(t, { seed: f_seedWorld('plain') });
  assert.equal(f_isLinked(), false, '装配：node_modules/demo-lib 应为普通目录（非链接）');
  await f_openDepPanel(f);

  // 预期 1：开关显示未勾选（实现前红灯：显示口径含残留记录，开关为勾选）
  await f_waitChecked(f, false);

  // 预期 2：清单接口同口径
  const r = await f.environment.http.request('GET', '/api/dep-debug/list');
  assert.equal(r.status, 200, `清单接口应成功（回包：${JSON.stringify(r.json)}）`);
  assert.equal(r.json.deps[0].debug, false, `磁盘不是链接时清单接口应报 debug false，实得：${JSON.stringify(r.json.deps)}`);
});

/** 场景：同一次会话里不缓存——链接被换回后点「刷新」立即反映（EXPECT-02 的页面面）。实现前
 * 红灯：刷新后开关仍按残留记录显示勾选。
 * 输入：种子世界（残留 true；node_modules/demo-lib 为符号链接）；打开面板先确认基线为勾选
 *（BUG-20261217-020 既有行为）；用 lite-fs 把链接换回普通目录（模拟无参数 npm install）。
 * 操作：点「刷新」重新识别，等新一轮清单到达后读开关勾选状态。
 * 预期：刷新前开关为勾选（链接在，基线）。
 * 预期 2：换回普通目录后点「刷新」，开关立即显示未勾选，无需重启看板。
 * 单号：BUG-20261217-027（EXPECT-02）
 */
test('SC-06 链接换回后点刷新开关立即显示未勾选', async function testDepDebugRefreshReflectsDiskImmediately(t) {
  // 输入：调试态世界 + 打开面板确认基线
  const f = await i_openSettings(t, { seed: f_seedWorld('linked') });
  assert.equal(f_isLinked(), true, '装配：初始 node_modules/demo-lib 应为本地链接');
  await f_openDepPanel(f);
  const fetches = f.requests('GET', '/api/dep-debug/list').length;
  await f_waitChecked(f, true);

  // 输入：模拟无参数 npm install 的磁盘效果——链接换回普通目录（看板之外的操作）
  fs.rmSync(f_LINK_PATH, { recursive: true, force: true });
  f_seedPlainDir(fs);

  // 操作：点「刷新」重新识别
  await f.page.locator('#depRefresh').click();
  await f_waitListFetch(f, fetches);

  // 预期 2：立即反映磁盘变化（实现前红灯：残留记录使刷新后仍显示勾选）
  await f_waitChecked(f, false);
  // 预期：刷新点击后开关实际显示为未勾选（结果断言，实读开关勾选态）
  assert.equal(await f.page.getByLabel(`调试模式：${f_LIB}`).isChecked(), false, '点「刷新」重新识别后开关应真实显示为未勾选（磁盘已换回普通目录）');
});

/** 场景：显示关闭后可直接勾选保存重新打开（EXPECT-03）——保存后重新链接，开关显示打开、目录是
 * 符号链接。实现前红灯：初始开关按残留记录显示勾选，「显示关闭后重新打开」的起点不存在。
 * 输入：种子世界（残留 true；node_modules/demo-lib 为 npm 安装普通目录）；npm 替身在开板后装配
 *（install --no-save 建链接）。
 * 操作：打开面板读开关状态；勾选后点「保存」，等完成反馈；独立观测 npm 账本、链接态、设置文件
 * 与保存后重新识别的开关状态。
 * 预期：进入面板时开关为未勾选（磁盘不是链接）。
 * 预期 2：勾选不执行 npm；点保存后状态文字含「已保存」，恰好一次 npm 且 argv 为
 * install --no-save /mock/libs/demo-lib。
 * 预期 3：node_modules/demo-lib 变为符号链接；任务设置落盘 deps['demo-lib']=true。
 * 预期 4：保存后的重新识别使开关显示勾选（打开）。
 * 单号：BUG-20261217-027（EXPECT-03）
 */
test('SC-07 显示关闭后勾选保存重新打开调试模式', async function testDepDebugReopenAfterDiskShowsOff(t) {
  // 输入：残留 true + 普通目录的世界，开板后装配 npm 替身
  const f = await i_openSettings(t, { seed: f_seedWorld('plain') });
  const npmCalls = [];
  f_installNpm(npmCalls);
  t.after(() => { mgr.command('npm').t_onRun(null); });
  await f_openDepPanel(f);
  const sw = f.page.getByLabel(`调试模式：${f_LIB}`);

  // 预期 1：初始显示未勾选（实现前红灯：残留记录使开关显示勾选）
  await f_waitChecked(f, false);

  // 输入：勾选（只改打算）后保存
  await sw.check();
  assert.equal(npmCalls.length, 0, '勾选不应执行 npm，实得：' + JSON.stringify(npmCalls));
  await f.page.locator('#depSave').click();
  await f_waitStatus(f, '已保存');

  // 预期 2：机制命令契约——一条 install --no-save 带开发目录
  assert.equal(npmCalls.length, 1, `保存应恰好一次 npm 调用，实际：${JSON.stringify(npmCalls)}`);
  assert.match(npmCalls[0].argv.join(' '), /^install --no-save/, `应执行 npm install --no-save，实得：${JSON.stringify(npmCalls[0].argv)}`);
  assert.ok(npmCalls[0].argv.includes(`${f_LIBS}/${f_LIB}`), `应把开发目录传给 npm，实得：${JSON.stringify(npmCalls[0].argv)}`);

  // 预期 3：目录成为符号链接、设置落盘 true
  assert.equal(f_isLinked(), true, '保存后 node_modules/demo-lib 应为指向开发目录的符号链接');
  const file = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(file.depDebug.deps[f_LIB], true, `保存后开关应落盘 true，实得：${JSON.stringify(file.depDebug)}`);

  // 预期 4：保存后的重新识别使开关显示打开
  await f_waitChecked(f, true);
});

/** 场景：只改父目录不碰勾选并保存，不执行任何 npm 命令（EXPECT-05 的页面面）——残留「打开」
 * 记录不再驱动应用动作。实现前红灯：保存按残留记录把库重新链接，执行了一次 npm install --no-save。
 * 输入：种子世界（残留 true；node_modules/demo-lib 为 npm 安装普通目录）；npm 替身在开板后装配
 *（按真实 npm 行为落效果，用于观测是否执行命令）。
 * 操作：打开面板，改父目录输入（不改任何勾选），点「保存」，等完成反馈；独立观测 npm 账本、
 * 链接态与保存后重新识别的开关状态。
 * 预期：状态文字含「已保存」（保存本身成功）。
 * 预期 2：npm 账本为空——没有要打开或要关闭的磁盘变化，不执行任何 npm 命令。
 * 预期 3：node_modules/demo-lib 仍是普通目录；开关保持未勾选。
 * 单号：BUG-20261217-027（EXPECT-05）
 */
test('SC-08 只改父目录保存不执行 npm 命令', async function testDepDebugSaveParentDirOnlyRunsNoCommand(t) {
  // 输入：残留 true + 普通目录的世界，开板后装配 npm 替身
  const f = await i_openSettings(t, { seed: f_seedWorld('plain') });
  const npmCalls = [];
  f_installNpm(npmCalls);
  t.after(() => { mgr.command('npm').t_onRun(null); });
  await f_openDepPanel(f);
  await f_waitChecked(f, false);

  // 输入：只改父目录输入（值不变的重填，触发未保存提示），不碰勾选
  await f.page.locator('#depParentDir').fill(f_LIBS);
  await f.page.locator('#depSave').click();
  await f_waitStatus(f, '已保存');

  // 预期 2：零命令（实现前红灯：保存按残留记录执行了一次 install --no-save 并建了链接）
  assert.deepEqual(npmCalls, [], `只保存父目录不应执行 npm 命令，实得：${JSON.stringify(npmCalls)}`);

  // 预期 3：磁盘形态不变、开关保持未勾选
  assert.equal(f_isLinked(), false, 'node_modules/demo-lib 应保持普通目录（不被擅自链接）');
  await f_waitChecked(f, false);
});
