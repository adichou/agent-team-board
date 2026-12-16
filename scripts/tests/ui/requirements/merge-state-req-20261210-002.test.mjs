// REQ-20261210-002 待测试条目区分已合入与未合入（浏览器黑盒，lite 链：真实页面 + 生产前后端；
// 环境边界经 litenvi-node 内存卷 / socket 服务）。原覆盖 README 规格：SC-1（徽标）、SC-2（已合入
// 禁止退回：按钮隐藏 + 状态接口拒绝）、SC-3（取消合入弹窗与回退单/复制单创建）、SC-4（待测试
// 无确认完成按钮 + 状态接口拒绝 done）。终端入口由 bin/tasks/merge-state-cli-req-20261210-002
// .test.mjs 承接。「已合入」现场按合回账本形状播种（runtime/commits/runs/<runId>/run.json，
// phase=committed，只写初始条件）；页面事实先经 f_eventually 等到再断言，行为未实现时给出的
// 是断言红灯（ERR_ASSERTION），而不是等待超时。
// REQ-20261215-003 修订：「已合入」成为独立状态（merged）后，本文件的口径随新状态机搬迁——
// SC-1 徽标随 SPEC-11 取消（改断言列表与详情都不再有徽标，迁移后的存量条目同款）；SC-2 ～
// SC-4 的种子从「开发中 + 已上报 + 合回账本」改为 merged 状态条目本身，档位点击按新分栏自适应
//（merged 档上线点 merged，上线前旧档 confirming）；SC-4 对已合入条目的错误文案断言放宽为
// 「拒绝 + 状态零变化」（具体文案归 REQ-20261215-003 SPEC-03），未合入条目的原契约不变。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_readItems, i_readState } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_T0 = '2026-12-10T09:00:00.000Z';
const f_ORIG_DESC = '支持把看板数据导出为 PDF 报表，包含列选择与分页设置。';

// 私有：等待一条页面事实成立（最多 3 秒），返回是否成立。登记用例据此用 node:assert 断言，
// 行为尚未实现时得到的是断言红灯（ERR_ASSERTION）而不是等待超时；实现后事实立即成立，不受
// 等待上限影响。
async function f_eventually(check) {
  return expect.poll(check, { message: '等待页面事实成立（最多 3 秒，结果交回用例断言）', timeout: 3_000 }).toBe(true).then(() => true, () => false);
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

// 私有：打开「已合入形态条目」所在档——merged 档上线后点 merged；上线前按旧形态所在档兜底
//（merged 状态种子在旧分栏不可见，走 legacy 存量形态的 confirming 档）。两态都只点存在的档位。
async function f_openMergedLane(fixture) {
  if (await fixture.page.locator('#filterBar [data-filter="merged"]').count() === 1) await i_lane(fixture, 'merged');
  else await i_lane(fixture, 'confirming');
}

// 私有：打开「已上报未合入条目」所在档——merged 档上线后这类条目按开发中档展示；上线前在
// confirming（待测试）档。
async function f_openDevelopingLane(fixture) {
  if (await fixture.page.locator('#filterBar [data-filter="developing"]').count() === 1) await i_lane(fixture, 'developing');
  else await i_lane(fixture, 'confirming');
}

// 私有：装配两条条目——甲为已合入形态（merged 状态 + 合回账本）、乙为已上报未合入形态（开发中
// + 上报标记，无账本）——并打开看板（不切档位，由用例按需选档）。
async function f_openBoardWithPair(t) {
  const a = i_item(1, { title: '已合入示例', status: 'merged', agentCompletedAt: f_T0, owner: 'worker-a', description: f_ORIG_DESC });
  const b = i_item(2, { title: '未合入示例', status: 'in-progress', agentCompletedAt: f_T0, owner: 'worker-b', description: '看板深色模式适配的描述内容。' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [a, b],
    seed: (fs) => f_seedMergeLedger(fs, a.id, a.title),
  }));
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
 * 场景：SC-1（随 REQ-20261215-003 SPEC-11 取消徽标）列表卡片与详情抽屉不再显示「已合入 /
 * 未合入」徽标——已合入由状态本身表达。
 * 输入：【文件】存量形态条目甲（开发中 + 上报 + 合回账本，服务启动时迁移为已合入）与已上报
 * 未合入条目乙；【界面】所在档列表与两个详情抽屉。
 * 预期：列表与抽屉都没有 data-merge-state 徽标；旧口径下的「已合入 / 未合入」徽标不再出现。
 * 单号：REQ-20261210-002（SC-1 随 REQ-20261215-003 SPEC-11 取消，改测徽标不出现）。
 */
test('SC-1-01 待测试条目列表与详情显示已合入未合入徽标', async function testMergedBadgesShownOnCardAndDrawer(t) {
  const { a, b, f } = await f_openBoardWithPair(t);
  // 输入：打开甲所在档（新分栏为已合入档；上线前甲是存量形态，在待测试档）
  await f_openMergedLane(f);

  // 预期 1：列表不再渲染已合入 / 未合入徽标（行为未实现时这里断言红灯：徽标仍在）
  assert.equal(
    await f_eventually(async () => (await f.page.locator('#reqList [data-merge-state]').count()) === 0),
    true,
    '列表卡片不应再显示已合入 / 未合入徽标（REQ-20261215-003 SPEC-11）',
  );

  // 预期 2：甲的详情抽屉同一口径（无徽标）
  await i_openItem(f, a.id);
  assert.equal(
    await f_eventually(async () => (await f.page.locator('#drawer [data-merge-state]').count()) === 0),
    true,
    '详情抽屉不应再显示已合入 / 未合入徽标（REQ-20261215-003 SPEC-11）',
  );

  // 预期 3：乙（已上报未合入）详情同样无徽标
  await f_openDevelopingLane(f);
  await i_openItem(f, b.id);
  assert.equal(
    await f_eventually(async () => (await f.page.locator('#drawer [data-merge-state]').count()) === 0),
    true,
    '未合入条目的详情抽屉同样不应有徽标（REQ-20261215-003 SPEC-11）',
  );
});

/**
 * 场景：SC-2 已合入条目的详情抽屉不渲染退回按钮，并提供「取消合入」入口（README SC-2 界面侧）。
 * 输入：【文件】已合入条目（merged 状态 + 合回账本）；【界面】所在档打开该条目详情。
 * 预期：「↩ 退回已计划」「↩ 退回已接受（交回分析）」都不渲染；操作区有「取消合入」按钮。
 * 单号：REQ-20261210-002。
 */
test('SC-2-01 已合入条目详情不渲染退回按钮且提供取消合入', async function testMergedDrawerHidesReturnsShowsCancelMerge(t) {
  const { a, f } = await f_openBoardWithPair(t);
  await f_openMergedLane(f);
  assert.equal(
    await f_eventually(async () => (await f.page.locator(`#reqList .req-row[data-id="${a.id}"]`).count()) === 1),
    true,
    '前置：已合入条目应在当前档列表可见（REQ-20261210-002 SC-2）',
  );
  await i_openItem(f, a.id);

  // 预期 1：两个退回按钮都不渲染（merged 形态暂无任何操作按钮，本断言在两态下都成立）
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

  // 预期 2：操作区提供「取消合入」入口（行为未实现时这里断言红灯：merged 形态暂无操作按钮）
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
 * 输入：【文件】已合入条目（merged 状态 + 合回账本）；【接口】POST /api/item/<ID>/status
 * {to:"planned"} 与 {to:"accepted"}。
 * 预期：两个流转都返回非 200，错误说明条目已合入并指引「取消合入」；条目保持已合入原状。
 * 单号：REQ-20261210-002（接口拒绝文案口径随 REQ-20261215-003 SPEC-03 保持）。
 */
test('SC-2-02 看板状态接口拒绝已合入条目退回', async function testStatusApiRejectsReturnForMergedItem(t) {
  const { a, f } = await f_openBoardWithPair(t);

  // 输入：经状态接口直接发起两个退回流转
  const rPlanned = await f_postStatus(f, a.id, 'planned');
  const rAccepted = await f_postStatus(f, a.id, 'accepted');

  // 预期 1：两个流转都被拒绝（当前实现对 merged 形态按「非法流转」拒绝，文案没有已合入指引，
  // 这里断言红灯）
  assert.notEqual(rPlanned.status, 200, `已合入条目退回已计划应被接口拒绝：${JSON.stringify(rPlanned)}`);
  assert.notEqual(rAccepted.status, 200, `已合入条目退回已接受应被接口拒绝：${JSON.stringify(rAccepted)}`);

  // 预期 2：错误文案说明已合入并指引取消合入
  assert.match(String(rPlanned.body?.error ?? ''), /已合入/, `拒绝退回已计划的错误应说明已合入：${JSON.stringify(rPlanned.body)}`);
  assert.match(String(rPlanned.body?.error ?? ''), /取消合入/, `拒绝退回已计划的错误应指引取消合入：${JSON.stringify(rPlanned.body)}`);
  assert.match(String(rAccepted.body?.error ?? ''), /已合入/, `拒绝退回已接受的错误应说明已合入：${JSON.stringify(rAccepted.body)}`);

  // 预期 3：被拒后条目原状（独立观测：runtime 状态文件）
  const st = i_readState(f, a.id);
  assert.equal(st.status, 'merged', '被拒后条目应保持已合入');
  assert.ok(st.agentCompletedAt, '被拒后上报标记应原样保留');
  assert.equal(st.owner, 'worker-a', '被拒后认领者应原样保留');
});

/**
 * 场景：SC-3 点击「取消合入」弹出原因弹窗，固定三个原因选项（README SC-3 正常流程第一步）。
 * 输入：【文件】已合入条目（merged 状态 + 合回账本）；【界面】详情点「取消合入」。
 * 预期：弹窗可见；原因单选恰好三项，文案为需求不合理 / 实现不合理 / 质量不过关。
 * 单号：REQ-20261210-002。
 */
test('SC-3-01 取消合入弹窗展示三个原因选项', async function testCancelMergeModalShowsThreeReasonOptions(t) {
  const { a, f } = await f_openBoardWithPair(t);
  await f_openMergedLane(f);
  assert.equal(
    await f_eventually(async () => (await f.page.locator(`#reqList .req-row[data-id="${a.id}"]`).count()) === 1),
    true,
    '前置：已合入条目应在当前档列表可见（REQ-20261210-002 SC-3）',
  );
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
 * 输入：【文件】已合入条目（merged 状态 + 合回账本）；【界面】取消合入弹窗选「质量不过关」
 * 并点确认。
 * 预期：恰好新增两个需求条目，均为 submitted；回退单内容写明原条目编号、回退与所选原因；
 * 复制单内容含原条目描述与所选原因（独立观测：条目目录 README 与 runtime 状态文件）。
 * 单号：REQ-20261210-002。
 */
test('SC-3-02 确认取消合入创建回退单与复制单', async function testCancelMergeCreatesRevertAndCopyItems(t) {
  const { a, f } = await f_openBoardWithPair(t);
  // 基线：确认前看板恰好两条条目
  const beforeIds = new Set(i_readItems(f).map((x) => x.id));
  assert.equal(beforeIds.size, 2, '基线：确认前看板应只有播种的两条条目');

  await f_openMergedLane(f);
  assert.equal(
    await f_eventually(async () => (await f.page.locator(`#reqList .req-row[data-id="${a.id}"]`).count()) === 1),
    true,
    '前置：已合入条目应在当前档列表可见（REQ-20261210-002 SC-3）',
  );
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
 * 输入：【文件】已合入条目（merged 状态 + 合回账本）；【界面】打开弹窗后点「关闭」。
 * 预期：弹窗收起；不新增条目；原条目保持已合入原状。
 * 单号：REQ-20261210-002。
 */
test('SC-3-03 关闭取消合入弹窗不创建条目', async function testCancelMergeDismissCreatesNothing(t) {
  const { a, f } = await f_openBoardWithPair(t);
  const beforeIds = new Set(i_readItems(f).map((x) => x.id));

  await f_openMergedLane(f);
  assert.equal(
    await f_eventually(async () => (await f.page.locator(`#reqList .req-row[data-id="${a.id}"]`).count()) === 1),
    true,
    '前置：已合入条目应在当前档列表可见（REQ-20261210-002 SC-3）',
  );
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
  assert.equal(st.status, 'merged', '关闭弹窗后原条目应保持已合入');
  assert.ok(st.agentCompletedAt, '关闭弹窗后上报标记应原样保留');
});

/**
 * 场景：SC-4 已合入与未合入条目详情都不渲染「确认完成」按钮（README SC-4 界面侧）。
 * 输入：【文件】已合入（merged 状态 + 账本）与未合入各一条待测试条目；【界面】分别打开详情
 * 抽屉。
 * 预期：两个抽屉的操作区都没有 data-act="done" 的确认完成按钮；未合入条目仍保留两个退回按钮。
 * 单号：REQ-20261210-002。
 */
test('SC-4-01 待测试条目详情不渲染确认完成按钮', async function testTestingDrawerHasNoDoneButton(t) {
  const { a, b, f } = await f_openBoardWithPair(t);

  // 预期 1：已合入条目无确认完成（行为未实现时这里断言红灯：入口前置不可达）
  await f_openMergedLane(f);
  assert.equal(
    await f_eventually(async () => (await f.page.locator(`#reqList .req-row[data-id="${a.id}"]`).count()) === 1),
    true,
    '前置：已合入条目应在当前档列表可见（REQ-20261210-002 SC-4）',
  );
  await i_openItem(f, a.id);
  assert.equal(
    await f.page.locator('#drawer [data-act="done"]').count(),
    0,
    '已合入条目不应渲染确认完成按钮（REQ-20261210-002 SC-4）',
  );

  // 预期 2：未合入条目同样无确认完成
  await f_openDevelopingLane(f);
  await i_openItem(f, b.id);
  assert.equal(
    await f.page.locator('#drawer [data-act="done"]').count(),
    0,
    '未合入条目不应渲染确认完成按钮（REQ-20261210-002 SC-4）',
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
 * 场景：SC-4 看板状态接口拒绝「待测试 → 已完成」（README SC-4 接口侧，决定⑥；已合入条目的
 * 拒绝文案随 REQ-20261215-003 SPEC-03 归它约束，这里只断言拒绝与状态零变化）。
 * 输入：【文件】已合入与未合入各一条条目；【接口】POST /api/item/<ID>/status {to:"done"}。
 * 预期：两个流转都返回非 200；未合入条目的错误说明不再人工确认完成、完成由发布流程自动处理；
 * 两个条目状态文件都保持原状。
 * 单号：REQ-20261210-002。
 */
test('SC-4-02 看板状态接口拒绝待测试条目完成', async function testStatusApiRejectsDoneForTestingItems(t) {
  const { a, b, f } = await f_openBoardWithPair(t);

  // 输入：经状态接口直接发起两个完成流转
  const rMerged = await f_postStatus(f, a.id, 'done');
  const rUnmerged = await f_postStatus(f, b.id, 'done');

  // 预期 1：两个流转都被拒绝
  assert.notEqual(rMerged.status, 200, `已合入条目的完成应被接口拒绝：${JSON.stringify(rMerged)}`);
  assert.notEqual(rUnmerged.status, 200, `未合入条目的完成应被接口拒绝：${JSON.stringify(rUnmerged)}`);

  // 预期 2：未合入条目的错误文案说明不再人工确认完成、由发布流程自动处理（原契约不变）
  assert.match(String(rUnmerged.body?.error ?? ''), /确认完成/, `未合入条目拒绝完成的错误应写明不再人工确认完成：${JSON.stringify(rUnmerged.body)}`);
  assert.match(String(rUnmerged.body?.error ?? ''), /自动|发布流程/, `未合入条目拒绝完成的错误应说明由发布流程自动处理：${JSON.stringify(rUnmerged.body)}`);

  // 预期 3：被拒后条目原状（独立观测：runtime 状态文件；已合入条目的文案口径归
  // REQ-20261215-003 SPEC-03，这里断言状态零变化）
  const stA = i_readState(f, a.id);
  assert.equal(stA.status, 'merged', '已合入条目被拒后应保持已合入');
  const stB = i_readState(f, b.id);
  assert.equal(stB.status, 'in-progress', '未合入条目被拒后应保持开发中');
  assert.ok(stA.agentCompletedAt && stB.agentCompletedAt, '两个条目的上报标记都应原样保留');
});
