import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createBoardComponents,
  runCases,
} from './utils.mjs';

// 档位过滤样本：六档各一条（in-progress 两条区分上报与否），id 即档位语义。
function sampleItems() {
  return [
    { id: 'REQ-20990101-001', status: 'submitted' },
    { id: 'REQ-20990101-002', status: 'accepted' },
    { id: 'REQ-20990101-003', status: 'planned' },
    { id: 'REQ-20990101-004', status: 'in-progress' },
    { id: 'REQ-20990101-005', status: 'in-progress', agentCompletedAt: '2026-10-09T00:00:00.000Z' },
    { id: 'REQ-20990101-006', status: 'done' },
  ];
}

/**
 * 场景：档位派生与筛选（业务口径：laneOf + filterBoardItems，需求看板第四行筛选条数据源）。
 * 输入：六档样本条目；分别以各档为当前档执行过滤。
 * 预期：
 *   - laneOf 派生：in-progress 未上报归 developing、已上报归 confirming，其余状态原样
 *   - filterBoardItems 按当前档精确过滤且保序；空输入返回空数组
 * 单号：REQ-20261007-001
 */
async function laneDeriveAndFilter() {
  const environment = await bootBoardActionEnvironment();
  const { filterBoardItems, laneOf } = environment.exports.board;
  const components = createBoardComponents();
  components.state.reqFilter = 'submitted';
  try {
    const items = sampleItems();
    assert.equal(laneOf(items[3]), 'developing', 'in-progress 未上报应派生为开发中');
    assert.equal(laneOf(items[4]), 'confirming', 'in-progress 已上报应派生为待测试');
    assert.equal(laneOf(items[0]), 'submitted', '非 in-progress 状态应原样归类');

    const lanes = ['submitted', 'accepted', 'planned', 'developing', 'confirming', 'done'];
    for (let i = 0; i < lanes.length; i++) {
      components.state.reqFilter = lanes[i];
      const filtered = filterBoardItems(components, items);
      assert.deepEqual(filtered.map((it) => it.id), [items[i].id], `档位 ${lanes[i]} 应恰好命中样本第 ${i + 1} 条`);
    }

    components.state.reqFilter = 'submitted';
    assert.deepEqual(filterBoardItems(components, []).map((it) => it.id), [], '空输入应返回空数组');
    console.log('✓ 档位派生与筛选：上报与否分档正确，各档过滤精确保序');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：筛选条数据（业务口径：laneCounts，五档 chips 计数与选中态）。
 * 输入：六档样本条目，当前档 accepted。
 * 预期：
 *   - 恰返回五档（无「全部」），key/label 与六档派生分类一一对应
 *   - 计数按档位派生统计（developing 1、confirming 1），选中态标记当前档
 * 单号：REQ-20261007-001
 */
async function laneCountsChips() {
  const environment = await bootBoardActionEnvironment();
  const { laneCounts } = environment.exports.board;
  const components = createBoardComponents();
  components.state.reqFilter = 'accepted';
  try {
    const chips = laneCounts(components, sampleItems());
    assert.deepEqual([...chips.map((c) => c.key)], ['submitted', 'accepted', 'planned', 'developing', 'confirming', 'done'], 'chips 应为六档派生分类且无「全部」');
    assert.equal(chips[0].label, '待接受', '档位文案应随 chips 数据提供');
    assert.deepEqual([...chips.map((c) => c.count)], [1, 1, 1, 1, 1, 1], '计数应按档位派生统计');
    assert.deepEqual([...chips.map((c) => c.active)], [false, true, false, false, false, false], '选中态应标记当前档');
    console.log('✓ 筛选条数据：六档计数与选中态正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：切换筛选档（业务口径：setReqFilter）——合法切档写状态、非法档拒绝。
 * 输入：当前档 submitted；分别切到 done、再切到非法档「all」。
 * 预期：
 *   - 合法档返回档位本身并写入 state.reqFilter
 *   - 非法档返回 null 且状态不被改写（无「全部」档口径不回退）
 * 单号：REQ-20261007-001
 */
async function setReqFilterValidation() {
  const environment = await bootBoardActionEnvironment();
  const { setReqFilter } = environment.exports.board;
  const components = createBoardComponents();
  components.state.reqFilter = 'submitted';
  try {
    const lane = setReqFilter(components, 'done');
    assert.equal(lane, 'done', '合法切档应回传档位');
    assert.equal(components.state.reqFilter, 'done', '切档应写入状态容器');

    const bogus = setReqFilter(components, 'all');
    assert.equal(bogus, null, '非法档位（「全部」）应被拒绝');
    assert.equal(components.state.reqFilter, 'done', '拒绝时状态不得被改写');
    console.log('✓ 切换筛选档：合法写入、非法拒绝（无「全部」口径不回退）');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：列表排序键与偏好记忆（业务口径：REQ_SORTS + isReqSortKey + setReqSort/loadReqSort，
 * REQ-20260908-002 排序下沉服务端 + localStorage 偏好记忆）。
 * 输入：枚举探测（五档键与默认值）、合法 / 非法切档各一次、偏好恢复一次。
 * 预期：
 *   - REQ_SORTS 恰五档（无重复键），默认键为最新更新；isReqSortKey 对五档键为真、非法键为假
 *   - setReqSort 合法键写入状态并回传，同时写入 localStorage 记忆（观测面可读）
 *   - loadReqSort 从记忆恢复生效键（跨调用持久）
 *   - 非法键回退默认键写入状态，记忆同步写为默认键
 * 单号：REQ-20261007-001
 */
async function reqSortKeys() {
  const environment = await bootBoardActionEnvironment();
  try {
    const board = environment.exports.board;
    const components = createBoardComponents();
    components.state.reqFilter = 'submitted';

    assert.equal(board.REQ_SORTS.length, 5, '排序键应恰五档');
    assert.deepEqual([...new Set(board.REQ_SORTS.map(([k]) => k))].sort(), ['created-asc', 'created-desc', 'id-asc', 'updated-asc', 'updated-desc'], '排序键应无重复');
    assert.equal(board.REQ_SORT_DEFAULT, 'updated-desc', '默认键应为最新更新');
    for (const [k] of board.REQ_SORTS) assert.equal(board.isReqSortKey(k), true, `五档键 ${k} 应合法`);
    assert.equal(board.isReqSortKey('bogus'), false, '非法键应判假');

    const ok = board.setReqSort(components, 'created-asc');
    assert.equal(ok, 'created-asc', '合法切键应回传生效键');
    assert.equal(components.state.reqSort, 'created-asc', '合法切键应写入状态');
    assert.equal(environment.localStorage.getItem('atb.req.sort'), 'created-asc', '偏好记忆应随切键写入 localStorage');

    const restored = board.loadReqSort(components);
    assert.equal(restored, 'created-asc', '偏好恢复应读回生效键（跨调用持久）');

    const bogus = board.setReqSort(components, 'bogus');
    assert.equal(bogus, 'updated-desc', '非法键应回退默认键');
    assert.equal(components.state.reqSort, 'updated-desc', '回退默认键应写入状态');
    assert.equal(environment.localStorage.getItem('atb.req.sort'), 'updated-desc', '回退默认键应同步写入记忆');
    console.log('✓ 列表排序键：五档枚举/默认值/合法写入与记忆/非法回退正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([laneDeriveAndFilter, laneCountsChips, setReqFilterValidation, reqSortKeys]);
