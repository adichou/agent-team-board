// BUG-20261212-006 定时任务页签「进入即加载」的黑盒用例（分析阶段红灯：功能未实现）。
// 真实入口：看板页面顶栏模块页签（button.view-tab[data-view=...]）与任务模块内的模式页签
// （#runsView [data-bmode="cron"]）；时间边界经 lite-board 的 pageClock 统一入口（页面加载前
// 安装并暂停，本文件全程不推进时钟）；观察口径是 lite-server 请求账本。
// 红灯背景：REQ-20261211-009 SPEC-03 让离开需求模块后的主刷新完全停拍，而定时任务的数据只挂在
// 主刷新链上（refreshBatch 在定时任务模式下不拉取、setBatchMode 切到该页签也不拉取），进入页签
// 后任务行永远等不到。本单要求：进入页签即取一次数据；停留期间页签自己的数据按 2 秒轻量刷新
// （人工定口径 A），主刷新链保持暂停；读取失败的提示改为「重新进入页签后重试」（中英文同步）；
// 浏览快照记住「定时任务」页签。现状行为与新行为不符时断言失败。失败形态统一为断言红灯：
// 等待只取「是否等到」的布尔结果，由用例内的断言判定。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_openBoard, i_waitPollSettled } from '../../lib/lite-board.mjs';

const f_CRON_PATH = '/api/cron-tasks';
const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_TASK_NAME = '夜间全量测试';
// 停在任务模块期间必须保持暂停的主刷新链（REQ-20261211-009 SPEC-03）；修复不得靠恢复它取数
const f_MAIN_CHAIN = ['/api/board', '/api/holds', '/api/commit/item-status'];
const f_RUNS_TAB = 'button.view-tab[data-view="runs"]';
const f_REQ_TAB = 'button.view-tab[data-view="status"]';
const f_CRON_TAB = '#runsView [data-bmode="cron"]';
const f_DEVELOP_TAB = '#runsView [data-bmode="develop"]';
const f_WAIT_MS = 5_000;
// 失败提示括号内的文字（人工 q3 确认改动；英文界面同步，见 SC-09）
const f_RETRY_HINT = '重新进入页签后重试';
const f_RETRY_HINT_EN = 're-enter the tab to retry';
// 汉字（英文界面下失败提示不应残留；服务端原因用 ASCII 标记，避免把账本数据误判成残留文案）
const f_HAN = /[\u4e00-\u9fff]/;

// 种子：一条启用的定时任务（cron 取极少命中的时刻，页面与服务端时钟都不会触发到期运行）
function f_seedCronTask(fs) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1,
    tasks: [{ id: 'ct-load-1', name: f_TASK_NAME, cron: '0 3 1 1 *', enabled: true, createdAt: '2026-12-12T00:00:00.000Z', updatedAt: '2026-12-12T00:00:00.000Z', activatedAt: '2026-12-12T00:00:00.000Z', lastHandledAt: null }],
  }));
}

const f_taskRow = (f) => f.page.locator('#runsView [data-task-id]').filter({ hasText: f_TASK_NAME });
const f_errorNotice = (f) => f.page.locator('#runsView .cron-panel .notice.warn');

// 纯等待：限时等任务行可见，返回是否等到（不判定）；页面时钟暂停期间没有任何 2 秒节拍可借力，
// 等不到就说明「进入页签」这个动作本身没有触发取数。是否成立由用例内的断言判定。
function f_waitRow(f) {
  return f_taskRow(f).waitFor({ state: 'visible', timeout: f_WAIT_MS }).then(() => true, () => false);
}

// 纯操作：推进 3 个 2 秒节拍并等在途请求落定（不判定）——轻量刷新每 2 秒一拍，3 拍给在途保护
// 留余量；页面时钟暂停期间只有这里推进，节拍产生多少请求由用例内的断言判定
async function f_tickThreeTimes(f) {
  for (let round = 0; round < 3; round++) await f.page.clock.runFor(2_000);
  await i_waitPollSettled(f);
}

// 纯等待：限时等「读取失败」提示可见，返回是否等到（不判定）
function f_waitError(f) {
  return f_errorNotice(f).waitFor({ state: 'visible', timeout: f_WAIT_MS }).then(() => true, () => false);
}

/**
 * 场景：在任务模块内从别的页签切到「定时任务」，任务行立即出现，且不靠主刷新链取数。
 * 输入：【文件】一条启用的定时任务；【界面】点顶栏「任务」进入任务模块，再点「定时任务」页签；
 *       页面时钟全程暂停（推进不了 2 秒节拍）。
 * 预期：任务行可见；定时任务接口至少请求一次；主刷新链（列表 / 待人工确认 / 提交状态）计数
 *       与进入前一致。
 * 单号：BUG-20261212-006（SC-01）。
 */
test('SC-01 切到定时任务页签即加载任务行', async function testSwitchingToCronTabLoadsTasks(t) {
  // 输入：种一条定时任务，在需求模块落定（基线）
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedCronTask });
  const baseline = f_MAIN_CHAIN.map((path) => f.requests('GET', path).length);
  assert.equal(f.requests('GET', f_CRON_PATH).length, 0, '基线：停在需求模块时不应请求定时任务接口');

  // 输入：进入任务模块，切到「定时任务」页签，不推进页面时钟
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_CRON_TAB).click();
  const shown = await f_waitRow(f);

  // 预期 1：进入页签后任务行出现（不依赖 2 秒节拍）
  assert.equal(shown, true, '切到定时任务页签后任务行应立即可见（现状：页签进入不取数，主刷新又已停拍，任务行一直不出现）');

  // 预期 2：定时任务接口确实被请求过
  assert.ok(f.requests('GET', f_CRON_PATH).length >= 1, '进入页签应触发一次定时任务数据请求');

  // 预期 3：主刷新链保持暂停，计数与进入前一致
  const after = f_MAIN_CHAIN.map((path) => f.requests('GET', path).length);
  assert.deepEqual(after, baseline, `停在任务模块期间主刷新链不应恢复（基线 ${baseline} 实得 ${after}，对应 ${f_MAIN_CHAIN.join(' / ')}）`);
});

/**
 * 场景：离开任务模块再回来时，模块停在离开前的「定时任务」页签，任务行重新出现。
 * 输入：【界面】进入任务模块并切到「定时任务」→ 点顶栏「需求」离开 → 再点「任务」回来；
 *       页面时钟全程暂停。
 * 预期：回来后任务行可见；定时任务接口请求数比离开前增加（重新取一次）；主刷新链计数不变。
 * 单号：BUG-20261212-006（SC-02）。
 */
test('SC-02 离开任务模块再回来时定时任务页签重新加载', async function testReturningToRunsReloadsCronTab(t) {
  // 输入：先进入定时任务页签并等到任务行（本用例的前提由 SC-01 保证），再离开
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedCronTask });
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_CRON_TAB).click();
  assert.equal(await f_waitRow(f), true, '前提：首次进入定时任务页签后任务行应可见（见 SC-01）');
  await f.page.locator(f_REQ_TAB).click();
  const baseline = f_MAIN_CHAIN.map((path) => f.requests('GET', path).length);
  const cronBefore = f.requests('GET', f_CRON_PATH).length;

  // 输入：点「任务」回到任务模块（页签停在定时任务），不推进页面时钟
  await f.page.locator(f_RUNS_TAB).click();
  const shown = await f_waitRow(f);

  // 预期 1：回来后任务行可见
  assert.equal(shown, true, '回到任务模块（停在定时任务页签）后任务行应立即可见');
  // 预期 2：重新取了一次数据
  assert.ok(f.requests('GET', f_CRON_PATH).length > cronBefore, '回到任务模块应重新请求一次定时任务数据');
  // 预期 3：主刷新链保持暂停
  const after = f_MAIN_CHAIN.map((path) => f.requests('GET', path).length);
  assert.deepEqual(after, baseline, `回到任务模块后主刷新链不应恢复（基线 ${baseline} 实得 ${after}，对应 ${f_MAIN_CHAIN.join(' / ')}）`);
});

/**
 * 场景：进入定时任务页签时数据读取失败，页面如实提示原因；故障解除后重新进入页签能取到数据。
 * 输入：【故障】定时任务接口返回 500（响应层注入）；【界面】进入任务模块并切到「定时任务」
 *       页签；随后撤销故障，切到「AI 开发」再切回「定时任务」。
 * 预期：页签内显示「定时任务读取失败」及注入的原因，括号内提示「重新进入页签后重试」（不再写
 *       「随轮询自动重试」）；撤销故障并重新进入后任务行可见、提示消失。
 * 单号：BUG-20261212-006（SC-03）。
 */
test('SC-03 进入页签时读取失败有提示且重新进入可恢复', async function testCronTabLoadFailureThenRecover(t) {
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedCronTask });
  const f_REJECTED = '定时任务暂时不可用（注入）';
  const remove = f.environment.http.injectFault({ method: 'GET', path: f_CRON_PATH, status: 500, body: { error: f_REJECTED } });
  t.after(remove);

  // 输入：故障生效期间进入定时任务页签
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_CRON_TAB).click();
  const failed = await f_waitError(f);

  // 预期 1：读取失败时显示失败提示与原因，不一直停在「加载中」
  assert.equal(failed, true, '进入页签时读取失败应显示「定时任务读取失败」提示');
  const failedText = await f_errorNotice(f).innerText();
  assert.match(failedText, new RegExp(`定时任务读取失败.*${f_REJECTED}`), '失败提示应包含服务端给出的原因');
  assert.equal(failedText.includes(f_RETRY_HINT), true, `失败提示括号内应写「${f_RETRY_HINT}」：${failedText}`);
  assert.equal(failedText.includes('随轮询自动重试'), false, `失败提示不应再写「随轮询自动重试」：${failedText}`);

  // 输入：撤销故障，切到「AI 开发」再切回「定时任务」
  remove();
  await f.page.locator(f_DEVELOP_TAB).click();
  await f.page.locator(f_CRON_TAB).click();
  const shown = await f_waitRow(f);

  // 预期 2：故障解除后重新进入页签即可取到数据
  assert.equal(shown, true, '故障解除后重新进入定时任务页签，任务行应可见');
  assert.equal(await f_errorNotice(f).count(), 0, '取数成功后不应再显示读取失败提示');
});

/**
 * 场景：停在「定时任务」页签不动时，页签自己的数据按 2 秒节拍轻量刷新，主刷新链照旧暂停。
 * 输入：【界面】进入任务模块并切到「定时任务」页签；页面时钟暂停，随后推进 3 个 2 秒节拍。
 * 预期：3 拍内定时任务接口至少新增 2 次请求（每拍一次，在途保护跳过一拍仍满足）；主刷新链
 *       （列表 / 待人工决策 / 提交状态）计数与推进前一致。
 * 单号：BUG-20261212-006（SC-04）。
 */
test('SC-04 停留在定时任务页签时按 2 秒节拍轻量刷新', async function testStayingOnCronTabRefreshesEveryBeat(t) {
  // 输入：进入定时任务页签，等在途请求落定后取基线
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedCronTask });
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_CRON_TAB).click();
  await i_waitPollSettled(f);
  const cronBefore = f.requests('GET', f_CRON_PATH).length;
  const baseline = f_MAIN_CHAIN.map((path) => f.requests('GET', path).length);

  // 输入：不做任何操作，推进 3 个 2 秒节拍
  await f_tickThreeTimes(f);

  // 预期 1：停留期间定时任务数据按节拍自动刷新（现状：页签停留期间零请求）
  const cronAfter = f.requests('GET', f_CRON_PATH).length;
  assert.ok(cronAfter - cronBefore >= 2, `停在定时任务页签时每 2 秒应刷新一次定时任务数据（现状：停留期间零请求；推进前 ${cronBefore} 推进后 ${cronAfter}）`);

  // 预期 2：主刷新链保持暂停，计数与推进前一致
  const after = f_MAIN_CHAIN.map((path) => f.requests('GET', path).length);
  assert.deepEqual(after, baseline, `轻量刷新不得恢复主刷新链（基线 ${baseline} 实得 ${after}，对应 ${f_MAIN_CHAIN.join(' / ')}）`);
});

/**
 * 场景：停在「定时任务」页签时接口先失败后恢复，页面自己反映变化，不用重新进入页签。
 * 输入：【故障】进入页签看到任务行后，定时任务接口返回 500；推进 1 个节拍；随后撤销故障，再推进 1 个节拍；
 *       全程不切页签。
 * 预期：故障期间的下一拍后出现「定时任务读取失败」提示；撤销后的下一拍任务行重新出现、失败提示消失。
 * 单号：BUG-20261212-006（SC-05）。
 */
test('SC-05 停留期间读取失败与恢复都自动反映到页面', async function testStayingOnCronTabReflectsFailureAndRecovery(t) {
  // 输入：进入定时任务页签并等到任务行（前提由 SC-01 保证）
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedCronTask });
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_CRON_TAB).click();
  assert.equal(await f_waitRow(f), true, '前提：首次进入定时任务页签后任务行应可见（见 SC-01）');
  const f_REJECTED = '定时任务暂时不可用（注入）';
  const remove = f.environment.http.injectFault({ method: 'GET', path: f_CRON_PATH, status: 500, body: { error: f_REJECTED } });
  t.after(remove);

  // 输入：不切页签，推进 3 个节拍，等失败提示出现
  await f_tickThreeTimes(f);
  const failed = await f_waitError(f);

  // 预期 1：故障期间的刷新失败后，页面显示失败提示与原因（不一直显示旧的任务行装作正常）
  assert.equal(failed, true, '停留期间接口读取失败时页面应显示「定时任务读取失败」提示（现状：停留期间不刷新，页面没有任何变化）');
  assert.match(await f_errorNotice(f).innerText(), new RegExp(`定时任务读取失败.*${f_REJECTED}`), '停留期间的失败提示应包含服务端给出的原因');

  // 输入：撤销故障，仍不切页签，推进 3 个节拍
  remove();
  await f_tickThreeTimes(f);
  const shown = await f_waitRow(f);

  // 预期 2：故障解除后的刷新成功，任务行重新出现、失败提示消失
  assert.equal(shown, true, '故障解除后不切页签，页面应在后续节拍自动恢复任务行');
  assert.equal(await f_errorNotice(f).count(), 0, '自动恢复后不应再显示读取失败提示');
});

/**
 * 场景：浏览器刷新后回到刷新前停留的「定时任务」页签。
 * 输入：【界面】进入任务模块并切到「定时任务」页签，然后刷新页面（浏览快照恢复）。
 * 预期：刷新后仍在任务模块的「定时任务」页签（页签为选中态），任务数据随即加载、任务行可见。
 * 单号：BUG-20261212-006（SC-10）。
 */
test('SC-09 浏览器刷新后恢复到定时任务页签', async function testReloadingOnCronTabRestoresIt(t) {
  // 输入：进入任务模块并切到「定时任务」页签（切页签这一步就把浏览态写入快照），等落定后刷新页面
  const f = await i_openBoard(t, { pageClock: true, seed: f_seedCronTask });
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_CRON_TAB).click();
  await i_waitPollSettled(f);
  await f.page.reload();
  await f.page.locator('#runsView .batch-modes').waitFor({ state: 'visible', timeout: 10_000 });
  await f.page.clock.runFor(100);
  const shown = await f_waitRow(f);

  // 预期 1：刷新后定时任务页签是选中态（现状：快照不接受定时任务模式，落到默认页签）
  assert.equal(await f.page.locator(f_CRON_TAB).evaluate((el) => el.classList.contains('active')), true,
    '浏览器刷新后应恢复到「定时任务」页签（现状：浏览快照不接受定时任务模式，落到任务模块的默认页签）');
  // 预期 2：恢复后任务数据加载，任务行可见
  assert.equal(shown, true, '刷新恢复到定时任务页签后任务行应可见');
});

/**
 * 场景：英文界面下，定时任务读取失败的提示同步显示英文。
 * 输入：【故障】定时任务接口返回 500，原因用 ASCII 标记；【界面】进入「定时任务」页签后点顶栏语言按钮切到英文。
 * 预期：失败提示显示「Failed to load scheduled tasks: <原因> (re-enter the tab to retry)」，不残留汉字
 *       （原因属服务端数据，原样显示）。
 * 单号：BUG-20261212-006（SC-10）。
 */
test('SC-10 英文界面下读取失败提示同步显示英文', async function testCronLoadFailureNoticeIsEnglish(t) {
  // 输入：故障生效期间进入定时任务页签
  const f = await i_openBoard(t, { seed: f_seedCronTask });
  const f_REJECTED = 'SERVICE_UNAVAILABLE_MARKER';
  const remove = f.environment.http.injectFault({ method: 'GET', path: f_CRON_PATH, status: 500, body: { error: f_REJECTED } });
  t.after(remove);
  await f.page.locator(f_RUNS_TAB).click();
  await f.page.locator(f_CRON_TAB).click();
  assert.equal(await f_waitError(f), true, '前提：读取失败时应显示失败提示（见 SC-03）');

  // 输入：点顶栏语言按钮切英文，等页签文字变成英文、两帧渲染落定
  await f.page.locator('#btnLang').click();
  await f.page.locator('#runsView [data-bmode="cron"]', { hasText: 'Scheduled tests' }).waitFor({ state: 'visible', timeout: f_WAIT_MS });
  const englishShown = await f_errorNotice(f).filter({ hasText: f_RETRY_HINT_EN }).waitFor({ state: 'visible', timeout: f_WAIT_MS }).then(() => true, () => false);
  await f.page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));

  // 预期 1：失败提示的英文与中文同步：含原因与「re-enter the tab to retry」
  const noticeText = await f_errorNotice(f).innerText();
  assert.equal(englishShown, true, `英文界面下失败提示应显示英文重试提示「${f_RETRY_HINT_EN}」：${noticeText}`);
  assert.equal(noticeText.includes(`Failed to load scheduled tasks: ${f_REJECTED}`), true, `英文界面下失败提示应为「Failed to load scheduled tasks: <原因>」：${noticeText}`);
  // 预期 2：提示条不残留汉字（原因用 ASCII 标记，残留的只可能是未翻译的界面文案）
  assert.equal(f_HAN.test(noticeText), false, `英文界面下失败提示不应残留汉字：${noticeText}`);
});
