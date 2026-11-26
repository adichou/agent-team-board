// 经真实 atb pack 验证分发给 Agent 的 ESLint 指引；源码只读，产物在内存卷生成。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_createMockAgent, i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';

async function f_packSkills(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  });
  const output = '/mock/eslint-skill-distribution';
  const existed = liteFs.existsSync(output);
  const result = await i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT }).run(['pack', output]);
  return { output, existed, result };
}

/**
 * 场景：Agent 从真实 pack 分发产物读取分析技能的 ESLint 环境指引。
 * 输入：【文件】当前插件技能与空内存输出目录；【命令】atb pack /mock/eslint-skill-distribution。
 * 预期：产物说明官方 RuleTester、Linter.verify 和项目配置工厂，保留真实 lint 结果要求，移除异步命令要求。
 * 单号：REQ-20261116-002
 */
test('SC-SKILL-04-01 分析技能的边界表不再指导用异步命令执行 ESLint', async function testRefineSkillUsesOfficialEslintApi(t) {
  // 输入：真实 CLI 完整生成分发包，随后只读产物。
  const { output, existed, result } = await f_packSkills(t);
  // 预期 1：包由本次命令生成，读取不会再生成或修改文件。
  assert.equal(existed, false, '打包前输出目录应不存在');
  assert.equal(result.code, 0, `真实打包应成功：${result.err}`);
  const target = `${output}/skills/litenvi-refine/references/node.md`;
  const text = liteFs.readFileSync(target, 'utf8');
  assert.equal(liteFs.readFileSync(target, 'utf8'), text, '两次读取的分析技能应相同');
  // 预期 2：检查实际交付指引，不能把退役命令留给 Agent。
  assert.doesNotMatch(text, /ESLint 用异步命令入口执行真实引擎/, '分析技能分发产物应移除退役的 ESLint 异步命令指引');
  assert.match(text, /RuleTester/, '分析技能应说明规则测试使用官方 RuleTester');
  assert.match(text, /Linter\.verify/, '分析技能应说明配置与源码检查使用官方 Linter.verify');
  assert.match(text, /配置工厂|createConfig/, '分析技能应说明检查使用项目配置工厂产出的配置');
  assert.match(text, /不能伪造 lint 成功/, '分析技能应保留 lint 结果必须来自真实检查的要求');
});

/**
 * 场景：Agent 从真实 pack 分发产物读取开发技能的 ESLint 执行指引。
 * 输入：【文件】当前插件技能与空内存输出目录；【命令】atb pack /mock/eslint-skill-distribution。
 * 预期：开发指引采用官方 API 和项目配置工厂，撤去异步命令要求，并保留不得伪造结果的约束。
 * 单号：REQ-20261116-002
 */
test('SC-SKILL-04-02 开发技能的 Node 节不再要求 ESLint 使用异步命令', async function testDevSkillUsesOfficialEslintApi(t) {
  // 输入：逐例复位环境，经真实 CLI 重新生成产物。
  const { output, existed, result } = await f_packSkills(t);
  // 预期 1：隔离输出由真实打包生成，重复读取不改变内容。
  assert.equal(existed, false, '第二例打包前输出目录也应不存在');
  assert.equal(result.code, 0, `真实打包应成功：${result.err}`);
  const target = `${output}/skills/litenvi-dev/SKILL.md`;
  const text = liteFs.readFileSync(target, 'utf8');
  assert.equal(liteFs.readFileSync(target, 'utf8'), text, '两次读取的开发技能应相同');
  // 预期 2：交付指引应能在已退役 ESLint 命令的环境中执行。
  assert.doesNotMatch(text, /ESLint[^\n]*要求异步加载时使用异步命令/, '开发技能分发产物应撤去 ESLint 异步命令要求');
  assert.match(text, /RuleTester/, '开发技能应采用官方 RuleTester 规则测试入口');
  assert.match(text, /Linter\.verify/, '开发技能应采用官方 Linter.verify 检查入口');
  assert.match(text, /配置工厂|createConfig/, '开发技能应说明检查使用项目配置工厂产出的配置');
  assert.match(text, /不能伪造结果或退出码/, '开发技能应保留不能伪造结果或退出码的约束');
});
