import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const NOW = '2026-10-08T04:00:00.000Z';
const ID = 'REQ-20261008-001';
const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;

// 受阻条目播种：in-progress 条目（模拟 Agent 已认领）+ 活动待人工决策记录（两项未答）。
// initialData 是装配期写通道：等价于「Agent 认领后 atb hold declare」完成时刻的世界状态。
function seedHoldWorld(filesystem) {
  const itemDir = `${boardRootOf()}/data/requirements/${ID}`;
  filesystem.mkdirSync(itemDir, { recursive: true });
  filesystem.writeFileSync(`${itemDir}/README.md`, `# ${ID} 受阻待决策需求\n`);
  filesystem.writeFileSync(`${boardRootOf()}/runtime/status/${ID}.json`, JSON.stringify({
    id: ID, type: 'requirement', title: '受阻待决策需求', status: 'in-progress',
    parent: null, owner: 'codex', createdAt: NOW, updatedAt: NOW,
    agentCompletedAt: null, lastReport: null,
    history: [{ at: NOW, from: 'planned', to: 'in-progress', by: 'codex', note: '认领（codex）' }],
  }, null, 2));
  filesystem.mkdirSync(`${boardRootOf()}/runtime/holds`, { recursive: true });
  filesystem.writeFileSync(`${boardRootOf()}/runtime/holds/holds.json`, JSON.stringify({
    version: 1,
    items: {
      [ID]: {
        state: 'holding', round: 1, itemId: ID,
        declaredAt: NOW, declaredBy: 'codex', runId: null,
        reason: '实施受阻：依赖接口未定',
        questions: [
          { id: 'q1', text: '接口 A 的鉴权方式？', answer: null, answeredAt: null, answeredBy: null, note: null },
          { id: 'q2', text: '兼容旧数据吗？', answer: null, answeredAt: null, answeredBy: null, note: null },
        ],
        events: [{ at: NOW, kind: 'declared', by: 'codex', note: '实施受阻：依赖接口未定' }],
      },
    },
    archived: {},
  }, null, 2));
}

/**
 * 场景：聚合清单收敛（业务口径：refreshHoldList）——成功收敛、迟到丢弃、渲染回调驱动。
 * 输入：受阻世界正常拉取一次；随后把 state.project 切到别处、以冻结的旧项目根再拉（迟到响应）；
 *   恢复项目后重拉。
 * 预期：
 *   - 成功：state.holds.data 收敛（count 1）、error null、渲染回调恰好一次
 *   - 迟到（project 已切换）：返回 stale，data/error 保持原值，渲染回调不再驱动
 *   - 恢复项目后重拉重新收敛
 * 单号：REQ-20261007-001
 */
async function refreshHoldListConvergence() {
  const environment = await bootBoardActionEnvironment({ seed: seedHoldWorld });
  try {
    const holds = environment.exports.holds;
    const state = { project: PROJECT_ROOT, holds: { data: null, error: null, events: new Map(), expanded: new Set() } };
    let renders = 0;
    const components = { state, renderHolds: () => { renders += 1; } };

    const first = await holds.refreshHoldList(components);
    assert.equal(first.ok, true, '正常拉取应收敛成功');
    assert.equal(state.holds.data.count, 1, '清单应收敛一条活动决策');
    assert.equal(state.holds.error, null, '成功不得记录错误');
    assert.equal(renders, 1, '成功收敛应驱动一次渲染');

    state.project = '/mock/other'; // 模拟用户已切换项目
    const stale = await holds.refreshHoldList(components, { project: PROJECT_ROOT });
    assert.equal(stale.stale, true, '冻结项目与当前项目不一致应判定迟到');
    assert.equal(state.holds.data.count, 1, '迟到响应不得覆盖新项目数据');
    assert.equal(renders, 1, '迟到响应不驱动渲染');

    state.project = PROJECT_ROOT;
    const again = await holds.refreshHoldList(components);
    assert.equal(again.ok, true, '恢复项目后重拉收敛');
    assert.equal(renders, 2, '恢复后重新驱动渲染');
    console.log('✓ 聚合清单收敛：成功/迟到丢弃/恢复重拉正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：进展时间线与面板读取（业务口径：loadHoldTimeline + loadHoldDetail）。
 * 输入：受阻世界；展开时间线一次（断言事件写入与展开集合）；随后读取面板详情载荷。
 * 预期：
 *   - 时间线：events 映射写入 declared 事件、expanded 收录条目、渲染回调驱动、返回详情载荷
 *   - 面板读取：questions 为 q1/q2、declaredAt/declaredBy/reason 元信息齐备
 * 单号：REQ-20261007-001
 */
async function timelineAndDetailLoad() {
  const environment = await bootBoardActionEnvironment({ seed: seedHoldWorld });
  try {
    const holds = environment.exports.holds;
    const state = { project: PROJECT_ROOT, holds: { data: null, error: null, events: new Map(), expanded: new Set() } };
    let renders = 0;
    const components = { state, renderHolds: () => { renders += 1; } };

    const detail = await holds.loadHoldTimeline(components, ID);
    assert.equal(detail.reason, '实施受阻：依赖接口未定', '时间线详情应带受阻原因');
    assert.deepEqual([...state.holds.events.get(ID)].map((e) => e.kind), ['declared'], '事件应写入 events 映射');
    assert.equal(state.holds.expanded.has(ID), true, '展开集合应收录条目');
    assert.equal(renders, 1, '展开后应驱动一次渲染');

    const payload = await holds.loadHoldDetail(components, ID);
    assert.deepEqual(payload.questions.map((q) => q.id), ['q1', 'q2'], '面板载荷应含两个问题');
    assert.equal(payload.unanswered, 2, '面板载荷应带未答计数');
    assert.equal(payload.declaredBy, 'codex', '面板载荷应带声明人');
    console.log('✓ 时间线与面板读取：事件写入 / 展开集合 / 载荷元信息正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：草稿作答与复工（业务口径：saveHoldAnswers + resumeHoldItem）。
 * 输入：受阻世界；先部分作答（q1）、未答齐复工（应抛错）、补齐 q2、再复工。
 * 预期：
 *   - 部分作答返回 unanswered 1 / missing [q2]；未答齐复工抛错（服务端列出未答数量）
 *   - 补齐返回 ready true；复工成功且条目回已计划（服务端清认领人并追加流转历史）
 * 单号：REQ-20261007-001
 */
async function saveAnswersAndResume() {
  const environment = await bootBoardActionEnvironment({ seed: seedHoldWorld });
  try {
    const holds = environment.exports.holds;
    const state = { project: PROJECT_ROOT, holds: { data: null, error: null, events: new Map(), expanded: new Set() } };
    const components = { state };

    const first = await holds.saveHoldAnswers(components, ID, [{ q: 'q1', text: '走 Bearer 令牌', note: '' }]);
    assert.equal(first.unanswered, 1, '首项作答后应剩一项未答');
    assert.deepEqual(first.missing, ['q2'], '缺失清单应指向 q2');

    await assert.rejects(
      () => holds.resumeHoldItem(components, ID),
      /尚有 1 项决策未答/,
      '未答齐复工应被服务端拒绝并列出未答数量',
    );

    const second = await holds.saveHoldAnswers(components, ID, [{ q: 'q2', text: '只兼容 v2 数据', note: 'v1 量小走人工' }]);
    assert.equal(second.ready, true, '答齐后应标记 ready');

    await holds.resumeHoldItem(components, ID);
    const statusFile = `${boardRootOf()}/runtime/status/${ID}.json`;
    const stored = JSON.parse(environment.fs.readTextFile(statusFile));
    assert.equal(stored.status, 'planned', '复工后条目应回已计划');
    assert.equal(stored.owner, null, '复工应清空认领人');
    assert.equal(stored.history.length, 2, '流转历史应追加复工一条（种子 1 条 + 复工 1 条）');
    assert.equal(stored.history[1].to, 'planned', '复工流转目标应为已计划');
    console.log('✓ 草稿作答与复工：部分作答/未答齐守卫/答齐复工回已计划正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：确认完成防呆计数（业务口径：holdUnanswered）——读看板条目 hold.unanswered。
 * 输入：受阻世界拉取看板写入 state.board；分别以受阻条目、未知条目探测。
 * 预期：
 *   - 受阻条目返回 2（两项未答）；未知条目按 0（不阻断确认完成）
 * 单号：REQ-20261007-001
 */
async function holdUnansweredCount() {
  const environment = await bootBoardActionEnvironment({ seed: seedHoldWorld });
  try {
    const holds = environment.exports.holds;
    const items = environment.exports.items;
    const state = { project: PROJECT_ROOT, board: null, holds: { data: null, error: null, events: new Map(), expanded: new Set() } };
    const components = { state };
    state.board = await environment.exports.board.loadBoard(components);

    assert.equal(holds.holdUnanswered(components, ID), 2, '受阻条目应计两项未答');
    assert.equal(holds.holdUnanswered(components, 'REQ-20990101-999'), 0, '未知条目按 0（不阻断确认完成）');
    console.log('✓ 防呆计数：未答计数读自看板条目，未知条目按 0');
  } finally {
    await environment.dispose();
  }
}

await runCases([refreshHoldListConvergence, timelineAndDetailLoad, saveAnswersAndResume, holdUnansweredCount]);
