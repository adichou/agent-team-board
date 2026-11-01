import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { clipboard, BOARD_ROOT } from '../lite-board.mjs';
import { openConfirmation, confirmRecord, CONFIRM_ID } from './confirms-util.mjs';

/** 场景：分析确认表单展示必答/选答与推荐项，关闭重开回显一致，纯读取零写请求。单号 REQ-20261025-001（来源 confirms-flow.mjs#detailAnswerKeep）。 单号 BUG-20260915-001（来源 bug-confirm-panel-open-20260915-001.test.mjs）。 */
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

/** 场景：必答未答时前端阻止确认继续——明确提示、记录 waiting、零 continue 请求（分析侧挂起声明后队列暂停、必答不自动视为已答）。单号 REQ-20261025-001（来源 confirm-lifecycle-migration.mjs#analysisSavesAnswersThenConfirmsAndCopiesResumeOnce）。 单号 REQ-20260914-001（来源 confirm-analyze-20260914-001.test.mjs）。 */
test('SC-CONFIRM-04 未答必答不能继续', async t => {
  // 输入：Q1 必答未答，直接点击确认并继续
  const f = await openConfirmation(t);
  await f.page.locator('#confirmContinueBtn').click();
  // 预期：必答提示可见、记录保持 waiting、前端拦截不发请求
  await expect(f.page.locator('#confirmPanelMsg')).toContainText(/必答|未答/);
  assert.equal(confirmRecord(f).state, 'waiting', '未答问题不能确认成功');
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 0, '前端应在未答时阻止确认');
});

/** 场景：分析确认先保存答案再继续，确认后复制续跑提示词；重新复制复用已读提示词且不再确认。单号 REQ-20261025-001（来源 confirm-lifecycle-migration.mjs#analysisSavesAnswersThenConfirmsAndCopiesResumeOnce、confirms-completion.mjs#resumePromptCopiesSameFetchedTextAndRecopyDoesNotRequest）。 单号 BUG-20260920-003（来源 bug-20260920-003.test.mjs）。 */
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

/** 场景：开发确认展示候选路径与归属分组（归属待确认组带批量计入/排除），三动作按钮带场景说明
 * 与可见指引行，保持挂起只写说明、不补交（Git 提交数不变）。单号 REQ-20261025-001（来源 confirms-flow.mjs#detailAnswerKeep、confirms-verify.mjs#verifyTaskRefreshesFingerprint）。 单号 REQ-20260914-001（来源 confirm-block-20260914-001.test.mjs）。 单号 BUG-20260915-005（来源 bug-confirm-btn-guide-20260915-005.test.mjs）。 单号 BUG-20260915-003（来源 bug-confirm-panel-scope-20260915-003.test.mjs）。 单号 BUG-20260917-003（来源 bug-20260917-003.test.mjs）。 */
test('SC-CONFIRM-07 开发确认候选与保持挂起', async t => {
  // 输入：开发确认记录（四个未入库候选路径）；gitStatus 脚刻工作区视图——候选扫描
  // （confirmScopeForRun）以 porcelain 与预留快照差集归因候选路径，src/feature.js 相对
  // run.json 快照（.gitignore/package.json）为新增
  const f = await openConfirmation(t, 'develop', { gitStatus: ['?? .gitignore', '?? package.json', '?? src/feature.js', '?? agent-team-board/runtime/scratch.md'] });
  // 预期 0：三动作按钮均带 title 与 aria-label（悬停/读屏可见场景与后果），按钮区上方有可见对照指引行
  for (const btn of ['#confirmKeepBtn', '#confirmVerifyBtn', '#confirmContinueBtn']) {
    await expect(f.page.locator(btn)).toHaveAttribute('title', /.+/);
    await expect(f.page.locator(btn)).toHaveAttribute('aria-label', /.+/);
  }
  await expect(f.page.locator('.confirm-btn-guide')).toContainText('保持挂起＝暂不处理');
  await expect(f.page.locator('.confirm-btn-guide')).toContainText('确认并继续＝授权补交剩余路径');
  // 预期 1：真实候选文件可见；归属待确认组提供批量计入/排除条（不依赖逐项选择）
  await expect(f.page.locator('#confirmForm')).toContainText('src/feature.js');
  await expect(f.page.locator('#confirmForm')).toContainText('归属待确认');
  await expect(f.page.locator('[data-confirm-batch="include"]')).toBeVisible();
  await expect(f.page.locator('[data-confirm-batch="exclude"]')).toBeVisible();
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

/** 场景：确认详情读取失败表单不伪造，重试真实回显问题且零写请求。单号 REQ-20261025-001（来源 confirms-flow.mjs#detailAnswerKeep）。 单号 BUG-20260915-001（来源 bug-confirm-panel-open-20260915-001.test.mjs）。 */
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

/** 场景：关闭重开后的新保存不被旧响应释放忙态——旧响应迟到只落旧值，新响应完成才恢复。单号 REQ-20261025-001（来源 confirm-lifecycle-migration.mjs#oldDraftCompletionDoesNotReleaseNewPanelBusy）。 单号 BUG-20260915-001（来源 bug-confirm-panel-open-20260915-001.test.mjs）。 */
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

/**
 * 场景：确认续跑真实请求超时释放忙态，迟到响应不改写错误提示或重复请求。
 * 输入：【文件】waiting 分析确认；【界面】门面 gate 模式填写“等待超时的回答”，继续响应等待后手动触发超时，再放行迟到响应。
 * 预期：显示 60 秒超时与可重试提示，按钮恢复；确认请求始终只有一次。
 * 单号：REQ-20261025-001、REQ-20261031-006
 */
test('SC-CONFIRM-11 六十秒超时释放忙态', async t => {
  const f = await openConfirmation(t, 'analyze', { signalMock: { mode: 'gate' } }), gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/continue`, phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('[data-cq="Q1"]').fill('等待超时的回答');
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn')).toBeDisabled();
    await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length).toBe(1);
    await f.environment.signals.triggerSignalTimeout();
    await expect(f.page.locator('#confirmPanelMsg')).toContainText(/请求超时.*60 秒.*可重试/);
    await expect(f.page.locator('#confirmContinueBtn')).toBeEnabled();
    assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 1, '超时不自动重复确认');
    gate.resolve();
    await expect(f.page.locator('#confirmPanelMsg')).toContainText(/请求超时/);
    assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 1, '迟到响应不触发重复确认');
  } finally { gate.resolve(); }
});

/** 场景：busy 期间三个关闭入口（头部 ✕ / 底部「关闭」/ Esc）均可关闭面板（只动 UI 不触网）；
 * 挂起原因带 git 失败现场时按归类呈现「人话结论 + 折叠完整原始输出」。单号 BUG-20260923-001（来源 bug-confirm-panel-close-20260923-001.test.mjs）。 单号 BUG-20260915-004（来源 bug-confirm-reason-classify-20260915-004.test.mjs）。 */
test('SC-CONFIRM-12 busy关闭入口与原因归类', async t => {
  // 输入：开发确认记录追加 index.lock 失败现场（error.full 完整保留，不截断）
  const lockError = "error: could not lock config file .git/index.lock: File exists\n\nfatal: Unable to create '/mock/project/.git/index.lock': File exists.\n\nAnother git process seems to be running in this repository.".repeat(3);
  const f = await openConfirmation(t, 'develop', { gitStatus: ['?? .gitignore', '?? package.json', '?? src/feature.js'] });
  // 输入（续）：向确认记录写入 git 失败现场后重开面板（服务端逐请求读盘，重开即取回）
  const ledgerFile = `${BOARD_ROOT}/runtime/confirms/confirms.json`;
  const ledger = JSON.parse(f.environment.fs.readTextFile(ledgerFile));
  ledger.items[CONFIRM_ID].error = { summary: '自动提交失败', full: lockError };
  f.environment.fs.writeTextFile(ledgerFile, JSON.stringify(ledger, null, 2));
  await f.page.locator('#confirmPanelCancel').click();
  await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
  await expect(f.page.locator('#confirmForm')).toBeVisible();
  // 预期 1：归类结论条给出 index-lock 人话结论与处理指引
  // 预期 1：队列卡片的挂起原因按归类呈现「人话结论」条（index-lock 可重试）
  await expect(f.page.locator('.confirm-classify.k-index-lock').first()).toContainText('git 索引被并发进程占用（瞬时冲突，可重试）', { timeout: 10_000 });
  // 预期 2：面板内错误块保留摘要与完整原始输出（含 index.lock / File exists 关键段），可复制
  await expect(f.page.locator('.confirm-err-summary')).toContainText('Git 失败摘要：自动提交失败');
  await expect(f.page.locator('.confirm-err-full summary')).toContainText('完整错误');
  await f.page.locator('.confirm-err-full summary').click();
  await expect(f.page.locator('.confirm-err-full pre')).toContainText('index.lock');
  await expect(f.page.locator('.confirm-err-full pre')).toContainText('File exists');
  await expect(f.page.locator('#confirmCopyErrBtn')).toBeVisible();
  // 输入：busy 期间（确认并继续 POST 传输层挂起——请求在途不达服务端，按钮同步禁用）
  // 依次用三个关闭入口关闭
  const gates = [Promise.withResolvers(), Promise.withResolvers(), Promise.withResolvers()];
  try {
    // 输入：① 点「确认并继续」（busy 立即生效；开发确认无必答问题），Esc 关闭
    await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/continue`, wait: gates[0].promise, once: true });
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn')).toBeDisabled();
    await f.page.locator('#confirmContinueBtn').dispatchEvent('click');
    // 预期 3：在途重复触发不产生第二个确认请求（busy 门控）
    assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 1, 'busy 中重复点击不应重复确认');
    await f.page.keyboard.press('Escape');
    // 预期 4：busy 中 Esc 仍可关闭面板（只动 UI，不触网不中断任务）
    await expect(f.page.locator('#confirmForm')).toBeHidden();
    // 输入：重开面板再触发 busy，② 底部「关闭」关闭
    await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
    await expect(f.page.locator('#confirmForm')).toBeVisible();
    await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/continue`, wait: gates[1].promise, once: true });
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn')).toBeDisabled();
    await f.page.locator('#confirmPanelCancel').click();
    await expect(f.page.locator('#confirmForm')).toBeHidden();
    // 输入：重开再触发 busy，③ 头部 ✕ 关闭
    await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
    await expect(f.page.locator('#confirmForm')).toBeVisible();
    await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/continue`, wait: gates[2].promise, once: true });
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn')).toBeDisabled();
    await f.page.locator('#confirmPanelClose').click();
    await expect(f.page.locator('#confirmForm')).toBeHidden();
  } finally { for (const g of gates) g.resolve(); }
});
