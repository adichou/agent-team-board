// 设置域 action：任务设置、派发设置、CLI 命令清单与布局状态探测。
// 两层形态：数据薄壳（fetch* / save* / fetchLayoutState）透传原始响应；
// 业务 action（View–Action 契约，行为覆盖见 web-actions/settings-flow.mjs）承接批量任务
// 设置加载 / 保存收敛与布局检测收敛。设置视图 DOM、toast 与官网 / 上架目标（发布域配置）归 View / 后续迁移。
import { fetchApi, fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });

export const fetchTaskSettings = (components) => call(components, '/api/tasks/settings');
export const saveTaskSettings = (components, payload) => post(components, '/api/tasks/settings', payload);
export const fetchDispatchSettings = (components) => call(components, '/api/dispatch/settings');
export const saveDispatchSettings = (components, payload) => post(components, '/api/dispatch/settings', payload);
export const fetchCliCommands = (components) => call(components, '/api/cli/commands');
export const fetchLayoutState = (components, payload) => post(components, '/api/layout/state', payload);

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/settings-flow.mjs） ----------

// components 契约：state（tasks：{ loading, error, settings } / layout：{ loading, data, error }）。

// 批量任务设置加载：加载态 / 错误入状态容器；成功收敛 settings（空对象也视为已加载，
// 避免每轮轮询重复拉取）；失败且从未成功时 settings 置 null（视图渲染错误骨架）。
export async function refreshTaskSettingsData(components) {
  const { state } = components;
  state.tasks.loading = true;
  state.tasks.error = null;
  try {
    const r = await fetchApi('/api/tasks/settings', {}, state.project);
    state.tasks.settings = r.settings || {};
  } catch (e) {
    state.tasks.error = e.message;
    if (state.tasks.settings == null) state.tasks.settings = null;
  } finally {
    state.tasks.loading = false;
  }
  return { settings: state.tasks.settings, error: state.tasks.error };
}

// 保存批量任务设置（完善流转开关等）：非法值服务端整体拒绝不落半截配置（抛错由 View
// 就近提示）；成功后以服务端返回收敛本地设置。
export async function saveTaskSettingsFlow(components, payload) {
  const { state } = components;
  const r = await fetchApi('/api/tasks/settings', { method: 'POST', body: payload }, state.project);
  state.tasks.settings = r.settings;
  return r;
}

// 数据布局检测：legacy / modern / hint 收敛进 state.layout（registry 级探测，body 携带路径；
// 失败记录 error，视图可重试）。busy 标志归 View。
export async function refreshLayoutStateData(components, projectRoot) {
  const { state } = components;
  state.layout.loading = true;
  try {
    const d = await fetchApi('/api/layout/state', { method: 'POST', body: { path: projectRoot } });
    state.layout.loading = false;
    state.layout.data = d;
    return d;
  } catch (e) {
    state.layout.loading = false;
    state.layout.error = e.message;
    throw e;
  }
}

// View 只提供输入、确认和展示能力；业务分支与请求收敛由 action 管理。
export function createSettingsInteractionActions(components) {
  const { state, paintSettingsView, refreshGitState, refreshLayoutState, ensureTaskSettings, switchProject, setView, openBuildRelease, homepageSettings, releaseTargetSettings } = components;
  // 状态默认值由 action 补齐，保留已有草稿和请求代号。
  const defaults = {
    homepage: { value: '', productId: '', loaded: false, busy: false, error: null, message: '', source: null, seq: 0 },
    release: { value: 'none', loaded: false, busy: false, error: null, message: '', ascConfigured: true, seq: 0 }
  };
  for (const [key, model] of [['homepage', homepageSettings], ['release', releaseTargetSettings]]) {
    if (!model) continue;
    for (const [name, value] of Object.entries(defaults[key])) if (!Object.hasOwn(model, name)) model[name] = value;
  }
  function homepagePresentation() {
    const h = homepageSettings;
    return { h, loading: !h.loaded && !h.error, disabled: !h.loaded || h.busy, returnAvailable: !!h.source };
  }
  function releaseTargetPresentation() {
    const rt = releaseTargetSettings;
    return { rt, loading: !rt.loaded && !rt.error, disabled: !rt.loaded || rt.busy, credentialsMissing: rt.loaded && !rt.ascConfigured };
  }
  function receivePublishSettings(source) {
    homepageSettings.source = source;
    setView('settings');
  }
  async function loadHomepageSettings() {
    const h = homepageSettings, seq = ++h.seq;
    h.error = null;
    try {
      const r = await window.ATBActions.release.fetchPublishConfig({ state });
      if (seq !== h.seq) return;
      h.value = r.config.homepageRepoRoot; h.productId = r.projectProductId || ''; h.loaded = true;
    } catch (e) { if (seq === h.seq) h.error = `官网配置读取失败：${e.message}`; }
  }

  async function loadReleaseTargetSettings() {
    const rt = releaseTargetSettings, seq = ++rt.seq;
    rt.error = null;
    try {
      const r = await window.ATBActions.release.fetchPublishConfig({ state });
      if (seq !== rt.seq) return;
      rt.value = r.projectReleaseTarget || 'none';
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

  function updateHomepageDraft(input) { if (homepageSettings.busy) return; Object.assign(homepageSettings, input); homepageSettings.message = '有未保存的更改'; }
  function updateReleaseTarget(value) { if (releaseTargetSettings.busy) return; releaseTargetSettings.value = value; releaseTargetSettings.message = '有未保存的更改'; }
  async function saveHomepageSettings(input) {
    const h = homepageSettings;
    if (h.busy) return;
    if (input) updateHomepageDraft(input);
    const project = state.project, seq = ++h.seq;
    const token = {}; h.saveToken = token;
    const mine = () => state.project === project && h.seq === seq;
    h.busy = true; h.error = null; paintSettingsView();
    try {
      const r = await window.ATBActions.release.savePublishConfig({ state: { project } }, { homepageRepoRoot: h.value, productId: h.productId });
      if (!mine()) return;
      h.value = r.config.homepageRepoRoot; h.productId = r.projectProductId || ''; h.message = '已保存。旧预检已失效，请返回发布重新预检。';
    } catch (e) { if (mine()) h.error = `保存失败：${e.message}`; }
    finally { if (h.saveToken === token) { h.busy = false; h.saveToken = null; paintSettingsView(); } }
  }
  async function saveReleaseTargetSettings(value) {
    const rt = releaseTargetSettings;
    if (rt.busy) return;
    if (value != null) updateReleaseTarget(value);
    const project = state.project, seq = ++rt.seq;
    const token = {}; rt.saveToken = token;
    const mine = () => state.project === project && rt.seq === seq;
    rt.busy = true; rt.error = null; paintSettingsView();
    try {
      const r = await window.ATBActions.release.savePublishConfig({ state: { project } }, { releaseTarget: rt.value });
      if (!mine()) return;
      rt.value = r.projectReleaseTarget || 'none'; rt.ascConfigured = !!r.ascConfigured;
      rt.message = '已保存。版本计划页签与发布检查按新目标即时生效。';
    } catch (e) { if (mine()) rt.error = `保存失败：${e.message}`; }
    finally { if (rt.saveToken === token) { rt.busy = false; rt.saveToken = null; paintSettingsView(); } }
  }
  async function returnToRelease() {
    const source = homepageSettings.source;
    if (!source) return;
    if (state.project !== source.project) await switchProject(source.project);
    setView('build');
    await openBuildRelease(source.versionId);
  }
  async function renderSettingsView() {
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
    await loadDispatchSettings(); // BUG-20260920-001：失败局部记录，不再中断整页渲染
    await ensureTaskSettings(true); // REQ-20260908-020：批量任务分区随设置视图实时读取（失败记录于 state.tasks.error）
    await gitLoad;
    await homepageLoad;
    await releaseTargetLoad;
    await layoutLoad;
    paintSettingsView(); // 阶段二：就绪渲染——各分区加载失败各自就近显示原因与重试，互不吞并
  }

  return { homepagePresentation, releaseTargetPresentation, receivePublishSettings, updateHomepageDraft, updateReleaseTarget, saveHomepageSettings, saveReleaseTargetSettings, returnToRelease, renderSettingsView, loadHomepageSettings, loadReleaseTargetSettings, loadDispatchSettings };
}
