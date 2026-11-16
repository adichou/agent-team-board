// 派发域 action：ZCode/Codex 后台自动派发（状态、运行、日志、设置、模型、预检）。
// 全部为 View 直调通道（fetchApi 语义：解析载荷 + 非 2xx 抛错），派发编排与渲染归 View。
// 两层形态：数据薄壳（fetch* / post 通道）透传原始响应；
// 业务 action（View–Action 契约）承接派发状态收敛（签名剪枝）、待处理记录收敛与
// 执行日志增量收敛；词表与等待原因文案规则（CX_* 家族）归本域，View 留薄壳 / 经桥取用。
import { i_fetchApi } from './http.mjs';

const f_post = (components, pathname, payload) =>
  i_fetchApi(pathname, { method: 'POST', body: payload ?? {} }, components.state.project);
const f_withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

// ---------- 状态与运行记录 ----------

// 派发总状态（开关态 / 当前执行）
const f_fetchDispatchStatus = (components) => i_fetchApi('/api/dispatch/status', {}, components.state.project);

// 运行列表（limit 固定 10，offset 翻页）
const f_fetchDispatchRuns = (components, offset = 0) =>
  i_fetchApi(`/api/dispatch/runs?limit=10&offset=${encodeURIComponent(offset)}`, {}, components.state.project);

// 单次执行详情
const f_fetchDispatchRun = (components, runId) =>
  i_fetchApi(`/api/dispatch/runs/${encodeURIComponent(runId)}`, {}, components.state.project);

// 执行日志增量读取（不整载全量；eof 标记到末尾）
const f_fetchDispatchRunLog = (components, runId, name, offset) =>
  i_fetchApi(`/api/dispatch/runs/${encodeURIComponent(runId)}/log?name=${encodeURIComponent(name)}&offset=${encodeURIComponent(offset)}&limit=65536`, {}, components.state.project);

// 待处理记录（顶栏徽标 + 面板待处理区共用）
const f_fetchDispatchPending = (components) => i_fetchApi('/api/dispatch/pending', {}, components.state.project);

// ---------- 设置与模型 ----------

const f_fetchDispatchSettings = (components) => i_fetchApi('/api/dispatch/settings', {}, components.state.project);
const f_saveDispatchSettings = (components, codex) => f_post(components, '/api/dispatch/settings', { codex });

// 模型目录（refresh=true 触发服务端重新探测；默认只读缓存目录）
const f_fetchCodexModels = (components, refresh = false) =>
  i_fetchApi(f_withQuery('/api/dispatch/codex/models', 'refresh', refresh ? '1' : null), {}, components.state.project);

const f_fetchCodexModelInherit = (components) => i_fetchApi('/api/dispatch/codex/model-inherit', {}, components.state.project);

// ---------- 预检与控制 ----------

// 运行前预检（环境 / CLI 可用性）
const f_fetchDispatchPreflight = (components) => i_fetchApi('/api/dispatch/preflight', {}, components.state.project);

// 模型真实验证（M07：与正式运行同一解析与参数构造；显式时带 modelSelection）
const f_probeDispatchModel = (components, modelSelection) =>
  f_post(components, '/api/dispatch/preflight/model', modelSelection.mode === 'explicit' ? { modelSelection } : {});

// 自动派发开关
const f_toggleCodexDispatch = (components, enabled) => f_post(components, '/api/dispatch/codex/toggle', { enabled });

// 停止当前执行（先请求中断，确认回收后释放占用）
const f_stopCodexRun = (components) => f_post(components, '/api/dispatch/codex/stop', {});

// 按原配置恢复单条执行（绑定 runId 精确续跑）
const f_resumeDispatchItem = (components, runId) => f_post(components, '/api/dispatch/codex/resume-item', { runId });

// 以新模型配置重试单条（原执行标记被替代）
const f_retryDispatchItem = (components, runId, modelSelection) =>
  f_post(components, '/api/dispatch/codex/retry-item', { runId, modelSelection });

// ---------- 业务 action（View–Action 契约） ----------

// components 契约：state.codex（settings / status / statusSig / models / inherit / runs /
// runsTotal / detail 容器）、state.codexPending + renderBatchDrawer() 渲染回调。

// 派发状态与运行列表收敛：并行拉取 → 惰性补拉设置 / 模型目录 / 继承解析（只加载一次，
// 刷新由按钮触发）→ 签名（状态 + 运行行键）变化才驱动渲染回调。失败抛错由调用方
// （轮询编排）容错；详情日志增量由 View 另行编排（appendRunLogData）。
async function f_refreshDispatchData(components) {
  const c = components.state.codex;
  const [status, runs] = await Promise.all([
    f_fetchDispatchStatus(components),
    f_fetchDispatchRuns(components),
  ]);
  if (!c.settings) c.settings = (await f_fetchDispatchSettings(components)).settings;
  // REQ-20260906-024：模型目录与继承解析只加载一次（不发模型请求；刷新由按钮触发）
  if (c.models === undefined) {
    try { c.models = await f_fetchCodexModels(components); } catch { c.models = null; }
  }
  if (!c.inherit) {
    try { c.inherit = await f_fetchCodexModelInherit(components); } catch { c.inherit = null; }
  }
  const sig = JSON.stringify([status, runs.items.map((x) => [x.runId, x.phase, x.result?.reason, (x.attempts || []).length, x.threadId])]);
  const changed = sig !== c.statusSig || !c.status;
  c.status = status;
  c.runs = runs.items;
  c.runsTotal = runs.total;
  if (changed) {
    c.statusSig = sig;
    components.renderBatchDrawer?.();
  }
  return { changed };
}

// 待处理记录收敛（顶栏徽标 + 面板待处理区 + 卡片标记共用）：载荷收敛进 state.codexPending
// （count / items / byItem / sig），签名（条数 + 行键）变化才报 changed；徽标 DOM 更新归 View。
async function f_refreshDispatchPending(components) {
  const r = await f_fetchDispatchPending(components);
  const sig = JSON.stringify(r.items.map((x) => [x.requestId, x.status, x.updatedAt]));
  const p = components.state.codexPending;
  const changed = r.count !== p.count || sig !== p.sig;
  components.state.codexPending = { count: r.count, items: r.items, byItem: new Set(r.items.map((x) => x.itemId)), sig };
  return { changed, count: r.count };
}

// 执行日志增量收敛：守卫（详情未开 / 已切换运行或通道 / 已到末尾且非手动）→ 按字节偏移
// 增量拉取 → logData / logOffset / logEof 收敛。返回 { skipped } 或 { eof }；
// #cxLogPre 文本 / 滚动 / 「加载更多」显隐归 View。失败抛错由 View 承接（手动重试才提示）。
async function f_appendRunLogData(components, runId, name, { manual = false } = {}) {
  const d = components.state.codex.detail;
  if (!d || d.runId !== runId || d.logName !== name) return { skipped: true };
  if (d.logEof && !manual) return { skipped: true };
  const r = await f_fetchDispatchRunLog(components, runId, name, d.logOffset);
  if (r.nextOffset > d.logOffset || r.data) {
    d.logData += r.data;
    d.logOffset = r.nextOffset;
    d.logEof = r.eof;
  } else {
    d.logEof = r.eof;
  }
  return { eof: d.logEof };
}

// ---------- 派发域词表与文案规则（无状态；View 留薄壳 / 经桥取用） ----------

// 执行阶段词表（运行列表 / 详情头部 / 条目设置「最近 Codex 执行」行共用）
const f_CX_PHASE_LABEL = {
  reserved: '准备中', starting: '启动中', running: '执行中', reported: '已上报',
  blocked: '受阻', failed: '失败', interrupted: '已中断',
  cleanup_pending: '收尾待核对', needs_attention: '待人工核对',
};
// 等待原因词表（当前执行区「等待中」提示；deps-blocked 另经 cxDepBlockedText 展开）
const f_CX_WAITING_LABEL = {
  empty: '队列已空：等待已计划条目（新置计划的条目可继续派发）',
  disabled: '自动派发未开启',
  no_cli: '未配置 codex CLI：请先完成运行环境检查',
  retry_backoff: '网络错误退避重试中',
  continuation: '按会话 ID 续跑中',
  'model-config': '模型配置待处理：解析继承值失败，已暂停派发。请刷新配置或显式选择模型后重新开启。',
};
// REQ-20260906-024 待处理分类 → 中文标签（待处理区 / 条目设置提示共用）
const f_CX_PENDING_LABEL = {
  'config-unresolved': '配置无法解析',
  'model-missing': '模型不存在',
  'model-denied': '账户无权使用该模型',
  'effort-unsupported': '推理强度不支持',
  'model-mismatch': '请求与运行时模型不一致',
  'provider-changed': '提供方身份变化',
};
// 模型 / 强度来源词表（继承解析展示 / 详情配置快照 / 条目设置行共用）
const f_CX_SOURCE_LABEL = {
  'item-explicit': '本项指定', 'project-explicit': '项目指定', inherit: '继承本机配置',
  'user-config': '用户配置', 'profile-table': 'Profile', 'profile-file': 'Profile 文件',
  'project-config': '项目配置', 'catalog-default': '模型目录默认档位',
};

// HTML 转义（文案规则内嵌转义口径：调用方直接嵌入模板，不再重复转义——与 app.js esc 同词表）
const f_esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));

// BUG-20260906-005 依赖阻塞文案：指出被阻塞条目与需完成的前置条目，区别于空队列。
// 动态值在拼入前逐一经 esc()（who/deps 为已转义片段），数字（count/items.length）无注入面。
function f_cxDepBlockedText(w) {
  const items = Array.isArray(w.items) ? w.items : [];
  const parts = items.map((x) => {
    const who = x.title ? `${f_esc(x.id)} ${f_esc(x.title)}` : f_esc(String(x.id || ''));
    const deps = (x.unsatisfied || []).map((u) => f_esc(String(u))).join('、') || '未知';
    return `${who} ← 前置未完成：${deps}`;
  });
  const count = Number(w.count) || items.length;
  const more = count > items.length ? `（仅列前 ${items.length} 项，共 ${count} 项）` : '';
  return `依赖阻塞：${count} 项已计划条目因前置条目未完成暂不派发${more} —— ${parts.join('；')}。这与队列已空不同：前置条目完成人工验收后将自动继续派发。`;
}

// 当前执行「等待中」文案：按等待类型归为人话结论（返回 HTML 安全片段——reason/holder
// 可能包含错误正文/路径，统一在此 esc 后返回，调用方不再重复转义）。
function f_cxWaitingText(w) {
  if (!w) return '';
  if (w.kind === 'paused') return `执行器已暂停：${f_esc(w.reason || '环境错误')}`;
  if (w.kind === 'project-busy') return `项目被占用：${f_esc(w.holder || '未知执行')}（核对后自动继续）`;
  if (w.kind === 'global-busy') return `全局执行中（首期全服务并发 1）：等待 ${f_esc(w.holder || '其他项目')}`;
  if (w.kind === 'deps-blocked') return f_cxDepBlockedText(w); // BUG-20260906-005：与队列已空明确区分
  return f_esc(f_CX_WAITING_LABEL[w.kind] || w.kind);
}

// 迁移聚合导出（REQ-20261031-001）：action 桥以默认导入取本模块公共接口对象。
export default { fetchDispatchStatus: f_fetchDispatchStatus, fetchDispatchRuns: f_fetchDispatchRuns, fetchDispatchRun: f_fetchDispatchRun, fetchDispatchRunLog: f_fetchDispatchRunLog, fetchDispatchPending: f_fetchDispatchPending, fetchDispatchSettings: f_fetchDispatchSettings, saveDispatchSettings: f_saveDispatchSettings, fetchCodexModels: f_fetchCodexModels, fetchCodexModelInherit: f_fetchCodexModelInherit, fetchDispatchPreflight: f_fetchDispatchPreflight, probeDispatchModel: f_probeDispatchModel, toggleCodexDispatch: f_toggleCodexDispatch, stopCodexRun: f_stopCodexRun, resumeDispatchItem: f_resumeDispatchItem, retryDispatchItem: f_retryDispatchItem, refreshDispatchData: f_refreshDispatchData, refreshDispatchPending: f_refreshDispatchPending, appendRunLogData: f_appendRunLogData, CX_PHASE_LABEL: f_CX_PHASE_LABEL, CX_WAITING_LABEL: f_CX_WAITING_LABEL, CX_PENDING_LABEL: f_CX_PENDING_LABEL, CX_SOURCE_LABEL: f_CX_SOURCE_LABEL, cxDepBlockedText: f_cxDepBlockedText, cxWaitingText: f_cxWaitingText };
