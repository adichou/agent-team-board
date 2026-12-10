// BUG-20261023-001 核验/确认任务实例归属核对 —— 启动恢复与冲突路径共用的恢复原语。
// 背景：BUG-20260915-008 引入的启动恢复（recoverConfirmTasks）对所有 running 任务无归属核对
// 直接标记 interrupted——任何共享注册表的第二实例（含测试服务）启动都会把存活实例正在执行的
// 任务误判为「服务重启中断」。修复口径：
//   · startConfirmTask 落账时为任务绑定执行实例归属（ownerPid + ownerStartedAt，与
//     /api/health 暴露的 pid/startedAt 同源，现场取证口径一致）；
//   · 恢复前先核对归属实例是否仍存活：存活则不动（不误伤）；确认退出才恢复落账；
//   · 历史无归属字段任务（本修复前写入）：无法核对归属，保持既有重启恢复契约（标记
//     interrupted）——其旧进程的过期写回已被 BUG-20260922-004 守卫拦截，不会复活账本；
//   · 冲突路径（同条目 running 拒绝新任务）对归属已退出的遗留任务先恢复再接受，
//     不再永久互斥；归属存活或历史无归属仍保守拒绝。
// 实例存活判定：kill(pid,0) 存在性 + ps 实测进程启动时间与归属记录比对（辨识 PID 复用）；
// 探测不可用（无 ps / 权限 / 平台差异）时退化为存在性判定——宁可漏恢复，不误伤存活实例。
// 自研说明（REQ-20260909-015）：均为 10–30 行进程/文件原语，Node 内置 child_process/fs
// 即可表达，未引入开源依赖。

import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
const { spawnSync } = liteChildProcess;
import { i_readConfirmTasks, i_saveConfirmTask } from './confirm-states.mjs';
import { i_noteConfirmTaskInterrupted } from './confirm-store.mjs';

// 归属启动时间比对的容差：ps lstart 为秒级本地时间，记录侧为毫秒 ISO（进程启动后毫秒内取样），
// 5 秒内视为同一实例（启动耗时远小于该值）；超出即判定 pid 已被其他进程复用。
const START_TIME_TOLERANCE_MS = 5_000;

const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };

// 探测进程实际启动时间（macOS / Linux procps 的 `ps -o lstart=`，LC_ALL=C 固定英文月份）。
// 返回 Date；无法探测（ps 缺失 / 权限 / 输出不可解析）返回 null，调用方退化为存在性判定。
function f_probeProcessStartTime(pid) {
  let r = null;
  try {
    r = spawnSync('ps', ['-p', String(pid), '-o', 'lstart='], {
      encoding: 'utf8', timeout: 5_000, env: { ...process.env, LC_ALL: 'C' },
    });
  } catch {
    return null;
  }
  const out = String((r && r.status === 0 && r.stdout) || '').trim();
  const m = out.match(/^(\w{3})\s+(\w{3})\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})\s+(\d{4})$/);
  if (!m) return null;
  const mon = MONTHS[m[2]];
  if (mon == null) return null;
  const d = new Date(Number(m[7]), mon, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6]));
  return Number.isNaN(d.getTime()) ? null : d;
}

// 归属实例是否仍存活。owner = { pid, startedAt? }：
//   · pid 不存在（ESRCH）→ 不存活；EPERM（存在但非本用户）按存活（无法排除即不误伤）；
//   · 有 startedAt 且 ps 能实测该 pid 启动时间 → 比对（容差内才视为同一实例，辨识 PID 复用）；
//   · 无 startedAt 或无法实测 → 退化为存在性判定（兼容形态 / 探测不可用）。
// 内部协作导出（BUG-20261202-007）：收口复验任务账本（cleanup-tasks）的启动恢复与冲突路径
// 复用同一归属核对原语，口径与核验/确认任务一致。
export function i_instanceAlive(owner) {
  const pid = owner && Number(owner.pid);
  if (!Number.isInteger(pid) || pid <= 1) return false;
  try {
    process.kill(pid, 0);
  } catch (e) {
    if (e && e.code === 'ESRCH') return false;
    // EPERM 等：进程存在，继续按存活处理
  }
  const startedAt = Date.parse(String((owner && owner.startedAt) || ''));
  if (!Number.isFinite(startedAt)) return true;
  const probe = f_probeProcessStartTime(pid);
  if (!probe) return true;
  return Math.abs(probe.getTime() - startedAt) <= START_TIME_TOLERANCE_MS;
}

// 恢复落账：标记 interrupted（带理由）+ 确认记录留痕（缺失时只落任务账本，与既有口径一致）
function f_interruptConfirmTask(dataDir, seeded, { legacy }) {
  const finishedAt = new Date().toISOString();
  const reason = legacy
    ? '服务重启，运行中的核验/确认任务已中断：结果未落账，请重新核验或确认'
    : `原执行实例（pid=${seeded.ownerPid}）已退出，运行中的核验/确认任务已中断：结果未落账，请重新核验或确认`;
  const task = { ...seeded, status: 'interrupted', reason, finishedAt, updatedAt: finishedAt };
  i_saveConfirmTask(dataDir, task);
  try {
    i_noteConfirmTaskInterrupted(dataDir, task.itemId, reason);
  } catch (error) {
    console.error(`确认记录中断留痕失败（不阻断恢复，任务账本已标记）：${error.message}`); // 确认记录缺失时内部静默返回 false，走到此处为存储读写失败
  }
  return task;
}

// 启动恢复（server.mjs onListening 对注册表各项目调用，签名与语义延续 BUG-20260915-008）：
// 遍历任务账本 running 记录——归属实例存活则跳过（不误伤），确认退出才恢复落账；
// 历史无归属记录保持既有兼容中断口径。返回恢复条数。
export function i_recoverConfirmTasks(dataDir) {
  const ledger = i_readConfirmTasks(dataDir);
  let recovered = 0;
  for (const seeded of Object.values(ledger.tasks)) {
    if (!seeded || seeded.status !== 'running') continue;
    const legacy = seeded.ownerPid == null;
    if (!legacy && i_instanceAlive({ pid: seeded.ownerPid, startedAt: seeded.ownerStartedAt })) continue;
    f_interruptConfirmTask(dataDir, seeded, { legacy });
    recovered++;
  }
  return recovered;
}

// 冲突路径单条恢复（startConfirmTask 同条目互斥时调用）：仅当任务归属实例已确认退出时
// 恢复落账并返回 true（调用方继续接受新任务）；历史无归属或归属存活返回 false（保持互斥）。
export function i_recoverAbandonedConfirmTask(dataDir, task) {
  if (!task || task.status !== 'running' || task.ownerPid == null) return false;
  if (i_instanceAlive({ pid: task.ownerPid, startedAt: task.ownerStartedAt })) return false;
  f_interruptConfirmTask(dataDir, task, { legacy: false });
  return true;
}
