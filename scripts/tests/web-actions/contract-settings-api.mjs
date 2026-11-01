import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;

/**
 * 场景：任务设置读写（API 口径：GET/POST /api/tasks/settings；agents/models 键保留但忽略）。
 * 输入：GET 默认设置 → POST { refine: { autoPlanAfterDone: true }, agents/models 干扰字段 } → 再 GET ×2。
 * 预期：
 *   - 默认设置：version 1、refine.autoPlanAfterDone false、agents 双任务类各含 zcode/codex、
 *     models 各 Agent 缺省 source=follow 且 model 为空
 *   - POST 返回 ok 且 refine 开关生效；agents/models 干扰字段被忽略不落盘（再读仍为默认）
 *   - 开关持久化到 runtime/tasks/settings.body，重复读取一致；全程无 git 留痕提交
 * 单号：REQ-20261007-001
 */
async function taskSettingsRoundtrip() {
  const environment = await bootBoardActionEnvironment();
  const { fetchCliCommands, fetchDispatchSettings, fetchLayoutState, fetchTaskSettings, saveDispatchSettings, saveTaskSettings } = environment.exports.settings;
  const components = createComponents();
  try {
    assert.equal(environment.git.log().length, 0, '基线：空看板无留痕提交');

    const before = await environment.exports.settings.fetchTaskSettings(components);
    assert.equal(before.status, 200, '默认任务设置读取应成功');
    assert.equal(before.body.settings.version, 1, '默认设置应带版本号');
    assert.equal(before.body.settings.refine.autoPlanAfterDone, false, '完善完成后自动转入计划应默认关闭');
    for (const kind of ['refine', 'develop']) {
      assert.ok(
        Array.isArray(before.body.settings.agents[kind])
        && before.body.settings.agents[kind].includes('zcode')
        && before.body.settings.agents[kind].includes('codex'),
        `默认 agents.${kind} 应同时包含 zcode 与 codex`,
      );
      for (const agent of ['zcode', 'codex']) {
        assert.equal(before.body.settings.models[kind][agent].source, 'follow', `models.${kind}.${agent} 缺省应沿用本机配置`);
        assert.equal(before.body.settings.models[kind][agent].model, '', `models.${kind}.${agent} 缺省模型应为空`);
      }
    }

    const saved = await environment.exports.settings.saveTaskSettings(components, {
      refine: { autoPlanAfterDone: true },
      agents: { refine: [], develop: [] },
      models: { refine: { zcode: { source: 'manual', model: '干扰模型' } } },
    });
    assert.equal(saved.status, 200, '保存任务设置应返回 200');
    assert.equal(saved.body.ok, true, '保存成功应带 ok 标记');
    assert.equal(saved.body.settings.refine.autoPlanAfterDone, true, '保存后开关应生效');
    assert.ok(saved.body.settings.agents.refine.length > 0, 'agents 干扰字段应被忽略，保存结果保持默认');

    for (let i = 0; i < 2; i++) {
      const again = await environment.exports.settings.fetchTaskSettings(components);
      assert.equal(again.status, 200, '保存后设置读取应成功');
      assert.equal(again.body.settings.refine.autoPlanAfterDone, true, '开关应持久化（重复读取一致）');
      assert.ok(again.body.settings.agents.develop.includes('codex'), '被忽略的 agents 字段不得影响默认值');
    }
    assert.equal(
      environment.fs.exists(`${boardRootOf()}/runtime/tasks/settings.json`), true,
      '任务设置应持久化到 runtime/tasks/settings.json',
    );
    assert.equal(environment.git.log().length, 0, '设置读写不应产生留痕提交');
    console.log('✓ 任务设置：默认值正确，refine 开关持久化，agents/models 干扰字段被忽略');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：派发设置读写与校验（API 口径：GET/POST /api/dispatch/settings；敏感字段与越界值拒绝）。
 * 输入：GET 默认设置 → POST { codex: { enabled: true, timeoutMin: 30 } } → 再 GET；
 *   再分别 POST 携带 apiKey、timeoutMin 越界的设置。
 * 预期：
 *   - 默认：codex.enabled false、timeoutMin 60、retries 2、cliPath null；detectedCli 为 null
 *     （Mock 世界 PATH 无 codex）、atbCli 为非空字符串
 *   - 保存后 enabled/timeoutMin 生效且持久化，未提及的 retries 保持默认，counters 结构补齐
 *   - 携带 apiKey 返回 400「不接受敏感字段」；timeoutMin=999 越界返回 400；拒绝后配置保持原样
 * 单号：REQ-20261007-001
 */
async function dispatchSettingsRoundtrip() {
  const environment = await bootBoardActionEnvironment();
  const { fetchCliCommands, fetchDispatchSettings, fetchLayoutState, fetchTaskSettings, saveDispatchSettings, saveTaskSettings } = environment.exports.settings;
  const components = createComponents();
  try {
    const before = await environment.exports.settings.fetchDispatchSettings(components);
    assert.equal(before.status, 200, '默认派发设置读取应成功');
    assert.equal(before.body.settings.codex.enabled, false, '自动派发应默认关闭');
    assert.equal(before.body.settings.codex.timeoutMin, 60, '单项时限缺省 60 分钟');
    assert.equal(before.body.settings.codex.retries, 2, '网络重试缺省 2 次');
    assert.equal(before.body.settings.codex.cliPath, null, '缺省未探测到 CLI');
    assert.equal(before.body.detectedCli, null, 'Mock 世界 PATH 无 codex，探测结果应为 null');
    assert.equal(typeof before.body.atbCli, 'string', 'atbCli 应为非空字符串路径');

    const saved = await environment.exports.settings.saveDispatchSettings(components, {
      codex: { enabled: true, timeoutMin: 30 },
    });
    assert.equal(saved.status, 200, '保存派发设置应返回 200');
    assert.equal(saved.body.settings.codex.enabled, true, '保存后开关应生效');
    assert.equal(saved.body.settings.codex.timeoutMin, 30, '保存后时限应生效');
    assert.equal(saved.body.settings.codex.retries, 2, '未提及字段应保持默认');
    assert.deepEqual(saved.body.settings.counters, { batch: 0, run: 0 }, '共用计数器结构应补齐');

    const again = await environment.exports.settings.fetchDispatchSettings(components);
    assert.equal(again.body.settings.codex.enabled, true, '保存应持久化（重读一致）');

    const secret = await environment.exports.settings.saveDispatchSettings(components, {
      codex: { apiKey: 'sk-test' },
    });
    assert.equal(secret.status, 400, '携带敏感字段应被拒绝');
    assert.match(String(secret.body.error), /敏感字段/, '错误信息应说明不接受敏感字段');

    const outOfRange = await environment.exports.settings.saveDispatchSettings(components, {
      codex: { timeoutMin: 999 },
    });
    assert.equal(outOfRange.status, 400, '越界时限应被拒绝');
    assert.match(String(outOfRange.body.error), /timeoutMin/, '错误信息应含越界字段名');

    const after = await environment.exports.settings.fetchDispatchSettings(components);
    assert.equal(after.body.settings.codex.timeoutMin, 30, '被拒请求不得改写已保存配置');
    assert.equal(after.body.settings.codex.apiKey, undefined, '敏感字段不得落盘');
    console.log('✓ 派发设置：默认值与探测空态正确，保存持久化，敏感与越界请求被拒');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：终端命令清单（API 口径：GET /api/cli/commands，静态注册表只读）。
 * 输入：GET /api/cli/commands。
 * 预期：
 *   - 返回 200；groups 为非空数组，每组含 id/label/commands，命令项含 name/desc
 *   - excluded 为数组且含 oncall、disc、growth（agentOnly 分组前缀）
 *   - 只读：无写副作用，无留痕提交
 * 单号：REQ-20261007-001
 */
async function cliCommandsStatic() {
  const environment = await bootBoardActionEnvironment();
  const { fetchCliCommands, fetchDispatchSettings, fetchLayoutState, fetchTaskSettings, saveDispatchSettings, saveTaskSettings } = environment.exports.settings;
  const components = createComponents();
  try {
    const result = await environment.exports.settings.fetchCliCommands(components);
    assert.equal(result.status, 200, '命令清单读取应成功');
    assert.ok(Array.isArray(result.body.groups) && result.body.groups.length > 0, '可见分组应为非空数组');
    for (const group of result.body.groups) {
      assert.equal(typeof group.id, 'string', '每组应有 id');
      assert.equal(typeof group.label, 'string', '每组应有 label');
      assert.ok(Array.isArray(group.commands) && group.commands.length > 0, `分组 ${group.id} 应有命令`);
      for (const command of group.commands) {
        assert.equal(typeof command.name, 'string', '命令应有名称');
        assert.equal(typeof command.desc, 'string', '命令应有说明');
      }
    }
    assert.ok(Array.isArray(result.body.excluded), 'excluded 应为数组');
    for (const prefix of ['oncall', 'disc', 'growth']) {
      assert.ok(result.body.excluded.includes(prefix), `agentOnly 前缀应包含 ${prefix}`);
    }
    assert.equal(environment.git.log().length, 0, '读取命令清单不应产生留痕提交');
    console.log('✓ 终端命令清单：分组与排除前缀结构正确，纯只读');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：看板布局探测（API 口径：POST /api/layout/state；绝对路径校验）。
 * 输入：分别以项目根（新布局）、相对路径、不存在的目录、空 path 各 POST 一次。
 * 预期：
 *   - 项目根返回 200：ok true、root 回显绝对路径、legacy false、modern true、hint 说明已是新布局
 *   - 相对路径 400「必须是项目根的绝对路径」；不存在目录 400「项目目录不存在」；空 path 400
 *   - 探测为只读，无留痕提交
 * 单号：REQ-20261007-001
 */
async function layoutStateProbe() {
  const environment = await bootBoardActionEnvironment();
  const { fetchCliCommands, fetchDispatchSettings, fetchLayoutState, fetchTaskSettings, saveDispatchSettings, saveTaskSettings } = environment.exports.settings;
  const components = createComponents();
  try {
    const modern = await environment.exports.settings.fetchLayoutState(components, { path: PROJECT_ROOT });
    assert.equal(modern.status, 200, '新布局探测应返回 200');
    assert.equal(modern.body.ok, true, '探测成功应带 ok 标记');
    assert.equal(modern.body.root, PROJECT_ROOT, 'root 应回显解析后的项目根');
    assert.equal(modern.body.legacy, false, '新布局项目不应判为旧布局');
    assert.equal(modern.body.modern, true, '项目根应判为新布局');
    assert.match(String(modern.body.hint), /已是新布局/, 'hint 应说明已是新布局');

    const relative = await environment.exports.settings.fetchLayoutState(components, { path: 'mock/relative' });
    assert.equal(relative.status, 400, '相对路径应被拒绝');
    assert.match(String(relative.body.error), /绝对路径/, '错误信息应说明需要绝对路径');

    const missing = await environment.exports.settings.fetchLayoutState(components, { path: '/mock/nowhere' });
    assert.equal(missing.status, 400, '不存在的目录应被拒绝');
    assert.match(String(missing.body.error), /项目目录不存在/, '错误信息应说明目录不存在');

    const empty = await environment.exports.settings.fetchLayoutState(components, {});
    assert.equal(empty.status, 400, '空 path 应被拒绝');
    assert.match(String(empty.body.error), /绝对路径/, '空 path 错误信息应说明需要绝对路径');

    assert.equal(environment.git.log().length, 0, '布局探测不应产生留痕提交');
    console.log('✓ 布局探测：新布局识别正确，非法路径均被拒 400');
  } finally {
    await environment.dispose();
  }
}

await runCases([taskSettingsRoundtrip, dispatchSettingsRoundtrip, cliCommandsStatic, layoutStateProbe]);
