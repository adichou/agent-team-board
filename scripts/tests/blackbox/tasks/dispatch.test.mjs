import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openBoard, BOARD_ROOT, PROJECT_ROOT } from '../utils.mjs';
import { boardData, item } from '../baord-data.mjs';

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
  const f = await openBoard(t, { backend: 'process', ...options });
  await f.page.clock.install({ time: new Date('2026-10-08T04:00:00Z') });
  await f.page.clock.pauseAt(new Date('2026-10-08T04:00:01Z'));
  await f.context.addInitScript(({ key, snapshot }) => sessionStorage.setItem(key, JSON.stringify(snapshot)), { key: `atb.viewstate:${PROJECT_ROOT}`, snapshot: { v: 1, view: 'runs', batchMode: 'codex' } });
  await f.page.goto(`http://127.0.0.1:8888/?project=${encodeURIComponent(PROJECT_ROOT)}&view=runs`);
  await expect(f.page.locator('#cxSaveCfg')).toBeVisible();
  await f.page.waitForLoadState('networkidle');
  return f;
}

/**
 * 编号：SC-DISPATCH-01
 * 场景：存量Codex任务快照恢复，配置默认值与只读加载。
 * 输入：【文件】空看板。【界面】恢复schema v1的runs/codex浏览快照。
 * 预期：沿用真实兼容入口显示60分钟、重试2次、继承模式；不自动保存或验证模型。
 * 单号：REQ-20261025-001；来源：dispatch-flow.mjs#dispatchDataConvergence、app-boundary-completion.mjs#retryEligibilityAndConfigDefaults
 */
test('SC-DISPATCH-01 存量快照恢复与配置默认值', { timeout: 30_000 }, async t => {
  const f = await openDispatch(t);
  await expect(f.page.locator('#cxTimeout')).toHaveValue('60');
  await expect(f.page.locator('#cxRetries')).toHaveValue('2');
  await expect(f.page.locator('#cxModelMode')).toHaveValue('inherit');
  await expect(f.page.locator('#cxToggle')).not.toBeChecked();
  assert.equal(f.requests('POST', '/api/dispatch/settings').length, 0, '恢复浏览快照不能自动保存配置');
  assert.equal(f.requests('POST', '/api/dispatch/preflight/model').length, 0, '恢复页面不能消耗模型验证请求');
});

/**
 * 编号：SC-DISPATCH-02
 * 场景：派发配置保存零次重试与刷新恢复。
 * 输入：【文件】默认配置。【界面】设30分钟、重试0、开启重启恢复和非Git许可，保存并刷新两次。
 * 预期：真实配置持久化，零次不被默认覆盖，刷新不重复保存。
 * 单号：REQ-20261025-001；来源：settings-api.mjs#dispatchSettingsRoundtrip、app-boundary-completion.mjs#retryEligibilityAndConfigDefaults
 */
test('SC-DISPATCH-02 配置保存与零次重试持久化', { timeout: 30_000 }, async t => {
  const f = await openDispatch(t);
  await f.page.locator('#cxTimeout').fill('30');
  await f.page.locator('#cxRetries').fill('0');
  await f.page.locator('#cxResumeRestart').check();
  await f.page.locator('#cxAllowNonGit').check();
  await f.page.locator('#cxSaveCfg').click();
  await expect(f.page.locator('#toast')).toContainText('已保存');
  const saved = JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/settings.json`)).codex;
  assert.equal(saved.timeoutMin, 30, '超时时限由服务器保存');
  assert.equal(saved.retries, 0, '零次重试是有效值');
  assert.equal(saved.resumeAfterRestart, true, '保存重启恢复许可');
  assert.equal(saved.allowNonGit, true, '保存非Git项目明确许可');
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('#cxTimeout')).toHaveValue('30');
    await expect(f.page.locator('#cxRetries')).toHaveValue('0');
  }
  assert.equal(f.requests('POST', '/api/dispatch/settings').length, 1, '重复读取不能保存配置');
});

/**
 * 编号：SC-DISPATCH-03
 * 场景：派发设置保存失败保留用户输入。
 * 输入：【文件】默认配置；settings一次503「派发保存失败」。【界面】填写45分钟后保存两次。
 * 预期：失败不丢草稿、不持久化45；重试保存成功。
 * 单号：REQ-20261025-001；来源：app-controls-completion.mjs#settingsFailureRetainsDraftAndRestoresBusy
 */
test('SC-DISPATCH-03 保存失败保留输入与重试', { timeout: 30_000 }, async t => {
  const f = await openDispatch(t);
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/settings', status: 503, body: { error: '派发保存失败' }, once: true });
  await f.page.locator('#cxTimeout').fill('45');
  await f.page.locator('#cxSaveCfg').click();
  await expect(f.page.locator('#toast')).toContainText('派发保存失败');
  await expect(f.page.locator('#cxTimeout')).toHaveValue('45');
  await f.page.locator('#cxSaveCfg').click();
  await expect(f.page.locator('#toast')).toContainText('已保存');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/settings.json`)).codex.timeoutMin, 45, '重试应保存保留输入');
});

/**
 * 编号：SC-DISPATCH-04
 * 场景：显式模型与推理强度保存。
 * 输入：【文件】默认继承配置。【界面】选指定模型，输入test-model/high，保存，再切继承保存。
 * 预期：两次真实配置分别explicit与inherit，不能隐式启动或验证模型。
 * 单号：REQ-20261025-001；来源：app-boundary-completion.mjs#verificationAndDraftBinding、settings-api.mjs#dispatchSettingsRoundtrip
 */
test('SC-DISPATCH-04 显式模型与恢复继承', { timeout: 30_000 }, async t => {
  const f = await openDispatch(t);
  await f.page.locator('#cxModelMode').selectOption('explicit');
  await f.page.locator('#cxModelId').fill('test-model');
  await f.page.locator('#cxEffortId').fill('high');
  await f.page.locator('#cxSaveCfg').click();
  await expect(f.page.locator('#toast')).toContainText('已保存');
  const read = () => JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/settings.json`)).codex.modelSelection;
  assert.deepEqual(read(), { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' }, '显式选择应逐字段持久化');
  await f.page.locator('#cxModelMode').selectOption('inherit');
  await f.page.locator('#cxSaveCfg').click();
  await expect.poll(() => read().mode).toBe('inherit');
  assert.equal(f.requests('POST', '/api/dispatch/preflight/model').length, 0, '保存配置不能隐式验证模型');
});

/**
 * 编号：SC-DISPATCH-05
 * 场景：待处理徽标和原因展示，徽标导航设置不执行恢复。
 * 输入：【文件】一条open的model-missing记录。【界面】恢复Codex任务页，检查原因并点击待处理徽标。
 * 预期：徽标计数1，原因真实显示，点击进入设置且不自动派发/重试。
 * 单号：REQ-20261025-001；来源：dispatch-flow.mjs#dispatchPendingConvergence
 */
test('SC-DISPATCH-05 待处理徽标与原因导航', { timeout: 30_000 }, async t => {
  const f = await openDispatch(t, { seed(fs) {
    fs.mkdirSync(`${BOARD_ROOT}/runtime/dispatch`, { recursive: true });
    fs.writeFileSync(`${BOARD_ROOT}/runtime/dispatch/pending.json`, JSON.stringify({ version: 1, items: { pd1: { requestId: 'pd1', itemId: 'REQ-20261001-001', kind: 'model-missing', status: 'open', summary: '指定模型不存在', createdAt: '2026-10-08T04:00:00Z', updatedAt: '2026-10-08T04:00:00Z' } } }));
  } });
  await expect(f.page.locator('#cxPendingBadge')).toHaveText('待处理 1');
  await expect(f.page.locator('.cx-pending')).toContainText('指定模型不存在');
  await f.page.locator('#cxPendingBadge').click();
  await expect(f.page.locator('#settingsView')).toBeVisible();
  assert.equal(f.requests('POST', '/api/dispatch/codex/toggle').length, 0, '查看待处理不能自动开启派发');
  assert.equal(f.requests('POST', '/api/dispatch/codex/retry-item').length, 0, '查看待处理不能自动重试');
});

/**
 * 编号：SC-DISPATCH-06
 * 场景：执行详情的真实日志、错误、最终回复和报告空态。
 * 输入：【文件】blocked运行，events两行、stderr和final各含独特正文。【界面】打开运行并切换各日志页签。
 * 预期：日志完整不重复，每类正文对应真实文件，缺报告明确为空，关闭详情不改变记录。
 * 单号：REQ-20261025-001；来源：dispatch-flow.mjs#appendRunLogConvergence
 */
test('SC-DISPATCH-06 执行日志与最终回复页签', { timeout: 30_000 }, async t => {
  const f = await openDispatch(t, boardData({ items: [item(1)], seed: seedRun }));
  await f.page.locator(`[data-cxrun="${RUN_ID}"]`).first().click();
  await expect(f.page.locator('#cxDetailBody')).toContainText('thread-original');
  for (const [tab, text] of [['events', EVENTS], ['stderr', '错误输出正文'], ['final', '最终回复正文'], ['report', '尚无测试报告']]) {
    await f.page.locator(`[data-cxlog="${tab}"]`).click();
    await expect(f.page.locator('#cxDetailBody')).toContainText(text);
  }
  await f.page.locator('#cxCloseDetail').click();
  await expect(f.page.locator('#cxDetailBody')).toHaveCount(0);
  assert.equal(f.requests('POST', '/api/dispatch/codex/resume-item').length, 0, '查看日志不能恢复执行');
});

/**
 * 编号：SC-DISPATCH-07
 * 场景：按原配置恢复绑定确切运行，失败保留详情。
 * 输入：【文件】blocked且有原线程的运行；resume一次503「恢复失败」。【界面】打开详情，点击按原配置恢复。
 * 预期：请求只携带原runId，失败明确，详情不消失，不重建任务或更换配置。
 * 单号：REQ-20261025-001；来源：app-controls-completion.mjs#currentRunIsRequiredAndBoundToResume
 */
test('SC-DISPATCH-07 恢复绑定原运行与失败反馈', { timeout: 30_000 }, async t => {
  const f = await openDispatch(t, boardData({ items: [item(1)], seed: seedRun }));
  await f.page.locator(`[data-cxrun="${RUN_ID}"]`).first().click();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/codex/resume-item', status: 503, body: { error: '恢复失败' }, once: true });
  await f.page.locator('#cxResumeItem').click();
  await expect(f.page.locator('#toast')).toContainText('恢复失败');
  const calls = f.requests('POST', '/api/dispatch/codex/resume-item');
  assert.equal(calls.length, 1, '恢复只下发一次请求');
  assert.deepEqual(JSON.parse(calls[0].body), { runId: RUN_ID }, '恢复必须绑定确切原runId');
  await expect(f.page.locator('#cxDetailBody')).toContainText('thread-original');
});

/**
 * 编号：SC-DISPATCH-08
 * 场景：显式验证模型失败后恢复控件并保留配置。
 * 输入：【文件】默认设置。【界面】填写带空白模型与强度，模型验证一次503后重试失败。
 * 预期：请求参数去空白，错误可见，按钮恢复，不隐式保存项目配置。
 * 单号：REQ-20261025-001；来源：app-controls-completion.mjs#probeSingleFlightAndProjectIsolation
 */
test('SC-DISPATCH-08 模型验证失败保留输入与重试', { timeout: 30_000 }, async t => {
  const f = await openDispatch(t);
  await f.page.locator('#cxModelMode').selectOption('explicit');
  await f.page.locator('#cxModelId').fill(' test-model ');
  await f.page.locator('#cxEffortId').fill(' high ');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/preflight/model', status: 503, body: { error: '模型验证离线' } });
  await f.page.locator('#cxModelProbe').click();
  await expect(f.page.locator('#batchDrawer')).toContainText('模型验证离线');
  await expect(f.page.locator('#cxModelProbe')).toBeEnabled();
  await expect(f.page.locator('#cxModelId')).toHaveValue(' test-model ');
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/dispatch/preflight/model')[0].body), { modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' } }, '验证载荷应去空白');
  await f.page.locator('#cxModelProbe').click();
  await expect.poll(() => f.requests('POST', '/api/dispatch/preflight/model').length).toBe(2);
  assert.equal(f.requests('POST', '/api/dispatch/settings').length, 0, '验证模型不隐式保存配置');
});

/**
 * 编号：SC-DISPATCH-10
 * 场景：以新模型重试只影响选中运行，失败保留目标。
 * 输入：【文件】blocked带原模型的运行。【界面】展开改模型，填test-model/high，retry-item一次503。
 * 预期：目标文案与载荷绑定原runId，按钮恢复，原记录与原模型仍可读。
 * 单号：REQ-20261025-001；来源：app-residual-completion.mjs#runPaginationAndRetryTargetRules、app-boundary-completion.mjs#retryEligibilityAndConfigDefaults
 */
test('SC-DISPATCH-10 新模型重试绑定运行且失败保留', { timeout: 30_000 }, async t => {
  const f = await openDispatch(t, { seed: seedRun });
  await f.page.locator(`[data-cxrun="${RUN_ID}"]`).click();
  await f.page.locator('#cxRetryForm summary').click();
  await f.page.locator('#cxRetryModel').fill(' test-model ');
  await f.page.locator('#cxRetryEffort').fill(' high ');
  await expect(f.page.locator('#cxRetryTarget')).toContainText('模型 test-model / 强度 high');
  await f.environment.http.injectFault({ method: 'POST', path: '/api/dispatch/codex/retry-item', status: 503, body: { error: '重试暂不可用' }, once: true });
  await f.page.locator('#cxRetryItem').click();
  await expect(f.page.locator('#toast')).toContainText('重试暂不可用');
  await expect(f.page.locator('#cxRetryItem')).toBeEnabled();
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/dispatch/codex/retry-item')[0].body), { runId: RUN_ID, modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' } }, '重试只提交选中运行及新模型');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${BOARD_ROOT}/runtime/dispatch/runs/${RUN_ID}/run.json`)).modelSnapshot.modelId, 'old-model', '失败不能改写历史模型');
});
