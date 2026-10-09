import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readRequirements,
  readDescription,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;
const PNG_BASE64 = Buffer.from('PNG-MOCK-IMAGE-DATA').toString('base64');

/**
 * 场景：创建带截图附件（API 口径：attachments=[{ name, dataBase64 }] 落盘与回读、非法附件不占号）。
 * 输入：POST /api/new 携带一张 PNG（dataBase64 为确定性假字节）→ GET /api/item/:id/attachment/shot.png 回读；
 *   再分别以非法扩展名、缺 dataBase64 创建。
 * 预期：
 *   - 201：附件落盘 attachments/、README 末尾追加「![截图](attachments/shot.png)」引用行
 *   - 附件回读 200：Content-Type image/png、响应体字节与写入一致
 *   - 非法扩展名与缺数据均 400 且不占号（下一正常创建单号连续）、无目录残留
 * 单号：REQ-20261007-001
 */
async function createWithAttachment() {
  const environment = await bootBoardActionEnvironment();
  const { createItem, fetchItemAttachment } = environment.exports.items;
  const components = createComponents();
  try {
    const created = await environment.exports.items.createItem(components, {
      type: 'req', title: '带截图的需求', description: '验证附件落盘与回读', attachments: [
        { name: 'shot.png', dataBase64: PNG_BASE64 },
      ],
    });
    assert.equal(created.status, 201, `带附件创建应返回 201，实际响应：${JSON.stringify(created.body)}`);
    const id = created.body.id;
    assert.equal(
      environment.fs.exists(`${boardRootOf()}/data/requirements/${id}/attachments/shot.png`), true,
      '附件应落盘 attachments/ 目录',
    );
    assert.ok(
      readDescription(environment, id).includes('![截图](attachments/shot.png)'),
      'README 应追加附件引用行',
    );

    const raw = await environment.exports.items.fetchItemAttachment(components, id, 'shot.png');
    assert.equal(raw.status, 200, '附件回读应返回 200');
    assert.equal(raw.headers['Content-Type'], 'image/png', 'PNG 应返回图片 MIME');
    assert.equal(raw.text, 'PNG-MOCK-IMAGE-DATA', '回读字节应与写入一致');

    const badExt = await environment.exports.items.createItem(components, {
      type: 'req', title: '非法扩展名', description: '应被拒绝', attachments: [
        { name: 'notes.txt', dataBase64: PNG_BASE64 },
      ],
    });
    assert.equal(badExt.status, 400, '非图片扩展名应被拒绝');

    const noData = await environment.exports.items.createItem(components, {
      type: 'req', title: '缺数据的附件', description: '应被拒绝', attachments: [
        { name: 'b.png' },
      ],
    });
    assert.equal(noData.status, 400, '缺 dataBase64 应被拒绝');

    const config = JSON.parse(environment.fs.readTextFile(`${boardRootOf()}/runtime/config.json`));
    assert.equal(config.counters.requirement, 1, '两次被拒创建不占号：计数器应仍为 1');
    assert.deepEqual(environment.fs.listDir(`${boardRootOf()}/data/requirements`), [id], '无目录残留');
    console.log('✓ 创建带截图附件：落盘/引用行/回读一致，非法附件不占号');
  } finally {
    await environment.dispose();
  }
}

await runCases([createWithAttachment]);
