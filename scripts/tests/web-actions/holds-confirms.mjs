import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const NOW = '2026-10-08T04:00:00.000Z';
const ID = 'REQ-20261008-001';
const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;

// 受阻条目播种：in-progress 条目（模拟 Agent 已认领）+ 活动待人工决策记录（两项未答）。
// initialData 是装配期写通道：等价于「Agent 认领后 atb hold declare」完成时刻的世界状态。
function seedHoldWorld(filesystem, { state = 'holding' } = {}) {
  const itemDir = `${boardRootOf()}/data/requirements/${ID}`;
  filesystem.mkdirSync(itemDir, { recursive: true });
  filesystem.writeFileSync(`${itemDir}/README.md`, `# ${ID} 受阻待决策需求\n`);
  filesystem.writeFileSync(`${boardRootOf()}/runtime/status/${ID}.json`, JSON.stringify({
    id: ID, type: 'requirement', title: '受阻待决策需求', status: 'in-progress',
    parent: null, owner: 'codex', createdAt: NOW, updatedAt: NOW,
    agentCompletedAt: null, lastReport: null,
    history: [
      { at: NOW, from: null, to: 'submitted', by: 'board' },
      { at: NOW, from: 'submitted', to: 'accepted', by: 'board', note: '' },
      { at: NOW, from: 'accepted', to: 'planned', by: 'board', note: '人工置为已计划' },
      { at: NOW, from: 'planned', to: 'in-progress', by: 'codex', note: '认领（codex）' },
    ],
  }, null, 2));
  filesystem.mkdirSync(`${boardRootOf()}/runtime/holds`, { recursive: true });
  filesystem.writeFileSync(`${boardRootOf()}/runtime/holds/holds.json`, JSON.stringify({
    version: 1,
    items: state === 'holding' ? {
      [ID]: {
        state: 'holding', round: 1, itemId: ID,
        declaredAt: NOW, declaredBy: 'codex', runId: null,
        reason: '实施受阻：依赖接口未定',
        questions: [
          { id: 'q1', text: '接口 A 的鉴权方式？', answer: null, answeredAt: null, answeredBy: null, note: null },
          { id: 'q2', text: '兼容旧数据吗？', answer: null, answeredAt: null, answeredBy: null, note: null },
        ],
        events: [{ at: NOW, kind: 'declared', by: 'codex', note: '实施受阻：依赖接口未定' }],
      },
    } : {},
    archived: {},
  }, null, 2));
}

/**
 * 场景：待人工决策作答与复工（API 口径：GET /api/holds、GET /api/hold/:id、answer/resume 真实通路）。
 * 输入：fixture 铺设 in-progress 条目 + holding 记录（q1/q2 未答）；依次清单/详情、未知问题号作答、
 *   部分作答、未答齐复工、补齐、复工、终态过滤。
 * 预期：
 *   - 清单与详情：state holding、unanswered 2、状态 in-progress；作答后 unanswered 递减
 *   - 未知问题号 400；空 answers 400；未答齐复工 400 并列缺失问题号
 *   - 答齐后复工 200：条目回 planned，流转历史追加复工记录，hold 记录转 resumed
 *   - holding 过滤清单归零，all=1 可见 resumed 终态；无新增留痕提交
 * 单号：REQ-20261007-001
 */
async function holdAnswerResumeLifecycle() {
  const environment = await bootBoardActionEnvironment({ seed: (fs) => seedHoldWorld(fs) });
  const { answerHold, cancelHold, fetchHold, fetchHolds, resumeHold } = environment.exports.holds;
  const { answerConfirm, fetchConfirm, fetchConfirmDiff, fetchConfirmTask, fetchConfirms, keepConfirm } = environment.exports.confirms;
  const components = createComponents();
  try {
    const list = await environment.exports.holds.fetchHolds(components);
    assert.equal(list.status, 200, '待决策清单读取应成功');
    assert.equal(list.body.count, 1, '应有一条活动待决策');
    assert.equal(list.body.items[0].itemId, ID, '清单项应对应受阻条目');
    assert.equal(list.body.items[0].state, 'holding', '清单项应为待决策态');
    assert.equal(list.body.items[0].unanswered, 2, '应有两项未答');
    assert.equal(list.body.items[0].status, 'in-progress', '受阻条目应处于开发中');

    const detail = await environment.exports.holds.fetchHold(components, ID);
    assert.equal(detail.status, 200, '待决策详情读取应成功');
    assert.deepEqual(detail.body.questions.map((q) => q.id), ['q1', 'q2'], '详情应含两个问题号');
    assert.equal(detail.body.archivedRounds, 0, '首轮决策无归档');

    const unknownQuestion = await environment.exports.holds.answerHold(components, ID, {
      answers: [{ q: 'q9', text: '答非所问' }],
    });
    assert.equal(unknownQuestion.status, 400, '未知问题号作答应被拒绝');
    assert.match(String(unknownQuestion.body.error), /未知决策问题/, '错误信息应说明未知问题号');

    const emptyAnswers = await environment.exports.holds.answerHold(components, ID, { answers: [] });
    assert.equal(emptyAnswers.status, 400, '空作答应被拒绝');
    assert.match(String(emptyAnswers.body.error), /作答必须携带/, '错误信息应说明作答格式');

    const first = await environment.exports.holds.answerHold(components, ID, {
      answers: [{ q: 'q1', text: '走 Bearer 令牌' }],
    });
    assert.equal(first.status, 200, '首项作答应成功');
    assert.equal(first.body.unanswered, 1, '首项作答后应剩一项未答');
    assert.deepEqual(first.body.missing, ['q2'], '缺失清单应指向 q2');

    const resumeEarly = await environment.exports.holds.resumeHold(components, ID);
    assert.equal(resumeEarly.status, 400, '未答齐复工应被拒绝');
    assert.match(String(resumeEarly.body.error), /尚有 1 项决策未答/, '错误信息应列出未答数量');

    const second = await environment.exports.holds.answerHold(components, ID, {
      answers: [{ q: 'q2', text: '只兼容 v2 数据', note: 'v1 量小走人工' }],
    });
    assert.equal(second.status, 200, '次项作答应成功');
    assert.equal(second.body.ready, true, '答齐后应标记 ready');

    const resumed = await environment.exports.holds.resumeHold(components, ID);
    assert.equal(resumed.status, 200, `答齐复工应返回 200，实际响应：${JSON.stringify(resumed.body)}`);
    assert.equal(resumed.body.ok, true, '复工应带 ok 标记');
    assert.equal(resumed.body.status, 'planned', '复工后条目应回已计划');

    const stored = readRequirements(environment).find((x) => x.id === ID);
    assert.equal(stored.status, 'planned', '持久化状态应为已计划');
    assert.equal(stored.owner, null, '复工应清空认领人');
    assert.equal(stored.history.length, 5, '流转历史应追加复工一条');
    assert.match(String(stored.history[4].note), /待人工决策复工/, '复工备注应说明决策补齐');

    const activeAfter = await environment.exports.holds.fetchHolds(components);
    assert.equal(activeAfter.body.count, 0, '复工后活动清单应为空');
    const allAfter = await environment.exports.holds.fetchHolds(components, '1' === '1');
    assert.equal(allAfter.body.count, 1, 'all=1 应含终态记录');
    assert.equal(allAfter.body.items[0].state, 'resumed', '终态应为已复工');

    assert.equal(environment.git.log().length, 0, '决策与复工不应产生留痕提交');
    console.log('✓ 待人工决策：作答/未答齐复工守卫/答齐复工回已计划/终态过滤全部正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：待人工决策作废（API 口径：POST /api/hold/:id/cancel，条目状态不动）。
 * 输入：同一受阻世界，POST cancel 后重复 cancel。
 * 预期：
 *   - 作废返回 200 state cancelled；条目保持 in-progress（作废不改状态机）
 *   - 活动清单归零，all=1 可见 cancelled；重复作废 400「没有活动中的待人工决策声明」
 * 单号：REQ-20261007-001
 */
async function holdCancelKeepsItemStatus() {
  const environment = await bootBoardActionEnvironment({ seed: (fs) => seedHoldWorld(fs) });
  const { answerHold, cancelHold, fetchHold, fetchHolds, resumeHold } = environment.exports.holds;
  const { answerConfirm, fetchConfirm, fetchConfirmDiff, fetchConfirmTask, fetchConfirms, keepConfirm } = environment.exports.confirms;
  const components = createComponents();
  try {
    const cancelled = await environment.exports.holds.cancelHold(components, ID, { note: '按其他方式处理' });
    assert.equal(cancelled.status, 200, '作废应返回 200');
    assert.equal(cancelled.body.ok, true, '作废应带 ok 标记');
    assert.equal(cancelled.body.state, 'cancelled', '作废后记录应为 cancelled');

    assert.equal(readRequirements(environment).find((x) => x.id === ID).status, 'in-progress', '作废不得改写条目状态');

    const activeAfter = await environment.exports.holds.fetchHolds(components);
    assert.equal(activeAfter.body.count, 0, '作废后活动清单应为空');
    const allAfter = await environment.exports.holds.fetchHolds(components, '1' === '1');
    assert.equal(allAfter.body.items[0].state, 'cancelled', 'all=1 应可见作废终态');

    const again = await environment.exports.holds.cancelHold(components, ID, {});
    assert.equal(again.status, 400, '重复作废应被拒绝');
    assert.match(String(again.body.error), /没有活动中的待人工决策声明/, '错误信息应说明无活动声明');
    console.log('✓ 待人工决策作废：条目状态不动，终态过滤与重复作废守卫正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：挂起确认空态与守卫（API 口径：GET /api/confirms、confirm 详情/diff/answer/keep 无记录拒绝）。
 * 输入：空看板环境，清单（含 all=1）与对未知条目的四类请求。
 * 预期：
 *   - 清单返回 count 0、items 空数组
 *   - 无确认记录时详情 / diff / answer / keep 均 400；task 运行态查询返回 200 且无任务
 *   - verify/continue 为异步核验任务入口（依赖子进程），不在本批覆盖
 * 单号：REQ-20261007-001
 */
async function confirmsEmptyGuards() {
  const environment = await bootBoardActionEnvironment({ seed: (fs) => seedHoldWorld(fs, { state: 'empty' }) });
  const { answerHold, cancelHold, fetchHold, fetchHolds, resumeHold } = environment.exports.holds;
  const { answerConfirm, fetchConfirm, fetchConfirmDiff, fetchConfirmTask, fetchConfirms, keepConfirm } = environment.exports.confirms;
  const components = createComponents();
  try {
    const list = await environment.exports.confirms.fetchConfirms(components);
    assert.equal(list.status, 200, '确认清单读取应成功');
    assert.equal(list.body.count, 0, '空环境应无挂起确认');
    assert.deepEqual(list.body.items, [], '清单应为空数组');

    const listAll = await environment.exports.confirms.fetchConfirms(components, '1' === '1');
    assert.equal(listAll.body.count, 0, 'all=1 空环境同样无记录');

    const detail = await environment.exports.confirms.fetchConfirm(components, ID);
    assert.equal(detail.status, 400, '无确认记录的详情应被拒绝');

    const diff = await environment.exports.confirms.fetchConfirmDiff(components, ID);
    assert.equal(diff.status, 400, '无确认记录的差异应被拒绝');

    const answer = await environment.exports.confirms.answerConfirm(components, ID, { answers: [] });
    assert.equal(answer.status, 400, '无确认记录的作答应被拒绝');

    const keep = await environment.exports.confirms.keepConfirm(components, ID, {});
    assert.equal(keep.status, 400, '无确认记录的保留应被拒绝');

    const task = await environment.exports.confirms.fetchConfirmTask(components, ID);
    assert.equal(task.status, 200, '任务运行态查询应成功');
    assert.equal(task.body.itemId, ID, '任务查询应回显条目号');
    assert.equal(task.body.task, null, '无运行任务时应为空');
    console.log('✓ 挂起确认空态：清单为空，无记录请求均被拒，任务运行态为空');
  } finally {
    await environment.dispose();
  }
}

await runCases([holdAnswerResumeLifecycle, holdCancelKeepsItemStatus, confirmsEmptyGuards]);
