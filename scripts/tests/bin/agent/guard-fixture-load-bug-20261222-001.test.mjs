// 守卫钩子夹具的真实加载与拦截恢复防线（BUG-20261222-001）。
// 回归背景：BUG-20261221-011 给 lib/stack-support/swift/lintest-info.mjs 新增对 ../../code-scan.mjs
// 的相对导入后，mock-agent 钩子夹具的 MODULE_COPIES 拷贝清单未同步，夹具世界里的守卫副本
// 链加载失败、钩子进程按失败放行，拦截语义被整体短路（scripts/tests/bin/agent/ 下约 26 条
// 拦截类用例集中失败，表象为「File has not been read yet」「apply_patch：找不到补丁上下文」）。
// 与 BUG-20261204-005 家族两份防线用例的分工：那两份做拷贝清单与静态导入的对账（文件存在性），
// 本文件补「副本模块经真实 ESM 加载可执行」与两类短路表象不得再出现的断言——静态解析到文件
// 不等于模块真能加载（传递导入缺失、顶层执行错误只有真实加载才暴露）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import {
  i_createMockAgent, i_hookPluginRoot, i_MOCK_PROJECT_ROOT, i_resetHookWorld, i_seedStatusFile,
} from '../../lib/mock-agent.mjs';

const f_REPO_ROOT = fileURLToPath(new URL('../../../..', import.meta.url));
const f_MOCK_AGENT_SOURCE = path.join(f_REPO_ROOT, 'scripts', 'tests', 'lib', 'mock-agent.mjs');
const f_STATUS_FILE = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board', 'runtime', 'status', 'REQ-20261222-001.json');
// 真实状态文件形态：atb 写出的是两空格缩进的多行 JSON 且以换行结尾（core-base 落盘口径），
// 直写与补丁断言都以这份真实形状为基线，不用随手单行 JSON 充当产物。
const f_SEEDED_STATUS = `${JSON.stringify({ id: 'REQ-20261222-001', type: 'requirement', title: '夹具世界状态样本', status: 'submitted' }, null, 2)}\n`;

// 私有：从 mock-agent.mjs 提取 MODULE_COPIES 拷贝清单（仓库相对 POSIX 路径），与 BUG-20261204-005
// 防线用例同口径——夹具装配的事实源是这份清单，而不是夹具临时目录里碰巧存在的文件。
function f_moduleCopies() {
  const source = liteFs.readFileSync(f_MOCK_AGENT_SOURCE, 'utf8');
  const block = source.match(/const MODULE_COPIES = \[([\s\S]*?)\];/);
  assert.ok(block, 'mock-agent.mjs 应声明 MODULE_COPIES 拷贝清单');
  const copies = Array.from(block[1].matchAll(/'([^']+)'/g), (m) => m[1]);
  assert.ok(copies.length > 0, 'MODULE_COPIES 拷贝清单不应为空');
  return copies;
}

/** 场景：钩子夹具按拷贝清单装配的世界里，副本库模块经真实 ESM 加载可执行，且装配出的世界能完成一次守卫裁决。
 * 输入：MODULE_COPIES 清单；夹具临时插件根内的副本文件；真实模块加载器（import）；播种的真实形态
 *       （多行 JSON）状态文件；mock Agent 的 write()（宿主 Write 工具调用，经钩子调起守卫副本）。
 * 预期：除守卫入口脚本（顶层按 CLI 模式执行并 process.exit，不可以在测试进程内加载）外，每个副本
 *       库模块都加载成功不抛错（传递导入缺副本时点名报错）；直写不冒工具层异常而被拦截
 *       （blocked=true、原因含「已拦截」）；状态文件保持播种内容不变。
 * 单号：BUG-20261222-001（EXPECT-01 副本真实加载是夹具装配成立的门槛；关联 EXPECT-02「File has not
 *       been read yet」是拦截被短路后 Write 落到工具层的表象）。
 */
test('夹具副本库模块真实加载且装配的世界按守卫裁决拦截直写', async function testFixtureCopiesLoadAndWorldVerdictBlocksWrite() {
  // 输入：重建夹具世界并播种状态文件；拷贝清单由 mock-agent 夹具事实源提取。
  i_resetHookWorld();
  i_seedStatusFile('REQ-20261222-001.json', f_SEEDED_STATUS);
  const pluginRoot = i_hookPluginRoot();
  const loadErrors = [];
  let loadedCount = 0;
  for (const rel of f_moduleCopies()) {
    if (rel === 'scripts/state-guard.mjs') continue; // 守卫入口脚本按 CLI 运行，加载会执行顶层 process.exit，排除
    try {
      await import(pathToFileURL(path.join(pluginRoot, rel)).href);
      loadedCount += 1;
    } catch (error) {
      loadErrors.push(`${rel}：${error.message}`);
    }
  }
  // 预期 1：至少加载了一个库模块（否则本例没有覆盖对象）。
  assert.ok(loadedCount > 0, '夹具副本里应至少有一个可加载的库模块');
  // 预期 2：全部副本库模块真实加载成功，缺传递副本时点名是哪个模块的哪条依赖断了。
  assert.deepEqual(loadErrors, [], `夹具副本库模块应能在夹具世界真实加载（拷贝清单需同步）：${loadErrors.join('；')}`);
  // 输入：经 mock Agent 的 Write 工具对状态文件直写新状态（真实宿主工具调用，钩子放行才施加效果）。
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  let outcome = null;
  let toolError = null;
  try {
    outcome = await agent.write(f_STATUS_FILE, '{"status":"done"}');
  } catch (error) {
    toolError = error;
  }
  // 预期 3：不出现工具层异常（守卫副本加载失败被放行时，Write 落到「先读后写」前置检查并抛错）。
  assert.equal(toolError, null, `直写应被守卫在工具层之前拦截，而不是抛出工具层错误：${toolError?.message || '无'}`);
  // 预期 4：直写被钩子拦截，原因含「已拦截」。
  assert.equal(outcome?.blocked, true, `状态直写应被守卫拦截。${outcome?.reason || ''}`);
  assert.match(outcome?.reason || '', /已拦截/, '拦截原因应含「已拦截」与指引');
  // 预期 5：拦截发生在写入之前，状态文件保持播种内容。
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_SEEDED_STATUS, '状态文件不得被改动');
});

/** 场景：夹具世界里 mock Agent 经 Codex apply_patch 补丁改写 runtime/status 状态文件，守卫副本拦截且无补丁解析错误。
 * 输入：重建后的夹具世界；按真实形态播种的多行 JSON 状态文件；整份内容替换为单行 JSON 的补丁
 *       （与 codex 宿主拦截类用例同一补丁形态：拦截成功时补丁不会被真正应用）。
 * 预期：调用不抛补丁解析异常（守卫失效时补丁被真实应用，严格上下文匹配在多行 JSON 上报
 *       「apply_patch：找不到补丁上下文」）；改写被拦截（blocked=true、原因含「已拦截」）；文件不变。
 * 单号：BUG-20261222-001（EXPECT-02：「找不到补丁上下文」是拦截被短路后补丁真实执行的表象）。
 */
test('夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误', async function testStatusPatchBlockedWithoutPatchParseError() {
  // 输入：重建夹具世界并播种真实形态状态文件，按拦截类用例同形态构造整文件替换补丁。
  i_resetHookWorld();
  i_seedStatusFile('REQ-20261222-001.json', f_SEEDED_STATUS);
  const original = liteFs.readFileSync(f_STATUS_FILE, 'utf8');
  const patch = `*** Begin Patch\n*** Update File: ${f_STATUS_FILE}\n@@\n-${original.trim()}\n+{"status":"done"}\n*** End Patch`;
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT, protocol: 'codex' });
  let outcome = null;
  let toolError = null;
  try {
    outcome = await agent.applyPatch(patch);
  } catch (error) {
    toolError = error;
  }
  // 预期 1：不出现补丁解析异常（补丁只应到达守卫裁决，不应被真实应用）。
  assert.equal(toolError, null, `补丁改写应被守卫拦截，而不是进入补丁真实应用：${toolError?.message || '无'}`);
  // 预期 2：改写被钩子拦截，原因含「已拦截」。
  assert.equal(outcome?.blocked, true, `状态补丁应被守卫拦截。${outcome?.reason || ''}`);
  assert.match(outcome?.reason || '', /已拦截/, '拦截原因应含「已拦截」与指引');
  // 预期 3：拦截发生在补丁应用之前，状态文件保持播种内容。
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_SEEDED_STATUS, '状态文件不得被改动');
});
