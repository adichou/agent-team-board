import assert from 'node:assert/strict';
import { bootAtbEnvironment, request, readDescription, runCases } from './utils.mjs';

/**
 * 场景：条目文档读取（API 口径：GET /api/item/:id/doc/:name 三份文档回读与守卫）。
 * 输入：创建条目（含描述）后分别读取 README.md、design.md、test-cases.md；再读未知文档名、
 *   非 .md 名与未知单号。
 * 预期：
 *   - 三份文档 content 与文件系统一致（README 含标题与描述，design/test-cases 首行含单号）
 *   - 未知文档名 400「文档不存在」；非 .md 400「只能读取」；未知单号 400 且信息含单号
 *   - 读取为只读：重复读取一致、无留痕提交
 * 单号：REQ-20261007-001
 */
async function readItemDocs() {
  const environment = await bootAtbEnvironment();
  try {
    const id = 'REQ-20261008-001';
    const description = '文档读取校验的描述锚点';
    const created = await request(environment, 'POST', '/api/new', {
      type: 'req', title: '文档读取场景需求', description, attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');

    const readme = await request(environment, 'GET', `/api/item/${id}/doc/README.md`);
    assert.equal(readme.status, 200, 'README 读取应成功');
    assert.equal(readme.json.name, 'README.md', '响应应回显文档名');
    assert.ok(readme.json.content.includes(id), 'README 应含单号');
    assert.equal(readme.json.content, readDescription(environment, id), 'README 内容应与文件系统一致');

    for (const name of ['design.md', 'test-cases.md']) {
      const doc = await request(environment, 'GET', `/api/item/${id}/doc/${name}`);
      assert.equal(doc.status, 200, `${name} 读取应成功`);
      assert.ok(doc.json.content.includes(id), `${name} 首行应含单号`);
    }

    const unknownDoc = await request(environment, 'GET', `/api/item/${id}/doc/unknown.md`);
    assert.equal(unknownDoc.status, 400, '未知文档名应被拒绝');
    assert.match(String(unknownDoc.json.error), /文档不存在/, '错误信息应说明文档不存在');

    const notMd = await request(environment, 'GET', `/api/item/${id}/doc/notes.txt`);
    assert.equal(notMd.status, 400, '非 .md 文档应被拒绝');
    assert.match(String(notMd.json.error), /只能读取/, '错误信息应说明仅支持 .md');

    const unknownItem = await request(environment, 'GET', `/api/item/REQ-20261008-999/doc/README.md`);
    assert.equal(unknownItem.status, 400, '未知单号应被拒绝');
    assert.match(String(unknownItem.json.error), /REQ-20261008-999/, '错误信息应含未知单号');

    const repeat = await request(environment, 'GET', `/api/item/${id}/doc/README.md`);
    assert.equal(repeat.json.content, readme.json.content, '重复读取一致（读无副作用）');
    assert.equal(environment.git.log().length, 1, '文档读取不应产生新增留痕提交（仅创建一条）');
    console.log('✓ 条目文档读取：三份文档回读一致，未知文档/单号守卫正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([readItemDocs]);
