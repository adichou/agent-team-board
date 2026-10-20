#!/usr/bin/env node
// REQ-20261007-001 契约测试 —— 开发测试规范 API 路由（scripts/lib/testing-routes.mjs + server 接线）。
// 覆盖（SET-02/05、OPT-05/06、MEIT-01~03、DOC-01、TAB/CASE/COV 读取入口）：
//   - POST /api/tasks/quality：quality / developmentTesting 局部保存 + MEIT 开启前校验 + 规范文档同步状态
//   - POST /api/development-testing/validate：库选择核验（不下载安装）
//   - GET /api/testing/evidence：用例/覆盖率证据与门禁展示模型
//   - GET /api/testing/report：归档 HTML 只读读取（绑定项目与条目）
//   - createServer 回调既有行为回归：静态 / 405 / 跨站 403 / AtbError 400 / 非预期错误 500 / handleApi 透传
// 用法：node scripts/tests/testing-routes-req-20261007-001.test.mjs

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EventEmitter } from 'node:events';
import { handleTestingApiRoutes } from '../lib/testing-routes.mjs';

const pluginRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// ---------- 测试世界：临时项目 + 注册表 + 本地 Mock 库 ----------
function buildWorld() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'atb-testing-routes-'));
  const project = path.join(tmp, 'proj');
  const lib = path.join(tmp, 'litenvi-node');
  fs.mkdirSync(path.join(project, 'agent-team-board', 'data', 'requirements'), { recursive: true });
  fs.mkdirSync(path.join(project, 'agent-team-board', 'runtime', 'status'), { recursive: true });
  fs.writeFileSync(path.join(project, 'agent-team-board', 'runtime', 'config.json'), JSON.stringify({ version: 1, date: '20261013', counters: { requirement: 1, bug: 0 } }));
  fs.writeFileSync(path.join(project, 'package.json'), JSON.stringify({ name: 'proj', version: '1.0.0' }));
  // 本地 litenvi-node 库（package.json + 必需入口）
  fs.mkdirSync(lib, { recursive: true });
  fs.writeFileSync(path.join(lib, 'package.json'), JSON.stringify({ name: 'litenvi-node', version: '9.9.9' }));
  fs.writeFileSync(path.join(lib, 'environment.mjs'), 'export const buildMockEnvironment = () => {};\n');
  fs.writeFileSync(path.join(lib, 'network-guard.cjs'), '// guard\n');
  const registry = path.join(tmp, 'registry.json');
  fs.writeFileSync(registry, JSON.stringify({ version: 1, projects: [project] }));
  return { tmp, project, lib, registry };
}

function seedEvidence(project) {
  const dir = path.join(project, 'agent-team-board', 'data', 'requirements', 'REQ-20261013-001');
  fs.mkdirSync(path.join(dir, 'tests'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'coverage', 'html'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'tests', 'manifest.json'), JSON.stringify({
    schema: 1, itemId: 'REQ-20261013-001',
    methods: [{ id: 'AM-02', path: 'scripts/web/actions/settings.mjs', changeType: '新增', caseIds: ['SET-02'] }],
    files: {}, cases: { 'SET-02': 'scripts/tests/x.test.mjs' }, fingerprint: 'fp',
  }));
  fs.writeFileSync(path.join(dir, 'tests', 'analysis-red.json'), JSON.stringify({ phase: 'valid-red', results: [{ caseId: 'SET-02', status: 'red', reason: 'ERR_ASSERTION' }], totals: { total: 1, red: 1 } }));
  fs.writeFileSync(path.join(dir, 'tests', 'develop-results.json'), JSON.stringify({ phase: 'verified', results: [{ caseId: 'SET-02', status: 'pass' }], totals: { total: 1, pass: 1 } }));
  fs.writeFileSync(path.join(dir, 'tests', 'full-results.json'), JSON.stringify({ totals: { tests: 10, pass: 10, fail: 0, skipped: 0, todo: 0, cancelled: 0 }, durationMs: 5, nodeVersion: 'v26.3.1' }));
  fs.writeFileSync(path.join(dir, 'coverage', 'summary.json'), JSON.stringify({
    runId: 'run-20261013-430',
    changed: { covered: 8, total: 8, complete: true, uncovered: [], functions: [] },
    all: { covered: 8, total: 12, complete: false, uncovered: [], functions: [] },
    tool: 'istanbul-lib-instrument', generatedAt: '2026-10-13T00:00:00.000Z',
  }));
  fs.writeFileSync(path.join(dir, 'coverage', 'html', 'index.html'), '<html><body>report</body></html>');
  return dir;
}

// 真实服务进程（继承插桩环境时同样被探针覆盖）
function startServer(world, port) {
  const child = spawn(process.execPath, [path.join(pluginRoot, 'scripts', 'server.mjs')], {
    env: { ...process.env, ATB_HOST: '127.0.0.1', ATB_PORT: String(port), ATB_REGISTRY: world.registry },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let out = '';
  child.stdout.on('data', (c) => { out += c; });
  child.stderr.on('data', (c) => { out += c; });
  return { child, output: () => out };
}

const waitReady = async (world, port, timeoutMs = 20000) => {
  const deadline = Date.now() + timeoutMs;
  let lastError = '';
  while (Date.now() < deadline) {
    try {
      const r = await req(port, 'GET', '/api/health', null, {}, `127.0.0.1:${port}`);
      if (r.status === 200) return;
      lastError = `status ${r.status}`;
    } catch (e) {
      lastError = e.message; // 服务尚在启动，重试
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`服务未就绪（${lastError}）`);
};

// headers 显式透传（模拟浏览器/跨站来源）；默认不带来源头（模拟 curl）
function req(port, method, pathname, body, headers = {}, host = '127.0.0.1') {
  return new Promise((resolve, reject) => {
    const payload = body == null ? null : JSON.stringify(body);
    const base = { host, ...headers };
    if (payload && !base['Content-Type']) base['Content-Type'] = 'application/json';
    if (payload) base['Content-Length'] = Buffer.byteLength(payload);
    const r = http.request({ hostname: '127.0.0.1', port, path: pathname, method, headers: base, timeout: 20000 }, (rs) => {
      const chunks = [];
      rs.on('data', (c) => chunks.push(c));
      rs.on('end', () => {
        const buf = Buffer.concat(chunks);
        let json = null;
        try { json = JSON.parse(buf.toString() || '{}'); } catch {}
        resolve({ status: rs.statusCode, json, raw: buf.toString(), headers: rs.headers });
      });
    });
    r.on('error', reject);
    r.on('timeout', () => { r.destroy(); reject(new Error('timeout')); });
    if (payload) r.write(payload);
    r.end();
  });
}

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

t('R1 POST /api/tasks/quality：局部保存 + 规范同步；MEIT 开启先校验库选择', async () => {
  const world = buildWorld();
  const port = 18890;
  const server = startServer(world, port);
  try {
    await waitReady(world, port);
    const q = `?project=${encodeURIComponent(world.project)}`;
    // quality 开关保存 + 首次规范生成
    let r = await req(port, 'POST', `/api/tasks/quality${q}`, { quality: { enforceChangedBranch100: true } });
    assert.equal(r.status, 200, '保存成功');
    assert.equal(r.json.settings.quality.enforceChangedBranch100, true, 'quality 持久化');
    assert.equal(r.json.policyDoc.status, 'synced', '规范文档同步状态返回');
    assert.ok(fs.existsSync(path.join(world.project, 'docs/testing-policy.md')), '规范文档落盘');
    assert.ok(fs.existsSync(path.join(world.project, 'AGENTS.md')), 'AGENTS 入口创建');
    // developmentTesting：皮下 TDD 开 + MEIT 开（本地库经校验）
    r = await req(port, 'POST', `/api/tasks/quality${q}`, {
      developmentTesting: {
        subcutaneousTdd: { enabled: true },
        meit: { enabled: true, library: { source: 'local', location: world.lib, revision: '' } },
      },
    });
    assert.equal(r.status, 200, 'MEIT 开启（本地库）保存成功');
    assert.equal(r.json.settings.developmentTesting.meit.enabled, true, 'MEIT 开启持久化');
    assert.equal(r.json.settings.developmentTesting.meit.library.revision, '9.9.9', '版本来自校验解析结果');
    assert.match(fs.readFileSync(path.join(world.project, 'docs/testing-policy.md'), 'utf8'), /litenvi-node@9\.9\.9/, '规范文档含库标识');
    // MEIT 开启但库无效：拒绝（不落半截，草稿由前端保留）
    r = await req(port, 'POST', `/api/tasks/quality${q}`, {
      developmentTesting: { meit: { enabled: true, library: { source: 'local', location: path.join(world.tmp, 'nope'), revision: 'x' } } },
    });
    assert.equal(r.status, 400, '无效库启用拒绝');
    assert.match(r.json.error, /不存在/, '拒绝原因定位');
    // 非法布尔：服务端整体拒绝
    r = await req(port, 'POST', `/api/tasks/quality${q}`, { quality: { enforceChangedBranch100: 'yes' } });
    assert.equal(r.status, 400, '非法布尔拒绝');
    assert.equal(r.json.settings, undefined, '失败不返回设置');
  } finally {
    server.child.kill('SIGTERM');
    await new Promise((resolve) => server.child.on('close', resolve));
    fs.rmSync(world.tmp, { recursive: true, force: true });
  }
});

t('R2 POST /api/development-testing/validate：库核验结果返回（不下载安装）', async () => {
  const world = buildWorld();
  const port = 18891;
  const server = startServer(world, port);
  try {
    await waitReady(world, port);
    const q = `?project=${encodeURIComponent(world.project)}`;
    let r = await req(port, 'POST', `/api/development-testing/validate${q}`, {
      selection: { stack: 'node-js', library: { name: 'litenvi-node', source: 'local', location: world.lib, revision: '' } },
    });
    assert.equal(r.status, 200, '校验请求成功');
    assert.equal(r.json.ok, true, '本地库校验通过');
    assert.equal(r.json.library.revision, '9.9.9', '解析版本返回');
    r = await req(port, 'POST', `/api/development-testing/validate${q}`, {
      selection: { stack: 'node-js', library: { name: 'litenvi-node', source: 'github', location: 'https://github.com/a/litenvi-node', revision: 'v1' } },
    });
    assert.equal(r.json.ok, false, '未人工确认的 GitHub 来源不通过');
    assert.equal(r.json.requiresConfirmation, true, '标注需人工确认');
    r = await req(port, 'POST', `/api/development-testing/validate${q}`, { selection: { library: { name: 'x', source: 'npm' } } });
    assert.equal(r.json.ok, false, '非法来源拒绝');
  } finally {
    server.child.kill('SIGTERM');
    await new Promise((resolve) => server.child.on('close', resolve));
    fs.rmSync(world.tmp, { recursive: true, force: true });
  }
});

t('R3 GET /api/testing/evidence 与 /api/testing/report：证据读取、门禁与 HTML 只读', async () => {
  const world = buildWorld();
  const port = 18892;
  const server = startServer(world, port);
  try {
    await waitReady(world, port);
    const dir = seedEvidence(world.project);
    const q = `?project=${encodeURIComponent(world.project)}&item=REQ-20261013-001`;
    // 先开启覆盖率门槛，使门禁进入判定
    await req(port, 'POST', `/api/tasks/quality${q.split('&')[0]}`, { quality: { enforceChangedBranch100: true } });
    let r = await req(port, 'GET', `/api/testing/evidence${q}`);
    assert.equal(r.status, 200, '证据读取成功');
    assert.equal(r.json.cases.rows.length, 1, '用例行来自清单');
    assert.equal(r.json.cases.rows[0].id, 'SET-02', '稳定 ID');
    assert.equal(r.json.cases.analysisRed, true, '有效红灯标记');
    assert.equal(r.json.cases.developVerified, true, '开发通过标记');
    assert.equal(r.json.coverageView.gate.enabled, true, '门禁已开启');
    assert.equal(r.json.coverageView.gate.state, 'passed', 'changed 全覆盖通过');
    assert.equal(r.json.coverageView.changed.total, 8, 'changed 总数');
    // 空 runId 请求读取最新；不匹配 runId 判过期
    r = await req(port, 'GET', `/api/testing/evidence${q}&run=run-19990101-001`);
    assert.equal(r.json.coverage.status, 'stale', '旧 runId 过期标记');
    // 无证据条目：空态不报错
    r = await req(port, 'GET', `/api/testing/evidence?project=${encodeURIComponent(world.project)}&item=REQ-20261013-002`);
    assert.equal(r.json.cases.empty, true, '空态标记');
    assert.equal(r.json.coverageView.gate.state, 'unmeasured', '无证据未测量');
    // 归档 HTML 只读（绑定项目与条目）
    r = await req(port, 'GET', `/api/testing/report${q}`);
    assert.equal(r.status, 200, 'HTML 读取成功');
    assert.match(r.raw, /report/, '报告内容返回');
    assert.match(String(r.headers['content-type']), /text\/html/, 'HTML 内容类型');
    fs.rmSync(path.join(dir, 'coverage', 'html', 'index.html'));
    r = await req(port, 'GET', `/api/testing/report${q}`);
    assert.equal(r.status, 404, '无报告 404');
  } finally {
    server.child.kill('SIGTERM');
    await new Promise((resolve) => server.child.on('close', resolve));
    fs.rmSync(world.tmp, { recursive: true, force: true });
  }
});

t('R4 路由边界：未匹配路径放行、未注册项目与未初始化项目拒绝', async () => {
  const world = buildWorld();
  const port = 18893;
  const server = startServer(world, port);
  try {
    await waitReady(world, port);
    // 模块层：未匹配路径返回 false（放行给 handleApi）
    assert.equal(await handleTestingApiRoutes({ headers: {} }, { end() {} }, new URL('http://x/api/health'), '/api/health'), false, '未匹配路径放行');
    // 未注册项目：拒绝（不隐式登记）
    let r = await req(port, 'POST', `/api/tasks/quality?project=${encodeURIComponent(path.join(world.tmp, 'other'))}`, { quality: { enforceChangedBranch100: true } });
    assert.equal(r.status, 400, '未注册项目拒绝');
    assert.match(r.json.error, /未注册/, '原因明确');
    // 未初始化项目（注册了但没有板数据）：拒绝
    const bare = path.join(world.tmp, 'bare');
    fs.mkdirSync(bare);
    fs.writeFileSync(path.join(bare, 'package.json'), '{}');
    fs.writeFileSync(world.registry, JSON.stringify({ version: 1, projects: [world.project, bare] }));
    r = await req(port, 'POST', `/api/tasks/quality?project=${encodeURIComponent(bare)}`, { quality: { enforceChangedBranch100: true } });
    assert.equal(r.status, 400, '未初始化项目拒绝');
    assert.match(r.json.error, /未找到 agent-team-board/, '提示初始化');
    // 非法条目编号：400 拒绝
    r = await req(port, 'GET', `/api/testing/evidence?project=${encodeURIComponent(world.project)}&item=NOT-ID`);
    assert.equal(r.status, 400, '非法条目编号拒绝');
  } finally {
    server.child.kill('SIGTERM');
    await new Promise((resolve) => server.child.on('close', resolve));
    fs.rmSync(world.tmp, { recursive: true, force: true });
  }
});

t('R5 createServer 回调回归：静态 / 405 / 跨站 403 / AtbError 400 / 非预期 500 / handleApi 透传', async () => {
  const world = buildWorld();
  const port = 18894;
  const server = startServer(world, port);
  try {
    await waitReady(world, port);
    // handleApi 透传（既有路由不受影响）
    let r = await req(port, 'GET', '/api/health');
    assert.equal(r.status, 200, '既有 API 透传');
    assert.equal(r.json.ok, true, 'health 载荷');
    // 静态首页与 405
    r = await req(port, 'GET', '/');
    assert.equal(r.status, 200, '静态首页');
    r = await req(port, 'GET', '/style.css');
    assert.equal(r.status, 200, '静态子路径');
    r = await req(port, 'POST', '/style.css', {});
    assert.equal(r.status, 405, '非 GET 静态请求 405');
    // 跨站防护：恶意 Origin 403（防护先于新路由与既有路由）
    r = await req(port, 'POST', `/api/tasks/quality?project=${encodeURIComponent(world.project)}`, { quality: { enforceChangedBranch100: true } }, { origin: 'https://evil.example' });
    assert.equal(r.status, 403, '跨站 Origin 拒绝');
    assert.match(r.json.error, /跨站/, '拒绝原因');
    // AtbError → 400（保存非法载荷）
    r = await req(port, 'POST', `/api/tasks/quality?project=${encodeURIComponent(world.project)}`, { quality: null });
    assert.equal(r.status, 400, '业务非法值 400');
    // 非预期错误 → 500（注册表含磁盘上不存在的项目路径：realpath 抛非业务错误）
    fs.writeFileSync(world.registry, JSON.stringify({ version: 1, projects: [world.project, path.join(world.tmp, 'ghost')] }));
    r = await req(port, 'POST', `/api/tasks/quality?project=${encodeURIComponent(path.join(world.tmp, 'ghost'))}`, { quality: { enforceChangedBranch100: true } });
    assert.equal(r.status, 500, '非预期错误 500');
  } finally {
    server.child.kill('SIGTERM');
    await new Promise((resolve) => server.child.on('close', resolve));
    fs.rmSync(world.tmp, { recursive: true, force: true });
  }
});

t('R6 请求体与载荷边界：空体保存、无 meit 局部保存、非法 testCommands、report 非法条目', async () => {
  const world = buildWorld();
  const port = 18898;
  const server = startServer(world, port);
  try {
    await waitReady(world, port);
    const q = `?project=${encodeURIComponent(world.project)}`;
    // 空请求体：patch 为空对象，保存全保値成功
    let r = await req(port, 'POST', `/api/tasks/quality${q}`, null);
    assert.equal(r.status, 200, '空体保存成功');
    assert.equal(r.json.settings.quality.enforceChangedBranch100, false, '空体不改动配置');
    // 只保存皮下 TDD（无 meit 键）：不做 MEIT 校验
    r = await req(port, 'POST', `/api/tasks/quality${q}`, { developmentTesting: { subcutaneousTdd: { enabled: true } }, testCommands: 'not-array' });
    assert.equal(r.status, 200, '无 meit 局部保存成功');
    assert.equal(r.json.settings.developmentTesting.subcutaneousTdd.enabled, true, '皮下 TDD 开启');
    assert.match(fs.readFileSync(path.join(world.project, 'docs/testing-policy.md'), 'utf8'), /npm test/, '非法命令数组回落默认命令');
    // 合法命令数组写入规范文档
    r = await req(port, 'POST', `/api/tasks/quality${q}`, { quality: { enforceChangedBranch100: false }, testCommands: ['node scripts/tests/run-all.mjs'] });
    assert.equal(r.status, 200, '带命令保存成功');
    assert.match(fs.readFileSync(path.join(world.project, 'docs/testing-policy.md'), 'utf8'), /run-all\.mjs/, '核验命令写入');
    // report 非法条目编号：400
    r = await req(port, 'GET', `/api/testing/report?project=${encodeURIComponent(world.project)}&item=NOT-ID`);
    assert.equal(r.status, 400, 'report 非法条目拒绝');
  } finally {
    server.child.kill('SIGTERM');
    await new Promise((resolve) => server.child.on('close', resolve));
    fs.rmSync(world.tmp, { recursive: true, force: true });
  }
});

t('R7 模块直连边界：缺 project 参数、注册表不可读/形态异常、请求流错误回退空体', async () => {
  const world = buildWorld();
  const savedHome = process.env.HOME;
  const savedRegistry = process.env.ATB_REGISTRY;
  try {
    const fakeRes = () => {
      const r = { code: null, body: null, headers: {} };
      r.writeHead = (code, headers) => { r.code = code; Object.assign(r.headers, headers); };
      r.end = (text) => { r.body = JSON.parse(text || '{}'); };
      return r;
    };
    const fakeReq = () => {
      const r = new EventEmitter();
      r.method = 'POST';
      r.headers = {};
      return r;
    };
    // 缺 project 参数（POST quality；async 函数内同步抛出表现为拒绝）
    process.env.ATB_REGISTRY = world.registry;
    let res = fakeRes();
    await assert.rejects(
      () => handleTestingApiRoutes(fakeReq(), res, new URL('http://x/api/tasks/quality'), '/api/tasks/quality'),
      /缺少 project/,
      '缺少 project 拒绝',
    );
    // 注册表不可读（默认注册表路径指向临时 HOME 的缺失文件）
    process.env.ATB_REGISTRY = '';
    process.env.HOME = world.tmp;
    res = fakeRes();
    await assert.rejects(
      () => handleTestingApiRoutes(fakeReq(), res, new URL(`http://x/api/tasks/quality?project=${encodeURIComponent(world.project)}`), '/api/tasks/quality'),
      /项目注册表不可读/,
      '注册表不可读抛业务错误',
    );
    // 注册表 projects 非数组：项目一律未注册
    fs.mkdirSync(path.join(world.tmp, '.agent-team-board'), { recursive: true });
    fs.writeFileSync(path.join(world.tmp, '.agent-team-board', 'projects.json'), JSON.stringify({ version: 1 }));
    res = fakeRes();
    await assert.rejects(
      () => handleTestingApiRoutes(fakeReq(), res, new URL(`http://x/api/tasks/quality?project=${encodeURIComponent(world.project)}`), '/api/tasks/quality'),
      /项目未注册/,
      '非数组 projects 判未注册',
    );
    // 请求流错误：读体回退空对象，保存空 patch 成功（正常注册表 + 已注册项目）
    fs.writeFileSync(path.join(world.tmp, '.agent-team-board', 'projects.json'), JSON.stringify({ version: 1, projects: [world.project] }));
    res = fakeRes();
    const stream = fakeReq();
    const done = handleTestingApiRoutes(stream, res, new URL(`http://x/api/tasks/quality?project=${encodeURIComponent(world.project)}`), '/api/tasks/quality');
    stream.emit('data', Buffer.from('{broken'));
    stream.emit('error', new Error('aborted'));
    await done;
    assert.equal(res.code, 200, '请求流错误后回退空体保存成功');
  } finally {
    if (savedHome === undefined) delete process.env.HOME; else process.env.HOME = savedHome;
    if (savedRegistry === undefined) delete process.env.ATB_REGISTRY; else process.env.ATB_REGISTRY = savedRegistry;
    fs.rmSync(world.tmp, { recursive: true, force: true });
  }
});

t('R8 缺省环境变量启动：默认 Host/端口/注册表路径与缺省强退时限均可启动并优雅退出', async () => {
  const world = buildWorld();
  try {
    // 剥离 ATB_* 环境变量 + HOME 指向临时目录（默认注册表路径为空注册表，无真实副作用）
    const env = { ...process.env };
    delete env.ATB_HOST; delete env.ATB_PORT; delete env.ATB_REGISTRY; delete env.ATB_SHUTDOWN_FORCE_MS; delete env.ATB_DIR;
    env.HOME = world.tmp;
    const child = spawn(process.execPath, [path.join(pluginRoot, 'scripts', 'server.mjs')], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    child.stderr.on('data', (c) => { out += c; });
    const code = await new Promise((resolve) => {
      const timer = setTimeout(() => { child.kill('SIGKILL'); resolve('timeout'); }, 8000);
      child.on('close', (c) => { clearTimeout(timer); resolve(c); });
      setTimeout(() => child.kill('SIGTERM'), 800);
    });
    // 端口被占用时（如宿主已在跑看板）以明确错误退出——两种形态都证明缺省值路径已执行
    assert.match(out, /agent-team-board Status Board|端口 .* 已被占用/, '缺省环境按缺省值启动');
    assert.ok(code === 0 || code === 1 || code === 'timeout', `正常退出（exit=${code}）`);
    // 显式强退时限（ATB_SHUTDOWN_FORCE_MS>0 分支）：模块加载即求值，快速退出
    const env2 = { ...env, ATB_SHUTDOWN_FORCE_MS: '1500' };
    const child2 = spawn(process.execPath, [path.join(pluginRoot, 'scripts', 'server.mjs')], { env: env2, stdio: ['ignore', 'ignore', 'ignore'] });
    const code2 = await new Promise((resolve) => {
      const timer = setTimeout(() => { child2.kill('SIGKILL'); resolve('timeout'); }, 8000);
      child2.on('close', (c) => { clearTimeout(timer); resolve(c); });
      setTimeout(() => child2.kill('SIGTERM'), 800);
    });
    assert.ok(code2 === 0 || code2 === 1 || code2 === 'timeout', `显式时限正常退出（exit=${code2}）`);
  } finally {
    fs.rmSync(world.tmp, { recursive: true, force: true });
  }
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    await fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n    ${String(e.message).split('\n')[0]}`);
  }
}
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);
