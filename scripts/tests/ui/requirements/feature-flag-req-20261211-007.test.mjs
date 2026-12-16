// REQ-20261211-007 需求特性开关管理（浏览器黑盒，lite 链：真实页面 + 生产前后端；环境边界经
// litenvi-node 内存卷 / socket 服务）。覆盖 README 规格：SC-1（已合入需求详情显示「增加特性
// 开关」按钮）、SC-2（点击按钮创建特性开关需求单，描述含免责声明要求）、SC-4（创建版本计划
// 面板显示特性开关提示区与清单）、SC-5（勾选开关一键创建「去掉特性开关」需求单）；护栏用例
// 覆盖异常流程（未合入条目与 Bug 单不显示按钮、未勾选时去掉按钮禁用），不进条目用例登记。
// 「已合入」现场按合回账本形状播种（runtime/commits/runs/<runId>/run.json，phase=committed，
// 只写初始条件）；登记清单按 README 登记文件口径播种（data/requirements/feature-flags.json）。
// 页面事实先经 f_eventually 等到（最多 8 秒）再断言，行为未实现时给出的是断言红灯
//（ERR_ASSERTION），而不是等待超时。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_item, i_itemDirectory, i_openReqBoard, i_boardData, i_readItems } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';
import { i_openBuild } from '../../lib/lite-build-util.mjs';

const f_T0 = '2026-12-10T09:00:00.000Z';
const f_ORIG_DESC = '支持把看板数据导出为 PDF 报表，包含列选择与分页设置。';

// 私有：等待一条页面 / 数据事实成立（最多 8 秒），返回是否成立。登记用例据此用 node:assert
// 断言，行为尚未实现时得到的是断言红灯（ERR_ASSERTION）而不是等待超时。
async function f_eventually(check) {
  return expect.poll(check, { message: '等待事实成立（最多 8 秒，结果交回用例断言）', timeout: 8_000 }).toBe(true).then(() => true, () => false);
}

// 私有：播种一条「合回成功」留痕（形状与合回账本 run.json 一致：phase=committed + 归属条目 +
// 提交清单），模拟该条目曾真实合回 dev——只写初始条件，页面与接口的后续变化全部由生产代码产生。
function f_seedMergeLedger(fs, id, title) {
  const dir = `${i_BOARD_ROOT}/runtime/commits/runs/run-20261210-090000-aa`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify({
    version: 1,
    runId: 'run-20261210-090000-aa',
    batchId: 'auto:worktree-merge',
    itemId: id,
    itemTitle: title,
    owner: 'auto-commit',
    phase: 'committed',
    createdAt: f_T0,
    finishedAt: f_T0,
    reason: null,
    summary: '独立工作区收口合回来源分支（REQ-20261125-005）',
    commits: [{ hash: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', subject: `feat: ${title} ${id}` }],
    autoForRun: null,
  }, null, 2) + '\n');
}

// 私有：播种特性开关登记文件（README 登记文件口径：data/requirements/feature-flags.json，
// 记录含原始需求编号与标题、对应需求条目编号、加入时间）。只写初始条件。
function f_seedFlagRegistry(fs, flags) {
  const file = `${i_BOARD_ROOT}/data/requirements/feature-flags.json`;
  fs.mkdirSync(`${i_BOARD_ROOT}/data/requirements`, { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ version: 1, flags }, null, 2) + '\n');
}

// 私有：装配一条已合入需求单（PDF 导出）并打开其详情抽屉。
// REQ-20261215-003：「已合入」成为独立状态（status merged）——种子按状态本身播种，条目在已合入档。
async function f_openMergedDrawer(t) {
  const a = i_item(1, { title: '看板数据导出为 PDF 报表', status: 'merged', agentCompletedAt: f_T0, description: f_ORIG_DESC });
  const f = await i_openReqBoard(t, i_boardData({
    items: [a],
    seed(fs) { f_seedMergeLedger(fs, a.id, a.title); },
  }));
  await i_lane(f, 'merged'); // 已合入条目在已合入档，先切档再开抽屉
  await i_openItem(f, a.id);
  return { a, f };
}

// 私有：装配发布视图并打开「创建版本计划」面板（现有入口「＋ 新建版本」#bldNewBtn）。
async function f_openCreatePanelWithFlags(t, flags) {
  const f = await i_openBuild(t, {
    items: [i_item(1, { title: '看板数据导出为 PDF 报表', status: 'merged', agentCompletedAt: f_T0 })],
    seed(fs) {
      f_seedMergeLedger(fs, 'REQ-20261001-001', '看板数据导出为 PDF 报表');
      f_seedFlagRegistry(fs, flags);
    },
  });
  await f.page.locator('#bldNewBtn').click();
  return f;
}

/**
 * 场景：SC-1 已合入需求单详情抽屉操作区显示「增加特性开关」按钮（README SC-1 正常流程）。
 * 输入：【文件】一条已合入需求单（合回账本 phase=committed 留痕）；【界面】打开其详情抽屉。
 * 预期：操作按钮行出现「增加特性开关」按钮（data-flag-add），文案为「增加特性开关」。
 * 单号：REQ-20261211-007。
 */
test('SC-1-01 已合入需求详情显示增加特性开关按钮', async function testMergedDrawerShowsAddFlagButton(t) {
  const { a, f } = await f_openMergedDrawer(t);

  // 预期 1：详情抽屉操作区出现「增加特性开关」按钮（行为未实现时这里是断言红灯）
  const addBtn = f.page.locator('#drawer [data-flag-add]');
  assert.equal(
    await f_eventually(async () => (await addBtn.count()) === 1),
    true,
    '已合入需求单的详情抽屉应显示「增加特性开关」按钮（REQ-20261211-007 SC-1）',
  );
  assert.equal(
    await f_eventually(async () => String(await addBtn.textContent() ?? '').includes('增加特性开关')),
    true,
    '按钮文案应为「增加特性开关」（REQ-20261211-007 SC-1）',
  );

  // 预期 2：按钮与「取消合入」在同一操作行（同属已合入条目的操作按钮行）
  const cancelMergeBtn = f.page.locator('#drawer [data-cancel-merge]');
  assert.equal(
    await cancelMergeBtn.count(),
    1,
    '已合入条目应保留「取消合入」按钮，与「增加特性开关」同处操作按钮行（REQ-20261211-007 SC-1）',
  );
});

/**
 * 场景：SC-2 点击「增加特性开关」创建特性开关需求单（README SC-2 正常流程）。
 * 输入：【文件】一条已合入需求单；【界面】详情抽屉点「增加特性开关」按钮。
 * 预期：创建一条待接受需求单（标题含原需求编号），描述含原需求编号与标题、开关默认关闭、
 * 实验室特性免责声明（不承诺长期演进）；toast 写明新单编号；原需求单状态不变。
 * 单号：REQ-20261211-007。
 */
test('SC-2-01 点击按钮创建特性开关需求单', async function testAddFlagCreatesFeatureFlagItem(t) {
  const { a, f } = await f_openMergedDrawer(t);
  const addBtn = f.page.locator('#drawer [data-flag-add]');
  // 行为未实现时按钮缺失即在此红灯（ERR_ASSERTION），后续创建断言不达
  assert.equal(
    await f_eventually(async () => (await addBtn.count()) === 1),
    true,
    '点击前应存在「增加特性开关」按钮（REQ-20261211-007 SC-2）',
  );

  // 输入：点击「增加特性开关」
  await addBtn.click();

  // 预期 1：toast 反馈出现（先等反馈，再核数据，避免 toast 过期导致时序脆弱）
  const toastText = f.page.locator('#toast');
  assert.equal(
    await f_eventually(async () => String(await toastText.textContent() ?? '').includes('特性开关需求单')),
    true,
    '创建成功后应出现写明特性开关需求单的 toast 反馈（REQ-20261211-007 SC-2）',
  );

  // 预期 2：恰新增一条待接受需求单，标题含原需求编号
  assert.equal(
    await f_eventually(async () => i_readItems(f).length === 2),
    true,
    '点击后看板应恰好新增一条条目（REQ-20261211-007 SC-2）',
  );
  const created = i_readItems(f).find((it) => it.id !== a.id);
  assert.ok(created, '新增条目应存在');
  assert.equal(created.status, 'submitted', '新单应为待接受状态（REQ-20261211-007 SC-2）');
  assert.equal(created.type, 'requirement', '新单应为需求类型（REQ-20261211-007 SC-2）');
  assert.ok(
    created.title.includes(a.id),
    `新单标题应含原需求编号 ${a.id}：${created.title}（REQ-20261211-007 SC-2）`,
  );

  // 预期 3：新单描述含原需求编号与标题、开关默认关闭、实验室特性免责声明要求
  const readme = f.environment.fs.readTextFile(`${i_itemDirectory(created)}/README.md`);
  assert.ok(readme.includes(a.id), `描述应引用原需求编号 ${a.id}（REQ-20261211-007 SC-2）`);
  assert.ok(readme.includes(a.title), `描述应引用原需求标题「${a.title}」（REQ-20261211-007 SC-2）`);
  assert.ok(readme.includes('默认关闭'), '描述应写明开关默认关闭（REQ-20261211-007 SC-2）');
  assert.ok(readme.includes('实验室特性'), '描述应写明实验室特性免责声明要求（REQ-20261211-007 SC-2）');
  assert.ok(readme.includes('不承诺长期演进'), '描述应写明不承诺长期演进（REQ-20261211-007 SC-2）');

  // 预期 4：原需求单状态与内容不变（REQ-20261215-003 起已合入为独立状态，保持 merged）
  const after = i_readItems(f).find((it) => it.id === a.id);
  assert.equal(after.status, 'merged', '原需求单状态应保持已合入不变（REQ-20261211-007 SC-2）');
  assert.equal(after.title, a.title, '原需求单标题应不变（REQ-20261211-007 SC-2）');
});

/**
 * 场景：SC-4 创建版本计划面板显示特性开关提示区与清单（README SC-4 正常流程）。
 * 输入：【文件】登记文件两条开关记录；【界面】发布视图打开「创建版本计划」面板。
 * 预期：面板内出现提示区（data-flag-notice），逐条展示原始需求编号与标题、对应需求条目编号、
 * 加入时间，每条带勾选框（默认不勾选）；提示语写明可忽略、不阻断创建版本计划。
 * 单号：REQ-20261211-007。
 */
test('SC-4-01 创建面板显示特性开关提示区与清单', async function testCreatePanelShowsFeatureFlagNotice(t) {
  const f = await f_openCreatePanelWithFlags(t, [
    { sourceReq: 'REQ-20261001-001', sourceTitle: '看板数据导出为 PDF 报表', flagReq: 'REQ-20261201-001', addedAt: '2026-12-01T09:30:00.000Z' },
    { sourceReq: 'REQ-20261001-002', sourceTitle: '深色模式适配', flagReq: 'REQ-20261202-001', addedAt: '2026-12-03T14:00:00.000Z' },
  ]);

  // 预期 1：提示区出现且包含两条开关行（行为未实现时这里是断言红灯）
  const notice = f.page.locator('#buildView [data-flag-notice]');
  assert.equal(
    await f_eventually(async () => (await notice.count()) === 1),
    true,
    '创建版本计划面板应显示特性开关提示区（REQ-20261211-007 SC-4）',
  );
  const checks = notice.locator('[data-flag-check]');
  assert.equal(
    await f_eventually(async () => (await checks.count()) === 2),
    true,
    '提示区应逐条展示登记文件中的两条开关（REQ-20261211-007 SC-4）',
  );

  // 预期 2：清单内容含原始需求编号与标题、对应需求条目编号
  const text = String(await notice.textContent() ?? '');
  assert.ok(text.includes('REQ-20261001-001'), '提示区应展示第一条原始需求编号（REQ-20261211-007 SC-4）');
  assert.ok(text.includes('看板数据导出为 PDF 报表'), '提示区应展示第一条原始需求标题（REQ-20261211-007 SC-4）');
  assert.ok(text.includes('REQ-20261201-001'), '提示区应展示第一条对应需求条目编号（REQ-20261211-007 SC-4）');
  assert.ok(text.includes('REQ-20261001-002'), '提示区应展示第二条原始需求编号（REQ-20261211-007 SC-4）');
  assert.ok(text.includes('REQ-20261202-001'), '提示区应展示第二条对应需求条目编号（REQ-20261211-007 SC-4）');

  // 预期 3：勾选框默认不勾选，提示语写明可忽略
  assert.equal(await checks.first().isChecked(), false, '开关勾选框应默认不勾选（REQ-20261211-007 SC-4）');
  assert.ok(/忽略/.test(text), '提示语应写明可以忽略提示、不阻断创建版本计划（REQ-20261211-007 SC-4）');
});

/**
 * 场景：SC-5 勾选开关一键创建「去掉特性开关」需求单（README SC-5 正常流程）。
 * 输入：【文件】登记文件两条开关记录；【界面】创建面板勾选第一条开关，点「创建去掉开关需求」。
 * 预期：立即创建一条待接受需求单，描述逐条引用被去掉开关的原始需求编号与对应需求条目编号；
 * 未勾选时「创建去掉开关需求」按钮禁用（异常流程护栏）。
 * 单号：REQ-20261211-007。
 */
test('SC-5-01 勾选开关创建去掉特性开关需求单', async function testCreateRemoveFlagItemFromPanel(t) {
  const f = await f_openCreatePanelWithFlags(t, [
    { sourceReq: 'REQ-20261001-001', sourceTitle: '看板数据导出为 PDF 报表', flagReq: 'REQ-20261201-001', addedAt: '2026-12-01T09:30:00.000Z' },
    { sourceReq: 'REQ-20261001-002', sourceTitle: '深色模式适配', flagReq: 'REQ-20261202-001', addedAt: '2026-12-03T14:00:00.000Z' },
  ]);
  const notice = f.page.locator('#buildView [data-flag-notice]');
  const removeBtn = f.page.locator('#buildView [data-flag-remove]');
  // 行为未实现时提示区缺失即在此红灯（ERR_ASSERTION），后续勾选与创建断言不达
  assert.equal(
    await f_eventually(async () => (await notice.count()) === 1),
    true,
    '创建面板应先呈现特性开关提示区（REQ-20261211-007 SC-5）',
  );

  // 预期 1：未勾选时「创建去掉开关需求」按钮禁用（异常流程护栏）
  assert.equal(
    await f_eventually(async () => (await removeBtn.count()) === 1 && await removeBtn.isDisabled()),
    true,
    '未勾选任何开关时「创建去掉开关需求」按钮应禁用（REQ-20261211-007 SC-5 异常流程）',
  );

  // 输入：勾选第一条开关
  await notice.locator('[data-flag-check]').first().check();
  assert.equal(await removeBtn.isDisabled(), false, '勾选开关后按钮应可用（REQ-20261211-007 SC-5）');

  // 输入：点击「创建去掉开关需求」
  await removeBtn.click();

  // 预期 2：恰新增一条待接受需求单，描述逐条引用被去掉开关的原需求编号与对应需求条目编号
  assert.equal(
    await f_eventually(async () => i_readItems(f).some((it) => it.status === 'submitted' && it.id !== 'REQ-20261001-001')),
    true,
    '点击后应新增一条待接受需求单（REQ-20261211-007 SC-5）',
  );
  const baseline = 'REQ-20261001-001';
  const created = i_readItems(f).find((it) => it.id !== baseline && it.status === 'submitted');
  assert.ok(created, '去掉开关需求单应存在');
  const readme = f.environment.fs.readTextFile(`${i_itemDirectory(created)}/README.md`);
  assert.ok(readme.includes('REQ-20261001-001'), `描述应引用被去掉开关的原始需求编号（REQ-20261211-007 SC-5）：${readme.slice(0, 200)}`);
  assert.ok(readme.includes('REQ-20261201-001'), '描述应引用被去掉开关的对应需求条目编号（REQ-20261211-007 SC-5）');
  assert.ok(!readme.includes('REQ-20261001-002'), '未勾选的第二条开关不应出现在去掉单描述中（REQ-20261211-007 SC-5）');
});

/**
 * 场景：SC-4 异常流程——登记文件损坏时提示区显示失败态且不阻断版本计划创建（README 异常流程，属 SC-4）。
 * 输入：【文件】登记文件内容为非法 JSON；【界面】打开「创建版本计划」面板。
 * 预期：提示区显示「读取失败」失败态文案；「创建版本计划」按钮照常可用（不阻断面板）。
 * 单号：REQ-20261211-007。
 */
test('SC-4-02 登记损坏时面板失败态不阻断创建', async function testBrokenRegistryShowsErrorAndKeepsPanelUsable(t) {
  const f = await i_openBuild(t, {
    items: [i_item(1, { title: '看板数据导出为 PDF 报表', status: 'merged', agentCompletedAt: f_T0 })],
    seed(fs) {
      f_seedMergeLedger(fs, 'REQ-20261001-001', '看板数据导出为 PDF 报表');
      f_seedFlagRegistry(fs, []);
      // 输入：把登记文件覆写为非法 JSON（损坏现场）
      fs.writeFileSync(`${i_BOARD_ROOT}/data/requirements/feature-flags.json`, '{ "version": 1, "flags": [');
    },
  });
  await f.page.locator('#bldNewBtn').click();

  // 预期 1：提示区显示读取失败失败态（行为未实现时这里是断言红灯）
  const notice = f.page.locator('#buildView [data-flag-notice]');
  assert.equal(
    await f_eventually(async () => String(await notice.textContent() ?? '').includes('读取失败')),
    true,
    '登记文件损坏时提示区应显示「读取失败」失败态（REQ-20261211-007 SC-4 异常流程）',
  );

  // 预期 2：版本计划创建不被阻断——创建按钮照常渲染可用
  const createBtn = f.page.locator('#bldCreateBtn');
  assert.equal(
    await f_eventually(async () => (await createBtn.count()) === 1 && !(await createBtn.isDisabled())),
    true,
    '登记读取失败时「创建版本计划」按钮应照常可用（REQ-20261211-007 SC-4 异常流程）',
  );
});

/**
 * 场景：异常流程护栏——未合入条目与 Bug 单不显示「增加特性开关」按钮（README 异常流程，属 SC-1）。
 * 输入：【文件】一条未合入待测试需求单（无合回账本）与一条待测试 Bug 单；【界面】两个详情抽屉。
 * 预期：两个抽屉的操作区都不渲染「增加特性开关」按钮；未合入条目保留退回按钮。
 * 单号：REQ-20261211-007。
 */
test('SC-1-02 护栏 未合入条目与Bug单不显示增加特性开关按钮', async function testUnmergedAndBugHideAddFlagButton(t) {
  const unmerged = i_item(1, { title: '未合入示例', status: 'in-progress', agentCompletedAt: f_T0, description: '看板深色模式适配的描述内容。' });
  const bug = i_item(2, { id: 'BUG-20261001-001', type: 'bug', title: '导出按钮偶发无响应', status: 'in-progress', agentCompletedAt: f_T0, description: 'Bug 现象描述。' });
  const f = await i_openReqBoard(t, i_boardData({ items: [unmerged, bug] }));
  await i_lane(f, 'developing'); // 待测试条目在确认档，先切档再开抽屉

  // 预期 1：未合入条目详情不显示「增加特性开关」按钮
  await i_openItem(f, unmerged.id);
  assert.equal(await f.page.locator('#drawer [data-flag-add]').count(), 0, '未合入条目不应显示「增加特性开关」按钮（REQ-20261211-007 SC-1 护栏）');
  assert.equal(await f.page.locator('#drawer [data-cancel-merge]').count(), 0, '未合入条目不提供「取消合入」（既有口径，护栏对照）');

  // 预期 2：Bug 单详情不显示「增加特性开关」按钮
  await i_openItem(f, bug.id);
  assert.equal(await f.page.locator('#drawer [data-flag-add]').count(), 0, 'Bug 单不应显示「增加特性开关」按钮（REQ-20261211-007 SC-1 护栏）');
});
