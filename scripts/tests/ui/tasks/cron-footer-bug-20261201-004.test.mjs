// BUG-20261201-004 定时任务页脚说明没讲清什么时候会自动提 Bug：
// 浏览器黑盒用例（lite 链：真实页面 + 生产前后端，环境边界经 litenvi-node 内存卷控制）。
// 入口：顶栏「任务」→「定时任务」页签 → 面板底部灰色说明段；语言经顶栏 #btnLang 切换。
// 覆盖面：有任务时中文说明分五行且逐字为定稿（EXPECT-01）；切英文后五行英文逐字为定稿且不残留中文（EXPECT-02）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

const f_TASKS_FILE = `${i_BOARD_ROOT}/runtime/cron/tasks.json`;
const f_T0 = '2026-11-20T08:00:00.000Z';

// 定稿中文：五行，每行一个话题（中文原文即 i18n 词条键）
const f_FOOTER_ZH = [
  '任务类型固定为「跑自动化测试（npm test）」，分两步执行，不接受自定义命令。',
  '第一步跑全量测试：先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。',
  '第二步做变异测试：用昨天 0 点的代码核对昨天合入的测试用例；昨天没有条目提交、或提交没改测试文件时跳过这一步。',
  '什么情况会自动提 Bug：第一步 lint 失败，或有用例重跑后仍失败；第二步有用例跑绿（说明用例没有验证到当天合入的实现）。同一用例不会重复提，会追加到之前未完成的 Bug 上。',
  '运行结果怎么算：第一步 lint 失败或有保留失败、或第二步有用例跑绿或没有真正执行，这次运行记为失败；变异测试没做完时也不算通过。',
].join('\n');

// 定稿英文：五行，顺序与中文一致
const f_FOOTER_EN = [
  'The task type is fixed to "run automated tests (npm test)" and runs in two steps; custom commands are not accepted.',
  'Step 1 runs the full test suite: lint first, then all test files; failed cases are rerun automatically up to twice, rerun passes count as passed, lint failures are not rerun; failures of not-yet-developed items (submitted / accepted / planned) are expected red lights and are not treated as problems.',
  'Step 2 runs mutation checks: test cases merged yesterday are run against the code as of midnight yesterday. This step is skipped when no item commit was made yesterday or those commits changed no test files.',
  'When a Bug is filed automatically: in Step 1, when lint fails or a case still fails after the reruns; in Step 2, when a case passes (the case does not verify the implementation merged that day). The same case is not filed twice; new records are appended to the earlier Bug that is still open.',
  'How the run result is decided: the run counts as failed when Step 1 has a lint failure or retained failures, or when Step 2 has cases that pass or never really ran; when the mutation checks do not finish, the run does not count as passed either.',
].join('\n');

// 任务模块入口：顶栏「任务」页签 →「定时任务」页签
async function f_openCronPanel(f) {
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await expect(f.page.locator('#runsView'), '点「任务」页签后应进入任务模块').toBeVisible();
  await f.page.locator('#runsView [data-bmode="cron"]').click();
}

// 面板底部说明段：面板里唯一一段直接挂在 .cron-panel 下的灰色说明（等它出现 = 任务列表已加载完）
function f_footer(f) {
  return f.page.locator('#runsView .cron-panel > p.muted.small');
}

// 读说明段的可见文本（含换行）
async function f_footerText(f) {
  return (await f_footer(f).innerText()).replace(/\s+$/, '');
}

// 种子：一条已配置并启用的定时任务
function f_seedOneTask(fs) {
  fs.writeFileSync(f_TASKS_FILE, JSON.stringify({
    version: 1,
    tasks: [{ id: 'ct-seed-1', name: '夜间全量测试', cron: '30 2 * * *', enabled: true, createdAt: f_T0, updatedAt: f_T0, lastHandledAt: null }],
  }));
}

/**
 * 场景：已有一条启用的定时任务，进入「定时任务」页签后看面板底部的灰色说明。
 * 输入：【文件】一条启用的定时任务；【界面】顶栏「任务」→「定时任务」页签（中文）。
 * 预期：底部说明是面板里唯一一段灰色说明，分五行且与定稿中文逐行一致；第四行单独讲「什么情况会自动提 Bug」并同时写出第一步 lint 失败、重跑后仍失败与第二步跑绿；第五行单独讲运行结果。任务列表照常显示。
 * 单号：BUG-20261201-004（EXPECT-01）。
 * 当前红灯原因：底部说明仍是一整段旧文字，没有五行，提 Bug 条件没有单独成行，逐行比对失败。 */
test('SC-CRONFOOT2-01 有任务时底部说明分五行讲清提 Bug 条件', async function testCronFooterZhFiveLinesWithTask(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  await f_openCronPanel(f);
  await expect(f.page.locator('#runsView').getByText('夜间全量测试'), '任务列表应显示已配置的任务').toBeVisible();
  const footer = f_footer(f);
  await expect(footer, '面板底部应有灰色说明段').toBeVisible();
  assert.equal(await footer.count(), 1, '面板底部只应有一段灰色说明');
  const text = await f_footerText(f);
  const lines = text.split('\n');
  assert.equal(lines.length, 5, `底部说明应分五行，实际 ${lines.length} 行：${text.slice(0, 120)}`);
  assert.equal(text, f_FOOTER_ZH, '底部说明应与定稿中文逐行逐字一致');
  assert.match(lines[3], /^什么情况会自动提 Bug：/, '第四行应单独讲什么情况会自动提 Bug');
  assert.match(lines[3], /lint 失败/, '第四行应写出第一步 lint 失败会提 Bug');
  assert.match(lines[3], /重跑后仍失败/, '第四行应写出第一步重跑后仍失败会提 Bug');
  assert.match(lines[3], /跑绿/, '第四行应写出第二步跑绿会提 Bug');
  assert.match(lines[4], /^运行结果怎么算：/, '第五行应单独讲运行结果怎么算');
});

/**
 * 场景：已有定时任务、界面切到英文后，面板底部说明同步显示英文。
 * 输入：【文件】一条启用的定时任务；【界面】中文打开 → 进入「定时任务」页签 → 点顶栏语言按钮切英文。
 * 预期：说明段变为五行定稿英文，行数、顺序与中文一致；面板底部不再有以「任务类型固定」开头的中文说明，说明段里没有汉字。
 * 单号：BUG-20261201-004（EXPECT-02）。
 * 当前红灯原因：英文词条仍是一整段旧说明，五行逐行比对失败。 */
test('SC-CRONFOOT2-02 切换英文后底部说明分五行同步更新', async function testCronFooterEnFiveLinesFollowsLanguage(t) {
  const f = await i_openBoard(t, { seed: f_seedOneTask });
  await f_openCronPanel(f);
  await expect(f.page.locator('#runsView').getByText('夜间全量测试'), '任务列表应显示已配置的任务').toBeVisible();
  await expect(f_footer(f), '面板底部应有灰色说明段').toBeVisible();
  assert.equal(await f_footerText(f), f_FOOTER_ZH, '切换语言前应显示五行中文说明');
  // 输入：点顶栏语言按钮切英文
  await f.page.locator('#btnLang').click();
  await expect(f.page.locator('#runsView .cron-panel > p.muted.small').filter({ hasText: /^The task type is fixed/ }),
    '切英文后说明段应被翻译').toBeVisible();
  const text = await f_footerText(f);
  const lines = text.split('\n');
  assert.equal(lines.length, 5, `英文说明应分五行，实际 ${lines.length} 行`);
  assert.equal(text, f_FOOTER_EN, '英文说明应与定稿英文逐行逐字一致');
  assert.equal(await f.page.locator('#runsView .cron-panel > p.muted.small').filter({ hasText: /^任务类型固定/ }).count(), 0,
    '切英文后面板底部不应残留中文说明段');
  assert.equal(/[\u4e00-\u9fff]/.test(text), false, '切英文后说明段里不应残留汉字');
});
