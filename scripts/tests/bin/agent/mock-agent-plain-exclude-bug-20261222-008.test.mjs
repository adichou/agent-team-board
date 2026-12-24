// 覆盖面：BUG-20261222-008——自建 lite-fs.t_mock 排除清单的测试世界在条目工作区布局误报依赖缺失。
// 按「自建排除清单」的标准形态（源码根 + litenvi 根 + 钩子夹具根，不含依赖所在的 node_modules
// 路径）装配世界：模拟 Agent 命令边界执行 atb 命令须能通过依赖检查并跑到业务断言（预期 1/2）；
// 依赖检查实际遍历的那份 node_modules 子树对世界可见（预期 3，走真实盘透传）。实现前红灯：
// 依赖检查在业务断言之前抛「npm 依赖未准备」，依赖 node_modules 被内存卷遮住。主仓布局下依赖
// 本就在被排除的源码根内，本用例在主仓布局为绿灯——本单缺陷只影响条目工作区布局。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_createMockAgent, i_hookPluginRoot, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_sourceExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));

// 私有：依赖检查实际向上遍历会命中的 node_modules 目录。推导口径同 lite-cmd-node 内置 npm 的
// 依赖准备检查（自源码根逐级向上找 node_modules/<依赖>）；在模块加载期调用——此时文件卷尚未
// mock，lite-fs 门面透传真实磁盘，推导结果与 mock 状态无关（主仓布局命中源码根内那份，条目
// 工作区布局命中存放根链接里的那份）。
function f_dependencyNodeModulesOf(source) {
  let directory = source;
  for (;;) {
    if (liteFs.existsSync(path.join(directory, 'node_modules', 'litenvi-node'))) return path.join(directory, 'node_modules');
    const parent = path.dirname(directory);
    if (parent === directory) return null;
    directory = parent;
  }
}
const f_DEPENDENCY_NODE_MODULES = f_dependencyNodeModulesOf(f_REPOSITORY);

// 私有：装配世界并播种空看板项目骨架。排除清单经共享装配助手接线（BUG-20261222-008 修复）：
// 登记时该文件用「自建清单」形态（不含依赖所在的 node_modules 路径）复现缺陷红灯——依赖检查
// 在业务断言之前抛「npm 依赖未准备」；修复把受影响测试文件的世界装配统一换用助手，依赖路径由
// 助手展开，用例断言不变（转绿）。钩子夹具根照常排除，守卫走夹具副本。
function f_plainWorld(t) {
  t.after(() => {
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  });
  liteFs.t_mock({ exclude: i_sourceExcludeRoots([path.dirname(i_hookPluginRoot())]) });
  liteChildProcess.t_mock();
  for (const rel of ['agent-team-board/data/requirements', 'agent-team-board/data/bugs', 'agent-team-board/runtime/.locks', 'agent-team-board/runtime/status']) {
    liteFs.mkdirSync(path.join(i_MOCK_PROJECT_ROOT, rel), { recursive: true });
  }
}

/**
 * 场景：自建排除清单形态的测试世界里，模拟 Agent 经命令边界执行 atb 命令（真实 CLI 入口）。
 * 输入：标准形态世界（排除清单不含依赖的 node_modules 路径），空看板项目骨架，执行 atb list --json。
 * 预期：依赖检查通过、命令成功退出并返回空条目清单；依赖检查遍历的 node_modules 子树走真实盘可见。
 * 单号：BUG-20261222-008
 */
test('SC-01 自建排除清单世界下模拟 Agent 可启动 ATB 并读取空看板', async function testMockAgentListsFromPlainExcludeWorld(t) {
  // 输入：标准形态世界 + 模拟 Agent 命令边界执行 atb list --json。
  f_plainWorld(t);
  // 基线：依赖检查遍历的 node_modules 已按真实磁盘推导成功（litenvi-node 必然可解析）。
  assert.ok(f_DEPENDENCY_NODE_MODULES, '依赖检查遍历的 node_modules 应能沿源码根逐级向上推导成功');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  let failure = null;
  let result = null;
  try {
    result = await agent.run(['list', '--json']);
  } catch (error) {
    failure = error;
  }

  // 预期 1：命令执行不因依赖检查抛错（依赖检查应能沿源码根逐级向上看到已装依赖，误报形态：npm 依赖未准备）。
  assert.equal(failure, null, `模拟 Agent 执行 atb list 不应因依赖检查失败：${failure ? failure.message : '无异常'}`);

  // 预期 2：命令成功退出并真实读到空看板。
  assert.equal(result.code, 0, `atb list 应成功退出：${result.err || result.out}`);
  assert.deepEqual(JSON.parse(result.out.trim()).items, [], '空看板应返回空条目清单');

  // 预期 3：依赖检查遍历的 node_modules 子树走真实盘可见（被内存卷遮住即为本单误报的成因）。
  const probe = path.join(f_DEPENDENCY_NODE_MODULES, 'cron-parser');
  assert.equal(liteFs.existsSync(probe), true, `依赖检查遍历的 node_modules 下已装依赖应对测试世界可见：${probe}`);
});
