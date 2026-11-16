// REQ-20260902-001 SKILL 触发描述收窄 —— 静态契约测试（blackbox skill 模块承接）。
// 场景：lite-fs 黑名单制内存卷下做 SKILL.md 触发描述契约断言。输入：真实仓库 SKILL.md 与
// commands/dev.md；blackbox 用例环境 fs 统一经 lite-fs 门面（不直接用 node:fs），mock 以真实
// 仓库根为黑名单排除——待测目录透传真实盘读取。预期：S1–S4 全过（断言体与原顶层
// skill-desc.test.mjs 逐字一致，仅换 node:test 承载与 lite-fs 装配）。
// 单号：REQ-20260902-001（来源顶层 skill-desc.test.mjs 退役迁移）。
// 用法：node --test 递归发现；单跑 node --test scripts/tests/skill/skill-desc.test.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';

// lite 口径与 lite-board.mjs 同源：真实仓库根仅作黑名单排除（skills/、commands/ 待测文件经
// 门面透传真实盘），其余路径全落内存卷，越界写不可能穿透真实磁盘。
const f_REAL_ROOT = path.resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const f_pluginRoot = f_REAL_ROOT;
liteFs.t_mock({ exclude: [f_REAL_ROOT] });
assert.equal(liteFs.isMocked(), true, 'lite-fs 应处于 mock 状态（排除真实仓库根）');
after(() => liteFs.t_unmock());

const f_skill = liteFs.readFileSync(path.join(f_pluginRoot, 'skills', 'agent-team-board', 'SKILL.md'), 'utf8');

// 提取 frontmatter description
const f_m = f_skill.match(/^---\n([\s\S]*?)\n---/);
assert.ok(f_m, 'SKILL.md 应有 frontmatter');
const f_dm = f_m[1].match(/^description:\s*(.+)$/m);
assert.ok(f_dm, 'frontmatter 应有 description');
const f_desc = f_dm[1];

/** 场景：frontmatter 描述保留全部强触发信号。输入：真实 SKILL.md description。
 * 预期：命令名、atb、agent-team-board、Status Board、REQ-/BUG- 编号九个强信号全部包含。单号 REQ-20260902-001。 */
test('S1 强信号完整保留', () => {
  // 输入：真实 SKILL.md description。
  for (const sig of ['/req', '/bug', '/dev', '/board', 'atb', 'agent-team-board', 'Status Board', 'REQ-', 'BUG-']) {
    assert.ok(f_desc.includes(sig), `强信号缺失：${sig}`);
  }
});

/** 场景：泛化触发词不回流。输入：真实 SKILL.md description。
 * 预期：泛化词（含「需求」单独出现）全部不存在，编号格式中的 BUG- 不算泛化词。单号 REQ-20260902-001。 */
test('S2 泛化触发词已移除', () => {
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
test('S3 仍说明用途（一句话定位 + 长度合理）', () => {
  // 输入：真实 SKILL.md description。
  assert.ok(f_desc.length >= 30, '描述过短，不足以说明用途');
  assert.ok(f_desc.length <= 300, `描述过长（${f_desc.length} 字符）`);
});

/** 场景：SKILL 正文结构与命令入口未受描述收窄影响。输入：真实 SKILL.md 正文与 commands/dev.md。
 * 预期：三个章节保留，dev.md 仍引用 skills: agent-team-board。单号 REQ-20260902-001。 */
test('S4 正文与命令入口未受影响', () => {
  // 输入：真实 SKILL.md 正文与 commands/dev.md。
  assert.ok(f_skill.includes('## 状态机与铁律'), '正文结构保留');
  assert.ok(f_skill.includes('## CLI 速查'), 'CLI 章节保留');
  assert.ok(f_skill.includes('## TDD 开发流程'), 'TDD 流程保留');
  const devCmd = liteFs.readFileSync(path.join(f_pluginRoot, 'commands', 'dev.md'), 'utf8');
  assert.ok(devCmd.includes('skills: agent-team-board'), '命令入口引用保留');
});
