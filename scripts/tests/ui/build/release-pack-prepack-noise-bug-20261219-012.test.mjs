// BUG-20261219-012 npm pack 产物校验误报：prepack 钩子往 stdout 打印时 --json 输出解析失败。
// 黑盒用例经 lite 链驱动生产前后端：直接请求发布运行接口并读运行记录观察，不开页面。
// 环境边界：npm pack 在命令边界打桩（真实 npm 的 prepack 钩子把构建日志混进 stdout——
// 噪声在前、--json 数组在末尾，与真实 vite build 输出同形状）；npm test / view 与 git 推送
// 沿用 REQ-20261215-004 用例同一套打桩；包快照文件由桩按 lite 内建 npm pack 的格式写入运行目录，
// 使产物存在性核对与发布上传可真实走通。实现前红灯：dev-pack 一律报
// 「npm pack 产物校验失败：期望 …，实际 ?@?（无文件名）」，且输出非 JSON 与名称不符不可区分。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { expect } from '@playwright/test';
import liteFs from 'litenvi-node/lite-fs.mjs';
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { i_item, i_openBoard, i_PROJECT_ROOT, i_BOARD_ROOT } from '../../lib/lite-board.mjs';
import { i_createPublishRemote, i_installPublishRemote } from '../../lib/publish-remote.mjs';

const f_VERSION = { id: 'BLD-20261008-001', name: '示例版本', status: 'draft', version: '2.0.2', items: [{ itemId: 'REQ-20261001-001', commits: ['01'.repeat(20)], title: '需求 1' }] };
const f_RUNS_ROOT = `${i_BOARD_ROOT}/runtime/builds/publish-runs`;
const f_PKG_FILE = `${i_PROJECT_ROOT}/package.json`;
const f_LOCK_FILE = `${i_PROJECT_ROOT}/package-lock.json`;
const f_DOCS = ['README.md', 'CHANGELOG.md', 'GUIDE.md', 'FEATURES.md', 'AGENTS.md', 'LICENSE.md'];

const f_manifest = (version) => `${JSON.stringify({ name: 'release-demo', version, private: true, scripts: { test: 'node --test "tests/**/*.test.mjs"', build: 'vite build', prepack: 'npm run build' } }, null, 2)}\n`;
const f_lock = (version) => `${JSON.stringify({ name: 'release-demo', version, lockfileVersion: 3, requires: true, packages: { '': { name: 'release-demo', version } } }, null, 2)}\n`;

// npm test 全部通过时的 TAP 输出
const f_TAP_PASS = [
  '> release-demo@2.0.2 test',
  '> node --test "tests/**/*.test.mjs"',
  '',
  'TAP version 13',
  ...Array.from({ length: 12 }, (_, i) => `ok ${i + 1} - 用例 ${i + 1}`),
  '1..12',
  '# tests 12',
  '# pass 12',
  '# fail 0',
].join('\n');

// 真实形状的 prepack 钩子 stdout 噪声（vite build 构建日志：噪声在前、量大、多行）
const f_PREPACK_NOISE = [
  '',
  '> release-demo@2.0.2 prepack',
  '> npm run build',
  '',
  '> release-demo@2.0.2 build',
  '> vite build',
  '',
  'vite v7.1.5 building for production...',
  ' transforming (214) src/main.tsx',
  '✓ 214 modules transformed.',
  'dist/index.html                   0.46 kB │ gzip:  0.30 kB',
  'dist/assets/index-BCoW9sfd.css   18.92 kB │ gzip:  4.21 kB',
  'dist/assets/index-D9o0pQwE.js   231.55 kB │ gzip: 72.14 kB',
  '✓ built in 3.42s',
  '',
].join('\n');

// 与被桩 pack 的包一致的 lite 内建 npm pack 快照（供产物存在性核对与发布上传真实走通）。
const f_snapshotJson = (name, version) => JSON.stringify({
  format: 'lite-npm-pack-v1',
  name,
  version,
  files: {
    'package.json': Buffer.from(JSON.stringify({ name, version }, null, 2)).toString('base64'),
    'README.md': Buffer.from(`# ${name}\n`).toString('base64'),
  },
});

// pack 桩回包构造器：噪声 + 末尾 --json 数组（真实 npm pack 混入 prepack 输出后的形状）；
// 同时把包快照按内建格式写入 --pack-destination 指定的运行目录。
function f_noisyPackReply({ name = 'release-demo', version = '2.0.2', json = true } = {}) {
  return (call) => {
    const argv = call.argv;
    const at = argv.indexOf('--pack-destination');
    const dest = at >= 0 ? argv[at + 1] : call.options?.cwd;
    const filename = `${name}-${version}.tgz`;
    liteFs.writeFileSync(`${dest}/${filename}`, f_snapshotJson(name, version));
    const summary = { id: `${name}@${version}`, name, version, filename, entryCount: 2, unpackedSize: 1024 };
    const tail = json ? `${JSON.stringify([summary], null, 2)}\n` : `${filename}\n`;
    return { status: 0, stdout: `${f_PREPACK_NOISE}${tail}`, stderr: '' };
  };
}

// 装配：六份发布文档、版本计划（2.0.2）与已合入条目种子，package.json / package-lock.json 为
// pkgVersion 并真实提交进 main（dev 指向同一提交并检出）；npm test / view / pack 按脚本回包，
// npm publish 交给环境内建实现；git 推送挂测试远端。packReply(call) 返回 pack 命令的回包。
async function f_openPublish(t, { pkgVersion = '2.0.2', packReply = null } = {}) {
  let remote = null;
  const f = await i_openBoard(t, { git: false, seed(fs) {
    for (const name of f_DOCS) fs.writeFileSync(`${i_PROJECT_ROOT}/${name}`, `# ${name}\n`);
    fs.mkdirSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}`, { recursive: true });
    fs.writeFileSync(`${i_BOARD_ROOT}/runtime/builds/versions/${f_VERSION.id}/version.json`, JSON.stringify(f_VERSION));
    fs.mkdirSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001`, { recursive: true });
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/data/requirements/REQ-20261001-001/README.md`, '# REQ-20261001-001 需求 1\n\n## 描述\n\n示例需求。\n');
    fs.writeFileSync(`${i_PROJECT_ROOT}/agent-team-board/runtime/status/REQ-20261001-001.json`, JSON.stringify(i_item(1, { status: 'in-progress', agentCompletedAt: '2026-10-01T09:00:00.000Z' })));
  }, async setup(env) {
    remote = i_createPublishRemote();
    t.after(i_installPublishRemote(remote));
    const npm = mgr.command('npm');
    t.after(() => npm.t_onRun(null));
    npm.t_onRun(async (call) => {
      const [action, name] = call.argv;
      if (action === 'install' || action === 'ci') return { status: 0, stdout: 'added 120 packages in 3s\n', stderr: '' };
      if (action === 'view') {
        const target = String(call.argv[1] || '');
        if (target.includes(`@${pkgVersion}`)) return { status: 1, stdout: '', stderr: 'npm error code E404' };
        return { status: 0, stdout: '1.0.0\n1.2.2\n', stderr: '' };
      }
      if (action === 'test' || (action === 'run' && name === 'test')) return { status: 0, stdout: f_TAP_PASS, stderr: '' };
      if (action === 'pack' && packReply) return packReply(call);
      return undefined;
    });
    env.fs.writeTextFile(f_PKG_FILE, f_manifest(pkgVersion));
    env.fs.writeTextFile(f_LOCK_FILE, f_lock(pkgVersion));
    assert.equal(env.git.i_run(['init', '-b', 'main']).status, 0, '夹具应初始化实际 main 分支');
    assert.equal(env.git.i_run(['add', '--', ...f_DOCS, 'package.json', 'package-lock.json']).status, 0, '夹具文件应实际暂存');
    assert.equal(env.git.i_run(['commit', '-m', 'feat: 发布条目 REQ-20261001-001']).status, 0, '夹具应实际提交');
    const hash = env.git.i_run(['rev-parse', 'HEAD']).stdout.trim();
    assert.equal(env.git.i_run(['branch', 'dev', hash]).status, 0, 'dev 应指向实际发布提交');
    assert.equal(env.git.i_run(['switch', 'dev']).status, 0, '夹具应在 dev 分支');
  } });
  f.remote = remote;
  return f;
}

// 读取发布运行记录（run.json 落盘事实；缺失返回 null）。
function f_readRun(runId) {
  try {
    return JSON.parse(liteFs.readFileSync(`${f_RUNS_ROOT}/${runId}/run.json`, 'utf8'));
  } catch (error) {
    assert.equal(error?.code, 'ENOENT', `读取运行记录失败：${error?.message}`);
    return null;
  }
}

// 等待运行收尾（succeeded / failed / canceled 任一终态）。
async function f_waitRunFinished(runId) {
  await expect.poll(() => {
    const run = f_readRun(runId);
    return run ? run.status : 'missing';
  }, { timeout: 60_000, message: '发布运行应收尾（进入 succeeded / failed / canceled）' }).toMatch(/^(succeeded|failed|canceled)$/);
  return f_readRun(runId);
}

// 创建发布运行草稿并直接启动。
async function f_startPublish(f) {
  const created = await f.environment.http.request('POST', '/api/build-publish/from-build', { bldId: f_VERSION.id, version: f_VERSION.version });
  assert.equal(created.status, 200, `应能从版本计划创建发布运行，实得：${created.status} ${JSON.stringify(created.json)}`);
  const runId = created.json?.run?.id;
  assert.ok(runId, `应返回发布运行编号，实得：${JSON.stringify(created.json)}`);
  const started = await f.environment.http.request('POST', `/api/build-publish/run/${encodeURIComponent(runId)}/start`, {});
  assert.equal(started.status, 200, `点发布应直接启动动作清单，实得：${started.status} ${JSON.stringify(started.json)}`);
  return runId;
}

// 发布运行目录里的安装包文件名清单。
function f_tarballs(runId) {
  return liteFs.readdirSync(`${f_RUNS_ROOT}/${runId}`).filter((name) => name.endsWith('.tgz'));
}

/** 场景：prepack 钩子往 stdout 打印构建日志时，npm pack --json 产物校验仍通过（EXPECT-01）。
 * 输入：【文件】dev / main 的 package.json / package-lock.json 都是 2.0.2，prepack 脚本为
 * npm run build；【命令】npm pack 在命令边界打桩——stdout 为「vite build 构建日志噪声 +
 * 末尾 --json 数组」的真实形状，包快照文件照常写入运行目录。【操作】创建发布运行并直接启动，
 * 等运行收尾。
 * 预期 1：发布成功；dev-pack 与 main-pack 两步都为已完成，步骤说明含产物文件名。
 * 预期 2：只有 main 打包产物保留（dev 打包成功后删除）。
 * 单号：BUG-20261219-012
 */
test('SC-01 prepack 输出混入 stdout 时打包校验仍通过', async function testPackVerifyToleratesPrepackNoise(t) {
  const f = await f_openPublish(t, { packReply: f_noisyPackReply() });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(runId);
  // 预期 1：噪声不应让产物校验误报，两步打包都应完成
  assert.equal(run?.status, 'succeeded', `prepack 噪声混入 stdout 时发布应成功，实得：${run?.status} ${JSON.stringify(run?.error)}`);
  const devPack = (run?.steps || []).find((s) => s.key === 'dev-pack');
  assert.equal(devPack?.status, 'done', `dev 打包步应为已完成，实得：${JSON.stringify(devPack)}`);
  assert.ok(String(devPack?.detail || '').includes('release-demo-2.0.2.tgz'), `dev 打包步说明应含产物文件名，实得：${devPack?.detail}`);
  const mainPack = (run?.steps || []).find((s) => s.key === 'main-pack');
  assert.equal(mainPack?.status, 'done', `main 打包步应为已完成，实得：${JSON.stringify(mainPack)}`);
  // 预期 2：只有 main 打包产物保留
  assert.deepEqual(f_tarballs(runId), ['release-demo-2.0.2.tgz'], `应只保留 main 打包产物，实得：${JSON.stringify(f_tarballs(runId))}`);
});

/** 场景：npm pack 的 stdout 完全解析不出 JSON 时，失败原因要能区分「输出非 JSON」并保留输出片段（EXPECT-02）。
 * 输入：【命令】npm pack 打桩——退出码 0，stdout 只有 prepack 构建日志、没有任何 JSON 数组
 * （模拟钩子吞掉 / 打乱 pack 自身 JSON 输出的极端形态）。【操作】创建发布运行并直接启动，等运行收尾。
 * 预期 1：运行失败收尾，失败停在 dev-pack 步，之后的步骤保持未执行。
 * 预期 2：失败原因点明「输出不是 / 解析不到 JSON」并保留 stdout 片段供排查，而不是报成
 * 「实际 ?@?（无文件名）」这类与「名称/版本不符」无法区分的产物校验误报。
 * 单号：BUG-20261219-012
 */
test('SC-02 输出非 JSON 时失败原因可区分并保留输出片段', async function testPackErrorDistinguishesNonJsonOutput(t) {
  const f = await f_openPublish(t, { packReply: f_noisyPackReply({ json: false }) });
  const runId = await f_startPublish(f);
  const run = await f_waitRunFinished(runId);
  // 预期 1：失败停在 dev-pack，后续步骤不执行
  assert.equal(run?.status, 'failed', `stdout 解析不到 JSON 时发布应失败收尾，实得：${run?.status}`);
  const statuses = Object.fromEntries((run?.steps || []).map((s) => [s.key, s.status]));
  assert.equal(statuses['dev-pack'], 'failed', `dev 打包步应失败，实得：${statuses['dev-pack']}`);
  const afterKeys = ['merge', 'main-test', 'main-pack', 'tag', 'push', 'released', 'publish'];
  assert.deepEqual(afterKeys.map((key) => statuses[key]), Array(afterKeys.length).fill('pending'),
    `dev 打包失败后其余步骤应保持未执行，实得：${JSON.stringify(statuses)}`);
  // 预期 2：失败原因区分「输出非 JSON」并保留 stdout 片段
  const message = String(run?.error?.message || '');
  assert.ok(/输出非 JSON|解析不到 JSON|不是 JSON/.test(message),
    `失败原因应点明输出不是 JSON，实得：${message}`);
  assert.ok(message.includes('vite') || message.includes('built in'),
    `失败原因应保留 stdout 片段（构建日志字样）供排查，实得：${message}`);
  assert.ok(!message.includes('?@?'), `不应再报成身份不明的 ?@? 误报，实得：${message}`);
});
