import liteBrowser from 'litenvi-node/lite-browser.mjs';

// 内部：在当前页面控制同一门面实例；null 撤销，其余配置统一启用信号和周期 Mock。
export async function i_setTimerMock(options = {}) {
  const operation = options === null ? 'timer.t_unmock()' : options === true ? 'timer.t_mock()' : `timer.t_mock(${JSON.stringify(options)})`;
  await liteBrowser.page().evaluate(`import('litenvi-node/lite-browser-timer.mjs').then(({default: timer}) => { ${operation}; })`);
}

// 内部：只触发当前页面门面已挂起的超时信号。
export async function i_fireSingalTimeout() {
  await liteBrowser.page().evaluate("import('litenvi-node/lite-browser-timer.mjs').then(({default: timer}) => { timer.t_fireSingalTimeout(); })");
}

// 内部：推进当前页面的一轮周期回调，并等待回调中的异步刷新完成。
export async function i_tickIntervals() {
  await liteBrowser.page().evaluate("import('litenvi-node/lite-browser-timer.mjs').then(({default: timer}) => timer.t_tickIntervals())");
}
