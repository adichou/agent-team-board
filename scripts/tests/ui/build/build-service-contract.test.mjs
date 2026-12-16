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

/** 场景：版本创建契约——合法创建的编号/状态/目标分支/默认名称形态与校验拒绝矩阵逐项 400
 *（空条目、条目重复、commit 非法、名称超长、看板不存在条目）。候选口径修订见 REQ-20261210-003：
 * 合法创建为已合入条目；已完成、未合入条目列入拒绝矩阵。
 * 单号 REQ-20261210-003（候选口径修订）。 单号 REQ-20261031-004（来源 build-service-contract-req-20261031-004.test.mjs）。 */
test('SC-BUILD-STORE-01 创建契约与校验拒绝', async function test_SC_BUILD_STORE_01_创建契约与校验拒绝(t) {
  // 输入：播种待测试条目（001 已合入有归属提交、002 未合入无提交）与已完成条目（003），
  // 经创建契约接口提交合法形态与逐项非法矩阵
  const a = f_awaiting(1);
  const b = f_awaiting(2);
  const doneItem = i_item(3, { status: 'done' });
  const f = await i_openBoard(t, { ...i_boardData({ items: [a, b, doneItem] }) });
  const http = f.environment.http;
  const hash = f_itemCommit(f, a.id);
  const create = (body) => http.request('POST', `/api/build/version${f_P}`, body);
  // 预期 1：合法创建——编号形态 / draft / targetBranch main / 默认名称
  let r = await create({ items: [{ itemId: a.id, commit: hash }] });
  assert.equal(r.status, 201, `创建应成功：${r.text}`);
  assert.match(r.json.version.id, /^BLD-\d{8}-\d{3}$/, '编号形态 BLD-YYYYMMDD-NNN');
  assert.equal(r.json.version.status, 'draft', '创建契约与校验拒绝');
  assert.equal(r.json.version.targetBranch, 'main', '创建契约与校验拒绝');
  assert.match(r.json.version.name, /^版本 \d{8}-\d{4}$/, '默认名称「版本 YYYYMMDD-HHMM」');
  // 预期 2：校验拒绝矩阵逐项 400（含候选范围外：已完成条目、未合入条目）
  r = await create({ items: [] });
  assert.equal(r.status, 400, '空条目拒绝');
  r = await create({ items: [{ itemId: a.id, commit: hash }, { itemId: a.id, commit: hash }] });
  assert.equal(r.status, 400, '条目重复拒绝');
  r = await create({ items: [{ itemId: a.id, commit: 'zzz' }] });
  assert.equal(r.status, 400, 'commit 非法拒绝');
  r = await create({ name: '名'.repeat(81), items: [{ itemId: a.id, commit: hash }] });
  assert.equal(r.status, 400, '名称超长拒绝');
  r = await create({ items: [{ itemId: 'REQ-20990101-999', commit: hash }] });
  assert.equal(r.status, 400, '看板不存在的条目拒绝');
  r = await create({ items: [{ itemId: doneItem.id, commit: hash }] });
  assert.equal(r.status, 400, '已完成条目拒绝（候选范围外）');
  r = await create({ items: [{ itemId: b.id, commits: [hash] }] });
  assert.equal(r.status, 400, '未合入的待测试条目拒绝（候选范围外）');
});

/** 场景：版本条目增删与状态锁——追加成功、重复添加 400、移出保留其余条目 commit、
 * merging 态增删被拒、发布确认态增删 409 并说明正式发布。
 * 单号 REQ-20261031-004（来源 build-service-contract-req-20261031-004.test.mjs）。 */
test('SC-BUILD-STORE-02 条目增删与状态锁', async function test_SC_BUILD_STORE_02_条目增删与状态锁(t) {
  // 输入：播种三条已合入条目（REQ-20261210-003 候选口径，各有 dev 归属提交）
  const items = [f_awaiting(1), f_awaiting(2), f_awaiting(3)];
  const f = await i_openBoard(t, { ...i_boardData({ items }) });
  const http = f.environment.http;
  const hashes = items.map((it) => f_itemCommit(f, it.id));
  const api = (suffix, body) => http.request('POST', `/api/build/version${suffix}${f_P}`, body);
  // 输入：创建两元素版本并追加第三条目
  let r = await api('', { items: [{ itemId: items[0].id, commit: hashes[0] }, { itemId: items[1].id, commit: hashes[1] }] });
  assert.equal(r.status, 201, '条目增删与状态锁');
  const vid = r.json.version.id;
  r = await api('/items', { id: vid, action: 'add', items: [{ itemId: items[2].id, commit: hashes[2] }] });
  assert.equal(r.status, 200, '追加应成功');
  assert.equal(r.json.version.items.length, 3, '条目增删与状态锁');
  // 预期 1：重复添加 400；移出成功且其余条目 commit 不受影响
  r = await api('/items', { id: vid, action: 'add', items: [{ itemId: items[0].id, commit: hashes[0] }] });
  assert.equal(r.status, 400, '重复添加拒绝');
  r = await api('/items', { id: vid, action: 'remove', itemIds: [items[1].id] });
  assert.equal(r.status, 200, '移出应成功');
  assert.deepEqual(r.json.version.items.map((i) => i.itemId), [items[0].id, items[2].id], '条目增删与状态锁');
  assert.equal(r.json.version.items.find((i) => i.itemId === items[0].id).commit, hashes[0], '移出不破坏其余条目 commit');
  // 输入：种子 merging 态（合并执行中）
  f_patchVersionFile(f, vid, { status: 'merging', merge: { baseBranch: 'dev', startedAt: '2026-11-01T00:00:00.000Z' } });
  // 预期 2：merging 增删被拒
  r = await api('/items', { id: vid, action: 'add', items: [{ itemId: items[1].id, commit: hashes[1] }] });
  assert.ok(r.status === 400 || r.status === 409, `merging 追加应被拒：${r.status}`);
  r = await api('/items', { id: vid, action: 'remove', itemIds: [items[0].id] });
  assert.ok(r.status === 400 || r.status === 409, `merging 移出应被拒：${r.status}`);
  // 输入：种子发布确认态（正式发布）
  f_patchVersionFile(f, vid, { status: 'merged', release: { confirmedAt: '2026-11-01T01:00:00.000Z' } });
  // 预期 3：发布确认后增删 409 锁定并说明正式发布
  r = await api('/items', { id: vid, action: 'add', items: [{ itemId: items[1].id, commit: hashes[1] }] });
  assert.equal(r.status, 409, '发布确认后追加应 409');
  assert.match(r.json.error || r.text || '', /正式发布/, '条目增删与状态锁');
  r = await api('/items', { id: vid, action: 'remove', itemIds: [items[0].id] });
  assert.equal(r.status, 409, '发布确认后移出应 409');
});

/** 场景：版本信息编辑状态矩阵——draft 编辑落盘且 commit 关联保留、merging 拒绝编辑、
 * merged 仍可改信息。单号 REQ-20261031-004（来源 build-service-contract-req-20261031-004.test.mjs）。 */
test('SC-BUILD-STORE-03 信息编辑状态矩阵', async function test_SC_BUILD_STORE_03_信息编辑状态矩阵(t) {
  // 输入：已合入条目（REQ-20261210-003 候选口径，dev 上有归属提交）
  const a = f_awaiting(1);
  const f = await i_openBoard(t, { ...i_boardData({ items: [a] }) });
  const http = f.environment.http;
  const hash = f_itemCommit(f, a.id);
  const api = (suffix, body) => http.request('POST', `/api/build/version${suffix}${f_P}`, body);
  let r = await api('', { items: [{ itemId: a.id, commit: hash }] });
  const vid = r.json.version.id;
  // 预期 1：draft 编辑落盘、commit 关联保留
  r = await api('/save', { id: vid, name: 'v1.0', description: '首个版本' });
  assert.equal(r.status, 200, `编辑应成功：${r.text}`);
  assert.equal(r.json.version.name, 'v1.0', '信息编辑状态矩阵');
  assert.equal(r.json.version.items[0].commit, hash, '编辑不破坏 commit 关联');
  // 输入：种子 merging 态
  f_patchVersionFile(f, vid, { status: 'merging', merge: { baseBranch: 'dev' } });
  // 预期 2：merging 拒绝编辑
  r = await api('/save', { id: vid, name: 'x', description: '' });
  assert.ok(r.status === 400 || r.status === 409, `合并中编辑应被拒：${r.status}`);
  // 输入：种子 merged 态
  f_patchVersionFile(f, vid, { status: 'merged', merge: { baseBranch: 'dev', finishedAt: '2026-11-01T00:00:00.000Z' } });
  // 预期 3：merged 仍可改信息
  r = await api('/save', { id: vid, name: 'v1.0-最终', description: '已合并仍可改信息' });
  assert.equal(r.status, 200, 'merged 编辑应成功');
  assert.equal(r.json.version.name, 'v1.0-最终', '信息编辑状态矩阵');
});

/** 场景：非法合并流转与发布确认锁定——merging 重复合并被拒（不重复进入合并）、
 * 发布确认后合并 409 并说明正式发布。单号 REQ-20261031-004（来源 build-service-contract-req-20261031-004.test.mjs）。 */
test('SC-BUILD-STORE-04 非法合并流转与发布确认锁定', async function test_SC_BUILD_STORE_04_非法合并流转与发布确认锁定(t) {
  // 输入：两条已合入条目（REQ-20261210-003 候选口径，各有 dev 归属提交）
  const items = [f_awaiting(1), f_awaiting(2)];
  const f = await i_openBoard(t, { ...i_boardData({ items }) });
  const http = f.environment.http;
  const hashes = items.map((it) => f_itemCommit(f, it.id));
  const api = (suffix, body) => http.request('POST', `/api/build/version${suffix}${f_P}`, body);
  // 输入：种子 merging 态版本
  let r = await api('', { items: [{ itemId: items[0].id, commit: hashes[0] }] });
  assert.equal(r.status, 201, '非法合并流转与发布确认锁定');
  const mvid = r.json.version.id;
  f_patchVersionFile(f, mvid, { status: 'merging', merge: { baseBranch: 'dev' } });
  // 预期 1：merging 再次发起合并被拒（不重复进入合并）
  r = await api('/merge', { id: mvid });
  assert.ok(r.status === 400 || r.status === 409, `merging 重复合并应被拒：${r.status} ${r.text}`);
  // 输入：种子发布确认态版本
  r = await api('', { items: [{ itemId: items[1].id, commit: hashes[1] }] });
  const rvid = r.json.version.id;
  f_patchVersionFile(f, rvid, { status: 'merged', release: { confirmedAt: '2026-11-01T01:00:00.000Z' } });
  // 预期 2：发布确认后合并 409 并说明正式发布
  r = await api('/merge', { id: rvid });
  assert.equal(r.status, 409, '发布确认后合并应 409');
  assert.match(r.json.error || '', /正式发布/, '非法合并流转与发布确认锁定');
});

/** 场景：版本列表创建倒序与 merging 遗留惰性恢复——state 读取把遗留 merging 恢复为
 * failed（说明重启/中断）、恢复落盘且重复读取不重复处理。
 * 单号 REQ-20261031-004（来源 build-service-contract-req-20261031-004.test.mjs）。 */
test('SC-BUILD-STORE-05 列表倒序与 merging 惰性恢复', async function test_SC_BUILD_STORE_05_列表倒序与_merging_惰性恢复(t) {
  // 输入：两条已合入条目（REQ-20261210-003 候选口径，各有 dev 归属提交）
  const items = [f_awaiting(1), f_awaiting(2)];
  const f = await i_openBoard(t, { ...i_boardData({ items }) });
  const http = f.environment.http;
  const hashes = items.map((it) => f_itemCommit(f, it.id));
  const create = (body) => http.request('POST', `/api/build/version${f_P}`, body);
  const r1 = await create({ name: '第一版', items: [{ itemId: items[0].id, commit: hashes[0] }] });
  const r2 = await create({ name: '第二版', items: [{ itemId: items[1].id, commit: hashes[1] }] });
  const first = r1.json.version.id, second = r2.json.version.id;
  // 预期 1：state 列表创建倒序
  let st = await http.request('GET', `/api/build/state${f_P}`);
  assert.deepEqual(st.json.versions.map((v) => v.id), [second, first], '列表创建倒序');
  // 输入：种子 merging 遗留（模拟上一进程中断）
  f_patchVersionFile(f, second, { status: 'merging', merge: { baseBranch: 'dev' } });
  // 预期 2：state 读取惰性恢复——merging 标记 failed 并说明重启/中断
  st = await http.request('GET', `/api/build/state${f_P}`);
  const recovered = st.json.versions.find((v) => v.id === second);
  assert.equal(recovered.status, 'failed', '遗留 merging 应恢复为 failed');
  assert.match(recovered.merge.error || '', /重启|中断/, `恢复应说明重启/中断：${recovered.merge.error}`);
  // 预期 3：盘上落账且重复读取不重复处理
  const raw = JSON.parse(f.environment.fs.readTextFile(i_versionFile(second)));
  assert.equal(raw.status, 'failed', '恢复应落盘');
  st = await http.request('GET', `/api/build/state${f_P}`);
  assert.equal(st.json.versions.find((v) => v.id === second).status, 'failed', '重复读取保持 failed');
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

/** 场景：无关联提交的待测试条目视为未合入拒绝创建（REQ-20261210-003 候选口径修订），
 * 非法提交形态矩阵逐项 400（40 位提交号校验）、旧别名单提交兼容归一为 commits 数组，
 * 被拒创建不残留版本目录。
 * 单号 REQ-20261210-003（候选口径修订，原 REQ-20260929-001 前提失效）。 单号 REQ-20260929-001（来源 req-20260929-001.test.mjs）。 单号 REQ-20261031-004（来源 build-service-contract-req-20261031-004.test.mjs）。 */
test('SC-BUILD-STORE-07 无提交条目纳入与非法提交形态矩阵', async function test_SC_BUILD_STORE_07_无提交条目纳入与非法提交形态矩阵(t) {
  // 输入：待测试条目 001 有 dev 归属提交、002 无提交（未合入）、003 有 dev 归属提交（旧别名行）
  const a = f_awaiting(1);
  const unmerged = f_awaiting(2);
  const legacy = f_awaiting(3);
  const f = await i_openBoard(t, { ...i_boardData({ items: [a, unmerged, legacy] }) });
  const http = f.environment.http;
  const hash = f_itemCommit(f, a.id);
  const legacyHash = f_itemCommit(f, legacy.id);
  const versionsDir = `${i_PROJECT_ROOT}/agent-team-board/runtime/builds/versions`;
  const create = (body) => http.request('POST', `/api/build/version${f_P}`, body);
  // 预期 1：无关联提交的待测试条目视为未合入、创建拒绝（REQ-20261210-003 候选口径修订）
  let r = await create({ items: [{ itemId: unmerged.id }] });
  assert.equal(r.status, 400, `无关联提交的待测试条目应拒绝创建（未合入）：${r.text}`);
  // 预期 2：非法提交形态矩阵逐项 400（40 位提交号校验，不静默收下坏形态）
  for (const commits of [['bad'], [''], [null], 'bad']) {
    r = await create({ items: [{ itemId: a.id, commits }] });
    assert.equal(r.status, 400, `非法提交形态应拒绝：${JSON.stringify(commits)}`);
    assert.match(r.json?.error || r.text, /40 位/, '报错应指明 40 位提交号校验');
  }
  // 预期 3：旧别名单提交兼容（写入端归一为 commits 数组）
  r = await create({ items: [{ itemId: legacy.id, commit: legacyHash }] });
  assert.equal(r.status, 201, `旧别名单提交应兼容：${r.text}`);
  assert.deepEqual(r.json.version.items[0].commits, [legacyHash], '旧单提交兼容为 commits 数组');
  // 预期 4：被拒创建不残留版本目录（仅旧别名行创建落盘一份）
  const stored = f.environment.fs.exists(versionsDir) ? f.environment.fs.listDir(versionsDir).filter(name => /^BLD-/.test(name)) : [];
  assert.equal(stored.length, 1, '被拒创建不得残留版本目录');
});
