// 无 run 手动 report 系统收口提交（BUG-20260915-007）lite 进程内用例：atb claim/report 经
// lite-cmd-node 执行，提交经内存 git 账本核验。承接 to-do/bug-report-closeout-20260915-007
// .test.mjs 场景 A/B（归因分组 + 幂等）；场景 C（pre-commit hook 注入失败挂起）内存 git 不
// 建模 hooksPath，为显式非目标（确认闭环行为由 SC-CONFIRM 系列覆盖）。
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';
import { i_seedLedgerItem } from '../../lib/dispatch-world.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_runAtb = async (args) => {
  const child = liteChildProcess.spawn('atb', [...args], { cwd: i_PROJECT_ROOT, env: i_installedAtbEnv(process.env) });
  let stdout = '', stderr = '';
  child.stdout.on('data', (c) => { stdout += c; });
  child.stderr.on('data', (c) => { stderr += c; });
  const closed = await liteChildProcess.waitForClose(child);
  return { status: closed.code, out: `${stdout}${stderr}` };
};
const f_ID = 'BUG-20260915-007';
const f_itemDir = `${i_BOARD_ROOT}/data/bugs/${f_ID}`;
const f_manualRun = (f) => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/dispatch/runs/manual-${f_ID}/run.json`));

/** 场景：claim→开发→report（无 run）→ 系统 3 组收口提交；重复 report 被拒不重复提交（A/B 两段）。
 * 输入：【文件】planned bug + 基线提交 + 认领前已脏的 other-task.txt；【命令】atb claim、
 * 写本单实现/测试、atb report ×2；【Git】账本核验。
 * 预期：- report 输出「系统收口提交 3 组」；doc/test/fix 组提交主题带单号
 *       - 本单代码/测试/条目文档入库，认领前脏文件不卷入；manual-<ID> run reported + autoCommit committed
 *       - 重复 report（REQ-20261215-003 SPEC-13 取代原「幂等补交报告」口径）：已合入条目上报被拒、
 *         说明条目已合入，不产生新提交，实现/测试不重复提交。
 * 单号：BUG-20260915-007（来源 to-do/bug-report-closeout-20260915-007.test.mjs A/B）。 */
test('SC-AGENT-05 手动收口：3 组归因提交与幂等补交', async function test_SC_AGENT_05_手动收口_3_组归因提交与幂等补交(t) {
  const f = await i_openBoard(t, {
    gitChanges: [' M other-task.txt'],
    seed(fs) {
      i_seedLedgerItem('/mock/project', { id: f_ID, type: 'bug', title: '手动收口自动提交', status: 'planned' });
      fs.writeFileSync('/mock/project/other-task.txt', '其他任务改动');
    },
  });
  const git = f.environment.git;
  git.i_run(['add', 'other-task.txt']); // 认领前已脏：进基线，不得卷入本单提交
  git.i_run(['commit', '-m', 'fixture 基线', '--', 'other-task.txt']);
  f.environment.fs.writeTextFile('/mock/project/other-task.txt', '其他任务改动（认领后仍在工作区）');

  // 输入：claim → report（无 run 手动收口）
  const claim = await f_runAtb(['claim', f_ID, '--by', 'w1']);
  assert.equal(claim.status, 0, `claim 应成功：${claim.out}`);
  // REQ-20261125-005：认领后本单的改动只写在该条目的独立工作区里（路径取自 atb show --json），收口时合回 dev；
  // claim 前已脏的改动留在看板目录，不归本单
  const worktree = (await i_createMockAgent({ projectRoot: i_PROJECT_ROOT }).json(['show', f_ID])).worktree;
  assert.equal(typeof worktree?.path, 'string', 'REQ-20261125-005：认领后 atb show --json 应给出工作区路径');
  f.environment.fs.writeTextFile(`${worktree.path}/src/fix.js`, '本单实现');
  f.environment.fs.writeTextFile(`${worktree.path}/scripts/tests/fix.test.mjs`, '本单测试');
  const report = await f_runAtb(['report', f_ID, '--framework', 'node:test', '--summary', '通过', '--by', 'w1']);
  assert.equal(report.status, 0, `report 应成功：${report.out}`);
  assert.match(report.out, /系统收口提交 3 组/, '应说明系统收口提交分组');

  // 预期 1：doc/test/fix 三组提交主题带单号
  const log = git.i_log();
  for (const kind of ['doc', 'test', 'fix']) {
    assert.ok(log.some((c) => c.subject === `${kind}: 手动收口自动提交 ${f_ID}`), `${kind} 组提交消息带单号：${JSON.stringify(log.map((c) => c.subject))}`);
  }
  // 预期 2：本单路径入库、认领前脏文件不卷入
  const closeCommits = log.filter((c) => /^(doc|test|fix): 手动收口自动提交/.test(c.subject));
  const allPaths = closeCommits.flatMap((c) => c.paths);
  assert.ok(allPaths.includes('src/fix.js') && allPaths.includes('scripts/tests/fix.test.mjs'), `实现/测试应入库：${JSON.stringify(allPaths)}`);
  assert.ok(allPaths.some((p) => p.replace(/^\//, '').startsWith('agent-team-board/data/bugs/') || p.startsWith(f_itemDir)), '条目文档随 doc 组入库');
  assert.ok(!allPaths.includes('other-task.txt'), '认领前脏文件不得卷入本单提交');
  // 预期 3：manual run 账本 reported + autoCommit committed
  const rec = f_manualRun(f);
  assert.equal(rec.phase, 'reported', 'manual run 账本阶段应为 reported');
  assert.equal(rec.autoCommit.status, 'committed', '自动提交状态应为 committed');
  assert.ok(rec.treeSnapshot?.entries, '认领时快照作为归因基线');

  // 输入：重复 report（已合入条目没有上报入口，REQ-20261215-003 SPEC-13 取代原「幂等补交」口径）
  const headsBefore = log.length;
  const again = await f_runAtb(['report', f_ID, '--framework', 'node:test', '--summary', '复验仍通过', '--by', 'w1']);
  assert.notEqual(again.status, 0, `已合入条目重复上报应被拒绝：${again.out}`);
  assert.match(again.out, /已合入/, '拒绝文案应说明条目已合入');
  const log2 = git.i_log();
  assert.equal(log2.length, headsBefore, '被拒的重复上报不得产生新提交');
  const fixCommits = log2.filter((c) => c.paths.includes('src/fix.js'));
  assert.equal(fixCommits.length, 1, '实现不重复提交');
  const testCommits = log2.filter((c) => c.paths.includes('scripts/tests/fix.test.mjs'));
  assert.equal(testCommits.length, 1, '测试不重复提交');
});
