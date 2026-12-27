import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_clipboard, i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_openConfirmation, i_confirmRecord, i_confirmTaskRecord, i_CONFIRM_ID } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm, i_seedAnalysisConfirm } from '../../lib/confirm-data.mjs';
import { i_pausePageClock, i_installPageClock } from '../../lib/req-selectors.mjs'; // REQ-20261208-006：页面时钟统一入口

/** 场景：分析确认表单展示必答/选答与推荐项，关闭重开回显一致，纯读取零写请求。
 * 输入：【数据】已接受需求、暂停的分析批次与两问题确认记录（Q1 必答含推荐方案A、Q2 选答）；
 * 【界面】打开确认面板，关闭后重开。
 * 预期：必答计数与选答题展示正确、推荐项带标记；重开回显一致；纯读取零作答 / 确认写请求。
 * 单号：REQ-20261025-001（来源 confirms-flow.mjs#detailAnswerKeep）；BUG-20260915-001（来源
 * bug-confirm-panel-open-20260915-001.test.mjs）。 */
test('SC-CONFIRM-01 分析问题展示与重开', async function test_SC_CONFIRM_01_分析问题展示与重开(t) {
  // 输入：已接受需求、暂停的分析批次和两问题确认记录（Q1 必答含推荐方案A，Q2 选答）
  const f = await i_openConfirmation(t);
  // 预期 1：必答计数与选答题展示正确，推荐项带标记
  await expect(f.page.locator('#confirmForm'), "必答计数与选答题展示正确，推荐项带标记：f.page.locator('#confirmForm')").toContainText('必答未答 1');
  await expect(f.page.locator('#confirmForm'), "必答计数与选答题展示正确，推荐项带标记：f.page.locator('#confirmForm')").toContainText('Q2 · 补充兼容要求（选答）');
  await expect(f.page.locator('.confirm-rec'), "必答计数与选答题展示正确，推荐项带标记：f.page.locator('.confirm-rec')").toHaveText('（推荐）');
  // 输入：关闭面板再重开
  await f.page.locator('#confirmPanelCancel').click();
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  // 预期 2：重开回显一致
  await expect(f.page.locator('#confirmForm'), "重开回显一致：f.page.locator('#confirmForm')").toContainText('必答未答 1');
  // 预期 3：纯读取不发送作答或确认请求
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/answer`).length, 0, '读取问题不自动保存答案');
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 0, '重开表单不自动确认');
});

/** 场景：分析草稿按「方案（补充：…）」格式合并归一并持久化，保存后仍保持挂起、重读回显。
 * 输入：【数据】Q1 必答的分析确认记录；【界面】选方案 A + Q1 补充 + Q2 自由填写后保存草稿，
 * 关闭重开两次。
 * 预期：草稿保存提示且记录仍 waiting（不解除队列阻塞）；方案与补充分别归一并按格式合并；重读
 * 回显保存值；两次重读不重复保存、草稿不隐式继续。
 * 单号：REQ-20261025-001（来源 input-rule-completion.mjs#analysisAnswerMergeAndEmptyFiltering、
 * confirm-lifecycle-migration.mjs#oldDraftCompletionDoesNotReleaseNewPanelBusy）。 */
test('SC-CONFIRM-02 分析草稿合并保存与重读', async function test_SC_CONFIRM_02_分析草稿合并保存与重读(t) {
  // 输入：Q1 必答的分析确认记录，选方案A + Q1 补充 + Q2 自由填写后保存草稿
  const f = await i_openConfirmation(t);
  await f.page.locator('input[name="cq-Q1"][value="方案 A"]').check();
  await f.page.locator('[data-cq="Q1"]').fill(' 兼容旧格式 ');
  await f.page.locator('[data-cq="Q2"]').fill(' 继续支持导入 ');
  await f.page.locator('#confirmDraftBtn').click();
  // 预期 1：草稿保存提示；记录仍 waiting（不解除队列阻塞）
  await expect(f.page.locator('#confirmPanelMsg'), "草稿保存提示；记录仍 waiting（不解除队列阻塞）：f.page.locator('#confirmPanelMsg')").toContainText('草稿已保存');
  const saved = i_confirmRecord(f);
  assert.equal(saved.state, 'waiting', '保存草稿不能解除队列阻塞');
  // 预期 2：方案与补充分别归一并按格式合并
  assert.equal(saved.questions[0].answer, '方案 A（补充：兼容旧格式）', '方案与补充分别归一并合并');
  // 输入：关闭重开两次
  for (let i = 0; i < 2; i++) {
    await f.page.locator('#confirmPanelCancel').click();
    await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
    // 预期 3：重读回显保存值
    await expect(f.page.locator('[data-cq="Q1"]'), "重读回显保存值：f.page.locator('[data-cq=\"Q1\"]')").toHaveValue(saved.questions[0].answer);
  }
  // 预期 4：两次重读不重复保存，草稿不隐式继续
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/answer`).length, 1, '两次重读不能重复保存');
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 0, '保存草稿不能隐式继续');
});

/** 场景：保持挂起只提交处理说明，未保存答案不落盘、队列保持 waiting。
 * 输入：【界面】等待确认的分析项，问题框输入（不保存）+ 填说明后点「保持挂起」。
 * 预期：保持挂起成功提示、请求只携带 note（不夹带表单答案）；队列保持 waiting、未保存答案
 * 不落盘。
 * 单号：REQ-20261025-001（来源 confirms-completion.mjs#keepRetainsQueueAndSendsOnlyNote）。 */
test('SC-CONFIRM-03 保持挂起只提交说明', async function test_SC_CONFIRM_03_保持挂起只提交说明(t) {
  // 输入：等待确认的分析项，问题框输入（不保存）+ 说明后点击保持挂起
  const f = await i_openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('未保存答案');
  await f.page.locator('#confirmNote').fill('先保持挂起');
  await f.page.locator('#confirmKeepBtn').click();
  // 预期 1：保持挂起成功提示，请求只携带 note
  await expect(f.page.locator('#confirmPanelMsg'), "保持挂起成功提示，请求只携带 note：f.page.locator('#confirmPanelMsg')").toContainText('已保持挂起');
  const calls = f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`);
  assert.equal(calls.length, 1, '保持挂起只写一次');
  assert.deepEqual(JSON.parse(calls[0].body), { note: '先保持挂起' }, '保持挂起不夹带表单答案');
  // 预期 2：队列保持 waiting，未保存答案不落盘
  assert.equal(i_confirmRecord(f).state, 'waiting', '保持挂起不续跑');
  assert.equal(i_confirmRecord(f).questions[0].answer, null, '未保存的问题答案不得落盘');
  await expect(f.page.locator('#confirmKeepBtn'), "队列保持 waiting，未保存答案不落盘：f.page.locator('#confirmKeepBtn')").toBeEnabled();
});

/** 场景：必答未答时前端阻止确认继续——明确提示、记录 waiting、零 continue 请求（分析侧挂起声明后队列暂停、必答不自动视为已答）。
 * 输入：【界面】Q1 必答未答的确认面板，直接点「确认并继续」。
 * 预期：必答提示可见、记录保持 waiting、前端拦截不发 continue 请求。
 * 单号：REQ-20261025-001（来源 confirm-lifecycle-migration.mjs#analysisSavesAnswersThenConfirmsAndCopiesResumeOnce）；
 * REQ-20260914-001（来源 confirm-analyze-20260914-001.test.mjs）。 */
test('SC-CONFIRM-04 未答必答不能继续', async function test_SC_CONFIRM_04_未答必答不能继续(t) {
  // 输入：Q1 必答未答，直接点击确认并继续
  const f = await i_openConfirmation(t);
  await f.page.locator('#confirmContinueBtn').click();
  // 预期：必答提示可见、记录保持 waiting、前端拦截不发请求
  await expect(f.page.locator('#confirmPanelMsg'), "必答提示可见、记录保持 waiting、前端拦截不发请求：f.page.locator('#confirmPanelMsg')").toContainText(/必答|未答/);
  assert.equal(i_confirmRecord(f).state, 'waiting', '未答问题不能确认成功');
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 0, '前端应在未答时阻止确认');
});

/** 场景：分析确认先保存答案再继续，确认后复制续跑提示词；重新复制复用已读提示词且不再确认。
 * REQ-20261201-012：续跑提示词由 /api/refine/current 按 loop 运行实时生成（运行记录去批次编号）。
 * 输入：【数据】分析任务停在 Q1（运行记录已去批次编号）；【界面】填答案后确认并继续，再点
 * 「重新复制」。
 * 预期：确认记录 confirmed、剪贴板取得续跑提示词；answer 在前 continue 在后；重新复制复用
 * 已读提示词（零新读、内容一致、不重复确认）；原分析运行转入续跑队列（phase → interrupted）。
 * 单号：REQ-20261025-001（analysisSavesAnswersThenConfirmsAndCopiesResumeOnce、
 * resumePromptCopiesSameFetchedTextAndRecopyDoesNotRequest）；BUG-20260920-003（bug-20260920-003.test.mjs）。 */
test('SC-CONFIRM-05 分析确认与续跑提示词复用', async function test_SC_CONFIRM_05_分析确认与续跑提示词复用(t) {
  // 输入：分析任务停在 Q1（运行记录已去批次编号），填答案后确认并继续
  const f = await i_openConfirmation(t, 'analyze', { seed(fs) {
    i_seedAnalysisConfirm(fs);
    const runPath = `${i_BOARD_ROOT}/runtime/refine/runs/run-20261008-120000-0202/run.json`;
    const run = JSON.parse(fs.readTextFile(runPath));
    delete run.batchId;
    fs.writeFileSync(runPath, JSON.stringify(run));
  } });
  await f.page.locator('[data-cq="Q1"]').fill('采用方案A');
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：确认记录 confirmed、剪贴板取得续跑提示词（真实批次）
  await expect.poll(() => i_confirmRecord(f).state, { message: "确认记录 confirmed、剪贴板取得续跑提示词（真实批次）：() => t_confirmRecord(f).state" }).toBe('confirmed');
  await expect.poll(() => i_clipboard(f), { message: "确认记录 confirmed、剪贴板取得续跑提示词（真实批次）：() => t_clipboard(f)" }).toContain('/mock/project');
  // 预期 2：请求次序 answer 在前、continue 在后
  const writes = f.environment.http.requests.filter(r => r.method === 'POST' && r.path.startsWith(`/api/confirms/${i_CONFIRM_ID}/`));
  assert.deepEqual(writes.map(r => r.path), [`/api/confirms/${i_CONFIRM_ID}/answer`, `/api/confirms/${i_CONFIRM_ID}/continue`], '确认必须先保存答案再继续');
  const prompt = await i_clipboard(f);
  // 对齐轮询边界再取基线：页面 2s 轮询会读 /api/refine/current，若基线快照落在两轮之间，
  // 高负载下断言窗口拉长会让背景轮询落进窗口误判 +1；等一轮落定后再快照，点击与同步断言
  // 落在下一轮之前的窗口内（与后台读不再竞态）
  await expect.poll(() => f.requests('GET', '/api/refine/current').length, { message: "请求次序 answer 在前、continue 在后：() => f.requests('GET', '/api/refine/current').length" }).toBeGreaterThan(1);
  const reads = f.requests('GET', '/api/refine/current').length;
  // 输入：重新复制提示词
  await f.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ }).click();
  // 预期 3：复用已读提示词（零新读），剪贴板内容一致，不重复确认
  assert.equal(f.requests('GET', '/api/refine/current').length, reads, '重新复制复用已读提示词');
  await expect.poll(() => i_clipboard(f), { message: "复用已读提示词（零新读），剪贴板内容一致，不重复确认：() => t_clipboard(f)" }).toBe(prompt);
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 1, '重新复制不能再确认');
  // 预期 4：真实确认将原分析运行转入续跑队列（run phase → interrupted）
  const run = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/refine/runs/run-20261008-120000-0202/run.json`));
  assert.equal(run.phase, 'interrupted', '确认应把原运行加入续跑队列');
});

/** 场景：作答保存失败保留表单输入并允许重试，第二次真实保存且不隐式继续。
 * 输入：【接口】answer 首次注入 503 故障；【界面】填回答后保存草稿（失败）再保存一次。
 * 预期：失败文案可见、输入保留、按钮恢复；重试真实落盘且不自动继续。
 * 单号：REQ-20261025-001（来源 confirm-lifecycle-migration.mjs、confirms-completion.mjs）。 */
test('SC-CONFIRM-06 作答失败保留草稿重试', async function test_SC_CONFIRM_06_作答失败保留草稿重试(t) {
  // 输入：分析确认项；answer 一次 503「作答保存失败」
  const f = await i_openConfirmation(t);
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/answer`, status: 503, body: { error: '作答保存失败' }, once: true });
  // 输入：填写回答后保存草稿
  await f.page.locator('[data-cq="Q1"]').fill('失败保留答案');
  await f.page.locator('#confirmDraftBtn').click();
  // 预期 1：失败文案可见、输入保留、按钮恢复
  await expect(f.page.locator('#confirmPanelMsg'), "失败文案可见、输入保留、按钮恢复：f.page.locator('#confirmPanelMsg')").toContainText('作答保存失败');
  await expect(f.page.locator('[data-cq="Q1"]'), "失败文案可见、输入保留、按钮恢复：f.page.locator('[data-cq=\"Q1\"]')").toHaveValue('失败保留答案');
  await expect(f.page.locator('#confirmDraftBtn'), "失败文案可见、输入保留、按钮恢复：f.page.locator('#confirmDraftBtn')").toBeEnabled();
  // 输入：再次保存
  await f.page.locator('#confirmDraftBtn').click();
  // 预期 2：重试真实落盘且不自动继续
  await expect(f.page.locator('#confirmPanelMsg'), "重试真实落盘且不自动继续：f.page.locator('#confirmPanelMsg')").toContainText('草稿已保存');
  assert.equal(i_confirmRecord(f).questions[0].answer, '失败保留答案', '重试应保存用户保留的回答');
});

/** 场景：开发确认展示候选路径与归属分组（归属待确认组带批量计入/排除），三动作按钮带场景说明
 * 与可见指引行，保持挂起只写说明、不补交（Git 提交数不变）。
 * 输入：【数据】开发确认记录（四个未入库候选路径，经真实文件变更建立工作区状态）；【界面】看
 * 按钮说明与候选分组，填说明后保持挂起。
 * 预期：三动作按钮均带 title 与 aria-label、按钮区上方有可见指引行；候选文件可见且归属待确认
 * 组提供批量计入/排除条；保持挂起说明落盘、记录保持挂起、零补交提交。
 * 单号：REQ-20261025-001（来源 confirms-flow.mjs#detailAnswerKeep、confirms-verify.mjs#verifyTaskRefreshesFingerprint）；
 * REQ-20260914-001（来源 confirm-block-20260914-001.test.mjs）；BUG-20260915-005（来源
 * bug-confirm-btn-guide-20260915-005.test.mjs）；BUG-20260915-003（来源
 * bug-confirm-panel-scope-20260915-003.test.mjs）；BUG-20260917-003（来源 bug-20260917-003.test.mjs）。 */
test('SC-CONFIRM-07 开发确认候选与保持挂起', async function test_SC_CONFIRM_07_开发确认候选与保持挂起(t) {
  // 输入：开发确认记录（四个未入库候选路径）；通过真实文件变更建立工作区状态——候选扫描
  // （confirmScopeForRun）以 porcelain 与预留快照差集归因候选路径，src/feature.js 相对
  // run.json 快照（.gitignore/package.json）为新增
  const f = await i_openConfirmation(t, 'develop', { gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js', '?? agent-team-board/data/shared/scratch.md'] });
  // 预期 1：三动作按钮均带 title 与 aria-label（悬停/读屏可见场景与后果），按钮区上方有可见对照指引行
  for (const btn of ['#confirmKeepBtn', '#confirmVerifyBtn', '#confirmContinueBtn']) {
    await expect(f.page.locator(btn), "三动作按钮均带 title 与 aria-label（悬停/读屏可见场景与后果），按钮区上方有可见对照指引行：f.page.locator(btn)").toHaveAttribute('title', /.+/);
    await expect(f.page.locator(btn), "三动作按钮均带 title 与 aria-label（悬停/读屏可见场景与后果），按钮区上方有可见对照指引行：f.page.locator(btn)").toHaveAttribute('aria-label', /.+/);
  }
  await expect(f.page.locator('.confirm-btn-guide'), "三动作按钮均带 title 与 aria-label（悬停/读屏可见场景与后果），按钮区上方有可见对照指引行：f.page.locator('.confirm-btn-guide')").toContainText('保持挂起＝暂不处理');
  await expect(f.page.locator('.confirm-btn-guide'), "三动作按钮均带 title 与 aria-label（悬停/读屏可见场景与后果），按钮区上方有可见对照指引行：f.page.locator('.confirm-btn-guide')").toContainText('确认并继续＝授权补交剩余路径');
  // 预期 2：真实候选文件可见；归属待确认组提供批量计入/排除条（不依赖逐项选择）
  await expect(f.page.locator('#confirmForm'), "真实候选文件可见；归属待确认组提供批量计入/排除条（不依赖逐项选择）：f.page.locator('#confirmForm')").toContainText('src/feature.js');
  await expect(f.page.locator('#confirmForm'), "真实候选文件可见；归属待确认组提供批量计入/排除条（不依赖逐项选择）：f.page.locator('#confirmForm')").toContainText('归属待确认');
  await expect(f.page.locator('[data-confirm-batch="include"]'), "真实候选文件可见；归属待确认组提供批量计入/排除条（不依赖逐项选择）：f.page.locator('[data-confirm-batch=\"include\"]')").toBeVisible();
  await expect(f.page.locator('[data-confirm-batch="exclude"]'), "真实候选文件可见；归属待确认组提供批量计入/排除条（不依赖逐项选择）：f.page.locator('[data-confirm-batch=\"exclude\"]')").toBeVisible();
  const before = f.environment.git.i_log();
  // 输入：填写说明后保持挂起
  await f.page.locator('#confirmNote').fill('稍后核对');
  await f.page.locator('#confirmKeepBtn').click();
  await expect(f.page.locator('#confirmPanelMsg'), "真实候选文件可见；归属待确认组提供批量计入/排除条（不依赖逐项选择）：f.page.locator('#confirmPanelMsg')").toContainText('已保持挂起');
  // 预期 3：说明落盘、记录保持挂起、零补交提交
  assert.equal(i_confirmRecord(f).keepNote, '稍后核对', '保持挂起说明应落盘');
  assert.equal(i_confirmRecord(f).state, 'waiting', '记录应保持挂起');
  assert.deepEqual(f.environment.git.i_log(), before, '保持挂起不能补交');
});

/** 场景：单文件差异读取失败不冒充无差异，重试展示真实新文件内容，视图切换不重读。
 * 输入：【数据】开发确认含未跟踪 src/feature.js；【接口】diff 首次注入 503 故障；【界面】查看
 * 差异（失败）后重试，切换并排 / 统一视图。
 * 预期：失败明确展示；重试展示真实新文件全文；视图切换正常；失败与重试各读一次、视图切换
 * 不重读。
 * 单号：REQ-20261025-001（来源 diff-view-rules.mjs#T3、T7a、T7b）。 */
test('SC-CONFIRM-08 差异失败重试与视图切换', async function test_SC_CONFIRM_08_差异失败重试与视图切换(t) {
  // 输入：开发确认含未跟踪 src/feature.js（初始文件变更同 SC-CONFIRM-07：候选文件表
  // 含该路径才有「查看差异」入口）；diff 一次 503「差异暂不可读」
  const f = await i_openConfirmation(t, 'develop', { gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] });
  await f.environment.http.injectFault({ method: 'GET', path: `/api/confirms/${i_CONFIRM_ID}/diff`, status: 503, body: { error: '差异暂不可读' }, once: true });
  // 输入：查看差异
  await f.page.locator('[data-confirm-diff="src/feature.js"]').click();
  // 预期 1：失败明确展示
  await expect(f.page.locator('#confirmDiffBox'), "失败明确展示：f.page.locator('#confirmDiffBox')").toContainText('差异暂不可读');
  // 输入：重试后切换并排/统一视图
  await f.page.locator('#confirmDiffRetry').click();
  // 预期 2：真实新文件全文展示（未跟踪文件按内容直读）
  await expect(f.page.locator('#confirmDiffBox'), "真实新文件全文展示（未跟踪文件按内容直读）：f.page.locator('#confirmDiffBox')").toContainText('feature code v1');
  await f.page.locator('[data-dv-view="split"]').click();
  await expect(f.page.locator('[data-dv-view="split"]'), "真实新文件全文展示（未跟踪文件按内容直读）：f.page.locator('[data-dv-view=\"split\"]')").toHaveAttribute('aria-pressed', 'true');
  await f.page.locator('[data-dv-view="unified"]').click();
  await expect(f.page.locator('[data-dv-view="unified"]'), "真实新文件全文展示（未跟踪文件按内容直读）：f.page.locator('[data-dv-view=\"unified\"]')").toHaveAttribute('aria-pressed', 'true');
  // 预期 3：失败与重试各读一次，视图切换不重读
  assert.equal(f.requests('GET', `/api/confirms/${i_CONFIRM_ID}/diff`).length, 2, '失败和重试各读一次，视图切换不重读');
});

/** 场景：确认详情读取失败表单不伪造，重试真实回显问题且零写请求。
 * 输入：【接口】详情 GET 注入一次性 503 故障；【界面】关闭面板后重开（读取失败），点重试。
 * 预期：错误可见、表单隐藏（不伪造）；重试后问题真实回显且零写请求。
 * 单号：REQ-20261025-001（来源 confirms-flow.mjs#detailAnswerKeep）；BUG-20260915-001（来源
 * bug-confirm-panel-open-20260915-001.test.mjs）。 */
test('SC-CONFIRM-09 详情读取失败重试', async function test_SC_CONFIRM_09_详情读取失败重试(t) {
  // 输入：分析确认记录；关闭面板后详情 GET 一次 503「确认详情不可读」再重开
  const f = await i_openConfirmation(t);
  await f.page.locator('#confirmPanelCancel').click();
  await f.environment.http.injectFault({ method: 'GET', path: `/api/confirms/${i_CONFIRM_ID}`, status: 503, body: { error: '确认详情不可读' }, once: true });
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  // 预期 1：错误可见、表单隐藏（不伪造）
  await expect(f.page.locator('#confirmPanelError'), "错误可见、表单隐藏（不伪造）：f.page.locator('#confirmPanelError')").toContainText('确认详情不可读');
  await expect(f.page.locator('#confirmForm'), "错误可见、表单隐藏（不伪造）：f.page.locator('#confirmForm')").toBeHidden();
  // 输入：点击重试
  await f.page.locator('#confirmPanelErrorRetry').click();
  // 预期 2：问题真实回显，零写请求
  await expect(f.page.locator('#confirmForm'), "问题真实回显，零写请求：f.page.locator('#confirmForm')").toContainText('采用哪种存储方案');
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/answer`).length, 0, '详情重试不能保存作答');
});

/** 场景：关闭重开后的新保存不被旧响应释放忙态——旧响应迟到只落旧值，新响应完成才恢复。
 * 输入：【接口】两次作答 POST 分别用独立响应闸门挂起；【界面】保存旧回答（挂起）后关闭重开
 * 面板填新回答再保存，先放行旧响应再放行新响应。
 * 预期：旧响应放行后新保存按钮保持禁用（busy 不被旧响应释放）、输入保持新回答；新响应放行后
 * 按钮恢复、最新回答最终落盘。
 * 单号：REQ-20261025-001（来源 confirm-lifecycle-migration.mjs#oldDraftCompletionDoesNotReleaseNewPanelBusy）；
 * BUG-20260915-001（来源 bug-confirm-panel-open-20260915-001.test.mjs）。 */
test('SC-CONFIRM-10 旧草稿响应不释放新面板忙态', async function test_SC_CONFIRM_10_旧草稿响应不释放新面板忙态(t) {
  // 输入：分析确认记录；两次作答 POST 分别用独立响应闸门挂起
  const f = await i_openConfirmation(t), first = Promise.withResolvers(), second = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/answer`, wait: first.promise, once: true });
  try {
    // 输入：保存旧回答（响应挂起），关闭重开面板后填新回答再保存（第二次挂起）
    await f.page.locator('[data-cq="Q1"]').fill('旧回答');
    await f.page.locator('#confirmDraftBtn').click();
    await expect.poll(() => f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/answer`).length, { message: "SC-CONFIRM-10 旧草稿响应不释放新面板忙态：() => f.requests('POST', `/api/confirms/${t_CONFIRM_ID}/answer`).length" }).toBe(1);
    await f.page.locator('#confirmPanelClose').click();
    await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
    await f.page.locator('[data-cq="Q1"]').fill('新回答');
    await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/answer`, wait: second.promise, once: true });
    await f.page.locator('#confirmDraftBtn').click();
    await expect.poll(() => f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/answer`).length, { message: "SC-CONFIRM-10 旧草稿响应不释放新面板忙态：() => f.requests('POST', `/api/confirms/${t_CONFIRM_ID}/answer`).length" }).toBe(2);
    // 输入：放行旧响应
    first.resolve();
    await expect.poll(() => f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/answer`).filter(r => r.response).length, { message: "SC-CONFIRM-10 旧草稿响应不释放新面板忙态：() => f.requests('POST', `/api/confirms/${t_CONFIRM_ID}/answer`).filter(r => r.response).length" }).toBe(1);
    // 预期 1：新保存按钮保持禁用（busy 不被旧响应释放）、输入保持新回答
    await expect(f.page.locator('#confirmDraftBtn'), "新保存按钮保持禁用（busy 不被旧响应释放）、输入保持新回答：f.page.locator('#confirmDraftBtn')").toBeDisabled();
    await expect(f.page.locator('[data-cq="Q1"]'), "新保存按钮保持禁用（busy 不被旧响应释放）、输入保持新回答：f.page.locator('[data-cq=\"Q1\"]')").toHaveValue('新回答');
    // 输入：放行新响应
    second.resolve();
    // 预期 2：按钮恢复、最新回答最终落盘
    await expect(f.page.locator('#confirmDraftBtn'), "按钮恢复、最新回答最终落盘：f.page.locator('#confirmDraftBtn')").toBeEnabled();
    assert.equal(i_confirmRecord(f).questions[0].answer, '新回答', '最新表单的回答应最终持久化');
  } finally { first.resolve(); second.resolve(); }
});

/**
 * 场景：确认续跑真实请求超时释放忙态，迟到响应不改写错误提示或重复请求。
 * 输入：【文件】waiting 分析确认；【界面/时钟】page.clock 冻结时间后填写“等待超时的回答”，
 * 继续响应被 HTTP 闸门挂起，fastForward(60_000) 触发客户端超时，再放行迟到响应。
 * 预期：显示 60 秒超时与可重试提示，按钮恢复；确认请求始终只有一次。
 * 单号：REQ-20261025-001、REQ-20261102-001（page.clock 口径改写，超时实现换 AbortController+setTimeout
 * 后全计时器统一由 page.clock 控制，退役信号门面手动触发链）。
 * 单号 REQ-20261031-004（来源 confirm-lifecycle-migration.mjs#actualSixtySecondTimeoutReleasesBusyAndMakesRetryPossible）。
 */
test('SC-CONFIRM-11 六十秒超时释放忙态', async function test_SC_CONFIRM_11_六十秒超时释放忙态(t) {
  // 输入：【文件】waiting 分析确认；【界面/时钟】page.clock 冻结时间后填写“等待超时的回答”，继续响应被 HTTP 闸门挂起，fastForward(60_000) 触发客户端超时，再放行迟到响应。
  const f = await i_openConfirmation(t, 'analyze'), gate = Promise.withResolvers();
  await i_pausePageClock(t, f); // REQ-20261208-006：时钟经统一入口安装并暂停，随例恢复
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/continue`, phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('[data-cq="Q1"]').fill('等待超时的回答');
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn'), "SC-CONFIRM-11 六十秒超时释放忙态：f.page.locator('#confirmContinueBtn')").toBeDisabled();
    await expect.poll(() => f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, { message: "SC-CONFIRM-11 六十秒超时释放忙态：() => f.requests('POST', `/api/confirms/${t_CONFIRM_ID}/continue`).length" }).toBe(1);
    // 输入：假时钟快进 60 秒——超时计时器回到 JS 可见 setTimeout 后由 page.clock 统一触发
    await f.page.clock.fastForward(60_000);
    await f.page.clock.runFor(0);
    assert.match(await f.page.locator('#confirmPanelMsg').innerText(), /请求超时.*60 秒.*可重试/, '60秒可测时钟到期后必须显示超时及可重试提示');
    await expect(f.page.locator('#confirmContinueBtn'), "SC-CONFIRM-11 六十秒超时释放忙态：f.page.locator('#confirmContinueBtn')").toBeEnabled();
    assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 1, '超时不自动重复确认');
    gate.resolve();
    await expect(f.page.locator('#confirmPanelMsg'), "SC-CONFIRM-11 六十秒超时释放忙态：f.page.locator('#confirmPanelMsg')").toContainText(/请求超时/);
    assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 1, '迟到响应不触发重复确认');
  } finally {
    gate.resolve(); // 时钟随例恢复由统一入口登记（REQ-20261208-006）
  }
});

/**
 * 场景：动作请求成功返回后，60 秒超时计时器不得再影响面板——推进 61 秒无延迟副作用。
 * 输入：【文件】waiting 分析确认；【界面/时钟】page.clock 冻结后正常作答并确认成功（无闸门），
 * fastForward(61_000) 越过超时窗口。
 * 预期：成功提示保持不被超时改写、按钮可用、确认请求不因时间推进而重复。
 * 单号 REQ-20261102-001（请求 settle 后 clearTimeout 清理纪律的回归护栏：当前与实现后均应绿）。
 * 单号：REQ-20261102-001。 */
test('SC-CONFIRM-34 成功返回后计时器清理无延迟副作用', async function test_SC_CONFIRM_34_成功返回后计时器清理无延迟副作用(t) {
  // 输入：正常确认成功路径——作答后确认并继续（无响应闸门，请求随即真实返回）
  const f = await i_openConfirmation(t, 'analyze');
  await i_pausePageClock(t, f); // REQ-20261208-006：时钟经统一入口安装并暂停，随例恢复
  await f.page.locator('[data-cq="Q1"]').fill('正常完成的回答');
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { message: "SC-CONFIRM-34 成功返回后计时器清理无延迟副作用：() => i_confirmRecord(f).state" }).toBe('confirmed');
  // 输入：确认已成功返回，把假时钟推进越过 60 秒超时窗口
  await f.page.clock.fastForward(61_000);
  // 预期 1：成功结论不被迟到的超时计时器改写，按钮保持可用
  await expect(f.page.locator('#confirmPanelMsg'), "SC-CONFIRM-34 成功返回后计时器清理无延迟副作用：f.page.locator('#confirmPanelMsg')").toContainText(/已确认/);
  await expect(f.page.locator('#confirmContinueBtn'), "SC-CONFIRM-34 成功返回后计时器清理无延迟副作用：f.page.locator('#confirmContinueBtn')").toBeEnabled();
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 1, '时间推进不得重复确认');
});

/** 场景：busy 期间三个关闭入口（头部 ✕ / 底部「关闭」/ Esc）均可关闭面板（只动 UI 不触网）；
 * 挂起原因带 git 失败现场时按归类呈现「人话结论 + 折叠完整原始输出」。
 * 输入：【数据】开发确认记录追加 index.lock 失败现场（error.full 完整保留）；【接口】确认并
 * 继续 POST 传输层挂起；【界面】依次用三个关闭入口关闭，核对归类条与错误块。
 * 预期：归类条给出 index-lock 人话结论与处理指引；错误块保留摘要与完整原始输出且可复制；busy
 * 期间三个入口都能关闭面板、在途期间不产生第二个确认请求。
 * 单号：BUG-20260923-001（来源 bug-confirm-panel-close-20260923-001.test.mjs）；BUG-20260915-004
 * （来源 bug-confirm-reason-classify-20260915-004.test.mjs）。 */
test('SC-CONFIRM-12 busy关闭入口与原因归类', async function test_SC_CONFIRM_12_busy关闭入口与原因归类(t) {
  // 输入：开发确认记录追加 index.lock 失败现场（error.full 完整保留，不截断）
  const lockError = "error: could not lock config file .git/index.lock: File exists\n\nfatal: Unable to create '/mock/project/.git/index.lock': File exists.\n\nAnother git process seems to be running in this repository.".repeat(3);
  const f = await i_openConfirmation(t, 'develop', { gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] });
  // 输入（续）：向确认记录写入 git 失败现场后重开面板（服务端逐请求读盘，重开即取回）
  const ledgerFile = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
  const ledger = JSON.parse(f.environment.fs.readTextFile(ledgerFile));
  ledger.items[i_CONFIRM_ID].error = { summary: '自动提交失败', full: lockError };
  f.environment.fs.writeTextFile(ledgerFile, JSON.stringify(ledger, null, 2));
  await f.page.locator('#confirmPanelCancel').click();
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await expect(f.page.locator('#confirmForm'), "SC-CONFIRM-12 busy关闭入口与原因归类：f.page.locator('#confirmForm')").toBeVisible();
  // 预期 1：归类结论条给出 index-lock 人话结论与处理指引；队列卡片挂起原因按归类呈现「人话结论」条（可重试）
  await expect(f.page.locator('.confirm-classify.k-index-lock').first(), "归类结论条给出 index-lock 人话结论与处理指引；队列卡片挂起原因按归类呈现「人话结论」条（可重试）：f.page.locator('.confirm-classify.k-index-lock').first()").toContainText('git 索引被并发进程占用（瞬时冲突，可重试）', { timeout: 10_000 });
  // 预期 2：面板内错误块保留摘要与完整原始输出（含 index.lock / File exists 关键段），可复制
  await expect(f.page.locator('.confirm-err-summary'), "面板内错误块保留摘要与完整原始输出（含 index.lock / File exists 关键段），可复制：f.page.locator('.confirm-err-summary')").toContainText('Git 失败摘要：自动提交失败');
  await expect(f.page.locator('.confirm-err-full summary'), "面板内错误块保留摘要与完整原始输出（含 index.lock / File exists 关键段），可复制：f.page.locator('.confirm-err-full summary')").toContainText('完整错误');
  await f.page.locator('.confirm-err-full summary').click();
  await expect(f.page.locator('.confirm-err-full pre'), "面板内错误块保留摘要与完整原始输出（含 index.lock / File exists 关键段），可复制：f.page.locator('.confirm-err-full pre')").toContainText('index.lock');
  await expect(f.page.locator('.confirm-err-full pre'), "面板内错误块保留摘要与完整原始输出（含 index.lock / File exists 关键段），可复制：f.page.locator('.confirm-err-full pre')").toContainText('File exists');
  await expect(f.page.locator('#confirmCopyErrBtn'), "面板内错误块保留摘要与完整原始输出（含 index.lock / File exists 关键段），可复制：f.page.locator('#confirmCopyErrBtn')").toBeVisible();
  // 输入：busy 期间（确认并继续 POST 传输层挂起——请求在途不达服务端，按钮同步禁用）
  // 依次用三个关闭入口关闭
  const gates = [Promise.withResolvers(), Promise.withResolvers(), Promise.withResolvers()];
  try {
    // 输入：① 点「确认并继续」（busy 立即生效；开发确认无必答问题），Esc 关闭
    await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/continue`, wait: gates[0].promise, once: true });
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn'), "面板内错误块保留摘要与完整原始输出（含 index.lock / File exists 关键段），可复制：f.page.locator('#confirmContinueBtn')").toBeDisabled();
    // 预期 3：在途期间页面不产生第二个确认请求（busy 门控 + 禁用态页面防线，REQ-20261208-005 决定一：
    // 真实用户无法点击禁用按钮；重复提交的服务端约定在放行后统一验证——三个在途请求只有首见受理）
    assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 1, 'busy 中重复点击不应重复确认');
    await f.page.keyboard.press('Escape');
    // 预期 4：busy 中 Esc 仍可关闭面板（只动 UI，不触网不中断任务）
    await expect(f.page.locator('#confirmForm'), "busy 中 Esc 仍可关闭面板（只动 UI，不触网不中断任务）：f.page.locator('#confirmForm')").toBeHidden();
    // 输入：重开面板再触发 busy，② 底部「关闭」关闭
    await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
    await expect(f.page.locator('#confirmForm'), "busy 中 Esc 仍可关闭面板（只动 UI，不触网不中断任务）：f.page.locator('#confirmForm')").toBeVisible();
    await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/continue`, wait: gates[1].promise, once: true });
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn'), "busy 中 Esc 仍可关闭面板（只动 UI，不触网不中断任务）：f.page.locator('#confirmContinueBtn')").toBeDisabled();
    await f.page.locator('#confirmPanelCancel').click();
    await expect(f.page.locator('#confirmForm'), "busy 中 Esc 仍可关闭面板（只动 UI，不触网不中断任务）：f.page.locator('#confirmForm')").toBeHidden();
    // 输入：重开再触发 busy，③ 头部 ✕ 关闭
    await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
    await expect(f.page.locator('#confirmForm'), "busy 中 Esc 仍可关闭面板（只动 UI，不触网不中断任务）：f.page.locator('#confirmForm')").toBeVisible();
    await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/continue`, wait: gates[2].promise, once: true });
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn'), "busy 中 Esc 仍可关闭面板（只动 UI，不触网不中断任务）：f.page.locator('#confirmContinueBtn')").toBeDisabled();
    await f.page.locator('#confirmPanelClose').click();
    await expect(f.page.locator('#confirmForm'), "busy 中 Esc 仍可关闭面板（只动 UI，不触网不中断任务）：f.page.locator('#confirmForm')").toBeHidden();
  } finally { for (const g of gates) g.resolve(); }
  // 预期 5（REQ-20261208-005 决定一）：放行后三个在途继续请求只有首见受理——其余被服务端同条目
  // 互斥拒绝，不产生第二个确认任务、不重复写确认事件（服务端防线）
  await expect.poll(() => {
    try { return Object.values(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks).at(-1)?.status ?? null; } catch { return null; }
  }, { timeout: 20_000, message: '放行后受理的确认任务应完成闭环' }).toBe('done');
  const tasksLedger = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks;
  assert.equal(Object.keys(tasksLedger).length, 1, `重复的在途确认不得产生第二个任务（实际任务账本：${JSON.stringify(Object.keys(tasksLedger))}）`);
  assert.equal((i_confirmRecord(f).events || []).filter(e => e.kind === 'confirmed').length, 1, '重复的在途确认不得重复写确认事件');
});

/**
 * 场景：归属待确认未选全时确认被前端拦截；逐项归属后确认载荷只携带计入路径；
 * 声明后内容已变（指纹过期）转入「先重新核验」。
 * 输入：【文件】开发确认（快照预留 .gitignore/package.json），声明后 src/feature.js 被改动，
 * 另有归属待确认路径 agent-team-board/data/shared/scratch.md。【界面】未选归属直接确认 →
 * 逐项「计入/排除」并填说明后确认。
 * 预期：未选全零确认请求且提示须补选；确认恰一次，载荷=声明指纹+说明+仅 include 路径；
 * 内容已变后继续按钮禁用并指向重新核验。
 * 单号 REQ-20261031-004（来源 confirm-lifecycle-migration.mjs#fileAttributionRequiresEveryUndeterminedPathAndSendsOnlyIncludedOnes）。
 * 单号：REQ-20261031-004。 */
test('SC-CONFIRM-13 归属未选全拦截与 include 载荷', async function test_SC_CONFIRM_13_归属未选全拦截与_include_载荷(t) {
  // 输入：开发确认——两条看板共享路径（runtime/scratch.md、runtime/scratch2.md）为归属待确认；
  // 指纹声明 scratch.md 为 v1 内容、磁盘已改 v2（声明后内容变化 → 过期）
  const sha1 = (text) => createHash('sha1').update(text).digest('hex');
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js',
      '?? agent-team-board/data/shared/scratch.md', '?? agent-team-board/data/shared/scratch2.md'],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      const ledgerFile = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
      const ledger = JSON.parse(fs.readTextFile(ledgerFile));
      ledger.items[i_CONFIRM_ID].fingerprint.files['agent-team-board/data/shared/scratch.md'] = sha1('scratch v1\n');
      fs.writeFileSync(ledgerFile, JSON.stringify(ledger, null, 2));
      fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/shared/scratch.md`, 'scratch v2\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/shared/scratch2.md`, 'scratch2 内容\n');
    },
  });
  // 输入：① 未选归属直接点「确认并继续」
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：前端拦截——须补选提示可见、零确认请求
  await expect(f.page.locator('#confirmForm #confirmUnresolved'), "前端拦截——须补选提示可见、零确认请求：f.page.locator('#confirmForm #confirmUnresolved')").toBeVisible();
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 0, '归属未选全不得发确认请求');
  // 输入：② 逐项归属：scratch.md 计入、scratch2.md 排除；填写说明后确认
  await f.page.locator('[data-confirm-attr="agent-team-board/data/shared/scratch.md"]').selectOption('include');
  await f.page.locator('[data-confirm-attr="agent-team-board/data/shared/scratch2.md"]').selectOption('exclude');
  await f.page.locator('#confirmNote').fill('人工确认');
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 2：恰一次确认，载荷指纹=声明指纹、说明原样、include 只含计入路径
  const calls = f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`);
  assert.equal(calls.length, 1, '选全归属后才发送一次确认');
  assert.deepEqual(JSON.parse(calls[0].body), {
    fingerprint: i_confirmRecord(f).fingerprint, note: '人工确认', include: ['agent-team-board/data/shared/scratch.md'],
  }, '载荷只携带计入路径与声明指纹');
  // 预期 3：声明后内容已变 → 需重新核验：继续按钮禁用并指向「重新核验」
  await expect(f.page.locator('#confirmContinueBtn'), "声明后内容已变 → 需重新核验：继续按钮禁用并指向「重新核验」：f.page.locator('#confirmContinueBtn')").toBeDisabled();
  await expect(f.page.locator('#confirmContinueBtn'), "声明后内容已变 → 需重新核验：继续按钮禁用并指向「重新核验」：f.page.locator('#confirmContinueBtn')").toHaveAttribute('title', /先「重新核验」/);
});

/**
 * 场景：面板关闭后迟到的确认成功不向已关闭面板发布「已确认恢复」，服务端真实结果仍落账。
 * 输入：【文件】开发确认（无归属待确认路径；项目未配置测试脚本——服务端按声明文件范围核验后
 * 真实补交恢复）。【界面】确认响应被闸门挂起期间 Esc 关闭面板，再放行迟到成功响应。
 * 预期：记录真实 resolved；全程不出现「已确认恢复」toast（迟到成功不得发布到已关闭面板）。
 * 单号：BUG-20261213-001、REQ-20261031-004（来源 confirm-lifecycle-migration.mjs#closingDuringRealTaskReadDoesNotPublishLateSuccess）。
 */
test('SC-CONFIRM-14 关闭后迟到成功不发布', async function test_SC_CONFIRM_14_关闭后迟到成功不发布(t) {
  // 输入：开发确认（无归属待确认路径）；项目未配置测试脚本（服务端按声明文件范围核验）；
  // 补交提交后由 Git 读取实际工作区状态，复验据此观察到文件已入库
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }, null, 2) + '\n');
    },
  });
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/continue`, phase: 'response', wait: gate.promise, once: true });
  try {
    // 输入：① 点「确认并继续」（busy 中）后用 Esc 关闭面板
    await f.page.locator('#confirmContinueBtn').click();
    await expect(f.page.locator('#confirmContinueBtn'), "SC-CONFIRM-14 关闭后迟到成功不发布：f.page.locator('#confirmContinueBtn')").toBeDisabled();
    await f.page.keyboard.press('Escape');
    await expect(f.page.locator('#confirmForm'), "SC-CONFIRM-14 关闭后迟到成功不发布：f.page.locator('#confirmForm')").toBeHidden();
    // 输入：② 释放迟到的成功响应
    gate.resolve();
    await expect.poll(() => f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).filter(r => r.response).length, { message: "SC-CONFIRM-14 关闭后迟到成功不发布：() => f.requests('POST', `/api/confirms/${t_CONFIRM_ID}/continue`).filter(r => r.response).length" }).toBe(1);
    // 预期 1：服务端真实恢复（记录 resolved）——迟到成功确已发生
    await expect.poll(() => i_confirmRecord(f).state, { message: "服务端真实恢复（记录 resolved）——迟到成功确已发生：() => t_confirmRecord(f).state" }).toBe('resolved');
    // 预期 2：任务模块处理确认列表的恢复结果后，迟到成功仍不发布提示。
    await expect(f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`), '确认列表应移除已恢复的待确认项').toHaveCount(0);
    await expect(f.page.locator('#confirmForm'), '迟到成功不得重新打开确认面板').toBeHidden();
    await expect(f.page.locator('#toast'), '迟到成功不得向已关闭的确认面板发布成功提示').not.toContainText('已确认恢复');
  } finally { gate.resolve(); }
});

/**
 * 场景：确认任务进度按阶段条呈现——运行到测试阶段显示「测试运行中」与当前步标记、
 * 已运行秒数与 3600 秒上限；任务结束后不再显示进行中进度。
 * 输入：【文件】确认账本挂一条 running/continue/stage=test 的任务（开始时间固定），
 * 时钟冻结在开始后 5 秒；随后任务转 finished。【界面】打开确认面板读进度行。
 * 预期：进度行含阶段文案、已运行 5 秒、上限 3600 秒；终态后进度行消失。
 * 单号 REQ-20261031-004（来源 app-presentation-completion.mjs#confirmationProgressKeepsStageAndTimeoutRules）。
 * REQ-20261102-001 修订：同文件新增 page.clock 用例后 fake 计时器经浏览器 context 持久注入，
 * 本用例页面加载即 fake、冻结后周期轮询停摆——进度卡改由页签重入主动渲染（断言值不变）。
 * 单号：REQ-20261031-004；REQ-20261102-001。 */
test('SC-CONFIRM-15 确认任务阶段进度与终态收敛', async function test_SC_CONFIRM_15_确认任务阶段进度与终态收敛(t) {
  // 输入：【文件】确认账本挂一条 running/continue/stage=test 的任务（开始时间固定），  时钟冻结在开始后 5 秒；随后任务转 finished。【界面】打开确认面板读进度行。
  const seedTask = (fs, task) => {
    i_seedDevelopConfirm(fs);
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`, JSON.stringify({ version: 1, tasks: { [i_CONFIRM_ID]: task } }));
  };
  const running = { taskId: 'task-run', itemId: i_CONFIRM_ID, status: 'running', action: 'continue', stage: 'test', startedAt: '2026-10-08T04:00:00.000Z' };
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'],
    seed(fs) { seedTask(fs, running); },
  });
  await i_pausePageClock(t, f, { installAt: '2026-10-08T04:00:00Z', pauseAt: '2026-10-08T04:00:05Z' }); // 统一入口：冻结在 startedAt+5 秒（「已运行 5 秒」断言依赖该读数）
  // 输入：页签重入任务页（fake 时钟下周期轮询冻结，改由切页主动拉取渲染进度卡）
  await f.page.getByRole('button', { name: '需求', exact: true }).click();
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  // 预期 1：任务卡片进度呈现阶段、已运行秒数与默认上限（队列卡为进度数据源）
  const page = f.page.locator('body');
  await expect(page, "任务卡片进度呈现阶段、已运行秒数与默认上限（队列卡为进度数据源）：page").toContainText('测试运行中');
  await expect(page, "任务卡片进度呈现阶段、已运行秒数与默认上限（队列卡为进度数据源）：page").toContainText('已运行 5 秒');
  await expect(page, "任务卡片进度呈现阶段、已运行秒数与默认上限（队列卡为进度数据源）：page").toContainText('超时上限 3600 秒');
  // 预期 2：任务结束后不再显示进行中进度
  const ledgerFile = `${i_BOARD_ROOT}/runtime/confirms/tasks.json`;
  const ledger = JSON.parse(f.environment.fs.readTextFile(ledgerFile));
  ledger.tasks[i_CONFIRM_ID] = { ...running, status: 'finished' };
  f.environment.fs.writeTextFile(ledgerFile, JSON.stringify(ledger));
  await f.page.locator('#confirmPanelClose').click();
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  // 输入（续）：页签重入任务页——fake 时钟下周期轮询冻结，队列卡终态由切页主动拉取刷新
  await f.page.getByRole('button', { name: '需求', exact: true }).click();
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(f.page.locator('body'), "任务结束后不再显示进行中进度：f.page.locator('body')").not.toContainText('测试运行中');
});

/**
 * 场景：续跑提示卡只属于当前打开的分析确认项（开发确认面板无卡）；复制失败后提示词原文
 * 保留并可重试恢复。
 * 输入：【文件/权限】分析确认答齐确认成功；撤销剪贴板写权限后点「重新复制」，再恢复权限重试。
 * 预期：开发确认面板无续跑卡；失败 toast 说明复制失败且提示词原文保留；恢复权限后重试复制成功。
 * 单号 REQ-20261031-004（来源 app-presentation-completion.mjs#resumeCardOnlyBelongsToOpenAnalysisItem）。
 * 单号：REQ-20261031-004。 */
test('SC-CONFIRM-16 续跑卡归属与复制失败保留', async function test_SC_CONFIRM_16_续跑卡归属与复制失败保留(t) {
  // 输入：开发确认面板（无分析确认）
  const dev = await i_openConfirmation(t, 'develop', { gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] });
  await expect(dev.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ }), "SC-CONFIRM-16 续跑卡归属与复制失败保留：dev.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ })").toHaveCount(0, { message: '开发确认面板不得出现分析续跑卡' });
  await dev.page.locator('#confirmPanelCancel').click();

  // 输入：分析确认答齐并确认成功，出现续跑卡（REQ-20261201-012：运行记录去批次编号，
  // 续跑提示词由 /api/refine/current 按 loop 运行实时生成）
  const f = await i_openConfirmation(t, 'analyze', { seed(fs) {
    i_seedAnalysisConfirm(fs);
    const runPath = `${i_BOARD_ROOT}/runtime/refine/runs/run-20261008-120000-0202/run.json`;
    const run = JSON.parse(fs.readTextFile(runPath));
    delete run.batchId;
    fs.writeFileSync(runPath, JSON.stringify(run));
  } });
  await f.page.locator('[data-cq="Q1"]').fill('采用方案A');
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { message: "SC-CONFIRM-16 续跑卡归属与复制失败保留：() => t_confirmRecord(f).state" }).toBe('confirmed');
  await expect(f.page.locator('#confirmResumeCard'), "SC-CONFIRM-16 续跑卡归属与复制失败保留：f.page.locator('#confirmResumeCard')").toContainText('重新复制');
  const prompt = await i_clipboard(f);
  const promptReads = f.requests('GET', '/api/refine/current').length;

  // 输入：注入剪贴板门面写入失败（外部边界：页面生产代码经门面写剪贴板）后点「重新复制」
  await liteBrowser.t_clipboard.t_mock({ writeError: new Error('clipboard blocked') });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  await f.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ }).click();
  // 预期 1：失败说明可见（复制失败不静默），提示词原文保留在卡内
  await expect(f.page.locator('#confirmResumeCard'), "失败说明可见（复制失败不静默），提示词原文保留在卡内：f.page.locator('#confirmResumeCard')").toContainText(/复制失败/);
  await expect(f.page.locator('#confirmResumeCard'), "失败说明可见（复制失败不静默），提示词原文保留在卡内：f.page.locator('#confirmResumeCard')").toContainText('/mock/project');

  // 输入：恢复剪贴板（卸载内存剪贴板回到透传）后重试复制
  await liteBrowser.t_clipboard.t_unmock();
  await f.page.locator('#confirmResumeCard').getByRole('button', { name: /重新复制/ }).click();
  // 预期 2：重试复制恢复同一份提示词，且不重复确认
  await expect.poll(() => i_clipboard(f), { message: "重试复制恢复同一份提示词，且不重复确认：() => t_clipboard(f)" }).toBe(prompt);
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 1, '重新复制不得重复确认');
  assert.equal(f.requests('GET', '/api/refine/current').length, promptReads, '重新复制应复用原提示词，不重复读取批次');
});

const f_npmCmd = (status, stdout = '', stderr = '') => ({
  i_runSync: () => ({ status, stdout, stderr }),
  i_run: (argv, ctx, child) => {
    if (stderr) child.stderr.write(stderr);
    if (stdout) child.stdout.write(stdout);
    child.emit('exit', status, null);
    child.emit('close', status, null);
  },
});

// REQ-20261110-002 起确认闭环直连 node --test <本单涉及用例>（不再 npm test 全量）：
// 确认世界统一播种本单涉及测试文件（untracked 候选形态——确认并继续补交后自然并入涉及集）。
const f_SCOPED_TEST = 'scripts/tests/mock-scoped.test.mjs';
const f_seedScopedDirty = (fs) => {
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_SCOPED_TEST}`, "import { test } from 'node:test';\ntest('涉及用例', () => {});\n");
};

/**
 * 场景：开发确认「重新核验」真实执行（补交候选重算 + 测试复验）并刷新指纹结论；
 * 重新核验不隐式确认继续。
 * 输入：【文件/命令】开发确认种子 + 可通过的测试脚本（用户级 npm 命令模拟 npm test 成功）。
 * 【界面】点「重新核验」，重开面板检查核验结果。
 * 预期：核验后记录带结论与时间戳、候选清零；记录仍挂起且不发送继续请求。
 * 单号 REQ-20261031-004（来源 confirms-verify.mjs#verifyTaskRefreshesFingerprint）。
 * 单号：REQ-20261031-004。 */
test('SC-CONFIRM-18 重新核验刷新指纹且不隐式继续', async function test_SC_CONFIRM_18_重新核验刷新指纹且不隐式继续(t) {
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [], // 核验即补交后工作区干净
    seed(fs) { i_seedDevelopConfirm(fs); },
    setup() {
      mgr.t_defineUserCommand('npm', f_npmCmd(0, 'ok\n'));
    },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  // 预期 1：核验真实执行——记录落核验结论与时间戳
  await expect.poll(() => i_confirmRecord(f).verify?.lastCheckAt, { timeout: 15_000 , message: "核验真实执行——记录落核验结论与时间戳：() => t_confirmRecord(f).verify?.lastCheckAt"}).toBeTruthy();
  // 预期 2：候选清零（补交把全部候选路径入库，工作区干净）
  await expect.poll(() => (i_confirmRecord(f).verify?.remaining || []).length, { timeout: 15_000 , message: "候选清零（补交把全部候选路径入库，工作区干净）：() => (t_confirmRecord(f).verify?.remaining || []).length"}).toBe(0);
  await expect(f.page.locator('#confirmForm'), "候选清零（补交把全部候选路径入库，工作区干净）：f.page.locator('#confirmForm')").toContainText('最近核验');
  assert.equal(i_confirmRecord(f).state, 'waiting', '重新核验不得隐式解除挂起');
  assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 0, '核验动作不得提交继续请求');
});

/**
 * 场景：确认并继续真实补交入库——测试通过即恢复队列（resolved + 提交落账）；测试失败保持
 * 挂起并呈现失败原因，重试（测试转好）后恢复。
 * 输入：【文件/命令】两段：涉及用例失败段与成功段（REQ-20261110-002 起测试复验直连
 * node --test，node 命令替身切换回包；候选含本单测试文件保证涉及集非空；npm 替身成功保留
 * 防实现透传）。
 * 【界面】失败段点确认并继续看拒绝；换成功命令后重试。
 * 预期：失败段记录仍 waiting、核验结论含失败；成功段 resolved 且 Git 账本产生补交提交。
 * 单号 REQ-20261031-004（来源 confirms-verify.mjs#continueCommitsAndResolves、continueFailsWhenNpmTestFails）。
 * 单号：REQ-20261110-002；REQ-20261031-004。 */
test('SC-CONFIRM-19 测试失败时继续被拒绝', async function test_SC_CONFIRM_19_测试失败时继续被拒绝(t) {
  let f;
  const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js', `?? ${f_SCOPED_TEST}`];
  f = await i_openConfirmation(t, 'develop', {
    gitChanges: dirty,
    seed(fs) { i_seedDevelopConfirm(fs); f_seedScopedDirty(fs); },
    setup() {
      mgr.t_defineUserCommand('npm', f_npmCmd(0, 'ok\n'));
      mgr.t_defineUserCommand('node', f_npmCmd(1, '', '测试失败：断言不通过\n'));
    },
  });
  // 输入：点「确认并继续」（测试失败）
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：测试失败不能恢复——记录仍 waiting，核验结论含测试失败原因
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000 , message: "测试失败不能恢复——记录仍 waiting，核验结论含测试失败原因：() => t_confirmRecord(f).state"}).toBe('waiting');
  await expect.poll(() => (i_confirmRecord(f).verify?.reasons || []).some((r) => /测试/.test(r)), { timeout: 20_000 , message: "测试失败不能恢复——记录仍 waiting，核验结论含测试失败原因：() => (t_confirmRecord(f).verify?.reasons || []).some((r) => /测试/.test(r))"}).toBe(true);
  // 预期 2：后台核验任务终态失败（npm 退出码 1），不静默成功（账本异步落盘，容错读交 poll 重试）
  await expect.poll(() => i_confirmTaskRecord(f)?.status, { timeout: 20_000 , message: "后台核验任务终态失败（npm 退出码 1），不静默成功（账本异步落盘，容错读交 poll 重试）：() => t_confirmTaskRecord(f)?.status"}).toBe('done');
  const task = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/tasks.json`)).tasks[i_CONFIRM_ID];
  assert.equal(task.result.ok, false, '失败任务结论不得伪成功');
});

/**
 * 场景：分析答复的选择/相同文本/补充/独立文本和空值在正式表单归一。
 * 输入：【文件】Q1有方案A选项、Q2可空；【界面】逐世界填写并保存草稿。
 * 预期：空白不发送，其余分别为方案A、方案A、方案A（补充：补充）、独立答复；Q2空值不携带，零隐式继续。
 * 单号：REQ-20261031-004；来源input-rule-completion.mjs#analysisAnswerMergeAndEmptyFiltering。
 */
test('SC-CONFIRM-20 分析答复归一完整矩阵', async function test_SC_CONFIRM_20_分析答复归一完整矩阵(t) {
  // 输入：【文件】Q1有方案A选项、Q2可空；【界面】逐世界填写并保存草稿。
  for (const [picked, text, expected] of [[false, ' ', null], [true, '', '方案 A'], [true, ' 方案 A ', '方案 A'], [true, ' 补充 ', '方案 A（补充：补充）'], [false, ' 独立答复 ', '独立答复']]) {
    const f = await i_openConfirmation(t);
    if (picked) await f.page.locator('input[name="cq-Q1"][value="方案 A"]').check();
    await f.page.locator('[data-cq="Q1"]').fill(text);
    await f.page.locator('#confirmDraftBtn').click();
    if (expected === null) {
      await expect(f.page.locator('#confirmPanelMsg'), "SC-CONFIRM-20 分析答复归一完整矩阵：f.page.locator('#confirmPanelMsg')").toContainText(/至少|必答|填写/);
      assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/answer`).length, 0, '空白答案不发送');
    } else {
      await expect(f.page.locator('#confirmPanelMsg'), "SC-CONFIRM-20 分析答复归一完整矩阵：f.page.locator('#confirmPanelMsg')").toContainText('草稿已保存');
      assert.equal(i_confirmRecord(f).questions[0].answer, expected, '选择与补充应按约定去重归一');
      assert.deepEqual(JSON.parse(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/answer`)[0].body), { answers: [{ q: 'Q1', text: expected }] }, '载荷只包含有效答案，不携带空Q2');
    }
    assert.equal(f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/continue`).length, 0, '保存归一不能隐式继续');
  }
});

/**
 * 场景：开发确认观察循环在关闭后停止；默认核验观察器遇终态即返回。
 * 输入：【文件】开发确认、真实项目测试脚本；【命令】npm测试进程通过闸门停在运行态；【界面】确认后首次任务读取在途时Esc关闭，再放行；另一轮点重新核验并等待成功。
 * 预期：关闭分支仅观察一次，后续无空转和迟到成功提示；默认观察器读取done且显示真实核验结果。
 * 单号：REQ-20261031-004；来源confirm-lifecycle-migration.mjs#W1、W2。
 */
test('SC-CONFIRM-21 关闭停止观察与默认终态返回', async function test_SC_CONFIRM_21_关闭停止观察与默认终态返回(t) {
  // 输入：【文件】开发确认、真实项目测试脚本；【命令】npm测试进程通过闸门停在运行态；【界面】确认后首次任务读取在途时Esc关闭，再放行；另一轮点重新核验并等待成功。
  for (const close of [true, false]) {
    const run = Promise.withResolvers(), read = Promise.withResolvers();
    let f;
    const dirty = ['?? .gitignore', '?? package.json', '?? src/feature.js'];
    f = await i_openConfirmation(t, 'develop', {
      gitChanges: close ? dirty : [],
      seed(fs) { i_seedDevelopConfirm(fs); },
      setup() {
        mgr.t_defineUserCommand('npm', {
          i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
          i_run(argv, ctx, child) { run.promise.then(() => { child.emit('exit', 0, null); child.emit('close', 0, null); }); },
        });
      },
    });
    await i_installPageClock(t, f); // 统一入口：安装保持流动的页面时钟（fastForward 可确定性触发观察器到点计时）
    const endpoint = `/api/confirms/${i_CONFIRM_ID}/task`;
    if (close) await f.environment.http.injectFault({ method: 'GET', path: endpoint, phase: 'response', wait: read.promise, once: true });
    try {
      if (close) {
        await f.page.locator('#confirmContinueBtn').click();
        try {
          await expect.poll(() => f.requests('GET', endpoint).length, { timeout: 20_000 , message: "SC-CONFIRM-21 关闭停止观察与默认终态返回：() => f.requests('GET', endpoint).length"}).toBe(1);
        } catch (error) {
          const calls = f.environment.http.requests.filter(r => r.path.includes('/confirms')).map(r => ({ method: r.method, path: r.path, response: r.serverResponse?.status }));
          throw new Error(`确认任务未开始观察：${await f.page.locator('#confirmPanelMsg').innerText()}；请求 ${JSON.stringify(calls)}`, { cause: error });
        }
        await f.page.keyboard.press('Escape'); await expect(f.page.locator('#confirmForm'), "SC-CONFIRM-21 关闭停止观察与默认终态返回：f.page.locator('#confirmForm')").toBeHidden();
        read.resolve();
        await expect.poll(() => f.requests('GET', endpoint).filter(r => !!r.response).length, { message: "SC-CONFIRM-21 关闭停止观察与默认终态返回：() => f.requests('GET', endpoint).filter(r => !!r.response).length" }).toBe(1);
        await f.page.clock.fastForward(5000);
        assert.equal(f.requests('GET', endpoint).length, 1, '关闭后停止谓词应结束观察，不继续空转');
        await expect(f.page.locator('#toast'), "SC-CONFIRM-21 关闭停止观察与默认终态返回：f.page.locator('#toast')").not.toContainText('已确认恢复');
      } else {
        run.resolve();
        await f.page.locator('#confirmVerifyBtn').click();
        await expect(f.page.locator('#toast'), "SC-CONFIRM-21 关闭停止观察与默认终态返回：f.page.locator('#toast')").toContainText('核验通过', { timeout: 20_000 });
        const tasks = f.requests('GET', endpoint);
        assert.equal(tasks.length, 1, '默认观察器首次读到终态即结束');
        assert.equal(tasks[0].serverResponse.json.task.status, 'done', '观察返回真实完成任务');
        assert.equal(tasks[0].serverResponse.json.task.result.ok, true, '默认观察器应采用真实核验结果');
      }
    } finally {
      read.resolve(); run.resolve();
      await expect.poll(() => i_confirmTaskRecord(f)?.status, { timeout: 20_000 , message: "SC-CONFIRM-21 关闭停止观察与默认终态返回：() => t_confirmTaskRecord(f)?.status"}).not.toBe('running');
    }
  }
});

/**
 * 场景：已确认分析项读取空提示词时不复制，在途重复点击只读取一次，可重新获取。
 * 输入：【文件】已确认分析记录及空白批次prompt；【网络】显式复制后的真实current响应闸门；【界面】点击复制并在原坐标再点一次，放行后重新获取。
 * 预期：在途无第二次获取，空提示词明确反馈且剪贴板基线不变；重新获取恢复可用，零确认或创建请求。
 * 单号：REQ-20261031-004；来源confirms-completion.mjs#resumeFetchSingleFlightAndEmptyPromptNeverCopies。
 */
test('SC-CONFIRM-22 空续跑提示词与读取单飞', async function test_SC_CONFIRM_22_空续跑提示词与读取单飞(t) {
  // 输入：【文件】已确认分析记录及空白批次prompt；【网络】显式复制后的真实current响应闸门；【界面】点击复制并在原坐标再点一次，放行后重新获取。
  const f = await i_openConfirmation(t, 'analyze', { seed(fs) {
    i_seedAnalysisConfirm(fs);
    const ledgerFile = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`, ledger = JSON.parse(fs.readTextFile(ledgerFile));
    ledger.items[i_CONFIRM_ID].state = 'confirmed'; fs.writeFileSync(ledgerFile, JSON.stringify(ledger));
    const batchFile = `${i_BOARD_ROOT}/runtime/refine/batches/RFB-20261008-001/batch.json`, batch = JSON.parse(fs.readTextFile(batchFile));
    batch.prompt = '  \n '; fs.writeFileSync(batchFile, JSON.stringify(batch));
  } });
  await i_pausePageClock(t, f); // REQ-20261208-006：时钟经统一入口安装并暂停，随例恢复
  await liteBrowser.t_clipboard.t_mock({ text: '空提示词不能覆盖' }); // REQ-20261208-005：预置经剪贴板门面
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); }); // 本例装配的内存剪贴板随例卸载
  const gate = Promise.withResolvers(), before = f.requests('GET', '/api/refine/current').length;
  await f.environment.http.injectFault({ method: 'GET', path: '/api/refine/current', phase: 'response', wait: gate.promise, once: true });
  try {
    const button = f.page.locator('#confirmResumeCopy'), rect = await button.boundingBox();
    await button.click(); await expect(f.page.locator('#confirmResumeCard'), "SC-CONFIRM-22 空续跑提示词与读取单飞：f.page.locator('#confirmResumeCard')").toContainText('正在获取');
    await f.page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
    assert.equal(f.requests('GET', '/api/refine/current').length, before + 1, '在途只能获取一次');
    gate.resolve(); await expect(f.page.locator('#confirmResumeCard'), "SC-CONFIRM-22 空续跑提示词与读取单飞：f.page.locator('#confirmResumeCard')").toContainText('提示词为空');
    assert.equal(await i_clipboard(f), '空提示词不能覆盖', '空白提示词不能触发复制');
    await expect(f.page.locator('#confirmResumeRefetch'), "SC-CONFIRM-22 空续跑提示词与读取单飞：f.page.locator('#confirmResumeRefetch')").toBeEnabled(); await f.page.locator('#confirmResumeRefetch').click();
    await expect.poll(() => f.requests('GET', '/api/refine/current').length, { message: "SC-CONFIRM-22 空续跑提示词与读取单飞：() => f.requests('GET', '/api/refine/current').length" }).toBe(before + 2);
    await expect(f.page.locator('#confirmResumeRefetch'), "SC-CONFIRM-22 空续跑提示词与读取单飞：f.page.locator('#confirmResumeRefetch')").toBeEnabled();
    assert.equal(f.requests('POST', /./).length, 0, '获取和重试不能重复确认或创建');
  } finally { gate.resolve(); }
});


/**
 * 场景：批量归属只作用于未入库待定项，已入库路径不进入选择，排除后范围摘要减少。
 * 输入：【文件】本单feature、待定共享external.md和已提交共享committed.md；【Git】已提交路径不在工作树差异；【界面】全部计入，再逐项排除external。
 * 预期：已入库项无归属控件；计入仅external使补交2个路径，排除后1个；浏览和归属编辑不发确认、不写文件。
 * 单号：REQ-20261031-004；来源app-rules-completion.mjs#attributionExcludesCommittedPaths。
 */
test('SC-CONFIRM-23 批量归属排除已入库路径与摘要', async function test_SC_CONFIRM_23_批量归属排除已入库路径与摘要(t) {
  // 输入：【文件】本单feature、待定共享external.md和已提交共享committed.md；【Git】已提交路径不在工作树差异；【界面】全部计入，再逐项排除external。
  const external = 'agent-team-board/data/shared/external.md', committed = 'agent-team-board/data/shared/committed.md';
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: ['?? src/feature.js', `?? ${external}`],
    seed(fs) {
      i_seedDevelopConfirm(fs); fs.writeFileSync(`${i_PROJECT_ROOT}/${external}`, '待定文件\n'); fs.writeFileSync(`${i_PROJECT_ROOT}/${committed}`, '已入库文件\n');
      const file = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`, ledger = JSON.parse(fs.readTextFile(file));
      ledger.items[i_CONFIRM_ID].pendingManual = [committed]; ledger.items[i_CONFIRM_ID].fingerprint.files[committed] = createHash('sha1').update('已入库文件\n').digest('hex');
      fs.writeFileSync(file, JSON.stringify(ledger));
    },
    async setup(env) { await env.git.i_run(['commit', '--only', '-m', `fix: 已入库共享路径 ${i_CONFIRM_ID}`, '--', committed]); },
  });
  assert.equal(f.environment.git.i_isCommitted(committed), true, '环境应具有已入库路径事实');
  await expect(f.page.locator(`[data-confirm-attr="${committed}"]`), "SC-CONFIRM-23 批量归属排除已入库路径与摘要：f.page.locator(`[data-confirm-attr=\"${committed}\"]`)").toHaveCount(0);
  await expect(f.page.locator('#confirmForm .cfile-path').filter({ hasText: committed }), "SC-CONFIRM-23 批量归属排除已入库路径与摘要：f.page.locator('#confirmForm .cfile-path').filter({ hasText: committed })").toHaveCount(0);
  await expect(f.page.locator(`[data-confirm-attr="${external}"]`), "SC-CONFIRM-23 批量归属排除已入库路径与摘要：f.page.locator(`[data-confirm-attr=\"${external}\"]`)").toHaveValue('');
  await f.page.locator('[data-confirm-batch="include"]').click();
  await expect(f.page.locator(`[data-confirm-attr="${external}"]`), "SC-CONFIRM-23 批量归属排除已入库路径与摘要：f.page.locator(`[data-confirm-attr=\"${external}\"]`)").toHaveValue('include');
  await expect(f.page.locator('#confirmScopeSummary'), "SC-CONFIRM-23 批量归属排除已入库路径与摘要：f.page.locator('#confirmScopeSummary')").toContainText('将补交 2 个路径');
  await f.page.locator(`[data-confirm-attr="${external}"]`).selectOption('exclude');
  await expect(f.page.locator('#confirmScopeSummary'), "SC-CONFIRM-23 批量归属排除已入库路径与摘要：f.page.locator('#confirmScopeSummary')").toContainText('将补交 1 个路径');
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${committed}`), '已入库文件\n', '归属编辑不能修改已入库文件');
  assert.equal(f.environment.fs.readTextFile(`${i_PROJECT_ROOT}/${external}`), '待定文件\n', '排除仅编辑本次范围，不能写工作文件');
  assert.equal(f.requests('POST', /./).length, 0, '编辑归属不应隐式确认补交');
});

/** 场景：草稿 / 保持挂起成功提示在详情回读后驻留——反馈区在面板静态壳（#confirmForm 与
 * 尾区之间、处理说明下方按钮区上方），重读重建表单不丢提示；节点身份稳定唯一且
 * role/aria-live 保持。
 * 输入：【界面】分析确认 Q1 作答后保存草稿（动作前记下反馈节点引用）；开发形态填说明后保持
 * 挂起。
 * 预期：成功提示在详情回读后仍在；重渲染前后反馈节点同一、无重复、role/aria-live 保持；视觉
 * 位置不变（说明下方、按钮区上方）；保持挂起说明落盘且记录保持挂起。
 * 单号：BUG-20261031-002（来源 bug-20261031-002.test.mjs B1/B2）。 */
test('SC-CONFIRM-24 成功提示详情回读后驻留', async function test_SC_CONFIRM_24_成功提示详情回读后驻留(t) {
  // 输入：分析确认记录，Q1 作答后保存草稿；动作前以 ElementHandle 记下反馈节点引用
  //（REQ-20261208-005：节点身份比较改用测试进程持有的句柄，不再往页面挂 window 临时对象）
  const f = await i_openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('驻留验证');
  const msgBefore = await f.page.locator('#confirmPanelMsg').elementHandle();
  await f.page.locator('#confirmDraftBtn').click();
  // 预期 1：成功提示写入，详情回读确实发生后提示仍在
  await expect(f.page.locator('#confirmPanelMsg'), "成功提示写入，详情回读确实发生后提示仍在：f.page.locator('#confirmPanelMsg')").toContainText('草稿已保存');
  await expect.poll(() => f.requests('GET', `/api/confirms/${i_CONFIRM_ID}`).length, { message: "成功提示写入，详情回读确实发生后提示仍在：() => f.requests('GET', `/api/confirms/${t_CONFIRM_ID}`).length" }).toBeGreaterThan(1);
  await expect(f.page.locator('#confirmPanelMsg'), "成功提示写入，详情回读确实发生后提示仍在：f.page.locator('#confirmPanelMsg')").toContainText('草稿已保存');
  // 预期 2：重渲染前后反馈节点同一、无重复 id、role/aria-live 保持
  const nodeAfter = await f.page.locator('#confirmPanelMsg').evaluateHandle((el) => el);
  const identity = {
    same: await f.page.evaluate(([before, after]) => before === after, [msgBefore, nodeAfter]),
    count: await f.page.locator('#confirmPanelMsg').count(),
    role: await f.page.locator('#confirmPanelMsg').getAttribute('role'),
    live: await f.page.locator('#confirmPanelMsg').getAttribute('aria-live'),
  };
  assert.equal(identity.same, true, '详情重渲染前后反馈节点必须是同一 DOM 节点（live region 身份稳定）');
  assert.equal(identity.count, 1, '反馈节点不得重复（不得生成第二个 #confirmPanelMsg）');
  assert.equal(identity.role, 'status', 'role=status 保持');
  assert.equal(identity.live, 'polite', 'aria-live=polite 保持');
  // 预期 3：视觉位置不变——处理说明下方、按钮区上方
  const order = await f.page.evaluate(() => {
    const note = document.querySelector('#confirmNote').closest('label');
    const msg = document.querySelector('#confirmPanelMsg');
    const foot = document.querySelector('#confirmFormFoot footer');
    const after = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    return { noteMsg: after(note, msg), msgFoot: after(msg, foot) };
  });
  assert.ok(order.noteMsg && order.msgFoot, '反馈区应在处理说明下方、按钮区上方');
  assert.equal(i_confirmRecord(f).state, 'waiting', '保存草稿不解除阻塞');
  // 输入：开发形态填写说明后保持挂起
  const f2 = await i_openConfirmation(t, 'develop', { gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] });
  await f2.page.locator('#confirmNote').fill('稍后核对');
  await f2.page.locator('#confirmKeepBtn').click();
  // 预期 4：保持挂起成功提示同样在详情回读后驻留，说明落盘且记录保持挂起
  await expect(f2.page.locator('#confirmPanelMsg'), "保持挂起成功提示同样在详情回读后驻留，说明落盘且记录保持挂起：f2.page.locator('#confirmPanelMsg')").toContainText('已保持挂起');
  await expect.poll(() => f2.requests('GET', `/api/confirms/${i_CONFIRM_ID}`).length, { message: "保持挂起成功提示同样在详情回读后驻留，说明落盘且记录保持挂起：() => f2.requests('GET', `/api/confirms/${t_CONFIRM_ID}`).length" }).toBeGreaterThan(1);
  await expect(f2.page.locator('#confirmPanelMsg'), "保持挂起成功提示同样在详情回读后驻留，说明落盘且记录保持挂起：f2.page.locator('#confirmPanelMsg')").toContainText('已保持挂起');
  assert.equal(i_confirmRecord(f2).keepNote, '稍后核对', '保持挂起说明应落盘');
  assert.equal(i_confirmRecord(f2).state, 'waiting', '记录应保持挂起');
});

/** 场景：旧反馈即时让位——面板内开始输入即清空上一次动作反馈；新动作开始（响应闸门确定性）
 * 即清空旧反馈，完成后显示本次结果并驻留。
 * 输入：【界面】草稿成功提示显示后在处理说明开始输入；保持挂起请求挂起中点击，放行响应。
 * 预期：开始输入即清空旧成功提示；请求在途期间提示保持为空（动作开始即清）；本次结果写入并
 * 在详情回读后驻留。
 * 单号：BUG-20261031-002（来源 bug-20261031-002.test.mjs B3/B4）。 */
test('SC-CONFIRM-25 输入与新动作开始即清空旧反馈', async function test_SC_CONFIRM_25_输入与新动作开始即清空旧反馈(t) {
  // 输入：草稿成功提示显示后，在处理说明中开始输入
  const f = await i_openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('先答一次');
  await f.page.locator('#confirmDraftBtn').click();
  await expect(f.page.locator('#confirmPanelMsg'), "SC-CONFIRM-25 输入与新动作开始即清空旧反馈：f.page.locator('#confirmPanelMsg')").toContainText('草稿已保存');
  await f.page.locator('#confirmNote').fill('改主意了');
  // 预期 1：旧成功提示立即清空（提示只反映最近一次动作结果）
  await expect(f.page.locator('#confirmPanelMsg'), "旧成功提示立即清空（提示只反映最近一次动作结果）：f.page.locator('#confirmPanelMsg')").toHaveText('');
  // 输入：保持挂起请求用响应闸门挂起——点击瞬间旧反馈应已清空
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: `/api/confirms/${i_CONFIRM_ID}/keep`, wait: gate.promise, once: true });
  t.after(() => gate.resolve());
  await f.page.locator('#confirmKeepBtn').click();
  await expect.poll(() => f.requests('POST', `/api/confirms/${i_CONFIRM_ID}/keep`).length, { message: "旧成功提示立即清空（提示只反映最近一次动作结果）：() => f.requests('POST', `/api/confirms/${t_CONFIRM_ID}/keep`).length" }).toBe(1);
  // 预期 2：请求在途期间旧提示已清空（动作开始即清，而非等结果）
  await expect(f.page.locator('#confirmPanelMsg'), "请求在途期间旧提示已清空（动作开始即清，而非等结果）：f.page.locator('#confirmPanelMsg')").toHaveText('');
  // 输入：放行响应
  gate.resolve();
  // 预期 3：本次结果写入并在详情回读后驻留
  await expect(f.page.locator('#confirmPanelMsg'), "本次结果写入并在详情回读后驻留：f.page.locator('#confirmPanelMsg')").toContainText('已保持挂起');
  await expect.poll(() => f.requests('GET', `/api/confirms/${i_CONFIRM_ID}`).length, { message: "本次结果写入并在详情回读后驻留：() => f.requests('GET', `/api/confirms/${t_CONFIRM_ID}`).length" }).toBeGreaterThan(1);
  await expect(f.page.locator('#confirmPanelMsg'), "本次结果写入并在详情回读后驻留：f.page.locator('#confirmPanelMsg')").toContainText('已保持挂起');
});

/** 场景：面板关闭重开清空反馈且答案回显不回归；详情读取失败与重试不显示此前的成功反馈。
 * 输入：【界面】草稿成功后关闭重开面板；再次草稿成功后注入详情 GET 503 重开（失败）并重试。
 * 预期：重开不显示上次反馈、答案回显不回归；失败态反馈区隐藏且为空；重试成功后反馈区仍为空
 * （不带回旧成功信息）。
 * 单号：BUG-20261031-002（来源 bug-20261031-002.test.mjs B5/B6）。 */
test('SC-CONFIRM-26 重开与失败重试不回旧成功信息', async function test_SC_CONFIRM_26_重开与失败重试不回旧成功信息(t) {
  // 输入：草稿成功后关闭面板再重开
  const f = await i_openConfirmation(t);
  await f.page.locator('[data-cq="Q1"]').fill('重开验证');
  await f.page.locator('#confirmDraftBtn').click();
  await expect(f.page.locator('#confirmPanelMsg'), "SC-CONFIRM-26 重开与失败重试不回旧成功信息：f.page.locator('#confirmPanelMsg')").toContainText('草稿已保存');
  await f.page.locator('#confirmPanelCancel').click();
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  // 预期 1：重开不显示上次反馈，答案回显等既有行为不回归
  await expect(f.page.locator('#confirmForm'), "重开不显示上次反馈，答案回显等既有行为不回归：f.page.locator('#confirmForm')").toBeVisible();
  await expect(f.page.locator('#confirmPanelMsg'), "重开不显示上次反馈，答案回显等既有行为不回归：f.page.locator('#confirmPanelMsg')").toHaveText('');
  await expect(f.page.locator('[data-cq="Q1"]'), "重开不显示上次反馈，答案回显等既有行为不回归：f.page.locator('[data-cq=\"Q1\"]')").toHaveValue('重开验证');
  // 输入：再次草稿成功后关闭，注入详情 GET 503 再重开
  await f.page.locator('#confirmDraftBtn').click();
  await expect(f.page.locator('#confirmPanelMsg'), "重开不显示上次反馈，答案回显等既有行为不回归：f.page.locator('#confirmPanelMsg')").toContainText('草稿已保存');
  await f.page.locator('#confirmPanelCancel').click();
  await f.environment.http.injectFault({ method: 'GET', path: `/api/confirms/${i_CONFIRM_ID}`, status: 503, body: { error: '确认详情不可读' }, once: true });
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  // 预期 2：失败态反馈区隐藏且为空（不显示上一动作成功信息）
  await expect(f.page.locator('#confirmPanelError'), "失败态反馈区隐藏且为空（不显示上一动作成功信息）：f.page.locator('#confirmPanelError')").toContainText('确认详情不可读');
  assert.ok(
    await f.page.evaluate(() => document.querySelector('#confirmPanelMsg').classList.contains('hidden')),
    '非表单态反馈区应隐藏',
  );
  await expect(f.page.locator('#confirmPanelMsg'), "失败态反馈区隐藏且为空（不显示上一动作成功信息）：f.page.locator('#confirmPanelMsg')").toHaveText('');
  // 输入：重试成功
  await f.page.locator('#confirmPanelErrorRetry').click();
  await expect(f.page.locator('#confirmForm'), "失败态反馈区隐藏且为空（不显示上一动作成功信息）：f.page.locator('#confirmForm')").toContainText('采用哪种存储方案');
  // 预期 3：重试成功后反馈区仍为空（不带回旧成功信息）
  await expect(f.page.locator('#confirmPanelMsg'), "重试成功后反馈区仍为空（不带回旧成功信息）：f.page.locator('#confirmPanelMsg')").toHaveText('');
});

/** 场景：确认留痕落 runtime 应用数据区不进 git——留痕文件在 runtime/confirms/confirmations/
 * 且不在条目目录（详情文档页签天然不列），确认全程零 Git 提交与留痕 pathspec。
 * 输入：【数据】开发确认记录（含未入库候选）；【界面】填说明后保持挂起（产生确认留痕）。
 * 预期：留痕文件落在 runtime 应用数据区；条目目录不残留留痕文件；确认全程零 Git 提交、Git
 * 调用不带留痕文件 pathspec。
 * 单号：BUG-20260918-003（来源 bug-20260918-003.test.mjs 留痕落点与零入库段）。 */
test('SC-CONFIRM-27 确认留痕落 runtime 不进 git', async function test_SC_CONFIRM_27_确认留痕落_runtime_不进_git(t) {
  const f = await i_openConfirmation(t, 'develop', { gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] });
  // 输入：填写说明后保持挂起（产生确认留痕）
  await f.page.locator('#confirmNote').fill('留痕落点核对');
  await f.page.locator('#confirmKeepBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { message: "SC-CONFIRM-27 确认留痕落 runtime 不进 git：() => t_confirmRecord(f).state" }).toBe('waiting');
  // 预期 1：留痕文件落在 runtime 应用数据区（详情文档页签只列条目目录，天然不含留痕）
  const confirmationFile = `${i_BOARD_ROOT}/runtime/confirms/confirmations/${i_CONFIRM_ID}.md`;
  await expect.poll(() => f.environment.fs.exists(confirmationFile), { message: "留痕文件落在 runtime 应用数据区（详情文档页签只列条目目录，天然不含留痕）：() => f.environment.fs.exists(confirmationFile)" }).toBe(true);
  // 预期 2：条目目录（文档页签数据源）不得出现留痕文件（旧位置残留即本 Bug 形态）
  assert.equal(f.environment.fs.exists(`${i_BOARD_ROOT}/data/requirements/${i_CONFIRM_ID}/confirmations.md`), false, '条目目录不得残留确认留痕');
  // 预期 3：确认全程零 Git 提交；调用账本无留痕文件 pathspec
  assert.equal(f.environment.git.i_log().length, 0, '确认留痕不得产生Git提交');
  const pathspecs = liteChildProcess.t_calls().filter(r => r.command === 'git').flatMap(r => r.args).filter(a => String(a).includes('confirmations') || String(a).includes('decisions'));
  assert.equal(pathspecs.length, 0, 'Git 调用不得携带留痕文件 pathspec');
});

/** 场景：核验任务超时口径随设置生效——settings.timeoutMin 种子后重新核验创建的任务
 * timeoutMs 按口径取值（不再硬编码 600 秒）。
 * 输入：【数据】派发设置 timeoutMin=5；【界面】点「重新核验」。
 * 预期：新任务超时上限按设置取值（300_000 毫秒）；核验不隐式解除挂起。
 * 单号：BUG-20260918-004（来源 bug-20260918-004.test.mjs S1 设置口径段）。 */
test('SC-CONFIRM-28 核验超时口径随设置生效', async function test_SC_CONFIRM_28_核验超时口径随设置生效(t) {
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, codex: { timeoutMin: 5 } }));
    },
    setup() { mgr.t_defineUserCommand('npm', f_npmCmd(0, 'ok\n')); },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  // 预期 1：新任务超时上限按设置 5 分钟取值（settings.timeoutMin × 60_000），非硬编码 600 秒
  await expect.poll(() => i_confirmTaskRecord(f)?.timeoutMs, { timeout: 15_000 , message: "新任务超时上限按设置 5 分钟取值（settings.timeoutMin × 60_000），非硬编码 600 秒：() => t_confirmTaskRecord(f)?.timeoutMs"}).toBe(300_000);
  // 预期 2：核验不隐式解除挂起
  assert.equal(i_confirmRecord(f).state, 'waiting', '核验不得隐式继续');
});

/**
 * 场景：核验任务超时口径矩阵——无设置默认 60 分钟、run.timeoutMin 优先于项目设置、run 账本
 * 缺失按设置回退（口径链 run.timeoutMin → settings.timeoutMin → 默认 60 分钟，与批次执行
 * 同口径；设置生效段见 SC-CONFIRM-28）。
 * 输入：【文件】开发挂起确认三态种子（run 无 timeoutMin 且无设置 / run.timeoutMin=15 且设置 5 /
 * run 目录缺失且设置 5）；【命令】npm 测试即过；【界面】逐态点「重新核验」。
 * 预期：tasks.json 的 timeoutMs 依次 3_600_000 / 900_000 / 300_000，任何形态不出现硬编码 600 秒。
 * 单号：BUG-20260918-004（来源 to-do/bug-20260918-004.test.mjs U1a/U1c/U1d run 缺失段）。
 */
test('SC-CONFIRM-32 核验超时口径矩阵：默认/run 优先/账本缺失回退', async function test_SC_CONFIRM_32_核验超时口径矩阵_默认_run_优先_账本缺失回退(t) {
  const RUN_ID = 'run-mockconfirm1';
  const timeoutMsOf = (f) => i_confirmTaskRecord(f)?.timeoutMs;
  const variants = [
    ['默认口径：run 无 timeoutMin 且无设置 → 60 分钟', {}, 3_600_000],
    ['run 优先：run.timeoutMin=15 压过设置 5 → 15 分钟', { timeoutMin: 15, settingsMin: 5 }, 900_000],
    ['账本缺失：run 目录不在 → 回退设置 5 分钟', { rmRun: true, settingsMin: 5 }, 300_000],
  ];
  for (const [label, patch, expected] of variants) {
    const f = await i_openConfirmation(t, 'develop', {
      gitChanges: [],
      seed(fs) {
        i_seedDevelopConfirm(fs);
        if (patch.settingsMin != null) {
          fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
          fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, codex: { timeoutMin: patch.settingsMin } }));
        }
        if (patch.timeoutMin != null) {
          const runFile = `${i_BOARD_ROOT}/runtime/dispatch/runs/${RUN_ID}/run.json`;
          fs.writeFileSync(runFile, JSON.stringify({ ...JSON.parse(fs.readTextFile(runFile)), timeoutMin: patch.timeoutMin }));
        }
        if (patch.rmRun) liteFs.rmSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/${RUN_ID}`, { recursive: true, force: true });
      },
      setup() { mgr.t_defineUserCommand('npm', f_npmCmd(0, 'ok\n')); },
    });
    // 输入：点「重新核验」
    await f.page.locator('#confirmVerifyBtn').click();
    // 预期：任务超时上限按口径链取值，绝不回落硬编码 600 秒
    await expect.poll(() => timeoutMsOf(f), { timeout: 15_000 , message: "任务超时上限按口径链取值，绝不回落硬编码 600 秒：() => timeoutMsOf(f)"}).toBe(expected);
    assert.notEqual(timeoutMsOf(f), 600_000, `${label}：不得出现硬编码 600 秒口径`);
  }
});

/**
 * 场景：本单无涉及测试用例时核验按 skipped 跳过（REQ-20261110-002 起跳过条件从「项目无
 * package.json」收敛为「涉及用例为空」，package.json 不再参与判定）——无涉及用例的世界
 *（含删除 package.json 的回归形态）核验仍走通过方向（跳过不算失败），账本如实记录跳过
 * 与原因，npm 不得被调用（S3b 回归口径 + 新口径）。
 * 输入：【文件】开发挂起确认、世界无 scripts/tests/ 涉及文件且删除项目 package.json；
 * 【命令】未注册 npm（误跑即失败）；【界面】点「重新核验」。
 * 预期：- verify.ok=true 且 verify.test.skipped=true、原因写明无涉及测试用例
 *       - 确认记录保持 waiting（核验不隐式继续），npm 零调用
 * 单号：BUG-20260918-004（来源 to-do/bug-20260918-004.test.mjs S3b 段）；REQ-20261110-002
 *（跳过条件与原因随涉及用例口径修订；S3a 通过形态由 SC-CONFIRM-18/28 等价覆盖）。
 */
test('SC-CONFIRM-33 核验无涉及用例按 skipped 跳过', async function test_SC_CONFIRM_33_核验无涉及用例按_skipped_跳过(t) {
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      liteFs.rmSync(`${i_PROJECT_ROOT}/package.json`, { force: true });
    },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  // 预期 1：核验按通过方向落账，测试结果如实记 skipped 与原因
  await expect.poll(() => i_confirmRecord(f).verify?.test?.skipped, { timeout: 15_000 , message: "核验按通过方向落账，测试结果如实记 skipped 与原因：() => t_confirmRecord(f).verify?.test?.skipped"}).toBe(true);
  assert.equal(i_confirmRecord(f).verify.ok, true, '跳过测试不得算核验失败');
  assert.match(String(i_confirmRecord(f).verify.test.reason || ''), /无涉及测试用例/, `原因应写明无涉及测试用例：${i_confirmRecord(f).verify.test.reason}`);
  // 预期 2：核验不隐式解除挂起，npm 零调用
  assert.equal(i_confirmRecord(f).state, 'waiting', '核验不得隐式继续');
  assert.equal(liteChildProcess.t_calls().filter(c => JSON.stringify(c).includes('npm')).length, 0, '无涉及用例不得调用 npm');
});

/** 场景：确认流只读 git 扫描带可选锁豁免前缀——核验触发的 status / diff 调用首参均为
 * --no-optional-locks（扫描窗口不持 index.lock 与终端写操作互斥）。
 * 输入：【数据】开发确认记录；【界面】点「重新核验」（触发工作区快照与差异只读扫描）。
 * 预期：核验流产生只读 git 扫描且 status / diff 等只读调用首参均为 --no-optional-locks。
 * 单号：BUG-20260918-001（来源 bug-20260918-001.test.mjs W2 前缀段）。 */
test('SC-CONFIRM-30 只读扫描带可选锁豁免前缀', async function test_SC_CONFIRM_30_只读扫描带可选锁豁免前缀(t) {
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) { i_seedDevelopConfirm(fs); },
    setup() { mgr.t_defineUserCommand('npm', f_npmCmd(0, 'ok\n')); },
  });
  // 输入：重新核验（触发工作区快照与差异只读扫描）
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => i_confirmRecord(f).verify?.lastCheckAt, { timeout: 15_000 , message: "SC-CONFIRM-30 只读扫描带可选锁豁免前缀：() => t_confirmRecord(f).verify?.lastCheckAt"}).toBeTruthy();
  // 预期：账本内 status / diff 只读调用首参均为 --no-optional-locks，且确实产生了扫描
  const gitArgs = liteChildProcess.t_calls().filter(r => r.command === 'git').map(r => r.args);
  const reads = gitArgs.filter(a => ['status', 'diff', 'diff-files', 'log'].includes(a[0] === '--no-optional-locks' ? a[1] : a[0]));
  assert.ok(reads.length > 0, '核验流应产生只读 git 扫描');
  for (const a of reads) assert.equal(a[0], '--no-optional-locks', `只读扫描必须带可选锁豁免前缀（实际：${a.slice(0, 3).join(' ')}）`);
});
