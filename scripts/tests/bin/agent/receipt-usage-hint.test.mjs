import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_createMockAgent, i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';

const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

/**
 * 场景：Agent 的 CLI 帮助与 SKILL.md 回执速查保持一致。
 * 输入：【命令】真实 atb help；【文件】真实仓库的 skills/atb-req/SKILL.md（需求管理技能入口，
 * 原 skills/agent-team-board/SKILL.md 自 REQ-20261211-010 起改名并迁到此处）。
 * 预期：两处都说明 reported 必带报告引用、blocked/failed 必带原因，不混用可选参数样式。
 * 单号：BUG-20260907-012、REQ-20261031-004；BUG-20261212-008（技能改名后读取路径随迁）。
 */
test('H4 Skill 回执速查与 CLI 帮助按结果说明必填参数', async function test_H4_Skill_回执速查与_CLI_帮助按结果说明必填参数() {
  // 输入：从 CLI 获取真实帮助，核对技能给 Agent 的同一调用约定。
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  try {
    const result = await i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT }).run(['help']);
    assert.equal(result.code, 0, `CLI 帮助应正常返回：${result.err}`);
    assert.match(result.out, /run receipt <RUN-ID> --result reported --report-ref/, 'CLI 应要求成功回执提供报告引用');
    assert.match(result.out, /run receipt <RUN-ID> --result blocked\|failed --reason/, 'CLI 应要求失败或阻塞回执提供原因');
    const skill = liteFs.readFileSync(path.join(f_ROOT, 'skills', 'atb-req', 'SKILL.md'), 'utf8');
    assert.doesNotMatch(skill, /run receipt <RUN-ID> --result reported\|blocked\|failed/, '速查不能将三种结果合为可选参数样式');
    assert.match(skill, /run receipt <RUN-ID> --result reported --report-ref/, 'reported 应写明必填报告引用');
    assert.match(skill, /blocked\/failed 必带 --reason/, 'blocked 和 failed 应写明必填原因');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});
