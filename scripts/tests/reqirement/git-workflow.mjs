import assert from 'node:assert/strict';
import { bootAtbEnvironment, request, runCases } from './utils.mjs';

/**
 * 场景：dev 分支工作流初始化（API 口径：GET /api/git/branch-state、POST /api/git/init-dev 幂等闭环）。
 * 输入：空仓库基线查状态 → init-dev → 重查 → 创建条目（产生首个提交）→ 再次 init-dev → 终态。
 * 预期：
 *   - 基线：isRepo true、branch main（未出生）、devExists false、mainBranch null
 *   - 首次 init-dev：devCreated/switched true，工作区切到 dev
 *   - 有提交后再次 init-dev 幂等（devCreated/switched false）且补建 main（mainCreated true）
 *   - 终态：branch dev、devExists true、mainBranch main；全程仅创建留痕提交一条
 * 单号：REQ-20261007-001
 */
async function initDevWorkflowLifecycle() {
  const environment = await bootAtbEnvironment();
  try {
    const baseline = await request(environment, 'GET', '/api/git/branch-state');
    assert.equal(baseline.status, 200, '分支状态读取应成功');
    assert.equal(baseline.json.isRepo, true, '沙盒应为 git 仓库');
    assert.equal(baseline.json.branch, 'main', '默认分支应为 main');
    assert.equal(baseline.json.devExists, false, '空仓库 dev 尚未出生');
    assert.equal(baseline.json.mainBranch, null, '无提交时主分支解析为 null');

    const first = await request(environment, 'POST', '/api/git/init-dev', {});
    assert.equal(first.status, 200, `首次 init-dev 应返回 200，实际响应：${JSON.stringify(first.json)}`);
    assert.equal(first.json.ok, true, 'init-dev 应带 ok 标记');
    assert.equal(first.json.devCreated, true, '首次应创建 dev 分支');
    assert.equal(first.json.switched, true, '首次应切换工作区');
    assert.equal(first.json.after.branch, 'dev', '初始化后当前分支应为 dev');
    // 响应不透出 mainCreated：空仓库无补建基点，由后续 branch-state 的 mainBranch 断言兜底

    const afterFirst = await request(environment, 'GET', '/api/git/branch-state');
    assert.equal(afterFirst.json.branch, 'dev', '状态应显示当前分支 dev');
    assert.equal(afterFirst.json.devExists, true, 'dev 应已就绪');

    const created = await request(environment, 'POST', '/api/new', {
      type: 'req', title: '分支工作流验证需求', description: '产生首个提交以支撑 main 补建', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');
    assert.equal(environment.git.log().length, 1, '应只有一条创建留痕提交');

    const second = await request(environment, 'POST', '/api/git/init-dev', {});
    assert.equal(second.status, 200, '重复 init-dev 应幂等返回 200');
    assert.equal(second.json.devCreated, false, 'dev 已存在不应重建');
    assert.equal(second.json.switched, false, '已在 dev 不应重复切换');

    const stateAfterSecond = await request(environment, 'GET', '/api/git/branch-state');
    assert.equal(stateAfterSecond.json.mainBranch, 'main', '有提交后幂等调用应补建 main 分支');

    const finalState = await request(environment, 'GET', '/api/git/branch-state');
    assert.equal(finalState.json.branch, 'dev', '幂等后工作区应保持 dev');
    assert.equal(finalState.json.devExists, true, 'dev 应保持就绪');
    assert.equal(finalState.json.mainBranch, 'main', '补建后主分支应为 main');
    assert.equal(environment.git.log().length, 1, '分支操作不产生新增留痕提交');
    console.log('✓ dev 分支工作流：状态解析、首次创建切换、幂等与 main 补建全部正确');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：条目提交状态索引（API 口径：GET /api/commit/item-status，git log 扫描按主题单号关联）。
 * 输入：创建条目（留痕提交主题含单号）后查询索引；再以未知单号比对。
 * 预期：
 *   - statuses 含该单号：commits 恰一条且短号与创建响应一致；lastCommittedAt 为 Mock 时钟时刻
 *   - 无关单号不出现在索引；查询为只读，无新增留痕提交
 * 单号：REQ-20261007-001
 */
async function itemStatusFromGitLog() {
  const environment = await bootAtbEnvironment();
  try {
    assert.deepEqual(
      Object.keys((await request(environment, 'GET', '/api/commit/item-status')).json.statuses), [],
      '空仓库索引应为空',
    );

    const created = await request(environment, 'POST', '/api/new', {
      type: 'req', title: '提交索引验证需求', description: '留痕提交主题含单号', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');
    const id = created.json.id;

    const result = await request(environment, 'GET', '/api/commit/item-status');
    assert.equal(result.status, 200, '提交状态索引读取应成功');
    const rec = result.json.statuses[id];
    assert.ok(rec, '留痕提交主题含单号应建立索引');
    if (rec.lastCommittedAt !== environment.now) {
      console.error('LAST_AT_DEBUG', JSON.stringify({ lastCommittedAt: rec.lastCommittedAt, now: environment.now, commits: rec.commits }));
    }
    assert.equal(rec.commits.length, 1, '应恰关联一条提交');
    assert.ok(rec.commits[0].startsWith(created.json.gitCommit.shortHash), '提交哈希应与创建响应短号一致');
    assert.equal(rec.lastCommittedAt, environment.now, '提交时间应来自 Mock 时钟');
    assert.equal(result.json.statuses['REQ-20261008-999'], undefined, '无关单号不应出现');

    const again = await request(environment, 'GET', '/api/commit/item-status');
    assert.equal(again.json.statuses[id].commits.length, 1, '重复查询结果一致（读无副作用）');
    assert.equal(environment.git.log().length, 1, '索引查询不应产生新增留痕提交');
    console.log('✓ 条目提交状态索引：git log 扫描按单号关联，时间与哈希可确定性断言');
  } finally {
    await environment.dispose();
  }
}

await runCases([initDevWorkflowLifecycle, itemStatusFromGitLog]);
