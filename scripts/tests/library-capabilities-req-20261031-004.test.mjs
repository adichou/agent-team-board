import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { buildMockEnvironment, openBrowserEnvironment } from 'litenvi-node/environment.mjs';

if (!vm.SourceTextModule) {
  const child = spawnSync(process.execPath, ['--experimental-vm-modules', fileURLToPath(import.meta.url)], { stdio: 'inherit', timeout: 30_000 });
  assert.ifError(child.error);
  process.exit(Number(child.status !== 0));
}
const library = new URL('./', import.meta.resolve('litenvi-node/environment.mjs'));

/**
 * 编号：SC-LITENVI-01；单号：REQ-20261021-004。
 * 场景：通用适配器驱动与 ATB 无关的完整示例页面和真实服务端。
 * 输入：注入 Chromium、自定义源、示例页面目录和内存环境工厂。
 * 预期：页面点击触发真实 POST、生产路由响应后更新 DOM；请求与文件可观测，清理幂等且没有原生网络。
 */
test('SC-LITENVI-01 real browser and memory server without ATB', { timeout: 30_000 }, async t => {
  const origin = 'http://demo.test';
  const fixture = await openBrowserEnvironment({
    browserType: chromium, origin, url: `${origin}/`, launchOptions: { channel: process.env.ATB_BROWSER_CHANNEL },
    resources: [{ source: new URL('tests/fixtures/browser-site/', library), target: '/site' }],
    createEnvironment: initialData => buildMockEnvironment({
      projectRoot: '/demo', srcRoot: fileURLToPath(new URL('tests/fixtures/browser-server.mjs', library)),
      initialData,
    }),
  });
  t.after(fixture.dispose);
  await fixture.page.locator('#save').click();
  await expect(fixture.page.locator('#result')).toHaveText('1:saved');
  const saves = fixture.requests('POST', '/echo');
  assert.equal(saves.length, 1);
  assert.equal(saves[0].body, 'saved');
  assert.equal(saves[0].serverResponse.status, 200);
  assert.match(fixture.environment.fs.readTextFile('/site/index.html'), /Memory browser example/);
  await fixture.dispose();
  await fixture.dispose();
  assert.equal(fixture.environment.http.pendingCount(), 0);
});

/**
 * 编号：SC-BRIDGE-01；原单：REQ-20261020-001；公开入口调整：REQ-20261021-005。
 * 场景：真实浏览器打开未声明的源。
 * 输入：已启动内存后端，自定义允许源与不匹配的初始页面 URL。
 * 预期：请求在分派前中止，公开装配拒绝并保留异常，资源自动释放，无后端请求和残留监听。
 */
test('SC-BRIDGE-01 未声明的浏览器请求必须中止并留痕', { timeout: 30_000 }, async () => {
  let environment;
  const library = new URL('./', import.meta.resolve('litenvi-node/environment.mjs'));
  await assert.rejects(openBrowserEnvironment({
    browserType: chromium, origin: 'http://127.0.0.1:8888', url: 'https://unconfigured.invalid/',
    launchOptions: { channel: process.env.ATB_BROWSER_CHANNEL },
    async createEnvironment() {
      environment = await buildMockEnvironment({ projectRoot: '/demo', srcRoot: fileURLToPath(new URL('tests/fixtures/browser-server.mjs', library)) });
      return environment;
    },
  }), error => {
    assert.match(error.cause.message, /page.goto/);
    assert.match(error.errors[1].errors[0].message, /Undeclared browser request/);
    return true;
  });
  assert.equal(environment.http.requests.length, 0, '拒绝发生在服务端分派之前');
  assert.equal(environment.http.pendingCount(), 0);
  assert.equal(environment.http.isListening(), false);
});
