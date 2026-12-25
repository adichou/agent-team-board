// REQ-20261031-001 测试报告第二块「AI 开发代码变更」生成：按条目单号枚举关联提交，
// 变更文件按用途归档：配置变更（含依赖引入）、测试用例变更、需求说明文档变更（条目 README
// 等规格文档）、公开接口变更（生产文件公开导出面 espree 对比 + package.json 入口字段）、
// 产品文档变更（REQ-20261215-005：仓库根目录第一层 .md 与 skills/ 目录下 .md）。
// REQ-20261201-002 起改为按提交逐笔检视：关联提交从旧到新展示，每笔与父版本比较，同一文件
// 跨提交反复修改时每笔分别保留；不再按 doc 前缀整类排除分析/文档轮——只要触达四类文件就按
// 原编号入报告；条目报告工件（dev-changes / coverage-report / test-report.md）是留痕文件，
// 混合提交里过滤、仅剩留痕文件的提交整笔排除；某笔提交文件清单读取失败时如实标明该笔，
// 其余提交继续检视。报告 Markdown 写条目目录 dev-changes.md，经系统内部通道留痕提交
//（仅该文件、不 push；内容无差异跳过）。
// 分类边界（如实声明）：公开接口 = 无前缀导出（外部接口面）与 t_ 测试专用函数/成员变量，
// i_（包内协作）/pkg_/f_ 前缀导出不属公开接口（与 api-extract 分组口径一致）；公开接口
// 对比顶层导出名与 package.json 入口字段，不展开对象导出的方法键；依赖引入解析
// package.json 依赖区块的前后净变化，lockfile 只计入文件行。
// 文件行（REQ-20261031-001 用户口径）：只聚合显示变更文件路径与变更内容（依赖名 / 导出名），
// 不显示 A/M/D 状态与提交短号——提交溯源由排除清单与 git 历史承担。
// 测试用例变更不再做开发基线对照（REQ-20261208-004）：「测试用例变更」按与本条目相关的提交
// 逐笔列出（提交短号、主题、该笔动到的测试文件与行数增减），不再计算、不再展示「开发新增 /
// 修改 / 删除用例」的基线对照结果，也不区分「基线可用」「基线缺失」两种口径；报告正文与界面
// 载荷不再有基线状态、基线用例配对字段与统计口径说明。上报收口的新增用例登记核验与已确认
// 用例未改动核验（case-registration.mjs）不受影响，仍按原逻辑执行。
// 用例总数口径（BUG-20261126-001）：三个用例数统一以登记引用为准——「用例总数」只计用例文档
// code-ref-js 登记引用解析到的现存具名用例（与覆盖率报告用例统计同一解析），失效引用不计入
// 并逐条注明原因，无登记引用时说明原因、不出示其他口径数字；关联提交触达或按单号命名的未登
// 记测试文件不再混入该数字。
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { parse as f_espreeParse } from 'espree';
import { structuredPatch as f_jsdiffPatch } from 'diff';
import { i_commitCoverageReport } from './git-flow.mjs';
import { i_isTestFilePath } from './test-baseline.mjs';
import { i_resolveTestDirs } from './commit-store.mjs';
import { i_codeRefJsBlocks, i_resolveRegisteredCases, i_swiftPublicDeclarations, i_swiftTestMethods } from './case-source.mjs';
import { i_isSharedConfigPath } from './config-scope.mjs';
// REQ-20261221-004 SPEC-07：检视检查项读「项目目录」分类（设置模块维护的唯一分类存储；
// 共享叶子模块，避免与 release-inspect 成环）：测试代码 / SKILLS 文件 / 配置文件 / 产品使用
// 文档 / 对外接口文件条目命中的变更文件归入对应检查项，未命中的仍按现有规则归类。
import { i_projectDirsCatalog, i_matchProjectDir } from './project-dirs-store.mjs';
// REQ-20261221-011 SPEC-03 / SPEC-05：配置文件的「受保护」判定与上报收口拦截共用同一导出
//（protected-paths.mjs 是叶子模块，此处引入不构成依赖循环）——命中任一清单模式或该路径是
// 清单文件自身即受保护；无清单项目命中集为空（展示面一律不标，行为与现在一致）。
import { i_protectedCheckOf } from './protected-paths.mjs';

const f_REPORT_NAME = 'dev-changes.md';
const f_COMMIT_LIMIT = 200;
const f_JS_RE = /\.(mjs|cjs|js)$/; // 测试脚本扩展名（用例级统计只对脚本文件）
// test()/it() 的修饰形式（test.skip / test.todo 等）同样是已登记的用例
const f_CASE_MODIFIERS = new Set(['skip', 'todo', 'only', 'concurrent']);
// 报告留痕工件（REQ-20261201-002 SPEC-05）：条目目录内三份系统报告是留痕文件——混合提交里
// 过滤，仅剩留痕文件的提交整笔排除（纯留痕提交不进逐笔检视）。
const f_TRACE_REPORT_RE = /^(?:dev-changes|coverage-report|test-report)\.md$/;
// 文件触达状态中文（逐笔块与聚合块共用）。
const f_STATUS_LABELS = { A: '新增文件', M: '修改文件', D: '删除文件' };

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

// 私有：单提交变更文件（相对路径 + 状态 A/M/D + 前后存在标记）。lite-cmd-git 的 diff-tree
// 只支持 --name-only（无 --name-status），状态按父提交有无该文件自行判定：新增 / 修改 / 删除。
// 命令失败返回 null——调用方把该笔标为「无法读取」，不冒充空提交（REQ-20261201-002 SPEC-06）。
function f_commitFiles(root, hash) {
  const tree = f_git(root, ['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', hash]);
  if (tree.status !== 0) return null;
  const parent = f_parentOf(root, hash);
  const files = [];
  for (const rel of String(tree.stdout || '').split('\n').filter(Boolean)) {
    const hadBefore = parent != null && f_fileAt(root, parent, rel) != null;
    const existsNow = f_fileAt(root, hash, rel) != null;
    files.push({ status: existsNow ? (hadBefore ? 'M' : 'A') : 'D', path: rel, existedBefore: hadBefore, existsAfter: existsNow });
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
// 一律读 snapshot 修订；测试目录（i_resolveTestDirs 解析结果，BUG-20261217-019）不作入口。
function f_entryPaths(root, snapshot, testDirs) {
  const entries = new Set();
  const f_add = (rel) => {
    const norm = String(rel || '').replace(/\\/g, '/').replace(/^\.\//, '');
    if (!norm.endsWith('.mjs') || i_isTestFilePath(norm, testDirs)) return;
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

// 私有：SwiftPM 项目的 Swift 源码路径——Sources/ 目录下的 .swift（BUG-20261215-020）。
function f_isSwiftSourcePath(p) {
  return p.startsWith('Sources/') && /\.swift$/.test(p);
}

// 私有：生产代码判定——scripts/ 与 hooks/ 与 bin/ 与根级 .mjs/.cjs，排除测试（i_resolveTestDirs
// 解析出的测试目录，BUG-20261217-019）与看板数据目录；SwiftPM 项目（项目根有 Package.swift，
// BUG-20261215-020）下 Sources/ 目录的 .swift 亦为生产代码，公开接口面按 Swift public 声明扫描。
function f_isProduction(p, isSwiftPM, testDirs) {
  if (i_isTestFilePath(p, testDirs) || p.startsWith('agent-team-board/')) return false;
  if (isSwiftPM && f_isSwiftSourcePath(p)) return true;
  if (p.startsWith('scripts/') || p.startsWith('hooks/') || p.startsWith('bin/')) return /\.(mjs|cjs|js)$/.test(p);
  return /^[^/]+\.mjs$/.test(p);
}

// 私有：产品文档判定（REQ-20261215-005 第五分类）——仓库根目录第一层的 .md 文件与 skills/
// 目录下任意层级的 .md 文件（后缀大小写不敏感，与需求说明文档分类的 .md 判定同口径）。
// 条目目录与看板数据目录的路径带子级且不以 skills/ 开头，不会命中；hooks/ 下的 .md 与配置类
// 扩展名由调用方按既有配置分支先行归类，不落本判定（SPEC-03 边界：排在既有配置分支之后）。
function f_isProductDoc(p) {
  return /^[^/]+\.md$/i.test(p) || /^skills\/.+\.md$/i.test(p);
}

// 私有：看板条目数据目录（仓库根 agent-team-board/data）路径判定（BUG-20261225-009，与
// release-inspect 的 f_isBoardDataPath 同口径，REQ-20261218-017 SPEC-01 先例）。条目说明 /
// 用例 / 附件是任务管理数据，不属项目源码面：catalog 默认谓词按共享扩展名命中任意目录的
// .json/.yaml 且 catalogHit 分支排在条目目录排除之前，看板附件（含其他条目的 attachments）
// 会借捷径漏进检视归类，须先于 catalogHit 与共享扩展名分支整目录排除。
function f_isBoardDataPath(p) {
  const s = String(p || '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
  return s === 'agent-team-board/data' || s.startsWith('agent-team-board/data/');
}

// 外部：生成条目开发代码变更报告——枚举关联提交（排除 doc 组分析/文档轮），分类归档
// 配置变更 / 依赖引入 / 测试用例变更 / 公开接口变更 / 需求说明文档变更 / 产品文档变更 /
// 其它代码变更，写条目目录 dev-changes.md 并留痕提交。永不抛错：非仓库按 skipped 返回；
// 单文件导出面解析失败按空集处理。deps.commit 供测试替身接管留痕提交。
export function i_runDevChanges({ root, itemDir, itemId, dataDir }, deps = {}) {
  const top = f_repoTop(root);
  if (!top) return { status: 'skipped', reason: '非 git 仓库，无法生成开发代码变更报告', reportFile: f_REPORT_NAME };
  // REQ-20261221-004 SPEC-07：读「项目目录」分类（与清单对比、设置面板共用同一存储，只读
  // 不回写，检视生成不改写 catalog）；未传数据目录（历史调用形态）按无分类处理，行为与既有
  // 规则完全一致。命中条目的文件先于既有自动规则归类（tests → 测试用例变更、skills → SKILLS
  // 文件变更、config → 配置变更、docs → 产品文档变更、api → 公开接口变更），未命中的落后续
  // 既有分支。
  const catalog = dataDir ? i_projectDirsCatalog(dataDir, root) : null;
  const f_catalogHit = (p) => (catalog ? i_matchProjectDir(catalog, p) : null);
  const itemRel = itemDir ? path.relative(top, fs.realpathSync(itemDir)).split(path.sep).join('/') : '';
  const all = deps.commits
    ? [...deps.commits].reverse().map(({ hash, subject }) => ({
      hash, short: hash.slice(0, 7), subject, type: subject.split(':', 1)[0],
    }))
    : f_relatedCommits(root, itemId);
  // REQ-20261201-002 提交范围：不再按 doc 前缀整类排除分析/文档轮——测试 / 需求说明 / 配置 /
  // 公开接口四类文件的变更按原提交编号逐笔入报告；条目报告工件是留痕文件：混合提交里过滤，
  // 仅剩留痕文件的提交整笔排除；某笔提交文件清单读取失败时如实标明（unreadable），其余继续。
  const f_isTraceFile = (p) => Boolean(itemRel) && p.startsWith(`${itemRel}/`) && f_TRACE_REPORT_RE.test(p.slice(itemRel.length + 1));
  // 需求说明文档（SPEC-03）：条目目录内除报告工件与用例文档（test-cases/testcase.md 随用例
  // 口径，不进本分类）之外的 Markdown——至少覆盖条目 README.md。
  const f_isItemDoc = (p) => Boolean(itemRel) && p.startsWith(`${itemRel}/`) && p.toLowerCase().endsWith('.md')
    && !f_TRACE_REPORT_RE.test(p.slice(itemRel.length + 1))
    && !/(^|\/)(?:test-cases|testcase)\.md$/.test(p);
  const included = []; // 逐笔检视清单（旧 → 新，SPEC-01）
  const unreadable = []; // 文件清单读取失败的提交：如实标明编号与主题，不阻塞其余提交（SPEC-06）
  let excluded = 0; // 纯报告留痕（整笔排除）条数
  for (const c of [...all].reverse()) {
    const files = f_commitFiles(root, c.hash);
    if (!files) { unreadable.push({ short: c.short, subject: c.subject }); continue; }
    const kept = files.filter((file) => !f_isTraceFile(file.path));
    if (!kept.length) { excluded += 1; continue; }
    included.push({ ...c, files: kept });
  }

  // REQ-20261221-011 SPEC-03 / SPEC-05：受保护路径判定（与上报收口拦截同一语义，读项目根
  // 清单现算一次）——对本单全部改动路径跑 i_protectedCheckOf，命中的路径集合供聚合与逐笔
  // 配置行打 protected 布尔（判定在归类结果上叠加，与配置文件的归类来源无关）。无清单项目
  // 命中集为空，所有行 protected=false，三处展示与现在完全一致；清单存在但无法解析时按
  // 收口「宁可误拦」同一口径，全部改动视为命中（人工核对从严）。
  const protectedPaths = new Set(i_protectedCheckOf(top, included.flatMap((c) => c.files.map((file) => file.path))).hits);

  // 提交 × 文件 → 聚合记录（path → 触达短号、触达哈希）：逐笔触达聚合为文件净状态，摘要行
  // 与口径行沿用既有净口径；条目目录的需求说明文档参与聚合，其余看板数据不参与
  const byPath = new Map();
  for (const commit of [...included].reverse()) { // 新 → 旧：触达清单首位保持最新提交
    for (const file of commit.files) {
      if (file.path.startsWith('agent-team-board/') && !f_isItemDoc(file.path)) continue;
      const rec = byPath.get(file.path) || { path: file.path, commits: [], hashes: [] };
      if (!rec.commits.includes(commit.short)) rec.commits.push(commit.short);
      if (!rec.hashes.includes(commit.hash)) rec.hashes.push(commit.hash);
      byPath.set(file.path, rec);
    }
  }

  // BUG-20261215-020：技术栈判定与全量验证命令选择同一口径（REQ-20261215-002 的
  // f_fullTestCommand）——项目根有 Package.swift 即 SwiftPM 项目，检视分类补 Swift 形态；
  // 非 SwiftPM 项目全部判定走原路径，行为不变。
  const isSwiftPM = fs.existsSync(path.join(root, 'Package.swift'));
  // BUG-20261217-019：测试分类目录统一解析（项目配置声明 ∪ 项目目录存储的测试代码条目，
  // 都解析不到回落 scripts/tests），与提交分组、确认复验、基线留存同一函数，不再写死
  // scripts/tests 前缀，也不再按 SwiftPM 惯例整目录认 Tests/——SwiftPM 测试目录以
  // Package.swift 声明的 testTarget 路径为准（SPEC-02）。
  const testDirs = i_resolveTestDirs(root);

  // REQ-20261208-004：不再读取开发基线、不再区分「基线可用 / 基线缺失」——测试文件一律按关联
  // 提交逐笔口径统计（每笔与父版本比较），条目关联范围里未进提交的临时改动不进报告。
  // REQ-20261221-004 SPEC-07：命中「测试代码」条目的文件并入测试判定（与既有目录声明同通道，
  // 条目命中先于缺省回落）。
  const f_isTestPath = (p) => f_catalogHit(p) === 'tests'
    || i_isTestFilePath(p, testDirs)
    || Boolean(itemRel && p.startsWith(`${itemRel}/`) && /\/(test-cases|testcase)\.md$/.test(p));

  // 外部接口定义：入口集合文件本身（用户口径：入口即接口面，不做 import 传递链分析）——
  // 公开接口弹层对入口之外模块的导出与 t_ 测试专用导出显著提示；无关联提交时不判定（不提示）。
  const snapshot = included.at(-1)?.hash ?? null; // 最新逐笔触达（入口集合 snapshot 判定）
  const entries = snapshot ? f_entryPaths(root, snapshot, testDirs) : null;
  const manifestEntries = snapshot ? f_manifestEntryPaths(root, snapshot) : null;

  // 公开接口与依赖明细（净变化口径）：对比「条目首触前」与「最后触达后」的公开导出面与
  // 清单——条目内中间演化（如无前缀 → i_ 的政策改名）相互抵消，只报告本单净增减；
  // package.json 入口字段（bin/exports/main）单独登记。
  const groups = { config: [], deps: [], tests: [], skills: [], api: [], docs: [], productDocs: [], other: [] };
  const apiList = [], depDetails = [], entryFields = [], testsList = [], configDetails = new Map();
  // REQ-20261216-019（SPEC-02）：变更行数汇总——BUG-20261217-002 收窄为源代码口径：只累加
  // 源代码文件（公开接口变更与其它代码变更两类，即生产源码）的净差异行数；依赖清单、配置
  // 文件、测试代码、需求说明文档、产品文档的行数一律不计入（分类清单与逐笔明细照旧呈现，
  // 概览「开发变更文件」总数仍数全部分类文件）。随界面载荷下发并写入落盘概览（SPEC-03）。
  // 其它代码聚合层已有净差异结果直接复用；公开接口补算（与逐文件行级差异同一基线：条目
  // 首触的父版本 → 最后触达）。
  const lineStats = { added: 0, modified: 0, deleted: 0 };
  const f_accLineStats = (lines) => {
    const s = f_lineStatsOf(lines);
    lineStats.added += s.added;
    lineStats.modified += s.modified;
    lineStats.deleted += s.deleted;
  };
  const f_netLinesOf = (rel, baseHash, hadBefore, lastHash, hasAfter) => f_configLineChanges(
    hadBefore ? f_fileAt(root, baseHash, rel) : null,
    hasAfter ? f_fileAt(root, lastHash, rel) : null,
  );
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
      // BUG-20261217-002：依赖清单行数不计入变更行数（非源代码）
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
    // REQ-20261221-004 SPEC-07：命中「项目目录」条目的文件按条目归入对应检查项（先于既有
    // 自动规则；分类以设置存储为准，检视只读不改写 catalog）。skills → SKILLS 文件变更
    //（新增检查项）；config → 配置变更；docs → 产品文档变更；tests → 测试用例变更（由
    // f_isTestPath 承接）；api → 公开接口变更（源码文件照旧做导出面明细，非源码只列文件行，
    // 不计入变更行数统计的源码口径）。未命中的文件完全按既有规则分类。
    const categoryHit = f_catalogHit(p);
    if (categoryHit === 'skills') {
      groups.skills.push(rec);
      continue;
    }
    if (categoryHit === 'config') {
      groups.config.push(rec);
      configDetails.set(p, f_configLineChanges(
        existedBefore ? f_fileAt(root, baselineParent, p) : null,
        existsAfter ? f_fileAt(root, newest, p) : null,
      ));
      continue;
    }
    if (categoryHit === 'docs') {
      groups.productDocs.push(rec);
      continue;
    }
    if (categoryHit === 'api' && !f_isProduction(p, isSwiftPM, testDirs)) {
      // 非源码的对外接口条目命中（如 JSON 接口描述文件）：只列文件行（同配置口径，
      // 不做导出面明细、不计入变更行数统计的源码口径）。
      groups.api.push(rec);
      apiList.push({ path: p, status: rec.status, external: false, added: [], changed: [], removed: [], removedFile: false, commits: rec.commits });
      continue;
    }
    // BUG-20261215-020：SwiftPM 清单 Package.swift 与依赖锁 Package.resolved 归配置变更
    //（普通配置口径：净状态 + 行级差异，聚合与逐笔一致；不做依赖区块解析——Swift 清单是
    // Swift 源码，行级差异已能看清依赖增删）
    if (p === 'eslint.config.mjs' || p === '.gitignore' || p.startsWith('hooks/') || /(^|\/)[^/]*\.config\.(mjs|js|cjs)$/.test(p)
      || (isSwiftPM && (p === 'Package.swift' || p === 'Package.resolved'))) {
      groups.config.push(rec);
      // 配置变更内容（弹层用）：行级多重集对比「条目首触前」与「最后触达后」两个版本
      const cfgLines = f_configLineChanges(
        existedBefore ? f_fileAt(root, baselineParent, p) : null,
        existsAfter ? f_fileAt(root, newest, p) : null,
      );
      configDetails.set(p, cfgLines);
      // BUG-20261217-002：配置文件行数不计入变更行数（非源代码）
      continue;
    }
    if (f_isTestPath(p)) {
      // 用户口径：代码有变更的测试文件一律入统计（用例 +0 −0 = 标题无增减但实现有变更，
      // 如测试基建调整）；**净变化为零的文件不入统计**——本单内先建后删 / 改后改回的文件
      // 首触前后内容一致，无净可报（关联提交触达 alone 不足入列）；用例级内容为「条目首触前 →
      // 最后触达后」的用例标题（test()/it() 首参）净增减；行级变更（lines，同配置口径含截断）
      // 供弹层右栏展示全量代码变更点。REQ-20261208-004：这只是聚合净状态，报告正文与摘要行
      // 不再展示用例增删改明细，逐笔明细见 timeline。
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
          // BUG-20261217-002：测试代码行数不计入变更行数（非源代码）
        }
        continue;
      }
      // BUG-20261215-020：Swift 测试文件用例级净增减按 i_swiftTestMethods 同一口径
      //（test 前缀方法或紧邻 @Test 属性标注）；无可识别用例变化但有行级差异的文件仍入
      // 分类（不因识别不出用例被静默丢弃）
      if (isSwiftPM && /\.swift$/.test(p)) {
        const beforeMethods = i_swiftTestMethods(existedBefore ? f_fileAt(root, baselineParent, p) : null);
        const afterMethods = i_swiftTestMethods(existsAfter ? f_fileAt(root, newest, p) : null);
        const added = afterMethods.filter((n) => !beforeMethods.includes(n));
        const removed = beforeMethods.filter((n) => !afterMethods.includes(n));
        if (added.length || removed.length || hasLines) {
          groups.tests.push(rec);
          testsList.push({ path: p, status: rec.status, added, removed, lines });
          // BUG-20261217-002：测试代码行数不计入变更行数（非源代码）
        }
        continue;
      }
      if (hasLines) {
        groups.tests.push(rec);
        testsList.push({ path: p, status: rec.status, added: [], removed: [], lines });
        // BUG-20261217-002：测试代码行数不计入变更行数（非源代码）
      }
      continue;
    }
    if (f_isItemDoc(p)) { // 需求说明文档（README 等，SPEC-03）
      groups.docs.push(rec);
      // BUG-20261217-002：需求说明文档行数不计入变更行数（非源代码）
      continue;
    }
    if (itemRel && p.startsWith(`${itemRel}/`)) continue; // 条目目录其余文件（看板数据）不入代码变更
    // REQ-20261213-005：JSON / YAML / TOML 配置（任意目录，小写后缀）归入配置变更——根
    // package.json / package-lock.json 已在前按依赖明细处理不落此分支；测试路径与看板数据
    // 保持既有优先级（不在本分支重复归类）。BUG-20261217-024：改用共享配置清单（含 023 扩展
    // 名 .ini/.cfg/.conf/.xml/.plist/.properties/.editorconfig，排除模式在函数内先判——
    // .env* / *.pem / *.key / *credential* 不按配置识别，维持其它代码口径）
    if (i_isSharedConfigPath(p)) {
      groups.config.push(rec);
      const cfgLines = f_configLineChanges(
        existedBefore ? f_fileAt(root, baselineParent, p) : null,
        existsAfter ? f_fileAt(root, newest, p) : null,
      );
      configDetails.set(p, cfgLines);
      // BUG-20261217-002：JSON / YAML / TOML 配置行数不计入变更行数（非源代码）
      continue;
    }
    // REQ-20261215-005：产品文档变更（第五分类，SPEC-01）——根第一层 .md 与 skills/ 下 .md 的
    // 新增、修改、删除都归入本分类；排在既有配置分支之后（与配置扩展名无重叠，边界见
    // f_isProductDoc 注释）
    if (f_isProductDoc(p)) {
      groups.productDocs.push(rec);
      // BUG-20261217-002：产品文档行数不计入变更行数（非源代码）
      continue;
    }
    if (f_isProduction(p, isSwiftPM, testDirs)) {
      // BUG-20261215-020：Swift 源码公开声明面按 public 声明扫描（掩码扫描，与 JS 导出面
      // 同为 名 → 片段 映射）；SwiftPM 项目没有 package.json 入口面，修改/删除接口不受
      // 清单入口列举限制（public 声明即模块对外接口面），external 警示判定自然为否
      const isSwiftSource = isSwiftPM && f_isSwiftSourcePath(p);
      const f_exportsOf = isSwiftSource ? i_swiftPublicDeclarations : f_publicExports;
      const beforeExports = f_exportsOf(existedBefore ? f_fileAt(root, baselineParent, p) : null);
      const afterExports = f_exportsOf(existsAfter ? f_fileAt(root, newest, p) : null);
      const added = [...afterExports.keys()].filter((n) => !beforeExports.has(n));
      // 同名导出声明片段不同 = 实现/签名修改（中间演化改回则片段一致，净口径下相互抵消）
      const changedAll = [...afterExports.keys()].filter((n) => beforeExports.has(n) && beforeExports.get(n) !== afterExports.get(n));
      const removedAll = [...beforeExports.keys()].filter((n) => !afterExports.has(n));
      // 修改/删除接口仅列举 package.json 入口文件（bin/exports/main）中的变更——入口外生产
      // 文件的同名实现调整属包内收敛；新增接口覆盖全部生产代码（用户口径）
      const inManifest = isSwiftSource || (manifestEntries ? manifestEntries.has(p) : true);
      const changed = inManifest ? changedAll : [];
      const removed = inManifest ? removedAll : [];
      // REQ-20261221-004 SPEC-07：命中「对外接口文件」条目的源码文件无条件入组（条目命中
      // 先于导出面判定，实现微调无导出变化也按条目归类）。
      if (added.length || removed.length || changed.length || categoryHit === 'api') {
        groups.api.push(rec);
        f_accLineStats(f_netLinesOf(p, baselineParent, existedBefore, newest, existsAfter)); // REQ-20261216-019：公开接口文件计入行数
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
      f_accLineStats(otherLines); // REQ-20261216-019：其它代码文件计入行数（复用同一净差异）
    }
  }

  // BUG-20261126-001：用例总数按登记口径——用例文档登记引用解析到的现存用例（与覆盖率报告
  // 同一解析），无登记引用时不可知；REQ-20261208-004 起不再有基线口径的开发用例增删计数。
  const registrations = f_registeredCasesOf(root, itemDir);
  const testCases = f_testCaseSummary({ registrations });

  // REQ-20261201-002 逐笔差异（SPEC-01/02/04）：每笔与父版本比较，从旧到新排列；同一文件跨
  // 提交反复修改时每笔分别保留。读取失败的提交不在逐笔清单（已在 unreadable 如实标明）。
  const timeline = included.map((c) => {
    const parentHash = f_parentOf(root, c.hash);
    const commitManifestEntries = f_manifestEntryPaths(root, c.hash);
    const commitEntries = f_entryPaths(root, c.hash, testDirs);
    const entry = { short: c.short, subject: c.subject, config: [], tests: [], skills: [], api: [], docs: [], productDocs: [], entryFields: [] };
    for (const file of c.files) {
      const p = file.path;
      // BUG-20261225-009：看板数据目录（agent-team-board/data）整目录先于 catalogHit 与共享
      // 扩展名分支排除——REQ-20261221-004 起 catalog config 默认谓词按共享扩展名命中任意目录
      // .json/.yaml，且 catalogHit 分支排在下方条目目录排除（itemRel 行）之前，看板附件
      //（含其他条目的 attachments）借捷径漏进逐笔配置清单；对齐 release-inspect 先例
      //（REQ-20261218-017 SPEC-01），排除覆盖整个看板数据目录而非仅当前条目目录。条目 README
      // 除外：继续走 f_isItemDoc 归需求说明文档变更（docs 通道保留）。聚合路径已有 byPath
      // 层看板过滤（含条目 README 例外），逐笔此处补同一口径。
      if (f_isBoardDataPath(p) && !f_isItemDoc(p)) continue;
      const before = file.existedBefore ? f_fileAt(root, parentHash, p) : null;
      const after = file.existsAfter ? f_fileAt(root, c.hash, p) : null;
      const lines = f_configLineChanges(before, after);
      if (p === 'package.json' || p === 'package-lock.json') {
        const diff = p === 'package.json' ? f_dependencyDiff(root, file.existedBefore ? parentHash : null, c.hash) : [];
        entry.config.push({
          path: p, status: file.status, lines, protected: protectedPaths.has(p),
          ...(p === 'package.json' ? { deps: {
            added: diff.filter((d) => d.action === '新增').map((d) => ({ name: d.name, version: d.version, section: d.section })),
            changed: diff.filter((d) => d.action === '变更').map((d) => ({ name: d.name, section: d.section, from: d.from, to: d.to })),
            removed: diff.filter((d) => d.action === '移除').map((d) => ({ name: d.name, version: d.version, section: d.section })),
          } } : {}),
        });
        if (p === 'package.json') {
          const beforeManifest = f_jsonOrNull(before);
          const afterManifest = f_jsonOrNull(after);
          for (const key of ['bin', 'exports', 'main']) {
            if (JSON.stringify(beforeManifest?.[key] ?? null) !== JSON.stringify(afterManifest?.[key] ?? null)) entry.entryFields.push(`"${key}"`);
          }
        }
        continue;
      }
      // REQ-20261221-004 SPEC-07：命中「项目目录」条目的文件按条目入逐笔清单（与聚合分类
      // 同顺序：skills → SKILLS 文件变更、config → 配置变更、docs → 产品文档变更；tests 由
      // f_isTestPath 承接；api 源码走导出面、非源码只列文件行）。未命中的文件完全按既有
      // 规则分类。
      const categoryHit = f_catalogHit(p);
      if (categoryHit === 'skills') {
        entry.skills.push({ path: p, status: file.status, lines });
        continue;
      }
      if (categoryHit === 'config') {
        entry.config.push({ path: p, status: file.status, lines, protected: protectedPaths.has(p) });
        continue;
      }
      if (categoryHit === 'docs') {
        entry.productDocs.push({ path: p, status: file.status, lines });
        continue;
      }
      if (categoryHit === 'api' && !f_isProduction(p, isSwiftPM, testDirs)) {
        entry.api.push({ path: p, status: file.status, external: false, added: [], changed: [], removed: [], removedFile: false });
        continue;
      }
      if (p === 'eslint.config.mjs' || p === '.gitignore' || p.startsWith('hooks/') || /(^|\/)[^/]*\.config\.(mjs|js|cjs)$/.test(p)
        || (isSwiftPM && (p === 'Package.swift' || p === 'Package.resolved'))) {
        entry.config.push({ path: p, status: file.status, lines, protected: protectedPaths.has(p) });
        continue;
      }
      if (itemRel && p.startsWith(`${itemRel}/`) && /(^|\/)(?:test-cases|testcase)\.md$/.test(p)) continue; // 用例文档：登记变化随用例口径，不单列
      if (f_isTestPath(p)) {
        if (f_JS_RE.test(p)) {
          const change = f_caseChanges(before, after);
          entry.tests.push({ path: p, status: file.status, added: change.added, removed: change.removed, modified: change.modified, unchanged: change.unchanged, harness: change.harness, unknown: change.unknown, lines });
        } else if (isSwiftPM && /\.swift$/.test(p)) {
          // BUG-20261215-020：Swift 测试文件该笔相对父版本的用例级净增减（i_swiftTestMethods
          // 同一口径），无可识别用例变化的文件仍按行级差异入清单
          const beforeMethods = i_swiftTestMethods(before);
          const afterMethods = i_swiftTestMethods(after);
          entry.tests.push({
            path: p, status: file.status, lines,
            added: afterMethods.filter((n) => !beforeMethods.includes(n)),
            removed: beforeMethods.filter((n) => !afterMethods.includes(n)),
          });
        } else {
          entry.tests.push({ path: p, status: file.status, added: [], removed: [], lines });
        }
        continue;
      }
      if (f_isItemDoc(p)) {
        entry.docs.push({ path: p, status: file.status, lines });
        continue;
      }
      if (itemRel && p.startsWith(`${itemRel}/`)) continue; // 条目目录其余文件（看板数据）
      // REQ-20261213-005：JSON / YAML / TOML 配置（任意目录，小写后缀）按普通配置入逐笔清单
      //（该笔相对父版本的行级差异）——看板数据目录已排除，根 package.json / package-lock.json
      // 已在前按依赖特殊项处理不落此分支。BUG-20261217-024：改用共享配置清单（排除模式在
      // 函数内先判，与汇总分支同口径）
      if (i_isSharedConfigPath(p)) {
        entry.config.push({ path: p, status: file.status, lines, protected: protectedPaths.has(p) });
        continue;
      }
      // REQ-20261215-005：产品文档（根第一层 .md 与 skills/ 下 .md）入逐笔清单，带该笔相对
      // 父版本的行级差异（与需求说明文档逐笔条目同构，SPEC-02）
      if (f_isProductDoc(p)) {
        entry.productDocs.push({ path: p, status: file.status, lines });
        continue;
      }
      if (f_isProduction(p, isSwiftPM, testDirs)) {
        // BUG-20261215-020：Swift 源码按 public 声明面扫描；SwiftPM 无清单入口面，修改/删除
        // 接口不受清单入口列举限制，external 按该笔时点的入口集合判定（自然为否）
        const isSwiftSource = isSwiftPM && f_isSwiftSourcePath(p);
        const f_exportsOf = isSwiftSource ? i_swiftPublicDeclarations : f_publicExports;
        const beforeExports = f_exportsOf(before);
        const afterExports = f_exportsOf(after);
        const added = [...afterExports.keys()].filter((n) => !beforeExports.has(n));
        const changedAll = [...afterExports.keys()].filter((n) => beforeExports.has(n) && beforeExports.get(n) !== afterExports.get(n));
        const removedAll = [...beforeExports.keys()].filter((n) => !afterExports.has(n));
        // 修改/删除接口仅列举 package.json 入口文件中的变更（该笔提交时点的清单）；新增接口
        // 覆盖全部生产代码；external 按该笔时点的入口集合判定 ⚠ 标注
        const inManifest = isSwiftSource || commitManifestEntries.has(p);
        const changed = inManifest ? changedAll : [];
        const removed = inManifest ? removedAll : [];
        // REQ-20261221-004 SPEC-07：命中「对外接口文件」条目的源码文件无条件入逐笔清单。
        if (added.length || removed.length || changed.length || categoryHit === 'api') {
          entry.api.push({ path: p, status: file.status, external: commitEntries.has(p), added, changed, removed, removedFile: !file.existsAfter && file.existedBefore && inManifest });
          continue;
        }
      }
      // 其它代码变更：不进检视区（概览文件计数仍计入）
    }
    // REQ-20261221-011 SPEC-03：同笔提交内受保护配置文件排在其余配置文件之前（稳定排序，
    // 无受保护行时顺序与现在逐字一致）——落盘 md、界面载荷与详情弹层共用同一顺序。
    entry.config.sort((a, b) => (b.protected === true) - (a.protected === true));
    return entry;
  });

  const payload = f_payloadOf({ itemId, commits: included.length, excluded, unreadable, timeline, groups, apiList, depDetails, entryFields, testsList, configDetails, testCases, lineStats, protectedPaths });
  const text = f_reportText({ included, unreadable, excluded, groups, payload,
    mergedFiles: deps.commits ? [...byPath.keys()] : null });
  const reportPath = path.join(itemDir, f_REPORT_NAME);
  if (itemDir) fs.writeFileSync(reportPath, text, 'utf8');
  const commitResult = (deps.commit || ((args) => i_commitCoverageReport({ projectRoot: root, itemId, itemDir, fileName: f_REPORT_NAME, desc: '开发代码变更报告' })))({ reportName: f_REPORT_NAME });
  return { status: 'generated', reportFile: f_REPORT_NAME, commit: commitResult, commits: included.length, excluded, unreadable: unreadable.length };
}

// 私有：测试文件用例标题集合（关联提交口径的弹层计数用）——见 f_testCases。
function f_testCaseTitles(source) {
  return new Set(f_testCases(source).cases.map((c) => c.title));
}

// 私有：用例调用的标题——test()/it() 或其修饰形式（对象为 test / it 的成员调用）且首参为
// 字符串字面量；不是用例调用返回 null。
function f_caseTitleOf(node) {
  if (node.type !== 'CallExpression') return null;
  const callee = node.callee;
  let name = null;
  if (callee?.type === 'Identifier') name = callee.name;
  else if (callee?.type === 'MemberExpression' && !callee.computed && callee.object?.type === 'Identifier' && f_CASE_MODIFIERS.has(callee.property?.name)) name = callee.object.name;
  if (name !== 'test' && name !== 'it') return null;
  const first = node.arguments?.[0];
  return first?.type === 'Literal' && typeof first.value === 'string' ? first.value : null;
}

// 私有：按指定语法解析并收集用例（标题 + 调用源码片段 + 位置）；解析失败返回 null。
function f_parseCases(source, sourceType) {
  try {
    const ast = f_espreeParse(source, { ecmaVersion: 'latest', sourceType });
    const cases = [];
    const f_visit = (node) => {
      if (!node || typeof node !== 'object') return;
      const title = f_caseTitleOf(node);
      if (title != null) cases.push({ title, text: source.slice(node.start, node.end), start: node.start, end: node.end });
      for (const key of Object.keys(node)) {
        if (key === 'parent' || key === 'loc' || key === 'range') continue;
        const child = node[key];
        if (Array.isArray(child)) {
          for (const c of child) f_visit(c);
        } else if (child && typeof child === 'object') f_visit(child);
      }
    };
    f_visit(ast);
    return { ok: true, cases };
  } catch (error) {
    return null;
  }
}

// 私有：测试脚本的用例清单——先按模块语法解析，失败再按脚本语法（CommonJS 测试文件）；
// 都失败 ok=false，调用方按「无法按用例区分」处理，不阻塞报告生成。
function f_testCases(source) {
  return f_parseCases(source, 'module') || f_parseCases(source, 'script') || { ok: false, cases: [] };
}

// 私有：条目用例文档原文——test-cases.md 优先，存量项目名 testcase.md 兜底；都缺失返回空串。
function f_casesDocText(itemDir) {
  if (!itemDir) return '';
  let text = '';
  for (const name of ['test-cases.md', 'testcase.md']) {
    try {
      text = fs.readFileSync(path.join(itemDir, name), 'utf8');
      break;
    } catch (error) {
      text = ''; // 显式预期失败：无此文档即无登记来源，尝试存量文件名
    }
  }
  return text;
}

// 私有：本条目登记口径用例（BUG-20261126-001）——用例文档的 code-ref-js 引用逐一经
// i_resolveRegisteredCases 解析当前工作区源码：解析到具名 test()/it() 注册的记入 cases
// （即「登记用例」），其余（文件缺失 / 方法不存在或不唯一 / 解析失败 / 缺 method）连同
// 原因记入 invalid。refs 为解析前的引用条数：为 0 表示用例文档没有任何系统能读取的登记
// 引用，用例总数不可知（不给其他口径的数字凑数）。
function f_registeredCasesOf(root, itemDir) {
  const refs = i_codeRefJsBlocks(f_casesDocText(itemDir));
  const resolved = i_resolveRegisteredCases({ root, refs });
  return { refs: refs.length, ...resolved };
}

// 私有：无脚本用例明细时的空结果；unknown=true 表示文件有变化但无法按用例区分（解析失败）。
function f_noCaseChange(unknown) {
  return { added: [], removed: [], modified: [], unchanged: [], harness: false, unknown };
}

// 私有：按标题分组用例源码片段。
function f_groupCases(cases) {
  const grouped = new Map();
  for (const c of cases) grouped.set(c.title, [...(grouped.get(c.title) || []), c.text]);
  return grouped;
}

// 私有：去掉用例调用后的其余代码（导入 / 辅助函数 / 装配），用于判断用例外代码是否有变化。
function f_outsideCases(source, cases) {
  let out = '';
  let cursor = 0;
  for (const c of [...cases].sort((a, b) => a.start - b.start)) {
    out += source.slice(cursor, c.start);
    cursor = c.end;
  }
  return out + source.slice(cursor);
}

// 私有：用例级净变化——按标题配对开发前后的用例：源码片段一致记未改；标题相同但片段不同
// 记修改（标题未变、实现有改）；两侧数量之差按标题记新增 / 删除（同名重复用例逐个配对）。
// 同一文件只改 1 个用例时只算 1 个修改，不把整文件用例算成修改。harness = 用例调用之外的
// 代码有变化。任一侧无法解析时 unknown=true 且不给用例明细（不猜测，不计入用例计数）。
function f_caseChanges(oldText, newText) {
  const before = oldText == null ? { ok: true, cases: [] } : f_testCases(oldText);
  const after = newText == null ? { ok: true, cases: [] } : f_testCases(newText);
  if (!before.ok || !after.ok) return f_noCaseChange(true);
  const beforeBy = f_groupCases(before.cases);
  const afterBy = f_groupCases(after.cases);
  const added = [], removed = [], modified = [], unchanged = [];
  for (const [title, afterTexts] of afterBy) {
    const olds = [...(beforeBy.get(title) || [])];
    const fresh = [];
    for (const text of afterTexts) {
      const at = olds.indexOf(text);
      if (at >= 0) olds.splice(at, 1); // 片段与开发前一致：配对抵消
      else fresh.push(text);
    }
    for (let k = 0; k < afterTexts.length - fresh.length; k++) unchanged.push(title);
    const pairs = Math.min(olds.length, fresh.length);
    for (let k = 0; k < pairs; k++) modified.push(title);
    for (let k = pairs; k < fresh.length; k++) added.push(title);
    for (let k = pairs; k < olds.length; k++) removed.push(title);
  }
  for (const [title, beforeTexts] of beforeBy) {
    if (!afterBy.has(title)) for (let k = 0; k < beforeTexts.length; k++) removed.push(title);
  }
  // 用例外代码只比空白与分号之外的字符：用例增删会连带改变用例之间的换行分隔与语句分号，
  // 不应算作用例外代码变化
  const f_harnessCode = (text, cases) => f_outsideCases(text, cases).replace(/[\s;]/g, '');
  const harness = oldText != null && newText != null && f_harnessCode(oldText, before.cases) !== f_harnessCode(newText, after.cases);
  return { added, removed, modified, unchanged, harness, unknown: false };
}

// 私有：报告的用例口径数据——用例总数（BUG-20261126-001 起按登记口径：登记引用解析到的
// 现存用例，与覆盖率报告同一解析；无登记引用时为 null，不拿其他口径数字凑数）。
// invalidRefs 原样带给界面载荷（失效登记引用清单）。REQ-20261208-004：不再有基线口径的
// AI 开发后用例增删改计数。
function f_testCaseSummary({ registrations }) {
  const total = registrations.refs ? registrations.cases.length : null;
  return { total, invalidRefs: registrations.invalid };
}

// 私有：文件行级变更（按位置的成块差异，配置与测试文件共用，REQ-20261125-002）——用 jsdiff
// structuredPatch（npm diff 包，BSD-3-Clause，见条目 licenses.md）计算改动块：块按文件顺序
// 排列，块内旧行紧邻新行（先减后加），并带前后未改动行帮助定位（上下文 f_DIFF_CONTEXT 行）。
// added/removed 为块内新增/删除行清单（弹层计数与文字报告沿用「行 +N −M」口径），hunks 为
// 按位置的块清单（start = 旧文件起始行，rows.k ∈ add/del/ctx），弹层据此按文件内位置成对
// 显示旧行与新行。截断护栏 f_CONFIG_LINE_CAP 仅防病态体量（按加/减行合计数计，上下文行不
// 计入配额），常规场景不省略（用户口径：右栏展示全量代码变更点）；超限后不再收行，剩余
// 加/减行计入 addedOmitted / removedOmitted，末尾给省略提示。
const f_CONFIG_LINE_CAP = 2000;
const f_DIFF_CONTEXT = 3;
function f_configLineChanges(oldText, newText) {
  const patch = f_jsdiffPatch('a', 'b', oldText == null ? '' : String(oldText), newText == null ? '' : String(newText), '', '', { context: f_DIFF_CONTEXT });
  const hunks = [];
  let shown = 0;
  let addedOmitted = 0;
  let removedOmitted = 0;
  let truncated = false;
  for (const hunk of patch.hunks) {
    const rows = [];
    let changed = false;
    for (const line of hunk.lines) {
      const kind = line[0] === '+' ? 'add' : (line[0] === '-' ? 'del' : 'ctx');
      if (kind === 'ctx') {
        if (!truncated) rows.push({ k: 'ctx', t: line.slice(1) });
        continue;
      }
      if (truncated || shown >= f_CONFIG_LINE_CAP) {
        truncated = true; // 超限后本块及后续块的加/减行不再收，只累计省略数
        if (kind === 'add') addedOmitted += 1;
        else removedOmitted += 1;
        continue;
      }
      shown += 1;
      changed = true;
      rows.push({ k: kind, t: line.slice(1) });
    }
    if (changed) hunks.push({ start: hunk.oldStart, rows });
  }
  const added = [], removed = [];
  for (const h of hunks) for (const r of h.rows) {
    if (r.k === 'add') added.push(r.t);
    else if (r.k === 'del') removed.push(r.t);
  }
  return { added, removed, addedOmitted, removedOmitted, hunks };
}

// 私有：单文件净差异的行数统计（REQ-20261216-019 SPEC-02 口径）——对每个差异块，把「连续
// 若干条删除行紧跟连续若干条新增行」的替换段按位置配对：配对数计「修改」，配对后剩余新增
// 计「新增」、剩余删除计「删除」；块首新增段（先增后删形态）与被上下文行隔开的增删段不
// 配对，各自如实计入；护栏截断省略行（addedOmitted / removedOmitted）不参与配对，分别按
// 新增 / 删除计入。lines 为 f_configLineChanges 的净差异结果（与弹层逐行差异同一基线）。
function f_lineStatsOf(lines) {
  const out = { added: 0, modified: 0, deleted: 0 };
  if (!lines || !Array.isArray(lines.hunks)) return out;
  const f_runLen = (rows, start, kind) => {
    let n = 0;
    while (start + n < rows.length && rows[start + n].k === kind) n += 1;
    return n;
  };
  for (const hunk of lines.hunks) {
    const rows = hunk.rows;
    let i = 0;
    while (i < rows.length) {
      if (rows[i].k === 'ctx') { i += 1; continue; }
      const run = f_runLen(rows, i, rows[i].k);
      if (rows[i].k === 'del' && i + run < rows.length && rows[i + run].k === 'add') {
        // 删除段紧跟新增段：按位置配对，min(删, 增) 计修改，余量分别计删除 / 新增
        const adds = f_runLen(rows, i + run, 'add');
        const pairs = Math.min(run, adds);
        out.modified += pairs;
        out.deleted += run - pairs;
        out.added += adds - pairs;
        i += run + adds;
        continue;
      }
      if (rows[i].k === 'del') out.deleted += run;
      else out.added += run; // 先增后删 / 孤立新增段：不配对，整段计新增
      i += run;
    }
  }
  out.added += lines.addedOmitted || 0;
  out.deleted += lines.removedOmitted || 0;
  return out;
}

// 私有：界面弹层数据（dev-changes-json 围栏，随 md 落盘）——前端测试报告第二块据此渲染
// 聚合摘要行与「详情」弹提示框；结构与 md 各节一一对应。
// timeline（REQ-20261201-002）：逐笔检视清单（旧 → 新）——每笔提交 × 五类文件触达（config/
// tests/api/docs/productDocs，各带该笔相对父版本的差异），前端弹层按提交从旧到新组织；unreadable 为读取
// 失败的提交清单（编号 + 主题），页面在摘要行下方如实标明。
// configDetails：配置文件的行级变更（路径 → { added, removed, omitted }），供旧报告弹层显示。
// 用户口径：其它代码变更与纯留痕排除提交不出现在检视报告（摘要行、md 小节、payload 均不产出；
// 概览的纯留痕计数与开发变更文件计数仍如实呈现）。
// testCases（BUG-20261126-001 / REQ-20261208-004）：登记口径的用例总数与失效登记引用清单
// invalidRefs；不再保留开发基线状态（testBaseline）与按基线配对的用例计数 / 用例外代码标记——
// 聚合 tests 行只带文件净状态与用例标题净增减，逐笔用例明细由 timeline 承担。
// lineStats（REQ-20261216-019）：变更行数汇总 { added, modified, deleted }（SPEC-02 配对口径，
// 与概览「开发变更文件」同一清单）——前端据此渲染「变更行数」汇总段；旧报告无此字段时不显示。
function f_payloadOf({ itemId, commits, excluded, unreadable = [], timeline = [], groups, apiList, depDetails, entryFields, testsList = [], configDetails = new Map(), testCases = null, lineStats = null, protectedPaths = new Set() }) {
  return {
    itemId,
    commits,
    excluded,
    unreadable,
    lineStats,
    timeline,
    // REQ-20261221-011 SPEC-03：聚合配置行带 protected 布尔（与逐笔同源：同一命中集合判定）；
    // 无清单项目一律 false。
    config: groups.config.map((r) => ({ path: r.path, status: r.status, protected: protectedPaths.has(r.path), ...(configDetails.get(r.path) || { added: [], removed: [], addedOmitted: 0, removedOmitted: 0 }) })),
    // REQ-20261221-004 SPEC-07：SKILLS 文件变更检查项（命中「SKILLS 文件」条目的变更文件；
    // 旧报告无此字段时前端按缺失处理不显示）。
    skills: groups.skills.map((r) => ({ path: r.path, status: r.status })),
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
    docs: groups.docs.map((r) => ({ path: r.path, status: r.status })),
    // REQ-20261215-005：产品文档汇总清单（路径 + 净状态），供页面与后续核对使用
    productDocs: groups.productDocs.map((r) => ({ path: r.path, status: r.status })),
    entryFields,
    testCases,
  };
}

// 私有：单个测试文件的报告行——按提交写文件状态与行数增减（REQ-20261208-004：不再展示
// 用例增删改明细与用例外代码提示，逐笔用例配对只保留在界面弹层的「用例明细」里）。
function f_caseChangeText(detail) {
  const parts = [];
  if (detail.lines) parts.push(`行 +${detail.lines.added.length + detail.lines.addedOmitted} −${detail.lines.removed.length + detail.lines.removedOmitted}`);
  return parts.join('；');
}

// 私有：逐笔块的行级差异 md 行（+ 新增 / − 删除，含省略提示）——按提交展示该笔的实际变更行，
// 便于评审从报告文字直接追溯每笔对规格、用例与配置的具体修改（REQ-20261201-002）。
function f_mdDiffLines(lines, indent) {
  const out = [];
  for (const t of lines.added) out.push(`${indent}- + ${t}`);
  for (const t of lines.removed) out.push(`${indent}- − ${t}`);
  if (lines.addedOmitted) out.push(`${indent}- …（新增另有 ${lines.addedOmitted} 行省略）`);
  if (lines.removedOmitted) out.push(`${indent}- …（移除另有 ${lines.removedOmitted} 行省略）`);
  return out;
}

// 私有：报告 Markdown（确定性输出，无时间戳——重复生成内容一致走提交跳过路径）。
// REQ-20261201-002：四个检视区（配置 / 测试用例 / 公开接口 / 需求说明文档）均按提交从旧到新
// 逐笔组织——每笔先给「提交短号 主题」，再缩进列出该笔的文件与实际差异行（每笔与父版本比较）；
// 纯报告留痕提交整笔排除，无法读取的提交在概览标明编号。末尾附 dev-changes-json 围栏
//（界面弹层数据源，前端解析渲染，人类读者可忽略）。
function f_reportText({ included, unreadable, excluded, groups, payload, mergedFiles }) {
  const lines = [];
  const timeline = payload.timeline || [];
  const f_plusMinus = (l) => `+${l.added.length + l.addedOmitted} −${l.removed.length + l.removedOmitted}`;
  lines.push('## 概览');
  lines.push('');
  lines.push(`- 关联提交：${included.length + excluded + unreadable.length} 条（其中纯报告留痕 ${excluded} 条不计入本报告）`);
  for (const u of unreadable) lines.push(`- 无法读取的提交：${u.short} ${u.subject}（这一笔的变更内容缺失，其余提交正常检视）`);
  // REQ-20261215-005：产品文档计入开发变更文件总数（迁移自「其它代码变更」仅计数口径，总数不变）
  lines.push(`- 开发变更文件：${groups.config.length + groups.deps.length + groups.tests.length + groups.skills.length + groups.api.length + groups.docs.length + groups.productDocs.length + groups.other.length} 个`);
  // REQ-20261216-019（SPEC-03）：概览在「开发变更文件」行后新增变更行数行——数字取
  // payload.lineStats（与摘要汇总段同源一致）；无可统计变更显示「无变更」，不冒充三个 0
  const ls = payload.lineStats;
  if (ls) {
    lines.push(!ls.added && !ls.modified && !ls.deleted
      ? '- 变更行数：无变更'
      : `- 变更行数：新增 ${ls.added} 行 · 修改 ${ls.modified} 行 · 删除 ${ls.deleted} 行`);
  }
  lines.push('');
  // 配置变更小节并入依赖明细（用户口径：依赖变更合并到配置变更，package.json 也是配置文件）
  lines.push('## 配置变更');
  lines.push('');
  let configShown = false;
  for (const entry of timeline) {
    const parts = [];
    // REQ-20261221-011 SPEC-03：逐笔清单已在载荷构造处按「受保护排前」排序，这里直接按序
    // 写出；受保护文件行行尾带「（受保护）」标记，行数统计照旧。
    for (const c of entry.config) {
      if (c.deps) {
        for (const d of c.deps.added) parts.push(`  - package.json 新增依赖：${d.name}@${d.version}（${d.section}）`);
        for (const d of c.deps.changed) parts.push(`  - package.json 依赖：${d.name}@${d.from} → ${d.to}（${d.section}）`);
        for (const d of c.deps.removed) parts.push(`  - package.json 移除依赖：${d.name}@${d.version}（${d.section}）`);
        continue;
      }
      parts.push(`  - \`${c.path}\`（${f_plusMinus(c.lines)}）${c.protected === true ? '（受保护）' : ''}`);
      parts.push(...f_mdDiffLines(c.lines, '    '));
    }
    if (parts.length) { lines.push(`- ${entry.short} ${entry.subject}`, ...parts); configShown = true; }
  }
  if (!configShown) lines.push('- 本轮无');
  lines.push('');
  lines.push('## 测试用例变更');
  lines.push('');
  // REQ-20261208-004：不再交代基线统计口径——直接按提交逐笔列出；用例总数仍按登记口径
  //（BUG-20261126-001），失效登记引用逐条注明（EXPECT-02：范围无法确定时如实说明，不拿
  // 其他口径的数字凑数）。
  const cases = payload.testCases;
  if (cases && cases.total != null) {
    lines.push(`- 用例总数：${cases.total}（test-cases.md 登记引用解析到的现存用例）`);
  } else if (cases) {
    lines.push('- 用例总数：无法统计——test-cases.md（或 testcase.md）无登记引用（code-ref-js），无法确定本条目登记用例');
  }
  // BUG-20261126-001（EXPECT-02）：失效登记引用逐条注明（方法名与原因），不静默丢弃
  for (const ref of cases?.invalidRefs || []) {
    lines.push(`- 无法解析的登记引用：\`${ref.path}\` 的 ${ref.method}（${ref.error}），不计入用例总数`);
  }
  let testsShown = false;
  for (const entry of timeline) {
    const parts = [];
    for (const t of entry.tests) {
      parts.push(`  - \`${t.path}\`（${f_STATUS_LABELS[t.status] || '变更文件'}）：${f_caseChangeText(t)}`);
      parts.push(...f_mdDiffLines(t.lines, '    '));
    }
    if (parts.length) { lines.push(`- ${entry.short} ${entry.subject}`, ...parts); testsShown = true; }
  }
  if (!testsShown) lines.push('- 本轮无');
  lines.push('');
  lines.push('## 公开接口变更');
  lines.push('');
  let apiShown = false;
  for (const entry of timeline) {
    const parts = [];
    for (const key of entry.entryFields) parts.push(`  - package.json 入口字段 ${key} 变更 · ${entry.short}`);
    for (const detail of entry.api) {
      const bits = [];
      if (detail.removedFile) bits.push('文件删除，接口面整体移除');
      if (detail.added.length) bits.push(`新增接口 ${detail.added.join('、')}`);
      if (detail.changed.length) bits.push(`修改接口 ${detail.changed.join('、')}`);
      if (detail.removed.length) bits.push(`删除接口 ${detail.removed.join('、')}`);
      parts.push(`  - \`${detail.path}\`：${bits.join('；')} · ${entry.short}${f_apiWarnSuffix(detail)}`);
    }
    if (parts.length) { lines.push(`- ${entry.short} ${entry.subject}`, ...parts); apiShown = true; }
  }
  if (!apiShown) lines.push('- 本轮无');
  lines.push('');
  lines.push('## 需求说明文档变更');
  lines.push('');
  let docsShown = false;
  for (const entry of timeline) {
    const parts = [];
    for (const d of entry.docs) {
      parts.push(`  - \`${d.path}\`（${f_STATUS_LABELS[d.status] || '变更文件'}）：行 ${f_plusMinus(d.lines)}`);
      parts.push(...f_mdDiffLines(d.lines, '    '));
    }
    if (parts.length) { lines.push(`- ${entry.short} ${entry.subject}`, ...parts); docsShown = true; }
  }
  if (!docsShown) lines.push('- 本轮无');
  // REQ-20261221-004 SPEC-07：SKILLS 文件变更小节（新增检查项）——命中「SKILLS 文件」条目的
  // 变更文件逐笔列出（排在产品文档变更之前），与需求说明文档变更小节同构；无记录时「本轮无」
  lines.push('## SKILLS 文件变更');
  lines.push('');
  let skillsShown = false;
  for (const entry of timeline) {
    const parts = [];
    for (const d of entry.skills || []) {
      parts.push(`  - \`${d.path}\`（${f_STATUS_LABELS[d.status] || '变更文件'}）：行 ${f_plusMinus(d.lines)}`);
      parts.push(...f_mdDiffLines(d.lines, '    '));
    }
    if (parts.length) { lines.push(`- ${entry.short} ${entry.subject}`, ...parts); skillsShown = true; }
  }
  if (!skillsShown) lines.push('- 本轮无');
  // REQ-20261215-005：产品文档变更小节——紧跟需求说明文档变更小节之后，逐笔列出提交短号、
  // 主题、文件路径（状态）与实际差异行，与需求说明文档变更小节同构；无记录时「本轮无」
  lines.push('## 产品文档变更');
  lines.push('');
  let productDocsShown = false;
  for (const entry of timeline) {
    const parts = [];
    for (const d of entry.productDocs || []) {
      parts.push(`  - \`${d.path}\`（${f_STATUS_LABELS[d.status] || '变更文件'}）：行 ${f_plusMinus(d.lines)}`);
      parts.push(...f_mdDiffLines(d.lines, '    '));
    }
    if (parts.length) { lines.push(`- ${entry.short} ${entry.subject}`, ...parts); productDocsShown = true; }
  }
  if (!productDocsShown) lines.push('- 本轮无');
  if (mergedFiles?.length) {
    lines.push('', '## 本次合回的文件', '');
    for (const file of mergedFiles) lines.push(`- \`${file}\``);
  }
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
