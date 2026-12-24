// REQ-20261221-002 serve 打印当前版本：命令行黑盒用例（lite 链）。
// 覆盖面：端口空闲冷启动成功后输出当前版本（SC-01）；同端口已有健康实例复用时输出该运行实例
// 的版本（SC-02）；旧实例健康载荷无 version 字段时版本按「未知」占位且复用不受阻（SC-03）。
// 实现前红灯：基线 serve 输出（复用提示 / 已后台启动 / 项目 / PID / 日志行）不含任何版本行——
// 三例均红在「输出应含『版本：<期望值>』，实际缺失」。
// 业务真实执行：atb serve 经安装得到的 atb 命令（bin/atb 包装器）启动；冷启动守护进程经
// lite-child_process 内存世界真实拉起 scripts/server.mjs，健康探测经 lite-http；SC-02 / SC-03 的
// 「已有实例」经 lite-server 虚拟服务挂在真实空闲端口的假看板（/api/health 200）装配。不触开发机
// 在用的真实看板服务（7777 / 8888），业务数据全落内存卷，不写真实磁盘。
// 版本口径（SPEC-01）：当前版本 = 构建自身 package.json（scripts/ 上级）顶层 version 字段，与
// /api/health 下发的 version 同源（BUG-20261218-013 构建身份）；期望值在本文件装配前从该文件
// 直接读取（独立事实源，不经过被测代码路径）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_sourceExcludeRoots, i_installedAtbEnv } from '../../lib/installed-atb.mjs';

// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node 供 CLI 与守护子进程，
// os 供 bin/atb 包装器的 sh 解释执行。
t_installNodeCommands();
t_installOsCommands();

const f_ROOT = '/mock/project';
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url)); // scripts/tests/bin/tasks → 仓库根
const f_BOARD_REGISTRY = '/mock/registry.json'; // 项目注册表（ATB_REGISTRY 通道，内存卷）
const f_SERVER_REGISTRY = '/mock/instance/server.json'; // 实例登记文件（ATB_SERVER_REGISTRY，内存卷）

// 期望版本独立事实源：构建自身 package.json 顶层 version（模块装配前读取，lite-fs 未 mock 时
// 透传真实盘）。SC-01 期望值由此得出，SC-02 的期望值改为假看板指定的实例版本（见该用例）。
const f_BUILD_VERSION = JSON.parse(liteFs.readFileSync(path.join(f_REPO, 'package.json'), 'utf8')).version;

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭；必须在 lite-server mock 前调用），
// 供内存看板声明监听——开发机 7777 / 8888 上可能有正在使用的真实看板，绝不使用固定端口。
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：装配内存世界（四门面 + 命令集 + 项目骨架 + 项目注册表），用例收尾统一复位。端口必须先于
// 本函数取好（f_freePort 在真实盘探测）；实例登记路径指向内存卷，不触用户真实登记。
function f_world(t) {
  t.after(() => {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteServer.t_unmock();
    liteHttp.t_unmock();
    liteFs.t_unmock();
  });
  liteFs.t_mock({ exclude: i_sourceExcludeRoots() });
  liteHttp.t_mock();
  liteServer.t_mock();
  liteChildProcess.t_mock();
  liteProcess.t_mock({ cwd: f_ROOT });
  liteFs.mkdirSync('/tmp', { recursive: true }); // serve 守护日志 openSync('/tmp/...','a') 需父目录存在
  liteFs.mkdirSync(`${f_ROOT}/agent-team-board/data`, { recursive: true });
  liteFs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'demo-project', version: '1.0.0', private: true }));
  liteFs.writeFileSync(f_BOARD_REGISTRY, JSON.stringify({ version: 1, projects: [f_ROOT] }));
}

// 私有：经安装的 atb 命令启动看板（bin/atb 包装器 → default 模式，ATB_PORT 显式指定端口），
// 等命令退出并返回 { exitCode, stdout, stderr }。
function f_serve(port) {
  const child = liteChildProcess.spawn('atb', ['serve'], {
    cwd: f_ROOT,
    env: i_installedAtbEnv({
      ...process.env,
      ATB_PORT: String(port),
      ATB_HOST: '127.0.0.1',
      ATB_REGISTRY: f_BOARD_REGISTRY,
      ATB_SERVER_REGISTRY: f_SERVER_REGISTRY,
      ATB_SHUTDOWN_FORCE_MS: '300',
    }),
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  return liteChildProcess.waitForClose(child).then((closed) => ({ exitCode: closed.code, stdout, stderr }));
}

// 私有：在指定端口挂一个假看板（内存世界虚拟服务，不绑真实 socket），/api/health 返回 200 与
// 给定载荷，其余 404。用例收尾关停。
async function f_fakeBoard(t, port, healthPayload) {
  const socket = liteServer.createServer((req, res) => {
    if (String(req.url || '').split('?')[0] === '/api/health') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify(healthPayload()));
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: '样例服务只提供 /api/health' }));
  });
  t.after(() => new Promise((resolve) => socket.close(resolve)));
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen({ virtual: true, host: '127.0.0.1', port }, () => resolve(socket)); });
}

// 私有：经内存世界对指定端口发一次健康请求，连接失败转成 { ok:false }（由用例断言给诊断）。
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

// 私有：断言消息里只放可打印净化后的命令输出——CLI 输出可能含控制字节，原样内嵌断言消息
// 会卡住 node:test 的失败报告器。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 400);
}

/**
 * 场景：SC-01 端口空闲时 atb serve 冷启动成功，输出包含当前版本行「版本：<版本号>」。
 * 实现前红灯：基线冷启动输出只有「已后台启动 / 项目 / PID / 日志」行，不含任何版本行。
 * 输入：【文件】内存卷项目 /mock/project 与项目注册表；【命令】atb serve（真实空闲端口 P，
 *       实例登记指到内存卷）。
 * 预期：serve 退出码 0 且端口 P 上健康接口可用（服务真的起来了）；
 * 预期 2：stdout 含「版本：<构建自身 package.json 的 version>」——与 /api/health 下发的 version
 *         同源同口径（期望值从该 package.json 文件直接读取）。
 * 单号：REQ-20261221-002（SPEC-01）。
 */
test('SC-01 冷启动成功输出当前版本', async function testFreshStartPrintsVersion(t) {
  const port = await f_freePort();
  f_world(t);

  // 输入：无已有实例（无登记、端口空闲），atb serve 冷启动
  const serve = await f_serve(port);
  // 预期 1：启动成功且服务真的在运行
  assert.equal(serve.exitCode, 0, `serve 应冷启动成功（实际退出码 ${serve.exitCode}）：${f_tail(`${serve.stderr}\n${serve.stdout}`)}`);
  const health = await f_health(port);
  assert.equal(health.ok, true, `启动后健康接口应可用：${f_tail(`${serve.stderr}\n${serve.stdout}`)}`);
  // 预期 2：输出当前版本行（构建自身 package.json 的 version，与 health 的 version 同源）
  assert.ok(
    serve.stdout.includes(`版本：${f_BUILD_VERSION}`),
    `冷启动成功输出应含版本行「版本：${f_BUILD_VERSION}」（与 /api/health version 同源），实际输出：${f_tail(serve.stdout)}`,
  );
});

/**
 * 场景：SC-02 同端口已有健康实例（startedAt 为当前、非过旧）时 atb serve 复用，输出包含该运行
 *       实例的版本「版本：<health 的 version>」，而非本次命令所在构建的版本。
 * 实现前红灯：基线复用输出只有「复用现有实例 / 项目」行，不含任何版本行。
 * 输入：【服务】真实空闲端口 P 上的假看板（/api/health 200，载荷带 version: '9.9.9-rc1' 特值，
 *       startedAt 为当前时间、pid、mode 齐备——真实 health 载荷形状）；【命令】atb serve（同端口 P）。
 * 预期：serve 退出码 0，输出复用现有实例提示（既有行为保持）；
 * 预期 2：stdout 含「版本：9.9.9-rc1」——特值与本地构建版本（${f_BUILD_VERSION}）不同，证明打印的
 *         是运行实例版本而非本地构建版本；假看板复用后不受影响。
 * 单号：REQ-20261221-002（SPEC-02）。
 */
test('SC-02 复用已有实例输出运行实例版本', async function testReusePrintsRunningInstanceVersion(t) {
  const port = await f_freePort();
  f_world(t);

  // 输入：同端口假看板（健康非过旧，version 为与本地构建不同的特值）
  await f_fakeBoard(t, port, () => ({ ok: true, port, pid: 4321, startedAt: new Date().toISOString(), mode: 'default', version: '9.9.9-rc1' }));
  const serve = await f_serve(port);
  // 预期 1：复用成功，既有提示保持
  assert.equal(serve.exitCode, 0, `复用路径应成功退出（实际退出码 ${serve.exitCode}）：${f_tail(`${serve.stderr}\n${serve.stdout}`)}`);
  assert.ok(serve.stdout.includes('复用现有实例'), `应输出复用现有实例提示（既有行为保持）：${f_tail(serve.stdout)}`);
  // 预期 2：输出运行实例版本（health version 特值），不是本地构建版本
  assert.ok(
    serve.stdout.includes('版本：9.9.9-rc1'),
    `复用输出应含运行实例版本「版本：9.9.9-rc1」（非本地构建版本 ${f_BUILD_VERSION}），实际输出：${f_tail(serve.stdout)}`,
  );
  const health = await f_health(port);
  assert.equal(health.ok, true, `复用后原实例健康接口应仍可用：${JSON.stringify(health.json || health.status)}`);
});

/**
 * 场景：SC-03 旧实例健康载荷没有 version 字段（早于版本字段下发的旧服务）时，serve 复用不受阻，
 *       版本行按「未知」占位输出「版本：未知」，不新增失败模式。
 * 实现前红灯：基线复用输出不含任何版本行——「版本：未知」自然缺失。
 * 输入：【服务】真实空闲端口 P 上的假看板（/api/health 200，载荷带 startedAt / pid / mode、
 *       刻意不带 version 字段——旧实例形态）；【命令】atb serve（同端口 P）。
 * 预期：serve 退出码 0，输出复用现有实例提示（复用行为不变）；
 * 预期 2：stdout 含「版本：未知」占位，不因版本信息缺失报错或另起新实例。
 * 单号：REQ-20261221-002（SPEC-03）。
 */
test('SC-03 复用旧实例无版本字段按未知占位', async function testReuseLegacyInstanceShowsUnknownVersion(t) {
  const port = await f_freePort();
  f_world(t);

  // 输入：同端口旧实例（健康非过旧，健康载荷无 version 字段）
  await f_fakeBoard(t, port, () => ({ ok: true, port, pid: 4321, startedAt: new Date().toISOString(), mode: 'default' }));
  const serve = await f_serve(port);
  // 预期 1：复用不受阻，既有提示保持
  assert.equal(serve.exitCode, 0, `旧实例复用应成功退出（实际退出码 ${serve.exitCode}）：${f_tail(`${serve.stderr}\n${serve.stdout}`)}`);
  assert.ok(serve.stdout.includes('复用现有实例'), `旧实例复用应保持复用现有实例提示：${f_tail(serve.stdout)}`);
  // 预期 2：版本按「未知」占位
  assert.ok(
    serve.stdout.includes('版本：未知'),
    `旧实例无版本信息时输出应按「未知」占位（含「版本：未知」），实际输出：${f_tail(serve.stdout)}`,
  );
  const health = await f_health(port);
  assert.equal(health.ok, true, `复用后旧实例健康接口应仍可用（不得被替换）：${JSON.stringify(health.json || health.status)}`);
});
