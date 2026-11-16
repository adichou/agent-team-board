// 待人工决策（hold）域 action：聚合清单 / 详情读取，与逐题作答、答齐复工、作废。
// 两层形态：
// - 数据薄壳（fetchHolds / fetchHold / answerHold / resumeHold / cancelHold）：透传原始响应
//   { status, ok, body, text, headers }，由调用方判定契约（API 口径用例与轻调用方）。
// - 业务 action（View–Action 架构，样板见 board.mjs）：以 components（状态容器 + 界面回调）
//   为参编排业务流——聚合清单收敛（迟到丢弃 / 失败保留旧值）、进展时间线展开、决策面板读取、
//   草稿作答与复工。行为覆盖见 web-actions/holds-flow.mjs。
import { i_fetchApi, i_fetchApiResponse } from './http.mjs';

const f_call = (components, pathname, opts = {}) =>
  i_fetchApiResponse(pathname, opts, components.state.project);
const f_post = (components, pathname, payload) => f_call(components, pathname, { method: 'POST', body: payload ?? {} });
const f_withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

const f_fetchHolds = (components, all) => f_call(components, f_withQuery('/api/holds', 'all', all ? '1' : null));
const f_fetchHold = (components, id) => f_call(components, `/api/hold/${encodeURIComponent(id)}`);
const f_answerHold = (components, id, payload) => f_post(components, `/api/hold/${encodeURIComponent(id)}/answer`, payload);
const f_resumeHold = (components, id) => f_post(components, `/api/hold/${encodeURIComponent(id)}/resume`);
const f_cancelHold = (components, id, payload) => f_post(components, `/api/hold/${encodeURIComponent(id)}/cancel`, payload);

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/holds-flow.mjs） ----------

// components 契约：state（holds 域：{ data, error, events: Map, expanded: Set }，与看板共用
// state.project / state.board）；renderHolds() 渲染回调。可选 project 为面板打开时冻结的
// 项目根（面板链路迟到丢弃判定），缺省用 state.project 实时值（轮询链路）。

// 聚合清单拉取（主轮询通道）：失败保留上次数据并记录错误（下轮 / 重试自动恢复）；
// 项目已切换的迟到响应丢弃（不覆盖新项目数据）。始终驱动渲染回调（错误条 / 卡片重绘归 View）。
async function f_refreshHoldList(components, { project } = {}) {
  const { state } = components;
  const proj = project ?? state.project;
  try {
    const r = await i_fetchApi('/api/holds', {}, proj);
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
async function f_loadHoldTimeline(components, id) {
  const { state } = components;
  const d = await i_fetchApi(`/api/hold/${encodeURIComponent(id)}`, {}, state.project);
  state.holds.events.set(id, d.events || []);
  state.holds.expanded.add(id);
  components.renderHolds?.();
  return d;
}

// 决策面板读取：返回 /api/hold/<id> 载荷（questions / declaredAt / reason / unanswered /
// total）。表单渲染与迟到响应丢弃（面板 seq）归 View。
async function f_loadHoldDetail(components, id, project) {
  return i_fetchApi(`/api/hold/${encodeURIComponent(id)}`, {}, project ?? components.state.project);
}

// 保存决策草稿：逐项答复一次提交；返回 { unanswered, total, missing?, ready? }（齐备提示归 View）。
async function f_saveHoldAnswers(components, id, answers, project) {
  return i_fetchApi(`/api/hold/${encodeURIComponent(id)}/answer`, {
    method: 'POST',
    body: { answers },
  }, project ?? components.state.project);
}

// 复工：决策齐备后条目回已计划队列（服务端清认领人并追加流转历史）。
async function f_resumeHoldItem(components, id, project) {
  return i_fetchApi(`/api/hold/${encodeURIComponent(id)}/resume`, { method: 'POST', body: {} }, project ?? components.state.project);
}

// 确认完成防呆的决策数据：条目未答计数（读看板条目 hold.unanswered；条目不存在按 0）。
function f_holdUnanswered(components, id) {
  const it = (components.state.board?.items || []).find((x) => x.id === id);
  return it?.hold?.unanswered ?? 0;
}

// 决策面板只收集输入和展示结果；请求归属、忙态和迟到隔离由 action 管理。
function f_createHoldInteractionActions(components) {
  const { state, holdSide, collectHoldAnswers, holdPanelMsg, setHoldSaveBusy, setHoldPanelView,
    renderHoldQuestions, renderHoldProgress, refreshHolds, poll, refreshAfterTransition, toast, uiConfirm } = components;
  async function loadHoldQuestions() {
    const token = holdSide.seq;
    const { id, project } = holdSide;
    setHoldPanelView('loading');
    try {
      const detail = await f_loadHoldDetail({ state }, id, project);
      if (!holdSide.open || token !== holdSide.seq) return;
      renderHoldQuestions(detail);
      setHoldPanelView('form');
    } catch (e) {
      if (!holdSide.open || token !== holdSide.seq) return;
      holdPanelMsg(`决策项读取失败：${e.message}`, true);
      setHoldPanelView('error', e.message);
    }
  }
  async function f_saveHoldAnswers() {
    if (holdSide.busy) return;
    const { id, project, seq } = holdSide;
    const mine = () => holdSide.open && holdSide.seq === seq && holdSide.id === id;
    const answers = collectHoldAnswers();
    if (!answers.length) { holdPanelMsg('请至少填写一项答复再保存', true); return; }
    holdSide.busy = true;
    setHoldSaveBusy(true);
    try {
      const result = await window.ATBActions.holds.saveHoldAnswers({ state }, id, answers, project);
      if (mine()) {
        if (result.unanswered > 0) {
          holdPanelMsg(`草稿已保存，尚缺 ${result.unanswered} 项（${(result.missing || []).join('、')}），复工保持禁用`);
          toast(`草稿已保存，尚缺 ${result.unanswered} 项`);
        } else { holdPanelMsg('决策已齐备，可复工（回到已计划队列）'); toast('决策已齐备，可复工'); }
        renderHoldProgress(result.unanswered, result.total);
      }
      await refreshHolds();
      await poll();
    } catch (e) {
      if (mine()) holdPanelMsg(`保存失败：${e.message}（输入已保留，可重试）`, true);
    } finally {
      if (mine()) { holdSide.busy = false; setHoldSaveBusy(false); }
    }
  }
  async function f_resumeHoldItem(id, { disabled = false, setBusy = () => {} } = {}) {
    if (disabled) return;
    setBusy(true);
    try {
      await window.ATBActions.holds.resumeHoldItem({ state }, id);
      toast(`已复工 ${id}：回到已计划队列，可被 AI 开发重新取单`);
      await refreshAfterTransition();
    } catch (e) { toast(`复工失败：${e.message}`, true); await refreshHolds(); }
    finally { setBusy(false); }
  }
  async function confirmDoneGuard(id) {
    const n = f_holdUnanswered({ state }, id);
    if (!n) return { proceed: true, force: false };
    const ok = await uiConfirm({ title: `尚有 ${n} 项决策未答，仍要确认完成吗？`,
      message: '常规路径是补齐决策并复工；确认后将越过未答决策完成条目（留痕写入 agent-team-board/runtime/holds/decisions/）。',
      confirmText: '仍要确认完成', danger: true });
    return ok ? { proceed: true, force: true } : { proceed: false };
  }
  return { loadHoldQuestions, saveHoldAnswers: f_saveHoldAnswers, resumeHoldItem: f_resumeHoldItem, confirmDoneGuard };
}

// 决策草稿只保存非空答复，答复与补充说明采用同一去空白口径。
function f_normalizeHoldAnswers(inputs) {
  return inputs.map(row => ({ q: row.q, text: String(row.text || '').trim(), note: String(row.note || '').trim() })).filter(row => row.text);
}

// 迁移聚合导出（REQ-20261031-001）：action 桥以默认导入取本模块公共接口对象。
export default { fetchHolds: f_fetchHolds, fetchHold: f_fetchHold, answerHold: f_answerHold, resumeHold: f_resumeHold, cancelHold: f_cancelHold, refreshHoldList: f_refreshHoldList, loadHoldTimeline: f_loadHoldTimeline, loadHoldDetail: f_loadHoldDetail, saveHoldAnswers: f_saveHoldAnswers, resumeHoldItem: f_resumeHoldItem, holdUnanswered: f_holdUnanswered, createHoldInteractionActions: f_createHoldInteractionActions, normalizeHoldAnswers: f_normalizeHoldAnswers };
