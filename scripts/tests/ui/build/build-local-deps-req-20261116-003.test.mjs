// main 分支本地依赖守护（REQ-20261116-003）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链内存 Git 与内存卷）。覆盖面：合并入 main 时 file:/link: 本地依赖在四个
// 依赖分组均被拒绝（main 无部分合入）、既有污染的合并拦截、替换正式版本并在页面重新关联条目后
// 重试的闭环、拒绝信息与报警明细的完整替换指引，以及发布检查对 main 清单本地依赖的自动发现
//（干净清单与无 package.json 项目不受影响）。
// REQ-202613-004 给发布预检新增「依赖版本是否存在」检查后，带正式版本的清单会触发 npm 查询：
// 相关用例按本仓装配约定对 npm view 打桩（BUG-20261213-008——lite 模拟仓库为空仓时回 E404，
// 既有用例写作时预检尚无该检查项，补桩保持「干净 main 放行」原语义，不触网）。
// 断言保留在用例本体；helper 只做装配、操作与读取，返回独立观测事实。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { setTimeout as liteSetTimeout, clearTimeout as liteClearTimeout } from 'litenvi-node/lite-timer.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_LOCAL_PACKAGE = 'atb-eslint-plugin';
const f_LOCAL_SPEC = 'file:../atb-eslint-plugin';
const f_LINK_SPEC = 'link:../atb-eslint-plugin';
const f_EXACT_VERSION = '0.91.5';
const f_GROUPS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return String(result.stdout || '').trim();
}

// 独立读取：经 git show 读 main 引用上的清单（工作区在 dev，不受其影响）。
function f_mainManifest() {
  return JSON.parse(f_git(['show', 'refs/heads/main:package.json']));
}

// 独立扫描：对给定清单列出四分组内的本地依赖（file:/link:），用作最终事实核对，
// 不调用被测业务逻辑。
function f_scanLocalDeps(manifest) {
  const found = [];
  for (const group of f_GROUPS) {
    for (const [name, spec] of Object.entries(manifest[group] || {})) {
      if (/^(file:|link:)/.test(String(spec))) found.push(`${group}/${name}=${spec}`);
    }
  }
  return found;
}

// 操作：页面确认合并并等待合并请求落账终态（merged / failed），返回合并后的独立观测事实。
async function f_runMerge(f) {
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="merge"]').click();
  await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click();
  await f.page.locator('#bldMergeGo').click();
  // 等待条件取合并终态（merged / failed）为基线——「非 merging」会让初始 draft 天生满足条件，
  // 抢在服务端开始处理前就放行（BUG-20261215-008）；写法与本仓合并等待用例主流一致。
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).status, { timeout: 15000, message: '合并应有 merged / failed 终态' }).toMatch(/^(merged|failed)$/);
  const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  return {
    saved,
    error: `${saved.merge?.error || ''} ${saved.items?.[0]?.mergeError || ''}`,
    mainSha: f_git(['rev-parse', 'refs/heads/main']),
    mainManifest: f_mainManifest(),
  };
}

// 操作：发布页点击「发布」执行真实检查并等待弹窗落定（对话框文本纯值轮询，回调不抛错），
// 返回弹窗文本、检查行与请求账本。
async function f_runPublishCheck(f) {
  await f.page.locator('[data-rel-publish]').click();
  await expect.poll(async () => await f.page.locator('#bldPublishWrap').innerText(), { timeout: 15000, message: '发布检查应落定为通过或未通过' }).toMatch(/检查已全部通过|检查未通过/);
  return {
    text: await f.page.locator('#bldPublishWrap').innerText(),
    rows: await f.page.locator('#bldPublishWrap .bld-rel-checks li').allInnerTexts(),
    gateRequests: f.environment.http.requests.filter(request => /\/plan$|\/start$/.test(request.path)).length,
    startRequests: f.environment.http.requests.filter(request => request.path.endsWith('/start')).length,
  };
}

// 装配：合并夹具——main 基线含给定清单与功能文件，dev 经 mutateDev 产生条目提交（主题末尾带
// 条目编号，版本计划据此自动关联），并把该提交登记为版本计划里该条目的关联提交；返回条目
// 编号、首段提交、main 头与清单基线，供用例本体断言「无部分合入」与重试前的关联基线。
// 条目状态为已合入（REQ-20261215-003 候选口径——「添加条目」面板重选时按已合入
// 过滤；该条目提交本就在 dev，不影响既有合并断言）。
async function f_openMergeFixture(t, { mainManifest, mutateDev }) {
  // REQ-20261215-003：候选口径为「已合入」独立状态
  const target = i_item(31, { status: 'merged', agentCompletedAt: '2026-10-01T08:00:00.000Z' });
  let commit = '';
  const f = await i_openBuild(t, {
    git: false,
    ...i_boardData({ items: [target], seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(mainManifest, null, 2)}\n`);
      fs.writeFileSync(`${i_PROJECT_ROOT}/feature.txt`, '基线功能\n');
    } }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: target.id, commits: [] }] }],
    setup() {
      f_git(['init', '-b', 'main']);
      f_git(['add', '--', 'package.json', 'feature.txt']);
      f_git(['commit', '-m', 'chore: main 基线（清单与功能文件）']);
      f_git(['branch', 'dev']);
      f_git(['switch', 'dev']);
      mutateDev();
      f_git(['add', '--', 'package.json', 'feature.txt']);
      f_git(['commit', '-m', `feat: 条目 ${target.id}`]);
      commit = f_git(['rev-parse', 'HEAD']);
      const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
      version.items[0].commits = [commit];
      liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(version));
    },
  });
  return { f, itemId: target.id, commit, baselineSha: f_git(['rev-parse', 'refs/heads/main']), baselineManifest: f_mainManifest() };
}

// 装配：npm view 打桩（BUG-20261213-008）——按「包名@版本声明」键回给定结果；未命中键一律回
// E404。发布预检的「依赖版本是否存在」检查（REQ-202613-004）走 lite-cmd-node 的内存模拟仓库，
// 空仓对任何查询回 E404；本文件用例只关心「main 本地依赖」项，正式版本的 npm 存在性由
// dep-versions-req-20261213-004.test.mjs 专门验证，这里打桩使清单依赖确认存在、检查不受影响。
// 返回解除函数经 t.after 还原，不把桩泄漏给后续用例。
function f_stubNpmView(t, responses) {
  const npm = mgr.command('npm');
  t.after(() => npm.t_onRun(null));
  npm.t_onRun(call => {
    if (call.argv[0] !== 'view') return undefined;
    const hit = responses[call.argv[1]];
    return hit || { status: 1, stdout: '', stderr: `npm error code E404\nnpm error Not Found: ${call.argv[1]}\n` };
  });
}

// 装配：发布检查夹具——九份发布文档（可含 package.json 变体）真实提交进 main，dev 可追加联调提交。
const f_DOC_NAMES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];

async function f_openPublishFixture(t, { mainManifest = null, devKeepsLocalDep = false } = {}) {
  const files = Object.fromEntries(f_DOC_NAMES.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
  const reviewed = Object.fromEntries(Object.entries(files).map(([name, hash]) => [name, { hash, at: '2026-11-16T00:00:00.000Z' }]));
  const version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261116-003', commits: ['01'.repeat(20)] }], review: { files: reviewed }, docs: { commitHash: '01'.repeat(20), files, scopeFp: 'test-scope', scopeStale: false } };
  const f = await i_openBuild(t, { git: false, versions: [version], seed(fs) {
    for (const name of f_DOC_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    if (mainManifest) fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(mainManifest, null, 2)}\n`);
  }, async setup(env) {
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    const addFiles = mainManifest ? [...f_DOC_NAMES, 'package.json'] : f_DOC_NAMES;
    assert.equal(env.git.i_run(['add', '--', ...addFiles]).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261116-003']).status, 0, '夹具应实际提交');
    const hash = env.git.i_log()[0].hash;
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
    if (devKeepsLocalDep) {
      const devManifest = { ...(mainManifest || { name: '联调示例', private: true }), devDependencies: { [f_LOCAL_PACKAGE]: f_LOCAL_SPEC } };
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(devManifest, null, 2)}\n`);
      assert.equal(env.git.i_run(['add', '--', 'package.json']).status, 0, 'dev 联调清单应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'chore: dev 联调本地依赖（不合入）']).status, 0, 'dev 联调提交应真实创建');
    }
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]'), '发布步骤应提供「发布」入口').toBeVisible();
  return f;
}

/** 场景：条目提交给 dependencies 引入 file: 本地依赖，用户在页面合并该版本。
 * 输入：【文件】main 基线干净清单与 dev 条目提交；【Git】内存 main 与 dev；【界面】确认合并。
 * 预期：合并被拒（版本 failed），错误含分组/包名/spec 与替换指引；main 头与清单原样。
 * 单号：REQ-20261116-003。 */
test('dependencies 引入 file: 依赖时合并被拒', async function testMergeRejectsFileDepInDependencies(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, dependencies: { 'left-pad': '1.3.0' } };
  const { f, baselineSha, baselineManifest } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
      manifest.dependencies[f_LOCAL_PACKAGE] = f_LOCAL_SPEC;
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  });
  // 输入：页面确认合并。
  const observed = await f_runMerge(f);
  // 预期 1：版本落 failed（可修复重试），条目不记录合并时间。
  assert.equal(observed.saved.status, 'failed', '引入本地依赖的合并应被拒绝（版本 failed）');
  assert.ok(!observed.saved.items[0].mergedAt, '被拒条目不应记录合并时间');
  // 预期 2：拒绝原因列出分组、包名、原始 spec，并给出替换为正式版本的指引。
  assert.ok(observed.error.includes('dependencies') && observed.error.includes(f_LOCAL_PACKAGE) && observed.error.includes(f_LOCAL_SPEC), `拒绝原因应列出分组/包名/spec：${observed.error}`);
  assert.match(observed.error, /正式版本|精确版本/, '拒绝原因应给出替换为正式版本的操作指引');
  // 预期 3：独立事实——main 头不动（无部分合入）、main 清单内容原样。
  assert.equal(observed.mainSha, baselineSha, '被拒合并不得移动 main 分支头');
  assert.deepEqual(observed.mainManifest, baselineManifest, '被拒合并不得改动 main 的 package.json');
});

/** 场景：条目提交给 devDependencies 引入 link: 本地依赖，用户在页面合并该版本。
 * 输入：同上，link: 协议落在 devDependencies；【界面】确认合并。
 * 预期：合并被拒且错误可诊断；main 无部分合入。
 * 单号：REQ-20261116-003。 */
test('devDependencies 引入 link: 依赖时合并被拒', async function testMergeRejectsLinkDepInDevDependencies(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, devDependencies: { eslint: '9.39.4' } };
  const { f, baselineSha, baselineManifest } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
      manifest.devDependencies = { ...manifest.devDependencies, [f_LOCAL_PACKAGE]: f_LINK_SPEC };
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  });
  const observed = await f_runMerge(f);
  assert.equal(observed.saved.status, 'failed', '引入 link: 依赖的合并应被拒绝（版本 failed）');
  assert.ok(!observed.saved.items[0].mergedAt, '被拒条目不应记录合并时间');
  assert.ok(observed.error.includes('devDependencies') && observed.error.includes(f_LOCAL_PACKAGE) && observed.error.includes(f_LINK_SPEC), `拒绝原因应列出分组/包名/spec：${observed.error}`);
  assert.match(observed.error, /正式版本|精确版本/, '拒绝原因应给出替换为正式版本的操作指引');
  assert.equal(observed.mainSha, baselineSha, '被拒合并不得移动 main 分支头');
  assert.deepEqual(observed.mainManifest, baselineManifest, '被拒合并不得改动 main 的 package.json');
});

/** 场景：条目提交给 optionalDependencies 引入 file: 本地依赖，用户在页面合并该版本。
 * 输入：同上，file: 协议落在 optionalDependencies；【界面】确认合并。
 * 预期：四个依赖分组同等受控——合并被拒；main 无部分合入。
 * 单号：REQ-20261116-003。 */
test('optionalDependencies 引入 file: 依赖时合并被拒', async function testMergeRejectsFileDepInOptionalDependencies(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, optionalDependencies: { fsevents: '2.3.3' } };
  const { f, baselineSha, baselineManifest } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
      manifest.optionalDependencies = { ...manifest.optionalDependencies, [f_LOCAL_PACKAGE]: f_LOCAL_SPEC };
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  });
  const observed = await f_runMerge(f);
  assert.equal(observed.saved.status, 'failed', 'optionalDependencies 引入本地依赖同样应被拒绝');
  assert.ok(!observed.saved.items[0].mergedAt, '被拒条目不应记录合并时间');
  assert.ok(observed.error.includes('optionalDependencies') && observed.error.includes(f_LOCAL_PACKAGE) && observed.error.includes(f_LOCAL_SPEC), `拒绝原因应列出分组/包名/spec：${observed.error}`);
  assert.match(observed.error, /正式版本|精确版本/, '拒绝原因应给出替换为正式版本的操作指引');
  assert.equal(observed.mainSha, baselineSha, '被拒合并不得移动 main 分支头');
  assert.deepEqual(observed.mainManifest, baselineManifest, '被拒合并不得改动 main 的 package.json');
});

/** 场景：条目提交给 peerDependencies 引入 link: 本地依赖，用户在页面合并该版本。
 * 输入：同上，link: 协议落在 peerDependencies；【界面】确认合并。
 * 预期：四个依赖分组同等受控——合并被拒；main 无部分合入。
 * 单号：REQ-20261116-003。 */
test('peerDependencies 引入 link: 依赖时合并被拒', async function testMergeRejectsLinkDepInPeerDependencies(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, peerDependencies: { react: '18.3.1' } };
  const { f, baselineSha, baselineManifest } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
      manifest.peerDependencies = { ...manifest.peerDependencies, [f_LOCAL_PACKAGE]: f_LINK_SPEC };
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  });
  const observed = await f_runMerge(f);
  assert.equal(observed.saved.status, 'failed', 'peerDependencies 引入本地依赖同样应被拒绝');
  assert.ok(!observed.saved.items[0].mergedAt, '被拒条目不应记录合并时间');
  assert.ok(observed.error.includes('peerDependencies') && observed.error.includes(f_LOCAL_PACKAGE) && observed.error.includes(f_LINK_SPEC), `拒绝原因应列出分组/包名/spec：${observed.error}`);
  assert.match(observed.error, /正式版本|精确版本/, '拒绝原因应给出替换为正式版本的操作指引');
  assert.equal(observed.mainSha, baselineSha, '被拒合并不得移动 main 分支头');
  assert.deepEqual(observed.mainManifest, baselineManifest, '被拒合并不得改动 main 的 package.json');
});

/** 场景：main 已漏入本地依赖（历史污染），用户合并一个只改功能文件、不触清单的无关提交。
 * 输入：【文件】main 基线清单本身带 file: 依赖；【Git】dev 提交只改 feature.txt；【界面】确认合并。
 * 预期：合并被拒并指明既有污染的分组/包名/spec；main 头与清单原样（先替换再合并）。
 * 单号：REQ-20261116-003。 */
test('main 既有本地依赖时无关合并也被拒', async function testMergeRejectsWhenMainAlreadyCarriesLocalDep(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, dependencies: { [f_LOCAL_PACKAGE]: f_LOCAL_SPEC } };
  const { f, baselineSha, baselineManifest } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/feature.txt`, '与清单无关的新功能\n');
    },
  });
  const observed = await f_runMerge(f);
  // 预期 1：版本落 failed，错误指明 main 既有污染（分组/包名/spec）与替换指引。
  assert.equal(observed.saved.status, 'failed', 'main 已带本地依赖时合并应被拒绝');
  assert.ok(observed.error.includes('dependencies') && observed.error.includes(f_LOCAL_PACKAGE) && observed.error.includes(f_LOCAL_SPEC), `错误应指明既有污染：${observed.error}`);
  assert.match(observed.error, /正式版本|精确版本/, '错误应给出替换指引');
  // 预期 2：独立事实——main 头与清单原样（污染现场保留待替换），条目提交未进入 main。
  assert.equal(observed.mainSha, baselineSha, '被拒合并不得移动 main 分支头');
  assert.deepEqual(observed.mainManifest, baselineManifest, 'main 清单应保持污染现场原样');
  assert.deepEqual(f_scanLocalDeps(observed.mainManifest), [`dependencies/${f_LOCAL_PACKAGE}=${f_LOCAL_SPEC}`], 'main 既有污染应原样保留待替换');
});

/** 场景：合并先被本地依赖拦截，用户在 dev 替换为精确正式版本并提交（主题末尾带单号），在页面
 * 把该条目移出后重新加入（重新按主题末尾单号整组自动关联两段提交），再重试合并，闭环走通。
 * 输入：【文件】dev 两段提交（引入 file: 依赖 → 替换为精确版本）；【界面】确认合并被拒 →
 * 「选择条目与提交」步移出条目 → 「添加条目」面板重新勾选加入 → 重试挑选合并。
 * 预期：第一段被拒且 main 原样；重新加入后条目关联旧→新两段提交；重试成功，main 新增两条
 * 重放提交、清单落精确版本且四分组无本地协议，main 头前进并与版本快照一致。
 * 单号：REQ-20261116-003。 */
test('替换正式版本后重试合并成功', async function testReplaceLocalDepWithExactVersionThenRetryMerges(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, dependencies: { 'left-pad': '1.3.0' } };
  const { f, itemId, commit, baselineSha, baselineManifest } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
      manifest.dependencies[f_LOCAL_PACKAGE] = f_LOCAL_SPEC;
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  });
  const mainCommitsBefore = Number(f_git(['rev-list', '--count', 'refs/heads/main']));
  // 第一段：引入本地依赖的合并应被拒，main 保持原样（无部分合入）。
  const first = await f_runMerge(f);
  assert.equal(first.saved.status, 'failed', '第一段（本地依赖）应被拦截');
  assert.equal(first.mainSha, baselineSha, '第一段被拒后 main 头不得移动');
  assert.deepEqual(first.mainManifest, baselineManifest, '第一段被拒后 main 清单不得改动');
  assert.deepEqual(first.saved.items[0].commits, [commit], '重试前版本计划只关联引入本地依赖的首段提交');
  // 输入：dev 上替换为精确正式版本并提交（主题末尾带单号，版本计划据此自动关联该提交）。
  const fixed = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
  fixed.dependencies[f_LOCAL_PACKAGE] = f_EXACT_VERSION;
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(fixed, null, 2)}\n`);
  f_git(['add', '--', 'package.json']);
  f_git(['commit', '-m', `fix: 本地依赖替换为正式版本 ${itemId}`]);
  const fixedCommit = f_git(['rev-parse', 'HEAD']);
  // 输入：页面重新关联——「选择条目与提交」步移出条目，等界面刷新到条目行消失。
  await f.page.locator('[data-step="plan"]').click();
  await f.page.locator(`[data-remove-item="${itemId}"]`).click();
  await expect(f.page.locator(`[data-remove-item="${itemId}"]`), '移出后条目行应从版本计划消失').toHaveCount(0);
  // 输入：「添加条目」面板重新勾选该条目。
  await f.page.locator('#bldAddItem').click();
  await f.page.locator(`[data-pick="addPanel"][data-item="${itemId}"]`).check();
  // 预期 1：面板只读展示整组自动关联两段提交（含替换提交），用户可见替换提交已纳入。
  await expect(f.page.locator('.bld-assoc-head'), '重新加入应整组自动关联两段提交').toContainText('自动关联 2 个');
  await expect(f.page.locator('.bld-assoc'), '自动关联清单应包含替换提交').toContainText('本地依赖替换为正式版本');
  await f.page.locator('#bldAddSubmit').click();
  await expect(f.page.locator('#bldAddSubmit'), '添加条目面板应关闭').toHaveCount(0);
  // 预期 2：独立事实——版本记录里该条目重新加入，关联旧→新两段提交（重试按此重放）。
  const reassociated = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.deepEqual(reassociated.items.map(item => item.itemId), [itemId], '条目应重新加入版本计划');
  assert.deepEqual(reassociated.items[0].commits, [commit, fixedCommit], '重新加入应按旧→新关联首段与替换两段提交');
  // 第二段：重试合并（失败版本经「重试挑选合并」入口重开）。
  const second = await f_runMerge(f);
  // 预期 3：重试合并成功，条目记录合并时间。
  assert.equal(second.saved.status, 'merged', '替换为正式版本并重新关联后重试应合并成功');
  assert.ok(second.saved.items[0].mergedAt, '成功合并的条目应记录合并时间');
  // 预期 4：独立事实——main 新增两条重放提交、头前进并落在版本快照；清单为精确版本且四分组无本地协议。
  assert.equal(Number(f_git(['rev-list', '--count', 'refs/heads/main'])), mainCommitsBefore + 2, '首段与替换两段提交应各重放一次进入 main');
  assert.notEqual(second.mainSha, baselineSha, '重试成功后 main 头应前进');
  assert.equal(second.saved.merge?.mainSha, second.mainSha, '版本快照应记录合并后的 main 头');
  assert.equal(second.mainManifest.dependencies[f_LOCAL_PACKAGE], f_EXACT_VERSION, 'main 清单应落精确正式版本');
  assert.deepEqual(f_scanLocalDeps(second.mainManifest), [], '合并后 main 四个分组不得残留本地依赖');
});

/** 场景：合并被本地依赖拦截，用户照着版本计划上的拒绝信息自行恢复。
 * 输入：同 SC-02（条目提交给 dependencies 引入 file: 依赖）；【界面】确认合并。
 * 预期：拒绝信息给出可直接照做的完整指引——替换为精确正式版本并提交（主题末尾带条目编号）、
 * 到版本计划「选择条目与提交」重新添加相关条目后再重试（重试只重放版本计划当前关联的提交）；
 * 指引在「挑选合并」步的合并失败信息中可见（紧邻「重试挑选合并」按钮），不只落在条目行的悬浮提示里。
 * 单号：REQ-20261116-003。 */
test('合并拒绝信息给出重新关联后重试的完整指引', async function testMergeRejectMessageGuidesReassociationBeforeRetry(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, dependencies: { 'left-pad': '1.3.0' } };
  const { f } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
      manifest.dependencies[f_LOCAL_PACKAGE] = f_LOCAL_SPEC;
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  });
  // 输入：页面确认合并。
  const observed = await f_runMerge(f);
  // 预期 1：合并被拒（版本 failed），拒绝原因非空。
  assert.equal(observed.saved.status, 'failed', '引入本地依赖的合并应被拒绝（版本 failed）');
  assert.ok(observed.error.trim().length > 0, '被拒合并应给出拒绝原因');
  // 预期 2：指引写明替换提交的主题末尾带条目编号（版本计划按主题末尾单号自动关联提交）。
  assert.match(observed.error, /条目编号/, `拒绝原因应提示提交主题带条目编号：${observed.error}`);
  // 预期 3：指引写明重试前要在版本计划重新添加相关条目（重试只重放版本计划当前关联的提交）。
  assert.match(observed.error, /重新添加/, `拒绝原因应提示重新添加条目后再重试：${observed.error}`);
  // 预期 4：用户可见——「挑选合并」步的合并失败信息（紧邻「重试挑选合并」按钮）同步呈现重新添加的指引。
  await expect(f.page.locator('.bld-merge-pane .bld-iso-note[role="alert"]').filter({ hasText: '合并失败' }), '「挑选合并」步的合并失败信息应呈现重新添加的指引').toContainText('重新添加');
});

/** 场景：main 清单已漏入本地依赖，用户在发布页执行发布检查。
 * 输入：【文件】main 基线 devDependencies 带 file: 依赖；【界面】点击发布执行检查。
 * 预期：检查不通过，「main 本地依赖」项列出分组/包名/spec 与替换指引；不读取计划、零发布。
 * 单号：REQ-20261116-003。 */
test('发布检查发现 main 本地依赖并不放行', async function testPrecheckBlocksWhenMainManifestHasLocalDep(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, devDependencies: { [f_LOCAL_PACKAGE]: f_LOCAL_SPEC } };
  const f = await f_openPublishFixture(t, { mainManifest });
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查不通过。
  assert.match(observed.text, /检查未通过/, 'main 清单含本地依赖时发布检查应不通过');
  // 预期 2：检查项「main 本地依赖」列出分组/包名/spec 与替换指引。
  const row = observed.rows.find(candidate => candidate.includes('main 本地依赖'));
  assert.ok(row, `检查结果应包含「main 本地依赖」项：${observed.rows.join(' | ')}`);
  assert.ok(row.includes('✕'), `「main 本地依赖」项应标记不通过：${row}`);
  assert.ok(row.includes('devDependencies') && row.includes(f_LOCAL_PACKAGE) && row.includes(f_LOCAL_SPEC), `检查项应列出分组/包名/spec：${row}`);
  assert.match(row, /正式版本|精确版本/, '检查项应给出替换为正式版本的指引');
  // 预期 3：不读取发布计划、不发布（等待人工处理后重新检查）。
  assert.equal(observed.gateRequests, 0, '预检未过不得读取计划或发布');
  assert.ok(!JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release?.confirmedAt, '检查未过不得发布');
  // 预期 4：独立事实——检查只读，main 清单污染现场原样。
  assert.match(f_mainManifest().devDependencies[f_LOCAL_PACKAGE], /^file:/, '发布检查不得改动 main 清单');
});

/** 场景：main 清单干净，dev 工作区保留 file: 联调依赖（不合入），用户执行发布检查。
 * 输入：【文件】main 干净清单；【Git】dev 提交带本地依赖；【npm】view 打桩 eslint@9.39.4
 * 存在（REQ-202613-004 预检会查询正式版本依赖，模拟仓库空仓回 E404，BUG-20261213-008 补桩）；
 * 【界面】点击发布执行检查。
 * 预期：「main 本地依赖」项通过；进入等待人工确认（零发布）；main 清单保持无本地协议。
 * 单号：REQ-20261116-003。 */
test('发布检查对干净 main 放行且不受 dev 联调影响', async function testPrecheckPassesCleanMainWhileDevKeepsLocalDepForIntegration(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, devDependencies: { eslint: '9.39.4' } };
  const f = await f_openPublishFixture(t, { mainManifest, devKeepsLocalDep: true });
  f_stubNpmView(t, { 'eslint@9.39.4': { status: 0, stdout: '9.39.4\n', stderr: '' } });
  const observed = await f_runPublishCheck(f);
  const row = observed.rows.find(candidate => candidate.includes('main 本地依赖'));
  // 预期 1：检查项存在且通过——dev 联调形态不影响发布检查。
  assert.ok(row, `检查结果应包含「main 本地依赖」项：${observed.rows.join(' | ')}`);
  assert.ok(row.includes('✓'), `干净 main 的检查项应通过：${row}`);
  // 预期 2：独立事实——main 清单四分组无本地协议；dev 工作区仍保留联调依赖。
  assert.deepEqual(f_scanLocalDeps(f_mainManifest()), [], 'main 清单应无本地依赖');
  assert.match(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'), /file:\.\.\/atb-eslint-plugin/, 'dev 工作区联调依赖应原样保留');
  // 预期 3：检查通过进入二次确认，仍等待人工确认（零发布）。
  assert.match(observed.text, /检查已全部通过/, '干净 main 应检查通过进入二次确认');
  assert.equal(observed.startRequests, 0, '检查通过不得自动发布');
});

/** 场景：项目没有 package.json（非 Node 项目），用户执行发布检查。
 * 输入：【文件】仅九份发布文档；【Git】内存 main 与 dev；【界面】点击发布执行检查。
 * 预期：「main 本地依赖」项通过并如实标注无清单；进入等待人工确认（零发布）。
 * 单号：REQ-20261116-003。 */
test('发布检查对无 package.json 项目放行', async function testPrecheckPassesForProjectWithoutPackageJson(t) {
  const f = await f_openPublishFixture(t, {});
  const observed = await f_runPublishCheck(f);
  const row = observed.rows.find(candidate => candidate.includes('main 本地依赖'));
  // 预期 1：检查项存在且通过——无清单项目如实放行并标注。
  assert.ok(row, `无清单项目的检查结果应包含「main 本地依赖」项：${observed.rows.join(' | ')}`);
  assert.ok(row.includes('✓'), `无清单项目的检查项应通过：${row}`);
  assert.match(row, /无 package\.json/, '检查项应如实标注未检测到 package.json');
  // 预期 2：进入等待人工确认（零发布）。
  assert.equal(observed.startRequests, 0, '检查通过不得自动发布');
});

// 装配：发布检查夹具（main 清单为原始文本变体）——九份发布文档与给定 package.json 原文
// 真实提交进 main，dev 指向同一提交；其余装配与 f_openPublishFixture 相同。
async function f_openPublishFixtureWithRawManifest(t, { packageJsonText }) {
  const files = Object.fromEntries(f_DOC_NAMES.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
  const reviewed = Object.fromEntries(Object.entries(files).map(([name, hash]) => [name, { hash, at: '2026-11-16T00:00:00.000Z' }]));
  const version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261116-003', commits: ['01'.repeat(20)] }], review: { files: reviewed }, docs: { commitHash: '01'.repeat(20), files, scopeFp: 'test-scope', scopeStale: false } };
  const f = await i_openBuild(t, { git: false, versions: [version], seed(fs) {
    for (const name of f_DOC_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, packageJsonText);
  }, async setup(env) {
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOC_NAMES, 'package.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261116-003']).status, 0, '夹具应实际提交');
    const hash = env.git.i_log()[0].hash;
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]'), '发布步骤应提供「发布」入口').toBeVisible();
  return f;
}

/** 场景：一次提交同时给 dependencies 与 devDependencies 引入两个 file:/link: 本地依赖，用户在页面合并该版本。
 * 输入：【文件】main 基线干净清单与 dev 条目提交（两个分组各带一个本地依赖）；【界面】确认合并。
 * 预期：合并被拒，拒绝信息把多项检出全列（每个都含分组/包名/原始 spec），指引仍然完整；main 原样。
 * 单号：REQ-20261116-003。 */
test('多项本地依赖同时检出时合并拒绝信息全列', async function testMergeRejectListsAllLocalDepsWhenMultipleFound(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, dependencies: { 'left-pad': '1.3.0' } };
  const { f, baselineSha, baselineManifest } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
      manifest.dependencies[f_LOCAL_PACKAGE] = f_LOCAL_SPEC;
      manifest.devDependencies = { 'litenvi-node': f_LINK_SPEC };
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  });
  // 输入：页面确认合并。
  const observed = await f_runMerge(f);
  // 预期 1：版本落 failed。
  assert.equal(observed.saved.status, 'failed', '多项本地依赖的合并应被拒绝（版本 failed）');
  // 预期 2：两个检出项都出现在拒绝信息里，各自带分组/包名/原始 spec（多项全列，不省略）。
  assert.ok(observed.error.includes(`dependencies/${f_LOCAL_PACKAGE}`) && observed.error.includes(f_LOCAL_SPEC), `拒绝信息应列出第一项检出：${observed.error}`);
  assert.ok(observed.error.includes(`devDependencies/litenvi-node`) && observed.error.includes(f_LINK_SPEC), `拒绝信息应列出第二项检出：${observed.error}`);
  // 预期 3：多项检出时指引仍完整（替换、条目编号、重新添加三要点）。
  assert.match(observed.error, /正式版本|精确版本/, '拒绝信息应给出替换为正式版本的指引');
  assert.match(observed.error, /条目编号/, '拒绝信息应提示提交主题带条目编号');
  assert.match(observed.error, /重新添加/, '拒绝信息应提示重新添加条目后再重试');
  // 预期 4：独立事实——main 头与清单原样。
  assert.equal(observed.mainSha, baselineSha, '被拒合并不得移动 main 分支头');
  assert.deepEqual(observed.mainManifest, baselineManifest, '被拒合并不得改动 main 的 package.json');
});

/** 场景：合并被本地依赖拦截后，用户只做了第①步（dev 替换并提交），没有在版本计划重新关联条目
 * 就点「重试挑选合并」。
 * 输入：同 SC-01 夹具；【界面】确认合并被拒 → dev 追加替换提交（主题末尾带单号）→ 不重新关联直接重试。
 * 预期：重试再次被拒（重试只重放版本计划当前关联的首段旧提交，这是预期行为不是误拦）；
 * main 头与清单仍原样，版本计划关联集不变（未把替换提交悄悄带上），版本仍为 failed 可继续照指引恢复。
 * 单号：REQ-20261116-003。 */
test('未重新关联条目就重试合并会按守护再次被拒', async function testRetryWithoutReassociationIsRejectedAgainByDesign(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, dependencies: { 'left-pad': '1.3.0' } };
  const { f, itemId, commit, baselineSha, baselineManifest } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
      manifest.dependencies[f_LOCAL_PACKAGE] = f_LOCAL_SPEC;
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  });
  // 第一段：引入本地依赖的合并应被拒。
  const first = await f_runMerge(f);
  assert.equal(first.saved.status, 'failed', '第一段（本地依赖）应被拦截');
  // 输入：dev 上替换为精确正式版本并提交（主题末尾带单号），但不做「移出 → 重新添加」。
  const fixed = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
  fixed.dependencies[f_LOCAL_PACKAGE] = f_EXACT_VERSION;
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(fixed, null, 2)}\n`);
  f_git(['add', '--', 'package.json']);
  f_git(['commit', '-m', `fix: 本地依赖替换为正式版本 ${itemId}`]);
  // 第二段：不重新关联直接重试。
  const second = await f_runMerge(f);
  // 预期 1：重试仍被拒（重放的是不含替换提交的旧提交集）。
  assert.equal(second.saved.status, 'failed', '未重新关联就重试应按守护再次被拒（预期行为，非误拦）');
  // 预期 2：独立事实——main 头与清单仍原样，替换提交未被重放进 main。
  assert.equal(second.mainSha, baselineSha, '再次被拒后 main 头不得移动');
  assert.deepEqual(second.mainManifest, baselineManifest, '再次被拒后 main 清单不得改动');
  // 预期 3：版本计划关联集不变（不把替换提交悄悄带上），版本保持 failed 可继续照指引恢复。
  const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.deepEqual(saved.items[0].commits, [commit], '重试不得静默改写版本计划的关联提交集');
  assert.equal(saved.status, 'failed', '再次被拒后版本应保持 failed（可继续按指引恢复）');
});

/** 场景：main 已漏入本地依赖（历史污染）导致合并被拒，用户在 dev 提交替换清单的提交（主题末尾
 * 带单号），在版本计划重新关联条目后重试，main 自愈为干净清单。
 * 输入：【文件】main 基线清单带 file: 依赖；dev 首段提交只改功能文件，替换段提交改清单为精确版本；
 * 【界面】确认合并被拒 → 移出条目 → 重新添加（自动关联两段提交）→ 重试挑选合并。
 * 预期：第一段因既有污染被拒；重试成功，main 清单落精确版本、四分组无本地协议，main 头前进。
 * 单号：REQ-20261116-003。 */
test('替换既有污染并重新关联后重试合并使 main 自愈', async function testSelfHealExistingPollutionReplaceReassociateRetryMerges(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, dependencies: { [f_LOCAL_PACKAGE]: f_LOCAL_SPEC } };
  const { f, itemId, commit, baselineSha } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/feature.txt`, '与清单无关的新功能\n');
    },
  });
  // 第一段：main 既有污染导致无关合并被拒。
  const first = await f_runMerge(f);
  assert.equal(first.saved.status, 'failed', 'main 既有污染时应拒绝合并');
  assert.equal(first.mainSha, baselineSha, '被拒后 main 头不得移动');
  // 输入：dev 上替换既有污染为精确正式版本并提交（主题末尾带单号）。
  const fixed = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
  fixed.dependencies[f_LOCAL_PACKAGE] = f_EXACT_VERSION;
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(fixed, null, 2)}\n`);
  f_git(['add', '--', 'package.json']);
  f_git(['commit', '-m', `fix: 既有本地依赖替换为正式版本 ${itemId}`]);
  const fixedCommit = f_git(['rev-parse', 'HEAD']);
  // 输入：页面重新关联——移出条目再重新添加。
  await f.page.locator('[data-step="plan"]').click();
  await f.page.locator(`[data-remove-item="${itemId}"]`).click();
  await expect(f.page.locator(`[data-remove-item="${itemId}"]`), '移出后条目行应从版本计划消失').toHaveCount(0);
  await f.page.locator('#bldAddItem').click();
  await f.page.locator(`[data-pick="addPanel"][data-item="${itemId}"]`).check();
  await expect(f.page.locator('.bld-assoc-head'), '重新加入应整组自动关联两段提交').toContainText('自动关联 2 个');
  await f.page.locator('#bldAddSubmit').click();
  await expect(f.page.locator('#bldAddSubmit'), '添加条目面板应关闭').toHaveCount(0);
  // 第二段：重试合并。
  const second = await f_runMerge(f);
  // 预期 1：重试成功，条目记录合并时间。
  assert.equal(second.saved.status, 'merged', '替换既有污染并重新关联后重试应合并成功');
  assert.ok(second.saved.items[0].mergedAt, '成功合并的条目应记录合并时间');
  // 预期 2：独立事实——main 清单自愈为精确版本、四分组无本地协议，main 头前进并落在版本快照。
  assert.equal(second.mainManifest.dependencies[f_LOCAL_PACKAGE], f_EXACT_VERSION, 'main 清单应自愈为精确正式版本');
  assert.deepEqual(f_scanLocalDeps(second.mainManifest), [], '自愈后 main 四个分组不得残留本地依赖');
  assert.equal(second.saved.merge?.mainSha, second.mainSha, '版本快照应记录自愈后的 main 头');
  assert.notEqual(second.mainSha, baselineSha, '自愈合并应前进 main 头');
});

/** 场景：main 引用上的 package.json 内容损坏（非法 JSON），用户执行发布检查。
 * 输入：【文件】main 提交一份非法 JSON 的 package.json；【界面】点击发布执行检查。
 * 预期：检查项「main 本地依赖」不通过（✕）且明细写明解析失败——损坏清单按安全侧不静默放行；
 * 不读取发布计划、零发布；检查只读，main 上的损坏清单原样。
 * 单号：REQ-20261116-003。 */
test('main 清单损坏时发布检查不静默放行', async function testPrecheckFailsClosedWhenMainManifestIsBrokenJson(t) {
  const f = await f_openPublishFixtureWithRawManifest(t, { packageJsonText: '{ "name": "broken", dependencies: { ' });
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查不通过，损坏清单不得静默按「无清单」或「干净清单」放行。
  assert.match(observed.text, /检查未通过/, 'main 清单损坏时发布检查应不通过');
  const row = observed.rows.find(candidate => candidate.includes('main 本地依赖'));
  assert.ok(row, `检查结果应包含「main 本地依赖」项：${observed.rows.join(' | ')}`);
  assert.ok(row.includes('✕'), `损坏清单的检查项应标记不通过：${row}`);
  // 预期 2：明细如实写明解析失败（用户知道这项查到了什么）。
  assert.match(row, /解析失败/, `检查项明细应写明清单解析失败：${row}`);
  // 预期 3：不读取发布计划、不发布。
  assert.equal(observed.gateRequests, 0, '预检未过不得读取计划或发布');
  assert.equal(observed.startRequests, 0, '预检未过不得发布');
  // 预期 4：独立事实——检查只读，main 上的损坏清单原样。
  assert.match(f_git(['show', 'refs/heads/main:package.json']), /dependencies: \{/, '发布检查不得改动 main 清单');
});

/** 场景：合并请求在途（闸门挂起、服务端尚未开始处理）时，等待不得提前放行，应等到合并
 * 终态（merged / failed）后才读取版本记录（BUG-20261215-008 的确定性复现：等待条件以
 * 「非 merging」为条件时，版本初始的 draft 天生满足，抢在服务端改状态之前就放行）。
 * 输入：同 SC-01 夹具（dependencies 引入 file: 依赖）；【HTTP】合并请求经传输层闸门挂起
 * （请求未达服务端 handler，版本状态保持 draft），点击确认合并 400 毫秒后放行——远超等待
 * 轮询间隔（默认 100 毫秒），保证竞态窗口覆盖多次轮询；放行时机是测试编排，等待条件仍是终态。
 * 预期：合并被拒（版本 failed）——等待跨越整个挂起窗口，读到的是终态结果，不是合并开始前
 * 的 draft；放行后的拒绝路径不受注入影响，拒绝原因仍可诊断。
 * 单号：BUG-20261215-008（EXPECT-01）。 */
test('合并请求在途时等待到终态后才读取', async function testMergeWaitHoldsUntilTerminalWhileRequestInFlight(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, dependencies: { 'left-pad': '1.3.0' } };
  const { f } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
      manifest.dependencies[f_LOCAL_PACKAGE] = f_LOCAL_SPEC;
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  });
  // 输入：传输层挂起合并请求（请求未达服务端 handler，版本状态保持 draft），400 毫秒后放行。
  const gate = Promise.withResolvers();
  const remove = f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/merge', wait: gate.promise });
  t.after(remove);
  const release = liteSetTimeout(() => gate.resolve(), 400);
  t.after(() => { liteClearTimeout(release); gate.resolve(); });
  // 输入：页面确认合并——等待应跨越整个挂起窗口。
  const observed = await f_runMerge(f);
  // 预期 1：读到终态——合并被拒（版本 failed），不是合并开始前的 draft。
  assert.equal(observed.saved.status, 'failed', '合并请求在途时等待不得提前放行（应等到 failed 终态，而非读到合并开始前的 draft）');
  // 预期 2：放行后的拒绝路径不受注入影响——拒绝原因完整（分组可诊断）。
  assert.ok(observed.error.includes('dependencies'), `拒绝原因应含分组：${observed.error}`);
});

/** 场景：main 清单已漏入本地依赖，用户照着发布检查弹窗的不通过明细自行恢复。
 * 输入：同 SC-09（main 基线 devDependencies 带 file: 依赖）；【界面】点击发布执行检查。
 * 预期：「main 本地依赖」✕ 行给出可直接照做的完整指引——替换为精确正式版本并提交（主题末尾带
 * 条目编号）、到版本计划重新添加相关条目合并入 main 后再重新检查；不读取计划、零发布。
 * 单号：REQ-20261116-003。 */
test('发布检查不通过明细给出完整替换指引', async function testPrecheckDetailGuidesReassociationBeforeRecheck(t) {
  const mainManifest = { name: '联调示例', version: '0.1.0', private: true, devDependencies: { [f_LOCAL_PACKAGE]: f_LOCAL_SPEC } };
  const f = await f_openPublishFixture(t, { mainManifest });
  // 输入：点击发布（真实检查执行）。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查不通过，「main 本地依赖」项落 ✕ 行。
  assert.match(observed.text, /检查未通过/, 'main 清单含本地依赖时发布检查应不通过');
  const row = observed.rows.find(candidate => candidate.includes('main 本地依赖'));
  assert.ok(row, `检查结果应包含「main 本地依赖」项：${observed.rows.join(' | ')}`);
  assert.ok(row.includes('✕'), `「main 本地依赖」项应标记不通过：${row}`);
  // 预期 2：明细写明替换提交的主题末尾带条目编号（版本计划按主题末尾单号自动关联提交）。
  assert.match(row, /条目编号/, `检查项明细应提示提交主题带条目编号：${row}`);
  // 预期 3：明细写明重新添加相关条目合并入 main 后再重新检查。
  assert.match(row, /重新添加/, `检查项明细应提示重新添加条目后再重新检查：${row}`);
  // 预期 4：不读取发布计划、不发布（等待人工处理后重新检查）。
  assert.equal(observed.gateRequests, 0, '预检未过不得读取计划或发布');
});
