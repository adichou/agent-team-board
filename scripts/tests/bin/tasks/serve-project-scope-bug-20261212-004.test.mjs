// BUG-20261212-004 默认模式管理接口下发列表用例：BUG-20261211-002 的「默认模式过滤 agent-team-board
// 项目」口径只落在 /api/health 与默认项目解析两处；本单锁定其余下发通道——导入 /api/register、
// 初始化 /api/init、移出 /api/project/remove、批量移出 /api/project/remove-missing 四个接口响应中的
// projects 与扫描 /api/project/scan 的 rows / defaultProject 都不得含 agent-team-board 项目（前端把
// 这些响应写回切换器与管理面板共用状态，未过滤即列表「回现」）。过滤只作用于下发，注册表文件不动；
// 对 agent-team-board 项目的既有拒绝行为与文案保持不变。
// 入口口径：bin 分区——真实调用 package.json bin.atb 指向的入口脚本。默认侧经 bin/atb 包装器 → npm
// 安装产物运行 serve（安装形态源码根物理路径含 node_modules 段 → 默认模式）。环境边界走 litenvi-node
// lite 链（lite-fs / lite-http / lite-server / lite-child_process / lite-process + node / os 命令集），
// 前置注册表必须混入 agent-team-board 项目与普通项目两类，不使用只含单类项目的干净注册表。
// 装配与 helper 同构 serve-project-scope-bug-20261211-002.test.mjs（同一模式判定的兄弟用例文件）。
// 实现未开始（2026-12-13 分析轮）：三个用例当前全部预期红灯，红灯点是「管理接口响应原样下发注册表
// 全量（含 agent-team-board 项目）」这一待修复行为本身；对 agent-team-board 的拒绝文案断言为伴随
// 约束（当前绿），用于锁定 EXPECT-01 的「保持不变」边界。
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
import { i_hookPluginRoot } from '../../lib/mock-agent.mjs';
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
const f_CMDSTART = liteFs.realpathSync(liteFs.mkdtempSync(path.join(liteOs.tmpdir(), 'atb-cmdstart-scope-004-')));
const f_CMDSTART_PKG = path.join(f_CMDSTART, 'node_modules', 'agent-team-board');
const f_CMD_PREFIX = '/mock/cmdstart-prefix-scope-004'; // 安装形态源码根的全局安装前缀（内存卷）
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
  return `/mock/bug-20261212-004/server-instance/server-${f_serverRegistrySeq}.json`;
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
 * 场景：SC-01 默认看板导入与初始化响应——混存注册表下，对普通项目的导入与初始化成功响应中的
 *       projects 不含 agent-team-board 项目，注册表文件不受下发过滤改动；对 agent-team-board 项目的
 *       导入保持既有拒绝行为与文案（BUG-20261212-004 EXPECT-01 / EXPECT-04）。
 * 输入：【文件】内存卷中两个已初始化普通项目 /mock/project、/mock/plain-two，一个已初始化
 *       agent-team-board 项目 /mock/atb-checkout（三类混存，独立注册表），另备一个仅含根 package.json
 *       的未初始化普通项目 /mock/plain-fresh（初始化入口走真实建数据分支）；【接口】经安装形态 atb
 *       serve（bin/atb 包装器 → npm 安装产物）起默认看板，依次请求 POST /api/register（普通项目）、
 *       POST /api/init（未初始化普通项目）、POST /api/register（agent-team-board 项目）。
 * 预期：1 导入普通项目 200 且响应 projects 含两个普通项目、不含 agent-team-board 项目（红灯点：当前
 *       响应原样下发注册表全量）；2 初始化未初始化普通项目 200 且响应 projects 不含 agent-team-board
 *       项目（红灯点）、含新初始化项目（初始化真实建数据）；3 注册表文件包含 agent-team-board 项目
 *       与全部普通项目（过滤不写注册表，伴随）；4 对 agent-team-board 项目的导入仍 400 且错误含
 *       「不支持导入 agent-team-board」（既有拒绝行为与文案不变，伴随，当前绿）。
 * 单号：BUG-20261212-004（EXPECT-01 / EXPECT-04）。
 */
test('SC-BUG-20261212-004-01 导入与初始化响应不含 agent-team-board 项目', async function testDefaultRegisterInitResponsesFilterAtbProject(t) {
  const projectRoot = '/mock/project';
  const plainTwo = '/mock/plain-two';
  const plainFresh = '/mock/plain-fresh';
  const atbRoot = '/mock/atb-checkout';
  const registryFile = '/mock/bug-20261212-004/registry-default-01.json';
  f_seedBoardProject(projectRoot, 'plain-app');
  f_seedBoardProject(plainTwo, 'notes-app');
  f_seedBoardProject(atbRoot, 'agent-team-board');
  // 未初始化普通项目：仅根 package.json（初始化入口走真实「建数据」成功分支，语义同 BUG-20261211-002 SC-01 复工轮修订）
  liteFs.mkdirSync(plainFresh, { recursive: true });
  liteFs.writeFileSync(path.join(plainFresh, 'package.json'), JSON.stringify({ name: 'fresh-app', version: '1.0.0', private: true }));
  f_seedRegistry(registryFile, [projectRoot, plainTwo, atbRoot]);
  const port = await f_freePort();
  const serve = await f_defaultServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `默认模式看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 输入：导入已初始化普通项目 notes-app（幂等登记）
  const registered = await f_api(port, 'POST', '/api/register', { path: plainTwo });
  assert.equal(registered.status, 200, `导入普通项目应返回 200：${JSON.stringify(registered.json)}`);
  // 预期 1：导入响应 projects 含普通项目、不含 agent-team-board 项目（红灯点：当前原样下发注册表全量）
  const registeredProjects = (registered.json && registered.json.projects) || [];
  assert.ok(registeredProjects.includes(projectRoot), `导入响应应保留普通项目：${JSON.stringify(registeredProjects)}`);
  assert.ok(!registeredProjects.includes(atbRoot), `导入响应不应包含 agent-team-board 项目（红灯点，当前 ${JSON.stringify(registeredProjects)}）`);
  // 输入：初始化未初始化普通项目（真实建数据 + 登记）
  const inited = await f_api(port, 'POST', '/api/init', { path: plainFresh });
  assert.equal(inited.status, 200, `初始化未初始化普通项目应返回 200：${JSON.stringify(inited.json)}`);
  assert.equal(liteFs.existsSync(path.join(plainFresh, 'agent-team-board', 'runtime', 'config.json')), true, '初始化应真实创建看板数据（独立观测）');
  // 预期 2：初始化响应 projects 不含 agent-team-board 项目（红灯点）、含新初始化项目
  const initedProjects = (inited.json && inited.json.projects) || [];
  assert.ok(!initedProjects.includes(atbRoot), `初始化响应不应包含 agent-team-board 项目（红灯点，当前 ${JSON.stringify(initedProjects)}）`);
  assert.ok(initedProjects.includes(plainFresh), `初始化响应应包含新登记的普通项目：${JSON.stringify(initedProjects)}`);
  // 预期 3：过滤只作用于下发——注册表文件仍含 agent-team-board 项目与全部普通项目（伴随）
  const registryAfter = JSON.parse(liteFs.readFileSync(registryFile, 'utf8'));
  assert.ok(registryAfter.projects.includes(atbRoot), `注册表文件应保留 agent-team-board 项目（过滤不写注册表）：${JSON.stringify(registryAfter)}`);
  for (const root of [projectRoot, plainTwo, plainFresh]) {
    assert.ok(registryAfter.projects.includes(root), `注册表文件应保留普通项目 ${root}：${JSON.stringify(registryAfter)}`);
  }
  // 预期 4：对 agent-team-board 项目的导入保持既有拒绝行为与文案（伴随约束，当前绿）
  const denied = await f_api(port, 'POST', '/api/register', { path: atbRoot });
  assert.equal(denied.status, 400, `默认模式导入 agent-team-board 项目应保持 400：${JSON.stringify(denied.json)}`);
  assert.match((denied.json && denied.json.error) || '', /不支持导入 agent-team-board/, `拒绝文案应保持不变：${denied.text}`);
});

/**
 * 场景：SC-02 默认看板移出与批量移出响应——混存注册表下，移出普通项目与批量移出缺失普通项目的成功
 *       响应中的 projects 不含 agent-team-board 项目、defaultProject 非 agent-team-board 项目，注册表
 *       文件的移出语义真实发生（projects 移除、removed 记录）且 agent-team-board 项目保留
 *       （BUG-20261212-004 EXPECT-01 / EXPECT-04）。
 * 输入：【文件】内存卷中已初始化普通项目 /mock/project（当前默认项目）、/mock/plain-two、缺失普通项目
 *       /mock/plain-missing（仅登记不建目录）与已初始化 agent-team-board 项目 /mock/atb-checkout（混存，
 *       独立注册表）；【接口】经安装形态 atb serve 起默认看板，依次请求 POST /api/project/remove（移出
 *       /mock/plain-two）、POST /api/project/remove-missing（移出 /mock/plain-missing）。
 * 预期：1 移出普通项目 200 且响应 projects 不含 agent-team-board 项目（红灯点：当前原样下发注册表全量）、
 *       不含被移出项目、defaultProject 非 agent-team-board 项目（伴随，当前绿）；2 批量移出响应 projects
 *       不含 agent-team-board 项目（红灯点）且 removed 含缺失项目；3 注册表文件 projects 保留
 *       agent-team-board 项目与默认项目、removed 含两个被移出项目（过滤不写注册表，伴随）。
 * 单号：BUG-20261212-004（EXPECT-01 / EXPECT-04）。
 */
test('SC-BUG-20261212-004-02 移出与批量移出响应不含 agent-team-board 项目', async function testDefaultRemovalResponsesFilterAtbProject(t) {
  const projectRoot = '/mock/project';
  const plainTwo = '/mock/plain-two';
  const plainMissing = '/mock/plain-missing';
  const atbRoot = '/mock/atb-checkout';
  const registryFile = '/mock/bug-20261212-004/registry-default-02.json';
  f_seedBoardProject(projectRoot, 'plain-app');
  f_seedBoardProject(plainTwo, 'notes-app');
  f_seedBoardProject(atbRoot, 'agent-team-board');
  // 缺失普通项目：仅登记注册表，不建目录（remove-missing 的候选口径：目录不存在才移出）
  f_seedRegistry(registryFile, [projectRoot, plainTwo, plainMissing, atbRoot]);
  const port = await f_freePort();
  const serve = await f_defaultServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `默认模式看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 输入：移出已存在的普通项目 notes-app
  const removedResp = await f_api(port, 'POST', '/api/project/remove', { path: plainTwo });
  assert.equal(removedResp.status, 200, `移出普通项目应返回 200：${JSON.stringify(removedResp.json)}`);
  // 预期 1：移出响应 projects 不含 agent-team-board 项目（红灯点）、不含被移出项目；defaultProject 非 agent-team-board 项目
  const removedProjects = (removedResp.json && removedResp.json.projects) || [];
  assert.ok(!removedProjects.includes(plainTwo), `移出响应不应包含被移出项目：${JSON.stringify(removedProjects)}`);
  assert.ok(!removedProjects.includes(atbRoot), `移出响应不应包含 agent-team-board 项目（红灯点，当前 ${JSON.stringify(removedProjects)}）`);
  assert.notEqual(removedResp.json && removedResp.json.defaultProject, atbRoot, `defaultProject 不应指向 agent-team-board 项目（当前 ${removedResp.json && removedResp.json.defaultProject}）`);
  // 输入：批量移出缺失普通项目（服务端逐项重新核实候选后移出）
  const batchResp = await f_api(port, 'POST', '/api/project/remove-missing', { paths: [plainMissing] });
  assert.equal(batchResp.status, 200, `批量移出缺失项目应返回 200：${JSON.stringify(batchResp.json)}`);
  assert.deepEqual(batchResp.json && batchResp.json.removed, [plainMissing], `缺失项目应被真实移出：${JSON.stringify(batchResp.json)}`);
  // 预期 2：批量移出响应 projects 不含 agent-team-board 项目（红灯点）
  const batchProjects = (batchResp.json && batchResp.json.projects) || [];
  assert.ok(!batchProjects.includes(atbRoot), `批量移出响应不应包含 agent-team-board 项目（红灯点，当前 ${JSON.stringify(batchProjects)}）`);
  // 预期 3：注册表文件保留 agent-team-board 项目与默认项目，removed 含两个被移出项目（伴随：过滤不写注册表，移出语义真实发生）
  const registryAfter = JSON.parse(liteFs.readFileSync(registryFile, 'utf8'));
  assert.ok(registryAfter.projects.includes(atbRoot), `注册表文件应保留 agent-team-board 项目：${JSON.stringify(registryAfter)}`);
  assert.ok(registryAfter.projects.includes(projectRoot), `注册表文件应保留默认项目：${JSON.stringify(registryAfter)}`);
  assert.ok((registryAfter.removed || []).includes(plainTwo) && (registryAfter.removed || []).includes(plainMissing), `注册表 removed 应记录两个被移出项目：${JSON.stringify(registryAfter)}`);
  assert.ok(!registryAfter.projects.includes(plainTwo) && !registryAfter.projects.includes(plainMissing), `注册表 projects 应移除两个被移出项目：${JSON.stringify(registryAfter)}`);
});

/**
 * 场景：SC-03 默认看板扫描响应——混存注册表下，/api/project/scan 的 rows 与 defaultProject 不含
 *       agent-team-board 项目（rows 只映射可见项目、summary 与可见口径一致、defaultProject 与
 *       /api/health 同口径），扫描保持只读、注册表文件逐字不变
 *       （BUG-20261212-004 EXPECT-01 / EXPECT-04）。
 * 输入：【文件】内存卷中已初始化普通项目 /mock/project 与已初始化 agent-team-board 项目
 *       /mock/atb-checkout（混存，独立注册表；agent-team-board 项目登记在前——红灯点 defaultProject
 *       现取注册表第一项）；【接口】经安装形态 atb serve 起默认看板，请求前快照注册表文件原文，
 *       请求 POST /api/project/scan。
 * 预期：1 rows 不含 agent-team-board 项目行（红灯点：当前原样映射注册表全量）且含普通项目行；
 *       2 summary.total 与 rows 长度一致且为 1（只计可见项目，红灯点当前为 2）；3 defaultProject 非
 *       agent-team-board 项目（红灯点：当前取注册表第一项即 agent-team-board）；4 注册表文件与请求前
 *       快照逐字一致（扫描只读，伴随，当前绿）。
 * 单号：BUG-20261212-004（EXPECT-01 / EXPECT-04）。
 */
test('SC-BUG-20261212-004-03 扫描 rows 与 defaultProject 不含 agent-team-board 项目', async function testDefaultScanRowsFilterAtbProject(t) {
  const projectRoot = '/mock/project';
  const atbRoot = '/mock/atb-checkout';
  const registryFile = '/mock/bug-20261212-004/registry-default-03.json';
  f_seedBoardProject(projectRoot, 'plain-app');
  f_seedBoardProject(atbRoot, 'agent-team-board');
  // agent-team-board 项目登记在前：现实现 scan 的 defaultProject 取注册表第一项，红灯点可观测
  f_seedRegistry(registryFile, [atbRoot, projectRoot]);
  const registryBefore = liteFs.readFileSync(registryFile, 'utf8'); // 输入：请求前快照注册表原文
  const port = await f_freePort();
  const serve = await f_defaultServe(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `默认模式看板应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 输入：管理面板「检测」的真实服务端通道（只读扫描）
  const scan = await f_api(port, 'POST', '/api/project/scan', {});
  assert.equal(scan.status, 200, `扫描应返回 200：${JSON.stringify(scan.json)}`);
  // 预期 1：rows 不含 agent-team-board 项目行（红灯点）、含普通项目行
  const rows = (scan.json && scan.json.projects) || [];
  const rowPaths = rows.map((row) => row.path);
  assert.ok(rowPaths.includes(projectRoot), `扫描 rows 应保留普通项目：${JSON.stringify(rowPaths)}`);
  assert.ok(!rowPaths.includes(atbRoot), `扫描 rows 不应包含 agent-team-board 项目行（红灯点，当前 ${JSON.stringify(rowPaths)}）`);
  // 预期 2：summary 与可见口径一致（只计可见项目）
  const summary = (scan.json && scan.json.summary) || {};
  assert.equal(summary.total, rows.length, `summary.total 应与 rows 长度一致：${JSON.stringify(summary)}`);
  assert.equal(summary.total, 1, `summary.total 应只计可见项目（红灯点：当前原样全量计 2）：${JSON.stringify(summary)}`);
  // 预期 3：defaultProject 与 /api/health 同口径，不指向 agent-team-board 项目（红灯点）
  assert.notEqual(scan.json && scan.json.defaultProject, atbRoot, `扫描 defaultProject 不应指向 agent-team-board 项目（红灯点，当前 ${scan.json && scan.json.defaultProject}）`);
  // 预期 4：扫描只读——注册表文件与请求前快照逐字一致（伴随）
  assert.equal(liteFs.readFileSync(registryFile, 'utf8'), registryBefore, '扫描不应改动注册表文件内容');
});
