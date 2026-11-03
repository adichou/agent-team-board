// REQ-20261007-001：开发测试规范服务契约测试（页面孪生口径同 build-service-contract）。
// 定位：/api/tasks/quality、/api/development-testing/validate、/api/testing/evidence、
// /api/testing/report 的服务级契约——规范文档双落盘与冲突如实、MEIT 开启核验闸门、
// 证据读取与门禁四态——设置面板的开发测试规范段与证据抽屉页签未接入 View
//（action 层齐全、无 DOM 触点），页面控件无法表达；故与 build-service-contract /
// batch-cli 同口径留在顶层：lite 链进程内服务（无浏览器），经 loopback socket 直读。
// 断言口径：服务返回给页面的契约——状态码、JSON 字段、卷内落盘（docs/testing-policy.md、
// AGENTS.md 托管区块、runtime/tasks/settings.json、条目证据目录）；同一业务能力的页面
// 空态（抽屉「尚未创建」）由 requirements 侧既有 SC 承接。
// 环境边界：litenvi-node（lite 链）进程内 serveCmd + 内存卷 + 脚本化 git，无浏览器承载。
import assert from 'node:assert/strict';
import net from 'node:net';
import os from 'node:os';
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
const REGISTRY_FILE = path.join(os.homedir(), '.agent-team-board', 'projects.json');
const LIB_ROOT = '/mock/libs/litenvi-node';
const SETTINGS_FILE = `${BOARD_ROOT}/runtime/tasks/settings.json`;
const DOC_FILE = `${PROJECT_ROOT}/docs/testing-policy.md`;
const AGENTS_FILE = `${PROJECT_ROOT}/AGENTS.md`;
const BLOCK_START = '<!-- agent-team-board:testing-policy:start -->';
const BLOCK_END = '<!-- agent-team-board:testing-policy:end -->';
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
  liteFs.mkdirSync(path.join(PROJECT_ROOT, 'agent-team-board', 'data'), { recursive: true }); // boot 期 dataDirFrom 向上查找须命中
  installGitScript({ mgr, liteFs, projectRoot: PROJECT_ROOT });
  const atb = await import('../atb.mjs');
  await atb.serveCmd([]);
  PORT = liteServer.port();
  booted = true;
}

after(async () => { liteServer.unmock(); });

// 逐例卷复位 + 骨架 + 注册表（blackbox/lite-board resetVolume 同构，去浏览器面）。
// extraProjects：注册表追加项目——'/mock/uninit'（目录存在、无看板）与 ghost 路径由用例自定。
function resetWorld(extraProjects = []) {
  installGitScript({ mgr, liteFs, projectRoot: PROJECT_ROOT });
  liteChildProcess.reset();
  liteFs.unmock();
  liteFs.mock({ exclude: excludeRoots() });
  liteFs.mkdirSync('/tmp', { recursive: true });
  liteFs.mkdirSync(PROJECT_ROOT, { recursive: true });
  for (const dir of ['data/requirements', 'data/bugs', 'runtime/status', 'runtime/tasks']) {
    liteFs.mkdirSync(path.join(BOARD_ROOT, dir), { recursive: true });
  }
  liteFs.writeFileSync(path.join(BOARD_ROOT, 'runtime/config.json'),
    JSON.stringify({ version: 1, date: '20261008', counters: { requirement: 0, bug: 0 } }));
  // 注册表：主项目恒注册；MEIT 本地库核验要求项目根有 package.json（Node.js 应用判定）
  liteFs.mkdirSync(path.dirname(REGISTRY_FILE), { recursive: true });
  liteFs.writeFileSync(REGISTRY_FILE, JSON.stringify({ version: 1, projects: [PROJECT_ROOT, ...extraProjects] }));
  liteFs.writeFileSync(`${PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo-app', version: '1.0.0' }));
}

// MEIT 本地库种子：适配器要求 package.json 名称/版本一致 + 必需入口文件
function seedMockLibrary() {
  liteFs.mkdirSync(LIB_ROOT, { recursive: true });
  liteFs.writeFileSync(`${LIB_ROOT}/package.json`, JSON.stringify({ name: 'litenvi-node', version: '9.9.9' }));
  liteFs.writeFileSync(`${LIB_ROOT}/environment.mjs`, 'export default {};');
  liteFs.writeFileSync(`${LIB_ROOT}/network-guard.cjs`, 'module.exports = {};');
}

// 用例面：fs 适配 + loopback JSON 请求（可带额外请求头，跨站 403 用例需要 Origin）
function fixture() {
  return {
    fs: {
      writeTextFile: (p, text) => { liteFs.mkdirSync(path.dirname(p), { recursive: true }); liteFs.writeFileSync(p, text); },
      readTextFile: (p) => liteFs.readFileSync(p, 'utf8'),
      exists: (p) => { try { liteFs.statSync(p); return true; } catch { return false; } },
    },
    request: (method, pathname, body, headers = {}) => new Promise((resolve, reject) => {
      const req = liteHttp.request({
        hostname: '127.0.0.1', port: PORT, path: pathname, method,
        headers: {
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
          ...headers,
        },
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

const P = `?project=${encodeURIComponent(PROJECT_ROOT)}`;
const qualitySave = (f, body) => f.request('POST', `/api/tasks/quality${P}`, body);
const validate = (f, selection) => f.request('POST', `/api/development-testing/validate${P}`, { selection });

// 保存开发测试规范（局部载荷），返回回包便于逐断言
const saveDt = (f, dt) => qualitySave(f, { developmentTesting: dt });
const SUB_ON = { subcutaneousTdd: { enabled: true } };

// 条目证据种子（tests 四件套 + coverage；文件清单可按用例裁剪/破坏）
function seedEvidence(f, itemId, kind = 'requirements') {
  const dir = `${BOARD_ROOT}/data/${kind}/${itemId}`;
  f.fs.writeTextFile(`${dir}/tests/manifest.json`, JSON.stringify({
    schema: 1, itemId,
    methods: [{ id: 'AM-02', path: 'scripts/web/actions/settings.mjs', changeType: '新增', caseIds: ['SET-02', 'SET-03'] }],
    files: {}, cases: { 'SET-02': 'scripts/tests/a.test.mjs', 'SET-03': 'scripts/tests/b.test.mjs' }, fingerprint: 'fp',
  }));
  f.fs.writeTextFile(`${dir}/tests/analysis-red.json`, JSON.stringify({
    phase: 'valid-red',
    results: [{ caseId: 'SET-02', status: 'red', reason: 'ERR_ASSERTION' }, { caseId: 'SET-03', status: 'red', reason: 'ERR_ASSERTION' }],
    totals: { total: 2, red: 2 },
  }));
  f.fs.writeTextFile(`${dir}/tests/develop-results.json`, JSON.stringify({
    phase: 'verified',
    results: [{ caseId: 'SET-02', status: 'pass' }, { caseId: 'SET-03', status: 'pass' }],
    totals: { total: 2, pass: 2 },
  }));
  f.fs.writeTextFile(`${dir}/tests/full-results.json`, JSON.stringify({
    totals: { tests: 2, passed: 2, failed: 0, skipped: 0 }, durationMs: 12, nodeVersion: 'v24.0.0',
  }));
  f.fs.writeTextFile(`${dir}/coverage/summary.json`, JSON.stringify({
    runId: 'run-a', tool: 'V8', generatedAt: NOW,
    changed: { covered: 9, total: 10, complete: false, uncovered: [{ id: 'fn-late', count: 0, location: { start: { line: 3, column: 1 }, end: { line: 3, column: 12 } } }] },
    all: { covered: 80, total: 100, complete: false },
  }));
  f.fs.writeTextFile(`${dir}/coverage/html/index.html`, '<!doctype html><title>coverage report</title>');
  return dir;
}

const evidenceGet = (f, item, run) =>
  f.request('GET', `/api/testing/evidence${P}&item=${encodeURIComponent(item)}${run != null ? `&run=${encodeURIComponent(run)}` : ''}`);

/** 场景：规范首次保存即双文档落盘（docs/testing-policy.md + AGENTS.md 托管区块），回包如实。 单号 REQ-20261007-001（来源 testing-routes-req-20261007-001.test.mjs#R1、testing-policy-doc-req-20261007-001.test.mjs#DOC-01）。 */
test('SC-DEVTEST-API-01 规范首次保存与双文档落盘', async () => {
  await ensureService();
  resetWorld();
  const f = fixture();
  const r = await saveDt(f, SUB_ON);
  // 预期 1：保存成功，设置回读归一且真实落盘
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.settings.developmentTesting.subcutaneousTdd.enabled, true);
  assert.equal(JSON.parse(f.fs.readTextFile(SETTINGS_FILE)).developmentTesting.subcutaneousTdd.enabled, true, '设置应真实落盘');
  // 预期 2：规范同步状态 synced，两目标均为新建
  assert.equal(r.json.policyDoc.status, 'synced');
  assert.equal(r.json.policyDoc.doc.status, 'created');
  assert.equal(r.json.policyDoc.agents.status, 'created');
  // 预期 3：规范文档内容——版本标记、开关如实、缺省命令
  const doc = f.fs.readTextFile(DOC_FILE);
  assert.match(doc, /<!-- agent-team-board:testing-policy schema=1 version=[0-9a-f]{12} -->/);
  assert.match(doc, /# 开发与测试规范（agent-team-board 托管）/);
  assert.match(doc, /- 皮下测试驱动开发（Subcutaneous TDD）：开启/);
  assert.match(doc, /View–Action 分层/, '皮下 TDD 开启须展开分层规则');
  assert.match(doc, /- 模拟环境（MEIT）：关闭/);
  assert.match(doc, /- 项目分支覆盖率 100% 门槛：关闭/);
  assert.match(doc, /- 单例 \/ 全量测试命令：npm test\n/);
  // 预期 4：AGENTS.md 托管区块完整（起止标记 + 版本行 + body 哈希行）
  const agents = f.fs.readTextFile(AGENTS_FILE);
  assert.ok(agents.includes(BLOCK_START) && agents.includes(BLOCK_END), '托管区块起止标记齐备');
  assert.match(agents, /<!-- version=[0-9a-f]{12} -->/);
  assert.match(agents, /<!-- body-sha256=[0-9a-f]{64} -->/);
  assert.match(agents, /详细规范见 docs\/testing-policy\.md/);
});

/** 场景：MEIT 开启前服务端强制库选择核验——本地库版本服务端回填（不采信自报），不合法整体拒绝不落半截。 单号 REQ-20261007-001（来源 testing-routes-req-20261007-001.test.mjs#R1；MEIT-01～03 为条目 README 验收口径）。 */
test('SC-DEVTEST-API-02 MEIT 开启核验闸门与版本回填', async () => {
  await ensureService();
  resetWorld();
  seedMockLibrary();
  const f = fixture();
  // 预期 1：非法库（npm 来源无适配器）→ 400 且磁盘保持未开启（不落半截）
  const bad = await saveDt(f, { meit: { enabled: true, stack: 'node-js', library: { name: 'unknown-lib', source: 'npm', location: '', revision: '' } } });
  assert.equal(bad.status, 400);
  assert.match(bad.json.error, /MEIT 开启校验未通过/);
  assert.match(bad.json.error, /暂无适配器核验能力/);
  assert.equal(f.fs.exists(SETTINGS_FILE), false, '校验失败不得落盘');
  // 预期 2：本地库合法 → 保存成功，revision/location 由服务端回填（自报 0.0.1 不采信）
  const ok = await saveDt(f, { meit: { enabled: true, stack: 'node-js', library: { name: 'litenvi-node', source: 'local', location: LIB_ROOT, revision: '0.0.1-客户端自报' } } });
  assert.equal(ok.status, 200);
  const lib = ok.json.settings.developmentTesting.meit.library;
  assert.equal(lib.revision, '9.9.9', '版本应取库 package.json 实际值');
  assert.equal(lib.location, LIB_ROOT);
  assert.equal(ok.json.policyDoc.status, 'synced');
  const doc = f.fs.readTextFile(DOC_FILE);
  assert.match(doc, /- 模拟环境（MEIT）：开启（首期仅 Node\.js 应用）/);
  assert.match(doc, /- 依赖标识：litenvi-node@9\.9\.9（可迁移标识；本机绝对路径仅作本地解析信息）/);
  assert.match(doc, /零真实网络请求/);
});

/** 场景：库选择只读核验——本地路径/缺失/项目非 Node 应用/GitHub 未确认与已确认/非法来源，核验不写任何文件。 单号 REQ-20261007-001（来源 testing-routes-req-20261007-001.test.mjs#R2、development-testing MEIT-01～03）。 */
test('SC-DEVTEST-API-03 库选择只读核验矩阵', async () => {
  await ensureService();
  resetWorld();
  seedMockLibrary();
  const f = fixture();
  const libPkg = f.fs.readTextFile(`${LIB_ROOT}/package.json`);
  // 预期 1：本地库合法——版本/真实路径服务端解析，能力清单来自适配器
  let r = await validate(f, { stack: 'node-js', library: { name: 'litenvi-node', source: 'local', location: LIB_ROOT, revision: '' } });
  assert.equal(r.status, 200);
  assert.equal(r.json.ok, true);
  assert.equal(r.json.stack, 'node-js');
  assert.equal(r.json.library.revision, '9.9.9');
  assert.equal(r.json.library.location, LIB_ROOT);
  assert.deepEqual(r.json.capabilities,
    ['vm', 'memory-filesystem', 'process', 'git', 'clock', 'storage', 'http-mock', 'network-guard']);
  assert.equal(r.json.capabilitiesVerified, true);
  // 预期 2：本地路径不存在
  r = await validate(f, { library: { name: 'litenvi-node', source: 'local', location: '/mock/libs/absent' } });
  assert.equal(r.json.ok, false);
  assert.match(r.json.reason, /本地库路径不存在/);
  // 预期 3：项目根缺 package.json（非 Node.js 应用整体拒绝）
  liteFs.rmSync(`${PROJECT_ROOT}/package.json`);
  r = await validate(f, { library: { name: 'litenvi-node', source: 'local', location: LIB_ROOT } });
  assert.equal(r.json.ok, false);
  assert.match(r.json.reason, /未在项目根检测到 package\.json/);
  liteFs.writeFileSync(`${PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'demo-app', version: '1.0.0' }));
  // 预期 4：GitHub 来源未确认 → requiresConfirmation；确认后通过且能力不标已核验
  const gh = { name: 'litenvi-node', source: 'github', location: 'https://github.com/example/litenvi-node', revision: 'v9.9.9' };
  r = await validate(f, { stack: 'node-js', library: gh });
  assert.equal(r.json.ok, false);
  assert.equal(r.json.requiresConfirmation, true);
  assert.match(r.json.reason, /人工确认/);
  r = await validate(f, { stack: 'node-js', library: gh, confirmed: true });
  assert.equal(r.json.ok, true);
  assert.equal(r.json.capabilitiesVerified, false, 'GitHub 来源人工确认，不做本机能力核验');
  // 预期 5：非法来源
  r = await validate(f, { library: { name: 'litenvi-node', source: 'npm', location: '', revision: '' } });
  assert.equal(r.json.ok, false);
  assert.match(r.json.reason, /来源非法/);
  // 预期 6：核验只读——库文件与设置均无改动
  assert.equal(f.fs.readTextFile(`${LIB_ROOT}/package.json`), libPkg, '核验不得改动库文件');
  assert.equal(f.fs.exists(SETTINGS_FILE), false, '核验不得写任务设置');
});

/** 场景：重复保存幂等不重写；已有 AGENTS.md 只追加托管区块（人工内容逐字在前）；关闭后如实关闭不残留开启规则。 单号 REQ-20261007-001（来源 testing-policy-doc-req-20261007-001.test.mjs#DOC-02、DOC-01 人工保留）。 */
test('SC-DEVTEST-API-04 幂等保存、人工保留与关闭无残留', async () => {
  await ensureService();
  resetWorld();
  const f = fixture();
  // 预期 1：首次创建 → 再次同配置保存 unchanged
  let r = await saveDt(f, SUB_ON);
  assert.equal(r.json.policyDoc.doc.status, 'created');
  r = await saveDt(f, SUB_ON);
  assert.equal(r.status, 200);
  assert.equal(r.json.policyDoc.status, 'synced');
  assert.equal(r.json.policyDoc.doc.status, 'unchanged');
  assert.equal(r.json.policyDoc.agents.status, 'unchanged');
  // 预期 2：已有 AGENTS.md（人工内容、无区块）→ 追加且人工段逐字在前
  resetWorld();
  f.fs.writeTextFile(AGENTS_FILE, '# 项目协作约定\n\n- 人工规则一：提交信息带单号。\n');
  r = await saveDt(f, SUB_ON);
  assert.equal(r.json.policyDoc.agents.status, 'appended');
  const agents = f.fs.readTextFile(AGENTS_FILE);
  assert.ok(agents.startsWith('# 项目协作约定\n\n- 人工规则一：提交信息带单号。\n'), '人工内容逐字在前');
  assert.ok(agents.includes(BLOCK_START) && agents.includes(BLOCK_END), '托管区块追加在后');
  // 预期 3：关闭开关 → 文档如实「关闭」，开启态规则行不残留，区块替换
  r = await saveDt(f, { subcutaneousTdd: { enabled: false } });
  assert.equal(r.json.policyDoc.status, 'synced');
  assert.equal(r.json.policyDoc.doc.status, 'replaced');
  assert.equal(r.json.policyDoc.agents.status, 'replaced');
  const doc = f.fs.readTextFile(DOC_FILE);
  assert.match(doc, /- 皮下测试驱动开发（Subcutaneous TDD）：关闭/);
  assert.doesNotMatch(doc, /View–Action 分层/, '关闭后不得残留开启态规则');
  assert.match(doc, /## 始终有效的既有规则（不随开关解除）/, '既有规则段保留');
});

/** 场景：人工同名文档与被编辑的托管区块判冲突——原文逐字不动、不写任何目标、回包如实不报成功。 单号 REQ-20261007-001（来源 testing-policy-doc-req-20261007-001.test.mjs#DOC-03）。 */
test('SC-DEVTEST-API-05 冲突如实不覆盖', async () => {
  await ensureService();
  resetWorld();
  const f = fixture();
  // 预期 1：docs/testing-policy.md 已存在且非系统生成 → conflict，原文不动，AGENTS 不写
  const humanDoc = '# 我的构建说明\n\n人工维护，与看板无关。\n';
  f.fs.writeTextFile(DOC_FILE, humanDoc);
  let r = await saveDt(f, SUB_ON);
  assert.equal(r.status, 200, '冲突不拒绝保存配置本身');
  assert.equal(r.json.policyDoc.status, 'conflict');
  assert.match(r.json.policyDoc.doc.reason, /非系统生成/);
  assert.equal(r.json.policyDoc.agents.status, 'conflict');
  assert.equal(f.fs.readTextFile(DOC_FILE), humanDoc, '人工文档原文逐字不动');
  assert.equal(f.fs.exists(AGENTS_FILE), false, '冲突时不得写另一目标');
  // 预期 2：AGENTS.md 托管区块被人工编辑（body 哈希不洽）→ conflict，原文不动
  resetWorld();
  const tampered = [
    BLOCK_START,
    '<!-- version=deadbeefcafe -->',
    '- 被人工改写的规范行',
    '<!-- body-sha256=${"0".repeat(64)} -->',
    BLOCK_END,
  ].join('\n');
  f.fs.writeTextFile(AGENTS_FILE, `# 项目协作约定\n\n${tampered}\n`);
  r = await saveDt(f, SUB_ON);
  assert.equal(r.json.policyDoc.status, 'conflict');
  assert.match(r.json.policyDoc.agents.reason, /被人工编辑/);
  assert.equal(f.fs.readTextFile(AGENTS_FILE), `# 项目协作约定\n\n${tampered}\n`, '被编辑区块原文不动');
  assert.equal(f.fs.exists(DOC_FILE), false, '冲突时不得写另一目标');
});

/** 场景：载荷边界——布尔严格校验整体拒绝；空体局部保存；testCommands 缺省与非法回退 npm test、合法数组如实展开。 单号 REQ-20261007-001（来源 testing-routes-req-20261007-001.test.mjs#R6）。 */
test('SC-DEVTEST-API-06 载荷边界与测试命令回退', async () => {
  await ensureService();
  resetWorld();
  const f = fixture();
  // 预期 1：非法布尔整体 400
  let r = await qualitySave(f, { quality: { enforceChangedBranch100: 'yes' } });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /必须是布尔值/);
  r = await qualitySave(f, { developmentTesting: '开' });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /developmentTesting 必须是对象/);
  r = await qualitySave(f, { developmentTesting: { subcutaneousTdd: { enabled: 'yes' } } });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /enabled 必须是布尔值/);
  assert.equal(f.fs.exists(SETTINGS_FILE), false, '非法载荷不得落盘');
  // 预期 2：空体保存 → 200，设置归一保留，文档按默认关闭生成
  r = await qualitySave(f, {});
  assert.equal(r.status, 200);
  assert.equal(r.json.settings.developmentTesting.subcutaneousTdd.enabled, false);
  assert.equal(r.json.policyDoc.status, 'synced');
  // 预期 3：testCommands 合法数组如实展开；非数组回退 npm test
  r = await qualitySave(f, { testCommands: ['npm run test:all', 'node scripts/tests/run-all.mjs'] });
  assert.match(f.fs.readTextFile(DOC_FILE), /- 单例 \/ 全量测试命令：npm run test:all；node scripts\/tests\/run-all\.mjs\n/);
  r = await qualitySave(f, { testCommands: 'npm test' });
  assert.equal(r.status, 200);
  assert.match(f.fs.readTextFile(DOC_FILE), /- 单例 \/ 全量测试命令：npm test\n/, '非数组 testCommands 回退缺省');
});

/** 场景：请求边界——缺 project、未注册项目、注册但未初始化看板逐路由同口径拒绝。 单号 REQ-20261007-001（来源 testing-routes-req-20261007-001.test.mjs#R4 HTTP 面）。 */
test('SC-DEVTEST-API-07 请求边界与项目资格', async () => {
  await ensureService();
  resetWorld(['/mock/uninit']);
  liteFs.mkdirSync('/mock/uninit', { recursive: true }); // 已注册但无看板
  const f = fixture();
  // 预期 1：缺 project
  let r = await f.request('POST', '/api/tasks/quality', {});
  assert.equal(r.status, 400);
  assert.match(r.json.error, /缺少 project/);
  // 预期 2：未注册项目
  r = await f.request('POST', `/api/tasks/quality?project=${encodeURIComponent('/mock/other')}`, {});
  assert.equal(r.status, 400);
  assert.match(r.json.error, /项目未注册/);
  // 预期 3：已注册但未初始化（无 agent-team-board）
  r = await f.request('POST', `/api/development-testing/validate?project=${encodeURIComponent('/mock/uninit')}`, { selection: null });
  assert.equal(r.status, 400);
  assert.match(r.json.error, /请先初始化/);
  // 预期 4：证据路由同口径
  r = await f.request('GET', `/api/testing/evidence?project=${encodeURIComponent('/mock/other')}&item=REQ-20261001-001`);
  assert.equal(r.status, 400);
  assert.match(r.json.error, /项目未注册/);
  // 预期 5：注册表不可读 → 明确报错不静默放行
  liteFs.rmSync(REGISTRY_FILE);
  r = await f.request('GET', `/api/testing/evidence${P}&item=REQ-20261001-001`);
  assert.equal(r.status, 400);
  assert.match(r.json.error, /项目注册表不可读/);
  // 预期 6：注册表 projects 非数组 → 主项目同样视为未注册（不隐式登记）
  f.fs.writeTextFile(REGISTRY_FILE, JSON.stringify({ version: 1, projects: 'demo-app' }));
  r = await evidenceGet(f, 'REQ-20261001-001');
  assert.equal(r.status, 400);
  assert.match(r.json.error, /项目未注册/);
});

/** 场景：证据读取——无证据空态不虚构通过；完整证据行关联/红绿两阶段/全量计数齐备。 单号 REQ-20261007-001（来源 testing-evidence-req-20261007-001.test.mjs#TAB-02、CASE-01～03）。 */
test('SC-DEVTEST-API-08 证据空态与完整展示', async () => {
  await ensureService();
  resetWorld();
  const f = fixture();
  // 预期 1：无任何证据 → empty 空态
  let r = await evidenceGet(f, 'REQ-20261001-001');
  assert.equal(r.status, 200);
  assert.equal(r.json.evidence.status, 'empty');
  assert.equal(r.json.cases.empty, true);
  assert.deepEqual(r.json.cases.rows, []);
  assert.equal(r.json.cases.totals, null);
  assert.equal(r.json.cases.analysisRed, false);
  assert.equal(r.json.cases.developVerified, false);
  assert.equal(r.json.coverage.status, 'empty');
  assert.equal(r.json.coverageView.gate.enabled, false);
  assert.equal(r.json.coverageView.gate.state, 'off', '门槛未开启时门禁恒 off');
  // 预期 2：完整证据 → 行关联方法、红→绿两阶段、全量计数
  seedEvidence(f, 'REQ-20261001-001');
  r = await evidenceGet(f, 'REQ-20261001-001');
  assert.equal(r.json.evidence.status, 'ok');
  assert.deepEqual(r.json.cases.rows.map(row => row.id), ['SET-02', 'SET-03'], '用例按稳定 ID 排序');
  assert.deepEqual(r.json.cases.rows[0].methods, ['AM-02'], '行关联方法计划');
  assert.deepEqual(r.json.cases.rows[0].analysis, { status: 'red', reason: 'ERR_ASSERTION' });
  assert.deepEqual(r.json.cases.rows[0].develop, { status: 'pass', reason: '' });
  assert.equal(r.json.cases.analysisRed, true, '分析红灯阶段如实');
  assert.equal(r.json.cases.developVerified, true, '开发全绿才可验证');
  assert.deepEqual(r.json.cases.totals, {
    total: 2, passed: 2, failed: 0, skipped: 0, todo: 0, cancelled: 0, unrun: 0, durationMs: 12, nodeVersion: 'v24.0.0',
  });
});

/** 场景：证据部分损坏/缺失明确列问题且行回退未执行；runId 过期判 stale 保留摘要；损坏判 broken；BUG 条目读 bugs 目录；非法编号 400。 单号 REQ-20261007-001（来源 testing-evidence-req-20261007-001.test.mjs#CASE-04、COV Bug）。 */
test('SC-DEVTEST-API-09 证据损坏缺失、过期与条目归属', async () => {
  await ensureService();
  resetWorld();
  const f = fixture();
  // 预期 1：analysis-red 损坏 + full-results 缺失 → partial 且逐项列明，行不虚构通过
  const dir = seedEvidence(f, 'REQ-20261001-001');
  f.fs.writeTextFile(`${dir}/tests/analysis-red.json`, '{bad json');
  liteFs.rmSync(`${dir}/tests/full-results.json`);
  let r = await evidenceGet(f, 'REQ-20261001-001');
  assert.equal(r.json.evidence.status, 'partial');
  assert.ok(r.json.evidence.problems.some(p => /证据文件损坏.*analysis-red\.json/.test(p)), '损坏逐项列明');
  assert.ok(r.json.evidence.problems.some(p => /证据文件缺失.*full-results\.json/.test(p)), '缺失逐项列明');
  assert.deepEqual(r.json.cases.rows[0].analysis, { status: '未执行', reason: '' }, '损坏不虚构红灯/通过');
  assert.equal(r.json.cases.totals, null, '全量计数缺失不虚构');
  // 预期 2：runId 不一致 → stale 且保留当前摘要；一致 → ok
  r = await evidenceGet(f, 'REQ-20261001-001', 'run-b');
  assert.equal(r.json.coverage.status, 'stale');
  assert.match(r.json.coverage.problems[0], /runId（run-a）与请求（run-b）不一致/);
  assert.equal(r.json.coverage.summary.runId, 'run-a', 'stale 保留可读摘要');
  r = await evidenceGet(f, 'REQ-20261001-001', 'run-a');
  assert.equal(r.json.coverage.status, 'ok');
  // 预期 3：覆盖率摘要损坏 → broken
  f.fs.writeTextFile(`${dir}/coverage/summary.json`, '{bad');
  r = await evidenceGet(f, 'REQ-20261001-001');
  assert.equal(r.json.coverage.status, 'broken');
  assert.match(r.json.coverage.problems[0], /coverage\/summary\.json 损坏/);
  // 预期 4：BUG 条目读 data/bugs
  seedEvidence(f, 'BUG-20261001-002', 'bugs');
  r = await evidenceGet(f, 'BUG-20261001-002');
  assert.equal(r.status, 200);
  assert.equal(r.json.cases.rows.length, 2, 'BUG 条目证据从 bugs 目录读取');
  // 预期 5：非法编号
  for (const item of ['REQ-1', 'item-x', '../etc/passwd']) {
    r = await evidenceGet(f, item);
    assert.equal(r.status, 400, `非法编号 ${item} 应 400`);
    assert.match(r.json.error, /条目编号非法/);
  }
});

/** 场景：覆盖率门禁四态——off（未开启）/unmeasured（开启无证据）/passed（complete 实际计数）/failed，changed/all 独立、uncovered 与报告可用性透出。 单号 REQ-20261007-001（来源 testing-evidence-req-20261007-001.test.mjs#COV 门禁）。 */
test('SC-DEVTEST-API-10 覆盖率门禁四态', async () => {
  await ensureService();
  resetWorld();
  const f = fixture();
  // 预期 1：开启门槛后无摘要 → unmeasured（先经保存接口开启，走真实设置链）
  let r = await qualitySave(f, { quality: { enforceChangedBranch100: true } });
  assert.equal(r.status, 200);
  assert.equal(r.json.settings.quality.enforceChangedBranch100, true);
  r = await evidenceGet(f, 'REQ-20261001-001');
  assert.equal(r.json.coverageView.gate.enabled, true);
  assert.equal(r.json.coverageView.gate.state, 'unmeasured');
  // 预期 2：changed.complete=true → passed；changed/all 计数独立透出
  seedEvidence(f, 'REQ-20261001-001');
  const dir = `${BOARD_ROOT}/data/requirements/REQ-20261001-001`;
  f.fs.writeTextFile(`${dir}/coverage/summary.json`, JSON.stringify({
    runId: 'run-a', tool: 'V8', generatedAt: NOW,
    changed: { covered: 10, total: 10, complete: true, uncovered: [] },
    all: { covered: 80, total: 100, complete: false },
  }));
  r = await evidenceGet(f, 'REQ-20261001-001');
  assert.equal(r.json.coverageView.gate.state, 'passed', '门禁按 changed 实际计数判定');
  assert.deepEqual(r.json.coverageView.changed, { covered: 10, total: 10 });
  assert.deepEqual(r.json.coverageView.all, { covered: 80, total: 100 });
  assert.equal(r.json.coverageView.htmlAvailable, true, '已归档报告可用');
  assert.equal(r.json.coverageView.tool, 'V8');
  // 预期 3：changed.complete=false → failed，uncovered 位置透出
  f.fs.writeTextFile(`${dir}/coverage/summary.json`, JSON.stringify({
    runId: 'run-a', tool: 'V8', generatedAt: NOW,
    changed: { covered: 9, total: 10, complete: false, uncovered: [{ id: 'fn-late', count: 0, location: { start: { line: 3, column: 1 }, end: { line: 3, column: 12 } } }] },
    all: { covered: 80, total: 100, complete: false },
  }));
  r = await evidenceGet(f, 'REQ-20261001-001');
  assert.equal(r.json.coverageView.gate.state, 'failed');
  assert.equal(r.json.coverageView.uncovered.length, 1);
  assert.equal(r.json.coverageView.uncovered[0].location.start.line, 3);
});

/** 场景：归档覆盖率 HTML 只读报告——存在返原文、未归档 404、非法编号 400，绑定项目无任意路径。 单号 REQ-20261007-001（来源 testing-routes-req-20261007-001.test.mjs#R3）。 */
test('SC-DEVTEST-API-11 报告读取与未归档', async () => {
  await ensureService();
  resetWorld();
  const f = fixture();
  const report = (item) => f.request('GET', `/api/testing/report${P}&item=${encodeURIComponent(item)}`);
  // 预期 1：未归档 → 404
  let r = await report('REQ-20261001-001');
  assert.equal(r.status, 404);
  assert.match(r.json.error, /尚未归档覆盖率 HTML 报告/);
  // 预期 2：归档后返回 text/html 原文
  seedEvidence(f, 'REQ-20261001-001');
  r = await report('REQ-20261001-001');
  assert.equal(r.status, 200);
  assert.equal(r.json, null, '回包为 HTML 原文而非 JSON');
  assert.match(r.text, /<!doctype html><title>coverage report<\/title>/);
  // 预期 3：非法编号 400
  r = await report('nope');
  assert.equal(r.status, 400);
  assert.match(r.json.error, /条目编号非法/);
});

/** 场景：服务面边界——health 透传、看板页可达、静态资源方法不允许、跨站 Origin 403、ghost 注册项目 500。 单号 REQ-20261007-001（来源 testing-routes-req-20261007-001.test.mjs#R5）。 */
test('SC-DEVTEST-API-12 服务面边界', async () => {
  await ensureService();
  resetWorld(['/mock/ghost']); // 注册但磁盘不存在 → realpath 抛非业务错误
  const f = fixture();
  // 预期 1：health 透传与看板页可达
  let r = await f.request('GET', '/api/health');
  assert.equal(r.status, 200);
  assert.equal(r.json === null, false, 'health 返回 JSON');
  r = await f.request('GET', '/');
  assert.equal(r.status, 200, '看板页可达');
  // 预期 2：静态资源只读——POST 不允许
  r = await f.request('POST', '/style.css', {});
  assert.equal(r.status, 405);
  // 预期 3：跨站 Origin 403（恶意网页无法携带合法源调用 API）
  r = await f.request('GET', '/api/health', undefined, { origin: 'http://evil.example' });
  assert.equal(r.status, 403);
  // 预期 4：ghost 注册项目（磁盘不存在）→ 500
  r = await f.request('GET', `/api/testing/evidence?project=${encodeURIComponent('/mock/ghost')}&item=REQ-20261001-001`);
  assert.equal(r.status, 500);
});
