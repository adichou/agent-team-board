// BUG-20261207-007 apidocs 命令组没登记进看板命令注册表：浏览器黑盒用例（lite 链：真实页面 + 生产前后端）。
// 覆盖面：命令注册表登记 apidocs 全部子命令且按 agentOnly 处理（EXPECT-02）——看板「命令」页目录与
// 搜索不出现该组、搜索空结果给出清除入口、相邻分组命令照常；网页下发 apidocs 子命令被白名单拒绝，
// 拒绝理由从「未注册命令」变为「AI Agent 会话工作流命令」。
// 白名单行为经 fixture.environment.http.request 直调服务端面（build-service-contract 同口径）：页面控件
// 只能表达目录里可见的命令，「下发未注册 / agentOnly 命令」这类非法输入页面无法表达，故直调断言
// 服务端返回给页面的契约（状态码与拒绝文案）。
// 本单分析阶段（业务未实现）：预期 3 当前必须真实红灯——apidocs 未注册，拒绝文案是「未注册命令」。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openCommands } from '../../lib/commands-util.mjs';
import { i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_P = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// apidocs 组全部 7 个子命令（与 scripts/atb.mjs 的实际分发一致）
const f_API_SUBS = ['start', 'issue', 'done', 'fail', 'show', 'draft-prompt', 'finalize'];

/**
 * 场景：空看板，进入命令模块「全部命令」页签，核对注册表对 apidocs 组的登记与看板隐藏口径。
 * 输入：页面导航到「命令」→「全部命令」；读取 GET /api/cli/commands 的真实响应与页面列表；
 *      经 fixture.environment.http.request 向 POST /api/cli/run 逐个下发 apidocs 的 7 个子命令。
 * 预期：相邻命令 show 照常展示；apidocs 各子命令不出现在目录与搜索结果里（agentOnly 隐藏），
 *      搜索空结果给出清除入口、清除后目录恢复；网页下发 apidocs 任一子命令返回 400，拒绝文案
 *      点名「AI Agent 会话工作流命令」且不含「未注册命令」。
 * 单号：BUG-20261207-007（EXPECT-02）。
 * 当前红灯原因：cli-registry.mjs 没有apidocs 组，白名单以「未注册命令」拒绝而非 Agent 工作流口径。
 */
test('SC-APR-03 注册表登记apidocs组且看板隐藏', async function test_SC_APR_03_注册表登记apidocs组且看板隐藏(t) {
  // 输入：空看板，进入命令模块「全部命令」页签
  const f = await i_openCommands(t);
  // 预期 1：基线——相邻命令照常展示，接口下发的真实目录仍包含既有命令
  await expect(f.page.locator('#commandsView [data-c="show"]'), '相邻命令 show 应照常列出').toBeVisible();
  const catalog = f.requests('GET', '/api/cli/commands').at(-1).serverResponse.json;
  const names = catalog.groups.flatMap((group) => group.commands.map((command) => command.name));
  assert.ok(names.includes('show'), `接口目录应仍包含 show（实际：${names.join(',')}）`);
  // 预期 2：apidocs 组按 agentOnly 隐藏——目录与搜索结果都不出现，空结果给出清除入口
  for (const sub of f_API_SUBS) {
    await expect(f.page.locator(`#commandsView [data-c="apidocs ${sub}"]`), `apidocs ${sub} 不应出现在看板目录`).toHaveCount(0);
  }
  await f.page.locator('#cmdSearch').fill('apidocs');
  await expect(f.page.locator('#commandsView [data-c="apidocs start"]'), '搜索 apidocs 不应命中').toHaveCount(0);
  await expect(f.page.locator('#cmdClearQ'), '搜索无结果应给出清除入口').toBeVisible();
  await f.page.locator('#cmdClearQ').click();
  await expect(f.page.locator('#commandsView [data-c="show"]'), '清除关键词后目录应恢复全量').toBeVisible();
  // 预期 3（红灯判据）：网页下发 apidocs 子命令被白名单拒绝，理由是 Agent 工作流命令而非未注册
  for (const sub of f_API_SUBS) {
    const r = await f.environment.http.request('POST', `/api/cli/run${f_P}`, { command: `apidocs ${sub}`, args: ['--id', 'BLD-20261201-001'] });
    assert.equal(r.status, 400, `apidocs ${sub} 的网页下发应被拒绝为 400（实际 status=${r.status}，回包：${JSON.stringify(r.json)}）`);
    assert.match(r.json.error, /AI Agent 会话工作流命令/, `apidocs ${sub} 的拒绝文案应点名 AI Agent 会话工作流命令（实际：${r.json.error}）`);
    assert.doesNotMatch(r.json.error, /未注册命令/, `apidocs ${sub} 不应再以「未注册命令」拒绝——注册表应登记该命令（实际：${r.json.error}）`);
  }
});
