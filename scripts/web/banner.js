/* 文件横幅兼容入口：层栈规则的唯一实现位于 actions/files.mjs。
 * classic script 先挂入口，实际调用在 action 桥就绪后发生。 */
(function (global) {
  'use strict';
  global.ATBBanner = {
    get DEFAULT_PATH() { return global.ATBActions.files.DEFAULT_PATH; },
    openLayer: (...args) => global.ATBActions.files.openLayer(...args),
    truncateTo: (...args) => global.ATBActions.files.truncateTo(...args),
    crumbOf: (...args) => global.ATBActions.files.crumbOf(...args),
  };
})(typeof window !== 'undefined' ? window : globalThis);
