// 浏览器定时器（lite-browser-timer）黑盒：同源依赖资源服务与白名单、确认页超时释放
// 与重试落盘、依赖故障可诊断恢复。
// 由顶层 browser-timer-req-20261031-006.test.mjs 按 blackbox 边界重写；原插桩自证与
// View 沙箱兼容段依赖顶层夹具，随重写退役，三个页面场景一一对应保留。
// REQ-20261102-001：确认超时场景改写为 page.clock 口径（产品超时换 AbortController+
// setTimeout，信号门面手动触发退役）；资源路由保留——board.mjs 的周期垫片仍经同源
// 模块加载，白名单与故障用例继续守护该依赖通道。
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

/**
 * 场景：保持挂起真实请求超时后释放按钮，可直接重试且说明落盘。
 * 输入：【文件】waiting 分析确认；【界面/时钟】page.clock 冻结时间后提交说明“稍后继续”，
 * keep 响应被 HTTP 闸门挂起，fastForward(60_000) 触发客户端超时；放行迟到响应后人工重试。
 * 预期：出现 60 秒超时提示且无自动重发；重试说明落盘、记录保持 waiting、重读一致。
 * 单号 REQ-20261031-006（原门面触发口径）；REQ-20261102-001 改写为 page.clock 口径——
 * 超时实现换 AbortController+setTimeout 后退役信号门面手动触发；原「门面不改写全局原生
 * 信号」「导航后新模块实例默认透传」等纯库行为验证随信号链退役删除（上游库已验收）。
 */
test('确认超时：page.clock 触发、释放忙态与重试落盘', async function test_确认超时_page_clock_触发_释放忙态与重试落盘(t) {
  // 输入：page.clock 冻结时间后提交说明“稍后继续”，keep 响应被闸门挂起，快进 60 秒触发超时，放行迟到响应后重试
  const f = await i_openConfirmation(t, 'analyze');
  assert.equal(i_confirmRecord(f).state, 'waiting', '初始记录应等待确认');
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`).length, 0, '初始写请求账本应为空');
  await f.page.clock.install({ time: new Date('2026-10-08T04:00:00Z') });
  await f.page.clock.pauseAt(new Date('2026-10-08T04:00:00Z'));
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/keep`, phase: 'response', wait: gate.promise, once: true });
  try {
    // 预期 1：出现 60 秒超时提示且无自动重发
    await f.page.locator('#confirmNote').fill('稍后继续');
    await f.page.locator('#confirmKeepBtn').click();
    await expect(f.page.locator('#confirmKeepBtn'), "出现 60 秒超时提示且无自动重发：f.page.locator('#confirmKeepBtn')").toBeDisabled();
    await expect.poll(() => f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`).length, { message: "出现 60 秒超时提示且无自动重发：() => f.requests('POST', `/api/confirms/${t_CONFIRM_ID}/keep`).length" }).toBe(1);
    // 输入：假时钟快进 60 秒——超时计时器回到 JS 可见 setTimeout 后由 page.clock 统一触发
    await f.page.clock.fastForward(60_000);
    await f.page.clock.runFor(0);
    assert.match(await f.page.locator('#confirmPanelMsg').innerText(), /请求超时.*60 秒/, '60秒可测时钟到期后保持挂起应显示超时提示');
    await expect(f.page.locator('#confirmKeepBtn'), "出现 60 秒超时提示且无自动重发：f.page.locator('#confirmKeepBtn')").toBeEnabled();
    assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`).length, 1, '超时不得自动重发');
    // 预期 2：放行迟到响应后可直接重试，重试说明落盘、重读一致
    gate.resolve();
    await f.page.locator('#confirmKeepBtn').click();
    await expect(f.page.locator('#confirmPanelMsg'), "放行迟到响应后可直接重试，重试说明落盘、重读一致：f.page.locator('#confirmPanelMsg')").toContainText('已保持挂起');
    const saved = i_confirmRecord(f);
    assert.equal(saved.keepNote, '稍后继续', '重试说明应落盘');
    assert.equal(saved.state, 'waiting', '保持挂起不能变更为已确认');
    assert.deepEqual(i_confirmRecord(f), saved, '重复读取不能修改记录');
    assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`).length, 2, '超时与人工重试各请求一次');
  } finally {
    gate.resolve();
    // 共享页面收尾：解除时间冻结，避免假时钟停摆泄漏到后续用例
    await f.page.clock.resume();
  }
});

/** 场景：依赖模块缺失或读取失败时返回可诊断的服务错误，边界恢复后可重新读取。单号 REQ-20261031-006。 */
test('模块故障：缺失、读取错误与恢复', async function test_模块故障_缺失_读取错误与恢复(t) {
  // 输入：内存依赖路径先缺失，再注入 readFileSync/EIO，最后恢复完整源码；经同源 HTTP 读取模块
  const f = await i_openConfirmation(t);
  const origin = new URL(f.page.url()).origin;
  await f.page.goto('about:blank');
  liteFs.t_unmock();
  liteFs.t_mock({ exclude: [fileURLToPath(new URL('../../../', import.meta.url))] });
  // 装配：本例自建的内存卷随用例卸载，不泄漏到后续用例
  t.after(() => liteFs.t_unmock());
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
