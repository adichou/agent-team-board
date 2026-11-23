import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_boardData, i_item, i_openReqBoard, i_seedHold } from '../../lib/lite-board.mjs';
import { i_holdQuestion, i_SEL } from '../../lib/req-selectors.mjs';

/**
 * 场景：挂起作答保存中从受阻卡重新打开面板，旧响应不能释放新保存的忙态。
 * 输入：【文件】一条开发中需求及两项未答决策；【界面】输入第一版答复并保存，响应在途时再点受阻卡的作答入口，输入第二版并保存；【网络】分别挂起两次保存响应，先释放旧响应。
 * 预期：再次打开后可发起第二次保存；旧响应返回时第二次保存仍在途，按钮保持禁用且不显示旧反馈；新响应完成后保存第二版答复，无隐式复工。
 * 单号：REQ-20261031-004、BUG-20261102-004；来源 holds-completion.mjs#lateSaveCannotReleaseNewPanelBusy。
 */
test('SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态', async function test_SC_REQ_HOLD_10_再次打开后旧保存不释放新保存忙态(t) {
  // 输入：【文件】一条开发中需求及两项未答决策；【界面】输入第一版答复并保存，响应在途时再点受阻卡的作答入口，输入第二版并保存；【网络】分别挂起两次保存响应，先释放旧响应。
  const held = i_item(1, { status: 'in-progress', owner: 'codex' });
  const f = await i_openReqBoard(t, i_boardData({ items: [held], seed: fs => i_seedHold(fs, held.id) }));
  const card = f.page.locator(`[data-hold-id="${held.id}"]`);
  const endpoint = `/api/hold/${held.id}/answer`;
  const old = Promise.withResolvers(), current = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: endpoint, phase: 'response', wait: old.promise, once: true });
  try {
    await card.locator(i_SEL.holdAnswerButton).click();
    await f.page.locator(i_holdQuestion('q1')).fill('第一版答复');
    await f.page.locator(i_SEL.holdPanelSave).click();
    await expect.poll(() => f.requests('POST', endpoint).length, { message: "SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态：() => f.requests('POST', endpoint).length" }).toBe(1);
    await expect(f.page.locator(i_SEL.holdPanelSave), "SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态：f.page.locator(t_SEL.holdPanelSave)").toBeDisabled();

    await card.locator(i_SEL.holdAnswerButton).click();
    await expect(f.page.locator(i_SEL.holdPanelSave), "SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态：f.page.locator(t_SEL.holdPanelSave)").toBeEnabled();
    await f.page.locator(i_holdQuestion('q1')).fill('第二版答复');
    await f.environment.http.injectFault({ method: 'POST', path: endpoint, phase: 'response', wait: current.promise, once: true });
    await f.page.locator(i_SEL.holdPanelSave).click();
    await expect.poll(() => f.requests('POST', endpoint).length, { message: "SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态：() => f.requests('POST', endpoint).length" }).toBe(2);
    await expect(f.page.locator(i_SEL.holdPanelSave), "SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态：f.page.locator(t_SEL.holdPanelSave)").toBeDisabled();

    old.resolve();
    await expect.poll(() => f.requests('POST', endpoint).filter(r => r.response).length, { message: "SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态：() => f.requests('POST', endpoint).filter(r => r.response).length" }).toBe(1);
    await expect(f.page.locator(i_SEL.holdPanelSave), "SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态：f.page.locator(t_SEL.holdPanelSave)").toBeDisabled();
    await expect(f.page.locator(i_SEL.holdPanelMessage), "SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态：f.page.locator(t_SEL.holdPanelMessage)").not.toContainText('草稿已保存');
    await expect(f.page.locator(i_holdQuestion('q1')), "SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态：f.page.locator(t_holdQuestion('q1'))").toHaveValue('第二版答复');

    current.resolve();
    await expect(f.page.locator(i_SEL.holdPanelSave), "SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态：f.page.locator(t_SEL.holdPanelSave)").toBeEnabled();
    await expect(f.page.locator(i_SEL.holdPanelMessage), "SC-REQ-HOLD-10 再次打开后旧保存不释放新保存忙态：f.page.locator(t_SEL.holdPanelMessage)").toContainText('草稿已保存');
    assert.equal(f.requests('POST', `/api/hold/${held.id}/resume`).length, 0, '保存答复不能隐式复工');
    assert.equal(JSON.parse(f.requests('POST', endpoint)[1].body).answers[0].text, '第二版答复', '第二次保存应发送新答复');
  } finally { old.resolve(); current.resolve(); }
});
