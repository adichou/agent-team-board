// 营销域 action：营销档案 / 定价候选 / 效果数据 / 渠道行动看板 / 增长 AI 的纯业务规则——
// 空白形态工厂、客户端校验、状态推进载荷、看板与效果数据查询、过期与命名规则。
// 不组装 DOM、不绑定事件；界面副作用归 View（marketing.js）。components 契约 = { state }
//（marketing.js 模块自身状态容器），查询族读 state、校验族收纯入参。

// ---------- 空白形态工厂 ----------

export function blankPackage() {
  return { name: '', benefits: '', price: '' };
}

export function blankPricing() {
  return {
    model: 'free', currency: '', cycle: '', packages: [blankPackage()],
    costBasis: '', competitorBasis: '', validationMethod: '',
  };
}

// ---------- 客户端校验（只拦「确定非法且常见」的；其余交服务端权威校验回显） ----------

// 定位档案：负数预算 / 负数周投入（未知请留空）。
export function clientValidate(positioning) {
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
export function clientValidatePricing(priceDraft) {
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
export function drawerClientCheck(draft, to) {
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
export function advancePayload(draft, to) {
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
export function fmtNum(n) {
  if (n == null) return '';
  const num = Number(n);
  return Number.isFinite(num) ? num.toLocaleString() : String(n);
}

// 客户端日历校验（与服务端一致：2026-02-30 / 09-32 拒绝）。
export function isValidDateStr(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s || ''))) return false;
  const [y, m, d] = String(s).split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 活动逾期：仅 draft / pending 两态且计划时间已过才算逾期。
export function isOverdue(a) {
  if (a.status !== 'draft' && a.status !== 'pending') return false;
  if (!a.plannedAt) return false;
  const t = new Date(a.plannedAt);
  return !Number.isNaN(t.getTime()) && t.getTime() < Date.now();
}

// CSV 导入列映射：弹窗列勾选 { 列序: 字段名 } → { 字段名: 列序 }。
export function importMappingOf(m) {
  const mapping = {};
  for (const [i, f] of Object.entries(m.colFields || {})) if (f) mapping[f] = Number(i);
  return mapping;
}

// ---------- 数据查询（读 components.state） ----------

// 版本选择默认值：当前版本优先，否则最后一个候选。
export function defaultVersionSel(components) {
  const data = components.state.data;
  if (!data) return null;
  if (data.current) return data.current;
  const vs = data.versions || [];
  return vs.length ? vs[vs.length - 1].version : null;
}

export function currentVersion(components) {
  const cur = components.state.data?.current;
  if (!cur) return null;
  return (components.state.data?.versions || []).find((v) => v.version === cur) || null;
}

// 未保存判定：定位 / 定价草稿、抽屉编辑、弹窗填写任一存在即有未保存（切换项目守卫用）。
export function hasUnsaved(components) {
  const state = components.state;
  return state.phase === 'ready' && !!(
    state.dirty
    || state.priceDirty
    || state.drawer?.dirty // 抽屉编辑（内容 / 素材 / 登记信息）
    || state.modal // 新建 / 编辑弹窗中的填写内容
  );
}

// ---------- 效果数据（effect）查询 ----------

export function effectData(components) {
  const effect = components.state.effect;
  return effect && effect.initialized === true ? effect : null;
}
export function effCard(components, metricKey) {
  return (effectData(components)?.cards || []).find((c) => c.metricKey === metricKey) || null;
}
export function metricNameOf(components, key) {
  return (effectData(components)?.definitions || []).find((d) => d.key === key)?.name || key;
}
export function channelLabelOf(components, id) {
  return id ? ((effectData(components)?.channels || []).find((c) => c.id === id)?.platform || id) : '未指定归属';
}
export function expLabelOf(components, id) {
  return (effectData(components)?.experiments || []).find((x) => x.id === id)?.hypothesis || id;
}

// ---------- 渠道与行动看板（board）查询 ----------

export function boardData(components) {
  const board = components.state.board;
  return board && board.initialized === true ? board : null;
}
export function boardChannel(components, id) {
  return (boardData(components)?.channels || []).find((c) => c.id === id) || null;
}
export function boardExperiment(components, id) {
  return (boardData(components)?.experiments || []).find((e) => e.id === id) || null;
}
export function boardActivity(components, id) {
  return (boardData(components)?.activities || []).find((a) => a.id === id) || null;
}

// 看板活动列表：剔除损坏行，按渠道 / 实验筛选（空值 = 不过滤），保序。
export function filteredActivities(components) {
  const b = boardData(components);
  const { chanFilter, expFilter } = components.state;
  return (b.activities || []).filter((a) => a.corrupt !== true)
    .filter((a) => !chanFilter || a.channelId === chanFilter)
    .filter((a) => !expFilter || a.experimentId === expFilter);
}

// ---------- 增长 AI（growth）查询 ----------

export function growthData(components) {
  const growth = components.state.growth;
  return growth && growth.initialized === true ? growth : null;
}

// 数据通道说明：营销保存流需要 { ok, status, json } 原始形态（409 冲突 / 400 字段错误分流，
// 见 marketing.js apiJson），不适用 fetchApi 抛错语义，故本域不收数据通道，仅收纯规则与查询。
