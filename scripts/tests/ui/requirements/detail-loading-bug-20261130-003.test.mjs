// BUG-20261130-003 看板条目详情被同步 Git 查询拖住的黑盒用例：条目工作区记录带收口待复验信息时，
// 详情读取路径在主线程同步执行 Git（复验视图核对目标检出与当前提交）。本单验收（2026-12-02 作答）：
// 不设固定加载秒数，以「Git 查询保持进行中时，不依赖它的请求能在 Git 结束前返回」为准。
// 用例用 litenvi 命令钩子控制 Git：rev-parse 被闸门挡住保持进行中（同步钩子返回 Promise 会立即失败，
// 这正是同步实现的缺陷形态）或注入失败，经直调请求面打真实详情接口断言首屏可用性。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openReqBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

// 私有：条目的工作区记录文件（运行数据，看板目录 runtime 下，与 worktree 用例同口径）。
const f_recordFile = (id) => `${i_BOARD_ROOT}/runtime/workspaces/${id}.json`;

// 私有：播种一个「收口待复验」条目——工作区记录带 cleanup.verification，工作区目录有效；
// target 取看板目录当前分支，使复验视图按「目标即当前检出」路径核对。
async function f_openReverifyItem(t, overrides = {}) {
  const a = i_item(1, { status: 'in-progress', ...overrides });
  const plain = i_item(2);
  const f = await i_openReqBoard(t, i_boardData({ items: [a, plain], seed(fs) {
    fs.mkdirSync('/mock/wt-detail-load/.git', { recursive: true });
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/workspaces`, { recursive: true });
  } }));
  const branch = f.environment.git.i_run(['branch', '--show-current']).stdout.trim();
  assert.ok(branch, '前置：看板目录应处于具名分支（lite 基线仓库）');
  liteFs.writeFileSync(f_recordFile(a.id), JSON.stringify({
    itemId: a.id,
    path: '/mock/wt-detail-load',
    branch: `atb/${a.id}`,
    targetBranch: branch,
    baseCommit: 'base0000000000000000000000000000000000000',
    state: 'active',
    cleanup: { target: branch, mergedTip: 'merged000000000000000000000000000000000000', files: [], verification: { at: '2026-12-02T00:00:00.000Z' } },
  }));
  return { f, a, plain, branch };
}

// 私有：条目详情直调请求（与详情抽屉同一公开接口）。
const f_detail = (f, id) =>
  f.environment.http.request('GET', `/api/item/${id}?project=${encodeURIComponent(i_PROJECT_ROOT)}`);

/** 场景：EXPECT-01 详情首屏不等 Git——工作区收口待复验的条目，在一条 Git 查询保持进行中时打开详情。
 * 输入：【文件】工作区记录带 cleanup.verification 的条目与无记录条目各一；【Git】rev-parse 被闸门挡住保持进行中；
 * 【接口】发起 GET 详情请求。
 * 预期：详情照常成功返回并携带条目编号；同场景下无工作区记录条目的详情也照常返回（不被拖慢）。
 * 修复前详情读取内联同步 Git，闸门形态直接失败（红灯登记）。
 * 单号：BUG-20261130-003。 */
test('SC-DETAIL-LOAD-01 详情首屏在Git查询保持进行中时照常显示', async function test_SC_DETAIL_LOAD_01_详情首屏在Git查询保持进行中时照常显示(t) {
  const { f, a, plain } = await f_openReverifyItem(t);
  // 输入：一条 Git 查询保持进行中（rev-parse 闸门不结束；其余 Git 调用回落真实语义）
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  t.after(() => { release?.(); mgr.command('git').t_onRun(null); });
  mgr.command('git').t_onRun((call, runBuiltin) => {
    if (call.argv[1] === 'rev-parse') return gate.then(() => runBuiltin());
    return undefined;
  });
  // 预期 1：受影响条目详情照常成功返回且携带条目编号（Git 未结束时即返回）
  const res = await f_detail(f, a.id);
  assert.equal(res.status, 200, `Git 查询保持进行中时详情应照常成功返回（实际状态 ${res.status}：${JSON.stringify(res.json || res.text || '').slice(0, 200)}）`);
  assert.equal(res.json?.id, a.id, '详情应返回条目编号');
  // 预期 2：同场景下无工作区记录条目的详情照常返回，不被详情读取拖慢
  const plainRes = await f_detail(f, plain.id);
  assert.equal(plainRes.status, 200, '无工作区记录条目的详情应照常成功返回');
  assert.equal(plainRes.json?.id, plain.id, '无工作区记录条目详情应返回其编号');
  release();
});

/** 场景：EXPECT-03 异常分支——工作区复验的 Git 查询失败时详情首屏照常可用。
 * 输入：【文件】工作区记录带 cleanup.verification 的条目与无记录条目各一；【Git】rev-parse 注入失败；
 * 【接口】发起受影响条目与无记录条目的详情请求。
 * 预期：受影响条目详情照常成功返回并携带条目编号（失败只影响工作区复验信息区）；无记录条目详情照常返回。
 * 修复前复验视图的 Git 失败会让整个详情请求失败（红灯登记）。
 * 单号：BUG-20261130-003。 */
test('SC-DETAIL-LOAD-02 Git查询失败时详情首屏照常显示', async function test_SC_DETAIL_LOAD_02_Git查询失败时详情首屏照常显示(t) {
  const { f, a, plain } = await f_openReverifyItem(t);
  // 输入：复验视图的 Git 查询注入失败
  mgr.command('git').t_onRun((call) => {
    if (call.argv[1] === 'rev-parse') return { status: 1, stderr: '注入的 Git 查询失败' };
    return undefined;
  });
  t.after(() => mgr.command('git').t_onRun(null));
  // 预期 1：受影响条目详情照常成功返回并携带条目编号
  const res = await f_detail(f, a.id);
  assert.equal(res.status, 200, `Git 查询失败时详情应照常成功返回（实际状态 ${res.status}：${JSON.stringify(res.json || res.text || '').slice(0, 200)}）`);
  assert.equal(res.json?.id, a.id, '详情应返回条目编号');
  // 预期 2：无工作区记录条目的详情照常返回
  const plainRes = await f_detail(f, plain.id);
  assert.equal(plainRes.status, 200, '无工作区记录条目的详情应照常成功返回');
});
