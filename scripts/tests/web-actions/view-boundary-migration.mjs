import assert from 'node:assert/strict';
import { createBuildActions } from '../../web/actions/build.mjs';
import { createMarketingActions, clientValidate, defaultVersionSel } from '../../web/actions/marketing.mjs';
import { createReleaseActions } from '../../web/actions/release.mjs';
import { createCommandsActions } from '../../web/actions/commands.mjs';
import { createReqDiscussionActions } from '../../web/actions/reqDiscussion.mjs';
import { createNewFormActions } from '../../web/actions/items.mjs';
import { createBoardInteractionActions } from '../../web/actions/board.mjs';
import { migratedCase, runMigratedCases } from '../lib/migrated-cases.mjs';

const noop = () => {};
const response = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

// 仅替换网络边界；保留真实 action 的校验、请求装配和结果收敛。
async function withRequests(handler, run) {
  const previous = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (url, options = {}) => {
    const request = { url: String(url), method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null };
    requests.push(request);
    return handler(request);
  };
  try { await run(requests); } finally { globalThis.fetch = previous; }
}


const cases = [
migratedCase('view-action-boundary-req-20261007-001.test.mjs#buildCheck', 'buildCheck', async () => {
await withRequests((request) => {
  const pathname = new URL(request.url, 'http://test').pathname;
  if (pathname === '/api/build-publish/from-build') return response({ run: { id: 'PUB-1' } });
  if (pathname.endsWith('/precheck')) return response({ run: { precheck: { ok: true, checks: [], fingerprint: 'checked-plan' } } });
  if (pathname.endsWith('/plan')) return response({ plan: { steps: [{ label: '更新版本计划状态' }] } });
  throw new Error(`非预期请求：${request.url}`);
}, async (requests) => {
  const state = { project: '/project/a', data: { versions: [{ id: 'BLD-1' }] }, releaseFlow: { verId: 'BLD-1', phase: 'checking', version: '1.2.3' } };
  const actions = createBuildActions({ state, render: noop, toast: noop });
  assert.deepEqual(actions.doneCandidates([{ status: 'submitted' }, { status: 'done', id: 'REQ-1' }]), [{ status: 'done', id: 'REQ-1' }]);
  await actions.doPublishCheck();
  assert.equal(state.releaseFlow.phase, 'confirm', '检查通过后应等待二次确认');
  assert.equal(state.releaseFlow.fingerprint, 'checked-plan', '确认必须绑定刚检查的指纹');
  assert.equal(requests.length, 3, '创建、预检与计划读取各一次，不自动启动发布');
  assert.ok(requests.every((request) => request.url.includes('project=%2Fproject%2Fa')), '请求应固定携带目标项目');
});
console.log('✓ 构建资格筛选与检查后等待人工确认');
}),
migratedCase('view-action-boundary-req-20261007-001.test.mjs#marketingConflict', 'marketingConflict', async () => {

await withRequests((request) => request.method === 'POST'
  ? response({ error: '版本冲突' }, 409)
  : response({ initialized: true, profile: { revision: 12 } }), async (requests) => {
  const draft = { positioning: { intro: '本地未保存内容' }, evidence: [] };
  const state = { project: '/project/a', draft, baseRevision: 7, dirty: true, saving: false };
  const actions = createMarketingActions({ state, defaultVersionSel: () => defaultVersionSel({ state }), clientValidate: () => clientValidate(draft.positioning), render: noop, syncButtons: noop });
  assert.equal(await actions.saveNow(), false, '冲突不应视作保存成功');
  assert.equal(state.conflict, true);
  assert.equal(state.draft, draft, '409 后必须保留同一份本地草稿');
  assert.equal(state.dirty, true, '失败不清除未保存标记');
  assert.equal(requests[0].body.revision, 7, '保存携带原基线');
  await actions.reloadFromServer();
  assert.equal(state.baseRevision, 12, '显式重载更新基线');
  assert.equal(state.draft, draft, '重载基线仍不覆盖本地草稿');
  assert.equal(state.conflict, false);
});
console.log('✓ 营销保存冲突与重载基线保留草稿');
}),
migratedCase('view-action-boundary-req-20261007-001.test.mjs#releasePrecheck', 'releasePrecheck', async () => {

await withRequests((request) => {
  const pathname = new URL(request.url, 'http://test').pathname;
  if (pathname === '/api/release/run') return response({ run: { id: 'REL-1' } }, 201);
  if (pathname.endsWith('/precheck')) return response({});
  if (pathname.endsWith('/REL-1')) return response({ run: { id: 'REL-1', status: 'draft', stages: [{ key: 'plan', status: 'done' }] } });
  if (pathname.endsWith('/state')) return response({ runs: [] });
  throw new Error(`非预期请求：${request.url}`);
}, async (requests) => {
  const state = { project: '/project/a', newPanel: { type: 'git' }, runId: null };
  const actions = createReleaseActions({ state, render: noop, collectNewValues: () => ({ remote: 'origin' }) });
  await actions.submitNew('precheck');
  assert.equal(state.newPanel.busy, false);
  assert.equal(state.detail.run.id, 'REL-1');
  assert.equal(state.detail.run.status, 'draft', '预检成功仍为草稿');
  assert.equal(requests.some((request) => request.url.includes('/start')), false, '预检不得自动启动');
});
console.log('✓ 发布创建与预检结果收敛，无自动启动');
}),
migratedCase('view-action-boundary-req-20261007-001.test.mjs#commandExecution', 'commandExecution', async () => {

await withRequests((request) => request.url.includes('/run-status')
  ? response({ running: false, exitCode: 0, stdout: 'ok', argv: ['atb', 'list'] })
  : response({}), async (requests) => {
  const state = { project: '/project/a', vals: { 'list|类型': 'req' }, extra: '--json', history: [], recents: [] };
  const actions = createCommandsActions({ state, RECENT_LIMIT: 10, POLL_MS: 1000, recentKey: (project) => project, nowTime: () => '10:00', renderDetail: noop, renderRecent: noop, renderOutput: noop, renderHistory: noop, setDetailFeedback: noop });
  await actions.doRun({ name: 'list', args: [{ label: '类型', flag: '--type' }] });
  assert.deepEqual(requests[0].body.args, ['--type', 'req', '--json'], '参数数组应按注册表装配');
  assert.equal(state.result.ok, true);
  assert.equal(state.history.length, 1);
  assert.equal(state.recents[0].name, 'list', '成功执行应进入最近记录');
  assert.equal(state.running, false, '终态必须释放忙标记');
});
console.log('✓ 命令参数装配、执行轮询与成功记录');
}),
migratedCase('view-action-boundary-req-20261007-001.test.mjs#reqApplyConflict', 'reqApplyConflict', async () => {

await withRequests(() => response({ error: '说明已变化' }, 409), async () => {
  const checked = new Set(['change-1']);
  const state = { project: '/project/a', data: { id: 'DISC-1' }, checked };
  const actions = createReqDiscussionActions({ state, render: noop, toast: noop });
  await actions.onApply();
  assert.equal(state.checked, checked, '基线冲突必须保留选择');
  assert.match(state.actionError, /说明已变化/);
  assert.equal(state.busy, false);
});
console.log('✓ 需求讨论应用失败保留选择并释放忙标记');
}),
migratedCase('view-action-boundary-req-20261007-001.test.mjs#newFormProjectIsolation', 'newFormProjectIsolation', async () => {

let finishCreate;
await withRequests(() => new Promise((resolve) => { finishCreate = resolve; }), async (requests) => {
  const state = { project: '/project/a', view: 'status' };
  const busy = [], closed = [];
  const actions = createNewFormActions({ state, setBusy: (value) => busy.push(value), toast: noop, closeModal: () => closed.push(true), poll: noop, setView: noop });
  const input = { type: 'req', title: '需求', description: '说明', targetConfirmed: true };
  const pending = actions.submit(input);
  await actions.submit(input);
  assert.equal(requests.length, 1, '双击不得重复创建');
  state.project = '/project/b';
  finishCreate(response({ item: { id: 'REQ-1', status: 'submitted' } }, 201));
  await pending;
  assert.deepEqual(closed, [], '旧项目响应不得关闭新项目表单');
  assert.deepEqual(busy, [true, false], '跨项目完成后仍须释放本次忙态');
  assert.match(requests[0].url, /project=%2Fproject%2Fa/, '写入归属原项目');
});
console.log('✓ 新建防重复与项目切换隔离');
}),
migratedCase('view-action-boundary-req-20261007-001.test.mjs#boardPolling', 'boardPolling', async () => {

const originalInterval = globalThis.setInterval;
const originalClearInterval = globalThis.clearInterval;
const timers = [], cleared = [];
globalThis.setInterval = (callback, delay) => { timers.push({ callback, delay }); return 12; };
globalThis.clearInterval = (id) => cleared.push(id);
try {
  const actions = createBoardInteractionActions({ state: {} });
  actions.startPolling();
  actions.startPolling();
  assert.equal(timers.length, 1, '重复启动不得叠加轮询');
  assert.equal(timers[0].delay, 2000, '保持既有两秒轮询口径');
  actions.stopPolling();
  actions.stopPolling();
  assert.deepEqual(cleared, [12], '停止应释放唯一计时器且可重复调用');
} finally {
  globalThis.setInterval = originalInterval;
  globalThis.clearInterval = originalClearInterval;
}
console.log('✓ 主轮询启动与停止幂等');
}),
];
await runMigratedCases(cases);
