// REQ-20261107-001 JS 单用例真实运行：node --test --test-name-pattern 精确匹配当前用例。
// 命令形态 node --test --test-name-pattern <精确匹配表达式> <测试文件>，argv 直传不经 shell，
// cwd 为看板当前所选项目根，经 lite-child_process 门面（lite 世界可模拟、真实世界真执行）。
// 成功判定（不能仅凭退出码 0）：exitCode === 0 且 stdout 顶层 TAP 存在 ok 行、名称经 TAP 反转义
// 后与实际用例名精确相等、且无 # SKIP / # TODO 指令——未匹配（仅文件级包装 ok 行）、跳过、
// todo、模块加载失败均不构成有效通过。结果不改变条目状态，不替代全量测试。
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
// 定时器显式走 lite-timer 门面（REQ-20261212-004）：未 t_mock 时原样转发原生，测试冻结时钟后由测试推进。
import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs';
import path from 'node:path';
import { i_resolveCaseRef, i_swiftTestMethods } from './case-source.mjs';
import { i_swiftFilterArg, i_swiftTestTargetOf } from './swift-cases.mjs';
// REQ-20261216-012 SPEC-03：条目测试卡的单方法运行与「运行整个文件」按受检目录的 Swift 执行
// 模式路由——V1 `swift test --filter 目标.方法`，V2 `swift package --disable-sandbox atb-lintest
// --filter 目标.方法`（逐方法一条命令、通过判定与执行记录核对口径两种模式一致）。
import { i_swiftModeOf, i_swiftRangeArgsOf, i_swiftLabel, i_swiftRangeExecuted } from './swift-mode.mjs';
import { i_tsTestRunnerOf } from './ts-cases.mjs';

const DEFAULT_TIMEOUT_MS = 120_000;

// 用例名的正则精确转义（--test-name-pattern 模式用）：^ 与 $ 锚定由调用方拼接。
function f_escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// TAP 名称反转义（单趟扫描防 \\# 误判）：\\ → \，\# → #，其余转义保持原样。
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

// REQ-20261203-001 单用例运行入口按文件类型选择运行器：普通 Python 脚本无法精确选中单个
// 用例，点单用例（不带 wholeFile）时返回明确失败提示且不执行任何命令、不自动跑整文件；
// 显式 wholeFile: true（「运行整个文件」操作）按文件类型选运行器整文件执行——`.py` 用声明的
// Python 命令（deps.pythonCommand，缺省 python3）运行整个文件并据实判定（退出码 0 为通过，
// 不带 JS 的 --test-name-pattern 过滤参数）；JS 用例维持原有精确单用例运行（wholeFile 不改变
// JS 口径，精确运行严格优于整文件）。Swift 用例（BUG-20261215-018）复用合回验证既有装配：
// 单跑先经引用解析定位方法（失败不执行命令），按目标推导与字面量实参执行 swift test --filter；
// 整文件跑按文件枚举全部测试方法逐方法一条命令。
// REQ-20261216-009 TypeScript 用例（.ts）：经引用解析定位具名用例（解析装配与 JS 同源），
// 运行器按 ts-cases 的唯一装配推导——任务设置显式声明（deps.tsTestCommand）优先，清单声明
// tsx 时按默认形态 `node --import tsx --test` 执行（保留 --test-name-pattern 过滤参数，项目根
// 执行，TAP 判定口径不变）；缺加载器时按「无法运行」明确报错（点名 tsx 与受影响文件）、不执行
// 任何命令；整文件跑同运行器不带过滤参数。deps 供测试注入替身（testDirs / swiftTargets /
// tsTestCommand 为任务设置 testing 分区声明，供 Swift 目标推导与 TS 运行器装配）。
export async function i_runCase({ root, path: rel, method, wholeFile = false }, deps = {}) {
  const spawnFn = deps.spawn || ((...args) => liteChildProcess.spawn(...args));
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timers = deps.timers || { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };
  const abs = path.resolve(root, rel);
  const ext = path.extname(abs).toLowerCase();
  const started = Date.now();
  if (ext === '.py') {
    if (!wholeFile) {
      return { ok: false, phase: 'resolve', error: '此脚本不支持单用例运行：Python 脚本无法精确选中单个用例，请使用「运行整个文件」' };
    }
    const pythonCommand = typeof deps.pythonCommand === 'string' && deps.pythonCommand.trim() ? deps.pythonCommand.trim() : 'python3';
    return await f_runWholeFile({ root, abs, command: pythonCommand, args: [abs], timeoutMs, timers, spawnFn, started, method });
  }
  if (ext === '.swift') {
    return await f_runSwiftCase({
      root, rel, abs, method, wholeFile, timeoutMs, timers, spawnFn, started,
      testDirs: deps.testDirs, swiftTargets: deps.swiftTargets,
    });
  }
  const resolved = i_resolveCaseRef({ root, path: rel, method, lang: 'js' });
  if (!resolved.ok) return { ok: false, phase: 'resolve', error: resolved.error };
  if (!resolved.runnable || !resolved.caseName) {
    return { ok: false, phase: 'runnable', error: '方法无法对应到 Node 测试用例（缺少具名 test()/it() 注册）' };
  }
  const pattern = `^${f_escapeRegExp(resolved.caseName)}$`;
  if (ext === '.ts') {
    const runner = i_tsTestRunnerOf(root, { tsTestCommand: deps.tsTestCommand });
    if (!runner.available) {
      return { ok: false, phase: 'loader', error: `${runner.error}。受影响文件：${rel}` };
    }
    const baseArgs = wholeFile ? [...runner.args] : [...runner.args, '--test-name-pattern', pattern];
    return f_spawnNodeTest({ root, command: runner.command, baseArgs, target: abs, caseName: wholeFile ? method : resolved.caseName, pattern: wholeFile ? null : pattern, timeoutMs, timers, spawnFn, started });
  }
  return f_spawnNodeTest({ root, command: 'node', baseArgs: ['--test', '--test-name-pattern', pattern], target: abs, caseName: resolved.caseName, pattern, timeoutMs, timers, spawnFn, started });
}

// 私有：node --test 精确单用例执行（JS 与 TS 共用同一执行与 TAP 判定装配）：baseArgs 承载
// 运行器形态差异（JS 为 --test --test-name-pattern；TS 前置加载器实参），argv 直传不经 shell，
// cwd 为项目根；通过判定 = 退出码 0 且 stdout 顶层 TAP 存在名称精确相等的 ok 行、无 SKIP/TODO
// 指令（wholeFile 整文件形态没有单用例匹配语义，按退出码据实判定）。
function f_spawnNodeTest({ root, command, baseArgs, target, caseName, pattern, timeoutMs, timers, spawnFn, started }) {
  const args = [...baseArgs, target];
  const commandText = [command, ...args].join(' ');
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
      child = spawnFn(command, args, { cwd: root, env: f_childEnv() });
    } catch (e) {
      resolve(f_result({ passed: false, caseName, pattern, command: commandText, started, spawnError: f_errText(e) }));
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
      const passed = exitCode === 0 && spawnError == null && !timedOut && (pattern == null || f_tapPassed(stdout, caseName));
      resolve(f_result({ passed, exitCode, signal, caseName, pattern, command: commandText, stdout, stderr, started, timedOut, spawnError }));
    };
    if (child.stdout && typeof child.stdout.on === 'function') child.stdout.on('data', (c) => { stdout += String(c); });
    if (child.stderr && typeof child.stderr.on === 'function') child.stderr.on('data', (c) => { stderr += String(c); });
    child.on('error', (e) => { spawnError = f_errText(e); finish(); });
    child.on('close', (code, sig) => { exitCode = code; signal = sig; finish(); });
  });
}

function f_result({ passed, exitCode = null, signal = null, caseName, pattern, command, stdout = '', stderr = '', started, timedOut = false, spawnError }) {
  return { ok: true, passed, exitCode, signal, caseName, pattern, command, stdout, stderr, durationMs: Date.now() - started, timedOut, spawnError };
}

// 私有：整文件运行（REQ-20261203-001 wholeFile 形态）：按文件类型选定的运行器整文件执行，
// passed 只看退出码（整文件没有单用例 TAP 顶层匹配语义），超时按同口径终止并判不通过。
function f_runWholeFile({ root, abs, command, args, timeoutMs, timers, spawnFn, started, method }) {
  const commandText = [command, ...args].join(' ');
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
      child = spawnFn(command, args, { cwd: root, env: f_childEnv() });
    } catch (e) {
      resolve(f_result({ passed: false, caseName: method, pattern: null, command: commandText, started, spawnError: f_errText(e) }));
      return;
    }
    const timer = timers.set(() => {
      timedOut = true;
      try { child.kill('SIGKILL'); } catch (error) { console.warn(`超时终止发送失败（忽略）：${error.message}`); }
      finish();
    }, timeoutMs);
    const finish = () => {
      if (done) return;
      done = true;
      timers.clear(timer);
      const passed = exitCode === 0 && spawnError == null && !timedOut;
      resolve(f_result({ passed, exitCode, signal, caseName: method, pattern: null, command: commandText, stdout, stderr, started, timedOut, spawnError }));
    };
    if (child.stdout && typeof child.stdout.on === 'function') child.stdout.on('data', (c) => { stdout += String(c); });
    if (child.stderr && typeof child.stderr.on === 'function') child.stderr.on('data', (c) => { stderr += String(c); });
    child.on('error', (e) => { spawnError = f_errText(e); finish(); });
    child.on('close', (code, sig) => { exitCode = code; signal = sig; finish(); });
  });
}

// 私有：Swift 用例运行（BUG-20261215-018，装配与合回验证 REQ-20261215-002 同源，不新造第二套
// 命令形态）：单跑先经 i_resolveCaseRef(lang:'swift') 定位方法（定位失败按既有错误口径返回、
// 不执行任何命令），再按 i_swiftTestTargetOf 推导测试目标（Package.swift 声明 → 任务设置
// swiftTargets → testDirs → Tests/ 缺省约定）、i_swiftFilterArg 构造「目标.方法」字面量实参
//（不加锚点、不转义正则），按受检目录模式路由逐方法范围入口（REQ-20261216-012 SPEC-03：V1
// swift test --filter、V2 swift package --disable-sandbox atb-lintest --filter，cwd 为项目根）；
// passed 判定 = 退出码 0 且 i_swiftCaseExecuted 确认输出中有该方法 ✔/✘ 执行记录（零匹配不假
// 通过，两种模式同一口径）。
// 整文件跑（wholeFile）沿用「运行整个文件」不依赖方法解析的既有口径，先 i_swiftTestMethods
// 枚举文件内全部测试方法（登记检查同一识别口径），逐方法一条范围命令（与合回验证「每个
// 登记方法一条命令」同形态），全部通过才判通过；枚举不到方法时返回明确提示、不执行命令。
// 任一方法失败整体判失败（其余方法继续执行）；超时或 swift 启动失败（无工具链）按不通过
// 如实返回并终止剩余方法，不伪装通过。
async function f_runSwiftCase({ root, rel, abs, method, wholeFile, timeoutMs, timers, spawnFn, started, testDirs, swiftTargets }) {
  let methods = [method];
  if (wholeFile) {
    let source = null;
    try { source = fs.readFileSync(abs, 'utf8'); } catch {
      return { ok: false, phase: 'resolve', error: `未找到文件：${rel}` };
    }
    methods = i_swiftTestMethods(source);
    if (!methods.length) return { ok: false, phase: 'resolve', error: '文件中未发现测试方法' };
  } else {
    const resolved = i_resolveCaseRef({ root, path: rel, method, lang: 'swift' });
    if (!resolved.ok) return { ok: false, phase: 'resolve', error: resolved.error };
  }
  const target = i_swiftTestTargetOf(rel, { root, testDirs, swiftTargets });
  // 运行器按受检目录（root）的清单判定 Swift 执行模式（REQ-20261216-012 SPEC-03）；非 SwiftPM
  // 目录沿 V1 形态（既有行为）。
  const swiftMode = i_swiftModeOf(root);
  const mode = swiftMode.swiftpm ? swiftMode.mode : 'v1';
  const runs = [];
  for (const name of methods) {
    const run = await f_spawnSwiftFilter({ root, method: name, filter: i_swiftFilterArg(target, name), mode, timeoutMs, timers, spawnFn, started });
    runs.push(run);
    if (run.timedOut || run.spawnError != null) break; // 超时 / 启动失败：终止剩余方法，按不通过收口
  }
  const failed = runs.find((run) => !run.passed);
  return f_result({
    passed: runs.every((run) => run.passed),
    exitCode: (failed ?? runs[runs.length - 1]).exitCode,
    signal: failed ? failed.signal : null,
    caseName: method,
    pattern: null,
    command: runs.map((run) => run.command).join('\n'),
    stdout: runs.map((run) => run.stdout).join(''),
    stderr: runs.map((run) => run.stderr).join(''),
    started,
    timedOut: runs.some((run) => run.timedOut),
    spawnError: (runs.find((run) => run.spawnError != null) || {}).spawnError ?? null,
  });
}

// 私有：单条 swift 范围执行的运行与据实判定（同步等待单条命令收口）。返回 passed、退出
// 结果与输出；命令形态按模式路由（REQ-20261216-012 SPEC-03）：V1 swift test --filter <字面量>、
// V2 swift package --disable-sandbox atb-lintest --filter <字面量>，cwd 为项目根，与合回验证同源。
function f_spawnSwiftFilter({ root, method, filter, mode, timeoutMs, timers, spawnFn, started }) {
  const args = i_swiftRangeArgsOf(mode, filter);
  const command = i_swiftLabel(args);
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
      child = spawnFn('swift', args, { cwd: root, env: f_childEnv() });
    } catch (e) {
      resolve({ passed: false, exitCode: null, signal: null, command, stdout: '', stderr: '', timedOut: false, spawnError: f_errText(e) });
      return;
    }
    const timer = timers.set(() => {
      timedOut = true;
      try { child.kill('SIGKILL'); } catch (error) { console.warn(`超时终止发送失败（忽略）：${error.message}`); }
      finish();
    }, timeoutMs);
    const finish = () => {
      if (done) return;
      done = true;
      timers.clear(timer);
      // 零匹配不假通过（REQ-20261215-002 SPEC-02-3 同口径）：退出码 0 但输出无该方法执行记录仍判
      // 失败（V2 插件范围执行的已执行证据口径见 i_swiftRangeExecuted）
      const executed = i_swiftRangeExecuted(`${stdout}\n${stderr}`, method, mode);
      resolve({ passed: exitCode === 0 && spawnError == null && !timedOut && executed, exitCode, signal, command, stdout, stderr, timedOut, spawnError });
    };
    if (child.stdout && typeof child.stdout.on === 'function') child.stdout.on('data', (c) => { stdout += String(c); });
    if (child.stderr && typeof child.stderr.on === 'function') child.stderr.on('data', (c) => { stderr += String(c); });
    child.on('error', (e) => { spawnError = f_errText(e); finish(); });
    child.on('close', (code, sig) => { exitCode = code; signal = sig; finish(); });
  });
}

function f_errText(e) {
  return e instanceof Error ? e.message : String(e);
}

// 子进程环境剔除测试运行器上下文标记：套件内经 runCase 再起 node --test 时，继承的
// NODE_TEST_CONTEXT 会让子进程误判为嵌套测试运行而跳过文件（实测 Node 22.12）。
function f_childEnv() {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (key === 'NODE_TEST_CONTEXT') continue;
    env[key] = value;
  }
  return env;
}

// TAP 顶层（非缩进）ok/not ok 行解析：名称含 # SKIP / # TODO 指令时不算有效通过。
function f_parseTapRow(line) {
  const m = /^(ok|not ok) \d+ - (.*)$/.exec(line);
  if (!m) return null;
  const dm = /^(.*?)(?: # (SKIP|TODO)\b.*)?$/.exec(m[2]);
  return { status: m[1], name: f_unescapeTapName(dm[1]), directive: !!dm[2] };
}

function f_tapPassed(stdout, caseName) {
  const rows = String(stdout).split('\n').map(f_parseTapRow);
  const row = rows.find((r) => r && r.name === caseName);
  return !!row && row.status === 'ok' && !row.directive;
}
