import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;

/**
 * 场景：未初始化项目一键初始化（API 口径：POST /api/init 成功路径，变体 fixture 从未初始化世界开始）。
 * 输入：空项目目录环境 → 基线查看板（未初始化）→ POST /api/init { path: 项目根 } → 复核落盘与分支 →
 *   正常创建条目 → 重复 POST /api/init。
 * 预期：
 *   - 基线看板 initialized false；初始化返回 200：dataDir 指向板根、注册表收入项目根
 *   - 落盘：data/runtime 骨架、runtime/config.body 计数器归零、runtime/README.md、根 .gitignore；
 *     工作区经 ensureDevWorkflow 切到 dev（未出生，无提交）
 *   - 初始化后 /api/new 可正常创建（单号从 REQ-20261008-001 起）；重复初始化 400「已初始化」
 * 单号：REQ-20261007-001
 */
async function initUninitializedProject() {
  const environment = await bootBoardActionEnvironment({ uninitializedBoard: true });
  const { createItem, fetchBoardData } = environment.exports.items;
  const { initBoard } = environment.exports.project;
  const { fetchBranchState } = environment.exports.git;
  const components = createComponents();
  try {
    const baseline = await environment.exports.items.fetchBoardData(components);
    assert.equal(baseline.status, 200, '未初始化看板读取应成功');
    assert.equal(baseline.body.initialized, false, '变体世界应从未初始化开始');

    const initialized = await environment.exports.project.initBoard(components, { path: PROJECT_ROOT });
    assert.equal(initialized.status, 200, `初始化应返回 200，实际响应：${JSON.stringify(initialized.body)}`);
    assert.equal(initialized.body.ok, true, '初始化应带 ok 标记');
    assert.equal(initialized.body.dataDir, boardRootOf(), 'dataDir 应指向板根');
    assert.equal(initialized.body.root, PROJECT_ROOT, 'root 应回显项目根');
    assert.ok(initialized.body.projects.includes(PROJECT_ROOT), '注册表应收入该项目');

    assert.equal(environment.fs.exists(`${boardRootOf()}/data/requirements`), true, '需求目录骨架应落盘');
    assert.equal(environment.fs.exists(`${boardRootOf()}/data/bugs`), true, '缺陷目录骨架应落盘');
    assert.equal(environment.fs.exists(`${boardRootOf()}/runtime/status`), true, '状态目录骨架应落盘');
    const config = JSON.parse(environment.fs.readTextFile(`${boardRootOf()}/runtime/config.json`));
    assert.deepEqual(config.counters, { requirement: 0, bug: 0 }, '编号计数器应归零');
    assert.equal(environment.fs.exists(`${boardRootOf()}/runtime/README.md`), true, 'runtime 说明应落盘');
    const gitignore = environment.fs.readTextFile(`${PROJECT_ROOT}/.gitignore`);
    assert.ok(gitignore.includes('agent-team-board/runtime/'), '根 .gitignore 应忽略 runtime');

    const branchState = await environment.exports.git.fetchBranchState(components);
    assert.equal(branchState.body.branch, 'dev', '初始化工作流应把工作区切到 dev');
    assert.equal(branchState.body.devExists, true, 'dev 应视为已就绪（未出生亦算）');

    const created = await environment.exports.items.createItem(components, {
      type: 'req', title: '初始化后首条需求', description: '验证初始化后业务立即可用', attachments: [],
    });
    assert.equal(created.status, 201, '初始化后应可正常创建条目');
    assert.equal(created.body.id, 'REQ-20261008-001', '单号应从确定性起点开始');
    assert.equal(readRequirements(environment).length, 1, '创建应落盘一条需求');

    const duplicate = await environment.exports.project.initBoard(components, { path: PROJECT_ROOT });
    assert.equal(duplicate.status, 400, '重复初始化应被拒绝');
    assert.match(String(duplicate.body.error), /已初始化/, '错误信息应说明已初始化并回显位置');
    console.log('✓ 项目初始化：成功路径完整落盘，工作区切 dev，重复初始化被拒');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：初始化路径守卫（API 口径：POST /api/init 的不存在目录与相对路径拒绝）。
 * 输入：未初始化世界，分别以不存在的目录与相对路径调用。
 * 预期：
 *   - 不存在目录 400「项目目录不存在」；相对路径 400「必须是项目根的绝对路径」
 *   - 守卫请求不产生任何落盘（世界仍为空项目目录）
 * 单号：REQ-20261007-001
 */
async function initPathGuards() {
  const environment = await bootBoardActionEnvironment({ uninitializedBoard: true });
  const { createItem, fetchBoardData } = environment.exports.items;
  const { initBoard } = environment.exports.project;
  const { fetchBranchState } = environment.exports.git;
  const components = createComponents();
  try {
    const missing = await environment.exports.project.initBoard(components, { path: '/mock/nowhere' });
    assert.equal(missing.status, 400, '不存在目录应被拒绝');
    assert.match(String(missing.body.error), /项目目录不存在/, '错误信息应说明目录不存在');

    const relative = await environment.exports.project.initBoard(components, { path: 'mock/relative' });
    assert.equal(relative.status, 400, '相对路径应被拒绝');
    assert.match(String(relative.body.error), /绝对路径/, '错误信息应说明需要绝对路径');

    assert.equal(environment.fs.exists(`${boardRootOf()}/data`), false, '被拒初始化不得落盘看板骨架');
    assert.equal(environment.git.log().length, 0, '被拒初始化不应产生留痕提交');
    console.log('✓ 初始化路径守卫：不存在目录与相对路径均被拒且无落盘');
  } finally {
    await environment.dispose();
  }
}

await runCases([initUninitializedProject, initPathGuards]);
