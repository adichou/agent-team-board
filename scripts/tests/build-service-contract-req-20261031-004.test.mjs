// REQ-20261031-004：构建模块服务契约测试（页面孪生见 blackbox/build/）。
// 定位：发布页 /api/build* 的服务级契约——非法参数注入 / 参数归一矩阵 / 种子锁定态下的
// 状态机拒绝——页面控件无法表达（blackbox 守卫「统一由正式页面触发业务动作」禁止直调），
// 故与 batch-cli 同口径留在顶层：lite 链进程内服务（无浏览器），经 loopback socket 直读。
// 断言口径：服务返回给页面的契约——状态码、JSON 字段、落盘账本；同一业务能力的页面交互
// 由 build-workflows / build-edit / build-log 各 SC 独立承接。
// 环境边界：litenvi-node（lite 链）进程内 serveCmd + 内存卷 + 脚本化 git，无浏览器承载。
import assert from 'node:assert/strict';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { after } from 'node:test';
import liteHttp from 'litenvi-node/lite-http.mjs';
import liteServer from 'litenvi-node/lite-server.mjs';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import liteFs from 'litenvi-node/lite-fs.mjs';
import { liteProcess } from 'litenvi-node/lite-process.mjs';
import 'litenvi-node/lite-cmd-git.mjs'; // git 命令集显式导入加载（lite-board 同口径）
import mgr from 'litenvi-node/lite-cmd-mgr.mjs';
import { test } from 'node:test';
import { installGitScript } from './lib/lite-git-script.mjs';

const PROJECT_ROOT = '/mock/project';
const BOARD_ROOT = path.join(PROJECT_ROOT, 'agent-team-board');
const REAL_ROOT = path.resolve(fileURLToPath(new URL('../../', import.meta.url)));
const versionsDir = `${BOARD_ROOT}/runtime/builds/versions`;
const versionFileOf = (id) => `${versionsDir}/${id}/version.json`;
const NOW = '2026-10-01T08:00:00.000Z';

let PORT = 0;
let booted = false;

async function reservePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.on('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

const excludeRoots = () => [REAL_ROOT, path.dirname(fileURLToPath(import.meta.resolve('litenvi-node/lite-process.mjs')))];

async function ensureService() {
  if (booted) return;
  process.env.ATB_PORT = String(await reservePort());
  liteHttp.mock();
  liteServer.mock();
  liteChildProcess.mock();
  liteFs.mock({ exclude: excludeRoots() });
  liteFs.mkdirSync('/tmp', { recursive: true });
  liteProcess.mock({ cwd: PROJECT_ROOT });
  liteFs.mkdirSync(path.join(PROJECT_ROOT, 'agent-team-board', 'data'), { recursive: true });
  installGitScript({ mgr, liteFs, projectRoot: PROJECT_ROOT });
  const atb = await import('../atb.mjs');
  await atb.serveCmd([]);
  PORT = liteServer.port();
  booted = true;
}

after(async () => { liteServer.unmock(); });

// 逐例卷复位 + 骨架 + git 脚本重装（与 blackbox/lite-board resetVolume 同构，去浏览器面）
function resetWorld(items = []) {
  installGitScript({ mgr, liteFs, projectRoot: PROJECT_ROOT });
  liteChildProcess.reset();
  liteFs.unmock();
  liteFs.mock({ exclude: excludeRoots() });
  liteFs.mkdirSync('/tmp', { recursive: true });
  liteFs.mkdirSync(PROJECT_ROOT, { recursive: true });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status']) {
    liteFs.mkdirSync(path.join(BOARD_ROOT, dir), { recursive: true });
  }
  liteFs.writeFileSync(path.join(BOARD_ROOT, 'runtime/config.json'),
    JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
  for (const it of items) {
    const directory = `${BOARD_ROOT}/data/requirements/${it.id}`;
    liteFs.mkdirSync(directory, { recursive: true });
    liteFs.writeFileSync(`${directory}/README.md`, `# ${it.id} ${it.title}\n`);
    liteFs.writeFileSync(`${BOARD_ROOT}/runtime/status/${it.id}.json`, JSON.stringify(it));
  }
}

// 用例面：fs 适配 + git 执行面 + loopback JSON 请求
function fixture() {
  return {
    fs: {
      writeTextFile: (p, text) => { liteFs.mkdirSync(path.dirname(p), { recursive: true }); liteFs.writeFileSync(p, text); },
      readTextFile: (p) => liteFs.readFileSync(p, 'utf8'),
      exists: (p) => { try { liteFs.statSync(p); return true; } catch { return false; } },
    },
    git: { run: (argv) => liteChildProcess.spawnSync('git', [...argv], { cwd: PROJECT_ROOT, encoding: 'utf8' }) },
    request: (method, pathname, body) => new Promise((resolve, reject) => {
      const req = liteHttp.request({
        hostname: '127.0.0.1', port: PORT, path: pathname, method,
        ...(body !== undefined ? { headers: { 'content-type': 'application/json' } } : {}),
      }, (res) => {
        let text = '';
        res.on('data', (c) => { text += c; });
        res.on('end', () => {
          let json = null;
          try { json = JSON.parse(text); } catch { /* 非 JSON 回包保留原文 */ }
          resolve({ status: res.statusCode, json, ...(json === null ? { text } : {}) });
        });
      });
      req.on('error', reject);
      if (body !== undefined) req.write(typeof body === 'string' ? body : JSON.stringify(body));
      req.end();
    }),
  };
}

// 种子条目（done 状态供版本创建资格）
const item = (n) => ({
  id: `REQ-20261001-${String(n).padStart(3, '0')}`, type: 'requirement', title: `需求 ${n}`,
  status: 'done', description: `需求 ${n} 的描述。`, parent: null, owner: null, createdAt: NOW, updatedAt: NOW,
  agentCompletedAt: null, lastReport: null, history: [], docs: {},
});

// 经真实 dev 提交取一个 40 位提交号（lite-git 合成 hash 与服务端同源）
async function realCommitHash(f) {
  f.fs.writeTextFile(`${PROJECT_ROOT}/seed.txt`, 'seed\n');
  await f.git.run(['add', '.']);
  await f.git.run(['commit', '-m', 'chore: 种子提交']);
  return String(f.git.run(['rev-parse', 'HEAD']).stdout || '').trim();
}

// 就地改写版本文件状态字段（种子 merging / released 等锁定态）
function patchVersionFile(f, id, patch) {
  const file = versionFileOf(id);
  const v = JSON.parse(f.fs.readTextFile(file));
  f.fs.writeTextFile(file, JSON.stringify({ ...v, ...patch }));
}

const P = `?project=${encodeURIComponent(PROJECT_ROOT)}`;

test('SC-BUILD-API-01 分支日志 ref 注入与参数归一', async () => {
  await ensureService();
  const a = item(1);
  resetWorld([a]);
  const f = fixture();
  // 输入：dev 分支落三个提交（新→旧：bulk 3 / bulk 2 / bulk 1）
  for (let i = 1; i <= 3; i++) {
    f.fs.writeTextFile(`${PROJECT_ROOT}/f${i}.txt`, `feat ${i}\n`);
    await f.git.run(['add', '.']);
    await f.git.run(['commit', '-m', `bulk ${i}`]);
  }
  const getLog = (extra) => f.request('GET', `/api/build/branch-log${P}${extra}`);
  // 预期 1：基线——默认分页字段与总数
  let r = await getLog('&branch=dev');
  assert.equal(r.status, 200);
  assert.equal(r.json.total, 3, 'dev 分支共三个提交');
  assert.equal(r.json.limit, 50, '缺省 limit=50');
  assert.equal(r.json.offset, 0, '缺省 offset=0');
  assert.equal(r.json.commits.length, 3);
  // 预期 2：非法 ref 注入拒绝（普通态与搜索态同口径）
  r = await getLog(`&branch=${encodeURIComponent('--upload-pack=devil')}`);
  assert.equal(r.status, 400, '非法 ref 应 400 拒绝');
  r = await getLog(`&branch=${encodeURIComponent('--upload-pack=devil')}&q=bulk`);
  assert.equal(r.status, 400, '搜索态非法 ref 同样拒绝');
  // 预期 3：不存在分支报错口径
  r = await getLog('&branch=nope');
  assert.equal(r.status, 400, '不存在分支应 400');
  assert.match(r.json.error || '', /分支不存在/);
  // 预期 4：limit / offset 归一矩阵
  r = await getLog('&branch=dev&limit=-5');
  assert.equal(r.json.limit, 1, '负数 limit 归一为 1');
  assert.equal(r.json.commits.length, 1, '归一后返回 1 条');
  r = await getLog('&branch=dev&limit=abc&offset=-3');
  assert.equal(r.json.limit, 50, '非数字 limit 走缺省 50');
  assert.equal(r.json.offset, 0, '负数 offset 归一为 0');
  r = await getLog('&branch=dev&limit=10000');
  assert.equal(r.json.limit, 500, '超大 limit 归一到上限 500');
  r = await getLog('&branch=dev&offset=1000');
  assert.equal(r.status, 200);
  assert.deepEqual(r.json.commits, [], 'offset 超过 total 返回空页不报错');
  assert.equal(r.json.total, 3, '超界响应 total 仍正确');
});

test('SC-BUILD-API-02 静态 build.js 资源获取', async () => {
  await ensureService();
  resetWorld();
  const f = fixture();
  const r = await f.request('GET', '/build.js');
  // 预期：200 且挂载 ATBBuild
  assert.equal(r.status, 200, '静态 build.js 应可获取');
  assert.match(r.text || '', /ATBBuild/, 'build.js 应挂载 ATBBuild');
});

test('SC-BUILD-STORE-01 创建契约与校验拒绝', async () => {
  await ensureService();
  const a = item(1), b = item(2);
  resetWorld([a, b]);
  const f = fixture();
  const hash = await realCommitHash(f);
  const create = (body) => f.request('POST', `/api/build/version${P}`, body);
  // 预期 1：合法创建——编号形态 / draft / targetBranch main / 默认名称
  let r = await create({ items: [{ itemId: a.id, commit: hash }] });
  assert.equal(r.status, 201, `创建应成功：${r.text}`);
  assert.match(r.json.version.id, /^BLD-\d{8}-\d{3}$/, '编号形态 BLD-YYYYMMDD-NNN');
  assert.equal(r.json.version.status, 'draft');
  assert.equal(r.json.version.targetBranch, 'main');
  assert.match(r.json.version.name, /^版本 \d{8}-\d{4}$/, '默认名称「版本 YYYYMMDD-HHMM」');
  // 预期 2：校验拒绝矩阵逐项 400
  r = await create({ items: [] });
  assert.equal(r.status, 400, '空条目拒绝');
  r = await create({ items: [{ itemId: a.id, commit: hash }, { itemId: a.id, commit: hash }] });
  assert.equal(r.status, 400, '条目重复拒绝');
  r = await create({ items: [{ itemId: a.id, commit: 'zzz' }] });
  assert.equal(r.status, 400, 'commit 非法拒绝');
  r = await create({ name: '名'.repeat(81), items: [{ itemId: a.id, commit: hash }] });
  assert.equal(r.status, 400, '名称超长拒绝');
  r = await create({ items: [{ itemId: 'REQ-20990101-999', commit: hash }] });
  assert.equal(r.status, 400, '看板不存在的条目拒绝');
});

test('SC-BUILD-STORE-02 条目增删与状态锁', async () => {
  await ensureService();
  const a = item(1), b = item(2), c = item(3);
  resetWorld([a, b, c]);
  const f = fixture();
  const hash = await realCommitHash(f);
  const api = (suffix, body) => f.request('POST', `/api/build/version${suffix}${P}`, body);
  // 输入：创建两元素版本并追加第三条目
  let r = await api('', { items: [{ itemId: a.id, commit: hash }, { itemId: b.id, commit: hash }] });
  assert.equal(r.status, 201);
  const vid = r.json.version.id;
  r = await api('/items', { id: vid, action: 'add', items: [{ itemId: c.id, commit: hash }] });
  assert.equal(r.status, 200, '追加应成功');
  assert.equal(r.json.version.items.length, 3);
  // 预期 1：重复添加 400；移出成功且其余条目 commit 不受影响
  r = await api('/items', { id: vid, action: 'add', items: [{ itemId: a.id, commit: hash }] });
  assert.equal(r.status, 400, '重复添加拒绝');
  r = await api('/items', { id: vid, action: 'remove', itemIds: [b.id] });
  assert.equal(r.status, 200, '移出应成功');
  assert.deepEqual(r.json.version.items.map((i) => i.itemId), [a.id, c.id]);
  assert.equal(r.json.version.items.find((i) => i.itemId === a.id).commit, hash, '移出不破坏其余条目 commit');
  // 输入：种子 merging 态（合并执行中）
  patchVersionFile(f, vid, { status: 'merging', merge: { baseBranch: 'dev', startedAt: '2026-11-01T00:00:00.000Z' } });
  // 预期 2：merging 增删被拒
  r = await api('/items', { id: vid, action: 'add', items: [{ itemId: b.id, commit: hash }] });
  assert.ok(r.status === 400 || r.status === 409, `merging 追加应被拒：${r.status}`);
  r = await api('/items', { id: vid, action: 'remove', itemIds: [a.id] });
  assert.ok(r.status === 400 || r.status === 409, `merging 移出应被拒：${r.status}`);
  // 输入：种子发布确认态（正式发布）
  patchVersionFile(f, vid, { status: 'merged', release: { confirmedAt: '2026-11-01T01:00:00.000Z' } });
  // 预期 3：发布确认后增删 409 锁定并说明正式发布
  r = await api('/items', { id: vid, action: 'add', items: [{ itemId: b.id, commit: hash }] });
  assert.equal(r.status, 409, '发布确认后追加应 409');
  assert.match(r.json.error || r.text || '', /正式发布/);
  r = await api('/items', { id: vid, action: 'remove', itemIds: [a.id] });
  assert.equal(r.status, 409, '发布确认后移出应 409');
});

test('SC-BUILD-STORE-03 信息编辑状态矩阵', async () => {
  await ensureService();
  const a = item(1);
  resetWorld([a]);
  const f = fixture();
  const hash = await realCommitHash(f);
  const api = (suffix, body) => f.request('POST', `/api/build/version${suffix}${P}`, body);
  let r = await api('', { items: [{ itemId: a.id, commit: hash }] });
  const vid = r.json.version.id;
  // 预期 1：draft 编辑落盘、commit 关联保留
  r = await api('/save', { id: vid, name: 'v1.0', description: '首个版本' });
  assert.equal(r.status, 200, `编辑应成功：${r.text}`);
  assert.equal(r.json.version.name, 'v1.0');
  assert.equal(r.json.version.items[0].commit, hash, '编辑不破坏 commit 关联');
  // 输入：种子 merging 态
  patchVersionFile(f, vid, { status: 'merging', merge: { baseBranch: 'dev' } });
  // 预期 2：merging 拒绝编辑
  r = await api('/save', { id: vid, name: 'x', description: '' });
  assert.ok(r.status === 400 || r.status === 409, `合并中编辑应被拒：${r.status}`);
  // 输入：种子 merged 态
  patchVersionFile(f, vid, { status: 'merged', merge: { baseBranch: 'dev', finishedAt: '2026-11-01T00:00:00.000Z' } });
  // 预期 3：merged 仍可改信息
  r = await api('/save', { id: vid, name: 'v1.0-最终', description: '已合并仍可改信息' });
  assert.equal(r.status, 200, 'merged 编辑应成功');
  assert.equal(r.json.version.name, 'v1.0-最终');
});

test('SC-BUILD-STORE-04 非法合并流转与发布确认锁定', async () => {
  await ensureService();
  const a = item(1), b = item(2);
  resetWorld([a, b]);
  const f = fixture();
  const hash = await realCommitHash(f);
  const api = (suffix, body) => f.request('POST', `/api/build/version${suffix}${P}`, body);
  // 输入：种子 merging 态版本
  let r = await api('', { items: [{ itemId: a.id, commit: hash }] });
  assert.equal(r.status, 201);
  const mvid = r.json.version.id;
  patchVersionFile(f, mvid, { status: 'merging', merge: { baseBranch: 'dev' } });
  // 预期 1：merging 再次发起合并被拒（不重复进入合并）
  r = await api('/merge', { id: mvid });
  assert.ok(r.status === 400 || r.status === 409, `merging 重复合并应被拒：${r.status} ${r.text}`);
  // 输入：种子发布确认态版本
  r = await api('', { items: [{ itemId: b.id, commit: hash }] });
  const rvid = r.json.version.id;
  patchVersionFile(f, rvid, { status: 'merged', release: { confirmedAt: '2026-11-01T01:00:00.000Z' } });
  // 预期 2：发布确认后合并 409 并说明正式发布
  r = await api('/merge', { id: rvid });
  assert.equal(r.status, 409, '发布确认后合并应 409');
  assert.match(r.json.error || '', /正式发布/);
});

test('SC-BUILD-STORE-05 列表倒序与 merging 惰性恢复', async () => {
  await ensureService();
  const a = item(1), b = item(2);
  resetWorld([a, b]);
  const f = fixture();
  const hash = await realCommitHash(f);
  const create = (body) => f.request('POST', `/api/build/version${P}`, body);
  const r1 = await create({ name: '第一版', items: [{ itemId: a.id, commit: hash }] });
  const r2 = await create({ name: '第二版', items: [{ itemId: b.id, commit: hash }] });
  const first = r1.json.version.id, second = r2.json.version.id;
  // 预期 1：state 列表创建倒序
  let st = await f.request('GET', `/api/build/state${P}`);
  assert.deepEqual(st.json.versions.map((v) => v.id), [second, first], '列表创建倒序');
  // 输入：种子 merging 遗留（模拟上一进程中断）
  patchVersionFile(f, second, { status: 'merging', merge: { baseBranch: 'dev' } });
  // 预期 2：state 读取惰性恢复——merging 标记 failed 并说明重启/中断
  st = await f.request('GET', `/api/build/state${P}`);
  const recovered = st.json.versions.find((v) => v.id === second);
  assert.equal(recovered.status, 'failed', '遗留 merging 应恢复为 failed');
  assert.match(recovered.merge.error || '', /重启|中断/, `恢复应说明重启/中断：${recovered.merge.error}`);
  // 预期 3：盘上落账且重复读取不重复处理
  const raw = JSON.parse(f.fs.readTextFile(versionFileOf(second)));
  assert.equal(raw.status, 'failed', '恢复应落盘');
  st = await f.request('GET', `/api/build/state${P}`);
  assert.equal(st.json.versions.find((v) => v.id === second).status, 'failed', '重复读取保持 failed');
});

test('SC-BUILD-STORE-06 版本删除状态矩阵', async () => {
  await ensureService();
  const a = item(1), b = item(2), c = item(3);
  resetWorld([a, b, c]);
  const f = fixture();
  const hash = await realCommitHash(f);
  const create = (body) => f.request('POST', `/api/build/version${P}`, body);
  const del = (id) => f.request('POST', `/api/build/version/delete${P}`, { id });
  // 输入：draft 版本
  const d1 = (await create({ name: '待删', items: [{ itemId: a.id, commit: hash }] })).json.version.id;
  // 预期 1：draft 删除——ok、目录整移、列表移除
  let r = await del(d1);
  assert.equal(r.status, 200, `draft 删除应成功：${r.text}`);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.id, d1);
  assert.equal(f.fs.exists(versionFileOf(d1)), false, '版本目录应整目录移除');
  const st = await f.request('GET', `/api/build/state${P}`);
  assert.ok(!st.json.versions.some((v) => v.id === d1), '列表不再返回被删版本');
  // 预期 2：未知版本 400 找不到版本计划
  r = await del('BLD-20990101-999');
  assert.equal(r.status, 400, '未知版本应 400');
  assert.match(r.json.error || '', /找不到版本计划/);
  // 输入：merging 版本
  const mvid = (await create({ name: '合并中', items: [{ itemId: b.id, commit: hash }] })).json.version.id;
  patchVersionFile(f, mvid, { status: 'merging', merge: { baseBranch: 'dev' } });
  // 预期 3：merging 删除 409 冲突且目录保留
  r = await del(mvid);
  assert.equal(r.status, 409, 'merging 删除应 409');
  assert.equal(r.json.conflict, true, '冲突标记');
  assert.match(r.json.error || '', /合并中/);
  assert.equal(f.fs.exists(versionFileOf(mvid)), true, '拒绝时目录不动');
  // 输入：state 读取触发惰性恢复（merging → failed）
  await f.request('GET', `/api/build/state${P}`);
  // 预期 4：failed（重启恢复后）可删
  r = await del(mvid);
  assert.equal(r.status, 200, 'failed 可删');
  assert.equal(f.fs.exists(versionFileOf(mvid)), false);
  // 输入：merged 版本
  const gvid = (await create({ name: '已合并', items: [{ itemId: c.id, commit: hash }] })).json.version.id;
  patchVersionFile(f, gvid, { status: 'merged', merge: { baseBranch: 'dev', finishedAt: '2026-11-01T00:00:00.000Z' } });
  // 预期 5：merged 可删（仅移除看板记录）
  r = await del(gvid);
  assert.equal(r.status, 200, 'merged 可删');
  assert.equal(f.fs.exists(versionFileOf(gvid)), false);
});
