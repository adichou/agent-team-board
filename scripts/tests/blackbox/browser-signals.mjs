import liteBrowser from 'litenvi-node/lite-browser.mjs';

// 外部夹具方法：在当前页面显式加载同一门面实例；null 撤销，其余配置由公共 mock 接口校验。
export async function setSignalMock(options) {
  const operation = options === null ? 'timer.unmock()' : `timer.mock(${JSON.stringify(options)})`;
  await liteBrowser.page().evaluate(`import('litenvi-node/lite-browser-timer.mjs').then(({default: timer}) => { ${operation}; })`);
}

// 外部夹具方法：只触发当前页面门面的 gate，不修改浏览器全局和其他页面。
export async function triggerSignalTimeout() {
  await liteBrowser.page().evaluate("import('litenvi-node/lite-browser-timer.mjs').then(({default: timer}) => { timer.triggerSignalTimeout(); })");
}
