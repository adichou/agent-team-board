// BUG-20261220-001 技术栈一致性门槛把「清单声明 typescript 依赖」直接等同于「项目是 TS 项目」：
// REQ-20261218-014 合回后，项目可在 package.json 用 "atb": { "language": "js" } 显式声明来解除误拒，
// 但未声明的混合栈项目（声明 typescript 依赖、用例是 .mjs）登记 .mjs 用例时，门槛的拒绝提示仍只说
// 「应使用 .ts 扩展名」，不告诉用户可以声明 atb.language——按提示改 .test.ts 在没有 tsx 的项目里同样
// 跑不起来，分析无法收口。本单 1 个关联用例。实现未落地时为有效断言红灯（ERR_ASSERTION）。
// 覆盖面：未声明 atb.language、清单声明 typescript 依赖、以 .mjs 为用例形态的 Node 项目，refine done
// 新登记 code-ref-js 引用指向 .mjs 测试文件被拒时，拒绝提示应同时给出「在 package.json 声明
// atb.language 为 js」这条出路（SC-01）。声明 js 后放行由 REQ-20261218-014 既有用例覆盖；
// 纯 TS 项目仍拒绝由 BUG-20261217-017 既有用例覆盖。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（refine next/done）；看板数据与项目
// 文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；node --test / ESLint 在外部命令边界承接——
// ESLint 用仓库真实配置检查样例 JS 文件，命令账本作观测面。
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
const f_ID = 'BUG-20261220-001';

// 样例 JS 测试文件（引用目标，JS 系扩展名 .mjs——门槛判定为不一致的形态）：真实帮助命令成功但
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
// + 实际存在 .ts 测试文件」的假项目才继续命中技术栈门槛、拒绝提示（含本单断言的声明出路提示）
// 才继续出现——夹具补这个文件让前提成立，断言不动。
const f_TS_TEST_FILE = 'scripts/tests/bin/tasks/sample-ts.test.ts';
const f_TS_TEST_SOURCE = `import { test } from 'node:test';
/** 场景：占位——证明项目自身实际存在 .ts 测试文件（技术栈门槛的判定依据）。 */
test('占位', function placeholderCaseForTsStack(t) {
  // 该文件在本场景只作为测试文件形态存在，不被执行。
});
`;

// 假世界条目文档：README 预期行为与用例文档共用同一规格文字，登记 refs 中的引用块。
const f_SPEC_TEXT = '未在 package.json 声明 atb.language、清单声明 typescript 依赖、以 JS 系扩展名（.js/.mjs/.cjs）测试文件为用例形态的项目，refine done 新登记 code-ref-js 引用指向 JS 系测试文件被技术栈一致性门槛拒绝时，拒绝提示在点名文件、提示改用 .test.ts 的同时，写明项目可在 package.json 用 "atb": { "language": "js" } 显式声明为 JS 项目来解除拒绝。';
function f_itemDocs(refs) {
  return {
    readme: [
      `# ${f_ID} 技术栈门槛拒绝提示未给出显式声明出路`, '', '## 问题现象', '未声明的混合栈项目登记 mjs 用例，refine done 被拒，提示只说改用 .test.ts。', '',
      '## 复现步骤', '1. 未声明的混合栈项目领取分析并登记 mjs 用例后 refine done。', '',
      '## 预期行为', '', `### EXPECT-01 未声明的混合栈项目被拒时提示写明 atb.language 声明出路`, '',
      f_SPEC_TEXT, '', '### 界面设计', '', '不涉及界面改动。', '', '#### 界面展示', '', '不涉及界面改动。', '',
    ].join('\n'),
    cases: [
      '# 测试用例 — ' + f_ID, '', '## 用例统计', '登记引用与规格映射见下。', '',
      '## 具体用例', '', `### EXPECT-01 未声明的混合栈项目被拒时提示写明 atb.language 声明出路`, '',
      '##### SC-01 未声明的混合栈项目登记 mjs 用例被拒且提示写明 atb.language 出路', '', refs.join('\n'), '',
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

// 私有：装配未声明 atb.language 的混合栈项目（清单声明 litenvi-node 与 typescript、样例 .mjs 测试文件）
// 并领取分析运行；refs 是写入条目用例文档的引用块清单。
async function f_refineWorld(t, refs) {
  // 项目与条目工作区是同级目录：依赖链接放在共同物理父目录上，Node 的真实依赖解析同时服务
  // 内存项目与其条目工作区（ESLint 核验会在工作区解析 eslint）。链接必须在 t_mock 前经
  // lite-fs 的真实直通创建——t_mock 后符号链接是内存卷条目，真实模块解析看不见。
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-stack-gate-')));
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
  // 假项目清单自建，不照抄本仓清单（本仓自 REQ-20261218-014 起已声明 atb.language=js，照抄前提失效）：
  // 声明 litenvi-node 与 typescript 依赖、用例是 .test.mjs、不写 atb 字段；BUG-20261221-009 起
  // 另补真实 .ts 测试文件，门槛判定改看项目自身测试文件形态后本单断言的拒绝场景仍成立。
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
 * 场景：SC-01 未声明 atb.language 的混合栈项目（清单声明 typescript 依赖、用例为 .mjs 形态）新登记
 * .mjs 用例时，refine done 被技术栈一致性门槛拒绝，且拒绝提示写明 atb.language 声明这条出路。
 * 输入：【文件】清单声明 litenvi-node 与 typescript、不写 atb 字段、test 脚本为 node --test 加 mjs
 * 通配的 Node 项目、具名红灯样例用例 scripts/tests/bin/tasks/sample.test.mjs、条目 test-cases.md 用
 * code-ref-js 引用该 .mjs 文件；【命令】node --test 装配为断言失败 TAP（红灯输入）、ESLint 用仓库
 * 真实配置放行样例；refine next 写文档后 refine done。
 * 预期：SC-01 未声明的混合栈项目登记 mjs 用例被拒且提示写明 atb.language 出路（下列各项逐条成立）。
 * 预期 1（基线）：未声明时按自动识别为 TS，refine done 退出码非 0（014 SPEC-03 规定的既有行为）。
 * 预期 2（基线）：拒绝提示点名样例文件并提示改用 .test.ts（BUG-20261217-017 的既有提示）。
 * 预期 3（红灯断言）：拒绝提示写明可在 package.json 声明 atb.language 为 js（当前实现只提示 .test.ts）。
 * 单号：BUG-20261220-001（EXPECT-01）。
 */
test('SC-01 未声明的混合栈项目登记 mjs 用例被拒且提示写明 atb.language 出路', async function testRejectionHintMentionsManifestLanguage(t) {
  // 输入：装配未声明的混合栈项目并登记 .mjs 引用，提交 refine done
  const refs = [f_ref(f_SAMPLE_FILE, f_SAMPLE_CASE.name)];
  const { agent, run } = await f_refineWorld(t, refs);
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全技术栈门槛拒绝提示的用例']);
  const text = `${String(result.err || '')}\n${String(result.out || '')}`;
  // 预期 1：未声明时沿用自动检测，门槛照旧拒绝
  assert.notEqual(result.code, 0, `未声明的混合栈项目应被门槛拒绝，实际退出码 ${result.code}：${text.slice(0, 300)}`);
  // 预期 2：拒绝提示点名文件并提示改用 .test.ts
  assert.ok(text.includes(`${f_SAMPLE_FILE} 与项目源码技术栈不一致`), `拒绝提示应点名不一致的测试文件 ${f_SAMPLE_FILE}：${text.slice(0, 300)}`);
  assert.ok(text.includes('.test.ts'), `拒绝提示应提示改用 .test.ts：${text.slice(0, 300)}`);
  // 预期 3：拒绝提示应写明 atb.language 显式声明这条出路
  assert.ok(text.includes('atb.language') && text.includes('"js"'), `拒绝提示应写明可在 package.json 声明 "atb": { "language": "js" }：${text.slice(0, 300)}`);
});
