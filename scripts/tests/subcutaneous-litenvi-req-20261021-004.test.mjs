// 通用适配器的真实浏览器验证；不依赖 ATB 页面、配置文件或业务 Action。
import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { chromium, expect } from '@playwright/test';
import { parse } from '@babel/parser';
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
 * 编号：SC-LITENVI-02；单号：REQ-20261021-004。
 * 场景：通用能力由库提供，项目不再保留重复实现；浏览器依赖由调用方注入。
 * 输入：项目装配模块及库依赖清单。
 * 预期：项目导入通用模块，库核心无 Playwright 强制依赖。
 */
test('SC-LITENVI-02 generic helpers belong to the optional library adapter', () => {
  const ast = parse(readFileSync(new URL('./blackbox/utils.mjs', import.meta.url), 'utf8'), { sourceType: 'module' });
  const imports = ast.program.body.filter(node => node.type === 'ImportDeclaration').map(node => node.source.value);
  assert.ok(!imports.includes('litenvi-node/files.mjs'));
  assert.ok(imports.includes('litenvi-node/environment.mjs'));
  assert.ok(!imports.includes('litenvi-node/playwright.mjs'));
  const pkg = JSON.parse(readFileSync(new URL('package.json', library), 'utf8'));
  assert.equal(pkg.dependencies.playwright, undefined);
  assert.equal(pkg.dependencies['@playwright/test'], undefined);
});
