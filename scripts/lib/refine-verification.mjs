// 完善回执的测试门槛：引用先解析，真实 lint 后运行，全部核验成功才允许调用方落完成账本。
import fs from 'litenvi-node/lite-fs.mjs';
import childProcess from 'litenvi-node/lite-child_process.mjs';
import { setTimeout, clearTimeout } from 'litenvi-node/lite-timer.mjs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { i_resolveCaseRef } from './case-source.mjs';

const f_TIMEOUT_MS = 60_000;
const f_REF_EXAMPLE = '```code-ref-js\n{"path":"scripts/tests/bin/example.test.mjs","method":"testExample"}\n```';

// 私有：命令超时、启动错误和信号均显式结算，终止后忽略迟到输出。
function f_execute(root, args, file) {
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
      child = childProcess.spawn('node', args, { cwd: root, env });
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

// 私有：解析一个引用块（JSON 对象、项目内相对路径、解析到唯一具名测试）；不合法时抛错，错误信息
// 带块序号。解析成功返回 { file（项目根相对路径）, filename（绝对路径）, method, caseName }。
function f_resolveBlock(root, block, index) {
  const where = `引用块 ${index + 1}：`;
  let ref;
  try {
    ref = JSON.parse(block[1]);
  } catch { throw new Error(`${where}引用 JSON 无法解析`); }
  if (!ref || typeof ref !== 'object' || Array.isArray(ref)) throw new Error(`${where}引用 JSON 必须是对象`);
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

// 私有：每个引用必须解析到唯一具名测试，收集所有错误后一次反馈。existingRaw 为领取时已有的
// 引用块原文（REQ-20261125-004 SPEC-05）：全部引用块照旧解析（解析不了的照旧拒绝），但只有
// 本轮新登记的引用块进入 lint 与执行集合——领取时已有的用例不执行、不 lint。
function f_references(root, blocks, existingRaw = new Set()) {
  const files = new Map(), errors = [];
  blocks.forEach((block, index) => {
    try {
      const ref = f_resolveBlock(root, block, index);
      if (existingRaw.has(block[1])) return; // 领取时已有的登记：只解析不核验
      if (!files.has(ref.filename)) files.set(ref.filename, new Set());
      files.get(ref.filename).add(ref.caseName);
    } catch (error) { errors.push(error.message); }
  });
  if (errors.length) throw new Error(`测试引用核验未通过：\n${errors.join('\n')}`);
  return files;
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

// 内部：新增门槛仅对 litenvi 生效（V2）的项目执行，声明与实际核验均不修改账本。
// litenviEnabled（REQ-20261214-004）：调用方传入的「生效模式」——true=V2 照常核验、false=V1
// 跳过红灯核验、null/缺省回落清单推导（清单声明 litenvi-node 才核验，行为不变）。
// existingRefs（REQ-20261125-004 SPEC-05）：领取时已有的引用块原文清单——原文逐字一致的引用块
// 属「领取时已有的登记」，不再要求红灯、不执行、也不对其文件跑 lint；本轮新登记的引用块照旧
// 要求真实执行的有效断言红灯。声明与引用块冲突、无引用块等行为不变。
export async function i_verifyRefineTests({ root, itemDir, noRedTests = false, reason = '', existingRefs = [], litenviEnabled = null }) {
  const manifestFile = path.join(root, 'package.json');
  if (!fs.existsSync(manifestFile)) return {};
  if (litenviEnabled === false) return {}; // 生效 V1：不作红灯核验（SPEC-05）
  if (litenviEnabled !== true) {
    const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
    if (!Object.hasOwn({ ...manifest.dependencies, ...manifest.devDependencies }, 'litenvi-node')) return {};
  }
  const casesFile = ['test-cases.md', 'testcase.md'].map(name => path.join(itemDir, name)).find(file => fs.existsSync(file));
  const text = casesFile ? fs.readFileSync(casesFile, 'utf8') : '';
  const blocks = [...text.matchAll(/```code-ref-js[ \t]*\r?\n([\s\S]*?)```/g)];
  if (noRedTests) {
    reason = String(reason).trim();
    if (!reason) throw new Error('--no-red-tests 声明必须携带非空 --reason 原因');
    if ([...reason].length > 200) throw new Error('无红灯声明 reason 超过 200 字，请精简原因');
    if (blocks.length) throw new Error('--no-red-tests 声明与已有 code-ref-js 引用冲突：请去掉声明按常规核验');
    return { noRedTests: true, reason };
  }
  if (!blocks.length) throw new Error(`test-cases.md 缺少 code-ref-js 引用块，请逐例登记，例如：\n${f_REF_EXAMPLE}`);
  const existingRaw = new Set(Array.isArray(existingRefs) ? existingRefs.filter(item => typeof item === 'string') : []);
  const files = f_references(root, blocks, existingRaw);
  if (!files.size) {
    // 领取时已有的登记全部原样保留、本轮没有新增登记：只修订文档的再次分析无需执行测试，
    // 也不对领取时已登记的文件跑 lint；已执行的用例数为 0（如实随账本落盘，REQ-20261124-007）。
    return { analysisTests: { executed: 0, expectedRed: 0 } };
  }
  await f_lint(root, files);
  let total = 0;
  for (const [file, names] of files) {
    const pattern = `^(?:${[...names].map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`;
    const result = await f_execute(root, ['--test', '--test-name-pattern', pattern, file], file);
    f_checkRed(result, file, names);
    total += names.size;
  }
  // REQ-20261124-007：把本轮实际执行的用例数与预期红灯数随核验结论返回，由调用方随运行账本
  // 落盘（基本信息「AI 开发前的用例执行情况」的数据源）；门槛语义不变——登记的用例必须全部红灯。
  return { analysisTests: { executed: total, expectedRed: total } };
}

