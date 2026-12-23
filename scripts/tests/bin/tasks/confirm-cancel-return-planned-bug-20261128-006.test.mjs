// BUG-20261128-006 「待人工确认提交」挂起在条目退回已计划后应当作废、不再卡住后续派发
//（命令行黑盒：全部动作经 atb CLI 入口驱动——new / status / claim / loop check /
// loop next / confirm list；REQ-20261201-012 后批次命令退役，loop 领取即开一轮；账本以 runtime 数据文件直读为可观测面，不经进程内 import 直驱生产
// 内部接口）。装配在 litenvi 内存世界（REQ-20261130-004 迁入）：项目建在内存卷路径下（/mock/…），
// lite-fs 与 lite-child_process 门面由 f_mkProject 逐例显式 t_mock，atb 经内存卷里 npm install -g
// 装好的命令由虚拟子进程异步执行（零真实 OS 进程、零真实磁盘写入）；播种与直改账本同经 lite-fs
// 门面读写内存卷。f_cleanup 在用例 finally 里卸载两处门面。用例的输入、预期与断言不随装配变化。
// 页面侧「解除挂起」入口由 ui/tasks/confirm-cancel-entry-bug-20261128-006 承接。
// 初始挂起现场按运行时账本形状直接播种（只写初始条件）：waiting 确认记录 + 项目实施占用的
// 挂起标记；「退回已计划」之后的账本变化全部由真实 `atb status` 命令产生。
import assert from 'node:assert/strict';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';

const f_REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
// litenvi-node 自身源码目录：门面与虚拟命令实现须留在真实盘（与 mock-agent.mjs 同口径）
const f_LITENVI_ROOT = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 虚拟 node/npm 命令集：显式安装（导入不登记，mgr 不自动加载命令集）；幂等
t_installNodeCommands();
// 内存卷里的项目根计数：逐卷新建的项目互不串账
let f_projectSeq = 0;
const f_HUMAN = 'human-tester';
const f_T0 = '2026-11-28T13:00:00.000Z';

// ---------- 动作面：虚拟 CLI 子进程；观测面：runtime 数据文件直读 ----------

// 私有：经虚拟子进程执行一条 atb 命令并等到结束，返回 { status, signal, stdout, stderr }。
// 内存世界的虚拟 node 命令只支持异步执行，所以经 spawn + waitForClose 而非 spawnSync。
// PATH 指向内存卷里装好的 atb（每次确认安装：卷随用例重建）。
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
async function f_atbJson(p, args) {
  const r = await f_atb(p, [...args, '--json']);
  return JSON.parse(r.stdout.trim());
}

function f_readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}
function f_confirmOf(p, id) {
  return f_readJson(path.join(p.dataDir, 'runtime', 'confirms', 'confirms.json')).items[id] || null;
}
function f_implLock(p) {
  try { return f_readJson(path.join(p.dataDir, 'runtime', '.locks', 'impl.lock')); }
  catch { return null; }
}
const f_queueStoppedByConfirm = (check) => check.nextAction === 'stop' && String(check.notice).startsWith('队列挂起：');

// 播种「待人工确认提交」现场：waiting 确认记录（自动提交失败，保留失败原因与原始错误）+
// 项目实施占用上的挂起标记（attentionKind=confirm，归属该条目的批次运行）。
// legacyOccupancy=false 时不写那枚实施占用标记：REQ-20261129-001 起挂起不再写这种占用（只挂起该条目），
// 带标记的现场只存在于升级前的旧数据，系统对它仍按项目级挂起拦截。验证「现行流程下其他条目照常
// 可认领」的用例必须按现行流程播种，否则测到的是旧现场的拦截。
function f_seedCommitConfirm(p, id, { batchId = 'batch-20261128-130000-0001', legacyOccupancy = true } = {}) {
  const dir = path.join(p.dataDir, 'runtime', 'confirms');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'confirms.json');
  const ledger = fs.existsSync(file) ? f_readJson(file) : { version: 1, items: {}, archived: {} };
  ledger.items[id] = {
    state: 'waiting', round: 1, kind: 'develop', blockType: 'commit', itemId: id,
    title: `挂起条目 ${id}`, runId: `run-${id}`, batchId, owner: 'worker-a',
    declaredAt: f_T0, declaredBy: 'auto-commit',
    reason: '自动提交失败：关联用例存在未实现的红灯', legacy: false, projectRoot: p.root,
    fingerprint: { version: 1, files: {} }, committedGroups: [], pendingManual: [], heldGroups: null,
    error: { summary: '关联用例存在未实现的红灯', full: 'not ok 1 - 尚未实现的用例' },
    supplement: null, verify: null, keepNote: null, resolvedAt: null,
    events: [{ at: f_T0, kind: 'declared', by: 'auto-commit', note: '自动提交失败' }],
  };
  fs.writeFileSync(file, JSON.stringify(ledger, null, 2) + '\n');
  if (!legacyOccupancy) return;
  const locks = path.join(p.dataDir, 'runtime', '.locks');
  fs.mkdirSync(locks, { recursive: true });
  fs.writeFileSync(path.join(locks, 'impl.lock'), JSON.stringify({
    kind: 'batch', batchId, itemId: id, owner: 'worker-a', at: f_T0,
    attention: true, attentionKind: 'confirm', attentionReason: '自动提交失败：关联用例存在未实现的红灯', attentionAt: f_T0,
  }));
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
// 私有：把样例项目的开发并发度固定为 1（REQ-20261212-001 起缺省为 3：并发模式下在途不再互斥）。
// 本文件验证挂起记录作废与队列派发，在途互斥的护栏只在并发度 = 1 下成立，显式固定后不受缺省值影响。
function f_pinDevConcurrency(p) {
  const dir = path.join(p.dataDir, 'runtime', 'dispatch');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
}

async function f_mkProject() {
  f_mountWorld();
  const root = path.join('/mock', 'atb-bug-20261128-006', `p${++f_projectSeq}`);
  fs.mkdirSync(root, { recursive: true });
  await f_atb({ root }, ['init']);
  const project = { root, dataDir: path.join(root, 'agent-team-board') };
  f_pinDevConcurrency(project);
  return project;
}

// 建条目并一路人工置为已计划（与看板「接受 → 移入计划」等价）
async function f_mkPlannedItem(p, title, { backMs = 0 } = {}) {
  const r = await f_atb(p, ['new', 'bug', title, '--desc', 'x']);
  const id = /([A-Z]+-\d{8}-\d{3,})/.exec(r.stdout)?.[1];
  assert.ok(id, `条目创建应回显单号：${r.stdout}${r.stderr}`);
  await f_atb(p, ['status', id, 'accepted', '--by', f_HUMAN]);
  await f_atb(p, ['status', id, 'planned', '--by', f_HUMAN]);
  if (backMs) {
    const file = path.join(p.dataDir, 'runtime', 'status', `${id}.json`);
    const st = f_readJson(file);
    st.createdAt = new Date(Date.parse(st.createdAt) - backMs).toISOString();
    fs.writeFileSync(file, JSON.stringify(st, null, 2) + '\n');
  }
  return id;
}

// 初始状态播种：把已计划条目直接写成开发中（带认领者）——用于需要多个开发中条目同存的现场
function f_markInProgress(p, id, owner) {
  const file = path.join(p.dataDir, 'runtime', 'status', `${id}.json`);
  const st = f_readJson(file);
  st.status = 'in-progress';
  st.owner = owner;
  fs.writeFileSync(file, JSON.stringify(st, null, 2) + '\n');
}

// 让已计划条目进入开发中（认领者 worker-a），再播种其提交挂起现场
async function f_mkSuspendedItem(p, title, options) {
  const id = await f_mkPlannedItem(p, title, options);
  await f_atb(p, ['claim', id, '--by', 'worker-a']);
  f_seedCommitConfirm(p, id);
  return id;
}

// 私有：用例收尾——卸载本例的虚拟子进程与内存卷（项目数据随卷丢弃，不触碰真实磁盘）
function f_cleanup(p) {
  liteChildProcess.t_unmock();
  fs.t_unmock();
}

/**
 * 场景：EXPECT-01 退回已计划时作废该条目的提交挂起并保留失败现场。
 * 输入：条目 A 处于开发中且带「待人工确认提交」挂起；人工执行 atb status A planned。
 * 预期：A 回到已计划并清空认领；确认记录 state=cancelled、事件留痕含 cancelled、
 * 原挂起原因与 Git 失败原文原样保留；项目实施占用上的挂起标记一并解除。
 * 单号 BUG-20261128-006（EXPECT-01）。
 * 单号：BUG-20261128-006。 */
test('SC-01 退回已计划作废提交挂起并保留失败现场', async function test_SC_01_退回已计划作废提交挂起并保留失败现场() {
  // 输入：条目 A 处于开发中且带「待人工确认提交」挂起
  const p = await f_mkProject();
  try {
    const a = await f_mkSuspendedItem(p, '挂起后撤单', { backMs: 2000 });
    // 基线：挂起现场就绪（记录 waiting、实施占用带挂起标记）
    assert.equal(f_confirmOf(p, a).state, 'waiting', '退回前确认记录应为 waiting');
    assert.ok(f_implLock(p)?.attentionKind === 'confirm', '退回前项目实施占用应带提交挂起标记');

    // 输入：人工退回已计划
    await f_atb(p, ['status', a, 'planned', '--by', f_HUMAN]);

    // 预期 1：条目回到已计划并清空认领（既有行为不得改变）
    const st = f_readJson(path.join(p.dataDir, 'runtime', 'status', `${a}.json`));
    assert.equal(st.status, 'planned', `退回后条目应为已计划：${st.status}`);
    assert.equal(st.owner, null, '退回后认领者应清空');

    // 预期 2：确认记录作废且留痕（独立观测：确认账本）
    const rec = f_confirmOf(p, a);
    assert.ok(rec, '退回后确认记录应仍存在（保留历史，不删除）');
    assert.equal(rec.state, 'cancelled', `退回后确认记录应作废：${rec.state}`);
    assert.ok((rec.events || []).some((e) => e.kind === 'cancelled'), `作废事件应留痕：${JSON.stringify((rec.events || []).map((e) => e.kind))}`);

    // 预期 3：失败现场原样保留（原因短句与 Git 失败原文都不得丢失）
    assert.equal(rec.reason, '自动提交失败：关联用例存在未实现的红灯', '作废后挂起原因应保留');
    assert.equal(rec.error?.full, 'not ok 1 - 尚未实现的用例', '作废后 Git 失败原文应保留');

    // 预期 4：项目实施占用上的挂起标记解除（否则认领仍会被「项目已挂起」拒绝）
    const impl = f_implLock(p);
    assert.ok(!impl || !impl.attention, `退回后项目实施占用不应再带挂起标记：${JSON.stringify(impl)}`);
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：EXPECT-02 挂起条目被退回已计划后记录作废，队列照常派发与认领，退回的条目重新排队。
 * 输入：排队条目 B（最旧）与挂起条目 A（较新）；新建批次；人工把 A 退回已计划后执行 loop check、loop next、claim。
 * 预期：退回前 check 为 continue（一条提交挂起只暂停它自己，不暂停队列）；退回后 A 的挂起记录作废，
 * loop next 按最旧优先领到 B，B 的运行未收尾时不会派出第二条；另一会话 claim B 成功进入开发中；
 * B 的执行交回执收尾后，再次 loop next 领到刚退回、重新排队的 A，且 A 可以被重新认领。
 *（2026-11-29 修订：开发交回分析指出原输入把 A 设为最旧却断言先派 B，与 EXPECT-02「按最旧优先重新参与排队」
 * 冲突；现改为 B 最旧、A 较新，并追加「A 重新入队可被领出」的断言。
 * 2026-11-29 第二次修订：批次同一时间只有一个执行，B 的运行没交回执前不会再派下一条（EXPECT-02 异常流程
 * 的既有护栏）；因此 claim B 之后先交 blocked 回执收尾，再领 A。修订前第二次 batch next 被「当前执行未收尾」拒绝（loop 世界同语义：在途未收尾时不派新项），
 * 后半段断言没有执行到。
 * 2026-11-29 第三次修订：REQ-20261129-001 定稿「待人工确认提交」只暂停该条目、不暂停批次（人工确认以该单为准）。
 * 原基线「退回前批次停在 A 的队列挂起」描述的是被取消的项目级挂起，改为断言退回前队列为 continue，
 * 并追加「退回后 A 的确认记录已作废」——本单修复的点从「解除队列暂停」变为「关掉这一条挂起记录」。）
 * 单号 BUG-20261128-006（EXPECT-02）。
 * 单号：REQ-20261129-001；BUG-20261128-006。 */
test('SC-02 退回已计划后本条挂起作废且队列照常派发与认领', async function test_SC_02_退回已计划后本条挂起作废且队列照常派发与认领() {
  // 输入：排队条目 B（最旧）与挂起条目 A（较新）；新建批次
  const p = await f_mkProject();
  try {
    const b = await f_mkPlannedItem(p, '排队条目', { backMs: 2000 });
    const a = await f_mkSuspendedItem(p, '挂起后撤单', { backMs: 1000 });
    // 基线：退回前队列不因 A 的提交挂起而暂停（REQ-20261129-001：一条挂起只暂停它自己）
    const before = await f_atbJson(p, ['loop', 'check']);
    assert.ok(!f_queueStoppedByConfirm(before), `A 挂起期间批次不应报队列挂起：${JSON.stringify(before)}`);
    assert.equal(before.nextAction, 'continue', `A 挂起期间队列应照常可派发：${JSON.stringify(before)}`);

    // 输入：人工退回已计划
    await f_atb(p, ['status', a, 'planned', '--by', f_HUMAN]);

    // 预期 1：A 的挂起记录随退回作废，核对不报队列挂起
    assert.equal(f_confirmOf(p, a).state, 'cancelled', `退回后 A 的确认记录应作废：${JSON.stringify(f_confirmOf(p, a))}`);
    const after = await f_atbJson(p, ['loop', 'check']);
    assert.ok(!f_queueStoppedByConfirm(after), `退回后批次不应报队列挂起：${JSON.stringify(after)}`);
    assert.equal(after.nextAction, 'continue', `退回后队列里有已计划的 A、B，应可派发：${JSON.stringify(after)}`);
    // 预期 2：按最旧优先先领出排队条目 B
    const next = await f_atbJson(p, ['loop', 'next', '--by', 'worker-b']);
    assert.equal(next.itemId, b, `应按最旧优先派发排队条目 ${b}：${JSON.stringify(next)}`);
    await f_atb(p, ['claim', b, '--by', 'worker-b']);
    assert.equal(f_readJson(path.join(p.dataDir, 'runtime', 'status', `${b}.json`)).status, 'in-progress', '认领后 B 应进入开发中');
    // 护栏（EXPECT-02 异常流程，不单独登记）：B 的执行未收尾时不再派下一条
    //（REQ-20261201-012：busy 是预期调度态，loop next 退出码 0 并给 stop:busy 与提示）
    const tooEarly = await f_atbJson(p, ['loop', 'next', '--by', 'worker-c']);
    assert.equal(tooEarly.stop, 'busy', `B 的执行未收尾时不应派出第二条：${JSON.stringify(tooEarly)}`);
    assert.equal(tooEarly.itemId, undefined, '未收尾时不得领出新条目');
    assert.match(String(tooEarly.notice), /当前执行未收尾/, `提示应是执行未收尾：${JSON.stringify(tooEarly)}`);
    assert.equal(f_readJson(path.join(p.dataDir, 'runtime', 'status', `${a}.json`)).status, 'planned', '被拒绝的派发不应改动 A');
    // 收尾 B 的执行：交 blocked 回执（safeToContinue，沿用既有口径），批次恢复可派发
    await f_atb(p, ['run', 'receipt', next.runId, '--result', 'blocked', '--reason', 'B 的执行收尾（用例装配步骤）']);
    const settled = await f_atbJson(p, ['loop', 'check']);
    assert.equal(settled.nextAction, 'continue', `B 收尾后批次应恢复为可派发：${JSON.stringify(settled)}`);
    assert.ok(!f_queueStoppedByConfirm(settled), `B 收尾后核对不应回到队列挂起：${JSON.stringify(settled)}`);
    // 预期 3：刚退回的 A 已重新排队（仍为已计划），下一次按最旧优先被领出
    const aState = f_readJson(path.join(p.dataDir, 'runtime', 'status', `${a}.json`));
    assert.equal(aState.status, 'planned', `领出 B 后 A 应仍在队列中：${aState.status}`);
    const again = await f_atbJson(p, ['loop', 'next', '--by', 'worker-c']);
    assert.equal(again.itemId, a, `重新排队的 A 应在下一次被领出：${JSON.stringify(again)}`);
    await f_atb(p, ['claim', a, '--by', 'worker-c']);
    assert.equal(f_readJson(path.join(p.dataDir, 'runtime', 'status', `${a}.json`)).status, 'in-progress', '重新认领 A 应成功进入开发中');
    // 预期 4：A、B 均领出后再核对，队列取空提示不再是挂起提示
    const tail = await f_atbJson(p, ['loop', 'check']);
    assert.ok(!f_queueStoppedByConfirm(tail), `领出 B 后核对不应回到队列挂起：${JSON.stringify(tail)}`);
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：EXPECT-05 作废只作用于被退回的条目——别的条目确实在等人工确认时，它的记录原样保留，
 * 且只暂停它自己，不阻塞队列和其他条目的认领。
 * 输入：条目 A、C 各带一条提交挂起，D 已计划；人工只把 A 退回已计划。
 * 预期：A 的记录作废、C 的记录保持 waiting；核对为 continue；认领 D 成功进入开发中。
 *（2026-11-29 修订：REQ-20261129-001 定稿「待人工确认提交」只暂停该条目（人工确认以该单为准），
 * 原断言「C 仍在等待时队列保持挂起、认领 D 被拒并提示项目挂起」描述的是被取消的项目级挂起，随之改写；
 * 「C 的记录不被作废」的隔离断言原样保留。）
 * 单号 BUG-20261128-006（EXPECT-05）。
 * 单号：REQ-20261129-001；BUG-20261128-006。 */
test('SC-03 作废只作用于被退回条目其他挂起不阻塞队列', async function test_SC_03_作废只作用于被退回条目其他挂起不阻塞队列() {
  // 输入：条目 A、C 各带一条提交挂起，D 已计划；人工只把 A 退回已计划
  const p = await f_mkProject();
  try {
    // 初始现场：A、C 都在开发中且各带一条提交挂起（真实流程里第二条挂起只能由别的运行产生，
    // 这里按运行时账本形状直接播种初始状态）。按现行流程播种，不带升级前才有的项目实施占用挂起标记。
    const a = await f_mkPlannedItem(p, '挂起后撤单', { backMs: 2000 });
    const c = await f_mkPlannedItem(p, '仍在等人工确认', { backMs: 1000 });
    const d = await f_mkPlannedItem(p, '第三个排队条目', { backMs: 500 });
    f_markInProgress(p, a, 'worker-a');
    f_markInProgress(p, c, 'worker-c');
    f_seedCommitConfirm(p, a, { legacyOccupancy: false });
    f_seedCommitConfirm(p, c, { batchId: 'batch-20261128-130000-0002', legacyOccupancy: false });
    // 基线：退回前队列不因 A、C 的提交挂起而暂停
    const before = await f_atbJson(p, ['loop', 'check']);
    assert.ok(!f_queueStoppedByConfirm(before), `A、C 挂起期间批次不应报队列挂起：${JSON.stringify(before)}`);
    await f_atb(p, ['status', a, 'planned', '--by', f_HUMAN]);

    // 预期 1：核对为 continue——C 的挂起只暂停 C 自己
    const check = await f_atbJson(p, ['loop', 'check']);
    assert.ok(!f_queueStoppedByConfirm(check), `C 仍在等待确认，队列也不应挂起：${JSON.stringify(check)}`);
    assert.equal(check.nextAction, 'continue', `队列里有已计划的 A、D，应可派发：${JSON.stringify(check)}`);
    // 预期 2：A 的记录作废；C 的确认记录保持 waiting（隔离：作废只作用于被退回的条目）
    assert.equal(f_confirmOf(p, a).state, 'cancelled', `被退回的 A 的确认记录应作废：${JSON.stringify(f_confirmOf(p, a))}`);
    assert.equal(f_confirmOf(p, c).state, 'waiting', 'C 的确认记录不应被作废');
    assert.equal(f_readJson(path.join(p.dataDir, 'runtime', 'status', `${c}.json`)).status, 'in-progress', 'C 仍在等人工确认，应保持开发中');
    // 预期 3：C 挂起期间其他条目照常可以认领
    await f_atb(p, ['claim', d, '--by', 'worker-d']);
    assert.equal(f_readJson(path.join(p.dataDir, 'runtime', 'status', `${d}.json`)).status, 'in-progress', 'C 挂起期间应能认领其他条目 D');
    assert.equal(f_confirmOf(p, c).state, 'waiting', '认领 D 不应改动 C 的确认记录');
  } finally {
    f_cleanup(p);
  }
});
