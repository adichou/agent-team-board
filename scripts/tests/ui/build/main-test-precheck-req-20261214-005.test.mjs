// 发布预检的全量测试命令检测（REQ-20261214-005）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（内存 Git 与内存卷）。覆盖面：发布前检查清单按 main 清单四种形态列
// 「main 全量测试」检查项——已配置 test 脚本（✓ 通过）、未配置（△ 提醒但不阻塞）、无 package.json
//（✓ 不适用）、清单损坏（✕ 不通过并写明解析失败）；检测只读——检查阶段零 npm 命令、不建 main
// 隔离工作树、main 引用与清单不动。确认发布之后的 main 全量测试执行行为属 REQ-20261201-009
// 既有用例范围，本文件不重复覆盖（护栏不登记）。
// 断言保留在用例本体；helper 只做装配、操作与读取，返回独立观测事实。
// 用例注释格式：用例上方「场景 / 输入 / 预期 / 单号」四要素；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_DOC_NAMES = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
// 真实形状的 main 清单：与发布夹具家族同款（name/version/private/scripts），scripts.test 已配置。
const f_MANIFEST_WITH_TEST = { name: 'release-demo', version: '1.2.3', private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"' } };
// 有 scripts 段但缺 test 键：scripts 段的存在不改变「test 未配置」的判定。
const f_MANIFEST_WITHOUT_TEST = { name: 'release-demo', version: '1.2.3', private: true, scripts: { lint: 'eslint .' } };

// 装配：九份发布文档与 main 清单真实提交进 main，dev 指向同一提交并检出。清单三选一：
// manifest 传对象（按 JSON 提交）、pkgText 传原文（如损坏清单）、manifest 传 null（不提交清单）。
async function f_openPublish(t, { manifest = f_MANIFEST_WITH_TEST, pkgText = null } = {}) {
  const text = pkgText ?? (manifest ? `${JSON.stringify(manifest, null, 2)}\n` : null);
  const files = Object.fromEntries(f_DOC_NAMES.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
  const reviewed = Object.fromEntries(Object.entries(files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
  const version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261214-005', commits: ['01'.repeat(20)] }], review: { files: reviewed }, docs: { commitHash: '01'.repeat(20), files, scopeFp: 'test-scope', scopeStale: false } };
  const f = await i_openBuild(t, { git: false, versions: [version], seed(fs) {
    for (const name of f_DOC_NAMES) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    if (text !== null) fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, text);
  }, async setup(env) {
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    const addFiles = text !== null ? [...f_DOC_NAMES, 'package.json'] : f_DOC_NAMES;
    assert.equal(env.git.i_run(['add', '--', ...addFiles]).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261214-005']).status, 0, '夹具应实际提交');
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

// 命令账本读取：npm 全部调用与 git worktree add（检查阶段两者都应为零增量）。
const f_npmCalls = () => liteChildProcess.t_calls().filter(call => call.command === 'npm');
const f_worktreeAdds = () => liteChildProcess.t_calls().filter(call => call.command === 'git' && call.args.includes('worktree') && call.args.includes('add'));
const f_mainSha = f => f.environment.git.i_run(['rev-parse', 'refs/heads/main']).stdout.trim();

// 操作：点击「发布」执行真实检查并等待弹窗落定（检查全部通过 / 存在不通过项），
// 返回弹窗文本与检查行文本清单（软等待：两种实现下都落定；行缺失由用例断言点名，不让读取悬挂）。
async function f_runPublishCheck(f) {
  await f.page.locator('[data-rel-publish]').click();
  await expect.poll(async () => await f.page.locator('#bldPublishWrap').innerText(), { timeout: 15000, message: '发布检查应落定为通过或未通过' }).toMatch(/检查已全部通过|检查未通过/);
  return {
    text: await f.page.locator('#bldPublishWrap').innerText(),
    rows: await f.page.locator('#bldPublishWrap .bld-rel-checks li').allInnerTexts(),
  };
}

// 读取：检查行清单里「main 全量测试」那一行（缺行返回 undefined，由用例断言失败点名）。
const f_mainTestRow = observed => observed.rows.find(candidate => candidate.includes('main 全量测试'));

/**
 * 场景：main 清单已配置 test 脚本，用户在发布步点击「发布」做检查。
 * 输入：【文件】main 提交带 scripts.test 的 package.json；【界面】点击「发布」等待检查落定。
 * 预期：检查清单出现「main 全量测试」项，✓ 通过、明细写明已配置且发布时将先执行；不阻塞——检查全部通过并进入二次确认；检测只读（零 npm 命令、不建隔离工作树、main 引用不动）。
 * 单号：REQ-20261214-005
 */
test('SC-01 已配置 test 脚本时检查项通过且不阻塞发布', async function testConfiguredTestScriptShowsPassingCheck(t) {
  // 输入：main 带已配置 test 脚本的清单，进入发布步并记录只读基线。
  const f = await f_openPublish(t);
  const npmBefore = f_npmCalls().length;
  const worktreeBefore = f_worktreeAdds().length;
  const mainShaBefore = f_mainSha(f);
  // 输入：点击发布执行检查。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查清单出现「main 全量测试」项，✓ 通过且明细写明已配置、发布时将先执行。
  const rowText = f_mainTestRow(observed) || '';
  assert.ok(f_mainTestRow(observed), `检查清单应出现「main 全量测试」检查项（实际行：${observed.rows.join(' | ')}）`);
  assert.match(rowText, /✓/, `已配置 test 脚本时检查项应通过（✓）：${rowText}`);
  assert.doesNotMatch(rowText, /△/, `已配置不是提醒态，不应有 △ 标记：${rowText}`);
  assert.match(rowText, /已配置 test 脚本，发布时将先执行 main 全量测试/, `明细应写明已配置并将执行全量测试：${rowText}`);
  // 预期 2：不阻塞——检查全部通过并进入二次确认。
  assert.match(observed.text, /检查已全部通过/, '已配置时检查应全部通过');
  await expect(f.page.locator('#bldRelGo'), '检查通过后应可确认发布').toHaveText('确认发布');
  // 预期 3：检测只读——检查阶段零 npm 命令、不建 main 隔离工作树、main 引用不动。
  assert.equal(f_npmCalls().length, npmBefore, '检查阶段不得执行任何 npm 命令');
  assert.equal(f_worktreeAdds().length, worktreeBefore, '检查阶段不得建 main 隔离工作树');
  assert.equal(f_mainSha(f), mainShaBefore, '检查阶段不得移动 main 引用');
});

/**
 * 场景：main 清单有 scripts 段但未配置 test 脚本，用户在发布步点击「发布」做检查。
 * 输入：【文件】main 提交只有 lint 脚本、缺 test 的 package.json；【界面】点击「发布」等待检查落定。
 * 预期：检查清单出现「main 全量测试」项，以提醒（△）列明未配置、发布将跳过全量测试并给补配指引；提醒不阻塞——检查仍全部通过并可确认发布；检测只读。
 * 单号：REQ-20261214-005
 */
test('SC-02 未配置 test 脚本时检查项以提醒列明且不阻塞发布', async function testMissingTestScriptShowsAdvisoryCheck(t) {
  // 输入：main 清单缺 test 脚本，进入发布步并记录只读基线。
  const f = await f_openPublish(t, { manifest: f_MANIFEST_WITHOUT_TEST });
  const npmBefore = f_npmCalls().length;
  const mainShaBefore = f_mainSha(f);
  // 输入：点击发布执行检查。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查项以提醒（△）列明未配置、将跳过，并给出补配指引。
  const rowText = f_mainTestRow(observed) || '';
  assert.ok(f_mainTestRow(observed), `检查清单应出现「main 全量测试」检查项（实际行：${observed.rows.join(' | ')}）`);
  assert.match(rowText, /△/, `未配置 test 脚本时检查项应以提醒（△）标记：${rowText}`);
  assert.match(rowText, /未配置 test 脚本，发布时将跳过 main 全量测试/, `明细应写明未配置且发布将跳过：${rowText}`);
  assert.match(rowText, /scripts 里配置 test 并合入 main/, `明细应给出补配指引（配置并合入 main）：${rowText}`);
  // 预期 2：提醒不阻塞——检查仍全部通过、可确认发布。
  assert.match(observed.text, /检查已全部通过/, '提醒项不得阻塞发布检查');
  await expect(f.page.locator('#bldRelGo'), '提醒不阻塞，应仍可确认发布').toHaveText('确认发布');
  // 预期 3：检测只读——检查阶段零 npm 命令、main 引用不动。
  assert.equal(f_npmCalls().length, npmBefore, '检查阶段不得执行任何 npm 命令');
  assert.equal(f_mainSha(f), mainShaBefore, '检查阶段不得移动 main 引用');
});

/**
 * 场景：main 没有 package.json（非 Node 项目），用户在发布步点击「发布」做检查。
 * 输入：【文件】main 只提交发布文档；【界面】点击「发布」等待检查落定。
 * 预期：检查清单出现「main 全量测试」项，✓ 通过、明细写明非 Node 项目发布不执行全量测试；不阻塞——可确认发布；检测只读。
 * 单号：REQ-20261214-005
 */
test('SC-03 无 package.json 时检查项按不适用通过且不阻塞发布', async function testNoManifestShowsNotApplicableCheck(t) {
  // 输入：main 无清单（非 Node 项目），进入发布步并记录只读基线。
  const f = await f_openPublish(t, { manifest: null });
  const npmBefore = f_npmCalls().length;
  const mainShaBefore = f_mainSha(f);
  // 输入：点击发布执行检查。
  const observed = await f_runPublishCheck(f);
  // 预期 1：检查项 ✓ 通过，明细写明非 Node 项目发布不执行全量测试。
  const rowText = f_mainTestRow(observed) || '';
  assert.ok(f_mainTestRow(observed), `检查清单应出现「main 全量测试」检查项（实际行：${observed.rows.join(' | ')}）`);
  assert.match(rowText, /✓/, `无清单时检查项应通过（✓）：${rowText}`);
  assert.match(rowText, /无 package.json（非 Node 项目），发布不执行全量测试/, `明细应写明非 Node 项目不适用：${rowText}`);
  // 预期 2：不阻塞——检查全部通过、可确认发布。
  assert.match(observed.text, /检查已全部通过/, '非 Node 项目检查应全部通过');
  await expect(f.page.locator('#bldRelGo'), '非 Node 项目应可确认发布').toHaveText('确认发布');
  // 预期 3：检测只读——检查阶段零 npm 命令、main 引用不动。
  assert.equal(f_npmCalls().length, npmBefore, '检查阶段不得执行任何 npm 命令');
  assert.equal(f_mainSha(f), mainShaBefore, '检查阶段不得移动 main 引用');
});

/**
 * 场景：main 引用上的 package.json 是非法 JSON（损坏），用户在发布步点击「发布」做检查。
 * 输入：【文件】main 提交截断损坏的 package.json；【界面】点击「发布」等待检查落定。
 * 预期：「main 全量测试」项 ✕ 不通过、明细写明解析失败；检查不通过——不进入二次确认、不发发布启动请求；main 上的损坏清单原样。
 * 单号：REQ-20261214-005
 */
test('SC-04 main 清单损坏时检查项不通过并拦截发布', async function testBrokenManifestFailsMainTestCheck(t) {
  // 输入：main 清单为截断的非法 JSON，进入发布步。
  const f = await f_openPublish(t, { pkgText: '{ "name": "broken", scripts: { ' });
  // 输入：点击发布执行检查。
  const observed = await f_runPublishCheck(f);
  // 预期 1：「main 全量测试」项 ✕ 不通过，明细如实写明清单解析失败。
  assert.match(observed.text, /检查未通过/, 'main 清单损坏时发布检查应不通过');
  const rowText = f_mainTestRow(observed) || '';
  assert.ok(f_mainTestRow(observed), `检查清单应出现「main 全量测试」检查项（实际行：${observed.rows.join(' | ')}）`);
  assert.match(rowText, /✕/, `清单损坏时检查项应标记不通过（✕）：${rowText}`);
  assert.match(rowText, /解析失败/, `明细应写明清单解析失败：${rowText}`);
  // 预期 2：提前拦截——不进入二次确认，也不发出发布启动请求。
  assert.equal(await f.page.locator('#bldRelGo').count(), 0, '检查未通过不得进入二次确认');
  assert.equal(f.environment.http.requests.filter(request => request.path.endsWith('/start')).length, 0, '检查未通过不得启动发布');
  // 预期 3：检测只读——main 上的损坏清单原样。
  assert.match(f.environment.git.i_run(['show', 'refs/heads/main:package.json']).stdout, /scripts: \{/, '检查不得改动 main 上的清单');
});
