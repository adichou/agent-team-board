// REQ-20261218-014 支持在 package.json 显式声明 ATB 项目语言：本文件 8 个关联用例（SC-01 ～ SC-08，
// 语言路由侧）；设置页技术栈识别的 SC-09 ～ SC-12 在 ui/tasks/manifest-language-settings-req-20261218-014。
// 实现未落地时全部为有效断言红灯（ERR_ASSERTION）。
// 覆盖面：显式 js（SC-01 领取提示不再带 TypeScript、SC-02 新登记 .mjs 用例被 refine done 接受）、
// 显式 ts（SC-03 领取提示带 TypeScript 生成约定、SC-04 新登记 .mjs 用例被拒并提示改 .test.ts）、
// 非法声明（SC-05 语言值非法、SC-06 atb 不是对象：提示字段路径与允许值）、Swift 不受影响
//（SC-07）、文档化两种写法（SC-08）。无声明沿用自动检测属护栏，不登记（见条目 test-cases.md）。
// 业务真实执行：模拟 Agent 经宿主终端工具完整执行 atb.mjs（refine next / refine done）；看板数据与
// 项目文件落 lite 内存卷，Git 用真 Git（lite-cmd-git）；node --test / ESLint 在外部命令边界承接——
// node --test 回答样例红灯 TAP，ESLint 用仓库真实配置检查样例 JS 文件，命令账本作观测面。
// 说明：本文件扩展名为 .test.ts（项目当前被识别为 TypeScript，分析回执拒绝新登记的 .mjs 用例），
// 内容按 tech/node.md 既有 node:test 形态书写，仅使用 JavaScript 语法。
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
const f_ID = 'REQ-20261218-014';

// 样例 JS 测试文件（引用目标，.mjs）：真实帮助命令成功但样本期望退出码 1，构造红灯。
const f_SAMPLE_FILE = 'scripts/tests/bin/tasks/sample.test.mjs';
const f_SAMPLE_CASE = { title: '新行为', name: 'testNewBehavior' };
const f_SAMPLE_SOURCE = `import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import child from 'litenvi-node/lite-child_process.mjs';
import { t_install } from 'litenvi-node/lite-cmd-node.mjs';
/** 场景：给核验器提供 JS 侧红灯输入，真实帮助命令成功但样本期望退出码 1。 输入：样本 CLI 的 --help 命令，经 mock agent 命令通道真实执行。 预期：退出码 1，样本期望与实际不符（红灯输入）。 单号：REQ-20261218-014 */
test('${f_SAMPLE_CASE.title}', async function ${f_SAMPLE_CASE.name}(t) {
  child.t_mock();
  t_install();
  t.after(() => { child.t_unmock(); });
  const task = child.spawn('node', [fileURLToPath(new URL('../../../atb.mjs', import.meta.url)), '--help']);
  const closed = await child.waitForClose(task);
  assert.equal(closed.code, 1, '红灯输入：帮助命令成功时，期望退出码 1 应产生断言失败');
});
`;

const f_SPEC_TEXT = '声明 js 时，Node.js 项目按 JS 路由，typescript 依赖不额外触发 TS 路由或 .test.ts 提示。';
const f_CONVENTION = 'TypeScript 生成约定';

// 假世界条目文档：README 规格与用例文档共用同一规格文字；withRef 为真时登记样例引用块。
function f_itemDocs(withRef) {
  const ref = '```code-ref-js\n' + JSON.stringify({ path: f_SAMPLE_FILE, method: f_SAMPLE_CASE.name }) + '\n```';
  return {
    readme: [
      `# ${f_ID} 显式声明 ATB 项目语言`, '', '## 背景', '', '待完善。', '', '## 痛点', '', '待完善。', '',
      '## 规格', '', '### SPEC-01 显式声明 js', '', f_SPEC_TEXT, '',
      '##### SC-01 显式 js 时领取提示不再带 TypeScript', '', ref, '',
    ].join('\n'),
    cases: [
      '# 测试用例 — ' + f_ID, '', '## 用例统计', '登记引用与规格映射见下。', '',
      '## 具体用例', '', '### SPEC-01 显式声明 js', '', f_SPEC_TEXT, '',
      '##### SC-01 显式 js 时领取提示不再带 TypeScript', '', withRef ? ref : '（本用例不登记引用）', '',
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

// 私有：装配独立 Node 项目并领取分析运行。manifest 在仓库真实清单的基础上覆盖（atb 声明、
// 依赖增删）；withSwift 为真时项目根另放 Package.swift；refs 是写入条目用例文档的引用块清单
//（空数组 = 不登记引用）；withSkills 为真时项目根放仓库的真实 skills 目录（命令入口领取前把它刷新
// 到看板运行时技能目录）。返回模拟 Agent、领取结果、项目根与看板目录。
async function f_refineWorld(t, manifest, withSwift, refs, withSkills = false) {
  // 项目与条目工作区是同级目录：依赖链接放在共同物理父目录上，Node 的真实依赖解析同时服务
  // 内存项目与其条目工作区（ESLint 核验会在工作区解析 eslint）。链接必须在 t_mock 前经
  // lite-fs 的真实直通创建——t_mock 后符号链接是内存卷条目，真实模块解析看不见。
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-manifest-language-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  const f_DOC = `${f_BOARD}/data/requirements/${f_ID}`;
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
  fs.writeFileSync(`${f_DOC}/README.md`, `# ${f_ID} 显式声明 ATB 项目语言\n\n## 描述\n\n待完善。\n`);
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts/tests/bin/tasks`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  const base = JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/package.json`, JSON.stringify({ ...base, bin: { atb: 'scripts/atb.mjs' }, ...manifest }, null, 2) + '\n');
  if (withSkills) {
    // 输入装配：逐文件复制仓库 skills 目录（仓库根在内存卷排除清单内，读取走真实盘；落盘进内存卷）。
    for (const rel of fs.readdirSync(`${f_REPOSITORY}skills`, { recursive: true, encoding: 'utf8' })) {
      const from = `${f_REPOSITORY}skills/${rel}`;
      if (!fs.statSync(from).isFile()) continue;
      fs.mkdirSync(path.dirname(`${f_ROOT}/skills/${rel}`), { recursive: true });
      fs.copyFileSync(from, `${f_ROOT}/skills/${rel}`);
    }
  }
  if (withSwift) fs.writeFileSync(`${f_ROOT}/Package.swift`, '// swift-tools-version:5.9\nimport PackageDescription\n');
  fs.writeFileSync(`${f_ROOT}/eslint.config.mjs`, fs.readFileSync(`${f_REPOSITORY}eslint.config.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  fs.writeFileSync(`${f_ROOT}/${f_SAMPLE_FILE}`, f_SAMPLE_SOURCE);
  fs.writeFileSync(`${f_BOARD}/runtime/tasks/settings.json`, JSON.stringify({ version: 1, refine: { autoPlanAfterDone: true } }));
  fs.writeFileSync(`${f_BOARD}/runtime/status/${f_ID}.json`, JSON.stringify({ id: f_ID, type: 'requirement', status: 'accepted', title: '显式声明 ATB 项目语言', createdAt: '2026-12-18T00:00:00Z', history: [] }));
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const tracked = ['.gitignore', 'package.json', 'eslint.config.mjs', 'hooks', 'scripts', 'agent-team-board/data'];
  if (withSwift) tracked.push('Package.swift');
  if (withSkills) tracked.push('skills');
  git.i_run(['add', '--', ...tracked]);
  git.i_run(['commit', '-m', `chore: 测试基线 ${f_ID}`]);
  const agent = i_createMockAgent({ projectRoot: f_ROOT });
  const next = await agent.run(['refine', 'next', '--by', 'refine-1', '--json']);
  const run = JSON.parse(next.out.trim());
  const docs = f_itemDocs(refs.length > 0);
  fs.writeFileSync(`${run.itemDir}/README.md`, docs.readme);
  fs.writeFileSync(`${run.itemDir}/design.md`, `# 设计 ${f_ID}\n\n显式声明在语言路由统一读取。\n`);
  fs.writeFileSync(`${run.itemDir}/test-cases.md`, docs.cases);
  return { agent, run, f_ROOT, nextText: `${String(next.err || '')}\n${String(next.out || '')}`, f_BOARD };
}

/**
 * 场景：SC-01 清单显式声明 js（同时声明 typescript 依赖）时，refine next 领取输出按 JS 路由，不再带 TypeScript 生成约定。
 * 输入：【文件】清单声明 litenvi-node 与 typescript 依赖、atb.language 为 "js"；【命令】atb refine next。
 * 预期：SC-01 显式 js 时领取提示不再带 TypeScript（下列各项逐条成立）。
 * 预期 1（红灯断言）：领取输出不含「TypeScript 生成约定」。
 * 预期 2（红灯断言）：领取输出的技术栈标注只写 Node.js，不含 TypeScript。
 * 单号：REQ-20261218-014（SPEC-01）。
 */
test('SC-01 显式 js 时领取提示不再带 TypeScript', async function testExplicitJsRoutesAsNodeOnly(t) {
  // 输入：清单声明 atb.language=js 且保留 typescript 依赖，领取分析
  const { nextText } = await f_refineWorld(t, { atb: { language: 'js' } }, false, []);
  // 预期 1：领取输出不应含 TypeScript 生成约定
  assert.ok(!nextText.includes(f_CONVENTION), `显式声明 js 时领取输出不应含「${f_CONVENTION}」：${nextText.slice(0, 300)}`);
  // 预期 2：技术栈标注不应含 TypeScript
  assert.ok(!/技术栈：[^。]*TypeScript/.test(nextText), `显式声明 js 时技术栈标注不应含 TypeScript：${nextText.slice(0, 300)}`);
});

/**
 * 场景：SC-02 清单显式声明 js 时，refine done 接受本轮新登记的 .mjs 用例并正常完成。
 * 输入：【文件】同 SC-01 的项目、具名红灯样例用例 sample.test.mjs、条目 test-cases.md 用 code-ref-js 引用该文件；
 * 【命令】node --test 装配为断言失败 TAP、ESLint 用仓库真实配置放行样例；refine done。
 * 预期：SC-02 显式 js 时新登记 mjs 用例被 refine done 接受（下列各项逐条成立）。
 * 预期 1（红灯断言）：refine done 退出码 0（当前实现被「项目识别为 TypeScript」拒绝）。
 * 预期 2：错误输出不点名样例文件的技术栈不一致。
 * 单号：REQ-20261218-014（SPEC-01）。
 */
test('SC-02 显式 js 时新登记 mjs 用例被 refine done 接受', async function testExplicitJsAcceptsMjsCases(t) {
  // 输入：显式 js 项目登记 .mjs 引用后提交 refine done
  const refs = [f_ref(f_SAMPLE_FILE, f_SAMPLE_CASE.name)];
  const { agent, run } = await f_refineWorld(t, { atb: { language: 'js' } }, false, refs);
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '显式声明 js 后登记 mjs 用例']);
  const text = `${String(result.err || '')}\n${String(result.out || '')}`;
  // 预期 1：refine done 应完成
  assert.equal(result.code, 0, `显式声明 js 时新登记 .mjs 用例应被接受，实际退出码 ${result.code}：${text.slice(0, 300)}`);
  // 预期 2：输出不应点名样例文件技术栈不一致
  assert.ok(!text.includes(`${f_SAMPLE_FILE} 与项目源码技术栈不一致`), `显式声明 js 时不应报用例技术栈不一致：${text.slice(0, 300)}`);
});

/**
 * 场景：SC-03 清单显式声明 ts（未声明 typescript 依赖）时，refine next 领取输出按 TS 路由并带 TypeScript 生成约定。
 * 输入：【文件】清单声明 litenvi-node 依赖、无 typescript 依赖、atb.language 为 "ts"；【命令】atb refine next。
 * 预期：SC-03 显式 ts 时领取提示带 TypeScript 生成约定（下列各项逐条成立）。
 * 预期 1（红灯断言）：领取输出含「TypeScript 生成约定」与 .test.ts 命名提示。
 * 预期 2（红灯断言）：领取输出的技术栈标注含 TypeScript。
 * 单号：REQ-20261218-014（SPEC-02）。
 */
test('SC-03 显式 ts 时领取提示带 TypeScript 生成约定', async function testExplicitTsRoutesAsTypeScript(t) {
  // 输入：清单去掉 typescript 依赖并声明 atb.language=ts，领取分析
  const noTs = { dependencies: { 'litenvi-node': '1.3.0' }, devDependencies: { eslint: '9.39.4', 'atb-eslint-plugin': '1.3.0' } };
  const { nextText } = await f_refineWorld(t, { ...noTs, atb: { language: 'ts' } }, false, []);
  // 预期 1：领取输出应含 TypeScript 生成约定
  assert.ok(nextText.includes(f_CONVENTION), `显式声明 ts 时领取输出应含「${f_CONVENTION}」：${nextText.slice(0, 300)}`);
  // 预期 2：技术栈标注应含 TypeScript
  assert.ok(/技术栈：[^。]*TypeScript/.test(nextText), `显式声明 ts 时技术栈标注应含 TypeScript：${nextText.slice(0, 300)}`);
});

/**
 * 场景：SC-04 清单显式声明 ts（未声明 typescript 依赖）时，refine done 拒绝新登记的 .mjs 用例并提示改用 .test.ts。
 * 输入：同 SC-03 的项目，条目 test-cases.md 用 code-ref-js 引用 .mjs 样例；命令边界同 SC-02；refine done。
 * 预期：SC-04 显式 ts 时新登记 mjs 用例被拒绝并提示 test.ts（下列各项逐条成立）。
 * 预期 1（红灯断言）：refine done 退出码非 0（当前实现因清单无 typescript 依赖而放行）。
 * 预期 2（红灯断言）：错误输出点名样例文件路径。
 * 预期 3（红灯断言）：错误输出提示改用 .test.ts。
 * 单号：REQ-20261218-014（SPEC-02）。
 */
test('SC-04 显式 ts 时新登记 mjs 用例被拒绝并提示 test.ts', async function testExplicitTsRejectsMjsCases(t) {
  // 输入：显式 ts 项目登记 .mjs 引用后提交 refine done
  const noTs = { dependencies: { 'litenvi-node': '1.3.0' }, devDependencies: { eslint: '9.39.4', 'atb-eslint-plugin': '1.3.0' } };
  const refs = [f_ref(f_SAMPLE_FILE, f_SAMPLE_CASE.name)];
  const { agent, run } = await f_refineWorld(t, { ...noTs, atb: { language: 'ts' } }, false, refs);
  const result = await agent.run(['refine', 'done', run.runId, '--summary', '显式声明 ts 后登记 mjs 用例']);
  const text = `${String(result.err || '')}\n${String(result.out || '')}`;
  // 预期 1：refine done 应拒绝完成
  assert.notEqual(result.code, 0, `显式声明 ts 时新登记 .mjs 用例应被拒绝，实际退出码 ${result.code}：${text.slice(0, 300)}`);
  // 预期 2：错误点名不一致文件路径
  assert.ok(text.includes(f_SAMPLE_FILE), `错误应点名不一致的测试文件 ${f_SAMPLE_FILE}：${text.slice(0, 300)}`);
  // 预期 3：错误提示改用 .test.ts
  assert.ok(text.includes('.test.ts'), `错误应提示改用 .test.ts 命名：${text.slice(0, 300)}`);
});

/**
 * 场景：SC-05 atb.language 的值不是 js / ts 时，refine next 领取输出提示字段路径与允许值。
 * 输入：【文件】清单声明 typescript 依赖，atb.language 为 "python"；【命令】atb refine next。
 * 预期：SC-05 语言值非法时领取提示字段路径与允许值（下列各项逐条成立）。
 * 预期 1（红灯断言）：领取输出含字段路径 atb.language。
 * 预期 2（红灯断言）：领取输出在同一句提示里写出允许值 js 与 ts。
 * 单号：REQ-20261218-014（SPEC-04）。
 */
test('SC-05 语言值非法时领取提示字段路径与允许值', async function testInvalidLanguageValueIsReported(t) {
  // 输入：atb.language=python，领取分析
  const { nextText } = await f_refineWorld(t, { atb: { language: 'python' } }, false, []);
  // 预期 1：领取输出应点名 atb.language
  assert.ok(nextText.includes('atb.language'), `非法声明应提示字段路径 atb.language：${nextText.slice(0, 300)}`);
  // 预期 2：领取输出应写出允许值 js 与 ts
  assert.ok(/允许值[：:]\s*js[、,\/ ]+ts/.test(nextText), `非法声明应在同一句提示里写出允许值 js 与 ts：${nextText.slice(0, 300)}`);
});

/**
 * 场景：SC-06 atb 字段不是对象时，refine next 领取输出提示字段路径与允许值。
 * 输入：【文件】清单声明 typescript 依赖，atb 为字符串 "js"；【命令】atb refine next。
 * 预期：SC-06 atb 不是对象时领取提示字段路径与允许值（下列各项逐条成立）。
 * 预期 1（红灯断言）：领取输出含字段路径 atb（或 atb.language）。
 * 预期 2（红灯断言）：领取输出在同一句提示里写出允许值 js 与 ts。
 * 单号：REQ-20261218-014（SPEC-04）。
 */
test('SC-06 atb 不是对象时领取提示字段路径与允许值', async function testNonObjectAtbIsReported(t) {
  // 输入：atb 为字符串，领取分析
  const { nextText } = await f_refineWorld(t, { atb: 'js' }, false, []);
  // 预期 1：领取输出应点名 atb 字段路径
  assert.ok(/atb(\.language)?/.test(nextText), `非法声明应提示字段路径 atb 或 atb.language：${nextText.slice(0, 300)}`);
  // 预期 2：领取输出应写出允许值 js 与 ts
  assert.ok(/允许值[：:]\s*js[、,\/ ]+ts/.test(nextText), `非法声明应在同一句提示里写出允许值 js 与 ts：${nextText.slice(0, 300)}`);
});

/**
 * 场景：SC-07 显式声明 js 只决定 Node.js 侧语言，不影响 Swift 识别。
 * 输入：【文件】清单声明 typescript 依赖、atb.language 为 "js"，项目根另有 Package.swift；【命令】atb refine next。
 * 预期：SC-07 显式 js 不影响 Swift 识别（下列各项逐条成立）。
 * 预期 1（红灯断言）：领取输出的技术栈标注含 Swift。
 * 预期 2（红灯断言）：领取输出不含「TypeScript 生成约定」。
 * 单号：REQ-20261218-014（SPEC-05）。
 */
test('SC-07 显式 js 不影响 Swift 识别', async function testExplicitJsKeepsSwift(t) {
  // 输入：显式 js 且带 Package.swift 的混合项目，领取分析
  const { nextText } = await f_refineWorld(t, { atb: { language: 'js' } }, true, []);
  // 预期 1：技术栈标注应含 Swift
  assert.ok(/技术栈：[^。]*Swift/.test(nextText), `带 Package.swift 的项目技术栈标注应含 Swift：${nextText.slice(0, 300)}`);
  // 预期 2：领取输出不应含 TypeScript 生成约定
  assert.ok(!nextText.includes(f_CONVENTION), `显式声明 js 时领取输出不应含「${f_CONVENTION}」：${nextText.slice(0, 300)}`);
});

/**
 * 场景：SC-08 技术栈接入指南写明两种显式声明写法（经 atb refine next 刷新到看板运行时技能目录后的分发副本观察）。
 * 输入：【文件】清单声明 typescript 依赖、无 atb 声明，项目根带仓库的 skills 目录；【命令】atb refine next（命令入口先把技能文件刷新到看板运行时目录）。
 * 预期：SC-08 技术栈接入指南写明两种显式声明写法（下列各项逐条成立）。
 * 预期 1（红灯断言）：分发的 skills/references/stack-support.md 同时出现 "language": "js" 与 "language": "ts" 两种写法。
 * 单号：REQ-20261218-014（SPEC-06）。
 */
test('SC-08 技术栈接入指南写明两种显式声明写法', async function testStackSupportGuideDocumentsDeclaration(t) {
  // 输入：无声明项目（带 skills 目录）领取分析，读取刷新到看板运行时目录的技术栈接入指南
  const { f_ROOT, nextText } = await f_refineWorld(t, {}, false, [], true);
  const guidePath = `${f_ROOT}/agent-team-board/runtime/skills/references/stack-support.md`;
  assert.ok(fs.existsSync(guidePath), `领取后看板运行时技能目录应刷新出技术栈接入指南（领取输出：${nextText.slice(0, 200)}）`);
  const guide = fs.readFileSync(guidePath, 'utf8');
  // 预期 1：指南应同时写出 js 与 ts 两种声明
  assert.ok(guide.includes('"language": "js"') && guide.includes('"language": "ts"'), '技术栈接入指南应同时写明 "language": "js" 与 "language": "ts" 两种声明写法');
});
