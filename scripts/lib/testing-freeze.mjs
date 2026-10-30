// REQ-20261007-001：共享冻结合同；宿主适配器只传入实际写目标。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import crypto from 'node:crypto';

const digest = value => crypto.createHash('sha256').update(value).digest('hex');
const inside = (root, target) => target === root || target.startsWith(root + path.sep);

// 新文件仍归一到最近存在的父目录，防止通过 symlink 别名绕过。
function canonical(target) {
  let existing = path.resolve(target);
  const missing = [];
  while (!fs.existsSync(existing)) {
    missing.unshift(path.basename(existing));
    existing = path.dirname(existing);
  }
  return path.join(fs.realpathSync(existing), ...missing);
}

export function createFrozenBaseline(projectRoot, itemId, files) {
  if (!/^(REQ|BUG)-\d{8}-\d{3}$/.test(itemId)) throw new Error('冻结条目编号非法');
  if (!Array.isArray(files) || !files.length) throw new Error('冻结测试清单不能为空');
  const root = canonical(projectRoot);
  const entries = {};
  for (const file of files) {
    const target = canonical(path.resolve(root, file));
    if (!inside(root, target)) throw new Error(`冻结文件越出项目范围：${file}`);
    entries[path.relative(root, target)] = digest(fs.readFileSync(target));
  }
  return { schema: 1, projectRoot: root, itemId, files: entries, fingerprint: digest(JSON.stringify(entries)) };
}

export function assertFrozenBaseline(projectRoot, record) {
  const root = canonical(projectRoot);
  if (root !== record.projectRoot) throw new Error('测试基线不属于当前项目');
  for (const [file, hash] of Object.entries(record.files)) {
    const target = canonical(path.resolve(root, file));
    if (!fs.existsSync(target)) throw new Error(`冻结测试缺失：${file}`);
    if (!inside(root, target) || digest(fs.readFileSync(target)) !== hash) throw new Error(`冻结测试内容已经变化：${file}`);
  }
  return true;
}

export function frozenWriteReason(projectRoot, record, targets) {
  if (!Array.isArray(targets) || !targets.length) return '无法安全判定写目标，冻结开发拒绝动态写入';
  const root = canonical(projectRoot);
  const frozen = Object.keys(record.files).map(file => canonical(path.resolve(root, file)))
    .concat(Object.keys(record.toolFiles || {}).map(file => canonical(file)));
  for (const target of targets) {
    const resolved = canonical(path.resolve(root, target));
    if (frozen.some(file => inside(resolved, file) || resolved === file)) return `测试及验证配置已冻结：${target}`;
    if (inside(path.join(root, 'agent-team-board/runtime/testing'), resolved)) return `测试冻结账本禁止直接写入：${target}`;
    const rel = path.relative(root, resolved).split(path.sep).join('/');
    if (/^agent-team-board\/data\/(requirements|bugs)\/(REQ|BUG)-\d{8}-\d{3}\/(tests|coverage)(\/|$)/.test(rel)) {
      return `执行证据只能由受控执行器生成：${target}`;
    }
  }
  return null;
}
