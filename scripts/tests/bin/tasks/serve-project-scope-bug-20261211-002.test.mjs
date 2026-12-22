// BUG-20261211-002 模式项目范围 API 用例：beta 看板对混存注册表（agent-team-board + 普通项目）全列
// 项目并全程可用普通项目（导入 / 初始化 / 看板数据）；默认看板下发列表过滤掉 agent-team-board 项目、
// defaultProject 同口径、注册表文件不被过滤改动、导入 / 初始化 / 深链三个入口对 agent-team-board
// 项目的既有拒绝行为与文案保持不变。
// 入口口径：bin 分区——真实调用 package.json bin.atb 指向的入口脚本。beta 侧用宿主终端直接以 node
// 运行源码 scripts/atb.mjs serve（模拟开发者源码启动）；默认侧经 bin/atb 包装器 → npm 安装产物运行
// serve（安装形态源码根物理路径含 node_modules 段）。环境边界走 litenvi-node lite 链（lite-fs /
// lite-http / lite-server / lite-child_process / lite-process + node / os 命令集），前置数据必须混入
// 另一类项目，不使用只含单类项目的干净注册表。生产实现已完成（2026-12-12 开发轮：beta 放开普通项目、
// 默认按模式过滤下发）。复工轮（分析）修订 SC-01：原用例播种已初始化普通项目却断言初始化 200，与生产
// 「已初始化不覆盖」语义矛盾（红灯证据见 runtime/dispatch/runs/run-20261212-943），改为播种未初始化
// 普通项目验证初始化入口真实可用，并补「重复初始化 400 且不覆盖」防覆盖伴随断言（与默认模式同语义）。
// REQ-20261222-006 装配适配（分析轮）：单实例闸门按实例登记文件裁决，本文件每次 serve 启动各携带
// 独立的 ATB_SERVER_REGISTRY 登记路径（内存卷）——文件级世界里多次真启动互不误判「已有实例」，
// 断言与验证意图不变。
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
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';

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
const f_CMDSTART = liteFs.realpathSync(liteFs.mkdtempSync(path.join(liteOs.tmpdir(), 'atb-cmdstart-scope-')));
const f_CMDSTART_PKG = path.join(f_CMDSTART, 'node_modules', 'agent-team-board');
const f_CMD_PREFIX = '/mock/cmdstart-prefix-scope'; // 安装形态源码根的全局安装前缀（内存卷）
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
// 识别为 agent-team-board 项目。
function f_seedBoardProject(root, packageName) {
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'requirements'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'bugs'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'runtime', 'status'), { recursive: true });
  liteFs.writeFileSync(path.join(root, 'agent-team-board', 'runtime', 'config.json'), JSON.stringify({ version: 1, date: '20261206', counters: { requirement: 0, bug: 0 } }));
  liteFs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: packageName, version: '1.0.0', private: true }));
}

// 私有：播种项目注册表（各用例独立注册表文件，互不串写；removed 空缺沿用生产解析的缺省口径）。
function f_seedRegistry(file, projects) {
  liteFs.mkdirSync(path.dirname(file), { recursive: true });
  liteFs.writeFileSync(file, JSON.stringify({ version: 1, projects }));
}

// REQ-20261222-006 单实例闸门装配：每次 serve 启动生成独立的实例登记路径（ATB_SERVER_REGISTRY，
// 规格「检测方式」的测试覆盖项）——文件级 mock 世界里多次真启动互不串写登记，闸门各自看到
// 「没有实例」，既有场景与断言保持原意图。
let f_serverRegistrySeq = 0;
function f_nextServerRegistry() {
  f_serverRegistrySeq += 1;
  return `/mock/bug-20261211-002/server-instance/server-${f_serverRegistrySeq}.json`;
}

// 私有：源码启动（beta 模式）——宿主终端直接以 node 运行真实源码入口，返回 serve 进程结果。
// 装配同构 serve-beta-mode-req-20261206-002.test.mjs 的 f_betaServe：显式端口经 ATB_PORT 显式传入。
async function f_betaServe(projectRoot, registryFile, port) {
  const agent = i_createMockAgent({ projectRoot, env: { ATB_REGISTRY: registryFile, ATB_PORT: String(port), ATB_SERVER_REGISTRY: f_nextServerRegistry() } });
  const outcome = await agent.bash(`node '${f_REPO}scripts/atb.mjs' serve`);
  if (outcome.blocked) return { exitCode: null, stdout: '', stderr: `钩子拦截：${outcome.reason}` };
  return outcome.result;
}

// 私有：命令启动（默认模式）——把安装形态源码根按 npm 全局流程装进内存前缀，再经声明的 atb 命令运行
// serve（bin/atb 包装器注入 --via-wrapper 标记，入口物理路径含 node_modules 段 → 默认模式）。
async function f_defaultServe(projectRoot, registryFile, port) {
  const bin = path.join(f_CMD_PREFIX, 'bin');
  if (!liteFs.existsSync(path.join(bin, 'atb'))) {
    const installed = liteChildProcess.spawnSync('npm', ['install', '-g', f_CMDSTART_PKG, '--prefix', f_CMD_PREFIX], { cwd: f_CMDSTART_PKG, encoding: 'utf8' });
    if (installed.status !== 0) throw new Error(`安装形态源码根安装失败：${installed.stderr || installed.stdout}`);
  }
  const child = liteChildProcess.spawn('atb', ['serve'], {
    cwd: projectRoot,
    env: { ...process.env, ATB_REGISTRY: registryFile, ATB_PORT: String(port), ATB_SERVER_REGISTRY: f_nextServerRegistry(), PATH: bin + path.delimiter + process.env.PATH },
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const closed = await liteChildProcess.waitForClose(child);
  return { exitCode: closed.code, stdout, stderr };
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

/**
 * 场景：SC-01 beta 看板 API 层——混存注册表下健康接口全列项目，普通项目的导入、初始化与看板数据
 *       三个入口全程可用，且初始化遵循「已初始化不覆盖」语义（BUG-20261211-002 EXPECT-01 /
 *       EXPECT-02，兼 EXPECT-05 的 beta 侧全列佐证）。
 * 输入：【文件】内存卷中已初始化的 agent-team-board 项目 /mock/beta-board 与未初始化的普通项目
 *       /mock/plain-project（仅根 package.json，无看板数据；两类混存，独立注册表）；【接口】显式端口
 *       的 beta 看板，依次请求 GET /api/health、POST /api/register（普通项目）、POST /api/init
 *       （普通项目，两次）、GET /api/board?project=<普通项目>。
 * 预期：1 health projects 同时含两项目；2 普通项目导入 200；3 未初始化普通项目初始化 200（初始化
 *       真实建数据）；4 看板数据 200 且 projectRoot 为普通项目、已初始化；5 重复初始化返回 400 且
 *       错误含「已初始化」、runtime/config.json 不被改写（防覆盖，与默认模式同语义——复工轮修订，
 *       原用例播种已初始化项目致断言与生产语义矛盾）。
 * 单号：BUG-20261211-002（EXPECT-01 / EXPECT-02）。
 */
test('SC-BUG-20261211-002-01 beta 看板普通项目全程可用', async function testBetaBoardServesPlainProject(t) {
  const projectRoot = '/mock/beta-board';
  const plainRoot = '/mock/plain-project';
  const registryFile = '/mock/bug-20261211-002/registry-beta-01.json';
  f_seedBoardProject(projectRoot, 'agent-team-board');
  // 复工轮修订：普通项目只播种根 package.json（未初始化），初始化入口才能走真实的「建数据」成功分支
  liteFs.mkdirSync(plainRoot, { recursive: true });
  liteFs.writeFileSync(path.join(plainRoot, 'package.json'), JSON.stringify({ name: 'plain-app', version: '1.0.0', private: true }));
  f_seedRegistry(registryFile, [projectRoot, plainRoot]);
  const port = await f_freePort();
  const serve = await f_betaServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `beta 看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 预期 1：健康接口列出注册表全部项目（普通项目与 agent-team-board 一并显示）
  const health = await f_health(port);
  assert.ok(health.ok, `健康接口应可访问（端口 ${port}）：${health.error || health.status || ''}`);
  assert.deepEqual(health.json && health.json.projects, [projectRoot, plainRoot], `健康接口应全列注册表项目：${JSON.stringify(health.json)}`);
  // 预期 2：导入普通项目返回 200
  const registered = await f_api(port, 'POST', '/api/register', { path: plainRoot });
  assert.equal(registered.status, 200, `beta 导入普通项目应返回 200：${JSON.stringify(registered.json)}`);
  // 预期 3：初始化未初始化普通项目返回 200（模式闸门放开，初始化语义与默认模式一致——真实建数据）
  const inited = await f_api(port, 'POST', '/api/init', { path: plainRoot });
  assert.equal(inited.status, 200, `beta 初始化未初始化普通项目应返回 200：${JSON.stringify(inited.json)}`);
  // 预期 4：看板数据接口对普通项目返回 200 且归属正确、已初始化（初始化真实落盘的独立观测）
  const board = await f_api(port, 'GET', `/api/board?project=${encodeURIComponent(plainRoot)}`);
  assert.equal(board.status, 200, `beta 看板数据接口对普通项目应返回 200：${JSON.stringify(board.json)}`);
  assert.equal(board.json && board.json.projectRoot, plainRoot, `看板数据应归属普通项目：${JSON.stringify(board.json)}`);
  assert.equal(board.json && board.json.initialized, true, `普通项目看板应已初始化：${JSON.stringify(board.json)}`);
  // 预期 5：重复初始化遵循「已初始化不覆盖」——400 且错误含「已初始化」，配置文件不被改写（与默认模式同语义）
  const configBefore = liteFs.readFileSync(path.join(plainRoot, 'agent-team-board', 'runtime', 'config.json'), 'utf8');
  const reInited = await f_api(port, 'POST', '/api/init', { path: plainRoot });
  assert.equal(reInited.status, 400, `重复初始化已初始化普通项目应返回 400（防覆盖）：${JSON.stringify(reInited.json)}`);
  assert.match((reInited.json && reInited.json.error) || '', /已初始化/, `拒绝文案应说明项目已初始化：${reInited.text}`);
  assert.equal(liteFs.readFileSync(path.join(plainRoot, 'agent-team-board', 'runtime', 'config.json'), 'utf8'), configBefore, '已初始化项目的配置文件不应被重复初始化改写');
});

/**
 * 场景：SC-02 默认看板 API 层——混存注册表下健康接口下发列表不含 agent-team-board 项目且
 *       defaultProject 同口径，注册表文件不被改动；导入 / 初始化 / 深链三个入口对 agent-team-board
 *       项目的既有拒绝行为与文案保持不变（BUG-20261211-002 EXPECT-03，兼 EXPECT-05 注册表不变约束）。
 * 输入：【文件】内存卷中已初始化的普通项目 /mock/project 与 agent-team-board 项目 /mock/atb-checkout
 *       （两类混存，独立注册表；请求前快照注册表文件原文）；【接口】经安装形态 atb serve（bin/atb
 *       包装器 → npm 安装产物）起默认看板，请求 GET /api/health 后依次请求三个 agent-team-board
 *       项目的拒绝入口。
 * 预期：1 health projects 含普通项目、不含 agent-team-board 项目（红灯点：当前实现原样下发含两者）；
 *       2 defaultProject 非 agent-team-board 项目（红灯点）；3 注册表文件与请求前快照逐字一致（伴随，
 *       当前绿）；4/5/6 三个拒绝入口仍 400 且错误信息说明默认模式不支持导入（伴随，当前绿）。
 * 单号：BUG-20261211-002（EXPECT-03 / EXPECT-05）。
 */
test('SC-BUG-20261211-002-02 默认看板只下发非 agent-team-board 项目且不动注册表', async function testDefaultHealthProjectsExcludeAtbProject(t) {
  const projectRoot = '/mock/project';
  const atbRoot = '/mock/atb-checkout';
  const registryFile = '/mock/bug-20261211-002/registry-default-02.json';
  f_seedBoardProject(projectRoot, 'plain-app');
  f_seedBoardProject(atbRoot, 'agent-team-board');
  f_seedRegistry(registryFile, [projectRoot, atbRoot]);
  const registryBefore = liteFs.readFileSync(registryFile, 'utf8'); // 输入：请求前快照注册表原文
  const port = await f_freePort();
  const serve = await f_defaultServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `默认模式看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 预期 1：下发列表含普通项目、不含 agent-team-board 项目（红灯点：当前实现原样返回注册表全量）
  const health = await f_health(port);
  assert.ok(health.ok, `健康接口应可访问（端口 ${port}）：${health.error || health.status || ''}`);
  const projects = (health.json && health.json.projects) || [];
  assert.ok(projects.includes(projectRoot), `下发列表应保留普通项目：${JSON.stringify(projects)}`);
  assert.ok(!projects.includes(atbRoot), `下发列表不应包含 agent-team-board 项目（BUG-20261211-002 红灯点，当前 ${JSON.stringify(projects)}）`);
  // 预期 2：defaultProject 与列表同口径，不指向被过滤的 agent-team-board 项目（红灯点）
  assert.notEqual(health.json && health.json.defaultProject, atbRoot, `defaultProject 不应指向 agent-team-board 项目（当前 ${health.json && health.json.defaultProject}）`);
  // 预期 3：过滤只作用于下发——注册表文件与请求前快照逐字一致（EXPECT-05）
  assert.equal(liteFs.readFileSync(registryFile, 'utf8'), registryBefore, '列表过滤不应增删注册表文件内容');
  // 预期 4：导入 agent-team-board 项目保持 400 且文案不变（伴随约束）
  const registerDenied = await f_api(port, 'POST', '/api/register', { path: atbRoot });
  assert.equal(registerDenied.status, 400, `默认模式导入 agent-team-board 项目应保持 400：${JSON.stringify(registerDenied.json)}`);
  assert.match((registerDenied.json && registerDenied.json.error) || '', /不支持导入 agent-team-board/, `拒绝文案应保持不变：${registerDenied.text}`);
  // 预期 5：初始化 agent-team-board 项目保持 400（伴随约束）
  const initDenied = await f_api(port, 'POST', '/api/init', { path: atbRoot });
  assert.equal(initDenied.status, 400, `默认模式初始化 agent-team-board 项目应保持 400：${JSON.stringify(initDenied.json)}`);
  // 预期 6：深链指向 agent-team-board 项目保持 400（伴随约束）
  const deepLinkDenied = await f_api(port, 'GET', `/api/board?project=${encodeURIComponent(atbRoot)}`);
  assert.equal(deepLinkDenied.status, 400, `默认模式深链指向 agent-team-board 项目应保持 400：${JSON.stringify(deepLinkDenied.json)}`);
});
