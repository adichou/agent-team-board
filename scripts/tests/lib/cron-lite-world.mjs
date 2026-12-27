// 测试环境装配（BUG-20261226-002）：内存世界里的看板 + 一次「还没跑完」的定时测试。供 bin/tasks 下
// 验证「结束定时测试子进程」的用例共用：真实 atb serve 命令启动看板，栈命令替身挂起不退出，模拟
// 定时测试停在首段（npm run lint）。只做装配、操作与读取，不含断言——基线与预期断言留在各用例里。
//
// 为什么每个测试文件只放一条用例：栈命令替身经 mgr.t_defineUserCommand 登记，登记表不随内存卷
// 卸载而清空；同文件第二条用例重新装配世界时，上条用例登记的 node 替身在卷里已没有命令文件，
// 看板守护进程冷启动会因此拉不起来（与同目录 cron-shutdown-* / cron-abort-* 用例的一文件一例同口径）。
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_installedAtbEnv, i_sourceExcludeRoots } from './installed-atb.mjs';

// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）
t_installNodeCommands();
t_installOsCommands();

// 内存世界里的受测项目根（注册表只登记这一个项目）
const f_CRON_ROOT = '/mock/project';
// 定时测试账本文件（运行记录的事实源，用例从这里独立核对落账）
export const i_CRON_RUNS_FILE = `${f_CRON_ROOT}/agent-team-board/runtime/cron/runs.json`;
// 公开接口按项目区分，请求统一带上这个查询串
export const i_CRON_QUERY = `?project=${encodeURIComponent(f_CRON_ROOT)}`;
// 内存世界 kill 命令的系统卷路径（用户级替身按裸命令名登记，取内置实现须用完整路径，避免取到替身自己）
const f_SYSTEM_KILL = '/mock-cmd/usr/bin/kill';

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭），供内存看板声明监听
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

/**
 * 内部：通过公共信号入口观测进程是否仍在册，不访问进程门面的内部登记表。
 * @param {number} pid 要观测的虚拟进程 PID
 * @returns {boolean} 进程仍在册返回 true，已不存在返回 false
 */
export function i_cronProcessExists(pid) {
  try {
    liteProcess.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
}

/**
 * 内部：经 http 门面向看板发 JSON 请求，返回状态码与解析后的 JSON（非 JSON 回包保留原文）。
 * @param {number} port 看板监听端口
 * @param {string} method 请求方法
 * @param {string} pathname 请求路径（含查询串）
 * @param {unknown} [body] 请求体，省略时不带请求体
 * @returns {Promise<{status: number, json: any, text: string}>} 状态码、解析后的 JSON 与原始文本
 */
export function i_cronRequest(port, method, pathname, body) {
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

/**
 * 内部：尝试重新绑定原端口，成功后关闭探针并返回绑定到的端口（用来确认原端口已释放）。
 * @param {number} port 要探测的端口
 * @returns {Promise<number>} 探针实际绑定到的端口
 */
export async function i_rebindPort(port) {
  const probe = liteServer.createServer();
  await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(port, '127.0.0.1', resolve); });
  const bound = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return bound;
}

/**
 * 内部：从内存世界 kill 命令的记账里数出「向指定进程整组投递 SIGKILL」的调用次数。门面投递形态固定为
 * `kill -s SIGKILL <pid>`，整组即负号 pid（与真机 kill 的进程组写法一致）；进程存活探测（信号 0）不计。
 * @param {string[][]} killCalls 内存世界 kill 命令的调用记账（每项是一次调用的参数）
 * @param {number} pid 被终止的虚拟子进程 PID
 * @returns {number} 对该进程整组投递 SIGKILL 的次数
 */
export function i_countGroupKills(killCalls, pid) {
  return killCalls.filter((argv) => argv[0] === '-s' && argv[1] === 'SIGKILL' && Number(argv[2]) === -pid).length;
}

/**
 * 内部：装配内存世界并经真实 atb serve 命令启动看板（用例结束时自动卸载世界）。栈命令替身挂起不退出，
 * 记下虚拟子进程 PID 与退出信号；内存世界的 kill 命令换成「先记账再原样交内置实现」的替身，用来观测结束
 * 子进程的信号是否真的进了内存世界的进程面（只记账，不改投递结果——进程门面 liteProcess.kill 直接调命令
 * 实现对象的同步入口，命令条目上的 onRun 钩子拦不到，故用替身）。
 * @param {import('node:test').TestContext} t 当前用例的测试上下文，用于登记收尾清理
 * @returns {Promise<{port: number, started: {code: number|null, signal: string|null}, stderr: string, health: {status: number, json: any, text: string}, serverPid: number, spawned: number[], exitSignals: (string|null)[], killCalls: string[][], nextStackChild: Promise<number>, stackChildExited: Promise<void>}>}
 *   端口、atb serve 启动结果与标准错误、健康检查结果、服务 PID、栈命令子进程 PID 清单、它们的退出信号、kill 命令记账、
 *   首个栈命令子进程拉起的完成信号（纯等待，带上 PID）、首个栈命令子进程退出的完成信号（纯等待）
 */
export async function i_openRunningCronWorld(t) {
  const port = await f_freePort();
  t.after(() => {
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock();
  });
  liteFs.t_mock({ exclude: i_sourceExcludeRoots() });
  liteHttp.t_mock(); liteServer.t_mock(); liteChildProcess.t_mock();
  liteProcess.t_mock({ cwd: f_CRON_ROOT });
  liteFs.mkdirSync('/tmp', { recursive: true });
  liteFs.mkdirSync(f_CRON_ROOT, { recursive: true });
  liteFs.writeFileSync(`${f_CRON_ROOT}/package.json`, JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
  liteFs.mkdirSync(`${f_CRON_ROOT}/agent-team-board/data`, { recursive: true });
  liteFs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [f_CRON_ROOT] }));
  // 内存世界的 kill 命令记账：先记下调用参数，再原样交内置实现投递（只观测，不改结果）
  const f_builtinKill = mgr.command(f_SYSTEM_KILL).t_impl?.() ?? null;
  const killCalls = [];
  mgr.t_defineUserCommand('kill', {
    i_runSync(argv, ctx) {
      killCalls.push([...argv]);
      return f_builtinKill.i_runSync(argv, ctx);
    },
  });
  const spawned = [];
  const exitSignals = [];
  // 纯等待信号：栈命令子进程拉起 / 退出时由替身在事件回调里兑现，用例 await 它们即可，不靠轮询猜时序
  let f_resolveFirstSpawn = () => {};
  let f_resolveFirstExit = () => {};
  const nextStackChild = new Promise((resolve) => { f_resolveFirstSpawn = resolve; });
  const stackChildExited = new Promise((resolve) => { f_resolveFirstExit = resolve; });
  const f_noteStackChild = (proc) => {
    spawned.push(proc.pid);
    f_resolveFirstSpawn(proc.pid);
    proc.on('exit', (code, signal) => { exitSignals.push(signal); f_resolveFirstExit(); });
  };
  const cli = liteChildProcess.spawn('atb', ['serve'], { cwd: f_CRON_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_HOST: '127.0.0.1', ATB_REGISTRY: '/mock/registry.json', ATB_SHUTDOWN_FORCE_MS: '300' }) });
  let stderr = '';
  cli.stderr.on('data', (chunk) => { stderr += chunk; });
  const started = await liteChildProcess.waitForClose(cli);
  // 栈命令替身（REQ-20261218-006 SPEC-03 两段命令形态）：模拟还没跑完的定时测试——不退出，记下
  // 虚拟子进程 pid 与退出信号供观测。替身须在 serve 冷启动完成后再登记：守护进程本身经 node 直拉，
  // 提前登记会把它的 spawn 也拦进 node 替身，服务起不来。node 替身只拦覆盖率测试段形态，其余 node
  // 直拉（CLI atb.mjs 等）回落内置实现真实执行
  const f_builtinNode = mgr.command('node').t_impl?.() ?? null;
  mgr.t_defineUserCommand('npm', { // BUG-20261219-016：lint 段经 npm run lint 执行，替身挂在 npm
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      f_noteStackChild(proc); // REQ-20261209-001 两段编排：lint 段先行并挂起（结束子进程的场景观测的就是这一段）
    },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (f_builtinNode && String(argv[0] ?? '').endsWith('atb.mjs')) return f_builtinNode.i_run(argv, ctx, proc); // CLI 直拉回落内置 node
      f_noteStackChild(proc); // 覆盖率测试段：本装配的用例都结束在 lint 段，此段只登记、同样挂起不退出
    },
  });
  const health = await i_cronRequest(port, 'GET', '/api/health');
  return { port, started, stderr, health, serverPid: health.json?.pid ?? null, spawned, exitSignals, killCalls, nextStackChild, stackChildExited };
}

/**
 * 内部：创建一个定时任务并手动触发一次运行，等首段 lint 子进程真的拉起后返回（纯操作，接口成败由用例断言）。
 * @param {{port: number, nextStackChild: Promise<number>}} world 已装配的看板世界
 * @returns {Promise<{created: {status: number, json: any, text: string}, triggered: {status: number, json: any, text: string}, taskId: string|null, childPid: number}>}
 *   创建与触发两个接口的回包、任务 ID、首段 lint 子进程的虚拟 PID
 */
export async function i_triggerCronRun(world) {
  const created = await i_cronRequest(world.port, 'POST', `/api/cron-tasks${i_CRON_QUERY}`, { name: '夜间全量测试', cron: '0 0 1 1 *', enabled: true });
  const taskId = created.json?.task?.id ?? null;
  const triggered = await i_cronRequest(world.port, 'POST', `/api/cron-tasks/${taskId}/run${i_CRON_QUERY}`);
  const childPid = await world.nextStackChild;
  return { created, triggered, taskId, childPid };
}
