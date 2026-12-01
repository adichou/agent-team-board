// BUG-20261130-001 定时任务页底部说明应写明「全量测试 + 变异测试」两步：
// 浏览器黑盒用例（lite 链：真实页面 + 生产前后端，环境边界经 litenvi-node 内存卷控制）。
// 入口：顶栏「任务」→「定时任务」页签 → 面板底部灰色说明段；语言经顶栏 #btnLang 切换。
// 覆盖面：中文说明（EXPECT-01）；英文说明随语言切换同步（EXPECT-02）；
// 空状态提示补充变异测试（EXPECT-03，人工已确认「要」）的中英文。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_T0 = '2026-11-20T08:00:00.000Z';

// 修复后底部说明的定稿文字（中文原文即 i18n 词条键）。
// BUG-20261201-004 起定稿改为五行（每行一个话题，段间换行），并改正两处与代码不符的事实：
// 第一步 lint 失败也会提 Bug；第二步「没有真正执行」只把运行记为失败、不提 Bug。
const f_FOOTER_ZH = [
  '任务类型固定为「跑自动化测试（npm test）」，分两步执行，不接受自定义命令。',
  '第一步跑全量测试：先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。',
  '第二步做变异测试：用昨天 0 点的代码核对昨天合入的测试用例；昨天没有条目提交、或提交没改测试文件时跳过这一步。',
  '什么情况会自动提 Bug：第一步 lint 失败，或有用例重跑后仍失败；第二步有用例跑绿（说明用例没有验证到当天合入的实现）。同一用例不会重复提，会追加到之前未完成的 Bug 上。',
  '运行结果怎么算：第一步 lint 失败或有保留失败、或第二步有用例跑绿或没有真正执行，这次运行记为失败；变异测试没做完时也不算通过。',
].join('\n');
const f_FOOTER_EN = [
  'The task type is fixed to "run automated tests (npm test)" and runs in two steps; custom commands are not accepted.',
  'Step 1 runs the full test suite: lint first, then all test files; failed cases are rerun automatically up to twice, rerun passes count as passed, lint failures are not rerun; failures of not-yet-developed items (submitted / accepted / planned) are expected red lights and are not treated as problems.',
  'Step 2 runs mutation checks: test cases merged yesterday are run against the code as of midnight yesterday. This step is skipped when no item commit was made yesterday or those commits changed no test files.',
  'When a Bug is filed automatically: in Step 1, when lint fails or a case still fails after the reruns; in Step 2, when a case passes (the case does not verify the implementation merged that day). The same case is not filed twice; new records are appended to the earlier Bug that is still open.',
  'How the run result is decided: the run counts as failed when Step 1 has a lint failure or retained failures, or when Step 2 has cases that pass or never really ran; when the mutation checks do not finish, the run does not count as passed either.',
].join('\n');

// 空状态提示（EXPECT-03）：整段文字含行内代码 npm test（人工已确认一并补充变异测试）
const f_EMPTY_ZH = '定时任务按 cron 表达式（分 时 日 月 周）到点自动在服务端跑一遍 npm test（先 lint 再全部测试文件），接着做变异测试：用昨天 0 点的代码核对昨天合入的测试用例，用例跑绿的自动提 Bug。结果在顶栏「全局」面板的「定时测试结果」区查看。点「新建定时任务」创建第一条。';
const f_EMPTY_EN = 'Scheduled tasks run npm test (lint first, then all test files) automatically on the server at the cron schedule (minute hour day month weekday), then run mutation checks: test cases merged yesterday are run against the code as of midnight yesterday, and a case that passes leads to a Bug filed automatically. Results appear under "Scheduled test results" in the Global panel. Click "New scheduled task" to create the first one.';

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
 * 单号：BUG-20261130-001（EXPECT-01）。
 * 当前红灯原因（BUG-20261201-004）：底部说明仍是一整段旧文字，提 Bug 条件没单独讲清，五行逐字比对失败。 */
test('SC-CRONFOOT-01 空列表时底部说明写明全量测试与变异测试两步', async function testCronFooterZhListsTwoSteps(t) {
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
 * 单号：BUG-20261130-001（EXPECT-02）。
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
test('SC-CRONFOOT-03 空状态提示补充变异测试说明', async function testCronEmptyHintZhMentionsMutation(t) {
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
