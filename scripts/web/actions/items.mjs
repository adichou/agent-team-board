// 条目域 action（View–Action 架构，样板见 board.mjs）：以 components（状态容器 + 界面回调）
// 为参编排完整业务流——新建条目、状态流转与撤销映射、四域批量流转、详情加载与删除、
// 改标题 / 编辑内容 / 文档与附件读取 / 搜索。action 感知并修改组件状态、经自身通道调用 API，
// 不组装 DOM；界面副作用（渲染 / toast / 撤销按钮）一律经 components 回调。
// API 通道统一 fetchApi 语义：成功返回解析后载荷，非 2xx 抛错（服务端 error 文案优先），
// 错误由调用方承接（View toast、批量失败清单都依赖抛错语义）。行为覆盖见 web-actions/items-business.mjs。
import { fetchApi, fetchApiResponse, apiError } from './http.mjs';

// ---------- 创建（REQ-20260910-015 创建并接受 / REQ-20260909-009 截图 / REQ-20260910-028 讨论单） ----------

// 新建条目业务：需求 / Bug 走 /api/new（本域唯一创建打点；accept 路径带标记一次直达
// accepted）；讨论单（ask）走 /api/discussion（独立 ASK 序列，background 承载背景描述）。
// 截图 attachments 形态 { name, base64 }，此处统一映射为服务端 dataBase64（按添加顺序一次提交）。
// 非 2xx 抛错由调用方承接（保留已填内容与附件供重试；服务端整单拒绝不产生重复条目）。
// 返回 { kind: 'item', item, accepted } | { kind: 'discussion', discussion }。
export async function submitNewItem(components, payload, { accept = false } = {}) {
  const { type, title, description, attachments = [] } = payload;
  const files = attachments.map((s) => ({ name: s.name, dataBase64: s.base64 }));
  if (type === 'ask') {
    const res = await fetchApi('/api/discussion', {
      method: 'POST',
      body: {
        title,
        background: description,
        ...(files.length ? { attachments: files } : {}),
      },
    }, components.state.project);
    return { kind: 'discussion', discussion: res.discussion };
  }
  const item = await fetchApi('/api/new', {
    method: 'POST',
    body: {
      type,
      title,
      description,
      ...(accept ? { accept: true } : {}),
      attachments: files,
    },
  }, components.state.project);
  return { kind: 'item', item, accepted: !!accept };
}

// ---------- 状态流转（REQ-20260906-014 免确认 + 撤销 / REQ-20260911-007 确认完成防呆） ----------

// 撤销映射：只走状态机合法回退边（REQ-20260903-001 驳回完成、REQ-20260907-011 驳回接受、
// REQ-20260908-010 移出计划、REQ-20260910-011 重新接受/接受撤销）。退回已计划
// （in-progress → planned，REQ-20260927-003）不入映射——撤销需重置回开发中并恢复占用，
// 首版仅成功提示（drawerAction 显式跳过）。
export const ACTION_UNDO = {
  done: { to: 'in-progress' },        // 撤销「确认完成」= 驳回完成
  'in-progress': { to: 'done' },      // 撤销「驳回完成」= 重新确认完成
  accepted: { to: 'submitted' },      // 撤销「接受」= 驳回接受
  submitted: { to: 'accepted' },      // 撤销「驳回接受」= 重新接受
  planned: { to: 'accepted' },        // 撤销「移入计划」= 移出计划
};
export function undoTargetFor(to) {
  return ACTION_UNDO[to]?.to ?? null;
}

// 状态流转 POST：force 仅为确认完成越过未答决策的显式口径（服务端仍校验状态机）；
// 非 2xx 抛错（非法边 / 守卫拒绝均抛服务端 error 文案）。
export async function postTransition(components, id, to, { force = false } = {}) {
  return fetchApi(`/api/item/${encodeURIComponent(id)}/status`, {
    method: 'POST',
    body: { to, ...(force ? { force: true } : {}) },
  }, components.state.project);
}

// ---------- 批量操作（REQ-20260910-011 四域免确认可撤销 / REQ-20260908-027 按档隔离） ----------

// components 契约（批量域）：
//   state                              状态容器（批量桶 acceptance/plan/impl/reject 同构：
//                                      { selected: Set, pending, message, failures }）
//   candidates.{acceptance,plan,impl}()  勾选资格条目（acceptance=待接受；plan/impl=搜索叠加可见）
//   sync.{acceptance(),plan(notify)}()   控件同步回调（只更新控件，不重建列表行）
//   toast(msg, isErr?, action?)        结果提示回调（single 成功经 undoActionTo 附撤销按钮）
//   undoActionTo?(id, undoTo)          撤销动作工厂
//   poll()                             完成后刷新回调

// 批量流转共用流水线：防重入 → 资格过滤（去重）→ 逐条流转（切换项目身份守卫中止、在途请求
// 仍绑定原项目、失败保留勾选不回滚）→ 完成（single 单条成功按 flows 附撤销语义）。
async function runBatchTransition(components, cfg, ids, { single = false } = {}) {
  const { state } = components;
  const m = state[cfg.bucket];
  if (m.pending) return;
  const picked = [...new Set(ids)];
  const eligible = new Set(cfg.candidates(components).map((it) => it.id));
  const selected = picked.filter((id) => eligible.has(id));
  const ineligible = picked.filter((id) => !eligible.has(id));
  if (!selected.length) {
    if (cfg.emptyNotice) cfg.emptyNotice(components);
    return;
  }
  m.pending = true;
  m.failures = [];
  let succeeded = 0;
  m.message = `正在${cfg.verb} 0 / ${selected.length}…`;
  cfg.loopSync(components);
  try {
    for (const id of selected) {
      // 切换项目后停止尚未发送的请求；在途请求仍绑定原项目。
      if (state[cfg.bucket] !== m) return;
      try {
        await postTransition(components, id, cfg.to);
        succeeded++;
        cfg.pickSelected(m, state, id);
      } catch (e) {
        m.failures.push({ id, error: e.message });
        cfg.pickFailure(m, state, id); // 失败保留勾选，便于处理完重试
      }
      if (state[cfg.bucket] !== m) return;
      m.message = `正在${cfg.verb} ${succeeded + m.failures.length} / ${selected.length}…`;
      cfg.loopSync(components);
    }
    const isSingle = single && succeeded === 1 && m.failures.length === 0 && !!cfg.singleMessage;
    if (isSingle) {
      m.message = cfg.singleMessage(selected[0]);
    } else {
      m.message = cfg.doneMessage({ succeeded, failed: m.failures.length, ineligible });
    }
    cfg.notify(components, m, { isSingle, firstId: selected[0], failed: m.failures.length, undoTo: cfg.undoTo });
    await components.poll?.();
  } finally {
    m.pending = false;
    if (state[cfg.bucket] === m) cfg.finalSync(components);
  }
}

const BATCH_FLOWS = {
  // 批量接受：待接受勾选逐条 submitted → accepted；无资格静默返回（无空态提示口径）。
  accept: {
    bucket: 'acceptance', to: 'accepted', verb: '接受', undoTo: 'submitted',
    candidates: (c) => c.candidates.acceptance(),
    emptyNotice: null,
    pickSelected: (m, _state, id) => m.selected.delete(id),
    pickFailure: (m, _state, id) => m.selected.add(id),
    loopSync: (c) => c.sync.acceptance(),
    finalSync: (c) => c.sync.acceptance(),
    singleMessage: (id) => `✓ ${id} 已接受`,
    doneMessage: ({ succeeded, failed }) => `接受完成：成功 ${succeeded} 条，失败 ${failed} 条`,
    notify: (c, m, { isSingle, firstId, failed, undoTo }) => {
      if (isSingle) c.toast(m.message, false, c.undoActionTo?.(firstId, undoTo));
      else c.toast(m.message, failed > 0);
    },
  },
  // 批量移入计划：已接受勾选逐条 accepted → planned；无 single 分支（单条入口走 drawerAction）。
  plan: {
    bucket: 'plan', to: 'planned', verb: '移入计划',
    candidates: (c) => c.candidates.plan(),
    emptyNotice: (c) => c.toast('没有可移入计划的已接受条目', true),
    pickSelected: (m, _state, id) => m.selected.delete(id),
    pickFailure: (m, _state, id) => m.selected.add(id),
    loopSync: (c) => c.sync.acceptance(),
    finalSync: (c) => c.sync.plan(false),
    doneMessage: ({ succeeded, failed }) => `移入计划完成：成功 ${succeeded} 条，失败 ${failed} 条`,
    notify: (c, m, { failed }) => c.toast(m.message, failed > 0),
  },
  // 批量移出计划：已计划且未进入开发中的勾选逐条 planned → accepted；混入的开发中单过滤并
  // 在完成消息附注。single（详情页单条入口）成功附「撤销」（重新移入计划）。
  unplan: {
    bucket: 'impl', to: 'accepted', verb: '移出计划', undoTo: 'planned',
    candidates: (c) => c.candidates.impl(),
    emptyNotice: (c) => c.toast('没有可移出计划的已计划条目（已进入开发中的单不能移出计划）', true),
    pickSelected: (m, _state, id) => m.selected.delete(id),
    pickFailure: (m, _state, id) => m.selected.add(id),
    loopSync: (c) => c.sync.acceptance(),
    finalSync: (c) => c.sync.acceptance(),
    singleMessage: (id) => `✓ ${id} 已移出计划`,
    doneMessage: ({ succeeded, failed, ineligible }) => `移出计划完成：成功 ${succeeded} 条，失败 ${failed} 条`
      + (ineligible.length ? `（另 ${ineligible.length} 条已进入开发中，不能移出计划）` : ''),
    notify: (c, m, { isSingle, firstId, failed, undoTo }) => {
      if (isSingle) c.toast(m.message, false, c.undoActionTo?.(firstId, undoTo));
      else c.toast(m.message, failed > 0);
    },
  },
  // 批量驳回待接受：已接受勾选（与移入计划共用 plan.selected）逐条 accepted → submitted；
  // 成功移出 plan.selected、失败保留勾选（完善中单被服务端拦截计入失败）。
  reject: {
    bucket: 'reject', to: 'submitted', verb: '驳回待接受',
    candidates: (c) => c.candidates.plan(),
    emptyNotice: (c) => c.toast('没有可驳回待接受的已接受条目', true),
    pickSelected: (_m, state, id) => state.plan.selected.delete(id),
    pickFailure: (_m, state, id) => state.plan.selected.add(id),
    loopSync: (c) => c.sync.acceptance(),
    finalSync: (c) => c.sync.acceptance(),
    doneMessage: ({ succeeded, failed }) => `驳回待接受完成：成功 ${succeeded} 条，失败 ${failed} 条`,
    notify: (c, m, { failed }) => c.toast(m.message, failed > 0),
  },
};

export function acceptItems(components, ids, { single = false } = {}) {
  return runBatchTransition(components, BATCH_FLOWS.accept, ids, { single });
}
export function moveToPlanItems(components, ids) {
  return runBatchTransition(components, BATCH_FLOWS.plan, ids, {});
}
export function removeFromPlanItems(components, ids, { single = false } = {}) {
  return runBatchTransition(components, BATCH_FLOWS.unplan, ids, { single });
}
export function rejectToSubmittedItems(components, ids) {
  return runBatchTransition(components, BATCH_FLOWS.reject, ids, {});
}

// ---------- 条目详情（抽屉数据通道；渲染归 View） ----------

// 详情纯读：GET /api/item/<id>，返回条目载荷（非 2xx 抛错）。
export function loadItemDetail(components, id) {
  return fetchApi(`/api/item/${encodeURIComponent(id)}`, {}, components.state.project);
}

// 详情加载：纯读收敛进抽屉状态并返回载荷（非 2xx 抛错，View 关抽屉并提示）。
export async function loadDrawerItem(components, id) {
  const { state } = components;
  const item = await loadItemDetail(components, id);
  state.drawer.item = item;
  return item;
}

// 删除待接受条目（REQ-20260908-003 / REQ-20260923-004）：返回 gitCommit 留痕反馈
// （committed 含 shortHash / failed 带 reason / skipped 说明原因）或 null（旧服务无反馈）；
// 非 2xx 抛错（非待接受守卫、条目不存在）。
export async function deleteItemFlow(components, id) {
  const { state } = components;
  const r = await fetchApi(`/api/item/${encodeURIComponent(id)}`, { method: 'DELETE' }, state.project);
  return r?.gitCommit ?? null;
}

// ---------- 改标题 / 编辑内容 / 文档与附件 / 搜索（读取与更新通道；渲染归 View） ----------

// 改标题：仅待接受可改（服务端守卫），文档首行三份同步；返回更新后条目。
export function renameItemTitle(components, id, title) {
  return fetchApi(`/api/item/${encodeURIComponent(id)}/title`, {
    method: 'POST',
    body: { title },
  }, components.state.project);
}

// 编辑内容：部分更新（title / description 至少其一）；返回更新后条目。
export function editItemContent(components, id, payload) {
  return fetchApi(`/api/item/${encodeURIComponent(id)}/content`, {
    method: 'POST',
    body: payload ?? {},
  }, components.state.project);
}

// 文档读取：仅条目目录白名单文档（服务端守卫）；返回文档载荷。
export function loadItemDoc(components, id, name) {
  return fetchApi(`/api/item/${encodeURIComponent(id)}/doc/${encodeURIComponent(name)}`, {}, components.state.project);
}

// 附件读取：收敛为 { contentType, content }（View 展示图片 / 下载所需最小元数据）；
// 非 2xx 抛错（扩展名白名单守卫）。
export async function loadItemAttachment(components, id, name) {
  const res = await fetchApiResponse(
    `/api/item/${encodeURIComponent(id)}/attachment/${encodeURIComponent(name)}`,
    {},
    components.state.project,
  );
  if (!res.ok) throw apiError(res.status, res.statusText, res.body);
  return { contentType: res.headers['Content-Type'], content: res.text ?? '' };
}

// 全局搜索：条目 / 文档 / 文件三路命中；返回搜索载荷。
export function searchItems(components, q) {
  return fetchApi(`/api/search?q=${encodeURIComponent(q ?? '')}`, {}, components.state.project);
}
