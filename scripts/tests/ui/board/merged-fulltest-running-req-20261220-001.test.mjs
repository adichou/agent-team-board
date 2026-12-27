// REQ-20261220-001 合回后全量测试运行中，已合入条目显示「全量测试中」（浏览器黑盒，lite 链：
// 真实页面 + 生产前后端；环境边界经 litenvi-node 内存卷 / socket 服务）。覆盖 README 规格：
// SPEC-01（运行中卡片标注）、SPEC-02（运行中详情状态行标注）、SPEC-03（非运行态不显示）、
// SPEC-04（标注只属已合入条目）、SPEC-05（失败用例重跑中保持显示）、SPEC-06（英文界面
// Full test running）。全量测试运行现场按合回后自动发起的真实留痕形状播种
//（runtime/dispatch/loop.json 的 fulltestRun，status=running / passed / failed / start-failed，
// 只写初始条件）；行为未实现时给出的是断言红灯（ERR_ASSERTION），不是等待超时或元素定位
// 超时——出现性检查先经 f_eventually（最多 3 秒）拿布尔结果，再交 node:assert 断言。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem, i_row } from '../../lib/req-selectors.mjs';

const f_T0 = '2026-12-20T09:00:00.000Z';
const f_T1 = '2026-12-20T09:21:00.000Z';
const f_COMMIT = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';

// 私有：等待一条页面事实成立（最多 3 秒），返回是否成立。登记用例据此用 node:assert 断言，
// 行为尚未实现时得到的是断言红灯（ERR_ASSERTION）而不是等待超时；实现后事实立即成立，不受
// 等待上限影响。
async function f_eventually(check) {
  return expect.poll(check, { message: '等待页面事实成立（最多 3 秒，结果交回用例断言）', timeout: 3_000 }).toBe(true).then(() => true, () => false);
}

// 私有：播种一条「合回成功」留痕（形状与合回账本 run.json 一致：phase=committed + 归属条目 +
// 提交清单），模拟该条目曾真实合回 dev——只写初始条件，页面与接口的后续变化全部由生产代码产生。
function f_seedMergeLedger(fs, id, title) {
  const dir = `${i_BOARD_ROOT}/runtime/commits/runs/run-20261220-090000-aa`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify({
    version: 1,
    runId: 'run-20261220-090000-aa',
    batchId: 'auto:worktree-merge',
    itemId: id,
    itemTitle: title,
    owner: 'auto-commit',
    phase: 'committed',
    createdAt: f_T0,
    finishedAt: f_T0,
    reason: null,
    summary: '独立工作区收口合回来源分支（REQ-20261125-005）',
    commits: [{ hash: f_COMMIT, subject: `feat: ${title} ${id}` }],
    autoForRun: null,
  }, null, 2) + '\n');
}

// 私有：播种 loop 账本（runtime/dispatch/loop.json，合回后自动发起全量测试的既有留痕形状：
// phase=fulltest + fulltestRun 记录）——只写初始条件；record 的形状与 f_runRoundFullTest 的
// 留痕一致（status=running / passed / failed / start-failed，重跑进度在 rerun 子字段）。
function f_seedLoopFulltest(fs, record) {
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`);
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/loop.json`, JSON.stringify({
    version: 1,
    aborted: false,
    startedAt: f_T0,
    phase: 'fulltest',
    fulltestRun: record,
  }, null, 2) + '\n');
}

// 私有：全量测试运行中留痕（f_runRoundFullTest 发起时的真实形状：status + 被测提交 + 开始时间）。
function f_runningRecord() {
  return { status: 'running', commit: f_COMMIT, startedAt: f_T0 };
}

// 私有：失败用例重跑进行中的运行中留痕（onProgress 先落账的进度形状：轮次 + 文件下标 / 总数）。
function f_rerunRunningRecord() {
  return { ...f_runningRecord(), rerun: { round: 1, fileIndex: 1, fileCount: 3 } };
}

// 私有：全量测试真实通过留痕（结束时间 + 日志路径随真实留痕带出）。
function f_passedRecord() {
  return { status: 'passed', commit: f_COMMIT, startedAt: f_T0, endedAt: f_T1, logPath: 'agent-team-board/runtime/dispatch/fulltest-20261220-090500-aa.log' };
}

// 私有：全量测试真实失败留痕（非 0 退出 + 失败原因摘要）。
function f_failedRecord() {
  return { status: 'failed', commit: f_COMMIT, startedAt: f_T0, endedAt: f_T1, logPath: 'agent-team-board/runtime/dispatch/fulltest-20261220-090500-bb.log', reason: 'npm test 退出码 1：2 个用例两轮重跑后仍失败' };
}

// 私有：全量测试启动失败留痕（未拉起测试进程，如实记原因）。
function f_startFailedRecord() {
  return { status: 'start-failed', startedAt: f_T0, endedAt: f_T1, reason: '依赖一致性预检未通过：litenvi-node 实装版本与锁文件声明不一致' };
}

/**
 * 场景：SPEC-01 + SPEC-03（卡片侧）——合回后全量测试运行中（fulltestRun.status=running）时，
 * 已合入条目卡片显示「全量测试中」标注；留痕转为 passed / failed 后标注消失，恢复现状展示。
 * 输入：【文件】一条已合入条目（状态 merged + 合回账本）；【文件】runtime/dispatch/loop.json
 * 分别按 running / passed / failed 三种 fulltestRun 留痕装配三次；【界面】已合入档列表。
 * 预期：running 留痕下卡片出现 data-fulltest-flag 标注（文案「全量测试中」，悬停提示说明含义
 * 与消失时机）；passed 与 failed 留痕下同一卡片不出现该标注。
 * 单号：REQ-20261220-001。
 */
test('SPEC-01-01 运行中已合入卡片显示全量测试中且结束后消失', async function testMergedCardShowsFullTestRunningBadgeWhileRunning(t) {
  const merged = i_item(1, { title: '已合入示例', status: 'merged', agentCompletedAt: f_T0, owner: 'worker-a' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [merged],
    seed: (fs) => {
      f_seedMergeLedger(fs, merged.id, merged.title);
      f_seedLoopFulltest(fs, f_runningRecord());
    },
  }));
  await i_lane(f, 'merged');
  // 预期 1（基线）：已合入条目照常出现在已合入档
  assert.equal(
    await f_eventually(async () => (await i_row(f, merged.id).count()) === 1),
    true,
    '已合入条目应出现在已合入档（REQ-20261215-003 既有口径，作本单基线）',
  );
  // 预期 2：运行中留痕下卡片显示「全量测试中」标注（行为未实现时此处断言红灯）
  assert.equal(
    await f_eventually(async () => (await i_row(f, merged.id).locator('[data-fulltest-flag]').count()) === 1),
    true,
    '运行中留痕下已合入卡片应显示全量测试中标注（REQ-20261220-001 SPEC-01）',
  );
  const badge = i_row(f, merged.id).locator('[data-fulltest-flag]');
  assert.equal(String(await badge.textContent() ?? '').trim(), '全量测试中', '标注文案应为「全量测试中」（REQ-20261220-001 SPEC-01）');
  assert.ok(String(await badge.getAttribute('title') ?? '').includes('全量测试'), '标注悬停提示应说明全量测试运行中含义（REQ-20261220-001 SPEC-01）');

  // 输入：换 passed 留痕重新装配
  const f2 = await i_openReqBoard(t, i_boardData({
    items: [merged],
    seed: (fs) => {
      f_seedMergeLedger(fs, merged.id, merged.title);
      f_seedLoopFulltest(fs, f_passedRecord());
    },
  }));
  await i_lane(f2, 'merged');
  assert.equal(
    await f_eventually(async () => (await i_row(f2, merged.id).count()) === 1),
    true,
    'passed 留痕下已合入条目应照常出现在已合入档（基线）',
  );
  // 预期 3：测试结束（passed）后卡片不显示标注
  assert.equal(await i_row(f2, merged.id).locator('[data-fulltest-flag]').count(), 0, '测试结束（passed）后卡片不应再显示全量测试中标注（REQ-20261220-001 SPEC-03）');

  // 输入：换 failed 留痕重新装配
  const f3 = await i_openReqBoard(t, i_boardData({
    items: [merged],
    seed: (fs) => {
      f_seedMergeLedger(fs, merged.id, merged.title);
      f_seedLoopFulltest(fs, f_failedRecord());
    },
  }));
  await i_lane(f3, 'merged');
  assert.equal(
    await f_eventually(async () => (await i_row(f3, merged.id).count()) === 1),
    true,
    'failed 留痕下已合入条目应照常出现在已合入档（基线）',
  );
  // 预期 4：测试结束（failed）后卡片不显示标注
  assert.equal(await i_row(f3, merged.id).locator('[data-fulltest-flag]').count(), 0, '测试结束（failed）后卡片不应再显示全量测试中标注（REQ-20261220-001 SPEC-03）');
});

/**
 * 场景：SPEC-02 + SPEC-03（详情侧）——运行中打开已合入条目详情，状态行「已合入」旁显示
 * 「全量测试中」；无本轮运行记录（不种 loop.json）与 start-failed 留痕时卡片与详情都不显示。
 * 输入：【文件】一条已合入条目 + 合回账本；loop.json 按 running / 缺失 / start-failed 三种情形
 * 装配三次；【界面】已合入档列表与详情抽屉基本信息。
 * 预期：running 下状态行旁出现 data-fulltest-flag 标注；缺失与 start-failed 下卡片与详情均无标注。
 * 单号：REQ-20261220-001。
 */
test('SPEC-02-01 运行中详情显示全量测试中且非运行态不显示', async function testMergedDrawerShowsFullTestRunningBadgeWhileRunning(t) {
  const merged = i_item(1, { title: '已合入示例', status: 'merged', agentCompletedAt: f_T0, owner: 'worker-a' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [merged],
    seed: (fs) => {
      f_seedMergeLedger(fs, merged.id, merged.title);
      f_seedLoopFulltest(fs, f_runningRecord());
    },
  }));
  await i_lane(f, 'merged');
  await i_openItem(f, merged.id);
  // 预期 1（基线）：详情状态行显示已合入
  assert.equal(
    await f_eventually(async () => String(await f.page.locator('#drawer .meta-grid .state').first().textContent() ?? '').trim() === '已合入'),
    true,
    '详情状态行应显示已合入（REQ-20261215-003 既有口径，作本单基线）',
  );
  // 预期 2：运行中详情状态行旁出现「全量测试中」标注（行为未实现时此处断言红灯）
  assert.equal(
    await f_eventually(async () => (await f.page.locator('#drawer [data-fulltest-flag]').count()) === 1),
    true,
    '运行中详情状态行应显示全量测试中标注（REQ-20261220-001 SPEC-02）',
  );

  // 输入：不种 loop.json 重新装配（无本轮运行记录）
  const f2 = await i_openReqBoard(t, i_boardData({
    items: [merged],
    seed: (fs) => f_seedMergeLedger(fs, merged.id, merged.title),
  }));
  await i_lane(f2, 'merged');
  assert.equal(
    await f_eventually(async () => (await i_row(f2, merged.id).count()) === 1),
    true,
    '无运行记录时已合入条目应照常出现在已合入档（基线）',
  );
  await i_openItem(f2, merged.id);
  // 预期 3：无本轮运行记录时详情与卡片都不显示标注
  assert.equal(await f2.page.locator('#drawer [data-fulltest-flag]').count(), 0, '无本轮运行记录时详情不应显示全量测试中标注（REQ-20261220-001 SPEC-03）');
  assert.equal(await f2.page.locator('#reqList [data-fulltest-flag]').count(), 0, '无本轮运行记录时卡片不应显示全量测试中标注（REQ-20261220-001 SPEC-03）');

  // 输入：换 start-failed 留痕重新装配
  const f3 = await i_openReqBoard(t, i_boardData({
    items: [merged],
    seed: (fs) => {
      f_seedMergeLedger(fs, merged.id, merged.title);
      f_seedLoopFulltest(fs, f_startFailedRecord());
    },
  }));
  await i_lane(f3, 'merged');
  assert.equal(
    await f_eventually(async () => (await i_row(f3, merged.id).count()) === 1),
    true,
    'start-failed 留痕下已合入条目应照常出现在已合入档（基线）',
  );
  await i_openItem(f3, merged.id);
  // 预期 4：启动失败（未拉起测试进程）不算运行中，详情与卡片都不显示标注
  assert.equal(await f3.page.locator('#drawer [data-fulltest-flag]').count(), 0, '启动失败留痕下详情不应显示全量测试中标注（REQ-20261220-001 SPEC-03）');
  assert.equal(await f3.page.locator('#reqList [data-fulltest-flag]').count(), 0, '启动失败留痕下卡片不应显示全量测试中标注（REQ-20261220-001 SPEC-03）');
});

/**
 * 场景：SPEC-04——看板混有待接受、开发中、已完成条目时，「全量测试中」标注只出现在已合入
 * 条目卡片上，其余档位条目一律不带。
 * 输入：【文件】待接受 / 开发中（已上报）/ 已完成 / 已合入（含合回账本）各一条，loop.json 按
 * running 留痕装配；【界面】四个档位的列表。
 * 预期：待接受、开发中、已完成档卡片均无 data-fulltest-flag 标注；已合入档卡片有标注。
 * 单号：REQ-20261220-001。
 */
test('SPEC-04-01 全量测试中标注只属于已合入条目', async function testFullTestRunningBadgeLimitedToMergedItems(t) {
  const merged = i_item(1, { title: '已合入示例', status: 'merged', agentCompletedAt: f_T0, owner: 'worker-a' });
  const reported = i_item(2, { title: '开发中示例', status: 'in-progress', agentCompletedAt: f_T0, owner: 'worker-b' });
  const doneItem = i_item(3, { title: '已完成示例', status: 'done' });
  const submittedItem = i_item(4, { title: '待接受示例', status: 'submitted' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [merged, reported, doneItem, submittedItem],
    seed: (fs) => {
      f_seedMergeLedger(fs, merged.id, merged.title);
      f_seedLoopFulltest(fs, f_runningRecord());
    },
  }));

  // 预期 1（基线 + 非目标档无标注）：待接受档条目照常显示且无标注
  await i_lane(f, 'submitted');
  assert.equal(
    await f_eventually(async () => (await i_row(f, submittedItem.id).count()) === 1),
    true,
    '待接受条目应出现在待接受档（基线）',
  );
  assert.equal(await f.page.locator('#reqList [data-fulltest-flag]').count(), 0, '待接受条目不应显示全量测试中标注（REQ-20261220-001 SPEC-04）');

  // 预期 2：开发中档条目无标注
  await i_lane(f, 'developing');
  assert.equal(
    await f_eventually(async () => (await i_row(f, reported.id).count()) === 1),
    true,
    '开发中条目应出现在开发中档（基线）',
  );
  assert.equal(await f.page.locator('#reqList [data-fulltest-flag]').count(), 0, '开发中条目不应显示全量测试中标注（REQ-20261220-001 SPEC-04）');

  // 预期 3：已完成档条目无标注
  await i_lane(f, 'done');
  assert.equal(
    await f_eventually(async () => (await i_row(f, doneItem.id).count()) === 1),
    true,
    '已完成条目应出现在已完成档（基线）',
  );
  assert.equal(await f.page.locator('#reqList [data-fulltest-flag]').count(), 0, '已完成条目不应显示全量测试中标注（REQ-20261220-001 SPEC-04）');

  // 预期 4：只有已合入档条目卡片显示标注（行为未实现时此处断言红灯）
  await i_lane(f, 'merged');
  assert.equal(
    await f_eventually(async () => (await i_row(f, merged.id).locator('[data-fulltest-flag]').count()) === 1),
    true,
    '只有已合入条目卡片应显示全量测试中标注（REQ-20261220-001 SPEC-04）',
  );
});

/**
 * 场景：SPEC-05——首轮全量测试失败、失败用例重跑进行中（留痕仍 running 且 rerun 子字段带
 * 轮次与文件进度）时，「全量测试中」标注保持显示，不在重跑窗口消失。
 * 输入：【文件】一条已合入条目 + 合回账本；loop.json 按 running + rerun 进度留痕装配；
 * 【界面】已合入档列表与详情抽屉。
 * 预期：卡片与详情的 data-fulltest-flag 标注都在（重跑进度数字不要求在标注上展示）。
 * 单号：REQ-20261220-001。
 */
test('SPEC-05-01 失败用例重跑进行中标注保持显示', async function testFullTestRunningBadgeStaysDuringRerun(t) {
  const merged = i_item(1, { title: '已合入示例', status: 'merged', agentCompletedAt: f_T0, owner: 'worker-a' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [merged],
    seed: (fs) => {
      f_seedMergeLedger(fs, merged.id, merged.title);
      f_seedLoopFulltest(fs, f_rerunRunningRecord());
    },
  }));
  await i_lane(f, 'merged');
  assert.equal(
    await f_eventually(async () => (await i_row(f, merged.id).count()) === 1),
    true,
    '已合入条目应出现在已合入档（基线）',
  );
  // 预期 1：重跑进行中卡片保持显示标注（行为未实现时此处断言红灯）
  assert.equal(
    await f_eventually(async () => (await i_row(f, merged.id).locator('[data-fulltest-flag]').count()) === 1),
    true,
    '失败用例重跑进行中卡片应保持显示全量测试中标注（REQ-20261220-001 SPEC-05）',
  );
  await i_openItem(f, merged.id);
  // 预期 2：重跑进行中详情同样保持显示标注
  assert.equal(
    await f_eventually(async () => (await f.page.locator('#drawer [data-fulltest-flag]').count()) === 1),
    true,
    '失败用例重跑进行中详情应保持显示全量测试中标注（REQ-20261220-001 SPEC-05）',
  );
});

/**
 * 场景：SPEC-06——语言切到 English 后，卡片与详情的「全量测试中」标注显示 Full test running
 *（词条经 scripts/web/i18n.js 静态词典中英同步）。
 * 输入：【文件】一条已合入条目 + 合回账本；loop.json 按 running 留痕装配；【界面】已合入档
 * 列表、详情抽屉与顶栏语言按钮。
 * 预期：中文下标注先出现（SPEC-01 前置）；点 #btnLang 切英文后卡片与详情标注文案均为
 * Full test running。
 * 单号：REQ-20261220-001。
 */
test('SPEC-06-01 英文界面标注显示 Full test running', async function testFullTestRunningBadgeTranslatesToEnglish(t) {
  const merged = i_item(1, { title: '已合入示例', status: 'merged', agentCompletedAt: f_T0, owner: 'worker-a' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [merged],
    seed: (fs) => {
      f_seedMergeLedger(fs, merged.id, merged.title);
      f_seedLoopFulltest(fs, f_runningRecord());
    },
  }));
  await i_lane(f, 'merged');
  // 预期 1（前置）：中文界面下标注先出现（行为未实现时此处断言红灯）
  assert.equal(
    await f_eventually(async () => (await f.page.locator('#reqList [data-fulltest-flag]').count()) === 1),
    true,
    '运行中已合入卡片应先显示中文「全量测试中」标注（REQ-20261220-001 SPEC-01 前置）',
  );
  // 输入：点顶栏语言按钮切到英文
  await f.page.locator('#btnLang').click();
  // 预期 2：卡片标注文案切为 Full test running
  assert.equal(
    await f_eventually(async () => String(await f.page.locator('#reqList [data-fulltest-flag]').first().textContent() ?? '').trim() === 'Full test running'),
    true,
    '英文界面卡片标注应显示 Full test running（REQ-20261220-001 SPEC-06）',
  );
  await i_openItem(f, merged.id);
  // 预期 3：详情标注文案同为 Full test running
  assert.equal(
    await f_eventually(async () => String(await f.page.locator('#drawer [data-fulltest-flag]').first().textContent() ?? '').trim() === 'Full test running'),
    true,
    '英文界面详情标注应显示 Full test running（REQ-20261220-001 SPEC-06）',
  );
});
