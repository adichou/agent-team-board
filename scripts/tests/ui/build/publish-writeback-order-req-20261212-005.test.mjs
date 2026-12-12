// REQ-20261212-005 发布流程改为 main 全量测试通过后再写回并提交版本号：真实页面与生产前后端，
// 环境边界使用 litenvi-node（npm 命令、内存文件系统、内存 Git；远端用「git 命令」边界上的极简远端
// 代替，见 scripts/tests/lib/publish-remote.mjs）。观察面：npm 命令账本、落盘的版本文件、本地 main /
// dev 分支的提交与文件内容、测试远端的分支指向与推送记录、发布运行目录里的包快照与运行记录。
// 断言一律用 node:assert；Playwright 的 expect 只用于等待页面就绪与发布收尾——配置了 test 脚本的项目点「确认发布」后
// 弹窗立即关闭（进度改在发布页签显示），弹窗关闭不代表发布结束，按钮稍后才变「已发布」。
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

const f_NAMES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_FILES = Object.fromEntries(f_NAMES.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_REVIEWED = Object.fromEntries(Object.entries(f_FILES).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_VERSION = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_REVIEWED }, docs: { commitHash: '01'.repeat(20), files: f_FILES, scopeFp: 'test-scope', scopeStale: false } };
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
// 改后的动作清单：键与界面 data-rel-step 一一对应
const f_STEP_KEYS = ['main-test', 'writeback', 'pack', 'push-main', 'push-dev', 'released', 'npm'];
// main 全量测试之后的六步在测试未通过时的状态（写回并提交及其后都未开始；本地版本包项目不上传）
const f_AFTER_TEST_STOPPED = { writeback: 'pending', pack: 'pending', 'push-main': 'pending', 'push-dev': 'pending', released: 'pending', npm: 'skipped' };

const f_manifest = version => `${JSON.stringify({ name: 'release-demo', version, private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
const f_lock = version => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;

// npm test 全部通过时的 TAP 输出（非 TTY 下 npm test 的真实输出形态）
const f_TAP_PASS = [
  '> release-demo@1.2.2 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  ...Array.from({ length: 12 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`),
  '1..12',
  '# tests 12',
  '# suites 0',
  '# pass 12',
  '# fail 0',
  '# duration_ms 3400.12',
].join('\n');
// npm test 失败时的 TAP 输出：第 3 个用例不通过
const f_TAP_FAIL = [
  '> release-demo@1.2.2 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  'ok 1 - 用例 1',
  'ok 2 - 用例 2',
  'not ok 3 - SC-REQ-BATCH-09 示例失败用例',
  '  ---',
  '  duration_ms: 12.5',
  "  type: 'test'",
  "  location: './tests/release.test.mjs:20:3'",
  "  failureType: 'testCodeFailure'",
  "  error: 'Expected values to be strictly equal:'",
  '  ...',
  ...Array.from({ length: 9 }, (_, i) => `ok ${i + 4} - 用例 ${i + 4}`),
  '1..12',
  '# tests 12',
  '# suites 0',
  '# pass 11',
  '# fail 1',
  '# duration_ms 4100.4',
].join('\n');

// 装配：九份发布文档、package.json 与 package-lock.json 真实提交进 main，dev 指向同一提交并检出
//（看板目录在 dev，工作区干净）；git 命令边界挂可推送的测试远端。npm 命令在命令边界打桩：
// 安装依赖成功、test 返回给定 TAP 输出与退出码；pack / publish 不打桩，交给环境内建实现
//（本地版本包模式生成包快照）。script.atTest 在 test 命令回包前回调一次（把故障注入安排在
// main 全量测试之后）；script.onPack 在 pack 命令执行前回调一次（读取此刻的提交事实）。
async function f_openPublish(t, { pkgVersion = '1.2.2', testOutput = f_TAP_PASS, testStatus = 0, remoteOptions = {} } = {}) {
  const script = { atTest: null, onPack: null };
  let remote;
  const f = await i_openBuild(t, { git: false, versions: [f_VERSION], seed(fs) {
    for (const name of f_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
  }, async setup(env) {
    // 输入：main 提交（九份文档 + 版本文件），dev 指向同一提交并检出；git 命令边界挂测试远端
    remote = i_createPublishRemote(remoteOptions);
    t.after(i_installPublishRemote(remote));
    // npm 命令边界打桩（钩子须在每例开始后安装，用例结束一并卸掉）
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    npm.t_onRun(async call => {
      const [action, name] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'test' || (action === 'run' && name === 'test')) {
        if (script.atTest) await script.atTest();
        return { status: testStatus, stdout: testOutput, stderr: '' };
      }
      if (action === 'pack' && script.onPack) await script.onPack();
      return undefined;
    });
    env.fs.writeTextFile(f_PKG_FILE, f_manifest(pkgVersion));
    env.fs.writeTextFile(f_LOCK_FILE, f_lock(pkgVersion));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_NAMES, 'package.json', 'package-lock.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_log()[0].hash;
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  f.script = script;
  f.remote = remote;
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]'), '发布步骤应提供「发布」入口').toBeVisible();
  return f;
}

function f_text(file) {
  return liteFs.readFileSync(file, 'utf8');
}

// 读取：某个引用（分支名或 HEAD）的提交数、最新提交号、主题与该提交改动的文件清单
function f_tip(f, ref) {
  const git = f.environment.git;
  const count = Number(git.i_run(['rev-list', '--count', ref]).stdout.trim());
  const hash = git.i_run(['rev-parse', '--verify', ref]).stdout.trim();
  const subject = git.i_run(['log', '-1', '--format=%s', ref]).stdout.trim();
  const paths = git.i_run(['diff-tree', '--no-commit-id', '--name-only', '-r', hash]).stdout.trim().split('\n').filter(Boolean).sort();
  return { count, hash, subject, paths };
}

// 读取：基线提交之后某个引用上新增的各提交及其改动的文件清单（按提交由新到旧）
function f_newCommitsSince(f, baseHash) {
  const lines = f.environment.git.i_run(['log', '--format=%H', '--name-only', `${baseHash}..HEAD`]).stdout.trim().split('\n').filter(Boolean);
  const commits = [];
  let current = null;
  for (const line of lines) {
    if (/^[0-9a-f]{40}$/.test(line)) {
      current = [];
      commits.push(current);
    } else {
      current.push(line);
    }
  }
  return commits.map(paths => paths.sort());
}

// 读取：某个引用上 package.json 与 package-lock.json 里的版本号
function f_versionsOn(f, ref) {
  const git = f.environment.git;
  return {
    pkg: JSON.parse(git.i_run(['show', `${ref}:package.json`]).stdout).version,
    lock: JSON.parse(git.i_run(['show', `${ref}:package-lock.json`]).stdout).version,
  };
}

// 读取：工作区里两个版本文件相对 HEAD 的未提交改动（空字符串表示干净）
function f_dirtyVersionFiles(f) {
  return f.environment.git.i_run(['status', '--porcelain', '--', 'package.json', 'package-lock.json']).stdout.trim();
}

// 读取：本次版本计划、发行号 1.2.3 的发布运行记录
function f_run(f) {
  if (!liteFs.existsSync(f_RUNS_ROOT)) return undefined;
  return liteFs.readdirSync(f_RUNS_ROOT).map(id => JSON.parse(f_text(`${f_RUNS_ROOT}/${id}/run.json`))).find(r => r.version === '1.2.3' && r.bldId === i_VERSION.id);
}

// 读取：运行记录里动作清单的「键 → 状态」（落盘事实，不依赖页面）
function f_runSteps(f) {
  return Object.fromEntries((f_run(f)?.steps || []).map(s => [s.key, s.status]));
}

// 读取：运行记录里某一步的失败原因（没有这一步或没有失败原因时为 null）
function f_runStepError(f, key) {
  return (f_run(f)?.steps || []).find(s => s.key === key)?.error ?? null;
}

// 读取：发布运行目录里的安装包文件名清单
function f_tarballs(f) {
  const run = f_run(f);
  return run ? liteFs.readdirSync(`${f_RUNS_ROOT}/${run.id}`).filter(name => name.endsWith('.tgz')) : [];
}

function f_npmCalls(action) {
  return liteChildProcess.t_calls().filter(call => call.command === 'npm' && call.args[0] === action);
}

// 操作：点击「发布」，等检查结束（进入二次确认，或给出「返回」）
async function f_check(f) {
  await f.page.locator('[data-rel-publish]').click();
  await f.page.locator('#bldRelBack, #bldRelGo:not([disabled])').first().waitFor();
}

// 等确认后的发布收尾：弹窗关闭（成功或回到结果面板），或弹窗展示失败原因
function f_waitOutcome(f) {
  const dialog = f.page.locator('#bldPublishWrap');
  return Promise.race([
    dialog.waitFor({ state: 'detached' }),
    dialog.getByText(/失败|待核对/).first().waitFor(),
  ]);
}

// 操作：发布失败后从弹窗「返回」结果面板（弹窗已关闭时不做操作），供重新点「发布」
async function f_backFromFailure(f) {
  const dialog = f.page.locator('#bldPublishWrap');
  if (await dialog.count()) await f.page.locator('#bldRelBack').click();
  await dialog.waitFor({ state: 'detached' });
}

/**
 * 场景：main 全量测试通过后，按新顺序完成发布。
 * 输入：【文件】release-demo，main 与 dev 的 package.json、package-lock.json 版本 1.2.2，清单带 test 脚本；发行号 1.2.3；
 * npm test 12 个用例全过。【界面】点击「发布」→「确认发布」。
 * 预期：发布成功；动作清单七步按 main 全量测试 → 写回版本号并提交 → 打包 → 推送 main → 推送 dev → 置为已发布 →
 * 发布到 npm 的顺序显示，状态依次为前六步成功、最后一步跳过；全程不切换看板目录所在分支。
 * 单号：REQ-20261212-005
 */
test('SC-01 测试通过后按新顺序发布且动作清单按新顺序显示', async function testNewOrderAfterMainTestPasses(t) {
  const f = await f_openPublish(t);
  const git = f.environment.git;
  // 基线：看板目录在 dev 分支，版本文件已提交、工作区干净
  assert.equal(git.i_run(['branch', '--show-current']).stdout.trim(), 'dev', '基线：看板目录应在 dev 分支');
  assert.equal(f_dirtyVersionFiles(f), '', '基线：版本文件应无未提交改动');
  // 输入：检查通过并确认发布
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  // 预期 1：发布成功
  await expect(f.page.locator('[data-rel-publish]'), '发布收尾后按钮应变为已发布').toHaveText('已发布');
  assert.equal(await f.page.locator('[data-rel-publish]').innerText(), '已发布', '测试通过后发布应以成功收尾');
  // 预期 2：动作清单七步按新顺序显示
  const rows = f.page.locator('[data-rel-ver] li[data-rel-step]');
  await rows.first().waitFor({ state: 'visible' });
  assert.equal(await rows.count(), f_STEP_KEYS.length, '动作清单应显示七步');
  assert.deepEqual(await rows.evaluateAll(list => list.map(li => li.dataset.relStep)), f_STEP_KEYS, '动作清单顺序应为 main 全量测试 → 写回并提交 → 打包 → 推送 main → 推送 dev → 置为已发布 → 发布到 npm');
  // 预期 3：各步状态与实际执行一致
  assert.deepEqual(await rows.evaluateAll(list => list.map(li => [li.dataset.relStep, li.dataset.status])), [
    ['main-test', 'done'], ['writeback', 'done'], ['pack', 'done'], ['push-main', 'done'], ['push-dev', 'done'], ['released', 'done'], ['npm', 'skipped'],
  ], '七步状态应为前六步成功、最后一步跳过');
  // 预期 4：看板目录仍在 dev 分支
  assert.equal(git.i_run(['branch', '--show-current']).stdout.trim(), 'dev', '发布后看板目录应仍在 dev 分支');
});

/**
 * 场景：main 全量测试失败时确认发布。
 * 输入：【文件】同 SC-01（版本文件 1.2.2 已提交、工作区干净）；npm test 有 1 个用例失败。【界面】点击「发布」→「确认发布」。
 * 预期：发布失败；版本文件逐字节不变且没有未提交改动，不产生安装包；本地 main 没有新提交，dev 没有改动版本文件的新提交
 *（测试失败后自动提 Bug 的建单提交属既有行为，允许存在）、没有任何推送，版本计划保持未发布；写回并提交及其后的步骤都未开始。
 * 单号：REQ-20261212-005
 */
test('SC-02 测试失败时版本号与仓库都不动', async function testMainTestFailureChangesNothing(t) {
  const f = await f_openPublish(t, { testOutput: f_TAP_FAIL, testStatus: 1 });
  const f_baseHash = f_tip(f, 'HEAD').hash;
  // 基线：main / dev 各一个提交，版本文件 1.2.2，工作区干净
  assert.deepEqual(f_versionsOn(f, 'HEAD'), { pkg: '1.2.2', lock: '1.2.2' }, '基线：dev 的版本文件应为 1.2.2');
  assert.equal(f_tip(f, 'main').count, 1, '基线：main 应只有一个提交');
  const pkgBefore = f_text(f_PKG_FILE), lockBefore = f_text(f_LOCK_FILE);
  // 输入：检查通过并确认发布，等流程收尾
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f);
  // 预期 1：发布以失败收尾
  assert.equal(f_run(f)?.status, 'failed', 'main 全量测试失败时发布应以失败收尾');
  // 预期 2：版本文件逐字节不变，且没有未提交改动
  assert.equal(f_text(f_PKG_FILE), pkgBefore, '测试失败时 package.json 不得被改动');
  assert.equal(f_text(f_LOCK_FILE), lockBefore, '测试失败时 package-lock.json 不得被改动');
  assert.equal(f_dirtyVersionFiles(f), '', '测试失败后版本文件不得留下未提交改动');
  // 预期 3：不产生安装包
  assert.equal(f_npmCalls('pack').length, 0, '测试失败时不得执行 npm pack');
  assert.deepEqual(f_tarballs(f), [], '测试失败时不得产生安装包');
  // 预期 4：main / dev 都没有新提交，没有任何推送，版本计划保持未发布
  assert.equal(f_tip(f, 'main').count, 1, '测试失败时 main 不得新增提交');
  // dev 允许多出「测试失败后自动提 Bug」的建单提交（既有行为），但不得多出改动版本文件的提交
  const newCommits = f_newCommitsSince(f, f_baseHash);
  assert.ok(newCommits.length >= 1, '测试失败后 dev 应多出自动提 Bug 的建单提交（既有行为），否则下一条断言没有对照对象');
  assert.deepEqual(newCommits.filter(paths => paths.some(path => path === 'package.json' || path === 'package-lock.json')), [], '测试失败时 dev 不得新增改动版本文件的提交（自动提 Bug 的建单提交除外）');
  assert.deepEqual(f.remote.pushes.map(p => p.branch), [], '测试失败后不得推送任何分支');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '测试失败时版本计划保持未发布');
  // 预期 5：写回并提交及其后的步骤都未开始
  assert.deepEqual(f_runSteps(f), { 'main-test': 'failed', ...f_AFTER_TEST_STOPPED }, '测试失败后写回并提交及其后的步骤都应未开始');
});

/**
 * 场景：main 全量测试通过后，看板把版本号写回并提交。
 * 输入：【文件】同 SC-01。【界面】点击「发布」→「确认发布」。
 * 预期：dev 新增恰好一个提交，只改 package.json 与 package-lock.json，主题带版本计划编号与发行号；两个文件的版本都是 1.2.3，
 * 提交后这两个文件没有未提交改动。
 * 单号：REQ-20261212-005
 */
test('SC-03 测试通过后写回版本号并只提交两个版本文件', async function testWriteBackCommitsOnlyVersionFiles(t) {
  const f = await f_openPublish(t);
  assert.equal(f_tip(f, 'HEAD').count, 1, '基线：dev 应只有一个提交');
  // 输入：检查通过并确认发布
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), '发布收尾后按钮应变为已发布').toHaveText('已发布');
  assert.equal(await f.page.locator('[data-rel-publish]').innerText(), '已发布', '写回并提交后发布应继续到成功');
  // 预期 1：dev 恰好新增一个提交，只含两个版本文件
  const dev = f_tip(f, 'HEAD');
  assert.equal(dev.count, 2, '写回并提交应在 dev 上恰好新增一个提交');
  assert.deepEqual(dev.paths, ['package-lock.json', 'package.json'], '版本号提交应只包含 package.json 与 package-lock.json');
  // 预期 2：提交主题带版本计划编号与发行号
  assert.ok(dev.subject.includes(i_VERSION.id), `版本号提交主题应带版本计划编号 ${i_VERSION.id}（实际：${dev.subject}）`);
  assert.ok(dev.subject.includes('1.2.3'), `版本号提交主题应带发行号 1.2.3（实际：${dev.subject}）`);
  // 预期 3：两个文件的版本都改为 1.2.3，提交后没有未提交改动
  assert.deepEqual(f_versionsOn(f, 'HEAD'), { pkg: '1.2.3', lock: '1.2.3' }, '提交里的两个版本文件都应为 1.2.3');
  assert.equal(f_dirtyVersionFiles(f), '', '版本号提交后两个版本文件不得再留下未提交改动');
});

/**
 * 场景：版本号提交进入 main 并随发布推送。
 * 输入：【文件】同 SC-01（main 与 dev 指向同一提交）。【界面】点击「发布」→「确认发布」。
 * 预期：main 新增恰好一个提交，只改两个版本文件，主题带版本计划编号；推送后远端 main、dev 与本地指向一致，
 * 两个分支上的版本号都是 1.2.3。
 * 单号：REQ-20261212-005
 */
test('SC-04 版本号提交进入 main 且推送后两个分支版本一致', async function testVersionCommitReachesMain(t) {
  const f = await f_openPublish(t);
  assert.equal(f_tip(f, 'main').count, 1, '基线：main 应只有一个提交');
  // 输入：检查通过并确认发布
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), '发布收尾后按钮应变为已发布').toHaveText('已发布');
  assert.equal(await f.page.locator('[data-rel-publish]').innerText(), '已发布', '版本号进入 main 后发布应以成功收尾');
  // 预期 1：main 恰好新增一个提交，只含两个版本文件，主题带版本计划编号
  const main = f_tip(f, 'main');
  assert.equal(main.count, 2, 'main 应恰好新增一个版本号提交');
  assert.deepEqual(main.paths, ['package-lock.json', 'package.json'], 'main 上的版本号提交应只包含 package.json 与 package-lock.json');
  assert.ok(main.subject.includes(i_VERSION.id), `main 上的版本号提交主题应带版本计划编号（实际：${main.subject}）`);
  // 预期 2：两个分支上的版本号都是 1.2.3
  assert.deepEqual(f_versionsOn(f, 'main'), { pkg: '1.2.3', lock: '1.2.3' }, 'main 上的版本文件应为 1.2.3');
  assert.deepEqual(f_versionsOn(f, 'dev'), { pkg: '1.2.3', lock: '1.2.3' }, 'dev 上的版本文件应为 1.2.3');
  // 预期 3：推送后远端 main、dev 与本地指向一致
  assert.deepEqual(f.remote.pushes.map(p => p.branch), ['main', 'dev'], '应先推送 main 再推送 dev，各一次');
  assert.equal(f.remote.refs.main, f_tip(f, 'main').hash, '远端 main 应指向本地 main 的最新提交');
  assert.equal(f.remote.refs.dev, f_tip(f, 'dev').hash, '远端 dev 应指向本地 dev 的最新提交');
});

/**
 * 场景：版本号已经与发行号一致（例如提前由条目改好）时确认发布。
 * 输入：【文件】main 与 dev 的版本文件都是 1.2.3（已提交、工作区干净）；发行号 1.2.3。【界面】点击「发布」→「确认发布」。
 * 预期：写回并提交一步显示成功；版本文件逐字节不变，dev 与 main 都不新增提交（没有空提交）；照常打包并置为已发布。
 * 单号：REQ-20261212-005
 */
test('SC-05 版本号已一致时不改动文件也不产生空提交', async function testVersionAlreadyCurrentMakesNoCommit(t) {
  const f = await f_openPublish(t, { pkgVersion: '1.2.3' });
  const pkgBefore = f_text(f_PKG_FILE), lockBefore = f_text(f_LOCK_FILE);
  assert.equal(f_tip(f, 'main').count, 1, '基线：main 应只有一个提交');
  // 输入：检查通过并确认发布
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), '发布收尾后按钮应变为已发布').toHaveText('已发布');
  assert.equal(await f.page.locator('[data-rel-publish]').innerText(), '已发布', '版本已一致时同样发布成功');
  // 预期 1：写回并提交一步显示成功
  assert.equal(await f.page.locator('[data-rel-step="writeback"]').getAttribute('data-status'), 'done', '版本已一致时写回并提交一步应显示成功');
  // 预期 2：版本文件逐字节不变，dev 与 main 都不新增提交
  assert.equal(f_text(f_PKG_FILE), pkgBefore, '版本已一致时不得改动 package.json');
  assert.equal(f_text(f_LOCK_FILE), lockBefore, '版本已一致时不得改动 package-lock.json');
  assert.equal(f_tip(f, 'HEAD').count, 1, '版本已一致时 dev 不得产生空提交');
  assert.equal(f_tip(f, 'main').count, 1, '版本已一致时 main 不得产生空提交');
  // 预期 3：照常打包一次
  assert.equal(f_npmCalls('pack').length, 1, '版本已一致时仍应恰好打包一次');
});

/**
 * 场景：打包在写回并提交之后进行。
 * 输入：【文件】同 SC-01；在 npm pack 执行前读取 dev 的提交事实。【界面】点击「发布」→「确认发布」。
 * 预期：pack 执行时 dev 已有带版本计划编号的版本号提交、提交里的版本是 1.2.3；安装包内 package.json 的版本是 1.2.3。
 * 单号：REQ-20261212-005
 */
test('SC-06 打包在写回并提交之后且包内版本是新版本', async function testPackRunsAfterVersionCommit(t) {
  const f = await f_openPublish(t);
  let devAtPack = null, versionsAtPack = null;
  f.script.onPack = () => {
    devAtPack = f_tip(f, 'HEAD');
    versionsAtPack = f_versionsOn(f, 'HEAD');
  };
  // 输入：检查通过并确认发布
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), '发布收尾后按钮应变为已发布').toHaveText('已发布');
  assert.equal(await f.page.locator('[data-rel-publish]').innerText(), '已发布', '打包后发布应以成功收尾');
  // 预期 1：pack 执行时 dev 上已有版本号提交
  assert.equal(f_npmCalls('pack').length, 1, '应恰好打包一次');
  assert.equal(devAtPack?.count, 2, 'pack 执行时 dev 应已有版本号提交');
  assert.ok(devAtPack?.subject.includes(i_VERSION.id), 'pack 执行时 dev 最新提交应是版本号提交');
  assert.deepEqual(versionsAtPack, { pkg: '1.2.3', lock: '1.2.3' }, 'pack 执行时 dev 提交里的版本应为 1.2.3');
  // 预期 2：安装包内 package.json 的版本是 1.2.3
  assert.deepEqual(f_tarballs(f), ['release-demo-1.2.3.tgz'], '安装包文件名应带新版本号');
  const snapshot = JSON.parse(f_text(`${f_RUNS_ROOT}/${f_run(f).id}/release-demo-1.2.3.tgz`));
  assert.equal(JSON.parse(Buffer.from(snapshot.files['package.json'], 'base64').toString('utf8')).version, '1.2.3', '安装包内 package.json 的版本应为新版本号');
});

/**
 * 场景：main 全量测试通过后，写回版本号失败。
 * 输入：【文件】同 SC-01；main 全量测试回包前对 package.json 注入 EACCES。【界面】点击「发布」→「确认发布」；
 * 随后解除注入，返回后重新点击「发布」→「确认发布」。
 * 预期：第一次发布停在写回并提交一步并显示原因；不打包、不推送、两个分支不新增提交、版本文件原样、版本计划未发布；
 * 解除故障后重试成功，dev 上恰好一个版本号提交、全程只打包一次。
 * 单号：REQ-20261212-005
 */
test('SC-07 写回失败停在写回并提交且排除故障后可重试', async function testWriteBackFailureStopsAtStepThenRetry(t) {
  const f = await f_openPublish(t);
  let removeFault = null;
  t.after(() => removeFault?.());
  f.script.atTest = () => {
    removeFault = liteFs.t_inject({ path: f_PKG_FILE, code: 'EACCES' });
  };
  const pkgBefore = f_text(f_PKG_FILE), lockBefore = f_text(f_LOCK_FILE);
  // 输入：第一次确认发布，写回失败
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f);
  removeFault();
  // 预期 1：发布失败，停在写回并提交一步并写明原因
  assert.equal(f_run(f)?.status, 'failed', '写回失败时发布应以失败收尾');
  assert.deepEqual(f_runSteps(f), { 'main-test': 'done', writeback: 'failed', pack: 'pending', 'push-main': 'pending', 'push-dev': 'pending', released: 'pending', npm: 'skipped' }, '写回失败时 main 全量测试应已成功，其后各步都未开始');
  assert.match(String(f_runStepError(f, 'writeback')), /package\.json/, '写回并提交一步应写明失败原因');
  // 预期 2：不打包、不推送，两个分支不新增提交，版本文件原样，版本计划未发布
  assert.equal(f_npmCalls('pack').length, 0, '写回失败后不得执行 npm pack');
  assert.deepEqual(f.remote.pushes.map(p => p.branch), [], '写回失败后不得推送');
  assert.equal(f_tip(f, 'HEAD').count, 1, '写回失败时 dev 不得新增提交');
  assert.equal(f_tip(f, 'main').count, 1, '写回失败时 main 不得新增提交');
  assert.equal(f_text(f_PKG_FILE), pkgBefore, '写回失败时 package.json 应保持原样');
  assert.equal(f_text(f_LOCK_FILE), lockBefore, '写回失败时 package-lock.json 应保持原样');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '写回失败时版本计划保持未发布');
  // 输入：解除故障，返回后重新点「发布」并确认
  await f_backFromFailure(f);
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  // 预期 3：重试成功，dev 与 main 各恰好一个版本号提交，全程只打包一次
  await expect(f.page.locator('[data-rel-publish]'), '发布收尾后按钮应变为已发布').toHaveText('已发布');
  assert.equal(await f.page.locator('[data-rel-publish]').innerText(), '已发布', '排除故障后重试应发布成功');
  assert.equal(f_tip(f, 'HEAD').count, 2, '重试后 dev 应恰好新增一个版本号提交');
  assert.equal(f_tip(f, 'main').count, 2, '重试后 main 应恰好新增一个版本号提交');
  assert.equal(f_npmCalls('pack').length, 1, '重试全程应只打包一次');
});

/**
 * 场景：写回并提交成功、推送 main 成功后，推送 dev 被远端拒绝，解决后重试。
 * 输入：【文件】同 SC-01；测试远端的 dev「远端有本地没有的提交」。【界面】确认发布；随后消除远端分歧，重新检查并确认。
 * 预期：第一次在推送 dev 一步失败，写回并提交、打包、推送 main 已成功；重试直接越过已成功的步骤——dev 与 main 的提交数不变
 *（没有重复提交）、不再打包、不再推 main，只重推 dev 后置为已发布。
 * 单号：REQ-20261212-005
 */
test('SC-08 重试不重复提交版本号也不重复打包', async function testRetrySkipsSucceededWriteBack(t) {
  const f = await f_openPublish(t, { remoteOptions: { diverged: ['dev'] } });
  // 输入：第一次确认发布，推送 dev 被拒
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f);
  // 预期 1：停在推送 dev 一步，写回并提交已成功
  assert.deepEqual(f_runSteps(f), { 'main-test': 'done', writeback: 'done', pack: 'done', 'push-main': 'done', 'push-dev': 'failed', released: 'pending', npm: 'skipped' }, '第一次应停在推送 dev 一步');
  assert.deepEqual([f_tip(f, 'HEAD').count, f_tip(f, 'main').count], [2, 2], '第一次失败时 dev 与 main 应各有一个版本号提交');
  // 输入：消除远端分歧后重试（重新检查并确认）
  f.remote.diverged.clear();
  await f_backFromFailure(f);
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f);
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  // 预期 2：重试成功，只重推 dev
  await expect(f.page.locator('[data-rel-publish]'), '发布收尾后按钮应变为已发布').toHaveText('已发布');
  assert.equal(await f.page.locator('[data-rel-publish]').innerText(), '已发布', '重试后应发布成功');
  assert.deepEqual(f.remote.pushes.map(p => [p.branch, p.ok]), [['main', true], ['dev', false], ['dev', true]], '重试应只重推 dev，不再推 main');
  // 预期 3：dev 与 main 的提交数不变，没有重复提交
  assert.deepEqual([f_tip(f, 'HEAD').count, f_tip(f, 'main').count], [2, 2], '重试不得在 dev 或 main 上重复提交版本号');
  assert.equal(f_dirtyVersionFiles(f), '', '重试后版本文件不得留下未提交改动');
  // 预期 4：不再打包
  assert.equal(f_npmCalls('pack').length, 1, '重试不得重复打包');
});

/**
 * 场景：Node 项目检查通过后查看二次确认窗的发布计划。
 * 输入：【文件】同 SC-01。【界面】点击「发布」，停在二次确认窗。
 * 预期：确认窗的发布计划按 main 全量测试 → 回写版本号并提交 → npm pack → 推送 main → 推送 dev → 置为已发布 → 生成本地版本包 排列。
 * 单号：REQ-20261212-005
 */
test('SC-10 确认窗的发布计划按新顺序排列', async function testConfirmDialogPlansNewOrder(t) {
  const f = await f_openPublish(t);
  // 输入：点击「发布」开始检查，停在二次确认窗
  await f_check(f);
  // 预期：发布计划按新顺序排列
  const dialog = await f.page.locator('#bldPublishWrap').innerText();
  const order = ['运行 main 全量测试', '回写版本号到', '执行 npm pack 生成', '推送本地 main', '推送本地 dev', '已发布', '生成本地版本包'].map(key => dialog.indexOf(key));
  assert.ok(order.every(at => at >= 0), `确认窗应列出完整的发布计划（实际：${dialog}）`);
  assert.deepEqual([...order].sort((a, b) => a - b), order, '发布计划应按 main 全量测试 → 回写并提交 → 打包 → 推送 main → 推送 dev → 置为已发布 → 生成本地版本包 排列');
});
