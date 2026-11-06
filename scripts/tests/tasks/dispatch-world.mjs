// 派发用例共享世界：每用例独立项目根（schedulerFor 按根懒建——根独立即调度器实例独立，
// 用例间零级联）；worker 假 CLI 在命令边界执行，同进程内直接调 core.claim/report 等价于
// 原链真实 worker 的 atb claim/report 入口（微任务延迟对齐真实子进程事件时序——spawn 返回后
// 调度器才记录 attempt.startedAt，认领/上报必须晚于它）。
// 注册时机：register() 在测试文件模块体执行（先于 ensureServer 的 atb 动态导入）。
import { register } from 'node:module';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { claim, report } from '../../lib/core.mjs';

let hookInstalled = false;
const modules = ['scheduler', 'codex-adapter', 'codex-preflight'].map(name => new URL(`../../lib/${name}.mjs`, import.meta.url).href);
const child = 'data:text/javascript,' + encodeURIComponent(`import cp from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-child_process.mjs'))}; export const spawn = cp.spawn, spawnSync = cp.spawnSync, execFileSync = cp.execFileSync;`);
const timerPrepend = `import { liteProcess as process } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-process.mjs'))};\nimport { setTimeout, clearTimeout, setInterval, clearInterval, Date } from ${JSON.stringify(import.meta.resolve('litenvi-node/lite-timer.mjs'))};\n`;

// 进程级装配（幂等）：重绑调度/适配模块的子进程与进程面，并注入 lite-timer 遮蔽绑定——
// 用例不需要虚拟时钟时 lite-timer 处于透传态，行为与原生一致。
export function installDispatchHook() {
  if (hookInstalled) return;
  hookInstalled = true;
  register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(specifier, context, next) {
  if (specifier === 'node:child_process' && ${JSON.stringify(modules)}.includes(context.parentURL)) return { url: ${JSON.stringify(child)}, shortCircuit: true };
  return next(specifier, context);
}
export async function load(url, context, next) {
  const result = await next(url, context);
  if (${JSON.stringify(modules.slice(0, 2))}.includes(url)) return { ...result, source: ${JSON.stringify(timerPrepend)} + new TextDecoder().decode(typeof result.source === 'string' ? new TextEncoder().encode(result.source) : result.source) };
  return result;
}`), { parentURL: import.meta.url });
}

// ---------- 独立项目根世界 ----------

let rootSeq = 0;
export function newDispatchRoot() {
  rootSeq += 1;
  return `/mock/disp-${String(rootSeq).padStart(2, '0')}`;
}

// 板根（产品 dataDir 语义：含 data/ 与 runtime/ 的 agent-team-board 目录）
export const dataDirOf = (root) => `${root}/agent-team-board`;
export const runtimeOf = (root) => `${root}/agent-team-board/runtime`;
export const runsRootOf = (root) => `${runtimeOf(root)}/dispatch/runs`;

// 最小条目账本：listItems 只需 data/<类型>/<单号>/ 目录与 runtime/status/<单号>.json
export function seedLedgerItem(root, { id, type = 'requirement', title = '派发条目', status = 'planned', owner = null, createdAt = null }) {
  const dir = `${dataDirOf(root)}/data/${type === 'bug' ? 'bugs' : 'requirements'}/${id}`;
  liteFs.mkdirSync(dir, { recursive: true });
  liteFs.writeFileSync(`${dir}/README.md`, `# ${id} ${title}\n`);
  liteFs.mkdirSync(`${runtimeOf(root)}/status`, { recursive: true });
  const now = createdAt || '2026-10-01T08:00:00.000Z';
  liteFs.writeFileSync(`${runtimeOf(root)}/status/${id}.json`, JSON.stringify({
    id, type, title, status, parent: null, owner, createdAt: now, updatedAt: now,
    agentCompletedAt: null, lastReport: null, history: [], docs: {},
  }));
}

export function seedDispatchSettings(root, cliName, extra = {}) {
  liteFs.mkdirSync(`${runtimeOf(root)}/dispatch`, { recursive: true });
  liteFs.writeFileSync(`${runtimeOf(root)}/dispatch/settings.json`, JSON.stringify({
    version: 1,
    codex: { cliPath: `/mock/bin/${cliName}`, cliPathExplicit: true, enabled: false, allowNonGit: true, retries: 0, modelSelection: { mode: 'explicit', modelId: 'test-model', reasoningEffort: 'high' }, ...extra },
  }));
}

export function seedPolicies(root, items) {
  liteFs.mkdirSync(`${runtimeOf(root)}/dispatch`, { recursive: true });
  liteFs.writeFileSync(`${runtimeOf(root)}/dispatch/policies.json`, JSON.stringify({ version: 1, items }));
}

export function seedCrashRun(root, { runId, itemId, phase, threadId = null, attempts = null }) {
  const dir = `${runsRootOf(root)}/${runId}`;
  liteFs.mkdirSync(dir, { recursive: true });
  liteFs.writeFileSync(`${dir}/run.json`, JSON.stringify({
    version: 1, runId, seq: 1, batchId: null, itemId, projectRoot: root, executor: 'codex-exec',
    owner: null, phase, createdAt: '2026-10-01T08:00:00.000Z', updatedAt: '2026-10-01T08:00:00.000Z',
    startedAt: '2026-10-01T08:00:00.000Z', endedAt: null, lastEventAt: null, threadId,
    attempts: attempts || [], cancelRequested: false, timeoutMin: 60, retriesUsed: 0,
    result: null, recoveryNote: null, prompt: 'p', modelSnapshot: null, modelConfirmed: null, supersedes: null,
  }));
  liteFs.writeFileSync(`${dir}/events.jsonl`, '');
}

// ---------- worker 假 CLI ----------

const fHung = [];
export function releaseHangs() {
  for (const proc of fHung.splice(0)) { proc.emit('exit', 0, null); proc.emit('close', 0, null); }
}

const TERMINAL_PHASES = ['reported', 'blocked', 'interrupted', 'failed', 'cancelled'];
function fStartingRun(root) {
  try {
    const runsRoot = runsRootOf(root);
    const hits = [];
    for (const name of liteFs.readdirSync(runsRoot)) {
      // 只认 codex 派发 run（run- 前缀）；manual-<单号> 手工归因记录恒为非终态（reserved），
      // 不排除会因 seq 缺失扰乱排序、让 worker 认错在途 run
      if (!name.startsWith('run-')) continue;
      try {
        const run = JSON.parse(liteFs.readFileSync(`${runsRoot}/${name}/run.json`, 'utf8'));
        if (!TERMINAL_PHASES.includes(run.phase)) hits.push(run); // 在途（reserved/starting/running…）
      } catch (error) { void error; /* 半写记录跳过 */ }
    }
    return hits.sort((a, b) => b.seq - a.seq || (b.runId > a.runId ? 1 : -1))[0] || null;
  } catch { return null; }
}

// 行为决策入参：attemptNo 为 1 起的真实尝试序（spawnAttempt 以 attempts.length + 1 计）。
// act: { thread=true, report=false, code=0, stderr, hang=false }
export function defineWorker(name, root, decide) {
  mgr.t_defineUserCommand(name, {
    pkg_runSync(argv) {
      if (argv.includes('models')) return { status: 0, stdout: JSON.stringify({ models: [{ slug: 'test-model', supported_reasoning_levels: ['high'] }] }), stderr: '' };
      return { status: 0, stdout: 'codex exec --json --output-last-message --skip-git-repo-check\n', stderr: '' };
    },
    pkg_run(argv, ctx, proc) {
      const run = fStartingRun(root);
      // 派发为异步微任务：pkg_run 执行时调度器已完成本轮 attempt 记账——轮次判据用
      // 「当前 attempt 的 kind」（new/resume），与真实 worker 的语义一致
      const act = decide(run, run ? (run.attempts?.at(-1)?.kind || 'new') : 'new') || {};
      // 30ms 启动延迟拟真：真实子进程从拉起到产出事件/report 有异步时延——错开调度器在
      // spawnAttempt 收尾段的同步记账（attempt 落账与 run 状态推进），避免读写交错
      setTimeout(() => {
        try {
          if (act.thread !== false) proc.stdout.write(`{"type":"thread.started","thread_id":"th-${run ? run.seq : 0}-${run ? run.attempts.length : 0}"}\n`);
          if (act.stderr) proc.stderr.write(String(act.stderr));
          if (act.report) {
            claim(dataDirOf(root), run.itemId, run.itemId);
            // 报告文件按条目类型落位（BUG 在 data/bugs/，verifyCompletion 按类型解析条目目录）
            const itemDir = `${dataDirOf(root)}/data/${run.itemId.startsWith('BUG') ? 'bugs' : 'requirements'}/${run.itemId}`;
            liteFs.writeFileSync(`${itemDir}/test-report.md`, '报告正文\n');
            report(dataDirOf(root), run.itemId, { summary: '完成上报', by: run.itemId, run: { runId: run.runId } });
          }
        } catch (e) { console.error(`worker(${name}) 执行异常：`, e.stack?.split('\n').slice(0, 3).join(' | ')); }
        if (act.hang) { fHung.push(proc); return; }
        proc.emit('exit', act.code ?? 0, null);
        proc.emit('close', act.code ?? 0, null);
      }, 30);
    },
  });
  liteFs.chmodSync(`/mock/bin/${name}`, 0o755);
  return name;
}

export const catalogOnly = { pkg_runSync: () => ({ status: 1, stdout: '', stderr: 'unsupported' }) };
