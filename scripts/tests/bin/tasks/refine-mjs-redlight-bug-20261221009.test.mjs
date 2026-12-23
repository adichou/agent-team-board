// BUG-20261221-009 被识别为 TypeScript 但测试是 .mjs 的项目：技术栈一致性门槛凭清单 typescript
// 依赖把项目判为 TS，未看项目自身实际的测试文件形态。本文件 2 个关联用例（SC-01 / SC-04）。
// 实现未落地时均为有效断言红灯（ERR_ASSERTION）。
// 覆盖面：未声明 atb.language、清单声明 typescript 依赖、项目自身（不含第三方依赖目录）没有 .ts
// 测试文件的项目，refine done 新登记 code-ref-js 引用指向 .mjs 测试文件应照常通过 lint 与红灯
// 核验并收尾转计划（SC-01，当前被门槛拒绝）；项目实际存在 .ts 测试文件时门槛照旧拒绝，且报错
// 写明判定依据「项目自身实际存在 .ts 测试文件」并保留 atb.language 声明出路提示（SC-04，当前
// 报错只说「项目识别为 TypeScript」，不说明依据）。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（refine next/done）；看板数据与项目
// 文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；node --test 在外部命令边界承接（装配断言
// 失败 TAP 作红灯输入），ESLint 在命令边界用仓库真实 lint 配置真实检查样例文件（不伪造 lint 结果）。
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
const f_ID = 'BUG-20261221-009';

// 样例 JS 测试文件（引用目标，JS 系扩展名 .mjs）：真实帮助命令成功但样本期望退出码 1，构造
// 红灯；内容经仓库真实 lint 配置检查通过——SC-01 放行路径要求样例 lint 0 错 0 警（已预检）。
const f_SAMPLE_FILE = 'scripts/tests/bin/tasks/sample.test.mjs';
const f_SAMPLE_CASE = { title: '新行为', name: 'testNewBehavior' };
const f_SAMPLE_SOURCE = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
/**
 * 场景：BUG-20261221-009 假条目的红灯输入——登记放行是本单新行为，实现前断言恒不成立。
 * 输入：atb refine done 对本文件 code-ref-js 引用的技术栈门槛判定结果；本用例经 lite 命令
 * 边界执行真实帮助命令，命令成功而样本期望退出码 1，构成有效断言红灯。
 * 预期：门槛放行 .mjs 登记后本用例照常执行并红（退出码 1 的期望与帮助命令成功的现实不符）。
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

// SC-04 用的真实 .ts 测试文件（项目自身范围存在 .ts 测试文件 → 门槛照旧触发）；本场景在引用
// 解析阶段即被拒，该文件只作为扫描形态存在、不执行。
const f_TS_TEST_FILE = 'scripts/tests/bin/tasks/sample-ts.test.ts';
const f_TS_TEST_SOURCE = `import { test } from 'node:test';
/** 场景：占位——证明项目自身实际存在 .ts 测试文件（门槛判定依据）。 */
test('占位', function placeholderCaseForTsStack(t) {
  // 该文件在本场景只作为测试文件形态存在，不被执行。
});
`;

// 假世界条目文档：README 预期行为与规格清单共用同一编号（EXPECT-01），用例文档逐项映射并登记
// refs 中的引用块——映射核对在 SC-01 放行路径上一并生效。
const f_SPEC_TITLE = '未声明语言且无实际 TS 测试文件的项目登记 .mjs 红灯用例放行';
const f_SPEC_TEXT = '未声明 atb.language、清单声明 typescript 依赖、项目自身范围（不含 node_modules 等第三方依赖目录）没有 .ts 测试文件的项目，refine done 本轮新登记的 code-ref-js 引用指向 .mjs/.js/.cjs 测试文件不再被技术栈一致性门槛拒绝，照常执行 lint 与红灯核验并允许收尾与自动转入计划。';
function f_itemDocs(refs) {
  return {
    readme: [
      `# ${f_ID} 用例技术栈门槛误拒与无红灯声明互锁`, '', '## 问题现象', '未声明的 .mjs 项目登记红灯用例被门槛拒绝。', '',
      '## 复现步骤', '1. 未声明项目领取分析并登记 .mjs 用例后 refine done。', '',
      '## 预期行为', '', `### EXPECT-01 ${f_SPEC_TITLE}`, '', f_SPEC_TEXT, '',
      '### 界面设计', '', '不涉及界面改动。', '', '#### 界面展示', '', '不涉及界面改动。', '',
      '## 规格', '', `- **EXPECT-01 ${f_SPEC_TITLE}**：${f_SPEC_TEXT}`, '',
    ].join('\n'),
    cases: [
      '# 测试用例 — ' + f_ID, '', '## 用例统计', '登记引用与规格映射见下。', '',
      '## 具体用例', '', `### EXPECT-01 ${f_SPEC_TITLE}`, '', `${f_SPEC_TITLE}：${f_SPEC_TEXT}`, '',
      `##### SC-01 ${f_SPEC_TITLE}`, '', refs.join('\n'), '',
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

// 私有：装配未声明 atb.language 的混合栈项目（清单声明 litenvi-node 与 typescript、样例 .mjs
// 测试文件；withTsTestFile 时另放一个真实 .ts 测试文件）并领取分析运行；refs 是写入条目用例
// 文档的引用块清单。
async function f_refineWorld(t, { refs, withTsTestFile = false }) {
  // 项目与条目工作区是同级目录：依赖链接放在共同物理父目录上，Node 的真实依赖解析同时服务
  // 内存项目与其条目工作区（ESLint 核验会在工作区解析 eslint）。链接必须在 t_mock 前经
  // lite-fs 的真实直通创建——t_mock 后符号链接是内存卷条目，真实模块解析看不见。
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-mjs-redlight-')));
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
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} 用例技术栈门槛误拒\n\n## 现象\n\n待完善。\n`);
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  // 假项目清单自建，不照抄本仓清单（本仓自 REQ-20261218-014 起已声明 atb.language=js，照抄前提失效）：
  // 声明 litenvi-node 与 typescript 依赖、用例是 .test.mjs、不写 atb 字段。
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
  if (withTsTestFile) fs.writeFileSync(`${f_ROOT}/${f_TS_TEST_FILE}`, f_TS_TEST_SOURCE);
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ version: 1, refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'bug', status: 'accepted', title: '用例技术栈门槛误拒', createdAt: '2026-12-21T00:00:00Z', history: [] }));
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
  fs.writeFileSync(`${run.itemDir}/design.md`, `# 设计 ${f_ID}\n\n门槛判定改看项目自身测试文件形态。\n`);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, docs.cases);
  return { agent, run, f_ROOT, f_BOARD };
}

/**
 * 场景：SC-01 未声明且无实际 TS 测试文件的项目登记 .mjs 红灯用例后 refine done 通过并转入计划。
 * 输入：【文件】清单声明 litenvi-node 与 typescript、不写 atb 字段、项目测试文件只有 .mjs 的
 * Node 项目、具名红灯样例 scripts/tests/bin/tasks/sample.test.mjs、条目 test-cases.md 用
 * code-ref-js 引用该文件、README 按编号列出规格；【命令】node --test 装配为断言失败 TAP（红灯
 * 输入）、ESLint 用仓库真实配置检查样例；refine next 写文档后 refine done。
 * 预期：SC-01 未声明且无实际 TS 测试文件的项目登记 mjs 红灯用例后 refine done 通过（下列各项逐条成立）。
 * 预期 1（红灯断言）：refine done 退出码 0（当前实现被技术栈门槛拒绝、退出码非 0）。
 * 预期 2（红灯断言）：回执 result 为 done 并自动转入计划（autoPlan.transitioned）。
 * 预期 3（红灯断言）：条目状态落 planned。
 * 单号：BUG-20261221-009（EXPECT-01）。
 */
test('SC-01 未声明且无实际 TS 测试文件的项目登记 mjs 红灯用例后 refine done 通过', async function testRefineDoneAcceptsMjsRedCaseWithoutTsTestFiles(t) {
  // 输入：装配未声明、无 .ts 测试文件的项目并登记 .mjs 引用，提交 refine done
  const refs = [f_ref(f_SAMPLE_FILE, f_SAMPLE_CASE.name)];
  const { agent, run, f_BOARD } = await f_refineWorld(t, { refs });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 .mjs 红灯用例登记', '--json']);
  const text = `${String(result.err || '')}\n${String(result.out || '')}`;
  // 预期 1：门槛放行，refine done 通过
  assert.equal(result.code, 0, `未声明且无实际 TS 测试文件的项目登记 .mjs 用例应放行，实际退出码 ${result.code}：${text.slice(0, 400)}`);
  // 预期 2：回执为 done 且自动转入计划
  const receipt = JSON.parse(String(result.out || '').trim());
  assert.equal(receipt.result, 'done', `回执应为 done，实际：${text.slice(0, 400)}`);
  assert.equal(receipt.autoPlan && receipt.autoPlan.transitioned, true, `应自动转入计划，实际：${JSON.stringify(receipt.autoPlan)}`);
  // 预期 3：条目状态真实落 planned
  const state = JSON.parse(fs.readFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, 'utf8'));
  assert.equal(state.status, 'planned', `条目应转入 planned，实际 ${state.status}`);
});

/**
 * 场景：SC-04 项目实际存在 .ts 测试文件时登记 .mjs 用例照旧被拒，且报错写明判定依据。
 * 输入：同 SC-01 的装配，另放置真实 .ts 测试文件 scripts/tests/bin/tasks/sample-ts.test.ts；
 * 条目登记指向 .mjs 样例的引用块后 refine done。
 * 预期：SC-04 项目实际存在 .ts 测试文件时登记 mjs 用例照旧被拒且报错写明判定依据（下列各项逐条成立）。
 * 预期 1（基线）：退出码非 0，报错点名样例文件与「与项目源码技术栈不一致」（017 检测意图保持）。
 * 预期 2（基线）：报错保留 atb.language 声明出路提示（BUG-20261220-001 确认的行为）。
 * 预期 3（红灯断言）：报错写明判定依据「项目自身实际存在 .ts 测试文件」（当前报错只说「项目
 * 识别为 TypeScript」，不说明依据）。
 * 单号：BUG-20261221-009（EXPECT-03）。
 */
test('SC-04 项目实际存在 .ts 测试文件时登记 mjs 用例照旧被拒且报错写明判定依据', async function testGateKeepsRejectingAndStatesBasisWithTsTestFiles(t) {
  // 输入：装配未声明、有真实 .ts 测试文件的项目并登记 .mjs 引用，提交 refine done
  const refs = [f_ref(f_SAMPLE_FILE, f_SAMPLE_CASE.name)];
  const { agent, run } = await f_refineWorld(t, { refs, withTsTestFile: true });
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '补全 .mjs 红灯用例登记']);
  const text = `${String(result.err || '')}\n${String(result.out || '')}`;
  // 预期 1：门槛照旧拒绝并点名不一致文件
  assert.notEqual(result.code, 0, `实际存在 .ts 测试文件的项目登记 .mjs 用例应被拒，实际退出码 ${result.code}：${text.slice(0, 400)}`);
  assert.ok(text.includes(`${f_SAMPLE_FILE} 与项目源码技术栈不一致`), `报错应点名 ${f_SAMPLE_FILE} 与技术栈不一致：${text.slice(0, 400)}`);
  // 预期 2：声明出路提示保留
  assert.ok(text.includes('atb.language') && text.includes('"js"'), `报错应保留 atb.language 声明出路提示：${text.slice(0, 400)}`);
  // 预期 3：报错写明判定依据是项目自身实际存在 .ts 测试文件
  assert.ok(text.includes('实际存在') && text.includes('.ts 测试文件'), `报错应写明判定依据「项目自身实际存在 .ts 测试文件」：${text.slice(0, 400)}`);
});
