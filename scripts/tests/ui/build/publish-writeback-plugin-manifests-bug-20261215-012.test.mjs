// BUG-20261215-012 发布写回版本号覆盖插件清单 plugin.json：真实页面与生产前后端，环境边界使用
// litenvi-node（npm 命令、内存文件系统、内存 Git；远端用「git 命令」边界上的极简远端，见
// scripts/tests/lib/publish-remote.mjs）。覆盖面：写回版本号并提交时，存在的三份插件清单
//（.zcode-plugin / .claude-plugin / .codex-plugin 下的 plugin.json）与 package.json 一并改为
// 发行号（dev 与 main 同一提交口径，只替换 version 字段、其他字节保留）；清单缺 version 字段
// 或不是合法 JSON 时跳过该清单并在写回步骤说明列明；清单读取失败时写回整体失败、不写任何文件；
// 存量「清单版本落后于包版本」时发布自动检查以提醒项（△）列明且不阻断。无清单项目的写回行为
// 属 REQ-20261212-005 既有用例范围（夹具无清单即现状），本文件不重复覆盖（护栏不登记）。
// 断言保留在用例本体；helper 只做装配、操作与读取，返回独立观测事实。
// 用例注释格式：用例上方「场景 / 输入 / 预期 / 单号」四要素；断言按「预期 1/2/…」逐条注释。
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
const f_VERSION = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'BUG-20261215-012', commits: ['01'.repeat(20)] }], review: { files: f_REVIEWED }, docs: { commitHash: '01'.repeat(20), files: f_FILES, scopeFp: 'test-scope', scopeStale: false } };
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
// 三份插件清单的真实形状参照仓库既有清单（name/version/description/author/license/keywords），
// 夹具按同一构造生成，避免手写一行干净 JSON 充当真实输出。
const f_MANIFEST_PATHS = { zcode: '.zcode-plugin/plugin.json', claude: '.claude-plugin/plugin.json', codex: '.codex-plugin/plugin.json' };
const f_MANIFEST_FILES = Object.values(f_MANIFEST_PATHS);
const f_VERSION_FILES = ['package.json', 'package-lock.json', ...f_MANIFEST_FILES];
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
// npm test 全部通过时的 TAP 输出（非 TTY 下 npm test 的真实输出形态）
const f_TAP_PASS = [
  '> release-demo@1.2.2 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  ...Array.from({ length: 12 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`),
  '1..12',
  '# tests 12',
  '# pass 12',
  '# fail 0',
].join('\n');

const f_pkg = version => `${JSON.stringify({ name: 'release-demo', version, private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } }, null, 2)}\n`;
const f_lock = version => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;
const f_plugin = version => `${JSON.stringify({ name: 'release-demo', version, description: '示例插件清单', author: { name: 'demo' }, license: 'MIT', keywords: ['demo'] }, null, 2)}\n`;
// SC-02 的两份异常清单：一份缺 version 字段、一份截断的非法 JSON（真实损坏形态，不是干净短语）
const f_PLUGIN_NO_VERSION = `${JSON.stringify({ name: 'release-demo', description: '示例插件清单（缺 version）', author: { name: 'demo' }, license: 'MIT' }, null, 2)}\n`;
const f_PLUGIN_BROKEN = '{\n  "name": "release-demo",\n  "version": "1.2.2",\n';

// 版本文件期望文本：手工把夹具文本里的 version 行替换成目标版本（与实现的 JSON 定位替换无关，
// 用于逐字节断言「只替换 version 字段、其他内容与格式不动」）。
const f_withVersion = (text, version) => text.replace(/"version": "[^"]*"/, `"version": "${version}"`);

// 装配：九份发布文档、package.json、package-lock.json 与三份插件清单真实提交进 main，dev 指向
// 同一提交并检出（看板目录在 dev，工作区干净）；git 命令边界挂可推送的测试远端。npm 命令在
// 命令边界打桩：安装依赖成功、test 返回通过 TAP；pack 不打桩交给环境内建实现。script.atTest
// 在 test 命令回包前回调一次（把故障注入安排在 main 全量测试之后、写回之前）。
// manifests 缺省按 pkgVersion 生成三份正常清单；显式传入时按给定文本落盘。
async function f_openPublish(t, { pkgVersion = '1.2.2', manifests } = {}) {
  const pluginTexts = manifests ?? { zcode: f_plugin(pkgVersion), claude: f_plugin(pkgVersion), codex: f_plugin(pkgVersion) };
  const script = { atTest: null };
  let remote;
  const f = await i_openBuild(t, { git: false, versions: [f_VERSION], seed(fs) {
    for (const name of f_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
  }, async setup(env) {
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    npm.t_onRun(async call => {
      const [action, name] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'test' || (action === 'run' && name === 'test')) {
        if (script.atTest) await script.atTest();
        return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      }
      return undefined;
    });
    env.fs.writeTextFile(f_PKG_FILE, f_pkg(pkgVersion));
    env.fs.writeTextFile(f_LOCK_FILE, f_lock(pkgVersion));
    for (const [key, file] of Object.entries(f_MANIFEST_PATHS)) env.fs.writeTextFile(`${i_PROJECT_ROOT}/${file}`, pluginTexts[key]);
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_NAMES, ...f_VERSION_FILES]).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 BUG-20261215-012']).status, 0, '夹具应实际提交');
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

// 读取：基线提交之后某个引用上新增提交里改动过的版本文件清单（自动提 Bug 的建单提交不算）
function f_versionPathsChangedSince(f, baseHash, ref = 'HEAD') {
  const out = f.environment.git.i_run(['log', '--format=%H', '--name-only', `${baseHash}..${ref}`]).stdout.trim();
  if (!out) return [];
  const lines = out.split('\n').filter(Boolean);
  const touched = new Set();
  for (const line of lines) if (!/^[0-9a-f]{40}$/.test(line) && f_VERSION_FILES.includes(line)) touched.add(line);
  return [...touched].sort();
}

// 读取：某个引用上给定文件清单里的 version 字段值（文件：值 映射）
function f_versionsOn(f, ref, files = f_VERSION_FILES) {
  const git = f.environment.git;
  return Object.fromEntries(files.map(file => [file, JSON.parse(git.i_run(['show', `${ref}:${file}`]).stdout).version]));
}

// 读取：工作区里版本文件相对 HEAD 的未提交改动（空字符串表示干净）
function f_dirtyVersionFiles(f) {
  return f.environment.git.i_run(['status', '--porcelain', '--', ...f_VERSION_FILES]).stdout.trim();
}

// 读取：发行号 1.2.3 的发布运行记录与动作清单「键 → 状态」（落盘事实，不依赖页面）
function f_run(f) {
  if (!liteFs.existsSync(f_RUNS_ROOT)) return undefined;
  return liteFs.readdirSync(f_RUNS_ROOT).map(id => JSON.parse(f_text(`${f_RUNS_ROOT}/${id}/run.json`))).find(r => r.version === '1.2.3' && r.bldId === i_VERSION.id);
}
function f_runSteps(f) {
  return Object.fromEntries((f_run(f)?.steps || []).map(s => [s.key, s.status]));
}
function f_runStepDetail(f, key) {
  return (f_run(f)?.steps || []).find(s => s.key === key)?.detail ?? null;
}
function f_runStepError(f, key) {
  return (f_run(f)?.steps || []).find(s => s.key === key)?.error ?? null;
}

function f_npmCalls(action) {
  return liteChildProcess.t_calls().filter(call => call.command === 'npm' && call.args[0] === action);
}

// 操作：点击「发布」，等检查结束（进入二次确认，或给出「返回」），返回检查行文本清单
async function f_check(f) {
  await f.page.locator('[data-rel-publish]').click();
  await f.page.locator('#bldRelBack, #bldRelGo:not([disabled])').first().waitFor();
  return f.page.locator('#bldPublishWrap ul.bld-rel-checks li').allInnerTexts();
}

// 等确认后的发布收尾：弹窗关闭（成功或回到结果面板），或弹窗展示失败原因
function f_waitOutcome(f) {
  const dialog = f.page.locator('#bldPublishWrap');
  return Promise.race([
    dialog.waitFor({ state: 'detached' }),
    dialog.getByText(/失败|待核对/).first().waitFor(),
  ]);
}

/**
 * 场景：发布写回版本号时，存在的三份插件清单与 npm 包一起改为发行号。
 * 输入：【文件】main 与 dev 的 package.json、package-lock.json、三份 plugin.json 均为 1.2.2（已提交、
 * 工作区干净）；发行号 1.2.3。【界面】点击「发布」→「确认发布」。
 * 预期：检查阶段不出现清单版本提醒（清单与包一致）；发布成功；dev 与 main 各恰好新增一个提交、
 * 只含 package.json、lock 与三份清单，五个文件的 version 都是 1.2.3；清单其他内容与格式逐字节
 * 保留；提交后没有未提交改动。
 * 单号：BUG-20261215-012
 */
test('SC-01 写回版本号时插件清单与包一起改为发行号', async function testWriteBackCoversPluginManifests(t) {
  const f = await f_openPublish(t);
  assert.equal(f_tip(f, 'HEAD').count, 1, '基线：dev 应只有一个提交');
  assert.equal(f_dirtyVersionFiles(f), '', '基线：版本文件应无未提交改动');
  // 输入：检查通过（并核对一致状态无提醒），确认发布
  const checkRows = await f_check(f);
  assert.ok(!checkRows.some(row => row.includes('插件清单') && row.includes('不一致')), `清单与包版本一致时不得出现清单版本提醒（实际检查行：${checkRows.join(' | ')}）`);
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), '发布收尾后按钮应变为已发布').toHaveText('已发布');
  // 预期 1：dev 恰好新增一个提交，只含五个版本文件
  const dev = f_tip(f, 'HEAD');
  assert.equal(dev.count, 2, '写回并提交应在 dev 上恰好新增一个提交');
  assert.deepEqual(dev.paths, [...f_VERSION_FILES].sort(), '版本号提交应只含 package.json、lock 与三份插件清单');
  // 预期 2：五个文件的版本都改为 1.2.3
  assert.deepEqual(f_versionsOn(f, 'HEAD'), Object.fromEntries(f_VERSION_FILES.map(file => [file, '1.2.3'])), '提交里五个版本文件的 version 都应为 1.2.3');
  // 预期 3：清单其他内容与格式逐字节保留（期望文本由夹具文本手工替换 version 行得到）
  for (const file of f_MANIFEST_FILES) {
    const pluginKey = Object.keys(f_MANIFEST_PATHS).find(k => f_MANIFEST_PATHS[k] === file);
    assert.equal(f_text(`${i_PROJECT_ROOT}/${file}`), f_withVersion(f_plugin('1.2.2'), '1.2.3'), `${file} 应只替换 version 字段，其他内容与格式不动`);
    assert.equal(JSON.parse(f_text(`${i_PROJECT_ROOT}/${file}`)).version, '1.2.3', `${file} 工作区文件的 version 应为 1.2.3（${pluginKey}）`);
  }
  assert.equal(f_dirtyVersionFiles(f), '', '版本号提交后版本文件不得留下未提交改动');
  // 预期 4：main 同一口径——恰好一个提交、只含五个版本文件、版本都是 1.2.3
  const main = f_tip(f, 'main');
  assert.equal(main.count, 2, 'main 应恰好新增一个版本号提交');
  assert.deepEqual(main.paths, [...f_VERSION_FILES].sort(), 'main 上的版本号提交应只含 package.json、lock 与三份插件清单');
  assert.deepEqual(f_versionsOn(f, 'main'), Object.fromEntries(f_VERSION_FILES.map(file => [file, '1.2.3'])), 'main 上五个版本文件的 version 都应为 1.2.3');
});

/**
 * 场景：部分插件清单异常（缺 version 字段、不是合法 JSON）时发布写回。
 * 输入：【文件】.zcode-plugin/plugin.json 为正常 1.2.2；.claude-plugin/plugin.json 缺 version 字段；
 * .codex-plugin/plugin.json 为截断的非法 JSON；package.json 与 lock 为 1.2.2；发行号 1.2.3。
 * 【界面】点击「发布」→「确认发布」。
 * 预期：发布不因清单问题失败；正常清单改为 1.2.3，两份异常清单逐字节不变、不新增字段；dev 与
 * main 的版本号提交只含 package.json、lock 与正常清单；写回步骤说明列明「未更新的清单」与两份
 * 路径及原因。
 * 单号：BUG-20261215-012
 */
test('SC-02 异常清单被跳过且在写回步骤说明列明', async function testBrokenManifestsSkippedAndListed(t) {
  const f = await f_openPublish(t, { manifests: { zcode: f_plugin('1.2.2'), claude: f_PLUGIN_NO_VERSION, codex: f_PLUGIN_BROKEN } });
  const claudeBefore = f_text(`${i_PROJECT_ROOT}/${f_MANIFEST_PATHS.claude}`);
  const codexBefore = f_text(`${i_PROJECT_ROOT}/${f_MANIFEST_PATHS.codex}`);
  // 输入：检查通过并确认发布
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f.page.locator('#bldPublishWrap').waitFor({ state: 'detached' });
  await expect(f.page.locator('[data-rel-publish]'), '发布收尾后按钮应变为已发布').toHaveText('已发布');
  // 预期 1：发布不因清单问题失败（按钮已发布，写回步骤成功）
  assert.equal(f_run(f)?.status, 'succeeded', '清单异常时发布应照常成功');
  assert.equal(f_runSteps(f).writeback, 'done', '清单异常时写回步骤应显示成功');
  // 预期 2：正常清单更新为 1.2.3，异常清单逐字节不变
  assert.equal(JSON.parse(f_text(`${i_PROJECT_ROOT}/${f_MANIFEST_PATHS.zcode}`)).version, '1.2.3', '正常清单的 version 应改为 1.2.3');
  assert.equal(f_text(`${i_PROJECT_ROOT}/${f_MANIFEST_PATHS.claude}`), claudeBefore, '缺 version 字段的清单应逐字节不变');
  assert.equal(f_text(`${i_PROJECT_ROOT}/${f_MANIFEST_PATHS.codex}`), codexBefore, '非法 JSON 的清单应逐字节不变');
  // 预期 3：dev 与 main 的版本号提交只含 package.json、lock 与正常清单
  assert.deepEqual(f_tip(f, 'HEAD').paths, [f_MANIFEST_PATHS.zcode, 'package-lock.json', 'package.json'], 'dev 版本号提交应只含 package.json、lock 与正常清单');
  assert.deepEqual(f_tip(f, 'main').paths, [f_MANIFEST_PATHS.zcode, 'package-lock.json', 'package.json'], 'main 版本号提交应只含 package.json、lock 与正常清单');
  // 预期 4：写回步骤说明列明「未更新的清单」与两份路径
  const detail = String(f_runStepDetail(f, 'writeback'));
  assert.ok(detail.includes('未更新的清单'), `写回步骤说明应列明未更新的清单（实际：${detail}）`);
  for (const file of [f_MANIFEST_PATHS.claude, f_MANIFEST_PATHS.codex]) {
    assert.ok(detail.includes(file), `写回步骤说明应列出未更新清单路径 ${file}（实际：${detail}）`);
  }
});

/**
 * 场景：插件清单读取失败（EACCES）时写回整体失败。
 * 输入：【文件】同 SC-01；main 全量测试回包前对 .zcode-plugin/plugin.json 注入 EACCES。【界面】
 * 点击「发布」→「确认发布」。
 * 预期：发布失败、停在写回并提交一步并写明清单路径；package.json、lock 与三份清单逐字节原样
 * （先全部读入内存再写，不写任何文件）；不打包、不推送、dev 与 main 不新增改动版本文件的提交、
 * 版本计划保持未发布。
 * 单号：BUG-20261215-012
 */
test('SC-03 清单读取失败时写回整体失败且不写任何文件', async function testManifestReadFailureFailsWholeWriteBack(t) {
  const f = await f_openPublish(t);
  let removeFault = null;
  t.after(() => removeFault?.());
  f.script.atTest = () => {
    removeFault = liteFs.t_inject({ path: `${i_PROJECT_ROOT}/${f_MANIFEST_PATHS.zcode}`, code: 'EACCES' });
  };
  const baseHash = f_tip(f, 'HEAD').hash;
  const before = Object.fromEntries(f_VERSION_FILES.map(file => [file, f_text(`${i_PROJECT_ROOT}/${file}`)]));
  // 输入：确认发布，写回失败
  await f_check(f);
  await f.page.locator('#bldRelGo').click();
  await f_waitOutcome(f);
  removeFault();
  // 预期 1：发布失败，停在写回并提交一步并写明清单路径
  assert.equal(f_run(f)?.status, 'failed', '清单读取失败时发布应以失败收尾');
  assert.deepEqual(f_runSteps(f), { 'main-test': 'done', writeback: 'failed', pack: 'pending', 'push-main': 'pending', 'push-dev': 'pending', released: 'pending', npm: 'skipped' }, '清单读取失败时 main 全量测试应已成功，写回一步失败、其后各步未开始');
  assert.ok(String(f_runStepError(f, 'writeback')).includes(f_MANIFEST_PATHS.zcode), `写回失败原因应点名清单路径（实际：${f_runStepError(f, 'writeback')}）`);
  // 预期 2：五个版本文件逐字节原样（不写任何文件）
  for (const file of f_VERSION_FILES) {
    assert.equal(f_text(`${i_PROJECT_ROOT}/${file}`), before[file], `清单读取失败时 ${file} 应保持原样`);
  }
  // 预期 3：不打包、不推送、不新增改动版本文件的提交、版本计划保持未发布
  assert.equal(f_npmCalls('pack').length, 0, '清单读取失败后不得执行 npm pack');
  assert.deepEqual(f.remote.pushes.map(p => p.branch), [], '清单读取失败后不得推送');
  assert.deepEqual(f_versionPathsChangedSince(f, baseHash), [], '清单读取失败时 dev 不得新增改动版本文件的提交');
  assert.deepEqual(f_versionPathsChangedSince(f, baseHash, 'main'), [], '清单读取失败时 main 不得新增改动版本文件的提交');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, undefined, '清单读取失败时版本计划保持未发布');
});

/**
 * 场景：存量清单版本落后于包版本（复刻 2.0.1 现场）时发布自动检查。
 * 输入：【文件】main 与 dev 的 package.json、package-lock.json 为 1.2.3，三份 plugin.json 为
 * 1.2.2（均已提交、工作区干净）；发行号 1.2.3。【界面】点击「发布」，停在检查结果。
 * 预期：检查清单出现清单版本提醒行（△ 标记），明细逐个列出三份路径与两侧版本号；提醒不阻塞
 * ——检查全部通过、可确认发布；检查只读（零 npm 命令、版本文件原样）。
 * 单号：BUG-20261215-012
 */
test('SC-04 清单版本落后时自动检查提醒列明且不阻断', async function testManifestVersionMismatchShowsAdvisoryCheck(t) {
  const f = await f_openPublish(t, { pkgVersion: '1.2.3', manifests: { zcode: f_plugin('1.2.2'), claude: f_plugin('1.2.2'), codex: f_plugin('1.2.2') } });
  const npmBefore = f_npmCalls().length;
  const before = Object.fromEntries(f_VERSION_FILES.map(file => [file, f_text(`${i_PROJECT_ROOT}/${file}`)]));
  // 输入：点击发布执行检查，停在检查结果
  const checkRows = await f_check(f);
  // 预期 1：出现清单版本提醒行（△），明细列出三份路径与两侧版本
  const row = checkRows.find(candidate => candidate.includes('插件清单') && candidate.includes('不一致'));
  assert.ok(row, `检查清单应出现清单版本不一致提醒行（实际检查行：${checkRows.join(' | ')}）`);
  assert.match(row, /△/, `清单版本提醒应以提醒（△）标记：${row}`);
  for (const file of f_MANIFEST_FILES) assert.ok(row.includes(file), `提醒明细应列出 ${file}：${row}`);
  assert.ok(row.includes('1.2.2') && row.includes('1.2.3'), `提醒明细应写明两侧版本 1.2.2 ≠ 1.2.3：${row}`);
  // 预期 2：提醒不阻塞——检查全部通过、可确认发布
  await expect(f.page.locator('#bldRelGo'), '提醒不阻塞，应可确认发布').toHaveText('确认发布');
  // 预期 3：检查只读——零 npm 命令、版本文件原样
  assert.equal(f_npmCalls().length, npmBefore, '检查阶段不得执行任何 npm 命令');
  for (const file of f_VERSION_FILES) {
    assert.equal(f_text(`${i_PROJECT_ROOT}/${file}`), before[file], `检查阶段不得改动 ${file}`);
  }
});
