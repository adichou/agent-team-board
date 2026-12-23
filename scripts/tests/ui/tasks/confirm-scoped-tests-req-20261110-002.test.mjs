// REQ-20261110-002 「待人工确认」闭环只运行本单涉及用例：浏览器黑盒用例（lite 链，真实页面 +
// 生产前后端，环境边界经 litenvi-node：npm / node 用户命令注入替身控制命令调用与退出码）。
// 覆盖面：重新核验只运行本单涉及用例且不再调用 npm test（SPEC-02/01）；确认并继续补交后的
// 测试复验同口径（已提交与补交的测试文件并集，SPEC-03）；无涉及用例时跳过测试复验且不阻断
// 核验（SPEC-04）；涉及用例运行失败仍按既有模板拦截确认（SPEC-05）。超时/中断/多实例等既有
// 异常面由 verify-async / confirm-multi-instance 既有用例承载，本文件不重复。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_CONFIRM_ID, i_confirmRecord, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';

const f_TASK = `/api/confirms/${i_CONFIRM_ID}/task`;
const f_SCOPED_TEST = 'scripts/tests/mock-scoped.test.mjs';
const f_PENDING_TEST = 'scripts/tests/mock-pending.test.mjs';

// 任务端点最近一次响应的 task 视图（页面轮询自动读取，expect.poll 轮询语义）
const f_lastTask = (f) => {
  const rs = f.requests('GET', f_TASK);
  const last = rs.at(-1);
  return last?.serverResponse?.json?.task || null;
};

// 命令装配：npm 与 node 双替身——node 替身记录每次调用的 argv（本单断言主对象）；npm 替身
// 即时成功（防旧实现透传真实 npm 拖挂用例；新实现下不应被调用，调用数即「是否仍全量」证据）。
// nodeCalls 供断言读取；返回的 npm 调用计数读 liteChildProcess.t_calls 过滤。
function f_setupCommands(nodeExit = 0, nodeCalls = []) {
  mgr.t_defineUserCommand('npm', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) { proc.emit('exit', 0, null); proc.emit('close', 0, null); },
  });
  mgr.t_defineUserCommand('node', {
    i_runSync: () => ({ status: 0, stdout: '', stderr: '' }),
    i_run(argv, ctx, proc) {
      nodeCalls.push([...argv]);
      proc.emit('exit', nodeExit, null); proc.emit('close', nodeExit, null);
    },
  });
}

// 在 setup 阶段把涉及测试文件以含单号消息提交入库（模拟本单收口 test 组提交）——
// 先改写内容再提交，保证产生真实变更（seed 阶段写入的文件已被测试仓库基线提交收纳）。
function f_commitScopedTest(env) {
  env.fs.writeTextFile(`/mock/project/${f_SCOPED_TEST}`, "import { test } from 'node:test';\ntest('涉及用例（收口提交版）', () => {});\n");
  const added = env.git.i_run(['add', '--', f_SCOPED_TEST]);
  const committed = env.git.i_run(['commit', '-m', `test: 涉及用例 ${i_CONFIRM_ID}`]);
  return { added, committed };
}

// spawn 调用账本中指定命令的调用数（npm 是否仍被调用 = 是否仍走全量的直接证据）
const f_spawnCount = (command) => liteChildProcess.t_calls().filter((c) => c.command === command).length;

/**
 * 场景：重新核验只运行本单涉及用例——本单收口已提交一个测试文件（git 历史含单号提交），
 * 候选路径已清零，点「重新核验」触发测试复验；命令层只应执行 node --test <涉及文件>，
 * 不再调用 npm test（全量），落账 verify.test.cmd 为实际命令。
 * 输入：【文件】开发确认种子 + 已入库的涉及测试文件（提交消息含单号）；【命令】npm/node 替身；
 * 【界面】点「重新核验」。
 * 预期：任务 done 且核验通过；node 替身收到 --test 与涉及文件、无全量 glob；npm 调用数为 0；
 * verify.test.cmd 含 node --test 与文件名。
 * 单号 REQ-20261110-002（SPEC-02 / SPEC-01）。
 * 单号：REQ-20261110-002。 */
test('SC-CF-01 重新核验只运行本单涉及用例', async function test_SC_CF_01_重新核验只运行本单涉及用例(t) {
  const nodeCalls = [];
  let prepared;
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.writeFileSync(`/mock/project/${f_SCOPED_TEST}`, "import { test } from 'node:test';\ntest('涉及用例', () => {});\n");
    },
    setup(env) { prepared = f_commitScopedTest(env); f_setupCommands(0, nodeCalls); },
  });
  // 预期 0：历史涉及文件已实际提交，准备阶段不隐藏断言
  assert.equal(prepared.added.status, 0, '初始涉及文件应成功暂存');
  assert.equal(prepared.committed.status, 0, '初始涉及文件应以含单号消息成功提交');
  // 基线：触发前无核验结论、无任何测试命令调用
  assert.equal(i_confirmRecord(f).verify, null, '触发前不应有核验结论');
  assert.equal(f_spawnCount('node'), 0, '触发前不应有 node --test 调用');
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: "SC-CF-01 重新核验只运行本单涉及用例：() => f_lastTask(f)?.status" }).toBe('done');
  // 预期 1：核验通过（涉及用例替身退出码 0），结论落账
  assert.equal(f_lastTask(f).result.ok, true, `核验应通过：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
  await expect.poll(() => i_confirmRecord(f).verify?.ok, { timeout: 15_000, message: "核验通过（涉及用例替身退出码 0），结论落账：() => i_confirmRecord(f).verify?.ok" }).toBe(true);
  // 预期 2：只运行涉及用例——node 替身恰收到一次 --test 调用，参数含涉及文件、无全量 glob 形态
  const testRuns = nodeCalls.filter((argv) => argv.includes('--test'));
  assert.equal(testRuns.length, 1, `应恰一次 node --test 调用（实际 ${testRuns.length} 次）：${JSON.stringify(nodeCalls)}`);
  assert.deepEqual(testRuns[0], ['--test', f_SCOPED_TEST], '重新核验参数应只有 --test 与本单涉及文件');
  assert.ok(!testRuns[0].some((a) => a.includes('**')), `不应携带全量 glob 参数：${JSON.stringify(testRuns[0])}`);
  // 预期 3：不再调用 npm（全量口径退役的直接证据）
  assert.equal(f_spawnCount('npm'), 0, `不应再调用 npm test（实际 ${f_spawnCount('npm')} 次）`);
  // 预期 4：落账 verify.test 保留实际命令与通过结论（独立持久化事实）
  const testRec = i_confirmRecord(f).verify.test;
  assert.equal(testRec.ok, true, '涉及用例通过应记录 ok=true');
  assert.ok(String(testRec.cmd).includes('node --test'), `cmd 应为实际命令：${testRec.cmd}`);
  assert.ok(String(testRec.cmd).includes(f_SCOPED_TEST), `cmd 应含涉及文件名：${testRec.cmd}`);
});

/**
 * 场景：确认并继续只运行本单涉及用例——工作区另有未入库的本单测试文件（确认候选），
 * 点「确认并继续」后授权补交入库（提交消息含单号），测试复验只运行「已提交 + 补交」的
 * 测试文件并集，不再全量；确认成功 resolved、挂起闭环语义不变。
 * 输入：【文件】种子 + 已入库涉及文件 + 候选未入库测试文件（?? 状态）；【命令】npm/node 替身；
 * 【界面】点「确认并继续」。
 * 预期：记录 resolved；node 替身恰一次 --test 调用且包含两个涉及文件；npm 调用数为 0。
 * 单号 REQ-20261110-002（SPEC-03 / SPEC-01）。
 * 单号：REQ-20261110-002。 */
test('SC-CF-02 确认并继续补交后只运行涉及用例', async function test_SC_CF_02_确认并继续补交后只运行涉及用例(t) {
  const nodeCalls = [];
  let prepared;
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [`?? ${f_PENDING_TEST}`],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.writeFileSync(`/mock/project/${f_SCOPED_TEST}`, "import { test } from 'node:test';\ntest('已提交涉及用例', () => {});\n");
      fs.writeFileSync(`/mock/project/${f_PENDING_TEST}`, "import { test } from 'node:test';\ntest('补交涉及用例', () => {});\n");
    },
    setup(env) { prepared = f_commitScopedTest(env); f_setupCommands(0, nodeCalls); },
  });
  // 预期 0：历史涉及文件已实际提交，准备阶段不隐藏断言
  assert.equal(prepared.added.status, 0, '初始涉及文件应成功暂存');
  assert.equal(prepared.committed.status, 0, '初始涉及文件应以含单号消息成功提交');
  // 基线：触发前记录保持挂起、无测试命令调用
  assert.equal(i_confirmRecord(f).state, 'waiting', '触发前应为挂起');
  assert.equal(f_spawnCount('node'), 0, '触发前不应有 node --test 调用');
  // 输入：点「确认并继续」（指纹核验 → 授权补交 → 测试复验 → 恢复）
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：确认闭环成功——补交后测试复验通过，记录 resolved
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 20_000, message: "SC-CF-02 确认并继续补交后只运行涉及用例：() => i_confirmRecord(f).state" }).toBe('resolved');
  // 预期 2：测试复验只运行涉及用例并集——已提交与补交的测试文件都在参数中
  const testRuns = nodeCalls.filter((argv) => argv.includes('--test'));
  assert.equal(testRuns.length, 1, `应恰一次 node --test 调用（实际 ${testRuns.length} 次）：${JSON.stringify(nodeCalls)}`);
  assert.ok(testRuns[0].includes(f_SCOPED_TEST), `已提交涉及文件应在参数中：${JSON.stringify(testRuns[0])}`);
  assert.ok(testRuns[0].includes(f_PENDING_TEST), `补交涉及文件应在参数中：${JSON.stringify(testRuns[0])}`);
  assert.deepEqual(testRuns[0].slice(1).sort(), [f_PENDING_TEST, f_SCOPED_TEST].sort(), '涉及文件应取去重并集，不得夹带其他文件');
  // 预期 3：不再调用 npm（全量口径退役）
  assert.equal(f_spawnCount('npm'), 0, `不应再调用 npm test（实际 ${f_spawnCount('npm')} 次）`);
  // 预期 4：落账 cmd 为实际命令（页面「测试输出」数据源）
  assert.ok(String(i_confirmRecord(f).verify.test.cmd).includes('node --test'), `cmd 应为实际命令：${i_confirmRecord(f).verify.test.cmd}`);
});

/**
 * 场景：本单没有涉及测试用例（纯文档类改动：git 历史无单号提交触及 scripts/tests/、候选也无
 * 测试文件）时，重新核验的测试复验按 skipped 跳过——不运行任何测试命令，核验结论仍可通过。
 * 输入：【文件】开发确认种子（无 scripts/tests/ 文件）；【命令】npm/node 替身（均不应被调用）；
 * 【界面】点「重新核验」。
 * 预期：任务 done 且核验通过；verify.test.skipped=true 且原因写明无涉及测试用例；
 * npm 与 node --test 均无调用；记录保持挂起（核验不隐式确认）。
 * 单号 REQ-20261110-002（SPEC-04）。
 * 单号：REQ-20261110-002。 */
test('SC-CF-03 无涉及用例时跳过测试复验', async function test_SC_CF_03_无涉及用例时跳过测试复验(t) {
  const nodeCalls = [];
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) { i_seedDevelopConfirm(fs); },
    setup() { f_setupCommands(0, nodeCalls); },
  });
  // 基线：触发前无核验结论
  assert.equal(i_confirmRecord(f).verify, null, '触发前不应有核验结论');
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: "SC-CF-03 无涉及用例时跳过测试复验：() => f_lastTask(f)?.status" }).toBe('done');
  // 预期 1：核验通过——跳过测试不阻断确认闭环
  assert.equal(f_lastTask(f).result.ok, true, `无涉及用例应跳过测试且核验通过：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
  await expect.poll(() => i_confirmRecord(f).verify?.ok, { timeout: 15_000, message: "无涉及用例应跳过测试且核验通过：() => i_confirmRecord(f).verify?.ok" }).toBe(true);
  // 预期 2：落账 skipped 且原因写明无涉及测试用例（如实说明，不冒充通过）
  const testRec = i_confirmRecord(f).verify.test;
  assert.equal(testRec.skipped, true, `无涉及用例应记录 skipped：${JSON.stringify(testRec).slice(0, 200)}`);
  assert.match(String(testRec.reason || ''), /无涉及测试用例/, `原因应写明无涉及测试用例：${testRec.reason}`);
  // 预期 3：没有任何测试命令被运行（npm 与 node --test 均零调用）
  assert.equal(f_spawnCount('npm'), 0, `不应调用 npm test（实际 ${f_spawnCount('npm')} 次）`);
  assert.equal(nodeCalls.filter((argv) => argv.includes('--test')).length, 0, `不应调用 node --test：${JSON.stringify(nodeCalls)}`);
  // 预期 4：记录保持挂起（核验不隐式确认）
  assert.equal(i_confirmRecord(f).state, 'waiting', '核验不得隐式解除挂起');
});

/**
 * 场景：涉及用例运行失败（node --test 退出码 1）时，确认并继续被既有口径拦截——保持挂起、
 * 原因按既有模板写「测试未通过（<实际命令> 退出码 1）」，可重试；不产生 resolved。
 * 输入：【文件】种子 + 已入库涉及测试文件；【命令】node 替身退出码 1、npm 替身成功（旧实现
 * 防透传）；【界面】点「确认并继续」。
 * 预期：确认被拒（ok=false）且记录保持 waiting；原因文案含实际命令与退出码；
 * npm 全量路径未被调用（拦截来自涉及用例结论）。
 * 单号 REQ-20261110-002（SPEC-05）。
 * 单号：REQ-20261110-002。 */
test('SC-CF-04 涉及用例失败仍拦截确认', async function test_SC_CF_04_涉及用例失败仍拦截确认(t) {
  const nodeCalls = [];
  let prepared;
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) {
      i_seedDevelopConfirm(fs);
      fs.writeFileSync(`/mock/project/${f_SCOPED_TEST}`, "import { test } from 'node:test';\ntest('涉及用例', () => { throw new Error('红灯'); });\n");
    },
    setup(env) { prepared = f_commitScopedTest(env); f_setupCommands(1, nodeCalls); },
  });
  // 预期 0：历史涉及文件已实际提交，准备阶段不隐藏断言
  assert.equal(prepared.added.status, 0, '初始涉及文件应成功暂存');
  assert.equal(prepared.committed.status, 0, '初始涉及文件应以含单号消息成功提交');
  // 基线：触发前记录保持挂起
  assert.equal(i_confirmRecord(f).state, 'waiting', '触发前应为挂起');
  // 输入：点「确认并继续」——涉及用例替身以退出码 1 结束
  await f.page.locator('#confirmContinueBtn').click();
  // 预期 1：确认任务完成但被拒（ok=false），记录保持 waiting（可重试，不隐式确认）
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000, message: "SC-CF-04 涉及用例失败仍拦截确认：() => f_lastTask(f)?.status" }).toBe('done');
  assert.equal(f_lastTask(f).result.ok, false, `涉及用例失败应拦截确认：${JSON.stringify(f_lastTask(f).result).slice(0, 300)}`);
  await expect.poll(() => i_confirmRecord(f).state, { timeout: 15_000, message: "涉及用例失败应拦截确认（ok=false）且记录保持 waiting（可重试，不隐式确认）：() => i_confirmRecord(f).state" }).toBe('waiting');
  // 预期 2：原因按既有模板——实际命令与退出码都在文案中（页面「最近核验」同源）
  const reasons = (i_confirmRecord(f).verify.reasons || []).join('；');
  assert.match(reasons, /测试未通过（node --test[^）]*退出码 1）/, `未通过原因应含实际命令与退出码：${reasons}`);
  // 预期 3：拦截结论来自涉及用例（node --test 被执行），全量 npm 路径未被调用
  assert.equal(nodeCalls.filter((argv) => argv.includes('--test')).length, 1, `应恰一次 node --test 调用：${JSON.stringify(nodeCalls)}`);
  assert.equal(f_spawnCount('npm'), 0, `不应调用 npm test（实际 ${f_spawnCount('npm')} 次）`);
});
