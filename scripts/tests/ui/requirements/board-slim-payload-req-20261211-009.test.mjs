// REQ-20261211-009 看板列表接口瘦身的黑盒用例（分析阶段红灯：功能未实现）。
// 真实入口：看板服务的公开接口 GET /api/board（页面主轮询同一接口）——SPEC-01 是接口载荷规格，
// 按分析规范允许纯接口验证；服务与页面经 lite 链真实装配（litenvi-node，lite-board 统一入口）。
// 红灯背景：登记时 /api/board 对每个条目原样下发 status.json 全文（scripts/lib/core-base.mjs
// i_listItems 直接 push 读到的状态对象），history 与 lastReport 随列表每 2 秒重复下载；
// 本单要求服务端在列表载荷中剥离这两个字段、其余字段原样保留，接口仍返回两个字段时断言失败。
// 观察口径：直调请求面拿完整响应 JSON（请求账本只有 path/method，不带响应体）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';

const f_BOARD_URL = `/api/board?project=${encodeURIComponent('/mock/project')}&sort=updated-desc`;

/**
 * 场景：列表接口不再下发条目的状态流转历史与最近一次测试报告，卡片字段原样保留（SPEC-01）。
 * 输入：一条已完成条目，播种两笔状态流转历史与一份最近报告；打开看板后直调 GET /api/board。
 * 预期：HTTP 200；该条目载荷不含 history / lastReport 字段；单号、类型、标题、状态、负责人、
 *       创建与更新时间、上报时间、Bug 计数等卡片字段与播种值逐项相同；列表恰好包含播种条目。
 * 单号：REQ-20261211-009（SPEC-01；现状红灯：history / lastReport 仍在列表载荷里下发）。
 */
test('testBoardListPayloadExcludesHistoryAndLastReport', async function testBoardListPayloadExcludesHistoryAndLastReport(t) {
  // 输入：一条已完成条目，带两笔流转历史与一份最近报告
  const item = i_item(1, {
    status: 'done',
    owner: 'qa-checker',
    agentCompletedAt: '2026-10-02T09:00:00.000Z',
    history: [
      { at: '2026-10-01T08:00:00.000Z', from: null, to: 'submitted', by: 'board' },
      { at: '2026-10-02T08:00:00.000Z', from: 'submitted', to: 'done', by: 'board' },
    ],
    lastReport: { at: '2026-10-02T09:00:00.000Z', coverage: null, framework: 'node:test', summary: '本单用例全绿', runId: null },
  });
  const f = await i_openBoard(t, i_boardData({ items: [item] }));

  // 真实入口：公开接口 GET /api/board（与页面主轮询同一接口）
  const r = await f.environment.http.request('GET', f_BOARD_URL);
  assert.equal(r.status, 200, `列表接口应正常返回：HTTP ${r.status}`);
  const payload = r.json;
  assert.equal(payload.initialized, true, '已初始化项目应返回 initialized: true');
  const it = (payload.items || []).find((x) => x.id === item.id);
  assert.ok(it, '列表应包含播种条目');

  // 预期 1：列表条目不再携带 history 与 lastReport（瘦身字段）
  assert.equal(Object.hasOwn(it, 'history'), false,
    `列表条目不应携带 history 字段（未实现：仍下发 ${JSON.stringify(it.history)?.slice(0, 80)}…）`);
  assert.equal(Object.hasOwn(it, 'lastReport'), false,
    `列表条目不应携带 lastReport 字段（未实现：仍下发 ${JSON.stringify(it.lastReport)?.slice(0, 80)}）`);

  // 预期 2：卡片用到的字段原样保留（字段名与含义不变，值与播种一致）
  assert.equal(it.type, item.type, 'type 字段应保留');
  assert.equal(it.title, item.title, 'title 字段应保留');
  assert.equal(it.status, item.status, 'status 字段应保留');
  assert.equal(it.owner, item.owner, 'owner 字段应保留');
  assert.equal(it.createdAt, item.createdAt, 'createdAt 字段应保留');
  assert.equal(it.updatedAt, item.updatedAt, 'updatedAt 字段应保留');
  assert.equal(it.agentCompletedAt, item.agentCompletedAt, 'agentCompletedAt 字段应保留');
  assert.equal(it.description, item.description, 'description 字段应保留');
  assert.equal(it.bugCount, 0, 'bugCount 应保留（服务端按子 Bug 计数）');
  assert.equal(it.openBugCount, 0, 'openBugCount 应保留');
});
