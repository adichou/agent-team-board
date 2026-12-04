// REQ-20261201-004 版本发布回写版本号并生成本地安装包：真实页面与生产前后端，环境边界使用
// litenvi-node（npm 命令、内存文件系统、内存 Git）。观察面：npm 命令账本、落盘的版本文件、
// 发布运行目录里的包快照与运行记录、版本计划的发布落账。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_registry = 'https://registry.example.test/';
const f_runsRoot = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_pkgFile = `${i_PROJECT_ROOT}/package.json`;
const f_lockFile = `${i_PROJECT_ROOT}/package-lock.json`;
const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));

const f_manifest = (version, registry) => JSON.stringify({ name: 'release-demo', version, private: false, scripts: { test: 'node --test' }, ...(registry ? { publishConfig: { registry } } : {}) }, null, 2) + '\n';
const f_lock = (version) => JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version }, 'node_modules/left-pad': { version: '1.3.0' } } }, null, 2) + '\n';

async function f_openPublish(t, { release = '1.2.3', pkgVersion = '1.2.2', lock = true, registry = null, pkgText = null } = {}) {
  // 输入：【文件】九份发布文档 + 项目根 package.json（可带 publishConfig.registry）+ 可选 package-lock.json；
  // 【Git】九份发布文档提交进 main，dev 指向同一提交，当前在 dev；package.json 不提交。
  const record = { ...i_VERSION, version: release, name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };
  const f = await i_openBuild(t, { git: false, versions: [record], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(f_pkgFile, pkgText ?? f_manifest(pkgVersion, registry));
    if (lock) fs.writeFileSync(f_lockFile, f_lock(pkgVersion));
  }, async setup(env) {
    // REQ-20261201-010：发布改为先推送 main、dev（内存 Git 无传输能力，用「git 命令」边界上的极简
    // 远端代替本地裸仓库，见 scripts/tests/lib/publish-remote.mjs）；只加环境夹具，断言不变
    t.after(i_installPublishRemote(i_createPublishRemote()));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_names]).status, 0, '发布文档应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '发布文档应实际提交');
    const hash = env.git.i_log()[0].hash;
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '发布夹具应在 dev 分支');
    const saved = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of saved.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (saved.docs.commitHash === '01'.repeat(20)) saved.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(saved));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]'), '发布页签就绪').toBeEnabled();
  return f;
}

function f_calls(command) {
  return liteChildProcess.t_calls().filter(call => call.command === 'npm' && call.args[0] === command);
}

function f_text(file) {
  return liteFs.readFileSync(file, 'utf8');
}

function f_versionRecord(f) {
  return JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
}

function f_runs(f) {
  return f.environment.fs.listDir(f_runsRoot).map(id => JSON.parse(f_text(`${f_runsRoot}/${id}/run.json`)));
}

// 等检查结束：弹窗要么给出可点的「确认发布」，要么给出「返回」（检查未通过）。
async function f_check(f) {
  await f.page.locator('[data-rel-publish]').click();
  await f.page.locator('#bldRelBack, #bldRelGo:not([disabled])').first().waitFor();
}

function f_dialog(f) {
  return f.page.locator('#bldPublishWrap').innerText();
}

// 等确认后的发布收尾：弹窗展示失败原因，或弹窗关闭（成功 / 回到结果面板）。
async function f_waitOutcome(f) {
  const dialog = f.page.locator('#bldPublishWrap');
  await Promise.race([
    dialog.getByText(/失败|待核对/).first().waitFor(),
    dialog.waitFor({ state: 'detached' }),
  ]);
}

function f_assertPublished(f, file) {
  const run = f_runs(f).find(r => r.version === '1.2.3' && r.bldId === i_VERSION.id);
  assert.equal(run?.status, 'succeeded', `${file}：发布运行应以成功收尾`);
  const snapshot = JSON.parse(f_text(`${f_runsRoot}/${run.id}/release-demo-1.2.3.tgz`));
  assert.equal(snapshot.version, '1.2.3', `${file}：包快照的版本应为发行号`);
  const packed = JSON.parse(Buffer.from(snapshot.files['package.json'], 'base64').toString('utf8'));
  assert.equal(packed.version, '1.2.3', `${file}：包内 package.json 的版本应为发行号`);
  assert.equal(packed.name, 'release-demo', `${file}：包内 package.json 的包名不应被改动`);
  return run;
}

/**
 * 场景：未配置 npm 仓库的 Node 项目，在版本发布步骤点击「发布」做检查。
 * 输入：【文件】release-demo，package.json 版本 1.2.2，无 publishConfig.registry；发行号 1.2.3。【界面】点击「发布」。
 * 预期：检查项显示当前版本与发行号且通过，检查阶段不改文件、不执行 npm pack，随后进入二次确认。
 * 单号：REQ-20261201-004
 */
test('SC-01 本地项目检查显示版本且不改文件', async function testLocalCheckShowsVersions(t) {
  const f = await f_openPublish(t);
  const pkgBefore = f_text(f_pkgFile), lockBefore = f_text(f_lockFile);
  // 输入：点击「发布」开始检查。
  await f_check(f);
  // 预期 1：版本检查项通过，并显示包名、当前版本与发行号。
  const dialog = await f_dialog(f);
  assert.match(dialog, /本地版本包/, '未配置仓库的 Node 项目应有本地版本包检查项');
  assert.match(dialog, /本地版本包\s*✓|✓\s*本地版本包|本地版本包[\s\S]{0,40}1\.2\.2[\s\S]{0,20}1\.2\.3/, '检查项应显示当前版本 1.2.2 与发行号 1.2.3');
  assert.equal(await f.page.locator('#bldRelGo').count(), 1, '全部检查通过后应进入二次确认');
  // 预期 2：检查阶段不改任何版本文件，也不执行 npm pack。
  assert.equal(f_text(f_pkgFile), pkgBefore, '检查阶段不得修改 package.json');
  assert.equal(f_text(f_lockFile), lockBefore, '检查阶段不得修改 package-lock.json');
  assert.equal(f_calls('pack').length, 0, '检查阶段不得执行 npm pack');
});

/**
 * 场景：本地项目检查通过后在二次确认窗查看回写计划并取消。
 * 输入：【文件】release-demo，package.json 与 package-lock.json 版本 1.2.2；发行号 1.2.3。【界面】检查通过后点击「取消」。
 * 预期：确认窗说明回写计划与产物文件名；取消后不改文件、不打包、保持未发布。
 * 单号：REQ-20261201-004
 */
test('SC-02 取消确认不改文件不打包', async function testCancelKeepsVersionFiles(t) {
  const f = await f_openPublish(t);
  const pkgBefore = f_text(f_pkgFile), lockBefore = f_text(f_lockFile);
  // 输入：检查通过，查看确认窗。
  await f_check(f);
  // 预期 1：确认窗列出回写计划与将生成的产物文件名。
  const dialog = await f_dialog(f);
  assert.match(dialog, /package\.json/, '确认窗应说明将回写 package.json');
  assert.match(dialog, /package-lock\.json/, '存在 lock 文件时确认窗应说明同步更新');
  assert.match(dialog, /1\.2\.2[\s\S]*1\.2\.3/, '确认窗应显示从当前版本 1.2.2 改为发行号 1.2.3');
  assert.match(dialog, /release-demo-1\.2\.3\.tgz/, '确认窗应显示将生成的产物文件名');
  // 输入：取消。
  await f.page.locator('#bldRelCancel').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  // 预期 2：取消后一切保持原样。
  assert.equal(f_text(f_pkgFile), pkgBefore, '取消后 package.json 不得被修改');
  assert.equal(f_text(f_lockFile), lockBefore, '取消后 package-lock.json 不得被修改');
  assert.equal(f_calls('pack').length, 0, '取消后不得执行 npm pack');
  assert.equal(f_versionRecord(f).release?.confirmedAt, undefined, '取消后版本计划保持未发布');
});

/**
 * 场景：本地项目二次确认后回写版本号、生成安装包并置为已发布。
 * 输入：【文件】release-demo，package.json 与 package-lock.json（含 packages[""]）版本 1.2.2；发行号 1.2.3。【界面】检查通过后点击「确认发布」。
 * 预期：版本文件改为 1.2.3 且其他内容不变，运行目录生成 release-demo-1.2.3.tgz，不上传，版本计划已发布，结果区显示产物路径，不产生 Git 提交。
 * 单号：REQ-20261201-004
 */
test('SC-03 本地项目确认后回写并打包', async function testLocalConfirmWritesAndPacks(t) {
  const f = await f_openPublish(t);
  const commitsBefore = f.environment.git.i_log().length;
  await f_check(f);
  // 输入：确认发布。
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), '本地包生成后按钮标记已发布').toHaveText('已发布');
  // 预期 1：package.json 只改 version 字段，缩进与末尾换行保持。
  const pkgText = f_text(f_pkgFile), pkg = JSON.parse(pkgText);
  assert.equal(pkg.version, '1.2.3', 'package.json 的版本应改为发行号');
  assert.equal(pkg.name, 'release-demo', 'package.json 的包名不应被改动');
  assert.deepEqual(pkg.scripts, { test: 'node --test' }, 'package.json 的其他字段不应被改动');
  assert.ok(pkgText.includes('\n  "name": "release-demo",'), 'package.json 的两空格缩进应保持');
  assert.ok(pkgText.endsWith('}\n'), 'package.json 的末尾换行应保持');
  // 预期 2：package-lock.json 顶层与 packages[""] 同步，其余条目不变。
  const lock = JSON.parse(f_text(f_lockFile));
  assert.equal(lock.version, '1.2.3', 'lock 文件顶层版本应同步');
  assert.equal(lock.packages[''].version, '1.2.3', 'lock 文件 packages[""] 版本应同步');
  assert.deepEqual(lock.packages['node_modules/left-pad'], { version: '1.3.0' }, 'lock 文件的其他依赖条目不应被改动');
  // 预期 3：恰好在确认后打包一次到发布运行目录，包内版本是发行号；不上传。
  const pack = f_calls('pack');
  assert.equal(pack.length, 1, '确认后应恰好执行一次 npm pack');
  assert.ok(pack[0].args.some(arg => arg.startsWith(f_runsRoot)), '产物应保存到发布运行目录');
  assert.equal(pack[0].options?.cwd, i_PROJECT_ROOT, '应在项目根执行 npm pack');
  const run = f_assertPublished(f, '本地打包');
  assert.equal(f_calls('publish').length, 0, '本地版本包模式不得执行 npm publish');
  // 预期 4：版本计划落盘已发布，结果区显示产物路径。
  assert.ok(f_versionRecord(f).release?.confirmedAt, '版本计划应落盘已发布');
  const pane = await f.page.locator('[data-rel-ver]').innerText();
  assert.ok(pane.includes(`${f_runsRoot}/${run.id}/release-demo-1.2.3.tgz`), `发布结果区应显示产物路径（实际：${pane}）`);
  // 预期 5：不产生 Git 提交，分支不变。
  assert.equal(f.environment.git.i_log().length, commitsBefore, '回写版本号不得自动提交 Git');
  assert.equal(f.environment.git.i_run(['branch', '--show-current']).stdout.trim(), 'dev', '发布后应仍在 dev 分支');
});

/**
 * 场景：项目没有 package-lock.json 时确认发布。
 * 输入：【文件】release-demo，只有 package.json（版本 1.2.2）；发行号 1.2.3。【界面】检查通过后点击「确认发布」。
 * 预期：只改 package.json，不新建 lock 文件，照常打包并置为已发布。
 * 单号：REQ-20261201-004
 */
test('SC-04 没有 lock 文件时只改 package.json', async function testNoLockFile(t) {
  const f = await f_openPublish(t, { lock: false });
  await f_check(f);
  // 输入：确认发布。
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), '无 lock 文件时同样标记已发布').toHaveText('已发布');
  // 预期：package.json 改为发行号，不新建 lock 文件，包照常生成。
  assert.equal(JSON.parse(f_text(f_pkgFile)).version, '1.2.3', 'package.json 的版本应改为发行号');
  assert.equal(liteFs.existsSync(f_lockFile), false, '没有 lock 文件时不得新建');
  assert.equal(f_calls('pack').length, 1, '确认后应恰好执行一次 npm pack');
  f_assertPublished(f, '无 lock 文件');
});

/**
 * 场景：package.json 当前版本已经等于发行号时确认发布。
 * 输入：【文件】release-demo，package.json 版本 1.2.3；发行号 1.2.3。【界面】检查通过后点击「确认发布」。
 * 预期：检查与确认阶段不打包；确认后版本文件内容不变，照常生成 1.2.3 的包并置为已发布。
 * 单号：REQ-20261201-004
 */
test('SC-05 版本已一致时照常发布', async function testVersionAlreadyCurrent(t) {
  const f = await f_openPublish(t, { pkgVersion: '1.2.3', lock: false });
  const pkgBefore = f_text(f_pkgFile);
  await f_check(f);
  assert.equal(await f.page.locator('#bldRelGo').count(), 1, '版本一致时检查应通过');
  assert.equal(f_calls('pack').length, 0, '检查阶段不得执行 npm pack');
  // 输入：确认发布。
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), '版本一致时同样标记已发布').toHaveText('已发布');
  // 预期：版本文件内容不变，包照常生成。
  assert.equal(f_text(f_pkgFile), pkgBefore, '版本已一致时不得改动 package.json 内容');
  assert.equal(f_calls('pack').length, 1, '确认后应恰好执行一次 npm pack');
  f_assertPublished(f, '版本已一致');
});

/**
 * 场景：发行号不是合法版本号时点击「发布」。
 * 输入：【文件】release-demo，package.json 版本 1.2.2；发行号 next。【界面】点击「发布」。
 * 预期：版本检查项不通过并指出发行号，不进入二次确认，不改文件、不打包。
 * 单号：REQ-20261201-004
 */
test('SC-06 发行号不合法检查不通过', async function testInvalidReleaseVersion(t) {
  const f = await f_openPublish(t, { release: 'next' });
  const pkgBefore = f_text(f_pkgFile);
  // 输入：点击「发布」开始检查。
  await f_check(f);
  // 预期：检查不通过，原因指出发行号。
  assert.equal(await f.page.locator('#bldRelBack').count(), 1, '发行号不合法时不应进入二次确认');
  const dialog = await f_dialog(f);
  assert.match(dialog, /本地版本包[\s\S]{0,200}next/, '版本检查项应不通过并指出发行号 next');
  assert.equal(await f.page.locator('#bldRelGo').count(), 0, '不通过时不得提供确认发布按钮');
  assert.equal(f_text(f_pkgFile), pkgBefore, '检查不通过时不得修改 package.json');
  assert.equal(f_calls('pack').length, 0, '检查不通过时不得执行 npm pack');
});

/**
 * 场景：package.json 不是合法 JSON 时点击「发布」。
 * 输入：【文件】项目根 package.json 内容为「{ 坏掉的清单」；发行号 1.2.3。【界面】点击「发布」。
 * 预期：版本检查项不通过并说明 package.json 无法读取，不进入二次确认，文件内容不变。
 * 单号：REQ-20261201-004
 */
test('SC-07 清单不可用检查不通过', async function testBrokenManifest(t) {
  const f = await f_openPublish(t, { pkgText: '{ 坏掉的清单' });
  // 输入：点击「发布」开始检查。
  await f_check(f);
  // 预期：检查不通过，原因指向 package.json。
  assert.equal(await f.page.locator('#bldRelBack').count(), 1, '清单不可用时不应进入二次确认');
  const dialog = await f_dialog(f);
  assert.match(dialog, /本地版本包[\s\S]{0,200}package\.json/, '版本检查项应不通过并指向 package.json');
  assert.equal(f_text(f_pkgFile), '{ 坏掉的清单', '检查不得改写损坏的 package.json');
  assert.equal(f_calls('pack').length, 0, '检查不通过时不得执行 npm pack');
});

/**
 * 场景：确认发布时版本文件无法读写。
 * 输入：【文件】release-demo，package.json 版本 1.2.2；发行号 1.2.3。检查通过后对 package.json 的文件操作注入 EACCES，再点击「确认发布」。
 * 预期：发布失败并显示原因，不打包、不上传，版本文件保持原样，版本计划保持未发布。
 * 单号：REQ-20261201-004
 */
test('SC-08 回写失败发布失败', async function testWriteBackFailure(t) {
  const f = await f_openPublish(t);
  await f_check(f);
  const pkgBefore = f_text(f_pkgFile), lockBefore = f_text(f_lockFile);
  // 输入：版本文件不可读写后确认发布。
  const remove = liteFs.t_inject({ path: f_pkgFile, code: 'EACCES' });
  t.after(remove);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f);
  remove();
  // 预期 1：失败原因可见，不打包、不上传。
  assert.match(await f.page.locator('#buildView').innerText(), /失败/, '回写失败应给出失败反馈');
  assert.equal(f_calls('pack').length, 0, '回写失败后不得执行 npm pack');
  assert.equal(f_calls('publish').length, 0, '回写失败后不得上传');
  // 预期 2：版本文件保持原样，版本计划保持未发布。
  assert.equal(f_text(f_pkgFile), pkgBefore, '回写失败时 package.json 应保持原样');
  assert.equal(f_text(f_lockFile), lockBefore, '回写失败时 package-lock.json 应保持原样');
  assert.equal(f_versionRecord(f).release?.confirmedAt, undefined, '回写失败后版本计划保持未发布');
});

/**
 * 场景：确认发布时 npm pack 失败。
 * 输入：【文件】release-demo，package.json 版本 1.2.2；发行号 1.2.3。确认时 npm pack 返回非零退出与错误信息。
 * 预期：发布失败并显示 npm 错误信息；版本文件保留已回写的 1.2.3；版本计划保持未发布；不上传。
 * 单号：REQ-20261201-004
 */
test('SC-09 打包失败保留回写', async function testPackFailureKeepsWriteBack(t) {
  const f = await f_openPublish(t);
  await f_check(f);
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(call => call.argv[0] === 'pack' ? { status: 1, stdout: '', stderr: 'npm error 打包脚本失败' } : undefined);
  // 输入：确认发布。
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f);
  // 预期 1：失败原因可见，不上传、保持未发布。
  assert.match(await f.page.locator('#buildView').innerText(), /打包脚本失败/, '打包失败应显示 npm 的错误信息');
  assert.equal(f_calls('pack').length, 1, '失败来自一次实际的 npm pack 调用');
  assert.equal(f_calls('publish').length, 0, '打包失败后不得上传');
  assert.equal(f_versionRecord(f).release?.confirmedAt, undefined, '打包失败后版本计划保持未发布');
  // 预期 2：已回写的版本号保留。
  assert.equal(JSON.parse(f_text(f_pkgFile)).version, '1.2.3', '打包失败时 package.json 应保留回写的发行号');
  assert.equal(JSON.parse(f_text(f_lockFile)).version, '1.2.3', '打包失败时 package-lock.json 应保留回写的发行号');
});

/**
 * 场景：npm pack 正常退出但返回的包版本与清单不一致。
 * 输入：【文件】release-demo，package.json 版本 1.2.2；发行号 1.2.3。确认时 npm pack 返回版本 9.9.9 的产物信息。
 * 预期：发布失败并说明产物校验不通过；版本文件保留 1.2.3；不上传、保持未发布。
 * 单号：REQ-20261201-004
 */
test('SC-10 产物校验失败', async function testPackOutputMismatch(t) {
  const f = await f_openPublish(t);
  await f_check(f);
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(call => call.argv[0] === 'pack' ? { status: 0, stdout: JSON.stringify([{ filename: 'release-demo-9.9.9.tgz', name: 'release-demo', version: '9.9.9' }]), stderr: '' } : undefined);
  // 输入：确认发布。
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f);
  // 预期：发布失败，产物不落账，版本文件保留回写。
  assert.equal(f_calls('publish').length, 0, '产物校验失败后不得上传');
  assert.equal(f_versionRecord(f).release?.confirmedAt, undefined, '产物校验失败后版本计划保持未发布');
  assert.equal(JSON.parse(f_text(f_pkgFile)).version, '1.2.3', '产物校验失败时 package.json 应保留回写的发行号');
  assert.equal(f_runs(f).some(r => r.status === 'succeeded'), false, '产物校验失败不得记为发布成功');
});

/**
 * 场景：已配置 npm 仓库、package.json 版本落后于发行号的项目发布。
 * 输入：【文件】release-demo，package.json 版本 1.2.2，publishConfig.registry 指向模拟仓库；发行号 1.2.3。【界面】检查通过后点击「确认发布」。
 * 预期：检查通过并展示 1.2.2 → 1.2.3 与仓库；确认后先回写、再打包、再上传该产物恰好一次，版本计划已发布。
 * 单号：REQ-20261201-004
 */
test('SC-11 已配置仓库回写后打包并上传', async function testRegistryWriteBackThenPublish(t) {
  const f = await f_openPublish(t, { registry: f_registry });
  const pkgBefore = f_text(f_pkgFile);
  // 输入：点击「发布」开始检查。
  await f_check(f);
  // 预期 1：版本不一致不再阻断检查，确认窗展示当前版本、发行号与仓库；检查阶段不改文件、不打包。
  assert.equal(await f.page.locator('#bldRelGo').count(), 1, '版本落后时检查仍应通过并进入二次确认');
  const dialog = await f_dialog(f);
  assert.match(dialog, /npm 发布/, '已配置仓库的项目应有 npm 发布检查项');
  assert.match(dialog, /1\.2\.2[\s\S]*1\.2\.3/, '确认窗应显示从 1.2.2 回写到 1.2.3');
  assert.ok(dialog.includes(f_registry), '确认窗应显示目标仓库');
  assert.equal(f_text(f_pkgFile), pkgBefore, '检查阶段不得修改 package.json');
  assert.equal(f_calls('pack').length, 0, '检查阶段不得执行 npm pack');
  // 输入：确认发布。
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), '上传成功后按钮标记已发布').toHaveText('已发布');
  // 预期 2：回写先于打包，打包先于上传，上传的是回写后生成的产物。
  assert.equal(JSON.parse(f_text(f_pkgFile)).version, '1.2.3', '确认后 package.json 应改为发行号');
  const ledger = liteChildProcess.t_calls().filter(call => call.command === 'npm' && ['pack', 'publish'].includes(call.args[0]));
  assert.deepEqual(ledger.map(call => call.args[0]), ['pack', 'publish'], '应先打包再上传，各恰好一次');
  assert.ok(ledger[1].args.some(arg => arg.endsWith('release-demo-1.2.3.tgz')), '应上传回写后生成的产物');
  f_assertPublished(f, '已配置仓库');
  assert.ok(f_versionRecord(f).release?.confirmedAt, '仓库确认后版本计划应落盘已发布');
});

/**
 * 场景：发行号带预发布号时合法，一节两段（如 1.3）时不合法。
 * 输入：【文件】release-demo，package.json 版本 1.2.2；发行号分别为 1.2.0-beta.1 与 1.3（两组独立夹具）。【界面】各点一次「发布」。
 * 预期：1.2.0-beta.1 通过检查进入二次确认；1.3 检查不通过并指出 1.3，不改文件、不打包。
 * 单号：REQ-20261201-004
 */
test('SC-12 预发布号合法而一节两段不合法', async function testPrereleaseLegalShortIllegal(t) {
  // 场景一：预发布号发行号合法。
  const f = await f_openPublish(t, { release: '1.2.0-beta.1' });
  const pkgBefore = f_text(f_pkgFile);
  await f_check(f);
  assert.equal(await f.page.locator('#bldRelGo').count(), 1, '预发布号 1.2.0-beta.1 应通过检查');
  assert.match(await f_dialog(f), /1\.2\.0-beta\.1/, '确认窗应显示带预发布号的发行号');
  assert.equal(f_calls('pack').length, 0, '检查阶段不得执行 npm pack');
  // 场景二：一节两段的发行号不合法（独立夹具；页面状态缓存发行号，不经 UI 直接改盘）。
  const g = await f_openPublish(t, { release: '1.3' });
  await f_check(g);
  assert.equal(await g.page.locator('#bldRelBack').count(), 1, '发行号 1.3 不应进入二次确认');
  const dialog = await f_dialog(g);
  assert.match(dialog, /1\.3/, '检查不通过应指出发行号 1.3');
  assert.equal(await g.page.locator('#bldRelGo').count(), 0, '不通过时不得提供确认发布按钮');
  assert.equal(f_text(f_pkgFile), pkgBefore, '两次检查都不得修改 package.json');
  assert.equal(f_calls('pack').length, 0, '两次检查都不得执行 npm pack');
});

/**
 * 场景：检查阶段读不到 package.json（文件不存在类错误）。
 * 输入：【文件】release-demo 夹具就绪后，对 package.json 的读取注入 ENOENT；发行号 1.2.3。【界面】点击「发布」。
 * 预期：版本检查项不通过并说明 package.json 读不到，不进入二次确认，不打包。
 * 单号：REQ-20261201-004
 */
test('SC-13 清单读不到时检查不通过', async function testMissingManifestBlocksPublish(t) {
  const f = await f_openPublish(t);
  // 输入：package.json 不可读后点击「发布」。
  const remove = liteFs.t_inject({ path: f_pkgFile, code: 'ENOENT' });
  t.after(remove);
  await f_check(f);
  remove();
  // 预期：检查不通过并指向 package.json，不进入二次确认、不打包。
  assert.equal(await f.page.locator('#bldRelBack').count(), 1, '清单读不到时不应进入二次确认');
  const dialog = await f_dialog(f);
  assert.match(dialog, /本地版本包[\s\S]{0,200}package\.json/, '版本检查项应不通过并指向 package.json');
  assert.equal(await f.page.locator('#bldRelGo').count(), 0, '不通过时不得提供确认发布按钮');
  assert.equal(f_calls('pack').length, 0, '检查不通过时不得执行 npm pack');
  assert.equal(liteFs.existsSync(f_pkgFile), true, '夹具文件本身不应被删除');
});

/**
 * 场景：package.json 是合法 JSON 但没有包名（name）。
 * 输入：【文件】项目根 package.json 内容为 {"version":"1.2.2"}；发行号 1.2.3。【界面】点击「发布」。
 * 预期：版本检查项不通过并说明缺少包名，不进入二次确认，文件内容不变。
 * 单号：REQ-20261201-004
 */
test('SC-14 清单缺包名时检查不通过', async function testManifestNoNameBlocksPublish(t) {
  const pkgText = JSON.stringify({ version: '1.2.2' }, null, 2) + '\n';
  const f = await f_openPublish(t, { pkgText, lock: false });
  // 输入：点击「发布」开始检查。
  await f_check(f);
  // 预期：检查不通过并指出缺少包名，不进入二次确认、不打包、文件不变。
  assert.equal(await f.page.locator('#bldRelBack').count(), 1, '缺少包名时不应进入二次确认');
  const dialog = await f_dialog(f);
  assert.match(dialog, /本地版本包[\s\S]{0,200}(包名|name)/, '版本检查项应不通过并说明缺少包名');
  assert.equal(await f.page.locator('#bldRelGo').count(), 0, '不通过时不得提供确认发布按钮');
  assert.equal(f_text(f_pkgFile), pkgText, '检查不得改写缺包名的 package.json');
  assert.equal(f_calls('pack').length, 0, '检查不通过时不得执行 npm pack');
});

/**
 * 场景：打包失败后排除故障重新点击「发布」重试。
 * 输入：【文件】release-demo，版本文件 1.2.2；发行号 1.2.3。第一次确认时 npm pack 非零退出，随后解除注入再点「发布」并确认。
 * 预期：失败后版本号保留 1.2.3；重检通过且确认窗标明「已是 1.2.3，不改动」；重试打包成功并置为已发布。
 * 单号：REQ-20261201-004
 */
test('SC-15 打包失败后重试成功', async function testPackFailureThenRetry(t) {
  const f = await f_openPublish(t);
  await f_check(f);
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(call => call.argv[0] === 'pack' ? { status: 1, stdout: '', stderr: 'npm error 打包脚本失败' } : undefined);
  // 输入：第一次确认发布，打包失败。
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f);
  assert.match(await f.page.locator('#buildView').innerText(), /打包脚本失败/, '第一次发布应显示 npm 错误信息');
  assert.equal(f_versionRecord(f).release?.confirmedAt, undefined, '失败后版本计划保持未发布');
  // 输入：解除故障，从失败弹窗返回后重新点击「发布」。
  npm.t_onRun(null);
  await f.page.locator('#bldRelBack').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await f_check(f);
  // 预期 1：重检通过，确认窗显示当前版本等于发行号、不改动。
  assert.equal(await f.page.locator('#bldRelGo').count(), 1, '排除故障后重检应通过');
  assert.match(await f_dialog(f), /已是 1\.2\.3/, '重检确认窗应标明版本已一致不改动');
  // 输入：确认发布。
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), '重试成功后按钮标记已发布').toHaveText('已发布');
  // 预期 2：重试恰好一次成功打包，版本计划已发布。
  assert.equal(f_calls('pack').length, 2, '两次发布共两次 npm pack（第一次失败、第二次成功）');
  f_assertPublished(f, '打包失败重试');
  assert.ok(f_versionRecord(f).release?.confirmedAt, '重试成功后版本计划应落盘已发布');
});

/**
 * 场景：scoped 包名的项目发布，产物文件名去 @ 并把 / 换成 -。
 * 输入：【文件】@scope/release-demo，package.json 版本 1.2.2（无 lock）；发行号 1.2.3。【界面】检查通过后点「确认发布」。
 * 预期：确认窗与运行目录的产物名都是 scope-release-demo-1.2.3.tgz，包内包名与版本正确，置为已发布。
 * 单号：REQ-20261201-004
 */
test('SC-16 scoped 包名产物文件名转换', async function testScopedArtifactName(t) {
  const f = await f_openPublish(t, { lock: false, pkgText: f_manifest('1.2.2', null).replace('"name": "release-demo"', '"name": "@scope/release-demo"') });
  await f_check(f);
  // 预期 1：确认窗显示转换后的产物文件名。
  assert.match(await f_dialog(f), /scope-release-demo-1\.2\.3\.tgz/, '确认窗应显示 scoped 包名转换后的产物名');
  // 输入：确认发布。
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), 'scoped 包项目同样标记已发布').toHaveText('已发布');
  // 预期 2：运行目录产物名为 scope-release-demo-1.2.3.tgz，包内包名与版本正确。
  const run = f_runs(f).find(r => r.version === '1.2.3' && r.bldId === i_VERSION.id);
  assert.equal(run?.status, 'succeeded', 'scoped 包项目发布运行应以成功收尾');
  const snapshot = JSON.parse(f_text(`${f_runsRoot}/${run.id}/scope-release-demo-1.2.3.tgz`));
  const packed = JSON.parse(Buffer.from(snapshot.files['package.json'], 'base64').toString('utf8'));
  assert.equal(snapshot.version, '1.2.3', '包快照版本应为发行号');
  assert.equal(packed.name, '@scope/release-demo', '包内包名应保持 scoped 原名');
  assert.equal(packed.version, '1.2.3', '包内版本应为发行号');
  assert.equal(f_calls('pack').length, 1, 'scoped 包项目应恰好一次 npm pack');
  assert.equal(f_calls('publish').length, 0, '本地版本包模式不得执行 npm publish');
});

/**
 * 场景：已配置仓库的项目回写打包成功、版本计划置为已发布后，上传被仓库拒绝（明确失败，非结果不明）。
 * 输入：【文件】release-demo，版本 1.2.2，publishConfig.registry 指向模拟仓库；发行号 1.2.3。确认时 npm publish 返回非零与 E403。
 * 预期：发布失败并显示 npm 错误信息；打包恰好一次、上传未成功；版本计划保持已发布（REQ-20261201-010
 * 人工确认口径：先置为已发布再上传 npm，npm 失败不回退已发布），主按钮显示「已发布」并提供只重发
 * npm 的重试入口；已回写的 1.2.3 保留。
 * 单号：REQ-20261201-004、REQ-20261201-010
 */
test('SC-17 带仓库上传失败保留回写与已发布', async function testRegistryUploadFailureKeepsWriteBack(t) {
  const f = await f_openPublish(t, { registry: f_registry });
  await f_check(f);
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(call => call.argv[0] === 'publish' ? { status: 1, stdout: '', stderr: 'npm error E403 禁止发布' } : undefined);
  // 输入：确认发布。
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f);
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  // 预期 1：失败反馈显示 npm 错误信息；打包一次、没有成功上传。
  assert.match(await f.page.locator('#buildView').innerText(), /E403/, '上传失败应显示 npm 的错误信息');
  assert.equal(f_calls('pack').length, 1, '上传失败前应已打包一次');
  assert.equal(f_calls('publish').length, 1, '失败来自一次实际的 npm publish 调用');
  assert.equal(f_runs(f).some(r => r.status === 'succeeded'), false, '上传失败不得记为发布成功');
  // 预期 2：REQ-20261201-010 口径——npm 失败不回退已发布：主按钮保持「已发布」，单独提供只重发 npm 的重试入口。
  await expect(f.page.locator('[data-rel-publish]'), 'npm 失败不回退已发布：主按钮应显示已发布').toHaveText('已发布');
  assert.equal(await f.page.locator('[data-rel-retry-publish]').count(), 1, 'npm 未完成时应提供只重新上传 npm 的重试入口');
  assert.ok(f_versionRecord(f).release?.confirmedAt, 'npm 上传失败后版本计划保持已发布（确认落账不回退）');
  // 预期 3：已回写的版本号保留。
  assert.equal(JSON.parse(f_text(f_pkgFile)).version, '1.2.3', '上传失败时 package.json 应保留回写的发行号');
  assert.equal(JSON.parse(f_text(f_lockFile)).version, '1.2.3', '上传失败时 package-lock.json 应保留回写的发行号');
});

/**
 * 场景：二次确认窗点遮罩关闭。
 * 输入：【文件】release-demo，版本文件 1.2.2；发行号 1.2.3。检查通过后在确认窗点遮罩空白处关闭。
 * 预期：弹窗关闭，不改版本文件、不执行 npm pack，版本计划保持未发布。
 * 单号：REQ-20261201-004
 */
test('SC-18 遮罩关闭取消不改文件', async function testMaskCloseCancels(t) {
  const f = await f_openPublish(t);
  const pkgBefore = f_text(f_pkgFile), lockBefore = f_text(f_lockFile);
  // 输入：检查通过后点遮罩空白处（避开中央弹窗）。
  await f_check(f);
  await f.page.locator('#bldPublishWrap').click({ position: { x: 2, y: 2 } });
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  // 预期：取消路径一致——文件不变、不打包、保持未发布。
  assert.equal(f_text(f_pkgFile), pkgBefore, '遮罩关闭后 package.json 不得被修改');
  assert.equal(f_text(f_lockFile), lockBefore, '遮罩关闭后 package-lock.json 不得被修改');
  assert.equal(f_calls('pack').length, 0, '遮罩关闭后不得执行 npm pack');
  assert.equal(f_calls('publish').length, 0, '遮罩关闭后不得上传');
  assert.equal(f_versionRecord(f).release?.confirmedAt, undefined, '遮罩关闭后版本计划保持未发布');
});
