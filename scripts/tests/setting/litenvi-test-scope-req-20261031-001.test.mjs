// 通过设置页和 Agent CLI 核验开启后的测试范围要求，以及默认关闭的兼容行为。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBoard, boardData, item, PROJECT_ROOT } from '../lite-board.mjs';
import { createMockAgent } from '../mock-agent.mjs';

/**
 * 场景：用户选择是否引入 litenvi 后，开发主调度和领取规范明确对应的测试范围。
 * 输入：【文件】Node 项目与一条 planned 需求；【界面】分别关闭、开启 litenvi 并保存；【Agent】创建和领取开发任务。
 * 预期：开启明确无需运行全量用例，同时保留 lint 与本单测试要求；关闭不增加全量豁免。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-SCOPE-01 开启后明确无需运行全量用例', async function testLitenviExplicitTestScope(t) {
  // 输入：两个独立内存世界分别验证关闭和开启。
  for (const enabled of [false, true]) {
    const f = await openBoard(t, boardData({ items: [item(1, { status: 'planned' })], seed(fs) {
      fs.writeFileSync(`${PROJECT_ROOT}/package.json`, '{"name":"node-app"}');
    } }));
    await f.page.locator('.view-tab[data-view="settings"]').click();
    await f.page.locator('#tsLitenvi').selectOption(String(enabled));
    await f.page.locator('#tsSave').click();
    await f.page.locator('#tsStatus').filter({ hasText: '已保存' }).waitFor();
    const agent = createMockAgent({ projectRoot: PROJECT_ROOT });
    const batch = await agent.json(['batch', 'create']);
    const run = await agent.json(['batch', 'next', '--by', 'litenvi-test-scope']);
    const spec = f.environment.fs.readTextFile(run.workerSpec);

    // 预期 1：两处真正交付给执行者的文本遵循同一范围。
    if (enabled) {
      assert.match(batch.prompt, /只运行 lint 静态扫描和本需求或 Bug 所涉及的测试用例，无需运行全量用例/, '开启后的主调度应明确无需全量，仅运行 lint 和本单测试');
      assert.match(spec, /只运行 lint 静态扫描和本需求或 Bug 所涉及的测试用例，无需运行全量用例/, '开启后的开发执行规范应明确无需全量，仅运行 lint 和本单测试');
    } else {
      assert.doesNotMatch(batch.prompt, /无需运行全量用例/, '关闭时主调度不能获得全量测试豁免');
      assert.doesNotMatch(spec, /无需运行全量用例/, '关闭时开发执行规范不能获得全量测试豁免');
    }
  }
});
