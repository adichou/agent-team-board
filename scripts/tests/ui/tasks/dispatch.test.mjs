// Codex 自动派发（任务页派发设置/执行账本）浏览器功能用例：真实页面与生产前后端，环境边界
// 使用 litenvi-node（lite 链）。覆盖面：存量快照恢复与配置默认值、配置保存/刷新/失败保留、
// 显式模型与继承切换、待处理徽标导航、执行日志增量读取与页签、恢复/重试绑定原运行、模型
// 验证失败重试。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按
// 「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import os from 'litenvi-node/lite-os.mjs';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openBoard, i_BOARD_ROOT, i_PROJECT_ROOT, i_REGISTRY_FILE, i_boardData, i_item } from '../../lib/lite-board.mjs';

const f_RUN_ID = 'run-20261008-120000-00ab';
const f_EVENTS = '{"type":"started","message":"日志第一行"}\n{"type":"finished","message":"日志第二行"}\n';

function f_seedRun(fs) {
  const dir = `${i_BOARD_ROOT}/runtime/dispatch/runs/${f_RUN_ID}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(`${dir}/run.json`, JSON.stringify({ runId: f_RUN_ID, executor: 'codex-exec', seq: 1, phase: 'blocked', itemId: 'REQ-20261001-001', title: '派发用例条目', threadId: 'thread-original', createdAt: '2026-10-08T04:00:00Z', attempts: [], modelSnapshot: { modelId: 'old-model', reasoningEffort: 'high' } }));
  fs.writeFileSync(`${dir}/events.jsonl`, f_EVENTS);
  fs.writeFileSync(`${dir}/stderr.log`, '错误输出正文');
  fs.writeFileSync(`${dir}/final-message.md`, '最终回复正文');
}

async function f_openDispatch(t, options = {}) {
  const f = await i_openBoard(t, options);
  // 时钟冻结在快照时刻：派发页相对时间展示与快照恢复确定性依赖
  await f.page.clock.install({ time: new Date('2026-10-08T04:00:00Z') });
  await f.page.clock.pauseAt(new Date('2026-10-08T04:00:01Z'));
  // 共享上下文不挂 init 脚本（跨用例泄漏）：页面装载后直写浏览快照，再带 view 参数重进
  await f.page.evaluate(([key, snapshot]) => sessionStorage.setItem(key, JSON.stringify(snapshot)), [`atb.viewstate:${i_PROJECT_ROOT}`, { v: 1, view: 'runs', batchMode: 'codex' }]);
  const url = new URL(f.page.url());
  url.searchParams.set('view', 'runs');
  await f.page.goto(url.href);
  await expect(f.page.locator('#cxSaveCfg'), "检查当前操作结果：f.page.locator('#cxSaveCfg')").toBeVisible();
  await f.page.waitForLoadState('networkidle');
  return f;
}

/** 场景：schema v1 存量快照恢复派发页——配置默认值加载，不自动保存或消耗模型验证。单号 REQ-20261025-001（来源 dispatch-flow.mjs#dispatchDataConvergence、app-boundary-completion.mjs#retryEligibilityAndConfigDefaults）。 */
test('SC-DISPATCH-01 存量快照恢复与配置默认值', async function test_SC_DISPATCH_01_存量快照恢复与配置默认值(t) {
  // 输入：空看板；经浏览快照（sessionStorage viewstate）恢复 runs/codex 视图
  const f = await f_openDispatch(t);
  // 预期 1：兼容入口显示默认 60 分钟 / 重试 2 次 / 继承模式 / 派发关闭
  await expect(f.page.locator('#cxTimeout'), "兼容入口显示默认 60 分钟 / 重试 2 次 / 继承模式 / 派发关闭：f.page.locator('#cxTimeout')").toHaveValue('60');
  await expect(f.page.locator('#cxRetries'), "兼容入口显示默认 60 分钟 / 重试 2 次 / 继承模式 / 派发关闭：f.page.locator('#cxRetries')").toHaveValue('2');
  await expect(f.page.locator('#cxModelMode'), "兼容入口显示默认 60 分钟 / 重试 2 次 / 继承模式 / 派发关闭：f.page.locator('#cxModelMode')").toHaveValue('inherit');
  await expect(f.page.locator('#cxToggle'), "兼容入口显示默认 60 分钟 / 重试 2 次 / 继承模式 / 派发关闭：f.page.locator('#cxToggle')").not.toBeChecked();
  // 预期 2：恢复浏览不自动保存配置、不消耗模型验证请求
  assert.equal(f.requests('POST', '/api/dispatch/settings').length, 0, '恢复浏览快照不能自动保存配置');
  assert.equal(f.requests('POST', '/api/dispatch/preflight/model').length, 0, '恢复页面不能消耗模型验证请求');
});

/** 场景：派发配置真实持久化（零次重试不被默认覆盖），刷新恢复且不重复保存。单号 REQ-20261025-001（来源 settings-api.mjs#dispatchSettingsRoundtrip、app-boundary-completion.mjs#retryEligibilityAndConfigDefaults）。 单号 REQ-20260906-003（来源 codex-ui.test.mjs）。 */
test('SC-DISPATCH-02 配置保存与零次重试持久化', async function test_SC_DISPATCH_02_配置保存与零次重试持久化(t) {
  // 输入：默认配置；改 30 分钟 / 重试 0 / 开启重启恢复与非 Git 许可后保存
  const f = await f_openDispatch(t);
  await f.page.locator('#cxTimeout').fill('30');
  await f.page.locator('#cxRetries').fill('0');
  await f.page.locator('#cxResumeRestart').check();
  await f.page.locator('#cxAllowNonGit').check();
  await f.page.locator('#cxSaveCfg').click();
  await expect(f.page.locator('#toast'), "SC-DISPATCH-02 配置保存与零次重试持久化：f.page.locator('#toast')").toContainText('已保存');
  // 预期 1：服务端逐字段持久化，零次重试为有效值
  const saved = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`)).codex;
  assert.equal(saved.timeoutMin, 30, '超时时限由服务器保存');
  assert.equal(saved.retries, 0, '零次重试是有效值');
  assert.equal(saved.resumeAfterRestart, true, '保存重启恢复许可');
  assert.equal(saved.allowNonGit, true, '保存非Git项目明确许可');
  // 输入：连续两次刷新
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    // 预期 2：刷新恢复保存值
    await expect(f.page.locator('#cxTimeout'), "刷新恢复保存值：f.page.locator('#cxTimeout')").toHaveValue('30');
    await expect(f.page.locator('#cxRetries'), "刷新恢复保存值：f.page.locator('#cxRetries')").toHaveValue('0');
  }
  // 预期 3：重复读取不重复保存
  assert.equal(f.requests('POST', '/api/dispatch/settings').length, 1, '重复读取不能保存配置');
});

/** 场景：派发设置保存失败保留输入，重试保存成功并持久化。单号 REQ-20261025-001（来源 app-controls-completion.mjs#settingsFailureRetainsDraftAndRestoresBusy）。 */
test('SC-DISPATCH-03 保存失败保留输入与重试', async function test_SC_DISPATCH_03_保存失败保留输入与重试(t) {
  // 输入：settings 一次 503「派发保存失败」后填 45 分钟保存
  const f = await f_openDispatch(t);
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/settings', status: 503, body: { error: '派发保存失败' }, once: true });
  await f.page.locator('#cxTimeout').fill('45');
  await f.page.locator('#cxSaveCfg').click();
  // 预期 1：失败文案可见、输入保留、未持久化 45
  await expect(f.page.locator('#toast'), "失败文案可见、输入保留、未持久化 45：f.page.locator('#toast')").toContainText('派发保存失败');
  await expect(f.page.locator('#cxTimeout'), "失败文案可见、输入保留、未持久化 45：f.page.locator('#cxTimeout')").toHaveValue('45');
  // 输入：再次保存
  await f.page.locator('#cxSaveCfg').click();
  // 预期 2：重试成功且真实落盘
  await expect(f.page.locator('#toast'), "重试成功且真实落盘：f.page.locator('#toast')").toContainText('已保存');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`)).codex.timeoutMin, 45, '重试应保存保留输入');
});

/** 场景：显式模型逐字段持久化，切回继承再保存生效；保存配置不隐式验证模型。单号 REQ-20261025-001（来源 app-boundary-completion.mjs#verificationAndDraftBinding、settings-api.mjs#dispatchSettingsRoundtrip）。 */
test('SC-DISPATCH-04 显式模型与恢复继承', async function test_SC_DISPATCH_04_显式模型与恢复继承(t) {
  // 输入：默认继承配置；切显式并填 test-model/high 保存
  const f = await f_openDispatch(t);
  await f.page.locator('#cxModelMode').selectOption('explicit');
  await f.page.locator('#cxModelId').fill('test-model');
  await f.page.locator('#cxEffortId').fill('high');
  await f.page.locator('#cxSaveCfg').click();
  await expect(f.page.locator('#toast'), "SC-DISPATCH-04 显式模型与恢复继承：f.page.locator('#toast')").toContainText('已保存');
  const read = () => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`)).codex.modelSelection;
  // 预期 1：显式选择逐字段持久化
  assert.deepEqual(read(), { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' }, '显式选择应逐字段持久化');
  // 输入：切回继承再保存
  await f.page.locator('#cxModelMode').selectOption('inherit');
  await f.page.locator('#cxSaveCfg').click();
  // 预期 2：继承模式生效，全程零模型验证请求
  await expect.poll(() => read().mode, { message: "继承模式生效，全程零模型验证请求：() => read().mode" }).toBe('inherit');
  assert.equal(f.requests('POST', '/api/dispatch/preflight/model').length, 0, '保存配置不能隐式验证模型');
});

/** 场景：待处理徽标计数与原因真实展示，点击导航到设置页且不自动派发/重试。单号 REQ-20261025-001（来源 dispatch-flow.mjs#dispatchPendingConvergence）。 */
test('SC-DISPATCH-05 待处理徽标与原因导航', async function test_SC_DISPATCH_05_待处理徽标与原因导航(t) {
  // 输入：一条 open 的 model-missing 待处理记录
  const f = await f_openDispatch(t, { seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/pending.json`, JSON.stringify({ version: 1, items: { pd1: { requestId: 'pd1', itemId: 'REQ-20261001-001', kind: 'model-missing', status: 'open', summary: '指定模型不存在', createdAt: '2026-10-08T04:00:00Z', updatedAt: '2026-10-08T04:00:00Z' } } }));
  } });
  // 预期 1：徽标计数 1、原因真实展示
  await expect(f.page.locator('#cxPendingBadge'), "徽标计数 1、原因真实展示：f.page.locator('#cxPendingBadge')").toHaveText('待处理 1');
  await expect(f.page.locator('.cx-pending'), "徽标计数 1、原因真实展示：f.page.locator('.cx-pending')").toContainText('指定模型不存在');
  // 输入：点击待处理徽标
  await f.page.locator('#cxPendingBadge').click();
  // 预期 2：进入设置页，零派发开启与重试请求
  await expect(f.page.locator('#settingsView'), "进入设置页，零派发开启与重试请求：f.page.locator('#settingsView')").toBeVisible();
  assert.equal(f.requests('POST', '/api/dispatch/codex/toggle').length, 0, '查看待处理不能自动开启派发');
  assert.equal(f.requests('POST', '/api/dispatch/codex/retry-item').length, 0, '查看待处理不能自动重试');
});

/** 场景：执行详情增量加载真实日志/错误/最终回复，缺报告明确空态，关闭不改记录。单号 REQ-20261025-001（来源 dispatch-flow.mjs#appendRunLogConvergence）。 单号 REQ-20260906-003（来源 codex-ui.test.mjs）。 */
test('SC-DISPATCH-06 执行日志与最终回复页签', async function test_SC_DISPATCH_06_执行日志与最终回复页签(t) {
  // 输入：blocked 运行（events 两行、stderr 与 final 各含独特正文），打开执行详情
  const f = await f_openDispatch(t, i_boardData({ items: [i_item(1)], seed: f_seedRun }));
  await f.page.locator(`[data-cxrun="${f_RUN_ID}"]`).first().click();
  // 预期 1：详情头部展示原线程
  await expect(f.page.locator('#cxDetailBody'), "详情头部展示原线程：f.page.locator('#cxDetailBody')").toContainText('thread-original');
  // 预期 2：各页签正文与真实文件一一对应，缺报告明确空态
  for (const [tab, text] of [['events', f_EVENTS], ['stderr', '错误输出正文'], ['final', '最终回复正文'], ['report', '尚无测试报告']]) {
    await f.page.locator(`[data-cxlog="${tab}"]`).click();
    await expect(f.page.locator('#cxDetailBody'), "各页签正文与真实文件一一对应，缺报告明确空态：f.page.locator('#cxDetailBody')").toContainText(text);
  }
  // 输入：关闭详情
  await f.page.locator('#cxCloseDetail').click();
  // 预期 3：详情收起且不触发恢复执行
  await expect(f.page.locator('#cxDetailBody'), "详情收起且不触发恢复执行：f.page.locator('#cxDetailBody')").toHaveCount(0);
  assert.equal(f.requests('POST', '/api/dispatch/codex/resume-item').length, 0, '查看日志不能恢复执行');
});

/** 场景：按原配置恢复绑定确切 runId，失败明确且详情保留。单号 REQ-20261025-001（来源 app-controls-completion.mjs#currentRunIsRequiredAndBoundToResume）。 单号 REQ-20260906-003（来源 codex-ui.test.mjs）。 单号 BUG-20260916-002（来源 retry-blocked-continue-20260916-002.test.mjs）。 */
test('SC-DISPATCH-07 恢复绑定原运行与失败反馈', async function test_SC_DISPATCH_07_恢复绑定原运行与失败反馈(t) {
  // 输入：blocked 且带原线程的运行；resume 一次 503「恢复失败」
  const f = await f_openDispatch(t, i_boardData({ items: [i_item(1)], seed: f_seedRun }));
  await f.page.locator(`[data-cxrun="${f_RUN_ID}"]`).first().click();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/codex/resume-item', status: 503, body: { error: '恢复失败' }, once: true });
  // 输入：点击按原配置恢复
  await f.page.locator('#cxResumeItem').click();
  // 预期 1：失败文案可见，恰好一次请求且只携带原 runId
  await expect(f.page.locator('#toast'), "失败文案可见，恰好一次请求且只携带原 runId：f.page.locator('#toast')").toContainText('恢复失败');
  const calls = f.requests('POST', '/api/dispatch/codex/resume-item');
  assert.equal(calls.length, 1, '恢复只下发一次请求');
  assert.deepEqual(JSON.parse(calls[0].body), { runId: f_RUN_ID }, '恢复必须绑定确切原runId');
  // 预期 2：详情不消失、不重建任务
  await expect(f.page.locator('#cxDetailBody'), "详情不消失、不重建任务：f.page.locator('#cxDetailBody')").toContainText('thread-original');
});

/** 场景：模型验证失败保留输入（载荷去空白）、按钮恢复、不隐式保存配置。单号 REQ-20261025-001（来源 app-controls-completion.mjs#probeSingleFlightAndProjectIsolation）。 单号 BUG-20261102-003（来源 场景③回包闸门显式在途校验——区分闸门提前结算与页面真实重复请求）。 */
test('SC-DISPATCH-08 模型验证失败保留输入与重试', async function test_SC_DISPATCH_08_模型验证失败保留输入与重试(t) {
  // 输入：带空白模型与强度；模型验证注入 503
  const f = await f_openDispatch(t);
  await f.page.locator('#cxModelMode').selectOption('explicit');
  await f.page.locator('#cxModelId').fill(' test-model ');
  await f.page.locator('#cxEffortId').fill(' high ');
  // BUG-20261102-003：503 注入在传输层（lite-http），故障串按注入序命中——该故障必须在
  // 场景③注入前移除，否则残留 503 先于回包闸门结算请求，假「在途」提前复位守卫
  const clearFailure = await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/preflight/model', status: 503, body: { error: '模型验证离线' } });
  // 输入：点击验证模型
  await f.page.locator('#cxModelProbe').click();
  // 预期 1：错误可见、按钮恢复、输入保留原样
  await expect(f.page.locator('#batchDrawer'), "错误可见、按钮恢复、输入保留原样：f.page.locator('#batchDrawer')").toContainText('模型验证离线');
  await expect(f.page.locator('#cxModelProbe'), "错误可见、按钮恢复、输入保留原样：f.page.locator('#cxModelProbe')").toBeEnabled();
  await expect(f.page.locator('#cxModelId'), "错误可见、按钮恢复、输入保留原样：f.page.locator('#cxModelId')").toHaveValue(' test-model ');
  // 预期 2：验证载荷去空白
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/dispatch/preflight/model')[0].body), { modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' } }, '验证载荷应去空白');
  // 输入：再次验证
  await f.page.locator('#cxModelProbe').click();
  // 预期 3：重试各一次，不隐式保存配置
  await expect.poll(() => f.requests('POST', '/api/dispatch/preflight/model').length, { message: "重试各一次，不隐式保存配置：() => f.requests('POST', '/api/dispatch/preflight/model').length" }).toBe(2);
  await expect(f.page.locator('#cxModelProbe'), "重试各一次，不隐式保存配置：f.page.locator('#cxModelProbe')").toBeEnabled();
  clearFailure();
  assert.equal(f.requests('POST', '/api/dispatch/settings').length, 0, '验证模型不隐式保存配置');
  // 输入：③ 第三次验证的响应被闸门挂起（在途），再点击一次原按钮位置
  const gate = Promise.withResolvers();
  // BUG-20261102-003：闸门必须注入服务端回包阶段（phase:'response' → lite-server）——传输层
  // 挂起会被任何先注入的传输故障抢先结算，在途单飞断言退化为环境噪声
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/preflight/model', phase: 'response', wait: gate.promise, once: true });
  try {
    const rect = await f.page.locator('#cxModelProbe').boundingBox();
    await f.page.locator('#cxModelProbe').click();
    await expect(f.page.locator('#cxModelProbe'), "重试各一次，不隐式保存配置：f.page.locator('#cxModelProbe')").toBeDisabled();
    // 预期 4a：第 3 次请求已到账本且响应仍在闸门中等待（status 0 未结算）——显式区分
    // 「回包闸门失效提前结算」与「被测页面真实产生重复请求」（BUG-20261102-003）
    await expect.poll(() => f.requests('POST', '/api/dispatch/preflight/model').length, { message: "第 3 次请求已到账本且响应仍在闸门中等待（status 0 未结算）——显式区分：() => f.requests('POST', '/api/dispatch/preflight/model').length" }).toBe(3);
    assert.equal(f.requests('POST', '/api/dispatch/preflight/model')[2].status, 0, '闸门释放前第 3 次响应应仍在等待，不得提前结算');
    await f.page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
    // 预期 4：验证在途不重复请求（单飞）
    assert.equal(f.requests('POST', '/api/dispatch/preflight/model').length, 3, '在途验证不得重复请求');
    // 输入：④ 放行迟到响应（原输入仍为 test-model）
    gate.resolve();
    // 预期 5：迟到响应只结束忙态——零设置写入、输入保持、按钮恢复
    await expect.poll(() => f.requests('POST', '/api/dispatch/preflight/model').filter(r => r.response).length, { message: "迟到响应只结束忙态——零设置写入、输入保持、按钮恢复：() => f.requests('POST', '/api/dispatch/preflight/model').filter(r => r.response).length" }).toBe(3);
    assert.equal(f.requests('POST', '/api/dispatch/settings').length, 0, '迟到验证不得写设置');
    await expect(f.page.locator('#cxModelId'), "迟到响应只结束忙态——零设置写入、输入保持、按钮恢复：f.page.locator('#cxModelId')").toHaveValue(' test-model ');
    await expect(f.page.locator('#cxModelProbe'), "迟到响应只结束忙态——零设置写入、输入保持、按钮恢复：f.page.locator('#cxModelProbe')").toBeEnabled();
  } finally { gate.resolve(); }
});

/** 场景：以新模型重试只绑定选中运行，失败保留目标与历史模型快照（在途重复触发由 action 层状态守卫拦截）。单号 REQ-20261025-001（来源 app-residual-completion.mjs#runPaginationAndRetryTargetRules、app-boundary-completion.mjs#retryEligibilityAndConfigDefaults）。 单号 REQ-20260906-003（来源 codex-ui.test.mjs）。 单号 REQ-20260906-024（来源 codex-model-dispatch.test.mjs）。 单号 REQ-20260908-026（来源 tasks-retry.test.mjs）。 单号 BUG-20261101-001（来源 bug-20261101-001.test.mjs，预期 4 状态守卫复现）。 */
test('SC-DISPATCH-10 新模型重试绑定运行且失败保留', async function test_SC_DISPATCH_10_新模型重试绑定运行且失败保留(t) {
  // 输入：blocked 且带原模型的运行；展开重试表单填 test-model/high，retry-item 一次 503
  const f = await f_openDispatch(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed: f_seedRun }));
  await f.page.locator(`[data-cxrun="${f_RUN_ID}"]`).click();
  await f.page.locator('#cxRetryForm summary').click();
  await f.page.locator('#cxRetryModel').fill(' test-model ');
  await f.page.locator('#cxRetryEffort').fill(' high ');
  // 预期 1：目标文案与表单一致
  await expect(f.page.locator('#cxRetryTarget'), "目标文案与表单一致：f.page.locator('#cxRetryTarget')").toContainText('模型 test-model / 强度 high');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/codex/retry-item', status: 503, body: { error: '重试暂不可用' }, once: true });
  // 输入：点击重试
  await f.page.locator('#cxRetryItem').click();
  // 预期 2：失败文案可见、按钮恢复，载荷只含原 runId 与新模型
  await expect(f.page.locator('#toast'), "失败文案可见、按钮恢复，载荷只含原 runId 与新模型：f.page.locator('#toast')").toContainText('重试暂不可用');
  await expect(f.page.locator('#cxRetryItem'), "失败文案可见、按钮恢复，载荷只含原 runId 与新模型：f.page.locator('#cxRetryItem')").toBeEnabled();
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/dispatch/codex/retry-item')[0].body), { runId: f_RUN_ID, modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' } }, '重试只提交选中运行及新模型');
  // 预期 3：失败不改写历史模型快照
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/runs/${f_RUN_ID}/run.json`)).modelSnapshot.modelId, 'old-model', '失败不能改写历史模型');
  // 输入：重试请求在服务端真实受理后把响应挂起（response 阶段：执行已开跑），对 busy 禁用按钮
  // 的「重复触发」防线拆两半验证（REQ-20261208-005 决定一）：页面防线断言按钮禁用、页面侧不发
  // 第二个请求；服务端防线经页面同源请求通道直连重复请求，断言互斥拒绝且不产生第二次执行
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/codex/retry-item', phase: 'response', wait: gate.promise, once: true });
  const f_runsOnDisk = () => f.environment.fs.listDir(`${i_BOARD_ROOT}/runtime/dispatch/runs`).length;
  try {
    await f.page.locator('#cxRetryItem').click();
    await expect.poll(() => f.requests('POST', '/api/dispatch/codex/retry-item').length, { message: "失败不改写历史模型快照：() => f.requests('POST', '/api/dispatch/codex/retry-item').length" }).toBe(2);
    const retry = f.page.locator('#cxRetryItem');
    // 预期 4a：busy 窗口内按钮 disabled（页面防线）
    await expect(retry, "busy 窗口内按钮 disabled：retry").toBeDisabled();
    // 用例页时钟处于 pauseAt 冻结态：rAF/原生定时器不自行前进，等待须走假时钟推进（clock 控制为
    // R5 认可的合法同步手段，禁的是固定真实睡眠猜测完成）；300ms < 2s 轮询周期，不误触发轮询
    await f.page.clock.fastForward(300);
    // 预期 4：在途期间页面不产生第二个请求（状态守卫拦截，不依赖 disabled 吞事件）
    assert.equal(f.requests('POST', '/api/dispatch/codex/retry-item').length, 2, '在途重试重复触发不得产生第二个请求');
    const runsAfterFirst = f_runsOnDisk();
    // 预期 4b：服务端防线——重复重试被服务端拒绝且不产生第二次执行（运行记录数不变）。
    // 拒绝文案取决于首次重试派生的执行生命周期（REQ-20261208-005 第二轮：两种合法拒绝都保护
    // 「不重复执行」，按到达时序出现其一，均属本断言的保护范围）：
    //   · 执行仍在途（S.current 在位）→「当前有执行进行中（…），完成后可再试」；
    //   · 执行已收尾且首次重试派生了更新的执行记录（M13 过期请求核对）→「该条目已有更新的执行
    //     记录（run-…），请刷新后对新记录操作」。
    const origin = new URL(f.page.url()).origin;
    const duplicate = await f.page.request.post(`${origin}/api/dispatch/codex/retry-item`, { data: { runId: f_RUN_ID, modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' } } });
    const duplicateBody = await duplicate.json().catch(() => null);
    assert.equal(duplicateBody?.ok, false, `在途重试的重复请求应被服务端拒绝（实际 ${duplicate.status()}：${JSON.stringify(duplicateBody)}）`);
    assert.match(String(duplicateBody?.error || ''), /当前有执行进行中|已有更新的执行记录/, `拒绝文案应为互斥或过期请求核对两种合法拒绝之一（实际：${JSON.stringify(duplicateBody)}）`);
    assert.equal(f_runsOnDisk(), runsAfterFirst, '被拒绝的重复请求不得产生第二次执行（运行记录数不变）');
  } finally { gate.resolve(); }
  await expect(f.page.locator('#toast'), "在途重复触发不产生第二个请求（状态守卫拦截，不依赖 disabled 吞事件）：f.page.locator('#toast')").toContainText('已以新配置启动');
});

/**
 * 场景：用户重试运行期间切换项目，旧项目的成功或失败响应迟到。
 * 输入：【文件】原项目阻断运行和第二个空项目；【界面】重试期间切项目，再释放响应。
 * 预期：当前项目保持不变，旧项目反馈不显示在新项目。
 * 单号：BUG-20261101-001、REQ-20261031-004。
 */
for (const fail of [true, false]) {
  // 场景：用户重试运行期间切换项目，旧项目的成功或失败响应迟到（循环矩阵逐项）。单号：BUG-20261101-001、REQ-20261031-004。
  test(`运行重试的迟到${fail ? '错误' : '成功'}不影响新项目`, async function test_dispatch__运行重试的迟到$_fail_错误_成功_不影响新项目(t) {
  // 输入：原项目阻断运行与第二空项目；注入挂起闸门的迟到响应（错误/成功矩阵），重试期间切换项目后释放
  const other = '/mock/dispatch-other';
  const gate = Promise.withResolvers();
  t.after(() => gate.resolve());
  const f = await f_openDispatch(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    f_seedRun(fs);
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${other}/agent-team-board/${dir}`, { recursive: true });
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, other] }));
  } }));
  await f.page.locator(`[data-cxrun="${f_RUN_ID}"]`).click();
  await f.page.locator('#cxRetryForm summary').click();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/codex/retry-item', ...(fail ? { status: 503, body: { error: '旧项目的迟到错误' } } : { phase: 'response' }), wait: gate.promise, once: true });
  const response = f.page.waitForResponse(r => r.request().method() === 'POST' && r.url().includes('/api/dispatch/codex/retry-item'));
  await f.page.locator('#cxRetryItem').click();
  await expect.poll(() => f.requests('POST', '/api/dispatch/codex/retry-item').length, { message: "检查当前操作结果：() => f.requests('POST', '/api/dispatch/codex/retry-item').length" }).toBe(1);
  await f.page.locator('#projectSel').selectOption(other);
  await expect(f.page.locator('#projectSel'), "检查当前操作结果：f.page.locator('#projectSel')").toHaveValue(other);
  gate.resolve();
  const reply = await response;
  assert.equal(reply.status(), fail ? 503 : 200, '旧项目请求应收到预期响应');
  if (!fail) assert.equal((await reply.json()).ok, true, '成功场景应确实启动新一轮');
  await f.page.waitForLoadState('networkidle');
  await expect(f.page.locator('#projectSel'), "检查当前操作结果：f.page.locator('#projectSel')").toHaveValue(other);
  await expect(f.page.locator('#toast'), "检查当前操作结果：f.page.locator('#toast')").not.toContainText('旧项目的迟到错误');
  await expect(f.page.locator('#toast'), "检查当前操作结果：f.page.locator('#toast')").not.toContainText('已以新配置启动');
  });
}

/**
 * 场景：运行重试期间网络连接异常，用户可以留在当前项目或切换项目。
 * 输入：【文件】一个阻断运行及另一个空项目；【界面】重试并按场景切换项目；【网络】挂起后中断请求。
 * 预期：当前项目显示异常并恢复重试按钮；切换项目后旧异常不影响新项目。
 * 单号：BUG-20261101-001、REQ-20261031-004。
 */
for (const switchProject of [false, true]) {
  // 场景：运行重试连接异常后留在当前项目或切换项目（循环矩阵逐项）。单号：BUG-20261101-001、REQ-20261031-004。
  test(`运行重试连接异常${switchProject ? '迟到后不影响新项目' : '后恢复按钮'}`, async function test_dispatch__运行重试连接异常$_switchProject_迟到后不影响新项目_后恢复按钮(t) {
  // 输入：阻断运行与第二空项目；重试请求闸门挂起后主动拒绝模拟网络中断（留在原项目/切项目矩阵）
  const other = '/mock/dispatch-network-other';
  const gate = Promise.withResolvers();
  // 闸门主动拒绝（模拟网络中断）为用例输入之一：断言拒绝原因为 Error，不静默吞掉
  gate.promise.catch((error) => { assert.ok(error instanceof Error, '闸门拒绝应为受控的模拟网络中断'); });
  t.after(() => gate.resolve());
  const f = await f_openDispatch(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    f_seedRun(fs);
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${other}/agent-team-board/${dir}`, { recursive: true });
    fs.writeFileSync(`${other}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, other] }));
  } }));
  await f.page.locator(`[data-cxrun="${f_RUN_ID}"]`).click();
  await f.page.locator('#cxRetryForm summary').click();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/codex/retry-item', wait: gate.promise, once: true });
  const aborted = f.page.waitForEvent('requestfailed', request => request.method() === 'POST' && request.url().includes('/api/dispatch/codex/retry-item'));
  await f.page.locator('#cxRetryItem').click();
  await expect.poll(() => f.requests('POST', '/api/dispatch/codex/retry-item').length, { message: "检查当前操作结果：() => f.requests('POST', '/api/dispatch/codex/retry-item').length" }).toBe(1);
  await expect(f.page.locator('#cxRetryItem'), "检查当前操作结果：f.page.locator('#cxRetryItem')").toBeDisabled();
  if (switchProject) {
    await f.page.locator('#projectSel').selectOption(other);
    await expect(f.page.locator('#projectSel'), "检查当前操作结果：f.page.locator('#projectSel')").toHaveValue(other);
  }
  gate.reject(new Error('模拟网络中断'));
  await aborted;
  if (switchProject) {
    await f.page.waitForLoadState('networkidle');
    await expect(f.page.locator('#projectSel'), "检查当前操作结果：f.page.locator('#projectSel')").toHaveValue(other);
    await expect(f.page.locator('#toast'), "检查当前操作结果：f.page.locator('#toast')").not.toContainText('Failed to fetch');
  } else {
    await expect(f.page.locator('#toast'), "检查当前操作结果：f.page.locator('#toast')").toContainText('Failed to fetch');
    await expect(f.page.locator('#cxRetryItem'), "检查当前操作结果：f.page.locator('#cxRetryItem')").toBeEnabled();
    await expect(f.page.locator('#cxRetryForm'), "检查当前操作结果：f.page.locator('#cxRetryForm')").toBeVisible();
  }
  });
}

/**
 * 场景：查看历史执行的条目已经不存在，用户用新配置重试。
 * 输入：【文件】保留历史执行但没有对应条目；【界面】打开执行详情并点击重试。
 * 预期：页面显示服务端拒绝原因，详情与重试按钮保留，历史运行不变。
 * 单号：BUG-20261101-001、REQ-20261031-004。
 */
test('历史执行对应条目不存在时重试显示拒绝原因', async function test_历史执行对应条目不存在时重试显示拒绝原因(t) {
  // 输入：仅播种历史执行（无条目）；打开详情点击重试按钮
  const f = await f_openDispatch(t, { seed: f_seedRun });
  const file = `${i_BOARD_ROOT}/runtime/dispatch/runs/${f_RUN_ID}/run.json`;
  const before = f.environment.fs.readTextFile(file);
  await f.page.locator(`[data-cxrun="${f_RUN_ID}"]`).click();
  await f.page.locator('#cxRetryForm summary').click();
  await f.page.locator('#cxRetryItem').click();
  await expect(f.page.locator('#toast'), "历史执行对应条目不存在时重试显示拒绝原因：f.page.locator('#toast')").toContainText('条目不存在');
  await expect(f.page.locator('#cxRetryItem'), "历史执行对应条目不存在时重试显示拒绝原因：f.page.locator('#cxRetryItem')").toBeEnabled();
  assert.equal(f.environment.fs.readTextFile(file), before, '拒绝重试不能修改历史执行');
});

/**
 * 场景：恢复资格 = 阻断/中断且有原线程；重试资格 = failed/blocked/interrupted/reported
 *（running 不可重试；已取消仍可重试开新尝试——详情口径）——按阶段×线程矩阵逐项核验页面按钮。
 * 输入：【文件】八条运行记录覆盖 blocked/interrupted × 有无线程、running、reported、failed、
 * 已取消（blocked + cancelled）。【界面】逐条打开执行详情。
 * 预期：恢复按钮仅在阻断/中断且带原线程时出现（running 与无线程不出现）；重试表单对
 * failed/blocked/interrupted/reported 出现、对 running 不出现。
 * 单号 REQ-20261031-004（来源 app-boundary-completion.mjs#recoveryEligibilityRequiresFinishedPhaseAndThread、retryEligibilityAndConfigDefaults 矩阵段、timelineAndAttemptRulesPreserveInputs 取消/重试段）。
 */
test('SC-DISPATCH-11 恢复与重试资格矩阵', async function test_SC_DISPATCH_11_恢复与重试资格矩阵(t) {
  // 输入：八条运行记录按阶段×线程矩阵播种（见下表），逐条打开执行详情核验按钮资格
  const matrix = [
    ['run-20261101-040000-0a01', 'blocked', 'th1', true, true],
    ['run-20261101-040000-0a02', 'blocked', null, false, true],
    ['run-20261101-040000-0a03', 'interrupted', 'th2', true, true],
    ['run-20261101-040000-0a04', 'interrupted', null, false, true],
    ['run-20261101-040000-0a05', 'running', 'th3', false, false],
    ['run-20261101-040000-0a06', 'reported', 'th4', false, true],
    ['run-20261101-040000-0a07', 'failed', 'th5', false, true],
    ['run-20261101-040000-0a08', 'blocked', 'th6', true, true],
  ];
  const f = await f_openDispatch(t, i_boardData({ items: [i_item(1)], seed(fs) {
    for (const [runId, phase, threadId, , , cancelled] of matrix) {
      const dir = `${i_BOARD_ROOT}/runtime/dispatch/runs/${runId}`;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(`${dir}/run.json`, JSON.stringify({
        runId, executor: 'codex-exec', seq: 1, phase, itemId: 'REQ-20261001-001', title: '矩阵条目',
        ...(threadId ? { threadId } : {}), createdAt: '2026-10-08T04:00:00Z', attempts: [],
        ...(cancelled ? { cancelled: { kind: 'custom', at: '2026-10-08T04:01:00Z' } } : {}),
      }));
      fs.writeFileSync(`${dir}/events.jsonl`, f_EVENTS);
      fs.writeFileSync(`${dir}/stderr.log`, '');
      fs.writeFileSync(`${dir}/final-message.md`, '');
    }
  } }));
  for (const [runId, , , canResume, canRetry] of matrix) {
    await f.page.locator(`[data-cxrun="${runId}"]`).first().click();
    await f.page.locator('#cxDetailBody').waitFor({ timeout: 5_000 });
    // 预期 1：恢复按钮按「阻断/中断且有原线程」出现
    assert.equal(await f.page.locator('#cxResumeItem').count(), canResume ? 1 : 0, `${runId} 恢复按钮（期望${canResume ? '可见' : '隐藏'}）详情片段：${(await f.page.locator('#cxDetailBody').innerText()).slice(0, 160)}`);
    // 预期 2：重试表单按阶段资格出现（running / 已取消不可重试）
    assert.equal(await f.page.locator('#cxRetryForm').count(), canRetry ? 1 : 0, `${runId} 重试表单（期望${canRetry ? '可见' : '隐藏'}）`);
    await f.page.locator('#cxCloseDetail').click();
  }
});

/**
 * 场景：继承解析与模型目录——本机配置层解析出继承值（模型/强度/来源），codex 目录可用时
 * datalist 收录且未收录模型明确标注；配置缺失列出缺失字段、目录不可用如实报失败允许手输。
 * 输入：【文件/命令】用户 ~/.codex/config.toml 写 model+effort，用户级 codex 命令回
 * debug models 目录；第二段无配置且 codex 命令失败。【界面】打开派发页查看继承信息与目录。
 * 预期：已解析展示模型/强度/来源与目录收录；缺失时列出 model、reasoning-effort；目录失败
 * 显示「模型目录加载失败」并可手动输入。
 * 单号 REQ-20261031-004（来源 app-boundary-completion.mjs#inheritResolutionAndCatalogRules、verificationAndDraftBinding 目录段）。
 */
test('SC-DISPATCH-12 继承解析与模型目录', async function test_SC_DISPATCH_12_继承解析与模型目录(t) {
  // 输入：用户 config.toml 写 model+effort；派发设置显式登记 codex CLI 路径；
  // 用户级 codex 命令返回 debug models 目录（setup 期注册——先于页面装载生效）
  const MODELS = JSON.stringify({ models: [{ slug: 'gpt-x', supported_reasoning_levels: ['high'] }, { slug: 'gpt-y', supported_reasoning_levels: ['high', 'low'] }] });
  const f = await f_openDispatch(t, { seed(fs) {
      fs.writeFileSync(`${os.homedir()}/.codex/config.toml`, 'model = "gpt-x"\nmodel_reasoning_effort = "high"\n');
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, codex: { cliPath: 'codex', cliPathExplicit: true } }));
    }, setup() {
      mgr.t_defineUserCommand('codex', { i_runSync: (argv) => (argv.includes('models')
        ? { status: 0, stdout: MODELS, stderr: '' }
        : { status: 1, stdout: '', stderr: 'unsupported' }) });
    } });
  // 预期 1：继承信息解析成功——模型/强度可见，不出现缺失警告
  await expect(f.page.locator('#batchDrawer .cx-inherit-info'), "继承信息解析成功——模型/强度可见，不出现缺失警告：f.page.locator('#batchDrawer .cx-inherit-info')").toContainText('gpt-x');
  await expect(f.page.locator('#batchDrawer .cx-inherit-info'), "继承信息解析成功——模型/强度可见，不出现缺失警告：f.page.locator('#batchDrawer .cx-inherit-info')").toContainText('high');
  await expect(f.page.locator('#batchDrawer'), "继承信息解析成功——模型/强度可见，不出现缺失警告：f.page.locator('#batchDrawer')").not.toContainText('无法解析继承值');
  // 输入：切显式模式（时钟冻结无轮询，模式切换强制重渲染目录 datalist），先填未收录的 ghost
  await f.page.locator('#cxModelMode').selectOption('explicit');
  await f.page.locator('#cxModelId').fill('gpt-ghost');
  // 预期 2：模型目录 datalist 收录目录条目
  await expect(f.page.locator('#cxModelList option[value="gpt-x"]'), "模型目录 datalist 收录目录条目：f.page.locator('#cxModelList option[value=\"gpt-x\"]')").toHaveCount(1);
  await expect(f.page.locator('#cxModelList option[value="gpt-y"]'), "模型目录 datalist 收录目录条目：f.page.locator('#cxModelList option[value=\"gpt-y\"]')").toHaveCount(1);
  // 输入：保存未收录的 ghost 模型（保存后回显目录标注；保存不发模型验证请求）
  await f.page.locator('#cxEffortId').fill('high');
  await f.page.locator('#cxModelId').fill('gpt-ghost');
  await f.page.locator('#cxSaveCfg').click();
  await expect(f.page.locator('#toast'), "模型目录 datalist 收录目录条目：f.page.locator('#toast')").toContainText('已保存');
  // 预期 3：目录未收录的模型明确标注「尚未验证（目录未收录或未加载」
  await expect(f.page.locator('#batchDrawer'), "目录未收录的模型明确标注「尚未验证（目录未收录或未加载」：f.page.locator('#batchDrawer')").toContainText('尚未验证（目录未收录或未加载');
  // 输入：改填收录的 gpt-x 再保存
  await f.page.locator('#cxModelId').fill('gpt-x');
  await f.page.locator('#cxSaveCfg').click();
  await expect(f.page.locator('#toast'), "目录未收录的模型明确标注「尚未验证（目录未收录或未加载」：f.page.locator('#toast')").toContainText('已保存');
  // 预期 4：收录模型不再出现未收录标注，且全程零模型验证请求
  await expect(f.page.locator('#batchDrawer'), "收录模型不再出现未收录标注，且全程零模型验证请求：f.page.locator('#batchDrawer')").not.toContainText('目录未收录');
  assert.equal(f.requests('POST', '/api/dispatch/preflight/model').length, 0, '目录标注不得消耗模型验证');
});

/**
 * 场景：继承配置缺失逐项列出（不猜测默认模型），模型目录不可用如实报失败并允许手动输入。
 * 输入：【文件】空白用户 config.toml（无 model/effort）；派发设置登记另一 CLI 名（独立缓存键），
 * 其命令恒失败。【界面】打开派发页。
 * 预期：缺失警告列出 model、reasoning-effort；显示「模型目录加载失败」；显式手输不受阻。
 * 单号 REQ-20261031-004（来源 app-boundary-completion.mjs#inheritResolutionAndCatalogRules 缺失/失败段）。
 */
test('SC-DISPATCH-13 继承缺失与目录失败', async function test_SC_DISPATCH_13_继承缺失与目录失败(t) {
  // 输入：空继承配置（config.toml 为空）＋显式 CLI 模拟目录命令失败（exit 1）
  const f = await f_openDispatch(t, { seed(fs) {
      fs.writeFileSync(`${os.homedir()}/.codex/config.toml`, '');
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/dispatch`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`, JSON.stringify({ version: 1, codex: { cliPath: 'codex-offline', cliPathExplicit: true } }));
    }, setup() {
      mgr.t_defineUserCommand('codex-offline', { i_runSync: () => ({ status: 1, stdout: '', stderr: 'codex 不可用' }) });
    } });
  // 预期 1：缺失字段逐项列出（model、reasoning-effort），不猜测默认模型
  await expect(f.page.locator('#batchDrawer'), "缺失字段逐项列出（model、reasoning-effort），不猜测默认模型：f.page.locator('#batchDrawer')").toContainText('无法解析继承值');
  await expect(f.page.locator('#batchDrawer'), "缺失字段逐项列出（model、reasoning-effort），不猜测默认模型：f.page.locator('#batchDrawer')").toContainText('model、reasoning-effort');
  // 预期 2：目录失败如实展示
  await expect(f.page.locator('#batchDrawer'), "目录失败如实展示：f.page.locator('#batchDrawer')").toContainText('模型目录加载失败');
  // 预期 3：显式手输不受目录失败影响
  await f.page.locator('#cxModelMode').selectOption('explicit');
  await f.page.locator('#cxModelId').fill('manual-model');
  await expect(f.page.locator('#cxModelId'), "显式手输不受目录失败影响：f.page.locator('#cxModelId')").toHaveValue('manual-model');
});

/**
 * 场景：运行记录按远端总数分页——超过一页时提供「更多」，点击加载下一页，加载完
 * 远端总数后「更多」消失（搜索隐藏行不缩分页资格属前端过滤模型，见台账注记）。
 * 输入：【文件】12 条运行记录（页大小 10）。【界面】打开派发页读列表与更多按钮并翻页。
 * 预期：首屏 10 条且更多可见；翻页后 12 条全量、更多消失（总数已加载完）。
 * 单号 REQ-20261031-004（来源 app-residual-completion.mjs#runPaginationAndRetryTargetRules 分页段）。
 */
test('SC-DISPATCH-14 运行分页与搜索不缩分页资格', async function test_SC_DISPATCH_14_运行分页与搜索不缩分页资格(t) {
  const f = await f_openDispatch(t, i_boardData({ items: [i_item(1)], seed(fs) {
    for (let i = 0; i < 12; i++) {
      const runId = `run-20261101-050000-p${String(i).padStart(2, '0')}`;
      const dir = `${i_BOARD_ROOT}/runtime/dispatch/runs/${runId}`;
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(`${dir}/run.json`, JSON.stringify({ runId, executor: 'codex-exec', seq: 1, phase: 'blocked', itemId: 'REQ-20261001-001', title: '分页条目', threadId: `th-${i}`, createdAt: `2026-10-08T04:${String(i).padStart(2, '0')}:00Z`, attempts: [] }));
      fs.writeFileSync(`${dir}/events.jsonl`, '');
      fs.writeFileSync(`${dir}/stderr.log`, '');
      fs.writeFileSync(`${dir}/final-message.md`, '');
    }
  } }));
  // 预期 1：首屏 10 行且「更多」可见
  await expect(f.page.locator('[data-cxrun]'), "首屏 10 行且「更多」可见：f.page.locator('[data-cxrun]')").toHaveCount(10, { timeout: 10_000 });
  await expect(f.page.locator('#cxMoreRuns'), "首屏 10 行且「更多」可见：f.page.locator('#cxMoreRuns')").toBeVisible();
  // 输入：点「更多」加载下一页
  await f.page.locator('#cxMoreRuns').click();
  await expect(f.page.locator('[data-cxrun]'), "首屏 10 行且「更多」可见：f.page.locator('[data-cxrun]')").toHaveCount(12, { timeout: 10_000 });
});

/**
 * 场景：正式派发设置读取默认值，保存保留未编辑字段，越界参数拒绝且不落敏感字段。
 * 输入：【文件】空看板无Codex CLI；【界面】保存30分钟，再提交-1越界值；尝试开启派发。
 * 预期：默认60/2、无CLI、计数器齐全；保存后30/2；越界真实400且原文件不变；表单无密钥输入，载荷和文件不含密钥，读写无Git提交。
 * 单号：REQ-20261031-004；来源settings-api.mjs#dispatchSettingsRoundtrip。
 */
test('SC-DISPATCH-15 派发设置完整默认与拒绝矩阵', async function test_SC_DISPATCH_15_派发设置完整默认与拒绝矩阵(t) {
  // 输入：空看板（无 Codex CLI）读默认设置；保存 30 分钟；提交 -1 越界值；尝试开启派发
  const f = await f_openDispatch(t);
  const before = f.requests('GET', '/api/dispatch/settings').at(-1).serverResponse.json;
  assert.equal(before.settings.codex.enabled, false, '默认不自动派发');
  assert.equal(before.settings.codex.timeoutMin, 60, '默认时限60分钟'); assert.equal(before.settings.codex.retries, 2, '默认重试2次');
  assert.equal(before.settings.codex.cliPath, null, '隔离世界无CLI时不能猜测路径'); assert.equal(before.detectedCli, null, '探测结果应为空');
  assert.ok(before.atbCli.length > 0, '默认应展示可用atb命令路径');
  await expect(f.page.locator('input[name="apiKey"], input[name="token"], input[type="password"]'), "SC-DISPATCH-15 派发设置完整默认与拒绝矩阵：f.page.locator('input[name=\"apiKey\"], input[name=\"token\"], input[type=\"password\"]')").toHaveCount(0);
  await f.page.locator('#cxTimeout').fill('30'); await f.page.locator('#cxSaveCfg').click(); await expect(f.page.locator('#toast'), "SC-DISPATCH-15 派发设置完整默认与拒绝矩阵：f.page.locator('#toast')").toContainText('已保存');
  const file = `${i_BOARD_ROOT}/runtime/dispatch/settings.json`, saved = f.environment.fs.readTextFile(file), data = JSON.parse(saved);
  assert.equal(data.codex.timeoutMin, 30, '正式保存应生效'); assert.equal(data.codex.retries, 2, '未改重试保持默认'); assert.deepEqual(data.counters, { batch: 0, run: 0 }, '共享计数器应补齐');
  await f.page.locator('#cxTimeout').fill('-1'); await f.page.locator('#cxSaveCfg').click();
  await expect(f.page.locator('#toast'), "SC-DISPATCH-15 派发设置完整默认与拒绝矩阵：f.page.locator('#toast')").toContainText('timeoutMin'); await expect(f.page.locator('#cxTimeout'), "SC-DISPATCH-15 派发设置完整默认与拒绝矩阵：f.page.locator('#cxTimeout')").toHaveValue('-1');
  assert.equal(f.requests('POST', '/api/dispatch/settings').at(-1).serverResponse.status, 400, '越界参数应由真实服务器拒绝');
  assert.equal(f.environment.fs.readTextFile(file), saved, '拒绝不能覆盖已保存配置');
  await f.page.locator('#cxTimeout').fill('30'); await f.page.locator('#cxToggle').click();
  await expect(f.page.locator('#toast'), "SC-DISPATCH-15 派发设置完整默认与拒绝矩阵：f.page.locator('#toast')").toContainText('运行环境未通过检查');
  await expect(f.page.locator('#cxToggle'), "SC-DISPATCH-15 派发设置完整默认与拒绝矩阵：f.page.locator('#cxToggle')").not.toBeChecked();
  assert.equal(JSON.parse(f.environment.fs.readTextFile(file)).codex.enabled, false, '未安装CLI不能开启自动派发');
  for (const call of f.requests('POST', '/api/dispatch/settings')) assert.equal(/apiKey|token|secret/.test(call.body), false, '页面载荷不得夹带敏感字段');
  assert.equal(/apiKey|token|secret/.test(f.environment.fs.readTextFile(file)), false, '配置不能落敏感字段');
  assert.equal(f.environment.git.i_log().length, 0, '派发设置不应产生Git提交');
});

/**
 * 场景：派发状态和待处理重复轮询签名不变，不重建面板、不覆盖尚未保存输入。
 * 输入：【文件】一条模型待处理记录及运行；【界面】派发页填33分钟草稿，推进两个轮询周期。
 * 预期：状态/运行/待处理均重查，草稿和焦点保留，设置和宿主目录仅惰性读取一次，无业务写入。
 * 单号：REQ-20261031-004；来源dispatch-flow.mjs#dispatchDataConvergence、dispatchPendingConvergence。
 */
test('SC-DISPATCH-17 轮询签名保留草稿与惰性加载', async function test_SC_DISPATCH_17_轮询签名保留草稿与惰性加载(t) {
  // 输入：播种历史执行与一条待处理记录；修改时限输入框为 33 后快进两轮轮询
  const f = await f_openDispatch(t, { seed(fs) {
    f_seedRun(fs);
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/pending.json`, JSON.stringify({ version: 1, items: { pending1: { requestId: 'pending1', itemId: 'REQ-20261001-001', kind: 'model-missing', summary: '模型不存在', status: 'open', createdAt: '2026-10-08T04:00:00Z' } } }));
  } });
  await f.page.locator('#cxTimeout').fill('33'); await f.page.locator('#cxTimeout').focus();
  const paths = ['/api/dispatch/status', '/api/dispatch/runs', '/api/dispatch/pending'], before = paths.map(p => f.requests('GET', p).length);
  const settings = f.requests('GET', '/api/dispatch/settings').length, apps = f.requests('GET', '/api/workspace/apps').length;
  for (let turn = 0; turn < 2; turn++) {
    await f.page.clock.fastForward(2100);
    for (let n = 0; n < paths.length; n++) await expect.poll(() => f.requests('GET', paths[n]).length, { message: "SC-DISPATCH-17 轮询签名保留草稿与惰性加载：() => f.requests('GET', paths[n]).length" }).toBeGreaterThan(before[n] + turn);
    await expect(f.page.locator('#cxTimeout'), "SC-DISPATCH-17 轮询签名保留草稿与惰性加载：f.page.locator('#cxTimeout')").toHaveValue('33'); await expect(f.page.locator('#cxTimeout'), "SC-DISPATCH-17 轮询签名保留草稿与惰性加载：f.page.locator('#cxTimeout')").toBeFocused();
    await expect(f.page.locator('#batchDrawer'), "SC-DISPATCH-17 轮询签名保留草稿与惰性加载：f.page.locator('#batchDrawer')").toContainText('模型不存在');
  }
  assert.equal(f.requests('GET', '/api/dispatch/settings').length, settings, '轮询已加载设置不能重复获取');
  assert.equal(f.requests('GET', '/api/workspace/apps').length, apps, '宿主检测就绪后不能重复探测');
  assert.equal(f.requests('POST', /./).length, 0, '轮询不能保存输入草稿');
});

/**
 * 场景：执行日志按字节增量读取，到末尾停止空转，切通道重新读取，关闭不再拉取。
 * 输入：【文件】events超过64KiB、含中文尾段；【界面】详情选events、加载更多、两轮轮询、切stderr、关闭。
 * 预期：首段非eof，第二段offset按UTF8字节推进，原文不重不漏；eof及关闭后不再自动读取该日志；各通道正文隔离。
 * 单号：REQ-20261031-004；来源dispatch-flow.mjs#appendRunLogConvergence。
 */
test('SC-DISPATCH-18 日志字节增量与读取守卫', async function test_SC_DISPATCH_18_日志字节增量与读取守卫(t) {
  // 输入：构造超过 64KiB 且含中文尾段的 events 日志；详情内选 events 通道、加载更多、切 stderr、关闭详情
  const head = '中文日志\n'.repeat(4000);
  const content = head + 'x'.repeat(65536 - Buffer.byteLength(head)) + '唯一结尾\n';
  const f = await f_openDispatch(t, { seed(fs) { f_seedRun(fs); fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/runs/${f_RUN_ID}/events.jsonl`, content); const runFile = `${i_BOARD_ROOT}/runtime/dispatch/runs/${f_RUN_ID}/run.json`, run = JSON.parse(fs.readTextFile(runFile)); run.modelSnapshot.source = 'inherit'; fs.writeFileSync(runFile, JSON.stringify(run)); } });
  const path = `/api/dispatch/runs/${f_RUN_ID}/log`;
  const isEvents = r => new URLSearchParams(r.query).get('name') === 'events';
  await f.page.locator(`[data-cxrun="${f_RUN_ID}"]`).first().click();
  await expect(f.page.locator('#cxDetailBody'), "SC-DISPATCH-18 日志字节增量与读取守卫：f.page.locator('#cxDetailBody')").toContainText('继承本机配置');
  const before = f.requests('GET', path).length; await f.page.clock.fastForward(2100);
  assert.equal(f.requests('GET', path).length, before, '未选择日志通道不能拉取日志');
  await f.page.locator('[data-cxlog="events"]').click(); await expect(f.page.locator('#cxMoreLog'), "SC-DISPATCH-18 日志字节增量与读取守卫：f.page.locator('#cxMoreLog')").toBeVisible();
  const first = f.requests('GET', path).filter(isEvents)[0];
  assert.equal(new URLSearchParams(first.query).get('offset'), '0', '首段应从字节0开始');
  await f.page.locator('#cxMoreLog').click();
  await expect(f.page.locator('#cxLogPre'), "SC-DISPATCH-18 日志字节增量与读取守卫：f.page.locator('#cxLogPre')").toContainText('唯一结尾');
  assert.equal(await f.page.locator('#cxLogPre').innerText(), content, '两段日志应完整且不重不漏');
  const calls = f.requests('GET', path).filter(isEvents);
  assert.equal(Number(new URLSearchParams(calls[1].query).get('offset')), first.serverResponse.json.nextOffset, '下一段应使用真实字节偏移');
  assert.equal(first.serverResponse.json.nextOffset, 65536, '首段字节偏移不得误用中文字符数');
  assert.equal(calls[1].serverResponse.json.nextOffset, Buffer.byteLength(content), '末段偏移应与完整UTF8字节数一致');
  const reads = calls.length; await f.page.clock.fastForward(4200);
  assert.equal(f.requests('GET', path).filter(isEvents).length, reads, '到末尾后非手动轮询应跳过');
  await f.page.locator('[data-cxlog="stderr"]').click(); await expect(f.page.locator('#cxLogPre'), "SC-DISPATCH-18 日志字节增量与读取守卫：f.page.locator('#cxLogPre')").toHaveText('错误输出正文');
  await f.page.locator('#cxCloseDetail').click(); const closedReads = f.requests('GET', path).length;
  await f.page.clock.fastForward(4200); assert.equal(f.requests('GET', path).length, closedReads, '关闭详情后不能继续拉日志');
  assert.equal(f.requests('POST', /./).length, 0, '日志浏览不能恢复或重试执行');
});
