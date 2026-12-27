// hooks/hooks.json 用户场景黑盒用例（blackbox/hooks）：被 hook 的 mock Agent（装配与双边界
// 说明见 ../../lib/mock-agent.mjs）——Agent 发起工具调用（Write/Edit/Bash/exec_command/apply_patch/Read），
// 宿主钩子流程由 litenvi-node 的 lite-ai-agent 按真实 hooks.json 匹配 matcher 并调起
// state-guard.mjs（REQ-20261126-004），断言 Agent 侧最终看到的
// 结果（拦截原因指引 / 放行后操作生效）。Write 与 Edit、Bash 与 exec_command 分别共用同一
// matcher，各工具名均有独立场景证明等价拦截。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import {
  i_createMockAgent, i_hookPluginRoot, i_MOCK_PROJECT_ROOT, i_resetHookWorld,
  i_seedGitBranch, i_seedLock, i_seedRootDoc, i_seedStatusFile,
} from '../../lib/mock-agent.mjs';

const f_STATUS_FILE = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board', 'runtime', 'status', 'REQ-20261105-001.json');
const f_SOURCE_SAMPLE = path.join(i_hookPluginRoot(), 'scripts', 'web', 'app.js');

/** 场景：Agent 用 Write 直写条目状态文件，被 PreToolUse 钩子拦截。
 * 输入：mock Agent write() 看板 runtime/status 状态 JSON（hooks.json Edit|Write 条目 → file 模式）。
 * 预期：1. 操作被拦截，Agent 收到「已拦截」原因与 atb 子命令 / 人工操作指引；
 *       2. 状态文件内容未被改动（拦截发生在写入之前）。
 * 依据：hooks.json Edit|Write 条目 + state-guard file 模式拦截①（REQ-20260901-003）。
 * 单号：REQ-20260901-003。 */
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
 * 依据：hooks.json Edit|Write matcher 交替匹配语义（接线与拦截同 REQ-20260901-003）。
 * 单号：REQ-20260901-003。 */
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
 * 依据：hooks.json Edit|Write 条目 + state-guard file 模式拦截②（REQ-20260901-003 源码保护）。
 * 单号：REQ-20260901-003。 */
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
 * 输入：播种新鲜认领锁后 mock Agent 先读取、再 edit() 插件源码（old_string → new_string）。
 * 预期：放行且替换生效（replaced=true，内容完成局部替换）——钩子只在无锁时拦源码写入；
 *       编辑已有文件前须经同一实例读取（REQ-20261130-002，宿主读取状态检查）。
 * 依据：state-guard 放行条件（.locks/ 24h 内认领锁，REQ-20260901-003）。
 * 单号：REQ-20261130-002；REQ-20260901-003。 */
test('S4 人工认领后 Agent Edit 源码放行且替换生效', async function test_S4_人工认领后_Agent_Edit_源码放行且替换生效() {
  // 输入：播种新鲜认领锁后 mock Agent 读取并 edit() 插件源码（old_string → new_string）
  i_resetHookWorld();
  i_seedLock('REQ-20261105-002');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  await agent.read(f_SOURCE_SAMPLE);
  const result = await agent.edit(f_SOURCE_SAMPLE, 'plugin source sample', 'claimed edit');
  assert.equal(result.blocked, false, '有认领锁应放行');
  assert.equal(result.replaced, true, 'old_string 应被替换');
  assert.equal(liteFs.readFileSync(f_SOURCE_SAMPLE, 'utf8'), '// claimed edit\n', '放行后替换应生效');
});

/** 场景：Agent Write 插件根第一层发布文档，无锁也放行。
 * 输入：mock Agent 先读取、再 write() 插件根 README.md（PUBLISH_DOC_KEYS 豁免集合）。
 * 预期：放行且写入生效（覆盖已有文件前经同一实例读取，REQ-20261130-002）。
 * 依据：REQ-20260918-002 / REQ-20260923-001 发布文档豁免（hooks.json Edit|Write 条目同链路）。
 * 单号：REQ-20261130-002；REQ-20260918-002；REQ-20260923-001。 */
test('S5 Agent Write 根第一层发布文档无锁放行', async function test_S5_Agent_Write_根第一层发布文档无锁放行() {
  // 输入：卷内播种插件根 README.md，mock Agent 读取后无锁 write() 根第一层发布文档
  i_resetHookWorld();
  i_seedRootDoc('README.md');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const readme = path.join(i_hookPluginRoot(), 'README.md');
  await agent.read(readme);
  const result = await agent.write(readme, '# 更新后的发布文档\n');
  assert.equal(result.blocked, false, '发布文档应无锁放行');
  assert.equal(liteFs.readFileSync(readme, 'utf8'), '# 更新后的发布文档\n', '写入应生效');
});

/** 场景：Agent Write 插件根第一层教程文档 GUIDE.md（及其英文份），无锁也放行。
 * 输入：mock Agent 先读取、再 write() 插件根 GUIDE.md 与 GUIDE_en.md。
 * 预期：两份教程文档与四类标准发布文档同口径放行，写入生效。
 * 依据：REQ-20261201-008 SPEC-07——GUIDE 成为标准发布文档，沿用 REQ-20260918-002 / REQ-20260923-001 的根第一层发布文档豁免。
 * 单号：REQ-20261201-008；REQ-20260918-002；REQ-20260923-001。 */
test('S5c Agent Write 根第一层 GUIDE 教程文档无锁放行', async function test_S5c_Agent_Write_根第一层_GUIDE_教程文档无锁放行() {
  // 输入：卷内播种插件根 GUIDE.md 与 GUIDE_en.md，mock Agent 读取后无锁 write() 两份教程文档
  i_resetHookWorld();
  i_seedRootDoc('GUIDE.md');
  i_seedRootDoc('GUIDE_en.md');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const guide = path.join(i_hookPluginRoot(), 'GUIDE.md');
  const guideEn = path.join(i_hookPluginRoot(), 'GUIDE_en.md');
  await agent.read(guide);
  await agent.read(guideEn);
  const cn = await agent.write(guide, '# GUIDE\n\n# 安装\n');
  const en = await agent.write(guideEn, '# GUIDE\n\n# Install\n');
  // 预期 1：中文教程无锁放行且写入生效
  assert.equal(cn.blocked, false, `中文教程应无锁放行（拦截原因：${cn.reason || '无'}）`);
  assert.equal(liteFs.readFileSync(guide, 'utf8'), '# GUIDE\n\n# 安装\n', '中文教程写入应生效');
  // 预期 2：英文教程同口径放行且写入生效
  assert.equal(en.blocked, false, `英文教程应无锁放行（拦截原因：${en.reason || '无'}）`);
  assert.equal(liteFs.readFileSync(guideEn, 'utf8'), '# GUIDE\n\n# Install\n', '英文教程写入应生效');
});

/** 场景：Agent 在特性分支（非 dev/main）Edit 源码，分支豁免放行。
 * 输入：卷内播种插件根 .git/HEAD = ref: refs/heads/subcutaneous-refact；无认领锁；Agent 先读取再 edit。
 * 预期：放行且替换生效（REQ-20261008-001 仅放宽锁要求，不改其他门禁）。
 * 依据：hooks.json Edit|Write 条目 + state-guard 分支豁免判定。
 * 单号：REQ-20261008-001。 */
test('S5b Agent 在特性分支 Edit 源码经分支豁免放行', async function test_S5b_Agent_在特性分支_Edit_源码经分支豁免放行() {
  // 输入：播种插件根 .git/HEAD 指向 subcutaneous-refact 且无锁，mock Agent 读取并 edit() 源码
  i_resetHookWorld();
  i_seedGitBranch('subcutaneous-refact');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  await agent.read(f_SOURCE_SAMPLE);
  const result = await agent.edit(f_SOURCE_SAMPLE, 'plugin source sample', 'feature branch edit');
  assert.equal(result.blocked, false, '特性分支应豁免认领锁');
  assert.equal(liteFs.readFileSync(f_SOURCE_SAMPLE, 'utf8'), '// feature branch edit\n', '替换应生效');
});

/** 场景：Agent 用 Bash 提交流程外裸 commit，被钩子拦截。
 * 输入：mock Agent bash('git commit -m "doc: 裸提交 REQ-20261105-001"')，cwd 为看板项目。
 * 预期：拦截，原因含提交通道指引（自动收口 / 条目文档 pathspec / 发布文档 / 人工执行）。
 * 依据：hooks.json Bash|exec_command 条目 + state-guard bash 模式拦截⑤（REQ-20260911-009）。
 * 单号：REQ-20261105-001；REQ-20260911-009。 */
test('S6 Agent Bash 流程外裸 git commit 被拦截', async function test_S6_Agent_Bash_流程外裸_git_commit_被拦截() {
  // 输入：mock Agent bash() 在看板项目 cwd 提交流程外裸 git commit
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const result = await agent.bash('git commit -m "doc: 裸提交 REQ-20261105-001"');
  assert.equal(result.blocked, true, '裸提交应被拦截');
  assert.match(result.reason, /已拦截.*git commit/s, '拦截原因应指向流程外提交');
  assert.match(result.reason, /提交通道|收口|人工/s, '拦截原因应含提交通道指引');
});

/** 场景：Agent 用 Codex 宿主的 exec_command 提交同款裸 commit，与 Bash 等价拦截。
 * 输入：codex 宿主的 mock Agent execCommand() 同一命令（exec_command 是 Codex 的终端工具，
 *       钩子中规范名为 Bash、输入字段为 command，由宿主归一）。
 * 预期：拦截且原因一致——两个宿主的终端命令走同一守卫。
 * 依据：hooks/codex.json Bash|exec_command 条目与 hooks.json 同链路（拦截同 REQ-20260911-009）。
 * 修订：REQ-20261130-002——新宿主接口里 exec_command 只属于 Codex，原用例在 ZCode 宿主上调用它已不成立。
 * 单号：REQ-20260911-009；REQ-20261130-002。 */
test('S7 Agent exec_command 流程外裸 git commit 等价拦截', async function test_S7_Agent_exec_command_流程外裸_git_commit_等价拦截() {
  // 输入：codex 宿主的 mock Agent execCommand() 提交同款流程外裸 git commit（与 S6 共用守卫）
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
  const result = await agent.execCommand('git commit -m "doc: 裸提交 REQ-20261105-001"');
  assert.equal(result.blocked, true, 'exec_command 与 Bash 应同 matcher 拦截');
  assert.match(result.reason, /已拦截.*git commit/s, '拦截原因应指向流程外提交');
});

/** 场景：Agent 用 exec_command 把条目置为人工专属状态，被钩子拦截。
 * 输入：codex 宿主的 mock Agent execCommand('atb status REQ-20261105-001 accepted')。
 * 预期：拦截，原因指明 accepted/planned/done 仅限人工。
 * 依据：hooks/codex.json Bash|exec_command 条目 + state-guard bash 模式拦截②（REQ-20260903-001）。
 * 修订：REQ-20261130-002——exec_command 改由 Codex 宿主发起；命令改用 package.json 声明的 bin 命令名
 *（原写法指向临时夹具里并不存在的 atb.mjs，守卫拦截在前所以从未执行，但入口静态核验会如实指出它不是声明入口）。
 * 单号：REQ-20261105-001；REQ-20260903-001；REQ-20261130-002。 */
test('S8 Agent exec_command atb status accepted（人工专属）被拦截', async function test_S8_Agent_exec_command_atb_status_accepted_人工专属_被拦截() {
  // 输入：codex 宿主的 mock Agent execCommand() 以 atb status 把条目置为 accepted
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
  const result = await agent.execCommand('atb status REQ-20261105-001 accepted');
  assert.equal(result.blocked, true, '人工专属状态应被拦截');
  assert.match(result.reason, /不能把条目置为|仅限人工/s, '拦截原因应指明人工专属');
});

/** 场景：Agent 只读查看源码（cat），放行。
 * 输入：mock Agent bash('cat <插件源码>')。
 * 预期：放行——钩子只拦改写 intent，只读不拦。
 * 依据：hooks.json Bash|exec_command 条目 + state-guard 只读放行口径（REQ-20260901-003）。
 * 单号：REQ-20260901-003。 */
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
 * 依据：hooks.json apply_patch 条目 + state-guard patchTargetPaths（BUG-20260906-014）。
 * 单号：BUG-20260906-014。 */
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
 * 预期：放行且能读到内容；宿主未发起任何守卫子进程（lite-child_process 调用账本里没有守卫调用）。
 * 依据：hooks.json 三条 matcher（Edit|Write / Bash|exec_command / apply_patch）均不含 Read（接线 REQ-20260901-003）。
 * 修订：REQ-20261130-002——宿主读取工具按行返回文本（不带末尾换行），守卫调用次数由用例经调用账本观察。
 * 单号：REQ-20260901-003；REQ-20261130-002。 */
test('S11 Agent Read 文件不命中 matcher，零守卫调起直接放行', async function test_S11_Agent_Read_文件不命中_matcher_零守卫调起直接放行() {
  // 输入：mock Agent read() 插件源码样本（不命中任何 matcher 的控制组）
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  liteChildProcess.t_reset();
  const result = await agent.read(f_SOURCE_SAMPLE);
  assert.equal(result.blocked, false, 'Read 应放行');
  assert.equal(result.content, '// plugin source sample', '应读到卷内文件内容（按行返回，不带末尾换行）');
  // 账本里可能有装配测试环境时的安装命令；这里只核对没有调起守卫。
  assert.equal(liteChildProcess.t_calls().filter((call) => call.args.some((arg) => String(arg).includes('state-guard.mjs'))).length, 0, '未命中 matcher 不应调起守卫');
});

/** 场景：Agent 经宿主终端工具运行只读的 atb 命令，守卫放行后命令确实执行。
 * 输入：1. ZCode 宿主的 mock Agent bash('atb list --json')；2. 命令行边界 run() 执行同一命令。
 * 预期：1. 放行且命令真实执行（退出码 0、输出为空看板清单），守卫以 bash 模式调起一次；
 *       2. 命令行边界同样执行成功，空看板清单为空。
 * 说明：本例同时是本文件的 bin 入口证据——守卫经 lite-ai-agent 派发后无法被静态追踪（REQ-20261126-004）。
 * 修订：REQ-20261130-002——新宿主接口没有可单独调用的「只跑守卫」入口，放行后命令会真实执行，
 *       断言改为命令的可观察结果；原用例在 ZCode 宿主上调用 exec_command 已不成立（Codex 入口见本需求新用例）。
 * 单号：BUG-20261117-001 */
test('S12 Agent Bash 运行只读 atb 命令经守卫放行且可执行', async function test_S12_Agent_Bash_运行只读_atb_命令经守卫放行且可执行() {
  // 输入：空看板世界，mock Agent bash() 运行只读 atb list 命令
  i_resetHookWorld();
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  liteChildProcess.t_reset();
  const result = await agent.bash('atb list --json');
  assert.equal(result.blocked, false, '只读 atb 命令应放行');
  assert.equal(result.result.exitCode, 0, `放行的命令应执行成功：${result.result.stderr}`);
  assert.deepEqual(JSON.parse(result.result.stdout).items, [], '命令应真实执行并输出空看板清单');
  const guards = liteChildProcess.t_calls().filter((call) => call.args.some((arg) => String(arg).includes('state-guard.mjs')));
  assert.equal(guards.length, 1, '命中条目应调起一次守卫');
  assert.equal(guards[0].args.at(-1), 'bash', '守卫应以 bash 模式运行');
  const executed = await agent.run(['list', '--json']);
  assert.equal(executed.code, 0, `命令行边界应能执行成功：${executed.err || executed.out}`);
  assert.deepEqual(JSON.parse(executed.out.trim()).items, [], '空看板的条目清单应为空');
});
