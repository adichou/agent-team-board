import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_BOARD_ROOT, i_boardData, i_item, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

i_hookPluginRoot();
const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
const f_question = '采用哪个范围？';
const f_answer = '按当前项目范围';

function f_record(fixture, id) {
  return JSON.parse(fixture.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`)).items[id];
}

async function f_ready(t) {
  const target = i_item(1, { status: 'accepted', description: '等待补充' });
  const queued = i_item(2, { status: 'submitted', description: '后续待完善条目' });
  const fixture = await i_openBoard(t, i_boardData({ items: [target, queued] }));
  const run = await f_agent.json(['refine', 'next', '--by', 'delete-confirm-fixture']);
  await f_agent.call(['refine', 'hold', run.runId, '--reason', '需要确认范围', '--question', f_question]);
  const http = fixture.environment.http;
  await http.request('POST', `/api/confirms/${target.id}/answer`, { answers: [{ q: 'q1', text: f_answer }] });
  await http.request('POST', `/api/confirms/${target.id}/continue`, { version: f_record(fixture, target.id).questionsVersion });
  const rejected = await http.request('POST', `/api/item/${target.id}/status`, { to: 'submitted' });
  return { fixture, rejected, target, http, queued };
}

/** 场景：删除已有「已确认续跑」记录的待接受条目。
 * 输入：声明问题、人工答复并确认续跑，驳回条目后从看板入口删除。
 * 预期：活动列表移除记录，历史保留问题、答案及删除原因。
 * 单号：BUG-20261218-023
 */
test('SC-01 删除已确认续跑条目后关闭确认记录', async function testDeleteConfirmedRecord(t) {
  // 输入：创建已确认的记录，并将条目驳回到可删除状态。
  const { fixture, rejected, target, http, queued } = await f_ready(t);
  const baseline = f_record(fixture, target.id);
  // 预期 1：删除前问题答案齐备，条目已被驳回。
  assert.equal(rejected.status, 200, '驳回至待接受应成功');
  assert.equal(baseline.state, 'confirmed', '删除前确认记录应处于已确认续跑');
  assert.equal(baseline.questions[0].answer, f_answer, '删除前已保存人工答案');
  // 输入：在看板删除条目的实际 HTTP 入口提交删除。
  const removed = await http.request('DELETE', `/api/item/${target.id}`);
  // 预期 2：删除成功，CLI 和看板活动确认列表均排除该记录。
  assert.equal(removed.status, 200, `删除应成功：${JSON.stringify(removed.json)}`);
  const accepted = await http.request('POST', `/api/item/${queued.id}/status`, { to: 'accepted' });
  assert.equal(accepted.status, 200, '人工接受后续条目应成功');
  const next = await f_agent.json(['refine', 'next', '--by', 'delete-confirm-next']);
  assert.equal(next.itemId, queued.id, '删除遗留确认不应阻止领取其他分析条目');
  const active = await f_agent.json(['confirm', 'list']);
  assert.equal(active.items.some(({ itemId }) => itemId === target.id), false, 'CLI 活动确认中应移除已删除条目的记录');
  const listed = await http.request('GET', '/api/confirms');
  assert.equal(listed.json.items.some(({ itemId }) => itemId === target.id), false, '看板活动确认中应移除该卡片');
  // 预期 3：历史保留原问题答案，并说明关闭原因。
  const record = f_record(fixture, target.id);
  assert.deepEqual(record.questions, baseline.questions, '关闭时应保留原问题和答复');
  assert.match(record.events.at(-1).note, /条目已删除/, '最后一条事件应记录因条目删除而关闭');
});

/** 场景：条目仍有未作答的人工确认。
 * 输入：存量待接受条目仍有关联的未作答记录，从看板删除。
 * 预期：未作答记录关闭并留痕，不代填答复。
 * 单号：BUG-20261218-023
 */
test('SC-02 删除未作答条目后关闭确认记录', async function testDeleteWaitingRecord(t) {
  // 输入：播种存量待接受条目与遗留的未作答记录。
  const target = i_item(1, { status: 'submitted', description: '存量待接受条目' });
  const fixture = await i_openBoard(t, i_boardData({
    items: [target],
    seed(volume) {
      const declaredAt = '2026-12-18T08:30:00.000Z';
      volume.mkdirSync(`${i_BOARD_ROOT}/runtime/confirms`, { recursive: true });
      volume.writeFileSync(`${i_BOARD_ROOT}/runtime/confirms/confirms.json`, JSON.stringify({
        version: 1,
        archived: {},
        items: {
          [target.id]: {
            itemId: target.id, state: 'waiting', kind: 'analyze', blockType: 'analysis',
            round: 1, reason: '等待范围确认', declaredAt, updatedAt: declaredAt,
            questions: [{ id: 'Q1', text: f_question, required: true, answer: null }],
            events: [{ at: declaredAt, kind: 'declared', note: '等待范围确认' }],
          },
        },
      }));
    },
  }));
  const http = fixture.environment.http;
  // 预期 1：删除前记录仍等待作答。
  const baseline = f_record(fixture, target.id);
  assert.equal(baseline.state, 'waiting', '删除前确认记录应在等待作答');
  // 输入：通过实际 HTTP 入口删除。
  const removed = await http.request('DELETE', `/api/item/${target.id}`);
  // 预期 2：删除成功且记录离开活动列表，未作答内容原样保留。
  assert.equal(removed.status, 200, `删除应成功：${JSON.stringify(removed.json)}`);
  const active = await f_agent.json(['confirm', 'list']);
  assert.equal(active.items.some(({ itemId }) => itemId === target.id), false, '未作答记录应退出活动列表');
  const record = f_record(fixture, target.id);
  assert.deepEqual(record.questions, baseline.questions, '关闭未作答记录不应代填答复');
  assert.match(record.events.at(-1).note, /条目已删除/, '等待中的记录关闭也应留存删除原因');
});
