// REQ-20261204-007 AI 测试支持 10 个需求并发——面板并行展示的浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 装配：非 Git 项目；运行账本预置 A、B 两条在途（reserved）运行记录（形态与命令行领取产生的账本一致，
// 作为面板初始数据——多运行并行领取的 CLI 行为由命令行用例守护，本文件只验证面板如何呈现）。
// 断言先等概况渲染到稳定态（expect.poll 轮询当前实现也满足的条件），最终判定用 node:assert——
// 当前实现概况只有单条「当前条目」信息格、处理中恒为 1，下列预期按 REQ-20261204-007 SPEC-05 跑红。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

const f_TEST_DIR = `${i_BOARD_ROOT}/runtime/test`;
const f_LOOP_FILE = `${f_TEST_DIR}/loop.json`;

// 私有：一条「待测试」条目（in-progress 且已上报）。
function f_reported(number) {
  const reportedAt = `2026-12-04T01:0${number}:00.000Z`;
  return i_item(number, {
    id: `REQ-20261204-${String(770 + number).padStart(3, '0')}`, title: `待测试条目 ${number}`, status: 'in-progress',
    agentCompletedAt: reportedAt,
    lastReport: { at: reportedAt, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null },
  });
}

// 私有：一条在途（reserved）运行记录——字段形态与领取回执落盘的运行记录一致，精简到面板渲染所需。
function f_reservedRecord(itemId, title, { runId, at, owner }) {
  return {
    version: 1, runId, itemId, type: 'requirement', itemTitle: title, owner, executor: 'subagent',
    phase: 'reserved', createdAt: at, startedAt: null, finishedAt: null, completedAt: null, reportedAt: at,
    reason: null, summary: null, issues: [], existingCaseRefs: [], claim: null,
    worktree: null, targetBranch: null, cases: [], counts: { green: 0, red: 0 },
    merge: null, mergeBackDeferred: null, transition: null, attempts: [],
  };
}

/**
 * 场景：SPEC-05 面板并行展示——概况把在途运行以「当前运行」列表呈现，多个在途运行并列可见，计数行如实。
 * 输入：【页面】两条待测试条目 A、B；运行账本预置 A、B 两条在途运行记录（owner qa-1 / qa-2），本轮已开始。
 * 预期 1：概况同时列出 A、B 两个在途运行（两个条目编号均可见）；预期 2：计数行「处理中」为 2；
 * 预期 3：在途运行带各自的子代理会话标识（qa-1、qa-2）。
 * 单号：REQ-20261204-007（SC-05）。
 */
test('SPEC-05 SC-05 面板概况列出全部在途运行', async function test_spec05_sc05_面板概况列出全部在途运行(t) {
  const a = f_reported(1);
  const b = f_reported(2);
  const runA = f_reservedRecord(a.id, a.title, { runId: 'run-20261204-012000-ab01', at: '2026-12-04T01:20:00.000Z', owner: 'qa-1' });
  const runB = f_reservedRecord(b.id, b.title, { runId: 'run-20261204-012001-ab02', at: '2026-12-04T01:20:01.000Z', owner: 'qa-2' });
  const f = await i_openBoard(t, i_boardData({
    items: [a, b], git: false,
    seed(fs) {
      for (const run of [runA, runB]) {
        fs.mkdirSync(`${f_TEST_DIR}/runs/${run.runId}`, { recursive: true });
        fs.writeFileSync(`${f_TEST_DIR}/runs/${run.runId}/run.json`, JSON.stringify(run));
      }
      fs.writeFileSync(f_LOOP_FILE, JSON.stringify({ version: 1, aborted: false, startedAt: '2026-12-04T01:19:00.000Z', finishedAt: null }));
    },
  }));
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('#batchDrawer [data-bmode="test"]').click();
  const drawer = f.page.locator('#batchDrawer');
  const overview = drawer.locator('.task-pane[data-pane="overview"][data-pane-scope="test"]');
  // 等概况渲染出在途运行信息（当前实现也满足：单条「当前条目」信息格显示最新在途）
  await expect.poll(() => overview.innerText().then((text) => text.includes('已用时')), { timeout: 15_000, message: '概况应渲染出在途运行信息' }).toBe(true);
  const text = await overview.innerText();
  // 预期 1：全部在途运行并列可见（当前实现只显示最新一条当前条目——按规格跑红）
  assert.ok(text.includes(a.id), `概况应同时列出全部在途运行（缺 ${a.id}）：${text.slice(0, 400)}`);
  assert.ok(text.includes(b.id), `概况应同时列出全部在途运行（缺 ${b.id}）：${text.slice(0, 400)}`);
  // 预期 2：处理中计数为实际在途数（当前实现恒为 1——按规格跑红）
  assert.match(text, /处理中\s*2/, `计数行「处理中」应为在途运行数 2：${text.slice(0, 400)}`);
  // 预期 3：每个在途运行带各自的子代理会话标识
  assert.ok(text.includes('qa-1') && text.includes('qa-2'), `概况应列出各在途运行的子代理会话（qa-1 / qa-2）：${text.slice(0, 400)}`);
});
