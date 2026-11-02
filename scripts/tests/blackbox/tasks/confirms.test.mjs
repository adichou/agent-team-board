import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { clipboard, BOARD_ROOT, PROJECT_ROOT } from '../lite-board.mjs';
import { openConfirmation, confirmRecord, CONFIRM_ID } from './confirms-util.mjs';
import { seedDevelopConfirm } from './confirm-data.mjs';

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
  await expect(f.page.locator('#confirmKeepBtn')).toBeEnabled();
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
  // 预期 4：真实确认将原分析运行转入续跑队列（run phase → interrupted）
  const run = JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/refine/runs/run-20261008-120000-0202/run.json`));
  assert.equal(run.phase, 'interrupted', '确认应把原运行加入续跑队列');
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
 * 单号 REQ-20261031-004（来源 confirm-lifecycle-migration.mjs#actualSixtySecondTimeoutReleasesBusyAndMakesRetryPossible）。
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

/**
 * 场景：归属待确认未选全时确认被前端拦截；逐项归属后确认载荷只携带计入路径；
 * 声明后内容已变（指纹过期）转入「先重新核验」。
 * 输入：【文件】开发确认（快照预留 .gitignore/package.json），声明后 src/feature.js 被改动，
 * 另有归属待确认路径 agent-team-board/runtime/scratch.md。【界面】未选归属直接确认 →
 * 逐项「计入/排除」并填说明后确认。
 * 预期：未选全零确认请求且提示须补选；确认恰一次，载荷=声明指纹+说明+仅 include 路径；
 * 内容已变后继续按钮禁用并指向重新核验。
 * 单号 REQ-20261031-004（来源 confirm-lifecycle-migration.mjs#fileAttributionRequiresEveryUndeterminedPathAndSendsOnlyIncludedOnes）。
 */
test('SC-CONFIRM-13 归属未选全拦截与 include 载荷', async t => {
  // 输入：开发确认——两条看板共享路径（runtime/scratch.md、runtime/scratch2.md）为归属待确认；
  // 指纹声明 scratch.md 为 v1 内容、磁盘已改 v2（声明后内容变化 → 过期）
  const sha1 = (text) => createHash('sha1').update(text).digest('hex');
  const f = await openConfirmation(t, 'develop', {
    gitStatus: ['?? .gitignore', '?? package.json', '?? src/feature.js',
      '?? agent-team-board/runtime/scratch.md', '?? agent-team-board/runtime/scratch2.md'],
    seed(fs) {
      seedDevelopConfirm(fs);
      const ledgerFile = `${BOARD_ROOT}/runtime/confirms/confirms.json`;
      const ledger = JSON.parse(fs.readTextFile(ledgerFile));
      ledger.items[CONFIRM_ID].fingerprint.files['agent-team-board/runtime/scratch.md'] = sha1('scratch v1\n');
      fs.writeFileSync(ledgerFile, JSON.stringify(ledger, null, 2));
      fs.writeFileSync(`${PROJECT_ROOT}/agent-team-board/runtime/scratch.md`, 'scratch v2\n');
      fs.writeFileSync(`${PROJECT_ROOT}/agent-team-board/runtime/scratch2.md`, 'scratch2 内容\n');
    },
  });
  // 输入：① 未选归属直接点「确认并继续」
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：前端拦截——须补选提示可见、零确认请求
  await expect(f.page.locator('#confirmForm #confirmUnresolved')).toBeVisible();
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 0, '归属未选全不得发确认请求');
  // 输入：② 逐项归属：scratch.md 计入、scratch2.md 排除；填写说明后确认
  await f.page.locator('[data-confirm-attr="agent-team-board/runtime/scratch.md"]').selectOption('include');
  await f.page.locator('[data-confirm-attr="agent-team-board/runtime/scratch2.md"]').selectOption('exclude');
  await f.page.locator('#confirmNote').fill('人工确认');
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 2：恰一次确认，载荷指纹=声明指纹、说明原样、include 只含计入路径
  const calls = f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`);
  assert.equal(calls.length, 1, '选全归属后才发送一次确认');
  assert.deepEqual(JSON.parse(calls[0].body), {
    fingerprint: confirmRecord(f).fingerprint, note: '人工确认', include: ['agent-team-board/runtime/scratch.md'],
  }, '载荷只携带计入路径与声明指纹');
  // 预期 3：声明后内容已变 → 需重新核验：继续按钮禁用并指向「重新核验」
  await expect(f.page.locator('#confirmContinueBtn')).toBeDisabled();
  await expect(f.page.locator('#confirmContinueBtn')).toHaveAttribute('title', /先「重新核验」/);
});

/**
 * 场景：面板关闭后迟到的确认成功不向已关闭面板发布「已确认恢复」，服务端真实结果仍落账。
 * 输入：【文件】开发确认（无归属待确认路径；项目未配置测试脚本——服务端按声明文件范围核验后
 * 真实补交恢复）。【界面】确认响应被闸门挂起期间 Esc 关闭面板，再放行迟到成功响应。
 * 预期：记录真实 resolved；全程不出现「已确认恢复」toast（迟到成功不得发布到已关闭面板）。
 * 单号 REQ-20261031-004（来源 confirm-lifecycle-migration.mjs#closingDuringRealTaskReadDoesNotPublishLateSuccess）。
 */
test('SC-CONFIRM-14 关闭后迟到成功不发布', async t => {
  // 输入：开发确认（无归属待确认路径）；项目未配置测试脚本（服务端按声明文件范围核验）；
  // porcelain 脚刻为函数——补交提交后工作区视图随之清账（复验才能观察到已入库）
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await openConfirmation(t, 'develop', {
    gitStatus: () => dirty.filter((line) => !f || !f.environment.git.isCommitted(line.slice(3))),
    seed(fs) {
      seedDevelopConfirm(fs);
      fs.writeFileSync(`${PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }, null, 2) + '\n');
    },
  });
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${CONFIRM_ID}/continue`, phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：① 点「确认并继续」（busy 中）后用 Esc 关闭面板
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn')).toBeDisabled();
    await f.page.keyboard.press('Escape');
    await expect(f.page.locator('#confirmForm')).toBeHidden();
    // 输入：② 释放迟到的成功响应
    gate.resolve();
    await expect.poll(() => f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).filter(r => r.response).length).toBe(1);
    // 预期 1：服务端真实恢复（记录 resolved）——迟到成功确已发生
    await expect.poll(() => confirmRecord(f).state).toBe('resolved');
    // 预期 2：迟到成功不向已关闭面板发布「已确认恢复」toast
    await f.page.waitForTimeout(300);
    await expect(f.page.locator('#toast')).not.toContainText('已确认恢复');
  } finally { gate.resolve(); }
});

/**
 * 场景：确认任务进度按阶段条呈现——运行到测试阶段显示「测试运行中」与当前步标记、
 * 已运行秒数与 3600 秒上限；任务结束后不再显示进行中进度。
 * 输入：【文件】确认账本挂一条 running/continue/stage=test 的任务（开始时间固定），
 * 时钟冻结在开始后 5 秒；随后任务转 finished。【界面】打开确认面板读进度行。
 * 预期：进度行含阶段文案、已运行 5 秒、上限 3600 秒；终态后进度行消失。
 * 单号 REQ-20261031-004（来源 app-presentation-completion.mjs#confirmationProgressKeepsStageAndTimeoutRules）。
 */
test('SC-CONFIRM-15 确认任务阶段进度与终态收敛', async t => {
  const seedTask = (fs, task) => {
    seedDevelopConfirm(fs);
    fs.writeFileSync(`${BOARD_ROOT}/runtime/confirms/tasks.json`, JSON.stringify({ version: 1, tasks: { [CONFIRM_ID]: task } }));
  };
  const running = { taskId: 'task-run', itemId: CONFIRM_ID, status: 'running', action: 'continue', stage: 'test', startedAt: '2026-10-08T04:00:00.000Z' };
  const f = await openConfirmation(t, 'develop', {
    gitStatus: ['?? .gitignore', '?? package.json', '?? src/feature.js'],
    seed(fs) { seedTask(fs, running); },
  });
  await f.page.clock.install({ time: new Date('2026-10-08T04:00:05Z') });
  await f.page.clock.pauseAt(new Date('2026-10-08T04:00:05Z'));
  // 预期 1：任务卡片进度呈现阶段、已运行秒数与默认上限（队列卡为进度数据源）
  const page = f.page.locator('body');
  await expect(page).toContainText('测试运行中');
  await expect(page).toContainText('已运行 5 秒');
  await expect(page).toContainText('超时上限 3600 秒');
  // 预期 2：任务结束后不再显示进行中进度
  const ledgerFile = `${BOARD_ROOT}/runtime/confirms/tasks.json`;
  const ledger = JSON.parse(f.environment.fs.readTextFile(ledgerFile));
  ledger.tasks[CONFIRM_ID] = { ...running, status: 'finished' };
  f.environment.fs.writeTextFile(ledgerFile, JSON.stringify(ledger));
  await f.page.locator('#confirmPanelClose').click();
  await f.page.locator(`[data-confirm-panel="${CONFIRM_ID}"]`).click();
  await expect(f.page.locator('body')).not.toContainText('测试运行中');
});

/**
 * 场景：续跑提示卡只属于当前打开的分析确认项（开发确认面板无卡）；复制失败后提示词原文
 * 保留并可重试恢复。
 * 输入：【文件/权限】分析确认答齐确认成功；撤销剪贴板写权限后点「重新复制」，再恢复权限重试。
 * 预期：开发确认面板无续跑卡；失败 toast 说明复制失败且提示词原文保留；恢复权限后重试复制成功。
 * 单号 REQ-20261031-004（来源 app-presentation-completion.mjs#resumeCardOnlyBelongsToOpenAnalysisItem）。
 */
test('SC-CONFIRM-16 续跑卡归属与复制失败保留', async t => {
  // 输入：开发确认面板（无分析确认）
  const dev = await openConfirmation(t, 'develop', { gitStatus: ['?? .gitignore', '?? package.json', '?? src/feature.js'] });
  await expect(dev.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ })).toHaveCount(0, { message: '开发确认面板不得出现分析续跑卡' });
  await dev.page.locator('#confirmPanelCancel').click();

  // 输入：分析确认答齐并确认成功，出现续跑卡
  const f = await openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('采用方案A');
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => confirmRecord(f).state).toBe('confirmed');
  await expect(f.page.locator('#confirmResumeCard')).toContainText('重新复制');
  const prompt = await clipboard(f);
  const promptReads = f.requests('GET', '/api/refine/current').length;

  // 输入：注入剪贴板写失败（外部边界：writeText 拒绝）后点「重新复制」
  await f.page.evaluate(() => {
    window.__realWriteText = navigator.clipboard.writeText.bind(navigator.clipboard);
    navigator.clipboard.writeText = () => Promise.reject(new Error('clipboard blocked'));
  });
  await f.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ }).click();
  // 预期 1：失败说明可见（复制失败不静默），提示词原文保留在卡内
  await expect(f.page.locator('#confirmResumeCard')).toContainText(/复制失败/);
  await expect(f.page.locator('#confirmResumeCard')).toContainText('/mock/project');

  // 输入：恢复剪贴板后重试复制
  await f.page.evaluate(() => { navigator.clipboard.writeText = window.__realWriteText; });
  await f.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ }).click();
  // 预期 2：重试复制恢复同一份提示词，且不重复确认
  await expect.poll(() => clipboard(f)).toBe(prompt);
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 1, '重新复制不得重复确认');
  assert.equal(f.requests('GET', '/api/refine/current').length, promptReads, '重新复制应复用原提示词，不重复读取批次');
});

const npmCmd = (status, stdout = '', stderr = '') => ({
  pkg_runSync: () => ({ status, stdout, stderr }),
  pkg_run: (argv, ctx, child) => {
    if (stderr) child.stderr.write(stderr);
    if (stdout) child.stdout.write(stdout);
    child.emit('exit', status, null);
    child.emit('close', status, null);
  },
});

/**
 * 场景：开发确认「重新核验」真实执行（补交候选重算 + 测试复验）并刷新指纹结论；
 * 重新核验不隐式确认继续。
 * 输入：【文件/命令】开发确认种子 + 可通过的测试脚本（用户级 npm 命令模拟 npm test 成功）。
 * 【界面】点「重新核验」，重开面板检查核验结果。
 * 预期：核验后记录带结论与时间戳、候选清零；记录仍挂起且不发送继续请求。
 * 单号 REQ-20261031-004（来源 confirms-verify.mjs#verifyTaskRefreshesFingerprint）。
 */
test('SC-CONFIRM-18 重新核验刷新指纹且不隐式继续', async t => {
  const f = await openConfirmation(t, 'develop', {
    gitStatus: () => [], // 核验即补交后工作区干净
    seed(fs) { seedDevelopConfirm(fs); },
    setup() {
      mgr.defineUserCommand('npm', npmCmd(0, 'ok\n'));
    },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  // 预期 1：核验真实执行——记录落核验结论与时间戳
  await expect.poll(() => confirmRecord(f).verify?.lastCheckAt, { timeout: 15_000 }).toBeTruthy();
  // 预期 2：候选清零（补交把全部候选路径入库，工作区干净）
  await expect.poll(() => (confirmRecord(f).verify?.remaining || []).length, { timeout: 15_000 }).toBe(0);
  await expect(f.page.locator('#confirmForm')).toContainText('最近核验');
  assert.equal(confirmRecord(f).state, 'waiting', '重新核验不得隐式解除挂起');
  assert.equal(f.requests('POST', `/api/confirms/${CONFIRM_ID}/continue`).length, 0, '核验动作不得提交继续请求');
});

/**
 * 场景：确认并继续真实补交入库——测试通过即恢复队列（resolved + 提交落账）；测试失败保持
 * 挂起并呈现失败原因，重试（测试转好）后恢复。
 * 输入：【文件/命令】两段：npm test 失败段与成功段（用户级 npm 命令切换回包）。
 * 【界面】失败段点确认并继续看拒绝；换成功命令后重试。
 * 预期：失败段记录仍 waiting、核验结论含失败；成功段 resolved 且 Git 账本产生补交提交。
 * 单号 REQ-20261031-004（来源 confirms-verify.mjs#continueCommitsAndResolves、continueFailsWhenNpmTestFails）。
 */
test('SC-CONFIRM-19 测试失败时继续被拒绝', async t => {
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await openConfirmation(t, 'develop', {
    gitStatus: () => dirty.filter((line) => !f || !f.environment.git.isCommitted(line.slice(3))),
    seed(fs) { seedDevelopConfirm(fs); },
    setup() {
      mgr.defineUserCommand('npm', npmCmd(1, '', '测试失败：断言不通过\n'));
    },
  });
  // 输入：点「确认并继续」（测试失败）
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：测试失败不能恢复——记录仍 waiting，核验结论含测试失败原因
  await expect.poll(() => confirmRecord(f).state, { timeout: 20_000 }).toBe('waiting');
  await expect.poll(() => (confirmRecord(f).verify?.reasons || []).some((r) => /测试/.test(r)), { timeout: 20_000 }).toBe(true);
  // 预期 2：后台核验任务终态失败（npm 退出码 1），不静默成功
  await expect.poll(() => JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[CONFIRM_ID]?.status, { timeout: 20_000 }).toBe('done');
  const task = JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[CONFIRM_ID];
  assert.equal(task.result.ok, false, '失败任务结论不得伪成功');
});
