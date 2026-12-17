// BUG-20261217-022 打开一个库会冲掉另一个库的本地链接（SC-04、SC-05）：设置页「依赖库调试」改为
// 勾选框只改「打算调试哪些库」、由依赖清单下方的「保存」按钮统一触发一次 npm install --no-save。
// 真实页面与生产前后端的黑盒用例，经 lite 链（i_openSettings → lite-board → atb serve）驱动；npm
// 机制命令在命令边界装配替身，替身按真实 npm 行为落效果：只有本条 --no-save 参数里的库是链接。
// 实现前红灯：SC-04 红在勾选即执行 npm、保存按钮不在清单下方；SC-05 红在勾选即执行、不存在
// 「保存后回读拒绝」这条路径。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openSettings } from '../../lib/setting_util.mjs';

const f_LIBS = ['demo-lib-a', 'demo-lib-b'];
const f_LIBS_DIR = '/mock/libs';
const f_SETTINGS_FILE = `${i_BOARD_ROOT}/runtime/tasks/settings.json`;

// 种子形态：项目清单（demo-lib-a、demo-lib-b）+ 父目录 /mock/libs（两个同名开发目录均含 package.json）
// + 任务设置 depDebug 父目录、开关均未打开。
function f_seedWorld() {
  return (seedFs) => {
    seedFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo', version: '1.0.0', dependencies: Object.fromEntries(f_LIBS.map((n) => [n, '1.0.0'])) }));
    for (const name of f_LIBS) {
      seedFs.mkdirSync(`${f_LIBS_DIR}/${name}`, { recursive: true });
      seedFs.writeFileSync(`${f_LIBS_DIR}/${name}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
    }
    seedFs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
    seedFs.writeFileSync(f_SETTINGS_FILE, JSON.stringify({ depDebug: { parentDir: f_LIBS_DIR, deps: {} } }));
  };
}

// 私有：可观察完成信号——左栏「依赖库调试」按钮出现与否布尔化（失败转 ERR_ASSERTION 而非等待超时）。
async function f_waitDepsNav(f, timeout = 6000) {
  const appeared = await f.page.getByRole('navigation', { name: '设置分区', exact: true })
    .getByRole('button', { name: '依赖库调试', exact: true })
    .waitFor({ state: 'attached', timeout }).then(() => true, () => false);
  assert.equal(appeared, true, '设置页左栏应出现「依赖库调试」分区按钮');
}

// 私有：切入「依赖库调试」面板并等两库的开关都出现（清单二阶段加载完成的完成信号）。
async function f_openDepPanel(f) {
  await f_waitDepsNav(f);
  await f.page.getByRole('navigation', { name: '设置分区', exact: true })
    .getByRole('button', { name: '依赖库调试', exact: true }).click();
  const shown = await f.page.locator('#settings-deps').waitFor({ state: 'visible', timeout: 6000 }).then(() => true, () => false);
  assert.equal(shown, true, '「依赖库调试」面板应可见（#settings-deps）');
  const listed = await f.page.getByLabel(`调试模式：${f_LIBS[1]}`).waitFor({ state: 'attached', timeout: 6000 }).then(() => true, () => false);
  assert.equal(listed, true, '面板应列出两个库的调试开关');
}

// 私有：就近状态文字出现指定片段（保存动作完成的完成信号）。
async function f_waitStatus(f, fragment, timeout = 15000) {
  const appeared = await f.page.locator('#depStatus').filter({ hasText: fragment })
    .waitFor({ state: 'visible', timeout }).then(() => true, () => false);
  const actual = await f.page.locator('#depStatus').innerText().catch(() => '(状态文字不存在)');
  assert.ok(appeared, `状态文字应出现「${fragment}」，实际：${actual.slice(0, 200)}`);
}

// 私有：装配 npm 命令替身——按真实 npm 行为落效果：每条命令执行后只有「本条 --no-save 参数里的
// 库」是链接，其余库是 npm 版本的普通目录；linkable 限定替身能够链接的库。每次调用记进账本 calls。
function f_installNpm(calls, { linkable = f_LIBS } = {}) {
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv) {
      calls.push({ argv: [...argv] });
      const joined = argv.join(' ');
      const linkNames = joined === 'install' ? [] : argv.slice(2).map((d) => path.basename(d)).filter((n) => linkable.includes(n));
      fs.mkdirSync(`${i_PROJECT_ROOT}/node_modules`, { recursive: true });
      for (const name of f_LIBS) {
        const p = `${i_PROJECT_ROOT}/node_modules/${name}`;
        fs.rmSync(p, { recursive: true, force: true });
        if (linkNames.includes(name)) fs.symlinkSync(`${f_LIBS_DIR}/${name}`, p, 'dir');
        else {
          fs.mkdirSync(p, { recursive: true });
          fs.writeFileSync(`${p}/package.json`, JSON.stringify({ name, version: '1.0.0' }));
        }
      }
      return { status: 0, stdout: 'added 2 packages\n', stderr: '' };
    },
  });
}

// 私有：读任务设置里各库的开关记录。
function f_settingsDeps(f) {
  return JSON.parse(f.environment.fs.readTextFile(f_SETTINGS_FILE)).depDebug.deps;
}

/** 场景：勾选只改打算，点保存才用一条命令应用全部勾选的库（SC-04）。实现前红灯：勾选即执行 npm，
 * 保存按钮不在清单下方。
 * 输入：种子世界（两库均未打开）；npm 替身按真实 npm 行为只把本条参数里的库做成链接。
 * 操作：进入面板依次勾选 demo-lib-a、demo-lib-b，读 npm 账本；点清单下方的「保存」；独立观测 npm
 * 账本、状态文字、链接态与任务设置。
 * 预期 1：保存按钮在依赖清单列表之后（文档顺序），清单之前没有保存按钮。
 * 预期 2：两次勾选后 npm 账本为空，状态文字提示有未保存的更改。
 * 预期 3：点保存后恰好一条 npm 命令，同时带两个开发目录。
 * 预期 4：状态文字含「已保存」；两个库都是链接；任务设置里两个库都记为 true。
 * 单号：BUG-20261217-022（EXPECT-03 / EXPECT-01 / EXPECT-04）
 */
test('SC-04 勾选后点保存才用一条命令应用全部勾选的库', async function testDepDebugSaveAppliesAllCheckedLibsInOneCommand(t) {
  // 输入：种子世界开板后装配 npm 替身（用户级命令替身落内存卷 /mock/bin，开板的卷复位会清掉
  // 先注册的替身，故替身须在 i_openSettings 之后注册）
  const f = await i_openSettings(t, { seed: f_seedWorld() });
  const npmCalls = [];
  f_installNpm(npmCalls);
  t.after(() => { mgr.command('npm').t_onRun(null); });
  await f_openDepPanel(f);

  // 预期 1：保存按钮位置——在依赖清单之后，清单之前没有保存按钮
  const order = await f.page.evaluate(() => {
    const save = document.querySelector('#depSave');
    const list = document.querySelector('#depList');
    if (!save || !list) return { save: !!save, list: !!list, after: false };
    return { save: true, list: true, after: (save.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_PRECEDING) !== 0 };
  });
  assert.deepEqual(order, { save: true, list: true, after: true }, '「保存」按钮应位于依赖清单列表下方');

  // 输入：依次勾选两个库
  await f.page.getByLabel(`调试模式：${f_LIBS[0]}`).check();
  await f.page.getByLabel(`调试模式：${f_LIBS[1]}`).check();

  // 预期 2：勾选不执行命令，提示有未保存的更改
  assert.deepEqual(npmCalls, [], `勾选不应执行 npm，实得：${JSON.stringify(npmCalls)}`);
  await f_waitStatus(f, '有未保存的更改');

  // 输入：点保存
  await f.page.locator('#depSave').click();
  await f_waitStatus(f, '已保存');

  // 预期 3：恰好一条命令，带两个开发目录
  assert.deepEqual(npmCalls.map((c) => c.argv.slice(2).map((d) => path.basename(d))), [[...f_LIBS]], `应恰好一条命令同时带两个开发目录，实得：${JSON.stringify(npmCalls)}`);

  // 预期 4：两个库都是链接，设置都记为 true
  for (const name of f_LIBS) {
    assert.equal(fs.lstatSync(`${i_PROJECT_ROOT}/node_modules/${name}`).isSymbolicLink(), true, `${name} 保存后应是符号链接`);
  }
  const deps = f_settingsDeps(f);
  assert.deepEqual(deps, { 'demo-lib-a': true, 'demo-lib-b': true }, `两个库都应记为 true，实得：${JSON.stringify(deps)}`);
});

/** 场景：保存后有库没建成链接时如实报失败（SC-05）——点名库名、这批开关不落盘。实现前红灯：勾选
 * 即执行，不存在保存后回读拒绝的路径。
 * 输入：种子世界；npm 替身只能把 demo-lib-a 做成链接（命令仍成功退出）。
 * 操作：勾选两个库后点保存。
 * 预期 1：状态文字含「失败」与 demo-lib-b。
 * 预期 2：任务设置里 demo-lib-b 未记为 true。
 * 单号：BUG-20261217-022（EXPECT-04）
 */
test('SC-05 保存后有库没建成链接时如实报失败', async function testDepDebugSaveReportsLibThatIsNotLinked(t) {
  // 输入：替身只能链接 demo-lib-a
  const f = await i_openSettings(t, { seed: f_seedWorld() });
  f_installNpm([], { linkable: [f_LIBS[0]] });
  t.after(() => { mgr.command('npm').t_onRun(null); });
  await f_openDepPanel(f);
  await f.page.getByLabel(`调试模式：${f_LIBS[0]}`).check();
  await f.page.getByLabel(`调试模式：${f_LIBS[1]}`).check();
  await f.page.locator('#depSave').click();

  // 预期 1：失败反馈点名没建成链接的库
  await f_waitStatus(f, '失败');
  const status = await f.page.locator('#depStatus').innerText();
  assert.ok(status.includes(f_LIBS[1]), `失败反馈应点名 ${f_LIBS[1]}，实际：${status.slice(0, 200)}`);

  // 预期 2：这批开关不落盘
  const deps = f_settingsDeps(f);
  assert.notEqual(deps[f_LIBS[1]], true, `${f_LIBS[1]} 没建成链接时不得记为 true，实得：${JSON.stringify(deps)}`);
});
