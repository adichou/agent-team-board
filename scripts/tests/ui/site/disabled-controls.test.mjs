// 禁用控件视觉反馈（Status Board 全站通用维度）浏览器功能用例：真实页面与生产前后端，环境
// 边界使用 litenvi-node（lite 链）。覆盖面：通用 .btn:disabled 禁用态视觉（半透明 + not-allowed
// 光标，含 .btn.primary 变体——BUG-20260911-009 曾无任何视觉反馈）在开发/分析面板启动类按钮
// 上的用户可见形态；禁用时 title 原因保留。用例注释格式：用例上方一行「场景」；语句中「输入」
// 标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_BOARD_ROOT, i_boardData } from '../../lib/lite-board.mjs';
import { i_openDevelop, i_openRefine, i_seedRun } from '../../lib/batch-util.mjs';

// 读按钮的用户可见禁用态：computed opacity / cursor / class 列表 / title
const f_visualOf = (loc) => loc.evaluate((el) => {
  const s = getComputedStyle(el);
  return { opacity: Number(s.opacity), cursor: s.cursor, classes: el.className, title: el.getAttribute('title') || '' };
});

/** 场景：通用禁用态视觉契约——空开发面板「启动」禁用时半透明 + not-allowed 光标
 * （.btn.primary 变体经通用 .btn:disabled 规则接管，无须逐变体另写）。
 * 输入：空看板打开任务模块 AI 开发面板（无已计划候选）。
 * 预期：#devStart 禁用、title 说明保留；computed opacity ∈ (0,1)、cursor 为 not-allowed、
 * class 恒含通用 btn 与 primary 变体。
 * 单号 REQ-20261031-004；单号 BUG-20260911-009（来源 bug-btn-disabled-visual-20260911-009.test.mjs#C1、V1 devStart 段）。
 * 单号：REQ-20261031-004；BUG-20260911-009。 */
test('SC-SITE-07 空开发面板启动按钮禁用态视觉', async function test_SC_SITE_07_空开发面板启动按钮禁用态视觉(t) {
  // 输入：空看板进入 AI 开发面板
  const f = await i_openDevelop(t, i_boardData({ items: [] }));
  const btn = f.page.locator('#devStart');
  // 预期 1：按钮禁用且 title 原因保留
  await expect(btn, "按钮禁用且 title 原因保留：btn").toBeDisabled();
  const v = await f_visualOf(btn);
  assert.match(v.title, /暂无已计划候选/, `禁用时 title 原因保留：${v.title}`);
  // 预期 2：半透明 + not-allowed 光标（用户可见的禁用反馈）
  assert.ok(v.opacity > 0 && v.opacity < 1, `禁用态应为半透明（opacity=${v.opacity}）`);
  assert.equal(v.cursor, 'not-allowed', `禁用态应为 not-allowed 光标（cursor=${v.cursor}）`);
  // 预期 3：primary 变体经通用规则接管（同元素恒带 .btn）
  assert.match(v.classes, /\bbtn\b/, 'class 含通用 btn');
  assert.match(v.classes, /\bprimary\b/, 'class 含 primary 变体');
});

/** 场景：终态「启动新一轮」禁用态视觉——开发轮（#batchNext）与分析轮（#refineNext）空候选时
 * 禁用且视觉反馈与 title 原因保留，primary 变体同走通用规则。
 * REQ-20261201-012：批次账本取消——「已结束一轮」由 loop 运行记录（无 batchId、phase 终态）推导。
 * 输入：【文件】一条已上报的开发 loop 运行记录与一条已完成的分析 loop 运行记录（均无已计划/已接受候选）；
 * 【界面】分别打开 AI 开发 / AI 分析面板。
 * 预期：两按钮禁用、title 保留、半透明 + not-allowed、class 含 btn primary。
 * 单号 REQ-20261031-004；单号 BUG-20260911-009（来源 bug-btn-disabled-visual-20260911-009.test.mjs#V1 batchNext 段、V2）。
 * 单号：REQ-20261201-012；REQ-20261031-004；BUG-20260911-009。 */
test('SC-SITE-08 终态启动新一轮按钮禁用态视觉', async function test_SC_SITE_08_终态启动新一轮按钮禁用态视觉(t) {
  // 输入：开发——一条 reported 的 loop 运行记录、无已计划条目（队列已取空即本轮结束）
  const dev = await i_openDevelop(t, i_boardData({ items: [], seed(fs) {
    i_seedRun(fs, { phase: 'reported', omitFields: ['batchId'] });
  } }));
  const next = dev.page.locator('#batchNext');
  await expect(next, "SC-SITE-08 终态启动新一轮按钮禁用态视觉：next").toBeDisabled();
  // 预期 1：开发「启动新一轮」禁用 + title 原因保留 + 通用禁用态视觉
  const dv = await f_visualOf(next);
  assert.match(dv.title, /暂无已计划候选/, `禁用时 title 原因保留：${dv.title}`);
  assert.ok(dv.opacity > 0 && dv.opacity < 1, `开发轮禁用态应为半透明（opacity=${dv.opacity}）`);
  assert.equal(dv.cursor, 'not-allowed', `开发轮禁用态应为 not-allowed（cursor=${dv.cursor}）`);
  assert.match(dv.classes, /\bbtn primary\b/, '开发轮 class 含 btn primary');
  // 输入：分析——一条 done 的 loop 运行记录、无已接受候选
  const refine = await i_openRefine(t, i_boardData({ items: [], seed(fs) {
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/refine/runs/run-refine-done-1`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/refine/runs/run-refine-done-1/run.json`, JSON.stringify({
      version: 1, runId: 'run-refine-done-1', itemId: 'REQ-20261001-001', owner: 'seed-owner', executor: 'subagent',
      createdAt: '2026-11-01T03:00:00.000Z', startedAt: '2026-11-01T03:00:05.000Z', phase: 'done',
      childSessionId: null, attempts: 1, cancelRequested: false, reason: null, reportRef: null,
      finishedAt: '2026-11-01T03:30:00.000Z',
    }));
  } }));
  const rfNext = refine.page.locator('#refineNext');
  // 预期 2：分析「启动新一轮」禁用 + title 原因保留 + 通用禁用态视觉
  await expect(rfNext, "分析「启动新一轮」禁用 + title 原因保留 + 通用禁用态视觉：rfNext").toBeDisabled();
  const rv = await f_visualOf(rfNext);
  assert.match(rv.title, /暂无可完善候选/, `禁用时 title 原因保留：${rv.title}`);
  assert.ok(rv.opacity > 0 && rv.opacity < 1, `分析轮禁用态应为半透明（opacity=${rv.opacity}）`);
  assert.equal(rv.cursor, 'not-allowed', `分析轮禁用态应为 not-allowed（cursor=${rv.cursor}）`);
  assert.match(rv.classes, /\bbtn primary\b/, '分析轮 class 含 btn primary');
});
