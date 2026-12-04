// REQ-20260908-024 AI 测试 loop——回执边界与队列保持行为的补充黑盒用例（QA 第二轮头脑风暴补漏）：
// release 回执、本轮已交失败回执后的队列跳过、本次上报已做过 AI 测试不再派发、重复 / 缺参回执被拒、
// 期间重新上报被拒、非 litenvi 项目核验未启用如实注明、指定轮 release 回执后本轮自动结束。
// atb 经 lite 虚拟 node 子进程执行真实入口（package.json 的 bin 声明），Git 走内存 Git（支持 worktree），
// 项目数据只落 lite 内存卷。共享装配见 scripts/tests/lib/qa-loop-world.mjs。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import { i_qaCaseSection, i_qaDir, i_qaItem, i_qaSample, i_qaWorld, i_qaWrite } from '../../lib/qa-loop-world.mjs';
import { i_createHumanTerminal, i_createMockAgent } from '../../lib/mock-agent.mjs';

// 私有：装配世界并建立宿主 Agent 与人工终端——atb 命令经 lite-ai-agent 宿主实例发起（package.json 的 bin 声明入口）。
function f_world(t, options) {
  const w = i_qaWorld(t, options);
  return { ...w, agent: i_createMockAgent({ projectRoot: w.root }), human: i_createHumanTerminal({ projectRoot: w.root }) };
}

// 私有：本文件常用条目编号（上报时间 A 早于 B）。
const f_A = i_qaItem(1).id;
const f_B = i_qaItem(2).id;
const f_SUMMARY = '补了一条边界用例，并如实记录结果';

// 私有：多行输出里最后一行 JSON（部分回执命令先打 ✓ 提示行再打 JSON 回执行）。
function f_lastJson(out) {
  const lines = String(out).trim().split('\n');
  return JSON.parse(lines[lines.length - 1]);
}

// 私有：装配世界并领取 A；返回世界、领取回执和 QA 的工作根（工作区或非 Git 时的项目根）。
async function f_claimed(t, { items = [i_qaItem(1)], files = {}, litenvi = true } = {}) {
  const w = f_world(t, { items, files, litenvi });
  const next = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  return { w, next, root: next.worktree?.path ?? w.root };
}

// 私有：生成一条新用例并把用例代码与用例说明写进 QA 的工作根（模拟 QA 子代理的落盘）。
function f_addCase(w, root, { methodName, caseName, number = '1.2', file = `${i_qaDir}/added-req-20261204-771.test.mjs` }) {
  const sample = i_qaSample(w, { itemId: f_A, file, methodName, caseName });
  i_qaWrite(root, sample.path, sample.source);
  fs.appendFileSync(w.casesPath(f_A, root), i_qaCaseSection({ number, title: caseName, file, methodName, expect: '帮助命令的退出码与登记一致。' }));
  return sample;
}

// 私有：交 done 回执（默认带摘要），返回命令原始结果。
function f_done(w, runId, ...extra) {
  return w.agent.run(['test', 'done', runId, '--summary', f_SUMMARY, ...extra, '--json']);
}

// 私有：装配「已领取并补了一条用例」的现场，供回执类用例直接使用。
async function f_claimedWithCase(t, options = {}) {
  const { w, next, root } = await f_claimed(t, options);
  f_addCase(w, root, { methodName: 'testReceiptBoundary', caseName: '边界：回执边界场景的新增用例' });
  return { w, next, root };
}

// 私有：dev 当前提交（合回是否发生的磁盘事实）。
function f_devTip(w) {
  return w.gitAt(w.root, ['rev-parse', 'HEAD']).stdout;
}

/**
 * 场景：1.22 释放回执（atb test release）：没开始就换单时释放未回执的领取。
 * 输入：【命令】test next 领到 A → test release <RUN-ID> --reason → test check → 再次 test next。
 * 预期 1：运行记为 interrupted、原因落账、认领锁释放、工作区停放保留现场；预期 2：核对计数「已释放」为 1；
 * 预期 3：条目仍是待测试，能被下一次领取重新领到（新运行编号）。
 * 单号：REQ-20260908-024。
 */
test('1.22 释放回执释放条目并可再领', async function test_1_22_释放回执释放条目并可再领(t) {
  const { w, next } = await f_claimed(t);
  // 输入：没开始就换单，释放领取
  const released = await w.agent.run(['test', 'release', next.runId, '--reason', '示例：还没开始就换了任务', '--json']);
  assert.equal(released.code, 0, `释放回执应成功：${released.err || released.out}`);
  const receipt = f_lastJson(released.out);
  // 预期 1：运行 interrupted、原因落账、锁释放、工作区停放
  assert.equal(receipt.result, 'interrupted', `释放回执应标记 interrupted：${released.out}`);
  assert.equal(receipt.itemId, f_A, '释放回执应指向被释放的条目');
  const run = w.run(next.runId);
  assert.equal(run.phase, 'interrupted', '释放后运行记录应为 interrupted');
  assert.match(run.reason, /换了任务/, '释放原因应随运行记录落账');
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '释放后条目认领锁应被释放');
  assert.equal(run.worktree?.state, 'parked', 'Git 项目的释放应停放工作区保留现场');
  assert.equal(fs.existsSync(next.worktree.path), true, '停放不应删除工作区现场');
  // 预期 2：核对计数「已释放」为 1
  const check = await w.agent.json(['test', 'check']);
  assert.equal(check.counts.released, 1, `核对计数应把释放计入「已释放」：${JSON.stringify(check.counts)}`);
  // 预期 3：条目仍是待测试，可被下一次领取重新领到
  const again = await w.agent.json(['test', 'next', '--by', 'qa-2']);
  assert.equal(again.itemId, f_A, '释放后的条目应能被下一次领取领到');
  assert.notEqual(again.runId, next.runId, '重新领取应是新的运行记录');
});

/**
 * 场景：1.20 本轮已交失败回执的条目不再被本轮重复领取。
 * 输入：【命令】test next 领到 A → test fail 交失败回执 → 再次 test next。
 * 预期：队列跳过 A 并如实给出「本轮已交失败回执」的跳过原因；不重复创建运行记录；认领锁已释放。
 * 单号：REQ-20260908-024。
 */
test('1.20 本轮已交失败回执的条目不再重领', async function test_1_20_本轮已交失败回执的条目不再重领(t) {
  const w = f_world(t, { items: [i_qaItem(1)] });
  const next = await w.agent.json(['test', 'next', '--by', 'qa-1']);
  // 输入：A 交失败回执后再次领取
  await w.agent.call(['test', 'fail', next.runId, '--reason', '示例回执：本条本轮不再处理']);
  const after = await w.agent.run(['test', 'next', '--by', 'qa-2', '--json']);
  assert.equal(after.code, 0, `本轮跳过是预期调度态，应按退出码 0 返回：${after.err || after.out}`);
  const parsed = JSON.parse(after.out);
  // 预期：跳过并说明原因，不重复建运行记录
  assert.equal(parsed.stop, 'finished', `本轮已交失败回执后再次领取应取空即停：${after.out}`);
  assert.match(parsed.notice ?? '', new RegExp(f_A), '提示应点名被跳过的条目');
  assert.match(parsed.notice ?? '', /失败回执/, '提示应说明是本轮已交失败回执');
  assert.deepEqual(w.runIds(), [next.runId], '同一轮不得为同一条目重复创建运行记录');
  assert.equal(fs.existsSync(w.lockPath(f_A)), false, '失败回执后条目认领锁应已释放');
});

/**
 * 场景：1.21 本次上报已做过 AI 测试（done 且合回成功）的条目不再被派发。
 * 输入：【命令】test next 领到 A → 补用例 → test done 全绿合回 → 再次 test next。
 * 预期：队列跳过 A，原因「本次上报已做过 AI 测试」；不新建运行记录；条目仍停在待测试等人工确认。
 * 单号：REQ-20260908-024。
 */
test('1.21 已做过_AI_测试的上报不再派发', async function test_1_21_已做过_AI_测试的上报不再派发(t) {
  const { w, next } = await f_claimedWithCase(t);
  // 输入：全绿 done 合回成功
  const done = await f_done(w, next.runId);
  assert.equal(done.code, 0, `全绿 done 应成功：${done.err || done.out}`);
  assert.equal(w.run(next.runId).merge.status, 'committed', '装配：done 后新用例应已合回');
  // 输入：合回成功后再次领取
  const after = await w.agent.run(['test', 'next', '--by', 'qa-2', '--json']);
  const parsed = JSON.parse(after.out);
  // 预期：跳过并说明同一上报已做过 AI 测试
  assert.equal(parsed.stop, 'finished', `已做过 AI 测试后再次领取应取空即停：${after.out}`);
  assert.match(parsed.notice ?? '', new RegExp(f_A), '提示应点名被跳过的条目');
  assert.match(parsed.notice ?? '', /已做过 AI 测试/, '提示应说明本次上报已做过 AI 测试');
  assert.deepEqual(w.runIds(), [next.runId], '不得为同一上报重复创建运行记录');
  // 条目停在待测试等人工确认：状态与上报标记都不被改写
  const st = w.status(f_A);
  assert.equal(st.status, 'in-progress', '全绿后条目应停在待测试（in-progress）');
  assert.equal(st.agentCompletedAt, i_qaItem(1).reportedAt, '全绿后上报标记不应被改写');
});

/**
 * 场景：1.23 指定条目轮的 release 回执落地后本轮自动结束。
 * 输入：【命令】test next <B> 指定领取 → 查看 loop 状态 → test release <RUN-ID> → 再查看 loop 状态。
 * 预期：指定领取后本轮带指定标记、无结束时间；release 后本轮写 finishedAt 并清除指定标记，面板可再点开始。
 * 单号：REQ-20260908-024。
 */
test('1.23 指定轮_release_回执后本轮自动结束', async function test_1_23_指定轮_release_回执后本轮自动结束(t) {
  const w = f_world(t, { items: [i_qaItem(1), i_qaItem(2)] });
  // 输入：指定领取 B
  const next = await w.agent.json(['test', 'next', f_B, '--by', 'qa-1']);
  assert.equal(next.itemId, f_B, '装配：指定领取应领到 B');
  const loopBefore = JSON.parse(fs.readFileSync(w.loopPath, 'utf8'));
  assert.equal(loopBefore.specifiedItemId, f_B, '指定领取后本轮应带指定条目标记');
  assert.equal(loopBefore.finishedAt, null, '指定条目未收尾时本轮不应结束');
  // 输入：release 回执落地
  const released = await w.agent.run(['test', 'release', next.runId, '--json']);
  assert.equal(released.code, 0, `释放回执应成功：${released.err || released.out}`);
  // 预期：本轮自动结束、指定标记清除
  const loopAfter = JSON.parse(fs.readFileSync(w.loopPath, 'utf8'));
  assert.equal(typeof loopAfter.finishedAt, 'string', '指定条目收尾后本轮应自动结束（写 finishedAt）');
  assert.equal(loopAfter.specifiedItemId, null, '收尾后应清除指定条目标记，面板可再点开始');
  assert.equal(w.run(next.runId).phase, 'interrupted', '释放的运行记录应为 interrupted');
});

/**
 * 场景：5.7 done 合回成功后对同一运行重复交 done 回执。
 * 输入：【命令】全绿 done 成功 → 再次 atb test done <同一 RUN-ID>。
 * 预期：重复回执被拒（退出码非 0，提示已完成无需重复），运行记录不被改写。
 * 单号：REQ-20260908-024。
 */
test('5.7 done_成功后重复回执被拒', async function test_5_7_done_成功后重复回执被拒(t) {
  const { w, next } = await f_claimedWithCase(t);
  const first = await f_done(w, next.runId);
  assert.equal(first.code, 0, `装配：首次 done 应成功：${first.err || first.out}`);
  const runBefore = fs.readFileSync(w.runPath(next.runId), 'utf8');
  // 输入：同一运行重复交 done
  const again = await f_done(w, next.runId);
  // 预期：被拒且运行记录不被改写
  assert.notEqual(again.code, 0, '重复 done 回执必须被拒');
  assert.match(again.err + again.out, /已完成|无需重复回执/, '拒绝原因应说明该运行已完成、无需重复回执');
  assert.equal(fs.readFileSync(w.runPath(next.runId), 'utf8'), runBefore, '被拒的重复回执不得改写运行记录');
});

/**
 * 场景：5.8 done 回执缺少 --summary（空值边界）。
 * 输入：【命令】test next 领取 → 补用例 → atb test done <RUN-ID>（不带 --summary）。
 * 预期：被拒（退出码非 0，提示必须携带 summary），运行仍在途可补齐后重试，改动未进入来源分支。
 * 单号：REQ-20260908-024。
 */
test('5.8 done_缺_summary_被拒', async function test_5_8_done_缺_summary_被拒(t) {
  const { w, next, root } = await f_claimedWithCase(t);
  const devBefore = f_devTip(w);
  // 输入：不带 --summary 的 done
  const result = await w.agent.run(['test', 'done', next.runId, '--json']);
  // 预期：被拒，运行仍在途
  assert.notEqual(result.code, 0, '缺 summary 的 done 必须被拒');
  assert.match(result.err + result.out, /summary/, '拒绝原因应说明 done 必须携带 summary');
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途，补齐摘要后可重试');
  assert.equal(f_devTip(w), devBefore, '被拒的回执不得进入来源分支');
  void root;
});

/**
 * 场景：5.9 fail 回执缺少 --reason（空值边界）。
 * 输入：【命令】test next 领取 → atb test fail <RUN-ID>（不带 --reason）。
 * 预期：被拒（退出码非 0，提示必须携带 reason），运行仍在途、认领锁保留、工作区未停放。
 * 单号：REQ-20260908-024。
 */
test('5.9 fail_缺_reason_被拒', async function test_5_9_fail_缺_reason_被拒(t) {
  const { w, next } = await f_claimed(t);
  // 输入：不带 --reason 的 fail
  const result = await w.agent.run(['test', 'fail', next.runId, '--json']);
  // 预期：被拒，运行仍在途
  assert.notEqual(result.code, 0, '缺 reason 的 fail 必须被拒');
  assert.match(result.err + result.out, /reason/, '拒绝原因应说明 fail 必须携带 reason');
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途');
  assert.equal(fs.existsSync(w.lockPath(f_A)), true, '被拒后条目认领锁应保留给本轮现场');
});

/**
 * 场景：5.10 AI 测试期间条目被开发重新上报（上报时间变化），done 回执的基线已过期。
 * 输入：【命令】test next 领取 → 开发在条目上重新上报（agentCompletedAt 变化）→ 补用例 → atb test done。
 * 预期：done 被拒（提示重新上报、指引改用 fail），运行仍在途；条目状态与 owner 不被回执改写。
 * 单号：REQ-20260908-024。
 */
test('5.10_期间被重新上报的_done_被拒', async function test_5_10_期间被重新上报的_done_被拒(t) {
  const { w, next, root } = await f_claimedWithCase(t);
  // 输入：开发在 AI 测试期间重新上报（上报标记变化）
  const reReportedAt = '2026-12-04T03:00:00.000Z';
  w.patchStatus(f_A, {
    agentCompletedAt: reReportedAt,
    lastReport: { at: reReportedAt, coverage: null, framework: 'node:test', summary: '修复后重新上报', runId: null },
  });
  const result = await f_done(w, next.runId);
  // 预期：基线过期，done 被拒并指引改用 fail
  assert.notEqual(result.code, 0, '期间被重新上报后 done 必须被拒（领取基线已过期）');
  assert.match(result.err + result.out, /重新上报/, '拒绝原因应说明条目被重新上报、基线过期');
  assert.match(result.err + result.out, /fail/, '拒绝原因应指引改用 atb test fail');
  assert.equal(w.run(next.runId).phase, 'reserved', '被拒后运行应仍在途');
  assert.equal(w.status(f_A).owner, null, '被拒的回执不得改写条目 owner');
  void root;
});

/**
 * 场景：5.11 非 litenvi 项目的 done 回执：新用例核验门槛未启用，须如实注明且不影响收口。
 * 输入：【文件】项目清单未声明 litenvi-node。【命令】test next 领取 → 补用例 → atb test done。
 * 预期 1：done 成功、运行核验标记为 skipped，notes 如实说明核验未启用；预期 2：逐条绿红为空、
 * 全轮按全绿收口（无红灯 → 停在待测试），新用例仍随收口合回。
 * 单号：REQ-20260908-024。
 */
test('5.11 非_litenvi_项目核验未启用如实注明', async function test_5_11_非_litenvi_项目核验未启用如实注明(t) {
  const { w, next } = await f_claimedWithCase(t, { litenvi: false });
  // 输入：done 回执
  const done = await f_done(w, next.runId);
  assert.equal(done.code, 0, `非 litenvi 项目的 done 应照常收口：${done.err || done.out}`);
  const run = w.run(next.runId);
  // 预期 1：核验未启用如实注明
  assert.equal(run.verification, 'skipped', '未引入 litenvi 时核验标记应为 skipped');
  assert.match((run.notes || []).join('\n'), /litenvi/, 'notes 应如实说明核验未启用及原因');
  assert.deepEqual(run.cases, [], '核验未启用时不得伪造逐条绿红结果');
  // 预期 2：按全绿收口（无红灯 → 停在待测试），新用例仍合回
  assert.equal(run.phase, 'done', 'done 回执应收口完成');
  assert.deepEqual(run.counts, { green: 0, red: 0 }, '没有经过核验的用例不得计入绿红计数');
  assert.equal(run.merge.status, 'committed', '新用例仍应随收口合回来源分支');
  assert.equal(run.transition?.status, 'stayed-in-test', '没有红灯时条目应停在待测试');
});
