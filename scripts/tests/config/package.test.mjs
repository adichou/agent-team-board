// ATB 的真实发布清单与命令声明守护。
// 清单读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实清单，内存卷不遮蔽）；
// new URL(import.meta.url) 是配置守护的真实读取证据形态（lite-fs mock 分派对 file: URL
// 归一为真实路径后按排除目录透传）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import fs from 'litenvi-node/lite-fs.mjs';

const REAL_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** 场景：真实清单声明正确包名、CLI 入口和 lint 前置检查。
 * 输入：【文件】仓库 package.json。
 * 预期：包名正确，atb 入口存在，npm test 前执行 lint。
 * 单号：BUG-20261117-001 */
test('发布清单保留 ATB 命令入口与测试前置检查', function test_发布清单保留_ATB_命令入口与测试前置检查() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
    assert.equal(manifest.name, 'agent-team-board', '包名应保持调用方约定');
    assert.equal(manifest.bin.atb, 'bin/atb', 'atb 命令应指向专用启动器');
    assert.equal(fs.existsSync(new URL(`../../../${manifest.bin.atb}`, import.meta.url)), true, '声明的 CLI 文件应存在');
    assert.equal(manifest.scripts.pretest, 'npm run lint', 'npm test 前应执行完整 lint');
    assert.match(manifest.scripts.test, /node --test ["']scripts\/tests\/\*\*\/\*\.test\.mjs["']/, '递归模式必须带引号交给 Node，不能被 shell 提前展开为少量浅层文件');
  } finally { fs.t_unmock(); }
});

/** 场景：bin 声明的命令入口满足 npm 可执行契约（npm 目录安装生成的命令可直接执行）。
 * 输入：【文件】仓库 package.json 及 bin.atb 指向的入口文件首行。
 * 预期：bin.atb 指向可执行的 Shell 启动器；CLI 实现保持普通文件。
 * 单号：REQ-20261116-001 */
test('bin 命令入口是可执行的 Shell 启动器', function test_bin命令入口是可执行Shell启动器() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
    assert.equal(manifest.bin.atb, 'bin/atb', '终端命令应由 npm 链到 Shell 启动器');
    const entry = new URL(`../../../${manifest.bin.atb}`, import.meta.url);
    assert.match(fs.readFileSync(entry, 'utf8'), /^#!\/bin\/sh\r?\n/, '入口应声明 POSIX Shell');
    assert.equal(fs.statSync(entry).mode & 0o111, 0o111, '源码检出后的启动器必须可直接执行');
    assert.equal(fs.statSync(new URL('../../../scripts/atb.mjs', import.meta.url)).mode & 0o111, 0, 'CLI 实现应由 Node 读取，保持普通文件权限');
  } finally { fs.t_unmock(); }
});

// REQ-20261106-003 生态依赖双写法登记守护：package.json 是 JSON、写不了注释，改用 npm 会忽略的
// 顶层 "//" 字符串键，登记「开发态 / 发布态」两种依赖写法与切换步骤。登记条目一行一条，形如
// 「开发态 devDependencies.atb-eslint-plugin=file:../atb-eslint-plugin」；其余行是给人看的说明。
const DEP_GROUPS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const ECOSYSTEM_PACKAGES = ['atb-eslint-plugin', 'litenvi-node'];
const LOCAL_SPEC = /^(?:file|link):/;
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/;

// 私有：读取仓库真实清单（经 lite-fs 门面并完成 mock 装配，排除仓库根透传真实清单）。
function f_readManifest() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    return JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
  } finally { fs.t_unmock(); }
}

// 私有：解析登记键里的条目行「开发态|发布态 <分组>.<包名>=<写法>」，一行一条；说明行不参与。
function f_registryOf(note) {
  return String(note).split('\n').map(line => /^(开发态|发布态)\s+(\w+)\.(\S+?)=(\S+)$/.exec(line.trim()))
    .filter(Boolean).map(([, form, group, name, spec]) => ({ form, group, name, spec }));
}

/** 场景：真实清单用 npm 会忽略的顶层登记键，预置生态依赖的开发态与发布态两种写法。
 * 输入：【文件】仓库 package.json 顶层 "//" 登记键。
 * 预期：登记键是字符串并注明来源单号；atb-eslint-plugin、litenvi-node 各恰有一条开发态登记（指向平级仓目录）和一条发布态登记（精确正式版本）。
 * 单号：REQ-20261106-003 */
test('清单登记键预置生态依赖的开发态与发布态写法', function testManifestRegistersBothDependencyForms() {
  const manifest = f_readManifest();
  assert.equal(typeof manifest['//'], 'string', 'package.json 顶层应有 npm 会忽略的 "//" 登记键，值是字符串');
  const registry = f_registryOf(manifest['//']);
  for (const name of ECOSYSTEM_PACKAGES) {
    const devEntries = registry.filter(entry => entry.form === '开发态' && entry.name === name);
    const releaseEntries = registry.filter(entry => entry.form === '发布态' && entry.name === name);
    assert.equal(devEntries.length, 1, `${name} 应恰有一条开发态登记`);
    assert.equal(devEntries[0].spec, `file:../${name}`, `${name} 的开发态写法应指向平级仓目录`);
    assert.equal(releaseEntries.length, 1, `${name} 应恰有一条发布态登记`);
    assert.match(releaseEntries[0].spec, EXACT_VERSION, `${name} 的发布态写法应是精确正式版本，不带 ^、~ 或 dist-tag`);
  }
  assert.match(manifest['//'], /REQ-20261106-003/, '登记键应注明约定来源单号');
});

/** 场景：登记键给出切换到发布态的操作步骤，照做即可把依赖从本地写法换成 npm 版本并清干净锁文件。
 * 输入：【文件】仓库 package.json 顶层 "//" 登记键。
 * 预期：步骤写明先用 npm view 核对版本、逐包执行 npm install <包名>@<精确版本> --save-exact 重置锁文件、核对 package-lock.json 不再有本地链接、清单与锁文件一起提交、提交主题末尾带条目编号。
 * 单号：REQ-20261106-003 */
test('清单登记键含切换到发布态的操作步骤', function testManifestRegistrationGuidesReleaseSwitch() {
  const note = f_readManifest()['//'];
  assert.equal(typeof note, 'string', 'package.json 顶层应有 npm 会忽略的 "//" 登记键，值是字符串');
  assert.match(note, /npm view/, '步骤应先用 npm view 核对依赖包已发布的正式版本');
  assert.match(note, /npm install <包名>@<精确版本> --save-exact/, '步骤应逐包重装并重置锁文件：只跑裸 npm install 时，平级目录里的包版本号与清单相同会保留本地链接');
  assert.match(note, /package-lock\.json/, '步骤应写明要核对的锁文件');
  assert.match(note, /本地链接/, '步骤应写明核对锁文件不再有本地链接');
  assert.match(note, /一起提交/, '步骤应写明 package.json 与 package-lock.json 一起提交');
  assert.match(note, /条目编号/, '步骤应写明提交主题末尾带条目编号');
});

/** 场景：登记与清单真实依赖字段保持一致，登记不随依赖变化而过期。
 * 输入：【文件】仓库 package.json 四个依赖分组的真实写法与顶层 "//" 登记键。
 * 预期：真实字段里用 file:/link: 本地写法的依赖，在登记的开发态里分组、包名、写法逐字相同；真实字段已是 npm 版本的生态依赖，与登记的发布态版本相同。
 * 单号：REQ-20261106-003 */
test('清单登记与真实依赖字段保持一致', function testManifestRegistrationMatchesRealDependencies() {
  const manifest = f_readManifest();
  const registry = f_registryOf(manifest['//']);
  for (const group of DEP_GROUPS) {
    for (const [name, spec] of Object.entries(manifest[group] || {})) {
      if (!LOCAL_SPEC.test(spec)) continue;
      const devEntries = registry.filter(entry => entry.form === '开发态' && entry.group === group && entry.name === name);
      assert.equal(devEntries.length, 1, `${group}/${name} 在真实字段里用本地写法，应在登记的开发态里逐字登记`);
      assert.equal(devEntries[0].spec, spec, `${group}/${name} 的开发态登记应与真实字段的写法一致`);
    }
  }
  for (const name of ECOSYSTEM_PACKAGES) {
    const realEntries = DEP_GROUPS.flatMap(group => Object.entries(manifest[group] || {})
      .filter(([realName]) => realName === name).map(([, spec]) => ({ group, spec })));
    for (const real of realEntries) {
      if (LOCAL_SPEC.test(real.spec)) continue;
      const releaseEntries = registry.filter(entry => entry.form === '发布态' && entry.group === real.group && entry.name === name);
      assert.equal(releaseEntries.length, 1, `${real.group}/${name} 的真实字段已是 npm 版本，登记的发布态应恰有一条`);
      assert.equal(releaseEntries[0].spec, real.spec, `${real.group}/${name} 登记的发布态版本应与真实字段一致`);
    }
  }
});

/** 场景：登记键用途说明注明约定三要素——除来源单号外，还写明「npm 会忽略本键」「改依赖写法时同步维护」。
 * 输入：【文件】仓库 package.json 顶层 "//" 登记键。
 * 预期：登记键全文包含这两句约定说明（SPEC-01 第 1 部分除单号外的其余两个必备要素）。
 * 单号：REQ-20261106-003 */
test('清单登记键用途说明注明约定要素', function testManifestRegistrationStatesPurposeTerms() {
  const note = f_readManifest()['//'];
  assert.equal(typeof note, 'string', 'package.json 顶层应有 npm 会忽略的 "//" 登记键，值是字符串');
  assert.match(note, /npm 会忽略本键/, '用途说明应写明 npm 会忽略本键');
  assert.match(note, /改依赖写法时同步维护/, '用途说明应写明改依赖写法时同步维护本键');
});

/** 场景：登记条目组合恰为本仓登记表的四条（形态+分组+包名），且以「开发态/发布态」开头的行都能解析成条目。
 * 输入：【文件】仓库 package.json 顶层 "//" 登记键。
 * 预期：登记条目的（形态, 分组, 包名）组合恰好等于 SPEC-01 各仓登记表里 agent-team-board 的四条，无多余、错分组或错包条目（发布态版本数值不在此固定，由既有两例约束）；以「开发态」或「发布态」开头的说明行若写坏（缺分组、缺等号等），不能被静默忽略。
 * 单号：REQ-20261106-003 */
test('清单登记条目组合与本仓登记表一致且无写坏条目', function testManifestRegistryMatchesRepositoryTable() {
  const note = f_readManifest()['//'];
  const combos = f_registryOf(note).map(entry => `${entry.form} ${entry.group}.${entry.name}`).sort();
  assert.deepEqual(combos, [
    '发布态 dependencies.litenvi-node',
    '发布态 devDependencies.atb-eslint-plugin',
    '开发态 dependencies.litenvi-node',
    '开发态 devDependencies.atb-eslint-plugin',
  ], '登记条目应恰好是本仓登记表的四条（形态+分组+包名），无多余、错分组或错包条目');
  for (const line of String(note).split('\n')) {
    const trimmed = line.trim();
    if (!/^(开发态|发布态)\s/.test(trimmed)) continue;
    assert.match(trimmed, /^(开发态|发布态)\s+\w+\.\S+?=\S+$/, `以「开发态/发布态」开头的登记行应能解析成条目，写坏的行不能被静默忽略：${trimmed}`);
  }
});

// BUG-20261210-001 锁形态一致性守护：清单用本地写法（开发态）时锁内应有对应链接条目，清单用精确
// 正式版本（发布态）时锁内不得残留 `../<包名>` 键或 link 节点——残留即清单与锁不一致，此后每次
// npm install 都会按平级目录最新清单反复改写锁文件，合回的「会冲突的未提交改动」检查必然命中
//（3dd44712 只改了锁的根依赖字段、未按登记步骤第 3 步重装清链接，留下的正是这个形态）。

// 私有：读取仓库真实锁文件（经 lite-fs 门面并完成 mock 装配，排除仓库根透传真实文件）。
function f_readLockfile() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    return JSON.parse(fs.readFileSync(new URL('../../../package-lock.json', import.meta.url), 'utf8'));
  } finally { fs.t_unmock(); }
}

/** 场景：生态依赖在锁文件里的形态与清单写法按登记口径一致（开发态有链接、发布态无链接）。
 * 输入：【文件】仓库真实 package.json 与 package-lock.json。
 * 预期：对每个生态依赖，按其在依赖分组里的真实写法核对锁形态——本地写法（开发态）时锁内存在
 * `../<包名>` 条目且 `node_modules/<包名>` 是 resolved 指向它的 link 节点；精确版本（发布态）时
 * 锁内不存在 `../<包名>` 键，`node_modules/<包名>` 不是 link 节点且版本与清单一致。
 * 单号：BUG-20261210-001。
 * 当前红灯原因：litenvi-node 清单已是发布态 0.1.0，锁内仍是 `../litenvi-node` 链接条目
 * （提交 3dd44712 只改根依赖字段、未按「//」登记第 3 步 npm install <包名>@<精确版本>
 * --save-exact 重装清链接）；修复动作需人工决策（清单切回开发态，或先发布 litenvi-node
 * 1.0.0 再完成发布态切换），见条目 design.md。 */
test('SC-04 生态依赖锁形态与清单写法一致', function testEcosystemLockMatchesDependencyMode() {
  const manifest = f_readManifest();
  assert.ok(manifest.dependencies && manifest.dependencies['litenvi-node'], '清单应声明 dependencies.litenvi-node（锁形态与它核对）');
  const lockfile = f_readLockfile();
  assert.equal(lockfile.lockfileVersion, 3, '锁文件应是 lockfileVersion 3 的当前形态');
  const packages = lockfile.packages || {};
  for (const name of ECOSYSTEM_PACKAGES) {
    const entries = DEP_GROUPS.flatMap((group) => Object.entries(manifest[group] || {})
      .filter(([realName]) => realName === name).map(([realName, spec]) => ({ group, name: realName, spec })));
    assert.equal(entries.length, 1, `${name} 应恰在一个依赖分组里声明（实际 ${entries.length} 处）`);
    const { group, spec } = entries[0];
    const linkNode = packages[`node_modules/${name}`];
    if (LOCAL_SPEC.test(spec)) {
      // 开发态：锁内保留平级仓条目与 link 节点，指向登记的开发目录
      assert.ok(packages[`../${name}`], `${group}.${name}=${spec} 为开发态本地写法，锁内应保留 ../${name} 条目`);
      assert.ok(linkNode, `开发态下锁内应有 node_modules/${name} 节点`);
      assert.equal(linkNode.link, true, `开发态下 node_modules/${name} 应是 link 节点`);
      assert.equal(linkNode.resolved, `../${name}`, `开发态下 node_modules/${name} 应链接到 ../${name}`);
    } else {
      // 发布态：锁内不得残留本地链接；node_modules 节点是 registry 安装实体且版本与清单一致
      assert.equal(packages[`../${name}`] ?? null, null,
        `${group}.${name}=${spec} 为发布态精确版本，锁内不得残留 ../${name} 本地链接条目（按「//」登记第 3 步重装清链接）`);
      assert.ok(linkNode, `发布态下锁内应有 node_modules/${name} 节点`);
      assert.equal(linkNode.link ?? null, null, `发布态下 node_modules/${name} 不得是 link 节点`);
      assert.ok(!(String(linkNode.resolved || '').startsWith('..')), `发布态下 node_modules/${name} 的 resolved 不得指向本地目录：${linkNode.resolved}`);
      assert.equal(linkNode.version, spec, `发布态下锁内 ${name} 版本应与清单一致`);
    }
  }
});
