import assert from 'node:assert/strict';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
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
// REQ-20261211-001 引入的虚拟时钟驱动等待已由 REQ-20261217-008 修订：冻结时钟下 spawn 的 serve
// 用共享「解冻 → 真实时钟等待 → 重冻结」窗口（i_runServeOnRealClock），拨动驱动退役。
import { i_mockServeClock, i_runServeOnRealClock } from '../../lib/serve-clock.mjs';
// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）
t_installNodeCommands();
t_installOsCommands();

// BUG-20261127-002：atb serve 在已有看板探活失败时误报启动失败。
// mock 等义形态（人工作答口径 3）：探活的「1.5 秒超时」在 litenvi-node 0.1.0 mock 世界不可表达
// （lite-http 内存实现不消费 timeout 选项、不派发 timeout 事件），以「首次探活注入 500 后恢复 /
// 健康持续 500」等义触发同一用户可见行为（复用现有实例 / 明确报错端口已有监听）。

const f_ROOT = '/mock/project';
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')));

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭），供内存看板声明监听。
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}

// 私有：装配 litenvi mock 世界（文件/网络/子进程/进程门面 + 注册表），在 mock 世界内登记
// 端口上的内存假看板（健康接口返回给定状态码与生产同形 JSON），按需让首次 /api/health
// 探活注入 500（once 命中即自毁，其后探活恢复真实路由），spawn atb serve 并等退出。
async function f_serveInMockWorld(t, port, healthStatus, { failFirstProbe = false } = {}) {
  liteFs.t_mock({ exclude: [f_REPO, f_LIB] });
  liteHttp.t_mock(); liteServer.t_mock(); liteChildProcess.t_mock();
  liteProcess.t_mock({ cwd: f_ROOT });
  liteFs.mkdirSync('/tmp', { recursive: true });
  liteFs.mkdirSync(`${f_ROOT}/agent-team-board/data`, { recursive: true });
  liteFs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [f_ROOT] }));
  // 假看板用 litenvi 虚拟服务形态（真实域名+端口，不绑真实 socket）：mock 世界里「端口已有
  // 看板」由内存传输登记表达；若用真实绑定，serve 冷启动的内存守护进程会真实绑同一端口并
  // 以 EADDRINUSE 退出，退出意图以未捕获异常逸出到宿主，反而改变被测场景。
  const board = liteServer.createServer((req, res) => {
    const at = req.url.indexOf('?');
    const target = at === -1 ? req.url : req.url.slice(0, at);
    if (target === '/api/health') {
      res.writeHead(healthStatus, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ startedAt: new Date().toISOString(), pid: 424242 }));
      return;
    }
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ error: 'not found' }));
  });
  await new Promise((resolve, reject) => { board.once('error', reject); board.listen({ virtual: true, host: '127.0.0.1', port }, resolve); });
  t.after(async () => {
    await new Promise(resolve => board.close(() => resolve()));
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock();
  });
  if (failFirstProbe) liteHttp.t_inject({ path: '/api/health', method: 'GET', status: 500, once: true });
  const child = liteChildProcess.spawn('atb', ['serve'], { cwd: f_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_HOST: '127.0.0.1', ATB_REGISTRY: '/mock/registry.json', ATB_SHUTDOWN_FORCE_MS: '300' }) });
  let stdout = '', stderr = '';
  child.stdout.on('data', chunk => { stdout += chunk; });
  child.stderr.on('data', chunk => { stderr += chunk; });
  // REQ-20261211-001：closed 是未 await 的退出信号（同一 Promise，两条用例共享装配）——复探用例
  // 需要在 await 之前拿到它，才能把 serve 的复探等待切到虚拟时钟逐轮驱动到退出。
  const closed = liteChildProcess.waitForClose(child);
  const result = await closed;
  return { result, closed, stdout, stderr };
}

// 私有：经内存世界对指定端口发一次真实健康请求，返回状态码（独立观测看板仍存活）。
function f_boardHealth(port) {
  return new Promise((resolve, reject) => {
    const request = liteHttp.get(`http://127.0.0.1:${port}/api/health`, response => {
      response.resume();
      response.on('end', () => resolve(response.statusCode));
      response.on('error', reject);
    });
    request.on('error', reject);
  });
}

/**
 * 场景：端口上已有健康看板，首次探活被注入 500 失败后恢复（探活暂时失败的等义形态）。
 * 输入：【文件】内存项目、日志目录和注册表；【服务】内存假看板健康接口 200；【网络】首次 /api/health 注入 500（once）。
 * 预期：serve 复用现有实例——退出码 0，输出复用提示与地址；不谎报「已后台启动」、不报「服务启动失败」；假看板仍存活。
 * 单号：BUG-20261127-002（EXPECT-01）。
 */
test('首次探活失败后恢复时 serve 应复用现有看板', async function testReuseAfterFailedProbe(t) {
  const port = await f_freePort();
  const { result, stdout, stderr } = await f_serveInMockWorld(t, port, 200, { failFirstProbe: true });

  assert.equal(result.code, 0, `已有健康看板时 serve 应成功退出：stdout=${stdout} stderr=${stderr}`);
  assert.ok(stdout.includes('复用现有实例'), `应输出复用现有实例提示，实际输出：${stdout}`);
  assert.ok(stdout.includes(`http://127.0.0.1:${port}`), `复用提示应带可打开地址，实际输出：${stdout}`);
  assert.ok(!stdout.includes('已后台启动'), `复用路径不得谎报已后台启动（误导用户 kill 已死进程），实际输出：${stdout}`);
  assert.ok(!stdout.includes('服务启动失败') && !stderr.includes('服务启动失败'), `探活暂时失败不得报服务启动失败，实际输出：stdout=${stdout} stderr=${stderr}`);
  assert.equal(await f_boardHealth(port), 200, '复用后原看板健康接口应仍可用');
});

/**
 * 场景：端口上已有看板但健康接口持续 500（健康检查持续失败的等义形态），serve 无法确认可用。
 * 输入：【文件】内存项目、日志目录和注册表；【服务】内存假看板健康接口恒 500；【时钟】lite-timer
 *       冻结（收尾还原），spawn 与等待整体在共享解冻窗口内执行——serve 的复探等待（f_confirmProbe
 *       最多 10 轮 × 250ms）在真实时钟下走约 2.5 秒（REQ-20261217-008；REQ-20261211-001 的「可虚拟
 *       驱动」护栏随拨动驱动退役）。
 * 预期：serve 退出后输出明确说明端口已有监听且健康检查未通过（含端口），不得只给通用「服务启动
 *       失败」，不得谎报「已后台启动」。
 * 单号：BUG-20261127-002（EXPECT-02）· REQ-20261217-008（等待方式修订）。
 */
test('健康检查持续失败时 serve 应明确提示端口已有监听', async function testClearReportWhenHealthKeepsFailing(t) {
  const port = await f_freePort();
  i_mockServeClock(t);
  // spawn 与等待整体放进解冻窗口：解冻先于 spawn，serve 的复探定时器全部落在原生透传上（真实
  // 句柄），窗口结束时 serve 已退出、时钟冻结回用例起点。
  const { stdout, stderr } = await i_runServeOnRealClock(() => f_serveInMockWorld(t, port, 500));
  const combined = stdout + stderr;

  assert.ok(combined.includes(String(port)), `报错应包含端口号 ${port} 让用户定位处境，实际输出：${combined}`);
  assert.match(combined, /已有监听|已被占用|端口.*(占用|占用中)/, `应明确说明端口已有监听，实际输出：${combined}`);
  assert.match(combined, /健康检查/, `应说明健康检查未通过，实际输出：${combined}`);
  assert.ok(!combined.includes('已后台启动'), `无法确认可用时不得包装成新实例成功，实际输出：${combined}`);
});
