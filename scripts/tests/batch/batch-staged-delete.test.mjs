import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMockAgent } from '../mock-agent.mjs';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { openDevelop, boardData, item, PROJECT_ROOT, BOARD_ROOT } from './batch-util.mjs';

const mockAgent = createMockAgent({ projectRoot: PROJECT_ROOT });
const ID = 'REQ-20261001-001';
const SHARED = 'agent-team-board/data/shared/board-shared.json';
const OWNER = 'mock-agent';

function git(args) {
  const result = liteChildProcess.spawnSync('git', args, { cwd: PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(result.status, 0, `git ${args.join(' ')} 应成功：${result.stderr}`);
  return result.stdout;
}

async function startRun(t) {
  const f = await openDevelop(t, boardData({ git: false, items: [item(1, { status: 'planned' })],
    seed(fs) {
      fs.writeFileSync(`${PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
      fs.writeFileSync(`${PROJECT_ROOT}/${SHARED}`, '{"v":1}\n');
    },
    setup() {
      git(['init', '-b', 'dev']);
      git(['add', '-A', '--', '.']);
      git(['commit', '-q', '-m', '初始化']);
    },
  }));
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchDrawer')).toContainText('待启动');
  const next = JSON.parse(await mockAgent.call(['batch', 'next', '--by', OWNER, '--json']));
  assert.equal(next.itemId, ID, '模拟 Agent 应领取页面启动的任务');
  await mockAgent.call(['claim', ID, '--by', OWNER]);
  liteFs.appendFileSync(`${BOARD_ROOT}/data/requirements/${ID}/README.md`, '\n实施补充\n');
  git(['rm', '-q', '--', SHARED]);
  assert.match(git(['status', '--porcelain']), /D  agent-team-board\/data\/shared\/board-shared\.json/, '共享路径应已暂存删除');
  await mockAgent.call(['report', ID, '--summary', '实施完成', '--by', OWNER, '--run', next.runId]);
  return { f, runId: next.runId };
}

/**
 * 场景：页面启动任务，模拟 Agent 收口包含已整体暂存删除的共享文件。
 * 输入：【文件】共享文件已跟踪；【Git】模拟 Agent 暂存删除；【界面】启动 AI 开发。
 * 预期：自动提交成功，提交快照包含删除，页面无待人工确认。
 * 单号：BUG-20260917-002；REQ-20261031-004。
 */
test('B1 已暂存删除的共享文件随自动收口提交', async t => {
  // 输入：【文件】共享文件已跟踪；【Git】模拟 Agent 暂存删除；【界面】启动 AI 开发。
  const { f, runId } = await startRun(t);
  const receipt = JSON.parse(await mockAgent.call(['run', 'receipt', runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']));
  assert.equal(receipt.autoCommit.status, 'committed', '收口应成功');
  assert.equal(receipt.autoCommit.commits.length, 1, '应产生一个收口提交');
  assert.match(git(['diff-tree', '--no-commit-id', '--name-only', '-r', receipt.autoCommit.commits[0]]), /board-shared\.json/, '收口提交应包含共享路径的变化');
  assert.doesNotMatch(git(['ls-tree', '--name-only', '-r', 'HEAD']), /board-shared\.json/, '提交快照不应再含共享文件');
  assert.doesNotMatch(git(['status', '--porcelain']), /board-shared\.json/, '提交后删除不应仍处于工作区');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer')).toBeVisible();
  await expect(f.page.locator('[data-confirm-card]')).toHaveCount(0);
});

/**
 * 场景：自动收口遇到 Git 索引锁后，用户在页面排除共享删除并确认补交。
 * 输入：【Git】共享路径已暂存删除，收口 add 持续返回 index.lock；【界面】查看错误并选择排除。
 * 预期：失败如实挂起且无新增提交；解除故障后补交一次，排除的删除仍保留。
 * 单号：BUG-20260917-002；REQ-20261031-004。
 */
test('B2 索引锁失败后排除共享路径并补交', async t => {
  // 输入：【Git】共享路径已暂存删除，收口 add 持续返回 index.lock；【界面】查看错误并选择排除。
  const { f, runId } = await startRun(t);
  const before = git(['rev-list', '--count', 'HEAD']).trim();
  const removeFault = mgr.command('git').t_inject({ subcommand: 'add', exit: 128, stderr: 'fatal: index.lock: File exists\n' });
  let receipt;
  try {
    receipt = JSON.parse(await mockAgent.call(['run', 'receipt', runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']));
  } finally { removeFault(); }
  assert.equal(receipt.autoCommit.status, 'failed', '索引锁应使自动收口失败');
  assert.equal(git(['rev-list', '--count', 'HEAD']).trim(), before, '失败时不得新增提交');
  await expect(f.page.locator(`[data-confirm-card="${ID}"]`)).toBeVisible({ timeout: 15000 });
  const check = await mockAgent.json(['batch', 'check']);
  assert.equal(check.nextAction, 'stop', '自动提交失败后核对不得继续派发');
  assert.match(check.notice, /待人工确认/, '核对应说明需要人工确认');
  const next = await mockAgent.run(['batch', 'next', '--by', OWNER]);
  assert.notEqual(next.code, 0, '未确认前不能领取');
  await f.page.locator(`[data-confirm-panel="${ID}"]`).click();
  await expect(f.page.locator('#confirmForm')).toBeVisible();
  await expect(f.page.locator('.confirm-err-summary')).toBeVisible();
  await f.page.locator('.confirm-err-full summary').click();
  await expect(f.page.locator('.confirm-err-full pre')).toContainText('index.lock');
  await f.page.locator(`[data-confirm-attr="${SHARED}"]`).selectOption('exclude');
  await f.page.locator('#confirmContinueBtn').click();
  await expect(f.page.locator(`[data-confirm-card="${ID}"]`)).toHaveCount(0, { timeout: 20000 });
  assert.equal(Number(git(['rev-list', '--count', 'HEAD']).trim()), Number(before) + 1, '补交应恰好产生一个提交');
  assert.match(git(['status', '--porcelain']), /D  agent-team-board\/data\/shared\/board-shared\.json/, '排除的共享删除应留在工作区');
  assert.match(git(['ls-tree', '--name-only', '-r', 'HEAD']), /board-shared\.json/, '排除的文件应仍在提交快照中');
});

/**
 * 场景：自动收口提交失败后，用户在页面将已暂存删除的共享文件计入补交。
 * 输入：【Git】共享路径已暂存删除，收口 commit 注入失败；【界面】选择计入并确认继续。
 * 预期：故障解除后补交一次，提交快照收录删除，挂起消失。
 * 单号：BUG-20260917-002；REQ-20261031-004。
 */
test('B3 提交失败后计入共享删除并补交', async t => {
  // 输入：【Git】共享路径已暂存删除，收口 commit 注入失败；【界面】选择计入并确认继续。
  const { f, runId } = await startRun(t);
  const before = git(['rev-list', '--count', 'HEAD']).trim();
  const removeFault = mgr.command('git').t_inject({ subcommand: 'commit', exit: 1, stderr: 'pre-commit failed\n' });
  let receipt;
  try {
    receipt = JSON.parse(await mockAgent.call(['run', 'receipt', runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']));
  } finally { removeFault(); }
  assert.equal(receipt.autoCommit.status, 'failed', '提交故障应使自动收口失败');
  assert.equal(git(['rev-list', '--count', 'HEAD']).trim(), before, '提交失败时不得新增提交');
  await expect(f.page.locator(`[data-confirm-card="${ID}"]`)).toBeVisible({ timeout: 15000 });
  await f.page.locator(`[data-confirm-panel="${ID}"]`).click();
  await expect(f.page.locator('#confirmForm')).toBeVisible();
  await f.page.locator(`[data-confirm-attr="${SHARED}"]`).selectOption('include');
  await f.page.locator('#confirmContinueBtn').click();
  await expect(f.page.locator(`[data-confirm-card="${ID}"]`)).toHaveCount(0, { timeout: 20000 });
  assert.equal(Number(git(['rev-list', '--count', 'HEAD']).trim()), Number(before) + 1, '补交应恰好产生一个提交');
  assert.doesNotMatch(git(['ls-tree', '--name-only', '-r', 'HEAD']), /board-shared\.json/, '补交快照应收录共享文件删除');
  assert.doesNotMatch(git(['status', '--porcelain']), /board-shared\.json/, '补交后共享文件不应仍处于工作区差异');
});
