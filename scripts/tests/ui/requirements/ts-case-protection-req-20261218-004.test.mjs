// REQ-20261218-004 红灯用例：TS 测试文件的已确认用例保护（SPEC-05）。
// 覆盖面：条目认领时基线留存的 .ts 测试文件里的已确认用例被改动后，atb report 应被用例保护
// 拦下（给出恢复重报与交回分析两条出路）——现状 TS 源码经 JS 解析器解析失败，保护按「无法
// 按用例区分」静默不拦截，上报放行（SPEC-05 痛点 2）。
// 分区依据：ui 分区（requirements）——经 i_openReqBoard 真实启动 atb serve 并导航首页满足
// ui 入口；上报走真实 atb CLI（模拟 Agent 宿主终端），工作区、基线留存与用例保护检查全部
// 是生产实现，页面只承担世界装配与入口。
// 实现前红灯：上报不被拦截（退出码 0），红在「上报应被拦下」的断言（ERR_ASSERTION）；
// 实现后红灯点推进到拦截文案的具体内容断言。测试运行命令经 t_onRun 提供原始 TAP，
// ATB 真实解析，不替换业务函数。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_openReqBoard, i_boardData, i_item, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_TS_TEST = 'scripts/tests/home.test.ts';
const f_TS_SOURCE = [
  'interface PreviewHandle { port: number; ready(): Promise<boolean>; }',
  '',
  "// 启动预览后在真实浏览器等待首页完成渲染。",
  "test('首页展示首关按钮', async function testHomeRenders(t): Promise<void> {",
  '  const handle: PreviewHandle = { port: 1 };',
  '  assert.ok(handle.ready, "预览应就绪");',
  '});',
  '',
].join('\n');

/** 场景：SC-07 TS 测试文件的已确认用例被改动后上报被拦（SPEC-05）。
 * 实现前红灯：TS 源码无法按用例区分，保护静默放行，上报成功（退出码 0）。
 * 输入：【文件】项目 scripts/tests/home.test.ts（真实 TS 语法形态，认领前入库）；
 *       【Agent】真实 atb claim 与 report；【页面】真实看板（入口）。
 * 预期：认领建立基线后改动该 .ts 用例正文，report 非 0 退出并写明已确认用例被改动、
 *       给出恢复重报或交回分析的出路；条目状态不得推进。
 * 单号：REQ-20261218-004（SPEC-05）
 */
test('SC-07 TS 已确认用例被改动后上报被拦', async function testTsConfirmedCaseModificationBlocked(t) {
  // 输入：已计划条目，用例文档以旧 js 围栏登记 .ts 文件的具名用例（SPEC-06 兼容口径）。
  const ref = ['```code-ref-js', JSON.stringify({ path: f_TS_TEST, method: 'testHomeRenders' }), '```'].join('\n');
  const a = i_item(1, { status: 'planned', docs: { 'test-cases.md': `# 测试用例\n\n${ref}\n` } });
  const f = await i_openReqBoard(t, i_boardData({ items: [a], seed(volume) {
    volume.mkdirSync(`${i_PROJECT_ROOT}/scripts/tests`, { recursive: true });
    volume.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'fixture', type: 'module' }));
    volume.writeFileSync(`${i_PROJECT_ROOT}/${f_TS_TEST}`, f_TS_SOURCE);
  } }));
  // 测试运行命令替身：上报流程里关联用例按 TAP 通过回放，ATB 真实解析。
  const node = mgr.command('node');
  node.t_onRun(call => {
    if (call.argv[0] !== '--test') return undefined;
    return { status: 0, stdout: 'TAP version 13\nok 1 - 首页展示首关按钮\n1..1\n', stderr: '' };
  });
  t.after(() => node.t_onRun(null));

  // 操作：分析用例入库 → 认领（基线留存）→ 在工作区改动已确认的 .ts 用例正文 → 上报。
  const devGit = f.environment.git;
  devGit.i_run(['add', '--', f_TS_TEST]);
  devGit.i_run(['commit', '-m', `test: AI 分析用例 ${a.id}`]);
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  await agent.call(['claim', a.id, '--by', 'refine-6']);
  const worktree = (await agent.json(['show', a.id])).worktree;
  assert.equal(typeof worktree?.path, 'string', '认领后应给出独立工作区路径');
  fs.writeFileSync(`${worktree.path}/${f_TS_TEST}`, f_TS_SOURCE.replace('assert.ok(handle.ready, "预览应就绪");', 'assert.equal(handle.port, 2);'));

  // 预期 1：上报被用例保护拦下（当前 TS 无法按用例区分而静默放行，退出码 0，红灯）。
  const report = await agent.run(['report', a.id, '--summary', 'TS 用例改动上报', '--by', 'refine-6']);
  assert.notEqual(report.code, 0, `已确认的 TS 用例被改动时上报应被拦下：${report.out || report.err}`);

  // 预期 2：拦截反馈写明出路（恢复重报或交回分析）。
  const feedback = `${report.out}\n${report.err}`;
  assert.match(feedback, /已确认[\s\S]*用例|用例保护/, '拦截反馈应写明已确认用例保护');
  assert.match(feedback, /恢复|交回分析/, '拦截反馈应给出恢复重报或交回分析的出路');
});
