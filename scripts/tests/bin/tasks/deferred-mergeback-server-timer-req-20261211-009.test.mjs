// REQ-20261211-009 延后合回空闲补做不依赖页面请求（SPEC-03b）的黑盒用例（分析阶段红灯：功能
// 未实现）。命令入口黑盒（lite 链：真实 atb serve 命令 + 内存世界，不开浏览器页面）——
// 本规格的入口是「服务端自己的定时器」：页面请求（/api/board）被刻意完全排除，补做若发生只能
// 来自服务端定时器。
// 红灯背景：登记时补做只有两个触发点——/api/board 请求顺带触发（scripts/server.mjs 列表接口
// 处理内 setTimeout 调 i_cronIdleCatchUp）与定时任务到期检查（scripts/lib/cron-tasks.mjs
// f_tickProject，仅在到期循环被拉起后才运行，而循环只在定时任务变更 / 服务启动已有任务时
// ensure）。无定时任务的项目在服务启动后不拉起到期循环，页面又完全不发列表请求时，延后合回
// 永远不会被补做——这正是本单要消除的缺口。
// 环境边界经 litenvi-node：文件与命令走 mock 世界；服务端到期检查与定时器的时钟边界经
// node:module register hook 向 scripts/lib/cron-tasks.mjs 与 scripts/server.mjs 注入
// lite-timer 遮蔽绑定（与 cron-manual-dev-defer-req-20261201-011 同型装配；两处都注入是因为
// 独立补做定时器落在哪个模块由开发决定，两边的 setTimeout / Date 都要可控）；到期节奏经
// 原生环境旋钮 ATB_CRON_TICK_MS=100 加速（无已知到点时的兜底节奏，仅压缩等待、语义不变）。
// 启动握手驱动（REQ-20261211-009 修订）：REQ-20261211-001 起 serve 的启动轮询等待也落在
// lite-timer 上，冻结时钟下纯 waitForClose 永不返回（BUG-20261211-008 / BUG-20261211-009
// 同型装配缺陷的第三处）——等待关闭与虚拟时钟驱动并行（lite-board f_waitForServeClose 同范式，
// serve-clock 的 i_driveServeTicks 逐轮「排空 → 推进 → 排空」），轮数预算防装配失效挂死。
import assert from 'node:assert/strict';
import path from 'node:path';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_driveServeTicks } from '../../lib/serve-clock.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node 供 CLI/agent 的虚拟子进程、
// npm 供 i_installedAtbEnv 的 `npm install -g` 内存安装（与 cron-real-two-step 同装配）
t_installNodeCommands();
t_installOsCommands();

// 时钟遮蔽注入：cron-tasks.mjs 与 server.mjs 的时间绑定落 lite-timer 门面（进程级幂等注册，
// 须先于服务端动态导入链执行）；未注入或未 t_mock 时透传原生，与既有 cron 用例同型装配。
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_SERVER_MODULE = new URL('../../../server.mjs', import.meta.url).href;
const f_TIMER_PREPEND = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  for (const target of [${JSON.stringify(f_CRON_MODULE)}, ${JSON.stringify(f_SERVER_MODULE)}]) {
    if (url === target) {
      const src = typeof result.source === 'string' ? result.source : new TextDecoder().decode(result.source);
      return { ...result, source: ${JSON.stringify(f_TIMER_PREPEND)} + src };
    }
  }
  return result;
}`), { parentURL: import.meta.url });

// 到期节奏加速：服务端原生环境旋钮（仅压缩等待、行为语义不变）。
const f_ORIGINAL_TICK = process.env.ATB_CRON_TICK_MS;
after(() => {
  if (f_ORIGINAL_TICK === undefined) delete process.env.ATB_CRON_TICK_MS; else process.env.ATB_CRON_TICK_MS = f_ORIGINAL_TICK;
});
process.env.ATB_CRON_TICK_MS = '100';

const f_EPOCH = Date.parse('2026-12-01T10:00:00.000Z');
const f_ITEM_ID = 'REQ-20261001-001';
// 真实仓库根：exclude 透传（仓库源码、i_installedAtbEnv 的 npm install -g 读取的安装源都走真实磁盘）
const f_REPO = new URL('../../../../', import.meta.url).pathname;

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭），供内存看板声明监听
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：经 http 门面向看板发 JSON 请求，返回状态码与解析后的 JSON
function f_request(port, method, pathname) {
  return new Promise((resolve, reject) => {
    const request = liteHttp.request({ hostname: '127.0.0.1', port, path: pathname, method }, (response) => {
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

/**
 * 场景：页面完全不发列表请求时，延后合回仍由服务端自己的定时器补做（SPEC-03b）。
 * 输入：真实 atb serve 起服务（夹具项目无定时任务、到期循环未拉起）；播种一条手工开发收口
 *       被延后的运行记录（runtime/dispatch/runs/manual-<单号>/run.json 带 mergeBackDeferred）；
 *       全程只探 /api/health，不发任何 /api/board；服务端假时钟推进 5 秒（兜底节奏 100ms）。
 * 预期：推进后运行记录的 mergeBackDeferred 标记被补做清除（工作区记录不存在 → 残留标记直接
 *       清除，合回判定条件不变；现状：没有任何不依赖页面请求的触发点，标记原样保留，断言
 *       失败红灯）。
 * 单号：REQ-20261211-009（SPEC-03b 第 2 条：补做检查改为由服务端自己的定时器触发）。
 */
test('testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests', async function testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests(t) {
  // 输入：真实临时夹具项目（exclude 透传真实磁盘）+ 内存看板；时钟先入假世界，服务启动期注册
  // 的任何定时器都可控
  const root = liteFs.realpathSync(liteFs.mkdtempSync(path.join(liteOs.tmpdir(), 'deferred-mergeback-timer-')));
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data'), { recursive: true }); // 接口要求项目已完成看板初始化
  const registryFile = path.join(root, 'projects.json');
  liteFs.writeFileSync(registryFile, JSON.stringify({ version: 1, projects: [root] }));
  const port = await f_freePort();
  t.after(() => {
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteFs.t_unmock();
    liteFs.rmSync(root, { recursive: true, force: true });
  });
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  liteFs.t_mock({ exclude: [f_REPO, root] }); // 仓库源码与夹具目录留真实磁盘，其余落内存卷
  liteFs.mkdirSync('/tmp', { recursive: true }); // atb serve 的日志落 /tmp（内存卷需先有该目录）
  liteHttp.t_mock(); liteServer.t_mock(); liteChildProcess.t_mock();
  const cli = liteChildProcess.spawn('atb', ['serve'], { cwd: root, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_REGISTRY: registryFile }) });
  let cliStderr = '';
  cli.stderr.on('data', (chunk) => { cliStderr += String(chunk); });
  // 启动握手虚拟时钟驱动：等待关闭与虚拟时钟推进并行（lite-board f_waitForServeClose 同范式），
  // 按 serve-clock「排空待处理事件 → 推进 250ms → 再排空」逐轮驱动到退出；轮数上限 60（覆盖
  // serve 两处等待预算至多 45 拍）防装配失效时测试挂死——超限按装配失败报错并给诊断。
  let cliClosed = false;
  const closing = liteChildProcess.waitForClose(cli).then((result) => { cliClosed = true; return result; });
  await i_driveServeTicks(250, 60, () => cliClosed);
  if (!cliClosed) throw new Error(`atb serve 装配失败（虚拟时钟驱动预算内未退出，启动等待应落在 lite-timer 上）：${cliStderr.slice(0, 2000)}`);
  const started = await closing;
  assert.deepEqual(started, { code: 0, signal: null }, `atb serve 应启动成功并交由守护进程接管：${cliStderr}`);
  await expect.poll(async () => {
    try { return (await f_request(port, 'GET', '/api/health')).status; } catch (error) { return `health: ${String(error)}`; }
  }, { timeout: 20_000, message: '等待看板健康接口就绪' }).toBe(200);

  // 输入：播种延后合回标记（手工开发收口被延后的运行记录）；不播种工作区——补做时按「残留
  // 标记直接清除」通路清除标记，行为入口与服务端定时器补做一致
  const runFile = path.join(root, 'agent-team-board', 'runtime', 'dispatch', 'runs', `manual-${f_ITEM_ID}`, 'run.json');
  liteFs.mkdirSync(path.dirname(runFile), { recursive: true });
  liteFs.writeFileSync(runFile, JSON.stringify({
    runId: `manual-${f_ITEM_ID}`,
    itemId: f_ITEM_ID,
    executor: 'manual',
    phase: 'reported',
    mergeBackDeferred: { at: '2026-12-01T09:00:00.000Z', cronRunId: null, reason: '定时测试运行中，合回延后' },
  }));
  // 装配自检：标记已落盘且全程未发过列表请求（观察「服务端定时器补做」的前提）
  assert.notEqual(JSON.parse(liteFs.readFileSync(runFile, 'utf8')).mergeBackDeferred, null, '播种后延后标记应存在');

  // 输入：推进服务端假时钟 5 秒（ATB_CRON_TICK_MS=100 → 兜底节奏内 50 次检查机会）
  await liteTimer.t_advanceMs(5_000);
  // 等待补做异步链落定（纯等待原语；现状无触发点等不到，超时后由 assert 判红灯）
  await expect.poll(() => {
    try { return JSON.parse(liteFs.readFileSync(runFile, 'utf8')).mergeBackDeferred === null; } catch { return false; }
  }, { timeout: 10_000, message: '延后合回标记应被服务端定时器补做清除' }).toBe(true).catch(() => { /* 等不到交给下方 assert 判定 */ });

  // 预期 1：不依赖页面请求时，延后合回标记被清除（补做已发生）
  const rec = JSON.parse(liteFs.readFileSync(runFile, 'utf8'));
  assert.equal(rec.mergeBackDeferred, null,
    `页面零列表请求时延后合回仍应被服务端定时器补做（未实现：现状补做只挂在 /api/board 请求与`
    + `已拉起的到期检查上，标记仍为 ${JSON.stringify(rec.mergeBackDeferred)}）`);
});
