// REQ-20261221-004 项目目录分类的共享存储（「项目目录」设置分区、发布清单对比、代码检视、
// 测试目录解析四个使用方的唯一数据源）。存储 <dataDir>/runtime/project-dirs/catalog.json
//（runtime 仅本地留存，不进 git；与 runtime/builds/release-diff-declares.json 同位阶），
// 形态 { version, updatedAt, migratedAt, manual: { <分类键>: [{ path, type }] } }——手动条目
// 只存用户添加的，默认行每次现算不落盘（design 第 3 节）。读取归一口径：文件缺失、损坏、
// 分类键未知、形态非法的条目一律丢弃，按空清单返回，不阻塞读取方、不回写（旧声明存储
// release-declares-store.mjs 已随本单退役删除，归一口径沿用其既有约定）。读取独立成叶子模块——检视分类（case-dev-changes）与测试目录解析（commit-store）
// 只读 catalog，不能反向依赖 release-inspect（依赖规则禁止成环）；旧数据迁移（任务设置
// testing.testDirs 与旧补充声明）在首读时自动做一次，直接 fs 读旧文件（不经 task-settings
// 模块，避免依赖环）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
// 从叶子模块 core-base 取错误类型与原子写（不经 core——core 反向牵 batch / worktree，
// 会与 commit-store / case-dev-changes 的既有依赖构成循环）。
import { i_AtbError, i_writeJsonAtomic } from './core-base.mjs';
import { i_isSharedConfigPath } from './config-scope.mjs';
import { i_lintConfigDirValues } from './stack-support/js/lintest-info.mjs';

// 七个分类键与中文名（依次对应界面七行：测试代码 / 构建代码 / 界面代码 /
// SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件；README SPEC-01 固定顺序）。
// 文件私有（分类表只在本模块与前端展示各有一份，跨文件无消费方）。
const f_PROJECT_DIR_CATEGORIES = [
  ['tests', '测试代码'],
  ['build', '构建代码'],
  ['ui', '界面代码'],
  ['skills', 'SKILLS 文件'],
  ['config', '配置文件'],
  ['docs', '产品使用文档'],
  ['api', '对外接口文件'],
];

const f_CATEGORY_KEYS = f_PROJECT_DIR_CATEGORIES.map(([key]) => key);
const f_CATEGORY_TITLES = new Map(f_PROJECT_DIR_CATEGORIES);

// 私有：分类中文名（保存校验的错误文案点名所在分类用）。
function f_projectDirCategoryTitle(key) {
  return f_CATEGORY_TITLES.get(String(key || '')) || String(key || '');
}

// 私有：存储文件路径 <dataDir>/runtime/project-dirs/catalog.json。
function f_projectDirsFile(dataDir) {
  return path.join(dataDir, 'runtime', 'project-dirs', 'catalog.json');
}

// 私有：路径归一（去掉前导 ./ 与首尾空白、反斜杠转正斜杠；条目写的是仓库根相对路径）。
const f_normRel = (v) => String(v ?? '').trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');

// 私有：条目路径校验——只收仓库根相对路径；绝对路径（/ 或盘符开头）与含 .. 段的填写拒绝，
// 返回归一后的路径（同 release-inspect 既有校验口径，本单收敛到本模块共用）。
function f_validateRelPath(raw) {
  const s = f_normRel(raw);
  if (!s) throw new i_AtbError('路径不能为空');
  if (s.startsWith('/') || /^[A-Za-z]:/.test(s) || s.split('/').includes('..')) {
    throw new i_AtbError(`只能填仓库根相对路径：${s}`);
  }
  return s;
}

// 私有：空手动条目表（七键齐全）。
function f_emptyManual() {
  const manual = {};
  for (const key of f_CATEGORY_KEYS) manual[key] = [];
  return manual;
}

// 私有：手动条目表归一——非数组键按空、未知分类键丢弃、条目形态非法（path 非字符串 /
// type 不是 dir|file）逐条丢弃；同分类内重复条目去重。
function f_normalizeManual(raw) {
  const manual = f_emptyManual();
  if (!raw || typeof raw !== 'object') return manual;
  for (const [key, list] of Object.entries(raw)) {
    if (!f_CATEGORY_KEYS.includes(key) || !Array.isArray(list)) continue;
    const seen = new Set();
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') continue;
      const p = typeof entry.path === 'string' ? f_normRel(entry.path) : '';
      const type = entry.type === 'dir' ? 'dir' : entry.type === 'file' ? 'file' : null;
      if (!p || !type || p.split('/').includes('..') || p.startsWith('/') || /^[A-Za-z]:/.test(p)) continue;
      const id = `${type}:${p}`;
      if (seen.has(id)) continue;
      seen.add(id);
      manual[key].push({ path: p, type });
    }
  }
  return manual;
}

// 私有：读已存在的 catalog 文本（缺失 / 不可读返回 null——调用方据此触发首读迁移）。
function f_readCatalogText(dataDir) {
  try {
    return fs.readFileSync(f_projectDirsFile(dataDir), 'utf8');
  } catch {
    return null;
  }
}

// 私有：原子写 catalog（mkdir + 原子替换；migratedAt 沿用既有值保持「迁移只做一次」）。
function f_writeCatalog(dataDir, manual, migratedAt) {
  fs.mkdirSync(path.dirname(f_projectDirsFile(dataDir)), { recursive: true });
  i_writeJsonAtomic(f_projectDirsFile(dataDir), {
    version: 1,
    updatedAt: new Date().toISOString(),
    migratedAt: migratedAt || null,
    manual,
  });
}

// 私有：旧数据首读迁移（catalog 文件不存在时做一次）——任务设置 testing.testDirs 并入
// 测试代码目录条目，旧补充声明按原分类并入手动行文件条目；两个旧文件保留不删，迁移后
// 不再作为任何消费方的来源（SPEC-05）。迁移路径非法的条目丢弃（归一口径）。确有旧数据
// 可迁（迁移结果非空）才落盘：没有旧数据的项目不做「空迁移」写盘，保存前的面板读取保持
// catalog 不存在的现状（未保存的草稿不落盘的口径不受读取影响）。
function f_migrateLegacy(dataDir) {
  const manual = f_emptyManual();
  let legacySettings = null;
  try {
    legacySettings = JSON.parse(fs.readFileSync(path.join(dataDir, 'runtime', 'tasks', 'settings.json'), 'utf8'));
  } catch { legacySettings = null; } // 设置文件缺失 / 损坏：该来源按空处理
  for (const dir of (Array.isArray(legacySettings?.testing?.testDirs) ? legacySettings.testing.testDirs : [])) {
    try {
      const p = f_validateRelPath(dir);
      if (!manual.tests.some((e) => e.path === p)) manual.tests.push({ path: p, type: 'dir' });
    } catch { continue; } // 非法旧值（绝对路径 / 含 .. 段）：显式预期失败，丢弃该条
  }
  let legacyDeclares = null;
  try {
    legacyDeclares = JSON.parse(fs.readFileSync(path.join(dataDir, 'runtime', 'builds', 'release-diff-declares.json'), 'utf8'));
  } catch { legacyDeclares = null; } // 声明文件缺失 / 损坏：该来源按空处理
  for (const [p, v] of Object.entries(legacyDeclares?.files && typeof legacyDeclares.files === 'object' ? legacyDeclares.files : {})) {
    const category = v?.category;
    if (!['config', 'api', 'docs'].includes(category)) continue;
    try {
      const rel = f_validateRelPath(p);
      if (!manual[category].some((e) => e.path === rel)) manual[category].push({ path: rel, type: 'file' });
    } catch { continue; } // 非法旧值（绝对路径 / 含 .. 段）：显式预期失败，丢弃该条
  }
  if (!f_CATEGORY_KEYS.some((key) => manual[key].length)) {
    return { migratedAt: null, manual }; // 无旧数据可迁：不写 catalog（保持未落盘现状）
  }
  const migratedAt = new Date().toISOString();
  f_writeCatalog(dataDir, manual, migratedAt);
  return { migratedAt, manual };
}

// 内部：归一读 + 首读迁移。catalog 文件不存在 → 迁移一次并落盘（migratedAt 置位）；文件已
// 存在（含损坏）不再迁移——损坏按空清单返回、不回写，避免覆盖人工修复，旧数据仍在旧文件里。
// 返回 { migratedAt, manual }（manual 七键齐全，条目 { path, type } 已归一去重）。
export function i_readProjectDirs(dataDir) {
  const text = dataDir ? f_readCatalogText(dataDir) : null;
  if (text === null) {
    if (!dataDir) return { migratedAt: null, manual: f_emptyManual() };
    return f_migrateLegacy(dataDir);
  }
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { parsed = null; }
  if (!parsed || typeof parsed !== 'object') return { migratedAt: null, manual: f_emptyManual() };
  return { migratedAt: parsed.migratedAt || null, manual: f_normalizeManual(parsed.manual) };
}

// 内部：整份手动条目保存（面板「保存」）：先校验（SPEC-09 跨分类重复 + 路径校验 + 形态）
// 后原子写。校验失败抛 AtbError（400，可操作文案），不落盘、既有 catalog 不动。同分类内
// 重复条目去重；范围重叠的目录条目允许（scripts 与 scripts/tests 分属不同分类不算重复）。
export function i_saveProjectDirs(dataDir, manualDraft) {
  if (!manualDraft || typeof manualDraft !== 'object' || Array.isArray(manualDraft)) {
    throw new i_AtbError('保存内容必须是按分类组织的手动条目对象');
  }
  for (const key of Object.keys(manualDraft)) {
    if (!f_CATEGORY_KEYS.includes(key)) throw new i_AtbError(`未知分类：${key}`);
  }
  const manual = f_emptyManual();
  for (const key of f_CATEGORY_KEYS) {
    const list = manualDraft[key];
    if (list == null) continue;
    if (!Array.isArray(list)) throw new i_AtbError(`分类「${f_projectDirCategoryTitle(key)}」的条目必须是清单`);
    const seen = new Set();
    for (const entry of list) {
      if (!entry || typeof entry !== 'object') throw new i_AtbError(`分类「${f_projectDirCategoryTitle(key)}」的条目形态不合法`);
      const type = entry.type === 'dir' ? 'dir' : entry.type === 'file' ? 'file' : null;
      if (!type) throw new i_AtbError(`条目类型只能是目录或文件：${String(entry.path ?? '')}`);
      const p = f_validateRelPath(entry.path);
      const id = `${type}:${p}`;
      if (!seen.has(id)) {
        seen.add(id);
        manual[key].push({ path: p, type });
      }
    }
  }
  // SPEC-09：完全相同的条目（同路径同形态）不能同时出现在两个分类——拒绝并提示它已在哪个
  // 分类（错误文案点名发现冲突的分类中文名，页面把该文案就近显示在保存栏错误位）。
  const owner = new Map();
  for (const key of f_CATEGORY_KEYS) {
    for (const entry of manual[key]) {
      const id = `${entry.type}:${entry.path}`;
      if (owner.has(id)) {
        throw new i_AtbError(`「${entry.path}」已在「${f_projectDirCategoryTitle(key)}」分类中，同一分类条目不能同时出现在两个分类`);
      }
      owner.set(id, key);
    }
  }
  // 先读一次：保证「首读迁移」先行——保存不得绕过迁移把旧数据闷在旧文件里（migratedAt
  // 随读取结果保留，迁移只做一次的口径不变）。
  const prior = i_readProjectDirs(dataDir);
  f_writeCatalog(dataDir, manual, prior.migratedAt);
  return { manual };
}

// 内部：删除单条手动条目（面板 × 与页签「移出」同通道，幂等）：category 给出且合法时只删
// 该分类，省略（或非法）时跨全部分类删该路径条目（页签「移出」的手动条目清单缺分类时的
// 兜底口径）；path 按仓库相对路径归一后匹配，type 给出时同时匹配形态（省略时删该路径任意
// 形态）。清单里没有的条目原样忽略。catalog 不存在时先经 i_readProjectDirs 触发首读迁移
// 再删，保证迁移一次性不被绕过。
export function i_removeProjectDir(dataDir, { category, path, type } = {}) {
  const read = i_readProjectDirs(dataDir);
  let target;
  try {
    target = f_validateRelPath(path);
  } catch {
    return { manual: read.manual }; // 非法路径无可删条目：幂等返回现状
  }
  const keys = f_CATEGORY_KEYS.includes(String(category || '')) ? [String(category)] : f_CATEGORY_KEYS;
  for (const key of keys) {
    read.manual[key] = read.manual[key].filter((e) => {
      if (e.path !== target) return true; // 不同路径：保留
      if (type === 'dir' || type === 'file') return e.type !== type; // 指明形态：只删同形态
      return false; // 未指明形态：删该路径任意形态
    });
  }
  f_writeCatalog(dataDir, read.manual, read.migratedAt);
  return { manual: read.manual };
}

/* ---------- 默认行：服务端现算，不落盘（design 第 3 节） ---------- */

// 私有：默认行扫描的跳过目录（第三方依赖、git 内部与构建产物、看板数据目录——条目数据
// 不属项目源码面，不进配置 / 文档默认行）。
const f_SKIP_DIRS = new Set(['node_modules', '.git', '.build', 'agent-team-board']);

// 私有：SwiftPM 清单事实由调用方注入（swiftConfig = { paths, lintestDeclared }）：Package.swift
// 等栈清单文件名的字面量按 atb/no-stack-detection-outside-stack-support 收敛在 stack-support
// 与已登记豁免的调用方（release-inspect），本模块只消费注入结果，不自建清单探测。

// 私有：共享扩展名配置判定（024 例外口径：.atb-lintest.yml / .swiftlint.yml 不按扩展名
// 无条件命中；「Swift 清单声明 atb-lintest 依赖时计入」由调用方在谓词工厂放开）。
function f_isSharedConfigLoose(p) {
  return i_isSharedConfigPath(p) && !/(^|\/)\.(?:atb-lintest|swiftlint)\.ya?ml$/i.test(p);
}

// 私有：看板条目数据目录（仓库根 agent-team-board/data）路径判定（BUG-20261225-009，与
// release-inspect 的 f_isBoardDataPath 同口径，REQ-20261218-017 SPEC-01 先例）。条目数据
// 不属项目源码面，配置默认谓词的匹配口径与 f_SKIP_DIRS 的枚举口径保持一致——枚举跳过、
// 匹配也不命中，避免「枚举清单不含、谓词却照常命中」的两个口径。
function f_isBoardDataPath(p) {
  const s = String(p || '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
  return s === 'agent-team-board/data' || s.startsWith('agent-team-board/data/');
}

// 私有：配置文件默认规则谓词（现行清单对比 config 判定的并集，分类结果零回归）：根级精确
// 名（JS 清单锁文件等 + .gitignore）、eslint.config.*、.prettierrc* 与共享扩展名清单；
// SwiftPM 清单条目（Package.swift / Package.resolved 等）与 atb-lintest / .swiftlint.yml
// 例外（只在 Swift 清单声明 atb-lintest 依赖时计入）经调用方注入的 swiftConfig 生效。
// BUG-20261225-009：看板数据目录先行排除——共享扩展名分支不限目录，agent-team-board/data
// 下的 .json/.yaml 会借谓词命中配置分类（手动条目在 i_matchProjectDir 里先于默认谓词匹配，
// 不受本排除影响，catalog 正向能力不变）。
function f_configDefaultPredicate(swiftConfig) {
  const rootExact = new Set([
    'package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock',
    '.mcp.json', 'tsconfig.json', '.gitignore',
  ]);
  const swiftPaths = new Set(Array.isArray(swiftConfig?.paths) ? swiftConfig.paths.filter((x) => typeof x === 'string' && x) : []);
  const lintestDeclared = swiftConfig?.lintestDeclared === true;
  return (p) => {
    if (f_isBoardDataPath(p)) return false;
    if (rootExact.has(p) || swiftPaths.has(p)) return true;
    if (/^eslint\.config\.[a-z]+$/i.test(p)) return true;
    if (/^\.prettierrc(\.[a-z0-9]+)?$/i.test(p)) return true;
    if (f_isSharedConfigLoose(p)) return true;
    if (lintestDeclared && /(^|\/)\.(?:atb-lintest|swiftlint)\.ya?ml$/i.test(p) && i_isSharedConfigPath(p)) return true;
    return false;
  };
}

// 私有：产品使用文档默认规则谓词：仓库根第一层 .md 与 LICENSE 及其变体 LICENSE*（REQ-
// 20261220-007 口径的无扩展名 LICENSE 及语言变体），外加 JS 清单 files 里的 .md / LICENSE
// 条目（现行 docsExact 口径保留）；skills/ 目录下的 .md 不属于产品使用文档默认规则（人工
// 确认第 2 条：技能文件单列 SKILLS 文件分类）。
function f_docsDefaultPredicate(filesDocs) {
  return (p) => {
    if (!p.includes('/') && (/\.md$/i.test(p) || /^LICENSE[^/]*$/i.test(p))) return true;
    if (p.startsWith('skills/')) return false;
    return filesDocs.has(p);
  };
}

// 私有：读 package.json 清单 files 里的文档条目（负向排除 ! 开头；.md 与精确 LICENSE；
// 目录 / 通配条目不展开）。
function f_manifestFilesDocs(root) {
  const docs = new Set();
  let pkg = null;
  try { pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); } catch { return docs; }
  if (!Array.isArray(pkg?.files)) return docs;
  for (const entry of pkg.files) {
    if (typeof entry !== 'string' || entry.startsWith('!')) continue;
    const rel = f_normRel(entry);
    if (/\.md$/i.test(rel) || rel === 'LICENSE') docs.add(rel);
  }
  return docs;
}

// 私有：现算默认行文件清单（工作树枚举）：{ config: [路径], docs: [路径] }（按路径排序）；
// swiftConfig 注入的 SwiftPM 清单条目（存在性由注入方过滤）直接并入配置清单。
function f_defaultFileEntries(root, swiftConfig = null) {
  const config = [];
  const docs = [];
  if (!root) return { config, docs };
  const filesDocs = f_manifestFilesDocs(root);
  const isConfig = f_configDefaultPredicate(swiftConfig);
  const isDocs = f_docsDefaultPredicate(filesDocs);
  const f_collect = (relPath) => {
    if (isConfig(relPath) && !config.includes(relPath)) config.push(relPath);
    if (isDocs(relPath) && !docs.includes(relPath)) docs.push(relPath);
  };
  const f_scan = (dir, rel) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      const relPath = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) {
        if (!f_SKIP_DIRS.has(e.name)) f_scan(path.join(dir, e.name), relPath);
        continue;
      }
      if (e.isFile()) f_collect(relPath);
    }
  };
  f_scan(root, '');
  for (const p of (Array.isArray(swiftConfig?.paths) ? swiftConfig.paths : [])) {
    if (typeof p === 'string' && p && !config.includes(p)) config.push(p);
  }
  config.sort((a, b) => a.localeCompare(b));
  docs.sort((a, b) => a.localeCompare(b));
  return { config, docs };
}

// 内部：组装匹配 catalog（清单对比与代码检视共用，SPEC-06 / SPEC-07 / SPEC-08 同一口径）：
// manual 来自 catalog 存储（首读触发迁移），defaults 现算——目录类四行只在有 eslint.config.mjs
// 时带对应目录条目（文件里没显式写的键为空、不产条目），文件类 config/docs 带默认规则谓词
// 与工作树枚举清单，对外接口文件没有默认行（README SPEC-01 说明句）。swiftConfig（可选）为
// 调用方注入的 SwiftPM 清单事实 { paths, lintestDeclared }（栈清单文件名字面量按
// no-stack-detection-outside-stack-support 收敛在豁免调用方）；不传时配置默认行不含 Swift
// 清单条目、atb-lintest 例外不放开（调用方既有分支兜底，行为等价）。读取只读、不回写。
export function i_projectDirsCatalog(dataDir, root, swiftConfig = null) {
  const read = dataDir ? i_readProjectDirs(dataDir) : { migratedAt: null, manual: f_emptyManual() };
  const eslint = i_lintConfigDirValues(root);
  const f_dirEntry = (dir) => (dir ? [{ path: dir, type: 'dir' }] : []);
  const defaults = {
    tests: { entries: eslint.present ? f_dirEntry(eslint.testDir) : [], match: null },
    build: { entries: eslint.present ? f_dirEntry(eslint.buildToolDir) : [], match: null },
    ui: { entries: eslint.present ? f_dirEntry(eslint.browserDir) : [], match: null },
    skills: { entries: eslint.present ? f_dirEntry(eslint.skillsDir) : [], match: null },
    config: { entries: [], match: null },
    docs: { entries: [], match: null },
    api: { entries: [], match: null },
  };
  if (root) {
    const entries = f_defaultFileEntries(root, swiftConfig);
    defaults.config = { entries: entries.config.map((p) => ({ path: p, type: 'file' })), match: f_configDefaultPredicate(swiftConfig) };
    defaults.docs = { entries: entries.docs.map((p) => ({ path: p, type: 'file' })), match: f_docsDefaultPredicate(f_manifestFilesDocs(root)) };
  }
  return { manual: read.manual, defaults };
}

// 内部：单路径匹配分类键（统一优先级，SPEC-06 / design 第 5 节）：手动条目整体优先于默认
// 规则；同级内文件条目（精确相等）优先于目录条目，多条目录条目命中取路径最长（同长按七
// 分类固定顺序取先者）；默认行文件类按谓词或清单命中；全不命中返回 null。catalog 为
// i_projectDirsCatalog 的返回。
export function i_matchProjectDir(catalog, relPath) {
  const p = f_normRel(relPath);
  if (!p || p.split('/').includes('..')) return null;
  // 分类组两种形态：manual 为条目数组 [{ path, type }]；defaults 为 { entries, match }。
  const f_entriesOf = (g) => (Array.isArray(g) ? g : (g && Array.isArray(g.entries) ? g.entries : []));
  const f_fileHit = (groups) => {
    for (const key of f_CATEGORY_KEYS) {
      const g = groups?.[key];
      if (!g) continue;
      if (f_entriesOf(g).some((e) => e && e.type === 'file' && e.path === p)) return key;
    }
    for (const key of f_CATEGORY_KEYS) {
      const g = groups?.[key];
      if (g && !Array.isArray(g) && typeof g.match === 'function' && g.match(p)) return key;
    }
    return null;
  };
  const f_dirHit = (groups) => {
    let best = null;
    for (const key of f_CATEGORY_KEYS) {
      const g = groups?.[key];
      if (!g) continue;
      for (const e of f_entriesOf(g)) {
        if (!e || e.type !== 'dir' || !(p === e.path || p.startsWith(`${e.path}/`))) continue;
        if (!best || e.path.length > best.path.length) best = { key, path: e.path };
      }
    }
    return best ? best.key : null;
  };
  const manual = catalog?.manual;
  const hit = f_fileHit(manual);
  if (hit) return hit;
  const manualDir = f_dirHit(manual);
  if (manualDir) return manualDir;
  const defaults = catalog?.defaults;
  return f_fileHit(defaults) || f_dirHit(defaults);
}

// 内部：设置面板「项目目录」读取数据（GET /api/project-dirs 的数据层）：eslint 识别结果
//（present + 四键值，未显式写的取插件工厂缺省值：测试目录默认 scripts/tests、其余为空）、
// 七分类行（readonly = 有 eslint 且属四项目录类；defaults 为文件类默认行；对外接口文件带
// defaultsNote）与迁移标记。swiftConfig 同 i_projectDirsCatalog（面板数据层按调用方注入的
// SwiftPM 清单事实并入配置默认行）。只读现算，不写 catalog。
export function i_projectDirsView(dataDir, root, swiftConfig = null) {
  const read = dataDir ? i_readProjectDirs(dataDir) : { migratedAt: null, manual: f_emptyManual() };
  const eslint = i_lintConfigDirValues(root);
  const values = {
    tests: eslint.testDir ?? 'scripts/tests',
    build: eslint.buildToolDir ?? '',
    ui: eslint.browserDir ?? '',
    skills: eslint.skillsDir ?? '',
  };
  const fileEntries = root ? f_defaultFileEntries(root, swiftConfig) : { config: [], docs: [] };
  const categories = {};
  for (const key of f_CATEGORY_KEYS) {
    categories[key] = {
      readonly: eslint.present && ['tests', 'build', 'ui', 'skills'].includes(key),
      defaults: key === 'config' ? fileEntries.config : key === 'docs' ? fileEntries.docs : [],
      manual: read.manual[key],
    };
  }
  categories.api.defaultsNote = true;
  return {
    eslint: { present: eslint.present, values },
    categories,
    migratedAt: read.migratedAt,
  };
}
