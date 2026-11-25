// REQ-20261107-001 测试覆盖率页签报告生成：运行范围由服务端从条目 test-cases.md 的
// code-ref-js 引用解析（同文件去重），按 Node 内置覆盖率机制整体运行（node --test
// --experimental-test-coverage，与 npm run test:coverage 同口径，不用名称模式——文件内
// 全部用例参与）；覆盖率统计范围见 f_coverageExcludeArgs——排除 node_modules 依赖与
// 测试门面 litenvi-node 自身（报告不统计其他项目／门面代码），项目以真实路径显式引用
// 执行的源码按真实路径归属计入。报告为 Markdown，节序「用例统计 → 覆盖率（末尾原生覆盖
// 率表）→ 标准错误输出」（REQ-20261031-001），无标题与元信息列表（条目归属由留痕提交主题
// 承载，运行结果由输出本身呈现）；覆盖率节之后带一行执行日期（生成进程的本地年月日，
// REQ-20261110-001）。报告只呈现**本单新增代码行**的覆盖情况（未覆盖行清单 + 汇总行）：本单范围 =
// 每个文件「本单最早触达提交的父提交」到「工作区当前内容」的净新增代码行（见
// f_itemFirstTouch / f_netAddedCodeLines），范围外未覆盖行不显示。写入条目目录 coverage-report.md（页签按 Markdown 预览渲染），并经系统
// 内部 git 通道留痕提交（仅该文件 pathspec、只 commit 不 push；多次生成覆盖原文件后再次
// 提交，内容（含执行日期）无差异跳过——同一天内内容确定，重复生成通常走跳过路径，跨日
// 日期变化重新留痕）。命令退出码非 0 仍生成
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
// 最后「标准错误输出」，覆盖率节之后追加一行执行日期（REQ-20261110-001：报告组装时点的
// new Date() 本地年月日分量拼装，不经 toISOString 等 UTC 口径，避免东八区零点后差一天）；
// 报告内容（含执行日期）在同一天内确定——同日重复生成内容相同时由留痕通道按无差异跳过
// 提交，跨本地零点日期变化重新留痕。
function f_reportText({ run, root, itemId }) {
  const now = new Date(); // 经模块 Date 绑定取值：生产透传原生，测试经 register hook 注入 lite-timer 控制时钟
  const executionDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const scope = f_scopeUncovered(f_coverageTableOf(run.stdout), root, f_itemFirstTouch(root, itemId));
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
    // diff coverage 汇总（用户口径）：本单新增行中被覆盖的比例；表为未覆盖行清单（只列
    // 存在未覆盖行的文件，两列：完整相对路径 | 本单新增行中的未覆盖行号）
    ...(scope.added ? [`- 本单新增行覆盖：${scope.added - scope.uncovered}/${scope.added}（${(((scope.added - scope.uncovered) / scope.added) * 100).toFixed(2)}%）`] : []),
    '',
    '````text',
    scope.table || '（无未覆盖行——本单新增行均已覆盖或无本单新增行）',
    '````',
    '',
    // 执行日期（REQ-20261110-001）：独立一行，位置在覆盖率节之后、标准错误输出节之前
    `执行日期：${executionDate}`,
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
