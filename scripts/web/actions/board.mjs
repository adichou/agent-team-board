// View–Action 架构：action 是 View 与 API 的连接层，运行在前端。
// View 调用 action 时传入界面组件的引用（状态容器、界面元素与渲染回调）；action 感知并
// 修改组件状态、经自身通道调用 API——不组装 DOM 结构（布局与 DOM 映射归 View）。
// 组件引用全部由调用方传入；API 通道由 action 层自带（actions/http.mjs），无须外部提供。

import { fetchApi } from './http.mjs';

// 连接状态标记：只修改元素状态属性（文本/悬停提示/类名），不动 DOM 结构。
function markConnection(el, online) {
  if (!el) return;
  el.textContent = online ? '●' : '○';
  el.title = online ? '实时连接：每 2 秒自动刷新' : '服务离线：数据停止刷新';
  el.classList.toggle('off', !online);
}

// 拉取看板并同步到组件状态：签名比较（generatedAt 除外）决定是否驱动渲染回调。
// components 契约（界面组件引用）：
//   state          状态容器（project / reqSort / board / boardJson / drawer）
//   pollState      连接状态元素引用（可为 null：不关心连接标记的调用方）
//   renderBoard()  View 渲染回调（数据变化时由 action 驱动）
//   onNewItem?(board)   新条目基线登记回调（可选）
//   refreshDrawer?()    详情抽屉刷新回调（可选，仅抽屉打开时驱动）
// 返回 { changed, board } | { stale: true }（项目已切换）| { offline: true }（请求失败）。
export async function fetchBoard(components) {
  const { state } = components;
  const project = state.project;
  try {
    const board = await fetchApi(`/api/board?sort=${encodeURIComponent(state.reqSort)}`, {}, project);
    if (state.project !== project) return { stale: true };
    markConnection(components.pollState, true);
    const signature = JSON.stringify(board, (key, value) => (key === 'generatedAt' ? undefined : value));
    const changed = signature !== state.boardJson;
    if (changed) {
      state.board = board;
      state.boardJson = signature;
      if (components.onNewItem) components.onNewItem(board);
      components.renderBoard();
      if (state.drawer?.id && components.refreshDrawer) components.refreshDrawer();
    }
    return { changed, board };
  } catch {
    if (state.project !== project) return { stale: true };
    markConnection(components.pollState, false);
    return { offline: true };
  }
}
