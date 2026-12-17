// agent-team-board 核心基础层（REQ-20261031-001 依赖循环治理）：
// 从 core.mjs 下沉的共享工具与存储 I/O 原语（错误类型、锁、原子写、状态读取、条目定位、
// 目录布局常量与文档顺序口径）。本模块是依赖图叶子——只依赖 node: 内置与 lite-fs 门面，
// 不导入任何 lib 同伴；core（编排层）与各 store/flow 模块单向依赖本模块，消除
// core ↔ batch/git-flow/task-settings/litenvi-policy/confirm-store/legacy-recovery 的环。
import crypto from 'node:crypto';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// REQ-20260916-007 目录布局：项目根 agent-team-board/ 板根，下分 data/（用户数据）与
// runtime/（应用数据）。DATA_REL_DIR 语义 = 板根相对路径（server wouldWrite 与错误提示口径）。
export const i_BOARD_REL_DIR = 'agent-team-board';
export const i_DATA_REL_DIR = i_BOARD_REL_DIR;
export const i_LEGACY_DATA_REL_DIR = path.join('docs', 'agent-team-board'); // 仅供迁移入口识别，运行期不再使用
// 根 .gitignore 的唯一忽略规则（REQ-20260916-007 忽略规则极简化）
const f_RUNTIME_IGNORE_LINE = `${i_BOARD_REL_DIR}/runtime/`;
// 板根 → 项目根（旧布局 dataDir 位于 root/docs/agent-team-board 需上跳两级；
// 新布局板根为 root/agent-team-board，仅上跳一级）
export function i_projectRootOfBoard(boardRoot) {
  return path.resolve(boardRoot, '..');
}
const f_DOC_ORDER = ['README.md', 'design.md', 'test-cases.md', 'test-report.md'];
// BUG-20260918-003 留痕文档（confirmations.md / decisions.md）属应用数据：已迁 runtime/ 域，
// 不再是条目文档——目录内如遇存量遗留也不得进详情页签与全局搜索（orderedDocs 是唯一口径源）。
const f_TRACE_DOC_NAMES = new Set(['confirmations.md', 'decisions.md']);
export class i_AtbError extends Error {}

let __actorNameCache = null;
// 会话名解析（REQ-20260901-005）：显式传入优先 → 环境会话 ID → 可读缺省名（前缀-MMDD-4位随机，进程内缓存）
// 缺省名不再产生裸 terminal；前缀取 ATB_AGENT_NAME（如 zcode / codex），缺省 atb。
function f_resolveActorName(explicit) {
  if (explicit) return explicit;
  const envSession = process.env.ZCODE_SESSION_ID || process.env.CLAUDE_SESSION_ID;
  if (envSession) return envSession;
  if (!__actorNameCache) {
    const prefix = (process.env.ATB_AGENT_NAME || 'atb').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'atb';
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const suffix = crypto.randomBytes(2).toString('hex');
    __actorNameCache = `${prefix}-${p(d.getMonth() + 1)}${p(d.getDate())}-${suffix}`;
  }
  return __actorNameCache;
}
export function i_actor() {
  return f_resolveActorName(null);
}
export function i_localDateStamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
}
export function i_readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}
export function i_writeJsonAtomic(file, obj) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n');
  fs.renameSync(tmp, file);
}
// REQ-20260916-007：条目实时状态移出条目目录，落 runtime/status/<ID>.json（平铺按单存放，
// 编号全局唯一）。readStatus/writeStatus 保持「条目目录」入参签名（全仓 35 处调用零改动）：
// 以条目目录 basename 为编号，向上有界查找含 runtime 子目录的祖先定位板根。
function f_boardRootFromItemDir(itemDir) {
  let dir = path.resolve(itemDir);
  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, 'runtime'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
  return null;
}
export function i_statusFileOfItemDir(itemDir) {
  const board = f_boardRootFromItemDir(itemDir);
  return board
    ? path.join(board, 'runtime', 'status', `${path.basename(itemDir)}.json`)
    : path.join(itemDir, 'status.json'); // 布局外兜底（理论不可达：initData 必建 runtime）
}
export function i_readStatus(dir) {
  const st = i_readJson(i_statusFileOfItemDir(dir));
  if (!st || !st.id || !st.status) {
    throw new i_AtbError(`${dir} 缺少合法的状态文件（runtime/status/${path.basename(dir)}.json）`);
  }
  return st;
}
// 向上查找板根：存在 agent-team-board/data 或 agent-team-board/runtime 即认定已初始化
// （REQ-20260916-007 新布局唯一口径；旧布局 docs/agent-team-board 仅由 atb migrate 识别）。
export function i_dataDirFrom(cwd) {
  if (process.env.ATB_DIR) return path.resolve(process.env.ATB_DIR);
  let dir = path.resolve(cwd);
  for (;;) {
    const board = path.join(dir, i_BOARD_REL_DIR);
    if (fs.existsSync(path.join(board, 'data')) || fs.existsSync(path.join(board, 'runtime'))) {
      return board;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
// 根 .gitignore 幂等追加唯一忽略规则（REQ-20260916-007 忽略规则极简化）。
// initData / 迁移 / 运行期账本写入前调用，返回是否发生修改。
export function i_ensureRuntimeIgnore(projectRoot) {
  const gi = path.join(projectRoot, '.gitignore');
  let cur = '';
  try { cur = fs.readFileSync(gi, 'utf8'); } catch { cur = ''; } // .gitignore 不存在：按空文件处理（首次初始化自愈）
  if (cur.split('\n').includes(f_RUNTIME_IGNORE_LINE)) return false;
  fs.writeFileSync(gi, cur.replace(/\n*$/, cur ? '\n' : '') + f_RUNTIME_IGNORE_LINE + '\n');
  return true;
}
// 私有（BUG-20261217-011）：锁持有者进程是否已死——有限有效期的锁，载荷里有合法 pid 且信号 0
// 探测不到该进程（ESRCH）时视为持有者已死：残留锁（如收口锁持有者被 kill -9）不必等 TTL、
// 不必人工删锁。Infinity 有效期的锁（impl.lock 家族，约定「不因过期自动接管」）与无合法 pid
// 的锁不参与接管；探测抛 EPERM（进程存在但不可探测）或其他异常按存活处理：宁可误占、不可误接管。
function f_lockHolderIsDead(staleMs, holder) {
  if (!Number.isFinite(staleMs)) return false;
  const pid = holder?.pid;
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return false; // 探测成功：进程存活，不接管
  } catch (error) {
    return error.code === 'ESRCH'; // 已不存在才接管；EPERM 等按存活处理
  }
}
export function i_acquireLock(lockPath, staleMs, payload) {
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  const body = JSON.stringify(payload);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const fd = fs.openSync(lockPath, 'wx');
      fs.writeFileSync(fd, body);
      fs.closeSync(fd);
      return;
    } catch (e) {
      if (e.code !== 'EEXIST') throw e;
      let st = null;
      let holder = null;
      try {
        st = fs.statSync(lockPath);
        holder = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
      } catch (error) {
        // 锁文件在 EEXIST 与读取之间被并发释放或损坏（罕见竞态）：保留已读到部分，按空态继续
        console.warn(`锁持有者信息读取失败（按空态继续）：${error.message}`);
      }
      const age = st ? Date.now() - st.mtimeMs : Infinity;
      const expired = age > staleMs || f_lockHolderIsDead(staleMs, holder);
      if (expired) {
        // ENOENT：锁已被并发释放，视为已清理；其余失败记录不阻断重试
        try { fs.unlinkSync(lockPath); } catch (error) { if (error.code !== 'ENOENT') console.warn(`过期锁清理失败（忽略）：${error.message}`); }
        continue;
      }
      throw new i_AtbError(
        `锁被占用：${path.basename(lockPath)}（持有者 ${holder?.owner || holder?.pid || '未知'}，` +
        `${Math.round(age / 1000)} 秒前）`
      );
    }
  }
  throw new i_AtbError(`获取锁失败：${lockPath}`);
}
export function i_releaseLock(lockPath) {
  // ENOENT：锁已不存在，视为释放完成（幂等）；其余失败记录不阻断，残留由过期清理兜底
  try { fs.unlinkSync(lockPath); } catch (error) { if (error.code !== 'ENOENT') console.warn(`认领锁删除失败（忽略）：${error.message}`); }
}
export function i_readImplLockIfExists(dataDir) {
  try {
    const j = JSON.parse(fs.readFileSync(path.join(dataDir, 'runtime', '.locks', 'impl.lock'), 'utf8'));
    return j && typeof j === 'object' ? j : null;
  } catch {
    return null;
  }
}
// 失败待核对占用（BUG-20260906-003）：failed 且 safeToContinue=false 的回执不释放项目实施占用，
// 而是把锁标记为 attention（项目暂停）。所有实施入口（含原锁属主）都不得再开工，
// 直到人工核对遗留改动后执行 atb loop resume 解除（BUG-20261216-004：解除入口为 loop 专用，
// 旧的批次「暂停→恢复」入口已随批次机制移除）。
// REQ-20260914-001：attentionKind='confirm' 曾用于自动提交不完整挂起（待人工确认提交）。
// REQ-20261129-001 起挂起不再写这种占用（只挂起该条目的收口，队列继续）；这里保留对升级前
// 存量占用的识别——人工确认并继续后由 resumeAfterConfirm 解除。
export function i_implAttentionError(impl) {
  if (impl.attentionKind === 'confirm') {
    return new i_AtbError(
      `项目已挂起：${impl.itemId || '条目'} 自动提交不完整` +
      `${impl.attentionReason ? `（${impl.attentionReason}）` : ''}，待人工确认提交；` +
      '请到 Status Board 任务页「待人工确认」核对差异并确认后继续，队列与认领在确认通过后恢复'
    );
  }
  // BUG-20261216-004：提示定位到来源运行编号与条目（不再出现「批次 未知」这类无效定位），
  // 出口指向真实存在的 atb loop resume（人工核对遗留改动后执行，幂等）。
  return new i_AtbError(
    `项目已暂停：运行 ${impl.runId || '未知'} 的 ${impl.itemId || '条目'} 实施失败` +
    `${impl.attentionReason ? `（${impl.attentionReason}）` : ''}，无法确认工作区可继续；` +
    '请先到 Status Board「AI 开发」核对遗留改动，再执行 atb loop resume --reason "核对结论" 解除项目占用'
  );
}
// ---------- 开发并发（REQ-20261212-001）：实施互斥的计数信号量 ----------
// 并发度 > 1 时，单一 impl.lock 换成「并发位」：每个在途开发运行在 runtime/.locks/impl-slots/
// 下各占一个文件，位数为并发上限。并发位与 impl.lock 共用同一套归属字段（kind / owner /
// runId / itemId），释放与 attention 判定按同一谓词处理两者。并发位登记与容量判断在
// impl-sem.lock 这把短锁内完成，两个领取同时到达时不会一起挤进最后一个名额。
const f_DEV_PARALLEL_LIMIT = 3;
// REQ-20261216-003：开发并发度可配置后的合法上限（任务设置 concurrency.develop 与旧派发设置
// 通道共用 1～10；f_DEV_PARALLEL_LIMIT 保留为缺省值口径）
const f_DEV_PARALLEL_MAX = 10;
const f_IMPL_SEM_STALE_MS = 30_000;
// 未写运行编号的并发位：领取进程若在登记后崩溃，超过这个时长按失效清理
const f_IMPL_SLOT_UNSTAMPED_TTL_MS = 60_000;
const f_implSlotsDir = (dataDir) => path.join(dataDir, 'runtime', '.locks', 'impl-slots');
const f_implSemLockPath = (dataDir) => path.join(dataDir, 'runtime', '.locks', 'impl-sem.lock');
// 私有：读 JSON 设置文件；文件缺失或 JSON 损坏按 null 处理（显式预期失败，不走吞错）。
function f_readSettingJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null; // 缺失 / 损坏按「未设置」处理
  }
}
// 内部：读开发并发度生效值（REQ-20261216-003）。优先级：
// ① 任务设置 runtime/tasks/settings.json 的 concurrency.develop（显式保存过的 1～10 整数）；
// ② 分区在但 develop 损坏（非法形态或越界）→ 按默认 3 回退（不透出脏值）；
// ③ 任务设置未保存（分区缺失或子键缺失）→ 沿用存量派发设置 codex.devConcurrency（维持现状，
//    校验上限同步放宽到 10）；两处都未设置按默认 3。
// 任务设置按原文读取（不读归一形态）：归一读会把缺省透出成已保存 3，无法区分「已保存」与
// 「未保存」，会悄悄压过②③两段回退链。整数校验口径与 task-settings 的 concurrency 归一一致。
export function i_devConcurrency(dataDir) {
  const saved = f_readSettingJson(path.join(dataDir, 'runtime', 'tasks', 'settings.json'));
  const c = saved && typeof saved.concurrency === 'object' && !Array.isArray(saved.concurrency) ? saved.concurrency : null;
  if (c) {
    if (Number.isInteger(c.develop) && c.develop >= 1 && c.develop <= f_DEV_PARALLEL_MAX) return c.develop;
    if (c.develop !== undefined && c.develop !== null) return f_DEV_PARALLEL_LIMIT; // 分区在但 develop 损坏：回退默认 3
  }
  // 未保存：存量派发设置旧值（REQ-20261212-001 引入；上限随 REQ-20261216-003 放宽到 10）
  const dispatch = f_readSettingJson(path.join(dataDir, 'runtime', 'dispatch', 'settings.json'));
  const value = dispatch && dispatch.codex ? dispatch.codex.devConcurrency : null;
  return Number.isInteger(value) && value >= 1 && value <= f_DEV_PARALLEL_MAX ? value : f_DEV_PARALLEL_LIMIT;
}
// 私有：全部并发位（含已失效待清理的）。
function f_readImplSlots(dataDir) {
  const dir = f_implSlotsDir(dataDir);
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.lock')) continue;
    try {
      const slot = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
      if (slot && typeof slot === 'object') out.push(slot);
    } catch {
      continue; // 写入中途被读到：按不存在处理，下一次读取自愈
    }
  }
  return out.sort((a, b) => String(a.at || '').localeCompare(String(b.at || '')));
}
const f_RUN_DONE_PHASES = new Set(['reported', 'blocked', 'failed', 'returned', 'interrupted', 'skipped']);
// 私有：运行是否仍在途——运行账本（runtime/dispatch/runs/<运行编号>/run.json）存在且未到终态
//（已回执 reported / blocked / failed / returned、已中断、已出局都不算在途）。
function f_runInFlight(dataDir, runId) {
  try {
    const run = JSON.parse(fs.readFileSync(path.join(dataDir, 'runtime', 'dispatch', 'runs', runId, 'run.json'), 'utf8'));
    return Boolean(run && run.runId) && !f_RUN_DONE_PHASES.has(run.phase);
  } catch {
    return false;
  }
}
// 有效并发位：已登记运行编号的按运行记录是否在途判定；未登记的只在其后立即写入的宽限期内有效。
export function i_listImplSlots(dataDir) {
  const now = Date.now();
  return f_readImplSlots(dataDir).filter((slot) => (slot.runId
    ? f_runInFlight(dataDir, slot.runId)
    : now - Date.parse(slot.createdAt || '') < f_IMPL_SLOT_UNSTAMPED_TTL_MS));
}
// 私有：写一个并发位。
function f_writeImplSlot(dataDir, slot) {
  fs.mkdirSync(f_implSlotsDir(dataDir), { recursive: true });
  fs.writeFileSync(path.join(f_implSlotsDir(dataDir), `${slot.token}.lock`), JSON.stringify(slot));
}
// 占用一个并发位：容量未满时登记并返回该位，已满返回 null（holders 为当前在途清单）。
// 只在并发度 > 1 时调用；并发度 = 1 沿用单一 impl.lock。
export function i_acquireImplSlot(dataDir, { owner, limit }) {
  i_acquireLock(f_implSemLockPath(dataDir), f_IMPL_SEM_STALE_MS, { pid: process.pid, at: new Date().toISOString() });
  try {
    // 失效的并发位（运行已收尾或登记后崩溃）在占用时顺手清掉，不占名额
    const live = i_listImplSlots(dataDir);
    const liveTokens = new Set(live.map((slot) => slot.token));
    for (const slot of f_readImplSlots(dataDir)) {
      if (liveTokens.has(slot.token)) continue;
      try {
        fs.unlinkSync(path.join(f_implSlotsDir(dataDir), `${slot.token}.lock`));
      } catch (error) {
        if (error.code !== 'ENOENT') console.warn(`失效并发位清理失败（忽略）：${error.message}`);
      }
    }
    if (live.length >= limit) return { slot: null, holders: live };
    const now = new Date().toISOString();
    const slot = { kind: 'loop', owner, at: now, createdAt: now, token: crypto.randomBytes(8).toString('hex') };
    f_writeImplSlot(dataDir, slot);
    return { slot, holders: live };
  } finally {
    i_releaseLock(f_implSemLockPath(dataDir));
  }
}
// 内部：给并发位补写运行归属（预留成功后调用，认领时据此放行属主本人）。
export function i_stampImplSlot(dataDir, token, extra) {
  const file = path.join(f_implSlotsDir(dataDir), `${token}.lock`);
  try {
    const cur = JSON.parse(fs.readFileSync(file, 'utf8'));
    fs.writeFileSync(file, JSON.stringify({ ...cur, ...extra }));
  } catch (error) {
    console.warn(`并发位补写失败（忽略）：${error.message}`); // 只影响冲突提示详略，不影响互斥
  }
}
// 条目是否有一条属于该属主的并发位（loop 预留后属主认领时据此跳过单一实施锁）。
export function i_implSlotOf(dataDir, itemId, owner) {
  return i_listImplSlots(dataDir).find((s) => s.owner === owner && s.itemId === itemId) || null;
}
// 按谓词释放并发位。
export function i_releaseImplSlots(dataDir, pred) {
  for (const slot of f_readImplSlots(dataDir)) {
    if (!pred(slot)) continue;
    try {
      fs.unlinkSync(path.join(f_implSlotsDir(dataDir), `${slot.token}.lock`));
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn(`并发位释放失败（忽略）：${error.message}`); // 已不存在视为已释放
    }
  }
}
// 供各实施入口（批次 next 等）在占用实施互斥前检查：attention 期间一律拒绝
export function i_assertNoImplAttention(dataDir) {
  const impl = i_readImplLockIfExists(dataDir);
  if (impl && impl.attention) throw i_implAttentionError(impl);
}
export const i_ID_RE = /^(REQ|BUG)-\d{8}-\d{3,}$/;
export function i_resolveItemDir(dataDir, id) {
  if (typeof id !== 'string' || !i_ID_RE.test(id)) {
    throw new i_AtbError(`非法编号：${id}（形如 REQ-YYYYMMDD-NNN / BUG-YYYYMMDD-NNN）`);
  }
  const type = id.startsWith('REQ') ? 'requirement' : 'bug';
  const topDir = path.join(dataDir, 'data', type === 'requirement' ? 'requirements' : 'bugs', id);
  if (fs.existsSync(topDir)) return { dir: topDir, type, nested: false };
  if (type === 'bug') {
    const reqRoot = path.join(dataDir, 'data', 'requirements');
    if (fs.existsSync(reqRoot)) {
      for (const name of fs.readdirSync(reqRoot)) {
        const d = path.join(reqRoot, name, 'bugs', id);
        if (fs.existsSync(d)) return { dir: d, type, nested: true };
      }
    }
  }
  throw new i_AtbError(`找不到 ${id}（可用 atb list 查看全部条目）`);
}
function f_readStatusSafe(dir) {
  try {
    return i_readStatus(dir);
  } catch {
    return null;
  }
}
export function i_childBugs(reqDir) {
  const root = path.join(reqDir, 'bugs');
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .sort()
    .map((n) => f_readStatusSafe(path.join(root, n)))
    .filter(Boolean);
}
export function i_listItems(dataDir) {
  const items = [];
  const reqRoot = path.join(dataDir, 'data', 'requirements');
  if (fs.existsSync(reqRoot)) {
    for (const name of fs.readdirSync(reqRoot).sort()) {
      const dir = path.join(reqRoot, name);
      if (!fs.statSync(dir).isDirectory()) continue;
      const st = f_readStatusSafe(dir);
      if (!st) continue;
      const bugs = i_childBugs(dir);
      st.bugs = bugs.map((b) => b.id);
      st.bugCount = bugs.length;
      st.openBugCount = bugs.filter((b) => b.status !== 'done').length;
      items.push(st);
      // 归属需求的 Bug 也是独立条目，需要出现在列表与看板列中
      items.push(...bugs);
    }
  }
  const bugRoot = path.join(dataDir, 'data', 'bugs');
  if (fs.existsSync(bugRoot)) {
    for (const name of fs.readdirSync(bugRoot).sort()) {
      const dir = path.join(bugRoot, name);
      if (!fs.statSync(dir).isDirectory()) continue;
      const st = f_readStatusSafe(dir);
      if (st) items.push(st);
    }
  }
  return items.sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
}
export function i_orderedDocs(dir) {
  const present = new Set(
    fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.md') && !f_TRACE_DOC_NAMES.has(f) && fs.statSync(path.join(dir, f)).isFile())
  );
  return [...f_DOC_ORDER.filter((n) => present.has(n)), ...[...present].filter((n) => !f_DOC_ORDER.includes(n)).sort()];
}
