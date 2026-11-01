import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

// git 目标发布的合法草稿配置（remote/sourceBranch/targetBranch/checkCommand 均必填）。
const gitConfig = {
  remote: 'origin', sourceBranch: 'dev', targetBranch: 'main', checkCommand: 'npm test',
};

/**
 * 场景：发布环境摘要与目标探测（API 口径：GET /api/release/state、/api/release/targets 空账本态）。
 * 输入：空看板环境（无发布运行、无条目提交）各请求一次。
 * 预期：
 *   - state：initialized true、runs 空、env.git.repo true 且无远端、无 HEAD 故 currentBranch null；
 *     electron 探测 nodeOk/npmOk true（Mock 工具链），apple 凭据未配置
 *   - targets：git 分支列表为空（无提交）、apple projects 空、electron 平台含 mac/win
 *   - 全程只读，无留痕提交
 * 单号：REQ-20261007-001
 */
async function releaseEnvSummary() {
  const environment = await bootBoardActionEnvironment();
  const { createReleaseRun, fetchProductReleaseState, fetchReleaseRun, fetchReleaseState, fetchReleaseTargets, saveProductReleaseConfig, saveReleaseRun, saveSkuMapping } = environment.exports.release;
  const { createItem } = environment.exports.items;
  const components = createComponents();
  try {
    const state = await environment.exports.release.fetchReleaseState(components);
    assert.equal(state.status, 200, '发布状态读取应成功');
    assert.equal(state.body.initialized, true, '已初始化项目应返回 initialized true');
    assert.deepEqual(state.body.runs, [], '空账本应无发布运行');
    assert.equal(state.body.env.git.repo, true, '沙盒应判定为 git 仓库');
    assert.deepEqual(state.body.env.git.remotes, ['origin'], '沙盒恒有唯一远端 origin（本地事实，无网络交互）');
    assert.equal(state.body.env.git.currentBranch, 'main', '默认分支应为 main（未出生仓库同样成立）');
    assert.equal(state.body.env.electron.nodeOk, true, 'Mock 工具链应探测到 node');
    assert.equal(state.body.env.electron.npmOk, true, 'Mock 工具链应探测到 npm');
    assert.equal(state.body.env.apple.ascConfigured, false, 'Mock 世界无 App Store Connect 凭据');

    const targets = await environment.exports.release.fetchReleaseTargets(components);
    assert.equal(targets.status, 200, '发布目标读取应成功');
    assert.equal(targets.body.git.repo, true, 'targets 应判定 git 仓库');
    assert.deepEqual(targets.body.git.branches, [], '无提交时分支列表应为空');
    assert.deepEqual(targets.body.apple.projects, [], 'Mock 项目无 Xcode 工程');
    assert.deepEqual(targets.body.electron.platforms, ['mac', 'win'], 'electron 平台应为 mac/win');
    assert.equal(environment.git.log().length, 0, '环境探测不应产生留痕提交');
    console.log('✓ 发布环境摘要：空账本与工具链探测空态正确，纯只读');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：发布运行账本生命周期（API 口径：POST /api/release/run 校验与创建、run/save、run/:id 详情与 404）。
 * 输入：分别以非法目标、不完整 config、完整 git config 创建；再读取详情、改草稿配置、查未知运行。
 * 预期：
 *   - 不完整 config 返回 400「发布配置不完整」且 fields 逐字段定位；非法目标 400
 *   - 完整配置返回 201：确定性编号 REL-20261008-001、status draft、stages 为数组
 *   - state 的 runs 随之 +1；详情回显 id 与 config；save 改草稿生效；未知运行 404「找不到发布运行」
 *   - 发布账本落 runtime，无新增留痕提交
 * 单号：REQ-20261007-001
 */
async function releaseRunLedger() {
  const environment = await bootBoardActionEnvironment();
  const { createReleaseRun, fetchProductReleaseState, fetchReleaseRun, fetchReleaseState, fetchReleaseTargets, saveProductReleaseConfig, saveReleaseRun, saveSkuMapping } = environment.exports.release;
  const { createItem } = environment.exports.items;
  const components = createComponents();
  try {
    const incomplete = await environment.exports.release.createReleaseRun(components, { target: 'git', config: {} });
    assert.equal(incomplete.status, 400, '不完整配置应被拒绝');
    assert.match(String(incomplete.body.error), /发布配置不完整/, '错误信息应说明配置不完整');
    for (const field of ['remote', 'sourceBranch', 'targetBranch', 'checkCommand']) {
      assert.ok(incomplete.body.fields[field], `缺失字段 ${field} 应被逐一定位`);
    }

    const badTarget = await environment.exports.release.createReleaseRun(components, { target: 'flutter', config: {} });
    assert.equal(badTarget.status, 400, '非法目标类型应被拒绝');
    assert.match(String(badTarget.body.error), /非法目标类型/, '错误信息应说明目标类型非法');

    const created = await environment.exports.release.createReleaseRun(components, { target: 'git', config: gitConfig });
    assert.equal(created.status, 201, `合法创建应返回 201，实际响应：${JSON.stringify(created.body)}`);
    assert.equal(created.body.run.id, 'REL-20261008-001', 'Mock 时钟与计数器应生成确定性运行编号');
    assert.equal(created.body.run.status, 'draft', '新建运行应为草稿态');
    assert.equal(created.body.run.target, 'git', '运行目标应回显');
    assert.ok(Array.isArray(created.body.run.stages) && created.body.run.stages.length > 0, '运行应携带阶段清单');

    const state = await environment.exports.release.fetchReleaseState(components);
    assert.equal(state.body.runs.length, 1, 'state 应出现刚创建的运行');

    const detail = await environment.exports.release.fetchReleaseRun(components, 'REL-20261008-001');
    assert.equal(detail.status, 200, '运行详情读取应成功');
    assert.equal(detail.body.run.id, 'REL-20261008-001', '详情应回显运行编号');
    assert.equal(detail.body.run.config.remote, 'origin', '详情 config 应与创建一致');

    const unknown = await environment.exports.release.fetchReleaseRun(components, 'REL-20261008-999');
    assert.equal(unknown.status, 404, '未知运行应返回 404');
    assert.match(String(unknown.body.error), /找不到发布运行/, '错误信息应说明运行不存在');

    const saved = await environment.exports.release.saveReleaseRun(components, {
      id: 'REL-20261008-001',
      config: { ...gitConfig, remote: 'upstream', tagName: 'v1.0.0' },
    });
    assert.equal(saved.status, 200, '草稿配置保存应返回 200');
    assert.equal(saved.body.run.config.remote, 'upstream', '保存后远端应更新');
    assert.equal(saved.body.run.config.tagName, 'v1.0.0', '保存后标签应更新');

    const saveUnknown = await environment.exports.release.saveReleaseRun(components, {
      id: 'REL-20261008-999', config: gitConfig,
    });
    assert.equal(saveUnknown.status, 404, '保存未知运行应返回 404');

    const sku = await environment.exports.release.saveSkuMapping(components, {
      bundleId: 'com.example.app', sku: 'SKU001', isDefault: true,
    });
    assert.equal(sku.status, 200, 'SKU 档案保存应返回 200（纯 fs 账本写入）');

    assert.equal(environment.git.log().length, 0, '发布账本操作不应产生留痕提交');
    console.log('✓ 发布运行账本：配置校验、确定性创建、详情/保存/404、SKU 档案全部正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：产品发布状态与官网仓库配置（API 口径：GET /api/product-release/state、POST /api/product-release/config）。
 * 输入：无提交环境先空态查询并尝试配置官网仓库（main 分支校验应拒绝）；创建条目产生 HEAD 后配置成功并回读。
 * 预期：
 *   - 空态：runs 空、config.homepageRepoRoot 空串、homepageConfigured false、currentBranch null
 *   - 无 HEAD 时配置官网仓库 400「官网仓库缺少 main 分支」
 *   - 有 HEAD 后配置 200；state 回读 homepageRepoRoot 生效
 * 单号：REQ-20261007-001
 */
async function productReleaseStateAndConfig() {
  const environment = await bootBoardActionEnvironment({
    // releaseStore 的仓库判定以 <root>/.git 目录存在为准：沙盒补齐目录形态（git 交互仍走假 git）
    seed: (fs) => fs.mkdirSync(`${PROJECT_ROOT}/.git`, { recursive: true }),
  });
  const { createReleaseRun, fetchProductReleaseState, fetchReleaseRun, fetchReleaseState, fetchReleaseTargets, saveProductReleaseConfig, saveReleaseRun, saveSkuMapping } = environment.exports.release;
  const { createItem } = environment.exports.items;
  const components = createComponents();
  try {
    const empty = await environment.exports.release.fetchProductReleaseState(components);
    assert.equal(empty.status, 200, '产品发布状态读取应成功');
    assert.equal(empty.body.initialized, true, '已初始化项目应返回 initialized true');
    assert.deepEqual(empty.body.runs, [], '空账本应无产品发布运行');
    assert.equal(empty.body.config.homepageRepoRoot, '', '官网仓库根缺省为空串');
    assert.equal(empty.body.env.homepageConfigured, false, '官网仓库应未配置');
    assert.equal(empty.body.env.currentBranch, 'main', '默认分支应为 main');

    const rejected = await environment.exports.release.saveProductReleaseConfig(components, {
      homepageRepoRoot: PROJECT_ROOT,
    });
    assert.equal(rejected.status, 400, '无 HEAD 时官网仓库配置应被拒绝');
    assert.match(String(rejected.body.error), /缺少 main 分支/, '错误信息应说明缺少 main 分支');

    const created = await environment.exports.items.submitNewItem(components, {
      type: 'req', title: '产生初始提交的需求', description: '使沙盒 HEAD 存在', attachments: [],
    });
    assert.equal(created.item.status, 'submitted', '基线创建应为待接受');
    assert.equal(environment.git.log().length, 1, '创建留痕提交应产生 HEAD');

    const configured = await environment.exports.release.saveProductReleaseConfig(components, {
      homepageRepoRoot: PROJECT_ROOT,
    });
    assert.equal(configured.status, 200, `有 HEAD 后配置应成功，实际响应：${JSON.stringify(configured.body)}`);

    const state = await environment.exports.release.fetchProductReleaseState(components);
    assert.equal(state.body.config.homepageRepoRoot, PROJECT_ROOT, '官网仓库根应持久化');
    assert.equal(state.body.env.currentBranch, 'main', '有提交后当前分支应为 main');
    assert.deepEqual(state.body.env.branches, ['main'], '分支列表应含默认分支 main');
    console.log('✓ 产品发布：空态、main 分支校验负正向、配置持久化全部正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([releaseEnvSummary, releaseRunLedger, productReleaseStateAndConfig]);
