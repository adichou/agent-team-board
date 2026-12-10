// 守卫钩子夹具依赖闭包的路径分支补测（BUG-20261204-005 EXPECT-02，AI 测试补用例）。
// 同单防线用例 guard-fixture-closure-bug-20261204-005.test.mjs 已覆盖「拷贝清单覆盖守卫静态相对导入闭包」
// 与「夹具世界里 Write 状态文件被拦截且文件不变」两条主干；本文件补它没走到的分支：
// - 清单条目本身失效（指向仓库里已不存在的文件）、副本内容与仓库源码不一致；
// - 相对导入的非静态形态（动态 import()）在夹具副本内能否解析到文件；
// - 宿主钩子配置调起的守卫脚本是否就是清单里的那份（zcode / codex 两份配置）；
// - 状态文件尚未播种、调用方自行卸载文件卷、重复直写等时序下，拦截是否仍然成立且不产生半截落盘；
// - 被调起的守卫到底是夹具副本还是仓库源码（副本未被使用即防线失真）。
import assert from 'node:assert/strict';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import {
  i_createMockAgent, i_hookPluginRoot, i_MOCK_PROJECT_ROOT, i_resetHookWorld, i_seedStatusFile,
} from '../../lib/mock-agent.mjs';

const f_REPO_ROOT = fileURLToPath(new URL('../../../..', import.meta.url));
const f_MOCK_AGENT_SOURCE = path.join(f_REPO_ROOT, 'scripts', 'tests', 'lib', 'mock-agent.mjs');
const f_STATUS_FILE = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board', 'runtime', 'status', 'REQ-20261105-001.json');
const f_SEEDED_CONTENT = '{"status":"in-progress"}';
const f_HOOK_CONFIGS = ['hooks.json', 'codex.json'];

// 私有：从 mock-agent.mjs 提取 MODULE_COPIES 拷贝清单（仓库相对 POSIX 路径），与同单防线用例同口径。
function f_moduleCopies() {
  const source = liteFs.readFileSync(f_MOCK_AGENT_SOURCE, 'utf8');
  const block = source.match(/const MODULE_COPIES = \[([\s\S]*?)\];/);
  assert.ok(block, 'mock-agent.mjs 应声明 MODULE_COPIES 拷贝清单');
  const copies = Array.from(block[1].matchAll(/'([^']+)'/g), (m) => m[1]);
  assert.ok(copies.length > 0, 'MODULE_COPIES 拷贝清单不应为空');
  return copies;
}

// 私有：收集一个 ES 模块源码里的全部相对说明符——含静态 import / export … from、副作用 import
// 与动态 import()；与同单防线用例的差别是补上动态 import() 这一形态。
function f_relativeSpecifiers(source) {
  const specs = [
    ...Array.from(source.matchAll(/from\s+['"](\.[^'"]+)['"]/g), (m) => m[1]),
    ...Array.from(source.matchAll(/^import\s+['"](\.[^'"]+)['"]/gm), (m) => m[1]),
    ...Array.from(source.matchAll(/\bimport\s*\(\s*['"](\.[^'"]+)['"]/g), (m) => m[1]),
  ];
  return specs;
}

// 私有：经 mock Agent 的 Write 工具真实调起钩子守卫（业务入口），断言状态直写被拦截且文件不变。
// 静态对账类场景都以这一步收尾：清单 / 副本 / 配置的正确性最终要落到「守卫副本真的被调起并拦截」。
async function f_assertGuardCopyBlocksStatusWrite() {
  i_resetHookWorld();
  i_seedStatusFile('REQ-20261105-001.json', f_SEEDED_CONTENT);
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const outcome = await agent.write(f_STATUS_FILE, '{"status":"done"}');
  assert.equal(outcome.blocked, true, `守卫副本应经钩子调起并拦截状态直写。${outcome.reason || ''}`);
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_SEEDED_CONTENT, '状态文件不得被改动');
}

/** 场景：夹具拷贝清单里的每个条目在仓库里真实存在，且临时插件根里的副本与仓库源码逐字节一致。
 * 输入：mock-agent.mjs 的 MODULE_COPIES 清单；仓库 scripts/ 下的对应源码；夹具临时插件根里的副本。
 * 预期：1. 清单没有重复条目；
 *       2. 每个条目在仓库里都读得到（条目指向已删除的文件会让整个夹具装配失败）；
 *       3. 插件根里的副本内容与仓库源码完全一致（副本不是过期版本）；
 *       4. 以上的副本经钩子真实调起后拦截状态直写，文件内容不变。
 * 单号：BUG-20261204-005（EXPECT-02 夹具把守卫及依赖带入临时插件根）。 */
test('守卫夹具清单条目在仓库存在且副本与源码一致', async function testGuardFixtureCopiesExistAndMatchSource() {
  i_resetHookWorld();
  const copies = f_moduleCopies();
  // 预期 1：清单没有重复条目（重复只会让拷贝做两遍，说明清单维护失序）。
  assert.equal(new Set(copies).size, copies.length, `拷贝清单不应有重复条目：${copies.join('、')}`);
  for (const rel of copies) {
    // 预期 2：条目在仓库里真实存在，且是普通文件而不是目录。
    const sourcePath = path.join(f_REPO_ROOT, rel);
    assert.ok(liteFs.existsSync(sourcePath), `拷贝清单条目在仓库不存在：${rel}`);
    assert.ok(liteFs.statSync(sourcePath).isFile(), `拷贝清单条目不是文件：${rel}`);
    // 预期 3：插件根里的副本与仓库源码逐字节一致。
    const copyPath = path.join(i_hookPluginRoot(), rel);
    assert.ok(liteFs.existsSync(copyPath), `夹具插件根缺少副本：${rel}`);
    assert.equal(
      liteFs.readFileSync(copyPath, 'utf8'),
      liteFs.readFileSync(sourcePath, 'utf8'),
      `夹具副本与仓库源码不一致（副本过期）：${rel}`,
    );
  }
  // 预期 4：这些副本经钩子真实调起后能拦截状态直写。
  await f_assertGuardCopyBlocksStatusWrite();
});

/** 场景：夹具副本里的每一条相对导入（含动态 import()）都能在临时插件根内解析到真实文件。
 * 输入：插件根内每个副本模块的源码；从副本自身位置出发解析的相对说明符。
 * 预期：对每个副本模块，源码里出现的每个相对说明符（静态 import / export from / 副作用 import /
 *       动态 import()）解析后的落点在插件根内真实存在；缺失时直接点名「哪个副本的哪条导入」；
 *       被解析到的这些副本经钩子真实调起后拦截状态直写，文件内容不变。
 *       同单防线用例只对账静态导入闭包，守卫将来改用动态 import() 引入项目内模块时由本例补位。
 * 单号：BUG-20261204-005（EXPECT-02 守卫依赖后续再扩大时，夹具拷贝清单必须同步）。 */
test('夹具副本内的相对导入含动态import都能在插件根解析到文件', async function testGuardFixtureCopiesResolveEveryRelativeImport() {
  i_resetHookWorld();
  const pluginRoot = i_hookPluginRoot();
  const unresolved = [];
  let specifierCount = 0;
  for (const rel of f_moduleCopies()) {
    const copyPath = path.join(pluginRoot, rel);
    for (const spec of f_relativeSpecifiers(liteFs.readFileSync(copyPath, 'utf8'))) {
      specifierCount += 1;
      const target = path.resolve(path.dirname(copyPath), spec);
      if (!liteFs.existsSync(target)) unresolved.push(`${rel} → ${spec}`);
    }
  }
  assert.ok(specifierCount > 0, '守卫闭包内应至少有一条相对导入，否则本例没有覆盖对象');
  assert.deepEqual(unresolved, [], `夹具副本内有相对导入解析不到文件（拷贝清单需同步）：${unresolved.join('；')}`);
  // 预期：依赖齐全的副本经钩子真实调起后拦截状态直写。
  await f_assertGuardCopyBlocksStatusWrite();
});

/** 场景：宿主两份钩子配置调起的守卫脚本，就是夹具拷贝清单带入插件根的那一份。
 * 输入：仓库 hooks/hooks.json（ZCode）与 hooks/codex.json（Codex）的 PreToolUse 条目；MODULE_COPIES 清单。
 * 预期：1. 每份配置至少有一条钩子指向 `<插件根>/scripts/state-guard.mjs`；
 *       2. 该脚本路径在拷贝清单里（配置调起的脚本若不在清单，夹具世界里钩子必然启动失败、按放行处理）；
 *       3. file 模式与 bash 模式两种守卫调用在每份配置里都有登记；
 *       4. 清单内的守卫经钩子真实调起后拦截状态直写，文件内容不变。
 * 单号：BUG-20261204-005（EXPECT-02 按 hooks/hooks.json 声明的形态调起守卫副本）。 */
test('宿主钩子配置调起的守卫脚本都在夹具拷贝清单内', async function testHookConfigsDispatchGuardScriptPresentInCopies() {
  i_resetHookWorld();
  const copies = f_moduleCopies();
  for (const name of f_HOOK_CONFIGS) {
    const configPath = path.join(f_REPO_ROOT, 'hooks', name);
    const config = JSON.parse(liteFs.readFileSync(configPath, 'utf8'));
    const hooks = (config.hooks?.PreToolUse || []).flatMap((entry) => entry.hooks || []);
    assert.ok(hooks.length > 0, `${name} 应有 PreToolUse 钩子条目`);
    const guardArgs = hooks.map((hook) => [hook.command, ...(hook.args || [])].join(' '))
      .filter((text) => text.includes('state-guard.mjs'));
    // 预期 1：配置里确有指向插件根守卫脚本的条目，且写法带插件根变量（不写死绝对路径）。
    assert.ok(guardArgs.length > 0, `${name} 应有钩子调起 scripts/state-guard.mjs`);
    for (const text of guardArgs) {
      assert.match(text, /PLUGIN_ROOT(?:\}|\/)/, `${name} 的守卫命令应经插件根变量定位脚本：${text}`);
      // 预期 2：调起的脚本是清单内的那一份。
      const script = text.match(/scripts\/state-guard\.mjs/);
      assert.ok(script, `${name} 的守卫命令路径形态应为 scripts/state-guard.mjs：${text}`);
      assert.ok(copies.includes('scripts/state-guard.mjs'), `${name} 调起的守卫脚本不在夹具拷贝清单`);
    }
    // 预期 3：file 与 bash 两种守卫模式在每份配置里都登记。
    assert.ok(guardArgs.some((text) => /\sfile\s*$/.test(text)), `${name} 应登记 file 模式守卫`);
    assert.ok(guardArgs.some((text) => /\sbash\s*$/.test(text)), `${name} 应登记 bash 模式守卫`);
  }
  // 预期 4：清单内的守卫经钩子真实调起后拦截状态直写。
  await f_assertGuardCopyBlocksStatusWrite();
});

/** 场景：状态文件尚未播种时，Agent 新建一个条目状态文件同样被拦截，且不留下半截文件。
 * 输入：重建后的夹具世界（runtime/status 目录为空，没有任何状态文件）；mock Agent write() 一个新状态文件。
 * 预期：1. 操作被拦截，原因含「已拦截」；
 *       2. 目标文件没有被创建，runtime/status 目录仍为空（拦截先于写入，没有部分落盘）。
 * 单号：BUG-20261204-005（EXPECT-02 守卫副本加载成功，状态直写按既有语义拦截）。 */
test('状态文件未播种时新建状态文件被拦截且不落盘', async function testGuardBlocksCreatingStatusFileWithoutSeed() {
  // 输入：夹具世界重建后不播种任何状态文件。
  i_resetHookWorld();
  const statusDir = path.join(i_MOCK_PROJECT_ROOT, 'agent-team-board', 'runtime', 'status');
  assert.deepEqual(liteFs.readdirSync(statusDir), [], '前置：状态目录应为空');
  const target = path.join(statusDir, 'REQ-20261105-009.json');
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  let failureDetail = '';
  let blocked = null;
  try {
    const outcome = await agent.write(target, '{"status":"done"}');
    blocked = outcome.blocked;
    failureDetail = outcome.reason || '';
  } catch (error) {
    failureDetail = `工具层异常（守卫副本未加载时的典型形态）：${error.message}`;
  }
  // 预期 1：新建同样被拦截。
  assert.equal(blocked, true, `未播种的状态文件新建应被拦截。${failureDetail}`);
  assert.match(failureDetail, /已拦截/, '拦截原因应含「已拦截」');
  // 预期 2：目标文件未创建，目录仍为空。
  assert.equal(liteFs.existsSync(target), false, '被拦截的新建不得留下文件');
  assert.deepEqual(liteFs.readdirSync(statusDir), [], '状态目录应保持为空');
});

/** 场景：调用方自行卸载文件卷 mock 后再次重建夹具世界，守卫仍能拦截；重复直写每次都被拦截。
 * 输入：夹具世界重建 → 调用方 liteFs.t_unmock() 卸载 → 再重建 → 播种状态文件；同一 Agent 连续两次 write()。
 * 预期：1. 卸载后重建的夹具世界里，第一次直写被拦截、文件内容不变；
 *       2. 第二次直写同样被拦截（拦截不因前一次被拒而失效），文件内容仍不变；
 *       3. 两次拦截的守卫调用都记在子进程调用账本里（共 2 次 file 模式守卫调用）。
 * 单号：BUG-20261204-005（EXPECT-02 守卫副本加载成功、拦截语义不因世界重建丢失）。 */
test('卸载文件卷后重建夹具世界守卫仍拦截重复直写', async function testGuardStillBlocksAfterUnmockAndRepeatedWrites() {
  // 输入：重建 → 卸载 → 再重建并播种。
  i_resetHookWorld();
  liteFs.t_unmock();
  i_resetHookWorld();
  i_seedStatusFile('REQ-20261105-001.json', f_SEEDED_CONTENT);
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  // 预期 1：第一次直写被拦截。
  const first = await agent.write(f_STATUS_FILE, '{"status":"done"}');
  assert.equal(first.blocked, true, `卸载后重建的夹具世界应拦截状态直写。${first.reason || ''}`);
  assert.match(first.reason || '', /已拦截/, '第一次拦截原因应含「已拦截」');
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_SEEDED_CONTENT, '第一次拦截后状态文件不得被改动');
  // 预期 2：第二次直写同样被拦截。
  const second = await agent.write(f_STATUS_FILE, '{"status":"cancelled"}');
  assert.equal(second.blocked, true, `重复直写应再次被拦截。${second.reason || ''}`);
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_SEEDED_CONTENT, '第二次拦截后状态文件不得被改动');
  // 预期 3：两次拦截各对应一次 file 模式守卫调用。
  const fileGuardCalls = liteChildProcess.t_calls()
    .filter((call) => call.args.some((arg) => String(arg).includes('state-guard.mjs')) && call.args.at(-1) === 'file');
  assert.equal(fileGuardCalls.length, 2, '两次直写应各调起一次 file 模式守卫');
});

/** 场景：夹具世界里拦截状态直写的，是临时插件根里的守卫副本，不是仓库里的源码。
 * 输入：重建夹具世界并播种状态文件；mock Agent write() 状态文件；子进程调用账本。
 * 预期：1. 操作被拦截、文件不变；
 *       2. 调用账本里 file 模式守卫调用的脚本路径位于夹具临时插件根内；
 *       3. 账本里没有任何一次调起仓库目录下 scripts/state-guard.mjs 的记录（否则防线用例验的是仓库源码）。
 * 单号：BUG-20261204-005（EXPECT-02 夹具在副本内可完整加载——必须真的是副本在工作）。 */
test('夹具世界里执行拦截的是守卫副本而非仓库源码', async function testStatusWriteGuardedByFixtureCopyNotRepoSource() {
  // 输入：重建夹具世界、播种状态文件、发起直写。
  i_resetHookWorld();
  i_seedStatusFile('REQ-20261105-001.json', f_SEEDED_CONTENT);
  const agent = i_createMockAgent({ projectRoot: i_MOCK_PROJECT_ROOT });
  const outcome = await agent.write(f_STATUS_FILE, '{"status":"done"}');
  // 预期 1：拦截且文件不变。
  assert.equal(outcome.blocked, true, `夹具副本守卫应拦截状态直写。${outcome.reason || ''}`);
  assert.equal(liteFs.readFileSync(f_STATUS_FILE, 'utf8'), f_SEEDED_CONTENT, '状态文件不得被改动');
  // 预期 2：被调起的守卫脚本在夹具临时插件根内。
  const pluginRoot = i_hookPluginRoot();
  const guardScriptArgs = liteChildProcess.t_calls()
    .map((call) => call.args.find((arg) => String(arg).endsWith('scripts/state-guard.mjs')
      || String(arg).endsWith(`${path.sep}state-guard.mjs`)))
    .filter(Boolean)
    .map(String);
  assert.ok(guardScriptArgs.length > 0, '调用账本应记录到守卫脚本调用');
  for (const script of guardScriptArgs) {
    assert.ok(script.startsWith(`${pluginRoot}${path.sep}`), `守卫应从夹具插件根调起，实际：${script}`);
  }
  // 预期 3：没有任何一次调起仓库目录下的守卫源码。
  const repoGuardCalls = liteChildProcess.t_calls()
    .filter((call) => call.args.some((arg) => String(arg).startsWith(`${f_REPO_ROOT.replace(/[/\\]$/, '')}${path.sep}`) && String(arg).includes('state-guard.mjs')));
  assert.equal(repoGuardCalls.length, 0, '不应从仓库目录调起守卫源码（否则验的不是夹具副本）');
});
