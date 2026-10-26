import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, PROJECT_ROOT, BOARD_ROOT } from '../utils.mjs';

async function openProjects(t, options = {}) {
  const f = await openBoard(t, { backend: 'process', ...options });
  await f.page.locator('#btnProjManage').click();
  await expect(f.page.locator('#projModalWrap')).toBeVisible();
  return f;
}

/**
 * 编号：SC-PROJECT-01
 * 场景：初始化前路径校验，预检不提前初始化。
 * 输入：【文件】空目录 /mock/new-project。【界面】项目管理→初始化→先输入 relative、再输入绝对路径，解析后关闭。
 * 预期：相对路径零预检；绝对路径显示目标但不创建看板，关闭无写入。
 * 单号：REQ-20261025-001；来源：app-orchestration-completion.mjs#previewBeforeInit、project-manage.mjs#previewAndInitProjectFlow
 */
test('SC-PROJECT-01 路径校验与初始化预检', { timeout: 30_000 }, async t => {
  const f = await openProjects(t, { seed(fs) { fs.mkdirSync('/mock/new-project', { recursive: true }); } });
  await f.page.locator('#projMode').selectOption('init');
  await f.page.locator('#projPath').fill('relative');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projNotice')).toContainText('绝对路径');
  assert.equal(f.requests('POST', '/api/project/preview').length, 0, '相对路径应在前端拒绝');
  await f.page.locator('#projPath').fill(' /mock/new-project ');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projTarget')).toContainText('/mock/new-project/agent-team-board');
  assert.equal(f.requests('POST', '/api/project/preview').length, 1, '绝对路径只预检一次');
  assert.equal(f.environment.fs.exists('/mock/new-project/agent-team-board'), false, '预检不能提前初始化');
  await f.page.locator('#projClose').click();
  assert.equal(f.requests('POST', '/api/init').length, 0, '关闭预检不能初始化');
});

/**
 * 编号：SC-PROJECT-02
 * 场景：修改预检路径必须重新解析，不能初始化旧目标。
 * 输入：【文件】空目录 new-a/new-b。【界面】解析 new-a、改为 new-b、再次解析。
 * 预期：按钮回到解析路径，目标更新到 new-b，两个目录均未初始化。
 * 单号：REQ-20261025-001；来源：project-manage.mjs#previewAndInitProjectFlow、app-residual-completion.mjs#projectPreviewEligibilityAndLabels
 */
test('SC-PROJECT-02 修改路径使旧预检失效', { timeout: 30_000 }, async t => {
  const f = await openProjects(t, { seed(fs) { for (const root of ['/mock/new-a', '/mock/new-b']) fs.mkdirSync(root, { recursive: true }); } });
  await f.page.locator('#projMode').selectOption('init');
  await f.page.locator('#projPath').fill('/mock/new-a');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projTarget')).toContainText('/mock/new-a/agent-team-board');
  await f.page.locator('#projPath').fill('/mock/new-b');
  await expect(f.page.locator('#projSubmit')).toHaveText('解析路径');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projTarget')).toContainText('/mock/new-b/agent-team-board');
  assert.equal(f.requests('POST', '/api/init').length, 0, '修改目标不能自动初始化');
});

/**
 * 编号：SC-PROJECT-03
 * 场景：项目移出确认与取消。
 * 输入：【文件】已注册主项目。【界面】移出当前项目→取消，再移出→确认。
 * 预期：取消保留注册；确认移出后无项目空态，看板文件保留。
 * 单号：REQ-20261025-001；来源：project-manage.mjs#removeProjectFlow
 */
test('SC-PROJECT-03 移出取消与确认保留磁盘数据', { timeout: 30_000 }, async t => {
  const f = await openProjects(t);
  await f.page.locator(`[data-pj-remove="${PROJECT_ROOT}"]`).click();
  await f.page.locator('#projRemoveCancel').click();
  await expect(f.page.locator(`[data-pj-remove="${PROJECT_ROOT}"]`)).toBeVisible();
  assert.equal(f.requests('POST', '/api/project/remove').length, 0, '取消不能移出项目');
  await f.page.locator(`[data-pj-remove="${PROJECT_ROOT}"]`).click();
  await f.page.locator('#projRemoveOk').click();
  await expect(f.page.locator('#noProjectCard')).toBeVisible();
  assert.equal(f.environment.fs.exists(BOARD_ROOT), true, '移出不能删除用户文件');
  assert.equal(f.requests('POST', '/api/project/remove').length, 1, '确认只移出一次');
});

/**
 * 编号：SC-PROJECT-04
 * 场景：注册表中不存在的目录可检测并批量移出。
 * 输入：【文件】注册表为主项目和 /mock/vanished，后者不存在。【界面】检测→批量移出→取消，再确认移出。
 * 预期：检测报告缺失，取消不写；确认后保留主项目，移出丢失项。
 * 单号：REQ-20261025-001；来源：project-manage.mjs#scanAndRemoveMissingFlow、project-global.mjs#healthAndScanBaseline
 */
test('SC-PROJECT-04 检测失效目录并批量移出', { timeout: 30_000 }, async t => {
  const f = await openProjects(t, { seed(fs) { fs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [PROJECT_ROOT, '/mock/vanished'] })); } });
  await f.page.locator('#projScanBtn').click();
  await expect(f.page.locator('#projScanSummary')).toContainText('1');
  await f.page.locator('#projRemoveMissingBtn').click();
  await expect(f.page.locator('#projBatchConfirm')).toBeVisible();
  await f.page.locator('#projBatchCancel').click();
  assert.equal(f.requests('POST', '/api/project/remove-missing').length, 0, '取消批量移出不写入');
  await f.page.locator('#projRemoveMissingBtn').click();
  await f.page.locator('#projBatchOk').click();
  await expect(f.page.locator('[data-pj-remove="/mock/vanished"]')).toHaveCount(0);
  await expect(f.page.locator(`[data-pj-remove="${PROJECT_ROOT}"]`)).toBeVisible();
  const registry = JSON.parse(f.environment.fs.readTextFile('/mock/registry.json'));
  assert.deepEqual(registry.projects, [PROJECT_ROOT], '只移除不存在的项目目录');
});

/**
 * 编号：SC-PROJECT-05
 * 场景：隐藏模块的旧深链回退到需求。
 * 输入：【文件】空看板。【界面】分别直接打开 files/oncall/marketing/release 旧深链。
 * 预期：需求可见、隐藏模块不显示，没有伪造页面入口。
 * 单号：REQ-20261025-001；来源：app-boundary-completion.mjs#navigationAndVisibilityRules、restore-completion.mjs#snapshotRejectsDeletedDrawerAndInvalidModes
 */
test('SC-PROJECT-05 隐藏模块旧深链回落需求', { timeout: 30_000 }, async t => {
  const f = await openBoard(t, { backend: 'process' });
  for (const view of ['files', 'oncall', 'marketing', 'release']) {
    await f.page.goto(`http://127.0.0.1:8888/?project=${encodeURIComponent(PROJECT_ROOT)}&view=${view}`);
    await expect(f.page.locator('#reqView')).toBeVisible();
    await expect(f.page.locator(`[data-view="${view}"]`)).toHaveCount(0);
  }
});

/**
 * 编号：SC-PROJECT-06
 * 场景：初始化预检成功后按钮明确进入人工确认步骤。
 * 输入：【文件】尚未初始化的 /mock/new-project。【界面】填写绝对路径并解析。
 * 预期：显示实际写入位置，提交按钮切换为「确认初始化」，预检期间没有初始化写请求。
 * 单号：REQ-20261025-001；来源：app-residual-completion.mjs#projectPreviewEligibilityAndLabels
 */
test('SC-PROJECT-06 预检后显示确认初始化按钮', { timeout: 30_000 }, async t => {
  const f = await openProjects(t, { seed(fs) { fs.mkdirSync('/mock/new-project', { recursive: true }); } });
  await f.page.locator('#projPath').fill('/mock/new-project');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projTarget')).toContainText('/mock/new-project/agent-team-board');
  await expect(f.page.locator('#projSubmit')).toHaveText('确认初始化');
  assert.equal(f.requests('POST', '/api/init').length, 0, '确认前不得初始化');
});

/**
 * 编号：SC-PROJECT-07
 * 场景：导入已初始化项目并切换，不重新初始化其数据。
 * 输入：【文件】第二项目有标准看板目录与config。【Git】建立第二项目工作树。【界面】管理项目→导入→填写第二项目路径→提交。
 * 预期：注册表和选择器包含第二项目，当前项目切换过去；不发init请求，不覆盖已有配置。
 * 单号：REQ-20261025-001；来源：project-manage.mjs#importProjectFlow、project-global.mjs#projectRegistryRoundtrip
 */
test('SC-PROJECT-07 导入已有项目与落位', { timeout: 30_000 }, async t => {
  const other = '/mock/second';
  const f = await openProjects(t, { seed(fs) {
    for (const name of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${other}/agent-team-board/${name}`, { recursive: true });
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
  }, async setup(environment) { await environment.git.run(['worktree', 'add', other]); } });
  await f.page.locator('#projMode').selectOption('import');
  await f.page.locator('#projPath').fill(` ${other} `);
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projectSel')).toHaveValue(other);
  const registry = JSON.parse(f.environment.fs.readTextFile('/mock/registry.json'));
  assert.deepEqual(registry.projects, [PROJECT_ROOT, other], '导入后注册表包含两个项目');
  assert.equal(f.requests('POST', '/api/register').length, 1, '一次导入仅注册一次');
  assert.equal(f.requests('POST', '/api/init').length, 0, '导入已有项目不能重新初始化');
});

/**
 * 编号：SC-PROJECT-08
 * 场景：未初始化目录不能作为已有项目导入。
 * 输入：【文件】空目录/mock/not-initialized。【界面】导入模式提交该路径。
 * 预期：显示未初始化提示，当前项目与注册表保持，不生成看板。
 * 单号：REQ-20261025-001；来源：project-manage.mjs#importProjectFlow
 */
test('SC-PROJECT-08 拒绝导入未初始化目录', { timeout: 30_000 }, async t => {
  const f = await openProjects(t, { seed(fs) { fs.mkdirSync('/mock/not-initialized', { recursive: true }); } });
  await f.page.locator('#projMode').selectOption('import');
  await f.page.locator('#projPath').fill('/mock/not-initialized');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projNotice')).toContainText(/没有看板数据/);
  await expect(f.page.locator('#projectSel')).toHaveValue(PROJECT_ROOT);
  assert.equal(f.environment.fs.exists('/mock/not-initialized/agent-team-board'), false, '导入失败不能创建看板');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile('/mock/registry.json')).projects, [PROJECT_ROOT], '失败导入不应污染注册表');
});
