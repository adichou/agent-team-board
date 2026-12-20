// BUG-20261217-006 的用例（bin/commands 分区）：技术栈接入指南（skills/references/stack-support.md）
// 随 npm 包分发，却把看板条目的完整单号与未随插件分发的个人技能名写进了正文，触发两道既有打包
// 门禁红灯（SC-PACK-01 打包 skills 文档全文无单号；swift-tech-refs SC-03 发布包不含 ut-swift 引用）。
// 覆盖面：指南全文不含完整条目单号（REQ-/BUG- + 8 位日期 + 3 位序号，与门禁同一口径）、全文不含
// ut-swift 字样；去单号改写后接入维护规则与技能分发教训的教训内容保留（防整段删除式假修复）。
// 分区依据：沿 stack-support-doc-req-20261216-002 的先例放 bin 分区——references 文档不在 config
// 分区登记范围（约定守护名只登记 skills/<name>/SKILL.md）；经模拟 npm pack 生成的真实分发包读取
// 交付原文断言（package.json files 清单实际收集的发布内容，与门禁扫描面一致）。环境边界走
// litenvi-node 的 lite 门面；不修改任何业务文件。本单实现前两例为红灯：当前指南正文带 12 行
// 完整单号与 1 处 ut-swift 引用。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

const f_DOC = 'skills/references/stack-support.md';
const f_TITLE = '# 技术栈接入指南：如何让 ATB 支持一门新语言（TS / Java / Swift）';

// 私有：装配测试世界并生成包快照，取包内技术栈接入指南正文；只做装配与读取，断言留在各用例。
function f_pack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  const packed = i_packAtbSnapshot();
  return { ...packed, doc: packed.report ? packed.read(f_DOC) : '' };
}

// 私有：找出一篇文本里所有完整条目单号命中的行，返回「行号：命中编号」清单；无命中返回空数组。
// 与打包门禁（package.test.mjs SC-PACK-01）同一口径：只认完整编号（REQ-/BUG- + 8 位日期 + 3 位
// 序号），不误伤 <REQ-ID>、REQ-/BUG- 等占位写法。
function f_idHits(text) {
  const hits = [];
  for (const [index, line] of String(text ?? '').split('\n').entries()) {
    const found = line.match(/\b(?:REQ|BUG)-\d{8}-\d{3}\b/g);
    if (found) hits.push(`第${index + 1}行 ${found.join('、')}：${line.trim().slice(0, 60)}`);
  }
  return hits;
}

/** 场景：SC-01 技术栈接入指南全文不含完整条目单号，且接入维护规则保留。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack 生成发布快照，取包内指南全文逐行检索。
 * 预期：打包成功且包内指南存在；全文不含完整条目单号（与打包门禁同一口径，只认完整编号）；
 * 「每接入一门语言须同步更新」的维护规则表述保留——去单号是改写措辞，不是删掉接入要做的事。
 * 单号：BUG-20261217-006。
 */
test('SC-01 技术栈接入指南全文不含完整条目单号', function testStackSupportDocHasNoCompleteItemIds(t) {
  // 输入：经模拟 npm 生成的包内指南正文（真实交付原文）。
  const { result, doc } = f_pack(t);

  // 预期 1 前置：打包成功且包内存在指南正文（先确认读的是交付原文）。
  assert.equal(result.status, 0, `模拟 npm 应生成发布包：${result.stderr}`);
  assert.ok(doc.includes(f_TITLE), `发布包应包含技术栈接入指南正文（${f_DOC}）`);
  // 预期 1：全文不含完整条目单号（登记时 12 行命中，红灯；修复后应清零）。
  const hits = f_idHits(doc);
  assert.deepEqual(hits, [], `指南全文不应出现完整条目单号（随包分发，与打包门禁同口径），命中 ${hits.length} 行：\n${hits.join('\n')}`);
  // 预期 2：去单号不吞维护规则——接入新语言须同步更新对应章节的表述仍在。
  assert.match(doc, /每接入一门语言[^\n]*同步更新/, '指南应保留「每接入一门语言须同步更新」的维护规则');
});

/** 场景：SC-02 技术栈接入指南全文不含未随插件分发的 ut-swift 技能字样，且技能分发教训保留。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack 生成发布快照，取包内指南全文检索。
 * 预期：全文不含 ut-swift 字样（大小写不敏感检索——它是作者机器上的个人技能名，不随插件分发，
 * 教训里应改用不带名字的说法）；「技能与文档只引用随插件分发的内容」的教训句保留。
 * 单号：BUG-20261217-006。
 */
test('SC-02 技术栈接入指南全文不含 ut-swift 字样', function testStackSupportDocDropsUnpublishedSkillName(t) {
  // 输入：经模拟 npm 生成的包内指南正文（真实交付原文）。
  const { result, doc } = f_pack(t);
  assert.equal(result.status, 0, `模拟 npm 应生成发布包：${result.stderr}`);

  // 预期 1：全文不含 ut-swift 字样（登记时教训三正文命中 1 处，红灯；修复后应清零）。
  assert.doesNotMatch(doc, /ut-swift/i, '指南全文不应出现未随插件分发的 ut-swift 技能字样');
  // 预期 2：教训句保留——改用不带名字的说法后，教训内容仍在。
  assert.match(doc, /技能与文档只引用随插件分发的内容/, '指南应保留「技能与文档只引用随插件分发的内容」的教训');
});
