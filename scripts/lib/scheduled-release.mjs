// REQ-20261210-013 定时发布（服务端事实源）：按周期自动创建发布计划 + 提醒状态查询。
// 触发口径（README SC-3 / SC-4）：自固定锚点 2026-01-03 09:00（周六，看板服务所在机器当地时间）
// 起每 N 周的周六 09:00 一个触发点（N = 设置的周期周数 1～4）；锚点固定，服务重启与设置修改都不
// 改变节奏，只由周期 N 决定稀疏。「到点 / 错过」与定时测试任务同口径——检查时刻落在触发分钟内即
// 到点；触发分钟已过而检查不在该分钟内即错过，错过不补跑（SC-10）。错过跳过的原因按本进程加载
// 时刻与触发分钟先后写准（BUG-20261212-005，同 BUG-20261211-005 口径）：启动前错过 / 运行中未
// 检查到 / 中性表述三态，不断言「服务未运行」。
// 存储：触发留痕 <板根>/runtime/scheduled-release/state.json（缺失 / 损坏按空态处理，不覆盖既有
// 文件；原子写同 cron 账本）；设置分区 runtime/tasks/settings.json 的 scheduledRelease
// { enabled, intervalWeeks }（归一读与保存校验在 task-settings.mjs，缺省启用、每 1 周）。
// 到点自动创建复用 /api/build/candidates 的候选口径（已合入 merged、未被占用、自动关联提交——REQ-20261215-003）
// 与「新建版本」同一数据层（build-store.i_createVersion，版本号自动分配、by='scheduled-release'）；
// 已有未发布定时发布计划不重复创建（SC-9），无候选条目不创建空计划（SC-8）。
// 环境边界（litenvi）：文件走 lite-fs 门面、时钟显式从 lite-timer 导入 Date（REQ-20261212-004
// 起取代「裸名 + 测试注入」做法，与 cron-tasks.mjs 同款；未 t_mock 时 Date 原样转发原生）。
// 因此本文件不得从 node:timers 导入定时器，不得引用 globalThis.Date / Date 构造以外的时钟源；
// 模块加载零副作用（到期检查只经 i_scheduledReleaseTick 显式触发，由看板服务在请求处理前
// 调用，不建常驻定时器）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { Date } from 'litenvi-node/lite-timer.mjs';
import { i_AtbError, i_listItems, i_writeJsonAtomic } from './core-base.mjs';
import { i_loadTaskSettings } from './task-settings.mjs';
import { i_TARGET_BRANCH, i_createVersion, i_isReleased, i_listVersions, i_occupiedItemMap } from './build-store.mjs';
import { i_autoAssociationIndex, i_itemMergedIntoDev, i_resolveMainBranch } from './git-flow.mjs';

// BUG-20261212-005（同 cron-tasks.mjs 的 BUG-20261211-005 口径）：本进程内本模块的加载时刻
// （≈看板服务进程的启动时刻，与到期判定同用一条 Date 时钟线，litenvi 虚拟时钟下同样自洽）。
// 错过跳过写原因时拿它和触发分钟比较：加载时刻晚于触发分钟结束，说明服务进程在触发分钟内还没
// 启动（重启后补判的形态）；否则进程从加载起持续存活到现在（正在执行本次检查的就是它），触发
// 分钟内服务在运行、只是没在那一分钟内检查到。
const f_PROCESS_START_MS = Date.now();

// 私有：自锚点起每 weeks 周一个触发点（周六 09:00 当地时间，锚点固定为 2026-01-03 09:00:00——
// 本地日历构造，不随虚拟 / 真实时钟变化）；返回最近一个不晚于 nowMs 的触发点毫秒，now 早于锚点
// 返回 null。按本地日历日步进（setDate）而非毫秒累加——夏令时切换下「当地 09:00」的毫秒间隔
// 不是恒定 7×24 小时，日历步进才与口径一致。
function f_latestTriggerBefore(nowMs, weeks) {
  const d = new Date(2026, 0, 3, 9, 0, 0, 0);
  let best = d.getTime();
  if (best > nowMs) return null;
  const stepDays = 7 * Math.max(1, Math.min(4, Number(weeks) || 1));
  for (;;) {
    d.setDate(d.getDate() + stepDays);
    const t = d.getTime();
    if (t > nowMs) return best;
    best = t;
  }
}

// ---------- 触发留痕（runtime/scheduled-release/state.json） ----------

function f_stateFile(dataDir) {
  return path.join(dataDir, 'runtime', 'scheduled-release', 'state.json');
}

function f_readJsonSafe(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null; // 缺失或损坏：按空态处理，不覆盖既有文件（与 cron 账本同口径）
  }
}

// 私有：读取留痕（字段缺失 / 形态非法按空值回退；不覆盖既有文件）
function f_readState(dataDir) {
  const j = f_readJsonSafe(f_stateFile(dataDir));
  const obj = j && typeof j === 'object' && !Array.isArray(j) ? j : {};
  return {
    version: 1,
    lastTriggerAt: typeof obj.lastTriggerAt === 'string' ? obj.lastTriggerAt : null,
    lastHandledMinute: typeof obj.lastHandledMinute === 'string' ? obj.lastHandledMinute : null,
    lastCreatedBld: typeof obj.lastCreatedBld === 'string' ? obj.lastCreatedBld : null,
    lastSkip: obj.lastSkip && typeof obj.lastSkip === 'object' && typeof obj.lastSkip.reason === 'string'
      ? { at: typeof obj.lastSkip.at === 'string' ? obj.lastSkip.at : null, reason: obj.lastSkip.reason }
      : null,
  };
}

// 私有：写留痕（lastSkip 为 null 时不含该键——成功创建的留痕不带跳过原因，断言口径 lastSkip 为 undefined）
function f_writeState(dataDir, { lastTriggerAt, lastHandledMinute, lastCreatedBld, lastSkip }) {
  const out = { version: 1, lastTriggerAt, lastHandledMinute, lastCreatedBld };
  if (lastSkip) out.lastSkip = lastSkip;
  fs.mkdirSync(path.dirname(f_stateFile(dataDir)), { recursive: true });
  i_writeJsonAtomic(f_stateFile(dataDir), out);
}

// ---------- 未发布定时发布计划（提醒与去重共用） ----------

// 私有：创建最新的一个未发布定时发布计划（by='scheduled-release' 且按 i_isReleased 口径未发布；
// 已发布 / 已删除的不算——SC-7 提醒消失口径）。没有返回 null。
function f_pendingScheduledPlan(dataDir) {
  const plans = i_listVersions(dataDir)
    .filter((v) => v && v.by === 'scheduled-release' && !i_isReleased(v, dataDir))
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  return plans[0] || null;
}

// ---------- 在途 AI 分析 / AI 开发运行（SC-7 的 activeRun） ----------

// 私有：读运行账本目录里的全部 run.json（目录缺失按空处理；与 cron-tasks 同款只读探测）
function f_readRunDirEntries(dir) {
  let names = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const out = [];
  for (const name of names) {
    const rec = f_readJsonSafe(path.join(dir, name, 'run.json'));
    if (rec) out.push(rec);
  }
  return out;
}

// 私有：认领锁是否新鲜（与 cron-tasks 同款阈值 24 小时；手工 AI 开发的预留记录需新鲜锁佐证才算在途）
const f_CLAIM_LOCK_STALE_MS = 24 * 60 * 60 * 1000;
function f_claimLockFresh(dataDir, itemId) {
  if (!itemId) return false;
  let stat = null;
  try {
    stat = fs.statSync(path.join(dataDir, 'runtime', '.locks', `${itemId}.lock`));
  } catch {
    return false;
  }
  const ageMs = Date.now() - stat.mtimeMs;
  return Number.isFinite(ageMs) && ageMs < f_CLAIM_LOCK_STALE_MS;
}

// 私有：当前在途的 AI 分析 / AI 开发运行（与 cron-tasks f_findCronBlocker 的在途判定同源口径，
// 只读账本不改状态）：refine 取未终态运行、develop 取未终态且非 manual 的运行（manual 预留记录
// 佐以新鲜认领锁）；多路在途时取开始时间最新的一条。无在途返回 null。
function f_activeAgentRun(dataDir) {
  const inFlight = [];
  for (const r of f_readRunDirEntries(path.join(dataDir, 'runtime', 'refine', 'runs'))) {
    if (!['done', 'failed', 'skipped', 'interrupted'].includes(r.phase)) {
      inFlight.push({ kind: 'refine', runId: r.runId || null, at: r.startedAt || r.createdAt || '' });
    }
  }
  const manualReserved = [];
  for (const r of f_readRunDirEntries(path.join(dataDir, 'runtime', 'dispatch', 'runs'))) {
    if (r.executor === 'manual') {
      if (r.phase === 'reserved' && r.itemId) manualReserved.push(r);
      continue;
    }
    if (!['reported', 'blocked', 'failed', 'interrupted', 'skipped', 'returned'].includes(r.phase)) {
      inFlight.push({ kind: 'develop', runId: r.runId || null, at: r.startedAt || r.createdAt || '' });
    }
  }
  for (const r of manualReserved) {
    if (f_claimLockFresh(dataDir, r.itemId)) {
      inFlight.push({ kind: 'develop', runId: r.runId || null, at: r.startedAt || r.createdAt || '' });
    }
  }
  if (!inFlight.length) return null;
  inFlight.sort((a, b) => String(b.at || '').localeCompare(String(a.at || '')));
  const active = inFlight[0];
  if (!active.runId) return null; // 无运行编号的在途记录不作为提醒依据（载荷契约要 runId）
  return { kind: active.kind, runId: active.runId };
}

// ---------- 候选装配（/api/build/candidates 同口径） ----------

// 私有：装配到点创建的候选条目。与候选接口同口径（REQ-20261215-003）：状态为已合入（merged）
// 且关联提交已合回 dev、未被任何版本占用；提交取自动关联集（与候选接口的自动关联规则一致）。
// 无关联提交（自动关联集为空）的条目不进候选——README SC-8 口径（不伪造空提交）。
function f_assembleCandidates(dataDir, projectRoot) {
  const merged = i_itemMergedIntoDev(dataDir, projectRoot);
  const occupied = i_occupiedItemMap(dataDir);
  const assoc = i_autoAssociationIndex(dataDir, projectRoot);
  return i_listItems(dataDir)
    .filter((it) => it && it.status === 'merged' && merged.get(it.id) === true)
    .filter((it) => !occupied.has(it.id))
    .map((it) => {
      const a = assoc.get(it.id);
      return {
        itemId: it.id,
        commits: (a && Array.isArray(a.auto) ? a.auto.map((x) => x.hash) : []).filter(Boolean),
        title: it.title || '',
      };
    })
    .filter((c) => c.commits.length > 0);
}

// ---------- 设置分区读取（归一形态来自 task-settings，缺省启用 / 每 1 周） ----------

function f_releaseConfig(dataDir) {
  const s = i_loadTaskSettings(dataDir).scheduledRelease;
  return { enabled: s.enabled === true, intervalWeeks: s.intervalWeeks };
}

// ---------- 到期检查（看板请求接线）与提醒状态查询 ----------

// 私有：错过跳过留痕原因（BUG-20261212-005，口径同 cron-tasks.mjs 的 BUG-20261211-005 修复）。
// 加载时刻晚于触发分钟结束 = 重启后补判，写「服务启动前已错过」；否则本次检查来自已启动且持续
// 存活的服务进程，写「服务运行中未在触发分钟内检查到」；加载时刻取不到（防御分支，正常不发生）
// 写中性表述。任何形态都不断言「服务未运行」——检查时刻晚于触发分钟本身证明不了服务当时没运行。
function f_skipMissedReason(startedMs, minuteEndMs) {
  if (!Number.isFinite(startedMs)) return '超过触发分钟才检查到，跳过不补跑';
  return startedMs > minuteEndMs ? '服务启动前已错过，跳过不补跑' : '服务运行中未在触发分钟内检查到，跳过不补跑';
}

// 内部：包内协作（server 每个请求路由处理前调用一次）——到期判定与留痕同一次同步完成（与
// i_triggerCronRun 同风格）。幂等且轻量：未启用或没有新触发点时只读两份小文件 + 日期运算即返回；
// 到点 / 错过才装配候选或写留痕（同一触发分钟已处理即不再进入创建分支）。任何失败以 AtbError
// / 其他异常上抛给调用方留痕，不影响本次回包以外的状态。
// 返回 { handled: false } 或 { handled: true, created?: bldId, skipped?: reason }。
function i_scheduledReleaseTick({ projectRoot, dataDir }) {
  if (!dataDir) return { handled: false };
  const cfg = f_releaseConfig(dataDir);
  if (!cfg.enabled) return { handled: false };
  const nowMs = Date.now();
  const currentMinute = Math.floor(nowMs / 60000) * 60000;
  const latest = f_latestTriggerBefore(nowMs, cfg.intervalWeeks);
  if (latest == null) return { handled: false };
  const state = f_readState(dataDir);
  const handledMs = state.lastHandledMinute ? Date.parse(state.lastHandledMinute) : null;
  if (handledMs != null && Number.isFinite(handledMs) && latest <= handledMs) return { handled: false };

  const latestIso = new Date(latest).toISOString();
  // 落点判定：检查时刻在触发分钟内 = 到点；触发分钟已过而检查不在该分钟内 = 错过——留痕跳过、
  // 不补跑（SC-10，对齐定时测试任务口径），把错过的触发点标记已处理，等下一个触发点。
  if (currentMinute !== latest) {
    f_writeState(dataDir, {
      lastTriggerAt: state.lastTriggerAt,
      lastHandledMinute: latestIso,
      lastCreatedBld: state.lastCreatedBld,
      lastSkip: { at: new Date(nowMs).toISOString(), reason: `错过触发点（${latestIso}），${f_skipMissedReason(f_PROCESS_START_MS, latest + 60_000)}` },
    });
    return { handled: true, skipped: '错过触发点不补跑' };
  }

  // 到点：SC-9 优先——已有未发布的定时发布计划则不再新建（避免计划与条目占用越积越多）
  const pending = f_pendingScheduledPlan(dataDir);
  if (pending) {
    f_writeState(dataDir, {
      lastTriggerAt: latestIso,
      lastHandledMinute: latestIso,
      lastCreatedBld: state.lastCreatedBld,
      lastSkip: { at: new Date(nowMs).toISOString(), reason: `已有未发布的定时发布计划 ${pending.id}，不再新建` },
    });
    return { handled: true, skipped: `已有未发布的定时发布计划 ${pending.id}` };
  }

  // 无候选条目不创建空计划（SC-8）：候选接口同口径装配为空 → 留痕跳过，等下一个触发点
  const candidates = f_assembleCandidates(dataDir, projectRoot);
  if (!candidates.length) {
    f_writeState(dataDir, {
      lastTriggerAt: latestIso,
      lastHandledMinute: latestIso,
      lastCreatedBld: state.lastCreatedBld,
      lastSkip: { at: new Date(nowMs).toISOString(), reason: '无候选条目（没有已合入条目，或候选已被其他版本占用）' },
    });
    return { handled: true, skipped: '无候选条目' };
  }

  // 创建（与「新建版本」同一数据层与校验）：版本号自动分配、名称带触发点当天日期、
  // by='scheduled-release'（人工创建的计划 by 为 'board' 等，不参与本功能提醒与去重）
  const day = new Date(latest);
  const pad = (n) => String(n).padStart(2, '0');
  const version = i_createVersion(dataDir, {
    name: `定时发布 ${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`,
    items: candidates,
    targetBranch: projectRoot ? (i_resolveMainBranch(projectRoot) || i_TARGET_BRANCH) : i_TARGET_BRANCH,
    version: null,
    by: 'scheduled-release',
  });
  f_writeState(dataDir, {
    lastTriggerAt: latestIso,
    lastHandledMinute: latestIso,
    lastCreatedBld: version.id,
    lastSkip: null, // 成功创建的留痕不带跳过原因
  });
  return { handled: true, created: version.id };
}

// 内部：包内协作（GET /api/scheduled-release/state 数据层）——提醒状态查询（SC-7）：
// pending = 存在未发布的定时发布计划（取创建最新的一个携带 id / name / createdAt）；activeRun
// 为当前在途的 AI 分析 / AI 开发运行 { kind, runId }（无在途为 null）。已发布 / 已删除的定时
// 发布计划不再提醒（f_pendingScheduledPlan 口径）。
function i_scheduledReleaseState({ dataDir, projectRoot }) {
  if (!dataDir) throw new i_AtbError('看板数据目录不可用：无法查询定时发布状态');
  const pending = f_pendingScheduledPlan(dataDir);
  return {
    pending: !!pending,
    plan: pending ? { id: pending.id, name: pending.name, createdAt: pending.createdAt ?? null } : null,
    activeRun: f_activeAgentRun(dataDir),
  };
}

export { i_scheduledReleaseTick, i_scheduledReleaseState };
