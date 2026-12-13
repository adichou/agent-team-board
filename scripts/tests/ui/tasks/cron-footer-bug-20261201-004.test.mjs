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

// 定稿中文（REQ-20261203-003 SPEC-07 修订：去变异测试，改讲覆盖率与耗时统计；中文原文即 i18n 词条键）
// REQ-20261211-004 SPEC-09 修订：第三行改写为反映例外机制的准确说法（判定规则变化）。
// REQ-20261213-006 SPEC-05 修订：第三行补行覆盖率口径（两指标各自比较、任一下降告警）。
const f_FOOTER_ZH = [
  '任务类型固定为「先静态检查（npm run lint），再跑带覆盖率的全量测试（npm run test:coverage）」，不接受自定义命令。', // REQ-20261209-001 修订
  '全量测试先 lint 再跑全部测试文件；有失败用例时自动重跑，最多两次，重跑后通过的算通过，lint 失败不重跑；尚未开始开发的条目（待接受 / 已接受 / 已计划）的用例失败属预期红灯，不算问题。',
  '全量测试同时统计分支覆盖率、行覆盖率与用例执行耗时：分支覆盖率与行覆盖率各自和本项目最近一次成功且采集到该指标的全量测试比较，比它低就告警；有用例执行超过上限也告警——未登记例外的用例上限为 2 秒，已登记例外（耗时告警块上可登记）的用例按登记的上限判定；没有可比基准或本次未采集到覆盖率时如实说明，不算问题。', // REQ-20261213-006 修订
  '什么情况会自动提 Bug：lint 失败，或有失败用例重跑后仍失败。同一用例不会重复提，会追加到之前未完成的 Bug 上。',
  '运行结果怎么算：lint 失败或有保留失败，这次运行记为失败；之前运行的变异测试记录仍只读保留，可随时查看。',
].join('\n');

// 定稿英文：五行，顺序与中文一致（REQ-20261203-003 SPEC-07 修订；REQ-20261211-004 SPEC-09 修订第三行；REQ-20261213-006 SPEC-05 修订第三行）
const f_FOOTER_EN = [
  'The task type is fixed to "lint first (npm run lint), then run the coverage-enabled full test suite (npm run test:coverage)"; custom commands are not accepted.', // REQ-20261209-001
  'The full run lints first, then runs all test files; failed cases are rerun automatically up to twice, rerun passes count as passed, lint failures are not rerun; failures of not-yet-developed items (submitted / accepted / planned) are expected red lights and are not treated as problems.',
  'The full run also tracks branch coverage, line coverage and per-case durations: branch coverage and line coverage are each compared with the most recent successful full run of the same project that collected that metric, and an alert is raised when either drops; a case that takes longer than its limit also raises an alert — the limit is 2 seconds for cases without a registered exception, and cases with a registered exception (register on the slow-case alert block) are judged by the registered limit; when there is no comparable baseline or this run collected no coverage, the panel says so plainly and it is not treated as a problem.', // REQ-20261213-006 修订
  'When a Bug is filed automatically: when lint fails, or when a case still fails after the reruns. The same case is not filed twice; new records are appended to the earlier Bug that is still open.',
  'How the run result is decided: the run counts as failed when lint fails or there are retained failures; mutation test records from earlier runs stay available read-only.',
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
 * 预期：底部说明是面板里唯一一段灰色说明，分五行且与定稿中文逐行一致；第四行单独讲「什么情况会自动提 Bug」并写出 lint 失败与重跑后仍失败；第三行讲覆盖率与耗时统计；第五行单独讲运行结果。任务列表照常显示。
 * 单号：BUG-20261201-004（EXPECT-01）。
 * 修订（REQ-20261203-003 SPEC-07）：定稿改为去变异测试、讲覆盖率与耗时统计的五行文案。
 * 当前红灯原因（REQ-20261203-003）：底部说明仍含变异测试旧文案，与新定稿逐字比对失败。 */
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
  assert.match(lines[3], /lint 失败/, '第四行应写出 lint 失败会提 Bug');
  assert.match(lines[3], /重跑后仍失败/, '第四行应写出重跑后仍失败会提 Bug');
  assert.match(lines[2], /分支覆盖率/, '第三行应写出分支覆盖率统计口径');
  assert.match(lines[2], /2 秒/, '第三行应写明用例耗时告警口径');
  assert.match(lines[4], /^运行结果怎么算：/, '第五行应单独讲运行结果怎么算');
  assert.match(lines[4], /只读保留/, '第五行应写明历史变异记录只读保留');
});

/**
 * 场景：已有定时任务、界面切到英文后，面板底部说明同步显示英文。
 * 输入：【文件】一条启用的定时任务；【界面】中文打开 → 进入「定时任务」页签 → 点顶栏语言按钮切英文。
 * 预期：说明段变为五行定稿英文，行数、顺序与中文一致；面板底部不再有以「任务类型固定」开头的中文说明，说明段里没有汉字。
 * 单号：BUG-20261201-004（EXPECT-02）。
 * 修订（REQ-20261203-003 SPEC-07）：英文定稿同步去变异测试。
 * 当前红灯原因（REQ-20261203-003）：英文词条仍含变异测试旧文案，逐字比对失败。 */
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
