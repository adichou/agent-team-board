#!/usr/bin/env node
// REQ-20261007-001 契约测试 —— MEIT 技术栈与 Mock 库校验（scripts/lib/development-testing.mjs）。
// 覆盖（MEIT-01～05 的服务端校验合同）：
//   - 首期仅 Node.js：项目无 package.json / stack 非 node-js 拒绝
//   - 本地来源：路径存在性 / package.json 名称与版本 / 必需入口文件（能力核验）
//   - GitHub 来源：URL 形态 / 可复现版本 / 人工确认（不下载安装）
//   - 未知库无适配器拒绝；不伪造能力核验；全程只读、零网络
// 用法：node scripts/tests/to-do/development-testing-meit-req-20261007-001.test.mjs

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { validateDevelopmentTestingSelection } from '../../lib/development-testing.mjs';

const cases = [];
const t = (name, fn) => cases.push([name, fn]);

const mkRoot = () => fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'atb-meit-')));
const mkNodeProject = (extra = {}) => {
  const root = mkRoot();
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'app', version: '1.0.0', ...extra }));
  return root;
};
const mkLocalLibrary = (root, { name = 'litenvi-node', version = '1.4.2', entries = ['environment.mjs', 'network-guard.cjs'], pkg = true } = {}) => {
  const lib = path.join(root, name);
  fs.mkdirSync(lib, { recursive: true });
  if (pkg) fs.writeFileSync(path.join(lib, 'package.json'), JSON.stringify({ name, version }));
  for (const entry of entries) fs.writeFileSync(path.join(lib, entry), '// stub entry\n');
  return lib;
};
const sel = (library, extra = {}) => ({ library, ...extra });

t('MEIT-01 Node 应用可校验：本地 litenvi-node 全要素合法 → ok，解析版本与能力来自实际核验', () => {
  const root = mkNodeProject();
  const lib = mkLocalLibrary(root);
  const r = validateDevelopmentTestingSelection(root, sel({ name: 'litenvi-node', source: 'local', location: lib, revision: '' }));
  assert.equal(r.ok, true, '合法本地库通过');
  assert.equal(r.stack, 'node-js', '技术栈为 node-js');
  assert.equal(r.library.revision, '1.4.2', '版本来自 package.json 实测解析');
  assert.equal(r.library.location, lib, '路径归一为真实路径');
  assert.equal(r.capabilitiesVerified, true, '本地来源能力经过实测核验');
  assert.ok(r.capabilities.includes('http-mock') && r.capabilities.includes('network-guard'), '能力清单含 HTTP mock 与网络封锁');
});

t('MEIT-01 不支持栈：stack 非 node-js 拒绝；项目无 package.json 拒绝（不静默回退真实环境）', () => {
  const root = mkNodeProject();
  const lib = mkLocalLibrary(root);
  const badStack = validateDevelopmentTestingSelection(root, sel({ name: 'litenvi-node', source: 'local', location: lib }, { stack: 'python' }));
  assert.equal(badStack.ok, false, '非 node-js 栈拒绝');
  assert.match(badStack.reason, /首期仅支持 Node\.js/, '拒绝原因明确');
  const noPkg = validateDevelopmentTestingSelection(mkRoot(), sel({ name: 'litenvi-node', source: 'local', location: lib }));
  assert.equal(noPkg.ok, false, '无法确认 Node.js 应用拒绝');
  assert.match(noPkg.reason, /package\.json/, '原因指向技术栈核验');
});

t('MEIT-03 本地无效选择：空/相对路径、路径不存在、非库项目、名称不一致、缺版本、缺入口文件均拒绝', () => {
  const root = mkNodeProject();
  const lib = mkLocalLibrary(root);
  const base = { name: 'litenvi-node', source: 'local' };
  const empty = validateDevelopmentTestingSelection(root, sel({ ...base, location: '  ' }));
  assert.equal(empty.ok, false); assert.match(empty.reason, /路径不能为空/);
  const rel = validateDevelopmentTestingSelection(root, sel({ ...base, location: 'libs/litenvi-node' }));
  assert.equal(rel.ok, false); assert.match(rel.reason, /绝对路径/);
  const missing = validateDevelopmentTestingSelection(root, sel({ ...base, location: path.join(root, 'nope') }));
  assert.equal(missing.ok, false); assert.match(missing.reason, /不存在/);
  const notLib = mkLocalLibrary(root, { name: 'not-a-lib', pkg: false });
  const noPkgFile = validateDevelopmentTestingSelection(root, sel({ name: 'litenvi-node', source: 'local', location: notLib }));
  assert.equal(noPkgFile.ok, false); assert.match(noPkgFile.reason, /缺少有效 package\.json/);
  const mismatch = mkLocalLibrary(root, { name: 'other-lib' });
  const nameDiff = validateDevelopmentTestingSelection(root, sel({ name: 'litenvi-node', source: 'local', location: mismatch }));
  assert.equal(nameDiff.ok, false); assert.match(nameDiff.reason, /不一致/);
  const noVersion = mkLocalLibrary(root, { version: '' });
  const versionMissing = validateDevelopmentTestingSelection(root, sel({ name: 'litenvi-node', source: 'local', location: noVersion }));
  assert.equal(versionMissing.ok, false); assert.match(versionMissing.reason, /无法解析库版本/);
  // 缺入口文件的库用独立项目根铺设（避免与完整库目录互相污染）
  const halfRoot = mkNodeProject();
  const halfEntries = mkLocalLibrary(halfRoot, { entries: ['environment.mjs'] });
  const capMissing = validateDevelopmentTestingSelection(halfRoot, sel({ name: 'litenvi-node', source: 'local', location: halfEntries }));
  assert.equal(capMissing.ok, false); assert.match(capMissing.reason, /缺少适配器必需入口文件/);
  assert.match(capMissing.reason, /network-guard\.cjs/, '缺失清单指出具体入口');
});

t('MEIT-02 GitHub 来源：URL 形态 / 版本必填 / 人工确认；确认后 ok 且能力标注未经本地核验', () => {
  const root = mkNodeProject();
  const gh = { name: 'litenvi-node', source: 'github', location: 'https://github.com/adichou/litenvi-node', revision: 'v1.4.2' };
  const badUrl = validateDevelopmentTestingSelection(root, sel({ ...gh, location: 'github.com/adichou/litenvi-node' }));
  assert.equal(badUrl.ok, false); assert.match(badUrl.reason, /GitHub 仓库地址无效/);
  const noRev = validateDevelopmentTestingSelection(root, sel({ ...gh, revision: '' }));
  assert.equal(noRev.ok, false); assert.match(noRev.reason, /可复现版本信息/);
  const unconfirmed = validateDevelopmentTestingSelection(root, sel(gh));
  assert.equal(unconfirmed.ok, false, '未人工确认前拒绝');
  assert.equal(unconfirmed.requiresConfirmation, true, '标注需人工确认');
  assert.match(unconfirmed.reason, /人工确认/);
  const confirmed = validateDevelopmentTestingSelection(root, sel(gh, { confirmed: true }));
  assert.equal(confirmed.ok, true, '确认后通过（不下载安装）');
  assert.equal(confirmed.capabilitiesVerified, false, '远端能力未经本地核验，如实标注');
  assert.equal(confirmed.library.revision, 'v1.4.2', '版本为用户提供的确权值');
  const dotGit = validateDevelopmentTestingSelection(root, sel({ ...gh, location: 'https://github.com/adichou/litenvi-node.git' }, { confirmed: true }));
  assert.equal(dotGit.ok, true);
  assert.equal(dotGit.library.location, 'https://github.com/adichou/litenvi-node', '.git 尾缀归一去除');
});

t('MEIT-04 自定义库与非法输入：无适配器库拒绝、selection 非对象 / library 非对象 / 来源非法拒绝', () => {
  const root = mkNodeProject();
  const lib = mkLocalLibrary(root);
  const custom = validateDevelopmentTestingSelection(root, sel({ name: 'my-custom-mock', source: 'local', location: lib }));
  assert.equal(custom.ok, false, '无适配器库拒绝（首期不伪造能力核验）');
  assert.match(custom.reason, /暂无适配器/);
  assert.match(custom.reason, /litenvi-node/, '拒绝原因指出首期可用库');
  const notObj = validateDevelopmentTestingSelection(root, 'x');
  assert.equal(notObj.ok, false); assert.match(notObj.reason, /必须是对象/);
  const noLib = validateDevelopmentTestingSelection(root, { stack: 'node-js' });
  assert.equal(noLib.ok, false); assert.match(noLib.reason, /库选择必须是对象/);
  const badSource = validateDevelopmentTestingSelection(root, sel({ name: 'litenvi-node', source: 'npm', location: lib }));
  assert.equal(badSource.ok, false); assert.match(badSource.reason, /来源非法/);
  const emptyRoot = validateDevelopmentTestingSelection('', sel({ name: 'litenvi-node', source: 'local', location: lib }));
  assert.equal(emptyRoot.ok, false); assert.match(emptyRoot.reason, /项目根不能为空/);
  const nonStringFields = validateDevelopmentTestingSelection(root, sel({ name: 5, source: 'local', location: 7, revision: [] }));
  assert.equal(nonStringFields.ok, false); assert.match(nonStringFields.reason, /暂无适配器/);
  assert.match(nonStringFields.reason, /\(空\)/, '空库名在拒绝原因中如实显示');
  const emptyName = validateDevelopmentTestingSelection(root, sel({ name: '', source: 'local', location: lib }));
  assert.equal(emptyName.ok, false); assert.match(emptyName.reason, /\(空\)/, '空名走无适配器拒绝');
  const nonStringLocation = validateDevelopmentTestingSelection(root, sel({ name: 'litenvi-node', source: 'local', location: 7 }));
  assert.equal(nonStringLocation.ok, false); assert.match(nonStringLocation.reason, /本地库路径不能为空/, '非字符串地址归一空后按空路径拒绝');
  const ghEmpty = validateDevelopmentTestingSelection(root, sel({ name: 'litenvi-node', source: 'github', location: '', revision: 'v1' }));
  assert.equal(ghEmpty.ok, false); assert.match(ghEmpty.reason, /GitHub 仓库地址无效/);
  assert.match(ghEmpty.reason, /\(空\)/, '空仓库地址在拒绝原因中如实显示');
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
