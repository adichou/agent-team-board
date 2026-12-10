// BUG-20261202-007 收口复验异步任务账本（worktree-cleanup 后台任务）。
// 背景：看板服务处理 POST /api/item/<编号>/worktree-cleanup 时曾同步执行 lint 与登记用例
//（spawnSync），lint 跑多久整个看板服务就停多久。改为异步任务后：接口立即返回任务句柄，
// 复验在后台执行，阶段（lint / test）与结论落本账本供页面轮询；同条目互斥（running 期间重复
// 请求返回进行中冲突，不启动第二次复验）；服务重启时遗留 running 任务按实例归属核对后标记
// interrupted（复验不记成通过，「收口待处理」不关闭，条目可直接再次复验）。
// 存储：<dataDir>/runtime/workspaces/cleanup-tasks.json → { version, tasks: { [itemId]: task } }
//（每条目仅最近一次任务；与工作区记录同目录，应用数据不进 git）。
// 本模块被 server.mjs 引用，只依赖 lite-fs 与 node:path，不反向 import 业务模块（避免循环依赖）。

import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { i_instanceAlive } from './confirm-recovery.mjs';

// 私有：账本文件路径。
function f_ledgerFile(dataDir) {
  return path.join(dataDir, 'runtime', 'workspaces', 'cleanup-tasks.json');
}

// 私有：整文件原子写。
function f_writeLedger(dataDir, ledger) {
  const file = f_ledgerFile(dataDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(ledger, null, 2) + '\n');
  fs.renameSync(tmp, file);
}

// 私有：读账本（缺失或损坏按空账本处理，任务面优雅降级为无任务）。
function f_readCleanupTasks(dataDir) {
  try {
    const ledger = JSON.parse(fs.readFileSync(f_ledgerFile(dataDir), 'utf8'));
    return ledger && typeof ledger === 'object' && ledger.tasks ? ledger : { version: 1, tasks: {} };
  } catch {
    return { version: 1, tasks: {} };
  }
}

// 内部：保存一条任务（每条目仅保留最近一次）。
export function i_saveCleanupTask(dataDir, task) {
  const ledger = f_readCleanupTasks(dataDir);
  ledger.version = 1;
  ledger.tasks[task.itemId] = task;
  f_writeLedger(dataDir, ledger);
}

// 内部：读条目最近一次收口复验任务；没有返回 null。
export function i_cleanupTaskOf(dataDir, itemId) {
  return f_readCleanupTasks(dataDir).tasks[itemId] || null;
}

// 私有：恢复落账——标记 interrupted（带理由）。只动任务账本，不改工作区记录：复验不记成通过，
// 「收口待处理」保持原状，条目可直接再次复验。
function f_interruptCleanupTask(seeded, { legacy }) {
  const finishedAt = new Date().toISOString();
  const reason = legacy
    ? '服务重启，进行中的收口复验已中断：结果未落账，未记通过，可重新发起复验'
    : `原执行实例（pid=${seeded.ownerPid}）已退出，进行中的收口复验已中断：结果未落账，未记通过，可重新发起复验`;
  return { ...seeded, status: 'interrupted', reason, finishedAt, updatedAt: finishedAt };
}

// 启动恢复（server.mjs onListening 对注册表各项目调用，与核验/确认任务恢复同口径）：
// 遍历账本 running 记录——归属实例存活则跳过（不误伤共享注册表的其它实例），确认退出才标记
// interrupted；历史无归属字段的任务（本修复前写入）保持重启恢复契约，直接标记中断。
export function i_recoverCleanupTasks(dataDir) {
  const ledger = f_readCleanupTasks(dataDir);
  let recovered = 0;
  for (const seeded of Object.values(ledger.tasks)) {
    if (!seeded || seeded.status !== 'running') continue;
    const legacy = seeded.ownerPid == null;
    if (!legacy && i_instanceAlive({ pid: seeded.ownerPid, startedAt: seeded.ownerStartedAt })) continue;
    i_saveCleanupTask(dataDir, f_interruptCleanupTask(seeded, { legacy }));
    recovered++;
  }
  return recovered;
}

// 内部：同条目互斥冲突路径的恢复（发起新任务时对遗留 running 先核对归属）：仅当归属实例已
// 确认退出时恢复落账并返回 true（调用方继续接受新任务）；历史无归属或归属存活返回 false。
// self = { pid, startedAt }（本服务实例身份，server 启动时固定）：任务归属就是本实例时必然
// 存活——不依赖系统进程探测（lite 世界 / 测试沙箱里进程探测不可靠），直接判互斥冲突。
export function i_recoverAbandonedCleanupTask(dataDir, task, self = null) {
  if (!task || task.status !== 'running' || task.ownerPid == null) return false;
  if (self && Number(task.ownerPid) === Number(self.pid) && String(task.ownerStartedAt || '') === String(self.startedAt)) return false;
  if (i_instanceAlive({ pid: task.ownerPid, startedAt: task.ownerStartedAt })) return false;
  i_saveCleanupTask(dataDir, f_interruptCleanupTask(task, { legacy: false }));
  return true;
}
