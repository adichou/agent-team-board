// REQ-20261216-009 关联复验与合回验证对登记的 TypeScript 用例使用一致运行器：收口链路用例
//（bin 分区）——模拟 Agent 经宿主终端工具完整执行 atb.mjs（loop next → claim → 写分析产出 →
// report → run receipt），并发模式回执登记待合回，合回前验证在 loop mergeback 串行合回时真实发起。
// 项目混用 JS 与 TS 测试：tests/unit/sample.test.mjs（既有 node --test 形态）与 tests/ui/home.test.ts
//（tsx 加载形态，清单声明 tsx）各登记一条 code-ref-js 引用；node 在外部命令边界承接（spawnSync
// 同步面），命令账本（argv、cwd）作运行器装配的独立观测面。实现已在开发轮落地（run-20261216-1129）；
// 分析交回复核轮（run-20261216-195206-32fd）修订执行目录断言：合回前验证按收口既有设计在条目
// 工作区执行登记用例，TS 与 JS 两条调用的 cwd 均为工作区根，不是主项目根。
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

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_ID = 'REQ-20261216-009';
const f_OWNER = 'dev-ts';
const f_TS_FILE = 'tests/ui/home.test.ts';
const f_TS_CASE = '首页展示首关和开始守关按钮';
const f_TS_METHOD = 'testGameHome';
const f_JS_FILE = 'tests/unit/sample.test.mjs';
const f_JS_CASE = '样例用例应通过';
const f_JS_METHOD = 'testSample';

// idiom-defense 真实用例形状的最小 TS 夹具（语法形态同 ui 分区文件）：extensionless 相对导入、
// interface 与类型标注；文件内容不真实执行，node 在命令边界承接。
const f_TS_SOURCE = [
  "import assert from 'node:assert/strict';",
  "import { test } from 'node:test';",
  "import { i_startPreview } from './support/preview';",
  '',
  'interface PreviewHandle {',
  '  port: number;',
  '  ready(): Promise<boolean>;',
  '  stop(): void;',
  '}',
  '',
  '// 启动预览命令，在真实浏览器中等待关卡首页完成渲染。',
  `test('${f_TS_CASE}', async function ${f_TS_METHOD}(t): Promise<void> {`,
  '  const preview: PreviewHandle = await i_startPreview(t);',
  '  try {',
  "    assert.ok(preview.port > 0, '预览端口应为正数');",
  "    assert.equal(await preview.ready(), true, '预览应就绪');",
  '  } finally {',
  '    preview.stop();',
  '  }',
  '});',
  '',
].join('\n');

const f_TS_SUPPORT = [
  "import type { TestContext } from 'node:test';",
  '',
  'export interface StartedPreview {',
  '  port: number;',
  '  ready(): Promise<boolean>;',
  '  stop(): void;',
  '}',
  '',
  '// 启动本地预览服务（真实项目里由 tsx 驱动）。',
  'export async function i_startPreview(t: TestContext): Promise<StartedPreview> {',
  '  return { port: 4173, ready: async () => true, stop: () => undefined };',
  '}',
  '',
].join('\n');

// JS 对照夹具：既有 node --test 形态（不带加载器参数）。
const f_JS_SOURCE = [
  "import { test } from 'node:test';",
  '',
  '// 样例 JS 用例（对照既有 node --test 形态；命令输出由测试替身装配）。',
  `test('${f_JS_CASE}', function ${f_JS_METHOD}(t) {`,
  "  t.diagnostic('样例文件不真实执行，由命令替身承接');",
  '});',
  '',
].join('\n');

// 条目用例文档：JS 与 TS 各登记一条引用（JS 在前，收口按登记顺序执行）。
const f_casesDoc = () => [
  '# 测试用例',
  '',
  '### SPEC-03 收口复验一致运行器',
  '',
  '##### SC-03 混用项目各按运行器执行',
  '',
  '```code-ref-js',
  JSON.stringify({ path: f_JS_FILE, method: f_JS_METHOD }),
  '```',
  '',
  '```code-ref-js',
  JSON.stringify({ path: f_TS_FILE, method: f_TS_METHOD }),
  '```',
  '',
].join('\n');

// 基线入库文件：项目清单（声明 tsx）、两类测试文件与其支持文件。
const f_seedFiles = () => [
  ['package.json', `${JSON.stringify({ name: 'demo-ts', version: '1.0.0', type: 'module', devDependencies: { tsx: '^4.19.0' } }, null, 2)}\n`],
  [f_TS_FILE, f_TS_SOURCE],
  ['tests/ui/support/preview.ts', f_TS_SUPPORT],
  [f_JS_FILE, f_JS_SOURCE],
];

// 装配独立 Node 项目假世界：内存卷 + 真 Git（lite-cmd-git）+ 命令边界；node 只拦截 node --test
// 调用（记录 argv、cwd 后按通过回包），其余回落内置虚拟命令。
function f_loopWorld(t) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-ts-closeout-')));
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
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  const nodeCalls = [];
  mgr.command('node').t_onRun((call) => {
    const { argv, options } = call;
    if (!argv.includes('--test')) return undefined; // 非 node --test 调用回落内置虚拟命令
    nodeCalls.push({ argv: [...argv], cwd: String(options?.cwd ?? '') });
    return { status: 0, stdout: `ok 1 - ${f_JS_CASE}\nok 2 - ${f_TS_CASE}\n`, stderr: '' };
  });
  // npm 兜底替身：合回结束的轮次全量测试不拉真实进程（即时成功）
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
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'planned', title: '支持在 ATB 中发现、登记和运行 TypeScript 测试', createdAt: '2026-12-16T00:00:00Z', history: [] }));
  const doc = `${f_BOARD}/data/requirements/${f_ID}`;
  fs.mkdirSync(doc, { recursive: true });
  fs.writeFileSync(`${doc}/README.md`, `# ${f_ID} 支持在 ATB 中发现、登记和运行 TypeScript 测试\n`);
  fs.writeFileSync(`${doc}/design.md`, `# 设计 ${f_ID}\n`);
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'hooks', 'scripts', 'package.json', 'tests', 'agent-team-board/data']);
  git.i_run(['commit', '-m', `chore: 测试基线 ${f_ID}`]);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), root: f_ROOT, nodeCalls };
}

/**
 * 场景：SC-03 关联复验（合回前验证）对登记的 TS 用例按与单条运行一致的运行器执行，JS 与 TS 混用
 * 各按各自运行器，合回收口完成。输入：【文件】项目清单声明 tsx、tests/unit/sample.test.mjs 与
 * tests/ui/home.test.ts 基线入库；【登记】条目用例文档登记两条 code-ref-js 引用；【链路】模拟 Agent
 * 经宿主终端工具 loop next → claim → 写分析产出 → report → run receipt（并发模式上报后延迟合回）
 * → loop mergeback 串行合回，合回前验证在合回时真实发起；【命令】node 替身回 TAP ok 行 + 退出码 0，
 * npm 替身即时成功（合回后全量测试不拉真实进程）。
 * 预期 1：回执登记待合回后串行合回完成；预期 2：登记的 TS 用例按 node --import tsx --test 形态
 * 执行，保留测试名过滤参数、在条目工作区根执行（合回前验证按既有设计在工作区运行登记用例）；
 * 预期 3：JS 用例维持 node --test 形态（不带加载器参数），同样在条目工作区根执行。
 * 单号：REQ-20261216-009（SPEC-03）。
 */
test('SC-03 合回前验证对登记 TS 用例按一致运行器执行', async function testCloseoutRunsTsCaseWithConsistentRunner(t) {
  const { agent, nodeCalls } = f_loopWorld(t);
  // 输入：领取并写入本单分析产出（登记 JS 与 TS 各一条引用）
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
  const report = await agent.run(['report', claim.itemId, '--framework', 'node:test', '--summary', 'TS 用例一致运行器', '--by', f_OWNER, '--run', claim.runId]);
  assert.equal(report.code, 0, `前置：上报应成功：${report.err || report.out}`);
  const receipt = await agent.json(['run', 'receipt', claim.runId, '--result', 'reported', '--report-ref', 'test-report.md']);
  assert.equal(receipt.autoCommit?.status, 'deferred', `前置：并发模式上报应登记待合回：${JSON.stringify(receipt.autoCommit).slice(0, 200)}`);
  // 串行合回：合回前验证对登记的 JS 与 TS 用例真实发起（node 同步面承接）
  const mergeback = await agent.json(['loop', 'mergeback', '--by', f_OWNER, '--json']);
  // 预期 1：合回完成（现状 TS 引用解析失败 → 合回前验证失败、条目合回失败 → 红灯）
  assert.equal(mergeback.merged, 1, `串行合回应完成：${JSON.stringify(mergeback).slice(0, 400)}`);
  assert.equal(mergeback.failed, 0, `不应有合回失败条目：${JSON.stringify(mergeback).slice(0, 400)}`);
  // 预期 2：登记的 TS 用例按 node --import tsx --test 形态执行，保留测试名过滤参数、在条目工作区根
  // 执行（合回前验证按收口既有设计在工作区运行登记用例，cwd 为领取返回的工作区根）
  const tsCalls = nodeCalls.filter((call) => call.argv.some((a) => String(a).endsWith(f_TS_FILE)));
  assert.ok(tsCalls.length >= 1, `登记的 TS 用例应被真实执行，node 账本：${JSON.stringify(nodeCalls)}`);
  assert.deepEqual(tsCalls[0].argv.slice(0, 3), ['--import', 'tsx', '--test'], `TS 命令应带加载器参数：${JSON.stringify(tsCalls[0].argv)}`);
  assert.ok(tsCalls[0].argv.includes('--test-name-pattern'), `TS 命令应保留测试名过滤参数：${JSON.stringify(tsCalls[0].argv)}`);
  assert.ok(tsCalls[0].argv.some((a) => String(a).includes(f_TS_CASE)), `过滤参数应命中登记用例名：${JSON.stringify(tsCalls[0].argv)}`);
  assert.equal(tsCalls[0].cwd, worktree.path, `TS 用例应在条目工作区根执行：${tsCalls[0].cwd}`);
  // 预期 3：JS 用例维持既有 node --test 形态（不带加载器参数），混用各按各的运行器，执行目录一致
  const jsCalls = nodeCalls.filter((call) => call.argv.some((a) => String(a).endsWith(f_JS_FILE)));
  assert.ok(jsCalls.length >= 1, `登记的 JS 用例应被真实执行，node 账本：${JSON.stringify(nodeCalls)}`);
  const jsRest = jsCalls[0].argv.filter((a) => a !== '--test-name-pattern' && !String(a).startsWith('^') && !String(a).endsWith(f_JS_FILE));
  assert.deepEqual(jsRest, ['--test'], `JS 命令应维持 node --test 形态：${JSON.stringify(jsCalls[0].argv)}`);
  assert.equal(jsCalls[0].cwd, worktree.path, `JS 用例应在条目工作区根执行：${jsCalls[0].cwd}`);
});
