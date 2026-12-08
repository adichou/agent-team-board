// REQ-20261208-005 完整提交号复制经 lite-browser 剪贴板门面的黑盒红灯用例（分析阶段登记，实现前必红）。
// 提交号复制入口：详情抽屉里的提交号短号（双击复制完整 40 位 hash）。页面生产代码经门面写入，
// 观察接口 t_clipboard.t_calls() 记录到写入；门面模块按包名加载是前置事实（当前未接线 → 首条断言红灯）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_openReqBoard, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_lane, i_openItem } from '../../lib/req-selectors.mjs';

const f_CLIPBOARD_MODULE = 'litenvi-node/lite-browser-clipboard.mjs';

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
 * 场景：详情抽屉双击提交号短号，完整提交号经剪贴板门面写入且观察接口可读。
 * 输入：【Git】内存仓库里一笔主题含条目编号的提交；【界面】打开该条目详情，双击提交号短号。
 * 预期：页面能按包名加载剪贴板门面；t_calls 恰记录一条 writeText，文本为元素携带的完整
 * 40 位 hash；门面读接口返回同一 hash。
 * 单号：REQ-20261208-005（SPEC-02 红灯登记；完整提交号复制入口）
 */
test('SC-FACADE-03 复制完整提交号经剪贴板门面', async function test_SC_FACADE_03_复制完整提交号经剪贴板门面(t) {
  // 输入：一条开发中条目 + 内存仓库里主题含其编号的真实提交（提交索引按主题里的单号关联）
  const item = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T08:00:00.000Z' });
  const f = await i_openReqBoard(t, i_boardData({ items: [item], async setup(env) {
    env.fs.writeTextFile(`${i_PROJECT_ROOT}/feature.txt`, `// ${item.id}\n`);
    env.git.i_run(['add', '--', 'feature.txt']);
    env.git.i_run(['commit', '-m', `feat: ${item.id} 的开发提交`]);
  } }));
  // 预期 1：页面能按包名加载剪贴板门面模块（当前 import map / 资源服务未接线，此断言红灯）
  assert.equal(await f_pageLoadsClipboardFacade(f), true,
    `页面应能按包名加载 ${f_CLIPBOARD_MODULE}（需要 import map 映射与同源资源服务提供该模块）`);
  await liteBrowser.t_clipboard.t_mock({ text: '门面装配前的旧内容' });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); });
  // 输入：切到确认档（in-progress + 已上报条目在 confirming 档，默认「待接受」档下不在列表），
  // 打开详情，点「提交状态」开关展开（REQ-20261130-005：展开才读取，收起不渲染提交号），再双击提交号短号
  await i_lane(f, 'confirming');
  await i_openItem(f, item.id);
  const toggle = f.page.locator('#drawer [data-commit-toggle]').first();
  await expect(toggle, '详情应提供「提交状态」展开开关').toBeVisible();
  await toggle.click();
  const shortHash = f.page.locator('#drawer [data-copy-hash]').first();
  await expect(shortHash, '详情应展示关联提交号短号').toBeVisible();
  const fullHash = await shortHash.getAttribute('data-copy-hash');
  assert.equal(fullHash?.length, 40, `提交号短号元素应携带完整 40 位 hash（实际：${JSON.stringify(fullHash)}）`);
  await shortHash.dblclick();
  // 预期 2：观察接口记录到这次写入——恰一条 writeText，文本为完整 hash
  await expect.poll(async () => (await liteBrowser.t_clipboard.t_calls()).filter((call) => call.method === 'writeText').length,
    { message: '双击提交号后门面观察接口应记录到 writeText 调用' }).toBe(1);
  const calls = await liteBrowser.t_clipboard.t_calls();
  assert.equal(calls[0].text, fullHash, `页面经门面写入的应是完整提交号（实际：${JSON.stringify(calls[0])}）`);
  // 预期 3：门面读接口返回同一 hash
  assert.equal(await liteBrowser.t_clipboard.t_readText(), fullHash, '门面读接口应读到刚写入的完整提交号');
});
