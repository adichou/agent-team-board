// REQ-20261107-001 测试覆盖率页签报告生成：运行范围由服务端从条目 test-cases.md 的引用块解析
//（REQ-20261218-006 SPEC-02 起取全部语言——code-ref-js / code-ref-ts / code-ref-swift，按引用
// 文件所属栈分组，逐栈定向运行引用文件，不做全量运行后再按引用筛选；同文件去重）。栈能力
//（覆盖率运行命令、覆盖率表提取、Swift 模式判定与协作）一律经语言路由栈对象取用（SPEC-04 壳
// 与栈分离，不再直接 import 栈目录契约文件）；JS、TS 覆盖率统计范围由栈命令自带排除旗标——
// 排除 node_modules 依赖与测试门面 litenvi-node 自身（报告不统计其他项目／门面代码），项目以
// 真实路径显式引用执行的源码按真实路径归属计入。
// 报告为 Markdown，节序「用例统计 → 覆盖率（末尾原生覆盖率表）→ 标准错误输出」
//（REQ-20261031-001），无标题与元信息列表（条目归属由留痕提交主题承载，运行结果由输出本身
// 呈现）。「用例统计」自 BUG-20261126-001 起按登记口径：只计 test-cases.md 登记引用解析到的
// 具名用例并逐个对号运行结果行（与检视报告「用例总数」同一解析），不再取整份测试文件的 TAP
// 汇总；失效登记引用不计入并注明，节内注明统计口径。多栈条目（SPEC-02 / SPEC-03）把各栈的
// 用例统计与覆盖率表合并进同一份 coverage-report.md（按栈分节，节标题带栈名）；单栈条目的
// 报告结构与现状一致。
// 报告只呈现**本单新增代码行**的覆盖情况（未覆盖行清单 + 汇总行）：本单范围 =
// 每个文件「本单最早触达提交的父提交」到「工作区当前内容」的净新增代码行（见
// f_itemFirstTouch / f_netAddedCodeLines），范围外未覆盖行不显示。写入条目目录
// coverage-report.md（页签按 Markdown 预览渲染），并经系统内部 git 通道留痕提交（仅该文件
// pathspec、只 commit 不 push；多次生成覆盖原文件后再次提交，内容无差异时跳过）。Node 命令
// 退出码非 0 仍生成报告——覆盖率表在输出中；结果不改变条目状态，不替代全量测试与整体验收。
// 「本栈不支持覆盖率」的判定经语言路由做出（SPEC-06）：项目无法识别出已接入栈（项目根没有
// 已接入栈的清单文件），或引用文件所属栈没有可用的覆盖率运行方法（不以
// extractCoverageTable 是否存在判定，避免误伤以覆盖率运行方法声明能力的 Swift 栈）——此时
// 返回不支持结果与原因，不运行覆盖率命令、不写 coverage-report.md、不留痕提交。
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
// 定时器与时钟显式走 lite-timer 门面（REQ-20261212-004）：未 t_mock 时原样转发原生（含 Date），
// 测试冻结时钟后覆盖率命令的看门狗与耗时读取由测试推进。
import { setTimeout, clearTimeout, Date } from 'litenvi-node/lite-timer.mjs';
import path from 'node:path';
import { i_commitCoverageReport } from './git-flow.mjs';
import { i_codeRefJsBlocks, i_resolveCaseRef, i_resolveRegisteredCases } from './case-source.mjs';
// REQ-20261218-006 SPEC-04：语言路由栈对象是栈能力唯一取用通道（REQ-20261218-011 静态路由口径）；
// 引用文件所属栈的识别同样经路由（002 SPEC-07：扩展名分流收敛到 lang-router）。
import { i_getLanguages, i_languageOfFilePath, i_stackOf } from './stack-support/lang-router.mjs';

const DEFAULT_TIMEOUT_MS = 600_000; // 覆盖率运行整个测试文件，超时上限高于单用例（case-run 120s）
const MAX_FILES = 50;
// Swift 覆盖率报告的保存上限（REQ-20261216-012）：覆盖率输出原文与标准错误各自的截断阈值——
// 截断只影响保存与展示，判定在完整输出上完成（与定时任务同口径）。
const COVERAGE_SAVED_MAX_CHARS = 120_000;
const OUTPUT_LIMIT_CHARS = 20_000;

const f_COVERAGE_REPORT_NAME = 'coverage-report.md';

// 语言名 → 报告分节用的栈显示名（路由本身不输出标注文字，映射由调用方持有——与 litenvi-policy
// 的标注口径一致）。
const f_LANGUAGE_LABELS = { js: 'Node.js', ts: 'TypeScript', swift: 'Swift' };

// 从条目用例文档提取围栏引用，返回 { refs }：保序全量引用（含 lang），登记解析与分组用。
// code-ref-js / code-ref-ts / code-ref-swift 都参与（REQ-20261218-006 SPEC-02）；围栏提取统一
// 走 case-source 的 i_codeRefJsBlocks，语言清单取自栈目录静态路由（REQ-20261218-004 SPEC-02）；
// 缺文档或无有效引用时报错（路由层 400）。
function f_coverageRefsFromCasesDoc(itemDir) {
  let filename = null;
  for (const name of ['test-cases.md', 'testcase.md']) {
    const file = path.join(itemDir, name);
    if (fs.existsSync(file)) { filename = file; break; }
  }
  if (!filename) throw new Error('条目缺少 test-cases.md，无法确定覆盖率运行范围');
  const text = fs.readFileSync(filename, 'utf8');
  const refs = [
    // REQ-20261218-004：i_codeRefJsBlocks 按栈语言清单提取全语言围栏（lang 随围栏名返回）；
    // REQ-20261218-006 SPEC-02：覆盖率运行范围取全部语言的引用块，按引用文件所属栈分组定向运行
    ...i_codeRefJsBlocks(text),
  ];
  if (!refs.length) throw new Error('test-cases.md 中没有 code-ref-js / code-ref-ts / code-ref-swift 引用，无法确定覆盖率运行范围');
  return { refs };
}

// 私有：引用文件所属栈（扩展名 / 栈归属，design.md 口径）——识别口径在语言路由
// i_languageOfFilePath（.ts → ts、.swift → swift，其余归 js），与 case-source 的解析分派一致
//（code-ref-js 引用块指向 .ts 文件同样按 TS 栈运行）。
function f_languageOfRef(ref) {
  return i_languageOfFilePath(ref?.path);
}

// 私有：引用按所属栈分组（首次出现序），每组 { lang, refs, files }（files 按文件去重、保序）。
function f_groupRefsByLanguage(refs) {
  const groups = new Map();
  for (const ref of refs) {
    const lang = f_languageOfRef(ref);
    if (!groups.has(lang)) groups.set(lang, { lang, refs: [], files: [] });
    const group = groups.get(lang);
    group.refs.push(ref);
    if (!group.files.includes(ref.path)) group.files.push(ref.path);
  }
  return [...groups.values()];
}

// 私有（REQ-20261218-006 SPEC-06）：分组经语言路由判定可运行性——栈对象没有可用的覆盖率运行
// 方法（含语言未登记）的组按「本栈不支持覆盖率」跳过；Swift 组还需要 SwiftPM 项目（项目根有
// SwiftPM 项目（根目录有 Swift 清单）才有覆盖率通路。返回 { runnable, skippedNotes }（skippedNotes 为报告用的
// 不参与说明）。
function f_runnableCoverageGroups(root, refs) {
  const runnable = [];
  const skippedNotes = [];
  for (const group of f_groupRefsByLanguage(refs)) {
    const label = f_LANGUAGE_LABELS[group.lang] ?? group.lang;
    const stack = i_stackOf(group.lang)?.['lintest-info'] ?? null;
    if (!stack || typeof stack.coverageRun !== 'function') {
      skippedNotes.push(`「${label}」栈没有可用的覆盖率运行方法，相关引用不参与本轮覆盖率（${group.files.join('、')}）。`);
      continue;
    }
    if (group.lang === 'swift') {
      const swift = stack.swiftModeOf(root);
      if (!swift.swiftpm) {
        skippedNotes.push(`Swift 引用需要 SwiftPM 项目才有覆盖率通路，相关引用不参与本轮覆盖率（${group.files.join('、')}）。`);
        continue;
      }
      runnable.push({ ...group, stack, swiftMode: swift.mode, swiftModeNote: swift.note });
      continue;
    }
    runnable.push({ ...group, stack, swiftMode: null, swiftModeNote: null });
  }
  return { runnable, skippedNotes };
}

// 路径校验与去重：项目根相对路径、resolve 后必须落在项目根内，保序去重，超上限拒绝。
function f_uniqueWithinRoot(root, paths) {
  if (!Array.isArray(paths) || !paths.length) throw new Error('paths 必须是非空数组');
  const rootAbs = path.resolve(root);
  const seen = new Set();
  const out = [];
  for (const rel of paths) {
    if (typeof rel !== 'string' || !rel.trim()) throw new Error('测试文件路径必须是非空字符串');
    const abs = path.resolve(root, rel);
    if (abs !== rootAbs && !abs.startsWith(rootAbs + path.sep)) {
      throw new Error(`测试文件路径越出项目根：${rel}`);
    }
    if (seen.has(abs)) continue;
    seen.add(abs);
    out.push(rel);
    if (out.length > MAX_FILES) throw new Error(`测试文件数量超上限（${MAX_FILES}）`);
  }
  return out;
}

// 运行涉及的测试文件并生成、提交覆盖率报告。运行范围 = 条目用例文档全部语言引用块（SPEC-02），
// 按引用文件所属栈逐栈定向运行；输入非法（缺文档 / 无引用 / 越界 / 超上限）直接抛错（路由层
// 400），命令执行失败 / 超时 / 启动失败不抛错——结果如实写入报告；栈不支持（SPEC-06）返回
// unsupported 结果，不运行命令、不写报告、不留痕提交。Swift 栈命令失败（启动失败 / 超时 /
// 退出码非 0 / 产物缺失或不可解析）按可定位错误结束，不生成通过记录（REQ-20261216-012 口径）。
// deps 供测试注入替身。
export async function i_runCoverage({ root, itemDir, itemId }, deps = {}) {
  const spawnFn = deps.spawn || ((...args) => liteChildProcess.spawn(...args));
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timers = deps.timers || { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };
  const { refs } = f_coverageRefsFromCasesDoc(itemDir);
  // SPEC-06：无法识别出已接入栈的项目（项目根没有已接入栈的清单标记）按
  // 不支持处理，不以引用块语言猜栈。
  if (!i_getLanguages(root).length) {
    return f_unsupportedResult('无法识别项目的技术栈（项目根没有已接入栈的清单文件）');
  }
  const { runnable, skippedNotes } = f_runnableCoverageGroups(root, refs);
  if (!runnable.length) {
    return f_unsupportedResult(skippedNotes.join('') || '引用文件所属栈没有可用的覆盖率运行方法');
  }
  const started = Date.now();
  const results = [];
  for (const group of runnable) {
    results.push(group.lang === 'swift'
      ? await f_runSwiftStackCoverage({ root, itemId, group, spawnFn, timeoutMs, timers })
      : await f_runNodeStackCoverage({ root, itemId, group, spawnFn, timeoutMs, timers }));
  }
  const report = f_reportText({ root, itemId, results, skippedNotes });
  fs.writeFileSync(path.join(itemDir, f_COVERAGE_REPORT_NAME), report, 'utf8');
  const commit = i_commitCoverageReport({ projectRoot: root, itemId, itemDir, fileName: f_COVERAGE_REPORT_NAME });
  const failed = results.find((r) => (r.exitCode ?? 0) !== 0);
  return {
    ok: true,
    exitCode: failed ? failed.exitCode : 0,
    timedOut: results.some((r) => r.timedOut),
    spawnError: results.map((r) => r.spawnError).filter(Boolean).join('；') || null,
    durationMs: Date.now() - started,
    files: results.flatMap((r) => r.files),
    command: results.map((r) => r.command).join('；'),
    reportFile: f_COVERAGE_REPORT_NAME,
    stdout: results.map((r) => r.stdout).join('\n'),
    stderr: results.map((r) => r.stderr).join('\n'),
    commit,
  };
}

// 私有（SPEC-06）：不支持结果——不运行覆盖率命令、不写 coverage-report.md、不留痕提交、
// 不显示覆盖率数字，原因以「本栈不支持覆盖率」开头（界面据此提示）。
function f_unsupportedResult(reason) {
  return { ok: false, unsupported: true, error: `本栈不支持覆盖率：${reason}，未运行覆盖率命令、未生成 coverage-report.md` };
}

// 私有：覆盖率命令的受控执行与输出捕获（Node 路径与 Swift 路径共用同一形态）：超时按同口径
// 终止并如实标记，启动失败与实际退出结果分开返回，不抛错（由调用方按各自口径收口）。
async function f_spawnCaptured(spawnFn, command, args, cwd, timeoutMs, timers) {
  return new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let spawnError = null;
    let exitCode = null;
    let signal = null;
    let done = false;
    let child;
    try {
      child = spawnFn(command, args, { cwd, env: f_childEnv() });
    } catch (e) {
      resolve({ exitCode: null, signal: null, stdout: '', stderr: '', timedOut: false, spawnError: f_errText(e) });
      return;
    }
    const timer = timers.set(() => {
      timedOut = true;
      try { child.kill('SIGKILL'); } catch (error) { console.warn(`超时终止发送失败（忽略）：${error.message}`); } // 已退出属常态，以 close 收口
      finish();
    }, timeoutMs);
    const finish = () => {
      if (done) return;
      done = true;
      timers.clear(timer);
      resolve({ exitCode, signal, stdout, stderr, timedOut, spawnError });
    };
    if (child.stdout && typeof child.stdout.on === 'function') child.stdout.on('data', (c) => { stdout += String(c); });
    if (child.stderr && typeof child.stderr.on === 'function') child.stderr.on('data', (c) => { stderr += String(c); });
    child.on('error', (e) => { spawnError = f_errText(e); finish(); });
    child.on('close', (code, sig) => { exitCode = code; signal = sig; finish(); });
  });
}

// 私有（REQ-20261216-012 SPEC-09）：.build 下最新的 .xcresult 覆盖率产物发现（递归、按修改
// 时间取最新——「同一轮产物」口径）。目录不存在或没有产物返回 null（调用方以可定位错误结束）。
function f_newestXcresult(buildDir) {
  let best = null;
  let bestMs = -1;
  const walk = (dir) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (!entry.isDirectory()) {
        if (entry.name.endsWith('.xcresult')) {
          let ms = 0;
          try { ms = fs.statSync(full).mtimeMs; } catch { ms = 0; }
          if (ms >= bestMs) { bestMs = ms; best = full; }
        }
        continue;
      }
      if (entry.name.endsWith('.xcresult')) {
        let ms = 0;
        try { ms = fs.statSync(full).mtimeMs; } catch { ms = 0; }
        if (ms >= bestMs) { bestMs = ms; best = full; }
      } else walk(full);
    }
  };
  walk(buildDir);
  return best;
}

// 私有（REQ-20261216-012 SPEC-09）：Swift 引用解析为登记口径用例（与检视报告同一解析入口）——
// 每个 code-ref-swift 引用解析到「文件 + 方法」即计入 cases（Swift 方法无需 Node 具名注册），
// 解析不到连同原因记入 invalid。
function f_swiftRegistrations(root, refs) {
  const cases = [];
  const invalid = [];
  const seen = new Set();
  for (const ref of Array.isArray(refs) ? refs : []) {
    const key = `${ref.path}\u0000${ref.method}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!ref.method) { invalid.push({ path: ref.path, method: ref.method, error: '引用缺少 method 字段' }); continue; }
    const resolved = i_resolveCaseRef({ root, path: ref.path, method: ref.method, lang: 'swift' });
    if (resolved.ok) cases.push({ path: ref.path, method: ref.method, caseName: ref.method });
    else invalid.push({ path: ref.path, method: ref.method, error: resolved.error });
  }
  return { cases, invalid };
}

// 私有（REQ-20261218-006）：单栈（JS / TS）覆盖率运行——登记口径用例解析、经栈对象覆盖率运行
// 方法定向运行引用文件、经栈对象提取覆盖率表；命令退出码非 0 仍返回运行结果（覆盖率表在输出
// 中），启动失败 / 超时同样如实标记不抛错。项目级不可用（覆盖率运行方法返回 unavailable，如
// TS 项目未声明 tsx）按可定位错误结束（README SPEC-03 模板口径，UC-02 呈现口径）。
async function f_runNodeStackCoverage({ root, itemId, group, spawnFn, timeoutMs, timers }) {
  const registrations = i_resolveRegisteredCases({ root, refs: group.refs });
  const checkedFiles = f_uniqueWithinRoot(root, group.files);
  const cov = group.stack.coverageRun({ root, files: checkedFiles });
  if (cov.unavailable) throw new Error(cov.reason);
  const started = Date.now();
  const run = await f_spawnCaptured(spawnFn, cov.command, cov.args, root, timeoutMs, timers);
  return {
    lang: group.lang,
    command: `${cov.command} ${cov.args.join(' ')}`,
    refs: group.refs,
    files: checkedFiles,
    exitCode: run.exitCode,
    timedOut: run.timedOut,
    spawnError: run.spawnError,
    durationMs: Date.now() - started,
    stdout: run.stdout,
    stderr: run.stderr,
    registrations,
    table: group.stack.extractCoverageTable(run.stdout),
    coverageText: null,
    stats: null,
    truncated: false,
    swiftMode: null,
    swiftModeNote: null,
  };
}

// 私有（REQ-20261216-012 SPEC-09 / REQ-20261218-006 SPEC-04）：Swift 栈覆盖率运行——覆盖率命令
// 经栈对象取得（V1 `swift test --enable-code-coverage` / V2 插件覆盖率命令，均在项目根执行）；
// V1 从同一轮产物（.build 下最新 .xcresult，经 `xcrun xccov view --report` 读取）取得覆盖率
// 数据，V2 直接取插件覆盖率输出。产物缺失或覆盖率数据无法解析时以可定位错误结束（错误注明
// 受检路径与原因），不生成通过记录（不写 coverage-report.md、不留痕提交）；命令非零退出同按
// 可定位错误结束。用例统计经栈对象的 Swift 协作方法对号执行记录。
async function f_runSwiftStackCoverage({ root, itemId, group, spawnFn, timeoutMs, timers }) {
  const started = Date.now();
  const registrations = f_swiftRegistrations(root, group.refs);
  const checkedFiles = f_uniqueWithinRoot(root, group.files);
  const cov = group.stack.coverageRun({ root });
  const mode = group.swiftMode;
  const command = group.stack.swiftLabel(cov.args);
  const run = await f_spawnCaptured(spawnFn, cov.command, cov.args, root, timeoutMs, timers);
  if (run.spawnError) throw new Error(`${command} 启动失败（受检路径 ${root}）：${run.spawnError}`);
  if (run.timedOut) throw new Error(`${command} 超时被终止，未取得有效覆盖率（受检路径 ${root}）`);
  if (run.exitCode !== 0) {
    throw new Error(`${command} 退出码 ${run.exitCode}，未取得有效覆盖率（受检路径 ${root}）；标准错误尾部：${String(run.stderr || '').trim().slice(-400) || '（无输出）'}`);
  }
  let coverageText = '';
  if (mode === 'v2') {
    // V2：覆盖率数据来自插件覆盖率输出（真实参数契约以实际插件版本为准，见条目 design.md）
    coverageText = String(run.stdout || '');
    if (!coverageText.trim()) throw new Error(`覆盖率数据无法解析：插件覆盖率输出为空（命令 ${command}，受检路径 ${root}）`);
  } else {
    // V1：从同一轮产物读取——.build 下最新 .xcresult 经 xcrun xccov view --report
    const artifact = f_newestXcresult(path.join(root, '.build'));
    if (!artifact) {
      throw new Error(`覆盖率产物缺失：在 ${path.join(root, '.build')} 下未发现 .xcresult 产物（受检路径 ${root}）；请确认本轮 ${command} 已生成覆盖率产物`);
    }
    const covReport = await f_spawnCaptured(spawnFn, 'xcrun', ['xccov', 'view', '--report', artifact], root, timeoutMs, timers);
    if (covReport.spawnError || covReport.exitCode !== 0 || !String(covReport.stdout || '').trim()) {
      const reason = covReport.spawnError ? `启动失败（${covReport.spawnError}）` : `退出码 ${covReport.exitCode}${String(covReport.stdout || '').trim() ? '' : '，输出为空'}`;
      throw new Error(`覆盖率产物读取失败：xcrun xccov view --report ${artifact} ${reason}（受检路径 ${root}）`);
    }
    coverageText = String(covReport.stdout || '');
  }
  const stats = f_swiftCaseStats(run.stdout, registrations, group.stack);
  const truncated = coverageText.length > COVERAGE_SAVED_MAX_CHARS;
  return {
    lang: group.lang,
    command,
    files: checkedFiles,
    exitCode: run.exitCode,
    timedOut: run.timedOut,
    spawnError: run.spawnError,
    durationMs: Date.now() - started,
    stdout: coverageText,
    stderr: run.stderr,
    registrations,
    table: null,
    stats,
    truncated,
    swiftMode: mode,
    swiftModeNote: group.swiftModeNote,
  };
}

// 私有（REQ-20261216-012 SPEC-09）：登记口径用例统计——每个登记方法对号覆盖率命令输出里的
// ✔/✘ 执行记录（与 case-run / 合回验证同一识别口径，经栈对象的 Swift 协作方法识别）：
// ✔ 计通过、✘ 计失败、输出无记录计缺席（未运行或无输出，不冒充通过或失败）。
function f_swiftCaseStats(stdout, registrations, stack) {
  const stats = { total: registrations.cases.length, pass: 0, fail: 0, absent: [] };
  for (const c of registrations.cases) {
    if (stack.swiftCaseExecuted(stdout, c.method)) {
      const ok = String(stdout ?? '').split('\n').some((line) => /^\s*✔\s+/.test(line) && line.includes(c.method));
      if (ok) stats.pass += 1;
      else stats.fail += 1;
    } else {
      stats.absent.push(c.method);
    }
  }
  return stats;
}

// 行级新增行计算（父版本 → 本版本）：公共前后缀裁剪后，中段做行级 LCS（规模上限内精确，
// 行级新增行计算（基线版本 → 最终版本），返回 1 起始的闭区间列表（最终文件行号）。
// oldText 为 null 表示基线无此文件（整文件新增）。
// 算法：区段先裁掉公共前后缀，中段做行级 LCS（最长公共子序列）求新增行——规模在
// f_LCS_CELL_LIMIT 内精确求解；超限的大区段用「两侧都只出现一次的相同行」作锚点切成小段后
// 逐段求 LCS（锚点须两侧同序，取最长同序锚点序列），无锚点可分的区段才保守整段计入（宁可
// 多报不漏报）。
// 修正记录：此前超限即整段计入——改为「基线 vs 最终版」比对后，改动分散在整文件的大文件
//（如数千行的服务入口）会被整文件当成新增行，分母与未覆盖清单严重虚高。
const f_LCS_CELL_LIMIT = 4_000_000;

function f_addedLineRanges(oldText, newText) {
  const newLines = String(newText ?? '').replace(/\n$/, '').split('\n');
  if (!newLines.length || (newLines.length === 1 && newLines[0] === '')) return [];
  const oldLines = oldText === null ? [] : String(oldText).replace(/\n$/, '').split('\n');
  const added = [];
  f_diffRegion(oldLines, 0, oldLines.length, newLines, 0, newLines.length, added);
  added.sort((a, b) => a - b);
  const ranges = [];
  for (const n of added) {
    const last = ranges[ranges.length - 1];
    if (last && n <= last[1] + 1) last[1] = Math.max(last[1], n);
    else ranges.push([n, n]);
  }
  return ranges;
}

// 私有：区段比对（半开区间 [o0, o1) / [n0, n1)），把最终版本一侧的新增行号（1 起始）推入 added。
function f_diffRegion(oldLines, o0, o1, newLines, n0, n1, added) {
  while (o0 < o1 && n0 < n1 && oldLines[o0] === newLines[n0]) { o0++; n0++; }
  while (o1 > o0 && n1 > n0 && oldLines[o1 - 1] === newLines[n1 - 1]) { o1--; n1--; }
  const oldLen = o1 - o0;
  const newLen = n1 - n0;
  if (!newLen) return;
  if (!oldLen) {
    for (let j = n0; j < n1; j++) added.push(j + 1);
    return;
  }
  if (oldLen * newLen > f_LCS_CELL_LIMIT) {
    const anchors = f_regionAnchors(oldLines, o0, o1, newLines, n0, n1);
    if (!anchors.length) {
      for (let j = n0; j < n1; j++) added.push(j + 1); // 无锚点可分：保守整段计入
      return;
    }
    let po = o0;
    let pn = n0;
    for (const [oi, nj] of anchors) {
      f_diffRegion(oldLines, po, oi, newLines, pn, nj, added);
      po = oi + 1;
      pn = nj + 1;
    }
    f_diffRegion(oldLines, po, o1, newLines, pn, n1, added);
    return;
  }
  const width = newLen + 1;
  const dp = new Int32Array((oldLen + 1) * width);
  for (let i = 1; i <= oldLen; i++) {
    const o = oldLines[o0 + i - 1];
    for (let j = 1; j <= newLen; j++) {
      dp[i * width + j] = o === newLines[n0 + j - 1]
        ? dp[(i - 1) * width + j - 1] + 1
        : Math.max(dp[(i - 1) * width + j], dp[i * width + j - 1]);
    }
  }
  let i = oldLen;
  let j = newLen;
  while (i > 0 && j > 0) {
    if (oldLines[o0 + i - 1] === newLines[n0 + j - 1]) { i--; j--; continue; }
    if (dp[(i - 1) * width + j] >= dp[i * width + j - 1]) i--;
    else { added.push(n0 + j); j--; }
  }
  while (j > 0) { added.push(n0 + j); j--; }
}

// 私有：区段锚点——两侧都只出现一次的相同行；取两侧同序的最长锚点序列（按旧下标排序后对
// 新下标求最长严格递增子序列），返回 [旧下标, 新下标] 升序列表。空行、括号等重复行不作锚点。
function f_regionAnchors(oldLines, o0, o1, newLines, n0, n1) {
  const oldCount = new Map();
  const oldIndex = new Map();
  for (let i = o0; i < o1; i++) {
    const l = oldLines[i];
    oldCount.set(l, (oldCount.get(l) || 0) + 1);
    oldIndex.set(l, i);
  }
  const newCount = new Map();
  const newIndex = new Map();
  for (let j = n0; j < n1; j++) {
    const l = newLines[j];
    newCount.set(l, (newCount.get(l) || 0) + 1);
    newIndex.set(l, j);
  }
  const pairs = [];
  for (const [l, i] of oldIndex) {
    if (oldCount.get(l) === 1 && newCount.get(l) === 1) pairs.push([i, newIndex.get(l)]);
  }
  pairs.sort((a, b) => a[0] - b[0]);
  const tails = []; // tails[k]：长度 k+1 的候选序列末元素在 pairs 中的下标
  const prev = new Int32Array(pairs.length).fill(-1);
  for (let k = 0; k < pairs.length; k++) {
    const j = pairs[k][1];
    let lo = 0;
    let hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (pairs[tails[mid]][1] < j) lo = mid + 1;
      else hi = mid;
    }
    if (lo > 0) prev[k] = tails[lo - 1];
    tails[lo] = k;
  }
  const out = [];
  for (let k = tails[tails.length - 1]; k !== undefined && k >= 0; k = prev[k]) out.push(pairs[k]);
  return out.reverse();
}

// 本单关联提交索引（未覆盖行范围限定本单变更代码）：一次 git log 按提交主题含条目单号过滤
//（--grep 在不支持的实现上被忽略，仍以主题包含单号判定；**不限提交条数**），解析每个文件被
// 本单**最早触达**的提交，返回 Map<相对路径, 提交哈希>。log 为新→旧，同一路径最后一次出现
// 即最早触达。非 git 仓库 / 无关联提交返回空表。
// 口径修正（人工反馈「汇总数不对」）：此前取「最近 50 条关联提交」逐提交累加新增行——本单
// 提交一多，早期改动整体漏算，且各提交的行号坐标系不一致，分母严重偏小。
function f_itemFirstTouch(root, itemId) {
  const first = new Map();
  const log = liteChildProcess.spawnSync('git', ['log', `--grep=${itemId}`, '--format=%H%x00%s', '--name-only'], { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  if (log.status !== 0) return first;
  let current = null;
  for (const line of String(log.stdout || '').split('\n')) {
    const sep = line.indexOf('\0');
    if (sep !== -1) { // 提交头：<哈希>\0<主题>
      current = line.slice(sep + 1).includes(itemId) ? line.slice(0, sep) : null;
      continue;
    }
    const rel = line.trim(); // 真实 git 的 name-only 行带制表符前缀
    // log 为新→旧：同一路径最后一次出现才是最早触达（逐次覆盖，循环结束即得）
    if (current && rel) first.set(rel, current);
  }
  return first;
}

// 行性质分类（按行启发式）：空行与纯注释行不是可执行代码，Node 的行覆盖从不统计它们——计入
// 分母会被当成「已覆盖」，出现在未覆盖清单里则是噪音。块注释按行状态跟踪；行内尾随注释不
// 影响判定。返回与文本行一一对应的布尔数组（true = 代码行）。
function f_codeLineMask(text) {
  const mask = [];
  let inBlock = false;
  for (const raw of String(text ?? '').replace(/\n$/, '').split('\n')) {
    const t = raw.trim();
    if (inBlock) {
      mask.push(false);
      if (t.includes('*/')) inBlock = false;
    } else if (t === '' || t.startsWith('//')) {
      mask.push(false);
    } else if (t.startsWith('/*')) {
      mask.push(false);
      if (!t.includes('*/')) inBlock = true;
    } else {
      mask.push(true);
    }
  }
  return mask;
}

// 单文件本单净新增**代码行**（工作区行号集合）：基线 = 本单最早触达提交的父提交版本（父提交
// 无此文件按整文件新增），终态 = 工作区当前内容（覆盖率测的就是工作区，未提交改动也在内）；
// 行级 LCS 求新增行后只保留代码行。条目内中间演化（先加后改、先建后删）相互抵消，只算最终
// 留下来的新增代码，行号全部是工作区坐标（与覆盖率表一致）。工作区已无此文件返回空集。
function f_netAddedCodeLines(root, rel, oldestHash) {
  let finalText;
  try { finalText = fs.readFileSync(path.join(root, rel), 'utf8'); } catch (error) { return new Set(); }
  const parents = liteChildProcess.spawnSync('git', ['show', oldestHash, '--format=%P', '-s'], { cwd: root, encoding: 'utf8' });
  const parent = String(parents.stdout || '').trim().split(' ').filter(Boolean)[0] || null;
  let baseText = null; // null = 基线无此文件（新增），整文件计入
  if (parent) {
    const base = liteChildProcess.spawnSync('git', ['show', `${parent}:${rel}`], { cwd: root, encoding: 'utf8' });
    baseText = base.status === 0 ? String(base.stdout) : null;
  }
  const mask = f_codeLineMask(finalText);
  const added = new Set();
  for (const [start, end] of f_addedLineRanges(baseText, finalText)) {
    for (let n = start; n <= end; n++) if (mask[n - 1]) added.add(n);
  }
  return added;
}

// 覆盖率表收敛为「未覆盖行清单」（用户口径）：只列存在未覆盖行的文件，两列——完整相对
// 路径 | 本单新增代码行中的未覆盖行号（与 f_netAddedCodeLines 的净新增代码行求交，范围外
// 不列）；无未覆盖行的文件、纯目录行、all files 汇总行均不渲染。同时累计本单新增代码行总数
// 与其中未覆盖行数供顶部汇总行（diff coverage：本单新增行覆盖 X/Y（Z%））。返回
// { table, added, uncovered }。未被本单触达的文件既不入清单也不入分母；无关联提交时 added=0。
// 范围边界（如实声明）：只统计覆盖率表里出现的文件——本单改了但测试运行中从未加载的文件
//（含前端代码）不在表内，不计入。
function f_scopeUncovered(table, root, firstTouch) {
  const stack = [];
  let totAdded = 0;
  let totUncovered = 0;
  const outRows = [['# file', 'uncovered lines']];
  for (const line of String(table ?? '').split('\n')) {
    if (!line.startsWith('# ') || !line.includes('|')) continue;
    const parts = line.split('|').map((c) => c.trim());
    const rawName = line.split('|')[0].slice(2);
    const name = rawName.trim();
    if (name === 'file' || /^[ -]+$/.test(name) || name === 'all files') continue;
    const depth = rawName.length - rawName.trimStart().length;
    while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop();
    if (parts[1] === undefined || parts[1] === '') {
      stack.push({ depth, name });
      continue; // 纯目录行不渲染（路径并入文件行）
    }
    const rel = [...stack.map((d) => d.name), name].join('/');
    const oldest = firstTouch.get(rel);
    if (!oldest) continue; // 未被本单触达：不属本单新增行
    const added = f_netAddedCodeLines(root, rel, oldest);
    if (!added.size) continue;
    totAdded += added.size;
    const uncovered = new Set();
    for (const m of (parts[4] ?? '').matchAll(/(\d+)(?:-(\d+))?/g)) {
      const s = Number(m[1]);
      const e = Number(m[2] ?? m[1]);
      for (let n = s; n <= e; n++) if (added.has(n)) uncovered.add(n);
    }
    if (!uncovered.size) continue;
    totUncovered += uncovered.size;
    // 行号压区间：连续行合并为 a-b
    const ranges = [];
    for (const n of [...uncovered].sort((a, b) => a - b)) {
      const last = ranges[ranges.length - 1];
      if (last && n === last[1] + 1) last[1] = n;
      else ranges.push([n, n]);
    }
    outRows.push([`# ${rel}`, ranges.map(([s, e]) => (s === e ? String(s) : `${s}-${e}`)).join(' ')]);
  }
  const cells = outRows;
  const widths = [Math.max(...cells.map((r) => r[0].length)), Math.max(...cells.map((r) => r[1].length))];
  const rendered = cells.map((r) => `${r[0]} `.padEnd(widths[0] + 1) + `| ${r[1]}`);
  if (cells.length > 1) rendered.splice(1, 0, `${'# '.padEnd(widths[0] + 1)}| ${'-'.repeat(widths[1])}`);
  // 无数据行时不输出表头（由调用方给空态文案），避免只剩一行表头
  return { table: cells.length > 1 ? rendered.join('\n') : '', added: totAdded, uncovered: totUncovered };
}

// 私有：TAP 名称反转义（单趟扫描防 \\# 误判，与 case-run 同因）：\\ → \，\# → #。
function f_unescapeTapName(text) {
  const s = String(text ?? '');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && s[i + 1] === '\\') { out += '\\'; i++; continue; }
    if (s[i] === '\\' && s[i + 1] === '#') { out += '#'; i++; continue; }
    out += s[i];
  }
  return out;
}

// 私有：TAP 顶层（非缩进）用例结果行逐条解析——ok/not ok 行 + SKIP/TODO 指令；「not ok」
// 行紧随的两空格缩进细节块内 failureType: 'testAborted' 判定被取消（实测 Node 22：被取消
// 用例不带指令、只落在细节块）。用于把登记用例逐个对号运行结果。
function f_tapCaseRows(stdout) {
  const rows = [];
  const lines = String(stdout ?? '').split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^(ok|not ok) \d+ - (.*)$/.exec(lines[i]);
    if (!m) continue;
    const dm = /^(.*?)(?: # (SKIP|TODO)\b.*)?$/.exec(m[2]);
    let cancelled = false;
    for (let j = i + 1; j < lines.length; j++) {
      if (!/^ {2}\S/.test(lines[j])) break; // 细节块止于非两空格缩进行（新 point / 汇总 / 1..N）
      if (/^ {2}failureType: ?['"]testAborted['"]/.test(lines[j])) cancelled = true;
    }
    rows.push({ status: m[1], name: f_unescapeTapName(dm[1]), skipped: dm[2] === 'SKIP', todo: dm[2] === 'TODO', cancelled });
  }
  return rows;
}

// 私有：登记口径用例统计——每个登记用例按用例名对号 TAP 顶层结果行：ok 且无指令计通过、
// not ok 且未被取消计失败、SKIP 指令计跳过、被取消计取消；TODO 指令与输出中找不到结果行
// 的登记用例只计入总数（未运行 / 无输出，不冒充通过或失败，缺席用例名单随统计注明）。
// total = 登记引用解析到的用例数（与检视报告用例总数同一来源）；取消与跳过仅在大于 0 时
// 给出维度。
function f_registeredCaseStats(stdout, registrations) {
  const rows = f_tapCaseRows(stdout);
  const stats = { total: registrations.cases.length, pass: 0, fail: 0, cancelled: 0, skipped: 0 };
  const absent = [];
  for (const c of registrations.cases) {
    const row = rows.find((r) => r.name === c.caseName);
    if (!row) { absent.push(c.caseName); continue; }
    if (row.skipped) stats.skipped += 1;
    else if (row.cancelled) stats.cancelled += 1;
    else if (row.status === 'ok' && !row.todo) stats.pass += 1;
    else if (row.status === 'not ok') stats.fail += 1;
  }
  return {
    ...stats,
    cancelled: stats.cancelled || null,
    skipped: stats.skipped || null,
    absent,
  };
}

// 报告正文（Markdown）：多栈条目按栈分节（节标题带栈名，SPEC-03），单栈条目结构与现状一致
//（不带栈名前缀）。JS / TS 栈节序「用例统计 → 覆盖率 → 标准错误输出」（REQ-20261031-001），
// 「用例统计」按登记口径（与检视报告用例总数同一来源），「覆盖率」为 diff coverage 汇总 +
// 未覆盖行清单（栈对象提取的原生覆盖率表按本单新增行过滤；4 反引号围栏、text 语言标注）；
// Swift 栈节序「执行信息 → 测试范围 → 用例统计 → 覆盖率 → 标准错误输出」（REQ-20261216-012
// 口径不变）。跳过的引用组说明（SPEC-06 不参与说明）以普通段附在文末。报告不记录生成日期，
// 内容相同则跳过留痕提交；口径注明与失效引用说明用普通段落（不进列表）。
function f_reportText({ root, itemId, results, skippedNotes }) {
  const parts = [];
  for (const r of results) {
    const label = results.length > 1 ? `${f_LANGUAGE_LABELS[r.lang] ?? r.lang} 栈` : null;
    parts.push(r.lang === 'swift'
      ? f_swiftSectionLines({ r, root, label })
      : f_nodeSectionLines({ r, root, itemId, label }));
  }
  if (skippedNotes?.length) {
    parts.push(['## 说明', '', ...skippedNotes, '']);
  }
  return parts.flat().join('\n');
}

// 私有：JS / TS 栈的报告节（label 为空 = 单栈条目，标题与现状一致）。多栈条目（label 非空）
// 另有「测试范围」节列出本栈登记引用（SPEC-03 按栈分节）；单栈条目不设该节（结构不变）。
function f_nodeSectionLines({ r, root, itemId, label }) {
  const head = (title) => (label ? `## ${label} · ${title}` : `## ${title}`);
  const scope = f_scopeUncovered(r.table, root, f_itemFirstTouch(root, itemId));
  const stats = f_registeredCaseStats(r.stdout, r.registrations);
  const statLines = [
    ['用例总数', stats.total],
    ['通过', stats.pass],
    ['失败', stats.fail],
    ['取消', stats.cancelled],
    ['跳过', stats.skipped],
  ].filter(([, v]) => v != null).map(([label2, v]) => `- ${label2}：${v}`);
  const notes = [];
  if (stats.absent.length) {
    // 登记用例缺席运行输出（命令启动失败 / 中断 / 未执行到）按总数计、不计通过失败，
    // 名单如实注明（design.md 方案 3：缺席注明）
    notes.push(`登记用例未在运行输出中匹配到结果行（未运行或无输出，不计通过/失败）：${stats.absent.slice(0, 5).join('、')}${stats.absent.length > 5 ? ` 等 ${stats.absent.length} 例` : ''}。`);
  }
  for (const ref of r.registrations.invalid) {
    notes.push(`无法解析的登记引用：\`${ref.path}\` 的 ${ref.method}（${ref.error}）——不计入用例统计。`);
  }
  // 覆盖率围栏内容：输出带覆盖率表时保留栈对象提取的表格原文（含起止标记——SPEC-01 提取
  // 行为，不静默丢弃），其后接本单口径的未覆盖行清单；输出没有覆盖率表时沿用既有做法，
  // 只给未覆盖行清单（解析不到表格行即空清单 → 占位说明），不把 TAP 原文当表格塞进报告。
  const hasCoverageTable = typeof r.table === 'string' && r.table.includes('# start of coverage report');
  const fenceLines = [];
  if (scope.table) fenceLines.push(scope.table);
  if (hasCoverageTable) fenceLines.push(...(fenceLines.length ? ['', ''] : []), r.table);
  return [
    head('用例统计'),
    '',
    '统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。',
    '',
    ...statLines,
    ...(notes.length ? ['', ...notes] : []),
    '',
    ...(label ? [
      head('测试范围'),
      '',
      '统计口径：按条目用例文档登记引用逐栈运行（未登记的用例不计入）。',
      '',
      ...f_scopeRefLines(r.refs),
      '',
    ] : []),
    head('覆盖率'),
    '',
    // diff coverage 汇总（用户口径）：本单新增行中被覆盖的比例；表为未覆盖行清单（只列
    // 存在未覆盖行的文件，两列：完整相对路径 | 本单新增行中的未覆盖行号），输出带覆盖率表时
    // 表格原文（含起止标记）一并保留
    ...(scope.added ? [`- 本单新增行覆盖：${scope.added - scope.uncovered}/${scope.added}（${(((scope.added - scope.uncovered) / scope.added) * 100).toFixed(2)}%）`] : []),
    '',
    '````text',
    ...(fenceLines.length ? fenceLines : ['（无未覆盖行——本单新增行均已覆盖或无本单新增行）']),
    '````',
    '',
    head('标准错误输出'),
    '',
    '````text',
    r.stderr || '（无）',
    '````',
    '',
  ];
}

// 私有：登记引用的测试范围行（保序去重，同一文件后续引用标「同上文件」——与 Swift 报告同款）。
function f_scopeRefLines(refs) {
  const lines = [];
  const seen = new Set();
  for (const ref of Array.isArray(refs) ? refs : []) {
    if (seen.has(ref.path)) { lines.push(`- 同上文件：${ref.method || '（无方法名）'}`); continue; }
    seen.add(ref.path);
    lines.push(`- \`${ref.path}\`：${ref.method || '（无方法名）'}`);
  }
  return lines.length ? lines : ['-（无有效登记引用）'];
}

// 私有：Swift 栈的报告节（REQ-20261216-012 口径不变；label 为空 = 单栈条目）——记录真实执行
// 命令、模式判定、测试范围、用例统计与覆盖率结果（V1 xccov 表 / V2 插件覆盖率输出，原文保留
// 为证据）；失效登记引用与缺席用例如实注明。节前附执行信息。
function f_swiftSectionLines({ r, root, label }) {
  const head = (title) => (label ? `## ${label} · ${title}` : `## ${title}`);
  const stats = r.stats;
  const scopeLines = [];
  const seenFiles = new Set();
  for (const c of r.registrations.cases) {
    if (!seenFiles.has(c.path)) { seenFiles.add(c.path); scopeLines.push(`- \`${c.path}\`：${c.method}`); }
    else scopeLines.push(`- 同上文件：${c.method}`);
  }
  const notes = [];
  for (const ref of r.registrations.invalid) {
    notes.push(`无法解析的登记引用：\`${ref.path}\` 的 ${ref.method}（${ref.error}）——不计入用例统计。`);
  }
  if (stats.absent.length) {
    notes.push(`登记用例未在运行输出中匹配到执行记录（未运行或无输出，不计通过/失败）：${stats.absent.slice(0, 5).join('、')}${stats.absent.length > 5 ? ` 等 ${stats.absent.length} 例` : ''}。`);
  }
  const truncated = r.truncated;
  const savedCoverage = truncated ? r.stdout.slice(0, COVERAGE_SAVED_MAX_CHARS) : r.stdout;
  if (truncated) notes.push(`覆盖率命令输出过长已截断（保存前 ${OUTPUT_LIMIT_CHARS} 字符）。`);
  return [
    head('执行信息'),
    '',
    `- 执行命令：\`${r.command}\``,
    `- 执行模式：Swift ${r.swiftMode === 'v2' ? 'V2（litenvi-swift 依赖与 atb-lintest 插件齐备）' : 'V1'}${r.swiftModeNote ? `（${r.swiftModeNote}）` : ''}`,
    `- 受检路径：\`${root}\``,
    '',
    head('测试范围'),
    '',
    '统计口径：按条目用例文档登记引用逐用例统计（未登记的用例不计入）。',
    '',
    ...(scopeLines.length ? scopeLines : ['-（无有效登记引用）']),
    '',
    head('用例统计'),
    '',
    `- 用例总数：${stats.total}`,
    `- 通过：${stats.pass}`,
    `- 失败：${stats.fail}`,
    ...(notes.length ? ['', ...notes] : []),
    '',
    head('覆盖率'),
    '',
    '````text',
    savedCoverage || '（无覆盖率输出）',
    '````',
    '',
    head('标准错误输出'),
    '',
    '````text',
    String(r.stderr || '').slice(0, OUTPUT_LIMIT_CHARS) || '（无）',
    '````',
    '',
  ];
}

function f_errText(e) {
  return e instanceof Error ? e.message : String(e);
}

// 子进程环境剔除测试运行器上下文标记（与 case-run 同因：嵌套 node --test 会被
// NODE_TEST_CONTEXT 误判跳过，实测 Node 22.12）。
function f_childEnv() {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key === 'NODE_TEST_CONTEXT') continue;
    env[key] = value;
  }
  return env;
}
