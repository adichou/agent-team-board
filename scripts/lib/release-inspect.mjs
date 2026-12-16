// REQ-20261215-004 发布检视（清单对比 + 变更记录引用）服务端核心。
// 清单对比（SPEC-17 / SPEC-18）：以 main 为基准，列出 dev 相对 main「新增 / 修改 / 删除」里
// 要随本次构建发布的文件，按 配置变更 / 公开接口变更 / 产品文档变更 三类分组返回；内部实现、
// 开发用测试与工具脚本不列入（对外接口没变的源码改动不是发布前检视重点）。
// 变更记录引用（SPEC-05 / SPEC-06）：按版本号从项目根 CHANGELOG.md（英文读 CHANGELOG_en.md）
// 取该版本标题到下一个版本标题之间的一段，只读引用、不做任何改写。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_AtbError } from './core.mjs';
import { i_readVersion } from './build-store.mjs';

// 私有：只读 git 命令（失败抛 AtbError 带报错摘要；调用方对失败给明确检查不通过）。
function f_git(root, ...args) {
  const r = liteChildProcess.spawnSync('git', args, { cwd: root, encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
  if (r.status !== 0) throw new i_AtbError(`git ${args[0]} 失败：${String(r.stderr || r.error || '').trim().slice(0, 300)}`);
  return String(r.stdout || '');
}

// 私有：项目可用的主分支引用（main → master 回退由调用方传入；这里只做读取）。
function f_refExists(root, ref) {
  return liteChildProcess.spawnSync('git', ['rev-parse', '--verify', '--quiet', ref], { cwd: root, encoding: 'utf8' }).status === 0;
}

/* ---------- 清单对比（SPEC-17 / SPEC-18） ---------- */

// 私有：配置变更——项目配置类文件：根清单与锁文件、插件清单（各宿主）、宿主钩子配置。
const f_isConfigPath = (p) => [
  'package.json', 'package-lock.json', 'npm-shrinkwrap.json', '.mcp.json', 'hooks/hooks.json',
  '.claude-plugin/plugin.json', '.claude-plugin/marketplace.json', '.zcode-plugin/plugin.json',
  '.codex-plugin/plugin.json',
].includes(p);

// 私有：公开接口变更——对外暴露的接口有变化的文件：命令入口（commands/）、CLI 入口脚本、
// 根目录接口文档（API*.md）。内部实现的改动不归此类、也不列入对比。
const f_isApiPath = (p) => p.startsWith('commands/') || p === 'scripts/atb.mjs' || /^API[^/]*\.md$/i.test(p);

// 私有：产品文档变更——根目录发布文档（README / GUIDE / FEATURES / CHANGELOG / AGENTS /
// DESIGN / LICENSE 及其语言变体）与 SKILL 文档（根目录 skills/ 与随插件分发的 plugin/skills/
// 下随包发布的说明）。
const f_isDocsPath = (p) => /^(README|GUIDE|FEATURES|CHANGELOG|AGENTS|DESIGN|LICENSE)(?:_[A-Za-z]{2,5}(?:-[A-Za-z]{2,4})?)?\.md$/.test(p)
  || p.startsWith('skills/')
  || p.startsWith('plugin/skills/');

// 私有：单路径归类；三类都不命中返回 null（不列入对比）。
function f_classifyPath(p) {
  if (f_isConfigPath(p)) return 'config';
  if (f_isApiPath(p)) return 'api';
  if (f_isDocsPath(p)) return 'docs';
  return null;
}

// 内部：清单对比主体。以 mainRef 为基准、devRef 为目标，直接比较两个分支指向的提交树：
// 只在 dev 有 → 新增（A）、只在 main 有 → 删除（D）、两边都有且内容不同 → 修改（M）。
// 返回 { groups: { config, api, docs } }，每组行 { path, status } 按路径排序；非 git /
// 引用缺失按三组全空返回（界面显示「无变更」，不虚构差异）。
function f_releaseDiff(root, { mainRef = 'refs/heads/main', devRef = 'refs/heads/dev' } = {}) {
  const empty = { config: [], api: [], docs: [] };
  if (!f_refExists(root, mainRef) || !f_refExists(root, devRef)) return { groups: empty };
  // 变更路径集合：git diff --name-only --no-renames <main> <dev>（lite 与真实 git 同支持）
  const changed = f_git(root, 'diff', '--name-only', '--no-renames', mainRef, devRef)
    .split('\n').map((s) => s.trim()).filter(Boolean);
  const mainTree = new Set(f_git(root, 'ls-tree', '--name-only', '-r', mainRef).split('\n').map((s) => s.trim()).filter(Boolean));
  const devTree = new Set(f_git(root, 'ls-tree', '--name-only', '-r', devRef).split('\n').map((s) => s.trim()).filter(Boolean));
  const groups = { config: [], api: [], docs: [] };
  for (const p of changed) {
    const kind = f_classifyPath(p);
    if (!kind) continue; // 内部实现 / 开发用测试 / 工具脚本：不列入（SPEC-17 / SPEC-18）
    const status = !mainTree.has(p) && devTree.has(p) ? 'A' : mainTree.has(p) && !devTree.has(p) ? 'D' : 'M';
    groups[kind].push({ path: p, status });
  }
  for (const key of Object.keys(groups)) groups[key].sort((a, b) => a.path.localeCompare(b.path));
  return { groups };
}

// 内部：按版本计划编号取清单对比（GET /api/build/release-diff 的数据层）。
export function i_releaseDiffOfVersion(dataDir, root, id) {
  const v = i_readVersion(dataDir, id);
  const target = v.targetBranch ? `refs/heads/${v.targetBranch}` : 'refs/heads/main';
  return f_releaseDiff(root, { mainRef: target, devRef: 'refs/heads/dev' });
}

// 内部：单文件行内差异（SPEC-17「点开可以看具体内容差异」）：git diff 以 main 为基准取该
// 文件的统一差异文本（与前端的「代码变更明细」同形态，直接在面板内展示）。无差异 / 路径
// 不在对比里返回空串。
export function i_releaseDiffFileText(root, { mainRef = 'refs/heads/main', devRef = 'refs/heads/dev', path: filePath }) {
  const rel = String(filePath || '').replace(/^\/+/, '');
  if (!rel || !f_refExists(root, mainRef) || !f_refExists(root, devRef)) return '';
  const r = liteChildProcess.spawnSync('git', ['diff', '--no-renames', mainRef, devRef, '--', rel], { cwd: root, encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
  if (r.status !== 0) throw new i_AtbError(`git diff 失败：${String(r.stderr || r.error || '').trim().slice(0, 300)}`);
  return String(r.stdout || '');
}

/* ---------- 变更记录引用（SPEC-05 / SPEC-06） ---------- */

// 私有：版本标题行的版本号匹配（单词边界：版本号前后不能紧跟数字或点，避免 2.0.2 命中 2.0.20）。
function f_headingHasVersion(heading, version) {
  const esc = String(version).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^0-9A-Za-z.])${esc}(?![0-9A-Za-z.])`).test(heading);
}

// 内部：按版本号取 CHANGELOG 对应段（该版本标题到下一个标题之间）。lang=en 读
// CHANGELOG_en.md，其余读 CHANGELOG.md。返回 { text }；文件缺失或没有该版本号段落时
// 返回 { missing: true }（不带 text——页面显示「变更记录尚未生成」，SPEC-06）。
// 文件读取走 lite-fs 门面（测试内存卷与生产磁盘同一代码路径）。
export function i_changelogSection(root, version, lang) {
  const file = lang === 'en' ? 'CHANGELOG_en.md' : 'CHANGELOG.md';
  let text = '';
  try {
    text = fs.readFileSync(path.join(root, file), 'utf8');
  } catch {
    text = '';
  }
  return f_changelogSectionFrom(text, version);
}

// 私有：纯函数——从 CHANGELOG 文本按版本号取段（生产读取与测试装配共用同一解析）。
function f_changelogSectionFrom(text, version) {
  const lines = String(text || '').split('\n');
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i]) && f_headingHasVersion(lines[i], version)) { start = i; break; }
  }
  if (start < 0) return { missing: true };
  let end = lines.length;
  for (let j = start + 1; j < lines.length; j++) {
    if (/^##\s+/.test(lines[j])) { end = j; break; } // 下一个版本标题：本段结束（不跨段）
  }
  return { text: lines.slice(start, end).join('\n').trim() };
}
