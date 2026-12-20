// REQ-20261216-003 AI 分析并发度生效（SC-06 / SC-07）：任务设置 concurrency.refine 配置化后，
// 分析 loop 的领取门闸与核对提示按设置值生效（缺省 3 的现状由既有分析 loop 用例守护，不在此重复）。
// 驱动边界：真实 atb CLI（refine next / refine check，经 bin 声明入口）在 lite 内存看板世界执行；
// 独立观测：领取回包与核对回包（--json）。实现前红灯：分析并行上限仍是写死的常量 3，
// 任务设置不生效——SC-06 红在「并发度=1 时第二个领取仍成功」，SC-07 红在「第 4 个领取即被拒」。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_boardData, i_item, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

// 源码夹具先于内存卷装配准备（mock-agent 既有契约：钩子临时根须在文件卷 mock 前落真盘）。
i_hookPluginRoot();
const f_agent = i_createMockAgent({ projectRoot: '/mock/project' });

// 私有：种 N 条已接受条目（领取按创建时间从旧到新）。
function f_acceptedItems(count) {
  return Array.from({ length: count }, (_, index) => i_item(index + 1, {
    status: 'accepted', createdAt: `2026-12-1${index}T08:00:00.000Z`,
  }));
}

// 私有：装配带任务设置并发度种子的看板世界（设置落 runtime/tasks/settings.json，属测试夹具装配）。
async function f_openWorld(t, { items, refineConcurrency }) {
  return await i_openBoard(t, i_boardData({
    items: f_acceptedItems(items),
    seed(fs) {
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        concurrency: { refine: refineConcurrency, develop: 3 },
      }));
    },
  }));
}

/** 场景：AI 分析并发度设为 1 时门闸按 1 生效（SC-06）——第二个领取被拒、核对报等待回执。
 * 实现前红灯：上限仍为常量 3，第二个领取照常成功。
 * 输入：2 条已接受条目；种子任务设置 concurrency: { refine: 1, develop: 3 }。
 * 操作：r1 refine next 领取第一条（保持在途）→ r2 refine next --json 再领取 → refine check --json 核对。
 * 预期 1：r1 领取成功（itemId 存在）。
 * 预期 2：r2 不派发条目（无 itemId、stop=busy），提示含「在途已达 1」。
 * 预期 3：check 的 nextAction 为 needs_attention（等待任一子代理回执）。
 * 单号：REQ-20261216-003（SPEC-04）
 */
test('SC-06 分析并发度为一时第二个领取被拒且核对报等待', async function testRefineConcurrencyOneMakesSecondClaimBusy(t) {
  // 输入：并发度 1 的看板世界 + 第一个领取保持在途
  await f_openWorld(t, { items: 2, refineConcurrency: 1 });
  const first = await f_agent.json(['refine', 'next', '--by', 'r1', '--json']);

  // 预期 1：r1 领取成功
  assert.ok(first.itemId, `r1 领取应成功：${JSON.stringify(first)}`);

  // 预期 2：r2 被拒（busy，提示含在途已达 1）
  const second = await f_agent.run(['refine', 'next', '--by', 'r2', '--json']);
  const secondPayload = JSON.parse(second.out.trim());
  assert.ok(!secondPayload.itemId, `并发度 1 时第二个领取不应派发条目：${JSON.stringify(secondPayload)}`);
  assert.equal(secondPayload.stop, 'busy', `拒绝应为等待回执态（busy）：${JSON.stringify(secondPayload)}`);
  assert.match(String(secondPayload.notice || ''), /在途已达 1/, `提示应含「在途已达 1」：${JSON.stringify(secondPayload.notice)}`);

  // 预期 3：核对报等待回执
  const check = await f_agent.json(['refine', 'check', '--json']);
  assert.equal(check.nextAction, 'needs_attention', `在途满时应报等待回执，实得：${JSON.stringify(check)}`);
});

/** 场景：AI 分析并发度设为 5 时门闸按 5 生效（SC-07）——五个在途领取成功，第六个被拒。
 * 实现前红灯：上限仍为常量 3，第 4 个领取即被拒。
 * 输入：6 条已接受条目；种子任务设置 concurrency: { refine: 5, develop: 3 }。
 * 操作：r1～r5 依次 refine next --json 领取（均保持在途）；r6 再领取。
 * 预期 1：r1～r5 全部领取成功且条目互不相同（上限 5 放行五个在途）。
 * 预期 2：r6 不派发（stop=busy），提示含「在途已达 5」。
 * 单号：REQ-20261216-003（SPEC-04）
 */
test('SC-07 分析并发度为五时五个在途第六个被拒', async function testRefineConcurrencyFiveAllowsFive(t) {
  // 输入：并发度 5 的看板世界 + 五个保持在途的领取
  await f_openWorld(t, { items: 6, refineConcurrency: 5 });
  const claimed = [];
  for (let i = 1; i <= 5; i++) {
    const run = await f_agent.json(['refine', 'next', '--by', `r${i}`, '--json']);
    assert.ok(run.itemId, `r${i} 领取应成功（并发度 5 允许五个在途）：${JSON.stringify(run)}`);
    claimed.push(run.itemId);
  }

  // 预期 1：五个在途条目互不相同
  assert.equal(new Set(claimed).size, 5, `五个领取应认领五个不同条目：${JSON.stringify(claimed)}`);

  // 预期 2：第六个领取被拒并说明在途已达 5
  const sixth = await f_agent.run(['refine', 'next', '--by', 'r6', '--json']);
  const sixthPayload = JSON.parse(sixth.out.trim());
  assert.ok(!sixthPayload.itemId, `在途已达 5 时第六个领取不应派发条目：${JSON.stringify(sixthPayload)}`);
  assert.equal(sixthPayload.stop, 'busy', `拒绝应为等待回执态（busy）：${JSON.stringify(sixthPayload)}`);
  assert.match(String(sixthPayload.notice || ''), /在途已达 5/, `提示应含「在途已达 5」：${JSON.stringify(sixthPayload.notice)}`);
});
