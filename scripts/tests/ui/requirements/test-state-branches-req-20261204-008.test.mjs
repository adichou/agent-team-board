// REQ-20261204-008 AI 测试状态「测试中 / 已测试」——AI 测试轮补的路径分支用例（只增用例，不改实现）。
// 装配沿用本单既有用例口径：非 Git 项目 + runtime/test/runs 运行账本种子 + 真实页面与生产前后端
//（lite 链，装配见 scripts/tests/lib/lite-board.mjs；CLI 分支另经 lite-child_process 执行真实 atb 入口）。
// 观测点：/api/board、/api/item、/api/test/current 载荷，页面可见控件，CLI 退出码与输出；不读产品源码、不替换业务函数。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { fileURLToPath } from 'node:url';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_ATB_CLI = fileURLToPath(new URL('../../../atb.mjs', import.meta.url));
const f_RUNS_DIR = `${i_BOARD_ROOT}/runtime/test/runs`;

// 私有：一条「待测试」条目（in-progress 且已上报）；serial 越小上报越早。
function f_reported(serial, overrides = {}) {
  const reportedAt = `2026-12-04T03:0${serial}:00.000Z`;
  return i_item(serial, {
    id: `REQ-20261204-${String(830 + serial).padStart(3, '0')}`, title: `分支用例条目 ${serial}`, status: 'in-progress',
    agentCompletedAt: reportedAt,
    lastReport: { at: reportedAt, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null },
    ...overrides,
  });
}

// 私有：一条 AI 测试运行账本记录（形态对齐领取与回执落账；reportedAt 即领取时的条目上报时间，overrides 逐字段覆盖）。
function f_run({ runId, itemId, at, phase = 'reserved', mergeStatus = null, reportedAt = at, type = 'requirement' }, overrides = {}) {
  const finished = phase !== 'reserved';
  return {
    version: 1, runId, itemId, type, itemTitle: `标题 ${itemId}`, owner: 'qa-seed', executor: 'subagent',
    phase, createdAt: at, startedAt: null, finishedAt: finished ? at : null, completedAt: finished ? at : null,
    reportedAt, reason: null, summary: finished ? '补了 2 条用例' : null, issues: [], existingCaseRefs: [],
    claim: null, worktree: null, targetBranch: null, cases: [], counts: { green: 2, red: 0 },
    merge: mergeStatus ? { status: mergeStatus, commits: [], reason: null, at, attempts: 1 } : null,
    mergeBackDeferred: null, transition: finished ? { status: 'stayed-in-test', at } : null, attempts: [],
    ...overrides,
  };
}

// 私有：运行记录落盘路径。
function f_runFile(runId) {
  return `${f_RUNS_DIR}/${runId}/run.json`;
}

// 私有：把运行记录写进任务账本（运行数据是输入边界，按既有面板用例口径作初始数据或受控变更播种）。
function f_seedRun(fs, run) {
  fs.mkdirSync(`${f_RUNS_DIR}/${run.runId}`, { recursive: true });
  fs.writeFileSync(f_runFile(run.runId), JSON.stringify(run));
}

// 私有：打开看板（默认非 Git 项目）。
async function f_open(t, provided = {}) {
  return i_openBoard(t, i_boardData({ git: false, ...provided }));
}

// 私有：打开看板并切到「待测试」档。
async function f_openConfirming(t, provided = {}) {
  const f = await f_open(t, provided);
  await i_lane(f, 'confirming');
  return f;
}

// 私有：读接口载荷（页面同源的公开接口）；status 期望值由调用方给定。
async function f_apiJson(f, pathname, expectedStatus = 200) {
  const response = await f.page.request.get(new URL(pathname, f.page.url()).href);
  assert.equal(response.status(), expectedStatus, `GET ${pathname} 应返回 ${expectedStatus}`);
  return response.json();
}

// 私有：/api/board 里按编号取条目。
async function f_boardItem(f, id) {
  const data = await f_apiJson(f, '/api/board');
  return data.items.find((it) => it.id === id);
}

// 私有：带自动等待的文案断言——playwright expect 失败的错误码是 ERR_TEST_FAILURE，转成 ERR_ASSERTION。
async function f_expectText(locator, text, message) {
  try {
    await expect(locator, message).toHaveText(text);
  } catch (error) {
    assert.fail(`${message}：${String(error?.message || error).split('\n').slice(0, 12).join(' | ')}`);
  }
}

// 私有：带自动等待的样式类断言（同 f_expectText 的错误码转换口径）。
async function f_expectClass(locator, pattern, message) {
  try {
    await expect(locator, message).toHaveClass(pattern);
  } catch (error) {
    assert.fail(`${message}：${String(error?.message || error).split('\n').slice(0, 12).join(' | ')}`);
  }
}

// 私有：带自动等待的「元素消失」断言（徽标随轮询清除）。
async function f_expectGone(locator, message) {
  try {
    await expect(locator, message).toHaveCount(0);
  } catch (error) {
    assert.fail(`${message}：${String(error?.message || error).split('\n').slice(0, 12).join(' | ')}`);
  }
}

// 私有：元素的前景色 / 背景色（计算样式，用于核对徽标与同色 notice 用的是同一组配色）。
async function f_colors(locator) {
  return locator.evaluate((el) => {
    const style = getComputedStyle(el);
    return { color: style.color, background: style.backgroundColor };
  });
}

// 私有：经 lite 虚拟子进程执行真实 atb 入口，返回退出码与合并后的输出。
async function f_atb(args) {
  const proc = liteChildProcess.spawn('node', [f_ATB_CLI, ...args], { cwd: i_PROJECT_ROOT });
  let output = '';
  proc.stdout.on('data', (chunk) => { output += String(chunk); });
  proc.stderr.on('data', (chunk) => { output += String(chunk); });
  const closed = await liteChildProcess.waitForClose(proc);
  return { ...closed, output };
}

// 私有：卡片在待测试档里的状态徽标（只取测试状态徽标，按文案过滤，避开提交标记等其他胶囊）。
function f_stateBadge(page, id) {
  return page.locator(`#reqList .req-row[data-id="${id}"] .flag`).filter({ hasText: /^(测试中|已测试)$/ });
}

// 私有：详情抽屉提示条。
function f_notice(page) {
  return page.locator('#drawer .drawer-body .notice').first();
}

// 私有：详情抽屉头部标记。
function f_headFlag(page) {
  return page.locator('#drawer .drawer-head .flag');
}

/**
 * 场景：SPEC-01——同一条目有多条运行记录时，只看最新一条（创建时间最新）；旧记录的结论不残留。
 * 输入：【账本】M：旧的已合回运行 + 新的在途运行；N：旧的在途运行 + 新的已释放运行；P：旧的已合回运行 + 新的失败运行。
 * 预期 1：M 为 testing；预期 2：N 不带 testState；预期 3：P 不带 testState。
 * 单号：REQ-20261204-008。
 */
test('SPEC-01 SC-09 多条运行记录时只看最新一条', async function test_spec01_sc09_多条运行记录时只看最新一条(t) {
  const m = f_reported(1);
  const n = f_reported(2);
  const p = f_reported(3);
  const f = await f_open(t, {
    items: [m, n, p],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-030101-m-old', itemId: m.id, at: `${m.agentCompletedAt}`, phase: 'done', mergeStatus: 'committed' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030102-m-new', itemId: m.id, at: '2026-12-04T04:01:00.000Z', reportedAt: `${m.agentCompletedAt}` }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030103-n-old', itemId: n.id, at: `${n.agentCompletedAt}` }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030104-n-new', itemId: n.id, at: '2026-12-04T04:02:00.000Z', reportedAt: `${n.agentCompletedAt}`, phase: 'interrupted' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030105-p-old', itemId: p.id, at: `${p.agentCompletedAt}`, phase: 'done', mergeStatus: 'committed' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030106-p-new', itemId: p.id, at: '2026-12-04T04:03:00.000Z', reportedAt: `${p.agentCompletedAt}`, phase: 'failed', reason: '测试进程异常退出' }));
    },
  });
  // 预期 1：旧的已合回被新的在途覆盖
  assert.equal((await f_boardItem(f, m.id))?.testState, 'testing', `${m.id} 最新一条在途时 testState 应为 testing`);
  // 预期 2：最新一条已释放 → 无标记
  assert.equal('testState' in (await f_boardItem(f, n.id)), false, `${n.id} 最新一条已释放时不应带 testState`);
  // 预期 3：最新一条失败 → 无标记
  assert.equal('testState' in (await f_boardItem(f, p.id)), false, `${p.id} 最新一条失败时不应带 testState`);
});

/**
 * 场景：SPEC-01 / 异常流程 4——人工重新上报（上报时间变化）后，旧运行记录不再构成标记。
 * 输入：【账本】R：已合回运行的上报时间早于条目当前上报时间；S：在途运行的上报时间与当前不一致；T0：已合回但运行没记上报时间。
 * 预期 1：R、S、T0 都不带 testState（回到待测试）。
 * 单号：REQ-20261204-008。
 */
test('SPEC-01 SC-10 重新上报后旧运行不再构成标记', async function test_spec01_sc10_重新上报后旧运行不再构成标记(t) {
  const r = f_reported(1);
  const s = f_reported(2);
  const t0 = f_reported(3);
  const f = await f_open(t, {
    items: [r, s, t0],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-030201-r-old', itemId: r.id, at: '2026-12-04T03:01:00.000Z', phase: 'done', mergeStatus: 'committed', reportedAt: '2026-12-04T02:01:00.000Z' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030202-s-old', itemId: s.id, at: '2026-12-04T03:02:00.000Z', reportedAt: '2026-12-04T02:02:00.000Z' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030203-t0-old', itemId: t0.id, at: '2026-12-04T03:03:00.000Z', phase: 'done', mergeStatus: 'committed', reportedAt: null }));
    },
  });
  const data = await f_apiJson(f, '/api/board');
  const byId = new Map(data.items.map((it) => [it.id, it]));
  assert.equal('testState' in byId.get(r.id), false, `${r.id} 重新上报后旧的已合回运行不应再标 tested`);
  assert.equal('testState' in byId.get(s.id), false, `${s.id} 重新上报后旧的在途运行不应再标 testing`);
  assert.equal('testState' in byId.get(t0.id), false, `${t0.id} 运行缺少上报时间记录时不应带 testState`);
});

/**
 * 场景：SPEC-01——条目不在待测试家族时不带 testState（状态不是开发中，或没有上报标记）。
 * 输入：【账本】G：已退回已计划但仍留有上报标记与已合回运行；H：开发中但未上报，却有在途运行；I：已完成，留有已合回运行。
 * 预期 1：G、H、I 都不带 testState。
 * 单号：REQ-20261204-008。
 */
test('SPEC-01 SC-11 不在待测试家族的条目不带标记', async function test_spec01_sc11_不在待测试家族的条目不带标记(t) {
  const g = f_reported(1, { status: 'planned' });
  const h = f_reported(2, { agentCompletedAt: null, lastReport: null });
  const i = f_reported(3, { status: 'done' });
  const f = await f_open(t, {
    items: [g, h, i],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-030301-g', itemId: g.id, at: '2026-12-04T03:01:00.000Z', phase: 'done', mergeStatus: 'committed' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030302-h', itemId: h.id, at: '2026-12-04T03:02:00.000Z' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030303-i', itemId: i.id, at: '2026-12-04T03:03:00.000Z', phase: 'done', mergeStatus: 'committed' }));
    },
  });
  const data = await f_apiJson(f, '/api/board');
  const byId = new Map(data.items.map((it) => [it.id, it]));
  assert.ok(byId.get(g.id), `${g.id} 应在看板列表里`);
  assert.equal('testState' in byId.get(g.id), false, `${g.id} 已不在开发中时不应带 testState`);
  assert.equal('testState' in byId.get(h.id), false, `${h.id} 没有上报标记时不应带 testState`);
  assert.equal('testState' in byId.get(i.id), false, `${i.id} 已完成时不应带 testState`);
});

/**
 * 场景：SPEC-01 / 异常流程 2、3——合回形态与收尾形态的完整判定：skipped 与 committed 同为已测试；deferred、缺 merge 仍为测试中；失败、已释放无标记。
 * 输入：【账本】五条待测试条目，最新运行分别是 failed、interrupted、done+skipped、done+deferred、done 且无 merge。
 * 预期 1：failed / interrupted 不带 testState；预期 2：skipped 为 tested；预期 3：deferred 与无 merge 为 testing。
 * 单号：REQ-20261204-008。
 */
test('SPEC-01 SC-12 失败释放与各合回形态的判定', async function test_spec01_sc12_失败释放与各合回形态的判定(t) {
  const failed = f_reported(1);
  const released = f_reported(2);
  const skipped = f_reported(3);
  const deferred = f_reported(4);
  const noMerge = f_reported(5);
  const f = await f_open(t, {
    items: [failed, released, skipped, deferred, noMerge],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-030401-failed', itemId: failed.id, at: '2026-12-04T03:01:00.000Z', phase: 'failed', reason: '无法完成' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030402-released', itemId: released.id, at: '2026-12-04T03:02:00.000Z', phase: 'interrupted' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030403-skipped', itemId: skipped.id, at: '2026-12-04T03:03:00.000Z', phase: 'done', mergeStatus: 'skipped' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030404-deferred', itemId: deferred.id, at: '2026-12-04T03:04:00.000Z', phase: 'done', mergeStatus: 'deferred' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030405-nomerge', itemId: noMerge.id, at: '2026-12-04T03:05:00.000Z', phase: 'done' }));
    },
  });
  const data = await f_apiJson(f, '/api/board');
  const byId = new Map(data.items.map((it) => [it.id, it]));
  assert.equal(byId.size, 5, '五条条目都应在看板列表里');
  // 预期 1：失败 / 已释放 → 无标记
  assert.equal('testState' in byId.get(failed.id), false, `${failed.id} 最新运行失败时不应带 testState`);
  assert.equal('testState' in byId.get(released.id), false, `${released.id} 最新运行已释放时不应带 testState`);
  // 预期 2：非 Git 项目的 skipped 形态与 committed 同为已测试
  assert.equal(byId.get(skipped.id)?.testState, 'tested', `${skipped.id} 合回 skipped 时 testState 应为 tested`);
  // 预期 3：合回延后、缺合回结果 → 仍是测试中
  assert.equal(byId.get(deferred.id)?.testState, 'testing', `${deferred.id} 合回延后时 testState 应为 testing`);
  assert.equal(byId.get(noMerge.id)?.testState, 'testing', `${noMerge.id} 已核验但没有合回结果时 testState 应为 testing`);
});

/**
 * 场景：SPEC-01 / 异常流程 5——运行账本里有一条记录损坏时按「无运行记录」降级：看板照常加载，其他条目的标记不受影响。
 * 输入：【账本】X 的 run.json 内容不是合法 JSON；Y 有正常的已合回运行；Z 无运行。
 * 预期 1：GET /api/board 返回 200；预期 2：X、Z 不带 testState，Y 为 tested；预期 3：GET /api/item/X 同样返回 200 且不带 testState。
 * 单号：REQ-20261204-008。
 */
test('SPEC-01 SC-13 运行记录损坏时按无记录降级', async function test_spec01_sc13_运行记录损坏时按无记录降级(t) {
  const x = f_reported(1);
  const y = f_reported(2);
  const z = f_reported(3);
  const f = await f_open(t, {
    items: [x, y, z],
    seed(fs) {
      fs.mkdirSync(`${f_RUNS_DIR}/run-20261204-030501-x-broken`, { recursive: true });
      fs.writeFileSync(`${f_RUNS_DIR}/run-20261204-030501-x-broken/run.json`, '{"runId":"run-20261204-030501-x-broken","itemId":');
      f_seedRun(fs, f_run({ runId: 'run-20261204-030502-y', itemId: y.id, at: '2026-12-04T03:02:00.000Z', phase: 'done', mergeStatus: 'committed' }));
    },
  });
  // 预期 1：账本损坏不阻断看板
  const data = await f_apiJson(f, '/api/board');
  const byId = new Map(data.items.map((it) => [it.id, it]));
  assert.equal(byId.size, 3, '三条条目都应在看板列表里');
  // 预期 2：损坏的那条按无记录处理，其他条目照常
  assert.equal('testState' in byId.get(x.id), false, `${x.id} 运行记录损坏时不应带 testState`);
  assert.equal('testState' in byId.get(z.id), false, `${z.id} 无运行记录时不应带 testState`);
  assert.equal(byId.get(y.id)?.testState, 'tested', `${y.id} 的标记不应被别的条目的损坏记录影响`);
  // 预期 3：详情接口同样降级
  const detail = await f_apiJson(f, `/api/item/${x.id}`);
  assert.equal(detail.id, x.id, '运行记录损坏的条目详情仍应可读');
  assert.equal('testState' in detail, false, `${x.id} 详情不应带 testState`);
});

/**
 * 场景：SPEC-01——独立登记的 Bug 条目（不是需求的下属）与需求同口径装配 testState。
 * 输入：【账本】独立 Bug K：开发中已上报，有在途运行（type=bug）；独立 Bug L：有已合回运行。
 * 预期 1：/api/board 里 K 为 testing、L 为 tested；预期 2：/api/item/L 为 tested。
 * 单号：REQ-20261204-008。
 */
test('SPEC-01 SC-14 独立 Bug 条目同口径装配 testState', async function test_spec01_sc14_独立_Bug_条目同口径装配_testState(t) {
  const k = f_reported(1, { type: 'bug', id: 'BUG-20261204-841' });
  const l = f_reported(2, { type: 'bug', id: 'BUG-20261204-842' });
  const f = await f_open(t, {
    items: [k, l],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-030601-k', itemId: k.id, at: '2026-12-04T03:01:00.000Z', type: 'bug' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030602-l', itemId: l.id, at: '2026-12-04T03:02:00.000Z', phase: 'done', mergeStatus: 'committed', type: 'bug' }));
    },
  });
  // 预期 1：列表接口
  assert.equal((await f_boardItem(f, k.id))?.testState, 'testing', `${k.id} 在途运行时 testState 应为 testing`);
  assert.equal((await f_boardItem(f, l.id))?.testState, 'tested', `${l.id} 已合回时 testState 应为 tested`);
  // 预期 2：详情接口
  const detail = await f_apiJson(f, `/api/item/${l.id}`);
  assert.equal(detail.testState, 'tested', `${l.id} 详情的 testState 应为 tested`);
});

/**
 * 场景：SPEC-02——徽标随 2 秒轮询自动更新，并沿用既有配色：「测试中」与信息蓝 notice 同色，「已测试」与完成绿 notice 同色。
 * 输入：【页面】Q 有在途运行，停在待测试档；随后把 Q 的运行记录依次改为已合回、已释放（不刷新页面）。
 * 预期 1：Q 先显示「测试中」，配色与进行中提示条一致；预期 2：改为已合回后变「已测试」，配色与已完成提示条一致；
 * 预期 3：改为已释放后徽标消失。
 * 单号：REQ-20261204-008。
 */
test('SPEC-02 SC-15 徽标随轮询更新且配色沿用既有胶囊', async function test_spec02_sc15_徽标随轮询更新且配色沿用既有胶囊(t) {
  const q = f_reported(1);
  const at = '2026-12-04T03:01:00.000Z';
  const f = await f_openConfirming(t, {
    items: [q],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-030701-q', itemId: q.id, at }));
    },
  });
  const badge = f_stateBadge(f.page, q.id);
  // 预期 1：测试中，且与进行中提示条同色
  await f_expectText(badge, '测试中', `${q.id} 在途时卡片应显示测试中徽标`);
  await f_expectClass(badge, /info-flag/, '测试中徽标应为信息蓝胶囊（info-flag）');
  await i_openItem(f, q.id);
  const infoColors = await f_colors(f_notice(f.page));
  assert.deepEqual(await f_colors(badge), infoColors, '测试中徽标的前景 / 背景色应与进行中提示条一致');
  await f.page.locator('#drawerClose').click();
  // 输入：不刷新页面，运行记录改为已合回
  f.environment.fs.writeTextFile(f_runFile('run-20261204-030701-q'), JSON.stringify(f_run({ runId: 'run-20261204-030701-q', itemId: q.id, at, phase: 'done', mergeStatus: 'committed' })));
  // 预期 2：已测试，且与已完成提示条同色
  await f_expectText(badge, '已测试', `${q.id} 合回完成后卡片应经轮询变为已测试徽标`);
  await i_openItem(f, q.id);
  const okColors = await f_colors(f_notice(f.page));
  assert.deepEqual(await f_colors(badge), okColors, '已测试徽标的前景 / 背景色应与已完成提示条一致');
  await f.page.locator('#drawerClose').click();
  // 输入：不刷新页面，运行记录改为已释放
  f.environment.fs.writeTextFile(f_runFile('run-20261204-030701-q'), JSON.stringify(f_run({ runId: 'run-20261204-030701-q', itemId: q.id, at, phase: 'interrupted' })));
  // 预期 3：徽标清除
  await f_expectGone(badge, `${q.id} 运行释放后卡片徽标应经轮询清除`);
});

/**
 * 场景：SPEC-03 / SPEC-04——详情抽屉开着时 AI 测试状态变化，头部标记与提示条随轮询更新，不需要关掉重开。
 * 输入：【页面】打开在途条目 Q 的详情抽屉；不刷新、不重开，把运行记录改为已合回。
 * 预期 1：抽屉里先是「测试中」与进行中提示条；预期 2：合回后同一抽屉变为「已测试」与已完成提示条。
 * 单号：REQ-20261204-008。
 */
test('SPEC-03 SC-16 抽屉打开期间状态变化自动更新', async function test_spec03_sc16_抽屉打开期间状态变化自动更新(t) {
  const q = f_reported(1);
  const at = '2026-12-04T03:01:00.000Z';
  const f = await f_openConfirming(t, {
    items: [q],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-030801-q', itemId: q.id, at }));
    },
  });
  await i_openItem(f, q.id);
  // 预期 1：进行中
  await f_expectText(f_headFlag(f.page), '测试中', `${q.id} 在途时抽屉头部应显示测试中`);
  assert.equal(await f_headFlag(f.page).innerText(), '测试中', `${q.id} 在途时抽屉头部标记文案应为测试中`);
  await f_expectText(f_notice(f.page), '⚑ AI 测试进行中：AI 测试子代理正在对照规格补用例。', `${q.id} 在途时抽屉提示条应为进行中文案`);
  // 输入：不刷新、不重开，运行记录改为已合回
  f.environment.fs.writeTextFile(f_runFile('run-20261204-030801-q'), JSON.stringify(f_run({ runId: 'run-20261204-030801-q', itemId: q.id, at, phase: 'done', mergeStatus: 'committed' })));
  // 预期 2：同一抽屉切到已完成
  await f_expectText(f_headFlag(f.page), '已测试', `${q.id} 合回后已打开的抽屉头部应更新为已测试`);
  await f_expectText(f_notice(f.page), '⚑ AI 测试已完成，请人工测试并确认完成。', `${q.id} 合回后已打开的抽屉提示条应更新为已完成文案`);
  await f_expectClass(f_notice(f.page), /notice ok/, '已完成提示条应为完成绿 notice（notice ok）');
  assert.equal(await f_headFlag(f.page).innerText(), '已测试', `${q.id} 合回后抽屉头部标记文案应为已测试`);
});

/**
 * 场景：SPEC-02 / SPEC-03 / SPEC-04——界面语言为英文时，新增的悬停说明、抽屉头部标记与进行中提示条都有英文。
 * 输入：【页面】B（在途）、C（已合回）两条待测试条目；点顶栏语言按钮切到英文。
 * 预期 1：两张卡片的悬停说明为英文；预期 2：B 抽屉头部为 Testing、提示条为英文进行中文案；预期 3：C 抽屉头部为 Tested。
 * 单号：REQ-20261204-008。
 */
test('SPEC-02 SC-17 英文界面的悬停说明与抽屉三态文案', async function test_spec02_sc17_英文界面的悬停说明与抽屉三态文案(t) {
  const b = f_reported(1);
  const c = f_reported(2);
  const f = await f_openConfirming(t, {
    items: [b, c],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-030901-b', itemId: b.id, at: '2026-12-04T03:01:00.000Z' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-030902-c', itemId: c.id, at: '2026-12-04T03:02:00.000Z', phase: 'done', mergeStatus: 'committed' }));
    },
  });
  await f.page.locator('#btnLang').click();
  // 英文界面徽标文案已翻译，不能再用中文正则筛选：直接按英文文案取卡片上的徽标
  const badgeB = f.page.locator(`#reqList .req-row[data-id="${b.id}"] .flag`).filter({ hasText: /^Testing$/ });
  const badgeC = f.page.locator(`#reqList .req-row[data-id="${c.id}"] .flag`).filter({ hasText: /^Tested$/ });
  await f_expectText(badgeB, 'Testing', `${b.id} 英文界面徽标应为 Testing`);
  await f_expectText(badgeC, 'Tested', `${c.id} 英文界面徽标应为 Tested`);
  // 预期 1：悬停说明英文
  assert.equal(await badgeB.getAttribute('title'), 'AI testing in progress: the AI testing subagent is adding test cases against the spec', '英文界面测试中徽标的悬停说明应为英文');
  assert.equal(await badgeC.getAttribute('title'), 'AI testing finished: waiting for manual testing and completion confirmation', '英文界面已测试徽标的悬停说明应为英文');
  // 预期 2：在途条目的抽屉
  await i_openItem(f, b.id);
  await f_expectText(f_headFlag(f.page), 'Testing', `${b.id} 英文界面抽屉头部应为 Testing`);
  await f_expectText(f_notice(f.page), '⚑ AI testing in progress: the AI testing subagent is adding test cases against the spec.', `${b.id} 英文界面进行中提示条应有翻译`);
  await f.page.locator('#drawerClose').click();
  // 预期 3：已测试条目的抽屉头部
  await i_openItem(f, c.id);
  await f_expectText(f_headFlag(f.page), 'Tested', `${c.id} 英文界面抽屉头部应为 Tested`);
});

/**
 * 场景：SPEC-05——已测试与合回待处理的条目，指定领取（CLI 与看板「按条目发起」）都带编号与原因拒绝，队列分区标注原因。
 * 输入：【账本】T 已合回完成、D 合回失败（合回待处理）、U 无运行；【CLI】atb test next <T>、atb test next <D>；【接口】/api/test/current、POST /api/test/create。
 * 预期 1：指定领取 T 失败，输出带 T 的编号与「本次上报已做过 AI 测试」；预期 2：指定领取 D 失败，输出带编号与合回待处理原因；
 * 预期 3：/api/test/current 的暂不可领清单里 T、D 各带对应原因，U 在可领队列；预期 4：按条目发起对 T 被拒绝，错误信息带编号与原因。
 * 单号：REQ-20261204-008。
 */
test('SPEC-05 SC-18 指定领取与按条目发起拒绝已测试条目', async function test_spec05_sc18_指定领取与按条目发起拒绝已测试条目(t) {
  const tested = f_reported(1);
  const pending = f_reported(2);
  const untested = f_reported(3);
  const f = await f_open(t, {
    items: [tested, pending, untested],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-031001-t', itemId: tested.id, at: '2026-12-04T03:01:00.000Z', phase: 'done', mergeStatus: 'committed' }));
      f_seedRun(fs, f_run({ runId: 'run-20261204-031002-d', itemId: pending.id, at: '2026-12-04T03:02:00.000Z', phase: 'done', mergeStatus: 'failed' }));
    },
  });
  // 预期 1：指定领取已测试条目被拒，带编号与原因
  const claimTested = await f_atb(['test', 'next', tested.id, '--by', 'qa-branch-18', '--json']);
  assert.notEqual(claimTested.code, 0, `指定领取已测试的 ${tested.id} 应失败：${claimTested.output}`);
  assert.ok(claimTested.output.includes(tested.id), `拒绝信息应带条目编号：${claimTested.output}`);
  assert.ok(claimTested.output.includes('本次上报已做过 AI 测试'), `拒绝信息应说明已做过 AI 测试：${claimTested.output}`);
  // 预期 2：指定领取合回待处理的条目被拒，带编号与合回原因
  const claimPending = await f_atb(['test', 'next', pending.id, '--by', 'qa-branch-18', '--json']);
  assert.notEqual(claimPending.code, 0, `指定领取合回待处理的 ${pending.id} 应失败：${claimPending.output}`);
  assert.ok(claimPending.output.includes(pending.id), `拒绝信息应带条目编号：${claimPending.output}`);
  assert.ok(claimPending.output.includes('合回待处理'), `拒绝信息应说明合回待处理：${claimPending.output}`);
  // 预期 3：队列分区与领取口径一致
  const current = await f_apiJson(f, '/api/test/current');
  const reasonOf = (id) => current.skipped.find((entry) => entry.id === id)?.reason;
  assert.equal(reasonOf(tested.id), '本次上报已做过 AI 测试', `暂不可领清单应标注 ${tested.id} 已做过 AI 测试`);
  assert.ok(String(reasonOf(pending.id)).includes('合回待处理'), `暂不可领清单应标注 ${pending.id} 合回待处理`);
  assert.deepEqual(current.queue.map((entry) => entry.id), [untested.id], `可领队列应只有未测的 ${untested.id}`);
  // 预期 4：看板「按条目发起」对已测试条目被拒
  const created = await f.page.request.post(new URL('/api/test/create', f.page.url()).href, { data: { itemId: tested.id } });
  const createdText = await created.text();
  assert.ok(created.status() >= 400, `按条目发起已测试的 ${tested.id} 应被拒绝：${createdText}`);
  assert.ok(createdText.includes(tested.id), `拒绝信息应带条目编号：${createdText}`);
  assert.ok(createdText.includes('本次上报已做过 AI 测试'), `拒绝信息应说明原因：${createdText}`);
});

/**
 * 场景：SPEC-05——人工重新上报（上报时间变化）后，旧的已测试记录不再拦队列：条目回到可领队列，看板徽标清除，领取后重新显示「测试中」。
 * 输入：【账本】T 有已合回运行，但运行的上报时间早于条目当前上报时间；U 无运行且上报更晚。
 * 操作：看待测试档卡片 → CLI atb test check --json → CLI atb test next --by qa-branch-19 领取。
 * 预期 1：T 卡片无徽标；预期 2：计数为待测试 2、可领 2；预期 3：自动领取领到更早上报的 T；预期 4：领取后 T 卡片经轮询显示「测试中」。
 * 单号：REQ-20261204-008。
 */
test('SPEC-05 SC-19 重新上报后回到可领队列且徽标清除', async function test_spec05_sc19_重新上报后回到可领队列且徽标清除(t) {
  const reReported = f_reported(1);
  const untested = f_reported(2);
  const f = await f_openConfirming(t, {
    items: [reReported, untested],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-031101-t-old', itemId: reReported.id, at: '2026-12-04T03:01:00.000Z', phase: 'done', mergeStatus: 'committed', reportedAt: '2026-12-04T02:01:00.000Z' }));
    },
  });
  // 预期 1：旧运行不再构成标记
  await f_expectGone(f_stateBadge(f.page, reReported.id), `${reReported.id} 重新上报后卡片不应再显示已测试徽标`);
  // 预期 2：计数把重新上报的条目算回可领
  const check = await f_atb(['test', 'check', '--json']);
  assert.equal(check.code, 0, `队列核对应成功：${check.output}`);
  const checkView = JSON.parse(check.output);
  assert.equal(checkView.counts.total, 2, `待测试总数应为 2：${check.output}`);
  assert.equal(checkView.counts.remaining, 2, `重新上报后可领数应为 2：${check.output}`);
  // 预期 3：最旧优先领到重新上报的条目
  const claimed = await f_atb(['test', 'next', '--by', 'qa-branch-19', '--json']);
  assert.equal(claimed.code, 0, `领取应成功：${claimed.output}`);
  assert.equal(JSON.parse(claimed.output).itemId, reReported.id, `应领到重新上报的 ${reReported.id}：${claimed.output}`);
  // 预期 4：新运行在途，重新显示测试中
  await f_expectText(f_stateBadge(f.page, reReported.id), '测试中', `${reReported.id} 重新领取后卡片应经轮询显示测试中徽标`);
});

/**
 * 场景：SPEC-05 / 异常流程 4——AI 测试期间人工重新上报：旧运行记录的上报时间已过期，条目回到待测试且可再领。
 * 输入：【账本】V 有在途运行，但运行的上报时间早于条目当前上报时间。
 * 操作：CLI atb test check --json → CLI atb test next --by qa-branch-20 自动领取。
 * 预期 1：V 的 testState 不下发（徽标清除）；预期 2：check 把 V 算作可领（可领数 1）；预期 3：自动领取领到 V。
 * 单号：REQ-20261204-008。
 */
test('SPEC-05 SC-20 测试期间重新上报后可再领', async function test_spec05_sc20_测试期间重新上报后可再领(t) {
  const v = f_reported(1);
  const f = await f_open(t, {
    items: [v],
    seed(fs) {
      f_seedRun(fs, f_run({ runId: 'run-20261204-031201-v-old', itemId: v.id, at: '2026-12-04T03:01:00.000Z', reportedAt: '2026-12-04T02:01:00.000Z' }));
    },
  });
  // 预期 1：旧在途运行不再构成标记
  assert.equal('testState' in (await f_boardItem(f, v.id)), false, `${v.id} 重新上报后旧在途运行不应再标 testing`);
  // 预期 2：计数把重新上报的条目算作可领
  const check = await f_atb(['test', 'check', '--json']);
  assert.equal(check.code, 0, `队列核对应成功：${check.output}`);
  const checkView = JSON.parse(check.output);
  assert.equal(checkView.counts.remaining, 1, `${v.id} 重新上报后应算作可领（可领数 1）：${check.output}`);
  // 预期 3：自动领取领到该条目
  const claimed = await f_atb(['test', 'next', '--by', 'qa-branch-20', '--json']);
  assert.equal(claimed.code, 0, `领取应成功：${claimed.output}`);
  assert.equal(JSON.parse(claimed.output).itemId, v.id, `应领到重新上报的 ${v.id}：${claimed.output}`);
});
