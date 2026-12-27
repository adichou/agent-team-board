// 项目管理（Status Board「项目」模块）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：初始化前路径校验与预检不提前初始化、修改路径使旧预检失效、
// 项目移出确认与取消保留磁盘数据、失效目录检测与批量移出、隐藏模块旧深链回退需求、预检后
// 进入人工确认步骤、导入已有项目与拒绝导入未初始化目录。注册表走 lite 口径 REGISTRY_FILE
//（卷内真实主目录路径串，与生产 REGISTRY_PATH 解析同源；旧链 /mock/registry.json 退役）。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT, i_REGISTRY_FILE, i_boardData, i_item } from '../../lib/lite-board.mjs';
import { i_openBatchMenu, i_openItem, i_search, i_SEL } from '../../lib/req-selectors.mjs';

async function f_openProjects(t, options = {}) {
  const f = await i_openBoard(t, options);
  await f.page.locator('#btnProjManage').click();
  await expect(f.page.locator('#projModalWrap'), "检查当前操作结果：f.page.locator('#projModalWrap')").toBeVisible();
  return f;
}

/** 场景：初始化前路径校验，预检不提前初始化；Windows 盘符 / UNC 绝对路径不被「以 / 开头」
 * 前端校验误拦（请求到达服务端）。
 * 输入：【界面】初始化模式依次提交空路径、相对路径、不存在的绝对路径、带空格的有效绝对路径、
 * Windows 盘符与 UNC 绝对路径。
 * 预期：空 / 相对路径前端拒绝且零预检请求；缺失路径提示目录不存在；有效路径显示目标写入位置
 * 但不提前初始化；盘符 / UNC 路径通过前端校验到达服务端。
 * 单号：REQ-20261025-001（来源 app-orchestration-completion.mjs#previewBeforeInit、project-manage.mjs#previewAndInitProjectFlow）；
 * REQ-20260910-005（来源 project-manage-20260910-005.test.mjs）；BUG-20261026-001（来源
 * project-preview-bug-20261026-001.test.mjs）；REQ-20260910-014（来源 side-entry-panel-20260910-014.test.mjs）；
 * BUG-20261014-001（来源 win-path-form-bug-20261014-001.test.mjs）。 */
test('SC-PROJECT-01 路径校验与初始化预检', async function test_SC_PROJECT_01_路径校验与初始化预检(t) {
  // 输入：空目录 /mock/new-project；项目管理→初始化模式
  const f = await f_openProjects(t, { seed(fs) { fs.mkdirSync('/mock/new-project', { recursive: true }); } });
  await f.page.locator('#projMode').selectOption('init');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projNotice'), "SC-PROJECT-01 路径校验与初始化预检：f.page.locator('#projNotice')").toContainText('请输入项目根目录的绝对路径');
  assert.equal(f.requests('POST', '/api/project/preview').length, 0, '空路径不能发起探测');
  // 输入：先输入相对路径 relative 提交
  await f.page.locator('#projPath').fill('relative');
  await f.page.locator('#projSubmit').click();
  // 预期 1：相对路径被拒（提示绝对路径）且零预检请求
  await expect(f.page.locator('#projNotice'), "相对路径被拒（提示绝对路径）且零预检请求：f.page.locator('#projNotice')").toContainText('绝对路径');
  assert.equal(f.requests('POST', '/api/project/preview').length, 0, '相对路径应在前端拒绝');
  await f.page.locator('#projPath').fill('/mock/not-exist'); await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projNotice'), "相对路径被拒（提示绝对路径）且零预检请求：f.page.locator('#projNotice')").toContainText('项目目录不存在');
  // 输入：再输入绝对路径（带首尾空格）提交解析
  await f.page.locator('#projPath').fill(' /mock/new-project ');
  await f.page.locator('#projSubmit').click();
  // 预期 2：显示目标写入位置但不创建看板（预检不提前初始化）
  await expect(f.page.locator('#projTarget'), "显示目标写入位置但不创建看板（预检不提前初始化）：f.page.locator('#projTarget')").toContainText('/mock/new-project/agent-team-board');
  assert.equal(f.requests('POST', '/api/project/preview').length, 2, '缺失路径和有效绝对路径各预检一次');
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
  await expect(f.page.locator('#projNotice'), "盘符绝对路径通过前端校验到达服务端（由服务端判定解析结果）：f.page.locator('#projNotice')").not.toContainText('以 / 开头');
  await expect.poll(() => f.requests('POST', '/api/project/preview').length, { message: "盘符绝对路径通过前端校验到达服务端（由服务端判定解析结果）：() => f.requests('POST', '/api/project/preview').length" }).toBeGreaterThan(before);
  // 输入：UNC 路径同理
  const after = f.requests('POST', '/api/project/preview').length;
  await f.page.locator('#projPath').fill('\\\\server\\share\\board');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projNotice'), "盘符绝对路径通过前端校验到达服务端（由服务端判定解析结果）：f.page.locator('#projNotice')").not.toContainText('以 / 开头');
  await expect.poll(() => f.requests('POST', '/api/project/preview').length, { message: "盘符绝对路径通过前端校验到达服务端（由服务端判定解析结果）：() => f.requests('POST', '/api/project/preview').length" }).toBeGreaterThan(after);
});

/** 场景：修改预检路径必须重新解析，不能初始化旧目标。
 * 输入：【界面】初始化模式解析 new-a 后把路径改为 new-b（未重新解析），再点解析。
 * 预期：改路径后按钮回到「解析路径」；重新解析目标更新到 new-b；两个目录均未初始化（零 init
 * 请求）。
 * 单号：REQ-20261025-001（来源 project-manage.mjs#previewAndInitProjectFlow、app-residual-completion.mjs#projectPreviewEligibilityAndLabels）。 */
test('SC-PROJECT-02 修改路径使旧预检失效', async function test_SC_PROJECT_02_修改路径使旧预检失效(t) {
  // 输入：空目录 new-a/new-b；初始化模式解析 new-a
  const f = await f_openProjects(t, { seed(fs) { for (const root of ['/mock/new-a', '/mock/new-b']) fs.mkdirSync(root, { recursive: true }); } });
  await f.page.locator('#projMode').selectOption('init');
  await f.page.locator('#projPath').fill('/mock/new-a');
  await f.page.locator('#projSubmit').click();
  await expect(f.page.locator('#projTarget'), "SC-PROJECT-02 修改路径使旧预检失效：f.page.locator('#projTarget')").toContainText('/mock/new-a/agent-team-board');
  // 输入：把路径改为 new-b（未重新解析）
  await f.page.locator('#projPath').fill('/mock/new-b');
  // 预期 1：按钮回到「解析路径」
  await expect(f.page.locator('#projSubmit'), "按钮回到「解析路径」：f.page.locator('#projSubmit')").toHaveText('解析路径');
  // 输入：再次解析
  await f.page.locator('#projSubmit').click();
  // 预期 2：目标更新到 new-b，两个目录均未初始化（零 init 请求）
  await expect(f.page.locator('#projTarget'), "目标更新到 new-b，两个目录均未初始化（零 init 请求）：f.page.locator('#projTarget')").toContainText('/mock/new-b/agent-team-board');
  assert.equal(f.requests('POST', '/api/init').length, 0, '修改目标不能自动初始化');
});

/** 场景：项目移出确认与取消，移出最后一个项目后选择器显示空态。
 * 输入：【界面】项目管理面板先取消移出当前项目，再确认移出。
 * 预期：取消保留注册且零移出请求；确认移出后无项目空态、看板文件保留、只移出一次。
 * 单号：REQ-20261025-001（来源 project-manage.mjs#removeProjectFlow）；REQ-20260910-005、
 * REQ-20260910-014、BUG-20260921-011。 */
test('SC-PROJECT-03 移出取消与确认保留磁盘数据', async function test_SC_PROJECT_03_移出取消与确认保留磁盘数据(t) {
  // 输入：已注册主项目；移出当前项目→取消
  const f = await f_openProjects(t);
  await f.page.locator(`[data-pj-remove="${i_PROJECT_ROOT}"]`).click();
  await f.page.locator('#projRemoveCancel').click();
  // 预期 1：取消保留注册且零移出请求
  await expect(f.page.locator(`[data-pj-remove="${i_PROJECT_ROOT}"]`), "取消保留注册且零移出请求：f.page.locator(`[data-pj-remove=\"${t_PROJECT_ROOT}\"]`)").toBeVisible();
  assert.equal(f.requests('POST', '/api/project/remove').length, 0, '取消不能移出项目');
  // 输入：再移出→确认
  await f.page.locator(`[data-pj-remove="${i_PROJECT_ROOT}"]`).click();
  await f.page.locator('#projRemoveOk').click();
  // 预期 2：确认移出后无项目空态，看板文件保留，只移出一次
  await expect(f.page.locator('#noProjectCard'), "确认移出后无项目空态，看板文件保留，只移出一次：f.page.locator('#noProjectCard')").toBeVisible();
  await expect(f.page.locator('#projectSel'), "确认移出后无项目空态，看板文件保留，只移出一次：f.page.locator('#projectSel')").toBeVisible();
  await expect(f.page.locator('#projectSel'), "确认移出后无项目空态，看板文件保留，只移出一次：f.page.locator('#projectSel')").toContainText('暂无项目');
  await expect(f.page.locator('#projectSel'), "确认移出后无项目空态，看板文件保留，只移出一次：f.page.locator('#projectSel')").toBeDisabled();
  assert.equal(f.environment.fs.exists(i_BOARD_ROOT), true, '移出不能删除用户文件');
  assert.equal(f.requests('POST', '/api/project/remove').length, 1, '确认只移出一次');
});

/** 场景：注册表中不存在的目录可检测并批量移出。
 * 输入：【数据】注册表登记一个真实项目与一个不存在目录；【界面】点「检测」后先取消批量移出、
 * 再确认。
 * 预期：检测报告缺失目录数；取消不写（零移出请求）；确认后保留主项目、移出丢失项，注册表
 * 只剩主项目。
 * 单号：REQ-20261025-001（来源 project-manage.mjs#scanAndRemoveMissingFlow、project-global.mjs#healthAndScanBaseline）；
 * REQ-20260910-010（来源 missing-dir-detect-20260910-010.test.mjs）。 */
test('SC-PROJECT-04 检测失效目录并批量移出', async function test_SC_PROJECT_04_检测失效目录并批量移出(t) {
  // 输入：注册表为主项目和 /mock/vanished（后者不存在）；点「检测」
  const f = await f_openProjects(t, { seed(fs) { fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, '/mock/vanished'] })); } });
  await f.page.locator('#projScanBtn').click();
  // 预期 1：检测报告 1 个缺失目录
  await expect(f.page.locator('#projScanSummary'), "检测报告 1 个缺失目录：f.page.locator('#projScanSummary')").toContainText('1');
  // 输入：批量移出→取消
  await f.page.locator('#projRemoveMissingBtn').click();
  await expect(f.page.locator('#projBatchConfirm'), "检测报告 1 个缺失目录：f.page.locator('#projBatchConfirm')").toBeVisible();
  await f.page.locator('#projBatchCancel').click();
  // 预期 2：取消不写（零移出请求）
  assert.equal(f.requests('POST', '/api/project/remove-missing').length, 0, '取消批量移出不写入');
  // 输入：再批量移出→确认
  await f.page.locator('#projRemoveMissingBtn').click();
  await f.page.locator('#projBatchOk').click();
  // 预期 3：确认后保留主项目、移出丢失项，注册表只剩主项目
  await expect(f.page.locator('[data-pj-remove="/mock/vanished"]'), "确认后保留主项目、移出丢失项，注册表只剩主项目：f.page.locator('[data-pj-remove=\"/mock/vanished\"]')").toHaveCount(0);
  await expect(f.page.locator(`[data-pj-remove="${i_PROJECT_ROOT}"]`), "确认后保留主项目、移出丢失项，注册表只剩主项目：f.page.locator(`[data-pj-remove=\"${t_PROJECT_ROOT}\"]`)").toBeVisible();
  const registry = JSON.parse(f.environment.fs.readTextFile(i_REGISTRY_FILE));
  assert.deepEqual(registry.projects, [i_PROJECT_ROOT], '只移除不存在的项目目录');
});

/** 场景：隐藏模块的旧深链回退到需求。
 * 输入：【界面】分别用 files / oncall / marketing / release 旧深链参数直接打开页面。
 * 预期：需求视图可见、隐藏模块不显示、没有伪造页面入口。
 * 单号：REQ-20261025-001（来源 app-boundary-completion.mjs#navigationAndVisibilityRules、
 * restore-completion.mjs#snapshotRejectsDeletedDrawerAndInvalidModes）；REQ-20260911-002（来源
 * hide-marketing-release-20260911-002.test.mjs）；REQ-20260909-013（来源 hide-modules-20260909-013.test.mjs）。 */
test('SC-PROJECT-05 隐藏模块旧深链回落需求', async function test_SC_PROJECT_05_隐藏模块旧深链回落需求(t) {
  // 输入：空看板；分别直接打开 files/oncall/marketing/release 旧深链（lite 动态端口取当前页源）
  const f = await i_openBoard(t);
  for (const view of ['files', 'oncall', 'marketing', 'release']) {
    const url = new URL(f.page.url());
    url.searchParams.set('view', view);
    await f.page.goto(url.href);
    // 预期 1：需求可见、隐藏模块不显示，没有伪造页面入口
    await expect(f.page.locator('#reqView'), "需求可见、隐藏模块不显示，没有伪造页面入口：f.page.locator('#reqView')").toBeVisible();
    await expect(f.page.locator(`[data-view="${view}"]`), "需求可见、隐藏模块不显示，没有伪造页面入口：f.page.locator(`[data-view=\"${view}\"]`)").toHaveCount(0);
  }
});

/** 场景：初始化预检成功后按钮明确进入人工确认步骤。
 * 输入：【界面】初始化模式填写绝对路径并解析。
 * 预期：显示实际写入位置、提交按钮切换为「确认初始化」；预检期间没有初始化写请求。
 * 单号：REQ-20261025-001（来源 app-residual-completion.mjs#projectPreviewEligibilityAndLabels）；
 * BUG-20261026-001（来源 project-preview-bug-20261026-001.test.mjs）。 */
test('SC-PROJECT-06 预检后显示确认初始化按钮', async function test_SC_PROJECT_06_预检后显示确认初始化按钮(t) {
  // 输入：尚未初始化的 /mock/new-project；填写绝对路径并解析
  const f = await f_openProjects(t, { seed(fs) { fs.mkdirSync('/mock/new-project', { recursive: true }); } });
  await f.page.locator('#projPath').fill('/mock/new-project');
  await f.page.locator('#projSubmit').click();
  // 预期 1：显示实际写入位置，提交按钮切换为「确认初始化」
  await expect(f.page.locator('#projTarget'), "显示实际写入位置，提交按钮切换为「确认初始化」：f.page.locator('#projTarget')").toContainText('/mock/new-project/agent-team-board');
  await expect(f.page.locator('#projSubmit'), "显示实际写入位置，提交按钮切换为「确认初始化」：f.page.locator('#projSubmit')").toHaveText('确认初始化');
  // 预期 2：预检期间没有初始化写请求
  assert.equal(f.requests('POST', '/api/init').length, 0, '确认前不得初始化');
});

/** 场景：导入已初始化项目并切换，不重新初始化其数据。
 * 输入：【数据】第二项目有标准看板目录与 config；【界面】导入模式填写第二项目路径（带首尾
 * 空格）提交。
 * 预期：注册表和选择器包含第二项目、当前项目切换过去；一次导入仅注册一次、不发 init 请求
 * （不覆盖已有配置）。
 * 单号：REQ-20261025-001（来源 project-manage.mjs#importProjectFlow、project-global.mjs#projectRegistryRoundtrip）；
 * REQ-20260830-001（来源 multi-project.test.mjs）；REQ-20260910-005（来源 project-manage-20260910-005.test.mjs）。 */
test('SC-PROJECT-07 导入已有项目与落位', async function test_SC_PROJECT_07_导入已有项目与落位(t) {
  // 输入：第二项目 /mock/second 有标准看板目录与 config（lite 多项目独立播种；原 Git
  // worktree 承接口径随 lite 化退役）；管理项目→导入模式，填写第二项目路径（带首尾空格）后提交
  const other = '/mock/second';
  const f = await f_openProjects(t, { seed(fs) {
    for (const name of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${other}/agent-team-board/${name}`, { recursive: true });
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
  } });
  await f.page.locator('#projMode').selectOption('import');
  await f.page.locator('#projPath').fill(` ${other} `);
  await f.page.locator('#projSubmit').click();
  // 预期 1：注册表和选择器包含第二项目，当前项目切换过去
  await expect(f.page.locator('#projectSel'), "注册表和选择器包含第二项目，当前项目切换过去：f.page.locator('#projectSel')").toHaveValue(other);
  const registry = JSON.parse(f.environment.fs.readTextFile(i_REGISTRY_FILE));
  assert.deepEqual(registry.projects, [i_PROJECT_ROOT, other], '导入后注册表包含两个项目');
  // 预期 2：一次导入仅注册一次，不发 init 请求（不覆盖已有配置）
  assert.equal(f.requests('POST', '/api/register').length, 1, '一次导入仅注册一次');
  assert.equal(f.requests('POST', '/api/init').length, 0, '导入已有项目不能重新初始化');
});

/** 场景：导入注册响应迟到仍完成入册与切换（与 SC-PROJECT-07 同口径，迟到不丢失不重复），主项目数据不被污染。
 * 输入：【接口】第二项目导入的注册 POST 响应被闸门挂起；【界面】提交导入后先切回主项目，
 * 放行迟到响应后再切回。
 * 预期：导入完成即切换到新项目（迟到响应不丢失切换）；注册表收录两项目、零 init 请求；主
 * 项目数据完好（原需求仍可见）。
 * 单号：REQ-20261031-004（来源 application-composition.mjs#creationUsesOneFactoryAndFreezesRequestProject 迟到放行段）。 */
test('SC-PROJECT-09 导入迟到不改变当前项目', async function test_SC_PROJECT_09_导入迟到不改变当前项目(t) {
  // 输入：主项目已有一条待接受需求；第三项目 /mock/late 有标准看板目录与 config；其导入的
  // 注册 POST 响应被闸门挂起
  const seeded = i_item(1, { title: '主项目原需求' });
  const late = '/mock/late';
  const f = await f_openProjects(t, i_boardData({ items: [seeded], seed(fs) {
    for (const name of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${late}/agent-team-board/${name}`, { recursive: true });
    fs.writeFileSync(`${late}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
  } }));
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/register', phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：① 导入模式提交 /mock/late（注册在途）后先经选择器切回主项目
    await f.page.locator('#projMode').selectOption('import');
    await f.page.locator('#projPath').fill(late);
    await f.page.locator('#projSubmit').click();
    await expect.poll(() => f.requests('POST', '/api/register').length, { message: "SC-PROJECT-09 导入迟到不改变当前项目：() => f.requests('POST', '/api/register').length" }).toBe(1);
    await f.page.locator('#projectSel').selectOption(i_PROJECT_ROOT);
    await expect(f.page.locator('#projectSel'), "SC-PROJECT-09 导入迟到不改变当前项目：f.page.locator('#projectSel')").toHaveValue(i_PROJECT_ROOT);
    // 输入：② 释放迟到的注册响应
    gate.resolve();
    await expect.poll(() => f.requests('POST', '/api/register').filter(r => r.response).length, { message: "SC-PROJECT-09 导入迟到不改变当前项目：() => f.requests('POST', '/api/register').filter(r => r.response).length" }).toBe(1);
    // 预期 1：导入完成即切换（与 SC-PROJECT-07 同口径，迟到响应不丢失切换）——选择器落到 /mock/late
    await expect(f.page.locator('#projectSel'), "导入完成即切换（与 SC-PROJECT-07 同口径，迟到响应不丢失切换）——选择器落到 /mock/late：f.page.locator('#projectSel')").toHaveValue(late);
    // 预期 2：注册表收录两项目、零 init 请求（迟到导入不重新初始化）
    assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_REGISTRY_FILE)).projects, [i_PROJECT_ROOT, late], '迟到导入仍完成入册');
    assert.equal(f.requests('POST', '/api/init').length, 0, '迟到导入不能重新初始化');
    // 输入：③ 切回主项目
    await f.page.locator('#projectSel').selectOption(i_PROJECT_ROOT);
    // 预期 3：主项目数据完好——原需求仍可见可读
    await expect(f.page.locator('#reqView'), "主项目数据完好——原需求仍可见可读：f.page.locator('#reqView')").toBeVisible();
    await expect(f.page.locator(`#reqList .req-row[data-id="${seeded.id}"]`), "主项目数据完好——原需求仍可见可读：f.page.locator(`#reqList .req-row[data-id=\"${seeded.id}\"]`)").toBeVisible();
  } finally { gate.resolve(); }
});

/** 场景：未初始化目录不能作为已有项目导入。
 * 输入：【数据】空目录；【界面】导入模式提交该路径。
 * 预期：显示未初始化提示、当前项目与注册表保持；不生成看板、不污染注册表。
 * 单号：REQ-20261025-001（来源 project-manage.mjs#importProjectFlow）；REQ-20260830-001
 * （来源 multi-project.test.mjs）。 */
test('SC-PROJECT-08 拒绝导入未初始化目录', async function test_SC_PROJECT_08_拒绝导入未初始化目录(t) {
  // 输入：空目录 /mock/not-initialized；导入模式提交该路径
  const f = await f_openProjects(t, { seed(fs) { fs.mkdirSync('/mock/not-initialized', { recursive: true }); } });
  await f.page.locator('#projMode').selectOption('import');
  await f.page.locator('#projPath').fill('/mock/not-initialized');
  await f.page.locator('#projSubmit').click();
  // 预期 1：显示未初始化提示，当前项目与注册表保持
  await expect(f.page.locator('#projNotice'), "显示未初始化提示，当前项目与注册表保持：f.page.locator('#projNotice')").toContainText(/没有看板数据/);
  await expect(f.page.locator('#projectSel'), "显示未初始化提示，当前项目与注册表保持：f.page.locator('#projectSel')").toHaveValue(i_PROJECT_ROOT);
  // 预期 2：不生成看板，不污染注册表
  assert.equal(f.environment.fs.exists('/mock/not-initialized/agent-team-board'), false, '导入失败不能创建看板');
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_REGISTRY_FILE)).projects, [i_PROJECT_ROOT], '失败导入不应污染注册表');
});

/** 场景：注册表读取失败时新建表单目标条明确报错并禁用提交（不猜测项目名），经选择器重试成功后恢复。
 * 输入：【接口】首轮 GET /api/health 注入一次性 503 故障；【界面】打开新建表单看目标项目条，
 * 经选择器重试占位触发注册表重拉。
 * 预期：失败态下选择器出现重试占位、目标条明确「无法确认目标项目」、提交按钮禁用；重试成功
 * 后目标条恢复当前项目与路径、提交恢复可用。
 * 单号：REQ-20261031-004（来源 app-residual-completion.mjs#projectPreviewEligibilityAndLabels）；
 * BUG-20260921-011（来源 bug-20260921-011.test.mjs T5/T6 失败态与重试接线段）。 */
test('SC-PROJECT-10 注册表失败禁用创建并重试恢复', async function test_SC_PROJECT_10_注册表失败禁用创建并重试恢复(t) {
  // 输入：首轮 GET /api/health 注入一次性 503「注册表暂不可读」（项目列表进入失败态）
  const f = await i_openBoard(t, { faults: [{ method: 'GET', path: '/api/health', status: 503, body: { error: '注册表暂不可读' }, once: true }] });
  // 预期 1：项目选择器进入失败态——出现「加载失败，点此重试」占位
  await expect(f.page.locator('#projectSel'), "项目选择器进入失败态——出现「加载失败，点此重试」占位：f.page.locator('#projectSel')").toContainText('加载失败');
  // 输入：打开新建表单看目标项目条
  await f.page.locator('#btnNew').click();
  // 预期 2：目标条明确「无法确认目标项目」，两个提交按钮禁用（不会静默创建到猜测项目）
  await expect(f.page.locator('#newProjBanner'), "目标条明确「无法确认目标项目」，两个提交按钮禁用（不会静默创建到猜测项目）：f.page.locator('#newProjBanner')").toContainText('无法确认目标项目');
  await expect(f.page.locator('#fSubmit'), "目标条明确「无法确认目标项目」，两个提交按钮禁用（不会静默创建到猜测项目）：f.page.locator('#fSubmit')").toBeDisabled();
  await expect(f.page.locator('#fSubmitAccept'), "目标条明确「无法确认目标项目」，两个提交按钮禁用（不会静默创建到猜测项目）：f.page.locator('#fSubmitAccept')").toBeDisabled();
  // 输入：保持表单开着，通过选择器的重试占位触发注册表重拉
  await f.page.locator('#projectSel').selectOption('__retry__');
  // 预期 3：重试成功后目标条恢复当前项目与路径，提交恢复可用
  await expect(f.page.locator('#newProjBanner'), "重试成功后目标条恢复当前项目与路径，提交恢复可用：f.page.locator('#newProjBanner')").toContainText(i_PROJECT_ROOT);
  await expect(f.page.locator('#fSubmit'), "重试成功后目标条恢复当前项目与路径，提交恢复可用：f.page.locator('#fSubmit')").toBeEnabled();
  await expect(f.page.locator('#fSubmitAccept'), "重试成功后目标条恢复当前项目与路径，提交恢复可用：f.page.locator('#fSubmitAccept')").toBeEnabled();
});

/**
 * 场景：URL 深链保留项目与模块；当前项目不在注册表时选择器补入展示但不改写注册表文件。
 * 输入：【界面】带 project+view=runs 深链重进；再带未注册项目 /mock/deep-view 的深链重进。
 * 预期：runs 模块与项目选择器按深链落位；未注册项目被选择器补入展示且注册表文件保持原样。
 * 单号 REQ-20261031-004（来源 app-boundary-completion.mjs#navigationAndVisibilityRules 深链/选择器段）。
 * 单号：REQ-20261031-004。 */
test('SC-PROJECT-11 深链保留项目与模块且不改注册表', async function test_SC_PROJECT_11_深链保留项目与模块且不改注册表(t) {
  const f = await i_openBoard(t);
  // 输入：带 project+view=runs 深链重进
  const url = new URL(f.page.url());
  url.searchParams.set('view', 'runs');
  await f.page.goto(url.href);
  // 预期 1：深链模块与项目选择器落位
  await expect(f.page.locator('#runsView'), "深链模块与项目选择器落位：f.page.locator('#runsView')").toBeVisible();
  await expect(f.page.locator('#projectSel'), "深链模块与项目选择器落位：f.page.locator('#projectSel')").toHaveValue(i_PROJECT_ROOT);
  // 输入：带未注册项目 /mock/deep-view 的深链重进（无看板数据）
  url.searchParams.set('project', '/mock/deep-view');
  await f.page.goto(url.href);
  // 预期 2：选择器补入未注册的深链项目展示
  await expect(f.page.locator('#projectSel'), "选择器补入未注册的深链项目展示：f.page.locator('#projectSel')").toHaveValue('/mock/deep-view');
  // 预期 3：注册表文件不被深链改写（仍只有主项目）
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_REGISTRY_FILE)).projects, [i_PROJECT_ROOT], '深链补入选择器不能改写注册表');
});

/**
 * 场景：浏览快照恢复构建模块子页签——分支浏览已退役（REQ-20261220-008），旧快照 branches
 * 页签值回落版本计划内容（导航视图已随 BUG-20261221-010 整链路移除，回落证据从「versions
 * 页签 active」改为「版本计划页签行照常呈现」）；未知模块深链回落需求列表。
 * 输入：【界面】写入含 build 子页签 branches 的旧浏览快照后带 view=build 重进；再带 view=zzz 重进。
 * 预期：旧 branches 值回落版本计划内容（不报错不落空，无任何导航页签按钮）；未知模块参数被忽略（沿用快照模块）。
 * 单号 REQ-20261031-004（来源 app-boundary-completion.mjs#navigationAndVisibilityRules 深链/选择器段）；回落口径 REQ-20261220-008；断言口径随 BUG-20261221-010 修订。
 * 单号：REQ-20261220-008；BUG-20261221-010；REQ-20261031-004。 */
test('SC-PROJECT-12 构建页签快照恢复与未知模块回落', async function test_SC_PROJECT_12_构建页签快照恢复与未知模块回落(t) {
  // REQ-20261219-004 修订：本例深链进入发布模块，显式开启发布模块保持原口径
  const f = await i_openBoard(t, { storageSeed: { 'atb.moduleFlags.build': 'on' } });
  // 输入：写入旧浏览快照（build 子页签 branches，分支浏览已退役），带 view=build 重进
  await f.page.evaluate(([key, snapshot]) => sessionStorage.setItem(key, JSON.stringify(snapshot)),
    ['atb.viewstate:/mock/project', { v: 1, view: 'build', build: { tab: 'branches' } }]);
  const url = new URL(f.page.url());
  url.searchParams.set('view', 'build');
  await f.page.goto(url.href);
  // 预期 1：已退役的 branches 旧页签值回落版本计划内容（构建视图可见，不报错不落空）
  await expect(f.page.locator('#buildView'), "已退役的 branches 旧页签值回落版本计划内容：f.page.locator('#buildView')").toBeVisible();
  await expect(f.page.locator('#buildView .bld-ver-tabs'), '回落后应直接呈现版本计划页签行').toBeVisible();
  // 预期 2（BUG-20261221-010 新口径；未实现时此断言红灯）：导航整链移除后无任何模块导航页签按钮
  assert.equal(await f.page.locator('#buildView [data-bld-tab]').count(), 0, '构建模块导航整链移除后不应有任何 data-bld-tab 页签按钮');
  // 输入：带未知模块参数重进
  url.searchParams.set('view', 'zzz');
  await f.page.goto(url.href);
  // 预期 3：未知模块参数被忽略——沿用快照模块（构建页仍可见，不因非法值落空）
  await expect(f.page.locator('#buildView'), "未知模块参数被忽略——沿用快照模块（构建页仍可见，不因非法值落空）：f.page.locator('#buildView')").toBeVisible();
});

/**
 * 场景：关闭项目面板先清除移出/批量确认态再恢复焦点到触发按钮。
 * 输入：【界面】打开项目管理，触发单项移出确认后直接关闭面板（focus 关闭）。
 * 预期：面板与两种确认框一并隐藏；焦点回到项目管理入口按钮。
 * 单号 REQ-20261031-004（来源 app-residual-completion.mjs#closeProjectPanelClearsConfirmationBeforeFocus 关闭段）。
 * 单号：REQ-20261031-004。 */
test('SC-PROJECT-13 关闭面板清确认并还焦点', async function test_SC_PROJECT_13_关闭面板清确认并还焦点(t) {
  const f = await i_openBoard(t);
  await f.page.locator('#btnProjManage').click();
  await expect(f.page.locator('#projModalWrap'), "SC-PROJECT-13 关闭面板清确认并还焦点：f.page.locator('#projModalWrap')").toBeVisible();
  // 输入：触发单项移出确认后关闭面板（明确不恢复焦点的关闭路径）
  await f.page.locator(`[data-pj-remove="${i_PROJECT_ROOT}"]`).click();
  await expect(f.page.locator('#projRemoveOk'), "SC-PROJECT-13 关闭面板清确认并还焦点：f.page.locator('#projRemoveOk')").toBeVisible();
  await f.page.locator('#projClose').click();
  // 预期 1：面板与移出确认一并隐藏
  await expect(f.page.locator('#projModalWrap'), "面板与移出确认一并隐藏：f.page.locator('#projModalWrap')").toBeHidden();
  await expect(f.page.locator('#projRemoveOk'), "面板与移出确认一并隐藏：f.page.locator('#projRemoveOk')").toBeHidden();
  await expect(f.page.locator('#projBatchConfirm'), "面板与移出确认一并隐藏：f.page.locator('#projBatchConfirm')").toBeHidden();
  // 预期 2：焦点回到项目管理入口
  await expect(f.page.locator('#btnProjManage'), "焦点回到项目管理入口：f.page.locator('#btnProjManage')").toBeFocused();
  // 预期 3：关闭不清注册（零移出请求）
  assert.equal(f.requests('POST', '/api/project/remove').length, 0, '关闭面板不得移出项目');
});

/**
 * 场景：浏览快照按项目隔离——两个项目各自的档位浏览态互不串扰。
 * 输入：【界面】主项目切「已接受」档；导入第二项目后切「已完成」档；切回主项目刷新。
 * 预期：主项目刷新后回默认档——第二项目的「已完成」浏览态不串扰（快照按项目键隔离）。
 * 单号 REQ-20261031-004（来源 board-snapshot.mjs 快照项目隔离段）。 单号 BUG-20261102-001（来源 bug-20261102-001.test.mjs，切项目需求档位不跨项目串档）。
 * 单号：REQ-20261031-004；BUG-20261102-001。 */
test('SC-PROJECT-14 浏览快照项目隔离', async function test_SC_PROJECT_14_浏览快照项目隔离(t) {
  const a = i_item(1, { status: 'accepted' }), done = i_item(2, { status: 'done' });
  const second = '/mock/snap-second';
  const f = await i_openBoard(t, i_boardData({ items: [a, done], seed(fs) {
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${second}/agent-team-board/${dir}`, { recursive: true });
    fs.writeFileSync(`${second}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, second] }));
  } }));
  // 输入：主项目切「已接受」档（快照落盘）
  await f.page.locator('#filterBar [data-filter="accepted"]').click();
  await expect(f.page.locator('#filterBar [data-filter="accepted"]'), "SC-PROJECT-14 浏览快照项目隔离：f.page.locator('#filterBar [data-filter=\"accepted\"]')").toHaveClass(/active/);
  // 输入：切到第二项目并切「已完成」档，再切回主项目刷新
  await f.page.locator('#projectSel').selectOption(second);
  await f.page.locator('#filterBar [data-filter="done"]').click();
  await expect(f.page.locator('#filterBar [data-filter="done"]'), "SC-PROJECT-14 浏览快照项目隔离：f.page.locator('#filterBar [data-filter=\"done\"]')").toHaveClass(/active/);
  await f.page.locator('#projectSel').selectOption(i_PROJECT_ROOT);
  await f.page.reload();
  // 预期：第二项目的「已完成」档不串扰主项目——done 不为 active，主项目回默认档
  await expect(f.page.locator('#filterBar [data-filter="done"]'), "第二项目的「已完成」档不串扰主项目——done 不为 active，主项目回默认档：f.page.locator('#filterBar [data-filter=\"done\"]')").not.toHaveClass(/active/);
  await expect(f.page.locator('#filterBar [data-filter="submitted"]'), "第二项目的「已完成」档不串扰主项目——done 不为 active，主项目回默认档：f.page.locator('#filterBar [data-filter=\"submitted\"]')").toHaveClass(/active/);
});

/**
 * 场景：移出非当前项目保留当前详情；移出当前项目切到剩余项目；移出最后项目显示空态。
 * 输入：【文件】三个已注册项目及主项目条目；【界面】依次移出第三项目、当前主项目、剩余第二项目并确认。
 * 预期：非当前移出不关闭详情；当前移出清理旧详情并选剩余项；最后无项目且禁止创建；所有磁盘数据保留。
 * 单号：REQ-20261031-004；来源project-manage.mjs#removeProjectFlow、refreshProjectRegistryStateTransitions、applyProjectListConvergence。
 */
test('SC-PROJECT-17 移出项目三态与列表收敛', async function test_SC_PROJECT_17_移出项目三态与列表收敛(t) {
  // 输入：【文件】三个已注册项目及主项目条目；【界面】依次移出第三项目、当前主项目、剩余第二项目并确认。
  const a = i_item(1), other = '/mock/remove-second', third = '/mock/remove-third';
  const f = await i_openBoard(t, i_boardData({ items: [a], seed(fs) {
    for (const root of [other, third]) {
      for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) fs.mkdirSync(`${root}/agent-team-board/${dir}`);
      fs.writeFileSync(`${root}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, counters: { requirement: 0, bug: 0 } }));
    }
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, other, third] }));
  } }));
  await i_openItem(f, a.id);
  await f.page.locator('#btnProjManage').click();
  await expect(f.page.locator('#projMode'), "SC-PROJECT-17 移出项目三态与列表收敛：f.page.locator('#projMode')").toHaveValue('init');
  await f.page.locator(`[data-pj-remove="${third}"]`).click();
  await f.page.locator('#projRemoveOk').click();
  await expect(f.page.locator('#projectSel'), "SC-PROJECT-17 移出项目三态与列表收敛：f.page.locator('#projectSel')").toHaveValue(i_PROJECT_ROOT);
  await expect(f.page.locator(i_SEL.drawerTitle), "SC-PROJECT-17 移出项目三态与列表收敛：f.page.locator(t_SEL.drawerTitle)").toContainText(a.title);
  await f.page.locator(`[data-pj-remove="${i_PROJECT_ROOT}"]`).click();
  await f.page.locator('#projRemoveOk').click();
  await expect(f.page.locator('#projectSel'), "SC-PROJECT-17 移出项目三态与列表收敛：f.page.locator('#projectSel')").toHaveValue(other);
  await expect(f.page.locator(i_SEL.drawerTitle), "SC-PROJECT-17 移出项目三态与列表收敛：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  await f.page.locator(`[data-pj-remove="${other}"]`).click();
  await f.page.locator('#projRemoveOk').click();
  await expect(f.page.locator('#noProjectCard'), "SC-PROJECT-17 移出项目三态与列表收敛：f.page.locator('#noProjectCard')").toBeVisible();
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_REGISTRY_FILE)).projects, [], '最后项目移出后注册表应为空');
  for (const root of [i_PROJECT_ROOT, other, third]) assert.equal(f.environment.fs.exists(`${root}/agent-team-board`), true, '移出不能删除项目数据');
  assert.equal(f.requests('POST', '/api/project/remove').length, 3, '三个明确确认各移出一次');
});

/**
 * 场景：重复导入已有项目不重复登记，注册表读取失败不清空磁盘数据，重试恢复。
 * 输入：【文件】未注册的已初始化第二项目；【界面】导入两次，挂起一次health故障，经选择器重试。
 * 预期：重复导入后仅一条注册；失败明确显示，既有注册表不变；重试恢复目标、零重复初始化。
 * 单号：REQ-20261031-004；来源project-manage.mjs#importProjectFlow、refreshProjectRegistryStateTransitions。
 */
test('SC-PROJECT-18 重复导入与注册表失败恢复', async function test_SC_PROJECT_18_重复导入与注册表失败恢复(t) {
  // 输入：【文件】未注册的已初始化第二项目；【界面】导入两次，挂起一次health故障，经选择器重试。
  const other = '/mock/import-again';
  const f = await f_openProjects(t, { seed(fs) {
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) fs.mkdirSync(`${other}/agent-team-board/${dir}`);
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, counters: { requirement: 0, bug: 0 } }));
  } });
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt) await f.page.locator('#btnProjManage').click();
    await f.page.locator('#projMode').selectOption('import');
    await f.page.locator('#projPath').fill(other);
    await f.page.locator('#projSubmit').click();
    await expect(f.page.locator('#projModalWrap'), "SC-PROJECT-18 重复导入与注册表失败恢复：f.page.locator('#projModalWrap')").toBeHidden();
    await expect(f.page.locator('#projectSel'), "SC-PROJECT-18 重复导入与注册表失败恢复：f.page.locator('#projectSel')").toHaveValue(other);
  }
  const calls = f.requests('POST', '/api/register');
  assert.equal(calls.length, 2, '每次显式导入各请求一次');
  assert.equal(calls[1].serverResponse.json.root, other, '重复导入仍落位同一真实项目');
  const registry = f.environment.fs.readTextFile(i_REGISTRY_FILE);
  assert.equal(JSON.parse(registry).projects.filter(root => root === other).length, 1, '重复导入不能重复注册');
  await f.environment.http.injectFault({ method: 'GET', path: '/api/health', status: 503, body: { error: '注册表临时不可读' }, once: true });
  await f.page.reload();
  await expect(f.page.locator('#projectSel'), "SC-PROJECT-18 重复导入与注册表失败恢复：f.page.locator('#projectSel')").toContainText('加载失败');
  assert.equal(f.environment.fs.readTextFile(i_REGISTRY_FILE), registry, '读取失败不能清空注册表');
  await f.page.locator('#projectSel').selectOption('__retry__');
  await expect(f.page.locator('#projectSel'), "SC-PROJECT-18 重复导入与注册表失败恢复：f.page.locator('#projectSel')").toHaveValue(other);
  assert.equal(f.requests('POST', '/api/init').length, 0, '已有项目导入及重读不能重新初始化');
});

/**
 * 场景：目录检测展示在途态，批量移出后的静默复扫保留操作结果。
 * 输入：【文件】注册主项目和缺失目录；【界面】挂起真实扫描响应，检测后确认批量移出。
 * 预期：在途禁用批量移出；复扫后仍显示移出结果、缺失数归零，注册表仅主项目。
 * 单号：REQ-20261031-004；来源project-manage.mjs#scanSilentPropagation、scanAndRemoveMissingFlow。
 */
test('SC-PROJECT-19 检测在途与静默复扫', async function test_SC_PROJECT_19_检测在途与静默复扫(t) {
  // 输入：【文件】注册主项目和缺失目录；【界面】挂起真实扫描响应，检测后确认批量移出。
  const f = await f_openProjects(t, { seed(fs) { fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, '/mock/vanished'] })); } });
  await expect(f.page.locator('#projScanSummary'), "SC-PROJECT-19 检测在途与静默复扫：f.page.locator('#projScanSummary')").toContainText('不存在 1 项');
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/project/scan', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('#projScanBtn').click();
    await expect(f.page.locator('#projScanSummary'), "SC-PROJECT-19 检测在途与静默复扫：f.page.locator('#projScanSummary')").toContainText('检测中');
    await expect(f.page.locator('#projRemoveMissingBtn'), "SC-PROJECT-19 检测在途与静默复扫：f.page.locator('#projRemoveMissingBtn')").toBeDisabled();
    gate.resolve();
    await expect(f.page.locator('#projScanSummary'), "SC-PROJECT-19 检测在途与静默复扫：f.page.locator('#projScanSummary')").toContainText('不存在 1 项');
    await f.page.locator('#projRemoveMissingBtn').click(); await f.page.locator('#projBatchOk').click();
    await expect(f.page.locator('#projNotice'), "SC-PROJECT-19 检测在途与静默复扫：f.page.locator('#projNotice')").toContainText('成功 1 项');
    await expect(f.page.locator('#projScanSummary'), "SC-PROJECT-19 检测在途与静默复扫：f.page.locator('#projScanSummary')").toContainText('不存在 0 项');
    await expect(f.page.locator('#projNotice'), "SC-PROJECT-19 检测在途与静默复扫：f.page.locator('#projNotice')").toContainText('成功 1 项');
    assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_REGISTRY_FILE)).projects, [i_PROJECT_ROOT], '静默复扫不能恢复失效项目');
    assert.equal(f.requests('POST', '/api/project/remove-missing').length, 1, '只按一次人工确认移出');
  } finally { gate.resolve(); }
});

/**
 * 场景：切换项目清理旧详情与勾选，非空搜索重新绑定新项目，同名切换无额外读写。
 * 输入：【文件】两个项目相同单号、不同标题；【界面】搜索共享词，勾选并打开详情，再切项目。
 * 预期：新结果只含新标题、无旧勾选详情；URL及存储记忆新项目，重复选择不重拉，无业务写入。
 * 单号：REQ-20261031-004；来源project-manage.mjs#switchProjectIsolationAndCallbacks。
 */
test('SC-PROJECT-20 切项目清理选择并重发搜索', async function test_SC_PROJECT_20_切项目清理选择并重发搜索(t) {
  // 输入：【文件】两个项目相同单号、不同标题；【界面】搜索共享词，勾选并打开详情，再切项目。
  const a = i_item(1, { title: '共享词 主项目' }), other = '/mock/search-second';
  const f = await i_openBoard(t, i_boardData({ items: [a], seed(fs) {
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) fs.mkdirSync(`${other}/agent-team-board/${dir}`);
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, counters: { requirement: 1, bug: 0 } }));
    fs.writeFileSync(`${other}/agent-team-board/runtime/status/${a.id}.json`, JSON.stringify({ ...a, title: '共享词 第二项目' }));
    fs.writeFileSync(`${other}/agent-team-board/data/requirements/${a.id}/README.md`, '# 共享词 第二项目\n');
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, other] }));
    // 后台轮询由预装暂停的页面时钟驱动（REQ-20261208-006）：本例按 /api/board 请求数断言「同名
    // 切换不重复轮询」，轮询只在推进时发生，计数不受真实时间或后台轮询干扰
  }, pageClock: true }));
  await i_search(f, '共享词'); await f.page.locator(i_SEL.searchInput).press('Enter');
  await expect(f.page.locator(i_SEL.reqRows), "SC-PROJECT-20 切项目清理选择并重发搜索：f.page.locator(t_SEL.reqRows)").toHaveCount(1);
  await i_openBatchMenu(f); // BUG-20261206-001：全选入口改经批量操作二级菜单
  await f.page.locator(i_SEL.selectAllButton).click(); await i_openItem(f, a.id);
  await f.page.locator('#projectSel').selectOption(other);
  await expect(f.page.locator(i_SEL.cardTitle), "SC-PROJECT-20 切项目清理选择并重发搜索：f.page.locator(t_SEL.cardTitle)").toHaveText(['共享词 第二项目']);
  await expect(f.page.locator(i_SEL.drawerTitle), "SC-PROJECT-20 切项目清理选择并重发搜索：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  await expect(f.page.locator(i_SEL.listCheckedInputs), "SC-PROJECT-20 切项目清理选择并重发搜索：f.page.locator(t_SEL.listCheckedInputs)").toHaveCount(0);
  assert.equal(new URL(f.page.url()).searchParams.get('project'), other, 'URL应同步新项目');
  assert.ok(f.requests('GET', '/api/search').some(r => new URLSearchParams(r.query).get('project') === other), '非空搜索应按新项目重发');
  const before = f.requests('GET', '/api/board').length;
  await f.page.locator('#projectSel').selectOption(other);
  assert.equal(f.requests('GET', '/api/board').length, before, '同名切换不能重复轮询');
  assert.equal(f.requests('POST', /./).length, 0, '切换及搜索不能修改条目');
});

/**
 * 场景：注册目录全部失效且当前目录在移出集合内时，批量移出后进入无项目空态。
 * 输入：【文件】两个缺失目录注册、主项目在移出记忆中；【界面】深链失效目录，检测后批量确认移出全部。
 * 预期：扫描准确两项缺失，当前随集合移出、注册表为空，不回播已移出主项目，磁盘主项目数据保留。
 * 单号：REQ-20261031-004；来源project-manage.mjs#scanAndRemoveMissingFlow。
 */
test('SC-PROJECT-21 全失效目录移出后无项目', async function test_SC_PROJECT_21_全失效目录移出后无项目(t) {
  // 输入：【文件】两个缺失目录注册、主项目在移出记忆中；【界面】深链失效目录，检测后批量确认移出全部。
  const vanished = ['/mock/vanished-a', '/mock/vanished-b'];
  const f = await i_openBoard(t, { seed(fs) {
    const registry = JSON.parse(fs.readTextFile(i_REGISTRY_FILE));
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ ...registry, projects: vanished, removed: [...registry.removed, i_PROJECT_ROOT] }));
  } });
  const url = new URL(f.page.url()); url.searchParams.set('project', vanished[0]); await f.page.goto(url.href);
  await f.page.locator('#btnProjManage').click(); await f.page.locator('#projScanBtn').click();
  await expect(f.page.locator('#projScanSummary'), "SC-PROJECT-21 全失效目录移出后无项目：f.page.locator('#projScanSummary')").toContainText('共 2 项，不存在 2 项');
  await f.page.locator('#projRemoveMissingBtn').click(); await f.page.locator('#projBatchOk').click();
  await expect(f.page.locator('#noProjectCard'), "SC-PROJECT-21 全失效目录移出后无项目：f.page.locator('#noProjectCard')").toBeVisible();
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_REGISTRY_FILE)).projects, [], '全部失效项目应从注册表移出');
  assert.equal(f.environment.fs.exists(i_BOARD_ROOT), true, '注册表清空不能删除真实项目数据');
  await f.page.reload(); await expect(f.page.locator('#noProjectCard'), "SC-PROJECT-21 全失效目录移出后无项目：f.page.locator('#noProjectCard')").toBeVisible();
  assert.equal(f.requests('POST', '/api/project/remove-missing').length, 1, '确认一次只批量移出一次');
});

/**
 * 场景：启动项目优先级按URL、保存选择、服务默认；无效快照与已删除详情安全回落。
 * 输入：【文件】两个注册项目；【浏览器存储】保存第二项目及runs快照，主项目另一快照；【界面】逐步移除URL项目、保存选择，恢复旧页签和失效详情。
 * 预期：各级优先级真实生效；非法模块/模式回落，搜索词保留，删除详情不读取；失效文档页签回基本信息。
 * 单号：REQ-20261031-004；来源restore-completion.mjs#bootProjectPreferenceAndDeepLinkPrecedence、snapshotRejectsDeletedDrawerAndInvalidModes、testing-domain.mjs#drawerTabRules。
 */
test('SC-PROJECT-22 启动优先级与失效快照恢复矩阵', async function test_SC_PROJECT_22_启动优先级与失效快照恢复矩阵(t) {
  // 输入：【文件】两个注册项目；【浏览器存储】保存第二项目及runs快照，主项目另一快照；【界面】逐步移除URL项目、保存选择，恢复旧页签和失效详情。
  const a = i_item(1), other = '/mock/restore-second';
  // REQ-20261219-004 修订：本例第一步为 view=build 深链，显式开启发布模块保持原口径
  const f = await i_openBoard(t, i_boardData({ items: [a], storageSeed: { 'atb.moduleFlags.build': 'on' }, seed(fs) {
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) fs.mkdirSync(`${other}/agent-team-board/${dir}`);
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, counters: { requirement: 0, bug: 0 } }));
    const registry = JSON.parse(fs.readTextFile(i_REGISTRY_FILE)); registry.projects.push(other); fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify(registry));
  } }));
  await f.page.evaluate(([root, other]) => {
    localStorage.setItem('atb.project', other);
    sessionStorage.setItem(`atb.viewstate:${other}`, JSON.stringify({ v: 1, view: 'runs', batchMode: 'develop' }));
    sessionStorage.setItem(`atb.viewstate:${root}`, JSON.stringify({ v: 1, view: 'runs' }));
  }, [i_PROJECT_ROOT, other]);
  const url = new URL(f.page.url()); url.searchParams.set('view', 'build'); await f.page.goto(url.href);
  await expect(f.page.locator('#projectSel'), "SC-PROJECT-22 启动优先级与失效快照恢复矩阵：f.page.locator('#projectSel')").toHaveValue(i_PROJECT_ROOT); await expect(f.page.locator('#buildView'), "SC-PROJECT-22 启动优先级与失效快照恢复矩阵：f.page.locator('#buildView')").toBeVisible();
  await f.page.evaluate(other => localStorage.setItem('atb.project', other), other);
  url.searchParams.delete('project'); url.searchParams.delete('view'); await f.page.goto(url.href);
  await expect(f.page.locator('#projectSel'), "SC-PROJECT-22 启动优先级与失效快照恢复矩阵：f.page.locator('#projectSel')").toHaveValue(other); await expect(f.page.locator('#runsView'), "SC-PROJECT-22 启动优先级与失效快照恢复矩阵：f.page.locator('#runsView')").toBeVisible();
  await f.page.evaluate(root => {
    localStorage.removeItem('atb.project');
    sessionStorage.setItem(`atb.viewstate:${root}`, JSON.stringify({ v: 1, view: 'bad', batchMode: 'commit', drawer: { id: 'deleted' }, searchQ: '恢复词' }));
  }, i_PROJECT_ROOT);
  await f.page.goto(url.href);
  await expect(f.page.locator('#projectSel'), "SC-PROJECT-22 启动优先级与失效快照恢复矩阵：f.page.locator('#projectSel')").toHaveValue(i_PROJECT_ROOT); await expect(f.page.locator('#reqView'), "SC-PROJECT-22 启动优先级与失效快照恢复矩阵：f.page.locator('#reqView')").toBeVisible();
  await expect(f.page.locator(i_SEL.searchInput), "SC-PROJECT-22 启动优先级与失效快照恢复矩阵：f.page.locator(t_SEL.searchInput)").toHaveValue('恢复词'); await expect(f.page.locator(i_SEL.drawerTitle), "SC-PROJECT-22 启动优先级与失效快照恢复矩阵：f.page.locator(t_SEL.drawerTitle)").toHaveCount(0);
  assert.equal(f.requests('GET', '/api/item/deleted').length, 0, '失效详情不能读取');
  await f.page.evaluate(([root, id]) => sessionStorage.setItem(`atb.viewstate:${root}`, JSON.stringify({ v: 1, view: 'status', batchMode: 'commit', drawer: { id, tab: 'unknown.md' } })), [i_PROJECT_ROOT, a.id]);
  await f.page.goto(url.href);
  await expect(f.page.locator('#drawer [data-tab="info"]'), "SC-PROJECT-22 启动优先级与失效快照恢复矩阵：f.page.locator('#drawer [data-tab=\"info\"]')").toHaveClass(/active/);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(f.page.locator('[data-bmode="refine"]'), "SC-PROJECT-22 启动优先级与失效快照恢复矩阵：f.page.locator('[data-bmode=\"refine\"]')").toHaveClass(/active/);
  assert.equal(f.requests('POST', /\/api\/(new|item)\//).length, 0, '快照恢复不能修改条目');
});

/**
 * 场景：扫描后目录恢复、或另一页面已移出时，批量移出重新核实并跳过。
 * 输入：【文件】主项目与失效目录；【界面】扫描后外部恢复目录再确认，随后再次失效并扫描，用另一真实页面移出，再确认旧扫描。
 * 预期：恢复目录不被移出，已移出目录不重复处理，均成功0/跳过1；注册表和磁盘数据准确，零Git提交。
 * 单号：REQ-20261031-004；来源project-global.mjs#projectRegistryRoundtrip。
 */
test('SC-PROJECT-23 批量移出复核目录恢复与并发移出', async function test_SC_PROJECT_23_批量移出复核目录恢复与并发移出(t) {
  // 输入：【文件】主项目与失效目录；【界面】扫描后外部恢复目录再确认，随后再次失效并扫描，用另一真实页面移出，再确认旧扫描。
  const vanished = '/mock/recovered';
  const f = await f_openProjects(t, { seed(fs) { const registry = JSON.parse(fs.readTextFile(i_REGISTRY_FILE)); registry.projects.push(vanished); fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify(registry)); } });
  await f.page.locator('#projScanBtn').click(); await expect(f.page.locator('#projScanSummary'), "SC-PROJECT-23 批量移出复核目录恢复与并发移出：f.page.locator('#projScanSummary')").toContainText('不存在 1 项');
  liteFs.mkdirSync(vanished);
  await f.page.locator('#projRemoveMissingBtn').click(); await f.page.locator('#projBatchOk').click();
  await expect(f.page.locator('#projNotice'), "SC-PROJECT-23 批量移出复核目录恢复与并发移出：f.page.locator('#projNotice')").toContainText('成功 0 项，跳过 1 项');
  assert.ok(JSON.parse(f.environment.fs.readTextFile(i_REGISTRY_FILE)).projects.includes(vanished), '恢复存在的目录不能被移出');
  liteFs.rmdirSync(vanished); await f.page.locator('#projScanBtn').click(); await expect(f.page.locator('#projScanSummary'), "SC-PROJECT-23 批量移出复核目录恢复与并发移出：f.page.locator('#projScanSummary')").toContainText('不存在 1 项');
  const otherPage = await f.context.newPage();
  try {
    await otherPage.goto(f.page.url()); await otherPage.locator('#btnProjManage').click();
    await otherPage.locator(`[data-pj-remove="${vanished}"]`).click(); await otherPage.locator('#projRemoveOk').click();
    await expect(otherPage.locator(`[data-pj-remove="${vanished}"]`), "SC-PROJECT-23 批量移出复核目录恢复与并发移出：otherPage.locator(`[data-pj-remove=\"${vanished}\"]`)").toHaveCount(0);
    await f.page.locator('#projRemoveMissingBtn').click(); await f.page.locator('#projBatchOk').click();
    await expect(f.page.locator('#projNotice'), "SC-PROJECT-23 批量移出复核目录恢复与并发移出：f.page.locator('#projNotice')").toContainText('成功 0 项，跳过 1 项');
    assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_REGISTRY_FILE)).projects, [i_PROJECT_ROOT], '并发移出的目录不能重复登记');
    assert.equal(f.environment.git.i_log().length, 0, '目录扫描和注册表管理不应产生Git提交');
  } finally { await otherPage.close(); }
});

/** 场景：项目选择器加载中占位明确可见且不塌缩——刷新时列表请求在途，顶栏选择器显示
 * 「加载项目中…」并禁用，保持固定宽度（模块页签不跳动），放行后正常选项就位。
 * 输入：【界面】挂起 /api/health 回包后整页刷新复现「列表加载中」首帧，再放行。
 * 预期：刷新后选择器可见、占位明确、宽度稳定不塌缩；加载完成选项就位、加载中占位消失。
 * 单号：BUG-20260921-011（来源 bug-20260921-011.test.mjs 首帧占位与宽度稳定段）。 */
test('SC-PROJECT-24 选择器加载中占位不塌缩', async function test_SC_PROJECT_24_选择器加载中占位不塌缩(t) {
  // 输入：正常装载后挂起 /api/health 回包，整页刷新复现「列表加载中」首帧
  const f = await i_openBoard(t);
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve());
  await f.environment.http.injectFault({ method: 'GET', path: '/api/health', phase: 'response', wait: gate.promise });
  await f.page.reload();
  // 预期 1：刷新后顶栏选择器可见、占位明确，宽度不塌缩（两次采样一致且非零宽）
  const sel = f.page.locator('#projectSel');
  await expect(sel, "刷新后顶栏选择器可见、占位明确，宽度不塌缩（两次采样一致且非零宽）：sel").toBeVisible();
  await expect(sel, "刷新后顶栏选择器可见、占位明确，宽度不塌缩（两次采样一致且非零宽）：sel").toContainText('加载项目中');
  const w1 = (await sel.boundingBox()).width;
  await sel.evaluate((el) => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const w2 = (await sel.boundingBox()).width;
  assert.ok(w1 > 80 && Math.abs(w1 - w2) < 2, `加载中选择器应保持稳定宽度（${w1} → ${w2}）`);
  // 输入：放行健康检查（下一轮轮询取回列表）
  gate.resolve();
  // 预期 2：加载完成选项就位，加载中占位消失（异步谓词走 expect.poll 重试——直接把
  // Promise 塞给 expect 会在满载下拖过测试收尾，页面拆除后在途调用变 unhandledRejection）
  await expect.poll(() => sel.locator('option').evaluateAll(os => os.map(o => o.value)).then(v => v.includes(i_PROJECT_ROOT)), { timeout: 10_000 , message: "加载完成选项就位，加载中占位消失（异步谓词走 expect.poll 重试——直接把：() => sel.locator('option').evaluateAll(os => os.map(o => o.value)).then(v => v.includes(t_PROJECT_ROOT))"}).toBe(true);
  await expect(sel, "加载完成选项就位，加载中占位消失（异步谓词走 expect.poll 重试——直接把：sel").not.toContainText('加载项目中');
});
