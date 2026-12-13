// REQ-20261211-009 延后合回空闲补做不依赖页面请求（SPEC-03b）的黑盒用例。命令入口黑盒
//（lite 链：真实 atb serve 命令 + 内存世界，不开浏览器页面）——本规格的入口是「服务端自己的
// 定时器」：页面请求（/api/board）被刻意完全排除，补做若发生只能来自服务端定时器。
// BUG-20261212-008 修订（人工确认口径：没有待补做事项时不排补做定时器）：延后标记改为经真实
// 延后路径播种——手工开发在定时测试运行中收口（真实 CLI 认领建工作区 → cron 运行经命令闸门
// 保持运行中 → 真实 CLI 上报被延后），定时测试真实跑完后由运行收尾钩子拉起补做定时器补做。
// 此前「服务启动后直接往磁盘写一条延后标记」的播种方式在新口径下不再代表真实场景：没有待补做
// 事项时服务启动不排定时器，后来直接写出的标记没有拉起点，也就观察不到「服务端定时器补做」。
// 环境边界经 litenvi-node：文件、Git 与命令走 mock 世界（本仓库源码与 litenvi 安装源 exclude
// 透传真实磁盘，夹具项目落内存卷）；cron 运行的 npm 命令经命令替身闸门控制「运行中」窗口
//（命令边界替身，不替换调度与补做逻辑——补做的合回验证也走同一替身即时放行）；服务端到期
// 检查与定时器的时钟边界经 node:module register hook 向 scripts/lib/cron-tasks.mjs 与
// scripts/server.mjs 注入 lite-timer 遮蔽绑定（两处都注入是因为独立补做定时器落在哪个模块由
// 开发决定，两边的 setTimeout / Date 都要可控）；兜底节奏经原生环境旋钮 ATB_CRON_TICK_MS=100
// 加速（仅压缩等待、语义不变）。
// 启动握手驱动（REQ-20261211-009 修订）：REQ-20261211-001 起 serve 的启动轮询等待也落在
// lite-timer 上，冻结时钟下纯 waitForClose 永不返回（BUG-20261211-008 / BUG-20261211-009
// 同型装配缺陷的第三处）——等待关闭与虚拟时钟驱动并行（lite-board f_waitForServeClose 同范式，
// serve-clock 的 i_driveServeTicks 逐轮「排空 → 推进 → 排空」），轮数预算防装配失效挂死。
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { register } from 'node:module';
import { after, test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteOs from 'litenvi-node/lite-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_driveServeTicks } from '../../lib/serve-clock.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import { i_gitFace, i_seedGitRepository } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）：node 供 CLI/agent 的虚拟子进程、
// npm 供 i_installedAtbEnv 的 `npm install -g` 内存安装、git 供夹具仓库与工作区/合回的真实
// 内存 Git（与 cron-real-two-step、worktree-lifecycle 同装配）
t_installNodeCommands();
t_installOsCommands();
t_installGit();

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
const f_OWNER = 'deferred-timer';
// 真实仓库根：exclude 透传（仓库源码、i_installedAtbEnv 的 npm install -g 读取的安装源都走真实
// 磁盘）；夹具项目本身落内存卷（工作区与合回都由内存 Git 承载，与 worktree-lifecycle 同口径）。
const f_REPO = new URL('../../../../', import.meta.url).pathname;
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
// lint 通过后的 TAP 输出（test:coverage 段替身回包；lint 段替身无需输出）
const f_TAP_OK = ['TAP version 13', 'ok 1 - a', 'ok 2 - b', '1..2', '# tests 2', '# pass 2', '# fail 0', ''].join('\n');

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭），供内存看板声明监听
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：经 http 门面向看板发 JSON 请求，返回状态码与解析后的 JSON（非 JSON 回包保留原文）
function f_request(port, method, pathname, body) {
  return new Promise((resolve, reject) => {
    const payload = body === undefined ? null : JSON.stringify(body);
    const headers = payload ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } : {};
    const request = liteHttp.request({ hostname: '127.0.0.1', port, path: pathname, method, headers }, (response) => {
      let text = '';
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch (error) { json = { parseError: String(error), text }; }
        resolve({ status: response.statusCode, json, text });
      });
      response.on('error', reject);
    });
    request.on('error', reject);
    if (payload) request.write(payload);
    request.end();
  });
}

// 私有：npm 命令替身——lint 段按闸门队列挂起（holds 出队即挂起，放行由用例 resolve），
// 其余命令（test:coverage 段、补做合回的验证 lint）即时成功。命令边界替身：只控制「运行中」
// 窗口与回包，不替换调度、补做判定与合回逻辑。
function f_stubNpm(t) {
  const ctl = { holds: [], held: [], lintCwds: [] };
  const handler = (call) => {
    const { argv, options } = call;
    if (!(argv.includes('run') && argv.includes('lint'))) return Promise.resolve({ status: 0, stdout: f_TAP_OK, stderr: '' });
    ctl.lintCwds.push(options?.cwd);
    const gate = ctl.holds.shift();
    if (!gate) return Promise.resolve({ status: 0, stdout: '', stderr: '' });
    ctl.held.push(gate);
    return gate.promise;
  };
  mgr.command('npm').t_onRun(handler);
  t.after(() => { mgr.command('npm').t_onRun(null); });
  return {
    ctl,
    hold: () => ctl.holds.push(Promise.withResolvers()),
    release: (result) => {
      const gate = ctl.held.find((gate) => !gate.done);
      assert.ok(gate, '放行失败：没有待放行的 lint 闸门');
      gate.done = true;
      gate.resolve(result);
    },
  };
}

// 私有：装配世界——内存卷夹具项目（两段脚本齐备 + planned 条目 + dev 基线仓库）+ 内存看板，
// 返回请求入口与关键路径。服务由真实 atb serve 命令启动（守护进程接管）。夹具播种一律在
// liteFs.t_mock 之后写入内存卷（夹具项目不在 exclude 清单里，mock 前的写盘对卷内不可见）。
async function f_startBoard(t) {
  const root = liteFs.realpathSync(liteFs.mkdtempSync(path.join(liteOs.tmpdir(), 'deferred-mergeback-timer-')));
  const port = await f_freePort();
  t.after(() => {
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteFs.t_unmock();
    liteFs.rmSync(root, { recursive: true, force: true });
  });
  liteTimer.t_mock({ now: f_EPOCH });
  t.after(() => { liteTimer.t_unmock(); });
  liteFs.t_mock({ exclude: [f_REPO, f_LITENVI_ROOT] }); // 仓库源码与 litenvi 安装源留真实磁盘，其余落内存卷
  const boardDir = path.join(root, 'agent-team-board');
  for (const dir of ['data', path.join('data', 'requirements', f_ITEM_ID), 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    liteFs.mkdirSync(path.join(boardDir, dir), { recursive: true });
  }
  // REQ-20261209-001 两段编排：启动前检查脚本配置——lint 与 test:coverage 都要登记（npm 替身回包）
  liteFs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'demo', version: '1.0.0', type: 'module', scripts: { lint: 'node lint.js', 'test:coverage': 'node --test --experimental-test-coverage tests/sample.test.mjs' } }));
  liteFs.writeFileSync(path.join(boardDir, 'data', 'requirements', f_ITEM_ID, 'README.md'), `# ${f_ITEM_ID} 延后合回示例\n\n## 描述\n\n验证延后合回由服务端定时器补做的示例需求，说明文字足够长。\n\n## 验收标准\n\n- 收口合回不丢改动。\n`);
  liteFs.writeFileSync(path.join(boardDir, 'runtime', 'status', `${f_ITEM_ID}.json`), JSON.stringify({
    id: f_ITEM_ID, type: 'requirement', title: '延后合回示例', status: 'planned', parent: null, owner: null,
    createdAt: '2026-12-01T00:00:00.000Z', updatedAt: '2026-12-01T00:00:00.000Z',
    agentCompletedAt: null, lastReport: null, history: [],
  }));
  const registryFile = path.join(root, 'projects.json');
  liteFs.writeFileSync(registryFile, JSON.stringify({ version: 1, projects: [root] }));
  liteFs.mkdirSync('/tmp', { recursive: true }); // atb serve 的日志落 /tmp（内存卷需先有该目录）
  liteHttp.t_mock(); liteServer.t_mock(); liteChildProcess.t_mock();
  i_seedGitRepository(root); // 内存 Git：main 基线 + dev 检出（认领建工作区与补做合回的真实底座）
  const env = i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_REGISTRY: registryFile });
  const cli = liteChildProcess.spawn('atb', ['serve'], { cwd: root, env });
  let cliStderr = '';
  cli.stderr.on('data', (chunk) => { cliStderr += String(chunk); });
  // 启动握手虚拟时钟驱动：等待关闭与虚拟时钟推进并行（按 serve-clock「排空 → 推进 → 再排空」
  // 逐轮驱动到退出；轮数上限 60 覆盖 serve 两处等待预算至多 45 拍）——超限按装配失败报错。
  let cliClosed = false;
  const closing = liteChildProcess.waitForClose(cli).then((result) => { cliClosed = true; return result; });
  await i_driveServeTicks(250, 60, () => cliClosed);
  if (!cliClosed) throw new Error(`atb serve 装配失败（虚拟时钟驱动预算内未退出，启动等待应落在 lite-timer 上）：${cliStderr.slice(0, 2000)}`);
  const started = await closing;
  assert.deepEqual(started, { code: 0, signal: null }, `atb serve 应启动成功并交由守护进程接管：${cliStderr}`);
  await expect.poll(async () => {
    try { return (await f_request(port, 'GET', '/api/health')).status; } catch (error) { return `health: ${String(error)}`; }
  }, { timeout: 20_000, message: '等待看板健康接口就绪' }).toBe(200);
  return {
    root, port, q: `?project=${encodeURIComponent(root)}`,
    git: i_gitFace(root),
    agent: i_createMockAgent({ projectRoot: root }),
    runLedgerFile: path.join(root, 'agent-team-board', 'runtime', 'cron', 'runs.json'),
    workspaceFile: path.join(root, 'agent-team-board', 'runtime', 'workspaces', `${f_ITEM_ID}.json`),
    lockFile: path.join(root, 'agent-team-board', 'runtime', '.locks', `${f_ITEM_ID}.lock`),
    manualRunFile: path.join(root, 'agent-team-board', 'runtime', 'dispatch', 'runs', `manual-${f_ITEM_ID}`, 'run.json'),
  };
}

// 私有：读运行账本里是否还有运行中的定时测试（账本文件缺失按无运行）。
function f_cronRunState(board) {
  try {
    const runs = JSON.parse(liteFs.readFileSync(board.runLedgerFile, 'utf8')).runs || [];
    return runs.some((r) => r && r.status === 'running') ? 'running' : 'finished';
  } catch { return 'none'; }
}

// 私有：读延后合回标记（运行记录文件缺失按未播种）。
function f_deferredMarker(board) {
  try {
    return JSON.parse(liteFs.readFileSync(board.manualRunFile, 'utf8')).mergeBackDeferred ?? null;
  } catch { return undefined; }
}

/**
 * 场景：页面完全不发列表请求时，定时测试运行中被延后的合回仍由服务端自己的定时器补做
 *（SPEC-03b；BUG-20261212-008 起标记由真实收口写入、定时测试收尾后拉起定时器）。
 * 输入：真实 atb serve 起服务；真实 CLI 认领建工作区并写入本单实现；创建定时任务并手动触发
 *       一次真实运行（npm 替身 lint 闸门挂起，运行停在「运行中」）；运行中真实 CLI 上报——
 *       收口合回被延后（标记落在 manual 运行记录）；放行闸门让运行真实跑完落终态，虚拟时钟
 *       推进 5 秒（兜底节奏 100ms）；全程只探 /api/health 与操作接口，不发任何 /api/board。
 * 预期：运行终态后延后标记被补做清除，补做是真实合回——工作区记录删除、dev 前进且包含本单
 *       改动；全程 /api/board 请求数为 0（补做只能来自服务端定时器）。
 * 单号：REQ-20261211-009（SPEC-03b；BUG-20261212-008 修订播种方式）。
 */
test('testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests', async function testDeferredMergeBackCaughtUpByServerTimerWithoutPageRequests(t) {
  const board = await f_startBoard(t);
  const stub = f_stubNpm(t);
  // 输入：手工开发先真实认领建工作区并写入本单实现（认领须在定时测试运行前——运行中认领被
  // REQ-20261201-011 MD-1 互斥暂缓），随后创建定时任务并手动触发真实运行（守护进程执行 npm
  // 段），lint 闸门挂起保持运行中（闸门先入队再触发，运行一进 lint 段即被挂起）。
  // 生产里「定时测试运行中收口」的来源是长时间开发后认领锁超过过期阈值（24 小时，按 mtime
  // 年龄判定），到点检查不再视为手工在途、运行照常启动——这里按用例约定回写锁的 utimes 制造
  // 同一形态（运行中认领互斥、运行启动的手工在途判定、收口延后判定都走真实生产代码）。
  const claim = await board.agent.call(['claim', f_ITEM_ID, '--by', f_OWNER]);
  assert.match(String(claim), /工作区|已认领|认领/, `手工认领应成功：${String(claim).slice(0, 300)}`);
  const staleAt = new Date(f_EPOCH - 25 * 60 * 60 * 1000); // 认领 25 小时前：超过 24 小时锁阈值
  liteFs.utimesSync(board.lockFile, staleAt, staleAt);
  const workspace = JSON.parse(liteFs.readFileSync(board.workspaceFile, 'utf8'));
  assert.ok(workspace.path, `认领应登记工作区路径：${JSON.stringify(workspace).slice(0, 200)}`);
  liteFs.mkdirSync(path.dirname(path.join(workspace.path, 'src/feat.js')), { recursive: true });
  liteFs.writeFileSync(path.join(workspace.path, 'src/feat.js'), 'export const feat = 1;\n');
  const devBefore = board.git.i_run(['rev-parse', 'dev']).stdout.trim();
  const created = await f_request(board.port, 'POST', `/api/cron-tasks${board.q}`, { name: '每天自动化测试', cron: '0 3 1 1 *', enabled: true });
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status} ${created.text}`);
  stub.hold();
  const triggered = await f_request(board.port, 'POST', `/api/cron-tasks/${created.json.task.id}/run${board.q}`);
  assert.equal(triggered.status, 200, `手动触发应成功：HTTP ${triggered.status} ${triggered.text}`);
  assert.equal(triggered.json?.ok, true, `手动触发应受理：${triggered.text}`);
  await expect.poll(() => stub.ctl.held.length, { timeout: 20_000, message: 'lint 闸门应被运行领取（定时测试运行中）' }).toBe(1);
  assert.equal(f_cronRunState(board), 'running', '运行应处于运行中（延后判定的前置事实）');

  // 输入：定时测试运行中真实上报（合回被延后）
  const report = await board.agent.call(['report', f_ITEM_ID, '--framework', 'node:test', '--summary', '完成', '--by', f_OWNER]);
  assert.match(String(report), /延后|定时测试/, `运行中上报应说明合回延后：${String(report).slice(0, 300)}`);
  // 装配自检：延后标记由真实收口写入（不是用例直写）；工作区记录保留；dev 未前进
  assert.ok(f_deferredMarker(board), `运行中收口应留下延后合回标记：${JSON.stringify(f_deferredMarker(board))}`);
  assert.equal(liteFs.existsSync(board.workspaceFile), true, '合回延后时工作区记录应保留');
  assert.equal(board.git.i_run(['rev-parse', 'dev']).stdout.trim(), devBefore, '定时测试运行中不得合回 dev');
  assert.equal(liteServer.t_requests().filter((r) => r.path === '/api/board').length, 0, '播种阶段不应发出任何看板列表请求');

  // 输入：放行 lint 让运行真实跑完落终态（运行收尾钩子拉起补做定时器），再推进兜底节奏窗口
  stub.release({ status: 0, stdout: '', stderr: '' });
  await expect.poll(() => f_cronRunState(board), { timeout: 30_000, message: '放行后定时测试应真实跑完落终态' }).toBe('finished');
  await liteTimer.t_advanceMs(5_000);
  // 等待补做异步链落定（合回验证走 spawn 后台执行）
  await expect.poll(() => f_deferredMarker(board) === null, { timeout: 20_000, message: '延后合回标记应被服务端定时器补做清除' }).toBe(true);

  // 预期 1：不依赖页面请求时，延后合回标记被清除（补做已发生）
  assert.equal(f_deferredMarker(board), null,
    `页面零列表请求时延后合回仍应被服务端定时器补做（标记为 ${JSON.stringify(f_deferredMarker(board))}）`);
  // 预期 2：补做是真实合回——工作区记录删除、dev 前进且包含本单改动
  assert.equal(liteFs.existsSync(board.workspaceFile), false, '补做合回后工作区记录应被清理');
  const devAfter = board.git.i_run(['rev-parse', 'dev']).stdout.trim();
  assert.notEqual(devAfter, devBefore, '补做合回后 dev 应前进');
  assert.match(board.git.i_run(['show', 'dev:src/feat.js']).stdout, /export const feat = 1;/, '补做合回后 dev 应包含本单改动');
  // 预期 3：全程零看板列表请求——补做只能来自服务端自己的定时器
  assert.equal(liteServer.t_requests().filter((r) => r.path === '/api/board').length, 0,
    `全程不应发出 /api/board 请求（实际 ${liteServer.t_requests().filter((r) => r.path === '/api/board').length} 次）`);
});
