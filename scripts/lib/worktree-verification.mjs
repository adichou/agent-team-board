// 合回验证以登记的关联用例为范围（REQ-20261215-002 起含 Swift）。进程输出保存到工作区外的运行记录。
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import path from 'node:path';
import { i_resolveCaseRef } from './case-source.mjs';
import { i_writeJsonAtomic } from './core-base.mjs';
import { i_swiftFilterArg, i_swiftTestTargetOf, i_swiftChainOf, i_swiftDisplayNameOf, i_hasXcodeProjectAt } from './stack-support/swift/lintest-info.mjs';
// REQ-20261216-012 SPEC-05：合回前验证与合回后复验按实际受检工作区（root）的清单判定 Swift
// 执行模式——逐方法范围入口 V1 `swift test --filter 目标.方法`、V2 `swift package
// --disable-sandbox atb-lintest --filter 目标.方法`；受检目录即 root（工作区 / dev 检出）。
// REQ-20261224-005：V2 已接入 atb-lintest 的登记方法合并为一次批量调用（多个 --filter +
// --result-json 结果文件），并按结构化结果逐方法核对证据；i_swiftHasCaseRecords 供
// 「输出无用例记录时按既有零匹配词形归类」判定。
// BUG-20261225-001：结果文件实参由示意参数名 --filter-result-json 改为插件真实支持的
// --result-json（atb-lintest 共享入口只认后者，旧参数名发出即按配置错误拒绝），结构化结果
// 消费同步对齐插件真实协议（对象形态 atb-lintest-filter-result/1，见 f_swiftStructuredCheck）。
import { i_swiftModeOf, i_swiftRangeArgsOf, i_swiftLabel, i_swiftRangeExecuted, i_swiftRangeVerdict, i_swiftHasCaseRecords } from './stack-support/swift/lintest-info.mjs';
import { i_tsTestRunnerOf } from './stack-support/ts/lintest-info.mjs';
// BUG-20261218-011：JS 关联用例运行器经 JS 栈目录唯一事实源推导（项目口径声明 TS 加载器时前置
// 同一加载器，否则裸 node --test），合回前验证 / 合回后复验与 npm test 口径一致。
import { i_jsTestRunnerOf } from './stack-support/js/lintest-info.mjs';
// REQ-20261218-004 SPEC-02：围栏语言清单取自栈目录静态路由，不再各写一份
// BUG-20261219-016：收口 lint 命令经 i_stackOf 路由栈对象取用（调 lint 方法），不再写死
import { i_stackLanguagePattern, i_stackOf } from './stack-support/lang-router.mjs';

const GIT_TIMEOUT_MS = 60_000;
// 合回验证命令的缺省时限（BUG-20261213-004）：固定 300 秒会误杀能完成但耗时较长的项目 lint
//（BUG-20261213-002 / BUG-20261212-008 现场实测），验证类命令（lint、登记用例）提到 30 分钟，
// 与发布 main 全量测试、开发 loop 合回后全量测试同口径；依赖安装单独 10 分钟，与发布链路安装
// 时限同口径。验证时限仅本文件使用（两体缺省同取此值）；安装时限导出给 worktree.mjs 两处
// 依赖安装调用点，同步（spawnSync）与异步（spawn）两条执行面必须取同一来源。
const VERIFY_TIMEOUT_MS = 1_800_000; // 验证类命令缺省时限（30 分钟）
export const i_INSTALL_TIMEOUT_MS = 600_000; // 内部：依赖安装缺省时限（10 分钟）
const REPORT = 'test-report.md';
const BEFORE = '## 合回前验证';
const AFTER = '## 合回后复验';
const REPORT_START = '<!-- atb-closeout-verification -->';

// 私有：读出条目用例文档里按登记顺序排列的引用块（path、method、lang；code-ref-js / code-ref-swift，
// REQ-20261215-002）。
// BUG-20261226-004：写法不合规的引用块（不是合法 JSON、不是对象、缺 path / method）整块跳过，
// 不让一个引用块的写法问题把整条合回打成失败——与登记核对、用例统计同一「坏块跳过」口径。
// 这是合回处的兜底：坏块本身已在上报与分析回执处拦下（case-registration / refine-verification）。
function f_caseRefs(itemDir) {
  const filename = ['test-cases.md', 'testcase.md'].map(name => path.join(itemDir, name)).find(file => fs.existsSync(file));
  if (!filename) return [];
  const text = fs.readFileSync(filename, 'utf8');
  const refs = [];
  for (const [, lang, json] of text.matchAll(new RegExp('```code-ref-(' + i_stackLanguagePattern() + ')[ \\t]*\\r?\\n([\\s\\S]*?)```', 'g'))) {
    let ref = null;
    try {
      ref = JSON.parse(json);
    } catch (error) {
      ref = null; // 坏块：跳过
    }
    if (!ref || typeof ref !== 'object' || Array.isArray(ref)) continue;
    if (typeof ref.path !== 'string' || !ref.path.trim() || typeof ref.method !== 'string' || !ref.method.trim()) continue;
    refs.push({ ...ref, lang: lang || 'js' });
  }
  return refs;
}

// 内部：收集已登记的关联用例（REQ-20261215-002；REQ-20261216-009 起 .ts 用例单列一组）：
// JS 引用解析为「文件 + 用例名」（files，同一文件内按实际用例名筛选）；.ts 引用同样解析为
// 「文件 + 用例名」（tsFiles，运行器按 TS 栈目录 lintest-info 唯一装配推导——任务设置 tsTestCommand 显式
// 声明优先于清单 tsx 推断，推导不可用时直接失败并点名 tsx 与文件，不让登记用例静默跑不了）；
// Swift 引用解析为「测试目标 + 方法 + 包裹类型链」（swift，key → { file, target, chains, paths }，
// 推导不出目标的按文件分组；链在收集时按登记文件源码一次推导，BUG-20261221-011；paths 为
// 方法 → 登记路径逐方法记录——零匹配确认查展示名按该方法自己的登记文件取，不用分组首条
// 路径，BUG-20261222-012）。size 为三组总数，供调用方判断有没有用例可跑。
// testDirs / swiftTargets（BUG-20261215-015）：任务设置 testing 分区声明，供 Swift 测试目标
// 推导——root 的 Package.swift 声明优先，推导不出再取 swiftTargets 声明，Xcode 混合工程缺省档
// 不产出目录名（BUG-20261225-011）、纯 SwiftPM 沿既有缺省约定；tsTestCommand（REQ-20261216-009）：任务设置 testing 分区声明的 TypeScript 测试命令（可空，
// 空 = 跟随项目清单 tsx 推断）。jsRunner（BUG-20261218-011）：JS 组运行器在收集时按 JS 栈目录
// 唯一事实源一次推导（任务设置显式声明优先、项目 test 脚本推导次之，推导不出回退裸 node --test），
// 同步 / 异步两体的 files 组执行统一取用。
export function i_closeoutCases(root, itemDir, { testDirs = [], swiftTargets = [], tsTestCommand = '' } = {}) {
  const files = new Map();
  const tsFiles = new Map();
  let tsRunner = null;
  // BUG-20261218-011：JS 组运行器在收集时一次推导（与 TS 运行器同形态），files 组执行时直接取用，
  // 不再各自拼裸 node --test。
  const jsRunner = i_jsTestRunnerOf(root, { tsTestCommand });
  const swift = new Map();
  for (const ref of f_caseRefs(itemDir)) {
    const lang = ref.lang === 'swift' ? 'swift' : 'js';
    const result = i_resolveCaseRef({ root, path: ref.path, method: ref.method, lang });
    if (lang === 'js') {
      if (!result.ok || !result.runnable || !result.caseName) {
        throw new Error(`无法运行关联用例 ${ref.path} / ${ref.method}：${result.error || '不是具名 Node 测试'}`);
      }
      const filename = path.resolve(root, ref.path);
      if (!fs.realpathSync(filename).startsWith(fs.realpathSync(root) + path.sep)) throw new Error(`关联用例越出项目根：${ref.path}`);
      if (/\.ts$/i.test(ref.path)) {
        if (!tsRunner) {
          tsRunner = i_tsTestRunnerOf(root, { tsTestCommand });
          if (!tsRunner.available) throw new Error(`无法运行关联用例 ${ref.path} / ${ref.method}：${tsRunner.error}。受影响文件：${ref.path}`);
        }
        if (!tsFiles.has(ref.path)) tsFiles.set(ref.path, new Set());
        tsFiles.get(ref.path).add(result.caseName);
      } else {
        if (!files.has(ref.path)) files.set(ref.path, new Set());
        files.get(ref.path).add(result.caseName);
      }
    } else {
      if (!result.ok) throw new Error(`无法运行关联用例 ${ref.path} / ${ref.method}：${result.error}`);
      const target = i_swiftTestTargetOf(ref.path, { root, testDirs, swiftTargets });
      const key = target || ref.path;
      // BUG-20261221-011：链跟方法走（chains：方法名 → 包裹类型链，null = 推导不出按既有形态
      // 退化）——同目标不同链的同名方法实参互不污染。
      // BUG-20261222-012：登记路径同样跟方法走（paths：方法名 → 登记路径）——零匹配确认查
      // 展示名时按该方法自己的登记文件取，同目标多文件登记不再错拿分组首条路径。
      if (!swift.has(key)) swift.set(key, { file: ref.path, target, chains: new Map(), paths: new Map() });
      const group = swift.get(key);
      group.chains.set(ref.method, i_swiftChainOf(root, ref.path, ref.method));
      group.paths.set(ref.method, ref.path);
    }
  }
  return { files, tsFiles, tsRunner, jsRunner, swift, size: files.size + tsFiles.size + swift.size };
}

// 私有（BUG-20261225-011）：Xcode 混合工程的省略 target 指引——过滤实参无 target 头（推导出的
// 实参必带「目标.」头，推导不出时实参为省略 target 的「类型/方法」或仅方法名，均不含点号）
// 且受检根下存在 Xcode 工程文件（i_hasXcodeProjectAt 判定）时返回指引文本：登记路径未被
// 包清单（Package.swift）声明或任务设置覆盖，看板未推导出该路径的测试 target（Xcode 混合工程
// 不按缺省目录名产出），已按省略 target 的「类型/方法」形态传给 atb-lintest。文案写「包清单」
// 不写清单文件名本名——栈清单文件名字面量在 stack-support 以外被 no-stack-detection 规则拦截。
// 实参带 target 头（推导出目标）或非 Xcode 工程返回空串（零匹配另有原因，不误导）。
function f_omitTargetHintOf(root, filterArg) {
  const filter = String(filterArg ?? '').trim();
  if (!root || !filter || filter.includes('.')) return '';
  if (!i_hasXcodeProjectAt(root)) return '';
  return '登记路径未被包清单声明或任务设置覆盖，看板未推导出该路径的测试 target（Xcode 混合工程不按缺省目录名产出），已按省略 target 的「类型/方法」形态传给 atb-lintest';
}

// 私有：swift 范围执行空匹配的失败结论条目（REQ-20261215-002 SPEC-02-3）：退出码 0 但输出里没有
// 登记方法的执行记录时不得按退出码放行——补记一条失败结论（随命令账本落盘），原因点名登记方法
// 与本次实际执行的命令（REQ-20261216-012：命令按受检目录模式路由，账本如实记录所用形态）；
// BUG-20261225-011：Xcode 混合工程上 target 推导不出（实参省略 target）时诊断如实说明
// 未推导出、已按省略 target 形态传给 atb-lintest。
function f_zeroMatchEntry(logDir, step, root, revision, expr, missing, ran, args) {
  const commandText = i_swiftLabel(args);
  const hint = f_omitTargetHintOf(root, expr);
  const entry = {
    step, at: new Date().toISOString(), root, revision,
    command: 'swift', args: [...args],
    exitCode: 1, stdout: '',
    stderr: `${commandText} 零匹配：登记方法 ${missing.join('、')} 未在输出中确认执行（命令退出码 ${ran.exitCode}）；请核对测试目标与方法名登记${hint ? `；${hint}` : ''}`,
    error: null,
  };
  fs.mkdirSync(logDir, { recursive: true });
  i_writeJsonAtomic(path.join(logDir, `${String(fs.readdirSync(logDir).length + 1).padStart(4, '0')}.json`), entry);
  return entry;
}

// 私有：swift 范围执行输出的空匹配判定（REQ-20261215-002 SPEC-02-3，同步 / 异步两体共用）：
// 退出码 0 但输出里没有登记方法的执行记录时返回失败结论条目（不按退出码放行），否则返回 null。
// methods 为本条命令承载的登记方法（BUG-20261215-015 起每条命令对应一个方法）；args 为本次
// 实际执行的实参（REQ-20261216-012 起按模式路由，结论与账本记录所用命令形态）；mode 供 V2
// 插件范围执行的已执行证据口径（i_swiftRangeExecuted：无方法级记录时认正数轮次汇总）；
// file 为承载方法自己的登记文件（BUG-20261222-012 起调用方按方法取登记路径传入，展示名查
// 不到时回退按方法名确认）。entry 为带完整原文的命令条目（BUG-20261223-005：经 judge 回调传入，
// 截断前判定——执行记录落在 12,000 字符之后不再是零匹配）。
function f_swiftZeroMatch(logDir, step, root, revision, methods, expr, entry, args, mode, file) {
  const missing = methods.filter((method) => !i_swiftRangeExecuted(`${entry.stdout}\n${entry.stderr}`, method, mode, i_swiftDisplayNameOf(root, file, method)));
  return entry.exitCode === 0 && missing.length ? f_zeroMatchEntry(logDir, step, root, revision, expr, missing, entry, args) : null;
}

// 内部（REQ-20261224-005 SPEC-02）：登记标识（点号形态「目标.类型链/方法」）与结构化结果记录标识
//（斜杠规范形态「目标/类型链/方法」）的等价形态映射键——首个点号 ↔ 斜杠，两侧同键比对，不因形态
// 差异判歧义或缺失（无点号的退化实参原样作键）。
function f_swiftIdKeyOf(id) {
  const text = String(id ?? '');
  const at = text.indexOf('.');
  return at < 0 ? text : `${text.slice(0, at)}/${text.slice(at + 1)}`;
}

// 私有：从命令实参里提取全部 --filter 值（批量调用承载多个登记标识，逐方法调用恰一个）。
function f_swiftFilterValuesOf(args) {
  const values = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--filter' && i + 1 < args.length) values.push(String(args[i + 1]));
  }
  return values;
}

// 私有（REQ-20261224-005 SPEC-01）：合回验证 Swift 登记方法的批量调用展开清单——跨目标按登记顺序
// 稳定展开「方法 → 过滤实参」（i_swiftFilterArg 口径不变，不同测试目标的同名方法不合并混淆），
// 同一标识重复登记时稳定去重、保留其登记记录（group / method 供回退路径取展示名的登记文件）。
function f_swiftBatchTargetsOf(cases) {
  const targets = [];
  for (const group of cases.swift.values()) {
    for (const [method, chain] of group.chains) {
      const filter = i_swiftFilterArg(group.target, method, chain);
      if (!targets.some((item) => item.filter === filter)) targets.push({ filter, method, group });
    }
  }
  return targets;
}

// 私有（REQ-20261224-005 SPEC-01；BUG-20261225-001 起结果文件实参用插件真实支持的 --result-json）：
// V2 批量调用实参——插件入口 + 全部登记标识的 --filter 实参（每个登记标识一个实参、互不合并）+
// 本次调用的独立结果文件实参（结果文件保存在该次验证的运行记录目录内，与命令账本同源留痕；命名
// 避开账本 NNNN.json 形态）。
function f_swiftBatchArgsOf(targets, resultPath) {
  const args = ['package', '--disable-sandbox', 'atb-lintest'];
  for (const item of targets) args.push('--filter', item.filter);
  args.push('--result-json', resultPath);
  return args;
}

// 私有（REQ-20261224-005 SPEC-02；BUG-20261225-001 起按 atb-lintest 真实协议解析）：读一次批量调用
// 的结构化结果文件——插件实际写出对象形态（schema atb-lintest-filter-result/1，顶层 { schema,
// outcome, requested, tasks, counts, cases }；cases 每条 { identifier（原始实参形态，如
// 目标.类型链/方法）, resolved（斜杠规范形态 目标/类型链/方法）, task, engine, destination,
// framework, status, displayName, failure }，status 词形 passed / failed / skipped / not-executed /
// not-found，上游 Plugins/ATBLintest/FilterResultReport.swift），并按等价形态逐登记标识核对
//（沿用 f_swiftIdKeyOf 首点号 ↔ 斜杠映射：identifier 与 resolved 任一形态可对应）。
// 返回 { state, perFilter }：state 取 'ok' / 'missing'（文件未写出）/ 'unparsable'（非 JSON、解析
// 失败或不是含 cases 数组的对象形态——数组、无 cases 都算损坏）/ 'mismatch'（cases 含登记标识之外
// 的记录或无法定位标识的记录，返回与请求不符）；perFilter 为 Map<登记标识, 'pass' | 'failed' |
// 'missing' | 'unexecuted' | 'ambiguous'>：记录唯一且 status === 'passed' → 通过；failed → 断言
// 失败；skipped / not-executed / not-found 与其他词形 → 未执行；无记录 → missing；多条 → ambiguous。
// schema 字段仅作留痕参考、不做硬校验（插件升级 schema 版本时不误判损坏）。state 非 'ok' 时各登记
// 标识一律无可信通过证据（SPEC-02：缺失、损坏或与请求不符不给逐方法放行）。
function f_swiftStructuredCheck(resultPath, filters) {
  const noEvidence = new Map(filters.map((filter) => [filter, 'missing']));
  let text;
  try { text = fs.readFileSync(resultPath, 'utf8'); } catch { return { state: 'missing', perFilter: noEvidence }; }
  let report;
  try { report = JSON.parse(text); } catch { return { state: 'unparsable', perFilter: noEvidence }; }
  if (!report || typeof report !== 'object' || Array.isArray(report) || !Array.isArray(report.cases)) {
    return { state: 'unparsable', perFilter: noEvidence };
  }
  const byKey = new Map();
  let unmatched = 0;
  for (const record of report.cases) {
    const idOf = (value) => (value != null && value !== '' ? f_swiftIdKeyOf(value) : null);
    const key = record && typeof record === 'object' ? (idOf(record.identifier) ?? idOf(record.resolved)) : null;
    if (!key) { unmatched += 1; continue; }
    byKey.set(key, [...(byKey.get(key) ?? []), record]);
  }
  const perFilter = new Map();
  for (const filter of filters) {
    const hits = byKey.get(f_swiftIdKeyOf(filter)) ?? [];
    if (hits.length > 1) perFilter.set(filter, 'ambiguous');
    else if (hits.length === 0) perFilter.set(filter, 'missing');
    else {
      const status = String(hits[0].status ?? '');
      perFilter.set(filter, status === 'passed' ? 'pass' : status === 'failed' ? 'failed' : 'unexecuted');
    }
  }
  const requested = new Set(filters.map(f_swiftIdKeyOf));
  const extras = unmatched + [...byKey.keys()].filter((key) => !requested.has(key)).length;
  return { state: extras > 0 ? 'mismatch' : 'ok', perFilter };
}

// 私有（REQ-20261224-005 SPEC-03）：批量调用的输出呈既有「插件能力缺失」形态（点名拒绝批量筛选或
// 结构化结果参数，如 Unknown option / unexpected argument）→ 判定旧版本能力不足，回退既有逐方法
// 路径。识别口径与 i_swiftRangeVerdict 的 capability 分类一致；实际用例失败、编译失败、零匹配与
// 结果文件缺失、损坏均不命中本形态，不回退、不自动重跑（SPEC-03 口径）。
function f_swiftBatchRejectedOf(text) {
  return /unknown option|unexpected argument|unrecognized|unsupported|does not support/i.test(text)
    || (/--filter/.test(text) && /\berror\b|不支持|无法|invalid|reject/i.test(text));
}

// 私有（REQ-20261224-005 SPEC-01/02/03）：一次批量调用的证据判定——先判旧插件回退（SPEC-03），
// 再按结构化结果逐登记标识核对（SPEC-02：每条登记方法有唯一对应记录且为通过才算通过；记录为失败
// 给断言失败结论、缺失 / 未执行 / 歧义逐方法点名；结果文件缺失、损坏或与请求不符时无可信证据，
// 输出同时无用例记录按既有零匹配词形归类、有记录按未执行归类，与真正的执行失败分别留痕；非零
// 退出的既有五类分类优先，不解释成版本不兼容）。entry 为截断前的完整命令条目（judge 口径）。
// 返回 { fallback, conclusionText }：fallback = 输出呈能力缺失形态需回退逐方法；conclusionText 为
// null = 结构化结果齐全且全部唯一通过（放行，不补记零匹配）；否则为该次调用的失败结论文本。
function f_swiftBatchVerdictOf(entry, filters, resultPath) {
  const text = `${entry.stdout}\n${entry.stderr}`;
  if (f_swiftBatchRejectedOf(text)) return { fallback: true, conclusionText: null };
  const original = [entry.error, entry.stderr.trim(), entry.stdout.trim()].find(Boolean);
  const tail = original ? `：${String(original).slice(-400)}` : '';
  const exitText = `命令 ${i_swiftLabel(entry.args)} 退出码 ${entry.exitCode ?? '无'}`;
  const methods = filters.map((filter) => filter.split('/').pop().split('.').pop());
  const fiveClassOf = () => {
    const verdict = i_swiftRangeVerdict(text, { methods, commandText: i_swiftLabel(entry.args) });
    return `${verdict.label}（${verdict.detail}；${exitText}）${tail}`;
  };
  const check = f_swiftStructuredCheck(resultPath, filters);
  if (check.state !== 'ok') {
    // 非零退出且无能力缺失形态：既有五类分类优先（编译失败 / 断言失败词形保持，不解释成版本不兼容）。
    if (entry.exitCode !== 0) return { fallback: false, conclusionText: fiveClassOf() };
    const word = i_swiftHasCaseRecords(text) ? '未执行' : '零匹配';
    const stateText = check.state === 'missing' ? '缺失（未写出）' : check.state === 'unparsable' ? '损坏（不可解析 / 形态不符）' : '与请求不符';
    return { fallback: false, conclusionText: `${word}（结构化结果${stateText}：${resultPath}）；登记方法 ${filters.join('、')} 未执行，无可信通过证据；${exitText}${tail}` };
  }
  const failed = filters.filter((filter) => check.perFilter.get(filter) === 'failed');
  if (failed.length) {
    return { fallback: false, conclusionText: `断言失败（用例 ${failed.join('、')} 已执行且断言/测试失败（结构化结果）；${exitText}）${tail}` };
  }
  const problem = filters.filter((filter) => check.perFilter.get(filter) !== 'pass');
  if (problem.length) {
    const detail = problem.map((filter) => {
      const status = check.perFilter.get(filter);
      if (status === 'ambiguous') return `${filter}（结构化结果有多条对应记录，标识歧义）`;
      if (status === 'unexecuted') return `${filter}（结构化结果记录为未执行）`;
      return `${filter}（无对应记录，未执行）`;
    }).join('、');
    // BUG-20261225-011：批量调用里 target 推导不出的登记标识（实参省略 target）在 Xcode 混合工程
    // 上附省略 target 说明，与逐方法零匹配诊断同一口径。
    const hint = f_omitTargetHintOf(entry.root, filters.find((filter) => !String(filter ?? '').includes('.')));
    return { fallback: false, conclusionText: `零匹配：登记方法 ${detail}；${exitText}；请核对测试目标与方法名登记${hint ? `；${hint}` : ''}` };
  }
  if (entry.exitCode !== 0) return { fallback: false, conclusionText: fiveClassOf() };
  return { fallback: false, conclusionText: null };
}

// 私有（REQ-20261224-005 SPEC-02）：批量调用补记的失败结论条目——沿用 f_zeroMatchEntry 的账本形态
//（随命令账本落盘、点名方法与所用命令），synthetic 标记供结论分类直接取用结论文本；通过方法保留
// 通过证据（结果文件与原条目不动），只补缺失 / 失败方法的结论。
function f_swiftBatchConclusionEntry(logDir, entry, conclusionText) {
  const record = {
    step: entry.step, at: new Date().toISOString(), root: entry.root, revision: entry.revision,
    command: 'swift', args: [...entry.args], exitCode: 1, stdout: '', stderr: conclusionText, error: null,
    synthetic: true,
  };
  fs.mkdirSync(logDir, { recursive: true });
  i_writeJsonAtomic(path.join(logDir, `${String(fs.readdirSync(logDir).length + 1).padStart(4, '0')}.json`), record);
  return record;
}

// 私有（REQ-20261224-005 SPEC-03）：批量调用被旧插件拒绝时的回退留痕条目——只随该次验证记录留痕
//（回退原因与被拒调用摘录），不写命令账本：被拒调用原文已由原条目随账本留痕，本条目退出码 0 不
// 影响阶段结论（回退路径的逐方法证据照常核对）。
function f_swiftBatchFallbackNote(entry) {
  const excerpt = String(entry.stderr || entry.stdout || '').trim().slice(-200);
  return {
    step: entry.step, at: new Date().toISOString(), root: entry.root, revision: entry.revision,
    command: 'swift', args: [...entry.args], exitCode: 0, stdout: '',
    stderr: `插件拒绝批量筛选参数（旧版本能力不足），回退逐方法路径执行登记方法；被拒调用随命令账本留痕（退出码 ${entry.exitCode ?? '无'}${excerpt ? `：${excerpt}` : ''}）`,
    error: null,
  };
}

// 私有（REQ-20261224-005）：批量调用完整条目的处置计划（judge 回调用，截断前判定）——输出呈能力
// 缺失形态回退逐方法（带报告留痕条目）；结构化结果逐方法核对不过且命令退出码 0 时补记失败结论
// 条目（随账本落盘，阶段因此失败）；退出码非 0 时原条目自身承载失败（结论在归类处按完整原文与
// 结构化结果给出）。
function f_swiftBatchPlanOf(logDir, entry, targets, resultPath) {
  const outcome = f_swiftBatchVerdictOf(entry, targets.map((item) => item.filter), resultPath);
  if (outcome.fallback) return { fallback: true, note: f_swiftBatchFallbackNote(entry), conclusion: null };
  const conclusion = entry.exitCode === 0 && outcome.conclusionText ? f_swiftBatchConclusionEntry(logDir, entry, outcome.conclusionText) : null;
  return { fallback: false, note: null, conclusion };
}

// 私有：只读 Git 查询（不抢锁），返回退出码与输出。
function f_gitQuery(root, args) {
  const result = child.spawnSync('git', ['--no-optional-locks', ...args], { cwd: root, encoding: 'utf8', timeout: GIT_TIMEOUT_MS });
  return { status: result.status, stdout: String(result.stdout || ''), error: String(result.stderr || result.error?.message || '').trim() };
}

// 私有：某个提交里有没有这个文件（内容不读出，只看查得到查不到）。
function f_fileAt(root, rev, rel) {
  return f_gitQuery(root, ['show', `${rev}:${rel}`]).status === 0;
}

// 私有：目标分支历史里每笔提交改过的路径，新到旧。合并提交不列路径（与 git log 默认一致）。
function f_changedPathsByCommit(root, targetTip) {
  const log = f_gitQuery(root, ['log', '--format=%H', '--name-only', '--no-renames', targetTip]);
  if (log.status !== 0) throw new Error(`读不到目标分支的提交历史：${log.error}`);
  const records = [];
  for (const line of log.stdout.split('\n')) {
    if (!line.trim()) continue;
    if (/^[0-9a-f]{40}$/.test(line)) records.push({ commit: line, paths: [] });
    else if (records.length) records.at(-1).paths.push(line);
  }
  return records;
}

// 内部：合回前与合回后复验共用的判定（BUG-20261129-003）——登记用例所在文件在工作区里找不到、
// 目标分支最新提交上也没有，并且目标分支历史里有一笔提交删掉了它，才算「被目标分支删除」，
// 按登记顺序列出每条的文件、方法和删除提交。文件还在目标分支上（本单自己删的）、路径写错、
// 方法改名都不在这里，照旧走原有报错。只有文件确实缺失时才查 Git 历史。
export function i_deletedCaseFiles(root, itemDir, targetTip) {
  const refs = f_caseRefs(itemDir);
  const missing = refs.filter(ref => !fs.existsSync(path.join(root, ref.path)));
  if (!missing.length) return [];
  const candidates = missing.filter(ref => !f_fileAt(root, targetTip, ref.path));
  if (!candidates.length) return [];
  const history = f_changedPathsByCommit(root, targetTip);
  const deleted = new Map();
  for (const ref of candidates) {
    const record = history.find(({ commit, paths }) => paths.includes(ref.path) && !f_fileAt(root, commit, ref.path) && f_fileAt(root, `${commit}^`, ref.path));
    if (record) deleted.set(ref.path, record.commit);
  }
  return refs.filter(ref => deleted.has(ref.path)).map(ref => ({ path: ref.path, method: ref.method, commit: deleted.get(ref.path) }));
}

// 内部：上面判定命中时的原因文案。不限长度时逐条列全；给了上限时先保证指引放得下，
// 列得下的逐条列出，其余写明「另 N 条」。
export function i_deletedCaseFilesReason(itemId, target, deleted, limit = Infinity) {
  const head = `登记用例所在文件已被 ${target} 删除，未合回：`;
  const guide = `请执行 atb return-analysis ${itemId} 修订用例登记`;
  const line = ({ path: rel, method, commit }) => `${rel} / ${method}（提交 ${commit.slice(0, 7)}）`;
  if (limit === Infinity) return head + deleted.map(line).join('；') + `。${guide}`;
  const budget = limit;
  const fits = text => [...text].length <= budget;
  const listed = [];
  let rest = deleted;
  while (rest.length && fits(head + [...listed, line(rest[0])].join('；') + (rest.length > 1 ? `；另 ${rest.length - 1} 条` : '') + `；${guide}`)) {
    listed.push(line(rest[0]));
    rest = rest.slice(1);
  }
  const extra = rest.length - (listed.length ? 0 : 1);
  let first = '';
  if (!listed.length && rest.length) {
    const room = budget - [...head + `…${extra > 0 ? `；另 ${extra} 条` : ''}；${guide}`].length - 1;
    first = [...line(rest[0])].slice(0, Math.max(0, room)).join('') + '…';
  }
  return head + [...listed, first].filter(Boolean).join('；') + (extra > 0 ? `；另 ${extra} 条` : '') + `；${guide}`;
}

// 内部：执行外部命令并记录退出码、目录、输出和被验证的提交。timeoutMs 缺省为验证类命令时限
//（BUG-20261213-004）；依赖安装经调用方传 i_INSTALL_TIMEOUT_MS。超时形态（timedOut：spawnSync
// 超时以 SIGTERM 杀进程并回 error.code = 'ETIMEDOUT'，无正常退出码）与实际时限随返回值带出、
// 供超时结论构造使用；记录文件保持两体一致的基准字段，不随本单扩列。
// BUG-20261223-005：options.judge（可选）在输出截断前以完整原文的条目调用一次——Swift 登记用例
// 的执行证据（✔/✘ 记录）可能落在 12,000 字符之后，证据判定必须用完整原文；账本与返回值仍保持
// 截断上限（验证记录随工作区记录落盘，完整原文只留在命令账本 NNNN.json 里）。判定的补记条目由
// judge 经调用方闭包带回，本函数不改返回结构。
export function i_closeoutCommand(logDir, step, root, revision, command, args, { timeoutMs = VERIFY_TIMEOUT_MS, judge = null } = {}) {
  const at = new Date().toISOString();
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  // BUG-20261217-026：ATB_DIR 会让被测 CLI 把板根无条件指到它指向的真实看板目录，验证子进程
  //（内存夹具世界里的条目与账本）因此不可见而误报失败——与 NODE_TEST_CONTEXT 同处清理，不往下传。
  delete env.ATB_DIR;
  const result = child.spawnSync(command, args, { cwd: root, encoding: 'utf8', env, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 });
  const entry = {
    step, at, root, revision, command, args,
    exitCode: result.status, stdout: result.stdout || '', stderr: result.stderr || '',
    error: result.error?.message || result.signal || null,
  };
  fs.mkdirSync(logDir, { recursive: true });
  i_writeJsonAtomic(path.join(logDir, `${String(fs.readdirSync(logDir).length + 1).padStart(4, '0')}.json`), entry);
  if (judge) judge(entry);
  const timedOut = result.status === null && result.error?.code === 'ETIMEDOUT';
  return { ...entry, timedOut, timeoutMs, stdout: entry.stdout.slice(0, 12_000), stderr: entry.stderr.slice(0, 12_000) };
}

// 私有：将测试名按字面量传给 Node，避免重复名称以外的匹配。
function f_escapePattern(name) {
  return name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 内部（BUG-20261219-016）：收口 lint 步骤经语言路由栈对象取用——i_stackOf 取 js 栈实例后调
// lint 方法拿可执行步骤（`npm run lint` 形态），与定时任务静态检查段同一口径；清单没有 lint
// 脚本时 lint 方法返回 unavailable，返回 null，调用方沿用「清单有 lint 脚本才跑」的判断。
// REQ-20261220-004 起包内导出：合回内核在 SPEC-06 下按目标分支声明推导收口 lint 是否存在
//（工作区删掉 lint 脚本不能让收口静态检查整段消失），复用同一推导。
export function i_closeoutLintStepOf(root) {
  const stack = i_stackOf('js')?.['lintest-info'] ?? null;
  const step = stack && typeof stack.lint === 'function' ? stack.lint({ root }) : null;
  return step && !step.unavailable ? step : null;
}

// 内部：运行合回前的项目 lint，以及各指定文件里已登记的关联用例（Node 用例按 JS 栈推导的
// 运行器执行（BUG-20261218-011：项目口径声明加载器时前置同一加载器，否则裸 node --test）、
// TypeScript 用例按收集时推导的运行器执行（REQ-20261216-009，与单条运行同一命令形态：
// 加载器实参 + --test --test-name-pattern，项目根执行）、Swift 用例按受检工作区模式路由：
// REQ-20261224-005 起已接入 atb-lintest（V2）的项目把同一验证阶段的全部登记方法合并为一次插件
// 批量调用（每个登记标识一个 --filter 实参、互不合并 + --result-json 独立结果文件落在
// 本次验证的运行记录目录），按结构化结果逐方法核对证据，输出呈插件能力缺失形态时回退既有逐方法
// 路径（SPEC-01 / SPEC-02 / SPEC-03；BUG-20261225-001 起实参与结果消费按插件真实契约）；V1 形态
//（非 SwiftPM 或未接入插件）保持逐方法既有形态。
// withLint：合回后复验默认不跑 lint；人工选定当前 dev 版本重新复验时传 true，与关联用例一起重跑
//（BUG-20261129-008）。Swift 目标名、包裹类型链与过滤实参在 i_closeoutCases 收集时已定
//（BUG-20261215-015；链 BUG-20261221-011）：字面量实参（顶层用例「目标.方法」、类型内用例
//「目标.类型链/方法」）；逐方法路径退出码 0 但输出无该方法执行记录仍判零匹配失败（口径不变）。
// 命令形态按 root 的 Package.swift 判定模式：V1 swift test --filter、V2 swift package
// --disable-sandbox atb-lintest；非 SwiftPM 目录沿 V1 形态。
// TS 运行器同样在收集时已定（tsRunner）：推导不可用的登记 .ts 用例在收集时即失败，不会进入本函数。
export function i_runCloseoutChecks(logDir, step, root, revision, cases, { withLint = false, lintStep: lintStepOverride } = {}) {
  const results = [];
  // BUG-20261219-016：lint 命令取自栈对象 lint 方法（f_closeoutLintStepOf），不再写死 npm run lint。
  // REQ-20261220-004 SPEC-06：合回内核可显式传入 lintStep（按目标分支声明推导，含工作区删脚本
  // 时回退 `npm run lint` 的规范形态）；显式传 null = 本轮无 lint（与推导为 null 同义），缺省沿
  // 用按受检工作区清单推导的既有口径。
  const lintStep = lintStepOverride === undefined ? i_closeoutLintStepOf(root) : lintStepOverride;
  if ((step === '合回前验证' || withLint) && lintStep) {
    const lint = i_closeoutCommand(logDir, step, root, revision, lintStep.command, lintStep.args);
    results.push(lint);
    if (lint.exitCode !== 0) return results;
  }
  const swift = i_swiftModeOf(root);
  const swiftMode = swift.swiftpm ? swift.mode : 'v1';
  // BUG-20261218-011：files 组运行器取收集时推导的 jsRunner（收集链路外直调时按项目清单现场推导），
  // 不再固定裸 node --test。
  const jsRunner = cases.jsRunner ?? i_jsTestRunnerOf(root);
  let batchSeq = 0; // REQ-20261224-005：本次验证运行内的批量调用次序（结果文件命名序号）
  for (const [file, names] of cases.files) {
    const pattern = `^(?:${[...names].map(f_escapePattern).join('|')})$`;
    results.push(i_closeoutCommand(logDir, step, root, revision, jsRunner.command, [...jsRunner.args, '--test-name-pattern', pattern, file]));
  }
  for (const [file, names] of cases.tsFiles ?? []) {
    const pattern = `^(?:${[...names].map(f_escapePattern).join('|')})$`;
    const runner = cases.tsRunner;
    results.push(i_closeoutCommand(logDir, step, root, revision, runner.command, [...runner.args, '--test', '--test-name-pattern', pattern, file]));
  }
  const batchTargets = f_swiftBatchTargetsOf(cases);
  if (swiftMode === 'v2' && batchTargets.length) {
    // REQ-20261224-005 SPEC-01 / SPEC-04：同一验证阶段、同受检目录与提交的全部登记方法合并为一次
    // 批量调用，结果文件按本次调用次序独立命名（结果文件先于账本条目落盘会让账本序号跳号，属
    // 留痕噪声不影响唯一性）。
    batchSeq += 1;
    const resultPath = path.join(logDir, `swift-filter-result-${batchSeq}.json`);
    fs.mkdirSync(logDir, { recursive: true });
    const args = f_swiftBatchArgsOf(batchTargets, resultPath);
    let plan = null;
    const entry = i_closeoutCommand(logDir, step, root, revision, 'swift', args, {
      // BUG-20261223-005 沿用：判定经 judge 回调在输出截断前用完整原文进行。
      judge: (full) => { plan = f_swiftBatchPlanOf(logDir, full, batchTargets, resultPath); },
    });
    if (plan.fallback) {
      // SPEC-03：旧插件明确拒绝批量 / 结构化参数 → 回退既有逐方法路径（被拒调用已随账本留痕，
      // 回退原因随该次验证记录注明）；回退路径里的真实失败照常阻断。
      results.push(plan.note);
      for (const item of batchTargets) {
        const perArgs = i_swiftRangeArgsOf(swiftMode, item.filter);
        let zeroMatch = null;
        const perEntry = i_closeoutCommand(logDir, step, root, revision, 'swift', perArgs, {
          judge: (full) => {
            // BUG-20261222-012：展示名按本方法自己的登记文件查（每条命令只承载一个方法）。
            zeroMatch = f_swiftZeroMatch(logDir, step, root, revision, [item.method], item.filter, full, perArgs, swiftMode, item.group.paths.get(item.method));
          },
        });
        results.push(perEntry);
        if (zeroMatch) results.push(zeroMatch);
      }
    } else {
      // SPEC-02：按结构化结果逐方法核对——全部唯一通过即放行（终端无逐条通过行也按结构化结果
      // 确认，不补记零匹配）；核对不过且命令退出码 0 时补记逐方法点名结论条目。
      results.push(entry);
      if (plan.conclusion) results.push(plan.conclusion);
    }
  } else {
    for (const group of cases.swift.values()) {
      for (const [method, chain] of group.chains) {
        const filter = i_swiftFilterArg(group.target, method, chain);
        const args = i_swiftRangeArgsOf(swiftMode, filter);
        // BUG-20261223-005：零匹配判定经 judge 回调在输出截断前用完整原文进行（执行记录可能落在
        // 12,000 字符之后）；补记条目经闭包带回后随结果返回，账本与返回值仍保持截断上限。
        let zeroMatch = null;
        const entry = i_closeoutCommand(logDir, step, root, revision, 'swift', args, {
          judge: (full) => {
            // BUG-20261222-012：展示名按本方法自己的登记文件查（每条命令只承载一个方法），不再用分组首条路径。
            zeroMatch = f_swiftZeroMatch(logDir, step, root, revision, [method], filter, full, args, swiftMode, group.paths.get(method));
          },
        });
        results.push(entry);
        if (zeroMatch) results.push(zeroMatch);
      }
    }
  }
  return results;
}

// 内部：i_closeoutCommand 的异步版本（BUG-20261202-007）——用 spawn 在后台跑外部命令，期间事件
// 循环不被阻塞，看板服务照常处理其它请求。记录文件与返回值口径与同步版一致：同一批字段写入
// <logDir>/NNNN.json，stdout / stderr 截断后随结果返回。时限缺省与同步版同源（BUG-20261213-004）；
// spawn 超时不发 error 事件，以 SIGTERM 关闭、无正常退出码，timedOut（随返回值，不落记录文件）
// 标记同一超时形态，供超时结论构造使用。judge 回调（BUG-20261223-005）与同步版同一口径：在截断前
// 以完整原文条目调用一次，供 Swift 证据判定使用。
function f_closeoutCommandAsync(logDir, step, root, revision, command, args, { timeoutMs = VERIFY_TIMEOUT_MS, judge = null } = {}) {
  return new Promise((resolve) => {
    const at = new Date().toISOString();
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    delete env.ATB_DIR; // BUG-20261217-026：同 i_closeoutCommand，不把板根覆盖传给验证子进程
    const proc = child.spawn(command, args, { cwd: root, env, timeout: timeoutMs });
    const out = [];
    const errOut = [];
    let error = null;
    let exitCode = null;
    let signal = null;
    proc.stdout?.on('data', (chunk) => out.push(Buffer.from(chunk)));
    proc.stderr?.on('data', (chunk) => errOut.push(Buffer.from(chunk)));
    proc.on('error', (e) => { error = e?.message || String(e); });
    proc.on('close', (code, sig) => {
      exitCode = code;
      signal = sig;
      const entry = {
        step, at, root, revision, command, args,
        exitCode, stdout: Buffer.concat(out).toString('utf8'), stderr: Buffer.concat(errOut).toString('utf8'),
        error: error || signal || null,
      };
      fs.mkdirSync(logDir, { recursive: true });
      i_writeJsonAtomic(path.join(logDir, `${String(fs.readdirSync(logDir).length + 1).padStart(4, '0')}.json`), entry);
      if (judge) judge(entry);
      resolve({ ...entry, timedOut: exitCode === null && signal !== null, timeoutMs, stdout: entry.stdout.slice(0, 12_000), stderr: entry.stderr.slice(0, 12_000) });
    });
  });
}

// 内部：i_runCloseoutChecks 的异步版本（BUG-20261202-007）——命令改走 spawn 后台执行，阶段经
// onStage 上报（'lint' / 'test'，进度落任务账本供页面轮询）；判定顺序与记录口径与同步版一致
//（含 Swift 用例按受检工作区模式路由：REQ-20261224-005 起 V2 登记方法合并为一次批量调用并按
// 结构化结果逐方法核对、输出呈能力缺失形态回退逐方法，V1 保持逐方法既有形态；过滤实参逐方法
// 字面量，BUG-20261215-015）。
export async function i_runCloseoutChecksAsync(logDir, step, root, revision, cases, { withLint = false, onStage, lintStep: lintStepOverride } = {}) {
  const results = [];
  // BUG-20261219-016：lint 命令取自栈对象 lint 方法（f_closeoutLintStepOf），不再写死 npm run lint。
  // REQ-20261220-004 SPEC-06：lintStep 显式传参口径与同步版一致（undefined = 现场推导，null = 无 lint）。
  const lintStep = lintStepOverride === undefined ? i_closeoutLintStepOf(root) : lintStepOverride;
  if ((step === '合回前验证' || withLint) && lintStep) {
    onStage?.('lint');
    const lint = await f_closeoutCommandAsync(logDir, step, root, revision, lintStep.command, lintStep.args);
    results.push(lint);
    if (lint.exitCode !== 0) return results;
  }
  onStage?.('test');
  const swift = i_swiftModeOf(root);
  const swiftMode = swift.swiftpm ? swift.mode : 'v1';
  // BUG-20261218-011：异步体的 files 组与同步体同一运行器口径（取收集时推导的 jsRunner）。
  const jsRunner = cases.jsRunner ?? i_jsTestRunnerOf(root);
  let batchSeq = 0; // REQ-20261224-005：本次验证运行内的批量调用次序（结果文件命名序号）
  for (const [file, names] of cases.files) {
    const pattern = `^(?:${[...names].map(f_escapePattern).join('|')})$`;
    results.push(await f_closeoutCommandAsync(logDir, step, root, revision, jsRunner.command, [...jsRunner.args, '--test-name-pattern', pattern, file]));
  }
  for (const [file, names] of cases.tsFiles ?? []) {
    const pattern = `^(?:${[...names].map(f_escapePattern).join('|')})$`;
    const runner = cases.tsRunner;
    results.push(await f_closeoutCommandAsync(logDir, step, root, revision, runner.command, [...runner.args, '--test', '--test-name-pattern', pattern, file]));
  }
  const batchTargets = f_swiftBatchTargetsOf(cases);
  if (swiftMode === 'v2' && batchTargets.length) {
    // REQ-20261224-005 SPEC-01 / SPEC-04：批量调用与结果文件口径与同步体一致（两体同源维护）。
    batchSeq += 1;
    const resultPath = path.join(logDir, `swift-filter-result-${batchSeq}.json`);
    fs.mkdirSync(logDir, { recursive: true });
    const args = f_swiftBatchArgsOf(batchTargets, resultPath);
    let plan = null;
    const entry = await f_closeoutCommandAsync(logDir, step, root, revision, 'swift', args, {
      judge: (full) => { plan = f_swiftBatchPlanOf(logDir, full, batchTargets, resultPath); },
    });
    if (plan.fallback) {
      // SPEC-03：旧插件明确拒绝批量 / 结构化参数 → 回退既有逐方法路径（口径与同步体一致）。
      results.push(plan.note);
      for (const item of batchTargets) {
        const perArgs = i_swiftRangeArgsOf(swiftMode, item.filter);
        let zeroMatch = null;
        const perEntry = await f_closeoutCommandAsync(logDir, step, root, revision, 'swift', perArgs, {
          judge: (full) => {
            zeroMatch = f_swiftZeroMatch(logDir, step, root, revision, [item.method], item.filter, full, perArgs, swiftMode, item.group.paths.get(item.method));
          },
        });
        results.push(perEntry);
        if (zeroMatch) results.push(zeroMatch);
      }
    } else {
      // SPEC-02：按结构化结果逐方法核对（口径与同步体一致）。
      results.push(entry);
      if (plan.conclusion) results.push(plan.conclusion);
    }
  } else {
    for (const group of cases.swift.values()) {
      for (const [method, chain] of group.chains) {
        const filter = i_swiftFilterArg(group.target, method, chain);
        const args = i_swiftRangeArgsOf(swiftMode, filter);
        // BUG-20261223-005：零匹配判定经 judge 回调在输出截断前用完整原文进行，口径与同步体一致
        //（执行记录可能落在 12,000 字符之后）；补记条目经闭包带回后随结果返回。
        let zeroMatch = null;
        const entry = await f_closeoutCommandAsync(logDir, step, root, revision, 'swift', args, {
          judge: (full) => {
            // BUG-20261222-012：展示名按本方法自己的登记文件查（每条命令只承载一个方法），不再用分组首条路径。
            zeroMatch = f_swiftZeroMatch(logDir, step, root, revision, [method], filter, full, args, swiftMode, group.paths.get(method));
          },
        });
        results.push(entry);
        if (zeroMatch) results.push(zeroMatch);
      }
    }
  }
  return results;
}

// 私有：提取 Node TAP 的失败用例与诊断，不把失败的父套件计作一条用例。
function f_tapFailures(entry) {
  if (entry.command !== 'node' || !entry.args.includes('--test')) return [];
  const failures = [];
  for (const [, indent, name, diagnostics] of entry.stdout.matchAll(/^([ \t]*)not ok \d+ - ([^\r\n]+)((?:\r?\n(?![ \t]*(?:# Subtest:|(?:not )?ok \d+ - ))[^\r\n]*)*)/gm)) {
    const field = key => diagnostics.match(new RegExp(`^${indent}  ${key}: ([^\\r\\n]+)`, 'm'))?.[1];
    if (field('failureType') === "'subtestsFailed'") continue;
    const expected = field('expected');
    const actual = field('actual');
    const error = field('error');
    const detail = expected != null && actual != null
      ? `期望 ${expected}，实际 ${actual}`
      : (/^[|>][-+]?$/u.test(error || '') ? diagnostics.match(/^ {4,}(\S[^\r\n]*)/m)?.[1] : error);
    failures.push({ name, detail });
  }
  return failures;
}

// 私有：先给完整用例名预留空间，再补充能放下的诊断。
function f_caseSummary(failures, limit) {
  const header = `关联用例未通过（${failures.length} 条）：`;
  const names = [];
  for (const { name } of failures) {
    const remaining = failures.length - names.length - 1;
    const suffix = remaining ? `；另 ${remaining} 条` : '';
    if ((header + [...names, name].join('；') + suffix).length > limit) break;
    names.push(name);
  }
  const remaining = failures.length - names.length;
  const suffix = remaining ? `；另 ${remaining} 条` : '';
  if (!names.length) {
    const first = failures[0].name.slice(0, Math.max(0, limit - header.length - suffix.length - 1));
    return `${header}${first}…${suffix}`;
  }
  let summary = header + names.join('；') + suffix;
  for (const { detail } of failures.slice(0, names.length)) {
    if (detail && summary.length + detail.length + 1 <= limit) summary += `；${detail}`;
  }
  return summary;
}

// 私有：时限的口语数值（结论写明等待上限，分钟或秒）。
function f_limitText(ms) {
  return ms % 60_000 === 0 ? `${ms / 60_000} 分钟` : `${ms / 1000} 秒`;
}

// 私有：超时被杀条目的失败结论——点名命令全名、阶段、时限与执行目录（BUG-20261213-004）。
// 同步与异步两条执行面共用同一构造（经 i_closeoutFailure）；非超时形态返回 null。
function f_timeoutVerdict(entry) {
  if (!entry?.timedOut) return null;
  const command = [entry.command, ...entry.args].join(' ');
  return `命令「${command}」在「${entry.step}」阶段超过 ${f_limitText(entry.timeoutMs)} 时限被终止；`
    + `执行目录：${entry.root}；现场已保留，可经 atb run autocommit / atb loop mergeback / 看板确认并继续重试`;
}

// 私有（REQ-20261222-003 SPEC-08）：swift 范围执行条目的五类分类结论——不再只回显退出码与
// 原始输出尾部，按输出形态归类（断言失败 / 编译失败 / 零匹配 / 部分未执行 / 插件能力缺失），
// 诊断点名请求的用例标识与所用命令，原始输出尾部保留可定位。方法标识从 --filter 实参取末段
// （「目标.类型链/方法」的最后一节）；零匹配补记条目（f_zeroMatchEntry）同样按此归类，口径一致。
// REQ-20261224-005：批量调用条目的失败结论改按结构化结果逐方法核对（SPEC-02，f_swiftBatchVerdictOf：
// 失败 / 缺失 / 歧义逐方法点名，文件不可用且非零退出时既有五类分类优先）；批量补记的结论条目
//（synthetic）直接取其结论文本。
// BUG-20261224-007 合并 REQ-20261224-005：收口摘要里逐方法条目改走 f_swiftCloseoutGroups 聚合
// 分组，本函数在收口摘要处只服务批量调用相关条目（原条目 / 补记结论）的结构化结论。
// BUG-20261225-001：批量条目识别随结果文件实参更名改为 --result-json（--filter-result-json 已不再
// 发出，漏改会让批量条目的失败结论退化成逐方法聚合分组、点名错误）。
function f_swiftFailureVerdict(entry) {
  const args = Array.isArray(entry.args) ? entry.args : [];
  if (entry.synthetic) return String(entry.stderr || '').trim() || '批量调用结构化结果逐方法核对失败';
  const resultAt = args.indexOf('--result-json');
  const batchFilters = f_swiftFilterValuesOf(args);
  if (resultAt >= 0 && batchFilters.length && String(args[resultAt + 1] ?? '')) {
    const outcome = f_swiftBatchVerdictOf(entry, batchFilters, String(args[resultAt + 1]));
    if (outcome.conclusionText) return outcome.conclusionText;
  }
  const at = args.indexOf('--filter');
  const filterArg = at >= 0 ? String(args[at + 1] ?? '') : '';
  const method = filterArg ? filterArg.split('/').pop().split('.').pop() : '';
  const verdict = i_swiftRangeVerdict(`${entry.stdout}\n${entry.stderr}`, {
    methods: method ? [method] : [],
    commandText: i_swiftLabel(args),
  });
  const original = [entry.error, entry.stderr.trim(), entry.stdout.trim()].find(Boolean);
  return `${verdict.label}（${verdict.detail}；命令 ${i_swiftLabel(args)} 退出码 ${entry.exitCode ?? '无'}）`
    + `${original ? `：${String(original).slice(-400)}` : ''}`;
}

// 私有（BUG-20261224-007；BUG-20261225-001 起批量原条目按 --result-json 实参识别）：批量调用相关
// 条目判定——批量原条目（带 --result-json 实参）与批量补记的结论条目（synthetic）由
// f_swiftFailureVerdict 生成结构化结论（逐方法点名确切标识，通过方法不得误列进失败类别），不并入
// 逐方法聚合分组；被拒批量调用回退留痕条目退出码 0，不会进入失败集合。
function f_swiftBatchEntryOf(entry) {
  return entry.synthetic === true
    || (Array.isArray(entry.args) && entry.args.includes('--result-json'));
}

// 私有（BUG-20261224-007）：swift 收口失败条目的展示分类——五类判定沿用 i_swiftRangeVerdict，
// 零匹配在收口摘要与确认详情里称「筛选零匹配」（与补记原因、EXPECT-01/02 口径一致），其余类别
// 名称不变（构建失败、用例失败等既有分类保留）。
function f_swiftCloseoutLabel(verdict) {
  return verdict.category === 'zero-match' ? '筛选零匹配' : verdict.label;
}

// 私有（BUG-20261225-003）：聚合分组的原始输出尾巴——选取与裁剪沿 f_swiftFailureVerdict 的
// 既有输出尾巴口径（error / stderr / stdout 依次取首个非空，保留末尾 400 字符），供渲染在空间
// 允许时附在分类与标识清单之后，让编译错误标记（ATB-SAMPLE-COMPILE-ERROR）与断言错误详情
//（ATB-SAMPLE-ASSERT-FAIL）可直接从原因定位（REQ-20261215-002 SPEC-02-3 的可定位能力在聚合
// 形态下找回）。筛选零匹配组不带尾巴：其输出里的筛选标识已在标识清单列出，附尾巴会在原因区
// 重复展示同一标识（BUG-20261224-007 详情契约：完整标识只列一次）。
function f_swiftOutputTailOf(entry) {
  const original = [entry.error, entry.stderr.trim(), entry.stdout.trim()].find(Boolean);
  return original ? String(original).slice(-400) : '';
}

// 私有（BUG-20261224-007）：swift 收口失败的聚合分类——同一阶段的全部逐方法 swift 失败记录
//（批量调用相关条目除外，见 f_swiftBatchEntryOf）逐条归类再分组计数，不再只取首条（首条编译
// 失败会遮住后续零匹配，即本单修复的缺陷）。标识从 --filter 实参取完整筛选参数（目标.类型链/
// 方法），不从截断的命令标签反推；同阶段重复标识只计一次。旧插件输出的明确零匹配文本
//（No matching test cases were run）在构建/未知形态前优先按零匹配归类；断言失败 / 部分未执行 /
// 插件能力缺失的既有判定优先级更高，不被该文本改写。各组附首条记录的原始输出尾巴
//（f_swiftOutputTailOf，BUG-20261225-003），筛选零匹配组除外。
function f_swiftCloseoutGroups(entries) {
  const groups = [];
  const byLabel = new Map();
  for (const entry of entries) {
    const args = Array.isArray(entry.args) ? entry.args : [];
    const at = args.indexOf('--filter');
    const filterArg = at >= 0 ? String(args[at + 1] ?? '') : '';
    const method = filterArg ? filterArg.split('/').pop().split('.').pop() : '';
    const output = `${entry.stdout}\n${entry.stderr}`;
    const verdict = i_swiftRangeVerdict(output, {
      methods: method ? [method] : [],
      commandText: i_swiftLabel(args),
    });
    const explicitZeroMatch = /no matching test cases were run/i.test(output)
      && ['build', 'zero-match'].includes(verdict.category);
    const label = explicitZeroMatch ? '筛选零匹配' : f_swiftCloseoutLabel(verdict);
    const identifier = filterArg || i_swiftLabel(args);
    const isZeroMatch = label === '筛选零匹配';
    // BUG-20261225-011：零匹配组在「实参无 target 头 + 根下有 Xcode 工程文件」时带省略 target
    // 说明（取首个命中的指引），其余零匹配组维持不带 detail 的既有形态。
    const xcodeHint = isZeroMatch ? f_omitTargetHintOf(entry.root, filterArg) : '';
    let group = byLabel.get(label);
    if (!group) {
      group = { label, ids: [], seen: new Set(), detail: isZeroMatch ? xcodeHint : verdict.detail, tail: isZeroMatch ? '' : f_swiftOutputTailOf(entry) };
      byLabel.set(label, group);
      groups.push(group);
    } else if (isZeroMatch && !group.detail && xcodeHint) {
      group.detail = xcodeHint;
    }
    if (!group.seen.has(identifier)) {
      group.seen.add(identifier);
      group.ids.push(identifier);
    }
  }
  return groups;
}

// 私有（BUG-20261224-007；BUG-20261225-003 扩展输出尾巴）：聚合分类的摘要渲染——每类「分类
// N 条」先行（受限预览至少显示总数），完整标识逐行列出，分类带原始输出尾巴时（筛选零匹配组
// 除外）再附「附：」尾巴让错误标记可定位。空间优先级：全文（含尾巴）→ 完整标识清单 + 按剩余
// 空间裁剪的尾巴（保留输出末尾，沿 f_swiftFailureVerdict 的既有口径）→ 只保完整标识清单 →
// 计数头并注明完整清单的查看入口（待人工确认详情的原因区读完整原因）→ 截断的计数头。
function f_renderSwiftCloseout(groups, limit) {
  const head = group => `${group.label} ${group.ids.length} 条${group.detail ? `（${group.detail}）` : ''}`;
  const body = group => (group.ids.length ? `${head(group)}：\n${group.ids.join('\n')}` : head(group));
  const full = groups.map(group => (group.tail ? `${body(group)}\n附：${group.tail}` : body(group))).join('\n');
  if ([...full].length <= limit) return full;
  const compact = groups.map(body).join('\n');
  const tailed = f_fitSwiftTails(compact, groups, limit);
  if (tailed) return tailed;
  if ([...compact].length <= limit) return compact;
  const heads = `${groups.map(head).join('；')}\n（完整标识清单见待人工确认详情）`;
  if ([...heads].length <= limit) return heads;
  return [...heads].slice(0, Math.max(0, limit)).join('');
}

// 私有（BUG-20261225-003）：受限空间下在完整标识清单之后按剩余空间附各组的输出尾巴——尾巴
// 保留末尾（沿既有输出尾巴裁剪口径），空间不够的组舍弃尾巴（标识清单是主定位，不因尾巴挤占
// 而缺失）；一个字符都放不下时返回空，由调用方回退到无尾巴形态。
function f_fitSwiftTails(compact, groups, limit) {
  if ([...compact].length > limit) return '';
  let room = limit - [...compact].length;
  const parts = [];
  for (const group of groups) {
    const available = room - 4; // 「\n附：」固定占用 4 字符
    if (!group.tail || available <= 0) continue;
    const tail = [...group.tail].slice(-available).join('');
    parts.push(`\n附：${tail}`);
    room -= 4 + [...tail].length;
  }
  const tailed = compact + parts.join('');
  return [...tailed].length <= limit ? tailed : '';
}

// 内部：短原因优先保留用例，完整原因另附标准错误输出。任何用例红灯都算合回前验证失败。
// REQ-20261222-003 SPEC-08：swift 条目的失败结论按五类分类；BUG-20261224-007 起同一阶段全部
// 逐方法 swift 失败记录聚合分类列出（不再只取首条），批量调用条目与批量补记结论条目
//（REQ-20261224-005）按结构化结论列出，node 条目行为不变。
export function i_closeoutFailure(entries, limit = Infinity) {
  const failed = entries.filter(entry => entry.exitCode !== 0);
  if (!failed.length) return null;
  const failures = failed.flatMap(f_tapFailures);
  if (failures.length) {
    const summary = f_caseSummary(failures, limit);
    const extra = failed.map(entry => entry.stderr.trim()).filter(Boolean).join('\n');
    return limit === Infinity && extra ? `${summary}\n附：${extra}` : summary;
  }
  const timeout = failed.map(f_timeoutVerdict).find(Boolean);
  if (timeout) return timeout;
  const swiftFailed = failed.filter(entry => entry.command === 'swift');
  if (swiftFailed.length) {
    // REQ-20261224-005：批量调用条目与批量补记结论条目走 f_swiftFailureVerdict 的结构化结论
    //（逐方法点名确切标识，通过方法不误列进失败类别）；BUG-20261224-007：其余逐方法条目按
    // 全部失败记录聚合分类（首条编译失败不再遮住后续零匹配）。
    const batchEntries = swiftFailed.filter(f_swiftBatchEntryOf);
    const perMethod = swiftFailed.filter(entry => !f_swiftBatchEntryOf(entry));
    const summary = [
      perMethod.length ? f_renderSwiftCloseout(f_swiftCloseoutGroups(perMethod), limit) : '',
      ...batchEntries.map(f_swiftFailureVerdict),
    ].filter(Boolean).join('\n');
    // 同阶段还有非 Swift 失败（如 Node/TS 用例进程异常退出、无 TAP 失败明细可提取）时原文随后
    // 附上，不因 Swift 聚合丢失；受限预览放不下时省略（完整原因里仍带）。
    const extra = failed.filter(entry => entry.command !== 'swift')
      .map(entry => [entry.error, entry.stderr.trim(), entry.stdout.trim(), `退出码 ${entry.exitCode ?? '无'}`].find(Boolean))
      .filter(Boolean).join('\n');
    return limit === Infinity && extra ? `${summary}\n附：${extra}` : summary;
  }
  const [first] = failed;
  return [first.error, first.stderr.trim(), first.stdout.trim(), `退出码 ${first.exitCode ?? '无'}`].find(Boolean);
}

// 私有：阶段中保留可读结果与 TAP 用例明细；完整输出另外存档。
function f_stage(entries) {
  return entries.map(entry => {
    const detail = [entry.stdout.split('\n').filter(line => /^\s*(?:not )?ok \d+ - /.test(line)).join('\n'), entry.stderr.trim()].filter(Boolean).join('\n');
    return [
      `- ${entry.at} · ${entry.root} · ${entry.revision} · \`${entry.command} ${entry.args.join(' ')}\` · ${entry.exitCode === 0 ? '通过' : '失败'}（退出码 ${entry.exitCode ?? '无'}）`,
      detail ? ['\n````text', detail, '````\n'].join('\n') : '',
    ].filter(Boolean).join('\n');
  }).join('\n');
}

// 内部：原地更新自动验证段，开发自测原文保持可读。
export function i_writeCloseoutReport(itemDir, { before, install, recheck, installRequired, logDir, error, development }) {
  const file = path.join(itemDir, REPORT);
  const current = fs.readFileSync(file, 'utf8');
  const start = current.indexOf(`\n${REPORT_START}\n`);
  const base = (start < 0 ? current : current.slice(0, start)).replace(/^## 总结$/m,
    `## 开发自测\n\n- 工作区：${development.root}\n- 上报时工作区 HEAD：${development.revision}`);
  const installation = install ? f_stage([install]) : (installRequired === false ? '依赖清单和锁文件无变更，无需安装。' : '依赖安装尚未运行。');
  const tests = recheck?.length ? f_stage(recheck) : '关联用例尚未运行。';
  fs.writeFileSync(file, [
    base.trimEnd(), '', REPORT_START, '', BEFORE, '', f_stage(before), '', AFTER, '',
    installation, '', tests, '', ...(error ? [error, ''] : []),
    `完整命令和日志保存在 \`${logDir}\`。`, '',
  ].join('\n'), 'utf8');
}
