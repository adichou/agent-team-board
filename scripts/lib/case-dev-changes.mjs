// REQ-20261031-001 测试报告第二块「AI 开发代码变更」生成：按条目单号枚举关联提交，
// 排除分析/文档轮提交（doc 组——分析阶段只改条目文档与讨论，其提交为 doc 组），其余提交的
// 变更文件按用途归档：配置变更、依赖引入、测试用例变更、公开接口变更（生产文件公开导出面
// espree 前后对比 + package.json 入口字段）与其它代码变更兜底。报告 Markdown 写条目目录
// dev-changes.md，经系统内部通道留痕提交（仅该文件、不 push；内容无差异跳过）。
// 分类边界（如实声明）：公开接口 = 无前缀导出（外部接口面）与 t_ 测试专用函数/成员变量，
// i_（包内协作）/pkg_/f_ 前缀导出不属公开接口（与 api-extract 分组口径一致）；公开接口
// 对比顶层导出名与 package.json 入口字段，不展开对象导出的方法键；依赖引入解析
// package.json 依赖区块的前后净变化，lockfile 只计入文件行。
// 文件行（REQ-20261031-001 用户口径）：只聚合显示变更文件路径与变更内容（依赖名 / 导出名），
// 不显示 A/M/D 状态与提交短号——提交溯源由排除清单与 git 历史承担。
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { parse as f_espreeParse } from 'espree';
import { i_commitCoverageReport } from './git-flow.mjs';

const f_REPORT_NAME = 'dev-changes.md';
const f_COMMIT_LIMIT = 200;

function f_git(root, args) {
  return liteChildProcess.spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

// 私有：关联提交枚举——主题含条目单号（与覆盖率「本单变更代码」同一口径），返回
// { hash, short, subject, type }；type 为提交主题前缀（feat/fix/chore/doc/test）。
function f_relatedCommits(root, itemId) {
  const log = f_git(root, ['log', '--format=%H%x00%s']);
  if (log.status !== 0) return [];
  return String(log.stdout || '').split('\n').filter(Boolean)
    .map((line) => { const [hash, subject] = line.split('\0'); return { hash, short: (hash || '').slice(0, 7), subject, type: /^[a-z]+:/.exec(subject || '')?.[0].slice(0, -1) || '' }; })
    .filter((c) => c.subject.includes(itemId))
    .slice(0, f_COMMIT_LIMIT);
}

// 私有：单提交变更文件（相对路径 + 状态 A/M/D）。lite-cmd-git 的 diff-tree 只支持
// --name-only（无 --name-status），状态按父提交有无该文件自行判定：新增 / 修改 / 删除。
function f_commitFiles(root, hash) {
  const tree = f_git(root, ['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', hash]);
  if (tree.status !== 0) return [];
  const parent = f_parentOf(root, hash);
  const files = [];
  for (const rel of String(tree.stdout || '').split('\n').filter(Boolean)) {
    const hadBefore = parent != null && f_fileAt(root, parent, rel) != null;
    const existsNow = f_fileAt(root, hash, rel) != null;
    files.push({ status: existsNow ? (hadBefore ? 'M' : 'A') : 'D', path: rel });
  }
  return files;
}

// 私有：仓库顶（条目目录相对路径判定用）；非仓库返回 null。
function f_repoTop(root) {
  const r = f_git(root, ['rev-parse', '--show-toplevel']);
  return r.status === 0 ? fs.realpathSync(String(r.stdout).trim()) : null;
}

// 私有：单文件在指定修订的源码；缺失（新增/删除）返回 null。
function f_fileAt(root, hash, rel) {
  if (hash == null) return null;
  const r = f_git(root, ['show', `${hash}:${rel}`]);
  return r.status === 0 ? String(r.stdout) : null;
}

// 私有：单提交的父提交哈希；首提交返回 null。
function f_parentOf(root, hash) {
  const r = f_git(root, ['show', hash, '--format=%P', '-s']);
  return String(r.stdout || '').trim().split(' ').filter(Boolean)[0] || null;
}

// 私有：公开接口导出面——导出名到声明源码片段的映射（片段用于同名导出前后对比，判定
// 「修改」）。按站点访问级别口径，公开接口 = 无前缀导出（外部接口面：CLI/hooks/ESLint
// 入口）、t_ 测试专用函数/成员变量与默认导出（名固定为 default，聚合对象不展开方法键——
// REQ-20261031-001 用户口径变更：default 是 actions 等模块的对外聚合面，评审需可见）；
// i_（包内协作）、pkg_（包内专用）、f_（文件私有）前缀导出不属公开接口（与
// no-wrong-access-comment / api-extract 分组口径一致）。export { x } 规约
// 到本地声明取片段；解析失败按空映射（显式预期失败，不阻塞报告生成）。
function f_publicExports(source) {
  const exports = new Map();
  if (source == null) return exports;
  try {
    const ast = f_espreeParse(source, { ecmaVersion: 'latest', sourceType: 'module' });
    const f_slice = (node) => (node?.start != null && node?.end != null ? source.slice(node.start, node.end) : '');
    const f_collect = (name, snippet) => {
      if (!name || /^(i_|pkg_|f_)/.test(name)) return; // 包内协作 / 包内专用 / 文件私有不属公开接口
      if (!exports.has(name)) exports.set(name, snippet ?? '');
    };
    const localDecls = new Map(); // 顶层声明（名 → 节点）：export { x } 规约到本地声明取片段
    for (const statement of ast.body) {
      if (statement.type === 'FunctionDeclaration' || statement.type === 'ClassDeclaration') {
        if (statement.id?.name) localDecls.set(statement.id.name, statement);
      } else if (statement.type === 'VariableDeclaration') {
        for (const d of statement.declarations || []) if (d.id?.type === 'Identifier') localDecls.set(d.id.name, d);
      }
    }
    for (const statement of ast.body) {
      if (statement.type === 'ExportDefaultDeclaration') { // 默认导出计入（名固定为 default）：聚合对象声明片段参与前后对比
        f_collect('default', f_slice(statement.declaration));
        continue;
      }
      if (statement.type !== 'ExportNamedDeclaration') continue;
      if (statement.declaration) {
        const decl = statement.declaration;
        if (decl.type === 'VariableDeclaration') {
          for (const d of decl.declarations || []) f_collect(d.id?.name, f_slice(d));
        } else {
          f_collect(decl.id?.name, f_slice(decl));
        }
      }
      for (const spec of statement.specifiers || []) f_collect(spec.exported?.name, f_slice(localDecls.get(spec.local?.name)));
    }
  } catch (error) {
    exports.clear(); // 显式预期失败：非 module 语法或解析失败按空导出面处理，不阻塞报告生成
  }
  return exports;
}

// 私有：JSON 安全解析——清单/配置解析失败按 null（显式预期失败，不阻塞报告生成）。
function f_jsonOrNull(text) {
  try { return JSON.parse(text); } catch (error) { return null; }
}

// 私有：package.json 入口文件集合（仅 bin/exports/main 指向，snapshot 判存在）——修改/删除
// 接口的列举范围（用户口径：修改与删除接口仅列举当前清单入口文件的变更，入口外生产文件
// 的同名实现调整属包内收敛；新增接口仍覆盖全部生产代码的净新增）。
function f_manifestEntryPaths(root, snapshot) {
  const entries = new Set();
  const manifest = f_jsonOrNull(f_fileAt(root, snapshot, 'package.json'));
  if (!manifest) return entries;
  const f_add = (rel) => {
    const norm = String(rel || '').replace(/\\/g, '/').replace(/^\.\//, '');
    if (norm.endsWith('.mjs') && f_fileAt(root, snapshot, norm) != null) entries.add(norm);
  };
  const f_fromValue = (v) => {
    if (typeof v === 'string') f_add(v);
    else if (v && typeof v === 'object') for (const s of Object.values(v)) if (typeof s === 'string') f_add(s);
  };
  f_fromValue(manifest.bin);
  f_fromValue(manifest.main);
  f_fromValue(manifest.exports);
  return entries;
}

// 私有：目录名清单（当前工作区）——目录缺失按空（显式预期失败，不阻塞报告生成）。
function f_listDirNames(root, rel) {
  try { return fs.readdirSync(path.join(root, rel), { withFileTypes: true }).map((e) => e.name); } catch (error) { return []; }
}

// 私有：外部接口入口集合——package.json bin/exports/main 指向、hooks/*.json 引用的脚本与
// hooks/ 下 .mjs、bin/ 下文件（.mjs 直接入口，shim 文本抽取 .mjs 路径）、根级非 config *.mjs、
// scripts/ 直属 *.mjs（CLI 形态工具）。入口集合文件本身即外部接口定义（用户口径：不做
// import 传递链分析）。目录枚举取当前工作区（单条目开发期内入口文件名集合稳定），文件内容
// 一律读 snapshot 修订；tests 不作入口。
function f_entryPaths(root, snapshot) {
  const entries = new Set();
  const f_add = (rel) => {
    const norm = String(rel || '').replace(/\\/g, '/').replace(/^\.\//, '');
    if (!norm.endsWith('.mjs') || norm.startsWith('scripts/tests/')) return;
    if (f_fileAt(root, snapshot, norm) != null) entries.add(norm);
  };
  const manifest = f_jsonOrNull(f_fileAt(root, snapshot, 'package.json'));
  if (manifest) {
    const f_fromValue = (v) => {
      if (typeof v === 'string') f_add(v);
      else if (v && typeof v === 'object') for (const s of Object.values(v)) if (typeof s === 'string') f_add(s);
    };
    f_fromValue(manifest.bin);
    f_fromValue(manifest.main);
    f_fromValue(manifest.exports);
  }
  for (const name of f_listDirNames(root, 'hooks')) {
    if (name.endsWith('.json')) {
      const text = f_fileAt(root, snapshot, `hooks/${name}`) ?? '';
      for (const m of text.matchAll(/[\w.@/-]+\.mjs/g)) f_add(m[0]);
    } else if (name.endsWith('.mjs')) f_add(`hooks/${name}`);
  }
  for (const name of f_listDirNames(root, 'bin')) {
    if (name.endsWith('.mjs')) { f_add(`bin/${name}`); continue; }
    const text = f_fileAt(root, snapshot, `bin/${name}`) ?? '';
    for (const m of text.matchAll(/[\w./-]+\.mjs/g)) f_add(m[0]);
  }
  for (const name of f_listDirNames(root, '.')) {
    if (name.endsWith('.mjs') && !/\.config\.mjs$/.test(name)) f_add(name);
  }
  for (const name of f_listDirNames(root, 'scripts')) {
    if (name.endsWith('.mjs')) f_add(`scripts/${name}`);
  }
  return entries;
}

// 私有：公开接口文件行的 ⚠ 警示后缀——按动作 × 入口定义配置（与弹层口径一致）：入口外
// 新增 → 非外部接口定义；入口内修改/删除 → 外部接口变更（影响调用方）；入口内正常新增与
// 入口外内部改动不提示。
function f_apiWarnSuffix(detail) {
  const parts = [];
  if (!detail.external && detail.added.length) parts.push(`⚠ ${detail.added.length} 个新增接口不在外部接口定义中`);
  if (detail.external && (detail.changed.length || detail.removed.length)) parts.push(`⚠ ${detail.changed.length + detail.removed.length} 处外部接口变更`);
  return parts.length ? ` · ${parts.join(' · ')}` : '';
}

// 私有：package.json 依赖增删——对比父/当前两份清单的依赖区块（不解析 diff 文本，lite git
// 的范围 diff 支持有限，JSON 对比在真实与内存 git 下行为一致）。parent 为 null 时整份视为新增。
function f_dependencyDiff(root, parent, hash) {
  const before = f_manifestDepsOf(parent == null ? null : f_fileAt(root, parent, 'package.json'));
  const after = f_manifestDepsOf(f_fileAt(root, hash, 'package.json'));
  const beforeByName = new Map(before.map((d) => [`${d.section}:${d.name}`, d]));
  const out = [];
  for (const d of after) {
    const b = beforeByName.get(`${d.section}:${d.name}`);
    if (!b) out.push({ ...d, action: '新增' });
    else if (b.version !== d.version) out.push({ ...d, action: '变更', from: b.version, to: d.version });
  }
  for (const d of before) {
    if (!after.some((x) => x.section === d.section && x.name === d.name)) out.push({ ...d, action: '移除' });
  }
  return out;
}

// 私有：清单文本的依赖名清单（首提交整清单口径）。
function f_manifestDepsOf(text) {
  if (text == null) return [];
  let manifest = null;
  try { manifest = JSON.parse(text); } catch { return []; }
  const out = [];
  for (const section of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [name, version] of Object.entries(manifest?.[section] || {})) out.push({ name, section, version: String(version) });
  }
  return out;
}

// 私有：生产代码判定——scripts/ 与 hooks/ 与 bin/ 与根级 .mjs/.cjs，排除测试与看板数据目录。
function f_isProduction(p) {
  if (p.startsWith('scripts/tests/') || p.startsWith('agent-team-board/')) return false;
  if (p.startsWith('scripts/') || p.startsWith('hooks/') || p.startsWith('bin/')) return /\.(mjs|cjs|js)$/.test(p);
  return /^[^/]+\.mjs$/.test(p);
}

// 外部：生成条目开发代码变更报告——枚举关联提交（排除 doc 组分析/文档轮），分类归档
// 配置变更 / 依赖引入 / 测试用例变更 / 公开接口变更 / 其它代码变更，写条目目录
// dev-changes.md 并留痕提交。永不抛错：非仓库按 skipped 返回；单文件导出面解析失败按
// 空集处理。deps.commit 供测试替身接管留痕提交。
export async function i_runDevChanges({ root, itemDir, itemId }, deps = {}) {
  const top = f_repoTop(root);
  if (!top) return { status: 'skipped', reason: '非 git 仓库，无法生成开发代码变更报告', reportFile: f_REPORT_NAME };
  const itemRel = itemDir ? path.relative(top, fs.realpathSync(itemDir)).split(path.sep).join('/') : '';
  const all = f_relatedCommits(root, itemId);
  const excluded = all.filter((c) => c.type === 'doc');
  const commits = all.filter((c) => c.type !== 'doc')
    .map((c) => ({ ...c, files: f_commitFiles(root, c.hash) }))
    .filter((c) => c.files.length > 0);

  // 提交 × 文件 → 聚合记录（path → 触达短号、触达哈希）；看板数据目录不参与
  const byPath = new Map();
  for (const commit of commits) {
    for (const file of commit.files) {
      if (file.path.startsWith('agent-team-board/')) continue;
      const rec = byPath.get(file.path) || { path: file.path, commits: [], hashes: [] };
      if (!rec.commits.includes(commit.short)) rec.commits.push(commit.short);
      if (!rec.hashes.includes(commit.hash)) rec.hashes.push(commit.hash);
      byPath.set(file.path, rec);
    }
  }

  // 外部接口定义：入口集合文件本身（用户口径：入口即接口面，不做 import 传递链分析）——
  // 公开接口弹层对入口之外模块的导出与 t_ 测试专用导出显著提示；无关联提交时不判定（不提示）。
  const snapshot = commits[0]?.hash ?? null;
  const entries = snapshot ? f_entryPaths(root, snapshot) : null;
  const manifestEntries = snapshot ? f_manifestEntryPaths(root, snapshot) : null;

  // 公开接口与依赖明细（净变化口径）：对比「条目首触前」与「最后触达后」的公开导出面与
  // 清单——条目内中间演化（如无前缀 → i_ 的政策改名）相互抵消，只报告本单净增减；
  // package.json 入口字段（bin/exports/main）单独登记。
  const groups = { config: [], deps: [], tests: [], api: [], other: [] };
  const apiList = [], depDetails = [], entryFields = [], testsList = [], configDetails = new Map();
  for (const rec of byPath.values()) {
    const p = rec.path;
    const oldest = rec.hashes.at(-1); // commits 按新→旧迭代，hashes 随之：首触（最旧）与末触（最新）
    const newest = rec.hashes[0];
    const baselineParent = f_parentOf(root, oldest);
    const existedBefore = baselineParent != null && f_fileAt(root, baselineParent, p) != null;
    const existsAfter = f_fileAt(root, newest, p) != null;
    rec.status = !existsAfter ? 'D' : (existedBefore ? 'M' : 'A'); // 条目首触前后的文件净状态（A 新增 / M 修改 / D 删除），弹层分组用
    const f_manifestOf = f_jsonOrNull;

    if (p === 'package.json' || p === 'package-lock.json') {
      groups.deps.push(rec);
      if (p === 'package.json') {
        for (const d of f_dependencyDiff(root, existedBefore ? baselineParent : null, newest)) {
          if (depDetails.some((x) => x.name === d.name && x.section === d.section && x.action === d.action)) continue;
          depDetails.push(d);
        }
        const beforeManifest = f_manifestOf(existedBefore ? f_fileAt(root, baselineParent, p) : null);
        const afterManifest = f_manifestOf(f_fileAt(root, newest, p));
        for (const key of ['bin', 'exports', 'main']) {
          if (JSON.stringify(beforeManifest?.[key] ?? null) !== JSON.stringify(afterManifest?.[key] ?? null)) {
            entryFields.push({ key: `"${key}"`, short: rec.commits[0] });
          }
        }
      }
      continue;
    }
    if (p === 'eslint.config.mjs' || p === '.gitignore' || p.startsWith('hooks/') || /(^|\/)[^/]*\.config\.(mjs|js|cjs)$/.test(p)) {
      groups.config.push(rec);
      // 配置变更内容（弹层用）：行级多重集对比「条目首触前」与「最后触达后」两个版本
      configDetails.set(p, f_configLineChanges(
        existedBefore ? f_fileAt(root, baselineParent, p) : null,
        existsAfter ? f_fileAt(root, newest, p) : null,
      ));
      continue;
    }
    if (p.startsWith('scripts/tests/') || (itemRel && p.startsWith(`${itemRel}/`) && /\/(test-cases|testcase)\.md$/.test(p))) {
      // 用户口径：代码有变更的测试文件一律入统计（用例 +0 −0 = 标题无增减但实现有变更，
      // 如测试基建调整）；**净变化为零的文件不入统计**——本单内先建后删 / 改后改回的文件
      // 基线与末态一致，无净可报（关联提交触达 alone 不足入列）；用例级内容为 JS 测试文件的
      // 前后用例标题（test()/it() 首参）净增减；行级变更（lines，同配置口径含截断）供弹层
      // 右栏展示全量代码变更点。
      const lines = f_configLineChanges(
        existedBefore ? f_fileAt(root, baselineParent, p) : null,
        existsAfter ? f_fileAt(root, newest, p) : null,
      );
      const hasLines = lines.added.length || lines.removed.length || lines.addedOmitted || lines.removedOmitted;
      if (/\.(mjs|cjs|js)$/.test(p)) {
        const beforeTitles = f_testCaseTitles(existedBefore ? f_fileAt(root, baselineParent, p) : null);
        const afterTitles = f_testCaseTitles(existsAfter ? f_fileAt(root, newest, p) : null);
        const added = [...afterTitles].filter((t) => !beforeTitles.has(t));
        const removed = [...beforeTitles].filter((t) => !afterTitles.has(t));
        if (added.length || removed.length || hasLines) {
          groups.tests.push(rec);
          testsList.push({ path: p, status: rec.status, added, removed, lines });
        }
        continue;
      }
      if (hasLines) {
        groups.tests.push(rec);
        testsList.push({ path: p, status: rec.status, added: [], removed: [], lines });
      }
      continue;
    }
    if (itemRel && p.startsWith(`${itemRel}/`)) continue; // 条目目录其余文件（看板数据）不入代码变更
    if (f_isProduction(p)) {
      const beforeExports = f_publicExports(existedBefore ? f_fileAt(root, baselineParent, p) : null);
      const afterExports = f_publicExports(existsAfter ? f_fileAt(root, newest, p) : null);
      const added = [...afterExports.keys()].filter((n) => !beforeExports.has(n));
      // 同名导出声明片段不同 = 实现/签名修改（中间演化改回则片段一致，净口径下相互抵消）
      const changedAll = [...afterExports.keys()].filter((n) => beforeExports.has(n) && beforeExports.get(n) !== afterExports.get(n));
      const removedAll = [...beforeExports.keys()].filter((n) => !afterExports.has(n));
      // 修改/删除接口仅列举 package.json 入口文件（bin/exports/main）中的变更——入口外生产
      // 文件的同名实现调整属包内收敛；新增接口覆盖全部生产代码（用户口径）
      const inManifest = manifestEntries ? manifestEntries.has(p) : true;
      const changed = inManifest ? changedAll : [];
      const removed = inManifest ? removedAll : [];
      if (added.length || removed.length || changed.length) {
        groups.api.push(rec);
        // external：导出所在文件在入口集合中（入口即接口面，条目末态 snapshot 判定；删除文件
        // 不豁免——末态入口配置已不引用即非外部接口）
        const external = entries ? entries.has(p) : true;
        apiList.push({ path: p, status: rec.status, external, added, changed, removed, removedFile: !existsAfter && existedBefore && inManifest, commits: rec.commits });
        continue;
      }
    }
    // 其它代码变更：行级 diff（弹层右栏展示具体变更内容，用户口径）；净变化为零的文件不入
    //（同测试分类净口径：本单内先建后删 / 改回无净可报）
    const otherLines = f_configLineChanges(
      existedBefore ? f_fileAt(root, baselineParent, p) : null,
      existsAfter ? f_fileAt(root, newest, p) : null,
    );
    if (otherLines.added.length || otherLines.removed.length || otherLines.addedOmitted || otherLines.removedOmitted) {
      rec.lines = otherLines;
      groups.other.push(rec);
    }
  }

  const payload = f_payloadOf({ root, itemId, commits: commits.length, excluded, groups, apiList, depDetails, entryFields, testsList, configDetails });
  const text = f_reportText({ itemId, commits: commits.length, excluded, groups, apiList, depDetails, entryFields, testsList, payload });
  const reportPath = path.join(itemDir, f_REPORT_NAME);
  if (itemDir) fs.writeFileSync(reportPath, text, 'utf8');
  const commitResult = (deps.commit || ((args) => i_commitCoverageReport({ projectRoot: root, itemId, itemDir, fileName: f_REPORT_NAME, desc: '开发代码变更报告' })))({ reportName: f_REPORT_NAME });
  return { status: 'generated', reportFile: f_REPORT_NAME, commit: commitResult, commits: commits.length, excluded: excluded.length };
}

// 私有：测试文件用例标题集合——test()/it() 首参字符串字面量（遍历全 AST 节点，含嵌套）；
// 解析失败按空集（显式预期失败，不阻塞报告生成）。
function f_testCaseTitles(source) {
  const titles = new Set();
  if (source == null) return titles;
  try {
    const ast = f_espreeParse(source, { ecmaVersion: 'latest', sourceType: 'module' });
    const f_visit = (node) => {
      if (!node || typeof node !== 'object') return;
      if (node.type === 'CallExpression' && node.callee?.type === 'Identifier'
        && (node.callee.name === 'test' || node.callee.name === 'it')
        && node.arguments?.[0]?.type === 'Literal' && typeof node.arguments[0].value === 'string') {
        titles.add(node.arguments[0].value);
      }
      for (const key of Object.keys(node)) {
        if (key === 'parent' || key === 'loc' || key === 'range') continue;
        const child = node[key];
        if (Array.isArray(child)) for (const c of child) f_visit(c);
        else if (child && typeof child === 'object') f_visit(child);
      }
    };
    f_visit(ast);
  } catch (error) {
    titles.clear(); // 显式预期失败：解析失败按无用例集处理，不阻塞报告生成
  }
  return titles;
}

// 私有：文件行级变更（多重集对比，配置与测试文件共用）——added/removed 为变化行（与另一
// 版本对账后剩余）。截断护栏 f_CONFIG_LINE_CAP 仅防病态体量（整文件重写级大 diff 撑爆
// payload），常规场景不省略（用户口径：右栏展示全量代码变更点）；解析失败按空集（显式
// 预期失败）。
const f_CONFIG_LINE_CAP = 2000;
function f_configLineChanges(oldText, newText) {
  const oldLines = oldText == null ? [] : String(oldText).split('\n');
  const newLines = newText == null ? [] : String(newText).split('\n');
  const oldRemain = new Map();
  for (const l of oldLines) oldRemain.set(l, (oldRemain.get(l) || 0) + 1);
  const newRemain = new Map();
  for (const l of newLines) newRemain.set(l, (newRemain.get(l) || 0) + 1);
  const addedAll = [], removedAll = [];
  for (const l of newLines) {
    const c = oldRemain.get(l) || 0;
    if (c > 0) oldRemain.set(l, c - 1);
    else addedAll.push(l);
  }
  for (const l of oldLines) {
    const c = newRemain.get(l) || 0;
    if (c > 0) newRemain.set(l, c - 1);
    else removedAll.push(l);
  }
  const added = addedAll.slice(0, f_CONFIG_LINE_CAP);
  const removed = removedAll.slice(0, f_CONFIG_LINE_CAP);
  return {
    added,
    removed,
    addedOmitted: Math.max(0, addedAll.length - added.length),
    removedOmitted: Math.max(0, removedAll.length - removed.length),
  };
}

// 私有：界面弹层数据（dev-changes-json 围栏，随 md 落盘）——前端测试报告第二块据此渲染
// 聚合摘要行与「详情」弹提示框；结构与 md 各节一一对应。
// configDetails：配置文件的行级变更（路径 → { added, removed, omitted }），供弹层显示变更内容。
// 用户口径：其它代码变更与排除的分析/文档轮提交不出现在检视报告（摘要行、md 小节、payload
// 均不产出；概览的「分析/文档轮 N 条不计入」与开发变更文件计数仍如实呈现）。
function f_payloadOf({ itemId, commits, excluded, groups, apiList, depDetails, entryFields, testsList = [], configDetails = new Map() }) {
  return {
    itemId,
    commits,
    excluded: excluded.length,
    config: groups.config.map((r) => ({ path: r.path, status: r.status, ...(configDetails.get(r.path) || { added: [], removed: [], addedOmitted: 0, removedOmitted: 0 }) })),
    deps: {
      files: groups.deps.map((r) => r.path),
      added: depDetails.filter((d) => d.action === '新增').map((d) => ({ name: d.name, version: d.version, section: d.section })),
      changed: depDetails.filter((d) => d.action === '变更').map((d) => ({ name: d.name, section: d.section, from: d.from, to: d.to })),
      removed: depDetails.filter((d) => d.action === '移除').map((d) => ({ name: d.name, version: d.version, section: d.section })),
    },
    tests: groups.tests.map((r) => {
      const t = testsList.find((x) => x.path === r.path) || { added: [], removed: [], lines: null };
      return { path: r.path, status: r.status, added: t.added, removed: t.removed, lines: t.lines };
    }),
    api: apiList.map((x) => ({ path: x.path, status: x.status, external: x.external === true, added: x.added, changed: x.changed, removed: x.removed, removedFile: x.removedFile === true })),
    entryFields,
  };
}

// 私有：报告 Markdown（确定性输出，无时间戳——重复生成内容一致走提交跳过路径）。
// 文件行只列路径（REQ-20261031-001 用户口径：聚合显示变更内容，不带状态与提交短号）；
// 测试用例变更额外显示用例标题净增减（新增/移除的用例名）；末尾附 dev-changes-json 围栏
//（界面弹层数据源，前端解析渲染，人类读者可忽略）。
function f_reportText({ commits, excluded, groups, apiList, depDetails, entryFields, testsList = [], payload }) {
  const lines = [];
  lines.push('## 概览');
  lines.push('');
  lines.push(`- 关联提交：${commits + excluded.length} 条（其中分析/文档轮 ${excluded.length} 条不计入本报告）`);
  lines.push(`- 开发变更文件：${groups.config.length + groups.deps.length + groups.tests.length + groups.api.length + groups.other.length} 个`);
  lines.push('');
  // 配置变更小节并入依赖明细（用户口径：依赖变更合并到配置变更，package.json 也是配置文件）
  lines.push('## 配置变更');
  lines.push('');
  for (const r of groups.config) {
    const changes = payload.config.find((c) => c.path === r.path);
    const counts = changes ? `（+${changes.added.length + changes.addedOmitted} −${changes.removed.length + changes.removedOmitted}）` : '';
    lines.push(`- \`${r.path}\`${counts}`);
  }
  if (depDetails.length) for (const d of depDetails) {
    if (d.action === '变更') lines.push(`- package.json 依赖：${d.name}@${d.from} → ${d.to}（${d.section}）`);
    else lines.push(`- package.json ${d.action}依赖：${d.name}@${d.version}（${d.section}）`);
  }
  if (!groups.config.length && !depDetails.length) lines.push('- 本轮无');
  lines.push('');
  lines.push('## 测试用例变更');
  lines.push('');
  for (const t of groups.tests) {
    const detail = testsList.find((x) => x.path === t.path);
    if (detail && (detail.added.length || detail.removed.length)) {
      const parts = [];
      if (detail.added.length) parts.push(`新增用例「${detail.added.join('」「')}」`);
      if (detail.removed.length) parts.push(`移除用例「${detail.removed.join('」「')}」`);
      lines.push(`- \`${t.path}\`：${parts.join('；')}`);
    } else {
      lines.push(`- \`${t.path}\``);
    }
  }
  if (!groups.tests.length) lines.push('- 本轮无');
  lines.push('');
  lines.push('## 公开接口变更');
  lines.push('');
  if (entryFields.length) for (const e of entryFields) lines.push(`- package.json 入口字段 ${e.key} 变更 · ${e.short}`);
  if (!apiList.length && !entryFields.length) lines.push('- 本轮无');
  for (const detail of apiList) {
    const parts = [];
    if (detail.removedFile) parts.push('文件删除，接口面整体移除');
    if (detail.added.length) parts.push(`新增接口 ${detail.added.join('、')}`);
    if (detail.changed.length) parts.push(`修改接口 ${detail.changed.join('、')}`);
    if (detail.removed.length) parts.push(`删除接口 ${detail.removed.join('、')}`);
    lines.push(`- \`${detail.path}\`：${parts.join('；')} · ${detail.commits.join('、')}${f_apiWarnSuffix(detail)}`);
  }
  // 用户口径：其它代码变更与排除的分析/文档轮提交不出现在检视报告——不设小节
  lines.push('');
  lines.push('## 界面数据');
  lines.push('');
  lines.push('```dev-changes-json');
  // 反引号转 \u0060 转义（JSON 合法、解析后原样还原）：payload 内嵌原始代码行（测试夹具含
  // ``` 围栏）不得截断前端围栏正则——此前未转义导致弹层解析失败回落空态
  lines.push(JSON.stringify(payload).replace(/`/g, '\\u0060'));
  lines.push('```');
  return `${lines.join('\n')}\n`;
}
