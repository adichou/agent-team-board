// 通过分析任务 CLI 验证 Bug 文档格式、信息缺口与界面演示门槛，环境使用内存卷。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_boardData, i_item, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createMockAgent, i_hookPluginRoot } from '../../lib/mock-agent.mjs';

// 源码夹具必须先于任何内存卷装配准备，业务数据仍在 mock 世界。
const f_HOOK_ROOT = i_hookPluginRoot();

/**
 * 场景：Bug 使用问题现象、复现步骤、预期行为三段，分析流程仍检查缺失信息和界面演示。
 * 输入：【文件】完整 Bug、三段各自占位的 Bug、缺演示的界面 Bug；【Agent】领取、修改文档并完成分析。
 * 预期：完整文档不要求旧标题；占位信息逐项提示；缺演示拒绝完成，补齐后账本完成且条目保持已接受。
 * 单号：REQ-20261031-001。
 */
test('SC-LITENVI-BUGDOC-01 Bug三段正文保留信息与界面演示门槛', async function testBugDocumentSectionsAndUiGate(t) {
  // 输入：三段格式的完整与不完整说明均从真实分析入口读取。
  const phenomenon = '导出空记录时命令没有给出明确结果，用户无法判断是没有数据还是处理失败。';
  const steps = '1. 准备没有记录的数据目录。\n2. 执行导出命令并检查退出信息。';
  const expected = '无记录时明确提示没有数据，退出结果符合约定，不生成空产物，不覆盖已有导出文件。';
  const document = `# 导出结果缺失\n\n## 问题现象\n${phenomenon}\n\n## 复现步骤\n${steps}\n\n## 预期行为\n${expected}\n`;
  const uiDocument = document + '\n### 界面设计\n导出按钮显示处理结果，失败后允许重试。\n#### 界面展示\n[交互演示](./ui-demo.html)\n';
  const ids = Array.from({ length: 5 }, (_, i) => `BUG-20261001-${String(i + 1).padStart(3, '0')}`);
  const documents = [document, document.replace(phenomenon, '（待补充）'), document.replace(steps, '1.\n2.'), document.replace(expected, '（待补充）'), uiDocument];
  const f = await i_openBoard(t, i_boardData({ sourceDirectories: [f_HOOK_ROOT], items: documents.map((text, i) => i_item(i + 1, {
    id: ids[i], type: 'bug', status: 'accepted', docs: { 'README.md': text },
  })) }));
  const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
  // REQ-20261201-012：loop 世界领取即开一轮，不再有 refine create。观察后让条目让位给后续候选
  // 用 refine hold（声明挂起只挂起本条目、队列继续；release 后同条目会被立即重新领取）。
  const runs = new Map();
  for (let i = 0; i < ids.length; i++) {
    const run = await agent.json(['refine', 'next', '--by', `bug-document-${i}`]);
    runs.set(run.itemId, run);
    if (run.itemId !== ids[4]) await agent.call(['refine', 'hold', run.runId, '--reason', '已记录文档检查结果', '--question', '该条目稍后是否继续完善？']);
  }

  // 预期 1：完整说明不误报旧格式缺失，三段不足分别提示。
  assert.deepEqual(runs.get(ids[0]).reasons, [], '完整 Bug 三段正文不能要求旧现象、期望或独立验收章节');
  assert.ok(runs.get(ids[1]).reasons.some(reason => reason.includes('问题现象')), '问题现象占位应明确提示补充问题现象');
  assert.ok(runs.get(ids[2]).reasons.some(reason => reason.includes('复现步骤')), '只有步骤编号应提示补充可执行的复现步骤');
  assert.ok(runs.get(ids[3]).reasons.some(reason => reason.includes('预期行为')), '预期行为占位应明确提示补充正确结果');
  const uiRun = runs.get(ids[4]);
  assert.ok(uiRun.reasons.some(reason => reason.includes('ui-demo.html')), '预期行为内的界面展示应检查实际演示产物');

  // 输入：工具写入真实文档变化后，先提交缺演示的回执，再补齐演示。
  const directory = `${i_BOARD_ROOT}/data/bugs/${ids[4]}`;
  // 覆盖已有文件前先经同一实例读取（REQ-20261130-002：宿主文件工具的读取状态检查）。
  await agent.read(`${directory}/README.md`);
  const write = await agent.write(`${directory}/README.md`, uiDocument + '\n异常恢复：导出失败后保留原文件，允许再次操作。\n');
  assert.equal(write.blocked, false, '分析工具应能修改 Bug 用户文档');
  const rejected = await agent.run(['refine', 'done', uiRun.runId, '--summary', '补充 Bug 预期行为']);
  // 预期 2：采用三段新格式不能绕过界面门槛，也不能代替人工改变条目状态。
  assert.notEqual(rejected.code, 0, '缺少实际演示时 Bug 分析不能完成');
  assert.match(rejected.out + rejected.err, /ui-demo\.html/, '完成拒绝原因应指出缺少演示产物');
  assert.notEqual(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/refine/runs/${uiRun.runId}/run.json`)).phase, 'done', '被拒绝的完成不能写成已完成账本');
  const demoWrite = await agent.write(`${directory}/ui-demo.html`, '<!doctype html><button onclick="this.textContent=\'没有数据\'">导出</button>');
  assert.equal(demoWrite.blocked, false, '分析工具应能创建条目内的交互演示');
  const done = await agent.json(['refine', 'done', uiRun.runId, '--summary', '补齐 Bug 预期行为与演示']);
  assert.equal(done.result, 'done', '补齐演示后 Bug 分析应能完成');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/refine/runs/${uiRun.runId}/run.json`)).phase, 'done', '完成结果应真实保存到分析账本');
  assert.equal(JSON.parse(f.environment.fs.readTextFile(`${i_BOARD_ROOT}/runtime/status/${ids[4]}.json`)).status, 'accepted', '分析完成后条目仍应保持人工已接受状态');
});

/**
 * 场景：分析任务将需求规格与 Bug 预期行为作为各自的说明和用例组织依据。
 * 输入：【文件】Node 项目和已接受 Bug；【文件】清单分别未引入、引入 litenvi-node；【Agent】创建并领取分析任务。
 * 预期：两种模式均指示 Bug 三段格式；引入时主调度给出 atb-refine 技能文件路径，不再内联用例分组
 * 依据（分组依据在技能文件里）。
 * 单号：REQ-20261031-001；BUG-20261212-008 修订：REQ-20261211-010 SPEC-16 把「需求按规格维度分组、
 * Bug 按预期行为分组」的策略文字移入技能文件，提示词只留判定结果与技能路径，原「应含分组依据」
 * 断言随新规格改写。
 */
test('SC-LITENVI-BUGDOC-02 分析指令区分需求规格与Bug预期行为', async function testBugAnalysisInstructions(t) {
  // 输入：清单实际引入状态驱动提示词装配并生成分析任务。
  for (const enabled of [false, true]) {
    const f = await i_openBoard(t, i_boardData({ items: [i_item(1, { id: 'BUG-20261001-001', type: 'bug', status: 'accepted' })], seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, JSON.stringify({
        name: 'node-app', version: '1.0.0',
        dependencies: enabled ? { 'litenvi-node': '^1.0.0' } : { express: '^4.0.0' },
      }));
    } }));
    const agent = i_createMockAgent({ projectRoot: i_PROJECT_ROOT });
    // REQ-20261201-012：调度提示词经任务页同一公开入口读取（CLI 不再有 refine create）。
    const created = await f.environment.http.request('POST', '/api/refine/create', {});
    assert.equal(created.status, 200, `任务页开出分析一轮应成功：${JSON.stringify(created.json)}`);
    const batch = created.json;
    const run = await agent.json(['refine', 'next', '--by', 'bug-document-instructions']);

    // 预期 1：说明格式在两种模式下都区分 Bug，不强制独立验收章节。
    assert.match(batch.prompt, /Bug.*问题现象.*复现步骤.*预期行为/, '分析主调度应要求 Bug 使用问题现象、复现步骤、预期行为');
    assert.doesNotMatch(batch.prompt, /Bug 补现象\/复现步骤\/期望行为\/验收说明/, '新任务不能继续强制 Bug 使用旧四节模板');
    if (enabled) {
      // 预期 2：开启时主调度与执行者拿到 atb-refine 技能文件路径，分组依据由技能文件带出、不在提示词内联
      //（REQ-20261211-010 SPEC-16）。
      assert.match(batch.prompt, /skills\/atb-refine\/SKILL\.md/, '分析主调度应给出 atb-refine 技能入口路径');
      assert.doesNotMatch(batch.prompt, /按规格维度分组.*按预期行为分组/, '分析主调度不应再内联用例分组依据（已移入技能文件）');
      assert.match(run.testingInstructions, /skills\/atb-refine\/SKILL\.md/, '分析执行者应拿到 atb-refine 技能入口路径');
      assert.match(run.testingInstructions, /已引入.*v2/, '分析执行者应被指引阅读 v2 做法文件');
    }
  }
});
