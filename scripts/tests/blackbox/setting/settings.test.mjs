import { seedSecondProject, setupSecondProject, SECOND_ROOT } from '../project/project-util.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT } from '../utils.mjs';
import { CONFIG_FILE, INITIAL_CONFIG, seedHomepageData } from '../baord-data.mjs';

async function openSettings(t, options = {}) {
  const { faults = [], ...rest } = options;
  const f = await openBoard(t, { backend: 'process', ...rest });
  const removers = [];
  for (const fault of faults) removers.push(await f.environment.http.injectFault(fault));
  await f.page.getByRole('button', { name: '设置', exact: true }).click();
  await expect(f.page.locator('#settingsView')).toBeVisible();
  return { ...f, clearFaults: () => removers.forEach(remove => remove()) };
}

/**
 * 编号：SC-SETTING-01
 * 场景：批量任务设置默认值、保存与重复刷新。
 * 输入：【文件】空看板。【界面】进入设置、勾选自动转计划、保存、刷新两次。
 * 预期：初态关闭，保存一次并持久化；刷新恢复值且不重复保存，不产生 Git 提交。
 * 单号：REQ-20261025-001；来源：settings-api.mjs#taskSettingsRoundtrip、settings-flow.mjs#taskSettingsRoundtrip
 */
test('SC-SETTING-01 批量任务设置保存与刷新', { timeout: 30_000 }, async t => {
  const f = await openSettings(t);
  await expect(f.page.locator('#tsAutoPlan')).not.toBeChecked();
  const commits = f.environment.git.log();
  await f.page.locator('#tsAutoPlan').check();
  await expect(f.page.locator('#tsStatus')).toHaveText('有未保存的更改');
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 0, '编辑开关不应提前写入');
  await f.page.locator('#tsSave').click();
  await expect(f.page.locator('#tsStatus')).toContainText('已保存');
  const saved = JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/tasks/settings.json`));
  assert.equal(saved.refine.autoPlanAfterDone, true, '真实服务器应持久化开关');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('#tsAutoPlan')).toBeChecked();
  }
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 1, '保存后两次重读不增加写请求');
  assert.deepEqual(f.environment.git.log(), commits, '运行设置不应产生 Git 留痕');
});

/**
 * 编号：SC-SETTING-02
 * 场景：任务设置保存失败后保留用户选择并重试。
 * 输入：【文件】空看板；保存一次 503「设置写入失败」。【界面】开启自动转计划、保存两次。
 * 预期：首次失败保留勾选，按钮恢复；第二次真实保存成功。
 * 单号：REQ-20261025-001；来源：app-controls-completion.mjs#settingsFailureRetainsDraftAndRestoresBusy
 */
test('SC-SETTING-02 设置保存失败保留选择与重试', { timeout: 30_000 }, async t => {
  const f = await openSettings(t);
  await expect(f.page.locator('#tsAutoPlan')).toBeEnabled();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/tasks/settings', status: 503, body: { error: '设置写入失败' }, once: true });
  await f.page.locator('#tsAutoPlan').check();
  await f.page.locator('#tsSave').click();
  await expect(f.page.locator('#tsStatus')).toContainText('设置写入失败');
  await expect(f.page.locator('#tsAutoPlan')).toBeChecked();
  await expect(f.page.locator('#tsSave')).toBeEnabled();
  await f.page.locator('#tsSave').click();
  await expect(f.page.locator('#tsStatus')).toContainText('已保存');
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 2, '失败与重试各一次');
});

/**
 * 编号：SC-SETTING-03
 * 场景：任务设置读取失败可重试恢复。
 * 输入：【文件】空看板；GET tasks/settings 一次 503「任务设置不可读」。【界面】打开设置、重试。
 * 预期：错误区明确，重试恢复默认表单且没有保存请求。
 * 单号：REQ-20261025-001；来源：settings-factory-completion.mjs#renderSettingsViewFlowAndPresentationBranches
 */
test('SC-SETTING-03 任务设置读取失败重试', { timeout: 30_000 }, async t => {
  const f = await openSettings(t, { backend: 'process', faults: [{ method: 'GET', path: '/api/tasks/settings', status: 503, body: { error: '任务设置不可读' } }] });
  await expect(f.page.locator('.task-settings')).toContainText('任务设置不可读');
  f.clearFaults();
  await f.page.locator('#tsRetry').click();
  await expect(f.page.locator('#tsAutoPlan')).toBeEnabled();
  await expect(f.page.locator('#tsAutoPlan')).not.toBeChecked();
  assert.equal(f.requests('POST', '/api/tasks/settings').length, 0, '读取重试不应保存');
});

/**
 * 编号：SC-SETTING-04
 * 场景：上架目标默认值、修改与刷新恢复。
 * 输入：【文件】官网配置含 project=none、other=app-store。【界面】选 App Store、保存、刷新两次。
 * 预期：真实配置只修改当前项目，保存一次，刷新维持 App Store。
 * 单号：REQ-20261025-001；来源：settings-completion.mjs#targetSaveSingleFlightAndReleaseContextPreserved
 */
test('SC-SETTING-04 上架目标保存与项目隔离', { timeout: 30_000 }, async t => {
  const f = await openSettings(t, { seed: seedHomepageData });
  await expect(f.page.locator('input[name="releaseTarget"][value="none"]')).toBeChecked();
  await expect(f.page.locator('#rtSave')).toBeEnabled();
  await f.page.locator('input[name="releaseTarget"][value="app-store"]').check();
  await f.page.locator('#rtSave').click();
  await expect(f.page.locator('.release-target [role="status"]')).toContainText('已保存');
  const saved = JSON.parse(f.environment.fs.readTextFile(CONFIG_FILE));
  assert.deepEqual(saved.releaseTargets, { ...INITIAL_CONFIG.releaseTargets, project: 'app-store' }, '仅更新当前项目的目标');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('input[name="releaseTarget"][value="app-store"]')).toBeChecked();
  }
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 1, '目标只保存一次');
});

/**
 * 编号：SC-SETTING-05
 * 场景：上架目标读取故障后重新读取。
 * 输入：【文件】空看板；目标 GET 一次 503「目标不可读」。【界面】打开设置、重新读取。
 * 预期：显示错误并提供重试，重试后恢复默认 none，不写入配置。
 * 单号：REQ-20261025-001；来源：settings-factory-completion.mjs#homepageAndReleaseLoadBranches
 */
test('SC-SETTING-05 上架目标读取失败恢复', { timeout: 30_000 }, async t => {
  const f = await openSettings(t, { backend: 'process', faults: [{ method: 'GET', path: '/api/build-publish/config', status: 503, body: { error: '目标不可读' } }] });
  await expect(f.page.locator('.release-target')).toContainText('目标不可读');
  f.clearFaults();
  await f.page.locator('#rtRetry').click();
  await expect(f.page.locator('#rtSave')).toBeEnabled();
  await expect(f.page.locator('input[name="releaseTarget"][value="none"]')).toBeChecked();
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '重新读取不写配置');
});

/**
 * 编号：SC-SETTING-06
 * 场景：官网保存失败保留原始输入并允许重试。
 * 输入：【文件】已有官网配置和有效替换仓库；POST 一次 400「目录不可用」。【界面】输入带空白目录与产品 id、保存两次。
 * 预期：失败保留输入和原文件，重试后采用服务端归一值。
 * 单号：REQ-20261025-001；来源：settings-completion.mjs#homepageSaveFailureKeepsInputAndRetryConverges
 */
test('SC-SETTING-06 官网保存失败保留草稿重试', { timeout: 30_000 }, async t => {
  const f = await openSettings(t, { seed: seedHomepageData });
  await expect(f.page.locator('#homepageSave')).toBeEnabled();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/build-publish/config', status: 400, body: { error: '目录不可用' }, once: true });
  await f.page.locator('#homepageRoot').fill(' /mock/homepage-after ');
  await f.page.locator('#homepageProductId').fill(' product ');
  await f.page.locator('#homepageSave').click();
  await expect(f.page.locator('#homepageStatus')).toContainText('目录不可用');
  await expect(f.page.locator('#homepageRoot')).toHaveValue(' /mock/homepage-after ');
  await expect(f.page.locator('#homepageProductId')).toHaveValue(' product ');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(CONFIG_FILE)), INITIAL_CONFIG, '保存失败不能修改配置');
  await f.page.locator('#homepageSave').click();
  await expect(f.page.locator('#homepageStatus')).toContainText('已保存');
  await expect(f.page.locator('#homepageRoot')).toHaveValue('/mock/homepage-after');
  await expect(f.page.locator('#homepageProductId')).toHaveValue('product');
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 2, '失败后只重试一次');
});

/**
 * 编号：SC-SETTING-07
 * 场景：官网配置读取故障后恢复。
 * 输入：【文件】已有官网配置；GET 一次 503「官网暂不可读」。【界面】设置→重新读取。
 * 预期：故障时禁止保存，重读后显示真实值且不产生写请求。
 * 单号：REQ-20261025-001；来源：settings-factory-completion.mjs#homepageAndReleaseLoadBranches
 */
test('SC-SETTING-07 官网读取失败重试', { timeout: 30_000 }, async t => {
  const f = await openSettings(t, { seed: seedHomepageData, faults: [{ method: 'GET', path: '/api/build-publish/config', status: 503, body: { error: '官网暂不可读' }, once: true }] });
  await expect(f.page.locator('#homepageStatus')).toContainText('官网暂不可读');
  await expect(f.page.locator('#homepageSave')).toBeDisabled();
  await f.page.locator('#homepageRetry').click();
  await expect(f.page.locator('#homepageRoot')).toHaveValue(INITIAL_CONFIG.homepageRepoRoot);
  await expect(f.page.locator('#homepageSave')).toBeEnabled();
  assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '读取失败恢复不应保存');
});

/**
 * 编号：SC-SETTING-08
 * 场景：新布局检测与只读状态。
 * 输入：【文件】标准新布局。【界面】打开设置。
 * 预期：显示已是新布局，迁移按钮不可用，不执行迁移或 Git 提交。
 * 单号：REQ-20261025-001；来源：settings-flow.mjs#layoutDetect、settings-api.mjs#layoutStateProbe
 */
test('SC-SETTING-08 新布局检测只读', { timeout: 30_000 }, async t => {
  const f = await openSettings(t);
  await expect(f.page.locator('#lmMigrate')).toBeDisabled();
  await expect(f.page.locator('#settingsView')).toContainText('已是新布局');
  assert.equal(f.requests('POST', '/api/layout/migrate').length, 0, '新布局不应自动迁移');
  assert.equal(f.environment.git.log().length, 0, '布局探测不产生提交');
});

/**
 * 编号：SC-SETTING-09
 * 场景：设置页面切换开发分支并刷新读取。
 * 输入：【Git】main初始提交与dev分支。【界面】切换dev，刷新两次。
 * 预期：真实沙盒HEAD为dev，按钮禁用并说明已在dev，重读不再次切换。
 * 单号：REQ-20261025-001；来源：settings-flow.mjs#gitBranchFlow、git-workflow.mjs#initDevWorkflowLifecycle
 */
test('SC-SETTING-09 切换dev与重复读取', { timeout: 30_000 }, async t => {
  const f = await openSettings(t, { async setup(env) {
    await env.git.run(['commit', '--only', '-m', 'chore: 初始化分支', '--', '.gitignore']);
    await env.git.run(['branch', 'dev']);
  } });
  await expect(f.page.locator('#gwInit')).toBeEnabled();
  await f.page.locator('#gwInit').click();
  await f.page.locator('.confirm-wrap').getByRole('button', { name: '切换至 dev', exact: true }).click();
  await expect(f.page.locator('#gwInit')).toHaveText('已在 dev 分支');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('#gwInit')).toBeDisabled();
    await expect(f.page.locator('#gwInit')).toHaveText('已在 dev 分支');
  }
  assert.equal(f.requests('GET', '/api/git/branch-state').at(-1).serverResponse.json.branch, 'dev', '真实服务端Git查询应确认dev分支');
  assert.equal(f.requests('POST', '/api/git/init-dev').length, 1, '切换并刷新两次只发一次写请求');
});

/**
 * 编号：SC-SETTING-10
 * 场景：旧项目任务设置保存迟到不能覆盖新项目。
 * 输入：【文件】两个项目默认自动计划关闭。【Git】第二工作树。【界面】主项目开启并保存，响应延迟时切换第二项目，再放行。
 * 预期：第二项目开关仍关闭且可操作，主项目真实设置开启，第二项目不生成保存文件。
 * 单号：REQ-20261025-001；来源：settings-completion.mjs#saveAfterProjectSwitchReleasesItsBusyWithoutReplacingNewDraft
 */
test('SC-SETTING-10 旧保存不覆盖新项目设置', { timeout: 30_000 }, async t => {
  const f = await openSettings(t, { seed: seedSecondProject, setup: setupSecondProject }), gate = Promise.withResolvers();
  await expect(f.page.locator('#tsAutoPlan')).not.toBeChecked();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/tasks/settings', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('#tsAutoPlan').check();
    await f.page.locator('#tsSave').click();
    await expect.poll(() => f.requests('POST', '/api/tasks/settings').length).toBe(1);
    await f.page.locator('#projectSel').selectOption(SECOND_ROOT);
    await expect(f.page.locator('#tsAutoPlan')).toBeEnabled();
    await expect(f.page.locator('#tsAutoPlan')).not.toBeChecked();
    gate.resolve();
    await expect.poll(() => f.requests('POST', '/api/tasks/settings').filter(r => r.response).length).toBe(1);
    await expect(f.page.locator('#tsAutoPlan')).not.toBeChecked();
    assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/tasks/settings.json`)).refine.autoPlanAfterDone, true, '原保存只落盘主项目');
    assert.equal(f.environment.fs.exists(`${SECOND_ROOT}/agent-team-board/runtime/tasks/settings.json`), false, '新项目不能被旧响应保存');
  } finally { gate.resolve(); }
});

/**
 * 编号：SC-SETTING-11
 * 场景：旧官网配置读取迟到不覆盖新项目草稿。
 * 输入：【文件】两项目与官网初始配置。【Git】第二工作树。【界面】主项目重新读取响应延迟，切第二项目填写新产品ID，再放行。
 * 预期：新项目草稿保持，无保存请求。
 * 单号：REQ-20261025-001；来源：settings-completion.mjs#staleHomepageReadCannotOverwriteNewProject
 */
test('SC-SETTING-11 旧官网读取不回填新草稿', { timeout: 30_000 }, async t => {
  const f = await openSettings(t, { seed(fs) { seedSecondProject(fs); seedHomepageData(fs); }, setup: setupSecondProject }), gate = Promise.withResolvers();
  await expect(f.page.locator('#homepageProductId')).toHaveValue('before-product');
  await f.environment.http.injectFault({ method: 'GET', path: '/api/build-publish/config', phase: 'response', wait: gate.promise, once: true });
  try {
    const reads = f.requests('GET', '/api/build-publish/config').length;
    await f.page.reload();
    await expect.poll(() => f.requests('GET', '/api/build-publish/config').length).toBeGreaterThan(reads);
    await f.page.locator('#projectSel').selectOption(SECOND_ROOT);
    await expect(f.page.locator('#homepageSave')).toBeEnabled();
    await f.page.locator('#homepageProductId').fill('second-new-draft');
    gate.resolve();
    await expect.poll(() => f.requests('GET', '/api/build-publish/config').filter(r => !r.response).length).toBe(0);
    await expect(f.page.locator('#homepageProductId')).toHaveValue('second-new-draft');
    assert.equal(f.requests('POST', '/api/build-publish/config').length, 0, '读取和切换项目不能保存草稿');
  } finally { gate.resolve(); }
});
