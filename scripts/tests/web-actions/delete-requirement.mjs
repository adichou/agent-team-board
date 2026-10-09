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
 * 场景：删除待接受条目并复核落盘——创建需求后通过 DELETE /api/item/:id 删除待接受条目，随后重查看板。
 * 输入：先 POST /api/new 创建 REQ-20261008-001（submitted）；再 DELETE /api/item/REQ-20261008-001；最后 GET /api/board。
 * 预期：
 *   - 删除返回 200：ok 为 true，回显单号 / 标题 / 类型，gitCommit 为 committed
 *     且主题为「doc: 删除待接受条目 <单号>」
 *   - git 沙盒恰两条提交（创建 + 删除），删除提交以条目目录为 pathspec，响应短号与之一致
 *   - 条目目录从文件系统消失，状态目录不再有该需求，看板重查为空
 *   - 单号计数器不回退；删除请求流水账恰好一条
 * 单号：REQ-20261007-001
 */
async function deleteSubmittedRequirement() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, destroyItem, fetchBoardData, transitionItem } = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const title = '待删除的误登记需求';
    const itemDir = `${boardRootOf()}/data/requirements/${id}`;

    // 基线：先创建一条并确认入库，使后续「删除后为空」类断言有意义。
    const created = await environment.exports.items.createItem(components, {
      type: 'req', title, description: '验证删除流程的临时条目', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');
    assert.equal(created.body.id, id, 'Mock 时钟与编号计数器应生成确定性单号');
    assert.equal(readRequirements(environment).length, 1, '基线：创建后应恰好一条需求');
    assert.equal(environment.fs.exists(itemDir), true, '基线：条目文档目录应存在');
    assert.equal(configOf(environment).counters.requirement, 1, '基线：创建后计数器应为 1');

    const deleted = await environment.exports.items.destroyItem(components, `${id}`);
    assert.equal(deleted.status, 200, `删除待接受条目应返回 200，实际响应：${JSON.stringify(deleted.body)}`);
    assert.equal(deleted.body.ok, true, '删除成功响应应带 ok 标记');
    assert.equal(deleted.body.id, id, '删除结果应回显单号');
    assert.equal(deleted.body.title, title, '删除结果应回显标题');
    assert.equal(deleted.body.type, 'requirement', '删除结果应回显类型');
    assert.equal(deleted.body.gitCommit.status, 'committed', '已入库条目的删除应产生同步留痕提交');
    assert.match(deleted.body.gitCommit.shortHash, /^[0-9a-f]{7}$/, '删除提交应返回提交短号');
    assert.equal(deleted.body.gitCommit.subject, `doc: 删除待接受条目 ${id}`, '删除提交主题应含被删单号');

    // Git 沙盒提交历史：不只信响应回显，直接查沙盒账本核对创建与删除两条提交。
    const commits = environment.git.log();
    assert.equal(commits.length, 2, '应恰好产生创建与删除两条留痕提交');
    const [createCommit, deleteCommit] = commits;
    assert.equal(createCommit.subject, `doc: 创建条目 ${id}`, '第一条提交应为创建留痕');
    assert.equal(deleteCommit.subject, `doc: 删除待接受条目 ${id}`, '第二条提交应为删除留痕');
    assert.ok(deleteCommit.hash.startsWith(deleted.body.gitCommit.shortHash), '响应短号应来自沙盒提交历史');
    assert.deepEqual(deleteCommit.paths, [`agent-team-board/data/requirements/${id}`], '删除提交应以条目目录为 pathspec，不卷入其他改动');

    // 文件系统独立事实源：删除必须物理落盘，而非仅从看板响应里消失。
    assert.equal(environment.fs.exists(itemDir), false, '条目文档目录应被物理移除');
    assert.deepEqual(readRequirements(environment), [], '状态目录不应再有该需求');
    assert.deepEqual(environment.fs.listDir(`${boardRootOf()}/data/requirements`), [], '需求文档目录应恢复为空');

    // 重新查询 + 计数器口径：删除后看板为空，但单号全局唯一不复用。
    const board = await environment.exports.items.fetchBoardData(components);
    assert.equal(board.status, 200, '删除后看板读取应成功');
    assert.deepEqual(board.body.items, [], '删除后看板应为空');
    assert.equal(configOf(environment).counters.requirement, 1, '单号计数器不应回退');

    const deleteRequests = environment.http.requests
      .filter((req) => req.method === 'DELETE' && req.path === `/api/item/${id}`);
    assert.equal(deleteRequests.length, 1, '仅应发送一次删除请求');
    console.log('✓ 删除待接受需求：200 + 删除留痕提交 + 目录与状态文件清除 + 计数器不回退');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：删除守卫：非待接受与未知单号拒绝——已接受条目与未知单号的删除请求均应被拒绝。
 * 输入：POST /api/new 创建 REQ-20261008-001 后 POST /api/item/:id/status { to: 'accepted' }；
 *   再分别 DELETE /api/item/REQ-20261008-001 与 DELETE /api/item/REQ-20261008-999。
 * 预期：
 *   - 已接受条目删除返回 400，错误信息说明仅待接受可删
 *   - 拒绝后文件系统完好：条目目录与状态文件仍在且状态保持 accepted
 *   - 未知单号删除同样 400，错误信息含该单号
 *   - 全程无新增留痕提交，看板重查仍为该条目
 * 单号：REQ-20261007-001
 */
async function deleteGuardRejectsNonSubmittedAndUnknown() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, destroyItem, fetchBoardData, transitionItem } = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const title = '已接受不可删除的需求';
    const itemDir = `${boardRootOf()}/data/requirements/${id}`;

    // 基线：创建并把条目推进到已接受（网页端人工通道）。
    const created = await environment.exports.items.createItem(components, {
      type: 'req', title, description: '验证删除守卫的条目', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');
    const accepted = await environment.exports.items.transitionItem(components, `${id}`, { to: 'accepted' });
    assert.equal(accepted.status, 200, '网页端应允许 submitted → accepted');
    assert.equal(accepted.body.status, 'accepted', '接受后响应状态应为已接受');
    assert.equal(readRequirements(environment)[0].status, 'accepted', '持久化状态应为已接受');
    assert.equal(environment.git.log().length, 1, '基线：应只有一条创建留痕提交');

    // 已接受条目不得删除。
    const denied = await environment.exports.items.destroyItem(components, `${id}`);
    assert.equal(denied.status, 400, '已接受条目删除应被拒绝');
    assert.match(String(denied.body.error), /仅待接受可删/, '错误信息应说明仅待接受可删');

    // 拒绝后读两次：文件系统与持久化状态必须原样保留。
    assert.equal(environment.fs.exists(itemDir), true, '被拒删除不应移除条目文档目录');
    const stored = readRequirements(environment);
    assert.equal(stored.length, 1, '被拒删除不应影响状态文件');
    assert.equal(stored[0].status, 'accepted', '持久化状态应保持已接受');
    assert.equal(environment.git.log().length, 1, '拒绝路径不应产生删除留痕提交');

    // 未知单号同样拒绝。
    const unknown = await environment.exports.items.destroyItem(components, 'REQ-20261008-999');
    assert.equal(unknown.status, 400, '未知单号删除应被拒绝');
    assert.match(String(unknown.body.error), /REQ-20261008-999/, '错误信息应含未知单号');

    // 看板重查：两次拒绝均未改变看板内容。
    const board = await environment.exports.items.fetchBoardData(components);
    assert.equal(board.status, 200, '拒绝后看板读取应成功');
    assert.equal(board.body.items.length, 1, '拒绝删除后看板仍应保留原条目');
    assert.equal(board.body.items[0].id, id, '保留条目应为原单号');
    assert.equal(board.body.items[0].status, 'accepted', '保留条目应保持已接受');
    assert.equal(environment.git.log().length, 1, '全程不应有删除留痕提交');
    console.log('✓ 删除守卫：已接受与未知单号均 400，文件系统、git 与看板均不受影响');
  } finally {
    await environment.dispose();
  }
}

await runCases([deleteSubmittedRequirement, deleteGuardRejectsNonSubmittedAndUnknown]);
