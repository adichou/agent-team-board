// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/app-orchestration-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, reply, plain, deferred } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：当前档选择与跨档选择相互隔离。
   * 输入：已接受和计划条目，各档已有选择；当前档操作中尝试取消。
   * 预期：全选只改变当前档，跨档选择保留；忙态不允许取消，空闲后可清当前档。
   * 单号：REQ-20261007-001
   */
  async function selectionRules() {
    const state = { reqFilter: 'accepted', search: { q: '' }, board: { items: [{ id: 'REQ-A', status: 'accepted' }, { id: 'REQ-B', status: 'planned' }] }, acceptance: { selected: new Set(['OLD']), pending: false }, plan: { selected: new Set(), pending: false }, impl: { selected: new Set(['REQ-B']), pending: false }, reject: { pending: false } };
    const f = await actionFixture({ domain: 'app', state, components: { syncAcceptance() {}, syncPlan() {}, syncImpl() {} } });
    try {
      f.action.selectOperable();
      assert.deepEqual([...state.plan.selected], ['REQ-A']);
      assert.deepEqual([...state.impl.selected], ['REQ-B'], '跨档选择保留');
      state.plan.pending = true;
      f.action.deselectOperable();
      assert.deepEqual([...state.plan.selected], ['REQ-A'], '进行中不允许取消');
      state.plan.pending = false;
      f.action.deselectOperable();
      assert.equal(state.plan.selected.size, 0);
      assert.deepEqual([...state.impl.selected], ['REQ-B']);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：项目初始化前先校验路径并执行预检。
   * 输入：初始化模式，无预检结果；先提交相对路径，再提交带空白的绝对路径。
   * 预期：相对路径零请求；绝对路径归一并仅预检一次，不初始化项目，预检忙态最终释放。
   * 单号：REQ-20261007-001
   */
  async function previewBeforeInit() {
    const projPanel = { mode: 'init', busy: false, preview: null };
    const events = [];
    const f = await actionFixture({ domain: 'app', initialized:false, state: { project: '/p' }, components: { projPanel, projectComponents: () => ({ state: { project: '/p' } }), projSetBusy: (busy) => events.push(busy), projNotice: (...args) => events.push(args), showProjTarget: (text) => events.push(text), focusProjPath() {} }, routes: {} });
    try {
      await f.action.submitProjForm('relative');
      assert.equal(f.requests.length, 0, '相对路径须在 action 校验');
      await f.action.submitProjForm(' /p ');
      assert.deepEqual(plain(projPanel.preview), { input: '/p', root: '/p', wouldWrite: '/p/agent-team-board' });
      assert.equal(f.requests.length, 1, '预检不初始化项目');
      assert.deepEqual(events.filter((e) => typeof e === 'boolean'), [true, false]);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：迟到条目策略不回填另一个抽屉。
   * 输入：REQ-A 策略请求延迟，响应前打开 REQ-B 抽屉。
   * 预期：旧响应不写新抽屉依赖，也不触发策略展示。
   * 单号：REQ-20261007-001
   */
  async function latePolicyDoesNotReplaceDrawer() {
    const gate = deferred();
    const drawer = { id: 'REQ-A', depsFetched: false };
    const state = { project: '/p', drawer, codex: { models: null } };
    const applied = [];
    const f = await actionFixture({ domain: 'app', state, components: { showItemPolicy: (p) => applied.push(p) }, routes: {} });
    try {
      const item=f.exports.core.createItem('/p/agent-team-board',{type:'requirement',title:'策略',by:'test'});
      drawer.id=item.id;f.routes[`GET /api/item/${item.id}/policy`]={phase:'response',wait:gate.promise};
      const pending = f.action.loadItemPolicy(item.id);
      await f.until(() => f.requests.length === 1);
      state.drawer = { id: 'REQ-B', depsFetched: false };
      gate.resolve();
      await pending;
      assert.equal(state.drawer.deps, undefined);
      assert.equal(applied.length, 0, '迟到读取不得回填新抽屉');
    } finally { await f.dispose(); }
  },
]);
