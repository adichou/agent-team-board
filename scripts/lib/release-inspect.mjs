// REQ-20261215-004 发布检视（清单对比 + 变更记录引用）服务端核心。
// 清单对比（SPEC-17 / SPEC-18）：以 main 为基准，列出 dev 相对 main「新增 / 修改 / 删除」里
// 要随本次构建发布的文件，按 配置变更 / 公开接口变更 / 产品文档变更 三类分组返回；内部实现、
// 开发用测试与工具脚本不列入（对外接口没变的源码改动不是发布前检视重点）。
// REQ-20261216-018：三类识别规则改为「技术栈默认规则读项目配置 + 用户手动补充」——默认规则按
// 项目清单文件（package.json / Package.swift）现读现判，不再写死某仓库的路径表；用户在清单
// 对比页面补充的路径按项目落盘（runtime/builds/release-diff-declares.json），跨版本沿用，
// 分类以用户指定的为准。识别不到清单文件时如实提示（SPEC-08），清单解析失败时该栈默认规则
// 整体不生效并提示，不中断页面。
// BUG-20261218-021：比较基准不再一律是「目标分支当前指向 vs dev 当前指向」——一键发布把 dev
// 快进合回 main 后两边指向同一提交，已发布版本实时比较恒为空、看起来像数据丢了。现在经
// i_releaseAnchorsOf 解析发布锚点：未发布版本 live 口径不变；已发布版本按「发布前 main 提交
// （发布运行账本 run.frozen.mainSha）→ 版本标签 v<版本号>」精确还原，缺发布前 main 锚点时按
// 相邻版本标签近似并标注，锚点都取不到时明确提示无法还原；清单对比三组、单文件差异、分析
// 提示词三个消费口同一解析。
// 变更记录引用（SPEC-05 / SPEC-06）：按版本号从项目根 CHANGELOG.md（英文读 CHANGELOG_en.md）
// 取该版本标题到下一个版本标题之间的一段，只读引用、不做任何改写。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_AtbError, i_writeJsonAtomic } from './core.mjs';
import { i_isReleased, i_readVersion } from './build-store.mjs';
import { i_isExcludedSecretPath, i_isSharedConfigPath } from './config-scope.mjs';
// REQ-20261221-011 SPEC-04 / SPEC-05：清单对比行的「受保护」判定与上报收口拦截共用同一导出
//（protected-paths.mjs 是叶子模块，此处引入不构成依赖循环）——按项目自己的清单判定，
// 命中任一模式或该路径是清单文件自身即受保护；无清单项目命中集为空（各行一律 false）。
import { i_protectedCheckOf } from './protected-paths.mjs';

// 私有：只读 git 命令（失败抛 AtbError 带报错摘要；调用方对失败给明确检查不通过）。
function f_git(root, ...args) {
  const r = liteChildProcess.spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
  if (r.status !== 0) throw new i_AtbError(`git ${args[0]} 失败：${String(r.stderr || r.error || '').trim().slice(0, 300)}`);
  return String(r.stdout || '');
}

// 私有：项目可用的主分支引用（main → master 回退由调用方传入；这里只做读取）。
function f_refExists(root, ref) {
  return liteChildProcess.spawnSync('git', ['rev-parse', '--verify', '--quiet', ref], { cwd: root, encoding: 'utf8' }).status === 0;
}

/* ---------- 清单对比（SPEC-17 / SPEC-18；REQ-20261216-018 识别规则） ---------- */

// 私有：现行七类根目录文档名（README / GUIDE / FEATURES / CHANGELOG / AGENTS / DESIGN
// 及其语言变体 .md，外加单文件类无扩展名的 LICENSE，REQ-20261220-007 口径）。
// 只作 JS 项目产品文档的兜底回退之一（REQ-20261216-018 SPEC-03）。
const f_isSevenDocName = (p) => /^(README|GUIDE|FEATURES|CHANGELOG|AGENTS|DESIGN)(?:_[A-Za-z]{2,5}(?:-[A-Za-z]{2,4})?)?\.md$/.test(p) || p === 'LICENSE';

// 私有：路径归一（去掉前导 ./ 与首尾空白；清单里写的是仓库根相对路径）。
const f_normRel = (v) => String(v || '').trim().replace(/^\.\//, '').replace(/\/+$/, '');

// 私有：读项目配置文件文本（缺失返回 null；读取异常也按缺失处理——异常流程由调用方细分）。
function f_readTextSafe(file) {
  try { return fs.readFileSync(file, 'utf8'); } catch { return null; }
}

// 私有：Swift 源文本的轻量健全性检查（无 Swift 解析器，只做两件可靠的事）：
// ① Package.swift 必有 swift-tools-version 声明，缺失即视为「语法异常 / 不是清单」；
// ② 字符串与注释以外的括号（() {} []）必须配对，明显截断 / 乱写会被拦下。
// 命中任一即认为解析失败 → 该栈默认规则整体不生效（REQ-20261216-018 异常流程）。
function f_swiftLooksBroken(text) {
  if (!/swift-tools-version/.test(text)) return true;
  let depth = { '(': 0, '{': 0, '[': 0 };
  let inStr = false; let inLine = false; let inBlock = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]; const next = text[i + 1];
    if (inLine) { if (ch === '\n') inLine = false; continue; }
    if (inBlock > 0) { if (ch === '/' && next === '*') { inBlock++; i++; } else if (ch === '*' && next === '/') { inBlock--; i++; } continue; }
    if (inStr) {
      if (ch === '\\') { i++; continue; }
      if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '/' && next === '/') { inLine = true; i++; continue; }
    if (ch === '/' && next === '*') { inBlock = 1; i++; continue; }
    if (ch === '"') { inStr = true; continue; }
    if (ch === '(' || ch === '{' || ch === '[') depth[ch]++;
    if (ch === ')' && --depth['('] < 0) return true;
    if (ch === '}' && --depth['{'] < 0) return true;
    if (ch === ']' && --depth['['] < 0) return true;
  }
  return inStr || inBlock > 0 || depth['('] !== 0 || depth['{'] !== 0 || depth['['] !== 0;
}

// 私有：截取 Swift 调用的实参文本（起始括号到配对右括号；字符串字面量内的括号不参与配对）。
// keyword 为正则片段；调用方用非标识符边界（(?:^|[^A-Za-z0-9_])）防止误匹配长名字里的子串。
function f_swiftCallArgs(text, keyword) {
  const out = [];
  const re = new RegExp(`(?:^|[^A-Za-z0-9_])(${keyword})\\s*\\(`, 'g');
  let m;
  while ((m = re.exec(text))) {
    let i = m.index + m[0].length;
    const start = i;
    let depth = 1; let inStr = false;
    while (i < text.length && depth > 0) {
      const ch = text[i];
      if (inStr) { if (ch === '\\') i++; else if (ch === '"') inStr = false; }
      else if (ch === '"') inStr = true;
      else if (ch === '(') depth++;
      else if (ch === ')') depth--;
      i++;
    }
    if (depth === 0) out.push(text.slice(start, i - 1));
    re.lastIndex = i;
  }
  return out;
}

// 私有：递归收集 Package.swift（根与子目录都算，深度 ≤ 3；SPM 允许一个仓库里放多个包，
// REQ-20261216-018 SPEC-02 的多栈并存示例即「根目录 package.json + 子目录 Package.swift」）。
const f_SWIFT_SKIP_DIRS = new Set(['node_modules', '.git', '.build']);
function f_findSwiftManifests(root) {
  const found = [];
  const f_walk = (dir, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (e.isFile() && e.name === 'Package.swift') { found.push(path.join(dir, 'Package.swift')); continue; }
      if (!e.isDirectory() || f_SWIFT_SKIP_DIRS.has(e.name) || depth >= 3) continue;
      f_walk(path.join(dir, e.name), depth + 1);
    }
  };
  f_walk(root, 0);
  return found;
}

// 私有：Shell 声明行判定（BUG-20261220-013）。首行 #! 指向 sh/bash/dash/zsh/ksh（直接写或经
// env 调用）才算 Shell 包装器；#!/usr/bin/env node 等 JS 入口不是包装器，不做内容识别。
function f_isShellShebang(firstLine) {
  if (!/^#!/.test(firstLine || '')) return false;
  const parts = firstLine.slice(2).trim().split(/\s+/);
  const interp = (parts[0] || '').replace(/.*\//, '');
  if (interp === 'env') return /^(?:sh|bash|dash|zsh|ksh)$/.test(parts[1] || '');
  return /^(?:sh|bash|dash|zsh|ksh)$/.test(interp);
}

// 私有：包装器转发目标解析（BUG-20261220-013）。只认 `$root/…` / `${root}/…` 写法
// （$root = 包根，本仓 bin/atb 的约定）；其余写法（$basedir、$(dirname "$0")、纯相对、
// 绝对路径、残留运行时变量段、越出包根的 .. 段）一律返回 null——解析不了就不加、不猜。
function f_wrapperTargetRel(raw) {
  // 变量后必须紧跟「/ + 路径」才算包根写法（$root 单独出现、$rootx、其余变量写法都不认）。
  const m = /^(?:\$\{root\}|\$root)\/(.+)$/.exec(String(raw || '').trim());
  if (!m) return null;
  const rel = f_normRel(m[1]);
  if (!rel || rel.startsWith('/') || /[$\\]/.test(rel) || /(^|\/)\.\.(?:\/|$)/.test(rel)) return null;
  return /\.(?:mjs|cjs|js)$/i.test(rel) ? rel : null;
}

// 私有：顺着 bin 指向的 Shell 包装器读出真正的命令入口（BUG-20261220-013，路线 B）。
// 只认脚本里的 `exec node <目标>` 行（普通 node 调用是自检等内部用途，不是转发入口，不误伤），
// 目标须解析为包内真实存在的 .js/.cjs/.mjs 文件才计入公开接口；识别不出确定目标时保持现状
// （公开接口只列 bin 文件本身），并在 notices 里提示是哪个 bin 文件解析不了（EXPECT-02：
// 页面可见、不静默）。bin 直接指向 JS 文件（.js/.cjs/.mjs 扩展名）不读内容，行为与此前一致。
function f_traceWrapperTargets(root, binRel, apiExact, notices) {
  if (!binRel || /\.(?:mjs|cjs|js)$/i.test(binRel)) return;
  const text = f_readTextSafe(path.join(root, binRel));
  if (text === null || !f_isShellShebang(text.split('\n', 1)[0])) return;
  const found = new Set();
  for (const line of text.split('\n')) {
    const code = line.trim();
    if (!code || code.startsWith('#')) continue; // 跳过空行与注释行，不识别被注释掉的转发
    const m = /(?:^|[^\w])exec\s+node\s+(?:"([^"]*)"|'([^']*)'|([^\s"';&|()<>]+))/.exec(code);
    if (!m) continue;
    const rel = f_wrapperTargetRel(m[1] ?? m[2] ?? m[3]);
    if (rel && fs.existsSync(path.join(root, rel))) found.add(rel);
  }
  if (found.size) for (const rel of found) apiExact.add(rel);
  else notices.push(`bin 入口 ${binRel} 是 Shell 包装器，未能从脚本内容识别出确定的转发目标，公开接口保持只列 bin 文件本身。`);
}

// 私有：JS / TS 项目默认规则（REQ-20261216-018 SPEC-03）。package.json 存在才生效；
// JSON 解析失败 → 该栈默认规则整体不生效并给出提示（异常流程），不中断页面。
//   公开接口：bin、main、exports 指向的入口文件；bin 指向 Shell 包装器时（BUG-20261220-013）
//   顺着脚本内容把真正的转发目标一并计入；
//   配置：package.json 本身、四种锁文件、eslint.config.*、.mcp.json、.prettierrc*、tsconfig.json；
//   产品文档：files 里的 Markdown 条目优先；没有 files 或其中没有文档时，回退 npm 默认
//   （README* / CHANGELOG* / LICENSE*）与现行七类文档名。
function f_jsRules(root, notices) {
  const text = f_readTextSafe(path.join(root, 'package.json'));
  if (text === null) return { exists: false, rules: [] };
  let pkg = null;
  try { pkg = JSON.parse(text); } catch { pkg = null; }
  if (pkg === null || typeof pkg !== 'object') {
    notices.push('读取 package.json 失败，默认规则未应用。');
    return { exists: true, rules: [] };
  }
  const configExact = new Set([
    'package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock',
    '.mcp.json', 'tsconfig.json',
  ]);
  const apiExact = new Set();
  const f_addEntry = (v) => { const s = f_normRel(v); if (s) apiExact.add(s); };
  if (typeof pkg.main === 'string') f_addEntry(pkg.main);
  if (typeof pkg.bin === 'string') f_addEntry(pkg.bin);
  else if (pkg.bin && typeof pkg.bin === 'object') for (const v of Object.values(pkg.bin)) f_addEntry(v);
  // BUG-20261220-013：bin 指向 Shell 包装器（本仓 bin/atb 形态）时，顺着脚本内容把真正的
  // 转发目标（如 scripts/atb.mjs）也计入公开接口；解析不了保持现状并提示（细节见上）。
  if (typeof pkg.bin === 'string') f_traceWrapperTargets(root, f_normRel(pkg.bin), apiExact, notices);
  else if (pkg.bin && typeof pkg.bin === 'object') {
    for (const v of Object.values(pkg.bin)) f_traceWrapperTargets(root, f_normRel(v), apiExact, notices);
  }
  const f_collectExports = (node) => {
    if (typeof node === 'string') { f_addEntry(node); return; }
    if (node && typeof node === 'object') for (const v of Object.values(node)) f_collectExports(v);
  };
  if (pkg.exports != null) f_collectExports(pkg.exports);
  // 产品文档：files 里的 .md 条目（负向排除 ! 开头条目跳过）；目录 / 通配条目不展开，
  // 随包文档目录里的具体文件由用户在页面上补充（README 线框中的 docs/guide/index.md 即此用法）。
  const docsExact = new Set();
  if (Array.isArray(pkg.files)) {
    for (const entry of pkg.files) {
      if (typeof entry !== 'string' || entry.startsWith('!')) continue;
      const rel = f_normRel(entry);
      // REQ-20261220-007：无扩展名的 LICENSE 也是产品文档（随 files 清单精确命中）
      if (/\.md$/i.test(rel) || rel === 'LICENSE') docsExact.add(rel);
    }
  }
  const docsMatchers = docsExact.size
    ? [(p) => docsExact.has(p)]
    : [(p) => /^(README|CHANGELOG|LICENSE)[^/]*$/i.test(p), f_isSevenDocName];
  return {
    exists: true,
    rules: [
      { kind: 'config', match: (p) => configExact.has(p) || /^eslint\.config\.[a-z]+$/i.test(p) || /^\.prettierrc(\.[a-z0-9]+)?$/i.test(p) },
      { kind: 'api', match: (p) => apiExact.has(p) },
      { kind: 'docs', match: (p) => docsMatchers.some((f) => f(p)) },
    ],
  };
}

// 私有：SwiftPM 项目默认规则（REQ-20261216-018 SPEC-04）。每个 Package.swift（根与子目录）
// 各出一套规则，路径带各自包目录前缀；清单文本解析失败 → 该清单默认规则整体不生效并提示。
//   公开接口：executableTarget 的目录、.product 里 library 对应的 target 目录（目录即前缀，
//   目录下的改动都算公开接口变更）；
//   配置：Package.swift、Package.resolved；清单声明了 atb-lintest 依赖时再加 .atb-lintest.yml、
//   .swiftlint.yml；
//   产品文档：README.md、CHANGELOG.md、LICENSE*。
function f_swiftRulesFor(manifestFile, root, notices) {
  const text = f_readTextSafe(manifestFile);
  if (text === null) return [];
  if (f_swiftLooksBroken(text)) {
    notices.push('读取 Package.swift 失败，默认规则未应用。');
    return [];
  }
  const prefix = f_normRel(path.relative(root, path.dirname(manifestFile)).replace(/\\/g, '/'));
  const f_rel = (p) => (prefix ? `${prefix}/${p}` : p);
  // 目标目录：executableTarget / target 声明；显式 path 优先，缺省 Sources/<name>（SwiftPM 约定）。
  const f_argName = (args) => /(?:^|[{,\s])name\s*:\s*"([^"]+)"/.exec(args)?.[1];
  const targetDirs = new Map();
  for (const args of [...f_swiftCallArgs(text, 'executableTarget'), ...f_swiftCallArgs(text, 'target')]) {
    const name = f_argName(args);
    if (!name) continue;
    const explicit = /(?:^|[{,\s])path\s*:\s*"([^"]+)"/.exec(args)?.[1];
    targetDirs.set(name, f_normRel(explicit || `Sources/${name}`));
  }
  // 库产品的 target 目录（.executable 产品的目标本身就是可执行入口，不在「库产品对应目录」内）。
  // 目录统一带包目录前缀（f_rel）——子目录清单的目标目录落在 <包目录>/Sources/<name>。
  const apiDirs = new Set();
  for (const args of f_swiftCallArgs(text, 'executableTarget')) {
    const name = f_argName(args);
    if (name) apiDirs.add(f_rel(targetDirs.get(name) || f_normRel(`Sources/${name}`)));
  }
  for (const args of f_swiftCallArgs(text, '\\.product')) {
    if (/type\s*:\s*\.executable/.test(args)) continue;
    const tm = /targets\s*:\s*\[([^\]]*)\]/.exec(args);
    if (!tm) continue;
    for (const t of tm[1].matchAll(/"([^"]+)"/g)) {
      const dir = targetDirs.get(t[1]);
      if (dir) apiDirs.add(f_rel(dir));
    }
  }
  const configExact = new Set([f_rel('Package.swift')]);
  // Package.resolved 只在文件真实存在时计入（existsSync 对缺失返回 false，不抛错）。
  if (fs.existsSync(path.join(path.dirname(manifestFile), 'Package.resolved'))) configExact.add(f_rel('Package.resolved'));
  if (/atb-lintest/.test(text)) { configExact.add(f_rel('.atb-lintest.yml')); configExact.add(f_rel('.swiftlint.yml')); }
  return [
    { kind: 'config', match: (p) => configExact.has(p) },
    { kind: 'api', match: (p) => [...apiDirs].some((d) => p === d || p.startsWith(`${d}/`)) },
    { kind: 'docs', match: (p) => p === f_rel('README.md') || p === f_rel('CHANGELOG.md') || new RegExp(`^${(f_rel('LICENSE') || 'LICENSE').replace(/[.*+?${}()|[\]\\]/g, '\\$&')}[^/]*$`).test(p) },
  ];
}

// 私有：技术栈默认规则汇总（REQ-20261216-018 SPEC-01 ～ SPEC-04）。返回
// { rules, stack }：rules 为按 config → api → docs 依序尝试的匹配器数组；stack 描述
// 识别结果（js / swift 是否存在清单、是否识别到技术栈、解析失败提示、未识别提示）。
function f_stackRules(root) {
  const notices = [];
  const rules = [];
  const js = f_jsRules(root, notices);
  if (js.exists) rules.push(...js.rules);
  const swiftManifests = f_findSwiftManifests(root);
  for (const manifest of swiftManifests) rules.push(...f_swiftRulesFor(manifest, root, notices));
  // BUG-20261217-024：共享配置扩展名清单（BUG-20261217-023 确认）叠加在既有精确规则之后——
  // 排在最后，技术栈精确规则与 docs 规则先匹配自然保留；按扩展名判定、不依赖清单文件存在，
  // 无可识别技术栈的项目里配置文件仍自动归配置分组（排除模式在 i_isSharedConfigPath 内先判）。
  // SPEC-04 例外（REQ-20261216-018）：.atb-lintest.yml / .swiftlint.yml 只在清单声明 atb-lintest
  // 依赖时由 Swift 精确规则（f_swiftRulesFor）计入配置变更，未声明时留在 extra 候选；共享扩展名
  // 清单不得按扩展名无条件命中这两个 lint 配置（BUG-20261217-024 合回后红灯 SC-07 的修正口径）。
  rules.push({
    kind: 'config',
    match: (p) => i_isSharedConfigPath(p) && !/(^|\/)\.(?:atb-lintest|swiftlint)\.ya?ml$/i.test(p),
  });
  const recognized = js.exists || swiftManifests.length > 0;
  const stack = {
    js: js.exists,
    swift: swiftManifests.length > 0,
    recognized,
    notices,
    hint: recognized ? null : '未识别到项目清单文件；配置文件按共享扩展名清单自动归类，其余文件只列出你手动添加的。',
  };
  return { rules, stack };
}

// 私有：单路径归类（REQ-20261216-018 SPEC-01）：手动补充优先（分类以用户指定的为准），
// 其后技术栈默认规则 config → api → docs 依序匹配；全不命中返回 null（不列入对比）。
function f_classifyPath(p, rules, declares) {
  const manual = declares?.[p]?.category;
  if (manual) return manual;
  for (const r of rules) if (r.match(p)) return r.kind;
  return null;
}

// 内部：清单对比主体。以 mainRef 为基准、devRef 为目标，直接比较两个分支指向的提交树：
// 只在 dev 有 → 新增（A）、只在 main 有 → 删除（D）、两边都有且内容不同 → 修改（M）。
// 返回 { groups: { config, api, docs }, extra, stack }：extra 为三类都没归进去的变更文件
// （「添加文件」面板的勾选候选），每组行 { path, status } 按路径排序；非 git / 引用缺失按
// 三组全空返回（界面显示「无变更」，不虚构差异）。
function f_releaseDiff(root, { mainRef = 'refs/heads/main', devRef = 'refs/heads/dev', declares = {} } = {}) {
  const empty = { config: [], api: [], docs: [] };
  if (!f_refExists(root, mainRef) || !f_refExists(root, devRef)) return { groups: empty, extra: [], stack: { js: false, swift: false, recognized: false, notices: [], hint: null } };
  // 变更路径集合：git diff --name-only --no-renames <main> <dev>（lite 与真实 git 同支持）
  const changed = f_git(root, 'diff', '--name-only', '--no-renames', mainRef, devRef)
    .split('\n').map((s) => s.trim()).filter(Boolean);
  const mainTree = new Set(f_git(root, 'ls-tree', '--name-only', '-r', mainRef).split('\n').map((s) => s.trim()).filter(Boolean));
  const devTree = new Set(f_git(root, 'ls-tree', '--name-only', '-r', devRef).split('\n').map((s) => s.trim()).filter(Boolean));
  const { rules, stack } = f_stackRules(root);
  const groups = { config: [], api: [], docs: [] };
  const extra = [];
  for (const p of changed) {
    // BUG-20261217-024：排除模式（.env* / *.pem / *.key / *credential*）强制生效且优先于
    // 手动声明——被排除路径不进三类分组、也不进「添加文件」候选，完全不列入对比
    if (i_isExcludedSecretPath(p)) continue;
    // REQ-20261218-017 SPEC-01：看板条目数据目录（agent-team-board/data）强制排除，与密钥
    // 排除同口径——不进三类分组、不进「添加文件」候选，也天然不会经目录预览间接命中。
    if (f_isBoardDataPath(p)) continue;
    const kind = f_classifyPath(p, rules, declares);
    const status = !mainTree.has(p) && devTree.has(p) ? 'A' : mainTree.has(p) && !devTree.has(p) ? 'D' : 'M';
    if (!kind) { extra.push({ path: p, status }); continue; } // 内部实现 / 工具脚本：不列入，留在「添加文件」候选里
    groups[kind].push({ path: p, status });
  }
  for (const key of Object.keys(groups)) groups[key].sort((a, b) => a.path.localeCompare(b.path));
  extra.sort((a, b) => a.path.localeCompare(b.path));
  return { groups, extra, stack };
}

/* ---------- 发布锚点解析（BUG-20261218-021：已发布版本按发布锚点还原发布时差异） ---------- */

// 私有：读取发布运行账本（只读；runId 形态校验防路径逃逸，非法 / 缺失 / 损坏返回 null）。
// 路径与 BPUB 编号校验沿用 build-store.f_publishRunOf 同一口径（只读不写，不引入反向依赖）。
function f_readPublishRun(dataDir, runId) {
  const id = String(runId || '');
  if (!/^BPUB-[A-Za-z0-9-]+$/.test(id)) return null;
  let text;
  try { text = fs.readFileSync(path.join(dataDir, 'runtime', 'builds', 'publish-runs', id, 'run.json'), 'utf8'); } catch { return null; }
  try { return JSON.parse(text); } catch { return null; }
}

// 私有：引用 / 提交在本地是否可达，可达返回完整提交号，否则返回 null（rev-parse 校验失败
// 按「锚点缺失」处理，不抛错——换机浅克隆、标签被删都走这里，由近似或无法还原承接）。
function f_refSha(root, ref) {
  const r = liteChildProcess.spawnSync('git', ['rev-parse', '--verify', '--quiet', ref], { cwd: root, encoding: 'utf8' });
  const out = String(r.stdout || '').trim();
  return r.status === 0 && out ? out : null;
}

// 私有：逐段数字比较版本号（a < b → -1；只用于 vX.Y.Z 形态，形态过滤在调用方完成）。
function f_cmpVersionSegments(a, b) {
  const as = String(a).split('.').map(Number);
  const bs = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(as.length, bs.length); i++) {
    const x = as[i] || 0;
    const y = bs[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

// 私有：本地全部 vX.Y.Z 形态的版本标签，且每个都经 rev-parse 校验可达（git tag 列全量后
// 按形态过滤；标签是发布第⑩步留在 git 里的独立事实，近似路径不依赖看板记录）。
function f_listVersionTags(root) {
  let out = '';
  try {
    out = String(liteChildProcess.spawnSync('git', ['tag'], { cwd: root, encoding: 'utf8', timeout: 60000 }).stdout || '');
  } catch { return []; }
  return String(out).split('\n').map((s) => s.trim()).filter((t) => /^v\d+\.\d+\.\d+$/.test(t) && f_refSha(root, `refs/tags/${t}`));
}

// 私有：版本号小于当前版本的最大的上一版本标签（没有 → null，首个版本无法近似）。
// 逐段数字比较（1.0.10 > 1.0.9），不按字符串比较。
function f_prevVersionTag(root, version) {
  const cur = String(version || '');
  if (!/^\d+\.\d+\.\d+$/.test(cur)) return null;
  let best = null;
  for (const tag of f_listVersionTags(root)) {
    const seg = tag.slice(1); // 去掉 v 前缀
    if (f_cmpVersionSegments(seg, cur) < 0 && (!best || f_cmpVersionSegments(seg, best.slice(1)) > 0)) best = tag;
  }
  return best;
}

// 内部：发布锚点解析（清单对比三组 / 单文件差异 / 分析提示词三个消费口同源）。
// 未发布版本（i_isReleased 为假）→ live：沿用现状口径实时比较目标分支与 dev，一个字不改。
// 已发布版本按发布锚点还原该版本发布时的差异（BUG-20261218-021），按序解析：
//   ① 精确锚点：发布运行账本冻结的发布前 main 提交（run.frozen.mainSha）与版本标签
//      v<版本号> 都在本地可达 → 基准 = 发布前 main 提交，目标 = 版本标签（快进合并与
//      真合并两种发布形态下口径一致：基准提交已包含 main 当时的独有提交）。
//   ② 近似锚点（人工 2026-12-18 确认）：缺发布前 main 锚点（账本缺失 / 未记录 / 提交不可达），
//      但本版本标签可达且存在上一版本标签 → 基准 = 上一版本标签，目标 = 本版本标签，附近似标注。
//   ③ 无法还原：以上锚点都取不到（版本标签不可达；或缺发布前 main 锚点且无上一版本标签——
//      首个版本；或存量计划没填版本号）→ 不做对比，按缺什么给出明确提示，不静默显示「无变更」。
// 返回 { mode, mainRef, devRef, notices, anchorNote, tag, prevTag, mainSha }；anchorNote 为
// 页签说明行的锚点说明（live 为空串，前端按有无回退现行文案），notices 走 stack.notices
// 现有通道渲染成页面可见提示。
export function i_releaseAnchorsOf(dataDir, root, v) {
  const target = v.targetBranch ? `refs/heads/${v.targetBranch}` : 'refs/heads/main';
  if (!i_isReleased(v, dataDir)) {
    return { mode: 'live', mainRef: target, devRef: 'refs/heads/dev', notices: [], anchorNote: '', tag: null, prevTag: null, mainSha: null };
  }
  const tag = v.version ? `v${v.version}` : null;
  const tagSha = tag ? f_refSha(root, `refs/tags/${tag}`) : null;
  // 发布前 main 锚点：经 confirmedRunId 读发布运行账本冻结输入，提交对象本地可达才算在账。
  const run = f_readPublishRun(dataDir, v.release && v.release.confirmedRunId);
  const mainSha = f_refSha(root, (run && run.frozen && run.frozen.mainSha) || '');
  if (mainSha && tagSha) {
    return {
      mode: 'exact', mainRef: mainSha, devRef: `refs/tags/${tag}`, notices: [],
      anchorNote: `已发布版本：以发布前 main 提交 ${mainSha.slice(0, 7)} 为基准、版本标签 ${tag} 为目标，列出该版本发布时的新增 / 修改 / 删除里要随本次构建发布的文件；内部实现与开发用测试不列入。点左侧文件在右侧看具体内容差异。`,
      tag, prevTag: null, mainSha,
    };
  }
  if (!tagSha) {
    // 版本标签本地不可达（新克隆未拉标签、标签被删）或存量计划没填版本号 → 无法还原。
    const why = v.version ? `无法还原发布对比：本地没有该版本的版本标签 ${tag}。` : '无法还原发布对比：版本计划未填写版本号，取不到版本标签。';
    return {
      mode: 'unavailable', mainRef: null, devRef: null, notices: [why],
      anchorNote: '已发布版本：无法还原发布对比——本地缺少还原该版本发布差异所需的锚点，原因见下方提示；三组清单不再展示实时对比。',
      tag, prevTag: null, mainSha: null,
    };
  }
  // 缺发布前 main 锚点：按相邻版本标签近似（上一版本标签 → 本版本标签）。
  const prevTag = f_prevVersionTag(root, v.version);
  if (prevTag) {
    return {
      mode: 'approx', mainRef: `refs/tags/${prevTag}`, devRef: `refs/tags/${tag}`,
      notices: ['缺发布前 main 锚点，以上一版本标签为基线的近似对比，可能含 main 独有提交'],
      anchorNote: `已发布版本：以上一版本标签 ${prevTag} 为基准、版本标签 ${tag} 为目标，近似列出该版本发布时的新增 / 修改 / 删除里要随本次构建发布的文件；内部实现与开发用测试不列入。点左侧文件在右侧看具体内容差异。`,
      tag, prevTag, mainSha: null,
    };
  }
  // 首个版本没有上一版本可近似（人工已确认：直接如实提示，不回退实时比较）。
  return {
    mode: 'unavailable', mainRef: null, devRef: null,
    notices: ['无法还原发布对比：缺发布前 main 锚点，本地也没有上一版本的版本标签（首个版本无法近似）。'],
    anchorNote: '已发布版本：无法还原发布对比——本地缺少还原该版本发布差异所需的锚点，原因见下方提示；三组清单不再展示实时对比。',
    tag, prevTag: null, mainSha: null,
  };
}

/* ---------- 手动补充声明（REQ-20261216-018 SPEC-05 ～ SPEC-07） ---------- */

// 补充声明按项目落盘（runtime 不进 git，本地留存）：<dataDir>/runtime/builds/release-diff-declares.json。
// 形态 { updatedAt, files: { "<仓库根相对路径>": { category, addedAt } } }；不绑定版本计划——
// 任一版本里添加的文件在之后的版本里都默认带上（SPEC-06），页面上移出才失效。
// REQ-20261220-009：声明的路径与读取下沉到共享叶子模块 release-declares-store.mjs（检视
// 分类只读声明、不能反向依赖本模块），本模块保留写入与业务口径。
import { i_RELEASE_DECLARE_CATEGORIES as f_DECLARE_CATEGORIES, i_readReleaseDeclaresMap as f_readDeclares, i_releaseDeclaresFile as f_declaresFile } from './release-declares-store.mjs';

// 私有：原子写补充声明。
function f_writeDeclares(dataDir, files) {
  fs.mkdirSync(path.dirname(f_declaresFile(dataDir)), { recursive: true });
  i_writeJsonAtomic(f_declaresFile(dataDir), { updatedAt: new Date().toISOString(), files });
}

// 私有：补充路径校验——只收仓库根相对路径；绝对路径（/ 或盘符开头）与含 .. 段的填写拒绝
//（REQ-20261216-018 异常流程），返回归一后的路径。
function f_validateRelPath(raw) {
  const s = f_normRel(String(raw || '')).replace(/\\/g, '/');
  if (!s) throw new i_AtbError('路径不能为空');
  if (s.startsWith('/') || /^[A-Za-z]:/.test(s) || s.split('/').includes('..')) {
    throw new i_AtbError(`只能填仓库根相对路径：${s}`);
  }
  return s;
}

// 私有：看板条目数据目录（仓库根 agent-team-board/data）路径判定（REQ-20261218-017 SPEC-01）。
// 条目说明 / 用例 / 报告是任务管理数据，不属于随构建发布的文件：清单对比候选、手动补充声明
// 与目录预览都不收该目录及其所有子路径。
function f_isBoardDataPath(p) {
  const s = f_normRel(p).replace(/\\/g, '/');
  return s === 'agent-team-board/data' || s.startsWith('agent-team-board/data/');
}

// 私有：目录预览输入校验（REQ-20261218-017 SPEC-02 / SPEC-03）——归一后必须是仓库根相对
// 目录：空值、绝对路径（/ 或盘符开头）与含 .. 段都拒绝；看板条目目录在此一并拒绝（被排除
// 目录的可操作提示，先于存在性检查）。返回归一后的目录路径。
function f_validateRelDir(raw) {
  const s = f_normRel(String(raw || '')).replace(/\\/g, '/');
  if (!s || s === '.') throw new i_AtbError('请填写要预览的仓库相对目录（如 docs/guide）');
  if (s.startsWith('/') || /^[A-Za-z]:/.test(s) || s.split('/').includes('..')) {
    throw new i_AtbError(`只能填仓库相对路径（不含 .. 或绝对路径）：${s}`);
  }
  if (f_isBoardDataPath(s)) throw new i_AtbError(`看板条目目录（agent-team-board/data）不进入发布清单，请选择其他目录：${s}`);
  return s;
}

// 私有：路径当前是否存在于仓库工作树（面板历史行据此显示「仓库中暂无此路径」）。
function f_pathExists(root, p) {
  try { return fs.existsSync(path.join(root, p)); } catch { return false; }
}

// 私有：补充清单列表（[{ path, category, exists }]，按路径排序）。exists=false 表示
// 手填的路径当前不在仓库里——允许添加（可能是后续版本才出现的文件）。
function f_declareList(dataDir, root) {
  return Object.entries(f_readDeclares(dataDir))
    .map(([p, v]) => ({ path: p, category: v.category, exists: f_pathExists(root, p) }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

// 内部：添加补充声明（SPEC-05）。对已在某一类里的文件重新添加到另一类等于改分类；
// paths 为空 / 分类不合法 / 路径不合法直接报错（400），不落盘；
// 看板条目数据目录下的路径同样拒绝（REQ-20261218-017 SPEC-01：手填入口不收）。
export function i_declareFiles(dataDir, root, paths, category) {
  if (!f_DECLARE_CATEGORIES.includes(category)) throw new i_AtbError(`分类不合法：${category || '（空）'}`);
  const list = [];
  for (const raw of (Array.isArray(paths) ? paths : [])) {
    const p = f_validateRelPath(raw);
    if (!p) continue;
    if (f_isBoardDataPath(p)) throw new i_AtbError(`看板条目目录（agent-team-board/data）不进入发布清单，请选择其他目录：${p}`);
    if (!list.includes(p)) list.push(p);
  }
  if (!list.length) throw new i_AtbError('至少勾选一个文件或手填一个路径');
  const files = f_readDeclares(dataDir);
  const now = new Date().toISOString();
  for (const p of list) files[p] = { category, addedAt: now };
  f_writeDeclares(dataDir, files);
  return { files: f_declareList(dataDir, root) };
}

// 内部：移出补充声明（SPEC-07）：从补充清单删除后回到默认规则归类（通常不再列出）。
// 清单里不存在的路径原样忽略，保持幂等。
export function i_undeclareFiles(dataDir, root, paths) {
  const files = f_readDeclares(dataDir);
  for (const raw of (Array.isArray(paths) ? paths : [])) {
    const p = String(raw || '').trim();
    if (p) delete files[p];
  }
  f_writeDeclares(dataDir, files);
  return { files: f_declareList(dataDir, root) };
}

// 内部：按版本计划编号取清单对比（GET /api/build/release-diff 的数据层）。返回
// { groups, extra, stack, manual }：manual 为手动补充清单（前端据此显示「补充」标记与
// 「仓库中暂无此路径」提示）。比较基准 / 目标经 i_releaseAnchorsOf 解析（BUG-20261218-021）：
// 未发布版本 live 口径不变；已发布版本按发布锚点还原发布时差异，近似 / 无法还原的提示
// 放进 stack.notices（前端已有可见渲染通道），锚点说明放 stack.anchorNote 供页签说明行使用。
export function i_releaseDiffOfVersion(dataDir, root, id) {
  const v = i_readVersion(dataDir, id);
  const anchors = i_releaseAnchorsOf(dataDir, root, v);
  let out;
  if (anchors.mode === 'unavailable') {
    // 锚点缺失且无法近似：不做对比，三组为空但提示是响应的必要组成，不静默显示「无变更」。
    out = { groups: { config: [], api: [], docs: [] }, extra: [], stack: { js: false, swift: false, recognized: false, notices: anchors.notices, hint: null, anchorNote: anchors.anchorNote } };
  } else {
    out = f_releaseDiff(root, { mainRef: anchors.mainRef, devRef: anchors.devRef, declares: f_readDeclares(dataDir) });
    out.stack = { ...out.stack, notices: [...(out.stack.notices || []), ...anchors.notices], anchorNote: anchors.anchorNote };
  }
  // REQ-20261221-011 SPEC-04 / SPEC-05：三组与 extra 候选行逐行带 protected 布尔——按项目
  // 自己的受保护路径清单判定（命中模式或清单文件自身，与收口拦截同一判定语义；判定在归类
  // 结果上叠加，不钉死组数与组名）。无清单项目命中集为空，各行一律 false，界面与数据都与
  // 现在一致；清单存在但无法解析时按收口「宁可误拦」同一口径全部视为命中。变更分析提示词
  // 不消费本标记（提示词走 f_releaseDiff 原始结果，不标受保护）。
  const protectedHits = new Set(i_protectedCheckOf(root, [
    ...out.groups.config, ...out.groups.api, ...out.groups.docs, ...out.extra,
  ].map((r) => r.path)).hits);
  for (const key of Object.keys(out.groups)) {
    out.groups[key] = (out.groups[key] || []).map((r) => ({ ...r, protected: protectedHits.has(r.path) }));
  }
  out.extra = (out.extra || []).map((r) => ({ ...r, protected: protectedHits.has(r.path) }));
  out.manual = f_declareList(dataDir, root);
  return out;
}

// 内部：按目录预览变更文件（REQ-20261218-017 SPEC-02 / SPEC-03，「按目录批量添加」的数据层）。
// 以清单对比同源数据（三类分组 + 未归类候选，看板数据目录与密钥路径已排除）按目录前缀过滤，
// 含子目录；新增 / 修改 / 删除沿用对比里的路径与状态（删除文件取其在对比中的旧路径）。
// 返回 { directory, paths, total }；输入校验（空值 / 越界 / 看板目录）由 f_validateRelDir 报错
//（400）；目录在仓库工作树不存在报错（400，可操作提示）；目录存在但无匹配变更返回空清单
//（界面显示空态、确认不可用，不报错）。版本计划编号非法 / 不存在由 i_readVersion 报错（400）。
export function i_releaseDiffPreviewDir(dataDir, root, id, directory) {
  const v = i_readVersion(dataDir, id);
  const mainRef = v.targetBranch ? `refs/heads/${v.targetBranch}` : 'refs/heads/main';
  return f_previewDirOfRef(dataDir, root, mainRef, directory);
}

// 私有：目录预览主体（版本计划口径与项目级口径共用）：目录校验 / 存在性检查 / 同源过滤。
function f_previewDirOfRef(dataDir, root, mainRef, directory) {
  const dir = f_validateRelDir(directory);
  let stat = null;
  try { stat = fs.statSync(path.join(root, dir)); } catch { stat = null; }
  if (!stat || !stat.isDirectory()) throw new i_AtbError(`目录不存在：${dir}（请核对仓库根下是否有该目录后重试）`);
  const diff = f_releaseDiff(root, { mainRef, devRef: 'refs/heads/dev', declares: f_readDeclares(dataDir) });
  const rows = [...diff.groups.config, ...diff.groups.api, ...diff.groups.docs, ...diff.extra]
    .filter((row) => row.path === dir || row.path.startsWith(`${dir}/`))
    .sort((a, b) => a.path.localeCompare(b.path));
  return { directory: dir, paths: rows, total: rows.length };
}

/* ---------- 项目级清单对比读取（REQ-20261220-009 SPEC-01：设置分区数据源） ---------- */

// 内部：项目级「未归类候选 + 补充清单」（设置「清单对比补充文件」分区的读取接口数据层）。
// 与清单对比 extra 候选同源：同一 f_releaseDiff（同一项目、同一排除规则，main..dev 口径），
// 无版本计划上下文；manual 为补充清单（含「仓库中暂无此路径」标注所需的 exists）。
// 非 git / 引用缺失按空候选返回（界面显示空态），不报错。
export function i_releaseDiffOfProject(dataDir, root) {
  const declares = f_readDeclares(dataDir);
  const diff = f_releaseDiff(root, { mainRef: 'refs/heads/main', devRef: 'refs/heads/dev', declares });
  return { extra: diff.extra, manual: f_declareList(dataDir, root) };
}

// 内部：项目级目录预览（设置分区「按目录批量添加」的数据层，行为契约与版本计划口径一致，
// 比较基准固定为 main..dev）。输入校验与反馈口径同 i_releaseDiffPreviewDir。
export function i_releaseDiffPreviewDirOfProject(dataDir, root, directory) {
  return f_previewDirOfRef(dataDir, root, 'refs/heads/main', directory);
}

/* ---------- 变更分析提示词（REQ-20261216-017 SPEC-02） ---------- */

// 内部：按版本计划生成「变更分析提示词」（POST /api/build/release-diff/prompt 的数据层）。
// 提示词由服务端按版本记录生成、前端不自行拼装业务事实：与清单对比同源（同一 f_releaseDiff
// 分类与 i_releaseAnchorsOf 锚点解析，BUG-20261218-021 起已发布版本按发布锚点生成），
// 内容六要素——①角色与任务（只分析、不修改代码、不提交）②项目根 / 版本计划编号与版本号
// ③对比基准与比较对象（live 写基准分支；已发布版本写明实际锚点——精确：发布前 main 提交 ..
// 版本标签；近似：上一版本标签 .. 本版本标签并注明近似对比）④三类变更清单（路径 + A/M/D，
// 与页签展示一致，内部实现不列入）⑤三项分析任务与溯源方法（git diff / git log 按实际基准
// 区间 --oneline / atb commit which）⑥版本计划关联条目线索（无关联条目如实注明）；
// 末尾要求按「变更详情 / 用户影响 / 来源需求」三节输出。版本计划编号非法 / 不存在 →
// i_readVersion 抛 AtbError（外层统一 400）；已发布版本锚点无法还原时同样抛 AtbError（400，
// 文案同无法还原提示），不生成「三类均无变更」的误导提示词。提示词以中文生成（界面与仓库
// 约定均中文为主；英文界面只翻译界面文案，不翻译提示词内容）。
export function i_releaseDiffPrompt(dataDir, root, id) {
  const v = i_readVersion(dataDir, id);
  const anchors = i_releaseAnchorsOf(dataDir, root, v);
  if (anchors.mode === 'unavailable') {
    throw new i_AtbError(anchors.notices.join(' '));
  }
  const mainName = anchors.mainRef.replace(/^refs\/heads\//, '');
  const { groups } = f_releaseDiff(root, { mainRef: anchors.mainRef, devRef: anchors.devRef, declares: f_readDeclares(dataDir) });
  // 对比基准与溯源区间按锚点模式写明（live 保持现行文案，一个字不改）。
  let baseline;
  let range;
  if (anchors.mode === 'exact') {
    const short = anchors.mainSha.slice(0, 7);
    baseline = `对比基准：发布前 main 提交 ${short} .. 版本标签 ${anchors.tag}（比较版本标签 ${anchors.tag} 相对发布前 main 提交的新增 / 修改 / 删除，只含该版本随包发布的文件；内部实现与开发用测试不列入）`;
    range = `${short}..${anchors.tag}`;
  } else if (anchors.mode === 'approx') {
    baseline = `对比基准：上一版本标签 ${anchors.prevTag} .. 本版本标签 ${anchors.tag}（近似对比，可能含 main 独有提交；比较两个版本标签间的新增 / 修改 / 删除，只含该版本随包发布的文件；内部实现与开发用测试不列入）`;
    range = `${anchors.prevTag}..${anchors.tag}`;
  } else {
    baseline = `对比基准：${mainName}（比较 dev 相对 ${mainName} 的新增 / 修改 / 删除，只含要随本次构建发布的文件；内部实现与开发用测试不列入）`;
    range = `${mainName}..dev`;
  }
  const lines = [
    '你是资深发布评审。请只做分析，不修改任何代码、不执行任何写操作、不提交。',
    '',
    `项目根：${root}`,
    `版本计划：${v.id}（版本号 ${v.version || '未填写'}）`,
    baseline,
    '',
    '## 本次发布文件清单',
  ];
  const groupTitle = { config: '配置变更', api: '公开接口变更', docs: '产品文档变更' };
  const statusTitle = { A: '新增', M: '修改', D: '删除' };
  let total = 0;
  for (const [key, title] of Object.entries(groupTitle)) {
    const rows = groups[key] || [];
    total += rows.length;
    lines.push(`${title}（${rows.length}）：`);
    for (const row of rows) lines.push(`- ${row.status} ${row.path}（${statusTitle[row.status] || row.status || ''}）`);
  }
  if (!total) lines.push('（三类均无变更）');
  lines.push(
    '',
    '## 请完成三项分析',
    `1. 变更详情：逐文件说明改了什么。可运行 git diff ${range} -- <路径> 查看具体差异。`,
    '2. 用户影响：评估每项变更对应用用户的影响（行为变化、兼容性、需要留意的点）。',
    `3. 来源需求：追溯每项变更来自哪个需求或 Bug。提交主题含 REQ-/BUG- 单号：用 git log ${range} --oneline 比对提交主题，可用 atb commit which <hash> 反查。`,
  );
  const items = v.items || [];
  if (items.length) {
    lines.push(`版本计划关联条目（溯源起点）：${items.map((it) => `${it.itemId} ${it.title || ''}`.trim()).join('；')}`);
  } else {
    lines.push('版本计划暂无关联条目：请按提交主题里的 REQ-/BUG- 单号自行溯源。');
  }
  lines.push(
    '',
    '## 输出要求',
    '按三节输出：一、变更详情；二、用户影响；三、来源需求。每节给出结论与依据。',
  );
  return { prompt: lines.join('\n') };
}

// 内部：单文件行内差异（SPEC-17「点开可以看具体内容差异」）：git diff 以 main 为基准取该
// 文件的统一差异文本（与前端的「代码变更明细」同形态，直接在面板内展示）。无差异 / 路径
// 不在对比里返回空串。
export function i_releaseDiffFileText(root, { mainRef = 'refs/heads/main', devRef = 'refs/heads/dev', path: filePath }) {
  const rel = String(filePath || '').replace(/^\/+/, '');
  if (!rel || !f_refExists(root, mainRef) || !f_refExists(root, devRef)) return '';
  const r = liteChildProcess.spawnSync('git', ['diff', '--no-renames', mainRef, devRef, '--', rel], { cwd: root, encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
  if (r.status !== 0) throw new i_AtbError(`git diff 失败：${String(r.stderr || r.error || '').trim().slice(0, 300)}`);
  return String(r.stdout || '');
}

/* ---------- 变更记录引用（SPEC-05 / SPEC-06） ---------- */

// 私有：版本标题行的版本号匹配（单词边界：版本号前后不能紧跟数字或点，避免 2.0.2 命中 2.0.20）。
function f_headingHasVersion(heading, version) {
  const esc = String(version).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^0-9A-Za-z.])${esc}(?![0-9A-Za-z.])`).test(heading);
}

// 内部：按版本号取 CHANGELOG 对应段（该版本标题到下一个标题之间）。lang=en 读
// CHANGELOG_en.md，其余读 CHANGELOG.md。REQ-20261218-015：语言回退只发生在「文件不存在」
// 时——对应语言文件缺失（读取失败）才回退读另一语言文件；文件存在但缺当前版本号段落不回退
//（缺段说明该语言还没写这一版发布说明，用另一语言内容顶替会让用户读到错误语言的发布记录）。
// 成功返回 { text, file }（file 为实际读到的文件名，页面标题的来源文件名据此展示）；
// 文件缺失（含两个语言文件都不存在）或对应语言文件没有该版本号段落时返回 { missing: true }
//（不带 text——页面显示「变更记录尚未生成」，SPEC-06）。
// 文件读取走 lite-fs 门面（测试内存卷与生产磁盘同一代码路径）。
export function i_changelogSection(root, version, lang) {
  const files = lang === 'en'
    ? ['CHANGELOG_en.md', 'CHANGELOG.md']
    : ['CHANGELOG.md', 'CHANGELOG_en.md'];
  for (const file of files) {
    let text = '';
    try {
      text = fs.readFileSync(path.join(root, file), 'utf8');
    } catch {
      continue; // 对应语言文件不存在：回退读另一语言文件（SPEC-02）
    }
    const section = f_changelogSectionFrom(text, version);
    if (section.missing) return { missing: true }; // 文件在但缺当前版本段：不回退（人工作答口径）
    return { text: section.text, file };
  }
  return { missing: true }; // 两个语言文件都不存在：同样按未生成处理
}

// 私有：纯函数——从 CHANGELOG 文本按版本号取段（生产读取与测试装配共用同一解析）。
function f_changelogSectionFrom(text, version) {
  const lines = String(text || '').split('\n');
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i]) && f_headingHasVersion(lines[i], version)) { start = i; break; }
  }
  if (start < 0) return { missing: true };
  let end = lines.length;
  for (let j = start + 1; j < lines.length; j++) {
    if (/^##\s+/.test(lines[j])) { end = j; break; } // 下一个版本标题：本段结束（不跨段）
  }
  return { text: lines.slice(start, end).join('\n').trim() };
}
