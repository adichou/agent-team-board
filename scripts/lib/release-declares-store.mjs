// 清单对比补充声明的共享读取（REQ-20261220-009）：声明存储 <dataDir>/runtime/builds/
// release-diff-declares.json 是设置分区（管理）、清单对比页签（main..dev 展示与移出）、
// 检视报告（条目提交口径分类）三个使用方的唯一数据源（SPEC-04）。读取独立成叶子模块——
// 检视分类（case-dev-changes）只读声明、不依赖 release-inspect 的其余实现（依赖规则禁止
// 反向成环）；声明的写入（declare / undeclare）仍归 release-inspect。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';

// 合法声明分类（与清单对比三组同源：配置变更 / 公开接口变更 / 产品文档变更）。
export const i_RELEASE_DECLARE_CATEGORIES = ['config', 'api', 'docs'];

// 声明存储路径：<dataDir>/runtime/builds/release-diff-declares.json（runtime 不进 git，本地留存）。
export function i_releaseDeclaresFile(dataDir) {
  return path.join(dataDir, 'runtime', 'builds', 'release-diff-declares.json');
}

// 读补充声明映射（文件缺失 / 损坏按空清单，不阻塞读取方；形态 { updatedAt, files: { 路径: { category, addedAt } } }，
// 只保留合法分类的条目）。
export function i_readReleaseDeclaresMap(dataDir) {
  let text;
  try { text = fs.readFileSync(i_releaseDeclaresFile(dataDir), 'utf8'); } catch { return {}; }
  let parsed = null;
  try { parsed = JSON.parse(text); } catch { return {}; }
  const files = parsed && typeof parsed === 'object' ? parsed.files : null;
  if (!files || typeof files !== 'object') return {};
  const out = {};
  for (const [p, v] of Object.entries(files)) {
    if (typeof p !== 'string' || !p) continue;
    if (!i_RELEASE_DECLARE_CATEGORIES.includes(v?.category)) continue;
    out[p] = { category: v.category, addedAt: v.addedAt || null };
  }
  return out;
}
