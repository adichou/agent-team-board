// REQ-20261211-010 技能重组的用例（bin/agent 分区）：每例先经 mock agent 的宿主命令通道驱动真实
// atb 入口（help / loop prompt / refine next / skillscheck start），再核对随插件分发的技能与命令
// 交付物。覆盖面：三技能改名与引用同步、目录结构（core/v1/v2/tech、references/）、atb-req 承载
// ATB 流程规则与配套文件、v1/v2/core 内容划分、references 条件表述与 test-writing 抽取、-ext 扩展
// 指引、description 入口词、命令与 AGENTS.md 的过时表述修正、清理项；提示词按判定给技能文件路径；
// 发版技能核对检测范围覆盖 references/ 且保留排除行为。
// 说明：config 分区的约定守护文件（config/<技能名>.test.mjs）按技能目录存在性在 lint 时登记，
// 新名守护文件须随本单实现一起由 skills/agent-team-board.test.mjs、litenvi-dev.test.mjs 改名迁建
// （见条目 test-cases.md 用例影响表）；本文件承担实现前的红灯登记。本单实现前登记用例为红灯。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_createMockAgent, i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';

const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

/** 输入：装配真实 atb 入口并驱动一次 help（bin 分区入口证据），返回 agent 供后续命令使用。 */
async function f_entry(t) {
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: i_MOCK_PROJECT_ROOT });
  t.after(() => { liteChildProcess.t_unmock(); liteProcess.t_unmock(); });
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const helped = await agent.run(['help']);
  assert.equal(helped.code, 0, `真实入口 atb help 应执行成功：${helped.err}`);
  return agent;
}

/** 输入：读仓库真实文件，缺失返回 null（由用例断言存在性，不用异常充当红灯）。 */
function f_read(rel) {
  try {
    return liteFs.readFileSync(path.join(f_ROOT, rel), 'utf8');
  } catch {
    return null;
  }
}

/** 输入：判断仓库真实路径是否存在（软链接按链接本体判断）。 */
function f_exists(rel) {
  return liteFs.existsSync(path.join(f_ROOT, rel));
}

/** 输入：递归拼接技能目录下全部 .md 正文（重组后规则分散在多份文件，按目录整体交付口径核对）。 */
function f_skillText(dir) {
  let names = [];
  try {
    names = liteFs.readdirSync(path.join(f_ROOT, dir), { recursive: true });
  } catch {
    return '';
  }
  return names
    .map((name) => String(name).split(path.sep).join('/'))
    .filter((name) => name.toLowerCase().endsWith('.md'))
    .sort()
    .map((name) => f_read(`${dir}/${name}`) || '')
    .join('\n');
}

/** 输入：取 SKILL.md frontmatter 里的单个字段值（name / description）。 */
function f_frontmatter(text, field) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text || '');
  const line = block?.[1].match(new RegExp(`^${field}:\\s*(.+)$`, 'm'));
  return line?.[1]?.trim() || '';
}

/** 场景：SC-01 三技能改名并同步命令与 openai.yaml 引用。
 * 输入：【命令】真实 atb help；【文件】skills/ 目录、各技能 agents 目录下的 openai.yaml、commands/。
 * 预期：三个新技能目录与 SKILL.md 存在且 frontmatter name 一致，旧目录不再存在；openai.yaml 的
 * $技能名 引用改为新名；四份命令 frontmatter 声明 skills: atb-req。
 * 单号：REQ-20261211-010。
 */
test('SC-01 三技能改名并同步引用', async function testThreeSkillsRenamedWithCommandBinding(t) {
  // 输入：真实入口 + 交付物文件。
  await f_entry(t);
  // 预期 1：新技能目录与 frontmatter 就位，旧目录删除。
  for (const name of ['atb-req', 'atb-refine', 'atb-dev']) {
    const skill = f_read(`skills/${name}/SKILL.md`);
    assert.ok(skill, `重组后应有 skills/${name}/SKILL.md`);
    assert.equal(f_frontmatter(skill, 'name'), name, `skills/${name}/SKILL.md 的 frontmatter name 应为 ${name}`);
  }
  for (const old of ['skills/agent-team-board', 'skills/litenvi-refine', 'skills/litenvi-dev']) {
    assert.equal(f_exists(old), false, `旧技能目录 ${old} 应已删除`);
  }
  // 预期 2：openai.yaml 的 $技能名 引用随改名更新。
  const refineAgent = f_read('skills/atb-refine/agents/openai.yaml') || '';
  const devAgent = f_read('skills/atb-dev/agents/openai.yaml') || '';
  assert.match(refineAgent, /\$atb-refine/, 'atb-refine 的 openai.yaml 应引用 $atb-refine');
  assert.doesNotMatch(refineAgent, /\$litenvi-refine/, 'atb-refine 的 openai.yaml 不应残留 $litenvi-refine 旧引用');
  assert.match(devAgent, /\$atb-dev/, 'atb-dev 的 openai.yaml 应引用 $atb-dev');
  assert.doesNotMatch(devAgent, /\$litenvi-dev/, 'atb-dev 的 openai.yaml 不应残留 $litenvi-dev 旧引用');
  // 预期 3：四份命令对接 atb-req。
  for (const cmd of ['req', 'bug', 'dev', 'board']) {
    const text = f_read(`commands/${cmd}.md`);
    assert.ok(text, `commands/${cmd}.md 应存在`);
    assert.match(text, /^skills:\s*atb-req/m, `commands/${cmd}.md 的 frontmatter 应声明 skills: atb-req`);
  }
});

/** 场景：SC-02 skills/ 目录按目标结构重组（含 tech/ 与 references/）。
 * 输入：【命令】真实 atb help；【文件】仓库 skills/ 目录。
 * 预期：atb-refine 与 atb-dev 各有 SKILL.md、core.md、v1.md、v2.md 和 tech/node.md、tech/swift.md；
 * atb-req 有 SKILL.md、closeout.md、batch.md；ATB 专属测试要求在扩展目录 skills/atb-refine-ext/
 * test-writing.md（REQ-20261211-011 起迁出插件包，不再放回 atb-req）；skills/references/ 下有五份
 * 共用文档且不收单技能技术栈文档。
 * 单号：REQ-20261211-010；BUG-20261212-008 修订：atb-test-writing.md 的位置按 REQ-20261211-011 迁出后的
 * 结构断言。
 */
test('SC-02 目录结构与技术栈文件就位', async function testSkillDirectoryStructureWithTechFiles(t) {
  // 输入：真实入口 + 目标结构清单（README「目标目录结构」节）。
  await f_entry(t);
  const pairs = [
    ['atb-refine', ['SKILL.md', 'core.md', 'v1.md', 'v2.md', 'tech/node.md', 'tech/swift.md']],
    ['atb-dev', ['SKILL.md', 'core.md', 'v1.md', 'v2.md', 'tech/node.md', 'tech/swift.md']],
    ['atb-req', ['SKILL.md', 'closeout.md', 'batch.md']],
  ];
  // 预期 1：三个技能目录内的目标文件齐全。
  for (const [dir, files] of pairs) {
    for (const file of files) {
      assert.ok(f_exists(`skills/${dir}/${file}`), `skills/${dir}/${file} 应存在`);
    }
  }
  // 预期 2：references/ 下五份共用文档齐全（本单新增 test-writing.md）。
  for (const doc of ['plain-language.md', 'test-comments.md', 'test-entry.md', 'access-levels.md', 'test-writing.md']) {
    assert.ok(f_exists(`skills/references/${doc}`), `skills/references/${doc} 应存在`);
  }
  // 预期 3：ATB 专属测试要求落在扩展目录，不再留在插件包内的 atb-req（REQ-20261211-011 迁出）。
  assert.ok(f_exists('skills/atb-refine-ext/SKILL.md'), 'skills/atb-refine-ext/SKILL.md 应存在');
  assert.ok(f_exists('skills/atb-refine-ext/test-writing.md'), 'skills/atb-refine-ext/test-writing.md 应存在（ATB 专属测试要求）');
  assert.equal(f_exists('skills/atb-req/atb-test-writing.md'), false, 'skills/atb-req/atb-test-writing.md 已迁出插件包，不应存在');
  // 预期 4：旧 references 里的单技能技术栈文档不在 references/ 重复（内容归各技能 tech/）。
  assert.equal(f_exists('skills/references/node.md'), false, 'references/ 不应收单技能的 node.md');
  assert.equal(f_exists('skills/references/swift.md'), false, 'references/ 不应收单技能的 swift.md');
});

/** 场景：SC-03 atb-req 承载 ATB 流程规则并提供需求管理入口与路由。
 * 输入：【命令】真实 atb help；【文件】skills/atb-req/ 目录全部文档。
 * 预期：SKILL.md 含数据规范 / 状态机 / 领取 / 上报 / 回执与到 atb-refine、atb-dev 的路由；条目文档
 * 含只登记红灯、开发新增用例登记、规格逐项对应；closeout.md 与 batch.md 存在且 batch.md 写明快照
 * 路径与收尾指引；旧 worker-spec.md 与 batch-execution.md 删除。
 * 单号：REQ-20261211-010。
 */
test('SC-03 atb-req 承载流程规则与入口路由', async function testAtbReqCarriesFlowRulesAndRouting(t) {
  // 输入：真实入口 + atb-req 目录文档。
  await f_entry(t);
  const skill = f_read('skills/atb-req/SKILL.md');
  assert.ok(skill, 'skills/atb-req/SKILL.md 应存在');
  // 预期 1：入口职责齐全（何时使用、数据规范、状态机、领取 / 上报 / 回执、路由）。
  assert.match(skill, /数据规范/, 'atb-req SKILL.md 应收数据规范');
  assert.match(skill, /状态机/, 'atb-req SKILL.md 应收状态机');
  assert.match(skill, /领取/, 'atb-req SKILL.md 应收领取');
  assert.match(skill, /上报|收尾/, 'atb-req SKILL.md 应收上报与收尾');
  assert.match(skill, /atb-refine/, 'atb-req SKILL.md 应路由到 atb-refine');
  assert.match(skill, /atb-dev/, 'atb-req SKILL.md 应路由到 atb-dev');
  // 预期 2：ATB 流程规则归到 atb-req 目录文档。
  const all = f_skillText('skills/atb-req');
  assert.match(all, /护栏[\s\S]{0,40}不[\s\S]{0,10}登记|红灯/, 'atb-req 应收完善回执只登记红灯、护栏不登记的门槛');
  assert.match(all, /新增[\s\S]{0,12}用例[\s\S]{0,80}登记/, 'atb-req 应收开发新增用例登记规则');
  assert.match(all, /规格[\s\S]{0,30}逐项对应|规格映射/, 'atb-req 应收规格与用例逐项对应核对规则');
  // 预期 3：收尾规则与批量真源就位，batch.md 写明快照路径与流程合同。
  const closeout = f_read('skills/atb-req/closeout.md');
  assert.ok(closeout, 'skills/atb-req/closeout.md（收尾规则）应存在');
  assert.match(closeout, /report/, 'closeout.md 应写 report 收尾');
  const batch = f_read('skills/atb-req/batch.md');
  assert.ok(batch, 'skills/atb-req/batch.md（批量执行规范）应存在');
  assert.match(batch, /runtime\/dispatch\/worker-spec\.md/, 'batch.md 应写明系统快照到 runtime/dispatch/worker-spec.md');
  assert.match(batch, /loop next/, 'batch.md 应写明 loop next 领取单项');
  assert.match(batch, /run receipt/, 'batch.md 应写明 run receipt 回执');
  assert.match(batch, /closeout\.md|收尾规则/, 'batch.md 应指向收尾规则 closeout.md');
  assert.equal(f_exists('skills/agent-team-board/worker-spec.md'), false, '旧 worker-spec.md 应已删除');
  assert.equal(f_exists('skills/agent-team-board/batch-execution.md'), false, '旧 batch-execution.md 应已删除');
});

/** 场景：SC-04 v1 / v2 / core 按模式分文件且内容归位。
 * 输入：【命令】真实 atb help；【文件】skills/atb-refine 与 skills/atb-dev 的 v1.md、v2.md、core.md。
 * 预期：v1.md 写未引入 litenvi 的做法（分析只补条目文档、开发补用例、验证按项目原有要求含全量），
 * 不含 litenvi 依赖接入要求；v2.md 写已引入 litenvi 的做法（分析红灯登记与能力缺口、开发 lint 与
 * 本单关联用例、新增用例登记与规格对应）；core.md 收与模式无关的方法，atb-refine/core.md 含 code-ref。
 * 单号：REQ-20261211-010。
 */
test('SC-04 v1V2Core 按模式分文件', async function testV1V2CoreSplitByMode(t) {
  // 输入：真实入口 + 两个方法技能的分模式文件。
  await f_entry(t);
  for (const dir of ['atb-refine', 'atb-dev']) {
    const v1 = f_read(`skills/${dir}/v1.md`);
    const v2 = f_read(`skills/${dir}/v2.md`);
    const core = f_read(`skills/${dir}/core.md`);
    assert.ok(v1, `skills/${dir}/v1.md 应存在`);
    assert.ok(v2, `skills/${dir}/v2.md 应存在`);
    assert.ok(core, `skills/${dir}/core.md 应存在`);
    // 预期 1：v1 是未引入 litenvi 的做法，验证范围按项目原有要求。
    assert.match(v1, /全量|项目原有/, `${dir}/v1.md 应写明验证范围按项目原有要求（要求全量则全量）`);
    assert.doesNotMatch(v1, /引入 litenvi-node 依赖|引入 litenvi-swift/, `${dir}/v1.md 不应把 litenvi 依赖接入写成要求`);
    // 预期 2：v2 是已引入 litenvi 的做法。
    assert.match(v2, /litenvi/, `${dir}/v2.md 应面向已引入 litenvi 的项目`);
    assert.match(v2, /lint/, `${dir}/v2.md 应写明 lint 与本单关联用例的验证目标`);
    if (dir === 'atb-refine') {
      assert.match(v1, /只补条目文档|补[\s\S]{0,6}文档/, 'atb-refine/v1.md 应写明分析只补条目文档');
      assert.match(v2, /红灯/, 'atb-refine/v2.md 应写明分析产出红灯用例并登记');
      assert.match(v2, /能力缺口/, 'atb-refine/v2.md 应写明 litenvi 能力缺口流程');
    } else {
      assert.match(v1, /补[\s\S]{0,6}用例/, 'atb-dev/v1.md 应写明开发阶段补用例');
      assert.match(v2, /登记/, 'atb-dev/v2.md 应写明新增用例登记');
      assert.match(v2, /规格[\s\S]{0,30}(逐项对应|映射)/, 'atb-dev/v2.md 应写明规格逐项对应核对');
    }
  }
  // 预期 3：core 收与模式无关的方法；code-ref 语法并入 atb-refine/core.md。
  const refineCore = f_read('skills/atb-refine/core.md');
  assert.match(refineCore, /背景[\s\S]{0,6}痛点[\s\S]{0,6}规格/, 'atb-refine/core.md 应收需求三段式');
  assert.match(refineCore, /问题现象[\s\S]{0,10}复现步骤[\s\S]{0,10}预期行为/, 'atb-refine/core.md 应收 Bug 三段式');
  assert.match(refineCore, /code-ref/, 'atb-refine/core.md 应含 code-ref 引用语法');
  const devCore = f_read('skills/atb-dev/core.md');
  assert.match(devCore, /验证标准|删改用例/, 'atb-dev/core.md 应收不改验证标准的原则');
  assert.match(devCore, /UI 样式|样式一致/, 'atb-dev/core.md 应收 UI 样式一致');
});

/** 场景：SC-05 references 条件化表述与 test-writing.md 抽取共用。
 * 输入：【命令】真实 atb help；【文件】skills/references/、skills/atb-refine-ext/test-writing.md、
 * skills/atb-refine 与 atb-dev 目录。
 * 预期：access-levels / test-entry 按「项目启用对应规则时」表述、不写「ATB 的口径」；test-writing.md
 * 收通用测试设计原则与断言规则且被两个方法技能链接；扩展目录的 test-writing.md 只留 ATB 专属要求。
 * 单号：REQ-20261211-010；BUG-20261212-008 修订：ATB 专属测试要求到迁出后的位置读取。
 */
test('SC-05 references 条件表述与测试规范抽取', async function testReferencesConditionalWordingAndTestWriting(t) {
  // 输入：真实入口 + 共用参考文档。
  await f_entry(t);
  const access = f_read('skills/references/access-levels.md');
  assert.ok(access, 'skills/references/access-levels.md 应存在');
  // 预期 1：条件化表述，不带 ATB 专属口径。
  assert.match(access, /项目启用/, 'access-levels.md 应按「项目启用对应规则时」条件表述');
  assert.doesNotMatch(access, /ATB 的口径/, 'access-levels.md 不应写「ATB 的口径」类专属表述');
  const entry = f_read('skills/references/test-entry.md');
  assert.ok(entry, 'skills/references/test-entry.md 应存在');
  assert.match(entry, /项目启用/, 'test-entry.md 应按「项目启用对应规则时」条件表述');
  // 预期 2：test-writing.md 收通用测试设计原则与断言规则。
  const tw = f_read('skills/references/test-writing.md');
  assert.ok(tw, 'skills/references/test-writing.md 应存在');
  assert.match(tw, /固定睡眠/, 'test-writing.md 应收「不用固定睡眠」的设计原则');
  assert.match(tw, /具名/, 'test-writing.md 应收具名回调的断言规则');
  assert.match(tw, /诊断|失败说明/, 'test-writing.md 应收断言带诊断消息的要求');
  // 预期 3：两个方法技能都链接到它。
  for (const dir of ['atb-refine', 'atb-dev']) {
    const text = f_skillText(`skills/${dir}`);
    assert.match(text, /references\/test-writing\.md/, `${dir} 技能应链接 references/test-writing.md`);
  }
  // 预期 4：扩展目录的 test-writing.md 只剩 ATB 专属内容，不再重复通用原则。
  const spec = f_read('skills/atb-refine-ext/test-writing.md');
  assert.ok(spec, 'skills/atb-refine-ext/test-writing.md 应存在（ATB 专属测试要求，REQ-20261211-011 迁入）');
  assert.match(spec, /no-missing-test-comment/, 'atb-test-writing.md 应保留 ATB 专属 ESLint 要求');
  assert.doesNotMatch(spec, /过渡态先让它稳定/, 'atb-test-writing.md 不应再重复通用测试设计原则');
  assert.doesNotMatch(spec, /等可观察条件/, 'atb-test-writing.md 不应再重复「等可观察条件再断言」通用原则');
});

/** 场景：SC-06 三个通用技能预留 -ext 扩展指引并写明兜底。
 * 输入：【命令】真实 atb help；【文件】skills/atb-req、atb-refine、atb-dev 的 SKILL.md。
 * 预期：每个入口指引检查项目根下 skills/<本技能名>-ext/SKILL.md，存在则读它作为补充；冲突时以
 * 通用技能为准；不存在时流程不受影响。
 * 单号：REQ-20261211-010。
 */
test('SC-06 通用技能预留扩展指引', async function testExtensionPointerInSkillEntrypoints(t) {
  // 输入：真实入口 + 三个入口文档。
  await f_entry(t);
  for (const name of ['atb-req', 'atb-refine', 'atb-dev']) {
    const skill = f_read(`skills/${name}/SKILL.md`);
    assert.ok(skill, `skills/${name}/SKILL.md 应存在`);
    // 预期：扩展指引、冲突兜底与不存在兜底齐备。
    assert.match(skill, new RegExp(`skills/${name}-ext/SKILL\\.md`), `${name} SKILL.md 应指引检查 skills/${name}-ext/SKILL.md`);
    assert.match(skill, /冲突[\s\S]{0,30}通用/, `${name} SKILL.md 应写明冲突时以通用技能为准`);
    assert.match(skill, /不存在/, `${name} SKILL.md 应写明扩展不存在时流程不受影响`);
  }
});

/** 场景：SC-07 三条 description 覆盖不带单号的入口说法。
 * 输入：【命令】真实 atb help；【文件】三个技能 SKILL.md 的 frontmatter description。
 * 预期：atb-req 描述含登记需求 / 提 bug / 认领 / 上报类入口词；atb-refine 含分析与用例；atb-dev
 * 含开发 / 修复；长度受控且互不相同。
 * 单号：REQ-20261211-010。
 */
test('SC-07 描述覆盖入口说法', async function testDescriptionsCoverEntryPhrases(t) {
  // 输入：真实入口 + 三条 frontmatter description。
  await f_entry(t);
  const req = f_frontmatter(f_read('skills/atb-req/SKILL.md'), 'description');
  const refine = f_frontmatter(f_read('skills/atb-refine/SKILL.md'), 'description');
  const dev = f_frontmatter(f_read('skills/atb-dev/SKILL.md'), 'description');
  assert.ok(req, 'atb-req 应有 description');
  assert.ok(refine, 'atb-refine 应有 description');
  assert.ok(dev, 'atb-dev 应有 description');
  // 预期 1：atb-req 覆盖登记 / 提 bug / 认领 / 上报等不带单号的说法。
  assert.match(req, /登记/, 'atb-req 描述应覆盖「登记需求」');
  assert.match(req, /bug/i, 'atb-req 描述应覆盖「提 bug」');
  assert.match(req, /认领/, 'atb-req 描述应覆盖「认领」');
  assert.match(req, /上报/, 'atb-req 描述应覆盖「上报」');
  // 预期 2：分析与开发按动作区分。
  assert.match(refine, /分析/, 'atb-refine 描述应覆盖「分析」');
  assert.match(refine, /用例/, 'atb-refine 描述应覆盖「用例」');
  assert.match(dev, /开发|修复/, 'atb-dev 描述应覆盖「开发 / 修复」');
  // 预期 3：三条描述互不相同且长度受控（入口词前置、只写什么时候用）。
  assert.notEqual(req, refine, 'atb-req 与 atb-refine 的描述不应相同');
  assert.notEqual(refine, dev, 'atb-refine 与 atb-dev 的描述不应相同');
  for (const [name, desc] of [['atb-req', req], ['atb-refine', refine], ['atb-dev', dev]]) {
    assert.ok(desc.length >= 20 && desc.length <= 400, `${name} 描述长度应在 20–400 字符内（实际 ${desc.length}）`);
  }
});

/** 场景：SC-08 命令与 AGENTS.md 的过时表述按现行口径修正。
 * 输入：【命令】真实 atb help；【文件】commands/dev.md、commands/board.md、AGENTS.md、AGENTS_en.md。
 * 预期：dev.md 不再有「确认完成」人工动作；board.md 不再有「确认完成 / 驳回完成 / 拖拽换列」；
 * AGENTS.md 指向 skills/atb-req/SKILL.md 且不复述归入 atb-req 的 refine done 核验明细，英文版同步。
 * 单号：REQ-20261211-010。
 */
test('SC-08 过时表述按现状修正', async function testOutdatedWordingFixedInCommandsAndAgents(t) {
  // 输入：真实入口 + 命令与根协作规则文档。
  await f_entry(t);
  const devCmd = f_read('commands/dev.md');
  const boardCmd = f_read('commands/board.md');
  assert.ok(devCmd, 'commands/dev.md 应存在');
  assert.ok(boardCmd, 'commands/board.md 应存在');
  // 预期 1：已下线的人工完成动作从命令说明移除。
  assert.doesNotMatch(devCmd, /确认完成/, 'commands/dev.md 不应再写「确认完成」人工动作');
  assert.doesNotMatch(boardCmd, /确认完成|驳回完成/, 'commands/board.md 不应再写「确认完成 / 驳回完成」');
  assert.doesNotMatch(boardCmd, /拖拽换列/, 'commands/board.md 不应再写「拖拽换列」');
  // 预期 2：AGENTS.md 瘦身为硬约束加 atb-req 指针。
  const agents = f_read('AGENTS.md');
  const agentsEn = f_read('AGENTS_en.md');
  assert.ok(agents, 'AGENTS.md 应存在');
  assert.ok(agentsEn, 'AGENTS_en.md 应存在');
  assert.match(agents, /skills\/atb-req\/SKILL\.md/, 'AGENTS.md 应指向 skills/atb-req/SKILL.md');
  assert.doesNotMatch(agents, /refine done 时系统检查/, 'AGENTS.md 不应复述 refine done 的核验明细（归 atb-req）');
  assert.doesNotMatch(agents, /skills\/agent-team-board\/SKILL\.md/, 'AGENTS.md 不应再指向旧技能路径');
  assert.match(agentsEn, /atb-req/, 'AGENTS_en.md 应同步指向 atb-req');
});

/** 场景：SC-09 批量文档按 litenvi 引入与否分态且不保留旧口径。
 * 输入：【命令】真实 atb help；【文件】skills/atb-req/ 目录文档。
 * 预期：batch.md 不再写「上报后条目保持 in-progress 待人工确认」旧口径，并写明按是否引入 litenvi
 * 分态的验证范围（v1 / v2）。
 * 单号：REQ-20261211-010。
 */
test('SC-09 批量文档分态且去除旧口径', async function testBatchDocModeAwareWithoutStaleWording(t) {
  // 输入：真实入口 + atb-req 目录文档。
  await f_entry(t);
  const all = f_skillText('skills/atb-req');
  // 预期：旧口径移除、分态写明。
  assert.doesNotMatch(all, /上报后条目保持 in-progress 待人工确认/, '批量文档不应保留「上报后待人工确认」旧口径');
  assert.match(all, /v1|v2|litenvi/, '批量文档应写明按是否引入 litenvi 分态的验证范围');
});

/** 场景：SC-10 清理悬空软链接与「保留原名称」兼容句。
 * 输入：【命令】真实 atb help；【文件】.claude/skills/atb-test-writing、三个技能目录。
 * 预期：软链接不复存在；三个技能文档不再出现「本技能保留原名称以兼容现有调用」。
 * 单号：REQ-20261211-010。
 */
test('SC-10 清理悬空软链接与兼容句', async function testDanglingSymlinkAndLegacySentenceRemoved(t) {
  // 输入：真实入口 + 清理目标。
  await f_entry(t);
  // 预期：悬空软链接删除；三个技能目录文档无兼容句。
  assert.equal(f_exists('.claude/skills/atb-test-writing'), false, '.claude/skills/atb-test-writing 悬空软链接应已删除');
  for (const name of ['atb-req', 'atb-refine', 'atb-dev']) {
    const text = f_skillText(`skills/${name}`);
    assert.ok(text, `skills/${name} 目录应有文档`);
    assert.doesNotMatch(text, /保留原名称以兼容现有调用/, `${name} 技能不应再带「保留原名称以兼容现有调用」`);
  }
});

/** 场景：SC-12 看板提示词按判定结果给出技能文件路径，不再内联策略文字。
 * 输入：【文件】内存项目根分别声明引入 / 未引入 litenvi-node，各带 accepted 与 planned 条目；
 * 【Agent】atb loop prompt、atb refine next。
 * 预期：已引入——开发主调度与分析领取指令给出 atb-dev / atb-refine 的入口 SKILL.md、v2.md 与
 * tech/node.md 路径，不再内联「业务通过 lite 门面访问环境」等策略文字；未引入——给出 v1.md
 * 路径，不要求引入 litenvi-node，也不内联 litenvi 策略（如三段式细则）。
 * 单号：REQ-20261211-010。
 */
test('SC-12 提示词按判定给技能文件路径', async function testPromptsPointToSplitSkillFiles(t) {
  // 输入：已引入 litenvi-node 的世界。
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: '/mock/skill-reorg-enabled' });
  liteFs.t_mock({ exclude: [f_ROOT, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  try {
    f_seedBoard('/mock/skill-reorg-enabled', { litenvi: true, items: [
      { id: 'REQ-20261211-101', status: 'accepted' },
      { id: 'REQ-20261211-102', status: 'planned' },
    ] });
    const agent = i_createMockAgent({ projectRoot: '/mock/skill-reorg-enabled' });
    const devPrompt = await agent.run(['loop', 'prompt', '--json']);
    assert.equal(devPrompt.code, 0, `开发主调度提示词应生成成功：${devPrompt.err}`);
    const devText = JSON.parse(devPrompt.out).prompt;
    // 预期 1：开发主调度给出 atb-dev 入口、v2 与 tech/node 文件路径。
    assert.ok(devText.includes('skills/atb-dev/SKILL.md'), `开发主调度应给出 atb-dev 入口路径（实际含 atb 路径行：${devText.split('\n').filter((l) => l.includes('skills/')).join(' | ')}）`);
    assert.ok(devText.includes('atb-dev/v2.md'), '开发主调度应给出 atb-dev/v2.md 路径');
    assert.ok(devText.includes('tech/node.md'), '开发主调度应给出技术栈文件 tech/node.md 路径');
    // 预期 2：内联策略文字移入技能文件，提示词不再重复。
    assert.doesNotMatch(devText, /业务通过 lite 门面访问环境/, '开发主调度不应再内联「业务通过 lite 门面访问环境」策略文字');
    // 输入：同一世界领取分析任务。
    const refine = await agent.run(['refine', 'next', '--by', 'skill-reorg-refine', '--json']);
    assert.equal(refine.code, 0, `分析领取应成功：${refine.err}`);
    const refineText = JSON.parse(refine.out).testingInstructions;
    // 预期 3：分析领取指令给出 atb-refine 入口、v2 与 tech/node 路径。
    assert.ok(refineText.includes('skills/atb-refine/SKILL.md'), '分析领取指令应给出 atb-refine 入口路径');
    assert.ok(refineText.includes('atb-refine/v2.md'), '分析领取指令应给出 atb-refine/v2.md 路径');
    assert.ok(refineText.includes('tech/node.md'), '分析领取指令应给出 tech/node.md 路径');
    assert.doesNotMatch(refineText, /背景 → 痛点 → 规格/, '分析领取指令不应再内联三段式策略文字（移入技能文件）');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
  // 输入：未引入 litenvi 的世界。
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: '/mock/skill-reorg-plain' });
  liteFs.t_mock({ exclude: [f_ROOT, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  try {
    f_seedBoard('/mock/skill-reorg-plain', { litenvi: false, items: [
      { id: 'REQ-20261211-201', status: 'accepted' },
      { id: 'REQ-20261211-202', status: 'planned' },
    ] });
    const agent = i_createMockAgent({ projectRoot: '/mock/skill-reorg-plain' });
    const devPrompt = await agent.run(['loop', 'prompt', '--json']);
    assert.equal(devPrompt.code, 0, `未引入世界的开发主调度应生成成功：${devPrompt.err}`);
    const devText = JSON.parse(devPrompt.out).prompt;
    const refine = await agent.run(['refine', 'next', '--by', 'skill-reorg-refine', '--json']);
    assert.equal(refine.code, 0, `未引入世界的分析领取应成功：${refine.err}`);
    const refineText = JSON.parse(refine.out).testingInstructions;
    // 预期 4：未引入时提示词给出 v1 文件路径（现行提示词不给任何技能路径，登记时红灯）。
    assert.ok(devText.includes('atb-dev/v1.md'), `未引入世界的开发主调度应给出 atb-dev/v1.md 路径（实际：${devText.slice(0, 400)}）`);
    assert.ok(refineText.includes('atb-refine/v1.md'), '未引入世界的分析领取指令应给出 atb-refine/v1.md 路径');
    // 预期 5：未引入时不要求引入 litenvi 依赖、不注入 litenvi 策略。
    assert.doesNotMatch(devText, /引入 litenvi-node/, '未引入世界的开发主调度不应要求引入 litenvi-node');
    assert.doesNotMatch(refineText, /litenvi 项目测试策略/, '未引入世界的分析指令不应注入 litenvi 策略段');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/** 场景：SC-13 技能核对检测范围覆盖 references/ 并保留排除行为。
 * 输入：【文件】内存项目根的版本计划账本；世界甲只有 skills/references/test-writing.md
 * （无带 SKILL.md 的技能目录）加散落 README 与 notes 目录；世界乙只有散落 README 与 notes
 * 目录；【Agent】atb skillscheck start。
 * 预期：世界甲检测到 references/ 文档后越过「未检测到」拒绝，走到下一道默认语言审核门禁
 * （提示未解锁），证明 references/ 文档计入检测；世界乙仍提示「未检测到技能文档」。
 * 单号：REQ-20261211-010。
 */
test('SC-13 技能核对检测覆盖 references 目录', async function testSkillsCheckDetectsReferencesDocs(t) {
  // 输入：世界甲——只有 references/ 文档（现行检测只认带 SKILL.md 的目录，登记时红灯）。
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: '/mock/skill-reorg-detected' });
  liteFs.t_mock({ exclude: [f_ROOT, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  try {
    f_seedBoard('/mock/skill-reorg-detected', { litenvi: false, items: [] });
    f_seedVersion('/mock/skill-reorg-detected', 'BLD-20261211-910');
    f_seedSkill('/mock/skill-reorg-detected', 'skills/references/test-writing.md', '# 测试写作参考\n');
    f_seedSkill('/mock/skill-reorg-detected', 'skills/README.md', '# 技能目录说明\n');
    f_seedSkill('/mock/skill-reorg-detected', 'skills/notes/foo.md', '# 笔记\n');
    const agent = i_createMockAgent({ projectRoot: '/mock/skill-reorg-detected' });
    const started = await agent.run(['skillscheck', 'start', '--id', 'BLD-20261211-910']);
    const text = `${started.out}${started.err}`;
    // 预期 1：references/ 文档计入检测清单，拒绝原因越过「未检测到」，落到下一道审核门禁。
    assert.match(text, /AI 技能核对未解锁/, `检测到含 references/ 的技能文档后应走到审核门禁（实际：${text.slice(0, 300)}）`);
    assert.doesNotMatch(text, /未检测到技能文档/, '含 references/ 文档时不应再提示「未检测到技能文档」');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
  // 输入：世界乙——只有散落文档与无 SKILL.md 的目录（既有排除行为）。
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: '/mock/skill-reorg-bare' });
  liteFs.t_mock({ exclude: [f_ROOT, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  try {
    f_seedBoard('/mock/skill-reorg-bare', { litenvi: false, items: [] });
    f_seedVersion('/mock/skill-reorg-bare', 'BLD-20261211-911');
    f_seedSkill('/mock/skill-reorg-bare', 'skills/README.md', '# 技能目录说明\n');
    f_seedSkill('/mock/skill-reorg-bare', 'skills/notes/foo.md', '# 笔记\n');
    const agent = i_createMockAgent({ projectRoot: '/mock/skill-reorg-bare' });
    const refused = await agent.run(['skillscheck', 'start', '--id', 'BLD-20261211-911']);
    // 预期 2：散落文档与无关目录仍不算技能文档，启动被拒并提示「未检测到技能文档」。
    assert.notEqual(refused.code, 0, '只有散落文档时不应启动技能核对');
    assert.match(`${refused.out}${refused.err}`, /未检测到技能文档/, '散落文档与无关目录不应计入检测清单');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/** 输入：在内存项目根播种最小看板账本（数据目录、状态文件、条目说明与项目清单）。 */
function f_seedBoard(root, { litenvi, items }) {
  for (const dir of ['agent-team-board/data/requirements', 'agent-team-board/runtime/status']) {
    liteFs.mkdirSync(`${root}/${dir}`, { recursive: true });
  }
  liteFs.writeFileSync(`${root}/package.json`, JSON.stringify(litenvi
    ? { name: 'demo', version: '1.0.0', dependencies: { 'litenvi-node': '^1.0.0' } }
    : { name: 'demo', version: '1.0.0', dependencies: { express: '^4.0.0' } }));
  for (const item of items) {
    liteFs.mkdirSync(`${root}/agent-team-board/data/requirements/${item.id}`, { recursive: true });
    liteFs.writeFileSync(`${root}/agent-team-board/data/requirements/${item.id}/README.md`, `# ${item.id}\n`);
    liteFs.writeFileSync(`${root}/agent-team-board/runtime/status/${item.id}.json`, JSON.stringify({
      id: item.id, type: 'requirement', title: item.id, status: item.status, parent: null, owner: null,
      createdAt: '2026-10-01T08:00:00.000Z', updatedAt: '2026-10-01T08:00:00.000Z',
      agentCompletedAt: null, lastReport: null, history: [], docs: {},
    }));
  }
}

/** 输入：在内存项目根播种版本计划账本（AI 技能核对启动门禁读取）。 */
function f_seedVersion(root, id) {
  const dir = `${root}/agent-team-board/runtime/builds/versions/${id}`;
  liteFs.mkdirSync(dir, { recursive: true });
  liteFs.writeFileSync(`${dir}/version.json`, JSON.stringify({ id, name: '技能核对检测', items: [], langs: ['cn'], createdAt: '2026-12-11T00:00:00.000Z' }));
}

/** 输入：往项目根写技能文档种子（rel 为相对项目根路径）。 */
function f_seedSkill(root, rel, text) {
  const dir = rel.slice(0, rel.lastIndexOf('/'));
  liteFs.mkdirSync(`${root}/${dir}`, { recursive: true });
  liteFs.writeFileSync(`${root}/${rel}`, text);
}
