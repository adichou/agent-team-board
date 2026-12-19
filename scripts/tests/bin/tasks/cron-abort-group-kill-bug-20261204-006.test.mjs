// BUG-20261204-006 人工终止只杀一层子进程：命令入口黑盒用例（lite 链：真实 atb serve 命令 + 内存世界）。
// 覆盖面：定时测试运行中人工终止（EXPECT-01）——本轮子进程以独立进程组启动（detached，终止时才能
// 按进程组整组结束、不留孙进程孤儿）；直接子进程被 SIGKILL 结束；账本按现有口径记 aborted；
// 终止清账后可再次手动触发（回归保持）。孙进程级的整组结束属真实 OS 行为，内存世界进程门面
// 不模拟进程组（见条目 design.md GAP 记录），该层效果按 README 验收条件由人工真机核验。
// 环境边界经 litenvi-node：atb serve 经安装得到的 atb 命令启动，服务是内存世界里的虚拟进程（与健康接口
// 返回的 PID 同号）；栈命令替身挂起不退出（命令边界，REQ-20261218-006 SPEC-03 经 BUG-20261219-016
// 修订：lint 步骤经 npm run lint 执行、覆盖率步骤直接调 node --test；模拟还没跑完的定时测试）；进程存活经公共
// 信号入口 liteProcess.kill(pid, 0) 观测，spawn detached 选项经门面公开调用账本 t_calls 观测。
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

// 私有：装配内存世界并经真实 atb serve 命令启动看板；返回服务 PID 与挂起的首段（lint）虚拟子进程
// PID、退出信号清单（REQ-20261209-001 两段编排：替身只记录、不退出，模拟还没跑完的静态检查）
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
  const exitSignals = [];
  const cli = liteChildProcess.spawn('atb', ['serve'], { cwd: f_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_HOST: '127.0.0.1', ATB_REGISTRY: '/mock/registry.json' }) });
  let stderr = '';
  cli.stderr.on('data', (chunk) => { stderr += chunk; });
  const started = await liteChildProcess.waitForClose(cli);
  // 栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）：模拟还没跑完的定时测试——不退出，记下
  // 虚拟子进程 pid 与退出信号供观测（REQ-20261209-001 两段编排：lint 段先行挂起；两段都登记 pid
  // 与退出信号，被终止的当前段可观测）。替身须在 serve 冷启动完成后再登记（与 ui/tasks 适配同
  // 装配）：守护进程本身经 node 直拉，提前登记会把它的 spawn 也拦进 node 替身，服务起不来。
  // node 替身只拦覆盖率测试段形态，其余 node 直拉（CLI atb.mjs 等）回落内置实现真实执行
  const f_builtinNode = mgr.command('node').t_impl?.() ?? null;
  mgr.t_defineUserCommand('npm', { // BUG-20261219-016：lint 段经 npm run lint 执行，替身改挂 npm
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      spawned.push(proc.pid); // REQ-20261209-001 两段编排：lint 段先行并挂起（终止场景观测的就是这一段）
      proc.on('exit', (code, signal) => { exitSignals.push(signal); });
    },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (f_builtinNode && String(argv[0] ?? '').endsWith('atb.mjs')) return f_builtinNode.i_run(argv, ctx, proc); // CLI 直拉回落内置 node
      spawned.push(proc.pid); // 覆盖率测试段（本用例终止发生在 lint 段，此段只登记、同样挂起不退出）
      proc.on('exit', (code, signal) => { exitSignals.push(signal); });
    },
  });
  const health = await f_request(port, 'GET', '/api/health');
  assert.deepEqual(started, { code: 0, signal: null }, `atb serve 应启动成功并退出：${stderr}`);
  assert.equal(health.status, 200, '看板健康接口应可用');
  return { port, serverPid: health.json.pid, spawned, exitSignals };
}

/**
 * 场景：定时测试运行中（静态检查的 npm run lint 还没跑完，REQ-20261209-001 两段编排：挂起段即首段
 * lint），用户在任务页点「终止」——人工终止走的就是这条路。
 * 输入：【文件】内存项目与注册表；【命令】atb serve 启动看板，栈命令替身（npm / node）lint 段挂起不退出；【界面/API】公开接口
 * 创建定时任务、手动触发一次运行、再对运行中的轮次调用终止接口。
 * 预期：本轮当前段子进程以独立进程组启动（detached，整组终止的前提）；终止接口成功后直接子进程被 SIGKILL
 * 结束；账本按现有口径记 aborted 且不改写用例计数；终止清账后可再次手动触发。
 * 单号：BUG-20261204-006（EXPECT-01）；装配修订依据 REQ-20261209-001（SPEC-01）与 REQ-20261218-006（SPEC-03）
 */
test('SC-BUG6-01 人工终止时定时测试子进程按独立进程组启动并整组收口', async function testAbortEndsCronProcessTree(t) {
  const f = await f_openRunningCron(t);
  const created = await f_request(f.port, 'POST', `/api/cron-tasks${f_Q}`, { name: '夜间全量测试', cron: '0 0 1 1 *', enabled: true });
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  // 输入：手动触发一次运行，lint 段挂起不退出
  const triggered = await f_request(f.port, 'POST', `/api/cron-tasks/${created.json.task.id}/run${f_Q}`);
  assert.equal(triggered.status, 200, `手动触发应成功：HTTP ${triggered.status} ${triggered.text}`);
  await expect.poll(() => f.spawned.length, { timeout: 15_000, message: '定时测试应已拉起首段 lint（npm run lint）子进程（REQ-20261209-001 两段编排）' }).toBe(1);
  const childPid = f.spawned[0];

  // 基线：服务与定时测试子进程都在，账本 running
  assert.equal(f_processExists(f.serverPid), true, `触发后服务进程应存活（PID ${f.serverPid}）`);
  assert.equal(f_processExists(childPid), true, `触发后定时测试子进程应存活（PID ${childPid}）`);
  assert.equal(JSON.parse(liteFs.readFileSync(f_RUNS_FILE, 'utf8')).runs[0].status, 'running', '终止前这一轮定时测试应在运行中');

  // 预期 1（EXPECT-01 机制面）：本轮当前段子进程（npm run lint）以独立进程组启动——没有独立进程组，
  // 终止只能杀掉直接一层，下层再拉起的进程会成为孤儿（现场 8 个遗留进程即此形态）
  const spawnCall = liteChildProcess.t_calls().find((call) => call.command === 'npm' && call.args[0] === 'run' && call.args[1] === 'lint');
  assert.ok(spawnCall, 'lint 段（npm run lint）的 spawn 调用应出现在进程门面调用账本中（REQ-20261209-001 两段编排，BUG-20261219-016 起 lint 经 npm run 执行）');
  assert.equal(spawnCall.options.detached, true, `定时测试当前段子进程应以独立进程组启动（spawn detached）：${JSON.stringify(spawnCall.options)}`);

  // 输入：对运行中的轮次调用人工终止接口
  const aborted = await f_request(f.port, 'POST', `/api/cron-tasks/${created.json.task.id}/abort${f_Q}`);
  assert.equal(aborted.status, 200, `人工终止应成功：HTTP ${aborted.status} ${aborted.text}`);

  // 预期 2：直接子进程被 SIGKILL 结束，不留存活
  await expect.poll(() => f.exitSignals.length, { timeout: 5_000, message: '终止后定时测试子进程应退出' }).toBe(1);
  assert.equal(f.exitSignals[0], 'SIGKILL', '终止应向定时测试子进程投递 SIGKILL');
  await expect.poll(() => f_processExists(childPid), { timeout: 5_000, message: '终止后子进程应已结束' }).toBe(false);

  // 预期 3：账本按现有口径记 aborted、摘要「已人工终止」，不把用例计为通过（回归保持）
  const finished = JSON.parse(liteFs.readFileSync(f_RUNS_FILE, 'utf8')).runs[0];
  assert.equal(finished.status, 'aborted', '终止后该轮应记 aborted');
  assert.match(finished.summary, /已人工终止/, `摘要应写明已人工终止：${finished.summary}`);
  assert.equal(finished.test ? finished.test.pass : null, null, '人工终止不得把用例计为通过');

  // 预期 4：终止清账后服务不受影响，可再次手动触发新的运行
  const again = await f_request(f.port, 'POST', `/api/cron-tasks/${created.json.task.id}/run${f_Q}`);
  assert.equal(again.status, 200, `终止清账后应能再次手动触发：HTTP ${again.status} ${again.text}`);
});
