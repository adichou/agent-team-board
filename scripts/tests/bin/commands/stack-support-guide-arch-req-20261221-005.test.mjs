// REQ-20261221-005 的用例（bin/commands 分区）：四份文档的流程与命名约定守护（SPEC-04 / SPEC-05 /
// SPEC-06）——技术栈接入指南（第一节新增步骤、命名约定、第七节流程约束）、lang-router.mjs 头注释、
// atb-refine / atb-dev 两份技能、根 AGENTS.md 与 AGENTS_en.md。
// 分区依据：沿 stack-support-doc-req-20261216-002 的先例放 bin 分区——指南与两份技能随 npm 包分发，
// 经模拟 npm pack 生成的真实分发包读交付原文断言；AGENTS.md / AGENTS_en.md / lang-router.mjs 不入包
// 或属源码，从仓库工作区读（lite-fs 门面 exclude 仓库根透传真实盘）。环境边界走 litenvi-node 的
// lite 门面；不修改任何业务文件。
// 红绿基线（分析轮）：SC-13、SC-16 ～ SC-20 为本单红灯（门禁步骤仍在、命名约定与流程约定未写），
// 随本单合回转绿。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

const f_GUIDE = 'skills/references/stack-support.md';
const f_ROUTER = 'scripts/lib/stack-support/lang-router.mjs';
const f_SKILLS = ['skills/atb-refine/SKILL.md', 'skills/atb-dev/SKILL.md'];
const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
// 启动门禁的三个符号：SPEC-04 后指南不再引用它们（步骤随门禁一并删除）。
const f_GATE_SYMBOLS = ['f_ensureStackSupport', 'f_REQUIRED_STACK_METHODS', 'f_STACK_ROUTE_LANGUAGES'];

// 私有：装配测试世界并生成包快照，返回包内读取器；只做装配，断言留在各用例。
function f_pack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  const packed = i_packAtbSnapshot();
  return { ...packed, read: name => (packed.report ? packed.read(name) : '') };
}

// 私有：读仓库工作区文件原文（不入 npm 包的根文档与源码）；缺失返回 null（由用例断言存在性）。
// 经 liteFs 门面读取：i_resetHookWorld 的虚拟文件系统把仓库根列在 exclude，仓库内路径落到真实盘。
function f_repo(rel) {
  try {
    return liteFs.readFileSync(`${f_ROOT}${rel}`, 'utf8');
  } catch {
    return null;
  }
}

/**
 * 场景：SC-13 指南新增步骤改为 arch 清单登记、检查描述改为 lint 开发期承担（SPEC-04）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack；包内指南交付原文。
 * 预期 1：f_STACK_ROUTE_LANGUAGES、f_REQUIRED_STACK_METHODS、f_ensureStackSupport 三个符号零出现
 *         （当前指南第一节引用前两个符号，红灯）。
 * 预期 2：「由 lint 在开发期检查」与「在 arch/ 清单里登记」两句话可检索（当前缺失，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-13 指南新增步骤改为 arch 清单登记', function testGuideReplacesGateStepsWithArchRegistration(t) {
  // 输入：包内指南交付原文。
  const { result, read } = f_pack(t);
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  const doc = read(f_GUIDE);
  assert.ok(doc.includes('# 技术栈接入指南'), `分发包应包含指南正文（${f_GUIDE}）`);
  // 预期 1：门禁符号零出现（当前指南仍引用门禁语言清单与必选方法表，红灯）。
  const hits = f_GATE_SYMBOLS.filter(symbol => doc.includes(symbol));
  assert.deepEqual(hits, [], `指南不应再引用启动门禁符号（仍出现：${hits.join('、')}）`);
  // 预期 2：新口径两句话可检索（当前指南为门禁口径，缺失即红灯）。
  assert.match(doc, /由 lint 在开发期检查/, '指南应写明契约核对「由 lint 在开发期检查」');
  assert.match(doc, /清单里登记/, '指南应写明新增语言或分组「在 arch/ 清单里登记」');
  assert.match(doc, /arch\//, '指南应点名 arch/ 清单目录');
});

/**
 * 场景：SC-16 指南写明命名约定（裸名 + 同一能力不同语言同名）（SPEC-05）。
 * 输入：包内指南交付原文。
 * 预期：指南写明对外方法用裸名（既有）且同一能力在不同语言下同名（当前缺失，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-16 指南写明对外方法命名约定', function testGuideStatesNamingConvention(t) {
  // 输入：包内指南交付原文。
  const { read } = f_pack(t);
  const doc = read(f_GUIDE);
  // 预期 1：裸名约定（既有，保留不放宽）。
  assert.match(doc, /裸名/, '指南应写明栈对象上的对外方法是裸名');
  // 预期 2：同一能力在不同语言下同名（当前缺失，红灯）。
  assert.match(doc, /同一能力[^。\n]{0,40}同名|同名[^。\n]{0,40}同一能力/, '指南应写明同一能力在不同语言下同名');
});

/**
 * 场景：SC-17 lang-router.mjs 头注释写明命名约定（SPEC-05）。
 * 输入：【文件】仓库工作区 lang-router.mjs 源码的文件头注释块（首个 import 之前）。
 * 预期：头注释写明「裸名」与「同一能力在不同语言下同名」（当前头注释只有裸名装配描述、没有
 *       同名约定，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-17 lang-router 头注释写明命名约定', function testRouterHeadCommentStatesNamingConvention(t) {
  // 输入：文件头注释块（首个 import 之前；f_pack 装 bin 入口证据与 lite 门面 mock）。
  f_pack(t);
  const source = f_repo(f_ROUTER);
  assert.ok(source, `${f_ROUTER} 应存在`);
  const head = source.slice(0, source.indexOf('\nimport '));
  // 预期 1：裸名约定（既有）。
  assert.match(head, /裸名/, 'lang-router.mjs 头注释应写明对外方法是裸名');
  // 预期 2：同一能力在不同语言下同名（当前缺失，红灯）。
  assert.match(head, /同一能力[^。\n]{0,40}同名|同名[^。\n]{0,40}同一能力/, 'lang-router.mjs 头注释应写明同一能力在不同语言下同名');
});

/**
 * 场景：SC-18 指南第七节写明接口变更流程约定（SPEC-06）。
 * 输入：包内指南交付原文（第七节「流程约束」）。
 * 预期：四个要点可检索——「新增、修改、删除公共接口」「分析阶段提出」「规格里逐项列出」
 *       「开发阶段不得自行增加」（当前缺失，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-18 指南写明接口变更流程约定', function testGuideStatesInterfaceChangeProcess(t) {
  // 输入：包内指南交付原文。
  const { read } = f_pack(t);
  const doc = read(f_GUIDE);
  // 预期：约定四要点可检索（当前指南未写，红灯）。
  assert.match(doc, /新增、修改、删除公共接口/, '指南应写明「新增、修改、删除公共接口」的约定范围');
  assert.match(doc, /分析阶段提出/, '指南应写明接口变更必须在分析阶段提出');
  assert.match(doc, /规格里逐项列出|规格里逐项列明/, '指南应写明在条目规格里逐项列出要加、要改、要删的接口');
  assert.match(doc, /不得自行增加/, '指南应写明开发阶段不得自行增加');
});

/**
 * 场景：SC-19 atb-refine 与 atb-dev 两份技能写明接口变更流程约定（SPEC-06）。
 * 输入：分发包内两份 SKILL.md 交付原文。
 * 预期：两份技能都写明同一约定的要点（当前缺失，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-19 两份技能写明接口变更流程约定', function testSkillsStateInterfaceChangeProcess(t) {
  // 输入：包内两份 SKILL.md 交付原文。
  const { read } = f_pack(t);
  for (const skill of f_SKILLS) {
    const doc = read(skill);
    assert.ok(doc.trim().length > 0, `分发包应包含 ${skill}`);
    assert.match(doc, /新增、修改、删除公共接口/, `${skill} 应写明「新增、修改、删除公共接口」的约定范围`);
    assert.match(doc, /分析阶段提出/, `${skill} 应写明接口变更必须在分析阶段提出`);
    assert.match(doc, /规格里逐项列出|规格里逐项列明/, `${skill} 应写明在条目规格里逐项列出接口变更`);
    assert.match(doc, /不得自行增加/, `${skill} 应写明开发阶段不得自行增加`);
  }
});

/**
 * 场景：SC-20 根 AGENTS.md 与英文版写明接口变更流程约定（SPEC-06）。
 * 输入：【文件】仓库工作区根 AGENTS.md 与 AGENTS_en.md（不入 npm 包，从工作区读取）。
 * 预期：中文版四个要点可检索；英文版有对应表述（public interface、analysis stage、spec、
 *       自行增加的禁令）（当前缺失，红灯）。
 * 单号：REQ-20261221-005
 */
test('REQ-20261221-005 SC-20 根 AGENTS 中英文版写明接口变更流程约定', function testAgentsDocsStateInterfaceChangeProcess(t) {
  // 输入：仓库工作区的根协作规则文档（f_pack 装 bin 入口证据与 lite 门面 mock）。
  f_pack(t);
  const zh = f_repo('AGENTS.md');
  const en = f_repo('AGENTS_en.md');
  assert.ok(zh, 'AGENTS.md 应存在');
  assert.ok(en, 'AGENTS_en.md 应存在');
  // 预期 1：中文版约定四要点可检索（当前缺失，红灯）。
  assert.match(zh, /新增、修改、删除公共接口/, 'AGENTS.md 应写明「新增、修改、删除公共接口」的约定范围');
  assert.match(zh, /分析阶段提出/, 'AGENTS.md 应写明接口变更必须在分析阶段提出');
  assert.match(zh, /规格里逐项列出|规格里逐项列明/, 'AGENTS.md 应写明在条目规格里逐项列出接口变更');
  assert.match(zh, /不得自行增加/, 'AGENTS.md 应写明开发阶段不得自行增加');
  // 预期 2：英文版对应表述可检索（当前缺失，红灯）。
  assert.match(en, /public interface/i, 'AGENTS_en.md should mention public interfaces');
  assert.match(en, /analysis (stage|phase)/i, 'AGENTS_en.md should require changes be proposed at the analysis stage');
  assert.match(en, /\bspec\b/i, 'AGENTS_en.md should require listing the changes in the item spec');
  assert.match(en, /must not (add|introduce)[^.]{0,80}(own|without)/i, 'AGENTS_en.md should forbid adding interfaces on its own during development');
});
