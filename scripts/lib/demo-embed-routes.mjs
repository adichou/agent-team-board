// REQ-20261107-003 条目界面演示内嵌路由（独立模块，server.mjs 在 handleCaseApiRoutes 之后一行
// 分派；未匹配返回 false 放行——对齐 REQ-20261107-001 case-routes 模式）。
//   GET /api/item/:id/demo-embed/:name —— 条目目录内演示 HTML 的 iframe 内嵌回包
//   ?source=worktree —— 改读工作区条目目录里的同名演示（BUG-20261126-007，详情页「切换到
//   工作区」视图）；工作区记录缺失 / 目录失效 409、文件缺失 404「工作区中未找到」，不回落看板目录。
// 守卫链与既有 /demo/ 端点（server.mjs BUG-20260908-021）完全同口径：文件名白名单（无斜杠、
// 无前导点、html/htm 后缀）、realpath 必须落在条目目录内、2MB 上限、nosniff、no-store、同款
// 沙箱 CSP；唯一差异 frame-ancestors 'none' → 'self'——允许看板详情页以 iframe 内嵌。
// 错误响应双形态（对齐 BUG-20260909-005 契约）：iframe 直接导航（GET 且 Accept 含 text/html）
// 给人读 HTML 错误页；fetch 预检形态（Accept */* 等）给 JSON {error}，作为前端失败态与重试
// 数据源。均只读项目内文件，不写任何条目状态。
import fs from 'litenvi-node/lite-fs.mjs';
import os from 'litenvi-node/lite-os.mjs';
import path from 'node:path';
import { i_resolveItemDir } from './core.mjs';
// BUG-20261126-007：?source=worktree 读工作区条目目录里的演示（详情页「切换到工作区」视图）
import { i_worktreeItemDirOf, i_worktreeView } from './worktree.mjs';

const f_REGISTRY_PATH = () => process.env.ATB_REGISTRY || path.join(os.homedir(), '.agent-team-board', 'projects.json');

// 与既有 /demo/ 端点同口径的文件名白名单与大小上限（本模块副本常量：不触碰 server.mjs 既有代码，
// 其套件内源码 SHA 自证口径不受影响）
const DEMO_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*\.(html|htm)$/i;
const DEMO_MAX_BYTES = 2 * 1024 * 1024;
// 沙箱口径：演示约定为单文件、内联 CSS/JS、无外网依赖——只放行内联脚本/样式与 data: 资源；
// fetch/XHR 随 default-src 'none' 收敛被禁，演示页无法触达看板管理 API；base-uri/form-action
// 一并收紧；frame-ancestors 放行同源（看板详情页内嵌），跨站仍被拒。
const DEMO_EMBED_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  'img-src data:',
  'font-src data:',
  'media-src data:',
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'self'",
].join('; ');

function f_escapeHtmlText(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));
}

// 演示页滚动条主题注入（REQ-20261107-003 内嵌体验增强）。双场景（实测定性，Chromium）：
// ① iframe 内嵌（本路由回包，iframe 带 sandbox 无 allow-same-origin）：src 加载的 opaque
//    文档滚动条外观（颜色/圆角，标准与 ::-webkit-* 两通道）由浏览器合成器绘制，文档 CSS
//    全部无法触达——默认渲染浅色白贯穿轨道，与看板深浅色主题冲突；但布局级 CSS（隐藏类）
//    生效。故用内嵌标记脚本给 html 加 atb-embedded 类，配套隐藏规则限定该类：文档级滚动条
//    隐藏（html scrollbar-width:none 标准 + html/body webkit 伪元素 width:0;display:none），
//    限定 html/body 不误伤演示页内部滚动容器（代码块等，T4 实验验证）；滚轮/触控板滚动
//    不受影响。
// ② 系统浏览器直接打开演示文件（无 sandbox，非 top 场景判定为 false 不加类）：外观 CSS
//    全部生效——外观串色值对齐站点两套主题变量（浅 rgba(102,116,140,.35)/.55、深
//    rgba(139,152,173,.30)/.50），随系统深色与演示页 data-theme 开关切换；标准属性收敛进
//    @supports not selector() 包裹（顶层声明标准属性会按规范禁用 ::-webkit-* 兜底），
//    仅供 Firefox 等无 webkit 通道的引擎使用。
// 注入放在文档 head 最前，演示页自身如显式定义滚动条样式可按后来者优先覆盖。注入块保持
// 纯 ASCII：与演示页声明的任意 charset（utf-8 / gbk 等）无编码冲突；utf-16 等编码下
// latin1 定位失配则自动跳过注入。
const DEMO_SCROLLBAR_THEME_CSS = ':root{--atb-sb:rgba(102,116,140,.35);--atb-sb-h:rgba(102,116,140,.55)}'
  + '@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--atb-sb:rgba(139,152,173,.30);--atb-sb-h:rgba(139,152,173,.50)}}'
  + ':root[data-theme="dark"]{--atb-sb:rgba(139,152,173,.30);--atb-sb-h:rgba(139,152,173,.50)}'
  + '::-webkit-scrollbar{width:8px;height:8px}'
  + '::-webkit-scrollbar-thumb{background:var(--atb-sb);border-radius:99px}'
  + '::-webkit-scrollbar-thumb:hover{background:var(--atb-sb-h)}'
  + '::-webkit-scrollbar-track,::-webkit-scrollbar-corner{background:transparent}'
  + '@supports not selector(::-webkit-scrollbar){html{scrollbar-width:thin;scrollbar-color:var(--atb-sb) transparent}}';
// iframe 内嵌场景的文档级滚动条隐藏（布局级，sandbox src 下实测生效；类由标记脚本添加）
const DEMO_SCROLLBAR_EMBED_HIDE_CSS = 'html.atb-embedded{scrollbar-width:none}'
  + 'html.atb-embedded::-webkit-scrollbar,body.atb-embedded::-webkit-scrollbar{width:0;height:0;display:none}';
// 内嵌标记脚本：sandbox（opaque origin）iframe 中 window!==window.top 恒可判定；
// try 包裹防御极端环境，类名与隐藏 CSS 联动。
const DEMO_SCROLLBAR_EMBED_MARK_JS = '<script data-atb-demo-mark>'
  + 'try{if(window!==window.top){document.documentElement.classList.add("atb-embedded")}}catch(e){}'
  + '</script>';
const DEMO_SCROLLBAR_THEME_STYLE = `<style data-atb-demo-theme>${DEMO_SCROLLBAR_THEME_CSS}${DEMO_SCROLLBAR_EMBED_HIDE_CSS}</style>${DEMO_SCROLLBAR_EMBED_MARK_JS}`;
const DEMO_SCROLLBAR_THEME_BYTES = Buffer.from(DEMO_SCROLLBAR_THEME_STYLE, 'utf8');

// 定位注入点（返回字节偏移，-1 表示不注入）：显式 `<head …>` 开标签后优先（head 内容最前，
// 演示页样式可覆盖）；无显式 head 开标签时 `</head>` 收口前（隐式 head 的末尾兜底）；
// 连 head 标签都没有的 HTML5 隐式 head 形态（meta/title/style 直挂 html）取 `<html …>` 开标签后；
// 无 html/head 结构的片段文档不猜锚点，原样回包。`<head` 用后瞻排除 `<header>` 误配。
function f_injectScrollbarThemeOffset(s) {
  let m = s.match(/<head(?=[\s/>])[^>]*>/i);
  if (m) return m.index + m[0].length;
  m = s.match(/<\/head\s*>/i);
  if (m) return m.index;
  m = s.match(/<html(?=[\s/>])[^>]*>/i);
  if (m) return m.index + m[0].length;
  return -1;
}

// 字节级安全注入：latin1 解码仅为字节保真的定位视图（1 字节 ↔ 1 字符，偏移即字节偏移），
// 注入块为 ASCII 字节，按偏移拼接后原文其余字节原样保留——不整串 utf-8 重编码，避免对
// 非 utf-8 演示页造成乱码。
function f_injectScrollbarTheme(buf) {
  const at = f_injectScrollbarThemeOffset(buf.toString('latin1'));
  if (at < 0) return buf;
  const out = Buffer.allocUnsafe(buf.length + DEMO_SCROLLBAR_THEME_BYTES.length);
  buf.copy(out, 0, 0, at);
  DEMO_SCROLLBAR_THEME_BYTES.copy(out, at);
  buf.copy(out, at + DEMO_SCROLLBAR_THEME_BYTES.length, at);
  return out;
}

// 人读 HTML 错误页（iframe 直接导航形态）：收敛 CSP、nosniff、无脚本可执行，页内含原因。
function f_sendDemoErrorPage(res, code, message) {
  const body = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>界面演示打开失败</title></head>
<body style="font:14px/1.7 -apple-system,'PingFang SC',sans-serif;color:#57606a;padding:32px">
<h2 style="margin:0 0 12px;font-size:17px;color:#24292f">交互演示打开失败</h2>
<p>${f_escapeHtmlText(message)}</p>
<p>可回到看板条目详情的「界面演示」页签重试，或用系统浏览器直接打开条目目录下的该文件。</p>
</body></html>`;
  res.writeHead(code, {
    'Content-Type': 'text/html; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

// 错误响应双形态分派：Accept 含 text/html（iframe 直接导航）给人读页，其余给 JSON {error}。
function f_respondError(res, code, message, asHtml) {
  if (asHtml) {
    f_sendDemoErrorPage(res, code, message);
    return;
  }
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify({ error: message }));
}

// 已注册项目解析（与 case-routes 同口径，独立实现不改其既有函数）：?project= 必须与注册表
// 条目一致；返回 realpath 后的项目根，失败抛错（统一落 catch-all 双形态回包）。
function f_resolveProjectRoot(u) {
  const raw = u.searchParams.get('project');
  if (!raw) throw new Error('缺少 project 参数');
  let registry;
  try {
    registry = JSON.parse(fs.readFileSync(f_REGISTRY_PATH(), 'utf8'));
  } catch {
    throw new Error('项目注册表不可读');
  }
  const projects = Array.isArray(registry.projects) ? registry.projects : [];
  if (!projects.includes(raw)) throw new Error(`项目未注册：${raw}`);
  return fs.realpathSync(raw);
}

// 路由入口：命中 /api/item/:id/demo-embed/:name 且 GET 才处理（返回 true），其余放行（false）。
// 同步实现：守卫链与 ≤2MB 文件读取全为只读同步 fs，无请求体。
export function i_handleDemoEmbedApiRoutes(req, res, u, pathname) {
  const match = pathname.match(/^\/api\/item\/([^/]+)\/demo-embed\/([^/]+)$/);
  if (!match || req.method !== 'GET') return false;
  const asHtml = /text\/html/i.test(String(req.headers.accept));
  try {
    const root = f_resolveProjectRoot(u);
    const board = path.join(root, 'agent-team-board');
    if (!fs.existsSync(path.join(board, 'data'))) {
      f_respondError(res, 400, `项目尚未初始化：未找到 agent-team-board/data 数据目录（${root}）`, asHtml);
      return true;
    }
    const id = decodeURIComponent(match[1]);
    const name = decodeURIComponent(match[2]);
    // BUG-20261126-007：?source=worktree 读工作区条目目录里的演示（对齐 server.mjs 文档路由守卫：
    // 工作区记录缺失或目录失效 409「工作区目录无效」，工作区内文件缺失 404「工作区中未找到」，
    // 不拿看板目录的内容顶替）；其余 source 值与缺省都按看板目录取，无工作区条目行为不变。
    const source = u.searchParams.get('source');
    let dir;
    try {
      dir = i_resolveItemDir(board, id).dir;
    } catch {
      f_respondError(res, 404, `条目 ${id} 在当前项目中不存在（或已删除）。`, asHtml);
      return true;
    }
    if (source === 'worktree') {
      const wt = i_worktreeView(board, id);
      if (!wt || !wt.valid) {
        f_respondError(res, 409, `工作区目录无效：${wt ? wt.path : '无工作区记录'}`, asHtml);
        return true;
      }
      // 项目根 = 注册表解析出的 realpath 根（与 i_projectRootOfBoard(board) 同值），工作区条目
      // 目录 = 工作区根下同一段仓库相对路径；目录缺位时下方白名单守卫按文件缺失报错
      dir = i_worktreeItemDirOf(root, wt.path, dir);
    }
    if (!DEMO_NAME_RE.test(name)) {
      f_respondError(res, 400, `演示路径非法：仅支持条目目录内的单文件名 .html（收到：${name}）`, asHtml);
      return true;
    }
    let real;
    try {
      real = fs.realpathSync(path.join(dir, name));
    } catch {
      f_respondError(res, 404, source === 'worktree'
        ? `工作区中未找到：${name}`
        : `演示文件不存在：${name}（条目 ${id} 目录内未找到）`, asHtml);
      return true;
    }
    const realDir = fs.realpathSync(dir);
    if (real !== realDir && !(real + path.sep).startsWith(realDir + path.sep)) {
      f_respondError(res, 400, `演示路径越出条目目录：${name}`, asHtml);
      return true;
    }
    // realpath 圈定后 stat：普通文件才回包（同名目录 / 竞态删除一律按不可打开处理）
    let demo = null;
    try {
      const st = fs.statSync(real);
      if (st.isFile()) demo = { size: st.size };
    } catch { demo = null; } // 竞态删除或 stat 失败：按不可打开处理，走下方统一报错
    if (!demo) {
      f_respondError(res, 400, `不是可打开的演示文件：${name}`, asHtml);
      return true;
    }
    if (demo.size > DEMO_MAX_BYTES) {
      f_respondError(res, 400, `演示文件 ${name} ${(demo.size / 1024 / 1024).toFixed(1)}MB，超过 2MB 上限，不在线打开。`, asHtml);
      return true;
    }
    const content = fs.readFileSync(real);
    // 回包前注入滚动条主题样式（见 DEMO_SCROLLBAR_THEME_STYLE 注释）；长度按注入后实际正文计
    const body = f_injectScrollbarTheme(content);
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Length': body.length,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': DEMO_EMBED_CSP,
      'Cache-Control': 'no-store',
    });
    res.end(body);
    return true;
  } catch (e) {
    f_respondError(res, 400, e instanceof Error ? e.message : String(e), asHtml);
    return true;
  }
}
