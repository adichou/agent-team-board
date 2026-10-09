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
 * 场景：待接受条目改标题（API 口径：POST /api/item/:id/title，文档首行三份同步）。
 * 输入：POST /api/new 创建 REQ-20261008-001 → POST title { title: 新标题 } → 再改回另一标题。
 * 预期：
 *   - 返回 200：status.title 更新为『改名后的标题』，README/design/test-cases 首行均含新标题
 *   - 流转历史追加同状态记录（note 含新旧标题），状态保持 submitted
 *   - 再次改标题正常；无新增留痕提交（改动留工作区）
 * 单号：REQ-20261007-001
 */
async function renameSubmittedTitleSyncsDocs() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, renameItemTitle, transitionItem } = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const titlePath = `/api/item/${id}/title`;
    const created = await environment.exports.items.createItem(components, {
      type: 'req', title: '原始标题', description: '验证改标题同步', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');

    const renamed = await environment.exports.items.renameItemTitle(components, id, { title: '改名后的标题' });
    assert.equal(renamed.status, 200, `改标题应返回 200，实际响应：${JSON.stringify(renamed.body)}`);
    assert.equal(renamed.body.title, '改名后的标题', '响应标题应为新标题');
    assert.equal(renamed.body.status, 'submitted', '改标题不改状态');

    for (const doc of ['README.md', 'design.md', 'test-cases.md']) {
      const content = environment.fs.readTextFile(`${boardRootOf()}/data/requirements/${id}/${doc}`);
      assert.ok(content.includes('改名后的标题'), `${doc} 首行应同步新标题`);
      assert.ok(!content.includes('原始标题'), `${doc} 不应残留旧标题`);
    }
    const stored = readRequirements(environment)[0];
    assert.equal(stored.title, '改名后的标题', '持久化标题应为新标题');
    assert.equal(stored.history.length, 2, '应追加一条同状态流转记录');
    assert.match(String(stored.history[1].note), /标题修改：.*改名后的标题/, '备注应含新旧标题');

    const again = await environment.exports.items.renameItemTitle(components, id, { title: '第二次改名' });
    assert.equal(again.status, 200, '再次改标题应成功');
    assert.equal(again.body.title, '第二次改名', '二次改名应生效');
    assert.equal(environment.git.log().length, 1, '改标题不应产生新增留痕提交');
    console.log('✓ 改标题：三份文档首行同步，历史留痕，可反复修改');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：改标题守卫（API 口径：仅 submitted 可改；空标题 / 同标题拒绝）。
 * 输入：接受条目后 POST title；待接受条目分别 POST 空标题与原标题。
 * 预期：
 *   - 非 submitted 400「不能改标题」；空标题 400「标题不能为空」；同标题 400「与原标题相同」
 *   - 全部拒绝后标题与文档保持原样
 * 单号：REQ-20261007-001
 */
async function renameGuards() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, renameItemTitle, transitionItem } = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const titlePath = `/api/item/${id}/title`;
    const created = await environment.exports.items.createItem(components, {
      type: 'req', title: '守卫场景标题', description: '验证改标题守卫', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');

    const empty = await environment.exports.items.renameItemTitle(components, id, { title: '   ' });
    assert.equal(empty.status, 400, '空标题应被拒绝');
    assert.match(String(empty.body.error), /标题不能为空/, '错误信息应说明标题为空');

    const same = await environment.exports.items.renameItemTitle(components, id, { title: '守卫场景标题' });
    assert.equal(same.status, 400, '同标题应被拒绝');
    assert.match(String(same.body.error), /与原标题相同/, '错误信息应说明标题未变化');

    const accepted = await environment.exports.items.transitionItem(components, `${id}`, { to: 'accepted' });
    assert.equal(accepted.status, 200, '基线：应允许接受');
    const afterAccept = await environment.exports.items.renameItemTitle(components, id, { title: '迟到的新标题' });
    assert.equal(afterAccept.status, 400, '非 submitted 改标题应被拒绝');
    assert.match(String(afterAccept.body.error), /不能改标题/, '错误信息应说明仅待接受可改');

    const stored = readRequirements(environment)[0];
    assert.equal(stored.title, '守卫场景标题', '被拒请求不得改写标题');
    assert.equal(stored.history.length, 2, '被拒请求不得追加流转历史（创建 + 接受）');
    console.log('✓ 改标题守卫：空/同/非 submitted 均拒绝且状态原样');
  } finally {
    await environment.dispose();
  }
}

await runCases([renameSubmittedTitleSyncsDocs, renameGuards]);
