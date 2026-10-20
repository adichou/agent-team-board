#!/usr/bin/env node
// REQ-20261007-001 契约测试 —— 项目规范文档生成与同步（scripts/lib/testing-policy.mjs）。
// 覆盖（DOC-01～03、DOC-05）：
//   - 首次生成：无 AGENTS.md / 有 AGENTS.md（人工内容保留，托管区块追加）
//   - 幂等：重复保存不重复区块；关闭选项重新生成不残留强制规则
//   - 冲突：非系统 docs/testing-policy.md、AGENTS.md 托管区块被人工编辑/损坏 → 冲突且原文不动
//   - 失败回滚：第二文件写失败 → 恢复第一文件（或删除新建），整体不报成功
//   - 版本与漂移读取：readTestingPolicyState 供 AI 入口核对策略版本
// 用法：node scripts/tests/testing-policy-doc-req-20261007-001.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildTestingPolicyDoc,
  buildAgentsManagedBlock,
  syncTestingPolicy,
  readTestingPolicyState,
} from '../lib/testing-policy.mjs';

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

const mkRoot = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-policy-')));
const settingsOf = (quality, subTdd, meit, library = {}) => ({
  quality: { enforceChangedBranch100: quality },
  developmentTesting: {
    subcutaneousTdd: { enabled: subTdd },
    meit: {
      enabled: meit,
      stack: 'node-js',
      library: { name: 'litenvi-node', source: 'local', location: '/libs/litenvi-node', revision: '1.4.2', ...library },
    },
  },
});
const ALL_OFF = settingsOf(false, false, false, { location: '', revision: '' });
const ALL_ON = settingsOf(true, true, true);

t('DOC-01 首次生成：无 AGENTS.md 时创建入口文件与规范文档；托管区块与正文内容齐备', () => {
  const root = mkRoot();
  try {
    const r = syncTestingPolicy(root, ALL_ON, { testCommands: ['npm test'] });
    assert.equal(r.status, 'synced', '整体同步成功');
    assert.equal(r.doc.status, 'created', '规范文档创建');
    assert.equal(r.agents.status, 'created', 'AGENTS 入口创建');
    const doc = fs.readFileSync(path.join(root, 'docs/testing-policy.md'), 'utf8');
    assert.match(doc, /# 开发与测试规范/, '规范文档标题');
    assert.match(doc, /agent-team-board:testing-policy/, '系统标记存在');
    assert.match(doc, /皮下测试驱动开发（Subcutaneous TDD）：开启/, '皮下 TDD 状态如实写入');
    assert.match(doc, /模拟环境（MEIT）：开启/, 'MEIT 状态如实写入');
    assert.match(doc, /litenvi-node/, '库名写入');
    assert.match(doc, /1\.4\.2/, '库版本写入');
    assert.match(doc, /npm test/, '已核验命令写入');
    assert.match(doc, /项目分支覆盖率 100% 门槛：开启/, '覆盖率门槛状态写入');
    assert.doesNotMatch(doc, /test only for placeholder/, '占位内容不得出现');
    const agents = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
    assert.match(agents, /agent-team-board:testing-policy:start/, '托管区块开始标记');
    assert.match(agents, /agent-team-board:testing-policy:end/, '托管区块结束标记');
    assert.match(agents, /docs\/testing-policy\.md/, '入口指向规范文档');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

t('DOC-01 人工内容保留：已有 AGENTS.md 只追加托管区块，人工段落逐字不动', () => {
  const root = mkRoot();
  try {
    const manual = '# 项目协作规则\n\n人工段落，不得覆盖。\n';
    fs.writeFileSync(path.join(root, 'AGENTS.md'), manual);
    const r = syncTestingPolicy(root, ALL_OFF, { testCommands: ['npm test'] });
    assert.equal(r.status, 'synced');
    assert.equal(r.agents.status, 'appended', '托管区块为追加');
    const after = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
    assert.ok(after.startsWith(manual), '人工内容原样保留在前');
    assert.match(after, /agent-team-board:testing-policy:start/, '区块已追加');
    assert.match(after, /皮下测试驱动开发（Subcutaneous TDD）：关闭/, '关闭选项明确为关闭');
    assert.match(after, /模拟环境（MEIT）：关闭/, 'MEIT 关闭明确写入');
    assert.match(after, /项目分支覆盖率 100% 门槛：关闭/, '覆盖率门槛关闭明确写入');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

t('DOC-02 幂等与重新生成：重复保存无重复区块；开关变化后旧强制规则不残留', () => {
  const root = mkRoot();
  try {
    syncTestingPolicy(root, ALL_ON, { testCommands: ['npm test'] });
    const again = syncTestingPolicy(root, ALL_ON, { testCommands: ['npm test'] });
    assert.equal(again.status, 'synced', '重复保存仍成功');
    assert.equal(again.doc.status, 'unchanged', '文档未变化');
    assert.equal(again.agents.status, 'unchanged', '区块未变化');
    const agents = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
    assert.equal(agents.split('agent-team-board:testing-policy:start').length - 1, 1, '仅一个托管区块');
    const closed = syncTestingPolicy(root, ALL_OFF, { testCommands: ['npm test'] });
    assert.equal(closed.status, 'synced', '关闭同步成功');
    const doc = fs.readFileSync(path.join(root, 'docs/testing-policy.md'), 'utf8');
    assert.match(doc, /模拟环境（MEIT）：关闭/, '关闭后重新生成');
    assert.doesNotMatch(doc, /模拟环境（MEIT）：开启/, '开启字样不残留');
    const block = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
    assert.match(block, /项目分支覆盖率 100% 门槛：关闭/, '区块同步关闭状态');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

t('DOC-03 冲突：非系统 docs/testing-policy.md 与被人工编辑的托管区块均判冲突且原文不动', () => {
  const root = mkRoot();
  try {
    fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(root, 'docs/testing-policy.md'), '# 人工文档\n');
    const r1 = syncTestingPolicy(root, ALL_ON, { testCommands: ['npm test'] });
    assert.equal(r1.status, 'conflict', '非系统文档判冲突');
    assert.equal(r1.doc.status, 'conflict', '文档冲突状态');
    assert.equal(fs.readFileSync(path.join(root, 'docs/testing-policy.md'), 'utf8'), '# 人工文档\n', '原文不动');
    assert.ok(!fs.existsSync(path.join(root, 'AGENTS.md')), '冲突时不写另一目标');
    fs.rmSync(path.join(root, 'docs/testing-policy.md'));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
  const root2 = mkRoot();
  try {
    syncTestingPolicy(root2, ALL_ON, { testCommands: ['npm test'] });
    const p = path.join(root2, 'AGENTS.md');
    const tampered = fs.readFileSync(p, 'utf8').replace('项目分支覆盖率 100% 门槛：开启', '项目分支覆盖率 100% 门槛：人工改写');
    fs.writeFileSync(p, tampered);
    const r = syncTestingPolicy(root2, ALL_ON, { testCommands: ['npm test'] });
    assert.equal(r.status, 'conflict', '人工编辑托管区块判冲突');
    assert.equal(fs.readFileSync(p, 'utf8'), tampered, '被编辑区块原样保留');
    // 损坏区块（缺结束标记）同样判冲突
    fs.writeFileSync(p, fs.readFileSync(p, 'utf8').replace('agent-team-board:testing-policy:end', ''));
    const broken = syncTestingPolicy(root2, ALL_ON, { testCommands: ['npm test'] });
    assert.equal(broken.status, 'conflict', '缺结束标记判冲突');
  } finally { fs.rmSync(root2, { recursive: true, force: true }); }
});

t('DOC-03 失败回滚：第二目标写失败时恢复第一目标（新建则删除），整体不报成功', () => {
  const root = mkRoot();
  try {
    // AGENTS.md 建为目录：读取报 EISDIR 后按新建处理，写入（rename 覆盖目录）必然失败
    fs.mkdirSync(path.join(root, 'AGENTS.md'));
    const r = syncTestingPolicy(root, ALL_ON, { testCommands: ['npm test'] });
    assert.equal(r.status, 'failed', '整体失败');
    assert.equal(r.agents.status, 'failed', 'AGENTS 写入失败如实上报');
    assert.ok(r.agents.error, '失败原因非空');
    assert.ok(!fs.existsSync(path.join(root, 'docs/testing-policy.md')), '新建文档已回滚删除');
    // 已有系统文档被替换路径的回滚：先正常同步，再制造 AGENTS 失败
    fs.rmSync(path.join(root, 'AGENTS.md'), { recursive: true, force: true });
    syncTestingPolicy(root, ALL_ON, { testCommands: ['npm test'] });
    const before = fs.readFileSync(path.join(root, 'docs/testing-policy.md'), 'utf8');
    fs.rmSync(path.join(root, 'AGENTS.md'), { recursive: true, force: true });
    fs.mkdirSync(path.join(root, 'AGENTS.md'));
    const r2 = syncTestingPolicy(root, ALL_OFF, { testCommands: ['npm test'] });
    assert.equal(r2.status, 'failed', '第二次整体失败');
    assert.equal(fs.readFileSync(path.join(root, 'docs/testing-policy.md'), 'utf8'), before, '文档恢复为同步前内容');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

t('DOC-04/DOC-05 版本读取与漂移：readTestingPolicyState 反映文档/区块与版本，配置变化后版本不一致', () => {
  const root = mkRoot();
  try {
    assert.equal(readTestingPolicyState(root).docPresent, false, '未生成前无文档');
    syncTestingPolicy(root, ALL_ON, { testCommands: ['npm test'] });
    const st = readTestingPolicyState(root);
    assert.equal(st.docPresent, true, '文档存在');
    assert.ok(st.docVersion, '文档版本非空');
    assert.equal(st.agentsBlock, true, '托管区块存在');
    assert.equal(st.agentsVersion, st.docVersion, '区块与文档版本一致');
    assert.equal(st.upToDateWith(ALL_ON), true, '当前配置与文档一致');
    assert.equal(st.upToDateWith(ALL_OFF), false, '配置漂移可检测');
    // 可迁移依赖：文档记录库名与版本标识，而非仅本机绝对路径
    const doc = fs.readFileSync(path.join(root, 'docs/testing-policy.md'), 'utf8');
    assert.match(doc, /依赖标识：litenvi-node@1\.4\.2/, '共享依赖标识（可迁移）');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

t('生成器纯函数：同一配置生成内容确定；不同配置版本不同', () => {
  const a = buildTestingPolicyDoc(ALL_ON, { testCommands: ['npm test'] });
  const b = buildTestingPolicyDoc(ALL_ON, { testCommands: ['npm test'] });
  assert.equal(a, b, '确定性输出');
  assert.notEqual(a, buildTestingPolicyDoc(ALL_OFF, { testCommands: ['npm test'] }), '配置不同内容不同');
  assert.ok(buildAgentsManagedBlock(ALL_ON, { testCommands: ['npm test'] }).includes('agent-team-board:testing-policy:start'));
});

t('生成器形态容错：缺省 meta / 缺省配置分区 / GitHub 来源 / 未解析版本均生成合法内容', () => {
  // 缺省 meta（默认命令 npm test）与空配置（quality/developmentTesting 缺失回落关闭）
  const emptyDoc = buildTestingPolicyDoc({});
  assert.match(emptyDoc, /npm test/, '缺省 meta 使用默认命令');
  assert.match(emptyDoc, /皮下测试驱动开发（Subcutaneous TDD）：关闭/, '空配置皮下 TDD 关闭');
  assert.match(emptyDoc, /模拟环境（MEIT）：关闭/, '空配置 MEIT 关闭（不虚构库信息）');
  assert.ok(buildAgentsManagedBlock({}), '空配置托管区块可生成');
  // 皮下 TDD 开但无 meit / meit 无 library：回落默认库形态
  const noMeit = buildTestingPolicyDoc({ developmentTesting: { subcutaneousTdd: { enabled: true } } });
  assert.match(noMeit, /皮下测试驱动开发（Subcutaneous TDD）：开启/, '部分分区配置可生成');
  assert.match(noMeit, /模拟环境（MEIT）：关闭/, '缺 meit 视为关闭');
  const noLib = buildTestingPolicyDoc({ developmentTesting: { subcutaneousTdd: { enabled: true }, meit: { enabled: false } } }, { testCommands: [] });
  assert.match(noLib, /npm test/, '空命令数组回落默认命令');
  // GitHub 来源与未解析版本如实写入（不虚构仓库信息）
  const ghSettings = settingsOf(false, false, true, { source: 'github', revision: '' });
  const ghDoc = buildTestingPolicyDoc(ghSettings, { testCommands: ['npm test'] });
  assert.match(ghDoc, /来源 GitHub 仓库/, 'GitHub 来源如实标注');
  assert.match(ghDoc, /litenvi-node@unresolved/, '未解析版本写为 unresolved');
  assert.match(buildTestingPolicyDoc(ALL_ON, { testCommands: ['npm test'] }), /本地路径/, '本地路径来源在文档中出现');
  const ghBlock = buildAgentsManagedBlock(ghSettings);
  assert.match(ghBlock, /litenvi-node@unresolved/, '区块同样标注未解析版本');
});

t('读取与边界形态：无托管区块 AGENTS / 缺 hash 行 / 缺版本行 / 非系统文档 / 缺省 meta 同步', () => {
  const root = mkRoot();
  try {
    // AGENTS.md 只有人工内容：无区块；docs 缺失
    fs.writeFileSync(path.join(root, 'AGENTS.md'), '# 手写文件无区块');
    let st = readTestingPolicyState(root);
    assert.equal(st.agentsBlock, false, '无区块识别');
    assert.equal(st.agentsVersion, null, '无区块版本为空');
    assert.equal(st.docPresent, false, '文档缺失');
    assert.equal(st.docVersion, null, '文档版本为空');
    // 非系统文档（无系统标记）与有标记但缺版本号的文档
    fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
    fs.writeFileSync(path.join(root, 'docs/testing-policy.md'), '<!-- agent-team-board:testing-policy schema=1 -->\n');
    st = readTestingPolicyState(root);
    assert.equal(st.docVersion, null, '标记无 version= 时版本为空（如实未知，不虚构）');
    // 缺省 meta 同步（默认命令）；无换行结尾的人工 AGENTS 追加区块
    fs.rmSync(path.join(root, 'AGENTS.md'));
    fs.writeFileSync(path.join(root, 'AGENTS.md'), '# 手写文件无结尾换行');
    fs.rmSync(path.join(root, 'docs/testing-policy.md'));
    const r = syncTestingPolicy(root, ALL_ON);
    assert.equal(r.status, 'synced', '缺省 meta 可同步');
    assert.match(fs.readFileSync(path.join(root, 'docs/testing-policy.md'), 'utf8'), /npm test/, '默认命令写入');
    const agents = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
    assert.match(agents, /# 手写文件无结尾换行\n/, '无结尾换行的人工内容补换行后原样保留');
    // 区块缺 hash 行 / 缺版本行：判冲突（原文不动）
    fs.writeFileSync(path.join(root, 'AGENTS.md'), agents.replace(/<!-- body-sha256=[0-9a-f]+ -->\n/, ''));
    let broken = syncTestingPolicy(root, ALL_ON);
    assert.equal(broken.status, 'conflict', '缺 hash 行判冲突');
    const noVersion = agents.replace(/<!-- version=[0-9a-f]+ -->\n/, '');
    fs.writeFileSync(path.join(root, 'AGENTS.md'), noVersion);
    st = readTestingPolicyState(root);
    assert.equal(st.agentsVersion, null, '区块缺版本行时版本为空');
    // doc 未写入（unchanged）而 AGENTS 写失败的回滚路径：不触碰文档
    fs.writeFileSync(path.join(root, 'AGENTS.md'), agents);
    fs.rmSync(path.join(root, 'AGENTS.md'));
    fs.mkdirSync(path.join(root, 'AGENTS.md'));
    const r2 = syncTestingPolicy(root, ALL_ON);
    assert.equal(r2.status, 'failed', 'AGENTS 目录占用写入失败');
    assert.equal(r2.doc.status, 'unchanged', '文档本就一致未写（回滚无需处理）');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

let failed = 0;
for (const [name, fn] of cases) {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (e) {
    failed++;
    console.error(`✗ ${name}\n    ${String(e.message).split('\n')[0]}`);
  }
}
console.log(failed ? `\n${failed} 个用例未通过` : '\n全部通过');
process.exit(failed ? 1 : 0);
