// BUG-20261206-002 回归：AI 开发 / AI 测试的同一轮还没结束时再次启动，被拒绝的提示出现后，
// 直接把本轮调度提示词拷贝到剪贴板（原先只提示、不拷贝，要再点一次「复制调度提示词」）。
// 真实页面黑盒：生产前后端经 lite 链运行；只在浏览器剪贴板与 HTTP 两个环境边界做控制和观测，
// 不读产品源码、不替换业务函数。被拒绝的启动请求真实走到服务端并返回 400。
// 断言约定：本单新行为的判定用 node:assert（红灯必须是断言失败），就绪等待用 expect。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { i_BOARD_ROOT, i_boardData, i_clipboard, i_item, i_openBoard } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

const f_DEV_DIR = `${i_BOARD_ROOT}/runtime/dispatch`;
const f_DEV_LOOP_FILE = `${f_DEV_DIR}/loop.json`;
const f_TEST_DIR = `${i_BOARD_ROOT}/runtime/test`;
const f_TEST_LOOP_FILE = `${f_TEST_DIR}/loop.json`;
const f_DEV_CREATE = '/api/batch/create';
const f_DEV_PROMPT = '/api/batch/prompt';
const f_TEST_CREATE = '/api/test/create';
const f_TEST_PROMPT = '/api/test/prompt';
const f_OLD_CLIPBOARD = '点开始之前剪贴板里的原内容';
const f_BUSY = '已有进行中的任务：同一时间只有一轮执行';
const f_COPIED = '已复制本轮提示词';

// 私有：一条「待测试」条目（开发已上报：in-progress 且有上报时间）。number 越小上报越早。
function f_reported(number) {
  const reportedAt = `2026-12-06T01:0${number}:00.000Z`;
  return i_item(number, {
    id: `REQ-20261206-${String(880 + number).padStart(3, '0')}`, title: `待测试条目 ${number}`, status: 'in-progress',
    agentCompletedAt: reportedAt,
    lastReport: { at: reportedAt, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null },
  });
}

// 私有：某类任务的运行记录文件清单（记录目录尚不存在时为空数组），用于「不产生新运行记录」的独立观测。
function f_runFiles(fs, dir) {
  const runs = `${dir}/runs`;
  if (!fs.exists(runs)) return [];
  return fs.listDir(runs).sort();
}

// 私有：让页面剪贴板写入失败（REQ-20261208-005：页面生产代码经剪贴板门面写，门面 writeError
// 注入即失败）。重复 t_mock 是全新内存剪贴板（litenvi 契约：不继承上一轮的预置内容、账本与
// 注入），先把当前内存内容带进失败世界——保持「预置内容仍在、写入失败」的用例语义；尚未
// 装配内存剪贴板（t_calls 报错）时直接裸注入。卸载随例登记（t_unmock 清账本与内存内容），
// 无需页面侧恢复句柄。
async function f_breakClipboard(t) {
  let current;
  try {
    await liteBrowser.t_clipboard.t_calls(); // 仅内存世界有账本可读：未装配时由此走裸注入分支
    current = await liteBrowser.t_clipboard.t_readText();
  } catch { current = undefined; }
  await liteBrowser.t_clipboard.t_mock({ ...(current === undefined ? {} : { text: current }), writeError: new Error('剪贴板权限被拒绝') });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); });
}

// 私有：打开任务页签的指定分区（develop / test）并等面板就绪，返回页面夹具。
async function f_openPanel(t, provided, mode, readySelector) {
  const f = await i_openBoard(t, provided);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator(`#batchDrawer [data-bmode="${mode}"]`).click();
  await expect(f.page.locator('#batchDrawer'), '任务页签的面板应可见').toBeVisible();
  await f.page.waitForSelector(readySelector, { timeout: 10_000 });
  return f;
}

// 私有：预置剪贴板原内容并确认基线成立（之后用它区分「拷贝了」和「没动」）。
// REQ-20261208-005：预置经剪贴板门面 t_mock 内存实现，并登记随例卸载（共享页不残留）。
async function f_seedClipboard(t, f) {
  await liteBrowser.t_clipboard.t_mock({ text: f_OLD_CLIPBOARD });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); });
  assert.equal(await i_clipboard(f), f_OLD_CLIPBOARD, '操作前剪贴板应是预置的原内容');
}

// 私有：点一个按钮，等启动请求返回 400，返回响应体（被拒绝的原始原因取自服务端）。
async function f_clickAndRejected(f, button, createPath) {
  const before = f.requests('POST', createPath).length;
  await button.click();
  await expect.poll(() => f.requests('POST', createPath).length, { message: '点击后应发出一次启动请求' }).toBe(before + 1);
  const response = f.requests('POST', createPath).at(-1).serverResponse;
  assert.equal(response.status, 400, `本轮未结束时启动应被拒绝：${response.status} ${JSON.stringify(response.json)}`);
  return response.json;
}

// 私有：等读取函数返回真值；等到时返回 true，到时仍未出现返回 false。读取出错或一直未出现都按「还没发生」
// 继续等到时限。这里只负责等，真正的判定交给调用方的 node:assert，保证红灯来自断言失败。
async function f_waitFor(read, timeout = 3000) {
  try {
    await expect.poll(async () => Boolean(await read()), { timeout, message: '等待的后续动作到时仍未出现' }).toBe(true);
    return true;
  } catch {
    return false; // 到时仍未出现：由调用方的断言给出结论和诊断
  }
}

// 私有：读提示条当前文字；提示条隐藏或尚未出现时为空串（不抛错，供等待函数反复读取）。
async function f_toastText(f) {
  const toast = f.page.locator(i_SEL.toast);
  if (!(await toast.isVisible())) return '';
  return (await toast.textContent()) ?? '';
}

// 私有：被拒绝后的成功路径——等页面取回一次本轮提示词并写进剪贴板，再用断言核对两处逐字相同。
async function f_copiedRoundPrompt(f, promptPath, promptBefore) {
  assert.ok(
    await f_waitFor(() => f.requests('GET', promptPath).length === promptBefore + 1),
    `提示后应取回一次本轮调度提示词（当前 ${f.requests('GET', promptPath).length - promptBefore} 次）`,
  );
  const response = f.requests('GET', promptPath).at(-1).serverResponse;
  assert.equal(response.status, 200, `取回本轮提示词应成功：${JSON.stringify(response.json)}`);
  const expected = response.json?.prompt ?? '';
  assert.ok(expected.length > 0, '本轮调度提示词不应为空');
  assert.ok(
    await f_waitFor(async () => (await i_clipboard(f)) !== f_OLD_CLIPBOARD),
    '提示后剪贴板应被改写为本轮调度提示词（仍是预置的原内容）',
  );
  assert.equal(await i_clipboard(f), expected, '剪贴板内容应与接口返回的本轮提示词逐字相同');
  assert.equal(f.requests('GET', promptPath).length, promptBefore + 1, '只取回一次本轮提示词');
}

// 私有：等提示条出现同时含「被拒绝原因」与「拷贝结果说明」的最终反馈，再断言两段都在。
async function f_busyToast(f, resultPattern, what) {
  const pattern = new RegExp(`${f_BUSY}[\\s\\S]*(?:${resultPattern})`);
  let last = ''; // 提示条会自动隐藏：记下最后一次读到的非空文字，供断言诊断
  const settled = await f_waitFor(async () => { last = (await f_toastText(f)) || last; return pattern.test(last); });
  assert.ok(settled, `提示条应保留被拒绝原因，并说明${what}：${last}`);
  const toast = last;
  assert.ok(toast.includes(f_BUSY), `提示条应保留被拒绝原因：${toast}`);
  assert.match(toast, new RegExp(resultPattern), `提示条应说明${what}：${toast}`);
  return toast;
}

// 私有：读一条条目的状态文件（独立于页面的持久化观测）。
function f_statusOf(fs, id) {
  return JSON.parse(fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${id}.json`));
}

// ---------- AI 开发 ----------

/**
 * 场景：SC-01 AI 开发一轮还没结束（本轮已开始、队列里还有待领条目），在任务页「AI 开发」分区再点「开始」。
 * 输入：【页面】一条已计划条目、本轮起点标记已落盘；预置剪贴板原内容后点「开始」。
 * 预期 1：启动请求被拒绝（400，原因「已有进行中的任务：同一时间只有一轮执行」）；
 * 预期 2：页面取回一次本轮调度提示词，剪贴板内容与接口返回逐字相同、不再是原内容；
 * 预期 3：提示条保留被拒绝原因，并说明「已复制本轮提示词」；
 * 预期 4：不开新一轮——本轮起点标记逐字不变、不产生运行记录、条目仍是已计划。
 * 单号：BUG-20261206-002（EXPECT-01）。
 */
test('SC-01 开发一轮未结束时点开始提示后直接拷贝本轮提示词', async function testSC01DevStartBusyCopiesRoundPrompt(t) {
  const f = await f_openPanel(t, i_boardData({
    items: [i_item(1, { status: 'planned' })],
    seed: (fs) => fs.writeFileSync(f_DEV_LOOP_FILE, JSON.stringify({ version: 1, aborted: false, startedAt: '2026-12-06T08:00:00.000Z' })),
  }), 'develop', '#batchDrawer .dev-start, #batchDrawer .dev-loop, #batchDrawer .chip.batch-st');
  const start = f.page.locator('#devStart');
  await expect(start, '一轮进行中应仍渲染「开始」入口').toBeVisible();
  const fs = f.environment.fs;
  const loopBefore = fs.readTextFile(f_DEV_LOOP_FILE);
  const runsBefore = f_runFiles(fs, f_DEV_DIR);
  const promptBefore = f.requests('GET', f_DEV_PROMPT).length;
  await f_seedClipboard(t, f);
  // 输入：再点一次「开始」
  const rejected = await f_clickAndRejected(f, start, f_DEV_CREATE);
  // 预期 1：被拒绝原因
  assert.match(rejected?.error ?? '', new RegExp(f_BUSY), `被拒绝原因应说明同一时间只有一轮：${JSON.stringify(rejected)}`);
  // 预期 2：剪贴板 = 本轮调度提示词（与「复制调度提示词」同一接口的返回）
  await f_copiedRoundPrompt(f, f_DEV_PROMPT, promptBefore);
  // 预期 3：提示条保留原因并说明已复制
  await f_busyToast(f, f_COPIED, '已复制本轮提示词');
  // 预期 4：不开新一轮
  assert.equal(fs.readTextFile(f_DEV_LOOP_FILE), loopBefore, '被拒绝的启动不应重置本轮起点标记');
  assert.deepEqual(f_runFiles(fs, f_DEV_DIR), runsBefore, '被拒绝的启动不应产生运行记录');
  assert.equal(f_statusOf(fs, i_item(1).id).status, 'planned', '待领条目应仍在队列里');
});

/**
 * 场景：SC-02 同一场景从需求页「已计划」档的「▶ AI 开发」快捷入口触发。
 * 输入：【页面】一条已计划条目、本轮起点标记已落盘；需求页切到「已计划」档，预置剪贴板后点「▶ AI 开发」。
 * 预期 1：启动请求被拒绝（400）；预期 2：剪贴板变为本轮调度提示词；
 * 预期 3：提示条含被拒绝原因与「已复制本轮提示词」；预期 4：本轮起点标记不变、不产生运行记录。
 * 单号：BUG-20261206-002（EXPECT-01）。
 */
test('SC-02 开发一轮未结束时需求页快捷入口提示后直接拷贝本轮提示词', async function testSC02DevLaneQuickEntryBusyCopiesRoundPrompt(t) {
  const f = await i_openBoard(t, i_boardData({
    items: [i_item(1, { status: 'planned' })],
    seed: (fs) => fs.writeFileSync(f_DEV_LOOP_FILE, JSON.stringify({ version: 1, aborted: false, startedAt: '2026-12-06T08:00:00.000Z' })),
  }));
  await f.page.locator(i_SEL.laneChipOf('planned')).click();
  const entry = f.page.locator(i_SEL.laneQuickEntry);
  await expect(entry, '已计划档应有「▶ AI 开发」快捷入口').toBeEnabled();
  // BUG-20261206-001 起入口是纯图标按钮，名称只放在读屏用的 aria-label 上，核对读屏名称
  await expect(entry, '已计划档的快捷入口应是 AI 开发').toHaveAttribute('aria-label', 'AI 开发');
  const fs = f.environment.fs;
  const loopBefore = fs.readTextFile(f_DEV_LOOP_FILE);
  const runsBefore = f_runFiles(fs, f_DEV_DIR);
  const promptBefore = f.requests('GET', f_DEV_PROMPT).length;
  await f_seedClipboard(t, f);
  // 输入：点「▶ AI 开发」
  const rejected = await f_clickAndRejected(f, entry, f_DEV_CREATE);
  // 预期 1：被拒绝原因
  assert.match(rejected?.error ?? '', new RegExp(f_BUSY), `被拒绝原因应说明同一时间只有一轮：${JSON.stringify(rejected)}`);
  // 预期 2：剪贴板 = 本轮调度提示词
  await f_copiedRoundPrompt(f, f_DEV_PROMPT, promptBefore);
  // 预期 3：提示条保留原因并说明已复制
  await f_busyToast(f, f_COPIED, '已复制本轮提示词');
  // 预期 4：不开新一轮
  assert.equal(fs.readTextFile(f_DEV_LOOP_FILE), loopBefore, '被拒绝的启动不应重置本轮起点标记');
  assert.deepEqual(f_runFiles(fs, f_DEV_DIR), runsBefore, '被拒绝的启动不应产生运行记录');
});

/**
 * 场景：SC-03 剪贴板不可用（权限被拒）时，开发一轮未结束再点「开始」。
 * 输入：【页面】同 SC-01；预置剪贴板原内容并令写入失败后点「开始」。
 * 预期 1：启动请求仍被拒绝（400）；预期 2：提示条保留被拒绝原因，并明确说明复制失败、要去哪里手动复制；
 * 预期 3：剪贴板原内容未被覆盖；预期 4：本轮起点标记不变、不产生运行记录。
 * 单号：BUG-20261206-002（EXPECT-02）。
 */
test('SC-03 开发复制失败时保留原因提示并指引手动复制', async function testSC03DevClipboardFailureKeepsHintAndGuidesManualCopy(t) {
  const f = await f_openPanel(t, i_boardData({
    items: [i_item(1, { status: 'planned' })],
    seed: (fs) => fs.writeFileSync(f_DEV_LOOP_FILE, JSON.stringify({ version: 1, aborted: false, startedAt: '2026-12-06T08:00:00.000Z' })),
  }), 'develop', '#batchDrawer .dev-start, #batchDrawer .dev-loop, #batchDrawer .chip.batch-st');
  const fs = f.environment.fs;
  const loopBefore = fs.readTextFile(f_DEV_LOOP_FILE);
  const runsBefore = f_runFiles(fs, f_DEV_DIR);
  await f_seedClipboard(t, f);
  // 输入：剪贴板写入失败（门面 writeError 注入，随例卸载）
  await f_breakClipboard(t);
  // 输入：剪贴板不可用时再点「开始」
  await f_clickAndRejected(f, f.page.locator('#devStart'), f_DEV_CREATE);
  // 预期 2：原因 + 复制失败 + 手动复制指引
  const toast = await f_busyToast(f, '复制失败[\\s\\S]*手动复制', '复制失败、需要手动复制');
  assert.ok(!toast.includes(f_COPIED), `复制失败时不能说已复制：${toast}`);
  // 预期 3：原剪贴板内容未被覆盖
  assert.equal(await i_clipboard(f), f_OLD_CLIPBOARD, '复制失败时剪贴板原内容应保留');
  // 预期 4：不开新一轮
  assert.equal(fs.readTextFile(f_DEV_LOOP_FILE), loopBefore, '被拒绝的启动不应重置本轮起点标记');
  assert.deepEqual(f_runFiles(fs, f_DEV_DIR), runsBefore, '被拒绝的启动不应产生运行记录');
});

/**
 * 场景：SC-04 取不回本轮提示词（提示词接口 503）时，开发一轮未结束再点「开始」。
 * 输入：【页面】同 SC-01；提示词接口注入 503，预置剪贴板原内容后点「开始」。
 * 预期 1：启动请求仍被拒绝（400）；预期 2：提示条保留被拒绝原因，并说明提示词获取失败；
 * 预期 3：剪贴板原内容未被覆盖、不能说已复制；预期 4：本轮起点标记不变、不产生运行记录。
 * 单号：BUG-20261206-002（EXPECT-02）。
 */
test('SC-04 开发取提示词失败时保留原因提示并说明获取失败', async function testSC04DevPromptFetchFailureKeepsHintAndReportsFailure(t) {
  const f = await f_openPanel(t, i_boardData({
    items: [i_item(1, { status: 'planned' })],
    seed: (fs) => fs.writeFileSync(f_DEV_LOOP_FILE, JSON.stringify({ version: 1, aborted: false, startedAt: '2026-12-06T08:00:00.000Z' })),
  }), 'develop', '#batchDrawer .dev-start, #batchDrawer .dev-loop, #batchDrawer .chip.batch-st');
  const fs = f.environment.fs;
  const loopBefore = fs.readTextFile(f_DEV_LOOP_FILE);
  const runsBefore = f_runFiles(fs, f_DEV_DIR);
  await f_seedClipboard(t, f);
  const removeFault = f.environment.http.injectFault({ method: 'GET', path: f_DEV_PROMPT, status: 503, body: { error: '服务暂不可用（用例注入）' } });
  try {
    // 输入：提示词接口不可用时再点「开始」
    await f_clickAndRejected(f, f.page.locator('#devStart'), f_DEV_CREATE);
    // 预期 2：原因 + 获取失败
    const toast = await f_busyToast(f, '提示词[^。；]*失败', '提示词获取失败');
    assert.ok(!toast.includes(f_COPIED), `获取失败时不能说已复制：${toast}`);
    // 预期 3：原剪贴板内容未被覆盖
    assert.equal(await i_clipboard(f), f_OLD_CLIPBOARD, '获取失败时剪贴板原内容应保留');
    // 预期 4：不开新一轮
    assert.equal(fs.readTextFile(f_DEV_LOOP_FILE), loopBefore, '被拒绝的启动不应重置本轮起点标记');
    assert.deepEqual(f_runFiles(fs, f_DEV_DIR), runsBefore, '被拒绝的启动不应产生运行记录');
  } finally {
    removeFault();
  }
});

// ---------- AI 测试 ----------

// 私有：打开「AI 测试」分区（非 Git 项目；两条待测试条目），点一次「开始」真实开出一轮，
// 使「同一轮还没结束」成立；再把剪贴板换成预置原内容。返回夹具与第二轮起点文件的操作前内容。
async function f_openBusyTestRound(t) {
  const f = await f_openPanel(t, i_boardData({ git: false, items: [f_reported(1), f_reported(2)] }),
    'test', '#batchDrawer .dev-start, #batchDrawer .batch-status-line, #batchDrawer .notice.warn');
  await f_clickRoundStarted(f);
  await f_seedClipboard(t, f);
  return f;
}

// 私有：点「开始」并确认这一轮真实开出来（200），供后续「同一轮还没结束」的再次启动做前置。
async function f_clickRoundStarted(f) {
  const before = f.requests('POST', f_TEST_CREATE).length;
  await f.page.locator('#testStart').click();
  await expect.poll(() => f.requests('POST', f_TEST_CREATE).length, { message: '点「开始」应发出启动请求' }).toBe(before + 1);
  const response = f.requests('POST', f_TEST_CREATE).at(-1).serverResponse;
  assert.equal(response.status, 200, `第一次点「开始」应开出一轮：${response.status} ${JSON.stringify(response.json)}`);
  assert.ok(await f_waitFor(async () => (await f_toastText(f)).includes('已复制')), '第一次开始成功时应提示已复制提示词');
}

/**
 * 场景：SC-05 AI 测试一轮还没结束（已开始、未被领取取空），在「AI 测试」分区再点「开始」。
 * 输入：【页面】两条待测试条目；点「开始」开出一轮，把剪贴板换成预置原内容后再点「开始」。
 * 预期 1：启动请求被拒绝（400，原因「已有进行中的任务：同一时间只有一轮执行」）；
 * 预期 2：页面取回一次本轮调度提示词，剪贴板内容与接口返回逐字相同、不再是原内容；
 * 预期 3：提示条保留被拒绝原因，并说明「已复制本轮提示词」；
 * 预期 4：不开第二轮——本轮状态文件逐字不变、不产生运行记录、两条目仍停在待测试。
 * 单号：BUG-20261206-002（EXPECT-03）。
 */
test('SC-05 测试一轮未结束时点开始提示后直接拷贝本轮提示词', async function testSC05TestStartBusyCopiesRoundPrompt(t) {
  const f = await f_openBusyTestRound(t);
  const fs = f.environment.fs;
  const loopBefore = fs.readTextFile(f_TEST_LOOP_FILE);
  const runsBefore = f_runFiles(fs, f_TEST_DIR);
  const promptBefore = f.requests('GET', f_TEST_PROMPT).length;
  // 输入：再点一次「开始」
  const rejected = await f_clickAndRejected(f, f.page.locator('#testStart'), f_TEST_CREATE);
  // 预期 1：被拒绝原因
  assert.match(rejected?.error ?? '', new RegExp(f_BUSY), `被拒绝原因应说明同一时间只有一轮：${JSON.stringify(rejected)}`);
  // 预期 2：剪贴板 = 本轮调度提示词
  await f_copiedRoundPrompt(f, f_TEST_PROMPT, promptBefore);
  // 预期 3：提示条保留原因并说明已复制
  await f_busyToast(f, f_COPIED, '已复制本轮提示词');
  // 预期 4：不开第二轮
  assert.equal(fs.readTextFile(f_TEST_LOOP_FILE), loopBefore, '被拒绝的启动不应改写本轮状态文件');
  assert.deepEqual(f_runFiles(fs, f_TEST_DIR), runsBefore, '被拒绝的启动不应产生运行记录');
  for (const n of [1, 2]) assert.equal(f_statusOf(fs, f_reported(n).id).status, 'in-progress', '待测试条目不应被改写状态');
});

/**
 * 场景：SC-06 AI 测试一轮还没结束，在队列行点某条目的「按条目发起」。
 * 输入：【页面】同 SC-05（一轮已开始）；预置剪贴板原内容后点第一条的「按条目发起」。
 * 预期 1：启动请求被拒绝（400，原因同一时间只有一轮执行）；
 * 预期 2：剪贴板变为本轮调度提示词（与接口返回逐字相同）；
 * 预期 3：提示条含被拒绝原因与「已复制本轮提示词」；预期 4：本轮状态文件不变、不产生运行记录、不变成指定条目轮。
 * 单号：BUG-20261206-002（EXPECT-03）。
 */
test('SC-06 测试一轮未结束时按条目发起提示后直接拷贝本轮提示词', async function testSC06TestItemStartBusyCopiesRoundPrompt(t) {
  const f = await f_openBusyTestRound(t);
  const fs = f.environment.fs;
  const loopBefore = fs.readTextFile(f_TEST_LOOP_FILE);
  const runsBefore = f_runFiles(fs, f_TEST_DIR);
  const promptBefore = f.requests('GET', f_TEST_PROMPT).length;
  await f.page.locator('#batchDrawer .task-pane-tab[data-task-scope="test"][data-task-pane="queue"]').click();
  const button = f.page.locator(`#batchDrawer [data-test-item-start="${f_reported(1).id}"]`);
  await expect(button, '运行中面板的队列行应有「按条目发起」').toBeVisible();
  // 输入：点「按条目发起」
  const rejected = await f_clickAndRejected(f, button, f_TEST_CREATE);
  // 预期 1：被拒绝原因
  assert.match(rejected?.error ?? '', new RegExp(f_BUSY), `被拒绝原因应说明同一时间只有一轮：${JSON.stringify(rejected)}`);
  // 预期 2：剪贴板 = 本轮调度提示词
  await f_copiedRoundPrompt(f, f_TEST_PROMPT, promptBefore);
  // 预期 3：提示条保留原因并说明已复制
  await f_busyToast(f, f_COPIED, '已复制本轮提示词');
  // 预期 4：不开新一轮
  assert.equal(fs.readTextFile(f_TEST_LOOP_FILE), loopBefore, '被拒绝的启动不应改写本轮状态文件');
  assert.deepEqual(f_runFiles(fs, f_TEST_DIR), runsBefore, '被拒绝的启动不应产生运行记录');
});

/**
 * 场景：SC-07 剪贴板不可用（权限被拒）时，AI 测试一轮未结束再点「开始」。
 * 输入：【页面】同 SC-05；令剪贴板写入失败后点「开始」。
 * 预期 1：启动请求仍被拒绝（400）；预期 2：提示条保留被拒绝原因，并明确说明复制失败、要去哪里手动复制；
 * 预期 3：剪贴板原内容未被覆盖；预期 4：本轮状态文件不变、不产生运行记录。
 * 单号：BUG-20261206-002（EXPECT-04）。
 */
test('SC-07 测试复制失败时保留原因提示并指引手动复制', async function testSC07TestClipboardFailureKeepsHintAndGuidesManualCopy(t) {
  const f = await f_openBusyTestRound(t);
  const fs = f.environment.fs;
  const loopBefore = fs.readTextFile(f_TEST_LOOP_FILE);
  const runsBefore = f_runFiles(fs, f_TEST_DIR);
  // 输入：剪贴板写入失败（门面 writeError 注入，随例卸载）
  await f_breakClipboard(t);
  // 输入：剪贴板不可用时再点「开始」
  await f_clickAndRejected(f, f.page.locator('#testStart'), f_TEST_CREATE);
  // 预期 2：原因 + 复制失败 + 手动复制指引
  const toast = await f_busyToast(f, '复制失败[\\s\\S]*手动复制', '复制失败、需要手动复制');
  assert.ok(!toast.includes(f_COPIED), `复制失败时不能说已复制：${toast}`);
  // 预期 3：原剪贴板内容未被覆盖
  assert.equal(await i_clipboard(f), f_OLD_CLIPBOARD, '复制失败时剪贴板原内容应保留');
  // 预期 4：不开新一轮
  assert.equal(fs.readTextFile(f_TEST_LOOP_FILE), loopBefore, '被拒绝的启动不应改写本轮状态文件');
  assert.deepEqual(f_runFiles(fs, f_TEST_DIR), runsBefore, '被拒绝的启动不应产生运行记录');
});

/**
 * 场景：SC-08 被拒绝的原因不是「同一轮还没结束」（队列已空）时，不应拷贝提示词。
 * 输入：【页面】没有任何待测试条目；预置剪贴板原内容后点「开始」。
 * 预期 1：启动请求被拒绝（400，原因「当前没有待测试条目」）；预期 2：提示条只说明原因，不含「已复制本轮提示词」；
 * 预期 3：剪贴板原内容未被覆盖；预期 4：不写本轮状态、不产生运行记录。
 * 单号：BUG-20261206-002（EXPECT-04）。
 */
test('SC-08 测试队列已空被拒绝时不拷贝提示词', async function testSC08TestEmptyQueueRejectionDoesNotCopyPrompt(t) {
  const f = await f_openPanel(t, i_boardData({ git: false, items: [] }),
    'test', '#batchDrawer .dev-start, #batchDrawer .batch-status-line, #batchDrawer .notice.warn');
  const fs = f.environment.fs;
  await f_seedClipboard(t, f);
  // 输入：队列已空时点「开始」
  const rejected = await f_clickAndRejected(f, f.page.locator('#testStart'), f_TEST_CREATE);
  // 预期 1：原因是队列已空
  assert.match(rejected?.error ?? '', /当前没有待测试条目/, `队列已空时应说明原因：${JSON.stringify(rejected)}`);
  // 预期 2：提示条只说明原因
  let last = ''; // 提示条会自动隐藏：记下最后一次读到的非空文字，供断言诊断
  const settled = await f_waitFor(async () => { last = (await f_toastText(f)) || last; return last.includes('当前没有待测试条目'); });
  assert.ok(settled, `提示条应说明被拒绝的原因：${last}`);
  const toast = last;
  assert.ok(!toast.includes(f_COPIED), `队列已空不是「同一轮未结束」，不应说已复制本轮提示词：${toast}`);
  // 预期 3：剪贴板原内容未被覆盖
  assert.equal(await i_clipboard(f), f_OLD_CLIPBOARD, '队列已空被拒绝时不应改写剪贴板');
  // 预期 4：不写本轮状态、不产生运行记录
  assert.equal(fs.exists(f_TEST_LOOP_FILE), false, '队列已空被拒绝时不应写本轮状态');
  assert.deepEqual(f_runFiles(fs, f_TEST_DIR), [], '队列已空被拒绝时不应产生运行记录');
});
