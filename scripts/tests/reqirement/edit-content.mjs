import assert from 'node:assert/strict';
import { bootAtbEnvironment, request, readRequirements, PROJECT_ROOT, runCases } from './utils.mjs';

const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;

/**
 * 场景：编辑标题与描述（API 口径：POST /api/item/:id/content，原子校验、README 描述节整体替换）。
 * 输入：创建条目（原描述）→ 分别 POST content { description }、{ title }、{ title, description } →
 *   空 body 与接受后再编辑作守卫。
 * 预期：
 *   - 只改描述：README 描述节替换为新文本，标题不变；只改标题：首行与 status.title 同步
 *   - 双改：一次落盘，历史备注为「标题 + 描述修改」
 *   - 空 body 400「至少传一项」；接受后 400「不能编辑」；被拒请求不改写文档
 * 单号：REQ-20261007-001
 */
async function editSubmittedContent() {
  const environment = await bootAtbEnvironment();
  try {
    const id = 'REQ-20261008-001';
    const contentPath = `/api/item/${id}/content`;
    const readmeOf = () => environment.fs.readTextFile(`${boardRootOf()}/data/requirements/${id}/README.md`);
    const created = await request(environment, 'POST', '/api/new', {
      type: 'req', title: '编辑场景标题', description: '原始描述文本', attachments: [],
    });
    assert.equal(created.status, 201, '基线创建应返回 201');

    const descOnly = await request(environment, 'POST', contentPath, { description: '替换后的描述文本' });
    assert.equal(descOnly.status, 200, '只改描述应返回 200');
    assert.equal(descOnly.json.title, '编辑场景标题', '只改描述时标题不变');
    assert.ok(readmeOf().includes('替换后的描述文本'), 'README 描述节应整体替换');
    assert.ok(!readmeOf().includes('原始描述文本'), '旧描述不得残留');

    const titleOnly = await request(environment, 'POST', contentPath, { title: '内容编辑后的标题' });
    assert.equal(titleOnly.status, 200, '只改标题应返回 200');
    assert.equal(titleOnly.json.title, '内容编辑后的标题', '标题应同步');
    const readme = readmeOf();
    assert.ok(readme.includes('内容编辑后的标题'), 'README 首行应同步新标题');
    assert.ok(readme.includes('替换后的描述文本'), '未触碰的描述应保留');

    const both = await request(environment, 'POST', contentPath, {
      title: '双改标题', description: '双改后的描述',
    });
    assert.equal(both.status, 200, '双改应返回 200');
    assert.equal(both.json.title, '双改标题', '双改标题应生效');
    assert.ok(readmeOf().includes('双改后的描述'), '双改描述应落盘');

    const stored = readRequirements(environment)[0];
    assert.equal(stored.history.length, 4, '应追加三条编辑记录（描述/标题/双改）');
    assert.match(String(stored.history[3].note), /标题 \+ 描述修改/, '双改备注应为复合口径');

    const empty = await request(environment, 'POST', contentPath, {});
    assert.equal(empty.status, 400, '空 body 应被拒绝');
    assert.match(String(empty.json.error), /至少传一项/, '错误信息应说明至少传一项');

    await request(environment, 'POST', `/api/item/${id}/status`, { to: 'accepted' });
    const afterAccept = await request(environment, 'POST', contentPath, { description: '迟到的描述' });
    assert.equal(afterAccept.status, 400, '非 submitted 编辑应被拒绝');
    assert.match(String(afterAccept.json.error), /不能编辑/, '错误信息应说明仅待接受可改');
    assert.ok(readmeOf().includes('双改后的描述'), '被拒编辑不改写文档');
    console.log('✓ 编辑标题与描述：描述节替换、原子校验、非 submitted 拒绝全部正确');
  } finally {
    await environment.dispose();
  }
}

await runCases([editSubmittedContent]);
