// 对交付给 Agent 的开发技能（skills/atb-dev/）的配置守护。
// 技能文件是随产品打包、交给 Agent 阅读的配置，这条用例只读取原文并断言文字要求，不驱动任何 atb 命令，
// 所以放在 config 分区（按技能目录名命名的约定守护文件），而不是要求调用命令入口的 bin 分区。
// 读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实技能文件，内存卷不遮蔽），
// 写法与同目录 package.test.mjs 一致。
// REQ-20261211-010：开发技能改名为 atb-dev 并按 SKILL/core/v1/v2/tech 分文件——入口 SKILL.md
// 断言路由（读 v2 与 tech），登记合同断言在 v2.md（双文件读取，见条目用例影响表）。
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
