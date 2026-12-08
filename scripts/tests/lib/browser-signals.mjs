import liteBrowser from 'litenvi-node/lite-browser.mjs';

// 内部：在当前页面控制同一门面实例；null 撤销，其余配置统一启用信号和周期 Mock。
// REQ-20261102-001：信号触发插桩（i_fireSingalTimeout）随确认超时改 page.clock 口径退役；
// 本文件仅保留周期 gate 控制（board.mjs 轮询注册进门面，批量用例 t_tickIntervals 推进）。
// REQ-20261208-005：页面内定时门面的驱动收口到 lite-browser 的 t_timer 子对象——不再用
// 字符串 evaluate 在页面里动态导入，测试侧只经本 helper（或 liteBrowser.t_timer）操作。
export async function i_setTimerMock(options = {}) {
  if (options === null) return liteBrowser.t_timer.t_unmock();
  return liteBrowser.t_timer.t_mock(options === true ? {} : options);
}

// 内部：卸载页面周期 gate（未装配时是页面端静默 no-op）——装配↔清理配对的清理侧。
export async function i_resetTimerMock() {
  return liteBrowser.t_timer.t_unmock();
}

// 内部：推进当前页面的一轮周期回调，并等待回调中的异步刷新完成。
export async function i_tickIntervals() {
  return liteBrowser.t_timer.t_tickIntervals();
}
