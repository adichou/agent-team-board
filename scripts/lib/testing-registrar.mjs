// REQ-20261007-001：用例注册器与源码防伪——登记实际内容哈希并绑定用例清单；
// 追加冻结不解除既有登记；执行前后与收口时复核项目归属、清单一致与源码内容。
// 注册记录由受控系统落账（写入 runtime/testing/frozen），本模块只产出与核验合同。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import crypto from 'node:crypto';
import { validateCaseManifest } from './testing-results.mjs';

const digest = value => crypto.createHash('sha256').update(value).digest('hex');

// 与冻结合同同口径：新文件归一到最近存在的父目录，防止通过 symlink 别名绕过。
function canonical(target) {
  let existing = path.resolve(target);
  const missing = [];
  while (!fs.existsSync(existing)) {
    missing.unshift(path.basename(existing));
    existing = path.dirname(existing);
  }
  return path.join(fs.realpathSync(existing), ...missing);
}

function caseBinding(manifest) {
  const binding = {};
  for (const entry of manifest.cases) binding[entry.id] = entry.file;
  return binding;
}

function assertRecordShape(record) {
  if (!record || typeof record !== 'object') throw new Error('注册记录必须是对象');
  if (record.schema !== 1) throw new Error('注册记录版本不支持');
  if (!record.files || !record.cases) throw new Error('注册记录缺少文件或用例绑定');
  // 指纹只覆盖文件哈希：账本被手改任何哈希后即不可采信。
  if (typeof record.fingerprint !== 'string' || record.fingerprint !== digest(JSON.stringify(record.files))) throw new Error('注册记录指纹不自洽，账本不可采信');
}

function hashFiles(root, files, prior = {}) {
  const entries = { ...prior };
  for (const file of files) {
    const target = canonical(path.resolve(root, file));
    if (!target.startsWith(root + path.sep)) throw new Error(`注册文件越出项目范围：${file}`);
    if (!fs.existsSync(target)) throw new Error(`注册测试文件缺失：${file}`);
    const rel = path.relative(root, target);
    if (Object.hasOwn(entries, rel)) throw new Error(`注册文件重复登记：${rel}`);
    entries[rel] = digest(fs.readFileSync(target));
  }
  return entries;
}

// 正式分析基线登记：用例清单绑定到实际源码内容哈希；记录兼容冻结合同（assertFrozenBaseline）。
export function registerCaseBaseline(projectRoot, itemId, manifest, files) {
  if (!/^(REQ|BUG)-\d{8}-\d{3}$/.test(itemId)) throw new Error('注册条目编号非法');
  validateCaseManifest(manifest);
  if (!Array.isArray(files) || !files.length) throw new Error('注册测试清单不能为空');
  const root = canonical(projectRoot);
  const entries = hashFiles(root, files);
  const cases = caseBinding(manifest);
  for (const [id, file] of Object.entries(cases)) {
    // 防伪绑定：清单里的每个用例文件必须实际纳入注册，未注册文件上的用例不可执行采信。
    if (!Object.hasOwn(entries, file)) throw new Error(`用例文件未纳入注册：${id} ${file}`);
  }
  return { schema: 1, projectRoot: root, itemId, files: entries, cases, fingerprint: digest(JSON.stringify(entries)) };
}

// 追加冻结：开发补充用例只能登记到新文件；既有登记与内容不得被改写，返回新记录。
export function appendRegisteredCases(record, manifest, files) {
  assertRecordShape(record);
  validateCaseManifest(manifest);
  if (!Array.isArray(files) || !files.length) throw new Error('追加注册清单不能为空');
  const root = canonical(record.projectRoot);
  for (const [file, hash] of Object.entries(record.files)) {
    const target = canonical(path.resolve(root, file));
    if (!fs.existsSync(target)) throw new Error(`已注册测试缺失：${file}`);
    if (digest(fs.readFileSync(target)) !== hash) throw new Error(`已注册测试内容已经变化：${file}`);
  }
  const cases = caseBinding(manifest);
  for (const [id, file] of Object.entries(record.cases)) {
    if (!Object.hasOwn(cases, id)) throw new Error(`已注册用例不能从清单移除：${id}`);
    if (cases[id] !== file) throw new Error(`已注册用例不能改绑文件：${id}`);
  }
  const entries = hashFiles(root, files, record.files);
  for (const [id, file] of Object.entries(cases)) {
    if (!Object.hasOwn(entries, file)) throw new Error(`用例文件未纳入注册：${id} ${file}`);
  }
  return { ...record, files: entries, cases, fingerprint: digest(JSON.stringify(entries)) };
}

// 源码防伪复核：执行前后与收口时核对项目归属、账本指纹、清单一致性与实际源码内容。
export function verifyRegisteredSources(projectRoot, record, manifest) {
  assertRecordShape(record);
  const root = canonical(projectRoot);
  if (root !== record.projectRoot) throw new Error('注册记录不属于当前项目');
  validateCaseManifest(manifest);
  const cases = caseBinding(manifest);
  for (const [id, file] of Object.entries(record.cases)) {
    if (!Object.hasOwn(cases, id)) throw new Error(`执行清单缺少已注册用例：${id}`);
    if (cases[id] !== file) throw new Error(`用例执行文件与注册不一致：${id}`);
  }
  for (const id of Object.keys(cases)) {
    if (!Object.hasOwn(record.cases, id)) throw new Error(`执行清单含未注册用例：${id}`);
  }
  for (const [file, hash] of Object.entries(record.files)) {
    const target = canonical(path.resolve(root, file));
    if (!target.startsWith(root + path.sep)) throw new Error(`已注册测试越出项目范围：${file}`);
    if (!fs.existsSync(target)) throw new Error(`已注册测试缺失：${file}`);
    if (digest(fs.readFileSync(target)) !== hash) throw new Error(`已注册测试内容已经变化：${file}`);
  }
  return { files: Object.keys(record.files).length, cases: Object.keys(record.cases).length };
}
