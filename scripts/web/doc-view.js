// 文档链接、灯箱和截图占位属于 View；URL 与服务端预检委托条目 action。
(function (global) {
  'use strict';
  const itemsOf = (components) => components.items || global.ATBActions.items;
// BUG-20260908-021：条目文档里的相对 .html 演示链接（./ui-demo.html 约定，REQ-20260908-021）在看板内解析。
// 看板是 SPA（页面路径恒为 /），相对链接若不接管会按页面 URL 解析到站点根而必然 404。条目文档均平铺
// 于条目目录，这里只接管「单文件名 .html/.htm」形态（./ 前缀与裸文件名），改写到条目演示端点
// /api/item/:id/demo/:name（服务端按条目目录定位 + CSP 收敛沙箱），并新开标签打开
// （noopener：演示页拿不到看板页引用）。其余链接——http(s) 等协议绝对地址、# 锚点、带子目录或
// 越出条目的相对路径——保持原有行为不动；条目 markdown 源（含 ./ui-demo.html 写法）不改。
// components = { state, toast? }：URL 拼接取当前项目，过旧指引经 toast 回调（见 guardDemoLinkClick）。
function linkupDocDemo(components, view, itemId) {
  if (!view || !itemId) return;
  for (const a of view.querySelectorAll('a[href]')) {
    const raw = a.getAttribute('href') || '';
    if (!raw || raw.startsWith('#') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) continue;
    const name = raw.replace(/^\.\//, '');
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.(html|htm)$/i.test(name)) continue;
    a.href = itemsOf(components).docDemoUrl(components, itemId, name);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    if (!a.title) a.title = '在新标签页打开交互演示';
    // BUG-20260909-005：点击预检接管（见 guardDemoLinkClick）——新标签直接导航不经
    // action 通道（actions/http.mjs），服务过旧的「未知接口」指引会丢失，这里先同步占位再预检分流。
    a.addEventListener('click', (e) => guardDemoLinkClick(components, e, a.href));
  }
}

// BUG-20260909-005：演示链接点击预检。演示链接是 target=_blank 直接导航，绕过 action 通道——
// 当常驻服务进程早于演示端点（BUG-20260908-021 引入）启动时，路由缺失落入「未知接口」JSON
// 兜底，用户只会看到新标签里的裸报错（版本错配类型归纳见 BUG-20260907-017）。静态前端实时
// 读盘、永远最新，因此在最前端补一道预检：
// - 点击时同步开 about:blank 占位标签（保住用户手势，避免异步后再 window.open 被弹窗拦截）；
// - 预检 2xx → 编程式 noopener（tab.opener = null，等效 rel=noopener 防护）后真实导航，
//   由浏览器加载服务端带 CSP 沙箱的响应（不用 document.write，CSP 不走样）；
// - 预检命中「未知接口」类 JSON 404（服务过旧）→ 关闭占位标签，components.toast 给出
//   atb serve 自愈指引；
// - 预检网络异常等 → 兜底直接导航占位标签（服务端人读提示页/演示页，与旧版直开等价）。
// 仅拦截普通左键；中键/修饰键点击保留浏览器原生行为。弹窗被拦（tab 为 null）时交还默认导航。
function guardDemoLinkClick(components, e, href) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const tab = window.open('about:blank', '_blank');
  if (!tab) return; // 占位标签拿不到：不拦截默认导航，按原生 target=_blank 打开
  e.preventDefault();
  const nav = () => {
    tab.opener = null; // 编程式 noopener：演示页拿不到看板页引用（同 rel=noopener 口径）
    tab.location.href = href;
  };
  return itemsOf(components).probeDemoLink(href)
    .then((r) => {
      if (!r.ok && (r.headers.get('content-type') || '').includes('application/json')) {
        return r.json().then((j) => {
          if (typeof j.error === 'string' && j.error.startsWith('未知接口：')) {
            tab.close(); // 不给用户留下裸 JSON 新标签
            components.toast(`${j.error}。看板服务版本过旧：请在终端运行 atb serve 自动重启过旧服务，然后重试`, true);
            return;
          }
          nav();
        });
      }
      nav();
    })
    .catch(nav);
}

// REQ-20260909-009：条目文档里的相对截图引用（attachments/<文件名>，创建时写入 README
// 描述节）在看板内解析。看板是 SPA（页面路径恒为 /），相对图片若不接管会按页面 URL
// 解析到站点根而必然 404（接管方式参照 linkupDocDemo 先例）。只接管「attachments/ 单
// 文件名」形态（./ 前缀与裸相对均可），改写到条目附件端点 /api/item/:id/attachment/:name
// （端点口径对齐讨论单附件：白名单 MIME + nosniff + 收敛 CSP + no-store + 8MB）；
// http(s)/data: 等协议绝对地址、根相对路径、子目录形态保持原有行为不动。
// 点击放大复用 #oncallLightbox（点击任意处 / Esc 关闭，对齐讨论单交互）；加载失败就地
// 替换为占位说明，不渲染空白破图。
function linkupDocImages(components, view, itemId) {
  if (!view || !itemId) return;
  const doc = components.doc || (typeof document !== 'undefined' ? document : null);
  for (const img of view.querySelectorAll('img')) {
    const raw = img.getAttribute('src') || '';
    if (!raw || raw.startsWith('#') || raw.startsWith('/') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) continue;
    const m = /^(?:\.\/)?attachments\/([^/]+)$/.exec(raw);
    if (!m) continue;
    let name = m[1];
    try { name = decodeURIComponent(name); } catch { /* 保留原样 */ }
    const url = itemsOf(components).docAttachmentUrl(components, itemId, name);
    img.src = url;
    img.loading = 'lazy';
    img.classList.add('doc-shot');
    img.addEventListener('click', () => {
      if (!doc) return;
      const box = doc.querySelector('#oncallLightbox');
      if (!box) return;
      box.querySelector('img').src = url;
      box.classList.remove('hidden');
    });
    img.addEventListener('error', () => {
      if (!doc) return;
      const p = doc.createElement('p');
      p.className = 'muted small';
      p.textContent = `截图 ${name} 无法加载（文件可能被移动、删除或超过 8MB 上限）`;
      img.replaceWith(p);
    });
  }
}


  global.ATBDocView = { linkupDocDemo, linkupDocImages };
})(typeof window !== 'undefined' ? window : globalThis);
