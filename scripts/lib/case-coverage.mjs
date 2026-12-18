// REQ-20261107-001 测试覆盖率页签报告生成：运行范围由服务端从条目 test-cases.md 的
// code-ref-js 引用解析（同文件去重），按 Node 内置覆盖率机制整体运行（node --test
// --experimental-test-coverage，与 npm run test:coverage 同口径，不用名称模式——文件内
// 全部用例参与）；覆盖率统计范围见 f_coverageExcludeArgs——排除 node_modules 依赖与
// 测试门面 litenvi-node 自身（报告不统计其他项目／门面代码），项目以真实路径显式引用
// 执行的源码按真实路径归属计入。报告为 Markdown，节序「用例统计 → 覆盖率（末尾原生覆盖
// 率表）→ 标准错误输出」（REQ-20261031-001），无标题与元信息列表（条目归属由留痕提交主题
// 承载，运行结果由输出本身呈现）。「用例统计」自 BUG-20261126-001 起按登记口径：只计
// test-cases.md 登记引用解析到的具名用例并逐个对号 TAP 结果行（与检视报告「用例总数」同一
// 解析），不再取整份测试文件的 TAP 汇总；失效登记引用不计入并注明，节内注明统计口径。
// 报告只呈现**本单新增代码行**的覆盖情况（未覆盖行清单 + 汇总行）：本单范围 =
// 每个文件「本单最早触达提交的父提交」到「工作区当前内容」的净新增代码行（见
// f_itemFirstTouch / f_netAddedCodeLines），范围外未覆盖行不显示。写入条目目录 coverage-report.md（页签按 Markdown 预览渲染），并经系统
// 内部 git 通道留痕提交（仅该文件 pathspec、只 commit 不 push；多次生成覆盖原文件后再次
// 提交，内容无差异时跳过）。命令退出码非 0 仍生成
// 报告——覆盖率表在输出中；结果不改变条目状态，不替代全量测试与整体验收。
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
// 定时器与时钟显式走 lite-timer 门面（REQ-20261212-004）：未 t_mock 时原样转发原生（含 Date），
// 测试冻结时钟后覆盖率命令的看门狗与耗时读取由测试推进。
import { setTimeout, clearTimeout, Date } from 'litenvi-node/lite-timer.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { i_commitCoverageReport } from './git-flow.mjs';
import { i_codeRefJsBlocks, i_resolveCaseRef, i_resolveRegisteredCases } from './case-source.mjs';
import { i_swiftCaseExecuted } from './stack-support/swift/lintest-info.mjs';
// REQ-20261216-012 SPEC-09：条目覆盖率接入 Swift——code-ref-swift 引用与 code-ref-js 一样参与
// 运行范围定位；SwiftPM 条目（根目录有 Package.swift）按受检模式发起覆盖率命令（V1 swift test
// --enable-code-coverage 后经 xcrun xccov 读同轮 .xcresult 产物、V2 swift package --disable-sandbox
// atb-lintest --enable-code-coverage 取插件覆盖率输出），产物缺失或不可解析以可定位错误结束。
import { i_swiftModeOf, i_swiftCoverageArgsOf, i_swiftLabel } from './stack-support/swift/lintest-info.mjs';

const DEFAULT_TIMEOUT_MS = 600_000; // 覆盖率运行整个测试文件，超时上限高于单用例（case-run 120s）
const MAX_FILES = 50;
// Swift 覆盖率报告的保存上限（REQ-20261216-012）：覆盖率输出原文与标准错误各自的截断阈值——
// 截断只影响保存与展示，判定在完整输出上完成（与定时任务同口径）。
const COVERAGE_SAVED_MAX_CHARS = 120_000;
const OUTPUT_LIMIT_CHARS = 20_000;

const f_COVERAGE_REPORT_NAME = 'coverage-report.md';

// 从条目用例文档提取围栏引用，返回 { refs, files }：refs 保序全量引用（含 lang，登记解析用），
// files 为按文件去重的运行范围。code-ref-js 与 code-ref-swift 都参与（REQ-20261216-012 SPEC-09）；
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
    // REQ-20261218-004：i_codeRefJsBlocks 现按栈语言清单提取全语言围栏；覆盖率运行范围仍只取
    // JS 引用（Node 内置覆盖率机制，TS 用例的覆盖率接入由后续条目跟踪）
    ...i_codeRefJsBlocks(text).filter((ref) => (ref.lang || 'js') === 'js').map((ref) => ({ ...ref, lang: 'js' })),
    ...[...text.matchAll(/```code-ref-swift[ \t]*\r?\n([\s\S]*?)```/g)].map((m) => {
      try {
        const ref = JSON.parse(m[1]);
        if (ref && typeof ref === 'object' && !Array.isArray(ref) && typeof ref.path === 'string' && ref.path.trim()) {
          return { path: ref.path, method: typeof ref.method === 'string' ? ref.method : '', lang: 'swift' };
        }
        return null; // 块结构不合法：整块丢弃（显式预期失败，与 i_codeRefJsBlocks 同口径）
      } catch {
        return null; // 引用 JSON 无法解析：整块丢弃（显式预期失败，与 i_codeRefJsBlocks 同口径）
      }
    }).filter(Boolean),
  ];
  const files = [];
  for (const ref of refs) {
    if (files.includes(ref.path)) continue;
    files.push(ref.path);
  }
  if (!files.length) throw new Error('test-cases.md 中没有 code-ref-js / code-ref-swift 引用，无法确定覆盖率运行范围');
  return { refs, files };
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

// 覆盖率统计范围：只统计被测项目及其显式引用的真实源码，排除两类非被测代码（实测 Node 22.12）：
//   ① **/node_modules/**——第三方依赖（显式传旗标，不依赖默认行为）；
//   ② litenvi-node 测试门面包自身——虚拟世界基础设施（file: 软链同级仓库，realpath 落在
//      node_modules 外），即报告里「..」爬升噪音与门面内部模块条目的实际来源；经
//      import.meta.resolve 定位其真实根后整包排除。门面缺失（其他项目消费）时不追加。
// 不设 include 锚定：项目以真实路径显式引用执行的源码（如自研 lint-rules 规则经绝对路径
// 加载）按真实源码路径归属计入覆盖率表（sourceURL 归属），不因位于项目根外而被排除。
function f_coverageExcludeArgs() {
  const excludes = ['--test-coverage-exclude=**/node_modules/**'];
  let facadeRoot = null;
  try {
    facadeRoot = fs.realpathSync(fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))).replace(/\/+$/, '');
  } catch { facadeRoot = null; } // 测试门面不可解析（非本产品消费场景）：不追加该排除项
  if (facadeRoot) excludes.push(`--test-coverage-exclude=${facadeRoot}/**`);
  return excludes;
}

// 运行涉及的测试文件并生成、提交覆盖率报告。运行范围 = 条目用例文档的 code-ref-js /
// code-ref-swift 引用（服务端解析，保序去重后逐一经 resolve 校验落在项目根内）；输入非法
//（缺文档 / 无引用 / 越界 / 超上限）直接抛错（路由层 400），命令执行失败 / 超时 / 启动失败
// 不抛错——结果如实写入报告。deps 供测试注入替身。
// REQ-20261216-012 SPEC-09：根目录有 Package.swift 的 SwiftPM 条目走 Swift 覆盖率通路
//（f_runSwiftCoverage），Node 路径行为不变。
export async function i_runCoverage({ root, itemDir, itemId }, deps = {}) {
  const spawnFn = deps.spawn || ((...args) => liteChildProcess.spawn(...args));
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timers = deps.timers || { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };
  // REQ-20261216-012 整合说明：BUG-20261215-019 曾在此放「SwiftPM 项目暂不支持覆盖率」的
  // 跳过分支；SPEC-09 的真实 Swift 覆盖率通路（下方 f_runSwiftCoverage）落地后该跳过行为整体
  // 取代移除——SwiftPM 条目不再跳过，按受检模式发起覆盖率命令，产物缺失或不可解析以可定位
  // 错误结束（README「取代说明」、test-cases.md SC-13 / SC-14）。
  const { refs, files } = f_coverageRefsFromCasesDoc(itemDir);
  const swift = i_swiftModeOf(root);
  if (swift.swiftpm) {
    return await f_runSwiftCoverage({ root, itemDir, itemId, refs, files, mode: swift.mode, spawnFn, timeoutMs, timers });
  }
  // 登记口径用例（BUG-20261126-001）：运行前按当前工作区源码解析登记引用——解析不到具名
  // 用例的引用进 invalid（报告注明、不计入用例统计），与检视报告用例总数同一解析。
  const registrations = i_resolveRegisteredCases({ root, refs });
  const checkedFiles = f_uniqueWithinRoot(root, files);
  const abs = checkedFiles.map((rel) => path.resolve(root, rel));
  const args = ['--test', '--experimental-test-coverage', ...f_coverageExcludeArgs(), ...abs];
  const command = `node ${args.join(' ')}`;
  const started = Date.now();
  const run = await f_spawnCaptured(spawnFn, 'node', args, root, timeoutMs, timers);
  const i_report = f_reportText({ run, root, itemId, registrations });
  fs.writeFileSync(path.join(itemDir, f_COVERAGE_REPORT_NAME), i_report, 'utf8');
  const commit = i_commitCoverageReport({ projectRoot: root, itemId, itemDir, fileName: f_COVERAGE_REPORT_NAME });
  return {
    ok: true,
    exitCode: run.exitCode,
    timedOut: run.timedOut,
    spawnError: run.spawnError,
    durationMs: Date.now() - started,
    files: checkedFiles,
    command,
    reportFile: f_COVERAGE_REPORT_NAME,
    stdout: run.stdout,
    stderr: run.stderr,
    commit,
  };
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
// 解析不到连同原因记入 invalid；code-ref-js 引用在 SwiftPM 条目如实注明不参与本轮覆盖率
//（Swift 通路不执行 Node 覆盖率），不计入统计也不算错误。
function f_swiftRegistrations(root, refs) {
  const cases = [];
  const invalid = [];
  const jsSkipped = [];
  const seen = new Set();
  for (const ref of Array.isArray(refs) ? refs : []) {
    const key = `${ref.path}\u0000${ref.method}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (ref.lang !== 'swift') { jsSkipped.push(ref.path); continue; }
    if (!ref.method) { invalid.push({ path: ref.path, method: ref.method, error: '引用缺少 method 字段' }); continue; }
    const resolved = i_resolveCaseRef({ root, path: ref.path, method: ref.method, lang: 'swift' });
    if (resolved.ok) cases.push({ path: ref.path, method: ref.method, caseName: ref.method });
    else invalid.push({ path: ref.path, method: ref.method, error: resolved.error });
  }
  return { cases, invalid, jsSkipped };
}

// 私有（REQ-20261216-012 SPEC-09）：登记口径用例统计——每个登记方法对号覆盖率命令输出里的
// ✔/✘ 执行记录（与 case-run / 合回验证同一识别口径）：✔ 计通过、✘ 计失败、输出无记录计缺席
//（未运行或无输出，不冒充通过或失败）。
function f_swiftCaseStats(stdout, registrations) {
  const stats = { total: registrations.cases.length, pass: 0, fail: 0, absent: [] };
  for (const c of registrations.cases) {
    if (i_swiftCaseExecuted(stdout, c.method)) {
      const ok = String(stdout ?? '').split('\n').some((line) => /^\s*✔\s+/.test(line) && line.includes(c.method));
      if (ok) stats.pass += 1;
      else stats.fail += 1;
    } else {
      stats.absent.push(c.method);
    }
  }
  return stats;
}

// 私有（REQ-20261216-012 SPEC-09）：Swift 覆盖率报告正文——记录真实执行命令、模式判定、测试
// 范围、用例统计与覆盖率结果（V1 xccov 表 / V2 插件覆盖率输出，原文保留为证据）；失效登记引用
// 与缺席用例如实注明。节序对齐 Node 报告（用例统计 → 覆盖率 → 标准错误输出），节前附执行信息。
function f_swiftReportText({ command, mode, root, registrations, stats, coverageText, stderr, truncated }) {
  const scopeLines = [];
  const seenFiles = new Set();
  for (const c of registrations.cases) {
    if (!seenFiles.has(c.path)) { seenFiles.add(c.path); scopeLines.push(`- \`${c.path}\`：${c.method}`); }
    else scopeLines.push(`- 同上文件：${c.method}`);
  }
  const notes = [];
  for (const ref of registrations.invalid) {
    notes.push(`无法解析的登记引用：\`${ref.path}\` 的 ${ref.method}（${ref.error}）——不计入用例统计。`);
  }
  for (const rel of registrations.jsSkipped) {
    notes.push(`JS 引用 \`${rel}\` 不参与本轮覆盖率：SwiftPM 条目按 Swift 通路执行，Node 覆盖率未运行。`);
  }
  if (stats.absent.length) {
    notes.push(`登记用例未在运行输出中匹配到执行记录（未运行或无输出，不计通过/失败）：${stats.absent.slice(0, 5).join('、')}${stats.absent.length > 5 ? ` 等 ${stats.absent.length} 例` : ''}。`);
  }
  if (truncated) notes.push(`覆盖率命令输出过长已截断（保存前 ${OUTPUT_LIMIT_CHARS} 字符）。`);
  return [
    '## 执行信息',
    '',
    `- 执行命令：\`${command}\``,
    `- 执行模式：Swift ${mode === 'v2' ? 'V2（litenvi-swift 依赖与 atb-lintest 插件齐备）' : 'V1'}`,
    `- 受检路径：\`${root}\``,
    '',
    '## 测试范围',
    '',
    '统计口径：按条目用例文档登记引用逐用例统计（未登记的用例不计入）。',
    '',
    ...(scopeLines.length ? scopeLines : ['-（无有效登记引用）']),
    '',
    '## 用例统计',
    '',
    `- 用例总数：${stats.total}`,
    `- 通过：${stats.pass}`,
    `- 失败：${stats.fail}`,
    ...(notes.length ? ['', ...notes] : []),
    '',
    '## 覆盖率',
    '',
    '````text',
    coverageText || '（无覆盖率输出）',
    '````',
    '',
    '## 标准错误输出',
    '',
    '````text',
    stderr || '（无）',
    '````',
    '',
  ].join('\n');
}

// 私有（REQ-20261216-012 SPEC-09）：SwiftPM 条目的覆盖率通路——按受检模式发起覆盖率命令
//（V1 `swift test --enable-code-coverage` / V2 `swift package --disable-sandbox atb-lintest
// --enable-code-coverage`，均在项目根执行）；V1 从同一轮产物（.build 下最新 .xcresult，经
// `xcrun xccov view --report` 读取）取得覆盖率数据，V2 直接取插件覆盖率输出。产物缺失或覆盖
// 率数据无法解析时以可定位错误结束（错误注明受检路径与原因），不生成通过记录（不写
// coverage-report.md、不留痕提交）；命令非零退出同按可定位错误结束。成功时报告写回条目目录
// 并按既有通道留痕提交。
async function f_runSwiftCoverage({ root, itemDir, itemId, refs, files, mode, spawnFn, timeoutMs, timers }) {
  const started = Date.now();
  const registrations = f_swiftRegistrations(root, refs);
  const checkedFiles = f_uniqueWithinRoot(root, files);
  const args = i_swiftCoverageArgsOf(mode);
  const command = i_swiftLabel(args);
  const run = await f_spawnCaptured(spawnFn, 'swift', args, root, timeoutMs, timers);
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
    const cov = await f_spawnCaptured(spawnFn, 'xcrun', ['xccov', 'view', '--report', artifact], root, timeoutMs, timers);
    if (cov.spawnError || cov.exitCode !== 0 || !String(cov.stdout || '').trim()) {
      const reason = cov.spawnError ? `启动失败（${cov.spawnError}）` : `退出码 ${cov.exitCode}${String(cov.stdout || '').trim() ? '' : '，输出为空'}`;
      throw new Error(`覆盖率产物读取失败：xcrun xccov view --report ${artifact} ${reason}（受检路径 ${root}）`);
    }
    coverageText = String(cov.stdout || '');
  }
  const stats = f_swiftCaseStats(run.stdout, registrations);
  const truncated = coverageText.length > COVERAGE_SAVED_MAX_CHARS;
  const savedCoverage = truncated ? coverageText.slice(0, COVERAGE_SAVED_MAX_CHARS) : coverageText;
  const report = f_swiftReportText({ command, mode, root, registrations, stats, coverageText: savedCoverage, stderr: String(run.stderr || '').slice(0, OUTPUT_LIMIT_CHARS), truncated });
  fs.writeFileSync(path.join(itemDir, f_COVERAGE_REPORT_NAME), report, 'utf8');
  const commit = i_commitCoverageReport({ projectRoot: root, itemId, itemDir, fileName: f_COVERAGE_REPORT_NAME });
  return {
    ok: true,
    exitCode: run.exitCode,
    timedOut: run.timedOut,
    spawnError: run.spawnError,
    durationMs: Date.now() - started,
    files: checkedFiles,
    command,
    mode,
    reportFile: f_COVERAGE_REPORT_NAME,
    stdout: coverageText,
    stderr: run.stderr,
    commit,
  };
}

// 运行输出仅保留末尾的原生覆盖率表：start/end 标记之间的区段（含标记——表的真实性证据）。
// TAP 过程输出不进报告；无覆盖率表时（启动失败 / 超时中断）保留完整输出，不静默丢诊断信息。
function f_coverageTableOf(stdout) {
  const text = String(stdout ?? '');
  const i_start = text.indexOf('# start of coverage report');
  if (i_start === -1) return text;
  const end = text.indexOf('# end of coverage report');
  if (end === -1) return text.slice(i_start);
  return text.slice(i_start, end + '# end of coverage report'.length);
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

// 报告正文（Markdown，REQ-20261031-001 起节序为「用例统计 → 覆盖率 → 标准错误输出」）：
// 「用例统计」自 BUG-20261126-001 起按登记口径——只计 test-cases.md 登记引用解析到的
// 用例（与检视报告「用例总数」同一口径），节内注明统计口径与失效引用；不再取整份测试
// 文件的 TAP 汇总（同文件里其他条目的用例不进统计）。「覆盖率」仅保留末尾原生覆盖率表，
// 且未覆盖行按本单关联提交的变更行过滤（4 反引号围栏——覆盖率表偶含 3 反引号不破围栏；
// text 语言标注等宽渲染）；人工反馈的元信息列表（生成时间/文件清单/命令/退出结果）仍不
// 进报告，条目归属由留痕提交主题承载。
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

// 标准错误输出原样保留。节序：先「用例统计」（登记口径逐用例统计），再「覆盖率」（原生
// 覆盖率表），最后「标准错误输出」。报告不记录生成日期，内容相同则跳过留痕提交。
// 口径注明与失效引用说明用普通段落（不进列表）：页面把每个列表折成一行统计，口径文字
// 不应混进统计项（与 item-report 页签断言一致）。
function f_reportText({ run, root, itemId, registrations }) {
  const scope = f_scopeUncovered(f_coverageTableOf(run.stdout), root, f_itemFirstTouch(root, itemId));
  const stats = f_registeredCaseStats(run.stdout, registrations);
  const statLines = [
    ['用例总数', stats.total],
    ['通过', stats.pass],
    ['失败', stats.fail],
    ['取消', stats.cancelled],
    ['跳过', stats.skipped],
  ].filter(([, v]) => v != null).map(([label, v]) => `- ${label}：${v}`);
  const notes = [];
  if (stats.absent.length) {
    // 登记用例缺席运行输出（命令启动失败 / 中断 / 未执行到）按总数计、不计通过失败，
    // 名单如实注明（design.md 方案 3：缺席注明）
    notes.push(`登记用例未在运行输出中匹配到结果行（未运行或无输出，不计通过/失败）：${stats.absent.slice(0, 5).join('、')}${stats.absent.length > 5 ? ` 等 ${stats.absent.length} 例` : ''}。`);
  }
  for (const ref of registrations.invalid) {
    notes.push(`无法解析的登记引用：\`${ref.path}\` 的 ${ref.method}（${ref.error}）——不计入用例统计。`);
  }
  return [
    '## 用例统计',
    '',
    '统计口径：按 test-cases.md 登记引用逐用例统计（未登记的用例不计入），与检视报告的用例总数同一口径。',
    '',
    ...statLines,
    ...(notes.length ? ['', ...notes] : []),
    '',
    '## 覆盖率',
    '',
    // diff coverage 汇总（用户口径）：本单新增行中被覆盖的比例；表为未覆盖行清单（只列
    // 存在未覆盖行的文件，两列：完整相对路径 | 本单新增行中的未覆盖行号）
    ...(scope.added ? [`- 本单新增行覆盖：${scope.added - scope.uncovered}/${scope.added}（${(((scope.added - scope.uncovered) / scope.added) * 100).toFixed(2)}%）`] : []),
    '',
    '````text',
    scope.table || '（无未覆盖行——本单新增行均已覆盖或无本单新增行）',
    '````',
    '',
    '## 标准错误输出',
    '',
    '````text',
    run.stderr || '（无）',
    '````',
    '',
  ].join('\n');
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
