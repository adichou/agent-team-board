// REQ-20261222-006 看板服务单实例互斥——atb.mjs（serve 启动闸门）与 server.mjs（守护启动闸门、
// 登记写入与清除）共用的叶子模块。
// 背景：同一台机器上正式版（全局安装目录启动，缺省 8888）与 beta 版（源码目录启动，缺省 7777）
// 的看板服务此前可以同时运行，各自登记同一批项目——用户在 A 实例看板上操作，实际执行合回的却
// 可能是 B 实例，构建一致性检查也可能探测到错误的实例（根因见条目 README「背景与痛点」）。
// 规格口径（条目 README「检测方式」人工定案）：
//   · 同一时刻本机只允许一个看板服务实例。启动时发现已有实例且端口不同：直接报错退出，报错点名
//     已有实例的端口、进程号、启动时间、构建根与模式（beta / 默认），并给出处理办法；端口相同：
//     行为与现在完全一致（serve 已运行则复用 / 版本过旧自动重启；直接启动 server.mjs 维持
//     EADDRINUSE 报错）。
//   · 发现方式：固定位置的实例登记文件（本机级数据，不随项目走、不进任何仓库的 git）。缺省
//     ~/.agent-team-board/server.json（与项目注册表 projects.json 同级的既有本机数据目录）；
//     环境变量 ATB_SERVER_REGISTRY 覆盖文件位置——测试把登记指到临时目录，不得读写用户真实的
//     登记文件（命名与 ATB_REGISTRY 同类）。
//   · 登记内容（JSON 两空格缩进 + 尾换行，与既有落盘风格一致）：pid（进程号）、port（端口）、
//     buildRoot（构建根）、mode（'beta' | 'default'）、startedAt（启动时间 ISO）、healthUrl
//     （健康检查地址，恒写 127.0.0.1 回环——监听地址可能是 0.0.0.0，探测地址必须可回环访问）。
//   · 写入时机：服务启动成功（listen 回调）后 i_registerServerInstance；正常退出（优雅关停）时
//     i_clearServerRegistration 清除——只清 pid 与自己一致的登记，防止误删后起实例的登记。
//   · 残留登记（登记的进程号已不存在）：视为没有实例，正常启动并覆盖登记。进程存活判定复用
//     confirm-recovery 的 i_instanceAlive（信号 0 存在性 + 进程启动时间辨识 pid 复用，探测不可用
//     时退化为存在性），不复制口径。
//   · 僵死进程（登记进程号存在但不响应健康检查）：按已有实例处理，报错退出并点名进程号、说明
//     它不响应请求；不视为端口空闲，不另起新实例。
//   · 并发原子（规格 4）：登记写入经认领闸（O_EXCL 独占创建的认领锁文件 <登记文件>.lock）串行化
//     ——锁在手后重读登记做最终裁决再原子覆盖（临时文件 + rename），两个启动并发时最终只有一个
//     实例完成登记，另一个报错退出。锁载荷带持有者 pid，持有者死亡后按过期锁接管（core-base 的
//     i_acquireLock 既有口径），进程异常退出留下的认领锁不阻塞后续启动。
// 依赖边界：只依赖 lite 门面与 core-base / confirm-recovery 的既有 i_ 原语（复用锁与存活判定，
// 不复制口径）；不 import core / batch（避免依赖环），与 build-consistency 同为叶子模块。
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import liteHttp from 'litenvi-node/lite-http.mjs';
// 登记读改写的等待原语经 lite-timer 门面：未 mock 原样转发原生定时器，线上行为不变。
import { setTimeout } from 'litenvi-node/lite-timer.mjs';
import path from 'node:path';
import { i_acquireLock, i_releaseLock } from './core-base.mjs';
import { i_instanceAlive } from './confirm-recovery.mjs';

// 登记健康探测超时：本地回环连接拒绝立即返回，超时只覆盖「端口被无关进程监听且不应答」的僵死
// 形态；与 build-consistency 的探测超时同一量级（1.5 秒），不给启动路径增加可感知延迟。
const f_PROBE_TIMEOUT_MS = 1500;
// 认领锁被占用时的重试节奏与上限：正常认领持锁只覆盖「读登记 + 判定 + 写盘」（毫秒级），
// 100ms × 50 次足够穿过并发窗口；耗尽按「拒绝启动」处理——宁可误拒、不可双实例。
const f_CLAIM_RETRY_MS = 100;
const f_CLAIM_RETRY_MAX = 50;
// 认领锁有效窗口：远大于单次认领耗时、远小于人工两次启动的间隔；持有者死亡即刻接管（不等窗口）。
const f_CLAIM_LOCK_STALE_MS = 10_000;

// 内部：实例登记文件路径——环境变量 ATB_SERVER_REGISTRY 优先（测试把登记指到临时目录），
// 未设置时用本机级缺省路径 ~/.agent-team-board/server.json（与 projects.json 同级）。每次调用
// 现取：测试世界同进程多环境，不能在模块加载期固化。
export function i_serverRegistryPath() {
  const override = process.env.ATB_SERVER_REGISTRY;
  if (typeof override === 'string' && override) return override;
  return path.join(os.homedir(), '.agent-team-board', 'server.json');
}

// 私有：登记内容是否可读出有效结论——pid / port / healthUrl 是闸门与报错的最小必需字段；
// 缺失或类型不合法按「无登记」处理（首启自愈，损坏文件不永久阻塞启动，由下次启动覆盖）。
function f_validRegistration(reg) {
  if (!reg || typeof reg !== 'object' || Array.isArray(reg)) return false;
  const pid = Number(reg.pid);
  const port = Number(reg.port);
  if (!Number.isInteger(pid) || pid <= 0) return false;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return false;
  return typeof reg.healthUrl === 'string' && reg.healthUrl.length > 0;
}

// 私有：读取实例登记。文件缺失、损坏或必需字段不合法一律返回 null（调用方按「没有实例」处理，
// 残留与损坏由启动成功后的覆盖写入自愈），读取失败不拖垮启动。
function f_readServerRegistration() {
  let reg = null;
  try {
    reg = JSON.parse(fs.readFileSync(i_serverRegistryPath(), 'utf8'));
  } catch {
    return null;
  }
  return f_validRegistration(reg) ? reg : null;
}

// 私有：对指定地址发一次健康请求——有任何 HTTP 响应（含非 200）即视为「有实例在应答」，
// 连接错误或超时视为不响应（僵死形态）。经 lite-http 门面：生产原样转发 node:http，测试
// mock 后落内存世界，不触真实回环端口。
function f_probeResponds(healthUrl) {
  return new Promise((resolve) => {
    let settled = false;
    const done = (value) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    let request = null;
    try {
      request = liteHttp.request(healthUrl, { method: 'GET', timeout: f_PROBE_TIMEOUT_MS }, (res) => {
        res.resume();
        res.on('end', () => done(true));
        res.on('close', () => done(true)); // 响应中途断开也说明端口上有应答方
      });
      request.on('error', () => done(false)); // 连接拒绝（端口无人听）等
      request.on('timeout', () => {
        request.destroy();
        done(false); // 不应答：僵死形态
      });
      request.end();
    } catch {
      done(false); // 请求构造失败（极端环境）：按不响应处理
    }
  });
}

// 私有：启动裁决——对已有登记给出「放行 / 冲突 / 僵死」结论。端口相同放行（行为与现在完全
// 一致：serve 走既有复用 / 重启分支，直接启动维持 EADDRINUSE 报错）；进程已死视为残留登记放行
// （启动成功后覆盖）；存活但不响应按僵死拒绝；存活且响应、端口不同按冲突拒绝。
async function f_verdictOf(reg, port) {
  if (!reg) return { ok: true };
  if (!i_instanceAlive({ pid: reg.pid, startedAt: reg.startedAt })) return { ok: true }; // 残留登记
  const responds = await f_probeResponds(reg.healthUrl);
  if (!responds) return { ok: false, reason: 'zombie', registration: reg };
  if (Number(reg.port) === Number(port)) return { ok: true };
  return { ok: false, reason: 'conflict', registration: reg };
}

// 内部：启动闸门（atb serve 与 server.mjs 启动前调用）——读实例登记并按 f_verdictOf 裁决。
// 返回 { ok: true }（放行：无登记 / 残留登记 / 同端口已有实例）或 { ok: false, reason:
// 'conflict' | 'zombie', registration }（调用方以 i_instanceGateMessage 取文案报错退出）。
// 本判定是快速失败的预检；并发窗口的最终裁决在 i_registerServerInstance 的认领闸内重做。
export async function i_assertSingleInstance({ port }) {
  return f_verdictOf(f_readServerRegistration(), port);
}

// 私有：模式的展示名——报错点名「启动方式（是否 beta）」（规格口径）；登记缺该字段按未知展示。
function f_modeLabel(mode) {
  if (mode === 'beta') return 'beta（源码启动）';
  if (mode === 'default') return '默认（命令安装启动）';
  return String(mode || '未知');
}

// 私有：字段展示兜底——登记缺失的可选字段（旧版本 / 损坏文件）按「未知」点名，不编造值。
function f_shown(value) {
  return value === undefined || value === null || value === '' ? '未知' : String(value);
}

// 内部：启动裁决的人读报错文案（atb serve 与 server.mjs 两个入口共用，保证两种启动方式的报错
// 一致）。冲突文案点名已有实例的端口、进程号、启动时间、构建根、模式与登记文件位置，并给出
// 处理办法（停掉它，或改为访问它的端口）；僵死文案点名进程号并说明它不响应请求。
export function i_instanceGateMessage(verdict) {
  const reg = verdict.registration || {};
  const registryFile = i_serverRegistryPath();
  if (verdict.reason === 'zombie') {
    return [
      `✗ 看板服务实例登记指向的进程（进程号 ${f_shown(reg.pid)}）存在，但不响应健康检查（僵死进程），本机不能另起新实例。`,
      `  登记内容：端口 ${f_shown(reg.port)}，健康地址 ${f_shown(reg.healthUrl)}（连接失败或超时），登记文件 ${registryFile}。`,
      `  处理办法：确认该进程状态后停止它（kill ${f_shown(reg.pid)}），再重新启动看板服务。`,
    ].join('\n');
  }
  return [
    `✗ 本机已有看板服务实例在运行，同一时刻只允许一个实例，未另起新实例。`,
    `  已有实例：端口 ${f_shown(reg.port)}，进程号 ${f_shown(reg.pid)}，启动于 ${f_shown(reg.startedAt)}，构建根 ${f_shown(reg.buildRoot)}，${f_modeLabel(reg.mode)} 模式。`,
    `  登记文件：${registryFile}`,
    `  处理办法：停掉已有实例（kill ${f_shown(reg.pid)}）后重试；或直接使用它——打开 http://127.0.0.1:${f_shown(reg.port)} ，或让本次命令改用相同端口启动。`,
  ].join('\n');
}

// 私有：登记落盘（两空格缩进 + 尾换行，与既有 JSON 落盘风格一致）——先写同目录临时文件再
// rename 原子替换，读方不会看到半截 JSON。必须在认领闸内调用（见 i_registerServerInstance）。
function f_writeRegistrationAtomic(info) {
  const file = i_serverRegistryPath();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.writing.${info.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify({
    pid: info.pid,
    port: info.port,
    buildRoot: info.buildRoot,
    mode: info.mode,
    startedAt: info.startedAt,
    healthUrl: info.healthUrl,
  }, null, 2)}\n`);
  try {
    fs.renameSync(tmp, file);
  } catch (e) {
    try {
      fs.unlinkSync(tmp);
    } catch (cleanupError) {
      // 临时文件清理失败不掩盖原始错误：留 warn 痕迹，残件由同目录下次写入与人工清理兜底
      console.warn(`实例登记临时文件清理失败（忽略）：${cleanupError && cleanupError.message ? cleanupError.message : cleanupError}`);
    }
    throw e;
  }
}

// 内部：登记本次实例（服务启动成功后调用）。并发原子：认领闸（O_EXCL 锁）内「重读登记 → 最终
// 裁决 → 原子写入」三步串行——两个启动并发时只有先拿到锁的实例完成登记，后到者在锁下读到
// 存活异端口实例即让位（返回冲突），残留 / 损坏登记在锁下被本次实例覆盖。
// 返回 { ok: true }（登记完成）或 { ok: false, reason, registration }（让位，调用方按闸门报错
// 退出）；认领重试耗尽按 reason 'error' 返回，同样拒绝启动——宁可误拒、不可双实例。
export async function i_registerServerInstance(info) {
  const lockPath = `${i_serverRegistryPath()}.lock`;
  for (let attempt = 0; attempt < f_CLAIM_RETRY_MAX; attempt++) {
    // 锁外预检：已有存活异端口实例 / 僵死进程时不必排队，直接让位（快速失败路径）。
    const verdict = await f_verdictOf(f_readServerRegistration(), info.port);
    if (!verdict.ok) return verdict;
    try {
      i_acquireLock(lockPath, f_CLAIM_LOCK_STALE_MS, { owner: 'server-instance', pid: info.pid });
    } catch {
      // 锁被并发认领持有：稍等重读登记（持有者完成写入后本次即可裁决），耗尽按错误让位
      await new Promise((resolve) => setTimeout(resolve, f_CLAIM_RETRY_MS));
      continue;
    }
    try {
      // 锁在手：重读登记做最终裁决（判定与写入在此串行，构成原子认领）
      const freshVerdict = await f_verdictOf(f_readServerRegistration(), info.port);
      if (!freshVerdict.ok) return freshVerdict;
      f_writeRegistrationAtomic(info);
      return { ok: true };
    } finally {
      i_releaseLock(lockPath);
    }
  }
  return { ok: false, reason: 'error', registration: f_readServerRegistration() };
}

// 内部：清除本实例登记（正常退出时调用）。只清 pid 与自己一致的登记——登记已被后起实例覆盖时
// 不动它，防止误删别人的登记让单实例约束失效。清除失败（目录不可写等）不抛出：关停路径无法
// 上抛也没有补救渠道，残留登记由下次启动按「进程已死」自愈。
export function i_clearServerRegistration(pid) {
  const reg = f_readServerRegistration();
  if (!reg || Number(reg.pid) !== Number(pid)) return;
  try {
    fs.unlinkSync(i_serverRegistryPath());
  } catch (e) {
    if (e && e.code === 'ENOENT') return; // 已被并发清除：登记已不在，目标达成
    // 其余清除失败（目录不可写等）留痕不抛：关停路径无法上抛，残留由下次启动按「进程已死」自愈
    console.warn(`实例登记清除失败（残留由下次启动自愈）：${e && e.message ? e.message : e}`);
  }
}
