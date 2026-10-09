import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const NOW = '2026-10-08T04:00:00.000Z';
const DONE_ID = 'REQ-20261008-001';
const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;
const BAD_HASH = 'deadbeef'.repeat(5); // 40 位假哈希（不在沙盒历史内）

// 已完成（done）条目播种：POST /api/build/version 仅收 done 条目；其提交由测试创建后经
// HTTP 传入（创建提交真实哈希在 boot 时未知，无法由 seed 预置）。
function seedDoneItem(filesystem, { id, title }) {
  const itemDir = `${boardRootOf()}/data/requirements/${id}`;
  filesystem.mkdirSync(itemDir, { recursive: true });
  filesystem.writeFileSync(`${itemDir}/README.md`, `# ${id} ${title}\n`);
  filesystem.writeFileSync(`${boardRootOf()}/runtime/status/${id}.json`, JSON.stringify({
    id, type: 'requirement', title, status: 'done',
    parent: null, owner: null, createdAt: NOW, updatedAt: NOW,
    agentCompletedAt: NOW, lastReport: null,
    history: [
      { at: NOW, from: null, to: 'submitted', by: 'board' },
      { at: NOW, from: 'submitted', to: 'accepted', by: 'board', note: '' },
      { at: NOW, from: 'accepted', to: 'planned', by: 'board', note: '人工置为已计划' },
      { at: NOW, from: 'planned', to: 'in-progress', by: 'codex', note: '认领（codex）' },
      { at: NOW, from: 'in-progress', to: 'done', by: 'board', note: '人工确认完成' },
    ],
  }, null, 2));
}

/**
 * 场景：产品发布冻结链路（API 口径：POST /api/product-release/from-build 的远端探测与真实历史校验）。
 * 输入：init-dev 建分支 → /api/new 创建条目产生真实提交 H → 铺 done 条目 → 分别以
 *   「假哈希」与「真实 H」建两个 draft 版本计划 → 各自 from-build。
 * 预期：
 *   - 假哈希 BLD：400「计划条目不在 main 历史内」——merge-base 祖先校验真实执行
 *     （若上游远端探测失败，错误会是「未配置远端」而非此信息）
 *   - 真实 H BLD：400「仅已合并（merged）的版本计划可创建发布」——远端解析、main/dev
 *     分支头解析、祖先校验全部通过，仅卡 merged 门槛（merge 域深水区不在本轮）
 *   - 未知 bldId 400「找不到版本计划」；PREL 未知运行 404「找不到产品发布运行」
 * 单号：REQ-20261007-001
 */
async function prelFromBuildFreezeChain() {
  const environment = await bootBoardActionEnvironment({ seed: (fs) => {
    seedDoneItem(fs, { id: DONE_ID, title: '已完成条目（版本计划候选）' });
    // 计数器预推进：/api/new 让号到 REQ-20261008-002，避免与 seeded done 条目撞号
    fs.writeFileSync(`${boardRootOf()}/runtime/config.json`, JSON.stringify({
      version: 1, date: '20261008', counters: { requirement: 1, bug: 0 },
    }));
  } });
  const { createBuildVersion, deleteBuildVersion, fetchProductReleasePlan, fetchProductReleaseRun, fetchReleaseState, freezeFromBuild } = environment.exports.release;
  const { initDevBoard } = environment.exports.git;
  const { createItem } = environment.exports.items;
  const components = createComponents();
  try {
    const state = await environment.exports.release.fetchReleaseState(components);
    assert.deepEqual(state.body.env.git.remotes, ['origin'], '基线：远端探测应解析到 origin');

    const devReady = await environment.exports.git.initDevBoard(components);
    assert.equal(devReady.status, 200, '基线：dev 分支应就绪');
    const created = await environment.exports.items.createItem(components, {
      type: 'req', title: '版本计划关联条目', description: '产生真实提交供冻结校验', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');
    const hash = environment.git.log()[0].hash;
    const mainRebuilt = await environment.exports.git.initDevBoard(components);
    assert.equal(mainRebuilt.status, 200, '基线：幂等 init-dev 应补建 main');

    const unknownBld = await environment.exports.release.freezeFromBuild(components, {
      bldId: 'BLD-20261008-999', version: '1.0.0',
    });
    assert.equal(unknownBld.status, 400, '未知版本计划应被拒绝');
    assert.match(String(unknownBld.body.error), /找不到版本计划/, '错误信息应说明版本计划不存在');

    const badHashVersion = await environment.exports.release.createBuildVersion(components, {
      name: '假哈希版本', items: [{ itemId: DONE_ID, commits: [BAD_HASH] }],
    });
    if (badHashVersion.status !== 201) {
      console.error('调试 badHashVersion：', JSON.stringify(badHashVersion.body));
    }
    assert.equal(badHashVersion.status, 201, '假哈希版本计划应可创建（格式合法的 40 位哈希）');

    const freezeBad = await environment.exports.release.freezeFromBuild(components, {
      bldId: badHashVersion.body.version.id, version: '1.0.0',
    });
    assert.equal(freezeBad.status, 400, '假哈希条目冻结应被拒绝');
    assert.match(
      String(freezeBad.body.error),
      /不在 main 历史内.*REQ-20261008-001/s,
      '祖先校验应真实执行并点名缺失条目（远端探测在其之前已通过）',
    );

    // 释放条目占用：删除假哈希版本，让真实哈希版本可创建
    const removedBld = await environment.exports.release.deleteBuildVersion(components, {
      id: badHashVersion.body.version.id,
    });
    assert.equal(removedBld.status, 200, '删除 draft 版本应返回 200');

    const goodVersion = await environment.exports.release.createBuildVersion(components, {
      name: '真实哈希版本', items: [{ itemId: DONE_ID, commits: [hash] }],
    });
    assert.equal(goodVersion.status, 201, '真实哈希版本计划应可创建');
    assert.equal(goodVersion.body.version.status, 'draft', '新建版本应为 draft');

    const freezeGood = await environment.exports.release.freezeFromBuild(components, {
      bldId: goodVersion.body.version.id, version: '1.0.0',
    });
    assert.equal(freezeGood.status, 400, 'draft 版本冻结应被 merged 门槛拒绝');
    assert.match(
      String(freezeGood.body.error),
      /仅已合并（merged）的版本计划可创建发布/,
      '错误应来自 merged 门槛（证明远端解析、main/dev 分支头与祖先校验已全部通过）',
    );

    assert.equal(readRequirements(environment).length, 2, '冻结链路不应改写条目');
    console.log('✓ 产品发布冻结链路：远端探测、main/dev 解析、祖先校验、merged 门槛逐层生效');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：PREL 运行守卫（API 口径：未知运行 404、未知版本计划 400）。
 * 输入：未知 PREL 运行编号 GET 详情与 plan；未知 bldId 的 from-build。
 * 预期：
 *   - GET /api/product-release/run/PREL-20261008-999 与 /plan 均 404「找不到产品发布运行」
 *   - 只读守卫请求无副作用
 * 单号：REQ-20261007-001
 */
async function prelRunGuards() {
  const environment = await bootBoardActionEnvironment({ seed: (fs) => seedDoneItem(fs, { id: DONE_ID, title: '已完成条目' }) });
  const { createBuildVersion, deleteBuildVersion, fetchProductReleasePlan, fetchProductReleaseRun, fetchReleaseState, freezeFromBuild } = environment.exports.release;
  const { initDevBoard } = environment.exports.git;
  const { createItem } = environment.exports.items;
  const components = createComponents();
  try {
    const detail = await environment.exports.release.fetchProductReleaseRun(components, 'PREL-20261008-999');
    assert.equal(detail.status, 404, '未知 PREL 运行详情应 404');
    assert.match(String(detail.body.error), /找不到产品发布运行/, '错误信息应说明运行不存在');

    const plan = await environment.exports.release.fetchProductReleasePlan(components, 'PREL-20261008-999');
    assert.equal(plan.status, 404, '未知 PREL 运行计划应 404');

    const unknownBld = await environment.exports.release.freezeFromBuild(components, {
      bldId: 'BLD-20261008-999', version: '1.0.0',
    });
    assert.equal(unknownBld.status, 400, '未知版本计划冻结应 400');

    assert.equal(environment.git.log().length, 0, '守卫请求不应产生留痕提交');
    console.log('✓ PREL 运行守卫：未知运行 404、未知版本计划 400，纯只读');
  } finally {
    await environment.dispose();
  }
}

await runCases([prelFromBuildFreezeChain, prelRunGuards]);
