// REQ-20261125-004 用例登记检查：AI 开发阶段新增的测试用例必须以 code-ref-js 引用块登记进
// 条目 test-cases.md（存量名 testcase.md 沿用），否则「测试用例」页签看不到、跑不了。本模块
// 提供 atb report、批量 run receipt（reported）与 atb report --dry-run 共用的同一判定，避免
// 三处口径走样。判定边界（README SPEC-03/04/06）：
//   · 只看**现在有未提交改动**的测试文件：Node 项目看 scripts/tests/ 下的 JS 文件与 .ts 文件
//     （REQ-20261216-009：TypeScript 测试文件，scripts/tests/ 与 testing.testDirs 声明目录，
//     解析装配与登记引用同一事实源）；SwiftPM 项目（REQ-20261215-002）看 testing.testDirs
//     声明目录与 Tests/ 约定目录下的 .swift 文件（与开发收口提交范围对齐）；文件名带**其他**
//     条目编号的专属文件不属本单，不检查；不带编号或多条目共用的文件属于本单。
//   · 「开发新增的用例」= 对照开发开始基线（test-baseline.mjs，认领时留存的测试文件内容），
//     现在有、基线里没有的用例（JS 与 TS 按 test()/it() 字符串标题对比，与代码检视报告同口径；
//     Swift 按方法名对比——基线留存范围是 scripts/tests，工作区新增或改动的 Swift 测试文件
//     里的方法全部对照登记清单，宁可多拦不漏放）；开发开始时不存在的文件，其中用例全部算
//     开发新增。
//   · 「已登记」= 条目用例文档里的 code-ref-js / code-ref-swift 引用块（REQ-20261215-002）经
//     case-source 解析：「文件 + 用例名」的具名 JS 用例，或「文件 + 方法」的 Swift 方法；
//     只用普通文字写「文件 · 方法」不算登记，定位不到的引用块也不算。
//   · 未引入 litenvi（litenvi-node / litenvi-swift，REQ-20261215-002 起含 Swift 清单声明）或
//     没有可用基线时系统判断不了，不拦截，如实注明「未校验」，不把没检查显示成检查通过。
//     --dry-run 另提供无基线条目的只读排查：列出条目专属测试文件里所有未登记用例并说明无法
//     判断来源。检查只读文件与账本，不写任何状态、不提交。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { parse as f_espreeParse } from 'espree';
import { i_projectRootOfBoard, i_resolveItemDir } from './core-base.mjs';
import { i_loadTaskSettings } from './task-settings.mjs';
import { i_isTestFilePath, i_loadTestBaseline } from './test-baseline.mjs';
import { i_badCodeRefLine, i_resolveCaseRef, i_swiftTestMethods, i_tsTestCases } from './case-source.mjs';
import { i_isSwiftTestFilePath } from './stack-support/swift/lintest-info.mjs';
import { i_isTsTestFilePath } from './stack-support/ts/lintest-info.mjs';
// REQ-20261218-004 SPEC-02：围栏语言清单取自栈目录静态路由，不再各写一份
import { i_stackLanguagePattern } from './stack-support/lang-router.mjs';
import { i_workingTreeSnapshot } from './git-flow.mjs';
import { i_readWorktree, i_worktreeItemDirOf } from './worktree.mjs';

// test()/it() 的修饰形式（test.skip / test.todo 等）同样是已登记的用例（与检视报告同口径）
const f_CASE_MODIFIERS = new Set(['skip', 'todo', 'only', 'concurrent']);
const f_JS_RE = /\.(mjs|cjs|js)$/i;
const f_SWIFT_RE = /\.swift$/i;
const f_TS_RE = /\.ts$/i;
// 文件名里的条目编号标记（AGENTS.md 约定 <前缀>-<单号小写>.test.mjs）
const f_ITEM_ID_RE = /-(req|bug)-(\d{8}-\d{3,})\./g;
// 用例文档里 code-ref-<语言> 围栏（语言清单取自栈目录，与 refine-verification 同一正则来源，
// 保证原文比对逐字一致；REQ-20261218-004 SPEC-02）
const f_REF_BLOCK_RE = new RegExp('```code-ref-(' + i_stackLanguagePattern() + ')[ \\t]*\\r?\\n([\\s\\S]*?)```', 'g');

function f_normRel(p) {
  return String(p || '').replace(/\\/g, '/').replace(/^\.\//, '');
}

// 私有：项目清单是否声明 litenvi（本检查的适用前提，REQ-20261215-002 起含 SwiftPM 项目）：
// package.json 声明 litenvi-node，或 Package.swift 声明 litenvi-swift（注释剥离后清单里出现
// litenvi-swift 依赖或包名即认定）。清单缺失或损坏按未引入处理，不在检查层放大故障。
function f_litenviEnabled(projectRoot) {
  let nodeDeclared = false;
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
    const deps = { ...manifest.dependencies, ...manifest.devDependencies };
    nodeDeclared = Object.hasOwn(deps, 'litenvi-node');
  } catch (error) {
    nodeDeclared = false; // package.json 缺失或损坏：按未声明处理，继续看 Package.swift
  }
  if (nodeDeclared) return true;
  try {
    const source = fs.readFileSync(path.join(projectRoot, 'Package.swift'), 'utf8');
    return /litenvi-swift/.test(source.replace(/\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g, ' '));
  } catch (error) {
    return false; // Package.swift 缺失或损坏：按未引入处理，不在检查层放大故障
  }
}

// 私有：读条目用例文档（test-cases.md，存量名 testcase.md 沿用）原文；无文档返回空串。
function f_casesDocText(itemDir) {
  let text = '';
  for (const name of ['test-cases.md', 'testcase.md']) {
    try {
      text = fs.readFileSync(path.join(itemDir, name), 'utf8');
      break;
    } catch (error) {
      text = ''; // 无此文档：尝试存量文件名
    }
  }
  return text;
}

// 私有：条目用例文档里的 code-ref-js / code-ref-swift 引用块清单（保序）：raw 为围栏内原文
//（供领取时记录与本轮新登记比对），lang 为围栏语言，path / method 为 JSON 字段（供登记定位）；
// JSON 损坏或字段缺失的块按引用错误处理——它登记不了任何用例，只回传可解析的部分。
function f_caseRefBlocks(itemDir) {
  const blocks = [];
  for (const m of f_casesDocText(itemDir).matchAll(f_REF_BLOCK_RE)) {
    let ref = null;
    try {
      ref = JSON.parse(m[2]);
    } catch (error) {
      ref = null;
    }
    blocks.push({
      raw: m[2],
      lang: m[1],
      path: ref && typeof ref === 'object' && !Array.isArray(ref) && typeof ref.path === 'string' ? ref.path : null,
      method: ref && typeof ref === 'object' && !Array.isArray(ref) && typeof ref.method === 'string' ? ref.method : null,
    });
  }
  return blocks;
}

// 私有：用例文档的文件名（test-cases.md，存量名 testcase.md 沿用）；两份都没有时按 test-cases.md。
function f_casesDocName(itemDir) {
  return ['test-cases.md', 'testcase.md'].map(name => path.join(itemDir, name)).find(file => fs.existsSync(file))
    ? ['test-cases.md', 'testcase.md'].find(name => fs.existsSync(path.join(itemDir, name))) : 'test-cases.md';
}

// 私有（BUG-20261226-004）：用例文档里写法不合规的引用块清单（保序点名），没有时返回空数组。
// 坏块本身写法错误，与开发基线无关，比对开发新增用例之前先查。
function f_badCodeRefBlocks(itemDir, blocks) {
  const docName = f_casesDocName(itemDir);
  return blocks.map((block, index) => i_badCodeRefLine(docName, index, block.raw)).filter(Boolean);
}

// 私有：拦截反馈——逐块点名写法不合规的引用块并说明拦下后的处理办法。
function f_badCodeRefText(badLines) {
  return [
    `用例文档里有 ${badLines.length} 个写法不合规的 code-ref 引用块，已拦下：`,
    ...badLines,
    '请把上面的引用块改成合法 JSON（键与值都加双引号，含 "path" 与 "method"）后重新执行。',
  ];
}

// 私有：测试脚本里的用例清单（标题 + 回调方法名，匿名回调方法名为 null）——test()/it() 或
// 其修饰形式且首参为字符串字面量；先按模块语法解析，失败再按脚本语法；都失败 ok=false，
// 调用方按「无法按用例区分」处理，不猜测、不拦截。
function f_casesOf(source) {
  const f_parse = (sourceType) => {
    try {
      const ast = f_espreeParse(source, { ecmaVersion: 'latest', sourceType });
      const cases = [];
      const f_visit = (node) => {
        if (!node || typeof node !== 'object') return;
        if (node.type === 'CallExpression') {
          const callee = node.callee;
          let name = null;
          if (callee?.type === 'Identifier') name = callee.name;
          else if (callee?.type === 'MemberExpression' && !callee.computed && callee.object?.type === 'Identifier' && f_CASE_MODIFIERS.has(callee.property?.name)) name = callee.object.name;
          if ((name === 'test' || name === 'it') && node.arguments?.[0]?.type === 'Literal' && typeof node.arguments[0].value === 'string') {
            const callback = node.arguments.find((a) => a.type === 'FunctionExpression' || a.type === 'ArrowFunctionExpression');
            cases.push({ title: node.arguments[0].value, method: callback?.id?.type === 'Identifier' ? callback.id.name : null });
          }
        }
        for (const key of Object.keys(node)) {
          if (key === 'loc' || key === 'range' || key === 'regex') continue;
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
  };
  return f_parse('module') || f_parse('script') || { ok: false, cases: [] };
}

// 私有：文件名归属判定——本单专属文件（文件名带本条目编号）与不带任何条目编号的通用文件
// 都在检查范围内；文件名带**其他**条目编号的专属文件是别的条目的分析/开发产出，不检查，
// 避免把并行条目的改动算到本单头上。
function f_inScope(p, itemId) {
  const lower = String(p).toLowerCase();
  if (lower.includes(`-${String(itemId).toLowerCase()}.`)) return true; // 本单专属文件
  return ![...lower.matchAll(f_ITEM_ID_RE)].length; // 其余：通用文件在范围内，带别的编号不在
}

// 私有：登记集合——引用块按围栏语言经 i_resolveCaseRef 解析为登记键（REQ-20261215-002）：
// JS 引用解析到「文件 + 用例名」的具名用例；Swift 引用解析到「文件 + 方法」即可（Swift 方法
// 无需 Node test()/it() 注册形态）。定位失败（文件缺失、方法写错、回调匿名、扩展名与语言不符）
// 的引用块登记不了任何用例，对应用例仍算未登记（SPEC-03）。
function f_registeredKeys(root, blocks) {
  const keys = new Set();
  for (const block of blocks) {
    if (!block.path?.trim() || !block.method?.trim()) continue;
    const resolved = i_resolveCaseRef({ root, path: block.path, method: block.method, lang: block.lang });
    if (!resolved.ok) continue;
    if (block.lang === 'swift') keys.add(`${f_normRel(block.path)}\u0000${block.method}`);
    else if (resolved.runnable && resolved.caseName) keys.add(`${f_normRel(block.path)}\u0000${resolved.caseName}`);
  }
  return keys;
}

// 私有：一行用例清单文案——列文件、用例名与回调方法名；Swift 用例列方法名；JS 回调没有具名
// 方法时注明无法登记。
function f_caseLine(entry) {
  const method = entry.swiftMethod
    ? `方法 \`${entry.method}\``
    : (entry.method
      ? `回调 \`${entry.method}\``
      : '回调没有具名方法，无法登记，请先给回调起名');
  return `- 用例「${entry.title}」 \`${entry.path}\` · ${method}`;
}

// 私有：拦截反馈全文——逐条列未登记用例，说明登记到条目用例文档的引用块写法，并提醒先核对
// 文件归属（开发期间别的条目可能留下了共用文件的改动，不要登记到本单）。
function f_blockedText(unregistered) {
  return [
    `用例登记检查未通过：发现 ${unregistered.length} 个未登记的开发新增用例，已拦下上报。`,
    ...unregistered.map(f_caseLine),
    '请在条目 test-cases.md 对应用例说明处用 code-ref-js / code-ref-swift 引用块（path、method）登记，并同步更新文档开头的用例统计，然后重新上报。',
    '注意：如果列出的文件不属于本单（例如其他条目留在工作区的改动），不要登记到本单，先处理那边的改动。',
  ].join('\n');
}

// 私有：工作区（或项目根）scripts/tests/ 下带本条目编号的现存测试文件——无基线排查（SPEC-06）
// 的检查范围：无基线时分不出开发新增，只能按条目专属文件列出可疑用例，由人决定是否补登记。
// REQ-20261216-009：TypeScript 测试文件（.ts）同样纳入（发现范围与登记解析同一口径）。
function f_itemTestFiles(root, itemId) {
  const testRoot = path.join(root, 'scripts', 'tests');
  const files = [];
  const f_walk = (dir) => {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch (error) {
      return; // 目录不存在：无文件可查
    }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) f_walk(abs);
      else if (entry.isFile() && (f_JS_RE.test(entry.name) || f_TS_RE.test(entry.name))) {
        const rel = f_normRel(path.relative(root, abs));
        if (rel.toLowerCase().includes(`-${String(itemId).toLowerCase()}.`)) files.push(rel);
      }
    }
  };
  f_walk(testRoot);
  return files.sort();
}

// 私有：测试脚本用例清单按语言分派（REQ-20261216-009）：.ts 走 TypeScript 解析
//（i_tsTestCases，具名回调形态与 f_casesOf 同口径），其余 JS 走 espree。解析失败统一返回
// ok:false，调用方按「无法按用例区分」处理，不猜测、不拦截。
function f_casesOfPath(rel, source) {
  return f_TS_RE.test(rel) ? i_tsTestCases(source) : f_casesOf(source);
}

// 内部：包内协作——用例登记检查的统一判定，三个调用点（atb report、批量 run receipt、
// atb report --dry-run）共用。只读文件与账本，不改条目状态、不动认领锁、不提交；条目不存在
// 时按现有「找不到条目」错误抛出。返回 { kind, lines }：
//   · skip        未引入 litenvi（litenvi-node / litenvi-swift），本检查不适用（dry-run 提示，上报路径静默照旧）；
//   · unverified  没有可用的开发开始基线，不拦截；lines 附「未校验」原因；dry-run 时按
//                 SPEC-06 无基线口径附条目专属测试文件里的未登记用例清单；
//   · pass        检查通过（开发新增用例均已登记，或没有开发新增用例）；
//   · blocked     有未登记的开发新增用例，或用例文档里有写法不合规的引用块（BUG-20261226-004，
//                 与基线无关、先于新增用例比对检查），上报/回执应拦下，lines 为逐条清单与处理办法；
//                 因坏引用块拦下时另带 badRefs: true——调用方据此并排给出同一份文档的规格映射
//                 判定结果，REQ-20260916-008 的要素不因写法前置拦截丢失（BUG-20261227-003）；
//                 「未登记开发新增用例」的拦下不带此标记，维持先登记、不做映射核对的现状。
// litenviEnabled（REQ-20261214-004）：调用方传入的「生效模式」——true=V2 照常检查、false=V1
// 跳过（不要求引入 litenvi 依赖）、null/缺省回落清单推导（声明 litenvi-node / litenvi-swift 才检查）。
export function i_checkCaseRegistration({ dataDir, itemId, dryRun = false, litenviEnabled = null }) {
  const { dir } = i_resolveItemDir(dataDir, itemId);
  const projectRoot = i_projectRootOfBoard(dataDir);
  // REQ-20261125-005：工作区条目的开发改动（含用例文档登记）都在工作区里，检查以工作区为
  // 项目根；记录存在但目录已合回/失效时回落看板目录口径（此时没有待检查的开发改动）。
  const wt = i_readWorktree(dataDir, itemId);
  const wtValid = Boolean(wt?.path && !wt.cleanup && fs.existsSync(path.join(wt.path, '.git')));
  const root = wtValid ? wt.path : projectRoot;
  const itemDir = wtValid ? i_worktreeItemDirOf(projectRoot, wt.path, dir) : dir;
  if (litenviEnabled === false) {
    return { kind: 'skip', lines: ['= 本项目 litenvi 生效模式为 V1，不做用例登记检查。'] };
  }
  if (litenviEnabled !== true && !f_litenviEnabled(root)) {
    return { kind: 'skip', lines: ['= 本项目清单未声明 litenvi（litenvi-node / litenvi-swift），不做用例登记检查。'] };
  }
  const blocks = f_caseRefBlocks(itemDir);
  // BUG-20261226-004：写法不合规的引用块先拦下并点名（文档、第几个引用块、正确写法），不再静默
  // 跳过——坏块登记不了任何用例，放到合回前验证才报错会让整条合回失败；与有没有开发基线无关。
  const badLines = f_badCodeRefBlocks(itemDir, blocks);
  // BUG-20261227-003：badRefs 标记「因坏引用块拦下」——调用方据此并排给出同一份文档的规格映射
  // 判定结果（REQ-20260916-008 的规格编号、「登记内容不可解析」与豁免形态不因 BUG-20261226-004
  // 的写法前置拦截丢失）。
  if (badLines.length) return { kind: 'blocked', lines: f_badCodeRefText(badLines), badRefs: true };
  // REQ-20261215-002：Swift 测试目录按任务设置 testing.testDirs 声明（缺省回落 Tests/ 约定）
  const testDirs = i_loadTaskSettings(dataDir).testing.testDirs;
  const baseline = i_loadTestBaseline({ dataDir, itemId });
  if (baseline.state !== 'ok') {
    // SPEC-04 / SPEC-06 无基线：判断不了哪些是开发新增的用例——上报路径只注明未校验；
    // dry-run 另按条目专属测试文件列出未登记用例并说明无法判断来源，由人决定是否补登记。
    const lines = [`⚠ 未校验用例登记：${baseline.reason}。${baseline.detail}请人工核对开发新增用例是否都已登记到条目用例文档。`];
    if (!dryRun) return { kind: 'unverified', lines };
    const registered = f_registeredKeys(root, blocks);
    const unregistered = [];
    for (const rel of f_itemTestFiles(root, itemId)) {
      const parsed = f_casesOfPath(rel, fs.readFileSync(path.join(root, rel), 'utf8'));
      if (!parsed.ok) continue; // 解析失败：无法按用例区分，不猜测
      for (const c of parsed.cases) {
        if (!registered.has(`${rel}\u0000${c.title}`)) unregistered.push({ path: rel, title: c.title, method: c.method });
      }
    }
    if (!unregistered.length) lines.push('条目专属测试文件里没有发现未登记用例。');
    else {
      lines.push(`条目专属测试文件里发现 ${unregistered.length} 个未登记用例（缺少基线，无法判断它们是开发新增的，还是分析阶段有意不登记的护栏用例，由人工决定是否补登记）：`);
      lines.push(...unregistered.map(f_caseLine));
    }
    return { kind: unregistered.length ? 'blocked' : 'unverified', lines };
  }
// SPEC-03：只看现有未提交改动的测试文件（JS 看 scripts/tests/，Swift 看测试目录，REQ-20261215-002）；
// 基线原文先读齐，留存失败的条目（内容对象丢失、权限等）任何一份出现即整体按基线缺失处理
//（与开发代码变更报告同口径），不让缺失内容混成「开发前不存在」。基线留存范围与提交分组
// 同一解析（i_resolveTestDirs，BUG-20261217-019 起 JS 目录也认项目声明），本检查的 JS 范围
// 仍按 scripts/tests 前缀（既有口径未扩），不在清单里的路径（如 Swift 测试文件）按「认领时
// 无此文件」对照。
  // 「留存时不存在」的条目（BUG-20261129-001，如认领时就暂存删除的文件）不算失败：读取返回
  // 「开发开始时无此文件」，工作区里该文件也不存在时没有用例可登记，下面逐文件读取时跳过。
  const snapshot = i_workingTreeSnapshot(root);
  const dirtyTestFiles = snapshot
    ? Object.keys(snapshot.entries)
      .filter((p) => ((i_isTestFilePath(p) && (f_JS_RE.test(p) || f_TS_RE.test(p)))
        || (f_SWIFT_RE.test(p) && i_isSwiftTestFilePath(p, testDirs))
        || (f_TS_RE.test(p) && i_isTsTestFilePath(p, testDirs))) && f_inScope(p, itemId))
      .sort()
    : [];
  for (const rel of dirtyTestFiles) baseline.contentOf(rel);
  if (baseline.problem) {
    const damaged = baseline.missingNow();
    return { kind: 'unverified', lines: [`⚠ 未校验用例登记：${damaged.reason}。${damaged.detail}请人工核对开发新增用例是否都已登记到条目用例文档。`] };
  }
  const registered = f_registeredKeys(root, blocks);
  const added = [];
  for (const rel of dirtyTestFiles) {
    // 工作区里已不存在的文件（暂存删除等）没有用例可登记，也不进逐文件读取
    if (!fs.existsSync(path.join(root, rel))) continue;
    const before = baseline.contentOf(rel); // 开发开始时无此文件返回 null：其中用例全部算开发新增
    const after = fs.readFileSync(path.join(root, rel), 'utf8');
    // Swift 测试文件按方法名对照登记清单（code-ref-swift 的 method 字段）
    if (f_SWIFT_RE.test(rel)) {
      for (const method of i_swiftTestMethods(after)) {
        added.push({ path: rel, title: method, method, swiftMethod: true, registered: registered.has(`${rel}\u0000${method}`) });
      }
      continue;
    }
    const beforeTitles = new Set((before == null ? { ok: true, cases: [] } : f_casesOfPath(rel, before)).cases.map((c) => c.title));
    const parsed = f_casesOfPath(rel, after);
    if (!parsed.ok) continue; // 解析失败：无法按用例区分，不猜测、不拦截
    for (const c of parsed.cases) {
      if (!beforeTitles.has(c.title)) added.push({ path: rel, title: c.title, method: c.method, registered: registered.has(`${rel}\u0000${c.title}`) });
    }
  }
  const unregistered = added.filter((c) => !c.registered);
  if (unregistered.length) {
    return { kind: 'blocked', lines: f_blockedText(unregistered).split('\n') };
  }
  const summary = added.length
    ? `用例登记检查通过：开发新增 ${added.length} 个用例，均已登记`
    : '用例登记检查通过：没有发现开发新增用例';
  return { kind: 'pass', lines: [summary], added: added.length };
}
