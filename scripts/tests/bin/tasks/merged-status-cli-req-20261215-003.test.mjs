// REQ-20261215-003 「已合入」成为独立状态（命令行黑盒：动作经 atb CLI 入口驱动——new / status /
// claim / report / list；账本以 runtime 数据文件直读为可观测面，不经进程内 import 直驱生产内部
// 接口）。覆盖 README 规格：SPEC-02（已合入是系统专属状态，命令置为已合入一律拒绝）、SPEC-03
//（已合入没有任何退回边）、SPEC-13（对已合入条目调用认领 / 上报拒绝并说明条目已合入）、
// SPEC-15（list --status 筛选支持已合入）、SPEC-06 的 atb 命令启动迁移面。装配在 litenvi 内存
// 世界：项目建在内存卷路径下（/mock/…），lite-fs 与 lite-child_process 门面由 f_mountWorld 逐例
// 显式 t_mock，atb 经内存卷里装好的命令由虚拟子进程异步执行（零真实 OS 进程、零真实磁盘写入）；
// 「已合入」现场按合回账本形状播种（runtime/commits/runs/<runId>/run.json，phase=committed，
// 只写初始条件），拒绝与迁移之后的状态变化全部由真实 atb 命令产生。
import assert from 'node:assert/strict';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';
import { i_installedAtbEnv } from '../../lib/installed-atb.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';

const f_REPO_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
// litenvi-node 自身源码目录：门面与虚拟命令实现须留在真实盘（与既有内存世界用例同口径）
const f_LITENVI_ROOT = path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-fs.mjs')));
// 虚拟 node 命令集：显式安装（导入不登记，mgr 不自动加载命令集）；幂等
t_installNodeCommands();
// 内存卷里的项目根计数：逐卷新建的项目互不串账
let f_projectSeq = 0;
const f_T0 = '2026-12-15T09:00:00.000Z';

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

// 私有：新建一个内存卷项目——项目根先在卷内建好（atb init 需要项目根存在），再经 CLI 入口初始化；
// 附一个真实形态的 git 仓库（dev 分支 + 基线提交），认领类命令的仓库前置与真实项目一致。
async function f_mkProject() {
  f_mountWorld();
  const root = path.join('/mock', 'atb-req-20261215-003', `p${++f_projectSeq}`);
  fs.mkdirSync(root, { recursive: true });
  await f_atb({ root, dataDir: path.join(root, 'agent-team-board') }, ['init']);
  fs.writeFileSync(path.join(root, '.gitignore'), 'agent-team-board/runtime/\n');
  const git = i_gitFace(root);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return { root, dataDir: path.join(root, 'agent-team-board'), git };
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

// 初始状态播种：把已计划条目写成指定形态。merged = true 时直接落「已合入」状态（系统专属状态的
// 现场只能按数据形状播种，只写初始条件）；同时带认领者、上报标记与认领锁（与上报后的现场一致，
// SPEC-05 要求这些上报信息在已合入后原样保留）。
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
// 提交清单），模拟该条目曾真实合回 dev；无账本即「未合入」现场。
function f_seedMergeLedger(p, id, title) {
  const runId = 'run-20261215-090000-cc';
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
    commits: [{ hash: 'c3d4e5f60718293a4b5c6d7e8f9012345678a1b2', subject: `feat: ${title} ${id}` }],
    autoForRun: null,
  }, null, 2) + '\n');
}

// 私有：用例收尾——卸载本例的虚拟子进程与内存卷（项目数据随卷丢弃，不触碰真实磁盘）
function f_cleanup() {
  liteChildProcess.t_unmock();
  fs.t_unmock();
}

/**
 * 场景：SPEC-02 已合入是系统专属状态——atb status <ID> merged 一律拒绝（与 accepted / planned /
 * done 仅限人工不同：已合入连人工终端也不能置），错误说明只有系统能置已合入。
 * 输入：一条已计划条目；人工终端执行 atb status <ID> merged。
 * 预期：命令失败（非 0 退出），错误说明已合入只能由系统在合回落账或存量迁移时自动置；
 * 条目保持已计划原状。
 * 单号：REQ-20261215-003。
 */
test('SPEC-02-02 终端拒绝把条目置为已合入', async function testCliRejectsMergedAsSystemOnlyStatus() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '已合入系统专属示例');

    // 输入：人工终端执行置为已合入
    const r = await f_atbFail(p, ['status', a, 'merged']);

    // 预期 1：命令失败（当前实现按「非法状态」拒绝，但文案没有说明已合入是系统专属，这里断言红灯）
    assert.notEqual(r.status, 0, `置为已合入应被拒绝：${r.stdout}${r.stderr}`);

    // 预期 2：错误文案说明已合入是系统专属状态（合回落账 / 存量迁移自动处置）
    const message = `${r.stdout}${r.stderr}`;
    assert.match(message, /已合入/, `拒绝文案应说明已合入：${message}`);
    assert.match(message, /系统|自动/, `拒绝文案应说明只有系统能置已合入：${message}`);

    // 预期 3：被拒后条目原状（独立观测：runtime 状态文件）
    assert.equal(f_statusOf(p, a).status, 'planned', '被拒后条目应保持已计划');
  } finally {
    f_cleanup();
  }
});

/**
 * 场景：SPEC-03 已合入没有任何退回边——已合入条目退回已计划 / 退回已接受都被拒绝，错误指引
 * 「取消合入」。
 * 输入：条目已合入（状态已合入 + 合回账本 phase=committed）；人工执行 atb status <ID> planned
 * 与 atb status <ID> accepted。
 * 预期：两个命令都失败（非 0 退出），错误说明条目已合入 dev、不能退回并指引「取消合入」；
 * 条目保持已合入原状（状态、上报标记、认领者、认领锁都不变——上报信息保留是 SPEC-05 口径）。
 * 单号：REQ-20261215-003。
 */
test('SPEC-03-01 终端拒绝已合入条目退回', async function testCliRejectsReturnForMergedStatusItem() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '已合入退回示例');
    f_seedStatus(p, a, 'merged');
    f_seedMergeLedger(p, a, '已合入退回示例');
    // 基线：已合入 + 合回留痕就绪
    const before = f_statusOf(p, a);
    assert.equal(before.status, 'merged', '基线：应为已合入');
    assert.ok(before.agentCompletedAt, '基线：应带上报标记（SPEC-05 上报信息保留）');

    // 输入：人工执行两个退回命令
    const rPlanned = await f_atbFail(p, ['status', a, 'planned']);
    const rAccepted = await f_atbFail(p, ['status', a, 'accepted']);

    // 预期 1：两个命令都失败（当前实现对 merged 形态按「非法流转」拒绝，但文案没有说明已合入
    // 与取消合入指引，这里断言红灯）
    assert.notEqual(rPlanned.status, 0, `已合入条目退回已计划应被拒绝：${rPlanned.stdout}${rPlanned.stderr}`);
    assert.notEqual(rAccepted.status, 0, `已合入条目退回已接受应被拒绝：${rAccepted.stdout}${rAccepted.stderr}`);

    // 预期 2：错误文案说明已合入并指引取消合入
    assert.match(`${rPlanned.stdout}${rPlanned.stderr}`, /已合入/, `退回已计划的错误应说明已合入：${rPlanned.stdout}${rPlanned.stderr}`);
    assert.match(`${rPlanned.stdout}${rPlanned.stderr}`, /取消合入/, `退回已计划的错误应指引取消合入：${rPlanned.stdout}${rPlanned.stderr}`);
    assert.match(`${rAccepted.stdout}${rAccepted.stderr}`, /已合入/, `退回已接受的错误应说明已合入：${rAccepted.stdout}${rAccepted.stderr}`);

    // 预期 3：被拒后条目原状（独立观测：runtime 状态文件与认领锁）
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'merged', '被拒后条目应保持已合入');
    assert.ok(st.agentCompletedAt, '被拒后上报标记应原样保留（SPEC-05）');
    assert.equal(st.owner, 'worker-a', '被拒后认领者应原样保留');
    assert.ok(fs.existsSync(f_claimLockFile(p, a)), '被拒后认领锁应原样保留');
  } finally {
    f_cleanup();
  }
});

/**
 * 场景：SPEC-13 对已合入条目调用认领与上报命令被拒绝，并说明「条目已合入」。
 * 输入：条目已合入（状态已合入 + 合回账本）；Agent 侧执行 atb claim 与 atb report。
 * 预期：两个命令都失败（非 0 退出），错误说明条目已合入；条目状态与上报信息零变化。
 * 单号：REQ-20261215-003。
 */
test('SPEC-13-02 终端拒绝认领与上报已合入条目', async function testCliRejectsClaimAndReportForMergedItem() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '已合入认领上报示例');
    f_seedStatus(p, a, 'merged');
    f_seedMergeLedger(p, a, '已合入认领上报示例');

    // 输入：先认领、再上报（都应被拒）
    const rClaim = await f_atbFail(p, ['claim', a, '--by', 'worker-b']);
    const rReport = await f_atbFail(p, ['report', a, '--summary', '重复上报', '--by', 'worker-b']);

    // 预期 1：认领被拒（当前实现放行认领并去建工作区，这里断言红灯）
    assert.notEqual(rClaim.status, 0, `已合入条目的认领应被拒绝：${rClaim.stdout}${rClaim.stderr}`);
    assert.match(`${rClaim.stdout}${rClaim.stderr}`, /已合入/, `认领拒绝应说明条目已合入：${rClaim.stdout}${rClaim.stderr}`);

    // 预期 2：上报被拒且文案说明已合入
    assert.notEqual(rReport.status, 0, `已合入条目的上报应被拒绝：${rReport.stdout}${rReport.stderr}`);
    assert.match(`${rReport.stdout}${rReport.stderr}`, /已合入/, `上报拒绝应说明条目已合入：${rReport.stdout}${rReport.stderr}`);

    // 预期 3：条目原状（独立观测：runtime 状态文件——认领者与上报信息不被改写）
    const st = f_statusOf(p, a);
    assert.equal(st.status, 'merged', '被拒后条目应保持已合入');
    assert.equal(st.owner, 'worker-a', '被拒后认领者不应被改写');
    assert.equal(st.agentCompletedAt, f_T0, '被拒后上报标记应原样保留（SPEC-05）');
  } finally {
    f_cleanup();
  }
});

/**
 * 场景：SPEC-15 atb list 与 --status 筛选支持已合入；计数行按新状态统计。
 * 输入：看板两条条目——甲已合入（状态已合入 + 合回账本）、乙开发中未上报；执行
 * atb list --status merged --json 与 atb list。
 * 预期：--status merged 筛选成功且只含甲；普通列表的计数行出现 merged 维度；atb show 如实显示
 * 甲的状态与历史。
 * 单号：REQ-20261215-003。
 */
test('SPEC-15-01 list 筛选与计数支持已合入', async function testListFiltersMergedStatus() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '已合入列表示例');
    const b = await f_mkPlannedItem(p, '开发中列表示例');
    f_seedStatus(p, a, 'merged');
    f_seedMergeLedger(p, a, '已合入列表示例');
    f_seedStatus(p, b, 'in-progress');

    // 输入：--status merged 筛选（JSON 输出）
    const r = await f_atbFail(p, ['list', '--status', 'merged', '--json']);
    // 预期 1：筛选成功且只含已合入条目（当前实现 --status merged 直接报「非法」，这里断言红灯）
    assert.equal(r.status, 0, `--status merged 筛选应可用：${r.stdout}${r.stderr}`);
    const listed = JSON.parse(r.stdout);
    assert.equal(listed.count, 1, `已合入筛选应只命中一条：${r.stdout}`);
    assert.equal(listed.items[0].id, a, '已合入筛选应命中已合入条目');

    // 输入：普通列表（计数行）
    const rAll = await f_atb(p, ['list']);
    // 预期 2：计数行出现 merged 维度（当前实现的状态词表没有 merged，这里断言红灯）
    assert.match(rAll.stdout, /merged 1/, `计数行应出现 merged 维度：${rAll.stdout}`);

    // 预期 3：atb show 如实显示已合入状态
    const shown = await f_atb(p, ['show', a, '--json']);
    const detail = JSON.parse(shown.stdout);
    assert.equal(detail.status, 'merged', 'show 应如实返回已合入状态');
  } finally {
    f_cleanup();
  }
});

/**
 * 场景：SPEC-06 的命令启动迁移面——「开发中 + 已上报 + 合回账本有已提交记录」的存量条目在 atb
 * 命令启动时自动迁移为已合入并留痕「存量迁移：已合入」；重复执行不重复留痕；合回账本读不到的
 * 条目（开发中已上报但无账本）保持开发中。
 * 输入：两条开发中已上报条目——甲带合回账本、乙无账本（隔离对照）；连续执行两次 atb list。
 * 预期：第一次命令后甲为 merged 且历史恰有一条存量迁移留痕，乙保持 in-progress；第二次命令后
 * 甲的迁移留痕不增加。
 * 单号：REQ-20261215-003。
 */
test('SPEC-06-02 命令启动迁移存量已合入条目且幂等', async function testStartupMigratesLegacyMergedItemIdempotently() {
  const p = await f_mkProject();
  try {
    const a = await f_mkPlannedItem(p, '存量迁移示例');
    const b = await f_mkPlannedItem(p, '未合入对照示例');
    f_seedStatus(p, a, 'in-progress');
    f_seedStatus(p, b, 'in-progress');
    f_seedMergeLedger(p, a, '存量迁移示例');
    const f_historyNotesOf = (id) => (f_statusOf(p, id).history || []).map((entry) => String(entry.note || ''));

    // 输入：第一次 atb 命令（启动即迁移）
    await f_atb(p, ['list']);

    // 预期 1：甲迁为已合入并恰留一条存量迁移痕迹（行为未实现时这里断言红灯：仍为开发中）
    const stA = f_statusOf(p, a);
    assert.equal(stA.status, 'merged', `存量已合入条目应被迁移为已合入：${JSON.stringify(stA)}`);
    const migrationNotes = f_historyNotesOf(a).filter((note) => note.includes('存量迁移'));
    assert.equal(migrationNotes.length, 1, `迁移应恰留一条留痕：${JSON.stringify(f_historyNotesOf(a))}`);

    // 预期 2：无合回账本的对照条目保持开发中（隔离不变量）
    assert.equal(f_statusOf(p, b).status, 'in-progress', '无合回账本的条目不得被迁移');

    // 预期 3：上报信息原样保留（SPEC-05 同口径）
    assert.equal(stA.agentCompletedAt, f_T0, '迁移后上报标记应原样保留（SPEC-05）');
    assert.ok(stA.lastReport, '迁移后上报摘要应原样保留（SPEC-05）');

    // 输入：第二次 atb 命令（幂等）
    await f_atb(p, ['list']);
    // 预期 4：重复启动不重复留痕
    assert.equal(f_historyNotesOf(a).filter((note) => note.includes('存量迁移')).length, 1, '重复启动不得重复留痕');
  } finally {
    f_cleanup();
  }
});
