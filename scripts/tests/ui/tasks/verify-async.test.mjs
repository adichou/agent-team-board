// 开发确认核验/确认异步任务（Status Board「任务」模块确认面板）浏览器功能用例：真实页面与
// 生产前后端，环境边界使用 litenvi-node（lite 链）。覆盖面：POST 核验立即返回任务句柄
//（accepted + 超时上限 + 开始时间）、测试运行期间页面照常活动（活跃信号为确认任务状态查询，
// BUG-20261213-006）、任务阶段推进到 test、
// 完成后核验结论落账；运行中页面互斥（重新核验按钮禁用、单任务不重复）、完成后互斥解除可
// 再次核验。
// 挂起说明（BUG-20261027-002 更正）：本文件头注曾把「运行中重复触发的 409 API 面」挂起，
// 称 lite 拓扑下归属 pid「结构性判已退出、409 不可复现」——经核实与当前拓扑不符：页面链路
//（浏览器管线 → 虚拟 node 运行时）中服务实例身份为 lite 登记的存活虚拟 pid，归属存活核对
// 的三类判定（存活互斥 409 / 已退出恢复 / PID 复用启动时间不匹配恢复）均可由页面确定性驱动，
// 已在 confirm-multi-instance.test.mjs 补齐页面驱动用例（BUG-20261027-002）；服务重启恢复
//（遗留 running 标记 interrupted）亦由该文件第二实例用例覆盖。本文件保留页面互斥面
//（运行中按钮禁用防重复）与异步任务句柄/阶段/结论闭环。
// REQ-20261110-002 起确认闭环直连 node --test <本单涉及用例>（不再 npm test 全量）：替身与
// 播种按新口径修订——npm / node 双命令替身共用同一闸门（两阶段实现下运行中窗口都成立），
// 用例世界播种本单涉及测试文件（setup 经 git 以含单号消息提交入库），保证测试复验可运行。
// 用例注释格式：用例上方一行「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_CONFIRM_ID, i_confirmRecord, i_openConfirmation } from '../../lib/confirms-util.mjs';
import { i_seedDevelopConfirm } from '../../lib/confirm-data.mjs';

const f_VERIFY = `/api/confirms/${i_CONFIRM_ID}/verify`;
const f_TASK = `/api/confirms/${i_CONFIRM_ID}/task`;
const f_SCOPED_TEST = 'scripts/tests/mock-scoped.test.mjs';

// 播种本单涉及测试用例：先写文件内容再经 git 以含单号消息提交入库（seed 写入的文件已被
// 测试仓库基线提交收纳，须先改写产生真实变更——模拟本单收口 test 组提交）。
function f_seedScopedTest(env) {
  env.fs.writeTextFile(`/mock/project/${f_SCOPED_TEST}`, "import { test } from 'node:test';\ntest('涉及用例（收口提交版）', () => {});\n");
  const added = env.git.i_run(['add', '--', f_SCOPED_TEST]);
  assert.equal(added.status, 0, `播种涉及用例提交失败（add）：${added.stderr || added.stdout}`);
  const committed = env.git.i_run(['commit', '-m', `test: 涉及用例 ${i_CONFIRM_ID}`]);
  assert.equal(committed.status, 0, `播种涉及用例提交失败（commit）：${committed.stderr || committed.stdout}`);
}

// npm / node 双命令替身共用同一闸门：测试运行中窗口在两阶段实现下都成立（node 承载
// REQ-20261110-002 后的直连命令；npm 保留防实现透传真实 npm）。
function f_setupGatedCommands(gate) {
  const impl = {
    i_runSync: () => ({ status: 0, stdout: 'ok\n', stderr: '' }),
    i_run(argv, ctx, proc) { gate.promise.then(() => { proc.emit('exit', 0, null); proc.emit('close', 0, null); }); },
  };
  mgr.t_defineUserCommand('npm', impl);
  mgr.t_defineUserCommand('node', impl);
}

// 任务端点最近一次响应的 task 视图（页面轮询自动读取，expect.poll 轮询语义）
const f_lastTask = (f) => {
  const rs = f.requests('GET', f_TASK);
  const last = rs.at(-1);
  return last?.serverResponse?.json?.task || null;
};

/**
 * 场景：核验异步任务闭环——POST 核验立即返回任务句柄（不等测试跑完），任务带超时上限与
 * 开始时间；测试运行期间页面照常活动（不整页冻结）；任务阶段推进到 test；测试放行后
 * 完成，核验结论落账（verify.ok / 测试结论回填）。
 * 输入：【文件】开发确认种子 + 可通过测试脚本；【命令】用户级 npm 命令经闸门停在运行态；
 * 【界面】点「重新核验」。
 * 预期：accepted 句柄 + 运行态任务；运行中任务状态查询照常推进且 200；阶段到 test；放行后
 * done 且记录 verify.ok=true、状态保持挂起。
 * 单号 REQ-20261031-004；单号 BUG-20260915-008（来源 bug-async-verify-20260915-008.test.mjs#S1、A1 异步面）；
 * 单号 BUG-20261213-006（活跃信号随 REQ-20261211-009 刷新规则修订：/api/board → 确认任务状态查询）。
 * 单号：REQ-20261031-004；BUG-20260915-008；BUG-20261213-006；REQ-20261211-009。 */
test('SC-TASK-VERIFY-01 核验异步任务闭环', async function test_SC_TASK_VERIFY_01_核验异步任务闭环(t) {
  const gate = Promise.withResolvers();
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) { i_seedDevelopConfirm(fs); fs.writeFileSync('/mock/project/mock-test.js', 'process.exit(0)\n'); },
    setup(env) {
      f_seedScopedTest(env);
      // 异步面挂闸（runProjectTestsAsync 经 spawn 派发）；同步面即时成功（其他调用方）
      f_setupGatedCommands(gate);
    },
  });
  // 输入：点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  // 预期 1：POST 立即返回任务句柄——accepted、运行态、60 分钟超时上限、开始时间
  await expect.poll(() => f.requests('POST', f_VERIFY).length, { message: "POST 立即返回任务句柄——accepted、运行态、60 分钟超时上限、开始时间：() => f.requests('POST', f_VERIFY).length" }).toBe(1);
  const posted = f.requests('POST', f_VERIFY).at(-1);
  assert.equal(posted.serverResponse.status, 200, '核验异步任务闭环');
  const handle = posted.serverResponse.json;
  assert.equal(handle.accepted, true, `应返回任务句柄而非同步结果：${JSON.stringify(handle)}`);
  assert.equal(handle.task.itemId, i_CONFIRM_ID, '核验异步任务闭环');
  assert.equal(handle.task.status, 'running', '核验异步任务闭环');
  assert.equal(handle.task.timeoutMs, 3_600_000, '任务应携带超时上限（与批次执行同口径 60 分钟）');
  assert.ok(Date.parse(handle.task.startedAt), '任务应携带开始时间');
  // 预期 2：测试运行期间（闸门未放行）页面照常活动——不出现整页冻结。观察信号用页面在任务
  // 运行期间自动发起的核验任务状态查询（观察循环每秒轮询 GET /api/confirms/<编号>/task，
  // 端点读任务态不经测试闸门）——REQ-20261211-009 SPEC-03 后任务模块不再有看板列表轮询，
  // /api/board 不再可当活跃信号（BUG-20261213-006）；等待只数已拿到回包的请求
  const taskReads = () => f.requests('GET', f_TASK).filter((r) => r.response !== undefined).length;
  await expect.poll(taskReads, { timeout: 10_000 , message: "测试运行期间（闸门未放行）页面照常活动——核验任务状态查询应持续推进，不出现整页冻结：() => taskReads()"}).toBeGreaterThan(0);
  assert.equal(f.requests('GET', f_TASK).filter((r) => r.response !== undefined).at(-1).serverResponse.status, 200, '测试运行期间核验任务状态查询应正常响应');
  // 预期 3：任务阶段推进到 test（核验阶段已过，测试在闸门处等待）
  await expect.poll(() => f_lastTask(f)?.stage, { timeout: 15_000 , message: "任务阶段推进到 test（核验阶段已过，测试在闸门处等待）：() => f_lastTask(f)?.stage"}).toBe('test');
  assert.equal(f_lastTask(f).status, 'running', '核验异步任务闭环');
  // 输入：放行测试闸门
  gate.resolve();
  // 预期 4：任务完成且结果通过；核验结论落账（verify.ok 与测试结论回填）
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 15_000 , message: "任务完成且结果通过；核验结论落账（verify.ok 与测试结论回填）：() => f_lastTask(f)?.status"}).toBe('done');
  assert.equal(f_lastTask(f).result.ok, true, `核验结论应通过：${JSON.stringify(f_lastTask(f).result)}`);
  await expect.poll(() => i_confirmRecord(f).verify?.ok, { timeout: 15_000 , message: "任务完成且结果通过；核验结论落账（verify.ok 与测试结论回填）：() => t_confirmRecord(f).verify?.ok"}).toBe(true);
  assert.equal(i_confirmRecord(f).verify.test.ok, true, '测试结论回填 verify.test');
  // 预期 5：记录仍保持挂起（核验不隐式确认）
  assert.equal(i_confirmRecord(f).state, 'waiting', '核验不得隐式解除挂起');
});

/**
 * 场景：运行中页面互斥与完成解除——核验测试运行期间「重新核验」按钮禁用（用户无法重复
 * 触发），面板只存在单一运行任务；测试完成后按钮恢复可用，可再次发起核验并正常完成
 * （互斥解除的用户可见形态；运行中重复触发的 409 API 面见文件头挂起说明）。
 * 输入：【命令】npm 两段闸门；【界面】点「重新核验」→ 运行态观察 → 放行 → 再点。
 * 预期：运行中按钮禁用且任务句柄单一；完成后按钮恢复；再次核验返回新句柄并完成。
 * 单号 REQ-20261031-004；单号 BUG-20260915-008（来源 bug-async-verify-20260915-008.test.mjs#S2 页面互斥面）。
 * 单号：REQ-20261031-004；BUG-20260915-008。 */
test('SC-TASK-VERIFY-02 运行中互斥与完成解除', async function test_SC_TASK_VERIFY_02_运行中互斥与完成解除(t) {
  const gate1 = Promise.withResolvers(), gate2 = Promise.withResolvers();
  const queue = [gate1.promise, gate2.promise]; // npm 每次运行取队首闸门（两段核验各一段）
  const f = await i_openConfirmation(t, 'develop', {
    gitChanges: [],
    seed(fs) { i_seedDevelopConfirm(fs); fs.writeFileSync('/mock/project/mock-test.js', 'process.exit(0)\n'); },
    setup(env) {
      f_seedScopedTest(env);
      const impl = {
        i_runSync: () => ({ status: 0, stdout: 'ok\n', stderr: '' }),
        i_run(argv, ctx, proc) {
          const g = queue.length ? queue.shift() : Promise.resolve();
          g.then(() => { proc.emit('exit', 0, null); proc.emit('close', 0, null); });
        },
      };
      mgr.t_defineUserCommand('npm', impl);
      mgr.t_defineUserCommand('node', impl);
    },
  });
  // 输入：点「重新核验」进入运行态
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f_lastTask(f)?.status, { message: "SC-TASK-VERIFY-02 运行中互斥与完成解除：() => f_lastTask(f)?.status" }).toBe('running');
  const firstTaskId = f_lastTask(f).taskId;
  // 预期 1：运行中「重新核验」按钮禁用（页面互斥面——防重复触发）
  await expect(f.page.locator('#confirmVerifyBtn'), "运行中「重新核验」按钮禁用（页面互斥面——防重复触发）：f.page.locator('#confirmVerifyBtn')").toBeDisabled();
  // 预期 2：运行中任务句柄单一——恰一次核验请求，任务端点回传同一 taskId（不重复起任务）
  assert.equal(f.requests('POST', f_VERIFY).length, 1, '运行中不得产生第二次核验请求');
  // 观察窗口改为可观察条件：页面任务轮询至少再推进一次后复核句柄与请求数
  const pollsBefore = f.requests('GET', f_TASK).length;
  await expect.poll(() => f.requests('GET', f_TASK).length, { timeout: 15_000 , message: "运行中任务句柄单一——恰一次核验请求，任务端点回传同一 taskId（不重复起任务）：() => f.requests('GET', f_TASK).length"}).toBeGreaterThan(pollsBefore);
  assert.equal(f_lastTask(f).taskId, firstTaskId, '运行中任务保持同一句柄');
  assert.equal(f.requests('POST', f_VERIFY).length, 1, '观察窗口内仍无重复核验请求');
  // 输入：放行第一段测试
  gate1.resolve();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000 , message: "运行中任务句柄单一——恰一次核验请求，任务端点回传同一 taskId（不重复起任务）：() => f_lastTask(f)?.status"}).toBe('done');
  // 预期 3：完成后按钮恢复可用（互斥解除）
  await expect(f.page.locator('#confirmVerifyBtn'), "完成后按钮恢复可用（互斥解除）：f.page.locator('#confirmVerifyBtn')").toBeEnabled();
  // 输入：再次点「重新核验」
  await f.page.locator('#confirmVerifyBtn').click();
  await expect.poll(() => f.requests('POST', f_VERIFY).length, { message: "完成后按钮恢复可用（互斥解除）：() => f.requests('POST', f_VERIFY).length" }).toBe(2);
  const again = f.requests('POST', f_VERIFY).at(-1);
  // 预期 4：互斥解除——再次返回 accepted 句柄且为新任务
  assert.equal(again.serverResponse.status, 200, `完成后互斥应解除：${JSON.stringify(again.serverResponse.json)}`);
  assert.equal(again.serverResponse.json.accepted, true, '完成后可再次核验');
  assert.notEqual(again.serverResponse.json.task.taskId, firstTaskId, '再次核验为新任务句柄');
  // 收尾：放行第二段，任务落定不跨用例悬挂
  gate2.resolve();
  await expect.poll(() => f_lastTask(f)?.status, { timeout: 20_000 , message: "互斥解除——再次返回 accepted 句柄且为新任务：() => f_lastTask(f)?.status"}).toBe('done');
});
