// 版本发布（发布页「发布」步骤）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：检查与人工确认分离（计划 token 传递）、检查失败重试不
// 提前发布、检查在途防重与关闭保护、草稿/已发布版本只读。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';

import { i_openBuild, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_names = ['README.md', 'CHANGELOG.md', 'FEATURES.md', 'AGENTS.md', 'README_en.md', 'CHANGELOG_en.md', 'FEATURES_en.md', 'AGENTS_en.md', 'LICENSE.md'];
const f_files = Object.fromEntries(f_names.map(name => [name, createHash('sha256').update(`# ${name}\n`).digest('hex')]));
const f_reviewed = Object.fromEntries(Object.entries(f_files).map(([name, hash]) => [name, { hash, at: '2026-10-08T04:00:00.000Z' }]));
const f_version = { ...i_VERSION, version: '1.2.3', name: '发布版', status: 'merged', items: [{ itemId: 'REQ-20261008-001', commits: ['01'.repeat(20)] }], review: { files: f_reviewed }, docs: { commitHash: '01'.repeat(20), files: f_files, scopeFp: 'test-scope', scopeStale: false } };

async function f_openPublish(t, options = {}) {
  // 输入：九份发布文档落盘 + 对应条目提交与 dev 分支（审查记录与文档哈希在版本对象内）
  let remote;
  const f = await i_openBuild(t, { git: false, versions: [{ ...f_version, ...options.version }], faults: options.faults || [], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    if (options.version?.release) {
      const id = 'BPUB-00000000-0000-4000-8000-000000000001';
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${id}`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${id}/run.json`, JSON.stringify({ id, bldId: i_VERSION.id, status: 'succeeded', version: '1.2.3' }));
    }
  }, async setup(env) {
    // REQ-20261201-010：发布改为先推送 main、dev，夹具配上可推送的测试远端（内存 Git 没有传输能力，
    // 用「git 命令」边界上的极简远端代替本地裸仓库，见 scripts/tests/lib/publish-remote.mjs）
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '发布夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_names]).status, 0, '发布文档应实际暂存');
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
  await expect(f.page.locator('[data-rel-publish]'), "检查当前操作结果：f.page.locator('[data-rel-publish]')").toBeVisible();
  f.remote = remote;
  return f;
}

/** 场景：已合并版本先真实检查，等待人工确认后才发布——确认携带计划 token、版本落盘 published；
 * 发布成功后左侧卡片显示「已发布」标签且发布锁定关联调整；默认「不涉及」上架目标为五步页签
 * （无内测步），无官网配置形态不影响发布（无官网预检项）。单号 REQ-20261025-001（来源 build-publish-migration.mjs#mergedVersionChecksThenWaitsForExplicitConfirmation）。 单号 BUG-20260928-002（来源 bug-20260928-002.test.mjs）。 单号 BUG-20260928-004（来源 bug-20260928-004.test.mjs）。 单号 BUG-20260928-012（来源 bug-20260928-012.test.mjs）。 单号 REQ-20260929-002（来源 build-publish-20260929-002.test.mjs）。 单号 REQ-20260926-002（来源 req-20260926-002.test.mjs）。 单号 BUG-20260917-001（来源 bug-build-ver-published-chip-20260917-001.test.mjs）。 单号 BUG-20260920-005（来源 bug-20260920-005.test.mjs）。 单号 BUG-20260915-014（来源 bug-release-tab-inplace-20260915-014.test.mjs）。 单号 REQ-20260916-004（来源 build-publish-site-vite-20260916-004.test.mjs）。 单号 BUG-20260921-003（来源 bug-step-navigation-bug-20260921-003.test.mjs）。 单号 REQ-20260929-004（来源 req-20260929-004.test.mjs）。 单号 REQ-20260920-003（来源 req-20260920-003.test.mjs）。 */
test('SC-BUILD-PUBLISH-01 检查与明确确认分离', async function test_SC_BUILD_PUBLISH_01_检查与明确确认分离(t) {
  // 输入：已合并发布版，打开发布步骤
  const f = await f_openPublish(t);
  // 预期 1：进入发布步骤不创建发布运行
  assert.equal(f.requests('POST', '/api/build-publish/from-build').length, 0, '进入发布步骤不创建发布运行');
  // 输入：点击发布，等待检查完成
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo'), "进入发布步骤不创建发布运行：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  // 预期 2：检查绑定选中版本与发行号，计划 token 由真实检查返回
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/build-publish/from-build')[0].body), { bldId: i_VERSION.id, version: '1.2.3' }, '发布检查绑定选中版本与发行号');
  const plan = f.environment.http.requests.find(r => /\/api\/build-publish\/run\/[^/]+\/plan$/.test(r.path));
  assert.ok(plan?.serverResponse.json.plan.token, '真实检查应返回计划token');
  // 预期 3：检查成功不等于授权发布（零 start）
  assert.equal(f.environment.http.requests.filter(r => r.path.endsWith('/start')).length, 0, '检查成功不等于授权发布');
  // 输入：人工点击确认发布
  await f.page.locator('#bldRelGo').click();
  // 预期 4：确认提交当前计划 token，真实版本记录标记已发布
  await expect(f.page.locator('#bldPublishWrap'), "确认提交当前计划 token，真实版本记录标记已发布：f.page.locator('#bldPublishWrap')").toHaveCount(0);
  assert.deepEqual(JSON.parse(f.environment.http.requests.find(r => r.path.endsWith('/start')).body), { token: plan.serverResponse.json.plan.token }, '确认应提交当前计划token');
  assert.ok(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release.confirmedAt, '确认后真实版本记录应标记已发布');
  // 预期 4b：发布时间取确认时点——releasedAt 与 release.confirmedAt 同刻落账
  const published = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.equal(published.releasedAt, published.release.confirmedAt, 'releasedAt 应与确认时点同刻');
  // 预期 4c（REQ-20261201-010）：确认后先推送 main、dev 各一次且不强制，推送成功才置为已发布
  assert.deepEqual(f.remote.pushes.map(p => p.branch), ['main', 'dev'], '发布应推送 main、dev 各一次');
  assert.equal(f.remote.pushes.some(p => p.forced), false, '推送不得带强制参数');
  // 预期 5：发布成功后左侧版本卡片显示「已发布」标签（release 汇总联动刷新）
  await expect(f.page.locator(`[data-ver-id="${i_VERSION.id}"]`), "发布成功后左侧版本卡片显示「已发布」标签（release 汇总联动刷新）：f.page.locator(`[data-ver-id=\"${t_VERSION.id}\"]`)").toContainText('已发布');
  await expect(f.page.locator('[data-rel-publish]'), "发布成功后左侧版本卡片显示「已发布」标签（release 汇总联动刷新）：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  // 预期 6：默认「不涉及」上架目标下为五步页签（无「内测」步；步骤键取服务端装配）；
  // 本世界无官网仓库配置，发布仍一键走通（官网物料不再参与预检口径）
  assert.equal(await f.page.locator('[data-step="beta"]').count(), 0, '不涉及时不出现内测步');
  assert.equal(f.environment.http.requests.filter(r => /site|homepage/.test(r.path) && r.method === 'POST').length, 0, '发布不触发官网构建类请求');
});

/** 场景：发布检查失败不读取计划、不发布，重试重新检查后仍等待人工确认。单号 REQ-20261025-001（来源 build-publish-migration.mjs#checkFailureNeverReadsPlanOrStartsAndRetryChecksAgain）。 单号 BUG-20260928-012（来源 bug-20260928-012.test.mjs）。 */
test('SC-BUILD-PUBLISH-02 检查失败重试不提前发布', async function test_SC_BUILD_PUBLISH_02_检查失败重试不提前发布(t) {
  // 输入：precheck 一次 503「检查通道暂不可用」
  const f = await f_openPublish(t, { faults: [{ method: 'POST', path: /\/api\/build-publish\/run\/[^/]+\/precheck$/, status: 503, body: { error: '检查通道暂不可用' }, once: true }] });
  // 输入：点击发布
  await f.page.locator('[data-rel-publish]').click();
  // 预期 1：失败文案可见，零计划与发布请求
  await expect(f.page.locator('#bldPublishWrap'), "失败文案可见，零计划与发布请求：f.page.locator('#bldPublishWrap')").toContainText('检查通道暂不可用');
  assert.equal(f.environment.http.requests.filter(r => r.path.endsWith('/plan') || r.path.endsWith('/start')).length, 0, '失败检查不能取得计划或发布');
  // 输入：关闭错误后再次打开发布
  await f.page.locator('#bldRelBack').click();
  await f.page.locator('[data-rel-publish]').click();
  // 预期 2：重试重新检查并进入待确认，仍零发布
  await expect(f.page.locator('#bldRelGo'), "重试重新检查并进入待确认，仍零发布：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  assert.equal(f.environment.http.requests.filter(r => r.path.endsWith('/precheck')).length, 2, '重试应重新检查');
  assert.equal(f.environment.http.requests.filter(r => r.path.endsWith('/start')).length, 0, '重试仍需明确确认');
});

/** 场景：检查在途禁用关闭与确认按钮、防重复创建，放行后进入待确认。单号 REQ-20261025-001（来源 build-publish-migration.mjs#busyCheckCannotCloseOrCreateDuplicateFlow）。 单号 BUG-20260928-002（来源 bug-20260928-002.test.mjs）。 单号 BUG-20261216-003（检查在途断言适配 BUG-20261215-009 后的 DOM 契约：过渡态不渲染 #bldRelGo，主按钮终态才出现）。 */
test('SC-BUILD-PUBLISH-03 检查在途防重与关闭保护', async function test_SC_BUILD_PUBLISH_03_检查在途防重与关闭保护(t) {
  // 输入：from-build 的响应被闸门挂起
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const f = await f_openPublish(t, { faults: [{ method: 'POST', path: '/api/build-publish/from-build', phase: 'response', wait: gate, once: true }] });
  t.after(release);
  // 输入：点击发布（检查在途）
  await f.page.locator('[data-rel-publish]').click();
  // 预期 1：检查在途取消禁用、占位按钮禁用、主按钮不渲染（BUG-20261216-003：检查终态才出现 #bldRelGo），请求只创建一次
  await expect(f.page.locator('#bldRelCancel'), "检查在途取消按钮禁用：f.page.locator('#bldRelCancel')").toBeDisabled();
  const placeholder = f.page.locator('#bldPublishWrap footer.modal-foot button.primary');
  await expect(placeholder, "检查在途占位主按钮为检查中文案（过渡态已呈现）：f.page.locator('#bldPublishWrap footer.modal-foot button.primary')").toHaveText('发布检查中…');
  await expect(placeholder, "检查在途占位主按钮禁用：f.page.locator('#bldPublishWrap footer.modal-foot button.primary')").toBeDisabled();
  await expect(f.page.locator('#bldRelGo'), "检查在途不渲染主按钮 #bldRelGo（BUG-20261215-009：检查终态才出现）：f.page.locator('#bldRelGo')").toHaveCount(0);
  await expect(f.page.locator('[data-rel-publish]'), "检查在途发布主按钮显示发布中：f.page.locator('[data-rel-publish]')").toHaveText('发布中…');
  await expect.poll(() => f.requests('POST', '/api/build-publish/from-build').length, { message: "检查在途请求只创建一次：() => f.requests('POST', '/api/build-publish/from-build').length" }).toBe(1);
  // 输入：放行检查响应
  release();
  // 预期 2：进入待确认，检查不重复创建
  await expect(f.page.locator('#bldRelGo'), "进入待确认，检查不重复创建：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  assert.equal(f.requests('POST', '/api/build-publish/from-build').length, 1, '检查完成不重复创建');
});

/** 场景：草稿与已发布版本的发布入口只读，不创建发布运行。单号 REQ-20261025-001（来源 build-publish-migration.mjs#unmergedAndPublishedVersionsNeverCreatePublishRun）。 单号 BUG-20260928-005（来源 bug-20260928-005.test.mjs）。 单号 REQ-20260929-002（来源 build-publish-20260929-002.test.mjs）。 单号 BUG-20260929-001（来源 bug-20260929-001.test.mjs）。 单号 BUG-20260928-015（来源 bug-20260928-015.test.mjs）。 */
test('SC-BUILD-PUBLISH-04 草稿和已发布版本禁止重复发布', async function test_SC_BUILD_PUBLISH_04_草稿和已发布版本禁止重复发布(t) {
  // 输入：先草稿版本，再已发布版本，分别进入各自发布步骤
  for (const input of [{ status: 'draft', items: [{ itemId: 'REQ-20261008-001', commits: ['02'.repeat(20)] }] }, { release: { confirmedAt: '2026-10-08T04:00:00.000Z', confirmedRunId: 'BPUB-00000000-0000-4000-8000-000000000001' } }]) {
    const f = await f_openPublish(t, { version: input });
    // 预期：发布按钮禁用，零发布运行创建
    await expect(f.page.locator('[data-rel-publish]'), "发布按钮禁用，零发布运行创建：f.page.locator('[data-rel-publish]')").toBeDisabled();
    assert.equal(f.requests('POST', '/api/build-publish/from-build').length, 0, '只读版本不能创建发布运行');
  }
});

/** 场景：发布预检口径——必选项（发布文档审核）未达成时检查失败逐项列出缺口且不进入发布；
 * 重试检查仍等待人工确认。单号 BUG-20260928-011（来源 bug-20260928-011.test.mjs）。 */
test('SC-BUILD-PUBLISH-05 预检口径必选项缺口', async function test_SC_BUILD_PUBLISH_05_预检口径必选项缺口(t) {
  // 输入：已合并版本但无任何审核记录（九份文档均未通过审核）
  const f = await f_openPublish(t, { version: { review: undefined } });
  // 输入：点击发布（检查执行）
  await f.page.locator('[data-rel-publish]').click();
  // 预期 1：检查未通过——缺口逐项列出（未审核文件名可见），不读取计划、零发布
  await expect(f.page.locator('#bldPublishWrap'), "检查未通过——缺口逐项列出（未审核文件名可见），不读取计划、零发布：f.page.locator('#bldPublishWrap')").toContainText('README.md', { timeout: 15_000 });
  assert.equal(f.environment.http.requests.filter(r => r.path.endsWith('/plan') || r.path.endsWith('/start')).length, 0, '预检未过不读取计划或发布');
  // 输入：关闭后重试检查（缺口仍在，依旧不发布）
  await f.page.locator('#bldRelBack').click();
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldPublishWrap'), "检查未通过——缺口逐项列出（未审核文件名可见），不读取计划、零发布：f.page.locator('#bldPublishWrap')").toContainText('README.md', { timeout: 15_000 });
  assert.equal(f.environment.http.requests.filter(r => r.path.endsWith('/start')).length, 0, '重试检查仍不发布');
});

/** 场景：发布全程零 git 工作区变更——确认发布后账本无 checkout / switch / pull 等工作区变更调用，
 * 当前分支保持在 dev（不切 main）；REQ-20261201-010 起发布改为推送 main、dev 各一次且不强制。
 * 单号 BUG-20260928-014（来源 bug-20260928-014.test.mjs 发布不切 main 段）。 单号 REQ-20261201-010。 */
test('SC-BUILD-PUBLISH-06 发布零 git 工作区操作', async function test_SC_BUILD_PUBLISH_06_发布零_git_工作区操作(t) {
  const f = await f_openPublish(t);
  assert.equal(f.environment.git.i_run(['branch', '--show-current']).stdout.trim(), 'dev', '发布前应在 dev');
  const callsBefore = liteChildProcess.t_calls().length;
  // 输入：检查通过后人工确认发布
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo'), "SC-BUILD-PUBLISH-06 发布零 git 工作区操作：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await expect(f.page.locator('[data-rel-publish]'), "SC-BUILD-PUBLISH-06 发布零 git 工作区操作：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  // 预期 1：账本无工作区变更类 git 调用（发布不切分支、不 pull / reset / revert / merge）
  const gitArgs = liteChildProcess.t_calls().slice(callsBefore).filter(r => r.command === 'git').map(r => r.args);
  const writes = gitArgs.filter(a => ['checkout', 'switch', 'pull', 'reset', 'revert', 'merge'].includes(a[0] === '--no-optional-locks' ? a[1] : a[0]));
  assert.equal(writes.length, 0, `发布全程不得变更工作区（实际：${JSON.stringify(writes)}）`);
  // 预期 1b（REQ-20261201-010）：首次正常发布时，main 和 dev 各执行一次普通推送，禁用强制推送
  assert.deepEqual(f.remote.pushes.map(p => p.branch), ['main', 'dev'], '发布应推送 main、dev 各一次');
  assert.equal(f.remote.pushes.some(p => p.forced || !p.ok), false, '推送不得强制，且都应成功');
  // 预期 2：工作区当前分支仍为 dev
  const cur = f.environment.git.i_run(['branch', '--show-current']).stdout.trim();
  assert.equal(cur, 'dev', `发布后工作区应仍在 dev（实际：${cur}）`);
});

/** 场景：发布冻结链主分支按 resolveMainBranch 解析——main 主干项目冻结 mainBranch=main。
 * 单号 BUG-20260929-003（来源 bug-20260929-003.test.mjs P1/P2 主干解析段）。 单号 REQ-20261201-010。 */
test('SC-BUILD-PUBLISH-07 冻结链主分支解析', async function test_SC_BUILD_PUBLISH_07_冻结链主分支解析(t) {
  const f = await f_openPublish(t);
  // 输入：检查并确认发布（冻结链创建发布运行）
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldRelGo'), "SC-BUILD-PUBLISH-07 冻结链主分支解析：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await expect(f.page.locator('[data-rel-publish]'), "SC-BUILD-PUBLISH-07 冻结链主分支解析：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  // 预期：发布运行记录冻结 mainBranch=main（resolveMainBranch 读取账本分支集）
  const runDir = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
  const ids = f.environment.fs.listDir(runDir);
  assert.ok(ids.length >= 1, '发布确认应创建发布运行记录');
  const run = JSON.parse(f.environment.fs.readTextFile(`${runDir}/${ids[0]}/run.json`));
  assert.equal(run.frozen.mainBranch, 'main', `冻结主分支应为 main（实际：${run.frozen.mainBranch}）`);
  // 预期（REQ-20261201-010）：推送 main、dev 各一次且不强制后版本才置为已发布
  assert.deepEqual(f.remote.pushes.map(p => p.branch), ['main', 'dev'], '发布应推送 main、dev 各一次');
  assert.equal(f.remote.pushes.some(p => p.forced), false, '推送不得带强制参数');
});

/**
 * 场景：项目使用 main 或 master 作为唯一主干，用户从页面发布已合并版本。
 * 输入：【文件】审核通过的发布文档；【Git】主干与 dev 分支，冻结后主干前进；【界面】检查并确认发布。
 * 预期：发布成功，冻结原主干提交，工作区保持 dev；REQ-20261201-010 起首次正常发布时主干与 dev
 * 各执行一次普通推送、不强制推送。
 * 单号：BUG-20260928-014、BUG-20260929-003、REQ-20261031-004、REQ-20261201-010。
 */
for (const branch of ['main', 'master']) {
  // 场景：项目使用 main 或 master 作为唯一主干，用户从页面发布已合并版本（循环矩阵逐项）。单号：BUG-20260928-014、BUG-20260929-003、REQ-20261031-004。
test(`${branch} 主干前进后仍可以从页面发布`, async function test_build_publish__$_branch_主干前进后仍可以从页面发布(t) {
// 输入：以 main/master 主干各前进一次提交后从页面执行发布
  function git(args) {
    const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
    assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
    return result.stdout.trim();
  }
  let masterHead;
  let remote;
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  t.after(() => release());
  const f = await i_openBuild(t, { git: false, versions: [f_version], faults: [{ method: 'POST', path: '/api/build-publish/from-build', phase: 'response', wait: gate, once: true }], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
  }, setup() {
    // REQ-20261201-010：配上测试远端（内存 Git 无传输能力，见 scripts/tests/lib/publish-remote.mjs）
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    git(['init', '-b', branch]);
    git(['add', '--', ...f_names]);
    git(['commit', '-m', '发布文档及条目']);
    masterHead = git(['rev-parse', 'HEAD']);
    git(['switch', '-c', 'dev']);
    const saved = JSON.parse(liteFs.readFileSync(i_versionFile(i_VERSION.id), 'utf8'));
    saved.items[0].commits = [masterHead];
    saved.docs.commitHash = masterHead;
    liteFs.writeFileSync(i_versionFile(i_VERSION.id), JSON.stringify(saved));
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await f.page.locator('[data-rel-publish]').click();
  const runDir = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
  await expect.poll(() => { try { return f.environment.fs.listDir(runDir).length; } catch { return 0; } }, { message: "检查当前操作结果：() => { try { return f.environment.fs.listDir(runDir).length; } catch { return 0; } }" }).toBe(1);
  const [id] = f.environment.fs.listDir(runDir);
  const run = JSON.parse(f.environment.fs.readTextFile(`${runDir}/${id}/run.json`));
  assert.equal(run.frozen.mainBranch, branch, '运行冻结基线应含主干分支名');
  assert.equal(run.frozen.mainSha, masterHead, '运行冻结基线应含主干提交');
  git(['switch', branch]);
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/advance.txt`, '主干前进\n');
  git(['add', '--', 'advance.txt']);
  git(['commit', '-m', '主干前进']);
  git(['switch', 'dev']);
  release();
  await expect(f.page.locator('#bldRelGo'), "检查当前操作结果：f.page.locator('#bldRelGo')").toHaveText('确认发布');
  await f.page.locator('#bldRelGo').click();
  await expect(f.page.locator('[data-rel-publish]'), "检查当前操作结果：f.page.locator('[data-rel-publish]')").toHaveText('已发布');
  assert.equal(git(['branch', '--show-current']), 'dev', '发布完成应停在 dev 分支');
  assert.equal(git(['rev-parse', 'HEAD']), masterHead, '发布后 HEAD 应保持冻结的主干提交');
  // 预期（REQ-20261201-010）：主干与 dev 各一次普通推送，不强制
  assert.deepEqual(remote.pushes.map(p => p.branch), [branch, 'dev'], '发布应推送主干与 dev 各一次');
  assert.equal(remote.pushes.some(p => p.forced || !p.ok), false, '推送不得强制，且都应成功');
});
}

/**
 * 场景：项目既没有 main 也没有 master，用户尝试发布。
 * 输入：【文件】审核通过的发布文档；【Git】只有 dev 分支；【界面】点击发布。
 * 预期：页面显示主干不可解析的错误，版本保持未发布。
 * 单号：BUG-20260929-003、REQ-20261031-004。
 */
test('没有主干的项目在页面显示发布检查错误', async function test_没有主干的项目在页面显示发布检查错误(t) {
  // 输入：【文件】审核通过的发布文档；【Git】只有 dev 分支；【界面】点击发布。
  const f = await i_openBuild(t, { git: false, versions: [f_version], seed(fs) {
    for (const name of f_names) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
  }, setup() {
    for (const args of [['init', '-b', 'dev'], ['add', '--', ...f_names], ['commit', '-m', '发布文档']]) {
      const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
      assert.equal(result.status, 0, `内存 Git ${args.join(' ')} 应成功：${result.stderr}`);
    }
  } });
  await f.page.locator(`[data-ver-id="${i_VERSION.id}"]`).click();
  await f.page.locator('[data-step="release"]').click();
  await f.page.locator('[data-rel-publish]').click();
  await expect(f.page.locator('#bldPublishWrap'), "没有主干的项目在页面显示发布检查错误：f.page.locator('#bldPublishWrap')").toContainText('refs/heads/main');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))).release, undefined, '检查失败不能发布');
});
