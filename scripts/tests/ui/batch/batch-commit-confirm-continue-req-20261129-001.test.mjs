// REQ-20261129-001：AI 开发收尾时「待人工确认提交」只暂停该条目的收口，批量开发继续派发后续条目
//（黑盒）。断言口径：调度员与用户可见的业务事实——batch check 的 nextAction/notice、batch next 的
// 领取结果、确认账本状态、AI 开发面板横幅文字。
// 驱动边界：真实 atb CLI（batch check/next，经 bin 声明入口）；人工确认经任务页「确认并继续」按钮
//（真实页面点击，命中生产接口）。世界为 lite 内存卷：收尾挂起账本复用 tasks 模块 confirm-data
// 的真实落账形态（i_seedDevelopConfirm），批次账本经 i_seedBatch 落盘。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_PROJECT_ROOT, i_BOARD_ROOT, i_openDevelop, i_seedBatch, i_boardData, i_item, i_BATCH_ID, i_RUN_ID } from '../../lib/batch-util.mjs';
import { i_CONFIRM_ID, i_confirmRecord } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'confirm-continue-dev';
const f_DIRTY = ['?? .gitignore', '?? package.json', '?? src/feature.js'];

// 私有：读批次账本（独立观测，不经业务返回值）；缺省读种子批次。
function f_readBatch(f, batchId = i_BATCH_ID) {
  return JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/batches/${batchId}/batch.json`));
}

// 私有：项目实施锁是否存在（独立观测）。
function f_implLockExists(f) {
  return liteFs.existsSync(`${i_BOARD_ROOT}/runtime/.locks/impl.lock`);
}

// 私有：在工作区里写一个文件（按需建父目录）。
function f_writeInWorktree(worktreePath, rel, text) {
  liteFs.mkdirSync(path.dirname(path.join(worktreePath, rel)), { recursive: true });
  liteFs.writeFileSync(path.join(worktreePath, rel), text);
}

/**
 * 场景：A 收尾时提交不完整、等待人工确认提交；B 是另一条已计划需求。核对放行、B 照常被领走，
 * A 继续等待确认；人确认并继续后 A 的确认闭环。
 * 输入：【文件】一条待确认提交的 A、一条已计划的 B、运行中批次（未暂停）；【Agent】batch check、
 * batch next；【界面】点「确认并继续」。
 * 预期：check 为 continue 且提示不含「队列挂起」；next 领到 B；A 的确认记录仍 waiting；人确认后
 * 记录 resolved。
 * 单号：REQ-20261129-001（SPEC-D1、SPEC-D3，SC-D01；当前实现整队暂停属预期红灯）。
 */
test('SC-D01 待确认提交不阻塞后续派发', async function testCommitConfirmDoesNotBlockQueue(t) {
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
    i_seedBatch(fs, { pauseRequested: false });
  }, gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] }));
  assert.equal(i_confirmRecord(f).state, 'waiting', '基线：A 应处于待人工确认提交');
  const held = f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`);
  await expect(held, "待确认提交卡片可见：held").toBeVisible();

  // 预期 1：核对放行，提示里不再说整个队列挂起
  const check = await f_agent.json(['batch', 'check', '--batch', i_BATCH_ID]);
  assert.equal(check.nextAction, 'continue', '有待确认提交但仍有可派发条目时核对应放行');
  assert.doesNotMatch(check.notice || '', /队列挂起|已暂停/, '核对提示不应再把整个队列描述为挂起或暂停');

  // 预期 2：B 照常被领走
  const assigned = await f_agent.json(['batch', 'next', '--batch', i_BATCH_ID, '--by', 'dev-worker']);
  assert.equal(assigned.itemId, 'REQ-20261001-001', 'A 等待确认提交期间应能领取 B');

  // 预期 3：A 仍在等待确认，未被领走或闭环
  assert.equal(i_confirmRecord(f).state, 'waiting', '领取 B 不得闭环 A 的确认记录');
  const statusA = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${i_CONFIRM_ID}.json`));
  assert.equal(statusA.status, 'in-progress', 'A 应保持实施中，等待收口确认');

  // 输入：人确认并继续
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000, message: '人确认后确认记录应闭环' }).toBe('resolved');
});

/**
 * 场景：A 等待确认提交；旧策略文件曾登记 B 依赖 A。依赖设置已下线（REQ-20261124-004），
 * 存量依赖记录不再生效——B 照常可被领取，A 的确认记录仍 waiting。
 * 输入：【文件】同 SC-D01，另留有旧策略文件登记 B 依赖 A；【Agent】batch next、claim。
 * 预期：next 领到 B（退出码 0，领取的正是 B）；输出不含「依赖受阻」；worker 认领后 B 进入
 * 实施中并有认领人；A 的确认记录仍 waiting。
 * 单号：REQ-20261129-001（SC-D02 原口径「依赖条目继续等待」随 REQ-20261124-004 SPEC-04-1 改写；
 * 领取=预留、认领是独立的 claim 步骤，与 SC-D04 的真实 worker 流程一致）。
 */
test('SC-D02 存量依赖记录不再阻止领取后续条目', async function testDependentItemKeepsWaiting(t) {
  // 输入：待确认提交的 A、已计划的 B、旧策略文件登记 B 依赖 A、运行中批次
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/policies.json`, JSON.stringify({ items: { 'REQ-20261001-001': { dependsOn: [i_CONFIRM_ID] } } }));
    i_seedBatch(fs, { pauseRequested: false });
  }, gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] }));
  assert.equal(i_confirmRecord(f).state, 'waiting', '基线：A 应处于待人工确认提交');

  // 预期 1：B 照常被领走（被预留的正是登记过存量依赖的 B，输出不含依赖受阻）
  const next = await f_agent.run(['batch', 'next', '--batch', i_BATCH_ID, '--by', 'dep-worker']);
  assert.equal(next.code, 0, `存量依赖记录不应再阻止领取 B，实际输出：${next.err || next.out}`);
  assert.match(next.out, /已预留 REQ-20261001-001/, '被领取的应是登记过存量依赖的 B，不得被跳过');
  assert.doesNotMatch(`${next.out}\n${next.err}`, /依赖受阻/, '领取输出不应再提依赖受阻');

  // 预期 2：worker 认领后 B 进入实施中并有认领人（预留与认领是两步，同 SC-D04 的真实流程）
  await f_agent.call(['claim', 'REQ-20261001-001', '--by', 'dep-worker']);
  const statusB = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/REQ-20261001-001.json`));
  assert.equal(statusB.status, 'in-progress', 'B 应已被认领进入实施');
  assert.equal(statusB.owner, 'dep-worker', 'B 的认领人应为本次领取的 worker');

  // 预期 3：A 仍在等待确认提交
  assert.equal(i_confirmRecord(f).state, 'waiting', 'A 仍在等待确认提交');
});

/**
 * 场景：AI 开发面板如实显示「N 项待确认提交、后续继续」，不再显示「队列已暂停」。
 * 输入：【文件】一条待确认提交的 A、一条已计划的 B、运行中批次（未暂停）；【界面】打开 AI 开发面板。
 * 预期：面板横幅含「1 项待确认提交」且不含「已暂停」；挂起卡片仍可见。
 * 单号：REQ-20261129-001（SPEC-D3，SC-D03；当前实现显示「已暂停 · 阻塞于」属预期红灯）。
 */
test('SC-D03 开发面板显示待确认提交数量而非队列暂停', async function testDevelopPanelShowsPendingCommitCount(t) {
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
    i_seedBatch(fs, { pauseRequested: false });
  }, gitChanges: ['?? .gitignore', '?? package.json', '?? src/feature.js'] }));
  const held = f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`);
  await expect(held, "待确认提交卡片可见：held").toBeVisible();

  // 预期：横幅说明单条待确认、后续继续
  const banner = f.page.locator('#batchDrawer .confirm-queue-banner');
  await expect(banner, "队列横幅可见：banner").toBeVisible();
  const text = await banner.innerText();
  assert.doesNotMatch(text, /已暂停/, '有待确认提交但未人工暂停时，面板不应显示队列已暂停');
  assert.match(text, /1 项待确认提交，后续条目继续派发/, '面板应显示待确认提交数量并说明后续继续');
});

/**
 * 场景：A 等待确认提交期间，另一条已计划需求 B 按批量流程照常领取并认领；A 自己不能被再次认领。
 * 输入：【文件】待确认提交的 A、已计划的 B、运行中批次（未暂停）；【Agent】batch next 领 B、claim B；另一会话 claim A。
 * 预期：B 认领成功进入实施中；认领 A 被拒且原因指向它自己的确认记录；A 的确认记录仍 waiting。
 * 单号：REQ-20261129-001（SPEC-D1「项目实施锁不再挡住后续领取」，SC-D04；开发阶段新增）。
 */
test('SC-D04 待确认提交期间可认领其他条目，本条目不能再次认领', async function testOtherItemClaimableDuringCommitConfirm(t) {
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
    i_seedBatch(fs, { pauseRequested: false });
  }, gitChanges: f_DIRTY }));
  assert.equal(i_confirmRecord(f).state, 'waiting', '基线：A 应处于待人工确认提交');

  // 输入：另一条已计划需求 B 按批量流程领取并认领
  const assigned = await f_agent.json(['batch', 'next', '--batch', i_BATCH_ID, '--by', f_OWNER]);
  assert.equal(assigned.itemId, 'REQ-20261001-001', '基线：应领到 B');
  await f_agent.call(['claim', 'REQ-20261001-001', '--by', f_OWNER]);

  // 预期 1：B 进入实施中
  const statusB = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/REQ-20261001-001.json`));
  assert.equal(statusB.status, 'in-progress', 'A 等待确认提交期间 B 应能认领');
  assert.equal(statusB.owner, f_OWNER, 'B 应由领取它的会话认领');

  // 输入：另一会话尝试再次认领 A
  const again = await f_agent.run(['claim', i_CONFIRM_ID, '--by', 'another-worker']);
  assert.notEqual(again.code, 0, '待确认提交的条目不应被再次认领');
  assert.match(again.err, /待人工确认提交/, '拒绝原因应指向本条目自己的确认记录');

  // 预期 2：两次认领都不得闭环 A 的确认记录
  assert.equal(i_confirmRecord(f).state, 'waiting', '认领其他条目不得闭环 A 的确认记录');
});

/**
 * 场景：走真实收尾路径——甲批量上报后合回失败，收尾提交不完整进入「待人工确认提交」；批次不暂停、
 * 项目实施锁释放，核对放行，下一条乙可领取。
 * 输入：【文件】两条已计划需求；【命令】批量创建、领取甲、认领、工作区写实现、上报；回执前把看板目录切到别的
 * 分支再交回执；再 batch check、batch next。
 * 预期：回执带 suspended；批次 pauseRequested=false、status=running；实施锁不存在；check 为 continue；next 领到乙。
 * 单号：REQ-20261129-001（SPEC-D1，SC-D05；开发阶段新增）。
 */
test('SC-D05 收尾提交不完整挂起后批次不暂停且可领取下一条', async function testRealSuspendKeepsQueueDispatchable(t) {
  const a = i_item(1, { status: 'planned' });
  const b = i_item(2, { status: 'planned' });
  const f = await i_openDevelop(t, i_boardData({ items: [a, b] }));
  // 输入：甲走批量流程——领取、认领、工作区写实现、上报
  await f_agent.call(['batch', 'create']);
  const nextA = await f_agent.json(['batch', 'next', '--by', f_OWNER]);
  assert.equal(nextA.itemId, a.id, '批量领取应先领到甲');
  assert.equal(typeof nextA.worktree?.path, 'string', '批量领取应带工作区路径');
  await f_agent.call(['claim', a.id, '--by', f_OWNER]);
  f_writeInWorktree(nextA.worktree.path, 'src/fix.js', 'export const fix = 1;\n');
  await f_agent.call(['report', a.id, '--summary', '完成', '--by', f_OWNER, '--run', nextA.runId]);
  // 输入：回执前把看板目录切到别的分支——合回失败，收尾提交不完整
  f.environment.git.i_run(['switch', '-c', 'feature-x']);
  const receipt = await f_agent.json(['run', 'receipt', nextA.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.ok(receipt.suspended, `合回失败应挂起甲的收口：${JSON.stringify(receipt)}`);

  // 预期 1：批次不打暂停标志，项目实施锁已释放
  const ledger = f_readBatch(f, nextA.batchId);
  assert.equal(ledger.pauseRequested, false, '待确认提交只挂起甲的收口，不应给批次打暂停标志');
  assert.equal(ledger.status, 'running', '批次应保持运行中');
  assert.equal(f_implLockExists(f), false, '挂起后不应占着项目实施锁挡住后续领取');

  // 预期 2：核对放行、提示不说整队挂起；下一条乙可领取；甲的确认记录仍 waiting
  const check = await f_agent.json(['batch', 'check', '--batch', nextA.batchId]);
  assert.equal(check.nextAction, 'continue', '还有可派发条目时核对应放行');
  assert.doesNotMatch(check.notice || '', /队列挂起|已暂停/, '核对提示不应把整个队列描述为挂起或暂停');
  const nextB = await f_agent.json(['batch', 'next', '--batch', nextA.batchId, '--by', `${f_OWNER}-b`]);
  assert.equal(nextB.itemId, b.id, '甲等待确认提交期间应能领取乙');
  const confirmA = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`)).items[a.id];
  assert.equal(confirmA?.state, 'waiting', '领取乙不得闭环甲的确认记录');
});

/**
 * 场景：只剩待确认提交、没有可派发条目——核对与领取同报「待人工确认提交：共 N 项（…）」，批次不就地结束。
 * 输入：【文件】待确认提交的 A、运行中批次（未暂停）、没有已计划需求；【Agent】batch check、batch next。
 * 预期：check 为 stop，notice 逐字为「待人工确认提交：共 1 项（A）；<原因>；请到 Status Board 任务页「待人工确认」核对差异并确认后继续」；
 * next 退出码非 0 且含同一句；批次 status=running、pauseRequested=false。
 * 单号：REQ-20261129-001（SPEC-D1、SPEC-05 同口径，SC-D06；开发阶段新增）。
 */
test('SC-D06 只剩待确认提交时核对与领取同报待确认', async function testOnlyCommitConfirmRemains(t) {
  const f = await i_openDevelop(t, i_boardData({ seed(fs) {
    i_seedDevelopConfirm(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
    i_seedBatch(fs, { pauseRequested: false });
  }, gitChanges: f_DIRTY }));
  const reason = i_confirmRecord(f).reason;

  // 预期 1：核对停止并如实说明还剩几项待确认
  const check = await f_agent.json(['batch', 'check', '--batch', i_BATCH_ID]);
  const expected = `待人工确认提交：共 1 项（${i_CONFIRM_ID}）；${reason}；请到 Status Board 任务页「待人工确认」核对差异并确认后继续`;
  assert.equal(check.nextAction, 'stop', '没有可派发条目时核对应停止派发');
  assert.equal(check.notice, expected, '核对提示应指名待确认数量、条目、原因与确认入口');

  // 预期 2：领取与核对同报，批次不就地结束、不打暂停标志
  const next = await f_agent.run(['batch', 'next', '--batch', i_BATCH_ID, '--by', f_OWNER]);
  assert.notEqual(next.code, 0, '没有可派发条目时领取应停止');
  assert.ok(next.err.includes(check.notice), '领取提示应与核对 notice 逐字一致');
  assert.doesNotMatch(next.err, /队列挂起|处理完毕/, '停止提示不应说整队挂起或处理完毕');
  const ledger = f_readBatch(f);
  assert.equal(ledger.status, 'running', '仍有待确认提交时批次不应被就地结束');
  assert.equal(ledger.pauseRequested, false, '批次不应被打暂停标志');
});

/**
 * 场景：升级前旧版挂起留下的现场——批次带暂停标志、项目实施锁标着待核对（attentionKind=confirm）。人工
 * 确认并继续后，旧版暂停标志与占用一起解除，队列恢复可派发。
 * 输入：【文件】待确认提交的 A（确认记录归属本批）、批次 paused + pauseRequested=true、实施锁 attentionKind=confirm；
 * 另一条已计划需求 B；【界面】点「查看并确认」→「确认并继续」；【Agent】batch check。
 * 预期：确认记录 resolved；批次 pauseRequested=false、status=running；实施锁不存在；check 为 continue。
 * 单号：REQ-20261129-001（SPEC-D1 存量兼容，SC-D07；开发阶段新增）。
 */
test('SC-D07 旧版挂起的暂停标志与占用随确认解除', async function testLegacyConfirmHoldResumesAfterConfirm(t) {
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    // 确认记录归属本批：确认闭环后服务端才会对这一个批次做恢复
    const file = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
    const confirms = JSON.parse(fs.readTextFile(file));
    confirms.items[i_CONFIRM_ID].batchId = i_BATCH_ID;
    fs.writeFileSync(file, JSON.stringify(confirms));
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
    i_seedBatch(fs, { pauseRequested: true, status: 'paused' });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/.locks/impl.lock`, JSON.stringify({
      kind: 'batch', batchId: i_BATCH_ID, owner: 'codex', runId: i_RUN_ID, itemId: i_CONFIRM_ID,
      attention: true, attentionKind: 'confirm', attentionReason: '自动提交不完整', at: '2026-11-01T04:00:00Z',
    }));
  }, gitChanges: f_DIRTY }));
  assert.equal(i_confirmRecord(f).state, 'waiting', '基线：A 应处于待人工确认提交');
  await expect(f.page.locator(`[data-confirm-card="${i_CONFIRM_ID}"]`), '待确认提交卡片可见').toBeVisible();

  // 输入：人工确认并继续
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000, message: '人确认后确认记录应闭环' }).toBe('resolved');

  // 预期：旧版暂停标志与待核对占用随确认解除，队列恢复可派发
  const ledger = f_readBatch(f);
  assert.equal(ledger.pauseRequested, false, '旧版挂起写入的暂停标志应随确认解除');
  assert.equal(ledger.status, 'running', '确认后批次应恢复运行');
  assert.equal(f_implLockExists(f), false, '旧版的待核对占用应随确认释放');
  const check = await f_agent.json(['batch', 'check', '--batch', i_BATCH_ID]);
  assert.equal(check.nextAction, 'continue', '确认后还有可派发条目时核对应放行');
});

/**
 * 场景：AI 开发面板的待确认提交横幅中英文同步。
 * 输入：【文件】待确认提交的 A、已计划的 B、运行中批次；【界面】打开 AI 开发面板、切换语言。
 * 预期：中文横幅「开发队列：1 项待确认提交，后续条目继续派发」；英文界面显示英文且不残留中文；切回中文还原。
 * 单号：REQ-20261129-001（界面设计 AI 开发面板，SC-D08；开发阶段新增，文案在 scripts/web/i18n.js 同步）。
 */
test('SC-D08 开发面板待确认提交横幅中英文同步', async function testDevelopPanelBannerEnglish(t) {
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
    i_seedBatch(fs, { pauseRequested: false });
  }, gitChanges: f_DIRTY }));
  const banner = f.page.locator('#batchDrawer .confirm-queue-banner');
  const zhHead = '开发队列：1 项待确认提交，后续条目继续派发';
  const enHead = 'Dev queue: 1 item(s) pending commit confirmation — later items keep dispatching';

  // 预期 1：中文横幅
  await expect(banner, '中文横幅应显示待确认提交数量并说明后续继续派发').toContainText(zhHead);

  // 输入：切换英文
  await f.page.locator('#btnLang').click();
  // 预期 2：英文横幅，不残留中文
  await expect(banner, '英文界面应显示英文横幅').toContainText(enHead);
  await expect(banner, '英文横幅不应残留中文').not.toContainText('待确认提交');

  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 3：中文逐字还原，编号可点击跳转
  await expect(banner, '切回中文后横幅应逐字还原').toContainText(zhHead);
  await expect(banner.locator(`[data-goto-item="${i_CONFIRM_ID}"]`), '横幅里的条目编号应可点击跳转').toBeVisible();
});

/**
 * 场景：A 等待确认提交；旧策略文件曾登记 B 依赖 A，C 独立。依赖设置已下线（REQ-20261124-004），
 * 领取不再跳过 B——按创建时间顺序先领到 B，独立的 C 留在队列；A 的确认记录仍 waiting。
 * 输入：【文件】待确认提交的 A、已计划的 B（旧策略登记依赖 A）和 C（独立）、运行中批次；【Agent】batch next。
 * 预期：领取拿到 B；C 保持已计划且无认领人；A 的确认记录仍 waiting；批次继续运行。
 * 单号：REQ-20261129-001（SC-D09 原口径「独立条目可领而依赖条目继续等待」随 REQ-20261124-004 SPEC-04-1 改写）。
 */
test('SC-D09 存量依赖条目按队列顺序照常可领', async function testIndependentItemDispatchedWhileDependentWaits(t) {
  // 输入：待确认提交的 A、已计划的 B（旧策略登记依赖 A）和 C、运行中批次
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' }), i_item(2, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/policies.json`, JSON.stringify({ items: { 'REQ-20261001-001': { dependsOn: [i_CONFIRM_ID] } } }));
    i_seedBatch(fs, { pauseRequested: false });
  }, gitChanges: f_DIRTY }));
  assert.equal(i_confirmRecord(f).state, 'waiting', '基线：A 应处于待人工确认提交');

  // 预期 1：按队列顺序领到排在前的 B，旧依赖登记不再让它被跳过
  const assigned = await f_agent.json(['batch', 'next', '--batch', i_BATCH_ID, '--by', f_OWNER]);
  assert.equal(assigned.itemId, 'REQ-20261001-001', '队列顺序里排在前的 B 应照常被领走');

  // 预期 2：C 保持已计划未被认领；A 仍在等待确认提交；批次继续运行
  const statusC = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/REQ-20261001-002.json`));
  assert.equal(statusC.status, 'planned', 'C 应保持已计划，未被本次领取带走');
  assert.equal(statusC.owner, null, 'C 的认领人应保持为空');
  assert.equal(i_confirmRecord(f).state, 'waiting', 'A 仍在等待确认提交');
  const ledger = f_readBatch(f);
  assert.equal(ledger.status, 'running', '批次不应被就地结束');
  assert.equal(ledger.pauseRequested, false, '批次不应被打暂停标志');
});

/**
 * 场景：同一批次里 A、B 两条都等待确认提交，另有独立的 C。确认区如实显示两项；逐项确认后 C 才可领取。
 * 输入：【文件】两条待确认提交的 A、B，已计划的 C，运行中批次；【界面】两次「查看并确认」→「确认并继续」；
 * 【Agent】batch check、batch next。
 * 预期：横幅显示「2 项待确认提交」，批次 running 且无暂停标志；确认 A 后横幅显示「1 项待确认提交」；
 * 确认 B 后没有等待中的确认记录，check 为 continue，next 领到 C。
 * 单号：REQ-20261129-001（SPEC-03 多条挂起；开发阶段新增）。
 */
test('SC-D10 两条待确认提交并存时逐项确认后队列可派发', async function testTwoCommitConfirmsResolvedOneByOne(t) {
  const secondId = 'REQ-20261008-002';
  const f = await i_openDevelop(t, i_boardData({ items: [i_item(1, { status: 'planned' })], seed(fs) {
    i_seedDevelopConfirm(fs);
    // 第二条待确认提交：沿用同一种真实落账形态，只换条目编号与标题
    const confirmsFile = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;
    const confirms = JSON.parse(fs.readTextFile(confirmsFile));
    const second = structuredClone(confirms.items[i_CONFIRM_ID]);
    second.itemId = secondId;
    second.title = '第二条待确认补交需求';
    confirms.items[secondId] = second;
    fs.writeFileSync(confirmsFile, JSON.stringify(confirms));
    const statusFile = `${i_BOARD_ROOT}/runtime/status/${i_CONFIRM_ID}.json`;
    const status = JSON.parse(fs.readTextFile(statusFile));
    status.id = secondId;
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/status/${secondId}.json`, JSON.stringify(status));
    const itemDir = `${i_BOARD_ROOT}/data/requirements/${secondId}`;
    fs.mkdirSync(itemDir, { recursive: true });
    fs.writeFileSync(`${itemDir}/README.md`, `# ${secondId} 第二条待确认补交需求\n`);
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mock-project', version: '0.0.0' }));
    i_seedBatch(fs, { pauseRequested: false });
  }, gitChanges: f_DIRTY }));
  const f_stateOf = (itemId) => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`)).items[itemId].state;
  assert.equal(f_stateOf(i_CONFIRM_ID), 'waiting', '基线：A 应处于待人工确认提交');
  assert.equal(f_stateOf(secondId), 'waiting', '基线：B 应处于待人工确认提交');
  const banner = f.page.locator('#batchDrawer .confirm-queue-banner');

  // 预期 1：确认区如实显示两项待确认，批次保持可恢复
  await expect(banner, '两条待确认提交的横幅可见').toBeVisible();
  await expect(banner, '横幅应显示两项待确认提交').toContainText('2 项待确认提交，后续条目继续派发');
  // BUG-20261129-007：基线——横幅此时列出 A、B 两个可点击编号
  await expect(banner.locator('[data-goto-item]'), '基线：横幅应列出 A、B 两个编号').toHaveCount(2);
  assert.equal(f_readBatch(f).status, 'running', '还有待确认提交时批次不应被就地结束');
  assert.equal(f_readBatch(f).pauseRequested, false, '批次不应被打暂停标志');

  // 输入：先确认 A
  await f.page.locator(`[data-confirm-panel="${i_CONFIRM_ID}"]`).click();
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => f_stateOf(i_CONFIRM_ID), { timeout: 20_000, message: '人确认后 A 的确认记录应闭环' }).toBe('resolved');

  // 预期 2：还剩一项待确认，数量随之更新
  await expect(banner, '确认 A 后横幅应显示还剩一项待确认提交').toContainText('1 项待确认提交，后续条目继续派发', { timeout: 30_000 });
  // BUG-20261129-007：数量文字变了还不够，编号列表也要只剩 B（A 已确认，不得继续挂在横幅上）
  await expect(banner.locator(`[data-goto-item="${i_CONFIRM_ID}"]`), '确认 A 后横幅不应再列出 A 的编号').toHaveCount(0);
  await expect(banner.locator(`[data-goto-item="${secondId}"]`), '确认 A 后横幅应只列出仍待确认的 B，且编号可点击跳转').toHaveCount(1);
  await expect(banner.locator('[data-goto-item]'), '确认 A 后横幅列出的编号总数应为 1').toHaveCount(1);
  assert.equal(f_stateOf(secondId), 'waiting', '确认 A 不得闭环 B 的确认记录');
  assert.equal(f_readBatch(f).status, 'running', '仍有待确认提交时批次不应被就地结束');

  // 输入：再确认 B
  await f.page.locator(`[data-confirm-panel="${secondId}"]`).click();
  await f.page.locator('#confirmContinueBtn').click();
  await expect.poll(() => f_stateOf(secondId), { timeout: 20_000, message: '人确认后 B 的确认记录应闭环' }).toBe('resolved');

  // 预期 3：两项都处理完，独立的 C 可领取
  const check = await f_agent.json(['batch', 'check', '--batch', i_BATCH_ID]);
  assert.equal(check.nextAction, 'continue', '待确认提交都处理完后核对应放行');
  const assigned = await f_agent.json(['batch', 'next', '--batch', i_BATCH_ID, '--by', f_OWNER]);
  assert.equal(assigned.itemId, 'REQ-20261001-001', '待确认提交都处理完后应能领取 C');
});
