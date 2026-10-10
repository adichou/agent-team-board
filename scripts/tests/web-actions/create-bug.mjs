import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  request,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;

/**
 * 场景：Bug 独立创建与删除（action 口径：submitNewItem type=bug 落 data/bugs、删除同需求
 * 口径；废弃归属守卫经观测通道直测）。
 * 输入：创建 bug → 携带 parent 再创建一次（观测通道）→ 复核落盘 → deleteItemFlow 删除。
 * 预期：
 *   - 确定性单号 BUG-20261008-001、落 data/bugs、仅 README/design 两份文档（Bug 无 test-cases）
 *   - 携带 parent 的创建 400「不再支持创建时归属」且不占号
 *   - 删除：留痕反馈回传、目录物理清除、data/bugs 为空、计数器不回退
 * 单号：REQ-20261007-001
 */
async function createBugIndependent() {
  const environment = await bootBoardActionEnvironment();
  const items = environment.exports.items;
  const components = createComponents();
  try {
    const created = await items.submitNewItem(components, {
      type: 'bug', title: '独立创建的缺陷', description: '验证 Bug 独立创建口径', attachments: [],
    });
    assert.equal(created.item.id, 'BUG-20261008-001', 'Bug 应使用独立编号序列');
    assert.equal(created.item.type, 'bug', '类型应为 bug');
    assert.equal(created.item.status, 'submitted', 'Bug 应为待接受');
    assert.equal(environment.fs.exists(`${boardRootOf()}/data/bugs/BUG-20261008-001`), true, '应落盘 data/bugs');
    assert.deepEqual(
      environment.fs.listDir(`${boardRootOf()}/data/bugs/BUG-20261008-001`).sort(),
      ['README.md', 'design.md'],
      'Bug 应仅含 README/design 两份文档',
    );

    // 废弃归属守卫：UI 组装不发送 parent 字段，经观测通道直测服务端契约。
    const withParent = await request(environment, 'POST', '/api/new', {
      type: 'bug', title: '带归属的缺陷', description: '应被拒绝', parent: 'REQ-20261008-001', attachments: [],
    });
    assert.equal(withParent.status, 400, '携带 parent 的创建应被拒绝');
    assert.match(String(withParent.json.error), /不再支持创建时归属/, '错误信息应说明独立创建口径');

    const config = JSON.parse(environment.fs.readTextFile(`${boardRootOf()}/runtime/config.json`));
    assert.equal(config.counters.bug, 1, '被拒创建不占号：Bug 计数器应为 1');

    const deleted = await items.deleteItemFlow(components, 'BUG-20261008-001');
    assert.equal(deleted?.status, 'committed', '删除应返回留痕反馈（提交完成）');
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
