import assert from 'node:assert/strict';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_createMockAgent, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs';

// 自建排除清单（残余形态接线，BUG-20261222-017）：清单本体仍是文件内常量（仓库根与 litenvi
// 库目录），仅按本单修复追加共享助手展开的工作区存放根依赖链接——工作区布局下依赖在该链接里，
// 清单不含它时 npm 依赖检查把已装依赖误判成缺失，测试环境装配期即失败、业务断言未执行。
const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_EXCLUDES = [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()];

/**
 * 场景：自建 fs mock 排除清单的测试世界在条目工作区布局下能通过依赖检查并启动模拟 Agent。
 * 输入：文件内常量排除清单装配内存看板（不含存放根依赖链接），执行 atb list --json。
 * 预期：npm 依赖检查命中存放根链接，命令成功退出并返回空条目清单。
 * 单号：BUG-20261222-017
 */
test('SC-01 自建排除清单的世界在条目工作区可启动模拟 Agent', async function testSelfExcludeWorldStartsAgentFromWorktree(t) {
  // 输入：自建清单只排除仓库源码与 litenvi 库目录，空看板骨架播种在内存卷。
  t.after(() => {
    liteChildProcess.t_unmock();
    liteFs.t_unmock();
  });
  liteChildProcess.t_mock();
  liteFs.t_mock({ exclude: f_EXCLUDES });
  for (const rel of ['agent-team-board/data/requirements', 'agent-team-board/data/bugs', 'agent-team-board/runtime/.locks', 'agent-team-board/runtime/status']) {
    liteFs.mkdirSync(path.join(i_MOCK_PROJECT_ROOT, rel), { recursive: true });
  }
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  let result;
  // 预期 1：已准备的依赖对安装流程可见，启动不抛「npm 依赖未准备」。
  await assert.doesNotReject(async () => {
    result = await agent.run(['list', '--json']);
  }, '自建排除清单应能让依赖检查命中存放根链接并启动命令');
  // 预期 2：命令成功且真实读到空看板。
  assert.equal(result.code, 0, `atb list 应成功退出：${result.err || result.out}`);
  assert.deepEqual(JSON.parse(result.out.trim()).items, [], '空看板应返回空条目清单');
});
