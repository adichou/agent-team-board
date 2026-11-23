// 通过真实 atb pack 检查交付给 AI Agent 的技能描述、正文和命令引用；输出仅落内存卷。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_createMockAgent, i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';

// 私有：真实 CLI 生成分发包，返回其中的技能和命令文本；断言留在各用例中。
async function f_readPack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  const output = '/mock/skill-description-distribution';
  const result = await i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT }).run(['pack', output]);
  const skill = liteFs.readFileSync(`${output}/skills/agent-team-board/SKILL.md`, 'utf8');
  const dev = liteFs.readFileSync(`${output}/commands/dev.md`, 'utf8');
  const frontmatter = skill.match(/^---\n([\s\S]*?)\n---/);
  const description = frontmatter?.[1].match(/^description:\s*(.+)$/m);
  return { result, skill, dev, frontmatter, description, desc: description?.[1] || '' };
}

/** 场景：frontmatter 描述保留全部强触发信号。输入：真实 SKILL.md description。
 * 预期：命令名、atb、agent-team-board、Status Board、REQ-/BUG- 编号九个强信号全部包含。单号 REQ-20260902-001。 */
test('S1 强信号完整保留', async function test_S1_强信号完整保留(t) {
  const { result, frontmatter: f_m, description: f_dm, desc: f_desc } = await f_readPack(t);
  assert.equal(result.code, 0, `发布包应成功生成：${result.err}`);
  assert.ok(f_m, 'SKILL.md 应有 frontmatter');
  assert.ok(f_dm, 'frontmatter 应有 description');
  // 输入：真实 SKILL.md description。
  for (const sig of ['/req', '/bug', '/dev', '/board', 'atb', 'agent-team-board', 'Status Board', 'REQ-', 'BUG-']) {
    assert.ok(f_desc.includes(sig), `强信号缺失：${sig}`);
  }
});

/** 场景：泛化触发词不回流。输入：真实 SKILL.md description。
 * 预期：泛化词（含「需求」单独出现）全部不存在，编号格式中的 BUG- 不算泛化词。单号 REQ-20260902-001。 */
test('S2 泛化触发词已移除', async function test_S2_泛化触发词已移除(t) {
  const { result, desc: f_desc } = await f_readPack(t);
  assert.equal(result.code, 0, `发布包应成功生成：${result.err}`);
  // 输入：真实 SKILL.md description。
  // 独立泛化词（含「提需求」「开发某个需求」等组合；REQ-/BUG- 编号格式中的 BUG- 不算泛化词）
  const banned = [/提需求/, /缺陷/, /认领/, /状态流转/, /submitted/, /accepted/, /in-progress/, /done/, /开发某个需求/, /待对齐/];
  for (const re of banned) {
    assert.ok(!re.test(f_desc), `泛化词残留：${re}`);
  }
  // 「需求」不得单独出现（编号格式 REQ- 除外）
  assert.ok(!/需求/.test(f_desc), '泛化词残留：需求');
});

/** 场景：描述仍说明用途且长度受控。输入：真实 SKILL.md description。
 * 预期：长度在 30–300 字符之间。单号 REQ-20260902-001。 */
test('S3 仍说明用途（一句话定位 + 长度合理）', async function test_S3_仍说明用途_一句话定位_长度合理(t) {
  const { result, desc: f_desc } = await f_readPack(t);
  assert.equal(result.code, 0, `发布包应成功生成：${result.err}`);
  // 输入：真实 SKILL.md description。
  assert.ok(f_desc.length >= 30, '描述过短，不足以说明用途');
  assert.ok(f_desc.length <= 300, `描述过长（${f_desc.length} 字符）`);
});

/** 场景：SKILL 正文结构与命令入口未受描述收窄影响。输入：真实 SKILL.md 正文与 commands/dev.md。
 * 预期：三个章节保留，dev.md 仍引用 skills: agent-team-board。单号 REQ-20260902-001。 */
test('S4 正文与命令入口未受影响', async function test_S4_正文与命令入口未受影响(t) {
  const { result, skill: f_skill, dev: devCmd } = await f_readPack(t);
  assert.equal(result.code, 0, `发布包应成功生成：${result.err}`);
  // 输入：真实 SKILL.md 正文与 commands/dev.md。
  assert.ok(f_skill.includes('## 状态机与铁律'), '正文结构保留');
  assert.ok(f_skill.includes('## CLI 速查'), 'CLI 章节保留');
  assert.ok(f_skill.includes('## TDD 开发流程'), 'TDD 流程保留');
  assert.ok(devCmd.includes('skills: agent-team-board'), '命令入口引用保留');
});
