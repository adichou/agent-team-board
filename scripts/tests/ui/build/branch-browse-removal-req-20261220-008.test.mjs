// REQ-20261220-008 分支浏览退役红灯用例：构建模块导航只剩「版本计划」、分支浏览专属服务
// 端点与 gitgraph 静态资源全部 404。浏览器黑盒用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链），经 fixture.environment.http.request 直调服务端面（build-service-contract
// 同口径）。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_P = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

/** 场景：构建模块导航只剩「版本计划」——「分支浏览」页签删除后进入构建模块不再出现
 * 分支浏览入口，且停留在版本计划页签时不发分支浏览请求。
 * 单号 REQ-20261220-008（SPEC-01）。 */
test('SC-REMOVAL-01 构建模块导航只剩版本计划', async function test_SC_REMOVAL_01_构建模块导航只剩版本计划(t) {
  // 输入：打开看板并进入构建模块
  const f = await i_openBoard(t);
  await f.page.locator('[data-view="build"]').click();
  // 基线：等待构建模块渲染完成（版本计划页签可见）
  await expect(f.page.locator('#buildView [data-bld-tab="versions"]'), '构建模块应保留版本计划页签').toBeVisible();
  // 预期 1：导航中没有「分支浏览」页签按钮
  assert.equal(await f.page.locator('#buildView [data-bld-tab="branches"]').count(), 0, '构建模块导航不应再有分支浏览页签');
  // 预期 2：版本计划页签处于 active（模块直接落在版本计划）
  assert.match(await f.page.locator('#buildView [data-bld-tab="versions"]').getAttribute('class'), /active/, '构建模块应直接落在版本计划页签');
  // 预期 3：停留版本计划期间不发分支浏览专属请求
  assert.equal(f.requests('GET', '/api/build/branches').length, 0, '不应再请求 /api/build/branches');
  assert.equal(f.requests('GET', '/api/build/branch-log').length, 0, '不应再请求 /api/build/branch-log');
});

/** 场景：分支浏览专属服务端点退役——branches / branch-log / sync / push 四个端点
 * 一律 404（branch-log 普通分页与 q 搜索模式同口径）。
 * 单号 REQ-20261220-008（SPEC-02）。 */
test('SC-REMOVAL-02 分支浏览专属端点全部 404', async function test_SC_REMOVAL_02_分支浏览专属端点全部_404(t) {
  // 输入：打开看板服务后依次直调四个已退役端点
  const f = await i_openBoard(t);
  const http = f.environment.http;
  // 预期 1：分支列表端点 404
  let r = await http.request('GET', `/api/build/branches${f_P}`);
  assert.equal(r.status, 404, 'GET /api/build/branches 应随退役返回 404');
  // 预期 2：提交日志端点普通分页与搜索模式均 404
  r = await http.request('GET', `/api/build/branch-log${f_P}&branch=dev`);
  assert.equal(r.status, 404, 'GET /api/build/branch-log 普通分页应随退役返回 404');
  r = await http.request('GET', `/api/build/branch-log${f_P}&branch=dev&q=x&mode=highlight`);
  assert.equal(r.status, 404, 'GET /api/build/branch-log 搜索模式应随退役返回 404');
  // 预期 3：同步与推送端点 404
  r = await http.request('POST', `/api/build/sync${f_P}`, {});
  assert.equal(r.status, 404, 'POST /api/build/sync 应随退役返回 404');
  r = await http.request('POST', `/api/build/push${f_P}`, { remote: 'origin', branch: 'dev' });
  assert.equal(r.status, 404, 'POST /api/build/push 应随退役返回 404');
});

/** 场景：gitgraph 静态资源退役——vendored 渲染库不再从服务端下发。
 * 单号 REQ-20261220-008（SPEC-03）。 */
test('SC-REMOVAL-03 gitgraph 静态资源不再下发', async function test_SC_REMOVAL_03_gitgraph_静态资源不再下发(t) {
  // 输入：打开看板服务后 GET 已删除的 gitgraph 静态资源
  const f = await i_openBoard(t);
  const r = await f.environment.http.request('GET', '/gitgraph.umd.min.js');
  // 预期：404 且响应体不再含 gitgraph 脚本内容
  assert.equal(r.status, 404, 'GET /gitgraph.umd.min.js 应随文件删除返回 404');
  assert.ok(!/GitGraph|gitgraph/.test(r.text || ''), '静态资源响应不应再含 gitgraph 内容');
});
