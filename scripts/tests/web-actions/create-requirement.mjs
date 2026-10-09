import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  readDescription,
  readDocuments,
  creationRequests,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

/**
 * 场景：初始空看板基线查询——服务启动后未经任何写操作，从 GET /api/board 进入。
 * 输入：环境装配（零写操作）后 GET /api/board（project 查询参数由 request 包装注入）。
 * 预期：
 *   - 返回 200、initialized 为 true、items 为空数组
 *   - 文件系统独立事实源：状态目录与条目文档目录均无任何文件
 *   - git 沙盒无提交；查询后文件系统仍为空，GET 未产生写副作用
 * 单号：REQ-20261007-001
 */
async function boardStartsEmpty() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, fetchBoardData } = environment.exports.items;
  const components = createComponents();
  try {
    const boardRoot = `${PROJECT_ROOT}/agent-team-board`;
    assert.deepEqual(environment.fs.listDir(`${boardRoot}/runtime/status`), [], '初始状态目录不应有任何条目状态文件');
    assert.deepEqual(environment.fs.listDir(`${boardRoot}/data/requirements`), [], '初始需求目录不应有条目文档');
    assert.deepEqual(environment.fs.listDir(`${boardRoot}/data/bugs`), [], '初始缺陷目录不应有条目文档');
    assert.deepEqual(environment.git.log(), [], '空看板不应有任何留痕提交');

    const before = await environment.exports.items.fetchBoardData(components);
    assert.equal(before.status, 200, '初始看板读取应成功');
    assert.equal(before.body.initialized, true, '环境应提供已初始化看板');
    assert.deepEqual(before.body.items, [], '每例初始环境应没有需求');

    // 查询后复核文件系统：空看板响应必须来自真实的空盘状态，GET 自身不得写入。
    assert.deepEqual(readRequirements(environment), [], '查询后状态目录仍应没有需求文件');
    assert.deepEqual(environment.git.log(), [], '查询不应产生留痕提交');
    console.log('✓ 初始空看板：200 + initialized + 空 items，文件系统与 git 均为空基线');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：端到端创建需求并重查持久化——通过 POST /api/new 创建需求，随后两次 GET /api/board 重新查询。
 * 输入：POST /api/new { type: 'req', title: '首个端到端创建需求', description, attachments: [] }；随后 GET /api/board ×2。
 * 预期：
 *   - 创建返回 201 与确定性单号 REQ-20261008-001，状态 submitted
 *   - 恰好一条 git 留痕提交，响应短号与沙盒提交历史一致
 *   - 需求状态与三份文档落盘
 *   - 两次重查结果一致且不重复创建
 *   - 创建请求流水账恰好一条
 * 单号：REQ-20261007-001
 */
async function createRequirementEndToEnd() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, fetchBoardData } = environment.exports.items;
  const components = createComponents();
  try {
    const title = '首个端到端创建需求';
    const description = '验证 API 创建及再次查询后的持久化结果';
    const id = 'REQ-20261008-001';
    const result = await environment.exports.items.createItem(components, {
      type: 'req', title, description, attachments: [],
    });
    assert.equal(result.status, 201, `创建需求应返回 201，实际响应：${JSON.stringify(result.body)}`);
    assert.equal(result.body.id, id, 'Mock 时钟与编号计数器应生成确定性单号');
    assert.equal(result.body.type, 'requirement', 'req 请求应创建 requirement');
    assert.equal(result.body.title, title, '创建结果应保留标题');
    assert.equal(result.body.status, 'submitted', '普通创建应为待接受，不得自动接受');
    assert.equal(result.body.owner, null, '创建不应自动认领');
    assert.equal(result.body.createdAt, environment.now, '创建时间应来自注入时钟');
    assert.equal(result.body.gitCommit.status, 'committed', '内存 Git 沙盒应完成创建留痕提交');
    assert.match(result.body.gitCommit.shortHash, /^[0-9a-f]{7}$/, '留痕提交应返回提交短号');
    assert.equal(result.body.gitCommit.subject, `doc: 创建条目 ${id}`, '留痕提交主题应含创建单号');

    // Git 沙盒提交历史：不只信响应回显，直接查沙盒账本核对提交内容。
    const commits = environment.git.log();
    assert.equal(commits.length, 1, '应恰好产生一条创建留痕提交');
    const [commit] = commits;
    assert.ok(commit.hash.startsWith(result.body.gitCommit.shortHash), '响应短号应来自沙盒提交历史');
    assert.deepEqual(commit.paths, [`agent-team-board/data/requirements/${id}`], '留痕提交应以条目目录为 pathspec，不卷入其他改动');
    assert.ok(environment.git.isCommitted(`agent-team-board/data/requirements/${id}`), '条目目录应已入库（后续 status 不再报差异）');

    const stored = readRequirements(environment);
    assert.equal(stored.length, 1, '内存文件系统应只落盘一条需求');
    assert.equal(stored[0].id, id, '持久化单号应与响应一致');
    assert.equal(stored[0].title, title, '持久化标题应与响应一致');
    assert.equal(stored[0].status, 'submitted', '持久化状态应为待接受');
    assert.deepEqual(stored[0].history.map(({ from, to, by }) => ({ from, to, by })), [
      { from: null, to: 'submitted', by: 'board' },
    ], '创建历史应仅包含创建事件');
    assert.ok(readDescription(environment, id).includes(description), '需求说明应持久化描述');
    assert.deepEqual(readDocuments(environment, id), ['README.md', 'design.md', 'test-cases.md'], '创建应生成三份需求文档');

    // 两次重新查询验证后端重新读取持久化数据，不依赖创建响应或测试端缓存。
    for (let i = 0; i < 2; i++) {
      const queried = await environment.exports.items.fetchBoardData(components);
      assert.equal(queried.status, 200, '创建后看板读取应成功');
      assert.equal(queried.body.items.length, 1, '再次查询不应创建重复需求');
      assert.equal(queried.body.items[0].id, id, '再次查询应读取同一单号');
      assert.equal(queried.body.items[0].title, title, '再次查询应保留标题');
      assert.equal(queried.body.items[0].status, 'submitted', '再次查询应保留待接受状态');
    }
    assert.equal(creationRequests(environment).length, 1, '仅应发送一次创建请求');
    console.log('✓ 创建需求：真实 /api/new 返回 201，状态与文档落盘，重复查询无重复创建');
  } finally {
    await environment.dispose();
  }
}

await runCases([boardStartsEmpty, createRequirementEndToEnd]);
