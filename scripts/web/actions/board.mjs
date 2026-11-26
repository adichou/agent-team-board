// View–Action 架构：action 是 View 与 API 的连接层，运行在前端。
// View 调用 action 时传入界面组件的引用（状态容器、界面元素与渲染回调）；action 感知并
// 修改组件状态、经自身通道调用 API——不组装 DOM 结构（布局与 DOM 映射归 View）。
// 组件引用全部由调用方传入；API 通道由 action 层自带（actions/http.mjs），无须外部提供。

import { i_fetchApi } from './http.mjs';
import { setInterval, clearInterval } from 'litenvi-node/lite-browser-timer.mjs';

// ---------- 看板域常量与档位派生（REQ-20260906-013 / REQ-20260908-010 / BUG-20260907-016） ----------

// 六档派生分类：状态机为 submitted → accepted → planned → in-progress → done，列只是分组视图——
// in-progress 且已上报（agentCompletedAt）归 confirming（待测试），其余 in-progress 归 developing
// （开发中），其余状态原样；第四行筛选条由该派生分类派生五档（无「全部」）。
const f_LANES = ['submitted', 'accepted', 'planned', 'developing', 'confirming', 'done'];
const f_LANE_LABEL = {
  submitted: '待接受', accepted: '已接受', planned: '已计划', developing: '开发中', confirming: '待测试', done: '已完成',
};
// 档位悬停提示文案（列表行 chip / picked 行 title 与详情抽屉状态字段共用）
const f_LANE_HINT = {
  submitted: '新条目，等待人工接受',
  accepted: '已接受，可在详情页「移入计划」排入开发计划',
  planned: '已排入开发计划，开发启动后最旧优先处理',
  developing: 'Agent 开发中（未上报）',
  confirming: 'Agent 已上报完成，等待人工测试',
  done: '已人工确认完成',
};
const f_REQ_FILTERS = f_LANES.map((lane) => ({ key: lane, label: f_LANE_LABEL[lane] }));
// 默认筛选档（BUG-20261102-001 起切换项目隔离重置共用真源）：与 REQ_FILTERS 首档同源
// （「待接受」；app.mjs createState 初值同此口径）。
export const i_REQ_FILTER_DEFAULT = f_LANES[0];
function f_laneOf(it) {
  if (it.status === 'in-progress') return it.agentCompletedAt ? 'confirming' : 'developing';
  return it.status;
}

// 档位筛选（BUG-20260907-016）：按当前档过滤条目（与搜索叠加、已完成档截断由 View 管线承接）。
function f_filterBoardItems(components, items) {
  const { state } = components;
  return items.filter((it) => f_laneOf(it) === state.reqFilter);
}

// 筛选条数据：五档 chips 计数与选中态（View 只做 HTML 映射，不重复派生口径）。
function f_laneCounts(components, items) {
  const { state } = components;
  return f_REQ_FILTERS.map(({ key, label }) => ({
    key, label,
    count: items.filter((it) => f_laneOf(it) === key).length,
    active: state.reqFilter === key,
  }));
}

// 切换筛选档：非法档位拒绝（返回 null），合法则写入状态并回传档位。
function f_setReqFilter(components, lane) {
  if (!f_reqFilterValid(lane)) return null;
  components.state.reqFilter = lane;
  return lane;
}

// 档位合法性（REQ-20260910-001 快照恢复等场景共用）：是否为 REQ_FILTERS 已定义档位。
function f_reqFilterValid(key) {
  return f_REQ_FILTERS.some(({ key: k }) => k === key);
}

// 快照搜索词恢复判定（REQ-20260910-001）：仅非空字符串有效，返回生效词或空串——
// View 据此回填输入框并标记需重发模块搜索（请求在 setView 之后由 boot 统一解释）。
function f_snapshotSearchQ(snap) {
  return typeof snap?.searchQ === 'string' && snap.searchQ ? snap.searchQ : '';
}

// ---------- 列表排序（REQ-20260908-002） ----------

// 排序键枚举与默认值：排序下沉服务端（/api/board?sort=<key> 返回已排序列表），
// 前端仅保留键枚举（下拉选项数据与偏好记忆校验），本地不再排序。
const f_REQ_SORTS = [
  ['updated-desc', '最新更新'],
  ['updated-asc', '最早更新'],
  ['created-desc', '最新创建'],
  ['created-asc', '最早创建'],
  ['id-asc', '单号'],
];
const f_REQ_SORT_DEFAULT = 'updated-desc';
function f_isReqSortKey(v) {
  return f_REQ_SORTS.some(([k]) => k === v);
}

// 切换排序键：非法值回退默认键（对齐下拉 change 行为——仍按默认键重新拉取），写入状态、
// 记忆偏好并回传生效键。偏好记忆（localStorage）为纯键值存取，由 action 直连；
// 存储不可用（隐私模式 / VM 沙箱无 localStorage）静默跳过，不阻塞排序。
const REQ_SORT_STORAGE_KEY = 'atb.req.sort';
function f_setReqSort(components, key) {
  if (!f_isReqSortKey(key)) key = f_REQ_SORT_DEFAULT;
  components.state.reqSort = key;
  try { localStorage.setItem(REQ_SORT_STORAGE_KEY, key); } catch (error) { console.debug('board：排序偏好记忆失败（存储不可用），不阻塞排序', error); }
  return key;
}

// 恢复排序偏好：读记忆并校验，非法 / 存储不可用回退默认键。
function f_loadReqSort(components) {
  try {
    const v = localStorage.getItem(REQ_SORT_STORAGE_KEY);
    if (f_isReqSortKey(v)) return v;
  } catch { return f_REQ_SORT_DEFAULT; /* localStorage 不可用（隐私模式等）：显式回退默认键 */ }
  return f_REQ_SORT_DEFAULT;
}

// ---------- 拉取数据（主轮询的看板通道） ----------

// 看板纯读：GET /api/board?sort=<当前键>，返回看板载荷（非 2xx 抛错）——不经渲染回调的
// 轻读取（用例基线 / 详情补拉），主轮询仍走 fetchBoard。排序键缺省补默认，非法键原样透传
// （服务端对未知键不排序，保持聚合基线顺序）。
function f_loadBoard(components) {
  const sort = components.state.reqSort ?? f_REQ_SORT_DEFAULT;
  return i_fetchApi(`/api/board?sort=${encodeURIComponent(sort)}`, {}, components.state.project);
}

// 拉取看板并同步到组件状态：签名比较（generatedAt 除外）决定是否驱动渲染回调。
// components 契约（界面组件引用）：
//   state          状态容器（project / reqSort / board / boardJson / drawer）
//   onConnection?(online) 连接状态展示回调（action 不访问元素）
//   renderBoard()  View 渲染回调（数据变化时由 action 驱动）
//   onNewItem?(board)   新条目基线登记回调（可选）
//   refreshDrawer?()    详情抽屉刷新回调（可选，仅抽屉打开时驱动）
// 返回 { changed, board } | { stale: true }（项目已切换）| { offline: true }（请求失败）。
async function f_fetchBoard(components) {
  const { state } = components;
  const project = state.project;
  try {
    const board = await f_loadBoard(components);
    if (state.project !== project) return { stale: true };
    components.onConnection?.(true);
    const signature = JSON.stringify(board, (key, value) => (key === 'generatedAt' ? undefined : value));
    const changed = signature !== state.boardJson;
    if (changed) {
      state.board = board;
      state.boardJson = signature;
      if (components.onNewItem) components.onNewItem(board);
      components.renderBoard();
      if (state.drawer?.id && components.refreshDrawer) components.refreshDrawer();
    }
    return { changed, board };
  } catch {
    if (state.project !== project) return { stale: true };
    components.onConnection?.(false);
    return { offline: true };
  }
}

// ---------- 看板纯规则：新条目基线登记（REQ-20260906-016 / REQ-20260908-017） ----------

// 基线登记规则：首轮播种（已有条目不算新建）、之后只增不删；仅登记不导航——何时点开
// 详情由人决定。fetchBoard 的 onNewItem 挂点经 View 注入本规则（View 留薄壳回调）。
function f_registerItemBaseline(components, board) {
  const items = board?.items || [];
  if (!components.state.knownIds) {
    components.state.knownIds = new Set(items.map((it) => it.id));
    return;
  }
  for (const it of items) components.state.knownIds.add(it.id);
}

// ---------- 看板浏览状态快照协议（REQ-20260910-001：Cmd+R 刷新回到刷新前界面） ----------

// 通道选型见条目 design.md：sessionStorage 会话级（刷新恢复、新开窗口回默认），
// 键按项目根绝对路径隔离（switchProject 按项目重置的既有先例），URL ?project=/?view=
// 深链优先于快照（REQ-20260907-004 深链能力不回归）。

const f_VIEW_SNAPSHOT_VERSION = 1;

// 快照键：按项目根绝对路径隔离
function f_viewSnapshotStorageKey(project) {
  return `atb.viewstate:${project}`;
}

// 读取 + 版本校验 + 容错：存储不可用 / JSON 损坏 / 版本不符均按无快照处理，不阻塞 boot
function f_readViewSnapshot(project) {
  if (!project) return null;
  try {
    const raw = sessionStorage.getItem(f_viewSnapshotStorageKey(project));
    if (!raw) return null;
    const snap = JSON.parse(raw);
    if (!snap || snap.v !== f_VIEW_SNAPSHOT_VERSION) return null; // 版本不符：视为无快照
    return snap;
  } catch {
    return null; // 存储不可用 / JSON 损坏：按无快照处理，不阻塞 boot
  }
}

// 写入 + 容错：存储不可用（隐私模式等）放弃记忆，不影响功能
function f_writeViewSnapshot(project, snap) {
  try {
    sessionStorage.setItem(f_viewSnapshotStorageKey(project), JSON.stringify(snap));
  } catch (error) { console.debug('board：视图快照写入失败（存储不可用），放弃记忆', error); }
}

// 快照落盘（单一写者）：各交互挂点（切模块/筛选/抽屉/页签/搜索/任务页签/目录/文件/讨论事件）
// 经 View 即时调用；项目切换收口（switchProject）亦经此以重置后的默认态覆盖新项目快照。
// 讨论模块状态经 atb:oncall-state 事件驱动（oncall.js 内部 state 不外露，同 atb:open-req 先例）。
export function i_saveViewSnapshot(components) {
  const snap = f_buildViewSnapshot(components);
  if (snap) f_writeViewSnapshot(components.state.project, snap);
}

// 快照载荷 schema：哪些浏览态进快照（README 边界：表单草稿、勾选集合、toast、列表滚动位置、
// 深浅色不进快照）。各交互挂点（切模块/筛选/抽屉/页签/搜索/任务页签/目录/文件/讨论事件）
// 经 app.js saveViewSnapshot 即时采集落盘。
function f_buildViewSnapshot(components) {
  const { state } = components;
  if (!state.project) return null;
  return {
    v: f_VIEW_SNAPSHOT_VERSION,
    view: state.view,
    reqFilter: state.reqFilter,
    searchQ: state.search.q || '',
    drawer: state.drawer.id ? { id: state.drawer.id, tab: state.drawer.tab } : null,
    batchMode: state.batch.mode,
    batchPane: state.batch.pane,
    refinePane: state.refine.pane,
    // REQ-20260910-003：全局总览筛选档（状态 / 类型）随快照恢复
    // BUG-20260910-004：面板内独立搜索词一并入快照（面板为临时层，刷新后不自动打开，重开恢复词与档位）
    globalStatus: state.global.statusFilter,
    globalKind: state.global.kindFilter,
    globalQ: state.global.q || '',
    oncall: window.pkg_ATBOncall?.snapshot?.() || null,
    // REQ-20260910-019：营销模块浏览态（页签 / 选中版本；表单草稿与未保存内容不进快照）
    marketing: window.pkg_ATBMarketing?.snapshot?.() || null,
    // REQ-20260910-029：发布模块浏览态（选中运行 / 页签 / 筛选）
    release: window.pkg_ATBRelease?.snapshot?.() || null,
    // REQ-20260913-001：构建模块浏览态（子页签 / 选中版本 / 当前分支）
    build: window.pkg_ATBBuild?.snapshot?.() || null,
    files: state.banner.layers.length ? {
      layers: state.banner.layers,
      activeFile: state.banner.activeFile,
      mdSource: !!state.banner.mdSource,
    } : null,
  };
}

// REQ-20261007-001：主页面board交互流程，View 注入输入收集与展示回调。
function f_createBoardInteractionActions(components) {
  const {
    HIDDEN_VIEWS = new Set(),
    VIEWS = ['status','oncall','build','runs','files','marketing','release','commands','settings'],
    TASK_PANES = [{key:'overview'},{key:'queue'},{key:'prompt'},{key:'records'}],
    restoreSearchInput, restoreGlobalSearchInput, restoreModule, openDrawer, activateDrawerTab,
    clearSearchInput,
    detectNewItem,
    refreshDrawer,
    markConnection,
    readSearchQuery,
    refreshBatch,
    refreshCodexPending,
    refreshCommitStatus,
    refreshGlobal,
    refreshCronTasks,
    refreshHolds,
    refreshReqDiscussions,
    refreshSummary,
    refreshTranslate,
    renderBatchDrawer,
    renderBoard,
    renderSearchHits,
    setSearchLoading,
    state,
    syncSearchClearBtn
  } = components;

  // 主轮询计时器归业务生命周期管理；重复启动与停止均幂等。
  let pollTimer = null;
  function startPolling() {
    if (pollTimer === null) pollTimer = setInterval(poll, 2000);
  }
  function stopPolling() {
    if (pollTimer === null) return;
    clearInterval(pollTimer);
    pollTimer = null;
  }

  function clearSearch() {
    const s = state.search;
    if (s.timer) { clearTimeout(s.timer); s.timer = null; }
    s.q = '';
    s.seq++; // 在途响应作废：清空后迟到的旧结果不得覆盖恢复后的模块内容
    s.res = null;
    s.resQ = '';
    s.loading = false;
    s.error = null;
    clearSearchInput();
    syncSearchClearBtn();
    window.ATBActions.board.saveViewSnapshot({ state }); // REQ-20260910-001：清空后的空关键词进入快照
    // 讨论/任务/构建为前端过滤：清空即时恢复全量
    if (state.view === 'oncall') window.pkg_ATBOncall?.setQuery('');
    if (state.view === 'build') window.pkg_ATBBuild?.setQuery('');
    // BUG-20261102-009：任务页开发批次与 AI 分析面板都在渲染时消费搜索词（REQ-20260907-004
    // 前端过滤），任一批次数据在场即重绘任务抽屉恢复全量并清对应轮询签名；此前只认
    // state.batchData，仅有分析批次时队列/记录滞留过滤前内容
    if (state.view === 'runs' && (state.batchData || state.refine.data)) {
      if (state.batchData) state.batchSig = '';
      if (state.refine.data) state.refine.sig = '';
      renderBatchDrawer();
    }
    renderSearchHits();
    renderBoard();
  }

  async function runSearch() {
    const q = f_normalizeSearchQuery(readSearchQuery());
    const s = state.search;
    s.q = q;
    s.error = null; // 新一轮搜索开始：上一次失败说明不再保留（重试成功的口径一致）
    syncSearchClearBtn();
    window.ATBActions.board.saveViewSnapshot({ state }); // REQ-20260910-001：关键词落定即进入快照（结果不进快照，恢复后按模块重新解释）
    // REQ-20260907-004：讨论按标题/编号前端过滤；任务按编号/标题/执行器前端过滤，不发 API；
    // REQ-20260913-001：构建按版本名 / 单号前端过滤，不发 API
    if (state.view === 'oncall') {
      window.pkg_ATBOncall?.setQuery(q);
      renderSearchHits();
      return;
    }
    if (state.view === 'build') {
      window.pkg_ATBBuild?.setQuery(q);
      renderSearchHits();
      return;
    }
    if (state.view === 'runs') {
      // BUG-20261102-009：开发批次与 AI 分析面板都在渲染时消费搜索词（REQ-20260907-004
      // 前端过滤），任一批次数据在场即整抽屉重绘并清对应轮询签名（下一次轮询强制重绘一次，
      // 对齐开发批次既有口径）；此前只认 state.batchData，仅有分析批次时队列/记录不随搜索更新
      if (state.batchData) state.batchSig = '';
      if (state.refine.data) state.refine.sig = '';
      if (state.batchData || state.refine.data) renderBatchDrawer();
      renderSearchHits();
      return;
    }
    if (!q) {
      s.res = null;
      s.resQ = '';
      s.loading = false;
      setSearchLoading(false);
      renderSearchHits();
      renderBoard();
      return;
    }
    const seq = ++s.seq;
    s.loading = true;
    setSearchLoading(true);
    renderSearchHits(); // 反馈条先进入「正在搜索」，旧结果保留并标注为旧结果
    try {
      // 搜索请求归 action（三路命中载荷收敛归 View 状态）；失败文案两种通道同口径
      const res = await window.ATBActions.items.searchItems({ state }, q);
      if (s.seq !== seq) return; // 竞态防护：旧响应不覆盖新输入
      s.res = res;
      s.resQ = q; // 结果对应的关键词：加载 / 切模块期间据此判断是否为旧结果
      s.loading = false;
      setSearchLoading(false);
      renderSearchHits();
      renderBoard();
    } catch (e) {
      if (s.seq !== seq) return;
      s.loading = false;
      s.error = e.message; // REQ-20260910-009：失败持久显示在反馈条内（含重试入口），关键词保留
      setSearchLoading(false);
      renderSearchHits();
    }
  }

  async function poll() {
    const project = state.project;
    try {
      // 拉取委托 action（fetchBoard）：连接标记 / 签名比对（generatedAt 除外）/ 渲染回调由 action 驱动
      const result = await window.ATBActions.board.fetchBoard({
        state,
        onConnection: markConnection,
        renderBoard,
        onNewItem: detectNewItem,
        refreshDrawer,
      });
      if (result.offline || result.stale) return;
      const b = result.board;
      // 批量开发抽屉随主轮询刷新（签名无变化不重渲染）
      if (state.batch.open && state.batch.mode === 'summary') await refreshSummary(); // REQ-20260921-008：AI 总结面板
      if (state.batch.open && state.batch.mode === 'translate') await refreshTranslate(); // REQ-20260921-012：AI 翻译面板
      else if (state.batch.open) await refreshBatch();
      // REQ-20260911-007：待人工确认聚合区随主轮询刷新（独立请求；失败保留上次数据并显示错误条 + 重试）
      if (b?.initialized) await refreshHolds();
      // BUG-20260910-014（REQ-20260911-010 换源保留）：已完成条目提交状态随主轮询刷新
      // （独立请求 /api/commit/item-status，源为 REQ-20260911-009 索引；失败保留上次数据并
      // 提示重试，不伪装成未提交）；仅初始化项目拉取
      if (b?.initialized) await refreshCommitStatus();
      // BUG-20260910-004：全局任务面板随主轮询刷新（面板打开才拉取；内部签名剪枝；新任务出现 / 收尾移出自动反映）
      if (state.global.open) await refreshGlobal();
      // REQ-20261030-001：定时任务随主轮询刷新（任务模块页 / 全局面板在途时拉取；签名剪枝；
      // 运行中提示、结果区、任务行徽标随数据变化重绘）
      if (b?.initialized && (state.view === 'runs' || state.global.open)) await refreshCronTasks?.();
      // REQ-20260907-001：Oncall 咨询视图随主轮询刷新（内部按签名去重；codex 回传后状态自动流转）
      if (state.view === 'oncall') await window.pkg_ATBOncall?.poll(project);
      // REQ-20260908-022：需求抽屉「需求讨论」区块随主轮询刷新（讨论状态不在 /api/board 响应内）；
      // REQ-20260909-013：讨论模块暂隐藏——隐藏态不发起讨论相关请求（机制保留待恢复）
      if (!HIDDEN_VIEWS.has('oncall') && state.drawer.id && state.drawer.item?.type === 'requirement') await refreshReqDiscussions();
      // REQ-20260909-003：文档讨论区块随主轮询刷新（内部按签名去重；发布标记出现后自动展示纪要与草稿）；
      // REQ-20260909-013：同上，隐藏态不发起 /api/req-disc 请求
      if (!HIDDEN_VIEWS.has('oncall') && state.drawer.id && state.drawer.item?.type === 'requirement') await window.pkg_ATBReqDisc?.refresh();
      // REQ-20260906-024：待处理记录随主轮询刷新（顶栏徽标 + 卡片标记 + Codex 面板待处理区）
      const pendingChanged = await refreshCodexPending();
      if (pendingChanged && state.batch.open && state.batch.mode === 'codex') renderBatchDrawer();
    } catch {
      if (state.project !== project) return;
      markConnection(false);
    }
  }

  async function applyViewSnapshot(snap) {
    if (!snap) return { view: 'status', search: false };
    if (window.ATBActions.board.reqFilterValid(snap.reqFilter)) {
      state.reqFilter = snap.reqFilter;
      if (state.board?.initialized) renderBoard(); // 首轮 poll 已按默认档渲染，此处按恢复档重绘 chips 与列表
    }
    const searchQ = window.ATBActions.board.snapshotSearchQ(snap);
    if (searchQ) {
      state.search.q = searchQ;
      restoreSearchInput(searchQ);
      syncSearchClearBtn(); // REQ-20260910-009：恢复关键词后清除按钮同步可见
    }
    // REQ-20260911-010：批量 Commit 面板已回退——batchMode 不再接受 'commit'（存量快照静默忽略）
    if (['refine', 'develop', 'codex', 'summary', 'translate'].includes(snap.batchMode)) state.batch.mode = snap.batchMode; // codex 为存量深链保留；summary 为 REQ-20260921-008 AI 总结；translate 为 REQ-20260921-012 AI 翻译
    if (TASK_PANES.some((p) => p.key === snap.batchPane)) state.batch.pane = snap.batchPane;
    if (TASK_PANES.some((p) => p.key === snap.refinePane)) state.refine.pane = snap.refinePane;
    // REQ-20260910-003：全局总览筛选档恢复（非法值回落「全部」）
    if (window.ATBActions.tasks.GLOBAL_STATUS_FILTERS.some((f) => f.key === snap.globalStatus)) state.global.statusFilter = snap.globalStatus;
    if (window.ATBActions.tasks.GLOBAL_KIND_FILTERS.some((f) => f.key === snap.globalKind)) state.global.kindFilter = snap.globalKind;
    // BUG-20260910-004：面板独立搜索词恢复（面板不自动打开；重开面板时词与筛选档就位）
    if (typeof snap.globalQ === 'string') {
      state.global.q = snap.globalQ;
      restoreGlobalSearchInput(snap.globalQ);
    }
    // 讨论模块：委托 oncall.js 落位（filter/详情/页签）；讨论已删时其内部静默回列表
    // REQ-20260909-013：讨论模块暂隐藏——跳过其快照落位（不发起讨论内部请求；恢复后照常恢复）
    if (!HIDDEN_VIEWS.has('oncall') && snap.oncall && typeof snap.oncall === 'object') await restoreModule('oncall', snap.oncall);
    // REQ-20260910-019：营销模块浏览态（页签 / 选中版本）——暂存待 enter 时数据到位后落位
    if (snap.marketing && typeof snap.marketing === 'object') restoreModule('marketing', snap.marketing);
    // REQ-20260910-029：发布模块浏览态——暂存待 enter 时数据到位后落位（运行已删则回落列表）
    if (snap.release && typeof snap.release === 'object') restoreModule('release', snap.release);
    // REQ-20260913-001：构建模块浏览态——暂存待 enter 时数据到位后落位（版本已删则回落列表）
    if (snap.build && typeof snap.build === 'object') restoreModule('build', snap.build);
    // 文件模块：层栈与当前文件暂存，initFileBoard 首次初始化时逐层展开消费（失效逐层回落）
    // REQ-20260909-013：文件模块暂隐藏——跳过其快照层栈落位（隐藏期间不初始化文件横幅；恢复后照常）
    if (!HIDDEN_VIEWS.has('files') && snap.files && Array.isArray(snap.files.layers) && snap.files.layers.length) {
      const layers = snap.files.layers.filter((p) => typeof p === 'string');
      if (layers.length) {
        state.banner.restoredLayers = layers;
        state.banner.restoredFile = typeof snap.files.activeFile === 'string' ? snap.files.activeFile : null;
        if (state.banner.restoredFile) state.banner.mdSource = !!snap.files.mdSource; // md 渲染/源码态随快照
      }
    }
    // 需求抽屉：条目仍存活才重开（刷新间隙被删 → 静默保持空态，不触发 refreshDrawer 的报错 toast）；
    // 页签失效（文档被删）由 activateDrawerTab 内 drawerTabValid 回落「基本信息」
    if (snap.drawer && typeof snap.drawer.id === 'string'
      && (state.board?.items || []).some((it) => it.id === snap.drawer.id)) {
      await openDrawer(snap.drawer.id);
      if (state.drawer.id === snap.drawer.id && typeof snap.drawer.tab === 'string') {
        activateDrawerTab(snap.drawer.tab);
      }
    }
    // BUG-20260910-004：旧快照 view='global'（全局曾是主视图）保留原样交 boot setView 收敛为打开面板
    return { view: VIEWS.includes(snap.view) || snap.view === 'global' ? snap.view : 'status', search: !!searchQ };
  }

  return { applyViewSnapshot, clearSearch, runSearch, poll, startPolling, stopPolling };
}

// 模块搜索与输入展示共用去空白口径。
function f_normalizeSearchQuery(value) { return String(value || '').trim(); }

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_boardActions = { LANES: f_LANES, LANE_LABEL: f_LANE_LABEL, LANE_HINT: f_LANE_HINT, REQ_FILTERS: f_REQ_FILTERS, REQ_FILTER_DEFAULT: i_REQ_FILTER_DEFAULT, laneOf: f_laneOf, filterBoardItems: f_filterBoardItems, laneCounts: f_laneCounts, setReqFilter: f_setReqFilter, reqFilterValid: f_reqFilterValid, snapshotSearchQ: f_snapshotSearchQ, REQ_SORTS: f_REQ_SORTS, REQ_SORT_DEFAULT: f_REQ_SORT_DEFAULT, isReqSortKey: f_isReqSortKey, setReqSort: f_setReqSort, loadReqSort: f_loadReqSort, loadBoard: f_loadBoard, fetchBoard: f_fetchBoard, registerItemBaseline: f_registerItemBaseline, VIEW_SNAPSHOT_VERSION: f_VIEW_SNAPSHOT_VERSION, viewSnapshotStorageKey: f_viewSnapshotStorageKey, readViewSnapshot: f_readViewSnapshot, writeViewSnapshot: f_writeViewSnapshot, saveViewSnapshot: i_saveViewSnapshot, buildViewSnapshot: f_buildViewSnapshot, createBoardInteractionActions: f_createBoardInteractionActions, normalizeSearchQuery: f_normalizeSearchQuery };
