// REQ-20261213-004 合并基线 main 头落账浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链内存 Git 与内存卷）。覆盖面：版本计划第一次合并开始时把合并前的 main 头
// 记进版本记录（merge.baselineMainSha），之后的合并（merged 版本补入条目重开合并）不覆盖已记录
// 的基线——发布检查「依赖版本是否存在」以这个头上的清单为比较基线（SPEC-01 的落账半边）。
// 断言保留在用例本体；helper 只做装配、操作与读取，返回独立观测事实。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
  return String(result.stdout || '').trim();
}

// 操作：页面确认合并并等待合并请求落账终态（merged / failed），返回版本记录与 main 头。
async function f_runMerge(f) {
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="merge"]').click();
  await f.page.locator(`[data-ver-merge="${i_VERSION.id}"]`).click();
  await f.page.locator('#bldMergeGo').click();
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).status, { timeout: 15000, message: '合并应有 merged / failed 终态' }).not.toBe('merging');
  const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  return { saved, mainSha: f_git(['rev-parse', 'refs/heads/main']) };
}

// 装配：合并夹具——main 基线含给定清单与功能文件，提交即基线 main 头；dev 经 mutateDev 产生
// 条目提交（主题末尾带条目编号，版本计划据此自动关联）并登记为版本计划关联提交。候选条目两名：
// firstItem 进入版本计划，secondItem 供 merged 版本补入条目后重开合并（SC-02 用）。
async function f_openMergeFixture(t, { mainManifest, mutateDev }) {
  const firstItem = i_item(41, { status: 'in-progress', agentCompletedAt: '2026-12-13T00:00:00.000Z' });
  const secondItem = i_item(42, { status: 'in-progress', agentCompletedAt: '2026-12-13T00:00:00.000Z' });
  let commit = '';
  const f = await i_openBuild(t, {
    git: false,
    ...i_boardData({ items: [firstItem, secondItem], seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(mainManifest, null, 2)}\n`);
      fs.writeFileSync(`${i_PROJECT_ROOT}/feature.txt`, '基线功能\n');
    } }),
    versions: [{ ...i_VERSION, merge: {}, items: [{ itemId: firstItem.id, commits: [] }] }],
    setup() {
      f_git(['init', '-b', 'main']);
      f_git(['add', '--', 'package.json', 'feature.txt']);
      f_git(['commit', '-m', 'chore: main 基线（清单与功能文件）']);
      f_git(['branch', 'dev']);
      f_git(['switch', 'dev']);
      mutateDev();
      f_git(['add', '--', 'package.json', 'feature.txt']);
      f_git(['commit', '-m', `feat: 条目 ${firstItem.id}`]);
      commit = f_git(['rev-parse', 'HEAD']);
      const version = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
      version.items[0].commits = [commit];
      liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(version));
    },
  });
  return { f, firstItemId: firstItem.id, secondItemId: secondItem.id, baselineSha: f_git(['rev-parse', 'refs/heads/main']) };
}

/** 场景：dev 条目提交给 devDependencies 新增依赖，用户在页面第一次合并该版本。
 * 输入：【文件】main 基线清单（eslint@9.39.4）与 dev 条目提交（新增 litenvi-node@^1.4.0）；
 * 【Git】内存 main 与 dev；【界面】确认合并。
 * 预期：合并成功，版本记录 merge.baselineMainSha 记下合并开始前的 main 头；main 头前进。
 * 单号：REQ-20261213-004。 */
test('第一次合并开始时把合并前 main 头记入版本记录', async function testFirstMergeRecordsBaselineMainSha(t) {
  const mainManifest = { name: '联调示例', version: '1.2.3', private: true, devDependencies: { eslint: '9.39.4' } };
  const { f, baselineSha } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
      manifest.devDependencies['litenvi-node'] = '^1.4.0';
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  });
  // 输入：页面确认合并。
  const observed = await f_runMerge(f);
  // 预期 1：合并成功（条目记录合并时间）。
  assert.equal(observed.saved.status, 'merged', '新增常规依赖的合并应成功');
  assert.ok(observed.saved.items[0].mergedAt, '成功合并的条目应记录合并时间');
  // 预期 2：版本记录 merge.baselineMainSha 记下合并开始前的 main 头（本单新行为的落账）。
  assert.equal(observed.saved.merge?.baselineMainSha, baselineSha, '第一次合并应把合并前的 main 头记入 merge.baselineMainSha');
  // 预期 3：独立事实——main 头已前进（基线头与现头不同，后续检查才有比较意义）。
  assert.notEqual(observed.mainSha, baselineSha, '合并成功后 main 头应前进');
});

/** 场景：merged 版本经「添加条目」补入新条目后重开合并（增量合并）。
 * 输入：同 SC-01 夹具先完成第一次合并；随后 dev 追加第二个条目提交（新增 right-pad@2.0.0），
 * 在版本计划「添加条目」面板勾选该条目（自动关联其提交）后重开合并；【界面】两次确认合并。
 * 预期：重开合并成功后 merge.baselineMainSha 仍是第一次合并前的那次 main 头，不被第二次合并
 * 开始时的 main 头覆盖——否则第一个条目带进 main 的依赖会被当成「基线就有」，逃过发布检查。
 * 单号：REQ-20261213-004。 */
test('之后的合并不覆盖已记录的合并前基线', async function testLaterMergeKeepsFirstBaseline(t) {
  const mainManifest = { name: '联调示例', version: '1.2.3', private: true, devDependencies: { eslint: '9.39.4' } };
  const { f, baselineSha, secondItemId } = await f_openMergeFixture(t, {
    mainManifest,
    mutateDev() {
      const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
      manifest.devDependencies['litenvi-node'] = '^1.4.0';
      liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  });
  // 第一段：第一次合并成功，基线落账。
  const first = await f_runMerge(f);
  assert.equal(first.saved.status, 'merged', '第一次合并应成功');
  assert.equal(first.saved.merge?.baselineMainSha, baselineSha, '第一次合并应把合并前的 main 头记入 merge.baselineMainSha');
  // 输入：dev 上追加第二个条目提交（主题末尾带单号，添加面板据此自动关联）。
  const manifest = JSON.parse(liteFs.readFileSync(`${i_PROJECT_ROOT}/package.json`, 'utf8'));
  manifest.devDependencies['right-pad'] = '2.0.0';
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  f_git(['add', '--', 'package.json']);
  f_git(['commit', '-m', `feat: 条目 ${secondItemId}`]);
  // 输入：「添加条目」面板勾选第二个条目并提交。
  await f.page.locator('[data-step="plan"]').click();
  await f.page.locator('#bldAddItem').click();
  await f.page.locator(`[data-pick="addPanel"][data-item="${secondItemId}"]`).check();
  await expect(f.page.locator('.bld-assoc-head'), '加入应整组自动关联该条目提交').toContainText('自动关联 1 个');
  await f.page.locator('#bldAddSubmit').click();
  await expect(f.page.locator('#bldAddSubmit'), '添加条目面板应关闭').toHaveCount(0);
  // 第二段：重开合并（增量合并第二个条目）。
  const second = await f_runMerge(f);
  // 预期 1：重开合并成功，main 头再次前进。
  assert.equal(second.saved.status, 'merged', '补入条目后重开合并应成功');
  assert.notEqual(second.mainSha, first.mainSha, '重开合并后 main 头应前进');
  // 预期 2：基线不被第二次合并覆盖——仍是第一次合并前的 main 头。
  assert.equal(second.saved.merge?.baselineMainSha, baselineSha, '之后的合并不得覆盖 merge.baselineMainSha（基线保持第一次合并前的 main 头）');
});
