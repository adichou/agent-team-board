// BUG-20261211-009 红灯用例：bin 自带装配在冻结 lite-timer 时钟后裸等 serve，冷启动首轮等待挂死
//（红灯用例，修复未实现）。同根因第二处装配面——第一处（i_openBoard）已由 BUG-20261211-008 修复。
// 覆盖面：装配顺序与 cron-shutdown-paths-bug-20261204-006.test.mjs 同构（liteTimer.t_mock({ now })
// 先于 spawn `atb serve`，随后裸 waitForClose）时，serve 冷启动应能完成、CLI 正常退出（EXPECT-01）；
// 冻结时钟下再次调用 serve 复用现有实例即时退出、不因装配挂死连坐（EXPECT-02）。
// 环境边界：lite 五门面 + lite-timer 全部 t_mock（冻结纪元与 cron 文件同值），CLI 经安装得到的 atb
// 命令启动（i_installedAtbEnv），守护与探活走内存世界，不 Mock 自研业务步骤；本单不涉及 cron 注入，
// 不装 cron-tasks.mjs 的遮蔽绑定。
// 红灯形态：沿 BUG-20261211-008 既有口径——装配挂死时由 20 秒竞赛守护兜底把挂死转成断言红灯，
// 不让用例拖到运行器超时；守护先到即由用例本体 assert 给出定位。竞赛成员的真实定时器是 lint 明确
// 放行的超时竞赛形态（Promise.race 数组成员内的执行器定时器）；work 先落定即 clearTimeout 撤销守护
//（Promise.race 不取消败者，不撤销会让 20 秒原生句柄挂在事件循环上，违 REQ-20261202-002）。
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
const f_GUARD_MS = 20_000; // 守护上限：修复后冷启动秒级完成；冻结挂死时 20 秒足够判负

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
// 装配顺序是本缺陷的触发条件：liteTimer.t_mock({ now }) 冻结时钟必须先于 spawn——与
// cron-shutdown-paths-bug-20261204-006.test.mjs 的 f_openBoard 同序；serve 冷启动首轮
// 「先睡 200ms 再探测」（scripts/atb.mjs f_serveCmd，REQ-20261211-001 起走 lite-timer）冻在
// 模块级虚拟时钟上，裸 waitForClose 永不返回。本装配只搭世界、记账与拉起 CLI，不做等待、
// 不做断言——等 CLI 关闭是否挂死正是被观测的行为，等待与判负由用例本体的守护竞赛完成。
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
  // BUG-20261211-009 修复：closing 换共享驱动等待——冻结时钟下裸 waitForClose 永不返回（本缺陷挂死点），
  // 驱动等待在装配期并行推进虚拟时钟，子进程关闭即返；预算耗尽抛装配失败由用例守护/断言收场。
  return { port, cli, stderrText: () => stderr, closing: i_waitForServeClose(cli, () => stderr) };
}

// 私有：带 20 秒竞赛守护等待一段会挂死的工作（BUG-20261211-008 同款形态）。工作挂死时守护先到，
// 由调用方断言判负；工作先落定即撤销守护定时器，不留真实时间流逝的等待残留（REQ-20261202-002）。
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

/**
 * 场景：冻结 lite-timer 时钟后（先于 spawn，与 cron-shutdown-paths 装配同序），bin 自带装配
 * 冷启动 atb serve（空闲端口 + 内存世界，走真实 CLI 冷启动分支：spawn 守护 → 25×200ms 启动轮询）。
 * 输入：【文件】内存卷板根骨架与注册表；【命令】atb serve（i_installedAtbEnv 安装链）；【进程】裸
 * waitForClose 等 CLI 退出，全程 20 秒守护兜底。
 * 预期：CLI 在守护时限内退出（code 0），健康接口 200 且返回服务 PID——serve 启动等待不得挂在冻结
 * 时钟上；若仍挂死，用例必须以断言失败收场（不得拖到运行器超时）。
 * 单号：BUG-20261211-009（EXPECT-01）
 */
test('冻结时钟下 bin 装配冷启动 serve 完成且 CLI 正常退出', async function testFrozenClockServeBootCompletes(t) {
  const world = await f_serveWorld(t); // 装配直接调用：t_mock 与 atb 入口 spawn 在用例可达链上
  const { result, bootError } = await f_guarded(async () => {
    const closed = await world.closing; // 现状：冻结时钟挂死点（冷启动首轮 f_sleepMs(200) 永不触发）
    return { closed };
  });
  assert.ok(result || bootError, `冻结 lite-timer 时钟下 bin 装配的 atb serve 应在 ${f_GUARD_MS / 1000} 秒守护内退出：serve 启动等待不得挂在冻结时钟上（现状挂死即 BUG-20261211-009 本缺陷）`);
  assert.ok(result, `冷启动应完成${bootError ? `；装配报错：${bootError.message}` : ''}`);
  assert.deepEqual(result.closed, { code: 0, signal: null }, `atb serve 应启动成功并退出：${world.stderrText().slice(0, 2000)}`);
  const health = await f_request(world.port, '/api/health');
  assert.equal(health.status, 200, '冷启动后看板健康接口应可用');
  assert.ok(Number.isFinite(Number(health.json && health.json.pid)), `健康接口应返回服务 PID：${JSON.stringify(health.json)}`);
});

/**
 * 场景：冻结时钟下冷启动完成后，同一端口再次调用 atb serve（复用分支：健康 ok → 不另起实例），
 * 修复不得让重复调用回归成挂死或误重启。
 * 输入：同 EXPECT-01 的冻结装配；冷启动完成后第二次 spawn atb serve（同端口同环境）。
 * 预期：第二次调用在守护时限内即时退出（code 0），stdout 报告复用现有实例，健康接口仍 200。
 * 现状红：首例冷启动即挂在冻结时钟上，同因连坐由守护判负；修复后转绿并保护复用路径。
 * 单号：BUG-20261211-009（EXPECT-02）
 */
test('冻结时钟下重复调用 serve 复用现有实例即时退出', async function testFrozenClockServeReuseExits(t) {
  const world = await f_serveWorld(t);
  let stdoutText = '';
  const { result, bootError } = await f_guarded(async () => {
    const closed = await world.closing; // 现状：同因挂死点（首例冷启动首轮等待冻在虚拟时钟上）
    const env = i_installedAtbEnv({ ...process.env, ATB_PORT: String(world.port), ATB_HOST: '127.0.0.1', ATB_REGISTRY: '/mock/registry.json' });
    const again = liteChildProcess.spawn('atb', ['serve'], { cwd: f_ROOT, env });
    // BUG-20261211-009 修订：stdout 收集面改为第二个子进程——「复用现有实例」由 again 的复用分支
    // 打印；原收集面接在世界首子进程（cli，冷启动打印「已后台启动」）上，断言永不成立（分析期
    // 首例挂死、本断言从未执行到，故未在首轮红灯中暴露）。
    again.stdout.on('data', (chunk) => { stdoutText += chunk; });
    const closedAgain = await liteChildProcess.waitForClose(again);
    return { closed, closedAgain };
  });
  assert.ok(result || bootError, `冻结 lite-timer 时钟下重复 atb serve 应在 ${f_GUARD_MS / 1000} 秒守护内完成：现状首例冷启动挂在冻结时钟上（BUG-20261211-009 本缺陷）`);
  assert.ok(result, `装配与两次调用应完成${bootError ? `；装配报错：${bootError.message}` : ''}`);
  assert.deepEqual(result.closed, { code: 0, signal: null }, `首次冷启动应成功退出：${world.stderrText().slice(0, 2000)}`);
  assert.deepEqual(result.closedAgain, { code: 0, signal: null }, `重复调用应走复用分支并退出：${world.stderrText().slice(0, 2000)}`);
  assert.ok(result && stdoutText.includes('复用现有实例'), `重复调用应报告复用现有实例，不误重启：stdout=${JSON.stringify(stdoutText.slice(0, 500))}`);
  const health = await f_request(world.port, '/api/health');
  assert.equal(health.status, 200, '复用后看板健康接口应仍可用');
});
