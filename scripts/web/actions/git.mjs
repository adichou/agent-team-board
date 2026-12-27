// Git 工作流域 action：dev 分支工作流与条目提交状态索引。
// 两层形态：数据薄壳（fetchBranchState / initDevBoard / fetchCommitStatus）透传原始响应；
// 业务 action（View–Action 契约，行为覆盖见 web-actions/settings-flow.mjs）承接分支状态
// 收敛与切 dev 收敛。设置页 DOM 与确认框归 View。
import { i_fetchApi, i_fetchApiResponse } from './http.mjs';

const f_call = (components, pathname, opts = {}) =>
  i_fetchApiResponse(pathname, opts, components.state.project);
const f_post = (components, pathname, payload) => f_call(components, pathname, { method: 'POST', body: payload ?? {} });

const f_fetchBranchState = (components) => f_call(components, '/api/git/branch-state');
const f_initDevBoard = (components) => f_post(components, '/api/git/init-dev');
const f_fetchCommitStatus = (components) => f_call(components, '/api/commit/item-status');

// ---------- 业务 action（View–Action 契约，行为覆盖见 web-actions/settings-flow.mjs） ----------

// components 契约：state（git：{ loading, data, error }）。

// 分支状态加载（设置页进入 / 切 dev 后刷新）：失败保留上次数据并记录 error（可重试）。
async function f_refreshBranchState(components) {
  const { state } = components;
  state.git.loading = true;
  state.git.error = null;
  try {
    const d = await i_fetchApi('/api/git/branch-state', {}, state.project);
    state.git.loading = false;
    state.git.data = d;
    return d;
  } catch (e) {
    state.git.loading = false;
    state.git.error = e.message;
    throw e;
  }
}

// 切换至 dev 分支：dev 不存在按需创建再切换；仅本地操作不 push（失败保留现场可重试，抛错）。
async function f_switchDevBranch(components) {
  const { state } = components;
  return i_fetchApi('/api/git/init-dev', { method: 'POST', body: {} }, state.project);
}

// 已完成条目提交状态收敛（BUG-20260910-014 换源保留部分）：失败保留上次数据（error 记录，
// 不伪装成未提交）；签名（error + map）变化才驱动渲染回调——列表徽标随提交状态刷新
// （列表签名内部剪枝），详情打开时同步详情提交状态字段。
// components 契约：state.commitStatus（map / sig / loading / error）/ state.drawer +
// renderBoard() 渲染回调 + renderDrawer?() 详情同步回调。
// BUG-20261220-019：opts.background 标记主轮询链的后台取数（请求带 poll=1 查询参数）——
// 服务端据此对失效重建限频（连续失效不逐拍全量重扫）；用户主动刷新（切档立即拉取 /
// 重试 / 详情展开）不带标记，失效即时重建。
async function f_refreshCommitStatusData(components, opts = {}) {
  const cs = components.state.commitStatus;
  cs.loading = true;
  try {
    const r = await i_fetchApi(opts.background ? '/api/commit/item-status?poll=1' : '/api/commit/item-status', {}, components.state.project);
    cs.loading = false;
    cs.error = null;
    cs.map = r.statuses || {};
  } catch (e) {
    cs.loading = false;
    cs.error = e.message; // 保留上一次数据：已有成功记录不因后续失败消失
  }
  const sig = JSON.stringify([cs.error, cs.map]);
  if (sig === cs.sig) return { changed: false };
  cs.sig = sig;
  components.renderBoard?.();
  if (components.state.drawer?.id && components.state.drawer.item) await components.renderDrawer?.();
  return { changed: true };
}

// 内部：聚合本域 action，供同包桥接层通过具名导入使用。
export const i_gitActions = { fetchBranchState: f_fetchBranchState, initDevBoard: f_initDevBoard, fetchCommitStatus: f_fetchCommitStatus, refreshBranchState: f_refreshBranchState, switchDevBranch: f_switchDevBranch, refreshCommitStatusData: f_refreshCommitStatusData };
