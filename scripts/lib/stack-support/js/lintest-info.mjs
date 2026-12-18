// REQ-20261218-005 JS 栈 lintest-info：lint 与测试命令模板、输出解析的唯一事实源。
// 模板入参统一为 { root, file, method, settings }（root 项目根；file 项目根相对测试文件路径；
// method 用例方法名；settings 任务设置 testing 分区声明，可省略），每个模板返回
// { command, args }（命令不经 shell，实参为数组）；复合命令返回步骤数组、按顺序执行；
// 无法构成命令时返回 { unavailable: true, reason }，reason 用中文点名原因与所需声明。
// JS 命令形态（README SPEC-07）：testOne `node --test --test-name-pattern ^方法$ 文件`；
// testFile `node --test 文件`；testAll 与 lint 优先用清单 scripts，缺 test 脚本回退内置
// `node --test`、缺 lint 脚本本栈无 lint；lintestAllWithCoverage 不要求清单覆盖率脚本，
// 直接 `node --test --experimental-test-coverage`（与 case-coverage 的 node 直调口径一致）。
// 结果按 TAP 格式解析（i_parseResults）；退出码 0 但输出没有该用例执行记录（零匹配）时
// i_parseResults 解析不到记录，调用方判失败不按通过处理（README SPEC-04）。
// 覆盖率能力（REQ-20261218-006 SPEC-01 / SPEC-03 / SPEC-05）：i_extractCoverageTable 从
// node:test 输出截取覆盖率表（起止标记之间，含标记；无标记保留完整输出），i_coverageRun 给出
// 覆盖率运行命令（`node --test --experimental-test-coverage` 加统计范围排除旗标；files 定向
// 运行引用文件、省略全量）。两方法均为可选方法，不进启动门禁必选方法表。
// REQ-20261218-011：模块导出统一 i_ 前缀（包内协作）——由 lang-router 静态导入并装配成
// 裸名方法的栈对象，取消运行时动态加载（人工决策 2026-12-18）。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 内部导出：栈文件版本（结构升级时递增，调用方可据此兼容）。
export const i_version = 1;

// 私有：读项目清单 scripts 分区；清单缺失或损坏返回空对象——模板层不放大清单故障，
// 缺脚本时按「没有该脚本」走回退口径。
function f_manifestScripts(root) {
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    return manifest && typeof manifest.scripts === 'object' && manifest.scripts ? manifest.scripts : {};
  } catch {
    return {};
  }
}

// 私有：清单脚本行拆成 { command, args }（按连续空白切分，不经 shell，不支持引号包裹含空格
// 路径）；空脚本行返回 null。
function f_scriptStep(line) {
  const parts = String(line ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return null;
  return { command: parts[0], args: parts.slice(1) };
}

// 私有：测试文件路径安全检查（README SPEC-12）：文件必须位于项目根内，根外路径拒绝执行。
// 返回归一化的项目根相对路径；越界返回 null。
function f_safeRelFile(root, file) {
  const rootAbs = path.resolve(root);
  const abs = path.resolve(rootAbs, String(file ?? ''));
  if (abs !== rootAbs && !abs.startsWith(rootAbs + path.sep)) return null;
  return path.relative(rootAbs, abs).replace(/\\/g, '/');
}

// 私有：用例名的正则精确转义（--test-name-pattern 模式用）：元字符全部转义，
// ^ 与 $ 锚定由模板拼接。
function f_escapeRegExp(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 私有：JS 全量测试步骤（README SPEC-07）：清单有 test 脚本用脚本，没有回退内置 `node --test`。
function f_testAllStep(root) {
  const step = f_scriptStep(f_manifestScripts(root).test);
  return step || { command: 'node', args: ['--test'] };
}

// 私有：lint 步骤（README SPEC-05 / SPEC-07）：清单有 lint 脚本才有，没有返回 null
//（调用方跳过 lint 步骤，不报错）。
function f_lintStepOf(root) {
  return f_scriptStep(f_manifestScripts(root).lint);
}

// 内部导出：只跑静态检查。清单没有 lint 脚本时返回 unavailable（本栈此项目无 lint 可跑）。
export function i_lint({ root } = {}) {
  const step = f_lintStepOf(root);
  if (!step) return { unavailable: true, reason: '项目清单（package.json scripts）没有声明 lint 脚本，本栈此项目不执行静态检查；需要 lint 时请在清单声明 lint 脚本' };
  return step;
}

// 内部导出：跑单条用例（README SPEC-07 JS 形态）。方法名转义正则元字符后以 ^…$ 锚定；
// 项目根外文件路径拒绝执行（SPEC-12）。
export function i_testOne({ root, file, method } = {}) {
  const rel = f_safeRelFile(root, file);
  if (!rel) return { unavailable: true, reason: `测试文件不在项目根内，拒绝执行：${file}（文件路径必须位于项目根内）` };
  const pattern = `^${f_escapeRegExp(method)}$`;
  return { command: 'node', args: ['--test', '--test-name-pattern', pattern, rel] };
}

// 内部导出：跑整个测试文件（README SPEC-07 JS 形态）。
export function i_testFile({ root, file } = {}) {
  const rel = f_safeRelFile(root, file);
  if (!rel) return { unavailable: true, reason: `测试文件不在项目根内，拒绝执行：${file}（文件路径必须位于项目根内）` };
  return { command: 'node', args: ['--test', rel] };
}

// 内部导出：全量测试（README SPEC-07：清单 test 脚本优先，缺脚本回退内置 node --test）。
export function i_testAll({ root } = {}) {
  return f_testAllStep(root);
}

// 内部导出：lint → 全量测试（README SPEC-03 / SPEC-05）：清单没有 lint 脚本时不含 lint 步骤。
export function i_lintestAll({ root } = {}) {
  const steps = [];
  const lintStep = f_lintStepOf(root);
  if (lintStep) steps.push(lintStep);
  steps.push(f_testAllStep(root));
  return steps;
}

// 内部导出：lint → 带覆盖率的全量测试（README SPEC-07，人工作答回填）：不要求清单配置覆盖率
// 脚本，直接以 node --test --experimental-test-coverage 执行；lint 可选同 lintestAll。
export function i_lintestAllWithCoverage({ root } = {}) {
  const steps = [];
  const lintStep = f_lintStepOf(root);
  if (lintStep) steps.push(lintStep);
  steps.push({ command: 'node', args: ['--test', '--experimental-test-coverage'] });
  return steps;
}

// ─── 覆盖率能力（REQ-20261218-006 SPEC-01 / SPEC-03 / SPEC-05，可选方法不进门禁必选表）───

// 内部导出：覆盖率统计范围排除旗标（REQ-20261218-006，自 case-coverage.mjs 迁入同一事实源；
// 包内协作者——ts 栈覆盖率命令复用同一口径，不装配进栈对象）：只统计被测项目及其显式引用的
// 真实源码，排除两类非被测代码（实测 Node 22.12）——
//   ① **/node_modules/**：第三方依赖（显式传旗标，不依赖默认行为）；
//   ② litenvi-node 测试门面包自身：虚拟世界基础设施（file: 软链同级仓库，realpath 落在
//      node_modules 外），经 import.meta.resolve 定位其真实根后整包排除；门面缺失
//    （其他项目消费）时不追加。
// 不设 include 锚定：项目以真实路径显式引用执行的源码按真实源码路径归属计入覆盖率表。
export function i_coverageExcludeArgs() {
  const excludes = ['--test-coverage-exclude=**/node_modules/**'];
  let facadeRoot = null;
  try {
    facadeRoot = fs.realpathSync(fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))).replace(/\/+$/, '');
  } catch { facadeRoot = null; } // 测试门面不可解析（非本产品消费场景）：不追加该排除项
  if (facadeRoot) excludes.push(`--test-coverage-exclude=${facadeRoot}/**`);
  return excludes;
}

// 内部导出：覆盖率表提取（REQ-20261218-006 SPEC-01）——node:test 输出里
// `# start of coverage report` / `# end of coverage report` 起止标记之间的区段（含标记——表
// 的真实性证据）；没有覆盖率表时（启动失败 / 超时中断）返回完整输出，不静默丢弃诊断信息。
export function i_extractCoverageTable(output) {
  const text = String(output ?? '');
  const start = text.indexOf('# start of coverage report');
  if (start === -1) return text;
  const end = text.indexOf('# end of coverage report');
  if (end === -1) return text.slice(start);
  return text.slice(start, end + '# end of coverage report'.length);
}

// 内部导出：覆盖率运行命令（REQ-20261218-006 SPEC-03 / SPEC-05）：`node --test
// --experimental-test-coverage` 加覆盖率统计范围排除旗标。files 为项目根相对测试文件路径数组
//（定向运行引用文件，条目覆盖率用），省略时全量运行（定时覆盖率全项目范围用）；文件越出项目根
// 按既有模板口径返回 unavailable 并点名文件（README SPEC-12）。
export function i_coverageRun({ root, files } = {}) {
  const rels = [];
  for (const file of Array.isArray(files) ? files : []) {
    const rel = f_safeRelFile(root, file);
    if (!rel) return { unavailable: true, reason: `测试文件不在项目根内，拒绝执行：${file}（文件路径必须位于项目根内）` };
    rels.push(rel);
  }
  return { command: 'node', args: ['--test', '--experimental-test-coverage', ...i_coverageExcludeArgs(), ...rels] };
}

// 私有：TAP 名称反转义（单趟扫描防 \\# 误判）：反斜杠后的字符按字面取（\\ → \、\# → #、
// \X → X），与 node --test 的 TAP 转义口径一致。
function f_unescapeTapName(text) {
  const s = String(text ?? '');
  let out = '';
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '\\' && i + 1 < s.length) { out += s[i + 1]; i++; continue; }
    out += s[i];
  }
  return out;
}

// 内部导出：读输出（README SPEC-02）：把 TAP 输出解析为 [{ name, file, line, passed }]。
// 只认顶层 ok / not ok 行（缩进的子测试行不算）；输出带不出的位置字段（file / line）
// 返回 null，不猜值；执行计划为 0（`1..0`，只有文件级包装 ok 行的零匹配输出）时解析为空数组。
export function i_parseResults(output) {
  const text = String(output ?? '');
  const plan = /1\.\.(\d+)/m.exec(text);
  if (plan && Number.parseInt(plan[1], 10) === 0) return [];
  const rows = [];
  for (const m of text.matchAll(/^(not ok|ok) \d+ - (.*)$/gm)) {
    const dm = /^(.*?)(?: # (SKIP|TODO)\b.*)?$/.exec(m[2]);
    rows.push({ name: f_unescapeTapName(dm[1]), file: null, line: null, passed: m[1] === 'ok' });
  }
  return rows;
}
