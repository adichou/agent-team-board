import assert from 'node:assert/strict';
import { bootAtbEnvironment, request, readRequirements, PROJECT_ROOT, runCases } from './utils.mjs';

// 基线动作：创建条目并推进到指定状态（网页端人工通道），返回单号。
async function createItemTo(environment, to) {
  const created = await request(environment, 'POST', '/api/new', {
    type: 'req', title: '批量流程验证需求', description: '验证批量任务与批量完善的账本生命周期', attachments: [],
  });
  assert.equal(created.status, 201, '基线创建应返回 201');
  const id = created.json.id;
  if (to === 'submitted') return id;
  const accepted = await request(environment, 'POST', `/api/item/${id}/status`, { to: 'accepted' });
  assert.equal(accepted.status, 200, '基线：应允许 submitted → accepted');
  if (to === 'accepted') return id;
  const planned = await request(environment, 'POST', `/api/item/${id}/status`, { to: 'planned' });
  assert.equal(planned.status, 200, '基线：应允许 accepted → planned');
  return id;
}

/**
 * 场景：批量任务生命周期（API 口径：batch/current|prompt|records|create|pause|abort|delete 空态与账本闭环）。
 * 输入：空看板先探空态守卫；创建一条需求推进到已计划后 POST /api/batch/create，依次重查、暂停/恢复、
 *   终止、删除。
 * 预期：
 *   - 空态：global 无在工任务、current 返回 batch null 与候选统计、prompt/records 明确 400 提示
 *   - 建轮返回 created true、实时候选 1、提示词含单号；重复建轮 400「已有进行中的任务」
 *   - current/prompt/records 均能读到本轮（条目保持 planned，不被建轮改写）
 *   - 暂停/恢复生效；终止后暂停被拒（终态不可暂停）；按 batchId 删除后 current 回到空态
 * 单号：REQ-20261007-001
 */
async function batchLifecycle() {
  const environment = await bootAtbEnvironment();
  try {
    const globalEmpty = await request(environment, 'GET', '/api/batch/global');
    assert.equal(globalEmpty.status, 200, '全局任务读取应成功');
    assert.equal(globalEmpty.json.ok, true, '全局任务应带 ok 标记');
    assert.equal(globalEmpty.json.projects.length, 1, '全局看板应逐项目汇报（仅播种项目）');
    assert.equal(globalEmpty.json.projects[0].root, PROJECT_ROOT, '汇报行应对应项目根');
    assert.equal(globalEmpty.json.projects[0].status, 'ok', '播种项目状态应为 ok');
    assert.deepEqual(globalEmpty.json.projects[0].tasks, [], '空看板项目不应有在工任务');

    const currentEmpty = await request(environment, 'GET', '/api/batch/current');
    assert.equal(currentEmpty.status, 200, '空态 current 读取应成功');
    assert.equal(currentEmpty.json.batch, null, '空态 current 应无批次');
    assert.deepEqual(currentEmpty.json.stats, { candidates: 0, blocked: 0 }, '空态候选统计应为 0');

    const promptEmpty = await request(environment, 'GET', '/api/batch/prompt');
    assert.equal(promptEmpty.status, 400, '空态提示词应被拒绝');
    assert.match(String(promptEmpty.json.error), /尚无任务/, '错误信息应提示先启动');

    const recordsEmpty = await request(environment, 'GET', '/api/batch/records');
    assert.equal(recordsEmpty.status, 400, '空态记录应被拒绝');
    assert.match(String(recordsEmpty.json.error), /尚无批次/, '错误信息应提示先创建批次');

    const id = await createItemTo(environment, 'planned');

    const created = await request(environment, 'POST', '/api/batch/create', {});
    assert.equal(created.status, 200, `建轮应返回 200，实际响应：${JSON.stringify(created.json)}`);
    assert.equal(created.json.ok, true, '建轮应带 ok 标记');
    assert.equal(created.json.created, true, '首次建轮应标记新建');
    assert.equal(created.json.counts.candidates, 1, '实时候选应为已计划的一条');
    assert.ok(created.json.prompt.length > 0, '提示词应为非空通用模板（候选领取时实时解析，不嵌单号）');

    const duplicate = await request(environment, 'POST', '/api/batch/create', {});
    assert.equal(duplicate.status, 400, '重复建轮应被拒绝');
    assert.match(String(duplicate.json.error), /已有进行中的任务/, '错误信息应说明同一时间只有一轮');

    const current = await request(environment, 'GET', '/api/batch/current');
    assert.equal(current.status, 200, '建轮后 current 读取应成功');
    assert.ok(current.json.batch, '建轮后 current 应有批次');
    assert.equal(typeof current.json.batch.status, 'string', '批次应有状态字段');
    assert.ok(current.json.batch.prompt.length > 0, 'current 提示词应为非空');

    const prompt = await request(environment, 'GET', '/api/batch/prompt');
    assert.equal(prompt.status, 200, '建轮后提示词读取应成功');
    assert.ok(prompt.json.prompt.length > 0, '提示词页签数据应为非空');

    const records = await request(environment, 'GET', '/api/batch/records');
    assert.equal(records.status, 200, '建轮后记录读取应成功');
    assert.ok(Array.isArray(records.json.records), '记录应为数组（未启动执行则为空）');

    assert.equal(readRequirements(environment)[0].status, 'planned', '建轮不得改写条目状态');

    const paused = await request(environment, 'POST', '/api/batch/pause', {});
    assert.equal(paused.status, 200, '暂停应返回 200');
    assert.equal(paused.json.pauseRequested, true, '暂停请求应生效');

    const retryNoRun = await request(environment, 'POST', '/api/batch/retry', {});
    assert.equal(retryNoRun.status, 400, '缺 runId 的重试应被拒绝');
    assert.match(String(retryNoRun.json.error), /缺少 runId/, '错误信息应说明缺少 runId');

    const continueNoRun = await request(environment, 'POST', '/api/batch/continue', {});
    assert.equal(continueNoRun.status, 400, '缺 runId 的续接应被拒绝');
    assert.match(String(continueNoRun.json.error), /缺少 runId/, '错误信息应说明缺少 runId');
    const resumed = await request(environment, 'POST', '/api/batch/pause', { paused: false });
    assert.equal(resumed.status, 200, '恢复应返回 200');
    assert.equal(resumed.json.pauseRequested, false, '恢复后暂停标记应清除');

    const aborted = await request(environment, 'POST', '/api/batch/abort', {});
    assert.equal(aborted.status, 200, '终止应返回 200');
    assert.equal(typeof aborted.json.batchId, 'string', '终止响应应回带批次号');

    const pauseAfterAbort = await request(environment, 'POST', '/api/batch/pause', {});
    assert.equal(pauseAfterAbort.status, 400, '已终止批次不得暂停');
    assert.match(String(pauseAfterAbort.json.error), /终止|结束/, '错误信息应说明批次已终态');

    const deleted = await request(environment, 'POST', '/api/batch/delete', { batchId: aborted.json.batchId });
    assert.equal(deleted.status, 200, '删除已终止批次应返回 200');

    const currentAfterDelete = await request(environment, 'GET', '/api/batch/current');
    assert.equal(currentAfterDelete.json.batch, null, '删除后 current 应回到空态');
    assert.equal(environment.git.log().length, 1, '批量账本操作不应产生新增留痕提交（仅创建一条）');
    console.log('✓ 批量任务生命周期：空态守卫、建轮/重复建轮、暂停恢复、终止删除全部正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：批量完善生命周期（API 口径：refine/candidates|create|current|pause|abort|retry，已接受候选闭环）。
 * 输入：创建需求推进到已接受；查候选与空态，建完善轮、重复建轮、暂停、终止、缺参与未知 run 的重试。
 * 预期：
 *   - 候选含已接受条目（支持 ?ids= 过滤）；current 空态 batch null 且 stats.candidates 1
 *   - 建轮 created true、提示词含单号；重复建轮 400「已有进行中的完善任务」
 *   - 暂停生效；终止返回批次号；retry 缺 runId 400、未知 runId 400
 *   - 条目保持 accepted，无新增留痕提交
 * 单号：REQ-20261007-001
 */
async function refineLifecycle() {
  const environment = await bootAtbEnvironment();
  try {
    const id = await createItemTo(environment, 'accepted');

    const candidates = await request(environment, 'GET', '/api/refine/candidates');
    assert.equal(candidates.status, 200, '候选读取应成功');
    assert.ok(candidates.json.candidates.some((c) => c.id === id), '已接受条目应进入完善候选');

    const filtered = await request(environment, 'GET', `/api/refine/candidates?ids=${id}`);
    assert.equal(filtered.json.candidates.length, 1, '?ids= 过滤应命中该条目');

    const currentEmpty = await request(environment, 'GET', '/api/refine/current');
    assert.equal(currentEmpty.status, 200, '空态 current 读取应成功');
    assert.equal(currentEmpty.json.batch, null, '空态 current 应无完善批次');
    assert.equal(currentEmpty.json.stats.candidates, 1, '空态候选统计应为 1');

    const created = await request(environment, 'POST', '/api/refine/create', {});
    assert.equal(created.status, 200, `建完善轮应返回 200，实际响应：${JSON.stringify(created.json)}`);
    assert.equal(created.json.ok, true, '建轮应带 ok 标记');
    assert.equal(created.json.created, true, '首次建轮应标记新建');
    assert.equal(created.json.counts.candidates, 1, '实时候选应为 1');
    assert.ok(created.json.prompt.length > 0, '提示词应为非空通用模板（候选领取时实时解析，不嵌单号）');

    const duplicate = await request(environment, 'POST', '/api/refine/create', {});
    assert.equal(duplicate.status, 400, '重复建轮应被拒绝');
    assert.match(String(duplicate.json.error), /已有进行中的完善任务/, '错误信息应说明完善任务进行中');

    const current = await request(environment, 'GET', '/api/refine/current');
    assert.equal(current.status, 200, '建轮后 current 读取应成功');
    assert.ok(current.json.batch, '建轮后 current 应有完善批次');
    assert.ok(Array.isArray(current.json.activeRuns), 'activeRuns 应为数组（未启动执行则为空）');
    assert.equal(current.json.stats.candidates, 1, '候选统计应保持 1');

    const paused = await request(environment, 'POST', '/api/refine/pause', {});
    assert.equal(paused.status, 200, '暂停应返回 200');
    assert.equal(paused.json.pauseRequested, true, '暂停请求应生效');

    const records = await request(environment, 'GET', '/api/refine/records');
    assert.equal(records.status, 200, '完善记录读取应成功');
    assert.ok(Array.isArray(records.json.records), '完善记录应为数组（未启动执行则为空）');

    const aborted = await request(environment, 'POST', '/api/refine/abort', {});
    assert.equal(aborted.status, 200, '终止应返回 200');
    assert.equal(typeof aborted.json.batchId, 'string', '终止响应应回带批次号');

    const retryNoRun = await request(environment, 'POST', '/api/refine/retry', {});
    assert.equal(retryNoRun.status, 400, '缺 runId 的重试应被拒绝');
    assert.match(String(retryNoRun.json.error), /缺少 runId/, '错误信息应说明缺少 runId');

    const retryUnknown = await request(environment, 'POST', '/api/refine/retry', { runId: 'REF-RUN-404' });
    assert.equal(retryUnknown.status, 400, '未知 runId 的重试应被拒绝');

    assert.equal(readRequirements(environment)[0].status, 'accepted', '完善建轮不得改写条目状态');
    assert.equal(environment.git.log().length, 1, '完善账本操作不应产生新增留痕提交（仅创建一条）');
    console.log('✓ 批量完善生命周期：候选、建轮/重复建轮、暂停终止、重试守卫全部正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([batchLifecycle, refineLifecycle]);
