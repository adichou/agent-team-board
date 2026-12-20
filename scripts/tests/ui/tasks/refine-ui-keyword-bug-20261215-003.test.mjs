import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_openRefine, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/batch-util.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_OWNER = 'refine-ui-keyword';
const f_readme = id => `${i_BOARD_ROOT}/data/${id.startsWith('BUG-') ? 'bugs' : 'requirements'}/${id}/README.md`;

// REQ-20261201-012：点「开始」开出实时分析 loop（POST /api/refine/create）；创建请求成功即装配完成
//（运行态由领取后在途运行点亮），与 refine-agent.test.mjs 同一装配口径。
async function f_start(t, items) {
  const f = await i_openRefine(t, i_boardData({ items }));
  await expect(f.page.locator('#refineCreate'), "检查当前操作结果：f.page.locator('#refineCreate')").toBeEnabled();
  const created = f.page.waitForResponse((r) => r.url().includes('/api/refine/create') && r.request().method() === 'POST');
  await f.page.locator('#refineCreate').click();
  assert.equal((await created).status(), 200, '装配：开出分析 loop 应成功');
  return f;
}

/**
 * 场景：指向测试目录与分区名的「UI」不再触发界面展示要求，真界面描述照常命中，
 * 且判定为涉及界面的两处提示（领取指引、done 拒绝信息）写明「不涉及界面改动」保护写法。
 * 输入：【文件】描述写「UI 用例」的需求、现象写「UI 分区」的 Bug、现象写「scripts/tests/UI/tasks」
 * 路径的 Bug、现象含真界面描述的 Bug；【界面】启动分析；【Agent】逐条领取，分区 Bug 补全四节后
 * 免演示回执，真界面 Bug 先后提交缺声明与补声明的回执。
 * 预期：三类测试语境的领取原因均不含「涉及 UI 需界面展示」，分区 Bug 无界面展示节可完成；
 * 真界面 Bug 领取原因含「涉及 UI 需界面展示」，领取指引与 done 拒绝信息均含「不涉及界面改动」，
 * 补声明后完成且不虚构演示文件。
 * 单号：BUG-20261215-003。
 */
test('测试语境的 UI 不触发界面要求，提示写明不涉及界面改动', async function test_测试语境的UI不触发界面要求且提示写明不涉及界面改动(t) {
  // 输入：三类测试语境条目 + 一条真界面 Bug；【界面】启动分析。
  const req = i_item(31, { status: 'accepted', title: '分区用例统计说明', description: '补充完善 UI 用例稳定性说明，登记三处失败样本与复现命令，纯文档调整。' });
  const partition = i_item(32, { id: 'BUG-20261001-032', type: 'bug', status: 'accepted', title: '全量测试分区用例失败', description: '跑全量测试后，UI 分区 8 条用例失败，其余分区全部通过。' });
  const pathForm = i_item(33, { id: 'BUG-20261001-033', type: 'bug', status: 'accepted', title: '用例目录超时', description: 'scripts/tests/UI/tasks 下 3 条用例超时，其余目录正常。' });
  const realUi = i_item(34, { id: 'BUG-20261001-034', type: 'bug', status: 'accepted', title: '列表文字重叠', description: '列表页面 UI 文字重叠，按钮标签显示不全。' });
  const f = await f_start(t, [req, partition, pathForm, realUi]);

  // 预期 1（EXPECT-01 / SC-03）：需求描述里的「UI 用例」不触发界面展示要求
  const first = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(first.itemId, req.id, '需求应先领取');
  assert.equal(first.reasons.includes('涉及 UI 需界面展示'), false, '描述提到「UI 用例」不应触发界面展示要求');
  await f_agent.json(['refine', 'fail', first.runId, '--reason', '暂不完善']);

  // 预期 2（EXPECT-01 / SC-01）：现象里的「UI 分区」不触发界面展示要求，补全四节后免演示完成
  const second = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(second.itemId, partition.id, '分区 Bug 应随后领取');
  assert.equal(second.reasons.includes('涉及 UI 需界面展示'), false, '现象提到「UI 分区」不应触发界面展示要求');
  liteFs.writeFileSync(f_readme(partition.id), [
    '# 全量测试分区用例失败',
    '',
    '## 现象',
    '跑全量测试后，UI 分区 8 条用例失败，其余分区全部通过。',
    '',
    '## 复现步骤',
    '1. 运行全量测试',
    '2. 查看分区失败清单',
    '',
    '## 期望行为',
    '修复后分区用例计数如实呈现，无失败。',
    '',
    '## 验收说明',
    '- 修复后重跑全量测试可核对。',
  ].join('\n') + '\n');
  const done = await f_agent.json(['refine', 'done', second.runId, '--summary', '补全四节']);
  assert.equal(done.result, 'done', '测试分区语境的 Bug 应无需界面展示即可完成');

  // 预期 3（EXPECT-01 / SC-02）：路径写法 scripts/tests/UI/tasks 不触发界面展示要求
  const third = await f_agent.json(['refine', 'next', '--by', f_OWNER]);
  assert.equal(third.itemId, pathForm.id, '路径形态 Bug 应随后领取');
  assert.equal(third.reasons.includes('涉及 UI 需界面展示'), false, '现象提到「scripts/tests/UI/tasks」不应触发界面展示要求');
  await f_agent.json(['refine', 'fail', third.runId, '--reason', '暂不完善']);

  // 预期 4（EXPECT-02 / EXPECT-04 / SC-04）：真界面描述照常命中，领取指引写明保护写法
  const next = await f_agent.call(['refine', 'next', '--by', f_OWNER]);
  assert.match(next, new RegExp(realUi.id), '应领取真界面 Bug');
  assert.match(next, /涉及 UI 需界面展示/, '真界面描述应照常触发展示要求');
  assert.match(next, /不涉及界面改动/, '领取指引应写明「不涉及界面改动」保护写法');
  const runId = next.match(/runId:\s*(run-[^，）\s]+)/)?.[1];
  assert.ok(runId, '领取结果应包含运行编号');
  liteFs.writeFileSync(f_readme(realUi.id), [
    '# 列表文字重叠',
    '',
    '## 现象',
    '列表页面 UI 文字重叠，按钮标签显示不全。',
    '',
    '## 复现步骤',
    '1. 打开列表',
    '2. 观察文字渲染',
    '',
    '## 期望行为',
    '修复后文字间距正常，标签完整显示。',
    '',
    '## 验收说明',
    '- 修复后按复现步骤核对。',
  ].join('\n') + '\n');
  const rejected = await f_agent.run(['refine', 'done', runId, '--summary', '补全四节']);
  assert.notEqual(rejected.code, 0, '缺界面展示节时不得完成');
  assert.match(rejected.err + rejected.out, /涉及 UI 需界面展示/, '拒绝信息应说明触发原因');
  assert.match(rejected.err + rejected.out, /不涉及界面改动/, '拒绝信息应写明「不涉及界面改动」保护写法');

  // 预期 5（EXPECT-03 护栏）：声明不涉及界面改动后放行，且不虚构演示文件
  liteFs.appendFileSync(f_readme(realUi.id), '\n## 界面展示\n\n本缺陷不涉及界面改动，无需界面示意。\n');
  const declared = await f_agent.json(['refine', 'done', runId, '--summary', '补声明']);
  assert.equal(declared.result, 'done', '声明不涉及界面改动后应完成');
  assert.equal(liteFs.existsSync(`${i_BOARD_ROOT}/data/bugs/${realUi.id}/ui-demo.html`), false, '不应虚构演示文件');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer'), "测试语境的 UI 不触发界面要求，提示写明不涉及界面改动：f.page.locator('#batchDrawer')").toContainText('补声明');
});
