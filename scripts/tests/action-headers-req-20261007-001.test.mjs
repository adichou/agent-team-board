import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

/**
 * 场景：缺少原生 Headers 时，演示预检仍能识别旧服务响应。
 * 输入：子进程移除全局 Headers，使用真实 action 夹具返回未知接口 JSON。
 * 预期：响应头按大小写不敏感方式读取，缺失头为 null；旧服务禁止导航并保留重启指引。
 * 单号：REQ-20261007-001
 */
const fixtureUrl = new URL('./lib/action-fixture.mjs', import.meta.url).href;
const script = `
  import assert from 'node:assert/strict';
  delete globalThis.Headers;
  const { actionFixture, reply } = await import(${JSON.stringify(fixtureUrl)});
  const f = await actionFixture({
    domain: 'items',
    routes: { 'GET /api/item/A/demo/ui.html': reply({ error: '未知接口：demo' }, 404) },
  });
  try {
    const headers = new f.globals.Headers({ 'Content-Type': 'application/json' });
    assert.equal(headers.get('content-type'), 'application/json', '响应头名称应忽略大小写');
    assert.equal(headers.get('CONTENT-TYPE'), 'application/json');
    assert.equal(headers.get('missing'), null, '不存在的响应头应返回 null');
    assert.deepEqual({ ...headers }, { 'content-type': 'application/json' }, '原有展开回包仍可使用');
    const response = await f.exports.http.fetchApiResponse('/api/health',{},'/p');
    assert.equal(response.status,200);
    assert.equal(response.headers['Content-Type']?.startsWith('application/json'),true,'真实响应经原始通道仍保留 MIME 元数据');
    const result = await f.exports.items.demoNavigation('/api/item/A/demo/ui.html');
    assert.equal(result.navigate, false, '旧服务不能被误判为网络异常导航回退');
    assert.match(result.error, /atb serve/);
  } finally {
    await f.dispose();
  }
`;
const result = spawnSync(process.execPath, ['--experimental-vm-modules', '--input-type=module', '--eval', script], {
  encoding: 'utf8',
  timeout: 30_000,
});
assert.equal(result.error, undefined, '兼容性回归子进程应正常启动');
assert.equal(result.status, 0, `缺少原生 Headers 的回归失败：\n${result.stdout}\n${result.stderr}`);
console.log('✓ 缺少原生 Headers 时的响应头契约与演示预检分类');
