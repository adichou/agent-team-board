// 版本 AI 完善（发布页「AI 完善」弹层）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：提示词复制与规范回答解析为可编辑草稿、重新解析
// 覆盖与非法回答保留、空名称校验、人工微调后应用持久化。用例注释格式：用例上方一行
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openBuild, i_selectVersion, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_clipboard } from '../../lib/lite-board.mjs';

const f_ANSWER = '版本名称：v2.0 智能润色版\n版本描述：\n综合本轮条目，支持回填前人工微调。';

async function f_openAnswer(t) {
  const f = await i_openBuild(t);
  await i_selectVersion(f);
  await f.page.locator(`[data-ver-answer="${i_VERSION.id}"]`).click();
  await expect(f.page.locator('#bldAnswerWrap'), "检查当前操作结果：f.page.locator('#bldAnswerWrap')").toBeVisible();
  return f;
}

/** 场景：AI 完善提示词复制含版本编号，规范回答解析为可编辑草稿；预览与关闭零保存；弹窗上段
 * 提供「去新建会话」入口（复制提示词后跳深链，未选项目/未检测到时禁用带说明）。单号 REQ-20261025-001（来源 build-edit-migration.mjs#answerParsingProducesEditableDraft）。 单号 REQ-20260913-006（来源 build-answer-edit-20260913-006.test.mjs）。 单号 BUG-20260913-005（来源 bug-build-session-entry-20260913-005.test.mjs）。 */
test('SC-BUILD-ANSWER-01 提示词复制与解析预览', async function test_SC_BUILD_ANSWER_01_提示词复制与解析预览(t) {
  // 输入：草稿版本 v1.0，打开 AI 完善
  const f = await f_openAnswer(t);
  // 预期 1：弹窗上段提供「去新建 Zcode / Codex 会话」入口（lite 世界未检测到会话，禁用态带说明）
  const entries = f.page.locator('#bldAnswerWrap [data-bld-new-session]');
  await expect(entries, "弹窗上段提供「去新建 Zcode / Codex 会话」入口（lite 世界未检测到会话，禁用态带说明）：entries").toHaveCount(2);
  // 输入：复制提示词
  await f.page.locator('#bldCopyPrompt').click();
  // 预期 2：剪贴板包含版本编号
  await expect.poll(() => i_clipboard(f), { message: "剪贴板包含版本编号：() => t_clipboard(f)" }).toContain(i_VERSION.id);
  // 输入：粘贴规范回答并解析
  await f.page.locator('.bld-answer-input').fill(f_ANSWER);
  await f.page.locator('#bldParseBtn').click();
  // 预期 3：名称/描述正确解析进可编辑草稿，应用可用
  await expect(f.page.locator('.bld-name-edit'), "名称/描述正确解析进可编辑草稿，应用可用：f.page.locator('.bld-name-edit')").toHaveValue('v2.0 智能润色版');
  await expect(f.page.locator('.bld-desc-edit'), "名称/描述正确解析进可编辑草稿，应用可用：f.page.locator('.bld-desc-edit')").toHaveValue('综合本轮条目，支持回填前人工微调。');
  await expect(f.page.locator('#bldApplyBtn'), "名称/描述正确解析进可编辑草稿，应用可用：f.page.locator('#bldApplyBtn')").toBeEnabled();
  // 输入：关闭弹层
  await f.page.locator('#bldAnswerClose').click();
  // 预期 4：弹层收起，预览与关闭零保存请求
  await expect(f.page.locator('#bldAnswerWrap'), "弹层收起，预览与关闭零保存请求：f.page.locator('#bldAnswerWrap')").toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '预览和关闭不能保存');
});

/** 场景：重新解析覆盖手工预览；非法回答提示原因并保留原文、零保存。单号 REQ-20261025-001（来源 build-edit-migration.mjs#reparseOverwritesDraftAndFailurePreservesRawAnswer）。 单号 REQ-20260913-006（来源 build-answer-edit-20260913-006.test.mjs）。 */
test('SC-BUILD-ANSWER-02 重新解析与非法回答保留', async function test_SC_BUILD_ANSWER_02_重新解析与非法回答保留(t) {
  // 输入：草稿版本；解析规范回答后手工改名称
  const f = await f_openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(f_ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('未保存手改');
  // 输入：换一份新回答重新解析
  await f.page.locator('.bld-answer-input').fill('版本名称：最新名称\n版本描述：最新说明');
  await f.page.locator('#bldParseBtn').click();
  // 预期 1：新回答覆盖旧预览（含手工改动）
  await expect(f.page.locator('.bld-name-edit'), "新回答覆盖旧预览（含手工改动）：f.page.locator('.bld-name-edit')").toHaveValue('最新名称');
  await expect(f.page.locator('.bld-desc-edit'), "新回答覆盖旧预览（含手工改动）：f.page.locator('.bld-desc-edit')").toHaveValue('最新说明');
  // 输入：粘贴未按约定格式的回答再解析
  await f.page.locator('.bld-answer-input').fill('未按约定格式回答');
  await f.page.locator('#bldParseBtn').click();
  // 预期 2：明确提示未解析到、原始文本保留、应用禁用
  await expect(f.page.locator('#bldAnswerWrap [role="alert"]'), "明确提示未解析到、原始文本保留、应用禁用：f.page.locator('#bldAnswerWrap [role=\"alert\"]')").toContainText('未解析到');
  await expect(f.page.locator('.bld-answer-input'), "明确提示未解析到、原始文本保留、应用禁用：f.page.locator('.bld-answer-input')").toHaveValue('未按约定格式回答');
  await expect(f.page.locator('#bldApplyBtn'), "明确提示未解析到、原始文本保留、应用禁用：f.page.locator('#bldApplyBtn')").toBeDisabled();
  // 预期 3：非法回答零保存
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '非法回答不能保存');
});

/** 场景：解析预览名称清空禁止应用，重新填写恢复；编辑不提前落盘。单号 REQ-20261025-001（来源 build-edit-migration.mjs#emptyAnswerNameDoesNotSave）。 单号 REQ-20260913-006（来源 build-answer-edit-20260913-006.test.mjs）。 */
test('SC-BUILD-ANSWER-03 空名称禁止应用', async function test_SC_BUILD_ANSWER_03_空名称禁止应用(t) {
  // 输入：草稿版本；解析规范回答后清空预览名称
  const f = await f_openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(f_ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('');
  // 预期 1：名称为空显示错误且应用禁用
  await expect(f.page.locator('#bldApplyBtn'), "名称为空显示错误且应用禁用：f.page.locator('#bldApplyBtn')").toBeDisabled();
  await expect(f.page.locator('.bld-name-err'), "名称为空显示错误且应用禁用：f.page.locator('.bld-name-err')").toBeVisible();
  // 输入：重新填写非空名称
  await f.page.locator('.bld-name-edit').fill('恢复非空');
  // 预期 2：应用恢复可用，版本文件未被提前写入
  await expect(f.page.locator('#bldApplyBtn'), "应用恢复可用，版本文件未被提前写入：f.page.locator('#bldApplyBtn')").toBeEnabled();
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))), i_VERSION, '修改预览不能提前写入');
});

/** 场景：应用经人工微调的 AI 回答——保存一次、弹层收起、版本文件含微调内容。单号 REQ-20261025-001（来源 build-edit-migration.mjs#answerAppliesEditedAndUneditedValues）。 单号 REQ-20260913-006（来源 build-answer-edit-20260913-006.test.mjs）。 */
test('SC-BUILD-ANSWER-04 应用人工微调后的回答', async function test_SC_BUILD_ANSWER_04_应用人工微调后的回答(t) {
  // 输入：草稿版本；解析规范回答后人工修改名称与描述，点击应用
  const f = await f_openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(f_ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('v2.0 人工微调');
  await f.page.locator('.bld-desc-edit').fill('人工补充说明');
  await f.page.locator('#bldApplyBtn').click();
  // 预期：弹层收起，真实版本文件包含人工微调值，恰一次保存
  await expect(f.page.locator('#bldAnswerWrap'), "弹层收起，真实版本文件包含人工微调值，恰一次保存：f.page.locator('#bldAnswerWrap')").toHaveCount(0);
  const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.equal(saved.name, 'v2.0 人工微调', '应用应保存人工修订名称');
  assert.equal(saved.description, '人工补充说明', '应用应保存人工修订描述');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '一次应用只保存一次');
});

/**
 * 场景：不做人工微调时，应用直接使用解析得到的名称与描述。
 * 输入：【文件】草稿 v1.0。【界面】粘贴规范回答、解析后直接应用。
 * 预期：真实请求与文件均为解析结果，弹层关闭，恰好保存一次。
 * 单号 REQ-20261031-004（来源 build-edit-migration.mjs#answerAppliesEditedAndUneditedValues）。
 */
test('SC-BUILD-ANSWER-05 直接应用未微调的解析值', async function test_SC_BUILD_ANSWER_05_直接应用未微调的解析值(t) {
  // 输入：【文件】草稿 v1.0。【界面】粘贴规范回答、解析后直接应用。
  const f = await f_openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(f_ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('#bldApplyBtn').click();
  await expect(f.page.locator('#bldAnswerWrap'), "SC-BUILD-ANSWER-05 直接应用未微调的解析值：f.page.locator('#bldAnswerWrap')").toHaveCount(0);
  const saves = f.requests('POST', '/api/build/version/save');
  assert.equal(saves.length, 1, '一次应用只发送一次保存');
  const payload = JSON.parse(saves[0].body);
  assert.equal(payload.name, 'v2.0 智能润色版', '请求名称应来自解析结果');
  assert.equal(payload.description, '综合本轮条目，支持回填前人工微调。', '请求描述应来自解析结果');
  const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.equal(saved.name, payload.name, '落盘名称应与实际提交一致');
  assert.equal(saved.description, payload.description, '落盘描述应与实际提交一致');
});

/**
 * 场景：应用失败保留原回答与人工微调，重试成功保存同一份内容。
 * 输入：【文件】草稿 v1.0；保存端点一次 503。【界面】解析回答、微调两字段、应用失败后重试。
 * 预期：失败不改版本文件，弹层和全部输入保留；重试真实保存，失败与成功各一次请求。
 * 单号 REQ-20261031-004（来源 build-edit-migration.mjs#answerFailurePreservesEditsAndRetries）。
 */
test('SC-BUILD-ANSWER-06 应用失败保留微调并重试', async function test_SC_BUILD_ANSWER_06_应用失败保留微调并重试(t) {
  // 输入：【文件】草稿 v1.0；保存端点一次 503。【界面】解析回答、微调两字段、应用失败后重试。
  const f = await f_openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(f_ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('失败保留的名称');
  await f.page.locator('.bld-desc-edit').fill('失败保留的描述');
  f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/save', status: 503, body: { error: '应用暂不可用' }, once: true });
  await f.page.locator('#bldApplyBtn').click();
  await expect(f.page.locator('#toast'), "SC-BUILD-ANSWER-06 应用失败保留微调并重试：f.page.locator('#toast')").toContainText('应用暂不可用');
  await expect(f.page.locator('.bld-answer-input'), "SC-BUILD-ANSWER-06 应用失败保留微调并重试：f.page.locator('.bld-answer-input')").toHaveValue(f_ANSWER);
  await expect(f.page.locator('.bld-name-edit'), "SC-BUILD-ANSWER-06 应用失败保留微调并重试：f.page.locator('.bld-name-edit')").toHaveValue('失败保留的名称');
  await expect(f.page.locator('.bld-desc-edit'), "SC-BUILD-ANSWER-06 应用失败保留微调并重试：f.page.locator('.bld-desc-edit')").toHaveValue('失败保留的描述');
  await expect(f.page.locator('#bldApplyBtn'), "SC-BUILD-ANSWER-06 应用失败保留微调并重试：f.page.locator('#bldApplyBtn')").toBeEnabled();
  assert.deepEqual(JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id))), i_VERSION, '失败不得改写版本文件');
  await f.page.locator('#bldApplyBtn').click();
  await expect(f.page.locator('#bldAnswerWrap'), "SC-BUILD-ANSWER-06 应用失败保留微调并重试：f.page.locator('#bldAnswerWrap')").toHaveCount(0);
  const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.equal(saved.name, '失败保留的名称', '重试应保存保留的名称');
  assert.equal(saved.description, '失败保留的描述', '重试应保存保留的描述');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 2, '失败和重试各发送一次保存');
});

/**
 * 场景：应用等待响应时，解析和应用均禁用，重复真实点击不多发请求。
 * 输入：【文件】草稿 v1.0；保存响应闸门挂起。【界面】解析回答、应用后点击禁用按钮。
 * 预期：弹层保留在途输入、全程一次保存；释放后真实完成且弹层关闭。
 * 单号 REQ-20261031-004（来源 build-edit-migration.mjs#answerApplyAndParseAreSingleFlight）。
 */
test('SC-BUILD-ANSWER-07 应用等待响应期间防重复', async function test_SC_BUILD_ANSWER_07_应用等待响应期间防重复(t) {
  // 输入：【文件】草稿 v1.0；保存响应闸门挂起。【界面】解析回答、应用后点击禁用按钮。
  const f = await f_openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(f_ANSWER);
  await f.page.locator('#bldParseBtn').click();
  const gate = Promise.withResolvers();
  const remove = f.environment.http.injectFault({ method: 'POST', path: '/api/build/version/save', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('#bldApplyBtn').click();
    await expect.poll(() => f.requests('POST', '/api/build/version/save').length, { message: "SC-BUILD-ANSWER-07 应用等待响应期间防重复：() => f.requests('POST', '/api/build/version/save').length" }).toBe(1);
    await expect(f.page.locator('#bldApplyBtn'), "SC-BUILD-ANSWER-07 应用等待响应期间防重复：f.page.locator('#bldApplyBtn')").toBeDisabled();
    await expect(f.page.locator('#bldParseBtn'), "SC-BUILD-ANSWER-07 应用等待响应期间防重复：f.page.locator('#bldParseBtn')").toBeDisabled();
    const box = await f.page.locator('#bldApplyBtn').boundingBox();
    assert.ok(box, '应用中的按钮应保持可见');
    await f.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '禁用按钮真实点击不得重复应用');
  } finally { gate.resolve(); remove(); }
  await expect(f.page.locator('#bldAnswerWrap'), "SC-BUILD-ANSWER-07 应用等待响应期间防重复：f.page.locator('#bldAnswerWrap')").toHaveCount(0);
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '完成后仍只有一次保存');
});

/**
 * 场景：复制提示词触发真实弹层重渲染时，回答原文与人工微调不丢失。
 * 输入：【文件】草稿 v1.0。【界面】解析回答并微调，点击复制提示词后重新解析。
 * 预期：复制后保留微调；显式重新解析才恢复原解析值，全程零保存请求。
 * 单号 REQ-20261031-004（来源 build-edit-migration.mjs#refreshDoesNotLoseEditedAnswer）。
 */
test('SC-BUILD-ANSWER-08 弹层重渲染保留微调', async function test_SC_BUILD_ANSWER_08_弹层重渲染保留微调(t) {
  // 输入：【文件】草稿 v1.0。【界面】解析回答并微调，点击复制提示词后重新解析。
  const f = await f_openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(f_ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('重渲染前的名称');
  await f.page.locator('.bld-desc-edit').fill('重渲染前的描述');
  await f.page.locator('#bldCopyPrompt').click();
  await expect.poll(() => i_clipboard(f), { message: "SC-BUILD-ANSWER-08 弹层重渲染保留微调：() => t_clipboard(f)" }).toContain(i_VERSION.id);
  await expect(f.page.locator('.bld-answer-input'), "SC-BUILD-ANSWER-08 弹层重渲染保留微调：f.page.locator('.bld-answer-input')").toHaveValue(f_ANSWER);
  await expect(f.page.locator('.bld-name-edit'), "SC-BUILD-ANSWER-08 弹层重渲染保留微调：f.page.locator('.bld-name-edit')").toHaveValue('重渲染前的名称');
  await expect(f.page.locator('.bld-desc-edit'), "SC-BUILD-ANSWER-08 弹层重渲染保留微调：f.page.locator('.bld-desc-edit')").toHaveValue('重渲染前的描述');
  await f.page.locator('#bldParseBtn').click();
  await expect(f.page.locator('.bld-name-edit'), "SC-BUILD-ANSWER-08 弹层重渲染保留微调：f.page.locator('.bld-name-edit')").toHaveValue('v2.0 智能润色版');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 0, '重渲染和重新解析不得自动保存');
});

/**
 * 场景：回答微调经历弹层重渲染后，应用仍保存当前微调内容。
 * 输入：【文件】草稿版本v1.0；【界面】解析回答，改名称/描述，复制提示词触发重渲染，再应用。
 * 预期：原回答和微调不丢，恰一次真实保存；版本文件包含微调而不是旧解析值。
 * 单号：REQ-20261031-004；来源build-edit-migration.mjs#refreshDoesNotLoseEditedAnswer。
 */
test('SC-BUILD-ANSWER-09 重渲染后应用微调', async function test_SC_BUILD_ANSWER_09_重渲染后应用微调(t) {
  // 输入：【文件】草稿版本v1.0；【界面】解析回答，改名称/描述，复制提示词触发重渲染，再应用。
  const f = await f_openAnswer(t);
  await f.page.locator('.bld-answer-input').fill(f_ANSWER);
  await f.page.locator('#bldParseBtn').click();
  await f.page.locator('.bld-name-edit').fill('后台刷新仍保留');
  await f.page.locator('.bld-desc-edit').fill('刷新后的微调说明');
  await f.page.locator('#bldCopyPrompt').click();
  await expect.poll(() => i_clipboard(f), { message: "SC-BUILD-ANSWER-09 重渲染后应用微调：() => t_clipboard(f)" }).toContain(i_VERSION.id);
  await expect(f.page.locator('.bld-answer-input'), "SC-BUILD-ANSWER-09 重渲染后应用微调：f.page.locator('.bld-answer-input')").toHaveValue(f_ANSWER);
  await expect(f.page.locator('.bld-name-edit'), "SC-BUILD-ANSWER-09 重渲染后应用微调：f.page.locator('.bld-name-edit')").toHaveValue('后台刷新仍保留');
  await f.page.locator('#bldApplyBtn').click();
  await expect(f.page.locator('#bldAnswerWrap'), "SC-BUILD-ANSWER-09 重渲染后应用微调：f.page.locator('#bldAnswerWrap')").toHaveCount(0);
  const saved = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.equal(saved.name, '后台刷新仍保留', '重渲染后应保存当前微调名称');
  assert.equal(saved.description, '刷新后的微调说明', '重渲染后应保存当前微调说明');
  assert.equal(f.requests('POST', '/api/build/version/save').length, 1, '重渲染不能产生额外保存');
});

/**
 * 场景：正式会话链接先完成复制再打开外部协议，复制在途重复点击只处理一次。
 * 输入：【文件】草稿版本及检测到的ChatGPT.app；【浏览器】剪贴板能力设释放闸门、CDP只读观察协议导航；【界面】连续点击新建Codex会话。
 * 预期：闸门前只复制一次且无导航；放行后剪贴板含版本号、恰一次外部导航，页面草稿与版本文件不被改写。
 * 单号：REQ-20261031-004；来源build-boundary-completion.mjs#buildSessionCopySingleFlight。
 */
test('SC-BUILD-ANSWER-10 会话复制先行与在途防重', async function test_SC_BUILD_ANSWER_10_会话复制先行与在途防重(t) {
  // 输入：【文件】草稿版本及检测到的ChatGPT.app；【浏览器】剪贴板能力设释放闸门、CDP只读观察协议导航；【界面】连续点击新建Codex会话。
  const f = await i_openBuild(t, { seed(fs) { fs.writeFileSync('/Applications/ChatGPT.app/board', '1'); } });
  await f.context.addInitScript(() => {
    if (!location.search.includes('clipboardGate=build')) return;
    const write = navigator.clipboard.writeText.bind(navigator.clipboard);
    window.clipboardBoundary = { writes: [], pending: [] };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText(text) {
      window.clipboardBoundary.writes.push(text);
      return new Promise(resolve => window.clipboardBoundary.pending.push(async () => { await write(text); resolve(); }));
    }, readText: navigator.clipboard.readText.bind(navigator.clipboard) } });
  });
  const url = new URL(f.page.url()); url.searchParams.set('clipboardGate', 'build');
  await f.page.goto(url.href);
  await i_selectVersion(f);
  await f.page.locator(`[data-ver-answer="${i_VERSION.id}"]`).click();
  await f.page.locator('.bld-answer-input').fill('会话打开时保留的原回答');
  const protocol = await f.context.newCDPSession(f.page), navigations = [];
  await protocol.send('Page.enable');
  protocol.on('Page.frameRequestedNavigation', event => { if (event.url.startsWith('codex:')) navigations.push(event.url); });
  const before = f.environment.fs.readTextFile(i_versionFile(i_VERSION.id));
  try {
    await f.page.locator('[data-bld-new-session="codex"]').click();
    await f.page.locator('[data-bld-new-session="codex"]').click();
    assert.equal(await f.page.evaluate(() => window.clipboardBoundary.writes.length), 1, '复制在途只写一次剪贴板');
    assert.equal(navigations.length, 0, '复制完成前不能请求外部会话');
    await f.page.evaluate(async () => { for (const release of window.clipboardBoundary.pending.splice(0)) await release(); });
    await expect.poll(() => i_clipboard(f), { message: "SC-BUILD-ANSWER-10 会话复制先行与在途防重：() => t_clipboard(f)" }).toContain(i_VERSION.id);
    await expect.poll(() => navigations.length, { message: "SC-BUILD-ANSWER-10 会话复制先行与在途防重：() => navigations.length" }).toBe(1);
    await expect(f.page.locator('.bld-answer-input'), "SC-BUILD-ANSWER-10 会话复制先行与在途防重：f.page.locator('.bld-answer-input')").toHaveValue('会话打开时保留的原回答');
    assert.equal(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)), before, '会话入口不能改写版本计划');
    assert.equal(f.requests('POST', /./).length, 0, '会话入口不能保存或创建版本');
  } finally { await protocol.detach(); }
});

/** 场景：AI 完善提示词静态前缀契约——「运行参数（」标记之前为稳定静态前缀：不同版本编号/
 * 名称/描述/关联条目的弹层提示词前缀逐字一致；版本号/名称/描述/条目编号只出现在运行参数区；
 * 回答格式约定（版本名称：<一行> / 版本描述：<可多行>）位于静态前缀。（req-20260921-006 T6：
 * parseAnswer 解析行为已由 SC-BUILD-ANSWER-01/02 承接）
 * 单号 REQ-20260921-006（来源 req-20260921-006.test.mjs）。 */
test('SC-BUILD-ANSWER-11 完善提示词静态前缀契约', async function test_SC_BUILD_ANSWER_11_完善提示词静态前缀契约(t) {
  const H = 'a'.repeat(40);
  const va = { ...i_VERSION, id: 'BLD-20261008-001', name: 'v1.0 首版', description: '首个版本说明', items: [{ itemId: 'REQ-20261001-001', commit: H, title: '甲需求', commits: [H] }] };
  const vb = { ...i_VERSION, id: 'BLD-20261008-002', name: '', description: '', items: [] };
  const f = await i_openBuild(t, { versions: [va, vb] });
  const prefixOf = (text) => {
    const i = text.indexOf('运行参数（');
    assert.ok(i > 0, '提示词应含「运行参数（」运行参数区标记');
    return text.slice(0, i);
  };
  // 输入：打开版本 A 的 AI 完善弹层读取提示词
  await i_selectVersion(f, va.id);
  await f.page.locator(`[data-ver-answer="${va.id}"]`).click();
  await expect(f.page.locator('#bldAnswerWrap'), "SC-BUILD-ANSWER-11 完善提示词静态前缀契约：f.page.locator('#bldAnswerWrap')").toBeVisible();
  const first = await f.page.locator('.bld-prompt-text').inputValue();
  const firstPrefix = prefixOf(first);
  const firstTail = first.slice(firstPrefix.length);
  // 预期 1：版本号/名称/描述/条目编号只在运行参数区
  for (const dyn of ['BLD-20261008-001', 'v1.0 首版', '首个版本说明', 'REQ-20261001-001']) {
    assert.ok(!firstPrefix.includes(dyn), `静态前缀不得含动态值「${dyn}」`);
  }
  for (const dyn of ['BLD-20261008-001', 'v1.0 首版', '首个版本说明', 'REQ-20261001-001']) {
    assert.ok(firstTail.includes(dyn), `运行参数区应绑定「${dyn}」`);
  }
  // 预期 2：回答格式约定位于静态前缀
  assert.ok(firstPrefix.includes('版本名称：<一行>'), '回答格式约定应在静态前缀');
  assert.ok(firstPrefix.includes('版本描述：<可多行>'), '回答格式约定应在静态前缀');
  // 输入：关闭后打开空版本 B 的完善弹层读取提示词
  await f.page.locator('#bldAnswerClose').click();
  await expect(f.page.locator('#bldAnswerWrap'), "回答格式约定位于静态前缀：f.page.locator('#bldAnswerWrap')").toHaveCount(0);
  await i_selectVersion(f, vb.id);
  await f.page.locator(`[data-ver-answer="${vb.id}"]`).click();
  await expect(f.page.locator('#bldAnswerWrap'), "回答格式约定位于静态前缀：f.page.locator('#bldAnswerWrap')").toBeVisible();
  const second = await f.page.locator('.bld-prompt-text').inputValue();
  // 预期 3：版本编号/名称/描述/关联条目不同而静态前缀逐字一致
  assert.notEqual(second, first, '不同版本的运行参数区应随版本变化');
  assert.equal(prefixOf(second), firstPrefix, '不同版本的静态前缀应逐字一致');
});
