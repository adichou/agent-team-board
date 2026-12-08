// REQ-20261208-005 调度提示词复制经 lite-browser 剪贴板门面的黑盒红灯用例（分析阶段登记，实现前必红）。
// 调度提示词入口：任务页签分析面板运行态的「去新建会话」链接——页面先取材提示词、经门面写入
// 剪贴板、再请求外部深链。观察接口 t_clipboard.t_calls() 记录到这次写入；门面模块按包名加载是
// 前置事实（当前未接线 → 首条断言红灯）。每例结束 t_unmock 卸载内存剪贴板。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_CLIPBOARD_MODULE = 'litenvi-node/lite-browser-clipboard.mjs';
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

// 私有：页面能否按包名加载剪贴板门面模块（返回可断言的布尔值，红灯落在断言而不是驱动异常）。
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
 * 场景：分析任务运行态点击「去新建 Zcode 会话」，调度提示词先经剪贴板门面写入再请求深链。
 * 输入：【文件】已接受需求与宿主检测种子；【界面】创建分析任务、Agent 领取进入运行态，
 * 点击「去新建 Zcode 会话」。
 * 预期：页面能按包名加载剪贴板门面；t_calls 恰记录一条 writeText，内容为实时取单提示词
 * （含「实时取单」与项目根）；成功 toast 指向 Zcode。
 * 单号：REQ-20261208-005（SPEC-02 红灯登记；调度提示词复制入口）
 */
test('SC-FACADE-05 调度提示词复制经剪贴板门面', async function test_SC_FACADE_05_调度提示词复制经剪贴板门面(t) {
  // 输入：已接受需求（分析取材）与宿主检测种子；创建分析任务并领取进入运行态
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed(fs) {
    fs.writeFileSync('/Applications/ZCode.app/board', '1');
    fs.writeFileSync('/Applications/ChatGPT.app/board', '1');
  } }));
  // 预期 1：页面能按包名加载剪贴板门面模块（当前 import map / 资源服务未接线，此断言红灯）
  assert.equal(await f_pageLoadsClipboardFacade(f), true,
    `页面应能按包名加载 ${f_CLIPBOARD_MODULE}（需要 import map 映射与同源资源服务提供该模块）`);
  // 输入：创建分析任务并由 Agent 领取进入运行态
  const created = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="refine"]').click();
  await f.page.locator('#refineCreate').click();
  assert.equal((await created).status(), 200, '装配：分析任务应真实创建');
  await f_agent.json(['refine', 'next', '--by', 'facade-worker']);
  await f.page.reload();
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="refine"]').click();
  await expect(f.page.locator('#batchDrawer .task-subtabs .task-pane-tab').first(), '领取后运行态二级页签应出现').toBeVisible({ timeout: 15_000 });
  // 输入：装配内存剪贴板（页面端门面实例随导航销毁：t_mock 必须在本例最后一次 reload 之后，
  // 否则 reload 会得到全新门面实例、t_calls 报「需先 t_mock()」——REQ-20261208-005 第二轮修订）
  await liteBrowser.t_clipboard.t_mock({ text: '门面装配前的旧内容' });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); });
  // 输入：点击「去新建 Zcode 会话」（真实用户操作：先复制提示词再请求深链）
  await f.page.locator('[data-new-session="zcode"]').click();
  // 预期 2：观察接口记录到这次写入——恰一条 writeText，内容为实时取单提示词
  await expect.poll(async () => (await liteBrowser.t_clipboard.t_calls()).filter((call) => call.method === 'writeText').length,
    { message: '点击会话入口后门面观察接口应记录到 writeText 调用' }).toBe(1);
  const calls = await liteBrowser.t_clipboard.t_calls();
  assert.ok(calls[0].text.includes('实时取单'), `调度提示词应含实时取单指令（实际前 80 字：${String(calls[0].text).slice(0, 80)}）`);
  assert.ok(calls[0].text.includes(i_PROJECT_ROOT), '调度提示词应含项目根口径');
  // 预期 3：成功反馈明确指向宿主（复制完成才请求深链，页面仍在）
  await expect(f.page.locator('#toast'), '复制成功应提示已复制并请求打开 Zcode').toContainText('已复制提示词并请求打开 Zcode');
});
