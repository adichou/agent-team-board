// REQ-20261203-001 测试复验按文件类型选择运行器：浏览器黑盒红灯用例（lite 链：真实页面 +
// 生产前后端，环境边界经 litenvi-node 用户命令替身控制 python3 / node 的调用与退出码）。
// 覆盖面：项目声明的测试目录被复验消费、Python 用例按 python3 运行并识别用例进度（SC-TR-01，
// SPEC-01 / SPEC-02 / SPEC-05）；分组表之外文件跳过并说明且不判失败（SC-TR-02，SPEC-03）；
// 任务设置「测试运行器」分区保存读回（SC-TR-03，SPEC-01）；普通 Python 脚本点单用例明确提示
// 不支持且不执行命令（SC-TR-04，SPEC-04）；显式「运行整个文件」按类型选 python3（SC-TR-05，
// SPEC-04）。Swift 侧（xcodebuild / swift test、scheme / destination、模拟器）无本机工程夹具，
// 由开发阶段在真实工程上验证，见 test-cases.md 未覆盖范围。
// 生产实现尚未完成，全部用例预期红灯（断言失败 / 响应不符），不属于环境装配问题。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';
import { i_CONFIRM_ID, i_confirmRecord, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_BOARD_ROOT, i_PROJECT_ROOT, i_openBoard } from '../../lib/lite-board.mjs';

const f_TASK = `/api/confirms/${i_CONFIRM_ID}/task`;
const f_PY_ABS = '/mock/project/Tests/AppTests/regression_case.py';
const f_PY_REL = 'Tests/AppTests/regression_case.py';
const f_SH_REL = 'tools/seed.sh';
const f_PROJECT_Q = `?project=${encodeURIComponent(i_PROJECT_ROOT)}`;

// unittest 夹具：python3 运行必过（2 条用例）；被 node --test 当 JavaScript 解析必然语法错误
//（本单要消灭的假失败）。
const f_PY_FIXTURE = [
  'import unittest',
  '',
  '',
  'class RegressionCase(unittest.TestCase):',
  '    def test_alpha(self):',
  '        self.assertTrue(True)',
  '',
  '    def test_beta(self):',
  '        self.assertFalse(False)',
  '',
  '',
  "if __name__ == '__main__':",
  '    unittest.main()',
  '',
].join('\n');

// 命令替身：npm 即时成功（防旧实现透传真实 npm）；node 记录 argv 后按给定退出码结束（复验
// 不应再用 node --test 跑 .py，调用账本即证据）；python3 记录 argv、吐 unittest 进度行后成功
//（进度行供用例进度识别断言）。
function f_setupCommands({ nodeExit = 0, pythonExit = 0, nodeCalls = [], pythonCalls = [] } = {}) {
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: nodeExit, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      nodeCalls.push([...argv]);
      proc.emit('exit', nodeExit, null);
      proc.emit('close', nodeExit, null);
    },
  });
  mgr.t_defineUserCommand('python3', {
    i_runSync: () => ({ status: pythonExit, stdout: 'test_alpha ... ok\ntest_beta ... ok\n', stderr: '' }),
    i_run(argv, ctx, proc) {
      pythonCalls.push([...argv]);
      proc.stdout.write('test_alpha ... ok\ntest_beta ... ok\n');
      proc.emit('exit', pythonExit, null);
      proc.emit('close', pythonExit, null);
    },
  });
}

// setup 阶段把涉及测试文件以含单号消息提交入库（模拟本单收口 test 组提交）——先改写内容再
// 提交，保证相对种子基线产生真实变更（seed 阶段写入的文件已被测试仓库基线提交收纳）。
function f_commitTestFiles(env, relPaths) {
  for (const rel of relPaths) {
    env.fs.writeTextFile(`/mock/project/${rel}`, `${env.fs.readTextFile(`/mock/project/${rel}`)}\n# 收口提交版\n`);
    env.git.i_run(['add', '--', rel]);
  }
  const committed = env.git.i_run(['commit', '-m', `test: 本单涉及用例 ${i_CONFIRM_ID}`]);
  return committed;
}

// 任务端点最近一次响应的 task 视图（页面轮询自动读取，expect.poll 轮询语义）
const f_lastTask = (f) => {
  const rs = f.requests('GET', f_TASK);
  const last = rs.at(-1);
  return last?.serverResponse?.json?.task || null;
};

/** 场景：声明目录下的 Python 用例按 python3 复验——收口提交 Tests/AppTests/regression_case.py
 *（scripts/tests/ 之外），项目设置已声明测试目录；点「重新核验」触发复验。预期核验通过、
 * verify.test.cmd 使用 python3、python3 替身收到该文件、用例进度识别为 2 条全过、node --test
 * 不再跑 .py。生产未实现：文件不进复验范围，verify.test 缺 python3 命令 → 红灯。
 * 单号 REQ-20261203-001（SPEC-01 / SPEC-02 / SPEC-05）。 */
test('SC-TR-01 声明目录下 Python 用例按 python3 复验并识别进度', async function test_SC_TR_01_声明目录下_Python_用例按_python3_复验并识别进度(t) {
  const nodeCalls = [];
  const pythonCalls = [];
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.mkdirSync('/mock/project/Tests/AppTests', { recursive: true });
      fs.writeFileSync(f_PY_ABS, f_PY_FIXTURE);
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        version: 1,
        testing: { testDirs: ['Tests/AppTests'] },
      }));
    },
    setup(env) {
      const committed = f_commitTestFiles(env, [f_PY_REL]);
      assert.equal(committed.status, 0, 'Python 用例应以含单号消息成功提交');
      f_setupCommands({ nodeCalls, pythonCalls });
    },
  });
  // 基线：触发前无核验结论、无任何测试命令调用
  assert.equal(i_confirmRecord(f).verify, null, '触发前不应有核验结论');
  assert.deepEqual(pythonCalls, [], '触发前不应有 python3 调用');
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: '重新核验应完成：() => f_lastTask(f)?.status' }).toBe('done');
  // 预期 1：核验通过，复验账本记录 python3 命令（生产未实现时账本缺测试运行或仍用 node → 红灯）
  const verify = i_confirmRecord(f).verify;
  assert.equal(f_lastTask(f).result.ok, true, `核验应通过：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
  assert.ok(verify?.test && !verify.test.skipped, `应实际运行测试复验：${JSON.stringify(verify)}`);
  assert.match(String(verify.test.cmd), /python3/, `复验命令应使用 python3：${verify.test.cmd}`);
  assert.match(String(verify.test.cmd), /regression_case\.py/, `复验命令应含用例文件：${verify.test.cmd}`);
  // 预期 2：python3 替身收到声明目录下的文件；node --test 不再收到 .py
  assert.equal(pythonCalls.length, 1, `应恰一次 python3 调用（实际 ${pythonCalls.length} 次）：${JSON.stringify(pythonCalls)}`);
  assert.ok(pythonCalls[0].some((a) => a.includes('regression_case.py')), `python3 参数应含用例文件：${JSON.stringify(pythonCalls[0])}`);
  const nodePy = nodeCalls.filter((argv) => argv.includes('--test') && argv.some((a) => String(a).endsWith('.py')));
  assert.deepEqual(nodePy, [], `node --test 不应再运行 .py 文件：${JSON.stringify(nodeCalls)}`);
  // 预期 3：Python unittest 进度被识别为 2 条用例、全部通过
  assert.equal(verify.test.cases.total, 2, `应识别 2 条用例：${JSON.stringify(verify.test.cases)}`);
  assert.equal(verify.test.cases.pass, 2, `2 条用例应全部通过：${JSON.stringify(verify.test.cases)}`);
  assert.equal(verify.test.cases.fail, 0, `不应有用例失败：${JSON.stringify(verify.test.cases)}`);
});

/** 场景：分组表之外的文件按「跳过并说明」处理——同单还提交了 tools/seed.sh（无运行器），
 * 复验不执行它、结果里列出被跳过文件与原因，整体不因此判失败也不判通过后隐瞒。
 * 生产未实现：脚本不在复验范围、账本无跳过说明 → 红灯。
 * 单号 REQ-20261203-001（SPEC-03）。 */
test('SC-TR-02 未知类型文件跳过并说明且不判失败', async function test_SC_TR_02_未知类型文件跳过并说明且不判失败(t) {
  const nodeCalls = [];
  const pythonCalls = [];
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.mkdirSync('/mock/project/Tests/AppTests', { recursive: true });
      fs.writeFileSync(f_PY_ABS, f_PY_FIXTURE);
      fs.mkdirSync('/mock/project/tools', { recursive: true });
      fs.writeFileSync('/mock/project/tools/seed.sh', '#!/bin/sh\necho seed\n');
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        version: 1,
        testing: { testDirs: ['Tests/AppTests'] },
      }));
    },
    setup(env) {
      const committed = f_commitTestFiles(env, [f_PY_REL, f_SH_REL]);
      assert.equal(committed.status, 0, 'Python 用例与脚本应以含单号消息成功提交');
      f_setupCommands({ nodeCalls, pythonCalls });
    },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: '重新核验应完成：() => f_lastTask(f)?.status' }).toBe('done');
  // 预期 1：核验通过（跳过不判失败），python3 组真实执行
  const verify = i_confirmRecord(f).verify;
  assert.equal(f_lastTask(f).result.ok, true, `核验应通过：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
  assert.ok(verify?.test && !verify.test.skipped, `应实际运行测试复验：${JSON.stringify(verify)}`);
  assert.match(String(verify.test.cmd), /python3/, `复验命令应使用 python3：${verify.test.cmd}`);
  assert.equal(pythonCalls.length, 1, `应恰一次 python3 调用：${JSON.stringify(pythonCalls)}`);
  // 预期 2：.sh 不被执行，结果里列出被跳过文件与原因（不隐瞒）
  assert.deepEqual(nodeCalls.filter((argv) => argv.some((a) => String(a).includes('seed.sh'))), [], '不应执行 .sh 文件');
  const dump = JSON.stringify(verify);
  assert.match(dump, /seed\.sh/, `复验结果应列出被跳过的文件：${dump.slice(0, 400)}`);
  assert.match(dump, /跳过/, '复验结果应说明跳过原因');
});

/** 场景：任务设置新增「测试运行器」分区（项目声明的测试目录等）——经设置 API 保存后重新
 * 读取原样返回，作为自动推断不出的回退依据。生产未实现：未知分区被忽略、读不回 → 红灯。
 * REQ-20261216-009 修订：分区新增 tsTestCommand 字段（TypeScript 测试命令，缺省空串=跟随清单
 * 推断），保存读回的归一形态随之扩列，期望对象同步补该字段（修订前该字段被静默丢弃、读不回）。
 * 单号 REQ-20261203-001（SPEC-01）。 */
test('SC-TR-03 项目声明的测试运行器设置保存后原样读回', async function test_SC_TR_03_项目声明的测试运行器设置保存后原样读回(t) {
  const f = await i_openBoard(t, {});
  const testing = {
    testDirs: ['Tests/AppTests', 'scripts/tests'],
    swiftTargets: ['AppTests'],
    scheme: 'CamMediaMan',
    destination: 'platform=iOS Simulator,name=iPhone 16',
    pythonCommand: 'python3',
    tsTestCommand: '',
  };
  // 输入：POST 保存带 testing 分区的设置
  const saved = await f.environment.http.request('POST', `/api/tasks/settings${f_PROJECT_Q}`, { testing });
  assert.equal(saved.status, 200, `保存应成功：${JSON.stringify(saved.json)}`);
  // 预期 1：保存响应回带 testing 分区
  assert.deepEqual(saved.json.settings?.testing, testing, `保存响应应回带 testing 分区：${JSON.stringify(saved.json.settings)}`);
  // 预期 2：重新读取原样返回（真实落盘，非仅回显请求体）
  const loaded = await f.environment.http.request('GET', `/api/tasks/settings${f_PROJECT_Q}`);
  assert.deepEqual(loaded.json.settings?.testing, testing, `声明应持久化并可读回：${JSON.stringify(loaded.json.settings)}`);
  // 预期 3：独立配置字段不被丢弃
  assert.equal(loaded.json.settings?.refine?.autoPlanAfterDone, false, '既有分区字段不得丢失');
});

/** 场景：普通 Python 脚本点单用例——无法精确选中用例时明确返回「此脚本不支持单用例运行」，
 * 不执行任何命令、不自动跑整文件。生产未实现：按 JS 解析报「扩展名与语言不符」 → 红灯。
 * 单号 REQ-20261203-001（SPEC-04）。 */
test('SC-TR-04 Python 脚本点单用例明确提示不支持且不执行命令', async function test_SC_TR_04_Python_脚本点单用例明确提示不支持且不执行命令(t) {
  const pythonCalls = [];
  const f = await i_openBoard(t, {
    seed(fs) {
      fs.mkdirSync('/mock/project/tests', { recursive: true });
      fs.writeFileSync('/mock/project/tests/regression_case.py', f_PY_FIXTURE);
    },
    setup() { f_setupCommands({ pythonCalls }); },
  });
  // 输入：单用例运行入口直调 Python 脚本
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, {
    path: 'tests/regression_case.py',
    method: 'RegressionCase::test_alpha',
  });
  // 预期 1：明确提示该脚本不支持单用例运行（生产现状报「扩展名与语言不符」→ 红灯）
  assert.equal(r.status, 400, `不支持单用例应拒绝：${JSON.stringify(r.json)}`);
  assert.match(String(r.json.error), /此脚本不支持单用例运行/, `错误口径应指向不支持单用例：${r.json.error}`);
  // 预期 2：不执行任何命令（不自动跑整文件）
  assert.deepEqual(pythonCalls, [], '不支持单用例时不应执行 python3');
});

/** 场景：显式「运行整个文件」操作——按文件类型选 python3 整文件运行并据实判定通过，
 * 不带单用例过滤参数。生产未实现：入口不认 wholeFile，仍按 JS 解析拒绝 → 红灯。
 * 单号 REQ-20261203-001（SPEC-04）。 */
// QA 补充轮（只增不改）：可配置的命令替身——支持自定义 Python 命令名、失败退出码与自定义
// stdout（FAILED 行 / 识别不了的格式），供 SC-TR-06 … SC-TR-11 使用；不触碰上方既有替身。
function f_setupCommandsExt({
  nodeExit = 0,
  pythonCommand = 'python3',
  pythonExit = 0,
  pythonStdout = 'test_alpha ... ok\ntest_beta ... ok\n',
  nodeCalls = [],
  pyCalls = [],
} = {}) {
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: nodeExit, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      nodeCalls.push([...argv]);
      proc.emit('exit', nodeExit, null);
      proc.emit('close', nodeExit, null);
    },
  });
  mgr.t_defineUserCommand('python3', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  mgr.t_defineUserCommand(pythonCommand, {
    i_runSync: () => ({ status: pythonExit, stdout: pythonStdout, stderr: '' }),
    i_run(argv, ctx, proc) {
      pyCalls.push([pythonCommand, ...argv]);
      if (pythonStdout) proc.stdout.write(pythonStdout);
      proc.emit('exit', pythonExit, null);
      proc.emit('close', pythonExit, null);
    },
  });
}

/** 场景：SPEC-02 失败分支——Python 组退出码非 0（用例行 `test_beta ... FAILED`）时核验
 * 失败，失败结果写明是哪一组、哪条命令（groups 组级明细带 runner / cmd），tail 保留输出
 * 尾部，失败行计入用例失败数。
 * 单号 REQ-20261203-001（SPEC-02）。 */
test('SC-TR-06 Python 组失败时核验失败并写明组与命令', async function test_SC_TR_06_Python_组失败时核验失败并写明组与命令(t) {
  const nodeCalls = [];
  const pyCalls = [];
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.mkdirSync('/mock/project/Tests/AppTests', { recursive: true });
      fs.writeFileSync(f_PY_ABS, f_PY_FIXTURE);
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        version: 1,
        testing: { testDirs: ['Tests/AppTests'] },
      }));
    },
    setup(env) {
      const committed = f_commitTestFiles(env, [f_PY_REL]);
      assert.equal(committed.status, 0, 'Python 用例应以含单号消息成功提交');
      f_setupCommandsExt({ nodeExit: 0, pythonExit: 1, pythonStdout: 'test_alpha ... ok\ntest_beta ... FAILED\n', nodeCalls, pyCalls });
    },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: '重新核验应完成：() => f_lastTask(f)?.status' }).toBe('done');
  // 预期 1：核验失败（退出码非 0 不算通过）
  const verify = i_confirmRecord(f).verify;
  assert.equal(f_lastTask(f).result.ok, false, `非 0 退出码应判核验失败：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
  assert.ok(verify?.test && !verify.test.skipped, `应实际运行测试复验：${JSON.stringify(verify)}`);
  assert.equal(verify.test.ok, false, `Python 组失败时复验不应判通过：${JSON.stringify(verify.test)}`);
  assert.equal(verify.test.exitCode, 1, `失败退出码应如实记录：${JSON.stringify(verify.test)}`);
  // 预期 2：失败文案写明是哪一组、哪条命令（组级明细含 runner 与 cmd）
  assert.match(String(verify.test.cmd), /python3.*regression_case\.py/, `复验命令应含组命令：${verify.test.cmd}`);
  const pyGroup = (verify.test.groups || []).find((g) => g.runner === 'python3');
  assert.ok(pyGroup, `应有 python3 组级明细：${JSON.stringify(verify.test.groups)}`);
  assert.equal(pyGroup.ok, false, `失败组应标记不通过：${JSON.stringify(pyGroup)}`);
  assert.match(String(pyGroup.cmd), /regression_case\.py/, `失败组应带命令：${JSON.stringify(pyGroup)}`);
  // 预期 3：tail 保留输出尾部（不隐瞒证据）
  assert.ok(String(verify.test.tail || '').includes('FAILED'), `tail 应保留失败输出：${verify.test.tail}`);
  // 预期 4：失败行计入失败用例
  assert.equal(verify.test.cases.fail, 1, `FAILED 行应计为失败用例：${JSON.stringify(verify.test.cases)}`);
});

/** 场景：SPEC-01 声明消费半边——项目声明的 Python 命令（testing.pythonCommand）被复验
 * 消费：声明 `py3custom` 时复验以该命令运行 .py，默认 python3 不再被调用。
 * 单号 REQ-20261203-001（SPEC-01 / SPEC-02）。 */
test('SC-TR-07 声明的 Python 命令被复验消费', async function test_SC_TR_07_声明的_Python_命令被复验消费(t) {
  const nodeCalls = [];
  const pyCalls = [];
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.mkdirSync('/mock/project/Tests/AppTests', { recursive: true });
      fs.writeFileSync(f_PY_ABS, f_PY_FIXTURE);
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        version: 1,
        testing: { testDirs: ['Tests/AppTests'], pythonCommand: 'py3custom' },
      }));
    },
    setup(env) {
      const committed = f_commitTestFiles(env, [f_PY_REL]);
      assert.equal(committed.status, 0, 'Python 用例应以含单号消息成功提交');
      f_setupCommandsExt({ pythonCommand: 'py3custom', pythonExit: 0, nodeCalls, pyCalls });
    },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: '重新核验应完成：() => f_lastTask(f)?.status' }).toBe('done');
  // 预期 1：核验通过，命令用声明的 py3custom 而非默认 python3
  const verify = i_confirmRecord(f).verify;
  assert.equal(f_lastTask(f).result.ok, true, `核验应通过：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
  assert.match(String(verify?.test?.cmd), /py3custom/, `复验命令应使用声明的 Python 命令：${verify?.test?.cmd}`);
  // 预期 2：py3custom 恰一次调用且收到用例文件；默认 python3 零调用
  assert.equal(pyCalls.length, 1, `应恰一次 py3custom 调用（实际 ${pyCalls.length} 次）：${JSON.stringify(pyCalls)}`);
  assert.ok(pyCalls[0].some((a) => a.includes('regression_case.py')), `py3custom 参数应含用例文件：${JSON.stringify(pyCalls[0])}`);
  assert.equal(nodeCalls.filter((argv) => argv[0] === 'py3custom').length, 0, '声明命令不应由 node 承担');
});

/** 场景：SPEC-05 失败行识别——unittest 输出 `test_beta ... FAIL` 计为失败用例：
 * cases.total=2、pass=1、fail=1，整体核验据实判失败。
 * 单号 REQ-20261203-001（SPEC-05 / SPEC-02）。 */
test('SC-TR-08 Python FAILED 行计为失败用例', async function test_SC_TR_08_Python_FAILED_行计为失败用例(t) {
  const nodeCalls = [];
  const pyCalls = [];
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.mkdirSync('/mock/project/Tests/AppTests', { recursive: true });
      fs.writeFileSync(f_PY_ABS, f_PY_FIXTURE);
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        version: 1,
        testing: { testDirs: ['Tests/AppTests'] },
      }));
    },
    setup(env) {
      const committed = f_commitTestFiles(env, [f_PY_REL]);
      assert.equal(committed.status, 0, 'Python 用例应以含单号消息成功提交');
      f_setupCommandsExt({ pythonExit: 1, pythonStdout: 'test_alpha ... ok\ntest_beta ... FAIL\n', nodeCalls, pyCalls });
    },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: '重新核验应完成：() => f_lastTask(f)?.status' }).toBe('done');
  // 预期：1 过 1 败，汇总与整体结论一致
  const verify = i_confirmRecord(f).verify;
  assert.equal(verify?.test?.cases?.total, 2, `应识别 2 条用例：${JSON.stringify(verify?.test?.cases)}`);
  assert.equal(verify?.test?.cases?.pass, 1, `ok 行应计为通过：${JSON.stringify(verify?.test?.cases)}`);
  assert.equal(verify?.test?.cases?.fail, 1, `FAIL 行应计为失败：${JSON.stringify(verify?.test?.cases)}`);
  assert.equal(f_lastTask(f).result.ok, false, `有用例失败时核验应失败：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
});

/** 场景：SPEC-05 不伪造口径——Python 输出为识别不了的格式（`ran 2 tests / OK` 摘要式）
 * 时不伪造用例条数：cases.total 为 0，只给整体结论（退出码 0 判通过）。
 * 单号 REQ-20261203-001（SPEC-05）。 */
test('SC-TR-09 识别不了的输出不伪造用例条数', async function test_SC_TR_09_识别不了的输出不伪造用例条数(t) {
  const nodeCalls = [];
  const pyCalls = [];
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.mkdirSync('/mock/project/Tests/AppTests', { recursive: true });
      fs.writeFileSync(f_PY_ABS, f_PY_FIXTURE);
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        version: 1,
        testing: { testDirs: ['Tests/AppTests'] },
      }));
    },
    setup(env) {
      const committed = f_commitTestFiles(env, [f_PY_REL]);
      assert.equal(committed.status, 0, 'Python 用例应以含单号消息成功提交');
      f_setupCommandsExt({ pythonExit: 0, pythonStdout: 'ran 2 tests\n\nOK\n', nodeCalls, pyCalls });
    },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: '重新核验应完成：() => f_lastTask(f)?.status' }).toBe('done');
  // 预期：整体结论照退出码判定；用例条数不伪造（total 0）
  const verify = i_confirmRecord(f).verify;
  assert.equal(f_lastTask(f).result.ok, true, `退出码 0 应判通过：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
  assert.ok(verify?.test && !verify.test.skipped, `应实际运行测试复验：${JSON.stringify(verify)}`);
  assert.equal(verify.test.cases.total, 0, `识别不了的格式不得伪造用例条数：${JSON.stringify(verify.test.cases)}`);
  assert.equal(verify.test.cases.fail, 0, `不得伪造失败用例：${JSON.stringify(verify.test.cases)}`);
});

/** 场景：SPEC-02 混合分组——同单涉及 scripts/tests 下 .mjs 与声明目录 .py 时各用各组
 * 运行器依序执行（node 组在前），两组命令都记录进 cmd 与 groups，Node 现状行为不变。
 * 单号 REQ-20261203-001（SPEC-02）。 */
test('SC-TR-10 JS 与 Python 两组各用运行器并按序记录', async function test_SC_TR_10_JS_与_Python_两组各自运行器并按序记录(t) {
  const nodeCalls = [];
  const pyCalls = [];
  const jsRel = 'scripts/tests/ui/sample_case.test.mjs';
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.mkdirSync('/mock/project/scripts/tests/ui', { recursive: true });
      fs.writeFileSync(`/mock/project/${jsRel}`, "import { test } from 'node:test';\n\ntest('sample', () => {});\n");
      fs.mkdirSync('/mock/project/Tests/AppTests', { recursive: true });
      fs.writeFileSync(f_PY_ABS, f_PY_FIXTURE);
      fs.mkdirSync(`${i_BOARD_ROOT}/runtime/tasks`, { recursive: true });
      fs.writeFileSync(`${i_BOARD_ROOT}/runtime/tasks/settings.json`, JSON.stringify({
        version: 1,
        testing: { testDirs: ['Tests/AppTests'] },
      }));
    },
    setup(env) {
      const committed = f_commitTestFiles(env, [jsRel, f_PY_REL]);
      assert.equal(committed.status, 0, 'JS 与 Python 用例应以含单号消息成功提交');
      f_setupCommandsExt({ nodeExit: 0, pythonExit: 0, nodeCalls, pyCalls });
    },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: '重新核验应完成：() => f_lastTask(f)?.status' }).toBe('done');
  // 预期 1：核验通过，两组依序执行（node 在前、python3 在后），命令都记录
  const verify = i_confirmRecord(f).verify;
  assert.equal(f_lastTask(f).result.ok, true, `核验应通过：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
  const groups = verify?.test?.groups || [];
  assert.equal(groups.length, 2, `应有 node 与 python3 两组：${JSON.stringify(groups)}`);
  assert.equal(groups[0].runner, 'node', `node 组应在前：${JSON.stringify(groups)}`);
  assert.equal(groups[1].runner, 'python3', `python3 组应在后：${JSON.stringify(groups)}`);
  assert.ok(String(verify.test.cmd).includes('&&'), `汇总命令应以 && 连接各组：${verify.test.cmd}`);
  // 预期 2：各替身恰一次调用且各收到本组文件
  assert.equal(nodeCalls.filter((argv) => argv.includes('--test')).length, 1, `node 组应恰一次调用：${JSON.stringify(nodeCalls)}`);
  assert.ok(nodeCalls.some((argv) => argv.some((a) => String(a).endsWith('sample_case.test.mjs'))), `node 应收到 JS 用例：${JSON.stringify(nodeCalls)}`);
  assert.equal(pyCalls.length, 1, `python3 组应恰一次调用：${JSON.stringify(pyCalls)}`);
  assert.ok(pyCalls[0].some((a) => a.includes('regression_case.py')), `python3 参数应含用例文件：${JSON.stringify(pyCalls[0])}`);
});

/** 场景：SPEC-04 据实判定半边——显式「运行整个文件」时 Python 脚本失败（退出码 1）应判
 * 不通过并回传退出码，不假通过。单号 REQ-20261203-001（SPEC-04）。 */
test('SC-TR-11 整文件运行失败据实判不通过', async function test_SC_TR_11_整文件运行失败据实判不通过(t) {
  const pyCalls = [];
  const f = await i_openBoard(t, {
    seed(fs) {
      fs.mkdirSync('/mock/project/tests', { recursive: true });
      fs.writeFileSync('/mock/project/tests/regression_case.py', f_PY_FIXTURE);
    },
    setup() { f_setupCommandsExt({ pythonExit: 1, pythonStdout: 'FAILED (failures=1)\n', pyCalls }); },
  });
  // 输入：带 wholeFile 标记的整文件运行
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, {
    path: 'tests/regression_case.py',
    method: 'RegressionCase::test_alpha',
    wholeFile: true,
  });
  // 预期：运行完成但据实判不通过，退出码如实回传；命令仍为 python3 整文件形态
  assert.equal(r.status, 200, `整文件运行应完成（不通过也是完成）：${JSON.stringify(r.json)}`);
  assert.equal(r.json.passed, false, `退出码 1 应判不通过：${JSON.stringify(r.json)}`);
  assert.equal(r.json.exitCode, 1, `失败退出码应如实回传：${JSON.stringify(r.json)}`);
  assert.match(String(r.json.command), /^python3/, `应使用 python3 运行：${r.json.command}`);
  assert.doesNotMatch(String(r.json.command), /--test-name-pattern/, '整文件运行不应带单用例过滤参数');
  assert.equal(pyCalls.length, 1, `应恰一次 python3 调用：${JSON.stringify(pyCalls)}`);
});

/** 场景：显式「运行整个文件」操作——按文件类型选 python3 整文件运行并据实判定通过，
 * 不带单用例过滤参数。生产未实现：入口不认 wholeFile，仍按 JS 解析拒绝 → 红灯。
 * 单号 REQ-20261203-001（SPEC-04）。 */
test('SC-TR-05 显式运行整个文件按类型选择 python3', async function test_SC_TR_05_显式运行整个文件按类型选择_python3(t) {
  const pythonCalls = [];
  const f = await i_openBoard(t, {
    seed(fs) {
      fs.mkdirSync('/mock/project/tests', { recursive: true });
      fs.writeFileSync('/mock/project/tests/regression_case.py', f_PY_FIXTURE);
    },
    setup() { f_setupCommands({ pythonCalls }); },
  });
  // 输入：带 wholeFile 标记的整文件运行
  const r = await f.environment.http.request('POST', `/api/testing/case-run${f_PROJECT_Q}`, {
    path: 'tests/regression_case.py',
    method: 'RegressionCase::test_alpha',
    wholeFile: true,
  });
  // 预期 1：运行成功且判定通过
  assert.equal(r.status, 200, `整文件运行应成功：${JSON.stringify(r.json)}`);
  assert.equal(r.json.passed, true, `python3 整文件运行应通过：${JSON.stringify(r.json)}`);
  // 预期 2：命令使用 python3 且不带单用例过滤参数
  assert.match(String(r.json.command), /^python3/, `应使用 python3 运行：${r.json.command}`);
  assert.doesNotMatch(String(r.json.command), /--test-name-pattern/, '整文件运行不应带单用例过滤参数');
  assert.equal(pythonCalls.length, 1, `应恰一次 python3 调用：${JSON.stringify(pythonCalls)}`);
});
