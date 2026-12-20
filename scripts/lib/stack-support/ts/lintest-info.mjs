// REQ-20261218-005 TS 栈 lintest-info：TypeScript 的 lint 与测试命令模板（README SPEC-07）。
// 命令在 JS 栈基础上加 `--import tsx`（回退全量与覆盖率模板同理）；testOne 优先使用任务设置
// settings.tsTestCommand（README SPEC-11 项目覆盖），其次按清单是否声明 tsx 推断，都没有时
// 返回「无法运行」并点名 tsx；testAll、lintestAllWithCoverage 同口径——清单有 test 脚本用脚本，
// 没有回退内置命令（TS 加 --import tsx），只有根本无法构成命令（TS 缺 tsx）时才报「无法运行」。
// 输出解析与 JS 同为 TAP 格式（复用 JS 栈的 i_parseResults）。
// 原 scripts/lib/ts-cases.mjs 的运行器推导与路径判定（SPEC-08）搬进本栈目录：
// i_tsTestRunnerOf / i_isTsTestFilePath 沿既有口径导出，供包内协作调用。
// REQ-20261218-011：模块导出统一 i_ 前缀（包内协作）——由 lang-router 静态导入并装配成
// 裸名方法的栈对象，取消运行时动态加载（人工决策 2026-12-18）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { i_parseResults, i_extractCoverageTable, i_coverageExcludeArgs } from '../js/lintest-info.mjs';

// 内部导出：栈文件版本。
export const i_version = 1;

// 内部导出：读输出（README SPEC-02）：TS 运行器输出同为 TAP，复用 JS 栈解析。
export { i_parseResults };

// 内部导出（REQ-20261218-006 SPEC-01）：覆盖率表提取——TS 用例经 node:test 运行，输出同为
// node:test 覆盖率表，提取口径与 JS 栈一致（复用 JS 栈实现）。
export { i_extractCoverageTable };

// 私有：显式声明的 TypeScript 测试命令拆分（命令 + 实参数组）：按连续空白切分，不经 shell、
// 不支持引号包裹含空格路径；声明为空 / 全空白返回 null（跟随清单推断）。
function f_tsTestCommandParts(declared) {
  const parts = String(declared ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  return { command: parts[0], args: parts.slice(1) };
}

// 私有：项目清单是否声明 tsx（dependencies 或 devDependencies 任一即可）：package.json 缺失
// 或损坏按未声明处理，不在装配层放大故障。
function f_manifestDeclaresTsx(root) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const deps = { ...manifest.dependencies, ...manifest.devDependencies };
    return Object.hasOwn(deps, 'tsx');
  } catch {
    return false;
  }
}

// 私有：TS 运行器装配（README SPEC-07 / SPEC-11 唯一事实源）：任务设置 tsTestCommand 显式
// 声明优先，清单声明 tsx 时按默认形态 `node --import tsx --test`，都不可用返回 null——
// 由模板统一返回 unavailable 并点名 tsx 与两条声明路径。
function f_tsRunnerOf(root, settings = {}) {
  const declared = f_tsTestCommandParts(settings.tsTestCommand);
  if (declared) return declared;
  if (f_manifestDeclaresTsx(root)) return { command: 'node', args: ['--import', 'tsx', '--test'] };
  return null;
}

function f_tsUnavailableReason() {
  return '缺少 tsx 加载器，无法运行 TypeScript 用例：项目清单（package.json dependencies / devDependencies）未声明 tsx，任务设置「测试运行器」也未声明 TypeScript 测试命令。请先在项目清单声明 tsx，或在任务设置声明 TypeScript 测试命令（如 node --import tsx --test）';
}

// 私有：测试文件路径安全检查（README SPEC-12）：文件必须位于项目根内，根外路径拒绝执行。
function f_safeRelFile(root, file) {
  const rootAbs = path.resolve(root);
  const abs = path.resolve(rootAbs, String(file ?? ''));
  if (abs !== rootAbs && !abs.startsWith(rootAbs + path.sep)) return null;
  return path.relative(rootAbs, abs).replace(/\\/g, '/');
}

// 私有：用例名的正则精确转义（--test-name-pattern 模式用）。
function f_escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 私有：清单脚本行拆成 { command, args }（不经 shell）；空脚本行返回 null。
function f_scriptStep(line) {
  const parts = String(line ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  return { command: parts[0], args: parts.slice(1) };
}

// 私有：清单 scripts 分区（缺失或损坏返回空对象）。
function f_manifestScripts(root) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    return manifest && typeof manifest.scripts === 'object' && manifest.scripts ? manifest.scripts : {};
  } catch {
    return {};
  }
}

// 内部导出：只跑静态检查（README SPEC-05 / SPEC-07）：清单有 lint 脚本才有，没有 unavailable；
// 有 lint 脚本时返回 `npm run lint` 形态（BUG-20261219-016：与 JS 栈同口径——eslint 这类只装在
// 项目本地的命令直启会 spawn ENOENT，经 npm 执行由 npm 把 node_modules/.bin 加进子进程 PATH）。
export function i_lint({ root } = {}) {
  const step = f_scriptStep(f_manifestScripts(root).lint);
  if (!step) return { unavailable: true, reason: '项目清单（package.json scripts）没有声明 lint 脚本，本栈此项目不执行静态检查；需要 lint 时请在清单声明 lint 脚本' };
  return { command: 'npm', args: ['run', 'lint'] };
}

// 内部导出：跑单条用例（README SPEC-07 TS）：运行器按声明优先推导，保留精确 --test-name-pattern
// 过滤；缺 tsx 时 unavailable 并点名 tsx（README SPEC-07 / SPEC-11）。
export function i_testOne({ root, file, method, settings } = {}) {
  const rel = f_safeRelFile(root, file);
  if (!rel) return { unavailable: true, reason: `测试文件不在项目根内，拒绝执行：${file}（文件路径必须位于项目根内）` };
  const runner = f_tsRunnerOf(root, settings);
  if (!runner) return { unavailable: true, reason: f_tsUnavailableReason() };
  const pattern = `^${f_escapeRegExp(method)}$`;
  return { command: runner.command, args: [...runner.args, '--test-name-pattern', pattern, rel] };
}

// 内部导出：跑整个测试文件（README SPEC-07 TS）：同一运行器、不带过滤参数。
export function i_testFile({ root, file, settings } = {}) {
  const rel = f_safeRelFile(root, file);
  if (!rel) return { unavailable: true, reason: `测试文件不在项目根内，拒绝执行：${file}（文件路径必须位于项目根内）` };
  const runner = f_tsRunnerOf(root, settings);
  if (!runner) return { unavailable: true, reason: f_tsUnavailableReason() };
  return { command: runner.command, args: [...runner.args, rel] };
}

// 内部导出：全量测试（README SPEC-07）：清单有 test 脚本用脚本，没有回退内置命令（TS 加
// --import tsx）；缺 tsx 且无脚本时无法构成命令，unavailable 点名 tsx。
export function i_testAll({ root, settings } = {}) {
  const scriptStep = f_scriptStep(f_manifestScripts(root).test);
  if (scriptStep) return scriptStep;
  const runner = f_tsRunnerOf(root, settings);
  if (!runner) return { unavailable: true, reason: f_tsUnavailableReason() };
  return runner;
}

// 内部导出：lint → 全量测试（README SPEC-03 / SPEC-05）：没有 lint 脚本时不含 lint 步骤。
export function i_lintestAll({ root, settings } = {}) {
  const steps = [];
  const lintStep = f_scriptStep(f_manifestScripts(root).lint);
  if (lintStep) steps.push(lintStep);
  steps.push(i_testAll({ root, settings }));
  return steps;
}

// 内部导出：lint → 带覆盖率的全量测试（README SPEC-07，人工作答回填）：不要求清单配置覆盖率
// 脚本，以内置命令加 --experimental-test-coverage 执行（TS 加 --import tsx）；缺 tsx 且无
// lint 之外无法构成测试命令时 unavailable 点名 tsx。
export function i_lintestAllWithCoverage({ root, settings } = {}) {
  const steps = [];
  const lintStep = f_scriptStep(f_manifestScripts(root).lint);
  if (lintStep) steps.push(lintStep);
  const runner = f_tsRunnerOf(root, settings);
  if (!runner) return { unavailable: true, reason: f_tsUnavailableReason() };
  steps.push({ command: runner.command, args: [...runner.args, '--experimental-test-coverage'] });
  return steps;
}

// ─── 覆盖率能力（REQ-20261218-006 SPEC-01 / SPEC-03 / SPEC-05，可选方法不进门禁必选表）───

// 内部导出：覆盖率运行命令（REQ-20261218-006 SPEC-03 / SPEC-05）：运行器推导与 testOne /
// testFile 同口径（任务设置声明优先、清单 tsx 推断、都不可用 unavailable 点名 tsx），在内置
// 命令上加 --experimental-test-coverage 与覆盖率统计范围排除旗标（复用 JS 栈同一事实源）。
// files 为项目根相对测试文件路径数组（定向运行引用文件，条目覆盖率用），省略时全量运行
//（定时覆盖率全项目范围用）；文件越出项目根按既有模板口径返回 unavailable（README SPEC-12）。
export function i_coverageRun({ root, files, settings } = {}) {
  const rels = [];
  for (const file of Array.isArray(files) ? files : []) {
    const rel = f_safeRelFile(root, file);
    if (!rel) return { unavailable: true, reason: `测试文件不在项目根内，拒绝执行：${file}（文件路径必须位于项目根内）` };
    rels.push(rel);
  }
  const runner = f_tsRunnerOf(root, settings);
  if (!runner) return { unavailable: true, reason: f_tsUnavailableReason() };
  return { command: runner.command, args: [...runner.args, '--experimental-test-coverage', ...i_coverageExcludeArgs(), ...rels] };
}

// 内部：包内协作——TypeScript 用例运行器装配（原 ts-cases.mjs i_tsTestRunnerOf，README 口径
// 不变：返回 { available: true, command, args } 或 { available: false, error }，供单条运行、
// 合回验证与确认复验共用同一推导）。
export function i_tsTestRunnerOf(root, { tsTestCommand = '' } = {}) {
  const runner = f_tsRunnerOf(root, { tsTestCommand });
  if (runner) return { available: true, ...runner };
  return { available: false, error: f_tsUnavailableReason() };
}

// 内部：包内协作——.ts 文件是否位于测试目录（原 ts-cases.mjs i_isTsTestFilePath，口径不变）：
// 项目约定测试目录 scripts/tests/，或任务设置 testing.testDirs 声明的目录（testing.testDirs
// 只决定发现范围、不改变运行器选择）。
export function i_isTsTestFilePath(relPath, testDirs = []) {
  const norm = String(relPath ?? '').replace(/\\/g, '/');
  if (!/\.ts$/i.test(norm)) return false;
  if (norm.startsWith('scripts/tests/')) return true;
  return (Array.isArray(testDirs) ? testDirs : []).some((dir) => {
    const prefix = `${String(dir ?? '').trim().replace(/\\/g, '/').replace(/\/+$/, '')}/`;
    return prefix !== '/' && norm.startsWith(prefix);
  });
}
