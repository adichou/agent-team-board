// 无界面时也使用生产规则；View 可显式传入配置，业务默认值由 action 持有。
export const BUILD_RULES = Object.freeze({
  STEP_KEYS_ALL: ['plan', 'merge', 'docs', 'docmerge', 'beta', 'release'],
  HASH_RE: /^[0-9a-f]{40}$/i,
  INFO_NAME_MAX: 80,
  INFO_DESC_MAX: 4000,
  RELEASE_POLL_MS: 3000,
  SUMMARY_POLL_MS: 15_000,
  BETA_POLL_MS: 5000,
  MERGE_PARTIAL_LABEL: '代码已并入 · 文档与翻译未合并',
  DOCS_FLOW_LABEL: {
    unsummarized: '未总结', summarizing: '正在总结', summarized: '已总结待审核',
    untranslated: '未翻译', translating: '正在翻译', translated: '已翻译待审核', reviewed: '已审核',
    // REQ-20260922-002 单文件类（LICENSE）三态：不经 AI，人工编写 → 待审核 → 已审核
    unwritten: '未编写', pending: '待审核',
  },
  DOC_KEYS: ['README', 'CHANGELOG', 'FEATURES', 'AGENTS'],
  DOC_SINGLE_KEYS: ['LICENSE'],
  DEFAULT_DOC_LANGS: ['cn', 'en'],
  CUSTOM_DOC_KEY_MAX: 40,
  CUSTOM_DOC_MAX: 20,
  PUBLISHED_READ_ONLY: '已发布，版本计划仅可查看；如需调整请新建版本'
});

// 前端业务 action。

// REQ-20261007-001：build 业务流程。状态与显示回调显式传入，DOM 和控件事件留在 View。
// 工厂只建立闭包；API、计时器与持久化均在用户操作或刷新时执行。
export function createBuildActions(components) {
  const {
    BETA_POLL_MS = BUILD_RULES.BETA_POLL_MS,
    CUSTOM_DOC_KEY_MAX = BUILD_RULES.CUSTOM_DOC_KEY_MAX,
    CUSTOM_DOC_MAX = BUILD_RULES.CUSTOM_DOC_MAX,
    DEFAULT_DOC_LANGS = BUILD_RULES.DEFAULT_DOC_LANGS,
    DOCS_FLOW_LABEL = BUILD_RULES.DOCS_FLOW_LABEL,
    DOC_KEYS = BUILD_RULES.DOC_KEYS,
    DOC_SINGLE_KEYS = BUILD_RULES.DOC_SINGLE_KEYS,
    HASH_RE = BUILD_RULES.HASH_RE,
    INFO_DESC_MAX = BUILD_RULES.INFO_DESC_MAX,
    INFO_NAME_MAX = BUILD_RULES.INFO_NAME_MAX,
    MERGE_PARTIAL_LABEL = BUILD_RULES.MERGE_PARTIAL_LABEL,
    PUBLISHED_READ_ONLY = BUILD_RULES.PUBLISHED_READ_ONLY,
    RELEASE_POLL_MS = BUILD_RULES.RELEASE_POLL_MS,
    SUMMARY_POLL_MS = BUILD_RULES.SUMMARY_POLL_MS,
    closeEditDialog,
    copyText,
    doEditRefresh,
    doEditSwitch,
    focusPlanError = () => {},
    focusPlanEditor = () => {},
    applyPendingRestore = () => {},
    openLicensePicker,
    readPublishVersion,
    readPushRemote,
    render,
    renderPreservingDocsScroll,
    short = (hash) => String(hash || '').slice(0, 8),
    STEP_KEYS_ALL = BUILD_RULES.STEP_KEYS_ALL,
    state,
    syncAnswerDraft = () => {},
    syncPlanEditDraft = () => {},
    toast
  } = components;
  const post = (path, body) => api(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  const errOf = async (r, fallback) => {
    const data = await r.json().catch(() => ({}));
    return data.error || `${fallback}（${r.status}）`;
  };
  const pfOf = (v) => (state.pf && state.pf.verId === v.id ? state.pf : null);
  const docsMergedOf = (v) => !!(v && v.docsMerge && v.docsMerge.commitHash);
  const releasedOf = (v) => !!(v && (v.released || v.release?.published));
  const publishedOf = (v) => !!v?.release?.published;

  function selectVersion(id) {
    state.selVerId = id;
    state.edit = null;
    state.planEdit = null; // REQ-20260921-014：切换版本丢弃概况页签未保存编辑（不误保存）
    state.rel = null;
    state.pf = null;
    stopSummaryTimer(); // REQ-20260921-008：旧版本 AI 总结进度轮询停止
    stopReleasePoll(); // BUG-20260928-012：旧版本发布执行轮询停止
    resetItemsList();
  }

  function resetItemsList() {
    state.itemsQuery = '';
    state.itemsQueryInput = '';
    state.itemsPage = 1;
  }

  async function enter(project) {
    const changed = project !== state.project;
    if (changed) {
      Object.assign(state, {
        project: project ?? null, phase: 'loading', error: null, data: null, tab: 'versions',
        selVerId: null, edit: null, createPanel: null, addPanel: null, answer: null,
        planEdit: null, // REQ-20260921-014：切换项目丢弃概况页签未保存编辑
        itemsQuery: '', itemsQueryInput: '', itemsPage: 1, // REQ-20260915-003：关联列表搜索分页随项目切换重置
        // BUG-20260915-014：详情页签与发布数据随项目切换重置（页签回概况，旧项目记录不串用）；
        // REQ-20260920-003：五步流程与官网轮询随项目切换重置（step 回 plan）
        step: 'plan', rel: null, pf: null,
        releaseFlow: null, // BUG-20260928-012：发布直线流程弹窗随项目切换关闭（链路按 flow 身份自行中止）
        mergeConfirm: null, pushConfirm: null, mergeBusy: false,
        deleteConfirm: null, deleteBusy: false,
        branches: null, branchesPhase: 'idle', branchesError: null,
        logBranch: null, branchLog: null, logPhase: 'idle', logError: null,
        logPage: 1, logPageSize: 50, logRetryTarget: null, // BUG-20260914-009：分页状态随项目切换重置
        logQuery: '', logQueryInput: '', // REQ-20260914-002：搜索状态随项目切换重置
        logSelected: null, // REQ-20260920-001：拓扑图选中节点随项目切换重置
        syncBusy: false, pushBusy: false,
        remoteSynced: false, // BUG-20260914-006：本会话是否已成功同步远端——空态区分依据
        lastSync: null, // BUG-20260914-011：同步结果明细（pushed/failed/skipped）随项目切换重置
        rendered: false, pendingRestore: state.pendingRestore,
      });
      stopReleasePoll(); // BUG-20260928-012：切换项目停止旧项目发布执行轮询
      render(); // 拉取前先呈现加载态
    }
    refreshWorkspaceApps(); // BUG-20260913-005：宿主探测预热（fire-and-forget，loaded 后为 no-op）
    if (!state.data || changed) {
      await refresh();
      if (state.pendingRestore && state.phase === 'ready') {
        applyPendingRestore();
        render();
      }
      return;
    }
    if (!state.rendered) render();
  }

  function selectBranch(branch, page = 1) {
    if (branch !== state.logBranch) {
      state.logQuery = '';
      state.logQueryInput = '';
      state.logSelected = null; // REQ-20260920-001：切分支清空拓扑图选中节点
    }
    state.logBranch = branch;
    return loadLog(page);
  }

  function setLogSearchMode(mode) {
    const m = mode === 'filter' ? 'filter' : 'highlight';
    if (m === state.logSearchMode) return;
    state.logSearchMode = m;
    if (state.logQuery) return loadLog(1);
    render();
  }

  function submitLogSearch() {
    if (state.logPhase === 'loading') return;
    state.logQuery = String(state.logQueryInput || '').trim();
    return loadLog(1);
  }

  function clearLogSearch() {
    if (state.logPhase === 'loading') return;
    state.logQuery = '';
    state.logQueryInput = '';
    return loadLog(1);
  }

  function gotoLogPage(page) {
    if (!state.logBranch) return;
    const total = Number(state.branchLog?.total ?? 0);
    const pages = Math.max(1, Math.ceil(total / state.logPageSize));
    const p = Math.max(1, Math.min(pages, Math.floor(page) || 1));
    if (p === state.logPage && state.logPhase === 'idle' && !state.logError) return;
    loadLog(p);
  }

  function retryLogPage() {
    const target = state.logRetryTarget;
    state.logRetryTarget = null;
    loadLog(target ?? state.logPage);
  }

  function setLogPageSize(size) {
    const n = [20, 50, 100].includes(Number(size)) ? Number(size) : 50;
    if (n === state.logPageSize && !state.logError) return;
    state.logPageSize = n;
    if (state.logBranch) loadLog(1); // 换每页条数回第一页
  }

  // 收集后的表单值作为 action 输入，后台刷新不覆盖尚未保存的草稿。
  function updatePlanDraft(input) {
    const draft = state.planEdit;
    if (!draft || draft.busy) return false;
    if (Object.hasOwn(input, 'name')) draft.name = String(input.name ?? '');
    if (Object.hasOwn(input, 'description')) draft.description = String(input.description ?? '');
    return true;
  }
  function updateAnswerDraft(input) {
    const answer = state.answer;
    if (!answer?.draft || answer.busy) return false;
    if (Object.hasOwn(input, 'name')) answer.draft.name = String(input.name ?? '');
    if (Object.hasOwn(input, 'description')) answer.draft.description = String(input.description ?? '');
    return true;
  }

  function openPlanEdit() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    if (!v) return;
    if (v.status === 'merging') { toast('版本合并中，暂不可修改', true); return; }
    state.edit = null;
    state.planEdit = { id: v.id, name: v.name ?? '', description: v.description ?? '', error: null, busy: false };
    render();
    focusPlanEditor();
  }

  function openAnswerModal(verId) {
    if (blockPublished(verId ? findVersion(verId) : selVersion())) return;
    const v = verId ? findVersion(verId) : selVersion();
    if (!v) return;
    if (v.status === 'merging' || releasedOf(v)) return;
    state.answer = { verId: v.id, text: '', parsed: null, draft: null, error: null, busy: false, copied: false };
    render();
    refreshWorkspaceApps(); // BUG-20260913-005：入口探测（fire-and-forget；loaded / 进行中 / 已失败不重探）
  }

  function parseAnswerPreview(text) {
    const a = state.answer;
    if (!a || a.busy) return;
    a.text = text ?? a.text;
    const r = parseAnswer(a.text);
    if (!r.ok) {
      a.parsed = null;
      a.draft = null;
      a.error = r.error; // 原文保留在输入框，可在弹窗内修改重试
    } else {
      a.parsed = r;
      // REQ-20260913-006：以最新解析结果预填编辑表单，覆盖未保存的手工修改——
      // 回答原文是唯一解析来源，避免两处编辑互相覆盖产生歧义
      a.draft = { name: r.name, description: r.description };
      a.error = null;
    }
    // 解析结果即最新事实：跳过草稿回同步，防止旧 DOM 输入值覆盖刚解析的预填值
    render(false);
  }

  function setStep(step) {
    const s = STEP_KEYS_ALL.includes(step) ? step : 'plan';
    // REQ-20260921-014：切换步骤丢弃概况页签未保存编辑（同一步骤重复点击不丢草稿）
    if (s !== state.step) state.planEdit = null;
    state.step = s;
    stopSummaryTimer();
    stopReleasePoll(); // BUG-20260928-012：离开发布步停止执行轮询（返回由 render 自愈重启）
    stopBetaPoll(); // REQ-20260929-004：离开内测步停止内测轮询
    render();
    if (s === 'docs' || s === 'merge' || s === 'docmerge' || s === 'beta' || s === 'release') ensurePublishPlan();
    if (s === 'docs') startSummaryTimer();
    if (s === 'beta') ensureBetaPoll();
    if (s === 'release') {
      ensureReleaseData(); // BUG-20260928-012：发布数据就绪后自愈执行轮询（含恢复场景）
    }
  }

  function setQuery(q) {
    state.query = String(q || '');
    render();
  }

  function searchStats() {
    const q = state.query.trim().toLowerCase();
    const all = state.data?.versions || [];
    if (!q) return null;
    return { matched: filteredVersions().length, total: all.length };
  }

  function api(path, opts = {}) {
    const sep = path.includes('?') ? '&' : '?';
    const project = state.project ? `${sep}project=${encodeURIComponent(state.project)}` : '';
    return fetch(`/api/build${path}${project}`, opts);
  }

  function doneCandidates(items) {
    return (items || []).filter((x) => x.status === 'done');
  }

  function occupiedItemIds(versions) {
    const set = new Set();
    for (const v of versions || []) {
      for (const it of v.items || []) set.add(it.itemId);
    }
    return set;
  }

  function selectableCandidates(items) {
    return doneCandidates(items);
  }

  function commitsOf(it) {
    return Array.isArray(it?.commits) && it.commits.length ? it.commits : (it?.commit ? [it.commit] : []);
  }

  function autoAssociationOf(it) {
    const meta = (Array.isArray(it?.commitMeta) ? it.commitMeta : [])
      .filter((m) => m && HASH_RE.test(String(m.hash || '')));
    if (meta.length) {
      return meta.map((m) => ({
        hash: String(m.hash).toLowerCase(),
        subject: String(m.subject || ''),
        source: m.source === 'attribution' ? 'attribution' : 'ledger',
      }));
    }
    const broad = (Array.isArray(it?.broadCommits) ? it.broadCommits : [])
      .filter((m) => m && HASH_RE.test(String(m.hash || '')))
      .map((m) => ({ hash: String(m.hash).toLowerCase(), subject: String(m.subject || '') }));
    const legacy = broad.length
      ? broad
      : (Array.isArray(it?.commits) ? it.commits : [])
        .filter((h) => HASH_RE.test(String(h || '')))
        .map((h) => ({ hash: String(h).toLowerCase(), subject: '', source: 'fallback' }));
    if (Array.isArray(it?.broadCommits)) {
      // 正常链路：自动集为空且存在宽口径命中 → 回退关联最新 1 个（旧→新数组的末位）
      const pick = legacy[legacy.length - 1];
      return pick ? [{ ...pick, source: 'fallback' }] : [];
    }
    return legacy; // 旧形态防御：已知提交整组关联
  }

  function broadHitsOf(it) {
    return (Array.isArray(it?.broadCommits) ? it.broadCommits : [])
      .filter((m) => m && HASH_RE.test(String(m.hash || '')))
      .map((m) => ({ hash: String(m.hash).toLowerCase(), subject: String(m.subject || '') }));
  }

  function filterVersionItems(items, q) {
    const list = items || [];
    const kw = String(q || '').trim().toLowerCase();
    if (!kw) return list;
    return list.filter((it) => `${it.itemId}\t${it.title || ''}\t${commitsOf(it).join('\t')}`.toLowerCase().includes(kw));
  }

  function buildPrompt(v) {
    const lines = [];
    lines.push('请为看板版本（版本号与素材见运行参数）生成「版本名称」与「版本描述」。');
    lines.push('请综合运行参数给出的当前信息与关联条目，给出更完整的版本名称与描述；只按以下格式回答，不要附加其他内容：');
    lines.push('版本名称：<一行>');
    lines.push('版本描述：<可多行>');
    lines.push('');
    lines.push('运行参数（随版本变化，占位符以本区实际值为准）：');
    lines.push(`看板版本：${v.id}`);
    lines.push(`当前信息：名称「${v.name || '（空）'}」；描述「${v.description || '（空）'}」。`);
    lines.push('关联条目：');
    for (const it of v.items || []) lines.push(`- ${it.itemId} ${it.title || ''}（${commitsOf(it).length ? `commit ${commitsOf(it).map((h) => short(h)).join(' ')}` : '暂无关联提交'}）`);
    return lines.join('\n');
  }

  function parseAnswer(text) {
    const raw = String(text || '');
    const nameM = raw.match(/(?:^|\n)\s*版本名称\s*[:：]\s*(.*)/);
    if (!nameM) {
      return { ok: false, error: '未解析到「版本名称：」行：请检查回答是否按提示词约定格式（版本名称：… / 版本描述：…），或关闭弹窗改用手动编辑。' };
    }
    const descM = raw.match(/(?:^|\n)\s*版本描述\s*[:：]\s*\n?([\s\S]*)/);
    return {
      ok: true,
      name: nameM[1].trim(),
      description: descM ? descM[1].replace(/\s+$/, '') : '',
    };
  }

  async function refresh() {
    const prevSel = state.selVerId;
    try {
      const r = await api('/state');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      state.data = data;
      state.phase = 'ready';
      state.error = null;
      // 选中版本失效回落：无选中或已删除 → 取列表最新（缓存仍在时恢复浏览态）
      const ids = new Set((data.versions || []).map((v) => v.id));
      if (!state.selVerId || !ids.has(state.selVerId)) {
        state.selVerId = (data.versions || [])[0]?.id || null;
      }
    } catch (e) {
      state.phase = state.data ? 'ready' : 'error';
      state.error = e.message;
    }
    // REQ-20260915-003：选中版本变化（回落 / 删除后失效）时按切换版本口径重置关联列表；
    // 同版本刷新（移出条目等数据操作后）保留搜索条件，仅由渲染层校正越界页码
    if (state.selVerId !== prevSel) resetItemsList();
    render();
  }

  async function loadBranches() {
    state.branchesPhase = 'loading';
    state.branchesError = null;
    render();
    try {
      const r = await api('/branches');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      state.branches = data;
      state.branchesPhase = 'idle';
    } catch (e) {
      state.branchesPhase = 'error';
      state.branchesError = e.message;
    }
    render();
  }

  async function loadLog(page = 1) {
    const branch = state.logBranch;
    if (!branch) return;
    const prev = { page: state.logPage, data: state.branchLog, branch: state.branchLog?.branch };
    state.logPage = Math.max(1, Math.floor(page) || 1);
    state.logPhase = 'loading';
    state.logError = null;
    render();
    try {
      const size = state.logPageSize;
      const q = state.logQuery ? `&q=${encodeURIComponent(state.logQuery)}&mode=${state.logSearchMode}` : '';
      const r = await api(`/branch-log?branch=${encodeURIComponent(branch)}&limit=${size}&offset=${(state.logPage - 1) * size}${q}`);
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      state.branchLog = data;
      state.logPhase = 'idle';
      state.logRetryTarget = null;
    } catch (e) {
      state.logError = e.message;
      if (prev.data && prev.branch === branch) {
        // 翻页/换页失败：保留已加载页内容与页码，重试重发目标页
        state.logPage = prev.page;
        state.logPhase = 'idle';
        state.logRetryTarget = Math.max(1, Math.floor(page) || 1);
      } else {
        state.branchLog = null;
        state.logPhase = 'error';
      }
    }
    render();
  }

  function suggestNextVersion() {
    let best = null;
    for (const v of state.data?.versions || []) {
      const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v.version || ''));
      if (!m) continue;
      const cur = [Number(m[1]), Number(m[2]), Number(m[3])];
      if (!best
        || cur[0] > best[0]
        || (cur[0] === best[0] && (cur[1] > best[1] || (cur[1] === best[1] && cur[2] > best[2])))) best = cur;
    }
    return best ? `${best[0]}.${best[1]}.${best[2] + 1}` : '0.1.0';
  }

  async function openCreatePanel() {
    // REQ-20260927-002：关联提交整组自动关联——勾选即关联该条目全部自动口径提交（候选行
    // commitMeta 直读），无逐个提交默认选中逻辑（旧 commits[it.itemId] = it.commits[0] 移除）。
    state.createPanel = { candidates: null, picked: new Set(), broadOpen: new Set(), name: '', version: suggestNextVersion(), totalDone: null, busy: false, error: null, loadError: null };
    render();
    try {
      const r = await api('/candidates');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      const occupied = occupiedItemIds(state.data?.versions); // BUG-20260914-004：已纳入任一版本的条目不进候选
      state.createPanel.candidates = doneCandidates(data.items || []).filter((x) => !occupied.has(x.itemId)); // BUG-20260913-001：仅 done 条目进候选
      state.createPanel.totalDone = Number.isInteger(data.totalDone) ? data.totalDone : null;
    } catch (e) {
      state.createPanel.loadError = e.message;
    }
    render();
  }

  function pickItem(panelKey, itemId, on) {
    const p = state[panelKey];
    if (!p) return;
    if (on) p.picked.add(itemId); else p.picked.delete(itemId);
    render();
  }

  function pickAll(panelKey, on) {
    const p = state[panelKey];
    if (!p || !p.candidates) return 0;
    const selectable = selectableCandidates(p.candidates);
    for (const it of selectable) {
      if (on) p.picked.add(it.itemId); else p.picked.delete(it.itemId);
    }
    render();
    return p.candidates.length - selectable.length;
  }

  function toggleBroadHits(panelKey, itemId) {
    const p = state[panelKey];
    if (!p) return;
    if (p.broadOpen.has(itemId)) p.broadOpen.delete(itemId); else p.broadOpen.add(itemId);
    render();
  }

  async function submitCreate(input) {
    const p = state.createPanel;
    if (!p || p.busy) return;
    if (input) {
      if (Object.hasOwn(input, 'name')) p.name = String(input.name ?? '');
      if (Object.hasOwn(input, 'version')) p.version = String(input.version ?? '');
    }
    // REQ-20260927-002：payload 条目 commits 为整组自动关联提交数组（每项 40 位 hash），
    // 不再有单值 commit 选择；两面板（创建版本 / 添加条目）行为一致。
    const items = [...p.picked].map((itemId) => ({
      itemId,
      commits: autoAssociationOf((p.candidates || []).find((x) => x.itemId === itemId)).map((m) => m.hash),
    }));
    if (!items.length) {
      p.error = '请至少勾选一个条目';
      render();
      return;
    }
    p.busy = true;
    p.error = null;
    render();
    try {
      const r = await post('/version', { name: p.name, version: String(p.version || '').trim(), items });
      if (!r.ok) throw new Error(await errOf(r, '创建失败'));
      state.createPanel = null;
      state.selVerId = null; // refresh 后自动选中最新（即刚创建的）
      toast('✓ 版本计划已创建');
      await refresh();
    } catch (e) {
      p.busy = false;
      p.error = e.message;
      render();
    }
  }

  function findVersion(id) {
    return (state.data?.versions || []).find((v) => v.id === id) || null;
  }

  function selVersion() {
    return findVersion(state.selVerId);
  }

  async function saveInfo(id, patch) {
    if (blockPublished(findVersion(id))) return;
    try {
      const r = await post('/version/save', { id, ...patch });
      if (!r.ok) throw new Error(await errOf(r, '保存失败'));
      toast('✓ 已保存版本信息');
      await refresh();
      return true;
    } catch (e) {
      toast(`✕ 保存失败：${e.message}`, true); // ✕ 前缀为失败口径：错误样式（REQ-20260913-006 与弹窗反馈一致）
      return false;
    }
  }

  function validateVersionInfo(name, description) {
    const n = String(name ?? '').trim();
    const d = String(description ?? '');
    if (!n) return { field: 'name', error: '版本名称不能为空' };
    if (n.length > INFO_NAME_MAX) return { field: 'name', error: `版本名称不超过 ${INFO_NAME_MAX} 字` };
    if (d.length > INFO_DESC_MAX) return { field: 'desc', error: `版本描述不超过 ${INFO_DESC_MAX} 字` };
    return null;
  }

  function planEditOf(v) {
    return state.planEdit && state.planEdit.id === v?.id ? state.planEdit : null;
  }

  function cancelPlanEdit() {
    const pe = state.planEdit;
    if (!pe || pe.busy) return;
    state.planEdit = null;
    render();
  }

  async function submitPlanEdit(input) {
    if (blockPublished(selVersion())) return;
    const pe = state.planEdit;
    if (!pe || pe.busy) return;
    if (input) Object.assign(pe, { name: input.name, description: input.description });
    else syncPlanEditDraft();
    const bad = validateVersionInfo(pe.name, pe.description);
    if (bad) {
      pe.error = bad.error;
      render();
      focusPlanError(bad.field);
      return;
    }
    pe.busy = true;
    pe.error = null;
    render();
    try {
      const r = await post('/version/save', { id: pe.id, name: pe.name, description: pe.description });
      if (!r.ok) throw new Error(await errOf(r, '保存失败'));
      state.planEdit = null;
      toast('✓ 已保存版本信息');
      await refresh(); // 成功就地刷新：详情头部 / 概况页签 / 左侧版本列表同步更新
    } catch (e) {
      pe.busy = false;
      pe.error = e.message;
      render();
      toast(`✕ 保存失败：${e.message}`, true);
    }
  }

  async function itemAction(action, payload) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    if (!v) return;
    try {
      const r = await post('/version/items', { id: v.id, action, ...payload });
      if (!r.ok) throw new Error(await errOf(r, '操作失败'));
      toast(action === 'remove' ? '✓ 已移出条目' : action === 'add' ? '✓ 已添加条目' : '✓ 已更新 commit 关联');
      await refresh();
    } catch (e) {
      toast(`✕ ${e.message}`);
    }
  }

  async function openAddPanel() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    if (!v) return;
    // REQ-20260927-002：与创建面板同口径——整组自动关联，无逐个提交默认选中逻辑。
    state.addPanel = { verId: v.id, candidates: null, picked: new Set(), broadOpen: new Set(), totalDone: null, busy: false, error: null, loadError: null };
    render();
    try {
      const r = await api('/candidates');
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      const have = new Set(v.items.map((x) => x.itemId));
      const occupied = occupiedItemIds(state.data?.versions); // BUG-20260914-004：其他版本占用条目同样排除
      // BUG-20260913-001：与新建版本同口径——仅 done 条目进候选，且排除已在本版本中的条目；
      // BUG-20260914-004：再排除已纳入任一版本（含本版本与其他版本）的条目
      state.addPanel.candidates = doneCandidates(data.items || []).filter((x) => !have.has(x.itemId) && !occupied.has(x.itemId));
      state.addPanel.totalDone = Number.isInteger(data.totalDone) ? data.totalDone : null;
    } catch (e) {
      state.addPanel.loadError = e.message;
    }
    render();
  }

  async function submitAdd() {
    if (blockPublished(selVersion())) return;
    const p = state.addPanel;
    if (!p) return;
    // REQ-20260927-002：与创建面板一致——payload 条目 commits 为整组自动关联提交数组。
    const items = [...p.picked].map((itemId) => ({
      itemId,
      commits: autoAssociationOf((p.candidates || []).find((x) => x.itemId === itemId)).map((m) => m.hash),
    }));
    if (!items.length) {
      p.error = '请至少勾选一个条目';
      render();
      return;
    }
    p.busy = true;
    p.error = null;
    render();
    try {
      const r = await post('/version/items', { id: p.verId, action: 'add', items });
      if (!r.ok) throw new Error(await errOf(r, '添加失败'));
      state.addPanel = null;
      toast('✓ 已添加条目');
      await refresh();
    } catch (e) {
      p.busy = false;
      p.error = e.message;
      render();
    }
  }

  async function refreshWorkspaceApps(force = false) {
    const w = state.workspaceApps;
    if (w.loaded || w.probing || (w.failed && !force)) return;
    w.probing = true;
    w.failed = false;
    try {
      const r = await fetch('/api/workspace/apps'); // 全局只读接口（不挂 /api/build 前缀）
      if (!r.ok) throw new Error(`探测失败（${r.status}）`);
      const d = await r.json();
      w.zcode = !!d.zcode;
      w.codex = !!d.codex;
      w.loaded = true;
    } catch {
      w.failed = true; // 保持未知：不置 loaded、不当作未安装；手动「重新检测」恢复
    } finally {
      w.probing = false;
      // 入口只在回填弹窗内：仅在弹窗打开时刷最终态；刷前先保留未解析草稿防丢输入
      if (state.answer) { syncAnswerDraft(); render(); }
    }
  }

  async function applyParsed(input) {
    if (blockPublished(findVersion(state.answer?.verId))) return;
    const a = state.answer;
    if (!a?.parsed || a.busy) return;
    if (input) a.draft = { name: input.name, description: input.description };
    else syncAnswerDraft(); // 以编辑框当前值为准（含测试直调等未触发 input 事件的路径）
    const name = String(a.draft?.name ?? '');
    if (!name.trim()) {
      render(); // 显即时错误并禁用应用，不发保存请求
      return;
    }
    a.busy = true;
    render();
    const ok = await saveInfo(a.verId, { name, description: String(a.draft?.description ?? '') });
    if (ok) {
      state.answer = null;
      toast('✓ 已应用回填：版本名称与描述已更新');
    } else {
      a.busy = false; // 失败：弹窗与编辑内容保留，可修改后重试
    }
    render();
  }

  function mergeBlockReason(v) {
    if (!v) return '';
    if (state.mergeBusy || v.status === 'merging') return '合并中，请勿重复触发';
    if (releasedOf(v)) return '已正式发布，不可再合并（如需调整请新建版本）';
    const p = pfOf(v)?.plan || null;
    const gate = p ? (p.steps || []).find((s) => s.key === 'merge') : null;
    if (gate?.locked) return gate.reason || '前置条件未满足';
    if (p && p.currentBranch !== 'dev') {
      return p.currentBranch
        ? `当前分支是 ${p.currentBranch}，不在 dev：请自行切换回 dev 后重试（不自动切分支）`
        : '当前处于 detached HEAD，不在 dev：请自行切换回 dev 后重试（不自动切分支）';
    }
    return '';
  }

  function openMergeConfirm(verId) {
    const v = verId ? findVersion(verId) : selVersion();
    if (!v) {
      toast('未找到该版本（可能已被删除）：请刷新页面后重试', true);
      return;
    }
    const reason = mergeBlockReason(v);
    if (reason) {
      toast(reason, true);
      return;
    }
    state.mergeConfirm = { verId: v.id };
    render();
  }

  async function doMerge() {
    // BUG-20260920-006：先查全局合并执行中（防重复触发的真实保护仍在此状态守卫）——
    // 执行中再点（含确认键双击）提示勿重复触发，不再静默；
    // 确认时版本已不存在（删除后残留触发）关闭弹窗并提示刷新。
    if (state.mergeBusy) {
      toast('合并中，请勿重复触发', true);
      return;
    }
    const v = findVersion(state.mergeConfirm?.verId);
    if (!v) {
      state.mergeConfirm = null;
      toast('未找到该版本（可能已被删除）：请刷新页面后重试', true);
      render();
      return;
    }
    state.mergeConfirm = null;
    state.mergeBusy = true;
    render();
    try {
      const r = await post('/version/merge', { id: v.id });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `合并失败（${r.status}）`);
      if (data.version?.status === 'merged') toast(`✓ 已合并入 main（${v.id}）`);
      else toast(`✕ 合并失败：${data.version?.merge?.error || '详见版本详情'}`);
      if (data.version?.mergeWarnings?.length) toast(`⚠ ${data.version.mergeWarnings[0]}`);
    } catch (e) {
      toast(`✕ 合并失败：${e.message}`);
    } finally {
      state.mergeBusy = false;
      await refresh();
    }
  }

  async function doDocsMerge(verId) {
    if (blockPublished(selVersion())) return;
    const v = verId ? findVersion(verId) : selVersion();
    if (!v) {
      toast('未找到该版本（可能已被删除）：请刷新页面后重试', true);
      return;
    }
    const pf = pfOf(v);
    if (!pf || pf.dmBusy) return;
    if (v.status === 'merging') {
      toast('合并中，请勿重复触发', true);
      return;
    }
    if (releasedOf(v)) {
      toast('已正式发布，范围锁定（如需调整请新建版本）', true);
      return;
    }
    pf.dmBusy = true;
    render();
    try {
      const r = await post('/docs/merge', { id: v.id });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `文档合并失败（${r.status}）`);
      if (data.alreadyIncluded) toast(`✓ 文档已合并入 main（重试幂等，不重复执行；${v.id}）`);
      else toast(`✓ 文档已合并入 main（${v.id}）`);
    } catch (e) {
      toast(`✕ 文档合并失败：${e.message}`, true);
    } finally {
      pf.dmBusy = false;
      await refresh();
      await ensurePublishPlan(true);
      if (state.pf) render();
    }
  }

  function openDeleteConfirm(verId) {
    if (blockPublished(verId ? findVersion(verId) : selVersion())) return;
    const v = verId ? findVersion(verId) : selVersion();
    if (!v || state.deleteConfirm || state.deleteBusy || state.mergeBusy) return;
    state.deleteConfirm = { verId: v.id };
    render();
  }

  async function doDelete() {
    if (blockPublished(findVersion(state.deleteConfirm?.verId))) return;
    const v = findVersion(state.deleteConfirm?.verId);
    if (!v || state.deleteBusy) return;
    state.deleteBusy = true;
    render();
    try {
      const r = await post('/version/delete', { id: v.id });
      if (!r.ok) throw new Error(await errOf(r, '删除失败'));
      state.deleteConfirm = null;
      toast(`✓ 已删除版本（${v.id}）`);
      await refresh();
    } catch (e) {
      state.deleteConfirm = null;
      toast(`✕ 删除失败：${e.message}`, true);
    } finally {
      state.deleteBusy = false;
      render();
    }
  }

  function openPublishConfirm(verId) {
    if (blockPublished(verId ? findVersion(verId) : selVersion())) return;
    const v = verId ? findVersion(verId) : selVersion();
    if (!v) return;
    if (v.status !== 'merged') {
      toast('仅已合并（merged）的版本计划可发布：请先完成「合并入 main」', true);
      return;
    }
    if (state.releaseFlow) return; // 直线流程弹窗已开（检查 / 确认 / 未通过反馈中）
    const rel = relOf(v);
    if ((rel?.runs || []).some((r) => ['running', 'prechecking'].includes(r.status))) return; // 已在发布执行中
    // REQ-20260929-002：发布不再要求配置官网仓库（「未配置官网仓库」守卫与提示删除）。
    const version = v.version ? String(v.version).replace(/^v/, '') : '';
    // busy 由 doPublishCheck 自管（请求进行中防重复）；此处只定 phase：有版本号直接检查
    state.releaseFlow = { verId: v.id, version, phase: version ? 'checking' : 'version', checks: null, runId: null, fingerprint: null, planSteps: null, error: null, busy: false };
    render();
    if (version) doPublishCheck();
  }

  function closePublishFlow() {
    const flow = state.releaseFlow;
    if (!flow || flow.busy) return;
    state.releaseFlow = null;
    render();
  }

  function retryPublish() {
    const v = selVersion();
    if (!v) return;
    return openPublishConfirm(v.id);
  }

  function defaultRel(verId) {
    return {
      verId, seq: 0, phase: 'idle', error: null, runs: null, config: null,
      publishError: null,
    };
  }

  function relOf(v) {
    return state.rel && state.rel.verId === v.id ? state.rel : null;
  }

  async function ensureReleaseData(force = false) {
    const v = selVersion();
    if (!v || !state.project) return;
    let rel = relOf(v);
    if (!rel) { rel = defaultRel(v.id); state.rel = rel; }
    if (!force && (rel.phase === 'loading' || (rel.phase === 'ready' && rel.runs))) return;
    const seq = ++rel.seq;
    rel.phase = 'loading';
    rel.error = null;
    render();
    try {
      const r = await fetch(`/api/build-publish/state?project=${encodeURIComponent(state.project)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.rel !== rel || rel.seq !== seq) return;
      rel.config = data.config || {};
      rel.runs = (data.runs || []).filter((x) => x.bldId === v.id);
      rel.phase = 'ready';
    } catch (e) {
      if (state.rel !== rel || rel.seq !== seq) return;
      rel.runs = null;
      rel.phase = 'error';
      rel.error = e.message;
      render();
      return;
    }
    render();
    ensureReleasePoll(); // BUG-20260928-012：发现活动发布（含恢复场景）即启动执行轮询
  }

  function stopReleasePoll() {
    if (state.releasePollTimer) { clearInterval(state.releasePollTimer); state.releasePollTimer = null; }
  }

  function ensureReleasePoll() {
    if (state.releasePollTimer || typeof setInterval !== 'function') return; // 测试沙箱无定时器：跳过
    if (state.step !== 'release') return;
    const rel = state.rel;
    if (!rel || rel.phase !== 'ready' || !(rel.runs || []).some((r) => ['running', 'prechecking'].includes(r.status))) return;
    state.releasePollTimer = setInterval(() => { releasePoll(); }, RELEASE_POLL_MS);
  }

  async function releasePoll() {
    const rel = state.rel;
    const v = selVersion();
    const active = (rel?.runs || []).find((r) => ['running', 'prechecking'].includes(r.status));
    if (!rel || !v || rel.verId !== v.id || !active || state.step !== 'release' || !state.project) {
      stopReleasePoll();
      return;
    }
    try {
      const r = await fetch(`/api/build-publish/run/${encodeURIComponent(active.id)}?project=${encodeURIComponent(state.project)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return; // 单轮失败静默，下轮再试
      if (state.rel !== rel) return; // 迟到响应：版本 / 项目已切换
      if (['running', 'prechecking'].includes(data.run?.status)) return; // 仍在执行
      stopReleasePoll();
      await ensureReleaseData(true);
      await refresh(); // 构建列表「已发布」标识随最新发布状态更新（单轮显式刷新，不额外轮询）
    } catch { /* 网络异常下轮再试 */ }
  }

  async function doPublishCheck() {
    if (blockPublished(findVersion(state.releaseFlow?.verId))) return;
    const flow = state.releaseFlow;
    if (!flow || flow.busy) return;
    if (flow.phase === 'version') {
      const val = String(readPublishVersion() || flow.version || '').trim();
      if (!val) { flow.error = '请填写发行版本号（如 1.2.0）'; render(); return; }
      flow.version = val;
      flow.error = null;
    }
    if (flow.phase !== 'version' && flow.phase !== 'checking') return;
    const project = state.project;
    flow.phase = 'checking';
    flow.busy = true;
    flow.checks = null;
    flow.error = null;
    render();
    try {
      const v = findVersion(flow.verId);
      if (!v) throw new Error('版本计划不存在或已删除');
      // 复用同发行版本号的可续跑草稿（draft/failed/canceled），否则创建新草稿（内部机制）
      const rel = relOf(v);
      let target = (rel?.runs || []).find((r) => r.version === flow.version && ['draft', 'failed', 'canceled'].includes(r.status));
      if (!target) {
        const sep = project ? `?project=${encodeURIComponent(project)}` : '';
        const r = await fetch(`/api/build-publish/from-build${sep}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ bldId: v.id, version: flow.version }),
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || `创建失败（${r.status}）`);
        target = data.run;
      }
      if (state.releaseFlow !== flow) return; // 弹窗已被关闭（防御；busy 中本不可关）
      const q = `?project=${encodeURIComponent(project)}`;
      const pr = await fetch(`/api/build-publish/run/${encodeURIComponent(target.id)}/precheck${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      const pdata = await pr.json().catch(() => ({}));
      if (!pr.ok) throw new Error(pdata.error || `预检失败（${pr.status}）`);
      if (state.releaseFlow !== flow) return;
      const precheck = pdata.run?.precheck || {};
      flow.runId = target.id;
      flow.checks = precheck.checks || [];
      flow.fingerprint = precheck.fingerprint;
      if (!precheck.ok) {
        flow.phase = 'failed-check';
        toast('✕ 检查未通过，未进入发布', true);
      } else {
        // REQ-20260929-002：检查通过后拉取发布计划（服务端步骤数据，现仅 1 条）供二次确认展示。
        const lr = await fetch(`/api/build-publish/run/${encodeURIComponent(target.id)}/plan${q}`);
        const ldata = await lr.json().catch(() => ({}));
        if (!lr.ok) throw new Error(ldata.error || `发布计划读取失败（${lr.status}）`);
        if (state.releaseFlow !== flow) return;
        flow.planSteps = ldata.plan?.steps || [];
        flow.phase = 'confirm';
        toast('✓ 检查已全部通过，请二次确认');
      }
    } catch (e) {
      flow.phase = 'failed-check';
      flow.error = e.message;
      toast(`✕ 发布检查失败：${e.message}`, true);
    } finally {
      flow.busy = false;
      render();
    }
  }

  async function doPublishConfirm() {
    if (blockPublished(findVersion(state.releaseFlow?.verId))) return;
    const flow = state.releaseFlow;
    if (!flow || flow.phase !== 'confirm' || flow.busy) return;
    const v = findVersion(flow.verId);
    if (!v) { state.releaseFlow = null; render(); return; }
    const project = state.project;
    flow.busy = true;
    flow.error = null;
    render();
    try {
      const q = `?project=${encodeURIComponent(project)}`;
      const sr = await fetch(`/api/build-publish/run/${encodeURIComponent(flow.runId)}/start${q}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: flow.fingerprint }),
      });
      const sdata = await sr.json().catch(() => ({}));
      if (!sr.ok) throw new Error(sdata.error || `发布启动失败（${sr.status}）`);
      state.releaseFlow = null;
      toast('✓ 发布已开始，执行结束后在本页显示结果');
      if (state.selVerId !== v.id) selectVersion(v.id);
      state.step = 'release';
      render();
      await ensureReleaseData(true); // 立即以 running 态驱动按钮（轮询随之自愈启动）
      await refresh(); // 构建状态（已发布标签等）随发布进展更新
    } catch (e) {
      state.releaseFlow = null;
      const relNow = relOf(v);
      if (relNow && state.project === project) relNow.publishError = `发布中止：${e.message}`;
      toast(`✕ 发布中止：${e.message}`, true);
      render();
    }
  }

  function refreshReleasePane() {
    return ensureReleaseData(true).finally(() => refresh());
  }

  function defaultPf(verId) {
    return {
      verId, seq: 0, phase: 'idle', error: null, plan: null,
      busy: false, commitMsg: null, refreshing: false,
      // AI 总结：start 后的提示词预览 { text }（复制到剪贴板交给 AI Agent 执行）
      prompt: null,
      // REQ-20260921-010 语言集输入：langsInput（输入中草稿，重渲染不丢字）、langsErr
      //（行内校验 / 保存错误）、langsBusy（保存中禁用）
      langsInput: null, langsErr: null, langsBusy: false,
      // REQ-20260922-003 自定义文档：addDoc = 内联添加行 { open, input, err, busy, focus }
      //（草稿重渲染不丢字）；docBusy = 移除请求进行中防重复触发
      addDoc: null, docBusy: false,
      // 审查对话框（BUG-20260925-006 起只读核对 + 通过审核，编辑一律走「② 二次编辑」弹窗）：
      // { open, key（文档类型页签）, contents: { file: 文本 }, busy }
      review: null,
      // REQ-20260922-005 选择开源协议弹框：{ open, sel(选中 SPDX id), busy(写入中),
      // loading(目录加载中), error(加载失败), list(协议目录，含标准文本) }
      license: null,
      // REQ-20260924-006 二次编辑弹窗（默认语言单语言）：edit = { open, file, mode:
      // 'edit'|'preview', content(草稿), disk(最近已知磁盘内容，null=读取中/读取失败),
      // busy(保存中), loadErr, pending(未保存保护挂起动作), savedNote, pendingFocus }
      edit: null,
      // REQ-20260924-006 AI 校对建议：chkFile（侧栏选中文件）、chkDecisions（决断会话态
      //'runId|file|idx' → accepted/rejected/stale——BUG-20260925-002：从 plan.docsCheck.decisions
      // 播种并逐条落库持久化，见 seedChkDecisions / persistChkDecision）、chkBusy（接受请求进行中）
      chkFile: null, chkDecisions: null, chkBusy: null,
      // BUG-20260925-001 滚动保留：chkAnchor（接受 / 拒绝后待锚定的条目 { runId, file, idx }，
      // 决断渲染一次性消费；busy 中间渲染保留）、chkScrollReset（主动换文件后列表从顶部开始）
      chkAnchor: null, chkScrollReset: false,
      // REQ-20260926-002 文档合并步：dmBusy 执行中防重复触发（按钮「合并中…」）
      dmBusy: false,
      // BUG-20260925-004 关闭编辑界面后的后台静默同步失败信息（轻量横幅 + 重试入口的
      // 数据；成功同步 / 常规强刷成功清空，窗格内容与 phase 不受失败影响）
      syncErr: null,
      // REQ-20260929-004 内测（App Store 目标六步形态）：betaBusy = 推送 / 完成 / 同步请求
      //进行中防重复触发；betaConfirm = 「内测完成」二次确认弹窗开关；sfBusy = 上架自动化请求
      //进行中。REQ-20260930-003：版本号 / What's New 输入控件移除（版本锁定版本计划、
      //What's New 自动取 CHANGELOG），betaForm 表单草稿随之取消。
      // REQ-20260930-002：betaFixConfirm = 签名能力「一键修复」二次确认弹窗开关（修复动作
      //修改开发者账号，必须经用户显式确认）。
      // REQ-20260930-004：betaRebuildConfirm = 「重新上传新构建」二次确认弹窗开关（出新构建
      //号耗数分钟，防误触）。
      betaBusy: false, betaConfirm: false, sfBusy: false, betaFixConfirm: false, betaRebuildConfirm: false,
    };
  }

  async function ensurePublishPlan(force = false) {
    const v = selVersion();
    if (!v || !state.project) return;
    let pf = pfOf(v);
    if (!pf) { pf = defaultPf(v.id); state.pf = pf; }
    if (!force && (pf.phase === 'loading' || (pf.phase === 'ready' && pf.plan))) return;
    const seq = ++pf.seq;
    pf.phase = 'loading';
    pf.error = null;
    render();
    try {
      const r = await fetch(`/api/build/publish-plan?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.pf !== pf || pf.seq !== seq) return;
      pf.plan = data;
      pf.phase = 'ready';
      pf.syncErr = null; // BUG-20260925-004：常规加载成功即撤后台同步失败横幅
      seedChkDecisions(pf); // BUG-20260925-002：决断从服务端账本重播种（刷新 / 切版本重进不丢）
    } catch (e) {
      if (state.pf !== pf || pf.seq !== seq) return;
      pf.plan = null;
      pf.phase = 'error';
      pf.error = e.message;
    }
    render();
  }

  async function syncDocsPlanSilently() {
    const v = selVersion();
    if (!v || !state.project) return;
    const pf = pfOf(v);
    if (!pf) return;
    if (pf.phase !== 'ready' || !pf.plan) { await ensurePublishPlan(true); return; }
    const seq = ++pf.seq;
    try {
      const r = await fetch(`/api/build/publish-plan?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.pf !== pf || pf.seq !== seq) return;
      if (JSON.stringify(pf.plan) === JSON.stringify(data)) {
        if (pf.syncErr) { pf.syncErr = null; renderPreservingDocsScroll(); } // 仅撤失败横幅，内容不动
        return;
      }
      pf.plan = data;
      pf.syncErr = null;
      seedChkDecisions(pf); // 数据替换后决断重播种（BUG-20260925-002 口径不回归）
      renderPreservingDocsScroll();
    } catch (e) {
      if (state.pf !== pf || pf.seq !== seq) return;
      pf.syncErr = e.message; // 轻量提示（renderDocsPane 横幅 + 重试），内容与 phase 保持
      renderPreservingDocsScroll();
    }
  }

  async function refreshDocsPane() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.refreshing) return;
    pf.refreshing = true;
    render();
    try {
      await ensurePublishPlan(true);
      if (pf.review?.open) await loadReviewPair(pf.review.key);
      const n = (pf.plan?.docsFlow?.files || []).length || docFilesOf(pf.plan?.langs, pf.plan?.customDocs).length;
      toast(`已刷新：${n} 个文件已同步为磁盘最新内容`);
    } finally {
      pf.refreshing = false;
      if (state.pf === pf) render();
    }
  }

  async function applyDocLangs(raw) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.langsBusy || !state.project || pf.phase !== 'ready') return;
    const cur = (pf.plan?.langs || DEFAULT_DOC_LANGS).join(',');
    const r = validateLangSetInput(raw);
    if (r.error) {
      pf.langsErr = r.error; // 不应用非法值，界面保持上次有效状态
      if (state.pf === pf) render();
      toast(`✕ 语言集未应用：${r.error}`, true);
      return;
    }
    pf.langsErr = null;
    const next = r.langs.join(',');
    if (next === cur) {
      pf.langsInput = null;
      if (state.pf === pf) render();
      return;
    }
    pf.langsBusy = true;
    render();
    try {
      const resp = await fetch(`/api/build/docs/langs?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, langs: next }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `保存失败（${resp.status}）`);
      pf.langsInput = null;
      if (pf.review?.open) { pf.review.contents = {}; } // 语言集变化：对话框按新清单重建（只读预览，无编辑草稿）
      await ensurePublishPlan(true);
      if (pf.review?.open) await loadReviewPair(pf.review.key);
      toast(`✓ 语言集已应用：${next}（文档清单 4 类 × ${r.langs.length} 语言 + LICENSE 单文件）`);
    } catch (e) {
      pf.langsErr = e.message; // 保存失败：保持上次有效语言集，可改后重试
      toast(`✕ 语言集保存失败：${e.message}`, true);
    } finally {
      pf.langsBusy = false;
      if (state.pf === pf) render();
    }
  }

  function startSummary() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.busy || !state.project || pf.phase !== 'ready') return;
    if (licenseGuardNeeded()) { openLicensePicker(); return; }
    doStartSummary();
  }

  function licenseGuardNeeded() {
    const pf = state.pf;
    if (!pf || pf.phase !== 'ready' || !pf.plan) return false;
    const flowEval = normalizeFlowEval(pf.plan);
    const lic = (flowEval.files || []).find((f) => f.single && !f.custom && f.file === 'LICENSE.md');
    return !!lic && lic.state === 'unwritten';
  }

  async function loadDocLicenses() {
    const pf = state.pf;
    if (!pf?.license?.open || !state.project) return;
    const stamp = ++pf.seq;
    try {
      const r = await fetch(`/api/build/doc-licenses?project=${encodeURIComponent(state.project)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.pf !== pf || !pf.license?.open || pf.seq !== stamp) return;
      pf.license.list = Array.isArray(data.licenses) ? data.licenses : [];
      pf.license.loading = false;
      pf.license.error = null;
    } catch (e) {
      if (state.pf !== pf || !pf.license?.open) return;
      pf.license.loading = false;
      pf.license.error = e.message;
    }
    if (state.pf === pf) render();
  }

  async function confirmLicensePick() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    const lic = pf?.license;
    if (!lic?.open || lic.busy || !state.project) return;
    const entry = (lic.list || []).find((x) => x.id === lic.sel);
    if (!entry || !entry.text) return;
    lic.busy = true;
    render();
    try {
      const r = await fetch(`/api/build/docs/save?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, file: 'LICENSE.md', content: entry.text }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `保存失败（${r.status}）`);
      if (data.docsFlow) pf.plan = { ...(pf.plan || {}), docsFlow: data.docsFlow };
      pf.license = null;
      toast(`✓ LICENSE.md 已写入（${entry.name} 标准文本）：转为「待审核」，请在「审查」中人工确认`);
      await doStartSummary();
    } catch (e) {
      toast(`✕ 写入 LICENSE.md 失败：${e.message}（弹框保留，可重试或暂不选择）`, true);
    } finally {
      if (pf.license) lic.busy = false;
      if (state.pf === pf) render();
    }
  }

  function skipLicensePick() {
    if (blockPublished(selVersion())) return;
    const pf = state.pf;
    if (!pf?.license || pf.license.busy) return;
    pf.license = null;
    render();
    doStartSummary();
  }

  async function doStartSummary() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.busy || !state.project || pf.phase !== 'ready') return;
    pf.busy = true;
    render();
    try {
      const r = await fetch(`/api/build/docs-summary/start?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      pf.prompt = { text: data.prompt };
      pf.plan = { ...(pf.plan || {}), summary: data.run };
      const ok = await copyText(data.prompt);
      if (ok) toast('✓ AI 总结提示词已复制：交给 AI Agent 逐文件执行，进度在本页与任务模块自动刷新');
      else toast('提示词已生成但复制失败：请在下方提示词文本框中全选（⌘A）并手动复制', true);
      render();
    } catch (e) {
      toast(`✕ AI 总结启动失败：${e.message}`, true);
    } finally {
      pf.busy = false;
      if (state.pf === pf) render();
    }
  }

  async function startTranslation() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.busy || !state.project || pf.phase !== 'ready') return;
    // REQ-20260924-006 ④ 步门禁：最新校对轮未处理的建议先逐条接受 / 拒绝（阻止误以为
    // 校对结束；翻译基准取处理完建议并保存后的最新默认语言文档）。旧提取口径兼容：typeof
    // 守卫使 vm 中未提取 chkPendingCount 的既有单测按 0 处理。
    const pendingChk = typeof chkPendingCount === 'function' ? chkPendingCount(pf.plan, pf.chkDecisions) : 0;
    if (pendingChk > 0) {
      toast(`AI 翻译未解锁：尚有 ${pendingChk} 条校对建议未处理（逐条接受或拒绝后解锁，见右侧校对建议栏）`, true);
      return;
    }
    // aria-disabled 按钮（HTML disabled 不派发 click）：点击给真实缺口反馈
    const flowEval = normalizeFlowEval(pf.plan || {});
    if (flowEval.canTranslate !== true) {
      const gap = (flowEval.translateMissing || []).map((m) => `${m.file}（${DOCS_FLOW_LABEL[m.state] || m.state}）`).join('、');
      // REQ-20260924-006 单语言版本：默认语言全审且无剩余语言 → 无翻译目标，明确可跳过
      if (!gap && !(flowEval.restFiles || []).length) {
        toast('语言集只有一个语言：无翻译目标，可跳过翻译（直接进行提交）');
        return;
      }
      toast(`AI 翻译未解锁：默认语言尚缺 ${(flowEval.translateMissing || []).length} 个文件审核（${gap || '无文件'}）`, true);
      return;
    }
    pf.busy = true;
    render();
    try {
      const r = await fetch(`/api/build/docs-translate/start?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      pf.translatePrompt = { text: data.prompt };
      pf.plan = { ...(pf.plan || {}), translate: data.run };
      const ok = await copyText(data.prompt);
      if (ok) toast('✓ AI 翻译提示词已复制：交给 AI Agent 以已审核默认语言文档为基准逐文件翻译，进度在本页与任务模块自动刷新');
      else toast('提示词已生成但复制失败：请在下方提示词文本框中全选（⌘A）并手动复制', true);
      if (data.baselineShift && data.baselineShift.length) {
        toast(`基准已更新：${data.baselineShift.length} 个翻译文档将按最新基准重新翻译`, true);
      }
      render();
    } catch (e) {
      toast(`✕ AI 翻译启动失败：${e.message}`, true);
    } finally {
      pf.busy = false;
      if (state.pf === pf) render();
    }
  }

  async function startProofread() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.phase !== 'ready' || pf.proofBusy || !state.project) return;
    pf.proofBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/docs-proofread/start?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      pf.plan = { ...(pf.plan || {}), docsCheck: data.run };
      seedChkDecisions(pf); // BUG-20260925-002：新 run 决断从空账本播种（旧 run 决断不带入）
      const ok = await copyText(data.prompt);
      if (ok) toast('✓ AI 校对提示词已复制：交给 AI Agent 逐文件核查默认语言文档（错别字与行文规范），结果自动回执');
      else toast('提示词已生成但复制失败：请在下方提示词文本框中全选（⌘A）并手动复制', true);
    } catch (e) {
      toast(`✕ AI 校对启动失败：${e.message}`, true);
    } finally {
      pf.proofBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function submitAddDoc() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf?.addDoc?.open || pf.addDoc.busy || !state.project || pf.phase !== 'ready') return;
    const existing = pf.plan?.customDocs || [];
    // BUG-20260922-002：语言集参与展开重名比对（与服务端同口径）
    const r = validateCustomDocName(pf.addDoc.input, existing, pf.plan?.langs);
    if (r.error) {
      pf.addDoc.err = r.error; // 行内报错，不应用非法值
      if (state.pf === pf) render();
      toast(`✕ 添加失败：${r.error}`, true);
      return;
    }
    pf.addDoc.err = null;
    pf.addDoc.busy = true;
    render();
    try {
      const resp = await fetch(`/api/build/docs/custom?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, op: 'add', name: pf.addDoc.input }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `添加失败（${resp.status}）`);
      pf.addDoc = null;
      await ensurePublishPlan(true);
      const langCount = (data.docsFlow?.files || []).filter((f) => f.custom).length
        || (pf.plan?.langs || DEFAULT_DOC_LANGS).length;
      toast(`✓ 已添加 ${r.key}.md（随语言集自动展开 ${langCount} 个语言文件，其余语言由「AI 翻译」产出）`);
    } catch (e) {
      if (pf.addDoc) { pf.addDoc.busy = false; pf.addDoc.err = e.message; }
      toast(`✕ 添加失败：${e.message}`, true);
      if (state.pf === pf) render();
    }
  }

  async function removeCustomDocFile(file) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.phase !== 'ready' || !state.project || pf.docBusy) return;
    if (pf.plan?.summary?.phase === 'running') {
      toast('✕ AI 总结运行中，暂不可移除自定义文档', true);
      return;
    }
    const key = customDocKeyOfFile(pf.plan, file); // 展开文件名（KEY_<lang>.md）→ 整份 KEY
    if (!key) {
      toast(`✕ 移除失败：${file} 不是自定义文档文件`, true);
      return;
    }
    pf.docBusy = true;
    render();
    try {
      const resp = await fetch(`/api/build/docs/custom?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, op: 'remove', key }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data.error || `移除失败（${resp.status}）`);
      await ensurePublishPlan(true);
      toast(`已移除自定义文档 ${key}（已删除 ${(data.removedFiles || []).length} 个磁盘文件）`);
    } catch (e) {
      toast(`✕ 移除失败：${e.message}`, true);
    } finally {
      pf.docBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function loadReviewPair(key) {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf?.review?.open || !state.project) return;
    const pair = docFilesOf(pf.plan?.langs, pf.plan?.customDocs).filter((f) => f.key === key);
    const stamp = ++pf.seq;
    await Promise.all(pair.map(async (f) => {
      try {
        const r = await fetch(`/api/build/docs?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}&file=${encodeURIComponent(f.file)}`);
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
        if (state.pf !== pf || pf.seq !== stamp || !pf.review?.open || pf.review.key !== key) return;
        pf.review.contents[f.file] = data.content == null ? '' : data.content;
      } catch (e) {
        toast(`✕ ${f.file} 读取失败：${e.message}`, true);
        if (state.pf === pf && pf.review?.open) pf.review.contents[f.file] = '';
      }
    }));
    if (state.pf === pf && pf.review?.open && pf.review.key === key) render();
  }

  async function approveReviewFile(file) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf?.review?.open || pf.review.busy || !state.project) return;
    pf.review.busy = true;
    render();
    try {
      const r = await fetch(`/api/build/docs/review?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, file }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `审核失败（${r.status}）`);
      if (data.docsFlow) pf.plan = { ...(pf.plan || {}), docsFlow: data.docsFlow };
      const n = data.docsFlow?.reviewedCount ?? 0;
      const total = data.docsFlow?.files?.length || docFilesOf(pf.plan?.langs, pf.plan?.customDocs).length;
      toast(`✓ ${file} 已通过审核（${n}/${total}）`);
    } catch (e) {
      toast(`✕ 审核失败：${e.message}`, true);
    } finally {
      if (pf.review) pf.review.busy = false;
      if (state.pf === pf) render();
    }
  }

  async function commitDocs() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || pf.busy || !state.project || pf.phase !== 'ready') return;
    // aria-disabled 按钮（HTML disabled 不派发 click）：点击给真实缺口反馈
    const flowEval = normalizeFlowEval(pf.plan || {});
    if (pf.plan?.docs?.overall === 'committed' && pf.plan?.docs?.commitHash) {
      toast(`已提交到本地 dev 分支（${short(pf.plan.docs.commitHash)}）：满足「合并入 main」前置`);
      return;
    }
    if (flowEval.canCommit !== true) {
      const missing = flowEval.missing || [];
      if (missing.length) {
        toast(`尚不可提交：还需 ${missing.length} 个文件通过审查（${missing.map((m) => `${m.file}（${DOCS_FLOW_LABEL[m.state] || m.state}）`).join('、')}）`, true);
      } else if ((flowEval.baselineShift || []).length) {
        toast(`尚不可提交：默认语言文档已更新（基准变更），${flowEval.baselineShift.length} 个翻译文档需重新 AI 翻译并审核`, true);
      }
      return;
    }
    pf.busy = true;
    pf.commitMsg = null;
    render();
    try {
      const r = await fetch(`/api/build/docs/commit?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `提交失败（${r.status}）`);
      pf.commitMsg = data.noop
        ? '文档没有变化，未制造空提交'
        : `已提交到本地 dev 分支（${String(data.commitHash || '').slice(0, 12)}；范围：${(data.files || []).join('、')}）`;
      toast(data.noop ? '文档无变化，未空提交' : `✓ 文档已提交到本地 dev 分支（${String(data.commitHash || '').slice(0, 8)}）`);
      await Promise.all([ensurePublishPlan(true), refresh()]);
    } catch (e) {
      pf.commitMsg = `提交失败：${e.message}（内容已保留，可重试）`;
      toast(`✕ 文档提交失败：${e.message}`, true);
    } finally {
      pf.busy = false;
      if (state.pf === pf) render();
    }
  }

  function stopSummaryTimer() {
    if (state.summaryTimer) { clearInterval(state.summaryTimer); state.summaryTimer = null; }
  }

  function startSummaryTimer() {
    stopSummaryTimer();
    if (typeof setInterval !== 'function') return; // 测试沙箱无定时器：跳过（浏览器正常轮询）
    state.summaryTimer = setInterval(() => { summaryPoll(); }, SUMMARY_POLL_MS);
  }

  async function summaryPoll() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || !state.project || state.step !== 'docs' || pf.phase !== 'ready') return;
    try {
      const r = await fetch(`/api/build/docs-summary/current?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return; // 轮询失败静默（下一轮重试；显式动作另有 toast）
      if (state.pf !== pf || state.step !== 'docs') return;
      const prev = pf.plan?.summary || null;
      const prevTr = pf.plan?.translate || null;
      const prevChk = pf.plan?.docsCheck || null;
      const next = data.run || null;
      const nextTr = data.translate || null;
      const nextChk = data.docsCheck || null;
      const changed = JSON.stringify(prev) !== JSON.stringify(next)
        || JSON.stringify(prevTr) !== JSON.stringify(nextTr)
        || JSON.stringify(prevChk) !== JSON.stringify(nextChk)
        || JSON.stringify(pf.plan?.docsFlow || null) !== JSON.stringify(data.docsFlow || null);
      if (!changed) return;
      // REQ-20260924-001：docsCheck（AI 校对 run）随单次轮询同吸——校对建议栏结果自动刷新
      pf.plan = { ...(pf.plan || {}), summary: next, translate: nextTr, ...(data.docsFlow ? { docsFlow: data.docsFlow } : {}), docsCheck: nextChk };
      seedChkDecisions(pf); // BUG-20260925-002：docsCheck 替换后决断重播种（服务端账本 + 本会话同 run 覆盖）
      render();
    } catch { /* 轮询网络异常静默 */ }
  }

  function betaStageIndexOf(beta) {
    if (!beta) return -1;
    if (beta.status === 'testing' || beta.status === 'done') return 3;
    if (beta.status === 'processing') return 2;
    if (beta.status === 'pushing') return beta.stage === 'upload' ? 1 : 0;
    return -1;
  }

  function previewNextBuild(cur) {
    let n = String(Math.floor(Date.now() / 1000));
    if (String(cur || '') === n) n = String(Number(n) + 1);
    return n;
  }

  async function doBetaPush() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.betaBusy || !state.project || pf.phase !== 'ready') return;
    const plan = pf.plan || {};
    if (plan.releaseTarget !== 'app-store') { toast('✕ 上架目标为「不涉及」，无需内测', true); return; }
    pf.betaBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/beta/push?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      toast('✓ 内测推送已开始：阶段进度在本页轮询展示');
      await ensurePublishPlan(true);
      ensureBetaPoll();
    } catch (e) {
      toast(`✕ 内测推送启动失败：${e.message}`, true);
    } finally {
      pf.betaBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function doBetaWnSync() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.betaBusy || !state.project) return;
    pf.betaBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/beta/info?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `重试失败（${r.status}）`);
      const st = data.beta?.infoSync?.state;
      const err = data.beta?.infoSync?.error || '';
      if (st === 'synced') {
        toast(`✓ What's New 已重新写入 ASC（内容取自 CHANGELOG 当前版本小节）`);
      } else if (st === 'missing') {
        toast(`△ What's New 未写入：${err}`, true);
      } else {
        toast(`✕ What's New 重试未成功：${err || '未知原因'}（可稍后重试）`, true);
      }
      await ensurePublishPlan(true);
    } catch (e) {
      toast(`✕ What's New 重试请求失败：${e.message}`, true);
    } finally {
      pf.betaBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function doBetaComplete() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.betaBusy || !state.project) return;
    pf.betaConfirm = true;
    render();
  }

  async function submitBetaComplete() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || !pf.betaConfirm || pf.betaBusy || !state.project) return;
    pf.betaBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/beta/complete?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `完成失败（${r.status}）`);
      pf.betaConfirm = false;
      toast('✓ 内测任务已完成：完成时点已记录，「发布」步已解锁');
      await ensurePublishPlan(true);
    } catch (e) {
      toast(`✕ 内测完成失败：${e.message}`, true);
    } finally {
      pf.betaBusy = false;
      if (state.pf === pf) render();
    }
  }

  function doBetaRebuild() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.betaBusy || !state.project) return;
    pf.betaRebuildConfirm = true;
    render();
  }

  async function submitBetaRebuild() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || !pf.betaRebuildConfirm || pf.betaBusy || !state.project) return;
    pf.betaBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/beta/rebuild?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `启动失败（${r.status}）`);
      pf.betaRebuildConfirm = false;
      toast('✓ 重新上传已开始：将生成新构建号，阶段进度在本页轮询展示');
      await ensurePublishPlan(true);
      ensureBetaPoll();
    } catch (e) {
      toast(`✕ 重新上传启动失败：${e.message}`, true);
    } finally {
      pf.betaBusy = false;
      if (state.pf === pf) render();
    }
  }

  function doBetaFixCap() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.betaBusy || !state.project) return;
    pf.betaFixConfirm = true;
    render();
  }

  async function submitBetaFixCap() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || !pf.betaFixConfirm || pf.betaBusy || !state.project) return;
    pf.betaBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/beta/fix-capabilities?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, confirm: true }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `修复失败（${r.status}）`);
      pf.betaFixConfirm = false;
      toast(`✓ 一键修复完成：${data.fix?.note || '已执行'}`);
      await ensurePublishPlan(true);
      ensureBetaPoll(); // 修复通过自动续跑推送时轮询进度
    } catch (e) {
      toast(`✕ 一键修复失败：${e.message}`, true);
    } finally {
      pf.betaBusy = false;
      if (state.pf === pf) render();
    }
  }

  async function doStorefrontRun() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (blockPublished(v) || !pf || pf.sfBusy || !state.project || pf.phase !== 'ready') return;
    const plan = pf.plan || {};
    if (plan.releaseTarget !== 'app-store') { toast('✕ 上架目标为「不涉及」，无需自动配置上架', true); return; }
    pf.sfBusy = true;
    render();
    try {
      const r = await fetch(`/api/build/version/storefront/run?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `执行失败（${r.status}）`);
      const sf = data.storefront || {};
      const failed = (sf.items || []).filter((x) => x.state === 'failed').length;
      toast(failed ? `△ 上架自动化完成：${failed} 项失败（可「重试失败项」）` : '✓ 上架自动化配置完成', !!failed);
      await ensurePublishPlan(true);
    } catch (e) {
      toast(`✕ 上架自动化执行失败：${e.message}`, true);
    } finally {
      pf.sfBusy = false;
      if (state.pf === pf) render();
    }
  }

  function stopBetaPoll() {
    if (state.betaPollTimer) { clearInterval(state.betaPollTimer); state.betaPollTimer = null; }
  }

  function betaPollActive(plan) {
    return !!plan && (['pushing', 'processing'].includes(plan.beta?.status)
      || plan.beta?.infoSync?.state === 'syncing'
      || plan.storefront?.status === 'running');
  }

  function ensureBetaPoll() {
    if (state.betaPollTimer || typeof setInterval !== 'function') return; // 测试沙箱无定时器：跳过
    if (state.step !== 'beta' && state.step !== 'release') return;
    const pf = state.pf;
    if (!pf || pf.phase !== 'ready' || !betaPollActive(pf.plan)) return;
    state.betaPollTimer = setInterval(() => { betaPollTick(); }, BETA_POLL_MS);
  }

  async function betaPollTick() {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf || !state.project || (state.step !== 'beta' && state.step !== 'release')) { stopBetaPoll(); return; }
    try {
      const r = await fetch(`/api/build/publish-plan?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) return; // 单轮失败静默，下轮再试
      if (state.pf !== pf) { stopBetaPoll(); return; }
      pf.plan = data;
      if (!betaPollActive(data)) stopBetaPoll();
      render();
    } catch { /* 网络异常下轮再试 */ }
  }

  async function doSync() {
    if (state.syncBusy) return;
    state.syncBusy = true;
    render();
    try {
      const r = await post('/sync', {});
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `同步失败（${r.status}）`);
      const pushed = data.pushed || [];
      const failed = data.failed || [];
      state.remoteSynced = true; // fetch 成功（BUG-20260914-006：空态区分依据；细分见 lastSync）
      state.lastSync = { pushed, failed, skipped: data.skipped || [], remote: data.remote || 'origin' };
      // BUG-20260914-017：main 被跳过必须在结果反馈中明示（不静默）——直接用服务端 skipped
      // 数据判断，本地无 main（skipped 不含 main）时不误报。
      const mainNote = state.lastSync.skipped.includes('main') ? '；main 已跳过，请通过发布流程推送' : '';
      if (failed.length) {
        toast(`✕ 同步完成但部分推送失败：${failed.map((f) => f.branch).join('、')}（${failed[0].error || '未知原因'}）${mainNote}`, true);
      } else if (pushed.length) {
        toast(`✓ 已同步远端：fetch 完成，已推送 ${pushed.map((p) => p.branch).join('、')} → ${state.lastSync.remote}${mainNote}`);
      } else if (mainNote) {
        toast('✓ 已同步远端：fetch 完成，没有可推送的开发分支；main 必须通过发布流程推送');
      } else {
        toast('✓ 已同步远端：fetch 完成，无可推送的开发分支');
      }
      await loadBranches();
      if (state.logBranch) await selectBranch(state.logBranch);
    } catch (e) {
      toast(`✕ 同步远端失败：${e.message}`);
    } finally {
      state.syncBusy = false;
      render();
    }
  }

  async function doPush() {
    const p = state.pushConfirm;
    if (!p || state.pushBusy) return;
    state.pushConfirm = null;
    state.pushBusy = true;
    render();
    try {
      const remote = readPushRemote() || 'origin';
      const r = await post('/push', { remote, branch: p.branch });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || `推送失败（${r.status}）`);
      toast(`✓ 已推送 ${p.branch} → ${data.remoteBranch || remote}${data.setUpstream ? '（已建立上游跟踪）' : ''}`);
      await loadBranches();
    } catch (e) {
      toast(`✕ 推送失败：${e.message}`);
    } finally {
      state.pushBusy = false;
      render();
    }
  }

  function filteredVersions() {
    const q = state.query.trim().toLowerCase();
    const versions = state.data?.versions || [];
    if (!q) return versions;
    return versions.filter((v) => `${v.id} ${v.name} ${(v.items || []).map((x) => x.itemId).join(' ')}`.toLowerCase().includes(q));
  }

  function stageOf(v) {
    const s = v && v.status;
    if (s === 'merged') return docsMergedOf(v) ? '正式发布' : MERGE_PARTIAL_LABEL;
    if (s === 'merging') return '合并中';
    if (s === 'failed') return '失败（可重试）';
    return '计划中';
  }

  function pickedCommitCount(p) {
    let n = 0;
    for (const id of p.picked) {
      n += autoAssociationOf((p.candidates || []).find((x) => x.itemId === id)).length;
    }
    return n;
  }

  function docFilesOf(langs, customDocs) {
    const ls = Array.isArray(langs) && langs.length ? langs : DEFAULT_DOC_LANGS;
    const cus = [];
    const seen = Object.create(null);
    for (const raw of Array.isArray(customDocs) ? customDocs : []) {
      const k = String(raw ?? '').trim().toUpperCase();
      if (!k || !/^[A-Z][A-Z0-9_-]*$/.test(k) || k.length > CUSTOM_DOC_KEY_MAX || seen[k]) continue;
      seen[k] = true;
      ls.forEach((lang, i) => cus.push({ key: k, lang, file: `${k}${i === 0 ? '' : `_${lang}`}.md`, custom: true }));
    }
    return [
      ...DOC_KEYS.flatMap((key) => ls.map((lang, i) => ({ key, lang, file: `${key}${i === 0 ? '' : `_${lang}`}.md` }))),
      ...DOC_SINGLE_KEYS.map((key) => ({ key, lang: null, file: `${key}.md`, single: true, isDefault: true })),
      ...cus,
    ];
  }

  function customDocKeyOfFile(plan, file) {
    const f = docFilesOf(plan?.langs, plan?.customDocs).find((x) => x.custom && x.file === String(file || ''));
    return f ? f.key : null;
  }

  function validateCustomDocName(raw, existing, langs) {
    let name = String(raw ?? '').trim();
    const emptyErr = { error: '文件名不能为空（如 MIGRATION.md）' };
    if (!name) return emptyErr;
    if (/\.md$/i.test(name)) name = name.slice(0, -3);
    if (!name) return emptyErr;
    if (name.length > CUSTOM_DOC_KEY_MAX) return { error: `文件名过长（上限 ${CUSTOM_DOC_KEY_MAX} 字符）` };
    if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(name)) return { error: '存在非法字符：仅允许字母开头，字母 / 数字 / 连字符 / 下划线（.md 后缀可省略，自动补全；不支持子目录）' };
    const key = name.toUpperCase();
    if (/^(?:README|CHANGELOG|FEATURES|AGENTS|LICENSE)(?:_[A-Za-z]{2,3})?$/.test(key)) {
      return { error: `与标准发布文档重名：${key}（README / CHANGELOG / FEATURES / AGENTS / LICENSE 及 _语言 后缀为保留名）` };
    }
    const have = (Array.isArray(existing) ? existing : []).map((x) => String(x ?? '').trim().toUpperCase());
    if (have.includes(key)) return { error: `自定义文档重复：${key}.md 已在清单中` };
    if (have.length >= CUSTOM_DOC_MAX) return { error: `超出自定义文档数量上限（${CUSTOM_DOC_MAX} 份）` };
    const ls = Array.isArray(langs) && langs.length ? langs : DEFAULT_DOC_LANGS;
    const expand = (k) => ls.map((l, i) => `${k}${i === 0 ? '' : `_${l}`}.md`);
    const mine = expand(key).map((f) => f.toLowerCase());
    for (const other of have) {
      for (const f of expand(other)) {
        if (mine.includes(f.toLowerCase())) {
          return { error: `自定义文档重复：${key}.md 展开后与自定义文档 ${other} 的 ${f} 重名（自定义文档添加一次即随语言集自动展开）` };
        }
      }
    }
    return { key };
  }

  function validateLangSetInput(raw) {
    const s = String(raw ?? '').trim();
    if (!s) return { error: '语言集不能为空（至少一个语言缩写，如 cn,en）' };
    const parts = s.split(',').map((x) => x.trim());
    const seen = {};
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (!p) return { error: `存在空的语言项（连续逗号）：第 ${i + 1} 项为空` };
      if (!/^[a-zA-Z]{2,3}$/.test(p)) return { error: `存在非法缩写「${p.slice(0, 20)}」：语言缩写以国际规范为准（2–3 个字母，如 cn / zh / en / fr / ja）` };
      const low = p.toLowerCase();
      if (seen[low]) return { error: `语言重复：「${low}」出现多次` };
      seen[low] = true;
    }
    return { langs: parts.map((x) => x.toLowerCase()) };
  }

  function normalizeFlowEval(p) {
    const langs = Array.isArray(p?.langs) && p.langs.length ? p.langs : DEFAULT_DOC_LANGS;
    const files = ((p?.docsFlow && p.docsFlow.files) || docFilesOf(langs, p?.customDocs))
      .map((f) => ({ ...f, isDefault: f.isDefault != null ? !!f.isDefault : (f.lang == null ? true : f.lang === langs[0]) }));
    const defaultFiles = files.filter((f) => f.isDefault);
    const restFiles = files.filter((f) => !f.isDefault);
    const reviewedOf = (list) => list.filter((f) => f.state === 'reviewed').length;
    const missingOf = (list) => list.filter((f) => f.state !== 'reviewed').map((f) => ({ file: f.file, state: f.state }));
    const base = p?.docsFlow || {};
    const defaultReviewedCount = base.defaultReviewedCount != null ? base.defaultReviewedCount : reviewedOf(defaultFiles);
    const restReviewedCount = base.restReviewedCount != null ? base.restReviewedCount : reviewedOf(restFiles);
    return {
      ...base,
      files,
      defaultFiles,
      restFiles,
      reviewedCount: base.reviewedCount != null ? base.reviewedCount : defaultReviewedCount + restReviewedCount,
      defaultReviewedCount,
      restReviewedCount,
      missing: base.missing != null ? base.missing : missingOf(files),
      translateMissing: base.translateMissing != null ? base.translateMissing : missingOf(defaultFiles),
      canTranslate: base.canTranslate != null ? base.canTranslate === true : defaultFiles.length > 0 && defaultReviewedCount === defaultFiles.length && restFiles.length > 0,
      baselineShift: base.baselineShift || [],
      canCommit: base.canCommit === true,
      scopeStale: !!base.scopeStale,
    };
  }

  function splitProofreadIssues(text) {
    const rows = String(text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    return rows.length ? rows : [String(text || '').trim()].filter(Boolean);
  }

  function parseIssueLineNo(text) {
    const s = String(text || '');
    let m = s.match(/第\s*(\d{1,5})\s*行/);
    if (m) return Math.max(1, parseInt(m[1], 10));
    m = s.match(/^\s*(?:L\s*)?(\d{1,5})\s*[.、:：)）]/);
    if (m) return Math.max(1, parseInt(m[1], 10));
    return null;
  }

  function parseChkSuggestion(text) {
    const s = String(text || '');
    const m = s.match(/「([^「」]*)」\s*(?:→|->)\s*(?:建议\s*)?「([^「」]*)」/);
    const before = m ? m[1] : null;
    const after = m ? m[2] : null;
    return {
      line: parseIssueLineNo(s),
      before,
      after,
      applicable: !!m && before !== '' && before !== after,
    };
  }

  function classifyChkIssue(text) {
    const s = String(text || '');
    if (s.includes('待确认') || (s.includes('无法') && (s.includes('验证') || s.includes('确认')))) return '待确认';
    if (/链接|死链|超链|可达|https?:\/\/|www\./.test(s)) return '链接';
    if (/错别字|同音|形近|多字|漏字|笔误|应为/.test(s)) return '错别字';
    if (/语法|标点|句读|主语|搭配|残缺/.test(s)) return '语法';
    return '行文规范';
  }

  function applyChkSuggestion(content, s) {
    const before = String(s?.before ?? '');
    const after = String(s?.after ?? '');
    if (!before || before === after) return { error: '无可应用文本' };
    const text = String(content ?? '');
    if (s?.line != null && s.line >= 1) {
      const lines = text.split('\n');
      const idx = Math.min(s.line, lines.length) - 1;
      if (!lines[idx].includes(before)) return { stale: true };
      lines[idx] = lines[idx].replace(before, after);
      return { content: lines.join('\n') };
    }
    const at = text.indexOf(before);
    if (at === -1) return { stale: true };
    return { content: text.slice(0, at) + after + text.slice(at + before.length) };
  }

  function chkPendingCount(plan, decisions) {
    const run = plan?.docsCheck;
    if (!run || run.phase !== 'done') return 0;
    const dec = decisions || {};
    let n = 0;
    for (const [file, text] of Object.entries(run.issues || {})) {
      splitProofreadIssues(text).forEach((row, i) => {
        const st = dec[`${run.runId}|${file}|${i}`];
        if (!st || st === 'pending') n += 1;
      });
    }
    return n;
  }

  function seedChkDecisions(pf) {
    const run = pf?.plan?.docsCheck;
    const out = {};
    if (run && run.runId) {
      for (const [k, st] of Object.entries(run.decisions || {})) out[`${run.runId}|${k}`] = st;
      for (const [k, st] of Object.entries(pf.chkDecisions || {})) {
        if (k.startsWith(`${run.runId}|`)) out[k] = st;
      }
    }
    pf.chkDecisions = out;
    return out;
  }

  function alreadyAppliedChk(content, s) {
    const after = String(s?.after ?? '');
    if (!after) return false;
    const text = String(content ?? '');
    if (s?.line != null && s.line >= 1) {
      const lines = text.split('\n');
      const idx = Math.min(s.line, lines.length) - 1;
      return lines[idx].includes(after);
    }
    return text.includes(after);
  }

  function editUnsaved(pf) {
    return !!(pf?.edit?.open && pf.edit.disk != null && pf.edit.content != null && pf.edit.content !== pf.edit.disk);
  }

  async function loadEditFile(file) {
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf?.edit?.open || pf.edit.file !== file || !state.project) return;
    const stamp = ++pf.seq;
    try {
      const r = await fetch(`/api/build/docs?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}&file=${encodeURIComponent(file)}`);
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `读取失败（${r.status}）`);
      if (state.pf !== pf || pf.seq !== stamp || !pf.edit?.open || pf.edit.file !== file) return;
      pf.edit.content = data.content == null ? '' : data.content;
      pf.edit.disk = pf.edit.content;
      pf.edit.loadErr = null;
    } catch (e) {
      if (state.pf !== pf || !pf.edit?.open || pf.edit.file !== file) return;
      pf.edit.loadErr = e.message; // content/disk 保持：读取失败不覆盖已有输入
    }
    // BUG-20260925-004：渲染只服务弹窗内容落点——弹窗已关（关闭动作与读取竞态）不再
    // 重渲染窗格（避免「随即关闭」仍触发整块重建与滚动回顶）。
    if (state.pf === pf && pf.edit?.open) render();
  }

  async function resolveEditPending(action) {
    const pf = state.pf;
    const pending = pf?.edit?.pending;
    if (!pending || pf.edit.busy) return false;
    const perform = () => {
      if (pending.kind === 'switch') doEditSwitch(pending.file);
      else if (pending.kind === 'refresh') doEditRefresh();
      else closeEditDialog();
    };
    if (action === 'cancel') { pf.edit.pending = null; render(); return false; }
    if (action === 'discard') { perform(); return true; }
    const ok = await saveEditFile();
    if (ok) perform();
    return ok;
  }

  async function saveEditFile() {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    if (!pf?.edit?.open || pf.edit.busy || !state.project || pf.edit.content == null) return false;
    pf.edit.busy = true;
    pf.edit.savedNote = null;
    pf.edit.pending = null;
    render();
    try {
      const r = await fetch(`/api/build/docs/save?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, file: pf.edit.file, content: String(pf.edit.content ?? '') }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `保存失败（${r.status}）`);
      if (data.docsFlow) pf.plan = { ...(pf.plan || {}), docsFlow: data.docsFlow };
      pf.edit.disk = String(pf.edit.content ?? '');
      pf.edit.savedNote = '已保存 ✓（未提交：需审核通过并「提交」后进入本地 dev；默认语言变化会使翻译基准失效）';
      toast(`✓ 已保存 ${pf.edit.file}（未提交：需审核通过并「提交」后进入本地 dev）`);
      return true;
    } catch (e) {
      toast(`✕ 保存失败：${e.message}（内容已保留在编辑框中，可重试）`, true);
      return false;
    } finally {
      if (pf.edit) pf.edit.busy = false;
      if (state.pf === pf) render();
    }
  }

  async function persistChkDecision(pf, run, file, idx, decision) {
    if (!state.project) return false;
    try {
      const r = await fetch(`/api/build/docs-check/decision?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pf.verId, runId: run.runId, file, idx, decision }),
      });
      return r.ok;
    } catch { return false; }
  }

  async function acceptChkSuggestion(file, idx) {
    if (blockPublished(selVersion())) return;
    const v = selVersion();
    const pf = v ? pfOf(v) : null;
    const run = pf?.plan?.docsCheck;
    if (!pf || pf.phase !== 'ready' || !state.project || !run || run.phase !== 'done') return;
    if (!pf.chkDecisions) pf.chkDecisions = {};
    const key = `${run.runId}|${file}|${idx}`;
    const cur = pf.chkDecisions[key];
    if (cur === 'accepted' || cur === 'rejected' || cur === 'stale') return; // 幂等不重复应用
    if (pf.chkBusy) return;
    const sug = parseChkSuggestion(splitProofreadIssues((run.issues || {})[file] || '')[idx] || '');
    if (!sug || !sug.applicable) return;
    pf.chkBusy = key;
    // BUG-20260925-001：锚定刚操作的条目（busy 中间渲染保留，决断渲染消费滚动到该条）
    pf.chkAnchor = { runId: run.runId, file, idx };
    render();
    try {
      const r0 = await fetch(`/api/build/docs?project=${encodeURIComponent(state.project)}&id=${encodeURIComponent(v.id)}&file=${encodeURIComponent(file)}`);
      const d0 = await r0.json().catch(() => ({}));
      if (!r0.ok) throw new Error(d0.error || `读取失败（${r0.status}）`);
      const applied = applyChkSuggestion(d0.content == null ? '' : d0.content, sug);
      if (applied.stale || applied.error) {
        // BUG-20260925-002：定位失败先识别「此前已应用」（after 已在磁盘内容中——刷新丢
        // 决断后重复接受给非失败反馈，不误报「文本已变化」）；「原文被人工改过」仍标过期。
        const wasApplied = applied.stale ? alreadyAppliedChk(d0.content == null ? '' : d0.content, sug) : false;
        pf.chkDecisions[key] = wasApplied ? 'accepted' : 'stale';
        await persistChkDecision(pf, run, file, idx, wasApplied ? 'accepted' : 'stale');
        if (wasApplied) toast('✓ 该建议此前已应用：当前内容已是建议后的文本，无需重复操作');
        else toast('✕ 建议已过期：建议基于的文本已变化，未覆盖当前内容（请重新校对或点「✎ 修改」手动处理）', true);
        return;
      }
      const r = await fetch(`/api/build/docs/save?project=${encodeURIComponent(state.project)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: v.id, file, content: applied.content }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || `保存失败（${r.status}）`);
      if (data.docsFlow) pf.plan = { ...(pf.plan || {}), docsFlow: data.docsFlow };
      pf.chkDecisions[key] = 'accepted';
      await persistChkDecision(pf, run, file, idx, 'accepted');
      toast(`✓ 已接受并保存 ${file} 的建议：文件回到待审核，翻译基准已更新`);
    } catch (e) {
      toast(`✕ 接受失败：${e.message}（文档未修改，可重试）`, true);
    } finally {
      pf.chkBusy = null;
      if (state.pf === pf) render();
    }
  }

  async function rejectChkSuggestion(file, idx) {
    if (blockPublished(selVersion())) return;
    const pf = state.pf;
    const run = pf?.plan?.docsCheck;
    if (!run || pf.chkBusy) return;
    if (!pf.chkDecisions) pf.chkDecisions = {};
    const key = `${run.runId}|${file}|${idx}`;
    const cur = pf.chkDecisions[key];
    if (cur === 'accepted' || cur === 'rejected' || cur === 'stale') return;
    pf.chkDecisions[key] = 'rejected';
    // BUG-20260925-001：拒绝同样锚定当前条目（重渲染后视图不跳回第一条）
    pf.chkAnchor = { runId: run.runId, file, idx };
    toast('已拒绝该条建议：原文保持不变');
    render();
    await persistChkDecision(pf, run, file, idx, 'rejected');
  }

  function blockPublished(v) {
    if (!publishedOf(v)) return false;
    toast(PUBLISHED_READ_ONLY, true);
    return true;
  }

  return {
    openPublishConfirm,
    closePublishFlow,
    setQuery,
    searchStats,
    updatePlanDraft,
    updateAnswerDraft,
    openPlanEdit,
    selectVersion,
    resetItemsList,
    enter,
    selectBranch,
    setLogSearchMode,
    submitLogSearch,
    clearLogSearch,
    gotoLogPage,
    retryLogPage,
    setLogPageSize,
    openAnswerModal,
    parseAnswerPreview,
    setStep,
    doPublishCheck,
    submitPlanEdit,
    doPush,
    refreshWorkspaceApps,
    api,
    doneCandidates,
    occupiedItemIds,
    selectableCandidates,
    commitsOf,
    autoAssociationOf,
    broadHitsOf,
    filterVersionItems,
    buildPrompt,
    parseAnswer,
    refresh,
    loadBranches,
    loadLog,
    suggestNextVersion,
    openCreatePanel,
    pickItem,
    pickAll,
    toggleBroadHits,
    submitCreate,
    findVersion,
    selVersion,
    saveInfo,
    validateVersionInfo,
    planEditOf,
    cancelPlanEdit,
    itemAction,
    openAddPanel,
    submitAdd,
    applyParsed,
    mergeBlockReason,
    openMergeConfirm,
    doMerge,
    doDocsMerge,
    openDeleteConfirm,
    doDelete,
    retryPublish,
    defaultRel,
    relOf,
    ensureReleaseData,
    stopReleasePoll,
    ensureReleasePoll,
    releasePoll,
    doPublishConfirm,
    refreshReleasePane,
    defaultPf,
    ensurePublishPlan,
    syncDocsPlanSilently,
    refreshDocsPane,
    applyDocLangs,
    startSummary,
    licenseGuardNeeded,
    loadDocLicenses,
    confirmLicensePick,
    skipLicensePick,
    doStartSummary,
    startTranslation,
    startProofread,
    submitAddDoc,
    removeCustomDocFile,
    loadReviewPair,
    approveReviewFile,
    commitDocs,
    stopSummaryTimer,
    startSummaryTimer,
    summaryPoll,
    betaStageIndexOf,
    previewNextBuild,
    doBetaPush,
    doBetaWnSync,
    doBetaComplete,
    submitBetaComplete,
    doBetaRebuild,
    submitBetaRebuild,
    doBetaFixCap,
    submitBetaFixCap,
    doStorefrontRun,
    stopBetaPoll,
    betaPollActive,
    ensureBetaPoll,
    betaPollTick,
    doSync,
    filteredVersions,
    stageOf,
    pickedCommitCount,
    docFilesOf,
    customDocKeyOfFile,
    validateCustomDocName,
    validateLangSetInput,
    normalizeFlowEval,
    splitProofreadIssues,
    parseIssueLineNo,
    parseChkSuggestion,
    classifyChkIssue,
    applyChkSuggestion,
    chkPendingCount,
    seedChkDecisions,
    alreadyAppliedChk,
    editUnsaved,
    loadEditFile,
    resolveEditPending,
    saveEditFile,
    persistChkDecision,
    acceptChkSuggestion,
    rejectChkSuggestion,
    blockPublished,
    post,
    errOf,
    pfOf,
    releasedOf,
    docsMergedOf,
    publishedOf
  };
}
