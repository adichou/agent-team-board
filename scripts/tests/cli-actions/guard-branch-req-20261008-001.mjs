// REQ-20261008-001 分支豁免矩阵（原 req-20261008-001.test.mjs B01–B20 的 litenvi-node
// 迁移版）：dev / main 无锁拒绝、有效锁放行、特性分支（codex/x、main-refactor、develop
// 等精确名）无锁豁免、非 Git / detached HEAD / HEAD 损坏与缺失 fail-closed、分支取自写
// 目标实际工作区（worktree gitdir 文件、软链、新建路径祖先回溯、嵌套仓库多目标逐一判定）、
// runtime/status 与提交门禁不因分支豁免放宽。生产中每次工具调用是新守卫进程（分支缓存
// 不跨调用）；VM 内以独立内核实例对应每次调用。用法：经 action.test.mjs 聚合执行。
import assert from 'node:assert/strict';
import { assertAllow, assertDeny, guardFixture, seedGitWorkspace, PLUGIN_ROOT, runCases } from './utils.mjs';

// 分支场景工厂：repo 为插件工作区（默认 HEAD 形态可覆盖），wt 为独立 worktree（gitdir 文件）。
function branchFixture({ branch = 'dev', detached = false, headContent, withWorktree = false, withNested = false, locks = [], seed } = {}) {
  return guardFixture({
    project: { locks },
    git: [
      { root: PLUGIN_ROOT, branch, detached, headContent },
      ...(withWorktree ? [{ root: '/wt', branch: 'wt-feature', worktreeGitdir: true }] : []),
      ...(withNested ? [{ root: `${PLUGIN_ROOT}/nested`, branch: 'feat-x' }] : []),
    ],
    seed: (fs) => {
      fs.mkdirSync(`${PLUGIN_ROOT}/nested/scripts`, { recursive: true });
      fs.writeFileSync(`${PLUGIN_ROOT}/nested/scripts/app.mjs`, '// nested\n');
      fs.writeFileSync(APP, '// sample\n'); // 软链别名与既有关注用例的目标样本
      if (seed) seed(fs);
    },
  });
}

const APP = `${PLUGIN_ROOT}/scripts/app.mjs`;
const NEW_TEST = `${PLUGIN_ROOT}/scripts/tests/reqirement/view-action.test.mjs`;

await runCases([
  // B01/B02 dev / main 无锁拒绝（既有矩阵不放松）。
  async function b01b02ProtectedBranchesDenied() {
    for (const branch of ['dev', 'main']) {
      const { createCore } = await branchFixture({ branch });
      const core = createCore();
      assertDeny(await core.evaluate('file', { file_path: APP }), /认领|claim|看板/, `dev/main 无锁应拒（${branch}）`);
      assertDeny(await core.evaluate('file', { file_path: NEW_TEST }), /插件源码受保护/, `${branch} 新建测试应拒`);
    }
  },
  // B03 dev 有效锁：file 与 bash 改写均放行。
  async function b03DevWithLockAllowed() {
    const { createCore } = await branchFixture({ branch: 'dev', locks: ['REQ-TEST-B03'] });
    const core = createCore();
    assertAllow(await core.evaluate('file', { file_path: APP }), '有效锁放行 Write');
    assertAllow(await core.evaluate('bash', { command: `echo x > ${PLUGIN_ROOT}/commands/new-b03.md` }), '有效锁放行 Bash');
  },
  // B04–B07 特性分支无锁：既有源码、新建测试、受保护路径族、sed/重定向/cp/mv/tee/printf 均放行。
  async function b04b07FeatureBranchWritesAllowed() {
    const { createCore } = await branchFixture({ branch: 'codex/tdd-mock' });
    const core = createCore();
    for (const file_path of [APP, NEW_TEST, `${PLUGIN_ROOT}/skills/agent-team-board/SKILL.md`, `${PLUGIN_ROOT}/hooks/hooks.json`, `${PLUGIN_ROOT}/.zcode-plugin/plugin.json`]) {
      assertAllow(await core.evaluate('file', { file_path }), `特性分支应放行（${file_path}）`);
    }
    for (const command of [
      `sed -i '' 's/a/b/' ${APP}`,
      `echo x > ${PLUGIN_ROOT}/scripts/b07.tmp`,
      `cp /tmp/atb-b07src ${PLUGIN_ROOT}/scripts/b07b.tmp`,
      `mv /tmp/atb-b07src ${PLUGIN_ROOT}/scripts/b07c.tmp`,
      `tee ${PLUGIN_ROOT}/scripts/b07d.tmp < /dev/null`,
      `printf hi >> ${PLUGIN_ROOT}/scripts/b07e.tmp`,
      `echo x > ${PLUGIN_ROOT}/commands/new-cmd.md`,
    ]) {
      assertAllow(await core.evaluate('bash', { command }), `特性分支改写应放行（${command}）`);
    }
  },
  // B08 dev 无锁：相同改写形态仍拒绝。
  async function b08DevSameFormsDenied() {
    const { createCore } = await branchFixture({ branch: 'dev' });
    const core = createCore();
    for (const command of [
      `sed -i '' 's/a/b/' ${APP}`,
      `echo x > ${PLUGIN_ROOT}/scripts/b07.tmp`,
      `cp /tmp/atb-b07src ${PLUGIN_ROOT}/scripts/b07b.tmp`,
      `mv /tmp/atb-b07src ${PLUGIN_ROOT}/scripts/b07c.tmp`,
      `tee ${PLUGIN_ROOT}/scripts/b07d.tmp < /dev/null`,
      `printf hi >> ${PLUGIN_ROOT}/scripts/b07e.tmp`,
    ]) {
      assertDeny(await core.evaluate('bash', { command }), /源码受看板流程保护|禁止无认领锁/, `dev 应拒绝（${command}）`);
    }
  },
  // B09 分支取自写目标工作区：cwd 在另一特性仓库，目标 dev 仍拒。
  async function b09BranchFromTargetWorkspaceNotCwd() {
    const { createCore } = await branchFixture({
      branch: 'dev',
      git: [{ root: PLUGIN_ROOT, branch: 'dev' }, { root: '/other', branch: 'other-feature' }],
    });
    const core = createCore({ cwd: '/other' });
    assertDeny(await core.evaluate('file', { file_path: APP }), /插件源码受保护/, '目标工作区 dev 决定判定，不借用 cwd 分支');
  },
  // B10 独立 worktree（.git 文件重定向 gitdir）：目标 worktree 特性分支豁免，cwd 在 dev 主仓。
  async function b10WorktreeFeatureBranchExempt() {
    const { createCore } = await branchFixture({ branch: 'dev', withWorktree: true });
    const core = createCore({ cwd: PLUGIN_ROOT });
    const guardAtWt = createCore({ cwd: PLUGIN_ROOT });
    assertAllow(await guardAtWt.evaluate('file', { file_path: '/wt/scripts/app.mjs' }), 'worktree 特性分支写目标豁免');
    assertAllow(await guardAtWt.evaluate('bash', { command: 'echo x > /wt/scripts/new-wt.tmp' }), 'worktree 新建文件豁免');
    assert.ok(guardAtWt, '实例就绪');
  },
  // B11 软链：指向 dev 源码无锁拒绝，指向特性分支源码豁免。
  async function b11SymlinkResolvesToWorkspaceBranch() {
    const devEnv = await branchFixture({ branch: 'dev', seed: (fs) => fs.symlinkSync(APP, '/alias-app.mjs', 'file') });
    assertDeny(await devEnv.createCore().evaluate('file', { file_path: '/alias-app.mjs' }), /插件源码受保护/);
    assertDeny(await devEnv.createCore().evaluate('bash', { command: 'echo x > /alias-app.mjs' }), /源码受看板流程保护/);
    const featEnv = await branchFixture({ branch: 'codex/tdd-mock', seed: (fs) => fs.symlinkSync(APP, '/alias-app.mjs', 'file') });
    assertAllow(await featEnv.createCore().evaluate('file', { file_path: '/alias-app.mjs' }), '软链指向特性分支源码豁免');
  },
  // B12 新建多层目录：经最近存在祖先定位工作区分支。
  async function b12DeepNewPathAncestorBranch() {
    const deepTarget = `${PLUGIN_ROOT}/scripts/new-dir/deep/x.tmp`;
    const dev = await branchFixture({ branch: 'dev' });
    assertDeny(await dev.createCore().evaluate('file', { file_path: deepTarget }), /插件源码受保护/, 'dev 新建多层路径拒');
    const feat = await branchFixture({ branch: 'codex/tdd-mock' });
    assertAllow(await feat.createCore().evaluate('file', { file_path: deepTarget }), '特性分支新建多层路径豁免');
  },
  // B13 多写目标逐一判定：嵌套特性仓库与外层 dev 并存，受保护目标拦、全豁免放行。
  async function b13MultiTargetPerTargetJudgement() {
    const { createCore } = await branchFixture({ branch: 'dev', withNested: true });
    const core = createCore();
    const nestedSrc = `${PLUGIN_ROOT}/nested/scripts/app.mjs`;
    assertDeny(await core.evaluate('bash', { command: `cp ${nestedSrc} ${PLUGIN_ROOT}/scripts/out.tmp` }), null, 'cp 写目标在外层 dev 应拒');
    assertDeny(await core.evaluate('bash', { command: `mv ${PLUGIN_ROOT}/scripts/src.tmp ${nestedSrc.replace('app.mjs', 'dst.tmp')}` }), null, 'mv 源在外层 dev（移出即改写）应拒');
    assertAllow(await core.evaluate('bash', { command: `cp /tmp/atb-b13 ${nestedSrc.replace('app.mjs', 'dst.tmp')}` }), '唯一写目标在嵌套特性仓库放行');
    assertAllow(await core.evaluate('bash', { command: `mv ${nestedSrc} ${nestedSrc.replace('app.mjs', 'renamed.mjs')}` }), '全部写目标在嵌套特性仓库放行');
  },
  // B14 非 Git / detached HEAD / HEAD 损坏 / HEAD 缺失 fail-closed。
  async function b14FailClosedForms() {
    const nonGit = await guardFixture({
      seed: (fs) => {
        fs.mkdirSync('/nongit/scripts', { recursive: true });
        fs.writeFileSync('/nongit/scripts/app.mjs', '// sample\n');
      },
    });
    assertDeny(await nonGit.createCore({ pluginRoot: '/nongit' }).evaluate('file', { file_path: '/nongit/scripts/app.mjs' }), /插件源码受保护/, '非 Git 不豁免');
    const detached = await branchFixture({ branch: 'codex/tdd-mock', detached: true });
    assertDeny(await detached.createCore().evaluate('file', { file_path: APP }), /插件源码受保护/, 'detached HEAD 不豁免');
    const broken = await branchFixture({ branch: 'codex/tdd-mock', headContent: 'garbage-no-ref\n' });
    assertDeny(await broken.createCore().evaluate('file', { file_path: APP }), /插件源码受保护/, 'HEAD 损坏不豁免');
    const missing = await guardFixture({
      git: [],
      seed: (fs) => {
        fs.mkdirSync(`${PLUGIN_ROOT}/.git`, { recursive: true });
        fs.writeFileSync(APP, '// sample\n');
      },
    });
    assertDeny(await missing.createCore().evaluate('file', { file_path: APP }), /插件源码受保护/, 'HEAD 缺失不豁免');
  },
  // B15 精确分支名：codex/dev-tool、main-refactor、develop 均按其他分支豁免。
  async function b15ExactBranchNames() {
    for (const branch of ['codex/dev-tool', 'main-refactor', 'develop']) {
      const { createCore } = await branchFixture({ branch });
      assertAllow(await createCore().evaluate('file', { file_path: APP }), `分支 ${branch} 应豁免`);
    }
  },
  // B16 实例间无分支缓存共享：同工作区两个内核实例判定一致（生产每次调用新进程）。
  async function b16NoCrossInstanceBranchCache() {
    const feat = await branchFixture({ branch: 'codex/tdd-mock' });
    assertAllow(await feat.createCore().evaluate('file', { file_path: `${PLUGIN_ROOT}/scripts/b16.tmp` }), '特性分支实例一放行');
    assertAllow(await feat.createCore().evaluate('file', { file_path: `${PLUGIN_ROOT}/scripts/b16.tmp` }), '同分支新实例一致放行');
    const dev = await branchFixture({ branch: 'dev' });
    assertDeny(await dev.createCore().evaluate('file', { file_path: `${PLUGIN_ROOT}/scripts/b16.tmp` }), /插件源码受保护/, '独立 dev 环境实例拒绝');
  },
  // B17 runtime/status 直写与人工状态操作不因分支豁免放宽。
  async function b17StatusAndHumanStateNotRelaxed() {
    const { createCore } = await branchFixture({
      branch: 'codex/tdd-mock',
      project: { status: { 'REQ-20261008-001.json': '{"status":"submitted"}' } },
    });
    const core = createCore();
    const statusTarget = `${PLUGIN_ROOT}/agent-team-board/runtime/status/REQ-20261008-001.json`;
    assertDeny(await core.evaluate('file', { file_path: statusTarget }), /禁止直写|runtime\/status/, '特性分支直写 status 应拒');
    assertDeny(await core.evaluate('bash', { command: `echo '{"x":1}' > ${statusTarget}` }), /条目状态文件/, '特性分支 Bash 改写 status 应拒');
    assertDeny(await core.evaluate('bash', { command: 'atb status REQ-20261008-001 accepted' }), /人工/, '人工专属状态操作应拒');
  },
  // B18 提交门禁不因分支豁免放宽。
  async function b18CommitGateNotRelaxed() {
    const { createCore } = await branchFixture({ branch: 'codex/tdd-mock' });
    const core = createCore();
    assertDeny(
      await core.evaluate('bash', { command: `git -C ${PLUGIN_ROOT} commit -m "feat: x REQ-20261008-001" scripts/app.mjs` }),
      /流程外 git commit/,
      '特性分支流程外提交仍拒',
    );
  },
  // B19 条目用户文档与发布文档豁免与分支无关，行为一致。
  async function b19DocExemptionsConsistentAcrossBranches() {
    for (const branch of ['dev', 'codex/tdd-mock']) {
      const { createCore } = await branchFixture({
        branch,
        plugin: { docs: { 'README.md': '# 插件\n' }, sources: [] },
        seed: (fs) => fs.mkdirSync(`${PLUGIN_ROOT}/docs`, { recursive: true }),
      });
      const core = createCore();
      for (const file_path of [`${PLUGIN_ROOT}/docs/note.md`, `${PLUGIN_ROOT}/agent-team-board/data/bugs/B-19/README.md`, `${PLUGIN_ROOT}/README.md`]) {
        assertAllow(await core.evaluate('file', { file_path }), `${branch} 豁免文档应放行（${file_path}）`);
      }
    }
  },
  // B20 只读访问不新增限制。
  async function b20ReadonlyAllowed() {
    for (const branch of ['dev', 'codex/tdd-mock']) {
      const { createCore } = await branchFixture({ branch });
      const core = createCore();
      for (const command of [`cat ${APP}`, `grep -rn sample ${PLUGIN_ROOT}/scripts`]) {
        assertAllow(await core.evaluate('bash', { command }), `只读命令应放行（${branch}）`);
      }
    }
  },
]);
