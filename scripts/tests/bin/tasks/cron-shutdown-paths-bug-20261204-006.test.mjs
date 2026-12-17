// BUG-20261204-006 AI 测试补路径分支（QA）：服务关停时定时测试子进程的收口分支，命令入口黑盒用例
//（lite 链：真实 atb serve 命令 + 内存世界）。
// 覆盖面（登记在条目 test-cases.md 的 SC-BUG6-QA05～QA07）：
// - 关停信号取 SIGINT（EXPECT-02 写明 SIGINT / SIGTERM 两条都算）：全量阶段运行中关停，子进程以 SIGKILL 结束；
// - 失败重跑阶段（挂住的 node --test）运行中关停：重跑进程被结束，服务退出、端口释放；
// - 没有运行中的定时测试时关停：不因「无子进程可结束」出错，服务正常退出、已落账记录不变。
// 环境边界经 litenvi-node：atb serve 经安装得到的 atb 命令启动，服务是内存世界里的虚拟进程（与健康接口
// 返回的 PID 同号）；npm 用户命令替身交付受控 TAP 后挂起或自行退出（命令边界，不替换归属、重跑、落账逻辑）；重跑的
// node --test 不打桩，交给内置虚拟测试运行器真实执行挂住的用例（挂住文件放真实临时目录并排除出内存卷）；
// 时钟边界经 node:module register hook 向 scripts/lib/cron-tasks.mjs 注入 lite-timer 遮蔽绑定，无裸睡眠。
// 孙进程级的整组结束属真实 OS 行为，内存世界进程门面不模拟进程组（见条目 design.md GAP 记录）。
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test, after } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import liteTimer from 'litenvi-node/lite-timer.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { t_install as t_installOsCommands } from 'litenvi-node/lite-cmd-os.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import { i_waitForServeClose } from '../../lib/serve-clock.mjs';
// 系统命令集显式安装（导入不登记，mgr 不自动加载命令集）
t_installNodeCommands();
t_installOsCommands();

// 时钟遮蔽注入（仅 cron-tasks.mjs）
const f_CRON_MODULE = new URL('../../../lib/cron-tasks.mjs', import.meta.url).href;
const f_timerPrepend = `import { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;
register('data:text/javascript,' + encodeURIComponent(`
export async function load(url, context, next) {
  const result = await next(url, context);
  if (url === ${JSON.stringify(f_CRON_MODULE)}) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });

const f_ROOT = '/mock/project';
const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LIB = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')));
const f_RUNS_FILE = `${f_ROOT}/agent-team-board/runtime/cron/runs.json`;
const f_Q = `?project=${encodeURIComponent(f_ROOT)}`;
const f_CASE_NAME = 'SC-B-01 无主失败用例';
const f_MSG_FIRST = '期望按更新时间倒序，实际按创建顺序';

// 挂住的重跑目标文件：同名用例挂住不退出（保活定时器让进程不会自行结束），真实临时目录、用例结束即删除
const f_HANG_DIR = liteFs.realpathSync(liteFs.mkdtempSync(path.join(os.tmpdir(), 'atb-bug6-qa-shutdown-')));
const f_HANG_FILE = path.join(f_HANG_DIR, 'orphan-case.test.mjs');
liteFs.writeFileSync(f_HANG_FILE, [
  "import { test } from 'node:test';",
  '',
  `test('${f_CASE_NAME}', async function testHung() {`,
  '  setInterval(() => {}, 1000);',
  '  await new Promise(() => {});',
  '});',
  '',
].join('\n'));
after(() => { liteFs.rmSync(f_HANG_DIR, { recursive: true, force: true }); });

// 全量通过的 TAP（不进入重跑）
const f_TAP_ALL_PASS = [
  'TAP version 13',
  `ok 1 - ${f_CASE_NAME}`,
  '# tests 1',
  '# pass 1',
  '# fail 0',
  '',
].join('\n');

// 首轮全量 TAP：一条无法归属的失败用例（进入重跑）
const f_TAP_FIRST_ROUND = [
  'TAP version 13',
  `not ok 1 - ${f_CASE_NAME}`,
  '  ---',
  "    code: 'ERR_ASSERTION'",
  `    message: ${f_MSG_FIRST}`,
  `    at: Test.<anonymous> (${f_HANG_FILE}:8:3)`,
  '  ...',
  '# tests 1',
  '# pass 0',
  '# fail 1',
  '',
].join('\n');

// 私有：取一个真实空闲端口（真实 http Server 绑定后关闭），供内存看板声明监听
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：通过公共信号入口观测进程是否仍在册，不访问进程门面的内部登记表
function f_processExists(pid) {
  try {
    liteProcess.kill(pid, 0);
    return true;
  } catch (error) {
    if (error.code === 'ESRCH') return false;
    throw error;
  }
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
        try { json = JSON.parse(text); } catch { json = null; /* 非 JSON 回包保留原文 */ }
        resolve({ status: response.statusCode, json, text });
      });
      response.on('error', reject);
    });
    request.on('error', reject);
    if (payload) request.write(payload);
    request.end();
  });
}

// 私有：尝试重新绑定原端口，成功后关闭探针并返回绑定到的端口
async function f_rebindPort(port) {
  const probe = liteServer.createServer();
  await new Promise((resolve, reject) => { probe.once('error', reject); probe.listen(port, '127.0.0.1', resolve); });
  const bound = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return bound;
}

// 私有：装配内存世界并经真实 atb serve 命令启动看板；npm 用户命令替身（REQ-20261209-001 两段编排）：
// lint 段在 hang 时挂起不退出（QA05 关停场景观测的当前段）、否则即时通过；测试段交付首轮 TAP 后
// 挂起不退出（hang）或以 firstRoundExitCode（缺省 1，首轮失败进重跑）结束；记下虚拟子进程 pid 与
// 退出信号；重跑的 node --test 交给内置虚拟测试运行器真实执行并计数启动与结束
async function f_openBoard(t, { firstRoundTAP = f_TAP_FIRST_ROUND, firstRoundExitCode = 1, hang = false } = {}) {
  const port = await f_freePort();
  t.after(() => {
    liteTimer.t_unmock();
    liteChildProcess.t_unmock(); liteServer.t_unmock(); liteHttp.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock();
  });
  liteFs.t_mock({ exclude: [f_REPO, f_LIB, f_HANG_DIR] });
  liteHttp.t_mock(); liteServer.t_mock(); liteChildProcess.t_mock();
  liteProcess.t_mock({ cwd: f_ROOT });
  liteTimer.t_mock({ now: Date.parse('2026-11-25T10:00:30.000Z') });
  liteFs.mkdirSync('/tmp', { recursive: true });
  liteFs.mkdirSync(f_ROOT, { recursive: true });
  liteFs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ name: 'demo-project', version: '1.0.0', scripts: { lint: 'eslint .', 'test:coverage': 'node --test --experimental-test-coverage "scripts/tests/**/*.test.mjs"' } })); // REQ-20261209-001 两段编排：启动前检查脚本配置
  liteFs.mkdirSync(`${f_ROOT}/agent-team-board/data`, { recursive: true });
  liteFs.writeFileSync('/mock/registry.json', JSON.stringify({ version: 1, projects: [f_ROOT] }));
  const spawned = [];
  const exitSignals = [];
  const reruns = [];
  const ended = { count: 0 };
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 1, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      if (argv[0] === 'run' && argv[1] === 'lint') { // REQ-20261209-001 两段编排：lint 段先行
        spawned.push(proc.pid);
        proc.on('exit', (code, signal) => { exitSignals.push(signal); });
        if (hang) return; // 挂起不退出，模拟还没跑完的静态检查（QA05 关停时被结束的当前段）
        proc.emit('exit', 0, null);
        proc.emit('close', 0, null);
        return;
      }
      // REQ-20261209-001 两段编排：lint 通过后才是 test:coverage 段——首轮 TAP 由这一段交付
      spawned.push(proc.pid);
      proc.stdout.write(firstRoundTAP);
      proc.on('exit', (code, signal) => { exitSignals.push(signal); });
      if (hang) return; // 写完首轮 TAP 后挂起不退出，模拟还没跑完的全量测试
      proc.emit('exit', firstRoundExitCode, null);
      proc.emit('close', firstRoundExitCode, null);
    },
  });
  const node = mgr.command('node');
  node.t_onRun((call, runBuiltin) => {
    if (!call.argv.includes('--test')) return undefined;
    reruns.push([...call.argv]);
    const running = runBuiltin();
    const onEnded = () => { ended.count += 1; };
    running.then(onEnded, onEnded);
    return running;
  });
  t.after(() => node.t_onRun(null));
  const cli = liteChildProcess.spawn('atb', ['serve'], { cwd: f_ROOT, env: i_installedAtbEnv({ ...process.env, ATB_PORT: String(port), ATB_HOST: '127.0.0.1', ATB_REGISTRY: '/mock/registry.json', ATB_SHUTDOWN_FORCE_MS: '300' }) });
  let stderr = '';
  cli.stderr.on('data', (chunk) => { stderr += chunk; });
  // BUG-20261211-009：装配先 t_mock 冻结时钟再 spawn，serve 冷启动等待走 lite-timer 后裸等永不返回。
  // REQ-20261217-008：共享等待改为「解冻 → 真实时钟纯等退出 → 重冻结」（拨动驱动退役）——等待
  // 返回时时钟已回到冻结起点，后续关停路径的虚拟时钟语义不变。
  const started = await i_waitForServeClose(cli);
  const health = await f_request(port, 'GET', '/api/health');
  assert.deepEqual(started, { code: 0, signal: null }, `atb serve 应启动成功并退出：${stderr}`);
  assert.equal(health.status, 200, '看板健康接口应可用');
  return { port, serverPid: health.json.pid, spawned, exitSignals, reruns, ended };
}

// 私有：创建一个不会自然到期的定时任务并手动触发一次运行，返回任务 ID
async function f_createAndTrigger(f) {
  const created = await f_request(f.port, 'POST', `/api/cron-tasks${f_Q}`, { name: '夜间全量测试', cron: '0 0 1 1 *', enabled: true });
  assert.ok(created.status === 200 || created.status === 201, `创建定时任务接口应成功：HTTP ${created.status}`);
  const triggered = await f_request(f.port, 'POST', `/api/cron-tasks/${created.json.task.id}/run${f_Q}`);
  assert.equal(triggered.status, 200, `手动触发应成功：HTTP ${triggered.status} ${triggered.text}`);
  return created.json.task.id;
}

// 私有：向服务发关停信号并断言服务退出、端口可重新绑定，返回信号投递结果
async function f_shutdown(f, signal) {
  assert.equal(liteProcess.kill(f.serverPid, signal), true, `${signal} 应送达服务进程`);
  await expect.poll(() => f_processExists(f.serverPid), { timeout: 5_000, message: '服务应处理关停信号并退出' }).toBe(false);
  assert.equal(await f_rebindPort(f.port), f.port, '正常关停后应释放原监听端口');
}

/**
 * 场景：定时测试静态检查（lint）阶段运行中，看板服务收到 SIGINT（终端里按 Ctrl-C 停止看板走的就是
 * 这条路；REQ-20261209-001 两段编排：首段 lint 挂起即被关停场景观测的当前段）。
 * 输入：【文件】内存项目与注册表；【命令】atb serve 启动看板，npm 替身 lint 段挂起不退出；【界面/API】公开接口
 * 创建定时任务并手动触发一次运行；【进程】向健康接口返回的服务 PID 发送 SIGINT。
 * 预期：服务退出、端口释放；运行中的定时测试子进程随关停结束，且是以 SIGKILL 被结束（强退口径与 SIGTERM 一致）。
 * 单号：BUG-20261204-006（EXPECT-02）；装配修订依据 REQ-20261209-001（SPEC-01）
 */
test('SC-BUG6-QA05 SIGINT 关停服务时运行中的定时测试子进程以 SIGKILL 结束', async function testSigintShutdownKillsCronChild(t) {
  const f = await f_openBoard(t, { hang: true });
  await f_createAndTrigger(f);
  await expect.poll(() => f.spawned.length, { timeout: 15_000, message: '定时测试应已拉起首段 lint（npm run lint）子进程（REQ-20261209-001 两段编排）' }).toBe(1);
  const childPid = f.spawned[0];
  assert.equal(f_processExists(childPid), true, '关停前定时测试子进程应存活');
  assert.equal(JSON.parse(liteFs.readFileSync(f_RUNS_FILE, 'utf8')).runs[0].status, 'running', '关停前这一轮定时测试应在运行中');

  await f_shutdown(f, 'SIGINT');

  await expect.poll(() => f.exitSignals.length, { timeout: 5_000, message: '关停后定时测试子进程应退出' }).toBe(1);
  assert.equal(f.exitSignals[0], 'SIGKILL', '关停应以 SIGKILL 结束定时测试子进程');
  assert.equal(f_processExists(childPid), false, `服务关停后定时测试子进程应已结束、不留孤儿进程（PID ${childPid} 仍存活）`);
});

/**
 * 场景：首轮失败后进入失败重跑，重跑目标文件里的用例挂住不退出；此刻看板服务收到 SIGTERM（重启 / 停止 /
 * Electron 壳退出）。全量阶段的 npm 已经退出，此刻活着的是重跑阶段拉起的 node --test。
 * 输入：【文件】真实临时目录里的挂住用例文件；【命令】npm 替身 lint 段即时通过、test:coverage 段交付
 * 首轮失败 TAP（REQ-20261209-001 两段编排），重跑交给内置虚拟测试运行器
 * 真实执行；【界面/API】创建定时任务并手动触发；【进程】向服务 PID 发送 SIGTERM。
 * 预期：关停前重跑进程在运行、账本 running；关停后挂住的重跑进程被结束，服务退出、端口释放；没有第三层
 * 新启动的重跑。
 * 单号：BUG-20261204-006（EXPECT-02 在重跑阶段的落点）
 */
test('SC-BUG6-QA06 重跑阶段关停服务时挂住的重跑进程被结束', async function testShutdownDuringRerunEndsRerunProcess(t) {
  const f = await f_openBoard(t);
  await f_createAndTrigger(f);
  await expect.poll(() => f.reruns.length, { timeout: 15_000, message: '首轮失败后应启动重跑' }).toBe(1);
  assert.ok(f.reruns[0].includes(f_HANG_FILE), `重跑应针对首轮失败的文件：${JSON.stringify(f.reruns[0])}`);
  assert.equal(f.ended.count, 0, '基线：挂住的重跑进程此刻仍在运行');
  const rerunSpawn = liteChildProcess.t_calls().find((call) => call.command === 'node' && call.args.includes('--test'));
  assert.ok(rerunSpawn, '重跑 node --test 的 spawn 调用应出现在进程门面调用账本中');
  assert.equal(rerunSpawn.options.detached, true, `重跑子进程应以独立进程组启动：${JSON.stringify(rerunSpawn.options)}`);
  assert.equal(JSON.parse(liteFs.readFileSync(f_RUNS_FILE, 'utf8')).runs[0].status, 'running', '关停前这一轮定时测试应在运行中');

  await f_shutdown(f, 'SIGTERM');

  await expect.poll(() => f.ended.count, { timeout: 15_000, message: '服务关停后挂住的重跑进程应被结束' }).toBe(1);
  assert.equal(f.reruns.length, 1, '关停后不得再启动新的重跑');
});

/**
 * 场景：一轮定时测试已经正常落账结束，之后用户停止看板服务——关停清单里没有运行中的定时测试子进程。
 * 输入：【命令】npm 替身 lint 段即时通过、test:coverage 段交付全通过 TAP 并以退出码 0 结束（REQ-20261209-001
 * 两段编排，整轮在关停前已落账）；【界面/API】创建定时任务并手动触发，
 * 等账本离开 running；【进程】向服务 PID 发送 SIGTERM。
 * 预期：没有子进程可结束时关停不出错，服务正常退出、端口释放，已落账的运行记录不被改写。
 * 单号：BUG-20261204-006（EXPECT-02 无运行分支 / 回归保持）
 */
test('SC-BUG6-QA07 没有运行中的定时测试时关停服务不影响已落账记录', async function testShutdownWithoutActiveCronRun(t) {
  const f = await f_openBoard(t, { firstRoundTAP: f_TAP_ALL_PASS, firstRoundExitCode: 0 });
  await f_createAndTrigger(f);
  await expect.poll(() => JSON.parse(liteFs.readFileSync(f_RUNS_FILE, 'utf8')).runs[0].status, { timeout: 15_000, message: '全量通过的一轮应落账' }).toBe('ok');
  const before = JSON.parse(liteFs.readFileSync(f_RUNS_FILE, 'utf8')).runs[0];
  assert.equal(f.reruns.length, 0, '基线：全量通过，没有重跑');
  assert.equal(f_processExists(f.spawned[0]), false, '基线：首段 lint 进程已自行退出');

  await f_shutdown(f, 'SIGTERM');

  assert.deepEqual(JSON.parse(liteFs.readFileSync(f_RUNS_FILE, 'utf8')).runs[0], before, '关停不得改写已落账的运行记录');
});
