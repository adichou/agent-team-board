import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openReqBoard, i_seedHold } from '../../lib/lite-board.mjs';
import { i_holdQuestion, i_SEL } from '../../lib/req-selectors.mjs';

const f_item = i_item(1, { status: 'in-progress', owner: 'codex' });
const f_valid = '甲'.repeat(1999) + '𠮷';

async function f_open(t) {
  const board = await i_openReqBoard(t, i_boardData({
    items: [f_item],
    seed: (fs) => i_seedHold(fs, f_item.id),
  }));
  const open = board.page.locator(`[data-hold-id="${f_item.id}"]`).locator(i_SEL.holdAnswerButton);
  await open.click();
  const input = board.page.locator(i_holdQuestion('q1'));
  await expect(input, 'q1 答复框应可编辑').toBeVisible();
  return {
    input,
    open,
    close: board.page.locator(i_SEL.holdPanelCancel),
    save: board.page.locator(i_SEL.holdPanelSave),
    message: board.page.locator(i_SEL.holdPanelMessage),
    read: () => board.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/holds/holds.json`),
  };
}

/**
 * 单号：REQ-20261217-011。
 * 场景：保存恰好 2000 字的决策答复。
 * 输入：q1 输入 1999 个汉字和 1 个扩展汉字，q2 留空，点击保存。
 * 预期：提示草稿已保存，q1 全文落盘，q2 仍未答。
 */
test('SC-01 保存恰好 2000 字的决策答复', async function testSaveExactAnswerLimit(t) {
  const panel = await f_open(t);
  assert.equal(JSON.parse(panel.read()).items[f_item.id].questions[0].answer, null, 'q1 初始未答');
  await panel.input.fill(f_valid);
  await panel.save.click();
  await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();
  assert.match(await panel.message.innerText(), /草稿已保存，尚缺 1 项/, '2000 字答复应完整保存为草稿');
  const [first, second] = JSON.parse(panel.read()).items[f_item.id].questions;
  assert.equal(first.answer, f_valid, '落盘答复应保留全文');
  assert.equal(second.answer, null, '未填写的 q2 应保持未答');
  await panel.close.click();
  await panel.open.click();
  await expect(panel.input, '重开面板应回显已保存的全文').toHaveValue(f_valid);
});

/**
 * 单号：REQ-20261217-011。
 * 场景：拒绝超过 2000 字的决策答复。
 * 输入：q1 输入 2001 字，点击保存。
 * 预期：提示上限为 2000 字，保留输入并允许重试，账本未改变。
 */
test('SC-02 拒绝超过 2000 字的决策答复', async function testRejectOverAnswerLimit(t) {
  const panel = await f_open(t);
  const before = panel.read();
  const overLimit = f_valid + '乙';
  await panel.input.fill(overLimit);
  await panel.save.click();
  await expect(panel.message, '保存后应显示反馈').not.toBeEmpty();
  assert.match(await panel.message.innerText(), /答复过长.*2000/, '拒绝时应说明实际可用的 2000 字上限');
  assert.equal(await panel.input.inputValue(), overLimit, '应保留原输入供修改');
  await expect(panel.save, '拒绝后应可重试').toBeEnabled();
  assert.equal(panel.read(), before, '拒绝保存时决策账本不应变化');
});
