// REQ-20261216-003 任务页 AI 分析面板在途展示按设置值（SC-08）：「在途子代理 X/Y」的分母按
// 任务设置 concurrency.refine 的生效值展示，不再写死 3。驱动边界：真实页面（lite-board 共享页）
// + 真实 atb CLI 领取（mock agent 经 bin 入口，产生真实分析 loop 运行账本）；展示读取走生产渲染。
// 实现前红灯：前端上限是写死的常量 3——两个在途子代理展示为 2/3，断言 2/5 失败。
// 用例注释格式：用例上方「场景：」「输入：」「预期：」「单号：」四要素；用例体内
// 「// 输入：」与「// 预期 N：」逐项标注。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_openRefine, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

i_hookPluginRoot();
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

/** 装配：任务页「AI 分析」面板 + 已接受条目 + 任务设置并发度种子 + 启用 litenvi 的内存 Git 仓库
 * （dev 分支有基线提交，领取时按工作区口径创建工作区）。不含断言。
 */
async function f_prepare(t, items) {
  const f = await i_openRefine(t, i_boardData({
    items,
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/.gitignore`, 'agent-team-board/runtime/\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ dependencies: { 'litenvi-node': '1.0.0' } }));
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        concurrency: { refine: 5, develop: 3 },
      }));
    },
    git: false,
    setup() {
      for (const args of [['init', '-b', 'dev'], ['add', '-A', '--', '.'], ['commit', '-q', '-m', '初始化']]) {
        liteChildProcess.execFileSync('git', args, { cwd: i_PROJECT_ROOT, encoding: 'utf8' });
      }
    },
  }));
  const created = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.locator('#refineCreate').click();
  assert.equal((await created).status(), 200, '装配：开出分析 loop 应成功');
  return f;
}

/** 场景：分析面板在途展示分母按生效值（SC-08）——设置 AI 分析并发度 5、两个在途子代理时，
 * 展示「在途子代理 2/5」并有两张在途卡片。实现前红灯：分母写死 3（显示 2/3）。
 * 输入：2 条已接受条目；种子任务设置 concurrency: { refine: 5, develop: 3 }；点「开始」开出
 * 分析 loop；经真实 CLI refine next 领取 2 条（保持在途）。
 * 预期 1：面板出现「在途子代理」展示，数值为 2/5。
 * 预期 2：在途卡片 2 张（与在途数一致）。
 * 单号：REQ-20261216-003（SPEC-04）
 */
test('SC-08 分析面板在途展示按设置值分母', async function testRefinePanelActiveCountUsesConfiguredLimit(t) {
  // 输入：装配面板与 loop，经真实 CLI 领取两个条目（保持在途）
  const items = [
    i_item(1, { status: 'accepted', createdAt: '2026-12-15T08:00:00.000Z' }),
    i_item(2, { status: 'accepted', createdAt: '2026-12-15T09:00:00.000Z' }),
  ];
  const f = await f_prepare(t, items);
  const first = await f_agent.json(['refine', 'next', '--by', 'r1', '--json']);
  assert.ok(first.itemId, `装配：r1 领取应成功：${JSON.stringify(first)}`);
  const second = await f_agent.json(['refine', 'next', '--by', 'r2', '--json']);
  assert.ok(second.itemId, `装配：r2 领取应成功（并发度 5 允许两个在途）：${JSON.stringify(second)}`);

  // 输入：重进任务页分析面板（真实渲染读取生产接口）
  await f.page.goto(f.page.url());
  const head = f.page.locator('.refine-active-head');
  await head.waitFor({ state: 'visible', timeout: 10000 });

  // 预期 1：在途展示为 2/5（分母=设置值，不再写死 3）
  await expect(head, '在途展示应按设置值显示 2/5').toContainText('在途子代理', { timeout: 10000 });
  const headText = (await head.innerText()).replace(/\s+/g, '');
  assert.match(headText, /2\s*\/\s*5/, `在途展示应为 2/5（分母=设置值 5），实得：${headText}`);

  // 预期 2：在途卡片 2 张
  const cards = f.page.locator('.refine-run-card');
  assert.equal(await cards.count(), 2, `在途卡片应有 2 张，实得：${await cards.count()} 个`);
});
