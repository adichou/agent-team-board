// 待人工决策（hold）域 action：聚合清单 / 详情读取，与逐题作答、答齐复工、作废。
// 两层形态：
// - 数据薄壳（fetchHolds / fetchHold / answerHold / resumeHold / cancelHold）：透传原始响应
//   { status, ok, body, text, headers }，由调用方判定契约（API 口径用例与轻调用方）。
// - 业务 action（View–Action 架构，样板见 board.mjs）：以 components（状态容器 + 界面回调）
//   为参编排业务流——聚合清单收敛（迟到丢弃 / 失败保留旧值）、进展时间线展开、决策面板读取、
//   草稿作答与复工。行为覆盖见 web-actions/holds-flow.mjs。
import { fetchApi, fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });
const withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

export const fetchHolds = (components, all) => call(components, withQuery('/api/holds', 'all', all ? '1' : null));
export const fetchHold = (components, id) => call(components, `/api/hold/${encodeURIComponent(id)}`);
export const answerHold = (components, id, payload) => post(components, `/api/hold/${encodeURIComponent(id)}/answer`, payload);
export const resumeHold = (components, id) => post(components, `/api/hold/${encodeURIComponent(id)}/resume`);
export const cancelHold = (components, id, payload) => post(components, `/api/hold/${encodeURIComponent(id)}/cancel`, payload);

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/holds-flow.mjs） ----------

// components 契约：state（holds 域：{ data, error, events: Map, expanded: Set }，与看板共用
// state.project / state.board）；renderHolds() 渲染回调。可选 project 为面板打开时冻结的
// 项目根（面板链路迟到丢弃判定），缺省用 state.project 实时值（轮询链路）。

// 聚合清单拉取（主轮询通道）：失败保留上次数据并记录错误（下轮 / 重试自动恢复）；
// 项目已切换的迟到响应丢弃（不覆盖新项目数据）。始终驱动渲染回调（错误条 / 卡片重绘归 View）。
export async function refreshHoldList(components, { project } = {}) {
  const { state } = components;
  const proj = project ?? state.project;
  try {
    const r = await fetchApi('/api/holds', {}, proj);
    if (state.project !== proj) return { stale: true };
    state.holds.data = r;
    state.holds.error = null;
  } catch (e) {
    if (state.project !== proj) return { stale: true };
    state.holds.error = String(e.message || e);
  }
  components.renderHolds?.();
  return { ok: !state.holds.error };
}

// 展开进展记录：拉取详情事件写入 events 映射并标记展开（View 据此重绘时间线）。
export async function loadHoldTimeline(components, id) {
  const { state } = components;
  const d = await fetchApi(`/api/hold/${encodeURIComponent(id)}`, {}, state.project);
  state.holds.events.set(id, d.events || []);
  state.holds.expanded.add(id);
  components.renderHolds?.();
  return d;
}

// 决策面板读取：返回 /api/hold/<id> 载荷（questions / declaredAt / reason / unanswered /
// total）。表单渲染与迟到响应丢弃（面板 seq）归 View。
export async function loadHoldDetail(components, id, project) {
  return fetchApi(`/api/hold/${encodeURIComponent(id)}`, {}, project ?? components.state.project);
}

// 保存决策草稿：逐项答复一次提交；返回 { unanswered, total, missing?, ready? }（齐备提示归 View）。
export async function saveHoldAnswers(components, id, answers, project) {
  return fetchApi(`/api/hold/${encodeURIComponent(id)}/answer`, {
    method: 'POST',
    body: { answers },
  }, project ?? components.state.project);
}

// 复工：决策齐备后条目回已计划队列（服务端清认领人并追加流转历史）。
export async function resumeHoldItem(components, id, project) {
  return fetchApi(`/api/hold/${encodeURIComponent(id)}/resume`, { method: 'POST', body: {} }, project ?? components.state.project);
}

// 确认完成防呆的决策数据：条目未答计数（读看板条目 hold.unanswered；条目不存在按 0）。
export function holdUnanswered(components, id) {
  const it = (components.state.board?.items || []).find((x) => x.id === id);
  return it?.hold?.unanswered ?? 0;
}
