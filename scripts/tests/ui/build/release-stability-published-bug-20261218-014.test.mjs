// BUG-20261218-014 已发布版本的稳定性描述修正：真实页面与生产前后端的黑盒用例，经 lite 链
// 装配（spawn atb serve + 共享浏览器）。人工已确认口径（第 1 轮挂起答复）：已发布版本保留
// 「版本稳定性」字段，文案改为「版本稳定」（去掉「可以准备发布」这类隐含下一步动作的措辞），
// 其下方的发布前判定说明不再显示；未发布版本维持现状。覆盖：已发布稳定性文案（EXPECT-01）、
// 已发布不再显示发布前判定说明（EXPECT-02）、英文界面新词条（EXPECT-04）。
// 实现前红灯：已发布分支仍显示全文案、判定说明照常渲染、英文词典缺新词条
// （断言均用 node:assert，红灯形态为 ERR_ASSERTION）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_VERSION, i_openBuild } from '../../lib/lite-build-util.mjs';
import { i_boardData, i_item } from '../../lib/lite-board.mjs';

// 已发布版本的存量真实形状：release.confirmedAt 落账、无 stability 落盘（服务端对已发布版本
// 跳过判定），时间戳取自 BUG-20261216-017 前例（BLD-20261211-001 发布链路的真实时刻）。
const RELEASED_VERSION = { ...i_VERSION, version: '2.0.2', name: '示例版本', release: { confirmedAt: '2026-12-14T23:39:46.284Z' } };
// 未发布版本：不落盘 stability，靠看板数据（仅待接受条目，不计入未稳定）走服务端首读真实判定得「稳定」。
const DRAFT_VERSION = { ...i_VERSION, id: 'BLD-20261008-002', version: '9.9.9', name: '下一版' };

// 等详情区与基本信息字段渲染落定（同族文件同款等待：首屏 loading 结束 + 点基本信息 + 字段出现）。
async function f_waitInfoReady(f) {
  await f.page.locator('#buildView .rel-detail').waitFor();
  await f.page.locator('#buildView [data-step="info"]').click();
  await f.page.locator('#buildView .rel-detail').getByText('创建时间').waitFor();
}

// 读「版本稳定性」徽标的完整文本：标签旁的值容器里取 .st 徽标，「—」兜底形态读值容器自身。
// 用整段文本精确比对，避免「版本稳定」是旧全文案前缀造成的包含式误判。
async function f_stabilityChipText(f, labelText = '版本稳定性') {
  return f.page.locator('#buildView').evaluate((view, name) => {
    const label = Array.from(view.querySelectorAll('label'))
      .find((el) => el.textContent.trim() === name);
    if (!label) return null;
    const value = label.nextElementSibling;
    if (!value) return null;
    const chip = value.querySelector('.st');
    return (chip || value).textContent.trim();
  }, labelText);
}

/** 场景：已发布版本的稳定性徽标显示「版本稳定」，未发布稳定版本维持全文案（EXPECT-01）。
 * 输入：【数据】一条已发布版本（release.confirmedAt 落账、无 stability 落盘的存量形态）与一条
 * 未发布版本（看板仅待接受条目，服务端首读判定为稳定）；【操作】分别打开两条版本的基本信息页签读徽标。
 * 预期 1：已发布版本徽标文本恰为「版本稳定」（当前实现为「版本稳定，可以准备发布」，红灯）。
 * 预期 2（不变量）：未发布稳定版本维持「版本稳定，可以准备发布」，不受本单影响。
 * 单号：BUG-20261218-014
 */
test('SC-01 已发布版本稳定性显示版本稳定', async function testReleasedStabilityShowsStableOnly(t) {
  const f = await i_openBuild(t, {
    versions: [RELEASED_VERSION, DRAFT_VERSION],
    ...i_boardData({ items: [i_item(1, { status: 'submitted' })] }),
  });
  // 输入：选中已发布版本，等详情区换成该版本内容后进基本信息页签
  await f.page.locator(`[data-ver-id="${RELEASED_VERSION.id}"]`).click();
  await f.page.locator('#buildView .rel-detail').getByText('2.0.2').first().waitFor();
  await f_waitInfoReady(f);
  // 基线：版本处于已发布形态，确认红灯点落在稳定性徽标上
  const detail = await f.page.locator('#buildView .rel-detail').innerText();
  assert.ok(detail.includes('已发布'), `基线：版本应为已发布形态，实得片段：${detail.slice(0, 300)}`);
  // 预期 1：徽标文本恰为「版本稳定」，不带「可以准备发布」的下一步措辞
  const chip = await f_stabilityChipText(f);
  assert.equal(chip, '版本稳定', `已发布版本的稳定性徽标应显示「版本稳定」，实得：${chip}`);
  // 预期 2（不变量）：切到未发布稳定版本，全文案维持不变
  await f.page.locator(`[data-ver-id="${DRAFT_VERSION.id}"]`).click();
  await f.page.locator('#buildView .rel-detail').getByText('9.9.9').first().waitFor();
  const draftChip = await f_stabilityChipText(f);
  assert.equal(draftChip, '版本稳定，可以准备发布', `未发布稳定版本的文案应维持「版本稳定，可以准备发布」，实得：${draftChip}`);
});

/** 场景：已发布版本不再显示发布前判定说明，未发布版本保留（EXPECT-02）。
 * 输入：【数据】同 SC-01（已发布版本 + 未发布稳定版本）；【操作】分别打开两条版本的基本信息页签查说明段。
 * 预期 1：已发布版本的基本信息页签不含「稳定性随条目状态变化…」说明段（当前实现无条件渲染，红灯）；
 * 「版本稳定性」字段与「变更记录」区块保留。
 * 预期 2（不变量）：未发布版本的判定说明保留。
 * 单号：BUG-20261218-014
 */
test('SC-02 已发布版本不再显示发布前判定说明', async function testReleasedHidesPreReleaseStabilityNote(t) {
  const f = await i_openBuild(t, {
    versions: [RELEASED_VERSION, DRAFT_VERSION],
    ...i_boardData({ items: [i_item(1, { status: 'submitted' })] }),
  });
  await f.page.locator(`[data-ver-id="${RELEASED_VERSION.id}"]`).click();
  await f.page.locator('#buildView .rel-detail').getByText('2.0.2').first().waitFor();
  await f_waitInfoReady(f);
  // 基线：稳定性字段与变更记录区块保留（只隐藏说明段，不删字段内容）
  const detail = await f.page.locator('#buildView .rel-detail').innerText();
  assert.ok(detail.includes('版本稳定性'), `基线：版本稳定性字段应保留，实得片段：${detail.slice(0, 300)}`);
  assert.ok(detail.includes('变更记录'), `基线：变更记录区块应保留，实得片段：${detail.slice(0, 300)}`);
  // 预期 1：发布前判定说明不再出现在已发布版本
  assert.ok(!detail.includes('稳定性随条目状态变化'), `已发布版本不应再显示发布前判定说明，实得片段：${detail.slice(0, 300)}`);
  // 预期 2（不变量）：切到未发布版本，判定说明保留
  await f.page.locator(`[data-ver-id="${DRAFT_VERSION.id}"]`).click();
  await f.page.locator('#buildView .rel-detail').getByText('9.9.9').first().waitFor();
  const draftText = await f.page.locator('#buildView .rel-detail').innerText();
  assert.ok(draftText.includes('稳定性随条目状态变化'), `未发布版本的发布前判定说明应保留，实得片段：${draftText.slice(0, 300)}`);
});

/** 场景：英文界面下已发布版本的稳定性显示新词条「Version is stable」（EXPECT-04，中英同步）。
 * 输入：【数据】一条已发布版本（存量形态）；【操作】打开基本信息页签后经顶栏 #btnLang 切到英文再读徽标。
 * 预期：稳定性徽标文本恰为「Version is stable」——当前词典只有旧全文案词条，英文显示
 * 「Version is stable — ready to prepare the release」，红灯。
 * 单号：BUG-20261218-014
 */
test('SC-03 英文界面已发布稳定性同步英文词条', async function testReleasedStabilityEnglishEntry(t) {
  const f = await i_openBuild(t, { versions: [RELEASED_VERSION] });
  await f_waitInfoReady(f);
  // 输入：切英文界面，等稳定性字段标签被译（基线：英文翻译已作用于本页签）
  await f.page.locator('#btnLang').click();
  await f.page.locator('#buildView .rel-detail').getByText('Release stability').waitFor();
  // 预期：徽标文本恰为新词条「Version is stable」（词典缺词条时会回退显示中文，同样不通过）
  const chip = await f_stabilityChipText(f, 'Release stability');
  assert.equal(chip, 'Version is stable', `英文界面已发布版本的稳定性徽标应为「Version is stable」，实得：${chip}`);
});
