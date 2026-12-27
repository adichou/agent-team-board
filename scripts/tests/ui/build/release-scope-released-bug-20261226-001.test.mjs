// BUG-20261226-001 已发布版本里自动完成被跳过的条目仍是「已合入」，新建版本计划的自动范围
// 把它们再次捞入，跨版本占用校验报「已纳入版本 …，不可重复纳入」。黑盒用例经 lite 链驱动生产
// 服务端（真实 HTTP 接口 + 内存卷 + 内存 Git），不开页面操作。覆盖 README 预期行为：
// EXPECT-01 / EXPECT-02（SC-01 创建成功且范围排除已发布固化清单里的条目）、
// EXPECT-01（SC-02 固化清单里已完成与已合入的条目都不进范围）、
// EXPECT-04（SC-03 未发布计划的范围装配口径与创建一致）、
// EXPECT-05（SC-04 固化清单缺失时回退版本记录自带清单）。
// EXPECT-03（未发布计划的占用规则不变）由文末护栏用例守护——当前即绿、本单不改变它，
// 不登记红灯用例。实现前红灯：SC-01～SC-04 均为断言失败（已发布条目仍在自动范围里）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openBoard, i_readState, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_T0 = '2026-10-01T08:00:00.000Z';
const f_RELEASED = { id: 'BLD-20261008-099', version: '2.0.2' };
const f_DRAFT = { id: 'BLD-20261008-098', version: '2.1.0' };
const f_RUN = 'BPUB-20261001-099';

// 固化清单里的行：与发布成功落盘的 items.json 同形状。
const f_fixedRow = (item, hex) => ({ itemId: item.id, title: item.title, commit: hex.repeat(20), commits: [hex.repeat(20)] });

// 私有：播种一条已发布版本（确认账 + succeeded 发布运行），条目清单按参数落点——
// withItemsFile 为真写固化 items.json，否则只留版本记录自带清单（固化文件缺失的存量形态）。
function f_seedReleased(fs, { id, version, rows, withItemsFile }) {
  const dir = `${i_BOARD_ROOT}/runtime/builds/versions/${id}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/version.json`, JSON.stringify({
    schema: 1, id, version, name: '', description: '', status: 'published', targetBranch: 'main',
    items: rows, createdAt: f_T0, updatedAt: f_T0, releasedAt: f_T0,
    release: { confirmedAt: f_T0, confirmedRunId: f_RUN },
  }));
  fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${f_RUN}`, { recursive: true });
  fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/publish-runs/${f_RUN}/run.json`, JSON.stringify({
    id: f_RUN, status: 'succeeded', bldId: id, version, createdAt: f_T0, finishedAt: f_T0,
  }));
  if (withItemsFile) fs.writeFileSync(`${dir}/items.json`, JSON.stringify({ version, items: rows }));
}

// 私有：播种一条未发布（计划中）版本计划，条目清单直接留在版本记录里。
function f_seedDraft(fs, { id, version, rows }) {
  const dir = `${i_BOARD_ROOT}/runtime/builds/versions/${id}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/version.json`, JSON.stringify({
    schema: 1, id, version, name: '', description: '', status: 'draft', targetBranch: 'main',
    items: rows, createdAt: f_T0, updatedAt: f_T0,
  }));
}

// 已合入条目播种：每条在 dev 上各留一笔带单号归属的提交（与候选「已合入」口径同源）。
function f_commitMergedItems(items) {
  return async (env) => {
    for (const item of items) {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/${item.id}.txt`, `${item.id} 已合回 dev\n`);
      assert.equal(env.git.i_run(['add', '--', `${item.id}.txt`]).status, 0, '夹具应实际暂存已合入条目的文件');
      assert.equal(env.git.i_run(['commit', '-m', `feat: 实现 ${item.id}`]).status, 0, '已合入条目归属提交应落在 dev');
    }
  };
}

// 读版本清单（GET /api/build/state 生产接口）；不在这里下结论，由用例断言。
async function f_state(f) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  return res.json?.versions || [];
}

/** 场景：已发布版本的固化清单里有条目仍是「已合入」（发布时自动完成被跳过），新建版本计划应成功且范围不含它（EXPECT-01 / EXPECT-02）。
 * 输入：【数据】已发布版本 2.0.2（固化清单含 REQ-20261001-001）；条目 001（已合入，在固化清单里）与
 * 002（已合入，不在固化清单里），归属提交都在 dev；【操作】POST /api/build/version 只带版本号 2.1.0。
 * 预期：创建成功（不再报「已纳入版本 …，不可重复纳入」），计划状态 draft、版本号 2.1.0。
 * 预期 2：落盘的新计划条目清单恰为 [002]，不含 001。
 * 预期 3：创建时自动产生的发布检查需求，依据清单含 002、不含 001。
 * 单号：BUG-20261226-001
 */
test('SC-01 已发布固化清单里的已合入条目不进新版本范围且创建成功', async function testCreateVersionSkipsReleasedFixedItems(t) {
  const skipped = i_item(1, { status: 'merged' });
  const fresh = i_item(2, { status: 'merged' });
  const f = await i_openBoard(t, i_boardData({
    items: [skipped, fresh],
    seed(fs) { f_seedReleased(fs, { ...f_RELEASED, rows: [f_fixedRow(skipped, '01')], withItemsFile: true }); },
    setup: f_commitMergedItems([skipped, fresh]),
  }));
  // 基线：已发布版本按已发布读取，固化清单含 001
  const before = await f_state(f);
  const releasedBefore = before.find((v) => v.id === f_RELEASED.id);
  assert.equal(releasedBefore?.released, true, `基线：2.0.2 应按已发布读取，实得：${JSON.stringify(releasedBefore)}`);
  assert.deepEqual(releasedBefore.items.map((it) => it.itemId), [skipped.id], '基线：已发布版本清单应读固化 items.json 且含 001');
  assert.equal(i_readState(f, skipped.id).status, 'merged', '基线：被跳过的条目应仍是已合入');
  // 输入：只带版本号创建新版本计划
  const created = await f.environment.http.request('POST', '/api/build/version', { version: '2.1.0' });
  // 预期 1：创建成功，状态 draft、版本号为所填
  assert.equal(created.status, 200, `存在已发布版本遗留的未完成条目时应能创建版本计划，实得：${created.status} ${JSON.stringify(created.json)}`);
  assert.equal(created.json?.version?.status, 'draft', `新计划状态应为 draft，实得：${created.json?.version?.status}`);
  assert.equal(created.json?.version?.version, '2.1.0', `新计划版本号应为 2.1.0，实得：${created.json?.version?.version}`);
  // 预期 2：落盘清单恰为 [002]
  assert.deepEqual(created.json.version.items.map((it) => it.itemId), [fresh.id],
    `新计划范围应恰为未随已发布版本发出的条目，实得：${JSON.stringify(created.json.version.items)}`);
  assert.equal(i_readState(f, skipped.id).status, 'merged', '排除范围不应改变被跳过条目的状态');
  // 预期 3：发布检查需求依据清单含 002、不含 001
  const versions = await f_state(f);
  const plan = versions.find((v) => v.version === '2.1.0');
  const checkItemId = plan?.checkReqs?.[0]?.itemId;
  assert.ok(checkItemId, `创建即稳定时应自动创建发布检查需求，实得：${JSON.stringify(plan?.checkReqs)}`);
  const checkReadme = f.environment.fs.readTextFile(`${i_BOARD_ROOT}/data/requirements/${checkItemId}/README.md`);
  assert.ok(checkReadme.includes(fresh.id), `发布检查需求依据清单应含新合入的 002，实得：${checkReadme.slice(0, 600)}`);
  assert.ok(!checkReadme.includes(skipped.id), `发布检查需求依据清单不应含已随 2.0.2 发出的 001，实得：${checkReadme.slice(0, 600)}`);
});

/** 场景：固化清单里的条目不论当前是「已合入」还是「已完成」都不进新版本范围（EXPECT-01）。
 * 输入：【数据】已发布版本 2.0.2 固化清单含 001（当前已合入）与 002（已经「补做完成」置为已完成）；
 * 003 已合入且不在固化清单；【操作】POST /api/build/version 创建 2.1.0。
 * 预期：创建成功，落盘清单恰为 [003]——001 不因仍是已合入而被捞入，002 不因状态变化而出现。
 * 单号：BUG-20261226-001
 */
test('SC-02 固化清单里已合入与已完成的条目都不进新版本范围', async function testFixedItemsExcludedRegardlessOfStatus(t) {
  const stillMerged = i_item(1, { status: 'merged' });
  const completed = i_item(2, { status: 'done' });
  const fresh = i_item(3, { status: 'merged' });
  const f = await i_openBoard(t, i_boardData({
    items: [stillMerged, completed, fresh],
    seed(fs) { f_seedReleased(fs, { ...f_RELEASED, rows: [f_fixedRow(stillMerged, '01'), f_fixedRow(completed, '02')], withItemsFile: true }); },
    setup: f_commitMergedItems([stillMerged, completed, fresh]),
  }));
  // 输入：创建 2.1.0
  const created = await f.environment.http.request('POST', '/api/build/version', { version: '2.1.0' });
  // 预期：创建成功且范围恰为 [003]
  assert.equal(created.status, 200, `创建应成功，实得：${created.status} ${JSON.stringify(created.json)}`);
  assert.deepEqual(created.json.version.items.map((it) => it.itemId), [fresh.id],
    `范围应恰为不在固化清单里的 003，实得：${JSON.stringify(created.json.version.items)}`);
});

/** 场景：读取未发布计划时装配的范围与创建时同口径，已随已发布版本发出的条目不在页面上出现（EXPECT-04）。
 * 输入：【数据】已发布版本 2.0.2 固化清单含 001；未发布计划 2.1.0（记录清单为空）；001 与 002 均已合入；
 * 【操作】GET /api/build/state 读版本清单。
 * 预期：未发布计划 2.1.0 动态装配的范围恰为 [002]——与创建时口径一致，不出现「创建时不含、页面上又显示」。
 * 单号：BUG-20261226-001
 */
test('SC-03 未发布计划的范围装配同样排除已发布固化条目', async function testUnpublishedPlanScopeExcludesReleasedItems(t) {
  const releasedItem = i_item(1, { status: 'merged' });
  const fresh = i_item(2, { status: 'merged' });
  const f = await i_openBoard(t, i_boardData({
    items: [releasedItem, fresh],
    seed(fs) {
      f_seedReleased(fs, { ...f_RELEASED, rows: [f_fixedRow(releasedItem, '01')], withItemsFile: true });
      f_seedDraft(fs, { ...f_DRAFT, rows: [] });
    },
    setup: f_commitMergedItems([releasedItem, fresh]),
  }));
  // 输入：读版本清单
  const versions = await f_state(f);
  const draft = versions.find((v) => v.id === f_DRAFT.id);
  // 基线：未发布计划按未发布读取
  assert.equal(draft?.released, false, `基线：2.1.0 应按未发布读取，实得：${JSON.stringify(draft)}`);
  // 预期：动态装配的范围恰为 [002]
  assert.deepEqual(draft.items.map((it) => it.itemId), [fresh.id],
    `未发布计划的范围应排除已随 2.0.2 发出的 001，实得：${JSON.stringify(draft.items)}`);
});

/** 场景：已发布版本的固化清单文件缺失时，排除依据回退到版本记录自带清单（与读取口径一致）（EXPECT-05）。
 * 输入：【数据】已发布版本 2.0.2 没有固化 items.json、版本记录清单含 001；001 与 002 均已合入；
 * 【操作】POST /api/build/version 创建 2.1.0。
 * 预期：创建成功，范围恰为 [002]——固化文件缺失不等于条目没随版本发出。
 * 单号：BUG-20261226-001
 */
test('SC-04 固化清单缺失时按版本记录自带清单排除', async function testMissingFixedFileFallsBackToVersionItems(t) {
  const releasedItem = i_item(1, { status: 'merged' });
  const fresh = i_item(2, { status: 'merged' });
  const f = await i_openBoard(t, i_boardData({
    items: [releasedItem, fresh],
    seed(fs) { f_seedReleased(fs, { ...f_RELEASED, rows: [f_fixedRow(releasedItem, '01')], withItemsFile: false }); },
    setup: f_commitMergedItems([releasedItem, fresh]),
  }));
  // 输入：创建 2.1.0
  const created = await f.environment.http.request('POST', '/api/build/version', { version: '2.1.0' });
  // 预期：创建成功且范围恰为 [002]
  assert.equal(created.status, 200, `固化清单缺失时也应能创建，实得：${created.status} ${JSON.stringify(created.json)}`);
  assert.deepEqual(created.json.version.items.map((it) => it.itemId), [fresh.id],
    `应按版本记录自带清单排除 001，实得：${JSON.stringify(created.json.version.items)}`);
});

/** 场景：护栏（不登记红灯）——条目只被一个未发布的计划占用时，新建版本照旧被跨版本占用校验拒绝（EXPECT-03）。
 * 输入：【数据】未发布计划 2.1.0 清单含 001；001 已合入；【操作】POST /api/build/version 创建 2.2.0。
 * 预期：请求被拒（400），文案仍为「条目 REQ-20261001-001 已纳入版本 BLD-20261008-098，不可重复纳入」。
 * 单号：BUG-20261226-001
 */
test('SC-GUARD 未发布计划占用的条目新建版本仍被拒绝', async function testUnpublishedOccupancyStillRejected(t) {
  const occupied = i_item(1, { status: 'merged' });
  const f = await i_openBoard(t, i_boardData({
    items: [occupied],
    seed(fs) { f_seedDraft(fs, { ...f_DRAFT, rows: [f_fixedRow(occupied, '03')] }); },
    setup: f_commitMergedItems([occupied]),
  }));
  // 输入：创建 2.2.0
  const created = await f.environment.http.request('POST', '/api/build/version', { version: '2.2.0' });
  // 预期：拒绝且文案不变
  assert.equal(created.status, 400, `未发布计划占用的条目仍应拒绝重复纳入，实得：${created.status} ${JSON.stringify(created.json)}`);
  assert.equal(created.json?.error, `条目 ${occupied.id} 已纳入版本 ${f_DRAFT.id}，不可重复纳入`,
    `占用报错文案应保持不变，实得：${created.json?.error}`);
});
