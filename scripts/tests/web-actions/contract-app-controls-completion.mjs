// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/app-controls-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, deferred, plain } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：模块搜索防抖与 Enter 立即执行互不重复。
   * 输入：250 毫秒假时钟，输入后在 249 毫秒按 Enter，再修改全局搜索词。
   * 预期：249 毫秒不执行；Enter 执行一次并取消旧计时器；全局搜索在 250 毫秒后归一并重绘。
   * 单号：REQ-20261007-001
   */
  async function searchSchedulingUsesDelayAndEnterCancelsIt() {
    const state = { search: { timer: null }, global: { q: '', qTimer: null } };
    const events = [];
    const f = await actionFixture({ domain: 'app', state, components: { SEARCH_DEBOUNCE_MS: 250, runSearch: () => events.push('search'), renderGlobalView: () => events.push('global') } });
    try {
      f.action.scheduleSearch('a');
      await f.clock.tickAsync(249);
      assert.deepEqual(events, []);
      f.action.scheduleSearch('ab', true);
      assert.deepEqual(events, ['search']);
      await f.clock.tickAsync(1);
      assert.deepEqual(events, ['search'], 'Enter 清除旧防抖，不重复搜索');
      f.action.setGlobalQuery(' 匹配 ');
      assert.equal(state.global.q, '');
      await f.clock.tickAsync(250);
      assert.equal(state.global.q, '匹配');
      assert.deepEqual(events, ['search', 'global']);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：条目展示模型保持状态和类型语义。
   * 输入：五种需求状态且已有完成上报，以及 Bug 类型。
   * 预期：提交、接受、计划标志对应状态；开发与完成显示提交信息，已完成不显示待测试，Bug 不视为需求。
   * 单号：REQ-20261007-001
   */
  async function itemVisibilityRulesRetainStatusAndTypeMeaning() {
    const f = await actionFixture({ domain: 'app' });
    try {
      for (const status of ['submitted', 'accepted', 'planned', 'in-progress', 'done']) {
        const m = f.action.itemPresentation({ status, type: 'requirement', agentCompletedAt: 'now' });
        assert.equal(m.submitted, status === 'submitted');
        assert.equal(m.accepted, status === 'accepted');
        assert.equal(m.planned, status === 'planned');
        assert.equal(m.commitVisible, status === 'done' || status === 'in-progress');
        assert.equal(m.testFlag, status !== 'done');
        assert.equal(m.isRequirement, true);
      }
      assert.equal(f.action.itemPresentation({ type: 'bug' }).isRequirement, false);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：取消停止执行确认不产生请求。
   * 输入：当前项目存在，危险确认返回取消。
   * 预期：停止 action 不调用服务端 API。
   * 单号：REQ-20261007-001
   */
  async function stopCancellationMakesNoRequest() {
    const f = await actionFixture({ domain: 'app', state: { project: '/p', codex: {} }, components: { uiConfirm: async () => false } });
    try { await f.action.stopCodex(); assert.equal(f.requests.length, 0); } finally { await f.dispose(); }
  },
  /**
   * 场景：续接必须绑定当前执行且失败后保留重试目标。
   * 输入：无详情执行，再设置 RUN-A；续接接口返回失败。
   * 预期：无执行不请求；请求载荷只带 RUN-A，失败后原执行仍保留。
   * 单号：REQ-20261007-001
   */
  async function currentRunIsRequiredAndBoundToResume() {
    const state = { project: '/p', codex: { detail: null } };
    const f = await actionFixture({ domain: 'app', state, routes: {} });
    try {
      await f.action.resumeCodex();
      assert.equal(f.requests.length, 0);
      state.codex.detail = { runId: 'RUN-A' };
      await f.action.resumeCodex();
      assert.deepEqual(f.requests[0].body, { runId: 'RUN-A' });
      assert.equal(state.codex.detail.runId, 'RUN-A', '失败保留当前执行供重试');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：模型验证防重复并隔离切换后的项目。
   * 输入：显式模型与强度带空白，验证响应延迟，期间重复验证并切换项目。
   * 预期：只请求一次且载荷去空白；迟到响应释放旧忙态，不写新项目结果或修改新项目按钮。
   * 单号：REQ-20261007-001
   */
  async function probeSingleFlightAndProjectIsolation() {
    const gate = deferred(), events = [];
    const old = { probing: false }, state = { project: '/p', codex: old };
    const f = await actionFixture({ domain: 'app', state, components: { paintProbeBusy: (busy) => events.push(busy) }, routes: { 'POST /api/dispatch/preflight/model': {phase:'request',wait:gate.promise} } });
    try {
      const pending = f.action.probeModel({ mode: 'explicit', modelId: ' m ', reasoningEffort: ' high ' });
      await f.action.probeModel({ mode: 'inherit' });
      assert.equal(f.requests.length, 1, '验证中重复点击不再请求');
      assert.deepEqual(f.requests[0].body, { modelSelection: { mode: 'explicit', modelId: 'm', reasoningEffort: 'high' } });
      state.project = '/new'; state.codex = { probing: false };
      gate.resolve(); await pending;
      assert.equal(old.probing, false);
      assert.equal(state.codex.modelProbe, undefined);
      assert.deepEqual(events, [true], '迟到响应不得改新项目按钮或查询新项目设置');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：任务设置保存失败保留原配置并恢复控件。
   * 输入：原设置关闭自动计划，提交开启，接口返回不可写。
   * 预期：发送开启载荷但不覆盖旧设置；忙态先开启后释放，反馈说明草稿已保留。
   * 单号：REQ-20261007-001
   */
  async function settingsFailureRetainsDraftAndRestoresBusy() {
    const state = { project: '/p', tasks: { settings: { refine: { autoPlanAfterDone: false } } } }, statuses = [], busy = [];
    const f = await actionFixture({ domain: 'app', state, routes: { 'POST /api/tasks/settings': reply({ error: '不可写' }, 500) } });
    try {
      await f.action.saveTaskSettings(true, (s) => statuses.push(s), (b) => busy.push(b));
      assert.deepEqual(f.requests[0].body, { refine: { autoPlanAfterDone: true } });
      assert.equal(state.tasks.settings.refine.autoPlanAfterDone, false);
      assert.deepEqual(busy, [true, false]);
      assert.match(statuses[0], /不可写.*草稿已保留/);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：可见条目取搜索命中与当前档的交集。
   * 输入：已接受档，搜索只命中 A，看板另含同档 B 与计划条目 C。
   * 预期：可见列表仅返回 A。
   * 单号：REQ-20261007-001
   */
  async function selectedVisibleItemsRespectBothSearchAndLane() {
    const state = { reqFilter: 'accepted', reqSort: 'created-desc', search: { q: 'match', res: { items: [{ id: 'A' }] }, resQ: 'match' }, board: { items: [{ id: 'A', status: 'accepted' }, { id: 'B', status: 'accepted' }, { id: 'C', status: 'planned' }] } };
    const f = await actionFixture({ domain: 'app', state });
    try { assert.deepEqual(plain(f.action.visibleItems()).map((x) => x.id), ['A']); } finally { await f.dispose(); }
  },
]);
