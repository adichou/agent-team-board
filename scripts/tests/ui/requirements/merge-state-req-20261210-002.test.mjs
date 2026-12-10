// REQ-20261210-002 待测试条目区分已合入与未合入（浏览器黑盒，lite 链：真实页面 + 生产前后端；
// 环境边界经 litenvi-node 内存卷 / socket 服务）。覆盖 README 规格：SC-1（徽标）、SC-2（已合入
// 禁止退回：按钮隐藏 + 状态接口拒绝）、SC-3（取消合入弹窗与回退单/复制单创建）、SC-4（待测试
// 无确认完成按钮 + 状态接口拒绝 done）。终端入口由 bin/tasks/merge-state-cli-req-20261210-002
// .test.mjs 承接。「已合入」现场按合回账本形状播种（runtime/commits/runs/<runId>/run.json，
// phase=committed，只写初始条件）；页面事实先经 f_eventually 等到（最多 8 秒）再断言，行为未
// 实现时给出的是断言红灯（ERR_ASSERTION），而不是等待超时。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_readItems, i_readState } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_T0 = '2026-12-10T09:00:00.000Z';
const f_ORIG_DESC = '支持把看板数据导出为 PDF 报表，包含列选择与分页设置。';

// 私有：等待一条页面事实成立（最多 8 秒），返回是否成立。登记用例据此用 node:assert 断言，
// 行为尚未实现时得到的是断言红灯（ERR_ASSERTION）而不是等待超时。
async function f_eventually(check) {
  return expect.poll(check, { message: '等待页面事实成立（最多 8 秒，结果交回用例断言）', timeout: 8_000 }).toBe(true).then(() => true, () => false);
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

// 私有：装配两条待测试条目（开发中 + 上报标记）——甲已合入（有合回账本）、乙未合入（无账本，
// 等价于合回失败/合回延后的现场）——并打开确认档。
async function f_openConfirmingLane(t) {
  const a = i_item(1, { title: '已合入示例', status: 'in-progress', agentCompletedAt: f_T0, owner: 'worker-a', description: f_ORIG_DESC });
  const b = i_item(2, { title: '未合入示例', status: 'in-progress', agentCompletedAt: f_T0, owner: 'worker-b', description: '看板深色模式适配的描述内容。' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [a, b],
    seed: (fs) => f_seedMergeLedger(fs, a.id, a.title),
  }));
  await i_lane(f, 'confirming');
  return { a, b, f };
}

// 私有：经看板网页端状态接口直接提交流转（与页面按钮同一接口），返回状态码与响应体
async function f_postStatus(f, id, to) {
  const response = await f.page.request.post(new URL(`/api/item/${id}/status`, f.page.url()).href, { data: { to } });
  return { status: response.status(), body: await response.json().catch(() => ({})) };
}

// 私有：读取弹窗原因单选组定位器（按 README「界面设计」的 data-* 约定）
function f_reasonInputs(f) {
  return f.page.locator('[data-cancel-merge-modal] input[name="cancel-merge-reason"]');
}

/**
 * 场景：SC-1 待测试条目在列表卡片与详情抽屉显示「已合入 / 未合入」徽标（README SC-1 正常流程）。
 * 输入：【文件】两条待测试条目，甲带合回账本（phase=committed）、乙无账本；【界面】确认档列表与两个详情抽屉。
 * 预期：甲的卡片与抽屉显示 data-merge-state="merged" 徽标且文案「已合入」；乙显示
 * data-merge-state="unmerged" 徽标且文案「未合入」。
 * 单号：REQ-20261210-002。
 */
test('SC-1-01 待测试条目列表与详情显示已合入未合入徽标', async function testMergedBadgesShownOnCardAndDrawer(t) {
  const { a, b, f } = await f_openConfirmingLane(t);

  // 预期 1：列表卡片徽标（行为未实现时这里是断言红灯）
  const cardMerged = f.page.locator(`#reqList .req-row[data-id="${a.id}"] [data-merge-state="merged"]`);
  assert.equal(
    await f_eventually(async () => (await cardMerged.count()) === 1),
    true,
    '已合入条目的列表卡片应显示已合入徽标（REQ-20261210-002 SC-1）',
  );
  assert.equal(
    await f_eventually(async () => String(await cardMerged.textContent() ?? '').includes('已合入')),
    true,
    '已合入徽标文案应为「已合入」（REQ-20261210-002 SC-1）',
  );
  const cardUnmerged = f.page.locator(`#reqList .req-row[data-id="${b.id}"] [data-merge-state="unmerged"]`);
  assert.equal(
    await f_eventually(async () => (await cardUnmerged.count()) === 1),
    true,
    '未合入条目的列表卡片应显示未合入徽标（REQ-20261210-002 SC-1）',
  );
  assert.equal(
    await f_eventually(async () => String(await cardUnmerged.textContent() ?? '').includes('未合入')),
    true,
    '未合入徽标文案应为「未合入」（REQ-20261210-002 SC-1）',
  );

  // 预期 2：详情抽屉同一枚徽标（已合入）
  await i_openItem(f, a.id);
  const drawerMerged = f.page.locator('#drawer [data-merge-state="merged"]');
  assert.equal(
    await f_eventually(async () => (await drawerMerged.count()) === 1),
    true,
    '已合入条目的详情抽屉应显示已合入徽标（REQ-20261210-002 SC-1）',
  );
  assert.equal(
    await f_eventually(async () => String(await drawerMerged.textContent() ?? '').includes('已合入')),
    true,
    '详情抽屉徽标文案应为「已合入」（REQ-20261210-002 SC-1）',
  );

  // 预期 3：详情抽屉同一枚徽标（未合入）
  await i_openItem(f, b.id);
  const drawerUnmerged = f.page.locator('#drawer [data-merge-state="unmerged"]');
  assert.equal(
    await f_eventually(async () => (await drawerUnmerged.count()) === 1),
    true,
    '未合入条目的详情抽屉应显示未合入徽标（REQ-20261210-002 SC-1）',
  );
  assert.equal(
    await f_eventually(async () => String(await drawerUnmerged.textContent() ?? '').includes('未合入')),
    true,
    '详情抽屉未合入徽标文案应为「未合入」（REQ-20261210-002 SC-1）',
  );
});

/**
 * 场景：SC-2 已合入条目的详情抽屉不渲染退回按钮，并提供「取消合入」入口（README SC-2 界面侧）。
 * 输入：【文件】已合入待测试条目（带合回账本）；【界面】确认档打开该条目详情。
 * 预期：「↩ 退回已计划」「↩ 退回已接受（交回分析）」都不渲染；操作区有「取消合入」按钮。
 * 单号：REQ-20261210-002。
 */
test('SC-2-01 已合入条目详情不渲染退回按钮且提供取消合入', async function testMergedDrawerHidesReturnsShowsCancelMerge(t) {
  const { a, f } = await f_openConfirmingLane(t);
  await i_openItem(f, a.id);

  // 预期 1：两个退回按钮都不渲染（当前实现仍渲染，行为未实现时这里是断言红灯）
  assert.equal(
    await f.page.locator('#drawer [data-act="planned"][data-label="退回已计划"]').count(),
    0,
    '已合入条目不应渲染退回已计划按钮（REQ-20261210-002 SC-2）',
  );
  assert.equal(
    await f.page.locator('#drawer [data-act="accepted"][data-label="退回已接受（交回分析）"]').count(),
    0,
    '已合入条目不应渲染退回已接受（交回分析）按钮（REQ-20261210-002 SC-2）',
  );

  // 预期 2：操作区提供「取消合入」入口
  const cancelBtn = f.page.locator('#drawer [data-cancel-merge]');
  assert.equal(
    await f_eventually(async () => (await cancelBtn.count()) === 1),
    true,
    '已合入条目操作区应有取消合入按钮（REQ-20261210-002 SC-3 入口）',
  );
  assert.equal(
    await f_eventually(async () => String(await cancelBtn.textContent() ?? '').includes('取消合入')),
    true,
    '按钮文案应写明取消合入（REQ-20261210-002 SC-3 入口）',
  );
});

/**
 * 场景：SC-2 看板状态接口拒绝已合入条目退回（README SC-2 接口侧）。
 * 输入：【文件】已合入待测试条目；【接口】POST /api/item/<ID>/status {to:"planned"} 与 {to:"accepted"}。
 * 预期：两个流转都返回非 200，错误说明条目已合入并指引「取消合入」；条目保持待测试原状。
 * 单号：REQ-20261210-002。
 */
test('SC-2-02 看板状态接口拒绝已合入条目退回', async function testStatusApiRejectsReturnForMergedItem(t) {
  const { a, f } = await f_openConfirmingLane(t);

  // 输入：经状态接口直接发起两个退回流转
  const rPlanned = await f_postStatus(f, a.id, 'planned');
  const rAccepted = await f_postStatus(f, a.id, 'accepted');

  // 预期 1：两个流转都被拒绝（当前实现放行，行为未实现时这里是断言红灯）
  assert.notEqual(rPlanned.status, 200, `已合入条目退回已计划应被接口拒绝：${JSON.stringify(rPlanned)}`);
  assert.notEqual(rAccepted.status, 200, `已合入条目退回已接受应被接口拒绝：${JSON.stringify(rAccepted)}`);

  // 预期 2：错误文案说明已合入并指引取消合入
  assert.match(String(rPlanned.body?.error ?? ''), /已合入/, `拒绝退回已计划的错误应说明已合入：${JSON.stringify(rPlanned.body)}`);
  assert.match(String(rPlanned.body?.error ?? ''), /取消合入/, `拒绝退回已计划的错误应指引取消合入：${JSON.stringify(rPlanned.body)}`);
  assert.match(String(rAccepted.body?.error ?? ''), /已合入/, `拒绝退回已接受的错误应说明已合入：${JSON.stringify(rAccepted.body)}`);

  // 预期 3：被拒后条目原状（独立观测：runtime 状态文件）
  const st = i_readState(f, a.id);
  assert.equal(st.status, 'in-progress', '被拒后条目应保持开发中（待测试）');
  assert.ok(st.agentCompletedAt, '被拒后上报标记应原样保留');
  assert.equal(st.owner, 'worker-a', '被拒后认领者应原样保留');
});

/**
 * 场景：SC-3 点击「取消合入」弹出原因弹窗，固定三个原因选项（README SC-3 正常流程第一步）。
 * 输入：【文件】已合入待测试条目；【界面】详情点「取消合入」。
 * 预期：弹窗可见；原因单选恰好三项，文案为需求不合理 / 实现不合理 / 质量不过关。
 * 单号：REQ-20261210-002。
 */
test('SC-3-01 取消合入弹窗展示三个原因选项', async function testCancelMergeModalShowsThreeReasonOptions(t) {
  const { a, f } = await f_openConfirmingLane(t);
  await i_openItem(f, a.id);

  // 输入：点开取消合入（入口缺失时先在守卫断言红灯，不产生等待超时）
  const cancelBtn = f.page.locator('#drawer [data-cancel-merge]');
  assert.equal(
    await f_eventually(async () => (await cancelBtn.count()) === 1),
    true,
    '已合入条目操作区应有取消合入按钮（REQ-20261210-002 SC-3 入口）',
  );
  await cancelBtn.click();

  // 预期 1：弹窗可见
  const modal = f.page.locator('[data-cancel-merge-modal]');
  assert.equal(
    await f_eventually(async () => await modal.isVisible()),
    true,
    '点击取消合入后应弹出原因弹窗（REQ-20261210-002 SC-3）',
  );

  // 预期 2：原因单选恰好三项且文案固定
  assert.equal(await f_reasonInputs(f).count(), 3, '取消合入弹窗应恰好提供三个原因选项（REQ-20261210-002 SC-3）');
  const modalText = String(await modal.innerText());
  assert.ok(modalText.includes('需求不合理'), `弹窗应含原因选项「需求不合理」：${modalText.slice(0, 200)}`);
  assert.ok(modalText.includes('实现不合理'), `弹窗应含原因选项「实现不合理」：${modalText.slice(0, 200)}`);
  assert.ok(modalText.includes('质量不过关'), `弹窗应含原因选项「质量不过关」：${modalText.slice(0, 200)}`);
});

/**
 * 场景：SC-3 选择原因确认后创建回退单与复制单两个待接受需求（README SC-3 正常流程第二步）。
 * 输入：【文件】已合入待测试条目；【界面】取消合入弹窗选「质量不过关」并点确认。
 * 预期：恰好新增两个需求条目，均为 submitted；回退单内容写明原条目编号、回退与所选原因；
 * 复制单内容含原条目描述与所选原因（独立观测：条目目录 README 与 runtime 状态文件）。
 * 单号：REQ-20261210-002。
 */
test('SC-3-02 确认取消合入创建回退单与复制单', async function testCancelMergeCreatesRevertAndCopyItems(t) {
  const { a, f } = await f_openConfirmingLane(t);
  // 基线：确认前看板恰好两条条目
  const beforeIds = new Set(i_readItems(f).map((x) => x.id));
  assert.equal(beforeIds.size, 2, '基线：确认前看板应只有播种的两条条目');

  await i_openItem(f, a.id);
  const cancelBtn = f.page.locator('#drawer [data-cancel-merge]');
  assert.equal(
    await f_eventually(async () => (await cancelBtn.count()) === 1),
    true,
    '已合入条目操作区应有取消合入按钮（REQ-20261210-002 SC-3 入口）',
  );
  await cancelBtn.click();

  // 输入：选「质量不过关」并确认
  const reason = f.page.locator('[data-cancel-merge-modal] input[name="cancel-merge-reason"][value="质量不过关"]');
  assert.equal(
    await f_eventually(async () => (await reason.count()) === 1),
    true,
    '弹窗应提供「质量不过关」原因选项（REQ-20261210-002 SC-3）',
  );
  await reason.locator('..').click(); // 点击包裹单选的选项行（对齐既有排序菜单的交互定位方式）
  await f.page.locator('[data-cancel-merge-modal] [data-cancel-merge-confirm]').click();

  // 预期 1：恰好新增两个条目（独立观测：runtime/status 目录）
  const newItems = () => i_readItems(f).filter((x) => !beforeIds.has(x.id));
  assert.equal(
    await f_eventually(async () => newItems().length === 2),
    true,
    '确认取消合入后应恰好创建两个新条目（REQ-20261210-002 SC-3）',
  );

  // 预期 2：两个新条目都是待接受的需求单（状态文件独立核对）
  for (const it of newItems()) {
    assert.equal(it.type, 'requirement', `新条目 ${it.id} 应为需求单（REQ-20261210-002 SC-3）`);
    assert.equal(it.status, 'submitted', `新条目 ${it.id} 应为待接受状态（REQ-20261210-002 SC-3）`);
  }

  // 预期 3：回退单写明原条目编号、回退与所选原因；复制单含原条目描述与所选原因（README 独立核对）
  const readmes = newItems().map((it) => ({
    id: it.id,
    text: f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/requirements/${it.id}/README.md`),
  }));
  const revert = readmes.find((x) => x.text.includes('回退') && x.text.includes(a.id));
  assert.ok(revert, `应存在写明原条目编号的回退单：${JSON.stringify(readmes.map((x) => x.id))}`);
  assert.ok(revert.text.includes('质量不过关'), `回退单应写明所选原因「质量不过关」：${revert.id}`);
  const copy = readmes.find((x) => x !== revert && x.text.includes(f_ORIG_DESC));
  assert.ok(copy, `应存在复制原条目描述的复制单：${JSON.stringify(readmes.map((x) => x.id))}`);
  assert.ok(copy.text.includes('质量不过关'), `复制单应写明回退原因「质量不过关」：${copy.id}`);
});

/**
 * 场景：SC-3 关闭取消合入弹窗不创建任何条目（README SC-3 异常流程）。
 * 输入：【文件】已合入待测试条目；【界面】打开弹窗后点「关闭」。
 * 预期：弹窗收起；不新增条目；原条目保持已合入待测试原状。
 * 单号：REQ-20261210-002。
 */
test('SC-3-03 关闭取消合入弹窗不创建条目', async function testCancelMergeDismissCreatesNothing(t) {
  const { a, f } = await f_openConfirmingLane(t);
  const beforeIds = new Set(i_readItems(f).map((x) => x.id));

  await i_openItem(f, a.id);
  const cancelBtn = f.page.locator('#drawer [data-cancel-merge]');
  assert.equal(
    await f_eventually(async () => (await cancelBtn.count()) === 1),
    true,
    '已合入条目操作区应有取消合入按钮（REQ-20261210-002 SC-3 入口）',
  );
  await cancelBtn.click();
  const modal = f.page.locator('[data-cancel-merge-modal]');
  assert.equal(
    await f_eventually(async () => await modal.isVisible()),
    true,
    '点击取消合入后应弹出原因弹窗（REQ-20261210-002 SC-3）',
  );

  // 输入：点「关闭」
  await f.page.locator('[data-cancel-merge-modal] [data-cancel-merge-cancel]').click();

  // 预期 1：弹窗收起
  assert.equal(
    await f_eventually(async () => !(await modal.isVisible())),
    true,
    '点关闭后弹窗应收起（REQ-20261210-002 SC-3 异常流程）',
  );

  // 预期 2：不新增条目、原条目原状（独立观测：runtime 状态文件）
  assert.equal(
    i_readItems(f).filter((x) => !beforeIds.has(x.id)).length,
    0,
    '关闭弹窗不应创建任何新条目（REQ-20261210-002 SC-3 异常流程）',
  );
  const st = i_readState(f, a.id);
  assert.equal(st.status, 'in-progress', '关闭弹窗后原条目应保持开发中（待测试）');
  assert.ok(st.agentCompletedAt, '关闭弹窗后上报标记应原样保留');
});

/**
 * 场景：SC-4 待测试条目（已合入与未合入）详情都不渲染「确认完成」按钮（README SC-4 界面侧）。
 * 输入：【文件】已合入与未合入各一条待测试条目；【界面】分别打开详情抽屉。
 * 预期：两个抽屉的操作区都没有 data-act="done" 的确认完成按钮；未合入条目仍保留两个退回按钮。
 * 单号：REQ-20261210-002。
 */
test('SC-4-01 待测试条目详情不渲染确认完成按钮', async function testTestingDrawerHasNoDoneButton(t) {
  const { a, b, f } = await f_openConfirmingLane(t);

  // 预期 1：已合入条目无确认完成（当前实现仍渲染，行为未实现时这里是断言红灯）
  await i_openItem(f, a.id);
  assert.equal(
    await f.page.locator('#drawer [data-act="done"]').count(),
    0,
    '已合入待测试条目不应渲染确认完成按钮（REQ-20261210-002 SC-4）',
  );

  // 预期 2：未合入条目同样无确认完成
  await i_openItem(f, b.id);
  assert.equal(
    await f.page.locator('#drawer [data-act="done"]').count(),
    0,
    '未合入待测试条目不应渲染确认完成按钮（REQ-20261210-002 SC-4）',
  );

  // 预期 3：未合入条目的退回入口保持（护栏：本单只去掉完成按钮）
  assert.equal(
    await f.page.locator('#drawer [data-act="planned"][data-label="退回已计划"]').count(),
    1,
    '未合入条目应保留退回已计划按钮（REQ-20261210-002 SC-5 护栏）',
  );
  assert.equal(
    await f.page.locator('#drawer [data-act="accepted"][data-label="退回已接受（交回分析）"]').count(),
    1,
    '未合入条目应保留退回已接受（交回分析）按钮（REQ-20261210-002 SC-5 护栏）',
  );
});

/**
 * 场景：SC-4 看板状态接口拒绝「待测试 → 已完成」（README SC-4 接口侧，决定⑥）。
 * 输入：【文件】已合入与未合入各一条待测试条目；【接口】POST /api/item/<ID>/status {to:"done"}。
 * 预期：两个流转都返回非 200，错误说明不再人工确认完成、完成由发布流程自动处理；条目保持待测试。
 * 单号：REQ-20261210-002。
 */
test('SC-4-02 看板状态接口拒绝待测试条目完成', async function testStatusApiRejectsDoneForTestingItems(t) {
  const { a, b, f } = await f_openConfirmingLane(t);

  // 输入：经状态接口直接发起两个完成流转
  const rMerged = await f_postStatus(f, a.id, 'done');
  const rUnmerged = await f_postStatus(f, b.id, 'done');

  // 预期 1：两个流转都被拒绝（当前实现放行，行为未实现时这里是断言红灯）
  assert.notEqual(rMerged.status, 200, `已合入待测试条目的完成应被接口拒绝：${JSON.stringify(rMerged)}`);
  assert.notEqual(rUnmerged.status, 200, `未合入待测试条目的完成应被接口拒绝：${JSON.stringify(rUnmerged)}`);

  // 预期 2：错误文案说明不再人工确认完成、由发布流程自动处理
  assert.match(String(rMerged.body?.error ?? ''), /确认完成/, `拒绝完成的错误应写明不再人工确认完成：${JSON.stringify(rMerged.body)}`);
  assert.match(String(rMerged.body?.error ?? ''), /自动|发布流程/, `拒绝完成的错误应说明由发布流程自动处理：${JSON.stringify(rMerged.body)}`);
  assert.match(String(rUnmerged.body?.error ?? ''), /确认完成/, `未合入条目拒绝完成的错误应写明不再人工确认完成：${JSON.stringify(rUnmerged.body)}`);

  // 预期 3：被拒后条目原状（独立观测：runtime 状态文件）
  const stA = i_readState(f, a.id);
  assert.equal(stA.status, 'in-progress', '已合入条目被拒后应保持开发中（待测试）');
  const stB = i_readState(f, b.id);
  assert.equal(stB.status, 'in-progress', '未合入条目被拒后应保持开发中（待测试）');
  assert.ok(stA.agentCompletedAt && stB.agentCompletedAt, '两个条目的上报标记都应原样保留');
});
