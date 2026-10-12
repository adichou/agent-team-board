// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/app-residual-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, plain } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：筛选更新、重绘和快照由 action 一次收敛。
   * 输入：当前为待接受档，依次切非法档与已接受档。
   * 预期：非法档不重绘；合法档先更新再重绘，保存的快照与新档一致。
   * 单号：REQ-20261007-001
   */
  async function filterChangeOwnsRenderAndSnapshot() {
    const state = { project: '/p', reqFilter: 'submitted', drawer: {}, search: { q: '' }, batch: { mode: 'develop', pane: 'overview' }, refine: { pane: 'overview' }, global: { open: false }, banner: { layers: [] } }, events = [];
    const f = await actionFixture({ domain: 'app', state, components: { renderBoard: () => events.push(state.reqFilter) } });
    try {
      f.action.changeRequirementFilter('invalid');
      assert.equal(events.length, 0);
      f.action.changeRequirementFilter('accepted');
      assert.equal(state.reqFilter, 'accepted');
      assert.deepEqual(events, ['accepted'], '先更新筛选，再重绘');
      const snapshot = f.exports.board.readViewSnapshot('/p');
      assert.equal(snapshot.reqFilter, 'accepted', '筛选档与重绘结果进入同一快照');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：排序切换归一非法值并触发刷新。
   * 输入：依次选择创建时间升序与非法排序。
   * 预期：合法排序保留，非法值回落更新时间降序；每次刷新读取更新后的排序。
   * 单号：REQ-20261007-001
   */
  async function sortChangeNormalizesAndPolls() {
    const state = { reqSort: null }, events = [];
    const f = await actionFixture({ domain: 'app', state, components: { poll: () => events.push(state.reqSort) } });
    try {
      f.action.changeRequirementSort('created-asc');
      assert.equal(state.reqSort, 'created-asc');
      f.action.changeRequirementSort('invalid');
      assert.equal(state.reqSort, 'updated-desc');
      assert.deepEqual(events, ['created-asc', state.reqSort]);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：自动计划只接受严格布尔值 true。
   * 输入：缺省设置、undefined、false、数字和字符串，再设 true、加载与错误状态。
   * 预期：仅 true 开启自动计划，其余关闭；加载和错误信息原样展示。
   * 单号：REQ-20261007-001
   */
  async function taskSettingsRetainStrictBooleanDefault() {
    const state = { tasks: { settings: null, loading: false, error: null } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      assert.equal(f.action.taskSettingsModel().autoPlan, false);
      for (const value of [undefined, false, 1, 'true']) assert.equal(f.action.taskSettingsModel({ refine: { autoPlanAfterDone: value } }).autoPlan, false);
      assert.equal(f.action.taskSettingsModel({ refine: { autoPlanAfterDone: true } }).autoPlan, true);
      state.tasks.loading = true; state.tasks.error = '读取失败';
      assert.equal(f.action.taskSettingsModel().loading, true);
      assert.equal(f.action.taskSettingsModel().error, '读取失败');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：侧拉面板默认值由 action 初始化且不覆盖草稿。
   * 输入：四个空面板容器，填入编辑草稿后重复装配。
   * 预期：项目默认初始化模式，编辑代号为 0，归属为空，挂起不忙；重复装配保留草稿。
   * 单号：REQ-20261007-001
   */
  async function panelDefaultsStayInActionAndPreserveDrafts() {
    const projPanel = {}, editSide = {}, confirmSide = {}, holdSide = {};
    const f = await actionFixture({ domain: 'app', components: { projPanel, editSide, confirmSide, holdSide } });
    try {
      assert.equal(projPanel.mode, 'init');
      assert.equal(editSide.seq, 0);
      assert.equal(confirmSide.attr.size, 0);
      assert.equal(holdSide.busy, false);
      editSide.origTitle = '草稿';
      f.exports.app.createAppActions({ editSide });
      assert.equal(editSide.origTitle, '草稿', '重复装配不能重置业务草稿');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：开发启动展示保留服务端统计与全队列。
   * 输入：服务端统计、两条计划任务和只匹配 B 的搜索词，随后移除统计。
   * 预期：统计不被搜索收窄；队列按创建顺序完整返回，搜索词归一；缺统计回落零值。
   * 单号：REQ-20261007-001
   */
  async function developmentStartUsesServerStatsAndWholeQueue() {
    const state = { search: { q: ' B ' }, batchData: { stats: { candidates: 4, blocked: 2 } }, board: { items: [{ id: 'B', title: 'b', createdAt: '2', status: 'planned' }, { id: 'A', title: 'a', createdAt: '1', status: 'planned' }] } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      const m = f.action.developmentStartModel();
      assert.deepEqual(plain(m.stats), { candidates: 4, blocked: 2 });
      assert.deepEqual(plain(m.queue).map(it => it.id), ['A', 'B']);
      assert.equal(m.query, 'b');
      state.batchData = {};
      assert.deepEqual(plain(f.action.developmentStartModel().stats), { candidates: 0, blocked: 0 });
    } finally { await f.dispose(); }
  },
  /**
   * 场景：项目预检阶段决定创建资格与提交文案。
   * 输入：注册表加载中、预检完成、导入模式、加载成功与失败。
   * 预期：加载中不可创建；文案分别为解析路径、确认初始化、导入项目；成功可创建，失败明确标记。
   * 单号：REQ-20261007-001
   */
  async function projectPreviewEligibilityAndLabels() {
    const projPanel = { mode: 'init', preview: null }, state = { projectsState: 'loading', project: '/p' };
    const f = await actionFixture({ domain: 'app', state, components: { projPanel } });
    try {
      assert.equal(f.action.newProjectPresentation().canCreate, false);
      assert.equal(f.action.projectSubmitLabel(), '解析路径');
      projPanel.preview = { root: '/p' };
      assert.equal(f.action.projectSubmitLabel(), '确认初始化');
      projPanel.mode = 'import';
      assert.equal(f.action.projectSubmitLabel(), '导入项目');
      state.projectsState = 'ok';
      assert.equal(f.action.newProjectPresentation().canCreate, true);
      state.projectsState = 'error';
      assert.equal(f.action.newProjectPresentation().phase, 'error');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：确认归属和布局迁移按钮由业务条件控制。
   * 输入：无待归属文件、有未入库文件、需重核验；无布局、旧布局及迁移中。
   * 预期：批量归属按文件可用性启用；需重核验不能继续；仅空闲旧布局可迁移。
   * 单号：REQ-20261007-001
   */
  async function confirmationAndLayoutButtonRules() {
    const state = { confirms: { busyId: null }, layout: { data: null, busy: false } }, side = { busy: false, needsReverify: false };
    const f = await actionFixture({ domain: 'app', state, components: { confirmSide: side } });
    try {
      assert.equal(f.action.confirmationControls({ kind: 'develop', state: 'waiting', files: [] }).batchDisabled, true);
      const d = { kind: 'develop', state: 'waiting', files: [{ path: 'x', group: 'undetermined', state: '未入库' }] };
      assert.equal(f.action.confirmationControls(d).batchDisabled, false);
      side.needsReverify = true;
      assert.equal(f.action.confirmationControls(d).continueDisabled, true);
      assert.equal(f.action.layoutPresentation().migrateDisabled, true);
      state.layout.data = { legacy: true };
      assert.equal(f.action.layoutPresentation().migrateDisabled, false);
      state.layout.busy = true;
      assert.equal(f.action.layoutPresentation().migrateDisabled, true);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：未注入延迟时使用 action 默认防抖。
   * 输入：搜索输入与假时钟，未提供防抖配置。
   * 预期：249 毫秒不执行，250 毫秒时恰好执行一次。
   * 单号：REQ-20261007-001
   */
  async function searchDebounceDefaultIsOwnedByAction() {
    const state = { search: { timer: null } }, events = [];
    const f = await actionFixture({ domain: 'app', state, components: { runSearch: () => events.push('run') } });
    try {
      f.action.scheduleSearch('x');
      await f.clock.tickAsync(249);
      assert.deepEqual(events, []);
      await f.clock.tickAsync(1);
      assert.deepEqual(events, ['run']);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：执行分页依据远端总数，重试目标文案归一。
   * 输入：已加载一条、远端三条且搜索不命中；随后总数为一；继承和显式模型配置。
   * 预期：搜索不改变加载更多资格，总数已加载完则禁用；目标文案按继承、去空白显式值和缺失值显示。
   * 单号：REQ-20261007-001
   */
  async function runPaginationAndRetryTargetRules() {
    const state = { codex: { runs: [{ runId: 'A' }], runsTotal: 3 } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      assert.equal(f.action.codexRunsModel('not-matched').moreAvailable, true, '搜索隐藏行不改变远端分页资格');
      state.codex.runsTotal = 1;
      assert.equal(f.action.codexRunsModel().moreAvailable, false);
      assert.match(f.action.retryTargetText('A', { mode: 'inherit' }), /继承项目设置/);
      assert.match(f.action.retryTargetText('A', { mode: 'explicit', modelId: ' m ', reasoningEffort: ' high ' }), /模型 m \/ 强度 high$/);
      assert.match(f.action.retryTargetText('A', { mode: 'explicit', modelId: ' ', reasoningEffort: '' }), /（未填）/);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：新建生命周期只在新一轮打开时清截图。
   * 输入：未初始化看板且有旧截图，随后初始化并分别尝试已打开和新打开。
   * 预期：未初始化和已打开都不清草稿；新一轮打开返回类型并清旧截图。
   * 单号：REQ-20261007-001
   */
  async function beginNewFormKeepsOpenDraftAndClearsOnNewOpening() {
    const state = { board: { initialized: false }, newForm: { shots: [{ name: 'old' }], busy: false } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      assert.equal(f.action.beginNewForm('ask', false), null);
      assert.equal(state.newForm.shots.length, 1);
      state.board.initialized = true;
      assert.equal(f.action.beginNewForm('ask', true), null);
      assert.equal(state.newForm.shots.length, 1, '已打开面板不清用户草稿');
      assert.equal(f.action.beginNewForm('ask', false).type, 'ask');
      assert.equal(state.newForm.shots.length, 0, '新一轮打开清理旧截图');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：关闭项目面板先清待确认状态再恢复焦点。
   * 输入：单项移出和批量候选均存在，关闭时明确不恢复焦点。
   * 预期：先隐藏面板及两种确认区，清待确认状态后再传递焦点参数。
   * 单号：REQ-20261007-001
   */
  async function closeProjectPanelClearsConfirmationBeforeFocus() {
    const projPanel = { pendingRemove: '/p', batchCandidates: ['/p'] }, events = [];
    const f = await actionFixture({ domain: 'app', components: { projPanel,
      hideProjectManagementPanel: () => events.push('hide'), hideProjRemoveConfirm: () => events.push('remove'),
      hideProjBatchConfirm: () => events.push('batch'), restoreProjectManagementFocus: focus => {
        assert.equal(projPanel.pendingRemove, null); assert.equal(projPanel.batchCandidates, null); events.push(focus);
      }
    } });
    try {
      f.action.closeProjectPanel({ focus: false });
      assert.deepEqual(events, ['hide', 'remove', 'batch', false]);
    } finally { await f.dispose(); }
  },
]);
