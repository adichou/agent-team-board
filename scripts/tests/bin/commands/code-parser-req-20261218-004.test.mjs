// REQ-20261218-004 用例：code-parser 经静态路由的 CLI 可观测合同（SPEC-01 / SPEC-02 / SPEC-04）。
// REQ-20261218-011 修订：栈目录契约文件统一 i_ 前缀、lang-router 静态路由分发后，契约文件与
// 路由文件都不是对外入口面，测试不得直接导入或调用其 i_ 导出（atb/no-out-of-level-access）；
// 原直调栈模块与 loadStackSupport 注入的断言入口随动态加载取消。本文件改为仅经 CLI 可观测入口：
//   · SC-01：启动门禁按静态路由表核对三栈 code-parser（version 1 + locate / listMethods /
//     extensions 齐全）并做扩展名跨语言比对——真实 atb loop prompt 退出码 0 即合同齐备；
//   · SC-02：code-ref-ts 登记引用经路由解析定位（.ts 扩展名分派 + TS locate 的用例名提取）
//     ——atb report --dry-run 对已登记用例不拦；
//   · SC-03：ts 测试文件里未登记的用例被 dry-run 逐条列出（TS 用例清单解析经路由生效）。
// 门禁失败路径（缺方法、扩展名冲突）在静态路由下不可注入（REQ-20261218-011 同口径，见条目
// test-cases.md 的豁免登记），本文件不虚构红灯；Swift / JS 的定位语义由既有 swift-stack、
// req-detail-testcase 等用例按「行为与现状一致」回归守护。
// 驱动边界：lite 内存世界 + 模拟 Agent 经真实 atb CLI（loop prompt / report --dry-run）；项目
// 文件与看板数据落内存卷，Git 用 lite-cmd-git；测试运行命令不经本文件（只管「找到用例」）。
// 注释按四要素，断言逐条带诊断。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';
import { i_sourceExcludeRoots } from '../../lib/installed-atb.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
// 夹具条目编号（虚构，避免与本仓真实条目混淆）；条目专属测试文件名按 `-<编号小写>.` 命中。
const f_ID = 'REQ-20261218-904';

// 真实 TS 语法形态的最小测试夹具：interface 与类型标注（只作解析夹具，不真实执行）。
const f_TS_SOURCE = [
  'interface PreviewHandle { port: number; }',
  '',
  '// 启动预览后在真实浏览器等待首页完成渲染。',
  "test('首页展示首关按钮', async function testHomeRenders(t): Promise<void> {",
  '  const handle: PreviewHandle = { port: 1 };',
  '});',
  '',
].join('\n');

// 私有：code-ref 引用块文本（JSON 两字段，与登记口径一致）。
const f_refBlock = (lang, refPath, method) => ['```code-ref-' + lang, JSON.stringify({ path: refPath, method }), '```'].join('\n');

// 私有：装配独立项目世界并播种一个已计划夹具条目（runtime/status + data 文档，登记检查与
// 规格映射的既有夹具口径）；返回 { agent, testFile }——testFile 是条目专属 .ts 测试文件的
// 项目内相对路径。
function f_seedWorldWithItem(t, testCasesMd) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-codeparser-world-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
  t.after(() => {
    mgr.command('node').t_onRun(null);
    mgr.command('git').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_TEMP, { recursive: true, force: true });
  });
  fs.t_mock({ exclude: i_sourceExcludeRoots() });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} code-parser 夹具条目\n\n## 描述\n\n登记检查夹具。\n`);
  fs.writeFileSync(`${f_DOC}/test-cases.md`, testCasesMd);
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, status: 'planned', title: 'code-parser 夹具条目', createdAt: '2026-12-18T00:00:00Z', history: [] }));
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts/tests`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  const manifest = { ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } };
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', `chore: 测试基线 ${f_ID}`]);
  const testFile = `scripts/tests/home-${f_ID.toLowerCase()}.test.ts`;
  fs.writeFileSync(path.join(f_ROOT, testFile), f_TS_SOURCE);
  return { agent: i_createMockAgent({ projectRoot: f_ROOT }), testFile, projectRoot: f_ROOT };
}

/** 场景：SPEC-01 三栈 code-parser 经静态路由通过启动门禁——lang-router 装配三栈 code-parser
 * 后，门禁对每个语言的 code-parser 组核对 version 为 1、locate / listMethods / extensions 齐全，
 * 并跨语言比对 extensions 无冲突；命令入口成功即三栈合同齐备且合规。
 * 输入：lite 内存项目世界；【Agent】真实 atb loop prompt（门禁在装配前执行）。
 * 预期：loop prompt 退出码 0，输出不含「内置栈目录不合规」（三栈 code-parser 全部合规）。
 * 单号：REQ-20261218-004（SPEC-01 / SPEC-03 通过路径）
 */
test('SC-01 三栈 code-parser 经静态路由通过启动门禁', async function testCodeParserStackFilesRegistered(t) {
  // 输入：合规栈目录的独立项目世界（夹具条目不影响本例）。
  const { agent } = f_seedWorldWithItem(t, '# 测试用例\n');
  // 操作：经真实 CLI 生成调度提示词（f_ensureStackSupport 在装配前核对路由表）。
  const prompt = await agent.run(['loop', 'prompt']);
  // 预期：门禁通过——三栈 code-parser 的版本、必选方法与扩展名比对全部合规。
  assert.equal(prompt.code, 0, `loop prompt 应成功退出（门禁通过）：${prompt.err || prompt.out}`);
  const text = `${prompt.out}\n${prompt.err}`;
  assert.doesNotMatch(text, /内置栈目录不合规/, '输出不应出现栈目录不合规报错（三栈 code-parser 合规）');
});

/** 场景：SPEC-01 / SPEC-04 code-ref-ts 登记引用经路由解析定位——.ts 文件按 TS 栈 extensions
 * 分派，TS locate 提取具名回调的用例名作为登记键；已登记的用例在 report 试运行中不拦。
 * 输入：已计划条目，test-cases.md 以 code-ref-ts 登记 .ts 测试文件的具名用例；项目 scripts/tests
 * 下有同名 .ts 测试文件（真实 TS 语法）；【Agent】真实 atb report --dry-run。
 * 预期：dry-run 退出码 0 且报告「没有发现未登记用例」（登记键经路由解析命中）。
 * 单号：REQ-20261218-004（SPEC-01 / SPEC-04）
 */
test('SC-02 code-ref-ts 登记引用经路由解析定位', async function testTsRegisteredRefResolvesViaRouter(t) {
  // 输入：已计划条目 + code-ref-ts 登记 .ts 具名用例 + 条目专属 .ts 测试文件。
  const { agent, testFile } = f_seedWorldWithItem(t,
    `# 测试用例\n\n${f_refBlock('ts', `scripts/tests/home-${f_ID.toLowerCase()}.test.ts`, 'testHomeRenders')}\n`);

  // 操作：试运行登记检查（任何状态可执行，只读）。
  const dryRun = await agent.run(['report', f_ID, '--dry-run']);
  // 预期 1：.ts 文件按 TS 栈解析（扩展名分派生效），已登记用例不拦。
  assert.equal(dryRun.code, 0, `已登记的 ts 用例不应被拦：${dryRun.out || dryRun.err}`);
  // 预期 2：无未登记用例（说明 locate / cases 经路由解析成功，而不是解析失败跳过）。
  assert.match(dryRun.out, /没有发现未登记用例/, `dry-run 应报告未发现未登记用例：${dryRun.out}`);
});

/** 场景：SPEC-01 ts 测试文件里未登记的用例被逐条列出——TS 用例清单解析（cases 经路由）把
 * 条目专属 .ts 文件里的用例与登记清单对照，未登记的逐条点名文件与用例名。
 * 输入：同 SC-02 的世界，但用例文件里有第二个未登记用例；【Agent】真实 atb report --dry-run。
 * 预期：dry-run 非 0 退出，逐条列出未登记用例的文件路径与用例名。
 * 单号：REQ-20261218-004（SPEC-01）
 */
test('SC-03 ts 测试文件未登记用例被逐条列出', async function testTsUnregisteredCaseListedByDryRun(t) {
  // 输入：已计划条目只登记第一个用例；.ts 文件里另有第二个具名用例。
  const secondCase = [
    "test('未登记的第二例', async function testSecondCase(t): Promise<void> {",
    '  const handle: PreviewHandle = { port: 2 };',
    '});',
  ].join('\n');
  const { agent, testFile, projectRoot } = f_seedWorldWithItem(t,
    `# 测试用例\n\n${f_refBlock('ts', `scripts/tests/home-${f_ID.toLowerCase()}.test.ts`, 'testHomeRenders')}\n`);
  fs.appendFileSync(path.join(projectRoot, testFile), `${secondCase}\n`);

  // 操作：试运行登记检查（TS 用例清单解析经路由生效）。
  const dryRun = await agent.run(['report', f_ID, '--dry-run']);
  // 预期 1：发现未登记用例时拦截（退出码非 0）。
  assert.notEqual(dryRun.code, 0, `存在未登记用例时 dry-run 应拦截：${dryRun.out || dryRun.err}`);
  // 预期 2：逐条列出文件路径与用例名（证明 TS 解析把用例清单读出来了，而不是解析失败跳过）。
  assert.match(dryRun.out, new RegExp(testFile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), `应点名未登记用例所在文件：${dryRun.out}`);
  assert.match(dryRun.out, /未登记的第二例/, `应点名未登记用例的用例名：${dryRun.out}`);
});
