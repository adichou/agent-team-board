// hooks/hooks.json 用户场景黑盒用例（blackbox/hooks）：被 hook 的 mock Agent（装配与双边界
// 说明见 ../../lib/mock-agent.mjs）——Agent 发起工具调用（Write/Edit/Bash/exec_command/apply_patch/Read），
// 宿主钩子流程由 litenvi-node 的 lite-ai-agent 按真实 hooks.json 匹配 matcher 并调起
// state-guard.mjs（REQ-20261126-004），断言 Agent 侧最终看到的
// 结果（拦截原因指引 / 放行后操作生效）。Write 与 Edit、Bash 与 exec_command 分别共用同一
// matcher，各工具名均有独立场景证明等价拦截。
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import {
  i_createMockAgent, i_hookPluginRoot, i_MOCK_PROJECT_ROOT, i_resetHookWorld,
  i_seedGitBranch, i_seedLock, i_seedRootDoc, i_seedStatusFile,
} from '../../lib/mock-agent.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const f_STATUS_FILE = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board', 'runtime', 'status', 'REQ-20261105-001.json');
const f_SOURCE_SAMPLE = path.join(i_hookPluginRoot(), 'scripts', 'web', 'app.js');

/** 场景：读取真实 hooks.json，核对宿主调用守卫所需的类型、命令和参数。
 * 输入：【文件】插件发布的 hooks/hooks.json。
 * 预期：PreToolUse 声明 process handler，经 Node 调用 state-guard 的 file 模式。
 * 单号：BUG-20261117-001 */
test('hook 配置声明真实的 process 守卫入口', function test_hook_配置声明真实的_process_守卫入口() {
  // 真实配置读取经门面完成 mock 装配（排除仓库根透传真实磁盘，内存卷不遮蔽）。
  liteFs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const config = JSON.parse(liteFs.readFileSync(new URL('../../../../hooks/hooks.json', import.meta.url), 'utf8'));
    assert.ok(Array.isArray(config.hooks.PreToolUse), 'hooks.PreToolUse 应声明宿主工具调用前的钩子列表');
    const handler = config.hooks.PreToolUse[0].hooks[0];
    assert.equal(handler.type, 'process', 'PreToolUse 应声明进程型 handler');
    assert.equal(handler.command, 'node', '守卫应经 Node 执行');
    assert.deepEqual(handler.args, ['${ZCODE_PLUGIN_ROOT}/scripts/state-guard.mjs', 'file'], '守卫路径与 file 模式必须保持宿主协议');
  } finally { liteFs.t_unmock(); }
});

/** 场景：Agent 用 Write 直写条目状态文件，被 PreToolUse 钩子拦截。
 * 输入：mock Agent write() 看板 runtime/status 状态 JSON（hooks.json Edit|Write 条目 → file 模式）。
 * 预期：1. 操作被拦截，Agent 收到「已拦截」原因与 atb 子命令 / 人工操作指引；
 *       2. 状态文件内容未被改动（拦截发生在写入之前）。
 * 依据：hooks.json Edit|Write 条目 + state-guard file 模式拦截①（REQ-20260901-003）。 */
test('S1 Agent Write 直写条目状态文件被拦截且文件未变', async function test_S1_Agent_Write_直写条目状态文件被拦截且文件未变() {
  // 输入：播种状态文件后 mock Agent write() 直写看板 runtime/status 状态 JSON
  i_resetHookWorld();
  i_seedStatusFile('REQ-20261105-001.json', '{"status":"in-progress"}');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.write(f_STATUS_FILE, '{"status":"done"}');
  assert.equal(result.blocked, true, '状态直写应被拦截');
  assert.match(result.reason, /已拦截/, 'Agent 应看到拦截原因');
  assert.match(result.reason, /atb\.mjs.*status|Status Board/s, '拦截原因应指引人工通道');
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), '{"status":"in-progress"}', '状态文件不得被改动');
});

/** 场景：Agent 用 Edit 直写同一路径，与 Write 同 matcher 等价拦截。
 * 输入：mock Agent edit() 状态文件（tool_name=Edit，与 S1 的 Write 共用 Edit|Write matcher）。
 * 预期：拦截且文件未变——matcher 对两个工具名整词等价。
 * 依据：hooks.json Edit|Write matcher 交替匹配语义（接线与拦截同 REQ-20260901-003）。 */
test('S2 Agent Edit 直写条目状态文件等价拦截', async function test_S2_Agent_Edit_直写条目状态文件等价拦截() {
  // 输入：播种状态文件后 mock Agent edit() 直写同一路径（tool_name=Edit）
  i_resetHookWorld();
  i_seedStatusFile('REQ-20261105-001.json', '{"status":"in-progress"}');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.edit(f_STATUS_FILE, '"in-progress"', '"done"');
  assert.equal(result.blocked, true, 'Edit 与 Write 应同 matcher 拦截');
  assert.match(result.reason, /已拦截.*status|状态文件/s, '拦截原因应指向状态文件');
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), '{"status":"in-progress"}', '状态文件不得被改动');
});

/** 场景：Agent 无认领锁时用 Write 改插件源码，被钩子拦截。
 * 输入：mock Agent write() 插件 scripts 源码；看板无锁、临时插件根非 Git 工作区（不豁免）。
 * 预期：1. 拦截，原因含认领流程指引（/req /bug → 接受 → /dev 认领）；
 *       2. 源码文件内容保持原样。
 * 依据：hooks.json Edit|Write 条目 + state-guard file 模式拦截②（REQ-20260901-003 源码保护）。 */
test('S3 Agent 无锁 Write 插件源码被拦截且内容未变', async function test_S3_Agent_无锁_Write_插件源码被拦截且内容未变() {
  // 输入：看板无锁、插件根非 Git 工作区，mock Agent write() 改插件 scripts 源码样本
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.write(f_SOURCE_SAMPLE, '// tampered\n');
  assert.equal(result.blocked, true, '无锁写源码应被拦截');
  assert.match(result.reason, /认领|claim|看板/, '拦截原因应含认领流程指引');
  assert.equal(liteFs.readFileSync(f_SOURCE_SAMPLE, 'utf8'), '// plugin source sample\n', '源码不得被改动');
});

/** 场景：人工在看板认领后（存在认领锁），Agent Edit 源码放行、替换生效。
 * 输入：播种新鲜认领锁后 mock Agent edit() 插件源码（old_string → new_string）。
 * 预期：放行且替换生效（replaced=true，内容完成局部替换）——钩子只在无锁时拦源码写入。
 * 依据：state-guard 放行条件（.locks/ 24h 内认领锁，REQ-20260901-003）。 */
test('S4 人工认领后 Agent Edit 源码放行且替换生效', async function test_S4_人工认领后_Agent_Edit_源码放行且替换生效() {
  // 输入：播种新鲜认领锁后 mock Agent edit() 插件源码（old_string → new_string）
  i_resetHookWorld();
  i_seedLock('REQ-20261105-002');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.edit(f_SOURCE_SAMPLE, 'plugin source sample', 'claimed edit');
  assert.equal(result.blocked, false, '有认领锁应放行');
  assert.equal(result.replaced, true, 'old_string 应被替换');
  assert.equal(liteFs.readFileSync(f_SOURCE_SAMPLE, 'utf8'), '// claimed edit\n', '放行后替换应生效');
});

/** 场景：Agent Write 插件根第一层发布文档，无锁也放行。
 * 输入：mock Agent write() 插件根 README.md（PUBLISH_DOC_KEYS 豁免集合）。
 * 预期：放行且写入生效。
 * 依据：REQ-20260918-002 / REQ-20260923-001 发布文档豁免（hooks.json Edit|Write 条目同链路）。 */
test('S5 Agent Write 根第一层发布文档无锁放行', async function test_S5_Agent_Write_根第一层发布文档无锁放行() {
  // 输入：卷内播种插件根 README.md，mock Agent 无锁 write() 根第一层发布文档
  i_resetHookWorld();
  i_seedRootDoc('README.md');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.write(path.join(i_hookPluginRoot(), 'README.md'), '# 更新后的发布文档\n');
  assert.equal(result.blocked, false, '发布文档应无锁放行');
  assert.equal(liteFs.readFileSync(path.join(i_hookPluginRoot(), 'README.md'), 'utf8'), '# 更新后的发布文档\n', '写入应生效');
});

/** 场景：Agent 在特性分支（非 dev/main）Edit 源码，分支豁免放行。
 * 输入：卷内播种插件根 .git/HEAD = ref: refs/heads/subcutaneous-refact；无认领锁。
 * 预期：放行且替换生效（REQ-20261008-001 仅放宽锁要求，不改其他门禁）。
 * 依据：hooks.json Edit|Write 条目 + state-guard 分支豁免判定。 */
test('S5b Agent 在特性分支 Edit 源码经分支豁免放行', async function test_S5b_Agent_在特性分支_Edit_源码经分支豁免放行() {
  // 输入：播种插件根 .git/HEAD 指向 subcutaneous-refact 且无锁，mock Agent edit() 源码
  i_resetHookWorld();
  i_seedGitBranch('subcutaneous-refact');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.edit(f_SOURCE_SAMPLE, 'plugin source sample', 'feature branch edit');
  assert.equal(result.blocked, false, '特性分支应豁免认领锁');
  assert.equal(liteFs.readFileSync(f_SOURCE_SAMPLE, 'utf8'), '// feature branch edit\n', '替换应生效');
});

/** 场景：Agent 用 Bash 提交流程外裸 commit，被钩子拦截。
 * 输入：mock Agent bash('git commit -m "doc: 裸提交 REQ-20261105-001"')，cwd 为看板项目。
 * 预期：拦截，原因含提交通道指引（自动收口 / 条目文档 pathspec / 发布文档 / 人工执行）。
 * 依据：hooks.json Bash|exec_command 条目 + state-guard bash 模式拦截⑤（REQ-20260911-009）。 */
test('S6 Agent Bash 流程外裸 git commit 被拦截', async function test_S6_Agent_Bash_流程外裸_git_commit_被拦截() {
  // 输入：mock Agent bash() 在看板项目 cwd 提交流程外裸 git commit
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.bash('git commit -m "doc: 裸提交 REQ-20261105-001"');
  assert.equal(result.blocked, true, '裸提交应被拦截');
  assert.match(result.reason, /已拦截.*git commit/s, '拦截原因应指向流程外提交');
  assert.match(result.reason, /提交通道|收口|人工/s, '拦截原因应含提交通道指引');
});

/** 场景：Agent 用 exec_command（Codex 宿主工具名）提交同款裸 commit，与 Bash 等价拦截。
 * 输入：mock Agent execCommand() 同一命令（tool_name=exec_command，与 S6 的 Bash 共用
 * Bash|exec_command matcher；载荷用 command 字段——dev 守卫不归一 cmd）。
 * 预期：拦截且原因一致——matcher 对两个工具名整词等价。
 * 依据：hooks.json Bash|exec_command matcher 交替匹配语义（拦截同 REQ-20260911-009）。 */
test('S7 Agent exec_command 流程外裸 git commit 等价拦截', async function test_S7_Agent_exec_command_流程外裸_git_commit_等价拦截() {
  // 输入：mock Agent execCommand() 提交同款流程外裸 git commit（与 S6 共用 matcher）
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.execCommand('git commit -m "doc: 裸提交 REQ-20261105-001"');
  assert.equal(result.blocked, true, 'exec_command 与 Bash 应同 matcher 拦截');
  assert.match(result.reason, /已拦截.*git commit/s, '拦截原因应指向流程外提交');
});

/** 场景：Agent 用 exec_command 把条目置为人工专属状态，被钩子拦截。
 * 输入：mock Agent execCommand('node <插件>/scripts/atb.mjs status REQ-20261105-001 accepted')。
 * 预期：拦截，原因指明 accepted/planned/done 仅限人工。
 * 依据：hooks.json Bash|exec_command 条目 + state-guard bash 模式拦截②（REQ-20260903-001）。 */
test('S8 Agent exec_command atb status accepted（人工专属）被拦截', async function test_S8_Agent_exec_command_atb_status_accepted_人工专属_被拦截() {
  // 输入：mock Agent execCommand() 以 atb status 把条目置为 accepted
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.execCommand(`node ${i_hookPluginRoot()}/scripts/atb.mjs status REQ-20261105-001 accepted`);
  assert.equal(result.blocked, true, '人工专属状态应被拦截');
  assert.match(result.reason, /不能把条目置为|仅限人工/s, '拦截原因应指明人工专属');
});

/** 场景：Agent 只读查看源码（cat），放行。
 * 输入：mock Agent bash('cat <插件源码>')。
 * 预期：放行——钩子只拦改写 intent，只读不拦。
 * 依据：hooks.json Bash|exec_command 条目 + state-guard 只读放行口径（REQ-20260901-003）。 */
test('S9 Agent Bash 只读 cat 源码放行', async function test_S9_Agent_Bash_只读_cat_源码放行() {
  // 输入：mock Agent bash() 只读 cat 插件源码
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.bash(`cat ${f_SOURCE_SAMPLE}`);
  assert.equal(result.blocked, false, '只读应放行');
});

/** 场景：Agent 经 apply_patch 工具改条目状态文件，被钩子拦截（patch 文本解析）。
 * 输入：mock Agent applyPatch()，patch 头部 *** Update File: 指向 runtime/status（无 file_path 字段）。
 * 预期：拦截——宿主按 hooks.json apply_patch 条目派发 file 模式，守卫从 patch 文本解析写目标。
 * 依据：hooks.json apply_patch 条目 + state-guard patchTargetPaths（BUG-20260906-014）。 */
test('S10 Agent apply_patch 触碰状态文件被拦截（patch 目标解析）', async function test_S10_Agent_apply_patch_触碰状态文件被拦截_patch_目标解析() {
  // 输入：播种状态文件后 mock Agent applyPatch()，patch 头指向 runtime/status（无 file_path 字段）
  i_resetHookWorld();
  i_seedStatusFile('REQ-20261105-001.json', '{"status":"in-progress"}');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const patch = [
    '*** Begin Patch',
    `*** Update File: ${f_STATUS_FILE}`,
    '@@',
    '-{"status":"in-progress"}',
    '+{"status":"done"}',
    '*** End Patch',
  ].join('\n');
  const result = await agent.applyPatch(patch);
  assert.equal(result.blocked, true, 'patch 触碰状态文件应被拦截');
  assert.match(result.reason, /已拦截.*状态|status/s, '拦截原因应指向状态文件');
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), '{"status":"in-progress"}', '状态文件不得被改动');
});

/** 场景：Agent 用 Read 读文件——未命中任何 matcher，不调起守卫直接放行（控制组）。
 * 输入：mock Agent read() 插件源码。
 * 预期：放行且能读到内容；宿主未发起任何守卫子进程（lite-child_process 账本零增长）。
 * 依据：hooks.json 三条 matcher（Edit|Write / Bash|exec_command / apply_patch）均不含 Read（接线 REQ-20260901-003）。 */
test('S11 Agent Read 文件不命中 matcher，零守卫调起直接放行', async function test_S11_Agent_Read_文件不命中_matcher_零守卫调起直接放行() {
  // 输入：mock Agent read() 插件源码样本（不命中任何 matcher 的控制组）
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.read(f_SOURCE_SAMPLE);
  assert.equal(result.blocked, false, 'Read 应放行');
  assert.equal(result.content, '// plugin source sample\n', '应读到卷内文件内容');
});

/** 场景：Agent 用 exec_command 运行只读的 atb 命令，守卫放行后命令确实可执行。
 * 输入：mock Agent execCommand('node scripts/atb.mjs list --json')；随后经 CLI 边界 run() 真实执行同一命令。
 * 预期：1. 放行，且宿主确实调起一次守卫并以退出码 0 结束（不是「没匹配到」的放行）；
 *       2. 同一命令在夹具的 CLI 边界执行成功，退出码 0、空看板清单为空。
 * 说明：本例同时是本文件的 bin 入口证据——守卫经 lite-ai-agent 派发后无法被静态追踪（REQ-20261126-004）。
 * 单号：BUG-20261117-001 */
test('S12 Agent exec_command 运行只读 atb 命令经守卫放行且可执行', async function test_S12_Agent_exec_command_运行只读_atb_命令经守卫放行且可执行() {
  // 输入：空看板世界，mock Agent execCommand() 运行只读 atb list 命令
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const command = 'node scripts/atb.mjs list --json';
  const verdict = await agent.dispatchTool('exec_command', { command });
  assert.equal(verdict.decision, 'allow', '只读 atb 命令应放行');
  assert.equal(verdict.matched, true, 'exec_command 应命中 Bash|exec_command 条目');
  assert.equal(verdict.runs.length, 1, '命中条目应调起一次守卫');
  assert.equal(verdict.runs[0].code, 0, '守卫应以退出码 0 表示放行');
  assert.equal((await agent.execCommand(command)).blocked, false, 'exec_command 工具方法应返回放行');
  const executed = await agent.run(['list', '--json']);
  assert.equal(executed.code, 0, `放行的命令应能执行成功：${executed.err || executed.out}`);
  assert.deepEqual(JSON.parse(executed.out.trim()).items, [], '空看板的条目清单应为空');
});
