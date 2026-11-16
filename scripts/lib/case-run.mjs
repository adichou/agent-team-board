// REQ-20261107-001 JS 单用例真实运行：node --test --test-name-pattern 精确匹配当前用例。
// 命令形态 node --test --test-name-pattern <精确匹配表达式> <测试文件>，argv 直传不经 shell，
// cwd 为看板当前所选项目根，经 lite-child_process 门面（lite 世界可模拟、真实世界真执行）。
// 成功判定（不能仅凭退出码 0）：exitCode === 0 且 stdout 顶层 TAP 存在 ok 行、名称经 TAP 反转义
// 后与实际用例名精确相等、且无 # SKIP / # TODO 指令——未匹配（仅文件级包装 ok 行）、跳过、
// todo、模块加载失败均不构成有效通过。结果不改变条目状态，不替代全量测试。
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import path from 'node:path';
import { i_resolveCaseRef } from './case-source.mjs';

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

// 运行当前用例。返回 ok:true 的结构化结果（passed 判定、退出结果、输出与命令），或 ok:false
//（目标解析失败 / 方法无法对应 Node 用例——此时不执行任何命令）。deps 供测试注入替身。
export async function i_runCase({ root, path: rel, method }, deps = {}) {
  const spawnFn = deps.spawn || ((...args) => liteChildProcess.spawn(...args));
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timers = deps.timers || { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };
  const resolved = i_resolveCaseRef({ root, path: rel, method, lang: 'js' });
  if (!resolved.ok) return { ok: false, phase: 'resolve', error: resolved.error };
  if (!resolved.runnable || !resolved.caseName) {
    return { ok: false, phase: 'runnable', error: '方法无法对应到 Node 测试用例（缺少具名 test()/it() 注册）' };
  }
  const pattern = `^${f_escapeRegExp(resolved.caseName)}$`;
  const abs = path.resolve(root, rel);
  const command = `node --test --test-name-pattern ${pattern} ${abs}`;
  const started = Date.now();
  return await new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let spawnError = null;
    let exitCode = null;
    let signal = null;
    let done = false;
    let child;
    try {
      child = spawnFn('node', ['--test', '--test-name-pattern', pattern, abs], { cwd: root, env: f_childEnv() });
    } catch (e) {
      resolve(f_result({ passed: false, caseName: resolved.caseName, pattern, command, started, spawnError: f_errText(e) }));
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
      const passed = exitCode === 0 && spawnError == null && !timedOut && f_tapPassed(stdout, resolved.caseName);
      resolve(f_result({ passed, exitCode, signal, caseName: resolved.caseName, pattern, command, stdout, stderr, started, timedOut, spawnError }));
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
