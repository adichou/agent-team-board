// REQ-20261203-001 测试复验按文件类型选择运行器：浏览器黑盒红灯用例（lite 链：真实页面 +
// 生产前后端，环境边界经 litenvi-node 用户命令替身控制 python3 / node 的调用账本）。
// REQ-20261218-001 修订：Python 运行器随「删除 Python 命令配置」一并下线（.py 一律按
// 「没有对应运行器」跳过并说明，不执行任何命令）——原 Python 执行类用例（SC-TR-01、
// SC-TR-04 ～ SC-TR-09、SC-TR-11）随该单 SPEC-02 作废删除；SC-TR-02、SC-TR-03、SC-TR-10
// 按下线后的行为修订（.py 进跳过清单、设置分区不再含 pythonCommand、混合涉及文件只运行
// JS 组）。修订后的用例仍是 REQ-20261203-001 分组选择行为的回归口径。
// BUG-20261217-019 修订：测试目录改为统一解析（项目配置声明与任务设置声明取并集，都解析不到
// 才回落 scripts/tests 缺省）——显式声明存在时旧缺省目录不再自动计入，SC-TR-10 场景里的 JS
// 文件目录改为在任务设置中一并显式声明，「混合涉及文件只运行 JS 组」的断言口径不变。
// 覆盖面：声明测试目录被复验消费、范围外与无运行器文件跳过并说明且不判失败（SC-TR-02）；
// 任务设置「测试运行器」分区保存读回（SC-TR-03）；混合涉及文件只运行 JS 组（SC-TR-10）。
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

// unittest 夹具：被 node --test 当 JavaScript 解析必然语法错误（Python 运行器下线后 .py
// 只应出现在跳过清单，绝不该进 node --test）。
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

// 命令替身：npm 即时成功（防旧实现透传真实 npm）；node 记录 argv 后成功结束；python3 只
// 记录调用账本（Python 运行器下线后不应有任何调用，账本即证据）。
function f_setupCommands({ nodeCalls = [], pythonCalls = [] } = {}) {
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      nodeCalls.push([...argv]);
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
  mgr.t_defineUserCommand('python3', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      pythonCalls.push([...argv]);
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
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

/** 场景：声明测试目录被复验消费、无运行器文件跳过并说明且不判失败——同单涉及声明目录下的
 * regression_case.py 与范围外的 tools/seed.sh。Python 运行器下线（REQ-20261218-001）后两者
 * 都没有对应运行器：不执行任何命令（python3 零调用、node 不收 .py / .sh），复验结果里逐个
 * 列出被跳过文件与原因，整体不因此判失败。
 * REQ-20261203-001（SPEC-03）登记、REQ-20261218-001（SPEC-02）修订：原预期「python3 组真实
 * 执行」随 Python 运行器下线作废，改为「.py 与 .sh 一样按无对应运行器跳过并说明」。
 * 输入：【数据】任务设置声明测试目录，涉及声明目录下的 .py 与范围外 .sh（均无对应运行器）；
 * 【界面】点「重新核验」。
 * 预期：不执行任何命令（python3 零调用、node 不收 .py / .sh）；复验结果逐个列出被跳过文件与
 * 「没有对应运行器」原因；跳过不判失败（核验整体通过）。
 * 单号：REQ-20261203-001（SPEC-03）；REQ-20261218-001（SPEC-02 修订）。 */
test('SC-TR-02 无运行器文件跳过并说明且不判失败', async function test_SC_TR_02_无运行器文件跳过并说明且不判失败(t) {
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
  // 基线：触发前无任何 python3 调用
  assert.deepEqual(pythonCalls, [], '触发前不应有 python3 调用');
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: '重新核验应完成：() => f_lastTask(f)?.status' }).toBe('done');
  // 预期 1：没有任何运行器组被执行——python3 零调用（Python 运行器已下线），node 不收 .py / .sh
  const verify = i_confirmRecord(f).verify;
  assert.deepEqual(pythonCalls, [], `Python 运行器下线后不应有 python3 调用：${JSON.stringify(pythonCalls)}`);
  assert.deepEqual(nodeCalls.filter((argv) => argv.some((a) => String(a).endsWith('.py') || String(a).includes('seed.sh'))), [], 'node 不应执行 .py / .sh 文件');
  // 预期 2：两个文件都进跳过清单并带「跳过 / 没有对应运行器」原因（不隐瞒、不冒充执行）
  const dump = JSON.stringify(verify);
  assert.match(dump, /regression_case\.py/, `复验结果应列出被跳过的 .py 文件：${dump.slice(0, 500)}`);
  assert.match(dump, /seed\.sh/, `复验结果应列出被跳过的 .sh 文件：${dump.slice(0, 500)}`);
  assert.match(dump, /跳过/, '复验结果应说明跳过原因');
  assert.match(dump, /没有对应运行器/, '跳过原因应写明没有对应运行器');
  // 预期 3：跳过不判失败——复验整体结论不受跳过影响
  assert.equal(f_lastTask(f).result.ok, true, `跳过不应判核验失败：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
});

/** 场景：任务设置新增「测试运行器」分区（项目声明的测试目录等）——经设置 API 保存后重新
 * 读取原样返回，作为自动推断不出的回退依据。生产未实现：未知分区被忽略、读不回 → 红灯。
 * REQ-20261216-009 修订：分区新增 tsTestCommand 字段（TypeScript 测试命令，缺省空串=跟随清单
 * 推断），保存读回的归一形态随之扩列，期望对象同步补该字段（修订前该字段被静默丢弃、读不回）。
 * REQ-20261218-001 修订（SPEC-01）：pythonCommand 字段随「删除 Python 命令配置」从分区移除——
 * 保存载荷与期望读回形态都不再含该字段。
 * 输入：【接口】POST /api/tasks/settings 保存测试运行器分区（不含 pythonCommand）后 GET 读回。
 * 预期：保存响应原样回带分区（无 pythonCommand）；重新读取原样返回（真实落盘）；既有独立
 * 配置字段不丢失。
 * 单号：REQ-20261203-001（SPEC-01）。 */
test('SC-TR-03 项目声明的测试运行器设置保存后原样读回', async function test_SC_TR_03_项目声明的测试运行器设置保存后原样读回(t) {
  const f = await i_openBoard(t, {});
  const testing = {
    testDirs: ['Tests/AppTests', 'tests/ui'],
    swiftTargets: ['AppTests'],
    tsTestCommand: '',
  };
  // 输入：保存测试运行器分区（不含 pythonCommand——该字段已随 REQ-20261218-001 删除）
  const saved = await f.environment.http.request('POST', `/api/tasks/settings${f_PROJECT_Q}`, { testing });
  assert.equal(saved.status, 200, `保存应成功：${JSON.stringify(saved.json)}`);
  // 预期 1：保存响应回带 testing 分区且不含 pythonCommand
  assert.deepEqual(saved.json.settings?.testing, testing, `保存响应应原样回带分区（无 pythonCommand）：${JSON.stringify(saved.json.settings)}`);
  // 预期 2：重新读取原样返回（真实落盘，非仅回显请求体）
  const loaded = await f.environment.http.request('GET', `/api/tasks/settings${f_PROJECT_Q}`);
  assert.deepEqual(loaded.json.settings?.testing, testing, `声明应持久化并可读回：${JSON.stringify(loaded.json.settings)}`);
  // 预期 3：独立配置字段不被丢弃
  assert.equal(loaded.json.settings?.refine?.autoPlanAfterDone, false, '既有分区字段不得丢失');
});

/** 场景：混合分组（REQ-20261218-001 修订）——同单涉及声明目录 scripts/tests/ui 下 .mjs 与另
 * 一声明目录 Tests/AppTests 下 .py 时只运行 node 组（node 组恰一次调用、只收 JS 文件）；.py
 * 按「没有对应运行器」进跳过清单并写明文件，不执行任何命令。
 * 单号 REQ-20261203-001（SPEC-02）登记、REQ-20261218-001（SPEC-02）修订：原预期「python3 组
 * 在后执行」随 Python 运行器下线作废。
 * BUG-20261217-019 修订：测试目录统一解析后，显式声明存在时旧缺省目录 scripts/tests 不再自动
 * 计入（该单 README SPEC-01/03 确认口径）——.mjs 所在目录改为在任务设置中一并显式声明，
 * 「混合涉及文件只运行 JS 组、.py 进跳过清单」的分组回归意图不变。
 * 输入：【数据】两个声明测试目录分别含 .mjs 与 .py 的涉及文件；【界面】点「重新核验」。
 * 预期：只有 node 一个命令组且恰一次调用、只收 JS 用例；python3 零调用；.py 进跳过清单并
 * 写明「没有对应运行器」。
 * 单号：REQ-20261203-001（SPEC-02）；REQ-20261218-001（SPEC-02 修订）。 */
test('SC-TR-10 混合涉及文件只运行 JS 组且 .py 进跳过清单', async function test_SC_TR_10_混合涉及文件只运行_JS_组且_py_进跳过清单(t) {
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
        // BUG-20261217-019 起：显式声明存在时旧缺省目录不再自动计入，两个涉及目录都显式声明
        testing: { testDirs: ['Tests/AppTests', 'scripts/tests/ui'] },
      }));
    },
    setup(env) {
      const committed = f_commitTestFiles(env, [jsRel, f_PY_REL]);
      assert.equal(committed.status, 0, 'JS 与 Python 文件应以含单号消息成功提交');
      f_setupCommands({ nodeCalls, pythonCalls: pyCalls });
    },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: '重新核验应完成：() => f_lastTask(f)?.status' }).toBe('done');
  // 预期 1：核验通过，只有 node 一组（Python 运行器已下线，不再有 python3 组）
  const verify = i_confirmRecord(f).verify;
  assert.equal(f_lastTask(f).result.ok, true, `核验应通过：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
  const groups = (verify?.test?.groups || []).filter((g) => g.runner !== undefined);
  assert.equal(groups.length, 1, `应只有 node 一个命令组：${JSON.stringify(groups)}`);
  assert.equal(groups[0].runner, 'node', `唯一组应为 node 组：${JSON.stringify(groups)}`);
  // 预期 2：node 组恰一次调用且只收 JS 用例；python3 零调用
  assert.equal(nodeCalls.filter((argv) => argv.includes('--test')).length, 1, `node 组应恰一次调用：${JSON.stringify(nodeCalls)}`);
  assert.ok(nodeCalls.some((argv) => argv.some((a) => String(a).endsWith('sample_case.test.mjs'))), `node 应收到 JS 用例：${JSON.stringify(nodeCalls)}`);
  assert.deepEqual(nodeCalls.filter((argv) => argv.some((a) => String(a).endsWith('.py'))), [], `node 不应运行 .py：${JSON.stringify(nodeCalls)}`);
  assert.deepEqual(pyCalls, [], `Python 运行器下线后不应有 python3 调用：${JSON.stringify(pyCalls)}`);
  // 预期 3：.py 进跳过清单并写明「没有对应运行器」
  const dump = JSON.stringify(verify);
  assert.match(dump, /regression_case\.py/, `复验结果应列出被跳过的 .py 文件：${dump.slice(0, 500)}`);
  assert.match(dump, /没有对应运行器/, '跳过原因应写明没有对应运行器');
});
