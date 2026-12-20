// BUG-20261129-008 看板条目详情的「在当前 dev 上重新复验」入口：合回后复验失败、dev 上已有修复提交时，
// 「已合回，收口待处理」提示条多一个按钮，点击先弹确认框列出原合回提交与本次要验证的提交，确认后服务端
// 在当前提交上重新复验并通过，提示条消失、工作区记录清理、测试报告复验节记录当前提交。
// 看板服务经 i_openReqBoard 启动真实 atb serve 并导航首页；认领与上报经模拟 Agent 走真实 CLI，
// 复验用例进程的结果只在外部命令边界控制，页面只做人工的真实点击，不造状态。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openReqBoard, i_boardData, i_item, i_itemDirectory, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_SEL, i_lane, i_openItem } from '../../lib/req-selectors.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'reverify-dev';
const f_CASE_REL = 'scripts/tests/bin/example.test.mjs';
const f_WORKTREE_HINT = '认领后 atb show --json 应给出工作区路径（REQ-20261125-005 SPEC-01）';
const f_confirmBox = (f) => f.page.locator('.confirm-wrap .confirm-box');

// 私有：条目的工作区记录文件（运行数据，看板目录 runtime 下）。
const f_recordFile = (id) => `${i_BOARD_ROOT}/runtime/workspaces/${id}.json`;

/**
 * 场景：SC-08 看板条目详情经「在当前 dev 上重新复验」选定当前提交，复验通过后收口。
 * 输入：【命令】认领、登记用例、上报（主工作区首次复验失败）；【Git】dev 上提交修复；
 *       【界面】打开条目详情，点「在当前 dev 上重新复验」，在确认框点「开始复验」。
 * 预期：提示条出现新按钮；确认框列出原合回提交与本次要验证的提交（7 位短号）；确认后提示已在当前 dev 上
 *       复验通过，提示条消失，工作区记录与目录清理，修复提交没有被回退，已提交的测试报告复验节记录当前提交。
 * 单号：BUG-20261129-008。
 */
test('SC-08 看板详情经「在当前 dev 上重新复验」选定当前提交并完成收口', async function testBoardReverifyOnCurrentDev(t) {
  const a = i_item(1, { status: 'planned' });
  const f = await i_openReqBoard(t, i_boardData({ items: [a] }));
  const itemRel = path.relative(i_PROJECT_ROOT, i_itemDirectory(a));
  // 输入：认领、登记用例、上报；主工作区首次复验失败
  await f_agent.call(['claim', a.id, '--by', f_OWNER]);
  const worktree = (await f_agent.json(['show', a.id])).worktree;
  assert.equal(typeof worktree?.path, 'string', f_WORKTREE_HINT);
  liteFs.mkdirSync(path.dirname(path.join(worktree.path, f_CASE_REL)), { recursive: true });
  liteFs.mkdirSync(path.join(worktree.path, 'src'), { recursive: true });
  liteFs.writeFileSync(path.join(worktree.path, 'src/fix.js'), 'export const fix = 1;\n');
  liteFs.writeFileSync(path.join(worktree.path, f_CASE_REL), "import { test } from 'node:test';\ntest('验证示例', function testExample() {});\n");
  liteFs.writeFileSync(path.join(worktree.path, itemRel, 'test-cases.md'),
    '# 测试用例\n\n```code-ref-js\n' + JSON.stringify({ path: f_CASE_REL, method: 'testExample' }) + '\n```\n');
  let mainRuns = 0;
  t.after(() => mgr.command('node').t_onRun(null));
  mgr.command('node').t_onRun((call) => {
    if (!call.argv.includes('--test') || !call.argv.some((arg) => arg.endsWith(f_CASE_REL))) return undefined;
    const inMain = call.options.cwd === i_PROJECT_ROOT;
    const failed = inMain && mainRuns++ === 0;
    return { status: failed ? 1 : 0, stdout: (failed ? 'not ok' : 'ok') + ' 1 - 验证示例\n', stderr: '' };
  });
  const first = await f_agent.run(['report', a.id, '--summary', '开发自测通过', '--by', f_OWNER]);
  assert.match(first.out + first.err, /复验[^\n]*(失败|未通过)/, `首次收口应反馈主工作区复验失败：${first.out}${first.err}`);
  const record = JSON.parse(liteFs.readFileSync(f_recordFile(a.id), 'utf8'));
  const mergedTip = record.cleanup.mergedTip;

  // 输入：dev 上提交一笔修复
  liteFs.writeFileSync(path.join(i_PROJECT_ROOT, 'src/fix.js'), 'export const fix = 2;\n');
  f.environment.git.i_run(['add', '--', 'src/fix.js']);
  f.environment.git.i_run(['commit', '-m', `fix: 修复复验发现的问题 ${a.id}`]);
  const current = f.environment.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
  assert.notEqual(current, mergedTip, '前置：修复提交后当前提交应不同于合回提交');

  // 输入：切到「待确认」，打开条目详情，读提示条
  await i_lane(f, 'merged'); // REQ-20261215-003：上报收口合回落账后条目自动置为已合入，在已合入档
  await i_openItem(f, a.id);
  const notice = f.page.locator('#drawer .wt-notice');
  await notice.waitFor({ state: 'visible' });
  assert.match(await notice.innerText(), /已合回，收口待处理/, '详情提示条应说明已合回、收口待处理');
  const button = notice.getByRole('button', { name: '在当前 dev 上重新复验' });
  // 预期 1：提示条里有「在当前 dev 上重新复验」按钮，且请求尚未发出
  assert.equal(await button.count(), 1, 'dev 已前进时提示条应提供「在当前 dev 上重新复验」按钮');
  assert.equal(await notice.getByRole('button', { name: '重试收口' }).count(), 1, '原有的「重试收口」应保留');
  assert.equal(f.requests('POST', `/api/item/${a.id}/worktree-cleanup`).length, 0, '只读查看详情不应发起复验');

  // 输入：点新按钮，读确认框
  await button.click();
  await f_confirmBox(f).waitFor({ state: 'visible' });
  const box = await f_confirmBox(f).innerText();
  // 预期 2：确认框列出原合回提交与本次要验证的提交
  assert.ok(box.includes('在当前 dev 上重新复验'), `确认框标题应说明要在当前 dev 上重新复验：${box}`);
  assert.ok(box.includes(mergedTip.slice(0, 7)), `确认框应显示原合回提交：${box}`);
  assert.ok(box.includes(current.slice(0, 7)), `确认框应显示本次要验证的提交：${box}`);
  assert.ok(box.includes('作废'), `确认框应说明复验期间 dev 再次前进时结果作废：${box}`);
  assert.equal(f.requests('POST', `/api/item/${a.id}/worktree-cleanup`).length, 0, '确认前不应发起复验');

  // 输入：确认
  await f_confirmBox(f).locator('.modal-foot button', { hasText: '开始复验' }).click();
  await expect.poll(() => liteFs.existsSync(f_recordFile(a.id)), { timeout: 20_000, message: '复验通过后工作区记录应被清理' }).toBe(false);

  // 预期 3：请求带 atCurrent，页面提示成功，提示条消失
  const sent = f.requests('POST', `/api/item/${a.id}/worktree-cleanup`);
  assert.equal(sent.length, 1, '确认后应只发起一次复验请求');
  assert.equal(JSON.parse(sent[0].body).atCurrent, true, '复验请求应声明在当前版本上复验');
  await expect(f.page.locator(i_SEL.toast), '应提示已在当前 dev 上复验通过').toContainText('已在当前 dev 上重新复验通过');
  await expect(notice, '收口完成后提示条应消失').toHaveCount(0);
  assert.equal(liteFs.existsSync(worktree.path), false, '复验通过后工作区目录应删除');
  assert.equal(f.environment.git.i_run(['merge-base', '--is-ancestor', current, 'HEAD']).status, 0, '修复提交不得被回退');
  const report = f.environment.git.i_run(['show', `HEAD:${itemRel}/test-report.md`]).stdout;
  const section = report.slice(report.indexOf('合回后复验'));
  assert.ok(section.includes(current), '已提交的测试报告复验节应记录当前提交号');
  assert.doesNotMatch(section, /复验失败/, '复验通过后报告的复验节不应带失败记录');
});