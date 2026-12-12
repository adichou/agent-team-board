// skills/atb-req/SKILL.md 的约定守护用例（config 分区按技能目录命名）。
// 现行使用文档的数据布局树不应再把已删除模块（讨论/工单）的运行时目录写成布局的一部分：
// REQ-20261201-005 删除讨论、文件、营销、发布四个隐藏模块，SKILL.md 数据布局树里的
// `discussions/ oncall/` 随模块删除移除（各项目 runtime 存量数据原地保留，不在清理范围）。
// 历史发布记录与旧条目 README 中的来源讨论记录按人工作答保留，不在本守护范围。
// REQ-20261211-010：主技能目录改名为 atb-req，守护文件与读取路径随迁移更新（断言不变）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** 场景：使用文档数据布局树不再列已删除模块的运行时目录。
 * 输入：【文件】skills/atb-req/SKILL.md。
 * 预期：文档不再包含 discussions/ 与 oncall/ 运行时目录（删除前布局树仍列出它们，红灯登记）。
 * 单号：REQ-20261201-005。 */
test('SC-HIDDEN-DOC-01 使用文档不再列已删除模块的运行时目录', function test_SC_HIDDEN_DOC_01_使用文档不再列已删除模块的运行时目录() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const skill = fs.readFileSync(new URL('../../../skills/atb-req/SKILL.md', import.meta.url), 'utf8');
    assert.doesNotMatch(skill, /discussions\/|oncall\//, '使用文档数据布局树不应再列讨论/工单模块的运行时目录');
  } finally { fs.t_unmock(); }
});
