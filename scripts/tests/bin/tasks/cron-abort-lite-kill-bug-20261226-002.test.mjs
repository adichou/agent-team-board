// BUG-20261226-002 人工终止定时测试偶发不退出：命令入口黑盒用例（lite 链：真实 atb serve 命令 + 内存世界）。
// 覆盖面：人工终止定时测试子进程时（EXPECT-01），整组 SIGKILL 的投递只落在看板所在环境的进程面（经进程门面
// 进入内存世界的 kill 命令），不旁路到运行测试的真机。此前实现用真机的 process.kill 向「负号虚拟 PID」投递：
// 虚拟 PID 恰好与真机上同号的真实进程组撞号时，信号发给了真实进程且不报错，代码因此不再回落去结束虚拟
// 子进程，用例就偶发失败。
// 环境边界经 litenvi-node：atb serve 经安装得到的 atb 命令启动，服务是内存世界里的虚拟进程（与健康接口返回的
// PID 同号）；栈命令替身挂起不退出（命令边界，REQ-20261218-006 SPEC-03 经 BUG-20261219-016 修订：lint 步骤经
// npm run lint 执行、覆盖率步骤直接调 node --test；模拟还没跑完的定时测试）；进程存活经公共信号入口
// liteProcess.kill(pid, 0) 观测；内存世界 kill 命令的调用记账观测终止信号的投递去向。世界装配见
// scripts/tests/lib/cron-lite-world.mjs（每个测试文件只放一条用例，原因见该文件头）。
import assert from 'node:assert/strict';
import { test } from 'node:test';

import liteFs from 'litenvi-node/lite-fs.mjs';
import {
  i_countGroupKills, i_CRON_QUERY, i_CRON_RUNS_FILE, i_cronProcessExists, i_cronRequest, i_openRunningCronWorld, i_triggerCronRun,
} from '../../lib/cron-lite-world.mjs';

/**
 * 场景：定时测试运行中（静态检查的 npm run lint 还没跑完），用户在任务页点「终止」。终止子进程的整组 SIGKILL
 * 必须投递到看板所在环境的进程面（内存世界的 kill 命令），不能旁路到运行测试的真机。
 * 输入：【文件】内存项目与注册表；【命令】atb serve 启动看板，栈命令替身（npm / node）挂起不退出；【界面/API】公开接口
 * 创建定时任务、手动触发一次运行，再对运行中的轮次调用终止接口。
 * 预期：终止接口成功后，内存世界的 kill 命令恰好记下一次对本轮子进程的整组 SIGKILL 投递（负号 PID）；子进程以
 * SIGKILL 退出；账本记 aborted 且摘要写明已人工终止；终止后服务仍在、可再次手动触发。
 * 单号：BUG-20261226-002（EXPECT-01）
 */
test('SC-01 人工终止定时测试时整组终止信号落在内存世界进程面且子进程退出', async function testAbortKillsThroughProcessFacade(t) {
  // 输入：启动看板并手动触发一次运行，lint 段挂起不退出
  const world = await i_openRunningCronWorld(t);
  // 基线：看板启动成功，本轮定时测试在运行中，终止前没有任何对本轮子进程的整组 SIGKILL 投递
  assert.deepEqual(world.started, { code: 0, signal: null }, `atb serve 应启动成功并退出：${world.stderr}`);
  assert.equal(world.health.status, 200, '看板健康接口应可用');
  const { created, triggered, taskId, childPid } = await i_triggerCronRun(world);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status} ${created.text}`);
  assert.equal(triggered.status, 200, `手动触发应成功：HTTP ${triggered.status} ${triggered.text}`);
  assert.equal(i_cronProcessExists(world.serverPid), true, `触发后服务进程应存活（PID ${world.serverPid}）`);
  assert.equal(i_cronProcessExists(childPid), true, `触发后定时测试子进程应存活（PID ${childPid}）`);
  assert.equal(JSON.parse(liteFs.readFileSync(i_CRON_RUNS_FILE, 'utf8')).runs[0].status, 'running', '终止前这一轮定时测试应在运行中');
  assert.equal(i_countGroupKills(world.killCalls, childPid), 0, '终止前不应有任何对本轮子进程的整组 SIGKILL 投递（基线）');

  // 输入：对运行中的轮次调用人工终止接口
  const aborted = await i_cronRequest(world.port, 'POST', `/api/cron-tasks/${taskId}/abort${i_CRON_QUERY}`);
  assert.equal(aborted.status, 200, `人工终止应成功：HTTP ${aborted.status} ${aborted.text}`);

  // 预期 1：整组 SIGKILL 经内存世界的 kill 命令投递到本轮子进程（负号 PID），恰好一次——没有这一笔，
  // 说明信号发到了别处（真机的同号进程组），虚拟子进程能否退出全看真机上有没有同号进程组
  assert.equal(i_countGroupKills(world.killCalls, childPid), 1, `人工终止应经进程门面向本轮子进程整组投递一次 SIGKILL（kill -s SIGKILL -${childPid}），实际记账：${JSON.stringify(world.killCalls)}`);

  // 预期 2：直接子进程以 SIGKILL 退出，不再存活
  await world.stackChildExited;
  assert.equal(world.exitSignals.length, 1, `终止后定时测试子进程应恰退出一次，退出信号：${JSON.stringify(world.exitSignals)}`);
  assert.equal(world.exitSignals[0], 'SIGKILL', '终止应向定时测试子进程投递 SIGKILL');
  assert.equal(i_cronProcessExists(childPid), false, `终止后子进程应已结束、不留存活（PID ${childPid}）`);

  // 预期 3：账本按现有口径记 aborted、摘要「已人工终止」，不把用例计为通过
  const finished = JSON.parse(liteFs.readFileSync(i_CRON_RUNS_FILE, 'utf8')).runs[0];
  assert.equal(finished.status, 'aborted', '终止后该轮应记 aborted');
  assert.match(finished.summary, /已人工终止/, `摘要应写明已人工终止：${finished.summary}`);
  assert.equal(finished.test ? finished.test.pass : null, null, '人工终止不得把用例计为通过');

  // 预期 4：终止清账后服务不受影响，可再次手动触发新的运行
  assert.equal(i_cronProcessExists(world.serverPid), true, `终止定时测试后服务进程应仍在（PID ${world.serverPid}）`);
  const again = await i_cronRequest(world.port, 'POST', `/api/cron-tasks/${taskId}/run${i_CRON_QUERY}`);
  assert.equal(again.status, 200, `终止清账后应能再次手动触发：HTTP ${again.status} ${again.text}`);
});
