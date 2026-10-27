import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { clipboard } from '../utils.mjs';
import { openConfirmation, confirmRecord, CONFIRM_ID } from './confirms-util.mjs';

/**
 * 编号：SC-CONFIRM-01
 * 场景：分析确认表单展示必答、选答与推荐选项。
 * 输入：【文件】已接受需求、暂停的分析批次和两问题确认记录，Q1必答并含推荐方案A，Q2选答。【界面】任务→查看并确认→关闭再重开。
 * 预期：两问题与必答未答1正确；重开不变，纯读取不发送作答或确认请求。
 * 单号：REQ-20261025-001；来源：confirms-flow.mjs#detailAnswerKeep
 */
test('SC-CONFIRM-01 分析问题展示与重开', { timeout: 30_000 }, async t => {
  const f = await openConfirmation(t);
  await expect(f.page.locator('#confirmForm')).toContainText('必答未答 1');
  await expect(f.page.locator('#confirmForm')).toContainText('Q2 · 补充兼容要求（选答）');
  await expect(f.page.locator('.confirm-rec')).toHaveText('（推荐）');
  await f.page.locator('#confirmPanelCancel').click();
  await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
  await expect(f.page.locator('#confirmForm')).toContainText('必答未答 1');
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).length, 0, '读取问题不自动保存答案');
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 0, '重开表单不自动确认');
});

/**
 * 编号：SC-CONFIRM-02
 * 场景：分析草稿合并选择和补充，保存后仍保持挂起。
 * 输入：【文件】Q1必答的分析确认记录。【界面】选方案A、补充「兼容旧格式」、Q2填「继续支持导入」、保存草稿、关闭重开。
 * 预期：答案按格式合并并持久化，确认状态waiting；重开回显，不发continue。
 * 单号：REQ-20261025-001；来源：input-rule-completion.mjs#analysisAnswerMergeAndEmptyFiltering、confirm-lifecycle-migration.mjs#oldDraftCompletionDoesNotReleaseNewPanelBusy
 */
test('SC-CONFIRM-02 分析草稿合并保存与重读', { timeout: 30_000 }, async t => {
  const f = await openConfirmation(t);
  await f.page.locator('input[name="cq-Q1"][value="方案 A"]').check();
  await f.page.locator('[data-cq="Q1"]').fill(' 兼容旧格式 ');
  await f.page.locator('[data-cq="Q2"]').fill(' 继续支持导入 ');
  await f.page.locator('#confirmDraftBtn').click();
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('草稿已保存');
  const saved = confirmRecord(f);
  assert.equal(saved.state, 'waiting', '保存草稿不能解除队列阻塞');
  assert.equal(saved.questions[0].answer, '方案 A（补充：兼容旧格式）', '方案与补充分别归一并合并');
  for (let i = 0; i < 2; i++) {
    await f.page.locator('#confirmPanelCancel').click();
    await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
    await expect(f.page.locator('[data-cq="Q1"]')).toHaveValue(saved.questions[0].answer);
  }
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).length, 1, '两次重读不能重复保存');
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 0, '保存草稿不能隐式继续');
});

/**
 * 编号：SC-CONFIRM-03
 * 场景：保持挂起只保存处理说明。
 * 输入：【文件】等待确认的分析项。【界面】问题框输入未保存答案、说明填「先保持挂起」、点击保持挂起。
 * 预期：请求只携带note，答案仍未保存、队列继续waiting；重读说明保留。
 * 单号：REQ-20261025-001；来源：confirms-completion.mjs#keepRetainsQueueAndSendsOnlyNote
 */
test('SC-CONFIRM-03 保持挂起只提交说明', { timeout: 30_000 }, async t => {
  const f = await openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('未保存答案');
  await f.page.locator('#confirmNote').fill('先保持挂起');
  await f.page.locator('#confirmKeepBtn').click();
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('已保持挂起');
  const calls = f.requests('POST', `/api/confirms/${CONFIRM_ID}/keep`);
  assert.equal(calls.length, 1, '保持挂起只写一次');
  assert.deepEqual(JSON.parse(calls[0].body), { note: '先保持挂起' }, '保持挂起不夹带表单答案');
  assert.equal(confirmRecord(f).state, 'waiting', '保持挂起不续跑');
  assert.equal(confirmRecord(f).questions[0].answer, null, '未保存的问题答案不得落盘');
});

/**
 * 编号：SC-CONFIRM-04
 * 场景：必答项未回答不能确认继续。
 * 输入：【文件】Q1必答未答。【界面】点击确认并继续。
 * 预期：明确提示必答未答，记录保持waiting，无成功提示或续跑剪贴板。
 * 单号：REQ-20261025-001；来源：confirm-lifecycle-migration.mjs#analysisSavesAnswersThenConfirmsAndCopiesResumeOnce
 */
test('SC-CONFIRM-04 未答必答不能继续', { timeout: 30_000 }, async t => {
  const f = await openConfirmation(t);
  await f.page.locator('#confirmContinueBtn').click();
  await expect(f.page.locator('#confirmPanelMsg')).toContainText(/必答|未答/);
  assert.equal(confirmRecord(f).state, 'waiting', '未答问题不能确认成功');
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 0, '前端应在未答时阻止确认');
});

/**
 * 编号：SC-CONFIRM-05
 * 场景：分析确认先保存答案，再继续并复制续跑提示词。
 * 输入：【文件】分析批次暂停于Q1。【界面】Q1回答「采用方案A」、确认并继续、重新复制提示词。
 * 预期：answer先于continue，确认记录confirmed，续跑提示词来自真实批次；重复制不再确认。
 * 单号：REQ-20261025-001；来源：confirm-lifecycle-migration.mjs#analysisSavesAnswersThenConfirmsAndCopiesResumeOnce、confirms-completion.mjs#resumePromptCopiesSameFetchedTextAndRecopyDoesNotRequest
 */
test('SC-CONFIRM-05 分析确认与续跑提示词复用', { timeout: 30_000 }, async t => {
  const f = await openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('采用方案A');
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => confirmRecord(f).state).toBe('confirmed');
  await expect.poll(() => clipboard(f)).toContain('/mock/project');
  const writes = f.environment.http.requests.filter(r => r.method === 'POST' && r.path.startsWith(`/api/confirms/${CONFIRM_ID}/`));
  assert.deepEqual(writes.map(r => r.path), [`/api/confirms/${CONFIRM_ID}/answer`, `/api/confirms/${CONFIRM_ID}/continue`], '确认必须先保存答案再继续');
  const prompt = await clipboard(f);
  // 对齐轮询边界再取基线：页面 2s 轮询会读 /api/refine/current，若基线快照落在两轮之间，
  // 高负载下断言窗口拉长会让背景轮询落进窗口误判 +1；等一轮落定后再快照，点击与同步断言
  // 落在下一轮之前的窗口内（与后台读不再竞态）
  await expect.poll(() => f.requests('GET', '/api/refine/current').length).toBeGreaterThan(1);
  const reads = f.requests('GET', '/api/refine/current').length;
  await f.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ }).click();
  assert.equal(f.requests('GET', '/api/refine/current').length, reads, '重新复制复用已读提示词');
  await expect.poll(() => clipboard(f)).toBe(prompt);
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 1, '重新复制不能再确认');
});

/**
 * 编号：SC-CONFIRM-06
 * 场景：作答保存失败保留表单并允许重试。
 * 输入：【文件】分析确认项；answer一次503「作答保存失败」。【界面】输入回答并保存草稿两次。
 * 预期：错误明确、输入保留、按钮恢复；第二次实际保存，不自动继续。
 * 单号：REQ-20261025-001；来源：confirm-lifecycle-migration.mjs、confirms-completion.mjs
 */
test('SC-CONFIRM-06 作答失败保留草稿重试', { timeout: 30_000 }, async t => {
  const f = await openConfirmation(t);
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/answer`, status: 503, body: { error: '作答保存失败' }, once: true });
  await f.page.locator('[data-cq="Q1"]').fill('失败保留答案');
  await f.page.locator('#confirmDraftBtn').click();
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('作答保存失败');
  await expect(f.page.locator('[data-cq="Q1"]')).toHaveValue('失败保留答案');
  await expect(f.page.locator('#confirmDraftBtn')).toBeEnabled();
  await f.page.locator('#confirmDraftBtn').click();
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('草稿已保存');
  assert.equal(confirmRecord(f).questions[0].answer, '失败保留答案', '重试应保存用户保留的回答');
});

/**
 * 编号：SC-CONFIRM-07
 * 场景：开发挂起显示候选路径与说明，保持挂起不补交。
 * 输入：【文件】四个未入库候选路径的开发确认记录。【界面】打开确认、填写说明、保持挂起。
 * 预期：真实候选文件可见，说明持久化，Git提交数不变。
 * 单号：REQ-20261025-001；来源：confirms-flow.mjs#detailAnswerKeep、confirms-verify.mjs#verifyTaskRefreshesFingerprint
 */
test('SC-CONFIRM-07 开发确认候选与保持挂起', { timeout: 30_000 }, async t => {
  const f = await openConfirmation(t, 'develop');
  await expect(f.page.locator('#confirmForm')).toContainText('src/feature.js');
  const before = f.environment.git.log();
  await f.page.locator('#confirmNote').fill('稍后核对');
  await f.page.locator('#confirmKeepBtn').click();
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('已保持挂起');
  assert.equal(confirmRecord(f).keepNote, '稍后核对', '保持挂起说明应落盘');
  assert.equal(confirmRecord(f).state, 'waiting', '记录应保持挂起');
  assert.deepEqual(f.environment.git.log(), before, '保持挂起不能补交');
});

/**
 * 编号：SC-CONFIRM-08
 * 场景：真实Git差异读取失败、重试与统一/并排切换。
 * 输入：【文件】开发确认含未跟踪src/feature.js，diff一次503「差异暂不可读」。【界面】查看差异、重试、切并排再统一。
 * 预期：失败不冒充无差异；重试展示真实新文件与源码，切换不重复读取。
 * 单号：REQ-20261025-001；来源：diff-view-rules.mjs#T3、T7a、T7b
 */
test('SC-CONFIRM-08 差异失败重试与视图切换', { timeout: 30_000 }, async t => {
  const f = await openConfirmation(t, 'develop');
  await f.environment.http.injectFault({ method: 'GET', path: `/api/confirms/${CONFIRM_ID}/diff`, status: 503, body: { error: '差异暂不可读' }, once: true });
  await f.page.locator('[data-confirm-diff="src/feature.js"]').click();
  await expect(f.page.locator('#confirmDiffBox')).toContainText('差异暂不可读');
  await f.page.locator('#confirmDiffRetry').click();
  await expect(f.page.locator('#confirmDiffBox')).toContainText('feature code v1');
  await f.page.locator('[data-dv-view="split"]').click();
  await expect(f.page.locator('[data-dv-view="split"]')).toHaveAttribute('aria-pressed', 'true');
  await f.page.locator('[data-dv-view="unified"]').click();
  await expect(f.page.locator('[data-dv-view="unified"]')).toHaveAttribute('aria-pressed', 'true');
  assert.equal(f.requests('GET', `/api/confirms/${CONFIRM_ID}/diff`).length, 2, '失败和重试各读一次，视图切换不重读');
});

/**
 * 编号：SC-CONFIRM-09
 * 场景：确认详情读取失败后重试。
 * 输入：【文件】分析确认记录；详情GET一次503「确认详情不可读」。【界面】关闭后重开失败，再点击重试。
 * 预期：错误可见、表单不伪造；重试真实回显问题，没有写操作。
 * 单号：REQ-20261025-001；来源：confirms-flow.mjs#detailAnswerKeep
 */
test('SC-CONFIRM-09 详情读取失败重试', { timeout: 30_000 }, async t => {
  const f = await openConfirmation(t);
  await f.page.locator('#confirmPanelCancel').click();
  await f.environment.http.injectFault({ method: 'GET', path: `/api/confirms/${CONFIRM_ID}`, status: 503, body: { error: '确认详情不可读' }, once: true });
  await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
  await expect(f.page.locator('#confirmPanelError')).toContainText('确认详情不可读');
  await expect(f.page.locator('#confirmForm')).toBeHidden();
  await f.page.locator('#confirmPanelErrorRetry').click();
  await expect(f.page.locator('#confirmForm')).toContainText('采用哪种存储方案');
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).length, 0, '详情重试不能保存作答');
});

/**
 * 编号：SC-CONFIRM-10
 * 场景：关闭重开后的新保存不被旧响应释放忙态。
 * 输入：【文件】分析确认记录；两次作答POST分别使用独立响应闸门。【界面】保存旧回答、关闭重开、保存新回答，依次释放旧与新响应。
 * 预期：旧响应不解禁新保存按钮；新响应完成后新回答落盘、按钮恢复。
 * 单号：REQ-20261025-001；来源：confirm-lifecycle-migration.mjs#oldDraftCompletionDoesNotReleaseNewPanelBusy
 */
test('SC-CONFIRM-10 旧草稿响应不释放新面板忙态', { timeout: 30_000 }, async t => {
  const f = await openConfirmation(t), first = Promise.withResolvers(), second = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/answer`, wait: first.promise, once: true });
  try {
    await f.page.locator('[data-cq="Q1"]').fill('旧回答');
    await f.page.locator('#confirmDraftBtn').click();
    await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).length).toBe(1);
    await f.page.locator('#confirmPanelClose').click();
    await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
    await f.page.locator('[data-cq="Q1"]').fill('新回答');
    await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/answer`, wait: second.promise, once: true });
    await f.page.locator('#confirmDraftBtn').click();
    await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).length).toBe(2);
    first.resolve();
    await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).filter(r => r.response).length).toBe(1);
    await expect(f.page.locator('#confirmDraftBtn')).toBeDisabled();
    await expect(f.page.locator('[data-cq="Q1"]')).toHaveValue('新回答');
    second.resolve();
    await expect(f.page.locator('#confirmDraftBtn')).toBeEnabled();
    assert.equal(confirmRecord(f).questions[0].answer, '新回答', '最新表单的回答应最终持久化');
  } finally { first.resolve(); second.resolve(); }
});

/**
 * 编号：SC-CONFIRM-11
 * 场景：真实浏览器六十秒请求超时后释放确认按钮。
 * 输入：【文件】分析确认记录。【界面】填必答问题，continue响应闸门保持60秒，等待页面超时，再放行迟到响应。
 * 预期：页面显示60秒超时与可重试，按钮恢复；旧响应不改变错误提示，不重复继续请求。
 * 单号：REQ-20261025-001；来源：confirm-lifecycle-migration.mjs#actualSixtySecondTimeoutReleasesBusyAndMakesRetryPossible
 */
test('SC-CONFIRM-11 六十秒超时释放忙态', { timeout: 80_000 }, async t => {
  // process 后端 + 抬高 IPC 预算：60 秒级闸门挂起期间页面请求在途，10s 默认预算会先超时
  const f = await openConfirmation(t, 'analyze', { backend: 'process', timeoutMs: 90_000 }), gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/continue`, phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('[data-cq="Q1"]').fill('等待超时的回答');
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn')).toBeDisabled();
    await expect(f.page.locator('#confirmPanelMsg')).toContainText(/请求超时.*60 秒.*可重试/, { timeout: 67_000 });
    await expect(f.page.locator('#confirmContinueBtn')).toBeEnabled();
    assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 1, '超时不自动重复确认');
    gate.resolve();
    await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).filter(r => r.response).length).toBe(1);
    await expect(f.page.locator('#confirmPanelMsg')).toContainText(/请求超时/);
  } finally { gate.resolve(); }
});
