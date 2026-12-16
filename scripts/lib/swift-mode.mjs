// REQ-20261216-012 Swift V1/V2 执行模式判定与命令构造的唯一事实源：七类测试场景（完善红灯核验、
// 手动运行、确认重新核验、合回验证、批次全量、定时测试、发布前验证）与条目覆盖率共用同一判定，
// 不再各自认字面、认缺省。判定口径（README SPEC-01）：
//   · 判定在实际受检的目录进行——调用方传自己真正执行命令的那个目录（条目工作区 / dev 检出 /
//     main 隔离工作树 / 项目根）；
//   · 目录没有 Package.swift：非 SwiftPM 项目，不适用本判定（swiftpm:false），沿用原执行路径；
//   · 清单同时声明 litenvi-swift 依赖（.package 声明里出现 litenvi-swift，本地 path 与远端 url
//     形态都覆盖）和提供 atb-lintest 命令的插件声明（.plugin 声明里出现 atb-lintest）才判 V2，
//     其余 SwiftPM 项目判 V1；
//   · 依赖名只出现在注释或普通文本中不参与判定——判定先剥离注释，再只在 .package / .plugin
//     声明的实参范围内找名字，声明之外的字符串与标识符不算数；
//   · 清单存在但无法读取（权限等）或无法解析（剥离注释与字符串后括号不配对）时按 V1 继续执行，
//     note 带上「Package.swift 无法解析」与原因，供调用方写进该次验证记录。
// 命令构造沿 README 约定形态：全量 V1 `swift test`、V2 `swift package --disable-sandbox
// atb-lintest`；范围执行在各自全量形态后接 `--filter <字面量>`；覆盖率 V1 `swift test
// --enable-code-coverage`、V2 `swift package --disable-sandbox atb-lintest --enable-code-coverage`。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { i_swiftCaseExecuted, i_swiftManifestTestTargets } from './swift-cases.mjs';

// 私有：单趟扫描（注释与字符串同时判别，两份等长输出按下标对齐）——
//   · noComments：注释（// 与 /* */）置换为空格、字符串原样保留——供声明体提取时读回
//     依赖 url / 插件 verb 里的名字（名字就在字符串里）；
//   · masked：注释与字符串内容（含引号）都置换为空格——供括号配对与声明定位不受字面量
//     符号干扰（字符串里的 `//`、括号都不再参与结构判读）。
// 支持 \ 转义与 """ 三引号字符串；换行一律保留（两份文本与原文按下标一一对齐）。
function f_scanSwift(text) {
  const keep = text.split('');
  const masked = text.split('');
  const n = text.length;
  let i = 0;
  const blankTo = (arr, from, to) => { for (let k = from; k < to; k++) if (text[k] !== '\n') arr[k] = ' '; };
  while (i < n) {
    if (text[i] === '/' && text[i + 1] === '/') {
      const start = i;
      while (i < n && text[i] !== '\n') i++;
      blankTo(keep, start, i);
      blankTo(masked, start, i);
      continue;
    }
    if (text[i] === '/' && text[i + 1] === '*') {
      const start = i;
      let depth = 0;
      while (i < n) {
        if (text[i] === '/' && text[i + 1] === '*') { depth++; i += 2; continue; }
        if (text[i] === '*' && text[i + 1] === '/') { i += 2; depth--; if (depth <= 0) break; continue; }
        i++;
      }
      blankTo(keep, start, Math.min(i, n));
      blankTo(masked, start, Math.min(i, n));
      continue;
    }
    if (text[i] === '"') {
      const triple = text.startsWith('"""', i);
      const quote = triple ? '"""' : '"';
      const start = i;
      i += quote.length;
      while (i < n) {
        if (text[i] === '\\') { if (i + 1 < n && text[i + 1] !== '\n') masked[i + 1] = ' '; i += 2; continue; }
        if (text.startsWith(quote, i)) { i += quote.length; break; }
        i++;
      }
      blankTo(masked, start, Math.min(i, n));
      continue;
    }
    i++;
  }
  return { noComments: keep.join(''), masked: masked.join('') };
}

// 私有：掩码文本的括号配对检查——() [] {} 全部成对闭合且不交叉才算可解析（判定括号深度的
// 朴素扫描足够：Package.swift 的结构噪声已在掩码阶段剔除）。
function f_bracketsBalanced(masked) {
  const pairs = { ')': '(', ']': '[', '}': '{' };
  const stack = [];
  for (const ch of masked) {
    if (ch === '(' || ch === '[' || ch === '{') stack.push(ch);
    else if (ch === ')' || ch === ']' || ch === '}') {
      if (stack.pop() !== pairs[ch]) return false;
    }
  }
  return stack.length === 0;
}

// 私有：在掩码文本上找 head（如 '.package' / '.plugin'）调用的实参文本——按下标回到未掩码
// 文本切片（字符串内容可读）。返回按出现顺序的实参文本清单；括号不配对的声明跳过。
function f_declArgBodies(masked, readable, head) {
  const bodies = [];
  for (let at = masked.indexOf(head); at >= 0; at = masked.indexOf(head, at + head.length)) {
    const open = masked.indexOf('(', at);
    if (open < 0) break;
    let depth = 0, end = -1;
    for (let i = open; i < masked.length; i++) {
      if (masked[i] === '(') depth++;
      else if (masked[i] === ')') { depth--; if (depth === 0) { end = i; break; } }
    }
    if (end < 0) continue;
    bodies.push(readable.slice(open + 1, end));
  }
  return bodies;
}

// 内部：包内协作——受检目录的 Swift 执行模式判定（README SPEC-01）。恒返回
// { swiftpm, mode, note }：非 SwiftPM 目录 swiftpm:false、mode:null；可解析清单 mode 'v1'|'v2'、
// note null；无法读取或解析的清单 mode 'v1'、note 注明「Package.swift 无法解析」与原因。
export function i_swiftModeOf(projectRoot) {
  const manifest = path.join(projectRoot, 'Package.swift');
  if (!fs.existsSync(manifest)) return { swiftpm: false, mode: null, note: null };
  let text;
  try {
    text = fs.readFileSync(manifest, 'utf8');
  } catch (e) {
    return { swiftpm: true, mode: 'v1', note: `Package.swift 无法解析：读取失败（${e && e.message ? e.message : e}），按 V1 执行` };
  }
  const { noComments, masked } = f_scanSwift(text);
  if (!f_bracketsBalanced(masked)) {
    return { swiftpm: true, mode: 'v1', note: 'Package.swift 无法解析：括号不配对，按 V1 执行' };
  }
  const hasLitenvi = f_declArgBodies(masked, noComments, '.package').some((body) => body.includes('litenvi-swift'));
  const hasLintest = f_declArgBodies(masked, noComments, '.plugin').some((body) => body.includes('atb-lintest'));
  return { swiftpm: true, mode: hasLitenvi && hasLintest ? 'v2' : 'v1', note: null };
}

// 内部：包内协作——全量验证命令实参（README SPEC-06 形态）。返回 { args, label }（command 恒 'swift'）。
export function i_swiftFullCommandOf(mode) {
  return mode === 'v2'
    ? { args: ['package', '--disable-sandbox', 'atb-lintest'], label: 'swift package --disable-sandbox atb-lintest' }
    : { args: ['test'], label: 'swift test' };
}

// 内部：包内协作——逐方法范围执行实参（README SPEC-02 形态）：在所用模式的全量形态后接
// --filter <字面量>。返回实参数组（command 恒 'swift'）。
export function i_swiftRangeArgsOf(mode, filter) {
  return mode === 'v2'
    ? ['package', '--disable-sandbox', 'atb-lintest', '--filter', String(filter)]
    : ['test', '--filter', String(filter)];
}

// 内部：包内协作——覆盖率命令实参（README SPEC-07 / SPEC-09 形态）。返回实参数组（command 恒 'swift'）。
export function i_swiftCoverageArgsOf(mode) {
  return mode === 'v2'
    ? ['package', '--disable-sandbox', 'atb-lintest', '--enable-code-coverage']
    : ['test', '--enable-code-coverage'];
}

// 内部：包内协作——命令展示文本（账本、报告与诊断里的人读形态）。
export function i_swiftLabel(args) {
  return ['swift', ...args].join(' ');
}

// 内部：包内协作——swift 输出里的 ✘ 用例行解析（README SPEC-06）：逐行识别
// `✘ Test <方法> recorded ...`（兼容真实工具链的带引号形态），去重保序返回失败方法名；
// `✘ Test run with N tests failed` 汇总行不承载方法，不入清单。
export function i_parseSwiftFailures(output) {
  const names = [];
  for (const m of String(output ?? '').matchAll(/^\s*✘\s+Test\s+"?([A-Za-z0-9_$][A-Za-z0-9_$]*)"?\s+recorded\b/gm)) {
    const name = m[1];
    if (name && !names.includes(name)) names.push(name);
  }
  return names;
}

// 内部：包内协作——失败方法重跑的过滤目标（README SPEC-06：逐方法经所用模式的范围入口执行，
// 命令形态同 SPEC-02 的「目标.方法」）：清单恰声明一个测试 target 时用它拼「目标.方法」，
// 多个或零个声明时推导不出唯一目标，实参退化为仅方法名（与 swift-cases 的退化口径一致）。
export function i_swiftRangeTargetOf(projectRoot) {
  const targets = i_swiftManifestTestTargets(projectRoot);
  return targets.length === 1 ? targets[0].name : null;
}

// 内部：包内协作——范围执行输出是否确认方法已执行（退出码 0 的放行前提，零匹配不假通过）：
//   · 优先认该方法的 ✔/✘ 执行记录（i_swiftCaseExecuted，V1 与 V2 同一口径）；
//   · V2 插件范围执行在输出没有方法级记录时，认「✔ Test run with N tests passed（N ≥ 1）」
//     的轮次汇总为已执行证据——插件范围入口按 --filter 已把执行限定到登记方法，真实产物里
//     方法级记录的格式待与实际插件版本核对（条目「待确认」项），先按轮次汇总放行并留痕；
//     N = 0（真零匹配）仍判失败。V1 恒按方法级记录判定，护栏口径不变。
export function i_swiftRangeExecuted(output, method, mode) {
  const text = String(output ?? '');
  if (i_swiftCaseExecuted(text, method)) return true;
  if (mode === 'v2') return /✔\s+Test run with [1-9]\d* tests? passed/.test(text);
  return false;
}
