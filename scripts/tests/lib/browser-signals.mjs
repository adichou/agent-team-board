import liteBrowser from 'litenvi-node/lite-browser.mjs';

// 内部：在当前页面控制同一门面实例；null 撤销，其余配置统一启用信号和周期 Mock。
// REQ-20261102-001：信号触发插桩（i_fireSingalTimeout）随确认超时改 page.clock 口径退役；
// 本文件仅保留周期 gate 控制（board.mjs 轮询注册进门面，批量用例 t_tickIntervals 推进）。
export async function i_setTimerMock(options = {}) {
  const operation = options === null ? 'timer.t_unmock()' : options === true ? 'timer.t_mock()' : `timer.t_mock(${JSON.stringify(options)})`;
  await liteBrowser.page().evaluate(`import('litenvi-node/lite-browser-timer.mjs').then(({default: timer}) => { ${operation}; })`);
}

// 内部：推进当前页面的一轮周期回调，并等待回调中的异步刷新完成。
export async function i_tickIntervals() {
  await liteBrowser.page().evaluate("import('litenvi-node/lite-browser-timer.mjs').then(({default: timer}) => timer.t_tickIntervals())");
}
