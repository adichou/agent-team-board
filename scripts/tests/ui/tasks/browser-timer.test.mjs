// 确认页超时释放与重试落盘的黑盒用例（原 lite-browser-timer 页面定时门面黑盒文件）。
// REQ-20261031-006：按 blackbox 边界重写为同源资源、确认超时、依赖故障三个页面场景。
// REQ-20261102-001：确认超时场景改写为 page.clock 口径（产品超时换 AbortController+
// setTimeout，信号门面手动触发退役）；原「门面不改写全局原生信号」等纯库行为验证随信号链
// 退役删除。
// REQ-20261208-006：lite-browser-timer 页面资源退役（SPEC-02）——「同源模块资源白名单」
// 与「模块故障可诊断恢复」两用例的主体是该资源的放行与回源通道，随退役删除（退役行为由
// browser-timer-retire-req-20261208-006.test.mjs 反向断言：加载零请求、资源地址 404；同源
// 白名单与故障可诊断的通用约束由 browser-vendor-resource-req-20261208-005.test.mjs 的
// 剪贴板/事件观察模块用例继续守护）；确认超时用例保留，时钟安装改经统一入口。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openConfirmation, i_confirmRecord, i_CONFIRM_ID } from '../../lib/confirms-util.mjs';
import { i_pausePageClock } from '../../lib/req-selectors.mjs'; // REQ-20261208-006：页面时钟统一入口

/**
 * 场景：保持挂起真实请求超时后释放按钮，可直接重试且说明落盘。
 * 输入：【文件】waiting 分析确认；【界面/时钟】page.clock 冻结时间后提交说明“稍后继续”，
 * keep 响应被 HTTP 闸门挂起，fastForward(60_000) 触发客户端超时；放行迟到响应后人工重试。
 * 预期：出现 60 秒超时提示且无自动重发；重试说明落盘、记录保持 waiting、重读一致。
 * 单号 REQ-20261031-006（原门面触发口径）；REQ-20261102-001 改写为 page.clock 口径——
 * 超时实现换 AbortController+setTimeout 后退役信号门面手动触发；REQ-20261208-006 起时钟
 * 经统一入口（i_pausePageClock）安装并暂停、随例恢复。
 * 单号：REQ-20261031-006；REQ-20261102-001；REQ-20261208-006。
 * 单号：REQ-20261031-006；REQ-20261102-001；REQ-20261208-006。 */
test('确认超时：page.clock 触发、释放忙态与重试落盘', async function test_确认超时_page_clock_触发_释放忙态与重试落盘(t) {
  // 输入：page.clock 冻结时间后提交说明“稍后继续”，keep 响应被闸门挂起，快进 60 秒触发超时，放行迟到响应后重试
  const f = await i_openConfirmation(t, 'analyze');
  assert.equal(i_confirmRecord(f).state, 'waiting', '初始记录应等待确认');
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`).length, 0, '初始写请求账本应为空');
  await i_pausePageClock(t, f); // REQ-20261208-006：时钟经统一入口安装并暂停，随例恢复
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
    gate.resolve(); // 时钟随例恢复由统一入口登记（REQ-20261208-006）
  }
});
