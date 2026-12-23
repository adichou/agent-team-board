// BUG-20261126-007 界面演示内嵌路由的工作区数据源分支：demo-embed 端点 ?source=worktree
// 的守卫合同（对齐 REQ-20261125-005 文档路由口径）——工作区记录缺失 / 目录失效 409、
// 工作区内文件缺失 404「工作区中未找到」、工作区有演示 200 装载工作区版本且与看板目录
// 互不顶替。经 lite-board 真实服务回环验证（fixture.environment.http.request 打真挂载点
// server.mjs），工作区记录与目录播种在内存卷（真实形态：runtime/workspaces/<编号>.json +
// 工作区根 .git 指针 + 同相对路径条目目录），不直驱路由函数内部接口。
// 页面红灯三条（SC-WTDEMO-01/02/03）在 wt-ui-demo-tab-bug-20261126-007.test.mjs；本文件是
// 设计「未覆盖范围」约定由开发补齐的路由级守卫分支（页签隐藏时不发起预检，页面驱动不可区分）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_openBoard, i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_ITEM = 'REQ-20261126-007';
const f_URL = `/api/item/${f_ITEM}/demo-embed/ui-demo.html`;
// 工作区根（内存卷内任意路径）与其条目目录（同仓库根相对路径，i_worktreeItemDirOf 口径）
const f_WT_ROOT = '/mock/project-wt';
const f_WT_ITEM_DIR = path.join(f_WT_ROOT, 'agent-team-board', 'data', 'requirements', f_ITEM);

const f_BOARD_DEMO = '<!doctype html><html><body><h1>看板演示标题路由</h1></body></html>';
const f_WT_DEMO = '<!doctype html><html><body><h1>工作区演示标题路由</h1></body></html>';

// HTTP 请求面：默认 fetch 预检形态（Accept */*）；accept: null 表示不带 Accept 头。
// 路径已带查询串（如 ?source=worktree）时用 & 接公共 project 参数（对齐 i_apiUrl 口径）。
async function f_get(f, pathname, { accept = '*/*', headers } = {}) {
  const h = { ...(headers || {}) };
  if (accept !== null) h.accept = accept;
  const joiner = pathname.includes('?') ? '&' : '?';
  return f.environment.http.request('GET', `${pathname}${joiner}project=${encodeURIComponent(i_PROJECT_ROOT)}`, undefined, h);
}

// 条目夹具：条目目录 + 状态文件（对齐账本条目形态），看板目录演示可选
function f_seedItem(seed, { demo = true } = {}) {
  const dir = `${i_BOARD_ROOT}/data/requirements/${f_ITEM}`;
  seed.mkdirSync(dir);
  seed.writeFileSync(`${dir}/README.md`, `# ${f_ITEM} 条目\n`);
  seed.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${f_ITEM}.json`, JSON.stringify({
    id: f_ITEM, type: 'requirement', title: f_ITEM, status: 'planned',
    parent: null, owner: null, createdAt: '2026-11-26T08:00:00.000Z', updatedAt: '2026-11-26T08:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [], docs: {},
  }));
  if (demo) seed.writeFileSync(`${dir}/ui-demo.html`, f_BOARD_DEMO);
}

// 工作区夹具：runtime/workspaces/<编号>.json 记录 + 工作区根 .git 指针 + 工作区条目目录内容。
// 走 liteFs 直写（播种回调与用例中途变异同一体积卷，对齐既有路由测试的中途 liteFs 变异口径）。
// gitPathInvalid=true 时不写 .git 文件（真实 worktree 的 .git 是指针文件，存在性即判定依据）；
// wtDemo=false 时工作区条目目录只放 README（文件缺失分支）；dir=false 时整个条目目录缺位。
function f_seedWorktree({ gitPathInvalid = false, wtDemo = true, dir = true } = {}) {
  liteFs.mkdirSync(`${i_BOARD_ROOT}/runtime/workspaces`, { recursive: true });
  liteFs.writeFileSync(`${i_BOARD_ROOT}/runtime/workspaces/${f_ITEM}.json`, JSON.stringify({
    itemId: f_ITEM, path: f_WT_ROOT, branch: `atb/${f_ITEM}`, targetBranch: 'dev',
    baseCommit: '0123456789abcdef0123456789abcdef01234567', state: 'active',
    createdAt: '2026-11-26T09:00:00.000Z', updatedAt: '2026-11-26T09:00:00.000Z',
  }));
  liteFs.mkdirSync(f_WT_ROOT, { recursive: true });
  if (!gitPathInvalid) {
    liteFs.writeFileSync(path.join(f_WT_ROOT, '.git'), `gitdir: /mock/project/.git/worktrees/${f_ITEM}\n`);
    // BUG-20261203-004 收紧工作区有效性契约：指针文件必须指向主仓 .git/worktrees/<名字> 的
    // 登记目录且该目录存在（防「登记已删、指针仍在」的残留目录误判有效）。真实 worktree
    // 形态两者齐备，夹具补登记目录即对齐真实形态；gitPathInvalid 分支保持指针缺失的失效口径。
    liteFs.mkdirSync(`/mock/project/.git/worktrees/${f_ITEM}`, { recursive: true });
  }
  if (dir) {
    liteFs.mkdirSync(f_WT_ITEM_DIR, { recursive: true });
    liteFs.writeFileSync(path.join(f_WT_ITEM_DIR, 'README.md'), `# ${f_ITEM} 条目\n`);
    if (wtDemo) liteFs.writeFileSync(path.join(f_WT_ITEM_DIR, 'ui-demo.html'), f_WT_DEMO);
  }
}

// ---------- ?source=worktree 守卫分支 ----------
/** 场景：工作区记录缺失或目录失效 409（对齐 REQ-20261125-005 文档路由口径）——无记录与
 * 记录在但 .git 指针缺失（目录被合回删除 / 损坏）都拒绝，错误文案带工作区路径或「无工作区记录」；
 * 错误双形态（fetch 预检 JSON / iframe 导航人读页）状态码一致。
 * 输入：【接口】同一看板条目先后以「无工作区记录」「有记录但 .git 指针缺失」两种形态带
 * source=worktree 请求演示，另以 iframe 导航形态请求，对照不带 source 的请求。
 * 预期：两种形态都 409（文案对齐「工作区目录无效」口径，分别说明无记录 / 带工作区路径）；HTML
 * 形态同状态码的人读错误页；不带 source 仍按看板目录正常回包。
 * 单号：BUG-20261126-007。 */
test('SC-WTDEMO-04 工作区记录缺失或目录失效回409', async function test_SC_WTDEMO_04_工作区记录缺失或目录失效回409(t) {
  // 输入：同一看板条目，先后以「无工作区记录」「有记录但目录失效」两种形态带 source=worktree 请求
  const f = await i_openBoard(t, { seed: (seed) => f_seedItem(seed) });
  // 预期 1：无工作区记录 409，文案说明无记录
  const noRec = await f_get(f, `${f_URL}?source=worktree`);
  assert.equal(noRec.status, 409, `无工作区记录应 409：${noRec.status} ${noRec.json?.error || noRec.text}`);
  assert.match(String(noRec.json?.error), /工作区目录无效/, '无记录错误应对齐工作区目录无效口径');
  assert.match(String(noRec.json?.error), /无工作区记录/, '无记录错误应说明原因');
  // 预期 2：记录在但 .git 指针缺失（目录被合回删除）409，文案带工作区路径
  f_seedWorktree({ gitPathInvalid: true });
  const invalid = await f_get(f, `${f_URL}?source=worktree`);
  assert.equal(invalid.status, 409, '目录失效（.git 缺失）应 409');
  assert.match(String(invalid.json?.error), /工作区目录无效/, '目录失效错误应对齐工作区目录无效口径');
  assert.ok(String(invalid.json?.error).includes(f_WT_ROOT), '目录失效错误应带工作区路径');
  // 预期 3：错误双形态——iframe 导航形态（Accept text/html）同状态码，给人读错误页
  const asHtml = await f_get(f, `${f_URL}?source=worktree`, { accept: 'text/html,application/xhtml+xml' });
  assert.equal(asHtml.status, invalid.status, '两形态状态码应一致');
  assert.match(asHtml.text, /交互演示打开失败/, 'HTML 形态应为人读错误页');
  assert.match(asHtml.text, /工作区目录无效/, 'HTML 错误页应含原因');
  // 对照：不带 source 的看板目录请求不受影响（看板目录演示正常回包）
  const board = await f_get(f, f_URL);
  assert.equal(board.status, 200, '不带 source 仍按看板目录回包');
});

/** 场景：工作区目录有效但演示文件缺失 404「工作区中未找到」（不回落看板目录内容）——
 * 工作区条目目录缺 ui-demo.html 与整个条目目录缺位两种形态；同请求不带 source 仍取看板目录。
 * 输入：【数据】看板目录有演示文件、工作区缺同一文件的条目（工作区目录本身有效）；【接口】
 * 分别以「工作区缺演示文件」「工作区条目目录缺位」两种形态带 source=worktree 请求，再以不带
 * source 请求对照。
 * 预期：两种形态都 404「工作区中未找到」、不回落看板目录内容；不带 source 仍取看板目录回包。
 * 单号：BUG-20261126-007。 */
test('SC-WTDEMO-05 工作区文件缺失回404不顶替', async function test_SC_WTDEMO_05_工作区文件缺失回404不顶替(t) {
  // 输入：看板目录有演示、工作区有效但没有演示文件（先目录在只缺文件，再整个条目目录缺位）
  const f = await i_openBoard(t, { seed: (seed) => { f_seedItem(seed); f_seedWorktree({ wtDemo: false }); } });
  // 预期 1：工作区条目目录在、演示文件缺失 404「工作区中未找到」——不拿看板目录版本顶替
  const missing = await f_get(f, `${f_URL}?source=worktree`);
  assert.equal(missing.status, 404, `工作区文件缺失应 404：${missing.status} ${missing.json?.error || missing.text}`);
  assert.match(String(missing.json?.error), /工作区中未找到/, '文件缺失文案应对齐工作区口径');
  // 预期 2：工作区条目目录整个缺位同样 404「工作区中未找到」（目录缺位按文件缺失处理）
  liteFs.rmSync(f_WT_ITEM_DIR, { recursive: true, force: true });
  const noDir = await f_get(f, `${f_URL}?source=worktree`);
  assert.equal(noDir.status, 404, '工作区条目目录缺位应 404');
  assert.match(String(noDir.json?.error), /工作区中未找到/, '目录缺位文案应对齐工作区口径');
  // 对照：同一文件不带 source 时按看板目录取到演示（数据源互不串）
  const board = await f_get(f, f_URL);
  assert.equal(board.status, 200, '不带 source 仍按看板目录取演示');
  assert.ok(String(board.text).includes('看板演示标题路由'), '看板目录回包应为看板版本');
});

/** 场景：工作区有演示 200 装载工作区版本（路由可观测面）——两边都有且内容不同时，
 * source=worktree 取工作区版本、缺省取看板版本，互不顶替；安全头与注入与看板路径同口径。
 * 输入：【数据】看板目录与工作区各有一份内容不同的 ui-demo.html（真实 worktree 记录 + .git
 * 指针）；【接口】分别以带 source=worktree 与不带 source 请求同一演示。
 * 预期：带 source 装载工作区版本、缺省装载看板版本（互不混入）；工作区回包安全头同口径
 * （沙箱 CSP、nosniff、no-store）。
 * 单号：BUG-20261126-007。 */
test('SC-WTDEMO-06 工作区有演示装载工作区版本', async function test_SC_WTDEMO_06_工作区有演示装载工作区版本(t) {
  // 输入：看板目录与工作区各有一份内容不同的 ui-demo.html（真实 worktree 记录 + .git 指针）
  const f = await i_openBoard(t, { seed: (seed) => { f_seedItem(seed); f_seedWorktree(); } });
  // 预期 1：source=worktree 取工作区版本
  const wt = await f_get(f, `${f_URL}?source=worktree`);
  assert.equal(wt.status, 200, `工作区有演示应 200：${wt.status} ${wt.json?.error || wt.text}`);
  assert.ok(String(wt.text).includes('工作区演示标题路由'), '工作区数据源应装载工作区版本');
  assert.doesNotMatch(String(wt.text), /看板演示标题路由/, '工作区回包不得混入看板目录版本');
  // 预期 2：缺省（不带 source）取看板版本——同一文件两个数据源互不顶替
  const board = await f_get(f, f_URL);
  assert.equal(board.status, 200, '缺省数据源应按看板目录回包');
  assert.ok(String(board.text).includes('看板演示标题路由'), '缺省应装载看板版本');
  assert.doesNotMatch(String(board.text), /工作区演示标题路由/, '看板回包不得混入工作区版本');
  // 预期 3：安全头同口径（沙箱 CSP、nosniff、no-store）
  assert.match(String(wt.headers['content-security-policy']), /frame-ancestors 'self'/, '工作区回包应沿用同源内嵌 CSP');
  assert.equal(wt.headers['x-content-type-options'], 'nosniff', '工作区回包应带 nosniff');
  assert.equal(wt.headers['cache-control'], 'no-store', '工作区回包应禁缓存');
});
