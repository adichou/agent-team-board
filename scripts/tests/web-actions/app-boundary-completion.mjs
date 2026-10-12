// REQ-20261007-001：action 业务回归，每例说明输入与预期行为。
// 环境：完整生产 action，HTTP、时钟、存储与界面输入/显示能力由隔离夹具提供。
// 运行：node --experimental-vm-modules scripts/tests/web-actions/app-boundary-completion.mjs
import assert from 'node:assert/strict';
import { actionFixture, plain } from '../lib/action-fixture.mjs';
import { runCases } from './utils.mjs';
await runCases([
  /**
   * 场景：完善启动资格不受展示搜索收窄。
   * 输入：两个完善候选、带空白的搜索词，再清空候选。
   * 预期：候选全数保留，搜索词归一；有候选可启动，空候选不可启动。
   * 单号：REQ-20261007-001
   */
  async function refineStartUsesAllCandidatesDespiteSearch() {
    const state = { search: { q: '  b  ' }, refine: { data: { candidates: [{ id: 'A' }, { id: 'B' }] } } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      assert.equal(f.action.refineStartModel().canStart, true);
      assert.equal(f.action.refineStartModel().candidates.length, 2);
      assert.equal(f.action.refineStartModel().query, 'b');
      state.refine.data.candidates = [];
      assert.equal(f.action.refineStartModel().canStart, false);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：时间线倒序与执行记录的默认展示。
   * 输入：声明和自定义事件、已取消的 blocked 执行记录。
   * 预期：标签倒序且原数组不变；未知取消类型显示已取消，不允许重试，默认尝试次数为 1。
   * 单号：REQ-20261007-001
   */
  async function timelineAndAttemptRulesPreserveInputs() {
    const events = [{ kind: 'declared', at: 'a' }, { kind: 'custom', at: 'b' }];
    const state = { holds: { events: new Map([['A', events]]) } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      assert.deepEqual(plain(f.action.holdTimelineModel('A')).map(e => e.label), ['custom', '声明']);
      assert.equal(events[0].kind, 'declared', '倒序展示不能改写原始时间线');
      const record = { result: 'blocked', cancelled: { kind: 'custom' } };
      assert.equal(f.action.attemptPresentation(record).cancelledNote, '已取消');
      assert.equal(f.action.attemptPresentation(record).retryable, false);
      assert.equal(f.action.attemptPresentation(record).attempt, 1);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：模型继承解析与目录的缺失回退。
   * 输入：空继承和目录、未解析字段、已解析模型及有效目录。
   * 预期：缺失时标记未加载并返回空目录；未解析字段明确列出，已解析时保留模型来源与目录项。
   * 单号：REQ-20261007-001
   */
  async function inheritResolutionAndCatalogRules() {
    const state = { codex: { inherit: null, models: null } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      assert.equal(f.action.inheritPresentation().loaded, false);
      assert.deepEqual(plain(f.action.modelCatalog()), []);
      state.codex.inherit = { inherit: { unresolved: ['model', 'effort'] } };
      assert.equal(f.action.inheritPresentation().missing, 'model、effort');
      assert.equal(f.action.inheritPresentation().resolved, false);
      state.codex.inherit = { inherit: { modelId: 'x', sources: { model: 'custom' } } };
      assert.equal(f.action.inheritPresentation().resolved, true);
      assert.equal(f.action.inheritPresentation().modelSource, 'custom');
      state.codex.models = { ok: true, models: [{ slug: 'x', efforts: ['high'] }] };
      assert.equal(f.action.modelCatalog()[0].slug, 'x');
    } finally { await f.dispose(); }
  },
  /**
   * 场景：执行续接同时受阶段与线程约束。
   * 输入：blocked、interrupted 和 running 阶段，分别带或不带线程。
   * 预期：仅 blocked 或 interrupted 且存在原线程时允许续接。
   * 单号：REQ-20261007-001
   */
  async function recoveryEligibilityRequiresFinishedPhaseAndThread() {
    const f = await actionFixture({ domain: 'app' });
    try {
      for (const phase of ['blocked', 'interrupted']) {
        assert.equal(f.action.runDetailPresentation({ phase, threadId: 't' }).canResume, true);
        assert.equal(f.action.runDetailPresentation({ phase }).canResume, false);
      }
      assert.equal(f.action.runDetailPresentation({ phase: 'running', threadId: 't' }).canResume, false);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：验证结果与模型草稿分别绑定当前选择。
   * 输入：旧模型验证已通过，新模型草稿覆盖显式旧选择。
   * 预期：匹配验证通过，变更模型使验证过期；草稿模型覆盖旧值，原强度保留，目录未知不伪造信息。
   * 单号：REQ-20261007-001
   */
  async function verificationAndDraftBinding() {
    const state = { codex: { settings: { codex: { lastVerification: { ok: true, modelId: 'x', reasoningEffort: 'high' } } }, models: null, modelDraft: { modelId: 'new' } } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      assert.equal(f.action.verificationModel('x', 'high').passed, true);
      assert.equal(f.action.verificationModel('new', 'high').stale, true);
      const model = f.action.modelBlockPresentation({ modelSelection: { mode: 'explicit', modelId: 'old', reasoningEffort: 'high' } });
      assert.equal(model.sel.modelId, 'new');
      assert.equal(model.sel.reasoningEffort, 'high');
      assert.equal(model.explicit, true);
      assert.equal(model.info, null);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：开发预览排除已认领条目并读取路径归属。
   * 输入：未认领和已认领的计划条目，路径归属 Map。
   * 预期：预览只含未认领条目；已有路径返回其归属，缺失路径返回 null。
   * 单号：REQ-20261007-001
   */
  async function selectionPreviewAndAttributionRules() {
    const state = { board: { items: [{ id: 'A', status: 'planned', owner: null }, { id: 'B', status: 'planned', owner: 'claimed' }] } };
    const side = { attr: null };
    const f = await actionFixture({ domain: 'app', state, components: { confirmSide: side } });
    side.attr = f.evaluate("new Map([['path', 'include']])");
    try {
      assert.deepEqual(plain(f.action.devStartModel().previewIds), ['A']);
      assert.equal(f.action.confirmAttrOf('path'), 'include');
      assert.equal(f.action.confirmAttrOf('missing'), null);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：模块恢复与构建发布读取按原顺序执行。
   * 输入：构建模块展示适配记录恢复、打开和刷新；另传未知模块。
   * 预期：未知模块不调用适配；构建依次恢复快照、打开指定版本发布页、刷新发布面板。
   * 单号：REQ-20261007-001
   */
  async function moduleDispatchPreservesRestoreAndReleaseOrder() {
    const calls = [];
    const f = await actionFixture({ domain: 'app', views: { ATBBuild: { restoreView: s => calls.push(['restore', s]), openReleaseTab: async id => calls.push(['open', id]), refreshReleasePane: async () => calls.push(['refresh']) } } });
    try {
      f.action.restoreModule('build', { tab: 'release' });
      f.action.restoreModule('unknown', {});
      await f.action.openBuildRelease('V1');
      assert.deepEqual(calls, [['restore', { tab: 'release' }], ['open', 'V1'], ['refresh']]);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：重试阶段和派发默认配置保持原规则。
   * 输入：失败、挂起、中断、已上报和运行阶段，缺省配置及零次重试配置。
   * 预期：运行态不可重试，其余列举阶段可重试；缺省为 60 分钟与两次重试，显式零次重试不被覆盖。
   * 单号：REQ-20261007-001
   */
  async function retryEligibilityAndConfigDefaults() {
    const state = { codex: { settings: null } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      for (const phase of ['failed', 'blocked', 'interrupted', 'reported']) assert.equal(f.action.runDetailPresentation({ phase }).canRetry, true);
      assert.equal(f.action.runDetailPresentation({ phase: 'running' }).canRetry, false);
      assert.equal(f.action.dispatchConfiguration().timeoutMin, 60);
      assert.equal(f.action.dispatchConfiguration().retries, 2);
      state.codex.settings = { codex: { timeoutMin: 5, retries: 0 } };
      assert.equal(f.action.dispatchConfiguration().retries, 0, '零次重试是有效配置，不能用默认值覆盖');
      assert.equal(f.action.dispatchConfiguration().timeoutMin, 5);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：导航参数、项目选择器与确认清单读取资格。
   * 输入：当前项目不在注册表，切换 status 和 runs；任务面板关闭。
   * 预期：导航保留项目和模块；选择器补当前项目但不改注册表，关闭面板不读取确认清单，文档任务类型正确区分。
   * 单号：REQ-20261007-001
   */
  async function navigationAndVisibilityRules() {
    const state = { project: '/p', view: 'status', projects: ['/q'], projectsState: 'ok', batch: { open: false } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      assert.equal(f.action.navigationQuery(), 'project=%2Fp');
      state.view = 'runs';
      assert.equal(f.action.navigationQuery(), 'project=%2Fp&view=runs');
      assert.deepEqual(plain(f.action.projectSelectionModel().list), ['/p', '/q']);
      assert.deepEqual(state.projects, ['/q'], '深链项目补入选择器不能改写注册表');
      assert.equal(await f.action.refreshConfirms(), undefined);
      assert.equal(f.requests.length, 0, '任务面板关闭时不读取确认清单');
      assert.equal(f.action.globalRowPresentation({ kind: 'summary' }).documentTask, true);
      assert.equal(f.action.globalRowPresentation({ kind: 'translate' }).documentTask, true);
      assert.equal(f.action.globalRowPresentation({ kind: 'develop' }).documentTask, false);
    } finally { await f.dispose(); }
  },
  /**
   * 场景：文档右键资格与新建表单文案按类型派生。
   * 输入：需求、Bug、讨论类型；文档与活动页签匹配、失配或尚未加载。
   * 预期：仅需求和 Bug 的就绪活动文档允许右键；讨论背景可选，需求和 Bug 使用描述标签。
   * 单号：REQ-20261007-001
   */
  async function documentContextAndFormLabelsPreserveTypes() {
    const state = { drawer: { item: { type: 'requirement' }, doc: 'design.md', tab: 'design.md' } };
    const f = await actionFixture({ domain: 'app', state });
    try {
      for (const type of ['requirement', 'bug']) {
        state.drawer.item.type = type;
        assert.equal(f.action.docContextAvailable(), true);
      }
      state.drawer.item.type = 'discussion';
      assert.equal(f.action.docContextAvailable(), false);
      state.drawer.item.type = 'bug'; state.drawer.tab = 'info';
      assert.equal(f.action.docContextAvailable(), false, '文档与活动页签不一致时放行原生菜单');
      state.drawer.tab = 'design.md'; state.drawer.doc = null;
      assert.equal(f.action.docContextAvailable(), false, '尚无就绪文档时放行原生菜单');
      assert.equal(f.action.newFormPresentation('ask').label, '背景（可选）');
      assert.match(f.action.newFormPresentation('ask').placeholder, /不需要关联需求/);
      for (const type of ['req', 'bug']) assert.equal(f.action.newFormPresentation(type).label, '描述');
    } finally { await f.dispose(); }
  },
]);
