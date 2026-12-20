// BUG-20261217-010 atb return-analysis 交回分析后，条目名下过时的「待人工确认提交」挂起
// 记录应当随之一并作废，重新排队后认领与派发不再被旧挂起拦截（修复前只能人工到看板点
// 「解除挂起」才能继续）。
//（命令行黑盒：全部动作经 atb CLI 入口驱动——new / status / claim / return-analysis /
// loop next；装配沿用 BUG-20261128-006 的 bin/tasks 口径：litenvi 内存世界（REQ-20261130-004
// 迁入）里项目建在内存卷路径下（/mock/…），lite-fs 与 lite-child_process 门面由 f_mountWorld
// 逐例显式 t_mock，atb 经内存卷里 npm install -g 装好的命令由虚拟子进程异步执行（零真实
// OS 进程、零真实磁盘写入）；播种与账本观测同经 lite-fs 门面读写内存卷，runtime 数据文件
// 直读为独立观测面。f_cleanup 在用例 finally 里卸载两处门面。）
// 初始挂起现场按运行时账本形状直接播种（只写初始条件）：kind=develop、state=waiting 的
// 确认记录（自动提交失败，保留失败原因与原始错误），按现行流程播种、不带升级前才有的
// 项目实施占用挂起标记（REQ-20261129-001 起挂起只暂停该条目自身）；「交回分析」之后的
// 账本变化全部由真实 `atb return-analysis` 命令产生。作废落账失败场景用 lite-fs 的
// t_inject 对确认账本的原子落盘注入 EACCES：litenvi 的 renameSync 故障守卫只匹配改名源路径，
// 而原子写先落 confirms.json.<pid>.<时间戳>.tmp 临时文件再改名，matches 须按含 confirms.json 的
// tmp 源路径命中（endsWith('confirms.json') 永不命中，BUG-20261217-010 交回分析修订）；注入在断言前移除。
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
function f_statusOf(p, id) {
  return f_readJson(path.join(p.dataDir, 'runtime', 'status', `${id}.json`));
}

// 播种「待人工确认提交」现场：kind=develop、state=waiting 的确认记录（收口自动提交失败，
// 保留失败原因短句与原始错误原文），与真实收口落账产生的记录同形状。
function f_seedCommitConfirm(p, id) {
  const dir = path.join(p.dataDir, 'runtime', 'confirms');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'confirms.json');
  const ledger = fs.existsSync(file) ? f_readJson(file) : { version: 1, items: {}, archived: {} };
  ledger.items[id] = {
    state: 'waiting', round: 1, kind: 'develop', blockType: 'commit', itemId: id,
    title: `挂起条目 ${id}`, runId: `run-${id}`, batchId: null, owner: 'worker-a',
    declaredAt: '2026-12-16T22:00:00.000Z', declaredBy: 'auto-commit',
    reason: '自动提交失败：同步 dev 冲突，收口提交被拒', legacy: false, projectRoot: p.root,
    fingerprint: { version: 1, files: {} }, committedGroups: [], pendingManual: [], heldGroups: null,
    error: { summary: '同步 dev 冲突，收口提交被拒', full: 'error: merge dev 冲突：scripts/lib/core.mjs，请人工核对差异' },
    supplement: null, verify: null, keepNote: null, resolvedAt: null,
    events: [{ at: '2026-12-16T22:00:00.000Z', kind: 'declared', by: 'auto-commit', note: '自动提交失败：同步 dev 冲突' }],
  };
  fs.writeFileSync(file, JSON.stringify(ledger, null, 2) + '\n');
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

// 私有：新建一个内存卷项目——项目根先在卷内建好（atb init 需要项目根存在），再经 CLI 入口初始化；
// 开发并发度固定为 1（缺省为 3，REQ-20261212-001）：本文件验证派发与认领的拦截口径，
// 固定串行后断言不随缺省并发值变化。
function f_pinDevConcurrency(p) {
  const dir = path.join(p.dataDir, 'runtime', 'dispatch');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
}

async function f_mkProject() {
  f_mountWorld();
  const root = path.join('/mock', 'atb-bug-20261217-010', `p${++f_projectSeq}`);
  fs.mkdirSync(root, { recursive: true });
  await f_atb({ root }, ['init']);
  const project = { root, dataDir: path.join(root, 'agent-team-board') };
  f_pinDevConcurrency(project);
  return project;
}

// 建条目并一路人工置为已计划（与看板「接受 → 移入计划」等价）
async function f_mkPlannedItem(p, title) {
  const r = await f_atb(p, ['new', 'bug', title, '--desc', 'x']);
  const id = /([A-Z]+-\d{8}-\d{3,})/.exec(r.stdout)?.[1];
  assert.ok(id, `条目创建应回显单号：${r.stdout}${r.stderr}`);
  await f_atb(p, ['status', id, 'accepted', '--by', f_HUMAN]);
  await f_atb(p, ['status', id, 'planned', '--by', f_HUMAN]);
  return id;
}

// 让已计划条目进入开发中（认领者 worker-a），再播种其提交挂起现场
async function f_mkSuspendedItem(p, title) {
  const id = await f_mkPlannedItem(p, title);
  await f_atb(p, ['claim', id, '--by', 'worker-a']);
  f_seedCommitConfirm(p, id);
  return id;
}

// 私有：用例收尾——卸载本例的虚拟子进程与内存卷（项目数据随卷丢弃，不触碰真实磁盘）
function f_cleanup() {
  liteChildProcess.t_unmock();
  fs.t_unmock();
}

/**
 * 场景：EXPECT-01 交回分析时一并作废该条目过时的提交挂起并保留失败现场。
 * 输入：条目 A 处于开发中且带「待人工确认提交」挂起（自动提交失败：同步 dev 冲突）；
 * 认领者执行 atb return-analysis A 交回分析。
 * 预期：交回分析成功，A 退回已接受并清空认领（既有行为不变）；确认记录转 cancelled、
 * 事件留痕含 cancelled；挂起原因与自动提交失败原文原样保留（历史可回查）。
 * 单号：BUG-20261217-010（EXPECT-01）。 */
test('SC-01 交回分析作废提交挂起并保留失败现场', async function test_SC_01_交回分析作废提交挂起并保留失败现场() {
  // 输入：条目 A 处于开发中且带「待人工确认提交」挂起
  const p = await f_mkProject();
  try {
    const a = await f_mkSuspendedItem(p, '挂起后交回分析');
    // 基线：挂起现场就绪（记录 waiting、条目开发中带认领者）
    assert.equal(f_confirmOf(p, a).state, 'waiting', '交回分析前确认记录应为 waiting');
    assert.equal(f_statusOf(p, a).status, 'in-progress', '交回分析前条目应处于开发中');

    // 输入：认领者交回分析
    await f_atb(p, ['return-analysis', a, '--reason', 'SC-02 的输入排序与预期冲突：用例先派 B 却断言先派 A，请复核修订', '--by', 'worker-a']);

    // 预期 1：条目退回已接受并清空认领（既有行为不得改变）
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'accepted', `交回分析后条目应为已接受：${st.status}`);
    assert.equal(st.owner, null, '交回分析后认领者应清空');

    // 预期 2：过时的提交挂起随交回分析作废且留痕（独立观测：确认账本）
    const rec = f_confirmOf(p, a);
    assert.ok(rec, '交回分析后确认记录应仍存在（保留历史，不删除）');
    assert.equal(rec.state, 'cancelled', `交回分析后确认记录应作废：${rec.state}`);
    assert.ok((rec.events || []).some((e) => e.kind === 'cancelled'), `作废事件应留痕：${JSON.stringify((rec.events || []).map((e) => e.kind))}`);

    // 预期 3：失败现场原样保留（挂起原因与自动提交失败原文都不得丢失）
    assert.equal(rec.reason, '自动提交失败：同步 dev 冲突，收口提交被拒', '作废后挂起原因应保留');
    assert.equal(rec.error?.full, 'error: merge dev 冲突：scripts/lib/core.mjs，请人工核对差异', '作废后自动提交失败原文应保留');
  } finally {
    f_cleanup();
  }
});

/**
 * 场景：EXPECT-02 挂起随交回分析作废后，条目重新排队（人工移入计划）即可被派发与认领，
 * 不再要求人工先「解除挂起」，且认领不复活已作废的记录。
 * 输入：条目 A 带提交挂起 → 交回分析（挂起随之作废）→ 人工移入计划 → loop next 派发、claim 认领。
 * 预期：loop next 能领到 A；claim A 成功进入开发中；确认记录保持 cancelled 不被重新打开。
 * 单号：BUG-20261217-010（EXPECT-02）。 */
test('SC-02 交回分析后重新排队派发与认领不再被旧挂起拦截', async function test_SC_02_交回分析后重新排队派发与认领不再被旧挂起拦截() {
  // 输入：条目 A 带提交挂起，先交回分析（挂起随之作废），再人工移入计划
  const p = await f_mkProject();
  try {
    const a = await f_mkSuspendedItem(p, '交回分析后重新排队');
    await f_atb(p, ['return-analysis', a, '--reason', 'SC-03 的前置数据形状与真实工具输出不符，请复核修订', '--by', 'worker-a']);
    assert.equal(f_confirmOf(p, a).state, 'cancelled', '前置：挂起应已随交回分析作废');
    await f_atb(p, ['status', a, 'planned', '--by', f_HUMAN]);

    // 预期 1：派发通道恢复——loop next 能领到重新排队的 A（修复前被 waiting 记录剔除出候选）
    const next = await f_atbJson(p, ['loop', 'next', '--by', 'worker-b']);
    assert.equal(next.itemId, a, `重新排队的 A 应能被派发：${JSON.stringify(next)}`);

    // 预期 2：认领通道恢复——claim A 成功进入开发中（修复前被「待人工确认提交」守卫拒绝）
    await f_atb(p, ['claim', a, '--by', 'worker-b']);
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'in-progress', `认领 A 应成功进入开发中：${st.status}`);
    assert.equal(st.owner, 'worker-b', `认领后认领者应为 worker-b：${st.owner}`);

    // 预期 3：认领不复活已作废的记录
    assert.equal(f_confirmOf(p, a).state, 'cancelled', '认领后确认记录应保持 cancelled，不得复活');
  } finally {
    f_cleanup();
  }
});

/**
 * 场景：EXPECT-01 异常流程：作废落账失败时交回分析整体不生效（fail-fast，无半截状态），
 * 故障解除后重试同一命令成功。
 * 输入：条目 A 处于开发中且带提交挂起；注入确认账本原子落盘失败（renameSync 守卫按
 * 源路径命中原子写 tmp 文件——路径含 confirms.json——报 EACCES）后执行 atb return-analysis A，
 * 再移除故障重试同一命令。
 * 预期：故障注入时命令非零退出且报错点名「作废失败」，A 保持开发中带原认领者、挂起记录
 * 原样 waiting；移除故障后重试成功，记录转 cancelled、条目退回已接受。
 * 单号：BUG-20261217-010（EXPECT-01 异常流程）。 */
test('SC-03 作废落账失败交回分析不生效解除故障后重试成功', async function test_SC_03_作废落账失败交回分析不生效解除故障后重试成功() {
  // 输入：条目 A 处于开发中且带提交挂起
  const p = await f_mkProject();
  try {
    const a = await f_mkSuspendedItem(p, '作废失败时交回分析');
    const reason = 'SC-04 的断言与规格冲突：预期应为 cancelled 而非 waiting，请复核修订';

    // 输入：注入确认账本写入失败后交回分析（断言前在 finally 移除注入，不污染后续步骤）。
    // litenvi 的 renameSync 故障守卫只匹配改名源路径：原子写先落
    // confirms.json.<pid>.<时间戳>.tmp 再改名，matches 按源路径含 confirms.json 命中 tmp 文件。
    const removeFault = fs.t_inject({ op: 'renameSync', code: 'EACCES', matches: (target) => String(target).includes('confirms.json') });
    let failed;
    try {
      failed = await f_atbRaw(p, ['return-analysis', a, '--reason', reason, '--by', 'worker-a']);
    } finally {
      removeFault();
    }

    // 预期 1：交回分析失败退出，报错点名「待人工确认提交记录作废失败」
    assert.notEqual(failed.status, 0, `作废落账失败时交回分析应非零退出：${failed.stdout}${failed.stderr}`);
    assert.match(failed.stderr, /作废失败/, `报错应点名作废失败：${failed.stderr}`);

    // 预期 2：无半截状态——条目保持开发中带原认领者
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'in-progress', `作废失败时条目应保持开发中：${st.status}`);
    assert.equal(st.owner, 'worker-a', `作废失败时不应清空认领者：${st.owner}`);

    // 预期 3：挂起记录原样保留（未被误作废）
    assert.equal(f_confirmOf(p, a).state, 'waiting', `作废失败时挂起记录应保持 waiting：${JSON.stringify(f_confirmOf(p, a))}`);

    // 预期 4：恢复路径可用——移除故障后重试同一命令成功（幂等作废、条目退回）
    await f_atb(p, ['return-analysis', a, '--reason', reason, '--by', 'worker-a']);
    assert.equal(f_confirmOf(p, a).state, 'cancelled', `故障解除后重试应作废挂起：${JSON.stringify(f_confirmOf(p, a))}`);
    assert.equal(f_statusOf(p, a).status, 'accepted', `故障解除后重试应退回已接受：${f_statusOf(p, a).status}`);
  } finally {
    f_cleanup();
  }
});
