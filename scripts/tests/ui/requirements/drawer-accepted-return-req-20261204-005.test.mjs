// REQ-20261204-005 待测试条目详情页提供「退回已接受（交回分析）」入口（浏览器黑盒，lite 链：
// 真实页面 + 生产前后端；环境边界经 litenvi-node 内存卷 / 内存 git / socket 服务）。覆盖
// README SPEC-04：待测试条目操作区显示新按钮且点击流转成功并反馈；开发中未上报条目不显示
// 新按钮（护栏断言随 SC-08 登记）；待人工决策中按钮禁用（SPEC-05 界面侧）；未作答分析确认
// 时点击失败 toast（SPEC-06 界面侧）。命令行侧由
// bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs 承接。
// 条目现场按看板数据形状直接播种（只写初始条件）；页面定位沿用 README「界面设计」的 data-* 标记。
// 断言用 node:assert：页面事实先经 f_eventually 等到（最多 8 秒）再断言，行为未实现时给出的是
// 断言红灯（ERR_ASSERTION），而不是等待超时。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_readState } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem, i_SEL } from '../../lib/req-selectors.mjs';

const f_T0 = '2026-12-04T10:00:00.000Z';
const f_HOLDS_FILE = `${i_BOARD_ROOT}/runtime/holds/holds.json`;
const f_CONFIRMS_FILE = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
// 新按钮定位：详情页操作区 data-act="accepted"（退回已接受（交回分析））
const f_returnBtn = (f) => f.page.locator('#drawer [data-act="accepted"]');
const f_plannedBtn = (f) => f.page.locator('#drawer [data-act="planned"]');

// 私有：等待一条页面事实成立（最多 8 秒），返回是否成立。登记用例据此用 node:assert 断言，
// 行为尚未实现时得到的是断言红灯（ERR_ASSERTION）而不是等待超时。
async function f_eventually(check) {
  return expect.poll(check, { message: '等待页面事实成立（最多 8 秒，结果交回用例断言）', timeout: 8_000 }).toBe(true).then(() => true, () => false);
}

// 私有：播种「待人工决策」现场（holding + 一个未答问题），形状与运行时账本一致（只写初始条件）
function f_writeHold(fs, id) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/holds`, { recursive: true });
  fs.writeFileSync(f_HOLDS_FILE, JSON.stringify({
    version: 1,
    items: {
      [id]: {
        state: 'holding', round: 1, itemId: id, title: '退回防呆', declaredAt: f_T0, declaredBy: 'worker-a',
        reason: '范围取舍需人工决策',
        questions: [{ id: 'q1', question: '是否包含移动端入口？', answer: null }],
        events: [{ at: f_T0, kind: 'declared', by: 'worker-a', note: '声明问题清单' }],
        resumedAt: null, updatedAt: f_T0,
      },
    },
    archived: {},
  }, null, 2) + '\n');
}

// 私有：播种「未作答分析确认」现场（kind=analyze、state=waiting）
function f_writeAnalyzeConfirm(fs, id) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/confirms`, { recursive: true });
  fs.writeFileSync(f_CONFIRMS_FILE, JSON.stringify({
    version: 1,
    items: {
      [id]: {
        state: 'waiting', round: 1, kind: 'analyze', itemId: id, title: '确认分析口径',
        declaredAt: f_T0, declaredBy: 'analysis-a', reason: '分析发现规格歧义，请人工确认口径',
        questions: [{ id: 'q1', question: '按方案 A 还是 B？', answer: null }],
        fingerprint: { version: 1, files: {} },
        events: [{ at: f_T0, kind: 'declared', by: 'analysis-a', note: '声明确认问题' }],
      },
    },
    archived: {},
  }, null, 2) + '\n');
}

// 私有：装配一条「待测试」条目（开发中 + 上报标记）并打开确认档详情
async function f_openReportedDrawer(t, { seed = null } = {}) {
  const a = i_item(1, { title: '待测试直退', status: 'in-progress', agentCompletedAt: f_T0, owner: 'worker-a' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [a],
    seed: (fs) => { if (seed) seed(fs, a.id); },
  }));
  await i_lane(f, 'confirming'); // 待测试条目落在确认档（laneOf：in-progress + 上报标记）
  await i_openItem(f, a.id);
  return { a, f };
}

/**
 * 场景：SC-08 待测试条目显示「退回已接受（交回分析）」按钮且点击流转成功（README SPEC-04 正常流程）；
 * 同例护栏：开发中未上报条目不显示该按钮（SPEC-08 界面侧）。
 * 输入：【界面】确认档打开待测试条目详情；点击「↩ 退回已接受（交回分析）」。
 * 预期：按钮存在且文案含「退回已接受」；点击后 toast 含「已退回已接受」；条目状态回已接受
 * （独立观测：runtime 状态文件）；开发中未上报条目的详情只有「确认完成 / 退回已计划」两按钮。
 * 单号 REQ-20261204-005（SPEC-04；护栏对应 SPEC-08）。 */
test('SC-08 待测试详情显示退回已接受按钮且点击流转成功', async function testReportedDrawerShowsReturnToAcceptedAndWorks(t) {
  const a = i_item(1, { title: '待测试直退', status: 'in-progress', agentCompletedAt: f_T0, owner: 'worker-a' });
  const b = i_item(2, { title: '开发中未上报', status: 'in-progress', agentCompletedAt: null, owner: 'worker-b' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a, b] }));
  await i_lane(f, 'confirming');
  await i_openItem(f, a.id);

  // 预期 1：操作区有「退回已接受（交回分析）」按钮且文案写明退回已接受（行为未实现时这里是断言红灯）
  const btn = f_returnBtn(f);
  assert.equal(
    await f_eventually(async () => (await btn.count()) === 1),
    true,
    '待测试详情应有退回已接受入口（REQ-20261204-005 SPEC-04）',
  );
  assert.equal(
    await f_eventually(async () => String(await btn.textContent() ?? '').includes('退回已接受')),
    true,
    '按钮文案应写明退回已接受（REQ-20261204-005 SPEC-04）',
  );

  // 输入：点击退回已接受
  await btn.click();

  // 预期 2：成功反馈 + 状态回已接受（先等流转完成这两个可观察点，再做后面的事实核对）
  assert.equal(
    await f_eventually(async () => String(await f.page.locator(i_SEL.toast).textContent() ?? '').includes('已退回已接受')),
    true,
    '应提示已退回已接受（REQ-20261204-005 SPEC-04）',
  );
  assert.equal(
    await f_eventually(() => i_readState(f, a.id).status === 'accepted'),
    true,
    '条目状态应回已接受（REQ-20261204-005 SPEC-04）',
  );

  // 护栏（SPEC-08 界面侧）：开发中未上报条目不显示新按钮，维持两按钮
  await i_lane(f, 'developing');
  await i_openItem(f, b.id);
  assert.equal(await f_returnBtn(f).count(), 0, '未上报条目不应显示退回已接受按钮（REQ-20261204-005 SPEC-08）');
  assert.equal(await f.page.locator('#drawer [data-act="done"]').count(), 1, '未上报条目仍应有确认完成（REQ-20261204-005 SPEC-08 护栏）');
  assert.equal(await f_plannedBtn(f).count(), 1, '未上报条目仍应有退回已计划（REQ-20261204-005 SPEC-08 护栏）');
});

/**
 * 场景：SC-09 待人工决策中退回按钮禁用并带提示（README SPEC-05 界面侧）。
 * 输入：【界面】待测试条目带活跃 hold（未答决策），打开详情。
 * 预期：「↩ 退回已接受（交回分析）」与「↩ 退回已计划」都禁用，tooltip 说明先到「待人工确认」
 * 补齐决策；条目保持待测试原状（状态与上报标记不变）。
 * 单号 REQ-20261204-005（SPEC-05）。 */
test('SC-09 待人工决策中退回按钮禁用', async function testHoldDisablesReturnButtons(t) {
  const { a, f } = await f_openReportedDrawer(t, { seed: f_writeHold });

  const btn = f_returnBtn(f);
  assert.equal(
    await f_eventually(async () => (await btn.count()) === 1),
    true,
    '待人工决策中新按钮应存在（REQ-20261204-005 SPEC-04）',
  );
  // 预期：两个「↩」按钮禁用且 tooltip 写明决策指引（新按钮与退回已计划同口径）；
  // 禁用即入口不可达，条目保持待测试原状（独立观测：状态文件基线核对）
  assert.equal(await f_eventually(() => btn.isDisabled()), true, '待人工决策中新按钮应禁用（REQ-20261204-005 SPEC-05）');
  assert.equal(
    await f_eventually(async () => String(await btn.getAttribute('title') ?? '').includes('待人工决策中')),
    true,
    '新按钮 tooltip 应指引补齐决策（REQ-20261204-005 SPEC-05）',
  );
  assert.equal(await f_eventually(() => f_plannedBtn(f).isDisabled()), true, '退回已计划应禁用（既有口径，REQ-20261204-005 护栏）');
  assert.equal(i_readState(f, a.id).status, 'in-progress', '待人工决策中条目应保持开发中（REQ-20261204-005 SPEC-05）');
  assert.ok(i_readState(f, a.id).agentCompletedAt, '待人工决策中上报标记应保留（REQ-20261204-005 SPEC-05）');
});

/**
 * 场景：SC-10 未作答分析确认时点击提示服务端错误（README SPEC-06 界面侧）。
 * 输入：【界面】待测试条目带 waiting 的分析确认记录；点击「↩ 退回已接受（交回分析）」。
 * 预期：toast 原样提示「未作答的分析确认记录」错误并指引作答或作废；条目保持待测试原状。
 * 单号 REQ-20261204-005（SPEC-06）。 */
test('SC-10 未作答分析确认时点击提示错误', async function testAnalysisConfirmShowsErrorToast(t) {
  const { a, f } = await f_openReportedDrawer(t, { seed: f_writeAnalyzeConfirm });

  const btn = f_returnBtn(f);
  assert.equal(
    await f_eventually(async () => (await btn.count()) === 1),
    true,
    '分析确认未答时按钮仍应显示（REQ-20261204-005 SPEC-04）',
  );

  // 输入：点击退回已接受（服务端按 SPEC-06 拒绝）
  await btn.click();

  // 预期：错误 toast 原样透出、条目保持待测试（独立观测：状态文件）
  assert.equal(
    await f_eventually(async () => String(await f.page.locator(i_SEL.toast).textContent() ?? '').includes('未作答的分析确认记录')),
    true,
    'toast 应原样提示确认记录未作答（REQ-20261204-005 SPEC-06）',
  );
  assert.equal(i_readState(f, a.id).status, 'in-progress', '拒绝后条目应保持开发中（REQ-20261204-005 SPEC-06）');
  assert.ok(i_readState(f, a.id).agentCompletedAt, '拒绝后上报标记应原样保留（REQ-20261204-005 SPEC-06）');
});
