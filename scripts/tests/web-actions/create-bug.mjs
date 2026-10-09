import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;

/**
 * 场景：Bug 独立创建与删除（API 口径：type=bug 落 data/bugs、拒绝归属、删除同需求口径）。
 * 输入：POST /api/new { type: bug } → 携带 parent 再创建一次 → 复核落盘 → DELETE 该 bug。
 * 预期：
 *   - 201：确定性单号 BUG-20261008-001、落 data/bugs、仅 README/design 两份文档（Bug 无 test-cases）
 *   - 携带 parent 的创建返回 400「Bug 不再支持创建时归属需求」且不占号
 *   - 删除返回 200：回显单号/类型、目录物理清除、data/bugs 为空、计数器不回退
 * 单号：REQ-20261007-001
 */
async function createBugIndependent() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, destroyItem } = environment.exports.items;
  const components = createComponents();
  try {
    const created = await environment.exports.items.createItem(components, {
      type: 'bug', title: '独立创建的缺陷', description: '验证 Bug 独立创建口径', attachments: [],
    });
    assert.equal(created.status, 201, `Bug 创建应返回 201，实际响应：${JSON.stringify(created.body)}`);
    assert.equal(created.body.id, 'BUG-20261008-001', 'Bug 应使用独立编号序列');
    assert.equal(created.body.type, 'bug', '类型应为 bug');
    assert.equal(created.body.status, 'submitted', 'Bug 应为待接受');
    assert.equal(environment.fs.exists(`${boardRootOf()}/data/bugs/BUG-20261008-001`), true, '应落盘 data/bugs');
    assert.deepEqual(
      environment.fs.listDir(`${boardRootOf()}/data/bugs/BUG-20261008-001`).sort(),
      ['README.md', 'design.md'],
      'Bug 应仅含 README/design 两份文档',
    );

    const withParent = await environment.exports.items.createItem(components, {
      type: 'bug', title: '带归属的缺陷', description: '应被拒绝', parent: 'REQ-20261008-001', attachments: [],
    });
    assert.equal(withParent.status, 400, '携带 parent 的创建应被拒绝');
    assert.match(String(withParent.body.error), /不再支持创建时归属/, '错误信息应说明独立创建口径');

    const config = JSON.parse(environment.fs.readTextFile(`${boardRootOf()}/runtime/config.json`));
    assert.equal(config.counters.bug, 1, '被拒创建不占号：Bug 计数器应为 1');

    const deleted = await environment.exports.items.destroyItem(components, 'BUG-20261008-001');
    assert.equal(deleted.status, 200, `删除应返回 200，实际响应：${JSON.stringify(deleted.body)}`);
    assert.equal(deleted.body.id, 'BUG-20261008-001', '删除应回显单号');
    assert.equal(deleted.body.type, 'bug', '删除应回显类型');
    assert.equal(environment.fs.exists(`${boardRootOf()}/data/bugs/BUG-20261008-001`), false, '条目目录应物理清除');
    assert.equal(environment.fs.exists(`${boardRootOf()}/runtime/status/BUG-20261008-001.json`), false, '状态文件应清除');
    assert.deepEqual(environment.fs.listDir(`${boardRootOf()}/data/bugs`), [], 'data/bugs 应回空');

    const configAfter = JSON.parse(environment.fs.readTextFile(`${boardRootOf()}/runtime/config.json`));
    assert.equal(configAfter.counters.bug, 1, '计数器不回退');
    console.log('✓ Bug 独立创建与删除：独立序列、两份文档、归属拒绝、删除清除全部正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([createBugIndependent]);
