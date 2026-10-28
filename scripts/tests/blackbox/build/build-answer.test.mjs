import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBuild, selectVersion, VERSION, versionFile } from './lite-build-util.mjs';
import { clipboard } from '../lite-board.mjs';

const ANSWER = '版本名称：v2.0 智能润色版\n版本描述：\n综合本轮条目，支持回填前人工微调。';

async function openAnswer(t) {
  const f = await openBuild(t);
  await selectVersion(f);
  await f.page.locator(`[data-ver-answer="${VERSION.id}"]`).click();
  await expect(f.page.locator('#bldAnswerWrap')).toBeVisible();
  return f;
}

/**
 * 编号：SC-BUILD-ANSWER-01
 * 场景：AI 完善提示词复制和解析为可编辑草稿。
 * 输入：【文件】草稿版本 v1.0。【界面】打开 AI 完善、复制提示词、粘贴规范回答、解析。
 * 预期：剪贴板包含版本编号；名称描述正确解析，尚无写请求；关闭不保存。
 * 单号：REQ-20261025-001；来源：build-edit-migration.mjs#answerParsingProducesEditableDraft
 */
test('SC-BUILD-ANSWER-01 提示词复制与解析预览', { timeout: 30_000 }, async t => {
  const f = await openAnswer(t);
  await f.page.locator('#bldCopyPrompt').click();
  await expect.poll(() => clipboard(f)).toContain(VERSION.id);
  await f.page.locator('.bld-answer-input').fill(ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await expect(f.page.locator('.bld-name-edit')).toHaveValue('v2.0 智能润色版');
  await expect(f.page.locator('.bld-desc-edit')).toHaveValue('综合本轮条目，支持回填前人工微调。');
  await expect(f.page.locator('#bldApplyBtn')).toBeEnabled();
  await f.page.locator('#bldAnswerClose').click();
  await expect(f.page.locator('#bldAnswerWrap')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '预览和关闭不能保存');
});

/**
 * 编号：SC-BUILD-ANSWER-02
 * 场景：重新解析覆盖手工预览，非法回答保留原始文本。
 * 输入：【文件】草稿版本。【界面】解析规范回答、修改名称、换新回答解析、再输入非法回答解析。
 * 预期：新回答覆盖旧预览；非法回答提示原因并保留原文、不发送保存。
 * 单号：REQ-20261025-001；来源：build-edit-migration.mjs#reparseOverwritesDraftAndFailurePreservesRawAnswer
 */
test('SC-BUILD-ANSWER-02 重新解析与非法回答保留', { timeout: 30_000 }, async t => {
  const f = await openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('未保存手改');
  await f.page.locator('.bld-answer-input').fill('版本名称：最新名称\n版本描述：最新说明');
  await f.page.locator('#bldParseBtn').click();
  await expect(f.page.locator('.bld-name-edit')).toHaveValue('最新名称');
  await expect(f.page.locator('.bld-desc-edit')).toHaveValue('最新说明');
  await f.page.locator('.bld-answer-input').fill('未按约定格式回答');
  await f.page.locator('#bldParseBtn').click();
  await expect(f.page.locator('#bldAnswerWrap [role="alert"]')).toContainText('未解析到');
  await expect(f.page.locator('.bld-answer-input')).toHaveValue('未按约定格式回答');
  await expect(f.page.locator('#bldApplyBtn')).toBeDisabled();
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '非法回答不能保存');
});

/**
 * 编号：SC-BUILD-ANSWER-03
 * 场景：解析预览名称清空后禁止应用，重新填写恢复。
 * 输入：【文件】草稿版本。【界面】解析规范回答、清空预览名称、再填「恢复非空」。
 * 预期：名称为空显示错误且应用禁用，恢复后启用；编辑不提前落盘。
 * 单号：REQ-20261025-001；来源：build-edit-migration.mjs#emptyAnswerNameDoesNotSave
 */
test('SC-BUILD-ANSWER-03 空名称禁止应用', { timeout: 30_000 }, async t => {
  const f = await openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('');
  await expect(f.page.locator('#bldApplyBtn')).toBeDisabled();
  await expect(f.page.locator('.bld-name-err')).toBeVisible();
  await f.page.locator('.bld-name-edit').fill('恢复非空');
  await expect(f.page.locator('#bldApplyBtn')).toBeEnabled();
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))), VERSION, '修改预览不能提前写入');
});

/**
 * 编号：SC-BUILD-ANSWER-04
 * 场景：应用经人工微调的 AI 回答并持久化。
 * 输入：【文件】草稿版本。【界面】解析规范回答、修改两字段、点击应用。
 * 预期：保存一次并关闭弹窗，真实版本文件包含人工微调内容。
 * 单号：REQ-20261025-001；来源：build-edit-migration.mjs#answerAppliesEditedAndUneditedValues
 */
test('SC-BUILD-ANSWER-04 应用人工微调后的回答', { timeout: 30_000 }, async t => {
  const f = await openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('v2.0 人工微调');
  await f.page.locator('.bld-desc-edit').fill('人工补充说明');
  await f.page.locator('#bldApplyBtn').click();
  await expect(f.page.locator('#bldAnswerWrap')).toHaveCount(0);
  const saved = JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id)));
  assert.equal(saved.name, 'v2.0 人工微调', '应用应保存人工修订名称');
  assert.equal(saved.description, '人工补充说明', '应用应保存人工修订描述');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '一次应用只保存一次');
});
