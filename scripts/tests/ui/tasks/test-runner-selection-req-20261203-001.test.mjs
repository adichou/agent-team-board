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
 * 单号 REQ-20261203-001（SPEC-01）。 */
test('SC-TR-03 项目声明的测试运行器设置保存后原样读回', async function test_SC_TR_03_项目声明的测试运行器设置保存后原样读回(t) {
  const f = await i_openBoard(t, {});
  const testing = {
    testDirs: ['Tests/AppTests', 'scripts/tests'],
    swiftTargets: ['AppTests'],
    scheme: 'CamMediaMan',
    destination: 'platform=iOS Simulator,name=iPhone 16',
    pythonCommand: 'python3',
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
