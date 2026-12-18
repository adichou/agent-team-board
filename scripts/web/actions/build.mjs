// 构建模块业务动作（REQ-20260913-001，由 view 层 build.js 经 createBuildActions 装配）。
// REQ-20261215-004 发布模块整体流程改造：版本计划按版本号创建（不再填名称、不再手选条目），
// 版本计划内为四个页签（基本信息 / 清单对比 / 发布 / 需求和 Bug）；点「发布」直接执行十三步
// 动作清单（from-build 创建运行 + start 启动，不再有预检与二次确认）；稳定性 / 变更记录 /
// 清单对比数据由服务端装配，前端只读展示。分支浏览与同步（分支列表 / 提交记录 / 拓扑图 /
// 同步与推送）沿用既有口径不变。
// REQ-20261216-017 清单对比新增「复制分析提示词」动作：请求服务端按版本计划生成提示词，
// 经剪贴板域直写入口写入（与确认面板等既有复制同通道，无 execCommand 降级——降级会绕开
// 可注入的失败语义），成功 / 失败反馈由视图层固定显示在按钮右侧。
import { i_clipboardActions } from './clipboard.mjs';

const f_BUILD_RULES = {
  RELEASE_POLL_MS: 3000, // 发布执行轮询间隔（运行记录逐笔落盘，3 秒一轮够看进度）
  MAIN_TEST_TICK_MS: 1000, // 全量测试进行中的秒级进度刷新
  OTP_POLL_MS: 2000, // npm 网页验证等待轮询间隔
  STEP_KEYS: ['info', 'diff', 'release', 'items'],
};

function f_createBuildState() { return {
  project: null,
  phase: 'loading', // loading | ready | error
  error: null,
  data: null,          // /api/build/state 响应 { initialized, isRepo, currentBranch, versions }
  tab: 'versions',
  query: '',
  selVerId: null,
  // 版本页签「更多」展开态（本次浏览会话内保持；不进快照，刷新回默认截断）
  versExpanded: false,
  // 版本计划内四个页签：info 基本信息 / diff 清单对比 / release 发布 / items 需求和 Bug
  step: 'info',
  // 新建版本面板：{ version, busy, error }——只填版本号（SPEC-01），候选清单机制已删除
  createPanel: null,
  deleteConfirm: null, deleteBusy: false,
  // 分支浏览状态（沿用既有口径）
  branches: null, branchesPhase: 'idle', branchesError: null,
  logBranch: null, branchLog: null, logPhase: 'idle', logError: null,
  logPage: 1, logPageSize: 50, logRetryTarget: null,
  logQuery: '', logQueryInput: '', logSearchMode: 'filter',
  logSelected: null,
  syncBusy: false, pushBusy: false, pushConfirm: null,
  remoteSynced: false, lastSync: null,
  // 发布页签数据（以 verId 归属隔离）：{ verId, seq, phase, error, runs, config }
  rel: null,
  // 变更记录 / 清单对比缓存（以 verId 归属）：{ verId, phase, error, section | groups,
  //   extra, manual, stack, panel, fileOpen, fileText, filePhase, fileError, collapsed, expanded, promptBusy, promptFeedback }
  // REQ-20261218-015：变更记录缓存另存 lang（读取时的界面语言，语言切换后缓存不再命中），
  // section 正常态带 file（服务端实际读到的 CHANGELOG 文件名，标题来源文件名据此展示）。
  // REQ-20261216-016：collapsed 是左栏分组折叠表（分组键 → true 折叠）；expanded 是右栏
  // 语义差异里已就地展开的折叠段 id 集合（Set），换文件重置。
  // REQ-20261216-018：extra 是未归类候选（「添加文件」面板勾选清单）、manual 是补充清单、
  // stack 是技术栈识别结果；panel 是「添加文件」面板状态。
  // REQ-20261216-017：promptBusy / promptFeedback 为「复制分析提示词」的请求进行中标记与
  // 最近一次成功 / 失败反馈（切换版本即重置）。
  changelog: null,
  diff: null,
  rendered: false, pendingRestore: null,
}; }

function f_createBuildActions(components) {
  if (components.state && Object.keys(components.state).length === 0) Object.assign(components.state, f_createBuildState());
  const {
    RELEASE_POLL_MS = f_BUILD_RULES.RELEASE_POLL_MS,
    MAIN_TEST_TICK_MS = f_BUILD_RULES.MAIN_TEST_TICK_MS,
    OTP_POLL_MS = f_BUILD_RULES.OTP_POLL_MS,
    STEP_KEYS = f_BUILD_RULES.STEP_KEYS,
    TABS = [['versions'], ['branches']],
    LEGACY_STEP_KEY = { link: 'info', plan: 'info', merge: 'release', docs: 'release', docmerge: 'release', beta: 'release' },
    readPushRemote,
    render: renderView,
    short = (hash) => String(hash || '').slice(0, 8),
    state,
    toast,
    notifyState = () => {},
  } = components;
  const post = (path, body) => api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const errOf = async (r, fallback) => {
    const data = await r.json().catch(() => ({}));
    return data.error || `${fallback}（${r.status}）`;
  };
  const releasedOf = (v) => !!(v && (v.released || v.release?.published));
  const publishedOf = (v) => !!v?.release?.published;
  const blockPublished = (v) => {
    if (!publishedOf(v)) return false;
    toast('已发布，版本计划仅可查看；如需调整请新建版本', true);
    return true;
  };
  // 已发布而 npm 上传失败 / 待核对的运行：查询与两步验证入口不受只读锁限制（续跑 publish 步）。
  const npmResumable = (v) => {
    const rel = relOf(v);
    const run = (rel?.runs || []).find((r) => r.status === 'failed' && (r.npmPending || (r.steps || []).some((s) => s.key === 'publish' && (s.otpRequired || /npm/.test(String(s.error || ''))))));
    return !!run;
  };

  function findVersion(id) {
    return (state.data?.versions || []).find((v) => v.id === id) || null;
  }
  function selVersion() {
    return findVersion(state.selVerId);
  }
  // 版本计划状态（SPEC-07：计划中 / 已发布 / 失败等，与现状取值一致）。
  function stageOf(v) {
    if (!v) return '';
    if (v.released || v.release?.published) return '已发布';
    const s = v.status;
    if (s === 'merging') return '合并中';
    if (s === 'failed') return '失败（可重试）';
    return '计划中';
  }
  // 状态标签（徽标）与阶段同口径。
  function versionControls(v) {
    return {
      released: releasedOf(v),
      merging: v?.status === 'merging',
      failed: v?.status === 'failed',
      deleteDisabled: publishedOf(v) || v?.status === 'merging',
    };
  }

  function selectVersion(id) {
    state.selVerId = id;
    state.rel = null;
    state.changelog = null;
    state.diff = null;
    state.step = 'info';
    stopReleasePoll();
    stopMainTestTick();
    stopOtpPoll();
  }

  async function enter(project) {
    const changed = project !== state.project;
    if (changed) {
      Object.assign(state, {
        project: project ?? null, phase: 'loading', error: null, data: null, tab: 'versions',
        selVerId: null, versExpanded: false, step: 'info',
        createPanel: null, rel: null, changelog: null, diff: null,
        deleteConfirm: null, deleteBusy: false,
        branches: null, branchesPhase: 'idle', branchesError: null,
        logBranch: null, branchLog: null, logPhase: 'idle', logError: null,
        logPage: 1, logPageSize: 50, logRetryTarget: null,
        logQuery: '', logQueryInput: '', logSelected: null,
        syncBusy: false, pushBusy: false, pushConfirm: null,
        remoteSynced: false, lastSync: null,
        rendered: false, pendingRestore: state.pendingRestore,
      });
      stopReleasePoll();
      stopMainTestTick();
      stopOtpPoll();
      render(); // 拉取前先呈现加载态
    }
    if (!state.data || changed) {
      await refresh();
      return;
    }
    if (!state.rendered) render();
  }

  function api(path, opts = {}) {
    const sep = path.includes('?') ? '&' : '?';
    const project = state.project ? `${sep}project=${encodeURIComponent(state.project)}` : '';
    return fetch(`/api/build${path}${project}`, opts);
  }

  async function refresh() {
    const prevSel = state.selVerId;
    try {
      const r = await api('/state');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      state.data = data;
      state.phase = 'ready';
      state.error = null;
      // 选中版本失效回落：无选中或已删除 → 取列表最新（缓存仍在时恢复浏览态）
      const ids = new Set((data.versions || []).map((v) => v.id));
      if (!state.selVerId || !ids.has(state.selVerId)) {
        state.selVerId = (data.versions || [])[0]?.id || null;
      }
      applyPendingRestore();
    } catch (e) {
      state.phase = state.data ? 'ready' : 'error';
      state.error = e.message;
    }
    if (state.selVerId !== prevSel) {
      state.rel = null;
      state.changelog = null;
      state.diff = null;
    }
    render();
  }

  /* ---------- 页签与快照 ---------- */

  function setStep(step) {
    const s = STEP_KEYS.includes(step) ? step : 'info';
    if (s !== state.step) {
      state.step = s;
      if (s === 'diff') ensureReleaseDiff();
      if (s === 'info') ensureChangelog();
      if (s === 'release') ensureReleaseData();
    }
    render();
    stopReleasePoll(); // 离开发布步停止执行轮询（返回由 reconcileLifecycle 自愈重启）
    stopMainTestTick();
    stopOtpPoll();
    if (state.step === 'release') ensureReleasePoll();
  }

  function snapshot() {
    return { tab: state.tab, selVerId: state.selVerId, logBranch: state.logBranch, step: STEP_KEYS.includes(state.step) ? state.step : 'info' };
  }
  function restoreView(snap) {
    state.pendingRestore = snap && typeof snap === 'object' ? snap : null;
  }
  function applyPendingRestore() {
    const snap = state.pendingRestore;
    if (!snap) return;
    if (TABS.some(([k]) => k === snap.tab)) state.tab = snap.tab;
    const known = (state.data?.versions || []).some((v) => v.id === snap.selVerId);
    state.selVerId = known ? snap.selVerId : null;
    state.rel = null;
    state.changelog = null;
    state.diff = null;
    state.step = STEP_KEYS.includes(snap.step) ? snap.step : (snap.step && LEGACY_STEP_KEY[snap.step]) || 'info';
    state.logBranch = typeof snap.logBranch === 'string' ? snap.logBranch : null;
    state.pendingRestore = null;
    notifyState?.();
    if (state.tab === 'branches' && !state.branches) loadBranches();
    if (state.logBranch) selectBranch(state.logBranch);
  }
  function setTab(t) {
    state.tab = TABS.some(([k]) => k === t) ? t : 'versions';
    if (state.tab === 'branches' && !state.branches && state.data?.isRepo) loadBranches();
    render();
    notifyState?.();
  }
  function expandVersions() {
    state.versExpanded = true;
    render();
  }
  // 进入、切换、刷新和恢复均经 action 收敛；重复调用不叠加读取与计时器。
  function reconcileLifecycle() {
    if (state.tab !== 'versions' || !state.data?.isRepo) return;
    const v0 = selVersion();
    if (v0 && state.step === 'release' && (!state.rel || state.rel.verId !== v0.id)) ensureReleaseData();
    if (v0 && state.step === 'info' && (!state.changelog || state.changelog.verId !== v0.id)) ensureChangelog();
    if (v0 && state.step === 'diff' && (!state.diff || state.diff.verId !== v0.id)) ensureReleaseDiff();
    ensureReleasePoll();
  }
  function render(...args) { renderView(...args); reconcileLifecycle(); }

  /* ---------- 新建版本面板（SPEC-01：只填版本号） ---------- */

  function suggestNextVersion() {
    let best = null;
    for (const v of state.data?.versions || []) {
      const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v.version || ''));
      if (!m) continue;
      const cur = [Number(m[1]), Number(m[2]), Number(m[3])];
      if (!best
        || cur[0] > best[0]
        || (cur[0] === best[0] && (cur[1] > best[1] || (cur[1] === best[1] && cur[2] > best[2])))) best = cur;
    }
    return best ? `${best[0]}.${best[1]}.${best[2] + 1}` : '0.1.0';
  }
  function openCreatePanel() {
    state.createPanel = { version: suggestNextVersion(), busy: false, error: null };
    render();
  }
  function updateCreateDraft(input) { if (state.createPanel && !state.createPanel.busy) Object.assign(state.createPanel, input); }
  function closeCreatePanel() {
    if (state.createPanel?.busy) return;
    state.createPanel = null;
    render();
  }
  async function submitCreate(input) {
    const p = state.createPanel;
    if (!p || p.busy) return;
    if (input && Object.hasOwn(input, 'version')) p.version = String(input.version ?? '');
    p.busy = true;
    p.error = null;
    render();
    try {
      const r = await post('/version', { version: String(p.version || '').trim() });
      if (!r.ok) throw new Error(await errOf(r, '创建失败'));
      state.createPanel = null;
      state.selVerId = null; // refresh 后自动选中最新（即刚创建的）
      toast('✓ 版本计划已创建');
      await refresh();
    } catch (e) {
      p.busy = false;
      p.error = e.message;
      render();
    }
  }

  /* ---------- 删除版本 ---------- */

  function openDeleteConfirm(verId) {
    if (blockPublished(verId ? findVersion(verId) : selVersion())) return;
    const v = verId ? findVersion(verId) : selVersion();
    if (!v || state.deleteConfirm || state.deleteBusy) return;
    state.deleteConfirm = { verId: v.id };
    render();
  }
  async function doDelete() {
    if (blockPublished(findVersion(state.deleteConfirm?.verId))) return;
    const v = findVersion(state.deleteConfirm?.verId);
    if (!v || state.deleteBusy) return;
    state.deleteBusy = true;
    render();
    try {
      const r = await post('/version/delete', { id: v.id });
      if (!r.ok) throw new Error(await errOf(r, '删除失败'));
      state.deleteConfirm = null;
      toast(`✓ 已删除版本（${v.id}）`);
      await refresh();
    } catch (e) {
      state.deleteConfirm = null;
      toast(`✕ 删除失败：${e.message}`, true);
    } finally {
      state.deleteBusy = false;
      render();
    }
  }
  function closeConfirmation(kind) {
    if (kind === 'delete' && state.deleteBusy) return;
    if (kind === 'push' && state.pushBusy) return;
    if (kind === 'delete') state.deleteConfirm = null;
    if (kind === 'push') state.pushConfirm = null;
    render();
  }

  /* ---------- 变更记录引用（SPEC-05 / SPEC-06） ---------- */

  // REQ-20261218-015：当前界面语言（浏览器侧由 i18n 层维护，localStorage atb.lang；
  // Node 装配环境无 ATBI18N 时按中文处理，同 md-rich.js 防御式读取口径）。
  const f_uiLang = () => {
    try {
      const I = globalThis.ATBI18N;
      return I && typeof I.getLang === 'function' && I.getLang() === 'en' ? 'en' : 'zh';
    } catch { return 'zh'; }
  };

  async function ensureChangelog() {
    const v = selVersion();
    if (!v) return;
    // REQ-20261218-015：缓存按「版本 + 界面语言」归属——语言切换后旧语言缓存不再命中，
    // 自动重取（SPEC-04 即时跟随的重取守卫；同一版本同一语言仍走缓存）。
    const lang = f_uiLang();
    if (state.changelog && state.changelog.verId === v.id && state.changelog.lang === lang && state.changelog.phase !== 'error') return;
    const cache = { verId: v.id, lang, phase: 'loading', error: null, section: null };
    state.changelog = cache;
    render();
    try {
      const r = await api(`/changelog?id=${encodeURIComponent(v.id)}&lang=${lang}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.changelog !== cache) return; // 迟到响应丢弃
      // file 为服务端实际读到的文件名（对应语言命中或回退后的另一语言文件，SPEC-05 标题据此展示）
      cache.section = data.missing
        ? { missing: true }
        : { missing: false, text: String(data.text || ''), file: String(data.file || '') };
      cache.phase = 'idle';
    } catch (e) {
      if (state.changelog !== cache) return;
      cache.phase = 'error';
      cache.error = e.message;
    }
    render();
  }

  // REQ-20261218-015（SPEC-04）：界面语言切换后变更记录即时跟随——i18n 层切换语言后派发
  // atb:lang-change（见 i18n.js f_applyLang），正在看基本信息页签时立即重取（重取期间沿用
  // 既有「正在读取变更记录…」加载态）；其余页签不重取，之后进入基本信息时 ensureChangelog
  // 的语言守卫会自动按新语言重取。只影响展示，不写任何数据。
  function onLangChange() {
    if (state.tab !== 'versions' || !state.data?.isRepo) return;
    if (state.step !== 'info' || !selVersion()) return;
    ensureChangelog();
  }

  /* ---------- 清单对比（SPEC-17 / SPEC-18；REQ-20261216-016 左列表右详情；
     REQ-20261216-018 识别规则与手动补充） ---------- */

  async function ensureReleaseDiff(force = false) {
    const v = selVersion();
    if (!v) return;
    if (!force && state.diff && state.diff.verId === v.id && state.diff.phase !== 'error') return;
    const cache = { verId: v.id, phase: 'loading', error: null, groups: null, extra: [], manual: [], stack: null, panel: null, fileOpen: null, fileText: null, filePhase: 'idle', fileError: null, collapsed: {}, expanded: new Set(), promptBusy: false, promptFeedback: null };
    state.diff = cache;
    render();
    try {
      const r = await api(`/release-diff?id=${encodeURIComponent(v.id)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.diff !== cache) return;
      cache.groups = data.groups || { config: [], api: [], docs: [] };
      cache.extra = Array.isArray(data.extra) ? data.extra : [];
      cache.manual = Array.isArray(data.manual) ? data.manual : [];
      cache.stack = data.stack || null;
      cache.phase = 'idle';
    } catch (e) {
      if (state.diff !== cache) return;
      cache.phase = 'error';
      cache.error = e.message;
    }
    render();
  }
  // REQ-20261216-016：点选左栏文件，右栏加载并渲染该文件的差异详情（选中保持，再点不收起；
  // 未选中时右栏显示提示）。换文件重置折叠段展开状态。
  async function selectDiffFile(path) {
    const d = state.diff;
    if (!d || d.fileOpen === path) return;
    d.fileOpen = path;
    d.fileText = null;
    d.filePhase = 'loading';
    d.fileError = null;
    d.expanded = new Set();
    render();
    await loadDiffFile(path);
  }
  // 右栏差异读取失败后的「重试」：按当前选中文件重新读取。
  async function retryDiffFile() {
    const d = state.diff;
    if (!d || !d.fileOpen) return;
    d.fileText = null;
    d.filePhase = 'loading';
    d.fileError = null;
    d.expanded = new Set();
    render();
    await loadDiffFile(d.fileOpen);
  }
  // 内部：按路径读取单文件差异（selectDiffFile 与 retryDiffFile 共用；版本或选中已变时丢弃回包）。
  async function loadDiffFile(path) {
    const d = state.diff;
    if (!d) return;
    try {
      const r = await api(`/release-diff?id=${encodeURIComponent(d.verId)}&path=${encodeURIComponent(path)}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.diff !== d || d.fileOpen !== path) return;
      d.fileText = String(data.text || '');
      d.filePhase = 'idle';
    } catch (e) {
      if (state.diff !== d || d.fileOpen !== path) return;
      d.filePhase = 'error';
      d.fileError = e.message;
    }
    render();
  }
  // 左栏分组折叠 / 展开（纯界面状态，随版本切换重置）。
  function toggleDiffGroup(key) {
    const d = state.diff;
    if (!d) return;
    d.collapsed = d.collapsed || {};
    d.collapsed[key] = !d.collapsed[key];
    render();
  }
  // 右栏语义差异的折叠段就地展开（diff-view 渲染出的 data-dv-unfold 按钮）；不重置其余折叠段。
  function expandDiffSegment(segId) {
    const d = state.diff;
    if (!d) return;
    if (!(d.expanded instanceof Set)) d.expanded = new Set();
    d.expanded.add(String(segId));
    render();
  }

  /* ---------- 复制分析提示词（REQ-20261216-017 SPEC-02 ～ SPEC-04） ---------- */

  // 清单对比三类是否有任一变更（提示词按钮可用条件之一；与视图层就绪判定同源）。
  function diffHasChanges(d) {
    const g = d?.groups || {};
    return ['config', 'api', 'docs'].some((key) => (g[key] || []).length > 0);
  }

  // 点「复制分析提示词」：请求服务端按版本计划生成提示词 → 剪贴板域直写入口写入 →
  // 按钮旁成功 / 失败反馈（视图层渲染 state.diff.promptFeedback）。生成接口失败或剪贴板
  // 写入失败都不出成功提示、原剪贴板内容保持原样，按钮恢复可点后再点即重试；重复点击
  // 按新请求处理（请求进行中短暂禁用防重复触发）。三类全空时按钮应已禁用，这里防御直调。
  async function copyDiffPrompt() {
    const v = selVersion();
    const d = state.diff;
    if (!v || !d || d.verId !== v.id || d.phase !== 'idle' || d.promptBusy || !diffHasChanges(d)) return;
    d.promptBusy = true;
    d.promptFeedback = null;
    render();
    let feedback;
    try {
      const r = await post('/release-diff/prompt', { id: v.id });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `生成失败（${r.status}）`);
      if (state.diff !== d) return; // 迟到响应丢弃（版本切换 / 数据重载后不再动当前状态）
      await i_clipboardActions.writeText(String(data.prompt || '')); // 门面直写，失败抛错 → 失败反馈
      feedback = { ok: true, text: '✓ 已复制分析提示词：粘贴到 AI Agent 会话即可开始分析' };
    } catch (e) {
      if (state.diff !== d) return;
      feedback = { ok: false, text: `✕ 复制失败：${e.message}` };
    }
    d.promptBusy = false;
    d.promptFeedback = feedback;
    render();
  }

  /* ---------- 清单对比手动补充（REQ-20261216-018 SPEC-05 ～ SPEC-07） ---------- */

  // 「添加文件」面板状态挂在 diff 缓存上（切版本随缓存整体失效）：{ category, checked, manual,
  //   error, busy, dir, dirBusy, dirPreview, dirStatus }。
  // REQ-20261218-017：dir / dirBusy / dirPreview / dirStatus 为「按目录批量添加」的目录输入值、
  // 预览请求进行中标记、待确认预览（{ directory, paths, total }）与最近一次反馈（空结果 /
  // 路径无效 / 读取失败；改动目录输入即清除预览与反馈）。
  const f_DIFF_CATEGORIES = ['config', 'api', 'docs'];
  // 打开面板：页签右上「添加文件」不预选（落 config），分组旁「＋」预选该组（SPEC-05）。
  function openDiffAddPanel(category = '') {
    const d = state.diff;
    if (!d) return;
    d.panel = { category: f_DIFF_CATEGORIES.includes(category) ? category : 'config', checked: {}, manual: '', error: null, busy: false, dir: '', dirBusy: false, dirPreview: null, dirStatus: null };
    render();
  }
  function closeDiffAddPanel() {
    const d = state.diff;
    if (!d) return;
    d.panel = null;
    render();
  }
  // 勾选 / 取消勾选未归类文件候选。
  function toggleDiffAddFile(path, checked) {
    const p = state.diff?.panel;
    if (!p) return;
    if (checked) p.checked[String(path)] = true;
    else delete p.checked[String(path)];
    render();
  }
  // 切换目标分类（单选钮）。不整帧重绘，避免打断点选节奏。
  function updateDiffAddCategory(category) {
    const p = state.diff?.panel;
    if (!p || !f_DIFF_CATEGORIES.includes(category)) return;
    p.category = category;
  }
  // 手填路径输入（逗号 / 换行分隔多个）。只存值不重绘，保持输入焦点。
  function updateDiffAddManual(text) {
    const p = state.diff?.panel;
    if (!p) return;
    p.manual = String(text ?? '');
  }
  // 目录路径输入（REQ-20261218-017 SPEC-02）。只存值不重绘（保持输入焦点）；改动目录输入
  // 即清除待确认预览与反馈——旧预览不再对应新输入，确认必须重新预览。
  function updateDiffAddDir(text) {
    const p = state.diff?.panel;
    if (!p) return;
    p.dir = String(text ?? '');
    p.dirPreview = null;
    p.dirStatus = null;
  }
  // 「预览目录」（REQ-20261218-017 SPEC-02 / SPEC-03）：请求服务端按当前版本对比过滤该目录
  // （含子目录）的变更文件。加载中禁用确认；空输入直接提示不发请求；无匹配 / 路径无效 /
  // 读取失败都以状态行反馈并保留输入（改完再点预览即重试），预览本身不写入清单。
  async function previewDiffAddDir() {
    const d = state.diff;
    const p = d?.panel;
    if (!p || p.dirBusy) return;
    const directory = String(p.dir || '').trim();
    p.dirPreview = null;
    if (!directory) {
      p.dirStatus = { ok: false, text: '请先填写要预览的目录路径（仓库根相对目录，如 docs/guide）' };
      render();
      return;
    }
    p.dirBusy = true;
    p.dirStatus = null;
    render();
    try {
      const r = await post('/release-diff/preview-dir', { id: d.verId, directory });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `预览失败（${r.status}）`);
      if (state.diff !== d || d.panel !== p) return; // 迟到响应丢弃（版本切换 / 面板重开后不再动当前状态）
      const paths = Array.isArray(data.paths) ? data.paths : [];
      p.dirPreview = paths.length ? { directory: String(data.directory || directory), paths, total: Number(data.total ?? paths.length) } : null;
      p.dirStatus = paths.length ? null : { ok: true, text: '没有符合条件的变更文件，请选择其他目录。' };
    } catch (e) {
      if (state.diff !== d || d.panel !== p) return;
      p.dirStatus = { ok: false, text: e.message };
    }
    p.dirBusy = false;
    render();
  }
  // 「确认添加」（REQ-20261218-017 SPEC-02）：把预览清单按所选分类批量登记——与逐文件添加
  // 共用 declare 接口、去重与跨版本保存规则；成功后关面板并强制刷新清单对比。
  async function confirmDiffAddDir() {
    const d = state.diff;
    const p = d?.panel;
    const paths = (p?.dirPreview?.paths || []).map((row) => row.path).filter(Boolean);
    if (!p || p.busy || p.dirBusy || !paths.length) return;
    p.busy = true;
    p.error = null;
    render();
    try {
      const r = await post('/release-diff/declare', { paths, category: p.category });
      if (!r.ok) throw new Error(await errOf(r, '添加失败'));
      d.panel = null;
      toast('✓ 已添加到清单对比，添加的文件在之后的版本里也会带上');
      await ensureReleaseDiff(true);
    } catch (e) {
      if (state.diff !== d) return;
      p.busy = false;
      p.error = e.message;
    }
    render();
  }
  // 提交添加：勾选 + 手填合并成路径清单；成功后关面板并强制刷新清单对比（补充按项目
  // 落盘、跨版本沿用，当前与之后的版本立即生效——SPEC-06）。
  async function submitDiffAdd() {
    const d = state.diff;
    const p = d?.panel;
    if (!p || p.busy) return;
    const manualPaths = p.manual.split(/[\n,，]/).map((s) => s.trim()).filter(Boolean);
    const paths = [...Object.keys(p.checked), ...manualPaths];
    if (!paths.length) {
      p.error = '请先勾选文件或手填至少一个路径';
      render();
      return;
    }
    p.busy = true;
    p.error = null;
    render();
    try {
      const r = await post('/release-diff/declare', { paths, category: p.category });
      if (!r.ok) throw new Error(await errOf(r, '添加失败'));
      d.panel = null;
      toast('✓ 已添加到清单对比，添加的文件在之后的版本里也会带上');
      await ensureReleaseDiff(true);
    } catch (e) {
      if (state.diff !== d) return;
      p.busy = false;
      p.error = e.message;
    }
    render();
  }
  // 行上「移出」：从补充清单删除，回到默认规则归类（通常不再列出）；列表随后强制刷新。
  async function removeDiffDeclare(path) {
    const d = state.diff;
    if (!d) return;
    try {
      const r = await post('/release-diff/undeclare', { paths: [String(path || '')] });
      if (!r.ok) throw new Error(await errOf(r, '移出失败'));
      toast('✓ 已移出补充清单，该文件回到默认规则归类');
    } catch (e) {
      toast(`✕ 移出失败：${e.message}`, true);
      return;
    }
    await ensureReleaseDiff(true);
  }

  /* ---------- 发布页签（十三步动作清单） ---------- */

  function defaultRel(verId) {
    return { verId, seq: 0, phase: 'idle', error: null, runs: null, config: null, publishError: null, mainTestPending: null, otpCode: null, otpHint: null };
  }
  // 当前版本对应的发布页签数据（版本不匹配视为未加载——切换版本 / 项目后整体替换）
  function relOf(v) {
    return state.rel && state.rel.verId === v?.id ? state.rel : null;
  }
  // 拉取当前版本的发布运行记录（GET state 后按 bldId 过滤；只读）。
  async function ensureReleaseData(force = false) {
    const v = selVersion();
    if (!v) return;
    const rel = relOf(v);
    if (rel && rel.phase === 'ready' && !force) return;
    const mine = state.rel && state.rel.verId === v.id ? state.rel : defaultRel(v.id);
    state.rel = mine;
    mine.seq += 1;
    const seq = mine.seq;
    mine.phase = 'loading';
    mine.error = null;
    render();
    try {
      const r = await fetch(`/api/build-publish/state?project=${encodeURIComponent(state.project || '')}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.rel !== mine || mine.seq !== seq) return; // 迟到响应丢弃
      mine.runs = (data.runs || []).filter((x) => x.bldId === v.id);
      mine.config = data.config || null;
      mine.phase = 'ready';
    } catch (e) {
      if (state.rel !== mine || mine.seq !== seq) return;
      mine.phase = 'error';
      mine.error = e.message;
    }
    render();
  }
  function refreshReleasePane() {
    return ensureReleaseData(true).finally(() => render());
  }
  // 发布执行轮询：运行进行中每 3 秒读一次；结束（succeeded / failed / canceled）刷新出结果。
  function stopReleasePoll() {
    if (state.releasePollTimer) {
      clearInterval(state.releasePollTimer);
      state.releasePollTimer = null;
    }
  }
  function ensureReleasePoll() {
    if (state.tab !== 'versions' || state.step !== 'release') { stopReleasePoll(); return; }
    const rel = state.rel;
    if (!rel || rel.phase !== 'ready') return; // 数据未就绪：ensureReleaseData 就绪后自愈重启
    // BUG-20261219-003：启动 / 重试请求在途（busyStart）时运行可能仍是 draft（页面不渲染、下方
    // running 条件不成立），同样维持轮询兜底拉取，直到运行进入 running 或请求返回。
    if (!(rel.runs || []).some((r) => ['running'].includes(r.status)) && !rel.busyStart) return;
    if (state.releasePollTimer) return;
    state.releasePollTimer = setInterval(() => { releasePoll(); }, RELEASE_POLL_MS);
  }
  async function releasePoll() {
    const rel = state.rel;
    if (!rel || rel.phase !== 'ready') { stopReleasePoll(); return; }
    const active = (rel?.runs || []).find((r) => ['running'].includes(r.status));
    if (!active) {
      // BUG-20261219-003：启动 / 重试在途而运行尚未进入 running（首次拉取可能先于服务端置
      // running，拉到被页面过滤的 draft），兜底刷新发布数据等运行出现；在途结束后无 running 则停表。
      if (rel.busyStart) { await ensureReleaseData(true); return; }
      stopReleasePoll(); return;
    }
    try {
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(active.id)}?project=${encodeURIComponent(state.project || '')}`);
      const data = await r.json();
      if (!r.ok) return; // 单轮失败静默，下轮再试
      if (state.rel !== rel) { stopReleasePoll(); return; }
      const run = data.run;
      rel.runs = [run, ...(rel.runs || []).filter((x) => x.id !== run.id)];
      if (!['running'].includes(run.status)) {
        stopReleasePoll();
        await ensureReleaseData(true);
      }
      render();
    } catch (error) { console.debug('build：发布执行轮询单轮失败，下轮再试', error); }
  }
  // 点「发布」（SPEC-20）：from-build 创建运行 + start 直接启动，不再有预检与二次确认；
  // 不该发布的版本由前四步检查拦住（失败原因在运行记录里逐步可见）。
  async function doPublishStart() {
    const v = selVersion();
    if (!v || publishedOf(v)) return;
    const rel = relOf(v);
    if ((rel?.runs || []).some((r) => r.status === 'running')) return; // 已在发布执行中
    state.rel = state.rel && state.rel.verId === v.id ? state.rel : defaultRel(v.id);
    const mine = state.rel;
    mine.publishError = null;
    mine.busyStart = true;
    render();
    try {
      const q = `project=${encodeURIComponent(state.project || '')}`;
      const created = await fetch(`/api/build-publish/from-build?${q}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bldId: v.id, version: v.version || '' }),
      });
      const cdata = await created.json();
      if (!created.ok) throw new Error(cdata.error || `创建发布失败（${created.status}）`);
      const runId = cdata.run?.id;
      if (!runId) throw new Error('发布运行创建成功但未返回运行编号');
      // BUG-20261219-003：运行创建即发出启动并刷新发布数据，进度不等启动请求返回（服务端十三步
      // 执行完才响应，等它会让界面停在「启动中…」）；启动请求只用于错误回填，busyStart 在途期间
      // 由执行轮询兜底拉取，运行进入 running 后既有 3 秒轮询接管进度展示。
      const started = fetch(`/api/build-publish/run/${encodeURIComponent(runId)}/start?${q}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      await ensureReleaseData(true);
      const sres = await started;
      const sdata = await sres.json();
      if (!sres.ok) throw new Error(sdata.error || `启动发布失败（${sres.status}）`);
      await ensureReleaseData(true); // 响应回来补一次终态对账（轮询间隙兜底）
    } catch (e) {
      mine.publishError = e.message;
    } finally {
      mine.busyStart = false;
      render();
    }
  }
  // 重试（SPEC-22）：从失败的那一步继续，已成功 / 已跳过的步骤不重做（同一运行 start/retry 续跑）。
  async function doPublishRetry(runId) {
    if (!runId) return;
    const mine = state.rel;
    if (!mine) return;
    mine.publishError = null;
    mine.busyStart = true;
    render();
    try {
      const pending = fetch(`/api/build-publish/run/${encodeURIComponent(runId)}/retry?project=${encodeURIComponent(state.project || '')}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
      // BUG-20261219-003：与「发布」同口径——重试请求只用于错误回填，进度不等它返回；
      // busyStart 在途期间由执行轮询兜底拉取，运行进入 running 后既有 3 秒轮询接管进度展示。
      await ensureReleaseData(true);
      const r = await pending;
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `重试失败（${r.status}）`);
      await ensureReleaseData(true); // 响应回来补一次终态对账（轮询间隙兜底）
    } catch (e) {
      mine.publishError = e.message;
    } finally {
      mine.busyStart = false;
      render();
    }
  }
  // 取消运行（running 时置取消标记 / 其余置已取消；已发布不回退）。
  async function doPublishCancel(runId) {
    if (!runId) return;
    try {
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(runId)}/cancel?project=${encodeURIComponent(state.project || '')}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `取消失败（${r.status}）`);
      await ensureReleaseData(true);
    } catch (e) {
      toast(`✕ ${e.message}`, true);
    }
    render();
  }

  /* ---------- 全量测试进度秒级刷新 ---------- */
  function stopMainTestTick() {
    if (state.mainTestTimer) {
      clearInterval(state.mainTestTimer);
      state.mainTestTimer = null;
    }
  }
  function ensureMainTestTick() {
    if (state.tab !== 'versions' || state.step !== 'release') { stopMainTestTick(); return; }
    const rel = state.rel;
    const run = (rel?.runs || []).find((r) => r.status === 'running' && r.mainTest?.phase === 'testing');
    if (!run) { stopMainTestTick(); return; }
    if (state.mainTestTimer) return;
    state.mainTestTimer = setInterval(() => {
      const cur = (state.rel?.runs || []).find((r) => r.status === 'running' && r.mainTest?.phase === 'testing');
      if (!cur) { stopMainTestTick(); return; }
      releasePoll();
    }, MAIN_TEST_TICK_MS);
  }
  /* ---------- npm 结果查询与两步验证 ---------- */
  function stopOtpPoll() {
    if (state.otpPollTimer) {
      clearInterval(state.otpPollTimer);
      state.otpPollTimer = null;
    }
  }
  function ensureOtpPoll() {
    if (state.tab !== 'versions' || state.step !== 'release') { stopOtpPoll(); return; }
    const rel = state.rel;
    if (!(rel?.runs || []).some((r) => r.status === 'running' && r.otp)) return;
    if (state.otpPollTimer) return;
    state.otpPollTimer = setInterval(async () => {
      const active = (state.rel?.runs || []).find((r) => r.status === 'running' && r.otp);
      if (!active) { stopOtpPoll(); return; }
      try {
        const r = await fetch(`/api/build-publish/run/${encodeURIComponent(active.id)}?project=${encodeURIComponent(state.project || '')}`);
        const data = await r.json();
        if (!r.ok) return;
        const run = data.run;
        if (state.rel) {
          state.rel.runs = [run, ...(state.rel.runs || []).filter((x) => x.id !== run.id)];
          if (!['running'].includes(run.status)) { stopOtpPoll(); await ensureReleaseData(true); }
          render();
        }
      } catch (error) { console.debug('build：npm 网页验证轮询单轮失败，下轮再试', error); }
    }, OTP_POLL_MS);
  }
  function otpTargetRun(rel) {
    return (rel?.runs || []).find((r) => r.status === 'failed' && (r.npmPending || (r.steps || []).some((s) => s.key === 'publish' && s.otpRequired))) || null;
  }
  async function doNpmQuery(runIdArg) {
    const rel = state.rel;
    const run = otpTargetRun(rel);
    const runId = runIdArg || run?.id;
    if (!rel || !runId) return;
    try {
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(runId)}/query?project=${encodeURIComponent(state.project || '')}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `查询失败（${r.status}）`);
      if (state.rel !== rel) return;
      const updated = data.run;
      rel.runs = [updated, ...(rel.runs || []).filter((x) => x.id !== updated.id)];
      if (['succeeded', 'failed'].includes(updated.status)) await ensureReleaseData(true);
      toast(updated.status === 'succeeded' ? '✓ 已确认：仓库已有该版本，发布完成' : `查询完成：${updated.error?.message || '仍有待核对事项'}`);
    } catch (e) {
      toast(`✕ ${e.message}`, true);
    }
    render();
  }
  // 补传（BUG-20261218-019）：查询确认版本缺失后，用原运行产物按原包名 / 版本 / 仓库补一次上传，
  // 成功后写回原发布运行；失败与结果待核对的反馈与查询同通道。
  async function doNpmUpload(runId) {
    const rel = state.rel;
    if (!rel || !runId) return;
    try {
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(runId)}/upload?project=${encodeURIComponent(state.project || '')}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `补传失败（${r.status}）`);
      if (state.rel !== rel) return;
      const updated = data.run;
      rel.runs = [updated, ...(rel.runs || []).filter((x) => x.id !== updated.id)];
      if (['succeeded', 'failed'].includes(updated.status)) await ensureReleaseData(true);
      toast(updated.status === 'succeeded' ? '✓ 补传完成：npm 结果已写回原发布运行' : `补传未完成：${updated.error?.message || '仍有待核对事项'}`);
    } catch (e) {
      toast(`✕ ${e.message}`, true);
    }
    render();
  }
  async function doNpmOtpSubmit(codeArg) {
    const rel = state.rel;
    const run = otpTargetRun(rel);
    if (!rel || !run) return;
    const code = String(codeArg ?? rel.otpCode ?? '').trim();
    if (!code) { rel.otpHint = '请输入验证码'; render(); return; }
    rel.otpHint = null;
    try {
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(run.id)}/verify-otp?project=${encodeURIComponent(state.project || '')}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ otp: code }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `验证失败（${r.status}）`);
      if (state.rel !== rel) return;
      const updated = data.run;
      rel.runs = [updated, ...(rel.runs || []).filter((x) => x.id !== updated.id)];
      if (['succeeded', 'failed'].includes(updated.status)) await ensureReleaseData(true);
    } catch (e) {
      toast(`✕ ${e.message}`, true);
    }
    render();
  }
  async function doNpmWebAuth() {
    const rel = state.rel;
    const run = otpTargetRun(rel);
    if (!rel || !run) return;
    try {
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(run.id)}/web-auth?project=${encodeURIComponent(state.project || '')}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `发起网页验证失败（${r.status}）`);
      if (state.rel !== rel) return;
      const updated = data.run;
      rel.runs = [updated, ...(rel.runs || []).filter((x) => x.id !== updated.id)];
      ensureOtpPoll();
      render();
    } catch (e) {
      toast(`✕ ${e.message}`, true);
    }
  }
  async function doNpmWebAuthCancel() {
    const rel = state.rel;
    const active = (rel?.runs || []).find((r) => r.status === 'running' && r.otp);
    if (!rel || !active) return;
    try {
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(active.id)}/cancel?project=${encodeURIComponent(state.project || '')}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `取消失败（${r.status}）`);
      if (state.rel !== rel) return;
      const updated = data.run;
      rel.runs = [updated, ...(rel.runs || []).filter((x) => x.id !== updated.id)];
      stopOtpPoll();
      await ensureReleaseData(true);
    } catch (e) {
      toast(`✕ ${e.message}`, true);
    }
    render();
  }

  /* ---------- 分支浏览（沿用既有口径） ---------- */

  async function loadBranches() {
    state.branchesPhase = 'loading';
    state.branchesError = null;
    render();
    try {
      const r = await api('/branches');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      state.branches = data;
      state.branchesPhase = 'idle';
    } catch (e) {
      state.branchesPhase = 'error';
      state.branchesError = e.message;
    }
    render();
  }

  async function loadLog(page = 1) {
    const branch = state.logBranch;
    if (!branch) return;
    const prev = { page: state.logPage, data: state.branchLog, branch: state.branchLog?.branch };
    state.logPage = Math.max(1, Math.floor(page) || 1);
    state.logPhase = 'loading';
    state.logError = null;
    render();
    try {
      const size = state.logPageSize;
      const q = state.logQuery ? `&q=${encodeURIComponent(state.logQuery)}&mode=${state.logSearchMode}` : '';
      const r = await api(`/branch-log?branch=${encodeURIComponent(branch)}&limit=${size}&offset=${(state.logPage - 1) * size}${q}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      state.branchLog = data;
      state.logPhase = 'idle';
      state.logRetryTarget = null;
    } catch (e) {
      state.logError = e.message;
      if (prev.data && prev.branch === branch) {
        state.logPage = prev.page;
        state.logPhase = 'idle';
        state.logRetryTarget = Math.max(1, Math.floor(page) || 1);
      } else {
        state.branchLog = null;
        state.logPhase = 'error';
      }
    }
    render();
  }

  function selectBranch(branch, page = 1) {
    if (branch !== state.logBranch) {
      state.logQuery = '';
      state.logQueryInput = '';
      state.logSelected = null;
    }
    state.logBranch = branch;
    return loadLog(page);
  }

  function setLogSearchMode(mode) {
    const m = mode === 'filter' ? 'filter' : 'highlight';
    if (m === state.logSearchMode) return;
    state.logSearchMode = m;
    if (state.logQuery) return loadLog(1);
    render();
  }

  function submitLogSearch() {
    if (state.logPhase === 'loading') return;
    state.logQuery = String(state.logQueryInput || '').trim();
    return loadLog(1);
  }

  function clearLogSearch() {
    if (state.logPhase === 'loading') return;
    state.logQuery = '';
    state.logQueryInput = '';
    return loadLog(1);
  }

  function gotoLogPage(page) {
    if (!state.logBranch) return;
    const total = Number(state.branchLog?.total ?? 0);
    const pages = Math.max(1, Math.ceil(total / state.logPageSize));
    const p = Math.max(1, Math.min(pages, Math.floor(page) || 1));
    if (p === state.logPage && state.logPhase === 'idle' && !state.logError) return;
    loadLog(p);
  }

  function retryLogPage() {
    const target = state.logRetryTarget;
    state.logRetryTarget = null;
    loadLog(target ?? state.logPage);
  }

  function setLogPageSize(size) {
    const n = [20, 50, 100].includes(Number(size)) ? Number(size) : 50;
    if (n === state.logPageSize && !state.logError) return;
    state.logPageSize = n;
    if (state.logBranch) loadLog(1);
  }

  function selectLogRow(hash, { toggle = false } = {}) {
    if (toggle && state.logSelected === hash) { state.logSelected = null; render(); return false; }
    if (state.logSelected === hash) return false;
    state.logSelected = hash;
    render();
    return true;
  }

  function branchHasUpstream(branch) {
    const local = (state.branches?.local || []).find((b) => (b.name || b) === branch);
    return !!local?.upstream;
  }

  function openPushConfirm(branch) {
    if (state.pushBusy) return;
    state.pushConfirm = { branch };
    render();
  }

  async function doSync() {
    if (state.syncBusy) return;
    state.syncBusy = true;
    render();
    try {
      const r = await post('/sync', {});
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `同步失败（${r.status}）`);
      const pushed = data.pushed || [];
      const failed = data.failed || [];
      state.remoteSynced = true;
      state.lastSync = { pushed, failed, skipped: data.skipped || [], remote: data.remote || 'origin' };
      const mainNote = state.lastSync.skipped.includes('main') ? '；main 已跳过，请通过发布流程推送' : '';
      if (failed.length) {
        toast(`✕ 同步完成但部分推送失败：${failed.map((f) => f.branch).join('、')}（${failed[0].error || '未知原因'}）${mainNote}`, true);
      } else if (pushed.length) {
        toast(`✓ 已同步远端：fetch 完成，已推送 ${pushed.map((p) => p.branch).join('、')} → ${state.lastSync.remote}${mainNote}`);
      } else if (mainNote) {
        toast('✓ 已同步远端：fetch 完成，没有可推送的开发分支；main 必须通过发布流程推送');
      } else {
        toast('✓ 已同步远端：fetch 完成，无可推送的开发分支');
      }
      await loadBranches();
      if (state.logBranch) await selectBranch(state.logBranch);
    } catch (e) {
      toast(`✕ 同步远端失败：${e.message}`);
    } finally {
      state.syncBusy = false;
      render();
    }
  }

  async function doPush() {
    const p = state.pushConfirm;
    if (!p || state.pushBusy) return;
    state.pushConfirm = null;
    state.pushBusy = true;
    render();
    try {
      const remote = readPushRemote() || 'origin';
      const r = await post('/push', { remote, branch: p.branch });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `推送失败（${r.status}）`);
      toast(`✓ 已推送 ${p.branch} → ${data.remoteBranch || remote}${data.setUpstream ? '（已建立上游跟踪）' : ''}`);
      await loadBranches();
    } catch (e) {
      toast(`✕ 推送失败：${e.message}`);
    } finally {
      state.pushBusy = false;
      render();
    }
  }

  /* ---------- 版本搜索（沿用既有口径） ---------- */

  function filteredVersions() {
    return state.data?.versions || [];
  }
  function versionMatches(v, q) {
    return `${v.id} ${v.version || ''} ${(v.items || []).map((x) => x.itemId).join(' ')}`.toLowerCase().includes(q);
  }
  function searchHits() {
    const q = String(state.query || '').trim().toLowerCase();
    if (!q) return [];
    return (state.data?.versions || []).filter((v) => versionMatches(v, q))
      .map((v) => ({ id: v.id, title: v.version ? `${v.id} · ${v.version}` : v.id, sub: `${(v.items || []).length} 个关联单 · ${stageOf(v)}` }));
  }
  function setQuery(q) {
    state.query = String(q ?? '');
    render();
  }

  return {
    // 状态与基础
    state, api, post, errOf,
    // 生命周期
    enter, refresh, render, reconcileLifecycle,
    selectVersion, setStep, setTab, expandVersions,
    snapshot, restoreView, applyPendingRestore,
    // 版本与搜索
    findVersion, selVersion, filteredVersions, setQuery, searchHits, stageOf, versionControls,
    releasedOf, publishedOf, blockPublished, npmResumable,
    // 新建 / 删除
    openCreatePanel, closeCreatePanel, updateCreateDraft, submitCreate, suggestNextVersion,
    openDeleteConfirm, doDelete, closeConfirmation,
    // 变更记录 / 清单对比
    ensureChangelog, ensureReleaseDiff, selectDiffFile, retryDiffFile, toggleDiffGroup, expandDiffSegment,
    onLangChange, // REQ-20261218-015：语言切换即时跟随（视图随 atb:lang-change 调用）
    openDiffAddPanel, closeDiffAddPanel, toggleDiffAddFile, updateDiffAddCategory,
    updateDiffAddManual, updateDiffAddDir, previewDiffAddDir, confirmDiffAddDir,
    submitDiffAdd, removeDiffDeclare,
    copyDiffPrompt, diffHasChanges,
    // 发布
    defaultRel, relOf, ensureReleaseData, refreshReleasePane,
    stopReleasePoll, ensureReleasePoll, releasePoll, doPublishStart, doPublishRetry, doPublishCancel,
    stopMainTestTick, ensureMainTestTick,
    stopOtpPoll, ensureOtpPoll, otpTargetRun,
    doNpmQuery, doNpmUpload, doNpmOtpSubmit, doNpmWebAuth, doNpmWebAuthCancel,
    // 分支浏览
    loadBranches, loadLog, selectBranch, setLogSearchMode, submitLogSearch, clearLogSearch,
    gotoLogPage, retryLogPage, setLogPageSize, selectLogRow, branchHasUpstream,
    openPushConfirm, doSync, doPush,
  };
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_buildActions = { createBuildState: f_createBuildState, BUILD_RULES: f_BUILD_RULES, createBuildActions: f_createBuildActions };
