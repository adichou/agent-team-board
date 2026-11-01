import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  readDescription,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;
const PNG_BASE64 = Buffer.from('PNG-MOCK-IMAGE-DATA').toString('base64');

/**
 * 场景：创建带截图附件（action 口径：submitNewItem 截图落盘 + loadItemAttachment 回读、
 * 非法附件不占号）。
 * 输入：创建携带一张 PNG 截图（UI 形态 { name, base64 }）→ loadItemAttachment 回读；
 *   再分别以非法扩展名、缺截图数据创建。
 * 预期：
 *   - 附件落盘 attachments/、README 末尾追加「![截图](attachments/shot.png)」引用行
 *   - 附件回读：Content-Type image/png、内容字节与写入一致
 *   - 非法扩展名与缺数据均抛错且不占号（下一正常创建单号连续）、无目录残留
 * 单号：REQ-20261007-001
 */
async function createWithAttachment() {
  const environment = await bootBoardActionEnvironment();
  const items = environment.exports.items;
  const components = createComponents();
  try {
    const created = await items.submitNewItem(components, {
      type: 'req', title: '带截图的需求', description: '验证附件落盘与回读', attachments: [
        { name: 'shot.png', base64: PNG_BASE64 },
      ],
    });
    const id = created.item.id;
    assert.equal(
      environment.fs.exists(`${boardRootOf()}/data/requirements/${id}/attachments/shot.png`), true,
      '附件应落盘 attachments/ 目录',
    );
    assert.ok(
      readDescription(environment, id).includes('![截图](attachments/shot.png)'),
      'README 应追加附件引用行',
    );

    const raw = await items.loadItemAttachment(components, id, 'shot.png');
    assert.equal(raw.contentType, 'image/png', 'PNG 应返回图片 MIME');
    assert.equal(raw.content, 'PNG-MOCK-IMAGE-DATA', '回读字节应与写入一致');

    await assert.rejects(
      () => items.submitNewItem(components, {
        type: 'req', title: '非法扩展名', description: '应被拒绝', attachments: [
          { name: 'notes.txt', base64: PNG_BASE64 },
        ],
      }),
      /扩展名|只能上传|图片/,
      '非图片扩展名应被拒绝',
    );

    await assert.rejects(
      () => items.submitNewItem(components, {
        type: 'req', title: '缺数据的附件', description: '应被拒绝', attachments: [
          { name: 'b.png' },
        ],
      }),
      /缺少数据/,
      '缺截图数据应被拒绝',
    );

    const config = JSON.parse(environment.fs.readTextFile(`${boardRootOf()}/runtime/config.json`));
    assert.equal(config.counters.requirement, 1, '两次被拒创建不占号：计数器应仍为 1');
    assert.deepEqual(environment.fs.listDir(`${boardRootOf()}/data/requirements`), [id], '无目录残留');
    console.log('✓ 创建带截图附件：落盘/引用行/回读一致，非法附件不占号');
  } finally {
    await environment.dispose();
  }
}

await runCases([createWithAttachment]);
