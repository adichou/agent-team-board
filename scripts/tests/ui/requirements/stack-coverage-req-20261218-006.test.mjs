// REQ-20261218-006 覆盖率运行与覆盖率表提取走栈目录：本文件 4 个红灯用例（入口为真实看板前后端，
// lite 链：lite-board 装配 + /api/testing/case-coverage、/api/cron-tasks 公开接口）。外部 node 命令
// 经 lite-cmd-mgr 命令边界装配输出与退出码，命令账本（argv、cwd）作「运行方式来自栈目录、逐栈定向」
// 的观测面；引用解析、运行范围确定、报告生成、定时任务编排为 ATB 真实实现。栈能力经 lang-router
// 静态路由的栈对象提供（REQ-20261218-011 口径），用例只经接口与命令账本断言，不直接引用生产侧
// i_ 导出。
// 覆盖面：只有 code-ref-ts 引用的条目按 TS 栈定向运行（SC-01，对应 README SPEC-02 / SPEC-03 /
// SPEC-01）；JS + TS 引用逐栈各自运行并合并为一份报告（SC-02，SPEC-02 / SPEC-03）；无法识别栈的
// 项目条目覆盖率明示「本栈不支持覆盖率」（SC-03，SPEC-06）；没有 npm 脚本的项目定时覆盖率任务可
// 创建、运行走栈命令、不提 Bug（SC-04，SPEC-07 / SPEC-03）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';

const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;
const f_JS_TEST_FILE = 'scripts/tests/demo.test.mjs';
const f_TS_FILE_1 = 'tests/demo.test.ts';
const f_TS_FILE_2 = 'tests/other.test.ts';

// 私有：JS 被引测试文件源码（沿用既有用例夹具——含具名用例 passCase，登记引用可解析到具名用例）；
// 源码解析仍由 ATB 服务端真实执行，这里只负责把文件种到项目根。
const f_JS_TEST_SOURCE = liteFs.readFileSync(new URL('../../lib/fixtures/case-execution.fixture.mjs', import.meta.url), 'utf8');

// 私有：TS 被引测试文件源码（.ts 扩展名、内容为纯 JS 语法——含具名用例，登记引用可解析到具名用例；
// 命令边界对 node 命令打桩，文件不被真实执行）。
function f_tsTestSource(caseName) {
  return [
    "import { test } from 'node:test';",
    "import assert from 'node:assert/strict';",
    '',
    `function ${caseName}() {`,
    '  assert.equal(1 + 1, 2);',
    '}',
    `test('保存样例', ${caseName});`,
    '',
  ].join('\n');
}

// 私有：覆盖率命令原始输出——TAP 汇总 + 原生覆盖率表（node:test 起止标记之间的表格文字，
// 报告生成真实解析）。
function f_coverageStdout(caseName) {
  return [
    'TAP version 13',
    `ok 1 - ${caseName}`,
    '# tests 1',
    '# pass 1',
    '# fail 0',
    '# start of coverage report',
    '# file                     | line % | branch % | funcs % | uncovered lines',
    '# -------------------------|--------|----------|---------|----------------',
    '# all files                | 100.00 | 100.00   | 100.00  |',
    '# end of coverage report',
    '',
  ].join('\n');
}

// 私有：登记 node 命令账本并按装配表回应覆盖率调用（不回应的调用返回 undefined 交回命令边界）。
// responses 为「判定函数 → 响应」有序表，首个命中的判定生效；calls 记录每次调用的 argv 与 cwd。
function f_installNodeCoverage(t, calls, rules) {
  const entry = mgr.command('node');
  entry.t_onRun(async (call) => {
    calls.push({ argv: [...call.argv], cwd: String(call.options?.cwd ?? '') });
    for (const [match, response] of rules) {
      if (match(call.argv)) return response;
    }
    return undefined;
  });
  t.after(() => { entry.t_onRun(null); });
}

// 私有：node:test 覆盖率调用判定（栈目录覆盖率运行方式的最小形态：实参含 --test 且带覆盖率
// 参数，顺序无关——JS 栈 --test 在前、TS 栈沿用 005 SPEC-07 形态 --import tsx 在前，判定对两种
// 形态都成立；分析轮 run-20261218-122444-c8d9 修订，原「argv[0] === '--test'」会漏配 TS 调用）。
const f_isCoverageCall = (argv) => argv.includes('--test') && argv.includes('--experimental-test-coverage');

// 私有：最小 test-cases.md——按给定引用块拼装（每项 { lang, path, method }）。
function f_casesMd(refs) {
  return [
    '# 测试用例',
    '',
    ...refs.map((ref) => [`\`\`\`code-ref-${ref.lang}`, JSON.stringify({ path: ref.path, method: ref.method }), '\`\`\`', '']).flat(),
  ].join('\n');
}

// 私有：读条目目录内的覆盖率报告（不存在返回 null）。
function f_readReport(itemId) {
  try {
    return liteFs.readFileSync(`${i_BOARD_ROOT}/data/requirements/${itemId}/coverage-report.md`, 'utf8');
  } catch {
    return null;
  }
}

/**
 * 场景：SC-01 只有 code-ref-ts 引用的条目按 TS 栈定向运行引用文件并生成报告。
 * 输入：【文件】项目根 package.json 声明 tsx 依赖、tests/demo.test.ts 含具名用例；【引用】条目
 * test-cases.md 只登记一个 code-ref-ts 引用；【接口】POST /api/testing/case-coverage；【命令】
 * node:test 形态的覆盖率调用装配为通过输出（TAP + 覆盖率表）。
 * 预期：TS 引用按栈定向运行并生成报告（下列各项逐条成立）。
 * 预期 1：覆盖率生成成功（coverage.ok 为 true——当前实现忽略 TS 引用并报「没有 code-ref-js /
 * code-ref-swift 引用」→ 断言红灯）；预期 2：node 账本出现一条覆盖率调用，实参显式包含被引 TS
 * 文件且带 --import tsx（定向运行、栈命令形态）；预期 3：coverage-report.md 落盘且「覆盖率」节
 * 保留起止标记之间的表格文字（SPEC-01 提取行为）。
 * 单号：REQ-20261218-006（SPEC-02 / SPEC-03 / SPEC-01）。
 * 当前红灯原因：case-coverage.mjs 只解析 code-ref-js / code-ref-swift，code-ref-ts 引用被丢弃，
 * 接口回「没有引用」失败，且不会发起带 --import tsx 的定向覆盖率调用。
 */
test('SC-01 只有 TS 引用的条目按 TS 栈定向运行', async function testTsOnlyRefsRunTargetedTsCoverage(t) {
  const nodeCalls = [];
  const item = i_item(1, { docs: { 'test-cases.md': f_casesMd([{ lang: 'ts', path: f_TS_FILE_1, method: 'saveCase' }]) } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'ts-fixture', version: '1.0.0', private: true, devDependencies: { tsx: '^4.0.0' } }));
      fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TS_FILE_1}`, f_tsTestSource('saveCase'));
    },
  }));
  f_installNodeCoverage(t, nodeCalls, [[f_isCoverageCall, { status: 0, stderr: '', stdout: f_coverageStdout('保存样例') }]]);
  // 输入：条目详情「代码检视」同一接口
  const r = await f.environment.http.request('POST', `/api/testing/case-coverage${f_PROJECT_Q}`, { item: item.id });
  // 预期 1：TS 引用可生成覆盖率（当前 400 语义失败 → 断言红灯）
  assert.equal(r.status, 200, `接口应成功：${JSON.stringify(r.json)}`);
  assert.equal(r.json.coverage?.ok, true, `覆盖率应生成成功：${JSON.stringify(r.json.coverage)}`);
  // 预期 2：按栈目录形态定向运行被引 TS 文件（--import tsx + 显式文件实参）
  const tsCalls = nodeCalls.filter((c) => f_isCoverageCall(c.argv) && c.argv.some((a) => String(a).endsWith(f_TS_FILE_1)));
  assert.ok(tsCalls.length >= 1, `应发起包含被引 TS 文件的覆盖率调用：${JSON.stringify(nodeCalls)}`);
  assert.ok(tsCalls[0].argv.includes('--import') && tsCalls[0].argv.includes('tsx'), `TS 覆盖率调用应经 tsx 运行：${JSON.stringify(tsCalls[0].argv)}`);
  assert.equal(tsCalls[0].cwd, i_PROJECT_ROOT, 'TS 覆盖率调用应在项目根执行');
  // 预期 3：报告落盘且保留起止标记之间的覆盖率表
  const report = f_readReport(item.id);
  assert.ok(report, 'coverage-report.md 应落盘');
  assert.ok(report.includes('# start of coverage report') && report.includes('# end of coverage report'), `报告覆盖率节应保留起止标记之间的表格：\n${report.slice(0, 400)}`);
});

/**
 * 场景：SC-02 JS 与 TS 引用逐栈各自运行，两栈结果合并进同一份 coverage-report.md。
 * 输入：【引用】条目同时登记 code-ref-js（scripts/tests/demo.test.mjs）与 code-ref-ts
 * （tests/other.test.ts）；【文件】两个被引文件真实存在；【命令】带与不带 --import tsx 的覆盖率
 * 调用分别装配为各自的通过输出。
 * 预期：JS 与 TS 逐栈运行且结果合并进同一份报告（下列各项逐条成立）。
 * 预期 1：出现两条覆盖率调用——JS 调用实参含 demo.test.mjs、不含 --import tsx；TS 调用实参含
 * other.test.ts 且带 --import tsx（当前实现只解析 code-ref-js、单次运行 → TS 调用断言红灯）；
 * 预期 2：coverage-report.md 同时包含两个引用文件（多栈结果合并为一份报告，按栈分节）。
 * 单号：REQ-20261218-006（SPEC-02 / SPEC-03）。
 */
test('SC-02 混合语言引用逐栈运行并合并报告', async function testMixedRefsRunPerStackAndMergeReport(t) {
  const nodeCalls = [];
  const item = i_item(2, { docs: { 'test-cases.md': f_casesMd([
    { lang: 'js', path: f_JS_TEST_FILE, method: 'passCase' },
    { lang: 'ts', path: f_TS_FILE_2, method: 'saveOther' },
  ]) } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'mixed-fixture', version: '1.0.0', private: true, devDependencies: { tsx: '^4.0.0' } }));
      fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/${f_JS_TEST_FILE}`, f_JS_TEST_SOURCE);
      fs.writeFileSync(`${i_PROJECT_ROOT}/${f_TS_FILE_2}`, f_tsTestSource('saveOther'));
    },
  }));
  f_installNodeCoverage(t, nodeCalls, [
    [(argv) => f_isCoverageCall(argv) && argv.includes('--import'), { status: 0, stderr: '', stdout: f_coverageStdout('保存样例') }],
    [f_isCoverageCall, { status: 0, stderr: '', stdout: f_coverageStdout('通过用例α') }],
  ]);
  const r = await f.environment.http.request('POST', `/api/testing/case-coverage${f_PROJECT_Q}`, { item: item.id });
  assert.equal(r.status, 200, `接口应成功：${JSON.stringify(r.json)}`);
  assert.equal(r.json.coverage?.ok, true, `覆盖率应生成成功：${JSON.stringify(r.json.coverage)}`);
  // 预期 1：JS 栈调用——含 JS 文件、不含 tsx
  const jsCalls = nodeCalls.filter((c) => f_isCoverageCall(c.argv) && !c.argv.includes('--import') && c.argv.some((a) => String(a).endsWith(f_JS_TEST_FILE)));
  assert.ok(jsCalls.length >= 1, `应对 JS 引用发起定向覆盖率调用：${JSON.stringify(nodeCalls)}`);
  // 预期 1：TS 栈调用——含 TS 文件且带 tsx（当前只解析 code-ref-js → 断言红灯）
  const tsCalls = nodeCalls.filter((c) => f_isCoverageCall(c.argv) && c.argv.includes('--import') && c.argv.some((a) => String(a).endsWith(f_TS_FILE_2)));
  assert.ok(tsCalls.length >= 1, `应对 TS 引用发起逐栈覆盖率调用：${JSON.stringify(nodeCalls)}`);
  // 预期 2：同一份报告合并两栈结果
  const report = f_readReport(item.id);
  assert.ok(report, 'coverage-report.md 应落盘');
  assert.ok(report.includes(f_JS_TEST_FILE), `报告应包含 JS 栈引用文件：\n${report.slice(0, 400)}`);
  assert.ok(report.includes(f_TS_FILE_2), `报告应包含 TS 栈引用文件（多栈合并）：\n${report.slice(0, 400)}`);
});

/**
 * 场景：SC-03 无法识别栈的项目（无 package.json、无 Package.swift）条目覆盖率明示「本栈不支持
 * 覆盖率」且不生成报告。
 * 输入：【文件】项目根无任何栈清单；【引用】条目登记 code-ref-js 引用（被引文件真实存在）；
 * 【接口】POST /api/testing/case-coverage。
 * 预期：无法识别栈时明示不支持且不生成报告（下列各项逐条成立）。
 * 预期 1：coverage.unsupported 为 true 且说明含「本栈不支持覆盖率」（当前实现把无清单项目当
 * Node 项目照跑 node --test → 断言红灯）；预期 2：不发起覆盖率命令；预期 3：不写
 * coverage-report.md、不留痕提交。
 * 单号：REQ-20261218-006（SPEC-06）。
 */
test('SC-03 无法识别栈时条目覆盖率明示不支持', async function testUnknownStackReportsUnsupported(t) {
  const nodeCalls = [];
  const item = i_item(3, { docs: { 'test-cases.md': f_casesMd([{ lang: 'js', path: f_JS_TEST_FILE, method: 'passCase' }]) } });
  const f = await i_openBoard(t, i_boardData({
    items: [item],
    seed(fs) {
      fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/${f_JS_TEST_FILE}`, f_JS_TEST_SOURCE);
    },
  }));
  f_installNodeCoverage(t, nodeCalls, []); // 只记账本：栈不支持时不应有任何覆盖率调用
  const r = await f.environment.http.request('POST', `/api/testing/case-coverage${f_PROJECT_Q}`, { item: item.id });
  assert.equal(r.status, 200, `接口应返回不支持结果：${JSON.stringify(r.json)}`);
  // 预期 1：明示不支持（当前按 Node 项目照跑 → 断言红灯）
  assert.equal(r.json.coverage?.unsupported, true, `应明示本栈不支持覆盖率：${JSON.stringify(r.json.coverage)}`);
  assert.match(String(r.json.coverage?.error ?? r.json.coverage?.reason ?? ''), /本栈不支持覆盖率/, `不支持说明应含固定文案：${JSON.stringify(r.json.coverage)}`);
  // 预期 2：不发起覆盖率命令（不空转通过）
  const coverageCalls = nodeCalls.filter((c) => f_isCoverageCall(c.argv));
  assert.equal(coverageCalls.length, 0, `栈不支持时不得发起覆盖率调用：${JSON.stringify(nodeCalls)}`);
  // 预期 3：不生成报告、不留痕提交（无通过记录）
  assert.equal(f_readReport(item.id), null, '栈不支持时不得生成 coverage-report.md');
});

/**
 * 场景：SC-04 没有 npm 脚本的项目定时覆盖率任务可创建、运行走栈命令、不自动提 Bug。
 * 输入：【文件】项目根 package.json 只有名称（无 lint / test:coverage 脚本）与可通过的测试样例；
 * 【接口】POST /api/cron-tasks 创建任务 → POST /api/cron-tasks/{id}/run 手动触发 → 轮询运行账本
 * 落终态；【命令】node:test 形态的覆盖率调用装配为通过输出（TAP + 覆盖率表）。
 * 预期：定时覆盖率任务可创建、走栈命令且不自动提 Bug（下列各项逐条成立）。
 * 预期 1：任务直接创建成功（当前缺脚本 409 → 断言红灯）；预期 2：运行结论为通过、测试段记已
 * 运行、bugIds 为空（不自动提 Bug）；预期 3：node 账本出现栈命令形态的覆盖率调用（--test 开头
 * 且带 --experimental-test-coverage，而非 npm run test:coverage）。
 * 单号：REQ-20261218-006（SPEC-07 / SPEC-03）。
 * 当前红灯原因：定时任务创建即因缺脚本返回 409，运行按「缺脚本」失败并自动提 Bug；不会发起栈
 * 命令形态的覆盖率调用。
 */
test('SC-04 无 npm 脚本项目定时覆盖率走栈命令不提 Bug', async function testScheduledCoverageWithoutNpmScriptsUsesStackCommand(t) {
  const nodeCalls = [];
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'no-scripts-fixture', version: '1.0.0', private: true }));
      fs.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/${f_JS_TEST_FILE}`, f_JS_TEST_SOURCE);
    },
  }));
  f_installNodeCoverage(t, nodeCalls, [[f_isCoverageCall, { status: 0, stderr: '', stdout: f_coverageStdout('通过用例α') }]]);
  // 输入：创建定时任务（缺 npm 脚本项目）
  const created = await f.environment.http.request('POST', `/api/cron-tasks${f_PROJECT_Q}`, { name: '每天自动化测试', cron: '0 3 1 1 *', enabled: true });
  // 预期 1：直接创建成功（当前缺脚本 409 → 断言红灯）
  assert.ok(created.status === 200 || created.status === 201, `无脚本项目应可直接创建定时任务：HTTP ${created.status} ${created.text}`);
  const taskId = created.json?.task?.id;
  assert.ok(taskId, `创建回包应带任务 id：${created.text}`);
  const triggered = await f.environment.http.request('POST', `/api/cron-tasks/${taskId}/run${f_PROJECT_Q}`, {});
  assert.equal(triggered.status, 200, `手动触发应受理：${triggered.text}`);
  const runId = triggered.json?.runId;
  assert.ok(runId, `触发回包应带运行 id：${triggered.text}`);
  // 轮询运行账本落终态（读运行记录文件，不猜时序）
  const ledgerFile = `${i_BOARD_ROOT}/runtime/cron/runs.json`;
  await expect.poll(() => {
    try {
      const run = (JSON.parse(liteFs.readFileSync(ledgerFile, 'utf8')).runs || []).find((r) => r.id === runId);
      return run?.status ?? null;
    } catch { return null; }
  }, { timeout: 45_000, message: '等待定时运行落终态' }).toMatch(/^(ok|failed)$/);
  const runs = JSON.parse(liteFs.readFileSync(ledgerFile, 'utf8')).runs || [];
  const run = runs.find((r) => r.id === runId);
  // 预期 2：运行通过、测试段已运行、不自动提 Bug（当前失败且提 Bug → 断言红灯）
  assert.equal(run.status, 'ok', `运行应通过：${JSON.stringify({ status: run.status, summary: run.summary }).slice(0, 400)}`);
  assert.equal(run.test?.ran, true, `测试段应记已运行：${JSON.stringify(run.test)}`);
  assert.deepEqual(run.bugIds, [], `缺脚本不再自动提 Bug：${JSON.stringify(run.bugIds)}`);
  // 预期 3：栈命令形态的覆盖率调用真实发生（不经 npm run test:coverage）
  const coverageCalls = nodeCalls.filter((c) => f_isCoverageCall(c.argv) && c.cwd === i_PROJECT_ROOT);
  assert.ok(coverageCalls.length >= 1, `应发起栈目录形态的覆盖率调用：${JSON.stringify(nodeCalls)}`);
});
