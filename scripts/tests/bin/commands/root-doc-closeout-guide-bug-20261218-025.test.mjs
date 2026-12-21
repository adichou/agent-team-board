import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

const GUIDE = 'skills/atb-req/closeout.md';

function f_packGuide(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  });
  const pack = i_packAtbSnapshot();
  const guide = pack.report ? pack.read(GUIDE) : '';
  const normalCloseout = /^## 正常收尾\s*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(guide);
  return { result: pack.result, text: normalCloseout?.[1] ?? '' };
}

/** 场景：随包技能明确开发工作区的合规产品文档提交通道。
 * 输入：从 npm 发布快照读取「正常收尾」。
 * 预期：认领锁、主题、限定路径及关联图片条件齐备；提交随 doc 组且无需重复登记。
 * 单号：BUG-20261218-025
 */
test('SC-01 合规产品文档提交可按条件放行并随 doc 组收口', function testCompliantRootDocsCommitGuidance(t) {
  // 输入：生成实际分发清单的包快照。
  const { result, text } = f_packGuide(t);
  // 预期 1：确实读取到打包后的收尾节。
  assert.equal(result.status, 0, `生成技能分发包应成功：${result.stderr}`);
  assert.ok(text.includes('系统收口提交'), '包内应包含正常收尾的系统提交说明');
  // 预期 2：文档写明放行条件、合并去向与登记口径。
  assert.match(text, /认领锁/, '根目录产品文档提交通道须说明本条目有效认领锁');
  assert.match(text, /产品文档/, '说明须明确例外适用于产品文档');
  assert.match(text, /pathspec|显式路径|限定路径/, '须说明 Git 提交的路径限定');
  assert.match(text, /主题/, '须说明合规提交主题');
  assert.match(text, /图片/, '须交代允许关联图片的提交范围');
  assert.match(text, /无需[^。\n]*登记|视同已登记/, '须说明已合规提交者无需再次登记');
});

/** 场景：随包规则写明根文档收口默认进 dev 与反向声明（BUG-20261221-008 修订）。
 * 输入：从 npm 发布快照读取「正常收尾」。
 * 预期：写明未声明根文档默认随收口进 dev；写明 atb:root-docs-hold 反向声明后才带回主仓；旧口径
 *「未提交且未登记即带回」删除。
 * 单号：BUG-20261218-025 / BUG-20261221-008
 */
test('SC-02 写明根文档默认进 dev 与反向声明', function testRootDocsRegistrationGuidance(t) {
  // 输入：读 Agent 在正常收尾时收到的文档。
  const { result, text } = f_packGuide(t);
  // 预期 1：技能交付内容写明收口默认去向与反向声明标记。
  assert.equal(result.status, 0, `生成技能分发包应成功：${result.stderr}`);
  assert.match(text, /atb:root-docs/, '须保留根产品文档登记标记');
  assert.match(text, /atb:root-docs-hold/, '须提供根产品文档反向声明标记');
  // 预期 2：默认随收口进 dev；只有反向声明才带回。
  assert.match(text, /默认[^。\n]*(?:随(?:本单)?(?:收口|文档组)[^。\n]*)?进\s*dev|随本单(?:收口|文档组)[^。\n]*进\s*dev/, '须写明默认随收口进 dev');
  assert.match(text, /root-docs-hold[^。\n]*(?:带回|主仓|暂不[^。\n]*dev)/, '声明暂不进 dev 的根文档应写明带回主仓');
  // 预期 3：旧口径（未提交且未登记即带回）删除。
  assert.doesNotMatch(text, /未提交(?:且)?未登记[^。\n]*(?:带回|保留)/, '旧口径「未提交且未登记即带回/保留」应删除');
});
