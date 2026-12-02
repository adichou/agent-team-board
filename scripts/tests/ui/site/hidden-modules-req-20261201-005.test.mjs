// 隐藏模块下线（REQ-20261201-005）接口黑盒用例：真实页面装配与生产前后端，环境边界使用
// litenvi-node（lite 链）。四个早已隐藏的模块（讨论/工单、文件、营销、发布、产品发布、增长）
// 的服务端接口删除后，请求应按未知接口返回 404；当前代码里这些只读接口仍返回 200，
// 用例在分析阶段登记为红灯，开发删除路由后跑绿。断言对象是真实 HTTP 状态码，
// 不触达任何会推送远端或写入数据的接口（全部用 GET 只读端点观测）。
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { i_PROJECT_ROOT, i_openReqBoard, i_boardData } from '../../lib/lite-board.mjs';

const f_PROJECT = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// 私有：直调请求面读取一个 GET 接口，返回状态码（lite 共享服务，真端口动态取得）。
async function f_getStatus(f, pathname) {
  const res = await f.environment.http.request('GET', `${pathname}${f_PROJECT}`);
  return res.status;
}

/** 场景：发布与产品发布模块接口删除后按未知接口 404。
 * 输入：【界面】真实看板服务；【接口】GET /api/release/state、/api/release/targets、/api/product-release/state。
 * 预期：三个只读接口全部 404；模块删除前它们返回 200（红灯登记）。
 * 单号：REQ-20261201-005。 */
test('SC-HIDDEN-API-01 发布模块接口删除返回404', async function test_SC_HIDDEN_API_01_发布模块接口删除返回404(t) {
  const f = await i_openReqBoard(t, i_boardData({ items: [] }));
  // 预期 1：发布模块只读接口不再存在
  assert.equal(await f_getStatus(f, '/api/release/state'), 404, '发布模块 /api/release/state 应返回 404');
  assert.equal(await f_getStatus(f, '/api/release/targets'), 404, '发布模块 /api/release/targets 应返回 404');
  // 预期 2：产品发布模块只读接口不再存在
  assert.equal(await f_getStatus(f, '/api/product-release/state'), 404, '产品发布模块 /api/product-release/state 应返回 404');
});

/** 场景：讨论与工单模块接口删除后按未知接口 404。
 * 输入：【界面】真实看板服务；【接口】GET /api/oncall/board、/api/oncall/tickets、/api/discussion/board。
 * 预期：三个只读接口全部 404；模块删除前它们返回 200（红灯登记）。
 * 单号：REQ-20261201-005。 */
test('SC-HIDDEN-API-02 讨论与工单接口删除返回404', async function test_SC_HIDDEN_API_02_讨论与工单接口删除返回404(t) {
  const f = await i_openReqBoard(t, i_boardData({ items: [] }));
  // 预期 1：工单（oncall）只读接口不再存在
  assert.equal(await f_getStatus(f, '/api/oncall/board'), 404, '工单 /api/oncall/board 应返回 404');
  assert.equal(await f_getStatus(f, '/api/oncall/tickets'), 404, '工单 /api/oncall/tickets 应返回 404');
  // 预期 2：讨论（discussion）只读接口不再存在
  assert.equal(await f_getStatus(f, '/api/discussion/board'), 404, '讨论 /api/discussion/board 应返回 404');
});

/** 场景：营销与增长数据模块接口删除后按未知接口 404。
 * 输入：【界面】真实看板服务；【接口】GET /api/marketing/state、/api/marketing/board、/api/marketing/growth。
 * 预期：三个只读接口全部 404；模块删除前它们返回 200（红灯登记）。
 * 单号：REQ-20261201-005。 */
test('SC-HIDDEN-API-03 营销与增长接口删除返回404', async function test_SC_HIDDEN_API_03_营销与增长接口删除返回404(t) {
  const f = await i_openReqBoard(t, i_boardData({ items: [] }));
  // 预期 1：营销只读接口不再存在
  assert.equal(await f_getStatus(f, '/api/marketing/state'), 404, '营销 /api/marketing/state 应返回 404');
  assert.equal(await f_getStatus(f, '/api/marketing/board'), 404, '营销 /api/marketing/board 应返回 404');
  // 预期 2：增长数据只读接口不再存在
  assert.equal(await f_getStatus(f, '/api/marketing/growth'), 404, '增长数据 /api/marketing/growth 应返回 404');
});
