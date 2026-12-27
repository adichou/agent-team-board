// 实际加载根配置，验证插件、规则、hook 入口和页面入口的接线。
// REQ-20261208-005 修订：未定义名字检查（no-undef）由 atb-eslint-plugin 工厂默认提供，ATB 不再
// 自带 no-undef 分片——全仓扫描用例（原 SC-1.2 / SC-1.3）退役（结论由 npm test 的前置 lint 与
// 每日定时测试承接，不在用例里重复扫描），SC-2.x / SC-3.2 只保留便宜的小片段断言；断言口径从
// 「本仓库配置里的分片块」改为「插件工厂给出的生效配置里 no-undef 为 error」。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { ESLint, Linter } from 'eslint';
import liteFs from 'litenvi-node/lite-fs.mjs';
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
  // REQ-20261215-007 用例影响表修订：依赖升级（开启四要素逐项检查，插件 REQ-20261215-005）后
  // 工厂接线选项新增 referencesDir（报错文案引用参考文档出处，目录可配置），原全量 deepEqual
  // 改为按字段断言——error 级与 requireItemNumber: true 仍逐字核对，意图不变、兼容增量选项。
  const wiring = effective?.rules[rule];
  assert.equal(Array.isArray(wiring) ? wiring[0] : wiring, 'error', 'ATB 根配置应以 error 要求测试注释包含条目编号');
  assert.equal(wiring?.[1]?.requireItemNumber, true, 'ATB 根配置应要求测试注释包含条目编号（requireItemNumber: true）');
});

// ---------- REQ-20261208-005：no-undef 由插件工厂默认提供，ATB 不再自带分片 ----------
// 本文件名是 config 分区约定守护名（eslint.config.mjs → eslint.config.test.mjs）。
// f_fullLint 全仓扫描随 SC-1.2 / SC-1.3 退役：npm test 的前置 lint 已扫全仓（同一结论），
// 每天定时测试把 lint 单列为一个阶段；「规则确实开着」由下方生效配置守护用例承接。

const f_REPO = fileURLToPath(new URL('../../..', import.meta.url));

// 私有：calculateConfigForFile 返回的规则值会补上默认选项（如 [2, { typeof: false }]），
// 统一换算成数值严重级（off=0 / warn=1 / error=2）供断言。
function f_ruleSeverity(value) {
  if (Array.isArray(value)) return value[0];
  return { off: 0, warn: 1, error: 2 }[value];
}

// 私有：ATB 传给插件工厂的布局选项（与根配置 eslint.config.mjs 的工厂调用一致——根配置
// 自带的三段 no-undef 分片删除后，根配置产出应与工厂直接产出一致）。
// REQ-20261217-001：browserGlobalEntries 登记清单随根配置接线传入工厂；镜像取根配置接线块
// 透传的同一份 entries，避免两处清单漂移。
const f_FACTORY_OPTIONS = {
  hooksDir: 'hooks',
  skillsDir: 'skills',
  uiTest: { startup: 'atb serve' },
  requireItemNumberInTest: true,
  browserDir: 'scripts/web',
  browserGlobalEntries: config
    .find(block => block.rules?.['atb/no-unregistered-browser-global-export'])
    ?.rules['atb/no-unregistered-browser-global-export'][1]?.entries || [],
};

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
  const effective = await eslint.calculateConfigForFile('scripts/lib/core.mjs');
  assert.equal(f_ruleSeverity(effective.rules['no-undef']), 2, '生效配置应启用 no-undef 为 error 级（工厂默认提供）');
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
});

/** 场景：SC-2.1 浏览器全局不误报——scripts/web 按工厂 browserDir 声明浏览器环境全局后，
 * window、document、location、fetch、setTimeout 等真实用法（app.js 的 window.ATBActions 与
 * DOM 查询即其例）不得报「is not defined」。
 * 输入：【文件】浏览器全局探针片段（经 lintText 挂到 scripts/web 路径检查）。
 * 预期：探针零 no-undef；生效配置对该目录为 no-undef error 且带浏览器全局声明（非关闭规则
 * 换来的通过）。
 * 单号：REQ-20261203-002（全仓扫描部分随 REQ-20261208-005 退役） */
test('SC-2.1 浏览器全局不误报', async function test_SC_2_1_浏览器全局不误报() {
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
  for (const name of ['window', 'document', 'location', 'fetch', 'setTimeout', 'sessionStorage', 'CustomEvent']) {
    assert.ok(name in effective.languageOptions.globals, `浏览器环境生效配置应声明全局 ${name}`);
  }
  assert.ok(!('process' in effective.languageOptions.globals), '浏览器目录生效配置不得混入 Node 全局（process 应报未定义）');
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
});

/** 场景：SC-2.2 Node 全局不误报——Node 侧文件声明 Node 内置全局后，process、Buffer、
 * console、setTimeout、fetch、URL、AbortController 等既有真实用法不得报「is not defined」。
 * 输入：【文件】Node 全局探针片段（经 lintText 挂到 scripts/lib 路径检查）。
 * 预期：探针零 no-undef；生效配置为 no-undef error 且带 Node 全局声明（非关闭规则换来的通过）。
 * 单号：REQ-20261203-002（全仓扫描部分随 REQ-20261208-005 退役） */
test('SC-2.2 Node 全局不误报', async function test_SC_2_2_Node全局不误报() {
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
  for (const name of ['process', 'Buffer', 'console', 'setTimeout', 'fetch', 'URL', 'AbortController']) {
    assert.ok(name in effective.languageOptions.globals, `Node 侧生效配置应声明全局 ${name}`);
  }
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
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
  const effective = await eslint.calculateConfigForFile('scripts/web/app.js');
  assert.equal(f_ruleSeverity(effective.rules['no-undef']), 2, '红态核验以生效配置 no-undef error 为依据（SC-3.1 配置证据）');
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
});

/** 场景：SC-3.2 死链整体清理且被清理文件零悬空引用——被清理的两个文件（app.js、
 * application.mjs）经引擎重读零诊断。（全仓「无 is not defined」结论由 npm test 的前置 lint
 * 承接——REQ-20261208-005 起不在用例里重复扫描；三个死链名字的文本级残留检索见 SC-3.4。）
 * 输入：清理后的两个文件。
 * 预期：两清理文件零 no-undef、零解析错误。
 * 单号：REQ-20261203-002 */
test('SC-3.2 清理过的文件零悬空引用', async function test_SC_3_2_清理过的文件零悬空引用() {
  const eslint = new ESLint({ cwd: f_REPO });
  const cleaned = await eslint.lintFiles(['scripts/web/app.js', 'scripts/web/actions/application.mjs']);
  const cleanedSummary = cleaned.map(row => [row.filePath, row.messages.map(m => `${m.ruleId}:${m.line} ${m.message}`)]);
  assert.deepEqual(cleanedSummary.map(([, messages]) => messages), [[], []], `清理过的两个文件应零诊断：${JSON.stringify(cleanedSummary)}`);
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
});

// 私有：只放行根配置自有的逐文件 globals 声明，带规则或通配范围的块仍参加工厂比较。
function f_isFileGlobalsBlock(block) {
  return Object.keys(block).length === 2 && block.files?.length > 0
    && block.files.every(file => /^scripts\/tests\/[^*?{}\[\]]+\.mjs$/.test(file))
    && Object.keys(block.languageOptions ?? {}).length === 1
    && Object.keys(block.languageOptions.globals ?? {}).length > 0;
}

// 私有：只放行根配置自有的关规则块（REQ-20261214-014 关闭 atb/no-missing-bin-tests：
// 该规则与本仓库 bin 用例的命名、启动方式不符，规则改口径前暂不启用；块形态由本文件
// 末尾 REQ-20261214-014 一节守护）。带其他规则或 files 范围的块仍参加工厂比较。
function f_isBinGuardOffBlock(block) {
  return Object.keys(block).length === 1 && Object.keys(block.rules ?? {}).length === 1
    && block.rules['atb/no-missing-bin-tests'] === 'off';
}

// 私有：根配置里允许的自有追加以外的块（参加工厂比较的部分）。
// REQ-20261218-002 修订：本地栈识别边界规则（atb-local/no-stack-detection-outside-stack-support）
// 接线块同属根配置自有追加，比较前一并移除；块形态（恰好一个、error、files/ignores、allowedFiles）
// 由本文件 REQ-20261218-002 SC-07-02 用例单独守护，不在此重复。
// 再经 REQ-20261221-005 修订：公共接口清单一致性规则（atb-local/stack-api-manifest-consistency，
// REQ-20261221-005 SPEC-02/03 接线）接线块同属根配置自有追加，比较前一并移除——比照
// REQ-20261214-014 / REQ-20261218-002 先例：接线块入豁免集合、块形态由专项用例守护
// （REQ-20261221-005 SC-04：恰好一个块、error 级、files 覆盖 scripts/lib/stack-support/，
// 本文件另有 BUG-20261222-011 的接线块形态守护用例同口径守护）；豁免按规则名精确匹配，
// 未点名的自有块仍会被下方深度比较拦下，守护强度不弱化。
function f_ownAdditionsRemoved() {
  return config.filter(block => !block.rules?.['atb/no-business-imports-in-lib']
    && !f_isFileGlobalsBlock(block) && !f_isBinGuardOffBlock(block)
    && !block.rules?.['atb-local/no-stack-detection-outside-stack-support']
    && !block.rules?.['atb-local/stack-api-manifest-consistency']);
}

/** 场景：SC-4.1 未定义名字检查由插件工厂统一提供，ATB 不自带 no-undef 分片——根配置产出的
 * 配置数组在移除内部库边界块（REQ-20261210-001 显式追加的 atb/no-business-imports-in-lib 接线块）
 * 与 bin 覆盖守护关规则块（REQ-20261214-014）后，与「同选项直接调工厂」的产出一致（no-undef
 * 分片与页面内部名字声明仍不得自带），工厂产出对四类受管目录全部给出 no-undef error。
 * 输入：【文件】仓库 eslint.config.mjs 产出的配置数组；同选项的插件工厂产出。
 * 预期：移除内部库边界块、bin 守护关规则块、本地栈识别边界与清单一致性接线块后两者深度相等
 * （ATB 除这些块外零自有追加）；scripts 根目录脚本、scripts/lib、scripts/web、scripts/tests 的
 * 生效配置均为 no-undef error。
 * 单号：REQ-20261208-005（deepEqual 口径经 REQ-20261210-001 修订：唯一允许的自有追加是
 * 内部库边界块，no-undef 保障不放宽——修订依据见该条目 test-cases.md 用例影响表；
 * 再经 REQ-20261214-014 修订：另允许 bin 覆盖守护的关规则块，其形态单独守护；
 * 再经 REQ-20261218-002 修订：另允许本地栈识别边界规则接线块，其形态由本文件
 * REQ-20261218-002 SC-07-02 用例单独守护；
 * 再经 REQ-20261221-005 修订：另允许公共接口清单一致性规则接线块（REQ-20261221-005
 * SPEC-02/03），其形态由 REQ-20261221-005 SC-04 用例与本文件 BUG-20261222-011 的
 * 接线块形态守护用例共同守护） */
test('SC-4.1 no-undef 接线来自插件工厂且 ATB 无自有分片', async function test_SC_4_1_no_undef接线来自插件工厂且ATB无自有分片() {
  const factoryOutput = createFactoryConfig({ ...f_FACTORY_OPTIONS });
  const rest = f_ownAdditionsRemoved();
  assert.deepEqual(rest, factoryOutput, '移除内部库边界、bin 守护关规则块、文件级 globals、本地栈识别边界与清单一致性接线块后应与工厂产出完全一致');
  const eslint = new ESLint({ cwd: f_REPO });
  for (const file of ['scripts/atb.mjs', 'scripts/lib/core.mjs', 'scripts/web/app.js', 'scripts/tests/config/eslint.config.test.mjs']) {
    const effective = await eslint.calculateConfigForFile(file);
    assert.equal(f_ruleSeverity(effective.rules['no-undef']), 2, `${file} 的生效配置应含 no-undef error（工厂默认接线生效）`);
  }
});

/** 场景：SC-4.2 不以关闭规则、忽略项或缩小扫描范围换取通过——核对生效配置：四类受管面
 * （scripts 根目录脚本、scripts/lib、scripts/web、scripts/tests）均被 no-undef 以 error 检查。
 * 输入：【文件】仓库 eslint.config.mjs 的生效配置。
 * 预期：四类受管面生效配置均为 no-undef error，且规则值不带降级选项。
 * （本单改动 diff 内无 eslint-disable 降级由收口时 git diff 核验并记录于设计文档。）
 * 单号：REQ-20261208-005 */
test('SC-4.2 受管面全在 no-undef 检查范围内且无降级', async function test_SC_4_2_no_undef无降级无忽略且受管面全在检查范围内() {
  const eslint = new ESLint({ cwd: f_REPO });
  for (const file of ['scripts/atb.mjs', 'scripts/api-extract.mjs', 'scripts/lib/core.mjs', 'scripts/web/app.js', 'scripts/web/actions/application.mjs', 'scripts/tests/config/eslint.config.test.mjs']) {
    const effective = await eslint.calculateConfigForFile(file);
    assert.equal(f_ruleSeverity(effective.rules['no-undef']), 2, `${file} 仍应被 no-undef 检查（范围未缩水）`);
  }
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
});

// ---------- REQ-20261203-002 第二轮 QA 补充用例（只增不改；REQ-20261208-005 调整配置口径） ----------
// 头脑风暴补的路径分支：受管面覆盖（hooks/commands 通配、其余目录）、属性访问管辖边界、
// 全局声明补采样（防声明缺口）、死链名字文本级残留、no-undef 豁免注释扫描。

// 私有：递归收集非测试受管源码文件（scripts 根目录脚本、scripts/lib、scripts/web，
// 排除 scripts/tests——测试文件里对死链名字的引用属用例证据，不算源码残留）。
// 文件读取走 litenvi lite-fs 门面（默认透传原生，本组用例不装 mock）。
function f_sourceFiles() {
  const files = [];
  const f_walk = dir => {
    for (const entry of liteFs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) f_walk(full);
      else if (/\.(mjs|js|cjs)$/.test(entry.name)) files.push(full);
    }
  };
  f_walk(path.join(f_REPO, 'scripts'));
  return files.filter(file => !file.startsWith(path.join(f_REPO, 'scripts/tests')));
}

// 私有：读取文本文件的门面薄封装（litenvi lite-fs 默认透传原生）。
function f_readLines(file) {
  return liteFs.readFileSync(file, 'utf8').split('\n');
}

/** 场景：SC-1.4 全受管面探针逐一报 no-undef——SC-1.1 只验了 scripts/lib 一个目录，
 * 本例把同一探针挂到 scripts 根目录脚本、scripts/tests、scripts/web（浏览器环境）、
 * hooks/、commands/（当前无 JS，验证目录通配对未来脚本的接线承诺）逐一检查。
 * 输入：一行引用确定不存在名字的探针代码（不落盘，经 lintText 逐面检查）。
 * 预期：六个受管面全部触发 no-undef 且为 error 级、行号正确——无任何面漏检。
 * 单号：REQ-20261203-002 */
test('SC-1.4 全受管面探针逐一报 no-undef（含 hooks/commands 通配）', async function test_SC_1_4_全受管面探针逐一报no_undef() {
  const eslint = new ESLint({ cwd: f_REPO });
  const surfaces = [
    'scripts/lint-probe-root.mjs',
    'scripts/lib/no-undef-probe-fixture.mjs',
    'scripts/tests/lint-probe-tests.mjs',
    'scripts/web/lint-probe.js',
    'hooks/lint-probe.js',
    'commands/lint-probe.js',
  ];
  const summary = [];
  for (const rel of surfaces) {
    const row = (await eslint.lintText('const lintProbeUndefinedName = f_lintProbeNoSuchName();\n', { filePath: path.join(f_REPO, rel) }))[0];
    const hit = row.messages.find(message => message.ruleId === 'no-undef');
    summary.push([rel, hit ? [hit.severity, hit.line, hit.message] : null]);
    assert.ok(hit, `${rel} 的悬空名字探针应触发 no-undef（受管面覆盖）`);
    assert.equal(hit.severity, 2, `${rel} 探针应为 error 级（npm run lint 由此失败）`);
    assert.equal(hit.line, 1, `${rel} 探针诊断应落在出错行`);
    assert.ok(hit.message.includes('f_lintProbeNoSuchName') && hit.message.includes('is not defined'), `${rel} 报错应含名字与「is not defined」字样`);
  }
  assert.equal(summary.length, surfaces.length, '每个受管面都应各得一条诊断（无面漏检）');
  const hooksEffective = await eslint.calculateConfigForFile('hooks/state-guard.mjs');
  assert.equal(f_ruleSeverity(hooksEffective.rules['no-undef']), 2, 'hooks 目录生效配置应含 no-undef error（通配接线承诺）');
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
});

/** 场景：SC-1.5 属性访问不在管辖内而裸名必报——no-undef 只管「裸名字未定义」，
 * 属性链（如 window.ATBActions.files，键缺失属运行期问题）不得误报，同一片段里的
 * 裸悬空名字不得因属性访问在场而逃逸。
 * 输入：属性访问与裸悬空名混排的探针片段（挂 scripts/web 路径检查）。
 * 预期：诊断恰好一条、落在裸名行，属性访问行零诊断。
 * 单号：REQ-20261203-002 */
test('SC-1.5 属性访问不报而裸名必报', async function test_SC_1_5_属性访问不报而裸名必报() {
  const eslint = new ESLint({ cwd: f_REPO });
  const probe = [
    'window.ATBActions.files = 1;',
    'const lintProbeBareName = f_lintProbeBareGhost();',
    '',
  ].join('\n');
  const row = (await eslint.lintText(probe, { filePath: path.join(f_REPO, 'scripts/web/app.js') }))[0];
  const hits = row.messages.filter(message => message.ruleId === 'no-undef');
  assert.deepEqual(hits.map(message => [message.line, message.severity, message.message]),
    [[2, 2, "'f_lintProbeBareGhost' is not defined."]], '属性访问行不得误报；裸悬空名行必须以 error 报出');
  const effective = await eslint.calculateConfigForFile('scripts/web/app.js');
  assert.equal(f_ruleSeverity(effective.rules['no-undef']), 2, '管辖边界核验以生效配置 no-undef error 为依据（SC-1.5 配置证据）');
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
});

/** 场景：SC-2.3 Node 与浏览器全局补采样零误报——SC-2.1/SC-2.2 只抽了代表全局，本例对既有
 * 真实用法中存在但未抽样的全局补采样：Node 侧 structuredClone、queueMicrotask、TextEncoder、
 * URLSearchParams、Intl、WebAssembly、globalThis、crypto；浏览器侧 alert、localStorage、
 * history、requestAnimationFrame、ResizeObserver、MutationObserver、getComputedStyle、
 * addEventListener、Headers、performance、navigator。声明缺口会让这些真实用法被误报——
 * 探针零诊断即声明无缺口。
 * 输入：两组补采样全局探针片段（经 lintText 分别挂 Node 与浏览器路径检查）。
 * 预期：两组探针零 no-undef 诊断。
 * 单号：REQ-20261203-002 */
test('SC-2.3 Node 与浏览器全局补采样零误报', async function test_SC_2_3_Node与浏览器全局补采样零误报() {
  const eslint = new ESLint({ cwd: f_REPO });
  const nodeProbe = [
    'const clone = structuredClone({ a: 1 });',
    'queueMicrotask(() => {});',
    'const bytes = new TextEncoder().encode("a");',
    'const params = new URLSearchParams("a=1");',
    'const fmt = new Intl.NumberFormat();',
    'void WebAssembly; void globalThis; void crypto.randomUUID?.(); void clone; void bytes; void params; void fmt;',
    '',
  ].join('\n');
  const nodeRow = (await eslint.lintText(nodeProbe, { filePath: path.join(f_REPO, 'scripts/lib/no-undef-probe-fixture.mjs') }))[0];
  const nodeHits = nodeRow.messages.filter(message => message.ruleId === 'no-undef')
    .map(message => `${message.line}:${message.message}`);
  assert.deepEqual(nodeHits, [], `Node 补采样全局不得被误报：${JSON.stringify(nodeHits)}`);
  const webProbe = [
    'alert(1);',
    "localStorage.getItem('a');",
    'history.back();',
    'requestAnimationFrame(() => {});',
    'new ResizeObserver(() => {});',
    'new MutationObserver(() => {});',
    'getComputedStyle(document.body);',
    "addEventListener('click', () => {});",
    'new Headers();',
    'void performance.now(); void navigator.userAgent;',
    '',
  ].join('\n');
  const webRow = (await eslint.lintText(webProbe, { filePath: path.join(f_REPO, 'scripts/web/app.js') }))[0];
  const webHits = webRow.messages.filter(message => message.ruleId === 'no-undef')
    .map(message => `${message.line}:${message.message}`);
  assert.deepEqual(webHits, [], `浏览器补采样全局不得被误报：${JSON.stringify(webHits)}`);
  const nodeEffective = await eslint.calculateConfigForFile('scripts/lib/core.mjs');
  const webEffective = await eslint.calculateConfigForFile('scripts/web/app.js');
  for (const name of ['structuredClone', 'queueMicrotask', 'TextEncoder', 'URLSearchParams', 'Intl', 'WebAssembly', 'crypto']) {
    assert.ok(name in nodeEffective.languageOptions.globals, `Node 侧生效配置应声明补采样全局 ${name}`);
  }
  for (const name of ['alert', 'localStorage', 'history', 'requestAnimationFrame', 'ResizeObserver', 'MutationObserver', 'getComputedStyle', 'addEventListener', 'Headers', 'performance', 'navigator']) {
    assert.ok(name in webEffective.languageOptions.globals, `浏览器侧生效配置应声明补采样全局 ${name}`);
  }
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
});

/** 场景：SC-3.4 死链名字在非测试源码零文本残留——引擎对「解构后成 undefined 值」等形态不报
 * （no-undef 管不到），本例按收口核验同口径做文本级检索：f_renderBanner 与同链清理的
 * scrollLastLayer、showFile、fileInteractionActions、ATBActions.files 在非测试源码
 * （scripts 根、scripts/lib、scripts/web）零残留。
 * 输入：非测试受管源码全文逐行文本。
 * 预期：五个死链名字零命中（测试文件里的用例证据引用不在检索面内）。
 * 单号：REQ-20261203-002 */
test('SC-3.4 死链名字在非测试源码零文本残留', function test_SC_3_4_死链名字在非测试源码零文本残留(t) {
  // 文件读取经 litenvi lite-fs 门面：仓库根整域声明 exclude（透传原生），用例内装配并清理
  liteFs.t_mock({ exclude: [f_REPO] });
  t.after(() => liteFs.t_unmock());
  const deadNames = ['f_renderBanner', 'scrollLastLayer', 'showFile', 'fileInteractionActions', 'ATBActions.files'];
  const hits = [];
  for (const file of f_sourceFiles()) {
    f_readLines(file).forEach((line, index) => {
      for (const name of deadNames) {
        // 只检索裸名（不带 f_/i_/t_ 访问级别前缀）：BUG-20261208-003 引入的文件私有函数
        // f_showFile 与本单移除的悬空全局 showFile 同名不同物，按名字边界区分，不放松原意图。
        if (new RegExp(`(?<![A-Za-z0-9_$])${name.replace('.', '\\.')}`).test(line)) {
          hits.push(`${path.relative(f_REPO, file)}:${index + 1} ${name}`);
        }
      }
    });
  }
  assert.deepEqual(hits, [], `清理过的死链名字不得在源码残留：${JSON.stringify(hits)}`);
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
});

/** 场景：SC-4.3 受管源码无 no-undef 豁免注释——SPEC-02/SPEC-04 硬约束「不得以
 * eslint-disable 换取通过」，引擎不会报豁免注释本身，本例对全部受管源码（含测试）做
 * 文本级扫描，任何针对 no-undef 的 eslint-disable 都算违例。
 * 输入：全部受管 JS 源码的逐行文本。
 * 预期：零条针对 no-undef 的豁免注释（其他规则的既有豁免不受影响）。
 * 单号：REQ-20261203-002 */
test('SC-4.3 受管源码无 no-undef 豁免注释', function test_SC_4_3_受管源码无no_undef豁免注释(t) {
  // 文件读取经 litenvi lite-fs 门面：仓库根整域声明 exclude（透传原生），用例内装配并清理
  liteFs.t_mock({ exclude: [f_REPO] });
  t.after(() => liteFs.t_unmock());
  const files = [...f_sourceFiles(), ...(() => {
    const files = [];
    const f_walk = dir => {
      for (const entry of liteFs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) f_walk(full);
        else if (/\.(mjs|js|cjs)$/.test(entry.name)) files.push(full);
      }
    };
    f_walk(path.join(f_REPO, 'scripts/tests'));
    return files;
  })()];
  const hits = [];
  for (const file of files) {
    f_readLines(file).forEach((line, index) => {
      if (/eslint-disable[^*\n]*\bno-undef\b/.test(line)) {
        hits.push(`${path.relative(f_REPO, file)}:${index + 1} ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(hits, [], `不得出现针对 no-undef 的 eslint-disable 豁免：${JSON.stringify(hits)}`);
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
});

// ---------- REQ-20261202-002：测试里的真实等待与真实时钟依赖（经本仓真实配置的 ESLint 回归示例） ----------
// 说明：本单 3 条红灯用例用 ESLint 官方入口按本仓真实配置检查「不落盘的探针测试文件」（lintText），
// 断言违规写法所在的那一行被报为 error、此外没有别的诊断；合规的可控时钟与条件等待写法零诊断。
// 探针是完整的测试文件形态（带用例注释、具名回调、经 i_openBoard 夹具进入看板），只在被检查的写法上不同。

// 探针共用的导入与两条常用语句：入口链与真实页面用例一致（i_openBoard → atb serve → 看板首页）。
const f_PROBE_IMPORTS = [
  "import assert from 'node:assert/strict';",
  "import { test } from 'node:test';",
  "import { i_openBoard, i_boardData, i_item } from '../../lib/lite-board.mjs';",
];
const f_PROBE_OPEN = "  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'planned' })], timerMock: true }));";
const f_PROBE_ASSERT = "  assert.equal(f.requests('GET', '/api/board').length > 0, true, '探针：列表请求应已发出');";

// 私有：把语句拼成一份完整的探针测试文件（只在 lint 时存在，不落盘、不执行）。imports 是导入语句，
// helpers 是用例外的语句（如辅助函数），body 是具名用例的函数体语句，callback 是具名用例的注册行。
// 返回源码与行号表：lineOf(语句) 给出该语句在源码里的行号，供断言诊断落点；语句不在源码里时为 0。
function f_probeTest({ imports = f_PROBE_IMPORTS, helpers = [], body, callback = "test('probe', async function testProbe(t) {" }) {
  const lines = [
    ...imports,
    ...helpers,
    '/**',
    ' * 场景：探针用例，只在 lint 时存在，不落盘、不执行。',
    ' * 输入：见用例体语句。',
    ' * 预期：见用例体语句。',
    ' * 单号：REQ-20261202-002',
    ' */',
    callback,
    ...body,
    '});',
  ];
  return { source: lines.join('\n'), lineOf: statement => lines.indexOf(statement) + 1 };
}

// 私有：经本仓真实配置检查一份探针测试文件，返回诊断摘要——错误数、警告数与逐条诊断的
// [行号, 严重级]（1 = 警告，2 = 错误）。探针挂在 ui 分区的虚拟路径下，与真实页面用例同一套规则。
async function f_lintProbeTest(source) {
  const eslint = new ESLint({ cwd: f_REPO });
  const row = (await eslint.lintText(source, { filePath: path.join(f_REPO, 'scripts/tests/ui/tasks/sleep-clock-probe.test.mjs') }))[0];
  return {
    errorCount: row.errorCount,
    warningCount: row.warningCount,
    messages: row.messages.map(message => [message.line, message.severity]),
  };
}

// 私有：本仓根配置里以 error 启用的睡眠 / 时钟类测试规则条数——证明行为核验以真实配置为依据。
function f_sleepClockRuleCount() {
  return config.filter(block => Object.entries(block.rules ?? {})
    .some(([ruleId, value]) => /sleep|clock|timer/.test(ruleId) && f_ruleSeverity(value) === 2)).length;
}

/** 场景：经 i_openBoard 夹具对象调用 waitForTimeout（真实固定等待）时，本仓真实 ESLint 配置应把这一行
 * 报为 error；同一条入口链下，可控时钟与条件等待写法零诊断，直接使用 Playwright Page 的固定等待照旧被报。
 * 输入：【文件】三份不落盘的探针测试文件——合规写法（周期门面逐拍推进、页面假时钟快进、Node 虚拟时钟推进、
 *       locator.waitFor / page.waitForResponse / page.waitForFunction / expect.poll 条件等待）；夹具固定等待
 *       `await f.page.waitForTimeout(6500)`；直接 Playwright Page（经 chromium.launch() 取得）固定等待
 *       `await page.waitForTimeout(6500)`。经 ESLint 官方入口按本仓真实配置检查。
 * 预期：合规探针零诊断；夹具探针恰好 1 条 error，落在 waitForTimeout 所在行；直接 Page 探针在这一行
 *       至少有 1 条 error、这一行之外没有诊断（按方法名的检查会与插件原有规则在同一行各报一次，属已知重叠）；
 *       根配置里有以 error 启用的睡眠 / 时钟类规则。
 * 单号：REQ-20261202-002（SPEC-03 回归示例；SPEC-02 真实等待禁令） */
test('REQ-20261202-002 SC-01 经 i_openBoard 夹具调用 waitForTimeout 被报为 error', async function testFixtureWaitForTimeoutReported() {
  // 输入：合规探针（基线）、夹具固定等待探针、直接 Page 固定等待探针
  const compliant = f_probeTest({
    imports: [...f_PROBE_IMPORTS, "import { expect } from '@playwright/test';", "import liteTimer from 'litenvi-node/lite-timer.mjs';"],
    body: [
      f_PROBE_OPEN,
      '  await f.environment.timers.i_tickIntervals();',
      '  await f.page.clock.fastForward(2100);',
      "  await f.page.locator('#reqView').waitFor({ timeout: 10_000 });",
      "  await f.page.waitForResponse(response => response.url().includes('/api/health'), { timeout: 10_000 });",
      "  await f.page.waitForFunction(() => document.querySelector('#reqView') !== null, null, { timeout: 10_000 });",
      "  await expect.poll(() => f.requests('GET', '/api/board').length, { timeout: 10_000, message: '探针：推进后应有一轮列表请求' }).toBeGreaterThan(0);",
      '  liteTimer.t_mock({ now: 0 });',
      '  t.after(() => liteTimer.t_unmock());',
      '  await liteTimer.t_advanceMs(1000);',
      f_PROBE_ASSERT,
    ],
  });
  const fixtureWait = '  await f.page.waitForTimeout(6500);';
  const viaFixture = f_probeTest({ body: [f_PROBE_OPEN, fixtureWait, f_PROBE_ASSERT] });
  const pageWait = '  await page.waitForTimeout(6500);';
  const viaPage = f_probeTest({
    imports: [...f_PROBE_IMPORTS, "import { chromium } from '@playwright/test';"],
    body: [
      f_PROBE_OPEN,
      '  const browser = await chromium.launch();',
      '  const page = await browser.newPage();',
      pageWait,
      "  assert.equal(typeof page, 'object', '探针：页面应已打开');",
      f_PROBE_ASSERT,
    ],
  });
  // 预期 1（基线）：可控时钟与条件等待写法零诊断——规则加强后也不得误报这些写法
  const compliantSummary = await f_lintProbeTest(compliant.source);
  assert.deepEqual([compliantSummary.errorCount, compliantSummary.warningCount, compliantSummary.messages], [0, 0, []],
    `可控时钟与条件等待写法不应有任何诊断（实际错误 ${compliantSummary.errorCount}、警告 ${compliantSummary.warningCount}：${JSON.stringify(compliantSummary.messages)}）`);
  // 预期 2（不应发生的变化）：直接使用 Playwright Page 的固定等待照旧被报为 error，诊断全部落在 waitForTimeout 所在行
  const pageSummary = await f_lintProbeTest(viaPage.source);
  const pageWaitLine = viaPage.lineOf(pageWait);
  const pageOnLine = pageSummary.messages.filter(([line]) => line === pageWaitLine);
  const pageElsewhere = pageSummary.messages.filter(([line]) => line !== pageWaitLine);
  assert.ok(pageOnLine.length >= 1 && pageOnLine.every(([, severity]) => severity === 2),
    `直接 Page 固定等待应继续被报为 error 并落在 waitForTimeout 所在行（第 ${pageWaitLine} 行，实际 ${JSON.stringify(pageSummary.messages)}）`);
  assert.deepEqual(pageElsewhere, [], `直接 Page 探针除固定等待那一行外不应有别的诊断（实际 ${JSON.stringify(pageElsewhere)}）`);
  // 预期 3（红灯所在）：经夹具对象的固定等待同样恰好报 1 条 error，落在 waitForTimeout 所在行
  const fixtureSummary = await f_lintProbeTest(viaFixture.source);
  assert.deepEqual(fixtureSummary.messages, [[viaFixture.lineOf(fixtureWait), 2]],
    `经 i_openBoard 夹具调用 waitForTimeout 应恰好报 1 条 error 并落在这一行（预期第 ${viaFixture.lineOf(fixtureWait)} 行，实际 ${JSON.stringify(fixtureSummary.messages)}）`);
  // 配置证据：根配置里确有以 error 启动的睡眠 / 时钟类规则——以上行为核验以真实配置为依据
  assert.ok(f_sleepClockRuleCount() > 0, '根配置应以 error 启用睡眠 / 时钟类测试规则（真实配置证据）');
});

/** 场景：辅助函数内部经夹具参数调用 waitForTimeout（真实固定等待）时，本仓真实 ESLint 配置应把辅助函数里
 * 调用 waitForTimeout 的那一行报为 error；同一条入口链下，合规写法零诊断。
 * 输入：【文件】两份不落盘的探针测试文件——辅助函数 `const f_waitPollRounds = (f, rounds) =>
 *       f.page.waitForTimeout(2000 * rounds + 500);` 加用例里的 `await f_waitPollRounds(f, 3)`；以及合规写法
 *       （周期门面逐拍推进 + expect.poll 条件等待）。
 * 预期：合规探针零诊断；违规探针恰好 1 条 error，落在辅助函数里调用 waitForTimeout 的那一行（调用辅助函数
 *       的那一行不重复报）；根配置里有以 error 启用的睡眠 / 时钟类规则。
 * 单号：REQ-20261202-002（SPEC-03 回归示例；SPEC-02 真实等待禁令） */
test('REQ-20261202-002 SC-02 辅助函数内调用 waitForTimeout 被报为 error', async function testHelperWaitForTimeoutReported() {
  // 输入：合规探针（基线）与「辅助函数里固定等待」探针
  const compliant = f_probeTest({
    imports: [...f_PROBE_IMPORTS, "import { expect } from '@playwright/test';"],
    body: [
      f_PROBE_OPEN,
      '  await f.environment.timers.i_tickIntervals();',
      "  await expect.poll(() => f.requests('GET', '/api/board').length, { timeout: 10_000, message: '探针：推进后应有一轮列表请求' }).toBeGreaterThan(0);",
      f_PROBE_ASSERT,
    ],
  });
  const helperLine = 'const f_waitPollRounds = (f, rounds) => f.page.waitForTimeout(2000 * rounds + 500);';
  const helperCall = '  await f_waitPollRounds(f, 3);';
  const viaHelper = f_probeTest({ helpers: [helperLine], body: [f_PROBE_OPEN, helperCall, f_PROBE_ASSERT] });
  // 预期 1（基线）：可控时钟与条件等待写法零诊断
  const compliantSummary = await f_lintProbeTest(compliant.source);
  assert.deepEqual([compliantSummary.errorCount, compliantSummary.warningCount, compliantSummary.messages], [0, 0, []],
    `可控时钟与条件等待写法不应有任何诊断（实际错误 ${compliantSummary.errorCount}、警告 ${compliantSummary.warningCount}：${JSON.stringify(compliantSummary.messages)}）`);
  // 预期 2（红灯所在）：恰好 1 条 error，落在辅助函数里调用 waitForTimeout 的那一行
  const helperSummary = await f_lintProbeTest(viaHelper.source);
  assert.deepEqual(helperSummary.messages, [[viaHelper.lineOf(helperLine), 2]],
    `辅助函数内调用 waitForTimeout 应恰好报 1 条 error 并落在这一行（预期第 ${viaHelper.lineOf(helperLine)} 行，实际 ${JSON.stringify(helperSummary.messages)}；调用行在第 ${viaHelper.lineOf(helperCall)} 行）`);
  // 配置证据：根配置里确有以 error 启动的睡眠 / 时钟类规则——以上行为核验以真实配置为依据
  assert.ok(f_sleepClockRuleCount() > 0, '根配置应以 error 启用睡眠 / 时钟类测试规则（真实配置证据）');
});

/** 场景：测试代码直接用真实定时器安排场景步骤（500 毫秒后放行回包闸门）时，本仓真实 ESLint 配置应报
 * error；可控时钟门面（lite-timer）提供的定时器、经它改写的超时竞赛与事件循环让路、以及不涉及时间
 * 长短的同步阻塞零诊断；同场景的裸 setTimeout / 裸 setImmediate 写法（含竞赛与让路角色）由插件 1.3.0
 * 的全局定时器规则报 error。
 * 输入：【文件】四份不落盘的探针测试文件——合规探针：推进一拍、等被扣住的请求进账本、再由用例代码
 *       按顺序放行；边界合规探针：`liteTimer.setTimeout` 定时器、`Promise.race` 里的 liteTimer 定时睡眠、
 *       liteTimer 零延时让路、`Atomics.wait` 同步阻塞；边界违规探针：`Promise.race` 里的裸 setTimeout、
 *       裸 `setImmediate` 让出一轮事件循环；红灯探针：用例体里裸 `const timer = setTimeout(...)` 推迟放行
 *       /api/board 的回包闸门。
 * 预期：合规与边界合规探针零诊断；边界违规探针恰好 2 条 error，各落在裸 setTimeout / 裸 setImmediate
 *       所在行；红灯探针在建立真实定时器的那一行报 2 条 error（本单的真实定时器禁令 + 插件 1.3.0 全局
 *       定时器规则）、其 clearTimeout 行另报 1 条；根配置里有以 error 启用的睡眠 / 时钟类规则。
 * 单号：REQ-20261202-002（SPEC-02 真实定时器禁令；SPEC-03 ESLint 检查）。预期随插件 1.3.0 全局定时器
 *       规则修订为「测试代码里的裸定时器一律报出」（原「竞赛与让路不报」边界随之退役），修订原因与
 *       人工授权记录见 REQ-20261217-009 test-cases.md。 */
test('REQ-20261202-002 SC-03 测试代码直接用真实定时器推进场景被报为 error', async function testRealTimerInTestReported() {
  // 输入：合规探针（只等可观察条件）、边界合规探针（可控时钟门面定时器 / 竞赛 / 让路与阻塞的 lite-timer 写法）、
  // 边界违规探针（竞赛与让路的裸定时器写法）、真实定时器探针
  const compliant = f_probeTest({
    imports: [...f_PROBE_IMPORTS, "import { expect } from '@playwright/test';"],
    body: [
      f_PROBE_OPEN,
      '  const gate = Promise.withResolvers();',
      "  const remove = f.environment.http.injectFault({ method: 'GET', path: '/api/board', phase: 'response', wait: gate.promise });",
      '  t.after(remove);',
      '  const round = f.environment.timers.i_tickIntervals();',
      "  await expect.poll(() => f.requests('GET', '/api/board').length, { timeout: 10_000, message: '探针：应有一轮列表请求被扣住' }).toBeGreaterThan(0);",
      '  gate.resolve();',
      '  await round;',
      f_PROBE_ASSERT,
    ],
  });
  const boundaries = f_probeTest({
    imports: [...f_PROBE_IMPORTS, "import liteTimer from 'litenvi-node/lite-timer.mjs';"],
    body: [
      f_PROBE_OPEN,
      // 可控时钟门面的定时器：先进入虚拟时钟，定时器只在推进时到期，收尾卸载
      '  liteTimer.t_mock({ now: 0 });',
      '  t.after(() => liteTimer.t_unmock());',
      '  const gate = Promise.withResolvers();',
      '  const handle = liteTimer.setTimeout(() => gate.resolve(), 500);',
      '  t.after(() => liteTimer.clearTimeout(handle));',
      '  await liteTimer.t_advanceMs(500);',
      // 超时竞赛（Promise.race）里的定时睡眠：竞赛侧同样走可控时钟门面（REQ-20261217-009：插件 1.3.0
      // 起竞赛里的裸 setTimeout 被全局定时器规则拦截，见下方边界违规探针）
      '  await Promise.race([f.environment.timers.i_tickIntervals(), new Promise(resolve => liteTimer.setTimeout(resolve, 5000))]);',
      // 让出一轮事件循环：同样改走 lite-timer 的零延时定时器（裸 setImmediate 已被全局定时器规则拦截）
      '  await new Promise(resolve => liteTimer.setTimeout(resolve, 0));',
      // 不涉及时间长短的同步阻塞：不属于要拦的写法
      '  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);',
      f_PROBE_ASSERT,
    ],
  });
  // 边界违规探针（REQ-20261217-009 修订新增）：竞赛与让路角色的裸定时器，1.3.0 起一律报出
  const raceLine = '  await Promise.race([f.environment.timers.i_tickIntervals(), new Promise(resolve => setTimeout(resolve, 5000))]);';
  const yieldLine = '  await new Promise(resolve => setImmediate(resolve));';
  const bannedBoundaries = f_probeTest({
    body: [
      f_PROBE_OPEN,
      raceLine,
      yieldLine,
      f_PROBE_ASSERT,
    ],
  });
  const timerLine = '  const timer = setTimeout(() => gate.resolve(), 500);';
  const clearLine = '  t.after(() => clearTimeout(timer));';
  const viaTimer = f_probeTest({
    body: [
      f_PROBE_OPEN,
      '  const gate = Promise.withResolvers();',
      timerLine,
      clearLine,
      "  const remove = f.environment.http.injectFault({ method: 'GET', path: '/api/board', phase: 'response', wait: gate.promise });",
      '  t.after(remove);',
      '  await f.environment.timers.i_tickIntervals();',
      '  await gate.promise;',
      f_PROBE_ASSERT,
    ],
  });
  // 预期 1（基线）：只等可观察条件的写法零诊断
  const compliantSummary = await f_lintProbeTest(compliant.source);
  assert.deepEqual([compliantSummary.errorCount, compliantSummary.warningCount, compliantSummary.messages], [0, 0, []],
    `只等可观察条件的写法不应有任何诊断（实际错误 ${compliantSummary.errorCount}、警告 ${compliantSummary.warningCount}：${JSON.stringify(compliantSummary.messages)}）`);
  // 预期 2（不应发生的变化）：可控时钟门面的定时器、经门面改写的竞赛与让路、同步阻塞都不报
  const boundarySummary = await f_lintProbeTest(boundaries.source);
  assert.deepEqual([boundarySummary.errorCount, boundarySummary.warningCount, boundarySummary.messages], [0, 0, []],
    `可控时钟门面定时器、经门面改写的竞赛与让路、同步阻塞不应有任何诊断（实际错误 ${boundarySummary.errorCount}、警告 ${boundarySummary.warningCount}：${JSON.stringify(boundarySummary.messages)}）`);
  // 预期 3（REQ-20261217-009 修订后的新行为）：竞赛里的裸 setTimeout 与裸 setImmediate 让路各报 1 条 error，
  // 落在各自所在行（插件 1.3.0 全局定时器规则把「裸定时器一律报出」定为正确行为）
  const bannedSummary = await f_lintProbeTest(bannedBoundaries.source);
  assert.deepEqual(bannedSummary.messages, [[bannedBoundaries.lineOf(raceLine), 2], [bannedBoundaries.lineOf(yieldLine), 2]],
    `竞赛与让路角色的裸定时器应恰好各报 1 条 error 并落在各自所在行（实际 ${JSON.stringify(bannedSummary.messages)}）`);
  // 预期 4（红灯所在）：建立真实定时器的那一行报 2 条 error（真实定时器禁令 + 插件 1.3.0 全局定时器
  // 规则），其 clearTimeout 行另报 1 条全局定时器 error
  const timerSummary = await f_lintProbeTest(viaTimer.source);
  assert.deepEqual(timerSummary.messages,
    [[viaTimer.lineOf(timerLine), 2], [viaTimer.lineOf(timerLine), 2], [viaTimer.lineOf(clearLine), 2]],
    `测试代码直接用真实定时器推进场景应在该行报 2 条 error（真实定时器禁令 + 全局定时器规则）、其 clearTimeout 行另报 1 条（实际 ${JSON.stringify(timerSummary.messages)}）`);
  // 配置证据：根配置里确有以 error 启用的睡眠 / 时钟类规则——以上行为核验以真实配置为依据
  assert.ok(f_sleepClockRuleCount() > 0, '根配置应以 error 启用睡眠 / 时钟类测试规则（真实配置证据）');
});
// ---------- REQ-20261208-006：测试时间口径收紧的规则样例（应报错组为本轮新行为，当前红灯） ----------
// 样例取自本轮真实踩到的写法：耗时用例的 500 毫秒真实定时器闸门（应报错）、直接安装/暂停
// 页面时钟且暂停时刻与安装同刻的竞态写法（应报错）、lite-timer 与统一入口页面时钟用法
// （不应报错）。夹具都是字符串（lint 检查的输入数据），不在本文件真实执行。

// 私有：用仓库真实配置对虚拟测试文件路径做一次真实检查。
async function f_lintFixture(code) {
  const eslint = new ESLint({ cwd: f_REPO });
  return (await eslint.lintText(code, { filePath: path.join(f_REPO, 'scripts/tests/config/clock-rule-fixture.test.mjs') }))[0];
}

/**
 * 场景：SPEC-06 应报错样例——耗时用例「真实 setTimeout 闸门 500 毫秒后放行」的写法被
 * 收紧后的固定睡眠规则报错（现状规则只认 Promise 执行器里的裸睡眠，拦不住它，故红灯）。
 * 输入：BUG-20261203-005 耗时用例同型的闸门夹具（挂 scripts/tests 路径经真实引擎检查）。
 * 预期：夹具在 setTimeout 调用处得到 atb/no-fixed-sleep-in-test 的 error 诊断；配置真实接线
 * 该规则（根配置读取证据）。
 * 单号：REQ-20261208-006（SPEC-06；现状红灯：该写法零诊断）。
 */
test('REQ-20261208-006 闸门定时器写法被固定睡眠规则报错', async function testGateStyleRealTimerReportedByFixedSleep() {
  const row = await f_lintFixture([
    "import assert from 'node:assert/strict';",
    'import { test } from \'node:test\';',
    '/** 场景：规则样例（lint 输入数据，不真实执行）。 输入：真实定时器闸门。 预期：闸门放行后断言通过。 单号：REQ-20261208-006 */',
    "test('样例：闸门延迟', async function sampleGateDelay(t) {",
    '  const gate = Promise.withResolvers();',
    '  const timer = setTimeout(() => gate.resolve(), 500);',
    '  t.after(() => clearTimeout(timer));',
    '  await gate.promise;',
    "  assert.ok(true, '样本断言');",
    '});',
  ].join('\n'));
  const hits = row.messages.filter(message => message.ruleId === 'atb/no-fixed-sleep-in-test');
  assert.ok(hits.length >= 1, `真实定时器闸门写法应被固定睡眠规则报错（实际诊断：${JSON.stringify(row.messages.map(m => `${m.ruleId}:${m.line}`))}）`);
  assert.ok(hits.some(message => message.severity === 2 && message.line === 6), '报错应为 error 级且落在 setTimeout 调用行');
  const wired = config.some(block => block.rules?.['atb/no-fixed-sleep-in-test']);
  assert.equal(wired, true, '本仓库产出的配置应以 error 接线固定睡眠规则（根配置真实读取证据）');
});

/**
 * 场景：SPEC-06 不应报错样例——从 lite-timer 导入的定时器（含同名 setTimeout 导入形态）配好
 * t_mock/t_unmock 装配后不是违规，收紧后的固定睡眠规则不得拦可控时钟。
 * 输入：lite-timer 定时器合法夹具（挂 scripts/tests 路径经真实引擎检查）。
 * 预期：时间口径相关规则（固定睡眠/自制时钟/未装配门面/页面时钟）零诊断；配置真实接线固定
 * 睡眠规则（根配置读取证据）。
 * 单号：REQ-20261208-006（SPEC-06 不应报错组；护栏用例，随测试套件常绿）。
 */
test('REQ-20261208-006 lite-timer 定时器用法不报错', async function testLiteTimerAndUnifiedEntryClockNotReported() {
  const liteTimerFixture = [
    "import assert from 'node:assert/strict';",
    "import { test } from 'node:test';",
    "import { setTimeout, clearTimeout, default as liteTimer } from 'litenvi-node/lite-timer.mjs';",
    '/** 场景：规则样例（lint 输入数据，不真实执行）。 输入：lite-timer 定时器。 预期：断言通过。 单号：REQ-20261208-006 */',
    "test('样例：lite-timer 定时器', async function sampleLiteTimerDelay(t) {",
    '  liteTimer.t_mock({});',
    '  t.after(() => liteTimer.t_unmock());',
    '  const timer = setTimeout(() => {}, 500);',
    '  clearTimeout(timer);',
    "  assert.ok(true, '样本断言');",
    '});',
  ].join('\n');
  const f_timeRuleHits = (row) => row.messages
    .filter(message => /fixed-sleep|custom-timers|unmocked-litenvi|page-clock/.test(String(message.ruleId)))
    .map(message => `${message.ruleId}:${message.line} ${message.message}`);
  const liteHits = f_timeRuleHits(await f_lintFixture(liteTimerFixture));
  assert.deepEqual(liteHits, [], `lite-timer 定时器不得被时间口径规则报错：${JSON.stringify(liteHits)}`);
  // 统一入口「不应报错」组由插件仓库的规则测试与既有搜索用例（i_pausePageClock 真实调用）持续守护：
  // 本仓库登记的应报错组只拦「用例文件里直接 install/pauseAt」，helper 内部实现不在此列。
  const wired = config.some(block => block.rules?.['atb/no-fixed-sleep-in-test']);
  assert.equal(wired, true, '本仓库产出的配置应以 error 接线固定睡眠规则（根配置真实读取证据）');
});

/**
 * 场景：SPEC-07 应报错样例——用例文件里直接调用页面时钟的 install/pauseAt（含「安装后用
 * new Date() 暂停」的同刻竞态写法，SC-CONFIRM-31 实际发生过的失败形状）被静态检查报错；
 * 推进（fastForward）与恢复（resume）不在禁止之列。
 * 输入：confirm-project-isolation 同型的直接安装/暂停夹具（挂 scripts/tests 路径经真实引擎检查）。
 * 预期：install 与 pauseAt 调用行各得到至少一条 error 级诊断；配置真实读取证据。
 * 单号：REQ-20261208-006（SPEC-07；现状红灯：该写法零诊断）。
 */
test('REQ-20261208-006 直接安装暂停页面时钟被统一入口规则报错', async function testDirectPageClockInstallPauseReported() {
  const row = await f_lintFixture([
    "import assert from 'node:assert/strict';",
    'import { test } from \'node:test\';',
    '/** 场景：规则样例（lint 输入数据，不真实执行）。 输入：直接安装并暂停页面时钟。 预期：断言通过。 单号：REQ-20261208-006 */',
    "test('样例：直接安装并暂停页面时钟', async function sampleDirectPageClock(t) {",
    '  const page = { clock: { install: async () => {}, pauseAt: async () => {}, fastForward: async () => {}, resume: async () => {} } };',
    "  await page.clock.install({ time: new Date('2026-10-08T04:00:00Z') });",
    '  await page.clock.pauseAt(new Date());',
    '  t.after(() => page.clock.resume());',
    '  await page.clock.fastForward(300);',
    "  assert.ok(true, '样本断言');",
    '});',
  ].join('\n'));
  const installHits = row.messages.filter(message => message.severity === 2 && message.line === 6);
  const pauseHits = row.messages.filter(message => message.severity === 2 && message.line === 7);
  assert.ok(installHits.length >= 1, `页面时钟的 install 调用应被报错（第 6 行，实际诊断：${JSON.stringify(row.messages.map(m => `${m.ruleId}:${m.line}`))}）`);
  assert.ok(pauseHits.length >= 1, '页面时钟的 pauseAt 调用应被报错（第 7 行，含「安装后用 new Date() 暂停」的同刻竞态写法）');
  const advanced = row.messages.filter(message => message.severity === 2 && message.line === 9);
  assert.deepEqual(advanced, [], 'fastForward 推进不应被报错（统一入口规则只管安装与暂停）');
  const wired = config.some(block => block.rules?.['atb/no-undeclared-entry-in-test']);
  assert.equal(wired, true, '本仓库产出的配置应真实接线 atb 规则（根配置真实读取证据）');
});

// ---------- REQ-20261210-001：ATB 在自身配置显式启用内部库导入边界（本轮新行为，当前红灯） ----------
// atb-eslint-plugin 1.1.0 的公共工厂不再默认启用 atb/no-business-imports-in-lib（工厂的 libDir
// 参数仅兼容旧调用，「内部库边界由项目自行配置」），而本仓库根配置尚未显式接线——内部库边界
// 处于无守护状态。本组用例把「ATB 显式接线（error）、真实拦截静态/动态/再导出/require 形态、
// 不误报库内合法导入、接线是唯一自有追加且公共配置不承担」登记为本单红灯，开发在根配置
// eslint.config.mjs 追加接线块后转绿。探针都是字符串夹具（lint 的输入数据），不落盘、不在本
// 文件真实执行；规则对库外目标的报错消息含仓库相对路径，出处见插件的 no-business-imports-in-lib。

// 私有：用仓库真实配置对虚拟探针路径做一次真实检查（探针默认挂在 scripts/lib 下）。
async function f_lintProbe(code, probeRel = 'scripts/lib/biz-import-boundary-probe.mjs') {
  const eslint = new ESLint({ cwd: f_REPO });
  return (await eslint.lintText(code, { filePath: path.join(f_REPO, probeRel) }))[0];
}

/** 场景：SC-01 ATB 根配置对 scripts/lib 以 error 级显式接线内部库导入边界——经真实引擎计算
 * scripts/lib 生效配置，并核对根配置产出的真实接线块。
 * 输入：scripts/lib/core.mjs 的生效配置；仓库 eslint.config.mjs 产出中含该规则的配置块。
 * 预期：scripts/lib 生效配置含 atb/no-business-imports-in-lib 且严重级为 error（数值 2）。
 * 预期 2：根配置产出中接线该规则的块恰好一个，接线值为 'error'。
 * 单号：REQ-20261210-001 */
test('REQ-20261210-001 SC-01 ATB 配置以 error 显式接线内部库导入边界', async function test_SC_01_ATB配置以error显式接线内部库导入边界() {
  const eslint = new ESLint({ cwd: f_REPO });
  // 输入：scripts/lib 生效配置与根配置接线块
  const effective = await eslint.calculateConfigForFile('scripts/lib/core.mjs');
  const wiredBlocks = config.filter(block => block.rules?.['atb/no-business-imports-in-lib']);
  // 预期 1：scripts/lib 生效配置以 error 启用内部库导入边界（当前规则未接线，红灯）
  assert.equal(f_ruleSeverity(effective.rules['atb/no-business-imports-in-lib']), 2, 'scripts/lib 生效配置应以 error 启用 atb/no-business-imports-in-lib（当前未接线）');
  // 预期 2：根配置产出真实存在接线块且级别为 error
  assert.equal(wiredBlocks.length, 1, '根配置产出应恰好有一个块接线内部库导入边界规则');
  assert.equal(wiredBlocks[0]?.rules['atb/no-business-imports-in-lib'], 'error', '内部库导入边界规则应以 error 级接线');
});

/** 场景：SC-02 scripts/lib 内静态导入库外本地模块被拦截——经真实引擎对探针文件检查。
 * 输入：一行静态导入 `import { atbMain } from '../atb.mjs'`（库外现存文件 scripts/atb.mjs），
 * 挂 scripts/lib/biz-import-boundary-probe.mjs 路径检查。
 * 预期：至少一条 atb/no-business-imports-in-lib 诊断，error 级、落在第 1 行导入语句上，
 * 消息含库外目标相对路径 scripts/atb.mjs 与修复指引「下沉共同实现或经参数注入」；根配置真实
 * 接线该规则（配置读取证据）。
 * 单号：REQ-20261210-001 */
test('REQ-20261210-001 SC-02 库内静态导入库外本地模块被拦截', async function test_SC_02_库内静态导入库外本地模块被拦截() {
  // 输入：库外静态导入探针（scripts/lib → scripts/atb.mjs）
  const row = await f_lintProbe("import { atbMain } from '../atb.mjs';\n");
  const hits = row.messages.filter(message => message.ruleId === 'atb/no-business-imports-in-lib');
  const detail = JSON.stringify(row.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`));
  // 预期：error 级诊断落在第 1 行并指出库外目标与修复指引（当前规则未接线零诊断，红灯）
  assert.ok(hits.length >= 1, `库外静态导入应被内部库边界规则拦截（实际诊断：${detail}）`);
  assert.ok(hits.some(message => message.severity === 2 && message.line === 1
    && message.message.includes('scripts/atb.mjs') && message.message.includes('下沉共同实现或经参数注入')),
  `应为 error 级、落在导入行，消息含库外目标 scripts/atb.mjs 与修复指引（实际：${detail}）`);
  // 根配置真实读取证据：接线块以 error 存在（当前未接线，红灯）
  assert.equal(config.some(block => block.rules?.['atb/no-business-imports-in-lib'] === 'error'), true, '根配置应以 error 真实接线内部库导入边界规则（配置读取证据）');
});

/** 场景：SC-03 动态导入、再导出与 require 形态同样被拦截——规则识别静态导入之外的三种加载
 * 方式，接线后经真实引擎逐一报错。
 * 输入：探针含 `export { atbMain as probeReexport } from '../atb.mjs'` 再导出（第 2 行）、
 * `await import('../atb.mjs')` 动态导入（第 4 行）、createRequire 建立的 `probeRequire('../atb.mjs')`
 * （第 5 行）；首行为 node:module 内置导入，挂 scripts/lib 路径检查。
 * 预期：第 2、4、5 行各得一条 error 级 atb/no-business-imports-in-lib 诊断；内置导入行零该规则
 * 诊断；根配置真实接线该规则（配置读取证据）。
 * 单号：REQ-20261210-001 */
test('REQ-20261210-001 SC-03 动态导入再导出与require形态被拦截', async function test_SC_03_动态导入再导出与require形态被拦截() {
  // 输入：再导出 / 动态导入 / createRequire require 三种库外加载形态
  const row = await f_lintProbe([
    "import { createRequire } from 'node:module';",
    "export { atbMain as probeReexport } from '../atb.mjs';",
    'const probeRequire = createRequire(import.meta.url);',
    "await import('../atb.mjs');",
    "probeRequire('../atb.mjs');",
    '',
  ].join('\n'));
  const hits = row.messages.filter(message => message.ruleId === 'atb/no-business-imports-in-lib');
  const detail = JSON.stringify(row.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`));
  // 预期 1：三条加载语句各得一条 error 级诊断，行号对准语句（当前规则未接线零诊断，红灯）
  for (const line of [2, 4, 5]) {
    assert.ok(hits.some(message => message.severity === 2 && message.line === line),
      `第 ${line} 行的库外加载形态应被报 error（实际诊断：${detail}）`);
  }
  // 预期 2：内置模块导入行（第 1 行）不得被该规则报错
  assert.deepEqual(hits.filter(message => message.line === 1), [], 'node:module 内置导入不应被内部库边界规则报错');
  // 根配置真实读取证据：接线块以 error 存在（当前未接线，红灯）
  assert.equal(config.some(block => block.rules?.['atb/no-business-imports-in-lib'] === 'error'), true, '根配置应以 error 真实接线内部库导入边界规则（配置读取证据）');
});

/** 场景：SC-04 接线不误报库内合法导入且现有环境保留——库内互导、Node 内置与已声明运行依赖
 * 零内部库边界诊断，scripts/lib 的 no-undef 环境声明不变；接线在位是本条预期的一部分。
 * 输入：探针含库内互导 `./core.mjs`、内置 `node:path`、运行依赖 `litenvi-node/lite-fs.mjs`，
 * 挂 scripts/lib 路径检查；另取 scripts/lib/core.mjs 的生效配置。
 * 预期：探针零 atb/no-business-imports-in-lib 诊断（合法导入不误报）。
 * 预期 2：scripts/lib 生效配置含 atb/no-business-imports-in-lib 为 error（接线在位，当前红灯），
 * 且 no-undef 仍为 error（Node 全局环境保留）；根配置真实接线该规则（配置读取证据）。
 * 单号：REQ-20261210-001 */
test('REQ-20261210-001 SC-04 接线不误报库内合法导入且环境保留', async function test_SC_04_接线不误报库内合法导入且环境保留() {
  const eslint = new ESLint({ cwd: f_REPO });
  // 输入：库内合法导入探针 + scripts/lib 生效配置
  const row = await f_lintProbe([
    "import path from 'node:path';",
    "import fs from 'litenvi-node/lite-fs.mjs';",
    "import { i_packageNameOf } from './core.mjs';",
    'void path; void fs; void i_packageNameOf;',
    '',
  ].join('\n'));
  const hits = row.messages.filter(message => message.ruleId === 'atb/no-business-imports-in-lib');
  const effective = await eslint.calculateConfigForFile('scripts/lib/core.mjs');
  // 预期 1：合法导入零误报
  assert.deepEqual(hits.map(message => `${message.line}:${message.message}`), [], `库内互导、内置与运行依赖不得被内部库边界规则报错：${JSON.stringify(row.messages.map(m => `${m.ruleId}:${m.line}`))}`);
  // 预期 2：接线在位（当前红灯）且 no-undef 环境保留
  assert.equal(f_ruleSeverity(effective.rules['atb/no-business-imports-in-lib']), 2, 'scripts/lib 生效配置应以 error 接线内部库导入边界（当前未接线）');
  assert.equal(f_ruleSeverity(effective.rules['no-undef']), 2, 'scripts/lib 生效配置的 no-undef 应仍为 error（环境声明保留）');
  // 根配置真实读取证据：接线块以 error 存在（当前未接线，红灯）
  assert.equal(config.some(block => block.rules?.['atb/no-business-imports-in-lib'] === 'error'), true, '根配置应以 error 真实接线内部库导入边界规则（配置读取证据）');
});

/** 场景：SC-05 接线是唯一自有追加、公共配置不承担边界——根配置除本单边界块外与其余工厂产出
 * 完全一致；公共工厂单独产出不含该规则；库外文件不在规则管辖面。
 * 输入：仓库 eslint.config.mjs 产出；同选项直接调用公共工厂的产出；挂 scripts/lint-probe-root.mjs
 * 路径的库外导入探针 `import { i_packageNameOf } from './lib/core.mjs'`。
 * 预期：根配置产出含该规则的块恰好一个，且该块规则表只有该规则（其余规则配置零改动）。
 * 预期 2：移除该块后其余配置与工厂产出深度相等；工厂产出不含该规则（公共配置不承担）。
 * 预期 3：库外文件探针零 atb/no-business-imports-in-lib 诊断（规则只管 scripts/lib）。
 * 单号：REQ-20261210-001（预期 2 的比较口径经 REQ-20261214-014 修订：bin 覆盖守护的关规则块
 * 同属自有追加，比较前一并移除，该块形态由本文件 REQ-20261214-014 一节守护；
 * 再经 REQ-20261218-002 修订：本地栈识别边界规则接线块同属自有追加，比较前一并移除，
 * 该块形态由本文件 REQ-20261218-002 SC-07-02 用例单独守护；
 * 再经 REQ-20261221-005 修订（BUG-20261222-002 同步比较口径）：公共接口清单一致性规则接线块
 * （REQ-20261221-005 SPEC-02/03）同属自有追加，比较前一并移除，该块形态由 REQ-20261221-005
 * SC-04 用例与本文件 BUG-20261222-011 的接线块形态守护用例共同守护） */
test('REQ-20261210-001 SC-05 接线是唯一自有追加且公共配置不承担', async function test_SC_05_接线是唯一自有追加且公共配置不承担() {
  const eslint = new ESLint({ cwd: f_REPO });
  // 输入：根配置产出、同选项工厂产出、库外文件探针
  const boundaryBlocks = config.filter(block => block.rules?.['atb/no-business-imports-in-lib']);
  const factoryOutput = createFactoryConfig({ ...f_FACTORY_OPTIONS });
  const outsideRow = await f_lintProbe("import { i_packageNameOf } from './lib/core.mjs';\nvoid i_packageNameOf;\n", 'scripts/lint-probe-root.mjs');
  // 预期 1：接线块恰好一个、规则表只含该规则（当前零块，红灯）
  assert.equal(boundaryBlocks.length, 1, '根配置应恰好追加一个内部库边界块');
  assert.deepEqual(boundaryBlocks[0]?.rules, { 'atb/no-business-imports-in-lib': 'error' }, '边界块不得夹带其他规则改动');
  // 预期 2：其余配置与工厂产出完全一致；公共工厂单独产出不含该规则
  assert.deepEqual(f_ownAdditionsRemoved(), factoryOutput, '移除内部库边界、bin 守护关规则块、文件级 globals、本地栈识别边界与清单一致性接线块后应与工厂产出完全一致');
  assert.ok(factoryOutput.every(block => !block.rules?.['atb/no-business-imports-in-lib']), '公共工厂单独产出不应启用内部库导入边界（边界由项目自行接线）');
  // 预期 3：库外文件不受该规则管辖
  const outsideHits = outsideRow.messages.filter(message => message.ruleId === 'atb/no-business-imports-in-lib');
  assert.deepEqual(outsideHits.map(message => `${message.line}:${message.message}`), [], '库外文件的本地导入不应被内部库边界规则管辖');
});

/** 场景：文件级浏览器全局只在指定文件可用。
 * 输入：实际使用 document 的设置测试路径、配置测试路径及未定义名字探针。
 * 预期：指定文件保留 Node 全局并放行 document，未声明名字仍以 error 报告。
 * 单号：REQ-20261213-001 */
test('REQ-20261213-001 文件级浏览器全局', async function test_文件级浏览器全局() {
  const eslint = new ESLint({ cwd: f_REPO });
  const file = 'scripts/tests/ui/setting/settings.test.mjs';
  const [matched] = await eslint.lintText('void process; void document; void documment;', { filePath: path.join(f_REPO, file) });
  const [other] = await eslint.lintText('void document;', { filePath: path.join(f_REPO, 'scripts/tests/config/eslint.config.test.mjs') });
  // 预期：显式声明只补实际需要的名字，未定义检查仍生效。
  assert.deepEqual(matched.messages.filter(message => message.ruleId === 'no-undef').map(message => [message.message, message.severity]),
    [["'documment' is not defined.", 2]], '目标文件只报告拼错的名字');
  assert.deepEqual(other.messages.filter(message => message.ruleId === 'no-undef').map(message => [message.message, message.severity]),
    [["'document' is not defined.", 2]], '其他测试仍检查浏览器全局');
  assert.ok(config.some(block => f_isFileGlobalsBlock(block) && block.files.includes(file) && block.languageOptions.globals.document === 'readonly'),
    '根配置须为该文件显式声明 document');
});

// ---------- BUG-20261214-002：dev 已提交的 project-scope-ui-bug-20261212-004 测试文件缺 document 全局声明（本轮新行为，当前红灯） ----------
// BUG-20261212-004 的测试提交 ee88776d 向 dev 带入的 UI 用例文件在页面回调（waitForFunction /
// evaluate，浏览器内执行）里使用 document，但既未在根配置登记逐文件 globals、文件内也没有
// /* global */ 声明——干净检出 npm run lint（eslint . --max-warnings 0）报 115:16 no-undef error。
// 本组用例经 ESLint 官方入口按仓库真实配置对本单涉事文件做真实检查：补声明（配置登记或文件级
// 声明均可，取舍见条目 design.md）后应零诊断，且 no-undef 检查能力不变弱。

/** 场景：SC-01 本单涉事测试文件经真实引擎检查零诊断且 no-undef 检查不变弱——
 * BUG-20261212-004 提交 ee88776d 带入的文件在页面回调里使用 document 却无任何全局声明，
 * 干净检出 npm run lint 报 115:16 no-undef error（BUG-20261214-002 EXPECT-01）。
 * 输入：【文件】scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs（dev 提交
 *       ee88776d 原样文件）；经 ESLint 官方入口按仓库真实配置 lintFiles 真实检查该文件，
 *       并计算该文件的生效配置。
 * 预期：1 该文件错误数 0、警告数 0、诊断列表为空（EXPECT-01；当前缺声明报 no-undef，红灯）；
 *       2 该文件生效配置的 no-undef 仍为 error 级（数值 2；EXPECT-02 伴随：不得以关闭规则或
 *       缩小范围换通过）。
 * 单号：BUG-20261214-002 */
test('BUG-20261214-002 SC-01 涉事测试文件 lint 零诊断且检查不变弱', async function testSubmittedUiTestFileLintsClean() {
  const eslint = new ESLint({ cwd: f_REPO });
  // 输入：对涉事文件的真实引擎检查（与 npm run lint 对该文件同一引擎、同一配置）
  const [row] = await eslint.lintFiles(['scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs']);
  const summary = row.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`);
  // 预期 1：零错误零警告、诊断列表为空（当前缺 document 声明报 no-undef error，红灯）
  assert.deepEqual(
    [row.errorCount, row.warningCount, summary],
    [0, 0, []],
    `涉事文件应零诊断（当前 ${JSON.stringify(summary)}；补全局声明后转绿）`,
  );
  // 预期 2（伴随，EXPECT-02）：生效配置 no-undef 仍为 error——不以关闭规则换通过
  const effective = await eslint.calculateConfigForFile('scripts/tests/ui/tasks/project-scope-ui-bug-20261212-004.test.mjs');
  assert.equal(f_ruleSeverity(effective.rules['no-undef']), 2, '涉事文件生效配置应保持 no-undef error（检查不得变弱）');
  // 配置读取证据：根配置真实产出以 error 接线 no-undef（根配置真实读取证据）
  const wired = config.find(item => item.rules?.['no-undef']);
  assert.equal(wired?.rules['no-undef'], 'error', '本仓库产出的配置应以 error 接线 no-undef（根配置真实读取证据）');
});

// ---------- REQ-20261214-014：atb-eslint-plugin 1.2.0 的 bin 覆盖守护暂不启用 ----------
// 该规则要求 bin 用例命名为 <入口名>-<后缀>-tests.mjs 并经静态调用图确认调用入口；本仓库 bin
// 用例按 <前缀>-<单号>.test.mjs 命名、经命令名 atb 启动，没有用例满足，启用即恒报错。
// 规则改为接受本仓库口径（atb-eslint-plugin 侧 REQ-20261214-003）后删除关规则块，本节随之退役。

/** 场景：SC-01 根配置显式关闭 bin 覆盖守护，且只关这一条。
 * 输入：【文件】仓库 eslint.config.mjs 产出的配置数组；同选项直接调用公共工厂的产出。
 * 预期：关该规则的块恰好一个，规则表只有该规则、值为 off，块不带 files 范围（全仓一致）。
 * 预期 2：移除该块后根配置里其他提到该规则的块与工厂产出逐个相同（未夹带改动）。
 * 现状红灯原因（删除关规则块时）：零块，断言 1 失败。
 * 单号：REQ-20261214-014 */
test('REQ-20261214-014 SC-01 根配置恰好用一个块关闭 bin 覆盖守护', function test_SC_01_根配置恰好用一个块关闭bin覆盖守护() {
  const rule = 'atb/no-missing-bin-tests';
  const blocks = config.filter(f_isBinGuardOffBlock);
  assert.equal(blocks.length, 1, '根配置应恰好有一个块关闭 atb/no-missing-bin-tests');
  assert.deepEqual(blocks[0].rules, { [rule]: 'off' }, '关规则块的规则表应只有 atb/no-missing-bin-tests 且值为 off');
  // 预期 2：根配置里其他提到该规则的块，与公共工厂产出的逐个相同（未夹带改动）
  const factoryMentions = createFactoryConfig({ ...f_FACTORY_OPTIONS }).filter(block => rule in (block.rules ?? {}));
  const ownMentions = config.filter(block => !f_isBinGuardOffBlock(block) && rule in (block.rules ?? {}));
  assert.deepEqual(ownMentions, factoryMentions, '除关规则块外，根配置提到该规则的块应与工厂产出一致');
});

/** 场景：SC-02 关闭在真实引擎的生效配置里成立。
 * 输入：【文件】仓库 eslint.config.mjs；真实 ESLint 引擎计算根配置文件自身的生效配置。
 * 预期：根配置数组里关该规则的块取值为 off（静态读取）；真实 ESLint 引擎计算根配置文件自身的
 * 生效配置中该规则严重级为 0（引擎可能附带规则选项，经 f_ruleSeverity 换算）——两处互相印证。
 * 现状红灯原因（删除关规则块时）：零关规则块；工厂默认启用，生效严重级为 2。
 * 单号：REQ-20261214-014 */
test('REQ-20261214-014 SC-02 生效配置中 bin 覆盖守护为 off', async function test_SC_02_生效配置中bin覆盖守护为off() {
  assert.deepEqual(config.filter(f_isBinGuardOffBlock).map(block => block.rules['atb/no-missing-bin-tests']), ['off'], '根配置读取结果应恰有一个关闭 atb/no-missing-bin-tests 的块');
  const eslint = new ESLint({ cwd: f_REPO });
  const effective = await eslint.calculateConfigForFile('eslint.config.mjs');
  assert.equal(f_ruleSeverity(effective.rules['atb/no-missing-bin-tests']), 0, 'eslint.config.mjs 的生效配置应关闭 atb/no-missing-bin-tests');
});

// ---------- REQ-20261218-002：栈识别收敛边界（本轮新行为，当前红灯） ----------
// scripts/lib/ 内、scripts/lib/stack-support/ 以外不允许出现按测试文件扩展名（.swift / .ts /
// .tsx / .mts / .cts）或栈清单文件名（Package.swift / .xcodeproj / .xcworkspace）判断技术栈的
// 代码。规则在本仓库本地实现（atb-local plugin 对象注入，不经 atb-eslint-plugin 提供），
// 接线进根配置 eslint.config.mjs；现有违规经规则 options 的 allowedFiles 豁免。探针都是字符串
// 夹具（lint 的输入数据），不落盘、不在本文件真实执行。

// 私有：栈识别边界探针代码——第 2 行按栈清单文件名分流，第 4 行按测试文件扩展名分流；
// 变量自给自足，不触发 no-undef。
const f_STACK_PROBE = [
  "const probeSource = 'demo.swift';",
  "const probeStackManifest = probeSource.endsWith('Package.swift');",
  "const probeTestName = 'demo.ts';",
  "const probeTestFile = probeTestName.endsWith('.ts');",
  '',
].join('\n');

/** 场景：SC-07-01 scripts/lib 内（stack-support 之外）按清单文件名 / 测试文件扩展名分流的
 * 探针代码被本地规则以 error 拦截。
 * 输入：栈识别探针代码，挂 scripts/lib/stack-boundary-probe.mjs 路径做真实引擎检查。
 * 预期：第 2 行（Package.swift 清单名分流）得一条 error 级
 *         atb-local/no-stack-detection-outside-stack-support 诊断。
 * 预期 2：第 4 行（.ts 扩展名分流）同样得一条 error 级诊断；根配置真实接线该规则。
 * 断言修订（裁决轮，run-20261218-1192 证据 + 人工裁决）：接线块形态按数组
 *         ['error', { allowedFiles }] 为准（SC-07-02 口径、与 SPEC-07 豁免清单规格一致），
 *         原第三断言的字符串 === 'error' 判级与数组形态互斥，修订为按数组首元素判级
 *         （兼容等价 robust 写法），断言意图「规则存在且为 error 级」不放松。
 * 现状红灯原因：规则未实现、未接线，探针零该规则诊断。
 * 单号：REQ-20261218-002（SPEC-07） */
test('REQ-20261218-002 SC-07-01 栈目录外按清单名与扩展名分流被拦截', async function test_SC_07_01_栈目录外按清单名与扩展名分流被拦截() {
  // 输入：栈识别探针经真实引擎检查（挂 scripts/lib 路径）
  const row = await f_lintProbe(f_STACK_PROBE, 'scripts/lib/stack-boundary-probe.mjs');
  const hits = row.messages.filter(message => message.ruleId === 'atb-local/no-stack-detection-outside-stack-support');
  const detail = JSON.stringify(row.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`));
  // 预期 1：清单文件名分流被报 error（当前规则未接线零诊断，红灯）
  assert.ok(hits.some(message => message.severity === 2 && message.line === 2),
    `第 2 行的 Package.swift 清单名分流应被报 error（实际诊断：${detail}）`);
  // 预期 2：扩展名分流被报 error，且接线是根配置真实产出
  assert.ok(hits.some(message => message.severity === 2 && message.line === 4),
    `第 4 行的 .ts 扩展名分流应被报 error（实际诊断：${detail}）`);
  // 接线块形态以数组 ['error', { allowedFiles }] 为准（SC-07-02 口径），按数组首元素判级，
  // 兼容字符串形态的 robust 写法（修订依据：run-20261218-1192 裁决，见用例注释）。
  assert.equal(config.some(block => {
    const wiring = block.rules?.['atb-local/no-stack-detection-outside-stack-support'];
    if (Array.isArray(wiring)) return wiring[0] === 'error';
    return wiring === 'error';
  }), true,
    '根配置应以 error 级真实接线本地栈识别边界规则（配置读取证据，按接线值首元素判级）');
});

/** 场景：SC-07-02 规则接线块范围正确：恰好一个块、以 error 接线、files 限定 scripts/lib、
 * ignores 排除 stack-support、allowedFiles 豁免清单登记现有违规（含 litenvi-policy.mjs）。
 * 输入：【文件】仓库 eslint.config.mjs 产出的配置数组。
 * 预期：接线块恰好一个；规则值为 error；files 覆盖 scripts/lib；ignores 含 stack-support；
 *       allowedFiles 是数组且含 scripts/lib/litenvi-policy.mjs。
 * 现状红灯原因：规则未接线，零接线块。
 * 单号：REQ-20261218-002（SPEC-07） */
test('REQ-20261218-002 SC-07-02 本地规则接线块范围与豁免清单在位', function test_SC_07_02_本地规则接线块范围与豁免清单在位() {
  // 输入：根配置产出的接线块
  const blocks = config.filter(block => block.rules?.['atb-local/no-stack-detection-outside-stack-support']);
  // 预期：恰好一个接线块，范围与豁免清单齐备（当前零块，红灯）
  assert.equal(blocks.length, 1, '根配置应恰好有一个块接线本地栈识别边界规则');
  const block = blocks[0];
  assert.equal(block.rules['atb-local/no-stack-detection-outside-stack-support'][0], 'error', '本地栈识别边界规则应以 error 级接线');
  const scope = JSON.stringify([block.files, block.ignores]);
  assert.match(scope, /scripts\/lib/, '接线块 files 应覆盖 scripts/lib');
  assert.match(scope, /stack-support/, '接线块 ignores 应排除 scripts/lib/stack-support');
  const options = Array.isArray(block.rules['atb-local/no-stack-detection-outside-stack-support'])
    ? block.rules['atb-local/no-stack-detection-outside-stack-support'][1] : {};
  assert.equal(Array.isArray(options.allowedFiles), true, '规则 options 应带 allowedFiles 豁免清单');
  assert.ok(options.allowedFiles.includes('scripts/lib/litenvi-policy.mjs'), '豁免清单应登记现有点 litenvi-policy.mjs');
});

/** 场景：护栏（SPEC-07 不误报面，不登记红灯）——stack-support 目录内同样的分流代码不报；
 * 豁免清单内的现有文件（litenvi-policy.mjs 原文）不报。
 * 输入：同型探针挂 stack-support 内路径；真实读取 litenvi-policy.mjs 原文按真实路径检查。
 * 预期：两处零本地栈识别边界规则诊断。
 * 单号：REQ-20261218-002（SPEC-07） */
test('REQ-20261218-002 护栏 stack-support 目录内与豁免清单内不报', async function test_Guardrail_栈目录内与豁免清单内不报(t) {
  // 输入：stack-support 内探针 + 豁免清单内真实文件原文；根配置读取基线
  liteFs.t_mock({ exclude: [f_REPO] });
  t.after(() => { liteFs.t_unmock(); });
  const inside = await f_lintProbe(f_STACK_PROBE, 'scripts/lib/stack-support/stack-boundary-probe.mjs');
  const policy = liteFs.readFileSync(path.join(f_REPO, 'scripts/lib/litenvi-policy.mjs'), 'utf8');
  const exempted = await f_lintProbe(policy, 'scripts/lib/litenvi-policy.mjs');
  // 配置读取基线：内部库边界接线保持不变（护栏基线，本单不动既有接线）
  assert.equal(config.some(block => block.rules?.['atb/no-business-imports-in-lib'] === 'error'), true, '根配置应保持内部库导入边界接线不变');
  // 预期：目录内与豁免清单内零诊断
  assert.deepEqual(inside.messages.filter(message => message.ruleId === 'atb-local/no-stack-detection-outside-stack-support'), [],
    'stack-support 目录内的探针不应被本地栈识别边界规则报错');
  assert.deepEqual(exempted.messages.filter(message => message.ruleId === 'atb-local/no-stack-detection-outside-stack-support'), [],
    '豁免清单内的 litenvi-policy.mjs 不应被本地栈识别边界规则报错');
});

// ---------- REQ-20261217-001：接入页面全局写入检查并整改看板浏览器桥接 ----------
// 断言口径：真实读取根配置与登记清单；经真实生效配置 lintText / lintFiles 检查（lint 结果来自
// 真实检查）；SPEC-03 对 scripts/web/actions 源文件做静态扫描（登记放行的是「写入」，模块间消费
// 走具名导入）。SPEC-04（boardPerf 只读）的浏览器行为用例见
// scripts/tests/ui/tasks/board-perf-readonly-req-20261217-001.test.mjs。

// REQ-20261217-001 SPEC-02：登记清单（文件 + 精确属性名；description 用途文本按条目 README 盘点表为准）。
const f_GLOBAL_ENTRIES = [
  { file: 'scripts/web/actions/bridge.mjs', property: 'ATBActions' },
  { file: 'scripts/web/actions/http.mjs', property: 'boardPerf' },
  { file: 'scripts/web/build.js', property: 'pkg_ATBBuild' },
  { file: 'scripts/web/case-ref.js', property: 'ATBCaseRef' },
  { file: 'scripts/web/commands.js', property: 'pkg_ATBCommands' },
  { file: 'scripts/web/diff-view.js', property: 'ATBDiffView' },
  { file: 'scripts/web/doc-view.js', property: 'ATBDocView' },
  { file: 'scripts/web/i18n.js', property: 'ATBI18N' },
  { file: 'scripts/web/md-rich.js', property: 'ATBMdRich' },
];
const f_GLOBAL_PAIRS = list => list.map(entry => `${entry.file}:${entry.property}`).sort();

/** 场景：生效配置在 scripts/web 以 error 接线 atb/no-unregistered-browser-global-export 并透传
 * browserDir 与登记清单（登记入口逐条带用途说明）。
 * 输入：【文件】仓库 eslint.config.mjs；根配置产出中接线该规则的块。
 * 预期：至少一个块以 error 启用本规则，选项 browserDir 为 'scripts/web'，entries 的
 *       文件+属性名对与登记表一致，每项带非空 description。
 * 单号：REQ-20261217-001（SPEC-01） */
test('REQ-20261217-001 SC-01 浏览器全局导出规则以 error 接线并透传登记清单', function test_SC01_浏览器全局导出规则以error接线并透传登记清单() {
  const wiredBlocks = config.filter(block => block.rules?.['atb/no-unregistered-browser-global-export']);
  assert.ok(wiredBlocks.length >= 1, '根配置应至少有一块接线 atb/no-unregistered-browser-global-export（browserDir 配置存在时）');
  for (const block of wiredBlocks) {
    const [severity, options] = block.rules['atb/no-unregistered-browser-global-export'];
    assert.equal(severity, 'error', '页面全局写入检查应以 error 启用');
    assert.equal(options.browserDir, 'scripts/web', '规则应透传浏览器源码目录 scripts/web');
    assert.deepEqual(f_GLOBAL_PAIRS(options.entries || []), f_GLOBAL_PAIRS(f_GLOBAL_ENTRIES),
      '登记清单（文件+属性名）应与 SPEC-02 登记表一致');
    for (const entry of options.entries || []) {
      assert.equal(typeof entry.description, 'string', `登记项 ${entry.file}:${entry.property} 必须带用途说明 description`);
      assert.ok(entry.description.length > 0, `登记项 ${entry.file}:${entry.property} 的用途说明不能为空`);
    }
  }
});

/** 场景：scripts/web 受管源码（厂商压缩产物由工厂内置忽略）经真实生效配置全量检查，
 * 未登记的页面全局写入为零。
 * 输入：【文件】scripts/web 目录全部 js 与 mjs 受管源码；真实生效 ESLint 配置；根配置接线块。
 * 预期：规则确已接线（否则「全量无未登记写入」是空洞结论），且全部受检文件上
 *       atb/no-unregistered-browser-global-export 消息数为 0。
 * 单号：REQ-20261217-001（SPEC-02） */
test('REQ-20261217-001 SC-02 页面全局实际写入全部落在登记清单内', async function test_SC02_页面全局实际写入全部落在登记清单内() {
  // 配置读取基线：本规则确已接线（登记表见 SC-01，全量扫描以接线为前提）
  assert.ok(config.some(block => block.rules?.['atb/no-unregistered-browser-global-export']?.[0] === 'error'),
    '根配置应以 error 接线页面全局写入检查后再做全量扫描');
  const eslint = new ESLint({ cwd: f_REPO });
  const results = await eslint.lintFiles(['scripts/web/**/*.js', 'scripts/web/**/*.mjs']);
  const offending = results.flatMap(row => row.messages
    .filter(message => message.ruleId === 'atb/no-unregistered-browser-global-export')
    .map(message => `${row.filePath}: ${message.message}`));
  assert.deepEqual(offending, [], `scripts/web 受管源码不应存在未登记的页面全局写入，实际：\n${offending.join('\n')}`);
});

/** 场景：actions 域 ES 模块之间不再经页面全局互调（bridge.mjs 自身的挂载语句是唯一例外）；
 * 同时核对 ATBActions 挂载入口已在登记清单内。
 * 输入：【文件】scripts/web/actions 目录全部 mjs 源码（去注释后的代码行）；根配置登记清单。
 * 预期：bridge.mjs 除 `window.ATBActions =` 挂载语句外，任何 actions/*.mjs 都不出现
 *       window.ATBActions 或 window.pkg_ATBCommands / window.pkg_ATBBuild 消费；
 *       登记清单含 scripts/web/actions/bridge.mjs:ATBActions。
 * 单号：REQ-20261217-001（SPEC-03） */
test('REQ-20261217-001 SC-03 actions 域模块间不经页面全局互调', function test_SC03_actions域模块间不经页面全局互调(t) {
  // 配置读取基线：挂载入口已按文件+属性名登记
  const wiredBlock = config.find(block => block.rules?.['atb/no-unregistered-browser-global-export']);
  assert.ok((wiredBlock?.rules['atb/no-unregistered-browser-global-export'][1]?.entries || [])
    .some(entry => entry.file === 'scripts/web/actions/bridge.mjs' && entry.property === 'ATBActions'),
    '登记清单应包含 scripts/web/actions/bridge.mjs:ATBActions');
  // 输入：actions 目录全部 mjs 源码（lite-fs 门面读取，mock 排除仓库根透传真实文件）
  liteFs.t_mock({ exclude: [f_REPO] });
  t.after(() => { liteFs.t_unmock(); });
  const dir = path.join(f_REPO, 'scripts/web/actions');
  const violations = [];
  for (const name of liteFs.readdirSync(dir).filter(file => file.endsWith('.mjs'))) {
    liteFs.readFileSync(path.join(dir, name), 'utf8').split('\n').forEach((line, index) => {
      const code = line.replace(/\/\/.*$/, '');
      if (/window\.ATBActions|window\.pkg_ATB(Commands|Build)/.test(code)) {
        const isMountStatement = name === 'bridge.mjs' && /^\s*window\.ATBActions\s*=/.test(code);
        if (!isMountStatement) violations.push(`scripts/web/actions/${name}:${index + 1} ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(violations, [], `actions 域模块间应改用具名导入、不经页面全局互调（bridge.mjs 挂载语句除外），实际：\n${violations.join('\n')}`);
});

/** 场景：以虚拟探针证明未登记调试全局被拒绝、登记入口在登记文件内放行。
 * 输入：【探针 1】filePath 落在 scripts/web 下的未登记写入 `window.__reqProbeDebugFlag = 1`；
 *       【探针 2】登记文件 scripts/web/diff-view.js 路径上的登记属性写入 `window.ATBDiffView = {}`；
 *       真实生效 ESLint 配置；根配置接线块。
 * 预期：探针 1 恰好报一条 atb/no-unregistered-browser-global-export 错误；探针 2 该规则消息数为 0。
 * 单号：REQ-20261217-001（SPEC-05） */
test('REQ-20261217-001 SC-05 未登记调试全局被拒绝且登记入口放行', async function test_SC05_未登记调试全局被拒绝且登记入口放行() {
  // 配置读取基线：本规则以 error 接线（探针的预期诊断来自真实生效配置）
  assert.ok(config.some(block => block.rules?.['atb/no-unregistered-browser-global-export']?.[0] === 'error'),
    '根配置应以 error 接线页面全局写入检查，探针诊断才有依据');
  const eslint = new ESLint({ cwd: f_REPO });
  const probe = await eslint.lintText('window.__reqProbeDebugFlag = 1;\n', { filePath: path.join(f_REPO, 'scripts/web/global-write-probe.js') });
  // flat ESLint API 的 lintText 返回结果数组（与上方 SC-1.1 同口径取 results[0]）。
  const probeMessages = probe[0].messages.filter(message => message.ruleId === 'atb/no-unregistered-browser-global-export');
  assert.equal(probeMessages.length, 1, `scripts/web 下未登记调试全局写入应被拒绝恰好一次，实际：${JSON.stringify(probe[0].messages.map(message => `${message.ruleId}: ${message.message}`))}`);
  const allowed = await eslint.lintText('window.ATBDiffView = {};\n', { filePath: path.join(f_REPO, 'scripts/web/diff-view.js') });
  const allowedMessages = allowed[0].messages.filter(message => message.ruleId === 'atb/no-unregistered-browser-global-export');
  assert.deepEqual(allowedMessages, [], '登记入口 scripts/web/diff-view.js:ATBDiffView 在登记文件内应放行');
});
// ---------- REQ-20261215-007：测试注释四要素逐项检查开启与存量整改（依赖升级后已开启） ----------
// atb-eslint-plugin 已在插件仓库合入四要素逐项检查（插件 REQ-20261215-005，2026-12-21 合入 dev）：
// no-missing-test-comment 对每个测试用例的紧邻注释逐项核对「场景：」「输入：」「预期：」，接线
// 选项随升级新增 referencesDir。本仓依赖升级到 1.4.0（REQ-20261226-006）即开启检查（SPEC-03）；
// 升级前依赖锁在不含该检查的 1.3.0，当时 SC-01 / SC-02 探针零诊断 → 红灯，升级合入后转绿。
// SC-03 按同语义镜像扫描受影响文件清单，存量整改（REQ-20261215-007，已合入 dev）后零缺项。
// 基线数据（2026-12-22：522 个测试文件 2498 例，四要素缺项并集 860 例 / 194 文件）见条目 test-cases.md。

// 私有：SC-01 / SC-02 探针的 lint 薄封装——经 ESLint 官方入口按仓库真实配置检查（与 npm run lint
// 同一引擎、同一配置）。探针是字符串夹具（lint 输入数据），不落盘、不在本文件真实执行。
async function f_lintFourElementFixture(source) {
  const eslint = new ESLint({ cwd: f_REPO });
  return (await eslint.lintText(source, { filePath: path.join(f_REPO, 'scripts/tests/config/four-element-comment-fixture.test.mjs') }))[0];
}

// 私有：四要素扫描镜像规则——语义对齐插件 no-missing-test-comment 的逐项检查（语句级紧邻注释、
// 注释文本去 * 后包含标记即视为具备），另按 SPEC-01 核对「单号：」标签；只统计 node:test 的
// test / it 注册（经导入绑定确认，不认未导入的同名调用，与本仓用例形态一致）。诊断消息为
// 「行号: 缺「…」」，供 SC-03 汇总成可定位的缺项清单。
const f_ELEMENT_MARKS = ['场景：', '输入：', '预期：'];
const f_fourElementScanRule = {
  meta: { schema: [] },
  create(context) {
    const cases = [], imported = new Set(), misses = [];
    return {
      ImportDeclaration(node) {
        if (node.source.value !== 'node:test') return;
        for (const specifier of node.specifiers) {
          if (specifier.type === 'ImportSpecifier') imported.add(specifier.imported.name);
          if (specifier.type === 'ImportDefaultSpecifier') imported.add('test');
        }
      },
      CallExpression(node) {
        const callee = node.callee;
        const name = callee.type === 'Identifier' ? callee.name : callee.type === 'MemberExpression' && callee.property.type === 'Identifier' ? callee.property.name : null;
        if (!['test', 'it'].includes(name)) return;
        const callback = [...node.arguments].reverse().find(argument => argument.type === 'ArrowFunctionExpression' || argument.type === 'FunctionExpression');
        if (!callback) return;
        if (callee.type === 'Identifier' && !imported.has(callee.name)) return;
        cases.push(node);
      },
      'Program:exit'() {
        for (const node of cases) {
          let statement = node;
          while (statement.parent && !['Program', 'BlockStatement'].includes(statement.parent.type)) statement = statement.parent;
          const comment = context.sourceCode.getCommentsBefore(statement).at(-1);
          const present = comment && comment.loc.end.line >= statement.loc.start.line - 1 && comment.value.replace(/\*/g, '').trim();
          const text = present ? comment.value.replace(/\*/g, '') : '';
          const missing = f_ELEMENT_MARKS.filter(mark => !text.includes(mark));
          if (!text.includes('单号：')) missing.push('单号：');
          if (missing.length) misses.push({ line: node.loc.start.line, missing });
        }
        for (const miss of misses) context.report({ node: context.sourceCode.ast, message: `${miss.line}: 缺「${miss.missing.join('」「')}」` });
      },
    };
  },
};

// 私有：SC-03 的受影响文件清单——2026-12-22 镜像扫描基线中四要素缺项（含「单号：」标签缺失）
// 所在的测试文件，目录序排列。实施时以升级后规则的真实输出为准（SPEC-04）：规则多报的文件随
// 整改并入本清单，清单内全部整改完成后本组断言转绿。
const f_AFFECTED_FILES = [
  'scripts/tests/bin/agent/hooks.test.mjs',
  'scripts/tests/bin/agent/protected-paths-closeout-req-20261220-004.test.mjs',
  'scripts/tests/bin/agent/report-closeout.test.mjs',
  'scripts/tests/bin/agent/worktree-lifecycle-req-20261125-005.test.mjs',
  'scripts/tests/bin/commands/arch-api-manifest-req-20261221-005.test.mjs',
  'scripts/tests/bin/commands/cli-bin-bug-20261127-001.test.mjs',
  'scripts/tests/bin/commands/cli-bin-req-20261116-001.test.mjs',
  'scripts/tests/bin/commands/plugin-publish-req-20261126-001.test.mjs',
  'scripts/tests/bin/commands/stack-gate-retire-req-20261221-005.test.mjs',
  'scripts/tests/bin/commands/stack-support-guide-arch-req-20261221-005.test.mjs',
  'scripts/tests/bin/loop/dev-loop-prompt-parallel-fill-req-20261216-011.test.mjs',
  'scripts/tests/bin/loop/lint-hint-stack-req-20261218-008.test.mjs',
  'scripts/tests/bin/loop/refine-concurrency-req-20261216-003.test.mjs',
  'scripts/tests/bin/loop/stack-aware-prompts-req-20261216-008.test.mjs',
  'scripts/tests/bin/tasks/autoplan-doc-commit-bug-20261129-004.test.mjs',
  'scripts/tests/bin/tasks/build-consistency-bug-20261218-013.test.mjs',
  'scripts/tests/bin/tasks/build-consistency-port-probe-req-20261222-005.test.mjs',
  'scripts/tests/bin/tasks/confirm-cancel-return-planned-bug-20261128-006.test.mjs',
  'scripts/tests/bin/tasks/dep-debug-batch-apply-bug-20261217-022.test.mjs',
  'scripts/tests/bin/tasks/dep-debug-cli-req-20261216-004.test.mjs',
  'scripts/tests/bin/tasks/dep-debug-disk-truth-bug-20261217-027.test.mjs',
  'scripts/tests/bin/tasks/dep-debug-off-link-bug-20261217-020.test.mjs',
  'scripts/tests/bin/tasks/deps-consistency-bug-20261215-004.test.mjs',
  'scripts/tests/bin/tasks/deps-consistency-link-bug-20261217-025.test.mjs',
  'scripts/tests/bin/tasks/dev-concurrency-setting-req-20261216-003.test.mjs',
  'scripts/tests/bin/tasks/dev-loop-concurrency-req-20261212-001.test.mjs',
  'scripts/tests/bin/tasks/dev-loop-failed-run-exit-bug-20261216-004.test.mjs',
  'scripts/tests/bin/tasks/dev-loop-fulltest-autocommit-bug-20261217-015.test.mjs',
  'scripts/tests/bin/tasks/dev-loop-fulltest-bug-20261212-010.test.mjs',
  'scripts/tests/bin/tasks/dev-loop-fulltest-pretest-fail-bug-20261217-013.test.mjs',
  'scripts/tests/bin/tasks/dev-loop-fulltest-pretest-norun-bug-20261218-012.test.mjs',
  'scripts/tests/bin/tasks/dev-loop-rerun-pass-bug-req-20261215-001.test.mjs',
  'scripts/tests/bin/tasks/js-loader-closeout-bug-20261218-011.test.mjs',
  'scripts/tests/bin/tasks/manifest-language-req-20261218-014.test.mjs',
  'scripts/tests/bin/tasks/mergeback-depdebug-restore-bug-20261218-005.test.mjs',
  'scripts/tests/bin/tasks/mergeback-env-atbdir-async-bug-20261217-026.test.mjs',
  'scripts/tests/bin/tasks/mergeback-env-atbdir-bug-20261217-026.test.mjs',
  'scripts/tests/bin/tasks/mergeback-rerun-failed-bug-20261217-014.test.mjs',
  'scripts/tests/bin/tasks/refine-autocommit-bug-20261125-001.test.mjs',
  'scripts/tests/bin/tasks/refine-mjs-redlight-bug-20261221009.test.mjs',
  'scripts/tests/bin/tasks/refine-nored-mapping-bug-20261221009.test.mjs',
  'scripts/tests/bin/tasks/refine-stack-gate-bug-20261220001.test.mjs',
  'scripts/tests/bin/tasks/refine-stack-mismatch-bug-2026121717.test.mjs',
  'scripts/tests/bin/tasks/serve-single-instance-req-20261222-006.test.mjs',
  'scripts/tests/bin/tasks/status-accepted-return-analysis-req-20261204-005.test.mjs',
  'scripts/tests/bin/tasks/status-accepted-return-worktree-req-20261204-005.test.mjs',
  'scripts/tests/bin/tasks/swift-filter-bug-20261215-015.test.mjs',
  'scripts/tests/bin/tasks/swift-manifest-bug-20261215-017.test.mjs',
  'scripts/tests/bin/tasks/swift-mode-routing-req-20261216-012.test.mjs',
  'scripts/tests/bin/tasks/swift-stack-req-20261215-002.test.mjs',
  'scripts/tests/bin/tasks/swift-suite-filter-bug-20261221-011.test.mjs',
  'scripts/tests/bin/tasks/ts-closeout-req-20261216-009.test.mjs',
  'scripts/tests/config/eslint.config.test.mjs',
  'scripts/tests/config/package.test.mjs',
  'scripts/tests/ui/batch/batch-commit-retire.test.mjs',
  'scripts/tests/ui/build/branch-browse-removal-req-20261220-008.test.mjs',
  'scripts/tests/ui/build/build-new-version-usable-bug-20261216-016.test.mjs',
  'scripts/tests/ui/build/build-published-lock-bug-20261216-020.test.mjs',
  'scripts/tests/ui/build/build-service-contract.test.mjs',
  'scripts/tests/ui/build/changelog-lang-req-20261218-015.test.mjs',
  'scripts/tests/ui/build/changelog-md-render-req-20261216-014.test.mjs',
  'scripts/tests/ui/build/release-auto-refresh-bug-20261219-003.test.mjs',
  'scripts/tests/ui/build/release-autodone-scope-bug-20261218-020.test.mjs',
  'scripts/tests/ui/build/release-check-auto-accept-req-20261218-013.test.mjs',
  'scripts/tests/ui/build/release-check-diff-coverage-bug-20261220-015.test.mjs',
  'scripts/tests/ui/build/release-devtest-debug-restore-bug-20261218-016.test.mjs',
  'scripts/tests/ui/build/release-diff-config-scope-bug-20261217-024.test.mjs',
  'scripts/tests/ui/build/release-diff-layout-req-20261216-016.test.mjs',
  'scripts/tests/ui/build/release-diff-prompt-declares-bug-20261221-001.test.mjs',
  'scripts/tests/ui/build/release-diff-prompt-req-20261216-017.test.mjs',
  'scripts/tests/ui/build/release-diff-prompt-ui-req-20261216-017.test.mjs',
  'scripts/tests/ui/build/release-diff-released-bug-20261218-021.test.mjs',
  'scripts/tests/ui/build/release-diff-req-20261215-004.test.mjs',
  'scripts/tests/ui/build/release-info-tabs-req-20261215-004.test.mjs',
  'scripts/tests/ui/build/release-items-detail-req-20261216-015.test.mjs',
  'scripts/tests/ui/build/release-main-pack-install-bug-20261219-014.test.mjs',
  'scripts/tests/ui/build/release-merge-conflict-bug-20261221-002.test.mjs',
  'scripts/tests/ui/build/release-pack-prepack-noise-bug-20261219-012.test.mjs',
  'scripts/tests/ui/build/release-plan-create-req-20261215-004.test.mjs',
  'scripts/tests/ui/build/release-remote-links-req-20261214-013.test.mjs',
  'scripts/tests/ui/build/release-run-steps-req-20261215-004.test.mjs',
  'scripts/tests/ui/build/release-stability-blocking-bug-20261219-009.test.mjs',
  'scripts/tests/ui/build/release-stability-published-bug-20261218-014.test.mjs',
  'scripts/tests/ui/build/release-stack-support-req-20261218-007.test.mjs',
  'scripts/tests/ui/build/scheduled-release-auto-create-req-20261210-013.test.mjs',
  'scripts/tests/ui/build/scheduled-release-skip-req-20261210-013.test.mjs',
  'scripts/tests/ui/build/swift-release-maintest-req-20261216-012.test.mjs',
  'scripts/tests/ui/commands/command-pack-removed-bug-20261201-003.test.mjs',
  'scripts/tests/ui/commands/commands.test.mjs',
  'scripts/tests/ui/i18n/i18n-wiring.test.mjs',
  'scripts/tests/ui/project/project.test.mjs',
  'scripts/tests/ui/requirements/case-run-swift-bug-20261215-018.test.mjs',
  'scripts/tests/ui/requirements/code-changes-config-scope-bug-20261217-024.test.mjs',
  'scripts/tests/ui/requirements/coverage-copy-align-bug-20261127-003.test.mjs',
  'scripts/tests/ui/requirements/create-trace.test.mjs',
  'scripts/tests/ui/requirements/detail-commit-req-20261130-005.test.mjs',
  'scripts/tests/ui/requirements/drawer-accepted-return-req-20261204-005.test.mjs',
  'scripts/tests/ui/requirements/drawer-tabs-row.test.mjs',
  'scripts/tests/ui/requirements/js-loader-case-run-bug-20261218-011.test.mjs',
  'scripts/tests/ui/requirements/late-doc-demo-tab-bug-20261208-006.test.mjs',
  'scripts/tests/ui/requirements/report-summary-ok-marks-req-20261211-008.test.mjs',
  'scripts/tests/ui/requirements/req-detail-testcase.test.mjs',
  'scripts/tests/ui/requirements/req-row-actions.test.mjs',
  'scripts/tests/ui/requirements/req-ui-demo-ai-blockers.test.mjs',
  'scripts/tests/ui/requirements/req-ui-demo-embed-routes.test.mjs',
  'scripts/tests/ui/requirements/req-ui-demo-embed-tab.test.mjs',
  'scripts/tests/ui/requirements/req-ui-demo.test.mjs',
  'scripts/tests/ui/requirements/requirements-associations.test.mjs',
  'scripts/tests/ui/requirements/requirements-batch.test.mjs',
  'scripts/tests/ui/requirements/requirements-create.test.mjs',
  'scripts/tests/ui/requirements/requirements-detail.test.mjs',
  'scripts/tests/ui/requirements/requirements-edit.test.mjs',
  'scripts/tests/ui/requirements/requirements-holds.test.mjs',
  'scripts/tests/ui/requirements/requirements-lifecycle.test.mjs',
  'scripts/tests/ui/requirements/requirements-list.test.mjs',
  'scripts/tests/ui/requirements/requirements-races.test.mjs',
  'scripts/tests/ui/requirements/requirements-resilience.test.mjs',
  'scripts/tests/ui/requirements/requirements-rich.test.mjs',
  'scripts/tests/ui/requirements/requirements-tasks.test.mjs',
  'scripts/tests/ui/requirements/requirements-transitions.test.mjs',
  'scripts/tests/ui/requirements/search-panel-req-20261207-002.test.mjs',
  'scripts/tests/ui/requirements/stack-coverage-req-20261218-006.test.mjs',
  'scripts/tests/ui/requirements/swift-review-coverage-bug-20261215-019.test.mjs',
  'scripts/tests/ui/requirements/swift-run-coverage-req-20261216-012.test.mjs',
  'scripts/tests/ui/requirements/swift-suite-case-run-bug-20261221-011.test.mjs',
  'scripts/tests/ui/requirements/test-change-details-req-20261125-002.test.mjs',
  'scripts/tests/ui/requirements/ts-cases-req-20261216-009.test.mjs',
  'scripts/tests/ui/requirements/wt-ui-demo-embed-routes-bug-20261126-007.test.mjs',
  'scripts/tests/ui/setting/concurrency-settings-req-20261216-003.test.mjs',
  'scripts/tests/ui/setting/dep-debug-batch-apply-bug-20261217-022.test.mjs',
  'scripts/tests/ui/setting/dep-debug-disk-truth-bug-20261217-027.test.mjs',
  'scripts/tests/ui/setting/dep-debug-off-link-bug-20261217-020.test.mjs',
  'scripts/tests/ui/setting/dep-debug-settings-req-20261216-004.test.mjs',
  'scripts/tests/ui/setting/i18n-toast.test.mjs',
  'scripts/tests/ui/setting/scheduled-release-req-20261210-013.test.mjs',
  'scripts/tests/ui/setting/settings.test.mjs',
  'scripts/tests/ui/site/disabled-controls.test.mjs',
  'scripts/tests/ui/site/layout-req-20261124-001.test.mjs',
  'scripts/tests/ui/site/search-icon-bug-20261128-009.test.mjs',
  'scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs',
  'scripts/tests/ui/site/site-i18n.test.mjs',
  'scripts/tests/ui/site/site-layout.test.mjs',
  'scripts/tests/ui/site/site-nav.test.mjs',
  'scripts/tests/ui/site/site-poll-badge.test.mjs',
  'scripts/tests/ui/tasks/board-commit-scan-budget-bug-20261220-019.test.mjs',
  'scripts/tests/ui/tasks/browser-timer.test.mjs',
  'scripts/tests/ui/tasks/build-consistency-health-bug-20261218-013.test.mjs',
  'scripts/tests/ui/tasks/busy-round-copy-prompt-bug-20261206-002.test.mjs',
  'scripts/tests/ui/tasks/confirm-cancel-entry-bug-20261128-006.test.mjs',
  'scripts/tests/ui/tasks/confirm-close-on-plan-bug-20261128-004.test.mjs',
  'scripts/tests/ui/tasks/confirm-scoped-tests-req-20261110-002.test.mjs',
  'scripts/tests/ui/tasks/confirm-supplement-ledger-bug-20261127-004.test.mjs',
  'scripts/tests/ui/tasks/confirm-task-progress-i18n-bug-20261124-003.test.mjs',
  'scripts/tests/ui/tasks/confirms-legacy-cache-bug-20261207-005.test.mjs',
  'scripts/tests/ui/tasks/confirms.test.mjs',
  'scripts/tests/ui/tasks/cron-auto-bug-dedup-bug-20261214-005.test.mjs',
  'scripts/tests/ui/tasks/cron-auto-bug-return-req-20261207-001.test.mjs',
  'scripts/tests/ui/tasks/cron-coverage-duration-req-20261203-003.test.mjs',
  'scripts/tests/ui/tasks/cron-coverage-qa-req-20261203-003.test.mjs',
  'scripts/tests/ui/tasks/cron-duration-qa-branches-bug-20261204-007.test.mjs',
  'scripts/tests/ui/tasks/cron-duration-whole-round-bug-20261204-007.test.mjs',
  'scripts/tests/ui/tasks/cron-line-baseline-req-20261213-006.test.mjs',
  'scripts/tests/ui/tasks/cron-line-collect-req-20261213-006.test.mjs',
  'scripts/tests/ui/tasks/cron-rerun-pass-bug-req-20261215-001.test.mjs',
  'scripts/tests/ui/tasks/cron-run-failure-req-20261030-001.test.mjs',
  'scripts/tests/ui/tasks/cron-run-now-req-20261130-004.test.mjs',
  'scripts/tests/ui/tasks/cron-run-trigger-req-20261030-001.test.mjs',
  'scripts/tests/ui/tasks/cron-tasks-ui-req-20261030-001.test.mjs',
  'scripts/tests/ui/tasks/cron-truncated-output-bug-20261201-003.test.mjs',
  'scripts/tests/ui/tasks/force-closeout-req-20261206-001.test.mjs',
  'scripts/tests/ui/tasks/loop-panel-req-20261201-012.test.mjs',
  'scripts/tests/ui/tasks/manifest-language-cron-req-20261218-014.test.mjs',
  'scripts/tests/ui/tasks/manifest-language-downstream-req-20261218-014.test.mjs',
  'scripts/tests/ui/tasks/manifest-language-settings-req-20261218-014.test.mjs',
  'scripts/tests/ui/tasks/refine-concurrency-display-req-20261216-003.test.mjs',
  'scripts/tests/ui/tasks/refine-next-continuation-bug-20261129-005.test.mjs',
  'scripts/tests/ui/tasks/refine-panel.test.mjs',
  'scripts/tests/ui/tasks/refine-prompt-autoplan-dedupe-req-20261216-011.test.mjs',
  'scripts/tests/ui/tasks/scheduled-release-remind-req-20261210-013.test.mjs',
  'scripts/tests/ui/tasks/swift-confirm-reverify-req-20261216-012.test.mjs',
  'scripts/tests/ui/tasks/swift-scheduled-run-req-20261216-012.test.mjs',
  'scripts/tests/ui/tasks/tasks-rail-layout-req-20261212-002.test.mjs',
  'scripts/tests/ui/tasks/tasks.test.mjs',
  'scripts/tests/ui/tasks/test-runner-selection-req-20261203-001.test.mjs',
  'scripts/tests/ui/tasks/test-runner-settings-req-20261218-001.test.mjs',
  'scripts/tests/ui/tasks/verify-async.test.mjs',
  'scripts/tests/ui/tasks/verify-test-progress-req20261101-001.test.mjs',
  'scripts/tests/bin/loop/xcodeproj-litenvi-bug-20261222-010.test.mjs',
  'scripts/tests/bin/tasks/lintest-range-req-20261222-003.test.mjs',
  'scripts/tests/bin/tasks/swift-display-name-async-bug-20261222-012.test.mjs',
  'scripts/tests/bin/tasks/swift-display-name-file-bug-20261222-012.test.mjs',
  'scripts/tests/bin/tasks/worktree-depdebug-align-bug-20261222-016.test.mjs',
  'scripts/tests/ui/requirements/lintest-manual-run-req-20261222-003.test.mjs',
  'scripts/tests/ui/tasks/lintest-confirm-reverify-req-20261222-003.test.mjs',];

/** 场景：SC-01 缺「输入」「预期」标注的用例被四要素检查报错——依赖升级开启检查后（SPEC-03），
 * 方法级注释只有「场景」与「单号」的探针测试文件应得到 error 级 missingElements 且点名缺失项。
 * 输入：探针测试文件（字符串夹具，不落盘、不真实执行），方法级注释只有「场景：」与「单号：」。
 * 预期：缺项探针得到至少一条 atb/no-missing-test-comment 诊断（依赖 1.3.0 时无逐项检查、零诊断
 *       → 红灯；1.4.0 起逐项检查生效——REQ-20261226-006 升级合入后转绿），诊断为 error 级且消息
 *       点名「输入」与「预期」缺项；根配置以 error 接线该规则（配置读取证据）。
 * 单号：REQ-20261215-007 */
test('REQ-20261215-007 SC-01 缺输入预期标注被四要素规则报错', async function test_SC_01_缺输入预期标注被四要素规则报错() {
  // 输入：方法级注释缺「输入」「预期」的探针测试文件
  const row = await f_lintFourElementFixture([
    "import assert from 'node:assert/strict';",
    "import { test } from 'node:test';",
    '/** 场景：规则样例（lint 输入数据，不真实执行）。 单号：REQ-20261215-007 */',
    "test('样例：方法级注释缺输入与预期', function sampleDeficientFourElement() {",
    "  assert.ok(true, '样本断言');",
    '});',
    '',
  ].join('\n'));
  const hits = row.messages.filter(message => message.ruleId === 'atb/no-missing-test-comment');
  // 预期 1：缺项探针得到至少一条诊断（依赖 1.3.0 时规则无逐项检查零诊断；1.4.0 起转绿）
  assert.ok(hits.length >= 1, `缺「输入」「预期」标注的用例应被四要素检查报错（实际诊断：${JSON.stringify(row.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`))}）`);
  // 预期 2：error 级且消息点名「输入」与「预期」缺项
  assert.ok(hits.some(message => message.severity === 2 && message.message.includes('输入') && message.message.includes('预期')),
    `诊断应为 error 级并点名「输入」「预期」缺项（实际：${JSON.stringify(hits.map(message => [message.severity, message.message]))}）`);
  // 配置读取证据：根配置真实产出以 error 接线测试注释规则
  assert.equal(config.some(block => block.rules?.['atb/no-missing-test-comment']), true, '根配置应接线测试注释规则（根配置真实读取证据）');
});

/** 场景：SC-02 四要素齐备零诊断且用例体标注不能顶替——齐备探针不被四要素检查误报；方法级
 * 注释缺「输入」「预期」但用例体内写了行注释的探针照报缺项（方法级四要素不可下移到用例体）。
 * 输入：两份探针测试文件（字符串夹具）——齐备探针四要素各占一行；体标注探针方法级注释只有
 *       「场景」与「单号」、用例体内写「// 输入：」与「// 预期 1：」行注释。
 * 预期：齐备探针零 atb/no-missing-test-comment 诊断；体标注探针得到 error 级诊断并点名
 *       「输入」「预期」（依赖 1.3.0 时无逐项检查零诊断 → 红灯，1.4.0 起转绿）；根配置以
 *       error 接线该规则。
 * 单号：REQ-20261215-007 */
test('REQ-20261215-007 SC-02 四要素齐备不报且用例体标注不能顶替', async function test_SC_02_四要素齐备不报且用例体标注不能顶替() {
  // 输入：齐备探针（基线）与体标注探针
  const compliant = [
    "import assert from 'node:assert/strict';",
    "import { test } from 'node:test';",
    '/**',
    ' * 场景：规则样例（lint 输入数据，不真实执行）。',
    ' * 输入：样例无外部输入。',
    ' * 预期：断言通过。',
    ' * 单号：REQ-20261215-007',
    ' */',
    "test('样例：四要素齐备', function sampleCompliantFourElement() {",
    "  assert.ok(true, '样本断言');",
    '});',
    '',
  ].join('\n');
  const bodyOnly = [
    "import assert from 'node:assert/strict';",
    "import { test } from 'node:test';",
    '/** 场景：规则样例（lint 输入数据，不真实执行）。 单号：REQ-20261215-007 */',
    "test('样例：输入预期只写在用例体', function sampleBodyOnlyFourElement() {",
    '  // 输入：样例无外部输入',
    '  // 预期 1：断言通过',
    "  assert.ok(true, '样本断言');",
    '});',
    '',
  ].join('\n');
  // 预期 1（基线）：齐备探针零该规则诊断（不误报）
  const compliantRow = await f_lintFourElementFixture(compliant);
  assert.deepEqual(compliantRow.messages.filter(message => message.ruleId === 'atb/no-missing-test-comment').map(message => `${message.line} ${message.message}`), [],
    `四要素齐备的探针不应被误报（实际诊断：${JSON.stringify(compliantRow.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`))}）`);
  // 预期 2（红灯所在）：体标注探针报 error 级并点名「输入」「预期」——行注释不能顶替方法级四要素
  const bodyRow = await f_lintFourElementFixture(bodyOnly);
  const bodyHits = bodyRow.messages.filter(message => message.ruleId === 'atb/no-missing-test-comment');
  assert.ok(bodyHits.some(message => message.severity === 2 && message.message.includes('输入') && message.message.includes('预期')),
    `用例体行注释不能顶替方法级四要素：应报 error 级并点名「输入」「预期」（实际诊断：${JSON.stringify(bodyRow.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`))}）`);
  // 配置读取证据：根配置真实产出以 error 接线测试注释规则
  assert.equal(config.some(block => block.rules?.['atb/no-missing-test-comment']), true, '根配置应接线测试注释规则（根配置真实读取证据）');
});

/** 场景：SC-03 受影响文件用例注释全部四段式——对登记的受影响文件清单（2026-12-22 镜像基线
 * 194 个文件）逐个按规则同语义镜像扫描，断言每个用例的紧邻注释含「场景：」「输入：」「预期：」
 * 标记与「单号：」标签、解析零致命错误。实施（存量整改）前红灯：清单内 860 例缺项；升级依赖
 * 并整改后转绿。实施时以升级后规则的真实输出为准（SPEC-04），规则多报的文件随整改并入清单。
 * 输入：清单内全部测试文件的方法级注释（lite-fs 门面读取，mock 排除仓库根透传真实文件）；
 *       镜像扫描经 Linter.verify 用真实文件源码逐个检查。
 * 预期：清单内全部用例四要素齐备、零缺项（现状 860 例缺项 → 红灯）；根配置以 error 接线该规则
 *       （检查在位是本断言的前提，配置读取证据）。
 * 单号：REQ-20261215-007 */
test('REQ-20261215-007 SC-03 受影响文件用例注释全部四段式', async function test_SC_03_受影响文件用例注释全部四段式(t) {
  // 输入：受影响文件清单（镜像基线）的文件读取经 litenvi lite-fs 门面（仓库根整域声明 exclude）
  liteFs.t_mock({ exclude: [f_REPO] });
  t.after(() => liteFs.t_unmock());
  const linter = new Linter({ cwd: f_REPO });
  const violations = [];
  for (const rel of f_AFFECTED_FILES) {
    const source = liteFs.readFileSync(path.join(f_REPO, rel), 'utf8');
    const messages = linter.verify(source, {
      files: ['**/*.mjs'],
      languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
      plugins: { scan: { rules: { elements: f_fourElementScanRule } } },
      rules: { 'scan/elements': 'error' },
    }, { filename: path.join(f_REPO, rel) });
    for (const message of messages) violations.push(`${rel}:${message.fatal ? ` 解析失败 ${message.message}` : message.message}`);
  }
  // 预期：清单内全部用例四要素齐备、零缺项（现状缺项 → 红灯；整改后转绿）
  assert.equal(violations.length, 0, `还有 ${violations.length} 个用例缺四要素标注（前 8 条：${violations.slice(0, 8).join('；')}）`);
  // 配置读取证据：根配置真实产出以 error 接线测试注释规则（检查在位是本断言的前提）
  assert.equal(config.some(block => block.rules?.['atb/no-missing-test-comment']), true, '根配置应接线测试注释规则（根配置真实读取证据）');
});

// ---------- BUG-20261225-006：镜像基线清单的陈旧条目守护（本轮新行为，当前红灯） ----------
// REQ-20261221-004 的测试提交 8b662d95e 删除 7 个 release-diff / declare 存量测试文件时，未同步
// 清理上方 f_AFFECTED_FILES，SC-03 对清单逐个 liteFs.readFileSync 遇到第一个缺失文件即以 ENOENT
// 崩溃（用例没有跑到断言就失败，缺项统计也出不来）。本组用例把「清单条目指向的文件必须真实
// 存在」固化为独立断言：清单混入陈旧条目时以断言失败点名全部缺失路径（先清清单再扩清单），
// 清单合规后转绿；今后删除清单内文件时本用例红灯提示，不再由 SC-03 的 ENOENT 崩溃暴露同类问题。

/** 场景：SC-03 的受影响文件清单（镜像基线）只登记真实存在的测试文件——清单混入已删除文件的
 * 路径时，以断言失败点名全部陈旧条目，而不是让 SC-03 在 readFileSync 处以 ENOENT 崩溃。
 * 输入：【文件】f_AFFECTED_FILES 清单条目逐个做仓库根相对路径的存在性检查（lite-fs 默认透传
 *       原生，本用例不装 mock；只查存在性，不读文件内容、不做四要素扫描）。
 * 预期：清单内每个条目在仓库中都真实存在（stale 为空数组）；存在陈旧条目时断言失败，诊断
 *       消息列出全部缺失路径供清理。
 * 单号：BUG-20261225-006 */
test('BUG-20261225-006 受影响文件清单条目全部真实存在', function test_受影响文件清单条目全部真实存在() {
  // 输入：清单条目逐个做真实存在性检查（只读存在性，不触发四要素扫描）
  const stale = f_AFFECTED_FILES.filter((rel) => !liteFs.existsSync(path.join(f_REPO, rel)));
  // 预期 1：清单没有指向已删除文件的陈旧条目（红灯时列出全部缺失路径，供清理清单参照）
  assert.deepEqual(stale, [], `f_AFFECTED_FILES 含 ${stale.length} 条指向不存在文件的陈旧条目，先清理清单再登记新条目（缺失路径：${stale.join('、')}）`);
  // 预期 2（配置读取证据）：根配置真实产出以 error 接线测试注释规则——清单守护的前提是清单
  // 服务的四要素检查仍在位（与 SC-03 的接线断言同口径）
  assert.equal(config.some(block => block.rules?.['atb/no-missing-test-comment']), true, '根配置应接线测试注释规则（根配置真实读取证据）');
});

// ---------- BUG-20261222-011：公共接口清单一致性接线块的形态守护 ----------
// REQ-20261221-005 在根配置追加了 atb-local/stack-api-manifest-consistency 接线块后，本文件
// f_ownAdditionsRemoved() 的移除清单未跟上，工厂等价比较（SC-4.1 / SC-05）多出差异。本单把
// 该块纳入移除清单，并按 REQ-20261218-002 SC-07-02 的同等口径守护新块形态：恰好一个、
// error 级、files 限定 stack-support 目录——保证「除登记块外零自有追加」的约束不放宽。

/** 场景：公共接口清单一致性规则接线块范围正确——恰好一个块、以 error 级接线、files 限定
 * stack-support 目录（沿 REQ-20261218-002 SC-07-02 的形态守护口径）。
 * 输入：【文件】仓库 eslint.config.mjs 产出的配置数组。
 * 预期：该规则接线块恰好一个；规则值为 error；files 全部落在 scripts/lib/stack-support/ 下。
 * 单号：BUG-20261222-011（形态守护用例，登记归属本单；口径沿 REQ-20261218-002 SC-07-02） */
test('BUG-20261222-011 公共接口清单一致性接线块范围守护', function test_公共接口清单一致性接线块范围守护() {
  // 输入：根配置产出的接线块
  const blocks = config.filter(block => block.rules?.['atb-local/stack-api-manifest-consistency']);
  // 预期 1：恰好一个接线块
  assert.equal(blocks.length, 1, '根配置应恰好有一个块接线公共接口清单一致性规则');
  const block = blocks[0];
  // 预期 2：规则以 error 级接线
  assert.equal(block.rules['atb-local/stack-api-manifest-consistency'], 'error', '公共接口清单一致性规则应以 error 级接线');
  // 预期 3：files 限定 stack-support 目录
  assert.ok(Array.isArray(block.files) && block.files.length > 0
    && block.files.every(file => file.startsWith('scripts/lib/stack-support/')),
  '接线块 files 应全部限定在 scripts/lib/stack-support/ 下');
});

// ---------- BUG-20261222-002：REQ-20261221-005 接线块未同步自有追加比较口径（本轮新行为，当前红灯） ----------
// REQ-20261221-005 在根配置新增 atb-local/stack-api-manifest-consistency 接线块（SPEC-02/03 既定
// 设计），但既有两条工厂比较守护（上方 SC-4.1 与 REQ-20261210-001 SC-05）共用的
// f_ownAdditionsRemoved 豁免集合未同步纳入该块，全量测试红 2 条（见条目 README）。
// 本组用例以「函数剥离投影」守护同一比较口径：直接对配置块做深度比较时，失败断言的
// actual/expected 携带插件工厂的规则 create 函数引用，经 node --test 子进程序列化后失败码会退化成
// ERR_TEST_FAILURE（本仓 Node v22.12.0 实测，dev 全量日志同形），不满足红灯核验的 ERR_ASSERTION
// 口径；投影把函数替换为占位串，断言失败回到真实 AssertionError。

// 私有：递归把值里的函数引用替换为占位串，得到可结构化克隆的投影（红灯期断言可序列化）。
function f_jsonSafeProjection(value) {
  if (typeof value === 'function') return '[function]';
  if (Array.isArray(value)) return value.map(f_jsonSafeProjection);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, f_jsonSafeProjection(item)]));
  }
  return value;
}

/** 场景：BUG-20261222-002 SC-01 现状红灯——自有追加豁免集合未涵盖清单一致性接线块（EXPECT-01）。
 * 输入：f_ownAdditionsRemoved() 的产出（仅移除既有四类自有追加）与同选项插件工厂产出，双方经
 *       f_jsonSafeProjection 投影（函数 → 占位串）后比较。
 * 预期：移除既有四类自有追加（内部库边界、bin 关规则、逐文件 globals、本地栈识别边界）后，其余
 *       配置与工厂产出一致。当前 f_ownAdditionsRemoved 未豁免 REQ-20261221-005 落地的
 *       atb-local/stack-api-manifest-consistency 接线块，投影比较有差异块，断言红（ERR_ASSERTION）；
 *       开发把该块纳入豁免集合后，本用例与 SC-4.1、REQ-20261210-001 SC-05 一同转绿。
 * 单号：BUG-20261222-002 */
test('BUG-20261222-002 SC-01 清单一致性接线块未纳入自有追加豁免（现状红灯）', function testBug20261222002SC01清单一致性接线块未纳入自有追加豁免() {
  // 输入：既有比较口径产出与同选项工厂产出的投影
  const rest = f_jsonSafeProjection(f_ownAdditionsRemoved());
  const factoryOutput = f_jsonSafeProjection(createFactoryConfig({ ...f_FACTORY_OPTIONS }));
  // 预期 1：投影后深度一致（当前多出清单一致性接线块，红灯）
  assert.deepEqual(rest, factoryOutput, '移除既有四类自有追加后（函数剥离投影）应与工厂产出完全一致；当前 REQ-20261221-005 的清单一致性接线块未纳入豁免集合');
});

// REQ-20261226-006 升级依赖到 1.4.0 后的清单版本范围政策守护：atb-eslint-plugin 1.4.0 起工厂
// 在清单块以 error 接线第三方规则 package-json/restrict-dependency-ranges（pin）——registry
// 来源依赖写 ^ / ~ 浮动范围即报错（精确版本与本地 file:/link: 来源照常放行），dist-tag 仍由
// atb/no-loose-dependency-specs 报告。1.3.0 无此接线：本用例在依赖升级合入前红灯，合入后转绿。

/** 场景：清单浮动版本范围被生效配置拦截（REQ-20261226-006 SPEC-06）——依赖升级 1.4.0 后
 * 工厂默认在清单块以 error 接线 package-json/restrict-dependency-ranges（pin）。
 * 输入：【文件】仓库 eslint.config.mjs 的真实生效配置；浮动范围（^1.3.0）与精确版本（1.3.0）
 *       两份清单探针（字符串夹具，不落盘，经真实引擎按仓库配置检查）。
 * 预期：生效配置以 error 接线该规则；浮动范围探针得到 restrict-dependency-ranges 诊断；
 *       精确版本探针零该规则诊断（精确写法不受拦）。
 * 单号：REQ-20261226-006
 */
test('SC-06 清单浮动版本范围被生效配置拦截', async function testFloatingDependencyRangeRejectedByEffectiveConfig() {
  // 配置读取证据：仓库真实生效配置以 error 接线清单范围政策规则
  assert.ok(config.some(block => block.rules?.['package-json/restrict-dependency-ranges']?.[0] === 'error'),
    '生效配置应以 error 接线 package-json/restrict-dependency-ranges（atb-eslint-plugin 1.4.0 工厂默认接线，REQ-20261226-006 SPEC-06）');
  // 输入：浮动范围与精确版本两份清单探针（真实引擎按仓库配置检查）
  const eslint = new ESLint({ cwd: f_REPO });
  const probePath = path.join(f_REPO, 'package.json');
  const floating = `${JSON.stringify({ name: 'range-probe', version: '1.0.0', dependencies: { 'sample-pkg': '^1.3.0' } }, null, 2)}\n`;
  const floatingRow = (await eslint.lintText(floating, { filePath: probePath }))[0];
  const floatingHits = floatingRow.messages.filter(message => message.ruleId === 'package-json/restrict-dependency-ranges');
  // 预期 1：浮动范围 ^1.3.0 被拦下至少一次
  assert.ok(floatingHits.length >= 1, `清单写 ^ 浮动范围应被 restrict-dependency-ranges 拦下（实际诊断：${JSON.stringify(floatingRow.messages.map(message => `${message.ruleId}:${message.message}`))}）`);
  const exact = `${JSON.stringify({ name: 'range-probe', version: '1.0.0', dependencies: { 'sample-pkg': '1.3.0' } }, null, 2)}\n`;
  const exactRow = (await eslint.lintText(exact, { filePath: probePath }))[0];
  const exactHits = exactRow.messages.filter(message => message.ruleId === 'package-json/restrict-dependency-ranges');
  // 预期 2：精确版本基线零该规则诊断（放行精确写法）
  assert.deepEqual(exactHits, [], `精确版本写法不应被 restrict-dependency-ranges 拦下（实际诊断：${JSON.stringify(exactHits.map(message => message.message))}）`);
});
