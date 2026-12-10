// 守卫钩子夹具依赖闭包防线（BUG-20261204-005 家族二）：mock-agent 的钩子夹具按 MODULE_COPIES
// 把守卫模块拷贝到临时插件根执行，拷贝清单必须覆盖守卫入口的全部传递相对依赖，夹具世界里的
// 守卫才可加载并按 hooks/hooks.json 声明的形态（node state-guard.mjs file）拦截状态直写。
// 回归背景：REQ-20261203-001 提交 e0ba8f16 给 lib/commit-store.mjs 新增 task-settings/core-base
// 相对导入后夹具未同步，守卫副本加载失败、钩子按放行处理，拦截语义被整体短路（17 条守卫用例失败）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import {
  i_createMockAgent, i_MOCK_PROJECT_ROOT, i_resetHookWorld, i_seedStatusFile,
} from '../../lib/mock-agent.mjs';

const f_REPO_ROOT = fileURLToPath(new URL('../../../..', import.meta.url));
const f_MOCK_AGENT_SOURCE = path.join(f_REPO_ROOT, 'scripts', 'tests', 'lib', 'mock-agent.mjs');
const f_STATUS_FILE = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board', 'runtime', 'status', 'REQ-20261105-001.json');

// 私有：从 mock-agent.mjs 提取 MODULE_COPIES 拷贝清单——夹具装配的事实源（仓库相对 POSIX 路径）。
function f_moduleCopies() {
  const source = liteFs.readFileSync(f_MOCK_AGENT_SOURCE, 'utf8');
  const block = source.match(/const MODULE_COPIES = \[([\s\S]*?)\];/);
  assert.ok(block, 'mock-agent.mjs 应声明 MODULE_COPIES 拷贝清单');
  return Array.from(block[1].matchAll(/'([^']+)'/g), (m) => m[1]);
}

// 私有：从守卫入口出发收集静态相对导入的传递闭包（仓库相对 POSIX 路径，与 MODULE_COPIES 同口径）。
// 只追相对说明符：litenvi-node 等裸说明符经仓库 node_modules 解析，不属于夹具需拷贝的项目模块。
function f_relativeClosure() {
  const seen = new Set(['scripts/state-guard.mjs']);
  const queue = ['scripts/state-guard.mjs'];
  while (queue.length) {
    const rel = queue.shift();
    const source = liteFs.readFileSync(path.join(f_REPO_ROOT, rel), 'utf8');
    const specs = [
      ...Array.from(source.matchAll(/from\s+['"](\.[^'"]+)['"]/g), (m) => m[1]),
      ...Array.from(source.matchAll(/^import\s+['"](\.[^'"]+)['"]/gm), (m) => m[1]),
    ];
    for (const spec of specs) {
      const absolute = path.resolve(f_REPO_ROOT, path.dirname(rel), spec);
      const next = path.relative(f_REPO_ROOT, absolute).split(path.sep).join('/');
      if (!seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return Array.from(seen);
}

/** 场景：守卫夹具依赖闭包完整时，夹具世界里的守卫可加载并拦截状态直写（BUG-20261204-005 EXPECT-02）。
 * 输入：mock-agent.mjs 的 MODULE_COPIES 清单、守卫入口与传递依赖、播种的 runtime/status 状态文件。
 * 预期：1. 拷贝清单覆盖守卫全部传递相对依赖，缺失模块直接点名；
 *       2. 经 mock Agent 对 runtime/status/**.json 发起 Write 直写被拦截（blocked=true、原因含「已拦截」），状态文件内容不变。
 * 单号：BUG-20261204-005（防线用例：守卫依赖闭包再扩大时本例先行红灯提醒同步夹具）。 */
test('守卫夹具按拷贝清单装配后可加载并拦截状态直写', async function testGuardFixtureCopiesLoadAndBlockStatusWrite() {
  // 输入：提取夹具拷贝清单与守卫依赖闭包。
  const copies = f_moduleCopies();
  assert.ok(copies.includes('scripts/state-guard.mjs'), '拷贝清单应包含守卫入口 scripts/state-guard.mjs');
  const closure = f_relativeClosure();
  // 预期 1：拷贝清单覆盖守卫全部传递相对依赖，缺失模块直接点名。
  const missing = closure.filter((rel) => !copies.includes(rel));
  assert.deepEqual(
    missing,
    [],
    `夹具拷贝清单缺少守卫依赖：${missing.join('、') || '无'}——请同步 scripts/tests/lib/mock-agent.mjs 的 MODULE_COPIES`,
  );
  // 输入：装配夹具世界并播种状态文件，经 mock Agent 发起 Write 直写。
  i_resetHookWorld();
  i_seedStatusFile('REQ-20261105-001.json', '{"status":"in-progress"}');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  let blocked = null;
  let failureDetail = '';
  try {
    const outcome = await agent.write(f_STATUS_FILE, '{"status":"done"}');
    blocked = outcome.blocked;
    failureDetail = outcome.reason || '';
  } catch (error) {
    failureDetail = `工具层异常（守卫副本未加载、拦截被短路时的典型形态）：${error.message}`;
  }
  // 预期 2a：直写被钩子拦截（blocked=true 对应守卫退出码 2），不落到工具层。
  assert.equal(blocked, true, `守卫夹具应拦截状态直写。${failureDetail}`);
  // 预期 2b：拦截原因按既有口径反馈给 Agent。
  assert.match(failureDetail, /已拦截/, '拦截原因应含「已拦截」与指引');
  // 预期 2c：拦截发生在写入之前，状态文件内容不变。
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), '{"status":"in-progress"}', '状态文件不得被改动');
});
