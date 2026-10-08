import assert from 'node:assert/strict';
import { bootAtbEnvironment, request, PROJECT_ROOT, runCases } from './utils.mjs';

/**
 * 场景：全局搜索（API 口径：GET /api/search?q= 的条目/文档/文件三路命中与空态）。
 * 输入：创建条目（标题含「全局搜索」、描述含「锚点暗号XYZQ」）→ 分别按标题子串、描述正文锚点、
 *   单号、文件名 readme、空串各查询一次；重复查询核对只读。
 * 预期：
 *   - items 命中（id/type/title/status）；docs 命中含描述锚点的正文行（H1 元信息行跳过）
 *   - files 按文件名命中（readme.md）；空 q 返回三空数组
 *   - 搜索只读：无留痕提交、重复查询结果一致
 * 单号：REQ-20261007-001
 */
async function searchCreatedItem() {
  const environment = await bootAtbEnvironment();
  try {
    const id = 'REQ-20261008-001';
    const created = await request(environment, 'POST', '/api/new', {
      type: 'req', title: '全局搜索目标条目', description: '搜索正文锚点暗号XYZQ', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');

    const byTitle = await request(environment, 'GET', `/api/search?q=${encodeURIComponent('全局搜索')}`);
    assert.equal(byTitle.status, 200, '按标题搜索应成功');
    assert.equal(byTitle.json.items.length, 1, '条目应按标题命中');
    assert.equal(byTitle.json.items[0].id, id, '命中条目应为目标单号');
    assert.equal(byTitle.json.items[0].status, 'submitted', '命中项应携带状态');

    const byBody = await request(environment, 'GET', `/api/search?q=${encodeURIComponent('锚点暗号')}`);
    assert.equal(byBody.json.docs.length >= 1, true, '文档正文应命中描述锚点行');
    assert.ok(
      JSON.stringify(byBody.json.docs).includes(id),
      '文档命中应归属目标条目（路径含单号）',
    );

    const byId = await request(environment, 'GET', `/api/search?q=${id.toLowerCase()}`);
    assert.equal(byId.json.items.length, 1, '条目应按单号命中');

    const byFile = await request(environment, 'GET', '/api/search?q=readme');
    assert.equal(byFile.json.files.length >= 1, true, '文件应按文件名命中条目文档');
    assert.ok(
      JSON.stringify(byFile.json.files).toLowerCase().includes('readme.md'),
      '文件命中应含 README.md（路径大小写不敏感比对）',
    );

    const empty = await request(environment, 'GET', '/api/search?q=');
    assert.equal(empty.status, 200, '空 q 应返回 200');
    assert.deepEqual(empty.json.items, [], '空 q 条目应为空');
    assert.deepEqual(empty.json.docs, [], '空 q 文档应为空');
    assert.deepEqual(empty.json.files, [], '空 q 文件应为空');

    const repeat = await request(environment, 'GET', `/api/search?q=${encodeURIComponent('全局搜索')}`);
    assert.equal(repeat.json.items.length, 1, '重复查询结果一致（读无副作用）');
    assert.equal(environment.git.log().length, 1, '搜索不应产生新增留痕提交（仅创建一条）');
    console.log('✓ 全局搜索：条目/文档/文件三路命中与空态正确，纯只读');
  } finally {
    await environment.dispose();
  }
}

await runCases([searchCreatedItem]);
