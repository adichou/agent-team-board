// 项目与全局域 action：健康探测、工作区扫描、文件浏览、注册表闭环、看板迁移与初始化。
// 两层形态：
// - 数据薄壳（fetchHealth / scanProjects / registerProject / previewProject / removeProject /
//   removeMissingProjects / initBoard / migrateBoard / browse* / read*）：透传原始响应
//   { status, ok, body, text, headers }，由调用方判定契约（API 口径用例与轻调用方）。
// - 业务 action（View–Action 架构，样板见 board.mjs fetchBoard）：以 components（状态容器 +
//   界面回调）为参编排完整业务流——注册表状态收敛、切换隔离重置、移出后自动切换/清空、
//   初始化/导入后落位新项目。action 感知并修改组件状态、经自身通道调用 API，不组装 DOM
//   结构（布局与 DOM 映射归 View），浏览器副作用（localStorage / URL / 渲染）一律经回调。
import { i_fetchApi, i_fetchApiResponse } from './http.mjs';
import { i_REQ_FILTER_DEFAULT, i_saveViewSnapshot } from './board.mjs';

const f_call = (components, pathname, opts = {}) =>
  i_fetchApiResponse(pathname, opts, components.state.project);
const f_post = (components, pathname, payload) => f_call(components, pathname, { method: 'POST', body: payload ?? {} });
const f_withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

// ---------- 数据薄壳（API 口径） ----------

const f_fetchHealth = (components) => f_call(components, '/api/health');
const f_fetchWorkspaceApps = (components) => f_call(components, '/api/workspace/apps');
const f_scanProjects = (components) => f_post(components, '/api/project/scan');
const f_browseProjectDir = (components, path) => f_call(components, f_withQuery('/api/fs', 'path', path));
const f_readProjectFile = (components, path) => f_call(components, f_withQuery('/api/fs/file', 'path', path));
const f_readProjectRaw = (components, path) => f_call(components, f_withQuery('/api/fs/raw', 'path', path));
const f_registerProject = (components, payload) => f_post(components, '/api/register', payload);
const f_previewProject = (components, payload) => f_post(components, '/api/project/preview', payload);
const f_removeProject = (components, payload) => f_post(components, '/api/project/remove', payload);
const f_removeMissingProjects = (components, payload) => f_post(components, '/api/project/remove-missing', payload);
const f_migrateBoard = (components, payload) => f_post(components, '/api/migrate', payload);
const f_initBoard = (components, payload) => f_post(components, '/api/init', payload);

// ---------- 文件浏览与探测散点通道（View 直调；fetchApi 语义：解析载荷 + 非 2xx 抛错） ----------

// 目录条目列表（目录在前、文件在后，服务端排序）
function f_fetchDirEntries(components, path) {
  return i_fetchApi(f_withQuery('/api/fs', 'path', path), {}, components.state.project);
}

// 项目文件内容（文本读取）
function f_fetchProjectFile(components, path) {
  return i_fetchApi(f_withQuery('/api/fs/file', 'path', path), {}, components.state.project);
}

// 工作区工具探测（Zcode / Codex CLI 是否可用）
function f_probeWorkspaceApps(components) {
  return i_fetchApi('/api/workspace/apps', {}, components.state.project);
}

// 看板初始化（当前项目缺 agent-team-board/ 时一键创建）
function f_runBoardInit(components) {
  return i_fetchApi('/api/init', { method: 'POST' }, components.state.project);
}

// 数据布局迁移（旧布局 → data/ 与 runtime/ 分离；不带 project 参数——跨布局操作）
function f_migrateLayout(components, path) {
  return i_fetchApi('/api/migrate', { method: 'POST', body: { path } }, null);
}

// 深链宿主 app 探测收敛（GET /api/workspace/apps，只读存在性检查；REQ-20260910-002 /
// BUG-20260910-005 补 probing/failed 状态机）：force 防重入（loaded / probing 中 /
// 失败未 force 均跳过）；失败置 failed 且不置 loaded（保持未知，不当作未安装），重试走
// force。探测结束（成功/失败）都驱动渲染回调，把「正在检测」刷成链接 / 禁用 / 失败重试态；
// 探测通道故障不得砍掉功能入口，且探测不阻断页签与提示词复制（异步 fire-and-forget）。
// components 契约：state.workspaceApps（zcode / codex / loaded / probing / failed）+
// renderBatchDrawer?() 渲染回调（刷出头部入口最终态）。
async function f_refreshWorkspaceApps(components, { force = false } = {}) {
  const w = components.state.workspaceApps;
  if (w.loaded || w.probing || (w.failed && !force)) return { skipped: true };
  w.probing = true;
  w.failed = false;
  try {
    const r = await f_probeWorkspaceApps(components);
    w.zcode = !!r.zcode;
    w.codex = !!r.codex;
    w.loaded = true;
  } catch {
    w.failed = true; // 保持未知：不置 loaded、不当作未安装；下次绑定不自动重试（手动「重新检测」）
  } finally {
    w.probing = false;
    components.renderBatchDrawer?.();
  }
  return { done: true, failed: w.failed };
}

// ---------- 业务 action（components 契约） ----------

// 注册表统一收敛入口：赋值同时同步加载状态（非空 ok / 空 empty），并驱动新建面板目标条
// 回调（面板关闭时由调用方 no-op）。各业务路径（移出 / 初始化 / 导入 / 注册表重拉 / boot
// 首帧）不得绕过，防止局部路径残留旧注册表状态。
function f_applyProjectList(components, list) {
  const { state } = components;
  state.projects = Array.isArray(list) ? list : [];
  state.projectsState = state.projects.length ? 'ok' : 'empty';
  components.renderNewProjBanner?.();
}

// 注册表重拉（带状态机）：loading 占位 → 就绪（ok/empty）或失败（error，选择器即重试入口）。
// components 契约：renderProjectSel()（选择器重绘）、renderNewProjBanner(opts)（目标条同步）、
// renderBetaBadge(health)（REQ-20261206-002 beta 徽标同步：health.mode=beta 渲染，default /
// 读取失败移除——归 View 渲染，action 只透传健康载荷）、renderModuleNav(health)（REQ-20261219-004
// 发布模块页签随特性开关与健康 mode 增删，读取失败传 null 按标准模式兜底）、renderProjectTitle()（BUG-20261217-016
// 标签页标题随当前项目重绘：同一回调点按当前项目派发标题事件，健康结论不再影响标题——
// 绘制时项目已就绪：切换链路先改 state.project 再重拉，boot 的项目落定补绘由 boot 链路自行调用）。
// 返回 /api/health 载荷（boot 提取 defaultProject 用）；失败返回 null（error 态已就地收敛）。
async function f_refreshProjectRegistry(components) {
  const { state } = components;
  state.projectsState = 'loading';
  components.renderProjectSel?.();
  components.renderNewProjBanner?.();
  let health = null;
  try {
    health = await i_fetchApi('/api/health', {}, state.project);
    f_applyProjectList(components, health.projects || []);
  } catch {
    state.projectsState = 'error';
  }
  components.renderBetaBadge?.(health); // 读取失败传 null：等同默认形态，徽标不渲染
  components.renderProjectTitle?.(); // BUG-20261217-016：标题只随当前项目（健康读取失败时标题同样按当前项目重绘，不再有回退形态）
  components.renderFeedbackEntry?.(health); // REQ-20261126-002：反馈入口显隐与目标条随健康载荷同步（null 恒隐藏，不排除 beta）
  components.renderModuleNav?.(health); // REQ-20261219-004：发布模块页签随特性开关与健康 mode 同步（null 按标准模式兜底给关）
  components.renderProjectSel?.();
  components.renderNewProjBanner?.();
  return health;
}

// 无项目空态收敛（移出最后一项）：清理当前项目选择与旧项目画面残留，回到需求模块引导卡。
// components 契约：forgetProjectChoice()（清除记忆选择）、renderSearchHits()、closeDrawer()、
// closeBatchDrawer()、renderProjectSel()、renderProjectTitle()（BUG-20261217-016：标题随当前项目
// 清空补绘，收敛为固定全名「Agent Team Board」）、setView(view)、renderBoard()、poll()。
async function f_resetToNoProject(components) {
  const { state } = components;
  state.project = null;
  state.projectRemoved = false; // BUG-20261211-003：无项目空态不是移出态，提示卡随切换退场
  if (!state.projects.length) state.projectsState = 'empty';
  components.forgetProjectChoice?.();
  state.board = { noProject: true, initialized: false, dataDir: null, projectRoot: null, items: [] };
  state.boardJson = '';
  state.listSig = '';
  state.knownIds = null;
  state.search.res = null;
  state.search.resQ = '';
  state.search.error = null;
  components.renderSearchHits?.();
  components.closeDrawer?.();
  components.closeBatchDrawer?.();
  state.batchData = null;
  state.batchSig = '';
  components.renderProjectSel?.();
  components.renderProjectTitle?.(); // BUG-20261217-016：当前项目已清空，标题收敛为固定全名「Agent Team Board」
  components.setView?.('status');
  components.renderBoard?.();
  await components.poll?.(); // 服务器空态 /api/board → noProject 载荷，与本地合成态一致
}

// 切换项目：按项目隔离重置全部业务态 → 注册表重拉 → 跨模块重置 → 首轮刷新与快照覆盖。
// components 契约（除 state 外全部可选）：
//   renderNewProjBanner(opts)        新建面板目标条同步（切换即时 flash 高亮，已填内容保留）
//   hideBoard()                      旧板画面先隐藏（#board 显隐归 View）
//   rememberProject(p)               记忆选择（localStorage 口径归 View）
//   syncProjectUrl()                 URL 同步
//   closeDrawer() / closeBatchDrawer()  详情抽屉与任务面板随项目关闭
//   renderSearchHits() / runSearch() 搜索结果失效重绘；非空关键词按新项目重发
//   resetModulesForProject(p)        跨模块钩子聚合（oncall 关抽屉 / 营销、发布重置 / 命令、讨论按需重载）
//   renderProjectSel()               项目选择器重绘（随注册表重拉）
//   poll()                           主轮询（新项目首轮数据）
//   （切换收口直接调 board action saveViewSnapshot：重置后的默认态覆盖新项目快照）
// 返回 { switched: true } | { skipped: true }（空目标或与当前项目同名）。
async function f_switchProject(components, next) {
  const { state } = components;
  if (!next || next === state.project) return { skipped: true };
  state.project = next;
  components.renderNewProjBanner?.({ flash: true });
  // 批量勾选与任务面板态按项目隔离重置（跨项目不串数据）
  state.acceptance = { selected: new Set(), pending: false, message: '', failures: [] };
  state.impl = { selected: new Set(), pending: false, message: '', failures: [] };
  state.plan = { selected: new Set(), pending: false, message: '', failures: [] };
  state.reject = { pending: false, message: '', failures: [] };
  state.refine = { mode: 'zcode', data: null, sig: '' };
  state.summary = { data: null, sig: '' };
  state.translate = { data: null, sig: '' };
  state.commitStatus = { map: {}, sig: '', loading: false, error: null };
  // BUG-20261026-002：任务设置缓存按项目隔离重置（换新容器对象——旧项目在途保存/读取的
  // 回写凭 project 或容器身份失效，不把旧值带给新项目；设置视图经 resetModulesForProject 重载）
  state.tasks = { loading: false, error: null, settings: null };
  // BUG-20261102-001：需求筛选档按项目隔离重置——旧项目档位不得带入新项目内存态，
  // 切换收口快照随写默认档（A/B 浏览快照互不串扰）
  state.reqFilter = i_REQ_FILTER_DEFAULT;
  // BUG-20261102-008：续跑提示词卡状态按项目隔离重置——confirms.resume 只按 itemId 作键、
  // resumeBusy 是容器级忙标志，跨项目复用会把旧项目「正在获取」与复制按钮禁用带入新项目。
  // 换新容器对象（对齐 BUG-20261026-002 tasks 口径）：旧项目在途复制回包凭「容器身份 +
  // project」双凭据失效，其状态写入与 finally 忙标志释放只落在被遗弃旧容器上——含「新项目
  // 已在途复制时旧回包迟到释放不得提前解锁」的竞态；其余 confirms 字段沿用既有切换行为
  state.confirms = { ...state.confirms, resume: new Map(), resumeBusy: false };
  state.board = null;
  state.projectRemoved = false; // BUG-20261211-003：移出态按项目隔离重置（新项目不受旧深链影响）
  components.hideBoard?.();
  state.listSig = '';
  components.rememberProject?.(next);
  components.syncProjectUrl?.();
  components.closeDrawer?.();
  components.closeBatchDrawer?.();
  state.batchData = null;
  state.batchSig = '';
  state.boardJson = ''; // 强制整板重渲染
  state.knownIds = null; // 基线随项目重置：新项目首轮播种（既有条目不算新建）
  state.search.res = null; // 旧项目搜索结果失效：结果先清，关键词保留并按新项目重新解释
  state.search.resQ = '';
  state.search.error = null;
  components.renderSearchHits?.();
  if (state.search?.q) components.runSearch?.();
  await f_refreshProjectRegistry(components);
  await components.resetModulesForProject?.(next);
  await components.poll?.();
  i_saveViewSnapshot(components); // 切换收口：重置后的默认态覆盖新项目快照
  return { switched: true };
}

// 「移出/切换落位」共用：当前项目不在注册表时自动切到剩余首项或进入无项目空态。
async function f_settleAfterRemoval(components) {
  const { state } = components;
  const next = state.projects[0] ?? null;
  if (next) {
    await f_switchProject(components, next);
    return { switchedTo: next, cleared: false };
  }
  await f_resetToNoProject(components);
  return { switchedTo: null, cleared: true };
}

// 提交前 UX 前置门（BUG-20261014-001）：宽松「疑似绝对路径」判定——覆盖 POSIX /、盘符
// C:\|C:/、UNC \\server 三形态；确定性判定（path.isAbsolute）与目录存在性校验在服务端，
// 本判定只为空路径/明显相对路径提供提交前就地提示，不得比服务端更严（Windows 形态曾误拦）。
function f_isLikelyAbsolutePath(raw) {
  return typeof raw === 'string' && /^(?:\/|[a-zA-Z]:[\\/]|\\\\)/.test(raw);
}

// 预检（初始化两步走 · 第一步）：解析路径并返回实际将写入的目标位置（不落盘）。
// 注册表级端点：目标由 body.path 显式指定，不带 ?project=（不受当前项目影响）。
// 返回 { ok, initialized, root, dataDir, wouldWrite } | { ok: false, error }。
async function f_previewInit(components, raw) {
  try {
    const r = await i_fetchApi('/api/project/preview', { method: 'POST', body: { path: raw } });
    return { ok: true, initialized: !!r.initialized, root: r.root, dataDir: r.dataDir, wouldWrite: r.wouldWrite };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// 初始化（第二步）：创建看板数据并加入注册表，随后落位新项目（注册表收敛 + 切换 + 首轮刷新）。
// 初始化是目录状态变化：基线无条件重置，同名早退路径（初始化的就是当前项目）也生效。
// 返回 { ok, root, dataDir } | { ok: false, error }。
async function f_initProject(components, raw) {
  const { state } = components;
  try {
    const r = await i_fetchApi('/api/init', { method: 'POST', body: { path: raw } });
    f_applyProjectList(components, r.projects || []);
    state.knownIds = null;
    const switched = await f_switchProject(components, r.root);
    if (switched.skipped) await components.poll?.(); // 初始化的就是当前项目：切换早退，主动刷新
    return { ok: true, root: r.root, dataDir: r.dataDir };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// BUG-20261014-002 git 就绪判定（纯规则）：initData 已对 git 环境性失败（Windows 权限/
// 杀软拦截建 .git 等）降级放行，这里按 branch-state 载荷判定呈现口径——就绪 = 仓库存在
// 且当前分支 dev；未就绪给恢复指引。gitReady 恒为布尔，无第三态。
function f_gitReadinessOf(gs) {
  if (gs && gs.isRepo && gs.branch === 'dev') return { gitReady: true, gitDetail: null };
  return {
    gitReady: false,
    gitDetail: !gs || !gs.isRepo
      ? '项目根不是 git 仓库；请检查目录写权限与杀毒/勒索防护拦截，或在终端手动 git init 后于设置页「Git 工作流」启用 dev 分支'
      : `当前分支 ${gs.branch || '未知'}（应为 dev）；请在设置页「Git 工作流」启用 dev 分支`,
  };
}

// BUG-20261014-002 初始化后的 git 就绪态复核：复用既有只读 branch-state 端点（服务端
// /api/init 与 handleApi 保持零改动，遵循 REQ-20261007-001 的路由外置先例）。复核通道
// 失败返回 gitReady=null：不阻断初始化成功呈现，由设置页「Git 工作流」如实展示。
async function f_gitWorkflowReview(components) {
  try {
    return f_gitReadinessOf(await i_fetchApi('/api/git/branch-state'));
  } catch {
    return { gitReady: null, gitDetail: null };
  }
}

// 导入：加入已有看板数据的项目并落位；未初始化目录由服务端拒绝（requireInitialized 语义）。
// 返回 { ok, root, dataDir, existed } | { ok: false, error }。
async function f_importProject(components, raw) {
  const { state } = components;
  try {
    const r = await i_fetchApi('/api/register', { method: 'POST', body: { path: raw, requireInitialized: true } });
    const existed = state.projects.includes(r.root);
    f_applyProjectList(components, r.projects || []);
    const switched = await f_switchProject(components, r.root);
    if (switched.skipped) await components.poll?.(); // 已在列表的重复导入：切换早退，主动刷新
    return { ok: true, root: r.root, dataDir: r.dataDir, existed };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// 移出（仅从列表移出，目录与文档保留）：若移出的是当前项目，自动切到剩余首项或进入无项目空态。
// 返回 { ok, removed, projects, switchedTo, cleared } | { ok: false, error }。
async function f_removeProjectFromList(components, path) {
  const { state } = components;
  try {
    const r = await i_fetchApi('/api/project/remove', { method: 'POST', body: { path } });
    f_applyProjectList(components, r.projects || []);
    components.renderProjectSel?.(); // 列表与项目切换器同步更新（不走注册表重拉）
    const settled = path === state.project ? await f_settleAfterRemoval(components) : {};
    return { ok: true, removed: path, projects: r.projects, switchedTo: null, cleared: false, ...settled };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// 目录扫描：注册表逐项存在性检测（只读）。扫描态（phase/rows/error）写入
// components.projPanel.scan 供面板行内呈现（rows 为 Map<path, row>，与面板交互态同构）；
// 整体失败时置 error 并保留原因——不沿用旧结果继续批量操作。
// components 契约：projPanel（面板交互态容器）、onScanStart({ silent })（旧确认区失效与
// 检测中提示/重绘；silent=true 为移出后的静默复扫，不出「检测中」提示）。
// 返回 { ok, rows, summary, defaultProject } | { ok: false, error }。
async function f_scanProjectDirectories(components, { silent = false } = {}) {
  const panel = components.projPanel;
  if (panel) panel.scan = { phase: 'scanning', rows: null, error: '' };
  components.onScanStart?.({ silent });
  try {
    const r = await i_fetchApi('/api/project/scan', { method: 'POST', body: {} });
    const rows = r.projects || [];
    if (panel) panel.scan = { phase: 'done', rows: new Map(rows.map((row) => [row.path, row])), error: '' };
    return { ok: true, rows, summary: r.summary, defaultProject: r.defaultProject };
  } catch (e) {
    if (panel) panel.scan = { phase: 'error', rows: null, error: e.message };
    return { ok: false, error: e.message };
  }
}

// 批量移出失效目录：服务端确认时逐项重新核实候选（已恢复存在/已不在列表/状态无法确定一律
// 跳过并说明原因）；当前项目被移出时自动切换到剩余首项或进入无项目空态。
// 返回 { ok, removed, skipped, failed, switchedTo, cleared } | { ok: false, error }。
async function f_removeMissingDirectories(components, paths) {
  const { state } = components;
  try {
    const r = await i_fetchApi('/api/project/remove-missing', { method: 'POST', body: { paths } });
    f_applyProjectList(components, r.projects || []);
    components.renderProjectSel?.();
    const settled = (r.removed || []).includes(state.project) ? await f_settleAfterRemoval(components) : {};
    return {
      ok: true, removed: r.removed || [], skipped: r.skipped || [], failed: r.failed || [],
      switchedTo: null, cleared: false, ...settled,
    };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

// 启动偏好与深链优先级归项目域，View 只提供当前位置并渲染选中项目。
function f_loadProjectChoice() { try { return localStorage.getItem('atb.project'); } catch { return null; } }
function f_rememberProjectChoice(project) { try { if (project) localStorage.setItem('atb.project', project); else localStorage.removeItem('atb.project'); } catch (error) { console.debug('project：启动项目记忆失败（存储不可用），忽略', error); } }
function f_createProjectBootActions({ views = ['status','oncall','build','runs','files','marketing','release','commands','settings'] } = {}) {
  // BUG-20261212-004：URL 深链是显式意图，不做可见列表校验（服务端模式闸门按既有口径 400 拒绝）；
  // 「上次选择」记忆按当次健康载荷的可见列表（health.projects，默认模式已过滤）校验——记忆项不在
  // 列表（历史残留 / 修复前遗留的被拒项目）时回退服务端默认项目，落位后写回的记忆即回退值，被拒
  // 项目的报错不再跨刷新持续。健康载荷缺失（拉取失败）时无从校验，沿用既有回退链。
  function resolveInitialProject(query, health) {
    const deepLink = query.get('project');
    if (deepLink) return deepLink;
    const remembered = f_loadProjectChoice();
    const visible = Array.isArray(health?.projects) ? health.projects : null;
    if (remembered && (visible === null || visible.includes(remembered))) return remembered;
    return health?.defaultProject || null;
  }
  function resolveInitialView(query, restored = {}) {
    const view = query.get('view');
    if (view === 'global' || (views.includes(view) && view !== 'status')) return view;
    return views.includes(restored.view) || restored.view === 'global' ? restored.view : 'status';
  }
  return { resolveInitialProject, resolveInitialView };
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_projectActions = { fetchHealth: f_fetchHealth, fetchWorkspaceApps: f_fetchWorkspaceApps, scanProjects: f_scanProjects, browseProjectDir: f_browseProjectDir, readProjectFile: f_readProjectFile, readProjectRaw: f_readProjectRaw, registerProject: f_registerProject, previewProject: f_previewProject, removeProject: f_removeProject, removeMissingProjects: f_removeMissingProjects, migrateBoard: f_migrateBoard, initBoard: f_initBoard, fetchDirEntries: f_fetchDirEntries, fetchProjectFile: f_fetchProjectFile, probeWorkspaceApps: f_probeWorkspaceApps, runBoardInit: f_runBoardInit, migrateLayout: f_migrateLayout, refreshWorkspaceApps: f_refreshWorkspaceApps, applyProjectList: f_applyProjectList, refreshProjectRegistry: f_refreshProjectRegistry, switchProject: f_switchProject, isLikelyAbsolutePath: f_isLikelyAbsolutePath, previewInit: f_previewInit, initProject: f_initProject, gitReadinessOf: f_gitReadinessOf, gitWorkflowReview: f_gitWorkflowReview, importProject: f_importProject, removeProjectFromList: f_removeProjectFromList, scanProjectDirectories: f_scanProjectDirectories, removeMissingDirectories: f_removeMissingDirectories, loadProjectChoice: f_loadProjectChoice, rememberProjectChoice: f_rememberProjectChoice, createProjectBootActions: f_createProjectBootActions };
