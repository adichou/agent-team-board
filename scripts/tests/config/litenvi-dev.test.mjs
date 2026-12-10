// 对交付给 Agent 的开发技能文件（skills/litenvi-dev/SKILL.md）的配置守护。
// 技能文件是随产品打包、交给 Agent 阅读的配置，这条用例只读取它的原文并断言文字要求，不驱动任何 atb 命令，
// 所以放在 config 分区（按技能目录名命名的约定守护文件），而不是要求调用命令入口的 bin 分区。
// 读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实技能文件，内存卷不遮蔽），
// 写法与同目录 package.test.mjs 一致。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** 场景：SC-11 打包的开发技能要求新增用例登记，读取实际交付的技能。
 * 输入：【文件】真实开发技能内容（仓库 skills/litenvi-dev/SKILL.md）。
 * 预期：分发出的 litenvi-dev 技能要求开发新增用例登记引用块，并说明上报时会检查。
 * 单号：REQ-20261125-004。
 */
test('SC-11 打包的开发技能要求新增用例登记', function testPackedDevSkillRequiresRegistration() {
  // 输入：读取仓库的真实交付技能原文。技能进入安装包由单包交付用例验证。
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const skill = fs.readFileSync(new URL('../../../skills/litenvi-dev/SKILL.md', import.meta.url), 'utf8');

    // 预期：开发者实际读到的技能写明登记要求和上报检查。
    assert.match(skill, /新增[\s\S]{0,12}用例[\s\S]{0,60}test-cases\.md/, '分发技能应要求开发新增用例登记到 test-cases.md');
    assert.match(skill, /code-ref-js/, '分发技能应要求用 code-ref-js 引用块登记');
    assert.match(skill, /上报[\s\S]{0,40}(检查|拦下|未登记)/, '分发技能应说明上报时会检查用例登记');
  } finally { fs.t_unmock(); }
});
