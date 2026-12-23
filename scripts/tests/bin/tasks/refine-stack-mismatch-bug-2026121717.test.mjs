// BUG-20261217-017 AI 分析创建用例时如果用例的技术栈和源码的技术栈不一致，ATB 需要检测并报错让
// AI 更改：本单 2 个关联用例。实现未落地时两例均为有效断言红灯（ERR_ASSERTION）。
// 覆盖面：识别为 TypeScript 的项目（清单声明 typescript）在 refine done 时新登记 code-ref-js
// 引用指向 .mjs 测试文件，应被「用例技术栈与项目源码技术栈不一致」拒绝并点名文件、提示改用
// .ts（SC-01）；拒绝发生在完成记账之前，条目保持 accepted、运行未收尾，可原 RUN-ID 重试（SC-02）。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（refine next/done）；看板数据与项目
// 文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；node --test / ESLint 在外部命令边界承接——
// node --test 回答样例红灯 TAP，ESLint 用仓库真实配置检查样例 JS 文件，命令账本作观测面。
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
import { Linter } from 'eslint';
import { createConfig } from '../../../../eslint.config.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_ID = 'BUG-20261217-017';

// 样例 JS 测试文件（引用目标，JS 系扩展名 .mjs——本单判定为不一致的形态）：真实帮助命令成功但
// 样本期望退出码 1，构造红灯。
const f_SAMPLE_FILE = 'scripts/tests/bin/tasks/sample.test.mjs';
const f_SAMPLE_CASE = { title: '新行为', name: 'testNewBehavior' };
const f_SAMPLE_SOURCE = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
/** 场景：给核验器提供 JS 侧红灯输入，真实帮助命令成功但样本期望退出码 1。 输入：样本 CLI 的 --help 命令，经 mock agent 命令通道真实执行。 预期：退出码 1，样本期望与实际不符（红灯输入）。 单号：BUG-20261217-017 */
test('${f_SAMPLE_CASE.title}', async function ${f_SAMPLE_CASE.name}(t) {
  child.t_mock();
  t_install();
  t.after(() => { child.t_unmock(); });
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '红灯输入：帮助命令成功时，期望退出码 1 应产生断言失败');
});
`;

// 真实 .ts 测试文件（BUG-20261221-009 夹具修订）：门槛判定改看项目自身测试文件形态后，「未声明
// + 实际存在 .ts 测试文件」的假项目才继续命中技术栈门槛——夹具补这个文件让前提成立，断言不动。
const f_TS_TEST_FILE = 'scripts/tests/bin/tasks/sample-ts.test.ts';
const f_TS_TEST_SOURCE = `import { test } from 'node:test';
/** 场景：占位——证明项目自身实际存在 .ts 测试文件（技术栈门槛的判定依据）。 */
test('占位', function placeholderCaseForTsStack(t) {
  // 该文件在本场景只作为测试文件形态存在，不被执行。
});
`;

// 假世界条目文档：README 预期行为与用例文档共用同一规格文字，登记 refs 中的引用块。
function f_itemDocs(refs) {
  const specText = '项目识别为 TypeScript 技术栈时，本轮新登记 code-ref-js 引用指向 JS 系扩展名（.js/.mjs/.cjs）测试文件的，refine done 红灯核验拒绝完成并点名文件、提示改用 .ts（.test.ts 命名）。';
  return {
    readme: [
      `# ${f_ID} 用例技术栈不一致检测`, '', '## 问题现象', 'TS 项目登记 mjs 用例，refine done 未报错。', '',
      '## 复现步骤', '1. TS 项目领取分析并登记 mjs 用例后 refine done。', '',
      '## 预期行为', '', `### EXPECT-01 TS 项目新登记 JS 扩展名用例时 refine done 检测不一致并拒绝`, '',
      specText, '', '### 界面设计', '', '不涉及界面改动。', '', '#### 界面展示', '', '不涉及界面改动。', '',
    ].join('\n'),
    cases: [
      '# 测试用例 — ' + f_ID, '', '## 用例统计', '登记引用与规格映射见下。', '',
      '## 具体用例', '', `### EXPECT-01 TS 项目新登记 JS 扩展名用例时 refine done 检测不一致并拒绝`, '',
      specText, '', '##### SC-01 登记 mjs 用例 refine done 被拒绝', '', refs.join('\n'), '',
    ].join('\n'),
  };
}

// code-ref 引用块（块内 JSON 含 path 与 method）。
const f_ref = (rel, method) => '```code-ref-js\n' + JSON.stringify({ path: rel, method }) + '\n```';

// node 命令边界：node --test 回答样例红灯 TAP；ESLint 用仓库真实配置检查目标文件；其余调用回落内置实现。
function f_nodeBoundary(call) {
  if (call.argv.includes('--test')) {
    return {
      status: 1,
      stdout: `TAP version 13\nnot ok 1 - ${f_SAMPLE_CASE.title}\n  ---\n  code: 'ERR_ASSERTION'\n  ...\n1..1\n`,
      stderr: '',
    };
  }
  if (!String(call.argv[0] || '').includes('eslint')) return undefined;
  const cwd = call.options.cwd;
  const files = call.argv.filter((arg) => arg.endsWith('.mjs') && !arg.includes('eslint'));
  const results = files.map((file) => {
    const filename = path.resolve(cwd, file);
    const messages = new Linter({ cwd }).verify(fs.readFileSync(filename, 'utf8'), createConfig(), { filename });
    return { filePath: filename, messages, errorCount: messages.filter((m) => m.severity === 2).length, warningCount: messages.filter((m) => m.severity === 1).length };
  });
  return { status: results.some((r) => r.errorCount || r.warningCount) ? 1 : 0, stdout: JSON.stringify(results), stderr: '' };
}

// ---------- AI 分析世界：refine next → 写文档 → refine done ----------

// 私有：装配独立 TypeScript 识别项目（清单声明 litenvi-node 与 typescript、样例 .mjs 测试文件）
// 并领取分析运行；refs 是写入条目用例文档的引用块清单。
async function f_refineWorld(t, refs) {
  // 项目与条目工作区是同级目录：依赖链接放在共同物理父目录上，Node 的真实依赖解析同时服务
  // 内存项目与其条目工作区（ESLint 核验会在工作区解析 eslint）。链接必须在 t_mock 前经
  // lite-fs 的真实直通创建——t_mock 后符号链接是内存卷条目，真实模块解析看不见。
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-stack-mismatch-')));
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
  mgr.command('node').t_onRun(f_nodeBoundary);
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  fs.mkdirSync(f_DOC, { recursive: true });
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} 用例技术栈不一致检测\n\n## 现象\n\n待完善。\n`);
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  // 本仓清单自 REQ-20261218-014 起显式声明 atb.language=js——夹具前提是「清单声明 typescript、按
  // 依赖自动识别为 TS」的项目，不继承宿主仓的显式声明（夹具修订登记于 BUG-20261220-001；
  // BUG-20261221-009 起另补真实 .ts 测试文件，门槛判定改看项目自身测试文件形态后前提仍成立）
  const manifest = { ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } };
  delete manifest.atb;
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify(manifest, null, 2) + '\n');
  fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/${f_SAMPLE_FILE}`, f_SAMPLE_SOURCE);
  fs.writeFileSync(`${f_ROOT}/${f_TS_TEST_FILE}`, f_TS_TEST_SOURCE);
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ version: 1, refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'bug', status: 'accepted', title: '用例技术栈不一致检测', createdAt: '2026-12-17T00:00:00Z', history: [] }));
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
  fs.writeFileSync(`${run.itemDir}/design.md`, `# 设计 ${f_ID}\n\n检测放在 refine done 红灯核验的引用解析阶段。\n`);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, docs.cases);
  return { agent, run, f_ROOT, f_BOARD };
}

/**
 * 场景：SC-01 TS 项目新登记 .mjs 用例时 refine done 检测技术栈不一致并拒绝。
 * 输入：【文件】清单声明 litenvi-node 与 typescript 的 Node 项目、具名红灯样例用例
 * scripts/tests/bin/tasks/sample.test.mjs、条目 test-cases.md 用 code-ref-js 引用该 .mjs 文件；
 * 【命令】node --test 装配为断言失败 TAP（红灯输入）、ESLint 用仓库真实配置放行样例；
 * refine next 写文档后 refine done。
 * 预期：SC-01 TS 项目登记 mjs 用例 refine done 检测不一致并拒绝（下列各项逐条成立）。
 * 预期 1（红灯断言）：refine done 退出码非 0（当前实现核验放行、退出码 0）。
 * 预期 2（红灯断言）：错误输出点名不一致的 .mjs 文件路径。
 * 预期 3（红灯断言）：错误输出提示改用 .ts。
 * 单号：BUG-20261217-017（EXPECT-01）。
 */
test('SC-01 TS 项目登记 mjs 用例 refine done 检测不一致并拒绝', async function testRefineDoneRejectsJsCasesInTsProject(t) {
  // 输入：装配 TS 识别项目并登记 .mjs 引用，提交 refine done
  const refs = [f_ref(f_SAMPLE_FILE, f_SAMPLE_CASE.name)];
  const { agent, run } = await f_refineWorld(t, refs);
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全用例技术栈一致性检测']);
  const text = `${String(result.err || '')}\n${String(result.out || '')}`;
  // 预期 1：refine done 应拒绝完成
  assert.notEqual(result.code, 0, `TS 项目登记 .mjs 用例时 refine done 应拒绝，实际退出码 ${result.code}：${text.slice(0, 300)}`);
  // 预期 2：错误点名不一致文件路径
  assert.ok(text.includes(f_SAMPLE_FILE), `错误应点名不一致的测试文件 ${f_SAMPLE_FILE}：${text.slice(0, 300)}`);
  // 预期 3：错误提示改用 .ts
  assert.ok(/\.ts\b|\.test\.ts/.test(text), `错误应提示改用 .ts 扩展名：${text.slice(0, 300)}`);
});

/**
 * 场景：SC-02 拒绝发生在完成记账之前，条目保持可重试状态。
 * 输入：同 SC-01 的装配与操作（独立世界，互不影响）。
 * 预期：SC-02 拒绝后条目保持 accepted 且运行可原 RUN-ID 重试（下列各项逐条成立）。
 * 预期 1（红灯断言）：refine done 拒绝后条目状态仍为 accepted（当前实现放行后自动转 planned）。
 * 预期 2（红灯断言）：用原 RUN-ID 再次 refine done 不会被「运行已收尾」拒绝（当前实现首轮即
 * 收尾，重试报已收尾）。
 * 单号：BUG-20261217-017（EXPECT-02）。
 */
test('SC-02 拒绝后条目保持 accepted 且运行可原 RUN-ID 重试', async function testFailedDoneKeepsItemRetryable(t) {
  // 输入：同 SC-01 装配；refine done 首轮被拒后核对状态并重试
  const refs = [f_ref(f_SAMPLE_FILE, f_SAMPLE_CASE.name)];
  const { agent, run, f_BOARD } = await f_refineWorld(t, refs);
  const first = await agent.run(['refine', 'done', run.runId, '--summary', '补全用例技术栈一致性检测']);
  // 预期 1：拒绝后条目状态仍为 accepted
  const state = JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, 'utf8'));
  assert.notEqual(first.code, 0, `前置：首轮 refine done 应拒绝，实际退出码 ${first.code}`);
  assert.equal(state.status, 'accepted', `拒绝应发生在完成记账之前，条目应保持 accepted，实际 ${state.status}`);
  // 预期 2：原 RUN-ID 重试不得报「运行已收尾」
  const retry = await agent.run(['refine', 'done', run.runId, '--summary', '修正用例技术栈后重试']);
  const retryText = `${String(retry.err || '')}\n${String(retry.out || '')}`;
  assert.ok(!retryText.includes('已收尾'), `运行未收尾才可原 RUN-ID 重试，重试输出不应含「已收尾」：${retryText.slice(0, 300)}`);
});
