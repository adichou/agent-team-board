// REQ-20261215-004 发布检视（清单对比 + 变更记录引用）服务端核心。
// 清单对比（SPEC-17 / SPEC-18）：以 main 为基准，列出 dev 相对 main「新增 / 修改 / 删除」里
// 要随本次构建发布的文件，按 SKILLS 文件 / 配置文件 / 产品使用文档 / 对外接口文件 四组分组
// 返回；内部实现、开发用测试与工具脚本不列入四组（对外接口没变的源码改动不是发布前检视
// 重点），未命中任何分类条目的文件留在 extra 候选如实可见（添加入口已下线，字段保留兼容）。
// REQ-20261221-004：四类识别不再用页签自带的技术栈内置规则——分类判定统一读「项目目录」
// 存储（runtime/project-dirs/catalog.json，设置分区维护，project-dirs-store 叶子模块提供
// 读取与匹配口径）：页签按分类条目（默认行加手动行）匹配归组，测试代码条目命中的变更整笔
// 不进四组、也不进候选；旧的手动补充声明（release-diff-declares.json）与其写入接口随「清单
// 对比补充文件」分区一并退役，存量数据经 catalog 首读迁移并入。
// REQ-20261225-005：对外接口文件默认行读 package.json 入口清单（exports / bin / main / types，
// 展开通配后按扩展名与存在性过滤）——未发布版本按工作区清单、已发布版本按版本标签侧提交的
// 当时清单注入 catalog 归组，入口文件的变更进「对外接口文件」组；手动条目照旧优先。
// BUG-20261218-021：比较基准不再一律是「目标分支当前指向 vs dev 当前指向」——一键发布把 dev
// 快进合回 main 后两边指向同一提交，已发布版本实时比较恒为空、看起来像数据丢了。现在经
// i_releaseAnchorsOf 解析发布锚点：未发布版本 live 口径不变；已发布版本按「发布前 main 提交
// （发布运行账本 run.frozen.mainSha）→ 版本标签 v<版本号>」精确还原，缺发布前 main 锚点时按
// 相邻版本标签近似并标注，锚点都取不到时明确提示无法还原；清单对比四组、单文件差异、分析
// 提示词三个消费口同一解析。
// 变更记录引用（SPEC-05 / SPEC-06）：按版本号从项目根 CHANGELOG.md（英文读 CHANGELOG_en.md）
// 取该版本标题到下一个版本标题之间的一段，只读引用、不做任何改写。
import fs from 'litenvi-node/lite-fs.mjs';
import path from 'node:path';
import liteChildProcess from 'litenvi-node/lite-child_process.mjs';
import { i_AtbError } from './core.mjs';
import { i_isReleased, i_readVersion } from './build-store.mjs';
import { i_isExcludedSecretPath } from './config-scope.mjs';
import { i_apiManifestEntriesOfWorkspace, i_apiManifestPaths, i_projectDirsCatalog, i_matchProjectDir } from './project-dirs-store.mjs';
// REQ-20261221-011 SPEC-04 / SPEC-05：清单对比行的「受保护」判定与上报收口拦截共用同一导出
//（protected-paths.mjs 是叶子模块，此处引入不构成依赖循环）——按项目自己的清单判定，
// 命中任一模式或该路径是清单文件自身即受保护；无清单项目命中集为空（各行一律 false）。
import { i_protectedCheckOf } from './protected-paths.mjs';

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

// 私有：SwiftPM 清单事实（「项目目录」配置默认行注入用，REQ-20261221-004）：Package.swift
// 存在时返回其配置条目（Package.resolved 存在才计）与 atb-lintest 声明标记（024 例外口径——
// 声明了才把 .atb-lintest.yml / .swiftlint.yml 计入配置默认行）；浅层扫描根与子目录（≤3 层，
// 与 SwiftPM 多包约定一致）。本文件在 atb-local/no-stack-detection-outside-stack-support 的
// allowedFiles 豁免清单登记（eslint.config.mjs），栈清单文件名字面量收敛在此，存储模块
// project-dirs-store 只消费注入结果。
function f_swiftConfigFacts(root) {
  const f_hasManifestAt = (dir) => fs.existsSync(path.join(dir, 'Package.swift'));
  if (!root || !f_hasManifestAt(root)) return null;
  const f_scan = (dir, depth) => {
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return false; }
    for (const e of entries) {
      if (!e.isDirectory() || ['node_modules', '.git', '.build', 'agent-team-board'].includes(e.name) || depth >= 3) continue;
      if (f_scan(path.join(dir, e.name), depth + 1)) return true;
    }
    let text = '';
    try { text = fs.readFileSync(path.join(dir, 'Package.swift'), 'utf8'); } catch { return false; }
    return /atb-lintest/.test(text);
  };
  const paths = ['Package.swift'];
  if (fs.existsSync(path.join(root, 'Package.resolved'))) paths.push('Package.resolved');
  return { paths, lintestDeclared: f_scan(root, 0) };
}

// 私有：看板条目数据目录（仓库根 agent-team-board/data）路径判定（REQ-20261218-017 SPEC-01）。
// 条目说明 / 用例 / 报告是任务管理数据，不属于随构建发布的文件：清单对比候选与四组分组都
// 不收该目录及其所有子路径。
function f_isBoardDataPath(p) {
  const s = String(p || '').trim().replace(/\\/g, '/').replace(/^\.\//, '');
  return s === 'agent-team-board/data' || s.startsWith('agent-team-board/data/');
}

/* ---------- 清单对比（SPEC-17 / SPEC-18；REQ-20261221-004 读「项目目录」） ---------- */

// 内部：清单对比主体。以 mainRef 为基准、devRef 为目标，直接比较两个分支指向的提交树：
// 只在 dev 有 → 新增（A）、只在 main 有 → 删除（D）、两边都有且内容不同 → 修改（M）。
// 返回 { groups: { skills, config, docs, api }, extra, stack }：分类判定统一经
// i_matchProjectDir 读「项目目录」catalog（默认行加手动条目，REQ-20261221-004）；未命中任何
// 条目的变更文件留在 extra（「添加文件」入口已随设置分区下线，字段保留如实可见）；测试代码
// 条目命中的变更整笔不进四组、也不进 extra（SPEC-06）。每组行 { path, status } 按路径排序；
// 非 git / 引用缺失按四组全空返回（界面显示「无变更」，不虚构差异）。
function f_releaseDiff(root, { mainRef = 'refs/heads/main', devRef = 'refs/heads/dev', catalog = null } = {}) {
  const empty = { skills: [], config: [], docs: [], api: [] };
  if (!f_refExists(root, mainRef) || !f_refExists(root, devRef)) return { groups: empty, extra: [], stack: { js: false, swift: false, recognized: false, notices: [], hint: null } };
  // 变更路径集合：git diff --name-only --no-renames <main> <dev>（lite 与真实 git 同支持）
  const changed = f_git(root, 'diff', '--name-only', '--no-renames', mainRef, devRef)
    .split('\n').map((s) => s.trim()).filter(Boolean);
  const mainTree = new Set(f_git(root, 'ls-tree', '--name-only', '-r', mainRef).split('\n').map((s) => s.trim()).filter(Boolean));
  const devTree = new Set(f_git(root, 'ls-tree', '--name-only', '-r', devRef).split('\n').map((s) => s.trim()).filter(Boolean));
  const groups = { skills: [], config: [], docs: [], api: [] };
  const extra = [];
  for (const p of changed) {
    // BUG-20261217-024：排除模式（.env* / *.pem / *.key / *credential*）强制生效且优先于
    // 手动条目——被排除路径不进四组分组、也不进「添加文件」候选，完全不列入对比
    if (i_isExcludedSecretPath(p)) continue;
    // REQ-20261218-017 SPEC-01：看板条目数据目录（agent-team-board/data）强制排除，与密钥
    // 排除同口径——不进四组分组、不进「添加文件」候选。
    if (f_isBoardDataPath(p)) continue;
    const kind = i_matchProjectDir(catalog, p);
    const status = !mainTree.has(p) && devTree.has(p) ? 'A' : mainTree.has(p) && !devTree.has(p) ? 'D' : 'M';
    if (!kind) { extra.push({ path: p, status }); continue; } // 未命中条目：不列入四组，留在候选如实可见
    if (!groups[kind]) continue; // 测试代码等暂无清单对比消费方的分类：整笔不进四组、也不进候选（SPEC-06）
    groups[kind].push({ path: p, status });
  }
  for (const key of Object.keys(groups)) groups[key].sort((a, b) => a.path.localeCompare(b.path));
  extra.sort((a, b) => a.path.localeCompare(b.path));
  const recognized = fs.existsSync(path.join(root, 'package.json')) || fs.existsSync(path.join(root, 'Package.swift'));
  return {
    groups,
    extra,
    stack: {
      js: fs.existsSync(path.join(root, 'package.json')),
      swift: fs.existsSync(path.join(root, 'Package.swift')),
      recognized,
      notices: [],
      // BUG-20261217-024 口径保留：未识别到清单文件时如实提示（配置文件默认规则按共享扩展名
      // 清单自动归类，其余文件只按手动条目列出）。
      hint: recognized ? null : '未识别到项目清单文件；配置文件按共享扩展名清单自动归类，其余文件只列出你手动添加的。',
    },
  };
}

/* ---------- 发布锚点解析（BUG-20261218-021：已发布版本按发布锚点还原发布时差异） ---------- */

// 私有：读取发布运行账本（只读；runId 形态校验防路径逃逸，非法 / 缺失 / 损坏返回 null）。
// 路径与 BPUB 编号校验沿用 build-store.f_publishRunOf 同一口径（只读不写，不引入反向依赖）。
function f_readPublishRun(dataDir, runId) {
  const id = String(runId || '');
  if (!/^BPUB-[A-Za-z0-9-]+$/.test(id)) return null;
  let text;
  try { text = fs.readFileSync(path.join(dataDir, 'runtime', 'builds', 'publish-runs', id, 'run.json'), 'utf8'); } catch { return null; }
  try { return JSON.parse(text); } catch { return null; }
}

// 私有：引用 / 提交在本地是否可达，可达返回完整提交号，否则返回 null（rev-parse 校验失败
// 按「锚点缺失」处理，不抛错——换机浅克隆、标签被删都走这里，由近似或无法还原承接）。
function f_refSha(root, ref) {
  const r = liteChildProcess.spawnSync('git', ['rev-parse', '--verify', '--quiet', ref], { cwd: root, encoding: 'utf8' });
  const out = String(r.stdout || '').trim();
  return r.status === 0 && out ? out : null;
}

// 私有：逐段数字比较版本号（a < b → -1；只用于 vX.Y.Z 形态，形态过滤在调用方完成）。
function f_cmpVersionSegments(a, b) {
  const as = String(a).split('.').map(Number);
  const bs = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(as.length, bs.length); i++) {
    const x = as[i] || 0;
    const y = bs[i] || 0;
    if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

// 私有：本地全部 vX.Y.Z 形态的版本标签，且每个都经 rev-parse 校验可达（git tag 列全量后
// 按形态过滤；标签是发布第⑩步留在 git 里的独立事实，近似路径不依赖看板记录）。
function f_listVersionTags(root) {
  let out = '';
  try {
    out = String(liteChildProcess.spawnSync('git', ['tag'], { cwd: root, encoding: 'utf8', timeout: 60000 }).stdout || '');
  } catch { return []; }
  return String(out).split('\n').map((s) => s.trim()).filter((t) => /^v\d+\.\d+\.\d+$/.test(t) && f_refSha(root, `refs/tags/${t}`));
}

// 私有：版本号小于当前版本的最大的上一版本标签（没有 → null，首个版本无法近似）。
// 逐段数字比较（1.0.10 > 1.0.9），不按字符串比较。
function f_prevVersionTag(root, version) {
  const cur = String(version || '');
  if (!/^\d+\.\d+\.\d+$/.test(cur)) return null;
  let best = null;
  for (const tag of f_listVersionTags(root)) {
    const seg = tag.slice(1); // 去掉 v 前缀
    if (f_cmpVersionSegments(seg, cur) < 0 && (!best || f_cmpVersionSegments(seg, best.slice(1)) > 0)) best = tag;
  }
  return best;
}

// 内部：发布锚点解析（清单对比四组 / 单文件差异 / 分析提示词三个消费口同源）。
// 未发布版本（i_isReleased 为假）→ live：沿用现状口径实时比较目标分支与 dev，一个字不改。
// 已发布版本按发布锚点还原该版本发布时的差异（BUG-20261218-021），按序解析：
//   ① 精确锚点：发布运行账本冻结的发布前 main 提交（run.frozen.mainSha）与版本标签
//      v<版本号> 都在本地可达 → 基准 = 发布前 main 提交，目标 = 版本标签（快进合并与
//      真合并两种发布形态下口径一致：基准提交已包含 main 当时的独有提交）。
//   ② 近似锚点（人工 2026-12-18 确认）：缺发布前 main 锚点（账本缺失 / 未记录 / 提交不可达），
//      但本版本标签可达且存在上一版本标签 → 基准 = 上一版本标签，目标 = 本版本标签，附近似标注。
//   ③ 无法还原：以上锚点都取不到（版本标签不可达；或缺发布前 main 锚点且无上一版本标签——
//      首个版本；或存量计划没填版本号）→ 不做对比，按缺什么给出明确提示，不静默显示「无变更」。
// 返回 { mode, mainRef, devRef, notices, anchorNote, tag, prevTag, mainSha }；anchorNote 为
// 页签说明行的锚点说明（live 为空串，前端按有无回退现行文案），notices 走 stack.notices
// 现有通道渲染成页面可见提示。
export function i_releaseAnchorsOf(dataDir, root, v) {
  const target = v.targetBranch ? `refs/heads/${v.targetBranch}` : 'refs/heads/main';
  if (!i_isReleased(v, dataDir)) {
    return { mode: 'live', mainRef: target, devRef: 'refs/heads/dev', notices: [], anchorNote: '', tag: null, prevTag: null, mainSha: null };
  }
  const tag = v.version ? `v${v.version}` : null;
  const tagSha = tag ? f_refSha(root, `refs/tags/${tag}`) : null;
  // 发布前 main 锚点：经 confirmedRunId 读发布运行账本冻结输入，提交对象本地可达才算在账。
  const run = f_readPublishRun(dataDir, v.release && v.release.confirmedRunId);
  const mainSha = f_refSha(root, (run && run.frozen && run.frozen.mainSha) || '');
  if (mainSha && tagSha) {
    return {
      mode: 'exact', mainRef: mainSha, devRef: `refs/tags/${tag}`, notices: [],
      anchorNote: `已发布版本：以发布前 main 提交 ${mainSha.slice(0, 7)} 为基准、版本标签 ${tag} 为目标，列出该版本发布时的新增 / 修改 / 删除里要随本次构建发布的文件；内部实现与开发用测试不列入。点左侧文件在右侧看具体内容差异。`,
      tag, prevTag: null, mainSha,
    };
  }
  if (!tagSha) {
    // 版本标签本地不可达（新克隆未拉标签、标签被删）或存量计划没填版本号 → 无法还原。
    const why = v.version ? `无法还原发布对比：本地没有该版本的版本标签 ${tag}。` : '无法还原发布对比：版本计划未填写版本号，取不到版本标签。';
    return {
      mode: 'unavailable', mainRef: null, devRef: null, notices: [why],
      anchorNote: '已发布版本：无法还原发布对比——本地缺少还原该版本发布差异所需的锚点，原因见下方提示；清单分组不再展示实时对比。',
      tag, prevTag: null, mainSha: null,
    };
  }
  // 缺发布前 main 锚点：按相邻版本标签近似（上一版本标签 → 本版本标签）。
  const prevTag = f_prevVersionTag(root, v.version);
  if (prevTag) {
    return {
      mode: 'approx', mainRef: `refs/tags/${prevTag}`, devRef: `refs/tags/${tag}`,
      notices: ['缺发布前 main 锚点，以上一版本标签为基线的近似对比，可能含 main 独有提交'],
      anchorNote: `已发布版本：以上一版本标签 ${prevTag} 为基准、版本标签 ${tag} 为目标，近似列出该版本发布时的新增 / 修改 / 删除里要随本次构建发布的文件；内部实现与开发用测试不列入。点左侧文件在右侧看具体内容差异。`,
      tag, prevTag, mainSha: null,
    };
  }
  // 首个版本没有上一版本可近似（人工已确认：直接如实提示，不回退实时比较）。
  return {
    mode: 'unavailable', mainRef: null, devRef: null,
    notices: ['无法还原发布对比：缺发布前 main 锚点，本地也没有上一版本的版本标签（首个版本无法近似）。'],
    anchorNote: '已发布版本：无法还原发布对比——本地缺少还原该版本发布差异所需的锚点，原因见下方提示；清单分组不再展示实时对比。',
    tag, prevTag: null, mainSha: null,
  };
}

/* ---------- 项目目录 catalog 读取（REQ-20261221-004 SPEC-06 / SPEC-08） ---------- */

// 私有：对外接口默认条目按锚点模式取值（REQ-20261225-005 SPEC-06）：未发布版本（live）按
// 工作区 package.json 现算（与 config / docs 默认行同读工作区现状口径）；已发布版本（精确 /
// 近似锚点，对比目标都是版本标签指向提交）读标签侧「当时」的清单内容并按当时实际文件展开
// 通配——git show <标签>:package.json 读清单，git ls-tree 取该提交文件清单做存在性判定与
// 通配展开，工作区当前清单不参与。锚点无法还原（unavailable）时返回 null（调用方不做对比，
// 四组为空，与现状一致）。标签侧读不到 package.json 或 git 读取失败按无清单口径返回空数组，
// 不阻塞分组。
function f_apiEntriesForAnchors(root, anchors) {
  if (anchors.mode === 'unavailable') return null;
  if (anchors.mode === 'live') return i_apiManifestEntriesOfWorkspace(root);
  let text = null;
  try { text = f_git(root, 'show', `${anchors.devRef}:package.json`); } catch { text = null; }
  let files = new Set();
  try {
    files = new Set(f_git(root, 'ls-tree', '--name-only', '-r', anchors.devRef).split('\n').map((s) => s.trim()).filter(Boolean));
  } catch { files = new Set(); }
  return i_apiManifestPaths(text, files);
}

// 私有：手动条目清单（页签「补充」标记的数据源）：catalog 手动条目按分类摊平为
// [{ path, type, category }]，按路径排序。
function f_manualListOf(catalog) {
  const rows = [];
  for (const [key, list] of Object.entries(catalog?.manual || {})) {
    for (const entry of list || []) rows.push({ path: entry.path, type: entry.type, category: key });
  }
  return rows.sort((a, b) => a.path.localeCompare(b.path));
}

// 内部：按版本计划编号取清单对比（GET /api/build/release-diff 的数据层）。返回
// { groups, extra, stack, manual }：manual 为项目目录手动条目清单（前端据此显示「补充」
// 标记与「移出」入口）。比较基准 / 目标经 i_releaseAnchorsOf 解析（BUG-20261218-021）：
// 未发布版本 live 口径不变；已发布版本按发布锚点还原发布时差异，近似 / 无法还原的提示
// 放进 stack.notices（前端已有可见渲染通道），锚点说明放 stack.anchorNote 供页签说明行使用。
// 分类读取统一经 i_projectDirsCatalog（首读触发旧数据迁移，SPEC-05 / SPEC-08 三处同源）；
// 对外接口默认条目按锚点模式注入（REQ-20261225-005 SPEC-06：live 按工作区清单、已发布按
// 版本标签侧当时清单，手动条目照旧优先于默认清单）。
export function i_releaseDiffOfVersion(dataDir, root, id) {
  const v = i_readVersion(dataDir, id);
  const anchors = i_releaseAnchorsOf(dataDir, root, v);
  const catalog = i_projectDirsCatalog(dataDir, root, f_swiftConfigFacts(root), { apiEntries: f_apiEntriesForAnchors(root, anchors) });
  let out;
  if (anchors.mode === 'unavailable') {
    // 锚点缺失且无法近似：不做对比，四组为空但提示是响应的必要组成，不静默显示「无变更」。
    out = { groups: { skills: [], config: [], docs: [], api: [] }, extra: [], stack: { js: false, swift: false, recognized: false, notices: anchors.notices, hint: null, anchorNote: anchors.anchorNote } };
  } else {
    out = f_releaseDiff(root, { mainRef: anchors.mainRef, devRef: anchors.devRef, catalog });
    out.stack = { ...out.stack, notices: [...(out.stack.notices || []), ...anchors.notices], anchorNote: anchors.anchorNote };
  }
  // REQ-20261221-011 SPEC-04 / SPEC-05：四组与 extra 候选行逐行带 protected 布尔——按项目
  // 自己的受保护路径清单判定（命中模式或清单文件自身，与收口拦截同一判定语义；判定在归类
  // 结果上叠加，不钉死组数与组名）。无清单项目命中集为空，各行一律 false，界面与数据都与
  // 现在一致；清单存在但无法解析时按收口「宁可误拦」同一口径全部视为命中。变更分析提示词
  // 不消费本标记（提示词走 f_releaseDiff 原始结果，不标受保护）。
  const protectedHits = new Set(i_protectedCheckOf(root, [
    ...out.groups.skills, ...out.groups.config, ...out.groups.api, ...out.groups.docs, ...out.extra,
  ].map((r) => r.path)).hits);
  for (const key of Object.keys(out.groups)) {
    out.groups[key] = (out.groups[key] || []).map((r) => ({ ...r, protected: protectedHits.has(r.path) }));
  }
  out.extra = (out.extra || []).map((r) => ({ ...r, protected: protectedHits.has(r.path) }));
  // REQ-20261221-004：manual 为「项目目录」catalog 手动条目清单（页签「补充」标记与「移出」
  // 的数据源；旧 declares 清单随本单退役）。
  out.manual = f_manualListOf(catalog);
  return out;
}

/* ---------- 变更分析提示词（REQ-20261216-017 SPEC-02） ---------- */

// 内部：按版本计划生成「变更分析提示词」（POST /api/build/release-diff/prompt 的数据层）。
// 提示词由服务端按版本记录生成、前端不自行拼装业务事实：与清单对比同源（同一 f_releaseDiff
// 分类与 i_releaseAnchorsOf 锚点解析，BUG-20261218-021 起已发布版本按发布锚点生成），
// 内容六要素——①角色与任务（只分析、不修改代码、不提交）②项目根 / 版本计划编号与版本号
// ③对比基准与比较对象（live 写基准分支；已发布版本写明实际锚点——精确：发布前 main 提交 ..
// 版本标签；近似：上一版本标签 .. 本版本标签并注明近似对比）④四组变更清单（路径 + A/M/D，
// 与页签展示一致，内部实现不列入）⑤三项分析任务与溯源方法（git diff / git log 按实际基准
// 区间 --oneline / atb commit which）⑥版本计划关联条目线索（无关联条目如实注明）；
// 末尾要求按「变更详情 / 用户影响 / 来源需求」三节输出。版本计划编号非法 / 不存在 →
// i_readVersion 抛 AtbError（外层统一 400）；已发布版本锚点无法还原时同样抛 AtbError（400，
// 文案同无法还原提示），不生成「四组均无变更」的误导提示词。提示词以中文生成（界面与仓库
// 约定均中文为主；英文界面只翻译界面文案，不翻译提示词内容）。
export function i_releaseDiffPrompt(dataDir, root, id) {
  const v = i_readVersion(dataDir, id);
  const anchors = i_releaseAnchorsOf(dataDir, root, v);
  if (anchors.mode === 'unavailable') {
    throw new i_AtbError(anchors.notices.join(' '));
  }
  const mainName = anchors.mainRef.replace(/^refs\/heads\//, '');
  const catalog = i_projectDirsCatalog(dataDir, root, f_swiftConfigFacts(root), { apiEntries: f_apiEntriesForAnchors(root, anchors) });
  const { groups } = f_releaseDiff(root, { mainRef: anchors.mainRef, devRef: anchors.devRef, catalog });
  // 对比基准与溯源区间按锚点模式写明（live 保持现行文案，一个字不改）。
  let baseline;
  let range;
  if (anchors.mode === 'exact') {
    const short = anchors.mainSha.slice(0, 7);
    baseline = `对比基准：发布前 main 提交 ${short} .. 版本标签 ${anchors.tag}（比较版本标签 ${anchors.tag} 相对发布前 main 提交的新增 / 修改 / 删除，只含该版本随包发布的文件；内部实现与开发用测试不列入）`;
    range = `${short}..${anchors.tag}`;
  } else if (anchors.mode === 'approx') {
    baseline = `对比基准：上一版本标签 ${anchors.prevTag} .. 本版本标签 ${anchors.tag}（近似对比，可能含 main 独有提交；比较两个版本标签间的新增 / 修改 / 删除，只含该版本随包发布的文件；内部实现与开发用测试不列入）`;
    range = `${anchors.prevTag}..${anchors.tag}`;
  } else {
    baseline = `对比基准：${mainName}（比较 dev 相对 ${mainName} 的新增 / 修改 / 删除，只含要随本次构建发布的文件；内部实现与开发用测试不列入）`;
    range = `${mainName}..dev`;
  }
  const lines = [
    '你是资深发布评审。请只做分析，不修改任何代码、不执行任何写操作、不提交。',
    '',
    `项目根：${root}`,
    `版本计划：${v.id}（版本号 ${v.version || '未填写'}）`,
    baseline,
    '',
    '## 本次发布文件清单',
  ];
  // 组名与清单对比页签四组一致（REQ-20261221-004 SPEC-06：提示词与页签同源同组名）。
  const groupTitle = { skills: 'SKILLS 文件', config: '配置文件', docs: '产品使用文档', api: '对外接口文件' };
  const statusTitle = { A: '新增', M: '修改', D: '删除' };
  let total = 0;
  for (const [key, title] of Object.entries(groupTitle)) {
    const rows = groups[key] || [];
    total += rows.length;
    lines.push(`${title}（${rows.length}）：`);
    for (const row of rows) lines.push(`- ${row.status} ${row.path}（${statusTitle[row.status] || row.status || ''}）`);
  }
  if (!total) lines.push('（四组均无变更）');
  lines.push(
    '',
    '## 请完成三项分析',
    `1. 变更详情：逐文件说明改了什么。可运行 git diff ${range} -- <路径> 查看具体差异。`,
    '2. 用户影响：评估每项变更对应用用户的影响（行为变化、兼容性、需要留意的点）。',
    `3. 来源需求：追溯每项变更来自哪个需求或 Bug。提交主题含 REQ-/BUG- 单号：用 git log ${range} --oneline 比对提交主题，可用 atb commit which <hash> 反查。`,
  );
  const items = v.items || [];
  if (items.length) {
    lines.push(`版本计划关联条目（溯源起点）：${items.map((it) => `${it.itemId} ${it.title || ''}`.trim()).join('；')}`);
  } else {
    lines.push('版本计划暂无关联条目：请按提交主题里的 REQ-/BUG- 单号自行溯源。');
  }
  lines.push(
    '',
    '## 输出要求',
    '按三节输出：一、变更详情；二、用户影响；三、来源需求。每节给出结论与依据。',
  );
  return { prompt: lines.join('\n') };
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
// CHANGELOG_en.md，其余读 CHANGELOG.md。REQ-20261218-015：语言回退只发生在「文件不存在」
// 时——对应语言文件缺失（读取失败）才回退读另一语言文件；文件存在但缺当前版本号段落不回退
//（缺段说明该语言还没写这一版发布说明，用另一语言内容顶替会让用户读到错误语言的发布记录）。
// 成功返回 { text, file }（file 为实际读到的文件名，页面标题的来源文件名据此展示）；
// 文件缺失（含两个语言文件都不存在）或对应语言文件没有该版本号段落时返回 { missing: true }
//（不带 text——页面显示「变更记录尚未生成」，SPEC-06）。
// 文件读取走 lite-fs 门面（测试内存卷与生产磁盘同一代码路径）。
export function i_changelogSection(root, version, lang) {
  const files = lang === 'en'
    ? ['CHANGELOG_en.md', 'CHANGELOG.md']
    : ['CHANGELOG.md', 'CHANGELOG_en.md'];
  for (const file of files) {
    let text = '';
    try {
      text = fs.readFileSync(path.join(root, file), 'utf8');
    } catch {
      continue; // 对应语言文件不存在：回退读另一语言文件（SPEC-02）
    }
    const section = f_changelogSectionFrom(text, version);
    if (section.missing) return { missing: true }; // 文件在但缺当前版本段：不回退（人工作答口径）
    return { text: section.text, file };
  }
  return { missing: true }; // 两个语言文件都不存在：同样按未生成处理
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
