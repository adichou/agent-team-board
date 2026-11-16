// 营销域 action：营销档案 / 定价候选 / 效果数据 / 渠道行动看板 / 增长 AI 的纯业务规则——
// 空白形态工厂、客户端校验、状态推进载荷、看板与效果数据查询、过期与命名规则。
// 不组装 DOM、不绑定事件；界面副作用归 View（marketing.js）。components 契约 = { state }
//（marketing.js 模块自身状态容器），查询族读 state、校验族收纯入参。

// ---------- 空白形态工厂 ----------

function f_blankPackage() {
  return { name: '', benefits: '', price: '' };
}

function f_blankPricing() {
  return {
    model: 'free', currency: '', cycle: '', packages: [f_blankPackage()],
    costBasis: '', competitorBasis: '', validationMethod: '',
  };
}

// ---------- 客户端校验（只拦「确定非法且常见」的；其余交服务端权威校验回显） ----------

// 定位档案：负数预算 / 负数周投入（未知请留空）。
function f_clientValidate(positioning) {
  const errs = {};
  const p = positioning || {};
  for (const [k, label] of [['budget', '预算'], ['weeklyHours', '每周可投入工时']]) {
    const v = p[k];
    if (v == null || v === '') continue;
    const n = typeof v === 'number' ? v : Number(v);
    if (Number.isFinite(n) && n < 0) errs[`positioning.${k}`] = `${label}不能为负数（未知请留空）`;
  }
  return errs;
}

// 定价候选：收费必填币种、订阅必填周期、候选价格非负。
function f_clientValidatePricing(priceDraft) {
  const errs = {};
  const d = priceDraft || {};
  if (d.model && d.model !== 'free' && !String(d.currency || '').trim()) {
    errs.currency = '收费定价必须填写币种（如 CNY / USD）';
  }
  if (d.model === 'subscription' && !String(d.cycle || '').trim()) {
    errs.cycle = '订阅模式必须填写收费周期';
  }
  (d.packages || []).forEach((p, i) => {
    const v = p?.price;
    if (v == null || v === '') return;
    const n = typeof v === 'number' ? v : Number(v);
    if (Number.isFinite(n) && n < 0) errs[`packages.${i}.price`] = '候选价格不能为负数（未知请留空）';
  });
  return errs;
}

// 看板活动状态推进：按目标状态要求登记项（文案不经状态接口发送的载荷拆分见 advancePayload）。
function f_drawerClientCheck(draft, to) {
  const errs = {};
  const g = draft || {};
  if (to === 'pending' && !String(g.contentDraft || '').trim()) {
    errs.contentDraft = '标记待发布前需要内容草稿';
  }
  if (to === 'published') {
    if (!String(g.publishedAt || '').trim()) errs.publishedAt = '请登记发布时间';
    if (!String(g.publishUrl || '').trim() && !String(g.publishCredential || '').trim()) {
      errs.publishUrl = '必须填写发布链接；无法提供公开链接时填写发布凭据说明';
    }
  }
  if (to === 'reviewed') {
    if (!String(g.reviewBasis || '').trim()) errs.reviewBasis = '复盘需记录结果依据';
    if (!g.decision) errs.decision = '请选择决策（数据不足可选「暂不能判断」）';
  }
  if (to === 'stopped' && !String(g.stoppedReason || '').trim()) {
    errs.stopReason = '停止需记录原因';
  }
  return errs;
}

// 推进请求只带目标状态需要的登记信息，不携带内容正文（文案不经状态接口发送）。
function f_advancePayload(draft, to) {
  const g = draft || {};
  if (to === 'published') {
    return { publishedAt: g.publishedAt, publishUrl: g.publishUrl, publishCredential: g.publishCredential };
  }
  if (to === 'reviewed') {
    return { reviewBasis: g.reviewBasis, decision: g.decision || null };
  }
  if (to === 'stopped') {
    return { stopReason: g.stoppedReason };
  }
  return {};
}

// ---------- 纯工具规则 ----------

// 数值千分位（非有限数原样字符串回显）。
function f_fmtNum(n) {
  if (n == null) return '';
  const num = Number(n);
  return Number.isFinite(num) ? num.toLocaleString() : String(n);
}

// 客户端日历校验（与服务端一致：2026-02-30 / 09-32 拒绝）。
function f_isValidDateStr(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
  const [y, m, d] = String(s).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function f_todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 活动逾期：仅 draft / pending 两态且计划时间已过才算逾期。
function f_isOverdue(a) {
  if (a.status !== 'draft' && a.status !== 'pending') return false;
  if (!a.plannedAt) return false;
  const t = new Date(a.plannedAt);
  return !Number.isNaN(t.getTime()) && t.getTime() < Date.now();
}

// CSV 导入列映射：弹窗列勾选 { 列序: 字段名 } → { 字段名: 列序 }。
function f_importMappingOf(m) {
  const mapping = {};
  for (const [i, f] of Object.entries(m.colFields || {})) if (f) mapping[f] = Number(i);
  return mapping;
}

// ---------- 数据查询（读 components.state） ----------

// 版本选择默认值：当前版本优先，否则最后一个候选。
function f_defaultVersionSel(components) {
  const data = components.state.data;
  if (!data) return null;
  if (data.current) return data.current;
  const vs = data.versions || [];
  return vs.length ? vs[vs.length - 1].version : null;
}

function f_currentVersion(components) {
  const cur = components.state.data?.current;
  if (!cur) return null;
  return (components.state.data?.versions || []).find((v) => v.version === cur) || null;
}

// 未保存判定：定位 / 定价草稿、抽屉编辑、弹窗填写任一存在即有未保存（切换项目守卫用）。
function f_hasUnsaved(components) {
  const state = components.state;
  return state.phase === 'ready' && !!(
    state.dirty
    || state.priceDirty
    || state.drawer?.dirty // 抽屉编辑（内容 / 素材 / 登记信息）
    || state.modal // 新建 / 编辑弹窗中的填写内容
  );
}

// ---------- 效果数据（effect）查询 ----------

function f_effectData(components) {
  const effect = components.state.effect;
  return effect && effect.initialized === true ? effect : null;
}
function f_effCard(components, metricKey) {
  return (f_effectData(components)?.cards || []).find((c) => c.metricKey === metricKey) || null;
}
function f_metricNameOf(components, key) {
  return (f_effectData(components)?.definitions || []).find((d) => d.key === key)?.name || key;
}
function f_channelLabelOf(components, id) {
  return id ? ((f_effectData(components)?.channels || []).find((c) => c.id === id)?.platform || id) : '未指定归属';
}
function f_expLabelOf(components, id) {
  return (f_effectData(components)?.experiments || []).find((x) => x.id === id)?.hypothesis || id;
}

// ---------- 渠道与行动看板（board）查询 ----------

function f_boardData(components) {
  const board = components.state.board;
  return board && board.initialized === true ? board : null;
}
function f_boardChannel(components, id) {
  return (f_boardData(components)?.channels || []).find((c) => c.id === id) || null;
}
function f_boardExperiment(components, id) {
  return (f_boardData(components)?.experiments || []).find((e) => e.id === id) || null;
}
function f_boardActivity(components, id) {
  return (f_boardData(components)?.activities || []).find((a) => a.id === id) || null;
}

// 看板活动列表：剔除损坏行，按渠道 / 实验筛选（空值 = 不过滤），保序。
function f_filteredActivities(components) {
  const b = f_boardData(components);
  const { chanFilter, expFilter } = components.state;
  return (b.activities || []).filter((a) => a.corrupt !== true)
    .filter((a) => !chanFilter || a.channelId === chanFilter)
    .filter((a) => !expFilter || a.experimentId === expFilter);
}

// ---------- 增长 AI（growth）查询 ----------

function f_growthData(components) {
  const growth = components.state.growth;
  return growth && growth.initialized === true ? growth : null;
}

// 数据通道说明：营销保存流需要 { ok, status, json } 原始形态（409 冲突 / 400 字段错误分流，
// 见 marketing.js apiJson），不适用 fetchApi 抛错语义，故本域不收数据通道，仅收纯规则与查询。

// REQ-20261007-001：marketing 业务流程。状态与显示回调显式传入，DOM 和控件事件留在 View。
// 工厂只建立闭包；API、计时器与持久化均在用户操作或刷新时执行。

// 业务依赖使用本模块的真实规则；View 只需提供输入与展示能力。
const f_MARKETING_RULES = Object.freeze({
  TABS: [
    { key: 'overview', label: '概览' },
    { key: 'positioning', label: '定位与定价' },
    { key: 'channels', label: '渠道与行动' },
    { key: 'review', label: '效果与复盘' },
  ],
  ACTIVITY_STATUS_LABEL: Object.fromEntries([
    ['draft', '草稿'], ['pending', '待发布'], ['published', '已发布'],
    ['observing', '观察中'], ['reviewed', '已复盘'], ['stopped', '已停止'],
  ]),
  AI_ADOPT_TOAST: {
    positioning: '定位候选已作为「假设」证据写入档案（来源指向 agent-runs，可追溯）',
    pricing: '已写入候选定价版本（候选不自动成为当前方案，需显式设为当前）',
    channel: '渠道已创建（候选渠道不自动变为已验证，需按验证方法执行实验）',
    experiment: '实验已创建（草稿状态，人工确认后开始观察）',
    activity: '行动草稿已创建（人工复制发布，不自动发送）',
    review: '复盘已创建（依据固定为保存时观察快照）',
  },
  AI_TYPE_LABEL: Object.fromEntries([
    ['positioning', '梳理定位'], ['pricing', '分析定价'], ['channels', '制定渠道计划'],
    ['content', '生成内容'], ['review', '复盘'],
  ]),
  DEFAULT_TAB: 'overview',
  EVIDENCE_TYPES: [['fact', '事实'], ['hypothesis', '假设'], ['unverified', '待确认']],
  STAGES: [['exploring', '探索'], ['validating', '验证'], ['launched', '上线'], ['growing', '增长']]
});
function f_marketingBusinessDefaults(state) {
  return {
    advancePayload: (to) => f_advancePayload(state.drawer?.draft || {}, to),
    blankPricing: f_blankPricing,
    boardActivity: (id) => f_boardActivity({ state }, id),
    boardChannel: (id) => f_boardChannel({ state }, id),
    boardExperiment: (id) => f_boardExperiment({ state }, id),
    clientValidate: () => f_clientValidate(state.draft?.positioning || {}),
    clientValidatePricing: () => f_clientValidatePricing(state.priceDraft || {}),
    defaultVersionSel: () => f_defaultVersionSel({ state }),
    drawerClientCheck: (to) => f_drawerClientCheck(state.drawer?.draft || {}, to),
    effectData: () => f_effectData({ state }),
    growthData: () => f_growthData({ state }),
    importMappingOf: f_importMappingOf, isValidDateStr: f_isValidDateStr, todayStr: f_todayStr,
  };
}

function f_createMarketingActions(components) {
  const business = f_marketingBusinessDefaults(components.state);
  const {
    ACTIVITY_STATUS_LABEL = f_MARKETING_RULES.ACTIVITY_STATUS_LABEL,
    AI_ADOPT_TOAST = f_MARKETING_RULES.AI_ADOPT_TOAST,
    AI_TYPE_LABEL = f_MARKETING_RULES.AI_TYPE_LABEL,
    DEFAULT_TAB = f_MARKETING_RULES.DEFAULT_TAB,
    EVIDENCE_TYPES = f_MARKETING_RULES.EVIDENCE_TYPES,
    STAGES = f_MARKETING_RULES.STAGES,
    advancePayload: f_advancePayload = business.advancePayload,
    TABS = f_MARKETING_RULES.TABS,
    applyTab,
    showSwitchDialog,
    blankPricing: f_blankPricing = business.blankPricing,
    boardActivity: f_boardActivity = business.boardActivity,
    boardChannel: f_boardChannel = business.boardChannel,
    boardExperiment: f_boardExperiment = business.boardExperiment,
    clientValidate: f_clientValidate = business.clientValidate,
    clientValidatePricing: f_clientValidatePricing = business.clientValidatePricing,
    closeSwitchDialog,
    copyTextGrowth,
    defaultVersionSel: f_defaultVersionSel = business.defaultVersionSel,
    drawerClientCheck: f_drawerClientCheck = business.drawerClientCheck,
    effectData: f_effectData = business.effectData,
    focusBoardError,
    focusFirstError,
    growthData: f_growthData = business.growthData,
    importMappingOf: f_importMappingOf = business.importMappingOf,
    isValidDateStr: f_isValidDateStr = business.isValidDateStr,
    notifyState,
    render,
    setSwitchSaving,
    showInitBusy,
    showSwitchSaveError,
    showToast,
    showToastGrowth,
    state,
    syncButtons,
    todayStr: f_todayStr = business.todayStr
  } = components;

  // View 收集的输入只改变草稿，不触发保存或项目切换。
  function updatePositioning(input) {
    if (!state.draft || state.saving) return false;
    Object.assign(state.draft.positioning, input);
    markDirty();
    return true;
  }
  function updatePriceDraft(input) {
    if (!state.priceDraft || state.pricingSaving) return false;
    Object.assign(state.priceDraft, input);
    state.priceDirty = true;
    return true;
  }

  function setTab(tab) {
    if (!TABS.some((x) => x.key === tab && !x.disabled)) return;
    if (state.tab === tab) return;
    state.tab = tab;
    applyTab(tab);
    if (tab === 'channels') ensureBoard(); // 首次进入渠道与行动拉取看板数据
    if (tab === 'review') ensureEffect(); // 首次进入效果与复盘拉取效果数据
    notifyState();
  }

  function snapshot() {
    return {
      tab: state.tab,
      view: state.versionSel || null,
      // 渠道与行动浏览态（表单草稿不进快照）
      board: state.tab === 'channels' ? {
        channel: state.chanFilter || '',
        experiment: state.expFilter || '',
        drawer: state.drawer?.id || null,
      } : null,
      // 效果与复盘浏览态（录入 / 导入 / 复盘弹层填写不进快照）
      review: state.tab === 'review' ? {
        from: state.effFrom || '',
        to: state.effTo || '',
        channel: state.effChan || '',
        experiment: state.effExp || '',
        metric: state.effMetric || null,
      } : null,
    };
  }

  function restoreView(snap) {
    state.pendingRestore = snap && typeof snap === 'object' ? snap : null;
    if (state.phase === 'ready' && state.pendingRestore) applyPendingRestore();
  }

  function applyPendingRestore() {
    const pr = state.pendingRestore;
    if (!pr) return;
    state.pendingRestore = null;
    if (TABS.some((x) => x.key === pr.tab && !x.disabled)) state.tab = pr.tab;
    if (pr.view && (state.data?.versions || []).some((v) => v.version === pr.view)) state.versionSel = pr.view;
    if (pr.board && typeof pr.board === 'object') {
      state.chanFilter = String(pr.board.channel || '');
      state.expFilter = String(pr.board.experiment || '');
      state.pendingDrawerId = pr.board.drawer || null;
      if (state.tab === 'channels') ensureBoard();
    }
    if (pr.review && typeof pr.review === 'object') {
      state.effFrom = String(pr.review.from || '');
      state.effTo = String(pr.review.to || '');
      state.effChan = String(pr.review.channel || '');
      state.effExp = String(pr.review.experiment || '');
      state.effMetric = pr.review.metric || null;
      if (state.tab === 'review') ensureEffect();
    }
  }

  function guardProjectSwitch(next, apply, cancel) {
    if (!window.ATBActions.marketing.hasUnsaved({ state })) { apply(); return; }
    state.pendingSwitch = { next, apply, cancel };
    showSwitchDialog(next);
  }

  function url(pathname) {
    return state.project ? `${pathname}${pathname.includes('?') ? '&' : '?'}project=${encodeURIComponent(state.project)}` : pathname;
  }

  async function apiJson(pathname, body) {
    const opts = body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : undefined;
    const r = await fetch(url(pathname), opts);
    let j = {};
    try { j = await r.json(); } catch { j = {}; /* 空响应体：保持空对象，交调用方按 ok/status 分流 */ }
    return { ok: r.ok, status: r.status, json: j };
  }

  function buildDraft() {
    const p = state.data?.profile || {};
    const pos = p.positioning || {};
    state.draft = {
      positioning: {
        intro: pos.intro || '',
        stage: STAGES.some(([k]) => k === pos.stage) ? pos.stage : 'exploring',
        markets: pos.markets || '',
        audience: pos.audience || '',
        scenarios: pos.scenarios || '',
        painPoints: pos.painPoints || '',
        alternatives: pos.alternatives || '',
        differentiators: pos.differentiators || '',
        links: pos.links || '',
        stageGoal: pos.stageGoal || '',
        primaryMetric: pos.primaryMetric || '',
        budget: pos.budget == null ? '' : pos.budget,
        weeklyHours: pos.weeklyHours == null ? '' : pos.weeklyHours,
      },
      evidence: (Array.isArray(p.evidence) ? p.evidence : []).map((e) => ({
        id: e.id || '', type: EVIDENCE_TYPES.some(([k]) => k === e.type) ? e.type : 'unverified',
        content: e.content || '', source: e.source || '', collectedAt: (e.collectedAt || '').slice(0, 10),
      })),
    };
    state.priceDraft = f_blankPricing();
    state.dirty = false;
    state.priceDirty = false;
    state.fieldErrors = {};
    state.priceFieldErrors = {};
    state.saveError = null;
    state.conflict = false;
  }

  function applyServerState(payload) {
    state.data = payload;
    if (payload?.profile?.revision) state.baseRevision = payload.profile.revision;
    if (!state.versionSel) state.versionSel = f_defaultVersionSel();
  }

  async function refresh() {
    state.phase = 'loading';
    state.loadError = null;
    render();
    let r;
    try {
      r = await apiJson('/api/marketing/state');
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (r.ok && r.json && r.json.initialized === true) {
      applyServerState(r.json);
      state.phase = 'ready';
      buildDraft(); // 全量拉取即重建草稿（进入视图 / 切换项目 / 重试路径；编辑中不走本函数）
    } else if (r.ok) {
      state.data = null;
      state.phase = 'empty';
    } else {
      state.phase = 'error';
      state.loadError = r.json?.error || `读取失败（${r.status}）`;
    }
    render();
  }

  async function doInit() {
    if (state.busyInit) return;
    state.busyInit = true;
    state.initError = null;
    showInitBusy();
    let r;
    try {
      r = await apiJson('/api/marketing/init', {});
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    state.busyInit = false;
    if (r.ok && r.json?.initialized === true) {
      applyServerState(r.json);
      state.phase = 'ready';
      state.draftFromReadme = true; // 表单明示草稿来源（README 仅作起点）
      buildDraft();
      notifyState();
    } else {
      state.phase = 'empty';
      state.initError = r.json?.error || `初始化失败（${r.status}），可重试`;
    }
    render();
  }

  async function saveNow() {
    if (state.saving) return false;
    const errs = f_clientValidate();
    if (Object.keys(errs).length) {
      state.fieldErrors = { ...state.fieldErrors, ...errs };
      render();
      focusFirstError(errs);
      return false;
    }
    state.saving = true;
    state.saveError = null;
    syncButtons();
    let r;
    try {
      r = await apiJson('/api/marketing/profile', {
        revision: state.baseRevision,
        positioning: state.draft.positioning,
        evidence: state.draft.evidence,
      });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    state.saving = false;
    if (r.ok && r.json?.initialized === true) {
      applyServerState(r.json);
      state.dirty = false;
      state.savedAt = new Date().toISOString();
      state.conflict = false;
      state.fieldErrors = {};
      state.saveError = null;
      if (state.draftFromReadme) state.draftFromReadme = false; // 首次保存后不再标注 README 草稿
      render();
      notifyState();
      return true;
    }
    if (r.status === 409) {
      state.conflict = true; // 本地草稿保留；「重新载入」更新基线后重试
      render();
      return false;
    }
    if (r.json?.fields) {
      state.fieldErrors = r.json.fields;
      render();
      focusFirstError(r.json.fields);
      return false;
    }
    state.saveError = r.json?.error || `保存失败（${r.status}）`;
    render();
    return false;
  }

  async function reloadFromServer() {
    if (state.reloading) return;
    state.reloading = true;
    state.saveError = null;
    render();
    let r;
    try {
      r = await apiJson('/api/marketing/state');
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    state.reloading = false;
    if (r.ok && r.json?.initialized === true) {
      applyServerState(r.json);
      state.conflict = false;
      state.fieldErrors = {};
      // 不 buildDraft()：本地草稿保留，仅基线与版本上下文更新
    } else if (r.ok) {
      state.data = null;
      state.phase = 'empty'; // 档案已被删除：回空态引导
    } else {
      state.saveError = r.json?.error || `重新载入失败（${r.status}）`;
    }
    render();
  }

  async function savePricingNow() {
    if (state.pricingSaving) return false;
    const errs = f_clientValidatePricing();
    if (Object.keys(errs).length) {
      state.priceFieldErrors = { ...state.priceFieldErrors, ...errs };
      render();
      focusFirstError(errs);
      return false;
    }
    state.pricingSaving = true;
    state.priceSaveError = null;
    syncButtons();
    const d = state.priceDraft;
    const body = {
      model: d.model,
      currency: String(d.currency || '').trim(),
      cycle: String(d.cycle || '').trim(),
      packages: d.packages,
      costBasis: d.costBasis,
      competitorBasis: d.competitorBasis,
      validationMethod: d.validationMethod,
    };
    let r;
    try {
      r = await apiJson('/api/marketing/pricing', body);
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    state.pricingSaving = false;
    if (r.ok && r.json?.state?.initialized === true) {
      applyServerState(r.json.state);
      state.priceDirty = false;
      state.priceSavedAt = new Date().toISOString();
      state.priceDraft = f_blankPricing(); // 新候选从头填写；刚保存的版本在右侧版本历史可只读查看
      state.priceFieldErrors = {};
      state.priceSaveError = null;
      if (r.json.version?.version) state.versionSel = r.json.version.version;
      render();
      notifyState();
      return true;
    }
    if (r.json?.fields) {
      state.priceFieldErrors = r.json.fields;
      render();
      focusFirstError(r.json.fields);
      return false;
    }
    state.priceSaveError = r.json?.error || `保存失败（${r.status}）`;
    render();
    return false;
  }

  async function setCurrent(version) {
    if (state.settingCurrent) return;
    state.settingCurrent = version;
    state.opError = null;
    syncButtons();
    let r;
    try {
      r = await apiJson('/api/marketing/pricing/current', { version });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    state.settingCurrent = null;
    if (r.ok && r.json?.initialized === true) {
      applyServerState(r.json);
    } else {
      state.opError = r.json?.error || `设置失败（${r.status}）`;
    }
    render();
    notifyState();
  }

  function selectVersion(version) {
    if (!(state.data?.versions || []).some((v) => v.version === version)) return;
    state.versionSel = version;
    render(); // 表单草稿经 draft 保留，重绘不丢编辑
    notifyState();
  }

  function discardDraft() {
    if (state.data) buildDraft();
    state.dirty = false;
    state.priceDirty = false;
    state.modal = null;
    if (state.drawer && state.board) {
      const live = f_boardActivity(state.drawer.id);
      state.drawer = live ? buildDrawerDraft(live) : null;
    }
    render();
  }

  function cancelSwitch() {
    const p = state.pendingSwitch;
    if (!p) return;
    state.pendingSwitch = null;
    closeSwitchDialog();
    p.cancel?.();
  }

  async function saveAndSwitch() {
    const p = state.pendingSwitch;
    if (!p) return;
    setSwitchSaving(true);
    const okProfile = state.dirty ? await saveNow() : true;
    const okPrice = state.priceDirty ? await savePricingNow() : true;
    const okDrawer = state.drawer?.dirty ? await saveDrawerNow() : true;
    setSwitchSaving(false);
    if (okProfile && okPrice && okDrawer) {
      state.pendingSwitch = null;
      closeSwitchDialog();
      p.apply();
    } else {
      showSwitchSaveError();
    }
  }

  function discardAndSwitch() {
    const p = state.pendingSwitch;
    if (!p) return;
    state.pendingSwitch = null;
    closeSwitchDialog();
    discardDraft();
    p.apply();
  }

  function ensureEffect() {
    if (state.effectPhase === 'idle' || state.effectPhase === 'error') refreshEffect();
  }

  function sanitizeEffectRefs() {
    const e = f_effectData();
    if (!e) return;
    if (state.effChan && !(e.channels || []).some((c) => c.id === state.effChan)) state.effChan = '';
    if (state.effExp && !(e.experiments || []).some((x) => x.id === state.effExp)) state.effExp = '';
    if (state.effMetric && !(e.cards || []).some((c) => c.metricKey === state.effMetric)) state.effMetric = null;
  }

  async function refreshEffect() {
    state.effectPhase = 'loading';
    state.effectError = null;
    render();
    const q = [];
    if (state.effFrom) q.push(`from=${encodeURIComponent(state.effFrom)}`);
    if (state.effTo) q.push(`to=${encodeURIComponent(state.effTo)}`);
    if (state.effChan) q.push(`channel=${encodeURIComponent(state.effChan)}`);
    if (state.effExp) q.push(`experiment=${encodeURIComponent(state.effExp)}`);
    let r;
    try {
      r = await apiJson(`/api/marketing/effect${q.length ? `?${q.join('&')}` : ''}`);
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (r.ok && r.json && r.json.initialized === true) {
      state.effect = r.json;
      state.effectPhase = 'ready';
      sanitizeEffectRefs();
    } else if (r.ok) {
      state.effect = null;
      state.effectPhase = 'ready';
    } else {
      state.effectPhase = 'error';
      state.effectError = r.json?.error || `读取失败（${r.status}）`;
    }
    render();
  }

  function blankObservationModal() {
    return {
      kind: 'observation', metricKey: '', value: '', unit: '',
      dateStart: f_todayStr(), dateEnd: f_todayStr(),
      channelId: '', experimentId: '', source: '手工记录', timezone: 'UTC+8', reason: '',
      fieldErrors: {}, error: null, saving: false,
    };
  }

  function blankImportModal() {
    return {
      kind: 'import', step: 1, csv: '', header: [], colFields: {},
      preview: null, choices: {}, result: null, error: null, busy: false, fieldErrors: {},
    };
  }

  function blankReviewModal() {
    return {
      kind: 'review', experimentId: '', periodStart: '', periodEnd: '',
      target: '', actual: '', basis: '', conclusion: '', nextStep: '', insufficient: false,
      fieldErrors: {}, error: null, saving: false,
    };
  }

  function blankMetricModal() {
    return {
      kind: 'metric', name: '', key: '', category: 'usage', kind: 'delta', unit: '', dedup: '',
      fieldErrors: {}, error: null, saving: false,
    };
  }

  async function importNext() {
    const m = state.modal;
    if (!m || m.busy) return;
    if (m.step === 1) {
      if (!String(m.csv || '').trim()) {
        m.error = '请先粘贴 CSV 内容';
        render();
        return;
      }
      m.error = null;
      const firstLine = String(m.csv).replace(/^\uFEFF/, '').split(/\r?\n/).find((l) => l.trim()) || '';
      m.header = firstLine.split(',').map((s) => s.trim());
      m.step = 2;
      render();
      return;
    }
    if (m.step === 2) {
      m.busy = true;
      m.error = null;
      render();
      let r;
      try {
        r = await apiJson('/api/marketing/import/preview', { csv: m.csv, mapping: f_importMappingOf(m) });
      } catch (e) {
        r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
      }
      if (state.modal === m) m.busy = false;
      if (r.ok && r.json && Array.isArray(r.json.rows)) {
        m.preview = r.json;
        m.choices = {};
        m.fieldErrors = {};
        m.step = 3;
        render();
      } else {
        m.error = r.json?.error || `预览失败（${r.status}），可重试`;
        render();
      }
    }
  }

  function importBack() {
    const m = state.modal;
    if (!m) return;
    if (m.step === 2) m.step = 1;
    else if (m.step === 3) m.step = 2;
    m.error = null;
    m.fieldErrors = {};
    render();
  }

  async function importSubmit() {
    const m = state.modal;
    if (!m || m.busy) return;
    const rows = m.preview?.rows || [];
    if (rows.some((x) => x.status === 'error')) return; // 按钮已禁用，双保险：错误行不提交
    const errs = {};
    for (const c of rows.filter((x) => x.status === 'conflict')) {
      const ch = m.choices[c.rowNo];
      if (!ch || (ch.action !== 'revise' && ch.action !== 'skip')) {
        errs[`rows.${c.rowNo}`] = `第 ${c.rowNo} 行值冲突：需明确选择修订或跳过（不静默相加）`;
      } else if (ch.action === 'revise' && !String(ch.reason || '').trim()) {
        errs[`rows.${c.rowNo}.reason`] = `第 ${c.rowNo} 行选择修订需填写修改理由`;
      }
    }
    if (Object.keys(errs).length) {
      m.fieldErrors = errs;
      render();
      return;
    }
    m.fieldErrors = {};
    m.busy = true;
    m.error = null;
    render();
    let r;
    try {
      r = await apiJson('/api/marketing/import/commit', { csv: m.csv, mapping: f_importMappingOf(m), choices: m.choices });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (state.modal === m) m.busy = false;
    if (r.ok && r.json && typeof r.json.created === 'number') {
      m.result = r.json;
      m.step = 4;
      render();
      await refreshEffect();
      notifyState();
      return;
    }
    if (r.json?.fields) m.fieldErrors = r.json.fields;
    m.error = r.json?.error || `提交失败（${r.status}），可重试`;
    render();
  }

  async function submitObservationModal() {
    const m = state.modal;
    if (!m || m.saving) return;
    const errs = {};
    if (!m.metricKey) errs.metricKey = '请选择指标';
    if (!f_isValidDateStr(m.dateStart)) errs.dateStart = '开始日期应为合法的 YYYY-MM-DD';
    if (!f_isValidDateStr(m.dateEnd)) errs.dateEnd = '结束日期应为合法的 YYYY-MM-DD';
    if (f_isValidDateStr(m.dateStart) && f_isValidDateStr(m.dateEnd) && String(m.dateStart) > String(m.dateEnd)) {
      errs.dateEnd = '结束日期不能早于开始日期';
    }
    if (m.value !== '' && m.value != null) {
      const n = Number(m.value);
      if (!Number.isFinite(n) || n < 0) errs.value = '值必须是不小于 0 的数字（未知请留空，真实零填 0）';
    }
    if (Object.keys(errs).length) {
      m.fieldErrors = { ...m.fieldErrors, ...errs };
      render();
      return;
    }
    m.saving = true;
    m.error = null;
    render();
    const data = {
      metricKey: m.metricKey, dateStart: m.dateStart, dateEnd: m.dateEnd,
      value: m.value === '' || m.value == null ? null : Number(m.value),
      unit: m.unit, channelId: m.channelId || null, experimentId: m.experimentId || null,
      source: m.source || '手工记录', timezone: m.timezone, reason: m.reason,
    };
    let r;
    try {
      r = await apiJson('/api/marketing/observation', { data });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (state.modal === m) m.saving = false;
    if (r.ok && r.json?.observation) {
      state.modal = null;
      showToast(r.json.revised === true ? '已修订（修改理由已入历史）' : r.json.created === false ? '与现有记录一致：无变化（不重复计算）' : '观察已保存');
      render();
      await refreshEffect();
      notifyState();
      return;
    }
    handleModalFail(m, r);
  }

  async function submitReviewModal() {
    const m = state.modal;
    if (!m || m.saving) return;
    const errs = {};
    if (!f_isValidDateStr(m.periodStart)) errs.periodStart = '观察开始应为合法的 YYYY-MM-DD';
    if (!f_isValidDateStr(m.periodEnd)) errs.periodEnd = '观察结束应为合法的 YYYY-MM-DD';
    if (f_isValidDateStr(m.periodStart) && f_isValidDateStr(m.periodEnd) && String(m.periodStart) > String(m.periodEnd)) {
      errs.periodEnd = '观察结束不能早于观察开始';
    }
    if (!String(m.conclusion || '').trim()) errs.conclusion = '复盘结论不能为空';
    if (!m.insufficient && (!String(m.target || '').trim() || !String(m.actual || '').trim())) {
      errs.insufficient = '缺少目标 / 实际：无数据请勾选「数据不足」（不伪造改善幅度）';
    }
    if (Object.keys(errs).length) {
      m.fieldErrors = { ...m.fieldErrors, ...errs };
      render();
      return;
    }
    m.saving = true;
    m.error = null;
    render();
    const data = {
      experimentId: m.experimentId || null, periodStart: m.periodStart, periodEnd: m.periodEnd,
      target: m.target, actual: m.actual, basis: m.basis, conclusion: m.conclusion,
      nextStep: m.nextStep, insufficient: m.insufficient === true,
    };
    let r;
    try {
      r = await apiJson('/api/marketing/review', { data });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (state.modal === m) m.saving = false;
    if (r.ok && r.json?.review) {
      state.modal = null;
      showToast(m.insufficient ? '复盘已保存（数据不足，不伪造依据）' : '复盘已保存（依据快照已固定，不随修订改变）');
      render();
      await refreshEffect();
      notifyState();
      return;
    }
    handleModalFail(m, r);
  }

  async function submitMetricModal() {
    const m = state.modal;
    if (!m || m.saving) return;
    const errs = {};
    if (!String(m.name || '').trim()) errs.name = '指标名称不能为空';
    if (!String(m.unit || '').trim()) errs.unit = '单位 / 币种不能为空';
    if (Object.keys(errs).length) {
      m.fieldErrors = { ...m.fieldErrors, ...errs };
      render();
      return;
    }
    m.saving = true;
    m.error = null;
    render();
    let r;
    try {
      r = await apiJson('/api/marketing/metric', { data: { ...m } });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (state.modal === m) m.saving = false;
    if (r.ok && r.json?.definition) {
      state.modal = null;
      showToast('自定义指标已保存');
      render();
      await refreshEffect();
      notifyState();
      return;
    }
    handleModalFail(m, r);
  }

  function ensureBoard() {
    if (state.boardPhase === 'idle' || state.boardPhase === 'error') refreshBoard();
  }

  function sanitizeBoardRefs() {
    if (state.chanFilter && !f_boardChannel(state.chanFilter)) state.chanFilter = '';
    if (state.expFilter && !f_boardExperiment(state.expFilter)) state.expFilter = '';
    if (state.drawer) {
      const live = f_boardActivity(state.drawer.id);
      if (!live || live.corrupt) state.drawer = null;
      else if (!state.drawer.dirty) state.drawer.baseRevision = live.revision;
    }
    if (state.pendingDrawerId) {
      const live = f_boardActivity(state.pendingDrawerId);
      if (live && !state.drawer) {
        state.drawer = buildDrawerDraft(live);
        state.pendingDrawerId = null;
      } else if (!live) {
        state.pendingDrawerId = null;
      }
    }
  }

  async function refreshBoard() {
    state.boardPhase = 'loading';
    state.boardError = null;
    render();
    let r;
    try {
      r = await apiJson('/api/marketing/board');
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (r.ok && r.json && r.json.initialized === true) {
      state.board = r.json;
      state.boardPhase = 'ready';
      sanitizeBoardRefs();
    } else if (r.ok) {
      state.board = null;
      state.boardPhase = 'ready';
    } else {
      state.boardPhase = 'error';
      state.boardError = r.json?.error || `读取失败（${r.status}）`;
    }
    render();
  }

  function applyBoardResponse(payload) {
    if (payload && payload.board && payload.board.initialized === true) {
      state.board = payload.board;
      state.boardPhase = 'ready';
      sanitizeBoardRefs();
    }
  }

  function buildDrawerDraft(a) {
    return {
      id: a.id,
      baseRevision: a.revision,
      dirty: false,
      saving: false,
      fieldErrors: {},
      conflict: false,
      error: null,
      savedAt: null,
      draft: {
        channelId: a.channelId || '',
        experimentId: a.experimentId || '',
        title: a.title || '',
        contentDraft: a.contentDraft || '',
        materialRefs: a.materialRefs || '',
        plannedAt: a.plannedAt || '',
        timezone: a.timezone || '',
        owner: a.owner || '',
        nextStep: a.nextStep || '',
        publishUrl: a.publishUrl || '',
        publishedAt: a.publishedAt || '',
        publishCredential: a.publishCredential || '',
        reviewBasis: a.reviewBasis || '',
        decision: a.decision || '',
        stoppedReason: a.stoppedReason || '',
      },
    };
  }

  function openDrawer(id) {
    const a = f_boardActivity(id);
    if (!a || a.corrupt) return;
    state.drawer = buildDrawerDraft(a);
    state.modal = null;
    render();
    notifyState();
  }

  function closeDrawer() {
    state.drawer = null;
    render();
    notifyState();
  }

  function drawerMarkDirty() {
    if (state.drawer) state.drawer.dirty = true;
  }

  async function saveDrawerNow() {
    const d = state.drawer;
    if (!d || d.saving) return false;
    d.saving = true;
    d.error = null;
    render();
    let r;
    try {
      r = await apiJson('/api/marketing/activity/save', {
        id: d.id,
        revision: d.baseRevision,
        data: { ...d.draft },
      });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    d.saving = false;
    if (r.ok && r.json?.activity) {
      applyBoardResponse(r.json);
      const live = f_boardActivity(d.id);
      if (live) d.baseRevision = live.revision;
      d.dirty = false;
      d.savedAt = new Date().toISOString();
      d.fieldErrors = {};
      d.conflict = false;
      showToast('行动已保存');
      render();
      return true;
    }
    if (r.status === 409) {
      d.conflict = true; // 本地草稿保留；「重新载入」更新基线后重试
      render();
      return false;
    }
    if (r.json?.fields) {
      d.fieldErrors = r.json.fields;
      render();
      return false;
    }
    d.error = r.json?.error || `保存失败（${r.status}）`;
    render();
    return false;
  }

  async function drawerReload() {
    const d = state.drawer;
    if (!d) return;
    await refreshBoard();
    const live = d.id ? f_boardActivity(d.id) : null;
    if (live && state.drawer) {
      state.drawer.baseRevision = live.revision;
      state.drawer.conflict = false;
      state.drawer.fieldErrors = {};
      render();
    }
  }

  async function drawerTransition(to, endpoint = '/api/marketing/activity/status', extra = {}) {
    const d = state.drawer;
    if (!d || d.saving) return false;
    const errs = endpoint === '/api/marketing/activity/correct'
      ? (String(extra.reason || '').trim() ? {} : { reason: '更正需记录原因（误操作说明）' })
      : f_drawerClientCheck(to);
    if (Object.keys(errs).length) {
      d.fieldErrors = { ...d.fieldErrors, ...errs };
      render();
      focusBoardError(errs);
      return false;
    }
    d.saving = true;
    d.error = null;
    render();
    let r;
    try {
      r = await apiJson(endpoint, {
        id: d.id,
        revision: d.baseRevision,
        to,
        ...extra,
        ...(endpoint === '/api/marketing/activity/status' ? { payload: f_advancePayload(to) } : {}),
      });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    d.saving = false;
    if (r.ok && r.json?.board) {
      applyBoardResponse(r.json);
      const live = f_boardActivity(d.id);
      if (live) d.baseRevision = live.revision;
      d.fieldErrors = {};
      d.conflict = false;
      showToast(endpoint === '/api/marketing/activity/correct' ? '已更正（原因已入操作历史）' : `已${to === 'stopped' ? '停止' : ACTIVITY_STATUS_LABEL[to] ? `标记为${ACTIVITY_STATUS_LABEL[to]}` : '更新'}`);
      render();
      notifyState();
      return true;
    }
    if (r.status === 409) {
      d.conflict = true;
      render();
      return false;
    }
    if (r.json?.fields) {
      d.fieldErrors = r.json.fields;
      render();
      focusBoardError(r.json.fields);
      return false;
    }
    d.error = r.json?.error || `操作失败（${r.status}）`;
    render();
    return false;
  }

  function blankChannelModal() {
    return {
      kind: 'channel', editId: null, baseRevision: 1,
      platform: '', link: '', audience: '', languages: '', formats: '',
      priority: 'medium', reason: '', weeklyEffort: '', dataAccess: '', capabilities: '',
      fieldErrors: {}, error: null, saving: false,
    };
  }

  function blankExperimentModal() {
    return {
      kind: 'experiment', editId: null, baseRevision: 1,
      channelId: '', hypothesis: '', primaryMetric: '', observationStart: '', observationEnd: '',
      successCriteria: '', currency: '', budgetPlanned: '', budgetActual: '',
      hoursPlanned: '', hoursActual: '', pricingVersion: '', decision: '', decisionBasis: '',
      fieldErrors: {}, error: null, saving: false,
    };
  }

  function blankActivityModal() {
    return {
      kind: 'activity',
      title: '', channelId: state.chanFilter || '', experimentId: state.expFilter || '',
      plannedAt: '', timezone: '', owner: '',
      fieldErrors: {}, error: null, saving: false,
    };
  }

  function openReqModal() {
    state.modal = {
      kind: 'req',
      key: `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`, // 幂等 key：同弹窗重试复用
      title: '', description: '',
      fieldErrors: {}, error: null, saving: false,
    };
    render();
  }

  async function submitChannelModal() {
    const m = state.modal;
    if (!m || m.saving) return;
    m.saving = true;
    m.error = null;
    render();
    const data = {
      platform: m.platform, link: m.link, audience: m.audience, languages: m.languages,
      formats: m.formats, priority: m.priority, reason: m.reason,
      weeklyEffort: m.weeklyEffort === '' ? null : Number(m.weeklyEffort),
      dataAccess: m.dataAccess, capabilities: m.capabilities,
    };
    let r;
    try {
      r = m.editId
        ? await apiJson('/api/marketing/channel/save', { id: m.editId, revision: m.baseRevision, data })
        : await apiJson('/api/marketing/channel', { data });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (state.modal === m) m.saving = false;
    if (r.ok && r.json?.channel) {
      applyBoardResponse(r.json);
      state.modal = null;
      showToast('渠道已保存');
      render();
      notifyState();
      return;
    }
    handleModalFail(m, r);
  }

  async function submitExperimentModal() {
    const m = state.modal;
    if (!m || m.saving) return;
    m.saving = true;
    m.error = null;
    render();
    const data = {
      channelId: m.channelId || null,
      hypothesis: m.hypothesis, primaryMetric: m.primaryMetric,
      observationStart: m.observationStart || null, observationEnd: m.observationEnd || null,
      successCriteria: m.successCriteria, currency: m.currency,
      budgetPlanned: m.budgetPlanned === '' ? null : Number(m.budgetPlanned),
      budgetActual: m.budgetActual === '' ? null : Number(m.budgetActual),
      hoursPlanned: m.hoursPlanned === '' ? null : Number(m.hoursPlanned),
      hoursActual: m.hoursActual === '' ? null : Number(m.hoursActual),
      pricingVersion: m.pricingVersion || null,
      decision: m.decision || null,
      decisionBasis: m.decisionBasis,
    };
    let r;
    try {
      r = m.editId
        ? await apiJson('/api/marketing/experiment/save', { id: m.editId, revision: m.baseRevision, data })
        : await apiJson('/api/marketing/experiment', { data });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (state.modal === m) m.saving = false;
    if (r.ok && r.json?.experiment) {
      applyBoardResponse(r.json);
      state.modal = null;
      showToast('实验已保存');
      render();
      notifyState();
      return;
    }
    handleModalFail(m, r);
  }

  async function submitActivityModal() {
    const m = state.modal;
    if (!m || m.saving) return;
    if (!m.channelId) {
      m.fieldErrors = { ...m.fieldErrors, channelId: '请选择渠道' };
      render();
      return;
    }
    if (m.plannedAt && !String(m.timezone || '').trim()) {
      m.fieldErrors = { ...m.fieldErrors, timezone: '填写计划时间时必须指定时区' };
      render();
      return;
    }
    m.saving = true;
    m.error = null;
    render();
    const data = {
      channelId: m.channelId, experimentId: m.experimentId || null, title: m.title,
      plannedAt: m.plannedAt || '', timezone: m.timezone || '', owner: m.owner,
    };
    let r;
    try {
      r = await apiJson('/api/marketing/activity', { data });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (state.modal === m) m.saving = false;
    if (r.ok && r.json?.activity) {
      applyBoardResponse(r.json);
      state.modal = null;
      state.drawer = buildDrawerDraft(r.json.activity); // 创建后直接打开详情抽屉
      showToast('行动已创建（草稿）');
      render();
      notifyState();
      return;
    }
    handleModalFail(m, r);
  }

  async function submitReqModal() {
    const m = state.modal;
    const d = state.drawer;
    if (!m || !d || m.saving) return;
    if (!String(m.title || '').trim()) {
      m.fieldErrors = { ...m.fieldErrors, title: '开发需求标题不能为空' };
      render();
      return;
    }
    m.saving = true;
    m.error = null;
    render();
    let r;
    try {
      r = await apiJson('/api/marketing/activity/req', {
        id: d.id, key: m.key, title: m.title, description: m.description,
      });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (state.modal === m) m.saving = false;
    if (r.ok && r.json?.link?.id) {
      // 就地合并关联（响应 board 缺该条时也可展示）
      const live = f_boardActivity(d.id);
      if (live) {
        live.linkedReqs = [...(live.linkedReqs || []).filter((l) => l.key !== r.json.link.key), r.json.link];
      }
      applyBoardResponse(r.json);
      const live2 = f_boardActivity(d.id);
      if (live2 && !(live2.linkedReqs || []).some((l) => l.id === r.json.link.id)) {
        live2.linkedReqs = [...(live2.linkedReqs || []), r.json.link];
      }
      state.modal = null;
      showToast(r.json.created === false ? '已存在同 key 关联需求（未重复创建）' : `已创建 ${r.json.link.id}（submitted）`);
      render();
      notifyState();
      return;
    }
    handleModalFail(m, r); // 失败保留填写内容与 key，可重试
  }

  function handleModalFail(m, r) {
    if (r.status === 409) {
      m.error = `检测到并发修改（服务端 revision ${r.json?.currentRevision ?? '?'}）：请关闭后重新打开编辑。`;
    } else if (r.json?.fields) {
      m.fieldErrors = r.json.fields;
    } else {
      m.error = r.json?.error || `提交失败（${r.status}），可重试`;
    }
    render();
  }

  async function copyExperimentNow(expId, fromActivityId) {
    let r;
    try {
      r = await apiJson('/api/marketing/experiment/copy', { id: expId, fromActivityId: fromActivityId || null });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (r.ok && r.json?.experiment) {
      applyBoardResponse(r.json);
      showToast('已复制为新实验（行动置为草稿）');
      render();
      notifyState();
    } else {
      state.toast = { msg: r.json?.error || '复制失败，可重试' };
      showToast(state.toast.msg);
    }
  }

  function ensureGrowth() {
    if (state.growthPhase === 'idle' || state.growthPhase === 'error') refreshGrowth();
  }

  async function refreshGrowth() {
    state.growthPhase = 'loading';
    state.growthError = null;
    render();
    let r;
    try {
      r = await apiJson('/api/marketing/growth');
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (r.ok && r.json && r.json.initialized === true) {
      state.growth = r.json;
      state.growthPhase = 'ready';
    } else if (r.ok) {
      state.growth = null;
      state.growthPhase = 'ready';
    } else {
      state.growthPhase = 'error';
      state.growthError = r.json?.error || `读取失败（${r.status}）`;
    }
    render();
  }

  function openAiPanel(type, observation = null) {
    const ty = AI_TYPE_LABEL[type] ? type : 'positioning';
    state.aiPanel = {
      type: ty,
      from: observation?.from || state.effFrom || f_todayStr(),
      to: observation?.to || state.effTo || f_todayStr(),
      inputs: null, inputsPhase: 'loading',
      busy: false, created: null, error: null,
    };
    render();
    aiLoadInputs();
  }

  async function aiLoadInputs() {
    const p = state.aiPanel;
    if (!p) return;
    const q = [`type=${encodeURIComponent(p.type)}`];
    if (p.type === 'review') {
      q.push(`from=${encodeURIComponent(p.from)}`);
      q.push(`to=${encodeURIComponent(p.to)}`);
    }
    let r;
    try {
      r = await apiJson(`/api/marketing/growth/inputs?${q.join('&')}`);
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (state.aiPanel !== p) return;
    if (r.ok) {
      p.inputs = Array.isArray(r.json.inputs) ? r.json.inputs : [];
      p.inputsPhase = 'ready';
    } else {
      p.inputsPhase = 'error';
      p.error = r.json?.error || `读取失败（${r.status}）`;
    }
    render();
  }

  async function aiCopyPrompt() {
    const p = state.aiPanel;
    if (!p || p.busy) return;
    if (p.created) {
      copyTextGrowth(p.created.prompt, '任务提示词');
      return;
    }
    p.busy = true;
    p.error = null;
    render();
    const body = { type: p.type };
    if (p.type === 'review') {
      body.from = p.from;
      body.to = p.to;
    }
    let r;
    try {
      r = await apiJson('/api/marketing/growth/run', body);
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (state.aiPanel !== p) return;
    p.busy = false;
    if (!r.ok) {
      p.error = r.json?.fields
        ? `${r.json.error || '任务创建失败'}：${Object.values(r.json.fields)[0]}`
        : (r.json?.error || `创建失败（${r.status}），可重试`);
      render();
      return;
    }
    p.created = { id: r.json.run.id, prompt: r.json.prompt, status: r.json.run.status };
    render();
    copyTextGrowth(r.json.prompt, '任务提示词');
    refreshGrowth();
  }

  async function aiContinuePrompt(runId) {
    const src = (f_growthData()?.runs || []).find((x) => x.id === runId) || state.aiRun;
    const body = { type: src?.type || 'positioning', continueOf: runId };
    if (src?.observation) {
      body.from = src.observation.from;
      body.to = src.observation.to;
    }
    let r;
    try {
      r = await apiJson('/api/marketing/growth/run', body);
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (!r.ok) {
      showToastGrowth(r.json?.error || `创建接续任务失败（${r.status}）`);
      return;
    }
    copyTextGrowth(r.json.prompt, '继续任务提示词');
    showToastGrowth(`已复制继续任务提示词并登记 ${r.json.run.id}（接续 ${runId}，含历史草稿与采纳记录引用）`);
    refreshGrowth();
  }

  async function openAiRun(id) {
    state.aiRun = { id: String(id), phase: 'loading' };
    state.aiRunError = null;
    state.aiRunNotice = null;
    render();
    let r;
    try {
      r = await apiJson(`/api/marketing/growth/run/${encodeURIComponent(id)}`);
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    if (!state.aiRun || state.aiRun.id !== String(id)) return;
    if (!r.ok) {
      state.aiRun = null;
      state.aiRunError = r.json?.error || `读取失败（${r.status}）`;
      render();
      return;
    }
    state.aiRun = r.json;
    render();
  }

  async function aiSettle(candidateId, action) {
    const run = state.aiRun;
    if (!run || !run.draft || state.aiRunBusy) return;
    state.aiRunBusy = true;
    state.aiRunError = null;
    state.aiRunNotice = null;
    render();
    let r;
    try {
      r = await apiJson(`/api/marketing/growth/run/${action === 'adopt' ? 'adopt' : 'keep'}`, {
        id: run.id, candidateId, data: null,
      });
    } catch (e) {
      r = { ok: false, status: 0, json: { error: `网络错误：${e.message}` } };
    }
    state.aiRunBusy = false;
    if (!r.ok) {
      state.aiRunError = r.json?.fields
        ? `${r.json.error || '操作失败'}：${Object.values(r.json.fields)[0]}`
        : (r.json?.error || `操作失败（${r.status}），草稿已保留可重试`);
      render();
      return;
    }
    if (action === 'adopt') {
      const kind = (run.draft.candidates || []).find((c) => c.id === candidateId)?.kind;
      state.aiRunNotice = r.json.already
        ? '该候选已采纳（幂等，未重复写入正式档案）'
        : `${AI_ADOPT_TOAST[kind] || '候选已采纳'}${r.json.result?.ref ? ` → ${r.json.result.ref}` : ''}`;
    } else {
      state.aiRunNotice = r.json.already
        ? '该候选已是保留草稿状态（幂等）'
        : '已保留草稿（未写入正式档案）：候选保留在 agent-runs，可随时重新处理';
    }
    const notice = state.aiRunNotice;
    await openAiRun(run.id);
    state.aiRunNotice = notice; // openAiRun 会清空提示，此处恢复渲染
    render();
    refreshGrowth();
    if (action === 'adopt') {
      // 采纳可能改变档案 / 看板 / 效果数据：刷新对应读取（保留旧成果，不重置用户输入）
      refresh();
      refreshBoard();
      refreshEffect();
    }
  }

  function aiEditOpen(cid) {
    const run = state.aiRun;
    const c = run?.draft?.candidates?.find((x) => x.id === cid);
    if (!c || c.state !== 'pending') return;
    state.aiEdit = {
      runId: run.id, candidateId: cid,
      title: c.title, verify: c.verify || '', reason: c.reason || '',
      error: null, saving: false,
    };
    render();
  }

  async function aiEditSave() {
    const e = state.aiEdit;
    if (!e || e.saving) return;
    if (!String(e.title || '').trim()) {
      e.error = '候选标题不能为空';
      render();
      return;
    }
    e.saving = true;
    e.error = null;
    render();
    let r;
    try {
      r = await apiJson('/api/marketing/growth/run/edit', {
        id: e.runId, candidateId: e.candidateId, data: { title: e.title, verify: e.verify, reason: e.reason },
      });
    } catch (err) {
      r = { ok: false, status: 0, json: { error: `网络错误：${err.message}` } };
    }
    if (state.aiEdit !== e) return;
    e.saving = false;
    if (!r.ok) {
      e.error = r.json?.error || `保存失败（${r.status}）`;
      render();
      return;
    }
    state.aiEdit = null;
    openAiRun(e.runId).then(() => {
      state.aiRunNotice = '候选已编辑（保存回草稿，尚未采纳）';
      render();
    });
    refreshGrowth();
  }

  function markDirty() {
    if (!state.dirty) state.dirty = true;
  }

  async function enter(project) {
    const changed = project !== state.project;
    if (changed) hardReset(project);
    ensureGrowth();
    if (!state.data) {
      await refresh();
      if (state.pendingRestore && state.phase === 'ready') {
        applyPendingRestore();
        render();
      }
      return;
    }
    if (state.pendingRestore && state.phase === 'ready') {
      applyPendingRestore();
      render();
      return;
    }
    if (!state.rendered) render();
  }

  function hardReset(project) {
    state.project = project ?? null;
    state.phase = 'loading';
    state.loadError = null;
    state.initError = null;
    state.busyInit = false;
    state.data = null;
    state.baseRevision = 1;
    state.tab = DEFAULT_TAB;
    state.versionSel = null;
    state.draft = null;
    state.priceDraft = null;
    state.dirty = false;
    state.priceDirty = false;
    state.saving = false;
    state.pricingSaving = false;
    state.reloading = false;
    state.settingCurrent = null;
    state.savedAt = null;
    state.priceSavedAt = null;
    state.saveError = null;
    state.priceSaveError = null;
    state.opError = null;
    state.conflict = false;
    state.fieldErrors = {};
    state.priceFieldErrors = {};
    state.draftFromReadme = false;
    state.rendered = false;
    // 渠道与行动看板按项目隔离
    state.board = null;
    state.boardPhase = 'idle';
    state.boardError = null;
    state.chanFilter = '';
    state.expFilter = '';
    state.narrowStatus = '';
    state.drawer = null;
    state.modal = null;
    state.toast = null;
    state.pendingDrawerId = null;
    // 效果与复盘按项目隔离
    state.effect = null;
    state.effectPhase = 'idle';
    state.effectError = null;
    state.effFrom = '';
    state.effTo = '';
    state.effChan = '';
    state.effExp = '';
    state.effMetric = null;
    // project-growth 按项目隔离（弹层与运行记录随项目切换重置）
    state.growth = null;
    state.growthPhase = 'idle';
    state.growthError = null;
    state.aiPanel = null;
    state.aiRun = null;
    state.aiRunBusy = false;
    state.aiRunError = null;
    state.aiRunNotice = null;
    state.aiEdit = null;
    state.gtoast = null;
    // pendingRestore / pendingSwitch 不清除：刷新恢复与切换守卫跨 enter 存续
  }

  function reset() {
    hardReset(state.project);
    state.pendingRestore = null;
    render();
  }


  function updateEvidence(index, input) { if (!state.draft || state.saving || !state.draft.evidence[index]) return false; Object.assign(state.draft.evidence[index], input); markDirty(); return true; }
  function addEvidence() { if (!state.draft || state.saving) return; state.draft.evidence.push({ id:'', type:'unverified', content:'', source:'', collectedAt:f_todayStr() }); markDirty(); render(); }
  function removeEvidence(index) { if (!state.draft || state.saving) return; state.draft.evidence.splice(index,1); state.fieldErrors={}; markDirty(); render(); }
  function updatePricePackage(index, input) { if (!state.priceDraft || state.pricingSaving || !state.priceDraft.packages[index]) return false; Object.assign(state.priceDraft.packages[index], input); state.priceDirty=true; return true; }
  function addPricePackage() { if (!state.priceDraft || state.pricingSaving) return; state.priceDraft.packages.push(f_blankPackage()); state.priceDirty=true; render(); }
  function removePricePackage(index) { if (!state.priceDraft || state.pricingSaving) return; state.priceDraft.packages.splice(index,1); state.priceFieldErrors={}; state.priceDirty=true; render(); }
  function updateAiPanel(input) { const p=state.aiPanel; if(!p||p.busy)return; const changedType=Object.hasOwn(input,'type'); Object.assign(p,input); if(changedType)p.created=null; p.inputs=null;p.inputsPhase='loading';if(changedType)render();return aiLoadInputs(); }
  function updateAiEdit(input) { if(state.aiEdit&&!state.aiEdit.busy)Object.assign(state.aiEdit,input); }
  function updateDrawerDraft(input) { if(!state.drawer||state.drawer.saving)return;Object.assign(state.drawer.draft,input);drawerMarkDirty(); }
  function discardDrawerDraft() { const d=state.drawer;if(!d||d.saving)return;const live=f_boardActivity(d.id);if(live)state.drawer=buildDrawerDraft(live);render(); }
  function advanceDrawer() { const live=state.drawer?f_boardActivity(state.drawer.id):null;const to=live?({draft:'pending',pending:'published',published:'observing',observing:'reviewed'})[live.status]:null;if(to)return drawerTransition(to); }
  function updateModal(input) { if(state.modal&&!state.modal.saving)Object.assign(state.modal,input); }
  function updateImportColumn(index, value) { if(!state.modal||state.modal.saving)return;state.modal.colFields={...(state.modal.colFields||{}),[index]:value}; }
  function updateImportChoice(rowNo, input) { if(!state.modal||state.modal.saving)return;state.modal.choices={...state.modal.choices,[rowNo]:{...(state.modal.choices[rowNo]||{action:''}),...input}}; }
  function openModal(kind) { if(kind==='experiment'&&!(state.board?.channels||[]).length){showToast('请先新建渠道（实验依附渠道运行）');return;} const creators={channel:blankChannelModal,experiment:blankExperimentModal,activity:blankActivityModal,observation:blankObservationModal,import:blankImportModal,review:blankReviewModal,metric:blankMetricModal}; if(creators[kind]){state.modal=creators[kind]();render();} }

  return { updateEvidence, addEvidence, removeEvidence, updatePricePackage, addPricePackage, removePricePackage, updateAiPanel, updateAiEdit, updateDrawerDraft, discardDrawerDraft, advanceDrawer, updateModal, updateImportColumn, updateImportChoice, openModal,
    updatePositioning,
    updatePriceDraft,
    snapshot,
    restoreView,
    applyPendingRestore,
    setTab,
    guardProjectSwitch,
    doInit,
    saveAndSwitch,
    url,
    apiJson,
    buildDraft,
    applyServerState,
    refresh,
    saveNow,
    reloadFromServer,
    savePricingNow,
    setCurrent,
    selectVersion,
    discardDraft,
    cancelSwitch,
    discardAndSwitch,
    ensureEffect,
    sanitizeEffectRefs,
    refreshEffect,
    blankObservationModal,
    blankImportModal,
    blankReviewModal,
    blankMetricModal,
    importNext,
    importBack,
    importSubmit,
    submitObservationModal,
    submitReviewModal,
    submitMetricModal,
    ensureBoard,
    sanitizeBoardRefs,
    refreshBoard,
    applyBoardResponse,
    buildDrawerDraft,
    openDrawer,
    closeDrawer,
    drawerMarkDirty,
    saveDrawerNow,
    drawerReload,
    drawerTransition,
    blankChannelModal,
    blankExperimentModal,
    blankActivityModal,
    openReqModal,
    submitChannelModal,
    submitExperimentModal,
    submitActivityModal,
    submitReqModal,
    handleModalFail,
    copyExperimentNow,
    ensureGrowth,
    refreshGrowth,
    openAiPanel,
    aiLoadInputs,
    aiCopyPrompt,
    aiContinuePrompt,
    openAiRun,
    aiSettle,
    aiEditOpen,
    aiEditSave,
    markDirty,
    enter,
    hardReset,
    reset
  };
}

// 迁移聚合导出（REQ-20261031-001）：action 桥以默认导入取本模块公共接口对象。
export default { blankPackage: f_blankPackage, blankPricing: f_blankPricing, clientValidate: f_clientValidate, clientValidatePricing: f_clientValidatePricing, drawerClientCheck: f_drawerClientCheck, advancePayload: f_advancePayload, fmtNum: f_fmtNum, isValidDateStr: f_isValidDateStr, todayStr: f_todayStr, isOverdue: f_isOverdue, importMappingOf: f_importMappingOf, defaultVersionSel: f_defaultVersionSel, currentVersion: f_currentVersion, hasUnsaved: f_hasUnsaved, effectData: f_effectData, effCard: f_effCard, metricNameOf: f_metricNameOf, channelLabelOf: f_channelLabelOf, expLabelOf: f_expLabelOf, boardData: f_boardData, boardChannel: f_boardChannel, boardExperiment: f_boardExperiment, boardActivity: f_boardActivity, filteredActivities: f_filteredActivities, growthData: f_growthData, MARKETING_RULES: f_MARKETING_RULES, createMarketingActions: f_createMarketingActions };
