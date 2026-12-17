// REQ-20261218-002 红灯用例：scripts/lib/stack-support 栈目录加载校验与登记表契约
// （SPEC-04 / SPEC-05 / SPEC-06 / SPEC-09）。
// 覆盖面：内置登记表（registry.mjs）存在且为空数组；loadStackSupport 对内置目录（空表）与
// 伪造合规栈目录加载通过；version 写错、必选方法缺失、目录名不合规、语言重复、登记表形态
// 不合规各自报错并指出文件与原因。每例先经真实 atb CLI 生成 loop prompt，守护空登记表下
// 入口正常路径（SPEC-05 回归随例守护，不另登记红灯）。
// 实现前红灯：registry.mjs / load-stack-support.mjs 尚不存在——经守护式动态导入，各用例红在
// 「模块可加载」存在性断言（ERR_ASSERTION），不是模块加载错误。
// 驱动边界：伪造栈目录必须在真实磁盘上（loadStackSupport 经真实 ESM 动态导入栈文件），在
// fs.t_mock 前经 lite-fs 直通创建并从内存世界排除；项目世界与命令输出仍走 lite 内存世界。
// 注释按四要素，断言逐条带诊断。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import child from 'litenvi-node/lite-child_process.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { t_install as t_installGit } from 'litenvi-node/lite-cmd-git.mjs';
import { t_install as t_installOs } from 'litenvi-node/lite-cmd-os.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import { i_gitFace } from '../../lib/atb-git-proxy.mjs';
import { i_createMockAgent } from '../../lib/mock-agent.mjs';

const f_REPOSITORY = fileURLToPath(new URL('../../../../', import.meta.url));
const f_LITENVI_ROOT = fileURLToPath(new URL('.', import.meta.resolve('litenvi-node/lite-fs.mjs')));

// 守护式动态导入：模块不存在时返回 null，把「未实现」转成断言红灯而不是加载错误。
async function f_loadModule(relFromRepo) {
  try {
    return await import(new URL(`../../../../scripts/lib/stack-support/${relFromRepo}`, import.meta.url).href);
  } catch {
    return null;
  }
}

// 私有：合规 package-info 栈文件源码；overrides 用于写坏 version 或删必选方法。以下栈目录
// 构造 helpers 都在 fs.t_mock 之前的直通期运行，经 lite-fs 落到真实磁盘。
function f_packageInfoSource({ version = 1, drop = [] } = {}) {
  const methods = {
    getName: 'export function getName() { return "demo"; }',
    getVersion: 'export function getVersion() { return "1.0.0"; }',
    setVersion: 'export function setVersion() {}',
    getLitenviDependency: 'export function getLitenviDependency() { return null; }',
    getLintDependency: 'export function getLintDependency() { return null; }',
    getLintConfigFile: 'export function getLintConfigFile() { return null; }',
  };
  const lines = [`export const version = ${version};`];
  for (const [name, source] of Object.entries(methods)) {
    if (!drop.includes(name)) lines.push(source);
  }
  return `${lines.join('\n')}\n`;
}

// 私有：合规 code-parser 栈文件源码；overrides 用于写坏 version 或删必选方法。
function f_codeParserSource({ version = 1, drop = [] } = {}) {
  const methods = {
    locate: 'export function locate() { return []; }',
    listMethods: 'export function listMethods() { return []; }',
    extensions: 'export function extensions() { return [".mjs"]; }',
  };
  const lines = [`export const version = ${version};`];
  for (const [name, source] of Object.entries(methods)) {
    if (!drop.includes(name)) lines.push(source);
  }
  return `${lines.join('\n')}\n`;
}

// 私有：在真实磁盘创建一个伪造栈目录并返回其路径。registry 为 registry.mjs 源码；files 为
// 栈目录内相对路径到源码的映射。
function f_buildStackDir(prefix, registry, files = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), `atb-stack-${prefix}-`)));
  fs.mkdirSync(path.join(dir, 'js'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'registry.mjs'), registry);
  for (const [name, source] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), source);
  }
  return dir;
}

// 私有：登记表源码模板。entries 为 LANGUAGES 数组元素源码串（用于构造目录名不一致 / 语言重复
// 等变体）；空数组即本单内置表的形状。
function f_registrySource(entries = ["{ language: 'js', files: ['package-info', 'code-parser'] }"]) {
  return `export const LANGUAGES = [${entries.join(', ')}];\n`;
}

// 私有：装配独立项目世界；extraExcludes 里的真实路径不进内存世界（伪造栈目录要被真实读取）。
// 返回模拟 Agent，供各用例先经真实 atb CLI 守护入口正常路径。
function f_seedWorld(t, { extraExcludes = [] } = {}) {
  const f_TEMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-stack-load-')));
  const f_ROOT = path.join(f_TEMP, 'project');
  fs.symlinkSync(fileURLToPath(new URL('../../../../node_modules', import.meta.url)), path.join(f_TEMP, 'node_modules'), 'dir');
  const f_BOARD = `${f_ROOT}/agent-team-board`;
  t.after(() => {
    mgr.command('node').t_onRun(null);
    mgr.command('git').t_onRun(null);
    child.t_unmock();
    liteProcess.t_unmock();
    fs.t_unmock();
    fs.rmSync(f_TEMP, { recursive: true, force: true });
  });
  fs.t_mock({ exclude: [f_REPOSITORY, f_LITENVI_ROOT, ...extraExcludes] });
  child.t_mock();
  t_installOs();
  t_installGit();
  liteProcess.t_mock({ cwd: f_ROOT });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/.locks', 'runtime/tasks']) {
    fs.mkdirSync(`${f_BOARD}/${dir}`, { recursive: true });
  }
  fs.mkdirSync(`${f_ROOT}/hooks`, { recursive: true });
  fs.mkdirSync(`${f_ROOT}/scripts`, { recursive: true });
  for (const name of ['hooks.json', 'codex.json']) fs.copyFileSync(`${f_REPOSITORY}hooks/${name}`, `${f_ROOT}/hooks/${name}`);
  fs.writeFileSync(`${f_ROOT}/scripts/atb.mjs`, `import ${JSON.stringify(new URL('scripts/atb.mjs', new URL('../../../../', import.meta.url)).href)};\n`);
  fs.writeFileSync(`${f_ROOT}/scripts/state-guard.mjs`, fs.readFileSync(`${f_REPOSITORY}scripts/state-guard.mjs`, 'utf8'));
  const manifest = { ...JSON.parse(fs.readFileSync(`${f_REPOSITORY}package.json`, 'utf8')), bin: { atb: 'scripts/atb.mjs' } };
  fs.writeFileSync(`${f_ROOT}/package.json`, `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(`${f_ROOT}/.gitignore`, 'agent-team-board/runtime/\nnode_modules/\n');
  const git = i_gitFace(f_ROOT);
  git.i_run(['init', '-b', 'dev']);
  git.i_run(['add', '-A', '--', '.']);
  git.i_run(['commit', '-m', 'chore: 测试基线']);
  return i_createMockAgent({ projectRoot: f_ROOT });
}

// 私有：入口正常路径公共尾部——空登记表下经真实 atb CLI 生成 loop prompt，断言退出码 0
// （SPEC-05 入口正常路径不受空表影响）。
async function f_expectLoopPromptSucceeds(agent) {
  const prompt = await agent.run(['loop', 'prompt']);
  assert.equal(prompt.code, 0, `空登记表下 loop prompt 应成功退出：${prompt.err || prompt.out}`);
}

/** 场景：SPEC-06 内置栈目录登记表存在、是数组且本单为空表；空表下 loop prompt 正常退出。
 * 实现前红灯：scripts/lib/stack-support/registry.mjs 尚不存在。
 * 输入：真实仓库 scripts/lib/stack-support/registry.mjs 的导出 LANGUAGES；【Agent】atb loop prompt。
 * 预期：模块可加载；LANGUAGES 是数组且长度为 0；loop prompt 退出码 0。
 * 单号：REQ-20261218-002（SPEC-06 / SPEC-05）
 */
test('SC-06-01 内置登记表存在且为空数组', async function testBuiltinRegistryIsEmptyArray(t) {
  // 输入：真实仓库的内置登记表模块与项目世界
  const registry = await f_loadModule('registry.mjs');
  assert.ok(registry, 'scripts/lib/stack-support/registry.mjs 应存在并可加载（骨架未实现，红灯）');
  const agent = f_seedWorld(t);
  await f_expectLoopPromptSucceeds(agent);
  // 预期：登记表是数组且本单为空表
  assert.equal(Array.isArray(registry.LANGUAGES), true, '内置登记表 LANGUAGES 应是数组');
  assert.equal(registry.LANGUAGES.length, 0, '本单内置登记表应为空数组');
});

/** 场景：SPEC-06 loadStackSupport 加载通过空登记表——内置目录（默认参数）与伪造的合规栈目录
 * 均正常返回登记的语言清单；空表下 loop prompt 正常退出。
 * 实现前红灯：scripts/lib/stack-support/load-stack-support.mjs 尚不存在。
 * 输入：内置目录（registry 为空表）；伪造合规栈目录（登记 js，package-info / code-parser 均带
 * version=1 与全部必选方法）；【Agent】atb loop prompt。
 * 预期：loop prompt 退出码 0；两次加载都不抛错；内置目录 languages 为空数组；合规目录
 *       languages 含 'js'。
 * 单号：REQ-20261218-002（SPEC-05 / SPEC-06）
 */
test('SC-05-01 / SC-06-02 空登记表加载通过且合规栈目录返回登记语言', async function testLoadPassesEmptyRegistryAndValidStackDir(t) {
  // 输入：合规伪造栈目录（真实磁盘，排除出内存世界）
  const stackDir = f_buildStackDir('valid', f_registrySource(), {
    'js/package-info.mjs': f_packageInfoSource(),
    'js/code-parser.mjs': f_codeParserSource(),
  });
  const loader = await f_loadModule('load-stack-support.mjs');
  assert.ok(loader, 'scripts/lib/stack-support/load-stack-support.mjs 应存在并可加载（骨架未实现，红灯）');
  assert.equal(typeof loader.loadStackSupport, 'function', 'loadStackSupport 应是公开导出的函数');
  const agent = f_seedWorld(t, { extraExcludes: [stackDir] });
  await f_expectLoopPromptSucceeds(agent);
  // 预期 1：内置目录（空表）加载通过，语言清单为空
  const builtin = loader.loadStackSupport();
  assert.deepEqual(builtin.languages, [], '内置目录空登记表应加载通过且 languages 为空数组');
  // 预期 2：合规栈目录加载通过并返回登记语言
  const loaded = loader.loadStackSupport(stackDir);
  assert.deepEqual(loaded.languages, ['js'], '合规栈目录应加载通过且 languages 为 [\'js\']');
});

/** 场景：SPEC-04 栈文件 version 不为 1 时加载报错并指出文件与实际版本；空表下 loop prompt 正常。
 * 实现前红灯：load-stack-support.mjs 尚不存在。
 * 输入：伪造栈目录，package-info.mjs 的 version 写成 2；【Agent】atb loop prompt。
 * 预期：loop prompt 退出码 0；loadStackSupport 抛错，错误信息含 package-info.mjs 与实际版本 2。
 * 单号：REQ-20261218-002（SPEC-04 / SPEC-05）
 */
test('SC-04-01 版本写错时报错并指出文件与实际版本', async function testWrongVersionFailsWithFileName(t) {
  // 输入：version=2 的 package-info 栈目录
  const stackDir = f_buildStackDir('bad-version', f_registrySource(), {
    'js/package-info.mjs': f_packageInfoSource({ version: 2 }),
    'js/code-parser.mjs': f_codeParserSource(),
  });
  const loader = await f_loadModule('load-stack-support.mjs');
  assert.ok(loader, 'scripts/lib/stack-support/load-stack-support.mjs 应存在并可加载（骨架未实现，红灯）');
  const agent = f_seedWorld(t, { extraExcludes: [stackDir] });
  await f_expectLoopPromptSucceeds(agent);
  // 预期：抛错且指出文件名与实际版本
  assert.throws(() => loader.loadStackSupport(stackDir), error => {
    const text = String(error && error.message);
    return text.includes('package-info.mjs') && text.includes('2');
  }, 'version=2 时应报错并指出 package-info.mjs 与实际版本 2');
});

/** 场景：SPEC-05 登记文件的必选方法缺失时加载报错并指出文件与方法名。
 * 实现前红灯：load-stack-support.mjs 尚不存在。
 * 输入：伪造栈目录，package-info.mjs 缺 setVersion；另一目录 code-parser.mjs 缺 locate；
 *       【Agent】atb loop prompt。
 * 预期：loop prompt 退出码 0；两次加载都抛错，错误信息分别含对应栈文件名与缺失方法名。
 * 单号：REQ-20261218-002（SPEC-05）
 */
test('SC-05-02 必选方法缺失时报错并指出文件与方法', async function testMissingRequiredMethodFails(t) {
  // 输入：缺 setVersion 的 package-info 目录、缺 locate 的 code-parser 目录
  const dirPackageInfo = f_buildStackDir('miss-setversion', f_registrySource(), {
    'js/package-info.mjs': f_packageInfoSource({ drop: ['setVersion'] }),
    'js/code-parser.mjs': f_codeParserSource(),
  });
  const dirCodeParser = f_buildStackDir('miss-locate', f_registrySource(), {
    'js/package-info.mjs': f_packageInfoSource(),
    'js/code-parser.mjs': f_codeParserSource({ drop: ['locate'] }),
  });
  const loader = await f_loadModule('load-stack-support.mjs');
  assert.ok(loader, 'scripts/lib/stack-support/load-stack-support.mjs 应存在并可加载（骨架未实现，红灯）');
  const agent = f_seedWorld(t, { extraExcludes: [dirPackageInfo, dirCodeParser] });
  await f_expectLoopPromptSucceeds(agent);
  // 预期 1：缺 setVersion 报错指出 package-info.mjs 与方法名
  assert.throws(() => loader.loadStackSupport(dirPackageInfo), error => {
    const text = String(error && error.message);
    return text.includes('package-info.mjs') && text.includes('setVersion');
  }, '缺 setVersion 时应报错并指出 package-info.mjs 与方法名');
  // 预期 2：缺 locate 报错指出 code-parser.mjs 与方法名
  assert.throws(() => loader.loadStackSupport(dirCodeParser), error => {
    const text = String(error && error.message);
    return text.includes('code-parser.mjs') && text.includes('locate');
  }, '缺 locate 时应报错并指出 code-parser.mjs 与方法名');
});

/** 场景：SPEC-05 目录名必须与登记语言的小写名一致且语言不重复——登记 js 但目录叫 JS、
 * 登记表出现两条 js 各自报错。
 * 实现前红灯：load-stack-support.mjs 尚不存在。
 * 输入：目录名大小写不一致的栈目录；登记表重复登记 js 的栈目录；【Agent】atb loop prompt。
 * 预期：loop prompt 退出码 0；两次加载都抛错并说明原因。
 * 单号：REQ-20261218-002（SPEC-05）
 */
test('SC-05-03 目录名不一致与语言重复均报错', async function testDirNameMismatchAndDuplicateLanguageFail(t) {
  // 输入：目录名不一致目录（registry 登记 js，实际目录 JS）；语言重复目录（两条 js 登记）
  const dirMismatch = f_buildStackDir('name-mismatch', f_registrySource());
  // 夹具修订（REQ-20261218-002 待人工决策 q1 答复，run-20261218-1196）：把已建好的 js 整目录
  // 改名为 JS——栈目录顶层只有 JS，磁盘真实目录名区分大小写可判定（macOS 与 Linux 一致）；
  // 「先建 js 再建 JS」在大小写不敏感文件系统上会塌缩成同一个目录、无法触发不一致报错。
  fs.renameSync(path.join(dirMismatch, 'js'), path.join(dirMismatch, 'JS'));
  fs.writeFileSync(path.join(dirMismatch, 'JS/package-info.mjs'), f_packageInfoSource());
  fs.writeFileSync(path.join(dirMismatch, 'JS/code-parser.mjs'), f_codeParserSource());
  const dirDuplicate = f_buildStackDir('duplicate-lang', f_registrySource([
    "{ language: 'js', files: ['package-info'] }",
    "{ language: 'js', files: ['code-parser'] }",
  ]), {
    'js/package-info.mjs': f_packageInfoSource(),
    'js/code-parser.mjs': f_codeParserSource(),
  });
  const loader = await f_loadModule('load-stack-support.mjs');
  assert.ok(loader, 'scripts/lib/stack-support/load-stack-support.mjs 应存在并可加载（骨架未实现，红灯）');
  const agent = f_seedWorld(t, { extraExcludes: [dirMismatch, dirDuplicate] });
  await f_expectLoopPromptSucceeds(agent);
  // 预期 1：目录名与语言名不一致报错
  assert.throws(() => loader.loadStackSupport(dirMismatch), error => String(error && error.message).includes('js'),
    '目录名 JS 与语言 js 不一致时应报错');
  // 预期 2：登记表重复语言报错
  assert.throws(() => loader.loadStackSupport(dirDuplicate), error => String(error && error.message).includes('js'),
    '登记表重复登记 js 时应报错');
});

/** 场景：SPEC-05 / SPEC-09 登记表形态不合规即报错——LANGUAGES 不是数组时加载失败并说明原因
 * （空表为数组是本单内置形状，异常形态由伪造目录覆盖）。
 * 实现前红灯：load-stack-support.mjs 尚不存在。
 * 输入：registry.mjs 把 LANGUAGES 导出为对象的栈目录；【Agent】atb loop prompt。
 * 预期：loop prompt 退出码 0；loadStackSupport 抛错，错误信息说明登记表不是数组。
 * 单号：REQ-20261218-002（SPEC-05 / SPEC-09）
 */
test('SC-05-04 登记表不是数组时报错', async function testNonArrayRegistryFails(t) {
  // 输入：LANGUAGES 为对象的登记表
  const stackDir = f_buildStackDir('bad-registry', 'export const LANGUAGES = { js: ["package-info"] };\n', {
    'js/package-info.mjs': f_packageInfoSource(),
  });
  const loader = await f_loadModule('load-stack-support.mjs');
  assert.ok(loader, 'scripts/lib/stack-support/load-stack-support.mjs 应存在并可加载（骨架未实现，红灯）');
  const agent = f_seedWorld(t, { extraExcludes: [stackDir] });
  await f_expectLoopPromptSucceeds(agent);
  // 预期：抛错并说明登记表不是数组
  assert.throws(() => loader.loadStackSupport(stackDir), error => String(error && error.message).includes('LANGUAGES'),
    '登记表不是数组时应报错并提及 LANGUAGES');
});
