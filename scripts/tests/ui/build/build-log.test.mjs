// 版本日志（发布页「分支日志」分区）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：真实 Git 提交历史分页与失败重试、搜索高亮/过滤/清除、
// 分支切换的重置与保留口径。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；
// 断言按「预期 1/2/…」逐条注释。
import { i_commitFixtureChange } from '../../lib/atb-git-proxy.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild } from '../../lib/lite-build-util.mjs';

async function f_openLog(t) {
  // 输入：65 条 alice/bob 交错提交，登记 dev 分支并切换
  const f = await i_openBuild(t, { git: false, versions: [], async setup(environment) {
    assert.equal(environment.git.i_run(['init', '-b', 'main']).status, 0, '日志夹具应建立实际空仓库');
    for (let n = 0; n < 65; n++) i_commitFixtureChange(environment, ['commit', '--only', '-m', n % 2 ? `feat: alice 提交 ${n}` : `chore: bob 提交 ${n}`, '--', '.gitignore']);
    await environment.git.i_run(['branch', 'dev']);
    await environment.git.i_run(['switch', 'dev']);
  } });
  await f.page.locator('[data-bld-tab="branches"]').click();
  await f.page.locator('[data-branch="dev"]').first().click();
  await expect(f.page.locator('#bldLogSize'), "检查当前操作结果：f.page.locator('#bldLogSize')").toBeEnabled();
  return f;
}

/** 场景：提交历史分页初页 50 条；下一页失败保留已读页并按目标页偏移重试。单号 REQ-20261025-001（来源 build-workflows-migration.mjs#logPagingFailureKeepsLoadedDataAndRetriesTarget）。 单号 REQ-20260913-001（来源 build-ui.test.mjs）。 */
test('SC-BUILD-LOG-01 分页失败保留与目标页重试', async function test_SC_BUILD_LOG_01_分页失败保留与目标页重试(t) {
  // 输入：打开分支日志
  const f = await f_openLog(t);
  // 预期 1：初页展示第 1–50 条
  await expect(f.page.locator('.bld-log-range'), "初页展示第 1–50 条：f.page.locator('.bld-log-range')").toContainText('1–50');
  // 输入：下一页请求注入一次 503
  await f.environment.http.injectFault({ method: 'GET', path: '/api/build/branch-log', status: 503, body: { error: '日志暂不可读' }, once: true });
  await f.page.locator('[data-pg="next"]').click();
  // 预期 2：失败文案可见且仍停在首 50 条（不丢已读数据）
  await expect(f.page.locator('#buildView'), "失败文案可见且仍停在首 50 条（不丢已读数据）：f.page.locator('#buildView')").toContainText('日志暂不可读');
  await expect(f.page.locator('.bld-log-range'), "失败文案可见且仍停在首 50 条（不丢已读数据）：f.page.locator('.bld-log-range')").toContainText('1–50');
  // 输入：点击重试
  await f.page.locator('#bldLogRetry').click();
  // 预期 3：重试展示第 51–65 条，且请求使用失败目标页的偏移 50
  await expect(f.page.locator('.bld-log-range'), "重试展示第 51–65 条，且请求使用失败目标页的偏移 50：f.page.locator('.bld-log-range')").toContainText('51–65');
  const latest = f.requests('GET', '/api/build/branch-log').at(-1);
  assert.equal(new URLSearchParams(latest.query).get('offset'), '50', '重试应使用失败目标页的偏移');
});

/** 场景：搜索高亮/过滤保留关键词，清除恢复完整历史，切模式不丢词。单号 REQ-20261025-001（来源 build-workflows-migration.mjs#searchModesPreserveQueryAndPagination）。 单号 REQ-20260913-001（来源 build-ui.test.mjs）。 */
test('SC-BUILD-LOG-02 搜索模式与清除', async function test_SC_BUILD_LOG_02_搜索模式与清除(t) {
  // 输入：搜索 alice 并切过滤模式
  const f = await f_openLog(t);
  await f.page.locator('#bldLogSearchInput').fill('alice');
  await f.page.locator('#bldLogSearchGo').click();
  await expect(f.page.locator('#bldLogSearchInput'), "SC-BUILD-LOG-02 搜索模式与清除：f.page.locator('#bldLogSearchInput')").toBeEnabled();
  await f.page.locator('[data-log-mode="filter"]').check();
  await expect(f.page.locator('#bldLogSearchInput'), "SC-BUILD-LOG-02 搜索模式与清除：f.page.locator('#bldLogSearchInput')").toBeEnabled();
  // 预期 1：切模式后输入框保留关键词，请求携带 q 与 filter 模式
  await expect(f.page.locator('#bldLogSearchInput'), "切模式后输入框保留关键词，请求携带 q 与 filter 模式：f.page.locator('#bldLogSearchInput')").toHaveValue('alice');
  const request = f.requests('GET', '/api/build/branch-log').at(-1);
  assert.equal(new URLSearchParams(request.query).get('q'), 'alice', '切换模式应保留搜索词');
  assert.equal(new URLSearchParams(request.query).get('mode'), 'filter', '应传递过滤模式');
  // 输入：点击清除
  await f.page.locator('[data-log-search-clear]').first().click();
  // 预期 2：关键词清空、恢复完整 65 条历史
  await expect(f.page.locator('#bldLogSearchInput'), "关键词清空、恢复完整 65 条历史：f.page.locator('#bldLogSearchInput')").toHaveValue('');
  await expect(f.page.locator('.bld-log-range'), "关键词清空、恢复完整 65 条历史：f.page.locator('.bld-log-range')").toContainText('共 65 条');
});

/** 场景：切换分支清空搜索并回首页，保留过滤模式。单号 REQ-20261025-001（来源 build-workflows-migration.mjs#branchChangeResetsSearchButPreservesMode）。 单号 REQ-20260913-001（来源 build-ui.test.mjs）。 */
test('SC-BUILD-LOG-03 切分支重置关键词与分页', async function test_SC_BUILD_LOG_03_切分支重置关键词与分页(t) {
  // 输入：搜索 alice 并切过滤模式，然后选择 main 分支
  const f = await f_openLog(t);
  await f.page.locator('#bldLogSearchInput').fill('alice');
  await f.page.locator('#bldLogSearchGo').click();
  await expect(f.page.locator('#bldLogSearchInput'), "SC-BUILD-LOG-03 切分支重置关键词与分页：f.page.locator('#bldLogSearchInput')").toBeEnabled();
  await f.page.locator('[data-log-mode="filter"]').check();
  await expect(f.page.locator('#bldLogSearchInput'), "SC-BUILD-LOG-03 切分支重置关键词与分页：f.page.locator('#bldLogSearchInput')").toBeEnabled();
  await f.page.locator('[data-branch="main"]').first().click();
  // 预期 1：新分支请求无旧关键词、回首页，过滤模式保留
  await expect(f.page.locator('#bldLogSearchInput'), "新分支请求无旧关键词、回首页，过滤模式保留：f.page.locator('#bldLogSearchInput')").toHaveValue('');
  await expect(f.page.locator('[data-log-mode="filter"]'), "新分支请求无旧关键词、回首页，过滤模式保留：f.page.locator('[data-log-mode=\"filter\"]')").toBeChecked();
  await expect.poll(() => new URLSearchParams(f.requests('GET', '/api/build/branch-log').at(-1).query).get('branch'), { message: "新分支请求无旧关键词、回首页，过滤模式保留：() => new URLSearchParams(f.requests('GET', '/api/build/branch-log').at(-1).query).get('branch')" }).toBe('main');
  const query = new URLSearchParams(f.requests('GET', '/api/build/branch-log').at(-1).query);
  // 预期 2：分支/偏移/关键词口径正确
  assert.equal(query.get('branch'), 'main', '应读取当前选择的main分支');
  assert.equal(query.get('offset'), '0', '切换分支应回到首页');
  assert.equal(query.get('q'), null, '不能携带旧分支搜索词');
});

/** 场景：分支浏览提交树以 vendored gitgraph 渲染拓扑图（分支名锚与图内文本），翻页后仍完整
 * 渲染不出现空白；单支口径由服务端 branchLog 数据承载（本页按所选分支读取）。单号 REQ-20260920-001（来源 req-20260920-001.test.mjs）。 单号 REQ-20260921-002（来源 req-20260921-002.test.mjs）。 单号 BUG-20260921-007（来源 bug-20260921-007.test.mjs）。 单号 BUG-20260920-002（来源 bug-20260920-002.test.mjs）。 单号 BUG-20260921-006（来源 bug-20260921-006.test.mjs）。 单号 BUG-20260921-008（来源 bug-20260921-008.test.mjs）。 单号 BUG-20260914-003（来源 bug-branch-main-missing-20260914-003.test.mjs）。 */
test('SC-BUILD-LOG-04 提交树拓扑渲染与翻页', async function test_SC_BUILD_LOG_04_提交树拓扑渲染与翻页(t) {
  // 输入：65 条含需求单号的提交（分两页），登记并切到 dev
  const f = await i_openBuild(t, { git: false, versions: [], async setup(environment) {
    assert.equal(environment.git.i_run(['init', '-b', 'main']).status, 0, '日志夹具应建立实际空仓库');
    for (let n = 0; n < 65; n++) i_commitFixtureChange(environment, ['commit', '--only', '-m', `feat: 步进提交 ${n} REQ-20261001-001`, '--', '.gitignore']);
    await environment.git.i_run(['branch', 'dev']);
    await environment.git.i_run(['switch', 'dev']);
  } });
  await f.page.locator('[data-bld-tab="branches"]').click();
  await f.page.locator('[data-branch="dev"]').first().click();
  await expect(f.page.locator('#bldLogSize'), "SC-BUILD-LOG-04 提交树拓扑渲染与翻页：f.page.locator('#bldLogSize')").toBeEnabled();
  // 预期 1：提交树以 gitgraph 真实渲染（vendor SVG 图形 + 提交文本），分支名锚可见；
  // Git 日志按新→旧分页，首页应包含最新的「步进提交 64」
  await expect(f.page.locator('#bldTreeBox svg').first(), "提交树以 gitgraph 真实渲染（vendor SVG 图形 + 提交文本），分支名锚可见；：f.page.locator('#bldTreeBox svg').first()").toBeVisible({ timeout: 15_000 });
  await expect(f.page.locator('#bldTreeBox'), "提交树以 gitgraph 真实渲染（vendor SVG 图形 + 提交文本），分支名锚可见；：f.page.locator('#bldTreeBox')").toContainText('步进提交 64');
  // 预期 2：翻到下一页（页边界）后树仍完整重渲染为新页内容（不出现第 2 页起空白/泳道丢失，
  // 也不残留上一页的最新提交）
  await f.page.locator('[data-pg="next"]').click();
  await expect(f.page.locator('.bld-log-range'), "翻到下一页（页边界）后树仍完整重渲染为新页内容（不出现第 2 页起空白/泳道丢失，：f.page.locator('.bld-log-range')").toContainText('51–65');
  await expect(f.page.locator('#bldTreeBox svg').first(), "翻到下一页（页边界）后树仍完整重渲染为新页内容（不出现第 2 页起空白/泳道丢失，：f.page.locator('#bldTreeBox svg').first()").toBeVisible({ timeout: 15_000 });
  await expect(f.page.locator('#bldTreeBox'), "翻到下一页（页边界）后树仍完整重渲染为新页内容（不出现第 2 页起空白/泳道丢失，：f.page.locator('#bldTreeBox')").toContainText('步进提交 0');
  await expect(f.page.locator('#bldTreeBox'), "翻到下一页（页边界）后树仍完整重渲染为新页内容（不出现第 2 页起空白/泳道丢失，：f.page.locator('#bldTreeBox')").not.toContainText('步进提交 64');
  // 预期 3：main 缺失提示在缺 main 分支时可见（本世界仅 dev/main 均在，不出现误报）
  await expect(f.page.locator('.bld-main-hint'), "main 缺失提示在缺 main 分支时可见（本世界仅 dev/main 均在，不出现误报）：f.page.locator('.bld-main-hint')").toHaveCount(0);
});

/** 场景：分支浏览同步口径——同步按钮为「⟳ 和远端同步」，main 行无推送入口（推送归发布流程），
 * 本地分组列出全部分支，远端空态有可读解释。单号 BUG-20260914-005（来源 bug-sync-btn-wording-20260914-005.test.mjs）。 单号 BUG-20260914-011（来源 bug-sync-fetch-push-20260914-011.test.mjs）。 单号 BUG-20260914-012（来源 bug-branch-main-no-push-20260914-012.test.mjs）。 单号 BUG-20260914-017（来源 bug-sync-main-release-note-20260914-017.test.mjs）。 单号 BUG-20260914-006（来源 bug-remote-empty-explain-20260914-006.test.mjs）。 */
test('SC-BUILD-LOG-05 分支同步按钮与推送口径', async function test_SC_BUILD_LOG_05_分支同步按钮与推送口径(t) {
  // 输入：dev（当前）+ main + feature 三分支，打开分支浏览
  const f = await i_openBuild(t, { git: false, versions: [], async setup(environment) {
    assert.equal(environment.git.i_run(['init', '-b', 'main']).status, 0, '日志夹具应建立实际空仓库');
    for (let n = 0; n < 3; n++) i_commitFixtureChange(environment, ['commit', '--only', '-m', `feat: 提交 ${n}`, '--', '.gitignore']);
    await environment.git.i_run(['branch', 'dev']);
    await environment.git.i_run(['branch', 'feature']);
    await environment.git.i_run(['switch', 'dev']);
  } });
  await f.page.locator('[data-bld-tab="branches"]').click();
  // 预期 1：同步按钮文案为「⟳ 和远端同步」
  await expect(f.page.locator('#bldFetchBtn'), "同步按钮文案为「⟳ 和远端同步」：f.page.locator('#bldFetchBtn')").toHaveText('⟳ 和远端同步');
  // 预期 2：本地分组列出 dev / main / feature；main 行无「推送」按钮（推送归发布模块受控动作），
  // 非当前非 main 的本地分支保留推送入口
  await expect(f.page.locator('[data-branch="dev"]'), "本地分组列出 dev / main / feature；main 行无「推送」按钮（推送归发布模块受控动作），：f.page.locator('[data-branch=\"dev\"]')").toBeVisible();
  await expect(f.page.locator('[data-branch="main"]'), "本地分组列出 dev / main / feature；main 行无「推送」按钮（推送归发布模块受控动作），：f.page.locator('[data-branch=\"main\"]')").toBeVisible();
  await expect(f.page.locator('[data-branch="feature"]'), "本地分组列出 dev / main / feature；main 行无「推送」按钮（推送归发布模块受控动作），：f.page.locator('[data-branch=\"feature\"]')").toBeVisible();
  assert.equal(await f.page.locator('[data-branch="main"] [data-push]').count(), 0, 'main 行不得渲染推送入口');
  assert.equal(await f.page.locator('[data-branch="feature"] [data-push]').count(), 1, '开发分支保留推送入口');
  // 预期 3：远端空态有解释文案（不与「本地未同步」混淆）
  await expect(f.page.locator('#buildView'), "远端空态有解释文案（不与「本地未同步」混淆）：f.page.locator('#buildView')").toContainText(/无远端分支|尚未与远端同步|从未推送/);
});
