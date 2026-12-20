// BUG-20261203-005 看板偶发长时间停在加载中：诊断日志内核。
// 三类记录统一写 <板根>/runtime/logs/perf.log（JSON 行，本地留存不进 git），同时在服务终端输出：
// - kind:"request" 慢请求：口径为「收到请求到 handler 写完回包」（处理耗时，不含网络投递——
//   litenvi-node 内存服务在回包投递完成后无 finish/close 观测点，端到端耗时由浏览器侧
//   window.boardPerf 的 requestMs 覆盖）。
// - kind:"cmd" 同步命令：服务进程内经 liteChildProcess.spawnSync 执行的外部命令，记录命令可读串、
//   耗时与关联请求 ID（在处理请求期间执行的命令；无请求上下文时为 null）。
// - kind:"block" 服务阻塞：1 秒一次心跳定时器，实际触发晚于预期且超出阈值时记录起止与时长。
// 阈值默认 200 毫秒，环境变量 ATB_PERF_THRESHOLD_MS 覆盖（0 = 全部记录，供验证与现场调参）。
import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
// 心跳定时器显式走 lite-timer 门面（REQ-20261212-004）：未 t_mock 时原样转发原生 setInterval，
// 测试冻结时钟后心跳只在 t_advanceMs 推进时触发。
import { setInterval } from 'litenvi-node/lite-timer.mjs';
import { i_dataDirFrom } from './core-base.mjs';

// 阈值每次记录时读取：现场可用环境变量随时调参，无需重启即对新记录生效。
function f_thresholdMs() {
  const v = Number(process.env.ATB_PERF_THRESHOLD_MS);
  return Number.isFinite(v) && v >= 0 ? v : 200;
}

// 日志路径：板根（向上查找 agent-team-board/data|runtime，对齐 core-base 口径）下的
// runtime/logs/perf.log。启动目录所在项目尚未初始化看板时返回 null、不落盘（BUG-20261209-001）：
// 「看板是否已初始化」正是按 agent-team-board/data 或 runtime 是否存在来判定的，初始化前在这里
// 建出 runtime 目录会让项目被认成已初始化（初始化入口消失、目录里多出未忽略的文件）。这段时间的
// 记录只在服务终端输出，看板初始化完成后开始落盘。
function f_logPath() {
  const boardRoot = i_dataDirFrom(liteProcess.cwd());
  return boardRoot ? path.join(boardRoot, 'runtime', 'logs', 'perf.log') : null;
}

// 落盘一行 JSON 并在终端输出人读一行；写失败只报错不抛——诊断日志不能反过来影响服务。
function f_append(record) {
  const file = f_logPath();
  if (file) {
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.appendFileSync(file, `${JSON.stringify(record)}\n`);
    } catch (e) {
      console.error(`[perf] perf.log 写入失败（不影响服务）：${e && e.message ? e.message : e}`);
    }
  }
  console.log(`[perf] ${JSON.stringify(record)}`);
}

// 请求上下文：AsyncLocalStorage 让处理链路上的同步命令（spawnSync）能取到当前请求 ID，
// 不用逐层传参；请求间经 await 交错也各自隔离。
const f_requestStorage = new AsyncLocalStorage();

// 内部：包内协作（server.mjs 经 i_beginPerfRequest 间接使用；本模块内共用）。
const f_requests = new Map(); // requestId → { method, path, started }

// 外部接口注释占位：本模块只被 server.mjs（服务入口）导入，属包内协作，导出面一律 i_ 前缀。

// 开始一次请求计时：生成请求 ID，登记计时起点；由 server.mjs 在跨站防护前调用。
// 返回 requestId；调用方负责把它写进 x-request-id 响应头并随后调用 i_endPerfRequest。
export function i_beginPerfRequest(method, pathname) {
  const requestId = crypto.randomUUID();
  f_requests.set(requestId, { method, path: pathname, started: Date.now() });
  return requestId;
}

// 在当前请求上下文中执行派发链：链路上同步命令的记录会携带该请求 ID。
export function i_runInRequest(requestId, fn) {
  return f_requestStorage.run({ requestId }, fn);
}

// 结束一次请求：耗时 = 收到请求到本函数被调用（res.end 包装点，即 handler 写完回包）；
// 超阈值写 kind:"request" 记录。路径不含项目查询参数（server.mjs 传入的已是纯 pathname）。
export function i_endPerfRequest(requestId, status) {
  const req = f_requests.get(requestId);
  if (!req) return;
  f_requests.delete(requestId);
  const ms = Date.now() - req.started;
  if (ms < f_thresholdMs()) return;
  f_append({
    kind: 'request',
    at: new Date().toISOString(),
    requestId,
    method: req.method,
    path: req.path,
    status,
    ms,
  });
}

// 私有：记录一次同步外部命令耗时；超阈值写 kind:"cmd" 记录，请求 ID 取自当前异步上下文。
function f_recordSyncCommand(command, ms) {
  if (ms < f_thresholdMs()) return;
  const requestId = f_requestStorage.getStore()?.requestId ?? null;
  f_append({
    kind: 'cmd',
    at: new Date().toISOString(),
    command,
    ms,
    requestId,
  });
}

// 包内接口：异步查询降级留痕（BUG-20261219-013）——提交状态索引的 git log 改走异步子进程后，
// 查询失败 / 超时只降级为仅账本聚合（不再冻结服务），但现场排障需要知道当次索引不完整，
// 写 kind:"degrade" 记录（命令、原因；请求 ID 取自当前异步上下文，无请求上下文时为 null）。
export function i_noteQueryDegradation(command, reason) {
  f_append({
    kind: 'degrade',
    at: new Date().toISOString(),
    command,
    reason,
    requestId: f_requestStorage.getStore()?.requestId ?? null,
  });
}

// 服务启动时安装同步命令观测：包装 liteChildProcess.spawnSync（业务模块都在调用点经门面对象
// 动态取方法，包装后全部调用点统一获得计时与记录；分派行为不变，只加观测）。幂等。
export function i_installSyncCommandLogging() {
  if (liteChildProcess.spawnSync.atbPerfWrapped) return;
  const f_realSpawnSync = liteChildProcess.spawnSync.bind(liteChildProcess);
  const f_wrappedSpawnSync = (file, args, options) => {
    const started = Date.now();
    try {
      return f_realSpawnSync(file, args, options);
    } finally {
      f_recordSyncCommand([file, ...(Array.isArray(args) ? args.map(String) : [])].join(' '), Date.now() - started);
    }
  };
  f_wrappedSpawnSync.atbPerfWrapped = true;
  liteChildProcess.spawnSync = f_wrappedSpawnSync;
}

// 服务启动时开启阻塞心跳：1 秒一次；某次触发比计划时点晚且超出阈值，写 kind:"block" 记录
// （start=计划触发时点，end=实际触发时点，ms=被拖延的时长，即服务不能响应请求的近似时长）。
export function i_startPerfBlockWatch() {
  const f_INTERVAL_MS = 1000;
  let f_nextTickAt = Date.now() + f_INTERVAL_MS;
  const f_timer = setInterval(() => {
    const now = Date.now();
    const delay = now - f_nextTickAt;
    f_nextTickAt = now + f_INTERVAL_MS;
    if (delay >= f_thresholdMs()) {
      f_append({
        kind: 'block',
        at: new Date().toISOString(),
        start: new Date(now - delay).toISOString(),
        end: new Date(now).toISOString(),
        ms: delay,
      });
    }
  }, f_INTERVAL_MS);
  f_timer.unref?.(); // 心跳不独自拖住进程退出（服务存活由监听 socket 决定）
}
