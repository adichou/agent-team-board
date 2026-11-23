// 浏览器定时器（lite-browser-timer）黑盒：同源依赖资源服务与白名单、确认页门面
// 取消/超时释放/撤销重试/导航隔离、依赖故障可诊断恢复。
// 由顶层 browser-timer-req-20261031-006.test.mjs 按 blackbox 边界重写；原插桩自证与
// View 沙箱兼容段依赖顶层夹具，随重写退役，三个页面场景一一对应保留。
import assert from 'node:assert/strict';
import liteFs from 'litenvi-node/lite-fs.mjs';
const { readFileSync } = liteFs;
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openConfirmation, i_confirmRecord, i_CONFIRM_ID } from '../../lib/confirms-util.mjs';

const f_resource = '/vendor/litenvi-node/lite-browser-timer.mjs';
const f_dependency = fileURLToPath(import.meta.resolve('litenvi-node/lite-browser-timer.mjs'));
const f_source = readFileSync(f_dependency, 'utf8');

/** 场景：完整确认页从固定同源资源加载依赖，不暴露其他依赖文件。单号 REQ-20261031-006。 */
test('同源模块：完整页面启动与资源白名单', async function test_同源模块_完整页面启动与资源白名单(t) {
  // 输入：打开分析确认，读取模块与未知资源并尝试 POST
  const f = await i_openConfirmation(t);
  await expect(f.page.locator('#confirmForm'), "同源模块：完整页面启动与资源白名单：f.page.locator('#confirmForm')").toContainText('必答未答 1');
  const origin = new URL(f.page.url()).origin;
  const response = await f.page.request.get(`${origin}${f_resource}?v=1`);
  assert.equal(response.status(), 200, '固定模块地址应可读取');
  assert.equal(await response.text(), f_source, '响应必须是依赖的完整源码');
  assert.match(response.headers()['content-type'], /javascript/, 'ES 模块必须使用 JavaScript MIME');
  assert.equal(f.requests('GET', f_resource).at(-1).response.headers['cache-control'], 'no-store', '生产处理器应禁止缓存模块');
  // 预期：非白名单资源 404，模块地址不接受写请求，加载资源不发起确认写操作
  for (const pathname of ['/vendor/litenvi-node/', '/vendor/litenvi-node/package.json', '/vendor/litenvi-node/lite-fs.mjs', '/vendor/litenvi-node/%2e%2e/package.json']) {
    const missing = await f.page.request.get(`${origin}${pathname}`);
    assert.equal(missing.status(), 404, `${pathname} 不得暴露其他依赖资源`);
  }
  const post = await f.page.request.post(`${origin}${f_resource}`);
  assert.equal(post.status(), 405, '模块地址不能接受写请求');
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`).length, 0, '加载资源不能发起确认写操作');
});

/** 场景：保持挂起真实请求超时后释放按钮，撤销门面 mock 可重试，导航恢复原生计时。单号 REQ-20261031-006。 */
test('确认超时：门面取消、释放忙态、撤销重试与导航隔离', async function test_确认超时_门面取消_释放忙态_撤销重试与导航隔离(t) {
  // 输入：gate 模式提交说明"稍后继续"，响应等待，手动超时后撤销并重试
  const f = await i_openConfirmation(t, 'analyze', { timerMock: { mode: 'gate' } });
  assert.equal(i_confirmRecord(f).state, 'waiting', '初始记录应等待确认');
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`).length, 0, '初始写请求账本应为空');
  await f.environment.timers.i_setTimerMock({ mode: 'gate' });
  await assert.rejects(f.environment.timers.i_setTimerMock({ mode: 'scale' }), /gate/, '已移除的 scale 模式必须明确拒绝');
  const native = await f.page.evaluate(`new Promise(resolve => {
    const signal = AbortSignal.timeout(5);
    signal.addEventListener('abort', () => resolve(signal.reason.name), {once: true});
  })`);
  assert.equal(native, 'TimeoutError', '门面 mock 不得修改浏览器全局原生计时');
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/keep`, phase: 'response', wait: gate.promise, once: true });
  try {
    // 预期 1：出现 60 秒超时提示且无自动重发
    await f.page.locator('#confirmNote').fill('稍后继续');
    await f.page.locator('#confirmKeepBtn').click();
    await expect(f.page.locator('#confirmKeepBtn'), "出现 60 秒超时提示且无自动重发：f.page.locator('#confirmKeepBtn')").toBeDisabled();
    await expect.poll(() => f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`).length, { message: "出现 60 秒超时提示且无自动重发：() => f.requests('POST', `/api/confirms/${t_CONFIRM_ID}/keep`).length" }).toBe(1);
    await f.environment.timers.i_fireSingalTimeout();
    await expect(f.page.locator('#confirmPanelMsg'), "出现 60 秒超时提示且无自动重发：f.page.locator('#confirmPanelMsg')").toContainText(/请求超时.*60 秒/);
    await expect(f.page.locator('#confirmKeepBtn'), "出现 60 秒超时提示且无自动重发：f.page.locator('#confirmKeepBtn')").toBeEnabled();
    assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`).length, 1, '超时不得自动重发');
    // 预期 2：撤销门面 mock 后可重试，重试说明落盘、重读一致
    gate.resolve();
    await f.environment.timers.i_setTimerMock(null);
    await f.page.locator('#confirmKeepBtn').click();
    await expect(f.page.locator('#confirmPanelMsg'), "撤销门面 mock 后可重试，重试说明落盘、重读一致：f.page.locator('#confirmPanelMsg')").toContainText('已保持挂起');
    const saved = i_confirmRecord(f);
    assert.equal(saved.keepNote, '稍后继续', '重试说明应落盘');
    assert.equal(saved.state, 'waiting', '保持挂起不能变更为已确认');
    assert.deepEqual(i_confirmRecord(f), saved, '重复读取不能修改记录');
    assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`).length, 2, '超时与人工重试各请求一次');
    // 预期 3：导航后的新模块实例默认透传原生超时，全局原生信号保持可用
    await f.environment.timers.i_setTimerMock({ mode: 'gate' });
    await f.page.reload();
    await expect(f.page.locator('#pollState'), "导航后的新模块实例默认透传原生超时，全局原生信号保持可用：f.page.locator('#pollState')").toBeVisible();
    const afterNavigation = await f.page.evaluate(`import('litenvi-node/lite-browser-timer.mjs').then(({AbortSignal}) => new Promise(resolve => {
      const signal = AbortSignal.timeout(5);
      signal.addEventListener('abort', () => resolve(signal.reason.name), {once: true});
    }))`);
    assert.equal(afterNavigation, 'TimeoutError', '导航后的新模块实例必须默认透传原生超时');
  } finally { gate.resolve(); }
});

/** 场景：依赖模块缺失或读取失败时返回可诊断的服务错误，边界恢复后可重新读取。单号 REQ-20261031-006。 */
test('模块故障：缺失、读取错误与恢复', async function test_模块故障_缺失_读取错误与恢复(t) {
  // 输入：内存依赖路径先缺失，再注入 readFileSync/EIO，最后恢复完整源码；经同源 HTTP 读取模块
  const f = await i_openConfirmation(t);
  const origin = new URL(f.page.url()).origin;
  await f.page.goto('about:blank');
  liteFs.t_unmock();
  liteFs.t_mock({ exclude: [fileURLToPath(new URL('../../../', import.meta.url))] });
  // 预期 1：依赖缺失返回 500 且不泄露磁盘路径
  const missing = await f.page.request.get(`${origin}${f_resource}`);
  assert.equal(missing.status(), 500, '依赖缺失应明确返回服务错误');
  assert.equal(await missing.text(), 'browser timer unavailable', '故障响应不应泄露物理路径');
  // 预期 2：底层读取错误同样返回 500 且不可泄露磁盘信息
  const remove = liteFs.t_inject({ op: 'readFileSync', path: f_dependency, code: 'EIO' });
  try {
    const failed = await f.page.request.get(`${origin}${f_resource}`);
    assert.equal(failed.status(), 500, '依赖读取错误应返回服务错误');
    assert.equal(await failed.text(), 'browser timer unavailable', '底层错误不可泄露磁盘信息');
  } finally { remove(); }
  // 预期 3：恢复后返回原始字节
  const { dirname } = await import('node:path');
  liteFs.mkdirSync(dirname(f_dependency), { recursive: true });
  liteFs.writeFileSync(f_dependency, f_source);
  const restored = await f.page.request.get(`${origin}${f_resource}`);
  assert.equal(restored.status(), 200, '依赖恢复后应可重试读取');
  assert.equal(await restored.text(), f_source, '恢复后的模块内容必须完整');
});
