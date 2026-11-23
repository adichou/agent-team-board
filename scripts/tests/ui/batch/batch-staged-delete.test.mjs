import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openDevelop, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_ID = 'REQ-20261001-001';
const f_SHARED = 'agent-team-board/data/shared/board-shared.json';
const f_OWNER = 'mock-agent';

function f_git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout;
}

async function f_startRun(t) {
  const f = await i_openDevelop(t, i_boardData({ git: false, items: [i_item(1, { status: 'planned' })],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/${f_SHARED}`, '{"v":1}\n');
    },
    setup() {
      f_git(['init', '-b', 'dev']);
      f_git(['add', '-A', '--', '.']);
      f_git(['commit', '-q', '-m', '初始化']);
    },
  }));
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchDrawer'), "检查当前操作结果：f.page.locator('#batchDrawer')").toContainText('待启动');
  const next = JSON.parse(await f_mockAgent.call(['batch', 'next', '--by', f_OWNER, '--json']));
  assert.equal(next.itemId, f_ID, '模拟 Agent 应领取页面启动的任务');
  await f_mockAgent.call(['claim', f_ID, '--by', f_OWNER]);
  liteFs.appendFileSync(`${i_BOARD_ROOT}/data/requirements/${f_ID}/README.md`, '\n实施补充\n');
  f_git(['rm', '-q', '--', f_SHARED]);
  assert.match(f_git(['status', '--porcelain']), /D  agent-team-board\/data\/shared\/board-shared\.json/, '共享路径应已暂存删除');
  await f_mockAgent.call(['report', f_ID, '--summary', '实施完成', '--by', f_OWNER, '--run', next.runId]);
  return { f, runId: next.runId };
}

/**
 * 场景：页面启动任务，模拟 Agent 收口包含已整体暂存删除的共享文件。
 * 输入：【文件】共享文件已跟踪；【Git】模拟 Agent 暂存删除；【界面】启动 AI 开发。
 * 预期：自动提交成功，提交快照包含删除，页面无待人工确认。
 * 单号：BUG-20260917-002；REQ-20261031-004。
 */
test('B1 已暂存删除的共享文件随自动收口提交', async function test_B1_已暂存删除的共享文件随自动收口提交(t) {
  // 输入：【文件】共享文件已跟踪；【Git】模拟 Agent 暂存删除；【界面】启动 AI 开发。
  const { f, runId } = await f_startRun(t);
  const receipt = JSON.parse(await f_mockAgent.call(['run', 'receipt', runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']));
  assert.equal(receipt.autoCommit.status, 'committed', '收口应成功');
  assert.equal(receipt.autoCommit.commits.length, 1, '应产生一个收口提交');
  assert.match(f_git(['diff-tree', '--no-commit-id', '--name-only', '-r', receipt.autoCommit.commits[0]]), /board-shared\.json/, '收口提交应包含共享路径的变化');
  assert.doesNotMatch(f_git(['ls-tree', '--name-only', '-r', 'HEAD']), /board-shared\.json/, '提交快照不应再含共享文件');
  assert.doesNotMatch(f_git(['status', '--porcelain']), /board-shared\.json/, '提交后删除不应仍处于工作区');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), "B1 已暂存删除的共享文件随自动收口提交：f.page.locator('#batchDrawer')").toBeVisible();
  await expect(f.page.locator('[data-confirm-card]'), "B1 已暂存删除的共享文件随自动收口提交：f.page.locator('[data-confirm-card]')").toHaveCount(0);
});

/**
 * 场景：自动收口遇到 Git 索引锁后，用户在页面排除共享删除并确认补交。
 * 输入：【Git】共享路径已暂存删除，收口 add 持续返回 index.lock；【界面】查看错误并选择排除。
 * 预期：失败如实挂起且无新增提交；解除故障后补交一次，排除的删除仍保留。
 * 单号：BUG-20260917-002；REQ-20261031-004。
 */
test('B2 索引锁失败后排除共享路径并补交', async function test_B2_索引锁失败后排除共享路径并补交(t) {
  // 输入：【Git】共享路径已暂存删除，收口 add 持续返回 index.lock；【界面】查看错误并选择排除。
  const { f, runId } = await f_startRun(t);
  const before = f_git(['rev-list', '--count', 'HEAD']).trim();
  const removeFault = mgr.command('git').t_inject({ subcommand: 'add', exit: 128, stderr: 'fatal: index.lock: File exists\n' });
  let receipt;
  try {
    receipt = JSON.parse(await f_mockAgent.call(['run', 'receipt', runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']));
  } finally { removeFault(); }
  assert.equal(receipt.autoCommit.status, 'failed', '索引锁应使自动收口失败');
  assert.equal(f_git(['rev-list', '--count', 'HEAD']).trim(), before, '失败时不得新增提交');
  await expect(f.page.locator(`[data-confirm-card="${f_ID}"]`), "B2 索引锁失败后排除共享路径并补交：f.page.locator(`[data-confirm-card=\"${f_ID}\"]`)").toBeVisible({ timeout: 15000 });
  const check = await f_mockAgent.json(['batch', 'check']);
  assert.equal(check.nextAction, 'stop', '自动提交失败后核对不得继续派发');
  assert.match(check.notice, /待人工确认/, '核对应说明需要人工确认');
  const next = await f_mockAgent.run(['batch', 'next', '--by', f_OWNER]);
  assert.notEqual(next.code, 0, '未确认前不能领取');
  await f.page.locator(`[data-confirm-panel="${f_ID}"]`).click();
  await expect(f.page.locator('#confirmForm'), "B2 索引锁失败后排除共享路径并补交：f.page.locator('#confirmForm')").toBeVisible();
  await expect(f.page.locator('.confirm-err-summary'), "B2 索引锁失败后排除共享路径并补交：f.page.locator('.confirm-err-summary')").toBeVisible();
  await f.page.locator('.confirm-err-full summary').click();
  await expect(f.page.locator('.confirm-err-full pre'), "B2 索引锁失败后排除共享路径并补交：f.page.locator('.confirm-err-full pre')").toContainText('index.lock');
  await f.page.locator(`[data-confirm-attr="${f_SHARED}"]`).selectOption('exclude');
  await f.page.locator('#confirmContinueBtn').click();
  await expect(f.page.locator(`[data-confirm-card="${f_ID}"]`), "B2 索引锁失败后排除共享路径并补交：f.page.locator(`[data-confirm-card=\"${f_ID}\"]`)").toHaveCount(0, { timeout: 20000 });
  assert.equal(Number(f_git(['rev-list', '--count', 'HEAD']).trim()), Number(before) + 1, '补交应恰好产生一个提交');
  assert.match(f_git(['status', '--porcelain']), /D  agent-team-board\/data\/shared\/board-shared\.json/, '排除的共享删除应留在工作区');
  assert.match(f_git(['ls-tree', '--name-only', '-r', 'HEAD']), /board-shared\.json/, '排除的文件应仍在提交快照中');
});

/**
 * 场景：自动收口提交失败后，用户在页面将已暂存删除的共享文件计入补交。
 * 输入：【Git】共享路径已暂存删除，收口 commit 注入失败；【界面】选择计入并确认继续。
 * 预期：故障解除后补交一次，提交快照收录删除，挂起消失。
 * 单号：BUG-20260917-002；REQ-20261031-004。
 */
test('B3 提交失败后计入共享删除并补交', async function test_B3_提交失败后计入共享删除并补交(t) {
  // 输入：【Git】共享路径已暂存删除，收口 commit 注入失败；【界面】选择计入并确认继续。
  const { f, runId } = await f_startRun(t);
  const before = f_git(['rev-list', '--count', 'HEAD']).trim();
  const removeFault = mgr.command('git').t_inject({ subcommand: 'commit', exit: 1, stderr: 'pre-commit failed\n' });
  let receipt;
  try {
    receipt = JSON.parse(await f_mockAgent.call(['run', 'receipt', runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']));
  } finally { removeFault(); }
  assert.equal(receipt.autoCommit.status, 'failed', '提交故障应使自动收口失败');
  assert.equal(f_git(['rev-list', '--count', 'HEAD']).trim(), before, '提交失败时不得新增提交');
  await expect(f.page.locator(`[data-confirm-card="${f_ID}"]`), "B3 提交失败后计入共享删除并补交：f.page.locator(`[data-confirm-card=\"${f_ID}\"]`)").toBeVisible({ timeout: 15000 });
  await f.page.locator(`[data-confirm-panel="${f_ID}"]`).click();
  await expect(f.page.locator('#confirmForm'), "B3 提交失败后计入共享删除并补交：f.page.locator('#confirmForm')").toBeVisible();
  await f.page.locator(`[data-confirm-attr="${f_SHARED}"]`).selectOption('include');
  await f.page.locator('#confirmContinueBtn').click();
  await expect(f.page.locator(`[data-confirm-card="${f_ID}"]`), "B3 提交失败后计入共享删除并补交：f.page.locator(`[data-confirm-card=\"${f_ID}\"]`)").toHaveCount(0, { timeout: 20000 });
  assert.equal(Number(f_git(['rev-list', '--count', 'HEAD']).trim()), Number(before) + 1, '补交应恰好产生一个提交');
  assert.doesNotMatch(f_git(['ls-tree', '--name-only', '-r', 'HEAD']), /board-shared\.json/, '补交快照应收录共享文件删除');
  assert.doesNotMatch(f_git(['status', '--porcelain']), /board-shared\.json/, '补交后共享文件不应仍处于工作区差异');
});
