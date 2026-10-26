import { seedSecondProject, setupSecondProject, SECOND_ROOT } from '../project/project-util.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { openCommands, pickCommand } from './commands-util.mjs';
import { boardData, item } from '../baord-data.mjs';
import { PROJECT_ROOT, clipboard } from '../utils.mjs';

/**
 * 编号：SC-CMD-01
 * 场景：命令目录搜索、空结果与清除。
 * 输入：【文件】空看板。【界面】进入命令，搜索 show，改为不存在的关键词，再清除。
 * 预期：真实目录可筛选；空结果有清除入口；读取不执行命令。
 * 单号：REQ-20261025-001；来源：commands-boundary-completion.mjs
 */
test('SC-CMD-01 命令目录搜索与清除', { timeout: 30_000 }, async t => {
  const f = await openCommands(t);
  await expect(f.page.locator('#commandsView [data-c="show"]')).toBeVisible();
  await f.page.locator('#cmdSearch').fill('show');
  await expect(f.page.locator('#commandsView [data-c="show"]')).toBeVisible();
  await f.page.locator('#cmdSearch').fill('绝不存在的命令');
  await expect(f.page.locator('#cmdClearQ')).toBeVisible();
  await f.page.locator('#cmdClearQ').click();
  await expect(f.page.locator('#cmdSearch')).toHaveValue('');
  await expect(f.page.locator('#commandsView [data-c="show"]')).toBeVisible();
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '目录浏览不执行命令');
});

/**
 * 编号：SC-CMD-02
 * 场景：必填参数校验与真实命令预览。
 * 输入：【文件】需求 REQ-20261001-001。【界面】选 show，输入编号与附加参数 --json。
 * 预期：缺编号时执行禁用；输入后预览包含编号、附加参数和项目；尚无执行请求。
 * 单号：REQ-20261025-001；来源：commands-migration.mjs#requiredArgumentsDoNotRunAndPreviewMatchesPayload
 */
test('SC-CMD-02 必填参数与预览一致', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openCommands(t, boardData({ items: [a] }));
  await pickCommand(f, 'show');
  await expect(f.page.locator('#cmdRun')).toBeDisabled();
  await expect(f.page.locator('#cmdPrev')).toContainText('<ID>');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await f.page.locator('#cmdExtra').fill('--json');
  await expect(f.page.locator('#cmdRun')).toBeEnabled();
  await expect(f.page.locator('#cmdPrev')).toHaveText(`$ atb show ${a.id} --json --dir ${PROJECT_ROOT}`);
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '填写参数不能自动执行');
});

/**
 * 编号：SC-CMD-03
 * 场景：成功执行查询命令，刷新恢复最近记录与参数。
 * 输入：【文件】需求 REQ-20261001-001。【界面】执行 show ID --json，复制输出，刷新后选最近记录。
 * 预期：真实子进程结果成功、请求参数正确，输出可复制；刷新恢复参数且不自动执行。
 * 单号：REQ-20261025-001；来源：commands-migration.mjs#reloadRestoresRecentAndItsArguments
 */
test('SC-CMD-03 执行输出与最近记录刷新恢复', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openCommands(t, boardData({ items: [a] }));
  await pickCommand(f, 'show');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await f.page.locator('#cmdExtra').fill('--json');
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-outwrap')).toContainText('成功 · 退出码 0');
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '执行只下发一次');
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/cli/run')[0].body), { command: 'show', args: [a.id, '--json'] }, '执行参数应与表单预览一致');
  await f.page.locator('#cmdCopyOut').click();
  await expect.poll(() => clipboard(f)).toContain(a.id);
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('#commandsView')).toBeVisible();
    await f.page.locator('#commandsView [aria-label^="最近执行列表"] [data-c="show"]').click();
    await expect(f.page.locator('.cmd-params input').first()).toHaveValue(a.id);
    await expect(f.page.locator('#cmdExtra')).toHaveValue('--json');
  }
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '恢复记录不能再次执行');
});

/**
 * 编号：SC-CMD-04
 * 场景：读取命令清单失败后重试。
 * 输入：【文件】空看板；目录 GET 一次 503「目录暂不可读」。【界面】进入全部命令并点击重试。
 * 预期：显示明确错误；重试从真实后端加载目录，没有命令执行。
 * 单号：REQ-20261025-001；来源：commands-boundary-completion.mjs
 */
test('SC-CMD-04 目录失败重试', { timeout: 30_000 }, async t => {
  const f = await openCommands(t, { faults: [{ method: 'GET', path: '/api/cli/commands', status: 503, body: { error: '目录暂不可读' }, once: true }] });
  await expect(f.page.locator('#commandsView')).toContainText('目录暂不可读');
  await f.page.locator('#cmdRetryList').click();
  await expect(f.page.locator('#commandsView [data-c="show"]')).toBeVisible();
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '重试目录不能执行命令');
});

/**
 * 编号：SC-CMD-05
 * 场景：执行记录丢失不能显示成功或计入最近记录。
 * 输入：【文件】一个需求；run-status 一次返回 404「记录丢失」。【界面】执行 show 后查看结果与最近列表。
 * 预期：结果未知而非成功；不新增最近记录，执行按钮恢复可用。
 * 单号：REQ-20261025-001；来源：commands-migration.mjs#lostExecutionRecordIsUnknownRatherThanSuccess
 */
test('SC-CMD-05 执行记录丢失显示未知', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openCommands(t, boardData({ items: [a] }));
  await pickCommand(f, 'show');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await f.environment.http.injectFault({ method: 'GET', path: '/api/cli/run-status', status: 404, body: { error: '记录丢失' }, once: true });
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-outwrap')).toContainText('结果未知');
  await expect(f.page.locator('#cmdRun')).toBeEnabled();
  await f.page.locator('#commandsView [data-tab="recent"]').click();
  await expect(f.page.locator('.cmd-recent-empty')).toBeVisible();
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '记录丢失不能自动重发命令');
});

/**
 * 编号：SC-CMD-06
 * 场景：删除命令必须先确认，取消保留参数和条目。
 * 输入：【文件】待接受需求REQ-20261001-001。【界面】选择delete填ID，执行后取消，再执行并确认。
 * 预期：取消零执行且参数不丢；明确确认后只下发一次真实命令。
 * 单号：REQ-20261025-001；来源：commands-migration.mjs#dangerousCommandRequiresExplicitConfirmation
 */
test('SC-CMD-06 危险命令取消与明确确认', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openCommands(t, boardData({ items: [a] }));
  await pickCommand(f, 'delete');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('#cmdConfirmCmd')).toContainText(a.id);
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '危险命令未确认不能执行');
  await f.page.locator('#cmdConfirmNo').click();
  await expect(f.page.locator('.cmd-params input').first()).toHaveValue(a.id);
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '取消确认不能执行');
  await f.page.locator('#cmdRun').click();
  await f.page.locator('#cmdConfirmYes').click();
  await expect(f.page.locator('.cmd-outwrap')).toContainText('成功 · 退出码 0');
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '明确确认只能下发一次');
});

/**
 * 编号：SC-CMD-07
 * 场景：同一命令重复成功去重，失败命令不进入最近记录。
 * 输入：【文件】一个需求。【界面】执行show两次，再将运行查询注入500，执行list。
 * 预期：历史保留两次show但最近只一条；list失败不新增最近记录。
 * 单号：REQ-20261025-001；来源：commands-migration.mjs#sameCommandDeduplicatesAndFailuresDoNotEnterRecent
 */
test('SC-CMD-07 最近去重与失败不入最近', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openCommands(t, boardData({ items: [a] }));
  await pickCommand(f, 'show');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  for (let i = 0; i < 2; i++) {
    await f.page.locator('#cmdRun').click();
    await expect(f.page.locator('.cmd-outwrap')).toContainText('成功 · 退出码 0');
    await expect(f.page.locator('#cmdRun')).toBeEnabled();
  }
  await f.environment.http.injectFault({ method: 'GET', path: '/api/cli/run-status', status: 500, body: { error: '命令查询失败' }, once: true });
  await pickCommand(f, 'list');
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-outwrap')).toContainText('失败');
  await f.page.locator('#commandsView [data-tab="recent"]').click();
  await expect(f.page.locator('[aria-label^="最近执行列表"] [data-c]')).toHaveCount(1);
  await expect(f.page.locator('[aria-label^="最近执行列表"] [data-c="show"]')).toBeVisible();
  assert.equal(f.requests('POST', '/api/cli/run').length, 3, '两次成功和一次失败各执行一次');
});

/**
 * 编号：SC-CMD-08
 * 场景：损坏或非法结构的最近记录不阻断命令页面。
 * 输入：【文件】空看板。【界面】初始浏览器存储依次为损坏JSON、非数组、非法vals结构，刷新命令模块。
 * 预期：回到空最近列表，全部命令可用，不自动执行。
 * 单号：REQ-20261025-001；来源：commands-migration.mjs#corruptStorageIsIgnored
 */
test('SC-CMD-08 损坏最近记录容错', { timeout: 30_000 }, async t => {
  const f = await openCommands(t);
  for (const value of ['{broken', '{"name":"show"}', '[{"name":"show","vals":[],"extra":"","at":"x"}]']) {
    await f.context.addInitScript(({ key, value }) => localStorage.setItem(key, value), { key: `atb.cmd.recents:${PROJECT_ROOT}`, value });
    await f.page.reload();
    await expect(f.page.locator('.cmd-recent-empty')).toBeVisible();
    await f.page.locator('#commandsView [data-tab="all"]').click();
    await expect(f.page.locator('[aria-label="命令列表"] [data-c="show"]')).toBeVisible();
  }
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '坏记录不能触发命令执行');
});

/**
 * 编号：SC-CMD-09
 * 场景：终端专用命令网页禁用，serve显示影响说明。
 * 输入：【文件】空看板。【界面】选择cli status，再选择serve。
 * 预期：cli status只给终端指引且执行禁用；serve给重启/复用说明，不自动启动。
 * 单号：REQ-20261025-001；来源：commands-boundary-completion.mjs#commandListAndEligibilityModel
 */
test('SC-CMD-09 终端命令禁用与serve影响提示', { timeout: 30_000 }, async t => {
  const f = await openCommands(t);
  await pickCommand(f, 'cli status');
  await expect(f.page.locator('.cmd-detail')).toContainText('请在终端执行');
  await expect(f.page.locator('.cmd-detail').getByRole('button', { name: '执行', exact: true })).toBeDisabled();
  await pickCommand(f, 'serve');
  await expect(f.page.locator('.cmd-detail')).toContainText('执行影响');
  await expect(f.page.locator('.cmd-detail')).toContainText('复用现有实例');
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '阅读影响说明不能启动服务');
});

/**
 * 编号：SC-CMD-10
 * 场景：最近命令按当前项目隔离，切回恢复参数。
 * 输入：【文件】主项目需求与空第二项目。【Git】第二工作树。【界面】主项目执行show，切到第二项目，再切回主项目。
 * 预期：第二项目无主项目最近记录，切回恢复show参数，全程只执行一次命令。
 * 单号：REQ-20261025-001；来源：commands-migration.mjs#recentStorageIsProjectScoped
 */
test('SC-CMD-10 最近记录项目隔离与切回', { timeout: 30_000 }, async t => {
  const a = item(1), f = await openCommands(t, boardData({ items: [a], seed: seedSecondProject, setup: setupSecondProject }));
  await pickCommand(f, 'show');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-outwrap')).toContainText('成功 · 退出码 0');
  await f.page.locator('#projectSel').selectOption(SECOND_ROOT);
  await expect(f.page.locator('#commandsView [aria-label^="最近执行列表"] [data-c="show"]')).toHaveCount(0);
  await f.page.locator('#projectSel').selectOption(PROJECT_ROOT);
  await expect(f.page.locator('#commandsView [aria-label^="最近执行列表"] [data-c="show"]')).toHaveCount(1);
  await f.page.locator('#commandsView [aria-label^="最近执行列表"] [data-c="show"]').click();
  await expect(f.page.locator('.cmd-params input').first()).toHaveValue(a.id);
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '切换项目与选择最近记录不能自动执行命令');
});
