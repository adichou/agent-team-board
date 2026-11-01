// 项目管理（Status Board「项目」模块）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：初始化前路径校验与预检不提前初始化、修改路径使旧预检失效、
// 项目移出确认与取消保留磁盘数据、失效目录检测与批量移出、隐藏模块旧深链回退需求、预检后
// 进入人工确认步骤、导入已有项目与拒绝导入未初始化目录。注册表走 lite 口径 REGISTRY_FILE
//（卷内真实主目录路径串，与生产 REGISTRY_PATH 解析同源；旧链 /mock/registry.json 退役）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, PROJECT_ROOT, BOARD_ROOT, REGISTRY_FILE } from '../lite-board.mjs';

async function openProjects(t, options = {}) {
  const f = await openBoard(t, options);
  await f.page.locator('#btnProjManage').click();
  await expect(f.page.locator('#projModalWrap')).toBeVisible();
  return f;
}

/** 场景：初始化前路径校验，预检不提前初始化；Windows 盘符 / UNC 绝对路径不被「以 / 开头」
 * 前端校验误拦（请求到达服务端）。单号 REQ-20261025-001（来源 app-orchestration-completion.mjs#previewBeforeInit、project-manage.mjs#previewAndInitProjectFlow）。 单号 REQ-20260910-005（来源 project-manage-20260910-005.test.mjs）。 单号 BUG-20261026-001（来源 project-preview-bug-20261026-001.test.mjs）。 单号 REQ-20260910-014（来源 side-entry-panel-20260910-014.test.mjs）。 单号 BUG-20261014-001（来源 win-path-form-bug-20261014-001.test.mjs）。 */
test('SC-PROJECT-01 路径校验与初始化预检', async t => {
  // 输入：空目录 /mock/new-project；项目管理→初始化模式
  const f = await openProjects(t, { seed(fs) { fs.mkdirSync('/mock/new-project', { recursive: true }); } });
  await f.page.locator('#projMode').selectOption('init');
  // 输入：先输入相对路径 relative 提交
  await f.page.locator('#projPath').fill('relative');
  await f.page.locator('#projSubmit').click();
  // 预期 1：相对路径被拒（提示绝对路径）且零预检请求
  await expect(f.page.locator('#projNotice')).toContainText('绝对路径');
  assert.equal(f.requests('POST', '/api/project/preview').length, 0, '相对路径应在前端拒绝');
  // 输入：再输入绝对路径（带首尾空格）提交解析
  await f.page.locator('#projPath').fill(' /mock/new-project ');
  await f.page.locator('#projSubmit').click();
  // 预期 2：显示目标写入位置但不创建看板（预检不提前初始化）
  await expect(f.page.locator('#projTarget')).toContainText('/mock/new-project/agent-team-board');
  assert.equal(f.requests('POST', '/api/project/preview').length, 1, '绝对路径只预检一次');
  assert.equal(f.environment.fs.exists('/mock/new-project/agent-team-board'), false, '预检不能提前初始化');
  // 输入：解析后关闭
  await f.page.locator('#projClose').click();
  // 预期 3：关闭无写入（零初始化请求）
  assert.equal(f.requests('POST', '/api/init').length, 0, '关闭预检不能初始化');
  // 输入：重新打开并输入 Windows 盘符绝对路径（前端不再以「以 / 开头」拦截）
  await f.page.locator('#btnProjManage').click();
  await f.page.locator('#projMode').selectOption('init');
  const before = f.requests('POST', '/api/project/preview').length;
  await f.page.locator('#projPath').fill('C:\\repo\\board');
  await f.page.locator('#projSubmit').click();
  // 预期 4：盘符绝对路径通过前端校验到达服务端（由服务端判定解析结果）
  await expect(f.page.locator('#projNotice')).not.toContainText('以 / 开头');
  await expect.poll(() => f.requests('POST', '/api/project/preview').length).toBeGreaterThan(before);
  // 输入：UNC 路径同理
  const after = f.requests('POST', '/api/project/preview').length;
  await f.page.locator('#projPath').fill('\\\\server\\share\\board');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projNotice')).not.toContainText('以 / 开头');
  await expect.poll(() => f.requests('POST', '/api/project/preview').length).toBeGreaterThan(after);
});

/** 场景：修改预检路径必须重新解析，不能初始化旧目标。单号 REQ-20261025-001（来源 project-manage.mjs#previewAndInitProjectFlow、app-residual-completion.mjs#projectPreviewEligibilityAndLabels）。 */
test('SC-PROJECT-02 修改路径使旧预检失效', async t => {
  // 输入：空目录 new-a/new-b；初始化模式解析 new-a
  const f = await openProjects(t, { seed(fs) { for (const root of ['/mock/new-a', '/mock/new-b']) fs.mkdirSync(root, { recursive: true }); } });
  await f.page.locator('#projMode').selectOption('init');
  await f.page.locator('#projPath').fill('/mock/new-a');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projTarget')).toContainText('/mock/new-a/agent-team-board');
  // 输入：把路径改为 new-b（未重新解析）
  await f.page.locator('#projPath').fill('/mock/new-b');
  // 预期 1：按钮回到「解析路径」
  await expect(f.page.locator('#projSubmit')).toHaveText('解析路径');
  // 输入：再次解析
  await f.page.locator('#projSubmit').click();
  // 预期 2：目标更新到 new-b，两个目录均未初始化（零 init 请求）
  await expect(f.page.locator('#projTarget')).toContainText('/mock/new-b/agent-team-board');
  assert.equal(f.requests('POST', '/api/init').length, 0, '修改目标不能自动初始化');
});

/** 场景：项目移出确认与取消。单号 REQ-20261025-001（来源 project-manage.mjs#removeProjectFlow）。 单号 REQ-20260910-005（来源 project-manage-20260910-005.test.mjs）。 单号 REQ-20260910-014（来源 side-entry-panel-20260910-014.test.mjs）。 */
test('SC-PROJECT-03 移出取消与确认保留磁盘数据', async t => {
  // 输入：已注册主项目；移出当前项目→取消
  const f = await openProjects(t);
  await f.page.locator(`[data-pj-remove="${PROJECT_ROOT}"]`).click();
  await f.page.locator('#projRemoveCancel').click();
  // 预期 1：取消保留注册且零移出请求
  await expect(f.page.locator(`[data-pj-remove="${PROJECT_ROOT}"]`)).toBeVisible();
  assert.equal(f.requests('POST', '/api/project/remove').length, 0, '取消不能移出项目');
  // 输入：再移出→确认
  await f.page.locator(`[data-pj-remove="${PROJECT_ROOT}"]`).click();
  await f.page.locator('#projRemoveOk').click();
  // 预期 2：确认移出后无项目空态，看板文件保留，只移出一次
  await expect(f.page.locator('#noProjectCard')).toBeVisible();
  assert.equal(f.environment.fs.exists(BOARD_ROOT), true, '移出不能删除用户文件');
  assert.equal(f.requests('POST', '/api/project/remove').length, 1, '确认只移出一次');
});

/** 场景：注册表中不存在的目录可检测并批量移出。单号 REQ-20261025-001（来源 project-manage.mjs#scanAndRemoveMissingFlow、project-global.mjs#healthAndScanBaseline）。 单号 REQ-20260910-010（来源 missing-dir-detect-20260910-010.test.mjs）。 */
test('SC-PROJECT-04 检测失效目录并批量移出', async t => {
  // 输入：注册表为主项目和 /mock/vanished（后者不存在）；点「检测」
  const f = await openProjects(t, { seed(fs) { fs.writeFileSync(REGISTRY_FILE, JSON.stringify({ version: 1, projects: [PROJECT_ROOT, '/mock/vanished'] })); } });
  await f.page.locator('#projScanBtn').click();
  // 预期 1：检测报告 1 个缺失目录
  await expect(f.page.locator('#projScanSummary')).toContainText('1');
  // 输入：批量移出→取消
  await f.page.locator('#projRemoveMissingBtn').click();
  await expect(f.page.locator('#projBatchConfirm')).toBeVisible();
  await f.page.locator('#projBatchCancel').click();
  // 预期 2：取消不写（零移出请求）
  assert.equal(f.requests('POST', '/api/project/remove-missing').length, 0, '取消批量移出不写入');
  // 输入：再批量移出→确认
  await f.page.locator('#projRemoveMissingBtn').click();
  await f.page.locator('#projBatchOk').click();
  // 预期 3：确认后保留主项目、移出丢失项，注册表只剩主项目
  await expect(f.page.locator('[data-pj-remove="/mock/vanished"]')).toHaveCount(0);
  await expect(f.page.locator(`[data-pj-remove="${PROJECT_ROOT}"]`)).toBeVisible();
  const registry = JSON.parse(f.environment.fs.readTextFile(REGISTRY_FILE));
  assert.deepEqual(registry.projects, [PROJECT_ROOT], '只移除不存在的项目目录');
});

/** 场景：隐藏模块的旧深链回退到需求。单号 REQ-20261025-001（来源 app-boundary-completion.mjs#navigationAndVisibilityRules、restore-completion.mjs#snapshotRejectsDeletedDrawerAndInvalidModes）。 单号 REQ-20260911-002（来源 hide-marketing-release-20260911-002.test.mjs）。 单号 REQ-20260909-013（来源 hide-modules-20260909-013.test.mjs）。 */
test('SC-PROJECT-05 隐藏模块旧深链回落需求', async t => {
  // 输入：空看板；分别直接打开 files/oncall/marketing/release 旧深链（lite 动态端口取当前页源）
  const f = await openBoard(t);
  for (const view of ['files', 'oncall', 'marketing', 'release']) {
    const url = new URL(f.page.url());
    url.searchParams.set('view', view);
    await f.page.goto(url.href);
    // 预期 1：需求可见、隐藏模块不显示，没有伪造页面入口
    await expect(f.page.locator('#reqView')).toBeVisible();
    await expect(f.page.locator(`[data-view="${view}"]`)).toHaveCount(0);
  }
});

/** 场景：初始化预检成功后按钮明确进入人工确认步骤。单号 REQ-20261025-001（来源 app-residual-completion.mjs#projectPreviewEligibilityAndLabels）。 单号 BUG-20261026-001（来源 project-preview-bug-20261026-001.test.mjs）。 */
test('SC-PROJECT-06 预检后显示确认初始化按钮', async t => {
  // 输入：尚未初始化的 /mock/new-project；填写绝对路径并解析
  const f = await openProjects(t, { seed(fs) { fs.mkdirSync('/mock/new-project', { recursive: true }); } });
  await f.page.locator('#projPath').fill('/mock/new-project');
  await f.page.locator('#projSubmit').click();
  // 预期 1：显示实际写入位置，提交按钮切换为「确认初始化」
  await expect(f.page.locator('#projTarget')).toContainText('/mock/new-project/agent-team-board');
  await expect(f.page.locator('#projSubmit')).toHaveText('确认初始化');
  // 预期 2：预检期间没有初始化写请求
  assert.equal(f.requests('POST', '/api/init').length, 0, '确认前不得初始化');
});

/** 场景：导入已初始化项目并切换，不重新初始化其数据。单号 REQ-20261025-001（来源 project-manage.mjs#importProjectFlow、project-global.mjs#projectRegistryRoundtrip）。 单号 REQ-20260830-001（来源 multi-project.test.mjs）。 单号 REQ-20260910-005（来源 project-manage-20260910-005.test.mjs）。 */
test('SC-PROJECT-07 导入已有项目与落位', async t => {
  // 输入：第二项目 /mock/second 有标准看板目录与 config（lite 多项目独立播种；原 Git
  // worktree 承接口径随 lite 化退役）；管理项目→导入模式，填写第二项目路径（带首尾空格）后提交
  const other = '/mock/second';
  const f = await openProjects(t, { seed(fs) {
    for (const name of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${other}/agent-team-board/${name}`, { recursive: true });
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
  } });
  await f.page.locator('#projMode').selectOption('import');
  await f.page.locator('#projPath').fill(` ${other} `);
  await f.page.locator('#projSubmit').click();
  // 预期 1：注册表和选择器包含第二项目，当前项目切换过去
  await expect(f.page.locator('#projectSel')).toHaveValue(other);
  const registry = JSON.parse(f.environment.fs.readTextFile(REGISTRY_FILE));
  assert.deepEqual(registry.projects, [PROJECT_ROOT, other], '导入后注册表包含两个项目');
  // 预期 2：一次导入仅注册一次，不发 init 请求（不覆盖已有配置）
  assert.equal(f.requests('POST', '/api/register').length, 1, '一次导入仅注册一次');
  assert.equal(f.requests('POST', '/api/init').length, 0, '导入已有项目不能重新初始化');
});

/** 场景：未初始化目录不能作为已有项目导入。单号 REQ-20261025-001（来源 project-manage.mjs#importProjectFlow）。 单号 REQ-20260830-001（来源 multi-project.test.mjs）。 */
test('SC-PROJECT-08 拒绝导入未初始化目录', async t => {
  // 输入：空目录 /mock/not-initialized；导入模式提交该路径
  const f = await openProjects(t, { seed(fs) { fs.mkdirSync('/mock/not-initialized', { recursive: true }); } });
  await f.page.locator('#projMode').selectOption('import');
  await f.page.locator('#projPath').fill('/mock/not-initialized');
  await f.page.locator('#projSubmit').click();
  // 预期 1：显示未初始化提示，当前项目与注册表保持
  await expect(f.page.locator('#projNotice')).toContainText(/没有看板数据/);
  await expect(f.page.locator('#projectSel')).toHaveValue(PROJECT_ROOT);
  // 预期 2：不生成看板，不污染注册表
  assert.equal(f.environment.fs.exists('/mock/not-initialized/agent-team-board'), false, '导入失败不能创建看板');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(REGISTRY_FILE)).projects, [PROJECT_ROOT], '失败导入不应污染注册表');
});
