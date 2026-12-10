// REQ-20261208-005 右键事件观察经 lite-browser 事件观察门面的黑盒红灯用例（分析阶段登记，实现前必红）。
// 右键是真实用户输入（locator.click({ button: 'right' })），事件观察门面按包名加载并在 window
// 冒泡阶段记录事件与 defaultPrevented——当前 events 模块未接线（import map 缺映射），首条断言红灯。
// 每例结束 t_unwatch 停止观察并清空账本（共享页不残留，配对由 no-uncleanup-injection-in-test 强制）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_openReqBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';
import { i_openItem, i_SEL, i_drawerTab } from '../../lib/req-selectors.mjs';

const f_EVENTS_MODULE = 'litenvi-node/lite-browser-events.mjs';

// 私有：页面能否按包名加载事件观察门面模块（返回可断言的布尔值，红灯落在断言而不是驱动异常）。
async function f_pageLoadsEventsFacade(f) {
  return f.page.evaluate(async (moduleName) => {
    try {
      const imported = await import(moduleName);
      return Boolean(imported?.default?.t_watch) && Boolean(imported?.default?.t_calls);
    } catch {
      return false; // 模块解析失败：由用例本体的断言给出结论
    }
  }, f_EVENTS_MODULE);
}

/**
 * 场景：文档正文上真实右键，事件观察门面记录 contextmenu 到达 window 时已被页面阻止默认行为。
 * 输入：【文件】一条 submitted 需求；【界面】打开详情切说明页签，在描述段落上右键（真实右键）。
 * 预期：页面能按包名加载事件观察门面；自定义「💬 讨论」菜单弹出；t_calls 恰记录一条
 * contextmenu 且 defaultPrevented 为 true（页面拦掉了浏览器默认菜单）。
 * 单号：REQ-20261208-005（SPEC-02 红灯登记；右键事件观察）
 */
test('SC-FACADE-04 右键 defaultPrevented 经事件观察门面', async function test_SC_FACADE_04_右键_defaultPrevented_经事件观察门面(t) {
  // 输入：一条 submitted 需求，打开看板与详情
  const item = i_item(1);
  const f = await i_openReqBoard(t, i_boardData({ items: [item] }));
  // 预期 1：页面能按包名加载事件观察门面模块（当前 import map 未映射 events 模块，此断言红灯）
  assert.equal(await f_pageLoadsEventsFacade(f), true,
    `页面应能按包名加载 ${f_EVENTS_MODULE}（需要 import map 映射与同源资源服务提供该模块）`);
  // 输入：开始观察 contextmenu（随例停止观察并清空账本）
  await liteBrowser.t_events.t_watch(['contextmenu']);
  t.after(async () => { await liteBrowser.t_events.t_unwatch(); });
  // 输入：打开详情切说明页签，在描述段落上真实右键
  await i_openItem(f, item.id);
  await f.page.locator(i_drawerTab('README.md')).click();
  const paragraph = f.page.locator(i_SEL.docParagraph).filter({ hasText: item.description });
  await paragraph.click({ button: 'right' });
  // 预期 2：自定义讨论菜单弹出（页面右键处理真实执行）
  await expect(f.page.getByRole('menuitem', { name: '💬 讨论', exact: true }), '文档正文右键应弹出「💬 讨论」自定义菜单').toHaveCount(1);
  // 预期 3：观察接口恰记录一条 contextmenu，且默认行为已被页面阻止
  await expect.poll(async () => (await liteBrowser.t_events.t_calls()).filter((call) => call.type === 'contextmenu').length,
    { message: '右键后事件观察接口应记录到 contextmenu' }).toBe(1);
  const calls = await liteBrowser.t_events.t_calls();
  assert.equal(calls[0].defaultPrevented, true, '正文右键的 contextmenu 应被页面阻止默认行为（defaultPrevented=true）');
});
