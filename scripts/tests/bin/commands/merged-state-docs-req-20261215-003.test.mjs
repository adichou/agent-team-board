// REQ-20261215-003 「已合入」成为独立状态：随代码走的文档同步（SPEC-18）。仓库内的协作规则与
// 技能文档凡是描述状态机、「待测试」「已合入 / 未合入」的地方，随本单代码一起更新——AGENTS.md
// 中英文版、atb-req 主技能与收尾 / 批量规范、commands/ 命令说明。AGENTS 与 commands 属根层 /
// 命令层文档、不在 config 分区登记范围，沿 test-writing-skill-req-20261214-006 的先例放 bin
// 分区：经模拟 npm pack 生成真实分发包、读包内交付原文断言（环境边界走 litenvi-node 的 lite
// 门面）；不修改任何业务文件。行为未实现时给出的是断言红灯（ERR_ASSERTION）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';
import { i_packAtbSnapshot } from '../../lib/npm-atb-snapshot.mjs';

// 私有：装配测试世界并生成包快照，一次取齐本单要核对的交付文档原文；只做装配与读取，断言留在
// 各用例。AGENTS.md 中英文版不在 npm 发布清单里（根层协作文档），经 lite 门面按排除目录透传
// 直读仓库原文；skills 与 commands 随包交付，读包内原文。
function f_pack(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); });
  const packed = i_packAtbSnapshot();
  assert.equal(packed.result?.status, 0, `模拟 npm 应生成安装包：${packed.result?.stderr}`);
  const readPacked = (name) => {
    const text = packed.read(name);
    assert.ok(text != null, `分发包应包含 ${name}`);
    return text;
  };
  const readRepo = (rel) => liteFs.readFileSync(new URL(`../../../../${rel}`, import.meta.url), 'utf8');
  return {
    skill: readPacked('skills/atb-req/SKILL.md'),
    batch: readPacked('skills/atb-req/batch.md'),
    closeout: readPacked('skills/atb-req/closeout.md'),
    agentsZh: readRepo('AGENTS.md'),
    agentsEn: readRepo('AGENTS_en.md'),
    commandNames: Object.keys(packed.files).filter((name) => /^commands\/.+\.md$/.test(name)),
    commandTexts: Object.keys(packed.files).filter((name) => /^commands\/.+\.md$/.test(name)).map((name) => readPacked(name)),
  };
}

/** 场景：SPEC-18 atb-req 主技能与批量规范的状态机描述更新为新主干。
 * 输入：【文件】真实发布清单包内的 atb-req 主技能与批量规范。
 * 预期：两处状态机主干都写明 in-progress → merged → done（已合入介于开发中与已完成之间，
 * 进入已合入靠合回落账、进入已完成靠发布成功），不再出现「待测试中已合入」的推算式说法。
 * 单号：REQ-20261215-003。 */
test('SPEC-18-01 技能文档状态机写明已合入主干', function testSkillDocsDescribeMergedMainline(t) {
  const { skill, batch } = f_pack(t);
  // 预期 1：主技能的状态机图含 merged 段（当前主干仍是 in-progress ──▶ done，这里断言红灯）
  assert.match(skill, /in-progress[^`\n]*merged[^`\n]*done/, 'atb-req 主技能的状态机图应写明 merged 主干');
  // 预期 2：批量规范的状态机条目含 merged（当前为 submitted → … → in-progress → done，这里断言红灯）
  assert.match(batch, /in-progress\s*→\s*merged\s*→\s*done/, '批量规范的状态机描述应写明 merged 主干');
  // 预期 3：两份文档不再出现「待测试中已合入」的推算式说法（已合入由状态本身表达）
  assert.ok(!skill.includes('待测试中已合入'), '主技能不应再有「待测试中已合入」说法');
  assert.ok(!batch.includes('待测试中已合入'), '批量规范不应再有「待测试中已合入」说法');
});

/** 场景：SPEC-18 收尾规范与「待测试」退出口径同步。
 * 输入：【文件】包内 skills/atb-req/closeout.md（收尾规则）。
 * 预期：不再把「待测试」描述为看板形态（已上报未合入就是开发中），已合入按状态本身描述。
 * 单号：REQ-20261215-003。 */
test('SPEC-18-02 收尾规范同步已合入口径', function testCloseoutDocMatchesMergedWording(t) {
  const { closeout } = f_pack(t);
  // 预期 1：不再出现「待测试」说法（当前收尾规范多处用它描述看板形态，这里断言红灯）
  assert.ok(!closeout.includes('待测试'), '收尾规范不应再把「待测试」描述为看板形态');
  // 预期 2：已合入按独立状态描述（当前按「已合入 / 未合入」徽标口径描述，这里断言红灯）
  assert.match(closeout, /已合入/, '收尾规范应描述已合入状态');
});

/** 场景：SPEC-18 仓库协作规则（AGENTS.md 中英文版）与新状态机一致。
 * 输入：【文件】包内 AGENTS.md 与 AGENTS_en.md。
 * 预期：中文版不再出现「待测试」且写明 merged 标识；英文版不再用 Ready-for-Test 描述状态且
 * 写明 merged 状态名。
 * 单号：REQ-20261215-003。 */
test('SPEC-18-03 仓库协作规则与已合入状态一致', function testAgentsDocsMatchMergedState(t) {
  const { agentsZh, agentsEn } = f_pack(t);
  // 预期 1：中文版不再出现「待测试」（当前有 4 处，这里断言红灯）
  assert.ok(!agentsZh.includes('待测试'), 'AGENTS.md 不应再出现「待测试」状态说法');
  // 预期 2：中文版写明已合入的内部标识 merged（当前未写，这里断言红灯）
  assert.match(agentsZh, /merged/, 'AGENTS.md 应写明已合入的内部标识 merged');
  // 预期 3：英文版不再用 Ready-for-Test 描述状态（当前多处，这里断言红灯）
  assert.ok(!/Ready-for-Test/.test(agentsEn), 'AGENTS_en.md 不应再用 Ready-for-Test 描述状态');
  // 预期 4：英文版写明 Merged 状态名（当前仅作普通动词使用，这里断言红灯）
  assert.match(agentsEn, /`merged`|Merged status|status .*Merged/, 'AGENTS_en.md 应写明 Merged 状态名');
});

/** 场景：SPEC-18 commands/ 下的命令说明与新状态机一致。
 * 输入：【文件】包内 commands/ 目录全部 markdown 说明。
 * 预期：不再出现「待测试」说法（已上报未合入就是开发中）。
 * 单号：REQ-20261215-003。 */
test('SPEC-18-04 命令说明无待测试残留', function testCommandDocsHaveNoTestingWording(t) {
  const { commandNames, commandTexts } = f_pack(t);
  assert.ok(commandNames.length > 0, '分发包应包含 commands/ 命令说明');
  const offenders = commandNames.filter((name, index) => commandTexts[index].includes('待测试'));
  // 预期：无「待测试」残留（当前 board.md / dev.md 有 4 处，这里断言红灯）
  assert.deepEqual(offenders, [], `命令说明不应再有「待测试」说法：${offenders.join('、')}`);
});
