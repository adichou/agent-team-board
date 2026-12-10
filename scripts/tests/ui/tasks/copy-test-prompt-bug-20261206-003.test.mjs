// BUG-20261206-003 回归：任务页「AI 测试」分区点「复制调度提示词」（或提示词页签「重新复制」）后，
// 剪贴板里应是 GET /api/test/prompt 返回的完整调度提示词；现状却是文字 undefined、还提示已复制——
// 因为复制路径用了返回原始响应信封、不抛错的取数函数却按拆包写法取 prompt。真实页面黑盒：
// 生产前后端经 lite 链运行；只在浏览器剪贴板与 HTTP 两个环境边界做控制和观测，不读产品源码、
// 不替换业务函数。修复后取提示词应走与 AI 开发一致的会抛错通道（接口失败如实提示、不动剪贴板）。
// 断言约定：本单新行为的判定用 node:assert（红灯必须是断言失败），就绪等待用 expect。
import assert from 'node:assert/strict';
import liteBrowser from 'litenvi-node/lite-browser.mjs';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_clipboard, i_item, i_openBoard } from '../../lib/lite-board.mjs';
import { i_SEL } from '../../lib/req-selectors.mjs';

const f_TEST_DIR = `${i_BOARD_ROOT}/runtime/test`;
const f_TEST_LOOP_FILE = `${f_TEST_DIR}/loop.json`;
const f_TEST_CREATE = '/api/test/create';
const f_TEST_PROMPT = '/api/test/prompt';
const f_OLD_CLIPBOARD = '点复制之前剪贴板里的原内容';
const f_UNDEFINED = 'undefined';

// 私有：一条「待测试」条目（开发已上报：in-progress 且有上报时间）。number 越小上报越早。
function f_reported(number) {
  const reportedAt = `2026-12-06T01:0${number}:00.000Z`;
  return i_item(number, {
    id: `REQ-20261206-${String(880 + number).padStart(3, '0')}`, title: `待测试条目 ${number}`, status: 'in-progress',
    agentCompletedAt: reportedAt,
    lastReport: { at: reportedAt, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null },
  });
}

// 私有：某目录的运行记录文件清单（目录尚不存在时为空数组），用于「不产生运行记录」的独立观测。
function f_runFiles(fs, dir) {
  const runs = `${dir}/runs`;
  if (!fs.exists(runs)) return [];
  return fs.listDir(runs).sort();
}

// 私有：打开任务页签的「AI 测试」分区并等面板就绪（空闲启动区或运行中任一形态），返回页面夹具。
async function f_openTestPanel(t, provided) {
  const f = await i_openBoard(t, provided);
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#batchDrawer [data-bmode="test"]').click();
  await expect(f.page.locator('#batchDrawer'), '任务页签的面板应可见').toBeVisible();
  await f.page.waitForSelector('#batchDrawer .dev-start, #batchDrawer .batch-status-line, #batchDrawer .notice.warn', { timeout: 10_000 });
  return f;
}

// 私有：预置剪贴板原内容并确认基线成立（之后用它区分「拷贝了」和「没动」）。
// REQ-20261208-005：预置经剪贴板门面 t_mock 内存实现，并登记随例卸载（共享页不残留）。
async function f_seedClipboard(t, f) {
  await liteBrowser.t_clipboard.t_mock({ text: f_OLD_CLIPBOARD });
  t.after(async () => { await liteBrowser.t_clipboard.t_unmock(); });
  assert.equal(await i_clipboard(f), f_OLD_CLIPBOARD, '操作前剪贴板应是预置的原内容');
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

// 私有：等提示条出现过一次（成功或失败反馈都会弹，出现即复制管线已走完），返回最后一次读到的
// 非空文字；到时仍没出现返回空串，由调用方的断言下结论。
async function f_anyToast(f) {
  let last = '';
  await f_waitFor(async () => { last = (await f_toastText(f)) || last; return last.length > 0; });
  return last;
}

// 私有：复制成功的共享判定——点按钮后取回一次提示词接口（200），剪贴板改为接口返回的提示词逐字
// 相同（不是 undefined），只取一次，提示条为成功文案且不说复制失败。
async function f_copiedDispatchPrompt(f, promptBefore, toastPattern) {
  assert.ok(
    await f_waitFor(() => f.requests('GET', f_TEST_PROMPT).length === promptBefore + 1),
    `点击后应取回一次调度提示词（当前新增 ${f.requests('GET', f_TEST_PROMPT).length - promptBefore} 次）`,
  );
  const response = f.requests('GET', f_TEST_PROMPT).at(-1).serverResponse;
  assert.equal(response.status, 200, `取调度提示词应成功：${response.status} ${JSON.stringify(response.json)}`);
  const expected = response.json?.prompt ?? '';
  assert.ok(expected.length > 0, '调度提示词不应为空');
  assert.ok(
    await f_waitFor(async () => (await i_clipboard(f)) !== f_OLD_CLIPBOARD),
    '点击后剪贴板应被改写（读到的是预置的原内容）',
  );
  assert.notEqual(await i_clipboard(f), f_UNDEFINED, '剪贴板不能是文字 undefined');
  assert.equal(await i_clipboard(f), expected, '剪贴板内容应与接口返回的调度提示词逐字相同');
  assert.equal(f.requests('GET', f_TEST_PROMPT).length, promptBefore + 1, '只取回一次调度提示词');
  const toast = await f_anyToast(f);
  assert.match(toast, toastPattern, `提示条应说明已复制：${toast}`);
  assert.ok(!toast.includes('复制失败'), `成功复制时不应说复制失败：${toast}`);
}

// 私有：打开「AI 测试」分区（非 Git 项目；两条待测试条目），点一次「开始」真实开出一轮，
// 再把剪贴板换成预置原内容——供运行中面板的「复制调度提示词 / 重新复制」用例做前置。
async function f_openRunningTestRound(t) {
  const f = await f_openTestPanel(t, i_boardData({ git: false, items: [f_reported(1), f_reported(2)] }));
  const before = f.requests('POST', f_TEST_CREATE).length;
  await f.page.locator('#testStart').click();
  await expect.poll(() => f.requests('POST', f_TEST_CREATE).length, { message: '点「开始」应发出启动请求' }).toBe(before + 1);
  const response = f.requests('POST', f_TEST_CREATE).at(-1).serverResponse;
  assert.equal(response.status, 200, `第一次点「开始」应开出一轮：${response.status} ${JSON.stringify(response.json)}`);
  // 等「开始」自带的提示词写入落定（提示条在写入成功后才弹），再预置原内容，避免互相覆盖
  assert.ok(
    await f_waitFor(async () => ((await f_toastText(f)) || '').includes('已复制')),
    '第一次开始成功时应提示已复制提示词',
  );
  await f_seedClipboard(t, f);
  return f;
}

/**
 * 场景：SC-01 还没开轮时，在任务页「AI 测试」分区启动区点「复制调度提示词」。
 * 输入：【页面】两条待测试条目（非 Git 项目）；预置剪贴板原内容后点「复制调度提示词」。
 * 预期 1：页面取回一次 GET /api/test/prompt（200），剪贴板内容与接口返回的 prompt 逐字相同，
 * 不是文字 undefined、不再是原内容；预期 2：提示条为成功文案「已复制调度提示词」；
 * 预期 3：不开新一轮——不发出启动请求、不写本轮状态、不产生运行记录。
 * 单号：BUG-20261206-003（EXPECT-01）。
 */
test('SC-01 测试分区点复制调度提示词后剪贴板是完整提示词', async function testSC01TestCopyPromptPutsPromptIntoClipboard(t) {
  const f = await f_openTestPanel(t, i_boardData({ git: false, items: [f_reported(1), f_reported(2)] }));
  const fs = f.environment.fs;
  const promptBefore = f.requests('GET', f_TEST_PROMPT).length;
  await f_seedClipboard(t, f);
  // 输入：点启动区的「复制调度提示词」
  await f.page.locator('#testCopyPrompt').click();
  // 预期 1+2：剪贴板 = 接口返回的调度提示词，提示条说明已复制
  await f_copiedDispatchPrompt(f, promptBefore, /已复制调度提示词/);
  // 预期 3：不开新一轮
  assert.equal(f.requests('POST', f_TEST_CREATE).length, 0, '复制按钮不应发出启动请求');
  assert.equal(fs.exists(f_TEST_LOOP_FILE), false, '复制按钮不应写本轮状态文件');
  assert.deepEqual(f_runFiles(fs, f_TEST_DIR), [], '复制按钮不应产生运行记录');
});

/**
 * 场景：SC-02 一轮已开出（运行中），在「AI 测试」分区提示词页签点「重新复制」。
 * 输入：【页面】同 SC-01 但已点「开始」开出一轮；预置剪贴板原内容，切到「提示词」页签点「重新复制」。
 * 预期 1：取回一次 GET /api/test/prompt（200），剪贴板与返回逐字相同、不是 undefined；
 * 预期 2：提示条为成功文案「已复制提示词」；预期 3：不开第二轮——启动请求仍只有开轮那一次、
 * 不产生新的运行记录。
 * 单号：BUG-20261206-003（EXPECT-01）。
 */
test('SC-02 测试分区点重新复制后剪贴板是完整提示词', async function testSC02TestRecopyPutsPromptIntoClipboard(t) {
  const f = await f_openRunningTestRound(t);
  const fs = f.environment.fs;
  const runsBefore = f_runFiles(fs, f_TEST_DIR);
  await f.page.locator('#batchDrawer .task-pane-tab[data-task-scope="test"][data-task-pane="prompt"]').click();
  const recopy = f.page.locator('#testRecopy');
  await expect(recopy, '提示词页签应有「重新复制」按钮').toBeVisible();
  const promptBefore = f.requests('GET', f_TEST_PROMPT).length;
  // 输入：点「重新复制」
  await recopy.click();
  // 预期 1+2：剪贴板 = 接口返回的调度提示词，提示条说明已复制
  await f_copiedDispatchPrompt(f, promptBefore, /已复制提示词/);
  // 预期 3：不开第二轮
  assert.equal(f.requests('POST', f_TEST_CREATE).length, 1, '重新复制不应再发启动请求（仍只有开轮那一次）');
  assert.deepEqual(f_runFiles(fs, f_TEST_DIR), runsBefore, '重新复制不应产生运行记录');
});

/**
 * 场景：SC-03 取不到调度提示词（提示词接口 503）时，在启动区点「复制调度提示词」。
 * 输入：【页面】同 SC-01；给 GET /api/test/prompt 注入 503（服务暂不可用（用例注入）），
 * 预置剪贴板原内容后点「复制调度提示词」。
 * 预期 1：剪贴板保留预置原内容——取不到提示词就不写剪贴板，更不能写成 undefined；
 * 预期 2：提示条说明失败原因（服务端 error 文案），不含「已复制」字样；
 * 预期 3：不开新一轮——不发出启动请求。
 * 单号：BUG-20261206-003（EXPECT-02）。
 */
test('SC-03 测试分区取不到提示词时如实提示失败不说已复制', async function testSC03TestPromptFetchFailureReportsFailure(t) {
  const f = await f_openTestPanel(t, i_boardData({ git: false, items: [f_reported(1), f_reported(2)] }));
  await f_seedClipboard(t, f);
  const removeFault = f.environment.http.injectFault({ method: 'GET', path: f_TEST_PROMPT, status: 503, body: { error: '服务暂不可用（用例注入）' } });
  try {
    // 输入：接口不可用时点「复制调度提示词」。传输层注入的请求不进服务端账本，失败是否如实反馈
    // 用提示条文字与剪贴板独立判定（503 的服务端 error 文案会随失败分支出现在提示条里）。
    await f.page.locator('#testCopyPrompt').click();
    // 等提示条出现（成功或失败都会弹；出现即复制管线已走完），再核对剪贴板与提示文字
    const toast = await f_anyToast(f);
    assert.ok(toast.length > 0, '点击后应出现一条反馈提示');
    // 预期 1：剪贴板保留原内容（当前缺陷会把文字 undefined 写进去）
    assert.equal(await i_clipboard(f), f_OLD_CLIPBOARD, '取不到提示词时剪贴板原内容应保留');
    // 预期 2：提示条说明失败原因，不能说已复制
    assert.ok(toast.includes('服务暂不可用（用例注入）'), `提示条应说明取提示词失败的原因：${toast}`);
    assert.ok(!toast.includes('已复制'), `取不到提示词时不能说已复制：${toast}`);
    // 预期 3：不开新一轮
    assert.equal(f.requests('POST', f_TEST_CREATE).length, 0, '取不到提示词也不应发出启动请求');
  } finally {
    removeFault();
  }
});
