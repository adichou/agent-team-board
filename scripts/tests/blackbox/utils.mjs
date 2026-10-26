// 通用浏览器装配与操作；业务方法放在对应目录的工具模块中。
import { fileURLToPath } from 'node:url';
import { chromium, expect } from '@playwright/test';
import { openBrowserEnvironment } from 'litenvi-node/environment.mjs';
import { bootAtbEnvironment, bootAtbProcessEnvironment, PROJECT_ROOT } from '../web-actions/utils.mjs';
import assert from 'node:assert/strict';

export { PROJECT_ROOT };
export const BOARD_ROOT = `${PROJECT_ROOT}/agent-team-board`;
const ORIGIN = 'http://127.0.0.1:8888';
const webDirectory = new URL('../../web/', import.meta.url);

export async function openBoard(t, provided = {}) {
  const options = {
    seed: () => {}, setup: () => {}, faults: [], uninitializedBoard: false,
    viewport: { width: 1440, height: 1000 }, query: '',
    permissions: ['clipboard-read', 'clipboard-write'], backend: 'vm', ...provided,
  };
  assert.ok(['vm', 'process'].includes(options.backend), '黑盒后端只能选择 vm 或 process');
  const boot = options.backend === 'process' ? bootAtbProcessEnvironment : bootAtbEnvironment;
  const fixture = await openBrowserEnvironment({
    browserType: chromium, origin: ORIGIN,
    url: `${ORIGIN}/?project=${encodeURIComponent(PROJECT_ROOT)}${options.query}`,
    // ATB_BROWSER_HEADLESS=0 时有头运行（肉眼验证界面交互；默认无头不变）
    launchOptions: { channel: process.env.ATB_BROWSER_CHANNEL, headless: process.env.ATB_BROWSER_HEADLESS !== '0',
      slowMo: Number(process.env.ATB_BROWSER_SLOWMO || 0) },
    contextOptions: { locale: 'zh-CN', viewport: options.viewport, permissions: options.permissions },
    resources: [{ source: webDirectory, target: fileURLToPath(webDirectory) }],
    initialData: options.seed,
    createEnvironment: initialData => boot({
      uninitializedBoard: options.uninitializedBoard,
      seed: initialData,
      // process 后端 IPC 预算（默认 10s）可按用例抬高——如 60 秒级浏览器超时闸门用例
      //（wait 故障挂起期间页面请求在途，IPC 等待必须盖过挂起时长）；未传时 undefined
      // 由后端默认值接管（VM 路径解构忽略未知键，不受影响）。
      timeoutMs: options.timeoutMs,
    }),
    async setup(environment) {
      await options.setup(environment);
      for (const fault of options.faults) await environment.http.injectFault(fault);
    },
  });
  t.after(fixture.dispose);
  await expect(fixture.page.locator('#reqView')).toBeVisible();
  return fixture;
}

export async function clipboard(fixture) {
  return fixture.page.evaluate('navigator.clipboard.readText()');
}
