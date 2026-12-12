// REQ-20261206-002 beta/默认双模式：源码启动进入 beta 模式、命令启动进入默认模式，beta 缺省
// 端口 7777，beta 看板可查看和使用所有项目（BUG-20261211-002 起，原「仅限 agent-team-board」
// 的限制已由该单推翻），默认模式拒绝导入 agent-team-board 项目，beta 看板左上角显示 beta 徽标、
// 默认看板不显示。
// 入口口径：源码启动用宿主终端直接以 node 运行真实源码入口 scripts/atb.mjs serve（模拟开发者在
// 检出工作区起服务）；命令启动经 package.json 声明的 atb 命令（bin/atb 包装器 → npm 安装产物）
// 运行——安装形态源码根建在真实临时目录的 node_modules 路径之下，包装器解析出的入口物理路径
// 含 node_modules 段，忠实复现 npm 安装产物的启动环境。模式结论经看板公开健康接口 /api/health
// 独立观测，项目限制经 /api/register、/api/init 与 /api/board 公开接口观测，徽标经浏览器页面观测。
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import browser from 'litenvi-node/lite-browser.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';
// REQ-20261211-001：serve 等待的虚拟时钟驱动装配（进入虚拟时钟 + 「排空 → 推进 → 排空」逐轮驱动）
import { i_mockServeClock, i_driveServeTicks } from '../../lib/serve-clock.mjs';

// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node 供 CLI/守护子进程，os 供 bin/atb
// Shell 包装器的 sh 解释执行。
t_installNodeCommands();
t_installOsCommands();

const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url)); // scripts/tests/bin/tasks → 仓库根
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')));
// 宿主钩子夹具根（mock-agent 导入时已在真实盘备好守卫副本与 node_modules 符号链），一并走真实盘。
const f_HOOK_TMP_ROOT = path.dirname(i_hookPluginRoot());

// 安装形态源码根：mock 前在真实临时目录按 npm 产物布局备好（bin/atb + scripts 入口 + lib/web/node_modules
// 软链回真实仓库），物理路径含 node_modules 段——mock 世界禁止运行纯内存 ESM，真实盘是唯一可执行形态。
const f_CMDSTART = liteFs.realpathSync(liteFs.mkdtempSync(path.join(liteOs.tmpdir(), 'atb-cmdstart-')));
const f_CMDSTART_PKG = path.join(f_CMDSTART, 'node_modules', 'agent-team-board');
const f_CMD_PREFIX = '/mock/cmdstart-prefix'; // 安装形态源码根的全局安装前缀（内存卷）
{
  liteFs.mkdirSync(path.join(f_CMDSTART_PKG, 'bin'), { recursive: true });
  liteFs.mkdirSync(path.join(f_CMDSTART_PKG, 'scripts'), { recursive: true });
  liteFs.copyFileSync(path.join(f_REPO, 'bin', 'atb'), path.join(f_CMDSTART_PKG, 'bin', 'atb'));
  liteFs.writeFileSync(path.join(f_CMDSTART_PKG, 'package.json'), JSON.stringify({ name: 'agent-team-board', version: '0.3.15', bin: { atb: 'bin/atb' } }));
  liteFs.copyFileSync(path.join(f_REPO, 'scripts', 'atb.mjs'), path.join(f_CMDSTART_PKG, 'scripts', 'atb.mjs'));
  liteFs.copyFileSync(path.join(f_REPO, 'scripts', 'server.mjs'), path.join(f_CMDSTART_PKG, 'scripts', 'server.mjs'));
  liteFs.symlinkSync(path.join(f_REPO, 'scripts', 'lib'), path.join(f_CMDSTART_PKG, 'scripts', 'lib'));
  liteFs.symlinkSync(path.join(f_REPO, 'scripts', 'web'), path.join(f_CMDSTART_PKG, 'scripts', 'web'));
  liteFs.symlinkSync(path.join(f_REPO, 'node_modules'), path.join(f_CMDSTART_PKG, 'node_modules'));
}

// 文件级 mock 世界：真实仓库、litenvi 库、安装形态源码根与钩子夹具根走真实盘，业务数据全落内存卷。
liteFs.t_mock({ exclude: [f_REPO, f_LIB, f_CMDSTART, f_HOOK_TMP_ROOT] });
liteHttp.t_mock();
liteServer.t_mock();
liteChildProcess.t_mock();
liteProcess.t_mock({ cwd: '/mock' });
liteFs.mkdirSync('/tmp', { recursive: true }); // serve 守护日志 openSync('/tmp/...','a') 需父目录存在

// 进程级收尾：浏览器与内存门面统一交还（浏览器先关，避免半开连接拖住 close），再清理真实临时目录。
after(async () => {
  try {
    await browser.t_close();
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteServer.t_unmock();
    liteHttp.t_unmock();
    liteFs.t_unmock();
    liteFs.rmSync(f_CMDSTART, { recursive: true, force: true });
  }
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
// 识别为 agent-team-board 项目。
function f_seedBoardProject(root, packageName) {
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'requirements'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'bugs'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'runtime', 'status'), { recursive: true });
  liteFs.writeFileSync(path.join(root, 'agent-team-board', 'runtime', 'config.json'), JSON.stringify({ version: 1, date: '20261206', counters: { requirement: 0, bug: 0 } }));
  liteFs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: packageName, version: '1.0.0', private: true }));
}

// 私有：播种项目注册表（各用例独立注册表文件，互不串写）。
function f_seedRegistry(file, projects) {
  liteFs.mkdirSync(path.dirname(file), { recursive: true });
  liteFs.writeFileSync(file, JSON.stringify({ version: 1, projects }));
}

// 私有：源码启动——宿主终端直接以 node 运行真实源码入口（不经安装包装器），返回 serve 进程结果。
// 守卫钩子经钩子夹具根的真实副本放行非写入命令，无需复位钩子世界（复位会重建内存卷，抹掉 /tmp
// 与本文件的排除清单）。
// 不传端口（port === null）时剔除子进程环境里的 ATB_PORT 与 ATB_MODE（BUG-20261204-005 EXPECT-06）：
// 宿主 Bash 的环境按 liteProcess.env（mock 世界与测试进程环境单轨同源）快照，env 覆盖只能改值不能
// 删键，故在 serve 调用期间从测试进程环境临时剔除、收尾恢复——否则 beta 看板拉起的定时任务继承的
// ATB_PORT 会抢在「模式缺省端口」档生效（serve 的「ATB_PORT 优先于缺省值」是 REQ-20260908-004 既有
// 行为，业务不改）；显式传端口时照常设置 ATB_PORT。
async function f_betaServe(projectRoot, registryFile, port) {
  const savedEnv = {};
  if (port === null) {
    for (const key of ['ATB_PORT', 'ATB_MODE']) {
      if (key in process.env) {
        savedEnv[key] = process.env[key];
        delete process.env[key];
      }
    }
  }
  try {
    const env = { ATB_REGISTRY: registryFile };
    if (port !== null) env.ATB_PORT = String(port);
    const agent = i_createMockAgent({ projectRoot, env });
    const outcome = await agent.bash(`node '${f_REPO}scripts/atb.mjs' serve`);
    if (outcome.blocked) return { exitCode: null, stdout: '', stderr: `钩子拦截：${outcome.reason}` };
    return outcome.result;
  } finally {
    for (const [key, value] of Object.entries(savedEnv)) process.env[key] = value;
  }
}

// 私有：命令启动——把安装形态源码根按 npm 全局流程装进内存前缀，再经声明的 atb 命令运行 serve。
// 不传端口（port === null）时从子进程环境剔除 ATB_PORT 与 ATB_MODE（其余变量照常继承测试进程环境；
// BUG-20261204-005 EXPECT-06 同款剔除，判据见 f_betaServe 注释）：按键过滤重建副本，不对展开自
// process.env 的对象做成员赋值；显式传端口时照常设置 ATB_PORT。
async function f_defaultServe(projectRoot, registryFile, port) {
  const bin = path.join(f_CMD_PREFIX, 'bin');
  if (!liteFs.existsSync(path.join(bin, 'atb'))) {
    const installed = liteChildProcess.spawnSync('npm', ['install', '-g', f_CMDSTART_PKG, '--prefix', f_CMD_PREFIX], { cwd: f_CMDSTART_PKG, encoding: 'utf8' });
    if (installed.status !== 0) throw new Error(`安装形态源码根安装失败：${installed.stderr || installed.stdout}`);
  }
  const baseEnv = { ...process.env, ATB_REGISTRY: registryFile, PATH: bin + path.delimiter + process.env.PATH };
  const env = port === null
    ? Object.fromEntries(Object.entries(baseEnv).filter(([name]) => name !== 'ATB_PORT' && name !== 'ATB_MODE'))
    : { ...baseEnv, ATB_PORT: String(port) };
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

// 私有：对指定端口发一次看板公开接口请求，JSON 回包解析为 { status, json }。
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

let f_browserOpened = false;
// 私有：确保共享浏览器已打开并返回页面（首例打开，文件收尾统一关闭）。
// REQ-20261208-005：lite-browser 承载接口改名 t_open/t_page/t_close（无旧名别名）。
async function f_page() {
  if (!f_browserOpened) {
    await browser.t_open({ locale: 'zh-CN' });
    f_browserOpened = true;
  }
  return browser.t_page();
}

// 私有：登记看板守护进程 spawn 观测——记录 serve 传给守护进程的监听端口（env ATB_PORT）。
// 命中后不再执行内置：守护进程不真正启动，缺省端口可能被本机开发态看板占用，绑定成败不参与
// 断言（真实端口监听行为已由显式端口的启动用例覆盖）。
function f_watchDaemonPort(t) {
  const ports = [];
  mgr.command('node').t_onRun((call, runBuiltin) => {
    if ((call.argv || []).some((a) => String(a).endsWith('server.mjs'))) {
      ports.push(String((call.options && call.options.env ? call.options.env.ATB_PORT : '') ?? ''));
      return { status: 1, stdout: '', stderr: '' };
    }
    return runBuiltin();
  });
  t.after(() => { mgr.command('node').t_onRun(null); });
  return ports;
}

/**
 * 场景：开发者在源码工作区不经安装包装器直接以 node 运行 scripts/atb.mjs serve 起看板（显式端口，
 * 模式判定与端口无关）。
 * 输入：【文件】内存卷中的看板项目 /mock/beta-board（agent-team-board 项目）与独立注册表；【命令】宿主终端 node 源码入口 serve。
 * 预期：serve 退出码 0；启动输出地址的健康接口 /api/health 携带 mode 字段且值为 beta。
 * 单号：REQ-20261206-002（SC-01）。
 */
test('SC-01 源码启动进入 beta 模式', async function testSourceStartRunsBetaMode(t) {
  const projectRoot = '/mock/beta-board';
  const registryFile = '/mock/req-20261206-002/registry-beta-01.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `源码启动 serve 应成功退出：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const servedPort = f_portFromStdout(serve.stdout);
  assert.ok(servedPort, `启动输出应包含服务地址：stdout=${serve.stdout}`);
  const health = await f_health(Number(servedPort));
  assert.ok(health.ok, `启动地址的健康接口应可访问（端口 ${servedPort}）：${health.error || health.status || ''}`);
  assert.equal(health.json && health.json.mode, 'beta', `健康接口应标明 beta 模式：${JSON.stringify(health.json)}`);
});

/**
 * 场景：用户经安装的 atb 命令（bin/atb 包装器 → node_modules 内安装产物）启动看板（显式端口，
 * 模式判定与端口无关）。
 * 输入：【文件】内存卷中的普通看板项目 /mock/project 与独立注册表；【命令】安装形态 atb serve。
 * 预期：serve 退出码 0；健康接口 mode 为 default。
 * 单号：REQ-20261206-002（SC-02）。
 */
test('SC-02 命令启动进入默认模式', async function testInstalledCommandRunsDefaultMode(t) {
  const projectRoot = '/mock/project';
  const registryFile = '/mock/req-20261206-002/registry-default-02.json';
  f_seedBoardProject(projectRoot, 'plain-app');
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_defaultServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `命令启动 serve 应成功退出：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const servedPort = f_portFromStdout(serve.stdout);
  assert.ok(servedPort, `启动输出应包含服务地址：stdout=${serve.stdout}`);
  const health = await f_health(Number(servedPort));
  assert.ok(health.ok, `启动地址的健康接口应可访问（端口 ${servedPort}）：${health.error || health.status || ''}`);
  assert.equal(health.json && health.json.mode, 'default', `健康接口应标明 default 模式：${JSON.stringify(health.json)}`);
});

/**
 * 场景：两种启动方式都不带端口参数启动看板，观测各自传给看板守护进程的监听端口（ATB_PORT）；
 *       REQ-20261211-001 起 serve 的启动等待经 lite-timer 落在虚拟时钟上，按「排空 → 推进 200ms →
 *       排空」逐轮驱动到退出，不再真实等待约 5 秒。
 * 输入：【文件】内存卷中的看板项目与独立注册表；【命令】先 node 源码入口 serve、后安装形态 atb serve；
 *       【时钟】lite-timer 虚拟时钟（收尾还原）；【观测】守护进程 spawn 账本（命中即不执行内置，缺省
 *       端口实际绑定成败不参与断言——真实端口可能被本机开发态看板占用）。
 * 预期：两次 serve 均在虚拟时钟逐轮推进后退出（等待不再挂在原生定时器上）；源码启动的守护进程监听
 *       端口为 7777，命令启动保持 8888。
 * 单号：REQ-20261206-002（SC-03）· REQ-20261211-001（SC-02，驱动方式修订）。
 */
test('SC-03 beta 模式缺省端口 7777', async function testBetaDefaultPortIs7777(t) {
  const daemonPorts = f_watchDaemonPort(t);
  const betaRegistry = '/mock/req-20261206-002/registry-beta-03.json';
  f_seedBoardProject('/mock/beta-board', 'agent-team-board');
  f_seedRegistry(betaRegistry, ['/mock/beta-board']);
  i_mockServeClock(t);
  let betaSettled = false;
  const betaServe = f_betaServe('/mock/beta-board', betaRegistry, null).finally(() => { betaSettled = true; });
  try {
    // REQ-20261211-001：等待经 lite-timer 落在虚拟时钟上，「排空 → 推进 200ms → 排空」逐轮驱动到退出
    await i_driveServeTicks(200, 30, () => betaSettled);
    // 预期 0（本单新行为）：serve 应在虚拟时钟逐轮推进后退出（等待仍挂原生定时器时推进无效，此断言红灯）
    assert.ok(betaSettled, '源码启动 serve 应在虚拟时钟逐轮推进后退出（等待应挂在 lite-timer 上而非原生定时器）');
    await betaServe;
    const defaultRegistry = '/mock/req-20261206-002/registry-default-03.json';
    f_seedBoardProject('/mock/project', 'plain-app');
    f_seedRegistry(defaultRegistry, ['/mock/project']);
    let defaultSettled = false;
    const defaultServe = f_defaultServe('/mock/project', defaultRegistry, null).finally(() => { defaultSettled = true; });
    await i_driveServeTicks(200, 30, () => defaultSettled);
    assert.ok(defaultSettled, '命令启动 serve 应在虚拟时钟逐轮推进后退出（等待应挂在 lite-timer 上而非原生定时器）');
    await defaultServe;
  } finally {
    // 驱动断言失败（等待仍挂在原生定时器）时兜底等挂起的 serve 真实退出，再交还时钟与世界，不泄漏到同文件其余用例
    await Promise.race([Promise.allSettled([betaServe]), new Promise((resolve) => { setTimeout(resolve, 8000); })]);
  }
  // 预期 1：观测到两次看板守护进程启动，端口档不变（原断言保留）
  assert.equal(daemonPorts.length, 2, `应观测到两次看板守护进程启动，实际 ${daemonPorts.length} 次`);
  assert.equal(daemonPorts[0], '7777', `源码启动（beta 模式）缺省端口应为 7777，实际 ${daemonPorts[0]}`);
  assert.equal(daemonPorts[1], '8888', `命令启动（默认模式）缺省端口应保持 8888，实际 ${daemonPorts[1]}`);
});

/**
 * 场景：beta 看板对普通项目执行导入、初始化与 ?project= 深链读取，对 agent-team-board 项目执行导入
 *       （BUG-20261211-002 起普通项目对 beta 开放，原「仅限 agent-team-board」拒绝行为废止）。
 * 输入：【文件】内存卷中的 agent-team-board 项目 /mock/beta-board（含看板骨架）、仅带 package.json 的
 *       普通项目 /mock/plain-project（初始化入口真实建数据）与独立注册表（初始只登记 agent-team-board
 *       项目）；【接口】显式端口的 beta 看板。
 * 预期：普通项目的导入/初始化/深链一律 200 且与默认模式一致（不再返回「beta 模式仅支持
 *       agent-team-board 项目」）；agent-team-board 项目导入 200；导入后健康接口 projects 同时含两项目。
 * 单号：REQ-20261206-002（SC-04，经 BUG-20261211-002 修订断言方向）。
 */
test('SC-04 beta 模式开放普通项目', async function testBetaAcceptsPlainProjects(t) {
  const projectRoot = '/mock/beta-board';
  const registryFile = '/mock/req-20261206-002/registry-beta-04.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  // 输入：普通项目只带 package.json——初始化入口按真实路径建看板数据，不预置骨架
  liteFs.mkdirSync('/mock/plain-project', { recursive: true });
  liteFs.writeFileSync('/mock/plain-project/package.json', JSON.stringify({ name: 'plain-app', version: '1.0.0', private: true }));
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 预期 1：beta 导入普通项目成功（红灯点：当前实现仍拒绝，返回 400）
  const plain = await f_api(port, 'POST', '/api/register', { path: '/mock/plain-project' });
  assert.equal(plain.status, 200, `beta 导入普通项目应返回 200：${JSON.stringify(plain.json)}`);
  // 预期 2：beta 导入 agent-team-board 项目保持成功
  const allowed = await f_api(port, 'POST', '/api/register', { path: '/mock/beta-board' });
  assert.equal(allowed.status, 200, `beta 导入 agent-team-board 项目应返回 200：${JSON.stringify(allowed.json)}`);
  // 预期 3：beta 初始化普通项目成功
  const init = await f_api(port, 'POST', '/api/init', { path: '/mock/plain-project' });
  assert.equal(init.status, 200, `beta 初始化普通项目应返回 200：${JSON.stringify(init.json)}`);
  // 预期 4：beta 深链读取普通项目看板数据成功且归属正确（红灯点：当前实现返回 400）
  const deepLink = await f_api(port, 'GET', `/api/board?project=${encodeURIComponent('/mock/plain-project')}`);
  assert.equal(deepLink.status, 200, `beta 看板 ?project= 指向普通项目应返回 200：${JSON.stringify(deepLink.json)}`);
  assert.equal(deepLink.json && deepLink.json.projectRoot, '/mock/plain-project', `看板数据应归属普通项目：${JSON.stringify(deepLink.json)}`);
  assert.equal(deepLink.json && deepLink.json.initialized, true, `普通项目看板应已初始化：${JSON.stringify(deepLink.json)}`);
  // 预期 5：导入后健康接口 projects 同时含两类项目（列表不再按模式隐藏普通项目）
  const health = await f_health(port);
  assert.ok(health.ok, `健康接口应可访问：${health.error || health.status || ''}`);
  assert.deepEqual(health.json && health.json.projects, ['/mock/beta-board', '/mock/plain-project'], `健康接口应列出全部项目：${JSON.stringify(health.json)}`);
});

/**
 * 场景：默认模式看板导入项目根 package.json name 为 agent-team-board 的目录，并对普通项目做对照导入。
 * 输入：【文件】内存卷中的普通看板项目 /mock/project、agent-team-board 项目目录 /mock/atb-checkout 与独立注册表；【接口】显式端口的默认模式看板。
 * 预期：导入 agent-team-board 项目返回 400 且错误信息说明默认模式不支持导入；普通项目导入仍返回 200。
 * 单号：REQ-20261206-002（SC-05）。
 */
test('SC-05 默认模式拒绝导入 agent-team-board 项目', async function testDefaultRejectsAtbProjectImport(t) {
  const projectRoot = '/mock/project';
  const registryFile = '/mock/req-20261206-002/registry-default-05.json';
  f_seedBoardProject(projectRoot, 'plain-app');
  f_seedBoardProject('/mock/atb-checkout', 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_defaultServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `默认模式看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const denied = await f_api(port, 'POST', '/api/register', { path: '/mock/atb-checkout' });
  assert.equal(denied.status, 400, `默认模式导入 agent-team-board 项目应返回 400：${JSON.stringify(denied.json)}`);
  assert.match((denied.json && denied.json.error) || '', /不支持导入 agent-team-board/, `拒绝信息应说明默认模式不支持导入 agent-team-board 项目：${denied.text}`);
  const control = await f_api(port, 'POST', '/api/register', { path: '/mock/project' });
  assert.equal(control.status, 200, `默认模式导入普通项目应不受影响：${JSON.stringify(control.json)}`);
});

/**
 * 场景：浏览器打开 beta 看板首页，检查顶栏品牌区的 beta 徽标。
 * 输入：【文件】内存卷中的 agent-team-board 项目 /mock/beta-board 与独立注册表；【页面】显式端口的 beta 看板首页。
 * 预期：看板内容渲染完成后，品牌区存在 1 个 #betaBadge 元素、文本为 beta。
 * 单号：REQ-20261206-002（SC-06）。
 */
test('SC-06 beta 看板显示 beta 徽标', async function testBetaBoardShowsBetaBadge(t) {
  const projectRoot = '/mock/beta-board';
  const registryFile = '/mock/req-20261206-002/registry-beta-06.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const page = await f_page();
  await page.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(projectRoot)}`);
  await page.locator('#reqView').waitFor({ timeout: 15000 });
  const badgeCount = await page.locator('#betaBadge').count();
  assert.equal(badgeCount, 1, `beta 看板品牌区应渲染 1 个 #betaBadge 徽标，实际 ${badgeCount} 个`);
  const badgeText = (await page.locator('#betaBadge').innerText()).trim();
  assert.equal(badgeText, 'beta', `徽标文本应为 beta：${badgeText}`);
});

/**
 * 场景：浏览器打开默认模式看板首页，检查品牌区不渲染 beta 徽标，并经健康接口核对模式。
 * 输入：【文件】内存卷中的普通看板项目 /mock/project 与独立注册表；【页面】显式端口的默认模式看板首页。
 * 预期：页面不渲染 #betaBadge 元素；健康接口 mode 字段为 default。
 * 单号：REQ-20261206-002（SC-07）。
 */
test('SC-07 默认模式看板不显示 beta 徽标', async function testDefaultBoardHidesBetaBadge(t) {
  const projectRoot = '/mock/project';
  const registryFile = '/mock/req-20261206-002/registry-default-07.json';
  f_seedBoardProject(projectRoot, 'plain-app');
  f_seedRegistry(registryFile, [projectRoot]);
  const port = await f_freePort();
  const serve = await f_defaultServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `默认模式看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  const page = await f_page();
  await page.goto(`http://127.0.0.1:${port}/?project=${encodeURIComponent(projectRoot)}`);
  await page.locator('#reqView').waitFor({ timeout: 15000 });
  const badgeCount = await page.locator('#betaBadge').count();
  assert.equal(badgeCount, 0, `默认模式看板不应渲染 #betaBadge 徽标，实际 ${badgeCount} 个`);
  const health = await f_health(port);
  assert.ok(health.ok, `健康接口应可访问：${health.error || health.status || ''}`);
  assert.equal(health.json && health.json.mode, 'default', `健康接口应标明 default 模式：${JSON.stringify(health.json)}`);
});

/**
 * 场景：测试进程环境带着 ATB_PORT（如 beta 看板拉起的定时任务继承服务进程环境）时，两种启动方式
 *       不带端口参数 serve 的缺省端口与不带该变量的环境结果一致（BUG-20261204-005 EXPECT-06a/06b 防线）；
 *       REQ-20261211-001 起 serve 的启动等待经 lite-timer 落在虚拟时钟上，四次 serve 均按「排空 →
 *       推进 200ms → 排空」逐轮驱动到退出，不再真实等待约 20 秒。
 * 输入：【环境】测试进程环境先后注入 ATB_PORT=7777、ATB_PORT=8888（收尾恢复原值）；【文件】内存卷中的
 *       看板项目与独立注册表；【命令】node 源码入口 serve 与安装形态 atb serve，均不带端口参数；
 *       【时钟】lite-timer 虚拟时钟（收尾还原）；【观测】守护进程 spawn 账本（命中即不执行内置，缺省
 *       端口实际绑定成败不参与断言）。
 * 预期：四次 serve 均在虚拟时钟逐轮推进后退出（等待不再挂在原生定时器上）；两种注入环境下源码启动
 *       （beta 模式）缺省端口仍为 7777、命令启动（默认模式）仍保持 8888——缺省端口只由启动方式决定，
 *       不继承环境里的 ATB_PORT；显式端口的生效性由 SC-01/SC-02 既有断言覆盖。
 * 单号：BUG-20261204-005（EXPECT-06a/06b）· REQ-20261211-001（SC-02，驱动方式修订）。
 */
test('SC-BUG-20261204-005-01 缺省端口不继承启动环境里的 ATB_PORT', async function testDefaultPortIgnoresInheritedAtbPortEnv(t) {
  const daemonPorts = f_watchDaemonPort(t);
  const savedPort = process.env.ATB_PORT;
  i_mockServeClock(t);
  const pendingServes = [];
  try {
    // 输入：先后注入 ATB_PORT=7777 与 ATB_PORT=8888，两种启动方式均不带端口参数 serve
    let servedCount = 0;
    // 预期 1：观测开始前守护进程启动账本为空（初始基线）
    assert.equal(daemonPorts.length, 0, '观测开始前守护进程启动账本应为空');
    for (const injected of ['7777', '8888']) {
      process.env.ATB_PORT = injected;
      const betaRegistry = `/mock/req-20261206-002/registry-beta-envport-${injected}.json`;
      f_seedBoardProject('/mock/beta-board', 'agent-team-board');
      f_seedRegistry(betaRegistry, ['/mock/beta-board']);
      let betaSettled = false;
      const betaServe = f_betaServe('/mock/beta-board', betaRegistry, null).finally(() => { betaSettled = true; });
      pendingServes.push(betaServe);
      // REQ-20261211-001：「排空 → 推进 200ms → 排空」逐轮驱动到退出
      await i_driveServeTicks(200, 30, () => betaSettled);
      // 预期 1a（本单新行为）：serve 应在虚拟时钟逐轮推进后退出（等待仍挂原生定时器时推进无效，此断言红灯）
      assert.ok(betaSettled, `注入 ATB_PORT=${injected} 时源码启动 serve 应在虚拟时钟逐轮推进后退出（等待应挂在 lite-timer 上而非原生定时器）`);
      await betaServe;
      servedCount += 1;
      const defaultRegistry = `/mock/req-20261206-002/registry-default-envport-${injected}.json`;
      f_seedBoardProject('/mock/project', 'plain-app');
      f_seedRegistry(defaultRegistry, ['/mock/project']);
      let defaultSettled = false;
      const defaultServe = f_defaultServe('/mock/project', defaultRegistry, null).finally(() => { defaultSettled = true; });
      pendingServes.push(defaultServe);
      await i_driveServeTicks(200, 30, () => defaultSettled);
      assert.ok(defaultSettled, `注入 ATB_PORT=${injected} 时命令启动 serve 应在虚拟时钟逐轮推进后退出（等待应挂在 lite-timer 上而非原生定时器）`);
      await defaultServe;
      servedCount += 1;
      // 预期 2：源码启动（beta 模式）缺省端口不受注入环境影响，保持 7777
      assert.equal(daemonPorts[servedCount - 2], '7777', `注入 ATB_PORT=${injected} 时源码启动（beta 模式）缺省端口仍应为 7777，实际 ${daemonPorts[servedCount - 2]}`);
      // 预期 3：命令启动（默认模式）缺省端口不受注入环境影响，保持 8888
      assert.equal(daemonPorts[servedCount - 1], '8888', `注入 ATB_PORT=${injected} 时命令启动（默认模式）缺省端口应保持 8888，实际 ${daemonPorts[servedCount - 1]}`);
      // 预期 4：观测账本与启动次数一致，没有额外守护进程启动
      assert.equal(daemonPorts.length, servedCount, `注入 ATB_PORT=${injected} 后应累计观测到 ${servedCount} 次看板守护进程启动，实际 ${daemonPorts.length} 次`);
    }
  } finally {
    // 驱动断言失败（等待仍挂在原生定时器）时兜底等挂起的 serve 真实退出（四次最坏约 20 秒内收口），
    // 再交还时钟与环境，不泄漏到同文件其余用例
    await Promise.race([Promise.allSettled(pendingServes), new Promise((resolve) => { setTimeout(resolve, 25000); })]);
    if (savedPort === undefined) delete process.env.ATB_PORT;
    else process.env.ATB_PORT = savedPort;
  }
});

/**
 * 场景：REQ-20261211-001——serve 的启动等待（轮询最多 25 轮 × 200ms）经 lite-timer 落在虚拟时钟上，
 *       测试按「排空 → 推进 200ms → 排空」逐轮驱动到退出；轮询耗尽后的报错文案与退出码保持线上行为不变。
 * 输入：【文件】内存卷中的看板项目与独立注册表；【命令】node 源码入口 serve（显式空闲端口，守护进程
 *       spawn 被拦截记录、不真启动，健康检查必然持续失败）；【时钟】lite-timer 虚拟时钟（收尾还原）。
 * 预期：serve 在虚拟时钟逐轮推进后退出（等待不再挂在原生定时器上）；退出码非 0，报错文案仍为
 *       「服务启动失败」（轮询间隔、轮数、报错文案不变的线上行为面）；恰好观测到一次守护进程启动。
 * 单号：REQ-20261211-001（SC-01）。
 */
test('SC-REQ-20261211-001-01 serve 启动等待可虚拟驱动且轮询耗尽报错不变', async function testServeWaitDrivableByVirtualClock(t) {
  const daemonPorts = f_watchDaemonPort(t);
  const registryFile = '/mock/req-20261211-001/registry-clock-01.json';
  f_seedBoardProject('/mock/beta-board', 'agent-team-board');
  f_seedRegistry(registryFile, ['/mock/beta-board']);
  const port = await f_freePort();
  i_mockServeClock(t);
  let serveSettled = false;
  const serve = f_betaServe('/mock/beta-board', registryFile, port).finally(() => { serveSettled = true; });
  try {
    // REQ-20261211-001：「排空 → 推进 200ms → 排空」逐轮驱动启动等待到退出
    await i_driveServeTicks(200, 30, () => serveSettled);
    // 预期 1：serve 应在虚拟时钟逐轮推进后退出（等待仍挂原生定时器时推进无效，此断言红灯）
    assert.ok(serveSettled, 'serve 应在虚拟时钟逐轮推进后退出（等待应挂在 lite-timer 上而非原生定时器）');
  } finally {
    // 驱动断言失败（等待仍挂在原生定时器）时兜底等 serve 真实退出，再交还时钟与世界
    await Promise.race([Promise.allSettled([serve]), new Promise((resolve) => { setTimeout(resolve, 8000); })]);
  }
  // 预期 2：轮询 25 轮耗尽后报「服务启动失败」且非 0 退出（线上行为不变面，断言驱动退出后的真实输出）
  const outcome = await serve;
  assert.notEqual(outcome.exitCode, 0, `轮询耗尽后 serve 应以非 0 退出：stdout=${outcome.stdout} stderr=${outcome.stderr}`);
  assert.ok(String(outcome.stderr).includes('服务启动失败'), `报错文案应保持「服务启动失败」：stderr=${outcome.stderr}`);
  // 预期 3：恰好一次守护进程启动被拦截记录（不真启动，健康检查持续失败是等待耗尽的成因）
  assert.equal(daemonPorts.length, 1, `应恰好观测到一次守护进程启动，实际 ${daemonPorts.length} 次`);
});
