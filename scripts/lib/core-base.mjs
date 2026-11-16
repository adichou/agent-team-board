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
export const i_RUNTIME_IGNORE_LINE = `${i_BOARD_REL_DIR}/runtime/`;
// 板根 → 用户数据根（条目文档）
export function i_itemsRoot(boardRoot) {
  return path.join(boardRoot, 'data');
}
// 板根 → 应用数据根（运行账本与状态）
export function i_runtimeRoot(boardRoot) {
  return path.join(boardRoot, 'runtime');
}
export function i_runtimePath(boardRoot, ...segs) {
  return path.join(i_runtimeRoot(boardRoot), ...segs);
}
// 板根 → 项目根（旧布局 dataDir 位于 root/docs/agent-team-board 需上跳两级；
// 新布局板根为 root/agent-team-board，仅上跳一级）
export function i_projectRootOfBoard(boardRoot) {
  return path.resolve(boardRoot, '..');
}
export const i_DOC_ORDER = ['README.md', 'design.md', 'test-cases.md', 'test-report.md'];
// BUG-20260918-003 留痕文档（confirmations.md / decisions.md）属应用数据：已迁 runtime/ 域，
// 不再是条目文档——目录内如遇存量遗留也不得进详情页签与全局搜索（orderedDocs 是唯一口径源）。
export const i_TRACE_DOC_NAMES = new Set(['confirmations.md', 'decisions.md']);
export class i_AtbError extends Error {}

let __actorNameCache = null;
// 会话名解析（REQ-20260901-005）：显式传入优先 → 环境会话 ID → 可读缺省名（前缀-MMDD-4位随机，进程内缓存）
// 缺省名不再产生裸 terminal；前缀取 ATB_AGENT_NAME（如 zcode / codex），缺省 atb。
export function i_resolveActorName(explicit) {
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
  return i_resolveActorName(null);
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
  if (cur.split('\n').includes(i_RUNTIME_IGNORE_LINE)) return false;
  fs.writeFileSync(gi, cur.replace(/\n*$/, cur ? '\n' : '') + i_RUNTIME_IGNORE_LINE + '\n');
  return true;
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
      if (age > staleMs) {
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
// 直到人工在批次上恢复（暂停→恢复）后由批次层解除。
// REQ-20260914-001：attentionKind='confirm' 为自动提交不完整挂起（待人工确认提交），
// 恢复入口是任务页「待人工确认」的确认并继续（核验+补交通过后自动恢复）。
export function i_implAttentionError(impl) {
  if (impl.attentionKind === 'confirm') {
    return new i_AtbError(
      `项目已挂起：${impl.itemId || '条目'} 自动提交不完整` +
      `${impl.attentionReason ? `（${impl.attentionReason}）` : ''}，待人工确认提交；` +
      '请到 Status Board 任务页「待人工确认」核对差异并确认后继续，队列与认领在确认通过后恢复'
    );
  }
  return new i_AtbError(
    `项目已暂停：批次 ${impl.batchId || '未知'} 的 ${impl.itemId || '条目'} 实施失败` +
    `${impl.attentionReason ? `（${impl.attentionReason}）` : ''}，无法确认工作区可继续；` +
    '请先到 Status Board「AI 开发」核对遗留改动，再通过 暂停→恢复 解除项目占用'
  );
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
      .filter((f) => f.endsWith('.md') && !i_TRACE_DOC_NAMES.has(f) && fs.statSync(path.join(dir, f)).isFile())
  );
  return [...i_DOC_ORDER.filter((n) => present.has(n)), ...[...present].filter((n) => !i_DOC_ORDER.includes(n)).sort()];
}
