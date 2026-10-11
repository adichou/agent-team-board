// View–Action 架构：action 是 View 与 API 的连接层，运行在前端。
// View 调用 action 时传入界面组件的引用（状态容器、界面元素与渲染回调）；action 感知并
// 修改组件状态、经自身通道调用 API——不组装 DOM 结构（布局与 DOM 映射归 View）。
// 组件引用全部由调用方传入；API 通道由 action 层自带（actions/http.mjs），无须外部提供。

import { fetchApi } from './http.mjs';

// ---------- 看板域常量与档位派生（REQ-20260906-013 / REQ-20260908-010 / BUG-20260907-016） ----------

// 六档派生分类：状态机为 submitted → accepted → planned → in-progress → done，列只是分组视图——
// in-progress 且已上报（agentCompletedAt）归 confirming（待测试），其余 in-progress 归 developing
// （开发中），其余状态原样；第四行筛选条由该派生分类派生五档（无「全部」）。
export const LANES = ['submitted', 'accepted', 'planned', 'developing', 'confirming', 'done'];
export const LANE_LABEL = {
  submitted: '待接受', accepted: '已接受', planned: '已计划', developing: '开发中', confirming: '待测试', done: '已完成',
};
// 档位悬停提示文案（列表行 chip / picked 行 title 与详情抽屉状态字段共用）
export const LANE_HINT = {
  submitted: '新条目，等待人工接受',
  accepted: '已接受，可在详情页「移入计划」排入开发计划',
  planned: '已排入开发计划，开发启动后最旧优先处理',
  developing: 'Agent 开发中（未上报）',
  confirming: 'Agent 已上报完成，等待人工测试',
  done: '已人工确认完成',
};
export const REQ_FILTERS = LANES.map((lane) => ({ key: lane, label: LANE_LABEL[lane] }));
export function laneOf(it) {
  if (it.status === 'in-progress') return it.agentCompletedAt ? 'confirming' : 'developing';
  return it.status;
}

// 档位筛选（BUG-20260907-016）：按当前档过滤条目（与搜索叠加、已完成档截断由 View 管线承接）。
export function filterBoardItems(components, items) {
  const { state } = components;
  return items.filter((it) => laneOf(it) === state.reqFilter);
}

// 筛选条数据：五档 chips 计数与选中态（View 只做 HTML 映射，不重复派生口径）。
export function laneCounts(components, items) {
  const { state } = components;
  return REQ_FILTERS.map(({ key, label }) => ({
    key, label,
    count: items.filter((it) => laneOf(it) === key).length,
    active: state.reqFilter === key,
  }));
}

// 切换筛选档：非法档位拒绝（返回 null），合法则写入状态并回传档位。
export function setReqFilter(components, lane) {
  if (!reqFilterValid(lane)) return null;
  components.state.reqFilter = lane;
  return lane;
}

// 档位合法性（REQ-20260910-001 快照恢复等场景共用）：是否为 REQ_FILTERS 已定义档位。
export function reqFilterValid(key) {
  return REQ_FILTERS.some(({ key: k }) => k === key);
}

// 快照搜索词恢复判定（REQ-20260910-001）：仅非空字符串有效，返回生效词或空串——
// View 据此回填输入框并标记需重发模块搜索（请求在 setView 之后由 boot 统一解释）。
export function snapshotSearchQ(snap) {
  return typeof snap?.searchQ === 'string' && snap.searchQ ? snap.searchQ : '';
}

// ---------- 列表排序（REQ-20260908-002） ----------

// 排序键枚举与默认值：排序下沉服务端（/api/board?sort=<key> 返回已排序列表），
// 前端仅保留键枚举（下拉选项数据与偏好记忆校验），本地不再排序。
export const REQ_SORTS = [
  ['updated-desc', '最新更新'],
  ['updated-asc', '最早更新'],
  ['created-desc', '最新创建'],
  ['created-asc', '最早创建'],
  ['id-asc', '单号'],
];
export const REQ_SORT_DEFAULT = 'updated-desc';
export function isReqSortKey(v) {
  return REQ_SORTS.some(([k]) => k === v);
}

// 切换排序键：非法值回退默认键（对齐下拉 change 行为——仍按默认键重新拉取），写入状态、
// 记忆偏好并回传生效键。偏好记忆（localStorage）为纯键值存取，由 action 直连；
// 存储不可用（隐私模式 / VM 沙箱无 localStorage）静默跳过，不阻塞排序。
const REQ_SORT_STORAGE_KEY = 'atb.req.sort';
export function setReqSort(components, key) {
  if (!isReqSortKey(key)) key = REQ_SORT_DEFAULT;
  components.state.reqSort = key;
  try { localStorage.setItem(REQ_SORT_STORAGE_KEY, key); } catch { /* 记忆失败不阻塞排序 */ }
  return key;
}

// 恢复排序偏好：读记忆并校验，非法 / 存储不可用回退默认键。
export function loadReqSort(components) {
  try {
    const v = localStorage.getItem(REQ_SORT_STORAGE_KEY);
    if (isReqSortKey(v)) return v;
  } catch { /* localStorage 不可用（隐私模式等）回退默认 */ }
  return REQ_SORT_DEFAULT;
}

// ---------- 拉取数据（主轮询的看板通道） ----------

// 连接状态标记：只修改元素状态属性（文本/悬停提示/类名），不动 DOM 结构。
function markConnection(el, online) {
  if (!el) return;
  el.textContent = online ? '●' : '○';
  el.title = online ? '实时连接：每 2 秒自动刷新' : '服务离线：数据停止刷新';
  el.classList.toggle('off', !online);
}

// 看板纯读：GET /api/board?sort=<当前键>，返回看板载荷（非 2xx 抛错）——不经渲染回调的
// 轻读取（用例基线 / 详情补拉），主轮询仍走 fetchBoard。排序键缺省补默认，非法键原样透传
// （服务端对未知键不排序，保持聚合基线顺序）。
export function loadBoard(components) {
  const sort = components.state.reqSort ?? REQ_SORT_DEFAULT;
  return fetchApi(`/api/board?sort=${encodeURIComponent(sort)}`, {}, components.state.project);
}

// 拉取看板并同步到组件状态：签名比较（generatedAt 除外）决定是否驱动渲染回调。
// components 契约（界面组件引用）：
//   state          状态容器（project / reqSort / board / boardJson / drawer）
//   pollState      连接状态元素引用（可为 null：不关心连接标记的调用方）
//   renderBoard()  View 渲染回调（数据变化时由 action 驱动）
//   onNewItem?(board)   新条目基线登记回调（可选）
//   refreshDrawer?()    详情抽屉刷新回调（可选，仅抽屉打开时驱动）
// 返回 { changed, board } | { stale: true }（项目已切换）| { offline: true }（请求失败）。
export async function fetchBoard(components) {
  const { state } = components;
  const project = state.project;
  try {
    const board = await loadBoard(components);
    if (state.project !== project) return { stale: true };
    markConnection(components.pollState, true);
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
    markConnection(components.pollState, false);
    return { offline: true };
  }
}

// ---------- 看板纯规则：新条目基线登记（REQ-20260906-016 / REQ-20260908-017） ----------

// 基线登记规则：首轮播种（已有条目不算新建）、之后只增不删；仅登记不导航——何时点开
// 详情由人决定。fetchBoard 的 onNewItem 挂点经 View 注入本规则（View 留薄壳回调）。
export function registerItemBaseline(components, board) {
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

export const VIEW_SNAPSHOT_VERSION = 1;

// 快照键：按项目根绝对路径隔离
export function viewSnapshotStorageKey(project) {
  return `atb.viewstate:${project}`;
}

// 读取 + 版本校验 + 容错：存储不可用 / JSON 损坏 / 版本不符均按无快照处理，不阻塞 boot
export function readViewSnapshot(project) {
  if (!project) return null;
  try {
    const raw = sessionStorage.getItem(viewSnapshotStorageKey(project));
    if (!raw) return null;
    const snap = JSON.parse(raw);
    if (!snap || snap.v !== VIEW_SNAPSHOT_VERSION) return null; // 版本不符：视为无快照
    return snap;
  } catch {
    return null; // 存储不可用 / JSON 损坏：按无快照处理，不阻塞 boot
  }
}

// 写入 + 容错：存储不可用（隐私模式等）放弃记忆，不影响功能
export function writeViewSnapshot(project, snap) {
  try {
    sessionStorage.setItem(viewSnapshotStorageKey(project), JSON.stringify(snap));
  } catch { /* 存储不可用（隐私模式等）：放弃记忆，不影响功能 */ }
}

// 快照落盘（单一写者）：各交互挂点（切模块/筛选/抽屉/页签/搜索/任务页签/目录/文件/讨论事件）
// 经 View 即时调用；项目切换收口（switchProject）亦经此以重置后的默认态覆盖新项目快照。
// 讨论模块状态经 atb:oncall-state 事件驱动（oncall.js 内部 state 不外露，同 atb:open-req 先例）。
export function saveViewSnapshot(components) {
  const snap = buildViewSnapshot(components);
  if (snap) writeViewSnapshot(components.state.project, snap);
}

// 快照载荷 schema：哪些浏览态进快照（README 边界：表单草稿、勾选集合、toast、列表滚动位置、
// 深浅色不进快照）。各交互挂点（切模块/筛选/抽屉/页签/搜索/任务页签/目录/文件/讨论事件）
// 经 app.js saveViewSnapshot 即时采集落盘。
export function buildViewSnapshot(components) {
  const { state } = components;
  if (!state.project) return null;
  return {
    v: VIEW_SNAPSHOT_VERSION,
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
    oncall: window.ATBOncall?.snapshot?.() || null,
    // REQ-20260910-019：营销模块浏览态（页签 / 选中版本；表单草稿与未保存内容不进快照）
    marketing: window.ATBMarketing?.snapshot?.() || null,
    // REQ-20260910-029：发布模块浏览态（选中运行 / 页签 / 筛选）
    release: window.ATBRelease?.snapshot?.() || null,
    // REQ-20260913-001：构建模块浏览态（子页签 / 选中版本 / 当前分支）
    build: window.ATBBuild?.snapshot?.() || null,
    files: state.banner.layers.length ? {
      layers: state.banner.layers,
      activeFile: state.banner.activeFile,
      mdSource: !!state.banner.mdSource,
    } : null,
  };
}
