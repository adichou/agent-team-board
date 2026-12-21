// View–Action 架构：action 是 View 与 API 的连接层，运行在前端。
// View 调用 action 时传入界面组件的引用（状态容器、界面元素与渲染回调）；action 感知并
// 修改组件状态、经自身通道调用 API——不组装 DOM 结构（布局与 DOM 映射归 View）。
// 组件引用全部由调用方传入；API 通道由 action 层自带（actions/http.mjs），无须外部提供。

import { i_fetchApi } from './http.mjs';
// REQ-20261217-001 SPEC-03：模块间互调改具名导入，不再经 window.ATBActions 全局。
import { i_itemsActions } from './items.mjs';
import { i_tasksActions } from './tasks.mjs';

// REQ-20261217-001 SPEC-03：经典脚本构建模块（build.js 挂载的 window.pkg_ATBBuild）句柄改为
// 装配期注入——ES 模块不能 import 经典脚本，也不允许再经页面全局消费。build.js 挂载完成后，
// View 装配层（app.js）调用 wireBuildView 注入句柄；注入前后的 optional chaining 行为与原先
// 直读 window.pkg_ATBBuild 等价（未注入即 undefined，跳过构建模块联动）。
let buildView = null;
function f_wireBuildView(handle) {
  buildView = handle || null;
}

// ---------- 看板域常量与档位派生（REQ-20260906-013 / REQ-20260908-010 / BUG-20260907-016） ----------

// 六档派生分类（REQ-20261215-003）：状态机为 submitted → accepted → planned → in-progress →
// merged → done，列只是分组视图——in-progress 一律归 developing（开发中；已上报未合入不再单列
// 「待测试」档，上报只是条目信息），merged（已合入）与其他状态原样；第四行筛选条由该派生分类
// 派生六档（无「全部」）。
const f_LANES = ['submitted', 'accepted', 'planned', 'developing', 'merged', 'done'];
const f_LANE_LABEL = {
  submitted: '待接受', accepted: '已接受', planned: '已计划', developing: '开发中', merged: '已合入', done: '已完成',
};
// 档位悬停提示文案（列表行 chip / picked 行 title 与详情抽屉状态字段共用）
const f_LANE_HINT = {
  submitted: '新条目，等待人工接受',
  accepted: '已接受，可在详情页「移入计划」排入开发计划',
  planned: '已排入开发计划，开发启动后最旧优先处理',
  developing: 'Agent 开发中（含已上报未合回）',
  merged: '代码已合回 dev，等待随版本发布；只能随发布自动完成或取消合入',
  done: '已人工确认完成',
};
const f_REQ_FILTERS = f_LANES.map((lane) => ({ key: lane, label: f_LANE_LABEL[lane] }));
// 默认筛选档（BUG-20261102-001 起切换项目隔离重置共用真源）：与 REQ_FILTERS 首档同源
// （「待接受」；app.mjs createState 初值同此口径）。
export const i_REQ_FILTER_DEFAULT = f_LANES[0];
// REQ-20261211-009 SPEC-02：提交状态只在用得到的档位拉取——「已完成」「已合入」两档的卡片
// 要显示「未提交」标记；其余档位（待接受 / 已接受 / 已计划 / 开发中）不拉。档位点击的立即
// 拉取（app.mjs changeRequirementFilter）与本表同源判断。
const f_COMMIT_LANES = ['done', 'merged'];
function f_laneOf(it) {
  // REQ-20261215-003 SPEC-10：已上报未合入的条目就是开发中（不再按 agentCompletedAt 分流到
  // 待测试档）；merged（已合入）与 submitted / accepted / planned / done 原样成档。
  if (it.status === 'in-progress') return 'developing';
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
//   state          状态容器（project / reqSort / board / boardJson / drawer / projectRemoved）
//   onConnection?(online) 连接状态展示回调（action 不访问元素）
//   renderBoard()  View 渲染回调（数据变化时由 action 驱动）
//   onNewItem?(board)   新条目基线登记回调（可选）
//   refreshDrawer?()    详情抽屉刷新回调（可选，仅抽屉打开时驱动）
// 返回 { changed, board } | { stale: true }（项目已切换）| { offline: true }（请求失败）
//   | { projectRemoved: true }（当前深链项目已被移出，BUG-20261211-003）。
async function f_fetchBoard(components) {
  const { state } = components;
  const project = state.project;
  try {
    const board = await f_loadBoard(components);
    if (state.project !== project) return { stale: true };
    components.onConnection?.(true);
    // BUG-20261211-003：被拒后恢复读取（重新导入 / 刷新重试成功）即清移出态并强制重渲染，
    // 提示卡退场、条目列表恢复——不依赖签名变化（移出期间 boardJson 未更新，正常也会判变更）。
    const wasRemoved = state.projectRemoved === true;
    const signature = JSON.stringify(board, (key, value) => (key === 'generatedAt' ? undefined : value));
    const changed = signature !== state.boardJson || wasRemoved;
    if (changed) {
      state.projectRemoved = false;
      state.board = board;
      state.boardJson = signature;
      if (components.onNewItem) components.onNewItem(board);
      components.renderBoard();
      if (state.drawer?.id && components.refreshDrawer) components.refreshDrawer();
    }
    return { changed, board };
  } catch (e) {
    if (state.project !== project) return { stale: true };
    // BUG-20261211-003：已移出项目统一拒绝（400 + projectRemoved 标记，文案兜底按「移出」判断）——
    // 服务可达，连接点保持在线；置移出态并渲染提示卡，不按离线处理、不弹错误 toast。
    if (e?.projectRemoved === true || /移出/.test(String(e?.message || ''))) {
      state.projectRemoved = true;
      components.onConnection?.(true);
      components.renderBoard?.();
      return { projectRemoved: true };
    }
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

// 快照落盘（单一写者）：各交互挂点（切模块/筛选/抽屉/页签/搜索/任务页签等）
// 经 View 即时调用；项目切换收口（switchProject）亦经此以重置后的默认态覆盖新项目快照。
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
    // REQ-20260913-001：构建模块浏览态（子页签 / 选中版本 / 当前分支）
    build: buildView?.snapshot?.() || null,
  };
}

// REQ-20261007-001：主页面board交互流程，View 注入输入收集与展示回调。
function f_createBoardInteractionActions(components) {
  const {
    VIEWS = ['status','build','runs','commands','settings'],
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
    pollScheduledReleaseReminder, // REQ-20261210-013：定时发布轮询提醒（经 application 实例通道转发）
    refreshHolds,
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
  // BUG-20261202-003：周期触发的轮询带在途保护——上一轮（列表及其后的待确认 / 提交状态
  // 等串行请求）没结束前跳过本次触发，接口变慢时请求不再每 2 秒叠加一层。
  // REQ-20261208-006：轮询用页面原生 setInterval 注册——界面测试的时间统一由 Playwright
  // page.clock（统一入口预装）控制，lite-browser-timer 门面在 ATB 退役，页面代码不再导入它。
  // REQ-20261211-009 SPEC-03 / SPEC-03a：主刷新链与顶栏徽标拆成两条独立节拍——离开需求
  // 模块时主刷新完全停拍（tickPoll 按当前模块短路，切走瞬间在途的一轮照常落地、不再续轮），
  // 徽标在任何模块都按自己的 2 秒节拍继续；startPolling 同时启动两条节拍，stopPolling 同时
  // 停止（离开页面场景，两条都不再触发）。
  let pollTimer = null;
  let pendingTimer = null;
  let polling = false;
  let pendingPolling = false;
  let lightStartedAt = 0;
  function startPolling() {
    if (pollTimer === null) pollTimer = setInterval(tickPoll, 2000);
    if (pendingTimer === null) pendingTimer = setInterval(tickPendingBadge, 2000);
  }
  // BUG-20261212-006（人工口径 A 轻量刷新）：停在非需求模块时，同一个 2 秒节拍改为只刷新
  // 「当前页签 / 开着的全局面板自己的数据」——主刷新链（看板列表 / 待人工决策 / 提交状态）
  // 照旧完全停拍，本拍不产生任何主链请求。各面板自带签名剪枝，数据没变化不重绘。
  // 与主刷新链分开设在途保护：上一拍的页签请求满一个节拍（2 秒）仍未返回时跳过本拍，接口
  // 变慢时请求不叠加；正常速度下（上一拍早已返回）每拍照常刷新。
  async function lightPoll() {
    if (state.view === 'runs') {
      // 与主刷新链在任务模块内的面板分派同一口径（poll 内同序）
      if (state.batch.mode === 'summary') await refreshSummary();
      else if (state.batch.mode === 'translate') await refreshTranslate();
      else await refreshBatch();
    }
    if (state.global.open) {
      await refreshGlobal();
      await refreshCronTasks?.();
    }
  }
  function tickPoll() {
    if (state.view !== 'status') { // SPEC-03：非需求模块主刷新完全停止，本拍不产生任何主链请求
      if (lightStartedAt && Date.now() - lightStartedAt < 2000) return; // 在途且未满一个节拍：本拍跳过
      lightStartedAt = Date.now();
      return lightPoll().finally(() => { lightStartedAt = 0; });
    }
    if (polling) return; // 在途：本次触发跳过，下一拍再看
    polling = true;
    return poll().finally(() => { polling = false; }); // 返回本轮 promise：推进方（测试门面）可等到刷新结束
  }
  function tickPendingBadge() {
    if (pendingPolling) return; // 徽标请求的在途保护，与主刷新链互不牵制
    pendingPolling = true;
    return pollPendingBadge().finally(() => { pendingPolling = false; });
  }
  function stopPolling() {
    if (pollTimer !== null) { clearInterval(pollTimer); pollTimer = null; }
    if (pendingTimer !== null) { clearInterval(pendingTimer); pendingTimer = null; }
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
    s.panelSuppressed = false; // REQ-20261207-002：清词后面板关闭且解除全局面板互斥抑制
    clearSearchInput();
    syncSearchClearBtn();
    i_boardActions.saveViewSnapshot({ state }); // REQ-20260910-001：清空后的空关键词进入快照
    if (state.view === 'build') buildView?.setQuery(''); // 构建模块命中源复位（列表本就不随搜索收窄）
    renderSearchHits();
    renderBoard();
  }

  async function runSearch() {
    const q = f_normalizeSearchQuery(readSearchQuery());
    const s = state.search;
    s.q = q;
    s.error = null; // 新一轮搜索开始：上一次失败说明不再保留（重试成功的口径一致）
    s.panelSuppressed = false; // REQ-20261207-002：新一轮搜索即打开结果面板并解除全局面板互斥抑制
    syncSearchClearBtn();
    i_boardActions.saveViewSnapshot({ state }); // REQ-20260910-001：关键词落定即进入快照（结果不进快照，恢复后按模块重新解释）
    // REQ-20261207-002：任务 / 构建为前端命中（不发 API），命中只进右侧结果面板，模块列表保持全量
    if (state.view === 'build') {
      buildView?.setQuery(q);
      renderSearchHits();
      return;
    }
    if (state.view === 'runs') {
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
      const res = await i_itemsActions.searchItems({ state }, q);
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
      const result = await i_boardActions.fetchBoard({
        state,
        onConnection: markConnection,
        renderBoard,
        onNewItem: detectNewItem,
        refreshDrawer,
      });
      if (result.offline || result.stale) return;
      // BUG-20261211-003：移出态轮询静默收敛——提示卡已呈现，本轮不再下发其余轮询链请求
      //（下游接口对已移出项目同样拒绝，继续下发只会得到一串失败）。
      if (result.projectRemoved) return;
      const b = result.board;
      // 批量开发抽屉随主轮询刷新（签名无变化不重渲染）
      if (state.batch.open && state.batch.mode === 'summary') await refreshSummary(); // REQ-20260921-008：AI 总结面板
      if (state.batch.open && state.batch.mode === 'translate') await refreshTranslate(); // REQ-20260921-012：AI 翻译面板
      // BUG-20261212-006：定时任务页签的数据在链尾由 refreshCronTasks 统一拉取，这里不重复请求
      else if (state.batch.open && state.batch.mode !== 'cron') await refreshBatch();
      // REQ-202611-007：待人工确认聚合区随主轮询刷新（独立请求；失败保留上次数据并显示错误条 + 重试）
      if (b?.initialized) await refreshHolds();
      // BUG-20260910-014（REQ-20260911-010 换源保留）：提交状态随主轮询刷新
      // （独立请求 /api/commit/item-status，源为 REQ-20260911-009 索引；失败保留上次数据并
      // 提示重试，不伪装成未提交）。REQ-20261211-009 SPEC-02：只在用得到的档位拉取——
      // 「已完成 / 待测试」两档的卡片才有「未提交」标记，其余档位不请求；切到两档的立即
      // 拉取在 changeRequirementFilter（app.mjs），离开两档不清空已拿到的数据。
      // BUG-20261220-019：轮询取数标 background（poll=1 查询参数）——服务端对后台请求的
      // 失效重建限频，连续失效（每拍之间都有新提交）不再逐拍全量重扫；用户主动刷新
      // （切档立即拉取等）不带标记、即时重建。
      if (b?.initialized && f_COMMIT_LANES.includes(state.reqFilter)) await refreshCommitStatus({ background: true });
      // BUG-20260910-004：全局任务面板随主轮询刷新（面板打开才拉取；内部签名剪枝；新任务出现 / 收尾移出自动反映）
      if (state.global.open) await refreshGlobal();
      // REQ-20261030-001：定时任务随主轮询刷新（任务模块页 / 全局面板在途时拉取；签名剪枝；
      // 运行中提示、结果区、任务行徽标随数据变化重绘）
      if (b?.initialized && (state.view === 'runs' || state.global.open)) await refreshCronTasks?.();
      // REQ-20261210-013：定时发布提醒随主轮询检测——看板外启动的 AI 分析 / AI 开发运行在途且
      // 存在未发布定时发布计划时弹提醒（同一（计划, 运行）只弹一次的记录归定时发布域 action；
      // 查询失败静默跳过，不阻塞轮询链）。经 components 回调走 application 实例通道——
      // window.ATBActions.application 是工厂对象，其上无 scheduledRelease getter（getter 在
      // createApplicationActions 返回的实例上），直接取恒 undefined 会被 optional chaining 静默跳过。
      await pollScheduledReleaseReminder?.();
    } catch {
      if (state.project !== project) return;
      markConnection(false);
    }
  }

  // REQ-20261211-009 SPEC-03a：顶栏「模型配置待处理」徽标的独立刷新通道——从主刷新链拆出
  // （原 poll 链尾请求），单独每 2 秒一拍、任何模块都不停；主刷新被挂起 / 停拍时它照常走。
  // 圆点跟随实际进行的刷新：需求模块由主刷新链驱动（这里不动它，不抢离线判定的口径），
  // 其他模块由本通道驱动（成功点亮，失败由下一次拍自然接手；请求失败本身静默，与拆分前
  // 「徽标保持上次状态」的口径一致）。
  async function pollPendingBadge() {
    const project = state.project;
    try {
      const pendingChanged = await refreshCodexPending();
      if (state.project !== project) return;
      if (state.view !== 'status') markConnection(true);
      if (pendingChanged && state.batch.open && state.batch.mode === 'codex') renderBatchDrawer();
    } catch {
      if (state.project === project && state.view !== 'status') markConnection(false);
    }
  }

  // REQ-20261211-009 SPEC-03：从其他模块切回需求模块时立即拉一次列表——只拉看板列表本身
  //（fetchBoard 自带签名比对 / 渲染 / 连接标记 / 项目切换防串与离线降级），待人工确认、
  // 提交状态与徽标仍按各自节拍恢复；拉取返回前列表继续显示离开前的数据（无空白、无加载提示）。
  // 失败由 f_fetchBoard 按既有离线口径处理（圆点空心，下一拍重试）。
  function refreshBoardOnStatusEnter() {
    return i_boardActions.fetchBoard({
      state,
      onConnection: markConnection,
      renderBoard,
      onNewItem: detectNewItem,
      refreshDrawer,
    });
  }

  async function applyViewSnapshot(snap) {
    if (!snap) return { view: 'status', search: false };
    if (i_boardActions.reqFilterValid(snap.reqFilter)) {
      state.reqFilter = snap.reqFilter;
      if (state.board?.initialized) renderBoard(); // 首轮 poll 已按默认档渲染，此处按恢复档重绘 chips 与列表
    }
    const searchQ = i_boardActions.snapshotSearchQ(snap);
    if (searchQ) {
      state.search.q = searchQ;
      restoreSearchInput(searchQ);
      syncSearchClearBtn(); // REQ-20260910-009：恢复关键词后清除按钮同步可见
    }
    // REQ-20260911-010：批量 Commit 面板已回退——batchMode 不再接受 'commit'（存量快照静默忽略）
    // REQ-20261210-011：AI 测试页签已下线——快照里的存量 'test' 模式不再接受，恢复后按归一口径落 AI 开发
    // BUG-20261212-006：加入 cron——停在「定时任务」页签刷新页面后回到该页签并立即取数
    if (['refine', 'develop', 'codex', 'summary', 'translate', 'cron'].includes(snap.batchMode)) state.batch.mode = snap.batchMode; // codex 为存量深链保留；summary 为 REQ-20260921-008 AI 总结；translate 为 REQ-20260921-012 AI 翻译
    if (TASK_PANES.some((p) => p.key === snap.batchPane)) state.batch.pane = snap.batchPane;
    if (TASK_PANES.some((p) => p.key === snap.refinePane)) state.refine.pane = snap.refinePane;
    // REQ-20260910-003：全局总览筛选档恢复（非法值回落「全部」）
    if (i_tasksActions.GLOBAL_STATUS_FILTERS.some((f) => f.key === snap.globalStatus)) state.global.statusFilter = snap.globalStatus;
    if (i_tasksActions.GLOBAL_KIND_FILTERS.some((f) => f.key === snap.globalKind)) state.global.kindFilter = snap.globalKind;
    // BUG-20260910-004：面板独立搜索词恢复（面板不自动打开；重开面板时词与筛选档就位）
    if (typeof snap.globalQ === 'string') {
      state.global.q = snap.globalQ;
      restoreGlobalSearchInput(snap.globalQ);
    }
    // REQ-20260913-001：构建模块浏览态——暂存待 enter 时数据到位后落位（版本已删则回落列表）
    if (snap.build && typeof snap.build === 'object') restoreModule('build', snap.build);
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

  return { applyViewSnapshot, clearSearch, runSearch, poll, startPolling, stopPolling, pollPendingBadge, refreshBoardOnStatusEnter };
}

// 模块搜索与输入展示共用去空白口径。
function f_normalizeSearchQuery(value) { return String(value || '').trim(); }

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_boardActions = { LANES: f_LANES, LANE_LABEL: f_LANE_LABEL, LANE_HINT: f_LANE_HINT, REQ_FILTERS: f_REQ_FILTERS, REQ_FILTER_DEFAULT: i_REQ_FILTER_DEFAULT, COMMIT_LANES: f_COMMIT_LANES, laneOf: f_laneOf, filterBoardItems: f_filterBoardItems, laneCounts: f_laneCounts, setReqFilter: f_setReqFilter, reqFilterValid: f_reqFilterValid, snapshotSearchQ: f_snapshotSearchQ, REQ_SORTS: f_REQ_SORTS, REQ_SORT_DEFAULT: f_REQ_SORT_DEFAULT, isReqSortKey: f_isReqSortKey, setReqSort: f_setReqSort, loadReqSort: f_loadReqSort, loadBoard: f_loadBoard, fetchBoard: f_fetchBoard, registerItemBaseline: f_registerItemBaseline, VIEW_SNAPSHOT_VERSION: f_VIEW_SNAPSHOT_VERSION, viewSnapshotStorageKey: f_viewSnapshotStorageKey, readViewSnapshot: f_readViewSnapshot, writeViewSnapshot: f_writeViewSnapshot, saveViewSnapshot: i_saveViewSnapshot, buildViewSnapshot: f_buildViewSnapshot, createBoardInteractionActions: f_createBoardInteractionActions, normalizeSearchQuery: f_normalizeSearchQuery, wireBuildView: f_wireBuildView };
