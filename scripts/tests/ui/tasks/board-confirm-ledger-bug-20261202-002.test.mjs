// BUG-20261202-002：看板列表接口对每个条目都重读整份确认账本，请求耗时随「条目数 × 账本大小」
// 增长。本文件从公开接口 GET /api/board 验证：一次请求内账本至多读一次；徽标内容不变；
// 账本读不到时整份列表照常返回。
// 观测手段：lite-fs 故障规则的 matches 谓词对卷内每次 readFileSync 都会被询问目标路径，
// 用它做「只计数、不拦截」的读取计数器（控制的是文件系统边界，不碰业务函数）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_openBoard, i_boardData, i_item, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_NOW = '2026-10-01T08:00:00.000Z';
const f_LEDGER = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
const f_IDS = ['REQ-20261001-001', 'REQ-20261001-002', 'REQ-20261001-003'];
const f_REASON = '等待方案确认';

// 播种：三个已接受条目，每个都在账本里有一条「待人工确认分析」记录
const f_seedWaitingConfirms = (fs) => {
  const items = {};
  for (const id of f_IDS) {
    items[id] = {
      state: 'waiting', round: 1, kind: 'analyze', blockType: 'analysis', itemId: id,
      title: `需求 ${id.slice(-3)}`, runId: `run-${id}`, owner: null, declaredAt: f_NOW,
      declaredBy: '分析代理', reason: f_REASON, questions: [], events: [{ at: f_NOW, kind: 'declared', by: '分析代理', note: f_REASON }],
    };
  }
  fs.writeFileSync(f_LEDGER, JSON.stringify({ version: 1, items, archived: {} }));
};

const f_openBoardWithConfirms = t => i_openBoard(t, i_boardData({
  items: f_IDS.map((id, index) => i_item(index + 1, { id, status: 'accepted' })),
  seed: f_seedWaitingConfirms,
}));

// 页面离开看板（停掉 2 秒轮询），保证随后读取账本的只有本用例发出的那一次请求
async function f_leaveBoardPage(f) {
  const origin = await f.page.evaluate(() => location.origin);
  await f.page.goto(`${origin}/api/health`);
}

// 期望徽标：与账本记录逐字段对应
const f_expectedConfirm = id => ({
  state: 'waiting', kind: 'analyze', blockType: 'analysis', reason: f_REASON, declaredAt: f_NOW, runId: `run-${id}`,
});

// 列表里带徽标的条目编号（按编号排序，便于比较）
const f_board = async (f) => {
  const res = await f.environment.http.request('GET', '/api/board');
  assert.equal(res.status, 200, `列表接口应返回 200（实际 ${res.status}：${JSON.stringify(res.json).slice(0, 300)}）`);
  return res.json;
};

/**
 * 场景：账本里 3 个条目都待人工确认时，一次 GET /api/board 请求内账本文件只被读取 1 次。
 * 输入：【文件】3 个已接受条目 + 账本 3 条 waiting 记录；【接口】页面离开看板后直接请求
 * GET /api/board 一次；【文件】lite-fs 读取计数器只统计 confirms.json 的 readFileSync。
 * 预期：响应里 3 个条目都带徽标且内容与账本一致（基线）；计数器恰为 1。
 * 单号：BUG-20261202-002（EXPECT-01、EXPECT-02）。
 */
test('SC-BUG-20261202-002-01 一次列表请求内账本只读一次且徽标齐全', async function testBoardReadsConfirmLedgerOncePerRequest(t) {
  const f = await f_openBoardWithConfirms(t);
  await f_leaveBoardPage(f);
  // 输入：挂上「只计数不拦截」的读取计数器
  let ledgerReads = 0;
  const removeCounter = liteFs.t_inject({ op: 'readFileSync', code: 'EACCES', matches: (target) => { if (target === f_LEDGER) ledgerReads += 1; return false; } });
  t.after(removeCounter);
  // 操作：直接请求一次列表接口
  const body = await f_board(f);
  // 预期 1：徽标内容与账本一致（修复不得改变）
  const byId = new Map(body.items.map(it => [it.id, it]));
  assert.deepEqual([...byId.keys()].sort(), [...f_IDS].sort(), `列表应恰含播种的 3 个条目（实际：${JSON.stringify([...byId.keys()])}）`);
  for (const id of f_IDS) {
    assert.deepEqual(byId.get(id).confirm, f_expectedConfirm(id), `条目 ${id} 的待确认徽标应与账本记录一致`);
  }
  // 预期 2：这一次请求里账本只读了一次（现状：每个条目读一次，共 3 次）
  assert.equal(ledgerReads, 1, `一次 /api/board 请求应只读取账本 1 次（实际 ${ledgerReads} 次；读取次数随条目数增长会让请求耗时成倍增加）`);
});

/**
 * 场景：账本第一次读取失败（模拟文件暂时读不到）时，列表接口照常返回，且不会出现「部分条目有
 * 徽标、部分没有」的不一致结果。
 * 输入：【文件】3 个已接受条目 + 账本 3 条 waiting 记录；【文件】lite-fs 故障：账本的第一次
 * readFileSync 报 EACCES，之后恢复正常；【接口】直接请求 GET /api/board 一次。
 * 预期：200；3 个条目都在、不带徽标（读不到账本按既有口径视为无记录）；条目自身字段完整；
 * 账本文件内容未被改动；移除故障后的下一次请求 3 个徽标全部恢复。
 * 单号：BUG-20261202-002（EXPECT-03、EXPECT-01）。
 */
test('SC-BUG-20261202-002-02 账本读取失败一次时列表照常返回且徽标一致', async function testBoardToleratesSingleLedgerReadFailure(t) {
  const f = await f_openBoardWithConfirms(t);
  await f_leaveBoardPage(f);
  const ledgerBefore = f.environment.fs.readTextFile(f_LEDGER);
  const itemBefore = (await f_board(f)).items.find(it => it.id === f_IDS[1]);
  // 输入：账本第一次读取失败，其后恢复
  let failedOnce = false;
  const removeFault = liteFs.t_inject({ op: 'readFileSync', code: 'EACCES', matches: (target) => {
    if (target !== f_LEDGER || failedOnce) return false;
    failedOnce = true;
    return true;
  } });
  t.after(removeFault);
  // 操作：直接请求一次列表接口
  const body = await f_board(f);
  removeFault();
  // 预期 1：读失败被消费（否则下面的「无徽标」结论不成立）
  assert.equal(failedOnce, true, '装配自检：账本的第一次读取应命中故障');
  // 预期 2：3 个条目都在、都不带徽标（现状：第 1 个条目读失败无徽标，后 2 个读到 → 徽标不一致）
  const withConfirm = body.items.filter(it => it.confirm !== undefined).map(it => it.id).sort();
  assert.deepEqual(withConfirm, [], `账本读不到时不应有部分条目带徽标（实际带徽标：${JSON.stringify(withConfirm)}）`);
  assert.deepEqual(body.items.map(it => it.id).sort(), [...f_IDS].sort(), '账本读不到时列表仍应包含全部条目');
  const itemAfter = body.items.find(it => it.id === f_IDS[1]);
  const { confirm: _omitBefore, ...restBefore } = itemBefore;
  const { confirm: _omitAfter, ...restAfter } = itemAfter;
  assert.deepEqual(restAfter, restBefore, '账本读不到时条目自身字段应与正常请求一致');
  // 预期 3：读失败不改动账本
  assert.equal(f.environment.fs.readTextFile(f_LEDGER), ledgerBefore, '列表接口只读，账本内容不得被改动');
  // 预期 4：故障移除后下一次请求徽标全部恢复
  const recovered = await f_board(f);
  for (const it of recovered.items) {
    assert.deepEqual(it.confirm, f_expectedConfirm(it.id), `故障移除后条目 ${it.id} 的徽标应恢复`);
  }
});
