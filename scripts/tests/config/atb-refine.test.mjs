// 覆盖面：交付给 Agent 的分析技能文件（skills/atb-refine/SKILL.md）中四道固定检查的守护
//（REQ-20261211-005）：写规格或预期行为前列全影响通道、写用例前按控件列用例清单、造测试数据用真实形状、
// Bug 根因分析调用链，以及「所有条目分析时的固定步骤」定位与「名字相近接口不做专项检查」边界说明。
// 这些用例只读取技能原文并断言文字要求，不驱动任何 atb 命令，所以放在 config 分区
//（按技能目录名命名的约定守护文件，写法与同目录 atb-dev.test.mjs 一致；REQ-20261211-010
// 技能改名后守护文件与读取路径随迁移更新，四道检查正文仍在分析技能入口 SKILL.md，断言不变）。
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
