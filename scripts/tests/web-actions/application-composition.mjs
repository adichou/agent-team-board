// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/application-composition.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
const uiNames = JSON.parse(fs.readFileSync(new URL('../lib/application-ui-ports.json', import.meta.url), 'utf8'));
import { actionFixture, reply, deferred } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';

// 仅替换 UI 能力；所有业务域和请求通道均加载实际生产模块。
function ports(state, overrides = {}) {
  const data = { state, projPanel: {}, editSide: {}, holdSide: {}, confirmSide: {}, homepageSettings: {}, releaseTargetSettings: {},
    VIEWS: ['status', 'runs', 'settings'], HIDDEN_VIEWS: new Set(['files', 'oncall', 'marketing', 'release']), HIDDEN_VIEW_LABEL: {},
    TASK_PANES: [{ key: 'overview' }, { key: 'queue' }, { key: 'prompt' }, { key: 'records' }], ...Object.fromEntries(uiNames.map(name => [name, () => {}])), ...overrides };
  return data;
}
await runCases([
  /**
   * 场景：应用装配不请求且稳定持有闭包实例。
   * 输入：空状态与展示适配，重复取得业务域并启动、停止轮询。
   * 预期：共享面板代号初始化；四个有状态域实例稳定，重复启动只有一个计时器，停止后无计时器。
   * 单号：REQ-20261007-001
   */
  async function assemblyIsLazyAndStatefulDomainsAreStable() {
    const inputs = ports({});
    const f = await actionFixture({ domain: 'application', components: inputs });
    try {
      assert.equal(f.requests.length, 0, '装配不触发请求');
      assert.equal(inputs.confirmSide.seq, 0, '共享面板状态必须在业务读取请求代号前初始化');
      assert.equal(f.action.board, f.action.board, '轮询由同一业务实例持有');
      assert.equal(f.action.items, f.action.items);
      assert.equal(f.action.confirms, f.action.confirms);
      assert.equal(f.action.newForm, f.action.newForm, '新建防重复闭包不能重建');
      const serverTimers=f.clock.countTimers();
      f.action.board.startPolling(); f.action.board.startPolling();
      assert.equal(f.clock.countTimers(), serverTimers+1);
      f.action.board.stopPolling();
      assert.equal(f.clock.countTimers(), serverTimers);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：统一装配使用实际搜索域和当前原始输入。
   * 输入：项目 /p，输入带空白关键词，搜索接口成功。
   * 预期：仅一次搜索请求，关键词去空白并绑定项目，结果关键词同步收敛。
   * 单号：REQ-20261007-001
   */
  async function searchUsesRealDomainAndCurrentInput() {
    const state = { project: '/p', view: 'status', drawer: {}, reqFilter: 'submitted', search: { q: '', seq: 0 }, batch: {}, refine: {}, global: {}, banner: { layers: [] } };
    const f = await actionFixture({ domain: 'application', components: ports(state, { readSearchQuery: () => ' 关键字 ' }), routes: {} });
    try {
      await f.action.board.runSearch();
      assert.equal(f.requests.length, 1);
      assert.equal(f.requests[0].query.q, '关键字');
      assert.equal(f.requests[0].query.project, '/p');
      assert.equal(state.search.resQ, '关键字');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：统一新建工厂防重复并冻结请求项目。
   * 输入：旧项目新建响应延迟，重复提交后切换项目。
   * 预期：只创建一次且标题归一；请求仍绑定旧项目，迟到响应后释放新建忙态。
   * 单号：REQ-20261007-001
   */
  async function creationUsesOneFactoryAndFreezesRequestProject() {
    const gate = deferred(), state = { project: '/p', projectsState: 'ok', view: 'status', board: { initialized: true, items: [] }, drawer: {}, search: { q: '' }, newForm: { shots: [], busy: false } };
    const f = await actionFixture({ domain: 'application', components: ports(state), routes: { 'POST /api/new': {phase:'response',wait:gate.promise} } });
    try {
      const pending = f.action.app.submitNew({ type: 'req', title: ' 标题 ', description: ' 描述 ' });
      await f.until(() => f.requests.length === 1);
      await f.action.app.submitNew({ type: 'req', title: '重复', description: '' });
      assert.equal(f.requests.length, 1);
      assert.equal(f.requests[0].body.title, '标题');
      state.project = '/new';
      gate.resolve(); await pending;
      assert.equal(f.requests[0].query.project, '/p');
      assert.equal(state.newForm.busy, false);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：统一轮询显式连接业务域，不依赖 View 全局函数。
   * 输入：不加载 View，声明 board、holds、提交索引和派发待处理四条读取响应。
   * 预期：轮询从 board 开始，更新已初始化看板，共执行四条请求。
   * 单号：REQ-20261007-001
   */
  async function pollingUsesExplicitDependenciesWithoutViewGlobals() {
    const state = {}, f = await actionFixture({ domain: 'application', components: ports(state), routes: {} });
    try {
      f.action.app.initialize(); state.project = '/p';
      await f.action.board.poll();
      assert.equal(f.requests[0]?.path, '/api/board', '轮询不依赖 classic View 全局函数');
      assert.equal(state.board.initialized, true);
      assert.equal(f.requests.length, 4);
    } finally { await f.dispose(); }
  },
]);
