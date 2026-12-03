// REQ-20261030-001 定时任务能力（任务模块「定时任务」页签的服务端执行面）：
// 任务 CRUD 与持久化（runtime/cron/tasks.json）、cron 到期判定与触发、执行账本
//（runtime/cron/runs.json：运行记录 / 延后留痕 / 错过跳过留痕 / 裁剪留痕）、空闲判定与
// 按小时延后（SPEC-07）、npm test 受控执行与失败用例重跑（SPEC-10）、预期红灯归属排除
//（SPEC-06）、失败自动提 Bug 与去重追加（SPEC-09）、人工终止（SPEC-08）、运行期间领取
// 互斥（atb claim 经 i_cronRunBlock 查询账本，跨进程可用）。
// REQ-20261127-001 变异测试：全量跑完后用昨日 0 点的集成分支基线核验当日合入的用例——
// 基线与合入范围按集成分支 reflog 的引用更新时刻归属（提交时间不作数），临时 worktree 检出
// 变更后逐文件复验；跑绿重跑上限与全量失败重跑一致（三轮全绿 = 稳定跑绿，自动提 Bug）。
// 环境边界（litenvi）：文件走 lite-fs 门面、子进程走 lite-child_process 门面，未 mock 时
// 透传原生；定时器与时钟一律使用裸 setTimeout / setInterval / clearInterval / Date 标识——
// UI 测试经 node:module register 钩子向本模块源码头部注入 lite-timer 遮蔽绑定（未注入或
// 未 t_mock 时与原生行为一致）。因此本文件不得从 node:timers 导入定时器，不得引用
// globalThis.Date / Date 构造以外的时钟源；模块加载零副作用（启动到期循环只经
// i_ensureCronLoop 显式触发）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { CronExpressionParser } from 'cron-parser';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_AtbError, i_createItem } from './core.mjs';
import { i_commitItemCreation, i_DEV_BRANCH } from './git-flow.mjs';
import { i_readHolds } from './hold-states.mjs';
import { i_readConfirms } from './confirm-states.mjs';
import { i_retryDeferredMergeBack } from './manual-closeout.mjs';

// 账本保留上限（SPEC-03，2026-11-25 人工确认）：runs 最近 50 条、deferrals 最近 100 条，
// 按项目计（每个项目各一个账本文件，文件内所有任务共用）；超限裁最旧、运行中的记录不裁。
const RUN_KEEP_LIMIT = 50;
const DEFERRAL_KEEP_LIMIT = 100;
const SKIPPED_KEEP_LIMIT = 100;
// 延后重试节奏（SPEC-07）：存在在途时按小时顺延，直到能启动为止。
const RETRY_DELAY_MS = 60 * 60 * 1000;
// 手工 /dev 认领在途的认领锁新鲜度阈值（REQ-20261201-011 MD-1）：与 core.mjs 的
// CLAIM_LOCK_STALE_MS、state-guard.mjs 同值（24 小时未续认即过期，过期锁可被接管）。
const MANUAL_CLAIM_LOCK_STALE_MS = 24 * 60 * 60 * 1000;
// 输出摘要与 lint 错误摘要的落账上限（防长输出撑爆账本文件）。
const OUTPUT_MAX_CHARS = 120_000;
const ERROR_MAX_CHARS = 400;
// 失败用例重跑（SPEC-10）：只重跑上一轮失败的用例，最多两轮。
const RERUN_MAX_ROUNDS = 2;
// 变异测试（REQ-20261127-001）：合入用例只认 scripts/tests/ 下的变更；跑绿复验上限与
// 全量失败重跑一致（首轮 + 最多两轮，三轮全绿才算稳定跑绿）。
const MUTATION_TEST_DIR = 'scripts/tests/';
const MUTATION_RERUN_MAX_ROUNDS = RERUN_MAX_ROUNDS;

// 进程内运行句柄：dataDir → { runId, child, aborted }。仅用于人工终止时定位并杀死在跑的
// 测试子进程与抑制迟到回调改写终态；运行事实以账本为准（跨进程读取不依赖本表）。
const f_ACTIVE = new Map();
// 到期循环句柄：projectRoot → interval 句柄。ensure 时先清旧再建新（测试进程内多次
// 装配世界时，旧句柄随旧时钟丢弃，重建保证当前世界的节奏生效）。
const f_LOOPS = new Map();

// ---------- 文件读写（原子写入：先写临时文件再改名，避免写一半损坏） ----------

function f_cronDir(dataDir) {
  return path.join(dataDir, 'runtime', 'cron'); // dataDir 口径为板根（agent-team-board），与 hold/confirm/dispatch 账本同域
}

function f_tasksFile(dataDir) {
  return path.join(f_cronDir(dataDir), 'tasks.json');
}

function f_runsFile(dataDir) {
  return path.join(f_cronDir(dataDir), 'runs.json');
}

function f_writeJsonAtomic(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

function f_readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null; // 缺失或损坏：由调用方按默认值处理，不覆盖既有文件（账本保真口径见 README SPEC-03 异常）
  }
}

// 内部：读取任务配置（缺失/损坏按空配置处理，不落盘覆盖）
function i_readTaskConfig(dataDir) {
  const j = f_readJson(f_tasksFile(dataDir));
  if (j && typeof j === 'object' && Array.isArray(j.tasks)) return { version: 1, tasks: j.tasks };
  return { version: 1, tasks: [] };
}

function f_saveTaskConfig(dataDir, cfg) {
  f_writeJsonAtomic(f_tasksFile(dataDir), cfg);
}

// 私有：读取执行账本（runs / deferrals / skipped / trimmed；缺失字段按空态补齐）
function f_readLedger(dataDir) {
  const j = f_readJson(f_runsFile(dataDir));
  return {
    version: 1,
    runs: j && Array.isArray(j.runs) ? j.runs : [],
    deferrals: j && Array.isArray(j.deferrals) ? j.deferrals : [],
    skipped: j && Array.isArray(j.skipped) ? j.skipped : [],
    trimmed: j && j.trimmed && typeof j.trimmed === 'object'
      ? { runs: Number(j.trimmed.runs) || 0, deferrals: Number(j.trimmed.deferrals) || 0, lastTrimmedAt: j.trimmed.lastTrimmedAt ?? null }
      : { runs: 0, deferrals: 0, lastTrimmedAt: null },
  };
}

function f_saveLedger(dataDir, ledger) {
  f_writeJsonAtomic(f_runsFile(dataDir), ledger);
}

// 私有：历史保留裁剪（追加后调用）；每次裁剪更新 trimmed 留痕与最近裁剪时间
function f_trimLedger(ledger) {
  if (!ledger.trimmed || typeof ledger.trimmed !== 'object') {
    ledger.trimmed = { runs: 0, deferrals: 0, lastTrimmedAt: null };
  }
  let trimmedAny = false;
  while (ledger.runs.length > RUN_KEEP_LIMIT) {
    const idx = ledger.runs.findIndex((r) => r && r.status !== 'running'); // 运行中的记录不被裁
    if (idx === -1) break;
    ledger.runs.splice(idx, 1);
    ledger.trimmed.runs += 1;
    trimmedAny = true;
  }
  while (ledger.deferrals.length > DEFERRAL_KEEP_LIMIT) {
    ledger.deferrals.shift();
    ledger.trimmed.deferrals += 1;
    trimmedAny = true;
  }
  while (ledger.skipped.length > SKIPPED_KEEP_LIMIT) ledger.skipped.shift();
  if (trimmedAny) ledger.trimmed.lastTrimmedAt = new Date().toISOString();
  return ledger;
}

// ---------- cron 解析（cron-parser，本地时区；SPEC-01） ----------

// 私有：校验 cron 表达式；非法抛 AtbError（提示以「cron 表达式无效」开头，UI 即时展示）
function f_validateCron(expr) {
  const s = String(expr ?? '').trim();
  if (!s) throw new i_AtbError('cron 表达式无效：表达式不能为空');
  try {
    CronExpressionParser.parse(s);
  } catch (e) {
    throw new i_AtbError(`cron 表达式无效：${String(e && e.message ? e.message : e).slice(0, 160)}`);
  }
  return s;
}

// 私有：最近一次（≤ nowMs、按分钟对齐）cron 触发时刻；解析失败返回 null
function f_latestCronMinute(expr, nowMs) {
  try {
    const interval = CronExpressionParser.parse(String(expr), { currentDate: new Date(nowMs + 1) });
    return interval.prev().getTime();
  } catch {
    return null;
  }
}

// ---------- 变异测试：时区与昨日窗口（REQ-20261127-001） ----------

// 私有：校验时区（Intl 支持的 IANA 名称）；空值返回 null（按服务器本地时区取日界）
function f_validateTimezone(tz) {
  const s = String(tz ?? '').trim();
  if (!s) return null;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: s });
  } catch {
    throw new i_AtbError(`时区无效：${s.slice(0, 60)}`);
  }
  return s;
}

// 私有：某 UTC 时刻在指定时区的年月日时分秒分量
function f_zonedParts(tz, ms) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  const map = {};
  for (const p of parts) map[p.type] = p.value;
  return map;
}

// 私有：时区里相对 now 所在日的第 dayOffset 天 0 点的 UTC 时刻（无时区按服务器本地时区）。
// 先按日历分量取 UTC 时刻，再用该时刻在时区的实际分量差校正两次（吸收固定偏移与夏令时切换）
function f_zonedDayStart(tz, nowMs, dayOffset) {
  if (!tz) {
    const now = new Date(nowMs);
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() + dayOffset).getTime();
  }
  const map = f_zonedParts(tz, nowMs);
  const target = Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day) + dayOffset);
  let guess = target;
  for (let i = 0; i < 2; i++) {
    const p = f_zonedParts(tz, guess);
    const wall = Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute), Number(p.second));
    if (wall === target) break;
    guess += target - wall;
  }
  return guess;
}

// 私有：变异窗口——任务时区的昨日 0 点（含）至今日 0 点（不含），以触发时刻所在日为准
function f_mutationWindow(task, triggerMs) {
  const tz = task.timezone || null;
  return {
    timezone: tz || '',
    startMs: f_zonedDayStart(tz, triggerMs, -1),
    endMs: f_zonedDayStart(tz, triggerMs, 0),
  };
}

// ---------- 任务 CRUD ----------

function f_taskView(task) {
  return {
    id: task.id,
    name: task.name,
    cron: task.cron,
    enabled: task.enabled !== false,
    timezone: task.timezone || '',
    createdAt: task.createdAt ?? null,
    updatedAt: task.updatedAt ?? null,
    lastHandledAt: task.lastHandledAt ?? null,
    pendingRetry: task.pendingRetry ?? null,
  };
}

// 内部：创建定时任务（名称与 cron 必填；非法整单拒绝、不落盘——SPEC-01 异常。
// timezone 可选：IANA 时区名，变异测试的昨日窗口按它取日界（REQ-20261127-001）；
// 缺省按看板服务所在机器的本地时区）
function i_createCronTask(dataDir, { name, cron, enabled = true, timezone = null }) {
  const title = String(name ?? '').trim();
  if (!title) throw new i_AtbError('任务名称不能为空');
  const expr = f_validateCron(cron);
  const tz = f_validateTimezone(timezone);
  const cfg = i_readTaskConfig(dataDir);
  const now = new Date().toISOString();
  const task = {
    id: `ct-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: title,
    cron: expr,
    enabled: enabled !== false,
    timezone: tz,
    createdAt: now,
    updatedAt: now,
    // 触发基线：创建/启用时刻所在分钟不回溯触发（SPEC-03）；重新启用时刷新（SPEC-07 不补跑）
    activatedAt: now,
    lastHandledAt: null,
  };
  cfg.tasks.push(task);
  f_saveTaskConfig(dataDir, cfg);
  return task;
}

// 内部：编辑 / 启停切换；以最后一次操作为准（重复保存不产生重复任务项）
function i_updateCronTask(dataDir, id, patch = {}) {
  const cfg = i_readTaskConfig(dataDir);
  const task = cfg.tasks.find((t) => t.id === id);
  if (!task) throw new i_AtbError(`定时任务不存在：${id}`);
  const now = new Date().toISOString();
  if (patch.name !== undefined) {
    const title = String(patch.name ?? '').trim();
    if (!title) throw new i_AtbError('任务名称不能为空');
    task.name = title;
  }
  if (patch.cron !== undefined) task.cron = f_validateCron(patch.cron);
  if (patch.timezone !== undefined) task.timezone = f_validateTimezone(patch.timezone);
  if (patch.enabled !== undefined) {
    const next = patch.enabled === true;
    if (next !== (task.enabled !== false)) {
      task.enabled = next;
      task.activatedAt = now; // 启用/停用即刷新触发基线：重新启用后从下一个 cron 触发点开始
      task.pendingRetry = null; // 延后期间关掉开关：待重试的触发取消（SPEC-07）
    }
  }
  task.updatedAt = now;
  f_saveTaskConfig(dataDir, cfg);
  return task;
}

// 内部：删除定时任务（删除需二次确认由界面承担，这里直接执行）
function i_deleteCronTask(dataDir, id) {
  const cfg = i_readTaskConfig(dataDir);
  const idx = cfg.tasks.findIndex((t) => t.id === id);
  if (idx === -1) throw new i_AtbError(`定时任务不存在：${id}`);
  cfg.tasks.splice(idx, 1);
  f_saveTaskConfig(dataDir, cfg);
  return { ok: true };
}

// 私有：运行记录的展示面（界面用例计数按重跑与排除折算：通过 = pass + 转通过；
// 失败 = fail − 转通过 − 排除；字段口径见 README SPEC-03 / SPEC-05）
// 私有：运行按触发时间倒序（账本内新旧记录并存：种子文件新在前、运行追加在尾，按时间统一排序）
function f_runsNewestFirst(runs) {
  return [...runs].sort((a, b) =>
    String(b?.triggerAt || b?.startedAt || '').localeCompare(String(a?.triggerAt || a?.startedAt || '')));
}

function f_runView(run) {
  if (!run) return null;
  const passedOnRerun = (run.rerun && Array.isArray(run.rerun.passedOnRerun)) ? run.rerun.passedOnRerun.length : 0;
  const rawPass = Number(run.test && run.test.pass) || 0;
  const rawFail = Number(run.test && run.test.fail) || 0;
  const excludedCount = Number(run.excludedCount) || 0;
  return {
    id: run.id,
    taskId: run.taskId,
    taskName: run.taskName || '',
    triggerAt: run.triggerAt ?? null,
    trigger: run.trigger ?? '',
    startedAt: run.startedAt ?? null,
    finishedAt: run.finishedAt ?? null,
    status: run.status,
    exitCode: run.exitCode ?? null,
    durationMs: run.durationMs ?? null,
    lintOk: run.lint ? run.lint.ok !== false : true,
    lintError: (run.lint && run.lint.error) || '',
    testRan: !!(run.test && run.test.ran),
    // 汇总行被截断时通过 / 失败总数未知（pass / fail 为 null）：界面不拿 0 冒充计数（BUG-20261201-003）
    countsUnknown: !!(run.test && run.test.ran && run.test.pass == null && run.test.fail == null),
    output: (run.test && run.test.output) || '',
    summary: run.summary || '',
    displayPass: rawPass + passedOnRerun,
    displayFail: Math.max(0, rawFail - passedOnRerun - excludedCount),
    excludedCount,
    keptFailures: (Array.isArray(run.failures) ? run.failures : []).filter((f) => f && !f.excluded).map((f) => f.name),
    bugIds: Array.isArray(run.bugIds) ? run.bugIds : [],
    rerunRounds: (run.rerun && Number.isFinite(Number(run.rerun.rounds))) ? Number(run.rerun.rounds) : 0,
    mutation: f_mutationView(run.mutation),
  };
}

// 内部：任务列表视图（含项目级运行中指示与最近一次运行展示面）
function i_cronTasksView(dataDir) {
  const cfg = i_readTaskConfig(dataDir);
  const ledger = f_readLedger(dataDir);
  const running = ledger.runs.find((r) => r && r.status === 'running') || null;
  const newestFirst = f_runsNewestFirst(ledger.runs);
  return {
    ok: true,
    running: running
      ? { runId: running.id, taskId: running.taskId, taskName: running.taskName || '', trigger: running.trigger ?? '', startedAt: running.startedAt ?? null }
      : null,
    tasks: cfg.tasks.map((t) => ({
      ...f_taskView(t),
      isRunning: !!(running && running.taskId === t.id),
      lastRun: f_runView(newestFirst.find((r) => r && r.taskId === t.id) || null),
    })),
  };
}

// 内部：全局聚合视图（跨项目只读；只列出配置了定时任务的项目，运行倒序、最近一次单列）
function i_cronGlobalView(projects) {
  return projects.map(({ root, dataDir, name }) => {
    try {
      const cfg = i_readTaskConfig(dataDir);
      if (!cfg.tasks.length) return { root, name, taskCount: 0 };
      const ledger = f_readLedger(dataDir);
      const runsNewestFirst = f_runsNewestFirst(ledger.runs);
      const latest = f_runView(runsNewestFirst[0] || null);
      // 最近一次到点被延后：延后记录晚于最近一次运行（或尚无运行）时先给一行说明
      const lastDefer = ledger.deferrals[ledger.deferrals.length - 1] || null;
      const deferNewer = lastDefer && (!latest || String(lastDefer.at || '') > String(latest.triggerAt || ''));
      return {
        root,
        name,
        taskCount: cfg.tasks.length,
        latest,
        history: runsNewestFirst.slice(1, RUN_KEEP_LIMIT).map((r) => f_runView(r)),
        defer: deferNewer
          ? { at: lastDefer.at, reason: lastDefer.reason || '', nextAttemptAt: lastDefer.nextAttemptAt ?? null }
          : null,
      };
    } catch (e) {
      return { root, name, error: String(e && e.message ? e.message : e).slice(0, 200) };
    }
  });
}

// ---------- 空闲判定（SPEC-07：三类在途任意一种存在即延后） ----------

// 私有：读 JSON 文件列表（目录缺失按空处理）
function f_readRunDirEntries(dir) {
  try {
    return fs.readdirSync(dir).map((name) => f_readJson(path.join(dir, name, 'run.json'))).filter(Boolean);
  } catch {
    return [];
  }
}

// 私有：认领锁是否新鲜（REQ-20261201-011 MD-1）：锁文件存在且 mtime 年龄未过 24 小时阈值。
// 与 core.mjs i_acquireLock 的过期接管、i_pruneLocks 的保留判定同口径（age < 阈值视为新鲜；
// 读失败按无锁处理——在途信号宁缺勿滥，不因单文件异常挡住定时任务）。
function f_claimLockFresh(dataDir, itemId) {
  if (!itemId) return false;
  let stat = null;
  try {
    stat = fs.statSync(path.join(dataDir, 'runtime', '.locks', `${itemId}.lock`));
  } catch {
    return false;
  }
  const ageMs = Date.now() - stat.mtimeMs;
  return Number.isFinite(ageMs) && ageMs < MANUAL_CLAIM_LOCK_STALE_MS;
}

// 私有：查找在途来源；返回 null（空闲）或 { itemId, reason }（原因写明在途来源，可读留痕）
function f_findCronBlocker(dataDir) {
  // 1) 在途的 AI 分析（完善）运行：已领取、未回执
  for (const r of f_readRunDirEntries(path.join(dataDir, 'runtime', 'refine', 'runs'))) {
    if (!['done', 'failed', 'skipped', 'interrupted'].includes(r.phase)) {
      return { itemId: r.itemId || null, reason: `${r.itemId || 'AI 分析'} AI 分析运行在途（run ${r.runId || ''}）` };
    }
  }
  // 2) 在途的 AI 开发运行：已领取、未回执。批量 / Codex 运行（executor 非 manual）按现状判定；
  //    批次终止时剩余条目的 skipped（出局）与完成本轮开发交回分析的 returned 也是终态
  //    记录，不再占用执行（BUG-20261130-004）
  //    REQ-20261201-011 MD-1：manual-<ID> 归因记录不再一律跳过——executor 为 manual 且 phase
  //    为 reserved 的记录与新鲜认领锁同时在场即「手工 AI 开发在途（/dev 认领中）」，排在非
  //    manual 检查之后（批量 / Codex 运行在途优先按现状原因留痕）；只有记录没有锁（已收尾 /
  //    已交回 / 中断残留过期）不算在途，判定只读文件、不改状态。
  const manualReserved = [];
  for (const r of f_readRunDirEntries(path.join(dataDir, 'runtime', 'dispatch', 'runs'))) {
    if (r.executor === 'manual') {
      if (r.phase === 'reserved' && r.itemId) manualReserved.push(r);
      continue;
    }
    if (!['reported', 'blocked', 'failed', 'interrupted', 'skipped', 'returned'].includes(r.phase)) {
      return { itemId: r.itemId || null, reason: `${r.itemId || 'AI 开发'} AI 开发运行在途（run ${r.runId || ''}）` };
    }
  }
  for (const r of manualReserved) {
    if (f_claimLockFresh(dataDir, r.itemId)) {
      return { itemId: r.itemId, reason: `${r.itemId} 手工 AI 开发在途（/dev 认领中）` };
    }
  }
  // 3) 等待人工决策（holds holding）与等待人工确认（confirms waiting）的条目
  let holds = { items: {} };
  try { holds = i_readHolds(dataDir); } catch { holds = { items: {} }; }
  for (const rec of Object.values(holds.items || {})) {
    if (rec && rec.state === 'holding') {
      return { itemId: rec.itemId || null, reason: `${rec.itemId || '条目'} 等待人工决策` };
    }
  }
  let confirms = { items: {} };
  try { confirms = i_readConfirms(dataDir); } catch { confirms = { items: {} }; }
  for (const rec of Object.values(confirms.items || {})) {
    if (rec && rec.state === 'waiting') {
      return { itemId: rec.itemId || null, reason: `${rec.itemId || '条目'} 等待人工确认` };
    }
  }
  return null;
}

// 内部：运行中的定时测试（claim 互斥查询口；只读账本，不依赖本进程内存态）
function i_cronRunBlock(dataDir) {
  const ledger = f_readLedger(dataDir);
  const running = (ledger.runs || []).find((r) => r && r.status === 'running');
  return running ? { runId: running.id, taskName: running.taskName || '', startedAt: running.startedAt || '' } : null;
}

// ---------- 空闲补做延后的合回（REQ-20261201-011 MD-4） ----------
// 手工开发在定时测试运行中收口时，合回被延后并把待补做标记落在 manual 运行记录
//（mergeBackDeferred）。定时测试结束后的空闲检查在这里补做：f_tickProject 每次到期判定前、
// 看板轮询经 i_cronIdleCatchUp，都先确认无运行中的定时测试再补做，两边不与定时运行重叠。

// 延后合回扫描缓存：manual 运行目录可能积累较多记录，键为「runs 目录 mtime + 全部 run.json
// 最大 mtime」——延后标记的写入 / 清除都改写既有 run.json，键必然变化，未变化时复用上次
// 扫描结果（读目录与 stat 探测，不重复读账本内容）。
let f_deferredScanCache = null;
// 补做在途守卫：同一 dataDir + 条目的补做不并发重入（到期检查与看板轮询两个触发点共用）。
const f_CATCHUP_INFLIGHT = new Set();

// 私有：扫描待补做的延后合回（manual 运行记录 phase='reported' 且带 mergeBackDeferred 的条目）
function f_scanDeferredMergeBacks(dataDir) {
  const runsDir = path.join(dataDir, 'runtime', 'dispatch', 'runs');
  let dirMtimeMs = 0;
  let names = [];
  try {
    dirMtimeMs = fs.statSync(runsDir).mtimeMs;
    names = fs.readdirSync(runsDir);
  } catch {
    return []; // 无运行账本目录：没有延后合回
  }
  let recordsMtimeMs = 0;
  for (const name of names) {
    try {
      recordsMtimeMs = Math.max(recordsMtimeMs, fs.statSync(path.join(runsDir, name, 'run.json')).mtimeMs);
    } catch {
      recordsMtimeMs = Number.MAX_SAFE_INTEGER; // 目录项探测异常：本 tick 禁用缓存，直接重扫
    }
  }
  const key = `${dataDir}:${dirMtimeMs}:${recordsMtimeMs}`;
  if (f_deferredScanCache && f_deferredScanCache.key === key) return f_deferredScanCache.items;
  const items = [];
  for (const name of names) {
    const rec = f_readJson(path.join(runsDir, name, 'run.json'));
    if (rec && rec.executor === 'manual' && rec.phase === 'reported' && rec.mergeBackDeferred && rec.itemId) {
      items.push({ itemId: rec.itemId });
    }
  }
  f_deferredScanCache = { key, items };
  return items;
}

// 私有：对全部待补做条目执行补做（不抛错：单条失败留痕后继续其余条目，下个空闲检查点重试）
function f_catchUpMergeBacks({ projectRoot, dataDir }) {
  for (const entry of f_scanDeferredMergeBacks(dataDir)) {
    const guardKey = `${dataDir}|${entry.itemId}`;
    if (f_CATCHUP_INFLIGHT.has(guardKey)) continue;
    f_CATCHUP_INFLIGHT.add(guardKey);
    try {
      i_retryDeferredMergeBack({ dataDir, projectRoot, itemId: entry.itemId });
    } catch (e) {
      console.warn(`延后合回补做失败（${entry.itemId}，下个空闲检查点重试）：`, e && e.message ? e.message : e);
    } finally {
      f_CATCHUP_INFLIGHT.delete(guardKey);
    }
  }
}

// 内部：空闲补做入口（到期检查与看板轮询共用；只读判定，不抛错）。定时测试运行中不做补做
//（MD-4 口径：合回避让运行），返回 { ok: false, running: true }；空闲时补做并返回 { ok: true }。
function i_cronIdleCatchUp({ projectRoot, dataDir }) {
  const ledger = f_readLedger(dataDir);
  if ((ledger.runs || []).some((r) => r && r.status === 'running')) {
    return { ok: false, running: true };
  }
  f_catchUpMergeBacks({ projectRoot, dataDir });
  return { ok: true, running: false };
}

// ---------- TAP 解析与归属（SPEC-06） ----------

// 内部：包内协作（定时全量测试与发布前 main 全量测试共用）——解析 TAP 输出中的失败用例
//（名称 / 所在文件 / 错误信息；取 not ok 块的 YAML 面）。REQ-20261201-009：除断言现场里的
// message: / at: 之外，兼容 node --test 失败块的 location:（'./文件:行:列'）与 error: 字段——
// 先出现的字段优先，定时任务既有输出形态的解析结果不变。
export function i_parseTapFailures(text) {
  const lines = String(text || '').split('\n');
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^not ok\s+\d*\s*-?\s*(.*)$/);
    if (!m) continue;
    const name = m[1].trim();
    let message = '';
    let file = '';
    for (let j = i + 1; j < Math.min(lines.length, i + 40); j++) {
      const line = lines[j];
      if (/^(ok|not ok|#)\b/.test(line)) break; // 下一条断言 / 汇总段：本条结束
      if (line.trim() === '...') break;
      if (line.trim() === '---') continue;
      const mm = line.match(/^\s+message:\s*(.*)$/);
      if (mm && !message) message = f_stripQuotes(mm[1].trim());
      const em = line.match(/^\s+error:\s*(.*)$/);
      if (em && !message) message = f_stripQuotes(em[1].trim());
      const am = line.match(/^\s+at:[^(]*\(([^)]+)\)/);
      if (am && !file) file = am[1].replace(/:\d+(?::\d+)?$/, '').trim();
      const lm = line.match(/^\s+location:\s*(.*)$/);
      if (lm && !file) file = f_stripQuotes(lm[1].trim()).replace(/:\d+(?::\d+)?$/, '').replace(/^\.\//, '').trim();
    }
    out.push({ name, file, message, itemId: null, itemStatus: null, excluded: false, excludeReason: '', rerunRounds: 0 });
  }
  return out;
}

function f_stripQuotes(s) {
  const t = String(s || '');
  if ((t.startsWith("'") && t.endsWith("'")) || (t.startsWith('"') && t.endsWith('"'))) return t.slice(1, -1);
  return t;
}

// 私有：读全部条目状态（id + status；归属判定与预期红灯排除用）
function f_listItemStates(dataDir) {
  try {
    return fs.readdirSync(path.join(dataDir, 'runtime', 'status'))
      .map((name) => f_readJson(path.join(dataDir, 'runtime', 'status', name)))
      .filter((s) => s && s.id)
      .map((s) => ({ id: s.id, status: s.status, type: s.type || 'requirement' }));
  } catch {
    return [];
  }
}

// 私有：test-cases.md 里 code-ref-js 引用块的「方法名 → 条目」索引（文件名无单号时的第二路归属）
// 与「登记路径 → 条目」索引（文件名无单号、用例名≠方法名时的第三路归属，BUG-20261202-015
// EXPECT-02：引入来源写用例登记所属条目，不得在可归因时写「未定位」）。
function f_buildTestMethodIndex(dataDir, items) {
  const index = new Map();
  const pathIndex = new Map();
  for (const it of items) {
    const dir = path.join(dataDir, 'data', it.type === 'bug' ? 'bugs' : 'requirements', it.id);
    let text = '';
    try { text = fs.readFileSync(path.join(dir, 'test-cases.md'), 'utf8'); } catch { continue; }
    const blocks = text.matchAll(/```code-ref-js\s*([\s\S]*?)```/g);
    for (const block of blocks) {
      try {
        const ref = JSON.parse(block[1]);
        const method = String(ref && ref.method || '').trim();
        if (method) {
          if (!index.has(method)) index.set(method, []);
          if (!index.get(method).some((x) => x.id === it.id)) index.get(method).push(it);
        }
        const refPath = String(ref && ref.path || '').trim().replace(/^\.\//, '');
        if (refPath) {
          if (!pathIndex.has(refPath)) pathIndex.set(refPath, []);
          if (!pathIndex.get(refPath).some((x) => x.id === it.id)) pathIndex.get(refPath).push(it);
        }
      } catch { continue; } // 引用块残缺：跳过该块，不据此归属（显式预期失败，不影响其余引用）
    }
  }
  return { index, pathIndex };
}

// 私有：失败用例归属判定（SPEC-06）：文件名单号 → test-cases 方法名 → 登记路径 → 无法归属。
// 待接受（submitted）/ 已接受（accepted）/ 已计划（planned）的失败是预期红灯 → 排除；
// 多条目登记时任一不属于三态 → 照常展示；无法归属 → 不排除。
function f_attributeFailure(failure, items, methodIndex) {
  const PENDING_STATES = ['submitted', 'accepted', 'planned'];
  const STATUS_LABEL = { submitted: '待接受', accepted: '已接受', planned: '已计划', 'in-progress': '开发中' };
  const base = String(failure.file || '').split('/').pop().toLowerCase();
  let matched = [];
  if (base) {
    const hit = items.find((it) => it.id && base.includes(String(it.id).toLowerCase()));
    if (hit) matched = [hit];
  }
  if (!matched.length) {
    const byMethod = methodIndex.index.get(failure.name);
    if (byMethod && byMethod.length) matched = byMethod;
  }
  if (!matched.length) {
    const relFile = String(failure.file || '').replace(/^\.\//, '');
    const byPath = methodIndex.pathIndex.get(relFile);
    if (byPath && byPath.length) matched = byPath;
  }
  if (!matched.length) {
    failure.itemId = null;
    failure.itemStatus = null;
    failure.excluded = false;
    failure.excludeReason = '';
    return failure;
  }
  const allPending = matched.every((it) => PENDING_STATES.includes(it.status));
  if (allPending) {
    const it = matched[0];
    failure.itemId = it.id;
    failure.itemStatus = it.status;
    failure.excluded = true;
    failure.excludeReason = `归属条目${STATUS_LABEL[it.status] || it.status}，预期红灯（尚未开发）`;
  } else {
    failure.itemId = matched[0].id;
    failure.itemStatus = matched[0].status;
    failure.excluded = false;
    failure.excludeReason = '';
  }
  return failure;
}

// ---------- 失败重跑（SPEC-10：只重跑上一轮失败的用例，最多两轮） ----------

function f_escapeRegex(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 私有：执行一轮重跑（node --test --test-name-pattern <转义正则> <失败文件绝对路径>；
// 参数以数组传递、不经 shell 拼接）。返回 { code, output }；执行失败返回 null。
async function f_runNodeTest({ projectRoot, pattern, file, handle }) {
  let child;
  try {
    child = liteChildProcess.spawn('node', ['--test', '--test-name-pattern', pattern, file], { cwd: projectRoot });
  } catch {
    return null;
  }
  handle.child = child;
  let out = '';
  child.stdout?.on('data', (c) => { out += c; });
  child.stderr?.on('data', (c) => { out += c; });
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    child.on('error', () => done(null));
    child.on('close', (code) => done({ code, output: String(out).slice(0, OUTPUT_MAX_CHARS) }));
  });
}

// 私有：对保留失败执行最多两轮重跑；就地修改 failures（转通过者移除）并返回重跑记录
async function f_rerunFailures({ projectRoot, failures, handle }) {
  const passedOnRerun = [];
  const notes = [];
  let rounds = 0;
  for (const f of failures) f.firstMessage = f.message; // 首轮现场（SPEC-03 passedOnRerun.firstMessage）
  while (rounds < RERUN_MAX_ROUNDS && failures.length) {
    rounds += 1;
    const byFile = new Map();
    for (const f of failures) {
      if (!byFile.has(f.file)) byFile.set(f.file, []);
      byFile.get(f.file).push(f);
    }
    const stillFailed = [];
    const passed = [];
    let missingResults = false;
    for (const [file, group] of byFile) {
      const pattern = group.map((f) => `^${f_escapeRegex(f.name)}$`).join('|');
      const res = await f_runNodeTest({ projectRoot, pattern, file, handle });
      if (handle.aborted) return null;
      const reportedFailures = i_parseTapFailures(res?.output);
      const reportedPasses = new Set(Array.from(
        (res?.output || '').matchAll(/^ok\s+\d+\s+-\s+(.+)$/gm),
        (match) => match[1].trim(),
      ));
      for (const f of group) {
        const reportedFailure = reportedFailures.find((result) => result.name === f.name);
        if (!reportedFailure && reportedPasses.has(f.name)) {
          passed.push(f);
          continue;
        }
        if (!reportedFailure) missingResults = true;
        if (reportedFailure?.message) f.message = reportedFailure.message;
        f.rerunRounds = rounds;
        stillFailed.push(f);
      }
    }
    if (missingResults) notes.push(`第 ${rounds} 轮重跑未取得结果：相关用例按仍失败处理`);
    for (const f of passed) {
      passedOnRerun.push({ name: f.name, file: f.file, firstMessage: f.firstMessage || f.message, round: rounds });
    }
    failures.length = 0;
    failures.push(...stillFailed); // 已通过的本轮不再进入下一轮
  }
  return { rounds, passedOnRerun, output: notes.join('；').slice(0, ERROR_MAX_CHARS) };
}

// ---------- 自动提 Bug（SPEC-09：待接受 + 创建留痕提交 + 同用例去重追加） ----------

const f_AUTO_BUG_MARKER = '- 来源：定时任务自动登记（REQ-20261030-001）';
// 输出截断类自动 Bug 的去重识别键（BUG-20261201-003）：README 含此行即同一现场，再次截断时追加
const f_TRUNCATED_BUG_KEY = '- 输出截断：';

// 私有：读条目目录 README
function f_readItemReadme(dataDir, type, id) {
  try {
    return fs.readFileSync(path.join(dataDir, 'data', type === 'bug' ? 'bugs' : 'requirements', id, 'README.md'), 'utf8');
  } catch {
    return '';
  }
}

// 私有：找可承接追加的自动 Bug（未 done 且 README 含自动登记标记与同一失败现场标识）
function f_findOpenAutoBug(dataDir, { failures, lintError, truncated }) {
  let states = [];
  try {
    states = fs.readdirSync(path.join(dataDir, 'runtime', 'status'))
      .map((name) => f_readJson(path.join(dataDir, 'runtime', 'status', name)))
      .filter((s) => s && s.id && String(s.id).startsWith('BUG-'));
  } catch {
    return null;
  }
  for (const st of states) {
    if (st.status === 'done') continue;
    const readme = f_readItemReadme(dataDir, 'bug', st.id);
    if (!readme.includes(f_AUTO_BUG_MARKER)) continue;
    if (truncated) {
      if (readme.includes(f_TRUNCATED_BUG_KEY)) return st;
      continue;
    }
    if (lintError) {
      if (readme.includes('测试未运行')) return st;
      continue;
    }
    if ((failures || []).some((f) => f.name && readme.includes(f.name))) return st;
  }
  return null;
}

// 私有：向既有自动 Bug 追加一条失败记录（新失败记录追加到尚未完成的 Bug 上）
function f_appendBugRecord(dataDir, bugId, lines) {
  const file = path.join(dataDir, 'data', 'bugs', bugId, 'README.md');
  const cur = f_readItemReadme(dataDir, 'bug', bugId);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${cur.replace(/\n*$/, '\n')}\n${lines.join('\n')}\n`);
}

// 私有：为保留失败 / lint 失败 / 输出截断创建（或追加）自动 Bug；失败路径如实返回原因，不抛错
// truncated：输出被截断且看不到任何用例结果时的说明文字（BUG-20261201-003）——这时既不是测试失败
// 也不是 lint 失败，Bug 正文只陈述「被截断、无法判断」，不写「测试未运行」，不拿报错片段当 lint 原因
function f_ensureAutoBug({ dataDir, projectRoot, task, run, failures, lintError, truncated }) {
  try {
    const existing = f_findOpenAutoBug(dataDir, { failures, lintError, truncated });
    if (existing) {
      const lines = [
        `## 追加失败记录 ${new Date().toISOString()}`,
        '',
        `- 运行：${run.id} · 触发 ${run.triggerAt} · 结果摘要：${run.summary || ''}`,
        ...(truncated ? [`${f_TRUNCATED_BUG_KEY}${truncated}`] : []),
        ...(lintError ? [`- lint 错误原因：${lintError}`, '- 测试未运行：lint（npm test 前置检查）失败，测试阶段没有执行'] : []),
        ...(failures || []).map((f) => `- 失败用例：${f.name}\n- 所在测试文件：${f.file}\n- 错误信息：${f.message}`),
      ];
      f_appendBugRecord(dataDir, existing.id, lines);
      return { bugIds: [existing.id], error: null };
    }
    const title = truncated
      ? `定时测试输出过长被截断，无法判断结果（${task.name}）`
      : lintError
        ? `定时测试 lint 失败（${task.name}）`
        : `定时测试失败：${String(failures[0].name).slice(0, 80)}${failures.length > 1 ? ` 等 ${failures.length} 条用例` : ''}`;
    const shortTitle = [...title].length > 120 ? [...title].slice(0, 119).join('') + '…' : title;
    const runLine = `- 当次运行：${run.id} · 触发 ${run.triggerAt} · 退出码 ${run.exitCode ?? '无'} · 耗时 ${run.durationMs ?? 0}ms\n- 结果摘要：${run.summary || ''}`;
    const description = truncated
      ? [
        f_AUTO_BUG_MARKER, // 去重识别标记：再次截断时追加到本 Bug（f_findOpenAutoBug 判据）
        `看板定时任务「${task.name}」在 ${run.triggerAt} 触发的全量检查退出码 ${run.exitCode ?? '无'}，输出超过保存上限被截断，由看板自动登记。`,
        '',
        `${f_TRUNCATED_BUG_KEY}${truncated}`,
        '- 这不是「测试失败」，也不能断定是「lint 失败」：保存范围内没有任何用例结果，lint 与测试是否执行都无法判断。本次运行按失败处理。',
        '- 处理建议：在项目里手动跑一次 npm test 看完整输出；输出过长通常是因为报错太多，可以先修掉已知的失败用例再重试。',
        runLine,
        '',
        '引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。',
      ].join('\n')
      : lintError
      ? [
        f_AUTO_BUG_MARKER, // 去重识别标记：同用例再次失败时追加到本 Bug（f_findOpenAutoBug 判据）
        `看板定时任务「${task.name}」在 ${run.triggerAt} 触发的全量检查未通过，由看板自动登记。`,
        '',
        `- lint 错误原因：${lintError}`,
        '- 测试未运行：lint（npm test 前置检查）失败，测试阶段没有执行，不能视为全部通过。',
        runLine,
        '',
        '引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。',
      ].join('\n')
      : [
        f_AUTO_BUG_MARKER, // 去重识别标记：同用例再次失败时追加到本 Bug（f_findOpenAutoBug 判据）
        `看板定时任务「${task.name}」在 ${run.triggerAt} 触发的全量测试有未被排除的失败用例，由看板自动登记。`,
        '',
        ...(failures || []).flatMap((f) => [`- 失败用例：${f.name}`, `- 所在测试文件：${f.file}`, `- 错误信息：${f.message}`]),
        runLine,
        '',
        '引入来源：未定位（定时全量测试发现，排查过程见当次运行记录）。',
      ].join('\n');
    const st = i_createItem(dataDir, { type: 'bug', title: shortTitle, description, by: 'cron' });
    i_commitItemCreation({
      projectRoot,
      itemId: st.id,
      itemDir: path.join(dataDir, 'data', 'bugs', st.id),
    });
    return { bugIds: [st.id], error: null };
  } catch (e) {
    // 提 Bug 失败：运行账本如实记录原因（SPEC-09 异常），运行结果本身不改判
    return { bugIds: [], error: String(e && e.message ? e.message : e).slice(0, 200) };
  }
}

// ---------- 发布前 main 全量测试自动提 Bug（REQ-20261201-009 SPEC-04 / 04-1 / 07） ----------

// 去重识别标记：README 含此行即发布前 main 全量测试自动登记的 Bug（与定时任务的标记互不混用）
const f_MAIN_TEST_BUG_MARKER = '- 来源：发布前 main 全量测试自动登记（REQ-20261201-009）';
// 去重键：同一版本的失败记录都追加到同一条尚未完成的 Bug 上（按版本号，不按失败用例）
const f_MAIN_TEST_VERSION_KEY = '- 版本：';

// 私有：一次失败的清单行（新建正文与追加记录共用同一写法，页面与正文口径一致）
function f_mainTestFailureLines({ failures, timeout }) {
  if (timeout) return ['- 测试超时未完成：全量测试超过时限被终止，没有拿到用例结果'];
  return (failures || []).flatMap((f) => [`- 失败用例：${f.name}`, `- 所在测试文件：${f.file || '（未提供）'}`, `- 错误信息：${f.message || '（未提供）'}`]);
}

// 内部：包内协作（build-publish 发布流程调用）——为发布前 main 全量测试失败创建或追加自动 Bug。
// 同版本已有未完成（非 done）的此类 Bug 时只追加一条失败记录，否则新建待接受的 Bug 并留痕提交；
// 失败路径如实返回原因，不抛错（发布运行仍按失败收尾，不因提 Bug 失败改判）。
export function i_ensureMainTestBug({ dataDir, projectRoot, version, runId, failures = [], timeout = false }) {
  try {
    const versionKey = `${f_MAIN_TEST_VERSION_KEY}v${version}`;
    const existing = f_listItemStates(dataDir)
      .filter((st) => st.type === 'bug' && st.status !== 'done')
      .find((st) => {
        const readme = f_readItemReadme(dataDir, 'bug', st.id);
        return readme.includes(f_MAIN_TEST_BUG_MARKER) && readme.includes(versionKey);
      });
    const lines = f_mainTestFailureLines({ failures, timeout });
    if (existing) {
      f_appendBugRecord(dataDir, existing.id, [
        `## 追加失败记录 ${new Date().toISOString()}`,
        '',
        `- 发布运行：${runId}`,
        ...lines,
      ]);
      return { bugIds: [existing.id], error: null };
    }
    const title = timeout
      ? `发布前 main 全量测试失败（v${version}，测试超时）`
      : `发布前 main 全量测试失败（v${version}，${failures.length} 个用例）`;
    const description = [
      f_MAIN_TEST_BUG_MARKER, // 去重识别标记：同版本再次失败时追加到本 Bug
      versionKey,
      `发布版本 v${version} 前在本地 main 的隔离工作树里跑全量测试未通过，由看板自动登记；发布已停止，版本保持未发布。`,
      '',
      ...lines,
      '',
      `- 发布运行：${runId}`,
      '',
      '引入来源：未定位（发布前 main 全量测试发现，排查过程见发布运行记录）。',
    ].join('\n');
    const st = i_createItem(dataDir, { type: 'bug', title, description, by: 'cron' });
    i_commitItemCreation({
      projectRoot,
      itemId: st.id,
      itemDir: path.join(dataDir, 'data', 'bugs', st.id),
    });
    return { bugIds: [st.id], error: null };
  } catch (e) {
    return { bugIds: [], error: String(e && e.message ? e.message : e).slice(0, 200) };
  }
}

// ---------- 变异测试（REQ-20261127-001：昨日 0 点基线核验当日合入用例） ----------

const f_MUTATION_BUG_MARKER = '- 来源：定时任务变异测试自动登记（REQ-20261127-001）';

// 私有：执行一条 Git 命令（异步 spawn，参数数组不经 shell 拼接；spawn 失败回 null 由调用方落因）
async function f_runGitCommand({ args, cwd, handle }) {
  let child;
  try {
    child = liteChildProcess.spawn('git', args, { cwd });
  } catch {
    return null;
  }
  handle.child = child;
  let stdout = '';
  let stderr = '';
  child.stdout?.on('data', (c) => { stdout += c; });
  child.stderr?.on('data', (c) => { stderr += c; });
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    child.on('error', () => done(null));
    child.on('close', (code) => done({ code, stdout: String(stdout), stderr: String(stderr) }));
  });
}

// 私有：在变异工作区跑一个测试文件（node --test <相对路径>，cwd 为工作区；返回 { code, output }）
async function f_runMutationTest({ cwd, file, handle }) {
  let child;
  try {
    child = liteChildProcess.spawn('node', ['--test', file], { cwd });
  } catch {
    return null;
  }
  handle.child = child;
  let out = '';
  child.stdout?.on('data', (c) => { out += c; });
  child.stderr?.on('data', (c) => { out += c; });
  return new Promise((resolve) => {
    let settled = false;
    const done = (v) => { if (!settled) { settled = true; resolve(v); } };
    child.on('error', () => done(null));
    child.on('close', (code) => done({ code, output: String(out).slice(0, OUTPUT_MAX_CHARS) }));
  });
}

// 私有：取 stderr / 文本的第一行非空内容（留因用）
function f_firstLine(text) {
  const line = String(text || '').split('\n').map((l) => l.trim()).find(Boolean);
  return (line || '').slice(0, 160);
}

// 私有：按用例名切分测试源码为用例块——从 test(/it( 起点到下一用例起点或文件尾，剥纯注释行
// 与首尾空白后按名收拢；供基线/窗口版本逐用例比对（BUG-20261202-008 用例级归因）。同名用例
// 取最后一次出现（node --test 同名用例本就按名区分不了，比对口径与 TAP 对齐）。
function f_splitTestCaseBlocks(text) {
  const source = String(text || '');
  const starts = [];
  const re = /\b(?:test|it)\s*\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
  let m;
  while ((m = re.exec(source)) !== null) starts.push({ index: m.index, name: f_stripQuotes(m[2]) });
  const blocks = new Map();
  for (let i = 0; i < starts.length; i++) {
    const seg = source.slice(starts[i].index, i + 1 < starts.length ? starts[i + 1].index : source.length);
    const body = seg.split('\n').filter((l) => !/^\s*(?:\/\/|\/\*|\*)/.test(l)).join('\n').trim();
    blocks.set(starts[i].name, body);
  }
  return blocks;
}

// 私有：提取用例块内的断言表达式签名——逐个抓取 assert.xxx(...) / expect(...)（一层括号配平，
// 覆盖单行用例与多行块）按出现顺序拼接。用例级比对只看断言：装配迁移（helper 异步化、加
// import、用例体 await）不改断言表达式，不该把存量用例误判为「断言变更」（BUG-20261202-012
// EXPECT-01）。
function f_caseAssertionSignature(blockBody) {
  const matches = String(blockBody || '').match(/(?:assert\.\w+|expect)\s*\((?:[^()]|\([^()]*\))*\)/g);
  return matches ? matches.map((m) => m.trim()).join('\n') : '';
}

// 私有：窗口内用例级核验范围——新增用例 + 断言有变更的用例（按断言表达式签名比对，
// BUG-20261202-012）；基线与窗口断言逐字一致的存量用例不在范围内（含被搬移波及、仅装配迁移的，
// BUG-20261202-008 EXPECT-01/02）。「新增」指基线全仓别处也没有同断言的用例：基线其他文件
// 已有同名同断言（断言零变更的纯搬迁/搬家）不构成新增核验对象（BUG-20261202-014 EXPECT-01；
// baselineCaseIndex 取不到/为空时退回仅按本文件比对，宁误报不漏报）。断言签名取不到（块内
// 识别不出断言）时回退整块比对（宁误报不漏报）；取不到基线内容（窗口内新建的文件）时
// 范围 = 全部用例。
function f_mutationCaseScope(baselineText, windowText, baselineCaseIndex) {
  const base = f_splitTestCaseBlocks(baselineText);
  const win = f_splitTestCaseBlocks(windowText);
  const scope = [];
  for (const [name, body] of win) {
    if (!base.has(name)) {
      const sig = f_caseAssertionSignature(body);
      const knownSigs = baselineCaseIndex && sig && baselineCaseIndex.get(name);
      if (!(knownSigs && knownSigs.has(sig))) scope.push(name);
      continue;
    }
    const baseBody = base.get(name);
    if (baseBody === body) continue; // 整块一致：存量用例未动
    const baseSig = f_caseAssertionSignature(baseBody);
    const winSig = f_caseAssertionSignature(body);
    if (!baseSig || !winSig || baseSig !== winSig) scope.push(name);
  }
  return scope;
}

// 私有：解析变异用例的 TAP 输出——ok 行为用例名；not ok 行按 YAML 的 code 字段区分
// 断言失败（ERR_ASSERTION）与非断言错误（加载失败、超时等执行错误，非断言错误归未核验）
function f_parseMutationTap(text) {
  const lines = String(text || '').split('\n');
  const okNames = [];
  const assertFails = [];
  const otherFails = [];
  // BUG-20261202-036：ok 与 not ok 合并后的用例出现顺序（同名序据此计数）
  const ordered = [];
  for (let i = 0; i < lines.length; i++) {
    const ok = lines[i].match(/^ok\s+\d+\s+-\s+(.+)$/);
    if (ok) {
      okNames.push(f_stripQuotes(ok[1].trim()));
      ordered.push(okNames.at(-1));
      continue;
    }
    const bad = lines[i].match(/^not ok\s+\d*\s*-?\s*(.*)$/);
    if (!bad) continue;
    const name = f_stripQuotes(bad[1].trim());
    ordered.push(name);
    let code = '';
    for (let j = i + 1; j < Math.min(lines.length, i + 40); j++) {
      if (/^(ok|not ok|#)\b/.test(lines[j]) || lines[j].trim() === '...') break;
      const cm = lines[j].match(/^\s+code:\s*(.*)$/);
      if (cm && !code) code = f_stripQuotes(cm[1].trim());
    }
    (code === 'ERR_ASSERTION' ? assertFails : otherFails).push({ name, code });
  }
  const ran = okNames.length + assertFails.length + otherFails.length > 0;
  return { ran, okNames, assertFails, otherFails, ordered };
}

// 私有：解析 reflog 行「<hash>|<ref>@{<值>}」；--date=unix 下值是引用更新的 Unix 秒，
// 序号（过小）说明拿不到更新时刻，按无法计时处理。输出按更新时间升序。
function f_parseReflog(text) {
  const entries = [];
  const raw = String(text || '').split('\n').filter((l) => l.trim());
  for (const [seq, line] of raw.entries()) {
    const m = line.match(/^([0-9a-f]{7,40})\|(.+)@\{(\d+)\}$/);
    if (!m) continue;
    const sec = Number(m[3]);
    entries.push({ hash: m[1], atMs: sec * 1000, timed: sec >= 100_000, seq });
  }
  // 同刻更新按 reflog 原序倒排（raw 顺序最新在前，seq 大者更旧）：保证 firstIdx-1 取到真正
  // 的前一基线，而不是同秒内更晚写入的条目（BUG-20261202-008 基线取错致用例级归因失效）
  return entries.sort((a, b) => a.atMs - b.atMs || b.seq - a.seq);
}

// 私有：从专属测试文件名解析归属单号（本仓命名约定 -<单号小写>.test.mjs 后缀；解析不出
// 返回 null，共享测试文件即走此路）。单号锚定在 .test.mjs 之前，REQ-…-001 与 REQ-…-0010
// 不会互相误配（BUG-20261201-011 窗口实现核查的第一步）。
function f_itemIdOfTestFile(file) {
  const m = path.basename(String(file || '')).toLowerCase().match(/-((?:req|bug)-\d{8}-\d+)\.test\.mjs$/);
  return m ? m[1].toUpperCase() : null;
}

// 私有：判断一笔窗口提交是否为某单号的实现提交（BUG-20261201-011）：主题为 feat:/fix: 且
// 以单号结尾（本仓提交主题规范「类型: 描述 单号」），并且变更触及 scripts/tests/ 之外的
// 任何路径——BUG-20261202-035 EXPECT-02 放宽：hooks/、package.json、根配置等非测试源码
// 同样算实现提交，不再限于 scripts/。是则返回大写单号，否则返回 null。
function f_implItemIdOfCommit(subject, changedPaths) {
  if (!/^(?:feat|fix):\s/.test(String(subject || ''))) return null;
  const m = String(subject).trim().match(/(?:^|\s)((?:req|bug)-\d{8}-\d+)$/i);
  if (!m) return null;
  const touchesSource = (changedPaths || []).some((rel) => !rel.startsWith(MUTATION_TEST_DIR));
  return touchesSource ? m[1].toUpperCase() : null;
}

// 私有：把全量阶段保留失败的文件路径归一为仓库相对路径（TAP at: 位置 → 相对路径）
function f_failureRelPath(file, projectRoot) {
  let s = String(file || '').trim().replace(/^file:\/\//, '');
  s = s.replace(/(?::\d+){1,2}$/, '').replace(/\\/g, '/');
  const prefix = String(projectRoot).replace(/\/+$/, '') + '/';
  if (s.startsWith(prefix)) s = s.slice(prefix.length);
  return s;
}

// 私有：稳定跑绿的展示与提单明细
function f_mutationCounts(mutation) {
  const results = Array.isArray(mutation.results) ? mutation.results : [];
  const count = (status) => results.filter((r) => r && r.status === status).length;
  return {
    verified: count('failed'),
    green: count('stable-green'),
    migrated: count('migrated-green'), // 迁移回归用例跑绿（预期，BUG-20261202-010）：不判问题
    unstable: count('unstable'),
    unverified: count('unverified'),
    nonCase: count('non-case'),
    total: results.length,
  };
}

// 私有：变异摘要一句话（拼进运行 summary 与界面）
function f_mutationSummaryText(mutation) {
  if (!mutation) return '';
  if (mutation.status === 'skipped') return `变异测试跳过：${mutation.reason || '昨日无合入'}`;
  if (mutation.status === 'unverified') return `变异测试未完成：${mutation.reason || '原因未知'}`;
  const c = f_mutationCounts(mutation);
  const parts = [`变异测试：核验 ${c.total} 条 · 断言失败 ${c.verified} 条（没问题）`];
  const rest = [];
  if (c.green) rest.push(`断言成功 ${c.green} 条（有问题）`);
  if (c.migrated) rest.push(`迁移跑绿 ${c.migrated} 条（预期）`);
  if (c.unstable) rest.push(`不稳定 ${c.unstable} 条`);
  if (c.unverified) rest.push(`未真正执行 ${c.unverified} 条`);
  if (c.nonCase) rest.push(`非用例文件 ${c.nonCase} 条（不计入判定）`);
  if (rest.length) parts.push(rest.join(' · '));
  return parts.join('，');
}

// 私有：变异结果展示面（跳过的运行不在界面展示变异行——README 口径）
function f_mutationView(mutation) {
  if (!mutation || mutation.status === 'skipped') return null;
  const results = Array.isArray(mutation.results) ? mutation.results : [];
  const c = f_mutationCounts(mutation);
  return {
    status: mutation.status,
    reason: mutation.reason || '',
    baseline: mutation.baseline || '',
    timezone: mutation.timezone || '',
    ...c,
    results: results.map((r) => ({
      file: r.file || '',
      status: r.status || '',
      itemId: r.itemId ?? null,
      runs: Number(r.runs) || 0,
      cases: Array.isArray(r.cases) ? r.cases : [],
      // BUG-20261202-036：逐用例结论与识别键、文件内全部跑绿 Bug（旧记录没有该字段时为空数组）
      caseVerdicts: Array.isArray(r.caseVerdicts) ? r.caseVerdicts : [],
      bugIds: Array.isArray(r.bugIds) ? r.bugIds : (r.bugId ? [r.bugId] : []),
      message: r.message || '',
      bugId: r.bugId ?? null,
    })),
  };
}

// 私有：按识别键归并各轮结果，给出核验范围内每条用例的结论（BUG-20261202-036）。跨轮用识别键
//（用例名#同名序）对齐而不是用例名：两条同名用例一条通过、一条失败时结论各归各的。
// 出现断言失败且从未通过 → failed；先通过后失败 → unstable；已出现的用例在某轮缺结果 →
// unverified；每轮都通过且已跑满三轮 → stable-green；每轮都通过但未满三轮 → pending（未定案，
// 还需复跑）。按用例首次出现的顺序返回；核验范围外的用例不进列表。
function f_mutationCaseVerdicts(rounds, inScope) {
  const stats = []; // { name, key, ok, fail, seen }，首次出现顺序
  const f_statOf = (name, key) => {
    let st = stats.find((s) => s.key === key);
    if (!st) { st = { name, key, ok: 0, fail: 0, seen: 0 }; stats.push(st); }
    return st;
  };
  for (const round of rounds) {
    for (const c of round) {
      const st = f_statOf(c.name, c.key);
      if (c.ok) st.ok += 1; else st.fail += 1;
      st.seen += 1;
    }
  }
  return stats
    .filter((s) => inScope(s.name))
    .map((s) => {
      let status = 'pending';
      if (s.fail > 0 && s.ok > 0) status = 'unstable';
      else if (s.fail > 0) status = 'failed';
      else if (s.seen < rounds.length) status = 'unverified';
      else if (rounds.length >= MUTATION_RERUN_MAX_ROUNDS + 1) status = 'stable-green';
      return { name: s.name, key: s.key, status };
    });
}

// 私有：变异阶段整体是否算通过——跳过算通过；完成时全部条目断言失败（没问题）、为零真实
// 用例文件（非用例，BUG-20261201-020：不参与判定）或为迁移回归跑绿（预期，BUG-20261202-010）
// 才算通过
function f_mutationOk(mutation) {
  if (!mutation) return true;
  if (mutation.status === 'skipped') return true;
  if (mutation.status !== 'done') return false;
  const results = Array.isArray(mutation.results) ? mutation.results : [];
  return results.every((r) => r && (r.status === 'failed' || r.status === 'non-case' || r.status === 'migrated-green'));
}

// 私有：找可承接追加的变异跑绿 Bug（未 done、含变异标记、同一来源条目 + 测试路径 + 用例名）
function f_findOpenMutationBug(dataDir, { itemId, file, caseName, caseKey }) {
  let states = [];
  try {
    states = fs.readdirSync(path.join(dataDir, 'runtime', 'status'))
      .map((name) => f_readJson(path.join(dataDir, 'runtime', 'status', name)))
      .filter((s) => s && s.id && String(s.id).startsWith('BUG-'));
  } catch {
    return null;
  }
  for (const st of states) {
    if (st.status === 'done') continue;
    const readme = f_readItemReadme(dataDir, 'bug', st.id);
    if (!readme.includes(f_MUTATION_BUG_MARKER)) continue;
    if (file && !readme.includes(file)) continue;
    if (itemId && !readme.includes(itemId)) continue;
    if (!itemId && !readme.includes('引入来源：未定位')) continue;
    // BUG-20261202-036 EXPECT-03：带识别键（名#同名序）时按识别键整行相等匹配，同名用例不合并
    //（不用子串匹配：避免「案同#1」误配「案同#10」）；无识别键沿用用例名匹配（既有口径）
    if (caseKey) {
      if (!readme.split('\n').some((line) => line.trim() === `- 用例识别键：${caseKey}`)) continue;
    } else if (caseName && !readme.includes(caseName)) continue;
    return st;
  }
  return null;
}

// 私有：为稳定跑绿创建（或追加）自动 Bug；失败路径如实返回原因，不抛错
function f_ensureMutationBug({ dataDir, projectRoot, task, run, mutation, entry }) {
  try {
    const caseName = (entry.cases && entry.cases[0]) || '（未记录用例名）';
    const existing = f_findOpenMutationBug(dataDir, { itemId: entry.itemId, file: entry.file, caseName: entry.cases && entry.cases[0], caseKey: entry.caseKey });
    // 用例名按核验对象逐条记录（BUG-20261202-011 EXPECT-02）：跑绿的核验对象可能不止一条，
    // 不得只写第一条；标题与去重仍取第一条（同来源合单口径不变）
    const caseLines = ((entry.cases && entry.cases.length ? entry.cases : ['（未记录用例名）']))
      .map((name) => `- 用例名：${name}`);
    const evidence = [
      ...caseLines,
      // BUG-20261202-036 EXPECT-03：识别键区分同名用例（去重与追加都按它精确匹配）
      ...(entry.caseKey ? [`- 用例识别键：${entry.caseKey}`] : []),
      `- 所在测试文件：${entry.file}`,
      `- 执行次数与结果：首轮及 ${MUTATION_RERUN_MAX_ROUNDS} 次复跑均断言成功（稳定跑绿，未验证到对应实现）`,
      ...(mutation.baseline ? [`- 基线提交：${mutation.baseline}`] : []),
    ];
    if (existing) {
      const lines = [
        `## 追加跑绿记录 ${new Date().toISOString()}`,
        '',
        `- 运行：${run.id} · 触发 ${run.triggerAt} · 结果摘要：${run.summary || ''}`,
        ...evidence,
      ];
      f_appendBugRecord(dataDir, existing.id, lines);
      return { bugId: existing.id, error: null };
    }
    const title = `定时任务变异测试跑绿：${String(caseName).slice(0, 80)}`;
    const shortTitle = [...title].length > 120 ? [...title].slice(0, 119).join('') + '…' : title;
    const description = [
      f_MUTATION_BUG_MARKER, // 去重识别标记：同一用例再次跑绿时追加到本 Bug（f_findOpenMutationBug 判据）
      `看板定时任务「${task.name}」在 ${run.triggerAt} 的变异测试中，昨日合入的用例在昨日 0 点基线上复验三次全部通过——用例没有验证到当日合入的实现，由看板自动登记。`,
      '',
      ...evidence,
      `- 当次运行：${run.id} · 触发 ${run.triggerAt} · 耗时 ${run.durationMs ?? 0}ms`,
      `- 结果摘要：${run.summary || ''}`,
      '',
      `引入来源：${entry.itemId || '未定位（变异测试发现，排查过程见当次运行记录）'}。`,
    ].join('\n');
    const st = i_createItem(dataDir, { type: 'bug', title: shortTitle, description, by: 'cron' });
    i_commitItemCreation({
      projectRoot,
      itemId: st.id,
      itemDir: path.join(dataDir, 'data', 'bugs', st.id),
    });
    return { bugId: st.id, error: null };
  } catch (e) {
    // 提 Bug 失败：账本如实记录原因，运行结果本身不改判
    return { bugId: null, error: String(e && e.message ? e.message : e).slice(0, 200) };
  }
}

// 私有：清理变异工作区（任何出口都尽力：worktree remove --force → 兜底删目录 → prune；
// 单步失败只留事实，不掩盖运行结果）
async function f_cleanupMutationWorktree({ mutationDir, projectRoot, handle }) {
  // 兜底删目录（remove 失败或链路异常时）；删除失败返回 false，残留目录在 runtime 下不入库
  const f_rmDir = () => {
    try {
      fs.rmSync(mutationDir, { recursive: true, force: true });
      return true;
    } catch {
      return false;
    }
  };
  try {
    const removed = await f_runGitCommand({ args: ['worktree', 'remove', mutationDir, '--force'], cwd: projectRoot, handle });
    if (!removed || removed.code !== 0) {
      f_rmDir();
      try {
        await f_runGitCommand({ args: ['worktree', 'prune'], cwd: projectRoot, handle });
        return true;
      } catch {
        return false; // prune 失败：登记可能残留，下次运行的 remove/prune 会再尝试
      }
    }
    return true;
  } catch {
    return f_rmDir(); // 清理链路异常：兜底删目录
  }
}

// 私有：变异测试阶段（全量结束后调用）。基线取昨日 0 点（任务时区）前集成分支的最后一个
// 提交；合入范围按 reflog 引用更新时刻归属（旧、新分支头之间首次可达的提交），把其中
// scripts/tests/ 下的全部变更检出到临时 worktree（排除主分支上保留失败的文件）后逐文件复验：
// 断言失败 = 没问题；三轮全绿 = 稳定跑绿（自动提 Bug）；先绿后断言失败 = 不稳定；加载失败、
// 非断言错误等 = 未核验。以上任一非「没问题」结果都使本次运行失败。工作区在任何出口都清理。
// BUG-20261201-011 窗口实现核查：文件名带单号的专属测试文件，若窗口内没有该单号的实现提交
//（feat:/fix: 主题带单号、触及 scripts/ 非测试源码），判「窗口变更未引入需验证的新行为」——
// 不复验、不提 Bug、运行不因此失败；共享测试文件与有窗口实现的文件维持原判定（宁误报不漏报）。
async function f_runMutationPhase({ projectRoot, dataDir, task, run, handle, keptFailures }) {
  const mutationDir = path.join(f_cronDir(dataDir), 'mutation', run.id);
  const window = f_mutationWindow(task, Date.parse(run.triggerAt) || Date.now());
  const mutation = {
    status: 'done',
    reason: '',
    timezone: window.timezone,
    windowStart: new Date(window.startMs).toISOString(),
    windowEnd: new Date(window.endMs).toISOString(),
    baseline: null,
    results: [],
  };
  const f_noteUnverified = (reason) => {
    mutation.status = 'unverified';
    mutation.reason = reason;
  };
  try {
    // 1) 集成分支引用历史：reflog 更新秒数 + 前后分支头确定基线与合入范围
    const reflog = await f_runGitCommand({
      args: ['reflog', 'show', '--date=unix', '--format=%H|%gD', `refs/heads/${i_DEV_BRANCH}`],
      cwd: projectRoot,
      handle,
    });
    if (!reflog) {
      f_noteUnverified('无法读取集成分支引用历史（git 不可用）');
      return mutation;
    }
    if (reflog.code !== 0) {
      f_noteUnverified(`读取集成分支引用历史失败：${f_firstLine(reflog.stderr) || `退出码 ${reflog.code}`}`);
      return mutation;
    }
    const entries = f_parseReflog(reflog.stdout);
    if (entries.some((e) => !e.timed)) {
      f_noteUnverified('引用历史拿不到更新时刻（git --date=unix 未生效），无法确定基线');
      return mutation;
    }
    const firstIdx = entries.findIndex((e) => e.atMs >= window.startMs && e.atMs < window.endMs);
    if (firstIdx === -1) {
      mutation.status = 'skipped';
      mutation.reason = '昨日 0 点到 24 点集成分支没有推进（无合入）';
      return mutation;
    }
    if (firstIdx === 0) {
      f_noteUnverified('引用历史不足，无法确定昨日 0 点前的基线');
      return mutation;
    }
    mutation.baseline = entries[firstIdx - 1].hash;

    // 2) 基线 worktree（未核验不建用例 Bug，运行按失败处理）
    const created = await f_runGitCommand({ args: ['worktree', 'add', mutationDir, mutation.baseline], cwd: projectRoot, handle });
    if (!created || created.code !== 0) {
      f_noteUnverified(`基线工作区创建失败：${created ? f_firstLine(created.stderr) : 'git 不可用'}`);
      return mutation;
    }
    // 复验进程在基线代码上跑：尽量复用主工作区的依赖（基线提交不含 node_modules）；
    // 建链失败不阻断——复验进程按基线自行解析依赖，缺依赖时按未核验记录
    const nm = path.join(projectRoot, 'node_modules');
    if (fs.existsSync(nm)) {
      try {
        fs.symlinkSync(nm, path.join(mutationDir, 'node_modules'), 'dir');
      } catch {
        mutation.depsLinked = false; // 复用依赖失败：交由复验进程自行解析（显式预期失败，不阻断）
      }
    }

    // 3) 检出窗口内各引用推进首次可达提交的 scripts/tests/ 变更（按提交先后覆盖，删除的移除）。
    //    同一遍历顺带记录窗口实现提交（BUG-20261201-011）：主题以单号结尾的 feat:/fix: 提交且
    //    触及 scripts/ 下非测试源码——供第 4 步前判定「窗口变更是否引入需验证的新行为」。
    const excludedPaths = new Set((keptFailures || []).map((kf) => f_failureRelPath(kf.file, projectRoot)).filter(Boolean));
    const implItemIds = new Set();
    const fileSubjects = new Map(); // 文件 → 把它带入核验的窗口提交主题列表（提单归属兜底，BUG-20261202-010）
    const pureRenames = new Set(); // 纯搬迁目标路径：窗口内新增且与基线被删文件内容逐字节相同（BUG-20261202-014）
    const windowDeleted = new Set(); // 窗口内被删除的测试文件（纯搬迁配对用）
    const candidates = [];
    let windowHead = mutation.baseline; // 窗口内最后一次引用推进的提交头（用例级比对的窗口版本来源）
    for (let i = firstIdx; i < entries.length; i++) {
      const entry = entries[i];
      if (entry.atMs >= window.endMs) break;
      windowHead = entry.hash;
      const old = entries[i - 1].hash;
      const commits = await f_runGitCommand({ args: ['log', '--format=%H%x00%s', `${old}..${entry.hash}`], cwd: projectRoot, handle });
      if (!commits || commits.code !== 0) {
        f_noteUnverified(`读取合入提交范围失败：${f_firstLine(commits ? commits.stderr : '') || `退出码 ${commits ? commits.code : '无'}`}`);
        return mutation;
      }
      const hashes = commits.stdout.trim().split('\n').filter(Boolean).map((line) => {
        const [hash, subject] = line.split('\0');
        return { hash, subject: subject || '' };
      }).reverse(); // 旧 → 新
      for (const { hash, subject } of hashes) {
        const changed = await f_runGitCommand({ args: ['diff-tree', '--no-commit-id', '--name-only', '-r', hash], cwd: projectRoot, handle });
        if (!changed || changed.code !== 0) continue; // 单提交取不到变更：跳过，不影响其余提交
        const rels = changed.stdout.trim().split('\n').filter(Boolean);
        const implItem = f_implItemIdOfCommit(subject, rels);
        if (implItem) implItemIds.add(implItem);
        for (const rel of rels) {
          if (!rel.startsWith(MUTATION_TEST_DIR) || excludedPaths.has(rel)) continue;
          const checkout = await f_runGitCommand({ args: ['checkout', hash, '--', rel], cwd: mutationDir, handle });
          if (handle.aborted) return mutation;
          if (!checkout || checkout.code !== 0) {
            // 该提交里已删除的路径：基线里若有则移除，不作核验对象（删除失败交由复验暴露）；
            // 同时记录窗口内被删除的测试文件（与同窗口新增文件做纯搬迁配对，BUG-20261202-014）
            windowDeleted.add(rel);
            let removed = true;
            try {
              fs.rmSync(path.join(mutationDir, rel), { recursive: true, force: true });
            } catch {
              removed = false; // 基线里没有该文件时删除目标不存在属预期；失败则留给复验暴露
            }
            continue;
          }
          if (!candidates.includes(rel)) candidates.push(rel);
          if (!fileSubjects.has(rel)) fileSubjects.set(rel, []);
          const subjects = fileSubjects.get(rel);
          if (!subjects.includes(subject)) subjects.push(subject);
        }
      }
    }
    if (!candidates.length) {
      mutation.status = 'skipped';
      mutation.reason = '昨日合入的提交没有带来 scripts/tests/ 下仍存在的测试变更';
      return mutation;
    }

    // 3.5) 用例级核验范围先算（BUG-20261202-011）：逐文件比对基线与窗口版本，圈出「新增的用例 +
    // 断言有变更的用例」。取不到内容/解析不出用例块时为 null（收窄不了，按整文件核验）。
    // 基线全量用例索引（BUG-20261202-014 纯搬迁）：用例名 → 基线各文件的断言签名集合，识别
    // 「断言零变更的搬迁」——文件内新增但基线别处已有同断言的用例不是新增核验对象。
    const baselineCaseIndex = new Map();
    try {
      const lsTree = await f_runGitCommand({ args: ['ls-tree', '-r', '--name-only', mutation.baseline, '--', MUTATION_TEST_DIR], cwd: projectRoot, handle });
      const baseFiles = lsTree && lsTree.code === 0 ? lsTree.stdout.split('\n').filter((l) => l.trim().endsWith('.test.mjs')) : [];
      const baselineFiles = new Set(baseFiles);
      // 纯搬迁配对（BUG-20261202-014）：候选文件不在基线树（窗口内新增）、窗口内有基线文件被删，
      // 且两者内容逐字节相同时，视为纯搬迁——目标文件不引入需核验的新行为。不走 diff-tree 重命名
      // 检测（测试装配的内存 Git 只实现 --name-only 口径），按内容比对在两种 Git 装配下都成立。
      for (const rel of candidates) {
        if (baselineFiles.has(rel)) continue;
        for (const del of windowDeleted) {
          if (!baselineFiles.has(del)) continue;
          const baseShow = await f_runGitCommand({ args: ['show', `${mutation.baseline}:${del}`], cwd: projectRoot, handle });
          const winShow = await f_runGitCommand({ args: ['show', `${windowHead}:${rel}`], cwd: projectRoot, handle });
          if (baseShow && baseShow.code === 0 && winShow && winShow.code === 0 && baseShow.stdout === winShow.stdout) {
            pureRenames.add(rel);
            break;
          }
        }
        if (handle.aborted) return mutation;
      }
      for (const rel of baseFiles) {
        const show = await f_runGitCommand({ args: ['show', `${mutation.baseline}:${rel}`], cwd: projectRoot, handle });
        if (!show || show.code !== 0) continue;
        for (const [name, body] of f_splitTestCaseBlocks(show.stdout)) {
          const sig = f_caseAssertionSignature(body);
          if (!sig) continue;
          if (!baselineCaseIndex.has(name)) baselineCaseIndex.set(name, new Set());
          baselineCaseIndex.get(name).add(sig);
        }
        if (handle.aborted) return mutation;
      }
    } catch {
      baselineCaseIndex.clear(); // 索引建不出来时放弃搬迁识别：按文件内比对口径（宁误报不漏报）
    }
    const scopeByFile = new Map();
    for (const rel of candidates) {
      // R100 纯搬迁目标（BUG-20261202-014）：内容逐字节未变，无新增/断言变更用例——范围记空，
      // 走既有 migrated-green 留痕口径（仍实际复验，不判稳定跑绿、不提 Bug）
      if (pureRenames.has(rel)) { scopeByFile.set(rel, []); continue; }
      scopeByFile.set(rel, await (async () => {
        try {
          const baseShow = await f_runGitCommand({ args: ['show', `${mutation.baseline}:${rel}`], cwd: projectRoot, handle });
          const headShow = await f_runGitCommand({ args: ['show', `${windowHead}:${rel}`], cwd: projectRoot, handle });
          if (!headShow || headShow.code !== 0) return null;
          const baselineText = baseShow && baseShow.code === 0 ? baseShow.stdout : '';
          if (!f_splitTestCaseBlocks(headShow.stdout).size) return null;
          return f_mutationCaseScope(baselineText, headShow.stdout, baselineCaseIndex);
        } catch {
          return null; // 比对失败不阻断：按整文件核验（宁误报不漏报）
        }
      })());
      if (handle.aborted) return mutation;
    }

    // 3.6) 窗口实现核查（BUG-20261201-011 EXPECT-01）：文件名能解析出归属单号、窗口内没有该单号的
    // 实现提交、且用例级比对也圈不出核验对象（范围解析失败或为空——纯删除/改注释/改装配，存量用例
    // 不核验）时，窗口变更未引入需验证的新行为——该文件不进入复验，不判稳定跑绿、不登记/不追加
    // 跑绿 Bug、运行不因此失败（BUG-20261202-011 EXPECT-01）。窗口内有对应实现提交，或用例级比对
    // 圈出了新增/断言变更用例时，按用例核验：宁误报不漏报（BUG-20261201-011 EXPECT-02/03、
    // BUG-20261202-011 EXPECT-02）。
    const skippedNoImpl = [];
    const verifiable = candidates.filter((rel) => {
      const scope = scopeByFile.get(rel);
      if (Array.isArray(scope) && scope.length) return true; // 有核验对象用例：即便窗口无实现提交也按用例核验
      const itemId = f_itemIdOfTestFile(rel);
      // BUG-20261202-035 EXPECT-01：窗口内存在任何实现提交（feat/fix，不限单号）时不再按
      // 「文件名单号 === 实现提交单号」逐文件过滤——别的单修订过的用例文件同样复验，
      // 宁误报不漏报；窗口内没有任何实现提交时维持按单号整份跳过（EXPECT-03 护栏）
      if (itemId && !implItemIds.size) {
        skippedNoImpl.push({ file: rel, itemId });
        return false;
      }
      return true;
    });
    // 跳过的文件在结果明细留可读原因（BUG-20261202-009 EXPECT-01）：窗口内没有该单号的
    // 实现提交、也没有新增或改断言的用例（纯删除/未动用例的实现早已先于基线合入），
    // 不作为跑绿核验对象——不判 stable-green、不提 Bug、运行不因此失败，但账本可查。
    for (const s of skippedNoImpl) {
      mutation.results.push({
        file: s.file,
        status: 'non-case',
        itemId: null,
        runs: 0,
        cases: [],
        message: `窗口内没有单号 ${s.itemId} 的实现提交，且未新增或改断言任何用例（存量用例不核验），不作为跑绿核验对象`,
        bugId: null,
      });
    }
    if (!verifiable.length) {
      mutation.status = 'skipped';
      mutation.reason = `昨日合入的测试变更未对应窗口内实现提交（${[...new Set(skippedNoImpl.map((s) => s.itemId))].join('、')}），没有需复验的新行为`;
      return mutation;
    }
    if (skippedNoImpl.length) mutation.skippedNoImpl = skippedNoImpl; // 账本留痕：哪些文件因无窗口实现被跳过

    // 4) 逐文件复验、逐用例判定（BUG-20261202-036）：每轮记录每条用例的通过 / 断言失败；
    //    本轮核验范围内有任一用例通过就复跑满三轮（EXPECT-01），范围内全失败则失败即已验证
    //    不再复跑；未真正执行（启动失败、非断言错误）与零真实用例文件口径不变。
    //    三轮全绿 → 稳定跑绿；断言失败且从未通过 → 已验证（failed）；先通过后失败 → 不稳定
    //    （unstable，运行失败）；某轮缺结果 → 未核验（EXPECT-02）。留痕按用例粒度给
    //    caseVerdicts（EXPECT-04），稳定跑绿逐条提 Bug、识别键区分同名用例（EXPECT-03）。
    //    复验范围按用例归因（BUG-20261202-008）：只核验新增 / 断言变更的用例；范围收窄
    //    不了时按整文件核验；迁移回归文件（BUG-20261202-010）全绿记 migrated-green 不提 Bug。
    for (const rel of verifiable) {
      // 核验范围已在 3.5 步用例级比对得出（基线/窗口两版内容都经 git show 取）：新增用例 +
      // 断言变更用例；null 表示收窄不了，按整文件核验（宁误报不漏报）
      const scope = scopeByFile.get(rel) ?? null;
      // 迁移回归文件（BUG-20261202-010）：基线已有同一用例集、窗口内只是装配改写——仍实际
      // 复验（不是静默跳过），但全绿时记 migrated-green（预期），不判稳定跑绿、不提 Bug、
      // 运行不因此失败；复验出现断言失败仍照常记录（宁误报不漏报）。
      const migratedOnly = Array.isArray(scope) && !scope.length;
      const result = { file: rel, status: 'unverified', itemId: null, runs: 0, cases: [], message: '', bugId: null, ...(Array.isArray(scope) && scope.length ? { scope } : {}) };
      mutation.results.push(result);
      // 核验范围谓词（BUG-20261202-008 收窄 / BUG-20261202-014 基线索引兜底）：判定只看范围内用例
      const inScope = (Array.isArray(scope) && scope.length)
        ? (n) => scope.includes(n)
        : (!Array.isArray(scope) && baselineCaseIndex.size ? (n) => !baselineCaseIndex.has(n) : () => true);
      const rounds = []; // 每轮 [{ name, ok }]：本轮 TAP 里 ok / not ok 合并后的用例序列（逐用例判定输入）
      let fileLevel = null; // 整文件终态：启动失败 / 未产出结果 / 零真实用例 / 非断言错误
      for (let round = 0; round <= MUTATION_RERUN_MAX_ROUNDS; round++) {
        const res = await f_runMutationTest({ cwd: mutationDir, file: rel, handle });
        result.runs += 1;
        if (handle.aborted) return mutation;
        if (!res) {
          fileLevel = { status: 'unverified', message: 'node --test 启动失败' };
          break;
        }
        const tap = f_parseMutationTap(res.output);
        // 零真实用例文件判别（BUG-20261201-020）：文件级 ok（ok 行仅为被测文件路径）不是用例，
        // 不判跑绿、不提 Bug、不使运行失败，也不误伤害真实用例文件
        const fileLevelOkOnly = tap.okNames.length > 0 && tap.okNames.every((n) => n === rel || n === `./${rel}`);
        if (!tap.ran) {
          fileLevel = { status: 'unverified', message: f_firstLine(res.stderr) || '测试未产出任何用例结果' };
          break;
        }
        if (fileLevelOkOnly && !tap.assertFails.length && !tap.otherFails.length) {
          fileLevel = { status: 'non-case', message: '零真实用例文件：node --test 仅输出文件级 ok，无用例结果' };
          break;
        }
        if (tap.otherFails.length) {
          const names = tap.otherFails.map((f) => `${f.name}${f.code ? `（${f.code}）` : ''}`).join('、');
          fileLevel = { status: 'unverified', message: `非断言错误（未真正执行）：${names}`.slice(0, 300) };
          break;
        }
        const failedNames = new Set(tap.assertFails.map((f) => f.name));
        const sameNameSeen = new Map(); // 同一轮内同名用例的出现序（识别键的「同名序」，从 1 起）
        const thisRound = [];
        for (const name of tap.ordered) {
          const seq = (sameNameSeen.get(name) || 0) + 1;
          sameNameSeen.set(name, seq);
          thisRound.push({ name, key: `${name}#${seq}`, ok: !failedNames.has(name) });
        }
        rounds.push(thisRound);
        // 复跑条件：核验范围内还有「未定案」的用例（到目前为止每轮都通过、从未失败）且未满
        // 三轮才继续；范围内全部定案（都失败过 / 有轮次缺结果）就不再复跑
        const decided = f_mutationCaseVerdicts(rounds, inScope);
        if (round === MUTATION_RERUN_MAX_ROUNDS || !decided.some((v) => v.status === 'pending')) break;
      }
      if (fileLevel) {
        result.status = fileLevel.status;
        result.message = fileLevel.message;
        continue;
      }
      const judged = f_mutationCaseVerdicts(rounds, inScope).filter((v) => v.status !== 'pending');
      if (!judged.length) {
        // 窗口变更未新增或改断言任何用例：范围收窄后为空——存量用例不核验（non-case 如实留痕）；
        // 迁移回归文件（基线用例集一致）全绿记 migrated-green 预期口径（BUG-20261202-010）
        result.status = migratedOnly ? 'migrated-green' : 'non-case';
        result.message = migratedOnly ? '迁移跑绿（预期）：窗口内用例集与基线一致，复验跑绿不判问题' : '窗口变更未新增或改断言任何用例（存量用例不核验）';
        continue;
      }
      // EXPECT-04：留痕按用例给结论与识别键；result.cases 列稳定跑绿用例名（提单输入），
      // 没有稳定跑绿时沿用现状列 failed / unstable 名单
      result.caseVerdicts = judged.map((v) => ({ name: v.name, key: v.key, status: v.status }));
      const greens = judged.filter((v) => v.status === 'stable-green');
      const faileds = judged.filter((v) => v.status === 'failed');
      const unstables = judged.filter((v) => v.status === 'unstable');
      const unverifieds = judged.filter((v) => v.status === 'unverified');
      result.cases = greens.length ? greens.map((v) => v.name) : (faileds.length ? faileds.map((v) => v.name) : unstables.map((v) => v.name));
      // 文件级结论取最严：unverified > unstable > stable-green > failed——含跑绿用例的文件不得
      // 记成 failed（f_mutationOk 据此判整轮运行成败）
      if (unverifieds.length) {
        result.status = 'unverified';
        result.message = `${unverifieds.length} 条用例在复跑轮次缺结果（未核验）：${unverifieds.map((v) => v.name).join('、').slice(0, 200)}`;
      } else if (unstables.length) {
        result.status = 'unstable';
        result.message = `${unstables.length} 条用例先通过后失败（不稳定）：${unstables.map((v) => v.name).join('、').slice(0, 200)}`;
      } else if (greens.length) {
        result.status = migratedOnly ? 'migrated-green' : 'stable-green';
        result.message = migratedOnly ? '迁移跑绿（预期）：窗口内用例集与基线一致，复验跑绿不判问题' : '断言成功';
      } else {
        result.status = 'failed';
        result.message = `${faileds.length} 条断言失败`;
      }
    }

    // 5) 稳定跑绿自动提 Bug（BUG-20261202-036 EXPECT-03：逐条用例各自提单或追加，识别键区分
    // 同名用例；引入来源 = 用例归属条目，归属优先取带来用例的窗口提交主题单号）
    const items = f_listItemStates(dataDir);
    const methodIndex = f_buildTestMethodIndex(dataDir, items);
    let bugError = '';
    for (const result of mutation.results) {
      // 迁移跑绿（预期）/ 零真实用例文件本来就不是核验对象：逐用例结论不用于提单。文件里
      // 有不稳定或未核验用例时，三轮全绿的那几条照常各自提单（BUG-20261202-036 SC-C02/SC-C04）
      if (result.status === 'migrated-green' || result.status === 'non-case' || result.status === 'failed') continue;
      const greenVerdicts = (result.caseVerdicts || []).filter((v) => v.status === 'stable-green');
      if (!greenVerdicts.length) continue;
      const pseudo = {
        name: greenVerdicts[0]?.name || '', file: result.file, message: '',
        itemId: null, itemStatus: null, excluded: false, excludeReason: '', rerunRounds: 0,
      };
      // 归属优先取「带来这条用例/断言变更」的窗口提交主题单号（BUG-20261202-025 EXPECT-02：
      // 同一测试文件可能被多个条目登记——按登记路径归属会命中带来旧用例的条目）；
      // 主题解析不出再走 文件名单号 → 方法名 → 登记路径 的既有归属链（BUG-20261202-010 EXPECT-03）。
      for (const subject of fileSubjects.get(result.file) || []) {
        const m = String(subject).match(/(?:^|\s)((?:req|bug)-\d{8}-\d+)\b/i);
        const hit = m && items.find((it) => it.id && it.id.toLowerCase() === m[1].toLowerCase());
        if (hit) {
          result.itemId = hit.id;
          break;
        }
      }
      if (!result.itemId) {
        f_attributeFailure(pseudo, items, methodIndex);
        result.itemId = pseudo.itemId || null;
      }
      // 每条稳定跑绿用例各自提单 / 追加；同名用例按识别键（名#同名序）区分，不合并去重
      result.bugIds = [];
      for (const v of greenVerdicts) {
        const bug = f_ensureMutationBug({
          dataDir, projectRoot, task, run, mutation,
          entry: { ...result, cases: [v.name], caseKey: v.key },
        });
        if (bug.bugId) result.bugIds.push(bug.bugId);
        if (bug.error) bugError = bug.error;
      }
      result.bugId = result.bugIds[0] || null;
    }
    if (bugError) mutation.reason = `变异跑绿提 Bug 失败：${bugError}`;
    return mutation;
  } finally {
    await f_cleanupMutationWorktree({ mutationDir, projectRoot, handle }); // 任何出口都清理（人工终止后迟到回调不改写终态）
  }
}

// ---------- 运行执行（SPEC-02/03：等价 npm test 全量；先 lint 后全部测试文件） ----------

// 私有：lint 失败原因摘要（取 eslint 风格 error 行；无匹配时保头段输出）
function f_lintErrorSummary(text) {
  const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const errLines = lines.filter((l) => /\berror\b/i.test(l));
  const pick = (errLines.length ? errLines : lines).slice(0, 6);
  const joined = pick.join('；');
  return (joined || 'lint 失败（无输出摘要）').slice(0, ERROR_MAX_CHARS);
}

// 私有：把最终状态写回账本（重读-更新-原子写；账本可能已被追加）
function f_finishRun(dataDir, runId, patch) {
  const ledger = f_readLedger(dataDir);
  const cur = ledger.runs.find((r) => r && r.id === runId);
  if (!cur) return;
  if (f_ACTIVE.get(dataDir)?.runId === runId) f_ACTIVE.delete(dataDir);
  Object.assign(cur, patch);
  f_trimLedger(ledger);
  f_saveLedger(dataDir, ledger);
}

// 私有：单次运行的完整链路：running 落账 → npm test → lint/test 判定 → 归属排除 →
// 重跑 → 自动提 Bug → 终态落账。人工终止后迟到回调不再改写终态（SPEC-08）。
function f_startRun({ projectRoot, dataDir, task, triggerAt, trigger }) {
  const ledger0 = f_readLedger(dataDir);
  if (ledger0.runs.some((r) => r && r.status === 'running')) return; // 双保险：同项目一次只跑一个
  const startedAt = new Date().toISOString();
  const run = {
    id: `cr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    taskId: task.id,
    taskName: task.name,
    triggerAt,
    ...(trigger ? { trigger } : {}),
    startedAt,
    status: 'running',
    exitCode: null,
    durationMs: null,
    lint: null,
    test: null,
    summary: '',
    failures: [],
    excludedCount: 0,
    bugIds: [],
    rerun: { rounds: 0, passedOnRerun: [], output: '' },
  };
  ledger0.runs.push(run);
  f_trimLedger(ledger0);
  f_saveLedger(dataDir, ledger0);
  return { runId: run.id, completion: f_executeRun({ projectRoot, dataDir, task, run }) };
}

async function f_executeRun({ projectRoot, dataDir, task, run }) {
  const startedMs = Date.now();
  const handle = { runId: run.id, child: null, aborted: false };
  f_ACTIVE.set(dataDir, handle);
  let output = '';
  let closeInfo = null;
  try {
    const child = liteChildProcess.spawn('npm', ['test'], { cwd: projectRoot });
    handle.child = child;
    child.stdout?.on('data', (c) => { output += c; });
    child.stderr?.on('data', (c) => { output += c; });
    closeInfo = await new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      child.on('error', (err) => done({ code: -1, spawnError: err }));
      child.on('close', (code, signal) => done({ code, signal }));
    });
  } catch (e) {
    closeInfo = { code: -1, spawnError: e };
  }
  if (handle.aborted) return; // 已人工终止：账本终态由 abort 写入，迟到回调不改写
  handle.child = null;
  const durationMs = Date.now() - startedMs;
  const rawOutput = String(output);
  // BUG-20261201-003：完整输出超过保存上限才算截断——截断后结尾的 TAP 汇总行必然丢失，
  // 「没有汇总」不再等于「lint 失败」，改按保存范围内有没有用例行来判断（见下方分支）。
  const truncated = rawOutput.length > OUTPUT_MAX_CHARS;
  const outputText = rawOutput.slice(0, OUTPUT_MAX_CHARS);
  // BUG-20261201-008（根因 5）：失败用例解析与 TAP 汇总计数基于完整输出（内存内先解析再截断落盘），
  // 截断点之后的失败块同样进明细、进归属、进提单；截断只用于存储与展示，不改变登记口径。
  const countSource = truncated ? rawOutput : outputText;
  const truncNote = `输出过长已截断（保存前 ${OUTPUT_MAX_CHARS} 字符），通过/失败总数未知`;
  const code = closeInfo ? closeInfo.code : -1;
  const spawnError = closeInfo ? closeInfo.spawnError : null;

  // 启动失败（环境级）：按失败落账，不伪造通过
  if (spawnError) {
    const msg = String(spawnError && spawnError.message ? spawnError.message : spawnError).slice(0, ERROR_MAX_CHARS);
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt: new Date().toISOString(), exitCode: code, durationMs,
      lint: { ok: false, error: `npm test 启动失败：${msg}` },
      test: { ran: false, pass: null, fail: null, output: outputText },
      summary: `npm test 启动失败，测试未运行：${msg}`,
      bugError: null,
    });
    return;
  }

  const passMatch = countSource.match(/^\s*#\s*pass\s+(\d+)/m);
  const failMatch = countSource.match(/^\s*#\s*fail\s+(\d+)/m);
  // 保存范围内是否出现过 TAP 用例行：出现过说明测试已经执行（npm test 先 lint 再测试，用例
  // 既然跑了，lint 必然已通过），汇总行丢了只是数字未知
  const hasCaseLines = /^\s*(?:not )?ok\s+\d+\s+-/m.test(outputText);
  const finishedAt = new Date().toISOString();

  // 输出被截断、保存范围内连用例行都没有（如 pretest 阶段的 lint 报错极多把后面挤出保存范围）：
  // lint 与测试各自的情况都无法判断——不得猜成「lint 失败、测试未运行」，如实说明并提 Bug（BUG-20261201-003）
  if (code !== 0 && (!passMatch || !failMatch) && truncated && !hasCaseLines) {
    const detail = `${truncNote}，保存范围内没有任何用例结果`;
    run.exitCode = code;
    run.durationMs = durationMs;
    run.lint = { ok: null, error: `${detail}，无法判断 lint 与测试是否执行` }; // ok = null：未知，不是失败
    run.test = { ran: false, pass: null, fail: null, output: outputText };
    run.summary = `npm test 退出码 ${code}；${detail}，无法判断 lint 与测试是否执行`;
    const bug = f_ensureAutoBug({ dataDir, projectRoot, task, run, failures: [], truncated: detail });
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt, exitCode: code, durationMs,
      lint: run.lint, test: run.test, summary: run.summary,
      failures: [], excludedCount: 0,
      bugIds: bug.bugIds, bugError: bug.error,
    });
    return;
  }

  // lint 失败（npm test 前置检查非零且无 TAP 汇总）：测试未运行，确定性报错，不重跑（SPEC-09/10）
  // 输出被截断的情况不走这里：有用法例行说明测试实际跑过，走下方的正常失败路径（汇总行丢了只是数字未知）
  if (code !== 0 && (!passMatch || !failMatch) && !truncated) {
    const lintError = f_lintErrorSummary(outputText);
    run.exitCode = code;
    run.durationMs = durationMs;
    run.lint = { ok: false, error: lintError };
    run.test = { ran: false, pass: null, fail: null, output: outputText };
    run.summary = `lint 失败，测试未运行：${lintError}`;
    const bug = f_ensureAutoBug({ dataDir, projectRoot, task, run, failures: [], lintError });
    f_finishRun(dataDir, run.id, {
      status: 'failed', finishedAt, exitCode: code, durationMs,
      lint: run.lint, test: run.test, summary: run.summary,
      failures: [], excludedCount: 0,
      bugIds: bug.bugIds, bugError: bug.error,
    });
    return;
  }

  const rawPass = passMatch ? Number(passMatch[1]) : null;
  const rawFail = failMatch ? Number(failMatch[1]) : null;
  run.exitCode = code;
  run.durationMs = durationMs;
  run.lint = { ok: true, error: '' };
  run.test = { ran: true, pass: rawPass, fail: rawFail, output: outputText };

  if (code === 0) {
    // 汇总行被截掉时不拿「通过 未知 · 失败 未知」当结果，改为说明输出已截断（BUG-20261201-003）
    run.summary = truncated ? `npm test 通过；${truncNote}` : `npm test 通过（通过 ${rawPass ?? '未知'} · 失败 ${rawFail ?? '未知'}）`;
    // 全量通过后接变异测试（REQ-20261127-001）：昨日基线核验当日合入用例
    const mutation = await f_runMutationPhase({ projectRoot, dataDir, task, run, handle, keptFailures: [] });
    if (handle.aborted) return; // 人工终止：迟到回调不改写终态
    const ok = f_mutationOk(mutation);
    run.summary = `${run.summary}；${f_mutationSummaryText(mutation)}`;
    f_finishRun(dataDir, run.id, {
      status: ok ? 'ok' : 'failed',
      finishedAt: new Date().toISOString(),
      exitCode: code,
      durationMs,
      lint: run.lint,
      test: run.test,
      summary: run.summary,
      failures: [],
      excludedCount: 0,
      bugIds: (mutation.results || []).flatMap((r) => r.bugIds || (r.bugId ? [r.bugId] : [])),
      bugError: mutation.reason && mutation.status === 'done' ? mutation.reason : null,
      rerun: { rounds: 0, passedOnRerun: [], output: '' },
      mutation,
    });
    return;
  }

  // 测试有失败：归属判定 → 预期红灯排除（SPEC-06）→ 保留失败重跑（SPEC-10）→ 自动提 Bug（SPEC-09）
  // → 变异测试（REQ-20261127-001：主分支保留失败文件不进变异核验）
  const items = f_listItemStates(dataDir);
  const methodIndex = f_buildTestMethodIndex(dataDir, items);
  const failures = i_parseTapFailures(countSource);
  for (const f of failures) f_attributeFailure(f, items, methodIndex);
  const kept = failures.filter((f) => !f.excluded);
  const rerun = kept.length ? await f_rerunFailures({ projectRoot, failures: kept, handle }) : { rounds: 0, passedOnRerun: [], output: '' };
  if (handle.aborted) return;
  run.rerun = { rounds: rerun.rounds, passedOnRerun: rerun.passedOnRerun, output: rerun.output };
  const excludedCount = failures.filter((f) => f.excluded).length;
  run.failures = [...failures.filter((f) => f.excluded), ...kept]; // 被排除的与最终仍失败的都在明细可查
  run.excludedCount = excludedCount;
  const ok = kept.length === 0; // 失败用例重跑后全部通过 / 全是预期红灯 → 全量阶段算通过（退出码如实保留）
  run.summary = ok
    ? `npm test 退出码 ${code}，经重跑与预期红灯排除后无保留失败（通过 ${rawPass ?? '未知'} · 排除 ${excludedCount}）`
    : `npm test 失败（保留 ${kept.length} 条失败用例 · 排除 ${excludedCount} 条预期红灯）`;
  if (truncated) run.summary += `；${truncNote}`; // 汇总行被截掉：保留数来自保存范围内的失败明细，总数如实说未知
  if (rerun.output) run.summary += `；${rerun.output}`;
  const bug = ok ? { bugIds: [], error: null } : f_ensureAutoBug({ dataDir, projectRoot, task, run, failures: kept, lintError: '' });
  const mutation = await f_runMutationPhase({ projectRoot, dataDir, task, run, handle, keptFailures: kept });
  if (handle.aborted) return; // 人工终止：迟到回调不改写终态
  const mutationOk = f_mutationOk(mutation);
  run.summary = `${run.summary}；${f_mutationSummaryText(mutation)}`;
  const bugIds = [...(bug.bugIds || []), ...(mutation.results || []).flatMap((r) => r.bugIds || (r.bugId ? [r.bugId] : []))];
  f_finishRun(dataDir, run.id, {
    status: ok && mutationOk ? 'ok' : 'failed',
    finishedAt: new Date().toISOString(),
    exitCode: code,
    durationMs,
    lint: run.lint,
    test: run.test,
    summary: run.summary,
    failures: run.failures,
    excludedCount,
    bugIds,
    bugError: bug.error || (mutation.reason && mutation.status === 'done' ? mutation.reason : null),
    rerun: run.rerun,
    mutation,
  });
}

// ---------- 到期判定与延后（SPEC-03/04/07） ----------

// 私有：追加延后留痕并更新任务待重试态
function f_deferTask({ ledger, cfg, task, atIso, reason, nextAttemptAt }) {
  ledger.deferrals.push({ at: atIso, taskId: task.id, reason, nextAttemptAt });
  f_trimLedger(ledger);
  task.pendingRetry = { at: atIso, reason, nextAttemptAt, count: (task.pendingRetry && Number(task.pendingRetry.count) || 0) + 1 };
  task.lastHandledAt = atIso; // 该触发分钟已处理（延后）
  cfg.__dirty = true;
  ledger.__dirty = true;
}

// 私有：单项目到期检查（每 tick 一次；同一分钟不重复触发；创建/启用分钟不回溯）。
// REQ-20261201-011 MD-4：无运行中的定时测试时，先补做延后的合回再判定任务启动——补做先于
// 下一次定时运行、两边不重叠。
async function f_tickProject({ projectRoot, dataDir }) {
  const ledger = f_readLedger(dataDir);
  if (ledger.runs.some((r) => r && r.status === 'running')) return; // 已有运行：本 tick 不再判定（也不补做）
  f_catchUpMergeBacks({ projectRoot, dataDir });
  const cfg = i_readTaskConfig(dataDir);
  const tasks = cfg.tasks.filter((t) => t && t.enabled !== false);
  if (!tasks.length) return;
  const nowMs = Date.now();
  const currentMinute = Math.floor(nowMs / 60000) * 60000;
  delete cfg.__dirty;
  delete ledger.__dirty;
  for (const task of tasks) {
    const pr = task.pendingRetry || null;
    if (pr && nowMs < Date.parse(pr.nextAttemptAt)) continue; // 到下次尝试时间前不产生新的触发判定
    const triggerIso = pr ? String(pr.nextAttemptAt) : null;
    let candidateMs = null;
    if (!pr) {
      candidateMs = f_latestCronMinute(task.cron, nowMs);
      if (candidateMs == null) continue;
      const handledMs = task.lastHandledAt ? Date.parse(task.lastHandledAt) : null;
      const actMs = Date.parse(task.activatedAt || task.createdAt || task.updatedAt);
      const actMinute = Number.isFinite(actMs) ? Math.floor(actMs / 60000) * 60000 : 0;
      if (handledMs != null ? candidateMs <= handledMs : candidateMs <= actMinute) continue;
      if (candidateMs !== currentMinute) {
        // 触发分钟已过而当前不在该分钟内：属错过（服务未运行 / 未轮询到该分钟）——
        // 跳过并留痕、不补跑（SPEC-04）；该分钟之后等下一个 cron 触发点。
        ledger.skipped.push({ at: new Date(candidateMs).toISOString(), taskId: task.id, taskName: task.name, reason: '服务未运行期间错过，跳过不补跑' });
        while (ledger.skipped.length > SKIPPED_KEEP_LIMIT) ledger.skipped.shift();
        task.lastHandledAt = new Date(candidateMs).toISOString();
        cfg.__dirty = true;
        ledger.__dirty = true;
        continue;
      }
    }
    const blocker = f_findCronBlocker(dataDir);
    const atIso = pr ? triggerIso : new Date(candidateMs).toISOString();
    if (blocker) {
      const baseMs = pr ? Date.parse(pr.nextAttemptAt) : candidateMs;
      f_deferTask({ ledger, cfg, task, atIso, reason: blocker.reason, nextAttemptAt: new Date(baseMs + RETRY_DELAY_MS).toISOString() });
      continue;
    }
    // 空闲 → 启动（待重试场景以本次尝试时刻为触发时间；常规场景以 cron 触发分钟为准）
    delete task.pendingRetry;
    task.lastHandledAt = atIso;
    cfg.__dirty = true;
    if (ledger.__dirty) f_saveLedger(dataDir, ledger);
    if (cfg.__dirty) f_saveTaskConfig(dataDir, cfg);
    return f_startRun({ projectRoot, dataDir, task, triggerAt: atIso })?.completion;
  }
  if (ledger.__dirty) f_saveLedger(dataDir, ledger);
  if (cfg.__dirty) f_saveTaskConfig(dataDir, cfg);
}

// ---------- 对外控制入口 ----------

// 内部：确保项目的到期检查循环在跑（ensure 语义：先清旧句柄再建新，服务/API 首次触达即启动；
// 轮询节奏经原生环境旋钮 ATB_CRON_TICK_MS 调节，缺省 30000ms，仅压缩等待、不改变语义）
function i_ensureCronLoop({ projectRoot, dataDir }) {
  const tickMs = Math.max(50, Number(process.env.ATB_CRON_TICK_MS || 30_000) || 30_000);
  const existing = f_LOOPS.get(projectRoot);
  if (existing) clearInterval(existing);
  const timer = setInterval(() => {
    f_tickProject({ projectRoot, dataDir }).catch((e) => {
      console.warn(`定时任务到期检查失败（${projectRoot}）：`, e && e.message ? e.message : e);
    });
  }, tickMs);
  if (timer && typeof timer.unref === 'function') timer.unref();
  f_LOOPS.set(projectRoot, timer);
  return timer;
}

// 内部：看板手动触发，检查和写入运行记录在同一次同步调用内完成。
function i_triggerCronRun({ projectRoot, dataDir, taskId }) {
  const task = i_readTaskConfig(dataDir).tasks.find((entry) => entry.id === taskId);
  if (!task) throw new i_AtbError(`定时任务不存在：${taskId}`);
  const running = f_readLedger(dataDir).runs.find((run) => run?.status === 'running');
  if (running) return { ok: false, error: `定时测试运行中：${running.taskName}` };
  const blocker = f_findCronBlocker(dataDir);
  if (blocker) return { ok: false, error: blocker.reason };
  const trigger = 'manual';
  const { runId, completion } = f_startRun({ projectRoot, dataDir, task, triggerAt: new Date().toISOString(), trigger });
  completion.catch((error) => console.warn(`定时测试执行失败（${projectRoot}）：`, error));
  return { ok: true, runId, taskId, trigger };
}

// 内部：人工终止运行中的定时测试（SPEC-08）：杀子进程、账本记 aborted（不记通过）
function i_abortCronRun(dataDir) {
  const ledger = f_readLedger(dataDir);
  const running = ledger.runs.find((r) => r && r.status === 'running');
  if (!running) return { ok: false, error: '当前没有运行中的定时测试' };
  const handle = f_ACTIVE.get(dataDir);
  if (handle && handle.runId === running.id) handle.aborted = true;
  try {
    if (handle && handle.child) handle.child.kill('SIGKILL');
  } catch (e) {
    // 子进程可能已自行退出（ESRCH 属预期终态）：记录后照常落账，不影响终止语义
    console.warn('终止定时测试子进程失败（可能已退出）：', e && e.message ? e.message : e);
  }
  const finishedAt = new Date().toISOString();
  const startedMs = Date.parse(running.startedAt || finishedAt);
  running.status = 'aborted';
  running.finishedAt = finishedAt;
  running.durationMs = Number.isFinite(startedMs) ? Math.max(0, Date.parse(finishedAt) - startedMs) : (running.durationMs ?? null);
  running.summary = `已人工终止：${running.summary || '定时测试被人工终止，未等待其自然结束'}`;
  f_saveLedger(dataDir, ledger);
  if (f_ACTIVE.get(dataDir)?.runId === running.id) f_ACTIVE.delete(dataDir);
  return { ok: true, runId: running.id };
}

export {
  i_readTaskConfig,
  i_createCronTask,
  i_updateCronTask,
  i_deleteCronTask,
  i_cronTasksView,
  i_cronGlobalView,
  i_cronRunBlock,
  i_ensureCronLoop,
  i_abortCronRun,
  i_triggerCronRun,
  i_cronIdleCatchUp,
};
