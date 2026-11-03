// 开发测试规范 API 路由黑盒用例：lite 黑盒世界（真实生产服务进程内 + 隔离内存卷），
// 经 fixture.environment.http.request 直调真实服务端面，覆盖路由与服务回归。
// 覆盖面：R1 quality 保存 + MEIT 校验 + 非法布尔、R2 库选择核验、R4 未注册/未初始化/非法
// 条目、R5 静态/405/跨站 403/AtbError 400/ghost 500/透传、R6 空体与局部保存、R7 重铸为
// 真实 HTTP（缺 project、projects 非数组、坏 JSON 体回退空体）。
// 退役口径（REQ-20261031-004 同批）：R4/R7 的模块直连断言（handleTestingApiRoutes 直调、
// fake req/res 流）非黑盒形态，全部退役；R7「注册表不可读」（HOME 指向缺失文件）在 lite
// 世界结构性不可复现（homedir 为真实主目录），随 VM 装配退役；R8 缺省环境启动改由
// testing-server.test.mjs 真实进程承接。跨站 403 依赖 harness 请求面新增 headers 透传。
// 用例注释格式：用例上方一行「场景」；断言按「预期 1/2/…」逐条注释。
// 单号：REQ-20261007-001；来源 scripts/tests/testing-routes-req-20261007-001.test.mjs。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBoard, PROJECT_ROOT, REGISTRY_FILE } from '../lite-board.mjs';

const LIB = '/mock/lib/litenvi-node';
const QUALITY = `/api/tasks/quality?project=${encodeURIComponent(PROJECT_ROOT)}`;
const VALIDATE = `/api/development-testing/validate?project=${encodeURIComponent(PROJECT_ROOT)}`;
const q = (project) => `/api/tasks/quality?project=${encodeURIComponent(project)}`;

// Node.js 项目 + 本地 litenvi-node 库播种（MEIT 校验形态）
function seedNodeProject(filesystem) {
  filesystem.writeFileSync(`${PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'proj', version: '1.0.0' }));
  filesystem.writeFileSync(`${LIB}/package.json`, JSON.stringify({ name: 'litenvi-node', version: '9.9.9' }));
  filesystem.writeFileSync(`${LIB}/environment.mjs`, 'export const buildMockEnvironment = () => {};\n');
  filesystem.writeFileSync(`${LIB}/network-guard.cjs`, '// guard\n');
}

/** 场景：R1 quality 局部保存 + 规范同步；MEIT 开启先校验库选择，无效库与非法布尔整体拒绝。 */
test('R1 quality 保存、规范同步与 MEIT 校验', async t => {
  const f = await openBoard(t, { seed: seedNodeProject });
  const http = f.environment.http;
  // 预期 1：quality 开关保存成功并持久化，规范文档落盘
  let r = await http.request('POST', QUALITY, { quality: { enforceChangedBranch100: true } });
  assert.equal(r.status, 200, '保存成功');
  assert.equal(r.json.settings.quality.enforceChangedBranch100, true, 'quality 持久化');
  assert.equal(r.json.policyDoc.status, 'synced', '规范文档同步状态返回');
  assert.equal(f.environment.fs.exists(`${PROJECT_ROOT}/docs/testing-policy.md`), true, '规范文档落盘');
  assert.equal(f.environment.fs.exists(`${PROJECT_ROOT}/AGENTS.md`), true, 'AGENTS 入口创建');
  // 输入：皮下 TDD + MEIT 开启（本地库经校验）
  r = await http.request('POST', QUALITY, {
    developmentTesting: { subcutaneousTdd: { enabled: true }, meit: { enabled: true, library: { source: 'local', location: LIB, revision: '' } } },
  });
  // 预期 2：MEIT 开启持久化且版本来自校验解析结果
  assert.equal(r.status, 200, 'MEIT 开启（本地库）保存成功');
  assert.equal(r.json.settings.developmentTesting.meit.enabled, true, 'MEIT 开启持久化');
  assert.equal(r.json.settings.developmentTesting.meit.library.revision, '9.9.9', '版本来自校验解析结果');
  // 输入：MEIT 开启但库路径不存在
  r = await http.request('POST', QUALITY, {
    developmentTesting: { meit: { enabled: true, library: { source: 'local', location: '/mock/nope', revision: 'x' } } },
  });
  // 预期 3：无效库启用拒绝（不落半截）
  assert.equal(r.status, 400, '无效库启用拒绝');
  assert.match(r.json.error, /不存在|本地库/, '拒绝原因定位');
  // 输入：非法布尔
  r = await http.request('POST', QUALITY, { quality: { enforceChangedBranch100: 'yes' } });
  // 预期 4：非法布尔服务端整体拒绝且失败不返回设置
  assert.equal(r.status, 400, '非法布尔拒绝');
  assert.equal(r.json.settings, undefined, '失败不返回设置');
});

/** 场景：R2 库选择核验（只读，不下载安装）——本地库解析版本、GitHub 需人工确认、非法来源拒绝。 */
test('R2 development-testing 库选择核验', async t => {
  const f = await openBoard(t, { seed: seedNodeProject });
  const http = f.environment.http;
  let r = await http.request('POST', VALIDATE, { selection: { stack: 'node-js', library: { name: 'litenvi-node', source: 'local', location: LIB, revision: '' } } });
  // 预期 1：本地库校验通过且解析版本返回
  assert.equal(r.status, 200, '校验请求成功');
  assert.equal(r.json.ok, true, '本地库校验通过');
  assert.equal(r.json.library.revision, '9.9.9', '解析版本返回');
  r = await http.request('POST', VALIDATE, { selection: { stack: 'node-js', library: { name: 'litenvi-node', source: 'github', location: 'https://github.com/a/litenvi-node', revision: 'v1' } } });
  // 预期 2：未人工确认的 GitHub 来源不通过并标注需确认
  assert.equal(r.json.ok, false, '未确认 GitHub 来源不通过');
  assert.equal(r.json.requiresConfirmation, true, '标注需人工确认');
  r = await http.request('POST', VALIDATE, { selection: { library: { name: 'x', source: 'npm' } } });
  // 预期 3：非法来源拒绝
  assert.equal(r.json.ok, false, '非法来源拒绝');
});

/** 场景：R4 路由边界——未注册项目、未初始化项目与非法条目编号拒绝。 */
test('R4 未注册、未初始化与非法条目拒绝', async t => {
  const f = await openBoard(t, { seed: seedNodeProject });
  const http = f.environment.http;
  // 预期 1：未注册项目拒绝（不隐式登记）
  let r = await http.request('POST', q('/mock/other'), { quality: { enforceChangedBranch100: true } });
  assert.equal(r.status, 400, '未注册项目拒绝');
  assert.match(r.json.error, /未注册/, '原因明确');
  // 输入：注册未初始化目录（有 package.json 无板数据）
  f.environment.fs.writeTextFile('/mock/bare/package.json', '{}');
  const registry = JSON.parse(f.environment.fs.readTextFile(REGISTRY_FILE));
  registry.projects.push('/mock/bare');
  f.environment.fs.writeTextFile(REGISTRY_FILE, JSON.stringify(registry));
  r = await http.request('POST', q('/mock/bare'), { quality: { enforceChangedBranch100: true } });
  // 预期 2：未初始化项目拒绝并提示初始化
  assert.equal(r.status, 400, '未初始化项目拒绝');
  assert.match(r.json.error, /未找到 agent-team-board/, '提示初始化');
  // 预期 3：非法条目编号 400
  r = await http.request('GET', `/api/testing/evidence?project=${encodeURIComponent(PROJECT_ROOT)}&item=NOT-ID`);
  assert.equal(r.status, 400, '非法条目编号拒绝');
});

/** 场景：R5 服务回归——静态资源、405、跨站 403 先于路由、AtbError 400、非预期 500、既有 API 透传。 */
test('R5 服务面回归（静态/405/403/400/500/透传）', async t => {
  const f = await openBoard(t, { seed: seedNodeProject });
  const http = f.environment.http;
  // 预期 1：既有 API 透传
  let r = await http.request('GET', '/api/health');
  assert.equal(r.status, 200, '既有 API 透传');
  assert.equal(r.json.ok, true, 'health 载荷');
  // 预期 2：静态首页与子路径 GET 200，非 GET 405
  r = await http.request('GET', '/');
  assert.equal(r.status, 200, '静态首页');
  r = await http.request('GET', '/style.css');
  assert.equal(r.status, 200, '静态子路径');
  r = await http.request('POST', '/style.css', {});
  assert.equal(r.status, 405, '非 GET 静态请求 405');
  // 预期 3：跨站 Origin 403（防护先于新路由与既有路由）
  r = await http.request('POST', QUALITY, { quality: { enforceChangedBranch100: true } }, { origin: 'https://evil.example' });
  assert.equal(r.status, 403, '跨站 Origin 拒绝');
  assert.match(r.json.error, /跨站/, '拒绝原因');
  // 预期 4：AtbError 业务非法值 400
  r = await http.request('POST', QUALITY, { quality: null });
  assert.equal(r.status, 400, '业务非法值 400');
  // 输入：注册表含磁盘上不存在的项目路径（realpath 抛非业务错误）
  const registry = JSON.parse(f.environment.fs.readTextFile(REGISTRY_FILE));
  registry.projects.push('/mock/ghost');
  f.environment.fs.writeTextFile(REGISTRY_FILE, JSON.stringify(registry));
  r = await http.request('POST', q('/mock/ghost'), { quality: { enforceChangedBranch100: true } });
  // 预期 5：非预期错误 500
  assert.equal(r.status, 500, '非预期错误 500');
});

/** 场景：R6 载荷边界——空体保存、无 meit 局部保存、非法命令数组回落默认、合法命令写入。 */
test('R6 请求体与载荷边界', async t => {
  const f = await openBoard(t, { seed: seedNodeProject });
  const http = f.environment.http;
  // 预期 1：空请求体按空 patch 保存成功且不改动配置
  let r = await http.request('POST', QUALITY);
  assert.equal(r.status, 200, '空体保存成功');
  assert.equal(r.json.settings.quality.enforceChangedBranch100, false, '空体不改动配置');
  // 输入：只保存皮下 TDD（无 meit 键）+ 非法 testCommands
  r = await http.request('POST', QUALITY, { developmentTesting: { subcutaneousTdd: { enabled: true } }, testCommands: 'not-array' });
  // 预期 2：无 meit 局部保存成功，非法命令数组回落默认命令
  assert.equal(r.status, 200, '无 meit 局部保存成功');
  assert.equal(r.json.settings.developmentTesting.subcutaneousTdd.enabled, true, '皮下 TDD 开启');
  assert.match(f.environment.fs.readTextFile(`${PROJECT_ROOT}/docs/testing-policy.md`), /npm test/, '非法命令数组回落默认命令');
  // 输入：合法命令数组
  r = await http.request('POST', QUALITY, { quality: { enforceChangedBranch100: false }, testCommands: ['node scripts/tests/run-all.mjs'] });
  // 预期 3：核验命令写入规范文档
  assert.equal(r.status, 200, '带命令保存成功');
  assert.match(f.environment.fs.readTextFile(`${PROJECT_ROOT}/docs/testing-policy.md`), /run-all\.mjs/, '核验命令写入');
  // 预期 4：report 非法条目 400
  r = await http.request('GET', `/api/testing/report?project=${encodeURIComponent(PROJECT_ROOT)}&item=NOT-ID`);
  assert.equal(r.status, 400, 'report 非法条目拒绝');
});

/** 场景：R7 真实 HTTP 重铸——缺 project 参数、注册表 projects 非数组判未注册、坏 JSON 请求体
 * 回退空体保存成功。 */
test('R7 缺参与注册表形态边界（真实 HTTP）', async t => {
  const f = await openBoard(t, { seed: seedNodeProject });
  const http = f.environment.http;
  // 预期 1：缺 project 参数 400
  let r = await http.request('POST', '/api/tasks/quality', { quality: { enforceChangedBranch100: true } });
  assert.equal(r.status, 400, '缺少 project 拒绝');
  assert.match(r.json.error, /缺少 project|未注册|项目/, '缺参拒绝原因');
  // 输入：注册表 projects 非数组
  f.environment.fs.writeTextFile(REGISTRY_FILE, JSON.stringify({ version: 1 }));
  r = await http.request('POST', QUALITY, { quality: { enforceChangedBranch100: true } });
  // 预期 2：非数组 projects 判项目未注册
  assert.equal(r.status, 400, '非数组 projects 判未注册');
  assert.match(r.json.error, /未注册/, '原因明确');
  // 输入：恢复注册表，发送坏 JSON 请求体
  f.environment.fs.writeTextFile(REGISTRY_FILE, JSON.stringify({ version: 1, projects: [PROJECT_ROOT], removed: [] }));
  r = await http.request('POST', QUALITY, '{broken');
  // 预期 3：请求体解析失败回退空对象，空 patch 保存成功
  assert.equal(r.status, 200, '请求流错误后回退空体保存成功');
});
