// Codex 自动派发（任务页派发设置/执行账本）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：存量快照恢复与配置默认值、配置保存/刷新/失败保留、
// 显式模型与继承切换、待处理徽标导航、执行日志增量读取与页签、恢复/重试绑定原运行、模型
// 验证失败重试。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按
// 「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT, PROJECT_ROOT, boardData, item } from '../lite-board.mjs';

const RUN_ID = 'run-20261008-120000-00ab';
const EVENTS = '{"type":"started","message":"日志第一行"}\n{"type":"finished","message":"日志第二行"}\n';

function seedRun(fs) {
  const dir = `${BOARD_ROOT}/runtime/dispatch/runs/${RUN_ID}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify({ runId: RUN_ID, executor: 'codex-exec', seq: 1, phase: 'blocked', itemId: 'REQ-20261001-001', title: '派发用例条目', threadId: 'thread-original', createdAt: '2026-10-08T04:00:00Z', attempts: [], modelSnapshot: { modelId: 'old-model', reasoningEffort: 'high' } }));
  fs.writeFileSync(`${dir}/events.jsonl`, EVENTS);
  fs.writeFileSync(`${dir}/stderr.log`, '错误输出正文');
  fs.writeFileSync(`${dir}/final-message.md`, '最终回复正文');
}

async function openDispatch(t, options = {}) {
  const f = await openBoard(t, options);
  // 时钟冻结在快照时刻：派发页相对时间展示与快照恢复确定性依赖
  await f.page.clock.install({ time: new Date('2026-10-08T04:00:00Z') });
  await f.page.clock.pauseAt(new Date('2026-10-08T04:00:01Z'));
  // 共享上下文不挂 init 脚本（跨用例泄漏）：页面装载后直写浏览快照，再带 view 参数重进
  await f.page.evaluate(([key, snapshot]) => sessionStorage.setItem(key, JSON.stringify(snapshot)), [`atb.viewstate:${PROJECT_ROOT}`, { v: 1, view: 'runs', batchMode: 'codex' }]);
  const url = new URL(f.page.url());
  url.searchParams.set('view', 'runs');
  await f.page.goto(url.href);
  await expect(f.page.locator('#cxSaveCfg')).toBeVisible();
  await f.page.waitForLoadState('networkidle');
  return f;
}

/** 场景：schema v1 存量快照恢复派发页——配置默认值加载，不自动保存或消耗模型验证。单号 REQ-20261025-001（来源 dispatch-flow.mjs#dispatchDataConvergence、app-boundary-completion.mjs#retryEligibilityAndConfigDefaults）。 */
test('SC-DISPATCH-01 存量快照恢复与配置默认值', async t => {
  // 输入：空看板；经浏览快照（sessionStorage viewstate）恢复 runs/codex 视图
  const f = await openDispatch(t);
  // 预期 1：兼容入口显示默认 60 分钟 / 重试 2 次 / 继承模式 / 派发关闭
  await expect(f.page.locator('#cxTimeout')).toHaveValue('60');
  await expect(f.page.locator('#cxRetries')).toHaveValue('2');
  await expect(f.page.locator('#cxModelMode')).toHaveValue('inherit');
  await expect(f.page.locator('#cxToggle')).not.toBeChecked();
  // 预期 2：恢复浏览不自动保存配置、不消耗模型验证请求
  assert.equal(f.requests('POST', '/api/dispatch/settings').length, 0, '恢复浏览快照不能自动保存配置');
  assert.equal(f.requests('POST', '/api/dispatch/preflight/model').length, 0, '恢复页面不能消耗模型验证请求');
});

/** 场景：派发配置真实持久化（零次重试不被默认覆盖），刷新恢复且不重复保存。单号 REQ-20261025-001（来源 settings-api.mjs#dispatchSettingsRoundtrip、app-boundary-completion.mjs#retryEligibilityAndConfigDefaults）。 单号 REQ-20260906-003（来源 codex-ui.test.mjs）。 */
test('SC-DISPATCH-02 配置保存与零次重试持久化', async t => {
  // 输入：默认配置；改 30 分钟 / 重试 0 / 开启重启恢复与非 Git 许可后保存
  const f = await openDispatch(t);
  await f.page.locator('#cxTimeout').fill('30');
  await f.page.locator('#cxRetries').fill('0');
  await f.page.locator('#cxResumeRestart').check();
  await f.page.locator('#cxAllowNonGit').check();
  await f.page.locator('#cxSaveCfg').click();
  await expect(f.page.locator('#toast')).toContainText('已保存');
  // 预期 1：服务端逐字段持久化，零次重试为有效值
  const saved = JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/settings.json`)).codex;
  assert.equal(saved.timeoutMin, 30, '超时时限由服务器保存');
  assert.equal(saved.retries, 0, '零次重试是有效值');
  assert.equal(saved.resumeAfterRestart, true, '保存重启恢复许可');
  assert.equal(saved.allowNonGit, true, '保存非Git项目明确许可');
  // 输入：连续两次刷新
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    // 预期 2：刷新恢复保存值
    await expect(f.page.locator('#cxTimeout')).toHaveValue('30');
    await expect(f.page.locator('#cxRetries')).toHaveValue('0');
  }
  // 预期 3：重复读取不重复保存
  assert.equal(f.requests('POST', '/api/dispatch/settings').length, 1, '重复读取不能保存配置');
});

/** 场景：派发设置保存失败保留输入，重试保存成功并持久化。单号 REQ-20261025-001（来源 app-controls-completion.mjs#settingsFailureRetainsDraftAndRestoresBusy）。 */
test('SC-DISPATCH-03 保存失败保留输入与重试', async t => {
  // 输入：settings 一次 503「派发保存失败」后填 45 分钟保存
  const f = await openDispatch(t);
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/settings', status: 503, body: { error: '派发保存失败' }, once: true });
  await f.page.locator('#cxTimeout').fill('45');
  await f.page.locator('#cxSaveCfg').click();
  // 预期 1：失败文案可见、输入保留、未持久化 45
  await expect(f.page.locator('#toast')).toContainText('派发保存失败');
  await expect(f.page.locator('#cxTimeout')).toHaveValue('45');
  // 输入：再次保存
  await f.page.locator('#cxSaveCfg').click();
  // 预期 2：重试成功且真实落盘
  await expect(f.page.locator('#toast')).toContainText('已保存');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/settings.json`)).codex.timeoutMin, 45, '重试应保存保留输入');
});

/** 场景：显式模型逐字段持久化，切回继承再保存生效；保存配置不隐式验证模型。单号 REQ-20261025-001（来源 app-boundary-completion.mjs#verificationAndDraftBinding、settings-api.mjs#dispatchSettingsRoundtrip）。 */
test('SC-DISPATCH-04 显式模型与恢复继承', async t => {
  // 输入：默认继承配置；切显式并填 test-model/high 保存
  const f = await openDispatch(t);
  await f.page.locator('#cxModelMode').selectOption('explicit');
  await f.page.locator('#cxModelId').fill('test-model');
  await f.page.locator('#cxEffortId').fill('high');
  await f.page.locator('#cxSaveCfg').click();
  await expect(f.page.locator('#toast')).toContainText('已保存');
  const read = () => JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/settings.json`)).codex.modelSelection;
  // 预期 1：显式选择逐字段持久化
  assert.deepEqual(read(), { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' }, '显式选择应逐字段持久化');
  // 输入：切回继承再保存
  await f.page.locator('#cxModelMode').selectOption('inherit');
  await f.page.locator('#cxSaveCfg').click();
  // 预期 2：继承模式生效，全程零模型验证请求
  await expect.poll(() => read().mode).toBe('inherit');
  assert.equal(f.requests('POST', '/api/dispatch/preflight/model').length, 0, '保存配置不能隐式验证模型');
});

/** 场景：待处理徽标计数与原因真实展示，点击导航到设置页且不自动派发/重试。单号 REQ-20261025-001（来源 dispatch-flow.mjs#dispatchPendingConvergence）。 */
test('SC-DISPATCH-05 待处理徽标与原因导航', async t => {
  // 输入：一条 open 的 model-missing 待处理记录
  const f = await openDispatch(t, { seed(fs) {
    fs.mkdirSync(`${BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(`${BOARD_ROOT}/runtime/dispatch/pending.json`, JSON.stringify({ version: 1, items: { pd1: { requestId: 'pd1', itemId: 'REQ-20261001-001', kind: 'model-missing', status: 'open', summary: '指定模型不存在', createdAt: '2026-10-08T04:00:00Z', updatedAt: '2026-10-08T04:00:00Z' } } }));
  } });
  // 预期 1：徽标计数 1、原因真实展示
  await expect(f.page.locator('#cxPendingBadge')).toHaveText('待处理 1');
  await expect(f.page.locator('.cx-pending')).toContainText('指定模型不存在');
  // 输入：点击待处理徽标
  await f.page.locator('#cxPendingBadge').click();
  // 预期 2：进入设置页，零派发开启与重试请求
  await expect(f.page.locator('#settingsView')).toBeVisible();
  assert.equal(f.requests('POST', '/api/dispatch/codex/toggle').length, 0, '查看待处理不能自动开启派发');
  assert.equal(f.requests('POST', '/api/dispatch/codex/retry-item').length, 0, '查看待处理不能自动重试');
});

/** 场景：执行详情增量加载真实日志/错误/最终回复，缺报告明确空态，关闭不改记录。单号 REQ-20261025-001（来源 dispatch-flow.mjs#appendRunLogConvergence）。 单号 REQ-20260906-003（来源 codex-ui.test.mjs）。 */
test('SC-DISPATCH-06 执行日志与最终回复页签', async t => {
  // 输入：blocked 运行（events 两行、stderr 与 final 各含独特正文），打开执行详情
  const f = await openDispatch(t, boardData({ items: [item(1)], seed: seedRun }));
  await f.page.locator(`[data-cxrun="${RUN_ID}"]`).first().click();
  // 预期 1：详情头部展示原线程
  await expect(f.page.locator('#cxDetailBody')).toContainText('thread-original');
  // 预期 2：各页签正文与真实文件一一对应，缺报告明确空态
  for (const [tab, text] of [['events', EVENTS], ['stderr', '错误输出正文'], ['final', '最终回复正文'], ['report', '尚无测试报告']]) {
    await f.page.locator(`[data-cxlog="${tab}"]`).click();
    await expect(f.page.locator('#cxDetailBody')).toContainText(text);
  }
  // 输入：关闭详情
  await f.page.locator('#cxCloseDetail').click();
  // 预期 3：详情收起且不触发恢复执行
  await expect(f.page.locator('#cxDetailBody')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/dispatch/codex/resume-item').length, 0, '查看日志不能恢复执行');
});

/** 场景：按原配置恢复绑定确切 runId，失败明确且详情保留。单号 REQ-20261025-001（来源 app-controls-completion.mjs#currentRunIsRequiredAndBoundToResume）。 单号 REQ-20260906-003（来源 codex-ui.test.mjs）。 单号 BUG-20260916-002（来源 retry-blocked-continue-20260916-002.test.mjs）。 */
test('SC-DISPATCH-07 恢复绑定原运行与失败反馈', async t => {
  // 输入：blocked 且带原线程的运行；resume 一次 503「恢复失败」
  const f = await openDispatch(t, boardData({ items: [item(1)], seed: seedRun }));
  await f.page.locator(`[data-cxrun="${RUN_ID}"]`).first().click();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/codex/resume-item', status: 503, body: { error: '恢复失败' }, once: true });
  // 输入：点击按原配置恢复
  await f.page.locator('#cxResumeItem').click();
  // 预期 1：失败文案可见，恰好一次请求且只携带原 runId
  await expect(f.page.locator('#toast')).toContainText('恢复失败');
  const calls = f.requests('POST', '/api/dispatch/codex/resume-item');
  assert.equal(calls.length, 1, '恢复只下发一次请求');
  assert.deepEqual(JSON.parse(calls[0].body), { runId: RUN_ID }, '恢复必须绑定确切原runId');
  // 预期 2：详情不消失、不重建任务
  await expect(f.page.locator('#cxDetailBody')).toContainText('thread-original');
});

/** 场景：模型验证失败保留输入（载荷去空白）、按钮恢复、不隐式保存配置。单号 REQ-20261025-001（来源 app-controls-completion.mjs#probeSingleFlightAndProjectIsolation）。 */
test('SC-DISPATCH-08 模型验证失败保留输入与重试', async t => {
  // 输入：带空白模型与强度；模型验证注入 503
  const f = await openDispatch(t);
  await f.page.locator('#cxModelMode').selectOption('explicit');
  await f.page.locator('#cxModelId').fill(' test-model ');
  await f.page.locator('#cxEffortId').fill(' high ');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/preflight/model', status: 503, body: { error: '模型验证离线' } });
  // 输入：点击验证模型
  await f.page.locator('#cxModelProbe').click();
  // 预期 1：错误可见、按钮恢复、输入保留原样
  await expect(f.page.locator('#batchDrawer')).toContainText('模型验证离线');
  await expect(f.page.locator('#cxModelProbe')).toBeEnabled();
  await expect(f.page.locator('#cxModelId')).toHaveValue(' test-model ');
  // 预期 2：验证载荷去空白
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/dispatch/preflight/model')[0].body), { modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' } }, '验证载荷应去空白');
  // 输入：再次验证
  await f.page.locator('#cxModelProbe').click();
  // 预期 3：重试各一次，不隐式保存配置
  await expect.poll(() => f.requests('POST', '/api/dispatch/preflight/model').length).toBe(2);
  assert.equal(f.requests('POST', '/api/dispatch/settings').length, 0, '验证模型不隐式保存配置');
});

/** 场景：以新模型重试只绑定选中运行，失败保留目标与历史模型快照（重试防重复由服务端调度侧保证）。单号 REQ-20261025-001（来源 app-residual-completion.mjs#runPaginationAndRetryTargetRules、app-boundary-completion.mjs#retryEligibilityAndConfigDefaults）。 单号 REQ-20260906-003（来源 codex-ui.test.mjs）。 单号 REQ-20260906-024（来源 codex-model-dispatch.test.mjs）。 单号 REQ-20260908-026（来源 tasks-retry.test.mjs）。 */
test('SC-DISPATCH-10 新模型重试绑定运行且失败保留', async t => {
  // 输入：blocked 且带原模型的运行；展开重试表单填 test-model/high，retry-item 一次 503
  const f = await openDispatch(t, { seed: seedRun });
  await f.page.locator(`[data-cxrun="${RUN_ID}"]`).click();
  await f.page.locator('#cxRetryForm summary').click();
  await f.page.locator('#cxRetryModel').fill(' test-model ');
  await f.page.locator('#cxRetryEffort').fill(' high ');
  // 预期 1：目标文案与表单一致
  await expect(f.page.locator('#cxRetryTarget')).toContainText('模型 test-model / 强度 high');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/codex/retry-item', status: 503, body: { error: '重试暂不可用' }, once: true });
  // 输入：点击重试
  await f.page.locator('#cxRetryItem').click();
  // 预期 2：失败文案可见、按钮恢复，载荷只含原 runId 与新模型
  await expect(f.page.locator('#toast')).toContainText('重试暂不可用');
  await expect(f.page.locator('#cxRetryItem')).toBeEnabled();
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/dispatch/codex/retry-item')[0].body), { runId: RUN_ID, modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' } }, '重试只提交选中运行及新模型');
  // 预期 3：失败不改写历史模型快照
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/runs/${RUN_ID}/run.json`)).modelSnapshot.modelId, 'old-model', '失败不能改写历史模型');
  // 输入：重试响应被闸门挂起时，再从真实鼠标输入点击禁用按钮
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/codex/retry-item', wait: gate.promise, once: true });
  try {
    await f.page.locator('#cxRetryItem').click();
    await expect.poll(() => f.requests('POST', '/api/dispatch/codex/retry-item').length).toBe(2);
    const retry = f.page.locator('#cxRetryItem');
    await expect(retry).toBeDisabled();
    const box = await retry.boundingBox();
    assert.ok(box, '在途重试按钮应保持可见');
    await f.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    // 预期 4：真实点击禁用按钮不会产生第二个请求
    await expect.poll(() => f.requests('POST', '/api/dispatch/codex/retry-item').length).toBe(2);
  } finally { gate.resolve(); }
});
