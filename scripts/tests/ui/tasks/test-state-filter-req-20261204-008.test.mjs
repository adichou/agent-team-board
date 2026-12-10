// REQ-20261204-008 AI 测试把条目上报为「测试中 / 已测试」——已测试条目过滤与看板状态一致性的黑盒用例。
// 装配：非 Git 项目；一条已合回完成（testState=tested 形态的账本种子）与一条未测的待测试条目；
// 真实页面 + 生产前后端 + 真实 atb CLI 领取（lite 链，装配见 scripts/tests/lib/lite-board.mjs，
// 对齐 test-loop-panel-req-20260908-024 的世界形态）。
// 断言只看页面可见控件、/api/board 载荷与 CLI 输出，不读产品源码、不替换业务函数。
// 队列过滤是既有行为（断言守护），徽标与 testState 尚未实现：本用例按规格预期跑红，作为开发输入。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { fileURLToPath } from 'node:url';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';
import { i_lane } from '../../lib/req-selectors.mjs';

const f_ATB_CLI = fileURLToPath(new URL('../../../atb.mjs', import.meta.url));
const f_TEST_RUNS = `${i_BOARD_ROOT}/runtime/test/runs`;

// 私有：一条「待测试」条目（in-progress 且已上报）；number 越小上报越早。
function f_reported(number, overrides = {}) {
  const reportedAt = `2026-12-04T01:0${number}:00.000Z`;
  return i_item(number, {
    id: `REQ-20261204-${String(770 + number).padStart(3, '0')}`, title: `待测试条目 ${number}`, status: 'in-progress',
    agentCompletedAt: reportedAt,
    lastReport: { at: reportedAt, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null },
    ...overrides,
  });
}

// 私有：一条已合回完成的 AI 测试运行账本记录（phase=done 且 merge=committed，上报时间与条目一致）。
function f_doneRun(itemId, itemTitle, at, runId) {
  return {
    version: 1, runId, itemId, type: 'requirement', itemTitle, owner: 'qa-seed', executor: 'subagent',
    phase: 'done', createdAt: at, startedAt: null, finishedAt: at, completedAt: at,
    reportedAt: at, reason: null, summary: '补了 2 条用例，全部绿灯', issues: [], existingCaseRefs: [],
    claim: null, worktree: null, targetBranch: null, cases: [], counts: { green: 2, red: 0 },
    merge: { status: 'committed', commits: [], reason: null, at, attempts: 1 },
    mergeBackDeferred: null, transition: { status: 'stayed-in-test', at }, attempts: [],
  };
}

// 私有：经 lite 虚拟子进程执行真实 atb 入口（与调度会话同边界），返回退出码与输出。
async function f_atb(args) {
  const proc = liteChildProcess.spawn('node', [f_ATB_CLI, ...args], { cwd: i_PROJECT_ROOT });
  let stdout = '';
  let stderr = '';
  proc.stdout.on('data', (chunk) => { stdout += String(chunk); });
  proc.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const closed = await liteChildProcess.waitForClose(proc);
  return { ...closed, stdout, stderr };
}

// 私有：读 /api/board 载荷（默认项目的公开只读接口，页面同源）。
async function f_boardJson(f) {
  const response = await f.page.request.get(new URL('/api/board', f.page.url()).href);
  assert.equal(response.status(), 200, 'GET /api/board 应成功返回');
  return response.json();
}

// 私有：带自动等待的文案断言——playwright expect 失败的错误码是 ERR_TEST_FAILURE，转成
// ERR_ASSERTION（红灯核验要求断言码）；等待与比较仍由 expect 真实执行，通过时不产生任何断言。
async function f_expectText(locator, text, message) {
  try {
    await expect(locator, message).toHaveText(text);
  } catch (error) {
    assert.fail(`${message}：${String(error?.message || error).split('\n').slice(0, 12).join(' | ')}`);
  }
}

/**
 * 场景：SPEC-05 已测试条目过滤——AI 测试领取跳过已测试条目，且看板徽标与队列口径一致；徽标随轮询更新。
 * 输入：【账本】条目 T 有已合回完成的运行（testState 应为 tested）、条目 U 无运行记录；【页面】打开看板待测试档；
 * 【CLI】atb test check --json 核对计数后，执行 atb test next --by qa-refine-8 --json 领取。
 * 预期 1：T 卡片显示「已测试」徽标、U 卡片无徽标；预期 2：check 计数为待测试 2、可领 1（已测试的 T 不算可领）；
 * 预期 3：next 领到 U 而不是更早上报的 T（已测试过滤）；预期 4：领取后不刷新页面，U 卡片经轮询出现「测试中」徽标、
 * T 保持「已测试」，/api/board 里 T 的 testState 为 tested、U 为 testing。
 * 单号：REQ-20261204-008。
 */
test('SPEC-05 SC-07 领取跳过已测试条目且看板状态一致', async function test_spec05_sc07_领取跳过已测试条目且看板状态一致(t) {
  // 输入：T（已合回完成）与 U（未测）两条待测试条目
  const tested = f_reported(1);
  const untested = f_reported(2);
  const f = await i_openBoard(t, i_boardData({
    git: false,
    items: [tested, untested],
    seed(fs) {
      fs.mkdirSync(`${f_TEST_RUNS}/run-20261204-021000-t001`, { recursive: true });
      fs.writeFileSync(`${f_TEST_RUNS}/run-20261204-021000-t001/run.json`, JSON.stringify(f_doneRun(tested.id, tested.title, tested.agentCompletedAt, 'run-20261204-021000-t001')));
    },
  }));
  await i_lane(f, 'confirming');
  const rowT = f.page.locator(`#reqList .req-row[data-id="${tested.id}"]`);
  const rowU = f.page.locator(`#reqList .req-row[data-id="${untested.id}"]`);
  // 预期 1：T 显示「已测试」徽标，U 无徽标（待测试由档位名表达）
  await f_expectText(rowT.locator('.flag'), '已测试', `${tested.id} 卡片应显示已测试徽标（当前实现没有徽标）`);
  assert.equal(await rowU.locator('.flag').count(), 0, `${untested.id} 未领取时不应有状态徽标`);
  // 输入：CLI 核对队列计数
  const check = await f_atb(['test', 'check', '--json']);
  assert.equal(check.code, 0, `队列核对应成功：${check.stderr}`);
  const checkView = JSON.parse(check.stdout);
  // 预期 2：计数把已测试的 T 从可领里剔除
  assert.equal(checkView.counts.total, 2, `待测试总数应为 2：${check.stdout}`);
  assert.equal(checkView.counts.remaining, 1, `可领数应为 1（${tested.id} 已做过 AI 测试、不可领）：${check.stdout}`);
  // 输入：CLI 领取（自动队列，最旧优先）
  const claimed = await f_atb(['test', 'next', '--by', 'qa-refine-8', '--json']);
  assert.equal(claimed.code, 0, `领取应成功：${claimed.stdout} ${claimed.stderr}`);
  const receipt = JSON.parse(claimed.stdout);
  // 预期 3：领到未测的 U 而不是更早上报的 T
  assert.equal(receipt.itemId, untested.id, `应跳过已测试的 ${tested.id}、领到未测的 ${untested.id}：${claimed.stdout.slice(0, 300)}`);
  // 预期 4：不刷新页面，徽标随轮询更新且与接口载荷一致
  await f_expectText(rowU.locator('.flag'), '测试中', `${untested.id} 领取后卡片应经轮询显示测试中徽标（当前实现没有徽标）`);
  await f_expectText(rowT.locator('.flag'), '已测试', `${tested.id} 卡片应保持已测试徽标`);
  const data = await f_boardJson(f);
  const byId = new Map(data.items.map((it) => [it.id, it]));
  assert.equal(byId.get(tested.id)?.testState, 'tested', `${tested.id} 的 testState 应为 tested（当前实现不下发该字段）`);
  assert.equal(byId.get(untested.id)?.testState, 'testing', `${untested.id} 领取在途后 testState 应为 testing（当前实现不下发该字段）`);
});
