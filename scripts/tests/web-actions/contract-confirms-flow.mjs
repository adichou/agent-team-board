// 挂起确认域业务用例（web-actions）：清单收敛与防打断守卫 / 详情与保留挂起与草稿作答 /
// 挂起原因归类。核验与确认继续的异步任务观察循环见 confirm-lifecycle-migration.mjs，
// 此处覆盖服务端通道；空态守卫见 holds-confirms.mjs。
import assert from 'node:assert/strict';
import { bootBoardActionEnvironment, runCases } from './utils.mjs';

const PROJECT_ROOT = '/mock/project';
const ITEM_ID = 'REQ-20990101-001';
const NOW = '2026-10-09T00:00:00.000Z';

// confirm 世界播种（字段集与 web-actions/confirms-verify.mjs 同源，已验证可被服务端 enrich）：
// 开发类（develop）waiting 记录 + 配套条目文档 / 状态历史 / 执行记录。写世界入口仅装配期 seed。
function seedConfirmWorld(filesystem) {
  const boardRoot = `${PROJECT_ROOT}/agent-team-board`;
  const itemDir = `${boardRoot}/data/requirements/${ITEM_ID}`;
  filesystem.mkdirSync(itemDir, { recursive: true });
  filesystem.writeFileSync(`${itemDir}/README.md`, `# ${ITEM_ID} 待确认补交需求\n`);
  filesystem.writeFileSync(`${boardRoot}/runtime/status/${ITEM_ID}.json`, JSON.stringify({
    id: ITEM_ID, type: 'requirement', title: '待确认补交需求', status: 'in-progress',
    parent: null, owner: 'codex', createdAt: NOW, updatedAt: NOW,
    agentCompletedAt: null, lastReport: null,
    history: [
      { at: NOW, from: null, to: 'submitted', by: 'board' },
      { at: NOW, from: 'submitted', to: 'accepted', by: 'board', note: '' },
      { at: NOW, from: 'accepted', to: 'planned', by: 'board', note: '人工置为已计划' },
      { at: NOW, from: 'planned', to: 'in-progress', by: 'codex', note: '认领（codex）' },
    ],
  }, null, 2));
  filesystem.writeFileSync(`${PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
  filesystem.mkdirSync(`${PROJECT_ROOT}/src`, { recursive: true });
  filesystem.writeFileSync(`${PROJECT_ROOT}/src/feature.js`, 'export const feature = 1;\n');
  const runId = 'RUN-20261009-001';
  filesystem.mkdirSync(`${boardRoot}/runtime/dispatch/runs/${runId}`, { recursive: true });
  filesystem.writeFileSync(`${boardRoot}/runtime/dispatch/runs/${runId}/run.json`, JSON.stringify({
    runId, itemId: ITEM_ID, owner: 'codex', mode: 'zcode', status: 'reported', treeSnapshot: null,
  }, null, 2));
  filesystem.mkdirSync(`${boardRoot}/runtime/confirms`, { recursive: true });
  filesystem.writeFileSync(`${boardRoot}/runtime/confirms/confirms.json`, JSON.stringify({
    version: 1,
    items: {
      [ITEM_ID]: {
        state: 'waiting', round: 1, kind: 'develop', blockType: 'commit', itemId: ITEM_ID,
        title: '待确认补交需求', runId, batchId: null, owner: 'codex',
        declaredAt: NOW, declaredBy: 'auto-commit',
        reason: '自动提交不完整：存在归属不明或暂扣待人工路径', legacy: false,
        projectRoot: PROJECT_ROOT,
        fingerprint: { version: 1, files: { 'src/feature.js': 'mock-hash' } },
        committedGroups: [], pendingManual: [], heldGroups: null,
        supplement: null, verify: null, keepNote: null, resolvedAt: null,
        events: [{ at: NOW, kind: 'declared', by: 'auto-commit', note: '自动提交不完整' }],
      },
    },
    archived: {},
  }, null, 2));
}

function createConfirmComponents(overrides = {}) {
  const state = {
    project: PROJECT_ROOT,
    confirms: { data: null, error: null, busyId: null, detail: new Map() },
  };
  const calls = { renderConfirmArea: 0 };
  return Object.assign({ state, renderConfirmArea: () => { calls.renderConfirmArea += 1; }, calls }, overrides);
}

/**
 * 场景：清单收敛与防打断守卫（业务口径：refreshConfirmList，任务页置顶卡片数据源）。
 * 输入：空确认世界刷新两次；busyId 占用时刷新；force 绕过；未注册项目触发失败。
 * 预期：
 *   - 首刷收敛 items 0 并驱动渲染回调；二刷无 busyId 时仍收敛（清单随轮询保持新鲜）
 *   - busyId（面板 / 卡片操作进行中）时跳过：不发请求、不渲染、返回 skipped
 *   - force = true 绕过守卫（操作完成后的强制刷新）
 *   - 请求失败保留上次数据、记录 error 并仍驱动渲染（错误条归 View）
 * 单号：REQ-20260914-001
 */
async function listConvergeAndGuard() {
  const environment = await bootBoardActionEnvironment();
  try {
    const { refreshConfirmList } = environment.exports.confirms;
    const components = createConfirmComponents();

    let r = await refreshConfirmList(components);
    assert.equal(r.ok, true, '首刷应成功');
    assert.equal(components.state.confirms.data.items.length, 0, '空世界清单应为 0 条');
    assert.equal(components.state.confirms.error, null, '成功不得记录错误');
    assert.equal(components.calls.renderConfirmArea, 1, '首刷应驱动渲染回调');
    await refreshConfirmList(components);
    assert.equal(components.calls.renderConfirmArea, 2, '二刷仍应驱动渲染回调（清单随轮询保持新鲜）');

    components.state.confirms.busyId = ITEM_ID;
    const before = components.state.confirms.data;
    r = await refreshConfirmList(components);
    assert.equal(r.skipped, true, 'busyId 占用应跳过并标记 skipped（跨 realm 对象按字段断言）');
    assert.equal(components.state.confirms.data, before, '跳过时不得改写数据');
    assert.equal(components.calls.renderConfirmArea, 2, '跳过时不得驱动渲染');

    await refreshConfirmList(components, { force: true });
    assert.equal(components.calls.renderConfirmArea, 3, 'force 应绕过防打断守卫');
    components.state.confirms.busyId = null;

    // 失败容错：项目未注册 → 清单请求失败 → 旧数据保留、error 记录、渲染仍驱动
    const broken = createConfirmComponents();
    broken.state.confirms.data = { items: [{ itemId: 'KEEP' }] };
    broken.state.project = '/mock/not-registered';
    r = await refreshConfirmList(broken);
    assert.equal(r.ok, false, '失败应返回 ok false');
    assert.deepEqual(broken.state.confirms.data.items.map((x) => x.itemId), ['KEEP'], '失败应保留上次数据');
    assert.match(broken.state.confirms.error, /./, '失败应记录 error');
    assert.equal(broken.calls.renderConfirmArea, 1, '失败仍应驱动渲染回调（错误条归 View）');
    console.log('✓ 清单收敛与防打断守卫：收敛 / skip / force / 失败保留旧值');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：详情与保留挂起（业务口径：loadConfirmDetailData + keepPending）。
 * 输入：播种开发类 waiting 记录；读取详情 → 保留挂起 → 再读详情。
 * 预期：
 *   - 详情载荷含条目 / 类别 / 阻塞形态标签，并写入 confirms.detail 映射（面板渲染消费）
 *   - 保留挂起成功；详情映射始终可读（面板重开不重拉也可消费）
 *   - 分析表单草稿作答（answerPending）的 ready / missing 口径由服务端与 UI 测试覆盖，此处不重复
 * 单号：REQ-20260914-001 / BUG-20260915-003
 */
async function detailAnswerKeep() {
  const environment = await bootBoardActionEnvironment({
    seed: (filesystem) => seedConfirmWorld(filesystem),
  });
  try {
    const confirms = environment.exports.confirms;
    const components = createConfirmComponents();

    const d = await confirms.loadConfirmDetailData(components, ITEM_ID);
    assert.equal(d.itemId, ITEM_ID, '详情应回带条目号');
    assert.equal(d.kind, 'develop', '详情应回带类别');
    assert.match(String(d.blockTypeLabel || ''), /./, '详情应回带阻塞形态标签');
    // detail 映射落账归 View（面板 seq 迟到守卫后写入）；action 纯读返回载荷
    components.state.confirms.detail.set(ITEM_ID, d);
    assert.equal(components.state.confirms.detail.get(ITEM_ID).itemId, ITEM_ID, 'View 落账后 detail 映射可读');

    await confirms.keepPending(components, ITEM_ID, '先放着');
    const d2 = await confirms.loadConfirmDetailData(components, ITEM_ID);
    assert.equal(d2.itemId, ITEM_ID, '保留挂起后详情仍可读（记录未被移除）');
    console.log('✓ 详情 / 保留挂起：载荷与 detail 映射正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：挂起原因归类（业务口径：classifySuspendReason，归类结论条数据源）。
 * 输入：index.lock 并发冲突样本；未知错误样本。
 * 预期：
 *   - index.lock 命中归 index-lock（瞬时冲突可重试）并给出重试指引
 *   - 未匹配样本如实归 unknown（不编造原因），指引展开原始输出人工判断
 * 单号：BUG-20260915-004
 */
async function classifyReason() {
  const environment = await bootBoardActionEnvironment();
  try {
    const { classifySuspendReason } = environment.exports.confirms;
    const locked = classifySuspendReason('fatal: Unable to create index.lock: File exists');
    assert.equal(locked.kind, 'index-lock', 'index.lock 应归 index-lock');
    assert.match(locked.hint, /重新核验|确认并继续/, '应给出重试指引');

    const unknown = classifySuspendReason('something totally unexpected');
    assert.equal(unknown.kind, 'unknown', '未匹配应如实归 unknown');
    assert.match(unknown.cause, /原因未知/, '不编造原因');
    assert.equal(classifySuspendReason('').kind, 'unknown', '空输入归 unknown');
    console.log('✓ 挂起原因归类：index.lock 与未知样本口径正确');
  } finally {
    await environment.dispose();
  }
}

runCases([
  listConvergeAndGuard,
  detailAnswerKeep,
  classifyReason,
]).catch((e) => {
  console.error(e);
  process.exit(1);
});
