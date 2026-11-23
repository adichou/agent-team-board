// 前端业务 action。

// REQ-20261007-001：req-disc 业务流程。状态与显示回调显式传入，DOM 和控件事件留在 View。
// 工厂只建立闭包；API、计时器与持久化均在用户操作或刷新时执行。
function f_createReqDiscussionActions(components) {
  const {
    copyPlain,
    latestRound = () => window.ATBActions.items.reqDiscLatestRound({ state: components.state }),
    openPrompt: showPrompt,
    parseBlocks = (md) => window.ATBActions.items.reqDiscParseBlocks(md),
    readerActive,
    render,
    state,
    toast
  } = components;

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

  async function refresh(force = false) {
    if (!readerActive()) return; // 抽屉已切走
    if (state.busy) return; // 操作进行中不打断（下一轮轮询再来）
    let res;
    try {
      res = await api(`/api/req-disc?req=${encodeURIComponent(state.reqId)}`);
    } catch (e) {
      // 网络级失败：保留已读成果，仅在错误变化时重渲染一次（避免每 2 秒打断交互）
      const msg = `读取讨论状态失败：${e.message}`;
      if (msg !== state.actionError) {
        state.actionError = msg;
        render();
      }
      return;
    }
    const hadError = Boolean(state.actionError);
    state.actionError = null;
    const sig = JSON.stringify(res.discussion);
    if (!force && sig === state.sig && !hadError) return; // 无变化不重渲染（不打断选择/滚动）
    state.sig = sig;
    state.data = res.discussion;
    // 新草稿（讨论/轮次/草稿内容变化）→ 勾选重置为默认全勾（有明确共识依据的项）
    const draft = state.data?.outcome?.draft || null;
    const dSig = draft ? `${state.data.id}#${draft.round}#${JSON.stringify(draft.changes)}` : '';
    if (dSig !== state.checkedSig) {
      state.checkedSig = dSig;
      state.checked = new Set((draft?.changes || []).map((c) => String(c.id)));
      state.quote = null;
    }
    render();
  }

  async function onCopyQuote() {
    const q = state.quote;
    if (!q || !state.data) return;
    const d = state.data;
    const round = latestRound();
    const docPath = `${d.projectRoot}/agent-team-board/data/requirements/${d.reqId}/README.md`;
    const text = [
      `${d.reqId} / ${d.id}（第 ${round ? round.no : 1} 轮）`,
      `项目：${d.projectRoot}`,
      `文档：${docPath}`,
      `源行：${q.startLine}${q.endLine > q.startLine ? `–${q.endLine}` : ''}；版本：v${d.readmeVersion}`,
      '原文快照：',
      q.text,
      '',
      '我的问题：',
    ].join('\n');
    // 先落引用快照（复制记录 ≠ 讨论记录），失败不阻断复制但提示
    try {
      await api(`/api/req-disc/${d.id}/quote`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ doc: 'README.md', startLine: q.startLine, endLine: q.endLine, version: d.readmeVersion, text: q.text }),
      });
    } catch (e) {
      toast(`引用快照保存失败：${e.message}`, true);
    }
    const ok = await copyPlain(text);
    if (ok) {
      toast('已复制引用（快照已保存）。请粘贴到原 Agent 会话补充问题。');
      refresh(true);
    } else {
      openPrompt('quote', text);
      toast('自动复制失败：文本已展开，请手工复制。', true);
    }
  }

  async function loadReader() {
    const hadBlocks = Boolean(state.reader.blocks);
    state.reader.loading = !hadBlocks; // 已有内容时不闪加载态，仅后台刷新
    state.reader.error = null;
    if (state.reader.loading) render();
    try {
      const res = await api(`/api/item/${encodeURIComponent(state.reqId)}/doc/README.md`);
      const md = String(res.content ?? '');
      const sig = `${md.length}#${md.slice(0, 64)}#v${state.data?.readmeVersion ?? 1}`;
      if (sig !== state.reader.sig) {
        state.reader.sig = sig;
        state.reader.blocks = parseBlocks(md);
      }
    } catch (e) {
      state.reader.error = e.message;
    } finally {
      state.reader.loading = false;
      render();
    }
  }

  async function onStartDiscussion() {
    state.busy = true;
    state.actionError = '正在创建讨论…';
    render();
    try {
      const res = await api('/api/req-disc/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reqId: state.reqId }),
      });
      state.actionError = null;
      state.sig = JSON.stringify(res.discussion);
      state.data = res.discussion;
      state.checkedSig = '';
      state.checked = new Set();
      openPrompt('start');
      toast(`✓ 已创建讨论 ${res.discussion.id}；请复制启动提示词到 Agent 新会话。`);
      loadReader();
    } catch (e) {
      state.actionError = `创建讨论失败：${e.message}`;
      render();
    } finally {
      state.busy = false;
      render();
    }
  }

  async function onFinishDiscussion() {
    const d = state.data;
    if (!d) return;
    state.busy = true;
    state.actionError = '正在生成收尾提示词…';
    render();
    try {
      const res = await api(`/api/req-disc/${d.id}/finish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      state.actionError = null;
      state.sig = JSON.stringify(res.discussion);
      state.data = res.discussion;
      state.tab = 'minutes';
      openPrompt('finish');
      toast('已生成收尾提示词；请在原 Agent 会话执行，等待纪要与草稿成套发布。');
    } catch (e) {
      state.actionError = `生成收尾提示词失败：${e.message}`;
      render();
    } finally {
      state.busy = false;
      render();
    }
  }

  async function onContinueDiscussion() {
    const d = state.data;
    if (!d) return;
    state.busy = true;
    state.actionError = '正在开启新一轮讨论…';
    render();
    try {
      const res = await api(`/api/req-disc/${d.id}/continue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      state.actionError = null;
      state.tab = 'doc';
      state.prompt = null;
      refresh(true);
      openPrompt('start');
      toast(`已开第 ${res.discussion.rounds.length} 轮；既有归档与应用记录保留，请复制新的启动提示词继续。`);
    } catch (e) {
      state.actionError = `继续讨论失败：${e.message}`;
      render();
    } finally {
      state.busy = false;
      render();
    }
  }

  async function onArchive() {
    const d = state.data;
    if (!d) return;
    state.busy = true;
    state.actionError = '正在归档纪要…';
    render();
    try {
      const res = await api(`/api/req-disc/${d.id}/archive`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      state.actionError = null;
      state.sig = JSON.stringify(res.discussion);
      state.data = res.discussion;
      render();
      toast('纪要已归档（README 未改动；说明修改需独立确认应用）。');
    } catch (e) {
      state.actionError = `归档失败：${e.message}`;
      render();
    } finally {
      state.busy = false;
      render();
    }
  }

  async function onApply() {
    const d = state.data;
    if (!d || !state.checked.size) return;
    const selected = [...state.checked];
    state.busy = true;
    state.actionError = `正在应用 ${selected.length} 项修改…`;
    render();
    try {
      const res = await api(`/api/req-disc/${d.id}/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selected }),
      });
      state.actionError = null;
      if (res.applied?.alreadyApplied) {
        toast('该草稿此前已应用，未重复写入。');
      } else {
        toast(`✓ 已应用 ${selected.length} 项修改（v${res.applied.beforeVersion} → v${res.applied.afterVersion}，旧版已保留）。`);
      }
      state.tab = 'minutes';
      refresh(true);
      loadReader();
    } catch (e) {
      // 失败保留选择与草稿，展示原因（含「说明已变化」基线拦截）供重试或回原会话重新生成
      state.actionError = `应用失败：${e.message}`;
      render();
    } finally {
      state.busy = false;
      render();
    }
  }

  function mount(reqId, project, isSame) {
    if (!isSame) {
      // 新抽屉/切需求：完整重置；同一需求重渲染（条目变化触发 renderDrawer）保留页签、勾选与提示词
      state.data = null;
      state.sig = '';
      state.tab = 'doc';
      state.prompt = null;
      state.busy = false;
      state.actionError = null;
      state.checked = new Set();
      state.checkedSig = '';
      state.quote = null;
      state.reader = { blocks: null, sig: '', error: null, loading: false };
    }
    state.reqId = reqId;
    state.project = project || null;
    refresh(true);
  }
  function setChecked(id, on) { if (state.busy) return; if (on) state.checked.add(String(id)); else state.checked.delete(String(id)); }

  function openPrompt(kind, quoteText) {
    const d = state.data;
    if (kind === 'start') {
      state.prompt = { kind, title: '启动提示词 · 复制到 Agent 新会话', text: d?.startPrompt || '' };
    } else if (kind === 'finish') {
      state.prompt = { kind, title: '收尾提示词 · 复制到原 Agent 会话', text: d?.finishPrompt || '', hint: '请在原 Agent 会话执行；要求同时落盘纪要与说明修改草稿并最后写发布标记。' };
    } else {
      state.prompt = { kind: 'quote', title: '文档引用 · 复制到原会话', text: quoteText || '', hint: '自动复制失败时请手工复制（⌘C / Ctrl+C）。' };
    }
    render();
    showPrompt?.(kind, quoteText);
  }
  function setQuote(quote) { state.quote = quote; render(); }
  function clearQuote() { state.quote = null; }
  return { openPrompt, setQuote, clearQuote, mount, setChecked,
    refresh,
    apiUrl: i_apiUrl,
    api,
    onCopyQuote,
    loadReader,
    onStartDiscussion,
    onFinishDiscussion,
    onContinueDiscussion,
    onArchive,
    onApply
  };
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_reqDiscussionActions = { createReqDiscussionActions: f_createReqDiscussionActions };
