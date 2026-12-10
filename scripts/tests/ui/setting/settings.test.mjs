// 设置页（Status Board「设置」模块）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：批量任务设置的保存/刷新/失败重试/项目切换竞态、上架目标
// 与官网仓库配置的保存/读取故障恢复、布局检测只读、Git 工作流 dev 切换与重复读取。用例注释
// 格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import { i_commitFixtureChange } from '../../lib/atb-git-proxy.mjs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openSettings } from '../../lib/setting_util.mjs';
import { i_PROJECT_ROOT, i_BOARD_ROOT, i_SCRATCH_ROOT, i_REGISTRY_FILE, i_CONFIG_FILE, i_INITIAL_CONFIG, i_seedHomepageData, i_item, i_boardData } from '../../lib/lite-board.mjs';

// 第二项目播种（lite 多项目口径，原 Git worktree 承接退役）：标准目录骨架 + registry 双注册
const f_SECOND_ROOT = path.join(i_SCRATCH_ROOT, 'second');
function f_seedSecondProject(fs) {
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${f_SECOND_ROOT}/agent-team-board/${dir}`, { recursive: true });
  fs.writeFileSync(`${f_SECOND_ROOT}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
  fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, f_SECOND_ROOT] }));
}

/** 场景：批量任务设置初态关闭，保存一次持久化；刷新恢复且不重复保存、零 Git 留痕。设置分区
 * 精简到位（无运行参数/运行环境残留、无「项目设置」大标题）、说明为单句口径，独立配置字段
 * （分支覆盖率开关 / 皮下 TDD / MEIT）在页面保存时原样保留。单号 REQ-20261025-001（来源 settings-api.mjs#taskSettingsRoundtrip、settings-flow.mjs#taskSettingsRoundtrip）。 单号 REQ-20260909-001（来源 task-settings-simplify-20260909-001.test.mjs）。 单号 BUG-20260909-002（来源 settings-simplify-20260909-002.test.mjs）。 单号 BUG-20260909-011（来源 settings-runparams-removed-20260909-011.test.mjs）。 单号 BUG-20260908-008（来源 settings-title-removed.test.mjs）。 单号 BUG-20260909-016（来源 settings-copy-simplify-20260909-016.test.mjs）。 单号 REQ-20260909-010（来源 refine-auto-plan-20260909-010.test.mjs）。 单号 REQ-20261007-001（来源 task-settings-quality-devtesting-req-20261007-001.test.mjs）。 */
test('SC-SETTING-01 批量任务设置保存与刷新', async function test_SC_SETTING_01_批量任务设置保存与刷新(t) {
  // 输入：空看板（settings.json 预置独立配置字段），进入设置页
  const f = await i_openSettings(t, { seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
      version: 1, refine: { autoPlanAfterDone: false },
      quality: { enforceChangedBranch100: true },
      developmentTesting: { subcutaneousTdd: { enabled: true }, meit: { enabled: false } },
    }));
  } });
  // 预期 1：自动转计划初态关闭，当前零提交账本
  await expect(f.page.locator('#tsAutoPlan'), "自动转计划初态关闭，当前零提交账本：f.page.locator('#tsAutoPlan')").not.toBeChecked();
  const commits = f.environment.git.i_log();
  // 预期 1b：面板无卡片级导语，开关说明为唯一短句（REQ-20261031-001 起分区说明由面板头承担）
  await expect(f.page.locator('.task-settings .ts-block:has(#tsAutoPlan) > p'), '自动计划开关的说明应保持原文').toHaveText('开启后完善完成即自动移入计划；默认关闭＝人工移入计划。');
  // 预期 1c：无「运行参数 / 运行环境」残留分区，无「项目设置」视图级大标题
  await expect(f.page.locator('#settingsView'), "无「运行参数 / 运行环境」残留分区，无「项目设置」视图级大标题：f.page.locator('#settingsView')").not.toContainText('运行参数');
  await expect(f.page.locator('#settingsView'), "无「运行参数 / 运行环境」残留分区，无「项目设置」视图级大标题：f.page.locator('#settingsView')").not.toContainText('运行环境');
  await expect(f.page.locator('#settingsView'), "无「运行参数 / 运行环境」残留分区，无「项目设置」视图级大标题：f.page.locator('#settingsView')").not.toContainText('项目设置');
  // 输入：勾选开关（不点保存）
  await f.page.locator('#tsAutoPlan').check();
  // 预期 2：编辑态提示「有未保存的更改」且不提前写入
  await expect(f.page.locator('#tsStatus'), "编辑态提示「有未保存的更改」且不提前写入：f.page.locator('#tsStatus')").toHaveText('有未保存的更改');
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 0, '编辑开关不应提前写入');
  // 输入：点击保存
  await f.page.locator('#tsSave').click();
  // 预期 3：保存成功且真实落盘，独立配置字段（quality / developmentTesting）原样保留
  await expect(f.page.locator('#tsStatus'), "保存成功且真实落盘，独立配置字段（quality / developmentTesting）原样保留：f.page.locator('#tsStatus')").toContainText('已保存');
  const saved = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/tasks/settings.json`));
  assert.equal(saved.refine.autoPlanAfterDone, true, '真实服务器应持久化开关');
  assert.equal(saved.quality.enforceChangedBranch100, true, '页面保存不得丢弃 quality 独立开关');
  assert.equal(saved.developmentTesting.subcutaneousTdd.enabled, true, '页面保存不得丢弃皮下 TDD 开关');
  // 输入：连续两次整页刷新
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    // 预期 4：刷新后开关保持勾选
    await expect(f.page.locator('#tsAutoPlan'), "刷新后开关保持勾选：f.page.locator('#tsAutoPlan')").toBeChecked();
  }
  // 预期 5：刷新重读不重复保存，且全程零 Git 提交
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 1, '保存后两次重读不增加写请求');
  assert.deepEqual(f.environment.git.i_log(), commits, '运行设置不应产生 Git 留痕');
});

/** 场景：任务设置保存失败保留勾选与按钮态，重试真实成功（失败与重试各一次请求）。单号 REQ-20261025-001（来源 app-controls-completion.mjs#settingsFailureRetainsDraftAndRestoresBusy）。 单号 REQ-20260909-001（来源 task-settings-simplify-20260909-001.test.mjs）。 */
test('SC-SETTING-02 设置保存失败保留选择与重试', async function test_SC_SETTING_02_设置保存失败保留选择与重试(t) {
  // 输入：空看板；保存 POST 一次 503「设置写入失败」
  const f = await i_openSettings(t);
  await expect(f.page.locator('#tsAutoPlan'), "SC-SETTING-02 设置保存失败保留选择与重试：f.page.locator('#tsAutoPlan')").toBeEnabled();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/tasks/settings', status: 503, body: { error: '设置写入失败' }, once: true });
  // 输入：勾选后保存
  await f.page.locator('#tsAutoPlan').check();
  await f.page.locator('#tsSave').click();
  // 预期 1：失败文案可见，勾选保留、按钮恢复
  await expect(f.page.locator('#tsStatus'), "失败文案可见，勾选保留、按钮恢复：f.page.locator('#tsStatus')").toContainText('设置写入失败');
  await expect(f.page.locator('#tsAutoPlan'), "失败文案可见，勾选保留、按钮恢复：f.page.locator('#tsAutoPlan')").toBeChecked();
  await expect(f.page.locator('#tsSave'), "失败文案可见，勾选保留、按钮恢复：f.page.locator('#tsSave')").toBeEnabled();
  // 输入：再次保存
  await f.page.locator('#tsSave').click();
  // 预期 2：重试保存成功，失败与重试各一次请求
  await expect(f.page.locator('#tsStatus'), "重试保存成功，失败与重试各一次请求：f.page.locator('#tsStatus')").toContainText('已保存');
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 2, '失败与重试各一次');
});

/** 场景：任务设置读取失败显示明确错误，重试恢复默认表单且零保存请求；派发配置读取失败只
 * 降级所在分区，页面其余分区（Git 工作流 / 数据布局迁移）照常呈现。单号 REQ-20261025-001（来源 settings-factory-completion.mjs#renderSettingsViewFlowAndPresentationBranches）。 单号 REQ-20260909-001（来源 task-settings-simplify-20260909-001.test.mjs）。 单号 BUG-20260920-001（来源 bug-20260920-001.test.mjs）。 */
test('SC-SETTING-03 任务设置读取失败重试', async function test_SC_SETTING_03_任务设置读取失败重试(t) {
  // 输入：GET tasks/settings 一次 503「任务设置不可读」
  const f = await i_openSettings(t, { faults: [{ method: 'GET', path: '/api/tasks/settings', status: 503, body: { error: '任务设置不可读' } }] });
  // 预期 1：错误区原样展示
  await expect(f.page.locator('.task-settings'), "错误区原样展示：f.page.locator('.task-settings')").toContainText('任务设置不可读');
  // 输入：清除故障后点击重试
  f.clearFaults();
  await f.page.locator('#tsRetry').click();
  // 预期 2：默认表单恢复（关闭态可用），零保存请求
  await expect(f.page.locator('#tsAutoPlan'), "默认表单恢复（关闭态可用），零保存请求：f.page.locator('#tsAutoPlan')").toBeEnabled();
  await expect(f.page.locator('#tsAutoPlan'), "默认表单恢复（关闭态可用），零保存请求：f.page.locator('#tsAutoPlan')").not.toBeChecked();
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 0, '读取重试不应保存');
  // 输入：重新打开设置页并注入派发配置读取故障（旧布局项目同型：/api/dispatch/settings 必失败）
  const f2 = await i_openSettings(t, { faults: [{ method: 'GET', path: '/api/dispatch/settings', status: 400, body: { error: '未找到 agent-team-board，请先初始化' } }] });
  // 预期 4：失败只落在派发分区内的错误条（带重试），不吞掉其他分区
  await expect(f2.page.locator('#csRetry'), "失败只落在派发分区内的错误条（带重试），不吞掉其他分区：f2.page.locator('#csRetry')").toBeVisible();
  const failedReads = f2.requests('GET', '/api/dispatch/settings').length;
  f2.clearFaults(); await f2.page.locator('#csRetry').click();
  await expect(f2.page.locator('#csRetry'), "失败只落在派发分区内的错误条（带重试），不吞掉其他分区：f2.page.locator('#csRetry')").toHaveCount(0);
  // 预期 3：整页不失败——左栏切换到 Git 工作流与数据布局面板照常呈现，迁移入口仍在（REQ-20261031-001 起分区标题由左栏分类承担）
  const nav = f2.page.getByRole('navigation', { name: '设置分区', exact: true });
  await nav.getByRole('button', { name: 'Git 工作流', exact: true }).click();
  await expect(f2.page.locator('.git-workflow'), "整页不失败——Git 工作流与数据布局迁移面板照常呈现，迁移入口仍在：f2.page.locator('.git-workflow')").toContainText('dev 分支');
  await expect(f2.page.locator('#gwInit'), "整页不失败——Git 工作流与数据布局迁移面板照常呈现，迁移入口仍在：f2.page.locator('#gwInit')").toBeVisible();
  await nav.getByRole('button', { name: '数据布局', exact: true }).click();
  await expect(f2.page.locator('#lmMigrate'), "整页不失败——Git 工作流与数据布局迁移面板照常呈现，迁移入口仍在：f2.page.locator('#lmMigrate')").toBeVisible();
  assert.equal(f2.requests('GET', '/api/dispatch/settings').length, failedReads + 1, '显式重试应只补读一次派发设置');
  await f2.page.locator('[data-view="commands"]').first().click(); await f2.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(f2.page.locator('#tsSave'), "失败只落在派发分区内的错误条（带重试），不吞掉其他分区：f2.page.locator('#tsSave')").toBeEnabled();
  assert.equal(f2.requests('GET', '/api/dispatch/settings').length, failedReads + 1, '已缓存的派发设置不能在重开设置时重复获取');
});

/** 场景：上架目标只更新当前项目键（其他项目保留），保存一次、刷新维持。单号 REQ-20261025-001（来源 settings-completion.mjs#targetSaveSingleFlightAndReleaseContextPreserved）。 */
test('SC-SETTING-04 上架目标保存与项目隔离', async function test_SC_SETTING_04_上架目标保存与项目隔离(t) {
  // 输入：官网配置种子（project=none、other=app-store）
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '上架目标' });
  // 预期 1：当前项目初态 none
  await expect(f.page.locator('input[name="releaseTarget"][value="none"]'), "当前项目初态 none：f.page.locator('input[name=\"releaseTarget\"][value=\"none\"]')").toBeChecked();
  await expect(f.page.locator('#rtSave'), "当前项目初态 none：f.page.locator('#rtSave')").toBeEnabled();
  // 输入：选 App Store 并保存
  await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
  await f.page.locator('#rtSave').click();
  await expect(f.page.locator('.release-target [role="status"]'), "当前项目初态 none：f.page.locator('.release-target [role=\"status\"]')").toContainText('已保存');
  // 预期 2：配置文件只改当前项目键，other 保持 app-store
  const saved = JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE));
  assert.deepEqual(saved.releaseTargets, { ...i_INITIAL_CONFIG.releaseTargets, project: 'app-store' }, '仅更新当前项目的目标');
  // 输入：连续两次刷新
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    // 预期 3：刷新维持 App Store
    await expect(f.page.locator('input[name="releaseTarget"][value="app-store"]'), "刷新维持 App Store：f.page.locator('input[name=\"releaseTarget\"][value=\"app-store\"]')").toBeChecked();
  }
  // 预期 4：目标只保存一次
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 1, '目标只保存一次');
});

/** 场景：上架目标读取失败展示错误并提供重试，重试恢复默认 none 且零写入。单号 REQ-20261025-001（来源 settings-factory-completion.mjs#homepageAndReleaseLoadBranches）。 */
test('SC-SETTING-05 上架目标读取失败恢复', async function test_SC_SETTING_05_上架目标读取失败恢复(t) {
  // 输入：目标 GET 一次 503「目标不可读」
  const f = await i_openSettings(t, { faults: [{ method: 'GET', path: '/api/build-publish/config', status: 503, body: { error: '目标不可读' } }], panel: '上架目标' });
  await expect(f.page.locator('.release-target'), "SC-SETTING-05 上架目标读取失败恢复：f.page.locator('.release-target')").toContainText('目标不可读');
  // 输入：清除故障后重新读取
  f.clearFaults();
  await f.page.locator('#rtRetry').click();
  // 预期：默认 none 恢复且不写配置
  await expect(f.page.locator('#rtSave'), "默认 none 恢复且不写配置：f.page.locator('#rtSave')").toBeEnabled();
  await expect(f.page.locator('input[name="releaseTarget"][value="none"]'), "默认 none 恢复且不写配置：f.page.locator('input[name=\"releaseTarget\"][value=\"none\"]')").toBeChecked();
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '重新读取不写配置');
});

/** 场景：官网保存失败保留原始输入与配置文件，重试采用服务端归一值。单号 REQ-20261025-001（来源 settings-completion.mjs#homepageSaveFailureKeepsInputAndRetryConverges）。 */
test('SC-SETTING-06 官网保存失败保留草稿重试', async function test_SC_SETTING_06_官网保存失败保留草稿重试(t) {
  // 输入：官网配置与有效替换仓库；保存 POST 一次 400「目录不可用」
  const f = await i_openSettings(t, { seed: i_seedHomepageData, panel: '官网配置' });
  await expect(f.page.locator('#homepageSave'), "SC-SETTING-06 官网保存失败保留草稿重试：f.page.locator('#homepageSave')").toBeEnabled();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build-publish/config', status: 400, body: { error: '目录不可用' }, once: true });
  // 输入：输入带前后空白的目录与产品 id 后保存
  await f.page.locator('#homepageRoot').fill(' /mock/homepage-after ');
  await f.page.locator('#homepageProductId').fill(' product ');
  await f.page.locator('#homepageSave').click();
  // 预期 1：失败文案可见，输入原样保留，配置文件未被改动
  await expect(f.page.locator('#homepageStatus'), "失败文案可见，输入原样保留，配置文件未被改动：f.page.locator('#homepageStatus')").toContainText('目录不可用');
  await expect(f.page.locator('#homepageRoot'), "失败文案可见，输入原样保留，配置文件未被改动：f.page.locator('#homepageRoot')").toHaveValue(' /mock/homepage-after ');
  await expect(f.page.locator('#homepageProductId'), "失败文案可见，输入原样保留，配置文件未被改动：f.page.locator('#homepageProductId')").toHaveValue(' product ');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE)), i_INITIAL_CONFIG, '保存失败不能修改配置');
  // 输入：再次保存
  await f.page.locator('#homepageSave').click();
  // 预期 2：重试成功，表单与服务端归一值一致
  await expect(f.page.locator('#homepageStatus'), "重试成功，表单与服务端归一值一致：f.page.locator('#homepageStatus')").toContainText('已保存');
  await expect(f.page.locator('#homepageRoot'), "重试成功，表单与服务端归一值一致：f.page.locator('#homepageRoot')").toHaveValue('/mock/homepage-after');
  await expect(f.page.locator('#homepageProductId'), "重试成功，表单与服务端归一值一致：f.page.locator('#homepageProductId')").toHaveValue('product');
  // 预期 3：失败后只重试一次
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 2, '失败后只重试一次');
});

/** 场景：官网配置读取失败禁止保存，重读后显示真实值且零写请求。单号 REQ-20261025-001（来源 settings-factory-completion.mjs#homepageAndReleaseLoadBranches）。 */
test('SC-SETTING-07 官网读取失败重试', async function test_SC_SETTING_07_官网读取失败重试(t) {
  // 输入：已有官网配置；GET 一次 503「官网暂不可读」
  const f = await i_openSettings(t, { seed: i_seedHomepageData, faults: [{ method: 'GET', path: '/api/build-publish/config', status: 503, body: { error: '官网暂不可读' }, once: true }], panel: '官网配置' });
  // 预期 1：错误可见且保存禁用
  await expect(f.page.locator('#homepageStatus'), "错误可见且保存禁用：f.page.locator('#homepageStatus')").toContainText('官网暂不可读');
  await expect(f.page.locator('#homepageSave'), "错误可见且保存禁用：f.page.locator('#homepageSave')").toBeDisabled();
  // 输入：点击重新读取
  await f.page.locator('#homepageRetry').click();
  // 预期 2：真实种子值回显、保存恢复，零写请求
  await expect(f.page.locator('#homepageRoot'), "真实种子值回显、保存恢复，零写请求：f.page.locator('#homepageRoot')").toHaveValue(i_INITIAL_CONFIG.homepageRepoRoot);
  await expect(f.page.locator('#homepageSave'), "真实种子值回显、保存恢复，零写请求：f.page.locator('#homepageSave')").toBeEnabled();
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '读取失败恢复不应保存');
});

/** 场景：新布局检测显示「已是新布局」且迁移入口只读，不执行迁移或 Git 提交。单号 REQ-20261025-001（来源 settings-flow.mjs#layoutDetect、settings-api.mjs#layoutStateProbe）。 单号 REQ-20260916-007（来源 layout-migration-20260916-007.test.mjs）。 */
test('SC-SETTING-08 新布局检测只读', async function test_SC_SETTING_08_新布局检测只读(t) {
  // 输入：标准新布局空看板，打开设置
  const f = await i_openSettings(t);
  // 预期 1：迁移按钮禁用、状态明示已是新布局
  await expect(f.page.locator('#lmMigrate'), "迁移按钮禁用、状态明示已是新布局：f.page.locator('#lmMigrate')").toBeDisabled();
  await expect(f.page.locator('#settingsView'), "迁移按钮禁用、状态明示已是新布局：f.page.locator('#settingsView')").toContainText('已是新布局');
  // 预期 2：零迁移请求、零 Git 提交
  assert.equal(f.requests('POST', '/api/layout/migrate').length, 0, '新布局不应自动迁移');
  assert.equal(f.environment.git.i_log().length, 0, '布局探测不产生提交');
});

/** 场景：设置页初始化 dev 工作流并刷新读取，重复读取不再次切换；Git 工作流分区描述覆盖
 * 双分支职责与本地自动提交三点，状态行分支名与 dev 状态词为独立文本节点。单号 REQ-20261025-001（来源 settings-flow.mjs#gitBranchFlow、git-workflow.mjs#initDevWorkflowLifecycle）。 单号 REQ-20260920-002（来源 req-20260920-002.test.mjs）。 单号 REQ-20260912-001（来源 git-workflow-desc-20260912-001.test.mjs）。 单号 BUG-20260912-001（来源 bug-git-status-i18n-20260912-001.test.mjs）。 */
test('SC-SETTING-09 切换dev与重复读取', async function test_SC_SETTING_09_切换dev与重复读取(t) {
  // 输入：Git main 初始提交并建立 dev 分支（lite 分支账本缺省停在 dev，显式切回 main
  // 才满足「初始不在 dev」的用例前提）
  const f = await i_openSettings(t, { async setup(env) {
    i_commitFixtureChange(env, ['commit', '--only', '-m', 'chore: 初始化分支', '--', '.gitignore']);
    await env.git.i_run(['branch', 'dev']);
    await env.git.i_run(['switch', 'main']);
  }, panel: 'Git 工作流' });
  // 预期 1：初始化入口可用（REQ-20261031-001 起分区描述文案由文档承载，面板只保留状态与操作）
  await expect(f.page.locator('#gwInit'), "初始化入口可用：f.page.locator('#gwInit')").toBeEnabled();
  await expect(f.page.locator('#gwInit'), "初始化入口可用：f.page.locator('#gwInit')").toBeEnabled();
  // 输入：点击初始化并在确认框切换
  await f.page.locator('#gwInit').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '切换至 dev', exact: true }).click();
  await expect(f.page.locator('#gwInit'), "初始化入口可用：f.page.locator('#gwInit')").toHaveText('已在 dev 分支');
  // 输入：连续两次刷新
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    // 预期 3：刷新后按钮禁用并明示已在 dev
    await expect(f.page.locator('#gwInit'), "刷新后按钮禁用并明示已在 dev：f.page.locator('#gwInit')").toBeDisabled();
    await expect(f.page.locator('#gwInit'), "刷新后按钮禁用并明示已在 dev：f.page.locator('#gwInit')").toHaveText('已在 dev 分支');
  }
  // 预期 4：服务端真实 Git 查询确认 dev；写请求仅切换时一次
  assert.equal(f.requests('GET', '/api/git/branch-state').at(-1).serverResponse.json.branch, 'dev', '真实服务端Git查询应确认dev分支');
  assert.equal(f.requests('POST', '/api/git/init-dev').length, 1, '切换并刷新两次只发一次写请求');
  // 预期 5：状态行分支名与 dev 状态词分别包在独立 span（独立文本节点，动态词典可翻译）
  const statusLine = f.page.locator('.git-workflow .ts-block p');
  await expect(statusLine, "状态行分支名与 dev 状态词分别包在独立 span（独立文本节点，动态词典可翻译）：statusLine").toHaveText('当前分支：dev · dev 分支：已存在');
  assert.equal(await statusLine.locator('span').count(), 2, '分支名与 dev 状态词应为独立 span 文本节点');
});

/** 场景：旧项目保存响应迟到不能覆盖新项目设置（busy 不跨项目释放）。单号 REQ-20261025-001（来源 settings-completion.mjs#saveAfterProjectSwitchReleasesItsBusyWithoutReplacingNewDraft）。 */
test('SC-SETTING-10 旧保存不覆盖新项目设置', async function test_SC_SETTING_10_旧保存不覆盖新项目设置(t) {
  // 输入：两个独立内存项目（第二项目为卷内 scratch 根独立播种、registry 双注册；原 Git
  // worktree 承接口径随 lite 化退役），默认自动计划均关闭
  const f = await i_openSettings(t, { seed: f_seedSecondProject }), gate = Promise.withResolvers();
  await expect(f.page.locator('#tsAutoPlan'), "SC-SETTING-10 旧保存不覆盖新项目设置：f.page.locator('#tsAutoPlan')").not.toBeChecked();
  // 输入：主项目保存的响应被闸门挂起，挂起期间切到第二项目
  await f.environment.http.injectFault({ method: 'POST', path: '/api/tasks/settings', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('#tsAutoPlan').check();
    await f.page.locator('#tsSave').click();
    await expect.poll(() => f.requests('POST', '/api/tasks/settings').length, { message: "SC-SETTING-10 旧保存不覆盖新项目设置：() => f.requests('POST', '/api/tasks/settings').length" }).toBe(1);
    await f.page.locator('#projectSel').selectOption(f_SECOND_ROOT);
    // 预期 1：第二项目表单恢复可操作且默认关闭
    await expect(f.page.locator('#tsAutoPlan'), "第二项目表单恢复可操作且默认关闭：f.page.locator('#tsAutoPlan')").toBeEnabled();
    await expect(f.page.locator('#tsAutoPlan'), "第二项目表单恢复可操作且默认关闭：f.page.locator('#tsAutoPlan')").not.toBeChecked();
    // 输入：放行迟到的旧保存响应
    gate.resolve();
    await expect.poll(() => f.requests('POST', '/api/tasks/settings').filter(r => r.response).length, { message: "第二项目表单恢复可操作且默认关闭：() => f.requests('POST', '/api/tasks/settings').filter(r => r.response).length" }).toBe(1);
    // 预期 2：新项目开关仍关闭（busy 不被旧响应释放），主项目真实落盘、第二项目零文件
    await expect(f.page.locator('#tsAutoPlan'), "新项目开关仍关闭（busy 不被旧响应释放），主项目真实落盘、第二项目零文件：f.page.locator('#tsAutoPlan')").not.toBeChecked();
    assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/tasks/settings.json`)).refine.autoPlanAfterDone, true, '原保存只落盘主项目');
    assert.equal(f.environment.fs.exists(`${f_SECOND_ROOT}/agent-team-board/runtime/tasks/settings.json`), false, '新项目不能被旧响应保存');
  } finally { gate.resolve(); }
});

/** 场景：旧项目官网配置读取迟到不能回填新项目草稿，全程零保存。单号 REQ-20261025-001（来源 settings-completion.mjs#staleHomepageReadCannotOverwriteNewProject）。 */
test('SC-SETTING-11 旧官网读取不回填新草稿', async function test_SC_SETTING_11_旧官网读取不回填新草稿(t) {
  // 输入：两项目（同上独立播种）与官网初始配置；主项目读取的响应被闸门挂起
  const f = await i_openSettings(t, { seed(fs) { f_seedSecondProject(fs); i_seedHomepageData(fs); } }), gate = Promise.withResolvers();
  await expect(f.page.locator('#homepageProductId'), "SC-SETTING-11 旧官网读取不回填新草稿：f.page.locator('#homepageProductId')").toHaveValue('before-product');
  await f.environment.http.injectFault({ method: 'GET', path: '/api/build-publish/config', phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：刷新触发重新读取后切到第二项目，填写新产品 id
    const reads = f.requests('GET', '/api/build-publish/config').length;
    await f.page.reload();
    await expect.poll(() => f.requests('GET', '/api/build-publish/config').length, { message: "SC-SETTING-11 旧官网读取不回填新草稿：() => f.requests('GET', '/api/build-publish/config').length" }).toBeGreaterThan(reads);
    await f.page.locator('#projectSel').selectOption(f_SECOND_ROOT);
    await expect(f.page.locator('#homepageSave'), "SC-SETTING-11 旧官网读取不回填新草稿：f.page.locator('#homepageSave')").toBeEnabled();
    await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '官网配置', exact: true }).click();
    await f.page.locator('#homepageProductId').fill('second-new-draft');
    // 输入：放行迟到的旧读取响应
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/build-publish/config').filter(r => !r.response).length, { message: "SC-SETTING-11 旧官网读取不回填新草稿：() => f.requests('GET', '/api/build-publish/config').filter(r => !r.response).length" }).toBe(0);
    // 预期：新项目草稿保持（不被旧响应回填），全程零保存请求
    await expect(f.page.locator('#homepageProductId'), "新项目草稿保持（不被旧响应回填），全程零保存请求：f.page.locator('#homepageProductId')").toHaveValue('second-new-draft');
    assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '读取和切换项目不能保存草稿');
  } finally { gate.resolve(); }
});

/** 场景：统一工作台壳层——顶栏承载品牌/模块页签/右侧动作组，模块页签顺序与激活态视觉区分，
 * 全局任务入口位于「管理项目」右侧同行。单号 REQ-20260906-008（来源 view-tabs-right.test.mjs）。 单号 REQ-20260906-001（来源 view-tabs-style.test.mjs）。 单号 REQ-20260907-004（来源 workbench-layout.test.mjs）。 单号 BUG-20260910-004（来源 global-entry-panel-20260910-004.test.mjs）。 */
test('SC-SETTING-12 工作台壳层与模块页签布局', async function test_SC_SETTING_12_工作台壳层与模块页签布局(t) {
  // 输入：标准看板进入设置页
  const f = await i_openSettings(t);
  // 预期 1：模块页签并入顶栏，顺序为 需求/发布/任务/命令/设置（隐藏模块不再出现）
  const tabs = f.page.locator('.module-nav .view-tab');
  await expect(tabs, "模块页签并入顶栏，顺序为 需求/发布/任务/命令/设置（隐藏模块不再出现）：tabs").toHaveText(['需求', '发布', '任务', '命令', '设置']);
  // 预期 2：当前模块页签有激活态视觉区分（active 类，非激活页签没有）
  await expect(f.page.locator('.module-nav [data-view="settings"]'), "当前模块页签有激活态视觉区分（active 类，非激活页签没有）：f.page.locator('.module-nav [data-view=\"settings\"]')").toHaveClass(/active/);
  await expect(f.page.locator('.module-nav [data-view="status"]'), "当前模块页签有激活态视觉区分（active 类，非激活页签没有）：f.page.locator('.module-nav [data-view=\"status\"]')").not.toHaveClass(/active/);
  // 预期 3（REQ-20261124-001 修订）：搜索与排序不再放在副标题行——搜索入口移到窗口左下角的悬浮工具条、
  // 排序入口移到筛选栏底部；设置模块没有副标题，副标题行整行收起；顶栏仍不承载搜索框
  assert.equal(await f.page.locator('.topbar #searchInput, .topbar #searchToggle').count(), 0, '顶栏不得承载搜索框');
  assert.equal(await f.page.locator('#pageHead #searchInput, #pageHead #searchToggle, #pageHead #reqSortToggle').count(), 0, '副标题行不再承载搜索与排序');
  assert.equal(await f.page.locator('#pageHead').isVisible(), false, '设置模块没有副标题时副标题行应整行收起');
  // 预期 4：全局任务入口位于顶栏「管理项目」右侧同行（跨项目总览入口）
  const manageBox = await f.page.locator('#btnProjManage').boundingBox();
  const globalBox = await f.page.locator('#btnGlobal').boundingBox();
  assert.ok(globalBox.x > manageBox.x && Math.abs(globalBox.y - manageBox.y) < 8,
    `全局入口应在管理项目右侧同行：manage(${manageBox.x},${manageBox.y}) global(${globalBox.x},${globalBox.y})`);
  // 预期 5：点全局打开右侧跨项目面板，面板带跨项目标注
  await f.page.locator('#btnGlobal').click();
  await expect(f.page.locator('#globalPanel'), "点全局打开右侧跨项目面板，面板带跨项目标注：f.page.locator('#globalPanel')").toBeVisible();
  await expect(f.page.locator('#globalPanel'), "点全局打开右侧跨项目面板，面板带跨项目标注：f.page.locator('#globalPanel')").toContainText('跨项目批量任务');
});

// 旧布局项目播种（lite 卷内 scratch 根）：docs/agent-team-board 旧数据 + 目标侧预存内容。
// conflict=true 时目标 .locks/x.lock 预置同名异内容（迁移冲突场景）；registry 由调用方统一覆写。
const f_LEGACY_ROOT = path.join(i_SCRATCH_ROOT, 'legacy-proj');
const f_CONFLICT_ROOT = path.join(i_SCRATCH_ROOT, 'conflict-proj');
function f_seedLegacyProject(fs, root, { conflict = false } = {}) {
  const legacy = `${root}/docs/agent-team-board`;
  fs.writeFileSync(`${legacy}/requirements/REQ-20990101-001/README.md`, '# REQ-20990101-001 旧需求\n');
  fs.writeFileSync(`${legacy}/requirements/REQ-20990101-001/status.json`, JSON.stringify({
    id: 'REQ-20990101-001', type: 'requirement', title: '旧需求', status: 'done',
    parent: null, owner: null, createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z', agentCompletedAt: null, lastReport: null, history: [],
  }));
  fs.writeFileSync(`${legacy}/config.json`, JSON.stringify({ version: 1, date: '20990101', counters: { requirement: 1, bug: 0 } }));
  fs.writeFileSync(`${legacy}/.locks/x.lock`, '{"n":1}');
  // 目标侧预存在空 runtime/.locks 目录（空目录不阻塞迁移）；冲突场景预置同名异内容
  fs.writeFileSync(`${root}/agent-team-board/runtime/.locks/.keep`, '');
  if (conflict) fs.writeFileSync(`${root}/agent-team-board/runtime/.locks/x.lock`, '{"n":999}');
}

/** 场景：数据布局迁移入口——旧布局项目「一键迁移到新布局」确认后真实落位（条目文档进 data/、
 * 状态与锁进 runtime/、旧目录移除、分区刷新为已是新布局）；同名异内容冲突如实报「迁移冲突」并
 * 定位路径（不附「可重试」提示、双方数据原样保留）。 单号 BUG-20260924-001（来源 bug-20260924-001.test.mjs）。 */
test('SC-SETTING-13 一键迁移成功与冲突如实反馈', async function test_SC_SETTING_13_一键迁移成功与冲突如实反馈(t) {
  // 输入：两个旧布局项目（成功场景目标侧预存空 runtime/.locks；冲突场景目标侧同名异内容），
  // 注册表一并登记后进入设置页
  const f = await i_openSettings(t, { seed(fs) {
    f_seedLegacyProject(fs, f_LEGACY_ROOT);
    f_seedLegacyProject(fs, f_CONFLICT_ROOT, { conflict: true });
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, f_LEGACY_ROOT, f_CONFLICT_ROOT] }));
  }, panel: '数据布局' });
  await f.page.locator('#projectSel').selectOption(f_LEGACY_ROOT);
  // 预期 1：迁移入口可用并标注旧布局提示
  const migrate = f.page.locator('#lmMigrate');
  await expect(migrate, "迁移入口可用并标注旧布局提示：migrate").toBeEnabled();
  await expect(migrate, "迁移入口可用并标注旧布局提示：migrate").toHaveText('一键迁移到新布局');
  await expect(f.page.locator('.layout-migration'), "迁移入口可用并标注旧布局提示：f.page.locator('.layout-migration')").toContainText('检测到旧布局');
  // 输入：点击迁移并在确认框执行
  await migrate.click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '开始迁移', exact: true }).click();
  // 预期 2：真实落位——条目文档进 data/、状态与锁进 runtime/、旧目录移除
  await expect.poll(() => f.environment.fs.exists(`${f_LEGACY_ROOT}/agent-team-board/data/requirements/REQ-20990101-001/README.md`), { timeout: 15_000 , message: "真实落位——条目文档进 data/、状态与锁进 runtime/、旧目录移除：() => f.environment.fs.exists(`${f_LEGACY_ROOT}/agent-team-board/data/requirements/REQ-20990101-001/README.md`"}).toBe(true);
  assert.equal(f.environment.fs.exists(`${f_LEGACY_ROOT}/docs/agent-team-board`), false, '旧布局目录应移除');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${f_LEGACY_ROOT}/agent-team-board/runtime/status/REQ-20990101-001.json`)).status, 'done', '状态文件应落位');
  assert.equal(f.environment.fs.readTextFile(`${f_LEGACY_ROOT}/agent-team-board/runtime/.locks/x.lock`), '{"n":1}', '源锁文件应迁入目标');
  assert.equal(f.environment.fs.readTextFile(`${f_LEGACY_ROOT}/agent-team-board/runtime/.locks/.keep`), '', '目标既有空目录内容应保留');
  // 预期 3：迁移完成后分区刷新为已是新布局、入口只读
  await expect(f.page.locator('.layout-migration'), "迁移完成后分区刷新为已是新布局、入口只读：f.page.locator('.layout-migration')").toContainText('已是新布局');
  await expect(f.page.locator('#lmMigrate'), "迁移完成后分区刷新为已是新布局、入口只读：f.page.locator('#lmMigrate')").toBeDisabled();
  // 输入：切换到预置同名异内容冲突的旧布局项目并迁移
  await f.page.locator('#projectSel').selectOption(f_CONFLICT_ROOT);
  await expect(f.page.locator('#lmMigrate'), "迁移完成后分区刷新为已是新布局、入口只读：f.page.locator('#lmMigrate')").toBeEnabled();
  await f.page.locator('#lmMigrate').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '开始迁移', exact: true }).click();
  // 预期 4：冲突如实报错——状态行含「迁移冲突」定位路径与「真实冲突」人工核对口径，不附「可重试」
  await expect(f.page.locator('#lmStatus'), "冲突如实报错——状态行含「迁移冲突」定位路径与「真实冲突」人工核对口径，不附「可重试」：f.page.locator('#lmStatus')").toContainText('迁移冲突', { timeout: 15_000 });
  const statusText = await f.page.locator('#lmStatus').innerText();
  assert.match(statusText, /runtime\/\.locks\/x\.lock/, `冲突状态应定位具体路径（实际：${statusText}）`);
  assert.match(statusText, /真实冲突/, '冲突状态应附人工核对口径');
  assert.ok(!statusText.includes('可重试'), '冲突失败不得再附带「可重试」提示');
  // 预期 5：双方数据原样保留（不静默覆盖），旧目录未移除
  assert.equal(f.environment.fs.readTextFile(`${f_CONFLICT_ROOT}/docs/agent-team-board/.locks/x.lock`), '{"n":1}', '源副本应原样保留');
  assert.equal(f.environment.fs.readTextFile(`${f_CONFLICT_ROOT}/agent-team-board/runtime/.locks/x.lock`), '{"n":999}', '目标副本应原样保留');
  assert.equal(f.environment.fs.exists(`${f_CONFLICT_ROOT}/docs/agent-team-board`), true, '冲突时旧目录应保留');
});

/** 场景：界面语言切换——顶栏按钮切 English 后模块页签译为英文、html lang 属性与 localStorage
 * 记忆更新；刷新后手动选择仍优先于中文系统语言；条目用户数据不误翻；再切回中文界面还原。
 * 单号 REQ-20260911-005（来源 i18n-lang.test.mjs）。 */
test('SC-SETTING-14 界面语言切换与记忆', async function test_SC_SETTING_14_界面语言切换与记忆(t) {
  // 输入：一个待接受条目（用户数据），进入设置页
  const a = i_item(1);
  const f = await i_openSettings(t, { seed(fs) { i_boardData({ items: [a] }).seed(fs); } });
  // 预期 1：初始中文——顶栏语言按钮显示 EN，模块页签为中文
  const langBtn = f.page.locator('#btnLang');
  await expect(langBtn, "初始中文——顶栏语言按钮显示 EN，模块页签为中文：langBtn").toHaveText('EN');
  await expect(f.page.locator('.module-nav .view-tab').first(), "初始中文——顶栏语言按钮显示 EN，模块页签为中文：f.page.locator('.module-nav .view-tab').first()").toHaveText('需求');
  // 输入：点击切换 English
  await langBtn.click();
  // 预期 2：界面译为英文——模块页签与设置页签文案、html lang 属性、按钮态同变；用户数据条目标题不误翻
  await expect(f.page.locator('.module-nav [data-view="status"]'), "界面译为英文——模块页签与设置页签文案、html lang 属性、按钮态同变；用户数据条目标题不误翻：f.page.locator('.module-nav [data-view=\"status\"]')").toHaveText('Requirements');
  await expect(f.page.locator('.module-nav [data-view="settings"]'), "界面译为英文——模块页签与设置页签文案、html lang 属性、按钮态同变；用户数据条目标题不误翻：f.page.locator('.module-nav [data-view=\"settings\"]')").toHaveText('Settings');
  assert.equal(await f.page.evaluate(() => document.documentElement.getAttribute('lang')), 'en', 'html lang 应切换为 en');
  await expect(langBtn, "界面译为英文——模块页签与设置页签文案、html lang 属性、按钮态同变；用户数据条目标题不误翻：langBtn").toHaveText('中');
  await expect(f.page.locator('#reqList .card-title').first(), "界面译为英文——模块页签与设置页签文案、html lang 属性、按钮态同变；用户数据条目标题不误翻：f.page.locator('#reqList .card-title').first()").toHaveText(a.title, '条目标题属用户数据，不得翻译');
  // 预期 3：手动选择写入 localStorage（atb.lang=en）
  assert.equal(await f.page.evaluate(() => localStorage.getItem('atb.lang')), 'en', '手动切换应记忆到 localStorage');
  // 输入：整页刷新（浏览器 locale 为 zh-CN）
  await f.page.reload();
  // 预期 4：刷新后仍为英文——手动选择优先于系统语言自动检测
  await expect(f.page.locator('.module-nav [data-view="status"]'), "刷新后仍为英文——手动选择优先于系统语言自动检测：f.page.locator('.module-nav [data-view=\"status\"]')").toHaveText('Requirements');
  assert.equal(await f.page.evaluate(() => localStorage.getItem('atb.lang')), 'en', '界面语言切换与记忆');
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 5：界面还原中文、记忆更新为 zh（双语往返一致）
  await expect(f.page.locator('.module-nav [data-view="status"]'), "界面还原中文、记忆更新为 zh（双语往返一致）：f.page.locator('.module-nav [data-view=\"status\"]')").toHaveText('需求');
  assert.equal(await f.page.evaluate(() => document.documentElement.getAttribute('lang')), 'zh-CN', 'html lang 应回到 zh-CN');
  assert.equal(await f.page.evaluate(() => localStorage.getItem('atb.lang')), 'zh', '切回中文应更新记忆');
});

/**
 * 场景：历史脏值（非布尔自动计划）到达前端时开关默认关闭——严格布尔语义。
 * 输入：【文件】任务设置账本直接写入 autoPlanAfterDone=1（历史脏值，绕过页面校验）。
 * 【界面】打开设置页读开关。
 * 预期：开关默认未勾选（仅 true 开启自动计划）。
 * 单号 REQ-20261031-004（来源 app-residual-completion.mjs#taskSettingsRetainStrictBooleanDefault）。
 */
test('SC-SETTING-15 历史非布尔设置默认关闭', async function test_SC_SETTING_15_历史非布尔设置默认关闭(t) {
  // 输入：【文件】任务设置账本直接写入 autoPlanAfterDone=1（历史脏值，绕过页面校验）。  【界面】打开设置页读开关。
  const f = await i_openSettings(t, { seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({ version: 1, refine: { autoPlanAfterDone: 1 } }));
  } });
  await expect(f.page.locator('#tsAutoPlan'), "SC-SETTING-15 历史非布尔设置默认关闭：f.page.locator('#tsAutoPlan')").not.toBeChecked();
});

/**
 * 场景：官网旧保存迟到后不覆盖新项目草稿，新项目仍可继续保存。
 * 输入：【文件】两个注册项目和有效官网仓库；【界面】旧官网保存响应在途时切项目、填新产品id，然后放行并保存。
 * 预期：旧请求绑定主项目，新草稿保留、忙态解除；新请求绑定第二项目且持久化，无额外保存。
 * 单号：REQ-20261031-004；来源settings-completion.mjs#saveAfterProjectSwitchReleasesItsBusyWithoutReplacingNewDraft。
 */
test('SC-SETTING-16 官网保存跨项目迟到与再次保存', async function test_SC_SETTING_16_官网保存跨项目迟到与再次保存(t) {
  // 输入：【文件】两个注册项目和有效官网仓库；【界面】旧官网保存响应在途时切项目、填新产品id，然后放行并保存。
  const f = await i_openSettings(t, { seed(fs) { i_seedHomepageData(fs); f_seedSecondProject(fs); }, panel: '官网配置' });
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build-publish/config', phase: 'response', wait: gate.promise, once: true });
  try {
    await expect(f.page.locator('#homepageSave'), "SC-SETTING-16 官网保存跨项目迟到与再次保存：f.page.locator('#homepageSave')").toBeEnabled();
    await f.page.locator('#homepageProductId').fill('old-project');
    await f.page.locator('#homepageSave').click();
    await expect(f.page.locator('#homepageSave'), "SC-SETTING-16 官网保存跨项目迟到与再次保存：f.page.locator('#homepageSave')").toBeDisabled();
    await f.page.locator('#projectSel').selectOption(f_SECOND_ROOT);
    await expect(f.page.locator('#homepageSave'), "SC-SETTING-16 官网保存跨项目迟到与再次保存：f.page.locator('#homepageSave')").toBeEnabled();
    await f.page.locator('#homepageProductId').fill('second-draft');
    gate.resolve();
    await expect.poll(() => f.requests('POST', '/api/build-publish/config').filter(r => !!r.response).length, { message: "SC-SETTING-16 官网保存跨项目迟到与再次保存：() => f.requests('POST', '/api/build-publish/config').filter(r => !!r.response).length" }).toBe(1);
    await expect(f.page.locator('#homepageProductId'), "SC-SETTING-16 官网保存跨项目迟到与再次保存：f.page.locator('#homepageProductId')").toHaveValue('second-draft');
    await expect(f.page.locator('#homepageSave'), "SC-SETTING-16 官网保存跨项目迟到与再次保存：f.page.locator('#homepageSave')").toBeEnabled();
    await f.page.locator('#homepageSave').click();
    await expect(f.page.locator('#homepageStatus'), "SC-SETTING-16 官网保存跨项目迟到与再次保存：f.page.locator('#homepageStatus')").toContainText('已保存');
    const calls = f.requests('POST', '/api/build-publish/config');
    assert.equal(calls.length, 2, '两个项目各明确保存一次');
    assert.deepEqual(calls.map(r => new URLSearchParams(r.query).get('project')), [i_PROJECT_ROOT, f_SECOND_ROOT], '保存应绑定各自发起项目');
    assert.equal(JSON.parse(calls[1].body).productId, 'second-draft', '第二项目保存应采用新草稿');
    for (let i = 0; i < 2; i++) { await f.page.reload(); await expect(f.page.locator('#homepageProductId'), "SC-SETTING-16 官网保存跨项目迟到与再次保存：f.page.locator('#homepageProductId')").toHaveValue('second-draft'); }
    assert.equal(f.requests('POST', '/api/build-publish/config').length, 2, '两次重读不能重复保存');
  } finally { gate.resolve(); }
});

/**
 * 场景：官网和目标读取在途禁止编辑，读取完成恢复；目标保存单飞并提示缺少ASC凭据。
 * 输入：【文件】空默认设置；【界面】挂起配置读取，放行后选择App Store，再挂起保存响应并重复点击坐标。
 * 预期：未加载禁用，默认none，成功后可用；缺凭据可见；保存忙态禁止重复请求，最终目标真实持久化。
 * 单号：REQ-20261031-004；来源settings-completion.mjs#targetSaveSingleFlightAndReleaseContextPreserved、settings-residual-completion.mjs#settingsDefaultsAndAvailability。
 */
test('SC-SETTING-17 配置加载资格与目标单飞', async function test_SC_SETTING_17_配置加载资格与目标单飞(t) {
  // 输入：【文件】空默认设置；【界面】挂起配置读取，放行后选择App Store，再挂起保存响应并重复点击坐标。
  const read = Promise.withResolvers(), write = Promise.withResolvers();
  const f = await i_openSettings(t, { faults: [{ method: 'GET', path: '/api/build-publish/config', phase: 'response', wait: read.promise }], panel: '上架目标' });
  try {
    await expect(f.page.locator('#homepageSave'), "SC-SETTING-17 配置加载资格与目标单飞：f.page.locator('#homepageSave')").toBeDisabled();
    await expect(f.page.locator('#rtSave'), "SC-SETTING-17 配置加载资格与目标单飞：f.page.locator('#rtSave')").toBeDisabled();
    await expect(f.page.locator('input[name="releaseTarget"][value="none"]'), "SC-SETTING-17 配置加载资格与目标单飞：f.page.locator('input[name=\"releaseTarget\"][value=\"none\"]')").toBeChecked();
    read.resolve(); f.clearFaults();
    await expect(f.page.locator('#homepageSave'), "SC-SETTING-17 配置加载资格与目标单飞：f.page.locator('#homepageSave')").toBeEnabled(); await expect(f.page.locator('#rtSave'), "SC-SETTING-17 配置加载资格与目标单飞：f.page.locator('#rtSave')").toBeEnabled();
    await expect(f.page.locator('.release-target'), "SC-SETTING-17 配置加载资格与目标单飞：f.page.locator('.release-target')").toContainText('未检测到 ASC 凭据');
    await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
    await f.environment.http.injectFault({ method: 'POST', path: '/api/build-publish/config', phase: 'response', wait: write.promise, once: true });
    const box = await f.page.locator('#rtSave').boundingBox();
    await f.page.locator('#rtSave').click(); await expect(f.page.locator('#rtSave'), "SC-SETTING-17 配置加载资格与目标单飞：f.page.locator('#rtSave')").toBeDisabled();
    await f.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(f.requests('POST', '/api/build-publish/config').length, 1, '在途目标保存不能重复请求');
    write.resolve(); await expect(f.page.locator('#rtSave'), "SC-SETTING-17 配置加载资格与目标单飞：f.page.locator('#rtSave')").toBeEnabled();
    await expect(f.page.locator('input[name="releaseTarget"][value="app-store"]'), "SC-SETTING-17 配置加载资格与目标单飞：f.page.locator('input[name=\"releaseTarget\"][value=\"app-store\"]')").toBeChecked();
    assert.equal(JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE)).releaseTargets.project, 'app-store', '真实服务端应保存目标');
  } finally { read.resolve(); write.resolve(); }
});


/**
 * 场景：官网和目标读取/保存的旧成功或错误响应不污染新项目，加载与忙态归各自项目。
 * 输入：【文件】两个注册项目、有效官网仓库及ASC凭据存在标记；【界面】四轮覆盖读取/保存×成功/503在途切项目，填新产品id与目标后放行。
 * 预期：新项目草稿、目标不变，无旧错误或成功反馈；保存入口可用且新保存生效，ASC已配置不警告。
 * 单号：REQ-20261031-004；来源settings-factory-completion.mjs#seqAndOwnershipBranches、homepageAndReleaseLoadBranches、homepageAndReleaseSaveBranches。
 */
test('SC-SETTING-18 配置读取保存迟到成功与错误矩阵', async function test_SC_SETTING_18_配置读取保存迟到成功与错误矩阵(t) {
  // 输入：【文件】两个注册项目、有效官网仓库及ASC凭据存在标记；【界面】四轮覆盖读取/保存×成功/503在途切项目，填新产品id与目标后放行。
  for (const mode of ['read', 'save']) for (const fail of [false, true]) {
    const gate = Promise.withResolvers();
    const fault = { method: mode === 'read' ? 'GET' : 'POST', path: '/api/build-publish/config', query: { project: i_PROJECT_ROOT }, phase: 'response', wait: gate.promise, ...(fail ? { status: 503, body: { error: '旧项目配置错误' } } : {}) };
    const f = await i_openSettings(t, { seed(fs) { i_seedHomepageData(fs); f_seedSecondProject(fs); fs.writeFileSync(`${path.dirname(i_REGISTRY_FILE)}/../.appstoreconnect/config.json`, '{}'); }, faults: mode === 'read' ? [fault] : [] });
    try {
      if (mode === 'save') {
        await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '上架目标', exact: true }).click();
        await expect(f.page.locator('#rtSave'), "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：f.page.locator('#rtSave')").toBeEnabled();
        await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
        await f.environment.http.injectFault(fault); await f.page.locator('#rtSave').click();
        await expect(f.page.locator('#rtSave'), "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：f.page.locator('#rtSave')").toBeDisabled();
      } else await expect(f.page.locator('#homepageSave'), "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：f.page.locator('#homepageSave')").toBeDisabled();
      await f.page.locator('#projectSel').selectOption(f_SECOND_ROOT);
      await expect(f.page.locator('#homepageSave'), "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：f.page.locator('#homepageSave')").toBeEnabled();
      await expect.poll(() => f.requests('GET', '/api/build-publish/config').filter(r => new URLSearchParams(r.query).get('project') === f_SECOND_ROOT && !r.response).length, { message: "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：() => f.requests('GET', '/api/build-publish/config').filter(r => new URLSearchParams(r.query).get('project') =" }).toBe(0);
      await f.page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '官网配置', exact: true }).click();
      await f.page.locator('#homepageProductId').fill('new-project-draft');
      if (mode === 'read') {
        await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '上架目标', exact: true }).click();
        await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
      }
      gate.resolve();
      await expect.poll(() => f.requests(fault.method, fault.path).filter(r => new URLSearchParams(r.query).get('project') === i_PROJECT_ROOT && !r.response).length, { message: "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：() => f.requests(fault.method, fault.path).filter(r => new URLSearchParams(r.query).get('project') === t_PROJE" }).toBe(0);
      await expect(f.page.locator('#homepageProductId'), `${mode}/${fail}迟到不能覆盖新项目草稿`).toHaveValue('new-project-draft');
      await expect(f.page.locator(`input[name="releaseTarget"][value="${mode === 'read' ? 'app-store' : 'none'}"]`), "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：f.page.locator(`input[name=\"releaseTarget\"][value=\"${mode === 'read' ? 'app-store' : 'none'}\"]`)").toBeChecked();
      await expect(f.page.locator('.homepage'), "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：f.page.locator('.homepage')").not.toContainText('旧项目配置错误'); await expect(f.page.locator('.release-target'), "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：f.page.locator('.release-target')").not.toContainText('旧项目配置错误');
      await expect(f.page.locator('.release-target'), "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：f.page.locator('.release-target')").not.toContainText('未检测到 ASC 凭据');
      await expect(f.page.locator('#homepageSave'), "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：f.page.locator('#homepageSave')").toBeEnabled(); await expect(f.page.locator('#rtSave'), "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：f.page.locator('#rtSave')").toBeEnabled();
      await f.page.getByRole('navigation', { name: '设置分区', exact: true }).getByRole('button', { name: '官网配置', exact: true }).click();
      await f.page.locator('#homepageSave').click(); await expect(f.page.locator('#homepageStatus'), "SC-SETTING-18 配置读取保存迟到成功与错误矩阵：f.page.locator('#homepageStatus')").toContainText('已保存');
      assert.equal(new URLSearchParams(f.requests('POST', '/api/build-publish/config').at(-1).query).get('project'), f_SECOND_ROOT, '后续保存必须属于新项目');
    } finally { gate.resolve(); }
  }
});

/** 场景：设置页无批量 Commit 分区——就绪态分区不含批量 Commit，保存载荷不携带 commit 键
 * （2026-11-02 承接顶层退役的 commit-rollback-20260911-006 设置页面）。
 * 单号 REQ-20260911-006（来源 commit-rollback-20260911-006.test.mjs#E1、S1）。 */
test('SC-SETTING-19 无批量Commit分区且保存载荷不含commit', async function test_SC_SETTING_19_无批量Commit分区且保存载荷不含commit(t) {
  // 输入：空看板进入设置页
  const f = await i_openSettings(t);
  // 预期 1：设置页无「批量 Commit」分区文案
  assert.equal(await f.page.locator('#settingsView').getByText('批量 Commit').count(), 0,
    '设置页不应再有批量 Commit 分区');
  // 输入：勾选批量任务开关并保存
  await f.page.locator('#tsAutoPlan').check();
  await f.page.locator('#tsSave').click();
  await expect(f.page.locator('#tsStatus'), "设置页无「批量 Commit」分区文案：f.page.locator('#tsStatus')").toContainText('已保存');
  // 预期 2：保存载荷不含 commit 键（回退分区不再参与设置读写）
  const saved = f.requests('POST', '/api/tasks/settings').at(-1);
  assert.ok(saved, '应有一次设置保存请求');
  assert.equal('commit' in JSON.parse(saved.body), false, '保存载荷不应携带 commit 键');
});

/** 场景：官网仓库配置保存校验——相对路径被拒且不覆盖有效配置；有效仓库保存成功递增修订、
 * 重复保存同值修订幂等（不误增）。
 * 挂起（页面不可达契约）：非仓库目录拒绝依赖 git 仓库判定，lite-git 对任意 cwd 均视为
 * 仓库，该拒绝分支在本世界不可复现（随迁移台账挂起，同「非 git 项目」口径）。
 * 输入：【文件】既有有效配置（revision 3）与内存 Git 仓库；【界面】设置页官网根输入
 * 分别保存并核对落盘配置。
 * 预期：相对路径 400 报错、配置文件原样；有效值保存 revision 3→4；重复保存仍为 4。
 * 单号 REQ-20261031-004；单号 BUG-20260916-001（来源 build-publish-20260916-001.test.mjs#全局配置验证失败不覆盖有效值）。 */
test('SC-SETTING-21 官网配置校验拒绝与修订幂等', async function test_SC_SETTING_21_官网配置校验拒绝与修订幂等(t) {
  const { i_CONFIG_FILE: i_CONFIG_FILE, i_INITIAL_CONFIG: i_INITIAL_CONFIG, i_UPDATED_ROOT: i_UPDATED_ROOT, i_seedHomepageData } = await import('../../lib/lite-board.mjs');
  const configOnDisk = () => JSON.parse(f.environment.fs.readTextFile(i_CONFIG_FILE));
  const { i_openSettings } = await import('../../lib/setting_util.mjs');
  // 输入：既有有效配置（revision 3）
  const f = await i_openSettings(t, { seed(fs) { i_seedHomepageData(fs); }, panel: '官网配置' });
  const rootInput = f.page.locator('#homepageRoot');
  // 预期 1：相对路径保存被拒，配置文件原样（有效值不被覆盖）
  await rootInput.fill('relative/path');
  await f.page.locator('#homepageSave').click();
  await expect(f.page.locator('#homepageStatus'), "相对路径保存被拒，配置文件原样（有效值不被覆盖）：f.page.locator('#homepageStatus')").toContainText(/绝对|路径/, { timeout: 10_000 });
  assert.equal(configOnDisk().revision, i_INITIAL_CONFIG.revision, '拒绝后配置文件不覆盖');
  assert.equal(configOnDisk().homepageRepoRoot, i_INITIAL_CONFIG.homepageRepoRoot, '拒绝后官网根不变');
  // 预期 2：有效仓库保存成功，修订递增一次
  await rootInput.fill(i_UPDATED_ROOT);
  await f.page.locator('#homepageSave').click();
  await expect(f.page.locator('#homepageStatus'), "有效仓库保存成功，修订递增一次：f.page.locator('#homepageStatus')").toContainText('已保存', { timeout: 10_000 });
  assert.equal(configOnDisk().homepageRepoRoot, i_UPDATED_ROOT, '有效仓库保存落盘');
  assert.equal(configOnDisk().revision, i_INITIAL_CONFIG.revision + 1, '保存一次修订 +1');
  // 预期 3：重复保存同值，修订幂等不误增
  await f.page.locator('#homepageSave').click();
  await expect(f.page.locator('#homepageStatus'), "重复保存同值，修订幂等不误增：f.page.locator('#homepageStatus')").toContainText('已保存', { timeout: 10_000 });
  assert.equal(configOnDisk().revision, i_INITIAL_CONFIG.revision + 1, '重复保存同值修订不变');
});
