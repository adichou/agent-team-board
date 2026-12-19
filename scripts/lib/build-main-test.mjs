// REQ-20261201-009：发布前在 main 的隔离工作树里跑全量测试。
// 职责只有三件事：把 main 当前提交检出到项目目录之外的独立目录、在目录里安装依赖并跑
// package.json 的 test 脚本、无论结果如何都把目录清掉。输出结构化结果（状态、用例数、耗时、
// 失败清单），不碰版本计划状态，也不提 Bug——这两件事由调用方（build-publish.i_start）做。
// 全程不 checkout / switch 用户工作区的分支；git 走 lite-child_process 门面（测试可换内存实现），
// npm 走异步 execFile 门面（命令账本可观测）。
// REQ-20261216-012 SPEC-08：main 隔离工作树里实际检出 Package.swift 的 SwiftPM 项目按该工作
// 树的清单判定 Swift 执行模式并执行对应的全量命令（V1 swift test、V2 swift package
// --disable-sandbox atb-lintest），无需 npm 依赖安装；判定模式与注明随结果带出作证据。非
// SwiftPM 项目维持 package.json test 脚本路径不变。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { promisify } from 'node:util';
import { i_AtbError } from './core.mjs';
import { i_MAIN_BRANCH, i_resolveMainBranch } from './git-flow.mjs';
// TAP 解析与失败用例重跑核心（发版侧与开发侧合回后全量测试共用，重跑口径与定时任务一致）
import { i_parseTapFailures } from './tap-parse.mjs';
import { i_rerunTestFailures } from './test-rerun.mjs';
// Swift 执行模式判定与全量命令构造（受检目录 = main 隔离工作树实际检出的清单）
import { i_swiftModeOf, i_swiftFullCommandOf } from './stack-support/swift/lintest-info.mjs';
const f_exec = promisify(liteChildProcess.execFile);
// 私有：全量测试默认时限 30 分钟（发布配置 mainTestTimeoutMs 缺省时的取值）
const f_MAIN_TEST_TIMEOUT_DEFAULT = 1800000;
// 私有：安装依赖的时限（npm install / npm ci 单独计，不占测试时限）
const f_INSTALL_TIMEOUT_MS = 600000;
// 私有：测试输出上限（node --test 全量输出可能很大，超出按命令失败处理）
const f_OUTPUT_MAX_BYTES = 64 * 1024 * 1024;
// 私有：运行记录里保留的原始输出尾部长度（页面失败详情只列用例，原文尾部留给排查）
const f_OUTPUT_TAIL_CHARS = 4000;

// 私有：执行一条 git 命令（同步，失败带 stderr 抛错、成功取 stdout）；口径与 build-publish.f_git 一致
const f_git = (root, ...args) => {
  const r = liteChildProcess.spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout: 180000, maxBuffer: 8 * 1024 * 1024 });
  if (r.status !== 0) throw new i_AtbError(`git ${args[0]} 失败：${String(r.stderr || r.error || '').slice(0, 1000)}`);
  return String(r.stdout || '').trim();
};
// 私有：主分支引用（main → master 回退与 git-flow 同源；无基点时回退 main，维持报错路径）
const f_mainRef = (root) => `refs/heads/${i_resolveMainBranch(root) || i_MAIN_BRANCH}`;
// 私有：读 main 引用上的 package.json；没有清单返回 null，清单损坏抛错（不静默当成跳过）
function f_mainManifest(root, ref) {
  const r = liteChildProcess.spawnSync('git', ['show', `${ref}:package.json`], { cwd: root, encoding: 'utf8', timeout: 60000 });
  if (r.status !== 0) return null;
  try { return JSON.parse(String(r.stdout || '')); } catch (e) { throw new i_AtbError(`main 分支 package.json 解析失败：${String(e.message || e).slice(0, 200)}`); }
}
// 私有（REQ-20261216-012 SPEC-08）：main 引用上是否检出 Package.swift（只看查得到查不到）——
// 有即 SwiftPM 项目，走隔离工作树实际清单判定的 Swift 通路（不要求 package.json test 脚本）。
function f_mainHasSwiftManifest(root, ref) {
  return liteChildProcess.spawnSync('git', ['show', `${ref}:Package.swift`], { cwd: root, encoding: 'utf8', timeout: 60000 }).status === 0;
}
// 私有：隔离工作树目录——项目目录之外：项目上级目录下的隐藏目录 .atb-main-test/<项目名>/<运行编号>
//（不以项目路径为前缀，不会被项目内的 lint / git 状态扫到；按发布运行编号区分，重名不冲突）
const f_worktreeDir = (root, runId) => path.join(path.dirname(root), '.atb-main-test', path.basename(root), runId);
// 私有：发布时限（配置缺省或非正数时取默认 30 分钟）
const f_timeoutOf = (config) => {
  const value = Number(config?.mainTestTimeoutMs);
  return Number.isFinite(value) && value > 0 ? value : f_MAIN_TEST_TIMEOUT_DEFAULT;
};
// 私有：同一父目录下已有的隔离目录（不含本次要建的）；父目录不存在或读不到返回空数组
function f_staleWorktrees(worktree) {
  const parent = path.dirname(worktree);
  try { return fs.readdirSync(parent).map((name) => path.join(parent, name)).filter((p) => p !== worktree && fs.existsSync(p)); } catch { return []; }
}
// 私有：TAP 汇总行取值（# tests / # duration_ms），没有汇总行返回 null
function f_tapSummary(text) {
  const pick = (key) => {
    const m = String(text || '').match(new RegExp(`^# ${key} (\\d+(?:\\.\\d+)?)\\s*$`, 'm'));
    return m ? Number(m[1]) : null;
  };
  return { tests: pick('tests'), durationMs: pick('duration_ms') };
}
// 私有：执行 npm 命令，非零退出不抛出（由调用方按阶段分派）；返回退出码与输出
async function f_npm(cwd, args, timeout) {
  return f_execCommand('npm', args, cwd, timeout);
}
// 私有（REQ-20261216-012 SPEC-08）：执行任意外部命令，非零退出不抛出（由调用方按阶段分派）；
// 返回退出码与输出。npm 与 swift 全量命令共用同一执行与超时形态。
async function f_execCommand(command, args, cwd, timeout) {
  try {
    const r = await f_exec(command, args, { cwd, encoding: 'utf8', timeout, maxBuffer: f_OUTPUT_MAX_BYTES });
    return { timedOut: false, status: 0, stdout: String(r.stdout || ''), stderr: String(r.stderr || '') };
  } catch (e) {
    return { timedOut: !!(e?.killed || e?.signal || e?.code === 'ETIMEDOUT'), status: typeof e?.code === 'number' ? e.code : 1, stdout: String(e?.stdout || ''), stderr: String(e?.stderr || e?.message || '') };
  }
}
// 内部：包内协作（本模块收尾与 build-publish.i_recover 服务重启恢复时调用）——清理隔离工作树：
// git worktree remove --force；git 清理失败时直接删目录兜底并记录原因。返回需要告知的异常说明（空数组表示干净）。
export function i_removeWorktree(root, worktree) {
  const notes = [];
  const r = liteChildProcess.spawnSync('git', ['worktree', 'remove', '--force', worktree], { cwd: root, encoding: 'utf8', timeout: 180000 });
  if (r.status !== 0) notes.push(`git worktree remove 失败：${String(r.stderr || r.error || '').trim().slice(0, 300)}`);
  if (fs.existsSync(worktree)) {
    try { fs.rmSync(worktree, { recursive: true, force: true }); } catch (e) { notes.push(`隔离目录删除失败：${e.message}`); }
  }
  // 顺手清掉空的上级目录（.atb-main-test/<项目名> 与 .atb-main-test）；不存在或有其他内容时保留，不算失败
  for (const dir of [path.dirname(worktree), path.dirname(path.dirname(worktree))]) {
    try { fs.rmdirSync(dir); } catch (e) { if (!['ENOENT', 'ENOTEMPTY'].includes(e?.code)) notes.push(`上级目录 ${dir} 未清理：${e.message}`); }
  }
  return notes;
}

// 内部：包内协作（build-publish.i_start 调用）——在 main 的隔离工作树里跑全量测试。
// onProgress 在测试开始前回调一次（调用方据此把「测试中」写进运行记录，页面可见进度）。
// 返回 status：skipped（main 无清单或无 test 脚本）/ passed / failed / timeout / voided（测试期间
// main 有新提交）。环境错误（建工作树、安装依赖失败等）抛 i_AtbError，由调用方把运行置为失败。
// REQ-20261216-012 SPEC-08：main 引用上检出 Package.swift 的项目走 Swift 通路——按隔离工作树
// 实际检出的清单判定模式（i_swiftModeOf）执行对应全量命令，不做 npm 依赖安装；结果带 mode /
// command（与 modeNote，清单无法解析时注明）作判定与执行证据。非 SwiftPM 项目维持 npm test 路径。
// 内部：包内协作（build-publish.f_mainPackStep 复用，BUG-20261219-014）——在隔离工作树里安装
// npm 依赖：有 lock 文件用 npm ci（严格按锁文件装），否则 npm install；时限单独计（不占测试 /
// 打包时限）；失败与超时按环境错误抛 i_AtbError，what 说明用途（全量测试 / 打包）用于超时文案。
export async function i_installIsolatedDeps(worktree, what) {
  const install = await f_npm(worktree, [fs.existsSync(path.join(worktree, 'package-lock.json')) ? 'ci' : 'install', '--no-audit', '--no-fund'], f_INSTALL_TIMEOUT_MS);
  if (install.timedOut) throw new i_AtbError(`main 隔离目录安装依赖超时（10 分钟），未执行${what}`);
  if (install.status !== 0) throw new i_AtbError(`main 隔离目录安装依赖失败：${f_npmReason(install.stderr)}`);
}

export async function i_runMainTest({ root, runId, version, timeoutMs, onProgress = () => {} }) {
  const ref = f_mainRef(root);
  const hasSwiftManifest = f_mainHasSwiftManifest(root, ref);
  const manifest = hasSwiftManifest ? null : f_mainManifest(root, ref);
  if (!hasSwiftManifest && (!manifest || typeof manifest.scripts?.test !== 'string' || !manifest.scripts.test.trim())) {
    return { status: 'skipped', reason: '项目未配置 test 脚本，未做全量测试', mainSha: null, worktree: null };
  }
  const mainSha = f_git(root, 'rev-parse', ref);
  const worktree = f_worktreeDir(root, runId);
  // 上次服务中断等留下的同类目录（同一父目录下）先顺手清掉，不与新检出互相干扰
  for (const stale of f_staleWorktrees(worktree)) {
    const notes = i_removeWorktree(root, stale);
    if (notes.length) console.warn(`main 全量测试遗留目录清理有问题：${notes.join('；')}`);
  }
  const timeout = f_timeoutOf({ mainTestTimeoutMs: timeoutMs });
  // 用提交号加 --detach 检出（--detach 放在末尾，目标目录紧跟 add）：用户工作区本身停在 main 时，按分支名检出会被 git 拒绝
  f_git(root, 'worktree', 'add', worktree, mainSha, '--detach');
  try {
    // REQ-20261216-012 SPEC-08：按该工作树实际检出的 Package.swift 判定模式并执行全量命令；
    // 判定在实际受检目录（隔离工作树）进行，模式与注明随结果带出。
    const swift = i_swiftModeOf(worktree);
    if (swift.swiftpm) {
      const cmd = i_swiftFullCommandOf(swift.mode);
      const startedAt = new Date().toISOString();
      const startedMs = Date.now();
      onProgress({ startedAt, worktree, mainSha });
      const test = await f_execCommand('swift', cmd.args, worktree, timeout);
      const endedAt = new Date().toISOString();
      const base = {
        startedAt, endedAt, worktree, mainSha, tests: null,
        durationMs: Date.now() - startedMs,
        outputTail: `${test.stdout}\n${test.stderr}`.slice(-f_OUTPUT_TAIL_CHARS),
        mode: swift.mode,
        command: cmd.label,
        ...(swift.note ? { modeNote: swift.note } : {}),
      };
      // 测试与发布之间 main 不能变（SPEC-06）：即使通过也作废，这不是测试失败
      if (f_git(root, 'rev-parse', ref) !== mainSha) return { ...base, status: 'voided' };
      if (test.timedOut) return { ...base, status: 'timeout', failures: [] };
      if (test.status !== 0) return { ...base, status: 'failed', failures: [] };
      return { ...base, status: 'passed', failures: [] };
    }
    // 有 lock 文件用 npm ci（严格按锁文件装），否则 npm install；安装失败按环境错误抛出
    await i_installIsolatedDeps(worktree, '全量测试');
    const startedAt = new Date().toISOString();
    const startedMs = Date.now();
    onProgress({ startedAt, worktree, mainSha });
    const test = await f_npm(worktree, ['test'], timeout);
    const endedAt = new Date().toISOString();
    const summary = f_tapSummary(test.stdout);
    const base = { startedAt, endedAt, worktree, mainSha, tests: summary.tests, durationMs: summary.durationMs ?? (Date.now() - startedMs), outputTail: `${test.stdout}\n${test.stderr}`.slice(-f_OUTPUT_TAIL_CHARS) };
    // 测试与发布之间 main 不能变（SPEC-06）：即使通过也作废，这不是测试失败
    if (f_git(root, 'rev-parse', ref) !== mainSha) return { ...base, status: 'voided' };
    if (test.timedOut) return { ...base, status: 'timeout', failures: [] };
    if (test.status !== 0) {
      const failures = i_parseTapFailures(`${test.stdout}\n${test.stderr}`);
      if (!failures.length) return { ...base, status: 'failed', failures };
      // 失败用例重跑（与定时任务同口径，最多两轮、只重跑失败用例）：仍在首轮这份隔离工作树里
      // 执行，只用本次全量测试总时限的剩余预算；进度经 onProgress 落账（页面 main 全量测试行
      // 显示「正在重跑 · 第 N 轮 · 文件 i/总数」）。重跑时间计入总耗时（SPEC-09）。
      const rerunStartedMs = Date.now();
      const rerun = await i_rerunTestFailures({
        projectRoot: worktree,
        failures,
        budgetLeftMs: timeout - (rerunStartedMs - startedMs),
        onProgress: (progress) => onProgress({ startedAt, worktree, mainSha, rerun: progress }),
      });
      const durationMs = (summary.durationMs ?? (rerunStartedMs - startedMs)) + rerun.elapsedMs;
      const endedAfterRerun = new Date().toISOString();
      const rerunTrace = { rounds: rerun.rounds, passedOnRerun: rerun.passedOnRerun, notes: rerun.notes };
      // 重跑全部结束后再复核一次 main（作废窗口覆盖重跑）：期间 main 有新提交同样作废、不提 Bug
      if (f_git(root, 'rev-parse', ref) !== mainSha) return { ...base, endedAt: endedAfterRerun, durationMs, status: 'voided', rerun: rerunTrace };
      // 剩余预算在重跑期间耗尽：按既有超时口径收尾（相关用例按未取得结果处理，保留首轮错误）
      if (rerun.budgetExhausted) return { ...base, endedAt: endedAfterRerun, durationMs, status: 'timeout', failures, rerun: rerunTrace };
      // 两轮内全部失败用例转通过：本次全量测试按通过处理；两轮后仍有失败：按失败口径收尾
      if (!failures.length) return { ...base, endedAt: endedAfterRerun, durationMs, status: 'passed', failures: [], rerun: rerunTrace };
      return { ...base, endedAt: endedAfterRerun, durationMs, status: 'failed', failures, rerun: rerunTrace };
    }
    return { ...base, status: 'passed', failures: [] };
  } finally {
    // 无论通过、失败、作废还是异常都清理，不残留
    const notes = i_removeWorktree(root, worktree);
    if (notes.length) console.warn(`main 全量测试隔离目录清理有问题（不改变测试结果）：${notes.join('；')}`);
  }
}
// 私有：npm 错误摘要（多行 stderr 取末两行）
function f_npmReason(stderr) { const lines = String(stderr || '').split('\n').map((l) => l.trim()).filter(Boolean); return (lines.slice(-2).join('；') || '未提供错误信息').slice(0, 300); }
