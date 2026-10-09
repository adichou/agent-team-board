import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment, createBoardComponents, PROJECT_ROOT, runCases,
} from './utils.mjs';

const T0 = Date.parse('2026-10-08T04:00:00.000Z');
const at = (hours) => new Date(T0 + hours * 3600_000).toISOString();

// 播种时间矩阵：updatedAt 与 createdAt、与单号序刻意交错——updatedAt 降序应为 002 → 001 → 003 → 004
// （001/003 同秒更新，用于验证时间键同值时回退单号升序）
const SEED_ITEMS = [
  { id: 'REQ-20261008-001', createdAt: at(0), updatedAt: at(1) },
  { id: 'REQ-20261008-002', createdAt: at(2), updatedAt: at(3) },
  { id: 'REQ-20261008-003', createdAt: at(1), updatedAt: at(1) },
  { id: 'REQ-20261008-004', createdAt: at(3), updatedAt: at(0) },
];

function seedSortableBoard(filesystem) {
  for (const it of SEED_ITEMS) {
    const dir = `${PROJECT_ROOT}/agent-team-board/data/requirements/${it.id}`;
    filesystem.mkdirSync(dir, { recursive: true });
    filesystem.writeFileSync(`${PROJECT_ROOT}/agent-team-board/runtime/status/${it.id}.json`, JSON.stringify({
      id: it.id, type: 'requirement', status: 'done', owner: null, parent: null,
      title: it.id, createdAt: it.createdAt, updatedAt: it.updatedAt,
    }));
  }
}

const idsOf = (board) => board.items.map((it) => it.id);

/**
 * 场景：看板列表排序（action 口径）——排序已下沉服务端（REQ-20260908-002 → /api/board?sort=），
 * View 只经 fetchBoard action 透传排序键，用例从 action 层穿透到服务端 core.sortBoardItems。
 * 输入：播种四条可控时间戳的已完成条目（updatedAt 与 createdAt、与单号序刻意交错；001/003 同秒
 * 更新用于验证同值回退）→ 遍历全部 5 个排序键——core.BOARD_SORTS 枚举，与排序下拉 #reqSort
 * 五选项同口径：updated-desc（最新更新在前，默认档）/ updated-asc（最早更新在前）/
 * created-desc（最新创建在前）/ created-asc（最早创建在前）/ id-asc（单号升序）——
 * 逐键设置 components.state.reqSort 执行 fetchBoard。
 * 预期：
 *   - 每个排序键服务端都按其方向（升 / 降序）返回 items；时间键同值时回退单号升序，保证稳定
 *   - 排序键随请求查询串透传（?sort=<key>&project=...）
 * 单号：REQ-20261007-001（承接 REQ-20260908-002 排序口径的 action 迁移）
 */
async function sortKeysResolveOnServer() {
  const environment = await bootBoardActionEnvironment({ seed: seedSortableBoard });
  try {
    const { fetchBoard } = environment.exports.board;
    const expectations = {
      'updated-desc': ['REQ-20261008-002', 'REQ-20261008-001', 'REQ-20261008-003', 'REQ-20261008-004'],
      'updated-asc': ['REQ-20261008-004', 'REQ-20261008-001', 'REQ-20261008-003', 'REQ-20261008-002'],
      'created-desc': ['REQ-20261008-004', 'REQ-20261008-002', 'REQ-20261008-003', 'REQ-20261008-001'],
      'created-asc': ['REQ-20261008-001', 'REQ-20261008-003', 'REQ-20261008-002', 'REQ-20261008-004'],
      'id-asc': ['REQ-20261008-001', 'REQ-20261008-002', 'REQ-20261008-003', 'REQ-20261008-004'],
    };
    for (const [sortKey, expected] of Object.entries(expectations)) {
      const components = createBoardComponents();
      components.state.reqSort = sortKey;
      const result = await fetchBoard(components);
      assert.deepEqual(idsOf(result.board), expected, `排序键 ${sortKey} 应由服务端返回对应顺序（同秒更新回退单号）`);
      assert.match(environment.http.requests.at(-1).query, new RegExp(`sort=${sortKey}`), `排序键 ${sortKey} 应随请求查询串透传`);
    }
    console.log('✓ 五键排序（action）：服务端按 ?sort= 返回对应顺序，同秒更新回退单号，键值随请求透传');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：非法排序键向后兼容与数据不变切键重取（原前端 T6「签名重绘」口径上移 action 层）。
 * 输入：同一播种环境 → 先以 state.reqSort='bogus' 拉取，再在数据不变的情况下切 'id-asc' 重取。
 * 预期：
 *   - 非法键请求照常透传，服务端不排序（保持 listItems 创建时间升序的聚合基线，向后兼容）
 *   - 切键后签名随条目顺序变化 → changed=true 且 renderBoard 再次驱动（重绘由 action 承担）
 * 单号：REQ-20261007-001（承接 REQ-20260908-002 排序口径的 action 迁移）
 */
async function bogusKeyKeepsLandedOrderAndSwitchTriggersRerender() {
  const environment = await bootBoardActionEnvironment({ seed: seedSortableBoard });
  try {
    const { fetchBoard } = environment.exports.board;
    // 未排序基线 = listItems 的创建时间升序（服务端聚合既有口径），非法键不得改变它
    const landed = ['REQ-20261008-001', 'REQ-20261008-003', 'REQ-20261008-002', 'REQ-20261008-004'];

    const components = createBoardComponents();
    components.state.reqSort = 'bogus';
    const bogus = await fetchBoard(components);
    assert.deepEqual(idsOf(bogus.board), landed, '非法排序键服务端不排序（保持聚合基线顺序，向后兼容）');
    assert.match(environment.http.requests.at(-1).query, /sort=bogus/, '非法键仍随请求透传（前端不兜底改写默认键）');
    assert.equal(components.calls.renderBoard, 1, '首轮照常驱动渲染');

    components.state.reqSort = 'id-asc';
    const switched = await fetchBoard(components);
    assert.equal(switched.changed, true, '切键后签名随条目顺序变化应视为数据变化');
    assert.deepEqual(idsOf(switched.board), ['REQ-20261008-001', 'REQ-20261008-002', 'REQ-20261008-003', 'REQ-20261008-004'], '切单号升序后服务端返回对应顺序');
    assert.equal(components.calls.renderBoard, 2, '数据不变切键重取应再次驱动渲染（重绘由 action 承担）');
    console.log('✓ 非法键与切键重取（action）：非法键向后兼容不排序，数据不变切键仍驱动重渲染');
  } finally {
    await environment.dispose();
  }
}

await runCases([sortKeysResolveOnServer, bogusKeyKeepsLandedOrderAndSwitchTriggersRerender]);
