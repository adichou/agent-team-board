// REQ-20261107-001 测试覆盖率页签报告生成：运行范围由服务端从条目 test-cases.md 的
// code-ref-js 引用解析（同文件去重），按 Node 内置覆盖率机制整体运行（node --test
// --experimental-test-coverage，与 npm run test:coverage 同口径，不用名称模式——文件内
// 全部用例参与）；覆盖率统计范围见 f_coverageExcludeArgs——排除 node_modules 依赖与
// 测试门面 litenvi-node 自身（报告不统计其他项目／门面代码），项目以真实路径显式引用
// 执行的源码按真实路径归属计入。报告为 Markdown，仅「运行输出」（末尾原生覆盖率表）与
// 「标准错误输出」两节——无标题与元信息列表（条目归属由留痕提交主题承载，运行结果由输出
// 本身呈现）；未覆盖行范围限定**本单变更代码**：按提交主题含条目单号的关联提交（diff-tree
// 取变更文件 + 父子 blob 行级 LCS 求新增行）过滤未覆盖行，范围外未覆盖行不显示，百分比
// 保持整文件口径。写入条目目录 coverage-report.md（页签按 Markdown 预览渲染），并经系统
// 内部 git 通道留痕提交（仅该文件 pathspec、只 commit 不 push；多次生成覆盖原文件后再次
// 提交，内容无差异跳过——两节内容确定，重复生成通常走跳过路径）。命令退出码非 0 仍生成
// 报告——覆盖率表在输出中；结果不改变条目状态，不替代全量测试与整体验收。
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { i_commitCoverageReport } from './git-flow.mjs';

const DEFAULT_TIMEOUT_MS = 600_000; // 覆盖率运行整个测试文件，超时上限高于单用例（case-run 120s）
const MAX_FILES = 50;

const f_COVERAGE_REPORT_NAME = 'coverage-report.md';

// 从条目 test-cases.md 提取 code-ref-js 围栏引用的测试文件（JSON path 字段、保序去重）；
// 缺文档或无有效引用时报错（路由层 400）。
function f_coverageFilesFromCasesDoc(itemDir) {
  let text = '';
  try {
    text = fs.readFileSync(path.join(itemDir, 'test-cases.md'), 'utf8');
  } catch {
    throw new Error('条目缺少 test-cases.md，无法确定覆盖率运行范围');
  }
  const files = [];
  const seen = new Set();
  for (const m of text.matchAll(/```code-ref-js[ \t]*\n([\s\S]*?)```/g)) {
    let ref = null;
    try { ref = JSON.parse(m[1]); } catch { continue; }
    if (!ref || typeof ref !== 'object' || Array.isArray(ref)) continue;
    if (typeof ref.path !== 'string' || !ref.path.trim()) continue;
    if (seen.has(ref.path)) continue;
    seen.add(ref.path);
    files.push(ref.path);
  }
  if (!files.length) throw new Error('test-cases.md 中没有 code-ref-js 引用，无法确定覆盖率运行范围');
  return files;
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

// 运行涉及的测试文件并生成、提交覆盖率报告。运行范围 = 条目 test-cases.md 的 code-ref-js
// 引用（服务端解析，保序去重后逐一经 resolve 校验落在项目根内）；输入非法（缺文档 / 无引用 /
// 越界 / 超上限）直接抛错（路由层 400），命令执行失败 / 超时 / 启动失败不抛错——结果如实
// 写入报告。deps 供测试注入替身。
export async function i_runCoverage({ root, itemDir, itemId }, deps = {}) {
  const spawnFn = deps.spawn || ((...args) => liteChildProcess.spawn(...args));
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const timers = deps.timers || { set: (fn, ms) => setTimeout(fn, ms), clear: (id) => clearTimeout(id) };
  const files = f_uniqueWithinRoot(root, f_coverageFilesFromCasesDoc(itemDir));
  const abs = files.map((rel) => path.resolve(root, rel));
  const args = ['--test', '--experimental-test-coverage', ...f_coverageExcludeArgs(), ...abs];
  const command = `node ${args.join(' ')}`;
  const started = Date.now();
  const run = await new Promise((resolve) => {
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let spawnError = null;
    let exitCode = null;
    let signal = null;
    let done = false;
    let child;
    try {
      child = spawnFn('node', args, { cwd: root, env: f_childEnv() });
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
  const i_report = f_reportText({ run, root, itemId });
  fs.writeFileSync(path.join(itemDir, f_COVERAGE_REPORT_NAME), i_report, 'utf8');
  const commit = i_commitCoverageReport({ projectRoot: root, itemId, itemDir, fileName: f_COVERAGE_REPORT_NAME });
  return {
    ok: true,
    exitCode: run.exitCode,
    timedOut: run.timedOut,
    spawnError: run.spawnError,
    durationMs: Date.now() - started,
    files,
    command,
    reportFile: f_COVERAGE_REPORT_NAME,
    stdout: run.stdout,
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
// 超限保守取整个中段——大文件罕见，宁可多报不漏报）；返回 1 起始的闭区间列表（新文件行号）。
// oldText 为 null 表示父提交无此文件（整文件新增）。
function f_addedLineRanges(oldText, newText) {
  const newLines = String(newText ?? '').replace(/\n$/, '').split('\n');
  if (!newLines.length || (newLines.length === 1 && newLines[0] === '')) return [];
  if (oldText === null) return [[1, newLines.length]];
  const oldLines = String(oldText).replace(/\n$/, '').split('\n');
  let prefix = 0;
  while (prefix < oldLines.length && prefix < newLines.length && oldLines[prefix] === newLines[prefix]) prefix++;
  let sOld = oldLines.length;
  let sNew = newLines.length;
  while (sOld > prefix && sNew > prefix && oldLines[sOld - 1] === newLines[sNew - 1]) { sOld--; sNew--; }
  const oldMid = sOld - prefix;
  const newMid = sNew - prefix;
  if (!newMid) return [];
  if (!oldMid) return [[prefix + 1, sNew]];
  if (oldMid * newMid > 4_000_000) return [[prefix + 1, sNew]];
  const width = newMid + 1;
  const dp = new Int32Array((oldMid + 1) * width);
  for (let i = 1; i <= oldMid; i++) {
    for (let j = 1; j <= newMid; j++) {
      dp[i * width + j] = oldLines[prefix + i - 1] === newLines[prefix + j - 1]
        ? dp[(i - 1) * width + j - 1] + 1
        : Math.max(dp[(i - 1) * width + j], dp[i * width + j - 1]);
    }
  }
  const added = [];
  let i = oldMid;
  let j = newMid;
  while (i > 0 && j > 0) {
    if (oldLines[prefix + i - 1] === newLines[prefix + j - 1]) { i--; j--; continue; }
    if (dp[(i - 1) * width + j] >= dp[i * width + j - 1]) i--;
    else { added.push(prefix + j); j--; }
  }
  while (j > 0) { added.push(prefix + j); j--; }
  added.sort((a, b) => a - b);
  const ranges = [];
  for (const n of added) {
    const last = ranges[ranges.length - 1];
    if (last && n <= last[1] + 1) last[1] = Math.max(last[1], n);
    else ranges.push([n, n]);
  }
  return ranges;
}

// 条目关联提交的变更行（人工反馈：未覆盖行范围限定本单变更代码）：git log 按提交主题含
// 条目单号取关联提交（≤50 个；merge 无路径输出自然跳过），逐提交 diff-tree --root 取变更
// 文件、show <rev>:<path> 读父子 blob，行级 LCS 求新增行并按文件聚合（绝对路径键）。
// 非 git 仓库 / 无关联提交返回空表（未覆盖行整体清空——无本单变更即无可展示范围）。
function f_commitScope(root, itemId, limit = 50) {
  const changed = new Map();
  const log = liteChildProcess.spawnSync('git', ['log', '--format=%H%x00%s'], { cwd: root, encoding: 'utf8' });
  if (log.status !== 0) return changed;
  const hashes = String(log.stdout || '').split('\n').filter(Boolean)
    .map((line) => { const [hash, subject] = line.split('\0'); return { hash, subject }; })
    .filter((c) => c.subject.includes(itemId))
    .slice(0, limit)
    .map((c) => c.hash);
  for (const hash of hashes) {
    const tree = liteChildProcess.spawnSync('git', ['diff-tree', '--root', '--no-commit-id', '--name-only', '-r', hash], { cwd: root, encoding: 'utf8' });
    if (tree.status !== 0) continue;
    const parents = liteChildProcess.spawnSync('git', ['show', hash, '--format=%P', '-s'], { cwd: root, encoding: 'utf8' });
    const parent = String(parents.stdout || '').trim().split(' ').filter(Boolean)[0] || null;
    for (const rel of String(tree.stdout || '').split('\n').filter(Boolean)) {
      const cur = liteChildProcess.spawnSync('git', ['show', `${hash}:${rel}`], { cwd: root, encoding: 'utf8' });
      if (cur.status !== 0) continue; // 本提交删除的文件：无新增行
      let oldText = null; // null = 父提交无此文件（新增），整文件计入
      if (parent) {
        const old = liteChildProcess.spawnSync('git', ['show', `${parent}:${rel}`], { cwd: root, encoding: 'utf8' });
        oldText = old.status === 0 ? String(old.stdout) : null;
      }
      const ranges = f_addedLineRanges(oldText, String(cur.stdout));
      if (!ranges.length) continue;
      const abs = path.resolve(root, rel);
      changed.set(abs, [...changed.get(abs) || [], ...ranges]);
    }
  }
  return changed;
}

// 覆盖率表未覆盖行按本单变更行过滤：覆盖率表为缩进树（目录行无百分比、文件行有 line%），
// 还原每行文件路径（'..' 段照常爬升后 resolve 出绝对路径，与变更表绝对路径键匹配），把
// 文件行「未覆盖行」列与本单变更行求交——范围外未覆盖行不显示。表头 / 分隔线 / all files
// 汇总行不动；百分比列保持整文件口径（本功能只收敛未覆盖行范围）。
function f_scopeUncovered(table, root, changed) {
  const stack = [];
  return String(table ?? '').split('\n').map((line) => {
    if (!line.startsWith('# ') || !line.includes('|')) return line;
    const parts = line.split('|');
    const rawName = parts[0].slice(2);
    const name = rawName.trim();
    if (name === 'file' || name === 'all files' || /^[ -]+$/.test(name)) return line;
    const depth = rawName.length - rawName.trimStart().length;
    while (stack.length && stack[stack.length - 1].depth >= depth) stack.pop();
    if (parts[1] === undefined || parts[1].trim() === '') {
      stack.push({ depth, name });
      return line;
    }
    const uncovered = (parts[4] ?? '').trim();
    if (!uncovered) return line;
    if (!changed.size) return f_renderUncoveredRow(parts, '');
    const rel = [...stack.map((d) => d.name), name].join('/');
    const ranges = changed.get(path.resolve(root, rel));
    if (!ranges) return f_renderUncoveredRow(parts, '');
    const kept = [];
    for (const m of uncovered.matchAll(/(\d+)(?:-(\d+))?/g)) {
      const s = Number(m[1]);
      const e = Number(m[2] ?? m[1]);
      for (const [cs, ce] of ranges) {
        const lo = Math.max(s, cs);
        const hi = Math.min(e, ce);
        if (lo <= hi) kept.push([lo, hi]);
      }
    }
    kept.sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const [s, e] of kept) {
      const last = merged[merged.length - 1];
      if (last && s <= last[1] + 1) last[1] = Math.max(last[1], e);
      else merged.push([s, e]);
    }
    return f_renderUncoveredRow(parts, merged.map(([s, e]) => (s === e ? String(s) : `${s}-${e}`)).join(' '));
  }).join('\n');
}

// 未覆盖行列重渲染：保留原列宽（按原文本宽度右补齐），表格对齐不因过滤错乱。
function f_renderUncoveredRow(parts, text) {
  const width = Math.max(parts[4]?.length ?? 1, text.length + 1);
  parts[4] = ` ${text}`.padEnd(width);
  return parts.join('|');
}

// 报告正文（Markdown，REQ-20261031-001 起节序为「用例统计 → 覆盖率 → 标准错误输出」）：
// 「用例统计」来自 TAP 尾部汇总行（先统计，后覆盖率情况——评审报告第一块的阅读顺序）；
// 「覆盖率」仅保留末尾原生覆盖率表，且未覆盖行按本单关联提交的变更行过滤（4 反引号围栏——
// 覆盖率表偶含 3 反引号不破围栏；text 语言标注等宽渲染）；人工反馈的元信息列表（生成时间/
// 文件清单/命令/退出结果）仍不进报告，条目归属由留痕提交主题承载。
// 私有：TAP 汇总统计——node:test 的 TAP 尾部汇总行（# tests / # pass / # fail / #
// cancelled / # skipped），缺失的维度不显示（如 --test 只跑部分文件时无全量口径）。
function f_tapStatsOf(stdout) {
  const pick = (re) => {
    const m = re.exec(stdout);
    return m ? Number(m[1]) : null;
  };
  return {
    total: pick(/# tests (\d+)/),
    pass: pick(/# pass (\d+)/),
    fail: pick(/# fail (\d+)/),
    cancelled: pick(/# cancelled (\d+)/),
    skipped: pick(/# skipped (\d+)/),
  };
}

// 标准错误输出原样保留。节序：先「用例统计」（TAP 汇总），再「覆盖率」（原生覆盖率表），
// 最后「标准错误输出」；三节内容确定（不含时间等变量），重复生成内容相同时由留痕通道按
// 无差异跳过提交。
function f_reportText({ run, root, itemId }) {
  const table = f_scopeUncovered(f_coverageTableOf(run.stdout), root, f_commitScope(root, itemId));
  const stats = f_tapStatsOf(run.stdout);
  const statLines = [
    ['用例总数', stats.total],
    ['通过', stats.pass],
    ['失败', stats.fail],
    ['取消', stats.cancelled],
    ['跳过', stats.skipped],
  ].filter(([, v]) => v != null).map(([label, v]) => `- ${label}：${v}`);
  return [
    '## 用例统计',
    '',
    ...(statLines.length ? statLines : ['- （命令输出未含用例统计）']),
    '',
    '## 覆盖率',
    '',
    '````text',
    table || '（无）',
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
