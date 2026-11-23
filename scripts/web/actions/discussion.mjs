// 前端业务 action。
const f_DISCUSSION_PHASE_HINT = Object.freeze({
  recording: '逐轮记录中', waiting: '等待纪要', ready: '纪要已生成', drafts: '有待创建草稿',
  error: '纪要读取失败', none: '外部会话中', archived: '成果已保留',
});
const f_discussionDraftKey = (discId, draftId) => `${discId}/${draftId}`;

// REQ-20261007-001：oncall 业务流程。状态与显示回调显式传入，DOM 和控件事件留在 View。
// 工厂只建立闭包；API、计时器与持久化均在用户操作或刷新时执行。
function f_createDiscussionActions(components) {
  const {
    PHASE_HINT = f_DISCUSSION_PHASE_HINT,
    readListScroll = () => 0, setDetailOpen,
    FILTERS = [['discussing'], ['archived']],
    DISC_TABS = [{key:'minutes'},{key:'rounds'},{key:'actions'}], DISC_DEFAULT_TAB = 'minutes',
    detailEditing,
    draftKey = f_discussionDraftKey,
    emitState,

    renderDetail,
    renderDetailNoticeOnly,
    renderList,
    renderView,
    state,
    toast
  } = components;

  function setQuery(q) {
    state.q = String(q || '').trim();
    if (state.board) renderList();
  }

  function i_apiUrl(pathname) {
    const p = state.project;
    if (!p) return pathname;
    return `${pathname}${pathname.includes('?') ? '&' : '?'}project=${encodeURIComponent(p)}`;
  }

  async function api(pathname, opts) {
    const r = await fetch(i_apiUrl(pathname), opts);
    let j = {};
    try { j = await r.json(); } catch { j = {}; /* 响应非 JSON：保持空对象走下方状态码分支 */ }
    if (!r.ok) throw new Error(j.error || `${r.status} ${r.statusText}`);
    return j;
  }

  function phaseHintOf(d) {
    if (d.status === 'archived') return PHASE_HINT.archived;
    return PHASE_HINT[d.phase] || PHASE_HINT.none;
  }

  function searchStats() {
    const discs = state.board?.discussions || [];
    const ql = (state.q || '').toLowerCase();
    const matched = discs.filter((x) => !ql || `${x.id} ${x.title}`.toLowerCase().includes(ql));
  return {
      q: state.q,
      matched: matched.length,
      visible: matched.filter((x) => x.status === state.filter).length,
      total: discs.length,
    };
  }

  async function refreshDetail({ force = false, loading = false, restore = false } = {}) {
    if (!state.selectedId) return;
    const id = state.selectedId;
    if (loading) {
      state.reading = true;
      renderDetailNoticeOnly();
    }
    try {
      const res = await api(`/api/discussion/${encodeURIComponent(id)}`);
      if (state.selectedId !== id) return; // 已切走，丢弃过期响应
      state.reading = false;
      state.detail = res.discussion;
      const sig = JSON.stringify([res.discussion, state.prompt?.kind, state.tab, state.createResults, state.draftEdits]);
      if (!force && sig === state.detailSig) return;
      state.detailSig = sig;
      renderDetail();
    } catch (e) {
      state.reading = false;
      // REQ-20260910-001：恢复路径的失效回落——讨论在刷新间隙被删时静默回列表（不报错、不卡死）
      if (restore) {
        closeDetail();
        return;
      }
      toast(e.message, true);
    }
  }

  function editOf(d, draft) {
    const base = {
      selected: true,
      title: draft.title || '',
      description: draft.description || '',
      repro: draft.repro || '',
      actual: draft.actual || '',
      expected: draft.expected || '',
      acceptance: draft.acceptance || '',
    };
    return { ...base, ...(state.draftEdits[draftKey(d.id, draft.id)] || {}) };
  }

  function doOrganize() {
    const d = state.detail;
    if (!d) return;
    state.prompt = { kind: 'organize' };
    renderDetail();
    toast('已生成整理结论提示词：复制到 Agent 会话重整纪要与可选候选草稿；整理不终止讨论。');
  }

  function doArchiveToggle() {
    const d = state.detail;
    if (!d) return;
    const action = d.status === 'archived' ? 'resume' : 'archive';
    api(`/api/discussion/${encodeURIComponent(d.id)}/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      .then((res) => {
        state.detail = res.discussion;
        state.filter = res.discussion.status; // 归档/恢复后筛选跟随
        emitState(); // REQ-20260910-001：筛选跟随变化通知 app.js 落盘快照
        renderView();
        toast(res.discussion.status === 'archived'
          ? '讨论已归档（无须先生成条目）；纪要与已创建成果仍保留展示。'
          : '讨论已恢复「讨论中」；此前纪要与已生成条目不丢失。');
        poll(state.project, true);
      })
      .catch((e) => toast(e.message, true));
  }

  function doReread() {
    const id = state.selectedId;
    if (!id) return;
    api(`/api/discussion/${encodeURIComponent(id)}/reread`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
      .then(() => refreshDetail({ force: true, loading: true }))
      .catch((e) => toast(e.message, true));
  }

  function doCreate(drafts) {
    const d = state.detail;
    if (!d || state.creating) return;
    const payload = [];
    const problems = [];
    for (const dr of drafts) {
      const e = editOf(d, dr);
      if (!e.selected) continue;
      if (!e.title.trim() || !e.description.trim()) {
        problems.push(`「${dr.title || dr.id}」的标题与描述为必填`);
        continue;
      }
      payload.push({
        id: dr.id, type: dr.type, title: e.title.trim(), description: e.description,
        repro: e.repro, actual: e.actual, expected: e.expected, acceptance: e.acceptance,
      });
    }
    if (problems.length) {
      toast(`请先补全勾选条目的必填字段：${problems.join('；')}`, true);
      if (!payload.length) return;
    }
    if (!payload.length) {
      toast('请先勾选候选条目。');
      return;
    }
    state.creating = true;
    renderDetail();
    api(`/api/discussion/${encodeURIComponent(d.id)}/create-items`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items: payload }),
    })
      .then((res) => {
        state.creating = false;
        state.detail = res.discussion;
        state.createResults = Object.fromEntries((res.results || []).map((r) => [draftKey(d.id, r.draftId), r]));
        state.tab = 'actions'; // 创建完成后回到「后续行动」分区
        renderDetail();
        const ok = (res.results || []).filter((r) => r.ok).length;
        const fail = (res.results || []).length - ok;
        toast(fail
          ? `创建完成：成功 ${ok} 条，失败 ${fail} 条；失败项可单独重试，成功项不会重复创建。`
          : `创建完成：成功 ${ok} 条，均为待接受；刷新或重试不会重复创建。`, fail > 0);
        poll(state.project, true);
      })
      .catch((e) => {
        state.creating = false;
        toast(`创建失败：${e.message}`, true);
        renderDetail();
      });
  }

  async function reveal(id) {
    state.filter = 'discussing';
    await poll(state.project, true);
    if (state.selectedId !== id) openItem(id);
    state.prompt = { kind: 'start' };
    renderDetail();
  }

  async function poll(project, force = false) {
    state.project = project || state.project;
    if (project) state.project = project;
    try {
      const b = await api('/api/discussion/board');
      const sig = JSON.stringify([b.initialized, b.discussions]);
      if (!force && sig === state.boardSig) {
        if (state.selectedId && !detailEditing()) await refreshDetail();
        else if (state.selectedId) state.pendingRefresh = true;
        return;
      }
      state.board = b;
      state.boardSig = sig;
      if (detailEditing()) {
        // 草稿编辑中：只更新列表行（不重建详情 DOM，避免打断输入）；失焦后再整体重绘
        renderList();
        state.pendingRefresh = true;
        return;
      }
      renderView();
      if (state.selectedId) await refreshDetail();
    } catch (error) {
      console.debug('discussion：看板刷新失败（主轮询已有离线指示），保留现有内容', error); // 轮询路径不打断界面
    }
  }

  function openItem(id) {
    if (state.selectedId && state.selectedId !== id) state.listScrollTop = 0; // 换记录不再回旧位置
    state.listScrollTop = readListScroll(); // 保存滚动位置，返回列表恢复
    state.selectedId = id;
    state.detail = null;
    state.detailSig = '';
    state.prompt = null;
    state.tab = DISC_DEFAULT_TAB; // 切换讨论记录：页签回落默认「讨论纪要」
    // 草稿编辑与创建结果按 讨论编号/草稿id 记录，切换记录不丢失（刷新页面才清空）
    setDetailOpen(true);
    emitState(); // REQ-20260910-001：详情打开通知 app.js 落盘快照
    refreshDetail({ loading: true });
  }

  function closeDetail() {
    state.selectedId = null;
    state.detail = null;
    state.detailSig = '';
    state.prompt = null;
    state.tab = DISC_DEFAULT_TAB; // 关闭详情重置默认页签（再次进入从讨论纪要开始）
    setDetailOpen(false);
    emitState(); // REQ-20260910-001：详情关闭通知 app.js 落盘快照
    renderDetail();
    renderList();
  }

  function snapshot() {
    return { filter: state.filter, selectedId: state.selectedId, tab: discTabOf() };
  }

  async function restoreView(snap) {
    if (!snap || typeof snap !== 'object') return;
    if (FILTERS.some(([k]) => k === snap.filter)) state.filter = snap.filter;
    const tab = DISC_TABS.some((p) => p.key === snap.tab) ? snap.tab : DISC_DEFAULT_TAB;
    if (typeof snap.selectedId === 'string' && snap.selectedId) {
      state.selectedId = snap.selectedId;
      state.tab = tab;
      setDetailOpen(true);
      await refreshDetail({ loading: true, restore: true });
    }
  }

  function discTabOf() {
    return DISC_TABS.some((p) => p.key === state.tab) ? state.tab : DISC_DEFAULT_TAB;
  }


  function updateDraft(discId, draftId, input) { const key=draftKey(discId,draftId);state.draftEdits[key]={...(state.draftEdits[key]||{}),...input}; }
  function finishDraftEditing() { if(state.pendingRefresh){state.pendingRefresh=false;renderView();return refreshDetail({force:true});} }
  function createCandidates(createdIds) { if(state.detail)doCreate((state.detail.candidates||[]).filter(x=>!createdIds.has(x.id))); }
  return { updateDraft, finishDraftEditing, createCandidates, openItem, closeDetail, snapshot, restoreView, discTabOf,
    setQuery,
    apiUrl: i_apiUrl,
    api,
    phaseHintOf,
    searchStats,
    refreshDetail,
    editOf,
    doOrganize,
    doArchiveToggle,
    doReread,
    doCreate,
    reveal,
    poll
  };
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_discussionActions = { DISCUSSION_PHASE_HINT: f_DISCUSSION_PHASE_HINT, discussionDraftKey: f_discussionDraftKey, createDiscussionActions: f_createDiscussionActions };
