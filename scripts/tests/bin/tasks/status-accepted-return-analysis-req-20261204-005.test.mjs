// REQ-20261204-005 待测试条目支持人工直接退回已接受、交回分析（命令行黑盒：全部动作经 atb CLI
// 入口驱动——new / status；账本以 runtime 数据文件直读为可观测面，不经进程内 import 直驱生产
// 内部接口）。装配在 litenvi 内存世界：项目建在内存卷路径下（/mock/…），lite-fs 与
// lite-child_process 门面由 f_mkProject 逐例显式 t_mock，atb 经内存卷里装好的命令由虚拟子进程
// 异步执行（零真实 OS 进程、零真实磁盘写入）；播种与直改账本同经 lite-fs 门面读写内存卷。
// f_cleanup 在用例 finally 里卸载两处门面。用例的输入、预期与断言不随装配变化。
// 「待测试」现场按运行时状态文件形状直接播种（只写初始条件）：status=in-progress + 上报标记
// （agentCompletedAt / lastReport）+ 认领者；退回之后的状态变化全部由真实 `atb status` 命令产生。
// README 规格：SPEC-01（SC-01）、SPEC-02（SC-02）、SPEC-03（SC-03）、SPEC-05（SC-04）、
// SPEC-06（SC-05）、SPEC-07（SC-06）、SPEC-08（SC-07）。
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
const f_T0 = '2026-12-04T10:00:00.000Z';

// ---------- 动作面：虚拟 CLI 子进程；观测面：runtime 数据文件直读 ----------

// 私有：经虚拟子进程执行一条 atb 命令并等到结束，返回 { status, stdout, stderr }。
// 内存世界的虚拟 node 命令只支持异步执行，所以经 spawn + waitForClose 而非 spawnSync。
async function f_atbRaw(p, args) {
  const child = liteChildProcess.spawn('atb', args, { cwd: p.root, env: i_installedAtbEnv(process.env) });
  let stdout = '', stderr = '';
  child.stdout.on('data', (chunk) => { stdout += chunk; });
  child.stderr.on('data', (chunk) => { stderr += chunk; });
  const { code, signal } = await liteChildProcess.waitForClose(child);
  return { status: code, signal, stdout, stderr };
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
function f_implLock(p) {
  try { return f_readJson(path.join(p.dataDir, 'runtime', '.locks', 'impl.lock')); }
  catch { return null; }
}
function f_refineStates(p) {
  return f_readJson(path.join(p.dataDir, 'runtime', 'refine', 'states.json'));
}
function f_confirms(p) {
  return f_readJson(path.join(p.dataDir, 'runtime', 'confirms', 'confirms.json'));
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
  const root = path.join('/mock', 'atb-req-20261204-005', `p${++f_projectSeq}`);
  fs.mkdirSync(root, { recursive: true });
  await f_atb({ root, dataDir: path.join(root, 'agent-team-board') }, ['init']);
  return { root, dataDir: path.join(root, 'agent-team-board') };
}

// 建条目并一路人工置为已计划（与看板「接受 → 移入计划」等价；创建即有完善索引记录）
async function f_mkPlannedItem(p, title) {
  const r = await f_atb(p, ['new', 'req', title, '--desc', 'x']);
  const id = /([A-Z]+-\d{8}-\d{3,})/.exec(r.stdout)?.[1];
  assert.ok(id, `条目创建应回显单号：${r.stdout}${r.stderr}`);
  await f_atb(p, ['status', id, 'accepted']);
  await f_atb(p, ['status', id, 'planned']);
  return id;
}

// 初始状态播种：把已计划条目直接写成「待测试」（开发中 + 上报标记 + 认领者 + 上次上报摘要），
// 并按 seedLock 决定是否补一枚认领锁——用于把退回前的现场固定住，只写初始条件。
function f_seedReported(p, id, { seedLock = true } = {}) {
  const file = f_statusFile(p, id);
  const st = f_readJson(file);
  st.status = 'in-progress';
  st.owner = 'worker-a';
  st.agentCompletedAt = f_T0;
  st.lastReport = { at: f_T0, coverage: null, framework: 'node:test', summary: '本单用例全绿', runId: null };
  fs.writeFileSync(file, JSON.stringify(st, null, 2) + '\n');
  if (!seedLock) return;
  fs.mkdirSync(path.join(p.dataDir, 'runtime', '.locks'), { recursive: true });
  fs.writeFileSync(f_claimLockFile(p, id), JSON.stringify({ owner: 'worker-a', at: f_T0 }));
}

// 初始状态播种：活跃的「待人工决策」记录（holding，含一个未答问题）
function f_seedHold(p, id) {
  const dir = path.join(p.dataDir, 'runtime', 'holds');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'holds.json');
  const ledger = fs.existsSync(file) ? f_readJson(file) : { version: 1, items: {}, archived: {} };
  ledger.items[id] = {
    state: 'holding', round: 1, itemId: id, title: '退回防呆', declaredAt: f_T0, declaredBy: 'worker-a',
    reason: '范围取舍需人工决策',
    questions: [{ id: 'q1', question: '是否包含移动端入口？', answer: null }],
    events: [{ at: f_T0, kind: 'declared', by: 'worker-a', note: '声明问题清单' }],
    resumedAt: null, updatedAt: f_T0,
  };
  fs.writeFileSync(file, JSON.stringify(ledger, null, 2) + '\n');
}

// 初始状态播种：等待作答的分析确认记录（kind=analyze、state=waiting）
function f_seedAnalyzeConfirm(p, id) {
  const dir = path.join(p.dataDir, 'runtime', 'confirms');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'confirms.json');
  const ledger = fs.existsSync(file) ? f_readJson(file) : { version: 1, items: {}, archived: {} };
  ledger.items[id] = {
    state: 'waiting', round: 1, kind: 'analyze', itemId: id, title: '确认分析口径',
    declaredAt: f_T0, declaredBy: 'analysis-a', reason: '分析发现规格歧义，请人工确认口径',
    questions: [{ id: 'q1', question: '按方案 A 还是 B？', answer: null }],
    projectRoot: p.root, fingerprint: { version: 1, files: {} },
    events: [{ at: f_T0, kind: 'declared', by: 'analysis-a', note: '声明确认问题' }],
  };
  fs.writeFileSync(file, JSON.stringify(ledger, null, 2) + '\n');
}

// 初始状态播种：等待人工确认的提交挂起记录（kind=develop、blockType=commit）+ 实施占用上的挂起标记，
// 形状与运行时账本一致（只写初始条件；「退回已接受」之后的账本变化全部由真实命令产生）。
function f_seedCommitConfirm(p, id) {
  const dir = path.join(p.dataDir, 'runtime', 'confirms');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'confirms.json');
  const ledger = fs.existsSync(file) ? f_readJson(file) : { version: 1, items: {}, archived: {} };
  ledger.items[id] = {
    state: 'waiting', round: 1, kind: 'develop', blockType: 'commit', itemId: id,
    title: '挂起条目', runId: `run-${id}`, batchId: 'batch-20261204-100000-0001', owner: 'worker-a',
    declaredAt: f_T0, declaredBy: 'auto-commit',
    reason: '自动提交失败：关联用例存在未实现的红灯', legacy: false, projectRoot: p.root,
    fingerprint: { version: 1, files: {} }, committedGroups: [], pendingManual: [], heldGroups: null,
    error: { summary: '关联用例存在未实现的红灯', full: 'not ok 1 - 尚未实现的用例' },
    supplement: null, verify: null, keepNote: null, resolvedAt: null,
    events: [{ at: f_T0, kind: 'declared', by: 'auto-commit', note: '自动提交失败' }],
  };
  fs.writeFileSync(file, JSON.stringify(ledger, null, 2) + '\n');
  fs.mkdirSync(path.join(p.dataDir, 'runtime', '.locks'), { recursive: true });
  fs.writeFileSync(path.join(p.dataDir, 'runtime', '.locks', 'impl.lock'), JSON.stringify({
    kind: 'batch', batchId: 'batch-20261204-100000-0001', itemId: id, owner: 'worker-a', at: f_T0,
    attention: true, attentionKind: 'confirm', attentionReason: '自动提交失败：关联用例存在未实现的红灯', attentionAt: f_T0,
  }));
}

// 私有：用例收尾——卸载本例的虚拟子进程与内存卷（项目数据随卷丢弃，不触碰真实磁盘）
function f_cleanup(p) {
  liteChildProcess.t_unmock();
  fs.t_unmock();
}

/**
 * 场景：SC-01 待测试条目一步退回已接受并完成清理（README SPEC-01 正常流程）。
 * 输入：条目处于待测试（开发中 + 上报标记 + 认领者 + 认领锁）；人工执行 atb status <ID> accepted。
 * 预期：命令成功；状态回已接受；认领者、上报标记（agentCompletedAt）与上次上报摘要（lastReport）
 * 清空；认领锁删除；历史新增「开发中 → 已接受」记录且备注含「人工退回已接受」「交回分析」。
 * 单号 REQ-20261204-005（SPEC-01；本例同时覆盖 SPEC-03 的无工作区分支）。
 * 单号：REQ-20261204-005。 */
test('SC-01 待测试条目一步退回已接受并完成清理', async function testReportedItemReturnsToAcceptedWithCleanup() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '待测试直退已接受');
    f_seedReported(p, a, { seedLock: true });
    // 基线：退回前是待测试现场（开发中 + 上报标记 + 认领者 + 认领锁）
    const before = f_statusOf(p, a);
    assert.equal(before.status, 'in-progress', '退回前应为开发中');
    assert.ok(before.agentCompletedAt, '退回前应带上报标记（待测试）');
    assert.ok(fs.existsSync(f_claimLockFile(p, a)), '退回前认领锁应存在');

    // 输入：人工直接退回已接受
    await f_atb(p, ['status', a, 'accepted']);

    // 预期 1：状态与字段清理（SPEC-01）
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'accepted', `退回后应为已接受：${st.status}`);
    assert.equal(st.owner, null, '退回后认领者应清空');
    assert.equal(st.agentCompletedAt, null, '退回后上报标记应清除');
    assert.equal(st.lastReport, null, '退回后上次上报摘要应清除');

    // 预期 2：认领锁释放（SPEC-01 清理口径与退回已计划一致）
    assert.ok(!fs.existsSync(f_claimLockFile(p, a)), '退回后认领锁应删除');

    // 预期 3：历史留痕写明退回语义（不是绕道的中间状态）
    const edge = (st.history || []).find((h) => h.from === 'in-progress' && h.to === 'accepted');
    assert.ok(edge, `历史应含「开发中 → 已接受」记录：${JSON.stringify(st.history)}`);
    assert.match(String(edge.note || ''), /人工退回已接受/, `退回备注应写明人工退回：${edge && edge.note}`);
    assert.match(String(edge.note || ''), /交回分析/, `退回备注应写明交回分析：${edge && edge.note}`);
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：SC-02 退回后重新排进分析队列（README SPEC-02 正常流程）。
 * 输入：待测试条目此前已有完善索引记录（创建与接受产生）；人工执行退回已接受。
 * 预期：完善索引（runtime/refine/states.json）里该条目状态为 unrefined，且按「进入已接受」钩子的
 * 再接受口径带 reaccepted: true——条目会被下一轮批量完善（refine next）重新领取。
 * 单号 REQ-20261204-005（SPEC-02）。
 * 单号：REQ-20261204-005。 */
test('SC-02 退回后重新排进分析队列', async function testReturnReschedulesRefineWithReaccepted() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '退回重进分析队列');
    f_seedReported(p, a, { seedLock: false });

    await f_atb(p, ['status', a, 'accepted']);

    // 预期：完善状态未完善 + 再接受标记（独立观测：完善索引）
    const rec = f_refineStates(p).items[a];
    assert.ok(rec, `退回后应有完善索引记录：${JSON.stringify(f_refineStates(p))}`);
    assert.equal(rec.state, 'unrefined', `完善状态应为未完善：${rec.state}`);
    assert.equal(rec.reaccepted, true, `此前已有完善记录，应带再接受标记：${JSON.stringify(rec)}`);
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'accepted', `条目应为已接受：${st.status}`);
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：SC-03 无工作区条目退回不受影响、不产生停放残留（README SPEC-03 的无工作区分支）。
 * 输入：待测试条目没有任何工作区记录（运行数据 runtime/workspaces/ 无该条目）；人工执行退回已接受。
 * 预期：退回成功；不新建工作区记录、不产生停放书签登记（工作区通道整体跳过，行为与 atb
 * return-analysis 的无工作区分支一致）。
 * 单号 REQ-20261204-005（SPEC-03）。
 * 单号：REQ-20261204-005。 */
test('SC-03 无工作区条目退回不受影响', async function testReturnWithoutWorktreeSkipsParking() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '无工作区直退');
    f_seedReported(p, a, { seedLock: false });
    // 基线：没有工作区记录（非 Git / 已清理场景的等价现场）
    const wsFile = path.join(p.dataDir, 'runtime', 'workspaces', `${a}.json`);
    assert.ok(!fs.existsSync(wsFile), '基线：该条目不应有工作区记录');

    await f_atb(p, ['status', a, 'accepted']);

    const st = f_statusOf(p, a);
    assert.equal(st.status, 'accepted', `无工作区也应退回成功：${st.status}`);
    assert.ok(!fs.existsSync(wsFile), '退回不应新建工作区记录（停放跳过，无残留）');
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：SC-04 待人工决策中拒绝退回（README SPEC-05 异常流程）。
 * 输入：待测试条目带活跃 hold（含未答问题）；人工执行 atb status <ID> accepted。
 * 预期：命令失败，错误说明待人工决策中、指引先补齐决策或作废声明；条目保持待测试原状
 * （状态、上报标记、认领者都不变），不得借退回绕过决策闭环。
 * 单号 REQ-20261204-005（SPEC-05）。
 * 单号：REQ-20261204-005。 */
test('SC-04 待人工决策中拒绝退回', async function testActiveHoldBlocksReturnToAccepted() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '决策中不可直退');
    f_seedReported(p, a, { seedLock: true });
    f_seedHold(p, a);

    const r = await f_atbFail(p, ['status', a, 'accepted']);

    assert.notEqual(r.status, 0, `带活跃 hold 的退回应失败：${r.stdout}${r.stderr}`);
    assert.match(`${r.stdout}${r.stderr}`, /待人工决策中/, `错误应写明待人工决策中：${r.stdout}${r.stderr}`);
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'in-progress', `拒绝后条目应保持开发中：${st.status}`);
    assert.ok(st.agentCompletedAt, '拒绝后上报标记应原样保留');
    assert.equal(st.owner, 'worker-a', '拒绝后认领者应原样保留');
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：SC-05 未作答的分析确认记录拒绝退回（README SPEC-06 异常流程）。
 * 输入：待测试条目带 waiting 的分析确认记录；人工执行 atb status <ID> accepted。
 * 预期：命令失败，错误说明有未作答的分析确认记录、指引先作答或作废；条目保持待测试原状。
 * 单号 REQ-20261204-005（SPEC-06）。
 * 单号：REQ-20261204-005。 */
test('SC-05 未作答分析确认记录拒绝退回', async function testWaitingAnalysisConfirmBlocksReturn() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '确认未答不可直退');
    f_seedReported(p, a, { seedLock: true });
    f_seedAnalyzeConfirm(p, a);

    const r = await f_atbFail(p, ['status', a, 'accepted']);

    assert.notEqual(r.status, 0, `带未作答分析确认的退回应失败：${r.stdout}${r.stderr}`);
    assert.match(`${r.stdout}${r.stderr}`, /未作答的分析确认记录/, `错误应写明确认记录未作答：${r.stdout}${r.stderr}`);
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'in-progress', `拒绝后条目应保持开发中：${st.status}`);
    assert.ok(st.agentCompletedAt, '拒绝后上报标记应原样保留');
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：SC-06 提交挂起随退回作废且失败现场保留（README SPEC-07 异常流程）。
 * 输入：待测试条目名下有 waiting 的提交挂起记录与实施占用挂起标记；人工执行退回已接受。
 * 预期：退回成功；挂起记录转 cancelled 且留 cancelled 事件，原挂起原因与 Git 失败原文保留；
 * 实施占用上的挂起标记解除（与人工退回已计划同口径，BUG-20261128-006）。
 * 单号 REQ-20261204-005（SPEC-07）。
 * 单号：BUG-20261128-006；REQ-20261204-005。 */
test('SC-06 提交挂起随退回作废且现场保留', async function testCommitConfirmCancelledOnReturn() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '挂起随直退作废');
    f_seedReported(p, a, { seedLock: false });
    f_seedCommitConfirm(p, a);
    // 基线：挂起现场就绪（记录 waiting、实施占用带挂起标记）
    assert.equal(f_confirms(p).items[a].state, 'waiting', '退回前提交挂起应为 waiting');
    assert.ok(f_implLock(p)?.attention === true, '退回前实施占用应带挂起标记');

    await f_atb(p, ['status', a, 'accepted']);

    // 预期 1：条目照常退回已接受
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'accepted', `退回应成功：${st.status}`);

    // 预期 2：挂起记录作废且留痕（独立观测：确认账本），失败现场原样保留
    const rec = f_confirms(p).items[a];
    assert.equal(rec.state, 'cancelled', `提交挂起应随退回作废：${rec.state}`);
    assert.ok((rec.events || []).some((e) => e.kind === 'cancelled'), `作废事件应留痕：${JSON.stringify((rec.events || []).map((e) => e.kind))}`);
    assert.equal(rec.reason, '自动提交失败：关联用例存在未实现的红灯', '作废后挂起原因应保留');
    assert.equal(rec.error?.full, 'not ok 1 - 尚未实现的用例', '作废后 Git 失败原文应保留');

    // 预期 3：实施占用上的挂起标记解除
    const impl = f_implLock(p);
    assert.ok(!impl || !impl.attention, `退回后实施占用不应再带挂起标记：${JSON.stringify(impl)}`);
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：SC-07 开发中未上报条目拒绝直退（README SPEC-08 异常流程）。
 * 输入：条目处于开发中但没有上报标记（仍在开发）；人工执行 atb status <ID> accepted。
 * 预期：命令失败，错误说明条目仍在开发中未上报并指引既有路径（退回已计划 / 认领会话交回分析）；
 * 条目保持开发中原状。
 * 单号 REQ-20261204-005（SPEC-08）。
 * 单号：REQ-20261204-005。 */
test('SC-07 开发中未上报条目拒绝直退', async function testDevelopingItemCannotReturnDirectly() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '未上报不可直退');
    // 播种「开发中未上报」：只置状态与认领者，不写上报标记
    const file = f_statusFile(p, a);
    const st0 = f_readJson(file);
    st0.status = 'in-progress';
    st0.owner = 'worker-a';
    fs.writeFileSync(file, JSON.stringify(st0, null, 2) + '\n');

    const r = await f_atbFail(p, ['status', a, 'accepted']);

    assert.notEqual(r.status, 0, `未上报条目的直退应失败：${r.stdout}${r.stderr}`);
    assert.match(`${r.stdout}${r.stderr}`, /仍在开发中未上报/, `错误应写明仍在开发中未上报：${r.stdout}${r.stderr}`);
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'in-progress', `拒绝后条目应保持开发中：${st.status}`);
    assert.equal(st.owner, 'worker-a', '拒绝后认领者应原样保留');
  } finally {
    f_cleanup(p);
  }
});

// ---------- AI 测试补路径（2026-12-06）：重复操作、幂等、隔离、作废失败回滚、非法状态 ----------

// 私有：按已计划建一条 Bug 条目（类型与需求不同，退回口径应一致）
async function f_mkPlannedBug(p, title) {
  const r = await f_atb(p, ['new', 'bug', title, '--desc', 'x']);
  const id = /([A-Z]+-\d{8}-\d{3,})/.exec(r.stdout)?.[1];
  assert.ok(id, `Bug 创建应回显单号：${r.stdout}${r.stderr}`);
  await f_atb(p, ['status', id, 'accepted']);
  await f_atb(p, ['status', id, 'planned']);
  return id;
}

// 私有：直接写确认账本里某条目的记录（初始条件播种）
function f_seedConfirmRecord(p, id, rec) {
  const dir = path.join(p.dataDir, 'runtime', 'confirms');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'confirms.json');
  const ledger = fs.existsSync(file) ? f_readJson(file) : { version: 1, items: {}, archived: {} };
  ledger.items[id] = rec;
  fs.writeFileSync(file, JSON.stringify(ledger, null, 2) + '\n');
}

/**
 * 场景：SC-11 重复退回幂等（README SPEC-01 / SPEC-02 的重复操作分支）。
 * 输入：待测试条目退回已接受成功后，再执行一次 atb status <ID> accepted。
 * 预期：第二次命令成功并提示无变化；历史里「开发中 → 已接受」只有一条；完善索引记录不再被改写。
 * 单号 REQ-20261204-005（SPEC-01、SPEC-02）。
 * 单号：REQ-20261204-005。 */
test('SC-11 重复退回已接受幂等', async function testRepeatReturnIsIdempotent(t) {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '重复退回幂等');
    f_seedReported(p, a, { seedLock: false });
    await f_atb(p, ['status', a, 'accepted']);
    const refineAfterFirst = f_refineStates(p).items[a];
    const edgesOf = (st) => (st.history || []).filter((h) => h.from === 'in-progress' && h.to === 'accepted');

    const again = await f_atbRaw(p, ['status', a, 'accepted']);

    assert.equal(again.status, 0, `重复退回应成功：${again.stdout}${again.stderr}`);
    assert.match(again.stdout, /无变化/, `重复退回应提示无变化：${again.stdout}`);
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'accepted', '重复退回后条目应仍为已接受');
    assert.equal(edgesOf(st).length, 1, `历史不应重复记录退回：${JSON.stringify(st.history)}`);
    assert.deepEqual(f_refineStates(p).items[a], refineAfterFirst, '重复退回不应改写完善索引记录');
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：SC-12 已作废的待人工决策声明不阻断退回（README SPEC-05 的反向分支）。
 * 输入：待测试条目的 hold 记录已被人工作废（state=cancelled）；人工执行退回已接受。
 * 预期：退回成功；条目已接受、上报标记清除。
 * 单号 REQ-20261204-005（SPEC-05）。
 * 单号：REQ-20261204-005。 */
test('SC-12 已作废的待人工决策声明不阻断退回', async function testCancelledHoldDoesNotBlockReturn(t) {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '作废声明后可直退');
    f_seedReported(p, a, { seedLock: false });
    f_seedHold(p, a);
    const file = path.join(p.dataDir, 'runtime', 'holds', 'holds.json');
    const ledger = f_readJson(file);
    ledger.items[a].state = 'cancelled';
    ledger.items[a].events.push({ at: f_T0, kind: 'cancelled', by: 'human', note: '人工作废声明' });
    fs.writeFileSync(file, JSON.stringify(ledger, null, 2) + '\n');

    const r = await f_atbRaw(p, ['status', a, 'accepted']);

    assert.equal(r.status, 0, `声明已作废时退回应成功：${r.stdout}${r.stderr}`);
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'accepted', `声明已作废时条目应退回已接受：${st.status}`);
    assert.equal(st.agentCompletedAt, null, '退回后上报标记应清除');
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：SC-13 手工实施占用随退回释放（README SPEC-01「认领锁与手工实施占用释放」）。
 * 输入：待测试条目名下有一枚手工实施占用（impl.lock，kind=manual）；人工执行退回已接受。
 * 预期：退回成功；impl.lock 被删除。
 * 单号 REQ-20261204-005（SPEC-01）。
 * 单号：REQ-20261204-005。 */
test('SC-13 手工实施占用随退回释放', async function testManualImplLockReleasedOnReturn(t) {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '手工占用随退回释放');
    f_seedReported(p, a, { seedLock: false });
    fs.mkdirSync(path.join(p.dataDir, 'runtime', '.locks'), { recursive: true });
    fs.writeFileSync(path.join(p.dataDir, 'runtime', '.locks', 'impl.lock'), JSON.stringify({
      kind: 'manual', itemId: a, owner: 'worker-a', at: f_T0,
    }));
    assert.equal(f_implLock(p)?.kind, 'manual', '基线：应存在手工实施占用');

    await f_atb(p, ['status', a, 'accepted']);

    assert.equal(f_statusOf(p, a).status, 'accepted', '退回应成功');
    assert.equal(f_implLock(p), null, `退回后手工实施占用应释放：${JSON.stringify(f_implLock(p))}`);
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：SC-14 退回不误删其他条目的占用（隔离分支）。
 * 输入：条目甲待测试；手工实施占用与认领锁都属于条目乙；人工退回甲。
 * 预期：甲退回成功；乙的手工实施占用与认领锁原样保留。
 * 单号 REQ-20261204-005（SPEC-01 清理范围的隔离护栏）。
 * 单号：REQ-20261204-005。 */
test('SC-14 退回不误删其他条目的占用', async function testReturnKeepsOtherItemsLocks(t) {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '被退回的条目');
    const b = await f_mkPlannedItem(p, '无关条目');
    f_seedReported(p, a, { seedLock: true });
    fs.mkdirSync(path.join(p.dataDir, 'runtime', '.locks'), { recursive: true });
    fs.writeFileSync(path.join(p.dataDir, 'runtime', '.locks', 'impl.lock'), JSON.stringify({
      kind: 'manual', itemId: b, owner: 'worker-b', at: f_T0,
    }));
    fs.writeFileSync(f_claimLockFile(p, b), JSON.stringify({ owner: 'worker-b', at: f_T0 }));
    assert.ok(fs.existsSync(f_claimLockFile(p, a)), '基线：甲的认领锁应存在');

    await f_atb(p, ['status', a, 'accepted']);

    assert.equal(f_statusOf(p, a).status, 'accepted', '甲应退回成功');
    assert.ok(!fs.existsSync(f_claimLockFile(p, a)), '甲的认领锁应删除');
    assert.ok(fs.existsSync(f_claimLockFile(p, b)), '乙的认领锁不应被甲的退回删除');
    assert.equal(f_implLock(p)?.itemId, b, `乙的手工实施占用不应被甲的退回释放：${JSON.stringify(f_implLock(p))}`);
    assert.equal(f_statusOf(p, b).status, 'planned', '乙的条目状态不应受影响');
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：SC-15 Bug 条目的退回口径与需求一致。
 * 输入：一条 Bug 被播种成待测试；人工执行退回已接受。
 * 预期：退回成功；状态、认领者、上报标记的清理与历史留痕同需求条目。
 * 单号 REQ-20261204-005（SPEC-01；README 背景写明机制与类型无关）。
 * 单号：REQ-20261204-005。 */
test('SC-15 Bug 待测试条目同样可退回已接受', async function testBugItemReturnsToAccepted(t) {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedBug(p, 'Bug 待测试直退');
    f_seedReported(p, a, { seedLock: true });
    assert.equal(f_statusOf(p, a).type, 'bug', '基线：应为 Bug 条目');

    await f_atb(p, ['status', a, 'accepted']);

    const st = f_statusOf(p, a);
    assert.equal(st.status, 'accepted', `Bug 条目应退回已接受：${st.status}`);
    assert.equal(st.owner, null, '退回后认领者应清空');
    assert.equal(st.agentCompletedAt, null, '退回后上报标记应清除');
    assert.ok(!fs.existsSync(f_claimLockFile(p, a)), '退回后认领锁应删除');
    const edge = (st.history || []).find((h) => h.from === 'in-progress' && h.to === 'accepted');
    assert.match(String(edge?.note || ''), /人工退回已接受/, `历史应留痕人工退回：${JSON.stringify(st.history)}`);
    assert.equal(f_refineStates(p).items[a]?.state, 'unrefined', 'Bug 条目退回后完善状态应为未完善');
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：SC-16 分析确认已答并确认续跑时不按「未作答」拦截（README SPEC-06 的反向分支）。
 * 输入：待测试条目带 confirmed（已作答、确认继续）的分析确认记录；人工执行退回已接受。
 * 预期：退回成功（规格只对 waiting 记录要求拒绝）；条目已接受。
 * 单号 REQ-20261204-005（SPEC-06）。
 * 单号：REQ-20261204-005。 */
test('SC-16 分析确认已作答时不阻断退回', async function testConfirmedAnalysisConfirmDoesNotBlockReturn(t) {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '确认已答可直退');
    f_seedReported(p, a, { seedLock: false });
    f_seedConfirmRecord(p, a, {
      state: 'confirmed', round: 1, kind: 'analyze', itemId: a, title: '确认分析口径',
      declaredAt: f_T0, declaredBy: 'analysis-a', reason: '分析发现规格歧义，请人工确认口径',
      questions: [{ id: 'q1', question: '按方案 A 还是 B？', answer: '方案 A' }],
      projectRoot: p.root, fingerprint: { version: 1, files: {} },
      events: [{ at: f_T0, kind: 'declared', by: 'analysis-a', note: '声明确认问题' }, { at: f_T0, kind: 'confirmed', by: 'human', note: '已作答并确认继续' }],
    });

    const r = await f_atbRaw(p, ['status', a, 'accepted']);

    assert.equal(r.status, 0, `分析确认已答时退回应成功：${r.stdout}${r.stderr}`);
    assert.equal(f_statusOf(p, a).status, 'accepted', '分析确认已答时条目应退回已接受');
  } finally {
    f_cleanup(p);
  }
});

/**
/**
 * 场景：SC-17 已完成条目不能退回已接受（非法状态流转）。
 * 输入：条目已人工确认完成（done）；人工执行 atb status <ID> accepted。
 * 预期：命令失败并说明非法流转；条目保持已完成、历史不变。
 * 单号 REQ-20261204-005（SPEC-01 入口限定为待测试条目的护栏）。
 * 单号：REQ-20261204-005。 */
test('SC-17 已完成条目不能退回已接受', async function testDoneItemCannotReturnToAccepted(t) {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '已完成不可直退');
    await f_atb(p, ['status', a, 'in-progress']);
    await f_atb(p, ['status', a, 'done']);
    const historyBefore = JSON.stringify(f_statusOf(p, a).history);

    const r = await f_atbFail(p, ['status', a, 'accepted']);

    assert.notEqual(r.status, 0, `已完成条目的退回应失败：${r.stdout}${r.stderr}`);
    assert.match(`${r.stdout}${r.stderr}`, /非法流转/, `错误应说明非法流转：${r.stdout}${r.stderr}`);
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'done', `拒绝后条目应保持已完成：${st.status}`);
    assert.equal(JSON.stringify(st.history), historyBefore, '拒绝后历史不应变化');
  } finally {
    f_cleanup(p);
  }
});
