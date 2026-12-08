// REQ-20261208-005 页面复制能力经 lite-browser 剪贴板门面的黑盒红灯用例（分析阶段登记，实现前必红）。
// 验证两件事：① 页面能按包名加载 litenvi-node/lite-browser-clipboard.mjs（import map 映射 + 同源
// 资源服务接线，当前未接线 → 首条断言红灯）；② 页面生产代码经门面写剪贴板后，观察接口
// t_clipboard.t_calls() 记录到写入、t_readText() 读到内容（这同时证明页面确实经门面复制）。
// 每例结束 t_unmock 卸载内存剪贴板（共享页不残留，配对由 no-uncleanup-injection-in-test 强制）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_openReqBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';
import { i_openItem } from '../../lib/req-selectors.mjs';

const f_CLIPBOARD_MODULE = 'litenvi-node/lite-browser-clipboard.mjs';

// 私有：页面能否按包名加载剪贴板门面模块（返回可断言的布尔值；加载失败返回 false，
// 让红灯落在用例本体的断言上，而不是驱动抛「模块解析不到」的异常）。
async function f_pageLoadsClipboardFacade(f) {
  return f.page.evaluate(async (moduleName) => {
    try {
      const imported = await import(moduleName);
      return Boolean(imported?.default?.writeText) && Boolean(imported?.default?.t_mock);
    } catch {
      return false; // 模块解析失败：由用例本体的断言给出结论
    }
  }, f_CLIPBOARD_MODULE);
}

/**
 * 场景：详情抽屉点单号旁复制按钮，页面经剪贴板门面写单号，观察接口记录到这次写入。
 * 输入：【文件】一条 submitted 需求；【界面】打开详情，点「复制单号」按钮。
 * 预期：页面能按包名加载剪贴板门面；t_calls 恰记录一条 writeText 且文本为完整单号；
 * 门面读接口返回同一单号（页面写入真的进了剪贴板门面）。
 * 单号：REQ-20261208-005（SPEC-02 / SPEC-04 红灯登记）
 */
test('SC-FACADE-01 复制条目编号经剪贴板门面且观察接口可读', async function test_SC_FACADE_01_复制条目编号经剪贴板门面且观察接口可读(t) {
  // 输入：一条 submitted 需求，打开看板与详情
  const item = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  // 预期 1：页面能按包名加载剪贴板门面模块（当前 import map / 资源服务未接线，此断言红灯）
  assert.equal(await f_pageLoadsClipboardFacade(f), true,
    `页面应能按包名加载 ${f_CLIPBOARD_MODULE}（需要 import map 映射与同源资源服务提供该模块）`);
  // 输入：内存剪贴板装配（页面写入被记录），随例卸载
  await liteBrowser.t_clipboard.t_mock({ text: '门面装配前的旧内容' });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); });
  // 输入：打开详情，点单号旁复制按钮（真实用户操作）
  await i_openItem(f, item.id);
  await f.page.locator('#drawer .drawer-head').getByRole('button', { name: `复制单号 ${item.id}`, exact: true }).click();
  // 预期 2：观察接口记录到这次写入——恰一条 writeText，文本为完整单号
  await expect.poll(async () => (await liteBrowser.t_clipboard.t_calls()).filter((call) => call.method === 'writeText').length,
    { message: '点复制后门面观察接口应记录到 writeText 调用' }).toBe(1);
  const calls = await liteBrowser.t_clipboard.t_calls();
  assert.equal(calls[0].text, item.id, `页面经门面写入的应是完整单号 ${item.id}（实际：${JSON.stringify(calls[0])}）`);
  // 预期 3：门面读接口返回同一单号（内存剪贴板内容已更新）
  assert.equal(await liteBrowser.t_clipboard.t_readText(), item.id, '门面读接口应读到刚写入的完整单号');
});

/**
 * 场景：反馈面板点「复制反馈信息」，通用文本复制经剪贴板门面，剪贴板得到服务端整理的文本。
 * 输入：【文件】空看板；【界面】打开反馈面板，填写标题，点「复制反馈信息」。
 * 预期：t_calls 记录到 writeText；门面读接口返回含标题的反馈文本；成功 toast 出现。
 * 单号：REQ-20261208-005（SPEC-02 红灯登记；通用文本复制入口）
 */
test('SC-FACADE-02 通用文本复制经剪贴板门面', async function test_SC_FACADE_02_通用文本复制经剪贴板门面(t) {
  // 输入：空看板；打开反馈面板并填写标题
  const f = await i_openReqBoard(t, i_boardData());
  // 预期 1：页面能按包名加载剪贴板门面模块（当前未接线，此断言红灯）
  assert.equal(await f_pageLoadsClipboardFacade(f), true,
    `页面应能按包名加载 ${f_CLIPBOARD_MODULE}（需要 import map 映射与同源资源服务提供该模块）`);
  await liteBrowser.t_clipboard.t_mock({ text: '门面装配前的旧内容' });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); });
  await f.page.locator('#btnFeedback').click();
  await f.page.locator('#fbTitle').fill('门面复制的反馈标题');
  // 输入：点「复制反馈信息」（通用复制入口：GET /api/feedback/text 后经门面写入）
  await f.page.locator('#fbCopy').click();
  // 预期 2：观察接口记录到 writeText，内容含标题（服务端整理文本由生产逻辑拼装）
  await expect.poll(async () => (await liteBrowser.t_clipboard.t_calls()).filter((call) => call.method === 'writeText').length,
    { message: '点复制反馈信息后门面观察接口应记录到 writeText 调用' }).toBe(1);
  const copied = await liteBrowser.t_clipboard.t_readText();
  assert.ok(copied.includes('门面复制的反馈标题'), `通用复制应写入含标题的反馈文本（实际：${JSON.stringify(copied)}）`);
  // 预期 3：成功反馈可见（复制失败不谎称成功）
  await expect(f.page.locator('#toast'), '复制成功应给出明确反馈').toContainText('已复制');
});
