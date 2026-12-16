// REQ-20261215-008 提示词指向与文档指针的用例（bin/agent 分区）：提示词与领取回执的技能路径改为
// 项目内 agent-team-board/runtime/skills/；宿主插件技能改壳 plugin/skills/；命令模板与 AGENTS.md
// 指针、扩展指引改查运行时目录；参考文档章节引用守护（每章节至少被一条技能主干规则引用，并列出
// 规则↔文档映射对应的 atb-eslint-plugin 规则真实存在）；回执前自查清单收口非 lint 要求。
// 每例先经 mock agent 的宿主命令通道驱动真实 atb 入口（help / loop prompt / refine next）。
// 本单实现前登记用例为红灯。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import liteFs from 'litenvi-node/lite-fs.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_createMockAgent, i_resetHookWorld, i_MOCK_PROJECT_ROOT } from '../../lib/mock-agent.mjs';

const f_ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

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

/** 输入：取 SKILL.md frontmatter 里的单个字段值（name / description）。 */
function f_frontmatter(text, field) {
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text || '');
  const line = block?.[1].match(new RegExp(`^${field}:\\s*(.+)$`, 'm'));
  return line?.[1]?.trim() || '';
}

/** 输入：取 SKILL.md frontmatter 之后的正文（壳文件只写指引的核对范围）。 */
function f_bodyAfterFrontmatter(text) {
  const block = /^---\r?\n[\s\S]*?\r?\n---\r?\n?/.exec(text || '');
  return text.slice(block ? block[0].length : 0);
}

/** 输入：转义正则元字符，用于把文档路径与章节标题按字面量构造引用标记匹配。 */
function f_escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 输入：拼接三个通用技能目录下全部 .md 正文（章节引用标记的认领扫描范围；references 与 -ext 不算主干）。 */
function f_skillMainText() {
  let text = '';
  for (const dir of ['atb-req', 'atb-refine', 'atb-dev']) {
    let names = [];
    try {
      names = liteFs.readdirSync(path.join(f_ROOT, 'skills', dir), { recursive: true });
    } catch {
      names = [];
    }
    for (const name of names) {
      const rel = String(name).split(path.sep).join('/');
      if (!rel.toLowerCase().endsWith('.md') || rel.startsWith('references/')) continue;
      text += `${f_read(`skills/${dir}/${rel}`) || ''}\n`;
    }
  }
  return text;
}

/** 输入：解析一份参考文档的全部 ## 章节标题（SPEC-12 的稳定标题清单）。 */
function f_referenceSections(doc) {
  const text = f_read(`skills/references/${doc}`) || '';
  return [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1].trim());
}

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

/** 输入：读仓库真实文件的正则转义路径前缀（用于断言提示词不再按安装目录拼技能路径）。 */
const f_REPO_PREFIX = f_escapeRegExp(f_ROOT);

/**
 * 场景：SC-06 提示词与领取回执的技能路径指向项目 runtime/skills。
 * 输入：已引入 litenvi-node 的内存项目根（accepted + planned 条目）；【Agent】atb loop prompt、
 *       atb refine next；另取未引入世界执行 loop prompt。
 * 预期：v2 世界——开发调度提示词给出 agent-team-board/runtime/skills/ 下的 atb-dev 入口、v2 与
 *       tech/node.md 路径，收尾规则行指向 runtime 路径，且不再出现按安装目录/仓库根拼出的技能
 *       路径；refine next 回执同样给出 runtime 下的 atb-refine 路径；两命令执行后 runtime/skills
 *       已刷新（对应技能文件存在且与安装目录一致）。v1 世界——提示词给出 runtime 下的 v1.md 路径。
 * 单号：REQ-20261215-008。
 */
test('SC-06 提示词与领取回执指向项目runtime技能路径', async function testPromptsPointToRuntimeSkillsPaths(t) {
  // 输入：已引入 litenvi-node 的世界。
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: '/mock/skills-runtime-v2' });
  liteFs.t_mock({ exclude: [f_ROOT, f_LITENVI_ROOT] });
  try {
    f_seedBoard('/mock/skills-runtime-v2', { litenvi: true, items: [
      { id: 'REQ-20261215-811', status: 'accepted' },
      { id: 'REQ-20261215-812', status: 'planned' },
    ] });
    const agent = i_createMockAgent({ projectRoot: '/mock/skills-runtime-v2' });
    const devPrompt = await agent.run(['loop', 'prompt', '--json']);
    assert.equal(devPrompt.code, 0, `开发主调度提示词应生成成功：${devPrompt.err}`);
    const devText = JSON.parse(devPrompt.out).prompt;
    // 预期 1：开发调度提示词给出 runtime 下的 atb-dev 入口、v2 与 tech 路径。
    assert.ok(devText.includes('agent-team-board/runtime/skills/atb-dev/SKILL.md'), `开发调度应给出 runtime 技能入口路径（实际技能行：${devText.split('\n').filter((line) => line.includes('skills/')).join(' | ')})`);
    assert.ok(devText.includes('agent-team-board/runtime/skills/atb-dev/v2.md'), '开发调度应给出 runtime 下 atb-dev/v2.md 路径');
    assert.ok(devText.includes('agent-team-board/runtime/skills/atb-dev/tech/node.md'), '开发调度应给出 runtime 下 tech/node.md 路径');
    // 预期 2：流程与收尾行同样指向 runtime 路径。
    assert.ok(devText.includes('agent-team-board/runtime/skills/atb-req/SKILL.md'), '开发调度收尾行应指向 runtime 的 atb-req 入口');
    assert.ok(devText.includes('agent-team-board/runtime/skills/atb-req/closeout.md'), '开发调度收尾行应指向 runtime 的收尾规则');
    // 预期 3：不再出现按安装目录或仓库根拼出的技能路径。
    assert.doesNotMatch(devText, new RegExp(`${f_REPO_PREFIX}/skills/`), '开发调度不应按仓库根绝对路径引用技能');
    assert.doesNotMatch(devText, /atb-test-install/, '开发调度不应出现安装目录前缀');
    // 输入：同一世界领取分析任务。
    const refine = await agent.run(['refine', 'next', '--by', 'skills-runtime-refine', '--json']);
    assert.equal(refine.code, 0, `分析领取应成功：${refine.err}`);
    const refineText = JSON.parse(refine.out).testingInstructions;
    // 预期 4：分析领取回执给出 runtime 下的 atb-refine 路径，且不再按安装目录拼路径。
    assert.ok(refineText.includes('agent-team-board/runtime/skills/atb-refine/SKILL.md'), '分析领取回执应给出 runtime 技能入口路径');
    assert.ok(refineText.includes('agent-team-board/runtime/skills/atb-refine/v2.md'), '分析领取回执应给出 runtime 下 v2.md 路径');
    assert.ok(refineText.includes('agent-team-board/runtime/skills/atb-refine/tech/node.md'), '分析领取回执应给出 runtime 下 tech/node.md 路径');
    assert.doesNotMatch(refineText, new RegExp(`${f_REPO_PREFIX}/skills/`), '分析领取回执不应按仓库根绝对路径引用技能');
    assert.doesNotMatch(refineText, /atb-test-install/, '分析领取回执不应出现安装目录前缀');
    // 预期 5：两命令执行后 runtime/skills 已刷新，对应技能文件与安装目录一致。
    const runtimeDev = liteFs.readFileSync('/mock/skills-runtime-v2/agent-team-board/runtime/skills/atb-dev/SKILL.md', 'utf8');
    const runtimeRefine = liteFs.readFileSync('/mock/skills-runtime-v2/agent-team-board/runtime/skills/atb-refine/SKILL.md', 'utf8');
    assert.equal(runtimeDev, f_read('skills/atb-dev/SKILL.md'), 'loop prompt 后 runtime 的 atb-dev 正文应与安装目录一致');
    assert.equal(runtimeRefine, f_read('skills/atb-refine/SKILL.md'), 'refine next 后 runtime 的 atb-refine 正文应与安装目录一致');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
  // 输入：未引入 litenvi 的世界。
  i_resetHookWorld();
  liteProcess.t_mock({ cwd: '/mock/skills-runtime-v1' });
  liteFs.t_mock({ exclude: [f_ROOT, f_LITENVI_ROOT] });
  try {
    f_seedBoard('/mock/skills-runtime-v1', { litenvi: false, items: [
      { id: 'REQ-20261215-821', status: 'accepted' },
      { id: 'REQ-20261215-822', status: 'planned' },
    ] });
    const agent = i_createMockAgent({ projectRoot: '/mock/skills-runtime-v1' });
    const devPrompt = await agent.run(['loop', 'prompt', '--json']);
    assert.equal(devPrompt.code, 0, `未引入世界的开发调度应生成成功：${devPrompt.err}`);
    const devText = JSON.parse(devPrompt.out).prompt;
    // 预期 6：未引入世界给出 runtime 下的 v1.md 路径。
    assert.ok(devText.includes('agent-team-board/runtime/skills/atb-dev/v1.md'), '未引入世界的开发调度应给出 runtime 下 v1.md 路径');
    assert.doesNotMatch(devText, new RegExp(`${f_REPO_PREFIX}/skills/`), '未引入世界不应按仓库根绝对路径引用技能');
  } finally {
    liteChildProcess.t_unmock();
    liteProcess.t_unmock();
    liteFs.t_unmock();
  }
});

/**
 * 场景：SC-07 宿主插件技能改壳且插件清单指向壳目录。
 * 输入：真实仓库文件 plugin/skills/、两份插件清单与 package.json。
 * 预期：三个通用技能各有壳 SKILL.md，frontmatter name/description 与包内技能一致，正文只写
 *       「读取 agent-team-board/runtime/skills/<技能名>/SKILL.md 并执行」并提示文件缺失时先执行
 *       atb init（无 markdown 章节正文）；插件清单 skills 指向 ./plugin/skills；package.json files
 *       收录 plugin；包内 skills/ 保留完整正文。
 * 单号：REQ-20261215-008。
 */
test('SC-07 宿主插件技能改壳且清单指向壳目录', async function testPluginSkillsAreShellsPointedByManifests(t) {
  // 输入：真实入口 + 仓库交付物文件。
  await f_entry(t);
  for (const name of ['atb-req', 'atb-refine', 'atb-dev']) {
    const packed = f_read(`skills/${name}/SKILL.md`);
    const shell = f_read(`plugin/skills/${name}/SKILL.md`);
    // 预期 1：壳文件存在，frontmatter 与包内技能一致。
    assert.ok(shell, `plugin/skills/${name}/SKILL.md（壳）应存在`);
    assert.equal(f_frontmatter(shell, 'name'), name, `壳文件的 name 应为 ${name}`);
    assert.equal(f_frontmatter(shell, 'description'), f_frontmatter(packed, 'description'), `${name} 壳与包内技能的 description 应一致`);
    // 预期 2：壳正文只写运行时读取指引与 init 兜底，不带技能正文。
    const body = f_bodyAfterFrontmatter(shell);
    assert.match(body, new RegExp(`agent-team-board/runtime/skills/${name}/SKILL\\.md`), `${name} 壳正文应指向 runtime 技能路径`);
    assert.match(body, /atb init/, `${name} 壳正文应提示文件不存在时先执行 atb init`);
    assert.doesNotMatch(body, /^## /m, `${name} 壳正文不应携带技能章节正文`);
  }
  // 预期 3：插件清单指向壳目录，package.json files 收录 plugin。
  for (const manifest of ['.zcode-plugin/plugin.json', '.codex-plugin/plugin.json']) {
    const data = JSON.parse(f_read(manifest));
    assert.equal(data.skills, './plugin/skills', `${manifest} 的 skills 字段应指向 ./plugin/skills`);
  }
  assert.ok(JSON.parse(f_read('package.json')).files.includes('plugin'), 'package.json files 应收录 plugin 目录');
  // 预期 4：包内 skills/ 保留完整正文（继续作为非 atb 项目复制来源）。
  assert.match(f_read('skills/atb-req/SKILL.md'), /数据规范/, '包内 atb-req 应保留完整正文');
});

/**
 * 场景：SC-08 根 AGENTS.md 技能指针指向 runtime 路径并修复悬空引用。
 * 输入：真实仓库文件 AGENTS.md、AGENTS_en.md。
 * 预期：AGENTS.md 的技能阅读指针（atb-req 入口与收尾、atb-refine、atb-dev）写
 *       agent-team-board/runtime/skills/… 路径；不再引用已迁出的 skills/atb-req/atb-test-writing.md；
 *       AGENTS_en.md 同步出现 runtime 的 atb-req 路径。
 * 单号：REQ-20261215-008。
 */
test('SC-08 根AGENTS技能指针指向runtime并修复悬空引用', async function testRootAgentsPointToRuntimeSkillPaths(t) {
  // 输入：真实入口 + 根协作规则文档。
  await f_entry(t);
  const agents = f_read('AGENTS.md');
  const agentsEn = f_read('AGENTS_en.md');
  assert.ok(agents, 'AGENTS.md 应存在');
  assert.ok(agentsEn, 'AGENTS_en.md 应存在');
  // 预期 1：技能阅读指针指向 runtime 路径。
  for (const rel of ['atb-req/SKILL.md', 'atb-req/closeout.md', 'atb-refine/SKILL.md', 'atb-dev/SKILL.md']) {
    assert.ok(agents.includes(`agent-team-board/runtime/skills/${rel}`), `AGENTS.md 应以 runtime 路径引用 ${rel}`);
  }
  // 预期 2：悬空的旧测试规范引用修复。
  assert.doesNotMatch(agents, /skills\/atb-req\/atb-test-writing\.md/, 'AGENTS.md 不应再引用已迁出的 skills/atb-req/atb-test-writing.md');
  assert.match(agents, /agent-team-board\/runtime\/skills\/atb-refine-ext\/test-writing\.md/, 'AGENTS.md 的测试规范指针应改指 runtime 下 atb-refine-ext/test-writing.md');
  // 预期 3：英文版同步。
  assert.match(agentsEn, /agent-team-board\/runtime\/skills\/atb-req/, 'AGENTS_en.md 应同步指向 runtime 的 atb-req 路径');
});

/**
 * 场景：SC-09 命令模板里的技能链接改指 runtime 路径。
 * 输入：真实仓库文件 commands/req.md、bug.md、dev.md、board.md。
 * 预期：四份命令模板都以 agent-team-board/runtime/skills/… 引用技能文档，不再保留 ../skills/…
 *       的插件包相对链接。
 * 单号：REQ-20261215-008。
 */
test('SC-09 命令模板技能链接改指runtime路径', async function testCommandTemplatesPointToRuntimeSkillPaths(t) {
  // 输入：真实入口 + 四份命令模板。
  await f_entry(t);
  for (const cmd of ['req', 'bug', 'dev', 'board']) {
    const text = f_read(`commands/${cmd}.md`);
    // 预期 1：runtime 路径出现、插件包相对链接移除。
    assert.ok(text, `commands/${cmd}.md 应存在`);
    assert.match(text, /agent-team-board\/runtime\/skills\//, `commands/${cmd}.md 应以 runtime 路径引用技能`);
    assert.doesNotMatch(text, /\.\.\/skills\//, `commands/${cmd}.md 不应再保留 ../skills/ 插件包相对链接`);
  }
});

/**
 * 场景：SC-10 通用技能扩展指引改查 runtime/skills 同名目录。
 * 输入：真实仓库文件三个通用技能的 SKILL.md。
 * 预期：每个入口的扩展指引检查 agent-team-board/runtime/skills/<技能名>-ext/SKILL.md，不再写
 *       「检查项目根下是否存在 skills/<技能名>-ext/SKILL.md」。
 * 单号：REQ-20261215-008。
 */
test('SC-10 扩展指引改查runtime同名目录', async function testExtensionPointersCheckRuntimeSkillsDir(t) {
  // 输入：真实入口 + 三个入口文档。
  await f_entry(t);
  for (const name of ['atb-req', 'atb-refine', 'atb-dev']) {
    const skill = f_read(`skills/${name}/SKILL.md`);
    // 预期 1：运行时扩展路径出现，旧「项目根下 skills/」表述移除。
    assert.ok(skill, `skills/${name}/SKILL.md 应存在`);
    assert.match(skill, new RegExp(`agent-team-board/runtime/skills/${name}-ext/SKILL\\.md`), `${name} 扩展指引应检查 runtime 下的同名目录`);
    assert.doesNotMatch(skill, new RegExp(`项目根下是否存在 .?skills/${name}-ext`), `${name} 扩展指引不应再指向项目根 skills/`);
  }
});

/**
 * 场景：SC-11 参考文档章节引用守护：每章节被技能主干规则引用，规则映射真实存在。
 * 输入：skills/references/ 五份文档的全部 ## 章节；三个通用技能目录的主干文档；
 *       node_modules/atb-eslint-plugin 的规则文件清单。
 * 预期：每个「文档名 › 章节标题」标记（允许空白差异、标题逐字匹配）至少出现在一处主干文档；
 *       无人认领的章节列入失败清单；SPEC-14 映射登记的 atb-eslint-plugin 规则文件全部真实存在。
 * 单号：REQ-20261215-008。
 */
test('SC-11 章节引用守护覆盖参考文档每个章节', async function testReferenceSectionsAreClaimedBySkillRules(t) {
  // 输入：真实入口 + 参考文档与主干文档。
  await f_entry(t);
  const mainText = f_skillMainText();
  const docs = ['test-comments.md', 'test-writing.md', 'test-entry.md', 'access-levels.md', 'plain-language.md'];
  const unclaimed = [];
  for (const doc of docs) {
    const sections = f_referenceSections(doc);
    // 预期 1：每份文档都解析出章节（稳定标题是引用机制的前提）。
    assert.ok(sections.length >= 2, `skills/references/${doc} 应解析出稳定章节（实际 ${sections.length} 个）`);
    for (const section of sections) {
      const marker = new RegExp(`${f_escapeRegExp(doc)}\\s*›\\s*${f_escapeRegExp(section)}`);
      if (!marker.test(mainText)) unclaimed.push(`${doc} › ${section}`);
    }
  }
  // 预期 2：全部章节都有认领，未认领章节逐条列出。
  assert.deepEqual(unclaimed, [], `以下参考文档章节还没有被技能主干规则或检查文案引用（文档名 › 章节名）：\n${unclaimed.join('\n')}`);
  // 预期 3：SPEC-14 映射登记的 Node 侧规则在已安装的 atb-eslint-plugin 中真实存在。
  for (const rule of ['no-missing-test-comment', 'no-wrong-access-level', 'no-out-of-level-access', 'no-undeclared-entry-in-test', 'no-missing-bin-tests', 'no-fixed-sleep-in-test', 'no-invalid-test-assertions']) {
    assert.ok(f_read(`node_modules/atb-eslint-plugin/scripts/rules/${rule}.mjs`) !== null, `映射登记的 lint 规则 ${rule} 应真实存在于 atb-eslint-plugin`);
  }
});

/**
 * 场景：SC-12 回执前自查清单收口无法用 lint 检查的要求。
 * 输入：真实仓库文件 skills/atb-req/closeout.md。
 * 预期：收尾规则含「回执/上报前自查清单」，逐项覆盖 plain-language.md 行文要求与 test-writing.md
 *       的等待时机、基线断言等非 lint 设计原则。
 * 单号：REQ-20261215-008。
 */
test('SC-12 收尾规则含非lint要求的回执前自查清单', async function testCloseoutCarriesPreReceiptSelfCheck(t) {
  // 输入：真实入口 + 收尾规则文档。
  await f_entry(t);
  const closeout = f_read('skills/atb-req/closeout.md');
  assert.ok(closeout, 'skills/atb-req/closeout.md 应存在');
  // 预期 1：自查清单存在并覆盖两份非 lint 参考文档的要求。
  assert.match(closeout, /自查/, '收尾规则应含回执前自查清单');
  assert.match(closeout, /plain-language/, '自查清单应覆盖 plain-language 的行文要求');
  assert.match(closeout, /test-writing/, '自查清单应覆盖 test-writing 的等待与基线设计原则');
});
