import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  PROJECT_ROOT,
  readRequirements,
  runCases,
} from './utils.mjs';

// 批量域替身组件：资格候选读取看板快照（refresh 拉取）、控件同步/完成刷新计数、
// toast 与撤销工厂记录。items / board 为被测 action 模块（environment.exports）。
function batchTestComponents(items, board, state, toasts, calls) {
  let boardData = { items: [] };
  return {
    state,
    candidates: {
      acceptance: () => boardData.items.filter((it) => it.status === 'submitted'),
      plan: () => boardData.items.filter((it) => it.status === 'accepted'),
      impl: () => boardData.items.filter((it) => it.status === 'planned'),
    },
    sync: {
      acceptance: () => { calls.syncAcceptance += 1; },
      plan: () => { calls.syncPlan += 1; },
    },
    toast: (msg, isErr, action) => toasts.push({ msg, isErr, action }),
    undoActionTo: (id, undoTo) => ({ id, undoTo }),
    poll: async () => { calls.poll += 1; },
    refresh: async () => {
      boardData = await board.loadBoard({ state });
      return boardData;
    },
  };
}

/**
 * 场景：新建条目业务（业务口径：submitNewItem）——需求 / 创建并接受 / 截图映射 / 讨论单。
 * 输入：已初始化看板；分别以普通创建、accept 创建、带截图创建、ask 讨论单提交。
 * 预期：
 *   - 普通创建返回 kind item：需求落盘且状态 submitted
 *   - accept 创建返回 accepted true：Bug 一次直达 accepted（服务端一次提交完成）
 *   - 截图附件 base64 统一映射为 dataBase64 落盘，可经附件端点回读（image/png）
 *   - 讨论单返回 kind discussion：ASK 序列号创建成功
 * 单号：REQ-20261007-001
 */
async function submitNewItemFlows() {
  const environment = await bootBoardActionEnvironment();
  try {
    const items = environment.exports.items;
    const components = createComponents();

    const plain = await items.submitNewItem(components, {
      type: 'req', title: '普通创建的需求', description: '## 描述\n正文', attachments: [],
    });
    assert.equal(plain.kind, 'item', '需求创建应返回 item 形态');
    assert.equal(plain.accepted, false, '普通创建不携带 accept 标记');
    const reqs = readRequirements(environment);
    assert.equal(reqs.length, 1, '应恰好落盘一条需求');
    assert.equal(reqs[0].status, 'submitted', '普通创建应为待接受状态');

    await items.submitNewItem(components, {
      type: 'bug', title: '创建并接受的 Bug', description: '## 现象\n崩溃', attachments: [],
    }, { accept: true });
    const statusDir = `${PROJECT_ROOT}/agent-team-board/runtime/status`;
    const statuses = environment.fs.listDir(statusDir).sort()
      .map((name) => JSON.parse(environment.fs.readTextFile(`${statusDir}/${name}`)));
    assert.equal(statuses.find((it) => it.type === 'bug')?.status, 'accepted', '创建并接受应一次直达 accepted');

    const withShot = await items.submitNewItem(components, {
      type: 'req', title: '带截图的需求', description: '## 描述\n截图',
      attachments: [{ name: 'shot.png', base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==' }],
    });
    assert.equal(withShot.kind, 'item', '带截图创建应成功');
    const att = await items.loadItemAttachment(components, withShot.item.id, 'shot.png');
    assert.equal(att.contentType, 'image/png', '截图应以 image/png 回读');

    const ask = await items.submitNewItem(components, {
      type: 'ask', title: '开放式讨论', description: '讨论背景', attachments: [],
    });
    assert.equal(ask.kind, 'discussion', '讨论单应返回 discussion 形态');
    assert.match(String(ask.discussion.id), /^ASK-/, '讨论单应使用 ASK 序列号');
    console.log('✓ 新建条目：普通/创建并接受/截图映射/讨论单四条链路正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：状态流转与撤销映射（业务口径：postTransition + undoTargetFor）。
 * 输入：创建一条需求；沿合法边流转（submitted → accepted → planned）；探测全部撤销映射；
 *   再以非法边（planned 直达 done）触发拒绝。
 * 预期：
 *   - 合法流转生效并可在看板读回状态
 *   - undoTargetFor 覆盖五个可撤销目标；未知目标无映射
 *   - 非法流转抛错（服务端状态机拒绝）
 * 单号：REQ-20261007-001
 */
async function transitionAndUndoMap() {
  const environment = await bootBoardActionEnvironment();
  try {
    const items = environment.exports.items;
    const components = createComponents();
    const created = await items.submitNewItem(components, { type: 'req', title: '流转样本', description: '', attachments: [] });
    const id = created.item.id;

    const statusOf = async () => {
      const boardData = await environment.exports.board.loadBoard(components);
      return boardData.items.find((it) => it.id === id)?.status;
    };

    await items.postTransition(components, id, 'accepted');
    assert.equal(await statusOf(), 'accepted', '流转 submitted → accepted 应生效');
    await items.postTransition(components, id, 'planned');
    assert.equal(await statusOf(), 'planned', '流转 accepted → planned 应生效');

    // 非法边：submitted 只能流转到 accepted，直达 done 被状态机拒绝
    const fresh = await items.submitNewItem(components, { type: 'req', title: '非法边样本', description: '', attachments: [] });
    await assert.rejects(
      () => items.postTransition(components, fresh.item.id, 'done'),
      (e) => String(e.message).length > 0,
      '非法流转（submitted → done）应被服务端状态机拒绝',
    );

    assert.equal(items.undoTargetFor('done'), 'in-progress', '撤销确认完成 = 驳回完成');
    assert.equal(items.undoTargetFor('in-progress'), 'done', '撤销驳回完成 = 重新确认完成');
    assert.equal(items.undoTargetFor('accepted'), 'submitted', '撤销接受 = 驳回接受');
    assert.equal(items.undoTargetFor('submitted'), 'accepted', '撤销驳回接受 = 重新接受');
    assert.equal(items.undoTargetFor('planned'), 'accepted', '撤销移入计划 = 移出计划');
    assert.equal(items.undoTargetFor('ask'), null, '未知目标无撤销映射');
    console.log('✓ 状态流转与撤销映射：合法边生效、映射覆盖五个目标、非法边拒绝');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：批量流转四域（业务口径：acceptItems / moveToPlanItems / removeFromPlanItems /
 *   rejectToSubmittedItems）——含 single 撤销、资格去重与切换项目身份守卫中止。
 * 输入：创建三条需求；批量接受（含重复 id）、single 接受、批量移入计划、移出计划（single）、
 *   批量驳回；竞态用例在第二次控件同步回调中替换批量桶（模拟切换项目）。
 * 预期：
 *   - 批量接受完成消息计数正确，重复 id 去重只发一次请求；无资格条目被过滤
 *   - single 成功消息附撤销 action（undoTo 指向反向边）
 *   - 移入计划 / 移出计划 / 驳回链路状态按域正确流转，完成刷新回调驱动
 *   - 竞态：批量桶被替换后停止尚未发送的请求（status POST 流水不再增长）
 * 单号：REQ-20261007-001
 */
async function batchTransitions() {
  const environment = await bootBoardActionEnvironment();
  try {
    const items = environment.exports.items;
    const state = {
      project: PROJECT_ROOT, drawer: {},
      acceptance: { selected: new Set(), pending: false, message: '', failures: [] },
      plan: { selected: new Set(), pending: false, message: '', failures: [] },
      impl: { selected: new Set(), pending: false, message: '', failures: [] },
      reject: { selected: new Set(), pending: false, message: '', failures: [] },
    };
    const toasts = [];
    const calls = { syncAcceptance: 0, syncPlan: 0, poll: 0 };
    const components = batchTestComponents(items, environment.exports.board, state, toasts, calls);
    const mk = (title) => items.submitNewItem(components, { type: 'req', title, description: '', attachments: [] });
    const a = await mk('批量样本一');
    const b = await mk('批量样本二');
    const c = await mk('批量样本三');
    await components.refresh();

    const statusPosts = () => environment.http.requests.filter(
      (r) => r.method === 'POST' && /\/api\/item\/[^/]+\/status/.test(r.path)).length;

    // 批量接受：重复 id 去重 + 完成计数（资格候选按批前快照，无资格静默过滤）
    await items.acceptItems(components, [a.item.id, a.item.id, b.item.id]);
    await components.refresh();
    assert.deepEqual(
      [...components.candidates.acceptance().map((it) => it.id)], [c.item.id],
      '批量接受后仅第三条仍待接受',
    );
    const doneToast = toasts.find((t) => /接受完成/.test(t.msg));
    assert.match(doneToast.msg, /成功 2 条，失败 0 条/, '批量接受完成消息计数正确（去重后）');
    assert.equal(doneToast.action, undefined, '批量成功不附撤销');
    assert.equal(statusPosts(), 2, '重复 id 应去重只发一次请求');

    // single 接受：成功消息附撤销（驳回接受）
    await items.acceptItems(components, [c.item.id], { single: true });
    await components.refresh();
    const singleToast = toasts.at(-1);
    assert.equal(singleToast.msg, `✓ ${c.item.id} 已接受`, 'single 成功消息口径');
    assert.deepEqual(singleToast.action, { id: c.item.id, undoTo: 'submitted' }, 'single 成功附撤销（驳回接受）');
    const pollsAfterSingle = calls.poll;

    // 批量移入计划：三条全部 accepted → planned
    await items.moveToPlanItems(components, [a.item.id, b.item.id, c.item.id]);
    await components.refresh();
    assert.deepEqual(
      [...components.candidates.impl().map((it) => it.id)].sort(), [a.item.id, b.item.id, c.item.id].sort(),
      '批量移入计划应覆盖三条',
    );
    assert.ok(toasts.some((t) => /移入计划完成：成功 3 条/.test(t.msg)), '移入计划完成消息计数');
    assert.ok(calls.poll > pollsAfterSingle, '完成后应驱动刷新回调');
    assert.equal(state.plan.pending, false, '完成后防重入标记复位');

    // 移出计划（single）：撤销 = 重新移入计划
    await items.removeFromPlanItems(components, [a.item.id], { single: true });
    await components.refresh();
    const unplanToast = toasts.at(-1);
    assert.equal(unplanToast.msg, `✓ ${a.item.id} 已移出计划`, '移出计划 single 消息口径');
    assert.deepEqual(unplanToast.action, { id: a.item.id, undoTo: 'planned' }, '移出计划撤销 = 重新移入计划');

    // 批量移出计划（剩余两条）→ 全部回到已接受；随后批量驳回待接受（资格 = 已接受）→ 全部 submitted
    await items.removeFromPlanItems(components, [b.item.id, c.item.id]);
    await components.refresh();
    const backToAccepted = [...components.candidates.plan().map((it) => it.id)].sort();
    assert.deepEqual(
      backToAccepted, [a.item.id, b.item.id, c.item.id].sort(),
      `批量移出后全部回到已接受（实际：${backToAccepted.join('、') || '空'}；impl 剩：${[...components.candidates.impl().map((it) => it.id)].join('、') || '空'}）`,
    );
    assert.ok(toasts.some((t) => /移出计划完成：成功 2 条，失败 0 条$/.test(t.msg)), '移出计划完成消息计数（无开发中附注）');
    await items.rejectToSubmittedItems(components, [a.item.id, b.item.id, c.item.id]);
    await components.refresh();
    const acceptedNow = [...components.candidates.acceptance().map((it) => it.id)].sort();
    assert.deepEqual(
      acceptedNow, [a.item.id, b.item.id, c.item.id].sort(),
      `批量驳回后全部回到待接受（实际：${acceptedNow.join('、') || '空'}）`,
    );
    assert.ok(toasts.some((t) => /驳回待接受完成：成功 3 条/.test(t.msg)), '驳回完成消息计数');

    // 竞态中止：第二次控件同步回调即替换批量桶（模拟切换项目），第二条请求不得发送
    const before = statusPosts();
    const d = await mk('竞态样本一');
    const e = await mk('竞态样本二');
    await components.refresh();
    const raceToasts = [];
    let syncCount = 0;
    const raceComponents = batchTestComponents(items, environment.exports.board, state, raceToasts, calls);
    raceComponents.sync = {
      acceptance: () => {
        syncCount += 1;
        if (syncCount >= 2) state.acceptance = { selected: new Set(), pending: false, message: '', failures: [] };
      },
      plan: () => {},
    };
    await raceComponents.refresh(); // 竞态替身需要自己的看板快照（否则资格为空静默返回）
    await items.acceptItems(raceComponents, [d.item.id, e.item.id]);
    const delta = statusPosts() - before;
    assert.equal(delta, 1, `批量桶被替换后停止尚未发送的请求（第二条不发送；实际 status POST 增量：${delta}）`);
    assert.deepEqual([...raceToasts], [], '竞态中止不经完成通知（与原实现一致静默返回）');
    console.log('✓ 批量流转四域：去重/single 撤销/完成计数/竞态中止全链路正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：条目详情与删除（业务口径：loadDrawerItem + deleteItemFlow）。
 * 输入：创建一条需求；加载进抽屉状态；随后删除并复核留痕与看板；再删一次触发拒绝。
 * 预期：
 *   - 加载返回载荷并写入抽屉状态（state.drawer.item）
 *   - 删除返回 gitCommit 留痕反馈（committed 含提交短号），看板不再含该条目
 *   - 删除不存在条目抛错
 * 单号：REQ-20261007-001
 */
async function drawerLoadAndDelete() {
  const environment = await bootBoardActionEnvironment();
  try {
    const items = environment.exports.items;
    const state = { project: PROJECT_ROOT, drawer: {} }; // 详情业务要求状态容器带抽屉（契约）
    const components = { state };
    const created = await items.submitNewItem(components, { type: 'req', title: '详情样本', description: '', attachments: [] });
    const id = created.item.id;

    const item = await items.loadDrawerItem(components, id);
    assert.equal(item.id, id, '详情加载应返回条目载荷');
    assert.equal(state.drawer.item?.id, id, '载荷应写入抽屉状态');
    assert.equal(item.title, '详情样本', '标题应与创建一致');

    const gc = await items.deleteItemFlow(components, id);
    assert.equal(gc?.status, 'committed', '删除应产生同步提交留痕');
    assert.ok(gc.shortHash, '留痕应含提交短号');
    const boardData = await environment.exports.board.loadBoard(components);
    assert.equal(boardData.items.some((it) => it.id === id), false, '看板不应再含已删除条目');

    await assert.rejects(() => items.deleteItemFlow(components, id), (e) => String(e.message).length > 0, '删除不存在条目应抛错');
    console.log('✓ 条目详情与删除：加载写入抽屉、删除留痕、重复删除拒绝');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：批量域边界路径（自 plan-batch-move / selection-lane-scope View 用例移植）。
 * 输入：已接受单若干；分别以「无可移入条目」「并发第二次调用（pending 防重入）」
 *   「服务端拒绝（非法边）」三种边界驱动批量域。
 * 预期：
 *   - 无资格候选 → 静默过滤后空选，emptyNotice toast（没有可移入计划的已接受条目），零请求
 *   - pending 期间第二次调用直接返回（不发请求、不重置计数），首条完成后才可再次发起
 *   - 单条被服务端状态机拒绝 → 进 failures（含服务端 error 文案）、失败单保留勾选、
 *     成功单移出勾选，完成消息分列成功 / 失败计数
 * 单号：REQ-20260908-018 / REQ-20260910-011 / REQ-20260908-027（移植自 View 用例 U5/U6/U7、S5 口径）
 */
async function batchEdgePaths() {
  const environment = await bootBoardActionEnvironment();
  try {
    const items = environment.exports.items;
    const state = {
      project: PROJECT_ROOT, drawer: {},
      acceptance: { selected: new Set(), pending: false, message: '', failures: [] },
      plan: { selected: new Set(), pending: false, message: '', failures: [] },
      impl: { selected: new Set(), pending: false, message: '', failures: [] },
      reject: { selected: new Set(), pending: false, message: '', failures: [] },
    };
    const toasts = [];
    const calls = { syncAcceptance: 0, syncPlan: 0, poll: 0 };
    const components = batchTestComponents(items, environment.exports.board, state, toasts, calls);
    const mk = (title) => items.submitNewItem(components, { type: 'req', title, description: '', attachments: [] });
    const a = await mk('边界样本一');
    const b = await mk('边界样本二');
    await items.postTransition(components, a.item.id, 'accepted');
    await items.postTransition(components, b.item.id, 'accepted');
    await components.refresh();
    const statusPosts = () => environment.http.requests.filter(
      (r) => r.method === 'POST' && /\/api\/item\/[^/]+\/status/.test(r.path)).length;

    // 无资格：候选全部被资格过滤 → emptyNotice 文案、零请求
    const beforeEmpty = statusPosts();
    await items.moveToPlanItems(components, []);
    assert.equal(statusPosts() - beforeEmpty, 0, '空候选不得发起流转');
    assert.ok(
      toasts.some((t) => /没有可移入计划的已接受条目/.test(t.msg) && t.isErr),
      '无资格应给出 emptyNotice 错误提示（plan 域口径）',
    );

    // pending 防重入：首条在途时第二次调用直接返回，不追加请求
    state.acceptance.selected = new Set([a.item.id, b.item.id]);
    await items.acceptItems(components, [a.item.id]); // 建立已接受档两单
    await components.refresh();
    state.plan.selected = new Set([a.item.id, b.item.id]);
    const beforePending = statusPosts();
    const first = items.moveToPlanItems(components, [a.item.id, b.item.id]);
    const second = items.moveToPlanItems(components, [a.item.id]);
    assert.equal(await second, undefined, 'pending 期间第二次调用应直接返回');
    await first;
    assert.equal(statusPosts() - beforePending, 2, '防重入不吞首条请求（两单各一次）');

    // 失败路径：候选快照过期（快照仍 submitted，服务端已 accepted）→ 服务端状态机拒绝进失败清单
    const c = await mk('失败路径样本');
    await components.refresh(); // 快照纳入 c（submitted）；随后服务端单方面流转，快照保持过期
    await items.postTransition(components, c.item.id, 'accepted'); // 服务端已流转，快照不刷新
    state.acceptance.selected = new Set([c.item.id]);
    const beforeFail = statusPosts();
    await items.acceptItems(components, [c.item.id]); // submitted → accepted 在服务端已是同态，拒绝
    assert.equal(statusPosts() - beforeFail, 1, '失败路径应实际尝试流转');
    assert.equal(state.acceptance.failures.length, 1, '被拒单应进失败清单');
    assert.equal(state.acceptance.failures[0].id, c.item.id, '失败清单应含被拒单号');
    assert.ok(String(state.acceptance.failures[0].error).length > 0, '失败清单应携带服务端 error 文案');
    assert.equal(state.acceptance.selected.has(c.item.id), true, '失败单保留勾选便于重试');
    assert.match(state.acceptance.message, /失败 1 条/, '完成消息应分列失败计数');
    console.log('✓ 批量域边界：空候选 emptyNotice、pending 防重入、失败清单与勾选保留');
  } finally {
    await environment.dispose();
  }
}

await runCases([submitNewItemFlows, transitionAndUndoMap, batchTransitions, drawerLoadAndDelete, batchEdgePaths]);
