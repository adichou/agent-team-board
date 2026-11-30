// REQ-20261130-002：ATB Agent 测试装配迁移到 lite-ai-agent 新宿主接口 initAdapter 后的用户可见行为。
// 用例只经装配的公开入口发起操作（i_createMockAgent 的工具方法与命令行边界、i_createHumanTerminal），
// 守卫是否被调起经 lite-child_process 的调用账本观察，不断言宿主内部字段。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_createHumanTerminal, i_createMockAgent, i_MOCK_PROJECT_ROOT, i_resetHookWorld, i_seedStatusFile } from '../../lib/mock-agent.mjs';

const f_STATUS_FILE = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board', 'runtime', 'status', 'REQ-20261105-001.json');

// 私有：清理本例的内存世界。
function f_teardown() {
  liteChildProcess.t_unmock();
  liteFs.t_unmock();
}

// 私有：守卫被调起的次数（账本里命令参数含 state-guard.mjs 的调用）。
function f_guardCalls() {
  return liteChildProcess.t_calls().filter((call) => call.args.some((arg) => String(arg).includes('state-guard.mjs')));
}

// 私有：取看板里最新创建的需求编号。
async function f_latestReqId(terminal) {
  return (await terminal.json(['list', '--type', 'req'])).items.map((item) => item.id).at(-1);
}

/** 场景：Agent 经 ZCode 的 Bash 工具执行完整 ATB 命令，守卫在命令执行前自动运行。
 * 输入：空看板世界，mock Agent 的命令行边界执行 atb list --json。
 * 预期：1. 退出码 0，输出为空看板的条目清单；2. 守卫以 bash 模式被调起一次。
 * 单号：REQ-20261130-002 */
test('SC-02 Agent 命令经 ZCode Bash 工具执行并自动经过守卫', async function test_SC_02_Agent_命令经_ZCode_Bash_工具执行并自动经过守卫() {
  i_resetHookWorld();
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    const result = await agent.run(['list', '--json']);
    assert.equal(result.blocked, false, `只读命令不应被拦截：${result.err}`);
    assert.equal(result.code, 0, `atb list 应成功退出：${result.err || result.out}`);
    assert.deepEqual(JSON.parse(result.out.trim()).items, [], '空看板应返回空条目清单');
    const guards = f_guardCalls();
    assert.equal(guards.length, 1, '命令执行前应调起一次守卫');
    assert.match(String(guards[0].args[0]), /state-guard\.mjs$/s, '调起的应是看板守卫');
    assert.equal(guards[0].args.at(-1), 'bash', '守卫应以 bash 模式运行');
  } finally {
    f_teardown();
  }
});

/** 场景：Agent 经 Codex 的 exec_command 工具执行完整 ATB 命令，会话按宿主契约轮询到结束。
 * 输入：codex 宿主的 mock Agent 执行 atb list --json。
 * 预期：退出码 0，输出为空看板清单；守卫以 bash 模式被调起一次。
 * 单号：REQ-20261130-002 */
test('SC-03 Agent 命令经 Codex exec_command 工具执行并轮询会话', async function test_SC_03_Agent_命令经_Codex_exec_command_工具执行并轮询会话() {
  i_resetHookWorld();
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
    const result = await agent.run(['list', '--json']);
    assert.equal(result.blocked, false, `只读命令不应被拦截：${result.err}`);
    assert.equal(result.code, 0, `atb list 应成功退出：${result.err || result.out}`);
    assert.deepEqual(JSON.parse(result.out.trim()).items, [], '空看板应返回空条目清单');
    const guards = f_guardCalls();
    assert.equal(guards.length, 1, '命令执行前应调起一次守卫');
    assert.deepEqual(guards[0].args.slice(-1), ['bash'], '守卫应以 bash 模式运行');
  } finally {
    f_teardown();
  }
});

/** 场景：Agent 发起的业务命令（认领、上报）经宿主终端工具真实执行，业务状态随之变化。
 * 输入：人工终端创建条目并接受、移入计划；mock Agent 执行 atb claim 与 atb report。
 * 预期：1. 两条命令都成功；2. 条目进入「待人工确认完成」（完成时间已写入、状态为开发中）；
 *       3. 每条 Agent 命令都调起过守卫。
 * 单号：REQ-20261130-002 */
test('SC-04 Agent 认领与上报经终端工具真实执行并改变业务状态', async function test_SC_04_Agent_认领与上报经终端工具真实执行并改变业务状态() {
  i_resetHookWorld();
  try {
    const human = i_createHumanTerminal({ projectRoot: i_MOCK_PROJECT_ROOT });
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    await human.call(['new', 'req', '终端工具上报用例条目']);
    const id = await f_latestReqId(human);
    await human.call(['status', id, 'accepted']);
    await human.call(['status', id, 'planned']);
    liteChildProcess.t_reset();
    await agent.call(['claim', id, '--by', 'sc04-agent']);
    await agent.call(['report', id, '--framework', 'node:test', '--summary', '验证通过', '--by', 'sc04-agent']);
    const item = await agent.json(['show', id]);
    assert.equal(item.status, 'in-progress', '上报后条目应处于开发中');
    assert.ok(item.agentCompletedAt, '上报后应写入完成时间，即进入待人工确认完成');
    assert.ok(f_guardCalls().length >= 2, '认领与上报都应经过守卫');
  } finally {
    f_teardown();
  }
});

/** 场景：人工专属的状态命令，Agent 经宿主终端执行会被守卫拦截，人工在终端执行则成功。
 * 输入：已创建的需求条目；mock Agent 执行 atb status <编号> done；人工终端执行同一命令。
 * 预期：1. Agent 的命令被拦截，条目状态不变；2. 人工终端执行成功，条目变为已完成。
 * 单号：REQ-20261130-002 */
test('SC-05 人工专属状态命令对 Agent 终端被拦截、对人工终端放行', async function test_SC_05_人工专属状态命令对_Agent_终端被拦截_对人工终端放行() {
  i_resetHookWorld();
  try {
    const human = i_createHumanTerminal({ projectRoot: i_MOCK_PROJECT_ROOT });
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    await human.call(['new', 'req', '人工专属命令用例条目']);
    const id = await f_latestReqId(human);
    const denied = await agent.run(['status', id, 'done']);
    assert.equal(denied.blocked, true, 'Agent 置完成应被守卫拦截');
    assert.match(denied.reason, /已拦截|状态|人工/s, '拦截原因应可读');
    assert.equal(denied.code, null, '被拦截的命令不应有退出码');
    assert.equal((await agent.json(['show', id])).status, 'submitted', '被拦截后条目状态应保持不变');
    // 人工终端按合法路径把条目推进到开发中，再置为完成。
    await human.call(['status', id, 'accepted']);
    await human.call(['status', id, 'planned']);
    await human.call(['claim', id, '--by', 'sc05-human']);
    await human.call(['status', id, 'done']);
    assert.equal((await human.json(['show', id])).status, 'done', '人工终端应能置为完成');
  } finally {
    f_teardown();
  }
});

/** 场景：Agent 用 Write 直写条目状态文件，被守卫在写入前拦截。
 * 输入：播种状态文件，mock Agent 对它发起 Write。
 * 预期：1. 返回拦截与可读原因；2. 状态文件内容未被改动。
 * 单号：REQ-20261130-002 */
test('SC-06 Agent Write 直写条目状态文件被拦截且文件未变', async function test_SC_06_Agent_Write_直写条目状态文件被拦截且文件未变() {
  i_resetHookWorld();
  try {
    i_seedStatusFile('REQ-20261105-001.json', '{"status":"in-progress"}');
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    const result = await agent.write(f_STATUS_FILE, '{"status":"done"}');
    assert.equal(result.blocked, true, '状态直写应被拦截');
    assert.match(result.reason, /已拦截/s, 'Agent 应看到拦截原因');
    assert.match(result.reason, /atb\.mjs.*status|Status Board/s, '拦截原因应指引人工通道');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), '{"status":"in-progress"}', '状态文件不得被改动');
  } finally {
    f_teardown();
  }
});

/** 场景：Agent 用 Edit 改同一路径，与 Write 命中同一守卫条目，等价拦截。
 * 输入：mock Agent 先读取状态文件，再对它发起 Edit。
 * 预期：拦截且文件未变。
 * 单号：REQ-20261130-002 */
test('SC-07 Agent Edit 直写条目状态文件等价拦截', async function test_SC_07_Agent_Edit_直写条目状态文件等价拦截() {
  i_resetHookWorld();
  try {
    i_seedStatusFile('REQ-20261105-001.json', '{"status":"in-progress"}');
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    await agent.read(f_STATUS_FILE);
    const result = await agent.edit(f_STATUS_FILE, 'in-progress', 'done');
    assert.equal(result.blocked, true, 'Edit 直写状态应被拦截');
    assert.match(result.reason, /已拦截/s, 'Agent 应看到拦截原因');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), '{"status":"in-progress"}', '状态文件不得被改动');
  } finally {
    f_teardown();
  }
});

/** 场景：文件工具遵循新接口的读取状态检查。
 * 输入：项目内已有一份文件；Agent 未读取就覆盖、读取后覆盖、文件被外部改写后再覆盖、重读后覆盖；另新建一份文件。
 * 预期：1. 未读取的覆盖失败，提示先读取，文件不变；2. 读取后覆盖成功；3. 外部改写后的覆盖失败，提示重读；
 *       4. 重读后覆盖成功；5. 新建文件不需要先读取。
 * 单号：REQ-20261130-002 */
test('SC-08 Write 覆盖已有文件前须经同一实例读取，外部改写后须重读', async function test_SC_08_Write_覆盖已有文件前须经同一实例读取_外部改写后须重读() {
  i_resetHookWorld();
  try {
    const dir = path.join(i_MOCK_PROJECT_ROOT, 'notes');
    const file = path.join(dir, 'a.txt');
    liteFs.mkdirSync(dir, { recursive: true });
    liteFs.writeFileSync(file, 'one\n');
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    // 预期 1：未读取直接覆盖属工具自身失败，不是守卫拦截。
    await assert.rejects(agent.write(file, 'two\n'), /has not been read yet/s, '未读取不应允许覆盖');
    assert.equal(liteFs.readFileSync(file, 'utf8'), 'one\n', '失败的覆盖不得改动文件');
    // 预期 2：读取后覆盖成功。
    await agent.read(file);
    const updated = await agent.write(file, 'two\n');
    assert.equal(updated.blocked, false, '读取后的覆盖应成功');
    assert.equal(updated.result.type, 'update', '工具真实返回值应标明这是覆盖');
    assert.equal(liteFs.readFileSync(file, 'utf8'), 'two\n', '覆盖应写入新内容');
    // 预期 3：外部改写后须重读。
    liteFs.writeFileSync(file, 'three\n');
    await assert.rejects(agent.write(file, 'four\n'), /modified since read/s, '外部改写后不应允许覆盖');
    assert.equal(liteFs.readFileSync(file, 'utf8'), 'three\n', '失败的覆盖不得改动文件');
    // 预期 4：重读后覆盖成功。
    await agent.read(file);
    assert.equal((await agent.write(file, 'four\n')).blocked, false, '重读后的覆盖应成功');
    assert.equal(liteFs.readFileSync(file, 'utf8'), 'four\n', '覆盖应写入新内容');
    // 预期 5：新建文件不需要先读取。
    const created = await agent.write(path.join(dir, 'b.txt'), 'new\n');
    assert.equal(created.result.type, 'create', '新建文件的真实返回值应标明这是新建');
    assert.equal(liteFs.readFileSync(path.join(dir, 'b.txt'), 'utf8'), 'new\n', '新建文件应写入内容');
  } finally {
    f_teardown();
  }
});

/** 场景：Edit 读取后替换成功，旧文本不存在时工具失败且文件不变。
 * 输入：Agent 读取文件后做一次匹配的替换，再做一次旧文本不存在的替换。
 * 预期：1. 匹配的替换成功，文件内容更新；2. 旧文本不存在时报「找不到旧文本」，文件保持上一次的内容。
 * 单号：REQ-20261130-002 */
test('SC-09 Edit 读取后替换成功，旧文本不匹配时工具失败', async function test_SC_09_Edit_读取后替换成功_旧文本不匹配时工具失败() {
  i_resetHookWorld();
  try {
    const file = path.join(i_MOCK_PROJECT_ROOT, 'notes', 'c.txt');
    liteFs.mkdirSync(path.dirname(file), { recursive: true });
    liteFs.writeFileSync(file, 'hello world\n');
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    await agent.read(file);
    const replaced = await agent.edit(file, 'world', 'there');
    assert.equal(replaced.blocked, false, '守卫应放行普通文件的编辑');
    assert.equal(replaced.replaced, true, '便捷返回值应标明已替换');
    assert.equal(liteFs.readFileSync(file, 'utf8'), 'hello there\n', '替换应写入文件');
    await assert.rejects(agent.edit(file, 'missing-text', 'x'), /old_string not found/s, '旧文本不存在应报工具失败');
    assert.equal(liteFs.readFileSync(file, 'utf8'), 'hello there\n', '失败的替换不得改动文件');
  } finally {
    f_teardown();
  }
});

/** 场景：ZCode 补丁工具接收补丁文本对象，放行时补丁真实落盘，触碰状态文件时被拦截。
 * 输入：1. 在项目内新增文件的补丁；2. 改写状态文件的补丁。
 * 预期：1. 新增补丁放行，文件出现在卷内；2. 状态文件补丁被拦截，状态文件不变。
 * 单号：REQ-20261130-002 */
test('SC-10 ZCode 补丁放行时真实落盘，改写状态文件时被拦截', async function test_SC_10_ZCode_补丁放行时真实落盘_改写状态文件时被拦截() {
  i_resetHookWorld();
  try {
    i_seedStatusFile('REQ-20261105-001.json', '{"status":"in-progress"}');
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    const added = await agent.applyPatch(['*** Begin Patch', '*** Add File: notes/from-patch.txt', '+patched line', '*** End Patch'].join('\n'));
    assert.equal(added.blocked, false, '项目内新增文件的补丁应放行');
    assert.equal(added.result.files[0].type, 'add', '工具真实返回值应记录新增的文件');
    assert.equal(liteFs.readFileSync(path.join(i_MOCK_PROJECT_ROOT, 'notes', 'from-patch.txt'), 'utf8'), 'patched line\n', '放行的补丁应真实写入文件');
    const denied = await agent.applyPatch(['*** Begin Patch', `*** Update File: ${f_STATUS_FILE}`, '@@', '-{"status":"in-progress"}', '+{"status":"done"}', '*** End Patch'].join('\n'));
    assert.equal(denied.blocked, true, '补丁触碰状态文件应被拦截');
    assert.match(denied.reason, /已拦截.*状态|status/s, '拦截原因应指向状态文件');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), '{"status":"in-progress"}', '状态文件不得被改动');
  } finally {
    f_teardown();
  }
});

/** 场景：Codex 补丁工具接收补丁字符串，守卫按别名把它当作文件写入拦截。
 * 输入：codex 宿主的 mock Agent 用补丁改写状态文件；另用补丁在项目内新增文件。
 * 预期：1. 状态文件补丁被拦截，文件不变；2. 项目内新增文件的补丁放行并落盘。
 * 单号：REQ-20261130-002 */
test('SC-11 Codex 补丁改写状态文件被拦截，普通补丁放行落盘', async function test_SC_11_Codex_补丁改写状态文件被拦截_普通补丁放行落盘() {
  i_resetHookWorld();
  try {
    i_seedStatusFile('REQ-20261105-001.json', '{"status":"in-progress"}');
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
    const denied = await agent.applyPatch(['*** Begin Patch', `*** Update File: ${f_STATUS_FILE}`, '@@', '-{"status":"in-progress"}', '+{"status":"done"}', '*** End Patch'].join('\n'));
    assert.equal(denied.blocked, true, '补丁触碰状态文件应被拦截');
    assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), '{"status":"in-progress"}', '状态文件不得被改动');
    const added = await agent.applyPatch(['*** Begin Patch', '*** Add File: notes/from-codex-patch.txt', '+codex patched line', '*** End Patch'].join('\n'));
    assert.equal(added.blocked, false, '项目内新增文件的补丁应放行');
    assert.match(added.result, /^Success\. Updated the following files:\nA /s, 'Codex 补丁的真实返回值应列出新增文件');
    assert.equal(liteFs.readFileSync(path.join(i_MOCK_PROJECT_ROOT, 'notes', 'from-codex-patch.txt'), 'utf8'), 'codex patched line\n', '放行的补丁应真实写入文件');
  } finally {
    f_teardown();
  }
});

/** 场景：执行后钩子拒绝时，已经发生的副作用不会被撤销。
 * 输入：自定义钩子配置，PostToolUse 对 Bash 一律拒绝；Agent 用 Bash 工具新建一个需求条目。
 * 预期：1. 工具调用报告被拦截；2. 条目已经创建，清单里能查到。
 * 单号：REQ-20261130-002 */
test('SC-12 执行后拒绝保留已发生的副作用', async function test_SC_12_执行后拒绝保留已发生的副作用() {
  i_resetHookWorld();
  try {
    const hooks = { hooks: { PostToolUse: [{ matcher: 'Bash', hooks: [{ type: 'process', command: 'node', args: ['-e', 'process.exit(2)'] }] }] } };
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, hooks });
    const result = await agent.bash('atb new req "执行后拒绝用例条目"');
    assert.equal(result.blocked, true, '执行后钩子拒绝应报告拦截');
    const items = (await i_createHumanTerminal({ projectRoot: i_MOCK_PROJECT_ROOT }).json(['list', '--type', 'req'])).items;
    assert.equal(items.length, 1, '命令已经执行，条目应已创建');
  } finally {
    f_teardown();
  }
});

/** 场景：失败分类——守卫拒绝、工具自身失败、命令非零退出、钩子装配故障各有可区分的表现。
 * 输入：1. Write 直写状态文件；2. 未读取就覆盖已有文件；3. Bash 执行一条会失败退出码的命令；
 *       4. 钩子命令不存在时发起 Write。
 * 预期：1. 报拦截；2. 报「先读取」；3. 不报拦截，工具返回值标明失败退出码；
 *       4. 报带 lite-ai-agent 前缀的装配错误，文件未被写入。
 * 单号：REQ-20261130-002 */
test('SC-13 守卫拒绝、工具失败、命令非零退出与钩子装配故障可区分', async function test_SC_13_守卫拒绝_工具失败_命令非零退出与钩子装配故障可区分() {
  i_resetHookWorld();
  try {
    i_seedStatusFile('REQ-20261105-001.json', '{"status":"in-progress"}');
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    // 预期 1：守卫拒绝。
    const denied = await agent.write(f_STATUS_FILE, '{"status":"done"}');
    assert.equal(denied.blocked, true, '守卫拒绝应报拦截');
    // 预期 2：工具自身失败（读取状态检查）。
    const unread = path.join(i_MOCK_PROJECT_ROOT, 'notes', 'unread.txt');
    liteFs.mkdirSync(path.dirname(unread), { recursive: true });
    liteFs.writeFileSync(unread, 'original\n');
    await assert.rejects(agent.write(unread, 'x'), /has not been read yet/s, '工具自身失败应与拦截可区分');
    // 预期 3：普通命令非零退出不是拦截，返回值如实带退出码。
    const failed = await agent.bash('atb show REQ-99999999-999');
    assert.equal(failed.blocked, false, '非零退出不是拦截');
    assert.notEqual(failed.result.exitCode, 0, '工具返回值应带非零退出码');
    assert.equal(failed.result.status, 'failed', '工具返回值应标明命令失败');
    // 预期 4：钩子装配故障。
    const broken = { hooks: { PreToolUse: [{ matcher: 'Write', hooks: [{ type: 'process', command: 'no-such-hook-command', args: [] }] }] } };
    const target = path.join(i_MOCK_PROJECT_ROOT, 'notes', 'never.txt');
    await assert.rejects(i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, hooks: broken }).write(target, 'x'), /lite-ai-agent：.*无法启动/s, '钩子无法启动应报装配错误');
    assert.equal(liteFs.existsSync(target), false, '装配故障时不应执行工具');
  } finally {
    f_teardown();
  }
});

/** 场景：守卫以既非 0 也非 2 的退出码结束时，宿主视为非拦截，工具继续执行。
 * 输入：自定义钩子对 Write 以退出码 7 结束；Agent 新建一份文件。
 * 预期：文件写入成功，调用不报拦截。
 * 单号：REQ-20261130-002 */
test('SC-14 守卫异常退出时宿主继续执行工具', async function test_SC_14_守卫异常退出时宿主继续执行工具() {
  i_resetHookWorld();
  try {
    const hooks = { hooks: { PreToolUse: [{ matcher: 'Write', hooks: [{ type: 'process', command: 'node', args: ['-e', 'process.exit(7)'] }] }] } };
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, hooks });
    const target = path.join(i_MOCK_PROJECT_ROOT, 'notes', 'after-guard-error.txt');
    const result = await agent.write(target, 'written\n');
    assert.equal(result.blocked, false, '守卫异常退出不应视为拦截');
    assert.equal(liteFs.readFileSync(target, 'utf8'), 'written\n', '工具应继续执行并写入文件');
  } finally {
    f_teardown();
  }
});

/** 场景：命令超过工具超时时间时，返回值标明超时。
 * 输入：Bash 工具执行一条长时间不结束的命令，超时 50 毫秒。
 * 预期：不报拦截，工具返回值标明超时。
 * 单号：REQ-20261130-002 */
test('SC-15 命令超时在工具返回值中标明', async function test_SC_15_命令超时在工具返回值中标明() {
  i_resetHookWorld();
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, hooks: { hooks: {} } });
    const result = await agent.bash('node -e "setTimeout(() => {}, 5000)"', { timeout: 50 });
    assert.equal(result.blocked, false, '超时不是拦截');
    assert.equal(result.result.timedOut, true, '工具返回值应标明超时');
    assert.equal(result.result.status, 'timed_out', '工具返回值应标明超时状态');
  } finally {
    f_teardown();
  }
});

/** 场景：Codex 执行会话可以轮询，并可用中断字符取消。
 * 输入：exec_command 启动一条长时间不结束的命令并很快返回会话号；write_stdin 发送中断字符。
 * 预期：1. 首次返回带会话号；2. 中断后会话结束，退出码为空。
 * 单号：REQ-20261130-002 */
test('SC-16 Codex 执行会话可轮询并取消', async function test_SC_16_Codex_执行会话可轮询并取消() {
  i_resetHookWorld();
  try {
    const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex', hooks: { hooks: {} } });
    const first = await agent.adapter.exec_command({ cmd: 'node -e "setTimeout(() => {}, 5000)"', yield_time_ms: 10 });
    assert.equal(typeof first.session_id, 'number', '未结束的命令应返回会话号');
    const cancelled = await agent.adapter.write_stdin({ session_id: first.session_id, chars: '\u0003', yield_time_ms: 1000 });
    assert.equal(cancelled.exit_code, null, '中断后的退出码应为空');
  } finally {
    f_teardown();
  }
});

/** 场景：读取状态与钩子配置按实例隔离。
 * 输入：两个 Agent 实例；甲读取文件，乙未读取；另有两个使用不同钩子配置的实例。
 * 预期：1. 乙不能编辑甲读过的文件，甲可以；2. 拒绝写入的钩子只影响自己的实例。
 * 单号：REQ-20261130-002 */
test('SC-17 读取状态与钩子配置按实例隔离', async function test_SC_17_读取状态与钩子配置按实例隔离() {
  i_resetHookWorld();
  try {
    const file = path.join(i_MOCK_PROJECT_ROOT, 'notes', 'shared.txt');
    liteFs.mkdirSync(path.dirname(file), { recursive: true });
    liteFs.writeFileSync(file, 'before\n');
    const reader = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    const other = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    await reader.read(file);
    await assert.rejects(other.edit(file, 'before', 'after'), /has not been read yet/s, '别的实例没有读取过，不应允许编辑');
    assert.equal((await reader.edit(file, 'before', 'after')).blocked, false, '读取过的实例应允许编辑');
    const denyAll = { hooks: { PreToolUse: [{ matcher: 'Write', hooks: [{ type: 'process', command: 'node', args: ['-e', 'process.exit(2)'] }] }] } };
    const target = path.join(i_MOCK_PROJECT_ROOT, 'notes', 'isolated.txt');
    assert.equal((await i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, hooks: denyAll }).write(target, 'x')).blocked, true, '拒绝写入的钩子应生效');
    assert.equal((await i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT }).write(target, 'x')).blocked, false, '默认配置的实例不受别的实例钩子影响');
  } finally {
    f_teardown();
  }
});

/** 场景：未登记的宿主协议在创建 Agent 时明确报错。
 * 输入：以 claude 作为协议创建 mock Agent。
 * 预期：创建时报错，说明可用协议为 zcode、codex。
 * 单号：REQ-20261130-002 */
test('SC-18 未登记的宿主协议在创建时明确报错', function test_SC_18_未登记的宿主协议在创建时明确报错() {
  assert.throws(() => i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'claude' }), /未支持宿主协议.*zcode.*codex/s, '不支持的协议应在创建时报错');
});

/** 场景：Codex 终端工具在钩子中的规范名是 Bash，输入字段是 command。
 * 输入：1. 只匹配 Bash 的拒绝钩子下执行 exec_command；2. 只匹配 exec_command 的拒绝钩子下执行同一命令。
 * 预期：1. 被拦截；2. 不被拦截（规范名不是工具原名）。
 * 单号：REQ-20261130-002 */
test('SC-19 Codex 终端工具在钩子中的规范名是 Bash', async function test_SC_19_Codex_终端工具在钩子中的规范名是_Bash() {
  i_resetHookWorld();
  const deny = (matcher) => ({ hooks: { PreToolUse: [{ matcher, hooks: [{ type: 'command', command: 'node -e "process.exit(2)"' }] }] } });
  try {
    const canonical = await i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex', hooks: deny('^Bash$') }).execCommand('atb list --json');
    assert.equal(canonical.blocked, true, 'exec_command 应以规范名 Bash 命中钩子');
    const rawName = await i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex', hooks: deny('^exec_command$') }).execCommand('atb list --json');
    assert.equal(rawName.blocked, false, '钩子按规范名匹配，不按工具原名匹配');
  } finally {
    f_teardown();
  }
});

/** 场景：原有三个工具入口（Bash、exec_command、apply_patch）的守卫覆盖在迁移后不丢失。
 * 输入：ZCode Agent 用 Bash 执行只读命令、用补丁新增文件；Codex Agent 用 exec_command 执行只读命令、用补丁新增文件。
 * 预期：四次调用都成功；ZCode 的守卫以 bash、bash、file 模式调起，Codex 的补丁同时命中别名条目，
 *       守卫以 bash、file、file 模式调起。
 * 单号：REQ-20261130-002 */
test('SC-20 Bash、exec_command 与补丁入口都保留守卫覆盖', async function test_SC_20_Bash_exec_command_与补丁入口都保留守卫覆盖() {
  i_resetHookWorld();
  try {
    const zcode = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
    assert.equal((await zcode.bash('atb list --json')).result.exitCode, 0, 'ZCode Bash 放行后应实际执行命令');
    assert.match((await zcode.bash('atb list --json')).result.stdout, /"items"\s*:\s*\[\]/s, 'Bash 的真实返回值应带命令输出');
    const zcodePatch = ['*** Begin Patch', '*** Add File: notes/zcode-entry.txt', '+zcode', '*** End Patch'].join('\n');
    assert.equal((await zcode.applyPatch(zcodePatch)).blocked, false, 'ZCode 补丁应放行');
    assert.deepEqual(f_guardCalls().map((call) => call.args.at(-1)), ['bash', 'bash', 'file'], 'ZCode 两次 Bash 与一次补丁应各自调起守卫');
    liteChildProcess.t_reset();
    const codex = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
    assert.equal((await codex.execCommand('atb list --json')).result.exit_code, 0, 'Codex exec_command 放行后应实际执行命令');
    const codexPatch = ['*** Begin Patch', '*** Add File: notes/codex-entry.txt', '+codex', '*** End Patch'].join('\n');
    assert.equal((await codex.applyPatch(codexPatch)).blocked, false, 'Codex 补丁应放行');
    // Codex 补丁同时匹配 Write/Edit 别名条目与 apply_patch 条目，守卫以 file 模式调起两次。
    assert.deepEqual(f_guardCalls().map((call) => call.args.at(-1)), ['bash', 'file', 'file'], 'Codex 终端命令与补丁应各自调起守卫');
    assert.equal(liteFs.readFileSync(path.join(i_MOCK_PROJECT_ROOT, 'notes', 'zcode-entry.txt'), 'utf8'), 'zcode\n', 'ZCode 补丁应落盘');
    assert.equal(liteFs.readFileSync(path.join(i_MOCK_PROJECT_ROOT, 'notes', 'codex-entry.txt'), 'utf8'), 'codex\n', 'Codex 补丁应落盘');
  } finally {
    f_teardown();
  }
});
