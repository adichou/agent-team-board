// BUG-20261226-002 结束定时测试子进程时信号旁路到真机（服务关停路径）：命令入口黑盒用例（lite 链：真实
// atb serve 命令 + 内存世界）。覆盖面：看板服务收到关停信号（SIGTERM——atb 重启 / 停止与 Electron 壳走的就是
// 这条路）时，结束运行中定时测试子进程的整组 SIGKILL 同样只落在看板所在环境的进程面（经进程门面进入内存世界
// 的 kill 命令），不旁路到运行测试的真机（EXPECT-02）——人工终止与服务关停共用同一个整组终止实现，撞号时的
// 失败形态相同（信号发给真机同号进程组且不报错，虚拟子进程不被结束）。
// 环境边界经 litenvi-node：atb serve 经安装得到的 atb 命令启动，服务是内存世界里的虚拟进程（与健康接口返回的
// PID 同号）；栈命令替身挂起不退出（命令边界，REQ-20261218-006 SPEC-03 经 BUG-20261219-016 修订：lint 步骤经
// npm run lint 执行、覆盖率步骤直接调 node --test；模拟还没跑完的定时测试）；进程存活经公共信号入口
// liteProcess.kill(pid, 0) 观测；内存世界 kill 命令的调用记账观测终止信号的投递去向。世界装配见
// scripts/tests/lib/cron-lite-world.mjs（每个测试文件只放一条用例，原因见该文件头）。
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { expect } from '@playwright/test';

import { liteProcess } from 'litenvi-node/lite-process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import {
  i_countGroupKills, i_CRON_RUNS_FILE, i_cronProcessExists, i_openRunningCronWorld, i_rebindPort, i_triggerCronRun,
} from '../../lib/cron-lite-world.mjs';

/**
 * 场景：定时测试运行中（静态检查的 npm run lint 还没跑完），看板服务收到关停信号（SIGTERM）——重启或停止看板、
 * Electron 壳退出走的就是这条路。服务关停时结束定时测试子进程，同样必须经看板所在环境的进程面投递。
 * 输入：【文件】内存项目与注册表；【命令】atb serve 启动看板，栈命令替身（npm / node）挂起不退出；【界面/API】公开接口
 * 创建定时任务并手动触发一次运行；【进程】向健康接口返回的服务 PID 发送 SIGTERM。
 * 预期：服务自身退出、端口释放；内存世界的 kill 命令恰好记下一次对本轮子进程的整组 SIGKILL 投递（负号 PID）；运行中
 * 的定时测试子进程以 SIGKILL 随服务关停一并结束，不留孤儿进程。
 * 单号：BUG-20261226-002（EXPECT-02）
 */
test('SC-02 服务关停时整组终止信号落在内存世界进程面且子进程结束', async function testShutdownKillsThroughProcessFacade(t) {
  // 输入：启动看板并手动触发一次运行，lint 段挂起不退出
  const world = await i_openRunningCronWorld(t);
  // 基线：看板启动成功，本轮定时测试在运行中，关停前没有任何对本轮子进程的整组 SIGKILL 投递
  assert.deepEqual(world.started, { code: 0, signal: null }, `atb serve 应启动成功并退出：${world.stderr}`);
  assert.equal(world.health.status, 200, '看板健康接口应可用');
  const { created, triggered, childPid } = await i_triggerCronRun(world);
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status} ${created.text}`);
  assert.equal(triggered.status, 200, `手动触发应成功：HTTP ${triggered.status} ${triggered.text}`);
  assert.equal(i_cronProcessExists(world.serverPid), true, `关停前服务进程应存活（PID ${world.serverPid}）`);
  assert.equal(i_cronProcessExists(childPid), true, `关停前定时测试子进程应存活（PID ${childPid}）`);
  assert.equal(JSON.parse(liteFs.readFileSync(i_CRON_RUNS_FILE, 'utf8')).runs[0].status, 'running', '关停前这一轮定时测试应在运行中');
  assert.equal(i_countGroupKills(world.killCalls, childPid), 0, '关停前不应有任何对本轮子进程的整组 SIGKILL 投递（基线）');

  // 输入：向服务进程发送关停信号
  assert.equal(liteProcess.kill(world.serverPid, 'SIGTERM'), true, 'SIGTERM 应送达服务进程');

  // 预期 1：服务自身正常退出、端口释放（既有行为保持）
  await expect.poll(() => i_cronProcessExists(world.serverPid), { timeout: 5_000, message: '服务应处理关停信号并退出' }).toBe(false);
  assert.equal(i_cronProcessExists(world.serverPid), false, `服务收到 SIGTERM 后应退出（PID ${world.serverPid} 仍存活）`);
  assert.equal(await i_rebindPort(world.port), world.port, '正常关停后应释放原监听端口');

  // 预期 2：运行中的定时测试子进程的整组 SIGKILL 经内存世界的 kill 命令投递，恰好一次
  await world.stackChildExited;
  assert.equal(i_countGroupKills(world.killCalls, childPid), 1, `服务关停应经进程门面向本轮子进程整组投递一次 SIGKILL（kill -s SIGKILL -${childPid}），实际记账：${JSON.stringify(world.killCalls)}`);

  // 预期 3：运行中的定时测试子进程以 SIGKILL 随服务关停一并结束，不留孤儿进程
  assert.equal(world.exitSignals.length, 1, `服务关停后定时测试子进程应恰退出一次，退出信号：${JSON.stringify(world.exitSignals)}`);
  assert.equal(world.exitSignals[0], 'SIGKILL', '服务关停应向定时测试子进程投递 SIGKILL');
  assert.equal(i_cronProcessExists(childPid), false, `服务关停后，运行中的定时测试子进程应已结束、不留孤儿进程（PID ${childPid} 仍存活）`);
});
