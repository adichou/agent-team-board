// 挂起确认域 action：聚合清单 / 详情 / 差异 / 任务状态读取，与已答确认、保留挂起、
// 重新核验（异步任务）与指纹确认继续。
// 两层形态：
// - 数据薄壳（fetchConfirms / fetchConfirm / fetchConfirmDiff / answerConfirm / keepConfirm /
//   fetchConfirmTask / triggerConfirmVerify / confirmContinue）：透传原始响应，调用方判定契约。
// - 业务 action（View–Action 契约，行为覆盖见 web-actions/confirms-flow.mjs）：清单收敛
//   （busyId 防打断 / 失败保留旧值）、详情写入、核验触发与任务态读取、保留挂起、草稿作答、
//   挂起原因归类。面板交互编排（seq 迟到丢弃 / busy / 确认归属显式选择）归 View。
import { fetchApi, fetchApiResponse } from './http.mjs';

const call = (components, pathname, opts = {}) =>
  fetchApiResponse(pathname, opts, components.state.project);
const post = (components, pathname, payload) => call(components, pathname, { method: 'POST', body: payload ?? {} });
const withQuery = (pathname, key, value) => (value == null ? pathname : `${pathname}?${key}=${encodeURIComponent(value)}`);

export const fetchConfirms = (components, all) => call(components, withQuery('/api/confirms', 'all', all ? '1' : null));
export const fetchConfirm = (components, id) => call(components, `/api/confirms/${encodeURIComponent(id)}`);
export const fetchConfirmDiff = (components, id) => call(components, `/api/confirms/${encodeURIComponent(id)}/diff`);
export const answerConfirm = (components, id, answers) => post(components, `/api/confirms/${encodeURIComponent(id)}/answer`, { answers });
export const keepConfirm = (components, id, payload) => post(components, `/api/confirms/${encodeURIComponent(id)}/keep`, payload ?? {});
export const fetchConfirmTask = (components, id) => call(components, `/api/confirms/${encodeURIComponent(id)}/task`);
export const triggerConfirmVerify = (components, id, payload) => post(components, `/api/confirms/${encodeURIComponent(id)}/verify`, payload ?? {});
export const confirmContinue = (components, id, payload) => post(components, `/api/confirms/${encodeURIComponent(id)}/continue`, payload ?? {});

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/confirms-flow.mjs） ----------

// components 契约：state（confirms 域：{ data, error, busyId, detail: Map }）+ renderConfirmArea()
// 渲染回调。清单任务页置顶卡片与队列横幅共用，是任务模块阻塞呈现的数据源。

// 清单收敛：busyId（面板 / 卡片操作进行中）时跳过防打断表单（force = 操作完成后的强制
// 刷新，绕过守卫）；失败保留上次数据并记录 error（下轮 / 重试自动恢复）；渲染回调始终
// 驱动（错误条 / 卡片重绘归 View）。
export async function refreshConfirmList(components, { force = false } = {}) {
  const { state } = components;
  if (!force && state.confirms.busyId) return { skipped: true };
  try {
    const r = await fetchApi('/api/confirms', {}, state.project);
    state.confirms.data = r;
    state.confirms.error = null;
  } catch (e) {
    state.confirms.error = String(e.message || e);
  }
  components.renderConfirmArea?.();
  return { ok: !state.confirms.error };
}

// 详情纯读：GET 返回载荷（detail 映射写入归 View——迟到丢弃由面板 seq 守卫在 View 判定后
// 才落账；非 2xx 抛错，View 就近显示读取失败并给重试）。
export function loadConfirmDetailData(components, id) {
  return fetchApi(`/api/confirms/${encodeURIComponent(id)}`, {}, components.state.project);
}

// 面板动作请求统一 60 秒客户端超时（BUG-20260923-001：请求悬挂时忙标志与按钮不会永久
// 停在「进行中」；服务端稍后实际完成的结论由轮询回填）。环境无 AbortSignal.timeout
//（旧浏览器 / 测试沙箱）时优雅降级为无超时，不阻断动作。超时错误的人话归一归 View。
const CONFIRM_REQ_TIMEOUT_MS = 60_000;
const reqOpts = (opts = {}) => (
  typeof AbortSignal === 'undefined' || !AbortSignal.timeout
    ? opts
    : { ...opts, signal: AbortSignal.timeout(CONFIRM_REQ_TIMEOUT_MS) }
);

// 重新核验触发：POST 立即返回任务句柄（服务端异步跑核验与测试，不冻结面板）；
// accepted false 表示未启动（error 说明原因）。观察循环归 View（watchConfirmTask）。
export async function triggerVerify(components, id) {
  const { state } = components;
  return fetchApi(`/api/confirms/${encodeURIComponent(id)}/verify`, reqOpts({ method: 'POST', body: {} }), state.project);
}

// 核验 / 确认任务运行态读取（观察循环轮询通道）：返回 { task }（task 为 null 表示句柄未落账）。
export async function fetchTaskState(components, id) {
  const r = await fetchApi(`/api/confirms/${encodeURIComponent(id)}/task`, {}, components.state.project);
  return r.task || null;
}

// 保持挂起：现场与队列暂停保留（note 可选）。
export async function keepPending(components, id, note = '') {
  const { state } = components;
  return fetchApi(`/api/confirms/${encodeURIComponent(id)}/keep`, reqOpts({ method: 'POST', body: { note } }), state.project);
}

// 分析草稿作答：保存不解除阻塞；返回 { ready, missing? }（齐备提示归 View）。
export async function answerPending(components, id, answers) {
  const { state } = components;
  return fetchApi(`/api/confirms/${encodeURIComponent(id)}/answer`, reqOpts({ method: 'POST', body: { answers } }), state.project);
}

// 确认并继续：开发侧（fingerprint + note + include）为异步任务句柄，分析侧（version）同步确认。
export async function continuePending(components, id, body) {
  const { state } = components;
  return fetchApi(`/api/confirms/${encodeURIComponent(id)}/continue`, reqOpts({ method: 'POST', body }), state.project);
}

// 差异读取：返回 { diff }（空差异 = 工作区与 Git 基线一致；语义渲染归 View）。
export async function loadDiff(components, id, path) {
  const { state } = components;
  const r = await fetchApi(`/api/confirms/${encodeURIComponent(id)}/diff?path=${encodeURIComponent(path)}`, {}, state.project);
  return { diff: r.diff || '' };
}

// 挂起原因归类：把（历史上可能被截断过的）git 机器输出翻译成「人话结论 + 处理指引」。
// 只做建议，不自动重试、不代替人工确认；未知错误如实归「原因未知，附原始输出」，不编造原因。
export function classifySuspendReason(text) {
  const raw = String(text || '');
  if (/index\.lock/i.test(raw)) {
    return {
      kind: 'index-lock',
      cause: 'git 索引被并发进程占用（瞬时冲突，可重试）',
      hint: '「重新核验」或「确认并继续」即可重试补交',
    };
  }
  return {
    kind: 'unknown',
    cause: '原因未知（未匹配已知失败归类）',
    hint: '展开完整原始输出结合现场判断，再选择重新核验 / 确认并继续 / 保持挂起',
  };
}

// BUG-20260915-003 待提交范围文案（卡片/面板共用）：计数与文件表/最近核验同源；
// 无法扫描显示「待核对」，不显示误导性 0。纯文案规则，View 留同名薄壳委托。
export function confirmScopeText(c) {
  if (c.scopeUnknown || c.pendingCount == null) {
    return '待提交：待核对（无法扫描工作区，不显示误导性 0）';
  }
  const base = `待提交：${c.pendingCount} 个路径`;
  if (c.attributedCount == null || c.uncertainCount == null) return base;
  return `${base}（本单可归属 ${c.attributedCount} · 归属待确认 ${c.uncertainCount}）`;
}
