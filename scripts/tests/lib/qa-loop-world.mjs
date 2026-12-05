// REQ-20260908-024 AI 测试 loop 的黑盒用例共享装配（litenvi lite 内存世界）。
// 装配一个独立项目：内存卷里的看板目录、若干「待测试」条目（in-progress 且已上报）、dev 上的基线提交。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree）。
// 命令边界只接管三类外部命令，atb 的命令构造、输出解析与落账都真实执行：
//   · ESLint：用仓库真实的 eslint.config.mjs 和 ESLint 的 Linter 检查 atb 传入的文件（真实规则、真实诊断）；
//   · node --test：按用例登记的红灯清单给出 TAP（用例标了哪条红就哪条红，其余为绿）；
//   · npm run lint：经用户命令替身按用例给的退出码回应（合回前验证用）。
// 本文件只做装配、操作与观测，不含断言；断言写在各用例里。
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { Linter } from 'eslint';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { createConfig } from '../../../eslint.config.mjs';
import { i_gitFace } from './atb-git-proxy.mjs';
import { i_boardData, i_openBoard } from './lite-board.mjs';

// 私有：真实仓库根、litenvi 源码根与样例项目里 atb 桩入口指向的真实入口地址。
const f_REPOSITORY = fileURLToPath(new URL('../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));
const f_ATB_ENTRY = new URL('../../atb.mjs', import.meta.url); // 真实入口 scripts/atb.mjs（本文件在 scripts/tests/lib/ 下）
const f_ATB_URL = JSON.stringify(f_ATB_ENTRY.href);
const f_ATB_PATH = fileURLToPath(f_ATB_ENTRY);
// 内部：样例项目的测试目录（登记用例都写在这里）——放在仓库 lint 规则认可的 bin 测试分区内，
// 样例测试文件才能通过真实 lint（规则要求测试文件归入一个分区）。
export const i_qaDir = 'scripts/tests/bin/qa';

// 私有：把用例名按字面量传给 Node 的正则（与产品构造 --test-name-pattern 的转义同形）。
function f_escape(name) {
  return name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// 内部：在某个目录下写一个文件（按需建父目录）。
export function i_qaWrite(root, rel, text) {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
  fs.writeFileSync(path.join(root, rel), text);
}

// 私有：示例测试文件的源码——经 lite 虚拟子进程执行真实 atb 入口（package.json 的 bin 声明）并断言
// 退出码；expectedCode 为 0 时写出的是绿灯，为 1 时是断言红灯。
function f_sampleSource({ itemId, methodName, caseName, expectedCode, scriptsDir }) {
  return `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import fs from 'litenvi-node/lite-fs.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
/**
 * 场景：${itemId} 给核验器提供真实入口输入：帮助命令成功退出，样本按登记断言退出码。
 */
test(${JSON.stringify(caseName)}, async function ${methodName}(t) {
  fs.t_mock({ exclude: [${JSON.stringify(f_REPOSITORY)}, ${JSON.stringify(scriptsDir)}] });
  child.t_mock();
  t_install();
  t.after(() => { child.t_unmock(); fs.t_unmock(); });
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, ${expectedCode}, '帮助命令的退出码应与登记的期望一致');
});
`;
}

// 内部：生成一条示例用例的登记信息与源码，并把用例名登记进 fixture（TAP 边界据此识别哪些用例参与执行）。
// expectedCode 为 0 是绿灯、为 1 是断言红灯；file 是项目根相对路径。
export function i_qaSample(fixture, { itemId, file, methodName, caseName, expectedCode = 0 }) {
  fixture.caseNames.add(caseName);
  const source = f_sampleSource({ itemId, methodName, caseName, expectedCode, scriptsDir: path.join(fixture.root, 'scripts') });
  return { path: file, method: methodName, caseName, source };
}

// 内部：用例文档里一条用例说明（含 code-ref-js 登记块）的 markdown 文本。
export function i_qaCaseSection({ number, title, file, methodName, expect }) {
  return `##### ${number} ${title}

- 前置：条目已上报，处于待测试。
- 预期：${expect}

\`\`\`code-ref-js
${JSON.stringify({ path: file, method: methodName })}
\`\`\`

`;
}

// 内部：一条「待测试」条目的装配描述。number 决定单号与上报时间的先后（数字越小上报越早）；
// existing 为 true 时条目已有一条登记在册的用例；其余字段覆盖状态文件里的同名值。
// 上报时间的分钟段按两位数字补零（REQ-20261204-007 的并行用例要装配 10 条以上条目）：不补零时
// number≥10 会拼出「01:010」，按字典序反而排在「01:02」之前，破坏本条声明的先后契约。
export function i_qaItem(number, overrides = {}) {
  const id = `REQ-20261204-${String(770 + number).padStart(3, '0')}`;
  const reportedAt = `2026-12-04T01:${String(number).padStart(2, '0')}:00.000Z`;
  return { id, number, title: `待测试条目 ${number}`, reportedAt, status: 'in-progress', existing: true, ...overrides };
}

// 内部：条目在项目里的相对目录（看板数据区）。
export function i_qaItemRel(id) {
  return `agent-team-board/data/requirements/${id}`;
}

// 私有：条目领取时已有的那条示例用例（登记在册，用例名全项目唯一）。
function f_qaExisting(root, id) {
  const number = Number(String(id).slice(-3)) - 770;
  const caseName = `已有用例 ${number}：帮助命令退出码为 0`;
  const source = f_sampleSource({ itemId: id, methodName: 'testExistingCase', caseName, expectedCode: 0, scriptsDir: path.join(root, 'scripts') });
  return { path: `${i_qaDir}/existing-${String(id).toLowerCase()}.test.mjs`, method: 'testExistingCase', caseName, source };
}

// 私有：条目用例文档的初始内容（已有用例一条；没有已有用例时写「暂无」）。
function f_casesDoc(it, existing) {
  const head = `# 测试用例 — ${it.id} ${it.title}\n\n## 用例统计\n\n`;
  if (!existing) return `${head}暂无。\n\n## 具体用例\n`;
  return `${head}总数 1 条。\n\n## 具体用例\n\n### 1 示例规格\n\n#### 正常流程\n\n`
    + i_qaCaseSection({ number: '1.1', title: existing.caseName, file: existing.path, methodName: existing.method, expect: '帮助命令退出码为 0。' });
}

// 私有：种一条条目的文档与已有用例的测试文件（设计 / 用例 / 测试报告；状态文件由调用方写）。
function f_seedDocs(fixture, it) {
  const rel = i_qaItemRel(it.id);
  const existing = it.existing ? f_qaExisting(fixture.root, it.id) : null;
  if (existing) {
    fixture.caseNames.add(existing.caseName);
    i_qaWrite(fixture.root, existing.path, existing.source);
  }
  i_qaWrite(fixture.root, `${rel}/README.md`, `# ${it.id} ${it.title}\n\n## 描述\n\n这是一条用于验证 AI 测试 loop 的示例需求。\n`);
  i_qaWrite(fixture.root, `${rel}/design.md`, `# 设计 — ${it.id}\n\n示例设计说明。\n`);
  i_qaWrite(fixture.root, `${rel}/test-cases.md`, f_casesDoc(it, existing));
  i_qaWrite(fixture.root, `${rel}/test-report.md`, `# 测试报告 — ${it.id} ${it.title}\n\n- 时间：${it.reportedAt}\n\n## 总结\n\n开发自测通过。\n`);
  return existing;
}

// 私有：种一条条目（登记模板文档 + 状态文件；有已有用例时一并写出测试文件）。
function f_seedItem(fixture, it) {
  const existing = f_seedDocs(fixture, it);
  const at = it.reportedAt;
  const state = {
    id: it.id, type: 'requirement', title: it.title, status: it.status, parent: null, owner: it.owner ?? null,
    createdAt: at, updatedAt: at,
    agentCompletedAt: it.agentCompletedAt === undefined ? at : it.agentCompletedAt,
    lastReport: it.lastReport === undefined ? { at, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null } : it.lastReport,
    history: [],
  };
  fs.writeFileSync(`${fixture.board}/runtime/status/${it.id}.json`, JSON.stringify(state));
  return { ...existing, id: it.id };
}

// 私有：样例项目的公共文件——清单（依赖与 lint 脚本）、仓库原样的 ESLint 配置、指向真实入口的 atb 桩、
// 依赖目录链接。litenvi 为 false 时清单不声明 litenvi-node（核验门槛随之关闭的项目形态）。
// linkDependencies 为 false 时不建卷内依赖链接（看板服务世界：基线提交由 lite-board 建立，不收链接）。
function f_projectFiles(fixture, { litenvi, linkDependencies = true }) {
  const manifest = { name: 'demo', version: '1.0.0', type: 'module', bin: { atb: 'scripts/atb.mjs' } };
  if (litenvi) manifest.dependencies = { 'litenvi-node': '0.1.0' };
  manifest.scripts = { lint: 'eslint . --max-warnings 0' };
  i_qaWrite(fixture.root, 'package.json', `${JSON.stringify(manifest, null, 2)}\n`);
  i_qaWrite(fixture.root, 'eslint.config.mjs', fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  i_qaWrite(fixture.root, 'scripts/atb.mjs', `import ${f_ATB_URL};\n`);
  // hooks 目录随基线提交进入工作区：仓库 lint 规则核对测试入口时会检查项目根下有没有这个目录
  i_qaWrite(fixture.root, 'hooks/.keep', '');
  if (linkDependencies) fs.symlinkSync(path.join(f_REPOSITORY, 'node_modules'), path.join(fixture.root, 'node_modules'), 'dir');
}

// 私有：真实 ESLint 检查——用仓库真实配置与 Linter 核对 atb 传入的文件；诊断本身即真实规则的结果。
function f_realLint(fixture, cwd, files) {
  const results = files.map((file) => {
    const filename = path.resolve(cwd, file);
    const messages = new Linter({ cwd }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
    return { filePath: filename, messages, errorCount: messages.filter((m) => m.severity === 2).length, warningCount: messages.filter((m) => m.severity === 1).length };
  });
  return { status: results.some((r) => r.errorCount || r.warningCount) ? 1 : 0, stdout: JSON.stringify(results), stderr: '' };
}

// 私有：按红灯清单生成 TAP——登记在 pattern 里的用例逐条给出 ok / not ok，红灯带断言码与失败信息。
function f_tap(fixture, argv) {
  const pattern = String(argv[argv.indexOf('--test-name-pattern') + 1]);
  const names = [...fixture.caseNames].filter((name) => pattern.includes(f_escape(name)));
  const lines = ['TAP version 13'];
  let failed = 0;
  names.forEach((name, index) => {
    const red = fixture.red.has(name);
    if (red) failed++;
    lines.push(`${red ? 'not ok' : 'ok'} ${index + 1} - ${name}`, '    ---', '    duration_ms: 0.5', "    location: 'spec/test/sample.test.mjs:8:1'");
    if (red) lines.push("    failureType: 'testCodeFailure'", '    error: |-', `      用例「${name}」断言失败：帮助命令的退出码与登记的期望不一致`, "    code: 'ERR_ASSERTION'");
    lines.push('    ...');
  });
  lines.push(`1..${names.length}`, `# tests ${names.length}`, `# pass ${names.length - failed}`, `# fail ${failed}`, '');
  return { status: failed ? 1 : 0, stdout: lines.join('\n'), stderr: '' };
}

// 私有：node 命令边界——只接管 ESLint 与 node --test 两类调用，其余（atb 自身的执行）回落内置命令。
// 合回前验证总是先跑 npm run lint 再跑登记用例，所以用「npm 是否已被调用过」给调用标阶段：
// verify = done 回执对新登记用例的核验，merge = 合回前验证。
function f_nodeBoundary(fixture, call) {
  const phase = fixture.npmCalls.length ? 'merge' : 'verify';
  const argv = call.argv.map(String);
  if (argv.some((arg) => /eslint[\\/](?:bin[\\/]eslint\.js|package\.json)$/.test(arg))) {
    const cwd = call.options?.cwd ?? fixture.root;
    const files = argv.filter((arg) => /\.(?:mjs|cjs|js)$/.test(arg) && !arg.includes('eslint'));
    fixture.lintCalls.push({ files, cwd, phase });
    return fixture.lint ? fixture.lint(call) : f_realLint(fixture, cwd, files);
  }
  if (argv.includes('--test')) {
    fixture.testCalls.push({ file: argv.at(-1), pattern: String(argv[argv.indexOf('--test-name-pattern') + 1] ?? ''), cwd: call.options?.cwd, phase });
    return fixture.tap ? fixture.tap(call) : f_tap(fixture, argv);
  }
  return undefined;
}

// 私有：建一个 fixture（观测账本 + 可调的边界输入）。red 是标红的用例名集合；caseNames 是已知用例名；
// testCalls / lintCalls / npmCalls 记录命令边界收到的调用；npmLintExitCode 是 npm run lint 的退出码；
// tap / lint 可整体替换 TAP / lint 边界的回包（用例注入异常输出）。命令边界的闭包读的就是这里建的对象：
// 用例拿到的是它的浅拷贝（另带宿主 Agent 等字段），所以要整体替换边界回包或改退出码时走 setXxx 方法
//（改的是原对象），往集合 / 数组里添加则不受影响。
function f_qaFixture(root) {
  const board = `${root}/agent-team-board`;
  const fixture = { root, board, red: new Set(), caseNames: new Set(), testCalls: [], lintCalls: [], npmCalls: [], npmLintExitCode: 0, tap: null, lint: null };
  fixture.setTap = (fn) => { fixture.tap = fn; };
  fixture.setLint = (fn) => { fixture.lint = fn; };
  fixture.setNpmLintExit = (code) => { fixture.npmLintExitCode = code; };
  fixture.itemDir = (id, at = root) => path.join(at, i_qaItemRel(id));
  fixture.casesPath = (id, at = root) => path.join(fixture.itemDir(id, at), 'test-cases.md');
  fixture.statusPath = (id) => `${board}/runtime/status/${id}.json`;
  fixture.status = (id) => JSON.parse(fs.readFileSync(fixture.statusPath(id), 'utf8'));
  fixture.patchStatus = (id, patch) => fs.writeFileSync(fixture.statusPath(id), JSON.stringify({ ...fixture.status(id), ...patch }));
  fixture.lockPath = (id) => `${board}/runtime/.locks/${id}.lock`;
  fixture.runsDir = `${board}/runtime/test/runs`;
  fixture.runPath = (runId) => `${fixture.runsDir}/${runId}/run.json`;
  fixture.run = (runId) => JSON.parse(fs.readFileSync(fixture.runPath(runId), 'utf8'));
  fixture.runIds = () => (fs.existsSync(fixture.runsDir) ? fs.readdirSync(fixture.runsDir) : []);
  fixture.loopPath = `${board}/runtime/test/loop.json`;
  fixture.worktreeRecordPath = (id) => `${board}/runtime/workspaces/${id}.json`;
  fixture.gitAt = (dir, argv) => child.spawnSync('git', argv, { cwd: dir, encoding: 'utf8' });
  return fixture;
}

// 内部：在真实磁盘上预留条目工作区目录（<项目根>-worktrees/<条目编号>），各带一个指向仓库真实
// node_modules 的链接——atb 在工作区里解析 ESLint 走的是 Node 自带的模块解析（真实文件系统）。
// 须在内存卷 mock 之前调用；返回工作区存放根（用例结束时清理）。
function f_reserveWorktreeDirs(root, itemIds) {
  const wtRoot = `${root}-worktrees`;
  for (const id of itemIds) {
    const dir = path.join(wtRoot, id);
    fs.mkdirSync(dir, { recursive: true });
    fs.symlinkSync(path.join(f_REPOSITORY, 'node_modules'), path.join(dir, 'node_modules'), 'dir');
  }
  return wtRoot;
}

// 私有：给 fixture 安装命令边界（node 两类调用 + npm 替身）与 Git / 系统命令集，返回复位 node 命令钩子的
// 清理函数（调用方登记到用例收尾）。需在 lite 文件卷与子进程门面 mock 之后调用。
function f_installBoundary(fixture) {
  t_installOs();
  t_installGit();
  const node = mgr.command('node');
  node.t_onRun((call) => f_nodeBoundary(fixture, call));
  mgr.t_defineUserCommand('npm', {
    i_runSync(argv, context) {
      fixture.npmCalls.push({ argv: argv.join(' '), cwd: context.cwd() });
      return { status: fixture.npmLintExitCode, stdout: '', stderr: fixture.npmLintExitCode ? 'lint 检查未通过（用例注入）' : '' };
    },
  });
  return () => node.t_onRun(null);
}

// 私有：种入全部条目（文档、状态文件、已有用例的测试文件）。
function f_seedItems(fixture, items) {
  return items.map((it) => f_seedItem(fixture, it));
}

// 内部：装配一个独立项目（命令行黑盒世界）：内存卷里的项目根、看板骨架、样例项目文件、条目与 dev 上的
// 基线提交。git 为 false 时不建仓库（非 Git 项目）；files 是进入基线提交的额外文件（项目根相对路径）。
// 返回 fixture（见 i_qaFixture）加 agent（经宿主工具与钩子执行 atb）与 human（人工终端）。
export function i_qaWorld(t, { items = [i_qaItem(1)], files = {}, git = true, litenvi = true } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-qa-loop-')));
  // 真盘预留：条目工作区目录与依赖链接。atb 用 Node 自带的模块解析从工作区找 ESLint，那是真实文件系统
  // 上的查找（不经内存卷），所以工作区位置要真实存在并有指向真实依赖的链接；工作区里的文件仍落内存卷。
  const wtRoot = f_reserveWorktreeDirs(root, items.map((it) => it.id));
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT] });
  child.t_mock();
  t.after(() => { child.t_unmock(); fs.t_unmock(); fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(wtRoot, { recursive: true, force: true }); });
  const fixture = f_qaFixture(root);
  t.after(f_installBoundary(fixture));
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${fixture.board}/${dir}`, { recursive: true });
  }
  f_projectFiles(fixture, { litenvi });
  const existing = f_seedItems(fixture, items);
  for (const [rel, text] of Object.entries(files)) i_qaWrite(root, rel, text);
  const gitFace = i_gitFace(root);
  if (git) {
    fs.writeFileSync(`${root}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
    gitFace.i_run(['init', '-b', 'dev']);
    gitFace.i_run(['add', '-A', '--', '.']);
    gitFace.i_run(['commit', '-m', 'chore: 测试基线']);
  }
  // 返回的就是 fixture 本身（命令边界闭包读写的那个对象）。宿主 Agent 与人工终端由各用例文件自己建立
  //（i_createMockAgent / i_createHumanTerminal），用例文件里的世界函数对它做浅拷贝再带上 agent / human
  return Object.assign(fixture, { git: gitFace, existing: existing[0] ?? null });
}

// 内部：经 lite 虚拟 node 子进程执行真实 atb 入口（与调度会话同边界；看板服务世界里不经宿主钩子）。
// 返回 { code, stdout, stderr }。
export async function i_qaCli(root, args) {
  // --dir 显式指定项目根：看板服务世界的进程 cwd 是公共假根，不指向本项目
  const proc = child.spawn('node', [f_ATB_PATH, ...args, '--dir', root], { cwd: root });
  let stdout = '';
  let stderr = '';
  proc.stdout.on('data', (chunk) => { stdout += String(chunk); });
  proc.stderr.on('data', (chunk) => { stderr += String(chunk); });
  const closed = await child.waitForClose(proc);
  return { ...closed, stdout, stderr };
}

// 内部：在条目工作区（或主看板目录）里追加一条新用例——写出用例代码，并在用例文档末尾追加带 code-ref-js
// 登记块的用例说明（模拟执行者补用例后的落盘结果）。
export function i_qaAddCase(fixture, { root, itemId, sample, number = '1.2', title, expect = '帮助命令退出码为 0。' }) {
  i_qaWrite(root, sample.path, sample.source);
  const doc = `${root}/${i_qaItemRel(itemId)}/test-cases.md`;
  fs.appendFileSync(doc, i_qaCaseSection({ number, title, file: sample.path, methodName: sample.method, expect }));
  fixture.added = fixture.added || [];
  fixture.added.push({ root, sample });
}

// 私有：看板服务世界里的条目（lite-board 种子形态）——由 i_qaItem 的装配描述转换。
function f_qaBoardItem(it) {
  const at = it.reportedAt;
  return {
    id: it.id, type: 'requirement', title: it.title, status: it.status, description: `${it.title} 的原始描述。`,
    parent: null, owner: it.owner ?? null, createdAt: at, updatedAt: at,
    agentCompletedAt: it.agentCompletedAt === undefined ? at : it.agentCompletedAt,
    lastReport: it.lastReport === undefined ? { at, coverage: null, framework: 'node:test', summary: '开发自测通过', runId: null } : it.lastReport,
    history: [], docs: {},
  };
}

// 内部：装配带看板服务的 AI 测试项目（给需要服务端行为的用例：延后合回的空闲补做由看板轮询 / 定时到期检查
// 触发）。项目根是真实临时目录：看板与文件仍在内存卷里，真盘上只预留条目工作区目录与依赖链接（atb 在
// 工作区里解析 ESLint 走 Node 自带的模块解析，那是真实文件系统上的查找）。条目文档、状态文件与 dev 上的
// 基线提交由 lite-board 建立。返回 fixture（见 i_qaFixture）加 open（lite-board 夹具：page / environment）。
export async function i_qaBoardWorld(t, { items = [i_qaItem(1)] } = {}) {
  // 复位到原生：工作区目录的预留要落在真实磁盘上（上一例留下的内存卷不保留真盘内容）
  fs.t_unmock();
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-qa-board-')));
  const wtRoot = f_reserveWorktreeDirs(root, items.map((it) => it.id));
  t.after(() => {
    fs.t_unmock();
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(wtRoot, { recursive: true, force: true });
  });
  const fixture = f_qaFixture(root);
  let resetBoundary = () => {};
  const open = await i_openBoard(t, i_boardData({
    projectRoot: root,
    items: items.map(f_qaBoardItem),
    seed() {
      f_projectFiles(fixture, { litenvi: true, linkDependencies: false });
      f_seedItemsDocs(fixture, items);
    },
    setup() { resetBoundary = f_installBoundary(fixture); },
  }));
  t.after(() => resetBoundary());
  return Object.assign(fixture, { open });
}

// 私有：只种条目文档与已有用例的测试文件（状态文件由 lite-board 按条目描述写）。
function f_seedItemsDocs(fixture, items) {
  return items.map((it) => ({ ...f_seedDocs(fixture, it), id: it.id }));
}
