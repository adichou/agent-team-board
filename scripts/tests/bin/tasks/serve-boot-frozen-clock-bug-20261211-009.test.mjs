// BUG-20261211-009 用例：bin 自带装配在冻结 lite-timer 时钟后裸等 serve，冷启动首轮等待挂死。
// 同根因第二处装配面——第一处（i_openBoard）已由 BUG-20261211-008 修复。
// 覆盖面：装配顺序与 cron-shutdown-paths-bug-20261204-006.test.mjs 同构（liteTimer.t_mock({ now })
// 先于 spawn `atb serve`，随后裸 waitForClose）时，serve 冷启动应能完成、CLI 正常退出（EXPECT-01）；
// 冻结时钟下再次调用 serve 复用现有实例即时退出、不因装配挂死连坐（EXPECT-02）。
// 环境边界：lite 五门面 + lite-timer 全部 t_mock（冻结纪元与 cron 文件同值），CLI 经安装得到的 atb
// 命令启动（i_installedAtbEnv），守护与探活走内存世界，不 Mock 自研业务步骤；本单不涉及 cron 注入，
// 不装 cron-tasks.mjs 的遮蔽绑定。
// 等待方式（REQ-20261217-008 修订）：共享 i_waitForServeClose 在冻结态自行「解冻 → 真实时钟纯等
// 退出 → 重冻结」（解冻先于本装配的 spawn——t_mock 后立即调用即进入窗口前的探测时序，见
// serve-clock 文件头），拨动等待与 20 秒守护竞赛退役：真实定时器竞赛被 lint 清零，共享等待不再
// 可能因冻结挂死；若共享等待回归成挂死，由运行器按文件预算判负（护栏仍失败，呈现变慢）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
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

const f_EPOCH = Date.parse('2026-11-25T10:00:30.000Z'); // 与 cron-shutdown-paths 装配同纪元，忠实复现第二处装配面
const f_ROOT = '/mock/project';
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url)); // 仓库真实盘：serve/server 源码走真实读取
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs'))); // lite 框架真实盘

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

// 私有：装配与 cron 文件同构的 bin 内存世界并 spawn `atb serve`，返回 CLI 关闭等待与观测口。
// 装配顺序是本缺陷的触发条件：liteTimer.t_mock({ now }) 冻结时钟先于 spawn——与
// cron-shutdown-paths-bug-20261204-006.test.mjs 的 f_openBoard 同序；冻结态裸 waitForClose 永不
// 返回。本装配只搭世界、记账与拉起 CLI，不做等待、不做断言——等待由共享 i_waitForServeClose 在
// 冻结态自行解冻完成（REQ-20261217-008）。
async function f_serveWorld(t) {
  const port = await f_freePort();
  t.after(() => {
    liteTimer.t_unmock();
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock();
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
  // REQ-20261217-008：closing 换共享解冻等待——冻结态自行「解冻 → 真实时钟纯等退出 → 重冻结」
  //（解冻先于 serve 排下轮询定时器，命令真实退出后时钟已回到 f_EPOCH），子进程关闭即返。
  return { port, cli, stderrText: () => stderr, closing: i_waitForServeClose(cli) };
}

/**
 * 场景：冻结 lite-timer 时钟后（先于 spawn，与 cron-shutdown-paths 装配同序），bin 自带装配
 * 冷启动 atb serve（空闲端口 + 内存世界，走真实 CLI 冷启动分支：spawn 守护 → 25×200ms 启动轮询）。
 * 输入：【文件】内存卷板根骨架与注册表；【命令】atb serve（i_installedAtbEnv 安装链）；【进程】
 * 共享 i_waitForServeClose 解冻等待 CLI 退出。
 * 预期：CLI 退出（code 0）且时钟回到用例起点，健康接口 200 且返回服务 PID——serve 启动等待不得
 * 挂在冻结时钟上（共享等待自行解冻）。
 * 单号：BUG-20261211-009（EXPECT-01）· REQ-20261217-008（等待方式修订）
 */
test('冻结时钟下 bin 装配冷启动 serve 完成且 CLI 正常退出', async function testFrozenClockServeBootCompletes(t) {
  const world = await f_serveWorld(t); // 装配直接调用：t_mock 与 atb 入口 spawn 在用例可达链上
  const closed = await world.closing; // 共享等待在冻结态自行解冻（REQ-20261217-008）
  assert.deepEqual(closed, { code: 0, signal: null }, `atb serve 应启动成功并退出：${world.stderrText().slice(0, 2000)}`);
  assert.equal(liteTimer.now(), f_EPOCH, '等待返回后虚拟时钟应冻结回用例起点（解冻窗口只包含服务启动）');
  const health = await f_request(world.port, '/api/health');
  assert.equal(health.status, 200, '冷启动后看板健康接口应可用');
  assert.ok(Number.isFinite(Number(health.json && health.json.pid)), `健康接口应返回服务 PID：${JSON.stringify(health.json)}`);
});

/**
 * 场景：冻结时钟下冷启动完成后，同一端口再次调用 atb serve（复用分支：健康 ok → 不另起实例），
 * 修复不得让重复调用回归成挂死或误重启。
 * 输入：同 EXPECT-01 的冻结装配；冷启动完成后第二次 spawn atb serve（同端口同环境）。
 * 预期：第二次调用即时退出（code 0），stdout 报告复用现有实例，健康接口仍 200。
 * 单号：BUG-20261211-009（EXPECT-02）· REQ-20261217-008（等待方式修订）
 */
test('冻结时钟下重复调用 serve 复用现有实例即时退出', async function testFrozenClockServeReuseExits(t) {
  const world = await f_serveWorld(t);
  let stdoutText = '';
  const closed = await world.closing; // 共享等待在冻结态自行解冻（REQ-20261217-008）
  const env = i_installedAtbEnv({ ...process.env, ATB_PORT: String(world.port), ATB_HOST: '127.0.0.1', ATB_REGISTRY: '/mock/registry.json' });
  const again = liteChildProcess.spawn('atb', ['serve'], { cwd: f_ROOT, env });
  // BUG-20261211-009 修订：stdout 收集面改为第二个子进程——「复用现有实例」由 again 的复用分支
  // 打印；原收集面接在世界首子进程（cli，冷启动打印「已后台启动」）上。
  again.stdout.on('data', (chunk) => { stdoutText += chunk; });
  // 复用分支首次探活即命中、不排定时器，冻结态下裸等即时返回（不走解冻窗口也安全）
  const closedAgain = await liteChildProcess.waitForClose(again);
  assert.deepEqual(closed, { code: 0, signal: null }, `首次冷启动应成功退出：${world.stderrText().slice(0, 2000)}`);
  assert.deepEqual(closedAgain, { code: 0, signal: null }, `重复调用应走复用分支并退出：${world.stderrText().slice(0, 2000)}`);
  assert.ok(stdoutText.includes('复用现有实例'), `重复调用应报告复用现有实例，不误重启：stdout=${JSON.stringify(stdoutText.slice(0, 500))}`);
  const health = await f_request(world.port, '/api/health');
  assert.equal(health.status, 200, '复用后看板健康接口应仍可用');
});
