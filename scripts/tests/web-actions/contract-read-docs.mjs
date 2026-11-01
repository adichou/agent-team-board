import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readDescription,
  runCases,
} from './utils.mjs';

/**
 * 场景：条目文档读取（action 口径：loadItemDoc → GET /api/item/:id/doc/:name 三份文档
 * 回读与守卫）。
 * 输入：创建条目（含描述）后分别读取 README.md、design.md、test-cases.md；再读未知文档名、
 *   非 .md 名与未知单号。
 * 预期：
 *   - 三份文档 content 与文件系统一致（README 含标题与描述，design/test-cases 首行含单号）
 *   - 未知文档名 / 非 .md / 未知单号均抛错，信息含「文档不存在 / 只能读取 / 单号」
 *   - 读取为只读：重复读取一致、无留痕提交
 * 单号：REQ-20261007-001
 */
async function readItemDocs() {
  const environment = await bootBoardActionEnvironment();
  const items = environment.exports.items;
  const components = createComponents();
  try {
    const id = 'REQ-20261008-001';
    const description = '文档读取校验的描述锚点';
    await items.submitNewItem(components, {
      type: 'req', title: '文档读取场景需求', description, attachments: [],
    });

    const readme = await items.loadItemDoc(components, id, 'README.md');
    assert.equal(readme.name, 'README.md', '响应应回显文档名');
    assert.ok(readme.content.includes(id), 'README 应含单号');
    assert.equal(readme.content, readDescription(environment, id), 'README 内容应与文件系统一致');

    for (const name of ['design.md', 'test-cases.md']) {
      const doc = await items.loadItemDoc(components, id, name);
      assert.ok(doc.content.includes(id), `${name} 首行应含单号`);
    }

    await assert.rejects(
      () => items.loadItemDoc(components, id, 'unknown.md'),
      /文档不存在/,
      '未知文档名应拒绝并说明文档不存在',
    );
    await assert.rejects(
      () => items.loadItemDoc(components, id, 'notes.txt'),
      /只能读取/,
      '非 .md 文档应拒绝并说明仅支持 .md',
    );
    await assert.rejects(
      () => items.loadItemDetail(components, 'REQ-20261008-999/doc/README.md'),
      /REQ-20261008-999/,
      '未知单号应拒绝且信息含单号',
    );

    const repeat = await items.loadItemDoc(components, id, 'README.md');
    assert.equal(repeat.content, readme.content, '重复读取一致（读无副作用）');
    assert.equal(environment.git.log().length, 1, '文档读取不应产生新增留痕提交（仅创建一条）');
    console.log('✓ 条目文档读取：三份文档回读一致，未知文档/单号守卫正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([readItemDocs]);
