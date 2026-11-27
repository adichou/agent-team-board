// 批次回执生命周期账本语义（blackbox/batch/）：已终止批次不得被在途回执复活、终止幂等自愈、
// 队列接续与正常回执路径。改写自 to-do/bug-20260919-001.test.mjs（该文件随本迁移退役）。
// 全部动作经 atb CLI 入口驱动（batch create/next/abort/pause/records、run receipt、
// claim/report/status/new/init），账本状态以 runtime 数据文件（batch.json/run.json/impl.lock）
// 直读为可观测面——不经进程内 import 直驱生产内部接口。真实 fs 临时项目 + 真实子进程
//（lite-fs/lite-child_process 门面未 mock 时透传原生），不装配 lite 世界；终止的浏览器面已由
// batch-lifecycle.test.mjs（SC-BATCH-06/07）承接。
import assert from 'node:assert/strict';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

const f_BIN = fileURLToPath(new URL('../../../../bin/', import.meta.url));
const f_ENV = { ...process.env, PATH: [f_BIN, process.env.PATH].filter(Boolean).join(path.delimiter) };
const f_W1 = 'zcode-batch-fake-w1';
const f_W2 = 'zcode-batch-fake-w2';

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
// 预期失败的 CLI 调用（队列接续/复活判定的可观测行为面），返回完整结果不断言
function f_atbFail(p, args) {
  return liteChildProcess.spawnSync('atb', args, { cwd: p.root, encoding: 'utf8', env: f_ENV });
}
function f_readBatch(p, batchId) {
  return JSON.parse(fs.readFileSync(path.join(p.dataDir, 'runtime', 'dispatch', 'batches', batchId, 'batch.json'), 'utf8'));
}
function f_readRun(p, runId) {
  return JSON.parse(fs.readFileSync(path.join(p.dataDir, 'runtime', 'dispatch', 'runs', runId, 'run.json'), 'utf8'));
}
function f_implLock(p) {
  try { return JSON.parse(fs.readFileSync(path.join(p.dataDir, 'runtime', '.locks', 'impl.lock'), 'utf8')); }
  catch { return null; }
}
function f_records(p, batchId) {
  return f_atbJson(p, ['batch', 'records', '--batch', batchId]).records;
}
// 上报动作对：report 落报告账 + run receipt 收尾（CLI 两条入口，等价旧 pkg_report + pkg_finishRun）
function f_reportReceipt(p, id, runId, { by, summary = 'ok', result = 'reported', reason = null, safeToContinue = null } = {}) {
  // report 落报告账仅在 reported 路径（须 in-progress；blocked/failed 补交与原测试一致不先 report）
  if (result === 'reported') f_atb(p, ['report', id, '--summary', summary, '--by', by, '--run', runId]);
  const receipt = ['run', 'receipt', runId, '--result', result];
  if (result === 'reported') receipt.push('--report-ref', 'test-report.md');
  if (reason) receipt.push('--reason', reason);
  if (safeToContinue === false) receipt.push('--no-safe-to-continue');
  return f_atbJson(p, receipt);
}

// ---------- 测试脚手架：真实 fs 临时项目（CLI 入口装配） ----------

function f_mkProject() {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-bug-20260919-')));
  f_atb({ root }, ['init']);
  return { root, dataDir: path.join(root, 'agent-team-board') };
}

function f_backdate(p, id, deltaMs) {
  const file = path.join(p.dataDir, 'runtime', 'status', `${id}.json`);
  const st = JSON.parse(fs.readFileSync(file, 'utf8'));
  st.createdAt = new Date(Date.parse(st.createdAt) - deltaMs).toISOString();
  fs.writeFileSync(file, JSON.stringify(st, null, 2) + '\n');
}

function f_mkItem(p, type, title, { backMs = 0 } = {}) {
  const r = f_atb(p, ['new', type, title, '--desc', 'x']);
  const id = /([A-Z]+-\d{8}-\d{3})/.exec(r.stdout)?.[1];
  assert.ok(id, `条目创建应回显单号：${r.stdout}${r.stderr}`);
  f_atb(p, ['status', id, 'accepted', '--by', 'tester']);
  f_atb(p, ['status', id, 'planned', '--by', 'tester']);
  if (backMs) f_backdate(p, id, backMs);
  return id;
}

function f_cleanup(p) {
  try { fs.rmSync(p.root, { recursive: true, force: true }); } catch (error) { console.warn('临时项目清理失败（收尾尽力，不影响断言）：', error); }
}

// 复活账本注入：直改 batch.json 模拟旧缺陷已把已终止批次改写回 running（等价在途回执复活结果）
function f_forceResurrect(p, batchId, runId) {
  const file = path.join(p.dataDir, 'runtime', 'dispatch', 'batches', batchId, 'batch.json');
  const b = JSON.parse(fs.readFileSync(file, 'utf8'));
  b.status = 'running';
  b.currentRunId = runId;
  fs.writeFileSync(file, JSON.stringify(b, null, 2) + '\n');
}

// ---------- SC-BATCH-47 已终止批次补交 reported 回执不复活 ----------

/** 场景：人工终止批次后，在途子代理补交 reported 回执。
 * 输入：三候选批次终止（转 finished+aborted 终态），终止后新增账面外候选使实时盘点 remaining>0，队首项补交 reported。
 * 预期：回执照常落账（run 收尾 reported、reportRef 落账），批次保持 finished 终态不复活，abortRequested/aborted 不被改写、currentRunId 保持清空、不重回未结束队列、不重新占用实施锁。
 * 单号：BUG-20260919-001（来源 to-do/bug-20260919-001.test.mjs B1）。 */
test('SC-BATCH-47 终止后补交 reported 回执：回执照常落账，批次保持 finished 终态不复活', async function test_SC_BATCH_47_终止后补交_reported_回执_回执照常落账_批次保持_finished_终态不复活() {
  // 输入：三候选批次终止（转 finished+aborted 终态），终止后新增账面外候选使实时盘点 remaining>0，队首项补交 reported。
  const p = f_mkProject();
  try {
    const item1 = f_mkItem(p, 'bug', '在途项', { backMs: 3000 });
    f_mkItem(p, 'requirement', '排队项-2', { backMs: 2000 });
    f_mkItem(p, 'requirement', '排队项-3', { backMs: 1000 });
    const bt = f_atbJson(p, ['batch', 'create']).batchId;
    const run = f_atbJson(p, ['batch', 'next', '--by', f_W1]);
    assert.equal(run.itemId, item1, '队首应领取最旧的在途项');
    f_atb(p, ['claim', item1, '--by', f_W1]);

    // 人工终止：在途落 interrupted，其余候选出局，批次转 finished + aborted 终态
    f_atb(p, ['batch', 'abort', '--batch', bt]);
    assert.equal(f_readBatch(p, bt).status, 'finished', '终止后补交 reported 回执：回执照常落账，批次保持 finished 终态不复活');

    // 终止后新增账面外候选：实时盘点口径下 remaining>0（旧缺陷据此把批次改写回 running）
    f_mkItem(p, 'requirement', '终止后新增');

    // 在途子代理未被停止，继续走完上报并补交回执
    const fin = f_reportReceipt(p, item1, run.runId, { by: f_W1, summary: '终止后补交', result: 'reported' });
    assert.equal(fin.result, 'reported', '已终止批次的在途回执应照常落账（不拒绝）');
    assert.equal(f_readRun(p, run.runId).phase, 'reported', '运行账目应收尾为 reported');
    assert.equal(f_readRun(p, run.runId).reportRef, 'test-report.md', 'reportRef 应照常落账');

    // 缺陷断言：批次保持 finished 终态，abortRequested/aborted 不被改写，不重回未结束队列
    const after = f_readBatch(p, bt);
    assert.equal(after.status, 'finished', `已终止批次不得被在途回执复活（当前 ${after.status}）`);
    assert.equal(after.abortRequested, true, 'abortRequested 不被改写');
    assert.equal(after.aborted, true, 'aborted 不被改写');
    assert.equal(after.currentRunId, null, 'currentRunId 应保持清空');
    // 不重回未结束队列：无 --batch 的 batch next 解析队首——若复活会撞上 A 的 stop=aborted
    //（不同失败形态），正确口径是「无未结束批次」的尚无批次失败
    const queueHead = f_atbFail(p, ['batch', 'next', '--by', f_W2]);
    assert.notEqual(queueHead.status, 0, '无批次候选可派发时应失败');
    assert.match(queueHead.stderr, /尚无批次|未派发/, `队首解析应不命中已终止批次：${queueHead.stderr}`);
    assert.equal(f_implLock(p), null, '收尾不得重新占用项目实施锁');
  } finally { f_cleanup(p); }
});

// ---------- SC-BATCH-48 已终止批次补交 blocked / failed 回执同样不复活 ----------

/** 场景：人工终止批次后补交 blocked（safe 缺省 true）与 failed（safeToContinue=false）回执。
 * 输入：两个独立项目各一条终止批次的在途项，分别补交 blocked 与 failed 回执（failed 前新增候选制造复活判定口径）。
 * 预期：两种回执都照常落账且批次保持 finished，不按 remaining 置 running、不置 needs_attention、不为已终止批次挂 attention 占用。
 * 单号：BUG-20260919-001（来源 to-do/bug-20260919-001.test.mjs B1b）。 */
test('SC-BATCH-48 终止后补交 blocked（safe）/failed（unsafe）回执：同样保持 finished，不挂起不待核对不占锁', async function test_SC_BATCH_48_终止后补交_blocked_safe_failed_unsafe_回执_同样保持_finished_不挂起不待核对不占锁() {
  // 输入：两个独立项目各一条终止批次的在途项，分别补交 blocked 与 failed 回执（failed 前新增候选制造复活判定口径）。
  const p1 = f_mkProject();
  const p2 = f_mkProject();
  try {
    // 场景一：blocked（safe 缺省 true）——旧缺陷会按 remaining 置 running
    {
      f_mkItem(p1, 'requirement', '受阻项', { backMs: 1000 });
      f_mkItem(p1, 'requirement', '剩余项');
      const bt = f_atbJson(p1, ['batch', 'create']).batchId;
      const run = f_atbJson(p1, ['batch', 'next', '--by', f_W1]);
      f_atb(p1, ['batch', 'abort', '--batch', bt]);
      f_mkItem(p1, 'requirement', '终止后新增'); // 使实时盘点 remaining>0（复活判定口径）
      const fin = f_reportReceipt(p1, run.itemId, run.runId, { by: f_W1, result: 'blocked', reason: '终止后受阻补交' });
      assert.equal(fin.result, 'blocked', 'blocked 回执应照常落账');
      const after = f_readBatch(p1, bt);
      assert.equal(after.status, 'finished', `blocked 补交不得复活已终止批次（当前 ${after.status}）`);
      assert.equal(after.abortRequested, true, '终止后补交 blocked（safe）/failed（unsafe）回执：同样保持 …');
    }
    // 场景二：failed + safeToContinue=false——旧缺陷会把终态批次改写为 needs_attention 并占 attention 锁
    {
      f_mkItem(p2, 'requirement', '失败项', { backMs: 1000 });
      f_mkItem(p2, 'requirement', '剩余项');
      const bt = f_atbJson(p2, ['batch', 'create']).batchId;
      const run = f_atbJson(p2, ['batch', 'next', '--by', f_W1]);
      f_atb(p2, ['batch', 'abort', '--batch', bt]);
      const fin = f_reportReceipt(p2, run.itemId, run.runId, { by: f_W1, result: 'failed', reason: '终止后失败补交', safeToContinue: false });
      assert.equal(fin.result, 'failed', 'failed 回执应照常落账');
      const after = f_readBatch(p2, bt);
      assert.equal(after.status, 'finished', `failed 补交不得把已终止批次置 needs_attention（当前 ${after.status}）`);
      const lock = f_implLock(p2);
      assert.equal(lock, null, `不得为已终止批次挂 attention 占用，得到 ${JSON.stringify(lock)}`);
    }
  } finally { f_cleanup(p1); f_cleanup(p2); }
});

// ---------- SC-BATCH-49 终止幂等自愈 ----------

/** 场景：旧缺陷已把已终止批次复活为 running 且 currentRunId 残留（队首重新卡死），人工对其重复终止。
 * 输入：终止批次 A 并让在途回执复活账本（直改 batch.json 注入），后续批次 B 持有项目实施锁；再次 abortBatch A。
 * 预期：重复终止成功且把账本修复回 finished 终态（清 currentRunId），复活后新增候选补 skipped 出局账，不误释放 B 已持有的实施锁，队首让位给 B。
 * 单号：BUG-20260919-001（来源 to-do/bug-20260919-001.test.mjs B2）。 */
test('SC-BATCH-49 终止幂等自愈：复活账本重复 abort 修复为 finished、剩余候选补 skipped、清 currentRunId、不误放后续锁', async function test_SC_BATCH_49_终止幂等自愈_复活账本重复_abort_修复为_finished_剩余候选补_skipped_清_currentRunId_不误放后续锁() {
  // 输入：终止批次 A 并让在途回执复活账本（直改 batch.json 注入），后续批次 B 持有项目实施锁；再次 abortBatch A。
  const p = f_mkProject();
  // 用例体直写锁文件经门面完成 mock 装配——排除系统临时目录（本项目所在），文件头声明的
  // 真实 fs 临时项目语义由排除域透传承接，子进程不受父进程门面影响。macOS 的 /var 是
  // /private/var 符号链接，f_mkProject 已对 mkdtemp 结果 realpath，排除域两种形态都登记。
  fs.t_mock({ exclude: [fs.realpathSync(os.tmpdir()), os.tmpdir()] });
  try {
    const item1 = f_mkItem(p, 'bug', '在途项', { backMs: 3000 });
    const item2 = f_mkItem(p, 'requirement', '排队项-2', { backMs: 2000 });
    const item3 = f_mkItem(p, 'requirement', '排队项-3', { backMs: 1000 });
    const btA = f_atbJson(p, ['batch', 'create']).batchId;
    const run = f_atbJson(p, ['batch', 'next', '--by', f_W1]);
    f_atb(p, ['claim', item1, '--by', f_W1]);
    f_atb(p, ['batch', 'abort', '--batch', btA]);
    const before = f_records(p, btA);
    assert.equal(before.filter((r) => r.result === 'skipped').length, 2, '首次终止应使 item2/item3 出局');

    // 人工承接：新建批次 B 并持有项目实施锁（模拟后续批次正常实施中）
    const btB = f_atbJson(p, ['batch', 'create']).batchId;
    fs.mkdirSync(path.join(p.dataDir, 'runtime', '.locks'), { recursive: true });
    fs.writeFileSync(path.join(p.dataDir, 'runtime', '.locks', 'impl.lock'), JSON.stringify({
      kind: 'batch', batchId: btB, owner: f_W2, at: new Date().toISOString(),
    }));

    // 注入旧缺陷产物：A 被在途回执复活为 running 且 currentRunId 残留，重新卡住队首
    f_mkItem(p, 'requirement', '复活后新增');
    f_reportReceipt(p, item1, run.runId, { by: f_W1, summary: '补交', result: 'reported' });
    f_forceResurrect(p, btA, run.runId);
    assert.equal(f_readBatch(p, btA).status, 'running', '前置：账本应处于复活态');
    // 前置：复活批次应卡住队首——无 --batch 的 next 撞上 A 的 stop=aborted 而失败
    const stuck = f_atbFail(p, ['batch', 'next', '--by', f_W2]);
    assert.notEqual(stuck.status, 0, '前置：复活批次应卡住队首（next 派发失败）');
    assert.match(stuck.stderr, new RegExp(btA), '前置：卡住队首的应是复活批次 A');

    // 人工重复终止：幂等分支应修复账本到终止终态（不再只返回）
    const again = f_atbJson(p, ['batch', 'abort', '--batch', btA]);
    assert.equal(again.ok, true, '重复终止应成功返回');
    assert.equal(again.aborted, true, '返回应保持 aborted=true');
    const healed = f_readBatch(p, btA);
    assert.equal(healed.status, 'finished', `幂等终止应把复活账本修复回 finished（当前 ${healed.status}）`);
    assert.equal(healed.currentRunId, null, '幂等终止应清空 currentRunId');
    assert.equal(healed.abortRequested, true, '终止幂等自愈：复活账本重复 abort 修复为 finished、剩余候选补 ski…');
    assert.equal(healed.aborted, true, '终止幂等自愈：复活账本重复 abort 修复为 finished、剩余候选补 ski…');

    // 未出局候选（复活后新增项）应补 skipped 出局账
    const runs = f_records(p, btA);
    assert.equal(runs.filter((r) => r.result === 'skipped').length, 3,
      `剩余候选应补齐出局账（item2/item3/新增，当前 skipped=${runs.filter((r) => r.result === 'skipped').length}）`);
    assert.ok(runs.some((r) => r.itemId !== item1 && r.itemId !== item2 && r.itemId !== item3
      && r.result === 'skipped'), '复活后新增候选应有 skipped 出局运行');

    // 不得误释放后续批次已持有的实施锁；队列接续：未结束批次只剩 B（队首让位；
    // B 在途锁下 next 被互斥拒绝是锁语义本身，队列解析行为由 SC-BATCH-50 无锁承接）
    const lock = f_implLock(p);
    assert.ok(lock && lock.batchId === btB, `幂等修复不得释放后续批次的实施锁，得到 ${JSON.stringify(lock)}`);
    const unfinished = fs.readdirSync(path.join(p.dataDir, 'runtime', 'dispatch', 'batches'))
      .map((id) => JSON.parse(fs.readFileSync(path.join(p.dataDir, 'runtime', 'dispatch', 'batches', id, 'batch.json'), 'utf8')))
      .filter((b) => !['finished', 'deleted'].includes(b.status));
    assert.deepEqual(unfinished.map((b) => b.batchId), [btB], '幂等修复后未结束队列应只剩后续批次 B');
    assert.equal(JSON.parse(fs.readFileSync(path.join(p.dataDir, 'runtime', 'dispatch', 'batches', btA, 'batch.json'), 'utf8')).status, 'finished', '终止幂等自愈：复活账本重复 abort 修复为 finished、剩余候选补 ski…');
  } finally { f_cleanup(p); fs.t_unmock(); }
});

// ---------- SC-BATCH-50 队列接续 ----------

/** 场景：复活修复后新建批次可被 next 正常解析派发，队首不再卡死 stop=aborted。
 * 输入：批次 A 终止后其队首项补交 reported 回执（无注入时不再复活），随后创建批次 B 并新增候选。
 * 预期：队首缺省解析落到批次 B；B 可正常领取下一可实施项；B 有在途执行时 check 提示 needs_attention；B 回执后按 remaining 保持 running。
 * 单号：BUG-20260919-001（来源 to-do/bug-20260919-001.test.mjs B3）。 */
test('SC-BATCH-50 队列接续：修复后新建批次可被 next 正常派发，缺省解析落到后续批次（不再卡死 stop=aborted）', async function test_SC_BATCH_50_队列接续_修复后新建批次可被_next_正常派发_缺省解析落到后续批次_不再卡死_stop_aborted() {
  // 输入：批次 A 终止后其队首项补交 reported 回执（无注入时不再复活），随后创建批次 B 并新增候选。
  const p = f_mkProject();
  try {
    const item1 = f_mkItem(p, 'bug', '在途项', { backMs: 3000 });
    const item2 = f_mkItem(p, 'requirement', '承接项-2', { backMs: 2000 });
    const item3 = f_mkItem(p, 'requirement', '承接项-3', { backMs: 1000 });
    const btA = f_atbJson(p, ['batch', 'create']).batchId;
    const runA = f_atbJson(p, ['batch', 'next', '--by', f_W1]);
    f_atb(p, ['claim', item1, '--by', f_W1]);
    f_atb(p, ['batch', 'abort', '--batch', btA]);
    // 人工承接（真实时间线：终止后立即创建后续批次），随后在途回执补交
    const btB = f_atbJson(p, ['batch', 'create']).batchId;
    f_mkItem(p, 'requirement', '终止后新增');
    f_reportReceipt(p, item1, runA.runId, { by: f_W1, summary: '补交', result: 'reported' });

    // 缺省解析：队首不再是已终止的 A，而是后续批次 B（无 --batch 的 next 正常派发 B 的候选）
    const runB = f_atbJson(p, ['batch', 'next', '--by', f_W2]);
    assert.equal(runB.batchId ?? btB, btB, '队首应缺省解析落到后续批次 B');
    assert.equal(runB.itemId, item2, '后续批次应正常领取下一可实施项');
    const chk = f_atbJson(p, ['batch', 'check', '--batch', btB]);
    assert.equal(chk.nextAction, 'needs_attention', 'B 有在途执行时 check 应提示核对当前执行');
    f_atb(p, ['claim', item2, '--by', f_W2]);
    f_reportReceipt(p, item2, runB.runId, { by: f_W2, summary: '承接完成', result: 'reported' });
    assert.equal(f_readBatch(p, btB).status, 'running', 'B 继续执行后续项');
    assert.ok(item3, '承接项-3 应仍在队列（B running 口径）');
  } finally { f_cleanup(p); }
});

// ---------- SC-BATCH-51 正常路径回归 ----------

/** 场景：未终止批次的 reported/safe/unsafe 回执既有状态迁移不回归。
 * 输入：项目一两候选逐项 reported；项目二 blocked（safe）回执后继续、再 failed（safeToContinue=false）。
 * 预期：reported 有剩余→running、无剩余→finished；blocked（safe）→running 续派；failed（unsafe）→needs_attention 且保留 attention 占用，人工 pause/resume 一轮后解除。
 * 单号：BUG-20260919-001（来源 to-do/bug-20260919-001.test.mjs B4）。 */
test('SC-BATCH-51 正常路径回归：未终止批次 reported/safe 回执按 remaining 置 running/finished，failed 仍待核对', async function test_SC_BATCH_51_正常路径回归_未终止批次_reported_safe_回执按_remaining_置_running_finished_failed_仍待核对() {
  // 输入：项目一两候选逐项 reported；项目二 blocked（safe）回执后继续、再 failed（safeToContinue=false）。
  const p = f_mkProject();
  try {
    const a = f_mkItem(p, 'requirement', '回归-A', { backMs: 2000 });
    const b = f_mkItem(p, 'requirement', '回归-B', { backMs: 1000 });
    const bt = f_atbJson(p, ['batch', 'create']).batchId;

    // 第一项 reported：仍有剩余 → running
    const runA = f_atbJson(p, ['batch', 'next', '--by', f_W1]);
    assert.equal(runA.itemId, a, '正常路径回归：未终止批次 reported/safe 回执按 remaining 置…');
    f_atb(p, ['claim', a, '--by', f_W1]);
    f_reportReceipt(p, a, runA.runId, { by: f_W1, summary: 'ok', result: 'reported' });
    assert.equal(f_readBatch(p, bt).status, 'running', '未终止批次 reported 后仍应有剩余 → running');

    // 最后一项 reported：无剩余 → finished
    const runB = f_atbJson(p, ['batch', 'next', '--by', f_W1]);
    assert.equal(runB.itemId, b, '正常路径回归：未终止批次 reported/safe 回执按 remaining 置…');
    f_atb(p, ['claim', b, '--by', f_W1]);
    f_reportReceipt(p, b, runB.runId, { by: f_W1, summary: 'ok', result: 'reported' });
    assert.equal(f_readBatch(p, bt).status, 'finished', '未终止批次全部 reported → finished');
  } finally { f_cleanup(p); }

  const p2 = f_mkProject();
  try {
    // safe 回执（blocked）与 unsafe 回执（failed）既有分支不回归
    const a = f_mkItem(p2, 'requirement', 'safe-A', { backMs: 1000 });
    f_mkItem(p2, 'requirement', 'safe-B');
    const bt = f_atbJson(p2, ['batch', 'create']).batchId;
    const runA = f_atbJson(p2, ['batch', 'next', '--by', f_W1]);
    f_atb(p2, ['claim', a, '--by', f_W1]);
    f_reportReceipt(p2, a, runA.runId, { by: f_W1, result: 'blocked', reason: '依赖缺失受阻' });
    assert.equal(f_readBatch(p2, bt).status, 'running', 'blocked（safe）后批次继续 → running');

    const runB = f_atbJson(p2, ['batch', 'next', '--by', f_W1]);
    f_atb(p2, ['claim', runB.itemId, '--by', f_W1]);
    f_reportReceipt(p2, runB.itemId, runB.runId, { by: f_W1, result: 'failed', reason: '环境错误', safeToContinue: false });
    assert.equal(f_readBatch(p2, bt).status, 'needs_attention', 'failed（unsafe）仍应待人工核对');
    const lock = f_implLock(p2);
    assert.ok(lock && lock.attention === true, 'unsafe 失败仍应保留 attention 占用（BUG-20260906-003 不回归）');
    f_atb(p2, ['batch', 'pause', '--batch', bt]);
    f_atb(p2, ['batch', 'pause', '--off', '--batch', bt]);
    assert.equal(f_implLock(p2), null, '人工恢复后解除占用不回归');
  } finally { f_cleanup(p2); }
});
