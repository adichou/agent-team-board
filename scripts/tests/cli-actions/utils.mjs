// 守卫决策内核（cli/actions/guard-core.mjs）的 litenvi-node 装配助手：memfs 播种插件树、
// 项目看板、认领锁与 Git 工作区形态，guard-core 经 sideEntries 进 VM，断言面为结构化裁决
// { decision, reason }（内核不触 process.exit / stderr；进程协议映射由 guard-protocol 用例
// 经虚拟子进程覆盖真入口）。git 形态支持常规 .git 目录、detached HEAD 与 worktree 的
// 「gitdir:」文件重定向。依赖方向：utils → environment，不反向依赖。
import 'litenvi-node/network-guard.cjs';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMockEnvironment } from 'litenvi-node/environment.mjs';
import coverageLibrary from 'istanbul-lib-coverage';

export { runCases } from '../web-actions/utils.mjs';

export const PLUGIN_ROOT = '/plug';
export const PROJECT_ROOT = '/proj';
export const SOURCE_SAMPLE = `${PLUGIN_ROOT}/scripts/web/app.js`;

// 覆盖率收集（istanbul 覆盖变量桥）：每个环境持有独立 VM 全局，装配时登记、
// collectGuardCoverage() 统一读取 ATB_GUARD_COV 计数并合并，供插桩运行的覆盖率报告使用。
const guardEnvironments = [];

const guardCoreFile = fileURLToPath(new URL('../../cli/actions/guard-core.mjs', import.meta.url));
const testingHookFile = fileURLToPath(new URL('../../lib/testing-hook.mjs', import.meta.url));
const atbServerFile = fileURLToPath(new URL('../../server.mjs', import.meta.url));

// 播种插件树：受保护源码样本 + 板根目录为基底；根第一层文档（docs）、版本记录（versions：
// BLD-ID → version.json 对象）、被引用图片（images：插件根相对路径 → 内容）按需补充。
export function seedPluginTree(fs, { docs = {}, versions = {}, images = {}, sources = ['scripts/web/app.js'] } = {}) {
  for (const rel of sources) {
    fs.mkdirSync(path.join(PLUGIN_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(PLUGIN_ROOT, rel), '// plugin source sample\n');
  }
  for (const rel of ['agent-team-board/data/requirements', 'agent-team-board/data/bugs', 'agent-team-board/runtime/.locks', 'agent-team-board/runtime/status']) {
    fs.mkdirSync(path.join(PLUGIN_ROOT, rel), { recursive: true });
  }
  for (const [name, text] of Object.entries(docs)) {
    fs.writeFileSync(path.join(PLUGIN_ROOT, name), text);
  }
  for (const [bld, version] of Object.entries(versions)) {
    const dir = path.join(PLUGIN_ROOT, 'agent-team-board/runtime/builds/versions', bld);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'version.json'), JSON.stringify(version));
  }
  for (const [rel, text] of Object.entries(images)) {
    fs.mkdirSync(path.join(PLUGIN_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(PLUGIN_ROOT, rel), text);
  }
}

// 播种项目看板：认领锁（locks：条目 ID 清单，mtime 为播种时刻=新鲜）与 status 文件。
export function seedProjectBoard(fs, { locks = [], status = {} } = {}) {
  for (const rel of ['agent-team-board/runtime/.locks', 'agent-team-board/runtime/status', 'agent-team-board/data/requirements']) {
    fs.mkdirSync(path.join(PROJECT_ROOT, rel), { recursive: true });
  }
  for (const id of locks) fs.writeFileSync(path.join(PROJECT_ROOT, 'agent-team-board/runtime/.locks', `${id}.lock`), id);
  for (const [name, text] of Object.entries(status)) {
    fs.writeFileSync(path.join(PROJECT_ROOT, 'agent-team-board/runtime/status', name), text);
  }
}

// Git 工作区形态：branch 分支（常规 .git 目录）；detached 为真时 HEAD 写裸 SHA；
// worktreeGitdir 为真时 .git 写成「gitdir: <路径>」文件（HEAD 放在该 gitdir 下）；
// headContent 直接覆盖 HEAD 内容（损坏形态用例）。
export function seedGitWorkspace(fs, root, { branch = 'main', detached = false, worktreeGitdir = false, headContent } = {}) {
  const head = headContent !== undefined ? headContent : (detached ? 'abcdef1234567890abcdef1234567890abcdef12\n' : `ref: refs/heads/${branch}\n`);
  if (worktreeGitdir) {
    const gitdir = `${root}-private.git`;
    fs.mkdirSync(gitdir, { recursive: true });
    fs.writeFileSync(path.join(gitdir, 'HEAD'), head);
    fs.mkdirSync(root, { recursive: true });
    fs.writeFileSync(path.join(root, '.git'), `gitdir: ${gitdir}\n`);
    return;
  }
  fs.mkdirSync(path.join(root, '.git'), { recursive: true });
  fs.writeFileSync(path.join(root, '.git', 'HEAD'), head);
}

// 装配守卫环境：返回 { environment, createCore }。createCore(overrides) 产出守卫内核实例
// （cwd / pluginRoot / now / hookTestingWriteReason 可逐用例覆盖），缓存按实例隔离。
export async function guardFixture({ cwd = PROJECT_ROOT, now, plugin = {}, project = {}, git = [], seed } = {}) {
  const environment = await buildMockEnvironment({
    srcRoot: atbServerFile,
    projectRoot: PROJECT_ROOT,
    initialData: (fs) => {
      fs.mkdirSync(PROJECT_ROOT, { recursive: true });
      seedPluginTree(fs, plugin);
      seedProjectBoard(fs, project);
      for (const spec of git) seedGitWorkspace(fs, spec.root, spec);
      if (seed) seed(fs);
    },
    sideEntries: [
      { key: 'guard', file: guardCoreFile },
      { key: 'testingHook', file: testingHookFile },
    ],
  });
  guardEnvironments.push(environment);
  const createCore = (overrides = {}) => environment.exports.guard.createGuardCore({
    cwd,
    pluginRoot: PLUGIN_ROOT,
    hookTestingWriteReason: environment.exports.testingHook.hookTestingWriteReason,
    ...overrides,
  });
  return { environment, createCore };
}

// 断言助手：放行 / 拦截（reason 可选正则或子串）。
export function assertAllow(result, message = '应放行') {
  assert.equal(result && result.decision, 'allow', `${message}：实际 ${JSON.stringify(result)}`);
}
export function assertDeny(result, pattern, message = '应拦截') {
  assert.equal(result && result.decision, 'deny', `${message}：实际 ${JSON.stringify(result)}`);
  if (pattern) assert.match(result.reason, pattern, `${message}：原因不符`);
}

// 覆盖率导出：合并全部环境的 istanbul 计数（插桩运行的 ATB_GUARD_COV 全局），
// 无插桩（常规测试）时返回 null。合并经 istanbul-lib-coverage 正规 merge（ID 冲突自动处理）。
export function collectGuardCoverage() {
  const map = coverageLibrary.createCoverageMap({});
  for (const environment of guardEnvironments) {
    let cov = null;
    try { cov = environment.global('ATB_GUARD_COV'); } catch { /* 无插桩全局 */ }
    if (cov && typeof cov === 'object' && Object.keys(cov).length) map.merge(cov);
  }
  return map.files().length ? map.toJSON() : null;
}

// 调试出口：按环境返回 ATB_GUARD_COV 原始计数（含读取失败标记），用于定位合并失准。
export function debugGuardCoverageByEnv() {
  return guardEnvironments.map((environment, index) => {
    try {
      const cov = environment.global('ATB_GUARD_COV');
      return { index, ok: Boolean(cov && Object.keys(cov).length) };
    } catch (error) {
      return { index, ok: false, error: String(error && error.message || error) };
    }
  });
}
