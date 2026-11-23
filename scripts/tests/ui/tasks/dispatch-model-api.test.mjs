// Codex 派发模型配置 API 独有残余（REQ-20260906-024）：设置非法矩阵、条目策略与依赖共存。
// 直调 API 面（Agent/direct-call 入口），页侧流程已由 SC-DISPATCH 系列覆盖。
// 承接 to-do/codex-model-api.test.mjs T1/T2 独有段。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openBoard } from '../../lib/lite-board.mjs';
import { i_seedLedgerItem, i_installDispatchHook } from '../../lib/dispatch-world.mjs';

i_installDispatchHook();

const f_P = `/project=${encodeURIComponent('/mock/project')}`;
const f_http = (f, method, p, body) => f.environment.http.request(method, p, body);

let f_registered = false;
function f_ensureCodex() {
  if (f_registered) return;
  f_registered = true;
  mgr.t_defineUserCommand('model-api-codex', {
    i_runSync(argv) {
      if (argv.includes('models')) return { status: 0, stdout: JSON.stringify({ models: [{ slug: 'fake-astra', supported_reasoning_levels: ['high'] }, { slug: 'fake-mini', supported_reasoning_levels: ['medium'] }] }), stderr: '' };
      return { status: 0, stdout: 'codex\n', stderr: '' };
    },
    i_run(argv, ctx, proc) {
      proc.stdout.write('{"type":"thread.started","thread_id":"mapi"}\n{"type":"item.completed","item":{"text":"done"}}\n');
      proc.emit('exit', 0, null);
      proc.emit('close', 0, null);
    },
  });
}

/** 场景：T1-lite 设置非法选择矩阵——explicit 缺强度 400、敏感字段 400、合法保存保留共用计数器。
 * 单号：REQ-20260906-024（来源 codex-model-api.test.mjs T1 独有段）。 */
test('T1-lite 设置非法选择矩阵与计数器保留', async function test_T1_lite_设置非法选择矩阵与计数器保留(t) {
  // 输入：经设置接口提交非法选择矩阵后读取共用计数器
  const f = await i_openBoard(t, { setup: () => f_ensureCodex() });
  const post = (body) => f_http(f, 'POST', `/api/dispatch/settings?${f_P.slice(1)}`, { codex: body });
  const bad1 = await post({ modelSelection: { mode: 'explicit', modelId: 'm' } });
  assert.equal(bad1.status, 400, 'explicit 缺强度应 400');
  const bad2 = await post({ modelSelection: { mode: 'explicit', modelId: 'm', reasoningEffort: 'low', apiKey: 'x' } });
  assert.equal(bad2.status, 400, '敏感字段应 400');
  const ok = await post({ cliPath: '/mock/bin/model-api-codex', cliPathExplicit: true, allowNonGit: true, modelSelection: { mode: 'explicit', modelId: 'fake-astra', reasoningEffort: 'high' } });
  assert.equal(ok.status, 200, '合法显式应 200');
  assert.ok(ok.json.settings.counters?.batch != null, '共用计数器应保留');
  assert.ok(!ok.json.settings.defaults?.batchLimit, '不得补写 batchLimit');
});

/** 场景：T2-lite 条目策略 API——模型字段与依赖共存；只改模型不清依赖；清依赖保模型；回继承；非法 400。
 * 单号：REQ-20260906-024（来源 codex-model-api.test.mjs T2）。 */
test('T2-lite 条目策略与依赖共存', async function test_T2_lite_条目策略与依赖共存(t) {
// 输入：播种两条条目后经条目策略 API 提交模型/依赖变更与非法形态
  const f = await i_openBoard(t, { seed(fs) { i_seedLedgerItem('/mock/project', { id: 'REQ-20260901-001', title: 'A' }); i_seedLedgerItem('/mock/project', { id: 'REQ-20260901-002', title: 'B' }); } });
  const policy = (id, body) => f_http(f, 'POST', `/api/item/${id}/policy?${f_P.slice(1)}`, body);
  const a = 'REQ-20260901-001';
  const setModel = await policy(a, { modelSelection: { mode: 'explicit', modelId: 'fake-mini', reasoningEffort: 'medium' } });
  assert.equal(setModel.status, 200, setModel.text);
  assert.deepEqual(setModel.json.modelSelection, { mode: 'explicit', modelId: 'fake-mini', reasoningEffort: 'medium' }, 'lite 条目策略与依赖共存');
  const setDeps = await policy(a, { dependsOn: ['REQ-20260901-002'] });
  assert.deepEqual(setDeps.json.dependsOn, ['REQ-20260901-002'], '依赖应保存');
  assert.equal(setDeps.json.modelSelection?.modelId, 'fake-mini', '保存依赖不得清空模型字段');
  const clear = await policy(a, { dependsOn: [] });
  assert.deepEqual(clear.json.dependsOn, [], 'lite 条目策略与依赖共存');
  assert.equal(clear.json.modelSelection?.modelId, 'fake-mini', '清依赖不得清模型');
  const inherit = await policy(a, { modelSelection: { mode: 'inherit' } });
  assert.deepEqual(inherit.json.modelSelection, { mode: 'inherit' }, '回继承应生效');
  const bad = await policy(a, { modelSelection: { mode: 'explicit', modelId: '-x', reasoningEffort: 'low' } });
  assert.equal(bad.status, 400, '非法模型 ID 应 400');
});
