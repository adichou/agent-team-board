// 设置域 action：任务设置、派发设置、CLI 命令清单与布局状态探测。
// 两层形态：数据薄壳（fetch* / save* / fetchLayoutState）透传原始响应；
// 业务 action（View–Action 契约，行为覆盖见 web-actions/settings-flow.mjs）承接批量任务
// 设置加载 / 保存收敛与布局检测收敛。REQ-20261210-006 起「官网配置」分区随页面下线移除，
// 本域不再持有官网读取/保存接线（历史配置数据与后端接口不动）。
import { i_fetchApi, i_fetchApiResponse } from './http.mjs';
// REQ-20261217-001 SPEC-03：模块间互调改具名导入，不再经 window.ATBActions 全局。
import { i_dispatchActions } from './dispatch.mjs';

const f_call = (components, pathname, opts = {}) =>
  i_fetchApiResponse(pathname, opts, components.state.project);
const f_post = (components, pathname, payload) => f_call(components, pathname, { method: 'POST', body: payload ?? {} });

const f_fetchTaskSettings = (components) => f_call(components, '/api/tasks/settings');
const f_saveTaskSettings = (components, payload) => f_post(components, '/api/tasks/settings', payload);
const f_fetchDispatchSettings = (components) => f_call(components, '/api/dispatch/settings');
const f_saveDispatchSettings = (components, payload) => f_post(components, '/api/dispatch/settings', payload);
const f_fetchCliCommands = (components) => f_call(components, '/api/cli/commands');
const f_fetchLayoutState = (components, payload) => f_post(components, '/api/layout/state', payload);
// REQ-20261216-004 依赖库本地调试：清单识别（GET，识别结果服务端现算）与统一应用（POST，
// BUG-20261217-022：提交「打算调试哪些库」的完整表态，服务端用一条 npm 命令带上全部要打开的库，
// 回读通过才落盘 depDebug.deps）。
const f_fetchDepDebugList = (components) => f_call(components, '/api/dep-debug/list');
const f_applyDepDebug = (components, payload) => f_post(components, '/api/dep-debug/apply', payload);
// 上架目标配置读写（REQ-20260929-004 起，服务端 /api/build-publish/config）：REQ-20261201-005
// 整文件删除 release 域时把设置页分区共用的两个薄壳一并带走，设置页读取/保存悬空
//（BUG-20261204-005 恢复）——由设置域自持。REQ-20261210-006 起官网配置分区下线，
// 该接口的设置页读取只剩上架目标这一次。
const f_fetchPublishConfig = (project) => i_fetchApi('/api/build-publish/config', {}, project);
const f_savePublishConfig = (project, payload) =>
  i_fetchApi('/api/build-publish/config', { method: 'POST', body: payload ?? {} }, project);
// REQ-20261220-009 SPEC-01：设置「清单对比补充文件」分区——项目级候选 / 补充清单读取（GET，
// 与清单对比 extra 候选同源）、添加 / 改分类（declare）与移出（undeclare）走既有接口、目录
// 预览（preview-dir，id 省略即项目级 main..dev 口径）。数据层校验与落盘位置不变；
// 走 i_fetchApi（非 2xx 抛错、2xx 解包 body），视图层直接拿数据与可操作错误文案。
const f_fetchReleaseDiffDeclares = (components) => i_fetchApi('/api/build/release-diff/declares', {}, components.state.project);
const f_declareReleaseDiffFiles = (components, payload) => i_fetchApi('/api/build/release-diff/declare', { method: 'POST', body: payload ?? {} }, components.state.project);
const f_undeclareReleaseDiffFiles = (components, payload) => i_fetchApi('/api/build/release-diff/undeclare', { method: 'POST', body: payload ?? {} }, components.state.project);
const f_previewReleaseDiffDir = (components, payload) => i_fetchApi('/api/build/release-diff/preview-dir', { method: 'POST', body: payload ?? {} }, components.state.project);
// REQ-20261220-004 设置「受保护路径」只读展示：清单文件位置与当前生效的路径模式（GET，服务端
// 按仓库根现读；缺失 / 损坏形态随载荷带出供页面如实提示。可编辑形态由 REQ-20261221-011 确定）。
const f_fetchProtectedPaths = (components) => i_fetchApi('/api/protected-paths', {}, components.state.project);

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
    // REQ-20261218-001 SPEC-03 / REQ-20261218-014 SPEC-07：技术栈识别结果与显式声明标记随设置返回
    state.tasks.stacks = Array.isArray(r.stacks) ? r.stacks : [];
    state.tasks.languageDeclared = Boolean(r.languageDeclared);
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
  const { state, paintSettingsView, refreshGitState, refreshLayoutState, ensureTaskSettings, releaseTargetSettings, branchCoverageSettings, developmentTestingSettings } = components;
  // 状态默认值由 action 补齐，保留已有草稿和请求代号。
  const defaults = {
    // REQ-20261210-009：npmConfigured（package.json 已配置 npm 发布，锁定 NPM）；代创建状态
    // （creating / createError / createdId）与提示关闭标记（npmPromptDismissed）随分区模型持有。
    release: { value: 'none', loaded: false, busy: false, error: null, message: '', ascConfigured: true, seq: 0, npmConfigured: false, creating: false, createError: null, createdId: null, npmPromptDismissed: false, createSeq: 0 },
    // REQ-20261007-001：项目分支覆盖率开关与开发测试规范（皮下 TDD）两组独立模型；
    // MEIT（模拟环境）模型随 REQ-20261218-009 开关废弃移除。
    branchCoverage: { enabled: false, loaded: false, busy: false, error: null, message: '', policyDoc: null, seq: 0 },
    developmentTesting: { subcutaneousTdd: false, loaded: false, busy: false, error: null, message: '', policyDoc: null, seq: 0 },
  };
  for (const [key, model] of [['release', releaseTargetSettings], ['branchCoverage', branchCoverageSettings], ['developmentTesting', developmentTestingSettings]]) {
    if (!model) continue;
    for (const [name, value] of Object.entries(defaults[key])) if (!Object.hasOwn(model, name)) model[name] = typeof value === 'object' && value !== null ? JSON.parse(JSON.stringify(value)) : value;
  }
  // REQ-20261007-001：新模型缺省容错——View 未注入模型时使用局部缺省对象（不向 View 回写）
  const bc = branchCoverageSettings || JSON.parse(JSON.stringify(defaults.branchCoverage));
  const dt = developmentTestingSettings || JSON.parse(JSON.stringify(defaults.developmentTesting));
  // （ESLint 规则选择动作域随 REQ-20261031-001 代码规范去配置化整体下线：
  //   规则以项目 eslint.config.mjs 接线为准，看板不再读取、保存或同步。）

  // REQ-20261007-001（AM-03）：覆盖率开关展示模型——启用、忙态、读取/保存状态由 action 持有。
  function branchCoveragePolicyPresentation() {
    const b = bc;
    return { b, loading: !b.loaded && !b.error, disabled: !b.loaded || b.busy };
  }

  // REQ-20261007-001（AM-10）：开发测试规范展示模型——皮下 TDD 独立开关；不触碰 DOM。
  function developmentTestingPresentation() {
    const d = dt;
    return {
      d,
      loading: !d.loaded && !d.error,
      disabled: !d.loaded || d.busy,
    };
  }
  function releaseTargetPresentation() {
    const rt = releaseTargetSettings;
    // REQ-20261210-009：locked = 读取成功且 package.json 已配置 npm 发布——NPM 锁定态展示口径。
    return { rt, loading: !rt.loaded && !rt.error, disabled: !rt.loaded || rt.busy, credentialsMissing: rt.loaded && !rt.ascConfigured, locked: rt.loaded && rt.npmConfigured === true };
  }
  // REQ-20261210-009：npm 配置就绪优先于历史存储映射（SC-02）——已配置项目展示值恒为 npm，
  // 存储值只在未配置时回显（保存后落 npm，刷新仍按 npm 展示）。
  function displayTargetOf(r, npmConfigured) { return npmConfigured === true ? 'npm' : r.projectReleaseTarget; }
  async function loadReleaseTargetSettings() {
    const rt = releaseTargetSettings, seq = ++rt.seq;
    rt.busy = false; // BUG-20261102-006：重读即解除展示忙态——旧项目在途保存不继承到新项目（请求代号归属口径）
    rt.error = null;
    try {
      const r = await f_fetchPublishConfig(state.project);
      if (seq !== rt.seq) return;
      rt.npmConfigured = r.npmPublishConfigured === true;
      rt.value = displayTargetOf(r, rt.npmConfigured);
      rt.ascConfigured = !!r.ascConfigured;
      // REQ-20261210-009：重读（切项目 / 重开设置）即重置代创建现场——旧项目的创建反馈与
      // 提示关闭标记不继承到新项目（与 busy 同口径，请求代号归属）。
      rt.creating = false; rt.createError = null; rt.createdId = null; rt.npmPromptDismissed = false;
      rt.loaded = true;
    } catch (e) { if (seq === rt.seq) rt.error = `上架目标读取失败：${e.message}`; }
  }

  async function loadDispatchSettings() {
    state.codex.settingsError = null;
    try {
      if (!state.codex.settings) state.codex.settings = (await i_dispatchActions.fetchDispatchSettings({ state })).settings;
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
  }

  // REQ-20261007-001（AM-09）：更新草稿（皮下 TDD 开关）；保存中不改稿。
  function updateDevelopmentTestingDraft(input) {
    const d = dt;
    if (d.busy || !input || typeof input !== 'object') return;
    if (input.subcutaneousTdd != null) d.subcutaneousTdd = input.subcutaneousTdd === true;
    d.message = '有未保存的更改';
  }

  // REQ-20261007-001（AM-09）：保存开发测试规范（皮下 TDD）；失败保稿、单飞、迟到隔离。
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
    };
  }

  // 规范文档同步状态文案（DOC-01～03）：冲突/失败不得显示为全部成功。
  function policyDocMessage(policyDoc, okText) {
    if (policyDoc.status === 'synced') return `${okText}；项目规范已同步`;
    if (policyDoc.status === 'conflict') return `${okText}；项目规范同步冲突（人工处理后再试）`;
    return `${okText}；项目规范同步失败`;
  }

  // REQ-20261210-009：锁定态只接受 NPM——已配置 npm 发布的项目不允许改选其他目标
  // （界面单项已禁用，此处兜底防脚本直改）。
  function updateReleaseTarget(value) {
    const rt = releaseTargetSettings;
    if (rt.busy) return;
    if (rt.loaded && rt.npmConfigured === true && value !== 'npm') return;
    rt.value = value; rt.message = '有未保存的更改';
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
      const r = await f_savePublishConfig(project, { releaseTarget: rt.value });
      if (!mine()) return;
      rt.npmConfigured = r.npmPublishConfigured === true;
      rt.value = displayTargetOf(r, rt.npmConfigured); rt.ascConfigured = !!r.ascConfigured;
      rt.message = '已保存。发布上传环节按新目标处理。';
    } catch (e) { if (mine()) rt.error = `保存失败：${e.message}`; }
    finally { if (rt.seq === seq) { rt.busy = false; paintSettingsView(); } }
  }
  // REQ-20261210-009（SC-04～09）：未配置 npm 发布的项目选 NPM 后，代用户创建一条补齐
  // npm 发布配置的需求条目（走看板既有公开创建通道 POST /api/new，与「新建需求」表单
  // 同接口）；失败保现场可重试、在途禁用防重复、迟到结果按项目归属丢弃。
  async function createNpmRequirement() {
    const rt = releaseTargetSettings;
    if (rt.creating) return;
    const project = state.project, seq = ++rt.createSeq;
    const mine = () => state.project === project && rt.createSeq === seq;
    rt.creating = true; rt.createError = null; paintSettingsView();
    try {
      const r = await i_fetchApi('/api/new', { method: 'POST', body: {
        type: 'req',
        title: `补齐 npm 发布配置（上架目标选了 NPM：${project}）`,
        description: '项目 package.json 尚未配置 npm 发布，设置页「上架目标」暂无法锁定 NPM。请配置 package.json 的 name 与 publishConfig.registry；配置完成后上架目标会自动锁定为 NPM。',
      } }, project);
      if (!mine()) return;
      rt.createdId = r.id; rt.npmPromptDismissed = false;
      rt.message = `已创建需求条目 ${r.id}`;
    } catch (e) { if (mine()) rt.createError = e.message; }
    finally { if (rt.createSeq === seq) { rt.creating = false; paintSettingsView(); } }
  }
  // REQ-20261210-009（SC-07）：暂不创建——只收起提示，NPM 草稿保留（保存仍按 npm 落盘）。
  function dismissNpmPrompt() {
    const rt = releaseTargetSettings;
    if (rt.creating) return;
    rt.npmPromptDismissed = true;
    paintSettingsView();
  }
  async function renderSettingsView() {
    // 阶段一（REQ-20260909-001）：先渲染加载骨架——任务设置区显示「正在加载任务设置」，
    // 编辑与保存禁用，避免未加载完成就覆盖配置。
    // REQ-20261210-006：官网配置读取随页面下线移除，对本接口只保留上架目标这一次读取。
    state.tasks.loading = true;
    state.git.loading = true;
    state.layout = { loading: true, data: null, error: null, busy: false }; // REQ-20260916-007
    paintSettingsView();
    const releaseTargetLoad = loadReleaseTargetSettings(); // REQ-20260929-004：上架目标分区并行加载
    const gitLoad = refreshGitState(); // REQ-20260911-009：Git 状态与任务设置并行加载
    const layoutLoad = refreshLayoutState(); // REQ-20260916-007：布局检测并行加载
    const branchCoverageLoad = loadBranchCoveragePolicy(); // REQ-20261007-001：覆盖率开关并行加载
    const developmentTestingLoad = loadDevelopmentTestingPolicy(); // REQ-20261007-001：开发测试规范并行加载
    await loadDispatchSettings(); // BUG-20260920-001：失败局部记录，不再中断整页渲染
    await ensureTaskSettings(true); // REQ-20260908-020：批量任务分区随设置视图实时读取（失败记录于 state.tasks.error）
    await gitLoad;
    await releaseTargetLoad;
    await layoutLoad;
    await branchCoverageLoad;
    await developmentTestingLoad;
    paintSettingsView(); // 阶段二：就绪渲染——各分区加载失败各自就近显示原因与重试，互不吞并
  }

  return {
    releaseTargetPresentation, updateReleaseTarget, saveReleaseTargetSettings, renderSettingsView, loadReleaseTargetSettings, loadDispatchSettings,
    // REQ-20261210-009：未配置 npm 项目选 NPM 后的代创建需求条目引导。
    createNpmRequirement, dismissNpmPrompt,
    // REQ-20261007-001：项目覆盖率开关与开发测试规范（AM-01～03 / AM-09）；
    // 库选择核验动作 validateMockEnvironmentSelection 随 REQ-20261218-009 MEIT 废弃移除
    branchCoveragePolicyPresentation, loadBranchCoveragePolicy, saveBranchCoveragePolicy,
    developmentTestingPresentation, loadDevelopmentTestingPolicy, updateDevelopmentTestingDraft, saveDevelopmentTestingPolicy,
  };
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_settingsActions = { fetchProtectedPaths: f_fetchProtectedPaths, fetchTaskSettings: f_fetchTaskSettings, saveTaskSettings: f_saveTaskSettings, fetchReleaseDiffDeclares: f_fetchReleaseDiffDeclares, declareReleaseDiffFiles: f_declareReleaseDiffFiles, undeclareReleaseDiffFiles: f_undeclareReleaseDiffFiles, previewReleaseDiffDir: f_previewReleaseDiffDir, fetchDispatchSettings: f_fetchDispatchSettings, saveDispatchSettings: f_saveDispatchSettings, fetchCliCommands: f_fetchCliCommands, fetchLayoutState: f_fetchLayoutState, fetchDepDebugList: f_fetchDepDebugList, applyDepDebug: f_applyDepDebug, refreshTaskSettingsData: f_refreshTaskSettingsData, saveTaskSettingsFlow: f_saveTaskSettingsFlow, refreshLayoutStateData: f_refreshLayoutStateData, createSettingsInteractionActions: f_createSettingsInteractionActions };
