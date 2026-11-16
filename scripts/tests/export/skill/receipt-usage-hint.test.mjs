import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';

const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

/**
 * 场景：Agent 阅读 SKILL.md 的回执命令速查。
 * 输入：【文件】真实仓库的 skills/agent-team-board/SKILL.md。
 * 预期：reported 指明必带报告引用，blocked/failed 指明必带原因，不混用可选参数样式。
 * 单号：BUG-20260907-012、REQ-20261031-004。
 */
test('H4 Skill 回执速查按结果说明必填参数', () => {
  // 输入：【文件】真实仓库的 skills/agent-team-board/SKILL.md。
  liteFs.t_mock({ exclude: [f_ROOT] });
  try {
    const skill = liteFs.readFileSync(path.join(f_ROOT, 'skills', 'agent-team-board', 'SKILL.md'), 'utf8');
    assert.doesNotMatch(skill, /run receipt <RUN-ID> --result reported\|blocked\|failed/, '速查不能将三种结果合为可选参数样式');
    assert.match(skill, /run receipt <RUN-ID> --result reported --report-ref/, 'reported 应写明必填报告引用');
    assert.match(skill, /blocked\/failed 必带 --reason/, 'blocked 和 failed 应写明必填原因');
  } finally {
    liteFs.t_unmock();
  }
});
