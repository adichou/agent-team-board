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
// 运行引用文件、省略全量）。两方法均为可选方法（arch/ 清单标 false 非必选，REQ-20261221-005）。
// REQ-20261218-011：模块导出统一 i_ 前缀（包内协作）——由 lang-router 静态导入并装配成
// 裸名方法的栈对象，取消运行时动态加载（人工决策 2026-12-18）。
// BUG-20261218-011：JS 用例运行器推导收敛到本文件唯一事实源（i_jsTestRunnerOf）——test 脚本为
// node --test 形态且声明 TS 加载器时 JS 用例前置同一加载器，否则维持裸 node --test；
// 单用例 / 逐用例运行的各使用点（case-run、合回验证、确认复验、重跑、红灯核验与本文件模板）
// 统一消费同一推导，不再各自拼命令。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as espreeParse } from 'espree';
import { i_getLintConfigFile } from './package-info.mjs';

// 内部导出：栈文件版本（结构升级时递增，调用方可据此兼容）。
export const i_version = 1;

// 私有（BUG-20261217-019）：遍历 AST 节点（含数组与对象子节点），命中即回调。
function f_visitAst(node, visit) {
  if (!node || typeof node !== 'object') return;
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === 'parent' || key === 'loc' || key === 'range') continue;
    const child = node[key];
    if (Array.isArray(child)) for (const c of child) f_visitAst(c, visit);
    else if (child && typeof child === 'object') f_visitAst(child, visit);
  }
}

// 私有（BUG-20261217-019；REQ-20261221-004 扩展取值清单）：单个调用实参对象字面量里指定键
// 的字符串字面量值（无则 null）。非对象字面量首参（变量、展开等）静态读不出，按无声明处理，
// 不猜测。
function f_dirValueOfArg(arg, key) {
  if (!arg || arg.type !== 'ObjectExpression') return null;
  for (const prop of arg.properties) {
    if (prop.type !== 'Property' || prop.computed) continue;
    const name = prop.key?.name || prop.key?.value;
    if (name !== key) continue;
    const value = prop.value;
    return value?.type === 'Literal' && typeof value.value === 'string' && value.value.trim() ? value.value : null;
  }
  return null;
}

// 私有（BUG-20261217-019）：指定语法解析下收集布局工厂调用的目录声明值；解析失败返回 null
//（调用方换脚本语法再试或按无声明处理）。callee 为名字含 Config 的标识符或成员属性——覆盖
// `createConfig(...)`、import 改名（本仓 `createLayoutConfig(...)`）与 `插件.createConfig(...)`
// 三种形态（REQ-20261221-004 起目录取值清单扩为四键，匹配按「工厂名含 Config」放宽以认得
// 改名导入；只认对象字面量首参里真实存在的目录键，误收面可控）；多次声明取首个非空值。
function f_collectConfigDirValues(source, sourceType) {
  let ast;
  try {
    ast = espreeParse(source, { ecmaVersion: 'latest', sourceType });
  } catch {
    return null;
  }
  const values = { testDir: null, buildToolDir: null, browserDir: null, skillsDir: null, testDirs: [] };
  f_visitAst(ast, (node) => {
    if (node.type !== 'CallExpression') return;
    const callee = node.callee;
    const name = callee?.type === 'Identifier' ? callee.name
      : (callee?.type === 'MemberExpression' && !callee.computed ? callee.property?.name : null);
    if (!name || !name.includes('Config')) return;
    for (const key of ['testDir', 'buildToolDir', 'browserDir', 'skillsDir']) {
      if (values[key] != null) continue;
      values[key] = f_dirValueOfArg(node.arguments?.[0], key);
    }
    const dir = f_dirValueOfArg(node.arguments?.[0], 'testDir');
    if (dir && !values.testDirs.includes(dir)) values.testDirs.push(dir);
  });
  return values;
}

// 内部导出（包内协作，REQ-20261221-004）：项目根 ESLint 配置（eslint.config.mjs / .js / .cjs，
// 文件定位复用 package-info 的 i_getLintConfigFile）里布局工厂声明的四个目录键原始值
//（testDir / buildToolDir / browserDir / skillsDir 字符串字面量；未显式写的键为 null，由调用方
// 决定缺省回落）。present 表示配置文件存在且解析成功——「项目目录」分区据它决定四项目录类
// 是否只读取值。配置文件是可执行模块，这里只做静态 AST 解析、不加载执行（无副作用）；
// 文件缺失或不可读返回 { present: false, ...全 null }。
export function i_lintConfigDirValues(projectRoot) {
  const empty = { present: false, testDir: null, buildToolDir: null, browserDir: null, skillsDir: null };
  if (!projectRoot) return empty;
  const configFile = i_getLintConfigFile(projectRoot);
  if (!configFile) return empty;
  let source;
  try {
    source = fs.readFileSync(path.join(projectRoot, configFile), 'utf8');
  } catch {
    return empty; // 配置读不到（预期失败）：按无声明处理
  }
  const values = f_collectConfigDirValues(source, 'module') ?? f_collectConfigDirValues(source, 'script');
  if (!values) return empty; // 解析失败：按「未显式声明」处理，不阻塞读取方
  const { testDirs, ...dirs } = values;
  return { present: true, ...dirs };
}

// 内部导出（包内协作，BUG-20261217-019）：项目根 ESLint 配置（eslint.config.mjs / .js / .cjs，
// 文件定位复用 package-info 的 i_getLintConfigFile）里布局工厂声明的测试目录（testDir 字符串
// 字面量，多次声明逐个收集保持既有口径）。配置文件是可执行模块，这里只做静态 AST 解析、
// 不加载执行（无副作用）；解析不出、无声明或文件不可读返回空数组，由调用方决定缺省回落。
export function i_lintConfigTestDirs(projectRoot) {
  if (!projectRoot) return [];
  const configFile = i_getLintConfigFile(projectRoot);
  if (!configFile) return [];
  let source;
  try {
    source = fs.readFileSync(path.join(projectRoot, configFile), 'utf8');
  } catch {
    return []; // 配置读不到（预期失败）：按无声明处理
  }
  const values = f_collectConfigDirValues(source, 'module') ?? f_collectConfigDirValues(source, 'script');
  return values ? values.testDirs : [];
}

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

// 私有（BUG-20261218-011）：node --test 形态命令行的加载器实参提取——step 为 f_scriptStep 的
// 拆分结果 { command, args }；命令为 node、实参含 --test 且不含 shell 操作符（复合命令不可安全
// 映射）时，返回 --test 之前的实参（加载器前缀，空数组表示无加载器）；其余形态（npm run 间接层、
// vitest 等异构命令、非 node --test 形态、复合命令）返回 null，调用方据此回退既有裸形态。
function f_nodeTestLoaderArgs(step) {
  if (!step || step.command !== 'node') return null;
  const parts = [step.command, ...step.args];
  const testIndex = parts.indexOf('--test');
  if (testIndex === -1) return null;
  if (parts.some((arg) => ['&&', '||', ';', '|', '&'].includes(arg))) return null;
  return parts.slice(1, testIndex);
}

// 内部导出（包内协作，BUG-20261218-011）：JS 用例运行器推导的唯一事实源——与 TS 栈运行器
// 推导同构（任务设置显式声明优先、清单 test 脚本推导次之），都推导不出加载器时回退既有裸
// `node --test`（兼容边界：清单没有 test 脚本、脚本不是可安全映射的 node --test 形态或未声明
// 加载器时，JS 用例维持既有口径，不报「无法运行」）。清单 test 脚本为 node --test 形态且
// --test 之前声明了加载器实参（如 `node --import tsx --test …`）时，JS 用例前置同一加载器，
// 与 npm test 对全部测试文件的统一口径一致。settings 为任务设置 testing 分区声明（本推导只读
// tsTestCommand 显式声明，node --test 形态时其 --test 前的实参同样作为 JS 用例加载器来源），
// 可省略。返回 { command: 'node', args }，args 以 '--test' 结尾，调用方在其后追加过滤实参与
// 测试文件；TAP 判定口径与执行目录不随本推导改变。
export function i_jsTestRunnerOf(root, settings = {}) {
  const declared = f_nodeTestLoaderArgs(f_scriptStep(settings?.tsTestCommand));
  if (declared) return { command: 'node', args: [...declared, '--test'] };
  const scripted = f_nodeTestLoaderArgs(f_scriptStep(f_manifestScripts(root).test));
  if (scripted) return { command: 'node', args: [...scripted, '--test'] };
  return { command: 'node', args: ['--test'] };
}

// 内部导出：只跑静态检查。清单没有 lint 脚本时返回 unavailable（本栈此项目无 lint 可跑）；
// 有 lint 脚本时返回 `npm run lint` 形态（BUG-20261219-016：脚本行拆出的裸命令如 eslint 只装在
// 项目本地 node_modules/.bin，直启会 spawn ENOENT；经 npm 执行由 npm 把 node_modules/.bin 加进
// 子进程 PATH，与开发者手跑 `npm run lint` 同一口径）。
export function i_lint({ root } = {}) {
  const step = f_lintStepOf(root);
  if (!step) return { unavailable: true, reason: '项目清单（package.json scripts）没有声明 lint 脚本，本栈此项目不执行静态检查；需要 lint 时请在清单声明 lint 脚本' };
  return { command: 'npm', args: ['run', 'lint'] };
}

// 内部导出：跑单条用例（README SPEC-07 JS 形态）。方法名转义正则元字符后以 ^…$ 锚定；
// 项目根外文件路径拒绝执行（SPEC-12）；运行器经 i_jsTestRunnerOf 推导（BUG-20261218-011），
// 项目口径声明加载器时前置同一加载器，否则裸 node --test。
export function i_testOne({ root, file, method, settings } = {}) {
  const rel = f_safeRelFile(root, file);
  if (!rel) return { unavailable: true, reason: `测试文件不在项目根内，拒绝执行：${file}（文件路径必须位于项目根内）` };
  const runner = i_jsTestRunnerOf(root, settings);
  const pattern = `^${f_escapeRegExp(method)}$`;
  return { command: runner.command, args: [...runner.args, '--test-name-pattern', pattern, rel] };
}

// 内部导出：跑整个测试文件（README SPEC-07 JS 形态）。运行器推导与 testOne 同源（BUG-20261218-011）。
export function i_testFile({ root, file, settings } = {}) {
  const rel = f_safeRelFile(root, file);
  if (!rel) return { unavailable: true, reason: `测试文件不在项目根内，拒绝执行：${file}（文件路径必须位于项目根内）` };
  const runner = i_jsTestRunnerOf(root, settings);
  return { command: runner.command, args: [...runner.args, rel] };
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
