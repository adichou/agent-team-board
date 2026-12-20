#!/usr/bin/env node
// PreToolUse 守卫 —— 确定性拦截 Agent 的越权操作（REQ-20260901-003 扩展后含两层）。
// 由 hooks 配置以两种模式调起（ZCode 用 hooks/hooks.json 的 process schema，
// Codex 用 hooks/codex.json 的 command schema——BUG-20260906-014），hook 输入 JSON 从 stdin 读取：
//   state-guard.mjs file  ① Write/Edit 直写 agent-team-board/runtime/status/**.json（条目实时状态）
//                         ② 无有效认领锁时 Write/Edit 本插件源码（scripts/commands/skills/hooks/manifest 等；
//                            插件根第一层发布文档例外——REQ-20260918-002 根 README.md，REQ-20260923-001
//                            扩展到四类标准发布文档 CHANGELOG/FEATURES/AGENTS 与版本记录 v.customDocs
//                            清单内自定义文档：纯文档，无锁即可更新）
//   state-guard.mjs bash  ① 改写 intent 触碰 status.json（cat 等只读放行）
//                         ② atb status <ID> accepted|planned|done（人工专属）
//                         ③ curl 打 Status Board 人工 API
//                         ④ 无有效认领锁时 Bash 改写本插件源码（sed/tee/重定向等；插件根第一层
//                            发布文档同口径豁免——REQ-20260918-002 / REQ-20260923-001）
//                         ⑤ 流程外 git commit（仅看板项目内；REQ-20260911-009——系统自动
//                            提交不经 Agent Bash；REQ-20260917-002 起放行文档讨论轮提交：
//                            仅条目目录用户数据 + 带 pathspec + 主题含条目编号；REQ-20260918-002
//                            起放行根 README.md 文档提交，REQ-20260923-001 扩展为全部豁免发布
//                            文档：pathspec 全为豁免文档 + 主题「类型: 描述 单号」合规；参数文本
//                            中的 git+commit 字样不再误拦——按命令位语义识别真实提交命令）
// 放行条件（源码保护）：当前项目看板 .locks/ 下存在未过期（24h）认领锁。
// REQ-20261008-001（分支豁免）：写目标所属的实际插件 Git 工作区在明确的非 dev/main
// 本地分支（如 codex/tdd-mock）时，豁免该写目标的认领锁要求（file 与 Bash 同一口径，
// 分支按写目标归一落点实时判定，不取调用方 cwd 分支，不跨工具调用缓存）；dev/main、
// 非 Git、detached HEAD 与分支判定失败继续按认领锁门禁保守处理。仅放宽源码写入的
// 锁要求——runtime/status 直写、人工专属状态、git 提交门禁与锁语义不变。
// 锁生命周期（BUG-20260903-002）：claim 创建 → report / 确认完成 / 驳回 即释放，
// 残留锁可用 atb prune-locks 清理——「有锁=确有会话在开发中」的放行条件因此重新收紧。
// 退出码：0 放行；2 拒绝（stderr 原因会反馈给 Agent）；其他非零视为错误。

import fs from 'litenvi-node/lite-fs.mjs'; // 皮下门面（与 atb.mjs 同形态）：未 mock 时逐方法透传原生 fs；测试经虚拟 node 进程内执行时可读到暂存 stdin（fd 0）与内存卷看板世界
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { i_validateCommitSubject } from './lib/commit-store.mjs';
import { i_PUBLISH_DOC_KEYS, i_customDocsOf } from './lib/publish-flow.mjs';

const mode = process.argv[2];

let raw = '';
try {
  raw = fs.readFileSync(0, 'utf8');
} catch { raw = ''; } // stdin 不可读：按空输入处理，守卫降级为放行（钩子输入缺失不应阻断会话）
let hook = {};
try {
  hook = JSON.parse(raw);
} catch { hook = {}; } // 输入非合法 JSON：按空 hook 处理（toolInput 为空 → 全部检查落空并放行）

const toolInput = hook.tool_input || {};

function f_deny(reason) {
  process.stderr.write(`[agent-team-board] 已拦截：${reason}\n`);
  process.exit(2);
}

const HUMAN_STATE_HINT =
  'accepted / planned / done 仅限人工操作：请在 Status Board（/board）点击按钮，' +
  '或由用户在终端执行 node <插件>/scripts/atb.mjs status <ID> <状态>。';

const CODE_GUARD_HINT =
  '插件源码受看板流程保护：改动前请先 /req 或 /bug 登记 → 人工接受 → /dev 认领（claim 产生认领锁），' +
  '认领锁有效期间方可修改。当前项目看板无有效认领锁。';

// ---------- 插件源码保护（REQ-20260901-003）----------

// 以本脚本自身位置解析插件根（realpath 兼容软链与缓存两种安装形态）。
// 本脚本位于 <插件根>/scripts/ 下，只上跳一层即插件根（BUG-20260906-015：
// 早期多跳一层到插件根父目录，导致 docs/ 豁免永不命中、保护范围整体上移）。
const PLUGIN_ROOT = fs.realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'));
const PROTECTED_DIRS = ['scripts', 'commands', 'skills', 'hooks', '.zcode-plugin', '.codex-plugin', 'assets'];
const CLAIM_LOCK_STALE_MS = 24 * 60 * 60 * 1000;

// BUG-20260908-001：目标不存在（新建文件）时上溯最近存在的祖先做 realpath 归一，再以
// 剩余后缀段判定落点是否插件源码（docs/ 豁免照旧）。此前 file 模式先 existsSync 再
// 判定（isPluginSource 注释「调用方先 existsSync」），新建文件直接跳过源码保护；现与
// Bash 侧 token 判定（BUG-20260907-008）统一口径。
// REQ-20260918-002：插件根第一层的 README.md（纯文档）豁免——无锁改写放行，仅此单文件，
// 其他根下文件与目录内同名 README.md 保护不变。
// REQ-20260918-002：插件根第一层的 README.md（纯文档）豁免——无锁改写放行。
// REQ-20260923-001：豁免扩展为插件根第一层「发布文档」单文件集合——
//   ① 四类标准发布文档（publish-flow PUBLISH_DOC_KEYS：README / CHANGELOG / FEATURES /
//      AGENTS 各 <KEY>.md，与 publishDocFiles 默认语言文件名一致）；
//   ② 自定义发布文档（文档编写页「＋ 添加文档」加入，REQ-20260922-003）：以版本记录
//      v.customDocs 为事实源（<插件根>/agent-team-board/runtime/builds/versions/<BLD-*>/
//      version.json，发布文档位于板根上一级 = 插件根第一层，守卫按目标落点取值、与
//      hook.cwd 无关；多条版本记录取并集——守卫做静态判定无「当前活跃版本」可用，
//      比活跃版口径宽的部分见条目 test-report.md 待人工落定）。
// REQ-20261201-008：GUIDE 教程成为第五类标准发布文档，按标准发布文档口径静态加入豁免——
// 对所有项目生效（写根 GUIDE.md / GUIDE_<lang>.md 无锁放行）。守卫看不到版本计划上下文
//（分不清新建计划与存量计划），这与「GUIDE 对所有计划都是保留名」是同一口径的两面：
// 文档流程里存量计划不出 GUIDE 行，但 GUIDE 名字本身已是标准发布文档名；语言变体
// GUIDE_<lang>.md 一并放行（教程随语言集展开，AI 写作 / 翻译轮要写这些文件，不同于四类
// 保守口径——四类语言变体不豁免的边界不变）。
// 边界保守口径（README「待确认」1/2 落定前不弱化既有拦截）：语言变体 <KEY>_<lang>.md
// 与点号命名（README_en.md / README.en.md / MIGRATION_en.md）不豁免（GUIDE 见上除外）；
// LICENSE（单文件类恒无扩展名，保留名不可能进 customDocs；REQ-20261220-007 起许可证文件名
// 为不带扩展名的 LICENSE，旧带 .md 后缀的名字不豁免）与不在清单内的文件不豁免。文件名
// 大小写敏感（customDocsOf 归一为大写 KEY，publishDocFiles 恒输出大写文件名；小写变体
// 不匹配不豁免，与既有 README 口径一致）。
// REQ-20261216-001：产品文档全集并入豁免——七类标准键（README / GUIDE / FEATURES / CHANGELOG /
// AGENTS / DESIGN / LICENSE）及其语言变体 <KEY>_<lang>.md（下划线 + 2–3 字母语言码，KEY 恒为
// 大写、文件名大小写敏感）整体按「根第一层纯文档」放行：主仓与独立工作区内无锁可改，主仓
// 提交通道②同口径扩展到全集；GUIDE 形态只是其既有子集。既有保守边界不变：点号命名
// （README.en.md 等）不是语言变体，与不在清单内的根第一层文件（如自建 NOTES.md）照旧按
// 受保护源码处理（SPEC-07）。
// BUG-20260927-001：豁免发布文档正文引用的仓库内本地图片与文档同为纯资源——写入侧无锁
// 可改（realpathAncestralHitsPluginRoot 内按「被引用图片集合」判定）、提交侧可随文档一并
// 入库（pathspecIsReferencedRootDocImage），集合按文档正文静态解析，不入源码 / 看板目录。
let exemptRootDocsCache = null;
function f_exemptRootDocNames() {
  if (exemptRootDocsCache) return exemptRootDocsCache;
  // REQ-20261201-008：GUIDE.md（默认语言份）静态并入豁免集合；其余语言份由
  // f_isExemptRootDocName 按 GUIDE_<lang>.md 形态放行（语言集可配置，不做静态枚举）。
  const names = new Set([...i_PUBLISH_DOC_KEYS, 'GUIDE'].map((key) => `${key}.md`));
  const versionsRoot = path.join(PLUGIN_ROOT, 'agent-team-board', 'runtime', 'builds', 'versions');
  let versionDirs = [];
  try {
    versionDirs = fs.readdirSync(versionsRoot);
  } catch { versionDirs = []; } // 无看板版本记录（如缓存安装形态）→ 按空清单处理，仅标准文档豁免
  for (const name of versionDirs) {
    if (!/^BLD-\d{8}-\d{3}$/.test(name)) continue;
    try {
      const v = JSON.parse(fs.readFileSync(path.join(versionsRoot, name, 'version.json'), 'utf8'));
      for (const key of i_customDocsOf(v)) names.add(`${key}.md`);
    } catch { continue; } // 单条版本记录损坏不影响其余：跳过该版本目录继续
  }
  exemptRootDocsCache = names;
  return names;
}

// 豁免精确到插件根第一层的文档单文件名（REQ-20260923-001 规则 5）；
// REQ-20261201-008：GUIDE 教程的语言变体 GUIDE_<lang>.md（2–3 字母缩写，与保留名后缀
// 形态同构）一并豁免——带教程计划的翻译轮要写这些文件。
// REQ-20261216-001：产品文档全集（七类标准键及其语言变体 <KEY>_<lang>.md，SPEC-01 名单）
// 整体并入同一豁免——修改侧主仓与工作区无锁可改、提交侧主仓通道②同口径扩展；GUIDE 形态
// 只是产品文档名单的既有子集，判定合一。
// REQ-20261220-007：许可证文件名恒为无扩展名的 LICENSE（旧带 .md 后缀的名字不再是产品
// 文档、不豁免，无兼容回退）。
const PRODUCT_ROOT_DOC_RE = /^(?:README|GUIDE|FEATURES|CHANGELOG|AGENTS|DESIGN)(?:_[A-Za-z]{2,3})?\.md$|^LICENSE$/;

function f_isExemptRootDocName(name) {
  return typeof name === 'string'
    && (f_exemptRootDocNames().has(name) || PRODUCT_ROOT_DOC_RE.test(name));
}

// 归一路径为「插件根内绝对路径 + 相对 posix 路径」：目标已存在直接 realpath；目标不存在
// （新建文件 / 写新图）取最近存在祖先 realpath 再拼接剩余段（BUG-20260908-001 同口径，
// BUG-20260927-001 抽取为写入侧与提交侧共用实现）。返回 null = 插件根之外或解析失败；
// relPosix 为 '' = 目标即插件根。absNorm 是归一后的绝对落点（realpath / 祖先 realpath +
// 剩余段），REQ-20261008-001 分支豁免按它定位写目标实际所属的 Git 工作区。
function f_pluginRootNormOf(absPath) {
  let abs = path.resolve(absPath);
  const suffix = [];
  for (;;) {
    if (fs.existsSync(abs)) {
      try {
        const real = fs.realpathSync(abs);
        const rel = path.relative(PLUGIN_ROOT, real);
        if (rel.startsWith('..') || path.isAbsolute(rel)) return null; // 插件根之外
        const relPosix = rel.split(path.sep).join('/');
        if (suffix.length === 0) {
          // 目标本身存在：relPosix 即目标相对路径（'' = 目标即插件根）
          return { relPosix, absNorm: real };
        }
        // 祖先即插件根：剩余段即相对路径；祖先在根内：祖先相对路径 + 剩余段
        const joined = suffix.join('/');
        return {
          relPosix: relPosix === '' ? joined : `${relPosix}/${joined}`,
          absNorm: relPosix === '' ? path.join(PLUGIN_ROOT, ...suffix) : path.join(real, ...suffix),
        };
      } catch {
        return null;
      }
    }
    const parent = path.dirname(abs);
    if (parent === abs) return null;
    suffix.unshift(path.basename(abs));
    abs = parent;
  }
}

function f_pluginRootRelPosixOf(absPath) {
  const n = f_pluginRootNormOf(absPath);
  return n ? n.relPosix : null;
}

// REQ-20261008-001：合并判定——路径归一后命中插件源码保护范围时返回归一绝对落点（供
// 分支豁免按实际工作区判定），否则返回 null。豁免口径与原 realpathAncestralHitsPluginRoot
// 完全一致（docs/ 板根 / 根第一层发布文档 / 引用图片不放行范围）。
function f_pluginSourceHitAbsOf(absPath) {
  const n = f_pluginRootNormOf(absPath);
  if (!n) return null;
  const { relPosix, absNorm } = n;
  if (relPosix === '') return null; // 目标即插件根本身：与原 !relPosix 口径一致，不计入源码命中
  // 看板数据目录豁免（docs/ 历史前缀 + agent-team-board/ 板根，REQ-20260916-007）
  if (relPosix === 'docs' || relPosix.startsWith('docs/')
    || relPosix === 'agent-team-board' || relPosix.startsWith('agent-team-board/')) return null;
  // 插件根第一层豁免发布文档（REQ-20260918-002 / REQ-20260923-001）与产品文档全集
  // （REQ-20261216-001，f_isExemptRootDocName 判定合一），豁免精确到单文件
  if (relPosix.split('/').length === 1 && f_isExemptRootDocName(relPosix)) return null;
  // BUG-20260927-001：发布文档正文引用的本地图片与文档同为纯资源，无锁写入放行
  if (f_isReferencedRootDocImageRel(relPosix)) return null;
  return absNorm;
}



// ---------- BUG-20260927-001：发布文档引用的本地图片 ----------
// 豁免发布文档正文可引用仓库内本地图片作插图，但既有豁免口径精确到文档单文件，图片既不能
// 随文档提交（pathspec 混入图片整条拒绝）也不能无锁写入。本节把「被引用图片」解析为插件根
// 内相对 posix 路径集合，提交侧（pathspec 逐个判定）与写入侧（无锁改写豁免）共用。仅认相对
// 引用（scheme://、协议相对 //、绝对路径、锚点一律不算），解析须落在插件根内、扩展名在图片
// 白名单内，且不入受保护源码目录与看板目录 agent-team-board/——源码 / 应用数据不能借
// 「文档引用」进入图片通道。

const IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|webp|svg|avif|ico|bmp|apng)$/i;

// 提取文档正文里的本地引用候选：Markdown 图片 ![alt](src "title")（src 可 <尖括号> 包裹）
// 与 HTML <img src=…>。
function f_localImageRefsOf(text) {
  const refs = [];
  const srcOf = (raw) => {
    const s = String(raw || '').trim();
    return s.startsWith('<') && s.endsWith('>') ? s.slice(1, -1) : s;
  };
  for (const m of String(text || '').matchAll(/!\[[^\]]*\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g)) {
    refs.push(srcOf(m[1]));
  }
  for (const m of String(text || '').matchAll(/<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    refs.push(m[1] || m[2] || m[3]);
  }
  return refs.filter(Boolean);
}

// 引用 → 插件根内相对 posix 路径；不是本地图片引用（带 scheme、//、/、# 开头、逃逸插件根、
// 非图片扩展名、落点在受保护源码目录 / 看板目录）返回 null。
// REQ-20261216-001：解析基准可换为独立工作区根（工作区产品文档引用图片同口径），缺省插件根。
function f_localImageRefRel(rawRef, root = PLUGIN_ROOT) {
  let ref = String(rawRef || '').trim();
  if (!ref) return null;
  try { ref = decodeURIComponent(ref); } catch { ref = String(rawRef || '').trim(); } // 含非法 % 序列：保持未解码原文继续判定
  if (/^[a-z][a-z0-9+.-]*:/i.test(ref)) return null; // https: / data: / mailto: 等带 scheme
  if (ref.startsWith('//') || ref.startsWith('/') || ref.startsWith('#')) return null;
  const relPosix = path.relative(root, path.resolve(root, ref)).split(path.sep).join('/');
  if (!relPosix || relPosix === '..' || relPosix.startsWith('../')) return null; // 逃逸基准根
  if (!IMAGE_EXT_RE.test(relPosix)) return null; // 仅图片扩展名
  const top = relPosix.split('/')[0];
  if (PROTECTED_DIRS.includes(top) || top === 'agent-team-board') return null; // 源码 / 看板数据不入集合
  return relPosix;
}

let referencedImagesCache = null;
function f_referencedImageRelSet() {
  if (referencedImagesCache) return referencedImagesCache;
  const rels = new Set();
  // REQ-20261216-001：扫描名单跟随产品文档全集——静态豁免名单（标准键 + customDocs）之外，
  // 把插件根第一层形态命中的产品文档（DESIGN / LICENSE / 各语言变体，变体不做静态枚举、
  // 按实际存在的文件扫描）一并纳入，文档引用图片通道随名单扩容自动生效。
  const names = new Set(f_exemptRootDocNames());
  let rootEntries = [];
  try {
    rootEntries = fs.readdirSync(PLUGIN_ROOT, { withFileTypes: true });
  } catch { rootEntries = []; } // 根目录不可读：按既有静态名单扫描（显式预期失败流程）
  for (const entry of rootEntries) {
    if (entry.isFile() && PRODUCT_ROOT_DOC_RE.test(entry.name)) names.add(entry.name);
  }
  for (const name of names) {
    let text = '';
    try {
      if (!fs.statSync(path.join(PLUGIN_ROOT, name)).isFile()) continue;
      text = fs.readFileSync(path.join(PLUGIN_ROOT, name), 'utf8');
    } catch { continue; } // 单个文档缺失 / 损坏不影响其余
    for (const raw of f_localImageRefsOf(text)) {
      const rel = f_localImageRefRel(raw);
      if (rel) rels.add(rel);
    }
  }
  referencedImagesCache = rels;
  return rels;
}

function f_isReferencedRootDocImageRel(relPosix) {
  return f_referencedImageRelSet().has(String(relPosix || ''));
}

// 写入侧（realpathAncestralHitsPluginRoot）与提交侧 pathspec 判定共用：路径归一
// （含目标不存在时的祖先回溯）后是否被引用图片集合成员。
function f_isReferencedRootDocImage(absPath) {
  const relPosix = f_pluginRootRelPosixOf(absPath);
  return relPosix !== null && f_isReferencedRootDocImageRel(relPosix);
}

// REQ-20260918-002 / REQ-20260923-001：判定路径归一后是否恰好是插件根第一层的豁免发布
// 文档——提交豁免的范围口径，精确到单文件。
function f_isPluginRootExemptDoc(absPath) {
  const relPosix = f_pluginRootRelPosixOf(absPath);
  return relPosix !== null && relPosix.split('/').length === 1 && f_isExemptRootDocName(relPosix);
}

// 从 cwd 向上找看板板根（REQ-20260916-007 新布局），检查 runtime/.locks/ 下是否有未过期认领锁
function f_hasValidClaimLock(cwd) {
  let dir = path.resolve(cwd || process.cwd());
  for (;;) {
    const locks = path.join(dir, 'agent-team-board', 'runtime', '.locks');
    if (fs.existsSync(locks)) {
      let lockFiles = [];
      try {
        lockFiles = fs.readdirSync(locks);
      } catch { lockFiles = []; } // 锁目录不可读：按空清单处理，走下方「无有效锁」回落
      for (const f of lockFiles) {
        if (!f.endsWith('.lock')) continue;
        try {
          const st = fs.statSync(path.join(locks, f));
          if (Date.now() - st.mtimeMs < CLAIM_LOCK_STALE_MS) return true;
        } catch { continue; } // 单个锁文件 stat 失败：跳过该锁，继续检查其余
      }
      return false; // 找到看板但无有效锁
    }
    const parent = path.dirname(dir);
    if (parent === dir) return false;
    dir = parent;
  }
}

// ---------- REQ-20261129-003：带独立工作区的在途条目存在时，主仓源码不可写（SPEC-02） ----------
// 痛点：往主仓写源码只要求「看板里有任意一把未过期认领锁」，批量运行期间锁总是存在，主仓源码
// 实际不设防，草稿因此被误写进主仓。新规则：只要有至少一个「带独立工作区的在途条目」——工作区
// 记录（runtime/workspaces/<编号>.json）状态为 active 且该条目认领锁未过期——往主仓写受保护源码
// 一律拒绝，并逐个列出触发拦截的条目与工作区绝对路径，提示应写到工作区里。该判定不看主仓当前
// 分支（用户确认口径），也不因其他条目的锁而放行；工作区内写入、看板数据目录、根第一层豁免
// 发布文档的规则不变。记录或锁读取失败时跳过该条目（不因读取失败新增拦截）。

// 返回 [{ itemId, path }]：写目标所在看板里全部「带独立工作区的在途条目」。无法定位看板时返回空。
function f_inFlightWorktreeItems() {
  const items = [];
  let names = [];
  try {
    names = fs.readdirSync(path.join(PLUGIN_ROOT, 'agent-team-board', 'runtime', 'workspaces'));
  } catch { return items; } // 无工作区记录目录或不可读：没有在途工作区条目
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    let record;
    try {
      record = JSON.parse(fs.readFileSync(path.join(PLUGIN_ROOT, 'agent-team-board', 'runtime', 'workspaces', name), 'utf8'));
    } catch { continue; } // 单条记录损坏：跳过，继续检查其余
    if (!record || record.state !== 'active' || typeof record.itemId !== 'string' || typeof record.path !== 'string') continue;
    try {
      const st = fs.statSync(path.join(PLUGIN_ROOT, 'agent-team-board', 'runtime', '.locks', `${record.itemId}.lock`));
      if (Date.now() - st.mtimeMs >= CLAIM_LOCK_STALE_MS) continue;
    } catch { continue; } // 无锁或 stat 失败：不算在途
    items.push({ itemId: record.itemId, path: record.path });
  }
  return items.sort((a, b) => a.itemId.localeCompare(b.itemId));
}

// 私有：写目标命中主仓受保护源码时，若存在带独立工作区的在途条目则拒绝。
function f_denyIfMainRepoShadowedByWorktrees(absNorm) {
  const items = f_inFlightWorktreeItems();
  if (items.length === 0) return;
  const listing = items.map((it) => `  · ${it.itemId} → ${it.path}`).join('\n');
  f_deny(
    `主仓源码不可写（${absNorm}）：当前有带独立工作区的在途条目，本单改动应写进它的工作区，而不是主仓。\n` +
    `触发拦截的在途条目（条目 → 工作区绝对路径）：\n${listing}\n` +
    '请改写到上面对应的工作区路径下（文件操作用工作区下的绝对路径，命令显式指定工作目录）。'
  );
}

// ---------- REQ-20261008-001：非 dev/main 分支的插件源码写入豁免 ----------
// 写目标所属的实际插件 Git 工作区（按归一落点最近上溯 .git，worktree 的 .git 文件重定向
// 到其私有 gitdir）在明确的本地符号分支且不叫 dev/main 时，豁免该写目标的认领锁要求。
// dev/main 为精确分支名（codex/dev-tool、main-refactor、develop 均按其他分支豁免）；
// 非 Git、detached HEAD、HEAD 损坏 / 缺失 / 不可读一律不豁免（fail-closed）。
// 分支查询用纯 fs 读取（.git / .git 文件 / HEAD），无子进程查询面；每次工具调用都是
// 新守卫进程，结果只在进程内按工作区根去重，绝不跨工具调用复用旧分支。

const PLUGIN_PROTECTED_BRANCHES = new Set(['dev', 'main']);

// Git refname 禁用形态（git check-ref-format 子集，取保守判定：不合法 → 不豁免）
function f_isValidGitBranchName(name) {
  return typeof name === 'string' && name.length > 0
    && !name.startsWith('-') && !name.startsWith('/') && !name.endsWith('/')
    && !name.endsWith('.lock') && name !== '@'
    && !name.includes('..') && !name.includes('//') && !name.includes('@{')
    && !/[\s~^:?*[\]\\]/.test(name);
}

// 按工作区根（.git 所在目录）缓存本进程内的分支判定；null 表示该工作区不可豁免。
const branchByWsRoot = new Map();
function f_gitBranchOfPluginWorkspace(absNormTarget) {
  try {
    let dir = path.resolve(absNormTarget);
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) dir = path.dirname(dir);
    for (;;) {
      const dotGit = path.join(dir, '.git');
      if (fs.existsSync(dotGit)) {
        if (branchByWsRoot.has(dir)) return branchByWsRoot.get(dir);
        let branch = null;
        try {
          const st = fs.statSync(dotGit);
          let headPath;
          if (st.isDirectory()) headPath = path.join(dotGit, 'HEAD');
          else {
            // 独立 worktree：.git 是「gitdir: <路径>」文件（相对路径按其所在目录归一）
            const m = /^gitdir:\s*(\S.*)$/.exec(fs.readFileSync(dotGit, 'utf8').trim());
            if (!m) throw new Error('bad .git file');
            headPath = path.join(path.resolve(dir, m[1].trim()), 'HEAD');
          }
          const head = fs.readFileSync(headPath, 'utf8').trim();
          const rm = /^ref:\s*refs\/heads\/(\S.*)$/.exec(head);
          const name = rm ? rm[1].trim() : '';
          branch = f_isValidGitBranchName(name) ? name : null; // detached HEAD / 异常内容 → null
        } catch {
          branch = null; // HEAD 缺失 / 不可读 / 损坏：保守不豁免
        }
        branchByWsRoot.set(dir, branch);
        return branch;
      }
      const parent = path.dirname(dir);
      if (parent === dir) return null; // 非 Git：不豁免
      dir = parent;
    }
  } catch {
    return null; // 判定失败：不豁免
  }
}

// 该写目标是否因「目标工作区在非 dev/main 明确分支」而豁免认领锁要求。
function f_pluginSourceBranchExempt(absNormTarget) {
  const branch = f_gitBranchOfPluginWorkspace(absNormTarget);
  return branch !== null && !PLUGIN_PROTECTED_BRANCHES.has(branch);
}

// ---------- REQ-20261125-005：独立工作区（git worktree）里的源码写入保护（SPEC-08） ----------
// 写目标落在 Agent Team Board 源码仓库的 linked worktree 里时，按受保护源码处理，但放行条件只认
// 「该工作区所属条目」的认领锁（<看板目录>/runtime/.locks/<条目编号>.lock 未过期）：
//   · 工作区的分支叫什么都不豁免——现有「非 dev/main 分支免锁」例外不适用工作区写入；
//   · 只有其他条目的认领锁不算数（不看宿主 cwd 的任意锁）；
//   · 目录名不是条目编号、.git 指针损坏等无法归属的形态按受保护处理（保守拦截）；
//   · 保护范围与插件根一致（scripts/commands/skills/hooks/清单等；看板数据目录与根第一层
//     豁免发布文档同口径放行）；看板目录自身的守卫规则不变。
// 识别是纯 fs 判定（与分支豁免同一做法）：路径向上找到 .git「指针文件」（gitdir: <路径>）
// 且指向源码仓库的 .git/worktrees/ 之下，即为受保护的 linked worktree；工作区根 = 指针文件
// 所在目录，条目编号 = 该目录名。只读文件系统、不起子进程、每次工具调用独立判定。

const WORKTREE_ITEM_ID_RE = /^(REQ|BUG)-\d{8}-\d{3,}$/;

// BUG-20261217-023：目录路径等值比较（先按 resolve 归一，再以 realpath 兜底软链形态）。
function f_sameDirOf(a, b) {
  try {
    if (path.resolve(a) === path.resolve(b)) return true;
    return fs.realpathSync(a) === fs.realpathSync(b);
  } catch { return false; }
}

// BUG-20261217-023（SPEC-03）：疑似密钥文件按文件名（basename）强制排除——命中 .env* 前缀、
// *.pem / *.key 后缀或含 credential 子串即排除，不做目录逐级匹配；排除优先于扩展名白名单
//（提交不放行、收口不进 doc 组）。
function f_isSecretBaseName(name) {
  const base = String(name || '');
  return /^\.env/i.test(base) || /\.(?:pem|key)$/i.test(base) || /credential/i.test(base);
}

// BUG-20261217-023（SPEC-02）：文档与配置按位置判定——仓库内任意位置的 .md 与常见配置文件
//（扩展名 .json、.yaml/.yml、.toml、.ini/.cfg/.conf、.xml/.plist、.properties、.editorconfig），
// 唯一排除 agent-team-board/ 目录全部内容（条目数据与应用数据，另有规则）；疑似密钥文件
//（f_isSecretBaseName）即使扩展名在白名单内也排除。
const CONFIG_EXT_RE = /\.(?:json|ya?ml|toml|ini|cfg|conf|xml|plist|properties)$/i;

function f_isPositionDocConfigRel(relPosix) {
  const rel = String(relPosix || '');
  if (!rel || rel === 'agent-team-board' || rel.startsWith('agent-team-board/')
    || rel === 'docs/agent-team-board' || rel.startsWith('docs/agent-team-board/')) return false;
  const base = rel.split('/').at(-1);
  if (f_isSecretBaseName(base)) return false;
  if (rel.toLowerCase().endsWith('.md')) return true;
  if (base === '.editorconfig') return true;
  return CONFIG_EXT_RE.test(base);
}

// 返回 { wtRoot, boardRoot, itemId } | null。无法归属的工作区按受保护处理。
function f_worktreeHitOf(absPath) {
  try {
    let dir = path.resolve(absPath);
    if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) dir = path.dirname(dir);
    for (;;) {
      const dotGit = path.join(dir, '.git');
      if (fs.existsSync(dotGit)) {
        let st;
        try { st = fs.statSync(dotGit); } catch { return null; }
        if (st.isDirectory()) return null; // 主工作树：走插件根既有逻辑
        // linked worktree：.git 是「gitdir: <路径>」文件
        let adminDir = null;
        try {
          const m = /^gitdir:\s*(\S.*)$/.exec(fs.readFileSync(dotGit, 'utf8').trim());
          if (!m) return { wtRoot: dir, boardRoot: null, itemId: null }; // 指针损坏：按本仓库工作区保守拦
          adminDir = path.resolve(dir, m[1].trim());
        } catch {
          return { wtRoot: dir, boardRoot: null, itemId: null };
        }
        // 插件可能安装在缓存。按目标的 Git 管理目录定位源码仓库，再读该仓库的认领锁。
        const realAdmin = fs.realpathSync(adminDir);
        const worktreesRoot = path.dirname(realAdmin);
        const gitRoot = path.dirname(worktreesRoot);
        if (path.basename(worktreesRoot) !== 'worktrees' || path.basename(gitRoot) !== '.git') return null;
        const boardRoot = path.dirname(gitRoot);
        const base = path.basename(dir);
        const itemId = WORKTREE_ITEM_ID_RE.test(base) ? base : null;
        // selfRepo = atb 自身仓库（板根即插件根，或清单名为 agent-team-board 的检出）：
        // 工作区源码写入保护照旧生效；业务项目工作区写入不随本单收紧（见 f_denyIfWorktreeLocked）。
        let selfRepo = boardRoot === PLUGIN_ROOT;
        if (boardRoot !== PLUGIN_ROOT) {
          // BUG-20261217-023（SPEC-01）：业务项目的仓库识别改用看板凭据——项目根下存在
          // agent-team-board/data 或 agent-team-board/runtime，且工作区登记（runtime/workspaces/
          // <条目编号>.json）记录了该工作区路径与本条目编号，工作区逻辑即生效；不再要求
          // package.json 的 name 等于 agent-team-board。名为 agent-team-board 的检出（atb 本仓
          // 或其克隆）照旧按自身仓库处理，行为不变。
          try {
            selfRepo = JSON.parse(fs.readFileSync(path.join(boardRoot, 'package.json'), 'utf8'))?.name === 'agent-team-board';
          } catch { selfRepo = false; }
          if (!selfRepo) {
            const boardDir = path.join(boardRoot, 'agent-team-board');
            const hasBoardData = fs.existsSync(path.join(boardDir, 'data')) || fs.existsSync(path.join(boardDir, 'runtime'));
            if (!hasBoardData) return null;
            if (!itemId) return null; // 目录名不是条目编号：登记无从核对，按不识别处理（无通道，保守）
            let registered = false;
            try {
              const rec = JSON.parse(fs.readFileSync(path.join(boardDir, 'runtime', 'workspaces', `${itemId}.json`), 'utf8'));
              registered = Boolean(rec) && rec.itemId === itemId && typeof rec.path === 'string' && f_sameDirOf(rec.path, dir);
            } catch { registered = false; } // 无登记 / 记录损坏 / 路径对不上：不识别（fail-open 于「非登记工作区」形态）
            if (!registered) return null;
          }
        }
        return { wtRoot: dir, boardRoot, itemId, selfRepo };
      }
      const parent = path.dirname(dir);
      if (parent === dir) return null;
      dir = parent;
    }
  } catch {
    return null; // 判定失败：不拦截（与分支豁免的保守口径一致——fail-open 于「非本仓库」形态）
  }
}

// 工作区内是否命中受保护源码范围（相对工作区根的口径与插件根一致）。
function f_worktreeSourceHit(hit, absPath) {
  let rel;
  try {
    rel = path.relative(hit.wtRoot, path.resolve(absPath)).split(path.sep).join('/');
  } catch { return false; }
  if (!rel || rel === '..' || rel.startsWith('../')) return false;
  if (rel === 'agent-team-board' || rel.startsWith('agent-team-board/')) return false; // 看板数据（工作区内为条目目录镜像）
  if (rel === 'docs' || rel.startsWith('docs/')) return false;
  const segs = rel.split('/');
  if (segs.length === 1 && f_isExemptRootDocName(segs[0])) return false; // 根第一层豁免发布文档与产品文档全集（REQ-20261216-001）
  if (f_isReferencedRootDocImageRel(rel)) return false;
  return true;
}

// 工作区写入放行条件：该条目自己的认领锁未过期（24h，与认领锁生命周期同口径）。
// BUG-20261217-023：仓库识别改用看板凭据后，本函数只继续管辖插件根所在仓库（atb 本仓）的
// 工作区写入——业务项目工作区源码写入按人工确认口径维持现状（守卫 fail-open，不随本单收紧，
// 见 design.md 人工确认记录 2）；业务项目的文档与配置提交走专门的提交通道判定。
function f_denyIfWorktreeLocked(absPath) {
  const hit = f_worktreeHitOf(absPath);
  if (!hit || !hit.selfRepo) return;
  if (!f_worktreeSourceHit(hit, absPath)) return;
  if (!hit.itemId) {
    f_deny(
      `工作区目录无法归属到条目（${hit.wtRoot} 的目录名不是条目编号，或 .git 指针已损坏），按受保护源码处理。` +
      '请人工核对该目录归属后再操作。'
    );
  }
  const lockFile = path.join(hit.boardRoot, 'agent-team-board', 'runtime', '.locks', `${hit.itemId}.lock`);
  let fresh = false;
  try {
    fresh = Date.now() - fs.statSync(lockFile).mtimeMs < CLAIM_LOCK_STALE_MS;
  } catch { fresh = false; }
  if (!fresh) {
    f_deny(
      `工作区里的源码受看板流程保护（${absPath}）：写入 <${hit.itemId}> 的独立工作区须持有该条目的未过期认领锁` +
      `（${lockFile}）。请先 atb claim ${hit.itemId} 认领（或由持有会话继续实施）再改工作区里的源码；` +
      '工作区分支名不带来豁免，其他条目的认领锁不算数。'
    );
  }
}

// token → 绝对路径（~ 展开；相对路径按给定基准目录归一）。供工作区写目标判定复用。
// BUG-20261126-006：相对路径的基准不再是固定会话目录，由调用方按「命令实际执行目录」给入
// ——宿主工作目录或命令内 cd 切换后的目录（见 bash 模式 baseDirCwd 两步定基准）。baseDir
// 为 null（切换落点静态不可知）时相对路径无法归一，返回 null，调用方按保守口径回退。
function f_tokenAbsOf(token, baseDir = hook.cwd || process.cwd()) {
  const t = String(token || '').replace(/^(>{1,2})+/, '').replace(/[,:;]+$/, '');
  if (!t || t.startsWith('-') || t.startsWith('$') || t.includes('://')) return null;
  const expanded = t.startsWith('~') ? path.join(os.homedir(), t.slice(1)) : t;
  if (!expanded.includes('/')) return null;
  if (baseDir == null && !path.isAbsolute(expanded)) return null;
  return path.resolve(baseDir == null ? process.cwd() : baseDir, expanded);
}

function f_denyIfSourceLocked(absNorm) {
  // BUG-20260908-001：不再要求目标已存在——新建文件经祖先回溯同样判定（与 Bash 侧同口径）。
  const hit = f_pluginSourceHitAbsOf(absNorm);
  // REQ-20261129-003：有带独立工作区的在途条目时，主仓受保护源码一律不可写（先于锁与分支豁免判定）
  if (hit !== null) f_denyIfMainRepoShadowedByWorktrees(hit);
  // REQ-20261008-001：写目标工作区在非 dev/main 明确分支时豁免锁要求（fail-closed 不变）。
  if (hit !== null && !f_hasValidClaimLock(hook.cwd) && !f_pluginSourceBranchExempt(hit)) {
    f_deny(`插件源码受保护（${absNorm}）。${CODE_GUARD_HINT}`);
  }
}

// ---------- 模式一：Write / Edit ----------

// Codex 宿主的文件编辑经 apply_patch 工具下发：目标路径在 patch 文本头部行，
// tool_input 没有 file_path 字段（BUG-20260906-014）——无此解析时 file 模式会静默放行。
// 补丁文本的载体按宿主不同：Codex 是 command，ZCode 是 patch_text（REQ-20261130-002）。
function f_patchTargetPaths(command) {
  const paths = [];
  const text = String(command || '');
  if (!text.includes('*** ')) return paths;
  for (const m of text.matchAll(/\*\*\*\s+(?:Update|Add|Delete|Move)\s+(?:File|to):\s*(.+)/g)) {
    const p = m[1].trim();
    if (p) paths.push(p);
  }
  return paths;
}

if (mode === 'file') {
  const targets = [String(toolInput.file_path || toolInput.path || ''), ...f_patchTargetPaths(toolInput.command), ...f_patchTargetPaths(toolInput.patch),
    ...f_patchTargetPaths(toolInput.patch_text), ...f_patchTargetPaths(typeof toolInput === 'string' ? toolInput : '')];
  for (const fp of targets) {
    if (!fp) continue;
    const norm = path.resolve(hook.cwd || process.cwd(), fp);
    // REQ-20260916-007：条目实时状态迁 runtime/status/<ID>.json（机器状态文件，禁止直写）
    const isRuntimeStatus = /(^|\/)agent-team-board\/runtime\/status\/[^/]+\.json$/.test(norm);
    if (isRuntimeStatus) {
      f_deny(
        `runtime/status 下的条目状态文件由 atb 维护，禁止直写修改（${norm}）。` +
        '状态变更只能通过 node <插件>/scripts/atb.mjs 的子命令完成。' + HUMAN_STATE_HINT
      );
    }
    f_denyIfSourceLocked(norm);
    // REQ-20261125-005：工作区里的源码写入（Write / Edit / apply_patch 与 Bash 同一口径）
    f_denyIfWorktreeLocked(norm);
  }
  process.exit(0);
}

// ---------- 模式二：Bash ----------

// 轻量切分 shell 命令：只处理守卫关心的分隔符，并避免拆开引号内的 sed 脚本。
function f_splitShellSegments(command) {
  const segments = [];
  let current = '';
  let quote = '';
  let escaped = false;

  for (let i = 0; i < command.length; i++) {
    const char = command[i];
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }
    if (char === '\\') {
      current += char;
      escaped = true;
      continue;
    }
    if (quote) {
      current += char;
      if (char === quote) quote = '';
      continue;
    }
    if (char === '"' || char === "'") {
      current += char;
      quote = char;
      continue;
    }
    // &> 是输出重定向，不是后台命令分隔符。
    if (char === '&' && command[i + 1] === '>') {
      current += char;
      continue;
    }
    // BUG-20261207-002：>&数字 是文件描述符复制（2>&1 / 1>&2），同样不是分隔符——
    // 按 & 切段会把命令拆出「悬空 2>」段，被当成写文件重定向后按主仓保守拦截。
    if (char === '&' && /\d/.test(command[i + 1] || '') && current.endsWith('>')) {
      current += char;
      continue;
    }
    if (char === '\n' || char === ';' || char === '&' || char === '|') {
      if (current.trim()) segments.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (current.trim()) segments.push(current);
  return segments;
}

// 保留引号内文字为单个 token；只有未加引号的 > / >> 才作为重定向操作符。
function f_shellTokens(segment) {
  const tokens = [];
  let current = '';
  let quote = '';
  let escaped = false;

  const pushCurrent = () => {
    if (!current) return;
    tokens.push(current);
    current = '';
  };

  for (let i = 0; i < segment.length; i++) {
    const char = segment[i];
    if (escaped) {
      current += char;
      escaped = false;
      continue;
    }
    if (char === '\\') {
      escaped = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = '';
      else current += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    if (/\s/.test(char)) {
      pushCurrent();
      continue;
    }
    if (char === '>') {
      pushCurrent();
      const operator = segment[i + 1] === '>' ? '>>' : '>';
      if (operator === '>>') i++;
      tokens.push(operator);
      continue;
    }
    current += char;
  }
  pushCurrent();
  return tokens;
}

function f_commandName(token) {
  return path.basename(token || '').toLowerCase();
}

// 引号内拼接归一（BUG-20260907-006）：shell 中成对引号是「词内连接」，st""atus / ac""cepted
// 实际就是 status / accepted。删除成对引号（而非替换为空格）后再切 token / 做子串匹配，
// 防止引号拆词绕过守卫关键词；反斜杠转义保守保留原字符（\" 不会参与拼接，宁可漏并不可误并）。
// 未闭合引号：已进入引号的后续内容按无引号字符保留（与 shell 报语法错误不执行相比偏保守拦截）。
function f_stripPairedQuotes(str) {
  let out = '';
  let quote = '';
  let escaped = false;
  for (const char of str) {
    if (escaped) {
      out += char;
      escaped = false;
      continue;
    }
    if (char === '\\') {
      out += char;
      escaped = true;
      continue;
    }
    if (quote) {
      if (char === quote) quote = '';
      else out += char;
      continue;
    }
    if (char === '"' || char === "'") {
      quote = char;
      continue;
    }
    out += char;
  }
  return out;
}

function f_sedScripts(tokens, sedIndex) {
  const scripts = [];
  for (let i = sedIndex + 1; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === '--') {
      if (tokens[i + 1]) scripts.push(tokens[i + 1]);
      break;
    }
    if (token === '-e' || token === '--expression') {
      if (tokens[i + 1]) scripts.push(tokens[++i]);
      continue;
    }
    if (token.startsWith('--expression=')) {
      scripts.push(token.slice('--expression='.length));
      continue;
    }
    const shortExpression = token.match(/^-[^-]*e(.*)$/);
    if (shortExpression) {
      if (shortExpression[1]) scripts.push(shortExpression[1]);
      else if (tokens[i + 1]) scripts.push(tokens[++i]);
      continue;
    }
    if (token === '-f' || token === '--file') {
      i++;
      continue;
    }
    if (token.startsWith('--file=') || token.startsWith('-')) continue;
    scripts.push(token);
    break;
  }
  return scripts;
}

const SED_ADDRESS = String.raw`(?:\d+|\$|\/(?:\\.|[^/])*\/)`;
const SED_DANGEROUS_COMMAND = new RegExp(
  String.raw`(?:^|[;\n{}])\s*(?:(?:${SED_ADDRESS})(?:\s*,\s*(?:${SED_ADDRESS}))?\s*)?!?\s*[wWre](?=\s|$)`
);

function f_hasSedRewriteIntent(tokens) {
  for (let sedIndex = 0; sedIndex < tokens.length; sedIndex++) {
    if (f_commandName(tokens[sedIndex]) !== 'sed') continue;
    const args = tokens.slice(sedIndex + 1);
    const hasInPlaceOption = args.some((token) =>
      /^--in-place(?:=.*)?$/.test(token) || /^-[^-]*i/.test(token)
    );
    if (hasInPlaceOption) return true;
    if (f_sedScripts(tokens, sedIndex).some((script) => SED_DANGEROUS_COMMAND.test(script))) return true;
  }
  return false;
}

function f_hasNonDiscardingRedirection(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] !== '>' && tokens[i] !== '>>') continue;
    const target = tokens[i + 1];
    if (target === '/dev/null') continue; // 丢弃输出，不落盘
    // BUG-20261207-002：重定向到文件描述符（2>&1 / 1>&2 / >&2，操作数是 &数字 不是文件路径）
    // 只复制流不写任何文件，不计为写文件意图；`2> <文件路径>` 仍是真实写文件，照旧拦。
    if (/^&\d+$/.test(target || '')) continue;
    return true;
  }
  return false;
}

// BUG-20260907-007：脚本解释器内联代码（node -e/--eval/-p、ruby/perl/osascript -e、
// python -c、php -r 等）可在命令文本里不出现任何写动词的情况下改写文件。选项扫描到首个
// 非选项操作数（脚本路径）即止：`node atb.mjs …` 之类「解释器 + 脚本文件」的正常调用不参与判定。
// BUG-20261207-002：内联执行是否构成「写文件」还要看代码文本——纯读取（readFileSync、
// 哈希计算、console.log 等）不落盘，不再计为改写意图；出现写文件/进程执行类调用则写目标
// 无法静态确定，保持保守拦截（宁可多拦，不可漏拦）。
const INTERPRETER_EVAL_SHORTS = {
  node: 'ep', nodejs: 'ep', deno: 'e', bun: 'e',
  ruby: 'e', perl: 'e', php: 'r', python: 'c', python3: 'c', osascript: 'e',
};

// 扫描解释器内联执行：返回 { hit, code }——hit 为是否识别到内联执行意图（与旧判定同口径），
// code 为拼出的内联代码文本（flag 的附带值与首个非选项操作数；提不出时为 null）。
function f_scanInterpreterEval(tokens) {
  const parts = [];
  let hit = false;
  for (let i = 0; i < tokens.length; i++) {
    const shorts = INTERPRETER_EVAL_SHORTS[f_commandName(tokens[i])];
    if (!shorts) continue;
    const shortFlag = new RegExp(`^-[^-]*[${shorts}]`);
    for (let j = i + 1; j < tokens.length; j++) {
      const token = tokens[j];
      if (token === '--') break;
      if (token.startsWith('--')) {
        const withValue = token.match(/^--(eval|print|run)=(.*)$/);
        if (withValue) {
          hit = true;
          parts.push(withValue[2]);
        } else if (/^--(eval|print|run)$/.test(token) && tokens[j + 1] && !tokens[j + 1].startsWith('-')) {
          hit = true;
          parts.push(tokens[++j]);
        }
        continue;
      }
      if (token.length > 1 && token.startsWith('-')) {
        if (shortFlag.test(token)) {
          hit = true;
          const attached = token.match(new RegExp(`^-[^-]*[${shorts}](.*)$`));
          if (attached && attached[1]) parts.push(attached[1]);
          else if (tokens[j + 1] && !tokens[j + 1].startsWith('-')) parts.push(tokens[++j]);
        }
        continue;
      }
      if (!hit) break; // 首个非选项 token：脚本操作数，解释器选项区结束
      parts.push(token); // 已识别内联执行时，其后首个非选项 token 即内联代码本体
    }
  }
  return { hit, code: parts.length ? parts.join('\n') : null };
}

function f_hasInterpreterEvalIntent(tokens) {
  return f_scanInterpreterEval(tokens).hit;
}

// 内联代码的「落盘效果」特征（BUG-20261207-002）：fs 写/删/改/建类调用与进程执行调用
// （进程可携带任意写命令，一并保守拦）。按「词边界 + 调用括号」匹配，字符串里的形近词
// （如 grep "writeFileSync"）不带调用括号，不误伤只读检索；stdout/stderr 的 write 是
// 终端输出不是落盘，排除；正则的 .exec( 方法调用与进程 exec 区分（execSync 等无歧义不排）。
const EVAL_WRITE_CALL_RE = new RegExp([
  String.raw`\b(?:writeFileSync|writeFile|appendFileSync|appendFile|rmSync|rm|rmdirSync|rmdir|unlinkSync|unlink|remove|rmtree|renameSync|rename|copyFileSync|copyFile|cpSync|cp|mkdirSync|mkdir|mkdtempSync|mkdtemp|truncateSync|truncate|ftruncateSync|chmodSync|chmod|chownSync|chown|utimesSync|utimes|symlinkSync|symlink|linkSync|link|writeSync|createWriteStream)\s*\(`,
  String.raw`(?<!\.)\bexec\s*\(|\b(?:execSync|execFile|execFileSync|spawn|spawnSync|fork|system|popen)\s*\(`,
  String.raw`(?<!stdout\.)(?<!stderr\.)\bwrite\s*\(`,
  String.raw`\b(?:child_process|subprocess)\b`,
].join('|'));

// BUG-20261207-002：内联执行是否构成「写文件」改写意图——识别到内联执行后看代码文本：
// 含写文件/进程执行类调用 → 保守拦（写目标无法静态确定）；纯读取 → 不算写意图（EXPECT-02）；
// 识别到意图但提不出代码文本的残缺形态 → 保守拦。
function f_hasEvalWriteIntent(tokens) {
  const scan = f_scanInterpreterEval(tokens);
  if (!scan.hit) return false;
  if (scan.code === null) return true;
  return EVAL_WRITE_CALL_RE.test(scan.code);
}

// BUG-20260907-007：find 的写动作谓词——-delete 删除、-fprint/-fprint0/-fprintf/-fls
// 写文件——直接产生落盘效果，计为改写意图；只读谓词（-name/-print 等）不受影响。
function f_hasFindWriteAction(tokens) {
  const findIndex = tokens.findIndex((token) => f_commandName(token) === 'find');
  return (
    findIndex !== -1 &&
    tokens.slice(findIndex + 1).some((token) => /^-(delete|fls|fprintf|fprint0?)(=|$)/.test(token))
  );
}

function f_hasRewriteIntent(segment) {
  const tokens = f_shellTokens(segment);
  if (f_hasNonDiscardingRedirection(tokens) || f_hasSedRewriteIntent(tokens)) return true;
  if (tokens.some((token) => ['tee', 'cp', 'mv', 'rm', 'chmod'].includes(f_commandName(token)))) return true;
  if (f_hasEvalWriteIntent(tokens)) return true; // BUG-20261207-002：只读内联不计写意图，含写调用仍保守拦（含既有 python -c 判例）
  if (f_hasFindWriteAction(tokens)) return true;

  const perlIndex = tokens.findIndex((token) => f_commandName(token) === 'perl');
  return perlIndex !== -1 && /^-pi/.test(tokens[perlIndex + 1] || '');
}

// 「插件源码目标」特征：插件根路径，或带插件名的源码子目录（避免误拦其他项目的同名相对路径）
// BUG-20260907-008：前两种是纯文本形态匹配，命令经符号链接别名路径（生产形态
// ~/.zcode/cli/plugins/cache/… 软链指向源码仓库）改写时两者都不命中——命令文本中的
// 路径 token 须再做符号链接归一化：token 解析为绝对路径后 realpath；目标尚不存在
// （写新文件）时向上取最近存在的祖先做 realpath，落在插件根内（docs/ 豁免同上）即命中。
// 选项 / 环境变量 / URL 形态 token 跳过，避免把非路径操作数误判为源码目标。
// REQ-20261008-001：token 命中插件源码时返回归一绝对落点（供分支豁免按实际工作区判定），
// 未命中返回 null——与 tokenRealpathHitsPluginRoot 同一归一与豁免口径。
function f_tokenPluginSourceHitAbs(token) {
  const t = token.replace(/^(>{1,2})+/, '').replace(/[,:;]+$/, ''); // 吸附的重定向操作符与尾标点
  if (!t || t.startsWith('-') || t.startsWith('$') || t.includes('://')) return null;
  const expanded = t.startsWith('~') ? path.join(os.homedir(), t.slice(1)) : t;
  if (!expanded.includes('/')) return null; // 非路径形态（裸命令名等）
  // 含目标不存在（写新文件）时的最近存在祖先回溯（BUG-20260908-001 抽取为公共实现）
  return f_pluginSourceHitAbsOf(path.resolve(hook.cwd || process.cwd(), expanded));
}

function f_tokenRealpathHitsPluginRoot(token) {
  return f_tokenPluginSourceHitAbs(token) !== null;
}

function f_hitsPluginSource(seg) {
  if (seg.includes(PLUGIN_ROOT)) return true;
  if (/agent-team-board\/(scripts|commands|skills|hooks|\.zcode-plugin|\.codex-plugin|assets)(\/|$)/i.test(seg)) return true;
  return seg.split(/\s+/).some(f_tokenRealpathHitsPluginRoot);
}

// 「条目状态目标」形态（REQ-20260916-007 新布局）：runtime/status/<ID>.json 的 / 前缀
// 路径形态（文档/测试内容中「提及」不算），或 find 按名定位的谓词形态——BUG-20260907-007：
// find 段中文件名与目录路径分离（`find <board> -name <ID>.json -delete`），路径形态匹配不到目标。
function f_hitsBoardStatusTarget(norm) {
  // 路径形态允许通配/后缀变体（glob 如 REQ-20260907-00*.json）；find -name 谓词形态按精确文件名
  return /\/runtime\/status\/(REQ|BUG)-\d{8}-[^\/\s]*\.json/i.test(norm)
    || /(^|\s)-i?name\s+(REQ|BUG)-\d{8}-[^\s]*\.json(\s|$)/i.test(norm);
}

// ---------- BUG-20260907-013：改写意图与插件源码按「写目标」语义关联 ----------
// 旧逻辑：hasRewriteIntent 与 hitsPluginSource 在段内各自独立命中即拦，`node <插件>/
// scripts/server.mjs > /tmp/x.log`（插件路径仅被读取/执行、写目标是插件外文件）被误拦。
// 新口径：提取每个写动作的落盘目标 token，目标解析为插件源码路径才拦；插件路径仅在
// 参数/输入位置出现不计入。写目标无法静态解析（解释器内联代码、sed w 脚本、残缺命令）
// 时回退段级检测保守拦截，不弱于旧保护面。

// sed 的文件操作数（-i 原地改写对象）：与 sedScripts 同一选项扫描骨架，首个脚本
// token 之后的操作数才是文件（-e/--expression/--file 的参数均是脚本，不是写目标）。
function f_sedFileOperands(tokens, sedIndex) {
  for (let i = sedIndex + 1; i < tokens.length; i++) {
    const token = tokens[i];
    if (token === '--') return tokens.slice(i + 1);
    if (token === '-e' || token === '--expression') { i++; continue; }
    if (token.startsWith('--expression=')) continue;
    const shortExpression = token.match(/^-[^-]*e(.*)$/);
    if (shortExpression) { if (!shortExpression[1]) i++; continue; }
    if (token === '-f' || token === '--file') { i++; continue; }
    if (token.startsWith('--file=') || token.startsWith('-')) continue;
    return tokens.slice(i + 1); // 首个脚本 token 之后即文件操作数
  }
  return [];
}

// 提取段内「写动作」的落盘目标 token：
//   > / >>    → 操作符后随操作数（&fd 引用不是文件目标）
//   tee       → 全部非选项操作数（输入写入每个操作数文件）
//   cp        → 末操作数（写目标；-t/--target-directory 的值）。源操作数仅被读取，
//               与 cat <SRC> >/tmp 同口径不计入（BUG-20260907-013 判例演进）
//   mv        → 全部非选项操作数（源被移出插件根同样是改写插件源码）
//   rm / chmod → 全部非选项操作数
//   sed -i    → 首个脚本之后的文件操作数（原地改写对象）
//   perl -pi  → 脚本之后的文件操作数（-e 参数或裸脚本均先跳过）
//   find      → -delete 删除遍历树：起点路径即目标；-fprint/-fprintf/-fprint0/-fls
//               写清单文件：选项值即目标（起点仅被遍历读取）
// 返回空数组 = 写目标不可静态解析，调用方回退段级检测。
function f_rewriteTargetTokens(tokens) {
  const targets = [];
  const isFlag = (t) => t.length > 1 && t.startsWith('-');
  const commandOps = (i_start, { lastOnly = false, withTargetDir = false } = {}) => {
    const ops = [];
    for (let i = i_start; i < tokens.length; i++) {
      const t = tokens[i];
      if (t === '--') { for (let k = i + 1; k < tokens.length; k++) ops.push(tokens[k]); break; }
      if (t === '<') { i++; continue; } // 输入重定向对 < 来源：是读取目标，不是写目标
      if (isFlag(t)) {
        if (withTargetDir && (t === '-t' || t === '--target-directory') && tokens[i + 1]) targets.push(tokens[++i]);
        continue;
      }
      ops.push(t);
    }
    if (lastOnly) return ops.slice(-1);
    return ops;
  };
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i] === '>' || tokens[i] === '>>') {
      const t = tokens[i + 1];
      if (t && !t.startsWith('&')) targets.push(t);
      continue;
    }
    const name = f_commandName(tokens[i]);
    if (name === 'tee') targets.push(...commandOps(i + 1));
    else if (name === 'cp') targets.push(...commandOps(i + 1, { lastOnly: true, withTargetDir: true }));
    else if (name === 'mv' || name === 'rm' || name === 'chmod') targets.push(...commandOps(i + 1));
    else if (name === 'sed') {
      const hasInPlace = tokens
        .slice(i + 1)
        .some((t) => /^--in-place(?:=.*)?$/.test(t) || /^-[^-]*i/.test(t));
      if (hasInPlace) targets.push(...f_sedFileOperands(tokens, i));
    } else if (name === 'perl') {
      if (/^-pi/.test(tokens[i + 1] || '')) {
        let scriptConsumed = false; // -e 的参数或首个裸操作数是脚本，先跳过
        for (let j = i + 2; j < tokens.length; j++) {
          if (tokens[j] === '-e' && tokens[j + 1] !== undefined) { scriptConsumed = true; j++; continue; }
          if (isFlag(tokens[j])) continue;
          if (!scriptConsumed) { scriptConsumed = true; continue; }
          targets.push(tokens[j]);
        }
      }
    } else if (name === 'find') {
      const startPoints = [];
      let j = i + 1;
      for (; j < tokens.length && !tokens[j].startsWith('-'); j++) startPoints.push(tokens[j]);
      for (; j < tokens.length; j++) {
        const m = tokens[j].match(/^-(delete|fls|fprintf|fprint0?)(?:=(.+))?$/);
        if (!m) continue;
        if (m[1] === 'delete') targets.push(...startPoints);
        else targets.push(m[2] !== undefined ? m[2] : tokens[j + 1] || '');
      }
    }
  }
  return targets;
}

// 无锁 Bash 改写插件源码判定：写目标语义关联（BUG-20260907-013）。
// REQ-20261008-001：多个写目标逐一核验——任一目标命中插件源码且其所属工作区不在
// 非 dev/main 明确分支（无豁免）时拦截；全部命中的目标均获分支豁免才放行。
function f_bashRewritesPluginSource(seg, norm) {
  if (!f_hasRewriteIntent(seg) || !f_hitsPluginSource(norm)) return false;
  const targets = f_rewriteTargetTokens(f_shellTokens(seg));
  if (targets.length === 0) return true; // 目标不可静态解析：回退段级检测保守拦截
  return targets.some((t) => {
    const hit = f_tokenPluginSourceHitAbs(t);
    return hit !== null && !f_pluginSourceBranchExempt(hit);
  });
}

// REQ-20261129-003：Bash 写动作的落盘目标是否命中主仓受保护源码（不看分支豁免——主仓拦截
// 口径不看主仓当前分支）。返回首个命中的归一落点（供拦截提示给出路径），未命中返回 null。
function f_bashMainRepoSourceTarget(seg, norm) {
  if (!f_hasRewriteIntent(seg) || !f_hitsPluginSource(norm)) return null;
  const targets = f_rewriteTargetTokens(f_shellTokens(seg));
  if (targets.length === 0) {
    const n = f_pluginRootNormOf(path.resolve(hook.cwd || process.cwd(), '.'));
    return n && n.relPosix === '' ? n.absNorm : null; // 目标不可静态解析：按命令所在目录保守拦截
  }
  for (const t of targets) {
    const hit = f_tokenPluginSourceHitAbs(t);
    if (hit !== null) return hit;
  }
  return null;
}

// ---------- REQ-20260911-009 + REQ-20260917-002 流程外 git commit 拦截（仅看板项目内） ----------
// 授权口径：①到待测试自动提交由 atb 进程内部 spawnSync 执行 git，不经 Agent Bash 工具，
// 天然不经过本守卫；②人工终端提交；③REQ-20260917-002 放行文档讨论轮提交——仅含条目
// 目录用户数据（agent-team-board/data/{requirements,bugs}/<条目ID>/ 内，含嵌套归属
// bugs/<ID>/）、命令带 pathspec、提交主题含条目编号（REQ-/BUG-），三者须同时满足。
// 其余 Agent Bash 的 git commit 一律拦截（源码 / status.json / runtime 应用数据路径、
// 无 pathspec 裸提交与 -a / --amend / -F 等不可静态核验形态均不放行）。

// 解析 git 子命令：git [全局选项] <子命令> …（跳过 -C/-c/--git-dir 等带值选项）。
// 段内任意位置匹配，作为「git→commit 字样序列存在性」检测供间接执行兜底使用；
// 是否放行/拦截由命令位解析（gitAtCommandPosition 及其下游）决定。
function f_gitSubcommandOf(tokens) {
  for (let i = 0; i < tokens.length; i++) {
    if (f_commandName(tokens[i]) !== 'git') continue;
    for (let j = i + 1; j < tokens.length; j++) {
      const t = tokens[j];
      if (t === '--') break;
      if (t.startsWith('--')) {
        if (/^--(git-dir|work-tree|namespace|exec-path|super-prefix)$/.test(t)) j++;
        continue;
      }
      if (t.length > 1 && t.startsWith('-')) {
        if (t === '-C' || t === '-c') j++;
        continue;
      }
      return t; // 首个非选项 token 即子命令（commit / commit-tree 等精确区分）
    }
  }
  return null;
}

// REQ-20260917-002：条目目录用户数据范围——板根下 data/{requirements,bugs}/<条目ID>/
// 条目目录内任意路径（README/design/test-cases 等文档、ui-demo.html、attachments/、
// 嵌套 bugs/<ID>/ 结构同构）；目录边界即用户数据边界。
const ITEM_DIR_RE = /^data\/(requirements|bugs)\/(REQ|BUG)-\d{8}-\d{3}(?:\/|$)/;
const ITEM_ID_RE = /\b(?:REQ|BUG)-\d{8}-\d{3}\b/;

function f_isItemUserDataAbs(absPath, boardRoot) {
  const rel = path.relative(boardRoot, absPath).split(path.sep).join('/');
  return ITEM_DIR_RE.test(rel);
}

// REQ-20260917-002 定案：守卫只做命令文本静态分析——通配符不展开（含 glob 元字符
// 的 pathspec 保守拦），magic 前缀（:(exclude)/:!/^ 排除形态）改变提交范围语义直接拦。
function f_pathspecInItemScope(spec, baseDir, boardRoot) {
  const s = String(spec);
  if (!s || s === '-' || s.startsWith(':') || s.startsWith('^')) return false;
  if (/[*?[\]]/.test(s)) return false;
  return f_isItemUserDataAbs(path.resolve(baseDir, s), boardRoot);
}

// REQ-20260918-002 / REQ-20260923-001：pathspec 归一后是否恰好是插件根第一层的豁免发布
// 文档（提交豁免范围）。静态口径与 pathspecInItemScope 同源（magic 前缀 / glob 元字符
// 不展开直接拦）。
// BUG-20260927-001：扩展一条「被引用本地图片」判定——pathspec 归一后是豁免发布文档正文
// 引用的本地图片（插件根内相对路径、图片扩展名、不入源码 / 看板目录）同样在提交豁免范围，
// 文档与其插图可一并入库，文档已提交时图片亦可配套授权提交。两种判定共用静态预检。
function f_pathspecPassesStaticChecks(spec) {
  const s = String(spec);
  return Boolean(s) && s !== '-' && !s.startsWith(':') && !s.startsWith('^') && !/[*?[\]]/.test(s);
}

function f_pathspecIsExemptRootDoc(spec, baseDir) {
  if (!f_pathspecPassesStaticChecks(spec)) return false;
  return f_isPluginRootExemptDoc(path.resolve(baseDir, spec));
}

// BUG-20260927-001：pathspec 归一后是否为发布文档引用的本地图片（与 pathspecIsExemptRootDoc
// 同一静态口径：magic 前缀 / glob 元字符不展开直接拦）。
function f_pathspecIsReferencedRootDocImage(spec, baseDir) {
  if (!f_pathspecPassesStaticChecks(spec)) return false;
  return f_isReferencedRootDocImage(path.resolve(baseDir, spec));
}

// ---------- REQ-20261216-001：独立工作区内的产品文档合规提交通道（SPEC-03 / SPEC-06） ----------
// 条目独立开发工作区（.git 指针指向本仓库 .git/worktrees/、目录名即条目编号）里，根目录产品
// 文档改动此前没有任何放行通道（pathspec 归一落点不在插件根，主仓通道②不命中）。新通道按
// git --only 语义放行（pathspec 限定提交，预先 git add 的其他文件不进该提交，无夹带面），
// 四条件同时满足：①pathspec 全为该工作区第一层产品文档（SPEC-01 名单）或其正文引用的本地
// 图片；②提交主题行符合「类型: 描述 单号」提交规范（复用 validateCommitSubject）；③该工作
// 区所属条目持有未过期认领锁；④命令带 pathspec、无 -a/--amend/-F 等不可静态核验形态
// （parseCommitArgs 已拦）。工作分支上已提交的产品文档改动随后随收口 doc 组进 dev
//（lib/worktree.mjs，提交即视同已登记，SPEC-04）。

// 工作区内产品文档正文引用的本地图片集合（相对工作区根）。引用解析与插件根同口径（f_localImageRefRel
// 换基准根）：仅相对引用、图片扩展名、不入源码 / 看板目录，落点限工作区内。按工作区根缓存；
// 每次工具调用都是新守卫进程，不跨调用复用旧结果。
const worktreeDocImageCache = new Map();
function f_worktreeReferencedImageRelSetOf(wtRoot) {
  if (worktreeDocImageCache.has(wtRoot)) return worktreeDocImageCache.get(wtRoot);
  const rels = new Set();
  let entries = [];
  try {
    entries = fs.readdirSync(wtRoot, { withFileTypes: true });
  } catch { entries = []; } // 工作区不可读：按空集合处理，图片通道落空、文档通道不受影响（显式预期失败流程）
  for (const entry of entries) {
    if (!entry.isFile() || !PRODUCT_ROOT_DOC_RE.test(entry.name)) continue;
    let text = '';
    try { text = fs.readFileSync(path.join(wtRoot, entry.name), 'utf8'); } catch { continue; } // 单个文档缺失 / 损坏不影响其余
    for (const raw of f_localImageRefsOf(text)) {
      const rel = f_localImageRefRel(raw, wtRoot);
      if (rel) rels.add(rel);
    }
  }
  worktreeDocImageCache.set(wtRoot, rels);
  return rels;
}

// SPEC-03 条件①：pathspec 归一后是否为该工作区内的可提交文档。
// BUG-20261217-023（SPEC-02 / SPEC-03）：业务项目（板根不是插件根）按位置判定——工作区内
// 任意位置的 .md 与常见配置文件（排除 agent-team-board/ 目录与疑似密钥文件）都在通道范围内，
// 不再限根目录第一层名单；被引用本地图片通道保留。atb 本仓（板根即插件根或清单名为
// agent-team-board）行为不变：仍只认工作区第一层产品文档（SPEC-01 名单）或其引用图片。
// 静态口径与主仓通道同一预检（magic 前缀 / glob 元字符直接不过）；逃逸工作区（../ 前缀）不认。
function f_pathspecIsWorktreeProductDoc(spec, baseDir, hit) {
  if (!f_pathspecPassesStaticChecks(spec)) return false;
  let rel;
  try {
    rel = path.relative(hit.wtRoot, path.resolve(baseDir, spec)).split(path.sep).join('/');
  } catch { return false; }
  if (!rel || rel === '..' || rel.startsWith('../')) return false;
  if (!hit.selfRepo) return f_isPositionDocConfigRel(rel)
    || f_worktreeReferencedImageRelSetOf(hit.wtRoot).has(rel);
  const segs = rel.split('/');
  if (segs.length !== 1) return false; // 仅工作区第一层
  if (PRODUCT_ROOT_DOC_RE.test(segs[0])) return true;
  return f_worktreeReferencedImageRelSetOf(hit.wtRoot).has(rel);
}

// SPEC-03 条件③ / SPEC-06：工作区产品文档提交须持「该工作区所属条目」的未过期认领锁。
// 返回 null = 锁在效；否则返回拦截原因（点名需该条目的认领锁）。工作区目录名无法归属条目
// 或 .git 指针损坏时同样拦截（无通道，保守处理）。
function f_worktreeCommitLockIssue(hit) {
  if (!hit.itemId) {
    return `工作区目录无法归属到条目（${hit.wtRoot} 的目录名不是条目编号，或 .git 指针已损坏），` +
      '工作区内产品文档提交没有可用通道，按受保护处理，请人工核对该目录归属。';
  }
  const lockFile = path.join(hit.boardRoot, 'agent-team-board', 'runtime', '.locks', `${hit.itemId}.lock`);
  let fresh = false;
  try { fresh = Date.now() - fs.statSync(lockFile).mtimeMs < CLAIM_LOCK_STALE_MS; } catch { fresh = false; }
  if (!fresh) {
    return `工作区内提交产品文档须持有该工作区所属条目（${hit.itemId}）的未过期认领锁（${lockFile}）；` +
      '请先 atb claim 认领本条目再提交，其他条目的认领锁不算数。';
  }
  return null;
}

// 环境变量赋值前缀 token（VAR=…）
const ENV_ASSIGN_RE = /^[A-Za-z_][A-Za-z0-9_]*=/;

// REQ-20260917-002 命令位判定：git 处于命令位 = 段首或环境变量赋值前缀之后，
// 参数文本（--desc "…git commit…" 等）中的 git 字样不构成提交命令。GIT_* 赋值
// 前缀（GIT_DIR/GIT_WORK_TREE/GIT_INDEX_FILE…）改变仓库落点/索引，非授权形态。
function f_gitAtCommandPosition(tokens) {
  let i = 0;
  let envBlocked = false;
  while (i < tokens.length && ENV_ASSIGN_RE.test(tokens[i])) {
    if (/^GIT_[A-Z0-9_]+=/.test(tokens[i])) envBlocked = true;
    i++;
  }
  if (i >= tokens.length || f_commandName(tokens[i]) !== 'git') return null;
  return { start: i, envBlocked };
}

// 解析 git [全局选项] <子命令>。仅静态可核验的形态给出 subcommand；--git-dir /
// --work-tree 等改变仓库落点的全局选项与带值不明的短选项按 blocked 保守拦。
function f_parseGitInvocation(tokens, i_start) {
  let i = i_start + 1;
  let cwdBase = null;
  for (; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === '--') return { subcommand: null };
    if (tok.startsWith('--')) {
      if (/^--(git-dir|work-tree|namespace|super-prefix|exec-path)(?:=|$)/.test(tok)) return { blocked: true };
      continue; // 其余全局长选项（--no-pager 等）按无值跳过
    }
    if (tok.length > 1 && tok.startsWith('-')) {
      if (tok === '-C') {
        const v = tokens[i + 1];
        if (v === undefined || v === '--' || v.startsWith('-')) return { blocked: true };
        cwdBase = v;
        i++;
        continue;
      }
      if (tok.startsWith('-C') && tok.length > 2) { cwdBase = tok.slice(2); continue; }
      if (tok === '-c') { i++; continue; }
      if (tok.startsWith('-c') && tok.length > 2) continue;
      return { blocked: true };
    }
    break;
  }
  if (i >= tokens.length) return { subcommand: null };
  return { subcommand: tokens[i], argStart: i + 1, cwdBase };
}

// git commit 参数解析：静态可核验的 -m/--message 消息与 pathspec；消息来源不可知
// （-F/-t/-C 复用消息/无 -m）、范围语义不可静态核验（-a/--amend/-o/-i/-p/--fixup 等）、
// 未知选项一律 blocked（定案：非授权形态拦，含 --amend——改写上一笔提交超出放行语义）。
function f_parseCommitArgs(tokens, i_start) {
  const messages = [];
  const pathspecs = [];
  let blocked = false;
  for (let i = i_start; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === '--') { pathspecs.push(...tokens.slice(i + 1)); break; }
    if (tok.startsWith('--')) {
      if (tok === '--message') {
        const v = tokens[i + 1];
        if (v === undefined || v === '--' || v.startsWith('-')) { blocked = true; break; }
        messages.push(v);
        i++;
        continue;
      }
      if (tok.startsWith('--message=')) { messages.push(tok.slice('--message='.length)); continue; }
      if (
        /^--(all|amend|only|include|patch|interactive|pathspec-file-nul)$/.test(tok)
        || /^--(reuse-message|reedit-message|file|template|fixup|squash|pathspec-from-file)(?:=|$)/.test(tok)
        || /^--(author|date)(?:=|$)/.test(tok)
      ) { blocked = true; break; }
      continue; // 其余无值长选项（--signoff/--no-verify/--no-edit/--quiet/--verbose/--allow-empty…）
    }
    if (tok.length > 1 && tok.startsWith('-')) {
      const chars = tok.slice(1);
      for (let k = 0; k < chars.length; k++) {
        const ch = chars[k];
        if (ch === 'm') {
          const v = chars.slice(k + 1);
          if (v) messages.push(v);
          else {
            const nv = tokens[i + 1];
            if (nv === undefined || nv === '--' || nv.startsWith('-')) blocked = true;
            else { messages.push(nv); i++; }
          }
          break;
        }
        if (!'svqnzu'.includes(ch)) { blocked = true; break; } // C/c/F/t（带值不可核验）与 a/o/i/p/e 等
      }
      if (blocked) break;
      continue;
    }
    pathspecs.push(tok);
  }
  return { messages, pathspecs, blocked };
}

// 「再解释 / 透传执行」类命令：其参数文本中的 git→commit 序列可能被真实执行
// （bash -c / eval / xargs / find -exec / ssh / sudo…）；解释器（node/python…）仅当
// 带内联代码选项（-e/-c 等）时计入。命令位是普通命令（node 跑脚本、grep、echo…）时
// git+commit 只是参数文本，不拦（REQ-20260917-002 误拦消除）。
const REINTERPRET_CMDS = new Set([
  'bash', 'sh', 'zsh', 'dash', 'ksh', 'csh', 'tcsh', 'ash', 'fish',
  'eval', 'exec', 'source', '.', 'command',
  'xargs', 'find', 'ssh', 'sudo', 'env', 'nohup', 'timeout', 'watch', 'parallel', 'make',
]);

function f_commandPositionName(tokens) {
  let i = 0;
  while (i < tokens.length && ENV_ASSIGN_RE.test(tokens[i])) i++;
  return i < tokens.length ? f_commandName(tokens[i]) : null;
}

function f_isReinterpretCommand(tokens) {
  const name = f_commandPositionName(tokens);
  if (!name) return false;
  if (REINTERPRET_CMDS.has(name)) return true;
  if (INTERPRETER_EVAL_SHORTS[name]) return f_hasInterpreterEvalIntent(tokens);
  return false;
}

// stdin 消费的解释器（bash/python 无操作数形态）：跨段关联判定用——
// `echo "git commit …" | bash` 中含提交序列的上游段按真实提交意图保守拦。
const STDIN_SHELL_CMDS = new Set([
  'bash', 'sh', 'zsh', 'dash', 'ksh', 'csh', 'tcsh', 'ash', 'fish',
  'python', 'python3', 'perl', 'ruby', 'node', 'deno', 'bun',
]);

function f_hasStdinShellConsumer(segments) {
  for (const seg of segments) {
    const toks = f_stripPairedQuotes(seg).split(/\s+/).filter(Boolean);
    let i = 0;
    while (i < toks.length && ENV_ASSIGN_RE.test(toks[i])) i++;
    if (i >= toks.length || !STDIN_SHELL_CMDS.has(f_commandName(toks[i]))) continue;
    if (toks.slice(i + 1).every((tok) => tok === '-' || (tok.length > 1 && tok.startsWith('-')))) return true;
  }
  return false;
}

const COMMIT_SCOPE_HINT =
  '看板项目内 Agent 提交通道：①AI 开发到待测试由系统自动提交（run receipt 核验通过后执行，不经 Agent）；' +
  '②文档讨论轮可提交条目目录用户数据（agent-team-board/data/{requirements,bugs}/<条目ID>/ 内，' +
  '命令带 pathspec 且提交主题含条目编号 REQ-/BUG-）；③插件根第一层产品文档可提交（README/GUIDE/' +
  'FEATURES/CHANGELOG/AGENTS/DESIGN/LICENSE 及其语言变体与 v.customDocs 清单内自定义文档，' +
  '及文档正文引用的本地图片，pathspec 全为产品文档或被引用图片，主题须符合「类型: 描述 单号」提交规范）；' +
  '④条目独立工作区内可提交本条目的文档与配置（业务项目按位置判定：工作区内任意位置的 .md 与常见配置' +
  '文件均可，排除 agent-team-board/ 目录与疑似密钥文件；主题合规，且须持该条目未过期认领锁）；' +
  '⑤业务项目主仓内可提交文档与配置（按位置判定，主题合规、pathspec 全为文档与配置，不要求认领锁）；' +
  '⑥其余场景请人工在终端执行 git commit。' +
  '源码、runtime 应用数据、status.json、无 pathspec 裸提交与 --amend 等不可静态核验形态不在此列。';

// BUG-20261217-023（SPEC-06）：cwd 所在看板项目的项目根（agent-team-board/ 的上级目录）；
// 无看板凭据时返回 null。
function f_boardProjectRootOf(cwd) {
  const boardDir = f_boardDataDirOf(cwd);
  return boardDir ? path.dirname(boardDir) : null;
}

// 从 cwd 向上找看板板根（agent-team-board/，REQ-20260916-007 新布局）；无看板 = 非看板项目，不管辖
function f_boardDataDirOf(cwd) {
  let dir = path.resolve(cwd || process.cwd());
  for (;;) {
    const cand = path.join(dir, 'agent-team-board');
    if (fs.existsSync(path.join(cand, 'data')) || fs.existsSync(path.join(cand, 'runtime'))) return cand;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

// ---------- BUG-20261126-006：Bash 相对路径写目标的基准目录（两步定） ----------
// 相对写目标按「命令实际执行目录」归一，否则先 cd 进独立工作区再用相对路径写源码会被按
// 会话目录归一而漏拦（工作区专属保护不命中，主仓库保护又因存在其他条目认领锁放行）：
//   第一步，宿主工具输入带工作目录（Codex exec_command 的 tool_input.workdir）用它；
//   第二步，同一次调用里出现 cd / pushd / popd 切换目录时，其后各段按切换后的目录归一。
// 切换落点静态不可知（cd - / cd $VAR / 多操作数 / popd 回栈 / pushd 交换栈顶）时基准记
// null，其后相对写目标无法归一，回退保守口径：命令文本出现本仓库 linked worktree 路径且
// 带改写意图，按工作区写入拦（落点不能被证明在工作区之外）。

// 第一步：宿主工作目录。ZCode 的 Bash 工具无工作目录参数（目录切换只发生在命令里的 cd，
// 且 cd 进工作区不会保留到下一次调用），Codex 的 exec_command 带 workdir 参数。
function f_hostWorkdirOf() {
  const wd = toolInput.workdir;
  if (typeof wd === 'string' && wd.trim()) return path.resolve(wd.trim());
  return hook.cwd || process.cwd();
}

// 第二步：段是否为目录切换命令。返回 { to }（切换后的绝对目录）、{ unknown: true }（切换了
// 目录但落点静态不可知）或 null（非目录切换段）。只认命令位（环境变量赋值前缀之后）是
// cd / pushd / popd 的段，cd 字样出现在参数文本不算；目标目录取首个非选项操作数
// （-L / -P / -n 等选项跳过），多操作数（shell 报错不改目录、写命令可能继续执行）按 unknown
// 保守处理；cd 无参回 HOME，pushd 无参交换栈顶与 -n 只入栈不切换均不可静态跟踪。
function f_dirShiftOf(seg, from) {
  const tokens = f_shellTokens(seg);
  let i = 0;
  while (i < tokens.length && ENV_ASSIGN_RE.test(tokens[i])) i++;
  if (i >= tokens.length) return null;
  const name = f_commandName(tokens[i]);
  if (name !== 'cd' && name !== 'pushd' && name !== 'popd') return null;
  if (name === 'popd') return { unknown: true }; // 目录栈内容不可静态跟踪
  const operands = [];
  for (let j = i + 1; j < tokens.length; j++) {
    const t = tokens[j];
    if (t === '--' || t === '') continue;
    if (t.length > 1 && t.startsWith('-')) continue;
    operands.push(t);
  }
  if (name === 'pushd' && (operands.length !== 1 || tokens.slice(i + 1).includes('-n'))) {
    return { unknown: true };
  }
  if (operands.length === 0) return { to: os.homedir() }; // cd 无参 → HOME
  if (operands.length > 1) return { unknown: true };
  const target = operands[0];
  if (target === '-' || target.startsWith('$')) return { unknown: true }; // OLDPWD / 变量落点不可知
  const expanded = target.startsWith('~') ? path.join(os.homedir(), target.slice(1)) : target;
  if (!path.isAbsolute(expanded) && from == null) return { unknown: true }; // 基准已不可知，相对目录无从归一
  return { to: path.resolve(from == null ? process.cwd() : from, expanded) };
}

// 保守回退用：整条命令文本是否提及本仓库 linked worktree 的路径形态 token。逐段逐 token
// 与写目标同一清洗口径（~ 展开、按基准目录归一）后做工作区归属判定，命中返回归属信息。
function f_commandWorktreeMention(command, baseDir) {
  for (const seg of f_splitShellSegments(command)) {
    for (const t of f_shellTokens(seg)) {
      const abs = f_tokenAbsOf(t, baseDir);
      const hit = abs ? f_worktreeHitOf(abs) : null;
      if (hit) return hit;
    }
  }
  return null;
}

if (mode === 'bash') {
  const cmd = String(toolInput.command || '');
  if (!cmd) process.exit(0);

  // 按 shell 分隔符切段，逐段检查，避免 ";"/"&&" 拼接绕过。
  const segments = f_splitShellSegments(cmd);
  // REQ-20260917-002：预扫描「stdin 消费的解释器」段（| bash / | python 等）——
  // 与段内 git→commit 字样序列跨段关联，堵 `echo "git commit …" | bash` 型绕过。
  const stdinShellConsumer = f_hasStdinShellConsumer(segments);
  // BUG-20261126-006：命令实际执行目录基准——第一步取宿主工作目录（workdir / 会话目录），
  // 第二步随命令内目录切换段逐段更新；切换落点不可知记 null，其后相对写目标走保守回退。
  let baseDirCwd = f_hostWorkdirOf();
  for (const seg of segments) {
    // BUG-20261126-006：目录切换段（cd / pushd / popd）先更新基准再进入各检查——其后段的
    // 相对写目标按切换后的目录归一；落点不可知（cd - / $VAR / popd 回栈）记 null 保守处理。
    const dirShift = f_dirShiftOf(seg, baseDirCwd);
    if (dirShift) baseDirCwd = dirShift.unknown ? null : dirShift.to;
    // 先做引号内拼接归一（BUG-20260907-006），再切 token / 子串匹配：st""atus → status。
    const norm = f_stripPairedQuotes(seg);
    const tokens = norm.split(/\s+/).filter(Boolean);

    // (1) 改写 intent 触碰 status.json（路径形态或 find -name 目标形态；cat 等只读放行——
    //     BUG-20260901-002 修复。/ 前缀路径形态：文档/测试内容中「提及」status.json 不算目标。
    //     子串匹配用 norm（引号拼接归一，防 st""atus.json 绕过）；改写意图检测用原始 seg——
    //     hasRewriteIntent 内的 shellTokens 本就引号感知，传入去引号文本会把 's/>/x/' 里的
    //     > 误判为重定向（B1 回归教训）。
    if (f_hitsBoardStatusTarget(norm) && /agent-team-board/i.test(norm) && f_hasRewriteIntent(seg)) {
      f_deny(
        `禁止用 Bash 改写 agent-team-board/runtime/status 下的条目状态文件（命令片段：${seg.trim()}）。` +
        '状态变更只能通过 atb 子命令完成；只读查看请用 atb show。' + HUMAN_STATE_HINT
      );
    }

    // (2) atb status <ID> accepted|planned|done —— 人工专属（REQ-20260903-001 回退：认领即实施，in-progress 由 Agent claim；
    //     planned 置计划/移出计划为人工排期操作，REQ-20260908-010）
    //     atb status <ID> merged 更严——已合入是系统专属状态（REQ-20261215-003 SPEC-17），
    //     人工也不能置，Agent 一并拦（口径与 accepted / planned / done 同类保护）。
    const isAtb = tokens.some((t) => t === 'atb' || /atb\.mjs$/i.test(t) || t.includes('atb.mjs'));
    if (isAtb) {
      const statusIdx = tokens.findIndex((t) => t === 'status');
      if (statusIdx !== -1) {
        const later = tokens.slice(statusIdx + 1);
        const hit = later.find((t) => {
          const v = t.startsWith('--to=') ? t.slice(5) : t;
          return v === 'accepted' || v === 'planned' || v === 'done';
        });
        const hitMerged = later.find((t) => {
          const v = t.startsWith('--to=') ? t.slice(5) : t;
          return v === 'merged';
        });
        if (hitMerged) {
          f_deny(
            `Agent 不能把条目置为已合入（merged）（命令片段：${seg.trim()}）。` +
            '已合入由系统在合回落账成功或存量迁移时自动置入，人工与 Agent 都没有入口；' +
            'Agent 允许的状态操作：atb claim（认领 → in-progress）与 atb report（上报测试报告）。' +
            HUMAN_STATE_HINT
          );
        }
        if (hit) {
          f_deny(
            `Agent 不能把条目置为 accepted / planned / done（命令片段：${seg.trim()}）。` +
            'Agent 允许的状态操作：atb claim（认领 → in-progress）与 atb report（上报测试报告）。' +
            HUMAN_STATE_HINT
          );
        }
      }
      // (2b) REQ-20260910-015：atb new … --accept 创建并接受同为人工专属（一步直达 accepted）；
      //      裸 --accept / --accept=true 均拦（=false 为无效开关不生效，放行对齐 --to= 前缀口径）
      const newIdx = tokens.findIndex((t) => t === 'new');
      if (newIdx !== -1) {
        const hit = tokens.slice(newIdx + 1).find((t) => t === '--accept' || t === '--accept=true');
        if (hit) {
          f_deny(
            `Agent 不能用「创建并接受」一步置 accepted（命令片段：${seg.trim()}）。` +
            '创建后请保持 submitted，由人工在 Status Board 或终端执行接受。' + HUMAN_STATE_HINT
          );
        }
      }
      // (2c) REQ-20260911-007：atb hold answer|resume|cancel —— 人工专属（Agent 不代人工作决策、
      //      不自动复工；declare / list / show 面向 worker 声明与查询，放行）
      const holdIdx = tokens.findIndex((t) => t === 'hold');
      if (holdIdx !== -1) {
        const act = tokens[holdIdx + 1];
        if (act === 'answer' || act === 'resume' || act === 'cancel') {
          f_deny(
            `Agent 不能代人工作出决策或复工（命令片段：${seg.trim()}）。` +
            '待人工决策的作答 / 复工 / 作废仅限人工：请在 Status Board「待人工确认」操作，或由用户在终端执行。'
          );
        }
      }
      // (2d) REQ-20260914-001：挂起确认的人工闭环操作（核验/保持挂起/作答/确认并继续）为人工专属
      //      ——Agent 不代人工确认提交归属、不代答分析问题、不代恢复队列；
      //      atb confirm list|show 只读呈现与 atb refine hold worker 声明放行（不经此分支）。
      const confirmIdx = tokens.findIndex((t, i) => t === 'confirm' && tokens[i - 1] !== 'refine');
      if (confirmIdx !== -1) {
        const act = tokens[confirmIdx + 1];
        if (act === 'verify' || act === 'keep' || act === 'answer' || act === 'continue' || act === 'cancel') {
          f_deny(
            `Agent 不能代人工完成挂起确认（命令片段：${seg.trim()}）。` +
            '重新核验 / 保持挂起 / 作答 / 确认并继续仅限人工：请在 Status Board 任务页「待人工确认」操作。'
          );
        }
      }
      // (2e) BUG-20261204-004：atb worktree-cleanup <ID> --release（解除清理记录）人工专属——
      //      解除意味着放弃本次收口的复验、把未通过复验的提交留在 dev 上，须由人工决定；
      //      Agent 遇自举死锁时把情况交回人工（认领被拒提示里写着解除命令）。
      //      不带 --release 的重试收口 / 重新复验照旧放行（不经此分支）。
      const cleanupIdx = tokens.findIndex((t) => t === 'worktree-cleanup');
      if (cleanupIdx !== -1 && tokens.slice(cleanupIdx + 1).includes('--release')) {
        f_deny(
          `Agent 不能解除清理记录（命令片段：${seg.trim()}）。` +
          '解除意味着放弃本次收口的复验、保留已合回的提交，须由人工决定：请在 Status Board 条目详情点「解除清理记录」，或由用户在终端执行。'
        );
      }
    }

    // (3) curl 等直接调 Status Board 的人工 API
    if (/(7736|8888)|agent-team-board.*\/api\//i.test(norm) && /\/api\/(item|new)/i.test(norm)) {
      const hit = tokens.find((t) => {
        const v = t.startsWith('--to=') || t.startsWith('to=') ? t.split('=')[1] : t;
        return v === 'accepted' || v === 'planned' || v === 'done';
      });
      // REQ-20261215-003 SPEC-17：请求体写 {"to":"merged"} 的状态接口调用同样拦——已合入是
      // 系统专属状态（与 accepted / planned / done 同类保护），按归一文本匹配 JSON 形态。
      const hitMerged = /\/api\/item\/[^/\s"']*\/status/i.test(norm) && /"?to"?\s*:\s*"?merged"?/i.test(norm);
      // REQ-20260910-015：/api/new 携带「创建并接受」标记（JSON "accept":true 或表单/查询 accept=true）
      // 同为人工专属——不拦即成越权后门；accept:false / 不带标记的旧调用不受影响
      const acceptMark = /\/api\/new/i.test(norm)
        && (/"?accept"?\s*:\s*true\b/i.test(norm) || /\baccept=true\b/i.test(norm));
      if (hit || acceptMark || hitMerged) {
        f_deny(
          `Agent 不能通过 HTTP 调用 Status Board 的人工状态接口${hitMerged ? '（请求体把条目置为已合入/merged：已合入由系统自动置入）' : ''}（命令片段：${seg.trim()}）。` + HUMAN_STATE_HINT
        );
      }
    }

    // (3b) REQ-20260911-007：待人工决策写接口（/api/hold/<id>/answer|resume|cancel）同为人工专属；
    //      GET /api/holds 聚合清单与 /api/hold/<id> 详情为只读呈现，不在此列。
    if (/(7736|8888)|agent-team-board.*\/api\//i.test(norm) && /\/api\/hold\/[^/\s"']*\/(answer|resume|cancel)\b/i.test(norm)) {
      f_deny(
        `Agent 不能通过 HTTP 代人工作出决策或复工（命令片段：${seg.trim()}）。` +
        '作答 / 复工 / 作废仅限人工：请在 Status Board「待人工确认」操作。'
      );
    }

    // (3c) REQ-20260914-001：挂起确认写接口（/api/confirms/<id>/(answer|verify|keep|continue)）人工专属；
    //      GET /api/confirms 清单 / 详情 / diff 为只读呈现，不在此列。
    //      BUG-20261128-006：解除挂起（cancel，作废待人工确认提交）同为人工专属——作废直接恢复队列派发，
    //      不得由 Agent 代人工决定。
    if (/(7736|8888)|agent-team-board.*\/api\//i.test(norm) && /\/api\/confirms\/[^/\s"']*\/(answer|verify|keep|continue|cancel)\b/i.test(norm)) {
      f_deny(
        `Agent 不能通过 HTTP 代人工完成挂起确认（命令片段：${seg.trim()}）。` +
        '重新核验 / 保持挂起 / 作答 / 确认并继续 / 解除挂起仅限人工：请在 Status Board 任务页「待人工确认」操作。'
      );
    }

    // (3d) BUG-20261204-004：解除清理记录接口（/api/item/<id>/worktree-cleanup/release）人工专属——
    //      Agent 用 curl 直连同样不得解除；同前缀只读查询（/api/item/<id>、/api/item/<id>/worktree
    //      等不带 release 段的路径）不经此分支，照旧放行。
    if (/(7736|8888)|agent-team-board.*\/api\//i.test(norm) && /\/api\/item\/[^/\s"']*\/worktree-cleanup\/release\b/i.test(norm)) {
      f_deny(
        `Agent 不能通过 HTTP 调用 Status Board 的解除清理记录接口（命令片段：${seg.trim()}）。` +
        '解除意味着放弃本次收口的复验、保留已合回的提交，须由人工决定：请在 Status Board 条目详情操作，或由用户在终端执行。'
      );
    }

    // (4) 无有效认领锁时改写插件源码（sed/tee/重定向等；只读放行）。
    //     BUG-20260907-013：改写意图与插件源码按「写目标」语义关联——插件路径仅作为
    //     读取/执行/遍历来源出现时放行，仅当写动作落盘目标在插件内才拦。
    //     REQ-20261008-001：写目标所属工作区在非 dev/main 明确分支时按目标豁免锁要求
    //     （bashRewritesPluginSource 内逐目标核验，与 file 模式同一判定）。
    //     hasRewriteIntent 用原始 seg（引号感知）；hitsPluginSource 用 norm（路径可被引号拆词）。
    if (!f_hasValidClaimLock(hook.cwd) && f_bashRewritesPluginSource(seg, norm)) {
      f_deny(`插件源码受看板流程保护，禁止无认领锁时用 Bash 改写（命令片段：${seg.trim()}）。${CODE_GUARD_HINT}`);
    }

    // (4a) REQ-20261129-003：有带独立工作区的在途条目时，用 Bash 往主仓写受保护源码一律拦截
    //     （不看认领锁与分支豁免）；提示列出全部在途条目与工作区路径。
    const mainRepoTarget = f_bashMainRepoSourceTarget(seg, norm);
    if (mainRepoTarget !== null) f_denyIfMainRepoShadowedByWorktrees(mainRepoTarget);

    // (4b) REQ-20261125-005：工作区里的源码改写须持「该条目」的认领锁——只认写目标所属
    // 工作区的条目锁，不看宿主目录里的任意锁，分支豁免不适用（SPEC-08）。
    // 改写意图用原始 seg（引号感知，与上方判定同口径）；写目标无法静态解析且命令文本
    // 命中本仓库工作区路径时，回退按工作区写入保守处理。
    // BUG-20261126-006：相对写目标按命令实际执行目录（baseDirCwd 两步定基准）归一——
    // 先 cd 进工作区再用相对路径写源码不再按会话目录归一漏拦。写目标存在无法静态归一者
    // （基准落点不可知、裸文件名等）或整段不可解析时，命令文本出现本仓库 linked worktree
    // 路径即按工作区写入保守拦——落点不能被证明在工作区之外。
    if (f_hasRewriteIntent(seg)) {
      const wtTargets = f_rewriteTargetTokens(f_shellTokens(seg));
      if (wtTargets.length) {
        let unresolvedTarget = false;
        for (const t of wtTargets) {
          const abs = f_tokenAbsOf(t, baseDirCwd);
          if (abs) f_denyIfWorktreeLocked(abs);
          else unresolvedTarget = true;
        }
        if (unresolvedTarget) {
          const mention = f_commandWorktreeMention(cmd, f_hostWorkdirOf());
          if (mention) f_denyIfWorktreeLocked(path.join(mention.wtRoot, 'scripts'));
        }
      } else {
        const here = path.resolve(baseDirCwd || hook.cwd || process.cwd());
        const hit = f_worktreeHitOf(here) || f_commandWorktreeMention(cmd, f_hostWorkdirOf());
        if (hit) f_denyIfWorktreeLocked(path.join(hit.wtRoot, 'scripts'));
      }
    }

    // (5) REQ-20260911-009 + REQ-20260917-002 流程外 git commit（仅看板项目内）：
    //     提交进版本库绑定三条授权通道——批量开发到待测试的系统自动提交（atb 进程
    //     内部执行，不经本守卫）、人工终端提交、以及 REQ-20260917-002 放行的文档
    //     讨论轮提交（仅条目目录用户数据 + 带 pathspec + 主题含条目编号，三者同时
    //     满足）。git 按命令位语义识别（参数文本中的 git+commit 字样不再误拦）；
    //     再解释执行形态（bash -c/eval/xargs/find -exec）与 stdin 管道 shell 按
    //     真实提交意图保守拦截。token 化用 shellTokens（引号感知：-m "多词消息"
    //     保持单 token；st""atus 拼接归一等价，不弱于 norm.split 的防绕过口径）。
    const gitTokens = f_shellTokens(seg);
    const gitPos = f_gitAtCommandPosition(gitTokens);
    if (gitPos) {
      const inv = f_parseGitInvocation(gitTokens, gitPos.start);
      if (gitPos.envBlocked || inv.blocked) {
        f_deny(`git 提交形态无法静态核验（命令片段：${seg.trim()}）。${COMMIT_SCOPE_HINT}`);
      }
      if (inv.subcommand === 'commit') {
        const boardDir = f_boardDataDirOf(hook.cwd);
        if (boardDir) {
          const args = f_parseCommitArgs(gitTokens, inv.argStart);
          const base = inv.cwdBase
            ? path.resolve(hook.cwd || process.cwd(), inv.cwdBase)
            : (hook.cwd || process.cwd());
          // 通道 ①（REQ-20260917-002）：仅条目目录用户数据 + 消息含条目编号
          const itemDataOk = !args.blocked
            && args.pathspecs.length > 0
            && args.messages.length > 0
            && ITEM_ID_RE.test(args.messages.join('\n'))
            && args.pathspecs.every((spec) => f_pathspecInItemScope(spec, base, boardDir));
          // 通道 ②（REQ-20260918-002 → REQ-20260923-001 扩展 → BUG-20260927-001 图片随文档 →
          // REQ-20261216-001 产品文档全集）：pathspec 全为插件根第一层豁免发布文档（README/
          // CHANGELOG/FEATURES/AGENTS/GUIDE + v.customDocs 清单内自定义文档 + DESIGN/LICENSE/
          // 各语言变体等产品文档全集）或其正文引用的本地图片 + 主题行符合提交规范
          // 「类型: 描述 单号」（复用 lib/commit-store.mjs validateCommitSubject：五类前缀 /
          // 描述非空 ≤120 字 / 含单号——单号取主题行首个条目编号）。图片落点限「被引用图片
          // 集合」（按文档正文静态解析），源码 / 看板数据不入该集合。
          // pathspec 限定提交（git --only 语义）只提交指定路径的改动，预先 git add 的
          // 其他文件不进入该提交，无源码夹带通道（E1 端到端核验）。
          const subjectLine = args.messages.length > 0 ? args.messages.join('\n').split('\n')[0].trim() : '';
          const subjectId = subjectLine ? ITEM_ID_RE.exec(subjectLine) : null;
          const docCommitOk = !args.blocked
            && args.pathspecs.length > 0
            && subjectId !== null
            && i_validateCommitSubject(subjectLine, subjectId[0]) === null
            && args.pathspecs.every((spec) => f_pathspecIsExemptRootDoc(spec, base)
              || f_pathspecIsReferencedRootDocImage(spec, base)); // BUG-20260927-001：文档引用的本地图片
          // 通道 ③（REQ-20261216-001）：条目独立工作区内产品文档合规提交——命令工作目录落在
          // 条目独立开发工作区时（主仓通道②按插件根判定不命中），pathspec 全为该工作区第一层
          // 产品文档或其引用图片 + 主题合规 + 该条目认领锁在效 + 带 pathspec 四条件同时满足
          // 放行，提交落工作分支、随收口 doc 组进 dev（提交即视同已登记）。锁不在效时拦截
          // 原因点名需该条目认领锁（SPEC-06），形态不合规按通用提示拦截。
          let worktreeDocOk = false;
          let worktreeDocLockIssue = null;
          if (!args.blocked && args.pathspecs.length > 0 && subjectId !== null
            && i_validateCommitSubject(subjectLine, subjectId[0]) === null) {
            const wtHit = f_worktreeHitOf(base);
            if (wtHit) {
              worktreeDocLockIssue = f_worktreeCommitLockIssue(wtHit);
              if (!worktreeDocLockIssue) {
                worktreeDocOk = args.pathspecs.every((spec) => f_pathspecIsWorktreeProductDoc(spec, base, wtHit));
              }
            }
          }
          // 通道 ⑥（BUG-20261217-023 SPEC-06）：业务项目主仓内文档与配置合规提交——命令工作
          // 目录落在看板项目根（含 agent-team-board/ 凭据）且该根不是插件根时，pathspec 全为
          // 按位置判定的文档与配置（相对项目根，排除 agent-team-board/ 目录与疑似密钥文件）
          // + 主题合规即放行，不要求认领锁；atb 本仓（项目根即插件根）不适用，通道②口径不变。
          let bizMainDocOk = false;
          if (!args.blocked && args.pathspecs.length > 0 && subjectId !== null
            && i_validateCommitSubject(subjectLine, subjectId[0]) === null) {
            const projectRoot = f_boardProjectRootOf(base);
            // 条目独立工作区不适用本通道（工作区提交走通道④、须持本单认领锁）：工作区目录
            // 向上也能找到板根，须先排除，否则无锁提交会借主仓通道放行。
            if (projectRoot && projectRoot !== PLUGIN_ROOT && !f_worktreeHitOf(base)) {
              bizMainDocOk = args.pathspecs.every((spec) => {
                if (!f_pathspecPassesStaticChecks(spec)) return false;
                let rel;
                try {
                  rel = path.relative(projectRoot, path.resolve(base, spec)).split(path.sep).join('/');
                } catch { return false; }
                return rel !== '' && rel !== '..' && !rel.startsWith('../') && f_isPositionDocConfigRel(rel);
              });
            }
          }
          const allowed = itemDataOk || docCommitOk || worktreeDocOk || bizMainDocOk;
          if (!allowed) {
            f_deny(`流程外 git commit 已拦截（命令片段：${seg.trim()}）。${worktreeDocLockIssue ? worktreeDocLockIssue : ''}${COMMIT_SCOPE_HINT}`);
          }
        }
      }
    } else if (f_gitSubcommandOf(tokens) === 'commit' && f_boardDataDirOf(hook.cwd)
      && (f_isReinterpretCommand(tokens) || stdinShellConsumer)) {
      f_deny(`疑似经间接执行提交（命令片段：${seg.trim()}）。${COMMIT_SCOPE_HINT}`);
    }
  }
  process.exit(0);
}

// 未知模式：放行（钩子配置错误不应阻断会话）
process.exit(0);
