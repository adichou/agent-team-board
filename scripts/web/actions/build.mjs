// 业务初始值由 action 持有，经典脚本在桥就绪后补齐空容器。
// REQ-20261211-007 SC-5：去掉开关需求单创建复用 items 域动作（包内协作，桥接前聚合）。
import { i_itemsActions } from './items.mjs';

function f_createBuildState() { return {
    project: null,
    phase: 'loading', // loading | ready | error
    error: null,
    data: null,          // /api/build/state 响应 { initialized, isRepo, currentBranch, versions }
    tab: 'versions',
    query: '',
    selVerId: null,
    // REQ-20261207-004 SPEC-03：版本页签「更多」展开态——true 后一次性渲染全部版本页签，
    // 本次浏览会话内保持（轮询 / 数据刷新重渲染不回缩）；不进快照（刷新页面回默认截断），
    // 切换项目时随 enter 重置
    versExpanded: false,
    // REQ-20260915-003：关联条目联合列表搜索与分页——itemsQuery 为已生效关键词（空 = 全量），
    // itemsQueryInput 为输入框草稿（重渲染回填防丢字），itemsPage 当前页（1 起）；
    // 切换版本清空搜索并回第一页，数据减少导致页码越界时回落最后有效页（渲染时校正回写）
    itemsQuery: '',
    itemsQueryInput: '',
    itemsPage: 1,
    edit: null,          // { id, field: 'name'|'desc' } 行内编辑态
    // REQ-20260921-014 概况页签显式编辑态 { id, name, description, error, busy }——按版本
    // id 归属（切换版本 / 步骤 / 项目即清空回展示态，不把未保存草稿静默写入）
    planEdit: null,
    createPanel: null,   // { candidates, picked:Set, broadOpen:Set, name, totalCandidates, busy, error, loadError, flags, flagPicked:Set, flagBusy }
                         // REQ-20261211-007：flags 为特性开关提示区装载态（null=加载中 / { list } 正常 /
                         // { error } 失败态）；flagPicked 为勾选集合，flagBusy 创建去掉单期间防重复。
    addPanel: null,      // { verId, candidates, picked:Set, broadOpen:Set, totalCandidates, busy, error, loadError }
    //（totalCandidates：候选接口占用过滤前的「待测试中已合入」条目总数，用于空态区分
    // 「无待测试已合入条目」与「候选条目均已被版本占用」——BUG-20260914-004、
    // REQ-20261210-003 候选口径改「待测试中已合入」。REQ-20260927-002：关联提交不再单选
    // （commits 单值 map 移除），勾选条目即整组自动关联其全部自动口径提交（候选行
    // commitMeta 直读）；broadOpen 为宽口径命中折叠行展开状态）
    // { verId, text, parsed, draft, error, busy, copied }  AI 完善弹窗（提示词与回答回填）
    // parsed: parseAnswer 成功结果；draft: { name, description } 回填编辑表单当前值（REQ-20260913-006，
    // 解析时以解析结果预填，编辑 / 后台重渲染前从输入框同步，应用保存该值而非解析原值）
    answer: null,
    // BUG-20260913-005：弹窗「去新建 XX 会话」宿主探测——状态机与 app.js state.workspaceApps
    // 同款；模块级缓存且不随 enter(project) 重置（宿主安装是机器级事实，与项目无关）
    workspaceApps: { zcode: undefined, codex: undefined, loaded: false, probing: false, failed: false },
    mergeConfirm: null,  // { verId }
    pushConfirm: null,   // { branch }
    mergeBusy: false,
    deleteConfirm: null, // { verId } REQ-20260913-004 删除确认弹窗
    deleteBusy: false,
    // BUG-20260928-012 发布直线流程会话态（点击「发布」→ 检查提示 → 二次确认 → 执行）：
    // { verId, version, phase: version(补填版本号) | checking | confirm | failed-check,
    //   checks, runId, fingerprint, error, busy }
    releaseFlow: null,
    // REQ-20260920-003 五步流程：右侧详情按 版本计划 → 关联条目与提交 → 文档编写 → 合并入
    // main → 正式发布 分步导航（替代原「概况 / 发布」两页签）；随项目 / 版本切换重置回 plan
    step: 'plan', // plan | link | docs | merge | release
    // 发布流程数据（/api/build/publish-plan 装配；以 verId 归属隔离，seq 丢弃切换版本 / 项目后
    // 迟到的旧响应）：phase: idle → loading → ready | error
    // REQ-20260921-008：prompt（AI 总结提示词预览）与 review（审查对话框开合与逐栏状态）入 pf
    pf: null, // { verId, seq, phase, error, plan, busy, commitMsg, refreshing, prompt, review }
    // REQ-20260921-008：AI 总结进度轮询句柄（15 秒一轮；离开文档编写步 / 切换版本即停止）
    summaryTimer: null,
    // BUG-20260928-012 发布执行轮询句柄（3 秒一轮；执行结束直接出结果面板，离开发布步 /
    // 切换版本 / 切换项目即停止，返回发布步自愈重启——覆盖确认执行与服务重启恢复两场景）
    releasePollTimer: null,
    // REQ-20261201-009 main 全量测试秒级刷新句柄（测试进行中 / 确认后启动在途时每秒读运行记录；离开发布步停止）
    mainTestTimer: null,
    // REQ-20261210-005 网页验证等待的快速轮询句柄（100ms 一轮读运行记录取 otp.url；离开发布步 /
    // 运行到终态即停止）
    otpPollTimer: null,
    // BUG-20261215-009 看板内 npm 登录的快速轮询句柄（100ms 一轮读登录状态接口取登录网址与
    // 结果；登录到终态 / 离开发布步即停止）
    loginPollTimer: null,
    // 发布页签数据（以 verId 归属隔离；seq 丢弃切换版本 / 项目后迟到的旧响应）
    // phase: idle → loading → ready | error（BUG-20260928-012：运行记录不再上屏展示，
    // runs 仅驱动结果面板 / 按钮态与内部草稿复用）
    rel: null, // { verId, seq, phase, error, runs, config, publishError }
    branches: null,      // /api/build/branches 响应
    branchesPhase: 'idle', // idle | loading | error
    branchesError: null,
    logBranch: null,
    branchLog: null,     // { branch, commits, total, limit, offset }（BUG-20260914-009：total 供分页）
    logPhase: 'idle',
    logError: null,      // 翻页失败行内错误（保留已加载内容时展示；首次加载失败走 logPhase='error'）
    logPage: 1,          // BUG-20260914-009：当前渲染页（1 起）
    logPageSize: 50,     // 每页条数（20/50/100）
    logRetryTarget: null, // 翻页失败后重试的目标页
    // REQ-20260920-001：历史拓扑图选中节点（hash）；切换分支重置，跨页保留
    logSelected: null,
    // REQ-20260914-002：提交记录关键词搜索——logQuery 为已提交生效的关键词（空 = 默认分页列表，
    // 搜索范围 = 当前所选分支全部提交，服务端匹配）；logQueryInput 为输入框草稿（重渲染回填防丢字），
    // 与顶部模块搜索 state.query 互不串扰
    logQuery: '',
    logQueryInput: '',
    // REQ-20260921-002：搜索双模式——highlight（默认：数据集不变，命中高亮定位 + 滚动首条）/
    // filter（保留集 = 匹配 ∪ 祖先闭包，泳道连通）；模式为用户视图偏好，切分支不重置
    logSearchMode: 'highlight',
    syncBusy: false,
    pushBusy: false,
    // BUG-20260914-011：最近一次同步结果（{ pushed, failed, skipped, remote }）——空态细分依据；
    // pushed/failed 逐分支收集（服务端 syncRemote），null = 本会话尚未成功同步过
    lastSync: null,
    rendered: false,
    pendingRestore: null,
  }; }

// 无界面时也使用生产规则；View 可显式传入配置，业务默认值由 action 持有。
const f_BUILD_RULES = Object.freeze({
  STEP_KEYS_ALL: ['plan', 'merge', 'docs', 'docmerge', 'beta', 'release'],
  HASH_RE: /^[0-9a-f]{40}$/i,
  INFO_NAME_MAX: 80,
  INFO_DESC_MAX: 4000,
  RELEASE_POLL_MS: 3000,
  MAIN_TEST_TICK_MS: 1000, // REQ-20261201-009：main 全量测试进行中的进度刷新间隔（已用时间逐秒走动）
  // REQ-20261210-005 网页验证等待中的快速轮询间隔：验证网址要在等待上限内（可配置，测试可低至
  // 200ms）呈现为链接，常规 3 秒发布轮询跟不上，等待期间单独用 100ms 快轮询读运行记录。
  OTP_POLL_MS: 100,
  SUMMARY_POLL_MS: 15_000,
  BETA_POLL_MS: 5000,
  MERGE_PARTIAL_LABEL: '代码已并入 · 文档与翻译未合并',
  DOCS_FLOW_LABEL: {
    unsummarized: '未总结', summarizing: '正在总结', summarized: '已总结待审核',
    untranslated: '未翻译', translating: '正在翻译', translated: '已翻译待审核', reviewed: '已审核',
    // REQ-20260922-002 单文件类（LICENSE）三态：不经 AI，人工编写 → 待审核 → 已审核
    unwritten: '未编写', pending: '待审核',
  },
  DOC_KEYS: ['README', 'CHANGELOG', 'FEATURES', 'AGENTS'],
  DOC_SINGLE_KEYS: ['LICENSE'],
  DEFAULT_DOC_LANGS: ['cn', 'en'],
  CUSTOM_DOC_KEY_MAX: 40,
  CUSTOM_DOC_MAX: 20,
  PUBLISHED_READ_ONLY: '已发布，版本计划仅可查看；如需调整请新建版本'
});

// 前端业务 action。

// REQ-20261007-001：build 业务流程。状态与显示回调显式传入，DOM 和控件事件留在 View。
// 工厂只建立闭包；API、计时器与持久化均在用户操作或刷新时执行。
function f_createBuildActions(components) {
  if (components.state && Object.keys(components.state).length === 0) Object.assign(components.state, f_createBuildState());
  const {
    BETA_POLL_MS = f_BUILD_RULES.BETA_POLL_MS,
    CUSTOM_DOC_KEY_MAX = f_BUILD_RULES.CUSTOM_DOC_KEY_MAX,
    CUSTOM_DOC_MAX = f_BUILD_RULES.CUSTOM_DOC_MAX,
    DEFAULT_DOC_LANGS = f_BUILD_RULES.DEFAULT_DOC_LANGS,
    DOCS_FLOW_LABEL = f_BUILD_RULES.DOCS_FLOW_LABEL,
    DOC_KEYS = f_BUILD_RULES.DOC_KEYS,
    DOC_SINGLE_KEYS = f_BUILD_RULES.DOC_SINGLE_KEYS,
    HASH_RE = f_BUILD_RULES.HASH_RE,
    ITEMS_PAGE_SIZE = 10,
    INFO_DESC_MAX = f_BUILD_RULES.INFO_DESC_MAX,
    INFO_NAME_MAX = f_BUILD_RULES.INFO_NAME_MAX,
    MERGE_PARTIAL_LABEL = f_BUILD_RULES.MERGE_PARTIAL_LABEL,
    PUBLISHED_READ_ONLY = f_BUILD_RULES.PUBLISHED_READ_ONLY,
    RELEASE_POLL_MS = f_BUILD_RULES.RELEASE_POLL_MS,
    MAIN_TEST_TICK_MS = f_BUILD_RULES.MAIN_TEST_TICK_MS,
    OTP_POLL_MS = f_BUILD_RULES.OTP_POLL_MS,
    SUMMARY_POLL_MS = f_BUILD_RULES.SUMMARY_POLL_MS,
    copyText,
    focusPlanError = () => {},
    focusPlanEditor = () => {},
    TABS = [['versions'], ['branches']],
    LEGACY_STEP_KEY = { link: 'plan' },
    removeEditDialog = () => {},
    removeReviewDialog = () => {},
    focusEditIssue = () => {},
    requestSessionOpen = () => {},
    readPublishVersion,
    readPushRemote,
    render: renderView,
    renderPreservingDocsScroll,
    short = (hash) => String(hash || '').slice(0, 8),
    STEP_KEYS_ALL = f_BUILD_RULES.STEP_KEYS_ALL,
    state,
    syncAnswerDraft = () => {},
    syncPlanEditDraft = () => {},
    toast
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
  const pfOf = (v) => (state.pf && state.pf.verId === v.id ? state.pf : null);
  const docsMergedOf = (v) => !!(v && v.docsMerge && v.docsMerge.commitHash);
  const releasedOf = (v) => !!(v && (v.released || v.release?.published));
  const publishedOf = (v) => !!v?.release?.published;

  function selectVersion(id) {
    state.selVerId = id;
    state.edit = null;
    state.planEdit = null; // REQ-20260921-014：切换版本丢弃概况页签未保存编辑（不误保存）
    state.rel = null;
    state.pf = null;
    stopSummaryTimer(); // REQ-20260921-008：旧版本 AI 总结进度轮询停止
    stopReleasePoll(); // BUG-20260928-012：旧版本发布执行轮询停止
    stopMainTestTick(); // REQ-20261201-009：旧版本全量测试进度刷新停止
    stopOtpPoll(); // REQ-20261210-005：旧版本网页验证等待轮询停止
    stopLoginPoll(); // BUG-20261215-009：旧版本 npm 登录等待轮询停止
    resetItemsList();
  }

  function resetItemsList() {
    state.itemsQuery = '';
    state.itemsQueryInput = '';
    state.itemsPage = 1;
  }

  async function enter(project) {
    const changed = project !== state.project;
    if (changed) {
      Object.assign(state, {
        project: project ?? null, phase: 'loading', error: null, data: null, tab: 'versions',
        selVerId: null, versExpanded: false, // REQ-20261207-004：切项目回默认 3 页签截断
        edit: null, createPanel: null, addPanel: null, answer: null,
        planEdit: null, // REQ-20260921-014：切换项目丢弃概况页签未保存编辑
        itemsQuery: '', itemsQueryInput: '', itemsPage: 1, // REQ-20260915-003：关联列表搜索分页随项目切换重置
        // BUG-20260915-014：详情页签与发布数据随项目切换重置（页签回概况，旧项目记录不串用）；
        // REQ-20260920-003：五步流程与官网轮询随项目切换重置（step 回 plan）
        step: 'plan', rel: null, pf: null,
        releaseFlow: null, // BUG-20260928-012：发布直线流程弹窗随项目切换关闭（链路按 flow 身份自行中止）
        mergeConfirm: null, pushConfirm: null, mergeBusy: false,
        deleteConfirm: null, deleteBusy: false,
        branches: null, branchesPhase: 'idle', branchesError: null,
        logBranch: null, branchLog: null, logPhase: 'idle', logError: null,
        logPage: 1, logPageSize: 50, logRetryTarget: null, // BUG-20260914-009：分页状态随项目切换重置
        logQuery: '', logQueryInput: '', // REQ-20260914-002：搜索状态随项目切换重置
        logSelected: null, // REQ-20260920-001：拓扑图选中节点随项目切换重置
        syncBusy: false, pushBusy: false,
        remoteSynced: false, // BUG-20260914-006：本会话是否已成功同步远端——空态区分依据
        lastSync: null, // BUG-20260914-011：同步结果明细（pushed/failed/skipped）随项目切换重置
        rendered: false, pendingRestore: state.pendingRestore,
      });
      stopReleasePoll(); // BUG-20260928-012：切换项目停止旧项目发布执行轮询
      stopMainTestTick(); // REQ-20261201-009：切换项目停止旧项目全量测试进度刷新
      stopOtpPoll(); // REQ-20261210-005：切换项目停止旧项目网页验证等待轮询
      stopLoginPoll(); // BUG-20261215-009：切换项目停止旧项目 npm 登录等待轮询
      render(); // 拉取前先呈现加载态
    }
    i_refreshWorkspaceApps(); // BUG-20260913-005：宿主探测预热（fire-and-forget，loaded 后为 no-op）
    if (!state.data || changed) {
      await refresh();
      return;
    }
    if (!state.rendered) render();
  }

  function selectBranch(branch, page = 1) {
    if (branch !== state.logBranch) {
      state.logQuery = '';
      state.logQueryInput = '';
      state.logSelected = null; // REQ-20260920-001：切分支清空拓扑图选中节点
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
    if (state.logBranch) loadLog(1); // 换每页条数回第一页
  }

  // 收集后的表单值作为 action 输入，后台刷新不覆盖尚未保存的草稿。
  function updatePlanDraft(input) {
    const draft = state.planEdit;
    if (!draft || draft.busy) return false;
    if (Object.hasOwn(input, 'name')) draft.name = String(input.name ?? '');
    if (Object.hasOwn(input, 'description')) draft.description = String(input.description ?? '');
    return true;
  }
  function updateAnswerDraft(input) {
    const answer = state.answer;
    if (!answer?.draft || answer.busy) return false;
    if (Object.hasOwn(input, 'name')) answer.draft.name = String(input.name ?? '');
    if (Object.hasOwn(input, 'description')) answer.draft.description = String(input.description ?? '');
    return true;
  }

  function openPlanEdit() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    if (!v) return;
    if (v.status === 'merging') { toast('版本合并中，暂不可修改', true); return; }
    state.edit = null;
    state.planEdit = { id: v.id, name: v.name ?? '', description: v.description ?? '', error: null, busy: false };
    render();
    focusPlanEditor();
  }

  function openAnswerModal(verId) {
    if (blockPublished(verId ? findVersion(verId) : selVersion())) return;
    const v = verId ? findVersion(verId) : selVersion();
    if (!v) return;
    if (v.status === 'merging' || releasedOf(v)) return;
    state.answer = { verId: v.id, text: '', parsed: null, draft: null, error: null, busy: false, copied: false };
    render();
    i_refreshWorkspaceApps(); // BUG-20260913-005：入口探测（fire-and-forget；loaded / 进行中 / 已失败不重探）
  }

  function parseAnswerPreview(text) {
    const a = state.answer;
    if (!a || a.busy) return;
    a.text = text ?? a.text;
    const r = parseAnswer(a.text);
    if (!r.ok) {
      a.parsed = null;
      a.draft = null;
      a.error = r.error; // 原文保留在输入框，可在弹窗内修改重试
    } else {
      a.parsed = r;
      // REQ-20260913-006：以最新解析结果预填编辑表单，覆盖未保存的手工修改——
      // 回答原文是唯一解析来源，避免两处编辑互相覆盖产生歧义
      a.draft = { name: r.name, description: r.description };
      a.error = null;
    }
    // 解析结果即最新事实：跳过草稿回同步，防止旧 DOM 输入值覆盖刚解析的预填值
    render(false);
  }

  function setStep(step) {
    const s = STEP_KEYS_ALL.includes(step) ? step : 'plan';
    // REQ-20260921-014：切换步骤丢弃概况页签未保存编辑（同一步骤重复点击不丢草稿）
    if (s !== state.step) state.planEdit = null;
    state.step = s;
    stopSummaryTimer();
    stopReleasePoll(); // BUG-20260928-012：离开发布步停止执行轮询（返回由 render 自愈重启）
    stopMainTestTick(); // REQ-20261201-009：离开发布步停止全量测试进度刷新（返回由 render 自愈重启）
    stopOtpPoll(); // REQ-20261210-005：离开发布步停止网页验证等待轮询
    stopLoginPoll(); // BUG-20261215-009：离开发布步停止 npm 登录等待轮询
    stopBetaPoll(); // REQ-20260929-004：离开内测步停止内测轮询
    render();
    if (s === 'docs' || s === 'merge' || s === 'docmerge' || s === 'beta' || s === 'release') ensurePublishPlan();
    if (s === 'merge') void ensureMergeAnalysis(); // BUG-20261207-004：逐提交分析只在进入合并步时按需拉取
    if (s === 'docs') startSummaryTimer();
    if (s === 'beta') ensureBetaPoll();
    if (s === 'release') {
      ensureReleaseData(); // BUG-20260928-012：发布数据就绪后自愈执行轮询（含恢复场景）
    }
  }

  function setQuery(q) {
    state.query = String(q || '');
    render();
  }

  // REQ-20261207-002：版本命中进右侧搜索结果面板（版本卡片列表不再随搜索收窄）；
  // 行内容为版本名 + 计划号 + 当前阶段口径。
  function searchHits() {
    const q = state.query.trim().toLowerCase();
    const versions = state.data?.versions || [];
    if (!q) return [];
    return versions.filter((v) => versionMatches(v, q)).map((v) => ({ id: v.id, name: String(v.name ?? ''), statusText: stageOf(v) }));
  }

  function api(path, opts = {}) {
    const sep = path.includes('?') ? '&' : '?';
    const project = state.project ? `${sep}project=${encodeURIComponent(state.project)}` : '';
    return fetch(`/api/build${path}${project}`, opts);
  }

  // REQ-20261210-003 口径：候选只含「待测试中已合入」条目（状态待测试 = 开发中且已上报）——
  // 候选接口已在后端收窄（含关联提交已合回 dev 的账本 / 归属判定），前端再过滤一次防御
  // 旧缓存 / 混杂数据，保证界面与数据口径一致。
  function scopeCandidates(items) {
    return (items || []).filter((x) => x.status === 'in-progress' && !!x.agentCompletedAt);
  }

  function occupiedItemIds(versions) {
    const set = new Set();
    for (const v of versions || []) {
      for (const it of v.items || []) set.add(it.itemId);
    }
    return set;
  }

  function selectableCandidates(items) {
    return scopeCandidates(items);
  }

  function commitsOf(it) {
    return Array.isArray(it?.commits) && it.commits.length ? it.commits : (it?.commit ? [it.commit] : []);
  }

  function autoAssociationOf(it) {
    const meta = (Array.isArray(it?.commitMeta) ? it.commitMeta : [])
      .filter((m) => m && HASH_RE.test(String(m.hash || '')));
    if (meta.length) {
      return meta.map((m) => ({
        hash: String(m.hash).toLowerCase(),
        subject: String(m.subject || ''),
        source: m.source === 'attribution' ? 'attribution' : 'ledger',
      }));
    }
    const broad = (Array.isArray(it?.broadCommits) ? it.broadCommits : [])
      .filter((m) => m && HASH_RE.test(String(m.hash || '')))
      .map((m) => ({ hash: String(m.hash).toLowerCase(), subject: String(m.subject || '') }));
    const legacy = broad.length
      ? broad
      : (Array.isArray(it?.commits) ? it.commits : [])
        .filter((h) => HASH_RE.test(String(h || '')))
        .map((h) => ({ hash: String(h).toLowerCase(), subject: '', source: 'fallback' }));
    if (Array.isArray(it?.broadCommits)) {
      // 正常链路：自动集为空且存在宽口径命中 → 回退关联最新 1 个（旧→新数组的末位）
      const pick = legacy[legacy.length - 1];
      return pick ? [{ ...pick, source: 'fallback' }] : [];
    }
    return legacy; // 旧形态防御：已知提交整组关联
  }

  function broadHitsOf(it) {
    return (Array.isArray(it?.broadCommits) ? it.broadCommits : [])
      .filter((m) => m && HASH_RE.test(String(m.hash || '')))
      .map((m) => ({ hash: String(m.hash).toLowerCase(), subject: String(m.subject || '') }));
  }

  function filterVersionItems(items, q) {
    const list = items || [];
    const kw = String(q || '').trim().toLowerCase();
    if (!kw) return list;
    return list.filter((it) => `${it.itemId}\t${it.title || ''}\t${commitsOf(it).join('\t')}`.toLowerCase().includes(kw));
  }

  function buildPrompt(v) {
    const lines = [];
    lines.push('请为看板版本（版本号与素材见运行参数）生成「版本名称」与「版本描述」。');
    lines.push('请综合运行参数给出的当前信息与关联条目，给出更完整的版本名称与描述；只按以下格式回答，不要附加其他内容：');
    lines.push('版本名称：<一行>');
    lines.push('版本描述：<可多行>');
    lines.push('');
    lines.push('运行参数（随版本变化，占位符以本区实际值为准）：');
    lines.push(`看板版本：${v.id}`);
    lines.push(`当前信息：名称「${v.name || '（空）'}」；描述「${v.description || '（空）'}」。`);
    lines.push('关联条目：');
    for (const it of v.items || []) lines.push(`- ${it.itemId} ${it.title || ''}（${commitsOf(it).length ? `commit ${commitsOf(it).map((h) => short(h)).join(' ')}` : '暂无关联提交'}）`);
    return lines.join('\n');
  }

  function parseAnswer(text) {
    const raw = String(text || '');
    const nameM = raw.match(/(?:^|\n)\s*版本名称\s*[:：]\s*(.*)/);
    if (!nameM) {
      return { ok: false, error: '未解析到「版本名称：」行：请检查回答是否按提示词约定格式（版本名称：… / 版本描述：…），或关闭弹窗改用手动编辑。' };
    }
    const descM = raw.match(/(?:^|\n)\s*版本描述\s*[:：]\s*\n?([\s\S]*)/);
    return {
      ok: true,
      name: nameM[1].trim(),
      description: descM ? descM[1].replace(/\s+$/, '') : '',
    };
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
      // 成功读取统一消费暂存快照，首次失败后的页面重试也能恢复原浏览位置。
      applyPendingRestore();
    } catch (e) {
      state.phase = state.data ? 'ready' : 'error';
      state.error = e.message;
    }
    // REQ-20260915-003：选中版本变化（回落 / 删除后失效）时按切换版本口径重置关联列表；
    // 同版本刷新（移出条目等数据操作后）保留搜索条件，仅由渲染层校正越界页码
    if (state.selVerId !== prevSel) resetItemsList();
    render();
  }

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
        // 翻页/换页失败：保留已加载页内容与页码，重试重发目标页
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

  async function openCreatePanel() {
    // REQ-20260927-002：关联提交整组自动关联——勾选即关联该条目全部自动口径提交（候选行
    // commitMeta 直读），无逐个提交默认选中逻辑（旧 commits[it.itemId] = it.commits[0] 移除）。
    // REQ-20261211-007：特性开关提示区状态随面板打开异步装载（flags: null = 加载中；
    // { list } 正常清单 / { error } 读取失败态，空清单不显示提示区）；flagPicked 勾选集合，
    // flagBusy 创建去掉单期间防重复。
    state.createPanel = { candidates: null, picked: new Set(), broadOpen: new Set(), name: '', version: suggestNextVersion(), totalCandidates: null, busy: false, error: null, loadError: null, flags: null, flagPicked: new Set(), flagBusy: false };
    render();
    loadFeatureFlags(); // 异步并行：清单读取失败只影响提示区失败态，不阻断候选装载与版本创建
    try {
      const r = await api('/candidates');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      const occupied = occupiedItemIds(state.data?.versions); // BUG-20260914-004：已纳入任一版本的条目不进候选
      state.createPanel.candidates = scopeCandidates(data.items || []).filter((x) => !occupied.has(x.itemId)); // REQ-20261210-003：仅待测试中已合入条目进候选
      state.createPanel.totalCandidates = Number.isInteger(data.totalCandidates) ? data.totalCandidates : null;
    } catch (e) {
      state.createPanel.loadError = e.message;
    }
    render();
  }

  // REQ-20261211-007 SC-4：读特性开关登记清单（GET /api/build/feature-flags）。文件缺失服务端
  // 回空清单（面板空态不显示提示区）；损坏回 200 + error（提示区失败态文案，不阻断面板）。
  async function loadFeatureFlags() {
    const p = state.createPanel;
    if (!p) return;
    try {
      const r = await api('/feature-flags');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.createPanel !== p) return; // 面板已关闭 / 重开：迟到响应丢弃
      p.flags = data.error ? { error: data.error } : { list: data.flags || [] };
    } catch (e) {
      if (state.createPanel !== p) return;
      p.flags = { error: e.message };
    }
    render();
  }

  // REQ-20261211-007 SC-5：勾选 / 取消勾选一条开关（状态集合驱动视图，与 pickItem 同模式；
  // 版本名称 / 版本号草稿经 updateCreateDraft 实时同步，重绘不丢输入）。
  function toggleFlagPick(flagReq, on) {
    const p = state.createPanel;
    if (!p) return;
    if (on) p.flagPicked.add(flagReq); else p.flagPicked.delete(flagReq);
    render();
  }

  // REQ-20261211-007 SC-5：勾选开关一键创建「去掉特性开关」需求单（submitted）。描述逐条引用
  // 被去掉开关的原始需求编号与对应需求条目编号（拼装在 items 域动作 removeFeatureFlagItems）；
  // 成功 toast 写明新单编号并清空勾选（可再次创建）；失败 toast 透出错误、勾选保留可重试；
  // 未勾选任何开关时按钮禁用（渲染层 disabled 属性 + 此处入参校验双保险）。
  async function createRemoveFlagItem() {
    const p = state.createPanel;
    if (!p || p.flagBusy || p.flagPicked.size === 0) return;
    const removals = (p.flags?.list || []).filter((row) => p.flagPicked.has(row.flagReq));
    if (!removals.length) return;
    p.flagBusy = true;
    render();
    try {
      const created = await i_itemsActions.removeFeatureFlagItems({ state }, removals);
      p.flagBusy = false;
      p.flagPicked = new Set(); // 成功后清空勾选，可再次创建
      render();
      toast(`✓ 已创建去掉开关需求单 ${created.id}`);
    } catch (e) {
      p.flagBusy = false;
      render(); // 勾选保留，可重试
      toast(String(e && e.message ? e.message : e), true);
    }
  }

  function pickItem(panelKey, itemId, on) {
    const p = state[panelKey];
    if (!p) return;
    if (on) p.picked.add(itemId); else p.picked.delete(itemId);
    render();
  }

  function pickAll(panelKey, on) {
    const p = state[panelKey];
    if (!p || !p.candidates) return 0;
    const selectable = selectableCandidates(p.candidates);
    for (const it of selectable) {
      if (on) p.picked.add(it.itemId); else p.picked.delete(it.itemId);
    }
    render();
    return p.candidates.length - selectable.length;
  }

  function toggleBroadHits(panelKey, itemId) {
    const p = state[panelKey];
    if (!p) return;
    if (p.broadOpen.has(itemId)) p.broadOpen.delete(itemId); else p.broadOpen.add(itemId);
    render();
  }

  async function submitCreate(input) {
    const p = state.createPanel;
    if (!p || p.busy) return;
    if (input) {
      if (Object.hasOwn(input, 'name')) p.name = String(input.name ?? '');
      if (Object.hasOwn(input, 'version')) p.version = String(input.version ?? '');
    }
    // REQ-20260927-002：payload 条目 commits 为整组自动关联提交数组（每项 40 位 hash），
    // 不再有单值 commit 选择；两面板（创建版本 / 添加条目）行为一致。
    const items = [...p.picked].map((itemId) => ({
      itemId,
      commits: autoAssociationOf((p.candidates || []).find((x) => x.itemId === itemId)).map((m) => m.hash),
    }));
    if (!items.length) {
      p.error = '请至少勾选一个条目';
      render();
      return;
    }
    p.busy = true;
    p.error = null;
    render();
    try {
      const r = await post('/version', { name: p.name, version: String(p.version || '').trim(), items });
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

  function findVersion(id) {
    return (state.data?.versions || []).find((v) => v.id === id) || null;
  }

  function selVersion() {
    return findVersion(state.selVerId);
  }

  async function saveInfo(id, patch) {
    if (blockPublished(findVersion(id))) return;
    try {
      const r = await post('/version/save', { id, ...patch });
      if (!r.ok) throw new Error(await errOf(r, '保存失败'));
      toast('✓ 已保存版本信息');
      await refresh();
      return true;
    } catch (e) {
      toast(`✕ 保存失败：${e.message}`, true); // ✕ 前缀为失败口径：错误样式（REQ-20260913-006 与弹窗反馈一致）
      return false;
    }
  }

  function validateVersionInfo(name, description) {
    const n = String(name ?? '').trim();
    const d = String(description ?? '');
    if (!n) return { field: 'name', error: '版本名称不能为空' };
    if (n.length > INFO_NAME_MAX) return { field: 'name', error: `版本名称不超过 ${INFO_NAME_MAX} 字` };
    if (d.length > INFO_DESC_MAX) return { field: 'desc', error: `版本描述不超过 ${INFO_DESC_MAX} 字` };
    return null;
  }

  function planEditOf(v) {
    return state.planEdit && state.planEdit.id === v?.id ? state.planEdit : null;
  }

  function cancelPlanEdit() {
    const pe = state.planEdit;
    if (!pe || pe.busy) return;
    state.planEdit = null;
    render();
  }

  async function submitPlanEdit(input) {
    if (blockPublished(selVersion())) return;
    const pe = state.planEdit;
    if (!pe || pe.busy) return;
    if (input) Object.assign(pe, { name: input.name, description: input.description });
    else syncPlanEditDraft();
    const bad = validateVersionInfo(pe.name, pe.description);
    if (bad) {
      pe.error = bad.error;
      render();
      focusPlanError(bad.field);
      return;
    }
    pe.busy = true;
    pe.error = null;
    render();
    try {
      const r = await post('/version/save', { id: pe.id, name: pe.name, description: pe.description });
      if (!r.ok) throw new Error(await errOf(r, '保存失败'));
      state.planEdit = null;
      toast('✓ 已保存版本信息');
      await refresh(); // 成功就地刷新：详情头部 / 概况页签 / 左侧版本列表同步更新
    } catch (e) {
      pe.busy = false;
      pe.error = e.message;
      render();
      toast(`✕ 保存失败：${e.message}`, true);
    }
  }

  async function itemAction(action, payload) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    if (!v) return;
    try {
      const r = await post('/version/items', { id: v.id, action, ...payload });
      if (!r.ok) throw new Error(await errOf(r, '操作失败'));
      toast(action === 'remove' ? '✓ 已移出条目' : action === 'add' ? '✓ 已添加条目' : '✓ 已更新 commit 关联');
      await refresh();
    } catch (e) {
      toast(`✕ ${e.message}`);
    }
  }

  async function openAddPanel() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    if (!v) return;
    // REQ-20260927-002：与创建面板同口径——整组自动关联，无逐个提交默认选中逻辑。
    state.addPanel = { verId: v.id, candidates: null, picked: new Set(), broadOpen: new Set(), totalCandidates: null, busy: false, error: null, loadError: null };
    render();
    try {
      const r = await api('/candidates');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      const have = new Set(v.items.map((x) => x.itemId));
      const occupied = occupiedItemIds(state.data?.versions); // BUG-20260914-004：其他版本占用条目同样排除
      // REQ-20261210-003：与新建版本同口径——仅「待测试中已合入」条目进候选，且排除已在本
      // 版本中的条目；BUG-20260914-004：再排除已纳入任一版本（含本版本与其他版本）的条目
      state.addPanel.candidates = scopeCandidates(data.items || []).filter((x) => !have.has(x.itemId) && !occupied.has(x.itemId));
      state.addPanel.totalCandidates = Number.isInteger(data.totalCandidates) ? data.totalCandidates : null;
    } catch (e) {
      state.addPanel.loadError = e.message;
    }
    render();
  }

  async function submitAdd() {
    if (blockPublished(selVersion())) return;
    const p = state.addPanel;
    if (!p) return;
    // REQ-20260927-002：与创建面板一致——payload 条目 commits 为整组自动关联提交数组。
    const items = [...p.picked].map((itemId) => ({
      itemId,
      commits: autoAssociationOf((p.candidates || []).find((x) => x.itemId === itemId)).map((m) => m.hash),
    }));
    if (!items.length) {
      p.error = '请至少勾选一个条目';
      render();
      return;
    }
    p.busy = true;
    p.error = null;
    render();
    try {
      const r = await post('/version/items', { id: p.verId, action: 'add', items });
      if (!r.ok) throw new Error(await errOf(r, '添加失败'));
      state.addPanel = null;
      toast('✓ 已添加条目');
      await refresh();
    } catch (e) {
      p.busy = false;
      p.error = e.message;
      render();
    }
  }

  async function i_refreshWorkspaceApps(force = false) {
    const w = state.workspaceApps;
    if (w.loaded || w.probing || (w.failed && !force)) return;
    w.probing = true;
    w.failed = false;
    try {
      const r = await fetch('/api/workspace/apps'); // 全局只读接口（不挂 /api/build 前缀）
      if (!r.ok) throw new Error(`探测失败（${r.status}）`);
      const d = await r.json();
      w.zcode = !!d.zcode;
      w.codex = !!d.codex;
      w.loaded = true;
    } catch {
      w.failed = true; // 保持未知：不置 loaded、不当作未安装；手动「重新检测」恢复
    } finally {
      w.probing = false;
      // 入口只在回填弹窗内：仅在弹窗打开时刷最终态；刷前先保留未解析草稿防丢输入
      if (state.answer) { syncAnswerDraft(); render(); }
    }
  }

  async function applyParsed(input) {
    if (blockPublished(findVersion(state.answer?.verId))) return;
    const a = state.answer;
    if (!a?.parsed || a.busy) return;
    if (input) a.draft = { name: input.name, description: input.description };
    else syncAnswerDraft(); // 以编辑框当前值为准（含测试直调等未触发 input 事件的路径）
    const name = String(a.draft?.name ?? '');
    if (!name.trim()) {
      render(); // 显即时错误并禁用应用，不发保存请求
      return;
    }
    a.busy = true;
    render();
    const ok = await saveInfo(a.verId, { name, description: String(a.draft?.description ?? '') });
    if (ok) {
      state.answer = null;
      toast('✓ 已应用回填：版本名称与描述已更新');
    } else {
      a.busy = false; // 失败：弹窗与编辑内容保留，可修改后重试
    }
    render();
  }

  function mergeBlockReason(v) {
    if (!v) return '';
    if (state.mergeBusy || v.status === 'merging') return '合并中，请勿重复触发';
    if (releasedOf(v)) return '已正式发布，不可再合并（如需调整请新建版本）';
    const p = pfOf(v)?.plan || null;
    const gate = p ? (p.steps || []).find((s) => s.key === 'merge') : null;
    if (gate?.locked) return gate.reason || '前置条件未满足';
    if (p && p.currentBranch !== 'dev') {
      return p.currentBranch
        ? `当前分支是 ${p.currentBranch}，不在 dev：请自行切换回 dev 后重试（不自动切分支）`
        : '当前处于 detached HEAD，不在 dev：请自行切换回 dev 后重试（不自动切分支）';
    }
    return '';
  }

  function openMergeConfirm(verId) {
    const v = verId ? findVersion(verId) : selVersion();
    if (!v) {
      toast('未找到该版本（可能已被删除）：请刷新页面后重试', true);
      return;
    }
    const reason = mergeBlockReason(v);
    if (reason) {
      toast(reason, true);
      return;
    }
    state.mergeConfirm = { verId: v.id };
    render();
  }

  async function doMerge() {
    // BUG-20260920-006：先查全局合并执行中（防重复触发的真实保护仍在此状态守卫）——
    // 执行中再点（含确认键双击）提示勿重复触发，不再静默；
    // 确认时版本已不存在（删除后残留触发）关闭弹窗并提示刷新。
    if (state.mergeBusy) {
      toast('合并中，请勿重复触发', true);
      return;
    }
    const v = findVersion(state.mergeConfirm?.verId);
    if (!v) {
      state.mergeConfirm = null;
      toast('未找到该版本（可能已被删除）：请刷新页面后重试', true);
      render();
      return;
    }
    state.mergeConfirm = null;
    state.mergeBusy = true;
    render();
    try {
      const r = await post('/version/merge', { id: v.id });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `合并失败（${r.status}）`);
      if (data.version?.status === 'merged') toast(`✓ 已合并入 main（${v.id}）`);
      else toast(`✕ 合并失败：${data.version?.merge?.error || '详见版本详情'}`);
      if (data.version?.mergeWarnings?.length) toast(`⚠ ${data.version.mergeWarnings[0]}`);
    } catch (e) {
      toast(`✕ 合并失败：${e.message}`);
    } finally {
      state.mergeBusy = false;
      await refresh();
    }
  }

  async function doDocsMerge(verId) {
    if (blockPublished(selVersion())) return;
    const v = verId ? findVersion(verId) : selVersion();
    if (!v) {
      toast('未找到该版本（可能已被删除）：请刷新页面后重试', true);
      return;
    }
    const pf = pfOf(v);
    if (!pf || pf.dmBusy) return;
    if (v.status === 'merging') {
      toast('合并中，请勿重复触发', true);
      return;
    }
    if (releasedOf(v)) {
      toast('已正式发布，范围锁定（如需调整请新建版本）', true);
      return;
    }
    pf.dmBusy = true;
    render();
    try {
      const r = await post('/docs/merge', { id: v.id });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `文档合并失败（${r.status}）`);
      if (data.alreadyIncluded) toast(`✓ 文档已合并入 main（重试幂等，不重复执行；${v.id}）`);
      else toast(`✓ 文档已合并入 main（${v.id}）`);
    } catch (e) {
      toast(`✕ 文档合并失败：${e.message}`, true);
    } finally {
      pf.dmBusy = false;
      await refresh();
      await ensurePublishPlan(true);
      if (state.pf) render();
    }
  }

  function openDeleteConfirm(verId) {
    if (blockPublished(verId ? findVersion(verId) : selVersion())) return;
    const v = verId ? findVersion(verId) : selVersion();
    if (!v || state.deleteConfirm || state.deleteBusy || state.mergeBusy) return;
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

  function openPublishConfirm(verId, { npmResume = false } = {}) {
    const v = verId ? findVersion(verId) : selVersion();
    // REQ-20261201-010：npm 一步的续跑（版本已发布、npm 失败 / 待核对）放行只读锁；其余已发布版本照旧拦截
    if (blockPublished(v, { npmResume })) return;
    if (!v) return;
    if (v.status !== 'merged') {
      toast('仅已合并（merged）的版本计划可发布：请先完成「合并入 main」', true);
      return;
    }
    if (state.releaseFlow) return; // 直线流程弹窗已开（检查 / 确认 / 未通过反馈中）
    const rel = relOf(v);
    if ((rel?.runs || []).some((r) => ['running', 'prechecking'].includes(r.status))) return; // 已在发布执行中
    // REQ-20260929-002：发布不再要求配置官网仓库（「未配置官网仓库」守卫与提示删除）。
    // REQ-20261201-004（SC-24 / SPEC-08）：发行号按原文送检查，不再剥 v 前缀——v1.2.3 这类
    // 非「主.次.修订」形式由服务端 SemVer 校验判不通过并指出原写法，提示改版本计划后重发。
    const version = v.version ? String(v.version) : '';
    // busy 由 doPublishCheck 自管（请求进行中防重复）；此处只定 phase：有版本号直接检查
    state.releaseFlow = { verId: v.id, version, phase: version ? 'checking' : 'version', checks: null, runId: null, fingerprint: null, planSteps: null, planActions: null, error: null, busy: false, npmResume };
    render();
    if (version) doPublishCheck();
  }

  function closePublishFlow() {
    const flow = state.releaseFlow;
    if (!flow || flow.busy) return;
    state.releaseFlow = null;
    render();
  }

  // REQ-20261201-010（SPEC-07 / 05-1）：「重试」重新走检查 → 确认，确认后由服务端从失败的那一步
  // 继续；版本已是已发布而 npm 失败时同样走这条路径，只续跑 npm 一步。
  function retryPublish() {
    const v = selVersion();
    if (!v) return;
    return openPublishConfirm(v.id, { npmResume: true });
  }

  function defaultRel(verId) {
    return {
      verId, seq: 0, phase: 'idle', error: null, runs: null, config: null,
      publishError: null,
      mainTestPending: null, // REQ-20261201-009：确认后启动请求在途、服务端尚未回运行记录时的占位（runId + 点击时间）
      otpCode: null, // REQ-20261210-005：验证码输入草稿（重渲染回填防丢字，错误码可改可再提交）
      otpHint: null, // REQ-20261210-005：面板内即时提示（空输入未发 npm 等），优先于 npm 错误原文展示
      login: null, // BUG-20261215-009：看板内 npm 登录状态（{ phase, url?, account?, err? }，仅内存）
      loginOpen: false, // BUG-20261215-009：登录面板展开（等待中）；登录完成 / 取消后收起
      loginRunId: null, // BUG-20261215-009：登录挂靠的发布运行编号（失败区入口用）
    };
  }

  function relOf(v) {
    return state.rel && state.rel.verId === v.id ? state.rel : null;
  }

  async function ensureReleaseData(force = false) {
    const v = selVersion();
    if (!v || !state.project) return;
    let rel = relOf(v);
    if (!rel) { rel = defaultRel(v.id); state.rel = rel; }
    if (!force && (rel.phase === 'loading' || (rel.phase === 'ready' && rel.runs))) { ensureReleasePoll(); return; } // REQ-20261201-009：回到发布步时自愈重启执行轮询
    const seq = ++rel.seq;
    rel.phase = 'loading';
    rel.error = null;
    render();
    try {
      const r = await fetch(`/api/build-publish/state?project=${encodeURIComponent(state.project)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.rel !== rel || rel.seq !== seq) return;
      rel.config = data.config || {};
      rel.npm = data.npm || null; // REQ-20261127-003：项目 npm 发布配置（「发布到 npm」入口）
      rel.runs = (data.runs || []).filter((x) => x.bldId === v.id);
      rel.phase = 'ready';
    } catch (e) {
      if (state.rel !== rel || rel.seq !== seq) return;
      rel.runs = null;
      rel.phase = 'error';
      rel.error = e.message;
      render();
      return;
    }
    render();
    ensureReleasePoll(); // BUG-20260928-012：发现活动发布（含恢复场景）即启动执行轮询
  }

  function stopReleasePoll() {
    if (state.releasePollTimer) { clearInterval(state.releasePollTimer); state.releasePollTimer = null; }
  }

  function ensureReleasePoll() {
    if (state.releasePollTimer || typeof setInterval !== 'function') return; // 测试沙箱无定时器：跳过
    if (state.step !== 'release') return;
    const rel = state.rel;
    if (!rel || rel.phase !== 'ready' || !(rel.runs || []).some((r) => ['running', 'prechecking'].includes(r.status))) return;
    state.releasePollTimer = setInterval(() => { releasePoll(); }, RELEASE_POLL_MS);
  }

  async function releasePoll() {
    const rel = state.rel;
    const v = selVersion();
    const active = (rel?.runs || []).find((r) => ['running', 'prechecking'].includes(r.status));
    if (!rel || !v || rel.verId !== v.id || !active || state.step !== 'release' || !state.project) {
      stopReleasePoll();
      stopOtpPoll();
      return;
    }
    try {
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(active.id)}?project=${encodeURIComponent(state.project)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return; // 单轮失败静默，下轮再试
      if (state.rel !== rel) return; // 迟到响应：版本 / 项目已切换
      if (['running', 'prechecking'].includes(data.run?.status)) {
        // REQ-20261210-005：网页验证等待中验证网址随运行接口附带（otp.url）——有变化即重渲染，
        // 链接在 npm 仍在等待时就可见（SC-3）。
        const local = rel.runs.find((x) => x.id === active.id);
        const otp = data.run?.otp || null;
        if (local && JSON.stringify(local.otp || null) !== JSON.stringify(otp)) {
          local.otp = otp;
          render();
        }
        return; // 仍在执行
      }
      stopReleasePoll();
      stopOtpPoll();
      await ensureReleaseData(true);
      await refresh(); // 构建列表「已发布」标识随最新发布状态更新（单轮显式刷新，不额外轮询）
    } catch (error) { console.debug('build：发布状态轮询单轮失败，下轮再试', error); }
  }

  // REQ-20261210-005：网页验证等待的快速轮询——验证网址要在等待上限内呈现为链接（等待上限可经
  // 发布配置注入，可低至数百毫秒），常规 3 秒发布轮询跟不上。100ms 一轮读运行记录合并 otp 字段，
  // 运行到终态即停（终态刷新由 releasePoll / 动作完成回调兜底）。
  function stopOtpPoll() {
    if (state.otpPollTimer) { clearInterval(state.otpPollTimer); state.otpPollTimer = null; }
  }

  function ensureOtpPoll() {
    if (state.otpPollTimer || typeof setInterval !== 'function') return;
    if (state.step !== 'release' || !state.project) return;
    const rel = state.rel;
    if (!rel || rel.phase !== 'ready') return;
    if (!(rel.runs || []).some((r) => ['running', 'prechecking'].includes(r.status) && r.otp)) return;
    state.otpPollTimer = setInterval(() => { otpPoll(); }, OTP_POLL_MS);
  }

  async function otpPoll() {
    const rel = state.rel;
    const v = selVersion();
    const active = (rel?.runs || []).find((r) => ['running', 'prechecking'].includes(r.status) && r.otp);
    if (!rel || !v || rel.verId !== v.id || !active || state.step !== 'release' || !state.project) {
      stopOtpPoll();
      return;
    }
    try {
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(active.id)}?project=${encodeURIComponent(state.project)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return; // 单轮失败静默，下轮再试
      if (state.rel !== rel) return; // 迟到响应：版本 / 项目已切换
      if (['running', 'prechecking'].includes(data.run?.status)) {
        const local = rel.runs.find((x) => x.id === active.id);
        const otp = data.run?.otp || null;
        if (local && JSON.stringify(local.otp || null) !== JSON.stringify(otp)) {
          local.otp = otp;
          render();
        }
        return; // 仍在等待
      }
      stopOtpPoll();
      stopReleasePoll();
      await ensureReleaseData(true); // 运行到终态：按服务端记录刷新结果面板
    } catch (error) { console.debug('build：网页验证轮询单轮失败，下轮再试', error); }
  }

  // BUG-20261215-009 看板内 npm 登录（EXPECT-03）：凭证失效失败区 / 检查弹窗「去登录」发起——
  // 服务端经伪终端执行 npm login 并等待完成，登录网址与结果由快速轮询（loginPoll，100ms 一轮
  // 读登录状态接口）取回呈现。登录状态存放在发起侧载体：检查弹窗登录存 flow.login（不挂靠
  // 运行记录），失败区登录存 rel.login（runId 记在 rel.loginRunId）。
  function authTargetRun(rel) {
    return (rel?.runs || []).find((r) => ['failed', 'canceled'].includes(r.status)
      && (r.steps || []).some((s) => s.key === 'npm' && s.authRequired)) || null;
  }

  function stopLoginPoll() {
    if (state.loginPollTimer) { clearInterval(state.loginPollTimer); state.loginPollTimer = null; }
  }

  // 当前登录目标：检查弹窗（flow）优先，其次失败区（rel）；返回载体与其登录运行编号
  function loginScope() {
    const flow = state.releaseFlow;
    if (flow?.login && flow.runId) return { runId: flow.runId, scope: flow };
    const rel = state.rel;
    if (rel?.loginOpen && rel.loginRunId) return { runId: rel.loginRunId, scope: rel };
    return null;
  }

  function ensureLoginPoll() {
    if (state.loginPollTimer || typeof setInterval !== 'function') return;
    if (state.step !== 'release' || !state.project) return;
    if (!loginScope()) return;
    state.loginPollTimer = setInterval(() => { loginPoll(); }, OTP_POLL_MS);
  }

  async function loginPoll() {
    const cur = loginScope();
    if (!cur || state.step !== 'release' || !state.project) {
      stopLoginPoll();
      return;
    }
    try {
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(cur.runId)}/login-state?project=${encodeURIComponent(state.project)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return; // 单轮失败静默，下轮再试
      const now = loginScope();
      if (!now || now.scope !== cur.scope || now.runId !== cur.runId) return; // 迟到响应：载体已切换
      const login = data.login || null;
      if (JSON.stringify(cur.scope.login || null) !== JSON.stringify(login)) {
        cur.scope.login = login;
        // 服务端状态清除（已取消 / 超时终止）或登录完成：面板收起，失败区保留一行结果
        if (!login || login.phase === 'done') cur.scope.loginOpen = false;
        render();
      }
      if (!login || ['done', 'failed'].includes(login.phase)) stopLoginPoll();
    } catch (error) { console.debug('build：npm 登录状态轮询单轮失败，下轮再试', error); }
  }

  // 发起看板内 npm 登录：scope='pane'（失败区「登录 npm」入口，取 authRequired 的失败运行）或
  // scope='flow'（检查弹窗「去登录」入口，用弹窗的预检运行，不挂靠运行记录）。登录成功后
  // npm 一步保持失败态：上传仍需用户点「重试」。
  async function doNpmLogin(runIdArg, scope = 'pane') {
    const flow = state.releaseFlow;
    const rel = relOf(selVersion() || {});
    let runId;
    if (scope === 'flow') {
      if (!flow || !flow.runId || flow.login) return;
      runId = flow.runId;
    } else {
      if (!rel || rel.loginOpen) return;
      runId = /^BPUB-/.test(String(runIdArg || '')) ? runIdArg : authTargetRun(rel)?.id;
      if (!runId) return;
      rel.loginRunId = runId;
    }
    const carrier = scope === 'flow' ? flow : rel;
    carrier.login = { phase: 'waiting' };
    carrier.loginOpen = true;
    render();
    ensureLoginPoll();
    try {
      const q = `?project=${encodeURIComponent(state.project)}`;
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(runId)}/login${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `npm 登录启动失败（${r.status}）`);
    } catch (e) {
      // 启动失败（网络 / 服务端拒绝）：收起等待态并如实反馈
      if (loginScope()?.scope === carrier) stopLoginPoll();
      carrier.login = { phase: 'failed', err: e.message };
      carrier.loginOpen = false;
      toast(`✕ npm 登录未完成：${e.message}`, true);
    }
    render();
  }

  // 取消在途 npm 登录：服务端终止登录进程（不改写运行记录），面板收起回到失败 / 检查态，
  // 可再次登录或重试。
  async function doNpmLoginCancel() {
    const cur = loginScope();
    if (!cur) return;
    stopLoginPoll();
    cur.scope.login = null;
    cur.scope.loginOpen = false;
    render();
    try {
      const q = `?project=${encodeURIComponent(state.project)}`;
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(cur.runId)}/login-cancel${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `取消失败（${r.status}）`);
    } catch (e) {
      toast(`✕ 取消失败：${e.message}`, true);
    }
    await ensureReleaseData(true);
    await refresh();
    render();
  }

  // 收起登录结束（失败 / 完成）后的面板——结果行保留，可再次发起登录
  function closeNpmLoginPane() {
    const cur = loginScope();
    if (!cur) return;
    cur.scope.loginOpen = false;
    render();
  }

  // REQ-20261201-009 main 全量测试进度刷新：测试进行中（或确认后启动请求在途、服务端记录尚未
  // 取回）每秒读一次运行记录——已用时间按开始时间逐秒重算，进度以服务端为准；读到终态即刷新
  // 结果面板（覆盖刷新页面后启动请求已丢失的场景）。离开发布步 / 切换版本 / 项目即停止，返回由
  // render 自愈重启。
  function stopMainTestTick() {
    if (state.mainTestTimer) { clearInterval(state.mainTestTimer); state.mainTestTimer = null; }
  }

  // 当前需要逐秒跟踪的运行：正在测试的活动运行；其次是确认后启动在途的占位运行（活动记录未取回前）
  function mainTestTarget(rel) {
    if (!rel) return null;
    const active = (rel.runs || []).find((r) => ['running', 'prechecking'].includes(r.status));
    if (active?.mainTest?.phase === 'testing') return active.id;
    if (rel.mainTestPending && !active) return rel.mainTestPending.runId;
    return null;
  }

  function ensureMainTestTick() {
    stopMainTestTick();
    if (typeof setInterval !== 'function') return; // 测试沙箱无定时器：跳过
    if (state.step !== 'release' || !state.project || !mainTestTarget(state.rel)) return;
    state.mainTestTimer = setInterval(() => { mainTestTick(); }, MAIN_TEST_TICK_MS);
  }

  let mainTestTicking = false;
  async function mainTestTick() {
    if (mainTestTicking) return;
    mainTestTicking = true;
    const rel = state.rel, runId = mainTestTarget(rel);
    let finished = false;
    try {
      if (rel && runId && state.project) {
        const r = await fetch(`/api/build-publish/run/${encodeURIComponent(runId)}?project=${encodeURIComponent(state.project)}`);
        const data = await r.json().catch(() => ({}));
        if (r.ok && data.run && state.rel === rel) {
          const runs = rel.runs || (rel.runs = []);
          const at = runs.findIndex((x) => x.id === data.run.id);
          if (at === -1) runs.unshift(data.run); else runs[at] = data.run;
          finished = !['running', 'prechecking'].includes(data.run.status);
        }
      }
    } catch (error) { console.debug('build：main 全量测试进度刷新单轮失败，下轮再试', error); }
    finally { mainTestTicking = false; }
    if (finished) { await ensureReleaseData(true); await refresh(); return; } // 终态：按执行轮询同一出口出结果面板
    render();
  }

  async function doPublishCheck() {
    const flow = state.releaseFlow;
    if (blockPublished(findVersion(flow?.verId), { npmResume: !!flow?.npmResume })) return;
    if (!flow || flow.busy) return;
    if (flow.phase === 'version') {
      const val = String(readPublishVersion() || flow.version || '').trim();
      if (!val) { flow.error = '请填写发行版本号（如 1.2.0）'; render(); return; }
      flow.version = val;
      flow.error = null;
    }
    if (flow.phase !== 'version' && flow.phase !== 'checking') return;
    const project = state.project;
    flow.phase = 'checking';
    flow.busy = true;
    flow.checks = null;
    flow.error = null;
    render();
    try {
      const v = findVersion(flow.verId);
      if (!v) throw new Error('版本计划不存在或已删除');
      // 复用同发行版本号的可续跑草稿（draft/failed/canceled），否则创建新草稿（内部机制）
      const rel = relOf(v);
      let target = (rel?.runs || []).find((r) => r.version === flow.version && ['draft', 'failed', 'canceled'].includes(r.status));
      if (!target) {
        const sep = project ? `?project=${encodeURIComponent(project)}` : '';
        const r = await fetch(`/api/build-publish/from-build${sep}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bldId: v.id, version: flow.version }),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || `创建失败（${r.status}）`);
        target = data.run;
      }
      if (state.releaseFlow !== flow) return; // 弹窗已被关闭（防御；busy 中本不可关）
      const q = `?project=${encodeURIComponent(project)}`;
      const pr = await fetch(`/api/build-publish/run/${encodeURIComponent(target.id)}/precheck${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const pdata = await pr.json().catch(() => ({}));
      if (!pr.ok) throw new Error(pdata.error || `预检失败（${pr.status}）`);
      if (state.releaseFlow !== flow) return;
      const precheck = pdata.run?.precheck || {};
      flow.runId = target.id;
      flow.checks = precheck.checks || [];
      flow.fingerprint = precheck.fingerprint;
      if (!precheck.ok) {
        flow.phase = 'failed-check';
        toast('✕ 检查未通过，未进入发布', true);
      } else {
        // REQ-20260929-002：检查通过后拉取发布计划（服务端步骤数据，现仅 1 条）供二次确认展示。
        const lr = await fetch(`/api/build-publish/run/${encodeURIComponent(target.id)}/plan${q}`);
        const ldata = await lr.json().catch(() => ({}));
        if (!lr.ok) throw new Error(ldata.error || `发布计划读取失败（${lr.status}）`);
        if (state.releaseFlow !== flow) return;
        flow.planSteps = ldata.plan?.steps || [];
        flow.planActions = ldata.plan?.actions || null; // REQ-20261201-010：执行中弹窗列五个发布动作
        flow.npm = ldata.plan?.npm || null; // REQ-20261127-003：确认弹窗列包名 / 版本 / 仓库 / 产物
        flow.mainTest = ldata.plan?.mainTest || null; // REQ-20261201-009：main 配置了 test 脚本时确认后先跑全量测试
        flow.phase = 'confirm';
        toast('✓ 检查已全部通过，请二次确认');
      }
    } catch (e) {
      flow.phase = 'failed-check';
      flow.error = e.message;
      toast(`✕ 发布检查失败：${e.message}`, true);
    } finally {
      flow.busy = false;
      render();
    }
  }

  async function doPublishConfirm() {
    const flow = state.releaseFlow;
    if (blockPublished(findVersion(flow?.verId), { npmResume: !!flow?.npmResume })) return;
    if (!flow || flow.phase !== 'confirm' || flow.busy) return;
    const v = findVersion(flow.verId);
    if (!v) { state.releaseFlow = null; render(); return; }
    const project = state.project;
    flow.busy = true;
    flow.error = null;
    // REQ-20261127-003 npm 发布：确认后弹窗内直显进度（发布中禁止重复提交）。
    // REQ-20261201-010：确认后弹窗列五个发布动作；动作执行完弹窗关闭，逐行结果、失败原因与
    //「重试」/「查询版本」入口都在发布页签显示（SPEC-06 / 07 / 05-1 / 05-2）。只有版本号回写 /
    // 打包这类动作清单之前的准备失败（REQ-20261201-004）仍留在弹窗里说明处理办法。
    const npmFlow = !!flow.npm;
    const localPack = npmFlow && !flow.npm.registry; // REQ-20261201-004：本地版本包模式（不上传）
    flow.errorKind = null;
    // REQ-20261201-009：非 npm 项目，以及 main 配置了 test 脚本的项目（确认后先跑全量测试，可能
    // 跑十几分钟），确认后立即关闭弹窗，进度与结果改在发布步面板显示——弹窗开着会挡住步骤页签，
    // 用户无法离开再回来。启动请求在途期间用 mainTestPending 占位：按钮「发布中…」禁用，面板按
    //「正在测试 · 已用」渲染，秒级刷新器随后以服务端运行记录为准覆盖。main 未配置 test 脚本的
    // npm 项目沿用弹窗内进度与结果（既有行为）。
    const inPane = !npmFlow || !!flow.mainTest?.configured;
    if (npmFlow && !inPane) flow.phase = 'publishing';
    if (inPane) {
      const relNow = relOf(v) || (state.rel = defaultRel(v.id));
      relNow.mainTestPending = { runId: flow.runId, startedAt: flow.mainTest?.configured ? Date.now() : null };
      state.releaseFlow = null;
      toast('✓ 发布已开始，执行结束后在本页显示结果');
      if (state.selVerId !== v.id) selectVersion(v.id);
      state.step = 'release';
    }
    render();
    try {
      const q = `?project=${encodeURIComponent(state.project)}`;
      const sr = await fetch(`/api/build-publish/run/${encodeURIComponent(flow.runId)}/start${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: flow.fingerprint }),
      });
      const sdata = await sr.json().catch(() => ({}));
      if (!sr.ok) throw new Error(sdata.error || `发布启动失败（${sr.status}）`);
      if (inPane) {
        // REQ-20261201-009：结果面板按服务端运行记录渲染（成功 / 失败 / 作废 / 待核对），这里只补成功提示
        const done = sdata.run || {};
        if (done.status === 'succeeded' && localPack) toast('✓ 本地版本包已生成，版本计划已更新为「已发布」');
        else if (done.status === 'succeeded' && npmFlow) toast('✓ npm 包已发布，版本计划已更新为「已发布」');
      } else {
        // REQ-20261201-010：main 未配置 test 脚本的 npm 项目沿用确认弹窗内进度与结果（既有行为）
        const run = sdata.run || {};
        const prepKind = run.error?.kind;
        if (run.status === 'succeeded') {
          state.releaseFlow = null;
          // REQ-20261201-004：本地模式成功提示产物已生成（不上传）；带仓库沿用 npm 文案。
          toast(localPack ? '✓ 本地版本包已生成，版本计划已更新为「已发布」' : npmFlow ? '✓ npm 包已发布，版本计划已更新为「已发布」' : '✓ 发布成功，版本计划已更新为「已发布」');
        } else if (npmFlow && ['writeback', 'pack', 'verify', 'confirm'].includes(prepKind)) {
          // 失败环节由服务端 error.kind 给出（writeback / pack / verify / confirm）：弹窗展示原因与处理办法
          flow.phase = 'failed-publish';
          flow.error = run.error?.message || (localPack ? '生成本地版本包失败：请修正后重新发布' : 'npm 发布失败：请修正后重新发布');
          flow.errorKind = prepKind || 'publish';
        } else {
          // 动作清单里有一步失败（或 npm 结果待核对）：版本是否已发布以页签步骤清单为准
          state.releaseFlow = null;
          toast(run.npmPending ? 'npm 发布结果待核对：请在发布页签点「查询版本」' : `✕ 发布未完成：${run.error?.message || '请在发布页签查看失败原因'}`, true);
        }
        if (!state.releaseFlow) {
          if (state.selVerId !== v.id) selectVersion(v.id);
          state.step = 'release';
        }
      }
      render();
    } catch (e) {
      if (npmFlow && !inPane) {
        // 请求级失败（网络 / 服务端拒绝）：保持未发布，弹窗展示原因可返回重试
        flow.phase = 'failed-publish';
        flow.error = e.message;
        flow.errorKind = 'publish';
        toast(localPack ? `✕ 生成本地版本包失败：${e.message}` : `✕ npm 发布失败：${e.message}`, true);
      } else {
        state.releaseFlow = null;
        const relNow = relOf(v);
        if (relNow && state.project === project) relNow.publishError = `发布中止：${e.message}`;
        toast(`✕ 发布中止：${e.message}`, true);
      }
      render();
    } finally {
      flow.busy = false;
      render();
      await ensureReleaseData(true); // 按钮与结果面板随最新运行记录刷新（npm 成功即已发布）
      await refresh();
      // REQ-20261201-009：运行记录已从服务端取回，启动在途占位退场，面板以真实运行记录为准
      const relNow = relOf(v);
      if (relNow && relNow.mainTestPending?.runId === flow.runId) relNow.mainTestPending = null;
      render();
    }
  }

  // REQ-20261127-003 结果待核对出口（SPEC-04）：只查询目标仓库是否已有该版本、不重新提交——
  // 确认版本已在仓库才落盘已发布；查询失败停留待核对，可再次查询。
  async function doNpmQuery(runIdArg) {
    const flow = state.releaseFlow;
    const v = flow ? findVersion(flow.verId) : selVersion();
    if (!v) return;
    // REQ-20261201-010：结果面板的「查询版本」入口带的是版本号（data-rel-query），不是发布运行编号——
    // 只认发布运行编号形态的入参，否则取待核对的运行；BUG-20261210-005（EXPECT-01）：npm 一步确定
    // 失败的运行同样可查询收口——取不到待核对运行时，取版本已置为已发布且以失败收尾的运行
    //（与 build.js npmStepOutcome 同口径：released 步成功 + 运行 failed），或当前弹窗的运行。
    const runs = relOf(v)?.runs || [];
    const pendingRun = runs.find((r) => r.npmPending);
    const failedNpmRun = pendingRun ? null : runs.find((r) => r.status === 'failed'
      && (Array.isArray(r.steps) ? r.steps : []).find((s) => s.key === 'released')?.status === 'done');
    const runId = /^BPUB-/.test(String(runIdArg || '')) ? runIdArg : pendingRun?.id || failedNpmRun?.id || flow?.runId;
    if (!runId) return;
    if (flow && flow.busy) return;
    const project = state.project;
    if (flow) { flow.busy = true; flow.phase = 'querying'; flow.error = null; render(); }
    try {
      const q = `?project=${encodeURIComponent(project)}`;
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(runId)}/query${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `查询失败（${r.status}）`);
      const run = data.run || {};
      if (run.status === 'succeeded') {
        if (flow) state.releaseFlow = null;
        toast('✓ 已确认版本在仓库，版本计划已更新为「已发布」');
      } else if (flow) {
        flow.phase = 'pending';
        flow.error = run.error?.message || 'npm 发布结果待核对：请稍后再次查询';
      }
    } catch (e) {
      if (flow) { flow.phase = 'pending'; flow.error = `查询失败：${e.message}`; }
      else toast(`✕ 查询失败：${e.message}`, true);
    } finally {
      if (flow) flow.busy = false;
      await ensureReleaseData(true);
      await refresh();
      render();
    }
  }

  // REQ-20261210-005：当前可发起两步验证的运行——npm 步骤带 otpRequired 标记且运行已停在
  // 失败 / 已取消终态（验证执行中的运行不接受第二次发起）。
  function otpTargetRun(rel) {
    return (rel?.runs || []).find((r) => ['failed', 'canceled'].includes(r.status)
      && (r.steps || []).some((s) => s.key === 'npm' && s.otpRequired)) || null;
  }

  // REQ-20261210-005（SC-3）：网页验证入口——乐观把运行置为进行中并切等待态（入口禁用），
  // 服务端 POST 在等待结束后才返回；验证网址由快速轮询（otpPoll）从运行接口取回呈现。
  async function doNpmWebAuth() {
    const v = selVersion();
    const rel = relOf(v);
    const run = otpTargetRun(rel);
    if (!run) return;
    rel.otpHint = null;
    run.otp = run.otp || {};
    run.status = 'running';
    const step = (run.steps || []).find((s) => s.key === 'npm');
    if (step) { step.status = 'running'; step.error = null; }
    render();
    ensureReleasePoll();
    ensureOtpPoll();
    const project = state.project;
    try {
      const q = `?project=${encodeURIComponent(project)}`;
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(run.id)}/web-auth${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `网页验证启动失败（${r.status}）`);
    } catch (e) {
      toast(`✕ 网页验证未完成：${e.message}`, true);
    }
    await ensureReleaseData(true);
    await refresh();
    render();
  }

  // REQ-20261210-005（SC-2 / SC-5）：验证码提交——空输入不发 npm（面板内提示，SC-5-01）；
  // 有码即以 --otp 只重跑 npm 步（服务端 POST 返回时已到终态）。
  async function doNpmOtpSubmit(codeArg) {
    const v = selVersion();
    const rel = relOf(v);
    const run = otpTargetRun(rel);
    if (!run) return;
    const code = String(codeArg ?? '').trim();
    if (!code) {
      rel.otpHint = '请输入验证码后再提交';
      render();
      return;
    }
    rel.otpHint = null;
    const project = state.project;
    try {
      const q = `?project=${encodeURIComponent(project)}`;
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(run.id)}/verify-otp${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp: code }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `验证失败（${r.status}）`);
    } catch (e) {
      toast(`✕ 验证未完成：${e.message}`, true);
    }
    await ensureReleaseData(true);
    await refresh();
    render();
  }

  // REQ-20261210-005（SC-7）：取消等待——走既有运行取消动作；服务端终止 npm 进程并把运行置为
  // 已取消，面板保留可重新发起。
  async function doNpmWebAuthCancel() {
    const v = selVersion();
    const rel = relOf(v);
    const run = (rel?.runs || []).find((r) => ['running', 'prechecking'].includes(r.status));
    if (!run) return;
    const project = state.project;
    try {
      const q = `?project=${encodeURIComponent(project)}`;
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(run.id)}/cancel${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `取消失败（${r.status}）`);
    } catch (e) {
      toast(`✕ 取消失败：${e.message}`, true);
    }
    await ensureReleaseData(true);
    await refresh();
    render();
  }

  function refreshReleasePane() {
    return ensureReleaseData(true).finally(() => refresh());
  }

  function defaultPf(verId) {
    return {
      verId, seq: 0, phase: 'idle', error: null, plan: null,
      busy: false, commitMsg: null, refreshing: false,
      // BUG-20261207-004：在途操作归属（summary-start / translate-start / commit）——忙碌互斥
      // 仍由 busy 承担，按钮「进行中」文案只认自己的 busyOp，不再投射到 ⑤ 提交按钮；
      // mergeAnalysis：逐提交合并影响分析懒加载槽（undefined=未拉取，null=已拉取为空 / 失败）
      busyOp: null, mergeAnalysis: undefined,
      // AI 总结：start 后的提示词预览 { text }（复制到剪贴板交给 AI Agent 执行）
      prompt: null,
      // REQ-20260921-010 语言集输入：langsInput（输入中草稿，重渲染不丢字）、langsErr
      //（行内校验 / 保存错误）、langsBusy（保存中禁用）
      langsInput: null, langsErr: null, langsBusy: false,
      // REQ-20260922-003 自定义文档：addDoc = 内联添加行 { open, input, err, busy, focus }
      //（草稿重渲染不丢字）；docBusy = 移除请求进行中防重复触发
      addDoc: null, docBusy: false,
      // 审查对话框（BUG-20260925-006 起只读核对 + 通过审核，编辑一律走「② 二次编辑」弹窗）：
      // { open, key（文档类型页签）, contents: { file: 文本 }, busy }
      review: null,
      // REQ-20260922-005 选择开源协议弹框：{ open, sel(选中 SPDX id), busy(写入中),
      // loading(目录加载中), error(加载失败), list(协议目录，含标准文本) }
      license: null,
      // REQ-20260924-006 二次编辑弹窗（默认语言单语言）：edit = { open, file, mode:
      // 'edit'|'preview', content(草稿), disk(最近已知磁盘内容，null=读取中/读取失败),
      // busy(保存中), loadErr, pending(未保存保护挂起动作), savedNote, pendingFocus }
      edit: null,
      // REQ-20260924-006 AI 校对建议：chkFile（侧栏选中文件）、chkDecisions（决断会话态
      //'runId|file|idx' → accepted/rejected/stale——BUG-20260925-002：从 plan.docsCheck.decisions
      // 播种并逐条落库持久化，见 seedChkDecisions / persistChkDecision）、chkBusy（接受请求进行中）
      chkFile: null, chkDecisions: null, chkBusy: null,
      // BUG-20260925-001 滚动保留：chkAnchor（接受 / 拒绝后待锚定的条目 { runId, file, idx }，
      // 决断渲染一次性消费；busy 中间渲染保留）、chkScrollReset（主动换文件后列表从顶部开始）
      chkAnchor: null, chkScrollReset: false,
      // REQ-20260926-002 文档合并步：dmBusy 执行中防重复触发（按钮「合并中…」）
      dmBusy: false,
      // BUG-20260925-004 关闭编辑界面后的后台静默同步失败信息（轻量横幅 + 重试入口的
      // 数据；成功同步 / 常规强刷成功清空，窗格内容与 phase 不受失败影响）
      syncErr: null,
      // REQ-20260929-004 内测（App Store 目标六步形态）：betaBusy = 推送 / 完成 / 同步请求
      //进行中防重复触发；betaConfirm = 「内测完成」二次确认弹窗开关；sfBusy = 上架自动化请求
      //进行中。REQ-20260930-003：版本号 / What's New 输入控件移除（版本锁定版本计划、
      //What's New 自动取 CHANGELOG），betaForm 表单草稿随之取消。
      // REQ-20260930-002：betaFixConfirm = 签名能力「一键修复」二次确认弹窗开关（修复动作
      //修改开发者账号，必须经用户显式确认）。
      // REQ-20260930-004：betaRebuildConfirm = 「重新上传新构建」二次确认弹窗开关（出新构建
      //号耗数分钟，防误触）。
      betaBusy: false, betaConfirm: false, sfBusy: false, betaFixConfirm: false, betaRebuildConfirm: false,
    };
  }

  async function ensurePublishPlan(force = false) {
    const v = selVersion();
    if (!v || !state.project) return;
    let pf = pfOf(v);
    if (!pf) { pf = defaultPf(v.id); state.pf = pf; }
    if (!force && (pf.phase === 'loading' || (pf.phase === 'ready' && pf.plan))) return;
    const seq = ++pf.seq;
    pf.phase = 'loading';
    pf.error = null;
    render();
    try {
      const r = await fetch(`/api/build/publish-plan?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.pf !== pf || pf.seq !== seq) return;
      pf.plan = data;
      pf.phase = 'ready';
      pf.syncErr = null; // BUG-20260925-004：常规加载成功即撤后台同步失败横幅
      pf.mergeAnalysis = undefined; // BUG-20261207-004：计划重载后合并分析按需重拉
      seedChkDecisions(pf); // BUG-20260925-002：决断从服务端账本重播种（刷新 / 切版本重进不丢）
      // BUG-20261207-004：进入合并步时计划常仍在加载，ensureMergeAnalysis 首次触发会因
      // phase !== 'ready' 流失；计划就绪后若仍停在合并步，补触发一次按需拉取
      if (state.step === 'merge') void ensureMergeAnalysis();
    } catch (e) {
      if (state.pf !== pf || pf.seq !== seq) return;
      pf.plan = null;
      pf.phase = 'error';
      pf.error = e.message;
    }
    render();
  }

  // BUG-20261207-004：逐提交合并影响分析按需装配——进入「挑选合并」步时拉取一次；
  // publish-plan 装配本身不再做该分析。undefined=未拉取（面板显示加载态），null=已拉取为空 / 失败。
  async function ensureMergeAnalysis() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.mergeAnalysis !== undefined || pf.mergeAnalysisBusy || !state.project || pf.phase !== 'ready') return;
    pf.mergeAnalysisBusy = true;
    try {
      const r = await fetch(`/api/build/merge-analysis?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}`);
      const data = await r.json().catch(() => ({}));
      if (state.pf !== pf) return;
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      pf.mergeAnalysis = data.mergeAnalysis || null;
      pf.analysisError = data.analysisError || null;
    } catch {
      pf.mergeAnalysis = null; // 拉取失败按空分析呈现；合并执行时服务端仍会真实分析并拦截
    } finally {
      pf.mergeAnalysisBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function syncDocsPlanSilently() {
    const v = selVersion();
    if (!v || !state.project) return;
    const pf = pfOf(v);
    if (!pf) return;
    if (pf.phase !== 'ready' || !pf.plan) { await ensurePublishPlan(true); return; }
    const seq = ++pf.seq;
    try {
      const r = await fetch(`/api/build/publish-plan?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.pf !== pf || pf.seq !== seq) return;
      if (JSON.stringify(pf.plan) === JSON.stringify(data)) {
        if (pf.syncErr) { pf.syncErr = null; renderPreservingDocsScroll(); } // 仅撤失败横幅，内容不动
        return;
      }
      pf.plan = data;
      pf.syncErr = null;
      seedChkDecisions(pf); // 数据替换后决断重播种（BUG-20260925-002 口径不回归）
      renderPreservingDocsScroll();
    } catch (e) {
      if (state.pf !== pf || pf.seq !== seq) return;
      pf.syncErr = e.message; // 轻量提示（renderDocsPane 横幅 + 重试），内容与 phase 保持
      renderPreservingDocsScroll();
    }
  }

  async function refreshDocsPane() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.refreshing) return;
    pf.refreshing = true;
    render();
    try {
      await ensurePublishPlan(true);
      if (pf.review?.open) await loadReviewPair(pf.review.key);
      const n = (pf.plan?.docsFlow?.files || []).length || docFilesOf(pf.plan?.langs, pf.plan?.customDocs, pf.plan?.guide === true).length;
      toast(`已刷新：${n} 个文件已同步为磁盘最新内容`);
    } finally {
      pf.refreshing = false;
      if (state.pf === pf) render();
    }
  }

  async function applyDocLangs(raw) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.langsBusy || !state.project || pf.phase !== 'ready') return;
    const cur = (pf.plan?.langs || DEFAULT_DOC_LANGS).join(',');
    const r = validateLangSetInput(raw);
    if (r.error) {
      pf.langsErr = r.error; // 不应用非法值，界面保持上次有效状态
      if (state.pf === pf) render();
      toast(`✕ 语言集未应用：${r.error}`, true);
      return;
    }
    pf.langsErr = null;
    const next = r.langs.join(',');
    if (next === cur) {
      pf.langsInput = null;
      if (state.pf === pf) render();
      return;
    }
    pf.langsBusy = true;
    render();
    try {
      const resp = await fetch(`/api/build/docs/langs?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, langs: next }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `保存失败（${resp.status}）`);
      pf.langsInput = null;
      if (pf.review?.open) { pf.review.contents = {}; } // 语言集变化：对话框按新清单重建（只读预览，无编辑草稿）
      await ensurePublishPlan(true);
      if (pf.review?.open) await loadReviewPair(pf.review.key);
      // REQ-20261201-008：提示如实反映包含教程（带教程计划五类标准文档；SPEC-07）
      toast(`✓ 语言集已应用：${next}（文档清单 ${pf.plan?.guide ? 5 : 4} 类 × ${r.langs.length} 语言 + LICENSE 单文件）`);
    } catch (e) {
      pf.langsErr = e.message; // 保存失败：保持上次有效语言集，可改后重试
      toast(`✕ 语言集保存失败：${e.message}`, true);
    } finally {
      pf.langsBusy = false;
      if (state.pf === pf) render();
    }
  }

  function startSummary() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.busy || !state.project || pf.phase !== 'ready') return;
    if (licenseGuardNeeded()) { openLicensePicker(); return; }
    doStartSummary();
  }

  function licenseGuardNeeded() {
    const pf = state.pf;
    if (!pf || pf.phase !== 'ready' || !pf.plan) return false;
    const flowEval = normalizeFlowEval(pf.plan);
    const lic = (flowEval.files || []).find((f) => f.single && !f.custom && f.file === 'LICENSE.md');
    return !!lic && lic.state === 'unwritten';
  }

  async function loadDocLicenses() {
    const pf = state.pf;
    if (!pf?.license?.open || !state.project) return;
    const stamp = ++pf.seq;
    try {
      const r = await fetch(`/api/build/doc-licenses?project=${encodeURIComponent(state.project)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.pf !== pf || !pf.license?.open || pf.seq !== stamp) return;
      pf.license.list = Array.isArray(data.licenses) ? data.licenses : [];
      pf.license.loading = false;
      pf.license.error = null;
    } catch (e) {
      if (state.pf !== pf || !pf.license?.open) return;
      pf.license.loading = false;
      pf.license.error = e.message;
    }
    if (state.pf === pf) render();
  }

  async function confirmLicensePick() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    const lic = pf?.license;
    if (!lic?.open || lic.busy || !state.project) return;
    const entry = (lic.list || []).find((x) => x.id === lic.sel);
    if (!entry || !entry.text) return;
    lic.busy = true;
    render();
    try {
      const r = await fetch(`/api/build/docs/save?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, file: 'LICENSE.md', content: entry.text }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `保存失败（${r.status}）`);
      if (data.docsFlow) pf.plan = { ...(pf.plan || {}), docsFlow: data.docsFlow };
      pf.license = null;
      toast(`✓ LICENSE.md 已写入（${entry.name} 标准文本）：转为「待审核」，请在「审查」中人工确认`);
      await doStartSummary();
    } catch (e) {
      toast(`✕ 写入 LICENSE.md 失败：${e.message}（弹框保留，可重试或暂不选择）`, true);
    } finally {
      if (pf.license) lic.busy = false;
      if (state.pf === pf) render();
    }
  }

  function skipLicensePick() {
    if (blockPublished(selVersion())) return;
    const pf = state.pf;
    if (!pf?.license || pf.license.busy) return;
    pf.license = null;
    render();
    doStartSummary();
  }

  async function doStartSummary() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.busy || !state.project || pf.phase !== 'ready') return;
    pf.busy = true;
    pf.busyOp = 'summary-start'; // BUG-20261207-004：启动在途归属 ① 自己，不投射 ⑤
    render();
    try {
      const r = await fetch(`/api/build/docs-summary/start?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      pf.prompt = { text: data.prompt };
      pf.plan = { ...(pf.plan || {}), summary: data.run };
      const ok = await copyText(data.prompt);
      if (ok) toast('✓ AI 总结提示词已复制：交给 AI Agent 逐文件执行，进度在本页与任务模块自动刷新');
      else toast('提示词已生成但复制失败：请在下方提示词文本框中全选（⌘A）并手动复制', true);
      render();
    } catch (e) {
      toast(`✕ AI 总结启动失败：${e.message}`, true);
    } finally {
      pf.busy = false;
      pf.busyOp = null;
      if (state.pf === pf) render();
    }
  }

  async function startTranslation() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.busy || !state.project || pf.phase !== 'ready') return;
    // REQ-20260924-006 ④ 步门禁：最新校对轮未处理的建议先逐条接受 / 拒绝（阻止误以为
    // 校对结束；翻译基准取处理完建议并保存后的最新默认语言文档）。旧提取口径兼容：typeof
    // 守卫使 vm 中未提取 chkPendingCount 的既有单测按 0 处理。
    const pendingChk = typeof chkPendingCount === 'function' ? chkPendingCount(pf.plan, pf.chkDecisions) : 0;
    if (pendingChk > 0) {
      toast(`AI 翻译未解锁：尚有 ${pendingChk} 条校对建议未处理（逐条接受或拒绝后解锁，见右侧校对建议栏）`, true);
      return;
    }
    // aria-disabled 按钮（HTML disabled 不派发 click）：点击给真实缺口反馈
    const flowEval = normalizeFlowEval(pf.plan || {});
    if (flowEval.canTranslate !== true) {
      const gap = (flowEval.translateMissing || []).map((m) => `${m.file}（${DOCS_FLOW_LABEL[m.state] || m.state}）`).join('、');
      // REQ-20260924-006 单语言版本：默认语言全审且无剩余语言 → 无翻译目标，明确可跳过
      if (!gap && !(flowEval.restFiles || []).length) {
        toast('语言集只有一个语言：无翻译目标，可跳过翻译（直接进行提交）');
        return;
      }
      toast(`AI 翻译未解锁：默认语言尚缺 ${(flowEval.translateMissing || []).length} 个文件审核（${gap || '无文件'}）`, true);
      return;
    }
    pf.busy = true;
    pf.busyOp = 'translate-start'; // BUG-20261207-004：翻译启动在途归属 ④ 自己，不投射 ⑤
    render();
    try {
      const r = await fetch(`/api/build/docs-translate/start?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      pf.translatePrompt = { text: data.prompt };
      pf.plan = { ...(pf.plan || {}), translate: data.run };
      const ok = await copyText(data.prompt);
      if (ok) toast('✓ AI 翻译提示词已复制：交给 AI Agent 以已审核默认语言文档为基准逐文件翻译，进度在本页与任务模块自动刷新');
      else toast('提示词已生成但复制失败：请在下方提示词文本框中全选（⌘A）并手动复制', true);
      if (data.baselineShift && data.baselineShift.length) {
        toast(`基准已更新：${data.baselineShift.length} 个翻译文档将按最新基准重新翻译`, true);
      }
      render();
    } catch (e) {
      toast(`✕ AI 翻译启动失败：${e.message}`, true);
    } finally {
      pf.busy = false;
      pf.busyOp = null;
      if (state.pf === pf) render();
    }
  }

  async function startProofread() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.phase !== 'ready' || pf.proofBusy || !state.project) return;
    pf.proofBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/docs-proofread/start?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      pf.plan = { ...(pf.plan || {}), docsCheck: data.run };
      seedChkDecisions(pf); // BUG-20260925-002：新 run 决断从空账本播种（旧 run 决断不带入）
      const ok = await copyText(data.prompt);
      if (ok) toast('✓ AI 校对提示词已复制：交给 AI Agent 逐文件核查默认语言文档（错别字与行文规范），结果自动回执');
      else toast('提示词已生成但复制失败：请在下方提示词文本框中全选（⌘A）并手动复制', true);
    } catch (e) {
      toast(`✕ AI 校对启动失败：${e.message}`, true);
    } finally {
      pf.proofBusy = false;
      if (state.pf === pf) render();
    }
  }

  /* ---------- REQ-20261201-007 技能及配套文档块 / AI 技能核对 ---------- */

  // 技能文档块的展示与按钮模型（纯函数）：检测清单（plan.skillsDocs）、最新一轮核对
  //（plan.skillsCheck）与待处理数；「AI 技能核对」按钮禁用口径 = 核对进行中，或默认语言非单文件
  // 文档尚未全部审核（title 点名缺口文件）。没有技能文档时 hasSkills=false，按钮不渲染。
  function skillsControls(pf) {
    const plan = pf?.plan || null;
    const check = plan?.skillsCheck || null;
    // 清单行状态来自核对视图（check.docs 带 state）；尚无视图时退回裸检测清单（状态「未核对」）
    const docs = Array.isArray(check?.docs) && check.docs.length
      ? check.docs
      : (Array.isArray(plan?.skillsDocs) ? plan.skillsDocs : []);
    const phase = check?.phase || null;
    const missing = plan ? normalizeFlowEval(plan).defaultFiles.filter((f) => !f.single && f.state !== 'reviewed') : [];
    let disabled = false;
    let reason = '复制 AI 技能核对提示词：以已审核的发布文档为口径，只读核对技能及配套文档；建议回执到本区，逐条接受或拒绝后在点「提交」时应用';
    if (phase === 'running') {
      disabled = true;
      reason = 'AI 技能核对进行中：提示词已交给 AI Agent，建议经 atb skillscheck 逐条回执，本页自动刷新';
    } else if (pf?.skcBusy) {
      disabled = true;
      reason = '正在处理建议，请稍候';
    } else if (missing.length) {
      disabled = true;
      reason = `AI 技能核对未解锁：默认语言尚缺 ${missing.length} 个文件审核（${missing.map((m) => `${m.file}（${DOCS_FLOW_LABEL[m.state] || m.state}）`).join('、')}）；请先在「审查」中完成默认语言文档的人工审核`;
    }
    return { ready: !!plan, hasSkills: docs.length > 0, docs, check, phase, pending: check ? (check.pending || 0) : 0, disabled, reason };
  }

  // 文档合并的技能核对门禁（纯函数，与服务端 i_skillsMergeGate 同文案）：没有技能文档不设门禁
  //（空串）；否则未核对 / 进行中 / 中断 / 还有待确认建议时返回禁用原因，全部决断后放行。
  function skillsMergeGate(plan) {
    const docs = Array.isArray(plan?.skillsDocs) ? plan.skillsDocs : [];
    if (!docs.length) return '';
    const c = plan?.skillsCheck || null;
    const phase = c?.phase || null;
    if (!phase) return '尚未进行 AI 技能核对：请先在「文档与翻译」页启动核对并处理全部建议';
    if (phase === 'running') return 'AI 技能核对进行中：等 Agent 收尾并处理全部建议后再合并';
    if (phase === 'failed') return `AI 技能核对中断：${c.reason || '未知原因'}；请重新核对并处理全部建议后再合并`;
    if ((c.pending || 0) > 0) return `技能文档核对还有 ${c.pending} 条建议待确认：逐条接受或拒绝后再合并`;
    return '';
  }

  // 启动 AI 技能核对：服务端创建一轮（独立锁）并返回提示词，复制到剪贴板并在技能文档块展开预览；
  // 进行中 / 未审核 / 无技能由服务端 400 给出原因（toast）。
  async function startSkillsCheck() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.phase !== 'ready' || pf.skcBusy || !state.project) return;
    pf.skcBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/docs-skills/start?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      pf.skillsPrompt = { text: data.prompt };
      pf.plan = { ...(pf.plan || {}), skillsCheck: data.run || null, ...(Array.isArray(data.skillsDocs) ? { skillsDocs: data.skillsDocs } : {}) };
      const ok = await copyText(data.prompt);
      if (ok) toast('✓ AI 技能核对提示词已复制：交给 AI Agent 以已审核发布文档为口径只读核对技能文档，建议自动回执到本页');
      else toast('提示词已生成但复制失败：请在下方提示词文本框中全选（⌘A）并手动复制', true);
    } catch (e) {
      toast(`✕ AI 技能核对启动失败：${e.message}`, true);
    } finally {
      pf.skcBusy = false;
      if (state.pf === pf) render();
    }
  }

  // 建议决断（接受 / 拒绝单条；all=true 为「全部采纳建议」）：只记录决断，不改磁盘文件
  //（应用发生在点「提交」时，REQ-20261208-002）；成功后用服务端视图整体替换（计数 / 状态章 / 行状态同步）。
  async function decideSkillsSuggestion(file, idx, decision, all = false) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    const run = pf?.plan?.skillsCheck || null;
    if (!pf || pf.phase !== 'ready' || pf.skcBusy || !state.project || !run || run.phase !== 'done') return;
    pf.skcBusy = true;
    render();
    try {
      const body = all
        ? { id: pf.verId, runId: run.runId, all: true }
        : { id: pf.verId, runId: run.runId, file, idx, decision };
      const r = await fetch(`/api/build/docs-skills/decision?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `决断失败（${r.status}）`);
      pf.plan = { ...(pf.plan || {}), skillsCheck: data.run || null };
    } catch (e) {
      toast(`✕ 建议处理失败：${e.message}（技能文档未修改，可重试）`, true);
    } finally {
      pf.skcBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function acceptAllSkills() {
    return decideSkillsSuggestion(null, null, null, true);
  }

  // REQ-20261201-006 API 接口文档块控制模型（纯函数）：检测清单行（带状态）、最新一轮视图、
  // 待确认计数与按钮可用性。检测不出接口文档 / 非 Node 时块只显示空态说明、没有查漏补缺按钮。
  function apiDocsControls(pf) {
    const plan = pf?.plan || null;
    const api = plan?.apiDocs || null;
    const files = Array.isArray(api?.files) ? api.files : [];
    const phase = api?.phase || null;
    const detectNote = !api
      ? ''
      : api.node === false
        ? '非 Node 项目，不做接口文档检测'
        : api.files.length === 2
          ? '检测到 JS 接口与命令行接口'
          : (files[0]?.kind === 'JS 接口' ? '仅检测到 JS 接口（scripts/tests/export）' : files[0]?.kind === '命令行' ? '仅检测到命令行接口（scripts/tests/bin）' : '未检测到 scripts/tests/export 与 scripts/tests/bin，不生成接口文档');
    let disabled = false;
    let reason = '复制 AI 查漏补缺提示词：先生成初稿再由 AI 只读对比，差异回执到本区，逐条接受或拒绝后定稿';
    if (phase === 'running') {
      disabled = true;
      reason = 'API 文档查漏补缺进行中：提示词已交给 AI Agent，差异经 atb apidocs 逐条回执，本页自动刷新';
    } else if (pf?.apiBusy) {
      disabled = true;
      reason = '正在处理，请稍候';
    }
    return {
      ready: !!plan,
      hasApi: files.length > 0,
      files,
      api,
      phase,
      pending: api ? (api.pending || 0) : 0,
      detectNote,
      disabled,
      reason,
    };
  }

  // 启动 API 文档查漏补缺（「AI 查漏补缺」与「重试 AI 查漏补缺」同入口）：服务端先生成初稿
  //（覆盖旧稿）再返回提示词，复制到剪贴板并在 API 块展开预览；空态 / 非 Node / 合并中 /
  // 已有进行中轮次由服务端 400 给出原因（toast）。
  async function startApiDocsCheck() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.phase !== 'ready' || pf.apiBusy || !state.project) return;
    pf.apiBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/docs-api/start?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      pf.apiPrompt = { text: data.prompt };
      pf.plan = { ...(pf.plan || {}), apiDocs: data.run || null };
      const ok = await copyText(data.prompt);
      if (ok) toast('✓ API 查漏补缺提示词已复制：初稿已生成，交给 AI Agent 只读对比，差异自动回执到本页');
      else toast('提示词已生成但复制失败：请在下方提示词文本框中全选（⌘A）并手动复制', true);
    } catch (e) {
      toast(`✕ API 查漏补缺启动失败：${e.message}`, true);
    } finally {
      pf.apiBusy = false;
      if (state.pf === pf) render();
    }
  }

  // 差异决断（接受 / 拒绝单条；all=true 为「全部采纳建议」）：只记录决断，不改初稿、不改源码；
  // 成功后用服务端视图整体替换（计数 / 状态章 / 行状态同步）。
  async function decideApiIssue(file, idx, decision, all = false) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    const run = pf?.plan?.apiDocs || null;
    if (!pf || pf.phase !== 'ready' || pf.apiBusy || !state.project || !run || run.phase !== 'done') return;
    pf.apiBusy = true;
    render();
    try {
      const body = all
        ? { id: pf.verId, runId: run.runId, all: true }
        : { id: pf.verId, runId: run.runId, file, idx, decision };
      const r = await fetch(`/api/build/docs-api/decision?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `决断失败（${r.status}）`);
      pf.plan = { ...(pf.plan || {}), apiDocs: data.apiDocs || data.run || null };
    } catch (e) {
      toast(`✕ 差异处理失败：${e.message}（初稿与源码未修改，可重试）`, true);
    } finally {
      pf.apiBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function acceptAllApiIssues() {
    return decideApiIssue(null, null, null, true);
  }

  // 改稿提示词（有已接受差异且全部决断后）：服务端按已接受方案生成，复制到剪贴板并展开预览；
  // AI 按方案直接改运行目录里的初稿，本页不做机械替换。
  async function generateApiDraftPrompt() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.phase !== 'ready' || pf.apiBusy || !state.project) return;
    pf.apiBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/docs-api/draft-prompt?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `生成失败（${r.status}）`);
      pf.apiPrompt = { text: data.prompt };
      const ok = await copyText(data.prompt);
      if (ok) toast('✓ 改稿提示词已复制：交给 AI Agent 按已确认方案只改运行目录里的初稿，改完点「定稿并加入发布文档」');
      else toast('提示词已生成但复制失败：请在下方提示词文本框中全选（⌘A）并手动复制', true);
    } catch (e) {
      toast(`✕ 改稿提示词生成失败：${e.message}`, true);
    } finally {
      pf.apiBusy = false;
      if (state.pf === pf) render();
    }
  }

  // 定稿：把运行目录里改好的初稿写入项目根并登记为发布文档（含语言变体行）；重复定稿由
  // 服务端 400「已加入发布文档」兜底。成功后用响应整体替换版本 / 文档状态 / API 视图。
  async function finalizeApiDocs() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.phase !== 'ready' || pf.apiBusy || !state.project) return;
    pf.apiBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/docs-api/finalize?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `定稿失败（${r.status}）`);
      pf.plan = { ...(pf.plan || {}), apiDocs: data.apiDocs || null, customDocs: data.customDocs || pf.plan?.customDocs, docs: data.docs || pf.plan?.docs, docsFlow: data.docsFlow || pf.plan?.docsFlow };
      pf.version = data.version || pf.version;
      toast('✓ 已加入发布文档：接口文档随发布文档流程参与 AI 总结、AI 翻译与人工审核');
    } catch (e) {
      toast(`✕ 定稿失败：${e.message}`, true);
    } finally {
      pf.apiBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function submitAddDoc() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf?.addDoc?.open || pf.addDoc.busy || !state.project || pf.phase !== 'ready') return;
    const existing = pf.plan?.customDocs || [];
    // BUG-20260922-002：语言集参与展开重名比对（与服务端同口径）
    const r = validateCustomDocName(pf.addDoc.input, existing, pf.plan?.langs);
    if (r.error) {
      pf.addDoc.err = r.error; // 行内报错，不应用非法值
      if (state.pf === pf) render();
      toast(`✕ 添加失败：${r.error}`, true);
      return;
    }
    pf.addDoc.err = null;
    pf.addDoc.busy = true;
    render();
    try {
      const resp = await fetch(`/api/build/docs/custom?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, op: 'add', name: pf.addDoc.input }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `添加失败（${resp.status}）`);
      pf.addDoc = null;
      await ensurePublishPlan(true);
      const langCount = (data.docsFlow?.files || []).filter((f) => f.custom).length
        || (pf.plan?.langs || DEFAULT_DOC_LANGS).length;
      toast(`✓ 已添加 ${r.key}.md（随语言集自动展开 ${langCount} 个语言文件，其余语言由「AI 翻译」产出）`);
    } catch (e) {
      if (pf.addDoc) { pf.addDoc.busy = false; pf.addDoc.err = e.message; }
      toast(`✕ 添加失败：${e.message}`, true);
      if (state.pf === pf) render();
    }
  }

  async function removeCustomDocFile(file) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.phase !== 'ready' || !state.project || pf.docBusy) return;
    if (pf.plan?.summary?.phase === 'running') {
      toast('✕ AI 总结运行中，暂不可移除自定义文档', true);
      return;
    }
    const key = customDocKeyOfFile(pf.plan, file); // 展开文件名（KEY_<lang>.md）→ 整份 KEY
    if (!key) {
      toast(`✕ 移除失败：${file} 不是自定义文档文件`, true);
      return;
    }
    pf.docBusy = true;
    render();
    try {
      const resp = await fetch(`/api/build/docs/custom?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, op: 'remove', key }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `移除失败（${resp.status}）`);
      await ensurePublishPlan(true);
      toast(`已移除自定义文档 ${key}（已删除 ${(data.removedFiles || []).length} 个磁盘文件）`);
    } catch (e) {
      toast(`✕ 移除失败：${e.message}`, true);
    } finally {
      pf.docBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function loadReviewPair(key) {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf?.review?.open || !state.project) return;
    const pair = docFilesOf(pf.plan?.langs, pf.plan?.customDocs, pf.plan?.guide === true).filter((f) => f.key === key);
    const stamp = ++pf.seq;
    await Promise.all(pair.map(async (f) => {
      try {
        const r = await fetch(`/api/build/docs?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}&file=${encodeURIComponent(f.file)}`);
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
        if (state.pf !== pf || pf.seq !== stamp || !pf.review?.open || pf.review.key !== key) return;
        pf.review.contents[f.file] = data.content == null ? '' : data.content;
      } catch (e) {
        toast(`✕ ${f.file} 读取失败：${e.message}`, true);
        if (state.pf === pf && pf.review?.open) pf.review.contents[f.file] = '';
      }
    }));
    if (state.pf === pf && pf.review?.open && pf.review.key === key) render();
  }

  // BUG-20261207-008：审核互斥按文件粒度——busyFiles 按文件记账（该栏在途再点被静默拦截，
  // 不发第二个请求；其余栏不受影响，照常可点、照常发自己的请求），busy 恒等于「有任一栏在途」，
  // 供遮罩关闭守卫沿用。失败原因按文件留痕（errors），重试发起新请求时清除，成功后无残留。
  async function approveReviewFile(file) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf?.review?.open || !state.project) return;
    if (pf.review.busyFiles?.[file]) return;
    pf.review.busyFiles = pf.review.busyFiles || {};
    pf.review.errors = pf.review.errors || {};
    delete pf.review.errors[file]; // 失败留痕只描述最近一次请求：重试发起新请求即清除
    pf.review.busyFiles[file] = true;
    pf.review.busy = true;
    render(); // 点击立即呈现「审核中…」处理中态，不等请求返回（EXPECT-01）
    try {
      const r = await fetch(`/api/build/docs/review?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, file }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `审核失败（${r.status}）`);
      if (data.docsFlow) pf.plan = { ...(pf.plan || {}), docsFlow: data.docsFlow };
      const n = data.docsFlow?.reviewedCount ?? 0;
      const total = data.docsFlow?.files?.length || docFilesOf(pf.plan?.langs, pf.plan?.customDocs, pf.plan?.guide === true).length;
      toast(`✓ ${file} 已通过审核（${n}/${total}）`);
    } catch (e) {
      if (pf.review) pf.review.errors[file] = e.message; // 失败原因留按钮旁（EXPECT-03），与右上角提示互为补充
      toast(`✕ 审核失败：${e.message}`, true);
    } finally {
      if (pf.review) {
        delete pf.review.busyFiles[file];
        pf.review.busy = Object.keys(pf.review.busyFiles).length > 0;
      }
      if (state.pf === pf) render();
    }
  }

  async function commitDocs() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.busy || !state.project || pf.phase !== 'ready') return;
    // aria-disabled 按钮（HTML disabled 不派发 click）：点击给真实缺口反馈
    const flowEval = normalizeFlowEval(pf.plan || {});
    // REQ-20261208-002 SPEC-05：发布文档已提交但最新一轮核对还有未应用的已接受建议时不再短路
    //（重新提交应用这一轮）；已应用轮次（SPEC-04）维持既有短路提示
    if (pf.plan?.docs?.overall === 'committed' && pf.plan?.docs?.commitHash && !skillsApplyPending(pf.plan)) {
      toast(`已提交到本地 dev 分支（${short(pf.plan.docs.commitHash)}）：满足「合并入 main」前置`);
      return;
    }
    if (flowEval.canCommit !== true) {
      const missing = flowEval.missing || [];
      if (missing.length) {
        toast(`尚不可提交：还需 ${missing.length} 个文件通过审查（${missing.map((m) => `${m.file}（${DOCS_FLOW_LABEL[m.state] || m.state}）`).join('、')}）`, true);
      } else if ((flowEval.baselineShift || []).length) {
        toast(`尚不可提交：默认语言文档已更新（基准变更），${flowEval.baselineShift.length} 个翻译文档需重新 AI 翻译并审核`, true);
      }
      return;
    }
    pf.busy = true;
    pf.busyOp = 'commit'; // BUG-20261207-004：仅文档提交请求在途时 ⑤ 显示「提交中…」
    pf.commitMsg = null;
    render();
    try {
      const r = await fetch(`/api/build/docs/commit?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `提交失败（${r.status}）`);
      // REQ-20261208-002 SPEC-01/06：提交成功提示仍含「文档已提交」，带技能文档应用的提交短号
      const skcShort = data.skillsCommit?.commitHash ? String(data.skillsCommit.commitHash).slice(0, 8) : null;
      pf.commitMsg = data.noop
        ? `文档没有变化，未制造空提交${skcShort ? `；技能文档已应用（${skcShort}）` : ''}`
        : `已提交到本地 dev 分支（${String(data.commitHash || '').slice(0, 12)}；范围：${(data.files || []).join('、')}）${skcShort ? `；技能文档已应用（${skcShort}）` : ''}`;
      toast(data.noop
        ? `文档无变化，未空提交${skcShort ? `；技能文档已应用（${skcShort}）` : ''}`
        : `✓ 文档已提交到本地 dev 分支（${String(data.commitHash || '').slice(0, 8)}）${skcShort ? `；技能文档已应用（${skcShort}）` : ''}`);
      await Promise.all([ensurePublishPlan(true), refresh()]);
    } catch (e) {
      pf.commitMsg = `提交失败：${e.message}（内容已保留，可重试）`;
      toast(`✕ 文档提交失败：${e.message}`, true);
    } finally {
      pf.busy = false;
      pf.busyOp = null;
      if (state.pf === pf) render();
    }
  }

  function stopSummaryTimer() {
    if (state.summaryTimer) { clearInterval(state.summaryTimer); state.summaryTimer = null; }
  }

  function startSummaryTimer() {
    stopSummaryTimer();
    if (typeof setInterval !== 'function') return; // 测试沙箱无定时器：跳过（浏览器正常轮询）
    state.summaryTimer = setInterval(() => { summaryPoll(); }, SUMMARY_POLL_MS);
  }

  async function summaryPoll() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || !state.project || state.step !== 'docs' || pf.phase !== 'ready') return;
    try {
      const r = await fetch(`/api/build/docs-summary/current?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return; // 轮询失败静默（下一轮重试；显式动作另有 toast）
      if (state.pf !== pf || state.step !== 'docs') return;
      const prev = pf.plan?.summary || null;
      const prevTr = pf.plan?.translate || null;
      const prevChk = pf.plan?.docsCheck || null;
      const next = data.run || null;
      const nextTr = data.translate || null;
      const nextChk = data.docsCheck || null;
      // REQ-20261201-007：技能核对（Agent 经 atb skillscheck 回执）与检测清单随同一轮询吸收
      const prevSkc = pf.plan?.skillsCheck || null;
      const nextSkc = data.skillsCheck || null;
      const prevSkd = pf.plan?.skillsDocs || null;
      const nextSkd = Array.isArray(data.skillsDocs) ? data.skillsDocs : null;
      const changed = JSON.stringify(prev) !== JSON.stringify(next)
        || JSON.stringify(prevTr) !== JSON.stringify(nextTr)
        || JSON.stringify(prevChk) !== JSON.stringify(nextChk)
        || JSON.stringify(prevSkc) !== JSON.stringify(nextSkc)
        || (nextSkd ? JSON.stringify(prevSkd) !== JSON.stringify(nextSkd) : false)
        || JSON.stringify(pf.plan?.docsFlow || null) !== JSON.stringify(data.docsFlow || null);
      if (!changed) return;
      // REQ-20260924-001：docsCheck（AI 校对 run）随单次轮询同吸——校对建议栏结果自动刷新
      pf.plan = {
        ...(pf.plan || {}),
        summary: next,
        translate: nextTr,
        ...(data.docsFlow ? { docsFlow: data.docsFlow } : {}),
        docsCheck: nextChk,
        ...(nextSkc ? { skillsCheck: nextSkc } : {}),
        ...(nextSkd ? { skillsDocs: nextSkd } : {}),
      };
      seedChkDecisions(pf); // BUG-20260925-002：docsCheck 替换后决断重播种（服务端账本 + 本会话同 run 覆盖）
      render();
    } catch (error) { console.debug('build：文档进度轮询单轮失败，下轮再试', error); }
  }

  function betaStageIndexOf(beta) {
    if (!beta) return -1;
    if (beta.status === 'testing' || beta.status === 'done') return 3;
    if (beta.status === 'processing') return 2;
    if (beta.status === 'pushing') return beta.stage === 'upload' ? 1 : 0;
    return -1;
  }

  function previewNextBuild(cur) {
    let n = String(Math.floor(Date.now() / 1000));
    if (String(cur || '') === n) n = String(Number(n) + 1);
    return n;
  }

  async function doBetaPush() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.betaBusy || !state.project || pf.phase !== 'ready') return;
    const plan = pf.plan || {};
    if (plan.releaseTarget !== 'app-store') { toast('✕ 上架目标为「不涉及」，无需内测', true); return; }
    pf.betaBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/beta/push?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      toast('✓ 内测推送已开始：阶段进度在本页轮询展示');
      await ensurePublishPlan(true);
      ensureBetaPoll();
    } catch (e) {
      toast(`✕ 内测推送启动失败：${e.message}`, true);
    } finally {
      pf.betaBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function doBetaWnSync() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.betaBusy || !state.project) return;
    pf.betaBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/beta/info?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `重试失败（${r.status}）`);
      const st = data.beta?.infoSync?.state;
      const err = data.beta?.infoSync?.error || '';
      if (st === 'synced') {
        toast(`✓ What's New 已重新写入 ASC（内容取自 CHANGELOG 当前版本小节）`);
      } else if (st === 'missing') {
        toast(`△ What's New 未写入：${err}`, true);
      } else {
        toast(`✕ What's New 重试未成功：${err || '未知原因'}（可稍后重试）`, true);
      }
      await ensurePublishPlan(true);
    } catch (e) {
      toast(`✕ What's New 重试请求失败：${e.message}`, true);
    } finally {
      pf.betaBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function doBetaComplete() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.betaBusy || !state.project) return;
    pf.betaConfirm = true;
    render();
  }

  async function submitBetaComplete() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || !pf.betaConfirm || pf.betaBusy || !state.project) return;
    pf.betaBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/beta/complete?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `完成失败（${r.status}）`);
      pf.betaConfirm = false;
      toast('✓ 内测任务已完成：完成时点已记录，「发布」步已解锁');
      await ensurePublishPlan(true);
    } catch (e) {
      toast(`✕ 内测完成失败：${e.message}`, true);
    } finally {
      pf.betaBusy = false;
      if (state.pf === pf) render();
    }
  }

  function doBetaRebuild() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.betaBusy || !state.project) return;
    pf.betaRebuildConfirm = true;
    render();
  }

  async function submitBetaRebuild() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || !pf.betaRebuildConfirm || pf.betaBusy || !state.project) return;
    pf.betaBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/beta/rebuild?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      pf.betaRebuildConfirm = false;
      toast('✓ 重新上传已开始：将生成新构建号，阶段进度在本页轮询展示');
      await ensurePublishPlan(true);
      ensureBetaPoll();
    } catch (e) {
      toast(`✕ 重新上传启动失败：${e.message}`, true);
    } finally {
      pf.betaBusy = false;
      if (state.pf === pf) render();
    }
  }

  function doBetaFixCap() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.betaBusy || !state.project) return;
    pf.betaFixConfirm = true;
    render();
  }

  async function submitBetaFixCap() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || !pf.betaFixConfirm || pf.betaBusy || !state.project) return;
    pf.betaBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/beta/fix-capabilities?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, confirm: true }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `修复失败（${r.status}）`);
      pf.betaFixConfirm = false;
      toast(`✓ 一键修复完成：${data.fix?.note || '已执行'}`);
      await ensurePublishPlan(true);
      ensureBetaPoll(); // 修复通过自动续跑推送时轮询进度
    } catch (e) {
      toast(`✕ 一键修复失败：${e.message}`, true);
    } finally {
      pf.betaBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function doStorefrontRun() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.sfBusy || !state.project || pf.phase !== 'ready') return;
    const plan = pf.plan || {};
    if (plan.releaseTarget !== 'app-store') { toast('✕ 上架目标为「不涉及」，无需自动配置上架', true); return; }
    pf.sfBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/storefront/run?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `执行失败（${r.status}）`);
      const sf = data.storefront || {};
      const failed = (sf.items || []).filter((x) => x.state === 'failed').length;
      toast(failed ? `△ 上架自动化完成：${failed} 项失败（可「重试失败项」）` : '✓ 上架自动化配置完成', !!failed);
      await ensurePublishPlan(true);
    } catch (e) {
      toast(`✕ 上架自动化执行失败：${e.message}`, true);
    } finally {
      pf.sfBusy = false;
      if (state.pf === pf) render();
    }
  }

  function stopBetaPoll() {
    if (state.betaPollTimer) { clearInterval(state.betaPollTimer); state.betaPollTimer = null; }
  }

  function betaPollActive(plan) {
    return !!plan && (['pushing', 'processing'].includes(plan.beta?.status)
      || plan.beta?.infoSync?.state === 'syncing'
      || plan.storefront?.status === 'running');
  }

  function ensureBetaPoll() {
    if (state.betaPollTimer || typeof setInterval !== 'function') return; // 测试沙箱无定时器：跳过
    if (state.step !== 'beta' && state.step !== 'release') return;
    const pf = state.pf;
    if (!pf || pf.phase !== 'ready' || !betaPollActive(pf.plan)) return;
    state.betaPollTimer = setInterval(() => { betaPollTick(); }, BETA_POLL_MS);
  }

  async function betaPollTick() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || !state.project || (state.step !== 'beta' && state.step !== 'release')) { stopBetaPoll(); return; }
    try {
      const r = await fetch(`/api/build/publish-plan?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return; // 单轮失败静默，下轮再试
      if (state.pf !== pf) { stopBetaPoll(); return; }
      pf.plan = data;
      if (!betaPollActive(data)) stopBetaPoll();
      render();
    } catch (error) { console.debug('build：发布计划轮询单轮失败，下轮再试', error); }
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
      state.remoteSynced = true; // fetch 成功（BUG-20260914-006：空态区分依据；细分见 lastSync）
      state.lastSync = { pushed, failed, skipped: data.skipped || [], remote: data.remote || 'origin' };
      // BUG-20260914-017：main 被跳过必须在结果反馈中明示（不静默）——直接用服务端 skipped
      // 数据判断，本地无 main（skipped 不含 main）时不误报。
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

  function filteredVersions() {
    // REQ-20261207-002：版本卡片列表不再随搜索收窄——本函数回归「全部版本」口径，仅作渲染数据源；
    // 关键词命中改由 searchHits() 承接（进右侧搜索结果面板）。
    return state.data?.versions || [];
  }

  // REQ-20261207-002：版本命中（按版本号 / 版本名 / 关联单号匹配）——行内容为版本名 + 计划号 + 当前阶段口径。
  function versionMatches(v, q) {
    return `${v.id} ${v.name} ${(v.items || []).map((x) => x.itemId).join(' ')}`.toLowerCase().includes(q);
  }

  function stageOf(v) {
    const s = v && v.status;
    if (s === 'merged') return docsMergedOf(v) ? '正式发布' : MERGE_PARTIAL_LABEL;
    if (s === 'merging') return '合并中';
    if (s === 'failed') return '失败（可重试）';
    return '计划中';
  }

  function pickedCommitCount(p) {
    let n = 0;
    for (const id of p.picked) {
      n += autoAssociationOf((p.candidates || []).find((x) => x.itemId === id)).length;
    }
    return n;
  }

  // REQ-20261201-008：guide = 版本计划包含教程标记（plan.guide === true）——标准类键序列
  // 在 README 后插入 GUIDE（第五类，随语言集展开，与服务端 publish-flow 同口径镜像）；
  // 缺省 / false 时输出与既有口径逐字节一致（存量计划零变化）。
  function docFilesOf(langs, customDocs, guide = false) {
    const ls = Array.isArray(langs) && langs.length ? langs : DEFAULT_DOC_LANGS;
    const keys = guide ? ['README', 'GUIDE', ...DOC_KEYS.slice(1)] : DOC_KEYS;
    const cus = [];
    const seen = Object.create(null);
    for (const raw of Array.isArray(customDocs) ? customDocs : []) {
      // REQ-20261201-006：清单键保留精确大小写（API-export / API-bin），大小写不敏感去重
      const name = String(raw ?? '').trim();
      const k = name.toUpperCase();
      if (!k || !/^[A-Z][A-Z0-9_-]*$/.test(k) || k.length > CUSTOM_DOC_KEY_MAX || seen[k]) continue;
      seen[k] = true;
      ls.forEach((lang, i) => cus.push({ key: name, lang, file: `${name}${i === 0 ? '' : `_${lang}`}.md`, custom: true }));
    }
    return [
      ...keys.flatMap((key) => ls.map((lang, i) => ({ key, lang, file: `${key}${i === 0 ? '' : `_${lang}`}.md` }))),
      ...DOC_SINGLE_KEYS.map((key) => ({ key, lang: null, file: `${key}.md`, single: true, isDefault: true })),
      ...cus,
    ];
  }

  function customDocKeyOfFile(plan, file) {
    const f = docFilesOf(plan?.langs, plan?.customDocs, plan?.guide === true).find((x) => x.custom && x.file === String(file || ''));
    return f ? f.key : null;
  }

  function validateCustomDocName(raw, existing, langs) {
    let name = String(raw ?? '').trim();
    const emptyErr = { error: '文件名不能为空（如 MIGRATION.md）' };
    if (!name) return emptyErr;
    if (/\.md$/i.test(name)) name = name.slice(0, -3);
    if (!name) return emptyErr;
    if (name.length > CUSTOM_DOC_KEY_MAX) return { error: `文件名过长（上限 ${CUSTOM_DOC_KEY_MAX} 字符）` };
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(name)) return { error: '存在非法字符：仅允许字母开头，字母 / 数字 / 连字符 / 下划线（.md 后缀可省略，自动补全；不支持子目录）' };
    const key = name.toUpperCase();
    // REQ-20261201-008：GUIDE 是所有计划的保留名（含存量——旧计划不能补教程，人工第 1 轮选 B），
    // 与服务端 normalizeCustomDocName 同口径镜像
    if (/^(?:README|CHANGELOG|FEATURES|AGENTS|GUIDE|LICENSE)(?:_[A-Za-z]{2,3})?$/.test(key)) {
      return { error: `与标准发布文档重名：${key}（README / CHANGELOG / FEATURES / AGENTS / GUIDE / LICENSE 及 _语言 后缀为保留名）` };
    }
    const have = (Array.isArray(existing) ? existing : []).map((x) => String(x ?? '').trim().toUpperCase());
    if (have.includes(key)) return { error: `自定义文档重复：${key}.md 已在清单中` };
    if (have.length >= CUSTOM_DOC_MAX) return { error: `超出自定义文档数量上限（${CUSTOM_DOC_MAX} 份）` };
    const ls = Array.isArray(langs) && langs.length ? langs : DEFAULT_DOC_LANGS;
    const expand = (k) => ls.map((l, i) => `${k}${i === 0 ? '' : `_${l}`}.md`);
    const mine = expand(key).map((f) => f.toLowerCase());
    for (const other of have) {
      for (const f of expand(other)) {
        if (mine.includes(f.toLowerCase())) {
          return { error: `自定义文档重复：${key}.md 展开后与自定义文档 ${other} 的 ${f} 重名（自定义文档添加一次即随语言集自动展开）` };
        }
      }
    }
    return { key };
  }

  function validateLangSetInput(raw) {
    const s = String(raw ?? '').trim();
    if (!s) return { error: '语言集不能为空（至少一个语言缩写，如 cn,en）' };
    const parts = s.split(',').map((x) => x.trim());
    const seen = {};
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p) return { error: `存在空的语言项（连续逗号）：第 ${i + 1} 项为空` };
      if (!/^[a-zA-Z]{2,3}$/.test(p)) return { error: `存在非法缩写「${p.slice(0, 20)}」：语言缩写以国际规范为准（2–3 个字母，如 cn / zh / en / fr / ja）` };
      const low = p.toLowerCase();
      if (seen[low]) return { error: `语言重复：「${low}」出现多次` };
      seen[low] = true;
    }
    return { langs: parts.map((x) => x.toLowerCase()) };
  }

  function normalizeFlowEval(p) {
    const langs = Array.isArray(p?.langs) && p.langs.length ? p.langs : DEFAULT_DOC_LANGS;
    const files = ((p?.docsFlow && p.docsFlow.files) || docFilesOf(langs, p?.customDocs, p?.guide === true))
      .map((f) => ({ ...f, isDefault: f.isDefault != null ? !!f.isDefault : (f.lang == null ? true : f.lang === langs[0]) }));
    const defaultFiles = files.filter((f) => f.isDefault);
    const restFiles = files.filter((f) => !f.isDefault);
    const reviewedOf = (list) => list.filter((f) => f.state === 'reviewed').length;
    const missingOf = (list) => list.filter((f) => f.state !== 'reviewed').map((f) => ({ file: f.file, state: f.state }));
    const base = p?.docsFlow || {};
    const defaultReviewedCount = base.defaultReviewedCount != null ? base.defaultReviewedCount : reviewedOf(defaultFiles);
    const restReviewedCount = base.restReviewedCount != null ? base.restReviewedCount : reviewedOf(restFiles);
    return {
      ...base,
      files,
      defaultFiles,
      restFiles,
      reviewedCount: base.reviewedCount != null ? base.reviewedCount : defaultReviewedCount + restReviewedCount,
      defaultReviewedCount,
      restReviewedCount,
      missing: base.missing != null ? base.missing : missingOf(files),
      translateMissing: base.translateMissing != null ? base.translateMissing : missingOf(defaultFiles),
      canTranslate: base.canTranslate != null ? base.canTranslate === true : defaultFiles.length > 0 && defaultReviewedCount === defaultFiles.length && restFiles.length > 0,
      baselineShift: base.baselineShift || [],
      canCommit: base.canCommit === true,
      scopeStale: !!base.scopeStale,
    };
  }

  function splitProofreadIssues(text) {
    const rows = String(text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    return rows.length ? rows : [String(text || '').trim()].filter(Boolean);
  }

  function parseIssueLineNo(text) {
    const s = String(text || '');
    let m = s.match(/第\s*(\d{1,5})\s*行/);
    if (m) return Math.max(1, parseInt(m[1], 10));
    m = s.match(/^\s*(?:L\s*)?(\d{1,5})\s*[.、:：)）]/);
    if (m) return Math.max(1, parseInt(m[1], 10));
    return null;
  }

  function parseChkSuggestion(text) {
    const s = String(text || '');
    const m = s.match(/「([^「」]*)」\s*(?:→|->)\s*(?:建议\s*)?「([^「」]*)」/);
    const before = m ? m[1] : null;
    const after = m ? m[2] : null;
    return {
      line: parseIssueLineNo(s),
      before,
      after,
      applicable: !!m && before !== '' && before !== after,
    };
  }

  function classifyChkIssue(text) {
    const s = String(text || '');
    if (s.includes('待确认') || (s.includes('无法') && (s.includes('验证') || s.includes('确认')))) return '待确认';
    if (/链接|死链|超链|可达|https?:\/\/|www\./.test(s)) return '链接';
    if (/错别字|同音|形近|多字|漏字|笔误|应为/.test(s)) return '错别字';
    if (/语法|标点|句读|主语|搭配|残缺/.test(s)) return '语法';
    return '行文规范';
  }

  function applyChkSuggestion(content, s) {
    const before = String(s?.before ?? '');
    const after = String(s?.after ?? '');
    if (!before || before === after) return { error: '无可应用文本' };
    const text = String(content ?? '');
    if (s?.line != null && s.line >= 1) {
      const lines = text.split('\n');
      const idx = Math.min(s.line, lines.length) - 1;
      if (!lines[idx].includes(before)) return { stale: true };
      lines[idx] = lines[idx].replace(before, after);
      return { content: lines.join('\n') };
    }
    const at = text.indexOf(before);
    if (at === -1) return { stale: true };
    return { content: text.slice(0, at) + after + text.slice(at + before.length) };
  }

  function chkPendingCount(plan, decisions) {
    const run = plan?.docsCheck;
    if (!run || run.phase !== 'done') return 0;
    const dec = decisions || {};
    let n = 0;
    for (const [file, text] of Object.entries(run.issues || {})) {
      splitProofreadIssues(text).forEach((row, i) => {
        const st = dec[`${run.runId}|${file}|${i}`];
        if (!st || st === 'pending') n += 1;
      });
    }
    return n;
  }

  function seedChkDecisions(pf) {
    const run = pf?.plan?.docsCheck;
    const out = {};
    if (run && run.runId) {
      for (const [k, st] of Object.entries(run.decisions || {})) out[`${run.runId}|${k}`] = st;
      for (const [k, st] of Object.entries(pf.chkDecisions || {})) {
        if (k.startsWith(`${run.runId}|`)) out[k] = st;
      }
    }
    pf.chkDecisions = out;
    return out;
  }

  function alreadyAppliedChk(content, s) {
    const after = String(s?.after ?? '');
    if (!after) return false;
    const text = String(content ?? '');
    if (s?.line != null && s.line >= 1) {
      const lines = text.split('\n');
      const idx = Math.min(s.line, lines.length) - 1;
      return lines[idx].includes(after);
    }
    return text.includes(after);
  }

  function editUnsaved(pf) {
    return !!(pf?.edit?.open && pf.edit.disk != null && pf.edit.content != null && pf.edit.content !== pf.edit.disk);
  }

  async function loadEditFile(file) {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf?.edit?.open || pf.edit.file !== file || !state.project) return;
    const stamp = ++pf.seq;
    try {
      const r = await fetch(`/api/build/docs?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}&file=${encodeURIComponent(file)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.pf !== pf || pf.seq !== stamp || !pf.edit?.open || pf.edit.file !== file) return;
      pf.edit.content = data.content == null ? '' : data.content;
      pf.edit.disk = pf.edit.content;
      pf.edit.loadErr = null;
    } catch (e) {
      if (state.pf !== pf || !pf.edit?.open || pf.edit.file !== file) return;
      pf.edit.loadErr = e.message; // content/disk 保持：读取失败不覆盖已有输入
    }
    // BUG-20260925-004：渲染只服务弹窗内容落点——弹窗已关（关闭动作与读取竞态）不再
    // 重渲染窗格（避免「随即关闭」仍触发整块重建与滚动回顶）。
    if (state.pf === pf && pf.edit?.open) render();
  }

  async function resolveEditPending(action) {
    const pf = state.pf;
    const pending = pf?.edit?.pending;
    if (!pending || pf.edit.busy) return false;
    const perform = () => {
      if (pending.kind === 'switch') doEditSwitch(pending.file);
      else if (pending.kind === 'refresh') doEditRefresh();
      else closeEditDialog();
    };
    if (action === 'cancel') { pf.edit.pending = null; render(); return false; }
    if (action === 'discard') { perform(); return true; }
    const ok = await saveEditFile();
    if (ok) perform();
    return ok;
  }

  async function saveEditFile() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf?.edit?.open || pf.edit.busy || !state.project || pf.edit.content == null) return false;
    pf.edit.busy = true;
    pf.edit.savedNote = null;
    pf.edit.pending = null;
    render();
    try {
      const r = await fetch(`/api/build/docs/save?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, file: pf.edit.file, content: String(pf.edit.content ?? '') }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `保存失败（${r.status}）`);
      if (data.docsFlow) pf.plan = { ...(pf.plan || {}), docsFlow: data.docsFlow };
      pf.edit.disk = String(pf.edit.content ?? '');
      pf.edit.savedNote = '已保存 ✓（未提交：需审核通过并「提交」后进入本地 dev；默认语言变化会使翻译基准失效）';
      toast(`✓ 已保存 ${pf.edit.file}（未提交：需审核通过并「提交」后进入本地 dev）`);
      return true;
    } catch (e) {
      toast(`✕ 保存失败：${e.message}（内容已保留在编辑框中，可重试）`, true);
      return false;
    } finally {
      if (pf.edit) pf.edit.busy = false;
      if (state.pf === pf) render();
    }
  }

  async function persistChkDecision(pf, run, file, idx, decision) {
    if (!state.project) return false;
    try {
      const r = await fetch(`/api/build/docs-check/decision?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pf.verId, runId: run.runId, file, idx, decision }),
      });
      return r.ok;
    } catch { return false; }
  }

  async function acceptChkSuggestion(file, idx) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    const run = pf?.plan?.docsCheck;
    if (!pf || pf.phase !== 'ready' || !state.project || !run || run.phase !== 'done') return;
    if (!pf.chkDecisions) pf.chkDecisions = {};
    const key = `${run.runId}|${file}|${idx}`;
    const cur = pf.chkDecisions[key];
    if (cur === 'accepted' || cur === 'rejected' || cur === 'stale') return; // 幂等不重复应用
    if (pf.chkBusy) return;
    const sug = parseChkSuggestion(splitProofreadIssues((run.issues || {})[file] || '')[idx] || '');
    if (!sug || !sug.applicable) return;
    pf.chkBusy = key;
    // BUG-20260925-001：锚定刚操作的条目（busy 中间渲染保留，决断渲染消费滚动到该条）
    pf.chkAnchor = { runId: run.runId, file, idx };
    render();
    try {
      const r0 = await fetch(`/api/build/docs?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}&file=${encodeURIComponent(file)}`);
      const d0 = await r0.json().catch(() => ({}));
      if (!r0.ok) throw new Error(d0.error || `读取失败（${r0.status}）`);
      const applied = applyChkSuggestion(d0.content == null ? '' : d0.content, sug);
      if (applied.stale || applied.error) {
        // BUG-20260925-002：定位失败先识别「此前已应用」（after 已在磁盘内容中——刷新丢
        // 决断后重复接受给非失败反馈，不误报「文本已变化」）；「原文被人工改过」仍标过期。
        const wasApplied = applied.stale ? alreadyAppliedChk(d0.content == null ? '' : d0.content, sug) : false;
        pf.chkDecisions[key] = wasApplied ? 'accepted' : 'stale';
        await persistChkDecision(pf, run, file, idx, wasApplied ? 'accepted' : 'stale');
        if (wasApplied) toast('✓ 该建议此前已应用：当前内容已是建议后的文本，无需重复操作');
        else toast('✕ 建议已过期：建议基于的文本已变化，未覆盖当前内容（请重新校对或点「✎ 修改」手动处理）', true);
        return;
      }
      const r = await fetch(`/api/build/docs/save?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, file, content: applied.content }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `保存失败（${r.status}）`);
      if (data.docsFlow) pf.plan = { ...(pf.plan || {}), docsFlow: data.docsFlow };
      pf.chkDecisions[key] = 'accepted';
      await persistChkDecision(pf, run, file, idx, 'accepted');
      toast(`✓ 已接受并保存 ${file} 的建议：文件回到待审核，翻译基准已更新`);
    } catch (e) {
      toast(`✕ 接受失败：${e.message}（文档未修改，可重试）`, true);
    } finally {
      pf.chkBusy = null;
      if (state.pf === pf) render();
    }
  }

  async function rejectChkSuggestion(file, idx) {
    if (blockPublished(selVersion())) return;
    const pf = state.pf;
    const run = pf?.plan?.docsCheck;
    if (!run || pf.chkBusy) return;
    if (!pf.chkDecisions) pf.chkDecisions = {};
    const key = `${run.runId}|${file}|${idx}`;
    const cur = pf.chkDecisions[key];
    if (cur === 'accepted' || cur === 'rejected' || cur === 'stale') return;
    pf.chkDecisions[key] = 'rejected';
    // BUG-20260925-001：拒绝同样锚定当前条目（重渲染后视图不跳回第一条）
    pf.chkAnchor = { runId: run.runId, file, idx };
    toast('已拒绝该条建议：原文保持不变');
    render();
    await persistChkDecision(pf, run, file, idx, 'rejected');
  }

  // REQ-20261201-010：npm 一步还能续跑的版本——版本已置为已发布（步骤清单 released 成功）而运行
  // 以失败收尾。此时允许走发布流程续跑 npm（重试 / 查询），不受已发布只读锁限制。
  function npmResumable(v) {
    const rel = relOf(v);
    return !!v && !!rel && (rel.runs || []).some((r) => {
      const steps = Array.isArray(r.steps) ? r.steps : [];
      return r.status === 'failed' && steps.some((s) => s.key === 'released' && s.status === 'done');
    });
  }
  function blockPublished(v, { npmResume = false } = {}) {
    if (!publishedOf(v)) return false;
    if (npmResume && npmResumable(v)) return false;
    toast(PUBLISHED_READ_ONLY, true);
    return true;
  }


  function render(...args) { cleanInvalidConfirmations(); renderView(...args); reconcileLifecycle(); }
  // 进入、切换、刷新和恢复均经 action 收敛；重复调用不叠加读取与计时器。
  function reconcileLifecycle() {
    if (state.tab !== 'versions' || !state.data?.isRepo) return;
    const v0 = selVersion();
    const needPf = v0 && ['docs', 'merge', 'beta', 'release'].includes(state.step) && (!state.pf || state.pf.verId !== v0.id);
    if (needPf) ensurePublishPlan();
    if (v0 && state.step === 'release' && (!state.rel || state.rel.verId !== v0.id)) ensureReleaseData();
    ensureReleasePoll(); ensureBetaPoll();
    if (v0 && state.step === 'docs' && !state.summaryTimer) startSummaryTimer();
  }

  function snapshot() {
    // BUG-20260915-014：详情页签进快照（刷新后保留正确页签；运行选中不持久化，
    // 重进发布页签自动选最新一条，不混入其他版本记录——README「待确认」最低要求）；
    // REQ-20260920-003：改为五步流程 step（仅认合法值；轮询句柄不进快照，重进自愈恢复）；
    // REQ-20260929-004：合法值含 beta（内测，App Store 目标六步形态）。
    const steps = STEP_KEYS_ALL;
    return { tab: state.tab, selVerId: state.selVerId, logBranch: state.logBranch, step: steps.includes(state.step) ? state.step : 'plan' };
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
    resetItemsList(); // REQ-20260915-003：恢复浏览位置视为重新选中版本，清空关联列表搜索回第一页
    state.rel = null; // BUG-20260915-014：恢复视为重新选中版本，发布数据按需重载
    state.pf = null;  // REQ-20260920-003：发布流程数据按需重载
    // REQ-20260926-002：仅认新五步键；旧快照 link（关联条目与提交）归一为 plan（并入第一步）；
    // REQ-20260929-004：合法值含 beta（内测，App Store 目标六步形态）。
    state.step = STEP_KEYS_ALL.includes(snap.step)
      ? snap.step
      : (snap.step && LEGACY_STEP_KEY[snap.step]) || 'plan';
    state.logBranch = typeof snap.logBranch === 'string' ? snap.logBranch : null;
    state.pendingRestore = null;
    // 失败启动期间可能已保存默认态；恢复成功后沿统一写者更新快照，保证再次刷新仍可恢复。
    components.notifyState?.();
    if (state.tab === 'branches' && !state.branches) loadBranches();
    if (state.logBranch) selectBranch(state.logBranch);
  }

  function setTab(t) {
    state.tab = TABS.some(([k]) => k === t) ? t : 'versions';
    if (state.tab === 'branches' && !state.branches && state.data?.isRepo) loadBranches();
    render();
    // BUG-20261102-002：子页签切换即时落浏览快照——View 注入 notifyState 派发 atb:build-state
    //（app.js 统一监听落盘；未注入时静默跳过，口径同 actions/marketing.mjs setTab）。
    components.notifyState?.();
  }
  // REQ-20261207-004 SPEC-03：版本页签「更多」——点击一次性渲染全部剩余页签并重渲染；
  // 展开态存 state.versExpanded（本次浏览会话内保持，轮询重渲染不回缩；不进快照，刷新回默认截断）。
  function expandVersions() {
    state.versExpanded = true;
    render();
  }
  function paginateItems(list, page, size) {
    const src = list || [];
    const total = src.length;
    const n = Math.max(1, Math.floor(Number(size)) || 1);
    const pages = total ? Math.ceil(total / n) : 0;
    const p = Math.max(1, Math.min(pages || 1, Math.floor(Number(page)) || 1));
    const start = (p - 1) * n;
    return { total, pages, page: p, size: n, start, rows: src.slice(start, start + n) };
  }

  function itemsPageView() {
    const v = selVersion();
    if (!v) return null;
    const pg = paginateItems(filterVersionItems(v.items, state.itemsQuery), state.itemsPage, ITEMS_PAGE_SIZE);
    state.itemsPage = pg.page;
    return pg;
  }

  function submitItemsSearch() {
    state.itemsQuery = String(state.itemsQueryInput || '').trim();
    state.itemsPage = 1;
    render();
  }

  function clearItemsSearch() {
    state.itemsQuery = '';
    state.itemsQueryInput = '';
    state.itemsPage = 1;
    render();
  }

  function gotoItemsPage(page) {
    const v = selVersion();
    if (!v) return;
    const pg = paginateItems(filterVersionItems(v.items, state.itemsQuery), page, ITEMS_PAGE_SIZE);
    if (pg.page === state.itemsPage) return;
    state.itemsPage = pg.page;
    render();
  }

  function setItemsQueryInput(value) { state.itemsQueryInput = value; }
  function updateCreateDraft(input) { if(state.createPanel&&!state.createPanel.busy)Object.assign(state.createPanel,input); }
  function updateLogQueryInput(value) { state.logQueryInput=value; }
  function updateSecondaryEditContent(content) { const e=state.pf?.edit;if(e?.open&&!e.busy)e.content=content; }
  function updatePublishDraft(input) { const pf=state.pf;if(!pf)return;if(Object.hasOwn(input,'langsInput'))pf.langsInput=input.langsInput;if(pf.addDoc&&Object.hasOwn(input,'addDocInput'))pf.addDoc.input=input.addDocInput; }
  function updateAnswerText(text) { if(state.answer&&!state.answer.busy)state.answer.text=text; }
  function openLicensePicker() {
    const pf = state.pf;
    if (!pf) return;
    const reuse = pf.license?.list || null; // 已拉取过的目录直接复用（重开不重复请求）
    pf.license = { open: true, sel: null, busy: false, loading: !reuse, error: null, list: reuse };
    render();
    if (!reuse) loadDocLicenses();
  }

  function closeLicensePicker() {
    const pf = state.pf;
    if (!pf?.license || pf.license.busy) return;
    pf.license = null;
    render();
  }

  function openAddDoc() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.phase !== 'ready') {
      toast('发布流程数据未就绪：请先刷新或重试后再添加自定义文档', true);
      return;
    }
    pf.addDoc = { open: true, input: '', err: null, busy: false, focus: true };
    render();
  }

  function closeAddDoc() {
    const pf = state.pf;
    if (!pf?.addDoc || pf.addDoc.busy) return; // 添加请求进行中不误关
    pf.addDoc = null;
    render();
  }

  function openReview() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.phase !== 'ready') {
      toast('发布流程数据未就绪：请先刷新或重试后再审查', true);
      return;
    }
    // BUG-20261207-008：busyFiles（按文件在途）与 errors（按文件失败留痕）随对话框初始化
    pf.review = { open: true, key: 'README', contents: {}, busy: false, busyFiles: {}, errors: {} };
    render();
    loadReviewPair(pf.review.key);
  }

  function closeReview() {
    const pf = state.pf;
    if (!pf?.review) return;
    pf.review = null;
    // BUG-20260925-004：关闭是轻量本地操作——只摘对话框元素，窗格 DOM 不整块重建
    //（原关闭即强制刷新：先置 loading 占位再整块重建，导致闪烁与滚动 / 页签丢失）；
    // 最新四态与门禁由后台静默同步按需更新。BUG-20260925-006：对话框已只读，无编辑
    // 草稿需回同步。
    removeReviewDialog();
    syncDocsPlanSilently();
  }

  function switchReviewTab(key) {
    const pf = state.pf;
    if (!pf?.review?.open || pf.review.key === key) return;
    pf.review.key = key;
    render();
    loadReviewPair(key);
  }

  function openReleaseTab(verId) {
    const v = verId ? findVersion(verId) : selVersion();
    if (!v) return;
    if (v.id !== state.selVerId) selectVersion(v.id); // 清空旧版本发布数据（含记录与错误）
    state.step = 'release';
    stopReleasePoll();
    renderView();
    return ensureReleaseData();
  }

  function openPushConfirm(branch) {
    if (state.pushBusy) return;
    state.pushConfirm = { branch };
    render();
  }

  function openSecondaryEdit(target) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.phase !== 'ready') {
      toast('发布流程数据未就绪：请先刷新或重试后再编辑', true);
      return;
    }
    const defaults = normalizeFlowEval(pf.plan || {}).defaultFiles;
    if (!defaults.length) {
      toast('当前版本没有默认语言文档可编辑', true);
      return;
    }
    const hit = target && target.file ? defaults.find((f) => f.file === String(target.file)) : null;
    const file = hit ? hit.file : defaults[0].file;
    const ln = target?.line != null ? parseInt(target.line, 10) : null;
    pf.edit = {
      open: true, file, mode: 'edit', content: null, disk: null, busy: false,
      loadErr: null, pending: null, savedNote: null,
      pendingFocus: hit && Number.isFinite(ln) && ln >= 1 ? { line: ln } : null,
    };
    render();
    loadEditFile(file).then(() => focusEditIssue());
  }

  function requestEditSwitch(file) {
    const pf = state.pf;
    if (!pf?.edit?.open || pf.edit.busy || !file || file === pf.edit.file) return;
    if (editUnsaved(pf)) { pf.edit.pending = { kind: 'switch', file }; render(); return; }
    doEditSwitch(file);
  }

  function requestEditRefresh() {
    const pf = state.pf;
    if (!pf?.edit?.open || pf.edit.busy) return;
    if (editUnsaved(pf)) { pf.edit.pending = { kind: 'refresh' }; render(); return; }
    doEditRefresh();
  }

  function requestEditClose() {
    const pf = state.pf;
    if (!pf?.edit?.open || pf.edit.busy) return;
    if (editUnsaved(pf)) { pf.edit.pending = { kind: 'close' }; render(); return; }
    closeEditDialog();
  }

  function doEditSwitch(file) {
    const pf = state.pf;
    if (!pf?.edit?.open || !file) return;
    pf.edit.pending = null;
    pf.edit.file = file;
    pf.edit.content = null;
    pf.edit.disk = null;
    pf.edit.loadErr = null;
    pf.edit.savedNote = null;
    render();
    loadEditFile(file);
  }

  function doEditRefresh() {
    const pf = state.pf;
    if (!pf?.edit?.open) return;
    const file = pf.edit.file;
    pf.edit.pending = null;
    pf.edit.content = null;
    pf.edit.disk = null;
    pf.edit.loadErr = null;
    render();
    loadEditFile(file);
  }

  function closeEditDialog() {
    const pf = state.pf;
    if (!pf?.edit?.open) return;
    pf.edit = null;
    // BUG-20260925-004：同 closeReview——只摘弹窗元素不整块重建窗格，最新四态与门禁由
    // 后台静默同步按需更新（不进 loading 占位、不回顶）。
    removeEditDialog();
    syncDocsPlanSilently();
  }

  // 展示模型只计算业务结果，不在模板计算过程中修改输入。
  function versionControls(v) {return {deleteDisabled:publishedOf(v)||v?.status==='merging'||state.mergeBusy,partialMerge:v?.status==='merged'&&!docsMergedOf(v),merging:v?.status==='merging',failed:v?.status==='failed',merged:v?.status==='merged',lockItems:v?.status==='merging'||releasedOf(v)};}
  function reviewModel(plan,key) {
    const flow=plan?.docsFlow || {files:docFilesOf(plan?.langs,plan?.customDocs,plan?.guide===true).map(f=>({...f,state:f.custom?(f.lang==null||f.lang===(plan?.langs||DEFAULT_DOC_LANGS)[0]?'unsummarized':'untranslated'):(!f.single?'unsummarized':'unwritten')})),reviewedCount:0};
    const files=flow.files.length?flow.files:docFilesOf(plan?.langs,plan?.customDocs,plan?.guide===true),stateOf=file=>(flow.files.find(f=>f.file===file)||{}).state||'unsummarized';
    // REQ-20261201-008：页签键随包含教程标记展开（带教程计划 GUIDE 页签排在 README 之后）
    const docKeys=plan?.guide===true?['README','GUIDE',...DOC_KEYS.slice(1)]:DOC_KEYS;
    return {flow,files,pair:files.filter(f=>f.key===key),stateOf,keys:[...docKeys,...DOC_SINGLE_KEYS,...(plan?.customDocs||[]).map(x=>String(x||'').trim()).filter(Boolean)]};
  }
  function selectLogRow(hash,{toggle=false}={}) {if(toggle&&state.logSelected===hash){state.logSelected=null;render();return false;}if(state.logSelected===hash)return false;state.logSelected=hash;render();return true;}
  function beginInlineEdit(field) {const v=selVersion();if(!v||blockPublished(v))return;if(v.status==='merging'){toast('版本合并中，暂不可修改',true);return;}state.edit={id:v.id,field};render();}
  function submitInlineEdit(field,value) {const v=selVersion();if(v&&value!=null){state.edit=null;return saveInfo(v.id,{[field==='desc'?'description':'name']:value});}}
  function cancelInlineEdit(){state.edit=null;render();}
  function closeConfirmation(kind) {if(kind==='delete'&&state.deleteBusy)return;if(kind==='panels'){state.createPanel=null;state.addPanel=null;}else state[`${kind}Confirm`]=null;render();}
  function closeAnswer(){state.answer=null;render();}
  function closeBetaConfirmation(key){const pf=state.pf;if(!pf||!pf[key]||pf.betaBusy)return;pf[key]=false;render();}
  function selectDocLanguage(lang){if(state.pf&&lang){state.pf.docLang=lang;render();}}
  function selectProofreadFile(file){const pf=state.pf;if(pf&&file){pf.chkFile=file;pf.chkAnchor=null;pf.chkScrollReset=true;render();}}
  function setEditMode(mode){const pf=state.pf;if(pf?.edit){pf.edit.mode=mode==='preview'?'preview':'edit';render();}}
  function selectLicense(key){const pf=state.pf;if(pf?.license){pf.license.sel=key;render();}}
  function retryLicenses(){const pf=state.pf;if(!pf?.license)return;pf.license.loading=true;pf.license.error=null;render();return loadDocLicenses();}
  function cancelEditPending(){const pf=state.pf;if(pf?.edit){pf.edit.pending=null;render();}}
  function cleanInvalidConfirmations(){for(const key of ['releaseFlow','mergeConfirm','deleteConfirm']){const modal=state[key];if(modal&&!findVersion(modal.verId))state[key]=null;}}
  function dismissOverlay(){if(state.pf?.edit?.pending){cancelEditPending();return true;}if(state.pf?.edit?.open){requestEditClose();return true;}if(state.pf?.review?.open){closeReview();return true;}if(state.pf?.license?.open){closeLicensePicker();return true;}if(state.pushConfirm){closeConfirmation('push');return true;}if(state.deleteConfirm){closeConfirmation('delete');return true;}if(state.releaseFlow){closePublishFlow();return true;}if(state.mergeConfirm){closeConfirmation('merge');return true;}if(state.answer){closeAnswer();return true;}if(state.createPanel||state.addPanel){closeConfirmation('panels');return true;}return false;}

  function translationControls(pf) {
    const label=pf?.plan?.translate?.phase==='running'?`翻译中 ${pf.plan.translate.counts.translated}/${pf.plan.translate.counts.total}`:'AI 翻译';
    if(!pf?.plan)return {ready:false,label,can:false};if(pf.plan.translate?.phase==='running')return {ready:true,running:true,label,can:false};
    const flow=normalizeFlowEval(pf.plan),gap=flow.translateMissing||[],pending=chkPendingCount(pf.plan,pf.chkDecisions);let can=flow.canTranslate===true,reason;
    if(pending>0){can=false;reason=`AI 翻译未解锁：尚有 ${pending} 条校对建议未处理（逐条接受或拒绝后解锁，见右侧校对建议栏）`;}
    else if(can)reason='复制 AI 翻译提示词到剪贴板：以已审核的默认语言文档为唯一基准，交给 AI Agent 逐文件翻译剩余语言文档（默认语言全部审核后解锁）';
    else if(!gap.length&&!(flow.restFiles||[]).length)reason='语言集只有一个语言：无翻译目标，可跳过翻译（直接进行提交）';
    // BUG-20261208-001：缺口清单改多行拼接（首行前缀 + 逐文件一行 + 收尾括号行）——title 属性
    // 整值匹配，单行清单里的「文件名（状态）」插值槽无法整词命中，英文界面状态词残留中文；
    // 换行后每行独立整词命中（i18n.js 属性按行翻译），词条「◇（状态）」见 EN_DYNAMIC
    else reason=`AI 翻译未解锁：默认语言尚缺 ${gap.length} 个文件审核（\n${gap.map((m,i)=>`${m.file}（${DOCS_FLOW_LABEL[m.state]||m.state}）${i<gap.length-1?'、':''}`).join('\n')}\n）`;
    return {ready:true,running:false,can,reason,label};
  }
  // REQ-20261208-002 SPEC-05（纯函数）：最新一轮技能核对已收尾、决断齐、还有已接受建议，且这一轮
  // 尚未应用（无 docsSkills 记录，或 docsSkills.runId 不是这一轮）→ true。此时发布文档虽已提交，
  // 「提交」按钮仍保持可点（重新提交应用这一轮），不进入「⑤ 已提交 ✓」终态。
  function skillsApplyPending(plan) {
    const c = plan?.skillsCheck || null;
    if (!c || c.phase !== 'done') return false;
    const applied = plan?.version?.docsSkills || null;
    if (applied && applied.commitHash && applied.runId === c.runId) return false;
    return (c.issues || []).some((x) => x.decision === 'accepted');
  }
  function commitControls(pf) {
    if(!pf?.plan)return {ready:false};const flow=normalizeFlowEval(pf.plan),committed=pf.plan.docs?.overall==='committed'&&pf.plan.docs?.commitHash,missing=flow.missing||[],ok=flow.canCommit===true;
    // BUG-20261208-001：缺口清单改多行拼接（同 translationControls——首行前缀 + 逐文件一行，
    // 每行独立整词命中，收尾无括号与原句一致）
    // REQ-20261208-002 SPEC-05：发布文档已提交但最新一轮核对还有未应用的已接受建议 → 不按
    // 「已提交」终态处理（重新提交应用这一轮；SPEC-04 已应用轮次回到终态禁用）
    const committedFinal = committed && !skillsApplyPending(pf.plan);
    return {ready:true,committed:committedFinal,busy:pf.busy,ok,reason:ok?'把语言集内文档与 LICENSE.md 提交到本地 dev 分支（pathspec 限定，不夹带业务源码）':`还需 ${missing.length} 个文件通过审查：\n${missing.map((m,i)=>`${m.file}（${DOCS_FLOW_LABEL[m.state]||m.state}）${i<missing.length-1?'、':''}`).join('\n')}`};
  }
  // REQ-20261127-003：npm 发布项目（package.json 配置 publishConfig.registry）主按钮显示
  //「发布到 npm」；结果待核对（超时后查询未确认）时禁用发布并就近说明——确认前不重复提交。
  // REQ-20261201-010：版本已置为已发布而 npm 一步失败 / 待核对时，主按钮同样显示「已发布」且不可再点
  //（SPEC-05-1）——续跑入口在结果区单独给出；released 即「已发布」的汇总口径（成功运行或 released 步骤成功）。
  // REQ-20261201-009：确认后启动请求在途（mainTestPending）与全量测试进行中的运行同样按「发布中…」禁用。
  function publishControls(v,rel) {const runs=rel?.runs||[],flowBusy=!!state.releaseFlow,running=flowBusy||!!rel?.mainTestPending||runs.some(r=>['running','prechecking'].includes(r.status)),succeeded=runs.some(r=>r.status==='succeeded'),released=succeeded||npmResumable(v),pending=!running&&!succeeded&&runs.some(r=>r.npmPending),reason=v.status!=='merged'?'请先完成合并入 main':running?'发布中…':released?'已发布':pending?'结果待核对，请先查询仓库':'';return {flowBusy,running,succeeded,released,pending,reason,label:running?'发布中…':released?'已发布':rel?.npm?.configured?'发布到 npm':'发布'};}
  function betaPresentation(beta) {return {done:beta.status==='done',failed:beta.status==='failed',pushing:beta.status==='pushing',processing:beta.status==='processing',fixDisabled:beta.status==='pushing'||beta.status==='processing',testing:beta.status==='testing'};}
  function documentStageControls(flow){const defTotal=flow.defaultFiles.length,restTotal=flow.restFiles.length;return {defTotal,restTotal,defDone:defTotal>0&&flow.defaultReviewedCount===defTotal,restDone:restTotal===0||flow.restReviewedCount===restTotal};}
  function reviewTabModel(review,key){const files=review.files.filter(f=>f.key===key);return {files,reviewed:files.filter(f=>review.stateOf(f.file)==='reviewed').length};}
  function isNameEmpty(value){return !String(value??'').trim();}
  function selectableItem(item){return item.status==='in-progress'&&!!item.agentCompletedAt;} // REQ-20261210-003：候选均为「待测试中已合入」，行级兜底按待测试状态判可选
  function branchHasUpstream(branch,branches){return (branches.remote||[]).some(r=>r===`origin/${branch}`||r.endsWith(`/${branch}`));}
  function proofreadFiles(flow){return flow.defaultFiles.filter(f=>!f.single);}
  function languageFiles(flow,lang,index){const files=index===0?flow.defaultFiles:flow.restFiles.filter(f=>f.lang===lang);return {files,reviewed:files.filter(f=>f.state==='reviewed').length};}
  function currentPanelKey(){return state.createPanel?'createPanel':'addPanel';}
  function retryCandidatePanel(){return state.createPanel?openCreatePanel():openAddPanel();}
  function newSessionTarget(agent){if(!state.project){toast('未选择项目：请先在顶栏选择项目后再新建会话',true);return null;}if(state.workspaceApps[agent]===false){toast(agent==='codex'?'未检测到 ChatGPT.app：可能未安装或装在非默认路径，可直接打开 ChatGPT 手动新建会话并粘贴提示词':'未检测到 ZCode.app：可能未安装或装在非默认路径，可直接打开 Zcode 手动新建会话并粘贴提示词',true);return null;}return agent==='codex'?`codex://threads/new?path=${encodeURIComponent(state.project)}`:`zcode://workspace/open?path=${encodeURIComponent(state.project)}`;}

  let sessionBusy = false;
  async function copyPromptAndOpenSession(agent, url) {
    if (sessionBusy) return;
    sessionBusy = true;
    try {
      const label = agent === 'codex' ? 'Codex 新会话' : 'Zcode 工作区';
      const v = state.answer ? findVersion(state.answer.verId) : null;
      const prompt = v ? buildPrompt(v) : '';
      if (!prompt) {
        requestSessionOpen(url);
        toast(`当前弹窗暂无版本提示词；已请求打开 ${label}（${state.project}）`);
        return;
      }
      const copied = await copyText(prompt); // 失败时由下方 toast 给手动复制补救指引
      requestSessionOpen(url);
      if (copied) {
        toast(`✓ 已复制提示词并请求打开 ${label}（${state.project}）：请在新建会话中粘贴发送；回答仍粘贴回本弹窗`);
      } else {
        toast(`复制失败：已请求打开 ${label}（${state.project}），请点弹窗内「复制提示词」手动复制后再粘贴；回答仍粘贴回本弹窗`, true);
      }
    } finally {
      sessionBusy = false;
    }
  }

  function mergeScopeModel(p, lazyAnalysis, v) {
    const gate = (p.steps || []).find((s) => s.key === 'merge');
    // BUG-20261207-004：分析改由合并步懒加载（ensureMergeAnalysis）——undefined 时尚未拉取，
    // 按空分析呈现（面板由加载态承接）；拉取后优先用懒加载结果
    const an = lazyAnalysis !== undefined ? (lazyAnalysis || { perItem: [], shared: [], notes: [] }) : (p.mergeAnalysis || { perItem: [], shared: [], notes: [] });
    const onDev = p.currentBranch === 'dev';
    // 未选祖先明细：有未选祖先的所选条目（去重提交；owner = 该祖先隶属的所选条目，明细标注用）
    // REQ-20260926-002：只读参考——不将未选祖先认定为必须加入的功能依赖，无一键纳入入口。
    const allInter = [];
    for (const x of an.perItem || []) {
      for (const i of x.intermediates || []) {
        const h = String(i.hash || '').toLowerCase();
        if (h) allInter.push({ ...i, hash: h, owner: x.itemId });
      }
    }
    // 源码祖先 = 未选祖先中非发布文档提交（docOnly=false）；发布文档提交优先读服务端
    // docAncestors（按 hash 去重附归属），旧响应缺该字段时按 perItem 的 docOnly 行兜底。
    const srcRows = allInter.filter((i) => !i.docOnly);
    const docRows = (Array.isArray(an.docAncestors) && an.docAncestors.length
      ? an.docAncestors.map((d) => ({ hash: String(d.hash || '').toLowerCase(), subject: d.subject, owner: (d.itemIds || [])[0] || '' }))
      : allInter.filter((i) => i.docOnly)).filter((i) => i.hash);
    const depCommits = new Map();
    for (const i of srcRows) {
      if (!depCommits.has(i.hash)) depCommits.set(i.hash, i);
    }
    const docCommits = new Map();
    for (const i of docRows) {
      if (!docCommits.has(i.hash)) docCommits.set(i.hash, i);
    }
    const depN = depCommits.size; // X：源码祖先数（不含发布文档提交）
    const docN = docCommits.size; // M：发布文档提交数（单独计数，不混入 X）
    const affectedN = new Set(srcRows.map((i) => i.owner)).size; // Y：受源码祖先影响的所选条目数
    // 明细折叠：每条 短 hash + 提交主题 + 归属所选条目；上限 50 防超长（超出注明，两段分别生效）

    // REQ-20261208-003：依赖纳入明细（读 merge.depsIncluded 账本，只读展示）——短 hash、
    // 主题、归属（deleted-item 附 ticket / no-ticket / BUG-20261209-006 released-item 附
    // ticket 与 releasedIn 原版本编号）、dependedBy 短 hash 及其条目号
    //（dependedBy 在版本 items 的提交集合反查；账本无 dependedBy 的残缺行不展示）
    const vItems = Array.isArray(v?.items) ? v.items : [];
    const autoRows = (Array.isArray(v?.merge?.depsIncluded) ? v.merge.depsIncluded : [])
      .map((d) => {
        const hash = String(d.hash || '').toLowerCase();
        const dependedBy = String(d.dependedBy || '').toLowerCase();
        const owner = dependedBy
          ? vItems.find((it) => (Array.isArray(it?.commits) && it.commits.length ? it.commits : (it?.commit ? [it.commit] : []))
            .map((h) => String(h || '').toLowerCase()).includes(dependedBy))
          : null;
        return {
          hash,
          subject: String(d.subject || ''),
          origin: String(d.origin || ''),
          ticket: d.ticket ? String(d.ticket) : '',
          releasedIn: d.releasedIn ? String(d.releasedIn) : '',
          dependedBy,
          owner: owner?.itemId || '',
        };
      })
      .filter((d) => d.hash && d.dependedBy);

    const depRows = [...depCommits.values()];
    return {gate,an,onDev,depN,docN,affectedN,depRows,docRows,docCommits,autoRows};
  }

  return { mergeScopeModel, copyPromptAndOpenSession, translationControls, commitControls, publishControls, npmResumable, betaPresentation, documentStageControls, reviewTabModel, isNameEmpty, selectableItem, branchHasUpstream, proofreadFiles, languageFiles, currentPanelKey, retryCandidatePanel, newSessionTarget, versionControls, reviewModel, selectLogRow, beginInlineEdit, submitInlineEdit, cancelInlineEdit, closeConfirmation, closeAnswer, closeBetaConfirmation, selectDocLanguage, selectProofreadFile, setEditMode, selectLicense, retryLicenses, cancelEditPending, cleanInvalidConfirmations, dismissOverlay, openLicensePicker, closeLicensePicker, openAddDoc, closeAddDoc, openReview, closeReview, switchReviewTab, openReleaseTab, openPushConfirm, openSecondaryEdit, requestEditSwitch, requestEditRefresh, requestEditClose, doEditSwitch, doEditRefresh, closeEditDialog, paginateItems, itemsPageView, submitItemsSearch, clearItemsSearch, gotoItemsPage, setItemsQueryInput, updateCreateDraft, updateLogQueryInput, updateSecondaryEditContent, updatePublishDraft, updateAnswerText, reconcileLifecycle, snapshot, restoreView, applyPendingRestore, setTab, expandVersions,
    openPublishConfirm,
    closePublishFlow,
    setQuery,
    searchHits,
    updatePlanDraft,
    updateAnswerDraft,
    openPlanEdit,
    selectVersion,
    resetItemsList,
    enter,
    selectBranch,
    setLogSearchMode,
    submitLogSearch,
    clearLogSearch,
    gotoLogPage,
    retryLogPage,
    setLogPageSize,
    openAnswerModal,
    parseAnswerPreview,
    setStep,
    doPublishCheck,
    submitPlanEdit,
    doPush,
    refreshWorkspaceApps: i_refreshWorkspaceApps,
    api,
    scopeCandidates,
    occupiedItemIds,
    selectableCandidates,
    commitsOf,
    autoAssociationOf,
    broadHitsOf,
    filterVersionItems,
    buildPrompt,
    parseAnswer,
    refresh,
    loadBranches,
    loadLog,
    suggestNextVersion,
    openCreatePanel,
    pickItem,
    pickAll,
    toggleFlagPick,
    createRemoveFlagItem,
    toggleBroadHits,
    submitCreate,
    findVersion,
    selVersion,
    saveInfo,
    validateVersionInfo,
    planEditOf,
    cancelPlanEdit,
    itemAction,
    openAddPanel,
    submitAdd,
    applyParsed,
    mergeBlockReason,
    openMergeConfirm,
    doMerge,
    doDocsMerge,
    openDeleteConfirm,
    doDelete,
    retryPublish,
    defaultRel,
    relOf,
    ensureReleaseData,
    stopReleasePoll,
    ensureReleasePoll,
    releasePoll,
    stopMainTestTick,
    ensureMainTestTick,
    mainTestTarget,
    doPublishConfirm,
    doNpmQuery,
    doNpmWebAuth,
    doNpmOtpSubmit,
    doNpmWebAuthCancel,
    otpTargetRun,
    doNpmLogin,
    doNpmLoginCancel,
    closeNpmLoginPane,
    stopLoginPoll,
    authTargetRun,
    refreshReleasePane,
    defaultPf,
    ensurePublishPlan,
    syncDocsPlanSilently,
    refreshDocsPane,
    applyDocLangs,
    startSummary,
    licenseGuardNeeded,
    loadDocLicenses,
    confirmLicensePick,
    skipLicensePick,
    doStartSummary,
    startTranslation,
    startProofread,
    skillsControls,
    skillsMergeGate,
    startSkillsCheck,
    decideSkillsSuggestion,
    acceptAllSkills,
    apiDocsControls,
    startApiDocsCheck,
    decideApiIssue,
    acceptAllApiIssues,
    generateApiDraftPrompt,
    finalizeApiDocs,
    submitAddDoc,
    removeCustomDocFile,
    loadReviewPair,
    approveReviewFile,
    commitDocs,
    stopSummaryTimer,
    startSummaryTimer,
    summaryPoll,
    betaStageIndexOf,
    previewNextBuild,
    doBetaPush,
    doBetaWnSync,
    doBetaComplete,
    submitBetaComplete,
    doBetaRebuild,
    submitBetaRebuild,
    doBetaFixCap,
    submitBetaFixCap,
    doStorefrontRun,
    stopBetaPoll,
    betaPollActive,
    ensureBetaPoll,
    betaPollTick,
    doSync,
    filteredVersions,
    stageOf,
    pickedCommitCount,
    docFilesOf,
    customDocKeyOfFile,
    validateCustomDocName,
    validateLangSetInput,
    normalizeFlowEval,
    splitProofreadIssues,
    parseIssueLineNo,
    parseChkSuggestion,
    classifyChkIssue,
    applyChkSuggestion,
    chkPendingCount,
    seedChkDecisions,
    alreadyAppliedChk,
    editUnsaved,
    loadEditFile,
    resolveEditPending,
    saveEditFile,
    persistChkDecision,
    acceptChkSuggestion,
    rejectChkSuggestion,
    blockPublished,
    post,
    errOf,
    pfOf,
    releasedOf,
    docsMergedOf,
    publishedOf
  };
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_buildActions = { createBuildState: f_createBuildState, BUILD_RULES: f_BUILD_RULES, createBuildActions: f_createBuildActions };
