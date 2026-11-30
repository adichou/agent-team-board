const f_SEARCH_DEBOUNCE_MS = 250;
const f_REFINE_PARALLEL_LIMIT = 3;
const CONFIRM_TASK_STAGES = {
  continue: [['verify', '核验'], ['supplement', '补交'], ['test', '测试'], ['restore', '恢复队列']],
  verify: [['verify', '核验'], ['test', '测试']],
};
const CONFIRM_TASK_STAGE_TEXT = { verify: '正在核验', supplement: '正在补交', test: '测试运行中', restore: '正在恢复队列' };


const f_REQ_DONE_LIST_LIMIT = 100;
const OSS_LICENSE_WHITELIST = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', '0BSD', 'Unlicense'];
const OSS_LICENSE_BANNED_RE = /\b(?:AGPL|LGPL|GPL|SSPL)\b/i;
function f_createState() {
  return {
      board: null,
      boardJson: '',
      drawer: { id: null, item: null, doc: null, navIds: null, deps: null, depsFetched: false, depFilter: '', itemModel: null, tab: 'info', docCache: {} },
      batch: { open: false, mode: 'refine', pane: 'overview' },
      // pane：批量开发运行面板二级页签记忆（REQ-20260909-008，概况/队列/提示词/记录）；
      // REQ-20260909-011：devAgent / refine.mode Agent 选择草稿已随启动区去 Agent 化移除
      batchData: null, // /api/batch/current 最近一次响应
      batchSig: '', // 变更签名：轮询无变化不重渲染（避免打断面板内点击/输入）
      // BUG-20260916-002：blocked 终态记录「重新执行」生成的续接提示词（记录分区常驻面板，
      // 复制失败可手动复制 / 重试复制；不进轮询签名，生成后保留至页面重载）
      batchContinue: null,
      codex: {
          settings: null, status: null, statusSig: '',
          preflight: null, modelProbe: null, probing: false,
          // BUG-20261101-001：以新配置重试在途标记——busy 门控不能只靠 btn.disabled（程序化
          // dispatchEvent 对 disabled 按钮仍执行监听器，轮询重渲染也会重建按钮丢 busy 态）
          retrying: false,
          runs: [], runsTotal: 0,
          detail: null, // { runId, run, logName, logData, logOffset, logEof, testReport }
          // REQ-20260906-024：模型目录（只读能力）、继承解析展示、待处理记录
          models: undefined, // undefined=未加载；null=加载失败；{ok, models, reason}
          inherit: null, // /api/dispatch/codex/model-inherit 结果
          // BUG-20260920-001：设置页派发设置读取失败原因（旧布局项目必然失败）——
          // 只局部显示 + 重试，不再整页替换设置视图
          settingsError: null,
      },
      codexPending: { count: 0, items: [], byItem: new Set() }, // 顶栏徽标 + 行标记（每轮询刷新）
      // REQ-20260911-009 设置页「Git 工作流」分区：分支状态加载/执行反馈
      git: { loading: false, data: null, error: null, busy: false, sig: '' },
      // REQ-20260916-007 数据布局（旧 docs/agent-team-board/ → agent-team-board/{data,runtime} 迁移入口）
      layout: { loading: false, data: null, error: null, busy: false },
      project: null, // 当前展示项目的根绝对路径
      // REQ-20260910-002：深链宿主探测；BUG-20260910-005 补 probing/failed 状态机
      // （undefined=未知；loaded=探测完成；probing=探测进行中；failed=探测通道失败——不等于未安装）
      workspaceApps: { zcode: undefined, codex: undefined, loaded: false, probing: false, failed: false },
      projects: [], // 已知项目（注册表）
      // BUG-20260921-011：项目注册表加载状态（loading=请求中；ok=已加载非空；empty=确认无项目；
      // error=健康检查失败——与空态严格区分，互不冒充），驱动顶栏项目选择器四态占位渲染
      projectsState: 'loading',
      view: 'status', // status | oncall | runs | files | settings（REQ-20260907-004 五模块）
      reqFilter: 'submitted', // 需求状态筛选档（BUG-20260907-016：五档无「全部」，默认第一档「待接受」）
      reqSort: null, // REQ-20260908-002：列表排序键（boot 等桥就绪后经 action 恢复 localStorage 记忆）
      listSig: '', // 列表内容签名（增量渲染，替代原看板列签名）
      search: { q: '', seq: 0, res: null, resQ: '', timer: null, loading: false, error: null }, // 模块搜索（REQ-20260906-015 起；REQ-20260907-004 移至第三行随模块解释；REQ-20260910-009 增 resQ 结果对应词与 error 持久失败态）
      banner: { initialized: false, layers: [], entriesByPath: {}, activeFile: null, refreshing: false }, // 文件横幅层栈（REQ-20260906-007）
      knownIds: null, // 当前项目已见条目 id 基线；null = 待首轮播种（REQ-20260908-017 起仅登记，不再驱动自动导航）
      laneQuick: { pending: false }, // REQ-20260917-001：需求页快捷入口创建请求进行中（连点防重复，回执后复位）
      acceptance: { selected: new Set(), pending: false, message: '', failures: [] },
      impl: {
          //          「进入批量开发」入口与勾选范围推送链路已移除，批量开发入口唯一收敛任务模块）
          selected: new Set(), // 勾选集合（资格 = planned 且未认领，随轮询剪枝）
          pending: false, // 批量移出计划进行中（REQ-20260908-010）
          message: '', // 批量移出计划结果反馈（成功/失败清单，对齐批量接受）
          failures: [],
      },
      plan: {
          selected: new Set(), // 勾选集合（资格 = accepted，随轮询剪枝）
          pending: false, // 批量移入计划进行中
          message: '', // 批量移入计划结果反馈（成功/失败清单，对齐批量接受）
          failures: [],
      },
      reject: {
          // 与批量移入计划共用 plan.selected 勾选集合；pending/message/failures 独立（同档两个操作先后执行互不覆盖状态）
          pending: false,
          message: '',
          failures: [],
      },
      refine: {
          pane: 'overview', // 运行面板二级页签记忆（REQ-20260909-008；与 state.batch.pane 相互独立）
          data: null, // /api/refine/current + candidates 快照
          sig: '', // 渲染签名（轮询剪枝）
      },
      summary: {
          data: null, // /api/build/docs-summary/current 快照 { run, docsFlow }
          sig: '', // 渲染签名（轮询剪枝）
      },
      translate: {
          data: null, // /api/build/docs-translate/current 快照 { run, docsFlow }
          sig: '', // 渲染签名（轮询剪枝）
      },
      commitStatus: {
          // REQ-20260911-010：取数换源为 REQ-20260911-009 索引（自动提交账本 + git 历史）；
          // 批量 Commit 面板及其面板数据链路已随回退移除
          map: {}, // itemId → { commits: [完整 hash] }；经核验/自动提交的成功提交
          sig: '', // 变更签名（轮询剪枝：状态无变化不重绘列表/详情）
          loading: false,
          error: null, // 查询失败原因（保留上次数据，不伪装成未提交）
      },
      holds: {
          data: null, // { count, items: [...] }；null = 尚未加载
          sig: '', // 渲染签名（轮询剪枝，避免打断展开/点击）
          error: null, // 加载失败原因（错误条 + 重试入口）
          expanded: new Set(), // 卡片「查看进展记录」展开集合（跨轮询保持）
          answeredOpen: new Map(), // REQ-20260919-002 卡片「已答 n 项」折叠态（itemId → true；纳入签名剪枝）
          events: new Map(), // itemId → 事件时间线缓存（展开时拉取）
      },
      confirms: {
          data: null, // { count, items: [...] }（含历史账本恢复视图）；null = 尚未加载
          sig: '', // 渲染签名（轮询剪枝）
          error: null, // 加载失败原因（错误条 + 重试）
          busyId: null, // 操作中的条目（按钮禁用防重复：核验中/确认中）
          detail: new Map(), // itemId → 详情缓存（卡片展开文件表 / 面板打开时刷新）
          // BUG-20260920-003：分析确认续跑提示词卡状态（itemId → { status, prompt, error }，
          // status = fetching | copied | copy-failed | fetch-failed | empty）。仅确认动作写入；
          // 不进轮询签名，保留至页面重载（重开已确认面板只显式复制，不自动覆盖剪贴板）
          resume: new Map(),
      },
      global: {
          //          BUG-20260910-004 起为顶栏入口 + 右侧面板呈现（不再是主视图）
          open: false, // 面板开合（打开才随轮询拉取；重复打开幂等）
          data: null, // /api/batch/global 最近一次响应（projects 行）；null=尚未加载成功
          sig: '', // 渲染签名（轮询 + 筛选 / 搜索变化才重渲染）
          loading: false, // 首载骨架
          error: null, // 聚合接口失败原因（保留上次数据 + 顶部提示「刷新失败，正在重试」）
          statusFilter: 'all', // 状态筛选（GLOBAL_STATUS_FILTERS 键）
          kindFilter: 'all', // 类型筛选（GLOBAL_KIND_FILTERS 键）
          q: '', // 面板内独立搜索词（BUG-20260910-004：不写第三行 state.search，不污染原页面搜索条件）
          qTimer: null, // 面板搜索防抖定时器
      },
      // REQ-20260908-020 批量任务设置；REQ-20260909-001 界面仅剩隐藏开关（模型/档位底层存储保留），
      // loading/error 供设置视图渲染「正在加载任务设置 / 加载失败重试」
      tasks: { settings: null, sig: '', loading: false, error: null },
  };
}

function f_createPanelStates() {
  return {
    projPanel: { busy: false, mode: 'init', preview: null, pendingRemove: null, scan: null, batchCandidates: null, opener: null },
    editSide: { open: false, busy: false, id: null, project: null, heading: null, opener: null, origTitle: '', origDesc: '', seq: 0 },
    holdSide: { open: false, busy: false, id: null, project: null, opener: null, seq: 0 },
    confirmSide: { open: false, busy: false, id: null, seq: 0, detail: null, attr: new Map(), needsReverify: false }
  };
}

// 应用级 action：跨域业务编排与派生规则；View 仅注入输入和展示回调。
// View 只提供输入、确认和展示能力；业务分支与请求收敛由 action 管理。
function f_createAppActions(components) {
  const {
    state,
    projPanel,
    editSide,
    holdSide,
    confirmSide,
    projectComponents,
    taskComponents,
    holdComponents,
    confirmComponents,
    syncAcceptance,
    syncPlan,
    syncImpl,
    toast,
    renderHolds,
    confirmDoneGuard,
    postTransition: i_postTransition,
    renderBatchDrawer,
    appendRunLog,
    renderProjScanBar,
    renderProjPanelList,
    projNotice,
    closeProjPanel,
    switchProject: i_switchProject,
    shortProject,
    refreshHealth,
    poll,
    renderProjectSel,
    updateSearchPlaceholder,
    syncProjectUrl,
    initFileBoard,
    renderSettingsView,
    scopeIdsFor: i_scopeIdsFor,
    renderBoard,
    refreshDrawer,
    renderDrawer,
    closeDocCtxMenu,
    renderDrawerEmpty,
    loadEditContent,
    descHeadingOf: i_descHeadingOf,
    setEditBusy,
    restoreEditFocus,
    loadHoldQuestions,
    renderConfirmForm,
    setConfirmPanelView,
    showProjTarget,
    focusProjPath,
    showConfirmReadError,
    showItemPolicy,
    showPolicyError,
    showModelError,
    showDrawerLoading,
    hideDrawer,
    showEditPanel,
    hideEditPanel,
    showHoldPanel,
    hideHoldPanel,
    showConfirmPanel,
    hideConfirmPanel,
    VIEWS,
    HIDDEN_VIEWS,
    HIDDEN_VIEW_LABEL,
    paintView,
    TASK_PANES,
    showProjBatchConfirm,
    hideProjBatchConfirm,
    showProjRemoveConfirm,
    hideProjRemoveConfirm,
    projSetBusy,
    uiConfirm,
    showDispatchBadge,
    paintRunLog,
    paintProbeBusy,
    bindSearchOnce,
    boardInteractionActions,
    applyViewSnapshot,
    loadDispatchSettings,
    runSearch,
    clearSearch,
    syncSearchClearBtn,
    refreshGlobal,
    renderGlobalView,
    showGlobalPanel,
    hideGlobalPanel,
    copyDispatchText,
    copyPromptAndOpenSession,
    copyPlain,
    uiCopyBox,
    showProjPanel,
    rememberNavigation,
    loadDoc,
    loadHomepageSettings,
    loadReleaseTargetSettings,
    refreshCommitStatus,
    clearProjectPreviewView,
    newFormActions,
    hideProjectManagementPanel,
    restoreProjectManagementFocus
  } = components;
  const searchDebounceMs = components.SEARCH_DEBOUNCE_MS ?? f_SEARCH_DEBOUNCE_MS;
  // 只补齐缺失字段；重复装配不得覆盖在途状态与用户草稿。
  const panelDefaults = f_createPanelStates();
  for (const [name, container] of Object.entries({ projPanel, editSide, holdSide, confirmSide })) {
    if (!container) continue;
    for (const [key, value] of Object.entries(panelDefaults[name])) if (!Object.hasOwn(container, key)) container[key] = value;
  }
  function newProjTargetConfirmed() {
    return state.projectsState === 'ok' && !!state.project;
  }
  function projScanState(p) {
    const scan = projPanel.scan;
    if (!scan || scan.phase === 'idle')
      return { cls: 'checking', text: '待检测' };
    if (scan.phase === 'scanning')
      return { cls: 'checking', text: '检测中' };
    if (scan.phase === 'error')
      return { cls: 'error', text: '检测失败' };
    const row = scan.rows?.get(p);
    if (!row)
      return { cls: 'checking', text: '待检测' };
    if (row.state === 'exists')
      return { cls: 'exists', text: '存在' };
    if (row.state === 'missing')
      return { cls: 'missing', text: '不存在' };
    return { cls: 'error', text: `检测失败${row.reason ? `：${row.reason}` : ''}` };
  }
  function batchMissingPaths() {
    const scan = projPanel.scan;
    if (!scan || scan.phase !== 'done' || !scan.rows)
      return [];
    return [...scan.rows.values()].filter((r) => r.state === 'missing').map((r) => r.path);
  }
  function anyBatchPending() {
    return state.acceptance.pending || state.plan.pending || state.impl.pending || state.reject.pending;
  }
  function operableInCurrentLane() {
    return [...window.ATBActions.items.submittedItems({ state }), ...window.ATBActions.items.planCandidates({ state }), ...window.ATBActions.items.implCandidates({ state })].filter((it) => window.ATBActions.board.laneOf(it) === state.reqFilter);
  }
  function selectOperable() {
    if (anyBatchPending())
      return;
    const key = window.ATBActions.items.LANE_SELECTION[state.reqFilter];
    if (!key)
      return;
    state[key].selected = new Set(operableInCurrentLane().map((it) => it.id));
    syncAcceptance();
    syncPlan(false);
    syncImpl(false);
  }
  function deselectOperable() {
    if (anyBatchPending())
      return;
    const key = window.ATBActions.items.LANE_SELECTION[state.reqFilter];
    if (!key)
      return;
    state[key].selected = new Set();
    syncAcceptance();
    syncPlan(false);
    syncImpl(false);
  }
  function visibleItems() {
    const sorted = window.ATBActions.items.searchVisibleItems({ state }, window.ATBActions.board.filterBoardItems({ state }, state.board?.items || []));
    if (state.reqFilter === 'done' && !state.search.q && sorted.length > f_REQ_DONE_LIST_LIMIT) {
      return sorted.slice(0, f_REQ_DONE_LIST_LIMIT);
    }
    return sorted;
  }
  async function i_fetchDirEntries(dirPath) {
    const j = await window.ATBActions.project.fetchDirEntries({ state }, dirPath);
    return j.entries; // [{ name, dir, size, mtime }]，目录在前、文件在后（服务端排序）
  }
  async function toggleHoldTimeline(id) {
    if (state.holds.expanded.has(id)) {
      state.holds.expanded.delete(id);
      renderHolds();
      return;
    }
    try {
      // 展开读取委托 action（事件写入 events 映射 + 展开集合，渲染回调驱动）
      await window.ATBActions.holds.loadHoldTimeline(holdComponents(), id);
    }
    catch (e) {
      toast(`进展记录读取失败：${e.message}`, true);
      return;
    }
    renderHolds();
  }
  function toggleHoldAnswered(id) {
    if (state.holds.answeredOpen.get(id))
      state.holds.answeredOpen.delete(id);
    else
      state.holds.answeredOpen.set(id, true);
    renderHolds();
  }
  async function holdCardConfirmDone(id) {
    const guard = await confirmDoneGuard(id);
    if (!guard.proceed)
      return;
    try {
      await i_postTransition(id, 'done', { force: guard.force });
      toast(`✓ ${id} 已确认完成`);
      await refreshAfterTransition();
    }
    catch (e) {
      toast(e.message, true);
    }
  }
  async function refreshBatch() {
    if (!state.batch.open)
      return;
    try {
      if (state.batch.mode === 'codex') {
        await refreshCodex();
        return;
      }
      if (state.batch.mode === 'refine') {
        await refreshRefine();
        return;
      }
      // REQ-20261030-001 定时任务面板：数据由轮询的 refreshCronTasks 刷新（board.mjs），
      // 不走批量数据链——不可像旧入口归一那样把模式强写回 develop（会顶掉 cron 页签）
      if (state.batch.mode === 'cron') {
        return;
      }
      // 批量开发（develop；旧 'zcode' 入口已归一；REQ-20260911-010：'commit' 面板已回退）
      state.batch.mode = 'develop';
      // 委托 action：当前轮收敛（签名变化才重绘）；确认区随轮询刷新（独立于批次签名）
      await window.ATBActions.tasks.refreshBatchData(taskComponents());
      await refreshConfirms(); // REQ-20260914-001
    }
    catch (e) {
      toast(e.message, true);
    }
  }
  async function ensureTaskSettings(force = false) {
    if (!force && state.tasks.settings)
      return;
    // 加载态/错误/设置收敛全部入状态容器（action）
    await window.ATBActions.settings.refreshTaskSettingsData({ state });
  }
  async function refreshRefine() {
    try {
      // 当前轮 + 候选拼装收敛（签名变化才重绘）；确认区随轮询刷新（独立签名）
      await window.ATBActions.tasks.refreshRefineData(taskComponents());
      await refreshConfirms();
    }
    catch (e) {
      toast(e.message, true);
    }
  }
  async function refreshSummary() {
    try {
      // 收敛 + 签名变化才重绘（仅总结子面板）
      await window.ATBActions.tasks.refreshDocsSummaryData(taskComponents());
    }
    catch (e) {
      toast(e.message, true);
    }
  }
  async function refreshTranslate() {
    try {
      // 收敛 + 签名变化才重绘（仅翻译子面板）
      await window.ATBActions.tasks.refreshDocsTranslateData(taskComponents());
    }
    catch (e) {
      toast(e.message, true);
    }
  }
  async function refreshCodex() {
    const c = state.codex;
    try {
      // 收敛委托 action（refreshDispatchData）：status/runs 并行拉取、settings/models/inherit
      // 惰性加载、签名剪枝与渲染回调由 action 驱动
      await window.ATBActions.dispatch.refreshDispatchData(taskComponents());
      await refreshCodexPending();
      // 详情打开时增量拉日志（不整板重渲染，避免滚动位置被打断）
      if (c.detail && (c.detail.logName === 'events' || c.detail.logName === 'stderr')) {
        await appendRunLog(c.detail.runId, c.detail.logName);
      }
    }
    catch (error) {
      console.debug('codex 面板刷新失败：保留现有内容，不阻断界面', error); // 后台刷新失败属预期（服务短暂不可用），下轮操作再试
    }
  }
  async function openRunDetail(runId) {
    try {
      const run = await window.ATBActions.dispatch.fetchDispatchRun({ state }, runId);
      state.codex.detail = { runId, run, logName: 'summary', logData: '', logOffset: 0, logEof: false, testReport: null };
      renderBatchDrawer();
      await switchRunLog('summary');
    }
    catch (e) {
      toast(e.message, true);
    }
  }
  async function switchRunLog(name) {
    const d = state.codex.detail;
    if (!d)
      return;
    d.logName = name;
    d.logData = '';
    d.logOffset = 0;
    d.logEof = false;
    if (name === 'report') {
      try {
        const r = await window.ATBActions.items.loadItemDoc({ state }, d.run.itemId, 'test-report.md');
        d.testReport = r.content;
      }
      catch {
        d.testReport = null;
      }
    }
    else if (name === 'summary') {
      d.testReport = d.testReport ?? null;
    }
    else {
      await appendRunLog(d.runId, name);
    }
    renderBatchDrawer();
  }
  async function submitProjInit(raw) {
    if (projPanel.preview && projPanel.preview.input === raw)
      return runProjInit(raw); // 第二步：确认执行
    setProjBusy(true, '解析中…');
    const r = await window.ATBActions.project.previewInit(projectComponents(), raw);
    showProjTarget('');
    if (!r.ok) {
      setProjBusy(false);
      projNotice(`解析失败：${r.error}`, true);
      return;
    }
    if (r.initialized) {
      showProjTarget(`${r.root} 已有看板数据（${r.dataDir}），不会覆盖；如需加入列表请切换到「导入项目」。`);
      projPanel.preview = null;
      setProjBusy(false);
      projNotice('该目录已初始化：请改用「导入项目」。', true);
      return;
    }
    const direct = `${r.root.replace(/\/+$/, '')}/agent-team-board`;
    showProjTarget(`将写入：${r.wouldWrite}`
      + (r.wouldWrite !== direct ? `（目录位于 git 仓库内，数据写入仓库根；输入：${raw}）` : ''));
    projPanel.preview = { input: raw, root: r.root, wouldWrite: r.wouldWrite };
    setProjBusy(false);
    projNotice('请确认实际写入位置后，再次点击「确认初始化」。');
  }
  async function runProjInit(raw) {
    setProjBusy(true, '初始化中…');
    const r = await window.ATBActions.project.initProject(projectComponents(), raw);
    setProjBusy(false);
    if (!r.ok) {
      projNotice(`初始化失败：${r.error}`, true);
      return;
    }
    closeProjPanel();
    // BUG-20261014-002：git 环境性失败已由服务端降级放行——就绪态如实警示（复核通道失败
    // gitReady=null 不阻断成功呈现），看板照常切换可用
    const review = await window.ATBActions.project.gitWorkflowReview(projectComponents());
    toast(review.gitReady === false
      ? `⚠ Git 工作流未就绪：${review.gitDetail}`
      : `✓ 已初始化并切换到 ${shortProject(r.root)}（${r.dataDir}）`);
  }
  async function submitProjImport(raw) {
    setProjBusy(true, '导入中…');
    // 导入委托 action：requireInitialized 语义（未初始化目录由服务端拒绝并提示改用初始化）、
    // 注册表收敛与落位切换均在 action 内完成；existed 由 action 按导入前列表判定。
    const r = await window.ATBActions.project.importProject(projectComponents(), raw);
    setProjBusy(false);
    if (!r.ok) {
      projNotice(`导入失败：${r.error}`, true);
      return;
    }
    closeProjPanel();
    toast(r.existed
      ? `已在列表中，已切换到 ${shortProject(r.root)}`
      : `✓ 已导入并切换到 ${shortProject(r.root)}（条目与状态保持原样）`);
  }
  async function submitProjForm(input) {
    if (projPanel.busy)
      return;
    const raw = String(input || '').trim();
    // 空路径 / 相对路径提交前就地提示（输入保留），存在性与权限由服务端校验结果反馈
    if (!raw) {
      projNotice('请输入项目根目录的绝对路径', true);
      focusProjPath();
      return;
    }
    // BUG-20261014-001：宽松三形态前置门（POSIX/盘符/UNC），确定性判定在服务端——
    // 原 POSIX 前缀硬判定在 Windows 上误拦盘符路径，请求根本发不出去
    if (!window.ATBActions.project.isLikelyAbsolutePath(raw)) {
      projNotice('路径必须是绝对路径', true);
      return;
    }
    if (projPanel.mode === 'import')
      return submitProjImport(raw);
    return submitProjInit(raw);
  }
  async function confirmRemoveProject() {
    const p = projPanel.pendingRemove;
    if (!p || projPanel.busy)
      return;
    setProjBusy(true, '移出中…');
    // 移出委托 action：注册表收敛、选择器重绘与当前项目被移出后的切换/清空落位均在 action 内完成
    // （仅从列表移出，目录与文档保留，之后可重新导入）。
    const r = await window.ATBActions.project.removeProjectFromList(projectComponents(), p);
    setProjBusy(false);
    if (!r.ok) {
      projNotice(`移出失败：${r.error}`, true);
      return;
    }
    hideRemoveConfirm();
    renderProjPanelList();
    projNotice(`已移出 ${shortProject(p)}（目录与文档保留，可重新导入）`);
    toast(`已移出 ${shortProject(p)}：仅从列表移出，目录与文档保留`);
  }
  async function confirmBatchRemove() {
    const list = projPanel.batchCandidates;
    if (!list || !list.length || projPanel.busy)
      return; // 防重复提交
    setProjBusy(true, '移出中…');
    // 批量移出委托 action：注册表收敛、选择器重绘与当前项目被移出后的切换/清空落位均在
    // action 内完成（服务端确认时逐项重新核实候选）；本函数只承接结果呈现与移出后复扫。
    const { removed = [], skipped = [], failed = [], ...result } = await window.ATBActions.project.removeMissingDirectories(projectComponents(), list);
    setProjBusy(false);
    if (!result.ok) {
      projNotice(`批量移出失败：${result.error}`, true);
    }
    else {
      hideBatchRemoveConfirm();
      const lines = [`成功 ${removed.length} 项，跳过 ${skipped.length} 项，失败 ${failed.length} 项。`];
      for (const s of skipped)
        lines.push(`跳过 ${s.path}（${s.reason}）`);
      for (const f of failed)
        lines.push(`失败 ${f.path}（${f.reason}）`);
      if (failed.length)
        lines.push('失败的项目已保留在列表中，可重新检测后重试。');
      projNotice(lines.join('\n'), failed.length > 0); // 有失败时按错误样式呈现，不显示全部成功
      toast(`批量移出完成：成功 ${removed.length}，跳过 ${skipped.length}，失败 ${failed.length}`, failed.length > 0);
    }
    renderProjPanelList();
    await scanProjPanel({ silent: true }); // 移出后刷新行状态与候选（静默：成功时不清结果提示）
  }
  async function scanProjPanel({ silent = false } = {}) {
    if (projPanel.busy)
      return;
    // 扫描编排委托 action（扫描态写入 projPanel.scan，onScanStart 回调负责旧确认区失效与
    // 检测中提示）；结束后按最新扫描态重绘摘要条与列表行，失败就近说明（不沿用旧结果）。
    const r = await window.ATBActions.project.scanProjectDirectories(projectComponents(), { silent });
    if (!r.ok)
      projNotice(`检测失败：${r.error}（批量移出不可用，请重新检测）`, true);
    renderProjScanBar();
    renderProjPanelList();
  }
  async function loadConfirmDetail(silent = false) {
    const token = confirmSide.seq;
    const { id } = confirmSide;
    if (!silent)
      setConfirmPanelView('loading');
    try {
      const d = await window.ATBActions.confirms.loadConfirmDetailData(confirmComponents(), id); // 详情纯读在 action
      if (!confirmSide.open || token !== confirmSide.seq)
        return; // 迟到丢弃（detail 落账在守卫后）
      state.confirms.detail.set(id, d);
      confirmSide.detail = d;
      renderConfirmForm(d);
      setConfirmPanelView('form');
    }
    catch (e) {
      if (!confirmSide.open || token !== confirmSide.seq)
        return;
      showConfirmReadError(`挂起详情读取失败：${e.message}`);
      setConfirmPanelView('error');
    }
  }
  async function gotoRuns(mode) {
    if (mode)
      state.batch.mode = mode;
    if (state.batch.mode === 'zcode')
      state.batch.mode = 'develop';
    // BUG-20260915-009：进入任务模块必须立刻呈现目标子面板——离开模块时 setView 仅隐藏 #runsView，
    // #batchDrawer 保留最后一次渲染的另一子面板 HTML；若目标面板数据签名无变化，refreshRefine /
    // refreshBatch 的签名剪枝会跳过重渲染，落地就停留在残留面板。进入时按当前 mode 无条件渲染一次
    // （无缓存数据时面板自身呈现「加载中…」），数据刷新仍走既有轮询与签名剪枝（不打断面板内输入）。
    renderBatchDrawer();
    setView('runs'); // 激活视图（state.batch.open = true）并拉取面板数据
    // REQ-20260921-008：AI 总结子面板走独立数据源（docs-summary/current）
    if (state.batch.mode === 'summary')
      await refreshSummary();
    // REQ-20260921-012：AI 翻译子面板走独立数据源（docs-translate/current）
    if (state.batch.mode === 'translate')
      await refreshTranslate();
    else
      await refreshBatch();
  }
  async function openDrawer(id, keepScope = false) {
    const navIds = keepScope && state.drawer.navIds?.length ? state.drawer.navIds : i_scopeIdsFor(id);
    // commitOpen（REQ-20261130-005）：详情提交状态展开态——打开/切换条目一律回收起，
    // 不显示上一条目的提交明细，也不因打开详情触发提交状态读取
    state.drawer = { id, item: null, doc: null, navIds: navIds || null, deps: null, depsFetched: false, depFilter: '', tab: 'info', docCache: {}, commitOpen: false };
    if (state.view !== 'status')
      setView('status');
    showDrawerLoading();
    state.listSig = '';
    if (state.board?.initialized)
      renderBoard();
    await refreshDrawer();
    window.ATBActions.board.saveViewSnapshot({ state });
  }
  function closeDrawer() {
    closeDocCtxMenu();
    state.drawer = { id: null, item: null, doc: null, navIds: null, deps: null, depsFetched: false, depFilter: '', tab: 'info', docCache: {}, commitOpen: false };
    hideDrawer();
    state.listSig = '';
    if (state.board?.initialized)
      renderBoard();
    window.ATBActions.board.saveViewSnapshot({ state });
  }
  function openEditPanel(id, it, opener) {
    editSide.open = true;
    editSide.id = id;
    editSide.project = state.project; // 读取与保存绑定打开时的项目
    editSide.heading = i_descHeadingOf(it);
    editSide.opener = opener || null;
    editSide.origTitle = it.title;
    editSide.origDesc = '';
    editSide.seq += 1;
    showEditPanel();
    return loadEditContent();
  }
  async function openHoldPanel(id, opener) {
    holdSide.open = true;
    holdSide.id = id;
    holdSide.project = state.project;
    holdSide.opener = opener || null;
    holdSide.seq += 1;
    holdSide.busy = false; // BUG-20261102-004：重开复位残留保存忙标志——旧保存迟到回调由 seq 隔离，不得锁死新面板
    showHoldPanel();
    return loadHoldQuestions();
  }
  async function openConfirmPanel(id, opener) {
    confirmSide.open = true;
    confirmSide.id = id;
    confirmSide.seq += 1;
    confirmSide.attr = new Map();
    confirmSide.needsReverify = false;
    confirmSide.busy = false; // BUG-20260923-001：重开复位残留忙标志——运行态改由服务端任务状态（renderConfirmForm）推导
    confirmSide.opener = opener || null;
    showConfirmPanel();
    return loadConfirmDetail();
  }
  function closeEditPanel({ focus = true } = {}) {
    const { opener, id } = editSide;
    hideEditPanel();
    editSide.open = false;
    editSide.busy = false;
    editSide.id = null;
    editSide.seq += 1; // 使在途读取 / 保存回调失效（关闭后不回写、不重复提示）
    setEditBusy(false);
    if (focus)
      restoreEditFocus(opener, id);
  }
  function closeHoldPanel() {
    holdSide.open = false;
    holdSide.seq += 1; // 迟到响应丢弃
    holdSide.busy = false; // BUG-20261102-004：关闭复位本地忙标志——与编辑 / 确认面板同口径，重开不再继承旧忙态
    hideHoldPanel();
  }
  function closeConfirmPanel() {
    confirmSide.open = false;
    confirmSide.seq += 1; // 迟到响应丢弃
    confirmSide.busy = false; // BUG-20260923-001：关闭复位本地忙标志——请求悬挂/长观察期不再让 busy 滞留 true（服务端任务不受影响）
    hideConfirmPanel();
  }
  function setView(v) {
    // BUG-20260910-004：global 收敛为打开全局任务面板——不切换当前项目模块（state.view 不变），
    // 关闭面板后回到打开前的模块与搜索 / 筛选 / 浏览上下文
    if (v === 'global') {
      openGlobalPanel();
      return;
    }
    // REQ-20260909-013 / REQ-20260911-002：隐藏模块统一兜底——旧深链（?view=oncall / ?view=files /
    // ?view=marketing / ?view=release）、刷新快照与残余跨模块入口一律回落需求模块（无空白视图）；
    // toast 按模块名一次性提示，URL 由下方 syncProjectUrl 按回落后的模块重写
    // （view 参数清理、project 等无关参数保留）
    if (HIDDEN_VIEWS.has(v)) {
      toast(`「${HIDDEN_VIEW_LABEL[v] || v}」模块已暂时隐藏，已回到需求模块`);
      v = 'status';
    }
    if (!VIEWS.includes(v))
      v = 'status';
    state.view = v;
    state.batch.open = v === 'runs';
    paintView(v);
    if (v !== 'status')
      closeDrawer();
    if (v === 'commands')
      window.pkg_ATBCommands?.enter(state.project);
    if (v === 'marketing')
      window.pkg_ATBMarketing?.enter(state.project);
    if (v === 'release')
      window.pkg_ATBRelease?.enter(state.project);
    if (v === 'build')
      window.pkg_ATBBuild?.enter(state.project);
    if (v === 'build')
      window.pkg_ATBBuild?.setQuery(state.search.q);
    ensureSearchForView();
    syncProjectUrl();
    if (v === 'files')
      initFileBoard();
    if (v === 'oncall') {
      window.pkg_ATBOncall?.setQuery(state.search.q);
      window.pkg_ATBOncall?.poll(state.project, true);
    }
    if (v === 'runs') {
      // REQ-20261030-001：进入任务模块先同步渲染面板骨架（模式页签即时可见），数据随后由
      // refreshBatch / refreshCronTasks 异步刷新——只靠 fetch 后重绘会让页签在首帧缺席
      renderBatchDrawer();
      refreshBatch();
    }
    if (v === 'settings')
      renderSettingsView();
    window.ATBActions.board.saveViewSnapshot({ state });
  }
  function setProjBusy(on, label) {
    projPanel.busy = on;
    projSetBusy(on, label);
  }
  function showBatchRemoveConfirm() {
    const list = batchMissingPaths();
    if (!list.length || projPanel.busy)
      return;
    projPanel.batchCandidates = list;
    showProjBatchConfirm(list);
  }
  function hideBatchRemoveConfirm() {
    projPanel.batchCandidates = null;
    hideProjBatchConfirm();
  }
  function showRemoveConfirm(p) {
    projPanel.pendingRemove = p;
    showProjRemoveConfirm(p);
  }
  function hideRemoveConfirm() {
    projPanel.pendingRemove = null;
    hideProjRemoveConfirm();
  }
  async function loadItemPolicy(id, apply = showItemPolicy) {
    const drawer = state.drawer, project = state.project;
    if (drawer.id !== id || drawer.depsFetched)
      return;
    drawer.depsFetched = true;
    const mine = () => state.drawer === drawer && state.project === project;
    if (state.codex.models === undefined) {
      const codex = state.codex;
      try {
        const models = await window.ATBActions.dispatch.fetchCodexModels({ state });
        if (mine())
          codex.models = models;
      }
      catch {
        if (mine())
          codex.models = null;
      }
    }
    if (!mine())
      return;
    try {
      const p = await window.ATBActions.items.fetchItemPolicy({ state }, id);
      if (!mine())
        return;
      drawer.deps = p.dependsOn || [];
      drawer.itemModel = p.modelSelection || { mode: 'inherit' };
      const selection = drawer.itemModel, explicit = selection.mode === 'explicit';
      apply({ deps: drawer.deps, mode: explicit ? 'explicit' : 'inherit', modelId: explicit ? selection.modelId || '' : '', effortId: explicit ? selection.reasoningEffort || '' : '', models: state.codex.models?.ok ? state.codex.models.models : [] });
    }
    catch (e) {
      if (mine())
        toast(e.message, true);
    }
  }
  function setDependencyFilter(value) {
    state.drawer.depFilter = value;
  }
  async function saveDependencies(id, ids, error = showPolicyError) {
    const drawer = state.drawer, project = state.project;
    const mine = () => state.drawer === drawer && state.project === project;
    error('');
    try {
      const res = await window.ATBActions.items.saveItemPolicy({ state }, id, { dependsOn: ids });
      if (!mine())
        return;
      drawer.deps = res.dependsOn || [];
      toast(`✓ 已保存 ${id} 的批量执行依赖（${drawer.deps.length} 项）`);
    }
    catch (e) {
      if (mine())
        error(e.message);
    }
  }
  function normalizeModelSelection(input) {
    return input.mode === 'explicit' ? { mode: 'explicit', modelId: String(input.modelId || '').trim(), reasoningEffort: String(input.reasoningEffort || '').trim() } : { mode: 'inherit' };
  }
  async function saveItemModel(id, input, error = showModelError) {
    const drawer = state.drawer, project = state.project;
    const mine = () => state.drawer === drawer && state.project === project;
    error('');
    try {
      const res = await window.ATBActions.items.saveItemPolicy({ state }, id, { modelSelection: normalizeModelSelection(input) });
      if (!mine())
        return;
      drawer.itemModel = res.modelSelection;
      toast(`✓ 已保存 ${id} 的模型设置：将用于后续新执行；当前执行与续跑保持原设置`);
    }
    catch (e) {
      if (mine())
        error(e.message);
    }
  }
  async function openItemRun(runId) {
    await gotoRuns('codex');
    return openRunDetail(runId);
  }
  function readModelForm(input = {}) {
    const draft = state.codex.modelDraft || {}, saved = state.codex.settings?.codex?.modelSelection || { mode: 'inherit' };
    return normalizeModelSelection({ mode: input.mode ?? draft.mode ?? saved.mode, modelId: input.modelId ?? draft.modelId ?? saved.modelId ?? '', reasoningEffort: input.reasoningEffort ?? draft.effortId ?? saved.reasoningEffort ?? '' });
  }
  async function toggleDispatch(enabled, restore) {
    const project = state.project, codex = state.codex;
    try {
      await window.ATBActions.dispatch.toggleCodexDispatch({ state }, enabled);
      if (state.project !== project || state.codex !== codex)
        return;
      toast(enabled ? '✓ 自动派发已开启：将串行处理已计划条目（最旧优先）' : '已关闭自动派发：当前执行完成后停止派发');
      codex.statusSig = '';
      await refreshCodex();
    }
    catch (e) {
      if (state.project === project && state.codex === codex) {
        restore(!enabled);
        toast(e.message, true);
      }
    }
  }
  async function saveCodexSettings(input) {
    const project = state.project, codex = state.codex;
    const payload = { ...input, cliPath: String(input.cliPath || '').trim() || null, timeoutMin: Number(input.timeoutMin) || 60, retries: Number(input.retries) || 0, modelSelection: normalizeModelSelection(input.modelSelection) };
    try {
      const r = await window.ATBActions.dispatch.saveDispatchSettings({ state }, payload);
      if (state.project !== project || state.codex !== codex)
        return;
      codex.settings = r.settings;
      codex.modelDraft = null;
      toast('✓ 已保存运行配置（模型设置将用于后续新执行；进行中的执行与续跑保持原设置）');
      renderBatchDrawer();
    }
    catch (e) {
      if (state.project === project && state.codex === codex)
        toast(e.message, true);
    }
  }
  async function preflightDispatch() {
    const project = state.project, codex = state.codex;
    try {
      const result = await window.ATBActions.dispatch.fetchDispatchPreflight({ state });
      if (state.project !== project || state.codex !== codex)
        return;
      codex.preflight = result;
      renderBatchDrawer();
    }
    catch (e) {
      if (state.project === project && state.codex === codex)
        toast(e.message, true);
    }
  }
  async function probeModel(input, busy = paintProbeBusy) {
    const codex = state.codex, project = state.project;
    if (codex.probing)
      return;
    const mine = () => state.codex === codex && state.project === project;
    codex.probing = true;
    busy(true);
    try {
      const result = await window.ATBActions.dispatch.probeDispatchModel({ state }, normalizeModelSelection(input));
      if (mine())
        codex.modelProbe = result;
    }
    catch (e) {
      if (mine())
        codex.modelProbe = { ok: false, error: e.message };
    }
    finally {
      codex.probing = false;
    }
    if (!mine())
      return;
    try {
      const settings = await window.ATBActions.dispatch.fetchDispatchSettings({ state });
      if (mine())
        codex.settings = settings.settings;
    }
    catch (error) {
      console.debug('codex 设置刷新失败：沿用上次设置，不阻断探测收尾', error); // 设置拉取失败属预期（服务短暂不可用），后续操作再试
    }
    if (mine())
      renderBatchDrawer();
  }
  async function stopCodex() {
    const codex = state.codex, project = state.project;
    if (!await uiConfirm({ title: '确定停止当前执行？', message: '将先请求中断，确认回收后才释放占用。', confirmText: '停止', danger: true }))
      return;
    if (state.project !== project || state.codex !== codex)
      return;
    try {
      const r = await window.ATBActions.dispatch.stopCodexRun({ state });
      if (state.project !== project || state.codex !== codex)
        return;
      toast(r.ok ? '停止请求已发出：显示「停止中」，确认回收后转为已中断' : (r.error || '无法停止'), !r.ok);
      codex.statusSig = '';
      await refreshCodex();
    }
    catch (e) {
      if (state.project === project && state.codex === codex)
        toast(e.message, true);
    }
  }
  async function moreCodexRuns() {
    const codex = state.codex, project = state.project;
    try {
      const r = await window.ATBActions.dispatch.fetchDispatchRuns({ state }, codex.runs.length);
      if (state.project !== project || state.codex !== codex)
        return;
      codex.runs.push(...r.items);
      codex.runsTotal = r.total;
      renderBatchDrawer();
    }
    catch (e) {
      if (state.project === project && state.codex === codex)
        toast(e.message, true);
    }
  }
  function closeCodexDetail() {
    state.codex.detail = null;
    renderBatchDrawer();
  }
  async function resumeCodex() {
    const codex = state.codex, project = state.project;
    if (!codex.detail?.runId) {
      toast('缺少当前查看的执行详情，无法恢复', true);
      return;
    }
    try {
      const r = await window.ATBActions.dispatch.resumeDispatchItem({ state }, codex.detail.runId);
      if (state.project !== project || state.codex !== codex)
        return;
      if (r.ok) {
        toast(`✓ 已按原配置恢复执行：${r.runId}`);
        codex.detail = null;
        codex.statusSig = '';
        await refreshCodex();
      }
      else
        toast(r.error || '无法恢复', true);
    }
    catch (e) {
      if (state.project === project && state.codex === codex)
        toast(e.message, true);
    }
  }
  async function retryCodex(runId, input, busy) {
    const codex = state.codex, project = state.project;
    // BUG-20261101-001：在途状态守卫——重复触发（含 disabled 按钮上的程序化 dispatchEvent、
    // 轮询重渲染重建按钮后的点击）直接忽略，不发出第二个 retry-item 请求；收尾统一复位
    if (codex.retrying)
      return;
    codex.retrying = true;
    busy(true);
    const mine = () => state.project === project && state.codex === codex;
    try {
      const r = await window.ATBActions.dispatch.retryDispatchItem({ state }, runId, normalizeModelSelection(input));
      if (!mine())
        return;
      if (r.ok) {
        toast(`✓ 已以新配置启动 ${r.runId}（关联原执行 ${r.supersedes}）`);
        codex.detail = null;
        codex.statusSig = '';
        await refreshCodex();
      }
      else {
        toast(r.error || '无法重试', true);
        busy(false);
      }
    }
    catch (e) {
      if (mine()) {
        toast(e.message, true);
        busy(false);
      }
    }
    finally {
      codex.retrying = false;
    }
  }
  function setModelDraft(field, value) {
    state.codex.modelDraft ||= {};
    state.codex.modelDraft[field] = value;
  }
  function updateModelEffort(model, effort) {
    setModelDraft('modelId', model);
    const info = i_cxModelInfo(String(model || '').trim());
    const cur = String(effort || '').trim();
    const reset = !!(info && info.efforts.length && cur && !info.efforts.includes(cur));
    if (reset)
      setModelDraft('effortId', '');
    return { info, reset, hint: reset ? `已切换模型：原强度 ${cur} 不被 ${info.slug} 支持，请重新选择（支持：${info.efforts.join(' / ')}）` : '' };
  }
  async function refreshModelCatalog(render, busy) {
    const codex = state.codex, project = state.project;
    const mine = () => state.codex === codex && state.project === project;
    busy(true);
    try {
      const inherit = await window.ATBActions.dispatch.fetchCodexModelInherit({ state });
      if (!mine())
        return;
      codex.inherit = inherit;
      const models = await window.ATBActions.dispatch.fetchCodexModels({ state }, true);
      if (mine())
        codex.models = models;
    }
    catch (e) {
      if (mine())
        toast(e.message, true);
    }
    finally {
      if (mine()) {
        busy(false);
        render();
      }
    }
  }
  function moreRunLog() {
    const d = state.codex.detail;
    if (d)
      return appendRunLog(d.runId, d.logName, true);
  }
  async function readRunLog(runId, name, manual = false) {
    try {
      const r = await window.ATBActions.dispatch.appendRunLogData({ state }, runId, name, { manual });
      if (!r.skipped)
        paintRunLog(state.codex.detail);
    }
    catch (e) {
      if (manual)
        toast(e.message, true);
    }
  }
  function i_cxModelInfo(modelId) {
    return window.ATBActions.tasks.cxModelInfo({ state }, modelId); // 模型目录查询归任务域（薄壳）
  }
  // REQ-20261031-001：litenvi 是否引入改由项目清单推导，保存面只剩完善流转开关。
  async function i_saveTaskSettings(enabled, status, busy) {
    const project = state.project, tasks = state.tasks;
    busy(true);
    try {
      await window.ATBActions.settings.saveTaskSettingsFlow({ state }, { refine: { autoPlanAfterDone: !!enabled } });
      if (state.project !== project || state.tasks !== tasks)
        return;
      status('已保存，仅对后续启动的任务生效');
      toast('✓ 已保存批量任务设置（流转开关仅对后续完善回执生效）');
    }
    catch (e) {
      if (state.project === project && state.tasks === tasks)
        status(`保存失败：${e.message}（草稿已保留，可重试）`);
    }
    finally {
      busy(false);
    }
  }
  async function retrySettingsSection(kind, paint) {
    const project = state.project;
    if (kind === 'dispatch') {
      await loadDispatchSettings();
    }
    else {
      state[kind].loading = true;
      paint();
      if (kind === 'layout')
        await refreshLayoutState();
      else
        await refreshGitState();
    }
    if (state.project === project)
      paint();
  }
  async function migrateDataLayout(paint, status, busy) {
    const layout = state.layout, project = state.project, mine = () => state.layout === layout && state.project === project;
    if (layout.busy)
      return;
    if (!await uiConfirm({ title: '迁移到新布局？', message: '条目文档将移动到 agent-team-board/data/（git mv 保留历史并继续提交）；运行数据（状态、账本、设置）移到 agent-team-board/runtime/ 并停止提交（本地保留）。迁移不自动提交，变更随下一次提交入库。操作幂等，失败不会损坏数据。', confirmText: '开始迁移' }))
      return;
    if (!mine() || layout.busy)
      return;
    layout.busy = true;
    busy(true);
    status('正在迁移…');
    try {
      const r = await window.ATBActions.project.migrateLayout({ state }, project);
      if (!mine())
        return;
      layout.busy = false;
      await refreshLayoutState();
      if (!mine())
        return;
      paint();
      if (r.changed) {
        toast('✓ 已迁移到新布局（条目文档进 data/，应用数据本地留存）');
        state.knownIds = null;
        await poll();
      }
      else
        toast(`= ${r.reason || '无需迁移'}`);
    }
    catch (e) {
      if (mine()) {
        layout.busy = false;
        paint();
        status(String(e.message || '').startsWith('迁移冲突：') ? `失败：${e.message}（真实冲突：需人工核对处理，直接重试不会自动解决）` : `失败：${e.message}（可重试；迁移幂等，已完成部分不会重复执行）`);
      }
    }
    finally {
      layout.busy = false;
      if (mine())
        busy(false);
    }
  }
  async function switchDevelopmentBranch(paint, status, busy) {
    const git = state.git, project = state.project, mine = () => state.git === git && state.project === project;
    if (git.busy)
      return;
    if (!await uiConfirm({ title: '切换至 dev 分支？', message: '将把整个项目工作区切换至 dev 分支。若 dev 不存在，将先创建再切换。仅本地操作，不 push。', confirmText: '切换至 dev' }))
      return;
    if (!mine() || git.busy)
      return;
    git.busy = true;
    busy(true);
    status('正在切换至 dev 分支…');
    try {
      await window.ATBActions.git.switchDevBranch({ state });
      if (!mine())
        return;
      git.busy = false;
      await refreshGitState();
      if (!mine())
        return;
      paint();
      toast('✓ 已切换至 dev 分支');
    }
    catch (e) {
      if (mine()) {
        git.busy = false;
        paint();
        status(`失败：${e.message}（可重试；不会丢弃工作区修改）`);
      }
    }
    finally {
      git.busy = false;
      if (mine())
        busy(false);
    }
  }
  function initialize() {
    if (!Object.hasOwn(state, 'board'))
      Object.assign(state, f_createState());
  }
  async function boot(urlParams) {
    initialize();
    state.reqSort = window.ATBActions.board.loadReqSort({ state }); // 排序偏好恢复委托 action（桥已就绪；REQ-20260908-002）
    // 项目定位：URL 深链（/board 带入的会话项目）> 上次选择 > 服务端默认项目
    // BUG-20260921-011：首帧即渲染项目选择器占位（加载中 / 已知项目名），不再等健康检查
    // 与首轮数据完成——配合 .project-sel 固定宽度，刷新期间选择器不空白塌缩、模块页签不横移
    state.projectsState = 'loading';
    renderProjectSel();
    // 注册表重拉委托 action（refreshProjectRegistry 内含 loading→ok/empty/error 状态机与
    // 选择器/目标条回调）；失败返回 null，项目定位回退 URL / 上次选择。
    const h = await refreshHealth();
    const bootActions = window.ATBActions.project.createProjectBootActions({ views: VIEWS });
    state.project = bootActions.resolveInitialProject(urlParams, h);
    renderProjectSel(); // 数据（或失败态）一到即渲染，不排队等首轮 poll 与快照恢复
    window.ATBActions.project.rememberProjectChoice(state.project);
    // REQ-20260907-004：深链兼容五个模块；无旧深链默认进入需求列表。
    // BUG-20260910-004：旧 view=global 深链仍有效——经 setView 收敛为打开全局任务面板（不切换模块）。
    // REQ-20260910-001：显式深链是用户意图，模块级优先于刷新快照（快照只补模块内浏览状态），
    // 无深链时采用快照模块（快照缺失时 applyViewSnapshot 回落 'status'，默认语义不变）
    let viewParam;
    bindSearchOnce(); // 模块搜索输入绑定（第三行）
    updateSearchPlaceholder();
    await poll();
    // REQ-20260910-001：Cmd+R 刷新回到刷新前——首轮数据到位后应用本项目会话快照
    // （恢复目标失效时静默回落；此后行为与现状完全一致，后续交互持续更新快照）
    const restored = await applyViewSnapshot(window.ATBActions.board.readViewSnapshot(state.project));
    viewParam = bootActions.resolveInitialView(urlParams, restored); // URL 深链优先，其次快照模块，最后默认需求模块
    // BUG-20261021-002：快照已重开详情抽屉时不得再渲染空态引导——applyViewSnapshot 内 openDrawer 已
    // 落定 drawer.itemJson 签名，此处覆盖 DOM 后轮询 refreshDrawer 因签名相同剪枝不重绘，详情永久丢失。
    // 仅在快照未恢复抽屉（无快照 / 条目已删 / 详情读取失败被 closeDrawer）时渲染初始空态。
    if (!state.drawer.id) renderDrawerEmpty(); // 详情右栏初始空态引导
    // BUG-20260907-002：默认需求视图也必须走 setView 初始化容器显隐——#reqView 在
    // index.html 初始 hidden，renderBoard 只切换其子容器，跳过 setView 会导致手动刷新
    // 需求界面整页无数据，须切到其他栏目再切回才显示。setView 内部已含 syncProjectUrl。
    setView(viewParam);
    renderProjectSel();
    if (restored.search)
      runSearch(); // 恢复的搜索词按当前模块重新解释（需求/文件重发 /api/search）
    boardInteractionActions().startPolling();
  }
  async function initializeBoard() {
    try {
      await window.ATBActions.project.runBoardInit({ state });
      toast('✓ 已初始化 agent-team-board/');
      state.knownIds = null;
      await refreshHealth();
      await poll();
    }
    catch (e) {
      toast(e.message, true);
    }
  }
  function resetProjectPreview(mode) {
    if (mode !== undefined)
      projPanel.mode = mode;
    projPanel.preview = null;
  }
  function resetProjectPanel() {
    projPanel.preview = null;
    projPanel.scan = null;
  }
  function setSelection(kind, id, selected) {
    if (anyBatchPending())
      return;
    const candidates = { acceptance: window.ATBActions.items.submittedItems, plan: window.ATBActions.items.planCandidates, impl: window.ATBActions.items.implCandidates };
    if (!candidates[kind] || !candidates[kind]({ state }).some((it) => it.id === id))
      return;
    if (selected)
      state[kind].selected.add(id);
    else
      state[kind].selected.delete(id);
  }
  function closeBatch() {
    state.batch.open = false;
  }
  function rememberRenderSignature(kind, signature) {
    state[kind].sig = signature;
  }
  function rememberBoardSignature(sig) {
    state.listSig = sig;
  }
  function setConfirmAttribution(path, value) {
    if (value)
      confirmSide.attr.set(path, value);
    else
      confirmSide.attr.delete(path);
  }
  function batchConfirmAttribution(d, input) {
    if (confirmSide.busy)
      return null;
    const value = input === 'include' ? 'include' : 'exclude';
    const paths = [];
    for (const f of d.files || []) {
      if ((f.group || 'own') === 'undetermined' && f.state !== '已入库') {
        confirmSide.attr.set(f.path, value);
        paths.push(f.path);
      }
    }
    return { value, paths };
  }
  function i_normalizeDrawerTab(tab) {
    const it = state.drawer.item;
    // BUG-20261102-007：校验通过后须经 items 纯映射归一旧页签名（test-cases.md → cases）再落状态——
    // 此前原样返回旧值，快照恢复 / 深链被判有效却与当前页签序列恒不匹配，无任何页签选中。
    const canonical = window.ATBActions.items.normalizeDrawerTab(tab);
    // REQ-20261107-003：界面演示页签失效（演示文件被删除后刷新详情）回落「说明」；
    // 其余失效页签维持「基本信息」回落。
    const value = it && window.ATBActions.items.drawerTabValid(tab, it, { oncallVisible: !HIDDEN_VIEWS.has('oncall'), worktree: window.ATBActions.app.wtDrawerSourceOf?.(it.id) === 'worktree' })
      ? canonical
      : (canonical === 'ui-demo' ? 'README.md' : 'info');
    state.drawer.tab = value;
    return value;
  }
  function drawerDocument(tab) {
    const drawer = state.drawer, it = drawer.item;
    // REQ-20261107-003：界面演示页签恒返回 loading——不走文档缓存，每次激活由 loadUiDemoFrame
    // 重新预检装载，避免残留上一条目或已删除文件的旧画面。
    if (tab === 'ui-demo') return { phase: 'loading' };
    // REQ-20261107-001：测试覆盖率页签以 test-cases.md（生成范围来源）判存在，恒 loading——
    // 报告展示（coverage-report.md 或空态）与「生成覆盖率报告」工具栏由 View 侧 coverage
    // 装载函数自取自渲染，不走文档缓存（重新生成后重读最新报告）。
    // REQ-20261031-001：页签升级为测试报告两块——开发代码变更不依赖 test-cases.md，
    // 存在性门槛撤销（各块缺数据时由装载函数给空态指引）。
    if (tab === 'coverage') {
      drawer.doc = null;
      return { phase: 'loading' };
    }
    const worktree = window.ATBActions.app.wtDrawerSourceOf?.(drawer.id) === 'worktree';
    if (tab === 'test-report.md') {
      drawer.doc = null;
      const docs = worktree ? it?.worktree?.docs : it?.docs;
      if (!worktree || it?.worktree?.valid) {
        if (!(docs || []).includes(tab)) return { phase: 'absent' };
      }
      return { phase: 'loading' };
    }
    if (worktree) return { phase: 'loading' };
    // REQ-20261107-001：结构化页签（cases）按 backing 文档存在性判定，且不走缓存——
    // 每次激活重新读取渲染，引用块展示当前源码（方法位移后仍定位同一方法）。
    if (window.ATBActions.items.DRAWER_STRUCTURED_TABS.includes(tab)) {
      if (!(it?.docs || []).includes(window.ATBActions.items.backingDocOf(tab))) {
        drawer.doc = null;
        return { phase: 'absent' };
      }
      return { phase: 'loading' };
    }
    if (!(it?.docs || []).includes(tab)) {
      drawer.doc = null;
      return { phase: 'absent' };
    }
    if (drawer.doc === tab)
      return { phase: 'unchanged' };
    const content = drawer.docCache[tab];
    if (content != null) {
      drawer.doc = tab;
      return { phase: 'cached', content };
    }
    return { phase: 'loading' };
  }
  function cacheDrawerDocument(name, html) {
    state.drawer.docCache[name] = html;
  }
  async function refreshReqDiscussions(render) {
    const drawer = state.drawer, project = state.project, id = drawer.id;
    if (!id || drawer.item?.type !== 'requirement')
      return;
    try {
      const res = await window.ATBActions.items.fetchItemTickets({ state }, id);
      if (state.drawer !== drawer || state.project !== project)
        return;
      render(res);
    }
    catch (error) {
      console.debug('需求讨论列表刷新失败：保留现有内容，不阻断抽屉', error); // 轮询刷新失败属预期，下轮再试
    }
  }
  function setBatchMode(mode) {
    state.batch.mode = mode;
    window.ATBActions.board.saveViewSnapshot({ state });
    renderBatchDrawer();
    if (mode === 'summary')
      refreshSummary();
    else if (mode === 'translate')
      refreshTranslate();
    else
      refreshBatch();
  }
  function pendingQueueModel(pending, q = "") {
    const ql = String(q || '').trim().toLowerCase();
    const items = Array.isArray(pending) ? pending : [];
    const total = items.length;
    const shown = ql ? items.filter((x) => [x.id, x.title].some((f) => String(f || '').toLowerCase().includes(ql))) : items;
    const hidden = total - shown.length;
    const recent = shown.slice(-2).reverse();
    return { ql, items, total, shown, hidden, recent };
  }
  function runAttemptsModel(records, total, q = "") {
    const ql = String(q || '').trim().toLowerCase();
    const match = (r) => !ql || [r.runId, r.itemId, r.title, r.owner]
      .some((f) => String(f || '').toLowerCase().includes(ql));
    const all = Array.isArray(records) ? records : [];
    const shown = ql ? all.filter(match) : all;
    const hidden = all.length - shown.length;
    const n = Math.max(Number(total ?? all.length), all.length);
    const recent = shown.slice(0, 2); // 记录本身最新在前
    return { ql, all, shown, hidden, n, recent };
  }
  function dependencyOptionsModel(it) {
    const q = (state.drawer.depFilter || '').toLowerCase();
    const deps = new Set(state.drawer.deps || []);
    const items = (state.board?.items || [])
      .filter((x) => x.id !== it.id)
      .filter((x) => !q || x.id.toLowerCase().includes(q) || String(x.title || '').toLowerCase().includes(q));
    return { q, deps, items };
  }
  function codexRunsModel(q = "") {
    const c = state.codex;
    // 任务搜索（REQ-20260907-004）：覆盖执行编号、条目编号与执行来源，前端过滤
    const ql = String(q || '').toLowerCase();
    const matchQ = (r) => !ql || [r.runId, r.itemId, r.modelSnapshot?.modelId, r.result?.reason]
      .some((x) => String(x || '').toLowerCase().includes(ql));
    const runs = (c.runs || []).filter(matchQ);
    const hidden = (c.runs || []).length - runs.length;
    return { c, runs, hidden, moreAvailable: (c.runs || []).length < c.runsTotal };
  }
  function codexCurrentModel(cur) {
    const phase = window.ATBActions.dispatch.CX_PHASE_LABEL[cur.phase] || cur.phase;
    const stopping = cur.cancelRequested || cur.stopping;
    return { phase, stopping };
  }
  function refinePanelModel(data = state.refine.data) {
    const b = data.batch;
    const counts = data.counts || {};
    // REQ-20260922-004：概况区在途运行列表（并行 ≤3：条目编号/子代理会话/开始时间/已用时）；
    // activeRuns 缺失回退单条 current（旧数据兼容——退化形态与原串行面板一致）
    const actives = Array.isArray(data.activeRuns) && data.activeRuns.length
      ? data.activeRuns
      : (data.current ? [data.current] : []);
    const lastReceipt = (data.records || [])[0] || null;
    const batchDone = b.status === 'finished' && (counts.remaining ?? 0) === 0;
    // BUG-20260914-001：正常收尾态（finished、未终止、未暂停、剩余 0）时服务端 notice 即收尾文案
    // （checkRefineBatch 同口径生成，与 CLI `atb refine check` 逐字一致），改由下方绿色 notice ok 条
    // 单条承接展示，不再以普通 notice 叠加重复渲染；终止/暂停/运行中等其余场景 notice 展示口径不变
    const doneNoticeOnly = batchDone && !b.aborted && !b.pauseRequested;
    // BUG-20260908-015：终态批次（已终止/已结束）不再提供「暂停后续」入口，与「终止任务」收尾后隐藏口径一致
    const batchTerminal = b.aborted || b.status === 'finished';
    // BUG-20260908-014：重启动口按「批次已收尾」判定（含终止态），终止后仍可启动新任务；
    // 无候选（实时口径）时按钮禁用并说明，不靠创建接口报错兜底
    // REQ-20260909-011：终态「启动新一轮」去 Agent 化（不再内嵌执行 Agent 选择）
    const nextCands = (data.candidates || []).length > 0;
    const nextDisabled = !nextCands;
    const nextTitle = !nextCands
      ? '暂无可完善候选：已接受条目均已完善（或尚无已接受条目）'
      : '以当前已接受未完善候选创建新任务';
    // REQ-20260908-026：无当前项按真实阶段展示；终态绝不显示「等待领取」
    const currentText = actives.length ? '' : (b.aborted ? '任务已终止' : batchDone ? '本轮已结束' : b.pauseRequested ? '已暂停，等待恢复' : b.status === 'prepared' ? '待启动：请在 Agent 会话粘贴调度提示词' : '等待领取下一项');
    const stats = { done: counts.done ?? 0, abnormal: (counts.failed ?? 0) + (counts.interrupted ?? 0), active: actives.length, remaining: batchTerminal ? 0 : counts.remaining ?? 0, total: counts.total ?? 0, extra: counts.skipped ? ` · 出局 ${counts.skipped}` : '' };
    return { b, counts, actives, lastReceipt, batchDone, doneNoticeOnly, batchTerminal, nextCands, nextDisabled, nextTitle, currentText, stats };
  }
  function developPanelModel(data = state.batchData) {
    const b = data.batch;
    const counts = data.counts || {};
    const rec = data.current;
    // REQ-20260909-011：终态「启动新一轮」去 Agent 化——无候选时禁用并说明原因（不靠接口报错兜底）
    const nextCandidates = window.ATBActions.items.plannedQueue({ state }).length > 0;
    // REQ-20260908-026：终态（已终止/已结束）不显示暂停/恢复控件，待处理记 0
    const terminal = b.aborted || b.status === 'finished';
    const batchDone = b.status === 'finished' && (counts.remaining ?? 0) === 0;
    // 无当前项按真实阶段展示：待启动 / 等待领取 / 已暂停 / 已结束（终态绝不显示等待领取）
    // 异常口径：失败 + 受阻回执 + 中断账（真实计数；出局/受阻待处理以附注保留账面）
    const abnormal = (counts.failed ?? 0) + (counts.blockedRuns ?? 0) + (counts.interrupted ?? 0);
    const extraParts = [];
    if (counts.skipped)
      extraParts.push(`出局 ${counts.skipped}`);
    if (counts.blocked)
      extraParts.push(`受阻待处理 ${counts.blocked}`);
    const nextDisabled = !nextCandidates;
    const nextTitle = nextCandidates ? '以已计划队列（最旧优先）重建任务并复制提示词' : '暂无已计划候选：请先在看板接受条目并「移入计划」';
    const currentLabel = rec ? '' : (b.aborted ? '任务已终止' : batchDone ? '本轮已结束' : b.pauseRequested ? '已暂停，等待恢复' : b.status === 'prepared' ? '待启动：请在 Agent 会话粘贴调度提示词' : '等待领取下一项');
    const stats = { done: counts.reported ?? 0, abnormal, active: rec ? 1 : 0, remaining: terminal ? 0 : counts.remaining ?? 0, total: counts.total ?? 0, extra: extraParts.length ? ` · ${extraParts.join(' · ')}` : '' };
    return { b, counts, rec, nextCandidates, terminal, batchDone, abnormal, extraParts, nextDisabled, nextTitle, currentLabel, stats };
  }
  function globalTasksModel(projects, g, q) {
    const filtered = projects.map((p) => ({
      ...p,
      failed: p.status === 'error',
      // 行内跳转需要项目根：把所属项目 root 附到每条任务上（错误行无任务，不受影响）
      matched: (p.tasks || []).map((t) => ({ ...t, root: p.root })).filter((t) => (g.statusFilter === 'all' || window.ATBActions.tasks.globalTaskStatusKey(t) === g.statusFilter)
        && (g.kindFilter === 'all' || window.ATBActions.tasks.globalTaskKind(t).kind === g.kindFilter) // BUG-20260911-007：类型筛选经兜底 kind（缺 kind / 未知 kind 的简报按批次号前缀归类，不静默丢失）
        && window.ATBActions.tasks.globalTaskMatches(t, p, q)),
    }));
    const taskTotal = filtered.reduce((n, p) => n + p.matched.length, 0);
    const hasTasks = projects.some((p) => (p.tasks || []).length > 0);
    return { filtered, taskTotal, hasTasks };
  }
  function confirmScopeModel(d) {
    if (d.scopeUnknown || d.pendingCount == null)
      return { text: '确认范围：待核对（无法扫描工作区确定候选范围，确认前请人工核对）', unresolved: null };
    const files = (d.files || []).map((f) => ({ ...f, group: f.group || 'own' }));
    const undet = files.filter((f) => f.group === 'undetermined' && f.state !== '已入库');
    const ownCount = files.filter((f) => f.group !== 'undetermined' && f.state !== '已入库').length;
    const inc = undet.filter((f) => confirmSide.attr.get(f.path) === 'include').length, exc = undet.filter((f) => confirmSide.attr.get(f.path) === 'exclude').length;
    const unresolved = undet.length - inc - exc;
    let text = `确认范围（提交前展示实际将提交的文件）：本单可归属 ${ownCount} 个 + 归属待确认已计入 ${inc} 个 = 将补交 ${ownCount + inc} 个路径`;
    if (exc)
      text += `（排除 ${exc} 个）`;
    if (unresolved > 0)
      text += `；${unresolved} 个归属待确认未处理（须逐项选择计入 / 排除才能确认）`;
    return { text, unresolved, hint: unresolved > 0 ? `待核对：${unresolved} 个归属待确认路径尚未选择计入 / 排除。` : '' };
  }
  function pruneImplSelection(notify = true) {
    const m = state.impl;
    const eligible = new Set(window.ATBActions.items.implCandidates({ state }).map((it) => it.id));
    const removed = [...m.selected].filter((id) => !eligible.has(id));
    for (const id of removed)
      m.selected.delete(id);
    if (removed.length && notify) {
      toast(`${removed.join('、')} 已不在已计划状态，已从选择中移除`, true);
    }
    return { m };
  }
  function prunePlanSelection(notify = true) {
    const m = state.plan;
    const eligible = new Set(window.ATBActions.items.planCandidates({ state }).map((it) => it.id));
    const removed = [...m.selected].filter((id) => !eligible.has(id));
    for (const id of removed)
      m.selected.delete(id);
    if (removed.length && notify) {
      toast(`${removed.join('、')} 已不在已接受状态，已从选择中移除`, true);
    }
    return { m };
  }
  function selectionModel() {
    const a = state.acceptance;
    const eligible = new Set(window.ATBActions.items.submittedItems({ state }).map((it) => it.id));
    for (const id of a.selected)
      if (!eligible.has(id))
        a.selected.delete(id);
    // REQ-20260909-002：批量操作并入列表头右组——当前档选中数 >0 时出现（含分隔线），
    // 零选择整体隐藏无空占位；计数与动作仍按 REQ-20260908-027 档位隔离口径收窄。
    const lane = state.reqFilter;
    const plan = state.plan;
    const cur = window.ATBActions.items.currentLaneSelection({ state });
    const curCount = cur ? cur.size : 0;
    const busy = anyBatchPending();
    return { a, lane, plan, cur, curCount, busy };
  }
  function laneQuickModel(lane = state.reqFilter) {
    const refineCands = (state.board?.items || []).filter((it) => it.status === 'accepted' && it.refineState !== 'refined');
    const devCands = window.ATBActions.items.plannedQueue({ state });
    const conf = lane === 'accepted'
      ? {
        label: '▶ AI 分析',
        ok: refineCands.length > 0,
        title: refineCands.length > 0
          ? '点击即创建 AI 分析任务并复制主调度提示词（不跳转任务页）：范围为全部已接受未完善条目，与勾选无关'
          : '暂无可完善候选：已接受条目均已完善（或尚无已接受条目）',
      }
      : lane === 'planned'
        ? {
          label: '▶ AI 开发',
          ok: devCands.length > 0,
          title: devCands.length > 0
            ? '点击即创建 AI 开发任务并复制主调度提示词（不跳转任务页）：范围为已计划队列（最旧优先），与勾选无关'
            : '暂无已计划候选：请先在看板接受条目并「移入计划」',
        }
        : null;
    return conf;
  }
  function holdCardModel(h) {
    const expanded = state.holds.expanded.has(h.itemId);
    const foldOpen = state.holds.answeredOpen.get(h.itemId) === true;
    const openQs = h.questions.filter((q) => !q.answer);
    const answeredQs = h.questions.filter((q) => q.answer);
    return { expanded, foldOpen, openQs, answeredQs };
  }
  function retrySearch() {
    const s = state.search;
    if (!s.q)
      return;
    runSearch();
  }
  function ensureSearchForView() {
    const s = state.search;
    if (!s.q)
      return;
    if (state.view !== 'status' && state.view !== 'files')
      return;
    if (!s.loading && s.resQ !== s.q)
      runSearch();
  }
  async function refreshAfterTransition() {
    await poll();
    if (state.drawer.id)
      await refreshDrawer();
  }
  function taskPaneOf(store) {
    return TASK_PANES.some((p) => p.key === store.pane) ? store.pane : 'overview';
  }
  function scheduleSearch(value, immediate = false) {
    const s = state.search;
    if (s.timer) {
      clearTimeout(s.timer);
      s.timer = null;
    }
    syncSearchClearBtn();
    if (!String(value || '').trim()) {
      clearSearch();
      return;
    }
    if (immediate)
      return runSearch();
    s.timer = setTimeout(() => {
      s.timer = null;
      runSearch();
    }, searchDebounceMs);
  }
  function openGlobalPanel() {
    if (state.global.open)
      return;
    state.global.open = true;
    showGlobalPanel();
    syncProjectUrl();
    renderGlobalView();
    refreshGlobal();
  }
  function closeGlobalPanel({ focus = true } = {}) {
    if (!state.global.open)
      return;
    state.global.open = false;
    hideGlobalPanel(focus);
    if (state.global.qTimer) {
      clearTimeout(state.global.qTimer);
      state.global.qTimer = null;
    }
    window.ATBActions.board.saveViewSnapshot({ state });
  }
  function setGlobalQuery(value, immediate = false) {
    const g = state.global;
    if (g.qTimer) {
      clearTimeout(g.qTimer);
      g.qTimer = null;
    }
    const settle = () => {
      g.q = String(value || '').trim();
      window.ATBActions.board.saveViewSnapshot({ state });
      renderGlobalView();
    };
    if (!String(value || '').trim() || immediate)
      settle();
    else
      g.qTimer = setTimeout(() => {
        g.qTimer = null;
        settle();
      }, searchDebounceMs);
  }
  function setGlobalFilter(key) {
    if (window.ATBActions.tasks.GLOBAL_STATUS_FILTERS.some((f) => f.key === key))
      state.global.statusFilter = key;
    else if (window.ATBActions.tasks.GLOBAL_KIND_FILTERS.some((f) => f.key === key))
      state.global.kindFilter = key;
    else
      return;
    window.ATBActions.board.saveViewSnapshot({ state });
    renderGlobalView();
  }
  function rememberGlobalSignature(sig) {
    state.global.sig = sig;
  }
  function selectTaskPane(scope, pane) {
    if (!TASK_PANES.some((p) => p.key === pane))
      pane = 'overview';
    const store = scope === 'refine' ? state.refine : state.batch;
    store.pane = pane;
    window.ATBActions.board.saveViewSnapshot({ state });
    return pane;
  }
  function invalidateCommitStatus() {
    state.commitStatus.sig = '';
  }
  function changeProject(next) {
    if (state.projectsState === 'error') {
      refreshHealth(); // 选中「加载失败，点此重试」占位：重试拉取，成功恢复列表 / 失败回到失败态
      return;
    }
    if (!next)
      return; // 占位选项（无 value）不触发切换
    // REQ-20260910-019：营销档案有未保存内容时先确认——保存并切换 / 放弃 / 取消
    //（取消回弹项目选择器，不切换；保存失败弹窗保留可重试）
    if (window.pkg_ATBMarketing?.hasUnsaved?.()) {
      window.pkg_ATBMarketing.guardProjectSwitch(next, () => i_switchProject(next), () => renderProjectSel());
      return;
    }
    i_switchProject(next);
  }
  function newSession(agent) {
    if (!state.project) {
      toast('未选择项目：请先在顶栏选择项目后再新建会话', true);
      return;
    }
    if (state.workspaceApps[agent] === false) {
      toast(agent === 'codex' ? '未检测到 ChatGPT.app：可能未安装或装在非默认路径，可直接打开 ChatGPT 手动新建会话并粘贴提示词' : '未检测到 ZCode.app：可能未安装或装在非默认路径，可直接打开 Zcode 手动新建会话并粘贴提示词', true);
      return;
    }
    const url = agent === 'codex' ? `codex://threads/new?path=${encodeURIComponent(state.project)}` : `zcode://workspace/open?path=${encodeURIComponent(state.project)}`;
    return copyPromptAndOpenSession(agent, url);
  }
  async function recopyContinuation() {
    const p = state.batchContinue?.prompt;
    const copied = p ? await copyDispatchText(p) : false;
    toast(copied ? '已复制续接提示词；请在原项目会话粘贴发送' : '复制失败：请手动选中提示词文本复制', !copied);
  }
  function licenseAssessment(value) {
    const lic = String(value || '').trim();
    if (!lic)
      return null;
    if (OSS_LICENSE_BANNED_RE.test(lic))
      return { cls: 'lic-flag lic-banned', text: '禁止引入，请替换' };
    if (!OSS_LICENSE_WHITELIST.some((w) => new RegExp(`(?:^|[^\\w.-])${w}(?:[^\\w.-]|$)`, 'i').test(lic)))
      return { cls: 'lic-flag lic-unknown', text: '待确认' };
    return null;
  }
  function prepareShot(shot, count) {
    const error = window.ATBActions.items.shotValidate(shot.name, shot.size, count);
    if (error)
      return { error };
    const dataUrl = String(shot.dataUrl || ''), comma = dataUrl.indexOf(',');
    return { shot: { name: String(shot.name), size: Number(shot.size) || 0, dataUrl, base64: comma >= 0 ? dataUrl.slice(comma + 1) : '' } };
  }
  async function copyDocumentReference(info) {
    if (!info)
      return;
    const ok = await copyPlain(info.text);
    if (ok)
      toast(`已复制 引用：${info.name} ${info.rangeLabel}`);
    else {
      toast('自动复制失败，请在弹出的文本框中手动复制', true);
      uiCopyBox('手动复制讨论引用', info.text);
    }
  }
  function itemPresentation(it = {}) {
    return { submitted: it.status === 'submitted', accepted: it.status === 'accepted', planned: it.status === 'planned', developing: it.status === 'in-progress', done: it.status === 'done', isRequirement: it.type === 'requirement', testFlag: !!it.agentCompletedAt && it.status !== 'done', refining: it.refineState === 'refining', holding: !!(it.hold && it.hold.state === 'holding'), confirmWaiting: !!it.confirm && it.confirm.state === 'waiting', confirmDevelop: it.confirm?.kind === 'develop', commitVisible: it.status === 'done' || (it.status === 'in-progress' && !!it.agentCompletedAt), actionLayout: ({ submitted: 'submitted', accepted: 'accepted', planned: 'planned', 'in-progress': 'in-progress', done: 'done' })[it.status] || null };
  }
  function confirmPresentation(c = {}) {
    const isDev = c.kind === 'develop', taskRunning = !!(c.task && c.task.status === 'running');
    return { isDev, taskRunning, busy: !!confirmSide?.busy || state.confirms?.busyId === c.itemId || (isDev && taskRunning), cardBusy: state.confirms?.busyId === c.itemId || taskRunning, resolved: c.state !== 'waiting', confirmed: c.state === 'confirmed', waiting: c.state === 'waiting', miss: Array.isArray(c.unansweredRequired) ? c.unansweredRequired.length : 0, scopeUnknown: c.scopeUnknown || c.pendingCount == null, supplementCount: (c.supplementCommits || []).length, needReverify: confirmSide?.needsReverify === true };
  }
  function confirmationFilesModel(d) {
    const files = (d.files || []).map((f) => ({ ...f, group: f.group || 'own', kind: f.kind || '修改', committed: f.state === '已入库' }));
    const own = files.filter((f) => f.group !== 'undetermined'), undet = files.filter((f) => f.group === 'undetermined'), undetActive = undet.filter((f) => !f.committed);
    const unresolved = undet.filter((f) => !confirmSide.attr.get(f.path)).length;
    return { files, own, undet, undetActive, unresolved };
  }
  function docsTaskPresentation(kind) {
    const run = state[kind].data?.run || null;
    const n = run?.counts?.[kind === 'summary' ? 'summarized' : 'translated'] ?? 0, total = run?.counts?.total ?? (kind === 'summary' ? 8 : 4);
    return { run, n, total, pct: Math.round(n / total * 100), running: run?.phase === 'running', failed: run?.phase === 'failed' };
  }
  function holdResumeModel(h) {
    return { disabled: h.unanswered > 0, title: h.unanswered > 0 ? `尚缺 ${h.unanswered} 项决策，补齐后可复工` : '决策已齐备：条目回已计划队列，可被 AI 开发重新取单' };
  }
  function toggleFileWrap() {
    state.banner.wrap = !state.banner.wrap;
  }
  async function refreshGitState() {
    try {
      await window.ATBActions.git.refreshBranchState({ state }); // 加载态 / 数据 / 错误收敛在 action
    }
    catch (error) {
      console.debug('git 分支状态刷新失败：保留现有面板状态', error); // 错误展示已在 action 内收敛，此处仅防编排层异常
    }
  }
  async function refreshLayoutState() {
    if (!state.project)
      return;
    try {
      await window.ATBActions.settings.refreshLayoutStateData({ state }, state.project); // 布局检测收敛在 action
    }
    catch (error) {
      console.debug('布局状态刷新失败：保留现有布局', error); // 轮询刷新失败属预期，下轮再试
    }
  }
  async function refreshCodexPending() {
    try {
      const r = await window.ATBActions.dispatch.refreshDispatchPending({ state });
      showDispatchBadge(r);
      return r.changed;
    }
    catch {
      return false;
    }
  }
  async function loadConfirmDiff(itemId, path, display) {
    const side = confirmSide, seq = side.seq, project = state.project;
    try {
      const result = await window.ATBActions.confirms.loadDiff(confirmComponents(), itemId, path);
      if (side.seq !== seq || state.project !== project)
        return;
      display({ phase: 'ready', diff: result.diff || '' });
    }
    catch (e) {
      if (side.seq === seq && state.project === project)
        display({ phase: 'error', error: e.message });
    }
  }
  async function switchProjectFromPanel(p) {
    if (projPanel.busy)
      return;
    setProjBusy(true, '切换中…');
    try {
      await i_switchProject(p);
      projNotice(`已切换：${p}`);
    }
    catch (e) {
      projNotice(`切换失败：${e.message}`, true);
    }
    finally {
      setProjBusy(false);
      renderProjPanelList();
    }
  }
  function requestRemoveProject(p) {
    if (!projPanel.busy)
      showRemoveConfirm(p);
  }
  async function openProjectManagement() {
    resetProjectPanel();
    hideRemoveConfirm();
    hideBatchRemoveConfirm();
    setProjBusy(false);
    showProjPanel();
    await refreshHealth();
    renderProjPanelList();
    focusProjPath();
    await scanProjPanel();
  }
  function projectScanSummary() {
    const scan = projPanel.scan;
    const busy = projPanel.busy;
    if (!scan || scan.phase === 'idle')
      return { text: '尚未检测目录存在性。', removeLabel: '移出所有不存在目录', removeDisabled: true, busy };
    if (scan.phase === 'scanning')
      return { text: '检测中…', removeLabel: '移出所有不存在目录', removeDisabled: true, busy };
    if (scan.phase === 'error')
      return { text: `检测失败：${scan.error}——不使用旧结果，请重新检测。`, removeLabel: '移出所有不存在目录', removeDisabled: true, busy };
    const rows = [...scan.rows.values()], missing = rows.filter((r) => r.state === 'missing'), errored = rows.filter((r) => r.state === 'error');
    return { text: `共 ${rows.length} 项，不存在 ${missing.length} 项，检测失败 ${errored.length} 项。` + (missing.length ? '' : ' 未发现不存在的目录。'), removeLabel: `移出所有不存在目录（${missing.length}）`, removeDisabled: busy || missing.length === 0, busy };
  }
  function holdsRenderSignature(items) {
    return JSON.stringify([items.map((h) => [h.itemId, h.unanswered, h.total, h.declaredAt, h.reason, h.runId, h.questions.map((q) => q.answer || '')]), [...state.holds.expanded], [...state.holds.answeredOpen.keys()].filter((k) => state.holds.answeredOpen.get(k))]);
  }
  function confirmationList(kind = null) {
    return (state.confirms.data?.items || []).filter((c) => kind ? c.kind === kind && c.state === 'waiting' : c.state === 'waiting' || c.state === 'confirmed');
  }
  function boardListExtent() {
    const laneTotal = (state.board?.items || []).filter((it) => window.ATBActions.board.laneOf(it) === state.reqFilter).length;
    return { laneTotal, doneCapped: state.reqFilter === 'done' && !state.search.q && laneTotal > f_REQ_DONE_LIST_LIMIT, limit: f_REQ_DONE_LIST_LIMIT };
  }
  function boardRenderSignature(items) {
    const commitParts = [state.commitStatus.error || '', items.filter((it) => it.status === 'done')
        .map((it) => [it.id, (state.commitStatus.map[it.id]?.commits || []).join(',')])];
    const sig = JSON.stringify([state.search.q, state.reqFilter, state.reqSort, state.drawer.id, [...state.codexPending.byItem], commitParts, items.map((it) => [it.id, it.title, it.owner, it.agentCompletedAt, it.updatedAt, it.bugCount, it.openBugCount, it.status, it.refineState || '', it.hold ? `${it.hold.unanswered}/${it.hold.total}` : ''])]);
    return sig;
  }
  function i_apiUrl(pathname, project = state.project) {
    if (!project)
      return pathname;
    return `${pathname}${pathname.includes('?') ? '&' : '?'}project=${encodeURIComponent(project)}`;
  }
  function selectionControls() {
    const a = state.acceptance, p = state.plan, r = state.reject, i = state.impl, lane = state.reqFilter, cur = window.ATBActions.items.currentLaneSelection({ state }), count = cur?.size || 0, busy = anyBatchPending(), selectable = !!window.ATBActions.items.LANE_SELECTION[lane];
    return { acceptDisabled: a.pending || a.selected.size === 0, planDisabled: p.pending || r.pending || p.selected.size === 0, rejectDisabled: r.pending || p.pending || p.selected.size === 0, removeDisabled: i.pending || i.selected.size === 0, resultMods: lane === 'submitted' ? [a] : lane === 'accepted' ? [p, r] : lane === 'planned' ? [i] : [], selectable, selectDisabled: busy || !selectable || operableInCurrentLane().length === 0, deselectDisabled: busy || count === 0 };
  }
  function canOpenNewForm() {
    if (!state.board?.initialized) {
      toast('请先初始化看板', true);
      return false;
    }
    return true;
  }
  function requestClosePanel(kind) {
    if (kind === 'edit') {
      if (!editSide.busy)
        closeEditPanel();
    }
    else if (kind === 'hold') {
      if (!holdSide.busy)
        closeHoldPanel();
    }
    else
      closeConfirmPanel();
  }
  async function gotoProjectTask(projectRoot, kind, itemId = null) {
    if (!projectRoot)
      return;
    closeGlobalPanel({ focus: false }); // 跳转前关面板：焦点不回顶栏，交给目标模块
    rememberNavigation();
    const mode = kind === 'refine' ? 'refine' : 'develop'; // REQ-20260911-010：commit 页签已随批量 Commit 回退移除
    if (projectRoot !== state.project)
      await i_switchProject(projectRoot);
    if (itemId) {
      setView('status');
      await openDrawer(itemId);
      return;
    }
    await gotoRuns(mode);
  }
  async function navigateFromHistory(params) {
    const p = params.get('project'), v = params.get('view') || 'status';
    if (p && p !== state.project)
      await i_switchProject(p);
    else
      syncProjectUrl();
    if ((VIEWS.includes(v) || v === 'global') && v !== state.view)
      setView(v);
  }
  function navigateViewEvent(detail = {}) {
    const view = detail.view;
    if (!view || !VIEWS.includes(view) || view === state.view) {
      if (view && view === state.view && detail.product)
        window.pkg_ATBRelease?.showProduct?.();
      return;
    }
    setView(view);
    if (detail.product)
      window.pkg_ATBRelease?.showProduct?.();
  }
  function confirmTaskElapsedText(task) {
    const startedMs = Date.parse(task.startedAt || '');
    if (!Number.isFinite(startedMs))
      return '—';
    return String(Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
  }
  // REQ-20261101-001：测试用例进度模型（任务卡片 / 侧拉面板的「测试用例进度」块）。数据来自
  // 任务账本 testProgress（测试执行器识别到的 TAP 用例行，最近几条由服务端截好）；没有可识别
  // 用例——尚无输出、非 TAP 输出、无测试脚本、旧任务——或数据不合形时返回 null：调用方不渲染
  // 进度块，不显示虚构的 0。
  function confirmTestProgressModel(progress) {
    const rows = (Array.isArray(progress && progress.recent) ? progress.recent : [])
      .filter((c) => c && typeof c.name === 'string')
      .map((c) => ({ name: c.name, ok: c.ok === true }));
    if (!rows.length)
      return null;
    return {
      pass: Number.isFinite(progress.pass) ? progress.pass : rows.filter((r) => r.ok).length,
      fail: Number.isFinite(progress.fail) ? progress.fail : rows.filter((r) => !r.ok).length,
      rows,
    };
  }
  // REQ-20261101-001：进度内容的渲染签名——有用例到达 / 计数变化时卡片必须重绘（秒数同一秒
  // 内不变化也不能压掉进度更新）；无进度返回 null，与现状签名一致。
  function confirmTestProgressSignature(task) {
    const p = task && task.testProgress;
    return p ? [p.seq ?? null, p.pass ?? null, p.fail ?? null, (Array.isArray(p.recent) ? p.recent : []).length] : null;
  }
  function confirmTaskModel(task) {
    if (!task || task.status !== 'running')
      return null;
    const defs = CONFIRM_TASK_STAGES[task.action] || CONFIRM_TASK_STAGES.verify;
    const idx = defs.findIndex(([k]) => k === task.stage);
    const stages = defs.map(([k, label], i) => ({ label, mark: i < idx ? '✓' : (i === idx ? '●' : '○'), cls: i === idx ? 'cur' : (i < idx ? 'done' : 'todo') }));
    return { stages, stageText: CONFIRM_TASK_STAGE_TEXT[task.stage] || '处理中', elapsed: confirmTaskElapsedText(task), limitSec: String(Math.round((task.timeoutMs || 60 * 60000) / 1000)), testProgress: confirmTestProgressModel(task.testProgress) };
  }
  function confirmReasonModel(c) {
    const src = String((c.error && (c.error.full || c.error.summary)) || c.reason || '');
    const reason = String(c.reason || ''), full = String((c.error && c.error.full) || '').trim();
    const body = reason && full && reason !== full ? `${reason}\n${full}` : (full || reason);
    return { classification: src ? window.ATBActions.confirms.classifySuspendReason(src, c.lockProbe, c.staleLockCleared) : null, body, n: [...body].length };
  }
  function confirmResumeModel(d) {
    if (!d || d.kind === 'develop' || !confirmSide.open || confirmSide.id !== d.itemId)
      return null;
    const st = state.confirms.resume.get(d.itemId) || null;
    return { visible: !!st || d.state === 'confirmed', st, meta: `条目 ${d.itemId} · 项目 ${state.project || '—'}`, fetching: st?.status === 'fetching', copyResult: st?.status === 'copied' || st?.status === 'copy-failed', copied: st?.status === 'copied', empty: st?.status === 'empty' };
  }
  function clipboardImages(items) {
    return Array.from(items || []).filter((it) => it && it.kind === 'file' && String(it.type || '').startsWith('image/'));
  }
  function shotDraft() {
    return state.newForm ||= { shots: [], busy: false };
  }
  function setShotBusy(busy) {
    shotDraft().busy = !!busy;
  }
  function resetShotDraft() {
    state.newForm = { shots: [], busy: false };
  }
  function addShot(shot) {
    const draft = shotDraft();
    if (draft.busy)
      return { ok: false };
    const result = prepareShot(shot, draft.shots.length);
    if (result.error)
      return { ok: false, error: result.error };
    draft.shots.push(result.shot);
    return { ok: true };
  }
  function removeShot(i) {
    const draft = shotDraft();
    if (draft.busy)
      return false;
    draft.shots.splice(i, 1);
    return true;
  }
  function shotControls(type) {
    const { shots, busy } = shotDraft();
    return { shots, busy, count: shots.length, pickDisabled: busy || shots.length >= window.ATBActions.items.SHOT_MAX_COUNT, pasteAllowed: !busy && type !== 'ask' };
  }
  function gitWorkflowModel() {
    const g = state.git, d = g.data || { isRepo: false, branch: null, devExists: false };
    return { g, d, onDev: d.isRepo && d.branch === 'dev' && d.devExists, switchDisabled: !d.isRepo || g.busy, notRepo: !d.isRepo };
  }
  function workspaceEntriesModel() {
    const w = state.workspaceApps, project = state.project;
    const configs = [
      { agent: 'zcode', label: '去新建 Zcode 会话', okTitle: `自动复制当前面板最新主调度提示词后打开 Zcode（${project}）：深链只打开工作区，会话需手动新建并粘贴提示词`, missingTitle: '未检测到 ZCode.app（zcode:// 深链宿主）：可能未安装或装在非默认路径；可直接打开 Zcode 手动新建会话并粘贴提示词' },
      { agent: 'codex', label: '去新建 Codex 会话', okTitle: `自动复制当前面板最新主调度提示词后打开 Codex 新会话（${project}）：深链不传提示词，不会自动发送，请粘贴发送`, missingTitle: '未检测到 ChatGPT.app（codex:// 深链宿主）：可能未安装或装在非默认路径；可直接打开 ChatGPT 手动新建会话并粘贴提示词' },
    ];
    return { failed: !!w.failed && !w.loaded, ready: !w.probing && !!w.loaded, entries: configs.map(c => ({ ...c, missing: w[c.agent] === false, noProject: !project, url: c.agent === 'codex' ? `codex://threads/new?path=${encodeURIComponent(project)}` : `zcode://workspace/open?path=${encodeURIComponent(project)}` })) };
  }
  function boardCountHint(items) {
    const { laneTotal, doneCapped, limit } = boardListExtent(), s = state.search;
    if (s.q && s.res && s.resQ === s.q) {
      const totalHits = (s.res.items || []).length;
      return items.length ? `搜索命中条目 ${totalHits} 项（当前档可见 ${items.length} 项）` : `搜索命中条目 ${totalHits} 项（当前档可见 0 项）：当前档无可见命中，切换状态筛选可查看其他档命中`;
    }
    return doneCapped ? `${items.length} / ${laneTotal} 项，仅列最新 ${limit}，更早请搜索` : '';
  }
  function confirmationRenderSignature(items) {
    return JSON.stringify([items.map((c) => [c.itemId, c.state, c.reason, c.verify?.lastCheckAt || '', c.keepNote || '', c.committedCount ?? c.answered ?? 0, c.pendingCount ?? (Array.isArray(c.unansweredRequired) ? c.unansweredRequired.length : 0), c.attributedCount ?? null, c.uncertainCount ?? null, c.scopeUnknown ?? null, c.task && c.task.status === 'running' ? [c.task.status, c.task.action, c.task.stage, confirmTaskElapsedText(c.task), confirmTestProgressSignature(c.task)] : null]), state.confirms.busyId]);
  }
  function holdProgressModel(unanswered, total) {
    return { done: unanswered <= 0, unanswered, total, hint: unanswered > 0 ? `待答 ${unanswered} 项，填写后保存草稿` : '决策已齐备，可复工' };
  }
  function discussionPresentation(tk) {
    return { cls: tk.status === 'archived' ? 'archived' : 'discussing' };
  }
  function globalRenderModel() {
    const g = state.global, q = (g.q || '').trim().toLowerCase();
    return { g, q, sig: JSON.stringify([g.data, g.error, g.loading, g.statusFilter, g.kindFilter, q]) };
  }
  function newFormPresentation(type) {
    const normalized = type === 'bug' || type === 'ask' ? type : 'req', isDiscussion = normalized === 'ask';
    return { type: normalized, isDiscussion, label: isDiscussion ? '背景（可选）' : '描述', placeholder: isDiscussion ? '填写讨论背景，不需要关联需求；留空也可创建' : '验收标准、现象与复现步骤等（可留空，后续补充）' };
  }
  function docContextAvailable() {
    const d = state.drawer;
    return (d.item?.type === 'requirement' || d.item?.type === 'bug') && !!d.doc && d.tab === d.doc;
  }
  function batchSettingsModel(it) {
    const deps = state.drawer.deps || [], lastRec = (state.batchData?.records || []).find(r => r.itemId === it.id), lastCx = it.lastCodexRun, cxModel = lastCx && lastCx.model, itemModel = state.drawer.itemModel || { mode: 'inherit' };
    return { deps, lastRec, lastCx, cxModel, explicit: itemModel.mode === 'explicit', catalog: state.codex.models?.ok ? state.codex.models.models : [] };
  }
  function batchResultPresentation(modules) {
    return { hidden: !modules.some(m => m.message), error: modules.some(m => m.failures.length > 0) };
  }
  function resetModulesForProject(p) {
    window.pkg_ATBOncall?.closeDrawer();
    window.pkg_ATBMarketing?.reset?.();
    window.pkg_ATBRelease?.reset?.();
    if (state.view === 'commands')
      window.pkg_ATBCommands?.enter(p);
    if (state.view === 'oncall')
      return window.pkg_ATBOncall?.poll(p, true);
    // BUG-20261026-002：停在设置视图时切项目，设置各分区按新项目重新装配——旧项目在途
    // 读取的加载态不再滞留（官网保存按钮不永久禁用），开关/表单回新项目默认值
    if (state.view === 'settings')
      renderSettingsView();
  }
  async function openBuildRelease(id) {
    await window.pkg_ATBBuild?.openReleaseTab(id);
    await window.pkg_ATBBuild?.refreshReleasePane();
  }
  async function openDocumentHit(id, name) {
    await openDrawer(id);
    return loadDoc(name, true);
  }
  function openDiscussion(id) {
    setView('oncall');
    window.pkg_ATBOncall?.openItem(id);
  }
  async function retryConfiguration(kind, paint) {
    if (kind === 'homepage')
      await loadHomepageSettings();
    else
      await loadReleaseTargetSettings();
    paint();
  }
  async function retryCommitStatus() {
    invalidateCommitStatus();
    await refreshCommitStatus();
  }
  // REQ-20261130-005：详情提交状态收起/展开开关。收起只重绘不请求；展开才读取提交状态
  //（清签名让本轮结果无论变化与否都经回调重绘展开区，失败态同样回流），先出「读取中」
  // 骨架再等数据。展开态存 state.drawer.commitOpen：轮询/异步重建抽屉后保持现状，
  // 不会自行展开已收起区域；打开/切换条目时该字段随 state.drawer 重置回收起。
  async function toggleCommitStatus() {
    if (!state.drawer?.id) return;
    state.drawer.commitOpen = !state.drawer.commitOpen;
    if (state.drawer.commitOpen) {
      invalidateCommitStatus();
      state.commitStatus.loading = true;
      renderDrawer();
      await refreshCommitStatus();
    } else {
      renderDrawer();
    }
  }
  async function recopyRefinePrompt() {
    const p = state.refine.data?.batch?.prompt;
    const copied = p ? await copyDispatchText(p) : false;
    toast(copied ? '已复制提示词；请在当前项目的 Agent 会话粘贴发送' : '复制失败：请手动选中提示词文本复制', !copied);
  }
  function verificationModel(modelId, effort) {
    const lv = state.codex.settings?.codex?.lastVerification || null;
    const stale = !!lv && (lv.modelId !== modelId || lv.reasoningEffort !== effort);
    return { lv, stale, passed: !stale && !!lv?.ok };
  }
  function modelBlockPresentation(cfg) {
    const saved = cfg.modelSelection || { mode: 'inherit' }, draft = state.codex.modelDraft || {};
    const sel = { mode: draft.mode ?? saved.mode ?? 'inherit', modelId: draft.modelId ?? saved.modelId ?? '', reasoningEffort: draft.effortId ?? saved.reasoningEffort ?? '' }, explicit = sel.mode === 'explicit', modelsOk = state.codex.models != null && state.codex.models.ok, models = modelsOk ? state.codex.models.models : [], info = explicit ? i_cxModelInfo(sel.modelId) : null;
    return { sel, explicit, modelsOk, models, info, efforts: info ? info.efforts : [] };
  }
  function searchFeedbackModel() {
    const s = state.search, view = state.view, remote = view === 'status' || view === 'files', stale = !!s.res && s.resQ !== s.q;
    return { s, view, remote, stale, hidden: view === 'settings' || !s.q, truncated: remote && s.res && !stale && !!(s.res.truncated || []).length };
  }
  function devStartModel() {
    const queue = window.ATBActions.items.plannedQueue({ state });
    return { queue, enabled: queue.length > 0, previewIds: queue.slice(0, 3).map(it => it.id), overflow: queue.length > 3 };
  }
  function refineStartModel(data = state.refine.data) {
    const candidates = data?.candidates || [];
    return { candidates, canStart: candidates.length > 0, query: String(state.search?.q || '').trim().toLowerCase() };
  }
  function holdTimelineModel(itemId) {
    const labels = { declared: '声明', answered: '已作答', resumed: '已复工', cancelled: '已作废', 'closed-done': '随完成闭环' };
    return (state.holds.events.get(itemId) || []).slice().reverse().map(e => ({ ...e, label: labels[e.kind] || e.kind }));
  }
  function attemptPresentation(record) {
    return { retryable: window.ATBActions.tasks.runRecordRetryable(record), cancelledNote: record.cancelled ? window.ATBActions.tasks.CANCELLED_NOTE_LABEL[record.cancelled.kind] || '已取消' : '', attempt: Number(record.attempt || 1) };
  }
  function modelCatalog() {
    return state.codex.models?.ok ? state.codex.models.models : [];
  }
  function inheritPresentation() {
    const inh = state.codex.inherit, i = inh?.inherit || {}, sources = i.sources || {}, labels = window.ATBActions.dispatch.CX_SOURCE_LABEL;
    return { inh, i, loaded: !!inh, resolved: !!i.modelId, missing: (i.unresolved || []).join('、') || '模型', modelSource: labels[sources.model] || sources.model || '未知', effortSource: labels[sources.reasoningEffort] || '未设置' };
  }
  function runDetailPresentation(run) {
    return { canResume: (run.phase === 'blocked' || run.phase === 'interrupted') && !!run.threadId, canRetry: ['failed', 'blocked', 'interrupted', 'reported'].includes(run.phase) };
  }
  function confirmAttrOf(path) {
    return confirmSide.attr instanceof Map ? confirmSide.attr.get(path) || null : null;
  }
  function restoreModule(name, snap) {
    const modules = { oncall: window.pkg_ATBOncall, marketing: window.pkg_ATBMarketing, release: window.pkg_ATBRelease, build: window.pkg_ATBBuild };
    return modules[name]?.restoreView?.(snap);
  }
  function dispatchConfiguration() {
    const cfg = state.codex.settings?.codex || {};
    return { ...cfg, timeoutMin: cfg.timeoutMin ?? 60, retries: cfg.retries ?? 2 };
  }

  function navigationQuery() {
    const params = new URLSearchParams();
    if (state.project)
      params.set('project', state.project);
    if (state.view !== 'status')
      params.set('view', state.view);
    return params.toString();
  }
  function projectSelectionModel() {
    const list = [...state.projects];
    if (state.project && !list.includes(state.project))
      list.unshift(state.project);
    return { list, loading: state.projectsState === 'loading', error: state.projectsState === 'error' };
  }
  async function refreshConfirms(force = false) {
    if (!state.batch?.open)
      return;
    await window.ATBActions.confirms.refreshConfirmList(confirmComponents(), { force });
  }
  function globalRowPresentation(task) {
    const { kind, inferred } = window.ATBActions.tasks.globalTaskKind(task);
    const label = window.ATBActions.tasks.GLOBAL_KIND_LABEL[kind] || '未知类型';
    const raw = task?.kind;
    return { kind, inferred, label, unknown: kind === 'unknown', rawLabel: raw == null || raw === '' ? '缺失' : `原始值 ${raw}`, documentTask: kind === 'summary' || kind === 'translate' };
  }
  function changeRequirementFilter(value) {
    const lane = window.ATBActions.board.setReqFilter({ state }, value);
    if (!lane) return;
    renderBoard();
    window.ATBActions.board.saveViewSnapshot({ state });
    return lane;
  }
  function changeRequirementSort(value) {
    window.ATBActions.board.setReqSort({ state }, value);
    return poll();
  }
  function taskSettingsModel(settings = state.tasks.settings) {
    return { loading: !!state.tasks.loading, error: state.tasks.error, autoPlan: settings?.refine?.autoPlanAfterDone === true };
  }
  function beginNewForm(type, alreadyOpen) {
    if (!canOpenNewForm() || alreadyOpen) return null;
    resetShotDraft();
    return newFormPresentation(type);
  }
  function closeProjectPanel({ focus = true } = {}) {
    hideProjectManagementPanel();
    hideRemoveConfirm();
    hideBatchRemoveConfirm();
    restoreProjectManagementFocus(focus);
  }
  function submitNew(input, options = {}) {
    return newFormActions().submit({ ...input, attachments: shotDraft().shots.slice(), targetConfirmed: newProjTargetConfirmed() }, options);
  }
  function retryTargetText(itemId, input) {
    return input.mode === 'inherit'
      ? `目标：${itemId} 新执行 · 继承项目设置（保存后影响本项后续新执行）`
      : `目标：${itemId} 新执行 · 模型 ${String(input.modelId || '').trim() || '（未填）'} / 强度 ${String(input.reasoningEffort || '').trim() || '（未填）'}`;
  }
  function normalizedTaskQuery() {
    return String(state.search?.q || '').trim().toLowerCase();
  }
  function developmentStartModel(data = state.batchData) {
    return { query: normalizedTaskQuery(), stats: data?.stats || { candidates: 0, blocked: 0 }, queue: window.ATBActions.items.plannedQueue({ state }).map(it => ({ id: it.id, title: it.title })) };
  }
  function newProjectPresentation() {
    const canCreate = newProjTargetConfirmed();
    return { phase: state.projectsState === 'loading' ? 'loading' : canCreate ? 'ready' : 'error', canCreate, project: state.project };
  }
  function projectSubmitLabel() {
    return projPanel.mode === 'import' ? '导入项目' : projPanel.preview ? '确认初始化' : '解析路径';
  }
  function projectPreviewInput(mode, pathChanged = false) {
    if (pathChanged && !projPanel.preview) return;
    resetProjectPreview(mode);
    clearProjectPreviewView(!pathChanged);
  }
  function projectScanStarted(options = {}) {
    hideBatchRemoveConfirm();
    if (!options.silent) projNotice('检测中…');
    renderProjScanBar();
    renderProjPanelList();
  }
  function confirmationControls(d) {
    const m = confirmPresentation(d), files = confirmationFilesModel(d);
    return { actionDisabled: m.busy || m.resolved, continueDisabled: m.busy || m.resolved || m.needReverify, batchDisabled: m.busy || m.resolved || !files.undetActive.length };
  }
  function layoutPresentation() {
    const l = state.layout, d = l.data || { legacy: false, modern: false, hint: '' };
    return { l, d, migrateDisabled: !d.legacy || l.busy, legacy: !!d.legacy, label: d.modern ? '已是新布局' : '无可迁移数据' };
  }
  function mainBranchLabel(branch) { return String(branch || 'main'); }

  return {
    newProjTargetConfirmed,
    projScanState,
    batchMissingPaths,
    anyBatchPending,
    operableInCurrentLane,
    selectOperable,
    deselectOperable,
    visibleItems,
    fetchDirEntries: i_fetchDirEntries,
    toggleHoldTimeline,
    toggleHoldAnswered,
    holdCardConfirmDone,
    refreshBatch,
    ensureTaskSettings,
    refreshRefine,
    refreshSummary,
    refreshTranslate,
    refreshCodex,
    openRunDetail,
    switchRunLog,
    submitProjInit,
    runProjInit,
    submitProjImport,
    submitProjForm,
    confirmRemoveProject,
    confirmBatchRemove,
    scanProjPanel,
    loadConfirmDetail,
    gotoRuns,
    openDrawer,
    closeDrawer,
    openEditPanel,
    openHoldPanel,
    openConfirmPanel,
    closeEditPanel,
    closeHoldPanel,
    closeConfirmPanel,
    setView,
    setProjBusy,
    showBatchRemoveConfirm,
    hideBatchRemoveConfirm,
    showRemoveConfirm,
    hideRemoveConfirm,
    loadItemPolicy,
    setDependencyFilter,
    saveDependencies,
    normalizeModelSelection,
    saveItemModel,
    openItemRun,
    readModelForm,
    toggleDispatch,
    saveCodexSettings,
    preflightDispatch,
    probeModel,
    stopCodex,
    moreCodexRuns,
    closeCodexDetail,
    resumeCodex,
    retryCodex,
    setModelDraft,
    updateModelEffort,
    refreshModelCatalog,
    moreRunLog,
    readRunLog,
    cxModelInfo: i_cxModelInfo,
    saveTaskSettings: i_saveTaskSettings,
    retrySettingsSection,
    migrateDataLayout,
    switchDevelopmentBranch,
    initialize,
    boot,
    initializeBoard,
    resetProjectPreview,
    resetProjectPanel,
    setSelection,
    closeBatch,
    rememberRenderSignature,
    rememberBoardSignature,
    setConfirmAttribution,
    batchConfirmAttribution,
    normalizeDrawerTab: i_normalizeDrawerTab,
    drawerDocument,
    cacheDrawerDocument,
    refreshReqDiscussions,
    setBatchMode,
    pendingQueueModel,
    runAttemptsModel,
    dependencyOptionsModel,
    codexRunsModel,
    codexCurrentModel,
    refinePanelModel,
    developPanelModel,
    globalTasksModel,
    confirmScopeModel,
    pruneImplSelection,
    prunePlanSelection,
    selectionModel,
    laneQuickModel,
    holdCardModel,
    retrySearch,
    ensureSearchForView,
    refreshAfterTransition,
    taskPaneOf,
    scheduleSearch,
    openGlobalPanel,
    closeGlobalPanel,
    setGlobalQuery,
    setGlobalFilter,
    rememberGlobalSignature,
    selectTaskPane,
    invalidateCommitStatus,
    changeProject,
    newSession,
    recopyContinuation,
    licenseAssessment,
    prepareShot,
    copyDocumentReference,
    itemPresentation,
    confirmPresentation,
    confirmationFilesModel,
    docsTaskPresentation,
    holdResumeModel,
    toggleFileWrap,
    refreshGitState,
    refreshLayoutState,
    refreshCodexPending,
    loadConfirmDiff,
    switchProjectFromPanel,
    requestRemoveProject,
    openProjectManagement,
    projectScanSummary,
    holdsRenderSignature,
    confirmationList,
    boardListExtent,
    boardRenderSignature,
    apiUrl: i_apiUrl,
    selectionControls,
    canOpenNewForm,
    requestClosePanel,
    gotoProjectTask,
    navigateFromHistory,
    navigateViewEvent,
    confirmTaskElapsedText,
    confirmTaskModel,
    confirmReasonModel,
    confirmResumeModel,
    clipboardImages,
    shotDraft,
    setShotBusy,
    resetShotDraft,
    addShot,
    removeShot,
    shotControls,
    gitWorkflowModel,
    workspaceEntriesModel,
    boardCountHint,
    confirmationRenderSignature,
    holdProgressModel,
    discussionPresentation,
    globalRenderModel,
    newFormPresentation,
    docContextAvailable,
    batchSettingsModel,
    batchResultPresentation,
    resetModulesForProject,
    openBuildRelease,
    openDocumentHit,
    openDiscussion,
    retryConfiguration,
    retryCommitStatus,
    toggleCommitStatus,
    recopyRefinePrompt,
    verificationModel,
    modelBlockPresentation,
    searchFeedbackModel,
    devStartModel,
    refineStartModel,
    holdTimelineModel,
    attemptPresentation,
    modelCatalog,
    inheritPresentation,
    runDetailPresentation,
    confirmAttrOf,
    restoreModule,
    dispatchConfiguration,
    navigationQuery,
    projectSelectionModel,
    refreshConfirms,
    globalRowPresentation,
    changeRequirementFilter,
    changeRequirementSort,
    taskSettingsModel,
    beginNewForm,
    closeProjectPanel,
    submitNew,
    retryTargetText,
    normalizedTaskQuery,
    developmentStartModel,
    newProjectPresentation,
    projectSubmitLabel,
    projectPreviewInput,
    projectScanStarted,
    confirmationControls,
    layoutPresentation,
    mainBranchLabel
  };
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_appActions = { SEARCH_DEBOUNCE_MS: f_SEARCH_DEBOUNCE_MS, REFINE_PARALLEL_LIMIT: f_REFINE_PARALLEL_LIMIT, REQ_DONE_LIST_LIMIT: f_REQ_DONE_LIST_LIMIT, createState: f_createState, createAppActions: f_createAppActions };
