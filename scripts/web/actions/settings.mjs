// 设置域 action：任务设置、派发设置、CLI 命令清单与布局状态探测。
// 两层形态：数据薄壳（fetch* / save* / fetchLayoutState）透传原始响应；
// 业务 action（View–Action 契约，行为覆盖见 web-actions/settings-flow.mjs）承接批量任务
// 设置加载 / 保存收敛与布局检测收敛。官网配置委托独立 Controller，设置视图 DOM 与 toast 归 View。
import { i_fetchApi, i_fetchApiResponse } from './http.mjs';
import { i_createHomepageRepoController } from './homepageRepo.mjs';

const f_call = (components, pathname, opts = {}) =>
  i_fetchApiResponse(pathname, opts, components.state.project);
const f_post = (components, pathname, payload) => f_call(components, pathname, { method: 'POST', body: payload ?? {} });

const f_fetchTaskSettings = (components) => f_call(components, '/api/tasks/settings');
const f_saveTaskSettings = (components, payload) => f_post(components, '/api/tasks/settings', payload);
const f_fetchDispatchSettings = (components) => f_call(components, '/api/dispatch/settings');
const f_saveDispatchSettings = (components, payload) => f_post(components, '/api/dispatch/settings', payload);
const f_fetchCliCommands = (components) => f_call(components, '/api/cli/commands');
const f_fetchLayoutState = (components, payload) => f_post(components, '/api/layout/state', payload);

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/settings-flow.mjs） ----------

// components 契约：state（tasks：{ loading, error, settings } / layout：{ loading, data, error }）。

// 批量任务设置加载：加载态 / 错误入状态容器；成功收敛 settings（空对象也视为已加载，
// 避免每轮轮询重复拉取）；失败且从未成功时 settings 置 null（视图渲染错误骨架）。
// BUG-20261026-002：请求期间项目已切换时不回写——旧项目的迟到结果不得覆盖新项目状态
//（新项目有自己的装配链路，loading/错误归新项目的加载所有）。
async function f_refreshTaskSettingsData(components) {
  const { state } = components;
  const project = state.project;
  state.tasks.loading = true;
  state.tasks.error = null;
  try {
    const r = await i_fetchApi('/api/tasks/settings', {}, project);
    if (state.project !== project)
      return { settings: state.tasks.settings, error: state.tasks.error };
    state.tasks.settings = r.settings || {};
  } catch (e) {
    if (state.project === project) {
      state.tasks.error = e.message;
      if (state.tasks.settings == null) state.tasks.settings = null;
    }
  } finally {
    if (state.project === project)
      state.tasks.loading = false;
  }
  return { settings: state.tasks.settings, error: state.tasks.error };
}

// 保存批量任务设置（完善流转开关等）：非法值服务端整体拒绝不落半截配置（抛错由 View
// 就近提示）；成功后以服务端返回收敛本地设置。BUG-20261026-002：请求期间项目已切换时
// 不回写——服务端已按发起项目落盘，本地收敛只归发起时的项目所有。
async function f_saveTaskSettingsFlow(components, payload) {
  const { state } = components;
  const project = state.project;
  const r = await i_fetchApi('/api/tasks/settings', { method: 'POST', body: payload }, project);
  if (state.project === project)
    state.tasks.settings = r.settings;
  return r;
}

// 数据布局检测：legacy / modern / hint 收敛进 state.layout（registry 级探测，body 携带路径；
// 失败记录 error，视图可重试）。busy 标志归 View。
// BUG-20261102-005：成功路径同步清除上一轮 error——重试成功后旧「布局检测失败」不得残留
//（原始实现 REQ-20260916-007 有此行，42c457b View 降级实现删除时未随迁到本 action）。
async function f_refreshLayoutStateData(components, projectRoot) {
  const { state } = components;
  state.layout.loading = true;
  try {
    const d = await i_fetchApi('/api/layout/state', { method: 'POST', body: { path: projectRoot } });
    state.layout.loading = false;
    state.layout.error = null;
    state.layout.data = d;
    return d;
  } catch (e) {
    state.layout.loading = false;
    state.layout.error = e.message;
    throw e;
  }
}

// View 只提供输入、确认和展示能力；业务分支与请求收敛由 action 管理。
function f_createSettingsInteractionActions(components) {
  const { state, paintSettingsView, refreshGitState, refreshLayoutState, ensureTaskSettings, switchProject: i_switchProject, setView, openBuildRelease, homepageSettings, releaseTargetSettings, branchCoverageSettings, developmentTestingSettings } = components;
  const homepageRepo = i_createHomepageRepoController(state, homepageSettings);
  const eslintPolicy = state.eslintRules ||= { project: null, loaded: false, busy: false, error: null, message: '', rules: [], testRules: {}, applicable: false, seq: 0 };
  // 状态默认值由 action 补齐，保留已有草稿和请求代号。
  const defaults = {
    release: { value: 'none', loaded: false, busy: false, error: null, message: '', ascConfigured: true, seq: 0 },
    // REQ-20261007-001：项目分支覆盖率开关与开发测试规范（皮下 TDD / MEIT）两组独立模型
    branchCoverage: { enabled: false, loaded: false, busy: false, error: null, message: '', policyDoc: null, seq: 0 },
    developmentTesting: { subcutaneousTdd: false, meit: false, stack: 'node-js', library: { name: 'litenvi-node', source: 'local', location: '', revision: '' }, confirmed: false, validation: null, loaded: false, busy: false, error: null, message: '', policyDoc: null, seq: 0 },
  };
  for (const [key, model] of [['release', releaseTargetSettings], ['branchCoverage', branchCoverageSettings], ['developmentTesting', developmentTestingSettings]]) {
    if (!model) continue;
    for (const [name, value] of Object.entries(defaults[key])) if (!Object.hasOwn(model, name)) model[name] = typeof value === 'object' && value !== null ? JSON.parse(JSON.stringify(value)) : value;
  }
  // REQ-20261007-001：新模型缺省容错——View 未注入模型时使用局部缺省对象（不向 View 回写）
  const bc = branchCoverageSettings || JSON.parse(JSON.stringify(defaults.branchCoverage));
  const dt = developmentTestingSettings || JSON.parse(JSON.stringify(defaults.developmentTesting));
  // 项目规则草稿归 action 持有，迟到请求只回写其发起项目。
  function eslintRulesPresentation() { return eslintPolicy; }
  async function loadEslintRules() {
    const d = eslintPolicy, project = state.project, seq = ++d.seq;
    Object.assign(d, { project, loaded: false, busy: false, error: null, message: '', rules: [], testRules: {} });
    try {
      const result = await i_fetchApi('/api/eslint/settings', {}, project);
      if (state.project === project && d.seq === seq) Object.assign(d, result, { loaded: true });
    } catch (error) { if (state.project === project && d.seq === seq) d.error = error.message; }
  }
  function updateEslintRule(id, enabled) {
    const d = eslintPolicy;
    if (d.busy || !Object.hasOwn(d.testRules, id)) return;
    d.testRules[id] = enabled === true;
    d.message = '有未保存的更改';
  }
  async function saveEslintRules() {
    const d = eslintPolicy;
    if (d.busy || !d.loaded || !d.applicable) return;
    const project = state.project, seq = ++d.seq;
    const mine = () => state.project === project && d.seq === seq;
    d.busy = true; d.error = null; paintSettingsView();
    try {
      const result = await i_fetchApi('/api/eslint/settings', { method: 'POST', body: { testRules: { ...d.testRules } } }, project);
      if (!mine()) return;
      Object.assign(d, { rules: result.rules, testRules: result.testRules });
      d.message = result.policyDoc.status === 'synced' && result.skills.status === 'synced' ? '已保存；项目技能已同步'
        : [result.policyDoc.status, result.skills.status].includes('conflict') ? '已保存；项目规范或技能同步冲突，请处理后重新保存' : '已保存；项目规范或技能同步失败，请重试';
    } catch (error) { if (mine()) d.error = error.message; }
    finally { if (mine()) { d.busy = false; paintSettingsView(); } }
  }
  async function retryEslintRules() { await loadEslintRules(); paintSettingsView(); }

  function homepagePresentation() {
    return homepageRepo.getStatus();
  }

  // REQ-20261007-001（AM-03）：覆盖率开关展示模型——启用、忙态、读取/保存状态由 action 持有。
  function branchCoveragePolicyPresentation() {
    const b = bc;
    return { b, loading: !b.loaded && !b.error, disabled: !b.loaded || b.busy };
  }

  // REQ-20261007-001（AM-10）：开发测试规范展示模型——两个独立开关、库输入资格（关闭时禁用）、
  // 推荐组合只是建议不代替用户选择；不触碰 DOM。
  function developmentTestingPresentation() {
    const d = dt;
    return {
      d,
      loading: !d.loaded && !d.error,
      disabled: !d.loaded || d.busy,
      libraryInputsDisabled: !d.meit,
      recommendedCombo: d.subcutaneousTdd && d.meit,
      meitUnavailableReason: d.validation && d.validation.ok === false ? d.validation.reason : null,
    };
  }
  function releaseTargetPresentation() {
    const rt = releaseTargetSettings;
    return { rt, loading: !rt.loaded && !rt.error, disabled: !rt.loaded || rt.busy, credentialsMissing: rt.loaded && !rt.ascConfigured };
  }
  function receivePublishSettings(source) {
    homepageSettings.source = source;
    setView('settings');
  }
  function loadHomepageSettings() {
    return homepageRepo.load();
  }

  async function loadReleaseTargetSettings() {
    const rt = releaseTargetSettings, seq = ++rt.seq;
    rt.busy = false; // BUG-20261102-006：重读即解除展示忙态——旧项目在途保存不继承到新项目（对齐 homepageRepo 口径）
    rt.error = null;
    try {
      const r = await window.ATBActions.release.fetchPublishConfig({ state });
      if (seq !== rt.seq) return;
      rt.value = r.projectReleaseTarget;
      rt.ascConfigured = !!r.ascConfigured;
      rt.loaded = true;
    } catch (e) { if (seq === rt.seq) rt.error = `上架目标读取失败：${e.message}`; }
  }

  async function loadDispatchSettings() {
    state.codex.settingsError = null;
    try {
      if (!state.codex.settings) state.codex.settings = (await window.ATBActions.dispatch.fetchDispatchSettings({ state })).settings;
    } catch (e) {
      state.codex.settingsError = e.message;
    }
  }

  // REQ-20261007-001（AM-02）：读取当前项目的覆盖率开关（GET 任务设置已含 quality 组）。
  async function loadBranchCoveragePolicy() {
    const b = bc, seq = ++b.seq;
    b.error = null;
    try {
      const r = await i_fetchApi('/api/tasks/settings', {}, state.project);
      if (seq !== b.seq) return;
      // 服务端 loadTaskSettings 恒返回归一后的 quality 组（REQ-20261007-001 数据层合同）
      b.enabled = r.settings.quality.enforceChangedBranch100 === true;
      b.loaded = true;
    } catch (e) { if (seq === b.seq) b.error = `读取失败：${e.message}`; }
  }

  // REQ-20261007-001（AM-02）：保存覆盖率开关；失败保输入、单飞、跨项目迟到隔离。
  async function saveBranchCoveragePolicy(enabled) {
    const b = bc;
    if (b.busy) return;
    if (enabled != null) b.enabled = enabled === true;
    const project = state.project, seq = ++b.seq;
    const mine = () => state.project === project && b.seq === seq;
    b.busy = true; b.error = null; paintSettingsView();
    try {
      const r = await i_fetchApi('/api/tasks/quality', { method: 'POST', body: { quality: { enforceChangedBranch100: b.enabled } } }, project);
      if (!mine()) return;
      b.enabled = r.settings.quality.enforceChangedBranch100 === true;
      b.policyDoc = r.policyDoc;
      b.message = policyDocMessage(r.policyDoc, '已保存');
    } catch (e) { if (mine()) b.error = `保存失败：${e.message}`; }
    finally { b.busy = false; paintSettingsView(); }
  }

  // REQ-20261007-001（AM-09）：读取当前项目开发测试规范（GET 任务设置已含 developmentTesting 组）。
  async function loadDevelopmentTestingPolicy() {
    const d = dt, seq = ++d.seq;
    d.error = null;
    try {
      const r = await i_fetchApi('/api/tasks/settings', {}, state.project);
      if (seq !== d.seq) return;
      adoptDevelopmentTesting(d, r.settings && r.settings.developmentTesting);
      d.loaded = true;
    } catch (e) { if (seq === d.seq) d.error = `读取失败：${e.message}`; }
  }

  // 采信服务端归一结果（saveTaskSettings / loadTaskSettings 恒返回完整归一形态）
  function adoptDevelopmentTesting(d, dt) {
    d.subcutaneousTdd = dt.subcutaneousTdd.enabled === true;
    d.meit = dt.meit.enabled === true;
    d.stack = dt.meit.stack;
    d.library = { ...dt.meit.library };
  }

  // REQ-20261007-001（AM-09）：更新草稿（两个开关与库选择）；保存中不改稿。
  function updateDevelopmentTestingDraft(input) {
    const d = dt;
    if (d.busy || !input || typeof input !== 'object') return;
    if (input.subcutaneousTdd != null) d.subcutaneousTdd = input.subcutaneousTdd === true;
    if (input.meit != null) d.meit = input.meit === true;
    if (input.confirmed != null) d.confirmed = input.confirmed === true;
    if (input.library && typeof input.library === 'object') d.library = { ...d.library, ...input.library };
    d.message = '有未保存的更改';
  }

  // REQ-20261007-001（AM-11）：库选择核验（服务端只读核验，不在前端执行 Git/安装/文件写入）。
  async function validateMockEnvironmentSelection() {
    const d = dt, seq = ++d.seq;
    try {
      const r = await i_fetchApi('/api/development-testing/validate', { method: 'POST', body: { selection: { stack: d.stack, library: d.library, confirmed: d.confirmed } } }, state.project);
      if (seq !== d.seq) return null;
      d.validation = r;
      d.message = r.ok ? `校验通过（版本 ${r.library.revision}）` : `校验未通过：${r.reason}`;
      return r;
    } catch (e) {
      if (seq === d.seq) { d.validation = { ok: false, reason: e.message }; d.message = `校验请求失败：${e.message}`; }
      return null;
    }
  }

  // REQ-20261007-001（AM-09）：保存开发测试规范；服务端开启 MEIT 前再核验；失败保稿、单飞、迟到隔离。
  async function saveDevelopmentTestingPolicy() {
    const d = dt;
    if (d.busy) return;
    const project = state.project, seq = ++d.seq;
    const mine = () => state.project === project && d.seq === seq;
    d.busy = true; d.error = null; paintSettingsView();
    try {
      const r = await i_fetchApi('/api/tasks/quality', { method: 'POST', body: { developmentTesting: developmentTestingPatchOf(d) } }, project);
      if (!mine()) return;
      adoptDevelopmentTesting(d, r.settings.developmentTesting);
      d.policyDoc = r.policyDoc;
      d.message = policyDocMessage(r.policyDoc, '已保存');
    } catch (e) { if (mine()) d.error = `保存失败：${e.message}`; }
    finally { d.busy = false; paintSettingsView(); }
  }

  function developmentTestingPatchOf(d) {
    return {
      subcutaneousTdd: { enabled: d.subcutaneousTdd === true },
      meit: { enabled: d.meit === true, stack: d.stack, library: { ...d.library } },
    };
  }

  // 规范文档同步状态文案（DOC-01～03）：冲突/失败不得显示为全部成功。
  function policyDocMessage(policyDoc, okText) {
    if (policyDoc.status === 'synced') return `${okText}；项目规范已同步`;
    if (policyDoc.status === 'conflict') return `${okText}；项目规范同步冲突（人工处理后再试）`;
    return `${okText}；项目规范同步失败`;
  }

  function updateReleaseTarget(value) { if (releaseTargetSettings.busy) return; releaseTargetSettings.value = value; releaseTargetSettings.message = '有未保存的更改'; }
  function saveHomepageSettings(input) {
    return homepageRepo.save(input);
  }
  // BUG-20261102-006：忙态按 seq 归属释放——请求期间重读已换代（切项目 / 重开设置）时，
  // 迟到的旧保存不再无条件清除 busy，避免提前解除新项目自己的保存中状态。
  async function saveReleaseTargetSettings(value) {
    const rt = releaseTargetSettings;
    if (rt.busy) return;
    if (value != null) updateReleaseTarget(value);
    const project = state.project, seq = ++rt.seq;
    const mine = () => state.project === project && rt.seq === seq;
    rt.busy = true; rt.error = null; paintSettingsView();
    try {
      const r = await window.ATBActions.release.savePublishConfig({ state: { project } }, { releaseTarget: rt.value });
      if (!mine()) return;
      rt.value = r.projectReleaseTarget; rt.ascConfigured = !!r.ascConfigured;
      rt.message = '已保存。版本计划页签与发布检查按新目标即时生效。';
    } catch (e) { if (mine()) rt.error = `保存失败：${e.message}`; }
    finally { if (rt.seq === seq) { rt.busy = false; paintSettingsView(); } }
  }
  async function returnToRelease() {
    const source = homepageSettings.source;
    if (!source) return;
    if (state.project !== source.project) await i_switchProject(source.project);
    setView('build');
    await openBuildRelease(source.versionId);
  }
  async function renderSettingsView() {
    const eslintLoad = loadEslintRules();
    // 阶段一（REQ-20260909-001）：先渲染加载骨架——任务设置区显示「正在加载任务设置」，
    // 编辑与保存禁用，避免未加载完成就覆盖配置
    state.tasks.loading = true;
    state.git.loading = true;
    state.layout = { loading: true, data: null, error: null, busy: false }; // REQ-20260916-007
    paintSettingsView();
    const homepageLoad = loadHomepageSettings();
    const releaseTargetLoad = loadReleaseTargetSettings(); // REQ-20260929-004：上架目标分区并行加载
    const gitLoad = refreshGitState(); // REQ-20260911-009：Git 状态与任务设置并行加载
    const layoutLoad = refreshLayoutState(); // REQ-20260916-007：布局检测并行加载
    const branchCoverageLoad = loadBranchCoveragePolicy(); // REQ-20261007-001：覆盖率开关并行加载
    const developmentTestingLoad = loadDevelopmentTestingPolicy(); // REQ-20261007-001：开发测试规范并行加载
    await loadDispatchSettings(); // BUG-20260920-001：失败局部记录，不再中断整页渲染
    await ensureTaskSettings(true); // REQ-20260908-020：批量任务分区随设置视图实时读取（失败记录于 state.tasks.error）
    await gitLoad;
    await homepageLoad;
    await releaseTargetLoad;
    await layoutLoad;
    await branchCoverageLoad;
    await developmentTestingLoad;
    await eslintLoad;
    paintSettingsView(); // 阶段二：就绪渲染——各分区加载失败各自就近显示原因与重试，互不吞并
  }

  return {
    eslintRulesPresentation, updateEslintRule, saveEslintRules, retryEslintRules,
    homepagePresentation, releaseTargetPresentation, receivePublishSettings, updateReleaseTarget, saveHomepageSettings, saveReleaseTargetSettings, returnToRelease, renderSettingsView, loadHomepageSettings, loadReleaseTargetSettings, loadDispatchSettings,
    // REQ-20261007-001：项目覆盖率开关与开发测试规范（AM-01～03 / AM-09～11）
    branchCoveragePolicyPresentation, loadBranchCoveragePolicy, saveBranchCoveragePolicy,
    developmentTestingPresentation, loadDevelopmentTestingPolicy, updateDevelopmentTestingDraft, saveDevelopmentTestingPolicy, validateMockEnvironmentSelection,
  };
}

// 迁移聚合导出（REQ-20261031-001）：action 桥以默认导入取本模块公共接口对象。
export default { fetchTaskSettings: f_fetchTaskSettings, saveTaskSettings: f_saveTaskSettings, fetchDispatchSettings: f_fetchDispatchSettings, saveDispatchSettings: f_saveDispatchSettings, fetchCliCommands: f_fetchCliCommands, fetchLayoutState: f_fetchLayoutState, refreshTaskSettingsData: f_refreshTaskSettingsData, saveTaskSettingsFlow: f_saveTaskSettingsFlow, refreshLayoutStateData: f_refreshLayoutStateData, createSettingsInteractionActions: f_createSettingsInteractionActions };
