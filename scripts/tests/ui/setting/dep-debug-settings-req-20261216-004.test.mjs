// REQ-20261216-004 设置页「依赖库调试」分区（SC-01～SC-05、SC-12）：真实页面与生产前后端的
// 黑盒用例，经 lite 链（i_openSettings → lite-board → atb serve）驱动。覆盖：左栏出现「依赖库调试」
// 分区与面板默认形态（SC-01）；保存父目录落盘 depDebug 分区并回显（SC-02）；依赖清单识别展示与
// 开关可用性（SC-03）；服务契约拒绝非法 depDebug 分区（SC-04）；读取缺省与损坏形态回退（SC-05）；
// 页面勾选后点「保存」打开/关闭调试模式且落盘（SC-12；BUG-20261217-022 起勾选只改打算、保存经
// /api/dep-debug/apply 统一应用，npm 机制命令在命令边界装配替身）。
// 分析阶段登记：实现前（分区、清单接口与保存校验均未实现）以下用例均为有效断言红灯——
// SC-01～SC-03 / SC-12 红在左栏按钮与面板不存在，SC-04 红在服务端仍忽略未知分区返回 200，
// SC-05 红在读取不透出 depDebug 分区。等待与断言分离：等待只做可观察完成信号、分区缺失的红灯
// 先布尔化转成 ERR_ASSERTION，结果一律 node assert 断言。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

const f_LIBS = '/mock/libs';
const f_SETTINGS_FILE = `${i_BOARD_ROOT}/runtime/tasks/settings.json`;

// 种子形态：项目清单（demo-lib、diff 两依赖）+ 父目录 /mock/libs（demo-lib 有同名开发目录且含
// package.json；diff 只有同名空目录，缺清单文件不算开发目录）+ 任务设置 depDebug 父目录。
const f_PKG = JSON.stringify({ name: 'demo', version: '1.0.0', dependencies: { 'demo-lib': '1.0.0', diff: '9.0.0' } });
function f_seedWorld() {
  return (fs) => {
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_PKG);
    fs.mkdirSync(`${f_LIBS}/demo-lib`, { recursive: true });
    fs.writeFileSync(`${f_LIBS}/demo-lib/package.json`, JSON.stringify({ name: 'demo-lib', version: '1.0.0' }));
    fs.mkdirSync(`${f_LIBS}/diff`, { recursive: true });
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
    fs.writeFileSync(f_SETTINGS_FILE, JSON.stringify({ depDebug: { parentDir: f_LIBS, deps: {} } }));
  };
}

// 私有：可观察完成信号——左栏「依赖库调试」按钮出现与否布尔化（实现缺失时红灯为 ERR_ASSERTION
// 而非等待超时；红灯等待预算取短值控制整文件执行时长，实现后路径用更长预算）。
async function f_waitDepsNav(f, timeout = 6000) {
  const appeared = await f.page.getByRole('navigation', { name: '设置分区', exact: true })
    .getByRole('button', { name: '依赖库调试', exact: true })
    .waitFor({ state: 'attached', timeout }).then(() => true, () => false);
  assert.equal(appeared, true, '设置页左栏应出现「依赖库调试」分区按钮');
}

// 私有：切入「依赖库调试」面板（先布尔化断言按钮存在，再点击并断言面板可见）。
async function f_openDepPanel(f) {
  await f_waitDepsNav(f);
  await f.page.getByRole('navigation', { name: '设置分区', exact: true })
    .getByRole('button', { name: '依赖库调试', exact: true }).click();
  const shown = await f.page.locator('#settings-deps')
    .waitFor({ state: 'visible', timeout: 6000 }).then(() => true, () => false);
  assert.equal(shown, true, '「依赖库调试」面板应可见（#settings-deps）');
}

// 私有：依赖清单区出现（面板二阶段加载完成的完成信号）。
async function f_waitDepList(f, timeout = 6000) {
  const appeared = await f.page.locator('#depList')
    .waitFor({ state: 'attached', timeout }).then(() => true, () => false);
  assert.equal(appeared, true, '面板应有依赖清单区 #depList');
}

// 私有：就近状态文字出现指定片段（保存 / 开关动作完成的完成信号）。
async function f_waitStatus(f, fragment, timeout = 15000) {
  const appeared = await f.page.locator('#depStatus').filter({ hasText: fragment })
    .waitFor({ state: 'visible', timeout }).then(() => true, () => false);
  const actual = await f.page.locator('#depStatus').innerText().catch(() => '(状态文字不存在)');
  assert.ok(appeared, `状态文字应出现「${fragment}」，实际：${actual.slice(0, 200)}`);
}

// 私有：父目录输入回显指定值（切走再切回重渲染后的完成信号；expect 内部轮询等待，
// 超时失败布尔化转 ERR_ASSERTION）。
async function f_waitParentValue(f, value, timeout = 15000) {
  let matched = false;
  try {
    await expect(f.page.locator('#depParentDir'), `父目录输入应回显 ${value}`).toHaveValue(value, { timeout });
    matched = true;
  } catch { matched = false; }
  assert.equal(matched, true, `父目录输入应回显 ${value}`);
}

// 私有：经生产 HTTP 接口读归一后的任务设置（读取通道的真实入口）。
async function f_fetchSettingsApi(f) {
  const r = await f.environment.http.request('GET', '/api/tasks/settings');
  assert.equal(r.status, 200, `任务设置读取应成功（回包：${JSON.stringify(r.json)}）`);
  return r.json.settings;
}

// 私有：装配 npm 命令替身（SC-12 服务端机制命令走同一命令面）——install --no-save <目录> 与
// 无参数 install 均成功，其余 argv 失败；调用记进账本供命令契约断言。替身按真实 npm 行为落链接
// 效果（BUG-20261217-022 起服务端保存后回读校验 node_modules 链接态，不落效果会被判为打开失败）：
// install --no-save 把 node_modules/demo-lib 换成指向该目录的符号链接，无参数 install 换回普通目录。
function f_installNpm(calls) {
  const linkPath = `${i_PROJECT_ROOT}/node_modules/demo-lib`;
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
        fs.rmSync(linkPath, { recursive: true, force: true });
        fs.mkdirSync(linkPath, { recursive: true });
        fs.writeFileSync(`${linkPath}/package.json`, JSON.stringify({ name: 'demo-lib', version: '1.0.0' }));
        return { status: 0, stdout: 'changed 1 package\n', stderr: '' };
      }
      return { status: 1, stdout: '', stderr: '设置页用例世界只装配了 npm install --no-save <目录> 与 npm install\n' };
    },
  });
}

/** 场景：设置页出现「依赖库调试」分区与默认形态（SC-01）——左栏按钮、父目录输入默认空、
 * 保存与状态文字就位、机制说明在位。实现前红灯：左栏按钮不存在。
 * 输入：已初始化看板（无种子条目），从真实页面打开设置页（默认任务流程面板）。
 * 预期：左栏出现「依赖库调试」按钮，点击切入面板 #settings-deps。
 * 预期 2：面板含父目录输入 #depParentDir（默认空）、保存按钮 #depSave、状态文字 #depStatus、
 * 清单区 #depList。
 * 预期 3：机制说明含 npm install --no-save、swift package edit 与「xcode 项目暂不支持」口径。
 * 单号：REQ-20261216-004（SPEC-01 / SPEC-02）
 */
test('SC-01 设置页出现依赖库调试分区与默认形态', async function testDepDebugPanelEntryAndDefaults(t) {
  // 输入：打开设置页（默认面板）
  const f = await i_openSettings(t);

  // 预期 1：左栏按钮与面板（实现前红灯：按钮不存在）
  await f_openDepPanel(f);

  // 预期 2：面板控件就位、父目录默认空
  const parent = f.page.locator('#depParentDir');
  assert.equal(await parent.count(), 1, '面板应有三方库父目录输入 #depParentDir');
  assert.equal(await parent.inputValue(), '', '从未配置时父目录输入应为空');
  assert.equal(await f.page.locator('#depSave').count(), 1, '面板应有保存按钮 #depSave');
  assert.equal(await f.page.locator('#depStatus').count(), 1, '面板应有就近状态文字 #depStatus');
  assert.equal(await f.page.locator('#depList').count(), 1, '面板应有依赖清单区 #depList');

  // 预期 3：机制说明口径
  const panelText = await f.page.locator('#settings-deps').innerText();
  assert.ok(panelText.includes('npm install --no-save'), '说明应写明 js/ts 用 npm install --no-save 本地联调');
  assert.ok(panelText.includes('swift package edit'), '说明应写明 SwiftPM 用 swift package edit 临时联调');
  assert.ok(panelText.includes('xcode 项目暂不支持'), '说明应写明 xcode 项目暂不支持');
});

/** 场景：保存三方库父目录（SC-02）——落盘 depDebug.parentDir、就近反馈「已保存」、切走再切回
 * 回显。实现前红灯：面板与输入不存在。
 * 输入：打开设置页切入「依赖库调试」面板；父目录填 /mock/libs 后点该分区保存。
 * 预期：保存后就近状态文字出现「已保存」。
 * 预期 2：settings.json 落盘 depDebug.parentDir=/mock/libs 且不产生开关记录（独立观测设置文件）。
 * 预期 3：切到「定时发布」再切回后父目录输入回显 /mock/libs。
 * 单号：REQ-20261216-004（SPEC-02）
 */
test('SC-02 保存父目录落盘 depDebug 分区并回显', async function testDepDebugParentDirSavePersistsAndEchoes(t) {
  // 输入：进入面板并填写父目录
  const f = await i_openSettings(t);
  await f_openDepPanel(f);
  const parent = f.page.locator('#depParentDir');
  await parent.fill('/mock/libs');
  await f.page.locator('#depSave').click();

  // 预期 1：就近反馈已保存
  await f_waitStatus(f, '已保存');

  // 预期 2：depDebug 分区落盘（独立观测：读设置文件）
  const file = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(file.depDebug.parentDir, '/mock/libs', `settings.json 应落盘 depDebug.parentDir，实得：${JSON.stringify(file.depDebug)}`);
  assert.deepEqual(file.depDebug.deps, {}, '保存父目录不应产生开关记录');

  // 预期 3：切走再切回（重渲染）后回显
  const nav = f.page.getByRole('navigation', { name: '设置分区', exact: true });
  await nav.getByRole('button', { name: '定时发布', exact: true }).click();
  await nav.getByRole('button', { name: '依赖库调试', exact: true }).click();
  await f_waitParentValue(f, '/mock/libs');
  // 预期：切回后的依赖库调试面板实际回显已保存的父目录（结果断言，实读输入框值）
  assert.equal(await f.page.locator('#depParentDir').inputValue(), '/mock/libs', '切走再切回后父目录输入应真实回显 /mock/libs');
});

/** 场景：依赖清单识别展示与开关可用性（SC-03）——demo-lib 识别到开发目录、diff 同名目录缺
 * package.json 未识别；识别结果展示路径、未识别库开关禁用。实现前红灯：面板不存在。
 * 输入：种子 package.json（demo-lib、diff）+ 父目录 /mock/libs（demo-lib 有含 package.json 的
 * 同名目录；diff 只有空目录）；打开面板。
 * 预期：清单列出两库。
 * 预期 2：demo-lib 行展示开发目录完整路径，「调试模式：demo-lib」开关存在且可用。
 * 预期 3：diff 行显示未识别，「调试模式：diff」开关存在但禁用。
 * 单号：REQ-20261216-004（SPEC-03 / SPEC-09）
 */
test('SC-03 依赖清单识别展示与开关可用性', async function testDepDebugListIdentificationAndSwitchStates(t) {
  // 输入：种子世界并进入面板
  const f = await i_openSettings(t, { seed: f_seedWorld() });
  await f_openDepPanel(f);
  await f_waitDepList(f);
  const list = f.page.locator('#depList');
  const text = await list.innerText();

  // 预期 1：两库都列出
  assert.ok(text.includes('demo-lib'), `清单应列出 demo-lib，实际：${text.slice(0, 300)}`);
  assert.ok(text.includes('diff'), `清单应列出 diff，实际：${text.slice(0, 300)}`);

  // 预期 2：识别库展示路径且开关可用
  assert.ok(text.includes(`${f_LIBS}/demo-lib`), `demo-lib 行应展示开发目录路径，实际：${text.slice(0, 300)}`);
  const onDemo = f.page.getByLabel('调试模式：demo-lib');
  assert.equal(await onDemo.count(), 1, 'demo-lib 行应有「调试模式：demo-lib」开关');
  assert.equal(await onDemo.isEnabled(), true, '识别到开发目录的库开关应可用');

  // 预期 3：未识别库禁用开关（同名目录缺 package.json 不算开发目录）
  assert.ok(text.includes('未识别'), `diff 行应显示未识别，实际：${text.slice(0, 300)}`);
  const onDiff = f.page.getByLabel('调试模式：diff');
  assert.equal(await onDiff.count(), 1, 'diff 行应有「调试模式：diff」开关');
  assert.equal(await onDiff.isEnabled(), false, '未识别到开发目录的库开关应禁用');
});

/** 场景：服务契约拒绝非法 depDebug 分区（SC-04）——parentDir 非字符串、deps 值非布尔均整体拒绝
 * 且不落盘，既有分区不受影响。实现前红灯：服务端忽略未知分区返回 200。
 * 输入：种子已存 scheduledRelease 分区的任务设置；服务契约直发 POST /api/tasks/settings 两种非法
 * depDebug 形态。
 * 预期：parentDir 非字符串返回 400，错误说明指明 depDebug。
 * 预期 2：deps 值非布尔同样返回 400。
 * 预期 3：设置文件不出现 depDebug 键，scheduledRelease 分区原样保留。
 * 单号：REQ-20261216-004（SPEC-02）
 */
test('SC-04 服务契约拒绝非法 depDebug 分区且不落盘', async function testDepDebugPartitionInvalidRejectedByContract(t) {
  // 输入：种子既有分区 + 两种非法 depDebug 保存请求
  const f = await i_openSettings(t, {
    seed(fs) {
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(f_SETTINGS_FILE, JSON.stringify({ scheduledRelease: { enabled: true, intervalWeeks: 2 } }));
    },
  });
  const badDir = await f.environment.http.request('POST', '/api/tasks/settings', { depDebug: { parentDir: 123 } });

  // 预期 1：parentDir 非字符串整体拒绝（实现前红灯：未知分区被忽略返回 200）
  assert.equal(badDir.status, 400, `parentDir 非法应整体拒绝（400），实得：${badDir.status}`);
  assert.match(JSON.stringify(badDir.json), /depDebug/, `错误说明应指明 depDebug：${JSON.stringify(badDir.json)}`);

  const badDeps = await f.environment.http.request('POST', '/api/tasks/settings', { depDebug: { parentDir: '', deps: { 'demo-lib': 'yes' } } });
  // 预期 2：deps 值非布尔同样拒绝
  assert.equal(badDeps.status, 400, `deps 值非布尔应整体拒绝（400），实得：${badDeps.status}`);

  // 预期 3：不落盘、既有分区不受影响
  const file = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(file.depDebug, undefined, '拒绝后不应落 depDebug 分区');
  assert.deepEqual(file.scheduledRelease, { enabled: true, intervalWeeks: 2 }, `既有分区应原样保留：${JSON.stringify(file.scheduledRelease)}`);
});

/** 场景：读取缺省与损坏形态回退默认（SC-05）——从未保存时透出 { parentDir: '', deps: {} }；
 * 脏形态回退缺省、不透出、不报错。实现前红灯：读取不透出 depDebug 分区。
 * 输入：①从未保存任务设置的看板；②种子写入损坏形态 depDebug（parentDir 非字符串、deps 值非布尔）。
 * 操作：分别经 GET /api/tasks/settings 读取归一结果。
 * 预期：从未保存时 depDebug 为 { parentDir: '', deps: {} }。
 * 预期 2：损坏形态时同样为 { parentDir: '', deps: {} }。
 * 单号：REQ-20261216-004（SPEC-02 / SPEC-09）
 */
test('SC-05 读取缺省与损坏形态回退默认', async function testDepDebugLoadDefaultsAndCorruptFallback(t) {
  // 预期 1：从未保存时透出缺省（实现前红灯：无 depDebug 分区）
  const fresh = await i_openSettings(t);
  const freshSettings = await f_fetchSettingsApi(fresh);
  assert.deepEqual(freshSettings.depDebug, { parentDir: '', deps: {} }, `缺省应透出空父目录与空开关表，实得：${JSON.stringify(freshSettings.depDebug)}`);

  // 预期 2：损坏形态回退缺省
  const corrupt = await i_openSettings(t, {
    seed(fs) {
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(f_SETTINGS_FILE, JSON.stringify({ depDebug: { parentDir: 42, deps: { 'demo-lib': 'yes' } } }));
    },
  });
  const corruptSettings = await f_fetchSettingsApi(corrupt);
  assert.deepEqual(corruptSettings.depDebug, { parentDir: '', deps: {} }, `损坏形态应回退缺省，实得：${JSON.stringify(corruptSettings.depDebug)}`);
});

/** 场景：页面勾选后保存，打开与关闭调试模式（SC-12）——BUG-20261217-022 起勾选框只改打算，
 * 点「保存」才经统一应用接口执行：勾选 demo-lib 后保存，状态文字含「已保存」、任务设置落盘
 * true、机制命令为 npm install --no-save <开发目录>；取消勾选再保存，落盘 false、机制命令为无参数
 * npm install。实现前红灯：面板与开关不存在。
 * 输入：种子世界（demo-lib 有开发目录）；npm 替身在命令边界装配并按真实 npm 行为落链接效果
 *（服务端保存后回读校验链接态）。
 * 操作：进入面板勾选开关（不执行命令）、点保存、等完成反馈，独立观测设置文件与 npm 账本；
 * 取消勾选再点保存复测。
 * 预期：勾选后 npm 账本为空；保存后状态文字含「已保存」，设置落盘 deps['demo-lib']=true，
 * 恰好一次 npm 且 argv 为 install --no-save /mock/libs/demo-lib。
 * 预期 2：取消勾选再保存后状态文字含「已保存」，设置落盘 deps['demo-lib']=false，第二次 npm
 * argv 为无参数 install。
 * 单号：REQ-20261216-004（SPEC-05 / SPEC-06）；交互随 BUG-20261217-022 修订
 */
test('SC-12 页面勾选后保存打开与关闭调试模式', async function testDepDebugPanelToggleOnAndOff(t) {
  // 输入：种子世界开板后装配 npm 替身（服务端机制命令走同一命令面）——用户级命令替身落内存卷
  // /mock/bin，开板的卷复位会清掉先注册的替身，故替身须在 i_openSettings 之后注册。
  const f = await i_openSettings(t, { seed: f_seedWorld() });
  const npmCalls = [];
  f_installNpm(npmCalls);
  t.after(() => { mgr.command('npm').t_onRun(null); });
  await f_openDepPanel(f);
  await f_waitDepList(f);
  const sw = f.page.getByLabel('调试模式：demo-lib');
  assert.equal(await sw.count(), 1, 'demo-lib 行应有调试开关');

  // 预期 1：勾选只改打算、保存才执行——完成反馈、落盘 true、机制命令契约
  await sw.check();
  assert.deepEqual(npmCalls, [], `勾选不应执行 npm，实得：${JSON.stringify(npmCalls)}`);
  await f.page.locator('#depSave').click();
  await f_waitStatus(f, '已保存');
  let file = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(file.depDebug.deps['demo-lib'], true, `保存后开关应落盘 true，实得：${JSON.stringify(file.depDebug)}`);
  assert.equal(npmCalls.length, 1, `保存应恰好一次 npm 调用，实际：${JSON.stringify(npmCalls)}`);
  assert.match(npmCalls[0].argv.join(' '), /^install --no-save/, `应执行 npm install --no-save，实得：${JSON.stringify(npmCalls[0].argv)}`);
  assert.ok(npmCalls[0].argv.includes('/mock/libs/demo-lib'), `应把开发目录传给 npm，实得：${JSON.stringify(npmCalls[0].argv)}`);

  // 预期 2：取消勾选再保存——完成反馈、落盘 false、恢复命令契约
  await sw.uncheck();
  await f.page.locator('#depSave').click();
  await f_waitStatus(f, '已保存');
  file = JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE));
  assert.equal(file.depDebug.deps['demo-lib'], false, `关闭后开关应落盘 false，实得：${JSON.stringify(file.depDebug)}`);
  assert.equal(npmCalls.length, 2, `关闭应恰好第二次 npm 调用，实际：${JSON.stringify(npmCalls)}`);
  assert.equal(npmCalls[1].argv.join(' '), 'install', `恢复应执行无参数 npm install，实得：${JSON.stringify(npmCalls[1].argv)}`);
});
