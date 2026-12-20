// BUG-20261204-006 服务关停时不结束定时测试子进程：命令入口黑盒用例（lite 链：真实 atb serve 命令 + 内存世界）。
// 覆盖面：看板服务收到关停信号（SIGTERM——atb 重启 / 停止与 Electron 壳走的就是这条路）时，运行中的
// 定时测试子进程被一并结束（EXPECT-02 的直接子进程层）；服务自身正常退出、端口释放（回归保持）。
// 环境边界经 litenvi-node：atb serve 经安装得到的 atb 命令启动，服务是内存世界里的虚拟进程（与健康接口
// 返回的 PID 同号）；栈命令替身挂起不退出（命令边界，REQ-20261218-006 SPEC-03 经 BUG-20261219-016 修订：lint 步骤经 npm run lint 执行（原直接执行
// eslint，覆盖率步骤直接调 node --test）；模拟还没跑完的定时测试）；进程存活经公共
// 信号入口 liteProcess.kill(pid, 0) 观测，不访问进程门面的内部登记表。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）
t_installNodeCommands();
t_installOsCommands();

const f_ROOT = '/mock/project';
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')));
const f_RUNS_FILE = `${f_ROOT}/agent-team-board/runtime/cron/runs.json`;
const f_Q = `?project=${encodeURIComponent(f_ROOT)}`;

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭），供内存看板声明监听
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：通过公共信号入口观测进程是否仍在册，不访问进程门面的内部登记表
function f_processExists(pid) {
  try {
    liteProcess.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}

// 私有：经 http 门面向看板发 JSON 请求，返回状态码与解析后的 JSON（非 JSON 回包保留原文）
function f_request(port, method, pathname, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const headers = payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {};
    const request = liteHttp.request({ hostname: '127.0.0.1', port, path: pathname, method, headers }, (response) => {
      let text = '';
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch { json = null; /* 非 JSON 回包保留原文 */ }
        resolve({ status: response.statusCode, json, text });
      });
      response.on('error', reject);
    });
    request.on('error', reject);
    if (payload) request.write(payload);
    request.end();
  });
}

// 私有：尝试重新绑定原端口，成功后关闭探针并返回绑定到的端口
async function f_rebindPort(port) {
  const probe = liteServer.createServer();
  await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(port, '127.0.0.1', resolve); });
  const bound = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return bound;
}

// 私有：装配内存世界并经真实 atb serve 命令启动看板，手动触发一次定时测试；返回服务 PID、端口与挂起的
// 栈命令（lint 段 npm run lint）虚拟子进程 PID 清单（替身只记录 pid，不退出）
async function f_openRunningCron(t) {
  const port = await f_freePort();
  t.after(() => {
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock();
  });
  liteFs.t_mock({ exclude: [f_REPO, f_LIB] });
  liteHttp.t_mock(); liteServer.t_mock(); liteChildProcess.t_mock();
  liteProcess.t_mock({ cwd: f_ROOT });
  liteFs.mkdirSync('/tmp', { recursive: true });
  liteFs.mkdirSync(f_ROOT, { recursive: true });
  liteFs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
  liteFs.mkdirSync(`${f_ROOT}/agent-team-board/data`, { recursive: true });
  liteFs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [f_ROOT] }));
  const spawned = [];
  const cli = liteChildProcess.spawn('atb', ['serve'], { cwd: f_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_HOST: '127.0.0.1', ATB_REGISTRY: '/mock/registry.json', ATB_SHUTDOWN_FORCE_MS: '300' }) });
  let stderr = '';
  cli.stderr.on('data', (chunk) => { stderr += chunk; });
  const started = await liteChildProcess.waitForClose(cli);
  // 栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）：模拟还没跑完的定时测试——不退出，记下虚拟
  // 子进程 pid 供存活观测。替身须在 serve 冷启动完成后再登记（与 ui/tasks 适配同装配）：守护进程
  // 本身经 node 直拉，提前登记会把它的 spawn 也拦进 node 替身，服务起不来。node 替身只拦覆盖率
  // 测试段形态，其余 node 直拉（CLI atb.mjs 等）回落内置实现真实执行
  const f_builtinNode = mgr.command('node').t_impl?.() ?? null;
  mgr.t_defineUserCommand('npm', { // BUG-20261219-016：lint 段经 npm run lint 执行，替身改挂 npm
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      spawned.push(proc.pid); // REQ-20261209-001 两段编排：lint 段先行并挂起
    },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (f_builtinNode && String(argv[0] ?? '').endsWith('atb.mjs')) return f_builtinNode.i_run(argv, ctx, proc); // CLI 直拉回落内置 node
      spawned.push(proc.pid); // 覆盖率测试段（本用例关停发生在 lint 段，此段只登记、同样挂起不退出）
    },
  });
  const health = await f_request(port, 'GET', '/api/health');
  assert.deepEqual(started, { code: 0, signal: null }, `atb serve 应启动成功并退出：${stderr}`);
  assert.equal(health.status, 200, '看板健康接口应可用');
  return { port, serverPid: health.json.pid, spawned };
}

/**
 * 场景：定时测试运行中（静态检查的 npm run lint 还没跑完），看板服务收到关停信号——用户重启或停止看板、Electron 壳
 * 退出时走的就是这条路。
 * 输入：【文件】内存项目与注册表；【命令】atb serve 启动看板，栈命令替身（npm / node）挂起不退出；【界面/API】公开接口
 * 创建定时任务并手动触发一次运行；【进程】向健康接口返回的服务 PID 发送 SIGTERM。
 * 预期：关停前定时测试子进程存活、账本 running；SIGTERM 后服务自身退出、端口释放；运行中的定时测试子
 * 进程随服务关停一并结束，不留孤儿进程。
 * 单号：BUG-20261204-006（EXPECT-02）
 */
test('SC-BUG6-03 服务关停后运行中的定时测试子进程应已结束', async function testShutdownEndsCronChild(t) {
  const f = await f_openRunningCron(t);
  const created = await f_request(f.port, 'POST', `/api/cron-tasks${f_Q}`, { name: '夜间全量测试', cron: '0 0 1 1 *', enabled: true });
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  // 输入：手动触发一次运行，lint 段（npm run lint）挂起不退出
  const triggered = await f_request(f.port, 'POST', `/api/cron-tasks/${created.json.task.id}/run${f_Q}`);
  assert.equal(triggered.status, 200, `手动触发应成功：HTTP ${triggered.status} ${triggered.text}`);
  await expect.poll(() => f.spawned.length, { timeout: 15_000, message: '定时测试应已拉起首段 lint（npm run lint）子进程' }).toBe(1);
  const childPid = f.spawned[0];

  // 基线：服务与定时测试子进程都在，账本 running
  assert.equal(f_processExists(f.serverPid), true, `关停前服务进程应存活（PID ${f.serverPid}）`);
  assert.equal(f_processExists(childPid), true, `关停前定时测试子进程应存活（PID ${childPid}）`);
  const run = JSON.parse(liteFs.readFileSync(f_RUNS_FILE, 'utf8')).runs[0];
  assert.equal(run.status, 'running', '关停前这一轮定时测试应在运行中');

  // 输入：向服务进程发送关停信号
  assert.equal(liteProcess.kill(f.serverPid, 'SIGTERM'), true, 'SIGTERM 应送达服务进程');

  // 预期 1：服务自身正常退出、端口释放（既有行为保持）
  await expect.poll(() => f_processExists(f.serverPid), { timeout: 5000, message: '服务应处理关停信号并退出' }).toBe(false);
  assert.equal(await f_rebindPort(f.port), f.port, '正常关停后应释放原监听端口');

  // 预期 2：运行中的定时测试子进程随服务关停一并结束
  assert.equal(f_processExists(childPid), false, `服务关停后，运行中的定时测试子进程应已结束、不留孤儿进程（PID ${childPid} 仍存活）`);
});
