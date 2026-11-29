// BUG-20261128-006 「待人工确认提交」挂起在条目退回已计划后应当作废、不再卡住后续派发
//（命令行黑盒：全部动作经 atb CLI 入口驱动——new / status / claim / batch create / batch check /
// batch next / confirm list；账本以 runtime 数据文件直读为可观测面，不经进程内 import 直驱生产
// 内部接口）。真实 fs 临时项目 + 真实子进程（lite-fs / lite-child_process 门面未 mock 时透传原生），
// 不装配 lite 世界；页面侧「解除挂起」入口由 ui/tasks/confirm-cancel-entry-bug-20261128-006 承接。
// 初始挂起现场按运行时账本形状直接播种（只写初始条件）：waiting 确认记录 + 项目实施占用的
// 挂起标记；「退回已计划」之后的账本变化全部由真实 `atb status` 命令产生。
import assert from 'node:assert/strict';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

const f_BIN = fileURLToPath(new URL('../../../../bin/', import.meta.url));
const f_ENV = { ...process.env, PATH: [f_BIN, process.env.PATH].filter(Boolean).join(path.delimiter) };
const f_HUMAN = 'human-tester';
const f_T0 = '2026-11-28T13:00:00.000Z';

// ---------- 动作面：真实 CLI 子进程；观测面：runtime 数据文件直读 ----------

function f_atb(p, args) {
  const r = liteChildProcess.spawnSync('atb', args, { cwd: p.root, encoding: 'utf8', env: f_ENV });
  assert.equal(r.status, 0, `atb ${args.join(' ')} 应成功：${r.stdout}${r.stderr}`);
  return r;
}
function f_atbJson(p, args) {
  const r = f_atb(p, [...args, '--json']);
  return JSON.parse(r.stdout.trim());
}
// 预期失败的 CLI 调用：返回完整结果供用例断言错误文案，不在此处断言
function f_atbFail(p, args) {
  return liteChildProcess.spawnSync('atb', args, { cwd: p.root, encoding: 'utf8', env: f_ENV });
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
function f_seedCommitConfirm(p, id, { batchId = 'batch-20261128-130000-0001' } = {}) {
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
  const locks = path.join(p.dataDir, 'runtime', '.locks');
  fs.mkdirSync(locks, { recursive: true });
  fs.writeFileSync(path.join(locks, 'impl.lock'), JSON.stringify({
    kind: 'batch', batchId, itemId: id, owner: 'worker-a', at: f_T0,
    attention: true, attentionKind: 'confirm', attentionReason: '自动提交失败：关联用例存在未实现的红灯', attentionAt: f_T0,
  }));
}

function f_mkProject() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bug-20261128-006-')));
  f_atb({ root }, ['init']);
  return { root, dataDir: path.join(root, 'agent-team-board') };
}

// 建条目并一路人工置为已计划（与看板「接受 → 移入计划」等价）
function f_mkPlannedItem(p, title, { backMs = 0 } = {}) {
  const r = f_atb(p, ['new', 'bug', title, '--desc', 'x']);
  const id = /([A-Z]+-\d{8}-\d{3,})/.exec(r.stdout)?.[1];
  assert.ok(id, `条目创建应回显单号：${r.stdout}${r.stderr}`);
  f_atb(p, ['status', id, 'accepted', '--by', f_HUMAN]);
  f_atb(p, ['status', id, 'planned', '--by', f_HUMAN]);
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
function f_mkSuspendedItem(p, title, options) {
  const id = f_mkPlannedItem(p, title, options);
  f_atb(p, ['claim', id, '--by', 'worker-a']);
  f_seedCommitConfirm(p, id);
  return id;
}

function f_cleanup(p) {
  try { fs.rmSync(p.root, { recursive: true, force: true }); } catch (error) { console.warn('临时项目清理失败（收尾尽力，不影响断言）：', error); }
}

/**
 * 场景：EXPECT-01 退回已计划时作废该条目的提交挂起并保留失败现场。
 * 输入：条目 A 处于开发中且带「待人工确认提交」挂起；人工执行 atb status A planned。
 * 预期：A 回到已计划并清空认领；确认记录 state=cancelled、事件留痕含 cancelled、
 * 原挂起原因与 Git 失败原文原样保留；项目实施占用上的挂起标记一并解除。
 * 单号 BUG-20261128-006（EXPECT-01）。 */
test('SC-01 退回已计划作废提交挂起并保留失败现场', function test_SC_01_退回已计划作废提交挂起并保留失败现场() {
  // 输入：条目 A 处于开发中且带「待人工确认提交」挂起
  const p = f_mkProject();
  try {
    const a = f_mkSuspendedItem(p, '挂起后撤单', { backMs: 2000 });
    // 基线：挂起现场就绪（记录 waiting、实施占用带挂起标记）
    assert.equal(f_confirmOf(p, a).state, 'waiting', '退回前确认记录应为 waiting');
    assert.ok(f_implLock(p)?.attentionKind === 'confirm', '退回前项目实施占用应带提交挂起标记');

    // 输入：人工退回已计划
    f_atb(p, ['status', a, 'planned', '--by', f_HUMAN]);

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
 * 场景：EXPECT-02 作废后批次不再停在同一挂起上，后续条目可以派发与认领，退回的条目重新排队。
 * 输入：排队条目 B（最旧）与挂起条目 A（较新）；新建批次；人工把 A 退回已计划后执行 batch check、batch next、claim。
 * 预期：退回前 check 为 stop 且提示「队列挂起：A」；退回后 check 不再是队列挂起，batch next 按最旧优先领到 B，
 * B 的运行未收尾时不会派出第二条； * 另一会话 claim B 成功进入开发中；B 的执行交回执收尾后，再次 batch next 领到刚退回、重新排队的 A。
 *（2026-11-29 修订：开发交回分析指出原输入把 A 设为最旧却断言先派 B，与 EXPECT-02「按最旧优先重新参与排队」
 * 冲突；现改为 B 最旧、A 较新，并追加「A 重新入队可被领出」的断言。
 * 2026-11-29 第二次修订：批次同一时间只有一个执行，B 的运行没交回执前不会再派下一条（EXPECT-02 异常流程
 * 的既有护栏）；因此 claim B 之后先交 blocked 回执收尾，再领 A。修订前第二次 batch next 被「当前执行未收尾」拒绝，
 * 后半段断言没有执行到。）
 * 单号 BUG-20261128-006（EXPECT-02）。 */
test('SC-02 作废后批次恢复派发且其他条目可以认领', function test_SC_02_作废后批次恢复派发且其他条目可以认领() {
  // 输入：排队条目 B（最旧）与挂起条目 A（较新）；新建批次
  const p = f_mkProject();
  try {
    const b = f_mkPlannedItem(p, '排队条目', { backMs: 2000 });
    const a = f_mkSuspendedItem(p, '挂起后撤单', { backMs: 1000 });
    f_atbJson(p, ['batch', 'create']);
    // 基线：退回前批次停在 A 的挂起上（本 Bug 的现象面）
    const before = f_atbJson(p, ['batch', 'check']);
    assert.ok(f_queueStoppedByConfirm(before) && before.notice.includes(a), `退回前批次应停在 A 的队列挂起：${JSON.stringify(before)}`);

    // 输入：人工退回已计划
    f_atb(p, ['status', a, 'planned', '--by', f_HUMAN]);

    // 预期 1：核对不再报队列挂起
    const after = f_atbJson(p, ['batch', 'check']);
    assert.ok(!f_queueStoppedByConfirm(after), `退回后批次不应再报队列挂起：${JSON.stringify(after)}`);
    // 预期 2：派发恢复——按最旧优先先领出排队条目 B
    const next = f_atbJson(p, ['batch', 'next', '--by', 'worker-b']);
    assert.equal(next.itemId, b, `恢复后应按最旧优先派发排队条目 ${b}：${JSON.stringify(next)}`);
    f_atb(p, ['claim', b, '--by', 'worker-b']);
    assert.equal(f_readJson(path.join(p.dataDir, 'runtime', 'status', `${b}.json`)).status, 'in-progress', '认领后 B 应进入开发中');
    // 护栏（EXPECT-02 异常流程，不单独登记）：B 的执行未收尾时，批次不再派下一条
    const tooEarly = f_atbFail(p, ['batch', 'next', '--by', 'worker-c']);
    assert.notEqual(tooEarly.status, 0, 'B 的执行未收尾时不应派出第二条');
    assert.match(`${tooEarly.stdout}${tooEarly.stderr}`, /当前执行未收尾/, `拒绝原因应是执行未收尾：${tooEarly.stdout}${tooEarly.stderr}`);
    assert.equal(f_readJson(path.join(p.dataDir, 'runtime', 'status', `${a}.json`)).status, 'planned', '被拒绝的派发不应改动 A');
    // 收尾 B 的执行：交 blocked 回执（safeToContinue，沿用既有口径），批次恢复可派发
    f_atb(p, ['run', 'receipt', next.runId, '--result', 'blocked', '--reason', 'B 的执行收尾（用例装配步骤）']);
    const settled = f_atbJson(p, ['batch', 'check']);
    assert.equal(settled.nextAction, 'continue', `B 收尾后批次应恢复为可派发：${JSON.stringify(settled)}`);
    assert.ok(!f_queueStoppedByConfirm(settled), `B 收尾后核对不应回到队列挂起：${JSON.stringify(settled)}`);
    // 预期 3：刚退回的 A 已重新排队（仍为已计划），下一次按最旧优先被领出
    const aState = f_readJson(path.join(p.dataDir, 'runtime', 'status', `${a}.json`));
    assert.equal(aState.status, 'planned', `领出 B 后 A 应仍在队列中：${aState.status}`);
    const again = f_atbJson(p, ['batch', 'next', '--by', 'worker-c']);
    assert.equal(again.itemId, a, `重新排队的 A 应在下一次被领出：${JSON.stringify(again)}`);
    f_atb(p, ['claim', a, '--by', 'worker-c']);
    assert.equal(f_readJson(path.join(p.dataDir, 'runtime', 'status', `${a}.json`)).status, 'in-progress', '重新认领 A 应成功进入开发中');
    // 预期 4：A、B 均领出后再核对，队列取空提示不再是挂起提示
    const tail = f_atbJson(p, ['batch', 'check']);
    assert.ok(!f_queueStoppedByConfirm(tail), `领出 B 后核对不应回到队列挂起：${JSON.stringify(tail)}`);
  } finally {
    f_cleanup(p);
  }
});

/**
 * 场景：EXPECT-05 不改变「真实待补交」场景——别的条目确实在等人工确认时队列仍然挂起。
 * 输入：条目 A、C 各带一条提交挂起；人工只把 A 退回已计划。
 * 预期：核对仍为 stop 且提示改指 C；C 的确认记录保持 waiting、未被动过。
 * 单号 BUG-20261128-006（EXPECT-05）。 */
test('SC-03 其他条目的真实待确认提交仍然挂起队列', function test_SC_03_其他条目的真实待确认提交仍然挂起队列() {
  // 输入：条目 A、C 各带一条提交挂起；人工只把 A 退回已计划
  const p = f_mkProject();
  try {
    // 初始现场：A、C 都在开发中且各带一条提交挂起（真实流程里第二条挂起只能由别的运行产生，
    // 这里按运行时账本形状直接播种初始状态；挂起一旦存在，认领入口即被项目挂起拒绝）
    const a = f_mkPlannedItem(p, '挂起后撤单', { backMs: 2000 });
    const c = f_mkPlannedItem(p, '仍在等人工确认', { backMs: 1000 });
    const d = f_mkPlannedItem(p, '第三个排队条目', { backMs: 500 });
    f_markInProgress(p, a, 'worker-a');
    f_markInProgress(p, c, 'worker-c');
    f_seedCommitConfirm(p, a);
    f_seedCommitConfirm(p, c, { batchId: 'batch-20261128-130000-0002' });
    f_atbJson(p, ['batch', 'create']);
    f_atb(p, ['status', a, 'planned', '--by', f_HUMAN]);

    // 预期 1：核对仍为队列挂起，且阻塞条目改指 C
    const check = f_atbJson(p, ['batch', 'check']);
    assert.ok(f_queueStoppedByConfirm(check), `C 仍在等待确认，队列应保持挂起：${JSON.stringify(check)}`);
    assert.ok(check.notice.includes(c), `挂起提示应指向 C：${check.notice}`);
    // 预期 2：C 的确认记录保持 waiting（隔离：作废只作用于被退回的条目）
    assert.equal(f_confirmOf(p, c).state, 'waiting', 'C 的确认记录不应被作废');
    // 预期 3：C 挂起期间其他条目仍不能认领（真实待补交场景的行为不变）
    const denied = f_atbFail(p, ['claim', d, '--by', 'worker-d']);
    assert.notEqual(denied.status, 0, 'C 挂起期间认领其他条目应被拒绝');
    assert.match(`${denied.stdout}${denied.stderr}`, /项目挂起/, `拒绝原因应是项目挂起：${denied.stdout}${denied.stderr}`);
  } finally {
    f_cleanup(p);
  }
});
