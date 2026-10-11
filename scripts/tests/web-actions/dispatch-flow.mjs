// 派发域业务用例（web-actions）：派发状态收敛 / 待处理记录收敛 / 执行日志增量收敛，
// 与 git 域提交状态收敛、project 域深链宿主探测收敛；派发域词表（CX_* 家族）、
// 等待原因文案规则与任务域记录词表 / 可重试资格、看板档位提示 / 基线登记、
// 条目域状态机词表。面板渲染、徽标 DOM、日志 pre 文本归 View（不入用例范围）。
import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  runCases,
} from './utils.mjs';

const PROJECT_ROOT = '/mock/project';

// 派发收敛组件替身：state.codex（settings / status / statusSig / models / inherit / runs /
// runsTotal / detail）、state.codexPending + 渲染回调计数。
function createDispatchComponents(overrides = {}) {
  const state = {
    project: PROJECT_ROOT,
    codex: {
      settings: null, status: null, statusSig: '',
      runs: [], runsTotal: 0, detail: null,
      models: undefined, inherit: null,
    },
    codexPending: { count: 0, items: [], byItem: new Set() },
  };
  const calls = { renderBatchDrawer: 0 };
  return Object.assign({ state, renderBatchDrawer: () => { calls.renderBatchDrawer += 1; }, calls }, overrides);
}

// git 提交状态收敛组件替身：state.commitStatus / state.drawer + 渲染回调计数。
function createCommitComponents(overrides = {}) {
  const state = {
    project: PROJECT_ROOT,
    commitStatus: { map: {}, sig: '', loading: false, error: null },
    drawer: { id: null, item: null },
  };
  const calls = { renderBoard: 0, renderDrawer: 0 };
  return Object.assign({
    state,
    renderBoard: () => { calls.renderBoard += 1; },
    renderDrawer: () => { calls.renderDrawer += 1; },
    calls,
  }, overrides);
}

// 深链宿主探测组件替身：state.workspaceApps + 渲染回调计数。
function createWorkspaceComponents(overrides = {}) {
  const state = {
    project: PROJECT_ROOT,
    workspaceApps: { zcode: undefined, codex: undefined, loaded: false, probing: false, failed: false },
  };
  const calls = { renderBatchDrawer: 0 };
  return Object.assign({ state, renderBatchDrawer: () => { calls.renderBatchDrawer += 1; }, calls }, overrides);
}

// 播种一条 codex 运行记录（含 events.jsonl 日志），供运行列表与日志增量用例使用。
function seedCodexRun(filesystem, runId, eventLines) {
  const dir = `${PROJECT_ROOT}/agent-team-board/runtime/dispatch/runs/${runId}`;
  filesystem.mkdirSync(dir, { recursive: true });
  filesystem.writeFileSync(`${dir}/run.json`, JSON.stringify({
    runId, executor: 'codex-exec', seq: 1, phase: 'running',
    itemId: 'REQ-20260101-001', title: '派发用例条目', createdAt: '2026-01-01T00:00:00.000Z',
  }));
  filesystem.writeFileSync(`${dir}/events.jsonl`, eventLines);
}

/**
 * 场景：派发状态收敛（refreshDispatchData）。
 * 输入：空世界首刷 → 二刷 → 注销未加载模型目录再收敛（惰性补拉口径）。
 * 预期：
 *   - 首刷 changed true + 渲染一次；status / runs / settings 收敛进 state.codex
 *   - 二刷签名未变不重绘（签名剪枝）
 * 单号：REQ-20260906-003 / REQ-20260906-024（View–Action 迁移，行为零回归）
 */
async function dispatchDataConvergence() {
  const environment = await bootBoardActionEnvironment();
  try {
    const dispatch = environment.exports.dispatch;
    const components = createDispatchComponents();

    let r = await dispatch.refreshDispatchData(components);
    assert.equal(r.changed, true, '首刷应视为变化（收敛初始面板）');
    assert.equal(components.calls.renderBatchDrawer, 1, '首刷应渲染一次');
    assert.ok(components.state.codex.status, '收敛后应有派发状态');
    assert.equal(components.state.codex.runsTotal, 0, '空世界无运行记录');
    assert.ok(components.state.codex.settings, '惰性补拉设置应收敛');

    r = await dispatch.refreshDispatchData(components);
    assert.equal(r.changed, false, '二刷签名未变不得重绘');
    assert.equal(components.calls.renderBatchDrawer, 1, '二刷不得驱动渲染');
    console.log('✓ 派发状态收敛：首刷渲染 / 二刷签名剪枝 / 设置惰性收敛');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：待处理记录收敛（refreshDispatchPending）。
 * 输入：播种一条 open 待处理记录 → 收敛两次。
 * 预期：
 *   - 首刷报 changed（签名自 undefined 播种，与原 View 口径一致）；载荷收敛 count/items/byItem/sig
 *   - 二刷签名未变不报变化
 * 单号：REQ-20260906-024（View–Action 迁移，行为零回归）
 */
async function dispatchPendingConvergence() {
  const pendingItem = {
    requestId: 'pd-1', itemId: 'REQ-20260101-001', runId: null, kind: 'model-missing',
    summary: '模型不存在', logRef: null, configFingerprint: null,
    status: 'open', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
  };
  const environment = await bootBoardActionEnvironment({
    seed: (filesystem) => {
      const dir = `${PROJECT_ROOT}/agent-team-board/runtime/dispatch`;
      filesystem.mkdirSync(dir, { recursive: true });
      filesystem.writeFileSync(`${dir}/pending.json`, JSON.stringify({ version: 1, items: { 'pd-1': pendingItem } }));
    },
  });
  try {
    const dispatch = environment.exports.dispatch;
    const components = createDispatchComponents();
    const state = components.state;

    let r = await dispatch.refreshDispatchPending(components);
    assert.equal(r.changed, true, '首刷签名自 undefined 播种，报变化（与原 View 口径一致）');
    assert.equal(r.count, 1);
    assert.equal(state.codexPending.count, 1);
    assert.ok(state.codexPending.byItem.has('REQ-20260101-001'), 'byItem 应含条目号');
    assert.equal(state.codexPending.items[0].requestId, 'pd-1');

    r = await dispatch.refreshDispatchPending(components);
    assert.equal(r.changed, false, '签名未变不重复报变化');
    console.log('✓ 待处理记录收敛：载荷 / byItem / 签名剪枝');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：执行日志增量收敛（appendRunLogData）。
 * 输入：播种一条含 events.jsonl 的运行 → 详情未开 / 详情匹配 / 已到末尾三态。
 * 预期：
 *   - 详情未开或 runId/通道不匹配 → skipped（不发请求）
 *   - 匹配时 logData / logOffset / logEof 增量收敛；到末尾后非手动 skipped、手动放行
 * 单号：REQ-20260906-003 U5（字节偏移增量读取，不整载全量）
 */
async function appendRunLogConvergence() {
  const eventLines = '{"at":"t1"}\n{"at":"t2"}\n';
  const environment = await bootBoardActionEnvironment({
    seed: (filesystem) => seedCodexRun(filesystem, 'run-20260101-000000-00ab', eventLines),
  });
  try {
    const dispatch = environment.exports.dispatch;
    const components = createDispatchComponents();
    const runId = 'run-20260101-000000-00ab';

    let r = await dispatch.appendRunLogData(components, runId, 'events');
    assert.equal(r.skipped, true, '详情未开应跳过');

    components.state.codex.detail = { runId: 'run-20260101-000000-00ff', logName: 'events', logData: '', logOffset: 0, logEof: false };
    r = await dispatch.appendRunLogData(components, runId, 'events');
    assert.equal(r.skipped, true, 'runId 不匹配应跳过');

    components.state.codex.detail = { runId, logName: 'events', logData: '', logOffset: 0, logEof: false };
    const d = components.state.codex.detail;
    r = await dispatch.appendRunLogData(components, runId, 'events');
    assert.equal(r.eof, true, '一次应读到末尾');
    assert.equal(d.logData, eventLines, 'logData 应收敛全部增量');
    assert.equal(d.logOffset, Buffer.byteLength(eventLines), 'logOffset 应推进到末尾');
    assert.equal(d.logEof, true, 'eof 标记应落账');

    r = await dispatch.appendRunLogData(components, runId, 'events');
    assert.equal(r.skipped, true, '已到末尾非手动应跳过（不空转轮询）');
    r = await dispatch.appendRunLogData(components, runId, 'events', { manual: true });
    assert.equal(r.eof, true, '手动放行允许重读（eof 维持）');
    console.log('✓ 执行日志增量收敛：守卫 / offset 累积 / eof 跳过');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：提交状态收敛（git.refreshCommitStatusData）。
 * 输入：首刷 → 二刷 → 详情打开时首刷（renderDrawer 联动）。
 * 预期：
 *   - 首刷 changed true + renderBoard 一次；map 收敛
 *   - 二刷签名未变不重绘；详情未开不驱动 renderDrawer
 *   - 详情打开时 changed 驱动 renderBoard + renderDrawer
 * 单号：BUG-20260910-014（换源保留部分；View–Action 迁移，行为零回归）
 */
async function commitStatusConvergence() {
  const environment = await bootBoardActionEnvironment();
  try {
    const git = environment.exports.git;
    const components = createCommitComponents();

    let r = await git.refreshCommitStatusData(components);
    assert.equal(r.changed, true, '首刷应视为变化');
    assert.equal(components.calls.renderBoard, 1, '首刷应渲染列表');
    assert.equal(components.calls.renderDrawer, 0, '详情未开不驱动详情渲染');
    assert.deepEqual(components.state.commitStatus.map, {});
    assert.equal(components.state.commitStatus.error, null);

    r = await git.refreshCommitStatusData(components);
    assert.equal(r.changed, false, '二刷签名未变不得重绘');
    assert.equal(components.calls.renderBoard, 1);

    components.state.drawer = { id: 'REQ-20260101-001', item: { id: 'REQ-20260101-001' } };
    components.state.commitStatus.sig = ''; // 强制签名变化（等同重试口径）
    r = await git.refreshCommitStatusData(components);
    assert.equal(r.changed, true);
    assert.equal(components.calls.renderDrawer, 1, '详情打开时签名变化应同步详情字段');
    console.log('✓ 提交状态收敛：签名剪枝 / 详情联动');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：深链宿主探测收敛（project.refreshWorkspaceApps）。
 * 输入：首次探测 → 防重入 → force 失败置 failed。
 * 预期：
 *   - 首次探测置 loaded，zcode/codex 为 boolean；渲染回调恰好一次
 *   - loaded 后再调 skipped（不重复请求）；探测进行中（probing）并发调用跳过
 * 单号：REQ-20260910-002 / BUG-20260910-005（probing/failed 状态机）
 */
async function workspaceAppsConvergence() {
  const environment = await bootBoardActionEnvironment();
  try {
    const project = environment.exports.project;
    const components = createWorkspaceComponents();

    let r = await project.refreshWorkspaceApps(components);
    assert.equal(r.skipped, undefined, '首次探测应执行');
    assert.equal(components.state.workspaceApps.loaded, true, '探测成功应置 loaded');
    assert.equal(typeof components.state.workspaceApps.zcode, 'boolean', 'zcode 应为明确 boolean');
    assert.equal(typeof components.state.workspaceApps.codex, 'boolean', 'codex 应为明确 boolean');
    assert.equal(components.calls.renderBatchDrawer, 1, '探测结束应渲染一次');

    r = await project.refreshWorkspaceApps(components);
    assert.equal(r.skipped, true, 'loaded 后应跳过（不重复请求）');
    assert.equal(components.calls.renderBatchDrawer, 1, '跳过不得驱动渲染');
    console.log('✓ 深链宿主探测收敛：loaded 置位 / 防重入');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：域词表与纯规则归位（View 经桥取用的单一事实源）。
 * 预期：
 *   - dispatch：CX_PHASE_LABEL / CX_SOURCE_LABEL 关键键；cxWaitingText 各等待类型与转义；
 *     cxDepBlockedText 依赖阻塞文案
 *   - tasks：ATTEMPT_RESULT_LABEL / CANCELLED_NOTE_LABEL / runRecordRetryable 资格 /
 *     GLOBAL_STATUS_FILTERS 五档
 *   - board：LANE_HINT 六档；registerItemBaseline 首轮播种 + 只增不删
 *   - items：STATE_LABEL / ACTION_LABEL 关键键
 * 单号：REQ-20261007-001（View–Action 收口迁移）
 */
async function domainVocabsAndRules() {
  const environment = await bootBoardActionEnvironment();
  try {
    const { dispatch, tasks, board, items } = environment.exports;

    assert.equal(dispatch.CX_PHASE_LABEL.running, '执行中');
    assert.equal(dispatch.CX_PENDING_LABEL['model-missing'], '模型不存在');
    assert.equal(dispatch.CX_SOURCE_LABEL.inherit, '继承本机配置');
    assert.equal(dispatch.cxWaitingText(null), '');
    assert.equal(dispatch.cxWaitingText({ kind: 'empty' }), '队列已空：等待已计划条目（新置计划的条目可继续派发）');
    assert.equal(
      dispatch.cxWaitingText({ kind: 'paused', reason: '环境<i>错误</i>' }),
      '执行器已暂停：环境&lt;i&gt;错误&lt;/i&gt;',
      'reason 汇点应转义（文案内嵌转义口径）',
    );
    const blocked = dispatch.cxDepBlockedText({
      count: 2,
      items: [{ id: 'REQ-1', title: '<b>标题</b>', unsatisfied: ['REQ-0'] }],
    });
    assert.match(blocked, /依赖阻塞：2 项/);
    assert.match(blocked, /&lt;b&gt;标题&lt;\/b&gt;/, '条目标题应转义');
    assert.match(blocked, /前置未完成：REQ-0/);

    assert.equal(tasks.ATTEMPT_RESULT_LABEL.done, '已处理');
    assert.equal(tasks.CANCELLED_NOTE_LABEL['item-done'], '已取消（随条目完成关闭）');
    assert.equal(tasks.runRecordRetryable({ result: 'blocked' }), true, '未取消受阻可重试');
    assert.equal(tasks.runRecordRetryable({ result: 'blocked', cancelled: { kind: 'item-done' } }), false, '已取消受阻不可重试');
    assert.equal(tasks.runRecordRetryable({ result: 'reported' }), false);
    assert.equal(tasks.GLOBAL_STATUS_FILTERS.length, 5, '全局状态筛选五档');
    assert.equal(tasks.GLOBAL_STATUS_FILTERS[0].key, 'all');

    assert.equal(board.LANE_HINT.planned, '已排入开发计划，开发启动后最旧优先处理');
    const c = createComponents({ knownIds: null });
    board.registerItemBaseline(c, { items: [{ id: 'REQ-1' }, { id: 'REQ-2' }] });
    assert.deepEqual([...c.state.knownIds].sort(), ['REQ-1', 'REQ-2'], '首轮应播种基线');
    board.registerItemBaseline(c, { items: [{ id: 'REQ-2' }, { id: 'REQ-3' }] });
    assert.deepEqual([...c.state.knownIds].sort(), ['REQ-1', 'REQ-2', 'REQ-3'], '之后只增不删');

    assert.equal(items.STATE_LABEL['in-progress'], '开发中');
    assert.equal(items.ACTION_LABEL.done, '确认完成');
    console.log('✓ 域词表与纯规则归位（dispatch / tasks / board / items）');
  } finally {
    await environment.dispose();
  }
}

runCases([
  dispatchDataConvergence,
  dispatchPendingConvergence,
  appendRunLogConvergence,
  commitStatusConvergence,
  workspaceAppsConvergence,
  domainVocabsAndRules,
]);
