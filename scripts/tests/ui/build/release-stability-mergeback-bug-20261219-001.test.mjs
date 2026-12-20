// BUG-20261219-001 CLI 合回后版本计划仍显示旧的未稳定判定：黑盒用例经 lite 链驱动生产前后端与
// 真实 CLI（atb serve 常驻 + mock agent 完整执行 loop/claim/report/receipt/autocommit 命令），
// 观察面为 /api/build/state 接口返回与 version.json 落盘（独立事实源，不读内部实现）。
// 覆盖：普通上报收口合回后重判定落盘（README EXPECT-01 SC-01）、合回失败后 autocommit 重试成功
// 同样重判（EXPECT-01 SC-02）、仍有进行中条目时原因跟随剩余条目（EXPECT-01 SC-03）、变稳定创建
// 发布检查需求一次且重试与重复读取不重复创建（EXPECT-04 SC-04）、稳定性判定失败不影响合回结果
// 且读取自愈（EXPECT-02/03 SC-05）、读取补判定自愈陈旧判定（EXPECT-03 SC-06）；SC-07 为护栏
// 用例（判定一致时读取不改写落盘），不登记进条目用例。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'merge-dev';
const f_VERSION = '3.1.0';
const f_BLD = 'BLD-20261218-001';
const f_VERSION_FILE = `${i_BOARD_ROOT}/runtime/builds/versions/${f_BLD}/version.json`;
const f_STALE_AT = '2026-12-18T11:54:41.712Z';

// 私有：陈旧的未稳定判定种子（复现真实案例形态：原因点名当时已接受的条目，时间停在合回前）。
function f_staleVerdict(reasonItemId) {
  return { stable: false, reasons: [`${reasonItemId}（已接受）`], at: f_STALE_AT };
}

// 私有：装配样例世界——内存 Git dev 基线、开发并发度（缺省 1：上报收口即合回，与现行串行流程
// 一致；SC-02 传 3 复现并发模式延迟合回）、未发布（计划中）版本计划带指定 stability 判定与 checkReqs 留痕。
function f_world(t, { items, stability, checkReqs = [], devConcurrency = 1 } = {}) {
  return i_openBoard(t, i_boardData({
    items,
    git: false,
    seed(fs) {
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/dispatch/settings.json`,
        JSON.stringify({ version: 1, counters: { batch: 0, run: 0 }, codex: { devConcurrency } }));
      fs.writeFileSync(f_VERSION_FILE, `${JSON.stringify({
        id: f_BLD, version: f_VERSION, name: '', description: '', status: 'draft', targetBranch: 'main',
        items: [], createdAt: f_STALE_AT, updatedAt: f_STALE_AT, stability, checkReqs,
      }, null, 2)}\n`);
    },
    setup({ fs }) {
      fs.writeTextFile(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
      const git = (args, why) => {
        const r = liteChildProcess.spawnSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
        assert.equal(r.status, 0, `装配：内存 Git ${args.join(' ')} 应成功（${why}）：${r.stderr}`);
      };
      git(['init', '-b', 'dev'], '初始化 dev 基线');
      git(['add', '-A', '--', '.'], '暂存基线');
      git(['commit', '-m', 'chore: 样例项目基线 BUG-20261219-001'], '提交基线');
    },
  }));
}

// 私有：模拟开发子代理完成一个条目的领取、工作区实现与上报（不经收口回执），返回运行号。
async function f_devFlow(itemId) {
  const run = await f_agent.json(['loop', 'next', '--by', f_OWNER]);
  assert.equal(run.itemId, itemId, `装配：应领取目标条目 ${itemId}，实得：${run.itemId}`);
  await f_agent.call(['claim', itemId, '--by', f_OWNER, '--run', run.runId]);
  const worktree = (await f_agent.json(['show', itemId])).worktree;
  assert.equal(typeof worktree?.path, 'string', `装配：${itemId} 认领后应有独立工作区路径`);
  liteFs.mkdirSync(`${worktree.path}/src`, { recursive: true });
  liteFs.writeFileSync(`${worktree.path}/src/feat.js`, `export const feat = '${itemId}';\n`);
  await f_agent.call(['report', itemId, '--framework', 'node --test', '--summary', '实现完成', '--by', f_OWNER, '--run', run.runId]);
  return run.runId;
}

// 私有：收口回执（并发度 1 世界里当场合回），返回回执 JSON（含 autoCommit 结果）。
async function f_receipt(runId) {
  return f_agent.json(['run', 'receipt', runId, '--result', 'reported', '--report-ref', 'test-report.md']);
}

// 私有：读条目状态文件（独立观测合回落账结果）。
function f_state(f, id) {
  return JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${id}.json`));
}

// 私有：读版本计划落盘文件（独立观测稳定性判定结果，与接口返回互相印证）。
function f_readVersion(f) {
  return JSON.parse(f.environment.fs.readTextFile(f_VERSION_FILE));
}

// 私有：读版本清单接口（GET /api/build/state，版本计划「基本信息」打开时的真实读取入口）。
async function f_apiVersions(f) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  return res.json.versions || [];
}

// 私有：看板里形如「<版本号> 发布检查第 N 次」的需求标题清单（读状态目录，独立观测）。
function f_checkTitles(f) {
  const re = new RegExp(`^${f_VERSION.replaceAll('.', '\\.')} 发布检查第 \\d+ 次$`);
  return f.environment.fs.listDir(`${i_BOARD_ROOT}/runtime/status`)
    .map((name) => JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${name}`)))
    .map((it) => String(it.title || ''))
    .filter((title) => re.test(title));
}

/**
 * 场景：普通上报收口合回（回执当场合回）后，未发布版本按当前条目状态重新判定并落盘。
 * 输入：【数据】已计划条目一枚 + 落盘旧判定「未稳定、原因点名该条目」的版本计划；【Agent】领取、实现、上报、收口回执。
 * 预期：合回落账为 committed、条目置为已合入；version.json 重判为稳定、原因清空、判定时间更新。
 * 单号：BUG-20261219-001
 */
test('SC-01 普通上报收口合回后版本按当前条目状态重新判定落盘', async function testStabilityRejudgedAfterPlainMergeBack(t) {
  // 输入：已计划条目 + 陈旧未稳定判定的未发布版本计划
  const item = i_item(1, { status: 'planned' });
  const f = await f_world(t, { items: [item], stability: f_staleVerdict(item.id) });
  const runId = await f_devFlow(item.id);
  const receipt = await f_receipt(runId);
  // 预期 1：合回真实落账、条目置为已合入（合回结果不受稳定性处理影响）
  assert.equal(receipt.autoCommit?.status, 'committed', `上报收口应合回成功，实得：${JSON.stringify(receipt.autoCommit)}`);
  assert.equal(f_state(f, item.id).status, 'merged', `合回成功后条目应置为已合入，实得：${f_state(f, item.id).status}`);
  // 预期 2：未发布版本重判为稳定并落盘（项目已无进行中条目），旧原因清空、判定时间更新
  const persisted = f_readVersion(f);
  assert.equal(persisted.stability?.stable, true, `合回后版本应重判为稳定，实得：${JSON.stringify(persisted.stability)}`);
  assert.deepEqual(persisted.stability?.reasons, [], `旧判定里已合回条目的原因应清空，实得：${JSON.stringify(persisted.stability?.reasons)}`);
  assert.notEqual(persisted.stability?.at, f_STALE_AT, '落盘判定时间应更新为合回后的重判定时间');
});

/**
 * 场景：合回失败后 run autocommit 重试成功（真实案例路径：并发模式延迟合回，loop mergeback 首次失败、
 * 随后 run autocommit 重试成功），同样重新判定落盘。
 * 输入：【数据】同 SC-01，开发并发度 3（上报只登记待合回）；【Agent】上报收口后注入 git commit 失败跑
 * loop mergeback，恢复后 autocommit 重试。
 * 预期：首轮合回失败不触发重判定（旧判定原样）；重试落账 committed、条目已合入后重判为稳定、原因清空。
 * 单号：BUG-20261219-001
 */
test('SC-02 合回失败后 autocommit 重试成功同样重新判定落盘', async function testStabilityRejudgedAfterAutocommitRetry(t) {
  const item = i_item(1, { status: 'planned' });
  const f = await f_world(t, { items: [item], stability: f_staleVerdict(item.id), devConcurrency: 3 });
  const runId = await f_devFlow(item.id);
  // 输入：并发模式收口只登记待合回（不触发重判定），随后注入合回提交失败跑 loop mergeback
  const receipt = await f_receipt(runId);
  assert.equal(receipt.autoCommit?.status, 'deferred', `装配：并发模式收口应延迟合回，实得：${JSON.stringify(receipt.autoCommit)}`);
  assert.equal(f_readVersion(f).stability?.stable, false, '延迟合回登记不应触发稳定性重判定');
  mgr.command('git').t_onRun((call) => (call.argv[0] === 'commit'
    ? { status: 1, stdout: '', stderr: 'fatal: 注入的合回提交失败（样例世界）' }
    : undefined));
  let first;
  try {
    first = await f_agent.json(['loop', 'mergeback', '--by', f_OWNER]);
  } finally {
    mgr.command('git').t_onRun(null);
  }
  // 基线：首轮合回失败、条目未合入，旧判定不触发重判定
  const failedRound = (first.results || []).find((r) => r.runId === runId);
  assert.equal(failedRound?.state, 'failed', `装配：首轮合回应注入失败，实得：${JSON.stringify(first.results)}`);
  assert.equal(f_state(f, item.id).status, 'in-progress', `装配：首轮合回失败条目应保持开发中，实得：${f_state(f, item.id).status}`);
  assert.equal(f_readVersion(f).stability?.stable, false, '合回失败不应触发稳定性重判定');
  // 输入：autocommit 重试合回（真实案例的处理入口）
  const retried = await f_agent.json(['run', 'autocommit', runId]);
  // 预期：重试落账成功、条目置为已合入，版本重判为稳定、原因清空
  assert.equal(retried.autoCommit?.status, 'committed', `重试合回应成功，实得：${JSON.stringify(retried.autoCommit)}`);
  assert.equal(f_state(f, item.id).status, 'merged', `重试合回后条目应置为已合入，实得：${f_state(f, item.id).status}`);
  const persisted = f_readVersion(f);
  assert.equal(persisted.stability?.stable, true, `重试合回后版本应重判为稳定，实得：${JSON.stringify(persisted.stability)}`);
  assert.deepEqual(persisted.stability?.reasons, [], `重试合回后旧原因应清空，实得：${JSON.stringify(persisted.stability?.reasons)}`);
});

/**
 * 场景：合回后仍有其他进行中条目时，版本保持未稳定且原因只列剩余条目。
 * 输入：【数据】已计划条目 A（走合回流）+ 开发中条目 B（不动）；【Agent】完成 A 的上报收口合回。
 * 预期：合回后 stable 仍为 false，reasons 只含 B（开发中），已合回的 A 不再出现在原因里。
 * 单号：BUG-20261219-001
 */
test('SC-03 合回后仍有进行中条目时原因跟随剩余条目', async function testStabilityReasonsTrackRemainingItems(t) {
  const itemA = i_item(1, { status: 'planned' });
  const itemB = i_item(2, { status: 'in-progress' });
  const f = await f_world(t, { items: [itemA, itemB], stability: f_staleVerdict(itemA.id) });
  const runId = await f_devFlow(itemA.id);
  const receipt = await f_receipt(runId);
  assert.equal(receipt.autoCommit?.status, 'committed', `装配：条目 A 应合回成功，实得：${JSON.stringify(receipt.autoCommit)}`);
  // 预期：保持未稳定，原因只列剩余开发中的 B，已合回的 A 被移除
  const persisted = f_readVersion(f);
  assert.equal(persisted.stability?.stable, false, `仍有开发中条目时应保持未稳定，实得：${JSON.stringify(persisted.stability)}`);
  assert.deepEqual(persisted.stability?.reasons, [`${itemB.id}（开发中）`], `原因应只列剩余开发中条目，实得：${JSON.stringify(persisted.stability?.reasons)}`);
});

/**
 * 场景：合回使版本从不稳定变为稳定时，发布检查需求按既有规则创建一次；合回重试与重复读取不重复创建。
 * 输入：【数据】已计划条目 + 已有第 1 次发布检查需求与 checkReqs 留痕的版本计划；【Agent】完成合回，重跑 autocommit，读两次版本清单。
 * 预期：恰好创建一条「第 2 次」发布检查需求，checkReqs 留痕 [1, 2]；重试（幂等跳过）与重复读取后仍只有一条。
 * 单号：BUG-20261219-001
 */
test('SC-04 变稳定创建发布检查需求一次，重试与重复读取不重复创建', async function testCheckRequirementCreatedOnceAcrossRetriesAndReads(t) {
  const item = i_item(1, { status: 'planned' });
  const firstCheck = i_item(30, { status: 'submitted', title: `${f_VERSION} 发布检查第 1 次` });
  const f = await f_world(t, {
    items: [item, firstCheck],
    stability: f_staleVerdict(item.id),
    checkReqs: [{ seq: 1, itemId: firstCheck.id, basis: 'merged-items', at: f_STALE_AT }],
  });
  const runId = await f_devFlow(item.id);
  const receipt = await f_receipt(runId);
  assert.equal(receipt.autoCommit?.status, 'committed', `装配：条目应合回成功，实得：${JSON.stringify(receipt.autoCommit)}`);
  // 预期 1：不稳定变稳定按既有规则创建第 2 次发布检查需求，恰好一条，checkReqs 留痕两次
  const countSecond = () => f_checkTitles(f).filter((title) => title === `${f_VERSION} 发布检查第 2 次`).length;
  assert.equal(countSecond(), 1, `应恰好创建一条第 2 次发布检查需求，实得：${f_checkTitles(f).join('、')}`);
  assert.deepEqual(f_readVersion(f).checkReqs?.map((r) => r.seq), [1, 2], `版本计划 checkReqs 应留痕两次发布检查，实得：${JSON.stringify(f_readVersion(f).checkReqs)}`);
  // 预期 2：合回重试幂等跳过、重复读取版本清单，都不再重复创建
  const retried = await f_agent.json(['run', 'autocommit', runId]);
  assert.equal(retried.autoCommit?.status, 'skipped', `已合回运行的重试应幂等跳过，实得：${JSON.stringify(retried.autoCommit)}`);
  await f_apiVersions(f);
  await f_apiVersions(f);
  assert.equal(countSecond(), 1, `重试与重复读取后仍应只有一条第 2 次发布检查需求，实得：${f_checkTitles(f).join('、')}`);
});

/**
 * 场景：合回期间稳定性判定失败（注入 version.json 读取错误），合回结果不受影响，旧判定由下一次读取自愈。
 * 输入：【数据】同 SC-01；【Agent】收口合回期间注入判定读取失败，合回后解除并读版本清单。
 * 预期：合回仍 committed、条目已合入、旧判定原样遗留；读取补判定为稳定并落盘、原因清空。
 * 单号：BUG-20261219-001
 */
test('SC-05 稳定性判定失败不影响合回结果，读取补判定自愈', async function testMergeBackSucceedsWhenStabilityJudgmentFails(t) {
  const item = i_item(1, { status: 'planned' });
  const f = await f_world(t, { items: [item], stability: f_staleVerdict(item.id) });
  const runId = await f_devFlow(item.id);
  // 输入：合回期间注入 version.json 读取失败（模拟稳定性判定/落盘失败），合回结束后解除
  const removeFault = liteFs.t_inject({ op: 'readFileSync', path: f_VERSION_FILE, code: 'EACCES' });
  let receipt;
  try {
    receipt = await f_receipt(runId);
  } finally {
    removeFault();
  }
  // 预期 1：合回仍真实成功、条目置为已合入，旧判定原样遗留等待自愈
  assert.equal(receipt.autoCommit?.status, 'committed', `稳定性判定失败时合回仍应成功，实得：${JSON.stringify(receipt.autoCommit)}`);
  assert.equal(f_state(f, item.id).status, 'merged', `稳定性失败不应影响条目置为已合入，实得：${f_state(f, item.id).status}`);
  assert.equal(f_readVersion(f).stability?.stable, false, '判定失败时旧判定应原样遗留');
  // 预期 2：下一次读取版本清单补判定自愈，接口返回与落盘都更新为稳定、原因清空
  const versions = await f_apiVersions(f);
  assert.equal(versions[0]?.stability?.stable, true, `读取应补判定为稳定，实得：${JSON.stringify(versions[0]?.stability)}`);
  const persisted = f_readVersion(f);
  assert.equal(persisted.stability?.stable, true, `读取自愈应落盘稳定判定，实得：${JSON.stringify(persisted.stability)}`);
  assert.deepEqual(persisted.stability?.reasons, [], `自愈后旧原因应清空，实得：${JSON.stringify(persisted.stability?.reasons)}`);
});

/**
 * 场景：CLI 合回已完成（条目已合入）但落盘判定陈旧时，读取版本清单即补判定自愈（真实案例核心形态）。
 * 输入：【数据】已合入条目一枚 + 落盘旧判定「未稳定、原因点名该已合入条目」的版本计划；【操作】读版本清单。
 * 预期：接口返回稳定判定并落盘：stable 为 true、原因清空、判定时间更新。
 * 单号：BUG-20261219-001
 */
test('SC-06 读取版本清单补判定自愈陈旧的未稳定判定', async function testReadHealsStaleVerdictWithoutMerge(t) {
  const merged = i_item(1, { status: 'merged' });
  const f = await f_world(t, { items: [merged], stability: f_staleVerdict(merged.id) });
  // 基线：旧判定在盘、未稳定、点名已合入条目
  const before = f_readVersion(f);
  assert.equal(before.stability?.stable, false, '基线：落盘应为陈旧的未稳定判定');
  assert.deepEqual(before.stability?.reasons, [`${merged.id}（已接受）`], `基线：旧判定应点名已合入条目，实得：${JSON.stringify(before.stability?.reasons)}`);
  // 操作：读取版本清单（版本计划「基本信息」的真实读取入口）
  const versions = await f_apiVersions(f);
  // 预期：读取按当前条目状态补判定并落盘——稳定、原因清空、判定时间更新
  assert.equal(versions[0]?.stability?.stable, true, `读取应补判定为稳定，实得：${JSON.stringify(versions[0]?.stability)}`);
  const persisted = f_readVersion(f);
  assert.equal(persisted.stability?.stable, true, `补判定应落盘为稳定，实得：${JSON.stringify(persisted.stability)}`);
  assert.deepEqual(persisted.stability?.reasons, [], `补判定应清空旧原因，实得：${JSON.stringify(persisted.stability?.reasons)}`);
  assert.notEqual(persisted.stability?.at, f_STALE_AT, '落盘判定时间应更新为补判定时间');
});

/**
 * 场景：护栏——落盘判定与当前条目状态一致时，读取版本清单不改写落盘（读取不产生额外业务写入）。
 * 输入：【数据】已合入条目一枚 + 与当前状态一致的稳定判定（旧判定时间）版本计划；【操作】读版本清单。
 * 预期：接口返回稳定；version.json 的判定时间与版本记录更新时间保持种子旧值不变。
 * 单号：BUG-20261219-001
 */
test('SC-07 落盘判定与当前状态一致时读取不改写落盘（护栏）', async function testReadKeepsFreshVerdictUntouched(t) {
  const merged = i_item(1, { status: 'merged' });
  const f = await f_world(t, { items: [merged], stability: { stable: true, reasons: [], at: f_STALE_AT } });
  const versions = await f_apiVersions(f);
  assert.equal(versions[0]?.stability?.stable, true, '判定一致时接口应返回稳定');
  // 预期：一致路径零写入——判定时间与版本记录更新时间都不被读取改写
  const persisted = f_readVersion(f);
  assert.equal(persisted.stability?.at, f_STALE_AT, `判定一致时读取不应改写落盘判定时间，实得：${persisted.stability?.at}`);
  assert.equal(persisted.updatedAt, f_STALE_AT, `判定一致时读取不应改写版本记录更新时间，实得：${persisted.updatedAt}`);
});
