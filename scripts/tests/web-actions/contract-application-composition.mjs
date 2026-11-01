// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/application-composition.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
const uiNames = JSON.parse(fs.readFileSync(new URL('../lib/application-ui-ports.json', import.meta.url), 'utf8'));
import { actionFixture } from '../lib/action-fixture.mjs';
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
