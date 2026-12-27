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
// REQ-20261207-003 加载答案读取通道（POST，与 /api/hold 命名空间同口径）：读条目问题文件
// hold-answers.md 并按问题 ID 解析——只读文件，不写决策记录。project 为面板打开时冻结的项目根。
const f_fetchHoldAnswersFile = (components, id, project) =>
  i_fetchApi(`/api/hold/${encodeURIComponent(id)}/answers-file`, { method: 'POST', body: {} }, project ?? components.state.project);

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
      const result = await i_holdsActions.saveHoldAnswers({ state }, id, answers, project);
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
      await i_holdsActions.resumeHoldItem({ state }, id);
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
  // REQ-20261207-003 加载答案：读问题文件 hold-answers.md，按问题 ID 把答复与补充说明各回各框
  // （「答复：」→ 人工答复框，「补充说明：」→ 补充说明框；文件里没有该题或该项时对应输入框不动）。
  // 只改界面显示、不写决策记录（仍需人工点保存决策才落盘）；失败如实提示、表单不动、按钮恢复可点
  // 可重试。面板代 token（holdSide.seq）：busy 期间面板关闭 / 重开 / 换条目后，旧请求的迟到回包
  // 不写新面板（SC-09）。
  async function loadHoldAnswers(d) {
    // 与保存（holdSide.busy，会拦关闭）分开：加载只禁用自身与保存按钮，不占保存忙标志——
    // 加载在途时面板仍可关闭（SC-09 竞态口径）；在途去重靠按钮 disabled + 面板代 token（seq）。
    const btn = document.querySelector('#holdLoadAnswersBtn');
    if (holdSide.busy || btn?.disabled) return;
    const token = holdSide.seq;
    const mine = () => holdSide.open && holdSide.seq === token && holdSide.id === d.itemId;
    const saveBtn = document.querySelector('#holdPanelSave');
    if (btn) btn.disabled = true;
    if (saveBtn) saveBtn.disabled = true;
    try {
      const r = await i_holdsActions.fetchHoldAnswersFile({ state }, d.itemId, holdSide.project);
      if (!mine()) return;
      const answers = r.answers || {};
      let filled = 0;
      for (const field of document.querySelectorAll('#holdQuestions [data-hq]')) {
        const a = answers[field.dataset.hq];
        if (!a) continue;
        let touched = false;
        if (a.answer != null && a.answer !== '') { field.value = a.answer; touched = true; }
        const noteEl = document.querySelector(`#holdQuestions [data-hq-note="${CSS.escape(field.dataset.hq)}"]`);
        if (noteEl && a.note != null && a.note !== '') { noteEl.value = a.note; touched = true; }
        if (touched) filled += 1;
      }
      if (filled) toast(`已从问题文件加载 ${filled} 项答复，保存决策后生效`);
      else if (mine()) holdPanelMsg('问题文件里没有与当前问题对应的答复', true);
      // BUG-20261222-009：回填完成后按读取响应的超长清单即时提示（一处一行：题号 + 栏名 + 实际
      // 字数 + 上限，字数口径与保存校验同源）——「哪一栏超了」不再推迟到「保存决策」才报；超长
      // 内容仍已回填对应输入框供人工在两栏之间搬改，保存校验保持既有兜底不变。多行经面板消息
      // 按行呈现，i18n 逐行命中动态词条（中英同步见 scripts/web/i18n.js）。
      const overruns = Array.isArray(r.overruns) ? r.overruns : [];
      if (overruns.length && mine()) {
        holdPanelMsg(overruns.map((o) =>
          `${o.id} ${o.field === 'note' ? '补充说明' : '答复'} ${o.length} 字，超过上限 ${o.limit} 字`).join('\n'), true);
      }
    } catch (e) {
      if (mine()) toast(e?.message || String(e), true);
    } finally {
      if (mine()) {
        if (btn) btn.disabled = false;
        if (saveBtn) saveBtn.disabled = false;
      }
    }
  }
  return { loadHoldQuestions, loadHoldAnswers, saveHoldAnswers: f_saveHoldAnswers, resumeHoldItem: f_resumeHoldItem, confirmDoneGuard };
}

// 决策草稿只保存非空答复，答复与补充说明采用同一去空白口径。
function f_normalizeHoldAnswers(inputs) {
  return inputs.map(row => ({ q: row.q, text: String(row.text || '').trim(), note: String(row.note || '').trim() })).filter(row => row.text);
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_holdsActions = { fetchHolds: f_fetchHolds, fetchHold: f_fetchHold, answerHold: f_answerHold, resumeHold: f_resumeHold, cancelHold: f_cancelHold, fetchHoldAnswersFile: f_fetchHoldAnswersFile, refreshHoldList: f_refreshHoldList, loadHoldTimeline: f_loadHoldTimeline, loadHoldDetail: f_loadHoldDetail, saveHoldAnswers: f_saveHoldAnswers, resumeHoldItem: f_resumeHoldItem, holdUnanswered: f_holdUnanswered, createHoldInteractionActions: f_createHoldInteractionActions, normalizeHoldAnswers: f_normalizeHoldAnswers };
