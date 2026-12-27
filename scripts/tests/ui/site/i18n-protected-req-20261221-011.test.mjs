// REQ-20261221-011 红灯用例（SPEC-06）：本单新增界面固定文案「受保护」「只看受保护」按仓库
// 约定登记进 scripts/web/i18n.js 词典（中文原文为键、静态精确英文译文），切英文界面时正确
// 翻译。真实词典黑盒：i_pageI18n 显式 Node 契约加载页面 i18n 层（与 i18n-dict-node 同一形态），
// 用最小文本节点驱动真实 translateTree，不用局部假词典凑断言。两词条尚未登记（当前实现里
// 没有受保护徽标与筛选开关），切英文后原文原样返回，登记用例当前红灯是预期（断言失败均为
// ERR_ASSERTION，非加载或等待错误）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_boardData } from '../../lib/lite-board.mjs';
import { i_pageI18n } from '../../lib/i18n-page-script.mjs';

// 私有：构造引擎可消费的最小文本节点对象。
function f_textNode(text) {
  return { nodeType: 3, nodeValue: text };
}

/** 场景：SPEC-06 本单新增界面固定文案中英文同步——「受保护」（检视弹层受保护徽标与清单
 * 对比受保护徽标）、「只看受保护」（清单对比筛选开关）登记词典后，英文界面分别显示对应
 * 英文；切回中文还原。
 * 输入：页面 i18n 层真实引擎与真实词典；两条词条各放一段独立文本。
 * 预期：切英文后「受保护」译为 Protected、「只看受保护」译为 Protected only（当前词典未
 * 登记，原文原样返回，红灯）。
 * 预期 2：切回中文逐条还原原文。
 * 单号：REQ-20261221-011
 */
test('SC-07 新增受保护文案中英文同步', async function testProtectedUiCopyI18nSync(t) {
  // 输入：真实页面装配（ui 分区入口）；引擎与词典取页面真实实现
  await i_openBoard(t, i_boardData());
  const i18n = i_pageI18n();
  const prev = i18n.getLang();
  try {
    const nodeBadge = f_textNode('受保护');
    const nodeToggle = f_textNode('只看受保护');
    // 预期 1：切英文后两词条按词典静态精确翻译（当前未登记，红灯）。
    i18n.setLang('en');
    i18n.translateTree({ nodeType: 1, tagName: 'span', childNodes: [nodeBadge, nodeToggle], getAttribute: () => null, setAttribute: () => {} });
    assert.equal(nodeBadge.nodeValue, 'Protected', `「受保护」徽标切英文应译为 Protected，实际：${nodeBadge.nodeValue}`);
    assert.equal(nodeToggle.nodeValue, 'Protected only', `「只看受保护」开关切英文应译为 Protected only，实际：${nodeToggle.nodeValue}`);
    // 预期 2：切回中文逐条还原原文。
    i18n.setLang('zh');
    i18n.translateTree({ nodeType: 1, tagName: 'span', childNodes: [nodeBadge, nodeToggle], getAttribute: () => null, setAttribute: () => {} });
    assert.equal(nodeBadge.nodeValue, '受保护', `「受保护」切回中文应还原，实际：${nodeBadge.nodeValue}`);
    assert.equal(nodeToggle.nodeValue, '只看受保护', `「只看受保护」切回中文应还原，实际：${nodeToggle.nodeValue}`);
  } finally {
    i18n.applyLang(prev); // 语言状态是模块级单例：随例还原
  }
});
