// 实际加载根配置，验证插件、规则、hook 入口和页面入口的接线。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ESLint } from 'eslint';
import config from '../../../eslint.config.mjs';
import { createConfig as createFactoryConfig } from 'atb-eslint-plugin/config.mjs';

/** 场景：根 ESLint 配置真实组合 ATB 插件与入口检查规则。
 * 输入：【文件】仓库 eslint.config.mjs。
 * 预期：插件存在，hooksDir 接线、UI 启动命令及配置守护均生效。
 * 单号：BUG-20261117-001 */
test('根配置同时守护命令、页面和 hook 配置', function test_根配置同时守护命令_页面和_hook_配置() {
  assert.ok(config.some(block => block.plugins?.atb), 'plugins.atb 应真实注册');
  const entry = config.find(block => block.rules?.['atb/no-undeclared-entry-in-test']);
  const guard = config.find(block => block.rules?.['atb/no-missing-config-tests']);
  assert.equal(entry.rules['atb/no-undeclared-entry-in-test'][1].hooksDir, 'hooks', '入口规则应读取真实 hook 目录');
  assert.equal(entry.rules['atb/no-undeclared-entry-in-test'][1].uiTest.startup, 'atb serve', '页面测试应通过真实 serve 命令启动');
  assert.equal(guard.rules['atb/no-missing-config-tests'][1].hooksDir, 'hooks', 'hook JSON 应接入配置守护');
});

/** 场景：ATB 的 ESLint 配置要求测试注释含条目编号。
 * 输入：【文件】仓库 eslint.config.mjs。
 * 预期：测试注释规则以 error 启用并要求条目编号。
 * 单号：BUG-20261127-006 */
test('根配置启用测试注释编号', function test_根配置启用测试注释编号() {
  const rule = 'atb/no-missing-test-comment';
  const effective = config.filter(block => block.rules?.[rule]).at(-1);
  assert.deepEqual(effective?.rules[rule], ['error', { requireItemNumber: true }], 'ATB 根配置应以 error 要求测试注释包含条目编号');
});

// ---------- REQ-20261203-002：no-undef 未定义名字检查 ----------
// 说明：本文件名是 config 分区约定守护名（eslint.config.mjs → eslint.config.test.mjs），
// 本单 9 条配置面用例集中在此；第 10 条（SC-3.3 看板回归）在
// scripts/tests/ui/board/no-undef-cleanup-board-req-20261203-002.test.mjs。
// f_fullLint 用 ESLint 官方入口按真实 cwd 加载真实配置全量扫描（等价 npm run lint 的引擎面）。

const f_REPO = fileURLToPath(new URL('../../..', import.meta.url));
let f_fullLintPromise = null;
function f_fullLint() {
  if (!f_fullLintPromise) f_fullLintPromise = new ESLint({ cwd: f_REPO }).lintFiles(['.']);
  return f_fullLintPromise;
}

// 私有：全量结果里按目录前缀取文件行（含未定义名字诊断的断言原料）。
function f_filesUnder(results, prefixes) {
  return results.filter(row => prefixes.some(prefix => row.filePath.startsWith(`${path.join(f_REPO, prefix)}`)));
}

// 私有：calculateConfigForFile 返回的规则值会补上默认选项（如 [2, { typeof: false }]），
// 统一换算成数值严重级（off=0 / warn=1 / error=2）供断言。
function f_ruleSeverity(value) {
  if (Array.isArray(value)) return value[0];
  return { off: 0, warn: 1, error: 2 }[value];
}

/** 场景：SC-1.1 人为引入未定义名字，lint 失败并指出文件与行号——
 * 用真实引擎与真实配置对 scripts/lib 下的虚拟探针文件检查。
 * 输入：一行引用确定不存在名字的临时代码（不落盘，经 lintText 检查）。
 * 预期：no-undef 报 error（npm run lint 由此非 0 退出），消息含「is not defined」字样、
 * 探针文件路径与出错行号；--max-warnings 0 口径下错误不被吞掉。
 * 单号：REQ-20261203-002 */
test('SC-1.1 人为未定义名字让 lint 失败并指出文件与行号', async function test_SC_1_1_人为未定义名字让lint失败并指出文件与行号() {
  const eslint = new ESLint({ cwd: f_REPO });
  const probePath = path.join(f_REPO, 'scripts/lib/no-undef-probe-fixture.mjs');
  const results = await eslint.lintText('const lintProbeUndefinedName = f_lintProbeNoSuchName();\n', { filePath: probePath });
  const row = results[0];
  assert.equal(row.filePath, probePath, '诊断应挂在探针文件路径下（SC-1.1 路径证据）');
  const hit = row.messages.find(message => message.ruleId === 'no-undef');
  assert.ok(hit, '探针里的悬空名字应触发 no-undef 诊断');
  assert.equal(hit.severity, 2, '悬空名字应为 error（--max-warnings 0 口径下必然令 lint 失败）');
  assert.equal(hit.line, 1, '诊断应指出出错行号');
  assert.ok(hit.message.includes('f_lintProbeNoSuchName') && hit.message.includes('is not defined'), `报错应含名字与「is not defined」字样：${hit.message}`);
  assert.ok(row.errorCount > 0, '存在 error 即 npm run lint 以非 0 退出');
  const block = config.find(item => item.rules?.['no-undef']);
  assert.equal(block?.rules['no-undef'], 'error', '本仓库根配置应真实接线 no-undef 为 error');
});

/** 场景：SC-1.2 移除人为错误后 lint 恢复通过——真实引擎按真实配置全量扫描仓库（等价
 * `eslint .`），任何 error/warning 都会让 npm run lint（--max-warnings 0）失败。
 * 输入：仓库全部受管源码（无人为探针在场）。
 * 预期：全量扫描 0 错 0 警，输出不含任何「is not defined」。
 * 单号：REQ-20261203-002 */
test('SC-1.2 全仓 lint 无错误无警告', async function test_SC_1_2_全仓lint无错误无警告() {
  const results = await f_fullLint();
  const noisy = results.filter(row => row.errorCount > 0 || row.warningCount > 0);
  assert.deepEqual(noisy.map(row => [row.filePath, row.messages.map(m => `${m.ruleId}:${m.line} ${m.message}`)]), [],
    '全仓扫描应 0 错 0 警（npm run lint 通过）');
  const undefinedNames = results.flatMap(row => row.messages).filter(message => message.message.includes('is not defined'));
  assert.deepEqual(undefinedNames, [], '输出不得含任何「is not defined」');
  const block = config.find(item => item.rules?.['no-undef']);
  assert.equal(block?.rules['no-undef'], 'error', '通过必须建立在 no-undef 真实接线之上（SC-1.2 配置证据）');
});

/** 场景：SC-1.3 lint 通过前提下 npm test 全量通过——pretest 钩子先跑 npm run lint，
 * 本例核验本单全量扫描通过；pretest 门面接线（package.json scripts.pretest = npm run lint）
 * 与全量用例通过由收口阶段在套件外核验（测试内递归跑 npm test 会无限展开，且配置分区
 * 不引入 package.json 依赖边，不可在本文件执行化）。
 * 输入：【文件】仓库 eslint.config.mjs；全仓 lint 结果。
 * 预期：当前全量扫描 0 错 0 警，且 no-undef 接线在场（通过的判定基础）。
 * 单号：REQ-20261203-002 */
test('SC-1.3 npm test 经 pretest 先过 lint 门面', async function test_SC_1_3_npm_test经pretest先过lint门面() {
  const results = await f_fullLint();
  assert.equal(results.some(row => row.errorCount > 0 || row.warningCount > 0), false, 'lint 门面之下当前全仓应 0 错 0 警');
  const block = config.find(item => item.rules?.['no-undef']);
  assert.equal(block?.rules['no-undef'], 'error', '门面核验需以本仓库 no-undef 接线为依据（SC-1.3 配置证据）');
});

/** 场景：SC-2.1 浏览器全局不误报——scripts/web 声明浏览器环境全局后，window、document、
 * location、fetch、setTimeout 等真实用法（app.js 的 window.ATBActions 与 DOM 查询即其例）
 * 不得报「is not defined」；全仓扫描中 scripts/web 不得有任何 no-undef 诊断。
 * 输入：【文件】浏览器全局探针片段（经 lintText 挂到 scripts/web 路径检查）；全仓扫描结果。
 * 预期：探针零 no-undef；真实 scripts/web 零 no-undef；生效配置对该目录为 no-undef error
 * 且带浏览器全局声明（非关闭规则换来的通过）。
 * 单号：REQ-20261203-002 */
test('SC-2.1 浏览器全局不误报且 scripts/web 零未定义名字', async function test_SC_2_1_浏览器全局不误报且scripts_web零未定义名字() {
  const browserBlock = config.find(item => item.rules?.['no-undef'] && Array.isArray(item.files)
    && item.files.some(glob => String(glob).startsWith('scripts/web')));
  assert.ok(browserBlock, '本仓库配置应有 scripts/web 浏览器分片块（SC-2.1 配置证据）');
  assert.equal(browserBlock.rules['no-undef'], 'error', '浏览器分片应启用 no-undef 为 error');
  for (const name of ['window', 'document', 'location', 'fetch', 'setTimeout', 'sessionStorage', 'CustomEvent']) {
    assert.ok(name in browserBlock.languageOptions.globals, `浏览器分片应声明全局 ${name}`);
  }
  const eslint = new ESLint({ cwd: f_REPO });
  const probePath = path.join(f_REPO, 'scripts/web/app.js');
  const probe = [
    "window.ATBActions = window.ATBActions || {};",
    "document.getElementById('probe');",
    "location.href = location.href;",
    "setTimeout(() => {}, 0);",
    "fetch('/api/health');",
    "sessionStorage.setItem('probe', '1');",
    'new CustomEvent("probe");',
  ].join('\n');
  const probeRow = (await eslint.lintText(probe, { filePath: probePath }))[0];
  const probeHits = probeRow.messages.filter(message => message.ruleId === 'no-undef');
  assert.deepEqual(probeHits.map(m => `${m.line}:${m.message}`), [], '浏览器内置全局用法不得被误报为未定义');
  const effective = await eslint.calculateConfigForFile('scripts/web/app.js');
  assert.equal(f_ruleSeverity(effective.rules['no-undef']), 2, 'scripts/web 生效配置应启用 no-undef 为 error 级');
  const results = await f_fullLint();
  const webRows = f_filesUnder(results, ['scripts/web']);
  const webHits = webRows.flatMap(row => row.messages.filter(message => message.ruleId === 'no-undef')
    .map(message => `${row.filePath}:${message.line} ${message.message}`));
  assert.deepEqual(webHits, [], '真实 scripts/web 源码不得有未定义名字诊断');
});

/** 场景：SC-2.2 Node 全局不误报——Node 侧文件声明 Node 内置全局后，process、Buffer、
 * console、setTimeout、fetch、URL、AbortController 等既有真实用法不得报「is not defined」；
 * 全仓扫描中 scripts 根目录脚本、scripts/lib、scripts/tests 不得有任何 no-undef 诊断。
 * 输入：【文件】Node 全局探针片段（经 lintText 挂到 scripts/lib 路径检查）；全仓扫描结果。
 * 预期：探针零 no-undef；真实 Node 侧源码零 no-undef；生效配置为 no-undef error 且带
 * Node 全局声明（非关闭规则换来的通过）。
 * 单号：REQ-20261203-002 */
test('SC-2.2 Node 全局不误报且 Node 侧源码零未定义名字', async function test_SC_2_2_Node全局不误报且Node侧源码零未定义名字() {
  const nodeBlock = config.find(item => item.rules?.['no-undef'] && Array.isArray(item.files)
    && item.files.some(glob => String(glob).startsWith('scripts/lib')));
  assert.ok(nodeBlock, '本仓库配置应有 scripts/lib 等 Node 分片块（SC-2.2 配置证据）');
  assert.equal(nodeBlock.rules['no-undef'], 'error', 'Node 分片应启用 no-undef 为 error');
  for (const name of ['process', 'Buffer', 'console', 'setTimeout', 'fetch', 'URL', 'AbortController']) {
    assert.ok(name in nodeBlock.languageOptions.globals, `Node 分片应声明全局 ${name}`);
  }
  const eslint = new ESLint({ cwd: f_REPO });
  const probePath = path.join(f_REPO, 'scripts/lib/no-undef-probe-fixture.mjs');
  const probe = [
    "const cwd = process.cwd();",
    "const buf = Buffer.alloc(1);",
    "console.log(cwd, Boolean(buf));",
    "setTimeout(() => {}, 0);",
    "await fetch('file://localhost/');",
    'new URL("file://localhost/");',
    'new AbortController();',
  ].join('\n');
  const probeRow = (await eslint.lintText(probe, { filePath: probePath }))[0];
  const probeHits = probeRow.messages.filter(message => message.ruleId === 'no-undef');
  assert.deepEqual(probeHits.map(m => `${m.line}:${m.message}`), [], 'Node 内置全局用法不得被误报为未定义');
  const effective = await eslint.calculateConfigForFile('scripts/lib/core.mjs');
  assert.equal(f_ruleSeverity(effective.rules['no-undef']), 2, 'Node 侧生效配置应启用 no-undef 为 error 级');
  const results = await f_fullLint();
  const nodeRows = f_filesUnder(results, ['scripts/lib', 'scripts/tests', path.join('scripts', 'atb.mjs'), path.join('scripts', 'server.mjs')]);
  assert.ok(nodeRows.length > 100, `Node 侧受检文件抽样应真实在场（实得 ${nodeRows.length}）`);
  const nodeHits = nodeRows.flatMap(row => row.messages.filter(message => message.ruleId === 'no-undef')
    .map(message => `${row.filePath}:${message.line} ${message.message}`));
  assert.deepEqual(nodeHits, [], '真实 Node 侧源码不得有未定义名字诊断');
});

/** 场景：SC-3.1 规则红态能抓到存量 f_renderBanner——app.js 第 75 行已随本单清理，按用例
 * 许可用「临时还原第 75 行引用」的等价方式复现红态：把原样引用行挂到 scripts/web/app.js
 * 路径经真实引擎检查；实施当日接线后、清理前的全仓红态输出已存 design.md 实施记录。
 * 输入：第 75 行原样代码（renderBanner 端口项引用 f_renderBanner）。
 * 预期：no-undef 诊断正落在还原行，报「'f_renderBanner' is not defined」。
 * 单号：REQ-20261203-002 */
test('SC-3.1 规则红态抓到 f_renderBanner 悬空引用', async function test_SC_3_1_规则红态抓到f_renderBanner悬空引用() {
  const eslint = new ESLint({ cwd: f_REPO });
  const appPath = path.join(f_REPO, 'scripts/web/app.js');
  const restored = [
    "'use strict';",
    'const ports = {',
    '    renderBanner: (...args) => f_renderBanner(...args),',
    '};',
    '',
  ].join('\n');
  const row = (await eslint.lintText(restored, { filePath: appPath }))[0];
  const hits = row.messages.filter(message => message.ruleId === 'no-undef' && message.message.includes('f_renderBanner'));
  assert.deepEqual(hits.map(m => [m.severity, m.line, m.message]),
    [[2, 3, "'f_renderBanner' is not defined."]], '还原的第 75 行引用（同形状代码）应被 no-undef 以 error 抓到');
  const block = config.find(item => item.rules?.['no-undef']);
  assert.equal(block?.rules['no-undef'], 'error', '红态核验以本仓库 no-undef 接线为依据（SC-3.1 配置证据）');
});

/** 场景：SC-3.2 死链整体清理且全源码扫描无悬空引用——真实引擎全量扫描不得有任何
 * 「is not defined」；被清理的两个文件（app.js、application.mjs）经引擎重读零诊断。
 * （三个死链名字的文本级残留检索在收口时用全库 grep 核验并记录于设计文档。）
 * 输入：清理后的仓库全部受管源码。
 * 预期：全仓 0 错 0 警；两清理文件零 no-undef、零解析错误。
 * 单号：REQ-20261203-002 */
test('SC-3.2 全源码扫描无指向已删除代码的引用', async function test_SC_3_2_全源码扫描无指向已删除代码的引用() {
  const results = await f_fullLint();
  const undefinedNames = results.flatMap(row => row.messages)
    .filter(message => message.ruleId === 'no-undef' || message.message.includes('is not defined'))
    .map(message => message.message);
  assert.deepEqual(undefinedNames, [], '全仓不得再有任何未定义名字诊断');
  const eslint = new ESLint({ cwd: f_REPO });
  const cleaned = await eslint.lintFiles(['scripts/web/app.js', 'scripts/web/actions/application.mjs']);
  const cleanedSummary = cleaned.map(row => [row.filePath, row.messages.map(m => `${m.ruleId}:${m.line} ${m.message}`)]);
  assert.deepEqual(cleanedSummary.map(([, messages]) => messages), [[], []], `清理过的两个文件应零诊断：${JSON.stringify(cleanedSummary)}`);
  const block = config.find(item => item.rules?.['no-undef']);
  assert.equal(block?.rules['no-undef'], 'error', '扫描核验以本仓库 no-undef 接线为依据（SC-3.2 配置证据）');
});

/** 场景：SC-4.1 接线只落在本仓库，未动插件仓库——本仓库根配置真实产出 no-undef 接线块，
 * 公共工厂（node_modules 符号链接直指源仓库）源码内没有任何 no-undef 接线，证明接线
 * 全部在本仓库配置内完成。
 * 输入：【文件】仓库 eslint.config.mjs 产出的配置数组；atb-eslint-plugin 工厂函数源码。
 * 预期：本仓库配置含 no-undef error 块且对四类受管目录全部生效；工厂源码无 no-undef。
 * （插件仓库工作区零差异由收口时 git status 核验并记录于设计文档。）
 * 单号：REQ-20261203-002 */
test('SC-4.1 接线落在本仓库配置，工厂保持无 no-undef 接线', async function test_SC_4_1_接线落在本仓库配置_工厂保持无no_undef接线() {
  const blocks = config.filter(item => item.rules?.['no-undef']);
  assert.ok(blocks.length >= 2, '本仓库配置应至少含浏览器与 Node 两个 no-undef 分片块');
  for (const block of blocks) assert.equal(block.rules['no-undef'], 'error', '分片块内的 no-undef 都必须是 error');
  const eslint = new ESLint({ cwd: f_REPO });
  for (const file of ['scripts/atb.mjs', 'scripts/lib/core.mjs', 'scripts/web/app.js', 'scripts/tests/config/eslint.config.test.mjs']) {
    const effective = await eslint.calculateConfigForFile(file);
    assert.equal(f_ruleSeverity(effective.rules['no-undef']), 2, `${file} 的生效配置应含 no-undef error（受管面接线生效）`);
  }
  const factorySource = createFactoryConfig.toString();
  assert.ok(!factorySource.includes('no-undef'), '公共工厂实现内不得出现 no-undef（本单接线未动插件）');
});

/** 场景：SC-4.2 不以关闭规则、忽略项或缩小扫描范围换取通过——核对根配置中全部 no-undef
 * 相关块与生效配置：无降级、无新增忽略、四类受管面（scripts 根目录脚本、scripts/lib、
 * scripts/web、scripts/tests）仍在检查范围内。
 * 输入：【文件】仓库 eslint.config.mjs 的配置数组与生效配置。
 * 预期：no-undef 恒为 error；分片块不带 ignores；四类受管面生效配置均为 no-undef error。
 * （本单改动 diff 内无 eslint-disable 降级由收口时 git diff 核验并记录于设计文档。）
 * 单号：REQ-20261203-002 */
test('SC-4.2 no-undef 无降级无忽略且受管面全在检查范围内', async function test_SC_4_2_no_undef无降级无忽略且受管面全在检查范围内() {
  const blocks = config.filter(item => item.rules?.['no-undef']);
  assert.ok(blocks.length >= 2, '应存在 no-undef 分片块（否则检查范围被缩空）');
  for (const block of blocks) {
    assert.deepEqual(block.rules['no-undef'], 'error', 'no-undef 不得降级为 off/warn 或按文件关闭');
    assert.equal(block.ignores, undefined, 'no-undef 分片块不得自带忽略项');
  }
  const eslint = new ESLint({ cwd: f_REPO });
  for (const file of ['scripts/atb.mjs', 'scripts/api-extract.mjs', 'scripts/lib/core.mjs', 'scripts/web/app.js', 'scripts/web/actions/application.mjs', 'scripts/tests/config/eslint.config.test.mjs']) {
    const effective = await eslint.calculateConfigForFile(file);
    assert.equal(f_ruleSeverity(effective.rules['no-undef']), 2, `${file} 仍应被 no-undef 检查（范围未缩水）`);
  }
});
