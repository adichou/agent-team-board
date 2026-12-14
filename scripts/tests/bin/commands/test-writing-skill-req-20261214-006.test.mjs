// 覆盖面：通用测试写作参考（skills/references/test-writing.md）断言规则区新增两条要求的守护——
// 文案断言不绑整句（SC-01）、单用例 2 秒耗时约束（SC-02）（REQ-20261214-006）。
// references 文档不在 config 分区登记范围（约定守护名只登记 skills/<name>/SKILL.md），沿
// test-comments-skill-req-20261204-003 的先例放 bin 分区：经模拟 npm 生成的真实分发包读取交付原文
// 断言，环境边界走 litenvi-node 的 lite 门面；不修改任何业务文件。
// 分析阶段红灯登记：三条要求尚未写入规范正文，实现前本文件两条用例应失败。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

const f_DOC = 'skills/references/test-writing.md';
const f_TITLE = '# 测试写作通用参考';

// 私有：装配测试世界并生成包快照，取包内通用测试写作参考正文；只做装配与读取，断言留在各用例。
function f_pack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); liteFs.t_unmock(); });
  const packed = i_packAtbSnapshot();
  return { ...packed, doc: packed.report ? packed.read(f_DOC) : '' };
}

/**
 * 场景：SC-01 分发包中的通用测试写作参考写明文案断言纪律（从交付原文验证）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：包内 skills/references/test-writing.md 写明——改用户可见文案前先查所有断言这段文案的用例；
 * 断言匹配稳定的关键词或结构，不绑定整句文案。
 * 单号：REQ-20261214-006
 */
test('SC-01 通用测试写作参考写明文案断言纪律', function testWritingSkillRequiresTextAssertionDiscipline(t) {
  // 输入：经模拟 npm 生成的包内通用测试写作参考正文。
  const { result, doc } = f_pack(t);

  // 预期 1：打包成功且包内存在通用测试写作参考正文（先确认读的是交付原文）。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  assert.ok(doc.includes(f_TITLE), `分发包应包含通用测试写作参考正文（${f_DOC}）`);

  // 预期 2：改用户可见文案前，先查出所有断言这段文案的用例。
  assert.match(doc, /改用户可见文案前[\s\S]{0,40}先查/, '通用规范应写明改用户可见文案前先查断言用例');
  assert.match(doc, /断言这段文案的用例/, '通用规范应写明清点所有断言这段文案的用例');

  // 预期 3：断言匹配稳定的关键词或结构，不绑定整句文案。
  assert.match(doc, /稳定的关键词或结构/, '通用规范应写明断言锚定稳定的关键词或结构');
  assert.match(doc, /不绑定整句/, '通用规范应写明断言不绑定整句文案');
});

/**
 * 场景：SC-02 分发包中的通用测试写作参考写明单用例耗时约束（从交付原文验证）。
 * 输入：【文件】真实发布清单；【命令】模拟 npm pack。
 * 预期：包内 skills/references/test-writing.md 写明——每个测试用例应在 2 秒内执行完；
 * 不写靠放宽耗时阈值才能通过的用例。
 * 单号：REQ-20261214-006
 */
test('SC-02 通用测试写作参考写明单用例耗时约束', function testWritingSkillLimitsSingleCaseDuration(t) {
  // 输入：经模拟 npm 生成的包内通用测试写作参考正文。
  const { result, doc } = f_pack(t);

  // 预期 1：打包成功且包内存在通用测试写作参考正文（先确认读的是交付原文）。
  assert.equal(result.status, 0, `模拟 npm 应生成安装包：${result.stderr}`);
  assert.ok(doc.includes(f_TITLE), `分发包应包含通用测试写作参考正文（${f_DOC}）`);

  // 预期 2：每个测试用例应在 2 秒内执行完。
  assert.match(doc, /每个测试用例[\s\S]{0,20}2\s*秒内执行完/, '通用规范应写明每个测试用例应在 2 秒内执行完');

  // 预期 3：不写靠放宽耗时阈值才能通过的用例。
  assert.match(doc, /放宽耗时阈值/, '通用规范应写明不靠放宽耗时阈值换取通过');
});
