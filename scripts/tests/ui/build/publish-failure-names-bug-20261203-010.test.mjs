// BUG-20261203-010 EXPECT-01 的补充用例（QA 头脑风暴补路径分支）：main 全量测试失败时，失败原因
// 列出失败用例名的边界与异常分支。浏览器黑盒用例：真实发布页 + 生产前后端，经 lite 链驱动；远端 Git
// 用 scripts/tests/lib/publish-remote.mjs 在「git 命令」环境边界上模拟；npm 跑测试在「npm 命令」
// 环境边界上模拟（t_onRun，用例内清理）。本文件只放本单新增用例，避免与其他条目共享文件末尾冲突。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };
// REQ-20261212-005：main 全量测试之后新增「写回版本号并提交」（writeback）「打包」（pack）两步
const f_STEPS = ['main-test', 'writeback', 'pack', 'push-main', 'push-dev', 'released', 'npm'];
const f_FAILED_STEPS = { 'main-test': 'failed', writeback: 'pending', pack: 'pending', 'push-main': 'pending', 'push-dev': 'pending', released: 'pending', npm: 'skipped' };

// 私有：装配「已合并版本 + 九份已审核文档 + 带 test 脚本的 package.json + main/dev 同指向」，进入发布步骤；
// 远端用环境边界上的模拟。口径与 publish-push-req-20261201-010.test.mjs 的发布夹具一致。
async function f_openPublishWithTestScript(t) {
  let remote;
  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'publish-demo', version: '1.2.3', scripts: { test: 'node --test' } }));
  }, async setup(env) {
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_names, 'package.json']).status, 0, '发布文档应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261008-001']).status, 0, '发布文档应实际提交');
    const hash = env.git.i_log()[0].hash;
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '发布夹具应在 dev 分支');
    const record = JSON.parse(env.fs.readTextFile(i_versionFile(i_VERSION.id)));
    for (const item of record.items) item.commits = item.commits.map(value => value === '01'.repeat(20) ? hash : value);
    if (record.docs.commitHash === '01'.repeat(20)) record.docs.commitHash = hash;
    env.fs.writeTextFile(i_versionFile(i_VERSION.id), JSON.stringify(record));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await expect(f.page.locator('[data-rel-publish]'), "发布页应出现发布按钮：f.page.locator('[data-rel-publish]')").toBeVisible();
  f.remote = remote;
  return f;
}

// 私有：在「npm 命令」环境边界上模拟 npm test 的回包（不在环境边界内的调用保持默认）；返回撤销函数
function f_mockNpmTest(t, reply) {
  mgr.command('npm').t_onRun(call => (call.argv.includes('test') ? reply() : undefined));
  const undo = () => mgr.command('npm').t_onRun(null);
  t.after(undo);
  return undo;
}

// 私有：检查 → 二次确认 → 确认发布（真实入口）→ 等执行弹窗关闭
async function f_checkAndConfirm(f) {
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo'), "二次确认按钮应就绪：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await expect(f.page.locator('#bldPublishWrap'), "发布动作结束后执行弹窗应关闭：f.page.locator('#bldPublishWrap')").toHaveCount(0);
}

// 私有：读发布页签步骤清单状态（键 → 状态）
async function f_stepStatuses(f) {
  const rows = f.page.locator('[data-rel-ver] li[data-rel-step]');
  await expect(rows, "步骤清单应完整渲染：f.page.locator('[data-rel-ver] li[data-rel-step]')").toHaveCount(f_STEPS.length);
  return Object.fromEntries(await rows.evaluateAll(list => list.map(li => [li.dataset.relStep, li.dataset.status])));
}

const f_versionRecord = (f) => JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
const f_pushedBranches = (f) => f.remote.pushes.map(p => p.branch);

// 私有：断言测试失败后发布停止的不变量（版本未发布、零推送、步骤状态），返回失败提示文字
async function f_assertStoppedWithReason(f, label) {
  assert.equal(f_versionRecord(f).release, undefined, '测试失败时版本不得置为已发布');
  assert.deepEqual(f_pushedBranches(f), [], '测试失败后不得推送');
  assert.deepEqual(await f_stepStatuses(f), f_FAILED_STEPS, '测试失败后其余步骤应未执行');
  const alert = f.page.locator('[data-rel-ver] [role="alert"]');
  await expect(alert, label).toBeVisible();
  return alert;
}

/** 场景：失败用例恰好 5 个时逐个列全，不加「等 N 个」收尾（「超过 5 个才收尾」的边界值）。单号 BUG-20261203-010。 */
test('SC-18 失败用例恰好 5 个时逐个列全不加收尾', async function testExactlyFiveFailureNamesAllListed(t) {
  // 输入：五条 not ok 失败
  const names = ['甲一', '甲二', '甲三', '甲四', '甲五'];
  const stderr = `${names.map((name, index) => `not ok ${index + 1} - ${name}`).join('\n')}\n# fail 5\n`;
  const f = await f_openPublishWithTestScript(t);
  f_mockNpmTest(t, () => ({ status: 1, stdout: '', stderr }));
  await f_checkAndConfirm(f);
  // 预期：发布停止；失败原因列全 5 个用例名，没有「等」字收尾
  const alert = await f_assertStoppedWithReason(f, "SC-18 失败用例恰好 5 个时逐个列全不加收尾：f.page.locator('[data-rel-ver] [role=\"alert\"]')");
  const reason = await alert.textContent();
  assert.match(reason, /甲一、甲二、甲三、甲四、甲五/, '恰好 5 个时应逐个列全');
  assert.doesNotMatch(reason, /等 \d+ 个/, '恰好 5 个时不加「等 N 个」收尾');
});

/** 场景：失败用例名含尖括号等标记文本时，失败提示按纯文本显示，不在页面上生成元素。单号 BUG-20261203-010。 */
test('SC-19 失败用例名含标记文本时按纯文本显示', async function testFailureNameWithMarkupIsShownAsText(t) {
  // 输入：用例名是一段带尖括号的标记文本
  const name = '<img src=x onerror=1>标记用例';
  const stderr = `not ok 1 - ${name}\n# fail 1\n`;
  const f = await f_openPublishWithTestScript(t);
  f_mockNpmTest(t, () => ({ status: 1, stdout: '', stderr }));
  await f_checkAndConfirm(f);
  // 预期 1：发布停止；失败原因里能看到用例名原文
  const alert = await f_assertStoppedWithReason(f, "SC-19 失败用例名含标记文本时按纯文本显示：f.page.locator('[data-rel-ver] [role=\"alert\"]')");
  assert.match(await alert.textContent(), /<img src=x onerror=1>标记用例/, '失败提示应原样显示用例名');
  // 预期 2：提示区域内没有因此生成 img 元素
  await expect(alert.locator('img'), '用例名不得被当成页面标记').toHaveCount(0);
});

/** 场景：失败用例名很长、列表合计超过 300 字时截断并以省略号收尾，数量与前缀保留。单号 BUG-20261203-010。 */
test('SC-20 失败用例名超长时截断并省略', async function testOverlongFailureNamesAreTruncated(t) {
  // 输入：两条用例名各 150 字，合计 301 字（超过 300 字上限）
  const longA = '甲'.repeat(150);
  const longB = '乙'.repeat(150);
  const stderr = `not ok 1 - ${longA}\nnot ok 2 - ${longB}\n# fail 2\n`;
  const f = await f_openPublishWithTestScript(t);
  f_mockNpmTest(t, () => ({ status: 1, stdout: '', stderr }));
  await f_checkAndConfirm(f);
  // 预期：发布停止；失败原因写明 2 个用例，列表以省略号收尾且不超过 300 字
  const alert = await f_assertStoppedWithReason(f, "SC-20 失败用例名超长时截断并省略：f.page.locator('[data-rel-ver] [role=\"alert\"]')");
  const reason = await alert.textContent();
  const start = reason.indexOf('个用例：') + '个用例：'.length;
  const end = reason.indexOf('…');
  assert.match(reason, /失败 2 个用例：/, '截断不得丢掉失败数量');
  assert.ok(end > start, '超长列表应以省略号收尾');
  assert.ok(end + 1 - start <= 301, `用例名列表截断后不得超过 300 字加省略号，实际 ${end + 1 - start}`);
});

/** 场景：失败用例名只出现在标准输出（stderr 只有 npm 噪声）时，失败原因同样列得出用例名。单号 BUG-20261203-010。 */
test('SC-21 失败用例名在标准输出时也能列出', async function testFailureNamesFromStdoutAreListed(t) {
  // 输入：not ok 在 stdout，stderr 只有 npm 的生命周期报错
  const stdout = 'not ok 1 - 输出流用例\n# fail 1\n';
  const stderr = 'npm error Lifecycle script `test` failed.\nnpm error errno 1';
  const f = await f_openPublishWithTestScript(t);
  f_mockNpmTest(t, () => ({ status: 1, stdout, stderr }));
  await f_checkAndConfirm(f);
  // 预期：发布停止；失败原因列出 stdout 里的用例名
  const alert = await f_assertStoppedWithReason(f, "SC-21 失败用例名在标准输出时也能列出：f.page.locator('[data-rel-ver] [role=\"alert\"]')");
  assert.match(await alert.textContent(), /输出流用例/, 'stdout 里的失败用例名也应列出');
});

/** 场景：失败清单里有用例但名字为空（`not ok 1 - ` 后没有文字）时，没有任何可列的用例名，失败原因应回退
 * npm 错误摘要，不能只剩「N 个用例：」加空列表。单号 BUG-20261203-010。 */
test('SC-22 失败清单有用例但名字为空时回退错误摘要', async function testBlankFailureNamesFallBackToNpmReason(t) {
  // 输入：not ok 后没有用例名
  const stderr = 'not ok 1 - \n# fail 1\nnpm error Lifecycle script `test` failed.\nnpm error errno 1';
  const f = await f_openPublishWithTestScript(t);
  f_mockNpmTest(t, () => ({ status: 1, stdout: '', stderr }));
  await f_checkAndConfirm(f);
  // 预期：发布停止；失败原因带 npm 错误摘要，不以空的用例列表收尾
  const alert = await f_assertStoppedWithReason(f, "SC-22 失败清单有用例但名字为空时回退错误摘要：f.page.locator('[data-rel-ver] [role=\"alert\"]')");
  const reason = await alert.textContent();
  assert.match(reason, /errno 1/, '没有可列的用例名时应回退 npm 错误摘要');
  assert.doesNotMatch(reason, /个用例：\s*$/, '不得以空的用例列表收尾');
});

/** 场景：测试失败后修好测试再点「重试」——重试重新执行 main 全量测试，通过后继续推送并发布完成，旧的失败提示不再显示。单号 BUG-20261203-010。 */
test('SC-23 测试失败后重试通过则发布完成', async function testRetryAfterFailureSucceeds(t) {
  // 输入：首次 npm test 失败，一条 not ok
  let failing = true;
  const f = await f_openPublishWithTestScript(t);
  const undo = f_mockNpmTest(t, () => (failing ? { status: 1, stdout: '', stderr: 'not ok 1 - 待修用例\n# fail 1\n' } : { status: 0, stdout: '# pass 3\n', stderr: '' }));
  await f_checkAndConfirm(f);
  const alert = await f_assertStoppedWithReason(f, "SC-23 测试失败后重试通过则发布完成：f.page.locator('[data-rel-ver] [role=\"alert\"]')");
  assert.match(await alert.textContent(), /待修用例/, '首次失败应列出失败用例名');
  // 输入：测试修好，点「重试」并再次确认
  failing = false;
  await f.page.locator('[data-rel-retry-publish]').click();
  await expect(f.page.locator('#bldRelGo'), "重试的二次确认按钮应就绪：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await expect(f.page.locator('#bldPublishWrap'), "重试发布动作结束后执行弹窗应关闭：f.page.locator('#bldPublishWrap')").toHaveCount(0);
  undo();
  // 预期 1：发布完成，按顺序推送 main、dev，版本置为已发布
  await expect(f.page.locator('[data-rel-publish]'), "重试通过后应显示已发布：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.deepEqual(f_pushedBranches(f), ['main', 'dev'], '测试通过后应推送 main 再推送 dev');
  assert.ok(f_versionRecord(f).release?.confirmedAt, '重试通过后版本记录应有发布确认');
  // 预期 2：旧的失败提示不再显示，步骤清单全部成功
  await expect(f.page.locator('[data-rel-ver] [role="alert"]'), '发布完成后不应残留失败提示').toHaveCount(0);
  assert.deepEqual(await f_stepStatuses(f), { 'main-test': 'done', writeback: 'done', pack: 'done', 'push-main': 'done', 'push-dev': 'done', released: 'done', npm: 'skipped' }, '重试通过后步骤状态应全部成功');
});
