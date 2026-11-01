import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;
const configOf = (environment) => JSON.parse(environment.fs.readTextFile(`${boardRootOf()}/runtime/config.json`));

/**
 * 场景：删除待接受条目并复核落盘——创建需求后经 deleteItemFlow 删除待接受条目，随后重查看板。
 * 输入：submitNewItem 创建 REQ-20261008-001（submitted）→ deleteItemFlow 删除 → loadBoard 重查。
 * 预期：
 *   - 删除返回留痕反馈：gitCommit 为 committed 且主题为「doc: 删除待接受条目 <单号>」
 *   - git 沙盒恰两条提交（创建 + 删除），删除提交以条目目录为 pathspec，反馈短号与之一致
 *   - 条目目录从文件系统消失，状态目录不再有该需求，看板重查为空
 *   - 单号计数器不回退；删除请求流水账恰好一条
 * 单号：REQ-20261007-001
 */
async function deleteSubmittedRequirement() {
  const environment = await bootBoardActionEnvironment();
  const items = environment.exports.items;
  const board = environment.exports.board;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const title = '待删除的误登记需求';
    const itemDir = `${boardRootOf()}/data/requirements/${id}`;

    // 基线：先创建一条并确认入库，使后续「删除后为空」类断言有意义。
    const created = await items.submitNewItem(components, {
      type: 'req', title, description: '验证删除流程的临时条目', attachments: [],
    });
    assert.equal(created.item.id, id, 'Mock 时钟与编号计数器应生成确定性单号');
    assert.equal(readRequirements(environment).length, 1, '基线：创建后应恰好一条需求');
    assert.equal(environment.fs.exists(itemDir), true, '基线：条目文档目录应存在');
    assert.equal(configOf(environment).counters.requirement, 1, '基线：创建后计数器应为 1');

    const deleted = await items.deleteItemFlow(components, id);
    assert.equal(deleted?.status, 'committed', '已入库条目的删除应产生同步留痕提交');
    assert.match(deleted.shortHash, /^[0-9a-f]{7}$/, '删除提交应返回提交短号');
    assert.equal(deleted.subject, `doc: 删除待接受条目 ${id}`, '删除提交主题应含被删单号');

    // Git 沙盒提交历史：不只信响应回显，直接查沙盒账本核对创建与删除两条提交。
    const commits = environment.git.log();
    assert.equal(commits.length, 2, '应恰好产生创建与删除两条留痕提交');
    const [createCommit, deleteCommit] = commits;
    assert.equal(createCommit.subject, `doc: 创建条目 ${id}`, '第一条提交应为创建留痕');
    assert.equal(deleteCommit.subject, `doc: 删除待接受条目 ${id}`, '第二条提交应为删除留痕');
    assert.ok(deleteCommit.hash.startsWith(deleted.shortHash), '反馈短号应来自沙盒提交历史');
    assert.deepEqual(deleteCommit.paths, [`agent-team-board/data/requirements/${id}`], '删除提交应以条目目录为 pathspec，不卷入其他改动');

    // 文件系统独立事实源：删除必须物理落盘，而非仅从看板响应里消失。
    assert.equal(environment.fs.exists(itemDir), false, '条目文档目录应被物理移除');
    assert.deepEqual(readRequirements(environment), [], '状态目录不应再有该需求');
    assert.deepEqual(environment.fs.listDir(`${boardRootOf()}/data/requirements`), [], '需求文档目录应恢复为空');

    // 重新查询 + 计数器口径：删除后看板为空，但单号全局唯一不复用。
    const boardData = await board.loadBoard(components);
    assert.deepEqual(boardData.items, [], '删除后看板应为空');
    assert.equal(configOf(environment).counters.requirement, 1, '单号计数器不应回退');

    const deleteRequests = environment.http.requests
      .filter((req) => req.method === 'DELETE' && req.path === `/api/item/${id}`);
    assert.equal(deleteRequests.length, 1, '仅应发送一次删除请求');
    console.log('✓ 删除待接受需求：删除留痕提交 + 目录与状态文件清除 + 计数器不回退');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：删除守卫：非待接受与未知单号拒绝——已接受条目与未知单号的删除均应抛错。
 * 输入：创建 REQ-20261008-001 后 postTransition 接受；再分别删除该条目与未知单号。
 * 预期：
 *   - 已接受条目删除抛「仅待接受可删」；未知单号删除抛错且信息含该单号
 *   - 拒绝后文件系统完好：条目目录与状态文件仍在且状态保持 accepted
 *   - 全程无新增留痕提交，看板重查仍为该条目
 * 单号：REQ-20261007-001
 */
async function deleteGuardRejectsNonSubmittedAndUnknown() {
  const environment = await bootBoardActionEnvironment();
  const items = environment.exports.items;
  const board = environment.exports.board;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const title = '已接受不可删除的需求';
    const itemDir = `${boardRootOf()}/data/requirements/${id}`;

    // 基线：创建并把条目推进到已接受（网页端人工通道）。
    await items.submitNewItem(components, {
      type: 'req', title, description: '验证删除守卫的条目', attachments: [],
    });
    const accepted = await items.postTransition(components, id, 'accepted');
    assert.equal(accepted.status, 'accepted', '接受后响应状态应为已接受');
    assert.equal(readRequirements(environment)[0].status, 'accepted', '持久化状态应为已接受');
    assert.equal(environment.git.log().length, 1, '基线：应只有一条创建留痕提交');

    // 已接受条目不得删除。
    await assert.rejects(
      () => items.deleteItemFlow(components, id),
      /仅待接受可删/,
      '已接受条目删除应拒绝并说明仅待接受可删',
    );

    // 拒绝后读两次：文件系统与持久化状态必须原样保留。
    assert.equal(environment.fs.exists(itemDir), true, '被拒删除不应移除条目文档目录');
    const stored = readRequirements(environment);
    assert.equal(stored.length, 1, '被拒删除不应影响状态文件');
    assert.equal(stored[0].status, 'accepted', '持久化状态应保持已接受');
    assert.equal(environment.git.log().length, 1, '拒绝路径不应产生删除留痕提交');

    // 未知单号同样拒绝。
    await assert.rejects(
      () => items.deleteItemFlow(components, 'REQ-20261008-999'),
      /REQ-20261008-999/,
      '未知单号删除应拒绝且信息含单号',
    );

    // 看板重查：两次拒绝均未改变看板内容。
    const boardData = await board.loadBoard(components);
    assert.equal(boardData.items.length, 1, '拒绝删除后看板仍应保留原条目');
    assert.equal(boardData.items[0].id, id, '保留条目应为原单号');
    assert.equal(boardData.items[0].status, 'accepted', '保留条目应保持已接受');
    assert.equal(environment.git.log().length, 1, '全程不应有删除留痕提交');
    console.log('✓ 删除守卫：已接受与未知单号均拒绝，文件系统、git 与看板均不受影响');
  } finally {
    await environment.dispose();
  }
}

await runCases([deleteSubmittedRequirement, deleteGuardRejectsNonSubmittedAndUnknown]);
