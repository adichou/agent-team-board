// 命令页（Status Board「命令」模块）浏览器功能用例：真实页面与生产前后端，环境边界使用
// litenvi-node（lite 链）。覆盖面：命令目录浏览/搜索/清除、必填参数与预览同构、真实执行
//（/api/cli/run 白名单下发 → 子进程 atb）与输出复制、最近记录的刷新恢复/去重/失败排除/损坏
// 容错/项目隔离、目录失败重试、执行记录丢失的「结果未知」、危险命令显式确认、终端专用命令
// 禁用与 serve 影响说明。用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；
// 断言按「预期 1/2/…」逐条注释。
import path from 'node:path';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import { i_openCommands, i_pickCommand } from '../../lib/commands-util.mjs';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_clipboard, i_SCRATCH_ROOT, i_REGISTRY_FILE } from '../../lib/lite-board.mjs';

/** 场景：命令目录可搜索、空结果有清除入口，清除后恢复全量目录；AI Agent 工作流命令
 *（agentOnly）在看板目录与搜索结果中均不提供执行入口。
 * 输入：【界面】进入命令模块「全部命令」页签，按 agentOnly 命令名与真实命令名分别搜索，搜索
 * 不存在的关键词后点清除。
 * 预期：agentOnly 命令不在看板目录与搜索结果；真实命令按关键词筛选可见；空结果给清除入口；
 * 清除后关键词清空、目录恢复全量；目录浏览零执行请求。
 * 单号：REQ-20261025-001（来源 commands-boundary-completion.mjs）；REQ-20260922-001（来源
 * req-20260922-001.test.mjs）。 */
test('SC-CMD-01 命令目录搜索与清除', async function test_SC_CMD_01_命令目录搜索与清除(t) {
  // 输入：空看板，进入命令模块「全部命令」页签
  const f = await i_openCommands(t);
  // 预期 1：agentOnly 命令（claim/report/batch/run/hold declare/refine 等）不在看板目录
  for (const name of ['claim', 'report', 'batch create', 'batch next', 'run receipt', 'run release', 'hold declare', 'refine create', 'refine next']) {
    await expect(f.page.locator(`#commandsView [data-c="${name}"]`), "agentOnly 命令（claim/report/batch/run/hold declare/refine 等）不在看板目录：f.page.locator(`#commandsView [data-c=\"${name}\"]`)").toHaveCount(0, { message: `agentOnly 命令 ${name} 不应出现在看板目录` });
  }
  await f.page.locator('#cmdSearch').fill('claim');
  await expect(f.page.locator('#commandsView [data-c="claim"]'), "agentOnly 命令（claim/report/batch/run/hold declare/refine 等）不在看板目录：f.page.locator('#commandsView [data-c=\"claim\"]')").toHaveCount(0);
  await expect(f.page.locator('#cmdClearQ'), "agentOnly 命令（claim/report/batch/run/hold declare/refine 等）不在看板目录：f.page.locator('#cmdClearQ')").toBeVisible();
  await f.page.locator('#cmdClearQ').click();
  // 预期 2：真实目录含 show，按关键词筛选后仍可见
  await expect(f.page.locator('#commandsView [data-c="show"]'), "真实目录含 show，按关键词筛选后仍可见：f.page.locator('#commandsView [data-c=\"show\"]')").toBeVisible();
  await f.page.locator('#cmdSearch').fill('show');
  await expect(f.page.locator('#commandsView [data-c="show"]'), "真实目录含 show，按关键词筛选后仍可见：f.page.locator('#commandsView [data-c=\"show\"]')").toBeVisible();
  // 输入：搜索不存在的关键词
  await f.page.locator('#cmdSearch').fill('绝不存在的命令');
  // 预期 3：空结果给出清除入口
  await expect(f.page.locator('#cmdClearQ'), "空结果给出清除入口：f.page.locator('#cmdClearQ')").toBeVisible();
  // 输入：点击清除
  await f.page.locator('#cmdClearQ').click();
  // 预期 4：关键词清空、目录恢复全量
  await expect(f.page.locator('#cmdSearch'), "关键词清空、目录恢复全量：f.page.locator('#cmdSearch')").toHaveValue('');
  await expect(f.page.locator('#commandsView [data-c="show"]'), "关键词清空、目录恢复全量：f.page.locator('#commandsView [data-c=\"show\"]')").toBeVisible();
  const catalog = f.requests('GET', '/api/cli/commands').at(-1).serverResponse.json;
  assert.ok(catalog.groups.length > 0, '真实命令目录应包含可见分组');
  await expect(f.page.locator('.cmd-grp'), "关键词清空、目录恢复全量：f.page.locator('.cmd-grp')").toHaveText(catalog.groups.map(group => group.label));
  for (const group of catalog.groups) {
    assert.ok(group.id && group.label && group.commands.length, '每个可见分组应包含标识、标签及命令');
    for (const command of group.commands) {
      assert.ok(command.name && command.desc, '每个命令应包含名称及说明');
      await i_pickCommand(f, command.name);
      await expect(f.page.locator('.cmd-detail .cmd-desc').first(), "关键词清空、目录恢复全量：f.page.locator('.cmd-detail .cmd-desc').first()").toHaveText(command.desc);
    }
  }
  // 隐藏工作流前缀排除断言已随 REQ-20261201-005 删除讨论/工单/增长模块一并移除：
  // 模块删除后目录自然不含这些命令，不再需要专门的排除清单核验。
  // 预期 5：目录浏览零执行请求
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '目录浏览不执行命令');
});

/** 场景：必填参数未填时执行禁用，填齐后预览与实际下发严格同构且不自动执行。
 * 输入：【界面】选择 show 命令，先不填编号，再填编号与附加参数 --json。
 * 预期：必填未填执行禁用、预览含参数占位；填齐后执行恢复可用、预览 = 命令 + 参数 + 服务端
 * 强制的 --dir 当前项目；填写参数零执行请求。
 * 单号：REQ-20261025-001（来源 commands-migration.mjs#requiredArgumentsDoNotRunAndPreviewMatchesPayload）；
 * REQ-20260920-004（来源 req-20260920-004.test.mjs）；REQ-20261031-004（来源同前）。 */
test('SC-CMD-02 必填参数与预览一致', async function test_SC_CMD_02_必填参数与预览一致(t) {
  // 输入：需求 REQ-20261001-001，选择 show 命令
  const a = i_item(1), f = await i_openCommands(t, i_boardData({ items: [a] }));
  await i_pickCommand(f, 'show');
  // 预期 1：必填编号未填时执行禁用，预览含参数占位
  await expect(f.page.locator('#cmdRun'), "必填编号未填时执行禁用，预览含参数占位：f.page.locator('#cmdRun')").toBeDisabled();
  await expect(f.page.locator('#cmdPrev'), "必填编号未填时执行禁用，预览含参数占位：f.page.locator('#cmdPrev')").toContainText('<ID>');
  // 输入：填编号与附加参数 --json
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await f.page.locator('#cmdExtra').fill('--json');
  // 预期 2：执行恢复可用，预览 = 命令 + 参数 + 服务端强制的 --dir 当前项目
  await expect(f.page.locator('#cmdRun'), "执行恢复可用，预览 = 命令 + 参数 + 服务端强制的 --dir 当前项目：f.page.locator('#cmdRun')").toBeEnabled();
  await expect(f.page.locator('#cmdPrev'), "执行恢复可用，预览 = 命令 + 参数 + 服务端强制的 --dir 当前项目：f.page.locator('#cmdPrev')").toHaveText(`$ atb show ${a.id} --json --dir ${i_PROJECT_ROOT}`);
  // 预期 3：填写参数零执行请求
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '填写参数不能自动执行');
});
/** 场景：执行真实子进程命令，输出可复制；刷新后从最近记录恢复参数且不自动重发。
 * 输入：【界面】show 命令填编号与 --json 执行，复制输出，连续两次整页刷新并从最近列表选回。
 * 预期：真实子进程成功退出、恰一次下发且载荷与表单一致；剪贴板含命令输出；刷新后编号与附加
 * 参数从最近记录恢复且不自动重发。
 * 单号：REQ-20261025-001（来源 commands-migration.mjs#reloadRestoresRecentAndItsArguments）；
 * BUG-20260921-009（来源 bug-20260921-009.test.mjs）；BUG-20260921-010（来源 bug-20260921-010.test.mjs）；
 * REQ-20261031-004（来源同前）。 */
test('SC-CMD-03 执行输出与最近记录刷新恢复', async function test_SC_CMD_03_执行输出与最近记录刷新恢复(t) {
  // 输入：需求 REQ-20261001-001，show 编号 + --json 后执行
  const a = i_item(1), f = await i_openCommands(t, i_boardData({ items: [a] }));
  await i_pickCommand(f, 'show');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await f.page.locator('#cmdExtra').fill('--json');
  await f.page.locator('#cmdRun').click();
  // 预期 1：真实子进程成功退出，恰好一次下发且载荷与表单一致
  await expect(f.page.locator('.cmd-outwrap'), "真实子进程成功退出，恰好一次下发且载荷与表单一致：f.page.locator('.cmd-outwrap')").toContainText('成功 · 退出码 0');
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '执行只下发一次');
  assert.deepEqual(JSON.parse(f.requests('POST', '/api/cli/run')[0].body), { command: 'show', args: [a.id, '--json'] }, '执行参数应与表单预览一致');
  // 输入：点击复制输出
  await f.page.locator('#cmdCopyOut').click();
  // 预期 2：剪贴板含命令输出（条目编号）
  await expect.poll(() => i_clipboard(f), { message: "剪贴板含命令输出（条目编号）：() => t_clipboard(f)" }).toContain(a.id);
  // 输入：连续两次整页刷新，从最近执行列表选回 show
  for (let i = 0; i < 2; i++) {
    await f.page.reload();
    await expect(f.page.locator('#commandsView'), "剪贴板含命令输出（条目编号）：f.page.locator('#commandsView')").toBeVisible();
    await f.page.locator('#commandsView [aria-label^="最近执行列表"] [data-c="show"]').click();
    // 预期 3：编号与附加参数从最近记录恢复
    await expect(f.page.locator('.cmd-params input').first(), "编号与附加参数从最近记录恢复：f.page.locator('.cmd-params input').first()").toHaveValue(a.id);
    await expect(f.page.locator('#cmdExtra'), "编号与附加参数从最近记录恢复：f.page.locator('#cmdExtra')").toHaveValue('--json');
  }
  // 预期 4：恢复记录不再次执行
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '恢复记录不能再次执行');
});
/** 场景：目录读取失败明确报错，重试从真实后端恢复目录且不执行命令。
 * 输入：【接口】目录 GET 注入一次 503 故障；【界面】看错误后点重试。
 * 预期：错误文案原样可见；重试后目录恢复且零执行请求。
 * 单号：REQ-20261025-001（来源 commands-boundary-completion.mjs）。 */
test('SC-CMD-04 目录失败重试', async function test_SC_CMD_04_目录失败重试(t) {
  // 输入：空看板；目录 GET 一次 503「目录暂不可读」
  const f = await i_openCommands(t, { faults: [{ method: 'GET', path: '/api/cli/commands', status: 503, body: { error: '目录暂不可读' }, once: true }] });
  // 预期 1：错误文案原样可见
  await expect(f.page.locator('#commandsView'), "错误文案原样可见：f.page.locator('#commandsView')").toContainText('目录暂不可读');
  // 输入：点击重试
  await f.page.locator('#cmdRetryList').click();
  // 预期 2：目录恢复且零执行请求
  await expect(f.page.locator('#commandsView [data-c="show"]'), "目录恢复且零执行请求：f.page.locator('#commandsView [data-c=\"show\"]')").toBeVisible();
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '重试目录不能执行命令');
});

/** 场景：执行记录丢失（服务端无 run 记录）显示「结果未知」而非成功，不进最近记录、可重试。
 * 输入：【接口】run-status 查询注入一次 404 故障；【界面】填参数后执行并查看最近列表。
 * 预期：结果展示「结果未知」而非成功、执行按钮恢复可用；丢失记录不进最近列表；不自动重发命令。
 * 单号：REQ-20261025-001（来源 commands-migration.mjs#lostExecutionRecordIsUnknownRatherThanSuccess）；
 * REQ-20261031-004（来源同前）。 */
test('SC-CMD-05 执行记录丢失显示未知', async function test_SC_CMD_05_执行记录丢失显示未知(t) {
  // 输入：需求 REQ-20261001-001；run-status 查询一次 404「记录丢失」
  const a = i_item(1), f = await i_openCommands(t, i_boardData({ items: [a] }));
  await i_pickCommand(f, 'show');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await f.environment.http.injectFault({ method: 'GET', path: '/api/cli/run-status', status: 404, body: { error: '记录丢失' }, once: true });
  await f.page.locator('#cmdRun').click();
  // 预期 1：结果展示「结果未知」而非成功，执行按钮恢复可用
  await expect(f.page.locator('.cmd-outwrap'), "结果展示「结果未知」而非成功，执行按钮恢复可用：f.page.locator('.cmd-outwrap')").toContainText('结果未知');
  await expect(f.page.locator('#cmdRun'), "结果展示「结果未知」而非成功，执行按钮恢复可用：f.page.locator('#cmdRun')").toBeEnabled();
  // 预期 2：丢失记录不进最近列表
  await f.page.locator('#commandsView [data-tab="recent"]').click();
  await expect(f.page.locator('.cmd-recent-empty'), "丢失记录不进最近列表：f.page.locator('.cmd-recent-empty')").toBeVisible();
  // 预期 3：丢失不能自动重发命令
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '记录丢失不能自动重发命令');
});
/** 场景：危险命令（delete）必须显式确认——取消零执行且参数不丢，确认后恰好下发一次。
 * 输入：【界面】delete 命令填编号后执行，先取消确认框，再执行并明确确认。
 * 预期：先弹含目标编号的确认框且未执行；取消零执行、参数保留；明确确认后真实执行成功且仅
 * 下发一次。
 * 单号：REQ-20261025-001（来源 commands-migration.mjs#dangerousCommandRequiresExplicitConfirmation）；
 * REQ-20260920-004（来源 req-20260920-004.test.mjs）；REQ-20261031-004（来源同前）。 */
test('SC-CMD-06 危险命令取消与明确确认', async function test_SC_CMD_06_危险命令取消与明确确认(t) {
  // 输入：待接受需求 REQ-20261001-001，delete 填编号后执行
  const a = i_item(1), f = await i_openCommands(t, i_boardData({ items: [a] }));
  await i_pickCommand(f, 'delete');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await f.page.locator('#cmdRun').click();
  // 预期 1：先弹确认框（含目标编号）且未执行
  await expect(f.page.locator('#cmdConfirmCmd'), "先弹确认框（含目标编号）且未执行：f.page.locator('#cmdConfirmCmd')").toContainText(a.id);
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '危险命令未确认不能执行');
  // 输入：取消确认
  await f.page.locator('#cmdConfirmNo').click();
  // 预期 2：取消零执行、参数保留
  await expect(f.page.locator('.cmd-params input').first(), "取消零执行、参数保留：f.page.locator('.cmd-params input').first()").toHaveValue(a.id);
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '取消确认不能执行');
  // 输入：再次执行并明确确认
  await f.page.locator('#cmdRun').click();
  await f.page.locator('#cmdConfirmYes').click();
  // 预期 3：明确确认后真实执行成功，仅此一次
  await expect(f.page.locator('.cmd-outwrap'), "明确确认后真实执行成功，仅此一次：f.page.locator('.cmd-outwrap')").toContainText('成功 · 退出码 0');
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '明确确认只能下发一次');
});
/** 场景：同一命令重复成功在最近列表去重，失败命令不进最近记录。
 * 输入：【界面】show 同参数连续成功执行两次，再注入 run-status 查询故障后执行 list（失败）。
 * 预期：最近列表只保留一条 show（重复成功去重）、失败 list 不入列；两次成功与一次失败各真实
 * 执行一次。
 * 单号：REQ-20261025-001（来源 commands-migration.mjs#sameCommandDeduplicatesAndFailuresDoNotEnterRecent）；
 * BUG-20260921-009（来源 bug-20260921-009.test.mjs）；REQ-20261031-004（来源同前）。 */
test('SC-CMD-07 最近去重与失败不入最近', async function test_SC_CMD_07_最近去重与失败不入最近(t) {
  // 输入：需求 REQ-20261001-001，show 同参数连续成功执行两次
  const a = i_item(1), f = await i_openCommands(t, i_boardData({ items: [a] }));
  await i_pickCommand(f, 'show');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  for (let i = 0; i < 2; i++) {
    await f.page.locator('#cmdRun').click();
    await expect(f.page.locator('.cmd-outwrap'), "SC-CMD-07 最近去重与失败不入最近：f.page.locator('.cmd-outwrap')").toContainText('成功 · 退出码 0');
    await expect(f.page.locator('#cmdRun'), "SC-CMD-07 最近去重与失败不入最近：f.page.locator('#cmdRun')").toBeEnabled();
  }
  // 输入：run-status 查询注入一次 500 后执行 list
  await f.environment.http.injectFault({ method: 'GET', path: '/api/cli/run-status', status: 500, body: { error: '命令查询失败' }, once: true });
  await i_pickCommand(f, 'list');
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-outwrap'), "SC-CMD-07 最近去重与失败不入最近：f.page.locator('.cmd-outwrap')").toContainText('失败');
  // 预期 1：最近列表只保留一条 show（重复成功去重），失败 list 不入列
  await f.page.locator('#commandsView [data-tab="recent"]').click();
  await expect(f.page.locator('[aria-label^="最近执行列表"] [data-c]'), "最近列表只保留一条 show（重复成功去重），失败 list 不入列：f.page.locator('[aria-label^=\"最近执行列表\"] [data-c]')").toHaveCount(1);
  await expect(f.page.locator('[aria-label^="最近执行列表"] [data-c="show"]'), "最近列表只保留一条 show（重复成功去重），失败 list 不入列：f.page.locator('[aria-label^=\"最近执行列表\"] [data-c=\"show\"]')").toBeVisible();
  // 预期 2：两次成功与一次失败各真实执行一次
  assert.equal(f.requests('POST', '/api/cli/run').length, 3, '两次成功和一次失败各执行一次');
});
/** 场景：损坏或非法结构的最近记录不阻断命令页，回到空最近列表且不触发执行。
 * 输入：【数据】localStorage 预置损坏 / 非法结构的最近记录；【界面】打开命令页看最近列表。
 * 预期：命令页正常打开、最近列表为空态；不触发执行请求。
 * 单号：REQ-20261025-001（来源 commands-migration.mjs#corruptStorageIsIgnored）；
 * BUG-20260921-010（来源 bug-20260921-010.test.mjs）；REQ-20261031-004（来源同前）。 */
test('SC-CMD-08 损坏最近记录容错', async function test_SC_CMD_08_损坏最近记录容错(t) {
  // 输入：空看板；依次写入损坏 JSON、非数组、非法 vals 结构的最近记录后刷新
  const f = await i_openCommands(t);
  for (const value of ['{broken', '{"name":"show"}', '[{"name":"show","vals":[],"extra":"","at":"x"}]']) {
    // 共享浏览器上下文不挂 init 脚本（会跨用例泄漏）：页面装载后直写存储再刷新
    await f.page.evaluate(([key, stored]) => localStorage.setItem(key, stored), [`atb.cmd.recents:${i_PROJECT_ROOT}`, value]);
    await f.page.reload();
    // 预期 1：坏记录被忽略，最近列表回空、目录仍可用
    await expect(f.page.locator('.cmd-recent-empty'), "坏记录被忽略，最近列表回空、目录仍可用：f.page.locator('.cmd-recent-empty')").toBeVisible();
    await f.page.locator('#commandsView [data-tab="all"]').click();
    await expect(f.page.locator('[aria-label="命令列表"] [data-c="show"]'), "坏记录被忽略，最近列表回空、目录仍可用：f.page.locator('[aria-label=\"命令列表\"] [data-c=\"show\"]')").toBeVisible();
  }
  // 预期 2：坏记录不能触发命令执行
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '坏记录不能触发命令执行');
});
/** 场景：自研终端安装命令从看板目录退场（终端命令改经 package.json bin 声明 + npm link 安装），serve 只读展示执行影响说明。
 * 输入：【界面】进入命令页全部命令页签，等目录载入后选择 serve。
 * 预期：cli 三条终端安装命令不在看板目录与目录 API；serve 展示重启 / 复用影响说明；阅读说明
 * 不启动服务。
 * 单号：REQ-20261025-001（来源 commands-boundary-completion.mjs#commandListAndEligibilityModel）；
 * REQ-20260920-004（来源 req-20260920-004.test.mjs）；REQ-20261116-001（cli 组退场修订：目录
 * 不再出现 cli 三条，原「禁用+终端指引」断言随唯一标本命令移除而退役）。 */
test('SC-CMD-09 终端命令禁用与serve影响提示', async function test_SC_CMD_09_终端命令禁用与serve影响提示(t) {
  // 输入：空看板，进入命令页全部命令页签，目录载入后选择 serve
  const f = await i_openCommands(t);
  // 预期 1：自研终端安装命令已退役，不出现在看板命令目录（先等目录真实载入再做否定断言；
  // 否定断言用 DOM 计数观察 + node:assert 等价表达——预期值与观测点不变，失败形态为标准断言错误）
  await expect(f.page.locator('#commandsView [data-c="show"]'), "自研终端安装命令已退役，不出现在看板命令目录（先等目录真实载入再做否定断言）：f.page.locator('#commandsView [data-c=\"show\"]')").toBeVisible();
  for (const name of ['cli install', 'cli uninstall', 'cli status']) {
    const rendered = await f.page.locator(`#commandsView [data-c="${name}"]`).count();
    assert.equal(rendered, 0, `自研终端安装命令已退役，不应出现在看板命令目录：${name}（实际 ${rendered} 个）`);
  }
  const catalog = f.requests('GET', '/api/cli/commands').at(-1).serverResponse.json;
  assert.equal(catalog.groups.some((group) => group.id === 'cli'), false, '命令目录 API 不应再返回终端命令组');
  await i_pickCommand(f, 'serve');
  // 预期 2：serve 展示重启/复用影响说明
  await expect(f.page.locator('.cmd-detail'), "serve 展示重启/复用影响说明：f.page.locator('.cmd-detail')").toContainText('执行影响');
  await expect(f.page.locator('.cmd-detail'), "serve 展示重启/复用影响说明：f.page.locator('.cmd-detail')").toContainText('复用现有实例');
  // 预期 3：阅读说明不启动服务
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '阅读影响说明不能启动服务');
});

/** 场景：最近记录按当前项目隔离，切回原项目恢复参数，全程不自动执行。
 * 输入：【数据】主项目执行 show 成功，第二项目独立播种并注册；【界面】切到第二项目看最近
 * 列表，再切回主项目点选最近记录。
 * 预期：第二项目无主项目最近记录；切回后最近记录恢复、参数随记录回填；切换与选择零执行。
 * 单号：REQ-20261025-001（来源 commands-migration.mjs#recentStorageIsProjectScoped）；
 * BUG-20260921-010（来源 bug-20260921-010.test.mjs）；REQ-20261031-004（来源同前）。 */
test('SC-CMD-10 最近记录项目隔离与切回', async function test_SC_CMD_10_最近记录项目隔离与切回(t) {
  // 输入：主项目需求 REQ-20261001-001；第二项目为卷内 scratch 根独立播种（原 Git worktree
  // 承接口径随 lite 化退役），registry 同时注册两个项目
  const a = i_item(1), second = path.join(i_SCRATCH_ROOT, 'second');
  const f = await i_openCommands(t, i_boardData({ items: [a], seed(fs) {
    for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks']) fs.mkdirSync(`${second}/agent-team-board/${dir}`, { recursive: true });
    fs.writeFileSync(`${second}/agent-team-board/runtime/config.json`, JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
    fs.writeFileSync(i_REGISTRY_FILE, JSON.stringify({ version: 1, projects: [i_PROJECT_ROOT, second] }));
  } }));
  // 输入：主项目执行 show 成功
  await i_pickCommand(f, 'show');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-outwrap'), "SC-CMD-10 最近记录项目隔离与切回：f.page.locator('.cmd-outwrap')").toContainText('成功 · 退出码 0');
  // 输入：切到第二项目
  await f.page.locator('#projectSel').selectOption(second);
  // 预期 1：第二项目无主项目最近记录
  await expect(f.page.locator('#commandsView [aria-label^="最近执行列表"] [data-c="show"]'), "第二项目无主项目最近记录：f.page.locator('#commandsView [aria-label^=\"最近执行列表\"] [data-c=\"show\"]')").toHaveCount(0);
  // 输入：切回主项目并点选最近记录
  await f.page.locator('#projectSel').selectOption(i_PROJECT_ROOT);
  // 预期 2：最近记录恢复，参数随记录回填
  await expect(f.page.locator('#commandsView [aria-label^="最近执行列表"] [data-c="show"]'), "最近记录恢复，参数随记录回填：f.page.locator('#commandsView [aria-label^=\"最近执行列表\"] [data-c=\"show\"]')").toHaveCount(1);
  await f.page.locator('#commandsView [aria-label^="最近执行列表"] [data-c="show"]').click();
  await expect(f.page.locator('.cmd-params input').first(), "最近记录恢复，参数随记录回填：f.page.locator('.cmd-params input').first()").toHaveValue(a.id);
  // 预期 3：切换项目与选择最近记录零执行
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '切换项目与选择最近记录不能自动执行命令');
});

/**
 * 场景：浏览器存储不可用（localStorage 访问抛错）时命令会话仍可用——目录可读、执行成功、
 * 会话内最近记录保留；刷新后最近记录不恢复（无处持久化），页面不报错。
 * 输入：【界面】以带 atb-nolstore 参数的地址重开页面（init 脚本对该参数启用抛错 localStorage，
 * 条件化不泄漏其他用例），执行 show 后再刷新。
 * 预期：会话内执行成功且最近列表可见该记录；刷新后最近列表回空、目录可用、零异常执行。
 * 单号 REQ-20261031-004（来源 commands-migration.mjs#unavailableStorageKeepsSessionButNotReload）。 单号 REQ-20261031-004（来源 commands-migration.mjs#recentStorageIsProjectScoped）。
 * 单号：REQ-20261031-004。 */
test('SC-CMD-11 存储不可用会话可用刷新不恢复', async function test_SC_CMD_11_存储不可用会话可用刷新不恢复(t) {
  const a = i_item(1), f = await i_openCommands(t, i_boardData({ items: [a] }));
  // 输入：注入条件化 init 脚本并以存储不可用模式重开页面
  await f.context.addInitScript("if (location.search.includes('atb-nolstore')) Object.defineProperty(window, 'localStorage', { get() { throw new Error('Storage disabled'); } });");
  const url = new URL(f.page.url());
  url.searchParams.set('atb-nolstore', '1');
  await f.page.goto(url.href);
  await f.page.getByRole('button', { name: '命令', exact: true }).click();
  await expect(f.page.locator('#commandsView'), "SC-CMD-11 存储不可用会话可用刷新不恢复：f.page.locator('#commandsView')").toBeVisible();
  // 预期 1：存储不可用不阻断会话——目录可读、执行真实成功
  await f.page.locator('#commandsView [data-tab="all"]').click();
  await i_pickCommand(f, 'show');
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-outwrap'), "存储不可用不阻断会话——目录可读、执行真实成功：f.page.locator('.cmd-outwrap')").toContainText('成功 · 退出码 0');
  // 预期 2：会话内最近记录保留（内存态不依赖存储）
  await f.page.locator('#commandsView [data-tab="recent"]').click();
  await expect(f.page.locator('[aria-label^="最近执行列表"] [data-c="show"]'), "会话内最近记录保留（内存态不依赖存储）：f.page.locator('[aria-label^=\"最近执行列表\"] [data-c=\"show\"]')").toHaveCount(1);
  // 输入：刷新（保持存储不可用模式）
  await f.page.reload();
  await f.page.getByRole('button', { name: '命令', exact: true }).click();
  await f.page.locator('#commandsView [data-tab="recent"]').click();
  // 预期 3：刷新后最近记录不恢复（无处持久化），页面回空最近态、目录仍可用
  await expect(f.page.locator('.cmd-recent-empty'), "刷新后最近记录不恢复（无处持久化），页面回空最近态、目录仍可用：f.page.locator('.cmd-recent-empty')").toBeVisible();
  await f.page.locator('#commandsView [data-tab="all"]').click();
  await expect(f.page.locator('[aria-label="命令列表"] [data-c="show"]'), "刷新后最近记录不恢复（无处持久化），页面回空最近态、目录仍可用：f.page.locator('[aria-label=\"命令列表\"] [data-c=\"show\"]')").toBeVisible();
  // 预期 4：刷新不得自动执行命令
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '刷新不能自动执行命令');
});

/**
 * 场景：命令页初始为空，选同命令保留参数、换命令清空参数，历史输出可回看。
 * 输入：【文件】REQ-20261001-001；【界面】首次进入命令页，show填带空白编号和--json，再选show；执行后换list执行，回看show输出。
 * 预期：默认最近执行且无历史/自动执行；同命令保留有效输入、附加参数归一，换命令清空；历史回看恢复原输出且不再执行。
 * 单号：REQ-20261031-004；来源commands-boundary-completion.mjs#commandSelectionAndInputOwnership、initialStateDefaultsBelongToAction。
 */
test('SC-CMD-12 默认空态参数归属与历史回看', async function test_SC_CMD_12_默认空态参数归属与历史回看(t) {
  // 输入：【文件】REQ-20261001-001；【界面】首次进入命令页，show填带空白编号和--json，再选show；执行后换list执行，回看show输出。
  const a = i_item(1), f = await i_openBoard(t, i_boardData({ items: [a] }));
  await f.page.getByRole('button', { name: '命令', exact: true }).click();
  await expect(f.page.locator('.cmd-recent-empty'), "SC-CMD-12 默认空态参数归属与历史回看：f.page.locator('.cmd-recent-empty')").toBeVisible();
  await expect(f.page.locator('.cmd-hist-empty'), "SC-CMD-12 默认空态参数归属与历史回看：f.page.locator('.cmd-hist-empty')").toBeVisible();
  await expect(f.page.locator('#cmdRun'), "SC-CMD-12 默认空态参数归属与历史回看：f.page.locator('#cmdRun')").toHaveCount(0);
  assert.equal(f.requests('POST', '/api/cli/run').length, 0, '进入命令页不能自动执行');

  await f.page.locator('#commandsView [data-tab="all"]').click();
  await i_pickCommand(f, 'show');
  await expect(f.page.locator('.cmd-params input').first(), "SC-CMD-12 默认空态参数归属与历史回看：f.page.locator('.cmd-params input').first()").toHaveValue('');
  await expect(f.page.locator('#cmdExtra'), "SC-CMD-12 默认空态参数归属与历史回看：f.page.locator('#cmdExtra')").toHaveValue('');
  await f.page.locator('.cmd-params input').first().fill(`  ${a.id}  `);
  await expect(f.page.locator('.cmd-params input').first(), "SC-CMD-12 默认空态参数归属与历史回看：f.page.locator('.cmd-params input').first()").toHaveValue(`  ${a.id}  `);
  await f.page.locator('#cmdExtra').fill('  --json  ');
  await i_pickCommand(f, 'show');
  await expect(f.page.locator('.cmd-params input').first(), "SC-CMD-12 默认空态参数归属与历史回看：f.page.locator('.cmd-params input').first()").toHaveValue(a.id);
  await expect(f.page.locator('#cmdExtra'), "SC-CMD-12 默认空态参数归属与历史回看：f.page.locator('#cmdExtra')").toHaveValue('--json');
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-outwrap'), "SC-CMD-12 默认空态参数归属与历史回看：f.page.locator('.cmd-outwrap')").toContainText('成功 · 退出码 0');
  const first = await f.page.locator('.cmd-outwrap').innerText();

  await i_pickCommand(f, 'list');
  await expect(f.page.locator('#cmdExtra'), "SC-CMD-12 默认空态参数归属与历史回看：f.page.locator('#cmdExtra')").toHaveValue('');
  await f.page.locator('#cmdRun').click();
  await expect(f.page.locator('.cmd-hist-row'), "SC-CMD-12 默认空态参数归属与历史回看：f.page.locator('.cmd-hist-row')").toHaveCount(2);
  await f.page.locator('.cmd-hist-row button[data-n="1"]').click();
  await expect.poll(() => f.page.locator('.cmd-outwrap').innerText(), { message: "SC-CMD-12 默认空态参数归属与历史回看：() => f.page.locator('.cmd-outwrap').innerText()" }).toBe(first);
  await f.page.locator('.cmd-hist-row button[data-n="1"]').click();
  await expect.poll(() => f.page.locator('.cmd-outwrap').innerText(), { message: "SC-CMD-12 默认空态参数归属与历史回看：() => f.page.locator('.cmd-outwrap').innerText()" }).toBe(first);
  assert.equal(f.requests('POST', '/api/cli/run').length, 2, '参数浏览和重复回看不能重发命令');
});

/**
 * 场景：命令执行资格覆盖未初始化、必填缺失、已就绪和执行中四态。
 * 输入：【文件】先为空项目，再为包含REQ-20261001-001的看板；【界面】搜索带空白的show，填写编号，挂起真实执行响应。
 * 预期：未初始化和缺必填禁用；填齐启用；在途禁用，响应释放后恢复，始终只下发一次。
 * 单号：REQ-20261031-004；来源commands-boundary-completion.mjs#commandListAndEligibilityModel。
 */
test('SC-CMD-13 初始化必填与运行资格矩阵', async function test_SC_CMD_13_初始化必填与运行资格矩阵(t) {
  // 输入：【文件】先为空项目，再为包含REQ-20261001-001的看板；【界面】搜索带空白的show，填写编号，挂起真实执行响应。
  const empty = await i_openCommands(t, { uninitializedBoard: true });
  await i_pickCommand(empty, 'show');
  await empty.page.locator('.cmd-params input').first().fill('REQ-20261001-001');
  await expect(empty.page.locator('.cmd-detail'), "SC-CMD-13 初始化必填与运行资格矩阵：empty.page.locator('.cmd-detail')").toContainText('当前项目尚未初始化看板');
  await expect(empty.page.locator('#cmdRun'), "SC-CMD-13 初始化必填与运行资格矩阵：empty.page.locator('#cmdRun')").toBeDisabled();
  assert.equal(empty.requests('POST', '/api/cli/run').length, 0, '未初始化项目不能执行看板命令');

  const a = i_item(1), f = await i_openCommands(t, i_boardData({ items: [a] }));
  await f.page.locator('#cmdSearch').fill('  ShOw  ');
  await expect(f.page.locator('[aria-label="命令列表"] [data-c="show"]'), "SC-CMD-13 初始化必填与运行资格矩阵：f.page.locator('[aria-label=\"命令列表\"] [data-c=\"show\"]')").toBeVisible();
  await expect(f.page.locator('[aria-label="命令列表"] [data-c="list"]'), "SC-CMD-13 初始化必填与运行资格矩阵：f.page.locator('[aria-label=\"命令列表\"] [data-c=\"list\"]')").toHaveCount(0);
  await i_pickCommand(f, 'show');
  await expect(f.page.locator('#cmdRun'), "SC-CMD-13 初始化必填与运行资格矩阵：f.page.locator('#cmdRun')").toBeDisabled();
  await f.page.locator('.cmd-params input').first().fill(a.id);
  await expect(f.page.locator('#cmdRun'), "SC-CMD-13 初始化必填与运行资格矩阵：f.page.locator('#cmdRun')").toBeEnabled();
  const gate = Promise.withResolvers();
  await f.environment.http.injectFault({ method: 'POST', path: '/api/cli/run', phase: 'response', wait: gate.promise, once: true });
  try {
    await f.page.locator('#cmdRun').click();
    await expect.poll(() => f.requests('POST', '/api/cli/run').length, { message: "SC-CMD-13 初始化必填与运行资格矩阵：() => f.requests('POST', '/api/cli/run').length" }).toBe(1);
    await expect(f.page.locator('#cmdRun'), "SC-CMD-13 初始化必填与运行资格矩阵：f.page.locator('#cmdRun')").toBeDisabled();
  } finally { gate.resolve(); }
  await expect(f.page.locator('#cmdRun'), "SC-CMD-13 初始化必填与运行资格矩阵：f.page.locator('#cmdRun')").toBeEnabled();
  await expect(f.page.locator('.cmd-outwrap'), "SC-CMD-13 初始化必填与运行资格矩阵：f.page.locator('.cmd-outwrap')").toContainText('成功 · 退出码 0');
  assert.equal(f.requests('POST', '/api/cli/run').length, 1, '资格变化不能重复下发');
});

/** 场景：英文界面命令注册表分组名为英文词条（EN_CLI 并入主词典后运行时 t() 可查），
 * 切回中文恢复中文分组名。
 * 输入：【界面】打开命令模块后切英文，再切回中文。
 * 预期：英文界面分组名显示英文词条且不残留中文；切回中文恢复中文分组名。
 * 单号：BUG-20260925-003（来源 bug-20260925-003.test.mjs B2/B6 界面残留段）。 */
test('SC-CMD-14 英文界面分组名词条', async function test_SC_CMD_14_英文界面分组名词条(t) {
  const a = i_item(1), f = await i_openBoard(t, i_boardData({ items: [a] }));
  await f.page.getByRole('button', { name: '命令', exact: true }).click();
  // 输入：切英文界面
  await f.page.locator('#btnLang').click();
  // 预期 1：分组名显示英文（数据与分发 / 条目生命周期）
  await expect(f.page.locator('#commandsView'), "分组名显示英文（数据与分发 / 条目生命周期）：f.page.locator('#commandsView')").toContainText('Data & distribution');
  await expect(f.page.locator('#commandsView'), "分组名显示英文（数据与分发 / 条目生命周期）：f.page.locator('#commandsView')").toContainText('Item lifecycle');
  const grpTexts = await f.page.locator('.cmd-grp').allTextContents();
  assert.ok(grpTexts.length >= 2 && grpTexts.every(t => !/[\u4e00-\u9fff]/.test(t)), `英文界面分组名不得残留中文（实际：${grpTexts.join('、')}）`);
  // 输入：切回中文
  await f.page.locator('#btnLang').click();
  // 预期 2：分组名恢复中文
  await expect(f.page.locator('#commandsView'), "分组名恢复中文：f.page.locator('#commandsView')").toContainText('数据与分发');
  await expect(f.page.locator('#commandsView'), "分组名恢复中文：f.page.locator('#commandsView')").toContainText('条目生命周期');
});
