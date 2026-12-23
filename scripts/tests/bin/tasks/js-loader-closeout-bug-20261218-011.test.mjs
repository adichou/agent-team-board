// BUG-20261218-011 合回前验证对登记 .mjs 关联用例须按项目 test 脚本口径前置 TS 加载器执行
//（红灯用例：现行 i_runCloseoutChecks / Async 的 files 组固定裸 node --test，缺加载器时用例间接
// import 的 .ts 加载报 ERR_UNKNOWN_FILE_EXTENSION，npm test 能通过的条目被稳定误拦、重试无效）。
// 本单实测现场（BUG-20261217-002 合回）同型：模拟 Agent 经宿主终端工具完整执行 atb.mjs
//（loop next → claim → 写登记 → report → run receipt），并发模式回执登记待合回，合回前验证在
// loop mergeback 串行合回时真实发起；node 在外部命令边界承接（spawnSync 同步面），命令账本
//（argv、cwd）作运行器装配的独立观测面，回包按真实 node v22 行为模拟（带加载器回 ok、缺加载器
// 回 ERR_UNKNOWN_FILE_EXTENSION）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_dependencyExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_ID = 'REQ-20261218-901'; // 夹具本地条目号（隔离假世界，不与真实条目相关）
const f_OWNER = 'dev-js-loader';
const f_JS_FILE = 'tests/unit/sample.test.mjs';
const f_CASE_NAME = '样例用例应通过';
const f_METHOD = 'testSample';

// 登记的 .mjs 用例夹具（真实形状）：顶部 import 一个 .ts 支持文件；裸 node --test 加载即报
// ERR_UNKNOWN_FILE_EXTENSION，带 TS 加载器（tsx）时可正常执行。
const f_JS_SOURCE = [
  "import { test } from 'node:test';",
  "import assert from 'node:assert/strict';",
  "import { caseConfig } from '../support/config.ts';",
  '',
  '// 间接加载 .ts 支持文件的 .mjs 关联用例（真实项目形状：test 脚本统一带 TS 加载器）。',
  `test('${f_CASE_NAME}', function ${f_METHOD}(t) {`,
  "  assert.equal(caseConfig.expectPass, true, '支持文件配置应为通过');",
  '});',
  '',
].join('\n');

// TS 支持文件夹具（idiom-defense 真实形状）：interface 与类型标注，裸 node 不能加载、tsx 可加载。
const f_TS_SUPPORT = [
  '// 真实形状：测试支持文件是 TypeScript（裸 node --test 加载报 ERR_UNKNOWN_FILE_EXTENSION）。',
  'export interface CaseConfig {',
  '  name: string;',
  '  expectPass: boolean;',
  '}',
  '',
  "export const caseConfig: CaseConfig = { name: '逐用例口径', expectPass: true };",
  '',
].join('\n');

// 条目用例文档：登记一条 .mjs 关联用例（合回前验证按登记引用收集并逐文件执行）。
const f_casesDoc = () => [
  '# 测试用例',
  '',
  '### EXPECT-02 合回前验证同口径',
  '',
  '##### SC-02 登记 .mjs 关联用例',
  '',
  '```code-ref-js',
  JSON.stringify({ path: f_JS_FILE, method: f_METHOD }),
  '```',
  '',
].join('\n');

// 基线入库文件：项目清单（test 脚本对 .ts 与 .mjs 统一声明 TS 加载器、devDependencies 声明 tsx）、
// 登记用例与其 .ts 支持文件。
const f_seedFiles = () => [
  ['package.json', `${JSON.stringify({
    name: 'demo-mixed-loader',
    version: '1.0.0',
    type: 'module',
    scripts: { test: 'node --import tsx --test "tests/**/*.test.ts" "tests/**/*.test.mjs"' },
    devDependencies: { tsx: '^4.19.0' },
  }, null, 2)}\n`],
  [f_JS_FILE, f_JS_SOURCE],
  ['tests/support/config.ts', f_TS_SUPPORT],
];

// 装配独立 Node 项目假世界：内存卷 + 真 Git（lite-cmd-git）+ 命令边界；node 只拦截 node --test
// 调用并按命令形态回包（带 TS 加载器回用例级 ok 行 + 退出码 0；缺加载器回真实加载失败形态：
// 退出码 1、只有文件级 not ok 行 + ERR_UNKNOWN_FILE_EXTENSION，与本单 README 最小复现实测一致），
// 其余回落内置虚拟命令；npm 兜底替身让合回结束的轮次全量测试不拉真实进程（即时成功）。
function f_loopWorld(t) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-js-loader-closeout-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  // 项目与潜在条目工作区是同级目录：依赖链接放在共同物理父目录上，真实依赖解析同时服务内存项目
  // 与其条目工作区。链接必须在 t_mock 前经 lite-fs 的真实直通创建。
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => {
    mgr.command('node').t_onRun(null);
    mgr.command('git').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_TEMP, { recursive: true, force: true });
  });
  // 排除清单附存放根依赖链接（i_dependencyExcludeRoots，BUG-20261222-017）：工作区布局下依赖
  // 在存放根 node_modules 链接里，清单不含该链接会被内存卷遮住，依赖检查误报缺失。
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs'))), ...i_dependencyExcludeRoots()] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const nodeCalls = [];
  mgr.command('node').t_onRun((call) => {
    const { argv, options } = call;
    if (!argv.includes('--test')) return undefined; // 非 node --test 调用回落内置虚拟命令
    nodeCalls.push({ argv: [...argv], cwd: String(options?.cwd ?? '') });
    if (argv.includes('--import')) return { status: 0, stdout: `ok 1 - ${f_CASE_NAME}\n`, stderr: '' };
    return {
      status: 1,
      stdout: `TAP version 13\nnot ok 1 - ${f_JS_FILE}\n`,
      stderr: `TypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".ts" for …/tests/support/config.ts\n`,
    };
  });
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  for (const dir of ['data/requirements', 'runtime/status', 'runtime/.locks', 'runtime/tasks', 'runtime/dispatch/runs']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  for (const [rel, content] of f_seedFiles()) {
    fs.mkdirSync(path.join(f_ROOT, path.dirname(rel)), { recursive: true });
    fs.writeFileSync(path.join(f_ROOT, rel), content);
  }
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: 'JS 用例逐用例运行按项目 test 脚本口径带 TS 加载器', createdAt: '2026-12-18T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} JS 用例逐用例运行按项目 test 脚本口径带 TS 加载器\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'package.json', 'tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', `chore: 测试基线 ${f_ID}`]);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), root: f_ROOT, nodeCalls };
}

/**
 * 场景：SC-02 合回前验证对登记 .mjs 关联用例按项目 test 脚本口径前置 TS 加载器执行，合回完成、
 * 不再误拦。输入：【文件】package.json 的 test 脚本为 node --import tsx --test 形态、清单声明 tsx、
 * tests/unit/sample.test.mjs 间接 import .ts 支持文件（基线入库）；【登记】条目用例文档登记一条
 * .mjs 引用；【链路】模拟 Agent 经宿主终端工具 loop next → claim → 写分析产出 → report → run
 * receipt（并发模式上报后延迟合回）→ loop mergeback 串行合回，合回前验证在合回时真实发起；
 * 【命令】node 替身按命令形态回包，npm 替身即时成功（合回后全量测试不拉真实进程）。
 * 预期 1：串行合回完成、无失败条目（现状验证命令缺加载器、用例被误判失败 → 断言红灯）；预期 2：
 * 登记的 .mjs 关联用例按 node --import tsx --test 形态执行，保留测试名过滤参数、在条目工作区根执行
 * （合回前验证按收口既有设计在工作区运行登记用例；现状裸 node --test 形态 → 断言红灯）。
 * 单号：BUG-20261218-011（EXPECT-02）。
 */
test('SC-02 合回前验证对登记 .mjs 用例按项目口径带加载器执行', async function testCloseoutRunsJsCaseWithProjectLoader(t) {
  const { agent, nodeCalls } = f_loopWorld(t);
  // 输入：领取并写入本单分析产出（登记 .mjs 关联用例一条）
  const claimed = await agent.run(['loop', 'next', '--by', f_OWNER, '--json']);
  assert.equal(claimed.code, 0, `前置：批量领取应成功：${claimed.err || claimed.out}`);
  const claim = JSON.parse(claimed.out.trim());
  const claimedNow = await agent.run(['claim', claim.itemId, '--by', f_OWNER, '--run', claim.runId]);
  assert.equal(claimedNow.code, 0, `前置：认领应成功：${claimedNow.err || claimedNow.out}`);
  const worktree = (await agent.json(['show', claim.itemId])).worktree;
  assert.equal(typeof worktree?.path, 'string', '前置：领取应返回工作区路径');
  const itemDir = path.join(worktree.path, 'agent-team-board', 'data', 'requirements', claim.itemId);
  fs.mkdirSync(itemDir, { recursive: true });
  fs.writeFileSync(path.join(itemDir, 'test-cases.md'), f_casesDoc());
  // 上报并交回执：并发模式下上报登记「待合回」，合回（含合回前验证）由 loop mergeback 发起
  const report = await agent.run(['report', claim.itemId, '--framework', 'node:test', '--summary', 'JS 用例按项目口径带加载器', '--by', f_OWNER, '--run', claim.runId]);
  assert.equal(report.code, 0, `前置：上报应成功：${report.err || report.out}`);
  const receipt = await agent.json(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(receipt.autoCommit?.status, 'deferred', `前置：并发模式上报应登记待合回：${JSON.stringify(receipt.autoCommit).slice(0, 200)}`);
  // 串行合回：合回前验证对登记的 .mjs 关联用例真实发起（node 同步面承接）
  const mergeback = await agent.json(['loop', 'mergeback', '--by', f_OWNER, '--json']);
  // 预期 1：合回完成（现状验证命令缺加载器、登记用例被误判失败 → 合回失败 → 红灯）
  assert.equal(mergeback.failed, 0, `不应有合回失败条目：${JSON.stringify(mergeback).slice(0, 400)}`);
  assert.equal(mergeback.merged, 1, `串行合回应完成：${JSON.stringify(mergeback).slice(0, 400)}`);
  // 预期 2：登记的 .mjs 关联用例按 node --import tsx --test 形态执行，保留过滤参数、在条目工作区根
  // 执行（现状裸 node --test 形态 → 红灯）
  const jsCalls = nodeCalls.filter((call) => call.argv.some((a) => String(a).endsWith(f_JS_FILE)));
  assert.ok(jsCalls.length >= 1, `登记的 .mjs 关联用例应被真实执行，node 账本：${JSON.stringify(nodeCalls)}`);
  assert.deepEqual(jsCalls[0].argv.slice(0, 3), ['--import', 'tsx', '--test'], `.mjs 关联用例命令应前置项目 test 脚本声明的加载器：${JSON.stringify(jsCalls[0].argv)}`);
  assert.ok(jsCalls[0].argv.includes('--test-name-pattern'), `应保留 --test-name-pattern 精确匹配：${JSON.stringify(jsCalls[0].argv)}`);
  assert.ok(jsCalls[0].argv.some((a) => String(a).includes(f_CASE_NAME)), `过滤参数应命中登记用例名：${JSON.stringify(jsCalls[0].argv)}`);
  assert.equal(jsCalls[0].cwd, worktree.path, `.mjs 关联用例应在条目工作区根执行：${jsCalls[0].cwd}`);
});
