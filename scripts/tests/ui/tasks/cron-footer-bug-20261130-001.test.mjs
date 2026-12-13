// BUG-20261130-001 定时任务页底部说明应写清自动测试的行为与结果口径：
// 浏览器黑盒用例（lite 链：真实页面 + 生产前后端，环境边界经 litenvi-node 内存卷控制）。
// 入口：顶栏「任务」→「定时任务」页签 → 面板底部灰色说明段；语言经顶栏 #btnLang 切换。
// 覆盖面：中文说明（EXPECT-01）；英文说明随语言切换同步（EXPECT-02）；空状态提示的中英文（EXPECT-03）。
// 修订（REQ-20261203-003 SPEC-07）：定时任务去掉变异测试后，定稿文案不再描述变异测试，
// 改为说明分支覆盖率与用例耗时统计（SPEC-03～SPEC-06），并写明历史变异记录只读保留。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_T0 = '2026-11-20T08:00:00.000Z';

// 底部说明的定稿文字（中文原文即 i18n 词条键）。
// BUG-20261201-004 起定稿为五行（每行一个话题，段间换行）。
// REQ-20261203-003 SPEC-07 修订：去掉变异测试两步描述，第三行改为覆盖率与耗时统计口径，
// 第四行提 Bug 条件去掉跑绿，第五行补历史变异记录只读保留。
// REQ-20261211-004 修订：第三行的耗时告警口径改为「超过上限」并写明可登记例外（中英文同步）；
// 本文件的定稿文字随迁（BUG-20261212-008：该单改了页面文字但漏改这两条旧用例的期望）。
// REQ-20261213-006 SPEC-05 修订：第三行与空状态提示补行覆盖率口径（两指标各自比较、任一下降告警）。
const f_FOOTER_ZH = [
  '任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」，不接受自定义命令。', // REQ-20261209-001 修订
  '全量测试先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。',
  '全量测试同时统计分支覆盖率、行覆盖率与用例执行耗时：分支覆盖率与行覆盖率各自和本项目最近一次成功且采集到该指标的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。', // REQ-20261211-004 修订（BUG-20261212-008 随迁）；REQ-20261213-006 修订
  '什么情况会自动提 Bug：lint 失败，或有失败用例重跑后仍失败。同一用例不会重复提，会追加到之前未完成的 Bug 上。',
  '运行结果怎么算：lint 失败或有保留失败，这次运行记为失败；之前运行的变异测试记录仍只读保留，可随时查看。',
].join('\n');
const f_FOOTER_EN = [
  'The task type is fixed to "lint first (npm run lint), then run the coverage-enabled full test suite (npm run test:coverage)"; custom commands are not accepted.', // REQ-20261209-001
  'The full run lints first, then runs all test files; failed cases are rerun automatically up to twice, rerun passes count as passed, lint failures are not rerun; failures of not-yet-developed items (submitted / accepted / planned) are expected red lights and are not treated as problems.',
  'The full run also tracks branch coverage, line coverage and per-case durations: branch coverage and line coverage are each compared with the most recent successful full run of the same project that collected that metric, and an alert is raised when either drops; a case that takes longer than its limit also raises an alert — the limit is 2 seconds for cases without a registered exception, and cases with a registered exception (register on the slow-case alert block) are judged by the registered limit; when there is no comparable baseline or this run collected no coverage, the panel says so plainly and it is not treated as a problem.', // REQ-20261211-004 修订（BUG-20261212-008 随迁）；REQ-20261213-006 修订
  'When a Bug is filed automatically: when lint fails, or when a case still fails after the reruns. The same case is not filed twice; new records are appended to the earlier Bug that is still open.',
  'How the run result is decided: the run counts as failed when lint fails or there are retained failures; mutation test records from earlier runs stay available read-only.',
].join('\n');

// 空状态提示（EXPECT-03）：整段文字含行内代码 npm test（REQ-20261203-003 SPEC-07 修订；REQ-20261213-006 SPEC-05 修订）
const f_EMPTY_ZH = '定时任务按 cron 表达式（分 时 日 月 周）到点自动在服务端跑一遍 npm test（先 lint 再全部测试文件），同时统计分支覆盖率、行覆盖率与用例执行耗时，任一覆盖率下降或有用例超过 2 秒就告警。结果在顶栏「全局」面板的「定时测试结果」区查看。点「新建定时任务」创建第一条。';
const f_EMPTY_EN = 'Scheduled tasks run npm test (lint first, then all test files) automatically on the server at the cron schedule (minute hour day month weekday), and also track branch coverage, line coverage and per-case durations, alerting when either coverage drops or a case takes over 2 seconds. Results appear under "Scheduled test results" in the Global panel. Click "New scheduled task" to create the first one.';

// 任务模块入口：顶栏「任务」页签 →「定时任务」页签
async function f_openCronPanel(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(f.page.locator('#runsView'), '点「任务」页签后应进入任务模块').toBeVisible();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
}

// 面板底部说明段：面板里以「任务类型固定」开头的唯一灰色说明（等它出现 = 任务列表已加载完）
function f_footer(f) {
  return f.page.locator('#runsView .cron-panel > p.muted.small').filter({ hasText: /^任务类型固定/ });
}

// 空状态卡片里的提示段（标题「还没有定时任务」下方）
function f_emptyHint(f) {
  return f.page.locator('#runsView .cron-panel .empty-card > p');
}

// 种子：一条已配置并启用的定时任务
function f_seedOneTask(fs) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1,
    tasks: [{ id: 'ct-seed-1', name: '夜间全量测试', cron: '30 2 * * *', enabled: true, createdAt: f_T0, updatedAt: f_T0, lastHandledAt: null }],
  }));
}

/**
 * 场景：定时任务页签已加载、尚无任务时，面板底部说明完整写出两步——先全量测试、再变异测试。
 * 输入：【界面】顶栏「任务」→「定时任务」页签（中文，无任务数据）。
 * 预期：底部灰色说明段分五行，与定稿中文逐字一致（含两步、提 Bug 条件、运行结果口径）。
 * 修订（BUG-20261201-004）：定稿文字更新为五行版，改用 innerText 取含换行的可见文本。
 * 单号：BUG-20261130-001（EXPECT-01）；BUG-20261212-008（定稿第三行随 REQ-20261211-004 随迁）。
 * 当前红灯原因（BUG-20261201-004）：底部说明仍是一整段旧文字，提 Bug 条件没单独讲清，五行逐字比对失败。 */
test('SC-CRONFOOT-01 空列表时底部说明写清全量测试与覆盖率耗时统计', async function testCronFooterZhListsTwoSteps(t) {
  const f = await i_openBoard(t, {});
  await f_openCronPanel(f);
  await expect(f.page.locator('#runsView').getByText('还没有定时任务'), '列表加载完成后应显示空状态').toBeVisible();
  const footer = f_footer(f);
  await expect(footer, '面板底部应有灰色说明段').toBeVisible();
  assert.equal(await footer.innerText(), f_FOOTER_ZH,
    '底部说明应分五行且与定稿中文逐字一致（现为一整段、提 Bug 条件没讲清的旧说明）');
});

/**
 * 场景：已有定时任务、界面切到英文后，面板底部说明同步显示英文两步说明。
 * 输入：【文件】一条启用的定时任务；【界面】中文打开 → 进入「定时任务」页签 → 点顶栏语言按钮切英文。
 * 预期：说明段变为五行定稿英文（含 mutation checks 与提 Bug 条件），也不残留中文。
 * 修订（BUG-20261201-004）：定稿文字更新为五行版，改用 innerText 取含换行的可见文本。
 * 单号：BUG-20261130-001（EXPECT-02）；BUG-20261212-008（定稿第三行随 REQ-20261211-004 随迁）。
 * 当前红灯原因（BUG-20261201-004）：英文词条仍是一整段旧说明，五行逐字比对失败。 */
test('SC-CRONFOOT-02 切换英文后底部说明同步更新', async function testCronFooterEnFollowsLanguage(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  await f_openCronPanel(f);
  await expect(f.page.locator('#runsView').getByText('夜间全量测试'), '任务列表应显示已配置的任务').toBeVisible();
  const footer = f_footer(f);
  await expect(footer, '面板底部应有灰色说明段').toBeVisible();
  assert.equal(await footer.innerText(), f_FOOTER_ZH, '切换语言前应显示五行中文说明');
  // 输入：点顶栏语言按钮切英文
  await f.page.locator('#btnLang').click();
  const enFooter = f.page.locator('#runsView .cron-panel > p.muted.small').filter({ hasText: /^The task type is fixed/ });
  await expect(enFooter, '切英文后说明段应被翻译').toBeVisible();
  assert.equal(await enFooter.innerText(), f_FOOTER_EN,
    '英文说明应与定稿英文逐字一致（现为只讲全量测试的旧英文）');
  assert.equal(await f.page.locator('#runsView .cron-panel > p.muted.small').filter({ hasText: /^任务类型固定/ }).count(), 0,
    '切英文后面板底部不应残留中文说明段');
});

/**
 * 场景：定时任务页签已加载、没有任务时，空状态卡片里的提示补充了变异测试一句。
 * 输入：【界面】顶栏「任务」→「定时任务」页签（中文，无任务数据）。
 * 预期：空状态提示整段文字（含行内代码 npm test）与定稿中文逐字一致，写出「接着做变异测试」与「用例跑绿的自动提 Bug」。
 * 单号：BUG-20261130-001（EXPECT-03）。
 * 当前红灯原因：空状态提示仍是旧文字，只说跑 npm test，逐字比对失败。 */
test('SC-CRONFOOT-03 空状态提示写清覆盖率与耗时统计', async function testCronEmptyHintZhMentionsMutation(t) {
  const f = await i_openBoard(t, {});
  await f_openCronPanel(f);
  await expect(f.page.getByText('还没有定时任务'), '列表加载完成后应显示空状态').toBeVisible();
  const hint = f_emptyHint(f);
  await expect(hint, '空状态卡片里应有提示段').toBeVisible();
  assert.equal(await hint.count(), 1, '空状态卡片里应只有一段提示');
  assert.equal(await hint.textContent(), f_EMPTY_ZH,
    '空状态提示应与定稿中文逐字一致（现为只说跑 npm test 的旧提示）');
});

/**
 * 场景：没有定时任务、界面切到英文后，空状态提示整段显示英文，不残留中文。
 * 输入：【界面】中文打开 → 进入「定时任务」页签（无任务）→ 点顶栏语言按钮切英文。
 * 预期：空状态标题与提示都变为定稿英文；代码前后两截文字都被翻译，卡片内没有中文。
 * 单号：BUG-20261130-001（EXPECT-03）。
 * 当前红灯原因：提示没有变异测试一句，且词典里没有这两截文字的英文，切英文后仍是中文。 */
test('SC-CRONFOOT-04 切换英文后空状态提示整段显示英文', async function testCronEmptyHintEnFollowsLanguage(t) {
  const f = await i_openBoard(t, {});
  await f_openCronPanel(f);
  await expect(f.page.getByText('还没有定时任务'), '列表加载完成后应显示空状态').toBeVisible();
  const hint = f_emptyHint(f);
  await expect(hint, '空状态卡片里应有提示段').toBeVisible();
  assert.equal(await hint.textContent(), f_EMPTY_ZH, '切换语言前应显示中文提示');
  // 输入：点顶栏语言按钮切英文
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('#runsView').getByText('No scheduled tasks yet'), '切英文后空状态标题应被翻译').toBeVisible();
  const enHint = f.page.locator('#runsView .cron-panel .empty-card > p');
  assert.equal(await enHint.textContent(), f_EMPTY_EN,
    '英文提示应与定稿英文逐字一致（现为旧中文提示，代码前后两截都未翻译）');
  assert.equal(/[\u4e00-\u9fff]/.test(await f.page.locator('#runsView .cron-panel .empty-card').textContent()), false,
    '切英文后空状态卡片内不应残留中文');
});
