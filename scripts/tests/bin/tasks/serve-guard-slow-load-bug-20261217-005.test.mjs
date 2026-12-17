// BUG-20261217-005 红灯用例（SC-01）：守护进程模块加载慢于装配等待的两处预算。
// 根因与证据见 serve-assembly-slow-load 同号文件头注释与条目 design.md：守护 server.mjs 的
// 真实装载被确定性地拖慢（装载钩子注入 4000 次事件循环轮转，超过驱动预算 60 拍 ≈ 1500 次轮转，
// 也超过 CLI 启动轮询 25×200ms 虚拟拍的烧完速度）后，serve 在守护就绪前就会放弃——现状以
// 「装配失败（未在虚拟时钟驱动预算内退出）」红灯；驱动预算单独修复后仍会在虚拟轮询拍耗尽处按
// 「服务启动失败」退出 1——本用例只在两处放弃判据都带真实时间预算后才转绿。放弃后在途 serve
// 仍继续执行，门面还原后外溢真实世界；本用例带防外溢围栏（f_fenceOutstandingCli）。
// 环境边界：lite 五门面 + lite-timer 全部 t_mock（与 serve-boot-frozen-clock-bug-20261211-009
// 同构装配），CLI 经安装得到的 atb 命令启动（i_installedAtbEnv），守护与探活走内存世界，不
// Mock 自研业务步骤；「慢加载」经 node:module register 装载钩子在模块边界注入确定次数的事件
// 循环轮转（不睡真实时间、不替身业务函数——真实模块加载照常执行）。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import { i_waitForServeClose } from '../../lib/serve-clock.mjs';
// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node 供 atb bin 的虚拟执行，os 供进程门面
t_installNodeCommands();
t_installOsCommands();

// 慢加载注入（模块边界，真实加载照常执行）：装载钩子对命中的模块按轮转数配置先空转指定次数的
// 事件循环，再交还默认装载器。配置经状态文件传递——Node 22 起 register 装载钩子跑在独立线程，
// globalThis 不共享（本单对照实验实测：钩子线程读到的恒为空配置），文件是测试与钩子线程的
// 协调通道：spawn 前写入、收尾删除（删除后钩子按 0 处理）。注入目标是模块加载这一
// 「真实世界的异步工作」本身——与高负载下拉慢模块加载等价，但不依赖机器负载、可确定性复现；
// 不使用固定睡眠（时间行为不由真实睡眠模拟）。
const f_STATE_FILE = path.join(os.tmpdir(), `atb-serve-slow-load-guard-${process.pid}.json`); // 进程内唯一，不跨文件泄漏
register('data:text/javascript,' + encodeURIComponent(`
import fs from 'node:fs';
export async function load(url, context, next) {
  const pathname = String(url).split('?')[0];
  const suffix = pathname.endsWith('/scripts/atb.mjs') ? 'atb' : pathname.endsWith('/scripts/server.mjs') ? 'server' : null;
  let turns = 0;
  if (suffix) {
    try { turns = Number(JSON.parse(fs.readFileSync('${f_STATE_FILE}', 'utf8'))[suffix]) || 0; } catch { turns = 0; }
  }
  for (let i = 0; i < turns; i++) await new Promise((resolve) => setImmediate(resolve));
  return next(url, context);
}`), { parentURL: import.meta.url });

// 私有：登记慢加载轮转数（spawn 前调用）。先强制还原 lite-fs（幂等）保证直写真实盘——不依赖
// 上一用例收尾还原是否成功；省略的键按 0 处理。
function f_armSlowLoad(turns) {
  liteFs.t_unmock();
  liteFs.writeFileSync(f_STATE_FILE, JSON.stringify({ atb: 0, server: 0, ...turns }));
}
// 私有：撤销慢加载（用例收尾调用）：删除状态文件，钩子读不到即按 0 处理；须在 lite-fs 还原后调用
function f_disarmSlowLoad() {
  liteFs.rmSync(f_STATE_FILE, { force: true });
}

const f_EPOCH = Date.parse('2026-11-25T10:00:30.000Z'); // 与 serve-boot-frozen-clock 装配同纪元
const f_ROOT = '/mock/project';
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url)); // 仓库真实盘：serve/server 源码走真实读取
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs'))); // lite 框架真实盘
const f_GUARD_MS = 20_000; // 守护上限：修复后装配秒级完成；异常挂死时 20 秒足够判负
// 轮转数取值依据（确定性红线推导）：驱动预算 60 拍 × 每拍约 25 次事件循环轮转 ≈ 1500 次；
// 注入 4000 次轮转确定性超过预算——CLI 在驱动预算内不可能完成加载（红灯不依赖机器负载边际）。
const f_SLOW_TURNS = 4000;

// 私有：取一个真实空闲端口（真实 http Server 绑定后关闭，先于门面 mock），供内存看板声明监听
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：经 http 门面向看板发 JSON 请求，返回状态码与解析后的 JSON
function f_request(port, pathname) {
  return new Promise((resolve, reject) => {
    const request = liteHttp.request({ hostname: '127.0.0.1', port, path: pathname, method: 'GET' }, (response) => {
      let text = '';
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch { json = null; }
        resolve({ status: response.statusCode, json });
      });
      response.on('error', reject);
    });
    request.on('error', reject);
    request.end();
  });
}

// 私有：装配与 serve-boot-frozen-clock 同构的 bin 内存世界并 spawn `atb serve`，返回关闭等待。
// 本装配只搭世界、记账与拉起 CLI，不做等待、不做断言；慢加载轮转数由用例先行登记。
async function f_serveWorld(t) {
  const port = await f_freePort();
  t.after(() => {
    liteTimer.t_unmock();
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock();
    f_disarmSlowLoad(); // 慢加载逐例撤销（lite-fs 已还原，删除真实状态文件），不污染后续用例
  });
  liteFs.t_mock({ exclude: [f_REPO, f_LIB] });
  liteHttp.t_mock(); liteServer.t_mock(); liteChildProcess.t_mock();
  liteProcess.t_mock({ cwd: f_ROOT });
  liteTimer.t_mock({ now: f_EPOCH });
  liteFs.mkdirSync('/tmp', { recursive: true }); // serve 守护日志 openSync('/tmp/...','a') 需父目录存在
  liteFs.mkdirSync(`${f_ROOT}/agent-team-board/data`, { recursive: true }); // boot 期 dataDirFrom 须命中板根
  liteFs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [f_ROOT] }));
  const cli = liteChildProcess.spawn('atb', ['serve'], { cwd: f_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_HOST: '127.0.0.1', ATB_REGISTRY: '/mock/registry.json' }) });
  let stderr = '';
  cli.stderr.on('data', (chunk) => { stderr += chunk; });
  return { port, cli, stderrText: () => stderr, closing: i_waitForServeClose(cli, () => stderr) };
}

// 私有：带守护竞赛等待一段可能挂死的工作（serve-boot-frozen-clock-bug-20261211-009 同款形态）。
// 工作挂死时守护先到，由调用方断言判负；工作先落定即撤销守护定时器，不留真实时间残留。
async function f_guarded(workBody) {
  let result = null;
  let bootError = null;
  let revokeGuard = () => {};
  const work = Promise.resolve().then(workBody).then(
    (value) => { result = value; },
    (error) => { bootError = error; },
  ).finally(() => revokeGuard());
  await Promise.race([
    work,
    // 守护：race 数组成员内的执行器定时器（lint 放行的超时竞赛形态），只作挂死兜底，不用于时序判定
    new Promise((resolve) => {
      const id = setTimeout(() => resolve(), f_GUARD_MS);
      revokeGuard = () => { clearTimeout(id); resolve(); };
    }),
  ]);
  return { result, bootError };
}

// 私有：防外溢围栏——装配等待放弃后在途 CLI 仍继续执行，若直接还原门面，它会落到真实世界继续
// 跑完（对照实验实测：重启真实 8888 看板、遗留真实守护进程）。围栏在门面仍被内存世界接管的
// 窗口内解冻时钟（在途 CLI 的等待改走原生定时器）等它真正退出，再交由 t.after 还原门面。
// 修复后装配等待已等到退出（exitCode 已置位），围栏即时通过、零等待。
async function f_fenceOutstandingCli(t, cli) {
  if (cli.exitCode !== null || cli.signalCode !== null) return; // 已退出：无需围栏
  liteTimer.t_unmock(); // 解冻时钟（幂等）：在途 CLI 的轮询等待在内存世界内自然走完
  await f_guarded(async () => { await liteChildProcess.waitForClose(cli); });
}

/**
 * 场景：守护进程模块加载慢于装配等待预算（确定性等价注入：server.mjs 装载先空转 4000 次事件
 * 循环轮转再真实加载，守护在 60 拍驱动预算内不可能完成加载并绑定端口）。现状以「驱动预算
 * 耗尽」红灯；驱动预算修复后，守护慢加载仍会让 25×200ms 虚拟轮询拍在守护就绪前烧完、serve
 * 按「服务启动失败」退出 1——本用例只在两处预算都带真实时间兜底后才转绿。
 * 输入：【文件】内存卷板根骨架与注册表；【命令】atb serve（i_installedAtbEnv 安装链，冻结时钟
 * 驱动装配）；【模块】server.mjs 慢加载注入。
 * 预期：serve 等到守护真正绑定端口后探测成功，以 code 0 退出，健康接口 200 且返回服务 PID；
 * 全程不抛装配失败、不按虚拟轮询拍耗尽放弃。
 * 单号：BUG-20261217-005（SC-01）
 */
test('SC-01 守护模块慢加载时 serve 等到就绪而非按虚拟预算放弃', async function testSlowGuardLoadStillBoots(t) {
  f_armSlowLoad({ server: f_SLOW_TURNS }); // 注入：守护模块慢加载
  const world = await f_serveWorld(t);
  const { result, bootError } = await f_guarded(async () => {
    const closed = await world.closing; // 现状红灯点：装配等待在固定拍数预算内放弃（抛装配失败）
    return { closed };
  });
  await f_fenceOutstandingCli(t, world.cli); // 防外溢：在途 serve 在门面还原前收场
  assert.ok(result || bootError, `守护模块慢加载下 atb serve 应在 ${f_GUARD_MS / 1000} 秒守护内完成装配`);
  assert.ok(result, `装配等待不得因固定拍数预算耗尽而放弃（现状红灯：${bootError ? bootError.message.slice(0, 400) : '无'}）`);
  assert.deepEqual(result.closed, { code: 0, signal: null }, `守护真正就绪后 serve 应启动成功并退出（不得按虚拟轮询拍耗尽报服务启动失败）：${world.stderrText().slice(0, 2000)}`);
  const health = await f_request(world.port, '/api/health');
  assert.equal(health.status, 200, '守护真正就绪后看板健康接口应可用');
  assert.ok(Number.isFinite(Number(health.json && health.json.pid)), `健康接口应返回服务 PID：${JSON.stringify(health.json)}`);
});

