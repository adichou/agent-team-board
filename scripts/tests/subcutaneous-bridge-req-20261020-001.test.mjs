// 从公开装配入口验证请求拒绝，内部路由函数不为测试导出。
import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { buildMockEnvironment } from 'litenvi-node/environment.mjs';
import { openBrowserEnvironment } from 'litenvi-node/environment.mjs';

if (!vm.SourceTextModule) {
  const child = spawnSync(process.execPath, ['--experimental-vm-modules', fileURLToPath(import.meta.url)], { stdio: 'inherit', timeout: 30_000 });
  assert.ifError(child.error);
  process.exit(Number(child.status !== 0));
}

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
