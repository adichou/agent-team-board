// 详情顶部复制单号的浏览器权限失败与重试，使用真实页面和剪贴板。
// REQ-20261208-005：剪贴板读写统一经 lite-browser 剪贴板门面——预置内容用 t_mock({ text })，
// 注入写入失败用 t_mock({ writeError })（页面生产代码经门面写入，门面拒绝即触发页面既定的
// execCommand 降级）；门面不接管 execCommand，浏览器原生 copy 命令仍按原样用 evaluateHandle
// 拦截（document 为浏览器内置全局）。每例结束 t_unmock 清账本与内存内容（共享页不残留）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_boardData, i_clipboard, i_item, i_openBoard } from '../../lib/lite-board.mjs';
import { i_openItem, i_row, i_SEL } from '../../lib/req-selectors.mjs';

/**
 * 场景：在需求详情点击顶部复制图标，浏览器两种复制方式均失败后恢复并重试。
 * 输入：【文件】需求 REQ-20261001-001。【界面】剪贴板原文「复制前的内容」，浏览器 API 拒绝一次。
 * 预期：显示手动复制提示，当前文件编号和剪贴板原文都保留，按钮仍是可用的复制图标，恢复后重试复制完整编号。
 * 单号：REQ-20261124-003。
 */
test('SC-REQ-COPY-02 详情复制失败后保留图标并重试', async function testDetailCopyIconRetry(t) {
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  // 输入：准备需求，记录列表中已经使用的复制图标。
  const item = i_item(1);
  const f = await i_openBoard(t, i_boardData({ items: [item] }));
  const buttonName = '复制单号 ' + item.id;
  const listIcon = await i_row(f, item.id).getByRole('button', { name: buttonName, exact: true }).innerText();
  await i_openItem(f, item.id);
  const drawer = f.page.locator(i_SEL.drawer);
  const copy = drawer.locator('.drawer-head').getByRole('button', { name: buttonName, exact: true });

  // 输入：预置剪贴板原内容（门面内存实现，不碰真实剪贴板）
  await liteBrowser.t_clipboard.t_mock({ text: '复制前的内容' });
  // 预期 1：原剪贴板有内容，能检测失败是否错误地覆盖了它。
  assert.equal(await i_clipboard(f), '复制前的内容', '失败操作前应读到已写入的原剪贴板内容');

  // 输入：只令门面写入失败（页面生产代码经门面写剪贴板）和备用 copy 命令失败。
  await liteBrowser.t_clipboard.t_mock({ text: '复制前的内容', writeError: new Error('剪贴板权限被拒绝') });
  const restore = await f.page.evaluateHandle(() => {
    const ownExecCommand = Object.getOwnPropertyDescriptor(document, 'execCommand');
    const execCommand = document.execCommand.bind(document);
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: (command, ...args) => command === 'copy' ? false : execCommand(command, ...args),
    });
    return () => {
      if (ownExecCommand) Object.defineProperty(document, 'execCommand', ownExecCommand);
      else delete document.execCommand;
    };
  });
  let failureIcon;
  try {
    await copy.click();
    // 预期 2：失败反馈明确，编号继续显示，剪贴板保持原内容，按钮可以重试。
    await expect(f.page.locator(i_SEL.toast), '复制失败时应提示用户手动框选单号').toContainText('复制失败，请手动框选单号');
    await expect(drawer.locator('.drawer-head .cid'), '复制失败后仍应留在当前条目详情').toHaveText(item.id);
    await expect(copy, '复制失败后按钮应解除禁用').toBeEnabled();
    assert.equal(await i_clipboard(f), '复制前的内容', '两种方式均失败时剪贴板应保留原内容');
    failureIcon = await copy.innerText();
  } finally {
    await restore.evaluate(reset => reset());
    await restore.dispose();
  }

  // 输入：恢复剪贴板能力（卸载内存剪贴板回到透传）后再点击同一个按钮。
  await liteBrowser.t_clipboard.t_unmock();
  await copy.click();
  // 预期 3：重试复制当前完整编号，失败状态记录的图标与列表一致。
  await expect.poll(() => i_clipboard(f), { message: '恢复剪贴板后重试应复制详情的完整单号' }).toBe(item.id);
  assert.equal(failureIcon, listIcon, '复制失败后仍应显示与需求列表一致的复制图标，方便识别并重试');
});
