// REQ-20261215-003 「已合入」成为独立状态：看板分栏与启动迁移（浏览器黑盒，lite 链：真实页面 +
// 生产前后端；环境边界经 litenvi-node 内存卷 / socket 服务）。覆盖 README 规格：SPEC-09（三栏
// 改为 开发中 | 已合入 | 已完成）、SPEC-10（已上报未合入条目显示为开发中）、SPEC-11（已合入 /
// 未合入徽标取消）、SPEC-14（「待测试」退出界面）与 SPEC-06 的看板启动迁移面。抽屉操作与状态
// 接口面另见 merged-status-drawer-req-20261215-003.test.mjs。已合入现场按合回账本形状播种
//（runtime/commits/runs/<runId>/run.json，phase=committed，只写初始条件）；行为未实现时给出的
// 是断言红灯（ERR_ASSERTION），不是等待超时或元素定位超时——所有档位点击前先按存在性自适应，
// 不对新档位做无等待点击。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_readState } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem, i_row } from '../../lib/req-selectors.mjs';

const f_T0 = '2026-12-15T09:00:00.000Z';

// 私有：等待一条页面事实成立（最多 3 秒），返回是否成立。登记用例据此用 node:assert 断言，
// 行为尚未实现时得到的是断言红灯（ERR_ASSERTION）而不是等待超时；实现后事实立即成立，不受
// 等待上限影响。
async function f_eventually(check) {
  return expect.poll(check, { message: '等待页面事实成立（最多 3 秒，结果交回用例断言）', timeout: 3_000 }).toBe(true).then(() => true, () => false);
}

// 私有：播种一条「合回成功」留痕（形状与合回账本 run.json 一致：phase=committed + 归属条目 +
// 提交清单），模拟该条目曾真实合回 dev——只写初始条件，页面与接口的后续变化全部由生产代码产生。
function f_seedMergeLedger(fs, id, title) {
  const dir = `${i_BOARD_ROOT}/runtime/commits/runs/run-20261215-090000-aa`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify({
    version: 1,
    runId: 'run-20261215-090000-aa',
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

// 私有：打开「已合入条目所在」的档位列表——新分栏上线后点 merged 档；上线前旧分栏里这类条目
// 在 confirming（待测试）档，点它。两态都只点存在的档位，避免对缺失元素的无等待点击。
async function f_openMergedItemLane(f) {
  if (await f.page.locator('#filterBar [data-filter="merged"]').count() === 1) await i_lane(f, 'merged');
  else if (await f.page.locator('#filterBar [data-filter="confirming"]').count() === 1) await i_lane(f, 'confirming');
}

// 私有：读看板筛选条文本（档位 chips 与计数都在这一条里，是「栏名」的唯一观测面）。
async function f_filterBarText(f) {
  return String(await f.page.locator('#filterBar').innerText());
}

/**
 * 场景：SPEC-09 看板分栏改为「开发中 | 已合入 | 已完成」，无「待测试」档；已合入条目按新状态
 * 计入已合入档计数（SPEC-16 统计口径）。
 * 输入：【文件】一条已合入条目（状态已合入 + 合回账本）、一条已上报未合入条目、一条已完成条目；
 * 【界面】看板筛选条。
 * 预期：筛选条出现「已合入」档位键 merged 且计数为 1；不存在「待测试」档位；已合入条目计入
 * merged 档计数（开发中档不含它）。
 * 单号：REQ-20261215-003。
 */
test('SPEC-09-01 看板分栏出现已合入档并取消待测试档', async function testBoardReplacesTestingLaneWithMergedLane(t) {
  const merged = i_item(1, { title: '已合入示例', status: 'merged', agentCompletedAt: f_T0, owner: 'worker-a' });
  const reported = i_item(2, { title: '已上报未合入示例', status: 'in-progress', agentCompletedAt: f_T0, owner: 'worker-b' });
  const doneItem = i_item(3, { title: '已完成示例', status: 'done' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [merged, reported, doneItem],
    seed: (fs) => f_seedMergeLedger(fs, merged.id, merged.title),
  }));

  // 预期 1：筛选条出现 merged（已合入）档位，且已合入条目计入该档计数
  const mergedChip = f.page.locator('#filterBar [data-filter="merged"]');
  assert.equal(
    await f_eventually(async () => (await mergedChip.count()) === 1),
    true,
    '筛选条应出现已合入（merged）档位（REQ-20261215-003 SPEC-09）',
  );
  assert.equal(
    await f_eventually(async () => String(await mergedChip.textContent() ?? '').includes('已合入')),
    true,
    '已合入档位的文案应为「已合入」（REQ-20261215-003 SPEC-09）',
  );
  assert.equal(
    await f_eventually(async () => {
      const count = Number(/\s(\d+)$/.exec(String(await mergedChip.textContent() ?? '').trim())?.[1] ?? 0);
      return count === 1;
    }),
    true,
    '已合入条目应计入已合入档计数（REQ-20261215-003 SPEC-16）',
  );

  // 预期 2：筛选条不再有「待测试」档位（confirming 档取消）
  assert.equal(await f.page.locator('#filterBar [data-filter="confirming"]').count(), 0, '待测试（confirming）档位应取消（REQ-20261215-003 SPEC-09）');
  const barText = await f_filterBarText(f);
  assert.ok(!barText.includes('待测试'), `筛选条不应再出现「待测试」字样：${barText}`);
});

/**
 * 场景：SPEC-10 已上报但未合入的条目显示在「开发中」档，状态文字为「开发中」，计入开发中档
 * 计数，不出现在已合入档。
 * 输入：【文件】一条已上报未合入条目（开发中 + 上报标记，无合回账本）；【界面】开发中档与
 * 已合入档列表。
 * 预期：开发中档列表含该条目；已合入档列表不含它；详情状态文字为「开发中」。
 * 单号：REQ-20261215-003。
 */
test('SPEC-10-01 已上报未合入条目显示为开发中', async function testReportedUnmergedItemStaysInDevelopingLane(t) {
  const reported = i_item(2, { title: '已上报未合入示例', status: 'in-progress', agentCompletedAt: f_T0, owner: 'worker-b' });
  const f = await i_openReqBoard(t, i_boardData({ items: [reported] }));

  // 输入：切到开发中档（新旧分栏下该档位都存在）
  await i_lane(f, 'developing');
  // 预期 1：开发中档列表含该条目（行为未实现时这里断言红灯：它在待测试档）
  assert.equal(
    await f_eventually(async () => (await i_row(f, reported.id).count()) === 1),
    true,
    '已上报未合入条目应显示在开发中档（REQ-20261215-003 SPEC-10）',
  );

  // 预期 2：已合入档不含它（无合回事实不进已合入档；档位未上线时跳过该面）
  if (await f.page.locator('#filterBar [data-filter="merged"]').count() === 1) {
    await i_lane(f, 'merged');
    assert.equal(await i_row(f, reported.id).count(), 0, '未合入条目不得出现在已合入档（REQ-20261215-003 SPEC-10）');
    await i_lane(f, 'developing');
  }

  // 预期 3：详情状态文字为「开发中」，不带「待测试」说法
  await i_openItem(f, reported.id);
  assert.equal(
    await f_eventually(async () => String(await f.page.locator('#drawer .meta-grid .state').first().textContent() ?? '').trim() === '开发中'),
    true,
    '已上报未合入条目的详情状态应显示「开发中」（REQ-20261215-003 SPEC-10/SPEC-14）',
  );
});

/**
 * 场景：SPEC-06 + SPEC-11 服务启动迁移与徽标下线——存量「开发中 + 已上报 + 合回账本有已提交
 * 记录」的条目在服务启动时自动迁移为已合入；迁移后卡片与详情不再出现「已合入 / 未合入」徽标，
 * 详情状态文字为「已合入」。
 * 输入：【文件】一条存量形态条目（开发中 + 上报标记 + 合回账本 phase=committed）；【界面】
 * 该条目所在档的列表与详情抽屉。
 * 预期：列表与详情都没有 data-merge-state 徽标；详情状态文字为「已合入」；状态文件已迁为 merged
 * 且历史含「存量迁移：已合入」留痕。
 * 单号：REQ-20261215-003。
 */
test('SPEC-06-01 存量已合入条目启动迁移且徽标下线', async function testLegacyMergedItemMigratesAndBadgeRemoved(t) {
  const legacy = i_item(1, { title: '存量已合入示例', status: 'in-progress', agentCompletedAt: f_T0, owner: 'worker-a' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [legacy],
    seed: (fs) => f_seedMergeLedger(fs, legacy.id, legacy.title),
  }));

  // 输入：打开该条目所在档（新分栏为已合入档；上线前旧分栏为待测试档）
  await f_openMergedItemLane(f);

  // 预期 1：列表卡片不再渲染已合入 / 未合入徽标（行为未实现时这里断言红灯：徽标仍在）
  assert.equal(await f.page.locator('#reqList [data-merge-state]').count(), 0, '列表卡片不应再有已合入 / 未合入徽标（REQ-20261215-003 SPEC-11）');

  // 预期 2：详情状态文字为「已合入」，且详情无徽标
  await i_openItem(f, legacy.id);
  assert.equal(
    await f_eventually(async () => String(await f.page.locator('#drawer .meta-grid .state').first().textContent() ?? '').trim() === '已合入'),
    true,
    '迁移后详情状态应显示「已合入」（REQ-20261215-003 SPEC-06）',
  );
  assert.equal(await f.page.locator('#drawer [data-merge-state]').count(), 0, '详情抽屉不应再有已合入 / 未合入徽标（REQ-20261215-003 SPEC-11）');

  // 预期 3：迁移落到了状态文件（独立观测：runtime 状态文件——行为未实现时这里断言红灯）
  const st = i_readState(f, legacy.id);
  assert.equal(st.status, 'merged', '存量条目应被迁移为已合入（REQ-20261215-003 SPEC-06）');
  const notes = (st.history || []).map((entry) => String(entry.note || ''));
  assert.ok(notes.some((note) => note.includes('存量迁移') && note.includes('已合入')), `历史应留痕存量迁移：${JSON.stringify(notes)}`);
});

/**
 * 场景：SPEC-14 「待测试」整体退出界面——筛选条、状态文字与卡片标注都不再出现「待测试」；
 * 已上报未合入条目按开发中展示且无「待测试」标注（已确认口径：不另加「已上报」专门标记）。
 * 输入：【文件】一条已上报未合入条目 + 一条已合入条目；【界面】筛选条、开发中档卡片与详情。
 * 预期：筛选条无「待测试」；卡片无「待测试」标注；详情状态区无「待测试」。
 * 单号：REQ-20261215-003。
 */
test('SPEC-14-01 待测试字样退出看板界面', async function testTestingWordLeavesBoardChrome(t) {
  const reported = i_item(2, { title: '已上报未合入示例', status: 'in-progress', agentCompletedAt: f_T0, owner: 'worker-b' });
  const merged = i_item(1, { title: '已合入示例', status: 'merged', agentCompletedAt: f_T0, owner: 'worker-a' });
  const f = await i_openReqBoard(t, i_boardData({
    items: [merged, reported],
    seed: (fs) => f_seedMergeLedger(fs, merged.id, merged.title),
  }));

  // 预期 1：筛选条无「待测试」（行为未实现时这里断言红灯：待测试档仍在）
  const barText = await f_filterBarText(f);
  assert.ok(!barText.includes('待测试'), `筛选条不应出现「待测试」：${barText}`);

  // 预期 2：开发中档的已上报条目卡片无「待测试」标注（上报只是信息，不再作为档位标记）
  await i_lane(f, 'developing');
  assert.equal(
    await f_eventually(async () => (await i_row(f, reported.id).count()) === 1),
    true,
    '已上报未合入条目应在开发中档（REQ-20261215-003 SPEC-10 前置）',
  );
  const cardText = String(await i_row(f, reported.id).innerText());
  assert.ok(!cardText.includes('待测试'), `卡片不应再有「待测试」标注：${cardText.slice(0, 200)}`);

  // 预期 3：详情状态区无「待测试」
  await i_openItem(f, reported.id);
  const stateText = String(await f.page.locator('#drawer .meta-grid').first().innerText());
  assert.ok(!stateText.includes('待测试'), `详情状态区不应出现「待测试」：${stateText.slice(0, 300)}`);
});
