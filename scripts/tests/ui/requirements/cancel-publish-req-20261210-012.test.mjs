// REQ-20261210-012 已完成条目不允许驳回完成，改为提供「取消发布」按钮（浏览器黑盒，lite 链：
// 真实页面 + 生产前后端；环境边界经 litenvi-node 内存卷 / 内存 git / socket 服务）。覆盖
// README SC-1（已完成条目不再渲染「驳回完成」）、SC-2（操作区渲染「取消发布」）、SC-3（弹窗
// 与三个原因选项）、SC-4（提交后创建回退需求与复制需求、原条目保持已完成）、SC-5（英文文案
// 同步）、SC-6（网页状态接口拒绝 done → in-progress）、SC-8（未选原因不能提交、取消无副作用）。
// 命令行侧由 bin/tasks/status-done-reject-req-20261210-012.test.mjs 承接（SC-7）。
// 条目现场按看板数据形状直接播种（只写初始条件）；断言用 node:assert：页面事实先经 f_eventually
// 等到（最多 8 秒）再断言，行为未实现时给出的是断言红灯（ERR_ASSERTION），而不是等待超时。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_readItems, i_readState } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem, i_SEL } from '../../lib/req-selectors.mjs';

// 取消发布按钮定位：详情操作区按钮文案「取消发布」（中文原文为键；exact 不误命中「确认取消发布」）
const f_cancelBtn = (f) => f.page.locator('#drawer').getByRole('button', { name: '取消发布', exact: true });
// 驳回完成按钮定位：现行详情操作区 data-act="in-progress"（本单要求移除）
const f_rejectBtn = (f) => f.page.locator('#drawer [data-act="in-progress"]');
// 弹窗控件定位：原因选项与确认按钮按规格文案定位（「确认取消发布」exact 不误命中「取消发布」按钮）
const f_reasonOption = (f, label) => f.page.getByText(label, { exact: true });
const f_confirmBtn = (f) => f.page.getByRole('button', { name: '确认取消发布', exact: true });
const f_dialogCancelBtn = (f) => f.page.getByRole('button', { name: '取消', exact: true });

// 私有：等待一条页面事实成立（最多 8 秒），返回是否成立。登记用例据此用 node:assert 断言，
// 行为尚未实现时得到的是断言红灯（ERR_ASSERTION）而不是等待超时。
async function f_eventually(check) {
  return expect.poll(check, { message: '等待页面事实成立（最多 8 秒，结果交回用例断言）', timeout: 8_000 }).toBe(true).then(() => true, () => false);
}

// 私有：种子条目之外的新条目（取消发布创建的回退需求与复制需求），返回状态对象数组。
function f_newItems(f, seedId) {
  return i_readItems(f).filter((it) => it.id !== seedId);
}

// 私有：装配一条已完成条目并打开其详情（已完成档）。
async function f_openDoneDrawer(t) {
  const a = i_item(1, { title: '官网首页改版', description: '首页视觉与信息架构改版，已随 2.0.0 发布。', status: 'done', owner: 'codex', agentCompletedAt: '2026-10-07T10:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  await i_lane(f, 'done');
  await i_openItem(f, a.id);
  return { a, f };
}

// 私有：经看板网页端状态接口直接提交流转（与页面按钮同一接口），返回状态码与响应体。
async function f_postStatus(f, id, to) {
  const response = await f.page.request.post(new URL(`/api/item/${id}/status`, f.page.url()).href, { data: { to } });
  return { status: response.status(), body: await response.json().catch(() => ({})) };
}

/**
 * 场景：SC-1 已完成条目详情不再显示「驳回完成」按钮（README SC-1 界面侧；含快捷撤销停用的
 * 底层说明——撤销也走同一状态边，由 SC-6 接口拒绝覆盖）。
 * 输入：【文件】一条已完成条目；【界面】已完成档打开条目详情。
 * 预期：详情操作区没有 data-act="in-progress" 的「驳回完成」按钮。
 * 单号：REQ-20261210-012（SC-1）。
 */
test('SC-1-01 已完成详情不再显示驳回完成按钮', async function testDoneItemHasNoRejectCompletion(t) {
  const { a, f } = await f_openDoneDrawer(t);

  // 预期 1：操作区不存在「驳回完成」按钮（行为未实现时当前仍渲染，count=1，断言红灯）
  assert.equal(
    await f_eventually(async () => (await f_rejectBtn(f).count()) === 0),
    true,
    '已完成条目详情不应再有驳回完成按钮（REQ-20261210-012 SC-1）',
  );
  // 预期 2：条目保持已完成原状（只观察，未做任何操作）
  assert.equal(i_readState(f, a.id).status, 'done', '打开详情本身不应改变已完成状态（REQ-20261210-012 SC-1）');
});

/**
 * 场景：SC-2 已完成条目详情显示「取消发布」按钮（README SC-2）。
 * 输入：【文件】一条已完成条目；【界面】已完成档打开条目详情。
 * 预期：操作区出现文案为「取消发布」的按钮。
 * 单号：REQ-20261210-012（SC-2）。
 */
test('SC-2-01 已完成详情显示取消发布按钮', async function testDoneItemShowsCancelPublish(t) {
  const { f } = await f_openDoneDrawer(t);

  // 预期：操作区有「取消发布」按钮（行为未实现时不存在，count=0，断言红灯）
  assert.equal(
    await f_eventually(async () => (await f_cancelBtn(f).count()) === 1),
    true,
    '已完成条目详情应有「取消发布」按钮（REQ-20261210-012 SC-2）',
  );
});

/**
 * 场景：SC-3 点击取消发布打开原因选择弹窗，三个原因选项齐全（README SC-3）。
 * 输入：【界面】已完成条目详情点击「取消发布」。
 * 预期：弹窗展示说明与「需求不合理 / 实现不合理 / 质量不过关」三个原因选项，底部有
 * 「确认取消发布」与「取消」按钮。
 * 单号：REQ-20261210-012（SC-3）。
 */
test('SC-3-01 取消发布弹窗显示三个原因选项', async function testCancelPublishDialogShowsReasons(t) {
  const { f } = await f_openDoneDrawer(t);
  // 输入：点击取消发布（按钮未实现时下面存在断言先红灯，点击不会执行）
  assert.equal(
    await f_eventually(async () => (await f_cancelBtn(f).count()) === 1),
    true,
    '已完成条目详情应有「取消发布」按钮可点（REQ-20261210-012 SC-3）',
  );
  await f_cancelBtn(f).click();

  // 预期 1：弹窗渲染稳定后，三个原因选项出现（先等首个选项渲染，再断言，避免空 DOM 阶段假通过）
  await f_reasonOption(f, '需求不合理').waitFor({ state: 'visible', timeout: 8_000 }).catch(() => null);
  assert.equal(await f_reasonOption(f, '需求不合理').count(), 1, '弹窗应有「需求不合理」选项（REQ-20261210-012 SC-3）');
  assert.equal(await f_reasonOption(f, '实现不合理').count(), 1, '弹窗应有「实现不合理」选项（REQ-20261210-012 SC-3）');
  assert.equal(await f_reasonOption(f, '质量不过关').count(), 1, '弹窗应有「质量不过关」选项（REQ-20261210-012 SC-3）');
  // 预期 2：底部有确认与取消两个按钮
  assert.equal(await f_confirmBtn(f).count(), 1, '弹窗应有「确认取消发布」按钮（REQ-20261210-012 SC-3）');
  assert.equal(await f_dialogCancelBtn(f).count(), 1, '弹窗应有「取消」按钮（REQ-20261210-012 SC-3）');
});

/**
 * 场景：SC-4 选择原因确认后创建回退需求与复制需求，原条目保持已完成（README SC-4）。
 * 输入：【文件】一条已完成条目；【界面】点击「取消发布」→ 选「质量不过关」→ 点「确认取消发布」。
 * 预期：新增恰好两条待接受条目——回退需求（标题含原条目编号，README「描述」节含编号 / 回退
 * 范围 / 所选原因）与复制需求（标题含原标题，README「描述」节含原描述与所选原因）；原条目保持
 * 已完成；toast 提示成功。新条目描述内容读条目目录 README「描述」节核对（生产状态记录不含
 * description 字段，重新分析轮按 002 取消合入用例口径修订观察面），标题与状态仍读状态文件真实字段。
 * 单号：REQ-20261210-012（SC-4）。
 */
test('SC-4-01 确认取消发布创建回退与复制需求', async function testCancelPublishCreatesRevertAndCopyItems(t) {
  const { a, f } = await f_openDoneDrawer(t);
  // 基线：只有种子这一条条目
  assert.equal(i_readItems(f).length, 1, '基线：看板应只有种子这一条条目');
  // 输入：点取消发布 → 选「质量不过关」→ 确认
  assert.equal(
    await f_eventually(async () => (await f_cancelBtn(f).count()) === 1),
    true,
    '已完成条目详情应有「取消发布」按钮可点（REQ-20261210-012 SC-4）',
  );
  await f_cancelBtn(f).click();
  await f_reasonOption(f, '质量不过关').click();
  await f_confirmBtn(f).click();

  // 预期 1：恰好新增两条条目，均为待接受（先等创建落盘这个可观察点）
  assert.equal(
    await f_eventually(() => f_newItems(f, a.id).length === 2),
    true,
    `取消发布应恰好新建两条条目（实际新增 ${f_newItems(f, a.id).length} 条）（REQ-20261210-012 SC-4）`,
  );
  const news = f_newItems(f, a.id);
  // 按内容识别两条新条目：标题含原条目编号的是回退需求，标题含原标题的是复制需求
  const revert = news.find((it) => String(it.title || '').includes(a.id));
  const copy = news.find((it) => String(it.title || '').includes('官网首页改版'));
  assert.ok(revert, `应能按标题识别回退需求（新增条目标题：${news.map((it) => it.title).join('、')}）`);
  assert.ok(copy, `应能按标题识别复制需求（新增条目标题：${news.map((it) => it.title).join('、')}）`);
  assert.notEqual(revert.id, copy.id, '回退需求与复制需求应是两条不同条目（REQ-20261210-012 SC-4）');
  assert.equal(revert.status, 'submitted', '回退需求应为待接受状态（REQ-20261210-012 SC-4）');
  assert.equal(copy.status, 'submitted', '复制需求应为待接受状态（REQ-20261210-012 SC-4）');
  // 预期 2：回退需求写明回退对象、范围与所选原因（描述内容读新条目目录 README「描述」节——
  // 生产状态记录不含 description 字段，观察面对齐 002 取消合入用例）
  assert.ok(String(revert.title).includes(a.id), `回退需求标题应含原条目编号 ${a.id}（实际标题：${revert.title}）`);
  const revertReadme = f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/requirements/${revert.id}/README.md`);
  assert.ok(revertReadme.includes(a.id), `回退需求描述应含原条目编号 ${a.id}（实际 README：${revertReadme.slice(0, 300)}）`);
  assert.ok(revertReadme.includes('回退'), '回退需求描述应写明回退范围（REQ-20261210-012 SC-4）');
  assert.ok(revertReadme.includes('质量不过关'), '回退需求描述应含所选回退原因（REQ-20261210-012 SC-4）');
  // 预期 3：复制需求复制原条目内容并写明原因（同样读新条目 README「描述」节核对）
  assert.ok(String(copy.title).includes('官网首页改版'), `复制需求标题应含原标题「官网首页改版」（实际标题：${copy.title}）`);
  const copyReadme = f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/requirements/${copy.id}/README.md`);
  assert.ok(copyReadme.includes('首页视觉与信息架构改版'), `复制需求描述应含原描述内容（实际 README：${copyReadme.slice(0, 300)}）`);
  assert.ok(copyReadme.includes('质量不过关'), '复制需求描述应含所选回退原因（REQ-20261210-012 SC-4）');
  // 预期 4：原条目保持已完成；toast 提示取消发布已发起
  assert.equal(i_readState(f, a.id).status, 'done', '取消发布后原条目应保持已完成（REQ-20261210-012 SC-4）');
  assert.equal(
    await f_eventually(async () => String(await f.page.locator(i_SEL.toast).textContent() ?? '').includes('取消发布')),
    true,
    '成功后 toast 应提示取消发布已发起（REQ-20261210-012 SC-4）',
  );
});

/**
 * 场景：SC-5 英文界面下取消发布按钮与弹窗文案同步翻译（README SC-5）。
 * 输入：【界面】切到英文后在已完成档打开条目详情。
 * 预期：按钮文案为「Cancel publish」；弹窗标题含「Cancel publish ·」、确认按钮为
 * 「Confirm cancel publish」、原因选项为英文词条。
 * 单号：REQ-20261210-012（SC-5）。
 */
test('SC-5-01 英文界面下取消发布文案同步', async function testEnglishLocaleTranslatesCancelPublish(t) {
  const { f } = await f_openDoneDrawer(t);
  // 输入：切换到英文
  await f.page.locator('#btnLang').click();
  assert.equal(
    await f_eventually(async () => (await f.page.locator('html').getAttribute('lang')) === 'en'),
    true,
    '切换后界面语言应为英文',
  );

  // 预期 1：按钮文案为英文词条（行为未实现时按钮仍是中文或不存在，断言红灯）
  assert.equal(
    await f_eventually(async () => (await f.page.locator('#drawer').getByRole('button', { name: 'Cancel publish', exact: true }).count()) === 1),
    true,
    '英文界面下取消发布按钮应为「Cancel publish」（REQ-20261210-012 SC-5）',
  );
  // 输入：点开弹窗
  await f.page.locator('#drawer').getByRole('button', { name: 'Cancel publish', exact: true }).click();
  // 预期 2：弹窗渲染稳定后，标题、确认按钮与原因选项均为英文词条（先等首个选项渲染再断言）
  await f.page.getByText('Unreasonable requirement', { exact: true }).waitFor({ state: 'visible', timeout: 8_000 }).catch(() => null);
  assert.equal(
    String(await f.page.locator('body').textContent() ?? '').includes('Cancel publish ·'),
    true,
    '英文弹窗标题应为「Cancel publish · <编号>」（REQ-20261210-012 SC-5）',
  );
  assert.equal(await f.page.getByRole('button', { name: 'Confirm cancel publish', exact: true }).count(), 1, '英文确认按钮应为「Confirm cancel publish」（REQ-20261210-012 SC-5）');
  assert.equal(await f.page.getByText('Unreasonable requirement', { exact: true }).count(), 1, '英文弹窗应有「需求不合理」英文词条选项（REQ-20261210-012 SC-5）');
  assert.equal(await f.page.getByText('Unreasonable implementation', { exact: true }).count(), 1, '英文弹窗应有「实现不合理」英文词条选项（REQ-20261210-012 SC-5）');
  assert.equal(await f.page.getByText('Quality below bar', { exact: true }).count(), 1, '英文弹窗应有「质量不过关」英文词条选项（REQ-20261210-012 SC-5）');
});

/**
 * 场景：SC-6 网页状态接口拒绝已完成条目的驳回完成（README SC-6 接口侧）。
 * 输入：【接口】已完成条目；POST /api/item/<编号>/status {to:"in-progress"}（绕过页面按钮直接调接口）。
 * 预期：接口非 200 并说明不允许驳回完成；条目保持已完成、历史不变。
 * 单号：REQ-20261210-012（SC-6）。
 */
test('SC-6-01 网页状态接口拒绝已完成条目驳回', async function testStatusApiRejectsDoneRejection(t) {
  const { a, f } = await f_openDoneDrawer(t);
  const historyBefore = i_readState(f, a.id).history?.length ?? 0;

  const r = await f_postStatus(f, a.id, 'in-progress');

  // 预期 1：接口不成功（当前放行返回 200，断言红灯）并说明不允许驳回完成
  assert.notEqual(r.status, 200, `已完成条目经接口驳回完成不应成功：${JSON.stringify(r)}`);
  assert.match(String(r.body?.error ?? ''), /已完成/, `接口错误应说明已完成条目不允许驳回完成：${JSON.stringify(r.body)}`);
  // 预期 2：条目保持已完成、历史无新增
  const st = i_readState(f, a.id);
  assert.equal(st.status, 'done', '接口拒绝后条目应保持已完成');
  assert.equal(st.history?.length ?? 0, historyBefore, '接口拒绝后历史记录不应新增');
});

/**
 * 场景：SC-8 未选原因时确认不可用，点取消无任何副作用（README SC-8）。
 * 输入：【界面】点击「取消发布」打开弹窗但不选原因；随后点「取消」。
 * 预期：未选原因时「确认取消发布」禁用；点取消关闭弹窗，不产生新条目，原条目保持已完成。
 * 单号：REQ-20261210-012（SC-8）。
 */
test('SC-8-01 未选原因不能提交且取消无副作用', async function testCancelPublishWithoutReasonBlockedAndCancelSafe(t) {
  const { a, f } = await f_openDoneDrawer(t);
  assert.equal(i_readItems(f).length, 1, '基线：看板应只有种子这一条条目');
  // 输入：打开弹窗，不选原因
  assert.equal(
    await f_eventually(async () => (await f_cancelBtn(f).count()) === 1),
    true,
    '已完成条目详情应有「取消发布」按钮可点（REQ-20261210-012 SC-8）',
  );
  await f_cancelBtn(f).click();

  // 预期 1：未选原因时确认按钮禁用（先等弹窗渲染稳定；选定原因后可用，说明禁用来自原因校验）
  await f_confirmBtn(f).waitFor({ state: 'attached', timeout: 8_000 }).catch(() => null);
  assert.equal(await f_confirmBtn(f).isDisabled(), true, '未选原因时「确认取消发布」应禁用（REQ-20261210-012 SC-8）');
  await f_reasonOption(f, '实现不合理').click();
  assert.equal(await f_confirmBtn(f).isDisabled(), false, '选定原因后「确认取消发布」应可用（REQ-20261210-012 SC-8）');

  // 输入：点「取消」
  const dlg = f.page.getByRole('dialog').filter({ hasText: '取消发布' });
  await dlg.first().waitFor({ state: 'visible', timeout: 8_000 }).catch(() => null);
  await f_dialogCancelBtn(f).click();

  // 预期 2：弹窗关闭（渲染出现后再断言不可见，避免空 DOM 阶段假通过），无新条目产生，原条目保持已完成
  await expect(dlg.first(), '点取消后弹窗应关闭（REQ-20261210-012 SC-8）').not.toBeVisible();
  assert.equal(f_newItems(f, a.id).length, 0, '取消后不应产生任何新条目（REQ-20261210-012 SC-8）');
  assert.equal(i_readState(f, a.id).status, 'done', '取消后原条目应保持已完成（REQ-20261210-012 SC-8）');
});
