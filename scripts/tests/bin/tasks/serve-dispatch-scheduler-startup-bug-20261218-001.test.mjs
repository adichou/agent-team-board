// BUG-20261218-001 用例：服务启动时不再无条件创建并启动 Codex 自动派发调度器。
// 口径（人工确认 2026-12-18）：删除的是「无条件创建」——未启用 Codex 自动派发（runtime/dispatch/settings.json
// 的 codex.enabled 缺省 false）的项目，启动后不创建调度器、不做派发恢复核对，派发账本不被启动改写；
// 已启用的项目启动行为与现状一致（照常创建、恢复核对、启动循环，EXPECT-02）；/api/dispatch/* 的按需
// 懒建逻辑不变（EXPECT-04）。
// 观测面（Blackbox）：调度器创建时唯一可从外部观察的副作用是 recover() 对派发账本 run.json 的改写
// （scripts/lib/scheduler.mjs recover() 的预留核销分支），因此用「播种一条 phase:'reserved' 的开放执行、
// 启动后核对该 run.json 是否被启动流程改写」作为独立最终事实；进程内定时器本身不经公开接口暴露，
// 以账本不被改写 + 懒建接口照常可用作为「启动不建调度器」的可验收代理观测。
// 入口口径：bin 分区——beta 侧宿主终端直接以 node 运行源码 scripts/atb.mjs serve（同
// serve-project-scope-bug-20261211-002 的装配）。环境边界走 litenvi-node lite 链（lite-fs / lite-http /
// lite-server / lite-child_process / lite-process + node 命令集）；启动等待沿用该文件先例：serve 在
// mock 世界里自行退出（调度器定时器均 unref，监听 socket 不拖住进程），直接等待关闭事件，不冻结时钟。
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
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';

// node 命令集显式安装（导入不登记）：serve 经 lite 进程内 spawn 链以 node 运行源码入口。
t_installNodeCommands();

const f_REPO = fileURLToPath(new URL('../../../../', import.meta.url)); // scripts/tests/bin/tasks → 仓库根

// 文件级 mock 世界：真实仓库与 litenvi 库走真实盘（纯内存 ESM 不可执行），业务数据全落内存卷。
liteFs.t_mock({ exclude: [f_REPO, path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')))] });
liteHttp.t_mock();
liteServer.t_mock();
liteChildProcess.t_mock();
liteProcess.t_mock({ cwd: '/mock' });
liteFs.mkdirSync('/tmp', { recursive: true }); // serve 守护日志 openSync('/tmp/...','a') 需父目录存在

// 进程级收尾：内存门面统一交还。
after(async () => {
  liteChildProcess.t_unmock();
  liteProcess.t_unmock();
  liteServer.t_unmock();
  liteHttp.t_unmock();
  liteFs.t_unmock();
});

// 私有：取一个真实空闲端口（默认转发真实 http Server 绑定后关闭），供内存看板声明监听。
async function f_freePort() {
  const socket = liteServer.createServer();
  await new Promise((resolve, reject) => { socket.once('error', reject); socket.listen(0, '127.0.0.1', resolve); });
  const port = socket.address().port;
  await new Promise((resolve) => socket.close(resolve));
  return port;
}

// 私有：播种一个最小看板项目（数据/运行时骨架 + 项目根 package.json），与 serve-project-scope 同构。
function f_seedBoardProject(root) {
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'requirements'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'data', 'bugs'), { recursive: true });
  liteFs.mkdirSync(path.join(root, 'agent-team-board', 'runtime', 'status'), { recursive: true });
  liteFs.writeFileSync(path.join(root, 'agent-team-board', 'runtime', 'config.json'), JSON.stringify({ version: 1, date: '20261218', counters: { requirement: 0, bug: 0 } }));
  liteFs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'plain-app', version: '1.0.0', private: true }));
}

// 私有：播种项目注册表。显式 ATB_REGISTRY 与主目录回退两条路径写同一份内容——serve 守护进程
// 由 serve CLI 二次 spawn，ATB_REGISTRY 是否随 spawn env 传入守护在装配实现上有分层，主目录
// 回退（lib/project-resolve.mjs f_projectRegistryPath 第三级）保证守护一定能读到本项目清单
//（与 lite-board 共享装配 i_REGISTRY_FILE 同一路径口径）。
function f_seedRegistry(file, projects) {
  liteFs.mkdirSync(path.dirname(file), { recursive: true });
  liteFs.writeFileSync(file, JSON.stringify({ version: 1, projects }));
  const homeRegistry = path.join(liteOs.homedir(), '.agent-team-board', 'projects.json');
  liteFs.mkdirSync(path.dirname(homeRegistry), { recursive: true });
  liteFs.writeFileSync(homeRegistry, JSON.stringify({ version: 1, projects }));
}

// 私有：播种一条 planned 且无认领者的最小条目账本（供恢复核销分支判定「预留条目仍待执行」）。
function f_seedLedgerItem(root, id) {
  const dir = path.join(root, 'agent-team-board', 'data', 'requirements', id);
  liteFs.mkdirSync(dir, { recursive: true });
  liteFs.writeFileSync(path.join(dir, 'README.md'), `# ${id} 派发条目\n`);
  liteFs.writeFileSync(path.join(root, 'agent-team-board', 'runtime', 'status', `${id}.json`), JSON.stringify({
    id, type: 'requirement', title: '派发条目', status: 'planned', owner: null,
    createdAt: '2026-12-18T00:00:00.000Z', updatedAt: '2026-12-18T00:00:00.000Z', history: [],
  }));
}

// 私有：播种一条开放执行（executor 与生产一致 codex-exec、phase reserved），模拟「服务在预留后未及
// 启动即退出」的崩溃现场——启动即建调度器时 recover() 会核销它，这是本单观测启动副作用的锚点。
function f_seedReservedRun(root, runId, itemId) {
  const dir = path.join(root, 'agent-team-board', 'runtime', 'dispatch', 'runs', runId);
  liteFs.mkdirSync(dir, { recursive: true });
  liteFs.writeFileSync(path.join(dir, 'events.jsonl'), '');
  liteFs.writeFileSync(path.join(dir, 'stderr.log'), '');
  liteFs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify({
    version: 1, runId, seq: 1, batchId: null, itemId, projectRoot: root, executor: 'codex-exec',
    owner: null, phase: 'reserved', createdAt: '2026-12-18T00:00:00.000Z', updatedAt: '2026-12-18T00:00:00.000Z',
    startedAt: null, endedAt: null, lastEventAt: null, threadId: null, attempts: [],
    cancelRequested: false, timeoutMin: 60, retriesUsed: 0, result: null, recoveryNote: null,
    prompt: '', modelSnapshot: null, modelConfirmed: null, supersedes: null,
  }));
}

// 私有：读回播种目录里的 run.json（独立最终事实观测）。
function f_readRun(root, runId) {
  return JSON.parse(liteFs.readFileSync(path.join(root, 'agent-team-board', 'runtime', 'dispatch', 'runs', runId, 'run.json'), 'utf8'));
}

// REQ-20261222-006 单实例闸门装配：每次 serve 启动生成独立的实例登记路径（ATB_SERVER_REGISTRY，
// 规格「检测方式」的测试覆盖项）——文件级 mock 世界里多次真启动互不串写登记，闸门各自看到
// 「没有实例」，既有场景与断言保持原意图。
let f_serverRegistrySeq = 0;
function f_nextServerRegistry() {
  f_serverRegistrySeq += 1;
  return `/mock/atb-bug-20261218-001/server-instance/server-${f_serverRegistrySeq}.json`;
}

// 私有：源码启动（beta 形态）——宿主终端直接以 node 运行真实源码入口，等 serve 自行退出后返回结果。
async function f_serve(projectRoot, registryFile, port) {
  const agent = i_createMockAgent({ projectRoot, env: { ATB_REGISTRY: registryFile, ATB_PORT: String(port), ATB_SERVER_REGISTRY: f_nextServerRegistry() } });
  const outcome = await agent.bash(`node '${f_REPO}scripts/atb.mjs' serve`);
  if (outcome.blocked) return { exitCode: null, stdout: '', stderr: `钩子拦截：${outcome.reason}` };
  return outcome.result;
}

/**
 * 场景：SC-01 未启用 Codex 自动派发的项目，服务启动不创建调度器、不做派发恢复核对——启动后派发
 *       账本里的开放执行保持原样，恢复核对的报错日志也不出现（BUG-20261218-001 EXPECT-01 /
 *       EXPECT-03；红灯点：当前实现启动即建调度器并核销预留执行）。
 * 输入：【文件】内存卷中已初始化看板的项目 /mock/atb-bug-20261218-001/main（未写派发设置，
 *       codex.enabled 取缺省 false＝未启用），条目账本含一条 planned 无认领的 REQ-20261001-001，
 *       派发账本含一条 executor=codex-exec、phase=reserved 的开放执行 run-20261218-000000-a1b2；
 *       【接口】以 node 运行源码 scripts/atb.mjs serve 启动看板（独立注册表与端口）。
 * 预期：1 serve 正常启动退出（退出码 0）；2 启动后 run.json 的 phase 仍为 reserved、recoveryNote
 *       仍为 null、updatedAt 与播种值逐字一致（红灯点：当前实现会被核销为 failed /
 *       「恢复核销：预留后未启动」）；3 stderr 不含「派发恢复核对」报错（EXPECT-03 伴随）。
 * 单号：BUG-20261218-001（EXPECT-01 / EXPECT-03）。
 */
test('SC-BUG-20261218-001-01 未启用项目启动不做派发恢复核对', async function testDisabledProjectStartupSkipsDispatchRecovery(t) {
  const projectRoot = '/mock/atb-bug-20261218-001/main';
  const registryFile = '/mock/atb-bug-20261218-001/registry-01.json';
  const runId = 'run-20261218-000000-a1b2'; // 与生产 f_newRunId 同构（run-YYYYMMDD-HHMMSS-hex4）
  f_seedBoardProject(projectRoot);
  f_seedLedgerItem(projectRoot, 'REQ-20261001-001');
  f_seedReservedRun(projectRoot, runId, 'REQ-20261001-001');
  f_seedRegistry(registryFile, [projectRoot]);
  // 输入基线：启动前 run.json 处于 reserved 且无恢复备注
  const before = f_readRun(projectRoot, runId);
  assert.equal(before.phase, 'reserved', '播种的开放执行在启动前应为 reserved');
  assert.equal(before.recoveryNote, null, '播种的开放执行在启动前应无恢复备注');

  const serve = await f_serve(projectRoot, registryFile, await f_freePort());
  // 预期 1：服务正常启动（装配失败按失败处理，不进入业务断言）
  assert.equal(serve.exitCode, 0, `看板服务应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 预期 2：启动后派发账本未被改写（红灯点：当前实现启动即建调度器、recover 把预留核销为 failed）
  const after1 = f_readRun(projectRoot, runId);
  assert.equal(after1.phase, 'reserved', `启动不应核销未启用项目的预留执行（BUG-20261218-001 红灯点，当前 phase=${after1.phase}）`);
  assert.equal(after1.recoveryNote, null, `启动不应写入恢复备注（当前 recoveryNote=${after1.recoveryNote}）`);
  assert.equal(after1.updatedAt, before.updatedAt, `启动不应改写执行记录的 updatedAt（当前 ${after1.updatedAt}）`);
  // 预期 3：启动日志不出现派发恢复核对报错（EXPECT-03 伴随）
  assert.ok(!serve.stderr.includes('派发恢复核对'), `启动日志不应出现派发恢复核对报错：${serve.stderr}`);
});

/**
 * 场景：SC-02 已启用 Codex 自动派发的项目，服务启动照常创建调度器并做恢复核对——播种的预留执行
 *       被启动流程核销（BUG-20261218-001 EXPECT-02；护栏用例，当前即绿，守护修复后行为不变）。
 * 输入：【文件】同 SC-01 的项目与账本，但派发设置 runtime/dispatch/settings.json 写入
 *       codex.enabled=true（已启用）；【接口】以 node 运行源码 scripts/atb.mjs serve 启动看板。
 * 预期：1 serve 正常启动退出（退出码 0）；2 启动后 run.json 被核销：phase=failed、recoveryNote
 *       含「预留后未启动」（恢复核对真实发生，与修改前一致）。
 * 单号：BUG-20261218-001（EXPECT-02）。
 */
test('SC-BUG-20261218-001-02 已启用项目启动照常恢复核对', async function testEnabledProjectStartupStillRecovers(t) {
  const projectRoot = '/mock/atb-bug-20261218-001/enabled';
  const registryFile = '/mock/atb-bug-20261218-001/registry-02.json';
  const runId = 'run-20261218-000000-c3d4'; // 与生产 f_newRunId 同构（run-YYYYMMDD-HHMMSS-hex4）
  f_seedBoardProject(projectRoot);
  f_seedLedgerItem(projectRoot, 'REQ-20261001-001');
  f_seedReservedRun(projectRoot, runId, 'REQ-20261001-001');
  // 已启用：派发设置与生产同一读取路径（runtime/dispatch/settings.json 的 codex.enabled）
  const settingsDir = path.join(projectRoot, 'agent-team-board', 'runtime', 'dispatch');
  liteFs.mkdirSync(settingsDir, { recursive: true });
  liteFs.writeFileSync(path.join(settingsDir, 'settings.json'), JSON.stringify({ version: 1, codex: { enabled: true } }));
  f_seedRegistry(registryFile, [projectRoot]);

  const port = await f_freePort();
  const serve = await f_serve(projectRoot, registryFile, port);
  // 预期 1：服务正常启动
  assert.equal(serve.exitCode, 0, `看板服务应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 预期 2：启动恢复核对真实发生——预留执行被核销（护栏：修复后必须保持）
  const run = f_readRun(projectRoot, runId);
  assert.equal(run.phase, 'failed', `已启用项目启动应核销预留执行（当前 phase=${run.phase}）`);
  assert.ok(String(run.recoveryNote || '').includes('预留后未启动'), `核销备注应说明预留后未启动（当前 recoveryNote=${run.recoveryNote}）`);
});

/**
 * 场景：SC-03 未启用项目的派发接口保持「调用即懒建」——服务启动后直接调用 /api/dispatch/status
 *       仍返回 200 与调度器状态（BUG-20261218-001 EXPECT-04；护栏用例，当前即绿，守护修复后懒建
 *       逻辑不变；该调用本身会按需创建调度器，属既有行为）。
 * 输入：【文件】同 SC-01 的未启用项目（未写派发设置、无派发账本）；【接口】serve 启动后请求
 *       GET /api/dispatch/status?project=<项目根>。
 * 预期：1 接口返回 200；2 状态体 projectRoot 归属本项目、enabled 为 false（未启用）。
 * 单号：BUG-20261218-001（EXPECT-04）。
 */
test('SC-BUG-20261218-001-03 未启用项目派发接口照常懒建', async function testDispatchApiLazyBuildsAfterStartup(t) {
  const projectRoot = '/mock/atb-bug-20261218-001/lazy';
  const registryFile = '/mock/atb-bug-20261218-001/registry-03.json';
  const port = await f_freePort();
  f_seedBoardProject(projectRoot);
  f_seedRegistry(registryFile, [projectRoot]);

  const serve = await f_serve(projectRoot, registryFile, port);
  assert.equal(serve.exitCode, 0, `看板服务应成功启动：stdout=${serve.stdout} stderr=${serve.stderr}`);
  // 预期 1：启动后（调度器未建）首次调用派发接口仍可用——按需懒建返回 200
  const status = await new Promise((resolve) => {
    const request = liteHttp.get(`http://127.0.0.1:${port}/api/dispatch/status?project=${encodeURIComponent(projectRoot)}`, (response) => {
      let text = '';
      response.on('data', (chunk) => { text += chunk; });
      response.on('end', () => {
        let json = null;
        try { json = JSON.parse(text); } catch { json = null; }
        resolve({ status: response.statusCode, json, text });
      });
    });
    request.on('error', (error) => resolve({ status: null, json: null, text: String(error) }));
  });
  assert.equal(status.status, 200, `派发状态接口应懒建并返回 200：${status.text}`);
  // 预期 2：状态体归属本项目且为未启用（enabled 取自同一份 codex.enabled 数据）
  assert.equal(status.json && status.json.projectRoot, projectRoot, `状态体应归属本项目：${JSON.stringify(status.json)}`);
  assert.equal(status.json && status.json.enabled, false, `未启用项目的调度器状态应为 enabled=false：${JSON.stringify(status.json)}`);
});
