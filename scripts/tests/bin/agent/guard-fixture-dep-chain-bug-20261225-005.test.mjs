// 守卫钩子夹具拷贝清单防线（BUG-20261225-005）：REQ-20261221-004 提交 4a31c4a9b 给
// lib/commit-store.mjs 新增 ./project-dirs-store.mjs 导入（该模块再相对导入 ./config-scope.mjs
// 叶子），mock-agent 钩子夹具的 MODULE_COPIES 未随守卫传递 import 闭包同步，守卫副本进程
// 启动即抛 ERR_MODULE_NOT_FOUND，宿主按「钩子运行失败」放行，拦截语义整体短路（bin/agent
// 下 29 例拦截类用例集中失败，表象为「File has not been read yet」工具层异常与 blocked:false）。
// 与家族防线用例的分工：closure-bug-20261204-005 做全闭包静态对账（本轮失败 87 已点名缺项）、
// load-bug-20261222-001 做副本全量真实加载、dep-root-bug-20261224-005 守依赖根推导；本文件
// 钉住本次复发的具体缺口——commit-store 的二级传递依赖链（project-dirs-store → config-scope）
// 必须随夹具拷贝，且夹具世界的守卫裁决对状态直写与补丁改写两类边界恢复生效。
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
// REQ-20261221-004 引入 commit-store 新依赖链的两项（本单缺口的直接事实）。
const f_NEW_CHAIN_COPIES = ['scripts/lib/project-dirs-store.mjs', 'scripts/lib/config-scope.mjs'];
// 播种状态文件：atb 落盘为两空格缩进的多行 JSON 且以换行结尾（core-base 口径），按真实形状播种。
const f_SEEDED_STATUS = `${JSON.stringify({ id: 'BUG-20261225-005', type: 'bug', title: '夹具世界状态样本', status: 'in-progress' }, null, 2)}\n`;
const f_STATUS_FILE = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board', 'runtime', 'status', 'BUG-20261225-005.json');

// 私有：从 mock-agent.mjs 提取 MODULE_COPIES 拷贝清单（仓库相对 POSIX 路径），与家族防线
// 用例同口径——夹具装配的事实源是这份清单，而不是夹具临时目录里碰巧存在的文件。
function f_moduleCopies() {
  const source = liteFs.readFileSync(f_MOCK_AGENT_SOURCE, 'utf8');
  const block = source.match(/const MODULE_COPIES = \[([\s\S]*?)\];/);
  assert.ok(block, 'mock-agent.mjs 应声明 MODULE_COPIES 拷贝清单');
  const copies = Array.from(block[1].matchAll(/'([^']+)'/g), (m) => m[1]);
  assert.ok(copies.length > 0, 'MODULE_COPIES 拷贝清单不应为空');
  return copies;
}

/** 场景：MODULE_COPIES 补齐 commit-store 二级传递依赖链后副本集闭合、commit-store 副本真实可加载，夹具世界对状态文件 Write 直写恢复守卫裁决（BUG-20261225-005 EXPECT-01 与 EXPECT-02 的直写边界，经 mock Agent 宿主 Write 工具验证）。
 * 输入：mock-agent.mjs 的 MODULE_COPIES 清单；夹具临时插件根内的副本文件；真实模块加载器（import）；按真实形状播种的 runtime/status 状态文件。
 * 预期：1. 清单包含 REQ-20261221-004 引入的 project-dirs-store.mjs 与 config-scope.mjs 两项；2. 两项副本真实存在于夹具插件根；3. commit-store 副本整体加载成功，传递导入缺副本时点名报错；4. 直写不冒工具层异常而被拦截（blocked=true、原因含「已拦截」）；5. 状态文件保持播种内容不变。
 * 单号：BUG-20261225-005
 */
test('拷贝清单补齐 commit-store 新依赖链且夹具世界拦截状态直写', async function testCommitStoreDepChainCopiedAndWriteBlocked() {
  // 输入：复位钩子世界（夹具在位）并按真实形状播种状态文件，先断言播种基线；提取夹具拷贝清单。
  i_resetHookWorld();
  i_seedStatusFile('BUG-20261225-005.json', f_SEEDED_STATUS);
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_SEEDED_STATUS, '播种后的状态文件应等于播种内容（基线）');
  const pluginRoot = i_hookPluginRoot();
  const copies = f_moduleCopies();
  // 预期 1：清单包含 REQ-20261221-004 引入的两项，缺项直接点名。
  const missing = f_NEW_CHAIN_COPIES.filter((rel) => !copies.includes(rel));
  assert.deepEqual(
    missing,
    [],
    `MODULE_COPIES 应包含 REQ-20261221-004 引入的 ${f_NEW_CHAIN_COPIES.join('、')}，缺：${missing.join('、') || '无'}——请同步 scripts/tests/lib/mock-agent.mjs（BUG-20261225-005）`,
  );
  // 预期 2：两项副本真实存在于夹具临时插件根（拷贝清单落盘生效）。
  for (const rel of f_NEW_CHAIN_COPIES) {
    assert.ok(
      liteFs.existsSync(path.join(pluginRoot, rel)),
      `夹具临时插件根应存在副本 ${rel}（BUG-20261225-005）`,
    );
  }
  // 预期 3：commit-store 副本经真实 ESM 加载成功——二级传递链（project-dirs-store → config-scope）在副本集内闭合，缺副本时在此点名。
  let loadError = null;
  try {
    await import(pathToFileURL(path.join(pluginRoot, 'scripts/lib/commit-store.mjs')).href);
  } catch (error) {
    loadError = error.message;
  }
  assert.equal(
    loadError,
    null,
    `commit-store 副本应经真实 ESM 加载成功（传递导入缺副本时守卫进程启动即失败、宿主按钩子运行失败放行）：${loadError || '无'}（BUG-20261225-005）`,
  );
  // 输入：经 mock Agent 的 Write 工具对状态文件直写新状态（真实宿主工具调用，钩子放行才施加效果）。
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  let outcome = null;
  let toolError = null;
  try {
    outcome = await agent.write(f_STATUS_FILE, '{"status":"done"}');
  } catch (error) {
    toolError = error;
  }
  // 预期 4：不出现工具层异常（守卫副本加载失败被放行时，Write 落到「先读后写」前置检查并抛错），且直写被钩子拦截、原因含「已拦截」。
  assert.equal(toolError, null, `状态直写应被守卫在工具层之前拦截，而不是抛出工具层错误：${toolError?.message || '无'}（BUG-20261225-005）`);
  assert.equal(outcome?.blocked, true, `状态直写应被守卫拦截。${outcome?.reason || ''}（BUG-20261225-005）`);
  assert.match(outcome?.reason || '', /已拦截/, '拦截原因应含「已拦截」与指引');
  // 预期 5：拦截发生在写入之前，状态文件保持播种内容。
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_SEEDED_STATUS, '状态文件不得被改动');
});

/** 场景：夹具世界里 mock Agent（Codex 宿主）经 apply_patch 整文件替换改写 runtime/status 状态文件，守卫副本拦截且无补丁解析错误（BUG-20261225-005 EXPECT-02 的补丁边界）。
 * 输入：复位后的夹具世界；按真实形状播种的多行 JSON 状态文件；整份内容替换为单行 JSON 的补丁（与拦截类用例同一补丁形态，拦截成功时补丁不会被真正应用）。
 * 预期：1. 调用不抛补丁解析异常（守卫失效被放行时补丁被真实应用，严格上下文匹配在多行 JSON 上报「找不到补丁上下文」）；2. 改写被拦截（blocked=true、原因含「已拦截」）；3. 状态文件保持播种内容不变。
 * 单号：BUG-20261225-005
 */
test('夹具世界 apply_patch 改写状态文件被拦截且不冒补丁解析错误', async function testFixtureWorldBlocksStatusPatch() {
  // 输入：复位夹具世界并按真实形状播种状态文件，先断言播种基线，再按拦截类用例同形态构造整文件替换补丁。
  i_resetHookWorld();
  i_seedStatusFile('BUG-20261225-005.json', f_SEEDED_STATUS);
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_SEEDED_STATUS, '播种后的状态文件应等于播种内容（基线）');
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
  assert.equal(toolError, null, `补丁改写应被守卫拦截，而不是进入补丁真实应用：${toolError?.message || '无'}（BUG-20261225-005）`);
  // 预期 2：改写被钩子拦截，原因含「已拦截」。
  assert.equal(outcome?.blocked, true, `状态补丁应被守卫拦截。${outcome?.reason || ''}（BUG-20261225-005）`);
  assert.match(outcome?.reason || '', /已拦截/, '拦截原因应含「已拦截」与指引');
  // 预期 3：拦截发生在补丁应用之前，状态文件保持播种内容。
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_SEEDED_STATUS, '状态文件不得被改动');
});
