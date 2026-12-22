// REQ-20261222-006 看板服务单实例互斥：启动时发现另一端口的实例直接报错（命令行黑盒用例，lite 链）。
// 覆盖面：实例登记文件（ATB_SERVER_REGISTRY 指到内存卷临时路径，不触用户真实
// ~/.agent-team-board/server.json）的启动闸门与登记生命周期——异端口已有实例报错退出（SC-01）、
// 同端口已有实例复用行为不变（SC-02）、无实例启动后登记本次实例（SC-03）、两个启动并发最终只有
// 一个实例（SC-04）、残留登记（进程已死）按无实例处理并覆盖（SC-05）、登记进程存活但不响应健康
// 检查（僵死）报错退出（SC-06）、正常退出清除登记（SC-07）、直接 node scripts/server.mjs 启动
// 同受约束（SC-08）。
// 实现前红灯：基线代码没有任何实例登记与闸门——SC-01/SC-04/SC-05/SC-06/SC-08 红在「应报错退出，
// 实际退出码 0（第二个实例照常启动）」，SC-03 红在「登记文件从未写入」，SC-07 红在「登记文件从未
// 被清除」（实现前文件根本不会存在，清除断言随之必红）；SC-02 是既有复用行为的回归守卫，基线即绿。
// 业务真实执行：atb serve 经安装得到的 atb 命令（bin/atb 包装器）启动；直接启动用例经 node 命令
// 拉起真实 scripts/server.mjs；健康探测与登记读写经 lite-http / lite-fs 内存世界，假看板经
// lite-server 虚拟服务挂在真实空闲端口——不触开发机在用的真实看板服务（7777 / 8888），也不写
// 真实磁盘。ATB_SHUTDOWN_FORCE_MS 收紧强退时限加快关停用例；存活进程用挂起的虚拟子进程构造
//（其 pid 在内存世界进程登记表内，信号 0 可探），已死进程用真实存在过、已退出的虚拟子进程 pid
// 构造（生产信号 0 探测返回 ESRCH，与真实残留登记同构）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_dependencyExcludeRoots, i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node 供 CLI/守护/存活子进程，os 供
// bin/atb 包装器的 sh 解释执行与 SIGTERM 投递（liteProcess.kill → kill 命令）。
t_installNodeCommands();
t_installOsCommands();

const f_ROOT = '/mock/project';
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')));
const f_REGISTRY_FILE = '/mock/instance/server.json'; // ATB_SERVER_REGISTRY：登记文件指到内存卷，不触用户真实登记
const f_BOARD_REGISTRY = '/mock/registry.json'; // 项目注册表（既有 ATB_REGISTRY 通道）

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭；必须在 lite-server mock 前调用），
// 供内存看板声明监听——开发机 7777 / 8888 上可能有正在使用的真实看板，绝不使用固定端口。
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：装配内存世界（四门面 + 命令集 + 项目骨架 + 独立登记文件路径）。端口必须先于本函数取好
//（f_freePort 在真实盘探测），项目注册表指向内存卷。
function f_world(t) {
  t.after(() => {
    mgr.command('node').t_onRun(null);
    liteChildProcess.t_unmock();
    liteServer.t_unmock();
    liteHttp.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  });
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261221-012）：条目工作区布局下
  // 依赖在存放根链接里，不排除会被内存卷遮住、atb 安装时误判依赖未准备。
  liteFs.t_mock({ exclude: [f_REPO, f_LIB, ...i_dependencyExcludeRoots()] });
  liteHttp.t_mock();
  liteServer.t_mock();
  liteChildProcess.t_mock();
  liteProcess.t_mock({ cwd: f_ROOT });
  liteFs.mkdirSync('/tmp', { recursive: true }); // serve 守护日志 openSync('/tmp/...','a') 需父目录存在
  liteFs.mkdirSync(`${f_ROOT}/agent-team-board/data`, { recursive: true });
  liteFs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'demo-project', version: '1.0.0', private: true }));
  liteFs.writeFileSync(f_BOARD_REGISTRY, JSON.stringify({ version: 1, projects: [f_ROOT] }));
}

// 私有：构造一个存活的虚拟子进程（挂起不退出的 node -e），返回其 pid——登记指向它时信号 0 可探
// 到存活。用例收尾 SIGKILL 清理（分析轮修订：世界先于本钩子复位时，kill 落到真实 pid 空间——目标
// 号不存在按 ESRCH、命中无权信号的真实进程按 EPERM，都视为「清理目标已随世界复位不可达」，不再
// 让收尾钩子在全量并行负载下随机失败），不留挂起进程泄漏到同文件后续用例。
async function f_alivePid(t) {
  const proc = liteChildProcess.spawn('node', ['-e', 'setInterval(() => {}, 60_000)']);
  t.after(() => {
    try {
      liteProcess.kill(proc.pid, 'SIGKILL');
    } catch (e) {
      const text = e && e.code ? String(e.code) : String(e && e.message ? e.message : e);
      if (!(text.includes('ESRCH') || text.includes('EPERM'))) throw e;
    }
  });
  return proc.pid;
}

// 私有：构造一个已退出的虚拟子进程的 pid（真实存在过、现已不在）——生产信号 0 探测返回 ESRCH，
// 与真实机器上进程退出后残留登记的「进程号已不存在」同构（BUG-20261217-011 用例同款构造）。
async function f_deadPid() {
  const exited = liteChildProcess.spawn('node', ['-e', 'process.exit(0)']);
  await liteChildProcess.waitForClose(exited);
  return exited.pid;
}

// 私有：播种一条实例登记（形态与生产写入一致：pid/port/buildRoot/mode/startedAt/healthUrl）。
function f_seedRegistration(fields) {
  liteFs.mkdirSync(path.dirname(f_REGISTRY_FILE), { recursive: true });
  liteFs.writeFileSync(f_REGISTRY_FILE, `${JSON.stringify({
    buildRoot: '/mock/other-build', mode: 'beta', startedAt: '2026-12-22T00:00:00.000Z', ...fields,
  }, null, 2)}\n`);
}

// 私有：读取内存卷里的登记文件并解析；不存在 / 损坏返回 null（断言侧自行给出诊断）。
function f_readRegistration() {
  try {
    return JSON.parse(liteFs.readFileSync(f_REGISTRY_FILE, 'utf8'));
  } catch {
    return null;
  }
}

// 私有：经安装的 atb 命令后台启动看板（bin/atb 包装器 → 默认模式，ATB_PORT 显式指定端口），
// 等命令退出并返回 { exitCode, stdout, stderr }。
function f_serve(port) {
  const child = liteChildProcess.spawn('atb', ['serve'], {
    cwd: f_ROOT,
    env: i_installedAtbEnv({
      ...process.env,
      ATB_PORT: String(port),
      ATB_HOST: '127.0.0.1',
      ATB_REGISTRY: f_BOARD_REGISTRY,
      ATB_SERVER_REGISTRY: f_REGISTRY_FILE,
      ATB_SHUTDOWN_FORCE_MS: '300',
    }),
  });
  let stdout = '';
  let stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  return liteChildProcess.waitForClose(child).then((closed) => ({ exitCode: closed.code, stdout, stderr }));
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

// 私有：向服务进程发 SIGTERM 并等服务退出（既有优雅关停通道，liteProcess.kill → os kill 命令）。
function f_stopServer(pid) {
  liteProcess.kill(pid, 'SIGTERM');
}

// 私有：断言消息里只放可打印净化后的命令输出——CLI 输出可能含控制字节，原样内嵌断言消息
// 会卡住 node:test 的失败报告器。
function f_tail(value) {
  return String(value ?? '').replace(/[^\x20-\x7e\u4e00-\u9fff]/g, ' ').trim().slice(0, 400);
}



/**
 * 场景：SC-01 本机已有实例（登记文件指向存活且健康响应的实例，端口 7777 档外的真实空闲端口 P1）
 *       时，atb serve 以另一端口 P2 启动直接报错退出，不另起第二个实例。
 * 实现前红灯：基线代码没有实例登记与闸门——serve 在 P2 照常冷启动成功（退出码 0）。
 * 输入：【登记】P1 实例登记（pid 为存活虚拟进程、健康地址指向 P1 假看板）；【服务】P1 假看板
 *       /api/health 200；【命令】atb serve（ATB_PORT=P2，与登记端口不同）。
 * 预期 1：serve 非 0 退出，报错点名已有实例端口 P1、进程号、启动时间、构建根与 beta 模式，并给
 *         出处理办法（停掉它或访问它的端口）；
 * 预期 2：P2 上没有新实例（健康请求连接失败），P1 假看板不受影响。
 * 单号：REQ-20261222-006（验收标准 1）。
 */
test('SC-01 异端口已有实例时 serve 报错退出不另起', async function testDifferentPortInstanceBlocksServe(t) {
  const existingPort = await f_freePort();
  const wantedPort = await f_freePort();
  f_world(t);
  const alive = await f_alivePid(t);
  f_seedRegistration({ pid: alive, port: existingPort, healthUrl: `http://127.0.0.1:${existingPort}/api/health` });
  await f_fakeBoard(t, existingPort, () => ({ ok: true, port: existingPort, pid: alive, mode: 'beta' }));

  // 输入：atb serve 想以 P2 启动，登记指向 P1 的存活实例
  const serve = await f_serve(wantedPort);
  const text = `${serve.stderr}\n${serve.stdout}`;

  // 预期 1：非 0 退出，报错点名已有实例的端口、进程号、启动时间、构建根、模式与处理办法
  assert.notEqual(serve.exitCode, 0, `异端口已有实例时 serve 应报错退出（实际退出码 ${serve.exitCode}）：${f_tail(text)}`);
  assert.ok(text.includes(String(existingPort)), `报错应点名已有实例端口 ${existingPort}：${f_tail(text)}`);
  assert.ok(text.includes(String(alive)), `报错应点名已有实例进程号 ${alive}：${f_tail(text)}`);
  assert.ok(text.includes('2026-12-22T00:00:00.000Z'), `报错应点名已有实例启动时间：${f_tail(text)}`);
  assert.ok(text.includes('/mock/other-build'), `报错应点名已有实例构建根：${f_tail(text)}`);
  assert.ok(text.includes('beta'), `报错应点名已有实例启动模式 beta：${f_tail(text)}`);
  assert.ok(/kill|停掉|停止/.test(text), `报错应给出处理办法（停掉已有实例）：${f_tail(text)}`);
  // 预期 2：P2 上没有新实例，P1 假看板不受影响
  const wanted = await f_health(wantedPort);
  assert.equal(wanted.ok, false, `P2 上不应另起新实例（健康请求应连接失败，实际：${JSON.stringify(wanted.json || wanted.status)}）`);
  const existing = await f_health(existingPort);
  assert.equal(existing.ok, true, '已有实例所在端口应不受影响');
});

/**
 * 场景：SC-02 已有实例与本次启动端口相同（登记指向 P1 存活实例、serve 也以 P1 启动）时，行为与
 *       现在完全一致——复用现有实例，不报错。
 * 输入：【登记】P1 实例登记（pid 为存活虚拟进程）；【服务】P1 假看板 /api/health 200（startedAt
 *       为当前时间，版本判定为新，走复用分支）；【命令】atb serve（ATB_PORT=P1）。
 * 预期：serve 退出码 0，输出复用现有实例提示；不谎报已后台启动；P1 假看板仍存活。
 * 单号：REQ-20261222-006（验收标准 2）。
 */
test('SC-02 同端口已有实例时 serve 复用行为不变', async function testSamePortInstanceReuses(t) {
  const port = await f_freePort();
  f_world(t);
  const alive = await f_alivePid(t);
  f_seedRegistration({ pid: alive, port, healthUrl: `http://127.0.0.1:${port}/api/health` });
  await f_fakeBoard(t, port, () => ({ ok: true, port, pid: alive, startedAt: new Date().toISOString(), mode: 'default' }));

  // 输入：atb serve 与登记实例同端口
  const serve = await f_serve(port);
  const text = `${serve.stderr}\n${serve.stdout}`;

  // 预期：复用现有实例，退出码 0，不另起新实例
  assert.equal(serve.exitCode, 0, `同端口已有实例时 serve 应复用并成功退出（实际退出码 ${serve.exitCode}）：${f_tail(text)}`);
  assert.ok(text.includes('复用现有实例'), `应输出复用现有实例提示（既有行为保持）：${f_tail(text)}`);
  assert.ok(!text.includes('已后台启动'), `复用路径不得谎报已后台启动：${f_tail(text)}`);
  const health = await f_health(port);
  assert.equal(health.ok, true, '复用后原看板健康接口应仍可用');
});

/**
 * 场景：SC-03 本机没有任何实例（无登记文件）时，atb serve 正常启动，登记文件写入本次实例信息
 *       （进程号、端口、构建根、模式、启动时间、健康检查地址六项，与健康接口一致）。
 * 实现前红灯：基线代码从不写登记——ATB_SERVER_REGISTRY 指向的文件不存在。
 * 输入：【登记】无登记文件；【命令】atb serve（空闲端口 P）。
 * 预期 1：serve 退出码 0，服务健康接口可用；
 * 预期 2：登记文件写入，pid/port/mode/startedAt/buildRoot/healthUrl 与健康接口载荷一致。
 * 单号：REQ-20261222-006（验收标准 3 · 检测方式：环境变量覆盖项）。
 */
test('SC-03 无实例启动后登记写入本次实例信息', async function testFreshStartWritesRegistration(t) {
  const port = await f_freePort();
  f_world(t);

  // 输入：无登记文件，atb serve 正常启动
  const serve = await f_serve(port);
  const text = `${serve.stderr}\n${serve.stdout}`;
  assert.equal(serve.exitCode, 0, `无实例时 serve 应正常启动（实际退出码 ${serve.exitCode}）：${f_tail(text)}`);
  const health = await f_health(port);
  assert.equal(health.ok, true, `启动后健康接口应可用：${f_tail(text)}`);

  // 预期 2：登记文件写入且六项信息与健康接口一致
  const reg = f_readRegistration();
  assert.ok(reg, `登记文件应写入 ${f_REGISTRY_FILE}（实际不存在）`);
  assert.equal(reg.pid, health.json.pid, `登记进程号应与健康接口一致（登记 ${reg.pid} / health ${health.json.pid}）`);
  assert.equal(reg.port, port, `登记端口应为本次端口 ${port}（实际 ${reg.port}）`);
  assert.equal(reg.mode, health.json.mode, `登记模式应与健康接口一致（登记 ${reg.mode} / health ${health.json.mode}）`);
  assert.equal(reg.startedAt, health.json.startedAt, `登记启动时间应与健康接口一致（登记 ${reg.startedAt} / health ${health.json.startedAt}）`);
  assert.equal(reg.buildRoot, health.json.build.root, `登记构建根应与健康接口一致（登记 ${reg.buildRoot} / health ${health.json.build && health.json.build.root}）`);
  assert.equal(reg.healthUrl, `http://127.0.0.1:${port}/api/health`, `登记健康地址应为 http://127.0.0.1:${port}/api/health（实际 ${reg.healthUrl}）`);
});

/**
 * 场景：SC-04 两个 atb serve 并发执行（不同端口、同一登记文件，本机原本没有实例）：最终只有
 *       一个实例在运行，另一个报错退出。
 * 实现前红灯：基线代码没有闸门与原子登记——两个 serve 都成功（退出码均 0），两个端口都有服务。
 * 输入：【命令】两个 atb serve 同时启动（Promise.all，端口 P1 / P2，同一 ATB_SERVER_REGISTRY）。
 * 预期 1：两个 serve 恰好一个退出码 0；
 * 预期 2：恰好一个端口有健康服务（退出码 0 的那个端口 200，另一端口连接失败）；
 * 预期 3：登记文件的 pid 与存活实例健康接口的 pid 一致。
 * 单号：REQ-20261222-006（验收标准 4 · 规格 4 并发原子）。
 */
test('SC-04 并发启动最终只有一个实例运行', async function testConcurrentStartsYieldSingleInstance(t) {
  const portA = await f_freePort();
  const portB = await f_freePort();
  f_world(t);

  // 输入：两个启动命令并发执行
  const [serveA, serveB] = await Promise.all([f_serve(portA), f_serve(portB)]);
  const zeroCount = [serveA, serveB].filter((s) => s.exitCode === 0).length;

  // 预期 1：恰好一个启动成功
  assert.equal(zeroCount, 1, `并发启动应恰好一个成功（实际退出码 A=${serveA.exitCode} B=${serveB.exitCode}）\nA：${f_tail(`${serveA.stderr}\n${serveA.stdout}`)}\nB：${f_tail(`${serveB.stderr}\n${serveB.stdout}`)}`);
  const winner = serveA.exitCode === 0 ? { port: portA, serve: serveA } : { port: portB, serve: serveB };
  const loserPort = serveA.exitCode === 0 ? portB : portA;
  // 预期 2：胜者端口有健康服务，另一端口没有实例
  const winnerHealth = await f_health(winner.port);
  assert.equal(winnerHealth.ok, true, `成功一侧的端口 ${winner.port} 应有健康服务：${f_tail(`${winner.serve.stderr}\n${winner.serve.stdout}`)}`);
  const loserHealth = await f_health(loserPort);
  assert.equal(loserHealth.ok, false, `失败一侧的端口 ${loserPort} 不应有实例在运行（健康请求应连接失败）`);
  // 预期 3：登记文件指向存活实例
  const reg = f_readRegistration();
  assert.ok(reg, '并发后登记文件应存在');
  assert.equal(reg.pid, winnerHealth.json.pid, `登记 pid 应与存活实例一致（登记 ${reg.pid} / health ${winnerHealth.json.pid}）`);
  assert.equal(reg.port, winner.port, `登记端口应为存活实例端口 ${winner.port}（实际 ${reg.port}）`);
});

/**
 * 场景：SC-05 残留登记（登记的进程号已不存在）时不阻碍启动：atb serve 正常启动并覆盖登记为
 *       本次实例。
 * 实现前红灯：基线代码不理会登记文件——启动成功但登记内容保持残留原样（pid 不会变成新实例）。
 * 输入：【登记】pid 为已退出虚拟进程的残留登记（端口指向旧端口）；【命令】atb serve（空闲端口 P）。
 * 预期 1：serve 退出码 0，新实例健康接口可用；
 * 预期 2：登记被覆盖：pid/port 与新实例一致，不再是残留的旧值。
 * 单号：REQ-20261222-006（验收标准 5 · 检测方式：残留登记）。
 */
test('SC-05 残留登记按无实例处理并覆盖', async function testStaleRegistrationOverwritten(t) {
  const port = await f_freePort();
  f_world(t);
  const dead = await f_deadPid();
  f_seedRegistration({ pid: dead, port: 59999, healthUrl: 'http://127.0.0.1:59999/api/health' });

  // 输入：残留登记在场（进程已不存在），atb serve 正常启动
  const serve = await f_serve(port);
  const text = `${serve.stderr}\n${serve.stdout}`;
  assert.equal(serve.exitCode, 0, `残留登记不应阻碍启动（实际退出码 ${serve.exitCode}）：${f_tail(text)}`);
  const health = await f_health(port);
  assert.equal(health.ok, true, `新实例健康接口应可用：${f_tail(text)}`);

  // 预期 2：登记覆盖为本次实例
  const reg = f_readRegistration();
  assert.ok(reg, '覆盖后登记文件应存在');
  assert.equal(reg.pid, health.json.pid, `登记 pid 应覆盖为新实例（登记 ${reg.pid} / health ${health.json.pid}，残留 ${dead}）`);
  assert.equal(reg.port, port, `登记端口应覆盖为 ${port}（实际 ${reg.port}）`);
});

/**
 * 场景：SC-06 登记的进程号存在但不响应健康检查（僵死进程）时，atb serve 报错退出：报错给出该
 *       进程号并说明它不响应请求，不视为端口空闲、不另起新实例。
 * 实现前红灯：基线代码没有闸门——serve 照常启动成功（退出码 0）。
 * 输入：【登记】pid 为存活虚拟进程，健康地址指向没有服务的端口（连接失败 = 不响应）；【命令】
 *       atb serve（另一空闲端口 P）。
 * 预期 1：serve 非 0 退出，报错含该进程号并说明不响应请求；
 * 预期 2：P 上没有新实例；登记保持原样（未被新实例覆盖）。
 * 单号：REQ-20261222-006（验收标准 6 · 检测方式：僵死进程）。
 */
test('SC-06 僵死进程登记报错退出并点名进程号', async function testZombieRegistrationBlocksServe(t) {
  const wantedPort = await f_freePort();
  f_world(t);
  const alive = await f_alivePid(t);
  // 僵死形态：进程存活，但登记的健康地址上没有任何服务应答（lite-http 内存世界连接失败）
  f_seedRegistration({ pid: alive, port: 59998, healthUrl: 'http://127.0.0.1:59998/api/health' });

  // 输入：atb serve 想以 P 启动，登记进程存活但不响应
  const serve = await f_serve(wantedPort);
  const text = `${serve.stderr}\n${serve.stdout}`;

  // 预期 1：非 0 退出，报错点名进程号并说明不响应
  assert.notEqual(serve.exitCode, 0, `僵死进程登记应让 serve 报错退出（实际退出码 ${serve.exitCode}）：${f_tail(text)}`);
  assert.ok(text.includes(String(alive)), `报错应给出僵死进程号 ${alive}：${f_tail(text)}`);
  assert.ok(text.includes('不响应'), `报错应说明该进程不响应请求：${f_tail(text)}`);
  // 预期 2：不另起新实例，登记保持原样
  const wanted = await f_health(wantedPort);
  assert.equal(wanted.ok, false, `P 上不应另起新实例（健康请求应连接失败，实际：${JSON.stringify(wanted.json || wanted.status)}）`);
  const reg = f_readRegistration();
  assert.ok(reg, '登记文件应保持原样');
  assert.equal(reg.pid, alive, `登记不应被新实例覆盖（pid 应仍为 ${alive}，实际 ${reg && reg.pid}）`);
});

/**
 * 场景：SC-07 服务正常退出（SIGTERM 优雅关停）后登记被清除，端口释放。
 * 实现前红灯：基线代码从不写登记——文件根本不存在，先「启动后有登记」的前置就红，清除断言随之必红。
 * 输入：【命令】atb serve 正常启动（空闲端口 P）；【进程】向健康接口返回的服务 pid 发 SIGTERM。
 * 预期 1：启动后登记文件在场（前置基线）；
 * 预期 2：SIGTERM 后服务退出、端口释放，登记文件被清除（不存在）。
 * 单号：REQ-20261222-006（验收标准 7 · 检测方式：正常退出清除）。
 */
test('SC-07 正常退出后登记被清除', async function testGracefulExitClearsRegistration(t) {
  const port = await f_freePort();
  f_world(t);

  // 前置：正常启动，登记在场
  const serve = await f_serve(port);
  const text = `${serve.stderr}\n${serve.stdout}`;
  assert.equal(serve.exitCode, 0, `serve 应正常启动（实际退出码 ${serve.exitCode}）：${f_tail(text)}`);
  const health = await f_health(port);
  assert.equal(health.ok, true, `启动后健康接口应可用：${f_tail(text)}`);
  assert.ok(f_readRegistration(), '启动成功后登记文件应已在场（前置基线）');

  // 输入：向服务进程发 SIGTERM（正常退出通道）
  f_stopServer(health.json.pid);

  // 预期 2：服务退出、端口释放、登记被清除
  await expect.poll(async () => (await f_health(port)).ok, { timeout: 10_000, message: '服务应在 SIGTERM 后退出（健康接口连接失败）' }).toBe(false);
  await expect.poll(() => f_readRegistration(), { timeout: 5_000, message: '登记文件应在正常退出后被清除' }).toBe(null);
});

/**
 * 场景：SC-08 直接 node scripts/server.mjs 启动同样受单实例约束：异端口的已有实例让直接启动
 *       报错退出，不另起第二个实例。
 * 实现前红灯：基线 server.mjs 没有闸门——直接启动照常成功并常驻运行（30 秒超时被 SIGTERM 接管，
 * 用例以「status 应为 failed」的红灯断言失败退出，不挂死）。
 * 输入：【登记】P1 实例登记（pid 为存活虚拟进程、健康地址指向 P1 假看板）；【服务】P1 假看板
 *       /api/health 200；【命令】开发者在终端直接以 node 拉起真实 scripts/server.mjs（经宿主
 *       终端工具边界发起，ATB_PORT=P2 与登记端口不同；timeout 30 秒兜底常驻形态）。
 * 预期 1：进程非 0 退出（status failed），报错点名已有实例端口 P1 与进程号；
 * 预期 2：P2 上没有新实例（健康请求连接失败）。
 * 单号：REQ-20261222-006（验收标准 8 · 规格 2 两种启动方式都受约束）。
 */
test('SC-08 直接启动 server.mjs 同受单实例约束', async function testDirectServerStartRespectsGate(t) {
  const existingPort = await f_freePort();
  const wantedPort = await f_freePort();
  f_world(t);
  const alive = await f_alivePid(t);
  f_seedRegistration({ pid: alive, port: existingPort, healthUrl: `http://127.0.0.1:${existingPort}/api/health` });
  await f_fakeBoard(t, existingPort, () => ({ ok: true, port: existingPort, pid: alive, mode: 'beta' }));

  // 输入：终端直接 node scripts/server.mjs 以 P2 前台启动（宿主终端工具边界；闸门拒绝时进程
  // 立即退出，闸门缺失时实例常驻——timeout 30 秒按可观察失败路径接管，不无限等待）
  const agent = i_createMockAgent({
    projectRoot: f_ROOT,
    env: {
      ATB_PORT: String(wantedPort),
      ATB_HOST: '127.0.0.1',
      ATB_REGISTRY: f_BOARD_REGISTRY,
      ATB_SERVER_REGISTRY: f_REGISTRY_FILE,
      ATB_SHUTDOWN_FORCE_MS: '300',
    },
  });
  const outcome = await agent.bash(`node '${f_REPO}scripts/server.mjs'`, { timeout: 30_000 });
  assert.ok(!outcome.blocked, `直接启动不应被守卫钩子拦截：${outcome.reason || ''}`);
  const result = outcome.result;
  const text = `${result.stderr || ''}\n${result.stdout || ''}`;

  // 预期 1：非 0 退出（status failed），报错点名已有实例端口与进程号
  assert.equal(result.status, 'failed', `异端口已有实例时直接启动应报错退出（实际 status ${result.status}、exitCode ${result.exitCode}）：${f_tail(text)}`);
  assert.ok(text.includes(String(existingPort)), `报错应点名已有实例端口 ${existingPort}：${f_tail(text)}`);
  assert.ok(text.includes(String(alive)), `报错应点名已有实例进程号 ${alive}：${f_tail(text)}`);
  // 预期 2：P2 上没有新实例
  const wanted = await f_health(wantedPort);
  assert.equal(wanted.ok, false, `P2 上不应另起新实例（健康请求应连接失败，实际：${JSON.stringify(wanted.json || wanted.status)}）`);
});
