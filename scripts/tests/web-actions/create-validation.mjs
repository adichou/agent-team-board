import assert from 'node:assert/strict';
import {
  bootBoardActionEnvironment,
  createComponents,
  PROJECT_ROOT,
  runCases,
} from './utils.mjs';

const boardRootOf = () => `${PROJECT_ROOT}/agent-team-board`;
const configOf = (environment) => JSON.parse(environment.fs.readTextFile(`${boardRootOf()}/runtime/config.json`));

/**
 * 场景：创建校验矩阵（API 口径：先全量校验再占号，任一非法整单拒绝）。
 * 输入：分别以非法 type、空标题、超 120 字标题、缺数据附件、携带 parent 的条目各创建一次。
 * 预期：
 *   - 均 400 且错误信息说明原因（type / 标题为空 / 标题过长 / 附件缺数据 / 归属拒绝）
 *   - 每次失败后计数器为 0、无留痕提交、无条目目录残留
 *   - 最后正常创建单号为 REQ-20261008-001（失败请求未消耗编号）
 * 单号：REQ-20261007-001
 */
async function createValidationMatrix() {
  const environment = await bootBoardActionEnvironment();
  const { createItem } = environment.exports.items;
  const components = createComponents();
  try {
    const cases = [
      [{ type: 'story', title: '非法类型', description: '', attachments: [] }, /type 必须是/],
      [{ type: 'req', title: '', description: '', attachments: [] }, /标题不能为空/],
      [{ type: 'req', title: '长'.repeat(121), description: '', attachments: [] }, /标题过长/],
      [{ type: 'req', title: '缺数据附件', description: '', attachments: [{ name: 'a.png' }] }, /缺少数据/],
      [{ type: 'req', title: '带归属', description: '', parent: 'REQ-20261008-099', attachments: [] }, /不再支持创建时归属/],
    ];
    for (const [body, pattern] of cases) {
      const rejected = await environment.exports.items.createItem(components, body);
      assert.equal(rejected.status, 400, `非法创建（${body.title || body.type}）应被拒绝`);
      assert.match(String(rejected.body.error), pattern, '错误信息应说明具体原因');
      const config = configOf(environment);
      assert.equal(config.counters.requirement, 0, '失败创建不得消耗编号');
      assert.equal(environment.git.log().length, 0, '失败创建不得产生留痕提交');
      assert.deepEqual(environment.fs.listDir(`${boardRootOf()}/data/requirements`), [], '失败创建不得残留条目目录');
    }

    const ok = await environment.exports.items.createItem(components, {
      type: 'req', title: '矩阵后的正常创建', description: '单号应从 001 连续开始', attachments: [],
    });
    assert.equal(ok.status, 201, '正常创建应返回 201');
    assert.equal(ok.body.id, 'REQ-20261008-001', '失败请求未消耗编号：单号应从 001 起');
    console.log('✓ 创建校验矩阵：五类非法输入全部拒绝且不占号，正常创建单号连续');
  } finally {
    await environment.dispose();
  }
}

await runCases([createValidationMatrix]);
