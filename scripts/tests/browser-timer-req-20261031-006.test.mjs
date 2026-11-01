import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';

const targets = [
  fileURLToPath(new URL('../lib/browser-timer-resource.mjs', import.meta.url)),
  fileURLToPath(new URL('./blackbox/browser-signals.mjs', import.meta.url)),
  fileURLToPath(new URL('./view-board-actions.mjs', import.meta.url)),
];

if (!process.env.ATB_BROWSER_TIMER_CHILD) {
  for (const target of targets) {
    const env = { ...process.env, ATB_BROWSER_TIMER_CHILD: '1', ATB_SELFVERIFY_TARGET: target };
    delete env.NODE_TEST_CONTEXT;
    const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], { env, encoding: 'utf8', timeout: 90_000 });
    process.stdout.write(child.stdout);
    process.stderr.write(child.stderr);
    assert.ifError(child.error, '浏览器定时器对照子套件应正常结束');
    assert.equal(child.status, 0, `${target} 的黑盒行为与覆盖率自证应通过`);
  }
} else {
  register(new URL('./lib/selfverify-hook.mjs', import.meta.url));
  const { openConfirmation, confirmRecord, CONFIRM_ID } = await import('./blackbox/tasks/confirms-util.mjs');
  const { default: liteFs } = await import('litenvi-node/lite-fs.mjs');
  const resource = '/vendor/litenvi-node/lite-browser-timer.mjs';
  const dependency = fileURLToPath(import.meta.resolve('litenvi-node/lite-browser-timer.mjs'));
  const source = readFileSync(dependency, 'utf8');

  /**
   * 场景：完整确认页从固定同源资源加载依赖，不暴露其他依赖文件。
   * 输入：【文件】原始模块源码；【界面】打开分析确认，读取模块与未知资源并尝试 POST。
   * 预期：页面展示必答题；模块字节、MIME、缓存策略正确；非白名单资源 404，POST 405。
   * 单号：REQ-20261031-006
   */
  test('同源模块：完整页面启动与资源白名单', async t => {
    const f = await openConfirmation(t);
    await expect(f.page.locator('#confirmForm')).toContainText('必答未答 1');
    const origin = new URL(f.page.url()).origin;
    const response = await f.page.request.get(`${origin}${resource}?v=1`);
    assert.equal(response.status(), 200, '固定模块地址应可读取');
    assert.equal(await response.text(), source, '响应必须是依赖的完整源码');
    assert.match(response.headers()['content-type'], /javascript/, 'ES 模块必须使用 JavaScript MIME');
    assert.equal(f.requests('GET', resource).at(-1).response.headers['cache-control'], 'no-store', '生产处理器应禁止缓存模块');
    for (const pathname of ['/vendor/litenvi-node/', '/vendor/litenvi-node/package.json', '/vendor/litenvi-node/lite-fs.mjs', '/vendor/litenvi-node/%2e%2e/package.json']) {
      const missing = await f.page.request.get(`${origin}${pathname}`);
      assert.equal(missing.status(), 404, `${pathname} 不得暴露其他依赖资源`);
    }
    const post = await f.page.request.post(`${origin}${resource}`);
    assert.equal(post.status(), 405, '模块地址不能接受写请求');
    assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/keep`).length, 0, '加载资源不能发起确认写操作');
  });

  /**
   * 场景：保持挂起真实请求超时后释放按钮，撤销门面 mock 可重试，导航恢复原生计时。
   * 输入：【文件】waiting 分析确认；【界面】gate 模式提交说明“稍后继续”，响应等待，手动超时后撤销并重试。
   * 预期：出现 60 秒超时提示且无自动重发；重试说明落盘、重读一致；全局原生信号保持可用。
   * 单号：REQ-20261031-006
   */
  test('确认超时：门面取消、释放忙态、撤销重试与导航隔离', async t => {
    const f = await openConfirmation(t, 'analyze', { signalMock: { mode: 'gate' } });
    assert.equal(confirmRecord(f).state, 'waiting', '初始记录应等待确认');
    assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/keep`).length, 0, '初始写请求账本应为空');
    await f.environment.signals.setSignalMock({ mode: 'gate' });
    await assert.rejects(f.environment.signals.setSignalMock({ mode: 'scale' }), /gate/, '已移除的 scale 模式必须明确拒绝');
    const native = await f.page.evaluate(`new Promise(resolve => {
      const signal = AbortSignal.timeout(5);
      signal.addEventListener('abort', () => resolve(signal.reason.name), {once: true});
    })`);
    assert.equal(native, 'TimeoutError', '门面 mock 不得修改浏览器全局原生计时');
    const gate = Promise.withResolvers();
    await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/keep`, phase: 'response', wait: gate.promise, once: true });
    try {
      await f.page.locator('#confirmNote').fill('稍后继续');
      await f.page.locator('#confirmKeepBtn').click();
      await expect(f.page.locator('#confirmKeepBtn')).toBeDisabled();
      await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/keep`).length).toBe(1);
      await f.environment.signals.triggerSignalTimeout();
      await expect(f.page.locator('#confirmPanelMsg')).toContainText(/请求超时.*60 秒/);
      await expect(f.page.locator('#confirmKeepBtn')).toBeEnabled();
      assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/keep`).length, 1, '超时不得自动重发');
      gate.resolve();
      await f.environment.signals.setSignalMock(null);
      await f.page.locator('#confirmKeepBtn').click();
      await expect(f.page.locator('#confirmPanelMsg')).toContainText('已保持挂起');
      const saved = confirmRecord(f);
      assert.equal(saved.keepNote, '稍后继续', '重试说明应落盘');
      assert.equal(saved.state, 'waiting', '保持挂起不能变更为已确认');
      assert.deepEqual(confirmRecord(f), saved, '重复读取不能修改记录');
      assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/keep`).length, 2, '超时与人工重试各请求一次');
      await f.environment.signals.setSignalMock({ mode: 'gate' });
      await f.page.reload();
      await expect(f.page.locator('#pollState')).toBeVisible();
      const afterNavigation = await f.page.evaluate(`import('litenvi-node/lite-browser-timer.mjs').then(({AbortSignal}) => new Promise(resolve => {
        const signal = AbortSignal.timeout(5);
        signal.addEventListener('abort', () => resolve(signal.reason.name), {once: true});
      }))`);
      assert.equal(afterNavigation, 'TimeoutError', '导航后的新模块实例必须默认透传原生超时');
    } finally { gate.resolve(); }
  });

  /**
   * 场景：依赖模块缺失或读取失败时返回可诊断的服务错误，边界恢复后可重新读取。
   * 输入：【文件】内存依赖路径先缺失，再注入 readFileSync/EIO，最后恢复完整源码；【界面】通过同源 HTTP 读取模块。
   * 预期：两类读取故障均返回 500 且不泄露磁盘路径；恢复后返回原始字节。
   * 单号：REQ-20261031-006
   */
  test('模块故障：缺失、读取错误与恢复', async t => {
    const f = await openConfirmation(t);
    const origin = new URL(f.page.url()).origin;
    await f.page.goto('about:blank');
    liteFs.unmock();
    liteFs.mock({ exclude: [fileURLToPath(new URL('../../', import.meta.url))] });
    const missing = await f.page.request.get(`${origin}${resource}`);
    assert.equal(missing.status(), 500, '依赖缺失应明确返回服务错误');
    assert.equal(await missing.text(), 'browser timer unavailable', '故障响应不应泄露物理路径');
    const remove = liteFs.inject({ op: 'readFileSync', path: dependency, code: 'EIO' });
    try {
      const failed = await f.page.request.get(`${origin}${resource}`);
      assert.equal(failed.status(), 500, '依赖读取错误应返回服务错误');
      assert.equal(await failed.text(), 'browser timer unavailable', '底层错误不可泄露磁盘信息');
    } finally { remove(); }
    const { dirname } = await import('node:path');
    liteFs.mkdirSync(dirname(dependency), { recursive: true });
    liteFs.writeFileSync(dependency, source);
    const restored = await f.page.request.get(`${origin}${resource}`);
    assert.equal(restored.status(), 200, '依赖恢复后应可重试读取');
    assert.equal(await restored.text(), source, '恢复后的模块内容必须完整');
  });

  /**
   * 场景：现有 View 沙箱使用环境边界加载完整 action，保持原有交互断言。
   * 输入：【文件】实际 View/action 源码与现存 View 沙箱用例（accept-ui 已随
   * REQ-20261031-002 退役，其页面断言由 blackbox SC-REQ-FLOW-01/02 与
   * SC-REQ-BATCH-02 承接；此处以仍在位的 confirm-dialog 沙箱为旧夹具代表）。
   * 预期：新增的显式信号依赖不妨碍旧夹具装载，原有断言全部通过。
   * 单号：REQ-20261031-006
   */
  test('旧夹具兼容：View 沙箱用例保留原有断言', async () => {
    await import('./confirm-dialog.test.mjs');
    assert.equal(process.exitCode || 0, 0, '旧 View 夹具的现有用例必须通过');
  });

  /**
   * 场景：由上述公开 HTTP、页面与夹具操作自证新增模块及修改函数的分支覆盖。
   * 输入：【文件】当前源码与加载钩子登记的 SHA-256；【界面】前三个黑盒场景的执行计数。
   * 预期：执行源码与磁盘一致，新增模块和旧夹具变更函数的所有分支计数均大于零。
   * 单号：REQ-20261031-006
   */
  test('覆盖率自证：源码一致且全部分支执行', () => {
    const target = process.env.ATB_SELFVERIFY_TARGET;
    const hash = createHash('sha256').update(readFileSync(target)).digest('hex');
    assert.equal(globalThis.ATB_SELF_COVERAGE_SHA?.[target], hash, '插桩执行源码必须与当前文件 SHA-256 一致');
    const coverage = globalThis.ATB_SELF_COVERAGE?.[target];
    assert.ok(coverage, '必须取得完整模块的实际执行覆盖率');
    const changedFunction = target.endsWith('/view-board-actions.mjs')
      ? Object.values(coverage.fnMap).find(fn => fn.name === 'toSandboxModule') : null;
    const inScope = loc => !changedFunction || (loc.start.line >= changedFunction.loc.start.line && loc.end.line <= changedFunction.loc.end.line);
    const missing = Object.entries(coverage.b).filter(([id]) => inScope(coverage.branchMap[id].loc))
      .flatMap(([id, hits]) => hits.flatMap((hit, index) => hit ? [] : [{ line: coverage.branchMap[id].loc.start.line, index }]));
    assert.deepEqual(missing, [], '新增模块所有分支必须达到 100%');
    assert.ok(Object.entries(coverage.f).filter(([id]) => inScope(coverage.fnMap[id].loc)).every(([, hit]) => hit > 0), '变更范围每个函数均须经公开操作执行');
  });
}
