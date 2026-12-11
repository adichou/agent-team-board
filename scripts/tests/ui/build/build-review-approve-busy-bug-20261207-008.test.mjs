// 审查发布文档「通过审核」处理中状态与失败留痕（BUG-20261207-008）浏览器黑盒用例：真实页面与
// 生产前后端，环境边界使用 litenvi-node（lite 链）。审核请求的慢与失败经 environment.http.injectFault
// 控制（响应闸门 / 一次失败注入），观察口径是请求账本与页面可见控件。用例注释格式：用例上方一段
// 「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。等待断言统一经 f_assertWait：
// Playwright expect 负责自动等待页面到达可观察完成点，失败转 assert.fail 上抛 ERR_ASSERTION，
// 保证红灯是真实断言失败而非等待/装配错误。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openDocuments, i_VERSION, i_versionFile } from '../../lib/lite-build-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_REVIEW_PATH = '/api/build/docs/review';
const f_ERROR_TEXT = '审核失败注入：README.md 不存在或不可读（用例注入）';

/** 以 node:assert 承接 Playwright 等待断言的失败——红灯必须以 ERR_ASSERTION 报出。本身不是用例。 */
async function f_assertWait(step, assertion) {
  try {
    await step();
  } catch (e) {
    assert.fail(`${assertion}（等待后未满足：${String(e && e.message ? e.message.split('\n')[0] : e)}）`);
  }
}

/** 注入响应闸门：审核请求真实执行但响应挂起，返回放行函数；等第一条被挂起的请求进入账本（装配自检）。本身不是用例。 */
async function f_holdReviewResponses(t, f) {
  const gate = Promise.withResolvers();
  const remove = f.environment.http.injectFault({ method: 'POST', path: f_REVIEW_PATH, phase: 'response', wait: gate.promise });
  const release = () => { gate.resolve(); remove(); };
  t.after(release);
  return { release, waitFirstHeld: () => f_assertWait(
    () => expect.poll(() => f.requests('POST', f_REVIEW_PATH).length, { timeout: 10_000, message: '注入闸门后点击应有一条审核请求被挂起' }).toBeGreaterThan(0),
    '注入闸门后点击应有一条审核请求被挂起',
  ) };
}

/**
 * 场景：点击「通过审核」后按钮立即进入处理中态——「审核中…」并禁用，等待期间同栏不能触发第二个审核请求，请求结束后按钮转已审核。
 * 输入：【界面】打开审查弹窗 README 页签并点击 README.md 栏「通过审核」；【服务端】审核请求的响应被闸门挂起（不自动放行），之后放行。
 * 预期：处理中按钮文本为「审核中…」且 disabled（EXPECT-01）；脚本派发点击也不发出第二个请求，账本恰 1 条（EXPECT-02 同栏部分）；放行后按钮转「已审核」。
 * 单号：BUG-20261207-008（EXPECT-01、EXPECT-02 同栏不重复触发）。
 */
test('testReviewApproveBusyStateWhileRequestInFlight', async function testReviewApproveBusyStateWhileRequestInFlight(t) {
  // 输入：已合并版本 + 五份默认语言文档；打开审查弹窗
  const f = await i_openDocuments(t);
  await f.page.locator('[data-pf-review]').click();
  const approve = f.page.locator('[data-review-approve="README.md"]');
  // 预期 1（操作前基线）：按钮显示「通过审核」且可点
  await expect(approve, 'testReviewApproveBusyStateWhileRequestInFlight：操作前基线按钮可见').toBeVisible();
  await expect(approve, 'testReviewApproveBusyStateWhileRequestInFlight：操作前基线文本为通过审核').toHaveText('通过审核');
  await expect(approve, 'testReviewApproveBusyStateWhileRequestInFlight：操作前基线按钮可点').toBeEnabled();
  // 输入：把审核请求的响应挂起，点击「通过审核」
  const { release, waitFirstHeld } = await f_holdReviewResponses(t, f);
  await approve.click();
  await waitFirstHeld();
  // 预期 2（EXPECT-01）：点击后按钮立即显示「审核中…」并禁用，等待期间保持
  await f_assertWait(
    () => expect(approve, 'testReviewApproveBusyStateWhileRequestInFlight：EXPECT-01 处理中文案').toContainText('审核中…'),
    'testReviewApproveBusyStateWhileRequestInFlight：EXPECT-01 处理中文案「审核中…」应出现在按钮上',
  );
  await f_assertWait(
    () => expect(approve, 'testReviewApproveBusyStateWhileRequestInFlight：EXPECT-01 处理中禁用').toBeDisabled(),
    'testReviewApproveBusyStateWhileRequestInFlight：EXPECT-01 处理中按钮应禁用',
  );
  // 预期 3（EXPECT-02 同栏部分）：等待期间页面不得发出第二个审核请求，账本恰 1 条
  assert.equal(f.requests('POST', f_REVIEW_PATH).length, 1, `testReviewApproveBusyStateWhileRequestInFlight：EXPECT-02 等待期间不得发出第二个审核请求（实际 ${f.requests('POST', f_REVIEW_PATH).length} 条）`);
  // 输入：放行挂起的响应
  release();
  // 预期 4（EXPECT-01）：请求结束后按钮转「已审核」态
  await f_assertWait(
    () => expect(approve, 'testReviewApproveBusyStateWhileRequestInFlight：EXPECT-01 请求结束转已审核').toContainText('已审核'),
    'testReviewApproveBusyStateWhileRequestInFlight：EXPECT-01 请求结束后按钮应转「已审核」',
  );
  // 预期 5（REQ-20261208-005 决定一）：重复提交的服务端约定（幂等、不产生第二条审核留痕）经页面
  // 同源请求通道直连真实服务端验证——同一内容再审核一次，审核留痕仍是每文件一条（同一 hash，
  // 仅时间戳刷新），不新增第二条
  const origin = new URL(f.page.url()).origin;
  const planBefore = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  const duplicate = await f.page.request.post(`${origin}${f_REVIEW_PATH}`, { data: { id: i_VERSION.id, file: 'README.md' } });
  assert.equal(duplicate.status(), 200, `重复审核应被服务端幂等接受（实际 ${duplicate.status()}）`);
  const planAfter = JSON.parse(f.environment.fs.readTextFile(i_versionFile(i_VERSION.id)));
  assert.equal(Object.keys(planAfter.review?.files || {}).length, Object.keys(planBefore.review?.files || {}).length, '重复审核不得产生第二条审核留痕（审核文件条数不变）');
  assert.equal(planAfter.review.files['README.md'].hash, planBefore.review.files['README.md'].hash, '重复审核的审核对象与内容 hash 应保持不变');
});

/**
 * 场景：某栏审核在途时其余栏不受影响——README.md 挂起期间 README_en.md 照常可点、照常发出自己的审核请求并进入处理中态，放行后两栏都已审核。
 * 输入：【界面】中英双语语言集版本，打开审查弹窗 README 页签，先后点击 README.md 与 README_en.md 栏「通过审核」；【服务端】审核请求的响应被同一闸门挂起后放行。
 * 预期：README.md 在途时 README_en.md 按钮 enabled 且文本不变（EXPECT-02）；点 README_en.md 后账本 2 条、其按钮也「审核中…」；放行后两栏都「已审核」。
 * 单号：BUG-20261207-008（EXPECT-02 其余栏不受在途影响）。
 */
test('testOtherColumnNotBlockedWhileOneReviewInFlight', async function testOtherColumnNotBlockedWhileOneReviewInFlight(t) {
  // 输入：中英双语语言集版本 + 七份发布文档（默认五份 + README_en.md）；打开审查弹窗
  const f = await i_openDocuments(t, { version: { langs: ['cn', 'en'] }, seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/README_en.md`, '# README\n\n原始正文\n');
  } });
  await f.page.locator('[data-pf-review]').click();
  const approveCn = f.page.locator('[data-review-approve="README.md"]');
  const approveEn = f.page.locator('[data-review-approve="README_en.md"]');
  // 预期 1（操作前基线）：两栏按钮都显示「通过审核」且可点
  await expect(approveCn, 'testOtherColumnNotBlockedWhileOneReviewInFlight：中文栏基线可点').toBeEnabled();
  await expect(approveEn, 'testOtherColumnNotBlockedWhileOneReviewInFlight：英文栏基线可点').toBeEnabled();
  // 输入：把审核请求的响应挂起，点 README.md 栏「通过审核」
  const { release, waitFirstHeld } = await f_holdReviewResponses(t, f);
  await approveCn.click();
  await waitFirstHeld();
  // 预期 2（EXPECT-01）：README.md 栏进入处理中态
  await f_assertWait(
    () => expect(approveCn, 'testOtherColumnNotBlockedWhileOneReviewInFlight：EXPECT-01 中文栏处理中文案').toContainText('审核中…'),
    'testOtherColumnNotBlockedWhileOneReviewInFlight：EXPECT-01 中文栏处理中文案「审核中…」应出现在按钮上',
  );
  // 预期 3（EXPECT-02）：README.md 在途时 README_en.md 栏不受影响——仍可点、文本不变
  await f_assertWait(
    () => expect(approveEn, 'testOtherColumnNotBlockedWhileOneReviewInFlight：EXPECT-02 英文栏仍可点').toBeEnabled(),
    'testOtherColumnNotBlockedWhileOneReviewInFlight：EXPECT-02 英文栏不受他栏在途影响应仍可点',
  );
  await f_assertWait(
    () => expect(approveEn, 'testOtherColumnNotBlockedWhileOneReviewInFlight：EXPECT-02 英文栏文本不变').toHaveText('通过审核'),
    'testOtherColumnNotBlockedWhileOneReviewInFlight：EXPECT-02 英文栏文本应保持「通过审核」',
  );
  // 输入：点 README_en.md 栏「通过审核」
  await approveEn.click();
  // 预期 4（EXPECT-02）：英文栏照常发出自己的审核请求（账本 2 条）并进入处理中态
  await f_assertWait(
    () => expect.poll(() => f.requests('POST', f_REVIEW_PATH).length, { timeout: 10_000, message: 'EXPECT-02 其他栏审核请求应进入账本' }).toBe(2),
    `testOtherColumnNotBlockedWhileOneReviewInFlight：EXPECT-02 其他栏应发出自己的审核请求（账本应 2 条，实际 ${f.requests('POST', f_REVIEW_PATH).length} 条）`,
  );
  await f_assertWait(
    () => expect(approveEn, 'testOtherColumnNotBlockedWhileOneReviewInFlight：EXPECT-02 英文栏处理中文案').toContainText('审核中…'),
    'testOtherColumnNotBlockedWhileOneReviewInFlight：EXPECT-02 英文栏处理中文案「审核中…」应出现在按钮上',
  );
  // 输入：放行两条挂起的响应
  release();
  // 预期 5（EXPECT-01 放行部分）：放行后两栏都转「已审核」
  await f_assertWait(
    () => expect(approveCn, 'testOtherColumnNotBlockedWhileOneReviewInFlight：放行后中文栏已审核').toContainText('已审核'),
    'testOtherColumnNotBlockedWhileOneReviewInFlight：放行后中文栏应转「已审核」',
  );
  await f_assertWait(
    () => expect(approveEn, 'testOtherColumnNotBlockedWhileOneReviewInFlight：放行后英文栏已审核').toContainText('已审核'),
    'testOtherColumnNotBlockedWhileOneReviewInFlight：放行后英文栏应转「已审核」',
  );
});

/**
 * 场景：审核失败时失败原因留在按钮旁且不随右上角提示消失，按钮恢复可点；清除故障后重试成功，失败说明清除、按钮转已审核。
 * 输入：【界面】打开审查弹窗并点击 README.md 栏「通过审核」（REQ-20261211-003 SC-1 起经页面假时钟统一入口打开，
 * 提示消失时刻由测试显式推进页面时间触发）；【服务端】注入一次审核请求失败（500 + 服务端错误文案），重试不再注入。
 * 预期：按钮旁出现失败说明（data-review-error 挂点）且含服务端错误原文；推进超过提示停留时长后 toast 自动隐藏、说明仍在；按钮恢复「通过审核」可点；重试成功后说明清除、按钮转「已审核」，账本恰 2 条。
 * 单号：BUG-20261207-008（EXPECT-03）；REQ-20261211-003（SC-1 时间控制改造，断言内容不变）。
 */
test('testReviewFailureReasonStaysBesideButtonAndRetry', async function testReviewFailureReasonStaysBesideButtonAndRetry(t) {
  // 输入：已合并版本 + 五份默认语言文档；打开审查弹窗（REQ-20261211-003 SC-1：pageClock 统一入口，
  // 页面定时器由预装暂停时钟驱动，右上角提示的自动隐藏改由显式推进触发）
  const f = await i_openDocuments(t, { pageClock: true });
  await f.page.locator('[data-pf-review]').click();
  const approve = f.page.locator('[data-review-approve="README.md"]');
  await expect(approve, 'testReviewFailureReasonStaysBesideButtonAndRetry：操作前基线按钮可点').toBeEnabled();
  // 输入：注入一次审核请求失败，点击「通过审核」
  const removeFault = f.environment.http.injectFault({ method: 'POST', path: f_REVIEW_PATH, status: 500, body: { error: f_ERROR_TEXT }, once: true });
  t.after(() => removeFault());
  await approve.click();
  // 预期 1（EXPECT-03）：按钮旁出现失败原因说明，内容为服务端错误原文
  const errNote = f.page.locator('[data-review-error="README.md"]');
  await f_assertWait(
    () => expect(errNote, 'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 失败说明出现').toBeVisible(),
    'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 失败说明应出现在按钮旁（data-review-error 挂点）',
  );
  await f_assertWait(
    () => expect(errNote, 'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 失败说明原文').toContainText(f_ERROR_TEXT),
    'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 失败说明应含服务端错误原文',
  );
  // 预期 2（EXPECT-03）：失败说明不随右上角提示消失——推进前先断言基线（失败提示仍在显示），
  // 再显式推进页面时钟超过提示停留时长（f_toast 默认停留 3200 毫秒；REQ-20261211-003 SC-1：
  // toastTimer 由预装暂停时钟驱动，不再真实等待自动消失）
  await f_assertWait(
    () => expect(f.page.locator('#toast'), 'testReviewFailureReasonStaysBesideButtonAndRetry：推进前基线失败提示仍在显示').not.toHaveClass(/hidden/),
    'testReviewFailureReasonStaysBesideButtonAndRetry：推进前失败 toast 应仍在显示（基线）',
  );
  await f.page.clock.runFor(4_000); // 推进超过提示停留时长（3200 毫秒）：toastTimer 到期加 hidden
  await f_assertWait(
    () => expect(f.page.locator('#toast'), 'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 失败 toast 自动隐藏').toHaveClass(/hidden/),
    'testReviewFailureReasonStaysBesideButtonAndRetry：推进后失败 toast 应自动隐藏（class 含 hidden）',
  );
  await f_assertWait(
    () => expect(errNote, 'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 toast 消失后说明仍在').toBeVisible(),
    'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 toast 消失后失败说明应仍可见',
  );
  // 预期 3（EXPECT-03）：失败后按钮恢复可点，文本回「通过审核」
  await f_assertWait(
    () => expect(approve, 'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 失败后按钮恢复可点').toBeEnabled(),
    'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 失败后按钮应恢复可点',
  );
  await f_assertWait(
    () => expect(approve, 'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 失败后按钮文本恢复').toContainText('通过审核'),
    'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 失败后按钮文本应恢复「通过审核」',
  );
  // 输入：不再注入失败（once 已消耗），直接重试
  await approve.click();
  // 预期 4（EXPECT-03）：重试成功后失败说明清除、按钮转「已审核」，失败与重试各发出一次请求
  await f_assertWait(
    () => expect(errNote, 'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 重试后说明清除').toHaveCount(0),
    'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 重试后失败说明应清除',
  );
  await f_assertWait(
    () => expect(approve, 'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 重试成功转已审核').toContainText('已审核'),
    'testReviewFailureReasonStaysBesideButtonAndRetry：EXPECT-03 重试成功后按钮应转「已审核」',
  );
  assert.equal(f.requests('POST', f_REVIEW_PATH).length, 2, `testReviewFailureReasonStaysBesideButtonAndRetry：失败与重试应各发出一次审核请求（实际 ${f.requests('POST', f_REVIEW_PATH).length} 条）`);
});
