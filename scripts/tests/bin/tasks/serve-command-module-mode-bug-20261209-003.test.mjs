// BUG-20261209-003 看板与它启动的命令是否同模式没有用例保护：护栏用例（断言现有正确行为，预计全绿）。
// 覆盖面：beta 看板经命令模块（POST /api/cli/run）下发的命令使用服务同目录入口并真实执行（EXPECT-01）；
// 命令模块下发的 serve 判定 beta 模式，缺省端口档 7777 与显式端口档均正确传给守护进程（EXPECT-02）；
// 默认模式看板下发的 serve 使用 node_modules 安装产物入口、判定 default（EXPECT-03）；调度配置的回执
// CLI 路径（/api/dispatch/settings 的 atbCli 字段）与看板自身入口一致且两种模式都成立（EXPECT-04，随
// EXPECT-02 / EXPECT-03 的看板分别断言）；命令模块子进程的启动通道与模式一致性（EXPECT-05）。
// 入口口径：beta 看板经宿主终端工具以 node 运行真实源码入口 scripts/atb.mjs serve（package.json bin
// 声明 atb → bin/atb 的入口文件，模拟开发者在检出工作区起服务）；默认模式看板经安装形态 atb serve 命令
// 启动（bin/atb 包装器 → npm 安装产物，物理路径含 node_modules 段）。命令模块经看板公开接口下发；
// 独立观测经 /api/cli/run-status、/api/health、/api/dispatch/settings 公开接口与虚拟子进程 spawn 账本
//（argv / 显式 env）完成，不 Mock 自研业务步骤。
// 端口与环境边界：lite-server mock 的 listen 是真实绑定，本机 7777/8888 常被在跑看板占用——看板一律
// 以真实空闲端口显式启动；显式端口档的下发让 serve 真实完成启动（真实空闲端口上起内存健康闸门应答
// 探活）；缺省 7777 档只拦截记录守护进程 spawn（端口不真绑，serve 探活失败后自然退出，退出码不参与
// 断言）。mock 世界 spawn 未传 env 时子进程环境走世界单轨（不继承发起进程的环境视图），「看板环境
// ATB_PORT 被下发子进程沿用后复用实例」在生产成立、在 mock 世界不可观察，以「守护进程 env 账本 +
// 子进程 spawn 未传 env 覆盖」两事实覆盖该语义（EXPECT-05，详见 test-cases.md 边界说明）。
// BUG-20261216-015 G2 起世界环境在装配处显式声明（剔除 ATB_PORT / ATB_MODE / ATB_SERVICE_LOG），
// 世界单轨不再隐式同源发起进程环境——由在跑看板服务派生的定时测试不再污染缺省档判定。
// REQ-20261222-006 装配适配（分析轮）：单实例闸门按实例登记文件裁决，看板自身的每次 serve 启动
// 各携带独立的 ATB_SERVER_REGISTRY 登记路径（内存卷，f_nextServerRegistry）——文件级世界里多次
// 真启动互不误判「已有实例」，断言与验证意图不变；命令模块下发的 serve 子进程不带 env 覆盖
//（EXPECT-05 既有断言），其环境走世界单轨（无 ATB_SERVER_REGISTRY）读缺省登记路径，而缺省路径
// 在本文件无人写入（看板守护登记随各自独立路径、下发的守护 spawn 一律被拦截不真启动），闸门
// 同样放行，下发的 serve 仍验证原有意图（模式判定 / 端口档 / 回执 CLI 路径）。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';
// REQ-20261211-001 的虚拟时钟驱动等待已由 REQ-20261217-008 修订：冻结时钟下 spawn 的 serve 用共享
// 「解冻 → 真实时钟等待 → 重冻结」窗口（i_runServeOnRealClock），拨动驱动退役。
import { i_mockServeClock, i_runServeOnRealClock } from '../../lib/serve-clock.mjs';

// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node 供 CLI / 守护 / 命令模块子进程，
// os 供 bin/atb 包装器的 sh 解释执行。
t_installNodeCommands();
t_installOsCommands();

const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url)); // scripts/tests/bin/tasks → 仓库根
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')));
// 宿主钩子夹具根（mock-agent 导入时已在真实盘备好守卫副本与 node_modules 符号链），一并走真实盘。
const f_HOOK_TMP_ROOT = path.dirname(i_hookPluginRoot());
const f_REPO_ENTRY = path.join(f_REPO, 'scripts', 'atb.mjs');
const f_REPO_SERVER = path.join(f_REPO, 'scripts', 'server.mjs');

// 安装形态源码根：mock 前在真实临时目录按 npm 产物布局备好（bin/atb + scripts 入口 + lib/web/node_modules
// 软链回真实仓库）。atb.mjs / server.mjs 必须是真实副本：模式判定按入口真实路径认 node_modules 段，
// 符号链接回仓库会被判成 beta，不复现安装形态。
const f_CMDSTART = liteFs.realpathSync(liteFs.mkdtempSync(path.join(liteOs.tmpdir(), 'atb-cmdstart-bug-20261209-003-')));
const f_CMDSTART_PKG = path.join(f_CMDSTART, 'node_modules', 'agent-team-board');
const f_CMD_ENTRY = path.join(f_CMDSTART_PKG, 'scripts', 'atb.mjs');
const f_CMD_SERVER = path.join(f_CMDSTART_PKG, 'scripts', 'server.mjs');
const f_CMD_PREFIX = '/mock/cmdstart-bug-20261209-003'; // 安装形态源码根的全局安装前缀（内存卷）
{
  liteFs.mkdirSync(path.join(f_CMDSTART_PKG, 'bin'), { recursive: true });
  liteFs.mkdirSync(path.join(f_CMDSTART_PKG, 'scripts'), { recursive: true });
  liteFs.copyFileSync(path.join(f_REPO, 'bin', 'atb'), path.join(f_CMDSTART_PKG, 'bin', 'atb'));
  liteFs.writeFileSync(path.join(f_CMDSTART_PKG, 'package.json'), JSON.stringify({ name: 'agent-team-board', version: '0.3.15', bin: { atb: 'bin/atb' } }));
  liteFs.copyFileSync(f_REPO_ENTRY, f_CMD_ENTRY);
  liteFs.copyFileSync(f_REPO_SERVER, f_CMD_SERVER);
  liteFs.symlinkSync(path.join(f_REPO, 'scripts', 'lib'), path.join(f_CMDSTART_PKG, 'scripts', 'lib'));
  liteFs.symlinkSync(path.join(f_REPO, 'scripts', 'web'), path.join(f_CMDSTART_PKG, 'scripts', 'web'));
  liteFs.symlinkSync(path.join(f_REPO, 'node_modules'), path.join(f_CMDSTART_PKG, 'node_modules'));
}

// 文件级 mock 世界：真实仓库、litenvi 库、安装形态源码根与钩子夹具根走真实盘，业务数据全落内存卷。
liteFs.t_mock({ exclude: [f_REPO, f_LIB, f_CMDSTART, f_HOOK_TMP_ROOT] });
liteHttp.t_mock();
liteServer.t_mock();
liteChildProcess.t_mock();
// 世界环境显式剔除 ATB_PORT / ATB_MODE / ATB_SERVICE_LOG（BUG-20261216-015 G2）：定时测试常由
// 在跑看板服务派生，发起进程环境带这三个 ATB 语义变量；liteProcess 世界环境缺省与真实 process.env
// 同源（t_mock 未传 env 时），会经「spawn 未传 env 即完整继承」通道穿透进命令模块下发的 serve
// 子进程，把「beta 缺省档 7777」判定污染成继承端口（本机 8888 beta 服务派生时实测 '8888' !== '7777'）。
// 剔除后其余变量保持同源，被测 serve 的端口解析逻辑不变；未来看板服务若注入新的 ATB_ 变量并影响
// 用例，按同一口径在此扩充剔除清单。
const f_ISOLATED_ENV = { ...process.env };
delete f_ISOLATED_ENV.ATB_PORT;
delete f_ISOLATED_ENV.ATB_MODE;
delete f_ISOLATED_ENV.ATB_SERVICE_LOG;
liteProcess.t_mock({ cwd: '/mock', env: f_ISOLATED_ENV });
liteFs.mkdirSync('/tmp', { recursive: true }); // serve 守护日志 openSync('/tmp/...','a') 需父目录存在

// 进程级收尾：内存门面统一交还，再清理真实临时目录。
after(async () => {
  liteChildProcess.t_unmock();
  liteProcess.t_unmock();
  liteServer.t_unmock();
  liteHttp.t_unmock();
  liteFs.t_unmock();
  liteFs.rmSync(f_CMDSTART, { recursive: true, force: true });
});

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭），供内存看板声明监听。
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：播种一个最小看板项目（数据/运行时骨架 + 项目根 package.json），packageName 决定它是否被
// 识别为 agent-team-board 项目（beta 模式项目闸门据此放行）。
function f_seedBoardProject(root, packageName) {
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'requirements'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'bugs'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'runtime', 'status'), { recursive: true });
  liteFs.writeFileSync(path.join(root, 'agent-team-board', 'runtime', 'config.json'), JSON.stringify({ version: 1, date: '20261210', counters: { requirement: 0, bug: 0 } }));
  liteFs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: packageName, version: '1.0.0', private: true }));
}

// 私有：播种项目注册表（各用例独立注册表文件，互不串写）。
function f_seedRegistry(file, projects) {
  liteFs.mkdirSync(path.dirname(file), { recursive: true });
  liteFs.writeFileSync(file, JSON.stringify({ version: 1, projects }));
}

// REQ-20261222-006 单实例闸门装配：看板自身的每次 serve 启动生成独立的实例登记路径
//（ATB_SERVER_REGISTRY，规格「检测方式」的测试覆盖项）——文件级 mock 世界里多次真启动互不串写
// 登记，闸门各自看到「没有实例」，既有场景与断言保持原意图。
let f_serverRegistrySeq = 0;
function f_nextServerRegistry() {
  f_serverRegistrySeq += 1;
  return `/mock/bug-20261209-003/server-instance/server-${f_serverRegistrySeq}.json`;
}

// 私有：源码启动——宿主终端工具直接以 node 运行真实源码入口（不经安装包装器），显式端口（真实空闲
// 端口；缺省 7777 档由 EXPECT-02 的拦截观测覆盖，不真绑）。守卫钩子经钩子夹具根的真实副本放行非写入
// 命令，无需复位钩子世界（复位会重建内存卷，抹掉 /tmp 与本文件的排除清单）。
async function f_betaServe(projectRoot, registryFile, port) {
  const env = { ATB_REGISTRY: registryFile, ATB_PORT: String(port), ATB_SERVER_REGISTRY: f_nextServerRegistry() };
  const agent = i_createMockAgent({ projectRoot, env });
  const outcome = await agent.bash(`node '${f_REPO_ENTRY}' serve`);
  if (outcome.blocked) return { exitCode: null, stdout: '', stderr: `钩子拦截：${outcome.reason}` };
  return outcome.result;
}

// 私有：命令启动——把安装形态源码根按 npm 全局流程装进内存前缀，再经声明的 atb 命令运行 serve
// （显式端口，由环境 ATB_PORT 传入）。
async function f_defaultServe(projectRoot, registryFile, port) {
  const bin = path.join(f_CMD_PREFIX, 'bin');
  if (!liteFs.existsSync(path.join(bin, 'atb'))) {
    const installed = liteChildProcess.spawnSync('npm', ['install', '-g', f_CMDSTART_PKG, '--prefix', f_CMD_PREFIX], { cwd: f_CMDSTART_PKG, encoding: 'utf8' });
    if (installed.status !== 0) throw new Error(`安装形态源码根安装失败：${installed.stderr || installed.stdout}`);
  }
  const baseEnv = { ...f_ISOLATED_ENV, ATB_REGISTRY: registryFile, ATB_SERVER_REGISTRY: f_nextServerRegistry(), PATH: bin + path.delimiter + f_ISOLATED_ENV.PATH };
  const env = { ...baseEnv, ATB_PORT: String(port) };
  const child = liteChildProcess.spawn('atb', ['serve'], { cwd: projectRoot, env });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const closed = await liteChildProcess.waitForClose(child);
  return { exitCode: closed.code, stdout, stderr };
}

// 私有：从 serve 启动输出解析服务地址端口；解析不到返回 null（交由用例断言给出诊断）。
function f_portFromStdout(stdout) {
  const matched = /http:\/\/127\.0\.0\.1:(\d+)/.exec(String(stdout));
  return matched ? matched[1] : null;
}

// 私有：对指定端口请求健康接口，网络错误转成 ok:false（由用例断言给出诊断，不作为环境异常逸出）。
function f_health(port) {
  return new Promise((resolve) => {
    const request = liteHttp.get(`http://127.0.0.1:${port}/api/health`, (response) => {
      let text = '';
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch { json = null; }
        resolve({ ok: response.statusCode === 200, status: response.statusCode, json, text });
      });
    });
    request.on('error', (error) => resolve({ ok: false, error: String(error && error.message ? error.message : error) }));
  });
}

// 私有：对指定端口发一次看板公开接口请求，JSON 回包解析为 { status, json, text }。
function f_api(port, method, pathname, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const request = liteHttp.request({
      hostname: '127.0.0.1', port, path: pathname, method,
      headers: payload ? { 'content-type': 'application/json' } : {},
    }, (response) => {
      let text = '';
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch { json = null; }
        resolve({ status: response.statusCode, json, text });
      });
    });
    request.on('error', reject);
    if (payload) request.write(payload);
    request.end();
  });
}

// 私有：命令模块下发（POST /api/cli/run?project=，白名单命令 + 服务端注入 --dir）。
async function f_dispatchCli(port, projectRoot, command, args) {
  return f_api(port, 'POST', `/api/cli/run?project=${encodeURIComponent(projectRoot)}`, { command, args });
}

// 私有：读命令模块执行记录（GET /api/cli/run-status?project=）。
async function f_cliJob(port, projectRoot) {
  const response = await f_api(port, 'GET', `/api/cli/run-status?project=${encodeURIComponent(projectRoot)}`);
  return response.json;
}

// 私有：等待一次下发落定——先等子进程命令完成信号（账本捕获的 runBuiltin Promise），再轮询执行
// 记录直到 running 离开 true（REQ-20261217-008：事件循环让路排空改 expect.poll，等可观察条件）。
async function f_waitSettled(port, projectRoot, done) {
  await done;
  let job = null;
  await expect.poll(async () => {
    job = await f_cliJob(port, projectRoot);
    return job && job.running === false;
  }, { timeout: 10_000, message: '下发命令应落定（run-status 的 running 离开 true）' }).toBe(true);
  return job;
}

// 私有：内存健康闸门——serve 冷启动后以 200ms 间隔探活显式端口，闸门（真实空闲端口上的内存服务）
// 应答 /api/health 让 serve 走完正常启动路径。仅用于显式端口档；缺省 7777 档不真绑端口、不起闸门。
// 返回关闭函数。
async function f_startHealthGate(port, mode) {
  const server = liteServer.createServer((request, response) => {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ ok: true, mode, startedAt: new Date().toISOString(), pid: 1 }));
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
  return () => new Promise((resolve) => server.close(resolve));
}

// 私有：node 子进程 spawn 账本。记录每次 node 运行的 argv 与显式 env（spawn 未传 env 时记 null——
// 「未传 env 即完整继承发起进程环境」是生产子进程拿到看板模式环境的通道，账本如实保留该形态）；
// 命令模块子进程（argv 含服务端注入 --dir 的 atb.mjs 入口）额外记完成信号供用例等待；可选拦截守护
// 进程 spawn（命中即触发回调后回成功包，不真执行；回调可按 spawn 端口起真实空闲端口健康闸门）。
// 账本只做装配与观测，断言留在用例体内。
function f_nodeLedger(t) {
  const runs = [];
  const daemonSpawns = [];
  const dispatches = [];
  const gates = new Set();
  let interceptDaemons = false;
  let onDaemonHit = null;
  mgr.command('node').t_onRun(async (call, runBuiltin) => {
    const argv = (call.argv || []).map(String);
    const env = call.options && call.options.env ? { ...call.options.env } : null;
    if (argv.some((a) => a.endsWith('server.mjs'))) {
      daemonSpawns.push({ argv, env });
      if (interceptDaemons) {
        if (onDaemonHit) await onDaemonHit({ argv, env });
        return { status: 0, stdout: '', stderr: '' };
      }
    } else if (argv[0] && argv[0].endsWith('scripts/atb.mjs') && argv.includes('--dir')) {
      const entry = { argv, env, done: runBuiltin() };
      dispatches.push(entry);
      return entry.done;
    }
    runs.push({ argv, env });
    return runBuiltin();
  });
  t.after(async () => {
    mgr.command('node').t_onRun(null);
    for (const close of [...gates]) await close();
    gates.clear();
  });
  return {
    runs, daemonSpawns, dispatches,
    armDaemonIntercept(onHit) { onDaemonHit = onHit; interceptDaemons = true; },
    addGate(close) { gates.add(close); },
    async closeGates() { for (const close of [...gates]) await close(); gates.clear(); },
  };
}

// 私有：武装显式端口档的守护进程拦截，返回「宿主侧起闸门」的异步函数。拦截命中只记账并发信号；
// 闸门必须由宿主侧创建——拦截回调运行在下发子进程的执行上下文里，在其中创建的闸门会被登记进该
// 子进程的运行态资源集，子进程要等闸门关闭才能结束、闸门又在等子进程落定才创建/关闭，互相等待。
// 用法：const armGate = f_armGateBySpawnPort(ledger, mode); 下发后调用 armGate()（不立即 await），
// 等下发落定后再 await 它。
function f_armGateBySpawnPort(ledger, mode) {
  const hits = [];
  let notify = null;
  ledger.armDaemonIntercept((record) => {
    hits.push(record);
    if (notify) {
      const resolve = notify;
      notify = null;
      resolve();
    }
  });
  return async () => {
    if (!hits.length) await new Promise((resolve) => { notify = resolve; });
    const record = hits.shift();
    const gatePort = Number(record.env && record.env.ATB_PORT);
    assert.ok(Number.isInteger(gatePort) && gatePort > 0, `被拦守护进程应携带 ATB_PORT：${JSON.stringify(record.env)}`);
    ledger.addGate(await f_startHealthGate(gatePort, mode));
  };
}

/**
 * 场景：beta 看板经命令模块下发只读命令 list，服务端用服务同目录入口真实执行（EXPECT-01）。
 * 输入：【文件】内存卷中的 agent-team-board 项目与独立注册表；【命令】宿主终端工具以 node 源码入口
 *       serve（显式端口）起 beta 看板；【接口】命令模块下发 list --json 与执行记录查询；【观测】node
 *       子进程 spawn 账本。
 * 预期：下发回包展示与实际下发同构的命令行；账本记录的子进程入口是服务同目录的 atb.mjs 绝对路径
 *       （非 PATH 解析的裸 atb），参数为命令 tokens + 服务端注入的 --dir；执行记录退出码 0 且 stdout
 *       为真实 list --json 输出（count/items 与看板数据一致）。
 * 单号：BUG-20261209-003（EXPECT-01）。
 */
test('SC-BUG-20261209-003-01 命令模块下发命令使用服务同目录入口', async function testCommandModuleUsesOwnEntry(t) {
  const projectRoot = '/mock/atb-bug-20261209-003-beta-01';
  const registryFile = '/mock/bug-20261209-003/registry-beta-01.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `beta 看板应启动成功：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const boardPort = Number(f_portFromStdout(serve.stdout));
  assert.ok(boardPort > 0, `启动输出应包含服务地址：stdout=${serve.stdout}`);
  const health = await f_health(boardPort);
  assert.ok(health.ok, `健康接口应可访问（端口 ${boardPort}）：${health.error || health.status || ''}`);
  assert.equal(health.json && health.json.mode, 'beta', `前置：看板应为 beta 模式：${JSON.stringify(health.json)}`);
  const ledger = f_nodeLedger(t);
  // 预期 1：观测从下发开始，此前没有命令模块子进程
  assert.equal(ledger.dispatches.length, 0, '观测开始前不应有命令模块子进程');
  // 输入：命令模块下发 list --json
  const dispatched = await f_dispatchCli(boardPort, projectRoot, 'list', ['--json']);
  assert.equal(dispatched.status, 200, `下发应被接受：${JSON.stringify(dispatched.json)}`);
  // 预期 2：回包展示与实际下发同构的命令行（atb + tokens + 服务端注入的 --dir）
  assert.deepEqual(dispatched.json.argv, ['atb', 'list', '--json', '--dir', projectRoot], `回包命令行应与下发同构：${JSON.stringify(dispatched.json)}`);
  // 预期 3：实际启动的子进程入口是服务同目录的 atb.mjs 绝对路径（非 PATH 解析的裸 atb）
  assert.equal(ledger.dispatches.length, 1, '一次下发应恰好启动一个命令子进程');
  assert.equal(ledger.dispatches[0].argv[0], f_REPO_ENTRY, `子进程入口应为服务同目录 atb.mjs：${ledger.dispatches[0].argv[0]}`);
  assert.deepEqual(ledger.dispatches[0].argv.slice(1), ['list', '--json', '--dir', projectRoot], `子进程参数应为 tokens + 注入 --dir：${JSON.stringify(ledger.dispatches[0].argv)}`);
  // 预期 4：命令真实执行完成，退出码 0，stdout 为真实 list 输出（独立事实，非回包回显）
  const job = await f_waitSettled(boardPort, projectRoot, ledger.dispatches[0].done);
  assert.ok(job && job.running === false, `执行应已落定：${JSON.stringify(job)}`);
  assert.equal(job.exitCode, 0, `list 应真实执行成功：stdout=${job.stdout} stderr=${job.stderr}`);
  assert.deepEqual(JSON.parse(job.stdout), { count: 0, items: [] }, `stdout 应为真实 list --json 输出：${job.stdout}`);
});

/**
 * 场景：beta 看板（源码入口、显式端口启动）经命令模块下发 serve：不带端口时按 beta 模式取缺省端口
 * 7777（拦截守护进程 spawn 直接观测其环境，端口不真绑），显式 --port 指向空闲端口时 serve 真实完成
 * 启动，模式始终为 beta（EXPECT-02）；调度配置的回执 CLI 路径与服务同目录入口一致（EXPECT-04 beta 侧）；
 * REQ-20261211-001 起不带端口档的 serve 启动等待经 lite-timer 落在虚拟时钟上、逐轮驱动到退出，
 * 不再真实等待约 5 秒，显式端口档保持真实落定。
 * 输入：【文件】内存卷中的 agent-team-board 项目与独立注册表；【命令】宿主终端工具以 node 源码入口
 *       serve（显式端口）起 beta 看板；【接口】命令模块两次下发 serve（一次不带端口、一次显式
 *       --port）与派发配置查询；【时钟】不带端口档经 lite-timer 虚拟时钟（驱动后还原）；【观测】守护
 *       进程 spawn 账本与真实空闲端口健康闸门。
 * 预期：不带端口档的 serve 在虚拟时钟逐轮推进后退出（等待不再挂在原生定时器上），传给新守护进程
 *       ATB_MODE=beta、ATB_PORT=7777（beta 缺省档，直接观察）；显式端口的 serve 传给新守护进程
 *       ATB_MODE=beta、ATB_PORT=显式值；两次的守护进程入口都是服务同目录的 server.mjs，serve 子进程
 *       入口都是服务同目录 atb.mjs；显式端口档 serve 走完正常启动路径（探活通过、成功退出）；调度
 *       配置 atbCli 为源码入口绝对路径且文件真实存在。
 * 单号：BUG-20261209-003（EXPECT-02、EXPECT-04）· REQ-20261211-001（SC-03，驱动方式修订）。
 */
test('SC-BUG-20261209-003-02 命令模块下发serve仍为beta模式', async function testCommandServeStaysBeta(t) {
  const projectRoot = '/mock/atb-bug-20261209-003-beta-02';
  const registryFile = '/mock/bug-20261209-003/registry-beta-02.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const ledger = f_nodeLedger(t);
  const boardPort = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, boardPort);
  assert.equal(serve.exitCode, 0, `beta 看板应启动成功：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const health = await f_health(boardPort);
  assert.ok(health.ok, `健康接口应可访问（端口 ${boardPort}）：${health.error || health.status || ''}`);
  assert.equal(health.json && health.json.mode, 'beta', `前置：看板应为 beta 模式：${JSON.stringify(health.json)}`);
  // 预期 1：看板自身守护进程以 beta 模式与显式端口启动（serve 传入的环境，作为模式基线）
  assert.equal(ledger.daemonSpawns.length, 1, `应只有看板自身一次守护进程启动：${JSON.stringify(ledger.daemonSpawns)}`);
  assert.equal(ledger.daemonSpawns[0].env && ledger.daemonSpawns[0].env.ATB_MODE, 'beta', `看板守护进程环境 ATB_MODE 应为 beta：${JSON.stringify(ledger.daemonSpawns[0].env)}`);
  assert.equal(ledger.daemonSpawns[0].env && ledger.daemonSpawns[0].env.ATB_PORT, String(boardPort), `看板守护进程环境 ATB_PORT 应为显式端口：${JSON.stringify(ledger.daemonSpawns[0].env)}`);
  // 输入：命令模块不带端口下发 serve（拦截守护进程 spawn：端口不真绑、不起闸门，serve 探活失败后
  // 自然退出，退出码不参与断言）。REQ-20261217-008：下发的 serve 子进程 spawn 在冻结时钟下，其
  // 轮询定时器必须落在解冻之后——「下发 → spawn → 等待子进程落定」整体放进共享解冻窗口（解冻
  // 先于下发触发的 spawn，serve 排下的轮询定时器走原生透传），等待真实走完（25×200ms 约 5 秒），
  // 窗口结束时钟冻结回起点，后续显式端口档不受影响。
  ledger.armDaemonIntercept(async () => {});
  i_mockServeClock(t);
  await i_runServeOnRealClock(async () => {
    const defaulted = await f_dispatchCli(boardPort, projectRoot, 'serve', []);
    assert.equal(defaulted.status, 200, `下发应被接受：${JSON.stringify(defaulted.json)}`);
    await Promise.resolve(ledger.dispatches[0].done);
  });
  assert.equal(ledger.dispatches.length, 1, '缺省端口下发应启动一个 serve 子进程');
  // done 已在窗口内等到；run-status 落账经可观察条件轮询（重冻结后查询，不依赖时钟）
  const defaultedJob = await f_waitSettled(boardPort, projectRoot, Promise.resolve());
  // 预期 2：不带端口的 serve 判定 beta 模式，缺省端口档 7777 直接观察（传给新守护进程的环境）
  assert.ok(defaultedJob && defaultedJob.running === false, `缺省端口下发应已落定：${JSON.stringify(defaultedJob)}`);
  const defaultedSpawn = ledger.daemonSpawns[1];
  assert.ok(defaultedSpawn, '缺省端口下发应新起一次守护进程（被拦截观测）');
  assert.equal(defaultedSpawn.argv[0], f_REPO_SERVER, `守护进程入口应为服务同目录 server.mjs：${defaultedSpawn.argv[0]}`);
  assert.equal(defaultedSpawn.env && defaultedSpawn.env.ATB_MODE, 'beta', `缺省档守护进程 ATB_MODE 应为 beta：${JSON.stringify(defaultedSpawn.env)}`);
  assert.equal(defaultedSpawn.env && defaultedSpawn.env.ATB_PORT, '7777', `缺省档守护进程 ATB_PORT 应为 beta 缺省 7777：${JSON.stringify(defaultedSpawn.env)}`);
  // 输入：命令模块显式 --port 指向空闲端口下发 serve（拦截守护进程 spawn，宿主侧按其 ATB_PORT 起
  // 真实空闲端口健康闸门应答探活）。REQ-20261217-008：本用例时钟在缺省档窗口结束后保持冻结，
  // 下发的 serve 子进程首轮 200ms 睡眠必须落在解冻之后——「下发 → 等待子进程落定」整体放进解冻
  // 窗口（闸门应答后探活成功退出），窗口结束时钟重冻结，run-status 落账查询不依赖时钟。
  const freshPort = await f_freePort();
  await i_runServeOnRealClock(async () => {
    const fresh = await f_dispatchCli(boardPort, projectRoot, 'serve', ['--port', String(freshPort)]);
    assert.equal(fresh.status, 200, `下发应被接受：${JSON.stringify(fresh.json)}`);
    const gateReady = f_armGateBySpawnPort(ledger, 'beta')();
    await Promise.resolve(ledger.dispatches[1].done);
    await gateReady;
  });
  await ledger.closeGates();
  const freshJob = await f_waitSettled(boardPort, projectRoot, Promise.resolve());
  // 预期 3：显式端口的 serve 判定 beta 模式，端口为显式值，守护进程入口不变
  assert.ok(freshJob && freshJob.running === false, `显式端口下发应已落定：${JSON.stringify(freshJob)}`);
  assert.equal(freshJob.exitCode, 0, `serve 应成功退出：stdout=${freshJob.stdout} stderr=${freshJob.stderr}`);
  assert.match(freshJob.stdout, /已后台启动/, `应走冷启动成功路径：stdout=${freshJob.stdout}`);
  assert.equal(ledger.dispatches[1].argv[0], f_REPO_ENTRY, `serve 子进程入口应为服务同目录 atb.mjs：${ledger.dispatches[1].argv[0]}`);
  assert.equal(ledger.daemonSpawns.length, 3, `显式端口下发应再起一次守护进程（被拦截观测）：${JSON.stringify(ledger.daemonSpawns)}`);
  const freshSpawn = ledger.daemonSpawns[2];
  assert.equal(freshSpawn.argv[0], f_REPO_SERVER, `守护进程入口应为服务同目录 server.mjs：${freshSpawn.argv[0]}`);
  assert.equal(freshSpawn.env && freshSpawn.env.ATB_MODE, 'beta', `显式档守护进程 ATB_MODE 应为 beta：${JSON.stringify(freshSpawn.env)}`);
  assert.equal(freshSpawn.env && freshSpawn.env.ATB_PORT, String(freshPort), `显式档守护进程 ATB_PORT 应为显式端口：${JSON.stringify(freshSpawn.env)}`);
  // 预期 4：调度配置的回执 CLI 路径（atbCli）为源码入口绝对路径且文件真实存在（EXPECT-04 beta 侧）
  const settings = await f_api(boardPort, 'GET', `/api/dispatch/settings?project=${encodeURIComponent(projectRoot)}`);
  assert.equal(settings.status, 200, `派发配置应可读：${JSON.stringify(settings.json)}`);
  assert.equal(settings.json.atbCli, f_REPO_ENTRY, `回执 CLI 路径应为源码入口绝对路径：${settings.json.atbCli}`);
  assert.ok(liteFs.statSync(settings.json.atbCli).isFile(), `回执 CLI 路径应指向真实文件：${settings.json.atbCli}`);
});

/**
 * 场景：默认模式看板（安装形态 atb serve 启动，入口在 node_modules 产物内）经命令模块显式 --port
 * 下发 serve：子进程入口与守护进程入口都在安装产物内，判定 default（EXPECT-03）；调度配置的回执 CLI
 * 路径指向安装产物入口（EXPECT-04 默认侧）。
 * 输入：【文件】内存卷中的普通看板项目（plain-app）与独立注册表；【命令】npm 全局安装形态的 atb serve
 *       （显式端口）；【接口】命令模块下发 serve 与派发配置查询；【观测】守护进程 spawn 账本（命中
 *       拦截）与按 spawn 端口起的真实空闲端口健康闸门。
 * 预期：看板自身守护进程环境 ATB_MODE=default；下发 serve 的子进程入口为 node_modules 产物内
 *       atb.mjs，新守护进程入口为同目录 server.mjs，ATB_MODE=default、ATB_PORT=显式端口；serve 走完
 *       正常启动路径（探活通过、成功退出）；调度配置 atbCli 为安装产物入口绝对路径且文件真实存在。
 * 单号：BUG-20261209-003（EXPECT-03、EXPECT-04）。
 */
test('SC-BUG-20261209-003-03 命令模块下发serve用安装产物入口判定default', async function testCommandServeUsesInstalledEntryDefaultMode(t) {
  const projectRoot = '/mock/atb-bug-20261209-003-default-03';
  const registryFile = '/mock/bug-20261209-003/registry-default-03.json';
  f_seedBoardProject(projectRoot, 'plain-app');
  f_seedRegistry(registryFile, [projectRoot]);
  const ledger = f_nodeLedger(t);
  const boardPort = await f_freePort();
  const serve = await f_defaultServe(projectRoot, registryFile, boardPort);
  assert.equal(serve.exitCode, 0, `默认模式看板应启动成功：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const servedPort = Number(f_portFromStdout(serve.stdout));
  assert.ok(servedPort > 0, `启动输出应包含服务地址：stdout=${serve.stdout}`);
  const health = await f_health(servedPort);
  assert.ok(health.ok, `健康接口应可访问（端口 ${servedPort}）：${health.error || health.status || ''}`);
  assert.equal(health.json && health.json.mode, 'default', `前置：看板应为默认模式：${JSON.stringify(health.json)}`);
  // 预期 1：看板自身守护进程以默认模式启动（serve 传入的环境，作为模式基线）
  assert.equal(ledger.daemonSpawns.length, 1, `应只有看板自身一次守护进程启动：${JSON.stringify(ledger.daemonSpawns)}`);
  assert.equal(ledger.daemonSpawns[0].env && ledger.daemonSpawns[0].env.ATB_MODE, 'default', `看板守护进程环境 ATB_MODE 应为 default：${JSON.stringify(ledger.daemonSpawns[0].env)}`);
  // 输入：命令模块显式 --port 指向空闲端口下发 serve（拦截守护进程 spawn，按其 ATB_PORT 起健康闸门）
  // 输入：命令模块显式 --port 指向空闲端口下发 serve（拦截守护进程 spawn，宿主侧按其 ATB_PORT 起
  // 真实空闲端口健康闸门应答探活）
  const armGate = f_armGateBySpawnPort(ledger, 'default');
  const freshPort = await f_freePort();
  const fresh = await f_dispatchCli(servedPort, projectRoot, 'serve', ['--port', String(freshPort)]);
  assert.equal(fresh.status, 200, `下发应被接受：${JSON.stringify(fresh.json)}`);
  const gateReady = armGate();
  const freshJob = await f_waitSettled(servedPort, projectRoot, ledger.dispatches[0].done);
  await gateReady;
  await ledger.closeGates();
  // 预期 2：serve 子进程入口是 node_modules 产物内的 atb.mjs
  assert.ok(freshJob && freshJob.running === false, `显式端口下发应已落定：${JSON.stringify(freshJob)}`);
  assert.equal(ledger.dispatches.length, 1, '一次下发应恰好启动一个命令子进程');
  assert.equal(ledger.dispatches[0].argv[0], f_CMD_ENTRY, `serve 子进程入口应为安装产物内 atb.mjs：${ledger.dispatches[0].argv[0]}`);
  assert.ok(ledger.dispatches[0].argv[0].includes(`${path.sep}node_modules${path.sep}`), `入口路径应位于 node_modules 内：${ledger.dispatches[0].argv[0]}`);
  // 预期 3：新守护进程入口为同目录 server.mjs，判定 default、端口为显式值
  assert.equal(ledger.daemonSpawns.length, 2, `显式端口下发应新起一次守护进程（被拦截观测）：${JSON.stringify(ledger.daemonSpawns)}`);
  const freshSpawn = ledger.daemonSpawns[1];
  assert.equal(freshSpawn.argv[0], f_CMD_SERVER, `守护进程入口应为安装产物同目录 server.mjs：${freshSpawn.argv[0]}`);
  assert.equal(freshSpawn.env && freshSpawn.env.ATB_MODE, 'default', `新守护进程 ATB_MODE 应为 default：${JSON.stringify(freshSpawn.env)}`);
  assert.equal(freshSpawn.env && freshSpawn.env.ATB_PORT, String(freshPort), `新守护进程 ATB_PORT 应为显式端口：${JSON.stringify(freshSpawn.env)}`);
  // 预期 4：serve 走完正常启动路径（探活通过、成功退出）
  assert.equal(freshJob.exitCode, 0, `serve 应成功退出：stdout=${freshJob.stdout} stderr=${freshJob.stderr}`);
  assert.match(freshJob.stdout, /已后台启动/, `应走冷启动成功路径：stdout=${freshJob.stdout}`);
  // 预期 5：调度配置的回执 CLI 路径为安装产物入口绝对路径且文件真实存在（EXPECT-04 默认侧）
  const settings = await f_api(servedPort, 'GET', `/api/dispatch/settings?project=${encodeURIComponent(projectRoot)}`);
  assert.equal(settings.status, 200, `派发配置应可读：${JSON.stringify(settings.json)}`);
  assert.equal(settings.json.atbCli, f_CMD_ENTRY, `回执 CLI 路径应为安装产物入口绝对路径：${settings.json.atbCli}`);
  assert.ok(liteFs.statSync(settings.json.atbCli).isFile(), `回执 CLI 路径应指向真实文件：${settings.json.atbCli}`);
});

/**
 * 场景：beta 看板（显式端口启动）经命令模块下发的子进程，其启动通道与模式判定和看板环境一致
 *（EXPECT-05）。
 * 输入：【文件】内存卷中的 agent-team-board 项目与独立注册表；【命令】宿主终端工具以 node 源码入口
 *       serve（显式端口）起 beta 看板；【接口】命令模块先后下发 list 与显式 --port 的 serve；【观测】
 *       node 子进程 spawn 账本（serve 的守护进程 spawn 命中拦截）与真实空闲端口健康闸门；看板健康
 *       接口的模式字段作为环境侧事实。
 * 预期：看板自身守护进程环境携带 serve 传入的 ATB_MODE=beta 与 ATB_PORT=显式端口；命令模块子进程的
 *       spawn 不带 env 覆盖（生产语义即完整继承发起进程环境——看板模式环境由此通道到达子进程）；显式
 *       端口下发 serve 传给新守护进程的 ATB_MODE=beta 与看板健康接口的模式一致（不存在「路径判定与
 *       环境变量不一致」的形态）。
 * 单号：BUG-20261209-003（EXPECT-05）。
 */
test('SC-BUG-20261209-003-04 命令模块子进程启动通道与模式判定和看板环境一致', async function testCommandChildMatchesBoardModeEnv(t) {
  const projectRoot = '/mock/atb-bug-20261209-003-beta-04';
  const registryFile = '/mock/bug-20261209-003/registry-beta-04.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const ledger = f_nodeLedger(t);
  const boardPort = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, boardPort);
  assert.equal(serve.exitCode, 0, `beta 看板应启动成功：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const health = await f_health(boardPort);
  assert.ok(health.ok, `健康接口应可访问（端口 ${boardPort}）：${health.error || health.status || ''}`);
  assert.equal(health.json && health.json.mode, 'beta', `前置：看板应为 beta 模式：${JSON.stringify(health.json)}`);
  // 预期 1：看板自身守护进程环境携带 serve 传入的显式端口与 beta 模式
  assert.equal(ledger.daemonSpawns.length, 1, `应只有看板自身一次守护进程启动：${JSON.stringify(ledger.daemonSpawns)}`);
  assert.equal(ledger.daemonSpawns[0].env && ledger.daemonSpawns[0].env.ATB_PORT, String(boardPort), `看板守护进程环境 ATB_PORT 应为显式端口：${JSON.stringify(ledger.daemonSpawns[0].env)}`);
  assert.equal(ledger.daemonSpawns[0].env && ledger.daemonSpawns[0].env.ATB_MODE, 'beta', `看板守护进程环境 ATB_MODE 应为 beta：${JSON.stringify(ledger.daemonSpawns[0].env)}`);
  // 输入：命令模块下发 list（观测子进程启动通道）
  const dispatched = await f_dispatchCli(boardPort, projectRoot, 'list', ['--json']);
  assert.equal(dispatched.status, 200, `下发应被接受：${JSON.stringify(dispatched.json)}`);
  const listJob = await f_waitSettled(boardPort, projectRoot, ledger.dispatches[0].done);
  // 预期 2：命令模块子进程 spawn 不带 env 覆盖——生产语义即完整继承看板服务的模式环境
  assert.ok(listJob && listJob.running === false && listJob.exitCode === 0, `list 应真实执行成功：${JSON.stringify(listJob)}`);
  assert.equal(ledger.dispatches[0].env, null, `子进程 spawn 不应带 env 覆盖（继承看板环境）：${JSON.stringify(ledger.dispatches[0].env)}`);
  assert.equal(ledger.dispatches[0].argv[0], f_REPO_ENTRY, `子进程入口应为服务同目录 atb.mjs：${ledger.dispatches[0].argv[0]}`);
  // 输入：命令模块显式 --port 指向空闲端口下发 serve（拦截守护进程 spawn，宿主侧按其 ATB_PORT 起
  // 真实空闲端口健康闸门应答探活）
  const armGate = f_armGateBySpawnPort(ledger, 'beta');
  const freshPort = await f_freePort();
  const fresh = await f_dispatchCli(boardPort, projectRoot, 'serve', ['--port', String(freshPort)]);
  assert.equal(fresh.status, 200, `下发应被接受：${JSON.stringify(fresh.json)}`);
  const gateReady = armGate();
  const freshJob = await f_waitSettled(boardPort, projectRoot, ledger.dispatches[1].done);
  await gateReady;
  await ledger.closeGates();
  // 预期 3：serve 子进程的路径判定结果（beta）与看板环境模式一致，端口为显式值，无 default 形态
  assert.ok(freshJob && freshJob.running === false, `显式端口下发应已落定：${JSON.stringify(freshJob)}`);
  assert.equal(freshJob.exitCode, 0, `serve 应成功退出：stdout=${freshJob.stdout} stderr=${freshJob.stderr}`);
  assert.equal(ledger.daemonSpawns.length, 2, `显式端口下发应新起一次守护进程（被拦截观测）：${JSON.stringify(ledger.daemonSpawns)}`);
  const freshSpawn = ledger.daemonSpawns[1];
  assert.equal(freshSpawn.env && freshSpawn.env.ATB_MODE, 'beta', `serve 子进程的路径判定应与看板环境一致（beta）：${JSON.stringify(freshSpawn.env)}`);
  assert.notEqual(freshSpawn.env && freshSpawn.env.ATB_MODE, 'default', 'beta 看板下发的 serve 不得出现 default 模式形态');
  assert.equal(freshSpawn.env && freshSpawn.env.ATB_PORT, String(freshPort), `新守护进程 ATB_PORT 应为显式端口：${JSON.stringify(freshSpawn.env)}`);
  const boardHealth = await f_health(boardPort);
  assert.equal(boardHealth.json && boardHealth.json.mode, 'beta', '看板自身模式环境应保持 beta 不变');
});
