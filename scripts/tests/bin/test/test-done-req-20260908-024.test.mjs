// REQ-20260908-024 AI 测试 loop——只增用例约束、done 回执核验、合回与合回后状态流转的命令行黑盒用例。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree），
// 项目数据只落 lite 内存卷。ESLint 用仓库真实配置检查，node --test 的 TAP 由命令边界按红灯清单给出，
// npm run lint 由命令边界按用例给的退出码回应；atb 的核验、落账与合回都真实执行。
// 共享装配见 scripts/tests/lib/qa-loop-world.mjs。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_qaCaseSection, i_qaDir, i_qaItem, i_qaItemRel, i_qaSample, i_qaWorld, i_qaWrite } from '../../lib/qa-loop-world.mjs';
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：装配世界并建立宿主 Agent 与人工终端——atb 命令经 lite-ai-agent 宿主实例发起（package.json 的 bin 声明入口）。
function f_world(t, options) {
  const w = i_qaWorld(t, options);
  return { ...w, agent: i_createMockAgent({ projectRoot: w.root }), human: i_createHumanTerminal({ projectRoot: w.root }) };
}

// 私有：本文件只用条目 A。
const f_A = i_qaItem(1).id;
const f_TITLE = i_qaItem(1).title;
const f_SUMMARY = '补了一条边界用例，并如实记录结果';

// 私有：装配世界并领取 A；返回世界、领取回执和 QA 的工作根（工作区或非 Git 时的项目根）。
async function f_claimed(t, { items = [i_qaItem(1)], files = {} } = {}) {
  const w = f_world(t, { items, files });
  const next = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  return { w, next, root: next.worktree?.path ?? w.root };
}

// 私有：生成一条新用例并把用例代码与用例说明写进 QA 的工作根（模拟 QA 子代理的落盘）。
// docMethod 单独指定用例说明里登记的方法名（缺省与用例代码的方法一致，用来登记一条解析不了的引用）。
function f_addCase(w, root, { methodName, caseName, number = '1.2', file = `${i_qaDir}/added-req-20261204-771.test.mjs`, docMethod = methodName }) {
  const sample = i_qaSample(w, { itemId: f_A, file, methodName, caseName });
  i_qaWrite(root, sample.path, sample.source);
  fs.appendFileSync(w.casesPath(f_A, root), i_qaCaseSection({ number, title: caseName, file, methodName: docMethod, expect: '帮助命令的退出码与登记一致。' }));
  return sample;
}

// 私有：交 done 回执，返回命令的原始结果（成功与否由用例自己断言）。
function f_done(w, runId, ...extra) {
  return w.agent.run(['test', 'done', runId, '--summary', f_SUMMARY, ...extra, '--json']);
}

// 私有：dev 当前提交（合回是否发生的磁盘事实）。
function f_devTip(w) {
  return w.gitAt(w.root, ['rev-parse', 'HEAD']).stdout;
}

/**
 * 场景：4.1 AI 测试运行中修改某条已有用例的内容后交 done 回执。
 * 输入：【命令】test next 领取 → 在工作区改掉已有用例的断言 → atb test done。
 * 预期 1：done 被拒（已确认用例保护拦截），提示恢复后重试；预期 2：改动未进入收口——运行仍在途、来源分支提交不变。
 * 单号：REQ-20260908-024。
 */
test('4.1 修改已有用例被拒', async function test_4_1_修改已有用例被拒(t) {
  const { w, next, root } = await f_claimed(t);
  const devBefore = f_devTip(w);
  // 输入：修改已有用例的断言
  const before = fs.readFileSync(`${root}/${w.existing.path}`, 'utf8');
  i_qaWrite(root, w.existing.path, before.replace('closed.code, 0', 'closed.code, 1'));
  const result = await f_done(w, next.runId);
  // 预期 1：被拒并指引恢复
  assert.notEqual(result.code, 0, '修改已有用例后 done 必须被拒');
  assert.match(result.err + result.out, /已有用例|已确认用例/, '拒绝原因应指向已有用例保护');
  assert.match(result.err + result.out, /修改/, '拒绝原因应说明已有用例被修改');
  assert.match(result.err + result.out, /恢复/, '拒绝原因应指引恢复后重试');
  // 预期 2：改动未进入收口
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途，恢复后可用同一运行重试');
  assert.equal(f_devTip(w), devBefore, '被拒的改动不得进入来源分支');
});

/**
 * 场景：4.2 AI 测试运行中删除一条已有用例（整文件删除）后回执。
 * 输入：【命令】test next 领取 → 删除已有用例所在的测试文件 → atb test done。
 * 预期：done 被拒，按「已有用例被删除」识别；来源分支提交不变。
 * 单号：REQ-20260908-024。
 */
test('4.2 删除已有用例被拒', async function test_4_2_删除已有用例被拒(t) {
  const { w, next, root } = await f_claimed(t);
  const devBefore = f_devTip(w);
  // 输入：整文件删除已有用例
  fs.rmSync(`${root}/${w.existing.path}`);
  f_addCase(w, root, { methodName: 'testBoundaryAfterDelete', caseName: '边界：删除文件后新增的用例' });
  const result = await f_done(w, next.runId);
  // 预期：被拒并识别为删除
  assert.notEqual(result.code, 0, '删除已有用例后 done 必须被拒');
  assert.match(result.err + result.out, /删除/, '拒绝原因应识别出已有用例被删除');
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途');
  assert.equal(f_devTip(w), devBefore, '被拒的改动不得进入来源分支');
});

/**
 * 场景：4.3 AI 测试运行中把已有用例的断言改弱（恒过）后回执。
 * 输入：【命令】test next 领取 → 把已有用例的断言换成恒成立的断言 → atb test done。
 * 预期：按「修改已有用例」识别并拒绝；不允许以放宽断言换取通过。
 * 单号：REQ-20260908-024。
 */
test('4.3 放宽断言被拒', async function test_4_3_放宽断言被拒(t) {
  const { w, next, root } = await f_claimed(t);
  const devBefore = f_devTip(w);
  // 输入：把断言改弱
  const before = fs.readFileSync(`${root}/${w.existing.path}`, 'utf8');
  const weakened = before.replace(/assert\.equal\(closed\.code, 0, [^\n]+\);/, "assert.ok(true, '断言被改弱');");
  assert.notEqual(weakened, before, '装配：样例断言应已被替换（否则本用例没有输入）');
  i_qaWrite(root, w.existing.path, weakened);
  const result = await f_done(w, next.runId);
  // 预期：按修改已有用例拒绝
  assert.notEqual(result.code, 0, '放宽断言后 done 必须被拒');
  assert.match(result.err + result.out, /修改/, '放宽断言应按「修改已有用例」识别');
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途');
  assert.equal(f_devTip(w), devBefore, '被拒的改动不得进入来源分支');
});

/**
 * 场景：4.4 AI 测试运行中改动了业务实现文件后回执。
 * 输入：【文件】基线提交里有业务文件 scripts/lib/feature.mjs。【命令】test next 领取 → 新增合规用例并改业务文件 → atb test done。
 * 预期：done 被拒（改动清单出现业务文件，超出只增用例的范围），不进入合回。
 * 单号：REQ-20260908-024。
 */
test('4.4 改业务实现被拒', async function test_4_4_改业务实现被拒(t) {
  const feature = 'scripts/lib/feature.mjs';
  const { w, next, root } = await f_claimed(t, { files: { [feature]: 'export const f_answer = () => 42;\n' } });
  const devBefore = f_devTip(w);
  // 输入：新增合规用例的同时改了业务实现
  f_addCase(w, root, { methodName: 'testBizTouched', caseName: '边界：业务文件被改动时的新增用例' });
  i_qaWrite(root, feature, 'export const f_answer = () => 43;\n');
  const result = await f_done(w, next.runId);
  // 预期：被拒并点名业务实现
  assert.notEqual(result.code, 0, '改动业务实现后 done 必须被拒');
  assert.match(result.err + result.out, /业务实现/, '拒绝原因应说明改动了业务实现');
  assert.match(result.err + result.out, /feature\.mjs/, '拒绝原因应列出超范围的文件');
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途，不进入合回');
  assert.equal(f_devTip(w), devBefore, '超范围改动不得进入来源分支');
});

/**
 * 场景：4.5 AI 测试运行中修改了 lint 配置后回执。
 * 输入：【命令】test next 领取 → 新增合规用例并在 eslint.config.mjs 末尾追加内容 → atb test done。
 * 预期：done 被拒；不得通过改 lint 配置让核验通过。
 * 单号：REQ-20260908-024。
 */
test('4.5 改 lint 规则与配置被拒', async function test_4_5_改_lint_规则与配置被拒(t) {
  const { w, next, root } = await f_claimed(t);
  const devBefore = f_devTip(w);
  // 输入：新增合规用例的同时改了 lint 配置
  f_addCase(w, root, { methodName: 'testLintConfigTouched', caseName: '边界：lint 配置被改动时的新增用例' });
  const config = fs.readFileSync(`${root}/eslint.config.mjs`, 'utf8');
  i_qaWrite(root, 'eslint.config.mjs', `${config}\n// 被 AI 测试改动的 lint 配置\n`);
  const result = await f_done(w, next.runId);
  // 预期：被拒并点名 lint 配置
  assert.notEqual(result.code, 0, '改动 lint 配置后 done 必须被拒');
  assert.match(result.err + result.out, /lint/, '拒绝原因应说明改动了 lint 配置');
  assert.match(result.err + result.out, /eslint\.config\.mjs/, '拒绝原因应列出超范围的文件');
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途，不进入合回');
  assert.equal(f_devTip(w), devBefore, '超范围改动不得进入来源分支');
});

/**
 * 场景：4.6 条目某条已有用例的断言与 README 规格矛盾（用例写错），AI 测试核对时发现。
 * 输入：【命令】test next 领取 → 新增一条用例、不动已有用例 → atb test done --issue "<已有用例的问题与依据>"。
 * 预期 1：done 成功，问题原样进了回执与运行记录；预期 2：已有用例文件内容与来源分支上的版本逐字相同（没被改、没被删）。
 * 单号：REQ-20260908-024。
 */
test('4.6 发现已有用例写错只报告', async function test_4_6_发现已有用例写错只报告(t) {
  const issue = '已有用例 1 的断言与规格第 2 节矛盾：规格要求退出码 0，用例写的是 1';
  const { w, next, root } = await f_claimed(t);
  // 输入：只新增用例，把已有用例的问题写进回执
  f_addCase(w, root, { methodName: 'testIssueOnly', caseName: '边界：只报告问题时的补充用例' });
  const result = await f_done(w, next.runId, '--issue', issue);
  // 预期 1：回执成功并带上问题
  assert.equal(result.code, 0, `只报告已有用例问题的 done 应成功：${result.err || result.out}`);
  const receipt = JSON.parse(result.out);
  assert.deepEqual(receipt.issues, [issue], '回执应原样带上报告的问题');
  assert.deepEqual(w.run(next.runId).issues, [issue], '运行记录应保存报告的问题');
  // 预期 2：已有用例未被改动（合回后主仓里的文件仍是领取时的内容）
  assert.equal(fs.readFileSync(`${w.root}/${w.existing.path}`, 'utf8'), w.existing.source, '已有用例文件应与领取时的内容逐字相同（未被改动）');
});

/**
 * 场景：5.1 新登记的引用必须解析到唯一具名用例。
 * 输入：【命令】test next 领取 → 登记一条指向不存在方法的引用 → atb test done 被拒 → 改成真实方法 → 再次 atb test done。
 * 预期 1：解析不了的引用使 done 被拒并指出问题；预期 2：改为真实具名用例后核验通过，用例记为绿。
 * 单号：REQ-20260908-024。
 */
test('5.1 新用例引用具名可解析', async function test_5_1_新用例引用具名可解析(t) {
  const { w, next, root } = await f_claimed(t);
  // 输入：登记一条指向不存在方法的引用
  f_addCase(w, root, { methodName: 'testResolvableRef', caseName: '边界：引用解析的新增用例', docMethod: 'testAbsentMethod' });
  const rejected = await f_done(w, next.runId);
  // 预期 1：被拒并指出引用问题
  assert.notEqual(rejected.code, 0, '引用解析不了时 done 必须被拒');
  assert.match(rejected.err + rejected.out, /未找到方法|引用/, '拒绝原因应指出引用无法解析');
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途');
  // 输入：把登记改成真实的具名用例后重试
  const docFile = w.casesPath(f_A, root);
  fs.writeFileSync(docFile, fs.readFileSync(docFile, 'utf8').replace('"method":"testAbsentMethod"', '"method":"testResolvableRef"'));
  const result = await f_done(w, next.runId);
  // 预期 2：核验通过，用例记为绿
  assert.equal(result.code, 0, `引用可解析后 done 应成功：${result.err || result.out}`);
  const receipt = JSON.parse(result.out);
  assert.deepEqual(receipt.cases.map((c) => [c.name, c.result]), [['边界：引用解析的新增用例', 'pass']], '回执应逐条给出新用例的绿红结果');
});

/**
 * 场景：5.2 新登记用例所在文件不符合项目 lint 规则。
 * 输入：【命令】test next 领取 → 新增用例并在文件里留一个未使用的私有常量 → atb test done。
 * 预期 1：对引用文件真实执行了 ESLint（命令边界收到该文件）；预期 2：done 被拒并列出真实规则的诊断；预期 3：lint 未过时不执行用例。
 * 单号：REQ-20260908-024。
 */
test('5.2 lint 未通过被拒并列出诊断', async function test_5_2_lint_未通过被拒并列出诊断(t) {
  const { w, next, root } = await f_claimed(t);
  // 输入：新增用例的文件带 lint 错误
  const sample = f_addCase(w, root, { methodName: 'testLintFailure', caseName: '边界：lint 未通过的新增用例' });
  i_qaWrite(root, sample.path, `${sample.source}\nconst f_unusedValue = 1;\n`);
  const result = await f_done(w, next.runId);
  // 预期 1：真实执行了 ESLint
  assert.equal(w.lintCalls.some((call) => call.files.some((file) => file.endsWith('added-req-20261204-771.test.mjs'))), true, '应对新登记用例所在文件真实执行 ESLint');
  // 预期 2：被拒并带真实规则诊断
  assert.notEqual(result.code, 0, 'lint 不过时 done 必须被拒');
  assert.match(result.err + result.out, /atb\/no-unused-file-private-codes/, '拒绝原因应列出仓库真实规则的诊断');
  // 预期 3：lint 未过不执行用例
  assert.equal(w.testCalls.some((call) => call.pattern.includes(sample.caseName)), false, 'lint 未通过时不应执行用例');
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途');
});

/**
 * 场景：5.3（未执行）登记的新用例在 TAP 输出里没有出现。
 * 输入：【命令】test next 领取 → 新增用例 → 命令边界的 node --test 返回不含该用例的 TAP → atb test done。
 * 预期：done 被拒（新用例未实际执行）。
 * 单号：REQ-20260908-024。
 */
test('5.3 新用例实际执行过：未执行被拒', async function test_5_3_新用例实际执行过_未执行被拒(t) {
  const { w, next, root } = await f_claimed(t);
  // 输入：测试命令的输出里没有登记的用例
  f_addCase(w, root, { methodName: 'testNeverRan', caseName: '边界：命令输出缺少用例行' });
  w.setTap(() => ({ status: 0, stdout: 'TAP version 13\n1..0\n', stderr: '' }));
  const result = await f_done(w, next.runId);
  // 预期：被拒
  assert.notEqual(result.code, 0, '新用例没有实际执行时 done 必须被拒');
  assert.match(result.err + result.out, /未执行|未唯一执行|未匹配/, '拒绝原因应说明新用例没有被执行');
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途');
});

/**
 * 场景：5.3（被跳过）登记的新用例在 TAP 输出里标着 SKIP。
 * 输入：【命令】test next 领取 → 新增用例 → 命令边界返回带 # SKIP 的 TAP 行 → atb test done。
 * 预期：done 被拒（被跳过的用例不算执行过）。
 * 单号：REQ-20260908-024。
 */
test('5.3 新用例实际执行过：被跳过被拒', async function test_5_3_新用例实际执行过_被跳过被拒(t) {
  const { w, next, root } = await f_claimed(t);
  // 输入：测试命令的输出里该用例标着 SKIP
  const sample = f_addCase(w, root, { methodName: 'testSkippedRun', caseName: '边界：被跳过的用例' });
  w.setTap(() => ({ status: 0, stdout: `TAP version 13\nok 1 - ${sample.caseName} # SKIP\n1..1\n`, stderr: '' }));
  const result = await f_done(w, next.runId);
  // 预期：被拒
  assert.notEqual(result.code, 0, '新用例被跳过时 done 必须被拒');
  assert.match(result.err + result.out, /跳过/, '拒绝原因应说明新用例被跳过');
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途');
});

/**
 * 场景：5.4 本轮某条新用例真实执行结果为断言红灯。
 * 输入：【命令】test next 领取 → 新增两条用例，命令边界让其中一条红 → atb test done。
 * 预期 1：done 成功（红灯是有效结果，不算核验失败）；预期 2：红灯用例在运行记录里标为红并附失败信息，另一条标为绿。
 * 单号：REQ-20260908-024。
 */
test('5.4 红灯如实记录且不算核验失败', async function test_5_4_红灯如实记录且不算核验失败(t) {
  const { w, next, root } = await f_claimed(t);
  // 输入：新增一红一绿两条用例
  const green = f_addCase(w, root, { methodName: 'testGreenOne', caseName: '边界：保持绿灯的新增用例', number: '1.2', file: `${i_qaDir}/added-green-req-20261204-771.test.mjs` });
  const red = f_addCase(w, root, { methodName: 'testRedOne', caseName: '边界：暴露问题的新增用例', number: '1.3', file: `${i_qaDir}/added-red-req-20261204-771.test.mjs` });
  w.red.add(red.caseName);
  const result = await f_done(w, next.runId);
  // 预期 1：红灯不是核验失败
  assert.equal(result.code, 0, `红灯是有效结果，done 应成功：${result.err || result.out}`);
  const receipt = JSON.parse(result.out);
  assert.deepEqual(receipt.cases.map((c) => [c.name, c.result]), [[green.caseName, 'pass'], [red.caseName, 'fail']], '回执应逐条如实记录绿红');
  // 预期 2：运行记录逐条落盘，红灯附失败信息
  const run = w.run(next.runId);
  assert.deepEqual(run.cases.map((c) => [c.name, c.result]), [[green.caseName, 'pass'], [red.caseName, 'fail']], '运行记录应逐条保存新用例的绿红结果');
  assert.match(run.cases[1].detail ?? '', /断言失败/, '红灯用例应附失败信息');
  assert.equal(run.cases[0].detail ?? '', '', '绿灯用例不应带失败信息');
});

/**
 * 场景：5.5 条目领取前已有用例登记，本轮只新增部分用例。
 * 输入：【命令】test next 领取 → 新增一条用例 → atb test done。
 * 预期 1：done 核验阶段只执行新登记的用例，已有登记不重复执行；预期 2：只对新登记用例所在文件 lint，已有登记的文件不重复 lint。
 * 单号：REQ-20260908-024。
 */
test('5.5 领取时已有的登记不重复核验', async function test_5_5_领取时已有的登记不重复核验(t) {
  const { w, next, root } = await f_claimed(t);
  // 输入：只新增一条用例
  const sample = f_addCase(w, root, { methodName: 'testOnlyNew', caseName: '边界：只核验新增登记' });
  const result = await f_done(w, next.runId);
  assert.equal(result.code, 0, `本轮只新增部分用例时 done 应成功：${result.err || result.out}`);
  const verifyCalls = w.testCalls.filter((call) => call.phase === 'verify');
  const verifyLints = w.lintCalls.filter((call) => call.phase === 'verify');
  // 预期 1：已有登记不重复执行，新登记照常执行
  assert.equal(verifyCalls.some((call) => call.pattern.includes(w.existing.caseName)), false, 'done 核验不应重复执行领取时已有的用例');
  assert.equal(verifyCalls.some((call) => call.pattern.includes(sample.caseName)), true, 'done 核验应执行本轮新登记的用例');
  // 预期 2：已有登记的文件不重复 lint
  assert.equal(verifyLints.some((call) => call.files.some((file) => file.endsWith(w.existing.path))), false, 'done 核验不应对领取时已有的登记文件重复 lint');
  assert.equal(verifyLints.some((call) => call.files.some((file) => file.endsWith(sample.path))), true, 'done 核验应对本轮新登记用例所在文件 lint');
});

/**
 * 场景：5.6 本轮新登记多条用例，执行结果绿红都有。
 * 输入：【命令】test next 领取 → 新增一红一绿两条用例 → atb test done 后查看运行记录。
 * 预期：每条新增用例的绿 / 红结果逐条随运行记录保存，没有「总体通过」式的模糊汇总代替逐条结果。
 * 单号：REQ-20260908-024。
 */
test('5.6 逐条绿红落盘', async function test_5_6_逐条绿红落盘(t) {
  const { w, next, root } = await f_claimed(t);
  // 输入：新增一红一绿两条用例
  const green = f_addCase(w, root, { methodName: 'testGreenTwo', caseName: '边界：逐条记录的绿灯用例', number: '1.2', file: `${i_qaDir}/added-green2-req-20261204-771.test.mjs` });
  const red = f_addCase(w, root, { methodName: 'testRedTwo', caseName: '边界：逐条记录的红灯用例', number: '1.3', file: `${i_qaDir}/added-red2-req-20261204-771.test.mjs` });
  w.red.add(red.caseName);
  const result = await f_done(w, next.runId);
  assert.equal(result.code, 0, `done 应成功：${result.err || result.out}`);
  // 预期：逐条结果随运行记录保存
  const run = w.run(next.runId);
  assert.equal(run.cases.length, 2, '运行记录应有两条新增用例的逐条结果');
  assert.deepEqual(run.cases.map((c) => c.name).sort(), [green.caseName, red.caseName].sort(), '运行记录应逐条列出新增用例');
  assert.deepEqual(run.cases.map((c) => c.result).sort(), ['fail', 'pass'], '绿红都应逐条如实记录');
  assert.equal(run.counts.red, 1, '运行记录应给出红灯条数');
  assert.equal(run.counts.green, 1, '运行记录应给出绿灯条数');
});

/**
 * 场景：6.1 done 核验通过，工作区里有本轮新增的用例说明与用例代码。
 * 输入：【命令】test next 领取 → 新增一条用例 → atb test done（触发收口合回）。
 * 预期 1：用例说明按 doc 组、用例代码按 test 组提交，主题带单号；预期 2：目标分支快进合入，主仓能看到新用例；
 * 预期 3：工作区目录随后清理；预期 4：合回前验证跑了项目 lint 与全部登记用例（含已有用例）。
 * 单号：REQ-20260908-024。
 */
test('6.1 新用例分组合回', async function test_6_1_新用例分组合回(t) {
  const { w, next, root } = await f_claimed(t);
  const devBefore = f_devTip(w).trim();
  // 输入：新增用例后交 done 回执
  const sample = f_addCase(w, root, { methodName: 'testMergedBack', caseName: '边界：随收口合回的新增用例' });
  const result = await f_done(w, next.runId);
  assert.equal(result.code, 0, `done 应成功：${result.err || result.out}`);
  // 预期 1：doc / test 两组提交，主题带单号
  const landed = w.git.i_log().filter((commit) => !commit.hash.startsWith(devBefore));
  const subjects = landed.map((commit) => commit.subject);
  assert.deepEqual(subjects, [`doc: ${f_TITLE} ${f_A}`, `test: ${f_TITLE} ${f_A}`], '应按 doc / test 分组提交且主题带单号');
  assert.deepEqual(landed[0].paths, [`${i_qaItemRel(f_A)}/test-cases.md`], 'doc 组应只含用例说明');
  assert.deepEqual(landed[1].paths, [sample.path], 'test 组应只含用例代码');
  // 预期 2：目标分支快进合入，主仓能看到新用例
  assert.equal(f_devTip(w).trim(), landed.at(-1).hash, '目标分支应快进到最后一笔收口提交');
  assert.equal(fs.existsSync(`${w.root}/${sample.path}`), true, '主仓应能看到新用例文件');
  assert.equal(fs.readFileSync(`${w.root}/${sample.path}`, 'utf8'), sample.source, '主仓的新用例内容应与工作区一致');
  // 预期 3：工作区目录随后清理
  assert.equal(fs.existsSync(root), false, '合回成功后工作区目录应删除');
  assert.equal(fs.existsSync(w.worktreeRecordPath(f_A)), false, '合回成功后工作区登记应清除');
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '合回成功后条目认领锁应释放');
  // 预期 4：合回前验证跑了 lint 与全部登记用例
  assert.equal(w.npmCalls.some((call) => call.argv === 'run lint'), true, '合回前验证应运行项目 lint');
  const mergeCalls = w.testCalls.filter((call) => call.phase === 'merge');
  assert.equal(mergeCalls.some((call) => call.pattern.includes(w.existing.caseName)), true, '合回前验证应覆盖已有登记用例');
  assert.equal(mergeCalls.some((call) => call.pattern.includes(sample.caseName)), true, '合回前验证应覆盖新登记用例');
  assert.equal(w.run(next.runId).merge.status, 'committed', '运行记录应记合回成功');
});

/**
 * 场景：6.3 合回前验证失败（项目 lint 不过）。
 * 输入：【命令】test next 领取 → 新增用例 → npm run lint 返回非 0 时 atb test done → 排除故障后再次 atb test done。
 * 预期 1：合回失败原因如实写进运行记录，工作区现场保留、来源分支不变，合回成功前运行不算完成；
 * 预期 2：重试成功后才算完成。
 * 单号：REQ-20260908-024。
 */
test('6.3 合回失败如实报告且可重试', async function test_6_3_合回失败如实报告且可重试(t) {
  const { w, next, root } = await f_claimed(t);
  const devBefore = f_devTip(w);
  // 输入：合回前 lint 失败
  f_addCase(w, root, { methodName: 'testMergeRetry', caseName: '边界：合回失败后重试的新增用例' });
  w.setNpmLintExit(1);
  const failed = await f_done(w, next.runId);
  // 预期 1：失败如实落记录，现场保留可重试
  assert.notEqual(failed.code, 0, '合回失败时 done 应以非 0 退出码如实报告');
  const run = w.run(next.runId);
  assert.equal(run.merge.status, 'failed', '运行记录应记合回失败');
  assert.match(run.merge.reason, /lint/, '运行记录应写明合回失败原因');
  assert.equal(fs.existsSync(root), true, '合回失败时工作区现场应保留');
  assert.equal(f_devTip(w), devBefore, '合回失败时来源分支不变');
  assert.equal(run.completedAt ?? null, null, '合回成功前运行不算完成');
  // 输入：排除故障后重试
  w.setNpmLintExit(0);
  const retried = await f_done(w, next.runId);
  // 预期 2：重试成功后才算完成
  assert.equal(retried.code, 0, `排除故障后重试合回应成功：${retried.err || retried.out}`);
  const done = w.run(next.runId);
  assert.equal(done.merge.status, 'committed', '重试后运行记录应记合回成功');
  assert.equal(typeof done.completedAt, 'string', '合回成功后才标记完成');
  assert.notEqual(f_devTip(w), devBefore, '重试成功后来源分支应前进');
  assert.equal(fs.existsSync(root), false, '合回成功后工作区目录应删除');
});

/**
 * 场景：7.1 本轮新用例含红灯，合回成功。
 * 输入：【命令】test next 领取 → 新增一条红灯用例 → atb test done。
 * 预期 1：合回后条目自动退回「已计划」：完成标记清除、owner 为空、认领锁释放、历史留痕由系统记录；
 * 预期 2：可被 AI 开发 loop 领走。
 * 单号：REQ-20260908-024。
 */
test('7.1 有红灯时退回已计划', async function test_7_1_有红灯时退回已计划(t) {
  const { w, next, root } = await f_claimed(t);
  // 输入：新增一条红灯用例并回执
  const red = f_addCase(w, root, { methodName: 'testReturnToPlan', caseName: '边界：红灯退回已计划' });
  w.red.add(red.caseName);
  const result = await f_done(w, next.runId);
  assert.equal(result.code, 0, `红灯用例的 done 应成功并合回：${result.err || result.out}`);
  // 预期 1：条目退回已计划
  const st = w.status(f_A);
  assert.equal(st.status, 'planned', '有红灯时合回后条目应退回已计划');
  assert.equal(st.owner, null, '退回后 owner 应为空');
  assert.equal(st.agentCompletedAt, null, '退回后完成标记应清除');
  assert.equal(st.lastReport, null, '退回后测试报告标记应清除');
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '退回后认领锁应释放');
  const last = st.history.at(-1);
  assert.equal(`${last.from}→${last.to}`, 'in-progress→planned', '历史应留痕这次退回');
  assert.equal(last.by, 'system', '退回应由系统通路完成');
  assert.match(last.note, /AI 测试/, '历史留痕应说明是 AI 测试发现红灯');
  assert.equal(fs.existsSync(`${w.board}/runtime/holds/holds.json`), false, '红灯退回不设挂起步骤');
  // 预期 2：AI 开发 loop 能领走
  const dev = await w.agent.json(['loop', 'next', '--by', 'dev9']);
  assert.equal(dev.itemId, f_A, '退回已计划的条目应能被 AI 开发 loop 领走');
});

/**
 * 场景：7.2 本轮新用例全部为绿，合回成功。
 * 输入：【命令】test next 领取 → 新增一条绿灯用例 → atb test done。
 * 预期：条目停在「待测试」等人工确认完成；不自动流转。
 * 单号：REQ-20260908-024。
 */
test('7.2 全绿时停在待测试', async function test_7_2_全绿时停在待测试(t) {
  const { w, next, root } = await f_claimed(t);
  const historyBefore = w.status(f_A).history;
  // 输入：新增一条绿灯用例并回执
  f_addCase(w, root, { methodName: 'testStaysInTest', caseName: '边界：全绿停在待测试' });
  const result = await f_done(w, next.runId);
  assert.equal(result.code, 0, `全绿用例的 done 应成功并合回：${result.err || result.out}`);
  // 预期：停在待测试，不自动流转
  const st = w.status(f_A);
  assert.equal(st.status, 'in-progress', '全绿时条目应停在待测试（仍为 in-progress）');
  assert.equal(st.agentCompletedAt, i_qaItem(1).reportedAt, '全绿时上报标记应保留');
  assert.deepEqual(st.history, historyBefore, '全绿时不应发生状态流转');
});

/**
 * 场景：7.3 本轮发现红灯并报告了规格问题。
 * 输入：【命令】test next 领取 → 新增红灯用例 → atb test done --issue "…"；再试 atb test hold。
 * 预期 1：系统不自动创建 Bug 条目；预期 2：流程没有挂起步骤（没有 test hold 子命令，也没有产生挂起记录）。
 * 单号：REQ-20260908-024。
 */
test('7.3 不自动建 Bug、不设挂起', async function test_7_3_不自动建_Bug_不设挂起(t) {
  const { w, next, root } = await f_claimed(t);
  // 输入：红灯用例 + 规格问题回执
  const red = f_addCase(w, root, { methodName: 'testNoAutoBug', caseName: '边界：不自动建 Bug 的红灯用例' });
  w.red.add(red.caseName);
  const result = await f_done(w, next.runId, '--issue', '规格第 2 节前后矛盾：既要求退出码 0 又要求 1');
  assert.equal(result.code, 0, `done 应成功：${result.err || result.out}`);
  // 预期 1：没有自动创建 Bug
  assert.deepEqual(fs.readdirSync(`${w.board}/data/bugs`), [], '系统不应自动创建 Bug 条目');
  // 预期 2：没有挂起步骤
  const hold = await w.agent.run(['test', 'hold', next.runId, '--reason', '试试能否挂起', '--json']);
  assert.notEqual(hold.code, 0, 'AI 测试不应提供挂起子命令');
  assert.equal(fs.existsSync(`${w.board}/runtime/holds/holds.json`), false, '流程不应产生挂起记录');
  assert.equal(fs.existsSync(`${w.board}/runtime/confirms/confirms.json`), false, '流程不应产生待人工确认记录');
});
