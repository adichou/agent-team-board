// 守卫决策内核（REQ-20260901-003 及历次扩展）——cli 域 action，与 web/actions 同构：
// 纯决策、无进程副作用。evaluate(mode, toolInput) 返回结构化裁决 { decision, reason }，
// 不读 stdin、不写 stderr、不 process.exit（进程协议映射在 state-guard.mjs 薄壳）。
// 依赖注入面（createGuardCore）：cwd（hook.cwd）、pluginRoot（缺省按本模块上跳三级）、
// now（锁新鲜度，缺省 Date.now）、hookTestingWriteReason（测试冻结核验，缺省跳过）、
// fs（缺省 node:fs——litenvi-node VM 内即 memfs）。缓存按实例隔离，不跨环境共享。
import nodeFs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateCommitSubject } from '../../lib/commit-store.mjs';
import { PUBLISH_DOC_KEYS, customDocsOf } from '../../lib/publish-flow.mjs';
// 进程环境面门面：cwd 缺省值默认透传真实 process.cwd()（生产行为不变），lite 世界走虚拟根
import { processEnv } from '../../lib/lite-command-macos.mjs';

const ALLOW = Object.freeze({ decision: 'allow' });

const HUMAN_STATE_HINT =
  'accepted / planned / done 仅限人工操作：请在 Status Board（/board）点击按钮，' +
  '或由用户在终端执行 node <插件>/scripts/atb.mjs status <ID> <状态>。';

const CODE_GUARD_HINT =
  '插件源码受看板流程保护：改动前请先 /req 或 /bug 登记 → 人工接受 → /dev 认领（claim 产生认领锁），' +
  '认领锁有效期间方可修改。当前项目看板无有效认领锁。';

export function createGuardCore(deps = {}) {
  const fs = deps.fs || nodeFs;
  const now = deps.now || Date.now;
  const hookTestingWriteReason = deps.hookTestingWriteReason || null;
  // 以自身位置解析插件根（realpath 兼容软链与缓存两种安装形态）；本模块位于
  // <插件根>/scripts/cli/actions/ 下，上跳三层即插件根（BUG-20260906-015 口径）。
  const PLUGIN_ROOT = fs.realpathSync(path.resolve(
    deps.pluginRoot || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..'),
  ));
  const cwdOf = () => deps.cwd || processEnv.cwd();

  const denyMsg = (reason) => ({ decision: 'deny', reason });

  // ---------- 插件源码保护（REQ-20260901-003）----------

  const PROTECTED_DIRS = ['scripts', 'commands', 'skills', 'hooks', '.zcode-plugin', '.codex-plugin', 'assets'];
  const CLAIM_LOCK_STALE_MS = 24 * 60 * 60 * 1000;

  // REQ-20260918-002 / REQ-20260923-001：插件根第一层「发布文档」单文件豁免集合——
  // 四类标准发布文档（PUBLISH_DOC_KEYS）+ 版本记录 v.customDocs（REQ-20260922-003，
  // 以 <插件根>/agent-team-board/runtime/builds/versions/<BLD-*>/version.json 为事实源，
  // 多条取并集；守卫静态判定无「当前活跃版本」）。语言变体 / 小写变体 / LICENSE.md 不豁免。
  let exemptRootDocsCache = null;
  function exemptRootDocNames() {
    if (exemptRootDocsCache) return exemptRootDocsCache;
    const names = new Set(PUBLISH_DOC_KEYS.map((key) => `${key}.md`));
    const versionsRoot = path.join(PLUGIN_ROOT, 'agent-team-board', 'runtime', 'builds', 'versions');
    let versionDirs = [];
    try {
      versionDirs = fs.readdirSync(versionsRoot);
    } catch { /* 无看板版本记录（如缓存安装形态）→ 仅标准四类 */ }
    for (const name of versionDirs) {
      if (!/^BLD-\d{8}-\d{3}$/.test(name)) continue;
      try {
        const v = JSON.parse(fs.readFileSync(path.join(versionsRoot, name, 'version.json'), 'utf8'));
        for (const key of customDocsOf(v)) names.add(`${key}.md`);
      } catch { /* 单条版本记录损坏不影响其余 */ }
    }
    exemptRootDocsCache = names;
    return names;
  }

  function isExemptRootDocName(name) {
    return typeof name === 'string' && exemptRootDocNames().has(name);
  }

  // 归一路径为「插件根内绝对路径 + 相对 posix 路径」：目标已存在直接 realpath；目标不存在
  // （新建文件 / 写新图）取最近存在祖先 realpath 再拼接剩余段（BUG-20260908-001，
  // BUG-20260927-001 抽取为写入侧与提交侧共用）。返回 null = 插件根之外或解析失败。
  function pluginRootNormOf(absPath) {
    let abs = path.resolve(absPath);
    const suffix = [];
    for (;;) {
      if (fs.existsSync(abs)) {
        try {
          const real = fs.realpathSync(abs);
          const rel = path.relative(PLUGIN_ROOT, real);
          if (rel.startsWith('..') || path.isAbsolute(rel)) return null; // 插件根之外
          const relPosix = rel.split(path.sep).join('/');
          if (suffix.length === 0) return { relPosix, absNorm: real };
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

  function pluginRootRelPosixOf(absPath) {
    const n = pluginRootNormOf(absPath);
    return n ? n.relPosix : null;
  }

  // ---------- BUG-20260927-001：发布文档引用的本地图片 ----------
  // 仅认相对引用（scheme://、协议相对 //、绝对路径、锚点不算），解析须落在插件根内、
  // 扩展名在图片白名单内，且不入受保护源码目录与看板目录——源码 / 应用数据不能借
  // 「文档引用」进入图片通道。
  const IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|webp|svg|avif|ico|bmp|apng)$/i;

  function localImageRefsOf(text) {
    const refs = [];
    const srcOf = (raw) => {
      const s = String(raw).trim();
      return s.startsWith('<') && s.endsWith('>') ? s.slice(1, -1) : s;
    };
    for (const m of String(text).matchAll(/!\[[^\]]*\]\(\s*(<[^>]*>|[^)\s]+)(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g)) {
      refs.push(srcOf(m[1]));
    }
    for (const m of String(text).matchAll(/<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
      refs.push(m[1] || m[2] || m[3]);
    }
    return refs.filter(Boolean);
  }

  function localImageRefRel(rawRef) {
    let ref = String(rawRef).trim();
    if (!ref) return null;
    try { ref = decodeURIComponent(ref); } catch { /* 含非法 % 序列按原文判定 */ }
    if (/^[a-z][a-z0-9+.-]*:/i.test(ref)) return null; // https: / data: / mailto: 等带 scheme
    if (ref.startsWith('//') || ref.startsWith('/') || ref.startsWith('#')) return null;
    const relPosix = path.relative(PLUGIN_ROOT, path.resolve(PLUGIN_ROOT, ref)).split(path.sep).join('/');
    if (!relPosix || relPosix === '..' || relPosix.startsWith('../')) return null; // 逃逸插件根
    if (!IMAGE_EXT_RE.test(relPosix)) return null; // 仅图片扩展名
    const top = relPosix.split('/')[0];
    if (PROTECTED_DIRS.includes(top) || top === 'agent-team-board') return null; // 源码 / 看板数据不入集合
    return relPosix;
  }

  let referencedImagesCache = null;
  function referencedImageRelSet() {
    if (referencedImagesCache) return referencedImagesCache;
    const rels = new Set();
    for (const name of exemptRootDocNames()) {
      let text = '';
      try {
        if (!fs.statSync(path.join(PLUGIN_ROOT, name)).isFile()) continue;
        text = fs.readFileSync(path.join(PLUGIN_ROOT, name), 'utf8');
      } catch { continue; } // 单个文档缺失 / 损坏不影响其余
      for (const raw of localImageRefsOf(text)) {
        const rel = localImageRefRel(raw);
        if (rel) rels.add(rel);
      }
    }
    referencedImagesCache = rels;
    return rels;
  }

  function isReferencedRootDocImageRel(relPosix) {
    return referencedImageRelSet().has(String(relPosix || ''));
  }

  function isReferencedRootDocImage(absPath) {
    const relPosix = pluginRootRelPosixOf(absPath);
    return relPosix !== null && isReferencedRootDocImageRel(relPosix);
  }

  function isPluginRootExemptDoc(absPath) {
    const relPosix = pluginRootRelPosixOf(absPath);
    return relPosix !== null && relPosix.split('/').length === 1 && isExemptRootDocName(relPosix);
  }

  // 合并判定：路径归一后命中插件源码保护范围时返回归一绝对落点（REQ-20261008-001 分支
  // 豁免按它定位写目标实际所属 Git 工作区），否则 null。豁免口径：docs/ 板根历史前缀、
  // agent-team-board/ 板根、根第一层豁免发布文档（精确单文件）、被引用图片。
  function pluginSourceHitAbsOf(absPath) {
    const n = pluginRootNormOf(absPath);
    if (!n) return null;
    const { relPosix, absNorm } = n;
    if (relPosix === '') return null; // 目标即插件根本身：不计入源码命中
    if (relPosix === 'docs' || relPosix.startsWith('docs/')
      || relPosix === 'agent-team-board' || relPosix.startsWith('agent-team-board/')) return null;
    if (relPosix.split('/').length === 1 && isExemptRootDocName(relPosix)) return null;
    if (isReferencedRootDocImageRel(relPosix)) return null;
    return absNorm;
  }

  // 从 cwd 向上找看板板根，检查 runtime/.locks/ 下是否有未过期认领锁
  //（锁生命周期 BUG-20260903-002：claim 创建 → report / 确认完成 / 驳回即释放）。
  // cwd 由调用方传入（cwdOf() 归一），无缺省兜底。
  function hasValidClaimLock(cwd) {
    let dir = path.resolve(cwd);
    for (;;) {
      const locks = path.join(dir, 'agent-team-board', 'runtime', '.locks');
      if (fs.existsSync(locks)) {
        try {
          for (const f of fs.readdirSync(locks)) {
            if (!f.endsWith('.lock')) continue;
            try {
              const st = fs.statSync(path.join(locks, f));
              if (now() - st.mtimeMs < CLAIM_LOCK_STALE_MS) return true;
            } catch {}
          }
        } catch {}
        return false; // 找到看板但无有效锁
      }
      const parent = path.dirname(dir);
      if (parent === dir) return false;
      dir = parent;
    }
  }

  // ---------- REQ-20261008-001：非 dev/main 分支的插件源码写入豁免 ----------
  // 写目标所属的实际插件 Git 工作区（按归一落点最近上溯 .git，worktree 的 .git 文件重定向
  // 到其私有 gitdir）在明确的本地符号分支且不叫 dev/main 时豁免认领锁要求。非 Git、
  // detached HEAD、HEAD 损坏 / 缺失 / 不可读一律不豁免（fail-closed）。分支查询用纯 fs
  // 读取，结果只在实例内按工作区根去重缓存。
  const PLUGIN_PROTECTED_BRANCHES = new Set(['dev', 'main']);

  // Git refname 禁用形态（git check-ref-format 子集，取保守判定：不合法 → 不豁免）
  function isValidGitBranchName(name) {
    return typeof name === 'string' && name.length > 0
      && !name.startsWith('-') && !name.startsWith('/') && !name.endsWith('/')
      && !name.endsWith('.lock') && name !== '@'
      && !name.includes('..') && !name.includes('//') && !name.includes('@{')
      && !/[\s~^:?*[\]\\]/.test(name);
  }

  const branchByWsRoot = new Map();
  function gitBranchOfPluginWorkspace(absNormTarget) {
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
            branch = isValidGitBranchName(name) ? name : null; // detached HEAD / 异常内容 → null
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

  function pluginSourceBranchExempt(absNormTarget) {
    const branch = gitBranchOfPluginWorkspace(absNormTarget);
    return branch !== null && !PLUGIN_PROTECTED_BRANCHES.has(branch);
  }

  // ---------- 模式一：Write / Edit ----------

  // Codex 宿主的文件编辑经 apply_patch 工具下发：目标路径在 patch 文本头部行（BUG-20260906-014）。
  function patchTargetPaths(command) {
    const paths = [];
    const text = String(command || '');
    if (!text.includes('*** ')) return paths;
    for (const m of text.matchAll(/\*\*\*\s+(?:Update|Add|Delete|Move)\s+(?:File|to):\s*(.+)/g)) {
      const p = m[1].trim();
      if (p) paths.push(p);
    }
    return paths;
  }

  function denyIfSourceLocked(absNorm) {
    // BUG-20260908-001：目标不存在（新建文件）经祖先回溯同样判定。REQ-20261008-001：
    // 写目标工作区在非 dev/main 明确分支时豁免锁要求（fail-closed 不变）。
    const hit = pluginSourceHitAbsOf(absNorm);
    if (hit !== null && !hasValidClaimLock(cwdOf()) && !pluginSourceBranchExempt(hit)) {
      return denyMsg(`插件源码受保护（${absNorm}）。${CODE_GUARD_HINT}`);
    }
    return null;
  }

  function evaluateFileMode(input) {
    const targets = [String(input.file_path || input.path || ''), ...patchTargetPaths(input.command)];
    for (const fp of targets) {
      if (!fp) continue;
      const norm = path.resolve(cwdOf(), fp);
      // REQ-20260916-007：条目实时状态 runtime/status/<ID>.json 禁止直写
      const isRuntimeStatus = /(^|\/)agent-team-board\/runtime\/status\/[^/]+\.json$/.test(norm);
      if (isRuntimeStatus) {
        return denyMsg(
          `runtime/status 下的条目状态文件由 atb 维护，禁止直写修改（${norm}）。` +
          '状态变更只能通过 node <插件>/scripts/atb.mjs 的子命令完成。' + HUMAN_STATE_HINT
        );
      }
      const locked = denyIfSourceLocked(norm);
      if (locked) return locked;
    }
    return ALLOW;
  }

  // ---------- 模式二：Bash ----------

  // 轻量切分 shell 命令：只处理守卫关心的分隔符，并避免拆开引号内的 sed 脚本。
  function splitShellSegments(command) {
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
  function shellTokens(segment) {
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

  function commandName(token) {
    return path.basename(String(token)).toLowerCase();
  }

  // 引号内拼接归一（BUG-20260907-006）：st""atus → status，防引号拆词绕过；反斜杠转义
  // 保守保留原字符。未闭合引号：已进入引号的后续内容按无引号字符保留（偏保守拦截）。
  function stripPairedQuotes(str) {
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

  function sedScripts(tokens, sedIndex) {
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

  function hasSedRewriteIntent(tokens) {
    for (let sedIndex = 0; sedIndex < tokens.length; sedIndex++) {
      if (commandName(tokens[sedIndex]) !== 'sed') continue;
      const args = tokens.slice(sedIndex + 1);
      const hasInPlaceOption = args.some((token) =>
        /^--in-place(?:=.*)?$/.test(token) || /^-[^-]*i/.test(token)
      );
      if (hasInPlaceOption) return true;
      if (sedScripts(tokens, sedIndex).some((script) => SED_DANGEROUS_COMMAND.test(script))) return true;
    }
    return false;
  }

  function hasNonDiscardingRedirection(tokens) {
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i] !== '>' && tokens[i] !== '>>') continue;
      if (tokens[i + 1] !== '/dev/null') return true;
    }
    return false;
  }

  // BUG-20260907-007：脚本解释器内联代码（node -e/--eval/-p、python -c、php -r 等）计为
  // 改写意图。选项扫描到首个非选项操作数（脚本路径）即止。
  const INTERPRETER_EVAL_SHORTS = {
    node: 'ep', nodejs: 'ep', deno: 'e', bun: 'e',
    ruby: 'e', perl: 'e', php: 'r', python: 'c', python3: 'c', osascript: 'e',
  };

  function hasInterpreterEvalIntent(tokens) {
    for (let i = 0; i < tokens.length; i++) {
      const shorts = INTERPRETER_EVAL_SHORTS[commandName(tokens[i])];
      if (!shorts) continue;
      const shortFlag = new RegExp(`^-[^-]*[${shorts}]`);
      for (let j = i + 1; j < tokens.length; j++) {
        const token = tokens[j];
        if (token === '--') break;
        if (token.startsWith('--')) {
          if (/^--(eval|print|run)(=|$)/.test(token)) return true;
          continue;
        }
        if (token.length > 1 && token.startsWith('-')) {
          if (shortFlag.test(token)) return true;
          continue;
        }
        break; // 首个非选项 token：脚本操作数，解释器选项区结束
      }
    }
    return false;
  }

  // BUG-20260907-007：find 写动作谓词（-delete / -fprint / -fprintf / -fprint0 / -fls）。
  function hasFindWriteAction(tokens) {
    const findIndex = tokens.findIndex((token) => commandName(token) === 'find');
    return (
      findIndex !== -1 &&
      tokens.slice(findIndex + 1).some((token) => /^-(delete|fls|fprintf|fprint0?)(=|$)/.test(token))
    );
  }

  function hasRewriteIntent(segment) {
    const tokens = shellTokens(segment);
    if (hasNonDiscardingRedirection(tokens) || hasSedRewriteIntent(tokens)) return true;
    if (tokens.some((token) => ['tee', 'cp', 'mv', 'rm', 'chmod'].includes(commandName(token)))) return true;
    if (hasInterpreterEvalIntent(tokens)) return true;
    if (hasFindWriteAction(tokens)) return true;

    const perlIndex = tokens.findIndex((token) => commandName(token) === 'perl');
    return perlIndex !== -1 && /^-pi/.test(tokens[perlIndex + 1] || '');
  }

  // 「插件源码目标」：插件根路径、带插件名的源码子目录文本形态，或 token 符号链接归一化
  // （BUG-20260907-008：别名软链路径改写同样命中；目标不存在取最近存在祖先）。选项 /
  // 环境变量 / URL 形态 token 跳过。REQ-20261008-001：命中时返回归一绝对落点。
  function tokenPluginSourceHitAbs(token) {
    const t = token.replace(/^(>{1,2})+/, '').replace(/[,:;]+$/, '');
    if (!t || t.startsWith('-') || t.startsWith('$') || t.includes('://')) return null;
    const expanded = t.startsWith('~') ? path.join(os.homedir(), t.slice(1)) : t;
    if (!expanded.includes('/')) return null; // 非路径形态（裸命令名等）
    return pluginSourceHitAbsOf(path.resolve(cwdOf(), expanded));
  }

  function tokenRealpathHitsPluginRoot(token) {
    return tokenPluginSourceHitAbs(token) !== null;
  }

  function hitsPluginSource(seg) {
    if (seg.includes(PLUGIN_ROOT)) return true;
    if (/agent-team-board\/(scripts|commands|skills|hooks|\.zcode-plugin|\.codex-plugin|assets)(\/|$)/i.test(seg)) return true;
    return seg.split(/\s+/).some(tokenRealpathHitsPluginRoot);
  }

  // 「条目状态目标」形态（REQ-20260916-007）：runtime/status/<ID>.json 的 / 前缀路径形态
  //（允许 glob），或 find -name 谓词形态（BUG-20260907-007：路径与文件名分离的目标）。
  function hitsBoardStatusTarget(norm) {
    return /\/runtime\/status\/(REQ|BUG)-\d{8}-[^\/\s]*\.json/i.test(norm)
      || /(^|\s)-i?name\s+(REQ|BUG)-\d{8}-[^\s]*\.json(\s|$)/i.test(norm);
  }

  // ---------- BUG-20260907-013：改写意图与插件源码按「写目标」语义关联 ----------
  // 提取每个写动作的落盘目标 token，目标解析为插件源码路径才拦；写目标无法静态解析
  //（解释器内联代码、sed w 脚本、残缺命令）时回退段级检测保守拦截。

  // sed 的文件操作数（-i 原地改写对象）：首个脚本 token 之后即文件操作数。
  function sedFileOperands(tokens, sedIndex) {
    for (let i = sedIndex + 1; i < tokens.length; i++) {
      const token = tokens[i];
      if (token === '--') return tokens.slice(i + 1);
      if (token === '-e' || token === '--expression') { i++; continue; }
      if (token.startsWith('--expression=')) continue;
      const shortExpression = token.match(/^-[^-]*e(.*)$/);
      if (shortExpression) { if (!shortExpression[1]) i++; continue; }
      if (token === '-f' || token === '--file') { i++; continue; }
      if (token.startsWith('--file=') || token.startsWith('-')) continue;
      return tokens.slice(i + 1);
    }
    return [];
  }

  // 提取段内「写动作」的落盘目标 token（> / >>、tee、cp、mv、rm、chmod、sed -i、
  // perl -pi、find -delete / -fprint*）；返回空数组 = 写目标不可静态解析。
  function rewriteTargetTokens(tokens) {
    const targets = [];
    const isFlag = (t) => t.length > 1 && t.startsWith('-');
    const commandOps = (start, { lastOnly = false, withTargetDir = false } = {}) => {
      const ops = [];
      for (let i = start; i < tokens.length; i++) {
        const t = tokens[i];
        if (t === '--') { for (let k = i + 1; k < tokens.length; k++) ops.push(tokens[k]); break; }
        if (t === '<') { i++; continue; } // 输入重定向来源是读取目标，不是写目标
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
      const name = commandName(tokens[i]);
      if (name === 'tee') targets.push(...commandOps(i + 1));
      else if (name === 'cp') targets.push(...commandOps(i + 1, { lastOnly: true, withTargetDir: true }));
      else if (name === 'mv' || name === 'rm' || name === 'chmod') targets.push(...commandOps(i + 1));
      else if (name === 'sed') {
        const hasInPlace = tokens
          .slice(i + 1)
          .some((t) => /^--in-place(?:=.*)?$/.test(t) || /^-[^-]*i/.test(t));
        if (hasInPlace) targets.push(...sedFileOperands(tokens, i));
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

  // 无锁 Bash 改写插件源码判定（写目标语义关联）。REQ-20261008-001：多个写目标逐一核验
  // ——任一目标命中插件源码且其工作区无分支豁免时拦截；全部命中目标均获豁免才放行。
  function bashRewritesPluginSource(seg, norm) {
    if (!hasRewriteIntent(seg) || !hitsPluginSource(norm)) return false;
    const targets = rewriteTargetTokens(shellTokens(seg));
    if (targets.length === 0) return true; // 目标不可静态解析：回退段级检测保守拦截
    return targets.some((t) => {
      const hit = tokenPluginSourceHitAbs(t);
      return hit !== null && !pluginSourceBranchExempt(hit);
    });
  }

  // ---------- REQ-20260911-009 + REQ-20260917-002 流程外 git commit 拦截 ----------

  // 解析 git 子命令：git [全局选项] <子命令> …；段内任意位置匹配，作为「git→commit 字样
  // 序列存在性」检测供间接执行兜底使用。
  function gitSubcommandOf(tokens) {
    for (let i = 0; i < tokens.length; i++) {
      if (commandName(tokens[i]) !== 'git') continue;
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
        return t;
      }
    }
    return null;
  }

  // REQ-20260917-002：条目目录用户数据范围（含嵌套 bugs/<ID>/、attachments/ 等）。
  const ITEM_DIR_RE = /^data\/(requirements|bugs)\/(REQ|BUG)-\d{8}-\d{3}(?:\/|$)/;
  const ITEM_ID_RE = /\b(?:REQ|BUG)-\d{8}-\d{3}\b/;

  function isItemUserDataAbs(absPath, boardRoot) {
    const rel = path.relative(boardRoot, absPath).split(path.sep).join('/');
    return ITEM_DIR_RE.test(rel);
  }

  // 静态口径：通配符不展开（glob 保守拦），magic 前缀（:(exclude)/:!/^）改变范围语义直接拦。
  function pathspecInItemScope(spec, baseDir, boardRoot) {
    const s = String(spec);
    if (!s || s === '-' || s.startsWith(':') || s.startsWith('^')) return false;
    if (/[*?[\]]/.test(s)) return false;
    return isItemUserDataAbs(path.resolve(baseDir, s), boardRoot);
  }

  function pathspecPassesStaticChecks(spec) {
    const s = String(spec);
    return Boolean(s) && s !== '-' && !s.startsWith(':') && !s.startsWith('^') && !/[*?[\]]/.test(s);
  }

  function pathspecIsExemptRootDoc(spec, baseDir) {
    if (!pathspecPassesStaticChecks(spec)) return false;
    return isPluginRootExemptDoc(path.resolve(baseDir, spec));
  }

  function pathspecIsReferencedRootDocImage(spec, baseDir) {
    if (!pathspecPassesStaticChecks(spec)) return false;
    return isReferencedRootDocImage(path.resolve(baseDir, spec));
  }

  // 环境变量赋值前缀 token（VAR=…）
  const ENV_ASSIGN_RE = /^[A-Za-z_][A-Za-z0-9_]*=/;

  // 命令位判定：git 处于段首或环境变量赋值前缀之后；GIT_* 赋值前缀非授权形态。
  function gitAtCommandPosition(tokens) {
    let i = 0;
    let envBlocked = false;
    while (i < tokens.length && ENV_ASSIGN_RE.test(tokens[i])) {
      if (/^GIT_[A-Z0-9_]+=/.test(tokens[i])) envBlocked = true;
      i++;
    }
    if (i >= tokens.length || commandName(tokens[i]) !== 'git') return null;
    return { start: i, envBlocked };
  }

  // 解析 git [全局选项] <子命令>。--git-dir 等改变仓库落点的全局选项与带值不明的短选项
  // 按 blocked 保守拦。
  function parseGitInvocation(tokens, start) {
    let i = start + 1;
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

  // git commit 参数解析：静态可核验的 -m/--message 消息与 pathspec；-a/--amend/-F 等不可
  // 静态核验形态一律 blocked（含 --amend——改写上一笔提交超出放行语义）。
  function parseCommitArgs(tokens, start) {
    const messages = [];
    const pathspecs = [];
    let blocked = false;
    for (let i = start; i < tokens.length; i++) {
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

  // 「再解释 / 透传执行」类命令：参数文本中的 git→commit 序列可能被真实执行；解释器仅当
  // 带内联代码选项时计入。
  const REINTERPRET_CMDS = new Set([
    'bash', 'sh', 'zsh', 'dash', 'ksh', 'csh', 'tcsh', 'ash', 'fish',
    'eval', 'exec', 'source', '.', 'command',
    'xargs', 'find', 'ssh', 'sudo', 'env', 'nohup', 'timeout', 'watch', 'parallel', 'make',
  ]);

  function isReinterpretCommand(tokens) {
    let i = 0;
    while (i < tokens.length && ENV_ASSIGN_RE.test(tokens[i])) i++;
    const name = commandName(tokens[i]);
    if (REINTERPRET_CMDS.has(name)) return true;
    return Boolean(INTERPRETER_EVAL_SHORTS[name]) && hasInterpreterEvalIntent(tokens);
  }

  // stdin 消费的解释器（| bash / | python 无操作数形态）：跨段关联判定用。
  const STDIN_SHELL_CMDS = new Set([
    'bash', 'sh', 'zsh', 'dash', 'ksh', 'csh', 'tcsh', 'ash', 'fish',
    'python', 'python3', 'perl', 'ruby', 'node', 'deno', 'bun',
  ]);

  function hasStdinShellConsumer(segments) {
    for (const seg of segments) {
      const toks = stripPairedQuotes(seg).split(/\s+/).filter(Boolean);
      let i = 0;
      while (i < toks.length && ENV_ASSIGN_RE.test(toks[i])) i++;
      if (i >= toks.length || !STDIN_SHELL_CMDS.has(commandName(toks[i]))) continue;
      if (toks.slice(i + 1).every((tok) => tok === '-' || (tok.length > 1 && tok.startsWith('-')))) return true;
    }
    return false;
  }

  const COMMIT_SCOPE_HINT =
    '看板项目内 Agent 提交通道：①AI 开发到待测试由系统自动提交（run receipt 核验通过后执行，不经 Agent）；' +
    '②文档讨论轮可提交条目目录用户数据（agent-team-board/data/{requirements,bugs}/<条目ID>/ 内，' +
    '命令带 pathspec 且提交主题含条目编号 REQ-/BUG-）；③插件根第一层发布文档可提交（README/CHANGELOG/' +
    'FEATURES/AGENTS 与 v.customDocs 清单内自定义文档，及发布文档正文引用的本地图片——BUG-20260927-001，' +
    'pathspec 全为豁免文档或被引用图片，主题须符合「类型: 描述 单号」提交规范，REQ-20260918-002 / ' +
    'REQ-20260923-001）；④其余场景请人工在终端执行 git commit。' +
    '源码、runtime 应用数据、status.json、无 pathspec 裸提交与 --amend 等不可静态核验形态不在此列。';

  // 从 cwd 向上找看板板根（agent-team-board/）；无看板 = 非看板项目，不管辖。
  // cwd 由调用方传入（cwdOf() 归一），无缺省兜底。
  function boardDataDirOf(cwd) {
    let dir = path.resolve(cwd);
    for (;;) {
      const cand = path.join(dir, 'agent-team-board');
      if (fs.existsSync(path.join(cand, 'data')) || fs.existsSync(path.join(cand, 'runtime'))) return cand;
      const parent = path.dirname(dir);
      if (parent === dir) return null;
      dir = parent;
    }
  }

  function evaluateBashMode(input) {
    const cmd = String(input.command || '');
    if (!cmd) return ALLOW;

    // 按 shell 分隔符切段，逐段检查，避免 ";"/"&&" 拼接绕过。
    const segments = splitShellSegments(cmd);
    const stdinShellConsumer = hasStdinShellConsumer(segments);
    for (const seg of segments) {
      // 引号内拼接归一后再切 token / 子串匹配：st""atus → status。
      const norm = stripPairedQuotes(seg);
      const tokens = norm.split(/\s+/).filter(Boolean);

      // (1) 改写 intent 触碰 status.json（cat 等只读放行——BUG-20260901-002；B1 回归教训：
      //     改写意图检测用原始 seg，子串匹配用 norm）。
      if (hitsBoardStatusTarget(norm) && /agent-team-board/i.test(norm) && hasRewriteIntent(seg)) {
        return denyMsg(
          `禁止用 Bash 改写 agent-team-board/runtime/status 下的条目状态文件（命令片段：${seg.trim()}）。` +
          '状态变更只能通过 atb 子命令完成；只读查看请用 atb show。' + HUMAN_STATE_HINT
        );
      }

      // (2) atb status <ID> accepted|planned|done —— 人工专属（REQ-20260903-001 / REQ-20260908-010）。
      const isAtb = tokens.some((t) => t === 'atb' || /atb\.mjs$/i.test(t) || t.includes('atb.mjs'));
      if (isAtb) {
        const statusIdx = tokens.findIndex((t) => t === 'status');
        if (statusIdx !== -1) {
          const later = tokens.slice(statusIdx + 1);
          const hit = later.find((t) => {
            const v = t.startsWith('--to=') ? t.slice(5) : t;
            return v === 'accepted' || v === 'planned' || v === 'done';
          });
          if (hit) {
            return denyMsg(
              `Agent 不能把条目置为 accepted / planned / done（命令片段：${seg.trim()}）。` +
              'Agent 允许的状态操作：atb claim（认领 → in-progress）与 atb report（上报测试报告）。' +
              HUMAN_STATE_HINT
            );
          }
        }
        // (2b) atb new … --accept 创建并接受同为人工专属（REQ-20260910-015）。
        const newIdx = tokens.findIndex((t) => t === 'new');
        if (newIdx !== -1) {
          const hit = tokens.slice(newIdx + 1).find((t) => t === '--accept' || t === '--accept=true');
          if (hit) {
            return denyMsg(
              `Agent 不能用「创建并接受」一步置 accepted（命令片段：${seg.trim()}）。` +
              '创建后请保持 submitted，由人工在 Status Board 或终端执行接受。' + HUMAN_STATE_HINT
            );
          }
        }
        // (2c) atb hold answer|resume|cancel —— 人工专属（REQ-20260911-007）。
        const holdIdx = tokens.findIndex((t) => t === 'hold');
        if (holdIdx !== -1) {
          const act = tokens[holdIdx + 1];
          if (act === 'answer' || act === 'resume' || act === 'cancel') {
            return denyMsg(
              `Agent 不能代人工作出决策或复工（命令片段：${seg.trim()}）。` +
              '待人工决策的作答 / 复工 / 作废仅限人工：请在 Status Board「待人工确认」操作，或由用户在终端执行。'
            );
          }
        }
        // (2d) atb confirm verify|keep|answer|continue|cancel 人工专属（REQ-20260914-001）；
        //      atb confirm list|show 只读呈现与 refine hold 声明放行。
        const confirmIdx = tokens.findIndex((t, i) => t === 'confirm' && tokens[i - 1] !== 'refine');
        if (confirmIdx !== -1) {
          const act = tokens[confirmIdx + 1];
          if (act === 'verify' || act === 'keep' || act === 'answer' || act === 'continue' || act === 'cancel') {
            return denyMsg(
              `Agent 不能代人工完成挂起确认（命令片段：${seg.trim()}）。` +
              '重新核验 / 保持挂起 / 作答 / 确认并继续仅限人工：请在 Status Board 任务页「待人工确认」操作。'
            );
          }
        }
      }

      // (3) curl 等直接调 Status Board 人工 API（REQ-20260910-015：/api/new 携带创建并接受标记同拦）。
      if (/(7736|8888)|agent-team-board.*\/api\//i.test(norm) && /\/api\/(item|new)/i.test(norm)) {
        const hit = tokens.find((t) => {
          const v = t.startsWith('--to=') || t.startsWith('to=') ? t.split('=')[1] : t;
          return v === 'accepted' || v === 'planned' || v === 'done';
        });
        const acceptMark = /\/api\/new/i.test(norm)
          && (/"?accept"?\s*:\s*true\b/i.test(norm) || /\baccept=true\b/i.test(norm));
        if (hit || acceptMark) {
          return denyMsg(
            `Agent 不能通过 HTTP 调用 Status Board 的人工状态接口（命令片段：${seg.trim()}）。` + HUMAN_STATE_HINT
          );
        }
      }

      // (3b) 待人工决策写接口与挂起确认写接口（REQ-20260911-007 / REQ-20260914-001）；
      //      GET 聚合清单与详情为只读呈现，不在此列。
      if (/(7736|8888)|agent-team-board.*\/api\//i.test(norm) && /\/api\/hold\/[^/\s"']*\/(answer|resume|cancel)\b/i.test(norm)) {
        return denyMsg(
          `Agent 不能通过 HTTP 代人工作出决策或复工（命令片段：${seg.trim()}）。` +
          '作答 / 复工 / 作废仅限人工：请在 Status Board「待人工确认」操作。'
        );
      }
      if (/(7736|8888)|agent-team-board.*\/api\//i.test(norm) && /\/api\/confirms\/[^/\s"']*\/(answer|verify|keep|continue)\b/i.test(norm)) {
        return denyMsg(
          `Agent 不能通过 HTTP 代人工完成挂起确认（命令片段：${seg.trim()}）。` +
          '重新核验 / 保持挂起 / 作答 / 确认并继续仅限人工：请在 Status Board 任务页「待人工确认」操作。'
        );
      }

      // (4) 无有效认领锁时改写插件源码（BUG-20260907-013 写目标语义关联 + REQ-20261008-001 分支豁免）。
      if (!hasValidClaimLock(cwdOf()) && bashRewritesPluginSource(seg, norm)) {
        return denyMsg(`插件源码受看板流程保护，禁止无认领锁时用 Bash 改写（命令片段：${seg.trim()}）。${CODE_GUARD_HINT}`);
      }

      // (5) 流程外 git commit：通道①条目目录用户数据（pathspec + 主题含单号，REQ-20260917-002）；
      //     通道②豁免发布文档及引用图片（REQ-20260918-002 / REQ-20260923-001 / BUG-20260927-001，
      //     主题「类型: 描述 单号」复用 commit-store 校验）；pathspec 限定提交不夹带（E1）。
      const gitTokens = shellTokens(seg);
      const gitPos = gitAtCommandPosition(gitTokens);
      if (gitPos) {
        const inv = parseGitInvocation(gitTokens, gitPos.start);
        if (gitPos.envBlocked || inv.blocked) {
          return denyMsg(`git 提交形态无法静态核验（命令片段：${seg.trim()}）。${COMMIT_SCOPE_HINT}`);
        }
        if (inv.subcommand === 'commit') {
          const boardDir = boardDataDirOf(cwdOf());
          if (boardDir) {
            const args = parseCommitArgs(gitTokens, inv.argStart);
            const base = inv.cwdBase
              ? path.resolve(cwdOf(), inv.cwdBase)
              : cwdOf();
            const itemDataOk = !args.blocked
              && args.pathspecs.length > 0
              && args.messages.length > 0
              && ITEM_ID_RE.test(args.messages.join('\n'))
              && args.pathspecs.every((spec) => pathspecInItemScope(spec, base, boardDir));
            const subjectLine = args.messages.length > 0 ? args.messages.join('\n').split('\n')[0].trim() : '';
            const subjectId = subjectLine ? ITEM_ID_RE.exec(subjectLine) : null;
            const docCommitOk = !args.blocked
              && args.pathspecs.length > 0
              && subjectId !== null
              && validateCommitSubject(subjectLine, subjectId[0]) === null
              && args.pathspecs.every((spec) => pathspecIsExemptRootDoc(spec, base)
                || pathspecIsReferencedRootDocImage(spec, base));
            const allowed = itemDataOk || docCommitOk;
            if (!allowed) {
              return denyMsg(`流程外 git commit 已拦截（命令片段：${seg.trim()}）。${COMMIT_SCOPE_HINT}`);
            }
          }
        }
      } else if (gitSubcommandOf(tokens) === 'commit' && boardDataDirOf(cwdOf())
        && (isReinterpretCommand(tokens) || stdinShellConsumer)) {
        return denyMsg(`疑似经间接执行提交（命令片段：${seg.trim()}）。${COMMIT_SCOPE_HINT}`);
      }
    }
    return ALLOW;
  }

  // 评估入口：先测试冻结核验（REQ-20261007-001，先于认领锁与分支豁免），再按模式分发；
  // 未知模式放行（钩子配置错误不应阻断会话）。
  function evaluate(mode, rawToolInput) {
    const input = { ...(rawToolInput || {}) };
    if (!input.command && input.cmd) input.command = input.cmd;
    try {
      const testingBoardDir = boardDataDirOf(cwdOf());
      if (testingBoardDir && fs.existsSync(path.join(testingBoardDir, 'runtime', 'testing', 'frozen'))) {
        if (!hookTestingWriteReason) throw new Error('测试冻结核验函数未注入');
        const frozenReason = hookTestingWriteReason({ cwd: deps.cwd, tool_input: input }, mode);
        if (frozenReason) return denyMsg(frozenReason);
      }
    } catch (error) {
      return denyMsg(`测试冻结账本无法核验：${error.message}`);
    }
    if (mode === 'file') return evaluateFileMode(input);
    if (mode === 'bash') return evaluateBashMode(input);
    return ALLOW;
  }

  return { evaluate, pluginRoot: PLUGIN_ROOT };
}
