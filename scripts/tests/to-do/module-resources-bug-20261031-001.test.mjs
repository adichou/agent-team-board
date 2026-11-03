import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createInstrumenter } from 'istanbul-lib-instrument';
import liteBrowser from 'litenvi-node/lite-browser.mjs';

const sourceFile = fileURLToPath(new URL('../lib/browser-module-resources.mjs', import.meta.url));
const sha = text => createHash('sha256').update(text).digest('hex');
const source = readFileSync(sourceFile, 'utf8');
const expectedSha = sha(source);
const instrumented = createInstrumenter({ esModules: true }).instrumentSync(source, sourceFile);
const { installModuleResources, sourceSha } = await import(`data:text/javascript;base64,${Buffer.from(`${instrumented}\nexport const sourceSha = ${JSON.stringify(expectedSha)};`).toString('base64')}`);
const origin = 'http://127.0.0.1:18888';

after(() => liteBrowser.close());

async function openProbe(t) {
  await liteBrowser.open();
  const page = liteBrowser.page();
  const matcher = `${origin}/**`;
  const original = route => route.fulfill({
    contentType: 'text/javascript', body: "globalThis.resourceEvents.push('original');",
  });
  await page.route(matcher, original);
  const document = route => route.fulfill({
    contentType: 'text/html',
    body: '<script>globalThis.resourceEvents=[];</script><script type="module" src="/probe.mjs?version=1"></script><script type="module" src="/untouched.mjs"></script>',
  });
  await page.route(`${origin}/probe.html`, document);
  t.after(async () => {
    await page.goto('about:blank');
    await page.unroute(`${origin}/probe.html`, document);
    await page.unroute(matcher, original);
  });
  return page;
}

/**
 * 场景：页面请求装配期的内存脚本，正常收口后重新请求原始资源。
 * 输入：【文件】真实辅助模块只读；【界面】页面加载 probe.mjs?version=1 与 untouched.mjs。
 * 预期：只覆盖目标脚本，查询参数不影响匹配；未声明脚本仍走原路由；收口后覆盖不泄漏。
 * 单号：BUG-20261031-001
 */
test('内存脚本覆盖支持查询参数，正常收口移除全部资源路由', async t => {
  const page = await openProbe(t);
  await t.test('装配并执行内存脚本', async scope => {
    await installModuleResources(scope, page, {
      '/probe.mjs': "globalThis.resourceEvents.push('instrumented');",
      '/second.mjs': "globalThis.resourceEvents.push('second');",
    });
    await page.goto(`${origin}/probe.html`);
    await page.waitForFunction(() => globalThis.resourceEvents.length === 2);
    assert.deepEqual(await page.evaluate(() => [...globalThis.resourceEvents].sort()), ['instrumented', 'original'], '仅目标模块应使用内存副本');
    await page.evaluate(() => import('/second.mjs'));
    assert.ok(await page.evaluate(() => globalThis.resourceEvents.includes('second')), '多个资源均应执行内存内容');
  });
  await page.reload();
  await page.waitForFunction(() => globalThis.resourceEvents.length === 2);
  assert.deepEqual(await page.evaluate(() => globalThis.resourceEvents), ['original', 'original'], '正常收口后应恢复原始资源');
  await page.evaluate(() => import('/second.mjs'));
  assert.equal(await page.evaluate(() => globalThis.resourceEvents.at(-1)), 'original', '第二资源也必须解除覆盖');
});

/**
 * 场景：资源装配后发生用例异常，按已注册的收口钩子清理后再次加载页面。
 * 输入：【文件】内存 probe.mjs；【界面】加载覆盖脚本后模拟断言失败，再执行收口钩子。
 * 预期：异常保留、覆盖移除，后续页面恢复原始资源；真实源码始终不变。
 * 单号：BUG-20261031-001
 */
test('用例异常时收口仍移除覆盖且不写真实源码', async t => {
  const page = await openProbe(t);
  const cleanup = [];
  await assert.rejects(async () => {
    try {
      await installModuleResources({ after: fn => cleanup.push(fn) }, page, {
        '/probe.mjs': "globalThis.resourceEvents.push('instrumented');",
      });
      await page.goto(`${origin}/probe.html`);
      await page.waitForFunction(() => globalThis.resourceEvents.includes('instrumented'));
      throw new Error('模拟用例失败');
    } finally {
      for (const dispose of cleanup.reverse()) await dispose();
    }
  }, /模拟用例失败/, '异常路径应执行收口并保留原始错误');
  await page.reload();
  await page.waitForFunction(() => globalThis.resourceEvents.length === 2);
  assert.deepEqual(await page.evaluate(() => globalThis.resourceEvents), ['original', 'original'], '失败收口后不得残留内存资源');
  assert.equal(sha(readFileSync(sourceFile, 'utf8')), expectedSha, '异常路径不得修改真实辅助模块');
});

/**
 * 场景：资源路由装配本身失败，仍保留可执行的清理回调。
 * 输入：【界面】模拟 page.route 抛错，记录 page.unroute 参数。
 * 预期：先登记清理再装配；装配失败仍可精确移除对应路由。
 * 单号：BUG-20261031-001
 */
test('装配路由失败时清理钩子已登记', async () => {
  const cleanup = [], removed = [];
  const page = {
    async route() { throw new Error('模拟装配失败'); },
    async unroute(...args) { removed.push(args); },
  };
  await assert.rejects(installModuleResources({ after: fn => cleanup.push(fn) }, page, { '/probe.mjs': 'export const value=1;' }), /模拟装配失败/, '装配错误必须向外传播');
  assert.equal(cleanup.length, 1, '装配失败前应已登记清理');
  await cleanup[0]();
  assert.equal(removed.length, 1, '失败后仍应移除精确匹配的路由');
  assert.equal(removed[0][0](new URL(`${origin}/probe.mjs?test=1`)), true, '清理匹配器应对应目标资源');
});

/**
 * 场景：对完整资源辅助模块插桩，套件末尾核验执行探针及源码一致性。
 * 输入：【文件】完整 browser-module-resources.mjs 与 SHA-256；前三例的真实覆盖计数。
 * 预期：新增文件全部函数已执行、全部分支命中，磁盘源码与插桩输入一致。
 * 单号：BUG-20261031-001
 */
test('资源辅助模块全部函数与分支覆盖自证，源码 SHA 一致', () => {
  assert.equal(sourceSha, expectedSha, '执行副本必须绑定插桩输入 SHA');
  assert.equal(sha(readFileSync(sourceFile, 'utf8')), expectedSha, '插桩只能存在内存，磁盘源码不得变化');
  const coverage = globalThis.__coverage__[sourceFile];
  assert.deepEqual(Object.entries(coverage.f).filter(([, count]) => count === 0).map(([id]) => coverage.fnMap[id]), [], '新增辅助模块的全部函数必须实际执行');
  assert.deepEqual(Object.values(coverage.b).flat().filter(count => count === 0), [], '新增辅助模块的全部分支必须覆盖');
  console.log(`资源辅助模块函数 ${Object.keys(coverage.f).length}/${Object.keys(coverage.f).length}，分支 ${Object.values(coverage.b).flat().length}/${Object.values(coverage.b).flat().length}，SHA-256 已核验`);
});
