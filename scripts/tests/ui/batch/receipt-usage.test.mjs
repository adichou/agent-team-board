import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_openDevelop, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/batch-util.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

/**
 * 场景：用户从页面启动任务，Agent 查看回执用法并修正缺少参数的回执。
 * 输入：【文件】已计划需求；【界面】启动任务；【Agent】查询帮助、领取、尝试缺参数回执、完成上报并按提示重新提交。
 * 预期：帮助按结果区分必填参数；错误回执说明修正方式且不结束运行；正确回执成功，页面展示处理结果。
 * 单号：BUG-20260907-012、REQ-20261031-004。
 */
test('页面启动后 Agent 可按回执提示修正缺失参数', async function test_页面启动后_Agent_可按回执提示修正缺失参数(t) {
  // 输入：【文件】已计划需求；【界面】启动任务；【Agent】查询帮助、领取、尝试缺参数回执、完成上报并按提示重新提交。
  const target = i_item(31, { status: 'planned', title: '回执提示回归' });
  const f = await i_openDevelop(t, i_boardData({ items: [target] }));
  const help = await f_agent.call(['--help']);
  assert.doesNotMatch(help, /\[--report-ref/, '主帮助不能把报告引用写成可选参数');
  assert.match(help, /atb run receipt <RUN-ID> --result reported --report-ref/, '主帮助应列出 reported 必填参数');
  assert.match(help, /atb run receipt <RUN-ID> --result blocked\|failed --reason/, '主帮助应列出异常回执必填原因');
  const usage = await f_agent.run(['run']);
  assert.notEqual(usage.code, 0, '缺少子命令时应失败');
  const text = usage.out + usage.err;
  assert.doesNotMatch(text, /run receipt[^\n]*reported\|blocked\|failed \[选项\]/, '子命令帮助不能把必填参数混为可选');
  assert.match(text, /atb run receipt <RUN-ID> --result reported --report-ref/, '子命令帮助应列出报告引用');
  assert.match(text, /--result blocked\|failed --reason/, '子命令帮助应列出异常原因');
  // REQ-20261201-012：点「启动」开出实时开发 loop（等创建请求成功；领取经 CLI，不经 HTTP）
  const created = f.page.waitForResponse((r) => r.url().includes('/api/batch/create') && r.request().method() === 'POST');
  await f.page.locator('#devStart').click();
  assert.equal((await created).status(), 200, '启动应开出开发 loop');
  const run = await f_agent.json(['loop', 'next', '--by', 'mock-agent']);
  assert.equal(run.itemId, target.id, '应领取页面启动的任务');
  const bad = await f_agent.run(['run', 'receipt', run.runId, '--result', 'reported']);
  assert.notEqual(bad.code, 0, '缺少报告引用应拒绝回执');
  assert.match(bad.err + bad.out, /reportRef/, '错误应说明缺少报告引用');
  assert.match(bad.err + bad.out, /--result reported --report-ref/, '错误应给出可修正的完整命令');
  for (const result of ['blocked', 'failed']) {
    const noReason = await f_agent.run(['run', 'receipt', run.runId, '--result', result]);
    assert.notEqual(noReason.code, 0, `${result} 缺少原因时应拒绝`);
    assert.match(noReason.err + noReason.out, /reason/, `${result} 错误应说明需要原因`);
  }
  await f_agent.call(['claim', target.id, '--by', 'mock-agent']);
  await f_agent.call(['report', target.id, '--summary', '实施完成', '--by', 'mock-agent', '--run', run.runId]);
  const receipt = await f_agent.json(['run', 'receipt', run.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(receipt.result, 'reported', '补齐报告引用后回执应成功');
  assert.equal(receipt.itemId, target.id, '成功回执应关联原任务');
  await f.page.reload();
  await expect(f.page.locator('#batchDrawer .task-subtabs .task-pane-tab').first(), "页面启动后 Agent 可按回执提示修正缺失参数：领取后运行态二级页签应出现").toBeVisible({ timeout: 15_000 });
  await f.page.locator('[data-task-pane="records"][data-task-scope="develop"]').click();
  await expect(f.page.locator('#batchDrawer'), "页面启动后 Agent 可按回执提示修正缺失参数：f.page.locator('#batchDrawer')").toContainText(target.id);
});
