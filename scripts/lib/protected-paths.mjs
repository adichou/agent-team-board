// REQ-20261220-004 受保护路径清单装载与匹配（收口拦截的数据面）。
// 项目在仓库根目录 arch/protected-paths.json（JSON、随 git 管理）声明受保护路径模式清单：
// 格式 {"version": 1, "paths": ["模式", …]}，模式支持 `*`（一段路径内任意字符、不跨 `/`）与
// `**`（跨多级目录）。合回内核在改动集分组提交前逐路径匹配，命中即挂起转人工确认
// （拦截动作在 worktree.mjs；本模块只负责清单读取、模式匹配与差异摘要，不写任何状态）。
// 清单文件自身始终受保护（即使清单内容没有把自身登记进去）——否则把文件从清单里删掉
// 就能绕过。清单文件存在但无法解析时按「宁可误拦、不可漏放」视为全部命中；文件不存在
// 按无清单处理（行为与没有本机制完全一致）。
// 清单位置的终态（文件名等）由 REQ-20261221-011 分析决定；为解耦，装载入口单一——只改
// i_protectedListRel 一处。叶子模块（core-base + litenvi 门面），不回引其他业务模块，
// worktree.mjs / server.mjs 引入不构成依赖循环。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';

// 清单文件相对仓库根（= 项目根）的路径（单一装载入口，REQ-20261221-011 如变更文件名只改这里）。
const PROTECTED_LIST_REL = 'arch/protected-paths.json';

// 内部：清单文件相对路径（server 设置页只读展示与本模块读取同源）。
export function i_protectedListRel() {
  return PROTECTED_LIST_REL;
}

// 内部：装载清单。返回 { exists, ok, patterns, error }：
//   exists=false → 项目没有清单（SPEC-01：行为与现在完全一致，不拦截也不告警）；
//   exists=true 且 JSON 解析失败或格式非法（paths 不是字符串数组）→ ok=false（SPEC-08 兜底：
//   视为全部改动命中，由调用方注明「清单无法解析」）；
//   ok=true → patterns 为模式字符串数组（可以为空数组 = 当前清单不保护任何路径）。
export function i_loadProtectedList(root) {
  const file = path.join(path.resolve(root), PROTECTED_LIST_REL);
  let text = null;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return { exists: false, ok: true, patterns: [], error: null };
  }
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    return { exists: true, ok: false, patterns: [], error: `JSON 解析失败：${String(e && e.message ? e.message : e)}` };
  }
  const paths = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed.paths : null;
  if (!Array.isArray(paths) || paths.some((p) => typeof p !== 'string')) {
    return { exists: true, ok: false, patterns: [], error: '格式非法：应为对象且 paths 为字符串数组' };
  }
  return { exists: true, ok: true, patterns: paths.filter((p) => p.trim()), error: null };
}

// 私有：单个模式编译为正则。`**` 段匹配任意字符（可跨 `/`），其余段内 `*` 匹配任意字符但
// 不跨 `/`；模式路径统一按 `/` 分隔（git 路径口径）。非法模式（如空段）不匹配任何路径。
function f_patternToRegExp(pattern) {
  const normalized = String(pattern).trim().replace(/\\/g, '/');
  if (!normalized || normalized.startsWith('/') || normalized.split('/').some((seg) => !seg)) return null;
  let source = '^';
  for (const seg of normalized.split('/')) {
    source += seg === '**' ? '.*' : seg.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*');
    source += '/';
  }
  source = `${source.slice(0, -1)}$`;
  try {
    return new RegExp(source);
  } catch {
    return null;
  }
}

// 私有：路径是否命中任一模式（收口匹配口径：逐路径匹配、命中任一即受保护）。
function f_matchProtectedPatterns(patterns, relPath) {
  const rel = String(relPath || '').replace(/\\/g, '/');
  return patterns.some((pattern) => {
    const re = f_patternToRegExp(pattern);
    return re ? re.test(rel) : false;
  });
}

// 内部：改动集的受保护判定（合回内核拦截的唯一判定入口）。changedPaths 为仓库根相对路径。
// 返回 { exists, unparsable, error, hits, others }：
//   exists=false → 无清单，不拦截（hits 空、unparsable false）；
//   unparsable=true → 清单存在但无法解析：宁可误拦，全部改动视为命中（SPEC-08）；
//   否则 hits = 命中清单模式或清单文件自身的路径（自保护：清单文件被本单改动即命中，
//   含删除清单文件的形态——文件不在工作区也会出现在改动集里），others = 其余普通改动。
export function i_protectedCheckOf(root, changedPaths) {
  const changed = [...new Set((changedPaths || []).filter(Boolean))];
  const list = i_loadProtectedList(root);
  if (!list.exists) return { exists: false, unparsable: false, error: null, hits: [], others: changed };
  if (!list.ok) {
    return { exists: true, unparsable: true, error: list.error, hits: changed, others: [] };
  }
  const hits = [];
  const others = [];
  for (const p of changed) {
    const protectedHit = p === PROTECTED_LIST_REL || f_matchProtectedPatterns(list.patterns, p);
    (protectedHit ? hits : others).push(p);
  }
  return { exists: true, unparsable: false, error: null, hits, others };
}

// 私有：按内容行多重集比对的差异行数（新增 / 删除各多少行）。对「增删行」类改动与
// git diff --numstat 一致；行块搬移会比对行数略偏多，仅作人工核对的差异摘要口径。
function f_bagDiffstat(oldText, newText) {
  const linesOf = (text) => String(text ?? '').split('\n').filter((l, i, arr) => i < arr.length - 1 || l !== '');
  const countOf = (lines) => {
    const m = new Map();
    for (const l of lines) m.set(l, (m.get(l) || 0) + 1);
    return m;
  };
  const oldCount = countOf(linesOf(oldText));
  const newCount = countOf(linesOf(newText));
  let adds = 0;
  let dels = 0;
  for (const [line, n] of oldCount) dels += Math.max(0, n - (newCount.get(line) || 0));
  for (const [line, n] of newCount) adds += Math.max(0, n - (oldCount.get(line) || 0));
  return { adds, dels };
}

// 私有：读某提交树上的文件内容（读不到 = 该路径不在那棵树里），返回文本或 null。
function f_contentAt(root, rev, rel) {
  const r = liteChildProcess.spawnSync('git', ['--no-optional-locks', 'show', `${rev}:${rel}`],
    { cwd: root, encoding: 'utf8', timeout: 60_000, maxBuffer: 16 * 1024 * 1024 });
  return r.status === 0 ? String(r.stdout ?? '') : null;
}

// 内部：命中文件的差异摘要（新增、删除行数）与变更类型（新增 / 删除 / 修改）。
// root 为改动所在的 git 工作区（条目工作区），base 为整理基线（目标分支或其上的保留文档
// 提交）。优先按 git diff --numstat 读取（真实 git 精确口径）；运行环境不支持两提交
// numstat / name-status 时（如内存 git 装配），逐文件按 base 与 HEAD 两棵树的内容行比对
// 兜底（f_bagDiffstat），变更类型按该路径在两棵树上的存在性判定。只读，不改仓库。
// 返回 [{ path, adds, dels, kind }]；内容与摘要都读不到时行数为 null（呈现层注明待核对）。
export function i_protectedDiffstat(root, base, relPaths) {
  const paths = [...new Set((relPaths || []).filter(Boolean))];
  const out = [];
  const CHUNK = 40;
  const numstat = new Map();
  for (let i = 0; i < paths.length; i += CHUNK) {
    const chunk = paths.slice(i, i + CHUNK);
    const ns = liteChildProcess.spawnSync('git', ['-c', 'core.quotepath=false', '--no-optional-locks', 'diff', '--numstat', String(base), 'HEAD', '--', ...chunk],
      { cwd: root, encoding: 'utf8', timeout: 60_000 });
    if (ns.status === 0) {
      for (const line of String(ns.stdout || '').split('\n')) {
        const m = /^(\d+|-)\t(\d+|-)\t(.+)$/.exec(line.trim());
        if (m) numstat.set(m[3], { adds: m[1] === '-' ? null : Number(m[1]), dels: m[2] === '-' ? null : Number(m[2]) });
      }
    }
  }
  for (const p of paths) {
    const stat = numstat.get(p);
    if (stat && stat.adds != null && stat.dels != null) {
      out.push({ path: p, adds: stat.adds, dels: stat.dels, kind: stat.adds === 0 && stat.dels > 0 && !f_contentAt(root, 'HEAD', p) ? '删除' : '修改' });
      continue;
    }
    const oldText = f_contentAt(root, String(base), p);
    const newText = f_contentAt(root, 'HEAD', p);
    if (oldText === null && newText === null) {
      out.push({ path: p, adds: null, dels: null, kind: '待核对' });
      continue;
    }
    const kind = oldText === null ? '新增' : newText === null ? '删除' : '修改';
    const bag = f_bagDiffstat(oldText ?? '', newText ?? '');
    out.push({ path: p, adds: bag.adds, dels: bag.dels, kind });
  }
  return out;
}
