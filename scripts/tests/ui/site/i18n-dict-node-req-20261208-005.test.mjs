// i18n 词典与翻译引擎的 Node 层数据用例（REQ-20261208-005 决定三迁移）：直接加载页面 i18n 层
//（scripts/web/i18n.js，经 scripts/tests/lib/i18n-page-script.mjs 的显式 Node 契约导入），
// 不再经界面测试的 window.ATBI18N。迁移来源与对应关系：
//   ① 词典登记完整性审计曾迁自 test-loop-panel「8.8 AI 测试分区文案中英文同步」（REQ-20260908-024）；
//     「AI 测试分区词条清单」一例随 AI 测试功能下线取消（REQ-20261210-011，词条清单的审计对象
//     随功能下线移除，页面无 AI 测试文案由 ui/tasks/ai-testing-offline-req-20261210-011 承接）；
//   ② SC-BUG-004-09（原文记录过期退回词典反查）、SC-BUG-004-10（同值词条逐条往返）、
//     SC-BUG-004-11（尾随空格词条往返）迁自 scripts/tests/ui/site/site-i18n-bug-20261205-004.test.mjs
//     （单号 BUG-20261205-004），组合与断言逐条对应。
// 引擎用例在 Node 里以最小文本节点/元素对象驱动真实 translateTree（该引擎只消费 nodeType /
// tagName / childNodes / nodeValue / getAttribute / setAttribute 这组节点接口，见 i18n.js 实现），
// 词典、反查与记录逻辑全部是页面真实实现。分区说明：页面 i18n 层不是登记配置、本包无 exports 面，
// 数据用例按分区规则落在 ui 分区（每例经 atb serve 启动并进入看板首页），数据访问全部在 Node 侧。
// 语言状态是模块级单例：每例记录进入前语言并在 finally 还原，避免串例。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_openBoard, i_boardData } from '../../lib/lite-board.mjs';
import { i_pageI18n } from '../../lib/i18n-page-script.mjs';

// 私有：构造引擎可消费的最小元素对象。
function f_element(tagName, children = [], attrs = {}) {
  const attributes = new Map(Object.entries(attrs));
  return {
    nodeType: 1,
    tagName,
    childNodes: children,
    getAttribute: (name) => (attributes.has(name) ? attributes.get(name) : null),
    setAttribute: (name, value) => { attributes.set(name, String(value)); },
  };
}

// 私有：构造引擎可消费的最小文本节点对象。
function f_textNode(text) {
  return { nodeType: 3, nodeValue: text };
}

/**
 * 场景：翻译时记下的原文已经过期（英文态下该段文字被界面改写成别的英文），切回中文不拿过期记录
 * 覆盖，退回词典反查；没被翻译过的用户内容不留记录——引擎行为迁自
 * ui/site/site-i18n-bug-20261205-004.test.mjs SC-BUG-004-09（REQ-20261208-005 决定三）。
 * 输入：页面 i18n 层真实引擎与真实词典；最小元素对象上一段「 待接受 」、一段用户内容「需求 9 的原始描述」。
 * 预期：切英文「待接受 」变「 Pending 」（首尾空白保留）且用户内容不译；英文态把该段改写成
 * 「Running」再翻不改写；切回中文按词典反查得到「运行中」而非过期记录「待接受」，用户内容原样。
 * 单号：BUG-20261205-004（断言迁自 ui/site/site-i18n-bug-20261205-004.test.mjs SC-BUG-004-09）
 */
test('i18n 原文记录过期时退回词典反查（迁 SC-BUG-004-09）', async function test_i18n_原文记录过期时退回词典反查(t) {
  // 输入：真实页面装配（ui 分区入口）；引擎与词典取页面真实实现
  await i_openBoard(t, i_boardData());
  const i18n = i_pageI18n();
  const prev = i18n.getLang();
  try {
    // 输入：一段「 待接受 」词条文本 + 一段用户内容
    const spanA = f_textNode(' 待接受 ');
    const spanB = f_textNode('需求 9 的原始描述');
    const box = f_element('div', [f_element('span', [spanA]), f_element('span', [spanB])]);
    const out = {};
    i18n.setLang('en'); i18n.translateTree(box);
    out.en1 = [spanA.nodeValue, spanB.nodeValue];
    // 英文态下界面把 a 改写成另一段英文（记录「待接受」从此过期），b 保持用户内容
    spanA.nodeValue = 'Running';
    i18n.translateTree(box);
    out.en2 = spanA.nodeValue;
    i18n.setLang('zh'); i18n.translateTree(box);
    out.zh = [spanA.nodeValue, spanB.nodeValue];
    // 预期 1：切英文时「待接受 」变 Pending（首尾空白保留），用户内容不译
    assert.deepEqual(out.en1, [' Pending ', '需求 9 的原始描述'], 'BUG-20261205-004 SC-09：切英文');
    // 预期 2：英文态再翻一次不改写
    assert.equal(out.en2, 'Running', 'BUG-20261205-004 SC-09：英文态重翻');
    // 预期 3：切回中文按词典反查得到「运行中」，不被过期记录改回「待接受」；用户内容原样
    assert.deepEqual(out.zh, ['运行中', '需求 9 的原始描述'], 'BUG-20261205-004 SC-09：过期记录不应覆盖当前文字');
  } finally {
    i18n.applyLang(prev); // 语言状态是模块级单例：随例还原
  }
});

/**
 * 场景：词典里译成同一英文的全部中文词条（Pending / Running / Version 等 15 组，每组列出该英文值
 * 当前全部中文词条；BUG-20261207-003 统一口径把阶段行名词条「汇总结果 → Summary」替换为
 * 「本轮结论 → Final result」后，「摘要」单独成组、「本轮结论」为新组），各自单独往返后都还原成
 * 各自原文——修复只对「待接受」有效、或反查词典的固定兜底值写死，都会在这里失败。引擎行为迁自
 * ui/site/site-i18n-bug-20261205-004.test.mjs SC-BUG-004-10（REQ-20261208-005 决定三）。
 * 输入：页面 i18n 层真实引擎与真实词典；15 组词条各放一段独立文本。
 * 预期：切英文后每条都是该组的英文；切回中文后每条是各自原文。
 * 单号：BUG-20261205-004（断言迁自 ui/site/site-i18n-bug-20261205-004.test.mjs SC-BUG-004-10）
 */
test('i18n 同值词条逐条往返还原各自原文（迁 SC-BUG-004-10）', async function test_i18n_同值词条逐条往返还原各自原文(t) {
  // 输入：真实页面装配（ui 分区入口）；引擎与词典取页面真实实现；15 组词条（每组 = 同一英文值的全部中文词条）
  await i_openBoard(t, i_boardData());
  const i18n = i_pageI18n();
  const prev = i18n.getLang();
  try {
    const groups = [
      [['强制收尾', '确认强制收尾'], 'Force close out'], [['原因（必填）', '解除原因（必填）'], 'Reason (required)'],
      [['收尾中…', '收口处理中…'], 'Closing out…'], [['开始', '启动'], 'Start'], [['确认解除', '确认发布'], 'Confirm release'],
      [['在途', '进行中'], 'In progress'], [['读取中…', '正在读取…'], 'Reading…'], [['版本', '版本号'], 'Version'],
      [['待接受', '等待中'], 'Pending'], [['执行中', '运行中'], 'Running'], [['摘要'], 'Summary'],
      [['未知', '无法判断'], 'Unknown'], [['检测中', '核对中'], 'Checking'], [['回看输出', '查看输出'], 'View output'],
      [['本轮结论'], 'Final result'],
    ];
    const nodes = [];
    const box = f_element('div', []);
    for (const [zhs, en] of groups) {
      for (const zh of zhs) {
        const textNode = f_textNode(zh);
        box.childNodes.push(f_element('span', [textNode]));
        nodes.push({ zh, en, node: textNode });
      }
    }
    i18n.setLang('en'); i18n.translateTree(box);
    const enTexts = nodes.map(n => n.node.nodeValue);
    i18n.setLang('zh'); i18n.translateTree(box);
    const zhTexts = nodes.map(n => n.node.nodeValue);
    // 预期 1：切英文后每条都是该组的英文
    const expectedEn = groups.flatMap(([zhs, en]) => zhs.map(() => en));
    assert.deepEqual(enTexts, expectedEn, 'BUG-20261205-004 SC-10：同值词条切英文');
    // 预期 2：切回中文后每条是各自原文
    const expectedZh = groups.flatMap(([zhs]) => zhs);
    assert.deepEqual(zhTexts, expectedZh, 'BUG-20261205-004 SC-10：同值词条切回中文应逐条还原');
  } finally {
    i18n.applyLang(prev); // 语言状态是模块级单例：随例还原
  }
});

/**
 * 场景：英文值带尾随空格的词条（「当前分支：」→ Current branch: ）往返不留残段，空格位置不变。
 * 引擎行为迁自 ui/site/site-i18n-bug-20261205-004.test.mjs SC-BUG-004-11（REQ-20261208-005 决定三）。
 * 输入：页面 i18n 层真实引擎与真实词典；「当前分支：」单独一段。
 * 预期：切英文为「Current branch: 」（尾随空格在）；英文态重翻不变；切回中文还原「当前分支：」。
 * 单号：BUG-20261205-004（断言迁自 ui/site/site-i18n-bug-20261205-004.test.mjs SC-BUG-004-11）
 */
test('i18n 尾随空格词条往返不留残段（迁 SC-BUG-004-11）', async function test_i18n_尾随空格词条往返不留残段(t) {
  // 输入：真实页面装配（ui 分区入口）；引擎与词典取页面真实实现
  await i_openBoard(t, i_boardData());
  const i18n = i_pageI18n();
  const prev = i18n.getLang();
  try {
    const textNode = f_textNode('当前分支：');
    const box = f_element('div', [f_element('span', [textNode])]);
    const out = {};
    i18n.setLang('en'); i18n.translateTree(box);
    out.en = textNode.nodeValue;
    // 英文态下界面又渲染一次（观察者会再翻一遍同一节点）
    i18n.translateTree(box);
    out.enAgain = textNode.nodeValue;
    i18n.setLang('zh'); i18n.translateTree(box);
    out.zh = textNode.nodeValue;
    // 预期 1：英文带尾随空格，重翻不变
    assert.equal(out.en, 'Current branch: ', 'BUG-20261205-004 SC-11：切英文');
    assert.equal(out.enAgain, 'Current branch: ', 'BUG-20261205-004 SC-11：英文态重翻');
    // 预期 2：切回中文还原
    assert.equal(out.zh, '当前分支：', 'BUG-20261205-004 SC-11：切回中文应还原');
  } finally {
    i18n.applyLang(prev); // 语言状态是模块级单例：随例还原
  }
});
