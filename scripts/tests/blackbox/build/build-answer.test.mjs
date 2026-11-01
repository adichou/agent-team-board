// 版本 AI 完善（发布页「AI 完善」弹层）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：提示词复制与规范回答解析为可编辑草稿、重新解析
// 覆盖与非法回答保留、空名称校验、人工微调后应用持久化。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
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

/** 场景：AI 完善提示词复制含版本编号，规范回答解析为可编辑草稿；预览与关闭零保存；弹窗上段
 * 提供「去新建会话」入口（复制提示词后跳深链，未选项目/未检测到时禁用带说明）。单号 REQ-20261025-001（来源 build-edit-migration.mjs#answerParsingProducesEditableDraft）。 单号 REQ-20260913-006（来源 build-answer-edit-20260913-006.test.mjs）。 单号 BUG-20260913-005（来源 bug-build-session-entry-20260913-005.test.mjs）。 */
test('SC-BUILD-ANSWER-01 提示词复制与解析预览', async t => {
  // 输入：草稿版本 v1.0，打开 AI 完善
  const f = await openAnswer(t);
  // 预期 0：弹窗上段提供「去新建 Zcode / Codex 会话」入口（lite 世界未检测到会话，禁用态带说明）
  const entries = f.page.locator('#bldAnswerWrap [data-bld-new-session]');
  await expect(entries).toHaveCount(2);
  // 输入：复制提示词
  await f.page.locator('#bldCopyPrompt').click();
  // 预期 1：剪贴板包含版本编号
  await expect.poll(() => clipboard(f)).toContain(VERSION.id);
  // 输入：粘贴规范回答并解析
  await f.page.locator('.bld-answer-input').fill(ANSWER);
  await f.page.locator('#bldParseBtn').click();
  // 预期 2：名称/描述正确解析进可编辑草稿，应用可用
  await expect(f.page.locator('.bld-name-edit')).toHaveValue('v2.0 智能润色版');
  await expect(f.page.locator('.bld-desc-edit')).toHaveValue('综合本轮条目，支持回填前人工微调。');
  await expect(f.page.locator('#bldApplyBtn')).toBeEnabled();
  // 输入：关闭弹层
  await f.page.locator('#bldAnswerClose').click();
  // 预期 3：弹层收起，预览与关闭零保存请求
  await expect(f.page.locator('#bldAnswerWrap')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '预览和关闭不能保存');
});

/** 场景：重新解析覆盖手工预览；非法回答提示原因并保留原文、零保存。单号 REQ-20261025-001（来源 build-edit-migration.mjs#reparseOverwritesDraftAndFailurePreservesRawAnswer）。 单号 REQ-20260913-006（来源 build-answer-edit-20260913-006.test.mjs）。 */
test('SC-BUILD-ANSWER-02 重新解析与非法回答保留', async t => {
  // 输入：草稿版本；解析规范回答后手工改名称
  const f = await openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('未保存手改');
  // 输入：换一份新回答重新解析
  await f.page.locator('.bld-answer-input').fill('版本名称：最新名称\n版本描述：最新说明');
  await f.page.locator('#bldParseBtn').click();
  // 预期 1：新回答覆盖旧预览（含手工改动）
  await expect(f.page.locator('.bld-name-edit')).toHaveValue('最新名称');
  await expect(f.page.locator('.bld-desc-edit')).toHaveValue('最新说明');
  // 输入：粘贴未按约定格式的回答再解析
  await f.page.locator('.bld-answer-input').fill('未按约定格式回答');
  await f.page.locator('#bldParseBtn').click();
  // 预期 2：明确提示未解析到、原始文本保留、应用禁用
  await expect(f.page.locator('#bldAnswerWrap [role="alert"]')).toContainText('未解析到');
  await expect(f.page.locator('.bld-answer-input')).toHaveValue('未按约定格式回答');
  await expect(f.page.locator('#bldApplyBtn')).toBeDisabled();
  // 预期 3：非法回答零保存
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '非法回答不能保存');
});

/** 场景：解析预览名称清空禁止应用，重新填写恢复；编辑不提前落盘。单号 REQ-20261025-001（来源 build-edit-migration.mjs#emptyAnswerNameDoesNotSave）。 单号 REQ-20260913-006（来源 build-answer-edit-20260913-006.test.mjs）。 */
test('SC-BUILD-ANSWER-03 空名称禁止应用', async t => {
  // 输入：草稿版本；解析规范回答后清空预览名称
  const f = await openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('');
  // 预期 1：名称为空显示错误且应用禁用
  await expect(f.page.locator('#bldApplyBtn')).toBeDisabled();
  await expect(f.page.locator('.bld-name-err')).toBeVisible();
  // 输入：重新填写非空名称
  await f.page.locator('.bld-name-edit').fill('恢复非空');
  // 预期 2：应用恢复可用，版本文件未被提前写入
  await expect(f.page.locator('#bldApplyBtn')).toBeEnabled();
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id))), VERSION, '修改预览不能提前写入');
});

/** 场景：应用经人工微调的 AI 回答——保存一次、弹层收起、版本文件含微调内容。单号 REQ-20261025-001（来源 build-edit-migration.mjs#answerAppliesEditedAndUneditedValues）。 单号 REQ-20260913-006（来源 build-answer-edit-20260913-006.test.mjs）。 */
test('SC-BUILD-ANSWER-04 应用人工微调后的回答', async t => {
  // 输入：草稿版本；解析规范回答后人工修改名称与描述，点击应用
  const f = await openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('v2.0 人工微调');
  await f.page.locator('.bld-desc-edit').fill('人工补充说明');
  await f.page.locator('#bldApplyBtn').click();
  // 预期：弹层收起，真实版本文件包含人工微调值，恰一次保存
  await expect(f.page.locator('#bldAnswerWrap')).toHaveCount(0);
  const saved = JSON.parse(f.environment.fs.readTextFile(versionFile(VERSION.id)));
  assert.equal(saved.name, 'v2.0 人工微调', '应用应保存人工修订名称');
  assert.equal(saved.description, '人工补充说明', '应用应保存人工修订描述');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '一次应用只保存一次');
});
