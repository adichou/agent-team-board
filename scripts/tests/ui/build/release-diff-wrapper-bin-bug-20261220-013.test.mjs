// BUG-20261220-013 清单对比默认规则识别 Shell 包装器转发目标：黑盒用例经 lite 链驱动生产前后端，
// 直接请求生产 HTTP 接口观察「公开接口变更」分组。实现前红灯：默认规则只收集 package.json 的
// bin / main / exports 直接指向的文件，不读 bin 文件内容，包装器（本仓 bin/atb 形态）的转发目标
// scripts/atb.mjs 只能靠手动补充。覆盖：转发目标默认进公开接口（EXPECT-01）、只认 exec node 的
// 转发目标不误伤（EXPECT-02）、解析不了转发目标时保持现状并页面提示（EXPECT-02）。
// 入口分区：ui（经 i_openBoard 启动 atb serve 并导航首页，再以 HTTP 请求打生产接口）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { i_boardData, i_openBoard, i_PROJECT_ROOT } from '../../lib/lite-board.mjs';

const f_VERSION = '2.0.2';

// 真实形状的 Shell 包装器（与本仓 bin/atb 同构）：符号链接解析等噪声在前，转发目标 exec node 在末尾。
const f_WRAPPER_ATB = [
  '#!/bin/sh',
  '# atb —— 演示项目终端命令包装器：定位包根后转交 scripts/atb.mjs 执行，参数原样透传。',
  '# 支持经符号链接调用，链接逐层解析；以下解析噪声在前，真正的转发目标在脚本末尾。',
  '',
  'script=$0',
  '',
  'case $script in',
  '  /*) ;;',
  '  *) script=$(pwd)/$script ;;',
  'esac',
  '',
  'while [ -L "$script" ]; do',
  '  link=$(readlink "$script") || break',
  '  case $link in',
  '    /*) script=$link ;;',
  '    *) script=$(dirname "$script")/$link ;;',
  '  esac',
  'done',
  '',
  'root=$(CDPATH= cd "$(dirname "$script")/.." && pwd -P) || exit 1',
  '',
  'if command -v node >/dev/null 2>&1; then',
  '  exec node "$root/scripts/atb.mjs" --via-wrapper "$@"',
  'fi',
  '',
  'echo "✗ atb：未找到 node" >&2',
  'exit 1',
].join('\n');

// 边界形态的包装器：除末尾 exec 外，前面还有一个普通 node 调用（自检脚本）——不是转发目标。
const f_WRAPPER_ATB_WITH_DOCTOR = [
  '#!/bin/sh',
  '# atb 包装器（带自检）：启动前先跑一次 doctor 自检（普通调用），再 exec 转发主入口。',
  '',
  'script=$0',
  'case $script in',
  '  /*) ;;',
  '  *) script=$(pwd)/$script ;;',
  'esac',
  'root=$(CDPATH= cd "$(dirname "$script")/.." && pwd -P) || exit 1',
  '',
  'if command -v node >/dev/null 2>&1; then',
  '  node "$root/scripts/doctor.mjs" --selfcheck >/dev/null 2>&1',
  '  exec node "$root/scripts/atb.mjs" --via-wrapper "$@"',
  'fi',
  'exit 1',
].join('\n');

// 解析不了转发目标的包装器：目标路径含运行时才确定的变量段（$entry），静态读不出包内路径。
const f_WRAPPER_LEGACY_UNRESOLVABLE = [
  '#!/bin/sh',
  '# legacy 包装器：入口文件由环境变量决定，转发目标无法静态解析。',
  'entry=${ATB_ENTRY:-legacy.mjs}',
  '',
  'script=$0',
  'case $script in',
  '  /*) ;;',
  '  *) script=$(pwd)/$script ;;',
  'esac',
  'root=$(CDPATH= cd "$(dirname "$script")/.." && pwd -P) || exit 1',
  '',
  'exec node "$root/scripts/$entry" --via-wrapper "$@"',
].join('\n');

async function f_createVersion(f, version) {
  const res = await f.environment.http.request('POST', '/api/build/version', { version });
  assert.equal(res.status, 200, `只填版本号应能创建版本计划，实得：${res.status} ${JSON.stringify(res.json)}`);
  return res;
}

async function f_versionId(f, version) {
  const res = await f.environment.http.request('GET', '/api/build/state');
  assert.equal(res.status, 200, `版本清单接口应可用，实得：${res.status}`);
  const found = (res.json.versions || []).find((v) => v.version === version);
  assert.ok(found, `应存在版本号为 ${version} 的版本计划，实得：${JSON.stringify((res.json.versions || []).map((v) => v.version))}`);
  return found.id;
}

async function f_releaseDiff(f, id) {
  const res = await f.environment.http.request('GET', `/api/build/release-diff?id=${encodeURIComponent(id)}`);
  assert.equal(res.status, 200, `清单对比接口应可用，实得：${res.status} ${JSON.stringify(res.json)}`);
  return res.json;
}

const f_pathsOf = (rows) => (rows || []).map((row) => `${row.status || ''} ${row.path || ''}`);
// extra 断言过滤看板自身数据目录：创建版本计划会自动创建「发布检查需求」，其条目文档随系统提交
// 进入 dev，这些路径默认未归类、如实出现在 extra 候选里，与本单无关，断言前过滤。
const f_extraOf = (data) => (data.extra || []).map((x) => x.path).filter((p) => !p.startsWith('agent-team-board/'));

/** 场景：bin 指向 Shell 包装器时，转发目标有变更应默认进「公开接口变更」（EXPECT-01，经清单对比接口验证）。
 * 输入：【数据】package.json 声明 bin（atb → bin/atb），bin/atb 是真实形状的 Shell 包装器
 * （符号链接解析噪声在前、末尾 exec node "$root/scripts/atb.mjs"），scripts/atb.mjs 已入库；
 * dev 相对 main：只改 scripts/atb.mjs；【操作】创建版本计划并请求清单对比。
 * 预期 1：公开接口变更为 M scripts/atb.mjs（默认识别），且它不在未归类候选 extra 里。
 * 预期 2：补充清单 manual 不含 scripts/atb.mjs（无「补充」标记）；识别到 JS 技术栈。
 * 单号：BUG-20261220-013
 */
test('SC-01 包装器转发目标默认进公开接口', async function testWrapperTargetListedByDefault(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'wrapper-demo', version: '1.0.0', bin: { atb: 'bin/atb' } }, null, 2)}\n`);
      fs.mkdirSync(`${i_PROJECT_ROOT}/bin`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/bin/atb`, f_WRAPPER_ATB);
      fs.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/atb.mjs`, 'export const version = 1;\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
    },
    async setup(env) {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/scripts/atb.mjs`, 'export const version = 2;\n');
      assert.equal(env.git.i_run(['add', '--', 'scripts/atb.mjs']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 BUG-20261220-013']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  // 预期 1：转发目标 scripts/atb.mjs 默认进公开接口变更，不再留在未归类候选
  assert.deepEqual(f_pathsOf(data.groups.api), ['M scripts/atb.mjs'],
    `包装器转发目标应默认进公开接口变更，实得：groups=${JSON.stringify(data.groups)} extra=${JSON.stringify(f_extraOf(data))}`);
  assert.ok(!f_extraOf(data).includes('scripts/atb.mjs'), `转发目标不得留在未归类候选，实得：${JSON.stringify(data.extra)}`);
  // 预期 2：默认识别无需手动补充，补充清单不含该行（页面上无「补充」标记）
  assert.equal((data.manual || []).some((x) => x.path === 'scripts/atb.mjs'), false,
    `转发目标不应出现在补充清单（无「补充」标记），实得：${JSON.stringify(data.manual)}`);
  assert.equal(data.stack?.js, true, '应识别到 JS 技术栈');
});

/** 场景：包装器里除 exec 外还有普通 node 调用时，只认 exec 转发目标、不误伤其他脚本（EXPECT-02 建议口径）。
 * 输入：【数据】bin/atb 内先有普通调用 node "$root/scripts/doctor.mjs"（无 exec，自检脚本），
 * 末尾才是 exec node "$root/scripts/atb.mjs"；两个目标脚本都已入库；dev 相对 main：同时改两个脚本；
 * 【操作】创建版本计划并请求清单对比。
 * 预期 1：公开接口变更加上 M scripts/atb.mjs。
 * 预期 2：scripts/doctor.mjs 不进公开接口变更（非 exec 调用不是转发目标），留在未归类候选。
 * 单号：BUG-20261220-013
 */
test('SC-02 只认 exec node 的转发目标', async function testOnlyExecNodeTargetTaken(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'wrapper-demo', version: '1.0.0', bin: { atb: 'bin/atb' } }, null, 2)}\n`);
      fs.mkdirSync(`${i_PROJECT_ROOT}/bin`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/bin/atb`, f_WRAPPER_ATB_WITH_DOCTOR);
      fs.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/atb.mjs`, 'export const version = 1;\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/doctor.mjs`, 'export const doctor = 1;\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
    },
    async setup(env) {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/scripts/atb.mjs`, 'export const version = 2;\n');
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/scripts/doctor.mjs`, 'export const doctor = 2;\n');
      assert.equal(env.git.i_run(['add', '--', 'scripts']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 BUG-20261220-013']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  // 预期 1：exec 转发目标进公开接口变更
  assert.ok(f_pathsOf(data.groups.api).includes('M scripts/atb.mjs'),
    `exec 转发目标应进公开接口变更，实得：${JSON.stringify(data.groups.api)}`);
  // 预期 2：普通 node 调用的目标不误伤，留在未归类候选
  assert.ok(!f_pathsOf(data.groups.api).includes('M scripts/doctor.mjs'),
    `非 exec 调用的目标不得进公开接口变更，实得：${JSON.stringify(data.groups.api)}`);
  assert.ok(f_extraOf(data).includes('scripts/doctor.mjs'),
    `非 exec 调用的目标应留在未归类候选，实得：${JSON.stringify(data.extra)}`);
});

/** 场景：转发目标解析不了时保持现状（只列 bin 指向的文件本身）并在页面如实提示（EXPECT-02）。
 * 输入：【数据】bin/atb 的转发目标含无法按包根静态解析的变量段（exec node "$root/scripts/$entry"）；
 * dev 相对 main：改 bin/atb（更新注释行）与 scripts/app.mjs；【操作】创建版本计划并请求清单对比。
 * 预期 1：公开接口变更只有 M bin/atb；scripts/app.mjs 留在未归类候选（不得被误判为公开接口）。
 * 预期 2：stack.notices 至少一条且提到 bin/atb（页面可见提示、能定位到具体文件，不静默）。
 * 单号：BUG-20261220-013
 */
test('SC-03 解析不了转发目标时保持现状并提示', async function testUnresolvableTargetKeepsStatusQuoAndNotices(t) {
  const f = await i_openBoard(t, i_boardData({
    seed(fs) {
      fs.writeFileSync(`${i_PROJECT_ROOT}/package.json`, `${JSON.stringify({ name: 'wrapper-demo', version: '1.0.0', bin: { atb: 'bin/atb' } }, null, 2)}\n`);
      fs.mkdirSync(`${i_PROJECT_ROOT}/bin`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/bin/atb`, f_WRAPPER_LEGACY_UNRESOLVABLE);
      fs.mkdirSync(`${i_PROJECT_ROOT}/scripts`, { recursive: true });
      fs.writeFileSync(`${i_PROJECT_ROOT}/scripts/app.mjs`, 'export const app = 1;\n');
      fs.writeFileSync(`${i_PROJECT_ROOT}/README.md`, '# demo\n\n基线说明\n');
    },
    async setup(env) {
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/bin/atb`, `${f_WRAPPER_LEGACY_UNRESOLVABLE}\n# v2：注释更新\n`);
      env.fs.writeTextFile(`${i_PROJECT_ROOT}/scripts/app.mjs`, 'export const app = 2;\n');
      assert.equal(env.git.i_run(['add', '--', 'bin/atb', 'scripts/app.mjs']).status, 0, '夹具变更应实际暂存');
      assert.equal(env.git.i_run(['commit', '-m', 'feat: dev 发布变更 BUG-20261220-013']).status, 0, '夹具应实际提交到 dev');
    },
  }));
  await f_createVersion(f, f_VERSION);
  const id = await f_versionId(f, f_VERSION);
  const data = await f_releaseDiff(f, id);
  // 预期 1：现状保持——公开接口只列 bin 指向的文件本身，解析不了不猜测添加
  assert.deepEqual(f_pathsOf(data.groups.api), ['M bin/atb'],
    `解析不了转发目标时公开接口变更应只列 bin/atb，实得：${JSON.stringify(data.groups.api)}`);
  assert.ok(f_extraOf(data).includes('scripts/app.mjs'),
    `未被识别为公开接口的脚本应留在未归类候选，实得：${JSON.stringify(data.extra)}`);
  // 预期 2：页面提示不静默，提示里能定位到具体包装器文件
  const notices = (data.stack && data.stack.notices) || [];
  assert.ok(notices.some((n) => String(n).includes('bin/atb')),
    `转发目标解析不了时应有提到 bin/atb 的可见提示，实得：${JSON.stringify(notices)}`);
});
