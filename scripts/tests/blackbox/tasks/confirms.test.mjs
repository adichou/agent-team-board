// 任务确认面板（待人工确认：分析作答 / 开发补交核对）浏览器功能用例：真实页面与生产前后端，
// 环境边界使用 litenvi-node（lite 链）。覆盖面：问题展示与草稿合并、保持挂起只写说明、必答
// 校验、确认续跑与提示词复制复用、作答/详情/差异读取失败重试、响应闸门竞态（旧响应不释放新
// 忙态）、60 秒请求超时（lite-browser 信号 mock gate 触发，页面真实超时分支不变）。用例注释
// 格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { clipboard } from '../lite-board.mjs';
import { openConfirmation, confirmRecord, CONFIRM_ID } from './confirms-util.mjs';

/** 场景：分析确认表单展示必答/选答与推荐项，关闭重开回显一致，纯读取零写请求。单号 REQ-20261025-001（来源 confirms-flow.mjs#detailAnswerKeep）。 */
test('SC-CONFIRM-01 分析问题展示与重开', async t => {
  // 输入：已接受需求、暂停的分析批次和两问题确认记录（Q1 必答含推荐方案A，Q2 选答）
  const f = await openConfirmation(t);
  // 预期 1：必答计数与选答题展示正确，推荐项带标记
  await expect(f.page.locator('#confirmForm')).toContainText('必答未答 1');
  await expect(f.page.locator('#confirmForm')).toContainText('Q2 · 补充兼容要求（选答）');
  await expect(f.page.locator('.confirm-rec')).toHaveText('（推荐）');
  // 输入：关闭面板再重开
  await f.page.locator('#confirmPanelCancel').click();
  await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
  // 预期 2：重开回显一致
  await expect(f.page.locator('#confirmForm')).toContainText('必答未答 1');
  // 预期 3：纯读取不发送作答或确认请求
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).length, 0, '读取问题不自动保存答案');
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 0, '重开表单不自动确认');
});

/** 场景：分析草稿按「方案（补充：…）」格式合并归一并持久化，保存后仍保持挂起、重读回显。单号 REQ-20261025-001（来源 input-rule-completion.mjs#analysisAnswerMergeAndEmptyFiltering、confirm-lifecycle-migration.mjs#oldDraftCompletionDoesNotReleaseNewPanelBusy）。 */
test('SC-CONFIRM-02 分析草稿合并保存与重读', async t => {
  // 输入：Q1 必答的分析确认记录，选方案A + Q1 补充 + Q2 自由填写后保存草稿
  const f = await openConfirmation(t);
  await f.page.locator('input[name="cq-Q1"][value="方案 A"]').check();
  await f.page.locator('[data-cq="Q1"]').fill(' 兼容旧格式 ');
  await f.page.locator('[data-cq="Q2"]').fill(' 继续支持导入 ');
  await f.page.locator('#confirmDraftBtn').click();
  // 预期 1：草稿保存提示；记录仍 waiting（不解除队列阻塞）
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('草稿已保存');
  const saved = confirmRecord(f);
  assert.equal(saved.state, 'waiting', '保存草稿不能解除队列阻塞');
  // 预期 2：方案与补充分别归一并按格式合并
  assert.equal(saved.questions[0].answer, '方案 A（补充：兼容旧格式）', '方案与补充分别归一并合并');
  // 输入：关闭重开两次
  for (let i = 0; i < 2; i++) {
    await f.page.locator('#confirmPanelCancel').click();
    await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
    // 预期 3：重读回显保存值
    await expect(f.page.locator('[data-cq="Q1"]')).toHaveValue(saved.questions[0].answer);
  }
  // 预期 4：两次重读不重复保存，草稿不隐式继续
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).length, 1, '两次重读不能重复保存');
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 0, '保存草稿不能隐式继续');
});

/** 场景：保持挂起只提交处理说明，未保存答案不落盘、队列保持 waiting。单号 REQ-20261025-001（来源 confirms-completion.mjs#keepRetainsQueueAndSendsOnlyNote）。 */
test('SC-CONFIRM-03 保持挂起只提交说明', async t => {
  // 输入：等待确认的分析项，问题框输入（不保存）+ 说明后点击保持挂起
  const f = await openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('未保存答案');
  await f.page.locator('#confirmNote').fill('先保持挂起');
  await f.page.locator('#confirmKeepBtn').click();
  // 预期 1：保持挂起成功提示，请求只携带 note
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('已保持挂起');
  const calls = f.requests('POST', `/api/confirms/${CONFIRM_ID}/keep`);
  assert.equal(calls.length, 1, '保持挂起只写一次');
  assert.deepEqual(JSON.parse(calls[0].body), { note: '先保持挂起' }, '保持挂起不夹带表单答案');
  // 预期 2：队列保持 waiting，未保存答案不落盘
  assert.equal(confirmRecord(f).state, 'waiting', '保持挂起不续跑');
  assert.equal(confirmRecord(f).questions[0].answer, null, '未保存的问题答案不得落盘');
});

/** 场景：必答未答时前端阻止确认继续——明确提示、记录 waiting、零 continue 请求。单号 REQ-20261025-001（来源 confirm-lifecycle-migration.mjs#analysisSavesAnswersThenConfirmsAndCopiesResumeOnce）。 */
test('SC-CONFIRM-04 未答必答不能继续', async t => {
  // 输入：Q1 必答未答，直接点击确认并继续
  const f = await openConfirmation(t);
  await f.page.locator('#confirmContinueBtn').click();
  // 预期：必答提示可见、记录保持 waiting、前端拦截不发请求
  await expect(f.page.locator('#confirmPanelMsg')).toContainText(/必答|未答/);
  assert.equal(confirmRecord(f).state, 'waiting', '未答问题不能确认成功');
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 0, '前端应在未答时阻止确认');
});

/** 场景：分析确认先保存答案再继续，确认后复制续跑提示词；重新复制复用已读提示词且不再确认。单号 REQ-20261025-001（来源 confirm-lifecycle-migration.mjs#analysisSavesAnswersThenConfirmsAndCopiesResumeOnce、confirms-completion.mjs#resumePromptCopiesSameFetchedTextAndRecopyDoesNotRequest）。 */
test('SC-CONFIRM-05 分析确认与续跑提示词复用', async t => {
  // 输入：分析批次暂停于 Q1，填答案后确认并继续
  const f = await openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('采用方案A');
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：确认记录 confirmed、剪贴板取得续跑提示词（真实批次）
  await expect.poll(() => confirmRecord(f).state).toBe('confirmed');
  await expect.poll(() => clipboard(f)).toContain('/mock/project');
  // 预期 2：请求次序 answer 在前、continue 在后
  const writes = f.environment.http.requests.filter(r => r.method === 'POST' && r.path.startsWith(`/api/confirms/${CONFIRM_ID}/`));
  assert.deepEqual(writes.map(r => r.path), [`/api/confirms/${CONFIRM_ID}/answer`, `/api/confirms/${CONFIRM_ID}/continue`], '确认必须先保存答案再继续');
  const prompt = await clipboard(f);
  // 对齐轮询边界再取基线：页面 2s 轮询会读 /api/refine/current，若基线快照落在两轮之间，
  // 高负载下断言窗口拉长会让背景轮询落进窗口误判 +1；等一轮落定后再快照，点击与同步断言
  // 落在下一轮之前的窗口内（与后台读不再竞态）
  await expect.poll(() => f.requests('GET', '/api/refine/current').length).toBeGreaterThan(1);
  const reads = f.requests('GET', '/api/refine/current').length;
  // 输入：重新复制提示词
  await f.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ }).click();
  // 预期 3：复用已读提示词（零新读），剪贴板内容一致，不重复确认
  assert.equal(f.requests('GET', '/api/refine/current').length, reads, '重新复制复用已读提示词');
  await expect.poll(() => clipboard(f)).toBe(prompt);
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 1, '重新复制不能再确认');
});

/** 场景：作答保存失败保留表单输入并允许重试，第二次真实保存且不隐式继续。单号 REQ-20261025-001（来源 confirm-lifecycle-migration.mjs、confirms-completion.mjs）。 */
test('SC-CONFIRM-06 作答失败保留草稿重试', async t => {
  // 输入：分析确认项；answer 一次 503「作答保存失败」
  const f = await openConfirmation(t);
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/answer`, status: 503, body: { error: '作答保存失败' }, once: true });
  // 输入：填写回答后保存草稿
  await f.page.locator('[data-cq="Q1"]').fill('失败保留答案');
  await f.page.locator('#confirmDraftBtn').click();
  // 预期 1：失败文案可见、输入保留、按钮恢复
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('作答保存失败');
  await expect(f.page.locator('[data-cq="Q1"]')).toHaveValue('失败保留答案');
  await expect(f.page.locator('#confirmDraftBtn')).toBeEnabled();
  // 输入：再次保存
  await f.page.locator('#confirmDraftBtn').click();
  // 预期 2：重试真实落盘且不自动继续
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('草稿已保存');
  assert.equal(confirmRecord(f).questions[0].answer, '失败保留答案', '重试应保存用户保留的回答');
});

/** 场景：开发确认展示候选路径，保持挂起只写说明、不补交（Git 提交数不变）。单号 REQ-20261025-001（来源 confirms-flow.mjs#detailAnswerKeep、confirms-verify.mjs#verifyTaskRefreshesFingerprint）。 */
test('SC-CONFIRM-07 开发确认候选与保持挂起', async t => {
  // 输入：开发确认记录（四个未入库候选路径）；gitStatus 脚刻工作区视图——候选扫描
  // （confirmScopeForRun）以 porcelain 与预留快照差集归因候选路径，src/feature.js 相对
  // run.json 快照（.gitignore/package.json）为新增
  const f = await openConfirmation(t, 'develop', { gitStatus: ['?? .gitignore', '?? package.json', '?? src/feature.js'] });
  // 预期 1：真实候选文件可见
  await expect(f.page.locator('#confirmForm')).toContainText('src/feature.js');
  const before = f.environment.git.log();
  // 输入：填写说明后保持挂起
  await f.page.locator('#confirmNote').fill('稍后核对');
  await f.page.locator('#confirmKeepBtn').click();
  await expect(f.page.locator('#confirmPanelMsg')).toContainText('已保持挂起');
  // 预期 2：说明落盘、记录保持挂起、零补交提交
  assert.equal(confirmRecord(f).keepNote, '稍后核对', '保持挂起说明应落盘');
  assert.equal(confirmRecord(f).state, 'waiting', '记录应保持挂起');
  assert.deepEqual(f.environment.git.log(), before, '保持挂起不能补交');
});

/** 场景：单文件差异读取失败不冒充无差异，重试展示真实新文件内容，视图切换不重读。单号 REQ-20261025-001（来源 diff-view-rules.mjs#T3、T7a、T7b）。 */
test('SC-CONFIRM-08 差异失败重试与视图切换', async t => {
  // 输入：开发确认含未跟踪 src/feature.js（gitStatus 脚刻同 SC-CONFIRM-07：候选文件表
  // 含该路径才有「查看差异」入口）；diff 一次 503「差异暂不可读」
  const f = await openConfirmation(t, 'develop', { gitStatus: ['?? .gitignore', '?? package.json', '?? src/feature.js'] });
  await f.environment.http.injectFault({ method: 'GET', path: `/api/confirms/${CONFIRM_ID}/diff`, status: 503, body: { error: '差异暂不可读' }, once: true });
  // 输入：查看差异
  await f.page.locator('[data-confirm-diff="src/feature.js"]').click();
  // 预期 1：失败明确展示
  await expect(f.page.locator('#confirmDiffBox')).toContainText('差异暂不可读');
  // 输入：重试后切换并排/统一视图
  await f.page.locator('#confirmDiffRetry').click();
  // 预期 2：真实新文件全文展示（未跟踪文件按内容直读）
  await expect(f.page.locator('#confirmDiffBox')).toContainText('feature code v1');
  await f.page.locator('[data-dv-view="split"]').click();
  await expect(f.page.locator('[data-dv-view="split"]')).toHaveAttribute('aria-pressed', 'true');
  await f.page.locator('[data-dv-view="unified"]').click();
  await expect(f.page.locator('[data-dv-view="unified"]')).toHaveAttribute('aria-pressed', 'true');
  // 预期 3：失败与重试各读一次，视图切换不重读
  assert.equal(f.requests('GET', `/api/confirms/${CONFIRM_ID}/diff`).length, 2, '失败和重试各读一次，视图切换不重读');
});

/** 场景：确认详情读取失败表单不伪造，重试真实回显问题且零写请求。单号 REQ-20261025-001（来源 confirms-flow.mjs#detailAnswerKeep）。 */
test('SC-CONFIRM-09 详情读取失败重试', async t => {
  // 输入：分析确认记录；关闭面板后详情 GET 一次 503「确认详情不可读」再重开
  const f = await openConfirmation(t);
  await f.page.locator('#confirmPanelCancel').click();
  await f.environment.http.injectFault({ method: 'GET', path: `/api/confirms/${CONFIRM_ID}`, status: 503, body: { error: '确认详情不可读' }, once: true });
  await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
  // 预期 1：错误可见、表单隐藏（不伪造）
  await expect(f.page.locator('#confirmPanelError')).toContainText('确认详情不可读');
  await expect(f.page.locator('#confirmForm')).toBeHidden();
  // 输入：点击重试
  await f.page.locator('#confirmPanelErrorRetry').click();
  // 预期 2：问题真实回显，零写请求
  await expect(f.page.locator('#confirmForm')).toContainText('采用哪种存储方案');
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).length, 0, '详情重试不能保存作答');
});

/** 场景：关闭重开后的新保存不被旧响应释放忙态——旧响应迟到只落旧值，新响应完成才恢复。单号 REQ-20261025-001（来源 confirm-lifecycle-migration.mjs#oldDraftCompletionDoesNotReleaseNewPanelBusy）。 */
test('SC-CONFIRM-10 旧草稿响应不释放新面板忙态', async t => {
  // 输入：分析确认记录；两次作答 POST 分别用独立响应闸门挂起
  const f = await openConfirmation(t), first = Promise.withResolvers(), second = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/answer`, wait: first.promise, once: true });
  try {
    // 输入：保存旧回答（响应挂起），关闭重开面板后填新回答再保存（第二次挂起）
    await f.page.locator('[data-cq="Q1"]').fill('旧回答');
    await f.page.locator('#confirmDraftBtn').click();
    await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).length).toBe(1);
    await f.page.locator('#confirmPanelClose').click();
    await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
    await f.page.locator('[data-cq="Q1"]').fill('新回答');
    await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/answer`, wait: second.promise, once: true });
    await f.page.locator('#confirmDraftBtn').click();
    await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).length).toBe(2);
    // 输入：放行旧响应
    first.resolve();
    await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/answer`).filter(r => r.response).length).toBe(1);
    // 预期 1：新保存按钮保持禁用（busy 不被旧响应释放）、输入保持新回答
    await expect(f.page.locator('#confirmDraftBtn')).toBeDisabled();
    await expect(f.page.locator('[data-cq="Q1"]')).toHaveValue('新回答');
    // 输入：放行新响应
    second.resolve();
    // 预期 2：按钮恢复、最新回答最终落盘
    await expect(f.page.locator('#confirmDraftBtn')).toBeEnabled();
    assert.equal(confirmRecord(f).questions[0].answer, '新回答', '最新表单的回答应最终持久化');
  } finally { first.resolve(); second.resolve(); }
});

/** 场景：60 秒请求超时释放忙态并可重试，迟到响应不改写错误提示、不重复请求。超时时机经
 * lite-browser 信号 mock gate 模式手动触发——页面真实超时分支（AbortSignal.timeout 60 秒常量、
 * TimeoutError catch → 文案 → 恢复）不变，仅触发时机受控；文案「60 秒」来自
 * CONFIRM_REQ_TIMEOUT_MS 常量仍被断言覆盖。单号 REQ-20261025-001（来源 confirm-lifecycle-migration.mjs#actualSixtySecondTimeoutReleasesBusyAndMakesRetryPossible）。 */
test('SC-CONFIRM-11 六十秒超时释放忙态', async t => {
  // gate 模式下页面 timed signal 挂起不自行触发：响应闸门期间请求在途，超时由测试显式触发——
  // 用例秒级完成，不再真实等待 60 秒
  const f = await openConfirmation(t, 'analyze', { signalMock: { mode: 'gate' } }), gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/continue`, phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：填必答后确认并继续（响应被闸门挂起；gate mock 下超时信号不自行触发）
    await f.page.locator('[data-cq="Q1"]').fill('等待超时的回答');
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn')).toBeDisabled();
    // 等作答跳已落账、确认跳在途再触发：按钮禁用是点击同步置忙，answer 尚可能在途——
    // 过早触发会把 answer 的在途 signal 一并中止，错误走 answer catch 而非确认超时分支
    await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length).toBe(1);
    // 输入：触发页面 60 秒超时（signal mock 以 TimeoutError 中止在途 timed signal）
    await f.environment.signals.triggerSignalTimeout();
    // 预期 1：页面超时分支——明确提示（含 60 秒口径）且按钮恢复
    await expect(f.page.locator('#confirmPanelMsg')).toContainText(/请求超时.*60 秒.*可重试/);
    await expect(f.page.locator('#confirmContinueBtn')).toBeEnabled();
    // 预期 2：超时不自动重复确认
    assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 1, '超时不自动重复确认');
    // 输入：放行迟到响应
    gate.resolve();
    // 预期 3：lite 回环口径——页面超时已弃连，迟到回包随连接丢弃（账本无 response 记录）；
    // 断言只看错误提示不被改写、不触发重复确认
    await expect(f.page.locator('#confirmPanelMsg')).toContainText(/请求超时/);
    assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 1, '迟到响应不触发重复确认');
  } finally { gate.resolve(); }
});
