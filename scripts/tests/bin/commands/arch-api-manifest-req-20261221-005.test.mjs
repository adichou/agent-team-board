// REQ-20261221-005 的用例（bin/commands 分区）：arch/ 公共接口清单（SPEC-01）与一致性 lint 规则
// （SPEC-02，含 SPEC-03 并入的版本号与扩展名检查）。
// 分区依据：沿 stack-support-doc-req-20261216-002 的先例放 bin 分区——经模拟 npm pack 取 bin 入口
// 证据；清单与源码原文从仓库工作区读（lite-fs 门面 exclude 仓库根透传真实盘）；lint 探针经 ESLint
// 官方入口按本仓真实配置检查（lint 结果来自真实检查，不伪造）。探针文本是本单真实源码的最小改动
//（真实形状），不落盘、不在本文件真实执行；不修改任何业务文件。测试不 import 生产 i_ 导出——
// 门面导出与栈对象装配一律 espree 静态提取。
// 红绿基线（分析轮）：SC-01 ～ SC-10 为本单红灯（清单文件与一致性规则尚不存在），随本单合回转绿；
// 护栏用例（完好仓库零诊断）不登记红灯。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parse as f_espreeParse } from 'espree';
import { ESLint } from 'eslint';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';
import config from '../../../../eslint.config.mjs';

const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const f_MANIFEST_REL = 'arch/stack-public-api.json';
const f_ROUTER_REL = 'scripts/lib/stack-support/lang-router.mjs';
const f_STACK_DIR_REL = 'scripts/lib/stack-support';
const f_RULE = 'atb-local/stack-api-manifest-consistency';
// 现行启动门禁必选方法表的现状快照（scripts/atb.mjs 的 f_REQUIRED_STACK_METHODS）：
// SPEC-03 把「必选」信息从这张表搬进清单，本组断言锁定搬移不多不少。
const f_REQUIRED = {
  'lintest-info': ['testOne', 'testFile', 'testAll', 'lintestAll', 'lintestAllWithCoverage', 'parseResults'],
  'package-info': ['getName', 'getVersion', 'getDependencies', 'setVersion', 'getLitenviDependency', 'getLintDependency', 'getLintConfigFile'],
  'release-info': ['pack', 'target'],
  'code-parser': ['locate', 'listMethods', 'extensions'],
};

// 私有：装配测试世界并生成包快照（bin 入口证据 + lite 门面 mock）；只做装配，断言留在各用例。
function f_pack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  return i_packAtbSnapshot();
}

// 私有：读仓库工作区文件原文；缺失返回 null（缺失与坏 JSON 由用例分别断言，不用异常充当红灯）。
// 经 liteFs 门面读取：i_resetHookWorld 的虚拟文件系统把仓库根列在 exclude，仓库内路径落到真实盘。
function f_read(rel) {
  try {
    return liteFs.readFileSync(`${f_ROOT}${rel}`, 'utf8');
  } catch {
    return null;
  }
}

// 私有：解析清单 JSON；文件缺失或 JSON 坏都返回 null。
function f_manifest() {
  const text = f_read(f_MANIFEST_REL);
  if (text == null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// 私有：AST 通用子节点枚举（跳过 ESLint 风格的父引用与位置元数据）。
function f_children(node) {
  return Object.entries(node).flatMap(([key, value]) => ['parent', 'loc', 'range', 'tokens', 'comments'].includes(key) ? [] : Array.isArray(value) ? value.filter(item => item?.type) : value?.type ? [value] : []);
}

// 私有：lang-router.mjs 的具名导出清单（espree 静态解析真实源码提取，排序返回）。
function f_facadeExports() {
  const ast = f_espreeParse(f_read(f_ROUTER_REL), { ecmaVersion: 'latest', sourceType: 'module' });
  const names = [];
  for (const node of ast.body) {
    if (node.type === 'ExportNamedDeclaration' && node.declaration?.id?.name) names.push(node.declaration.id.name);
  }
  return names.sort();
}

// 私有：栈目录下实际语言目录清单（从真实目录推导，不另行硬编码）；目录缺失返回空表。
function f_languages() {
  try {
    return liteFs.readdirSync(`${f_ROOT}${f_STACK_DIR_REL}`)
      .filter(name => liteFs.statSync(`${f_ROOT}${f_STACK_DIR_REL}/${name}`).isDirectory()).sort();
  } catch {
    return [];
  }
}

// 私有：某语言目录下实际分组清单（契约文件名去掉 .mjs）；目录缺失返回空表。
function f_groupsOf(language) {
  try {
    return liteFs.readdirSync(`${f_ROOT}${f_STACK_DIR_REL}/${language}`)
      .filter(name => name.endsWith('.mjs')).map(name => name.slice(0, -'.mjs'.length)).sort();
  } catch {
    return [];
  }
}

// 私有：从 i_stackOf 的 switch 静态提取每语言每分组装配的方法名（version 常量不是方法，剔除）。
// 返回 { 语言: { 分组: [方法名…] } }；找不到 i_stackOf 时抛错（源码结构突变应当场暴露）。
function f_assemblyOf() {
  const ast = f_espreeParse(f_read(f_ROUTER_REL), { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const f_find = (node) => {
    if (found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === 'i_stackOf') {
      found = node;
      return;
    }
    for (const child of f_children(node)) f_find(child);
  };
  for (const node of ast.body) f_find(node);
  if (!found) throw new Error('lang-router.mjs 里找不到 i_stackOf 函数声明');
  const switchNode = found.body.body.find(statement => statement.type === 'SwitchStatement');
  const result = {};
  for (const arm of switchNode.cases) {
    const language = arm.test?.value;
    if (!language) continue; // default 分支不带语言，跳过
    const returned = arm.consequent.find(statement => statement.type === 'ReturnStatement');
    const groups = {};
    for (const prop of returned.argument.properties) {
      const group = prop.key.name ?? prop.key.value;
      const methods = [];
      for (const method of prop.value.properties) {
        const name = method.key.name ?? method.key.value;
        if (name === 'version') continue;
        methods.push(name);
      }
      groups[group] = methods.sort();
    }
    result[language] = groups;
  }
  return result;
}

// 私有：把探针源码挂到栈目录内指定文件路径，经真实引擎按本仓真实配置检查，返回该文件诊断行。
async function f_lintProbe(source, rel = f_ROUTER_REL) {
  const eslint = new ESLint({ cwd: f_ROOT });
  return (await eslint.lintText(source, { filePath: path.join(f_ROOT, rel) }))[0];
}

/**
 * 场景：SC-01 清单文件存在且导出清单与门面实际导出一致（SPEC-01）。
 * 输入：【文件】arch/stack-public-api.json（仓库工作区原文）；【文件】lang-router.mjs 实际源码
 *       （espree 静态提取具名导出，不 import 生产 i_ 导出）。
 * 预期 1：清单存在且为合法 JSON 对象（当前 arch/ 未创建，红灯）。
 * 预期 2：清单 exports 排序后与门面实际导出（8 个函数）深度相等——多、少、名字对不上都算不一致。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-01 清单存在且导出清单与门面实际导出一致', function testManifestExistsAndMatchesFacadeExports(t) {
  // 输入：清单 JSON 与门面实际导出（f_pack 装 bin 入口证据与 lite 门面 mock）。
  f_pack(t);
  const manifest = f_manifest();
  const exports = f_facadeExports();
  // 预期 1：清单文件存在且为合法 JSON 对象（当前 arch/ 尚未创建，红灯）。
  const state = manifest && typeof manifest === 'object' && !Array.isArray(manifest)
    ? 'ok'
    : (f_read(f_MANIFEST_REL) == null ? '文件缺失' : 'JSON 解析失败');
  assert.equal(state, 'ok', `arch/stack-public-api.json 应存在且为合法 JSON 对象（实际：${state}）`);
  // 预期 2：清单 exports 与门面实际导出完全一致。
  assert.deepEqual([...(manifest.exports ?? [])].sort(), exports,
    `清单 exports 应与 lang-router.mjs 实际导出完全一致（实际导出 ${exports.length} 个：${exports.join('、')}，清单：${(manifest.exports ?? []).join('、')}）`);
});

/**
 * 场景：SC-02 每种语言的分组与方法覆盖实际装配（SPEC-01）。
 * 输入：清单 groups（methods 按语言、再按「方法名 → 布尔」对象列出，与 README SPEC-01 口径一致）；
 *       语言与分组从真实栈目录推导（语言目录、语言目录下的契约文件名），方法名从 i_stackOf 的
 *       switch 装配字面量静态提取（version 常量剔除）。
 * 预期 1：每种语言的分组集合与栈目录实际一致——清单里 methods[语言] 键存在即视为该语言登记此
 *         分组（对象口径；清单漏分组、多分组都点名）。
 * 预期 2：每组每语言的方法名集合与 i_stackOf 实际装配一致。
 * 预期 3：每组 requiredIn 与实际提供该组的语言一致。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-02 每种语言的分组与方法覆盖实际装配', function testManifestGroupsMatchAssembledStacks(t) {
  // 输入：清单、真实目录推导的语言与分组、i_stackOf 装配的静态提取（f_pack 装 bin 入口证据与 lite 门面 mock）。
  f_pack(t);
  const manifest = f_manifest();
  assert.ok(manifest?.groups && typeof manifest.groups === 'object', '清单应有 groups 对象（当前清单缺失，红灯）');
  const assembly = f_assemblyOf();
  for (const language of f_languages()) {
    const groups = f_groupsOf(language);
    // 预期 1：该语言的分组集合与栈目录实际一致（清单 methods 为「方法名 → 布尔」对象，
    // methods[语言] 键存在即视为登记；数组口径与预期 2、SC-03 的对象断言互斥，已按对象口径修订）。
    const listed = Object.keys(manifest.groups)
      .filter(group => manifest.groups[group]?.methods?.[language] !== undefined).sort();
    assert.deepEqual(listed, groups,
      `语言 ${language} 的分组清单应与栈目录实际一致（实际：${groups.join('、')}，清单：${listed.join('、')}）`);
    for (const group of groups) {
      // 预期 2：方法名集合与 i_stackOf 实际装配一致（version 常量除外）。
      const listedMethods = Object.keys(manifest.groups[group]?.methods?.[language] ?? {}).sort();
      const actual = assembly[language]?.[group] ?? [];
      assert.deepEqual(listedMethods, actual,
        `语言 ${language} 分组 ${group} 的方法清单应与实际装配一致（实际：${actual.join('、')}，清单：${listedMethods.join('、')}）`);
    }
  }
  // 预期 3：每组 requiredIn 与实际提供该组的语言一致。
  for (const [group, def] of Object.entries(manifest.groups)) {
    const provides = Object.keys(def?.methods ?? {}).sort();
    assert.deepEqual([...(def?.requiredIn ?? [])].sort(), provides,
      `分组 ${group} 的 requiredIn 应与实际提供它的语言一致（提供：${provides.join('、')}，requiredIn：${(def?.requiredIn ?? []).sort().join('、')}）`);
  }
});

/**
 * 场景：SC-03 必选标记与现行必选方法表一致（SPEC-01）。
 * 输入：清单各组 methods 的布尔标记；对照现行启动门禁必选方法表的现状快照（用例常量 f_REQUIRED）。
 * 预期 1：每语言每组标 true 的方法与现状表完全一致（信息从表搬进清单，不多不少）。
 * 预期 2：全部标记都是布尔值。预期 3：现行四类分组都在清单里登记。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-03 必选标记与现行必选方法表一致', function testManifestRequiredFlagsMatchCurrentGateTable(t) {
  // 输入：清单 groups 与现状快照（f_pack 装 bin 入口证据与 lite 门面 mock）。
  f_pack(t);
  const manifest = f_manifest();
  assert.ok(manifest?.groups && typeof manifest.groups === 'object', '清单应有 groups 对象（当前清单缺失，红灯）');
  for (const [group, def] of Object.entries(manifest.groups)) {
    const expected = (f_REQUIRED[group] ?? []).slice().sort();
    for (const [language, methods] of Object.entries(def?.methods ?? {})) {
      // 预期 2：全部标记为布尔值。
      for (const [name, required] of Object.entries(methods ?? {})) {
        assert.equal(typeof required, 'boolean', `方法 ${group}.${language}.${name} 的必选标记应为布尔值（实际：${String(required)}）`);
      }
      // 预期 1：标 true 的集合与现状表一致。
      const markedTrue = Object.entries(methods ?? {}).filter(([, required]) => required === true).map(([name]) => name).sort();
      assert.deepEqual(markedTrue, expected,
        `语言 ${language} 分组 ${group} 标为必选的方法应与现行必选方法表一致（预期：${expected.join('、')}，实际：${markedTrue.join('、')}）`);
    }
  }
  // 预期 3：现行四类分组都在清单里登记。
  for (const group of Object.keys(f_REQUIRED)) {
    assert.ok(manifest.groups[group], `清单应登记分组 ${group}（现行必选方法表的四类之一）`);
  }
});

/**
 * 场景：SC-04 一致性规则以 error 级接线到栈目录（SPEC-02）。
 * 输入：【文件】仓库 eslint.config.mjs 产出的配置数组。
 * 预期 1：接线块恰好一个（当前零块，红灯）。预期 2：级别为 error。
 * 预期 3：检查范围覆盖 scripts/lib/stack-support（lang-router 与各语言契约文件都在内）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-04 一致性规则以 error 级接线到栈目录', function testConsistencyRuleWiredAtError(t) {
  // 输入：根配置产出中接线本规则的块（f_pack 装 bin 入口证据与 lite 门面 mock）。
  f_pack(t);
  const blocks = config.filter(block => block.rules?.[f_RULE]);
  // 预期 1：接线块恰好一个（当前零块，红灯）。
  assert.equal(blocks.length, 1, `根配置应恰好有一个块接线 ${f_RULE}（当前 ${blocks.length} 个）`);
  const wiring = blocks[0].rules[f_RULE];
  const severity = Array.isArray(wiring) ? wiring[0] : wiring;
  // 预期 2：error 级。
  assert.equal(severity, 'error', `一致性规则应以 error 级接线（实际：${String(severity)}）`);
  // 预期 3：检查范围覆盖栈目录（含 lang-router.mjs 与各语言契约文件）。
  const scope = JSON.stringify([blocks[0].files ?? [], blocks[0].ignores ?? []]);
  assert.match(scope, /stack-support/, `接线块的 files 应覆盖 ${f_STACK_DIR_REL}（实际范围：${scope}）`);
});

/**
 * 场景：SC-05 多导出一个函数被一致性规则报错（SPEC-02）。
 * 输入：真实 lang-router.mjs 源码在末尾追加一个导出 i_probeExtraExport（探针文本，不落盘，
 *       真实形状——本单真实源码的最小改动），挂 lang-router.mjs 路径经真实引擎检查。
 * 预期：一致性规则报 error 且消息点名 i_probeExtraExport（当前规则未实现零诊断，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-05 多导出一个函数被一致性规则报错', async function testConsistencyRuleReportsExtraFacadeExport(t) {
  // 输入：真实源码 + 多出的导出（探针文本，不落盘）。
  f_pack(t);
  const source = f_read(f_ROUTER_REL);
  const probe = `${source}\nexport function i_probeExtraExport() {\n  return '探针：多出的导出';\n}\n`;
  const row = await f_lintProbe(probe);
  const hits = row.messages.filter(message => message.ruleId === f_RULE);
  const detail = JSON.stringify(row.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`));
  // 预期：error 级诊断且消息点名多出的导出（当前规则未实现零诊断，红灯）。
  assert.ok(hits.some(message => message.severity === 2 && message.message.includes('i_probeExtraExport')),
    `多出的导出应被一致性规则报 error 并点名 i_probeExtraExport（实际诊断：${detail}）`);
});

/**
 * 场景：SC-06 少导出一个函数被一致性规则报错（SPEC-02）。
 * 输入：真实源码摘掉 i_manifestLanguageWarning 的 export 关键字（探针文本，不落盘）。
 * 预期：一致性规则报 error 且消息点名 i_manifestLanguageWarning（当前规则未实现零诊断，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-06 少导出一个函数被一致性规则报错', async function testConsistencyRuleReportsMissingFacadeExport(t) {
  // 输入：真实源码去掉一个导出（探针文本，不落盘）。
  f_pack(t);
  const source = f_read(f_ROUTER_REL);
  assert.ok(source.includes('export function i_manifestLanguageWarning'), 'lang-router.mjs 应定义 i_manifestLanguageWarning（探针前提）');
  const probe = source.replace('export function i_manifestLanguageWarning', 'function i_manifestLanguageWarning');
  const row = await f_lintProbe(probe);
  const hits = row.messages.filter(message => message.ruleId === f_RULE);
  const detail = JSON.stringify(row.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`));
  // 预期：error 级诊断且消息点名缺失的导出（当前规则未实现零诊断，红灯）。
  assert.ok(hits.some(message => message.severity === 2 && message.message.includes('i_manifestLanguageWarning')),
    `被摘掉导出的 i_manifestLanguageWarning 应被一致性规则报 error 并点名（实际诊断：${detail}）`);
});

/**
 * 场景：SC-07 多装配一个方法被一致性规则报错（SPEC-02）。
 * 输入：真实源码 js 的 lintest-info 组里追加装配键 probeExtraMethod: i_version（探针文本，不落盘）。
 * 预期：一致性规则报 error 且消息点名 probeExtraMethod（当前规则未实现零诊断，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-07 多装配一个方法被一致性规则报错', async function testConsistencyRuleReportsExtraAssembledMethod(t) {
  // 输入：真实源码 + 多装配的方法键（探针文本，不落盘）。
  f_pack(t);
  const source = f_read(f_ROUTER_REL);
  assert.ok(source.includes('testRunner: i_jsTestRunnerOf,'), 'lang-router.mjs 应装配 js 的 testRunner（探针锚点）');
  const probe = source.replace('testRunner: i_jsTestRunnerOf,', 'testRunner: i_jsTestRunnerOf,\n          probeExtraMethod: i_version,');
  const row = await f_lintProbe(probe);
  const hits = row.messages.filter(message => message.ruleId === f_RULE);
  const detail = JSON.stringify(row.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`));
  // 预期：error 级诊断且消息点名多装配的方法（当前规则未实现零诊断，红灯）。
  assert.ok(hits.some(message => message.severity === 2 && message.message.includes('probeExtraMethod')),
    `多装配的 probeExtraMethod 应被一致性规则报 error 并点名（实际诊断：${detail}）`);
});

/**
 * 场景：SC-08 少装配必选方法被一致性规则报错（SPEC-02，并覆盖 SPEC-03 的必选方法检查）。
 * 输入：真实源码 js 的 lintest-info 组里删掉必选方法 testOne: i_testOne（探针文本，不落盘）。
 * 预期：一致性规则报 error 且消息点名 testOne（当前规则未实现零诊断，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-08 少装配必选方法被一致性规则报错', async function testConsistencyRuleReportsMissingRequiredMethod(t) {
  // 输入：真实源码删掉一个必选方法（探针文本，不落盘）。
  f_pack(t);
  const source = f_read(f_ROUTER_REL);
  assert.ok(source.includes('testOne: i_testOne,'), 'lang-router.mjs 应装配 js 的 testOne（探针锚点）');
  const probe = source.replace('testOne: i_testOne,\n', '');
  const row = await f_lintProbe(probe);
  const hits = row.messages.filter(message => message.ruleId === f_RULE);
  const detail = JSON.stringify(row.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`));
  // 预期：error 级诊断且消息点名缺失的必选方法（当前规则未实现零诊断，红灯）。
  assert.ok(hits.some(message => message.severity === 2 && message.message.includes('testOne')),
    `被删掉的必选方法 testOne 应被一致性规则报 error 并点名（实际诊断：${detail}）`);
});

/**
 * 场景：SC-09 版本号改坏被一致性规则报错（SPEC-03，原门禁检查迁入）。
 * 输入：真实源码 js 的 lintest-info 组里把 version: i_version 改成 version: 2（探针文本，不落盘；
 *       真实形状——版本常量就在装配字面量里）。
 * 预期：一致性规则报 error 且消息指出版本应为 1（当前无此检查零诊断，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-09 版本号改坏被一致性规则报错', async function testConsistencyRuleReportsVersionDrift(t) {
  // 输入：真实源码改坏版本常量（探针文本，不落盘）。
  f_pack(t);
  const source = f_read(f_ROUTER_REL);
  assert.ok(source.includes('version: i_version,'), 'lang-router.mjs 应装配 js lintest-info 的 version（探针锚点）');
  const probe = source.replace('version: i_version,', 'version: 2,');
  const row = await f_lintProbe(probe);
  const hits = row.messages.filter(message => message.ruleId === f_RULE);
  const detail = JSON.stringify(row.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`));
  // 预期：error 级诊断且消息指出版本问题（当前规则未实现零诊断，红灯）。
  assert.ok(hits.some(message => message.severity === 2 && /version|版本/i.test(message.message)),
    `版本号改成 2 应被一致性规则报 error 并指出版本应为 1（实际诊断：${detail}）`);
});

/**
 * 场景：SC-10 两个语言声明同一扩展名被一致性规则报错（SPEC-03，原门禁检查迁入）。
 * 输入：真实 js/code-parser.mjs 源码的 i_extensions 返回值追加 .ts（探针文本，不落盘，挂
 *       js/code-parser.mjs 路径检查；.ts 与 ts 栈实际声明冲突）。
 * 预期：一致性规则报 error 且消息点名 .ts 与冲突（当前无此检查零诊断，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-10 两个语言声明同一扩展名被一致性规则报错', async function testConsistencyRuleReportsExtensionConflict(t) {
  // 输入：真实源码追加冲突扩展名（探针文本，不落盘）。
  f_pack(t);
  const parserRel = `${f_STACK_DIR_REL}/js/code-parser.mjs`;
  const source = f_read(parserRel);
  assert.ok(source.includes("return ['.js', '.mjs', '.cjs'];"), 'js code-parser 应返回现行扩展名清单（探针锚点）');
  const probe = source.replace("return ['.js', '.mjs', '.cjs'];", "return ['.js', '.mjs', '.cjs', '.ts'];");
  const row = await f_lintProbe(probe, parserRel);
  const hits = row.messages.filter(message => message.ruleId === f_RULE);
  const detail = JSON.stringify(row.messages.map(message => `${message.ruleId}:${message.line} ${message.message}`));
  // 预期：error 级诊断且消息点名冲突的扩展名（当前规则未实现零诊断，红灯）。
  assert.ok(hits.some(message => message.severity === 2 && message.message.includes('.ts')),
    `js 与 ts 重复声明的 .ts 应被一致性规则报 error 并点名（实际诊断：${detail}）`);
});

/**
 * 场景：护栏（不登记红灯）——完好仓库上清单与代码零漂移，一致性规则零诊断。
 * 输入：真实仓库 scripts/lib/stack-support/ 全部文件经真实引擎检查（清单与代码一致时才零诊断）。
 * 预期：栈目录零一致性规则诊断（当前规则未实现，零诊断为平凡成立；规则接线后守护真实一致性）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 护栏 完好仓库清单与代码零漂移', async function testGuardrailIntactRepoHasNoConsistencyDiagnostics(t) {
  // 输入：真实栈目录文件经真实引擎检查。
  f_pack(t);
  const eslint = new ESLint({ cwd: f_ROOT });
  const results = await eslint.lintFiles([`${f_STACK_DIR_REL}/**/*.mjs`]);
  const hits = results.flatMap(row => row.messages
    .filter(message => message.ruleId === f_RULE)
    .map(message => `${path.relative(f_ROOT, row.filePath)}: ${message.message}`));
  // 预期：零一致性诊断（规则接线后，真实仓库必须清单与代码一致才能保持全绿）。
  assert.deepEqual(hits, [], `栈目录完好时一致性规则不应有诊断：\n${hits.join('\n')}`);
});
