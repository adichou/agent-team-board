// 派发用例共享世界：每用例独立项目根（schedulerFor 按根懒建——根独立即调度器实例独立，
// 用例间零级联）；worker 假 CLI 在命令边界执行，上报动作经真实 atb CLI 入口（虚拟 node 子进程
// spawn `node scripts/atb.mjs claim/report`）——与原链真实 worker 的调用边界一致，不经
// 进程内 import 直驱生产内部接口（微任务延迟对齐真实子进程事件时序——spawn 返回后
// 调度器才记录 attempt.startedAt，认领/上报必须晚于它）。
// 注册时机：register() 在测试文件模块体执行（先于 ensureServer 的 atb 动态导入）。
import { register } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { t_install as t_installNodeCommands } from 'litenvi-node/lite-cmd-node.mjs';

// 虚拟 node 命令集（worker 上报链 spawn atb.mjs 的执行载体）：显式安装——导入不登记，
// mgr 不自动加载命令集；幂等，多测试文件共享进程时重复调用无副作用
t_installNodeCommands();

const f_REAL_ROOT = path.resolve(fileURLToPath(new URL('../../../', import.meta.url)));
const f_ATB_CLI = path.join(f_REAL_ROOT, 'scripts', 'atb.mjs');

let f_hookInstalled = false;
const f_modules = ['scheduler', 'codex-adapter', 'codex-preflight'].map(name => new URL(`../../lib/${name}.mjs`, import.meta.url).href);
const f_child = 'data:text/javascript,' + encodeURIComponent(`import cp from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-child_process.mjs'))}; export const spawn = cp.spawn, spawnSync = cp.spawnSync, execFileSync = cp.execFileSync;`);
const f_timerPrepend = `import { liteProcess as process } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-process.mjs'))};\nimport { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;

// 进程级装配（幂等）：重绑调度/适配模块的子进程与进程面，并注入 lite-timer 遮蔽绑定——
// 用例不需要虚拟时钟时 lite-timer 处于透传态，行为与原生一致。
export function t_installDispatchHook() {
  if (f_hookInstalled) return;
  f_hookInstalled = true;
  register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === 'node:child_process' && ${JSON.stringify(f_modules)}.includes(context.parentURL)) return { url: ${JSON.stringify(f_child)}, shortCircuit: true };
  return next(specifier, context);
}
export async function load(url, context, next) {
  const result = await next(url, context);
  if (${JSON.stringify(f_modules.slice(0, 2))}.includes(url)) return { ...result, source: ${JSON.stringify(f_timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });
}

// ---------- 独立项目根世界 ----------

let f_rootSeq = 0;
export function t_newDispatchRoot() {
  f_rootSeq += 1;
  return `/mock/disp-${String(f_rootSeq).padStart(2, '0')}`;
}

// 板根（产品 dataDir 语义：含 data/ 与 runtime/ 的 agent-team-board 目录）
export const t_dataDirOf = (root) => `${root}/agent-team-board`;
const f_runtimeOf = (root) => `${root}/agent-team-board/runtime`;
export const t_runsRootOf = (root) => `${f_runtimeOf(root)}/dispatch/runs`;

// 最小条目账本：listItems 只需 data/<类型>/<单号>/ 目录与 runtime/status/<单号>.json
export function t_seedLedgerItem(root, { id, type = 'requirement', title = '派发条目', status = 'planned', owner = null, createdAt = null }) {
  const dir = `${t_dataDirOf(root)}/data/${type === 'bug' ? 'bugs' : 'requirements'}/${id}`;
  liteFs.mkdirSync(dir, { recursive: true });
  liteFs.writeFileSync(`${dir}/README.md`, `# ${id} ${title}\n`);
  liteFs.mkdirSync(`${f_runtimeOf(root)}/status`, { recursive: true });
  const now = createdAt || '2026-10-01T08:00:00.000Z';
  liteFs.writeFileSync(`${f_runtimeOf(root)}/status/${id}.json`, JSON.stringify({
    id, type, title, status, parent: null, owner, createdAt: now, updatedAt: now,
    agentCompletedAt: null, lastReport: null, history: [], docs: {},
  }));
}

export function t_seedDispatchSettings(root, cliName, extra = {}) {
  liteFs.mkdirSync(`${f_runtimeOf(root)}/dispatch`, { recursive: true });
  liteFs.writeFileSync(`${f_runtimeOf(root)}/dispatch/settings.json`, JSON.stringify({
    version: 1,
    codex: { cliPath: `/mock/bin/${cliName}`, cliPathExplicit: true, enabled: false, allowNonGit: true, retries: 0, modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' }, ...extra },
  }));
}

export function t_seedPolicies(root, items) {
  liteFs.mkdirSync(`${f_runtimeOf(root)}/dispatch`, { recursive: true });
  liteFs.writeFileSync(`${f_runtimeOf(root)}/dispatch/policies.json`, JSON.stringify({ version: 1, items }));
}



// ---------- worker 假 CLI ----------

const f_fHung = [];
export function t_releaseHangs() {
  for (const proc of f_fHung.splice(0)) { proc.emit('exit', 0, null); proc.emit('close', 0, null); }
}

const TERMINAL_PHASES = ['reported', 'blocked', 'interrupted', 'failed', 'cancelled'];
function f_fStartingRun(root) {
  try {
    const t_runsRoot = t_runsRootOf(root);
    const hits = [];
    for (const name of liteFs.readdirSync(t_runsRoot)) {
      // 只认 codex 派发 run（run- 前缀）；manual-<单号> 手工归因记录恒为非终态（reserved），
      // 不排除会因 seq 缺失扰乱排序、让 worker 认错在途 run
      if (!name.startsWith('run-')) continue;
      try {
        const run = JSON.parse(liteFs.readFileSync(`${t_runsRoot}/${name}/run.json`, 'utf8'));
        if (!TERMINAL_PHASES.includes(run.phase)) hits.push(run); // 在途（reserved/starting/running…）
      } catch (error) { void error; /* 半写记录跳过 */ }
    }
    return hits.sort((a, b) => b.seq - a.seq || (b.runId > a.runId ? 1 : -1))[0] || null;
  } catch { return null; }
}

// 行为决策入参：attemptNo 为 1 起的真实尝试序（spawnAttempt 以 attempts.length + 1 计）。
// act: { thread=true, report=false, code=0, stderr, hang=false }
export function t_defineWorker(name, root, decide) {
  mgr.t_defineUserCommand(name, {
    i_runSync(argv) {
      if (argv.includes('models')) return { status: 0, stdout: JSON.stringify({ models: [{ slug: 'test-model', supported_reasoning_levels: ['high'] }] }), stderr: '' };
      return { status: 0, stdout: 'codex exec --json --output-last-message --skip-git-repo-check\n', stderr: '' };
    },
    i_run(argv, ctx, proc) {
      const run = f_fStartingRun(root);
      // 派发为异步微任务：i_run 执行时调度器已完成本轮 attempt 记账——轮次判据用
      // 「当前 attempt 的 kind」（new/resume），与真实 worker 的语义一致
      const act = decide(run, run ? (run.attempts?.at(-1)?.kind || 'new') : 'new') || {};
      // 30ms 启动延迟拟真：真实子进程从拉起到产出事件/report 有异步时延——错开调度器在
      // spawnAttempt 收尾段的同步记账（attempt 落账与 run 状态推进），避免读写交错
      // 事件接线（不 await——虚拟进程生命周期由在途子进程事件维持，同 lite-cmd-node 的
      // npm run 嵌套口径）：上报链走真实 CLI 入口，虚拟 node 子进程 spawn atb.mjs
      // claim/report（cwd=root，dataDirFrom 向上解析板根），不经进程内 import 直驱生产内部接口
      const finish = () => {
        if (act.hang) { f_fHung.push(proc); return; }
        proc.emit('exit', act.code ?? 0, null);
        proc.emit('close', act.code ?? 0, null);
      };
      setTimeout(() => {
        try {
          if (act.thread !== false) proc.stdout.write(`{"type":"thread.started","thread_id":"th-${run ? run.seq : 0}-${run ? run.attempts.length : 0}"}\n`);
          if (act.stderr) proc.stderr.write(String(act.stderr));
          if (!act.report || !run) { finish(); return; }
          // ATB_DIR 短路（dataDirFrom 首选）：嵌套 CLI 不依赖 runtime cwd 的传递形态
          const childEnv = { ...(ctx?.env || {}), ATB_DIR: t_dataDirOf(root) };
          const claim = liteChildProcess.spawn('node', [f_ATB_CLI, 'claim', run.itemId, '--by', run.itemId], { cwd: root, env: childEnv });
          claim.on('error', (e) => { console.error(`worker(${name}) claim 失败：`, e.message); finish(); });
          claim.on('close', () => {
            try {
              // 报告文件按条目类型落位（BUG 在 data/bugs/，verifyCompletion 按类型解析条目目录）
              const itemDir = `${t_dataDirOf(root)}/data/${run.itemId.startsWith('BUG') ? 'bugs' : 'requirements'}/${run.itemId}`;
              liteFs.writeFileSync(`${itemDir}/test-report.md`, '报告正文\n');
              const report = liteChildProcess.spawn('node', [f_ATB_CLI, 'report', run.itemId, '--summary', '完成上报', '--by', run.itemId, '--run', run.runId], { cwd: root, env: childEnv });
              report.on('error', (e) => { console.error(`worker(${name}) report 失败：`, e.message); finish(); });
              report.on('close', finish);
            } catch (e) { console.error(`worker(${name}) 收尾异常：`, e.stack?.split('\n').slice(0, 3).join(' | ')); finish(); }
          });
        } catch (e) { console.error(`worker(${name}) 执行异常：`, e.stack?.split('\n').slice(0, 3).join(' | ')); finish(); }
      }, 30);
    },
  });
  liteFs.chmodSync(`/mock/bin/${name}`, 0o755);
  return name;
}


