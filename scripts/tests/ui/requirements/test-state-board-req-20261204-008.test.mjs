// REQ-20261204-008 AI 测试把条目上报为「测试中 / 已测试」——看板卡片与详情抽屉的浏览器黑盒用例。
// 装配：非 Git 项目；已上报的待测试条目 + runtime/test/runs 运行账本种子（在途 / 已合回 / 合回失败）；
// 真实页面 + 生产前后端（lite 链，装配见 scripts/tests/lib/lite-board.mjs）。
// 断言只看页面可见控件与 /api/board、/api/item 接口载荷，不读产品源码、不替换业务函数。
// 当前实现不下发 testState、徽标恒为「待测试」：本组用例按规格预期跑红，作为开发输入。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_TEST_RUNS = `${i_BOARD_ROOT}/runtime/test/runs`;

// 私有：一条「待测试」条目（in-progress 且已上报），上报时间按编号递增保证最旧优先语义。
function f_reported(number, overrides = {}) {
  const reportedAt = `2026-12-04T01:0${number}:00.000Z`;
  return i_item(number, {
    id: `REQ-20261204-${String(770 + number).padStart(3, '0')}`, title: `待测试条目 ${number}`, status: 'in-progress',
    agentCompletedAt: reportedAt,
    lastReport: { at: reportedAt, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null },
    ...overrides,
  });
}

// 私有：一条 AI 测试运行账本记录（形态对齐 atb test next 领取与 done 回执落账；reportedAt 即领取时的条目上报时间）。
function f_run({ runId, itemId, itemTitle, phase, at, mergeStatus = null }) {
  return {
    version: 1, runId, itemId, type: 'requirement', itemTitle, owner: 'qa-seed', executor: 'subagent',
    phase, createdAt: at, startedAt: null, finishedAt: phase === 'reserved' ? null : at, completedAt: phase === 'reserved' ? null : at,
    reportedAt: at, reason: null, summary: phase === 'reserved' ? null : '补了 2 条用例', issues: [], existingCaseRefs: [],
    claim: null, worktree: null, targetBranch: null, cases: [], counts: { green: 2, red: 0 },
    merge: mergeStatus ? { status: mergeStatus, commits: [], reason: mergeStatus === 'failed' ? '合回冲突（种子）' : null, at, attempts: 1 } : null,
    mergeBackDeferred: null, transition: phase === 'reserved' ? null : { status: 'stayed-in-test', at }, attempts: [],
  };
}

// 私有：把运行记录写进任务账本（运行数据是输入边界：领取/回执由 AI 测试 loop 产生，这里按既有面板用例口径作初始数据播种）。
function f_seedRun(fs, run) {
  fs.mkdirSync(`${f_TEST_RUNS}/${run.runId}`, { recursive: true });
  fs.writeFileSync(`${f_TEST_RUNS}/${run.runId}/run.json`, JSON.stringify(run));
}

// 私有：种一条嵌套下属 Bug（data/requirements/<REQ>/bugs/<BUG>/ + runtime/status/<BUG>.json）。
function f_seedNestedBug(fs, reqId, bug) {
  fs.mkdirSync(`${i_BOARD_ROOT}/data/requirements/${reqId}/bugs/${bug.id}`, { recursive: true });
  fs.writeFileSync(`${i_BOARD_ROOT}/data/requirements/${reqId}/bugs/${bug.id}/README.md`, `# ${bug.id} ${bug.title}\n\n## 现象\n\n${bug.title}。\n`);
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${bug.id}.json`, JSON.stringify(bug));
}

// 私有：读 /api/board 或 /api/item 载荷（默认项目的公开只读接口，页面同源）。
async function f_apiJson(f, pathname) {
  const response = await f.page.request.get(new URL(pathname, f.page.url()).href);
  assert.equal(response.status(), 200, `GET ${pathname} 应成功返回`);
  return response.json();
}

// 私有：打开看板并切到「待测试」档。
async function f_openConfirming(t, provided = {}) {
  const f = await i_openBoard(t, i_boardData({ git: false, ...provided }));
  await i_lane(f, 'confirming');
  return f;
}

// 私有：带自动等待的文案断言——playwright expect 失败的错误码是 ERR_TEST_FAILURE，转成
// ERR_ASSERTION（红灯核验要求断言码）；等待与比较仍由 expect 真实执行，通过时不产生任何断言。
async function f_expectText(locator, text, message) {
  try {
    await expect(locator, message).toHaveText(text);
  } catch (error) {
    assert.fail(`${message}：${String(error?.message || error).split('\n').slice(0, 12).join(' | ')}`);
  }
}

// 私有：带自动等待的样式类断言（同 f_expectText 的错误码转换口径）。
async function f_expectClass(locator, pattern, message) {
  try {
    await expect(locator, message).toHaveClass(pattern);
  } catch (error) {
    assert.fail(`${message}：${String(error?.message || error).split('\n').slice(0, 12).join(' | ')}`);
  }
}

const f_A = f_reported(1); // 无运行记录：待测试（无徽标）
const f_B = f_reported(2); // 在途运行：测试中
const f_C = f_reported(3); // 已合回完成：已测试
const f_D = f_reported(4); // 已核验但合回失败：测试中

/**
 * 场景：SPEC-01 状态标记下发——/api/board 按 AI 测试运行账本给待测试条目装配 testState。
 * 输入：【账本】三条待测试条目：A 无运行记录、B 有在途运行（phase=reserved）、C 有已合回完成运行（phase=done 且 merge=committed），
 * 各运行的上报时间与条目当前上报时间一致；【接口】GET /api/board。
 * 预期 1：A 不带 testState（待测试）；预期 2：B 的 testState 为 testing；预期 3：C 的 testState 为 tested。
 * 单号：REQ-20261204-008。
 */
test('SPEC-01 SC-01 看板接口按运行账本下发 testState', async function test_spec01_sc01_看板接口按运行账本下发_testState(t) {
  // 输入：三条待测试条目与各自形态的运行账本种子
  const f = await i_openBoard(t, i_boardData({
    git: false,
    items: [f_A, f_B, f_C],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-020100-a001', itemId: f_B.id, itemTitle: f_B.title, phase: 'reserved', at: f_B.agentCompletedAt }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-020200-c001', itemId: f_C.id, itemTitle: f_C.title, phase: 'done', at: f_C.agentCompletedAt, mergeStatus: 'committed' }));
    },
  }));
  const data = await f_apiJson(f, '/api/board');
  const byId = new Map(data.items.map((it) => [it.id, it]));
  // 预期 1：无运行记录的条目不带 testState
  assert.equal('testState' in byId.get(f_A.id), false, `${f_A.id} 无运行记录时不应带 testState 字段`);
  // 预期 2：在途运行 → testing
  assert.equal(byId.get(f_B.id)?.testState, 'testing', `${f_B.id} 有在途 AI 测试运行时 testState 应为 testing（当前实现不下发该字段）`);
  // 预期 3：已合回完成 → tested
  assert.equal(byId.get(f_C.id)?.testState, 'tested', `${f_C.id} 已完成合回时 testState 应为 tested（当前实现不下发该字段）`);
});

/**
 * 场景：SPEC-01 状态标记下发——已核验但合回未完成的条目仍是 testing（流程未收尾，不能提前标已测试）。
 * 输入：【账本】条目 D 有 phase=done 且 merge.status=failed 的运行，上报时间与当前上报一致；【接口】GET /api/board。
 * 预期 1：D 的 testState 为 testing；预期 2：对照条目 C（merge=committed）为 tested，两个形态可区分。
 * 单号：REQ-20261204-008。
 */
test('SPEC-01 SC-02 合回未完成的条目仍是 testing', async function test_spec01_sc02_合回未完成的条目仍是_testing(t) {
  // 输入：合回失败与合回成功两种 done 运行
  const f = await i_openBoard(t, i_boardData({
    git: false,
    items: [f_C, f_D],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-020300-c002', itemId: f_C.id, itemTitle: f_C.title, phase: 'done', at: f_C.agentCompletedAt, mergeStatus: 'committed' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-020400-d001', itemId: f_D.id, itemTitle: f_D.title, phase: 'done', at: f_D.agentCompletedAt, mergeStatus: 'failed' }));
    },
  }));
  const data = await f_apiJson(f, '/api/board');
  const byId = new Map(data.items.map((it) => [it.id, it]));
  // 预期 1：已核验但合回失败 → testing（AI 测试流程未收尾）
  assert.equal(byId.get(f_D.id)?.testState, 'testing', `${f_D.id} 合回未完成时 testState 应为 testing（当前实现不下发该字段）`);
  // 预期 2：与已合回完成的 tested 可区分
  assert.equal(byId.get(f_C.id)?.testState, 'tested', `${f_C.id} 已完成合回时 testState 应为 tested（当前实现不下发该字段）`);
});

/**
 * 场景：SPEC-01 状态标记下发——详情接口的下属 bugs 数组按每个 Bug 自己的运行账本装配 testState。
 * 输入：【账本】需求 R（已上报、无运行）嵌套下属 Bug B1（已上报、有已合回完成运行）；【接口】GET /api/item/<R>。
 * 预期 1：bugs 数组里 B1 的 testState 为 tested；预期 2：B1 的既有字段（id/title/status）不受影响。
 * 单号：REQ-20261204-008。
 */
test('SPEC-01 SC-03 详情接口下属 bugs 逐项装配 testState', async function test_spec01_sc03_详情接口下属_bugs_逐项装配_testState(t) {
  // 输入：需求 R 与嵌套 Bug B1，B1 有已合回完成运行
  const bug = {
    id: 'BUG-20261204-801', type: 'bug', title: '下属 Bug：空输入未提示', status: 'in-progress', parent: f_A.id,
    owner: null, createdAt: '2026-12-04T02:05:00.000Z', updatedAt: '2026-12-04T02:05:00.000Z',
    agentCompletedAt: '2026-12-04T02:05:00.000Z', lastReport: null, history: [],
  };
  const f = await i_openBoard(t, i_boardData({
    git: false,
    items: [f_A],
    seed(fs) {
      f_seedNestedBug(fs, f_A.id, bug);
      f_seedRun(fs, f_run({ runId: 'run-20261204-020500-b001', itemId: bug.id, itemTitle: bug.title, phase: 'done', at: bug.agentCompletedAt, mergeStatus: 'committed' }));
    },
  }));
  const detail = await f_apiJson(f, `/api/item/${f_A.id}`);
  // 预期 1：下属 bugs 逐项带 testState
  assert.equal(detail.bugs?.[0]?.testState, 'tested', `详情接口下属 Bug ${bug.id} 的 testState 应为 tested（当前实现不下发该字段）`);
  // 预期 2：既有字段不受影响
  assert.equal(detail.bugs?.[0]?.id, bug.id, '下属 Bug 的 id 字段应保持原值');
  assert.equal(detail.bugs?.[0]?.status, 'in-progress', '下属 Bug 的 status 字段应保持原值');
});

/**
 * 场景：SPEC-02 看板卡片徽标——待测试档卡片按 testState 显示「测试中 / 已测试」徽标，无 testState 不显示徽标。
 * 输入：【页面】A（无运行）、B（在途）、C（已合回）三条待测试条目；切到「待测试」档看卡片。
 * 预期 1：A 卡片没有任何状态徽标（待测试由档位名表达）；预期 2：B 卡片显示「测试中」徽标（信息蓝，悬停有说明）；
 * 预期 3：C 卡片显示「已测试」徽标（悬停说明等待人工确认）。
 * 单号：REQ-20261204-008。
 */
test('SPEC-02 SC-04 待测试档卡片按状态显示徽标', async function test_spec02_sc04_待测试档卡片按状态显示徽标(t) {
  // 输入：三条不同状态的待测试条目，切到待测试档
  const f = await f_openConfirming(t, {
    items: [f_A, f_B, f_C],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-020100-a001', itemId: f_B.id, itemTitle: f_B.title, phase: 'reserved', at: f_B.agentCompletedAt }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-020200-c001', itemId: f_C.id, itemTitle: f_C.title, phase: 'done', at: f_C.agentCompletedAt, mergeStatus: 'committed' }));
    },
  });
  const rowA = f.page.locator(`#reqList .req-row[data-id="${f_A.id}"]`);
  const rowB = f.page.locator(`#reqList .req-row[data-id="${f_B.id}"]`);
  const rowC = f.page.locator(`#reqList .req-row[data-id="${f_C.id}"]`);
  // 预期 1：无 testState 的卡片不显示徽标
  assert.equal(await rowA.locator('.flag').count(), 0, `${f_A.id} 无运行记录时卡片不应有状态徽标`);
  // 预期 2：testing → 「测试中」徽标（信息蓝胶囊，悬停说明）
  const badgeB = rowB.locator('.flag');
  await f_expectText(badgeB, '测试中', `${f_B.id} 卡片应显示测试中徽标（当前实现没有徽标）`);
  await f_expectClass(badgeB, /info-flag/, '测试中徽标应为信息蓝胶囊（info-flag）');
  assert.equal(await badgeB.getAttribute('title'), 'AI 测试进行中：AI 测试子代理正在对照规格补用例', '测试中徽标应有进行中说明');
  // 预期 3：tested → 「已测试」徽标（悬停说明等待人工确认）
  const badgeC = rowC.locator('.flag');
  await f_expectText(badgeC, '已测试', `${f_C.id} 卡片应显示已测试徽标（当前实现没有徽标）`);
  assert.equal(await badgeC.getAttribute('title'), 'AI 测试已完成：等待人工测试并确认完成', '已测试徽标应有等待人工确认的说明');
});

/**
 * 场景：SPEC-03 详情徽标三态——抽屉头部标记与下属 Bug 行标记按 testState 显示三种文案。
 * 输入：【页面】在途条目 B 与已合回条目 C（C 嵌套两个 Bug：B1 在途、B2 已合回）；依次打开详情抽屉。
 * 预期 1：B 的头部标记为「测试中」；预期 2：C 的头部标记为「已测试」；预期 3：C 的下属 Bug 行分别显示
 * 「测试中」「已测试」，逐 Bug 独立判断。
 * 单号：REQ-20261204-008。
 */
test('SPEC-03 SC-05 详情头部与下属 Bug 行徽标三态', async function test_spec03_sc05_详情头部与下属_Bug_行徽标三态(t) {
  // 输入：需求 C（已合回，嵌套两个不同状态的 Bug）与在途条目 B
  const bug1 = {
    id: 'BUG-20261204-802', type: 'bug', title: '下属 Bug：重复提交', status: 'in-progress', parent: f_C.id,
    owner: null, createdAt: '2026-12-04T02:06:00.000Z', updatedAt: '2026-12-04T02:06:00.000Z',
    agentCompletedAt: '2026-12-04T02:06:00.000Z', lastReport: null, history: [],
  };
  const bug2 = {
    id: 'BUG-20261204-803', type: 'bug', title: '下属 Bug：导出文件名错误', status: 'in-progress', parent: f_C.id,
    owner: null, createdAt: '2026-12-04T02:07:00.000Z', updatedAt: '2026-12-04T02:07:00.000Z',
    agentCompletedAt: '2026-12-04T02:07:00.000Z', lastReport: null, history: [],
  };
  const f = await f_openConfirming(t, {
    items: [f_B, f_C],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-020100-a001', itemId: f_B.id, itemTitle: f_B.title, phase: 'reserved', at: f_B.agentCompletedAt }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-020200-c001', itemId: f_C.id, itemTitle: f_C.title, phase: 'done', at: f_C.agentCompletedAt, mergeStatus: 'committed' }));
      f_seedNestedBug(fs, f_C.id, bug1);
      f_seedNestedBug(fs, f_C.id, bug2);
      f_seedRun(fs, f_run({ runId: 'run-20261204-020600-b002', itemId: bug1.id, itemTitle: bug1.title, phase: 'reserved', at: bug1.agentCompletedAt }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-020700-b003', itemId: bug2.id, itemTitle: bug2.title, phase: 'done', at: bug2.agentCompletedAt, mergeStatus: 'committed' }));
    },
  });
  // 输入：打开在途条目 B 的详情
  await i_openItem(f, f_B.id);
  // 预期 1：头部标记「测试中」
  await f_expectText(f.page.locator('#drawer .drawer-head .flag'), '测试中', `${f_B.id} 详情头部应显示测试中（当前实现恒为待测试）`);
  await f.page.locator('#drawerClose').click();
  // 输入：打开已合回条目 C 的详情
  await i_openItem(f, f_C.id);
  // 预期 2：头部标记「已测试」
  await f_expectText(f.page.locator('#drawer .drawer-head .flag'), '已测试', `${f_C.id} 详情头部应显示已测试（当前实现恒为待测试）`);
  // 预期 3：下属 Bug 行逐 Bug 独立显示
  const row1 = f.page.locator('#drawer .bug-list li').filter({ hasText: bug1.id });
  const row2 = f.page.locator('#drawer .bug-list li').filter({ hasText: bug2.id });
  assert.equal(await row1.count(), 1, `下属 Bug 列表应有一行 ${bug1.id}`);
  assert.equal(await row2.count(), 1, `下属 Bug 列表应有一行 ${bug2.id}`);
  await f_expectText(row1.locator('.flag'), '测试中', `下属 ${bug1.id} 行应显示测试中（当前实现恒为待测试）`);
  await f_expectText(row2.locator('.flag'), '已测试', `下属 ${bug2.id} 行应显示已测试（当前实现恒为待测试）`);
});

/**
 * 场景：SPEC-04 详情提示条三态——抽屉提示条按 testState 显示进行中 / 已完成 / 上报完成三种文案。
 * 输入：【页面】A（无运行）、B（在途）、C（已合回）三条待测试条目；依次打开详情抽屉看提示条。
 * 预期 1：A 维持现状「⚑ Agent 已上报完成，请人工测试。」；预期 2：B 显示进行中文案且为信息蓝 notice；
 * 预期 3：C 显示已完成文案（完成绿 notice）。
 * 单号：REQ-20261204-008。
 */
test('SPEC-04 SC-06 详情提示条按状态切换文案', async function test_spec04_sc06_详情提示条按状态切换文案(t) {
  // 输入：三条不同状态的待测试条目
  const f = await f_openConfirming(t, {
    items: [f_A, f_B, f_C],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-020100-a001', itemId: f_B.id, itemTitle: f_B.title, phase: 'reserved', at: f_B.agentCompletedAt }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-020200-c001', itemId: f_C.id, itemTitle: f_C.title, phase: 'done', at: f_C.agentCompletedAt, mergeStatus: 'committed' }));
    },
  });
  const noticeOf = () => f.page.locator('#drawer .drawer-body .notice').first();
  // 输入：打开 A 详情（无运行记录的基线）
  await i_openItem(f, f_A.id);
  assert.equal(await noticeOf().count(), 1, '已上报条目详情应有一条提示条');
  // 预期 1：基线文案不变
  await f_expectText(noticeOf(), '⚑ Agent 已上报完成，请人工测试。', '无运行记录时提示条应维持上报完成文案');
  await f.page.locator('#drawerClose').click();
  // 输入：打开 B 详情（在途）
  await i_openItem(f, f_B.id);
  // 预期 2：进行中文案（信息蓝 notice）
  await f_expectText(noticeOf(), '⚑ AI 测试进行中：AI 测试子代理正在对照规格补用例。', '在途条目提示条应切换为 AI 测试进行中（当前实现仍是上报完成文案）');
  await f_expectClass(noticeOf(), /notice info/, '进行中提示条应为信息蓝 notice（notice info）');
  await f.page.locator('#drawerClose').click();
  // 输入：打开 C 详情（已合回）
  await i_openItem(f, f_C.id);
  // 预期 3：已完成文案（完成绿 notice）
  await f_expectText(noticeOf(), '⚑ AI 测试已完成，请人工测试并确认完成。', '已合回条目提示条应切换为 AI 测试已完成（当前实现仍是上报完成文案）');
  await f_expectClass(noticeOf(), /notice ok/, '已完成提示条应为完成绿 notice（notice ok）');
});

/**
 * 场景：SPEC-04 界面语言切换为英文后，新增徽标与提示条文案按词典显示英文（关联 SPEC-02 / SPEC-03 的界面文案）。
 * 输入：【页面】B（在途）、C（已合回）两条待测试条目；点顶栏语言按钮切到英文；看待测试档卡片与 C 的详情提示条。
 * 预期 1：B 卡片徽标为 Testing、C 为 Tested；预期 2：C 详情提示条为英文已完成文案。
 * 单号：REQ-20261204-008。
 */
test('SPEC-04 SC-08 新增文案切换英文后有翻译', async function test_spec04_sc08_新增文案切换英文后有翻译(t) {
  // 输入：两条不同状态的待测试条目，界面切到英文
  const f = await f_openConfirming(t, {
    items: [f_B, f_C],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-020100-a001', itemId: f_B.id, itemTitle: f_B.title, phase: 'reserved', at: f_B.agentCompletedAt }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-020200-c001', itemId: f_C.id, itemTitle: f_C.title, phase: 'done', at: f_C.agentCompletedAt, mergeStatus: 'committed' }));
    },
  });
  await f.page.locator('#btnLang').click();
  assert.equal(await f.page.locator('#btnLang').count(), 1, '顶栏应有语言切换按钮');
  // 预期 1：徽标英文（词典词条：测试中 → Testing、已测试 → Tested）
  await f_expectText(f.page.locator(`#reqList .req-row[data-id="${f_B.id}"] .flag`), 'Testing', `${f_B.id} 英文界面徽标应为 Testing（词典尚无该词条）`);
  await f_expectText(f.page.locator(`#reqList .req-row[data-id="${f_C.id}"] .flag`), 'Tested', `${f_C.id} 英文界面徽标应为 Tested（词典尚无该词条）`);
  // 输入：打开 C 详情看提示条
  await i_openItem(f, f_C.id);
  // 预期 2：提示条英文文案
  await f_expectText(f.page.locator('#drawer .drawer-body .notice').first(), '⚑ AI testing finished: please test manually and confirm completion.', '英文界面已完成提示条应有对应翻译（词典尚无该词条）');
});
