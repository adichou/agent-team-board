#!/usr/bin/env node
// BUG-20261101-002 撤单重排后重新认领：首轮遗留改动对收口与确认补交双通道不可见 —— 回归与覆盖率自证。
// 用法：node scripts/tests/to-do/lineage-bug-20261101-002.test.mjs
// 覆盖（条目 README 期望行为 / test-cases.md 用例矩阵）：
//   · L 组 撤单重排遗留识别：batch 重派（SC-LIN-01）/ manual 再认领（SC-LIN-02）两条入口，
//     遗留路径进 pendingManual 挂起 + 确认候选 uncertain 可见（SC-LIN-03）+ 确认补交入库与
//     幂等（SC-LIN-03/04）+ reported 周期边界（SC-LIN-05）；
//   · R 组 回归红线：无关预存脏不卷入 / 根第一层文档忽略 / 他条目 excluded（SC-LIN-06 等）；
//   · F 组 autoCommitForRun / confirmScopeForRun 既有分支矩阵（非 git / 旧快照 / 状态不可读 /
//     无改动 / 板级与重命名 / 暂扣 / 忽略根文档 / 提交失败 / 外层异常）；
//   · EV 组 覆盖率套件内自证：子进程经 selfverify-hook 插桩 scripts/lib/git-flow.mjs，断言
//     变更函数全部执行、分支 100%、执行源码与磁盘 SHA-256 一致（REQ-20261021-011）。

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { test } from 'node:test';

const CHILD = process.env.ATB_LINEAGE_CHILD === '1';
const targetFile = fileURLToPath(new URL('../../lib/git-flow.mjs', import.meta.url));
const coreFile = fileURLToPath(new URL('../../lib/core.mjs', import.meta.url));
const confirmStoreFile = fileURLToPath(new URL('../../lib/confirm-store.mjs', import.meta.url));

if (CHILD) {
  // 自证装配：先设插桩目标再注册钩子，最后动态导入（模块缓存才会走插桩副本）。
  process.env.ATB_SELFVERIFY_TARGET = targetFile;
  const { register } = await import('node:module');
  register(new URL('../lib/selfverify-hook.mjs', import.meta.url));
}

const gitFlow = await import(pathToFileURL(targetFile).href);
const core = await import(pathToFileURL(coreFile).href);
const confirmStore = await import(pathToFileURL(confirmStoreFile).href);

if (!CHILD) {
  // 父进程只负责以子进程重入执行整套用例（钩子仅子进程登记，父进程不得装载插桩副本）。
  const child = spawnSync(process.execPath, [fileURLToPath(import.meta.url)], {
    env: { ...process.env, ATB_LINEAGE_CHILD: '1' },
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    timeout: 150_000,
  });
  process.stdout.write(child.stdout || '');
  process.stderr.write(child.stderr || '');
  assert.ifError(child.error, '撤单重排遗留套件子进程应正常结束');
  assert.equal(child.status, 0, `撤单重排遗留套件子进程应 exit 0，实得 ${child.status}（详见上方输出）`);
} else {

  // ---------- 夹具 ----------

  const git = (proj, args) => {
    const r = spawnSync('git', args, { cwd: proj, encoding: 'utf8' });
    assert.equal(r.status, 0, `git ${args.join(' ')} 失败：${r.stderr || r.stdout}`);
    return String(r.stdout || '');
  };
  const gitStatus = (proj) => git(proj, ['status', '--porcelain', '-uall']);

  function mkRepo() {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-lin-20261101-002-')));
    const proj = path.join(root, 'proj');
    fs.mkdirSync(proj);
    git(proj, ['init', '-q', '-b', 'main']);
    git(proj, ['config', 'user.email', 't@example.com']);
    git(proj, ['config', 'user.name', 't']);
    core.initData(proj); // 建板 + dev 分支（runtime/ 已被根 .gitignore 忽略）
    fs.mkdirSync(path.join(proj, 'src'), { recursive: true });
    fs.mkdirSync(path.join(proj, 'scripts', 'tests'), { recursive: true });
    fs.writeFileSync(path.join(proj, 'src', 'app.js'), 'export const v = 1;\n');
    fs.writeFileSync(path.join(proj, 'src', 'second.js'), 'export const s = 1;\n');
    fs.writeFileSync(path.join(proj, 'scripts', 'tests', 'old.test.mjs'), '// old\n');
    fs.writeFileSync(path.join(proj, 'agent-team-board', 'data', 'shared.md'), '# shared\n');
    git(proj, ['add', '-A']);
    git(proj, ['commit', '-q', '-m', 'init']);
    return { proj, dataDir: core.dataDirFrom(proj) };
  }

  const mkItem = (dataDir, title = '撤单重排遗留', type = 'requirement') =>
    core.createItem(dataDir, { type, title, by: 'human' }).id;
  const itemFile = (dataDir, id, name) =>
    path.join(dataDir, 'data', id.startsWith('REQ') ? 'requirements' : 'bugs', id, name);
  const statusFile = (dataDir, id) => path.join(dataDir, 'runtime', 'status', `${id}.json`);
  const lineageFile = (dataDir, id) => path.join(dataDir, 'runtime', 'dispatch', 'lineage', `${id}.json`);

  function writeBatchRun(dataDir, { runId, itemId, phase = 'failed', snapshot, createdAt, batchId = 'batch-x' }) {
    const dir = path.join(dataDir, 'runtime', 'dispatch', 'runs', runId);
    fs.mkdirSync(dir, { recursive: true });
    const run = {
      runId, batchId, itemId, owner: 'w', executor: 'zcode',
      createdAt, startedAt: null, finishedAt: null,
      phase, reason: null, reportRef: null, treeSnapshot: snapshot,
    };
    fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify(run));
    return run;
  }

  const manualRunFile = (dataDir, id) =>
    path.join(dataDir, 'runtime', 'dispatch', 'runs', `manual-${id}`, 'run.json');
  function markManualPhase(dataDir, id, phase) {
    const rec = JSON.parse(fs.readFileSync(manualRunFile(dataDir, id), 'utf8'));
    rec.phase = phase;
    fs.writeFileSync(manualRunFile(dataDir, id), JSON.stringify(rec));
    return rec;
  }

  // SC-LIN-01/03/04 共用现场：第 1 轮 batch run 未 report 即撤单，第 2 轮 batch 预留。
  function lineageFixture({ round2Doc = true } = {}) {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    fs.writeFileSync(path.join(proj, 'unrelated-dirty.txt'), 'pre\n'); // 预存无关脏（第 1 轮预留前已存在）
    fs.writeFileSync(path.join(proj, 'ROOTNOTE.md'), '# root\n'); // 根第一层文档
    const s1 = gitFlow.workingTreeSnapshot(proj); // 第 1 轮预留快照
    // 第 1 轮开发产出（未 report 即撤单）
    fs.writeFileSync(path.join(proj, 'src', 'app.js'), 'export const v = 2;\n');
    fs.writeFileSync(path.join(proj, 'scripts', 'tests', 'new-guard.test.mjs'), '// new\n');
    fs.rmSync(path.join(proj, 'scripts', 'tests', 'old.test.mjs'));
    writeBatchRun(dataDir, { runId: 'run-20990101-001', itemId: id, phase: 'failed', snapshot: s1, createdAt: '2099-01-01T00:00:01.000Z' });
    const s2 = gitFlow.workingTreeSnapshot(proj); // 撤单后第 2 轮预留快照（遗留已吸入基线）
    if (round2Doc) fs.appendFileSync(itemFile(dataDir, id, 'README.md'), '\nround2 doc\n');
    const run2 = writeBatchRun(dataDir, { runId: 'run-20990101-002', itemId: id, phase: 'started', snapshot: s2, createdAt: '2099-01-01T00:00:02.000Z' });
    return { proj, dataDir, id, run2 };
  }

  const LEFTOVERS = ['scripts/tests/new-guard.test.mjs', 'scripts/tests/old.test.mjs', 'src/app.js'];

  // ---------- L 组：撤单重排遗留识别 ----------

  /**
   * 场景：batch 重派最小复现——上一轮未 report 即撤单，重新预留后收口。
   * 输入：修改 / 新增 / 删除三类遗留 + 预存无关脏 + 根文档；第 2 轮仅改条目文档。
   * 预期：pendingManual 含全部遗留、暂扣本轮 test/业务、doc 照常提交、判定不完整挂起、不再静默误报。
   * 单号：BUG-20261101-002
   */
  test('SC-LIN-01 batch 重派：遗留修改/新增/删除挂 pendingManual，doc 照常提交，不再静默误报 committed', () => {
    const { proj, dataDir, id, run2 } = lineageFixture();
    const res = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run: run2 });
    assert.equal(res.status, 'committed', 'doc 组提交后应为 committed（携带 pendingManual，不静默）');
    for (const p of LEFTOVERS) assert.ok(res.pendingManual.includes(p), `遗留 ${p} 应挂待人工`);
    assert.ok(!res.pendingManual.includes('unrelated-dirty.txt'), '预存无关脏不得卷入');
    assert.ok(res.ignoredDocs.includes('ROOTNOTE.md'), '根第一层文档仍走 ignoredDocs');
    assert.ok(res.heldGroups, '存在待人工路径时应暂扣本轮 test/业务组');
    assert.equal(res.commits.length, 1);
    assert.match(res.commits[0].subject, new RegExp(`^doc: .+ ${id}$`));
    assert.ok(confirmStore.commitIncompleteReason(res), '提交不完整应判定挂起（REQ-20260914-001）');
    assert.match(gitStatus(proj), /new-guard\.test\.mjs/, '遗留仍留工作区待确认补交');
  });

  /**
   * 场景：manual 再认领——上一轮 manual run 终态未 report 被覆写。
   * 输入：认领→改动→failed→撤单→再认领。
   * 预期：覆写前归档上一周期预留快照；收口遗留挂 pendingManual；reserved 同周期重复认领幂等不重复归档。
   * 单号：BUG-20261101-002
   */
  test('SC-LIN-02 manual 再认领：覆写归档上一周期快照，遗留挂 pendingManual；reserved 幂等不覆写', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    core.setStatus(dataDir, id, 'accepted', { by: 'human' });
    core.setStatus(dataDir, id, 'planned', { by: 'human' });
    core.claim(dataDir, id, 'w1'); // 第 1 轮认领快照（BUG-20260915-007 同构）
    fs.writeFileSync(path.join(proj, 'src', 'app.js'), 'export const v = 9;\n'); // 第 1 轮产出
    markManualPhase(dataDir, id, 'failed'); // 监护终态，未 report
    core.setStatus(dataDir, id, 'planned', { by: 'human' }); // 撤单重排（REQ-20260927-003）
    core.claim(dataDir, id, 'w2'); // 重新认领：覆写前归档
    const ledger = JSON.parse(fs.readFileSync(lineageFile(dataDir, id), 'utf8'));
    assert.equal(ledger.cycles.length, 1);
    assert.equal(ledger.cycles[0].phase, 'failed');
    assert.equal(ledger.cycles[0].snapshot.entries['src/app.js'], undefined, '归档的是第 1 轮预留（改动前）快照');
    fs.appendFileSync(itemFile(dataDir, id, 'README.md'), '\nr2\n'); // 第 2 轮仅改条目文档
    const res = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run: gitFlow.readManualRun(dataDir, id) });
    assert.ok(res.pendingManual.includes('src/app.js'), '遗留应挂待人工（经归档基线识别）');
    // reserved 幂等（BUG-20260915-007 不回退）：同周期重复认领保留最早快照、不重复归档
    core.claim(dataDir, id, 'w2');
    const ledger2 = JSON.parse(fs.readFileSync(lineageFile(dataDir, id), 'utf8'));
    assert.equal(ledger2.cycles.length, 1, 'reserved 周期重复认领不得重复归档');
  });

  /**
   * 场景：确认候选与补交——SC-LIN-01 现场的 confirmScopeForRun / supplementCommitForRun。
   * 输入：遗留 + include 显式计入。
   * 预期：遗留入 uncertain（why 注明撤单重排）、条目目录入 attributed；补交 fix 组入库后遗留退出脏集合；重复补交幂等。
   * 单号：BUG-20261101-002
   */
  test('SC-LIN-03 确认候选与补交：遗留入 uncertain 可见，计入后整文件入库，重复补交幂等', () => {
    const { proj, dataDir, id, run2 } = lineageFixture();
    const scope = gitFlow.confirmScopeForRun({ dataDir, projectRoot: proj, run: run2 });
    assert.ok(scope, '应能扫描候选');
    const uncertainPaths = scope.uncertain.map((x) => x.path);
    for (const p of LEFTOVERS) {
      assert.ok(uncertainPaths.includes(p), `遗留 ${p} 应出现在归属待确认候选`);
      assert.match(scope.uncertain.find((x) => x.path === p).why, /撤单重排/, '候选 why 应注明撤单重排遗留');
    }
    assert.ok(!uncertainPaths.includes('unrelated-dirty.txt'), '预存无关脏不进候选');
    assert.ok(scope.attributed.some((x) => x.path.endsWith(`${id}/README.md`)), '本单条目文档应入本单可归属');
    // 授权补交：计入全部遗留
    const sup = gitFlow.supplementCommitForRun({ dataDir, projectRoot: proj, run: run2, include: [...LEFTOVERS] });
    assert.equal(sup.status, 'committed');
    assert.ok(sup.commits.some((c) => c.subject === `fix: 人工确认补交 ${id}`), '补交主题形如 fix: 人工确认补交 <单号>');
    assert.ok(sup.commits.some((c) => c.subject.startsWith('doc: ')), '条目文档随 doc 组补交');
    const after = gitFlow.confirmScopeForRun({ dataDir, projectRoot: proj, run: run2 });
    assert.ok(!after.uncertain.some((x) => x.path === 'src/app.js'), '入库后遗留应退出候选');
    // 幂等：重复补交无可归因
    const sup2 = gitFlow.supplementCommitForRun({ dataDir, projectRoot: proj, run: run2, include: [...LEFTOVERS] });
    assert.equal(sup2.status, 'skipped');
  });

  /**
   * 场景：幂等与重试——遗留全部入库后重跑收口应幂等跳过；git 历史已含单号但遗留仍脏时不得跳过。
   * 输入：补交完成后的收口重放 / 含单号历史提交 + 仍脏遗留。
   * 预期：前者幂等跳过；后者继续归因挂起待人工。
   * 单号：BUG-20261101-002
   */
  test('SC-LIN-04 幂等：入库后重跑幂等跳过；历史含单号但遗留仍脏不按完整跳过', () => {
    const { proj, dataDir, run2 } = lineageFixture();
    // 先按 SC-LIN-01 收口（doc 提交 + 挂起），再人工补交遗留（等价确认闭环完成）
    gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run: run2 });
    gitFlow.supplementCommitForRun({ dataDir, projectRoot: proj, run: run2, include: [...LEFTOVERS] });
    const again = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run: run2 });
    assert.equal(again.status, 'skipped');
    assert.match(again.reason, /幂等跳过/, '全部入库后应幂等跳过');

    // 反向：历史已含单号，但遗留仍在工作区——不得判完整
    const f2 = lineageFixture({ round2Doc: false });
    git(f2.proj, ['commit', '-q', '--allow-empty', '-m', `fix: seed ${f2.id}`]);
    const res = gitFlow.autoCommitForRun({ dataDir: f2.dataDir, projectRoot: f2.proj, run: f2.run2 });
    assert.ok(res.pendingManual.includes('src/app.js'), '遗留仍脏时应继续归因挂起，不得按历史含单号跳过');
  });

  /**
   * 场景：周期边界——链回溯止于最近一次 reported run；manual 覆写 reported 周期清空遗留账本。
   * 输入：reported→failed→当前 三段 run 记录 / manual reported 覆写。
   * 预期：基线取 reported 之后的未收口快照；账本被清理不再产生候选。
   * 单号：BUG-20261101-002
   */
  test('SC-LIN-05 周期边界：链止于最近 reported；manual 覆写 reported 周期清账', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    fs.writeFileSync(path.join(proj, 'junk-x.txt'), 'x\n');
    const s1 = gitFlow.workingTreeSnapshot(proj);
    writeBatchRun(dataDir, { runId: 'run-20990101-001', itemId: id, phase: 'reported', snapshot: s1, createdAt: '2099-01-01T00:00:01.000Z' });
    fs.writeFileSync(path.join(proj, 'junk-y.txt'), 'y\n');
    const s2 = gitFlow.workingTreeSnapshot(proj);
    writeBatchRun(dataDir, { runId: 'run-20990101-002', itemId: id, phase: 'failed', snapshot: s2, createdAt: '2099-01-01T00:00:02.000Z' });
    fs.writeFileSync(path.join(proj, 'junk-z.txt'), 'z\n'); // 未收口链窗口内产出、收口前未再动
    const s3 = gitFlow.workingTreeSnapshot(proj);
    const run3 = writeBatchRun(dataDir, { runId: 'run-20990101-003', itemId: id, phase: 'started', snapshot: s3, createdAt: '2099-01-01T00:00:03.000Z' });
    const res = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run: run3 });
    assert.ok(res.pendingManual.includes('junk-z.txt'), '未收口链内（reported 之后）遗留应挂待人工');
    assert.ok(!res.pendingManual.includes('junk-x.txt'), 'reported 周期之前的脏不卷入');
    assert.ok(!res.pendingManual.includes('junk-y.txt'), '基线快照中已脏的路径不卷入');

    // manual 覆写 reported 周期：清空账本
    const m = mkRepo();
    const mid = mkItem(m.dataDir);
    core.setStatus(m.dataDir, mid, 'accepted', { by: 'human' });
    core.setStatus(m.dataDir, mid, 'planned', { by: 'human' });
    core.claim(m.dataDir, mid, 'w1');
    fs.writeFileSync(path.join(m.proj, 'src', 'app.js'), 'export const v = 3;\n');
    markManualPhase(m.dataDir, mid, 'reported'); // 上一周期已收口
    core.setStatus(m.dataDir, mid, 'planned', { by: 'human' });
    fs.mkdirSync(path.dirname(lineageFile(m.dataDir, mid)), { recursive: true });
    fs.writeFileSync(lineageFile(m.dataDir, mid), JSON.stringify({ version: 1, itemId: mid, cycles: [{ at: '2000-01-01T00:00:00.000Z', phase: 'failed', snapshot: gitFlow.workingTreeSnapshot(m.proj) }] }));
    core.claim(m.dataDir, mid, 'w2'); // 覆写 reported → 清账
    assert.equal(fs.existsSync(lineageFile(m.dataDir, mid)), false, 'reported 周期覆写应清空遗留账本');
    const res2 = gitFlow.autoCommitForRun({ dataDir: m.dataDir, projectRoot: m.proj, run: gitFlow.readManualRun(m.dataDir, mid) });
    assert.ok(!(res2.pendingManual || []).includes('src/app.js'), '已收口周期的遗留不再产生候选');
  });

  /**
   * 场景：回归红线——与本单无历史 run 关联的预留前已脏且本轮未动路径。
   * 输入：无任何历史 run 的条目 + 预存脏 + 本轮仅改条目文档。
   * 预期：不进 pendingManual / test / 业务组 / 确认候选（BUG-20260913-006 口径不变）。
   * 单号：BUG-20261101-002
   */
  test('SC-LIN-06 回归红线：无关预存脏不卷入收口、不进候选', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    fs.writeFileSync(path.join(proj, 'unrelated-dirty.txt'), 'pre\n');
    const snap = gitFlow.workingTreeSnapshot(proj);
    fs.appendFileSync(itemFile(dataDir, id, 'README.md'), '\nround doc\n'); // 本轮仅改条目文档
    const run = writeBatchRun(dataDir, { runId: 'run-20990101-009', itemId: id, phase: 'started', snapshot: snap, createdAt: '2099-01-01T00:00:09.000Z' });
    const res = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run });
    assert.equal(res.status, 'committed');
    assert.deepEqual(res.pendingManual || [], []);
    assert.equal(res.commits.length, 1); // 仅 doc
    assert.match(gitStatus(proj), /unrelated-dirty\.txt/, '无关脏保留在工作区');
    const scope = gitFlow.confirmScopeForRun({ dataDir, projectRoot: proj, run });
    assert.ok(![...scope.attributed, ...scope.uncertain].some((x) => x.path === 'unrelated-dirty.txt'), '无关脏不进候选');
  });

  // ---------- F 组：autoCommitForRun / confirmScopeForRun 分支矩阵 ----------

  /**
   * 场景：跳过形态——非 git 项目 / 旧版本快照（null 与缺 entries）/ 状态不可读 / 无改动 / 变更不归属。
   * 输入：五类跳过现场。预期：均 skipped 且 reason 如实、不产生提交。
   * 单号：BUG-20261101-002（回归矩阵）
   */
  test('F-AC-01 跳过形态：非 git / 旧快照 / 状态不可读 / 无改动 / 不归属', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    git(proj, ['add', '-A']);
    git(proj, ['commit', '-q', '-m', 'board clean']); // 条目文档入库：后续仅留目标脏路径
    // 非 git
    const noGit = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-lin-nogit-'));
    const resNg = gitFlow.autoCommitForRun({ dataDir, projectRoot: noGit, run: { itemId: id, runId: 'run-x1' } });
    assert.equal(resNg.status, 'skipped');
    assert.match(resNg.reason, /不是 git 仓库/);
    // 旧快照：null / 缺 entries
    for (const [label, treeSnapshot, runId] of [
      ['null', null, 'run-x2a'],
      ['无 entries', { at: '2099-01-01T00:00:00.000Z', untracked: {} }, 'run-x2b'],
    ]) {
      const run = writeBatchRun(dataDir, { runId, itemId: id, phase: 'started', snapshot: treeSnapshot, createdAt: '2099-01-01T00:00:10.000Z' });
      const res = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run });
      assert.equal(res.status, 'skipped', `${label} 快照应跳过`);
      assert.match(res.reason, /旧版本预留/);
    }
    // 状态不可读（rev-parse 可用而 status 失败：损坏索引文件；置于仓库外避免污染工作区）
    const snap = gitFlow.workingTreeSnapshot(proj);
    const badIdx = path.join(fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-lin-idx-'))), 'bad-index');
    fs.writeFileSync(badIdx, 'NOT-AN-INDEX');
    process.env.GIT_INDEX_FILE = badIdx;
    try {
      const run = writeBatchRun(dataDir, { runId: 'run-x3', itemId: id, phase: 'started', snapshot: snap, createdAt: '2099-01-01T00:00:11.000Z' });
      const res = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run });
      assert.equal(res.status, 'skipped');
      assert.match(res.reason, /无法读取当前工作区状态/);
    } finally {
      delete process.env.GIT_INDEX_FILE;
    }
    // 无改动（快照与当前全清洁）
    const cleanSnap = gitFlow.workingTreeSnapshot(proj);
    const runC = writeBatchRun(dataDir, { runId: 'run-x4', itemId: id, phase: 'started', snapshot: cleanSnap, createdAt: '2099-01-01T00:00:12.000Z' });
    const resC = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run: runC });
    assert.equal(resC.status, 'skipped');
    assert.match(resC.reason, /无待提交改动/);
    // 变更不归属本单（仅预存无关脏；独立板避免本用例先行 run 记录构成历史链）
    const solo = mkRepo();
    const sid = mkItem(solo.dataDir);
    git(solo.proj, ['add', '-A']);
    git(solo.proj, ['commit', '-q', '-m', 'board clean']);
    fs.writeFileSync(path.join(solo.proj, 'junk-solo.txt'), 'j\n');
    const snapJ = gitFlow.workingTreeSnapshot(solo.proj);
    const runJ = writeBatchRun(solo.dataDir, { runId: 'run-x5', itemId: sid, phase: 'started', snapshot: snapJ, createdAt: '2099-01-01T00:00:13.000Z' });
    const resJ = gitFlow.autoCommitForRun({ dataDir: solo.dataDir, projectRoot: solo.proj, run: runJ });
    assert.equal(resJ.status, 'skipped');
    assert.match(resJ.reason, /不归属本单/);
  });

  /**
   * 场景：prevFailed 续传口径——上次失败后不按历史含单号整单跳过。
   * 输入：run.autoCommit.status='failed' + 含单号历史提交 + 本轮条目文档改动。
   * 预期：进入归因正常提交（不整单跳过）。
   * 单号：BUG-20261101-002（回归矩阵）
   */
  test('F-AC-02 prevFailed：失败续传不做整单幂等跳过', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    git(proj, ['commit', '-q', '--allow-empty', '-m', `fix: seed ${id}`]);
    const snap = gitFlow.workingTreeSnapshot(proj);
    fs.appendFileSync(itemFile(dataDir, id, 'README.md'), '\nretry\n');
    const run = writeBatchRun(dataDir, { runId: 'run-x6', itemId: id, phase: 'started', snapshot: snap, createdAt: '2099-01-01T00:00:14.000Z' });
    run.autoCommit = { status: 'failed' };
    const res = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run });
    assert.equal(res.status, 'committed');
    assert.equal(res.commits.length, 1);
  });

  /**
   * 场景：幂等块差集形态——历史含单号且快照以来有 changed / 仅 dirtyTouched / 快照缺失。
   * 输入：三类 hasWork 判定现场。
   * 预期：有差集继续归因；仅 dirtyTouched 继续挂待人工；快照缺失落入旧版本跳过。
   * 单号：BUG-20261101-002（回归矩阵）
   */
  test('F-AC-03 幂等块差集形态：changed / dirtyTouched / 快照缺失', () => {
    // changed：历史含单号 + 快照后有新改动 → 继续提交
    const a = mkRepo();
    const aid = mkItem(a.dataDir);
    git(a.proj, ['commit', '-q', '--allow-empty', '-m', `fix: seed ${aid}`]);
    const aSnap = gitFlow.workingTreeSnapshot(a.proj);
    fs.writeFileSync(path.join(a.proj, 'src', 'app.js'), 'export const v = 5;\n');
    const runA = writeBatchRun(a.dataDir, { runId: 'run-x7', itemId: aid, phase: 'started', snapshot: aSnap, createdAt: '2099-01-01T00:00:15.000Z' });
    const resA = gitFlow.autoCommitForRun({ dataDir: a.dataDir, projectRoot: a.proj, run: runA });
    assert.equal(resA.status, 'committed');
    assert.ok(resA.commits.some((c) => /^(feat|fix): /.test(c.subject)), '业务组应随差集提交（REQ 单为 feat 前缀）');
    // 仅 dirtyTouched：预留前脏 + 本轮又改（同码内容变）→ 继续进入并挂待人工
    const b = mkRepo();
    const bid = mkItem(b.dataDir);
    fs.writeFileSync(path.join(b.proj, 'src', 'app.js'), 'export const v = 1;\n// pre\n');
    git(b.proj, ['commit', '-q', '--allow-empty', '-m', `fix: seed ${bid}`]);
    const bSnap = gitFlow.workingTreeSnapshot(b.proj); // src/app.js 已脏入基线
    fs.writeFileSync(path.join(b.proj, 'src', 'app.js'), 'export const v = 1;\n// pre\n// touched\n');
    fs.appendFileSync(itemFile(b.dataDir, bid, 'README.md'), '\ndt\n');
    const runB = writeBatchRun(b.dataDir, { runId: 'run-x8', itemId: bid, phase: 'started', snapshot: bSnap, createdAt: '2099-01-01T00:00:16.000Z' });
    const resB = gitFlow.autoCommitForRun({ dataDir: b.dataDir, projectRoot: b.proj, run: runB });
    assert.ok(resB.pendingManual.includes('src/app.js'), 'dirtyTouched 应挂待人工');
    assert.equal(resB.status, 'committed'); // doc 组照常
    // 快照缺失 + 历史含单号 + 遗留仍脏：不按幂等跳过，随后按旧版本跳过（不猜测归因）
    const c = lineageFixture({ round2Doc: false });
    git(c.proj, ['commit', '-q', '--allow-empty', '-m', `fix: seed ${c.id}`]);
    c.run2.treeSnapshot = null;
    const resC = gitFlow.autoCommitForRun({ dataDir: c.dataDir, projectRoot: c.proj, run: c.run2 });
    assert.equal(resC.status, 'skipped');
    assert.match(resC.reason, /旧版本预留/);
  });

  /**
   * 场景：板级归因——本单条目目录 / 看板共享文件 / 重命名（R 码）/ 他条目目录 / 旧前缀自有 Bug 目录。
   * 输入：五类板内脏路径同场。
   * 预期：前三者与本单目录随 doc 组入库，他条目 excluded 保留工作区，旧前缀自有 Bug 文档不 excluded 且入库。
   * 单号：BUG-20261101-002（回归矩阵）
   */
  test('F-AC-04 板级路径归因：本单目录 / 共享 / 重命名 / 他条目 excluded / 旧前缀自有 Bug', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir, '板级归因', 'bug');
    const other = mkItem(dataDir, '他条目', 'requirement');
    const snap = gitFlow.workingTreeSnapshot(proj);
    fs.appendFileSync(itemFile(dataDir, id, 'README.md'), '\nown\n'); // 本单目录（bug：data/bugs/<id>）
    fs.writeFileSync(path.join(dataDir, 'data', 'extra.md'), '# extra\n'); // 板级共享
    git(proj, ['mv', 'agent-team-board/data/shared.md', 'agent-team-board/data/shared2.md']); // 重命名
    fs.writeFileSync(path.join(dataDir, 'data', 'requirements', other, 'README.md'), '# other\n'); // 他条目（覆盖）
    fs.mkdirSync(path.join(proj, 'docs', 'agent-team-board', 'bugs', id), { recursive: true });
    fs.writeFileSync(path.join(proj, 'docs', 'agent-team-board', 'bugs', id, 'legacy.md'), '# legacy own\n'); // 旧前缀自有 Bug
    const run = writeBatchRun(dataDir, { runId: 'run-x9', itemId: id, phase: 'started', snapshot: snap, createdAt: '2099-01-01T00:00:17.000Z' });
    const res = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run });
    assert.equal(res.status, 'committed');
    assert.ok(res.excluded.some((p) => p.includes(other)), '他条目目录应 excluded');
    assert.match(gitStatus(proj), new RegExp(other.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), '他条目路径保留在工作区');
    // 本单目录 / 共享 / 重命名 / 旧前缀自有 Bug 均已随 doc 组入库
    assert.doesNotMatch(gitStatus(proj), /shared2\.md/, '重命名应随 doc 组入库');
    assert.doesNotMatch(gitStatus(proj), /extra\.md/, '共享文件应随 doc 组入库');
    assert.doesNotMatch(gitStatus(proj), /legacy\.md/, '旧前缀自有 Bug 文档应随 doc 组入库');
    assert.doesNotMatch(gitStatus(proj), new RegExp(id), '本单目录应随 doc 组入库');
  });

  /**
   * 场景：待人工收口形态——dirtyTouched 挂起且无 doc 组（plan 空）。
   * 输入：仅挂起路径、无任何可提交分组。
   * 预期：skipped 且 reason 列待人工路径、账本明细落盘。
   * 单号：BUG-20261101-002（回归矩阵）
   */
  test('F-AC-05 挂起收口形态：无 doc 组时 skipped + pendingManual 明细落盘', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    const stNoTitle = JSON.parse(fs.readFileSync(statusFile(dataDir, id), 'utf8'));
    delete stNoTitle.title; // 标题缺失（遗留脏数据）：描述回退单号（跳过路径不触发提交核验）
    fs.writeFileSync(statusFile(dataDir, id), JSON.stringify(stNoTitle));
    git(proj, ['add', '-A']);
    git(proj, ['commit', '-q', '-m', 'board clean']); // 条目文档入库：无 doc 组
    fs.writeFileSync(path.join(proj, 'src', 'app.js'), 'export const v = 1;\n// pre\n');
    const snap = gitFlow.workingTreeSnapshot(proj); // 预留前已脏
    fs.writeFileSync(path.join(proj, 'src', 'app.js'), 'export const v = 1;\n// pre\n// touched\n');
    fs.writeFileSync(path.join(proj, 'ROOTX.md'), '# root\n'); // 挂起 + 根文档并存：明细如实携带 ignoredDocs
    const run = writeBatchRun(dataDir, { runId: 'run-x10', itemId: id, phase: 'started', snapshot: snap, createdAt: '2099-01-01T00:00:18.000Z' });
    const res = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run });
    assert.equal(res.status, 'skipped');
    assert.ok(res.pendingManual.includes('src/app.js'));
    assert.ok(res.ignoredDocs.includes('ROOTX.md'));
    assert.match(res.reason, /待人工核对提交/);
    const detail = JSON.parse(fs.readFileSync(path.join(dataDir, 'runtime', 'dispatch', 'runs', 'run-x10', 'auto-commit.json'), 'utf8'));
    assert.equal(detail.status, 'skipped');
    assert.ok(detail.pendingManual.includes('src/app.js'));
    assert.ok(detail.pendingManualAdvice);
  });

  /**
   * 场景：根第一层文档忽略——仅根文档差异 / 根文档混合本单改动（REQ-20260923-002）。
   * 输入：ROOT.md 脏 ± 条目文档改动。
   * 预期：仅根文档 skipped+ignoredDocs；混合时 committed 且 reason 如实携带 ignoredDocs。
   * 单号：BUG-20261101-002（回归矩阵）
   */
  test('F-AC-06 根第一层文档：仅根文档 skipped；混合时 committed 且如实携带 ignoredDocs', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    git(proj, ['add', '-A']);
    git(proj, ['commit', '-q', '-m', 'board clean']);
    const snap = gitFlow.workingTreeSnapshot(proj);
    fs.writeFileSync(path.join(proj, 'ROOTONLY.md'), '# root\n');
    const runA = writeBatchRun(dataDir, { runId: 'run-x11', itemId: id, phase: 'started', snapshot: snap, createdAt: '2099-01-01T00:00:19.000Z' });
    const resA = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run: runA });
    assert.equal(resA.status, 'skipped');
    assert.ok(resA.ignoredDocs.includes('ROOTONLY.md'));
    assert.match(resA.reason, /不随收口提交/);
    assert.match(gitStatus(proj), /ROOTONLY\.md/, '根文档保留在工作区');
    fs.appendFileSync(itemFile(dataDir, id, 'README.md'), '\nmix\n');
    const runB = writeBatchRun(dataDir, { runId: 'run-x12', itemId: id, phase: 'started', snapshot: snap, createdAt: '2099-01-01T00:00:20.000Z' });
    const resB = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run: runB });
    assert.equal(resB.status, 'committed');
    assert.ok(resB.ignoredDocs.includes('ROOTONLY.md'));
    assert.match(resB.reason, /不随收口提交/);
  });

  /**
   * 场景：test / 业务分组与预留前脏且本轮动过（码变）挂起。
   * 输入：scripts/tests/ 新增（test 组）、src 修改（业务组）、预脏 tracked 文件本轮 staged。
   * 预期：分组正确、暂扣；预脏混合路径挂待人工且补交通道可见。
   * 单号：BUG-20261101-002（回归矩阵）
   */
  test('F-AC-07 分组与挂起：test/业务分组；预脏 changed（码变）挂待人工并暂扣', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    git(proj, ['add', '-A']);
    git(proj, ['commit', '-q', '-m', 'board clean']);
    fs.writeFileSync(path.join(proj, 'src', 'app.js'), 'export const v = 1;\n// pre\n');
    const snap = gitFlow.workingTreeSnapshot(proj); // app.js 已脏入基线（trackedHashes）
    fs.writeFileSync(path.join(proj, 'scripts', 'tests', 'fresh.test.mjs'), '// fresh\n'); // test 组
    fs.writeFileSync(path.join(proj, 'src', 'feature.js'), 'new\n'); // 业务组
    git(proj, ['add', '--', 'src/app.js']); // 预脏 + 本轮动过（' M'→'M '）→ changed+preDirty → 挂起
    const run = writeBatchRun(dataDir, { runId: 'run-x13', itemId: id, phase: 'started', snapshot: snap, createdAt: '2099-01-01T00:00:21.000Z' });
    const res = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run });
    // 无 doc 组：仅剩待人工路径 → skipped（不误报 committed），暂扣组显式携带
    assert.equal(res.status, 'skipped');
    assert.ok(res.pendingManual.includes('src/app.js'), '预脏且本轮动过应挂待人工');
    assert.ok(res.heldGroups, '暂扣本轮 test/业务');
    assert.deepEqual(res.heldGroups.test, ['scripts/tests/fresh.test.mjs']);
    assert.deepEqual(res.heldGroups.biz, ['src/feature.js']);
    assert.match(res.reason, /待人工核对提交/);
    assert.match(gitStatus(proj), /app\.js/, '挂起路径保留在工作区');
    const scope = gitFlow.confirmScopeForRun({ dataDir, projectRoot: proj, run });
    assert.ok(scope.uncertain.some((x) => x.path === 'src/app.js'), '挂起路径在补交通道可见');
    assert.ok(scope.attributed.some((x) => x.path === 'scripts/tests/fresh.test.mjs' || x.path === 'src/feature.js'), '暂扣组路径在补交通道为本单可归属');
  });

  /**
   * 场景：提交消息不合规（遗留脏数据标题超限）→ 提交失败路径保留 partial hash 与完整错误。
   * 输入：121 字标题 + test 组改动。
   * 预期：status failed、commits 保留已提交组、errorFull 落账。
   * 单号：BUG-20261101-002（回归矩阵）
   */
  test('F-AC-08 提交失败：描述超限抛错，failed 携带 partial commits 与 errorFull', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    git(proj, ['add', '-A']);
    git(proj, ['commit', '-q', '-m', 'board clean']);
    const st = JSON.parse(fs.readFileSync(statusFile(dataDir, id), 'utf8'));
    st.title = '超'.repeat(121);
    fs.writeFileSync(statusFile(dataDir, id), JSON.stringify(st));
    const snap = gitFlow.workingTreeSnapshot(proj);
    fs.writeFileSync(path.join(proj, 'scripts', 'tests', 'big.test.mjs'), '// big\n');
    const run = writeBatchRun(dataDir, { runId: 'run-x14', itemId: id, phase: 'started', snapshot: snap, createdAt: '2099-01-01T00:00:22.000Z' });
    const res = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run });
    assert.equal(res.status, 'failed');
    assert.match(res.errorFull, /超过/);
    const detail = JSON.parse(fs.readFileSync(path.join(dataDir, 'runtime', 'dispatch', 'runs', 'run-x14', 'auto-commit.json'), 'utf8'));
    assert.equal(detail.status, 'failed');
    assert.match(detail.errorFull, /超过/);
  });

  /**
   * 场景：归因阶段异常外层兜底——未知条目编号 / runs 账本目录不可读。
   * 输入：resolveItemDir 抛错 / 遗留扫描抛错（有效条目）。
   * 预期：status failed 且 errorFull 落账，不留半提交状态。
   * 单号：BUG-20261101-002（回归矩阵）
   */
  test('F-AC-09 外层兜底：未知条目与账本目录不可读均 failed 落账', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    const snap = gitFlow.workingTreeSnapshot(proj); // 条目文档未入库：工作区非空，越过「无改动」跳过
    const ghost = writeBatchRun(dataDir, { runId: 'run-x15', itemId: 'REQ-20990101-999', phase: 'started', snapshot: snap, createdAt: '2099-01-01T00:00:23.000Z' });
    const resGhost = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run: ghost });
    assert.equal(resGhost.status, 'failed');
    assert.match(String(resGhost.errorFull), /REQ-20990101-999|找不到/);
    // 有效条目（标题缺失）+ runs 目录不可读：归因扫描抛错走外层兜底（明细写失败不吞主流程）
    const stNoTitle = JSON.parse(fs.readFileSync(statusFile(dataDir, id), 'utf8'));
    delete stNoTitle.title;
    fs.writeFileSync(statusFile(dataDir, id), JSON.stringify(stNoTitle));
    const snap2 = gitFlow.workingTreeSnapshot(proj);
    fs.appendFileSync(itemFile(dataDir, id, 'README.md'), '\nlock\n');
    const run = writeBatchRun(dataDir, { runId: 'run-x16', itemId: id, phase: 'started', snapshot: snap2, createdAt: '2099-01-01T00:00:24.000Z' });
    const runsDir = path.join(dataDir, 'runtime', 'dispatch', 'runs');
    fs.chmodSync(runsDir, 0o000);
    let resErr;
    try {
      resErr = gitFlow.autoCommitForRun({ dataDir, projectRoot: proj, run });
    } finally {
      fs.chmodSync(runsDir, 0o700);
    }
    assert.equal(resErr.status, 'failed');
    assert.match(String(resErr.errorFull), /EACCES|Permission|denied/);
  });

  /**
   * 场景：confirmScopeForRun 不可扫描形态——非 git / 无快照 / 状态不可读。
   * 输入：三类不可扫描现场。
   * 预期：返回 null（呈现「待核对」，不显示误导性 0）。
   * 单号：BUG-20261101-002（回归矩阵）
   */
  test('F-CS-01 confirmScope 不可扫描形态：非 git / 无快照 / 状态不可读 → null', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    const noGit = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-lin-nogit-'));
    assert.equal(gitFlow.confirmScopeForRun({ dataDir, projectRoot: noGit, run: { itemId: id, runId: 'r' } }), null);
    assert.equal(gitFlow.confirmScopeForRun({ dataDir, projectRoot: proj, run: { itemId: id, runId: 'r', treeSnapshot: null } }), null);
    assert.equal(gitFlow.confirmScopeForRun({ dataDir, projectRoot: proj, run: { itemId: id, runId: 'r', treeSnapshot: { untracked: {} } } }), null);
    const okSnap = gitFlow.workingTreeSnapshot(proj); // 环境破坏前取合法快照
    const badIdx = path.join(proj, 'bad-index2');
    fs.writeFileSync(badIdx, 'NOT-AN-INDEX');
    process.env.GIT_INDEX_FILE = badIdx;
    try {
      assert.equal(gitFlow.confirmScopeForRun({ dataDir, projectRoot: proj, run: { itemId: id, runId: 'r', treeSnapshot: okSnap } }), null);
    } finally {
      delete process.env.GIT_INDEX_FILE;
    }
  });

  /**
   * 场景：confirmScope 候选分组——根文档跳过 / 本单目录 attributed / 板级共享与重命名 uncertain /
   * 他条目 excluded（新布局与旧前缀）/ 旧前缀自有 Bug uncertain / changed 干净 attributed /
   * changed 预脏 uncertain / dirtyTouched uncertain / 删除类型。
   * 输入：九类路径同场。预期：按口径分组，预存无关脏不出现。
   * 单号：BUG-20261101-002（回归矩阵）
   */
  test('F-CS-02 confirmScope 候选分组全形态', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir, '候选分组', 'bug');
    const other = mkItem(dataDir, '他条目', 'requirement');
    git(proj, ['add', '-A']);
    git(proj, ['commit', '-q', '-m', 'board clean']);
    fs.writeFileSync(path.join(proj, 'unrelated-dirty.txt'), 'pre\n'); // 预存脏（入基线）
    fs.writeFileSync(path.join(proj, 'src', 'app.js'), 'export const v = 1;\n// pre\n'); // 预脏（dirtyTouched 用）
    fs.writeFileSync(path.join(proj, 'src', 'second.js'), 'export const s = 1;\n// pre\n'); // 预脏（staged 用）
    const snap = gitFlow.workingTreeSnapshot(proj);
    fs.writeFileSync(path.join(proj, 'ROOTSCOPE.md'), '# root\n'); // 根文档：跳过
    fs.appendFileSync(itemFile(dataDir, id, 'README.md'), '\nown\n'); // 本单目录：attributed
    fs.writeFileSync(path.join(dataDir, 'data', 'extra2.md'), '# extra\n'); // 板级共享：uncertain
    git(proj, ['mv', 'agent-team-board/data/shared.md', 'agent-team-board/data/shared3.md']); // 重命名共享：uncertain
    fs.writeFileSync(path.join(dataDir, 'data', 'requirements', other, 'README.md'), '# other\n'); // 他条目（新布局）：excluded
    fs.mkdirSync(path.join(proj, 'docs', 'agent-team-board', 'requirements', other), { recursive: true });
    fs.writeFileSync(path.join(proj, 'docs', 'agent-team-board', 'requirements', other, 'legacy.md'), '# legacy other\n'); // 旧前缀他条目：excluded
    fs.mkdirSync(path.join(proj, 'docs', 'agent-team-board', 'bugs', id), { recursive: true });
    fs.writeFileSync(path.join(proj, 'docs', 'agent-team-board', 'bugs', id, 'legacy.md'), '# legacy own\n'); // 旧前缀自有 Bug：uncertain
    fs.writeFileSync(path.join(proj, 'src', 'clean-change.js'), 'new\n'); // changed 干净：attributed
    fs.writeFileSync(path.join(proj, 'src', 'app.js'), 'export const v = 1;\n// pre\n// touched\n'); // dirtyTouched：uncertain
    git(proj, ['add', '--', 'src/second.js']); // changed 预脏（' M'→'M '）：uncertain
    const run = writeBatchRun(dataDir, { runId: 'run-x17', itemId: id, phase: 'started', snapshot: snap, createdAt: '2099-01-01T00:00:25.000Z' });
    const scope = gitFlow.confirmScopeForRun({ dataDir, projectRoot: proj, run });
    const at = scope.attributed.map((x) => x.path);
    const un = scope.uncertain.map((x) => x.path);
    const ex = scope.excluded;
    assert.ok(!at.includes('ROOTSCOPE.md') && !un.includes('ROOTSCOPE.md'), '根文档不做候选');
    assert.ok(at.some((p) => p.endsWith(`${id}/README.md`)), '本单目录 attributed');
    assert.ok(at.includes('src/clean-change.js'), 'changed 干净路径 attributed');
    assert.ok(un.includes('agent-team-board/data/extra2.md'), '板级共享 uncertain');
    assert.ok(un.some((p) => /shared3\.md/.test(p)), '重命名共享 uncertain');
    assert.ok(un.includes('src/app.js'), 'dirtyTouched uncertain');
    assert.ok(un.includes('src/second.js'), 'changed 预脏 uncertain');
    assert.ok(un.includes(`docs/agent-team-board/bugs/${id}/legacy.md`), '旧前缀自有 Bug uncertain（不入 excluded）');
    assert.ok(ex.some((p) => p.includes(other)), '他条目 excluded（新布局与旧前缀）');
    assert.ok(!at.includes('unrelated-dirty.txt') && !un.includes('unrelated-dirty.txt'), '预存无关脏不进候选');
    // 删除类型：tracked 测试文件删除 → attributed 且 kind=删除
    fs.rmSync(path.join(proj, 'scripts', 'tests', 'old.test.mjs'));
    const scope2 = gitFlow.confirmScopeForRun({ dataDir, projectRoot: proj, run });
    const removed = [...scope2.attributed, ...scope2.uncertain].find((x) => x.path === 'scripts/tests/old.test.mjs');
    assert.ok(removed, '删除路径应入候选');
    assert.equal(removed.kind, '删除');
    assert.ok([...scope2.attributed, ...scope2.uncertain].some((x) => x.kind === '新增'), '新增类型标注');
  });

  // ---------- U 组：遗留基线辅助函数单元 ----------

  /**
   * 场景：遗留基线辅助函数——无 runs 目录 / 损坏账本 / 缺快照 / 归档缺 entries / 缓存命中 / 排除当前 run。
   * 输入：合成 runs 与 lineage 账本。预期：损坏数据全部安全跳过，基线取链上最早，缓存命中不重读。
   * 单号：BUG-20261101-002
   */
  test('U-01 遗留基线辅助函数：损坏账本安全跳过、链取最早与缓存命中', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    fs.writeFileSync(path.join(proj, 'unrelated-dirty.txt'), 'pre\n');
    const snap = gitFlow.workingTreeSnapshot(proj);
    const olderSnap = gitFlow.workingTreeSnapshot(proj);
    // 无 runs 目录：无基线
    assert.equal(gitFlow.unclosedChainBaseline(dataDir, id), null);
    const runsDir = path.join(dataDir, 'runtime', 'dispatch', 'runs');
    const writeRun = (name, obj) => {
      fs.mkdirSync(path.join(runsDir, name), { recursive: true });
      fs.writeFileSync(path.join(runsDir, name, 'run.json'), JSON.stringify(obj));
    };
    writeRun('garbage', {}); // 损坏 JSON 由下方覆写为合法但缺字段的形态再验
    fs.writeFileSync(path.join(runsDir, 'garbage', 'run.json'), '{oops');
    writeRun('no-item', { runId: 'x', treeSnapshot: snap }); // 缺 itemId
    writeRun('no-snap', { runId: 'x', itemId: id, createdAt: '2099-01-01T00:00:30.000Z', phase: 'failed', treeSnapshot: null }); // 缺快照
    writeRun('no-entries', { runId: 'x', itemId: id, createdAt: '2099-01-01T00:00:31.000Z', phase: 'failed', treeSnapshot: { at: 'x' } }); // 快照缺 entries
    assert.equal(gitFlow.unclosedChainBaseline(dataDir, id), null, '损坏/缺快照账本不构成基线');
    // 有效两条（新→旧回溯取创建时间最早；排除当前 run）
    writeRun('r2', { runId: 'r2', itemId: id, createdAt: '2099-01-01T00:00:32.000Z', phase: 'failed', treeSnapshot: snap });
    writeRun('r1', { runId: 'r1', itemId: id, createdAt: '2099-01-01T00:00:33.000Z', phase: 'failed', treeSnapshot: olderSnap });
    assert.equal(gitFlow.unclosedChainBaseline(dataDir, id).at, snap.at, '链基线取创建时间最早快照');
    assert.equal(gitFlow.unclosedChainBaseline(dataDir, id, 'r1').at, snap.at, '排除当前 run 后仍取最早');
    assert.equal(gitFlow.unclosedChainBaseline(dataDir, id).at, snap.at, '缓存命中（同数据二次读取一致）');
    // 账本损坏形态：非对象条目 / 空条目 / 缺快照 / 缺 entries —— 全部安全跳过，有效条目仍参与
    fs.mkdirSync(path.dirname(lineageFile(dataDir, id)), { recursive: true });
    fs.writeFileSync(lineageFile(dataDir, id), JSON.stringify({
      version: 1,
      itemId: id,
      cycles: [
        'not-an-object',
        null,
        { at: '2099-01-01T00:00:34.000Z', phase: 'failed' },
        { at: '2099-01-01T00:00:35.000Z', phase: 'failed', snapshot: {} },
        { at: '2098-12-31T00:00:00.000Z', phase: 'failed', snapshot: olderSnap }, // 有效且最早
      ],
    }));
    assert.equal(gitFlow.unclosedChainBaseline(dataDir, id).at, olderSnap.at, '账本有效归档参与取最早，损坏条目跳过');
    // pendingLineagePaths：无基线 / nowSnap 缺失 / run 缺省 / 正常过滤
    assert.equal(gitFlow.pendingLineagePaths({ dataDir, itemId: id, run: { runId: 'cur' }, nowSnap: null }).size, 0, 'nowSnap 缺失返回空集');
    assert.equal(gitFlow.pendingLineagePaths({ dataDir, itemId: 'REQ-20990101-888', run: { runId: 'r' }, nowSnap: snap }).size, 0, '无历史条目返回空集');
    fs.writeFileSync(path.join(proj, 'lineage-new.txt'), 'ln\n'); // 相对基线为新脏
    const now2 = gitFlow.workingTreeSnapshot(proj);
    const paths = gitFlow.pendingLineagePaths({ dataDir, itemId: id, run: { runId: 'cur' }, nowSnap: now2 });
    assert.ok(paths.has('lineage-new.txt'), '基线中干净的当前脏路径应识别为遗留');
    assert.ok(!paths.has('unrelated-dirty.txt'), '基线中已脏路径不算遗留');
    // run 缺省（run=null）：基线回溯不排除任何记录
    const pathsNoRun = gitFlow.pendingLineagePaths({ dataDir, itemId: id, run: null, nowSnap: now2 });
    assert.ok(pathsNoRun.has('lineage-new.txt'), 'run 缺省时按全部历史回溯');
    // 字段缺失容错：run 记录缺 createdAt / 缺 runId、账本条目缺 at（runId 以 ledger 键兜底）
    writeRun('no-at-time', { itemId: id, phase: 'failed', treeSnapshot: snap }); // 缺 createdAt / runId
    const pathsNoIds = gitFlow.pendingLineagePaths({ dataDir, itemId: id, run: { runId: 'cur' }, nowSnap: now2 });
    assert.ok(pathsNoIds.has('lineage-new.txt'), '字段缺失的 run 记录不阻断基线回溯');
    // 账本条目缺 at：仍参与链（键兜底为 ledger:''）
    fs.writeFileSync(lineageFile(dataDir, id), JSON.stringify({
      version: 1, itemId: id, cycles: [{ phase: 'failed', snapshot: olderSnap }],
    }));
    assert.equal(gitFlow.unclosedChainBaseline(dataDir, id).at, olderSnap.at, '缺 at 的账本条目仍参与取最早');
    // 无 run 记录条目、仅有账本归档：账本独立成链（缓存命中路径取空数组）
    const solo = 'REQ-20990101-889';
    fs.writeFileSync(lineageFile(dataDir, solo), JSON.stringify({
      version: 1, itemId: solo, cycles: [{ at: '2098-01-01T00:00:00.000Z', phase: 'failed', snapshot: olderSnap }],
    }));
    assert.equal(gitFlow.unclosedChainBaseline(dataDir, solo).at, olderSnap.at, '账本独立成链');
    assert.equal(gitFlow.unclosedChainBaseline(dataDir, 'REQ-20990101-888'), null, '无任何历史条目无基线');
    assert.equal(gitFlow.unclosedChainBaseline(dataDir, 'REQ-20990101-888'), null, '缓存命中：无历史条目仍无基线');
  });

  /**
   * 场景：manual 覆写归档细节——无可比对快照跳过 / cycles 合并追加 / note 记录 / 非 git 快照为 null / reserved 幂等。
   * 输入：非快照 manual 记录、已含归档的账本、带 note 认领、非 git 项目直接捕获。
   * 预期：无可比对快照不落账；有效快照追加合并；reserved 周期保留最早记录。
   * 单号：BUG-20261101-002
   */
  test('U-02 manual 归档：无可比对快照跳过、cycles 合并、note 记录与非 git 形态', () => {
    const { proj, dataDir } = mkRepo();
    const id = mkItem(dataDir);
    core.setStatus(dataDir, id, 'accepted', { by: 'human' });
    core.setStatus(dataDir, id, 'planned', { by: 'human' });
    // 第 1 周期无可比对快照（非 git 形态 treeSnapshot=null 由直接构造模拟）
    core.claim(dataDir, id, 'w1');
    const m1 = JSON.parse(fs.readFileSync(manualRunFile(dataDir, id), 'utf8'));
    m1.phase = 'failed';
    m1.treeSnapshot = null;
    fs.writeFileSync(manualRunFile(dataDir, id), JSON.stringify(m1));
    core.setStatus(dataDir, id, 'planned', { by: 'human' });
    core.claim(dataDir, id, 'w2');
    assert.equal(fs.existsSync(lineageFile(dataDir, id)), false, '无可比对快照不归档');
    // 第 2 周期有效快照 → 第 3 周期覆写时合并追加
    const m2 = JSON.parse(fs.readFileSync(manualRunFile(dataDir, id), 'utf8'));
    m2.phase = 'failed';
    fs.writeFileSync(manualRunFile(dataDir, id), JSON.stringify(m2));
    core.setStatus(dataDir, id, 'planned', { by: 'human' });
    core.claim(dataDir, id, 'w3');
    let ledger = JSON.parse(fs.readFileSync(lineageFile(dataDir, id), 'utf8'));
    assert.equal(ledger.cycles.length, 1);
    assert.ok(ledger.cycles[0].snapshot.entries, '有效快照应归档');
    // 第 3 周期再覆写：合并追加
    const m3 = JSON.parse(fs.readFileSync(manualRunFile(dataDir, id), 'utf8'));
    m3.phase = 'failed';
    fs.writeFileSync(manualRunFile(dataDir, id), JSON.stringify(m3));
    core.setStatus(dataDir, id, 'planned', { by: 'human' });
    core.claim(dataDir, id, 'w4');
    ledger = JSON.parse(fs.readFileSync(lineageFile(dataDir, id), 'utf8'));
    assert.equal(ledger.cycles.length, 2, '多周期归档应合并追加');
    // 带 note 的捕获（例外进入开发口径）落 snapshotNote
    const other = mkItem(dataDir, 'note 记录');
    const noted = gitFlow.captureManualTreeSnapshot({ dataDir, projectRoot: proj, itemId: other, owner: 'w5', note: '例外授权' });
    assert.equal(noted.snapshotNote, '例外授权');
    // 非 git 项目：快照为 null；reserved 周期幂等保留最早记录；owner 缺省按 null 落账
    const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-lin-plain-'));
    const rec = gitFlow.captureManualTreeSnapshot({ dataDir: plain, projectRoot: plain, itemId: 'REQ-20990101-777' });
    assert.equal(rec.treeSnapshot, null, '非 git 项目快照为 null');
    assert.equal(rec.owner, null, 'owner 缺省按 null 落账');
    const rec2 = gitFlow.captureManualTreeSnapshot({ dataDir: plain, projectRoot: plain, itemId: 'REQ-20990101-777' });
    assert.equal(rec2.updatedAt, rec.updatedAt, 'reserved 周期幂等保留最早记录');
  });

  // ---------- EV 组：覆盖率套件内自证 ----------

  /**
   * 场景：由上述 L/R/F/U 全部操作自证变更函数覆盖率。
   * 输入：selfverify-hook 插桩计数与磁盘 SHA-256。
   * 预期：变更函数全部执行、分支 100%、执行源码与磁盘一致。
   * 单号：BUG-20261101-002
   */
  test('EV-01 覆盖率自证：变更函数全执行、分支 100%、SHA-256 一致', () => {
    const coverage = globalThis.ATB_SELF_COVERAGE?.[targetFile];
    assert.ok(coverage, '子进程必须取得 git-flow 插桩探针');
    const sha = createHash('sha256').update(fs.readFileSync(targetFile)).digest('hex');
    assert.equal(globalThis.ATB_SELF_COVERAGE_SHA?.[targetFile], sha, '插桩执行源码必须与当前磁盘文件 SHA-256 一致');
    const scopeNames = new Set([
      'captureManualTreeSnapshot', 'archiveManualCycleSnapshot', 'lineageChainEntries',
      'unclosedChainBaseline', 'pendingLineagePaths', 'autoCommitForRun', 'confirmScopeForRun',
    ]);
    const scopeFns = Object.values(coverage.fnMap).filter((f) => scopeNames.has(f.name));
    assert.equal(scopeFns.length, scopeNames.size, '全部变更函数应在 fnMap 命中');
    const inScope = (loc) => scopeFns.some(
      (f) => loc.start.line >= f.loc.start.line && loc.end.line <= f.loc.end.line,
    );
    const unexecuted = Object.entries(coverage.f)
      .filter(([id, hits]) => inScope(coverage.fnMap[id].loc) && hits === 0)
      .map(([id]) => coverage.fnMap[id].name);
    assert.deepEqual(unexecuted, [], `变更范围内函数未执行：${unexecuted.join('、')}`);
    const missed = Object.entries(coverage.b)
      .filter(([id]) => inScope(coverage.branchMap[id].loc))
      .flatMap(([id, hits]) => hits.flatMap((hit, index) => (hit ? [] : [{ ...coverage.branchMap[id], index }])));
    if (missed.length && process.env.ATB_LINEAGE_DEBUG) {
      console.error('未覆盖分支：', missed.map((m) => `${m.type}@L${(m.locations[m.index] || m.loc).start.line}:${(m.locations[m.index] || m.loc).start.column}`).join(' | '));
    }
    assert.deepEqual(missed.map((m) => m.loc.start.line).sort((a, b) => a - b), [], '变更函数分支未覆盖 100%');
  });
}
