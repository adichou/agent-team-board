import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openDevelop, i_boardData, i_item, i_PROJECT_ROOT,  } from '../../lib/batch-util.mjs';

const f_mockAgent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_ID = 'REQ-20261001-001';
const f_OWNER = 'mock-agent';

function f_git(args) {
  return liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
}

/**
 * 场景：用户查看真实收口产生的待确认卡片，轮询扫描与模拟 Agent 的 Git 写入重叠。
 * 输入：【文件】已跟踪文件和新文件；【Git】收口时注入一次 add 失败；【界面】启动任务并打开待确认；
 * 【Agent】领取、认领、修改、上报、交回执；在页面扫描检查点执行 git add。
 * 预期：只读扫描关闭可选锁，重叠写入成功；外部锁存在时读取结果不变，释放后可提交并刷新计数。
 * 单号：BUG-20260918-001；REQ-20261031-004。
 */
test('页面扫描与 Agent 暂存重叠时不竞争索引锁', async function test_页面扫描与_Agent_暂存重叠时不竞争索引锁(t) {
  // 输入：【文件】已跟踪文件和新文件；【Git】收口时注入一次 add 失败；【界面】启动任务并打开待确认；  【Agent】领取、认领、修改、上报、交回执；在页面扫描检查点执行 git add。
  const f = await i_openDevelop(t, i_boardData({ git: false, items: [i_item(1, { status: 'planned' })],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
      fs.mkdirSync(`${i_PROJECT_ROOT}/src`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/src/tracked.js`, '初始\n');
    },
    setup() {
      for (const args of [['init', '-b', 'dev'], ['add', '-A', '--', '.'], ['commit', '-q', '-m', '初始化']]) {
        const result = f_git(args);
        assert.equal(result.status, 0, `准备 Git 基线应成功：${result.stderr}`);
      }
    },
  }));
  await f.page.locator('#devStart').click();
  await expect(f.page.locator('#batchDrawer'), "页面扫描与 Agent 暂存重叠时不竞争索引锁：f.page.locator('#batchDrawer')").toContainText('待启动');
  const run = JSON.parse(await f_mockAgent.call(['batch', 'next', '--by', f_OWNER, '--json']));
  assert.equal(run.itemId, f_ID, '模拟 Agent 应领取页面启动的任务');
  await f_mockAgent.call(['claim', f_ID, '--by', f_OWNER]);
  liteFs.appendFileSync(`${i_PROJECT_ROOT}/src/tracked.js`, '实施修改\n');
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/src/new.js`, '新增文件\n');
  await f_mockAgent.call(['report', f_ID, '--summary', '实施完成', '--by', f_OWNER, '--run', run.runId]);
  const fail = mgr.command('git').t_inject({ subcommand: 'add', exit: 128, stderr: 'fatal: index.lock: File exists\n' });
  let receipt;
  try {
    receipt = JSON.parse(await f_mockAgent.call(['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md', '--json']));
  } finally { fail(); }
  assert.equal(receipt.autoCommit.status, 'failed', '写入故障应真实产生待确认');
  const card = f.page.locator(`[data-confirm-card="${f_ID}"]`);
  await expect(card, "页面扫描与 Agent 暂存重叠时不竞争索引锁：card").toBeVisible({ timeout: 15000 });
  await expect(card.locator('.confirm-counts'), "页面扫描与 Agent 暂存重叠时不竞争索引锁：card.locator('.confirm-counts')").toContainText('待提交：');
  const counts = await card.locator('.confirm-counts').innerText();
  assert.doesNotMatch(counts, /待核对/, '初始扫描应成功');

  let overlap;
  const removeScan = mgr.command('git').t_inject({ checkpoint: 'status-scan', once: true, onHit(event) {
    overlap = { event, write: f_git(['add', '--', 'src/new.js']) };
  } });
  try {
    await f.page.locator(`[data-confirm-panel="${f_ID}"]`).click();
    await expect(f.page.locator('#confirmForm'), "页面扫描与 Agent 暂存重叠时不竞争索引锁：f.page.locator('#confirmForm')").toBeVisible();
    await expect.poll(() => Boolean(overlap), { timeout: 15000 , message: "页面扫描与 Agent 暂存重叠时不竞争索引锁：() => Boolean(overlap)"}).toBe(true);
  } finally { removeScan(); }
  assert.equal(overlap.event.root, i_PROJECT_ROOT, '扫描应属于当前项目');
  assert.equal(overlap.event.optionalLocks, false, '页面只读扫描应关闭可选锁');
  assert.equal(overlap.event.lockAcquired, false, '扫描期间不得持有索引锁');
  assert.equal(overlap.write.status, 0, `扫描期间暂存应成功：${overlap.write.stderr}`);
  assert.match(f_git(['status', '--porcelain']).stdout, /A  src\/new\.js/, '重叠写入应实际更新暂存区');
  await expect(f.page.locator('#confirmForm'), "页面扫描与 Agent 暂存重叠时不竞争索引锁：f.page.locator('#confirmForm')").toContainText('src/tracked.js');
  await expect(f.page.locator('#confirmForm'), "页面扫描与 Agent 暂存重叠时不竞争索引锁：f.page.locator('#confirmForm')").toContainText('src/new.js');
  await expect(card.locator('.confirm-counts'), "页面扫描与 Agent 暂存重叠时不竞争索引锁：card.locator('.confirm-counts')").toHaveText(counts);

  const lockPath = `${i_PROJECT_ROOT}/.git/index.lock`;
  const lock = liteFs.openSync(lockPath, 'wx');
  liteFs.writeFileSync(lock, '模拟并发写入持锁');
  let scanWhileLocked;
  const removeLockedScan = mgr.command('git').t_inject({ checkpoint: 'status-scan', once: true, onHit(event) {
    scanWhileLocked = { event, write: f_git(['add', '--', 'src/tracked.js']) };
  } });
  try {
    await f.page.reload();
    await expect(card, "页面扫描与 Agent 暂存重叠时不竞争索引锁：card").toBeVisible({ timeout: 15000 });
    await expect.poll(() => Boolean(scanWhileLocked), { timeout: 15000 , message: "页面扫描与 Agent 暂存重叠时不竞争索引锁：() => Boolean(scanWhileLocked)"}).toBe(true);
    await expect(card.locator('.confirm-counts'), "页面扫描与 Agent 暂存重叠时不竞争索引锁：card.locator('.confirm-counts')").toHaveText(counts);
    assert.equal(scanWhileLocked.event.optionalLocks, false, '持锁时页面扫描仍应关闭可选锁');
    assert.equal(scanWhileLocked.event.lockAcquired, false, '页面扫描不得取得外部持有的锁');
    assert.equal(scanWhileLocked.write.status, 128, '外部锁确实应阻止另一写入');
    assert.match(scanWhileLocked.write.stderr, /index\.lock.*File exists/, '写入失败应体现锁冲突');
    assert.equal(liteFs.readFileSync(lockPath, 'utf8'), '模拟并发写入持锁', '扫描不得修改外部锁');
  } finally {
    removeLockedScan();
    liteFs.closeSync(lock);
    liteFs.unlinkSync(lockPath);
  }
  const resumed = f_git(['add', '--', 'src/tracked.js']);
  assert.equal(resumed.status, 0, `外部写锁释放后应可暂存：${resumed.stderr}`);
  const commit = f_git(['commit', '-m', '模拟 Agent 提交']);
  assert.equal(commit.status, 0, `模拟 Agent 应能提交暂存文件：${commit.stderr}`);
  await expect(card.locator('.confirm-counts'), "页面扫描与 Agent 暂存重叠时不竞争索引锁：card.locator('.confirm-counts')").not.toHaveText(counts, { timeout: 15000 });
  assert.doesNotMatch(f_git(['status', '--porcelain']).stdout, /src\/(tracked|new)\.js/, '提交的文件不应仍为工作区差异');
});
