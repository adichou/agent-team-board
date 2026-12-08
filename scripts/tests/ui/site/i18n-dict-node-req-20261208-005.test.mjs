// i18n 词典与翻译引擎的 Node 层数据用例（REQ-20261208-005 决定三迁移）：直接加载页面 i18n 层
//（scripts/web/i18n.js，经 scripts/tests/lib/i18n-page-script.mjs 的显式 Node 契约导入），
// 不再经界面测试的 window.ATBI18N。迁移来源与对应关系：
//   ① 词典登记完整性审计迁自 scripts/tests/ui/tasks/test-loop-panel-req-20260908-024.test.mjs
//     「8.8 AI 测试分区文案中英文同步」预期 5（单号 REQ-20260908-024），词条清单逐条对应；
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
 * 场景：AI 测试分区新增中文文案在词典里都有英文词条（静态精确或动态插值）——词典登记完整性审计，
 * 从界面用例「8.8 AI 测试分区文案中英文同步」预期 5 迁入（词条清单逐条对应，REQ-20261208-005 决定三）。
 * 输入：页面 i18n 层词典（Node 侧直接读取，真实数据）；静态与动态词条清单见用例体。
 * 预期：清单里每个静态键都登记在 EN、每个动态键都登记在 EN_DYNAMIC，缺失清单为空。
 * 单号：REQ-20260908-024（断言迁自 ui/tasks/test-loop-panel-req-20260908-024.test.mjs 8.8 预期 5）
 */
test('i18n 词典登记完整性（AI 测试分区词条清单）', async function test_i18n_词典登记完整性_AI_测试分区词条清单(t) {
  // 输入：真实页面装配（ui 分区入口）+ 页面 i18n 层词典
  await i_openBoard(t, i_boardData());
  const { EN, EN_DYNAMIC } = i_pageI18n()._dict;
  const keys = [
    'AI 测试', '▶ AI 测试', 'AI 测试 loop', '已用时长', '可领', '新用例', '绿', '红', '新增用例', '合回', '流转', '已合回', '合回待补做', '无合回步骤',
    '已退回已计划', '停在待测试', '退回失败', '等待子代理回执', '等待合回补做', '已开始一轮：等待调度会话领取', '终止 AI 测试任务？', 'AI 测试面板加载中…',
    '复制调度提示词并开始一轮（子代理以 QA 身份只补用例、不改业务实现）', '复制调度提示词，粘贴到任意 Agent 会话即可开始领取',
    '点击跳到任务页「AI 测试」分区：AI 测试给待测试条目只补用例，与勾选无关', '暂无待测试条目：条目开发上报后进入待测试队列',
    '（空，等待条目开发上报）', '暂无待测试条目：开发上报后的条目会自动进入队列。', // REQ-20261207-002：搜索不再过滤待测试队列，「没有匹配的待测试条目，清空搜索恢复。」随过滤取消退出词典清单
    '任务已人工终止：停止派发后续项；在途子代理请在对应子代理会话人工停止；之后可以再点「开始」开新一轮。',
    '本轮待测试队列已处理完毕：可再点「开始」开新一轮（运行中新上报的条目会重新进入队列）。',
    'AI 测试只补用例、不改业务实现：新用例有红灯时，合回后条目自动退回「已计划」交 AI 开发修正；全绿则停在「待测试」等人工确认完成。',
    '确认后停止派发后续项：不再领取下一项，本轮全部处理记录保留；在途测试不受影响（子代理仍可交回执，新用例照常核验、合回）。在途子代理需在对应 Agent 会话人工停止。之后可以再点「开始」开新一轮。',
    '当前没有待测试条目：条目开发上报（atb report）后进入待测试队列',
    '当前没有待测试条目：有条目的新用例已核验通过、合回等待定时测试结束后自动补做',
    '已有进行中的任务：同一时间只有一轮执行（在途运行未收尾：等待子代理交回执；要在新会话继续本轮请点「复制调度提示词」，要重新开一轮请先「终止本轮」）',
    '已有进行中的任务：同一时间只有一轮执行（本轮已开始、等待调度会话领取；要在新会话继续本轮请点「复制调度提示词」，要重新开一轮请先「终止本轮」）',
  ];
  const dynamicKeys = [
    'AI 测试面板读取失败：◇', 'AI 测试面板刷新失败：◇（显示的是上一次读取的结果）', '绿 ◇ / 红 ◇', '待测试队列（可领 ◇ 项）', '另有 ◇ 项暂不可领取',
    '子代理模式（提示词通用，任意 Agent 会话可执行） · 开始 ◇',
    '✓ AI 测试任务已创建、提示词已复制，请在当前项目的 Agent 会话粘贴发送（待测试候选 ◇；状态：待启动）', '✓ 已终止 AI 测试任务：◇',
    '当前没有待测试条目：暂不可领取——◇',
    '待测试队列（按上报时间最旧优先）：◇——运行中新上报的条目自动进入队列。AI 测试以 QA 身份对待测试条目只补用例：对照规格补缺、头脑风暴补路径分支，红灯就是找到的问题。开始即开一轮：复制调度提示词并粘贴进 Agent 会话，子代理会一直领取到队列取空（复制成功 ≠ 执行中，登记运行后才算执行中）。',
  ];
  const missing = [
    ...keys.filter((key) => !Object.hasOwn(EN, key)).map((key) => `静态：${key}`),
    ...dynamicKeys.filter((key) => !Object.hasOwn(EN_DYNAMIC, key)).map((key) => `动态：${key}`),
  ];
  // 预期 1：清单内词条零缺失（静态键在 EN、动态键在 EN_DYNAMIC）
  assert.deepEqual(missing, [], `新增文案都应有英文词条：${missing.join('；')}`);
});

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
