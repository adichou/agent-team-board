// 通过任务页面和代理 CLI 验证带独立工作区的分析条目恢复领取。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_openRefine, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

i_hookPluginRoot();
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

/**
 * 场景：确认挂起问题后，下一位代理接续带认领锁的分析条目。
 * 输入：【文件】两条已接受需求与 litenvi-node 依赖清单；【Git】提交 dev 基线；
 * 【界面】填写「采用方案甲」后点确认并继续。
 * 预期：等待期间保留认领锁；确认后立即续领原条目、原工作区及人工答案。
 * 单号：BUG-20261127-005（EXPECT-01、EXPECT-02）。
 */
test('SC-REFINE-LOCK-01 确认后接续带认领锁的分析条目', async function testResumeHeldWorktree(t) {
  // 输入：装配两个条目和启用 litenvi 的内存 Git 仓库。
  const first = i_item(1, { status: 'accepted', description: '待补充' });
  const second = i_item(2, { status: 'accepted', description: '待补充' });
  const f = await i_openRefine(t, i_boardData({
    items: [first, second],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ dependencies: { 'litenvi-node': '1.0.0' } }));
    },
    git: false,
    setup() {
      for (const args of [['init', '-b', 'dev'], ['add', '-A', '--', '.'], ['commit', '-q', '-m', '初始化']]) {
        liteChildProcess.execFileSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
      }
    },
  }));
  // REQ-20261201-012：点「开始」开出实时分析 loop（等创建请求成功；无暂停控件，运行态由领取后点亮）
  const created = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.locator('#refineCreate').click();
  assert.equal((await created).status(), 200, '装配：开出分析 loop 应成功');
  const run = await f_agent.json(['refine', 'next', '--by', 'first-worker']);
  const lock = `${i_BOARD_ROOT}/runtime/.locks/${first.id}.lock`;
  const confirmFile = `${i_BOARD_ROOT}/runtime/confirms/confirms.json`;

  // 预期 1：首轮确实持有工作区认领锁，挂起后仍保留。
  assert.equal(run.itemId, first.id, '首轮应领取最早条目');
  assert.equal(typeof run.worktree?.path, 'string', '首轮应分配独立工作区');
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '待拍板', '--question', '选哪个方案？']);
  assert.equal(JSON.parse(f.environment.fs.readTextFile(lock)).owner, 'refine:first-worker', '等待确认期间应保留首轮认领保护');

  // 输入：在任务页填写答案并确认。
  await f.page.locator(`[data-confirm-panel="${first.id}"]`).click();
  await f.page.locator('[data-cq="q1"]').fill('采用方案甲');
  const continued = f.page.waitForResponse((response) =>
    response.url().includes(`/api/confirms/${first.id}/continue`) && response.request().method() === 'POST');
  await f.page.locator('#confirmContinueBtn').click();
  await continued;

  // 预期 2：确认真实落账后，新运行立即续领同一条目。
  assert.equal(JSON.parse(f.environment.fs.readTextFile(confirmFile)).items[first.id].state, 'confirmed', '人工确认应已落账');
  const resumed = await f_agent.json(['refine', 'next', '--by', 'second-worker']);
  assert.equal(resumed.itemId, first.id, '续跑应取回原条目，不能被旧锁挡住而领取下一项');
  assert.notEqual(resumed.runId, run.runId, '续跑应生成新的运行记录');
  assert.equal(resumed.worktree.path, run.worktree.path, '续跑应复用原工作区');
  assert.equal(resumed.continuation.questions[0].answer, '采用方案甲', '续跑应收到已保存的人工答案');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(lock)).owner, 'refine:second-worker', '续跑认领锁应归新运行');
});
