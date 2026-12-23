// BUG-20261207-005：待人工确认清单接口 GET /api/confirms 每 2 秒被前端轮询一次，其中历史部分
// 提交恢复视图（confirm-store.i_legacyConfirmViews）对每份已登记处理证据
//（runtime/confirms/recoveries/<runId>.json）都同步重跑 git 验证（legacy-recovery.f_validate：
// merge-base / rev-parse --verify / diff-tree 子进程），证据不变时结论必然相同却每轮全量重跑——
// 看板单线程服务被阻塞，人工决策面板停在「正在读取决策项…」。
// 本文件从公开 HTTP 接口 GET /api/confirms 验证修复目标（EXPECT-01 无变化轮询零重验）与两条
// 必须保住的不变量护栏（EXPECT-02 变化后重验、EXPECT-03 失败/损坏结论不固化）。
// 观测手段：litenvi-node lite 子进程调用账本（t_calls）统计「历史证据验证类」git 调用——
// legacy-recovery 的 git 调用不带 --no-optional-locks 前缀，与 git-flow 只读扫描（带前缀）可用
// 首参精确区分；计数的是真实子进程调用面，不打桩业务函数。世界数据（历史运行账本 auto-commit.json /
// run.json 与处理证据 recoveries/<runId>.json）按应用数据真实落盘播种，不预置业务结论。
// 证据有效性判定遵循 lite git 能力：blob 证明按「提交树中不再保留该路径」的撤销口径（blob=null）
// 登记，lite 与真实 git 的 rev-parse --verify <提交>:<路径> 在该口径下都返回不存在；失效证据
//（运行乙）以伪造内容指纹制造失配，两条路径都不依赖未实现的冒号形态解析。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import crypto from 'node:crypto';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_openBoard, i_BOARD_ROOT, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const RUN_A = 'run-20261001-090000-legacya'; // 运行甲：处理证据有效（撤销口径）→ 不产生清单条目
const RUN_C = 'run-20261001-090100-legacyc'; // 运行乙：处理证据失效（内容指纹失配）→ 产生清单条目
const ITEM_A = 'REQ-20261001-201';
const ITEM_C = 'REQ-20261001-202';
const PATH_A = 'src/removed.js'; // 运行甲的遗留路径：先入库后撤销，证据按「已撤销」口径登记
const PATH_C = 'src/other.js'; // 运行乙的遗留路径：已入库，证据内容指纹故意失配
const RUNS_DIR = `${i_BOARD_ROOT}/runtime/dispatch/runs`;
const REC_DIR = `${i_BOARD_ROOT}/runtime/confirms/recoveries`;

// 私有：历史证据验证类 git 调用账目（legacy-recovery.f_validate 的调用面）。git-flow 只读扫描
// 统一带 --no-optional-locks 首参，按首参即可精确排除；rev-parse 只认 --verify 形态（--verify
// <提交>:<路径> 即内容指纹核对），排除仓库探测等无关调用。
const f_validationCalls = () => liteChildProcess.t_calls().filter((c) => {
  if (c.command !== 'git') return false;
  const head = String(c.args[0] || '');
  if (head === '--no-optional-locks') return false;
  return head === 'merge-base' || head === 'diff-tree'
    || (head === 'rev-parse' && c.args.includes('--verify'));
});

const f_sha256 = (text) => crypto.createHash('sha256').update(text).digest('hex');

// 私有：清单响应里的历史遗留条目（itemId + 原因），供两轮轮询的呈现一致性比对
const f_legacyViews = (body) => (body.items || [])
  .filter((it) => it.legacy)
  .map((it) => ({ itemId: it.itemId, reason: it.reason }));

// 私有：播种两份历史运行与处理证据（世界数据，全部走真实落盘与真实 git 提交）。
// 运行甲：路径先提交后撤销，撤销口径证据（blob=null）在 lite 与真实 git 下都验证有效；
// 运行乙：路径已提交入库，证据内容指纹伪造失配 → 每次验证都以「需重新核验」呈现。
// corruptC=true 时运行乙的证据文件写成损坏 JSON（EXPECT-03 护栏用）。
// 返回各提交哈希与运行乙的有效形态证据（供护栏用例修复损坏文件后重验）。
async function f_seedLegacyWorld(env, { corruptC = false } = {}) {
  const { fs, git } = env;
  const gitRun = (argv, label) => {
    const r = git.i_run(argv);
    assert.equal(r.status, 0, `${label}失败：${r.stderr || r.stdout}`);
    return r;
  };
  const baseline = gitRun(['rev-parse', 'HEAD'], '读取种子基线提交').stdout.trim();
  // 运行甲现场：路径入库（引入提交）再撤销（删除提交），撤销提交即运行甲的证明提交
  fs.writeTextFile(`${i_PROJECT_ROOT}/${PATH_A}`, 'to be withdrawn\n');
  gitRun(['add', '--', PATH_A], '暂存运行甲遗留路径');
  gitRun(['commit', '-m', `fix: 引入运行甲遗留路径（${ITEM_A}）`], '运行甲引入提交');
  liteFs.rmSync(`${i_PROJECT_ROOT}/${PATH_A}`, { force: true });
  gitRun(['add', '--', PATH_A], '暂存运行甲撤销删除');
  gitRun(['commit', '-m', `fix: 撤销运行甲遗留路径（${ITEM_A}）`], '运行甲撤销提交');
  const proofA = gitRun(['rev-parse', 'HEAD'], '读取运行甲证明提交').stdout.trim();
  // 运行乙现场：路径入库，证明提交即引入提交
  fs.writeTextFile(`${i_PROJECT_ROOT}/${PATH_C}`, 'legacy other feature\n');
  gitRun(['add', '--', PATH_C], '暂存运行乙遗留路径');
  gitRun(['commit', '-m', `fix: 运行乙遗留路径补交（${ITEM_C}）`], '运行乙补交提交');
  const proofC = gitRun(['rev-parse', 'HEAD'], '读取运行乙证明提交').stdout.trim();

  // 历史运行账本（auto-commit.json + run.json，phase=reported 且带 pendingManual 路径）
  const f_writeRun = (runId, itemId, title, pending, proof) => {
    const ac = {
      version: 1,
      itemId,
      itemTitle: title,
      status: 'failed',
      reason: '自动提交失败：模拟历史部分提交现场',
      pendingManual: pending,
      heldGroups: null,
      commits: [{ hash: baseline, subject: 'chore: 测试仓库基线', paths: [] }],
      createdAt: '2026-10-01T09:00:00.000Z',
    };
    const acText = JSON.stringify(ac);
    fs.writeTextFile(`${RUNS_DIR}/${runId}/auto-commit.json`, acText);
    fs.writeTextFile(`${RUNS_DIR}/${runId}/run.json`, JSON.stringify({
      runId, itemId, batchId: 'RFB-20261001-001', phase: 'reported',
      createdAt: '2026-10-01T09:00:00.000Z', finishedAt: '2026-10-01T09:05:00.000Z',
    }));
    return { acText, digest: f_sha256(acText), proof };
  };
  const worldA = f_writeRun(RUN_A, ITEM_A, '历史部分提交·运行甲', [PATH_A], proofA);
  const worldC = f_writeRun(RUN_C, ITEM_C, '历史部分提交·运行乙', [PATH_C], proofC);

  // 处理证据（recoveries/<runId>.json）：运行甲撤销口径（blob=null，提交树中不再保留该路径）；
  // 运行乙内容指纹伪造失配（40 位十六进制假指纹，必然与任何真实 blob 不同）
  const recordA = {
    version: 1, runId: RUN_A, itemId: ITEM_A, type: 'withdrawn',
    note: '人工审阅：该路径由人工撤销，无需补交',
    reviewedBy: '人工', reviewedAt: '2026-10-01T10:00:00.000Z',
    ledgerDigest: worldA.digest,
    paths: [{ path: PATH_A, commit: proofA, blob: null, note: '撤销提交已从提交树移除该路径' }],
  };
  fs.writeTextFile(`${REC_DIR}/${RUN_A}.json`, JSON.stringify(recordA));
  const recordC = {
    version: 1, runId: RUN_C, itemId: ITEM_C, type: 'committed',
    note: '人工审阅：该路径已补交入库',
    reviewedBy: '人工', reviewedAt: '2026-10-01T10:05:00.000Z',
    ledgerDigest: worldC.digest,
    paths: [{ path: PATH_C, commit: proofC, blob: 'f'.repeat(40), note: '补交内容指纹核对' }],
  };
  fs.writeTextFile(`${REC_DIR}/${RUN_C}.json`, corruptC ? '{"version":1,"broken":' : JSON.stringify(recordC));
  return { baseline, proofA, proofC, recordC };
}

// 私有：页面离开看板首页（停掉前端 2 秒轮询），随后读取账本的只有用例自己发出的请求
async function f_leaveBoardPage(f) {
  const origin = await f.page.evaluate(() => location.origin);
  await f.page.goto(`${origin}/api/health`);
}

/**
 * 场景：无变化重复轮询不再重跑历史证据验证——清单接口首轮照常执行验证，HEAD 与处理证据文件
 * 都未变化时，第二次 GET /api/confirms 必须复用首次结论（缓存命中），不再 spawn 任何验证类
 * git 子进程，且清单呈现与首次一致（从公开 HTTP 接口验证；页面已停靠健康页停掉前端轮询，
 * 调用账本只统计用例自己的请求）。
 * 输入：【文件】两份 phase=reported 的历史运行账本 + 处理证据（运行甲撤销口径有效、运行乙内容
 * 指纹失配）；【接口】连续两次 GET /api/confirms，中间不改任何世界状态。
 * 预期：首轮验证类 git 调用多于 0（首次与人工触发时才验证）；清单恰呈现运行乙的遗留条目且原因
 * 含「需重新核验」；第二次轮询新增验证类调用为 0、清单条目与原因逐字一致。
 * 单号：BUG-20261207-005（EXPECT-01）。
 */
test('SC-LEGACY-POLL-01 无变化重复轮询不重跑历史证据git验证', async function test_SC_LEGACY_POLL_01_无变化重复轮询不重跑历史证据git验证(t) {
  let world = null;
  const f = await i_openBoard(t, {
    seed: () => {},
    setup: async (env) => { world = await f_seedLegacyWorld(env); },
  });
  assert.ok(world, '历史运行与处理证据应已播种');
  await f_leaveBoardPage(f);
  liteChildProcess.t_reset(); // 装配期（种子提交）的调用账目清零：只统计用例请求产生的调用

  // 输入：第一次清单轮询（首轮验证照常执行）
  const first = await f.environment.http.request('GET', '/api/confirms');
  assert.equal(first.status, 200, `清单接口应返回 200（实际 ${first.status}：${JSON.stringify(first.json).slice(0, 300)}）`);
  const firstCalls = f_validationCalls();

  // 预期 1：首轮验证真实发生——两份证据各执行验证（首次与人工触发时才验证的口径保留）
  assert.ok(firstCalls.length > 0, `首轮轮询应执行历史证据验证（实际验证类 git 调用 ${firstCalls.length} 次，账本：${JSON.stringify(firstCalls.slice(0, 4).map((c) => c.args.slice(0, 2)))}）`);

  // 预期 2：清单如实呈现——证据失效的运行乙出条目（原因含「需重新核验」），条目内容与账本对应
  const views = f_legacyViews(first.json);
  assert.deepEqual(views.map((v) => v.itemId), [ITEM_C], `历史遗留条目应恰为运行乙（实际：${JSON.stringify(views)}）`);
  assert.ok(String(views[0].reason).includes('需重新核验'), `失效证据条目原因应写明需重新核验（实际：${views[0].reason}）`);

  // 输入：HEAD 与处理证据文件均未变化，立即第二次轮询
  const second = await f.environment.http.request('GET', '/api/confirms');
  assert.equal(second.status, 200, `第二次轮询应返回 200（实际 ${second.status}）`);
  const secondCalls = f_validationCalls();

  // 预期 3：无变化重复轮询零重验——缓存命中，不新增任何验证类 git 子进程调用
  //（现状缺陷：每 2 秒轮询全量重跑，此处新增调用会再次大于 0——本单红灯断言）
  assert.equal(secondCalls.length, firstCalls.length,
    `HEAD 与证据未变化时第二次轮询不得新增历史证据验证调用（首轮 ${firstCalls.length} 次 → 第二轮 ${secondCalls.length} 次；`
    + `每轮约 ${secondCalls.length - firstCalls.length} 次新增即轮询重跑缺陷，11 份证据时实测每轮约 100 次调用、约 1.57 秒）`);

  // 预期 4：缓存命中轮询的清单呈现与首次逐字一致（条目与原因都不因轮询变化）
  assert.deepEqual(f_legacyViews(second.json), views, '缓存命中轮询的清单条目与原因应与首次一致');
});

/**
 * 场景：HEAD 变化后必须重新验证——缓存键必须覆盖项目 HEAD，新提交
 * 之后第一次清单读取要重新执行历史证据验证并按新历史重新判定（不因缓存沿用旧结论；护栏用例，
 * 不入条目用例账）。
 * 输入：【文件】同 SC-01 的历史世界；【接口】首轮 GET /api/confirms 后在真实内存仓库新建提交
 * 前进 HEAD，再 GET /api/confirms 一次。
 * 预期：首轮有验证调用；HEAD 前进后的轮询新增验证调用（重新验证发生）；运行乙条目仍按新历史
 * 如实呈现（证据仍失效）。
 * 单号：BUG-20261207-005（EXPECT-02 护栏，现状已满足、修复后不得回退）。
 */
test('G-01 HEAD变化后下一次清单读取重新验证', async function test_G01_HEAD变化后下一次清单读取重新验证(t) {
  let world = null;
  const f = await i_openBoard(t, {
    seed: () => {},
    setup: async (env) => { world = await f_seedLegacyWorld(env); },
  });
  await f_leaveBoardPage(f);
  liteChildProcess.t_reset();
  // 输入：首轮读取（建立验证基线）
  const first = await f.environment.http.request('GET', '/api/confirms');
  assert.equal(first.status, 200, '清单接口应返回 200');
  const firstCalls = f_validationCalls();
  assert.ok(firstCalls.length > 0, '首轮应执行历史证据验证');
  // 输入：真实提交前进 HEAD（.gitignore 追加注释行——不触碰两份遗留路径，工作区保持干净）
  const ignorePath = `${i_PROJECT_ROOT}/.gitignore`;
  const ignoreText = f.environment.fs.readTextFile(ignorePath);
  f.environment.fs.writeTextFile(ignorePath, `${ignoreText}# head advance fixture\n`);
  const added = f.environment.git.i_run(['add', '--', '.gitignore']);
  assert.equal(added.status, 0, `暂存 HEAD 前进提交失败：${added.stderr || added.stdout}`);
  const committed = f.environment.git.i_run(['commit', '-m', 'chore: HEAD 前进——验证缓存键应随之失效']);
  assert.equal(committed.status, 0, `HEAD 前进提交失败：${committed.stderr || committed.stdout}`);
  // 输入：HEAD 变化后的下一次轮询
  const second = await f.environment.http.request('GET', '/api/confirms');
  assert.equal(second.status, 200, 'HEAD 变化后的轮询应返回 200');
  // 预期 1：必须重新验证——验证类调用随新一轮读取增加（不沿用旧结论）
  const secondCalls = f_validationCalls();
  assert.ok(secondCalls.length > firstCalls.length,
    `HEAD 变化后必须重新执行历史证据验证（首轮 ${firstCalls.length} 次 → 变化后 ${secondCalls.length} 次）`);
  // 预期 2：重新验证按新历史判定——运行乙证据仍失效，条目照常呈现（不漏报）
  const views = f_legacyViews(second.json);
  assert.deepEqual(views.map((v) => v.itemId), [ITEM_C], `HEAD 前进后遗留条目应照常呈现（实际：${JSON.stringify(views)}）`);
});

/**
 * 场景：失败/损坏的验证结论不得固化——证据文件损坏时清单如实呈现
 * 「无法读取或格式损坏」；人工把证据文件修复成合规内容后，下一次读取必须重新验证并按新证据
 * 更新结论（损坏结论不能被缓存成永久状态；护栏用例，不入条目用例账）。
 * 输入：【文件】运行甲证据有效、运行乙证据文件为损坏 JSON；【接口】首轮 GET /api/confirms 后
 * 把运行乙证据改写为合规内容，再 GET /api/confirms 一次。
 * 预期：首轮呈现损坏原因；修复后的轮询新增验证调用且运行乙原因从「无法读取或格式损坏」更新为
 * 按新证据的判定结论。
 * 单号：BUG-20261207-005（EXPECT-03 护栏，现状已满足、修复后不得回退）。
 */
test('G-02 证据损坏如实呈现且修复后重新验证', async function test_G02_证据损坏如实呈现且修复后重新验证(t) {
  let world = null;
  const f = await i_openBoard(t, {
    seed: () => {},
    setup: async (env) => { world = await f_seedLegacyWorld(env, { corruptC: true }); },
  });
  await f_leaveBoardPage(f);
  liteChildProcess.t_reset();
  // 输入：首轮读取（运行乙证据损坏）
  const first = await f.environment.http.request('GET', '/api/confirms');
  assert.equal(first.status, 200, '清单接口应返回 200');
  const firstCalls = f_validationCalls();
  assert.ok(firstCalls.length > 0, '运行甲证据应照常验证');
  // 预期 1：损坏证据如实呈现——运行乙条目在，原因写明无法读取或格式损坏
  const views = f_legacyViews(first.json);
  assert.deepEqual(views.map((v) => v.itemId), [ITEM_C], `损坏证据条目应照常呈现（实际：${JSON.stringify(views)}）`);
  assert.ok(String(views[0].reason).includes('无法读取或格式损坏'), `损坏原因应如实呈现（实际：${views[0].reason}）`);
  // 输入：人工修复运行乙证据文件（改写为合规内容——内容指纹仍失配，但格式可验证）
  f.environment.fs.writeTextFile(`${REC_DIR}/${RUN_C}.json`, JSON.stringify(world.recordC));
  const second = await f.environment.http.request('GET', '/api/confirms');
  assert.equal(second.status, 200, '证据修复后的轮询应返回 200');
  // 预期 2：修复后必须重新验证——验证类调用增加（损坏/失败结论不固化，新证据参与判定）
  const secondCalls = f_validationCalls();
  assert.ok(secondCalls.length > firstCalls.length,
    `证据修复后必须重新验证（修复前 ${firstCalls.length} 次 → 修复后 ${secondCalls.length} 次）`);
  // 预期 3：结论按新证据更新——原因不再是「无法读取或格式损坏」，而是按内容的重新核验结论
  const viewsAfter = f_legacyViews(second.json);
  assert.deepEqual(viewsAfter.map((v) => v.itemId), [ITEM_C], `修复后遗留条目应仍呈现（实际：${JSON.stringify(viewsAfter)}）`);
  assert.ok(!String(viewsAfter[0].reason).includes('无法读取或格式损坏')
    && String(viewsAfter[0].reason).includes('需重新核验'),
  `修复后结论应按新证据重新判定（实际：${viewsAfter[0].reason}）`);
});
