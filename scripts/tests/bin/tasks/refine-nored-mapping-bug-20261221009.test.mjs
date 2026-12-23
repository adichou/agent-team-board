// BUG-20261221-009 被识别为 TypeScript 但测试是 .mjs 的项目：无红灯声明与编号规格映射的互锁。
// 本文件 2 个关联用例（SC-02 / SC-03）。实现未落地时均为有效断言红灯（ERR_ASSERTION）。
// 覆盖面：refine done 携带理由合规的无红灯声明且用例文档无 code-ref 引用块时，编号规格映射
// 核对应豁免「每项规格至少一个用例引用」（其余要求保持），声明收尾通过且按既有口径不自动转
// 计划、条目保持 accepted 待人工核对（SC-02，当前映射逐项报「没有用例引用」拦下）；引用块仍
// 在时的冲突报错应同时写明「去掉声明按常规红灯核验」与「去掉引用块按无红灯声明收尾」两条出
// 路（SC-03，当前报错只有前一条，执行者两条路各试一遍才发现被锁死）。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（refine next/done）；看板数据与项目
// 文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）。SC-02 全程无引用块、无外部命令核验点；
// SC-03 在引用冲突处被拒，不进入 lint 与红灯执行。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import os from 'litenvi-node/lite-os.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import path from 'node:path';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_ID = 'BUG-20261221-009';

// 样例 JS 测试文件（SC-03 的引用目标，只在冲突报错场景登记，不进入执行）。
const f_SAMPLE_FILE = 'scripts/tests/bin/tasks/sample.test.mjs';
const f_SAMPLE_CASE = { title: '新行为', name: 'testNewBehavior' };
const f_SAMPLE_SOURCE = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
/**
 * 场景：BUG-20261221-009 假条目的红灯输入——无红灯声明下引用块仍在的冲突形态。
 * 输入：atb refine done 对本文件 code-ref-js 引用的声明冲突判定结果；本用例经 lite 命令
 * 边界执行真实帮助命令，命令成功而样本期望退出码 1，构成有效断言红灯。
 * 预期：冲突报错写明两条出路（本用例在冲突处被拒、不进入执行，仅作登记形态存在）。
 * 单号：BUG-20261221-009
 */
test('${f_SAMPLE_CASE.title}', async function ${f_SAMPLE_CASE.name}(t) {
  child.t_mock();
  t_install();
  t.after(() => { child.t_unmock(); });
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '红灯输入：帮助命令成功时，期望退出码 1 应产生断言失败');
});
`;

// 假世界条目文档：README 预期行为与规格清单共用同一编号（EXPECT-01），用例文档逐项映射；
// withRefs=false 时用例文档只有同编号条目、完整规格文字与 SC 说明块，没有引用块（无红灯
// 声明的并存形态）。
const f_SPEC_TITLE = '确无红灯新行为的条目用无红灯声明收尾且通过规格映射';
const f_SPEC_TEXT = '本条目经人工确认确无红灯新行为，refine done 携带理由合规的无红灯声明且用例文档无 code-ref 引用块时，规格映射核对豁免「每项规格至少一个用例引用」（同编号条目、完整规格文字一致、专用用例块或有效豁免行保持），声明收尾通过。';
function f_itemDocs(refs) {
  return {
    readme: [
      `# ${f_ID} 无红灯声明与规格映射互锁`, '', '## 问题现象', '无红灯声明收尾被编号规格映射拦下。', '',
      '## 复现步骤', '1. 编号规格条目用无红灯声明收尾 refine done。', '',
      '## 预期行为', '', `### EXPECT-01 ${f_SPEC_TITLE}`, '', f_SPEC_TEXT, '',
      '### 界面设计', '', '不涉及界面改动。', '', '#### 界面展示', '', '不涉及界面改动。', '',
      '## 规格', '', `- **EXPECT-01 ${f_SPEC_TITLE}**：${f_SPEC_TEXT}`, '',
    ].join('\n'),
    cases: [
      '# 测试用例 — ' + f_ID, '', '## 用例统计', '无红灯声明收尾：本条目无新行为红灯用例，映射要求随声明豁免。', '',
      '## 具体用例', '', `### EXPECT-01 ${f_SPEC_TITLE}`, '', `${f_SPEC_TITLE}：${f_SPEC_TEXT}`, '',
      `##### SC-01 ${f_SPEC_TITLE}`, '',
      '- 对应预期行为：EXPECT-01。无红灯声明下的专用用例说明块（不引用用例文件）。', '',
      ...refs, '',
    ].join('\n'),
  };
}

// code-ref 引用块（块内 JSON 含 path 与 method）。
const f_ref = (rel, method) => '```code-ref-js\n' + JSON.stringify({ path: rel, method }) + '\n```';

// ---------- AI 分析世界：refine next → 写文档 → refine done ----------

// 私有：装配未声明 atb.language 的混合栈项目（清单声明 litenvi-node 与 typescript）并领取分析
// 运行；refs 是写入条目用例文档的引用块清单（SC-02 传空表，SC-03 传样例引用）。
async function f_refineWorld(t, refs) {
  // 项目与条目工作区是同级目录：依赖链接放在共同物理父目录上，Node 的真实依赖解析同时服务
  // 内存项目与其条目工作区。链接必须在 t_mock 前经 lite-fs 的真实直通创建——t_mock 后符号
  // 链接是内存卷条目，真实模块解析看不见。
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-nored-mapping-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_DOC = `${f_BOARD}/data/bugs/${f_ID}`;
  t.after(() => {
    mgr.command('node').t_onRun(null);
    mgr.command('git').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_TEMP, { recursive: true, force: true });
  });
  fs.t_mock({ exclude: [f_REPOSITORY, fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')))] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} 无红灯声明互锁\n\n## 现象\n\n待完善。\n`);
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  // 假项目清单自建，不照抄本仓清单（本仓已声明 atb.language=js，照抄前提失效）：声明
  // litenvi-node 与 typescript 依赖、用例是 .test.mjs、不写 atb 字段。
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({
    name: 'mixed-stack-demo', private: true,
    scripts: { test: 'node --test "scripts/tests/**/*.test.mjs"' },
    bin: { atb: 'scripts/atb.mjs' },
    dependencies: { 'litenvi-node': '1.3.0', typescript: '5.9.3' },
    devDependencies: { eslint: '9.39.4', 'atb-eslint-plugin': '1.3.0' },
  }, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  if (refs.length) fs.writeFileSync(`${f_ROOT}/${f_SAMPLE_FILE}`, f_SAMPLE_SOURCE);
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ version: 1, refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'bug', status: 'accepted', title: '无红灯声明互锁', createdAt: '2026-12-21T00:00:00Z', history: [] }));
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  git.i_run(['add', '--', '.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts', 'agent-team-board/data']);
  git.i_run(['commit', '-m', `chore: 测试基线 ${f_ID}`]);
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1', '--json']);
  const run = JSON.parse(next.out.trim());
  const docs = f_itemDocs(refs);
  fs.writeFileSync(`${run.itemDir}/README.md`, docs.readme);
  fs.writeFileSync(`${run.itemDir}/design.md`, `# 设计 ${f_ID}\n\n无红灯声明与映射并存。\n`);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, docs.cases);
  return { agent, run, f_BOARD };
}

/**
 * 场景：SC-02 无红灯声明加编号规格清单（无引用块）的 refine done 通过并留存声明。
 * 输入：【文件】清单声明 litenvi-node 与 typescript、不写 atb 字段的 Node 项目；条目 README
 * 按编号列出规格清单，test-cases.md 有同编号条目、完整规格文字与 SC 说明块但没有引用块；
 * 设置开启 autoPlanAfterDone；【命令】refine next 写文档后 refine done --no-red-tests --reason --json。
 * 预期：SC-02 无红灯声明加编号规格清单的 refine done 通过并留存声明（下列各项逐条成立）。
 * 预期 1（红灯断言）：refine done 退出码 0（当前实现映射逐项报「没有用例引用」、退出码非 0）。
 * 预期 2（红灯断言）：回执 result 为 done 且带 noRedTests 标记。
 * 预期 3（红灯断言）：无红灯声明按既有口径不自动转入计划（autoPlan.reason 为 no-red-tests），
 * 条目保持 accepted 待人工核对。
 * 单号：BUG-20261221-009（EXPECT-02）。
 */
test('SC-02 无红灯声明加编号规格清单的 refine done 通过并留存声明', async function testNoRedDeclarationPassesNumberedSpecMapping(t) {
  // 输入：装配假项目，条目文档无引用块，提交无红灯声明收尾
  const { agent, run, f_BOARD } = await f_refineWorld(t, []);
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '确无红灯新行为，声明收尾', '--no-red-tests', '--reason', '本条目为流程规则澄清，无可执行红灯用例，经人工确认按无红灯口径收尾', '--json']);
  const text = `${String(result.err || '')}\n${String(result.out || '')}`;
  // 预期 1：声明与映射并存，refine done 通过
  assert.equal(result.code, 0, `无红灯声明与编号规格映射应可并存，实际退出码 ${result.code}：${text.slice(0, 400)}`);
  // 预期 2：回执为 done 且留存无红灯声明
  const receipt = JSON.parse(String(result.out || '').trim());
  assert.equal(receipt.result, 'done', `回执应为 done，实际：${text.slice(0, 400)}`);
  assert.equal(receipt.noRedTests, true, `回执应带 noRedTests 标记，实际：${text.slice(0, 400)}`);
  // 预期 3：无红灯声明不自动转入计划，条目保持 accepted 待人工核对
  assert.equal(receipt.autoPlan && receipt.autoPlan.reason, 'no-red-tests', `无红灯声明应跳过自动转入计划，实际：${JSON.stringify(receipt.autoPlan)}`);
  const state = JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, 'utf8'));
  assert.equal(state.status, 'accepted', `无红灯条目应保持 accepted 待人工核对，实际 ${state.status}`);
});

/**
 * 场景：SC-03 引用块与无红灯声明冲突时，报错写明两条出路。
 * 输入：同 SC-02 的装配，但 test-cases.md 登记指向 .mjs 样例的引用块后提交无红灯声明。
 * 预期：SC-03 引用块与无红灯声明冲突时报错写明两条出路（下列各项逐条成立）。
 * 预期 1（基线）：退出码非 0，报错含「去掉声明按常规核验」（既有出路）。
 * 预期 2（红灯断言）：报错同时写明「去掉引用块按无红灯声明收尾」这条出路（当前实现没有，
 * 执行者两条路各试一遍才发现被锁死）。
 * 单号：BUG-20261221-009（EXPECT-02）。
 */
test('SC-03 引用块与无红灯声明冲突时报错写明两条出路', async function testConflictErrorNamesBothRoutes(t) {
  // 输入：装配假项目，条目文档带引用块，提交无红灯声明收尾
  const refs = [f_ref(f_SAMPLE_FILE, f_SAMPLE_CASE.name)];
  const { agent, run } = await f_refineWorld(t, refs);
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '声明收尾', '--no-red-tests', '--reason', '确无红灯新行为']);
  const text = `${String(result.err || '')}\n${String(result.out || '')}`;
  // 预期 1：冲突被拒（基线）且报错含既有出路「去掉声明按常规核验」
  assert.notEqual(result.code, 0, `引用块与无红灯声明冲突应被拒，实际退出码 ${result.code}：${text.slice(0, 400)}`);
  assert.ok(text.includes('去掉声明'), `报错应写明「去掉声明按常规核验」这条既有出路：${text.slice(0, 400)}`);
  // 预期 2：报错同时写明「去掉引用块按无红灯声明收尾」这条新出路
  assert.ok(text.includes('去掉引用块'), `报错应写明「去掉引用块按无红灯声明收尾」这条出路：${text.slice(0, 400)}`);
});
