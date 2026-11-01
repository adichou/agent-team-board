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
 * 场景：待接受条目改标题（action 口径：renameItemTitle → POST /api/item/:id/title，
 * 文档首行三份同步）。
 * 输入：创建 REQ-20261008-001 → 改标题为『改名后的标题』→ 再改另一标题。
 * 预期：
 *   - 返回更新后条目：title 更新，README/design/test-cases 首行均含新标题
 *   - 流转历史追加同状态记录（note 含新旧标题），状态保持 submitted
 *   - 再次改标题正常；无新增留痕提交（改动留工作区）
 * 单号：REQ-20261007-001
 */
async function renameSubmittedTitleSyncsDocs() {
  const environment = await bootBoardActionEnvironment();
  const items = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    await items.submitNewItem(components, {
      type: 'req', title: '原始标题', description: '验证改标题同步', attachments: [],
    });

    const renamed = await items.renameItemTitle(components, id, '改名后的标题');
    assert.equal(renamed.title, '改名后的标题', '响应标题应为新标题');
    assert.equal(renamed.status, 'submitted', '改标题不改状态');

    for (const doc of ['README.md', 'design.md', 'test-cases.md']) {
      const content = environment.fs.readTextFile(`${boardRootOf()}/data/requirements/${id}/${doc}`);
      assert.ok(content.includes('改名后的标题'), `${doc} 首行应同步新标题`);
      assert.ok(!content.includes('原始标题'), `${doc} 不应残留旧标题`);
    }
    const stored = readRequirements(environment)[0];
    assert.equal(stored.title, '改名后的标题', '持久化标题应为新标题');
    assert.equal(stored.history.length, 2, '应追加一条同状态流转记录');
    assert.match(String(stored.history[1].note), /标题修改：.*改名后的标题/, '备注应含新旧标题');

    const again = await items.renameItemTitle(components, id, '第二次改名');
    assert.equal(again.title, '第二次改名', '二次改名应生效');
    assert.equal(environment.git.log().length, 1, '改标题不应产生新增留痕提交');
    console.log('✓ 改标题：三份文档首行同步，历史留痕，可反复修改');
  } finally {
    await environment.dispose();
  }
}

/**
 * 场景：改标题守卫（action 口径：仅 submitted 可改；空标题 / 同标题拒绝抛错）。
 * 输入：待接受条目分别改空标题与原标题；接受后再改标题。
 * 预期：
 *   - 空 / 同标题 / 非 submitted 均抛「标题不能为空 / 与原标题相同 / 不能改标题」
 *   - 全部拒绝后标题与文档保持原样
 * 单号：REQ-20261007-001
 */
async function renameGuards() {
  const environment = await bootBoardActionEnvironment();
  const items = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    await items.submitNewItem(components, {
      type: 'req', title: '守卫场景标题', description: '验证改标题守卫', attachments: [],
    });

    await assert.rejects(
      () => items.renameItemTitle(components, id, '   '),
      /标题不能为空/,
      '空标题应拒绝并说明标题为空',
    );
    await assert.rejects(
      () => items.renameItemTitle(components, id, '守卫场景标题'),
      /与原标题相同/,
      '同标题应拒绝并说明标题未变化',
    );

    await items.postTransition(components, id, 'accepted');
    await assert.rejects(
      () => items.renameItemTitle(components, id, '迟到的新标题'),
      /不能改标题/,
      '非 submitted 改标题应拒绝并说明仅待接受可改',
    );

    const stored = readRequirements(environment)[0];
    assert.equal(stored.title, '守卫场景标题', '被拒请求不得改写标题');
    assert.equal(stored.history.length, 2, '被拒请求不得追加流转历史（创建 + 接受）');
    console.log('✓ 改标题守卫：空/同/非 submitted 均拒绝且状态原样');
  } finally {
    await environment.dispose();
  }
}

await runCases([renameSubmittedTitleSyncsDocs, renameGuards]);
