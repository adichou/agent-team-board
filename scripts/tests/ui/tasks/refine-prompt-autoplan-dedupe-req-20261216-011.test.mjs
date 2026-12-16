// REQ-20261216-011 SPEC-06 分析调度提示词约束段去重：开启「完善完成后自动转入计划」时，
// 分析提示词「条目状态约束」段的系统流转说明只出现一次（调度员口径），不再因展示归一层把
// 生成层 ON 段首行误认成 worker OFF 约束行而二次展开 worker 版 5 行（5 行膨胀成 9 行）。
// 真实生产路径：任务页创建分析轮（POST /api/refine/create），响应 prompt 即
// i_refineLoopPrompt 结果经 i_normalizePromptForDisplay(prompt, { autoPlan }) 的展示口径
// （页面「复制调度提示词」同源）。实现前红灯：同一说明出现两遍、混入 worker 口径行。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';

/** 场景：autoPlan 开启时分析提示词约束段的自动转入计划说明只出现一次（页面创建分析轮的真实生产响应）。
 * 实现前红灯：归一层把生成层已有的调度员 ON 段首行再按 worker OFF 行展开一遍——同一说明出现两遍，
 * 且混入 worker 口径（「你（完善子代理）的 refine done…」）行。
 * 输入：【文件】一条已接受需求 + 任务设置种子 refine.autoPlanAfterDone=true；
 *       【界面】任务页 AI 分析模式点「创建/开始一轮」，捕获创建响应。
 * 预期 1：prompt 含「本轮已开启「完善完成后自动转入计划」」恰好一次。
 * 预期 2：展开形态为调度员口径——「子代理 refine done 回执核验通过后，系统（非 Agent）会自动把条目
 *         accepted → planned」在位；worker 口径「你（完善子代理）的 refine done」不出现。
 * 单号：REQ-20261216-011（SPEC-06）
 */
test('SC-03 autoPlan 开启时分析提示词约束段说明只出现一次', async function testRefinePromptAutoplanNoteAppearsOnce(t) {
  // 输入：一条已接受需求 + autoPlan 开关种子；打开看板任务页 AI 分析模式并创建一轮
  const a = i_item(1, { status: 'accepted' });
  const f = await i_openBoard(t, i_boardData({
    items: [a],
    seed(fs) {
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({ version: 1, refine: { autoPlanAfterDone: true } }));
    },
  }));
  const created = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.getByRole('button', { name: '任务', exact: true }).click();
  await f.page.locator('[data-bmode="refine"]').click();
  await f.page.locator('#refineCreate').click();
  const response = await created;
  assert.equal(response.status(), 200, `装配：分析轮应真实创建，实际 ${response.status()}`);
  const body = await response.json();
  const prompt = String(body.prompt || '');

  // 装配自检（观察面基线）：响应携带真实分析提示词与条目状态约束段
  assert.ok(prompt.includes('atb refine done'), '基线：提示词应含 refine done 回执说明（真实构建证据）');
  assert.ok(prompt.includes('硬性约束'), '基线：提示词应含条目状态约束段');

  // 预期 1：自动转入计划说明恰出现一次
  const marker = '本轮已开启「完善完成后自动转入计划」';
  const hits = prompt.split(marker).length - 1;
  assert.equal(hits, 1, `预期 1：约束段说明应只出现一次，实际出现 ${hits} 次（应去重）`);

  // 预期 2：展开形态为调度员口径，不混入 worker 口径第二遍
  assert.ok(prompt.includes('子代理 refine done 回执核验通过后，系统（非 Agent）会自动把条目 accepted → planned'),
    '预期 2a：约束段应保留调度员口径的系统流转说明');
  assert.ok(!prompt.includes('你（完善子代理）的 refine done'),
    '预期 2b：约束段不应混入 worker 口径（「你（完善子代理）的 refine done」）的第二遍说明');
});
