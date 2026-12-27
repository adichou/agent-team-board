// 对交付给 Agent 的开发技能（skills/atb-dev/）的配置守护。
// 技能文件是随产品打包、交给 Agent 阅读的配置，这条用例只读取原文并断言文字要求，不驱动任何 atb 命令，
// 所以放在 config 分区（按技能目录名命名的约定守护文件），而不是要求调用命令入口的 bin 分区。
// 读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实技能文件，内存卷不遮蔽），
// 写法与同目录 package.test.mjs 一致。
// REQ-20261211-010：开发技能改名为 atb-dev 并按 SKILL/core/v1/v2/tech 分文件——入口 SKILL.md
// 断言路由（读 v2 与 tech），登记合同断言在 v2.md（双文件读取，见条目用例影响表）。
// REQ-20261214-006 追加 SC-12：开发阶段对新增界面用例做稳定性复核（单跑循环多次 + 与相邻同族
// 测试文件并行跑一次，结果写进测试报告），断言落在 v2.md（分析阶段登记的红灯守护，待本单开发转绿）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** 场景：SC-11 打包的开发技能要求新增用例登记，读取实际交付的技能入口与 v2 文件。
 * 输入：【文件】真实开发技能内容（仓库 skills/atb-dev/SKILL.md 与 skills/atb-dev/v2.md）。
 * 预期：入口写明路由（已引入 litenvi 读 v2.md 与技术栈文件）；分发出的 atb-dev/v2.md 要求开发
 * 新增用例登记引用块，并说明上报时会检查。
 * 单号：REQ-20261125-004（修订依据 REQ-20261211-010：技能改名并分文件，按双文件读取）。 */
test('SC-11 打包的开发技能要求新增用例登记', function testPackedDevSkillRequiresRegistration() {
  // 输入：读取仓库的真实交付技能原文。技能进入安装包由单包交付用例验证。
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const skill = fs.readFileSync(new URL('../../../skills/atb-dev/SKILL.md', import.meta.url), 'utf8');
    const v2 = fs.readFileSync(new URL('../../../skills/atb-dev/v2.md', import.meta.url), 'utf8');

    // 预期 1：入口按模式路由——已引入 litenvi 的做法指向 v2.md 与技术栈文件。
    assert.match(skill, /v2\.md/, '入口应路由到 v2 文件');
    assert.match(skill, /tech\/node\.md|tech\/swift\.md/, '入口应路由到技术栈文件');

    // 预期 2：开发者实际读到的 v2 写明登记要求和上报检查。
    assert.match(v2, /新增[\s\S]{0,12}用例[\s\S]{0,60}test-cases\.md/, '分发技能应要求开发新增用例登记到 test-cases.md');
    assert.match(v2, /code-ref-js/, '分发技能应要求用 code-ref-js 引用块登记');
    assert.match(v2, /上报[\s\S]{0,40}(检查|拦下|未登记)/, '分发技能应说明上报时会检查用例登记');
  } finally { fs.t_unmock(); }
});

/** 场景：SC-12 开发技能要求新增界面用例做稳定性复核，读取实际交付的技能入口与 v2 文件。
 * 输入：【文件】真实开发技能内容（仓库 skills/atb-dev/SKILL.md 与 skills/atb-dev/v2.md）。
 * 预期：入口路由到 v2.md；v2.md 写明开发阶段对新增界面用例做稳定性复核——单跑循环多次全部通过、
 * 并与相邻同族测试文件并行跑一次，复核结果写进测试报告。
 * 单号：REQ-20261214-006。 */
test('SC-12 开发技能要求新增界面用例做稳定性复核', function testDevSkillRequiresUiCaseStabilityRecheck() {
  // 输入：读取仓库的真实交付技能原文。技能进入安装包由单包交付用例验证。
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const skill = fs.readFileSync(new URL('../../../skills/atb-dev/SKILL.md', import.meta.url), 'utf8');
    const v2 = fs.readFileSync(new URL('../../../skills/atb-dev/v2.md', import.meta.url), 'utf8');

    // 预期 1：入口按模式路由到 v2 文件（SC-11 已断言登记合同的路由，这里补本单新要求的同一落位）。
    assert.match(skill, /v2\.md/, '入口应路由到 v2 文件');

    // 预期 2：v2 写明开发阶段对新增界面用例做稳定性复核。
    assert.match(v2, /新增[\s\S]{0,20}界面用例[\s\S]{0,40}稳定性复核/, '分发技能应要求对新增界面用例做稳定性复核');

    // 预期 3：复核动作——单跑循环多次全部通过，并与相邻同族测试文件并行跑一次。
    assert.match(v2, /单跑循环多次/, '分发技能应写明单跑循环多次');
    assert.match(v2, /相邻同族测试文件[\s\S]{0,20}并行/, '分发技能应写明与相邻同族测试文件并行跑一次');

    // 预期 4：复核结果（两种跑法的通过情况）写进测试报告。
    assert.match(v2, /复核结果[\s\S]{0,30}写进测试报告/, '分发技能应写明复核结果写进测试报告');
  } finally { fs.t_unmock(); }
});

/** 场景：开发技能写明工作区依赖库调试对齐指引，读取实际交付的技能入口与 Node 技术栈文件。
 * 输入：【文件】真实开发技能内容（仓库 skills/atb-dev/SKILL.md 与 skills/atb-dev/tech/node.md）。
 * 预期：入口路由到 Node 技术栈文件；技术栈文件写明——在条目工作区内安装或重装依赖
 * （npm install / npm ci）后，执行 atb deps sync <条目ID>，把「依赖库调试」里开启的库的
 * 本地链接对齐进工作区。
 * 单号：BUG-20261222-016。 */
test('开发技能要求工作区装完依赖后对齐依赖库调试', function testDevSkillRequiresWorktreeDepSyncAfterInstall() {
  // 输入：读取仓库的真实交付技能原文。技能进入安装包由单包交付用例验证。
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const skill = fs.readFileSync(new URL('../../../skills/atb-dev/SKILL.md', import.meta.url), 'utf8');
    const node = fs.readFileSync(new URL('../../../skills/atb-dev/tech/node.md', import.meta.url), 'utf8');

    // 预期 1：入口按模式路由到 Node 技术栈文件（与 SC-11 同一落位口径）。
    assert.match(skill, /tech\/node\.md|tech\/swift\.md/, '入口应路由到技术栈文件');

    // 预期 2（红灯断言）：技术栈文件写明 atb deps sync 工作区对齐命令。
    assert.match(node, /atb deps sync/, 'Node 技术栈文件应写明 atb deps sync 工作区对齐命令');

    // 预期 3（红灯断言）：写明触发时机——条目工作区内安装或重装依赖之后（与命令同处一行可查）。
    assert.match(node, /工作区[^\n]*atb deps sync|atb deps sync[^\n]*工作区/, '应写明「在条目工作区内安装或重装依赖后执行 atb deps sync」的触发时机');

    // 预期 4（红灯断言）：写明对齐对象是依赖库调试开启的库的本地链接。
    assert.match(node, /依赖库调试|调试链接|本地链接/, '应写明对齐对象是依赖库调试的本地链接');
  } finally { fs.t_unmock(); }
});
