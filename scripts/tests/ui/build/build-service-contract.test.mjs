// REQ-20261215-004 淘汰：SC-BUILD-STORE-01 ～ 05、07 依附的手选条目创建 / 条目增删 / 名称编辑 / 挑选合并
// 与无提交纳入契约随旧机制整体删除（该单 test-cases.md「用例影响」声明按删除事实淘汰），本文件
// 保留存活契约（分支日志 / 静态资源 / 版本删除）。
// 构建模块服务契约（发布页 /api/build* 服务级回归）浏览器黑盒用例：真实页面与生产前后端，
// 环境边界使用 litenvi-node（lite 链），经 fixture.environment.http.request 直调服务端面
//（testing-routes 同口径）。覆盖面：分支日志 ref 注入与分页归一、静态 build.js、创建校验
// 拒绝矩阵、条目增删与状态锁、信息编辑状态矩阵、合并流转与发布确认锁定、列表倒序与
// merging 惰性恢复、删除状态矩阵、无提交条目与非法提交形态矩阵。这些输入（非法参数注入、
// 参数归一矩阵、种子锁定态下的状态机拒绝）页面控件无法表达——页面只发合法输入，故直调
// 服务端面断言服务返回给页面的契约：状态码、JSON 字段、落盘账本。用例注释格式：用例上方
// 一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
// 单号：REQ-20261031-004；来源 scripts/tests/build-service-contract-req-20261031-004.test.mjs。
// 候选口径修订（REQ-20261210-003）：版本纳入范围改为「已合入」条目——STORE-01…07 的
// 种子条目相应改为已合入（dev 上有主题归属提交），已完成 / 未合入条目进入拒绝矩阵。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_versionFile } from '../../lib/lite-build-util.mjs';

const f_P = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// 就地改写版本文件状态字段（种子 merging / released 等锁定态）
function f_patchVersionFile(f, id, patch) {
  const file = i_versionFile(id);
  const v = JSON.parse(f.environment.fs.readTextFile(file));
  f.environment.fs.writeTextFile(file, JSON.stringify({ ...v, ...patch }));
}

// 待测试条目种子（开发中且已上报）；REQ-20261210-003 起候选口径要求其关联提交已合回 dev，
// 经 f_itemCommit 落主题归属提交
// REQ-20261215-003：候选口径为「已合入」独立状态——种子按 merged 播种
const f_awaiting = (number, overrides = {}) => i_item(number, { status: 'merged', agentCompletedAt: '2026-10-01T08:00:00.000Z', ...overrides });

// 经真实 git 执行面为条目落一个归属提交（主题含单号，当前分支 dev，即「已合入」）并返回 40 位提交号
function f_itemCommit(f, itemId) {
  f.environment.fs.writeTextFile(`${i_PROJECT_ROOT}/seed-${itemId}.txt`, `seed ${itemId}\n`);
  f.environment.git.i_run(['add', '--', `seed-${itemId}.txt`]);
  f.environment.git.i_run(['commit', '-m', `feat: ${itemId} 实现`]);
  return String(f.environment.git.i_run(['rev-parse', 'HEAD']).stdout || '').trim();
}

/** 场景：分支日志服务契约——默认分页字段与总数、非法 ref 注入拒绝（普通态与搜索态同口径）、
 * 不存在分支报错口径、limit/offset 归一矩阵。单号 REQ-20261031-004（来源 build-service-contract-req-20261031-004.test.mjs）。 */
test('SC-BUILD-API-01 分支日志 ref 注入与参数归一', async function test_SC_BUILD_API_01_分支日志_ref_注入与参数归一(t) {
  const f = await i_openBoard(t, { git: false, setup(env) {
    assert.equal(env.git.i_run(['init', '-b', 'dev']).status, 0, '日志分页夹具应从空 dev 仓库开始');
  } });
  const http = f.environment.http;
  // 输入：dev 分支落三个提交（新→旧：bulk 3 / bulk 2 / bulk 1）
  for (let i = 1; i <= 3; i++) {
    f.environment.fs.writeTextFile(`${i_PROJECT_ROOT}/f${i}.txt`, `feat ${i}\n`);
    f.environment.git.i_run(['add', '.']);
    f.environment.git.i_run(['commit', '-m', `bulk ${i}`]);
  }
  const getLog = (extra) => http.request('GET', `/api/build/branch-log${f_P}${extra}`);
  // 预期 1：基线——默认分页字段与总数
  let r = await getLog('&branch=dev');
  assert.equal(r.status, 200, '分支日志 ref 注入与参数归一');
  assert.equal(r.json.total, 3, 'dev 分支共三个提交');
  assert.equal(r.json.limit, 50, '缺省 limit=50');
  assert.equal(r.json.offset, 0, '缺省 offset=0');
  assert.equal(r.json.commits.length, 3, '分支日志 ref 注入与参数归一');
  // 预期 2：非法 ref 注入拒绝（普通态与搜索态同口径）
  r = await getLog(`&branch=${encodeURIComponent('--upload-pack=devil')}`);
  assert.equal(r.status, 400, '非法 ref 应 400 拒绝');
  r = await getLog(`&branch=${encodeURIComponent('--upload-pack=devil')}&q=bulk`);
  assert.equal(r.status, 400, '搜索态非法 ref 同样拒绝');
  // 预期 3：不存在分支报错口径
  r = await getLog('&branch=nope');
  assert.equal(r.status, 400, '不存在分支应 400');
  assert.match(r.json.error || '', /分支不存在/, '分支日志 ref 注入与参数归一');
  // 预期 4：limit / offset 归一矩阵
  r = await getLog('&branch=dev&limit=-5');
  assert.equal(r.json.limit, 1, '负数 limit 归一为 1');
  assert.equal(r.json.commits.length, 1, '归一后返回 1 条');
  r = await getLog('&branch=dev&limit=abc&offset=-3');
  assert.equal(r.json.limit, 50, '非数字 limit 走缺省 50');
  assert.equal(r.json.offset, 0, '负数 offset 归一为 0');
  r = await getLog('&branch=dev&limit=10000');
  assert.equal(r.json.limit, 500, '超大 limit 归一到上限 500');
  r = await getLog('&branch=dev&offset=1000');
  assert.equal(r.status, 200, '分支日志 ref 注入与参数归一');
  assert.deepEqual(r.json.commits, [], 'offset 超过 total 返回空页不报错');
  assert.equal(r.json.total, 3, '超界响应 total 仍正确');
});

/** 场景：静态 build.js 资源获取返回 200 且挂载 ATBBuild。单号 REQ-20261031-004（来源 build-service-contract-req-20261031-004.test.mjs）。 */
test('SC-BUILD-API-02 静态 build.js 资源获取', async function test_SC_BUILD_API_02_静态_build_js_资源获取(t) {
  // 输入：打开看板服务后 GET /build.js 静态资源
  const f = await i_openBoard(t);
  const http = f.environment.http;
  const r = await http.request('GET', '/build.js');
  // 预期：200 且挂载 ATBBuild
  assert.equal(r.status, 200, '静态 build.js 应可获取');
  assert.match(r.text || '', /ATBBuild/, 'build.js 应挂载 ATBBuild');
});











/** 场景：版本删除状态矩阵——draft 删除整目录移除、未知版本 400、merging 409 冲突目录
 * 保留、failed（重启恢复后）可删、merged 可删。
 * 单号 REQ-20261031-004（来源 build-service-contract-req-20261031-004.test.mjs）。 */
test('SC-BUILD-STORE-06 版本删除状态矩阵', async function test_SC_BUILD_STORE_06_版本删除状态矩阵(t) {
  // 输入：三条已合入条目（REQ-20261210-003 候选口径，各有 dev 归属提交）
  const items = [f_awaiting(1), f_awaiting(2), f_awaiting(3)];
  const f = await i_openBoard(t, { ...i_boardData({ items }) });
  const http = f.environment.http;
  const hashes = items.map((it) => f_itemCommit(f, it.id));
  const create = (body) => http.request('POST', `/api/build/version${f_P}`, body);
  const del = (id) => http.request('POST', `/api/build/version/delete${f_P}`, { id });
  // 输入：draft 版本
  const d1 = (await create({ name: '待删', items: [{ itemId: items[0].id, commit: hashes[0] }] })).json.version.id;
  // 预期 1：draft 删除——ok、目录整移、列表移除
  let r = await del(d1);
  assert.equal(r.status, 200, `draft 删除应成功：${r.text}`);
  assert.equal(r.json.ok, true, '版本删除状态矩阵');
  assert.equal(r.json.id, d1, '版本删除状态矩阵');
  assert.equal(f.environment.fs.exists(i_versionFile(d1)), false, '版本目录应整目录移除');
  const st = await http.request('GET', `/api/build/state${f_P}`);
  assert.ok(!st.json.versions.some((v) => v.id === d1), '列表不再返回被删版本');
  // 预期 2：未知版本 400 找不到版本计划
  r = await del('BLD-20990101-999');
  assert.equal(r.status, 400, '未知版本应 400');
  assert.match(r.json.error || '', /找不到版本计划/, '版本删除状态矩阵');
  // 输入：merging 版本
  const mvid = (await create({ name: '合并中', items: [{ itemId: items[1].id, commit: hashes[1] }] })).json.version.id;
  f_patchVersionFile(f, mvid, { status: 'merging', merge: { baseBranch: 'dev' } });
  // 预期 3：merging 删除 409 冲突且目录保留
  r = await del(mvid);
  assert.equal(r.status, 409, 'merging 删除应 409');
  assert.equal(r.json.conflict, true, '冲突标记');
  assert.match(r.json.error || '', /合并中/, '版本删除状态矩阵');
  assert.equal(f.environment.fs.exists(i_versionFile(mvid)), true, '拒绝时目录不动');
  // 输入：state 读取触发惰性恢复（merging → failed）
  await http.request('GET', `/api/build/state${f_P}`);
  // 预期 4：failed（重启恢复后）可删
  r = await del(mvid);
  assert.equal(r.status, 200, 'failed 可删');
  assert.equal(f.environment.fs.exists(i_versionFile(mvid)), false, '版本删除状态矩阵');
  // 输入：merged 版本
  const gvid = (await create({ name: '已合并', items: [{ itemId: items[2].id, commit: hashes[2] }] })).json.version.id;
  f_patchVersionFile(f, gvid, { status: 'merged', merge: { baseBranch: 'dev', finishedAt: '2026-11-01T00:00:00.000Z' } });
  // 预期 5：merged 可删（仅移除看板记录）
  r = await del(gvid);
  assert.equal(r.status, 200, 'merged 可删');
  assert.equal(f.environment.fs.exists(i_versionFile(gvid)), false, '版本删除状态矩阵');
});


