// 完善回执的测试门槛：引用先解析，真实 lint 后运行，全部核验成功才允许调用方落完成账本。
// REQ-20261215-002 起识别 code-ref-js 与 code-ref-swift 两种围栏：JS 引用按 ESLint + node --test
// 核验有效断言红灯；Swift 引用按 Swift 运行器（swift test --filter，过滤实参为「目标.方法」
// 字面量，BUG-20261215-015）真实执行并要求有效断言红灯，不做 ESLint——多语言并存按各自语言
// 逐条校验，任一侧错误整次核验拒绝。
import fs from 'litenvi-node/lite-fs.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';
import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { i_badCodeRefLine, i_resolveCaseRef } from './case-source.mjs';
// BUG-20261227-003：领取时已有的坏引用块拦下时并排给出同一份文档的规格映射判定
//（i_verifySpecMapping 为纯文本判定，无循环依赖）。
import { i_verifySpecMapping } from './refine-spec-mapping.mjs';
import { i_swiftFilterArg, i_swiftTestTargetOf, i_swiftChainOf } from './stack-support/swift/lintest-info.mjs';
// REQ-20261216-012 SPEC-02：完善红灯核验按受检目录的 Swift 执行模式路由——V1 `swift test
// --filter 目标.方法`，V2 `swift package --disable-sandbox atb-lintest --filter 目标.方法`。
import { i_swiftModeOf, i_swiftRangeArgsOf, i_swiftLabel, i_swiftRangeVerdict } from './stack-support/swift/lintest-info.mjs';
// REQ-20261218-004 SPEC-02：围栏语言清单取自栈目录静态路由，不再各写一份
import { i_stackLanguagePattern, i_languageOfFilePath, i_getLanguages, i_readManifestLanguage } from './stack-support/lang-router.mjs';
// BUG-20261218-011：JS 用例的红灯核验运行器经 JS 栈目录唯一事实源推导（项目口径声明 TS 加载器
// 时前置同一加载器，否则裸 node --test），红灯核验与 npm test 口径一致。
import { i_jsTestRunnerOf } from './stack-support/js/lintest-info.mjs';

const f_TIMEOUT_MS = 60_000;
const f_REF_EXAMPLE = '```code-ref-js\n{"path":"scripts/tests/bin/example.test.mjs","method":"testExample"}\n```\nSwift 用例：```code-ref-swift\n{"path":"Tests/DemoTests/DemoTests.swift","method":"testExample"}\n```';

// 私有：命令超时、启动错误和信号均显式结算，终止后忽略迟到输出。command 缺省 node，
// Swift 用例核验传 swift（REQ-20261215-002）。
function f_execute(root, args, file, command = 'node') {
  return new Promise((resolve, reject) => {
    let child, timer, settled = false, stdout = '', stderr = '';
    const finish = (error, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error); else resolve(result);
    };
    try {
      const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT'));
      child = childProcess.spawn(command, args, { cwd: root, env });
      timer = setTimeout(() => {
        finish(new Error(`无法核验：${file} 运行超时（60 秒）`));
        child.kill('SIGKILL');
      }, f_TIMEOUT_MS);
      child.stdout.on('data', chunk => { if (!settled) stdout += String(chunk); });
      child.stderr.on('data', chunk => { if (!settled) stderr += String(chunk); });
      child.on('error', error => finish(new Error(`无法核验 ${file}：工具启动失败：${error.message}`)));
      child.on('close', (code, signal) => finish(signal ? new Error(`无法核验 ${file}：执行被信号 ${signal} 取消`) : null, { code, stdout, stderr }));
    } catch (error) { finish(new Error(`无法核验 ${file}：${error.message}`)); }
  });
}

// 私有：引用块的登记 JSON（path / method）解析；不合法时抛错，错误信息带块序号。
function f_parseRefJson(block, index) {
  const where = `引用块 ${index + 1}：`;
  let ref;
  try {
    ref = JSON.parse(block.body);
  } catch { throw new Error(`${where}引用 JSON 无法解析`); }
  if (!ref || typeof ref !== 'object' || Array.isArray(ref)) throw new Error(`${where}引用 JSON 必须是对象`);
  return ref;
}

// 私有：解析一个 JS 引用块（JSON 对象、项目内相对路径、解析到唯一具名测试）；不合法时抛错，
// 错误信息带块序号。解析成功返回 { file（项目根相对路径）, filename（绝对路径）, method, caseName }。
function f_resolveBlock(root, block, index) {
  const where = `引用块 ${index + 1}：`;
  const ref = f_parseRefJson(block, index);
  try {
    if (typeof ref.path === 'string' && path.isAbsolute(ref.path)) throw new Error('测试文件必须使用项目内相对路径');
    const resolved = i_resolveCaseRef({ root, path: ref.path, method: ref.method, lang: 'js' });
    if (!resolved.ok) throw new Error(resolved.error);
    if (!resolved.runnable || !resolved.caseName) throw new Error('方法不是具名测试用例，必须使用具名 test()/it() 回调');
    const filename = path.resolve(root, ref.path);
    if (!fs.realpathSync(filename).startsWith(fs.realpathSync(root) + path.sep)) throw new Error('测试文件真实路径越出项目根');
    return { file: ref.path, filename, method: ref.method, caseName: resolved.caseName };
  } catch (error) { throw new Error(`${where}${error.message}`); }
}

// 私有：解析一个 Swift 引用块（REQ-20261215-002 SPEC-01-2）：引用解析到「文件 + 唯一方法」即可，
// Swift 方法无需 Node test()/it() 注册形态。返回 { file, filename, method }。
function f_resolveSwiftBlock(root, block, index) {
  const where = `引用块 ${index + 1}：`;
  const ref = f_parseRefJson(block, index);
  try {
    if (typeof ref.path === 'string' && path.isAbsolute(ref.path)) throw new Error('测试文件必须使用项目内相对路径');
    const resolved = i_resolveCaseRef({ root, path: ref.path, method: ref.method, lang: 'swift' });
    if (!resolved.ok) throw new Error(resolved.error);
    const filename = path.resolve(root, ref.path);
    if (!fs.realpathSync(filename).startsWith(fs.realpathSync(root) + path.sep)) throw new Error('测试文件真实路径越出项目根');
    return { file: ref.path, filename, method: ref.method };
  } catch (error) { throw new Error(`${where}${error.message}`); }
}

// 私有（BUG-20261227-003）：领取时已有的引用块里存在写法不合规的坏块、且同一份文档的规格映射
// 核对有问题时，把映射问题行并排并入拦下错误——BUG-20261226-004 的写法前置拦截不得吞掉
// REQ-20260916-008 的「没有专用用例」反馈（规格编号、「登记内容不可解析」说明、豁免标准形态）。
// 没有坏块（本轮新登记引用的问题等）、映射本就通过或 README 无编号规格时，原错误原样返回；
// 映射判定为纯文本核对，只读不改账本。
function f_badRefWithSpecMapping(error, { itemDir, casesText, blocks, existingRaw, docName }) {
  const hasBad = blocks.some((block, index) => existingRaw.has(block.body) && i_badCodeRefLine(docName, index, block.body));
  if (!hasBad) return error;
  let readme = '';
  try { readme = fs.readFileSync(path.join(itemDir, 'README.md'), 'utf8'); } catch { readme = ''; } // 无 README：无编号规格，无映射要求
  const verdict = i_verifySpecMapping({ readme, cases: casesText });
  if (verdict.ok || !verdict.problems.length) return error;
  return new Error(`${error.message}\n同一份用例文档的规格映射判定一并反馈：\n${verdict.problems.join('\n')}`);
}

// 私有：项目自身范围（排除 node_modules、.git 与看板目录 agent-team-board 等第三方/非项目自身
// 目录）是否存在 .ts 系测试文件（.test.ts / .test.tsx / .test.mts / .test.cts）——BUG-20261221-009：
// 技术栈一致性门槛的判定依据。目录读取失败按「不存在」处理，不在引用解析层放大故障；符号链接
// 目录不跟随（依赖目录指向宿主仓时不误判，遍历不越出项目根）。
function f_hasTsTestFiles(root) {
  const f_SKIP_DIRS = new Set(['node_modules', '.git', 'agent-team-board']);
  const f_TS_TEST_FILE_RE = /\.test\.(?:ts|tsx|mts|cts)$/i;
  const walk = (dir) => {
    let rows;
    try { rows = fs.readdirSync(dir, { withFileTypes: true }); } catch { return false; }
    for (const row of rows) {
      if (typeof row.isSymbolicLink === 'function' && row.isSymbolicLink()) continue;
      const name = String(row.name);
      if (typeof row.isFile === 'function' && row.isFile()) {
        if (f_TS_TEST_FILE_RE.test(name)) return true;
        continue;
      }
      const isDirectory = typeof row.isDirectory === 'function' && row.isDirectory();
      if (isDirectory && !f_SKIP_DIRS.has(name) && walk(path.join(dir, name))) return true;
    }
    return false;
  };
  return walk(root);
}

// 私有：每个引用按围栏语言解析后收集所有错误一次反馈。existingRaw 为领取时已有的引用块原文
//（REQ-20261125-004 SPEC-05）：全部引用块照旧解析（解析不了的照旧拒绝），但只有本轮新登记的
// 引用块进入核验集合——领取时已有的用例不执行、不 lint。返回 { files, swift }：files 是 JS 引用
// 按文件归组的用例名集合（filename → Set）；swift 是 Swift 引用清单（file\u0000method 去重）。
function f_references(root, blocks, existingRaw = new Set(), docName = 'test-cases.md') {
  const files = new Map(), swift = new Map(), errors = [];
  // BUG-20261217-017：项目识别为 TypeScript 时，本轮新登记的 JS 围栏引用指向 JS 系扩展名
  //（.js/.mjs/.cjs）测试文件即判定技术栈不一致，并入引用解析错误一次反馈；检测在解析之后、
  // lint 与红灯执行之前，拒绝不落完成账本。
  // BUG-20261221-009：TS 识别依据从「清单是否声明 typescript 依赖」改为项目自身实际的测试文件
  // 形态——显式声明 atb.language 为 ts 恒为 TS、显式声明 js 恒不为 TS（REQ-20261218-014 分支
  // 不变）；未声明时按项目自身范围是否存在 .ts 系测试文件判定（排除 node_modules、.git 与看板
  // 目录）。清单声明 typescript 只说明项目能处理 TS，不代表项目自身用 TS 写测试；声明尚未写入
  // 的「把项目语言声明为 JS」类需求自身（测试是 .mjs）由此不再被锁死。
  const languageDeclared = i_readManifestLanguage(root).declared;
  const languageUndeclared = languageDeclared === null;
  const tsProject = languageDeclared === 'ts'
    || (languageUndeclared && i_getLanguages(root).includes('ts') && f_hasTsTestFiles(root));
  blocks.forEach((block, index) => {
    try {
      // BUG-20261226-004：领取时已有的登记先查引用块写法——写法不合规（不是合法 JSON、缺 path /
      // method）的块照样拦下并提示修正，不再因「领取时已有」而跳过；写法合规的照旧只登记不核验。
      if (existingRaw.has(block.body)) {
        const bad = i_badCodeRefLine(docName, index, block.body);
        if (bad) throw new Error(bad);
        return; // 领取时已有的登记：只解析不核验
      }
      if (block.lang === 'swift') {
        const ref = f_resolveSwiftBlock(root, block, index);
        const key = `${ref.file}\u0000${ref.method}`;
        if (!swift.has(key)) swift.set(key, ref);
      } else {
        const ref = f_resolveBlock(root, block, index);
        if (tsProject && i_languageOfFilePath(ref.file) === 'js') {
          // BUG-20261220-001：未声明 atb.language 的项目「TS」只是检测结果，拒绝提示写明判定依据
          //（项目自身实际存在 .ts 测试文件）并保留声明出路；显式声明 ts 的项目已明说自己是 TS，
          // 不带判定依据与出路（分支行为不变）。
          throw new Error(languageUndeclared
            ? `测试文件 ${ref.file} 与项目源码技术栈不一致：项目未声明 atb.language，按项目自身测试文件形态判定——项目自身实际存在 .ts 测试文件，识别为 TypeScript，测试用例应使用 .ts 扩展名（.test.ts 命名）；如项目以 JS 编写，可在 package.json 声明 "atb": { "language": "js" }（即 atb.language 显式声明），声明后 JS 系扩展名的用例不再被拒`
            : `测试文件 ${ref.file} 与项目源码技术栈不一致：项目识别为 TypeScript，测试用例应使用 .ts 扩展名（.test.ts 命名）`);
        }
        if (!files.has(ref.filename)) files.set(ref.filename, new Set());
        files.get(ref.filename).add(ref.caseName);
      }
    } catch (error) { errors.push(error.message); }
  });
  if (errors.length) throw new Error(`测试引用核验未通过：\n${errors.join('\n')}`);
  return { files, swift };
}

// 私有：用项目安装的 ESLint CLI 检查所有引用文件，诊断本身也必须可解析且无遗漏。
async function f_lint(root, files) {
  let executable;
  try {
    const require = createRequire(path.join(root, 'package.json'));
    executable = path.join(path.dirname(require.resolve('eslint/package.json')), 'bin/eslint.js');
  } catch (error) { throw new Error(`无法核验：ESLint 无法启动：${error.message}`); }
  const result = await f_execute(root, [executable, '--format', 'json', '--max-warnings', '0', ...files.keys()], 'ESLint');
  let rows;
  try { rows = JSON.parse(result.stdout); } catch { throw new Error(`无法核验：ESLint 输出无法解析；${result.stderr || `退出码 ${result.code}`}`); }
  if (!Array.isArray(rows) || rows.length !== files.size) throw new Error('无法核验：ESLint 未返回所有引用文件的诊断');
  const seen = new Set(), diagnostics = [];
  for (const row of rows) {
    if (!files.has(row.filePath) || seen.has(row.filePath) || !Array.isArray(row.messages)) throw new Error('无法核验：ESLint 文件或诊断格式不正确');
    seen.add(row.filePath);
    for (const message of row.messages) diagnostics.push(`${row.filePath}:${message.line || 1}:${message.column || 1} ${message.ruleId || '解析错误'} ${message.message}`);
    if (row.errorCount > 0 || row.warningCount > 0) diagnostics.push(`${row.filePath}：${row.errorCount || 0} 错误，${row.warningCount || 0} 警告`);
  }
  if (diagnostics.length) throw new Error(`测试文件 lint 未通过（须 0 错误 0 警告）：\n${diagnostics.join('\n')}`);
  if (result.code !== 0 || result.stderr.trim()) throw new Error(`无法核验：ESLint 退出码 ${result.code}；${result.stderr} ${result.stdout.slice(-2000)}`);
}

// 私有：TAP 输出里的顶层用例行——状态、还原转义后的用例名、到下一行用例之前的诊断文本。
function f_tapRows(stdout) {
  const lines = stdout.split('\n');
  const rows = [];
  for (let index = 0; index < lines.length; index++) {
    const match = /^(ok|not ok) \d+ - (.*)$/.exec(lines[index]);
    if (!match) continue;
    const name = match[2].replace(/\\([\\#])/g, '$1');
    let end = index + 1;
    while (end < lines.length && !/^(?:ok|not ok) \d+ - /.test(lines[end])) end++;
    rows.push({ status: match[1], name, diagnostic: lines.slice(index + 1, end).join('\n') });
  }
  return rows;
}

// 私有：按 TAP 顶层用例及其诊断判定真实断言红灯，文件失败、取消和指令标记不得充数。
function f_checkRed(result, file, names) {
  if (result.stderr.trim() || ![0, 1].includes(result.code)) throw new Error(`无法核验 ${file}：执行异常（退出码 ${result.code}）${result.stderr} ${result.stdout.slice(-2000)}`);
  const rows = f_tapRows(result.stdout);
  for (const name of names) {
    const matches = rows.filter(row => row.name === name || row.name.startsWith(`${name} # `));
    if (matches.length !== 1) throw new Error(`无法核验 ${file}：用例「${name}」未唯一执行或名称未匹配`);
    const row = matches[0];
    if (/ # (?:SKIP|TODO)\b/.test(row.name)) throw new Error(`${file}：用例「${name}」被跳过或标记待办，不能作为红灯`);
    if (row.status === 'ok') throw new Error(`${file}：用例「${name}」为绿灯；分析只登记新行为红灯，护栏用例不登记`);
    if (!/code: ['"]?ERR_ASSERTION\b/.test(row.diagnostic) || /failureType:.*(?:cancel|timeout)/i.test(row.diagnostic)) {
      throw new Error(`无法核验 ${file}：用例「${name}」执行失败但不是有效断言红灯（可能取消、挂起或模块加载失败）`);
    }
  }
  if (result.code !== 1) throw new Error(`无法核验 ${file}：断言失败与执行退出码不一致`);
}

// 私有：Swift 用例的有效断言红灯判定（REQ-20261215-002 SPEC-01-2）——输出里要有登记方法的
// ✘ 执行记录（✔ 记录、零匹配与编译失败都不算红灯），退出码与断言失败一致。commandText 为本次
// 实际执行的范围入口命令文本（REQ-20261216-012 SPEC-02：诊断注明所用命令与参数，插件拒绝范围
// 参数等能力缺失可定位到入口；受检目录随 label 带出）。REQ-20261222-003 SPEC-08：输出中没有
// 登记方法的执行记录时不再给「可能零匹配或编译失败」猜测式文案——按五类结论分类（插件能力
// 缺失 / 编译失败 / 零匹配）给可定位诊断，附原始错误尾部。
function f_checkSwiftRed(result, label, methods, commandText) {
  if (![0, 1].includes(result.code)) {
    throw new Error(`无法核验 ${label}：${commandText} 执行异常（退出码 ${result.code}）${result.stderr} ${result.stdout.slice(-2000)}`);
  }
  const output = `${result.stdout}\n${result.stderr}`;
  for (const name of methods) {
    const line = output.split('\n').find((row) => /^\s*[✔✘]\s+/.test(row) && row.includes(name));
    if (!line) {
      const verdict = i_swiftRangeVerdict(output, { methods: [name], commandText });
      throw new Error(`无法核验 ${label}：${commandText} 输出中没有用例「${name}」的执行记录（${verdict.label}：${verdict.detail}）${result.stderr.slice(-2000)}`);
    }
    if (!/^\s*✘/.test(line)) throw new Error(`${label}：用例「${name}」为绿灯；分析只登记新行为红灯，护栏用例不登记`);
  }
  if (result.code !== 1) throw new Error(`无法核验 ${label}：断言失败与执行退出码不一致（${commandText}）`);
}

// 私有：Swift 引用按测试目标分组（REQ-20261215-002 SPEC-02-2；BUG-20261215-015 修目标名推导）——
// 同一目标的方法归一组，推导不出目标的按文件分组（过滤实参退化为省略 target 的「类型/方法」
// 形态，BUG-20261225-011）。目标名推导顺序：Package.swift 声明的测试 target → 任务设置
// testing.swiftTargets 声明 → 既有缺省约定（Xcode 混合工程缺省档不产出目录名）。
// methods 为 { name, chain } 清单（BUG-20261221-011）：链跟方法走、按登记文件源码在分组时一次
// 推导——同目标不同链的同名方法实参互不污染；推导不出按 null 退化既有形态。
function f_groupSwiftByTarget(swift, { root, testDirs, swiftTargets }) {
  const groups = new Map();
  for (const ref of swift.values()) {
    const target = i_swiftTestTargetOf(ref.file, { root, testDirs, swiftTargets });
    const key = target || ref.file;
    if (!groups.has(key)) groups.set(key, { target, file: ref.file, methods: [] });
    groups.get(key).methods.push({ name: ref.method, chain: i_swiftChainOf(root, ref.file, ref.method) });
  }
  return [...groups.values()];
}

// 内部：新增门槛仅对 litenvi 生效（V2）的项目执行，声明与实际核验均不修改账本。
// litenviEnabled（REQ-20261214-004）：调用方传入的「生效模式」——true=V2 照常核验、false=V1
// 跳过红灯核验、null/缺省回落清单推导（清单声明 litenvi-node 才核验，行为不变）。生效模式为
// true 时不再要求 package.json（REQ-20261215-002：SwiftPM 项目按 Package.swift 生效，核验照常）。
// existingRefs（REQ-20261125-004 SPEC-05）：领取时已有的引用块原文清单——原文逐字一致的引用块
// 属「领取时已有的登记」，不再要求红灯、不执行、也不对其文件跑 lint；本轮新登记的引用块照旧
// 要求真实执行的有效断言红灯。声明与引用块冲突、无引用块等行为不变。
// testDirs（REQ-20261215-002）：任务设置 testing.testDirs 声明的测试目录，供 Swift 用例的测试
// 目标推导；缺省按 SwiftPM 的 Tests/ 目录约定。
// swiftTargets（BUG-20261215-015）：任务设置 testing.swiftTargets 声明的测试 target 名——
// Package.swift 推导不出登记文件所属测试 target 时作为目标名来源。
// tsTestCommand（BUG-20261218-011）：任务设置 testing 分区声明的 TypeScript 测试命令（可空），
// JS 用例红灯核验运行器的显式声明来源（优先于项目 test 脚本推导），与登记用例运行入口同源。
export async function i_verifyRefineTests({ root, itemDir, noRedTests = false, reason = '', existingRefs = [], litenviEnabled = null, testDirs = [], swiftTargets = [], tsTestCommand = '' }) {
  if (litenviEnabled === false) return {}; // 生效 V1：不作红灯核验（SPEC-05）
  if (litenviEnabled !== true) {
    const manifestFile = path.join(root, 'package.json');
    if (!fs.existsSync(manifestFile)) return {};
    const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    if (!Object.hasOwn({ ...manifest.dependencies, ...manifest.devDependencies }, 'litenvi-node')) return {};
  }
  const casesFile = ['test-cases.md', 'testcase.md'].map(name => path.join(itemDir, name)).find(file => fs.existsSync(file));
  const text = casesFile ? fs.readFileSync(casesFile, 'utf8') : '';
  const blocks = [...text.matchAll(new RegExp('```code-ref-(' + i_stackLanguagePattern() + ')[ \\t]*\\r?\\n([\\s\\S]*?)```', 'g'))].map(([, lang, body]) => ({ lang: lang || 'js', body }));
  if (noRedTests) {
    reason = String(reason).trim();
    if (!reason) throw new Error('--no-red-tests 声明必须携带非空 --reason 原因');
    if ([...reason].length > 200) throw new Error('无红灯声明 reason 超过 200 字，请精简原因');
    // BUG-20261221-009：冲突报错同时写明两条出路——去掉声明按常规红灯核验，或去掉引用块按
    // 无红灯声明收尾（编号规格的用例引用要求随声明豁免）；不让执行者两条路各试一遍才发现被锁死。
    if (blocks.length) {
      throw new Error('--no-red-tests 声明与已有 code-ref-js / code-ref-swift 引用冲突，两条出路二选一：'
        + '① 去掉声明按常规核验（登记的引用将执行 lint 与红灯核验）；'
        + '② 去掉引用块按无红灯声明收尾（编号规格的用例引用要求随声明豁免，其余映射要求保持）');
    }
    return { noRedTests: true, reason };
  }
  if (!blocks.length) throw new Error(`test-cases.md 缺少 code-ref-js / code-ref-swift 引用块，请逐例登记，例如：\n${f_REF_EXAMPLE}`);
  const existingRaw = new Set(Array.isArray(existingRefs) ? existingRefs.filter(item => typeof item === 'string') : []);
  // BUG-20261227-003：引用解析拦下时，领取时已有的坏引用块场景并排给出规格映射判定
  //（f_badRefWithSpecMapping），不让写法前置拦截吞掉 REQ-20260916-008 的映射反馈。
  let refs;
  try {
    refs = f_references(root, blocks, existingRaw, path.basename(casesFile));
  } catch (error) {
    throw f_badRefWithSpecMapping(error, { itemDir, casesText: text, blocks, existingRaw, docName: path.basename(casesFile) });
  }
  const { files, swift } = refs;
  if (!files.size && !swift.size) {
    // 领取时已有的登记全部原样保留、本轮没有新增登记：只修订文档的再次分析无需执行测试，
    // 也不对领取时已登记的文件跑 lint；已执行的用例数为 0（如实随账本落盘，REQ-20261124-007）。
    return { analysisTests: { executed: 0, expectedRed: 0 } };
  }
  if (files.size) await f_lint(root, files);
  let total = 0;
  // BUG-20261218-011：JS 引用（.js / .mjs / .cjs）的红灯核验按 JS 栈推导的运行器执行，项目口径
  // 声明加载器时前置同一加载器；其余扩展名维持既有裸 node --test（不在本单范围）。
  const jsRunner = i_jsTestRunnerOf(root, { tsTestCommand });
  for (const [file, names] of files) {
    const pattern = `^(?:${[...names].map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`;
    const runner = i_languageOfFilePath(file) === 'js' ? jsRunner : { command: 'node', args: ['--test'] };
    const result = await f_execute(root, [...runner.args, '--test-name-pattern', pattern, file], file);
    f_checkRed(result, file, names);
    total += names.size;
  }
  // Swift 引用按 Swift 运行器核验（REQ-20261215-002 SPEC-01-2）：真实执行逐方法范围入口并要求
  // 有效断言红灯，不做 ESLint；过滤实参按真实测试 ID 形态逐方法构造（BUG-20261215-015：字面量
  // 形态、每个登记方法一条实参一条命令，不合并成带锚点的正则表达式；类型内用例实参带包裹类型
  // 链「目标.类型链/方法」，顶层用例保持「目标.方法」，BUG-20261221-011）。运行器按受检
  // 目录（root）的清单判定 Swift 执行模式（REQ-20261216-012 SPEC-02）：V1 swift test --filter、
  // V2 swift package --disable-sandbox atb-lintest --filter；非 SwiftPM 目录沿 V1 形态（既有行为）。
  const swiftMode = i_swiftModeOf(root);
  const runMode = swiftMode.swiftpm ? swiftMode.mode : 'v1';
  for (const group of f_groupSwiftByTarget(swift, { root, testDirs, swiftTargets })) {
    const label = group.target ? `Swift 测试目标 ${group.target}（${group.file}）` : group.file;
    for (const { name: method, chain } of group.methods) {
      const filter = i_swiftFilterArg(group.target, method, chain);
      const args = i_swiftRangeArgsOf(runMode, filter);
      const result = await f_execute(root, args, label, 'swift');
      f_checkSwiftRed(result, label, [method], i_swiftLabel(args));
    }
    total += group.methods.length;
  }
  // REQ-20261124-007：把本轮实际执行的用例数与预期红灯数随核验结论返回，由调用方随运行账本
  // 落盘（基本信息「AI 开发前的用例执行情况」的数据源）；门槛语义不变——登记的用例必须全部红灯。
  return { analysisTests: { executed: total, expectedRed: total } };
}

