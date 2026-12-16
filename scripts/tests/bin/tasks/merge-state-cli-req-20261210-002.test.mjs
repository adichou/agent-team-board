// REQ-20261210-002 待测试条目区分已合入与未合入（命令行黑盒：动作经 atb CLI 入口驱动——new /
// status；账本以 runtime 数据文件直读为可观测面，不经进程内 import 直驱生产内部接口）。覆盖
// README 规格：SC-2（终端拒绝已合入条目退回）、SC-4（终端拒绝待测试条目手工完成，决定⑥）。
// 装配在 litenvi 内存世界：项目建在内存卷路径下（/mock/…），lite-fs 与 lite-child_process 门面
// 由 f_mountWorld 逐例显式 t_mock，atb 经内存卷里装好的命令由虚拟子进程异步执行（零真实 OS
// 进程、零真实磁盘写入）；「已合入」现场按合回账本形状播种（runtime/commits/runs/<runId>/run
// .json，phase=committed，只写初始条件），退回与完成之后的状态变化全部由真实 atb status 命令产生。
// REQ-20261215-003 修订：「已合入」成为独立状态（merged）后，SC-2 的种子从「开发中 + 已上报 +
// 合回账本」推算形态改为 merged 状态条目本身（拒绝口径按状态判定）；SC-4 的未合入条目契约不变。
import assert from 'node:assert/strict';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';

const f_REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
// litenvi-node 自身源码目录：门面与虚拟命令实现须留在真实盘（与既有内存世界用例同口径）
const f_LITENVI_ROOT = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 虚拟 node/npm 命令集：显式安装（导入不登记，mgr 不自动加载命令集）；幂等
t_installNodeCommands();
// 内存卷里的项目根计数：逐卷新建的项目互不串账
let f_projectSeq = 0;
const f_T0 = '2026-12-10T09:00:00.000Z';

// ---------- 动作面：虚拟 CLI 子进程；观测面：runtime 数据文件直读 ----------

// 私有：经虚拟子进程执行一条 atb 命令并等到结束，返回 { status, stdout, stderr }。
// 内存世界的虚拟 node 命令只支持异步执行，所以经 spawn + waitForClose 而非 spawnSync。
async function f_atbRaw(p, args) {
  const child = liteChildProcess.spawn('atb', args, { cwd: p.root, env: i_installedAtbEnv(process.env) });
  let stdout = '', stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const { code } = await liteChildProcess.waitForClose(child);
  return { status: code, stdout, stderr };
}
async function f_atb(p, args) {
  const r = await f_atbRaw(p, args);
  assert.equal(r.status, 0, `atb ${args.join(' ')} 应成功：${r.stdout}${r.stderr}`);
  return r;
}
// 预期失败的 CLI 调用：返回完整结果供用例断言错误文案，不在此处断言
async function f_atbFail(p, args) {
  return f_atbRaw(p, args);
}

function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
// 私有：条目状态文件与读法（观测面：runtime/status/<ID>.json）
function f_statusFile(p, id) {
  return path.join(p.dataDir, 'runtime', 'status', `${id}.json`);
}
function f_statusOf(p, id) {
  return f_readJson(f_statusFile(p, id));
}
function f_claimLockFile(p, id) {
  return path.join(p.dataDir, 'runtime', '.locks', `${id}.lock`);
}

// ---------- 测试脚手架：litenvi 内存世界里的虚拟项目（CLI 入口装配） ----------

// 私有：世界装配（文件卷 + 虚拟子进程）——先卸载上一例的世界，再显式 mock 两个门面；
// 仓库根与 litenvi 源码排除在卷外（门面、虚拟命令与 atb 源码须从真实盘读取）。
function f_mountWorld() {
  liteChildProcess.t_unmock();
  fs.t_unmock();
  fs.t_mock({ exclude: [f_REPO_ROOT, f_LITENVI_ROOT] });
  liteChildProcess.t_mock();
}

// 私有：新建一个内存卷项目——项目根先在卷内建好（atb init 需要项目根存在），再经 CLI 入口初始化
async function f_mkProject() {
  f_mountWorld();
  const root = path.join('/mock', 'atb-req-20261210-002', `p${++f_projectSeq}`);
  fs.mkdirSync(root, { recursive: true });
  await f_atb({ root, dataDir: path.join(root, 'agent-team-board') }, ['init']);
  return { root, dataDir: path.join(root, 'agent-team-board') };
}

// 建条目并一路人工置为已计划（与看板「接受 → 移入计划」等价）
async function f_mkPlannedItem(p, title) {
  const r = await f_atb(p, ['new', 'req', title, '--desc', 'x']);
  const id = /([A-Z]+-\d{8}-\d{3,})/.exec(r.stdout)?.[1];
  assert.ok(id, `条目创建应回显单号：${r.stdout}${r.stderr}`);
  await f_atb(p, ['status', id, 'accepted']);
  await f_atb(p, ['status', id, 'planned']);
  return id;
}

// 初始状态播种：把已计划条目直接写成指定状态（in-progress = 待测试 / merged = 已合入，
// REQ-20261215-003），带认领者、上报标记与认领锁（与上报后的现场一致），只写初始条件
function f_seedStatus(p, id, status) {
  const file = f_statusFile(p, id);
  const st = f_readJson(file);
  st.status = status;
  st.owner = 'worker-a';
  st.agentCompletedAt = f_T0;
  st.lastReport = { at: f_T0, coverage: null, framework: 'node:test', summary: '本单用例全绿', runId: null };
  fs.writeFileSync(file, JSON.stringify(st, null, 2) + '\n');
  fs.mkdirSync(path.join(p.dataDir, 'runtime', '.locks'), { recursive: true });
  fs.writeFileSync(f_claimLockFile(p, id), JSON.stringify({ owner: 'worker-a', at: f_T0 }));
}

// 初始状态播种：一条「合回成功」留痕（形状与合回账本 run.json 一致：phase=committed + 归属条目 +
// 提交清单），模拟该条目曾真实合回 dev；无账本即「未合入」现场（合回失败/合回延后等价）。
function f_seedMergeLedger(p, id, title) {
  const runId = 'run-20261210-090000-aa';
  const dir = path.join(p.dataDir, 'runtime', 'commits', 'runs', runId);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify({
    version: 1,
    runId,
    batchId: 'auto:worktree-merge',
    itemId: id,
    itemTitle: title,
    owner: 'auto-commit',
    phase: 'committed',
    createdAt: f_T0,
    finishedAt: f_T0,
    reason: null,
    summary: '独立工作区收口合回来源分支（REQ-20261125-005）',
    commits: [{ hash: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678', subject: `feat: ${title} ${id}` }],
    autoForRun: null,
  }, null, 2) + '\n');
}

// 私有：用例收尾——卸载本例的虚拟子进程与内存卷（项目数据随卷丢弃，不触碰真实磁盘）
function f_cleanup() {
  liteChildProcess.t_unmock();
  fs.t_unmock();
}

/**
 * 场景：SC-2 终端拒绝已合入条目退回（README SC-2 终端侧；与看板按钮、状态接口同口径；
 * REQ-20261215-003 修订后种子为 merged 状态条目本身，拒绝口径按状态判定）。
 * 输入：条目已合入（merged 状态 + 合回账本 phase=committed）；人工执行 atb status <ID> planned
 * 与 atb status <ID> accepted。
 * 预期：两个命令都失败（非 0 退出），错误说明条目已合入 dev、不能退回并指引「取消合入」；
 * 条目保持已合入原状（状态、上报标记、认领者、认领锁都不变）。
 * 单号：REQ-20261210-002。
 */
test('SC-2-03 终端拒绝已合入条目退回', async function testCliRejectsReturnForMergedItem() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '已合入示例');
    f_seedStatus(p, a, 'merged');
    f_seedMergeLedger(p, a, '已合入示例');
    // 基线：已合入 + 合回留痕就绪
    const before = f_statusOf(p, a);
    assert.equal(before.status, 'merged', '基线：应为已合入');
    assert.ok(before.agentCompletedAt, '基线：应带上报标记（上报信息保留）');

    // 输入：人工执行两个退回命令
    const rPlanned = await f_atbFail(p, ['status', a, 'planned']);
    const rAccepted = await f_atbFail(p, ['status', a, 'accepted']);

    // 预期 1：两个命令都失败（当前实现对 merged 形态按「非法流转」拒绝，文案没有已合入指引，
    // 这里断言红灯）
    assert.notEqual(rPlanned.status, 0, `已合入条目退回已计划应被拒绝：${rPlanned.stdout}${rPlanned.stderr}`);
    assert.notEqual(rAccepted.status, 0, `已合入条目退回已接受应被拒绝：${rAccepted.stdout}${rAccepted.stderr}`);

    // 预期 2：错误文案说明已合入并指引取消合入
    assert.match(`${rPlanned.stdout}${rPlanned.stderr}`, /已合入/, `退回已计划的错误应说明已合入：${rPlanned.stdout}${rPlanned.stderr}`);
    assert.match(`${rPlanned.stdout}${rPlanned.stderr}`, /取消合入/, `退回已计划的错误应指引取消合入：${rPlanned.stdout}${rPlanned.stderr}`);
    assert.match(`${rAccepted.stdout}${rAccepted.stderr}`, /已合入/, `退回已接受的错误应说明已合入：${rAccepted.stdout}${rAccepted.stderr}`);

    // 预期 3：被拒后条目原状（独立观测：runtime 状态文件与认领锁）
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'merged', '被拒后条目应保持已合入');
    assert.ok(st.agentCompletedAt, '被拒后上报标记应原样保留');
    assert.equal(st.owner, 'worker-a', '被拒后认领者应原样保留');
    assert.ok(fs.existsSync(f_claimLockFile(p, a)), '被拒后认领锁应原样保留');
  } finally {
    f_cleanup();
  }
});

/**
 * 场景：SC-4 终端拒绝待测试条目手工完成（README SC-4 终端侧，决定⑤⑥：未合入现场已覆盖拦截
 * 规则，已合入与未合入共用同一条「待测试 → 已完成」拦截口径）。
 * 输入：条目处于待测试且未合入（无合回账本，合回失败/合回延后等价现场）；人工执行 atb status <ID> done。
 * 预期：命令失败（非 0 退出），错误说明待测试条目不再人工确认完成、完成由发布流程在发布成功后
 * 自动处理；条目保持待测试原状。
 * 单号：REQ-20261210-002。
 */
test('SC-4-03 终端拒绝待测试条目手工完成', async function testCliRejectsDoneForTestingItem() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '未合入示例');
    f_seedStatus(p, a, 'in-progress');
    // 基线：待测试且未合入（runtime/commits/runs 无本条目留痕）
    const before = f_statusOf(p, a);
    assert.equal(before.status, 'in-progress', '基线：应为开发中（待测试）');
    assert.ok(before.agentCompletedAt, '基线：应带上报标记（待测试）');

    // 输入：人工执行确认完成（决定⑥明确拦截范围含终端命令）
    const r = await f_atbFail(p, ['status', a, 'done']);

    // 预期 1：命令失败（当前实现放行，行为未实现时这里是断言红灯）
    assert.notEqual(r.status, 0, `待测试条目的手工完成应被拒绝：${r.stdout}${r.stderr}`);

    // 预期 2：错误文案说明不再人工确认完成、完成由发布流程自动处理（决定⑤⑦口径）
    assert.match(`${r.stdout}${r.stderr}`, /确认完成/, `拒绝完成的错误应写明不再人工确认完成：${r.stdout}${r.stderr}`);
    assert.match(`${r.stdout}${r.stderr}`, /自动|发布流程/, `拒绝完成的错误应说明由发布流程自动处理：${r.stdout}${r.stderr}`);

    // 预期 3：被拒后条目原状（独立观测：runtime 状态文件）
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'in-progress', '被拒后条目应保持开发中（待测试）');
    assert.ok(st.agentCompletedAt, '被拒后上报标记应原样保留');
    assert.equal(st.owner, 'worker-a', '被拒后认领者应原样保留');
  } finally {
    f_cleanup();
  }
});
