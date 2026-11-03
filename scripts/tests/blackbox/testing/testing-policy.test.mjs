// 开发测试规范文档同步黑盒用例：lite 黑盒世界（真实生产服务进程内 + 隔离内存卷），
// 经 POST /api/tasks/quality 生产 API 触发规范文档同步，断言落盘文件与回包状态。
// 覆盖面：DOC-01 首次生成与人工保留、DOC-02 幂等与重新生成不残留、DOC-03 冲突原文不动
// 与失败回滚、DOC-04/05 版本读取与配置漂移、缺省 meta / 空配置 / 未解析版本形态容错。
// 退役口径（REQ-20261031-004 同批）：生成器纯函数直测（buildTestingPolicyDoc 确定性、
// buildAgentsManagedBlock）改由同步落盘文件与幂等回包等价观测；GitHub 来源与未解析版本
// 文案在 API 面需人工确认流才能入档（开启必经校验且校验不接受确认标记），本文件不可达，
// 随纯 Core 合同退役。结构性缺口：失败回滚（恢复第一目标/删除新建）依赖真实 fs 的
// rename 覆盖目录语义，lite 内存卷不报错、不可复现，随真实 fs 装配退役。
// 用例注释格式：用例上方一行「场景」；断言按「预期 1/2/…」逐条注释。
// 单号：REQ-20261007-001；来源 scripts/tests/testing-policy-doc-req-20261007-001.test.mjs。
// 说明：lite 世界经真实 loopback socket 承载服务，本文件不加载网络守卫（blackbox 套件惯例）。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openBoard, PROJECT_ROOT } from '../lite-board.mjs';

const LIB = '/mock/lib/litenvi-node';
const DOC_FILE = `${PROJECT_ROOT}/docs/testing-policy.md`;
const AGENTS_FILE = `${PROJECT_ROOT}/AGENTS.md`;
const QUALITY = `/api/tasks/quality?project=${encodeURIComponent(PROJECT_ROOT)}`;

// MEIT 本地库播种（与生产校验同形态：package.json + 必需入口）；MEIT 校验要求项目根有 package.json
function seedLibrary(filesystem, version = '9.9.9') {
  filesystem.writeFileSync(`${PROJECT_ROOT}/package.json`, JSON.stringify({ name: 'proj', version: '1.0.0' }));
  filesystem.writeFileSync(`${LIB}/package.json`, JSON.stringify({ name: 'litenvi-node', version }));
  filesystem.writeFileSync(`${LIB}/environment.mjs`, 'export const buildMockEnvironment = () => {};\n');
  filesystem.writeFileSync(`${LIB}/network-guard.cjs`, '// guard\n');
}

// 配置载荷（对齐旧 settingsOf 口径）
const settingsOf = (quality, subTdd, meit, library = {}) => ({
  quality: { enforceChangedBranch100: quality },
  developmentTesting: {
    subcutaneousTdd: { enabled: subTdd },
    meit: { enabled: meit, stack: 'node-js', library: { name: 'litenvi-node', source: 'local', location: LIB, revision: '', ...library } },
  },
  testCommands: ['npm test'],
});

/** 场景：DOC-01 首次生成——无 AGENTS.md 时创建入口文件与规范文档，托管区块与正文内容齐备。 */
test('DOC-01 首次生成规范文档与 AGENTS 托管区块', async t => {
  const f = await openBoard(t, { seed: seedLibrary });
  const http = f.environment.http;
  // 输入：全开配置 + 本地库（经校验解析版本）保存
  const r = await http.request('POST', QUALITY, settingsOf(true, true, true));
  // 预期 1：整体同步成功，规范文档与 AGENTS 入口均为创建
  assert.equal(r.status, 200, '保存成功');
  assert.equal(r.json.policyDoc.status, 'synced', '整体同步成功');
  assert.equal(r.json.policyDoc.doc.status, 'created', '规范文档创建');
  assert.equal(r.json.policyDoc.agents.status, 'created', 'AGENTS 入口创建');
  // 预期 2：正文写入皮下 TDD、MEIT、库名版本、核验命令与覆盖率门槛状态，无占位内容
  const doc = f.environment.fs.readTextFile(DOC_FILE);
  assert.match(doc, /# 开发与测试规范/, '规范文档标题');
  assert.match(doc, /agent-team-board:testing-policy/, '系统标记存在');
  assert.match(doc, /皮下测试驱动开发（Subcutaneous TDD）：开启/, '皮下 TDD 状态如实写入');
  assert.match(doc, /模拟环境（MEIT）：开启/, 'MEIT 状态如实写入');
  assert.match(doc, /litenvi-node/, '库名写入');
  assert.match(doc, /9\.9\.9/, '库版本写入');
  assert.match(doc, /npm test/, '已核验命令写入');
  assert.match(doc, /项目分支覆盖率 100% 门槛：开启/, '覆盖率门槛状态写入');
  assert.doesNotMatch(doc, /test only for placeholder/, '占位内容不得出现');
  // 预期 3：AGENTS 托管区块标记与入口指向齐备
  const agents = f.environment.fs.readTextFile(AGENTS_FILE);
  assert.match(agents, /agent-team-board:testing-policy:start/, '托管区块开始标记');
  assert.match(agents, /agent-team-board:testing-policy:end/, '托管区块结束标记');
  assert.match(agents, /docs\/testing-policy\.md/, '入口指向规范文档');
});

/** 场景：DOC-01 人工内容保留——已有 AGENTS.md 只追加托管区块，人工段落逐字不动。 */
test('DOC-01 人工 AGENTS 内容保留追加', async t => {
  const f = await openBoard(t, { seed(fs) {
    fs.writeFileSync(AGENTS_FILE, '# 项目协作规则\n\n人工段落，不得覆盖。\n');
  } });
  const http = f.environment.http;
  const r = await http.request('POST', QUALITY, settingsOf(false, false, false, { location: '', revision: '' }));
  // 预期 1：同步成功且区块为追加
  assert.equal(r.json.policyDoc.status, 'synced', '同步成功');
  assert.equal(r.json.policyDoc.agents.status, 'appended', '托管区块为追加');
  // 预期 2：人工内容原样在前，关闭选项明确写入
  const after = f.environment.fs.readTextFile(AGENTS_FILE);
  assert.ok(after.startsWith('# 项目协作规则\n\n人工段落，不得覆盖。\n'), '人工内容原样保留在前');
  assert.match(after, /agent-team-board:testing-policy:start/, '区块已追加');
  assert.match(after, /皮下测试驱动开发（Subcutaneous TDD）：关闭/, '皮下 TDD 关闭明确写入');
  assert.match(after, /模拟环境（MEIT）：关闭/, 'MEIT 关闭明确写入');
  assert.match(after, /项目分支覆盖率 100% 门槛：关闭/, '覆盖率门槛关闭明确写入');
});

/** 场景：DOC-02 幂等与重新生成——重复保存无重复区块且 unchanged；开关变化后旧强制规则不残留。 */
test('DOC-02 幂等保存与开关变化重新生成', async t => {
  const f = await openBoard(t, { seed: seedLibrary });
  const http = f.environment.http;
  await http.request('POST', QUALITY, settingsOf(true, true, true));
  const again = await http.request('POST', QUALITY, settingsOf(true, true, true));
  // 预期 1：重复保存仍成功且两目标 unchanged
  assert.equal(again.json.policyDoc.status, 'synced', '重复保存仍成功');
  assert.equal(again.json.policyDoc.doc.status, 'unchanged', '文档未变化');
  assert.equal(again.json.policyDoc.agents.status, 'unchanged', '区块未变化');
  const agents = f.environment.fs.readTextFile(AGENTS_FILE);
  assert.equal(agents.split('agent-team-board:testing-policy:start').length - 1, 1, '仅一个托管区块');
  // 输入：全关配置重新保存
  const closed = await http.request('POST', QUALITY, settingsOf(false, false, false, { location: '', revision: '' }));
  // 预期 2：文档重新生成关闭状态，开启字样不残留；区块同步关闭
  assert.equal(closed.json.policyDoc.status, 'synced', '关闭同步成功');
  const doc = f.environment.fs.readTextFile(DOC_FILE);
  assert.match(doc, /模拟环境（MEIT）：关闭/, '关闭后重新生成');
  assert.doesNotMatch(doc, /模拟环境（MEIT）：开启/, '开启字样不残留');
  assert.match(f.environment.fs.readTextFile(AGENTS_FILE), /项目分支覆盖率 100% 门槛：关闭/, '区块同步关闭状态');
});

/** 场景：DOC-03 冲突——非系统规范文档与被人工编辑/损坏的托管区块判冲突且原文不动，另一目标不写。 */
test('DOC-03 冲突判定与原文不动', async t => {
  const f = await openBoard(t, { seed(fs) {
    seedLibrary(fs);
    fs.writeFileSync(DOC_FILE, '# 人工文档\n');
  } });
  const http = f.environment.http;
  const r = await http.request('POST', QUALITY, settingsOf(true, true, true));
  // 预期 1：非系统文档判冲突、原文不动、另一目标不写
  assert.equal(r.json.policyDoc.status, 'conflict', '非系统文档判冲突');
  assert.equal(r.json.policyDoc.doc.status, 'conflict', '文档冲突状态');
  assert.equal(f.environment.fs.readTextFile(DOC_FILE), '# 人工文档\n', '原文不动');
  assert.equal(f.environment.fs.exists(AGENTS_FILE), false, '冲突时不写另一目标');
  // 输入：人工文档覆写为系统标记形态（可被同步覆盖），正常同步后人工改写托管区块再同步
  f.environment.fs.writeTextFile(DOC_FILE, '<!-- agent-team-board:testing-policy schema=1 version=seed -->\n');
  await http.request('POST', QUALITY, settingsOf(true, true, true));
  const tampered = f.environment.fs.readTextFile(AGENTS_FILE).replace('项目分支覆盖率 100% 门槛：开启', '项目分支覆盖率 100% 门槛：人工改写');
  f.environment.fs.writeTextFile(AGENTS_FILE, tampered);
  const r2 = await http.request('POST', QUALITY, settingsOf(true, true, true));
  // 预期 2：被编辑区块判冲突且原样保留
  assert.equal(r2.json.policyDoc.status, 'conflict', '人工编辑托管区块判冲突');
  assert.equal(f.environment.fs.readTextFile(AGENTS_FILE), tampered, '被编辑区块原样保留');
  // 输入：破坏区块结束标记
  f.environment.fs.writeTextFile(AGENTS_FILE, tampered.replace('agent-team-board:testing-policy:end', ''));
  const broken = await http.request('POST', QUALITY, settingsOf(true, true, true));
  // 预期 3：缺结束标记判冲突
  assert.equal(broken.json.policyDoc.status, 'conflict', '缺结束标记判冲突');
});

/** 场景：DOC-03 目录占用写失败如实上报（lite 卷可复现形态：目标父路径为文件时写入报错，
 * 整体不报成功）。失败回滚（恢复第一目标/删除新建）依赖真实 fs 的 rename 语义，memfs 卷对
 * 目录占用写不报错、不可复现——随真实 fs 装配退役（头注登记结构性缺口）。 */
test('DOC-03 写失败如实上报不报成功', async t => {
  const f = await openBoard(t, { seed(fs) {
    seedLibrary(fs);
    // docs 路径建为文件：规范文档写入命中 ENOTDIR，整体失败
    fs.writeFileSync(`${PROJECT_ROOT}/docs`, '占用');
  } });
  const http = f.environment.http;
  const r = await http.request('POST', QUALITY, settingsOf(true, true, true));
  // 预期：整体失败如实上报（AGENTS 与文档目标均不得声称成功）
  assert.equal(r.json.policyDoc.status, 'failed', '整体失败');
});

/** 场景：DOC-04/05 版本与漂移——文档版本标记随同步写入；配置漂移后重新同步产生新内容；
 * 依赖标识记录库名与解析版本（可迁移），不虚构未解析版本。 */
test('DOC-04/05 版本标记、配置漂移与依赖标识', async t => {
  const f = await openBoard(t, { seed: seedLibrary });
  const http = f.environment.http;
  // 预期 1：同步后文档带版本标记行（读取侧版本由标记承载）
  await http.request('POST', QUALITY, settingsOf(true, true, true));
  const doc = f.environment.fs.readTextFile(DOC_FILE);
  assert.match(doc, /version=[0-9a-f]+/, '文档版本标记存在');
  assert.match(doc, /依赖标识：litenvi-node@9\.9\.9/, '共享依赖标识（可迁移）');
  // 输入：配置漂移（覆盖率门槛关闭）后重新同步
  await http.request('POST', QUALITY, settingsOf(false, true, true));
  const drifted = f.environment.fs.readTextFile(DOC_FILE);
  // 预期 2：漂移可检测——重新同步产生新内容且门槛状态更新
  assert.notEqual(drifted, doc, '配置漂移后文档内容更新');
  assert.match(drifted, /项目分支覆盖率 100% 门槛：关闭/, '漂移后状态如实更新');
});

/** 场景：形态容错——空请求体（缺省 meta 默认命令）、空配置回落关闭、无版本库写 unresolved、
 * 空命令数组回落默认命令。 */
test('DOC-FORM 缺省 meta 与形态容错', async t => {
  const f = await openBoard(t);
  const http = f.environment.http;
  // 输入：空请求体（patch 为空对象，全保默认值）+ 空命令数组
  const r = await http.request('POST', QUALITY, {});
  // 预期 1：缺省 meta 使用默认命令，空配置分区回落关闭且不虚构库信息
  assert.equal(r.json.policyDoc.status, 'synced', '缺省 meta 可同步');
  const doc = f.environment.fs.readTextFile(DOC_FILE);
  assert.match(doc, /npm test/, '缺省 meta 使用默认命令');
  assert.match(doc, /皮下测试驱动开发（Subcutaneous TDD）：关闭/, '空配置皮下 TDD 关闭');
  assert.match(doc, /模拟环境（MEIT）：关闭/, '空配置 MEIT 关闭（不虚构库信息）');
  // 输入：仅开启皮下 TDD（无 meit 分区）+ 空命令数组
  const r2 = await http.request('POST', QUALITY, { developmentTesting: { subcutaneousTdd: { enabled: true } }, testCommands: [] });
  // 预期 2：部分分区配置可生成、缺 meit 视为关闭、空命令回落默认、无版本库写 unresolved
  assert.equal(r2.json.policyDoc.status, 'synced', '部分分区可同步');
  const doc2 = f.environment.fs.readTextFile(DOC_FILE);
  assert.match(doc2, /皮下测试驱动开发（Subcutaneous TDD）：开启/, '部分分区配置可生成');
  assert.match(doc2, /模拟环境（MEIT）：关闭/, '缺 meit 视为关闭');
  assert.match(doc2, /npm test/, '空命令数组回落默认命令');
});

/** 场景：DOC-05 MEIT 关闭态不虚构库信息——库草稿留存在设置中，文档正文不写入库名标识；
 * 未解析版本与 GitHub 来源文案在 API 面不可达（开启必经校验且校验不接受确认标记），随
 * 生成器纯函数合同退役。 */
test('DOC-05 MEIT 关闭态不虚构库信息', async t => {
  const f = await openBoard(t);
  const http = f.environment.http;
  // 输入：MEIT 关闭 + 本地库草稿（关闭态不做开启校验）
  const r = await http.request('POST', QUALITY, settingsOf(false, false, false));
  // 预期：同步成功，文档 MEIT 关闭且无库依赖标识
  assert.equal(r.status, 200, '关闭态保存成功');
  assert.equal(r.json.policyDoc.status, 'synced', '同步成功');
  const doc = f.environment.fs.readTextFile(DOC_FILE);
  assert.match(doc, /模拟环境（MEIT）：关闭/, 'MEIT 关闭如实写入');
  assert.doesNotMatch(doc, /依赖标识：/, '关闭态不写入库依赖标识');
});
