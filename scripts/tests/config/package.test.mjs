// ATB 的真实发布清单与命令声明守护。
// 清单读取经 lite-fs 门面并完成 mock 装配（排除仓库根透传真实清单，内存卷不遮蔽）；
// new URL(import.meta.url) 是配置守护的真实读取证据形态（lite-fs mock 分派对 file: URL
// 归一为真实路径后按排除目录透传）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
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

// REQ-20261218-011（栈目录改为静态路由，取消动态加载）：栈目录文件一律不对外公开成包入口面
// （人工决策 2026-12-18，见 REQ-20261218-003 待人工决策记录）。此前为过渡临时声明的 exports 段
// （6 个 stack-support 子路径）随本单移除，且不新增 main 或其他入口面声明——包内协作一律经
// 静态路由分发，不用包名深导入；本仓当前也没有按包名深导入本包的使用方（钩子按路径执行）。
// 恢复深导入需求时须另立条目评估，并同步修订本例期望。

/** 场景：清单不声明 exports 入口面——栈目录等包内文件不对外公开（REQ-20261218-011 SPEC-06）。
 * 输入：【文件】仓库真实 package.json。
 * 预期：清单没有 exports 段，也没有 main 入口面声明；栈能力经包内静态路由分发，不经包名深导入暴露。
 * 单号：REQ-20261218-011
 */
test('SC-06-01 清单不声明 exports 入口面', function testManifestDeclaresNoExportsFace() {
  // 输入：读取仓库真实清单
  const manifest = f_readManifest();
  // 预期：无 exports 段、无 main 入口面声明（栈目录文件不对外公开成入口面）
  assert.equal(manifest.exports, undefined, '清单不应声明 exports 段（栈目录文件不对外公开成入口面，REQ-20261218-011 SPEC-06 移除过渡声明；恢复深导入须另立条目并同步修订本例）');
  assert.equal(manifest.main, undefined, '清单不应声明 main 入口面（同上，包内协作一律包内相对导入）');
});

// REQ-20261106-003 生态依赖唯一写法与登记守护：dev 与 main 的清单只有一种依赖写法——生态内
// 依赖一律是 npm 精确正式版本；本地开发链接用不写入清单与锁文件的 npm install --no-save
// <本地目录> 完成（命令的安装行为属 npm 自身行为，已在工作区实测并记入条目背景实测第 4 条）。
// package.json 是 JSON、写不了注释，约定与操作步骤统一登记在 npm 会忽略的顶层 "//" 字符串键里，
// 登记条目一行一条，形如「devDependencies.atb-eslint-plugin=<精确正式版本>」；其余行是给人看的说明。
const DEP_GROUPS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];
const ECOSYSTEM_PACKAGES = ['atb-eslint-plugin', 'litenvi-node'];
const REGISTERED_VERSION = '1.4.0'; // 本仓登记表约定的精确正式版本（package.json「//」键）；REQ-20261214-014 升级依赖时随登记表一起修订，REQ-20261217-001 升级 atb-eslint-plugin 时同步，REQ-20261226-006 升级 litenvi-node 与 atb-eslint-plugin 到 1.4.0 时同步（升级前为 1.3.0）
const LOCAL_SPEC = /^(?:file|link):/;
const EXACT_VERSION = /^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/;
const REGISTRY_ENTRY = /^(\w+)\.([\w-]+)=(\S+)$/;
const REGISTRY_LINE_PREFIX = /^(?:dependencies|devDependencies|optionalDependencies|peerDependencies)\./;

// 私有：读取仓库真实清单（经 lite-fs 门面并完成 mock 装配，排除仓库根透传真实清单）。
function f_readManifest() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    return JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
  } finally { fs.t_unmock(); }
}

// 私有：读取仓库真实锁文件（同一 mock 装配，只读不改）。
function f_readLockfile() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    return JSON.parse(fs.readFileSync(new URL('../../../package-lock.json', import.meta.url), 'utf8'));
  } finally { fs.t_unmock(); }
}

// 私有：解析登记键里的条目行「<分组>.<包名>=<写法>」，一行一条；说明行不参与。
function f_registryOf(note) {
  return String(note).split('\n').map(line => REGISTRY_ENTRY.exec(line.trim()))
    .filter(Boolean).map(([, group, name, spec]) => ({ group, name, spec }));
}

// 私有：收集一个生态包在真实依赖分组里的条目（分组、包名、写法）。
function f_realEntriesOf(manifest, name) {
  return DEP_GROUPS.flatMap(group => Object.entries(manifest[group] || {})
    .filter(([entryName]) => entryName === name).map(([entryName, spec]) => ({ group, name: entryName, spec })));
}

/** 场景：清单的生态依赖只有 npm 精确正式版本一种写法（dev 与 main 相同，本地链接不写入清单）。
 * 输入：【文件】仓库 package.json 四个依赖分组。
 * 预期：atb-eslint-plugin、litenvi-node 各在真实分组里恰有一处，写法等于登记表约定的版本（REGISTERED_VERSION），是纯 x.y.z 精确版本，不带 ^、~、dist-tag，也不是 file:/link: 本地写法。
 * 单号：REQ-20261106-003 */
test('清单生态依赖只写 npm 精确正式版本', function testManifestEcosystemDependenciesUseNpmExactVersions() {
  // 输入：读取仓库真实 package.json 的依赖分组
  const manifest = f_readManifest();
  for (const name of ECOSYSTEM_PACKAGES) {
    const realEntries = f_realEntriesOf(manifest, name);
    // 预期 1：每个生态依赖在真实分组里恰好登记一处
    assert.equal(realEntries.length, 1, `${name} 应在清单依赖分组里恰好登记一处`);
    // 预期 2：写法是登记表约定的精确正式版本，不是本地写法，也不带 ^、~ 或 dist-tag
    assert.equal(realEntries[0].spec, REGISTERED_VERSION, `${name} 应写登记表约定的精确正式版本 ${REGISTERED_VERSION}（升级依赖时随登记表一起修订本例期望）`);
    assert.match(realEntries[0].spec, EXACT_VERSION, `${name} 的写法应是纯 x.y.z 精确版本，不带 ^、~ 或 dist-tag`);
    assert.doesNotMatch(realEntries[0].spec, LOCAL_SPEC, `${name} 不得写 file:/link: 本地写法，本地链接只用 npm install --no-save 建立`);
  }
});

/** 场景：锁文件里生态依赖是 npm 安装条目（README SPEC-03 第 3 步核对口径的常驻守护）。
 * 输入：【文件】仓库 package-lock.json 与 package.json。
 * 预期：packages 里没有以 ../ 开头的键、没有 link: true 的条目；根声明 packages[""] 的生态依赖与 package.json 一致；生态包条目是 npm 安装（版本与登记表一致、resolved 是注册表地址）。
 * 单号：REQ-20261106-003 */
test('锁文件没有本地链接残留且与清单一致', function testLockfileHasNpmEntriesWithoutLocalLinks() {
  // 输入：读取仓库真实 package-lock.json 与 package.json
  const lock = f_readLockfile();
  const packages = lock.packages || {};
  const manifest = f_readManifest();
  // 预期 1：根声明的生态依赖与清单一致（清单里每个生态依赖的登记，在锁根声明里有逐字相同的写法）
  for (const name of ECOSYSTEM_PACKAGES) {
    const group = name === 'atb-eslint-plugin' ? 'devDependencies' : 'dependencies';
    const declared = f_realEntriesOf(manifest, name).map(entry => `${entry.group}.${entry.name}=${entry.spec}`);
    const locked = (packages[''] || {})[group]?.[name];
    assert.deepEqual(declared, [`${group}.${name}=${locked}`], `锁文件根声明 packages[""] 的 ${group}.${name} 应与 package.json 一致`);
  }
  // 预期 2：packages 里没有以 ../ 开头的本地目录键
  assert.deepEqual(Object.keys(packages).filter(key => key.startsWith('../')), [], '锁文件 packages 里不得有以 ../ 开头的本地目录键');
  // 预期 3：没有 link: true 的本地链接条目
  assert.deepEqual(Object.keys(packages).filter(key => packages[key] && packages[key].link === true), [], '锁文件里不得有 link: true 的本地链接条目');
  // 预期 4：生态包在 node_modules 里是 npm 安装条目，版本与登记表一致，resolved 是注册表地址
  for (const name of ECOSYSTEM_PACKAGES) {
    const entry = packages[`node_modules/${name}`];
    assert.ok(entry, `锁文件里应有 node_modules/${name} 条目`);
    assert.equal(entry.link, undefined, `node_modules/${name} 不得是 link 条目`);
    assert.equal(entry.version, REGISTERED_VERSION, `node_modules/${name} 的版本应是登记表约定的 ${REGISTERED_VERSION}`);
    assert.equal(new URL(entry.resolved).pathname, `/${name}/-/${name}-${REGISTERED_VERSION}.tgz`, `node_modules/${name} 应解析至对应版本的 npm 正式包`);
  }
});

/** 场景：顶层登记键写全五部分约定内容（README SPEC-01：用途说明、当前写法登记、本地链接方法、升级五步、404 处置）。
 * 输入：【文件】仓库 package.json 顶层 "//" 登记键。
 * 预期：键是字符串并注明来源单号 REQ-20261106-003、「npm 会忽略本键」「改依赖时同步维护本键」；当前写法登记含本仓登记表两行；本地链接方法含 SPEC-02 命令；升级步骤含 npm view、--save-exact 逐包重装与锁文件核对；404 处置含单次改用官方源的命令。
 * 单号：REQ-20261106-003 */
test('清单登记键含五部分约定内容', function testManifestRegistryKeyHasFiveSections() {
  // 输入：读取仓库真实 package.json 顶层 "//" 登记键
  const note = f_readManifest()['//'];
  // 预期 1：用途说明——键是字符串，注明来源单号与两条用途约定
  assert.equal(typeof note, 'string', 'package.json 顶层应有 npm 会忽略的 "//" 登记键，值是字符串');
  assert.match(note, /REQ-20261106-003/, '登记键应注明约定来源单号 REQ-20261106-003');
  assert.match(note, /npm 会忽略本键/, '用途说明应写明 npm 会忽略本键');
  assert.match(note, /改依赖时同步维护本键/, '用途说明应写明改依赖时同步维护本键');
  // 预期 2：当前写法登记——含本仓登记表两行（逐字）
  assert.match(note, new RegExp(`devDependencies\\.atb-eslint-plugin=${REGISTERED_VERSION.replaceAll('.', '\\.')}`), `当前写法登记应含 devDependencies.atb-eslint-plugin=${REGISTERED_VERSION}`);
  assert.match(note, new RegExp(`dependencies\\.litenvi-node=${REGISTERED_VERSION.replaceAll('.', '\\.')}`), `当前写法登记应含 dependencies.litenvi-node=${REGISTERED_VERSION}`);
  // 预期 3：本地开发链接方法——含 SPEC-02 的 --no-save 命令
  assert.match(note, /npm install --no-save \.\.\/litenvi-node \.\.\/atb-eslint-plugin/, '本地开发链接方法应写明 npm install --no-save ../litenvi-node ../atb-eslint-plugin');
  // 预期 4：升级依赖版本的步骤——含核对版本、逐包重装与锁文件核对
  assert.match(note, /npm view/, '升级步骤应先用 npm view 核对依赖包已发布的正式版本');
  assert.match(note, /npm install <包名>@<精确版本> --save-exact/, '升级步骤应逐包重装并重置锁文件：只跑裸 npm install 时，平级目录里的包版本号与清单相同会保留本地链接');
  assert.match(note, /package-lock\.json/, '升级步骤应写明要核对的锁文件 package-lock.json');
  // 预期 5：常见报错——404 镜像未同步的处置
  assert.match(note, /404/, '常见报错应写明镜像未同步时报 404 的处置');
  assert.match(note, /--registry=https:\/\/registry\.npmjs\.org/, '404 处置应写明加 --registry=https://registry.npmjs.org 单次改用官方源，不改 npm 配置');
});

/** 场景：登记键与真实依赖字段保持一致，登记不随依赖变化而过期（兼验 SPEC-04「登记不一致会报红」）。
 * 输入：【文件】仓库 package.json 四个依赖分组、顶层 "//" 登记键和 package-lock.json。
 * 预期：node-diff3 保留在真实运行依赖与锁文件中；生态依赖登记恰有两行，分组、包名和精确版本与真实依赖相同；以依赖分组名开头的行必须能解析成条目。
 * 单号：REQ-20261106-003、BUG-20261224-002 */
test('清单登记与真实依赖字段保持一致', function testManifestRegistryMatchesRealDependencies() {
  // 输入：读取仓库真实清单、锁文件和依赖登记键
  const manifest = f_readManifest();
  const lockfile = f_readLockfile();
  const note = manifest['//'];

  // 预期 1：node-diff3 保留为真实的运行依赖，锁文件仍记录同一写法和版本
  const dependencyVersion = manifest.dependencies?.['node-diff3'];
  assert.match(dependencyVersion ?? '', EXACT_VERSION, '真实运行依赖应保留 node-diff3 的精确版本');
  assert.equal(lockfile.packages?.['']?.dependencies?.['node-diff3'], dependencyVersion,
    '锁文件根依赖应保留与清单一致的 node-diff3 声明');
  assert.equal(lockfile.packages?.['node_modules/node-diff3']?.version, dependencyVersion,
    '锁文件安装条目应保留与清单一致的 node-diff3 版本');

  // 预期 2：登记条目恰好是本仓登记表两行（分组+包名），无多余、错分组或错包条目
  assert.equal(typeof note, 'string', 'package.json 顶层应有 npm 会忽略的 "//" 登记键，值是字符串');
  const registry = f_registryOf(note);
  assert.deepEqual(registry.map(entry => `${entry.group}.${entry.name}`).sort(), [
    'dependencies.litenvi-node',
    'devDependencies.atb-eslint-plugin',
  ], '登记条目应恰好是本仓登记表的两行（分组+包名），无多余、错分组或错包条目');
  // 预期 3：每个生态依赖的真实条目在登记里恰有一行，分组、包名、写法逐字相同（登记过期即报红）
  for (const name of ECOSYSTEM_PACKAGES) {
    for (const real of f_realEntriesOf(manifest, name)) {
      const matches = registry.filter(entry => entry.group === real.group && entry.name === real.name);
      assert.equal(matches.length, 1, `${real.group}.${name} 应在登记里恰有一条`);
      assert.equal(matches[0].spec, real.spec, `${real.group}.${name} 的登记写法应与真实依赖分组逐字相同`);
    }
  }
  // 预期 4：登记条目的写法都是精确正式版本
  for (const entry of registry) {
    assert.match(entry.spec, EXACT_VERSION, `登记条目 ${entry.group}.${entry.name} 的写法应是纯 x.y.z 精确正式版本`);
  }
  // 预期 5：以依赖分组名开头的登记行必须能解析成条目，写坏的行不能被静默忽略
  for (const line of String(note).split('\n')) {
    const trimmed = line.trim();
    if (!REGISTRY_LINE_PREFIX.test(trimmed)) continue;
    assert.match(trimmed, REGISTRY_ENTRY, `以依赖分组名开头的登记行应能解析成 <分组>.<包名>=<写法>，写坏的行不能被静默忽略：${trimmed}`);
  }
});

/** 场景：登记键的本地开发链接方法写全 README SPEC-02 的命令与注意事项。
 * 输入：【文件】仓库 package.json 顶层 "//" 登记键。
 * 预期：写明 --no-save 链接命令与「哪个包需要链接就写哪个包」、清单与锁逐字节不变、npm ci 或普通的 npm install 后重新执行、ls -ld 核对方法、本地目录先装好自己的依赖、链接只在执行命令的目录生效。
 * 单号：REQ-20261106-003 */
test('清单登记键写明本地开发链接方法与注意事项', function testManifestRegistryDocumentsLocalLinking() {
  // 输入：读取仓库真实 package.json 顶层 "//" 登记键
  const note = f_readManifest()['//'];
  assert.equal(typeof note, 'string', 'package.json 顶层应有 npm 会忽略的 "//" 登记键，值是字符串');
  // 预期 1：写明 --no-save 链接命令，哪个包需要链接就写哪个包
  assert.match(note, /npm install --no-save/, '本地开发链接方法应写明用 npm install --no-save 建立本地链接（不写入清单）');
  assert.match(note, /哪个包需要链接就写哪个包/, '本地开发链接方法应写明哪个包需要链接就写哪个包');
  // 预期 2：写明清单与锁文件逐字节不变
  assert.match(note, /逐字节不变/, '本地开发链接方法应写明 package.json 与 package-lock.json 逐字节不变');
  // 预期 3：写明链接被换回的时机与恢复路径
  assert.match(note, /npm ci/, '本地开发链接方法应写明 npm ci 会把链接换回 npm 版本');
  assert.match(note, /普通的 npm install|普通 npm install/, '本地开发链接方法应写明普通的 npm install 也会换回链接');
  assert.match(note, /重新执行/, '本地开发链接方法应写明换回后需要重新执行链接命令');
  // 预期 4：写明核对方法与前提限制
  assert.match(note, /ls -ld node_modules\/<包名>/, '本地开发链接方法应写明 ls -ld node_modules/<包名> 的核对方法');
  assert.match(note, /先装好它自己的依赖/, '本地开发链接方法应写明本地目录必须先装好它自己的依赖');
  assert.match(note, /链接只存在于执行命令的那个目录/, '本地开发链接方法应写明链接只在执行命令的那个目录生效');
});

// BUG-20261210-001 锁形态一致性守护：清单用本地写法（开发态）时锁内应有对应链接条目，清单用精确
// 正式版本（发布态）时锁内不得残留 `../<包名>` 键或 link 节点——残留即清单与锁不一致，此后每次
// npm install 都会按平级目录最新清单反复改写锁文件，合回的「会冲突的未提交改动」检查必然命中
//（3dd44712 只改了锁的根依赖字段、未按登记步骤第 3 步重装清链接，留下的正是这个形态）。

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
  }});

// BUG-20261212-009 打包进插件的 skills 文档不应出现需求/Bug 单号：发布清单决定的 skills 目录
// （files 整体携带 skills/ 并排除三个 -ext 目录）逐文件扫描，全文不得出现完整单号。清单读取
// 经 lite-fs 门面（排除仓库根透传真实文件）；-ext 目录属项目自身技能，按分界规则允许单号。

// 私有：从发布清单推导实际打包的 skills 目录——files 声明 skills/ 并以 !skills/<目录> 排除项目自身技能。
function f_packagedSkillDirs(manifest) {
  const excludes = manifest.files
    .filter((entry) => entry.startsWith('!skills/'))
    .map((entry) => entry.slice('!skills/'.length));
  const root = path.join(REAL_ROOT, 'skills');
  return fs.readdirSync(root)
    .filter((name) => !excludes.includes(name))
    .filter((name) => fs.statSync(path.join(root, name)).isDirectory())
    .sort();
}

// 私有：递归收集目录下全部文件（相对 skills/ 的路径），供逐文件扫描。
function f_walkSkillFiles(dir, prefix = '') {
  const files = [];
  for (const name of fs.readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (fs.statSync(full).isDirectory()) files.push(...f_walkSkillFiles(full, rel));
    else files.push(rel);
  }
  return files;
}

// 私有：找出一篇文本里所有条目编号命中的行，返回「行号：命中编号」清单；无命中返回空数组。
// 只认完整编号（REQ-/BUG- + 8 位日期 + 3 位序号），不误伤 <REQ-ID>、REQ-/BUG- 等占位写法。
function f_skillIdHits(text) {
  const hits = [];
  for (const [index, line] of String(text ?? '').split('\n').entries()) {
    const found = line.match(/\b(?:REQ|BUG)-\d{8}-\d{3}\b/g);
    if (found) hits.push(`第${index + 1}行 ${found.join('、')}：${line.trim().slice(0, 60)}`);
  }
  return hits;
}

/**
 * 场景：发布清单实际打包的 skills 文档逐文件扫描，全文不出现需求/Bug 单号（清单与文档真实读取）。
 * 输入：【文件】仓库 package.json 的 files 发布清单与 skills/ 下全部文件；扫描范围按清单推导
 *       （排除 -ext 目录），清单的 skills 携带与排除声明先按字段断言。
 * 预期：清单恰携带四个 skills 目录（atb-dev / atb-refine / atb-req / references）且排除三个 -ext；
 *       每个打包文件都搜不到完整单号；扫描覆盖全部打包文件（范围不足即装配失败）。
 * 单号：BUG-20261212-009
 */
test('SC-PACK-01 打包 skills 文档全文无单号且扫描覆盖发布清单', function test_打包skills文档全文无单号且扫描覆盖发布清单() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    // 输入：发布清单与 skills/ 目录真实内容
    const manifest = JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));

    // 预期 1：清单声明 skills/ 整体携带并排除三个 -ext 目录（打包范围的事实源）
    assert.ok(manifest.files.includes('skills'), '预期 1：发布清单应整体携带 skills/ 目录');
    for (const ext of ['atb-req-ext', 'atb-refine-ext', 'atb-dev-ext']) {
      assert.ok(manifest.files.includes(`!skills/${ext}`), `预期 1：发布清单应排除项目自身技能 skills/${ext}`);
    }
    assert.deepEqual(f_packagedSkillDirs(manifest), ['atb-dev', 'atb-refine', 'atb-req', 'references'],
      '预期 1：按清单推导应恰打包四个 skills 目录');

    // 预期 2：逐文件扫描，任何打包文件都不得出现完整单号（登记时 66 处命中，修复后应清零）
    const failures = [];
    let scanned = 0;
    for (const name of f_packagedSkillDirs(manifest)) {
      const dir = path.join(REAL_ROOT, 'skills', name);
      for (const rel of f_walkSkillFiles(dir)) {
        scanned += 1;
        const hits = f_skillIdHits(fs.readFileSync(path.join(dir, rel), 'utf8'));
        if (hits.length) failures.push(`skills/${name}/${rel}：\n  ${hits.join('\n  ')}`);
      }
    }
    assert.ok(scanned >= 22, `预期 2 前置：扫描应覆盖打包清单的全部 skills 文件（登记时为 22 个），实际 ${scanned} 个`);
    assert.deepEqual(failures, [], `预期 2：打包 skills 文档不应出现完整单号，命中 ${failures.length} 个文件：\n${failures.join('\n')}`);
  } finally { fs.t_unmock(); }
});

/** 场景：页面全局写入检查的依赖接入——atb-eslint-plugin 为含
 * atb/no-unregistered-browser-global-export 的精确正式版本，依赖写法登记同步。
 * 输入：【文件】仓库 package.json（devDependencies 与顶部「依赖写法登记」键）。
 * 预期：devDependencies.atb-eslint-plugin 为 1.4.0；「依赖写法登记」行
 *       devDependencies.atb-eslint-plugin=1.4.0 与真实依赖逐字一致。
 * 单号：REQ-20261217-001（SPEC-01） */
test('REQ-20261217-001 依赖接入含页面全局写入检查的 atb-eslint-plugin 版本', function test_依赖接入含页面全局写入检查的插件版本() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
    assert.equal(manifest.devDependencies['atb-eslint-plugin'], '1.4.0', 'atb-eslint-plugin 应为含页面全局写入检查规则的精确正式版本 1.4.0（REQ-20261226-006 升级时随登记表同步修订本例）');
    assert.equal(typeof manifest['//'] === 'string' && manifest['//'].includes('devDependencies.atb-eslint-plugin=1.4.0'), true,
      'package.json 依赖写法登记应与真实依赖版本逐字同步');
  } finally { fs.t_unmock(); }
});

/**
 * 场景：本仓清单显式声明 ATB 项目语言为 js（全仓 .mjs 源码与用例，typescript 仅作类型工具依赖）。
 * 输入：【文件】仓库 package.json 的 atb 字段。
 * 预期：atb 是对象且 atb.language 为 "js"。
 * 预期 2：typescript 依赖仍在清单里（声明语言不等于删依赖，类型检查照常可用）。
 * 预期 3：声明值不是大小写变体（只接受小写 js / ts，SPEC-04）。
 * 单号：REQ-20261218-014（SPEC-11）
 */
test('本仓清单显式声明 ATB 项目语言为 js', function test_本仓清单显式声明_ATB_项目语言为_js() {
  fs.t_mock({ exclude: [REAL_ROOT] });
  try {
    const manifest = JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8'));
    // 预期 1：atb.language 应为 js
    assert.equal(manifest.atb?.language, 'js', '本仓用 .mjs 写源码与用例，清单应写 "atb": { "language": "js" }');
    // 预期 2：typescript 依赖保留
    const deps = { ...(manifest.dependencies || {}), ...(manifest.devDependencies || {}) };
    assert.equal(Object.hasOwn(deps, 'typescript'), true, '声明语言不应删掉 typescript 依赖');
    // 预期 3：atb 字段是对象（字符串等形态属非法声明，会回落自动检测）
    assert.equal(typeof manifest.atb, 'object', 'atb 字段应为对象');
  } finally { fs.t_unmock(); }
});

// REQ-20261226-006 升级依赖 litenvi-node 与 atb-eslint-plugin 到 1.4.0 的清单守护：断言两条
// 生态依赖的清单声明、「//」登记键两行与锁文件条目都是精确 1.4.0 且无本地链接残留。升级合入前
// （清单为 1.3.0）以下 SC-01～SC-03 按断言红灯，升级合入后转绿；用例并入本约定守护文件
//（config 分区守护名口径，参照 REQ-20261217-001 先例不另建文件）。
const TARGET_VERSION = '1.4.0'; // REQ-20261226-006 的目标精确版本

/** 场景：清单两条生态依赖升级到 1.4.0 精确写法（REQ-20261226-006 SPEC-01）。
 * 输入：【文件】仓库 package.json 的 dependencies 与 devDependencies 分组。
 * 预期：dependencies.litenvi-node 与 devDependencies.atb-eslint-plugin 都精确等于 1.4.0——
 *       纯 x.y.z，不带 ^、~、latest，不是 file:/link: 本地写法。
 * 单号：REQ-20261226-006
 */
test('SC-01 清单两条生态依赖升级到 1.4.0 精确写法', function testManifestEcosystemDepsUpgradeToExact140() {
  // 输入：读取仓库真实 package.json 的两条生态依赖声明
  const manifest = f_readManifest();
  const litenvi = manifest.dependencies?.['litenvi-node'];
  const plugin = manifest.devDependencies?.['atb-eslint-plugin'];
  // 预期 1：litenvi-node 精确等于 1.4.0
  assert.equal(litenvi, TARGET_VERSION, `dependencies.litenvi-node 应精确升级到 ${TARGET_VERSION}（实际 ${litenvi}；写法须是纯 x.y.z，不带 ^、~、latest，不是 file:/link: 本地写法）`);
  // 预期 2：atb-eslint-plugin 精确等于 1.4.0
  assert.equal(plugin, TARGET_VERSION, `devDependencies.atb-eslint-plugin 应精确升级到 ${TARGET_VERSION}（实际 ${plugin}；按「//」登记键升级第 2 步用 npm install <包名>@1.4.0 --save-exact 重装，不要只手改清单）`);
});

/** 场景：登记键「当前写法登记」两行同步为 1.4.0 且与真实依赖分组逐字相同（REQ-20261226-006 SPEC-02）。
 * 输入：【文件】仓库 package.json 顶层「//」登记键与依赖分组。
 * 预期：登记键仍是合法 JSON 里的字符串，且恰含 devDependencies.atb-eslint-plugin=1.4.0 与
 *       dependencies.litenvi-node=1.4.0 两行；真实分组声明与登记行逐字一致（1.4.0）。
 * 单号：REQ-20261226-006
 */
test('SC-02 登记键当前写法登记两行同步为 1.4.0', function testRegistryKeyNotesUpgradeTo140() {
  // 输入：读取仓库真实清单与「//」登记键
  const manifest = f_readManifest();
  const note = manifest['//'];
  // 预期 1：登记键是字符串（JSON 合法性由解析成功保证）
  assert.equal(typeof note, 'string', 'package.json 顶层应有 npm 会忽略的「//」登记键，值是字符串（JSON 写坏会让 npm install 与 lint 直接报解析错误）');
  // 预期 2：登记键含两行 1.4.0 写法登记（逐字核对）
  assert.ok(note.includes(`devDependencies.atb-eslint-plugin=${TARGET_VERSION}`), `登记键「当前写法登记」应含 devDependencies.atb-eslint-plugin=${TARGET_VERSION}（REQ-20261226-006 SPEC-02）`);
  assert.ok(note.includes(`dependencies.litenvi-node=${TARGET_VERSION}`), `登记键「当前写法登记」应含 dependencies.litenvi-node=${TARGET_VERSION}（REQ-20261226-006 SPEC-02）`);
  // 预期 3：登记行与真实依赖分组逐字相同（不得只改登记不改清单，或反之）
  assert.equal(manifest.devDependencies?.['atb-eslint-plugin'], TARGET_VERSION, `真实依赖 devDependencies.atb-eslint-plugin 应与登记行逐字相同为 ${TARGET_VERSION}（登记与真实不一致时「清单登记与真实依赖字段保持一致」守护也会报红）`);
  assert.equal(manifest.dependencies?.['litenvi-node'], TARGET_VERSION, `真实依赖 dependencies.litenvi-node 应与登记行逐字相同为 ${TARGET_VERSION}（登记与真实不一致时既有守护也会报红）`);
});

/** 场景：锁文件与 1.4.0 清单一致且无本地链接残留（REQ-20261226-006 SPEC-03）。
 * 输入：【文件】仓库 package-lock.json 与 package.json。
 * 预期：packages[""] 的两条生态依赖声明与清单一致（1.4.0）；顶层 node_modules 两个生态包条目
 *       版本为 1.4.0；packages 里没有以 ../ 开头的键、没有 link: true 的条目；插件自带的嵌套
 *       litenvi-node（其自身私有依赖 1.2.0）不算残留。
 * 单号：REQ-20261226-006
 */
test('SC-03 锁文件生态依赖条目升级到 1.4.0 且无本地链接残留', function testLockfileEcosystemEntriesUpgradeTo140() {
  // 输入：读取仓库真实 package-lock.json 与 package.json
  const lock = f_readLockfile();
  const packages = lock.packages || {};
  const manifest = f_readManifest();
  // 预期 1：清单两条声明都是 1.4.0（锁文件核对以此为基准）
  assert.equal(manifest.dependencies?.['litenvi-node'], TARGET_VERSION, `清单 dependencies.litenvi-node 应为 ${TARGET_VERSION}（锁文件核对以此为基准）`);
  assert.equal(manifest.devDependencies?.['atb-eslint-plugin'], TARGET_VERSION, `清单 devDependencies.atb-eslint-plugin 应为 ${TARGET_VERSION}（锁文件核对以此为基准）`);
  // 预期 2：锁根声明的两条生态依赖与清单逐字一致，且都是 1.4.0
  assert.equal(packages['']?.dependencies?.['litenvi-node'], manifest.dependencies?.['litenvi-node'], `锁文件根声明 dependencies.litenvi-node 应与 package.json 逐字一致（实际锁 ${packages['']?.dependencies?.['litenvi-node']} / 清单 ${manifest.dependencies?.['litenvi-node']}）`);
  assert.equal(packages['']?.devDependencies?.['atb-eslint-plugin'], manifest.devDependencies?.['atb-eslint-plugin'], `锁文件根声明 devDependencies.atb-eslint-plugin 应与 package.json 逐字一致（实际锁 ${packages['']?.devDependencies?.['atb-eslint-plugin']} / 清单 ${manifest.devDependencies?.['atb-eslint-plugin']}）`);
  assert.equal(packages['']?.dependencies?.['litenvi-node'], TARGET_VERSION, `锁文件根声明 dependencies.litenvi-node 应升级为 ${TARGET_VERSION}`);
  assert.equal(packages['']?.devDependencies?.['atb-eslint-plugin'], TARGET_VERSION, `锁文件根声明 devDependencies.atb-eslint-plugin 应升级为 ${TARGET_VERSION}`);
  // 预期 3：顶层两个生态包是 1.4.0 的 npm 安装条目（不是链接，resolved 指向注册表）
  for (const name of ['litenvi-node', 'atb-eslint-plugin']) {
    const entry = packages[`node_modules/${name}`];
    assert.ok(entry, `锁文件里应有 node_modules/${name} 条目`);
    assert.equal(entry.link, undefined, `node_modules/${name} 不得是 link 条目（本地链接不写进锁文件，按「//」登记键升级第 2 步重装清链接）`);
    assert.equal(entry.version, TARGET_VERSION, `node_modules/${name} 应升级为 ${TARGET_VERSION}（实际 ${entry?.version}）`);
    assert.ok(String(entry.resolved || '').startsWith('https://'), `node_modules/${name} 的 resolved 应指向注册表（实际 ${entry?.resolved}）`);
  }
  // 预期 4：锁文件无本地链接残留
  assert.deepEqual(Object.keys(packages).filter(key => key.startsWith('../')), [], '锁文件 packages 里不得有以 ../ 开头的本地目录键');
  assert.deepEqual(Object.keys(packages).filter(key => packages[key] && packages[key].link === true), [], '锁文件里不得有 link: true 的本地链接条目');
});
