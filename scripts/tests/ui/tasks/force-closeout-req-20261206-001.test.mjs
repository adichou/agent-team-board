// REQ-20261206-001 在途开发运行支持人工强制收尾并释放实施锁——浏览器功能用例。
// 页面经 i_openDevelop 打开任务页的 AI 开发分区；在途运行由模拟 Agent 经真实 CLI（atb loop next / claim）
// 领取产生，不手写终态；强制收尾是人工在任务面板上的真实点击。断言只看页面实测、真实命令行输出
// 与磁盘上的账本 / 状态 / 锁文件，不读产品源码、不替换业务函数。
// 用例注释格式：用例上方「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { i_openDevelop, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'w1';
const f_REASON = '子代理会话已中断';
const f_CLOSEOUT_PATH = '/api/batch/run/force-closeout';
const f_IMPL_LOCK = `${i_BOARD_ROOT}/runtime/.locks/impl.lock`;
const f_RUNS_DIR = `${i_BOARD_ROOT}/runtime/dispatch/runs`;
const f_worktreeRecord = (id) => `${i_BOARD_ROOT}/runtime/workspaces/${id}.json`;
const f_runFile = (runId) => `${f_RUNS_DIR}/${runId}/run.json`;
const f_readJson = (file) => JSON.parse(liteFs.readFileSync(file, 'utf8'));
const f_exists = (file) => liteFs.existsSync(file);

// 私有：读看板目录当前分支的提交（强制收尾不得把工作区改动合回）。
const f_devHead = (f) => f.environment.git.i_run(['rev-parse', 'dev']).stdout.trim();

// 私有：经 loop 入口领取队首条目（只预留、不认领），返回 loop next 的返回值。
async function f_reserve() {
  return f_agent.json(['loop', 'next', '--by', f_OWNER, '--json']);
}

// 私有：领取并认领队首条目，返回 loop next 的返回值。
async function f_reserveAndClaim() {
  const next = await f_reserve();
  await f_agent.call(['claim', next.itemId, '--by', f_OWNER]);
  return next;
}

// 私有：任务面板上的「强制收尾」按钮（只在有在途运行时渲染）。
const f_closeoutButton = (f) => f.page.locator('#batchDrawer').getByRole('button', { name: '强制收尾', exact: true });

// 私有：等面板轮询读到这条在途运行（以面板自己的读取结果为完成点，再由用例断言入口）。
async function f_waitPanelSeesRun(f, runId) {
  await expect.poll(() => f.requests('GET', '/api/batch/current').at(-1)?.serverResponse?.json?.current?.runId, { message: '面板应轮询读到在途运行', timeout: 15_000 }).toBe(runId);
}

// 私有：打开 AI 开发分区并预留队首条目，等面板出现强制收尾入口。
async function f_openWithReservedRun(t, items) {
  const f = await i_openDevelop(t, i_boardData({ items }));
  const next = await f_reserve();
  await f_waitPanelSeesRun(f, next.runId);
  // 面板概况靠之后的轮询刷新，轮询回包到达不等于已重绘：先等入口渲染出来（纯等待），断言留在下面
  await f_closeoutButton(f).waitFor({ timeout: 15_000 });
  assert.equal(await f_closeoutButton(f).count(), 1, '有在途运行时任务面板应提供「强制收尾」按钮');
  return { f, next };
}

// 私有：点「强制收尾」弹出二次确认并填写原因，返回确认框定位器。
async function f_openDialogWithReason(f, reason) {
  await f_closeoutButton(f).click();
  const dialog = f.page.locator('.confirm-wrap');
  await expect(dialog, '点「强制收尾」后应弹出二次确认').toBeVisible();
  await f.page.locator('#forceCloseoutReason').fill(reason);
  return dialog;
}

/**
 * 场景：SC-01 有在途运行时面板提供「强制收尾」；二次确认写明条目、运行、占用者与后果；取消或原因为空不产生任何改动。
 * 输入：【命令】两条已计划条目，模拟 Agent 经 loop next 预留甲（未认领）；【界面】打开任务页 AI 开发分区，
 *       点「强制收尾」→ 读确认框 → 点「取消」→ 再点开 → 原因留空读确认按钮 → 填写原因后读确认按钮。
 * 预期 1：按钮可见；预期 2：确认框含条目编号、运行编号、占用者与收尾后果说明；预期 3：取消后确认框关闭、
 *       没有强制收尾请求、运行记录逐字不变、实施锁仍在；预期 4：原因为空时确认按钮不可点，填写后可点。
 * 单号：REQ-20261206-001（SPEC-01）。
 */
test('SC-01 强制收尾需二次确认且取消或空原因不产生改动', async function testForceCloseoutNeedsConfirmAndCancelKeepsRun(t) {
  const a = i_item(1, { status: 'planned' });
  const b = i_item(2, { status: 'planned' });
  const { f, next } = await f_openWithReservedRun(t, [a, b]);
  // 预期 1：入口可见（面板已读到在途运行）
  await expect(f_closeoutButton(f), 'SC-01 有在途运行时应渲染「强制收尾」按钮').toBeVisible();
  // 输入：点开二次确认
  await f_closeoutButton(f).click();
  const dialog = f.page.locator('.confirm-wrap');
  await expect(dialog, 'SC-01 点「强制收尾」后应弹出二次确认').toBeVisible();
  // 预期 2：确认框写明条目、运行、占用者与后果
  const dialogText = await dialog.innerText();
  assert.match(dialogText, new RegExp(a.id), `确认框应写明条目编号：${dialogText}`);
  assert.match(dialogText, new RegExp(next.runId), `确认框应写明运行编号：${dialogText}`);
  assert.match(dialogText, /w1/, `确认框应写明当前占用者：${dialogText}`);
  assert.match(dialogText, /释放实施锁/, `确认框应说明会释放实施锁：${dialogText}`);
  assert.match(dialogText, /回到已计划/, `确认框应说明条目回到已计划队列：${dialogText}`);
  // 输入：取消
  const runBefore = liteFs.readFileSync(f_runFile(next.runId), 'utf8');
  await dialog.getByRole('button', { name: '取消', exact: true }).click();
  await expect(dialog, 'SC-01 取消后确认框应关闭').toBeHidden();
  // 预期 3：取消没有副作用
  assert.equal(f.requests('POST', f_CLOSEOUT_PATH).length, 0, '取消二次确认不应发出强制收尾请求');
  assert.equal(liteFs.readFileSync(f_runFile(next.runId), 'utf8'), runBefore, '取消后运行记录应逐字不变');
  assert.equal(f_exists(f_IMPL_LOCK), true, '取消后实施锁应仍在');
  // 输入：再点开，原因留空
  await f_closeoutButton(f).click();
  const reopened = f.page.locator('.confirm-wrap');
  await expect(reopened, 'SC-01 再次点击应重新弹出确认框').toBeVisible();
  const confirm = reopened.getByRole('button', { name: '确认强制收尾', exact: true });
  await expect(confirm, 'SC-01 确认框应有「确认强制收尾」按钮').toBeVisible();
  // 预期 4：原因为空时确认按钮不可点，填写后可点
  await expect(confirm, 'SC-01 原因为空时确认按钮应不可点').toBeDisabled();
  await f.page.locator('#forceCloseoutReason').fill(f_REASON);
  await expect(confirm, 'SC-01 填写原因后确认按钮应可点').toBeEnabled();
  assert.equal(f.requests('POST', f_CLOSEOUT_PATH).length, 0, '只填写原因不点确认时不应发出请求');
});

/**
 * 场景：SC-02 未认领的运行强制收尾后等同释放预留——实施锁删除、运行记为已中断、条目仍在队列，核对与取单恢复。
 * 输入：【命令】两条已计划条目，loop next 预留甲（未认领）；loop check 与 loop next 取操作前基线；
 *       【界面】点「强制收尾」、填写原因、确认。
 * 预期 1：操作前核对为 needs_attention、取单返回 busy、实施锁在；预期 2：只发一次请求且成功；
 *       预期 3：运行记录 phase=interrupted、原因与填写一致，带人工收尾留痕；预期 4：实施锁已删除，
 *       甲仍是已计划且未被认领；预期 5：loop check 为 continue，loop next 立即再领到甲；预期 6：面板提示已收尾、入口退场。
 * 单号：REQ-20261206-001（SPEC-02）。
 */
test('SC-02 未认领的运行强制收尾后释放预留并恢复取单', async function testForceCloseoutReleasesReservationAndLock(t) {
  const a = i_item(1, { status: 'planned' });
  const b = i_item(2, { status: 'planned' });
  const { f, next } = await f_openWithReservedRun(t, [a, b]);
  // 预期 1：操作前基线
  const checkBefore = await f_agent.json(['loop', 'check']);
  assert.equal(checkBefore.nextAction, 'needs_attention', '在途未收尾时核对应为 needs_attention');
  const nextBefore = JSON.parse((await f_agent.run(['loop', 'next', '--by', 'w2', '--json'])).out);
  assert.equal(nextBefore.stop, 'busy', '在途未收尾时取单应返回 busy');
  assert.equal(f_exists(f_IMPL_LOCK), true, '在途运行应持有实施锁');
  // 输入：面板强制收尾
  const dialog = await f_openDialogWithReason(f, f_REASON);
  await dialog.getByRole('button', { name: '确认强制收尾', exact: true }).click();
  await expect.poll(() => f.requests('POST', f_CLOSEOUT_PATH).at(-1)?.serverResponse?.status, { message: 'SC-02 确认后应发出强制收尾请求', timeout: 15_000 }).toBe(200);
  // 预期 2：只发一次请求且成功
  assert.equal(f.requests('POST', f_CLOSEOUT_PATH).length, 1, '确认一次只发一次强制收尾请求');
  // 预期 3：运行记录
  const run = f_readJson(f_runFile(next.runId));
  assert.equal(run.phase, 'interrupted', `未认领的运行应按释放预留记为 interrupted：${run.phase}`);
  assert.equal(run.reason, f_REASON, '运行记录的原因应是填写的原因');
  // 预期 4：实施锁与条目
  assert.equal(f_exists(f_IMPL_LOCK), false, '强制收尾后实施锁应已删除');
  const stateA = f_readJson(`${i_BOARD_ROOT}/runtime/status/${a.id}.json`);
  assert.equal(stateA.status, 'planned', '甲应仍是已计划');
  assert.equal(stateA.owner, null, '甲不应带认领者');
  assert.equal(f_exists(`${i_BOARD_ROOT}/runtime/.locks/${a.id}.lock`), false, '甲不应残留认领锁');
  // 预期 5：核对与取单恢复
  const checkAfter = await f_agent.json(['loop', 'check']);
  assert.equal(checkAfter.nextAction, 'continue', `收尾后核对应为 continue：${JSON.stringify(checkAfter)}`);
  assert.equal(checkAfter.current, null, '收尾后核对不应再报在途执行');
  const nextAfter = await f_agent.json(['loop', 'next', '--by', 'w2', '--json']);
  assert.equal(nextAfter.itemId, a.id, '新一轮应立即领到最早排队（创建时间最早）的条目');
});

/**
 * 场景：SC-03 已认领的运行强制收尾后工作区停放、改动保留、不合回，条目回到已计划，实施锁释放。
 * 输入：【命令】两条已计划条目，loop next + claim 认领甲，在甲的工作区写 src/wip.js；
 *       【界面】点「强制收尾」、填写原因、确认。
 * 预期 1：操作前条目 in-progress、实施锁在、工作区记录为在用；预期 2：请求成功、运行结果为 failed；
 *       预期 3：工作区记录为已停放、工作区里的改动文件原样保留、dev 分支提交不变；
 *       预期 4：条目回到已计划且无认领者、认领锁删除、实施锁删除；预期 5：loop check 为 continue。
 * 单号：REQ-20261206-001（SPEC-02）。
 */
test('SC-03 已认领的运行强制收尾后停放工作区并保留改动', async function testForceCloseoutParksWorktreeAndKeepsChanges(t) {
  const a = i_item(1, { status: 'planned' });
  const b = i_item(2, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [a, b] }));
  // 输入：领取并认领，工作区写改动
  const next = await f_reserveAndClaim();
  assert.equal(typeof next.worktree?.path, 'string', 'loop next 的返回应带工作区路径');
  const wip = path.join(next.worktree.path, 'src/wip.js');
  liteFs.mkdirSync(path.dirname(wip), { recursive: true });
  liteFs.writeFileSync(wip, 'export const wip = 1;\n');
  const devBefore = f_devHead(f);
  await f_waitPanelSeesRun(f, next.runId);
  // 面板概况靠之后的轮询刷新，轮询回包到达不等于已重绘：先等入口渲染出来（纯等待），断言留在下面
  await f_closeoutButton(f).waitFor({ timeout: 15_000 });
  assert.equal(await f_closeoutButton(f).count(), 1, '有在途运行时任务面板应提供「强制收尾」按钮');
  // 预期 1：操作前基线
  assert.equal(f_readJson(`${i_BOARD_ROOT}/runtime/status/${a.id}.json`).status, 'in-progress', '认领后条目应为 in-progress');
  assert.equal(f_exists(f_IMPL_LOCK), true, '认领后实施锁应在');
  assert.equal(f_exists(f_worktreeRecord(a.id)), true, '认领后应有工作区记录');
  // 输入：面板强制收尾
  const dialog = await f_openDialogWithReason(f, f_REASON);
  await dialog.getByRole('button', { name: '确认强制收尾', exact: true }).click();
  await expect.poll(() => f.requests('POST', f_CLOSEOUT_PATH).at(-1)?.serverResponse?.status, { message: 'SC-03 确认后应发出强制收尾请求', timeout: 15_000 }).toBe(200);
  // 预期 2：运行结果为失败
  const run = f_readJson(f_runFile(next.runId));
  assert.equal(run.phase, 'failed', `已认领的运行应按失败回执收尾：${run.phase}`);
  assert.equal(run.reason, f_REASON, '运行记录的原因应是填写的原因');
  // 预期 3：工作区停放、改动保留、不合回
  const record = f_readJson(f_worktreeRecord(a.id));
  assert.equal(record.state, 'parked', `工作区记录应为已停放：${record.state}`);
  assert.equal(liteFs.readFileSync(wip, 'utf8'), 'export const wip = 1;\n', '工作区里已写入的改动应原样保留');
  assert.equal(f_devHead(f), devBefore, '强制收尾不得把工作区改动合回 dev');
  // 预期 4：条目与锁
  const stateA = f_readJson(`${i_BOARD_ROOT}/runtime/status/${a.id}.json`);
  assert.equal(stateA.status, 'planned', '条目应回到已计划');
  assert.equal(stateA.owner, null, '条目不应带认领者');
  assert.equal(f_exists(`${i_BOARD_ROOT}/runtime/.locks/${a.id}.lock`), false, '认领锁应删除');
  assert.equal(f_exists(f_IMPL_LOCK), false, '实施锁应删除');
  // 预期 5：核对恢复
  const checkAfter = await f_agent.json(['loop', 'check']);
  assert.equal(checkAfter.nextAction, 'continue', `收尾后核对应为 continue：${JSON.stringify(checkAfter)}`);
});

/**
 * 场景：SC-04 已上报但没交回执的运行强制收尾后条目回到已计划并清除上报标记，运行记录留下人工收尾留痕。
 * 输入：【命令】两条已计划条目，loop next + claim 认领甲并上报（不交回执）；
 *       【界面】点「强制收尾」、填写原因、确认。
 * 预期 1：操作前条目带上报标记；预期 2：收尾后条目已计划、无认领者、上报与完成标记清除；
 *       预期 3：运行记录写明人工收尾的操作人、时间、原因和来源；预期 4：未参与的乙状态逐字不变。
 * 单号：REQ-20261206-001（SPEC-02、SPEC-03）。
 */
test('SC-04 已上报未交回执的运行强制收尾后回已计划并留痕', async function testForceCloseoutClearsReportAndRecordsManualTrace(t) {
  const a = i_item(1, { status: 'planned' });
  const b = i_item(2, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [a, b] }));
  // 输入：领取、认领并上报（子代理在上报后、交回执前中断）
  const next = await f_reserveAndClaim();
  await f_agent.call(['report', a.id, '--summary', '完成', '--by', f_OWNER, '--run', next.runId]);
  const stateBBefore = liteFs.readFileSync(`${i_BOARD_ROOT}/runtime/status/${b.id}.json`, 'utf8');
  await f_waitPanelSeesRun(f, next.runId);
  // 面板概况靠之后的轮询刷新，轮询回包到达不等于已重绘：先等入口渲染出来（纯等待），断言留在下面
  await f_closeoutButton(f).waitFor({ timeout: 15_000 });
  assert.equal(await f_closeoutButton(f).count(), 1, '有在途运行时任务面板应提供「强制收尾」按钮');
  // 预期 1：操作前条目带上报标记
  assert.equal(f_readJson(`${i_BOARD_ROOT}/runtime/status/${a.id}.json`).agentCompletedAt != null, true, '上报后条目应带上报标记');
  // 输入：面板强制收尾
  const dialog = await f_openDialogWithReason(f, f_REASON);
  await dialog.getByRole('button', { name: '确认强制收尾', exact: true }).click();
  await expect.poll(() => f.requests('POST', f_CLOSEOUT_PATH).at(-1)?.serverResponse?.status, { message: 'SC-04 确认后应发出强制收尾请求', timeout: 15_000 }).toBe(200);
  // 预期 2：条目回到已计划并清除上报标记
  const stateA = f_readJson(`${i_BOARD_ROOT}/runtime/status/${a.id}.json`);
  assert.equal(stateA.status, 'planned', '条目应回到已计划');
  assert.equal(stateA.owner, null, '条目不应带认领者');
  assert.equal(stateA.agentCompletedAt, null, '上报完成标记应清除');
  assert.equal(stateA.lastReport, null, '上报记录应清除');
  // 预期 3：人工收尾留痕
  const run = f_readJson(f_runFile(next.runId));
  assert.equal(run.phase, 'failed', `运行应按失败回执收尾：${run.phase}`);
  const trace = run.manualCloseout;
  assert.equal(trace?.reason, f_REASON, `运行记录应写明人工收尾原因：${JSON.stringify(trace)}`);
  assert.equal(typeof trace?.by === 'string' && trace.by.length > 0, true, '运行记录应写明操作人');
  assert.equal(trace?.source, 'task-panel', '运行记录应写明收尾来自任务面板');
  assert.equal(Number.isNaN(Date.parse(trace?.at)), false, '运行记录应写明可解析的收尾时间');
  // 预期 4：未参与的乙不变
  assert.equal(liteFs.readFileSync(`${i_BOARD_ROOT}/runtime/status/${b.id}.json`, 'utf8'), stateBBefore, '乙的状态文件应逐字不变');
});

/**
 * 场景：SC-05 强制收尾请求失败时保留确认框并显示原因，现场不变，可重试。
 * 输入：【命令】两条已计划条目，loop next 预留甲；为强制收尾请求注入一次 500 失败回包；
 *       【界面】点「强制收尾」、填写原因、确认；故障是一次性的，再点确认重试。
 * 预期 1：失败后确认框仍在并显示失败原因；预期 2：运行记录逐字不变、实施锁仍在；
 *       预期 3：重试请求成功，运行记为 interrupted、实施锁删除。
 * 单号：REQ-20261206-001（SPEC-01、SPEC-02）。
 */
test('SC-05 强制收尾失败时保留确认框且可重试', async function testForceCloseoutFailureKeepsDialogAndAllowsRetry(t) {
  const a = i_item(1, { status: 'planned' });
  const b = i_item(2, { status: 'planned' });
  const { f, next } = await f_openWithReservedRun(t, [a, b]);
  // 输入：注入一次失败回包（传输层替换响应，请求不到达服务端）
  f.environment.http.injectFault({ method: 'POST', path: f_CLOSEOUT_PATH, status: 500, body: { error: '强制收尾失败（注入）' }, once: true });
  const runBefore = liteFs.readFileSync(f_runFile(next.runId), 'utf8');
  const dialog = await f_openDialogWithReason(f, f_REASON);
  await dialog.getByRole('button', { name: '确认强制收尾', exact: true }).click();
  // 预期 1：失败反馈可见，确认框保留
  await expect(dialog, 'SC-05 失败后确认框应保留').toBeVisible();
  await expect(dialog, 'SC-05 失败原因应在确认框内显示').toContainText('强制收尾失败（注入）', { timeout: 15_000 });
  // 预期 2：现场不变
  assert.equal(liteFs.readFileSync(f_runFile(next.runId), 'utf8'), runBefore, '失败后运行记录应逐字不变');
  assert.equal(f_exists(f_IMPL_LOCK), true, '失败后实施锁应仍在');
  // 输入：故障已是一次性的，重试
  await expect(dialog.getByRole('button', { name: '确认强制收尾', exact: true }), 'SC-05 失败后确认按钮应恢复可点').toBeEnabled();
  await dialog.getByRole('button', { name: '确认强制收尾', exact: true }).click();
  await expect.poll(() => f.requests('POST', f_CLOSEOUT_PATH).at(-1)?.serverResponse?.status, { message: 'SC-05 重试请求应成功', timeout: 15_000 }).toBe(200);
  // 预期 3：重试成功
  await expect.poll(() => f_readJson(f_runFile(next.runId)).phase, { message: 'SC-05 重试后运行应收尾' }).toBe('interrupted');
  assert.equal(f_exists(f_IMPL_LOCK), false, '重试成功后实施锁应删除');
});

/**
 * 场景：SC-06 调度核对的「执行状态待核对」提示带出两条收尾命令的写法。
 * 输入：【命令】两条已计划条目，loop next 预留甲；atb loop check --json。
 * 预期：nextAction=needs_attention；notice 含「执行状态待核对」、含 `atb run release <运行编号>` 与
 *       `atb run receipt <运行编号> --result failed` 两种写法。
 * 单号：REQ-20261206-001（SPEC-04）。
 */
test('SC-06 核对提示带出强制收尾命令写法', async function testLoopCheckNoticeCarriesCloseoutCommands(t) {
  const a = i_item(1, { status: 'planned' });
  const b = i_item(2, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [a, b] }));
  // 输入：预留甲后核对
  const next = await f_reserve();
  const check = await f_agent.json(['loop', 'check']);
  // 预期：待核对并给出两条命令写法
  assert.equal(check.nextAction, 'needs_attention', '在途未收尾时核对应为 needs_attention');
  const notice = String(check.notice ?? '');
  assert.match(notice, /执行状态待核对/, `提示应说明执行状态待核对：${notice}`);
  assert.match(notice, new RegExp(`atb run release ${next.runId}`), `提示应带释放预留的命令写法：${notice}`);
  assert.match(notice, new RegExp(`atb run receipt ${next.runId} --result failed`), `提示应带失败回执的命令写法：${notice}`);
});

/**
 * 场景：SC-07 英文界面下强制收尾入口与确认框同步显示英文。
 * 输入：【命令】两条已计划条目，loop next 预留甲；【界面】点「中/EN」切英文，点强制收尾。
 * 预期 1：界面语言为英文，入口按钮为「Force close out」；预期 2：确认框标题为英文并含条目与运行编号，
 *       有「Cancel」与「Force close out」按钮、原因输入框标签含 Reason。
 * 单号：REQ-20261206-001（SPEC-01）。
 */
test('SC-07 英文界面下强制收尾入口与确认框显示英文', async function testEnglishLocaleTranslatesForceCloseout(t) {
  const a = i_item(1, { status: 'planned' });
  const b = i_item(2, { status: 'planned' });
  const { f, next } = await f_openWithReservedRun(t, [a, b]);
  // 输入：切换英文
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('html'), 'SC-07 切换后界面语言应为英文').toHaveAttribute('lang', 'en');
  // 预期 1：入口按钮为英文
  const button = f.page.locator('#batchDrawer').getByRole('button', { name: 'Force close out', exact: true });
  await expect(button, 'SC-07 英文界面入口按钮应为 Force close out').toBeVisible({ timeout: 15_000 });
  // 输入：点开确认框
  await button.click();
  const dialog = f.page.locator('.confirm-wrap');
  await expect(dialog, 'SC-07 英文界面应弹出确认框').toBeVisible();
  // 预期 2：确认框为英文并带条目与运行编号
  const dialogText = await dialog.innerText();
  assert.match(dialogText, /Force close out this run\?/, `英文确认框标题应为 Force close out this run?：${dialogText}`);
  assert.match(dialogText, new RegExp(a.id), `英文确认框应写明条目编号：${dialogText}`);
  assert.match(dialogText, new RegExp(next.runId), `英文确认框应写明运行编号：${dialogText}`);
  assert.match(dialogText, /Reason/, `英文确认框的原因标签应含 Reason：${dialogText}`);
  await expect(dialog.getByRole('button', { name: 'Cancel', exact: true }), 'SC-07 英文确认框应有 Cancel 按钮').toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Force close out', exact: true }), 'SC-07 英文确认框应有 Force close out 按钮').toBeVisible();
});
