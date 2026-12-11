// REQ-20261211-003 耗时门禁用例（分析阶段红灯：两条真实等待定时器的用例尚未改用页面假时钟）。
// 真实页面与生产前后端，环境边界使用 litenvi-node（lite 链）：本文件经 lite-board 统一入口装配
// 世界，再于世界内经虚拟 node --test 整文件单独运行两条目标用例文件（同 build-docs-prompt.test.mjs
// SC-BUILD-DOC-PROMPT-11 的耗时门禁口径）——内层真实执行生产页面链路（真实浏览器与前后端），
// 产出真实 TAP 与逐用例耗时。目标用例与被观测行为：
// · scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs 的
//   testReviewFailureReasonStaysBesideButtonAndRetry（失败提示自动消失，等真实时间约 4.3 秒）；
// · scripts/tests/ui/batch/batch-commit-retire.test.mjs 的
//   SC-BATCH-COMMIT-03 已完成条目未提交徽标（等页面 2 秒轮询发出取提交状态请求，约 3.0 秒）。
// 红灯背景：登记时两条用例都未启用页面假时钟（REQ-20261208-006 的 pageClock 统一入口），等的是
// 真实时间——逐用例 duration_ms 远超 1500 毫秒阈值；开发改用假时钟显式推进后本组门禁转绿。
// 用例注释格式：用例上方一段「场景」；语句中「输入」标记输入；断言按「预期 1/2/…」逐条注释。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

/** 运行一个目标测试文件：世界内虚拟 node --test 整文件运行（独立 Worker、真实执行），45 秒看门狗；
 * 汇集 TAP 输出等待进程关闭。只装配与观测，不做断言——本身不是用例。 */
async function f_runTestFile(targetPath) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT'));
  const child = liteChildProcess.spawn('node', ['--test', targetPath], { cwd: i_PROJECT_ROOT, env, timeout: 45000, killSignal: 'SIGKILL' });
  let tap = '';
  child.stdout.on('data', chunk => { tap += chunk; });
  child.stderr.on('data', chunk => { tap += chunk; });
  const closed = await liteChildProcess.waitForClose(child);
  return { closed, tap };
}

/** 读取 TAP 顶层逐用例结果：# Subtest: 名称 → ok/not ok N - 同名 → 缩进 duration_ms 数值；
 * 返回 名称 → { ok, duration } 映射（duration 毫秒，0 表示该用例块未读到耗时行）。只解析文本，
 * 不做断言——本身不是用例。文件尾的汇总行（# duration_ms 数字，无冒号）不会命中用例块解析。 */
function f_subtestDurations(tap) {
  const rows = new Map();
  let pending = null;
  let armed = false;
  for (const line of String(tap).split('\n')) {
    const sub = /^# Subtest: (.+)$/.exec(line);
    if (sub) {
      pending = sub[1];
      armed = false;
      continue;
    }
    const done = /^(ok|not ok) \d+ - (.+)$/.exec(line);
    if (done && pending === done[2]) {
      armed = true;
      if (!rows.has(pending)) rows.set(pending, { ok: done[1] === 'ok', duration: 0 });
      continue;
    }
    const duration = /^\s+duration_ms: (\d+(?:\.\d+)?)/.exec(line);
    if (duration && armed && pending !== null && rows.has(pending) && rows.get(pending).duration === 0) {
      rows.get(pending).duration = Number(duration[1]);
    }
  }
  return rows;
}

/**
 * 场景：发布文档「审核失败留痕与重试」用例改用页面假时钟后的整文件耗时门禁——目标用例断言内容
 * 不变的前提下，不再靠真实时间等失败提示自动消失（三次约 1 秒的轮询等待）。
 * 输入：【界面】lite-board 世界装配（空看板，仅承载世界内虚拟 node --test）；【文件】
 * scripts/tests/ui/build/build-review-approve-busy-bug-20261207-008.test.mjs 整文件 3 条用例
 * 真实运行（45 秒看门狗，超时强杀按失败计）。
 * 预期：内层文件整体通过（退出码 0，同文件未启用假时钟的其余用例照常）；目标用例
 * testReviewFailureReasonStaysBesideButtonAndRetry 在 TAP 顶层恰好执行一次且为 ok；其
 * duration_ms 低于 1500 毫秒（红灯形态：当前约 4300 毫秒，等待尚未消除）。
 * 单号：REQ-20261211-003（SC-1、SC-3、SC-4、SC-5）。
 */
test('SC-1 审核失败提示用例整文件门禁：全部通过且目标用例低于1500毫秒', async function test_SC_1_审核失败提示用例改用页面假时钟门禁(t) {
  // 输入：ui 世界装配——世界内虚拟 node --test 于独立 Worker 单独运行目标文件（真实浏览器与前后端）
  await i_openBoard(t);
  const target = fileURLToPath(new URL('../build/build-review-approve-busy-bug-20261207-008.test.mjs', import.meta.url));
  const { closed, tap } = await f_runTestFile(target);
  const name = 'testReviewFailureReasonStaysBesideButtonAndRetry';
  const rounds = tap.split('\n').filter(line => line === `# Subtest: ${name}`).length;
  // 预期 1：内层文件整体通过——目标用例断言内容不变与其余用例照常运行的共同证据（含 45 秒看门狗：
  // 超时强杀的退出码为 null、同样不等于 0）
  assert.equal(closed.code, 0, `审核失败提示用例所在文件应整体通过（退出码 ${closed.code}、signal ${closed.signal}）：${tap.slice(0, 600)}`);
  // 预期 2：目标用例在 TAP 顶层恰好执行一次且为 ok——耗时读数对应的正是这条用例的通过运行
  assert.equal(rounds, 1, `目标用例 ${name} 应在内层 TAP 顶层恰好执行一次（实际 ${rounds} 次）：${tap.slice(0, 300)}`);
  const row = f_subtestDurations(tap).get(name);
  assert.ok(row && row.ok, `目标用例 ${name} 应报告 ok（实得 ${row ? JSON.stringify(row) : '未找到'}）：${tap.slice(0, 300)}`);
  // 预期 3：目标用例自身耗时低于 1500 毫秒——假时钟显式推进后不再出现三次约 1 秒的真实轮询等待
  // （红灯形态：登记时未启用页面假时钟，实测约 4300 毫秒）
  assert.ok(row.duration > 0 && row.duration < 1500,
    `审核失败提示用例单独运行耗时（TAP duration_ms）应低于 1500ms（实际 ${row.duration}ms，三次约 1 秒的失败提示真实等待尚未消除）：${tap.slice(0, 300)}`);
});

/**
 * 场景：批量提交徽标「已完成条目未提交徽标」用例改用页面假时钟后的整文件耗时门禁——目标用例
 * 断言内容不变的前提下，不再靠真实时间等页面 2 秒轮询发出取提交状态的请求。
 * 输入：【界面】lite-board 世界装配（空看板，仅承载世界内虚拟 node --test）；【文件】
 * scripts/tests/ui/batch/batch-commit-retire.test.mjs 整文件 4 条用例真实运行（45 秒看门狗，
 * 超时强杀按失败计）。
 * 预期：内层文件整体通过（退出码 0，同文件未启用假时钟的其余用例照常）；目标用例
 * SC-BATCH-COMMIT-03 已完成条目未提交徽标 在 TAP 顶层恰好执行一次且为 ok；其 duration_ms
 * 低于 1500 毫秒（红灯形态：当前约 3000 毫秒，2 秒轮询等待尚未消除）。
 * 单号：REQ-20261211-003（SC-2、SC-3、SC-4、SC-5）。
 */
test('SC-2 批量提交徽标用例整文件门禁：全部通过且目标用例低于1500毫秒', async function test_SC_2_批量提交徽标用例改用页面假时钟门禁(t) {
  // 输入：ui 世界装配——世界内虚拟 node --test 于独立 Worker 单独运行目标文件（真实浏览器与前后端）
  await i_openBoard(t);
  const target = fileURLToPath(new URL('../batch/batch-commit-retire.test.mjs', import.meta.url));
  const { closed, tap } = await f_runTestFile(target);
  const name = 'SC-BATCH-COMMIT-03 已完成条目未提交徽标';
  const rounds = tap.split('\n').filter(line => line === `# Subtest: ${name}`).length;
  // 预期 1：内层文件整体通过——目标用例断言内容不变与其余用例照常运行的共同证据（含 45 秒看门狗：
  // 超时强杀的退出码为 null、同样不等于 0）
  assert.equal(closed.code, 0, `批量提交徽标用例所在文件应整体通过（退出码 ${closed.code}、signal ${closed.signal}）：${tap.slice(0, 600)}`);
  // 预期 2：目标用例在 TAP 顶层恰好执行一次且为 ok——耗时读数对应的正是这条用例的通过运行
  assert.equal(rounds, 1, `目标用例 ${name} 应在内层 TAP 顶层恰好执行一次（实际 ${rounds} 次）：${tap.slice(0, 300)}`);
  const row = f_subtestDurations(tap).get(name);
  assert.ok(row && row.ok, `目标用例 ${name} 应报告 ok（实得 ${row ? JSON.stringify(row) : '未找到'}）：${tap.slice(0, 300)}`);
  // 预期 3：目标用例自身耗时低于 1500 毫秒——假时钟显式推进一个轮询周期后不再真实等待 2 秒轮询
  // （红灯形态：登记时未启用页面假时钟，实测约 3000 毫秒）
  assert.ok(row.duration > 0 && row.duration < 1500,
    `已完成条目未提交徽标用例单独运行耗时（TAP duration_ms）应低于 1500ms（实际 ${row.duration}ms，页面 2 秒轮询的真实等待尚未消除）：${tap.slice(0, 300)}`);
});
