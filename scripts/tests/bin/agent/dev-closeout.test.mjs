// 例外状态收尾（BUG-20260915-002）lite 进程内用例：atb report 经 lite-cmd-node 执行，
// git 提交经内存 git 账本核验。承接 to-do/dev-closeout-20260915-002.test.mjs。
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';
import { i_seedLedgerItem } from '../../lib/dispatch-world.mjs';

const f_runAtb = async (args) => {
  const child = liteChildProcess.spawn('atb', [...args], { cwd: i_PROJECT_ROOT, env: i_installedAtbEnv(process.env) });
  let stdout = '', stderr = '';
  child.stdout.on('data', (c) => { stdout += c; });
  child.stderr.on('data', (c) => { stderr += c; });
  const closed = await liteChildProcess.waitForClose(child);
  return { status: closed.code, stdout, stderr };
};

/** 场景：例外授权收尾（in-progress 直改后 report）——真实 report、本单提交、他人修改保留。
 * 输入：【文件】bug 条目 accepted→planned→in-progress；other.txt 预存提交后他人修改、fix.txt 本单修复；
 * 【命令】atb status in-progress + atb report；【Git】手工补提交本单路径后核对账本。
 * 预期：- 状态 in-progress、agentCompletedAt 为本轮、coverage 不伪造
 *       - 提交只含 fix.txt 与条目目录（runtime 状态不入库）；他人修改原文保留在 HEAD
 *       - runtime 状态文件不 tracked 且本地保留上报时间；报告随提交入库。
 * 单号：BUG-20260915-002（来源 to-do/dev-closeout-20260915-002.test.mjs）。 */
test('SC-AGENT-04 例外收尾：report 落账、本单提交、他人修改隔离', async function test_SC_AGENT_04_例外收尾_report_落账_本单提交_他人修改隔离(t) {
  const f = await i_openBoard(t, {
    gitChanges: ['?? fix.txt', ' M other.txt'],
    seed(fs) {
      i_seedLedgerItem('/mock/project', { id: 'BUG-20260915-002', type: 'bug', title: '收尾测试', status: 'in-progress', owner: 'fixture-dev' });
      fs.writeFileSync('/mock/project/other.txt', '别的任务原文');
      fs.writeFileSync('/mock/project/fix.txt', '本单修复');
    },
  });
  const st0 = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/BUG-20260915-002.json`));
  assert.equal(st0.status, 'in-progress', '种子即例外状态（他人已直改）');
  // 输入：基线提交 other.txt 原文，随后他人任务修改它（未提交——与本单并行）
  f.environment.git.i_run(['add', 'other.txt']);
  f.environment.git.i_run(['commit', '-m', 'fixture', '--', 'other.txt']);
  f.environment.fs.writeTextFile('/mock/project/other.txt', '别的任务修改');
  // 输入：atb report 收尾（真实 report 链路）
  const started = Date.now();
  const r = await f_runAtb(['report', 'BUG-20260915-002', '--summary', '例外授权收尾验证', '--by', 'fixture-dev']);
  // 预期 1：report 成功且例外状态收尾不改状态、不伪造覆盖率
  assert.equal(r.status, 0, `report 应成功：${r.stderr}`);
  const st = JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/BUG-20260915-002.json`));
  assert.equal(st.status, 'in-progress', '例外状态收尾不改状态');
  assert.ok(Date.parse(st.agentCompletedAt) >= started - 1000, '必须为本轮上报');
  assert.equal(st.lastReport.coverage, null, '没有测量时不伪造覆盖率');

  // 输入：手工补提交本单路径（对齐原例的人工 git 步骤）
  const ownDir = `${i_BOARD_ROOT}/data/bugs/BUG-20260915-002`;
  f.environment.git.i_run(['add', 'fix.txt', ownDir]);
  f.environment.git.i_run(['commit', '-m', `fix: BUG-20260915-002`, '--', 'fix.txt', ownDir]);
  const log = f.environment.git.i_log();
  const closeCommit = log.at(-1);
  // 预期 2：手工补提交产生真实提交且只含本单修复与条目文档
  assert.match(closeCommit.hash, /^[0-9a-f]{40}$/, '应产生真实提交');
  assert.ok(closeCommit.paths.includes('fix.txt'), '实际提交树应包含本单修复');
  assert.ok(closeCommit.paths.every(file => file === 'fix.txt' || file.startsWith('agent-team-board/data/bugs/BUG-20260915-002/')), '实际提交只能包含本单修复与条目文档');
  assert.equal(f.environment.git.i_run(['show', 'HEAD:other.txt']).stdout, '别的任务原文', '实际提交对象不得包含他人工作区修改');
  // 预期 3：他人修改不卷入提交，工作区原文保留
  assert.equal(f.environment.fs.readTextFile('/mock/project/other.txt'), '别的任务修改', '工作区他人修改保留');
  assert.ok(!closeCommit.paths.includes('other.txt'), '他人修改不得被本单提交卷入');
  // 预期 4：runtime 状态文件不入库、本地保留上报时间；报告随提交入库
  assert.equal(f.environment.git.i_isCommitted(`${i_BOARD_ROOT}/runtime/status/BUG-20260915-002.json`), false, 'runtime 状态文件不得入库');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/BUG-20260915-002.json`)).agentCompletedAt, st.agentCompletedAt, '本地 runtime 状态保留上报时间');
  assert.ok(f.environment.fs.exists(`${ownDir}/test-report.md`), '报告文件应落条目目录');
});
