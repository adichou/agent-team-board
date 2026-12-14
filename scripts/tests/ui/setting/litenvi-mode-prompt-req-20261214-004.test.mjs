// REQ-20261214-004 生效模式驱动 AI 任务装配：人工指定 V1/V2 后提示词与领取装配跟随生效值的
// 黑盒用例（分析阶段红灯登记，实现前应失败）。覆盖：无依赖项目指定 V2 后分析提示词给出 v2 与
// 技术栈路径（SC-11）、有依赖项目指定 V1 后提示词回到 v1 且不再给 v2 路径（SC-12）、指定 V2 后
// 分析领取创建条目工作区（SC-13）。
// 入口：ui 分区——经 i_openBoard 装配（spawn `atb serve` + 浏览器导航首页）；调度提示词经任务页
// 同一 HTTP 创建入口读取（POST /api/refine/create）、领取经模拟 Agent 走真实 CLI（refine next），
// 与 litenvi-req-20261031-001.test.mjs 同一装配。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_boardData, i_item, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });

// 播种形态：Node 项目清单（dependencies 是否声明 litenvi-node 是清单推导的事实源）。
const f_PKG = (deps) => JSON.stringify({ name: 'demo', version: '1.0.0', ...(deps ? { dependencies: deps } : {}) });

// 私有：经任务页同一公开入口开出分析一轮，返回含调度提示词的回包。
async function f_createRefine(f) {
  const created = await f.environment.http.request('POST', '/api/refine/create', {});
  assert.equal(created.status, 200, `任务页开出分析一轮应成功：${JSON.stringify(created.json)}`);
  return created.json;
}

/**
 * 场景：SC-11 无依赖项目人工指定 V2 后，分析提示词按生效 V2 装配。
 * 输入：【文件】package.json 未声明 litenvi-node + 一条 accepted 需求；【接口】POST /api/tasks/settings
 * 保存 enabled=true 后创建分析轮。
 * 预期：提示词给出 atb-refine/v2.md 与 tech/node.md 路径，不残留「需求只补 README」的仅文档限制
 *（生效模式优先于清单推导；未实现时仍按 v1 装配 → 红灯）。
 * 单号：REQ-20261214-004。
 */
test('SC-11 无依赖项目指定V2后分析提示词按v2装配', async function test_SC_11_无依赖项目指定V2后分析提示词按v2装配(t) {
  // 输入：未声明依赖项目保存人工指定 V2。
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_PKG({ express: '^4.0.0' }));
  } }));
  const saved = await f.environment.http.request('POST', '/api/tasks/settings', { litenvi: { enabled: true } });
  assert.equal(saved.status, 200, '人工指定 V2 应保存成功');
  const analysis = await f_createRefine(f);
  // 本单新行为：提示词按生效 V2 装配（未实现时按清单 v1 → 红灯）。
  assert.ok(analysis.prompt.includes('atb-refine/v2.md'), '人工指定 V2 后分析提示词应给出 atb-refine/v2.md 路径');
  assert.ok(analysis.prompt.includes('tech/node.md'), '人工指定 V2 后分析提示词应给出技术栈文件 tech/node.md 路径');
  assert.doesNotMatch(analysis.prompt, /需求只补 README/, 'V2 生效时不应残留仅补文档的限制');
});

/**
 * 场景：SC-12 已声明依赖项目人工指定 V1 后，分析提示词按生效 V1 装配。
 * 输入：【文件】package.json 已声明 litenvi-node + 一条 accepted 需求；【接口】POST /api/tasks/settings
 * 保存 enabled=false 后创建分析轮。
 * 预期：提示词给出 atb-refine/v1.md、不再给出 v2.md 路径，且保留「需求只补 README」的仅文档口径
 *（生效模式优先于清单推导；未实现时仍按清单 v2 装配 → 红灯）。
 * 单号：REQ-20261214-004。
 */
test('SC-12 有依赖项目指定V1后分析提示词按v1装配', async function test_SC_12_有依赖项目指定V1后分析提示词按v1装配(t) {
  // 输入：已声明依赖项目保存人工指定 V1。
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_PKG({ 'litenvi-node': '^1.0.0' }));
  } }));
  const saved = await f.environment.http.request('POST', '/api/tasks/settings', { litenvi: { enabled: false } });
  assert.equal(saved.status, 200, '人工指定 V1 应保存成功');
  const analysis = await f_createRefine(f);
  // 本单新行为：提示词按生效 V1 装配（未实现时按清单 v2 → 红灯）。
  assert.ok(analysis.prompt.includes('atb-refine/v1.md'), '人工指定 V1 后分析提示词应给出 atb-refine/v1.md 路径');
  assert.doesNotMatch(analysis.prompt, /atb-refine\/v2\.md/, 'V1 生效时提示词不应再给 atb-refine/v2.md 路径');
  assert.doesNotMatch(analysis.prompt, /atb-refine\/tech\/node\.md/, 'V1 生效时提示词不应再给技术栈文件路径');
  assert.ok(analysis.prompt.includes('需求只补 README'), 'V1 生效时应保留仅补文档的分析口径');
});

/**
 * 场景：SC-13 无依赖项目人工指定 V2 后，分析领取创建条目工作区。
 * 输入：【文件】package.json 未声明 litenvi-node + 一条 accepted 需求；【接口】保存 enabled=true；
 * 【Agent】refine next 领取。
 * 预期：领取结果带条目工作区（worktree.path）且工作区目录真实创建（V2 生效即按可写测试的分析装配；
 * 未实现时按清单 v1 领取、无工作区 → 红灯）。
 * 单号：REQ-20261214-004。
 */
test('SC-13 无依赖项目指定V2后分析领取创建工作区', async function test_SC_13_无依赖项目指定V2后分析领取创建工作区(t) {
  // 输入：未声明依赖项目保存人工指定 V2，开出分析一轮后模拟 Agent 经真实 CLI 领取。
  const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { status: 'accepted' })], seed(fs) {
    fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, f_PKG({ express: '^4.0.0' }));
  } }));
  const saved = await f.environment.http.request('POST', '/api/tasks/settings', { litenvi: { enabled: true } });
  assert.equal(saved.status, 200, '人工指定 V2 应保存成功');
  await f_createRefine(f);
  const run = await f_agent.json(['refine', 'next', '--by', 'litenvi-mode-worktree']);
  // 本单新行为：V2 生效即创建条目工作区（未实现时按清单 v1 领取、无工作区 → 红灯）。
  assert.ok(run.worktree && typeof run.worktree.path === 'string', `V2 生效时分析领取应带条目工作区，实际：${JSON.stringify(run.worktree)}`);
  assert.equal(f.environment.fs.exists(run.worktree.path), true, `工作区目录应真实创建：${run.worktree.path}`);
});
