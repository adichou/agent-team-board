// 覆盖面：随包技能文档写明根目录文档的收口新默认与人工出口（BUG-20261221-008 EXPECT-04）——
// worker 执行规范（skills/atb-req/batch.md，各项目 worker-spec.md 的真源）写明开发子代理对根目录
// 文档改动该怎么做、默认随收口进 dev、atb:root-docs-hold 反向声明与回执去向说明；收尾规则
//（skills/atb-req/closeout.md）按新行为改写：只有声明暂不进 dev 的根文档才带回主仓，旧的
// 「未提交且未登记即带回」三分法口径删除。
// 输入从 npm 发布快照读取（bin 分区认可的真实入口）：打包实际分发清单，断言包内文档内容。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

const f_BATCH = 'skills/atb-req/batch.md';
const f_CLOSEOUT = 'skills/atb-req/closeout.md';

// 私有：生成实际分发清单的包快照并读取两份技能文档。
function f_packDocs(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  });
  const pack = i_packAtbSnapshot();
  return {
    result: pack.result,
    batch: pack.report ? pack.read(f_BATCH) : '',
    closeout: pack.report ? pack.read(f_CLOSEOUT) : '',
  };
}

/**
 * 场景：EXPECT-04 执行规范写明根目录文档默认随收口进 dev、反向声明与回执去向说明。
 * 输入：从 npm 发布快照读取 skills/atb-req/batch.md（worker-spec.md 的真源）。
 * 预期：写明未声明根文档改动默认随本单收口进 dev、不再带回主仓；写明 atb:root-docs-hold 反向
 * 声明的用法与带回结果；写明回执 rootDocs 去向说明供调度员核对。
 * 单号：BUG-20261221-008
 */
test('EXPECT-04 执行规范写明根文档默认进 dev 与反向声明', function testBatchDocDocumentsRootDocDefault(t) {
  // 输入：生成实际分发清单的包快照
  const { result, batch } = f_packDocs(t);
  assert.equal(result.status, 0, `生成技能分发包应成功：${result.stderr}`);
  assert.ok(batch.includes('atb'), '包内应包含 worker 执行规范真源 batch.md');
  // 预期 1：默认去向——未声明根文档改动默认随收口进 dev、不再带回主仓
  assert.match(batch, /根(?:第一层|目录)?文档/, '执行规范应写明根目录文档处理');
  assert.match(batch, /默认[^。\n]*(?:随(?:本单)?(?:收口|文档组)[^。\n]*)?进\s*dev|随本单(?:收口|文档组)[^。\n]*进\s*dev/, '执行规范应写明默认随收口进 dev');
  assert.match(batch, /不再[^。\n]*带回|不再默认[^。\n]*主仓/, '执行规范应写明不再默认带回主仓');
  // 预期 2：人工出口——atb:root-docs-hold 反向声明的用法与结果
  assert.match(batch, /atb:root-docs-hold/, '执行规范应写明反向声明标记');
  assert.match(batch, /root-docs-hold[^。\n]*(?:带回|主仓|暂不[^。\n]*dev)/, '执行规范应写明声明后带回主仓的结果');
  // 预期 3：回执去向说明——调度员可核对根文档去向
  assert.match(batch, /rootDocs|去向/, '执行规范应写明回执中的根文档去向说明');
});

/**
 * 场景：EXPECT-04 收尾规则按新行为改写——带回仅限反向声明，旧三分法口径删除。
 * 输入：从 npm 发布快照读取 skills/atb-req/closeout.md。
 * 预期：写明未声明根文档默认随收口进 dev；写明 atb:root-docs-hold 声明后才带回主仓保持未提交；
 * 旧口径「未提交且未登记（即带回）」不再出现。
 * 单号：BUG-20261221-008
 */
test('EXPECT-04 收尾规则改写为带回仅限反向声明', function testCloseoutDocumentsHoldOnlyReturn(t) {
  // 输入：生成实际分发清单的包快照
  const { result, closeout } = f_packDocs(t);
  assert.equal(result.status, 0, `生成技能分发包应成功：${result.stderr}`);
  assert.ok(closeout.includes('收口'), '包内应包含收尾规则 closeout.md');
  // 预期 1：新默认——未声明根文档随收口进 dev
  assert.match(closeout, /默认[^。\n]*(?:随(?:本单)?(?:收口|文档组)[^。\n]*)?进\s*dev|随本单(?:收口|文档组)[^。\n]*进\s*dev/, '收尾规则应写明默认随收口进 dev');
  // 预期 2：人工出口——反向声明后才带回
  assert.match(closeout, /atb:root-docs-hold/, '收尾规则应写明反向声明标记');
  assert.match(closeout, /root-docs-hold[^。\n]*(?:带回|主仓|暂不[^。\n]*dev)/, '收尾规则应写明声明后带回主仓的结果');
  // 预期 3：旧三分法口径删除——「未提交且未登记」不再作为带回条件出现
  assert.doesNotMatch(closeout, /未提交(?:且)?未登记[^。\n]*(?:带回|保留)/, '旧口径（未提交且未登记即带回/保留）应从收尾规则删除');
});
