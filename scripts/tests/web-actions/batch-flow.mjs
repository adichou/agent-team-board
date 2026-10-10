// 任务模块域业务用例（web-actions）：批量开发轮生命周期（收敛 / 建轮 / 暂停 / 终止）/
// 批量完善轮生命周期 / 发布文档 AI 总结与翻译收敛。启动复制提示词、确认框与面板渲染归 View。
import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  runCases,
} from './utils.mjs';

const PROJECT_ROOT = '/mock/project';

// 任务模块收敛组件替身：批量开发（batchData/batchSig）、批量完善（refine）、AI 总结翻译
// （summary/translate）状态容器 + 渲染回调计数。
function createTaskComponents(overrides = {}) {
  const state = {
    project: PROJECT_ROOT,
    batchData: null,
    batchSig: '',
    refine: { data: null, sig: '' },
    summary: { data: null, sig: '' },
    translate: { data: null, sig: '' },
  };
  const calls = { renderBatchDrawer: 0 };
  return Object.assign({ state, renderBatchDrawer: () => { calls.renderBatchDrawer += 1; }, calls }, overrides);
}

// 造一条已计划候选：新建需求 → 人工接受 → 移入计划（复用条目域业务 action，真实服务端链路）。
async function seedPlannedCandidate(items, state, index) {
  const created = await items.submitNewItem({ state }, {
    type: 'req', title: `开发候选${index}`, description: `候选${index}描述`, attachments: [],
  }, { accept: true });
  const id = created.item.id;
  await items.postTransition({ state }, id, 'planned');
  return id;
}

// 造一条已接受候选（批量完善候选口径）。
async function seedAcceptedCandidate(items, state, index) {
  const created = await items.submitNewItem({ state }, {
    type: 'req', title: `完善候选${index}`, description: `完善候选${index}描述`, attachments: [],
  }, { accept: true });
  return created.item.id;
}

/**
 * 场景：批量开发轮生命周期（业务口径：refreshBatchData / createBatchFlow / pauseBatchFlow / abortBatchFlow）。
 * 输入：空世界收敛两次 → 造已计划候选 → 建轮 → 收敛 → 暂停 → 终止 → 收敛。
 * 预期：
 *   - 空世界首刷收敛（changed true + 渲染一次），二刷签名未变不重绘
 *   - 建轮返回 created + 提示词；收敛后 batchData.batch 出现
 *   - 暂停后 pauseRequested 生效；终止后轮进入终止态；两次收敛签名变化均触发重绘
 * 单号：REQ-20260908-026 / REQ-20260913-003
 */
async function devBatchLifecycle() {
  const environment = await bootBoardActionEnvironment();
  try {
    const batch = environment.exports.batch;
    const items = environment.exports.items;
    const components = createTaskComponents();

    let r = await batch.refreshBatchData(components);
    assert.equal(r.changed, true, '首刷应视为变化（收敛初始面板）');
    assert.equal(components.calls.renderBatchDrawer, 1, '首刷应渲染一次');
    r = await batch.refreshBatchData(components);
    assert.equal(r.changed, false, '二刷签名未变不得重绘');
    assert.equal(components.calls.renderBatchDrawer, 1, '二刷不得驱动渲染');

    const id = await seedPlannedCandidate(items, components.state, 1);
    assert.match(id, /^REQ-\d{8}-001$/, '首个候选条目号应为当日 REQ 序列首号');

    const created = await batch.createBatchFlow(components);
    assert.equal(created.created, true, '建轮应成功');
    // REQ-20260913-003 队列领单：主调度提示词不列条目编号（按已计划队列实时领取），
    // 以实时候选计数与提示词口径为断言
    assert.equal(created.counts.candidates, 1, '建轮实时候选应为已计划候选（不冻结）');
    assert.match(String(created.prompt || ''), /已计划/, '提示词应为已计划队列领单口径');

    r = await batch.refreshBatchData(components);
    assert.equal(r.changed, true, '建轮后收敛应触发重绘');
    assert.ok(components.state.batchData.batch, '收敛后应有当前轮账本');
    assert.equal(components.state.batchData.batch.status, 'prepared', '新建轮应为待启动（Agent 领取后进入执行）');

    await batch.pauseBatchFlow(components, true);
    await batch.refreshBatchData(components);
    assert.equal(components.state.batchData.batch.pauseRequested, true, '暂停应写入 pauseRequested');
    await batch.pauseBatchFlow(components, false);
    await batch.refreshBatchData(components);
    assert.equal(components.state.batchData.batch.pauseRequested, false, '恢复应清除 pauseRequested');

    const aborted = await batch.abortBatchFlow(components);
    await batch.refreshBatchData(components);
    assert.match(String(aborted.notice || ''), /./, '终止应返回说明');
    assert.notEqual(components.state.batchData.batch.status, 'running', '终止后轮不应仍为运行态');
    console.log('✓ 批量开发轮生命周期：收敛 / 建轮 / 暂停恢复 / 终止');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：批量完善轮生命周期（业务口径：refreshRefineData / createRefineBatchFlow / abortRefineFlow）。
 * 输入：造已接受候选 → 建轮 → 收敛（候选拼装 + 签名）→ 终止。
 * 预期：
 *   - 建轮返回 created + 提示词；收敛后 refine.data.batch 出现、candidates 拼装为数组
 *   - 二刷签名未变不重绘；终止后轮退出运行态
 * 单号：REQ-20260908-026 / REQ-20260922-004
 */
async function refineBatchLifecycle() {
  const environment = await bootBoardActionEnvironment();
  try {
    const refine = environment.exports.refine;
    const items = environment.exports.items;
    const components = createTaskComponents();

    await seedAcceptedCandidate(items, components.state, 1);
    const created = await refine.createRefineBatchFlow(components);
    assert.equal(created.created, true, '完善建轮应成功');
    // REQ-20260913-003 建轮不冻结候选：账本缺省 seed 为空、领取时实时读取已接受未完善队列，
    // 故建轮后实时候选仍为 1（领取后才消费）；REQ-20260909-011 提示词通用化不列编号
    assert.equal(created.counts.candidates, 1, '建轮后实时候选应仍可见（不冻结口径）');
    assert.match(String(created.prompt || ''), /完善/, '提示词应为批量完善口径');

    let r = await refine.refreshRefineData(components);
    assert.equal(r.changed, true, '首刷应视为变化');
    assert.ok(components.state.refine.data.batch, '收敛后应有完善轮账本');
    assert.deepEqual(Array.isArray(components.state.refine.data.candidates), true, '候选应拼装为数组');
    // 建轮缺省 seed 为空（REQ-20260913-003），首次收敛核对会实时吸收已接受候选进本轮冻结队列
    // （checkRefineBatch → absorbNewRefineCandidates），二刷载荷随之变化属真实服务端状态迁移
    r = await refine.refreshRefineData(components);
    assert.equal(r.changed, true, '二刷应吸收建轮候选入本轮队列（签名随载荷变化）');
    r = await refine.refreshRefineData(components);
    assert.equal(r.changed, false, '三刷签名未变不得重绘');
    assert.equal(components.calls.renderBatchDrawer, 2, '吸收后收敛稳定，不再重绘');

    await refine.abortRefineFlow(components);
    await refine.refreshRefineData(components);
    assert.notEqual(components.state.refine.data.batch.status, 'running', '终止后轮不应仍为运行态');
    console.log('✓ 批量完善轮生命周期：建轮 / 收敛拼装 / 终止');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：发布文档 AI 总结 / 翻译收敛（业务口径：refreshDocsSummaryData / refreshDocsTranslateData）。
 * 输入：空世界各收敛两次。
 * 预期：
 *   - 首刷收敛（changed true + 渲染一次）；二刷签名未变不重绘
 *   - 载荷收敛进 state.summary / state.translate（面板只读展示消费）
 * 单号：REQ-20260921-008
 */
async function docsConverge() {
  const environment = await bootBoardActionEnvironment();
  try {
    const release = environment.exports.release;
    const components = createTaskComponents();

    let r = await release.refreshDocsSummaryData(components);
    assert.equal(r.changed, true, '总结首刷应视为变化');
    assert.equal(components.state.summary.data, r.data, '总结载荷应收敛进 state.summary');
    r = await release.refreshDocsSummaryData(components);
    assert.equal(r.changed, false, '总结二刷签名未变不得重绘');
    assert.equal(components.calls.renderBatchDrawer, 1, '总结仅首刷渲染一次');

    r = await release.refreshDocsTranslateData(components);
    assert.equal(r.changed, true, '翻译首刷应视为变化');
    assert.equal(components.state.translate.data, r.data, '翻译载荷应收敛进 state.translate');
    r = await release.refreshDocsTranslateData(components);
    assert.equal(r.changed, false, '翻译二刷签名未变不得重绘');
    assert.equal(components.calls.renderBatchDrawer, 2, '翻译仅其首刷追加渲染一次');
    console.log('✓ AI 总结 / 翻译收敛：签名口径与载荷落位正确');
  } finally {
    await environment.dispose();
  }
}

runCases([
  devBatchLifecycle,
  refineBatchLifecycle,
  docsConverge,
]).catch((e) => {
  console.error(e);
  process.exit(1);
});
