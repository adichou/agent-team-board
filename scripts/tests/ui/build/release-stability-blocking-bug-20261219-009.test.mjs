// BUG-20261219-009 版本计划同步检查 Git 阻塞看板：黑盒用例经 lite 链驱动生产服务（进程内 serve），
// 观察面为 git 命令调用账本（lite-cmd-mgr t_onRun 对 merge-base 计数）与 /api/build/state、
// /api/new、/api/item/<id>/status、条目文档接口的真实返回。覆盖：读取版本清单的合入判定
// Git 查询次数有界、不随版本数 / 条目数 / 关联提交数增长（README SC-1 / SC-5 / SC-7）、
// 新建条目与状态流转在稳定性判定等待 Git 期间即可返回且条目详情可读（SC-2 / SC-6 / SC-8）、
// 判定口径保持不变（SC-3，含 Git 失败安全侧的护栏用例 SC-04，不登记进条目用例）。
// SC-4（CLI 合回自愈与发布检查不重复创建）由 BUG-20261219-001 条目用例覆盖，本单不改口径。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_STALE_AT = '2026-12-18T11:54:41.712Z';
const f_DOC_ENDPOINT = (id) => `/api/item/${encodeURIComponent(id)}/doc/README.md`;
const f_VERSION_FILE = (bld) => `${i_BOARD_ROOT}/runtime/builds/versions/${bld}/version.json`;

// 私有：内存 Git 真实执行一步，失败即装配失败。
function f_git(args, why) {
  const r = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, `装配：内存 Git ${args.join(' ')} 应成功（${why}）：${r.stderr}`);
}

// 私有：给条目补一条归属提交（主题末尾单号，与生产归因口径同源），落点为当前分支 dev；
// 每次 提交写入一个独立小文件（lite git 无 --allow-empty，提交需有内容变化）。
function f_commitFor(itemId, seq) {
  liteFs.mkdirSync(`${i_PROJECT_ROOT}/commits`, { recursive: true });
  liteFs.writeFileSync(`${i_PROJECT_ROOT}/commits/${itemId}-${seq}.txt`, `样例实现${seq} ${itemId}\n`);
  f_git(['add', '--', `commits/${itemId}-${seq}.txt`], `暂存条目 ${itemId} 关联提交 ${seq}`);
  f_git(['commit', '-m', `feat: 样例实现${seq} ${itemId}`], `条目 ${itemId} 关联提交 ${seq}`);
}

// 私有：装配样例世界——看板骨架 + 指定条目 + 若干未发布版本计划（stability 缺省为陈旧未稳定判定），
// 内存 Git dev 基线与条目关联提交（提交装配在开板前的 setup 内完成）。commitSteps 为装配钩子数组，
// 在基线提交后依次执行（可补条目提交或切分支）。
function f_world(t, { items = [], versions = [], commitSteps = [] } = {}) {
  return i_openBoard(t, i_boardData({
    items,
    git: false,
    seed(fs) {
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`,
        JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency: 1 } }));
      for (const v of versions) {
        fs.writeFileSync(f_VERSION_FILE(v.bld), `${JSON.stringify({
          id: v.bld, version: v.version, name: '', description: '', status: 'draft', targetBranch: 'main',
          items: [], createdAt: f_STALE_AT, updatedAt: f_STALE_AT,
          stability: v.stability ?? { stable: false, reasons: ['陈旧未稳定判定'], at: f_STALE_AT },
          checkReqs: [],
        }, null, 2)}\n`);
      }
    },
    setup({ fs }) {
      fs.writeTextFile(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
      f_git(['init', '-b', 'dev'], '初始化 dev 基线');
      f_git(['add', '-A', '--', '.'], '暂存基线');
      f_git(['commit', '-m', 'chore: 样例项目基线 BUG-20261219-009'], '提交基线');
      commitSteps.forEach((step, i) => step(`装配步骤 ${i + 1}`));
    },
  }));
}

// 私有：构造「每个条目 n 条归属提交」的装配钩子（主题末尾单号，与生产归因口径同源）。
function f_commitsFor(items, perItem = 1) {
  return items.map((it, i) => () => {
    for (let k = 0; k < perItem; k += 1) f_commitFor(it.id, i * perItem + k + 1);
  });
}

// 私有：判定一次 git 调用是否为 merge-base（只读子命令会被生产代码前置 --no-optional-locks，
// 子命令不一定在 argv[0]，按 argv 是否包含该子命令判定）。
function f_isMergeBase(call) {
  return call.argv.includes('merge-base');
}

// 私有：在 git 命令账本上开启 merge-base 计数窗口执行操作（钩子经 t.after 登记复位），返回计数。
function f_countMergeBaseDuring(t, fn) {
  let count = 0;
  const git = mgr.command('git');
  git.t_onRun((call) => {
    if (f_isMergeBase(call)) count += 1;
    return undefined;
  });
  t.after(() => { git.t_onRun(null); });
  return Promise.resolve().then(fn).then(() => count);
}

// 私有：开启 merge-base 计数窗口（钩子经 t.after 登记复位），返回停止计数并撤钩子的函数。
function f_openMergeBaseWindow(t) {
  let count = 0;
  const git = mgr.command('git');
  git.t_onRun((call) => {
    if (f_isMergeBase(call)) count += 1;
    return undefined;
  });
  t.after(() => { git.t_onRun(null); });
  return () => count;
}

// 私有：读版本清单接口（GET /api/build/state，版本计划读取的真实入口）。
async function f_apiVersions(f) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  return res.json.versions || [];
}

// 私有：读版本计划落盘文件（独立观测稳定性判定结果）。
function f_readVersion(f, bld) {
  return JSON.parse(f.environment.fs.readTextFile(f_VERSION_FILE(bld)));
}

// 私有：读条目文档接口（条目详情加载的真实入口）。
async function f_itemDoc(f, id) {
  const res = await f.environment.http.request('GET', f_DOC_ENDPOINT(id));
  assert.equal(res.status, 200, `条目文档 ${id} 应可读，实得：${res.status}`);
  return String(res.json?.content || '');
}

/**
 * 场景：读取版本清单时合入判定的 Git 查询次数有界——重复读取不翻倍，条目数涨 100 倍也不涨（SC-1 / SC-5 / SC-7）。
 * 输入：【数据】10 个已合入条目（各 2 条关联提交）+ 2 个未发布版本计划；另装配 1000 个已合入条目（各 1 条关联提交）的对照世界。
 * 操作：GET /api/build/state 读取两次，分别在 merge-base 计数窗口内。
 * 预期：单次读取 merge-base 调用不超过小常数 10，两次读取次数相同；1000 条目世界读取调用同样不超过 10。
 * 单号：BUG-20261219-009
 */
test('SC-1 读取版本清单的合入判定 Git 查询次数有界且不随版本与条目数增长', async function testGitQueryCountBoundedAcrossVersionReads(t) {
  const items = Array.from({ length: 10 }, (_, i) => i_item(i + 1, { status: 'merged' }));
  // 装配：每个条目 2 条关联提交（共 20 条 dev 提交，逐提交同步检查今天要跑 2 版 × 20 次）
  const f = await f_world(t, {
    items,
    versions: [
      { bld: 'BLD-20261219-101', version: '2.0.2' },
      { bld: 'BLD-20261219-102', version: '2.0.3' },
    ],
    commitSteps: f_commitsFor(items, 2),
  });
  // 操作与预期：两次读取各自计数
  const first = await f_countMergeBaseDuring(t, () => f_apiVersions(f));
  const second = await f_countMergeBaseDuring(t, () => f_apiVersions(f));
  assert.ok(first <= 10, `单次读取版本清单（2 个版本、20 条关联提交）的 merge-base 调用应不超过小常数 10，实得：${first}`);
  assert.equal(second, first, `重复读取不应再次按版本逐提交判定（SC-1 查询次数不随版本数增加），实得：${second} vs ${first}`);
  // SC-7：1000 条目（各 1 条关联提交）时调用次数同样是同一小常数，不随条目数增长
  const large = Array.from({ length: 1000 }, (_, i) => i_item(i + 1, { status: 'merged' }));
  const f2 = await f_world(t, {
    items: large,
    versions: [{ bld: 'BLD-20261219-201', version: '3.0.0' }],
    commitSteps: f_commitsFor(large, 1),
  });
  const largeCount = await f_countMergeBaseDuring(t, () => f_apiVersions(f2));
  assert.ok(largeCount <= 10, `1000 条目读取版本清单的 merge-base 调用应仍不超过 10（SC-7 不随条目数增长），实得：${largeCount}`);
});

/**
 * 场景：新建条目接口在稳定性判定等待 Git 期间即可返回，期间条目详情仍可读（SC-2 / SC-6 / SC-8）。
 * 输入：【数据】10 个已合入条目（各 1 条关联提交）+ 1 个未发布版本计划。
 * 操作：在 merge-base 计数窗口内 POST /api/new 新建条目；返回后立即读新条目文档与版本清单。
 * 预期：新建 201 且窗口内 merge-base 调用为 0（判定不阻塞响应）；条目文档 200 且内容含标题；
 *       最终版本判定落盘为稳定（判定仍会完成、口径不变）。
 * 单号：BUG-20261219-009
 */
test('SC-6 新建条目接口在稳定性判定等待 Git 期间即可返回，条目详情同时可读', async function testNewItemReturnsBeforeStabilityJudgment(t) {
  const items = Array.from({ length: 10 }, (_, i) => i_item(i + 1, { status: 'merged' }));
  const f = await f_world(t, {
    items,
    versions: [{ bld: 'BLD-20261219-301', version: '2.1.0' }],
    commitSteps: f_commitsFor(items, 1),
  });
  // 操作：计数窗口内新建条目（今天该接口同步跑完全部逐提交判定后才返回）
  const mergeBaseCount = f_openMergeBaseWindow(t);
  const created = await f.environment.http.request('POST', '/api/new', { type: 'bug', title: '阻塞期间新建的缺陷', description: '验证新建条目不被稳定性判定阻塞。' });
  const mergeBaseDuring = mergeBaseCount();
  // 预期 1：创建成功且判定没有同步挡在响应前（SC-6 / SC-8）
  assert.equal(created.status, 201, `新建条目应成功，实得：${created.status} ${JSON.stringify(created.json)}`);
  assert.equal(mergeBaseDuring, 0, `新建条目响应前不应同步执行逐提交合入判定（实测 30 秒级阻塞来源），实得：${mergeBaseDuring} 次 merge-base`);
  // 预期 2：判定未完成期间条目详情（文档读取）即可返回且内容正确（SC-2）
  const newId = created.json?.id;
  assert.ok(newId, `新建回包应带条目编号，实得：${JSON.stringify(created.json)}`);
  const doc = await f_itemDoc(f, newId);
  assert.ok(doc.includes('阻塞期间新建的缺陷'), `新条目文档应含标题，实得：${doc.slice(0, 120)}`);
  // 预期 3：判定最终仍完成且口径不变——读版本清单后落盘为稳定、原因清空
  await f_apiVersions(f);
  const persisted = f_readVersion(f, 'BLD-20261219-301');
  assert.equal(persisted.stability?.stable, true, `判定最终应落盘为稳定，实得：${JSON.stringify(persisted.stability)}`);
  assert.deepEqual(persisted.stability?.reasons, [], `判定口径不变：无进行中条目时原因应为空，实得：${JSON.stringify(persisted.stability?.reasons)}`);
});

/**
 * 场景：条目状态流转接口在稳定性判定等待 Git 期间即可返回，判定口径保持「已计划即未稳定」（SC-2 / SC-3 / SC-6 / SC-8）。
 * 输入：【数据】10 个已合入条目（各 1 条关联提交）+ 1 个已接受条目 + 1 个落盘稳定判定的版本计划。
 * 操作：在 merge-base 计数窗口内把已接受条目流转为已计划；返回后读版本清单核对判定。
 * 预期：流转 200 且窗口内 merge-base 调用为 0；最终判定落盘为未稳定、原因恰好只列该已计划条目。
 * 单号：BUG-20261219-009
 */
test('SC-6 状态流转接口在稳定性判定等待 Git 期间即可返回且判定口径保持', async function testStatusTransitionReturnsBeforeStabilityJudgment(t) {
  const merged = Array.from({ length: 10 }, (_, i) => i_item(i + 1, { status: 'merged' }));
  const accepted = i_item(20, { status: 'accepted' });
  const f = await f_world(t, {
    items: [...merged, accepted],
    versions: [{ bld: 'BLD-20261219-401', version: '2.2.0', stability: { stable: true, reasons: [], at: f_STALE_AT } }],
    commitSteps: f_commitsFor(merged, 1),
  });
  // 操作：计数窗口内状态流转 accepted → planned
  const mergeBaseCount = f_openMergeBaseWindow(t);
  const moved = await f.environment.http.request('POST', `/api/item/${encodeURIComponent(accepted.id)}/status`, { to: 'planned' });
  const mergeBaseDuring = mergeBaseCount();
  // 预期 1：流转成功且判定没有同步挡在响应前（SC-6 / SC-8）
  assert.equal(moved.status, 200, `状态流转应成功，实得：${moved.status} ${JSON.stringify(moved.json)}`);
  assert.equal(mergeBaseDuring, 0, `状态流转响应前不应同步执行逐提交合入判定，实得：${mergeBaseDuring} 次 merge-base`);
  // 预期 2（SC-3 判定口径保持）：判定最终完成，结果与现行规则一致——未稳定、原因恰好只列该已计划条目
  const versions = await f_apiVersions(f);
  assert.equal(versions[0]?.stability?.stable, false, `存在已计划条目时版本应判未稳定，实得：${JSON.stringify(versions[0]?.stability)}`);
  assert.deepEqual(versions[0]?.stability?.reasons, [`${accepted.id}（已计划）`], `原因应恰好只列已计划条目，实得：${JSON.stringify(versions[0]?.stability?.reasons)}`);
  const persisted = f_readVersion(f, 'BLD-20261219-401');
  assert.equal(persisted.stability?.stable, false, `判定应落盘为未稳定，实得：${JSON.stringify(persisted.stability)}`);
});

/**
 * 场景：合入判定口径与 Git 失败安全侧保持不变（护栏用例，不登记进条目用例）——
 * dev 可达才算已合入、不可达 / 无关联提交不算、merge-base 失败视为未合入、恢复后读取自愈（SC-3）。
 * 输入：【数据】条目 A（1 条 dev 提交）、条目 B（1 条 side 分支提交）、条目 C（无关联提交），均为开发中已上报形态。
 * 操作：读版本清单核对原因；注入 merge-base 失败再读（A 也被判未合入）；解除后再读（A 自愈回候选）。
 * 预期：三个阶段的原因清单与版本候选范围分别符合现行规则。
 * 单号：BUG-20261219-009
 */
test('SC-04 护栏：合入判定口径与 Git 失败安全侧保持不变', async function testMergedVerdictRulesPreserved(t) {
  const onDev = i_item(1, { status: 'in-progress', agentCompletedAt: '2026-12-18T09:00:00.000Z' });
  const offDev = i_item(2, { status: 'in-progress', agentCompletedAt: '2026-12-18T09:00:00.000Z' });
  const noCommit = i_item(3, { status: 'in-progress' });
  const f = await f_world(t, {
    items: [onDev, offDev, noCommit],
    versions: [{ bld: 'BLD-20261219-501', version: '2.3.0' }],
    commitSteps: [
      () => f_commitFor(onDev.id, 1),
      // 装配：B 的关联提交落在 side 分支（dev 不可达）
      () => { f_git(['switch', '-c', 'side'], '开出 side 分支'); },
      () => f_commitFor(offDev.id, 2),
      () => { f_git(['switch', 'dev'], '切回 dev'); },
    ],
  });
  // 预期 1：现行口径——A 已合入（进候选、不进原因），B / C 未合入（进原因、不进候选）
  let versions = await f_apiVersions(f);
  assert.deepEqual(versions[0]?.stability?.reasons,
    [`${offDev.id}（开发中已上报未合入）`, `${noCommit.id}（开发中）`],
    `原因应恰列 B / C，实得：${JSON.stringify(versions[0]?.stability?.reasons)}`);
  assert.deepEqual((versions[0]?.items || []).map((it) => it.itemId), [onDev.id],
    `版本候选应只含已合入的 A，实得：${JSON.stringify(versions[0]?.items)}`);
  // 预期 2：Git 失败安全侧——A 也被判未合入（进原因、退出候选）。BUG-20261219-009 起可达判定
  // 批量化（一次 rev-list 取 dev 可达集合），失败注入从逐提交 merge-base 改为命中可达性查询
  //（rev-list / merge-base 均拦），断言语义不变：查询失败一律按未合入处理。
  const git = mgr.command('git');
  git.t_onRun((call) => ((call.argv.includes('merge-base') || call.argv.includes('rev-list'))
    ? { status: 1, stdout: '', stderr: 'fatal: 注入的可达性查询失败（样例世界）' }
    : undefined));
  t.after(() => { git.t_onRun(null); });
  versions = await f_apiVersions(f);
  assert.deepEqual(versions[0]?.stability?.reasons,
    [`${onDev.id}（开发中已上报未合入）`, `${offDev.id}（开发中已上报未合入）`, `${noCommit.id}（开发中）`],
    `Git 失败时 A 也应按未合入处理，实得：${JSON.stringify(versions[0]?.stability?.reasons)}`);
  // 预期 3：解除故障后读取自愈——A 回到候选、退出原因
  git.t_onRun(null);
  versions = await f_apiVersions(f);
  assert.deepEqual(versions[0]?.stability?.reasons,
    [`${offDev.id}（开发中已上报未合入）`, `${noCommit.id}（开发中）`],
    `解除故障后 A 应自愈回已合入，实得：${JSON.stringify(versions[0]?.stability?.reasons)}`);
  assert.deepEqual((versions[0]?.items || []).map((it) => it.itemId), [onDev.id],
    `自愈后版本候选应重新只含 A，实得：${JSON.stringify(versions[0]?.items)}`);
});
