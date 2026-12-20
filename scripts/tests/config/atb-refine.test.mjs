// 覆盖面：交付给 Agent 的分析技能文件（skills/atb-refine/SKILL.md）中四道固定检查的守护
//（REQ-20261211-005）：写规格或预期行为前列全影响通道、写用例前按控件列用例清单、造测试数据用真实形状、
// Bug 根因分析调用链，以及「所有条目分析时的固定步骤」定位与「名字相近接口不做专项检查」边界说明。
// 这些用例只读取技能原文并断言文字要求，不驱动任何 atb 命令，所以放在 config 分区
//（按技能目录名命名的约定守护文件，写法与同目录 atb-dev.test.mjs 一致；REQ-20261211-010
// 技能改名后守护文件与读取路径随迁移更新，四道检查正文仍在分析技能入口 SKILL.md，断言不变）。
// REQ-20261212-003 追加 SC-10～SC-12：步骤一按「用户入口 + 受影响对象」两个方向盘点路径、按路径
// 推导关键场景，以及场景登记写法与文档追踪要求（分析阶段登记的红灯守护，待本单开发转绿）。
// REQ-20261214-006 追加 SC-13：改动接口或校验入口时按入口反查全部调用它的测试文件、清单留档、
// 不能只改已经看到的那个——断言落在 v2.md「影响既有用例」一节，双文件读取（写法与 atb-dev.test.mjs 一致）。
// BUG-20261215-002 追加 SC-14：场景登记说明写明 Bug 条目的「（对应：EXPECT-xx SC-xx）」写法
//（分析阶段登记的红灯守护，待本单开发转绿）。
// 读取经 litenvi-node 的 lite-fs 门面并完成 t_mock 装配（排除仓库根透传真实技能文件，内存卷不遮蔽），用后清理。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SKILL_URL = new URL('../../../skills/atb-refine/SKILL.md', import.meta.url);

// 私有：装配 lite-fs 门面并读取真实分析技能原文；只做装配与读取，断言留在各用例。
function f_readRefineSkill(t) {
  fs.t_mock({ exclude: [REAL_ROOT] });
  t.after(() => { fs.t_unmock(); });
  return fs.readFileSync(SKILL_URL, 'utf8');
}

// 私有：装配 lite-fs 门面并读取做法正文 v2.md（REQ-20261214-006 起与入口 SKILL.md 双文件读取，
// t_mock 幂等、t_unmock 空闲时为空操作，同一用例内先后调用两个读取 helper 安全）；只做装配与读取。
function f_readRefineV2(t) {
  fs.t_mock({ exclude: [REAL_ROOT] });
  t.after(() => { fs.t_unmock(); });
  return fs.readFileSync(new URL('../../../skills/atb-refine/v2.md', import.meta.url), 'utf8');
}

/**
 * 场景：SC-01 检查分析技能把「列全影响通道」定为写规格或预期行为前的固定步骤（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：技能写明该步骤发生在写规格或预期行为之前、要求先列影响面，且每个通道要么有规格或预期行为对应、要么写进 test-cases.md 的「未覆盖范围」。
 * 单号：REQ-20261211-005
 */
test('SC-01 分析技能要求写规格或预期行为前先列全影响通道', function testRefineSkillListsImpactChannelsBeforeSpecs(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：技能写明固定步骤「列全影响通道」。
  assert.match(skill, /列全影响通道/, '分析技能应写明固定步骤「列全影响通道」');

  // 预期 2：步骤发生在写规格或预期行为之前，且要求先列影响面（对象经过哪些通道、哪些功能受影响）。
  assert.match(skill, /写规格或预期行为(之)?前/, '分析技能应写明该步骤发生在写规格或预期行为之前');
  assert.match(skill, /影响面/, '分析技能应要求先列出影响面');

  // 预期 3：每个通道要么有规格或预期行为对应，要么兜底写进 test-cases.md 的「未覆盖范围」。
  assert.match(skill, /要么有规格或预期行为对应/, '分析技能应写明通道的第一去处是有规格或预期行为对应');
  assert.match(skill, /通道[\s\S]{0,80}未覆盖范围/, '分析技能应写明无规格对应的通道兜底写进 test-cases.md 的「未覆盖范围」');
});

/**
 * 场景：SC-02 检查分析技能含影响通道的两个核对动作（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：规格标题和正文范围不一致时回头核对；涉及共用存储时在规格里点名，并说明各使用场景下读到什么。
 * 单号：REQ-20261211-005
 */
test('SC-02 分析技能要求核对规格标题正文范围并点名共用存储', function testRefineSkillChecksSpecTitleAndSharedStorage(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：规格标题和正文范围不一致时回头核对，不默认正文是对的。
  assert.match(skill, /标题和正文范围不一致/, '分析技能应写明规格标题和正文范围不一致的情形');
  assert.match(skill, /回头核对/, '分析技能应写明范围不一致时回头核对');

  // 预期 2：涉及共用存储（注册表、配置文件等）时，在规格里点名，说明各使用场景下读到什么。
  assert.match(skill, /共用存储/, '分析技能应写明涉及共用存储时的要求');
  assert.match(skill, /点名/, '分析技能应要求在规格里点名共用存储');
  assert.match(skill, /使用场景[\s\S]{0,12}读到/, '分析技能应要求说明各使用场景下读到什么');
});

/**
 * 场景：SC-03 检查分析技能把「按控件列用例清单」定为写用例前的固定步骤（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：新增或改动的每个可点击控件至少有一条「点击后检查独立结果」的用例，「按钮可见」不算数。
 * 单号：REQ-20261211-005
 */
test('SC-03 分析技能要求每个可点击控件有点击后检查独立结果的用例', function testRefineSkillRequiresClickResultCasesPerControl(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：技能写明固定步骤「按控件列」用例清单。
  assert.match(skill, /按控件列/, '分析技能应写明固定步骤「按控件列用例清单」');

  // 预期 2：新增或改动的每个可点击控件都要有用例，标准是「点击后检查独立结果」。
  assert.match(skill, /可点击控件/, '分析技能应写明要求覆盖新增或改动的可点击控件');
  assert.match(skill, /点击后检查独立结果/, '分析技能应写明用例标准「点击后检查独立结果」');

  // 预期 3：「按钮可见」不算数，不能只写可见性用例。
  assert.match(skill, /按钮可见/, '分析技能应写明「按钮可见」不算数');
});

/**
 * 场景：SC-04 检查分析技能含按控件列清单的两个补充动作（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：照搬兄弟功能实现的部分按兄弟功能用例清单逐条核对；「复制 / 保存 / 导出」类操作的用例要包含取不到内容的情况，断言不出现成功提示。
 * 单号：REQ-20261211-005
 */
test('SC-04 分析技能要求兄弟功能清单核对与复制保存导出取不到内容负例', function testRefineSkillRequiresSiblingChecklistAndCopyNegative(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：照搬兄弟功能实现的部分，把兄弟功能的用例清单当作检查清单逐条核对。
  assert.match(skill, /兄弟功能/, '分析技能应写明照搬兄弟功能实现的部分要对照兄弟功能');
  assert.match(skill, /检查清单/, '分析技能应写明把兄弟功能的用例清单当作检查清单');

  // 预期 2：「复制 / 保存 / 导出」类操作的用例要包含取不到内容的情况。
  assert.match(skill, /复制[\s\S]{0,10}保存[\s\S]{0,10}导出/, '分析技能应写明「复制 / 保存 / 导出」类操作的专门要求');
  assert.match(skill, /取不到内容/, '分析技能应写明用例要包含取不到内容的情况');

  // 预期 3：这类情况的断言是不出现成功提示（BUG-20261206-003 的教训：剪贴板是 undefined 还提示成功）。
  assert.match(skill, /断言[\s\S]{0,30}成功提示/, '分析技能应写明取不到内容时断言不出现成功提示');
});

/**
 * 场景：SC-05 检查分析技能把「测试数据用真实形状」定为造测试数据时的固定步骤（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：「从工具输出提取信息」的逻辑，测试数据要有真实形状——噪声在前、关键信息在后、长度超过截断阈值，以真实样本为准。
 * 单号：REQ-20261211-005
 */
test('SC-05 分析技能要求工具输出提取类测试数据用真实形状', function testRefineSkillRequiresRealShapedToolOutputData(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：步骤针对「从工具输出提取信息」的逻辑，要求测试数据有真实形状。
  assert.match(skill, /工具输出提取/, '分析技能应写明该步骤针对从工具输出提取信息的逻辑');
  assert.match(skill, /真实形状/, '分析技能应写明测试数据要有真实形状');

  // 预期 2：真实形状的具体要求——噪声在前、关键信息在后、长度超过截断阈值。
  assert.match(skill, /噪声在前/, '分析技能应写明真实形状要求噪声在前');
  assert.match(skill, /关键信息在后/, '分析技能应写明真实形状要求关键信息在后');
  assert.match(skill, /截断阈值/, '分析技能应写明真实形状要求长度超过截断阈值');

  // 预期 3：以真实样本为准。
  assert.match(skill, /真实样本/, '分析技能应写明以真实样本为准');
});

/**
 * 场景：SC-06 检查分析技能要求隔离类用例的前置数据刻意混入应该被隔离的对象（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：技能写明隔离类用例的前置数据要刻意混入应该被隔离的对象。
 * 单号：REQ-20261211-005
 */
test('SC-06 分析技能要求隔离类用例前置数据混入应被隔离的对象', function testRefineSkillRequiresIsolationImpuritySeeding(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：技能写明这一要求针对隔离类用例。
  assert.match(skill, /隔离类用例/, '分析技能应写明该要求针对隔离类用例');

  // 预期 2：前置数据要刻意混入应该被隔离的对象。
  assert.match(skill, /混入/, '分析技能应写明前置数据要刻意混入其他对象');
  assert.match(skill, /被隔离/, '分析技能应写明混入的是应该被隔离的对象');
});

/**
 * 场景：SC-07 检查分析技能把「调用链分析」定为 Bug 条目定位根因时的固定步骤（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：把涉及函数的上下文调用链分析清楚；发现其他使用点有问题或写法有误时和用户确认三选一——本单修、单独登记、写明不修的原因。
 * 单号：REQ-20261211-005
 */
test('SC-07 分析技能要求 Bug 根因分析调用链并对其他使用点问题三选一', function testRefineSkillRequiresCallChainAnalysisForBugs(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：把涉及函数的上下文调用链分析清楚。
  assert.match(skill, /调用链/, '分析技能应写明定位根因时分析上下文调用链');

  // 预期 2：发现其他使用点有问题或写法有误时不擅自处理，和用户确认三选一。
  assert.match(skill, /其他使用点/, '分析技能应写明要检查其他使用点');
  assert.match(skill, /三选一/, '分析技能应写明与用户确认三选一');
  assert.match(skill, /本单修/, '分析技能应写明三选一包含本单修');
  assert.match(skill, /单独登记/, '分析技能应写明三选一包含单独登记');
  assert.match(skill, /不修的原因/, '分析技能应写明三选一包含写明不修的原因');
});

/**
 * 场景：SC-08 检查分析技能把四道检查定位为所有条目分析时的固定步骤（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：四道检查作为所有条目分析时的固定步骤写入：步骤一至三适用于所有条目（不限需求或 Bug，不限限制类、隔离类），步骤四适用于 Bug 条目。
 * 单号：REQ-20261211-005
 */
test('SC-08 分析技能把四道检查定位为所有条目分析时的固定步骤', function testRefineSkillFramesChecksAsFixedStepsForAllItems(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：四道检查以「固定步骤」的身份写进分析技能，适用所有条目。
  assert.match(skill, /固定步骤/, '分析技能应写明四道检查是固定步骤');
  assert.match(skill, /所有条目/, '分析技能应写明固定步骤适用所有条目');

  // 预期 2：适用范围写清楚——步骤一至三不限需求或 Bug，步骤四适用于 Bug 条目。
  assert.match(skill, /不限需求或 Bug/, '分析技能应写明步骤一至三不限需求或 Bug');
  assert.match(skill, /适用于 Bug/, '分析技能应写明步骤四适用于 Bug 条目');
});

/**
 * 场景：SC-09 检查分析技能写明「名字相近但行为不同的接口不做专项检查」的边界（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：技能写明这一明确不做决定——名字相近但行为不同的接口不做专项检查，防止误分析、误报太多。
 * 单号：REQ-20261211-005
 */
test('SC-09 分析技能写明名字相近接口不做专项检查的边界', function testRefineSkillStatesNoSpecialChecksForSimilarNames(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：技能写明不做专项检查的对象是名字相近但行为不同的接口。
  assert.match(skill, /名字相近/, '分析技能应写明边界针对名字相近但行为不同的接口');

  // 预期 2：技能写明不做专项检查这一决定本身。
  assert.match(skill, /不做专项检查/, '分析技能应写明名字相近的接口不做专项检查');
});

/**
 * 场景：SC-10 检查分析技能步骤一要求「用户入口 + 受影响对象」两个方向盘点路径（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：步骤一在「列全影响通道」内写明从用户入口和受影响对象的读写、传递和展示两个方向核对，
 * 每条受影响路径记录来源和用户可见结果，来源应能回查到现有入口、接口、任务或规则。
 * 单号：REQ-20261212-003
 */
test('SC-10 分析技能步骤一要求两个方向盘点路径并记录来源与用户可见结果', function testRefineSkillRequiresTwoWayPathSurvey(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：步骤一写明「两个方向」核对——用户入口之外，再从受影响对象出发核对读写、传递和展示。
  assert.match(skill, /两个方向/, '分析技能应写明步骤一按两个方向核对');
  assert.match(skill, /受影响对象/, '分析技能应写明从受影响对象出发的反向核对');
  assert.match(skill, /读写[\s\S]{0,40}传递[\s\S]{0,20}展示/, '分析技能应写明受影响对象的读写、传递和展示核对点');

  // 预期 2：每条受影响路径记录来源与用户可见结果，来源能回查到现有入口、接口、任务或规则。
  assert.match(skill, /受影响路径[\s\S]{0,80}来源/, '分析技能应要求记录每条受影响路径的来源');
  assert.match(skill, /用户可见结果/, '分析技能应要求记录每条受影响路径的用户可见结果');
  assert.match(skill, /回查/, '分析技能应要求来源能回查到现有依据');
  assert.match(skill, /现有入口[\s\S]{0,15}接口[\s\S]{0,15}任务/, '分析技能应写明来源回查到现有入口、接口、任务或规则');
});

/**
 * 场景：SC-11 检查分析技能要求按路径推导关键场景并写明单列标准与共用规则口径（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：步骤一要求按路径识别会改变业务结果的前置条件、边界值和状态切换，覆盖已有数据、权限变化、
 * 操作中失败或取消、重复操作和并发；仅在组合会改变结果、产生副作用或需要明确规则优先级时单列；
 * 共用规则可合并描述并保留各入口执行该规则的依据。
 * 单号：REQ-20261212-003
 */
test('SC-11 分析技能要求按路径推导场景并写明单列标准与共用规则口径', function testRefineSkillRequiresScenarioDerivationByPath(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：按路径识别会改变业务结果的三类推导对象——前置条件、边界值、状态切换。
  assert.match(skill, /按路径识别[\s\S]{0,60}前置条件/, '分析技能应写明按路径识别前置条件');
  assert.match(skill, /边界值/, '分析技能应写明按路径识别边界值');
  assert.match(skill, /状态切换/, '分析技能应写明按路径识别状态切换');

  // 预期 2：覆盖的场景类别——已有数据、权限变化、操作中失败或取消、重复操作和并发。
  assert.match(skill, /已有数据/, '分析技能应写明覆盖已有数据');
  assert.match(skill, /权限变化/, '分析技能应写明覆盖权限变化');
  assert.match(skill, /失败或取消/, '分析技能应写明覆盖操作中失败或取消');
  assert.match(skill, /重复操作/, '分析技能应写明覆盖重复操作');
  assert.match(skill, /并发/, '分析技能应写明覆盖并发');

  // 预期 3：单列标准与共用规则口径——避免逐组合罗列，也避免共用规则丢失入口依据。
  assert.match(skill, /规则优先级/, '分析技能应写明需要明确规则优先级时单列场景');
  assert.match(skill, /共用规则[\s\S]{0,60}合并/, '分析技能应写明共用规则可合并描述');
  assert.match(skill, /各入口执行该规则/, '分析技能应要求保留各入口执行该规则的依据');
});

/**
 * 场景：SC-12 检查分析技能写明场景登记写法与文档追踪要求（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：test-cases.md 用「场景登记」节按 SCEN-数字编号登记关键场景，每项以「（对应：SPEC-xx SC-xx）」
 * 或「（处置：UC-xx）」闭合；README 的规格写明适用条件、用户可见结果和数据结果，适用时说明恢复或
 * 继续；场景登记与「待人工确认」「未覆盖范围」登记约定衔接（REQ-20261211-006）。
 * 单号：REQ-20261212-003
 */
test('SC-12 分析技能写明场景登记写法与文档追踪要求', function testRefineSkillRequiresScenarioRegistryAndDocTrace(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：场景登记节与登记项形态——SCEN 编号与两种闭合标记。
  assert.match(skill, /场景登记/, '分析技能应写明用例文档的「场景登记」节');
  assert.match(skill, /SCEN-/, '分析技能应写明 SCEN-数字编号形态');
  assert.match(skill, /（对应：/, '分析技能应写明「（对应：…）」闭合标记');
  assert.match(skill, /（处置：/, '分析技能应写明「（处置：…）」闭合标记');

  // 预期 2：README 规格的文档追踪要求——适用条件、用户可见结果、数据结果、恢复或继续。
  assert.match(skill, /适用条件/, '分析技能应要求规格写明适用条件');
  assert.match(skill, /数据结果/, '分析技能应要求规格写明数据结果');
  assert.match(skill, /恢复或继续/, '分析技能应要求适用时说明如何恢复或继续');

  // 预期 3：场景登记与既有「待人工确认」「未覆盖范围」登记约定衔接，不另造第二套登记。
  assert.match(skill, /待人工确认/, '分析技能应写明场景登记与待人工确认登记约定衔接');
  assert.match(skill, /未覆盖范围/, '分析技能应写明场景登记与未覆盖范围登记约定衔接');
});

/**
 * 场景：SC-13 检查分析技能 v2 要求改动入口时反查全部调用它的测试文件、清单留档且修订做全（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 入口与 v2.md「影响既有用例」一节原文。
 * 预期：入口把做法路由到 v2.md；v2.md 写明按被改动的入口反查全部调用它的测试文件，逐个列出
 * 文件、用例、是否受影响的清单并留档在条目用例文档，受影响的全部修订，不能只改已经看到的那个。
 * 单号：REQ-20261214-006
 */
test('SC-13 分析技能要求改动入口时反查全部调用它的测试文件并留档清单', function testRefineSkillRequiresReverseLookupOfCallerTests(t) {
  // 输入：真实交付的分析技能入口与 v2 原文。
  const skill = f_readRefineSkill(t);
  const v2 = f_readRefineV2(t);

  // 预期 1：入口路由到 v2 文件（做法正文分文件时读者能被路由到位）。
  assert.match(skill, /v2\.md/, '分析技能入口应路由到 v2 文件');

  // 预期 2：按被改动的入口反查全部调用它的测试文件。
  assert.match(v2, /反查[\s\S]{0,60}全部[\s\S]{0,60}调用它的测试文件/, '分析技能应要求按被改动的入口反查全部调用它的测试文件');

  // 预期 3：清单三要素与留档——逐个列出文件、用例、是否受影响，清单留档在条目用例文档。
  assert.match(v2, /文件[\s\S]{0,20}用例[\s\S]{0,20}是否受影响/, '分析技能应要求清单逐个列出文件、用例、是否受影响');
  assert.match(v2, /留档/, '分析技能应要求清单留档');

  // 预期 4：受影响的用例全部修订，不能只改已经看到的那个文件。
  assert.match(v2, /不能只改已经看到的/, '分析技能应写明不能只改已经看到的那个文件');
});

/**
 * 场景：SC-14 检查分析技能写明 Bug 条目场景登记的对应标记写法（从交付技能原文验证）。
 * 输入：仓库真实交付的 skills/atb-refine/SKILL.md 原文。
 * 预期：场景登记说明写明 Bug 条目可用「（对应：EXPECT-xx SC-xx）」对应到预期行为与用例，
 * 需求条目仍用「（对应：SPEC-xx SC-xx）」形态，两种口径并存有区分。
 * 单号：BUG-20261215-002
 */
test('SC-14 分析技能写明 Bug 条目对应 EXPECT 预期行为的标记写法', function testRefineSkillDocumentsBugCorrespondMark(t) {
  // 输入：真实交付的分析技能原文。
  const skill = f_readRefineSkill(t);

  // 预期 1：场景登记说明写明 Bug 条目的对应标记形态「（对应：EXPECT-xx SC-xx）」（当前只有 SPEC 形态，本例红灯）。
  const hasBugMark = /（对应：EXPECT-xx SC-xx）/.test(skill);
  assert.ok(hasBugMark, '分析技能应写明 Bug 条目的「（对应：EXPECT-xx SC-xx）」写法');

  // 预期 2：写明 EXPECT 编号对应到预期行为与用例（与核验器的 Bug 口径一致）。
  const mentionsExpectBehavior = /对应[\s\S]{0,60}预期行为/.test(skill);
  assert.ok(mentionsExpectBehavior, '分析技能应写明 EXPECT 编号对应到预期行为与用例');

  // 预期 3：需求条目的 SPEC 形态保留，两种口径并存有区分。
  assert.match(skill, /（对应：SPEC-xx SC-xx）/, '分析技能应保留需求条目的「（对应：SPEC-xx SC-xx）」写法');
});
