// BUG-20261218-011 项目 test 脚本统一声明 TS 加载器时，登记 .mjs 用例的看板单用例运行须前置同一
// 加载器，与 npm test 口径一致（红灯用例：现行 i_runCase 非 .ts 分支固定裸 node --test，缺加载器时
// node 加载不了用例间接 import 的 .ts 依赖，误报用例失败）。浏览器黑盒：lite 链真实页面 + 生产前后端，
// node 在外部命令边界承接（mgr.command('node').t_onRun），回包按真实 node v22 行为模拟——命令带
// TS 加载器时能加载 .ts 依赖回 ok，缺加载器时报 ERR_UNKNOWN_FILE_EXTENSION（本机最小复现实测形态）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_PROJECT_ROOT, i_boardData, i_item, i_openBoard } from '../../lib/lite-board.mjs';

const f_JS_FILE = 'tests/unit/api.test.mjs';
const f_CASE_NAME = '间接加载TS支持文件的用例';
const f_METHOD = 'testApiCaseLoadsTs';
const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// 登记的 .mjs 用例夹具（真实形状）：顶部 import 一个 .ts 支持文件，裸 node --test 加载即报
// ERR_UNKNOWN_FILE_EXTENSION；带 TS 加载器（tsx）时可正常执行。
function f_jsSource() {
  return [
    "import { test } from 'node:test';",
    "import assert from 'node:assert/strict';",
    "import { caseConfig } from '../support/config.ts';",
    '',
    '// 间接加载 .ts 支持文件的 .mjs 用例（真实项目形状：test 脚本统一带 TS 加载器）。',
    `test('${f_CASE_NAME}', function ${f_METHOD}(t) {`,
    "  assert.equal(caseConfig.expectPass, true, '支持文件配置应为通过');",
    '});',
    '',
  ].join('\n');
}

// TS 支持文件夹具（idiom-defense 真实形状）：interface 与类型标注，裸 node 不能加载、tsx 可加载。
function f_tsSupport() {
  return [
    '// 真实形状：测试支持文件是 TypeScript（裸 node --test 加载报 ERR_UNKNOWN_FILE_EXTENSION）。',
    'export interface CaseConfig {',
    '  name: string;',
    '  expectPass: boolean;',
    '}',
    '',
    "export const caseConfig: CaseConfig = { name: '逐用例口径', expectPass: true };",
    '',
  ].join('\n');
}

// 播种受管项目：package.json 的 test 脚本对 .ts 与 .mjs 测试统一声明 TS 加载器（npm test 口径），
// 清单声明 tsx；登记用例与其 .ts 支持文件落盘。
function f_seedProjectFiles(fs) {
  fs.mkdirSync(`${i_PROJECT_ROOT}/tests/unit`, { recursive: true });
  fs.mkdirSync(`${i_PROJECT_ROOT}/tests/support`, { recursive: true });
  fs.writeFileSync(`${i_PROJECT_ROOT}/${f_JS_FILE}`, f_jsSource());
  fs.writeFileSync(`${i_PROJECT_ROOT}/tests/support/config.ts`, f_tsSupport());
  fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({
    name: 'demo-mixed-loader',
    version: '1.0.0',
    type: 'module',
    scripts: { test: 'node --import tsx --test "tests/**/*.test.ts" "tests/**/*.test.mjs"' },
    devDependencies: { tsx: '^4.19.0' },
  }, null, 2)}\n`);
}

// 条目用例文档夹具：登记本单 .mjs 用例（与页面测试卡渲染同一登记形态）。
function f_casesDoc() {
  return [
    '# 测试用例',
    '',
    '### EXPECT-01 单用例运行与项目 test 脚本口径一致',
    '',
    '##### SC-01 登记 .mjs 用例',
    '',
    '```code-ref-js',
    JSON.stringify({ path: f_JS_FILE, method: f_METHOD }),
    '```',
    '',
  ].join('\n');
}

// node 替身：命令边界承接 node --test（记录 argv、cwd 作运行器装配的独立观测面）。回包按真实
// node v22 行为模拟：命令带 TS 加载器（--import）→ 能加载 .ts 依赖，回用例级 TAP ok 行 + 退出码 0；
// 命令缺加载器 → 加载 .ts 报 ERR_UNKNOWN_FILE_EXTENSION（退出码 1、只有文件级 not ok 行），与本单
// README「最小复现实测」一致。命令形态是被测行为本身，替身不模拟 ATB 任何业务逻辑。
function f_stubNode(t, calls) {
  mgr.command('node').t_onRun((call) => {
    const { argv, options } = call;
    if (!argv.includes('--test')) return undefined; // 非 node --test 调用回落内置虚拟命令
    calls.push({ argv: [...argv], cwd: String(options?.cwd ?? '') });
    if (argv.includes('--import')) return { status: 0, stdout: `ok 1 - ${f_CASE_NAME}\n`, stderr: '' };
    return {
      status: 1,
      stdout: `TAP version 13\nnot ok 1 - ${f_JS_FILE}\n`,
      stderr: `TypeError [ERR_UNKNOWN_FILE_EXTENSION]: Unknown file extension ".ts" for ${i_PROJECT_ROOT}/tests/support/config.ts\n`,
    };
  });
  t.after(() => { mgr.command('node').t_onRun(null); });
}

/**
 * 场景：SC-01 项目 test 脚本统一声明 TS 加载器时，看板测试卡「运行」（POST /api/testing/case-run）
 * 对登记 .mjs 用例前置同一加载器执行并判通过，与 npm test 口径一致。输入：【文件】package.json 的
 * test 脚本为 node --import tsx --test 形态、清单声明 tsx、tests/unit/api.test.mjs 间接 import .ts
 * 支持文件；【接口】单跑登记的具名用例；【命令】node 替身按命令形态回包（带加载器回 ok、缺加载器
 * 回 ERR_UNKNOWN_FILE_EXTENSION）。
 * 预期：前置同一 TS 加载器执行并判通过（下列各项逐条成立）。
 * 预期 1：运行判定通过（现状命令缺加载器误报失败 → 断言红灯）；预期 2：node 账本恰一次调用，
 * argv 为 node --import tsx --test --test-name-pattern <精确表达式> <文件绝对路径>、cwd 为项目根，
 * 保留精确匹配过滤（现状裸 node --test 形态 → 断言红灯）；预期 3：退出码按真实执行回传。
 * 单号：BUG-20261218-011（EXPECT-01）。
 */
test('SC-01 单用例运行按项目 test 脚本口径前置 TS 加载器', async function testJsCaseRunCarriesProjectLoader(t) {
  const nodeCalls = [];
  const item = i_item(1, { docs: { 'test-cases.md': f_casesDoc() } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(fs) { f_seedProjectFiles(fs); },
    setup() { f_stubNode(t, nodeCalls); },
  }));
  // 输入：单用例运行入口直调登记的 .mjs 用例（与页面测试卡「运行」同一接口）
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, { path: f_JS_FILE, method: f_METHOD });
  // 预期 1：运行真实完成且判定通过（现状命令缺加载器、node 加载 .ts 报错判失败 → 红灯）
  assert.equal(r.status, 200, `单用例运行应完成：${JSON.stringify(r.json).slice(0, 300)}`);
  assert.equal(r.json.passed, true, `项目 test 脚本统一声明 TS 加载器时，.mjs 用例应与 npm test 口径一致判通过：${JSON.stringify(r.json).slice(0, 400)}`);
  // 预期 2：命令前置项目口径的 TS 加载器，保留精确匹配过滤与项目根执行（现状裸 node --test → 红灯）
  assert.equal(nodeCalls.length, 1, `应恰一次 node --test 调用：${JSON.stringify(nodeCalls)}`);
  assert.deepEqual(nodeCalls[0].argv.slice(0, 3), ['--import', 'tsx', '--test'], `命令应前置项目 test 脚本声明的加载器：${JSON.stringify(nodeCalls[0].argv)}`);
  assert.ok(nodeCalls[0].argv.includes('--test-name-pattern'), `应保留 --test-name-pattern 精确匹配：${JSON.stringify(nodeCalls[0].argv)}`);
  assert.ok(nodeCalls[0].argv.includes(`^${f_CASE_NAME}$`), `过滤参数应精确匹配登记用例名：${JSON.stringify(nodeCalls[0].argv)}`);
  assert.ok(nodeCalls[0].argv.some((a) => String(a).endsWith(f_JS_FILE)), `命令应携带登记文件：${JSON.stringify(nodeCalls[0].argv)}`);
  assert.equal(nodeCalls[0].cwd, i_PROJECT_ROOT, `应在项目根执行：${nodeCalls[0].cwd}`);
  // 预期 3：退出码按真实执行回传
  assert.equal(r.json.exitCode, 0, `退出码应如实回传：${JSON.stringify(r.json)}`);
});
